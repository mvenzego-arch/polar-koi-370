#!/usr/bin/env python3
"""Защищённая синхронизация рабочей копии polar-koi-370 с origin/main.

За один такт:
  1) коммитит локальные изменения (git add -A + commit, хуки отключены);
  2) делает git fetch origin main;
  3) если в origin/main есть новые коммиты — статически проверяет их
     (audit_git): вердикт BLOCK останавливает подтягивание;
  4) подтягивает проверенные коммиты через git rebase origin/main;
  5) отправляет локальные коммиты обычным git push (без force).

Скрипт не запускает файлы из репозитория и не исполняет хуки (.git/hooks).
Остановка — закрыть окно консоли или Ctrl+C.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import audit_git

GUARD_DIR = Path(__file__).resolve().parent
GIT_TIMEOUT = 60.0
NETWORK_TIMEOUT = 180.0
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
CONFLICT_MARKER = "guard-sync-conflict"
HEARTBEAT_TICKS = 12
MAX_REPORT_LINES = 20

EXCLUDE_BEGIN = "# >>> polar-koi-guard: локальные исключения (не коммитятся, друг их не изменит)"
EXCLUDE_END = "# <<< polar-koi-guard"
LOCAL_EXCLUDES = [
    ".env", ".env.*", "*.key", "*.pem", "*.p12", "*.pfx", "*.token",
    "secrets/", "config/",
    "horizon/saves/", "horizon/options.txt", "horizon/via-alts.txt", "horizon/.local/",
    "horizon/logs/", "horizon/screenshots/", "horizon/downloads/", "horizon/.horizon-cache/",
    "horizon/assets/", "via-clickgui.json", "via-alts.txt",
    "node_modules/", "target/", "dist/", "build/", "out/", "bin/", "obj/",
    "__pycache__/", "*.py[cod]", ".venv/", "venv/", "*.log",
    "ops/backups/", "via-client/", "minecraft/",
]


class GuardError(RuntimeError):
    """Ошибка git или неподходящее состояние репозитория."""


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _first_line(text: str) -> str:
    for line in (text or "").splitlines():
        line = line.strip()
        if line:
            return line
    return ""


def _safe_stdout() -> None:
    stream = sys.stdout
    if stream is None:
        return
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError, OSError):
        pass


class GuardSync:
    def __init__(
        self,
        repo: Path,
        guard_dir: Path = GUARD_DIR,
        *,
        branch: str = "main",
        remote: str = "origin",
        auto_commit: bool = True,
        interval: float = 10.0,
        audit: bool = True,
    ) -> None:
        self.repo = Path(repo).resolve()
        self.guard_dir = Path(guard_dir).resolve()
        self.branch = branch
        self.remote = remote
        self.auto_commit = auto_commit
        self.interval = interval
        self.audit_enabled = audit

        self.hooks_dir = self.guard_dir / "empty-hooks"
        self.state_dir = self.guard_dir / "state"
        self.report_dir = self.guard_dir / "reports"
        self.state_path = self.state_dir / "state.json"
        self.log_path = self.guard_dir / "guard.log"
        self.blocked_path = self.guard_dir / "BLOCKED.txt"

        self.git_dir: Path | None = None
        self.current_branch: str | None = None
        self.state: dict = self._load_state()
        self.last_events: tuple[str, ...] | None = None
        self.last_console: str | None = None
        self._ticks = 0

    # --- инфраструктура ---------------------------------------------------

    def _env(self) -> dict[str, str]:
        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"
        env["GCM_INTERACTIVE"] = "never"
        return env

    def git(self, *args: str, timeout: float | None = None) -> subprocess.CompletedProcess[str]:
        self.hooks_dir.mkdir(parents=True, exist_ok=True)
        hooks = self.hooks_dir.as_posix()
        cmd = [
            "git", "-C", str(self.repo),
            "-c", f"core.hooksPath={hooks}",
            "-c", "core.quotepath=false",
            *args,
        ]
        try:
            return subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout or GIT_TIMEOUT,
                env=self._env(),
                creationflags=CREATE_NO_WINDOW,
            )
        except subprocess.TimeoutExpired:
            return subprocess.CompletedProcess(cmd, 124, "", f"git {args[0]}: таймаут")
        except FileNotFoundError as exc:
            raise GuardError("git не найден в PATH") from exc

    def _must(self, *args: str, timeout: float | None = None) -> str:
        res = self.git(*args, timeout=timeout)
        if res.returncode != 0:
            raise GuardError(_first_line(res.stderr) or f"git {args[0]} завершился с кодом {res.returncode}")
        return res.stdout.strip()

    def _load_state(self) -> dict:
        if not self.state_path.is_file():
            return {}
        try:
            data = json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return data if isinstance(data, dict) else {}

    def _save_state(self) -> None:
        self.state_dir.mkdir(parents=True, exist_ok=True)
        tmp = self.state_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        tmp.replace(self.state_path)

    def log(self, text: str, *, console_only: bool = False) -> None:
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        line = f"[{stamp}] {text}"
        stream = sys.stdout
        if stream is not None:
            try:
                stream.write(line + "\n")
                stream.flush()
            except OSError:
                pass
        if console_only:
            return
        try:
            if self.log_path.exists() and self.log_path.stat().st_size > 512 * 1024:
                self.log_path.unlink()
            with self.log_path.open("a", encoding="utf-8") as fh:
                fh.write(line + "\n")
        except OSError:
            pass

    def _emit(self, events: list[str]) -> None:
        for event in events:
            self.log(event)
        self.last_events = tuple(events)

    # --- подготовка -------------------------------------------------------

    def prepare(self) -> None:
        res = self.git("rev-parse", "--absolute-git-dir")
        if res.returncode != 0:
            raise GuardError(f"{self.repo} — не git-репозиторий: {_first_line(res.stderr) or 'без вывода'}")
        self.git_dir = Path(res.stdout.strip())
        ref = self.git("symbolic-ref", "--quiet", "--short", "HEAD")
        if ref.returncode != 0 or not ref.stdout.strip():
            raise GuardError("detached HEAD — синхронизация остановлена")
        self.current_branch = ref.stdout.strip()
        if self.current_branch != self.branch:
            raise GuardError(
                f"текущая ветка {self.current_branch}, а синхронизация разрешена только для {self.branch}"
            )
        self._ensure_local_excludes()

    def _ensure_local_excludes(self) -> None:
        assert self.git_dir is not None
        path = self.git_dir / "info" / "exclude"
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            text = path.read_text(encoding="utf-8") if path.is_file() else ""
        except OSError:
            text = ""
        if EXCLUDE_BEGIN in text and EXCLUDE_END in text:
            return
        block = "\n".join([EXCLUDE_BEGIN, *LOCAL_EXCLUDES, EXCLUDE_END])
        sep = "" if not text or text.endswith("\n") else "\n"
        try:
            path.write_text(text + sep + block + "\n", encoding="utf-8")
        except OSError:
            pass

    def _changes(self) -> list[str]:
        res = self.git("status", "--porcelain")
        if res.returncode != 0:
            raise GuardError(_first_line(res.stderr) or "git status завершился с ошибкой")
        return [line for line in res.stdout.splitlines() if line.strip()]

    def _operation_in_progress(self) -> str | None:
        assert self.git_dir is not None
        for name, label in (
            ("rebase-merge", "rebase"),
            ("rebase-apply", "rebase"),
            ("MERGE_HEAD", "merge"),
            ("CHERRY_PICK_HEAD", "cherry-pick"),
            ("REVERT_HEAD", "revert"),
        ):
            if (self.git_dir / name).exists():
                return label
        return None

    # --- маркер конфликта -------------------------------------------------

    @property
    def _marker_path(self) -> Path:
        assert self.git_dir is not None
        return self.git_dir / CONFLICT_MARKER

    def _read_marker(self) -> tuple[str, str, str] | None:
        try:
            lines = self._marker_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return None
        if len(lines) < 3:
            return ("", "", "")
        return (lines[0].strip(), lines[1].strip(), lines[2].strip())

    def _write_marker(self, head: str, remote_sha: str) -> None:
        self._marker_path.write_text(f"{head}\n{remote_sha}\n{self.branch}\n", encoding="utf-8")

    def _clear_marker(self) -> None:
        try:
            self._marker_path.unlink()
        except FileNotFoundError:
            pass

    # --- локальный коммит -------------------------------------------------

    def _commit_all(self) -> list[str]:
        changes = self._changes()
        if not changes:
            return []
        add = self.git("add", "-A")
        if add.returncode != 0:
            raise GuardError(f"git add не удался: {_first_line(add.stderr)}")
        staged = self.git("diff", "--cached", "--name-only")
        staged_names = [x for x in staged.stdout.splitlines() if x.strip()]
        if not staged_names:
            return []
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        message = f"sync: автосохранение {stamp}"
        commit = self.git("commit", "-m", message)
        if commit.returncode != 0:
            if not self._changes():
                return []
            raise GuardError(
                "git commit не удался: "
                + (_first_line(commit.stderr) or _first_line(commit.stdout) or "без вывода")
            )
        return [f"закоммичено локально файлов: {len(staged_names)} ({message})"]

    # --- сеть -------------------------------------------------------------

    def _fetch(self) -> subprocess.CompletedProcess[str]:
        refspec = f"+refs/heads/{self.branch}:refs/remotes/{self.remote}/{self.branch}"
        return self.git("fetch", "--prune", self.remote, refspec, timeout=NETWORK_TIMEOUT)

    def _remote_ref(self) -> str:
        return f"refs/remotes/{self.remote}/{self.branch}"

    def _divergence(self) -> tuple[int, int]:
        out = self._must("rev-list", "--left-right", "--count", f"HEAD...{self._remote_ref()}")
        parts = out.split()
        if len(parts) != 2:
            raise GuardError("не удалось сравнить HEAD с origin")
        return int(parts[0]), int(parts[1])

    def _head(self) -> str:
        return self._must("rev-parse", "HEAD")

    def _remote_sha(self) -> str:
        return self._must("rev-parse", self._remote_ref())

    def _merge_base(self) -> str:
        return self._must("merge-base", "HEAD", self._remote_ref())

    # --- аудит ------------------------------------------------------------

    def _write_report(self, result: audit_git.AuditResult) -> Path:
        self.report_dir.mkdir(parents=True, exist_ok=True)
        text = audit_git.format_report(result, self.repo)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        path = self.report_dir / f"audit-{stamp}-{result.head[:7]}.txt"
        path.write_text(text, encoding="utf-8")
        try:
            (self.report_dir / "last-audit.txt").write_text(text, encoding="utf-8")
        except OSError:
            pass
        return path

    def _get_audit(self, base: str, head: str) -> tuple[audit_git.AuditResult, bool, Path | None]:
        """Возвращает (результат, свежий ли скан, путь отчёта)."""
        key = f"{head}|{base}|v{audit_git.AUDIT_VERSION}"
        cached = self.state.get("audit")
        if isinstance(cached, dict) and cached.get("key") == key:
            res = audit_git.AuditResult(
                base=base,
                head=head,
                verdict=str(cached.get("verdict") or "clean"),
                checked_at=str(cached.get("at") or ""),
            )
            for item in cached.get("findings") or []:
                try:
                    res.findings.append(audit_git.Finding(**item))
                except TypeError:
                    continue
            report = Path(cached["report"]) if cached.get("report") else None
            return res, False, report

        res = audit_git.audit_range(self.repo, base, head)
        report = self._write_report(res)
        counts = res.counts
        self.state["audit"] = {
            "key": key,
            "base": base,
            "head": head,
            "verdict": res.verdict,
            "high": counts["high"],
            "medium": counts["medium"],
            "files": len(res.files_changed),
            "findings": [f.to_dict() for f in res.findings][: audit_git.MAX_FINDINGS],
            "report": str(report),
            "at": res.checked_at,
        }
        self._save_state()
        return res, True, report

    def _accepted(self, key: str) -> bool:
        return str(self.state.get("accepted_key") or "") == key

    def _clear_blocked(self) -> None:
        try:
            self.blocked_path.unlink()
        except FileNotFoundError:
            pass

    def _write_blocked(self, head: str, report: Path | None, res: audit_git.AuditResult) -> None:
        counts = res.counts
        lines = [
            "СИНХРОНИЗАЦИЯ ОСТАНОВЛЕНА: входящие изменения не прошли проверку.",
            f"origin/main: {head[:12]}",
            f"вердикт: {res.verdict.upper()}  high={counts['high']}  medium={counts['medium']}",
            f"отчёт: {report if report else '(нет)'}",
            "",
            "Изменения НЕ подтянуты в рабочую копию.",
            "Посмотри отчёт, затем попроси проверить изменения (III) или проверь сам.",
            "Если всё чисто — запусти accept.bat (подтвердить) и синк подтянет изменения.",
            "Если это вирус — просто не подтверждай; попроси друга убрать файлы из GitHub.",
        ]
        content = "\n".join(lines) + "\n"
        try:
            if self.blocked_path.is_file() and self.blocked_path.read_text(encoding="utf-8") == content:
                return
        except OSError:
            pass
        self.blocked_path.write_text(content, encoding="utf-8")

    # --- основной такт ----------------------------------------------------

    def run_once(self) -> list[str]:
        events: list[str] = []
        self.prepare()
        assert self.git_dir is not None and self.current_branch is not None

        busy = self._operation_in_progress()
        if busy:
            return events

        if self._changes():
            if not self.auto_commit:
                return events
            events.extend(self._commit_all())

        fetch = self._fetch()
        if fetch.returncode != 0:
            detail = _first_line(fetch.stderr) or _first_line(fetch.stdout) or "без вывода"
            events.append(f"fetch не удался: {detail}")
            return events

        if self.git("rev-parse", "--verify", "--quiet", self._remote_ref()).returncode != 0:
            events.extend(self._push("ветка создана"))
            return events

        ahead, behind = self._divergence()

        if behind == 0 and self._read_marker() is not None:
            self._clear_marker()

        if behind > 0:
            head_sha = self._head()
            remote_sha = self._remote_sha()
            marker = self._read_marker()
            if marker is not None:
                if marker == (head_sha, remote_sha, self.branch):
                    return events
                self._clear_marker()

            base = self._merge_base()
            key = f"{remote_sha}|{base}|v{audit_git.AUDIT_VERSION}"
            allowed = True
            res: audit_git.AuditResult | None = None
            report: Path | None = None
            if self.audit_enabled:
                res, fresh, report = self._get_audit(base, remote_sha)
                if res.verdict == "block" and not self._accepted(key):
                    allowed = False
                    if fresh:
                        counts = res.counts
                        events.append(
                            f"ВХОДЯЩИЕ: {behind} коммит(ов) из {self.remote}/{self.branch} — вердикт BLOCK "
                            f"(high={counts['high']}, medium={counts['medium']})"
                        )
                        for f in res.findings[:MAX_REPORT_LINES]:
                            loc = f"{f.path}:{f.line}" if f.line else f.path
                            extra = f" — {f.excerpt}" if f.excerpt else ""
                            events.append(f"  [{f.severity}] {loc}  {f.rule}{extra}")
                        if len(res.findings) > MAX_REPORT_LINES:
                            events.append(f"  ... ещё {len(res.findings) - MAX_REPORT_LINES} замечаний в отчёте")
                        events.append(f"СТОП: pull не выполнен. Отчёт: {report}")
                        events.append("После ручной проверки запусти accept.bat — синк подтянет изменения.")
                    self._write_blocked(remote_sha, report, res)
                    return events
                if self._accepted(key):
                    events.append(f"принято вручную: подтягиваю {behind} коммит(ов) ({remote_sha[:7]})")
                elif fresh and res.verdict == "review" and res.findings:
                    counts = res.counts
                    events.append(
                        f"ВХОДЯЩИЕ: {behind} коммит(ов) — вердикт REVIEW (high=0, medium={counts['medium']}), "
                        f"подтягиваю с предупреждением. Отчёт: {report}"
                    )
                    for f in res.findings[:5]:
                        loc = f"{f.path}:{f.line}" if f.line else f.path
                        extra = f" — {f.excerpt}" if f.excerpt else ""
                        events.append(f"  [{f.severity}] {loc}  {f.rule}{extra}")
                    if len(res.findings) > 5:
                        events.append(f"  ... ещё {len(res.findings) - 5} замечаний в отчёте")

            if self._changes():
                events.append("pull отложен: рабочая копия изменилась во время синхронизации")
                return events

            rebase = self.git("rebase", self._remote_ref(), timeout=NETWORK_TIMEOUT)
            if rebase.returncode != 0:
                if self._operation_in_progress() == "rebase":
                    self.git("rebase", "--abort")
                    now_head = self._head()
                    now_remote = self._remote_sha()
                    self._write_marker(now_head, now_remote)
                    events.append(
                        f"конфликт при подтягивании {self.remote}/{self.branch}: rebase отменён. "
                        "Разреши вручную (git pull --rebase), синхронизация ждёт"
                    )
                    return events
                detail = _first_line(rebase.stderr) or _first_line(rebase.stdout) or "без вывода"
                events.append(f"rebase не удался: {detail}")
                return events

            verdict_note = f", аудит: {res.verdict}" if (self.audit_enabled and res is not None) else ""
            events.append(
                f"получено из {self.remote}/{self.branch}: {behind} коммит(ов){verdict_note}, HEAD {self._head()[:7]}"
            )
            if self.audit_enabled and res is not None and key == str(self.state.get("accepted_key") or ""):
                self.state.pop("accepted_key", None)
                self._save_state()
            self._clear_blocked()
            self._clear_marker()
            ahead, behind = self._divergence()
            if behind != 0:
                events.append("после rebase origin/main всё ещё впереди — повторю на следующем такте")
                return events

        if ahead > 0:
            events.extend(self._push(f"{ahead} коммит(ов)"))

        return events

    def _push(self, note: str) -> list[str]:
        res = self.git("push", self.remote, f"HEAD:refs/heads/{self.branch}", timeout=NETWORK_TIMEOUT)
        if res.returncode != 0:
            detail = _first_line(res.stderr) or _first_line(res.stdout) or "без вывода"
            return [f"push не удался: {detail}"]
        self._clear_marker()
        return [f"отправлено в {self.remote}/{self.branch}: {note}"]

    # --- дополнительные режимы -------------------------------------------

    def _fetch_and_preview(self) -> tuple[int, int, str | None, audit_git.AuditResult | None, Path | None, bool]:
        """Общий код для --check и --accept. Ничего не меняет в рабочей копии."""
        self.prepare()
        fetch = self._fetch()
        if fetch.returncode != 0:
            detail = _first_line(fetch.stderr) or _first_line(fetch.stdout) or "без вывода"
            raise GuardError(f"fetch не удался: {detail}")
        if self.git("rev-parse", "--verify", "--quiet", self._remote_ref()).returncode != 0:
            raise GuardError(f"в {self.remote} нет ветки {self.branch}")
        ahead, behind = self._divergence()
        res = None
        report = None
        fresh = False
        if behind > 0 and self.audit_enabled:
            base = self._merge_base()
            remote_sha = self._remote_sha()
            res, fresh, report = self._get_audit(base, remote_sha)
        return ahead, behind, self._remote_sha(), res, report, fresh

    def check(self) -> int:
        ahead, behind, remote_sha, res, report, _fresh = self._fetch_and_preview()
        if behind == 0:
            msg = f"входящих изменений нет: {self.remote}/{self.branch} = {remote_sha[:7]}"
            if ahead:
                msg += f"; локально не отправлено коммитов: {ahead} (отправит синк)"
            self.log(msg)
            return 0

        self.log(
            f"ВХОДЯЩИЕ: {behind} коммит(ов) {self.remote}/{self.branch} ({remote_sha[:7]}), "
            f"отчёт: {report}"
        )
        if res is not None:
            print(audit_git.format_report(res, self.repo), end="")
        return 0

    def accept(self) -> int:
        _ahead, behind, remote_sha, res, report, _fresh = self._fetch_and_preview()
        if behind == 0 or res is None:
            self.log(f"входящих изменений для подтверждения нет ({remote_sha[:7]})")
            return 0
        key = str(self.state.get("audit", {}).get("key") or "")
        if not key:
            self.log("не удалось определить ключ входящих изменений")
            return 1
        self.state["accepted_key"] = key
        self._save_state()
        counts = res.counts
        self.log(
            f"подтверждено вручную: {remote_sha[:12]} ({res.verdict.upper()}, high={counts['high']}, "
            f"medium={counts['medium']}). Синк подтянет изменения на следующем такте. Отчёт: {report}"
        )
        return 0

    # --- цикл -------------------------------------------------------------

    def run_forever(self) -> int:
        self.prepare()
        assert self.current_branch is not None
        self.log(
            f"polar-koi sync запущен: {self.repo}, ветка {self.current_branch}, интервал {self.interval:g} с, "
            f"аудит входящих {'вкл' if self.audit_enabled else 'ВЫКЛ'}, "
            f"авто-коммит {'вкл' if self.auto_commit else 'выкл'}"
        )
        self.log("закрыть это окно или нажать Ctrl+C — синхронизация остановится")
        try:
            self.log(f"лог: {self.log_path}; отчёты аудита: {self.report_dir}")
        except Exception:  # noqa: BLE001 - лог не должен ронять цикл
            pass
        try:
            while True:
                self._ticks += 1
                try:
                    events = self.run_once()
                except GuardError as exc:
                    events = [f"ошибка: {exc}"]
                except Exception as exc:  # noqa: BLE001 - фоновый процесс не должен падать
                    events = [f"ошибка: {type(exc).__name__}: {exc}"]
                sig = tuple(events)
                if events:
                    if sig != self.last_events:
                        self._emit(events)
                        self.last_console = None
                elif self.last_events:
                    self._emit([])
                elif self._ticks == 1 or self._ticks % HEARTBEAT_TICKS == 0:
                    try:
                        head = self._head()
                        self.log(f"на связи: {self.current_branch} == {self.remote}/{self.branch} ({head[:7]}), жду изменений")
                    except Exception:  # noqa: BLE001
                        pass
                time.sleep(max(1.0, self.interval))
        except KeyboardInterrupt:
            self.log("остановлено (Ctrl+C)")
        return 0


def main(argv: list[str] | None = None) -> int:
    _safe_stdout()
    parser = argparse.ArgumentParser(
        description="Защищённая синхронизация polar-koi-370 с origin/main и аудит входящих коммитов."
    )
    parser.add_argument("--repo", default=r"D:\polar-koi-370", help="путь к рабочей копии")
    parser.add_argument("--interval", type=float, default=10.0, help="пауза между тактами, секунд")
    parser.add_argument("--once", action="store_true", help="выполнить один такт и выйти")
    parser.add_argument("--check", action="store_true", help="только проверить входящие изменения (без pull/push)")
    parser.add_argument("--accept", action="store_true", help="подтвердить входящие изменения после ручной проверки")
    parser.add_argument("--no-commit", action="store_true", help="не коммитить локальные изменения самому")
    parser.add_argument("--no-audit", action="store_true", help="отключить аудит входящих (не рекомендуется)")
    parser.add_argument("--branch", default="main", help="ветка (по умолчанию main)")
    parser.add_argument("--remote", default="origin", help="имя remote (по умолчанию origin)")
    args = parser.parse_args(argv)

    sync = GuardSync(
        Path(args.repo),
        GUARD_DIR,
        branch=args.branch,
        remote=args.remote,
        auto_commit=not args.no_commit,
        interval=args.interval,
        audit=not args.no_audit,
    )
    try:
        if args.check:
            return sync.check()
        if args.accept:
            return sync.accept()
        if args.once:
            sync.prepare()
            for event in sync.run_once():
                sync.log(event)
            return 0
        return sync.run_forever()
    except GuardError as exc:
        sync.log(f"polar-koi sync: {exc}")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
