#!/usr/bin/env python3
"""Фоновая синхронизация текущей ветки репозитория с origin.

За один такт скрипт:
  1) коммитит и отправляет локальные изменения (если не указан --no-commit);
  2) забирает новые коммиты из origin через git pull --rebase;
  3) отправляет локальные коммиты в origin.

Конфликты не разрешаются автоматически: rebase отменяется, метка
.git/git-sync-conflict блокирует повторные попытки, пока не изменится HEAD
или ветка в origin. Force-push скрипт не делает никогда.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

GIT_TIMEOUT = 60
NETWORK_TIMEOUT = 120
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
CONFLICT_MARKER = "git-sync-conflict"
LOG_NAME = "git-sync.log"


class GitError(RuntimeError):
    """Ошибка git или неподходящее состояние репозитория."""


def _first_line(text: str) -> str:
    for line in (text or "").splitlines():
        line = line.strip()
        if line:
            return line
    return ""


def _env() -> dict[str, str]:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GCM_INTERACTIVE"] = "never"
    return env


class GitSync:
    def __init__(
        self,
        repo: str | os.PathLike[str],
        remote: str = "origin",
        auto_commit: bool = True,
        timeout: float = GIT_TIMEOUT,
    ) -> None:
        self.repo = Path(repo)
        self.remote = remote
        self.auto_commit = auto_commit
        self.timeout = timeout
        self.git_dir: Path | None = None
        self.branch: str | None = None

    # --- git helpers -----------------------------------------------------

    def git(self, *args: str, timeout: float | None = None) -> subprocess.CompletedProcess[str]:
        cmd = ["git", "-C", str(self.repo), "-c", "core.quotepath=false", *args]
        try:
            return subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout or self.timeout,
                env=_env(),
                creationflags=CREATE_NO_WINDOW,
            )
        except subprocess.TimeoutExpired:
            return subprocess.CompletedProcess(cmd, 124, "", f"git {args[0]}: таймаут")
        except FileNotFoundError as exc:
            raise GitError("git не найден в PATH") from exc

    def _must(self, *args: str, timeout: float | None = None) -> str:
        res = self.git(*args, timeout=timeout)
        if res.returncode != 0:
            raise GitError(_first_line(res.stderr) or f"git {args[0]} завершился с кодом {res.returncode}")
        return res.stdout.strip()

    def prepare(self) -> None:
        res = self.git("rev-parse", "--absolute-git-dir", "--symbolic-full-name", "HEAD")
        if res.returncode != 0:
            raise GitError(f"{self.repo} — не git-репозиторий: {_first_line(res.stderr) or 'без вывода'}")
        lines = [line.strip() for line in res.stdout.splitlines() if line.strip()]
        if len(lines) < 2:
            raise GitError(f"{self.repo} — не удалось определить git-каталог или ветку")
        self.git_dir = Path(lines[0])
        ref = lines[1]
        if not ref.startswith("refs/heads/"):
            raise GitError("detached HEAD — синхронизация пропущена")
        self.branch = ref[len("refs/heads/"):]

    def _changes(self) -> list[str]:
        res = self.git("status", "--porcelain")
        if res.returncode != 0:
            raise GitError(_first_line(res.stderr) or "git status завершился с ошибкой")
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

    @property
    def _marker_path(self) -> Path:
        assert self.git_dir is not None
        return self.git_dir / CONFLICT_MARKER

    def _read_marker(self) -> tuple[str, str, str] | None:
        try:
            lines = self._marker_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return None
        if len(lines) < 2:
            return "", "", ""
        branch = lines[2] if len(lines) > 2 else ""
        return lines[0], lines[1], branch

    def _write_marker(self, head: str, remote: str) -> None:
        assert self.branch is not None
        self._marker_path.write_text(f"{head}\n{remote}\n{self.branch}\n", encoding="utf-8")

    def _clear_marker(self) -> None:
        try:
            self._marker_path.unlink()
        except FileNotFoundError:
            pass

    # --- actions ---------------------------------------------------------

    def _commit_all(self) -> list[str]:
        changes = self._changes()
        if not changes:
            return []
        add = self.git("add", "-A")
        if add.returncode != 0:
            raise GitError(f"git add не удался: {_first_line(add.stderr)}")
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        message = f"sync: автосохранение {stamp}"
        commit = self.git("commit", "-m", message)
        if commit.returncode != 0:
            if not self._changes():
                # Параллельный процесс успел закоммитить всё сам.
                return []
            raise GitError(
                "git commit не удался: "
                + (_first_line(commit.stderr) or _first_line(commit.stdout) or "без вывода")
            )
        return [f"закоммичено изменений: {len(changes)} ({message})"]

    def _divergence(self, remote_ref: str) -> tuple[int, int]:
        out = self._must("rev-list", "--left-right", "--count", f"HEAD...{remote_ref}")
        parts = out.split()
        if len(parts) != 2:
            raise GitError(f"не удалось сравнить HEAD с {remote_ref}")
        return int(parts[0]), int(parts[1])

    def _push(self, note: str) -> list[str]:
        assert self.branch is not None
        res = self.git("push", "-u", self.remote, f"HEAD:{self.branch}", timeout=NETWORK_TIMEOUT)
        if res.returncode != 0:
            detail = _first_line(res.stderr) or _first_line(res.stdout) or "без вывода"
            return [f"push не удался: {detail}"]
        self._clear_marker()
        return [f"отправлено в {self.remote}/{self.branch}: {note}"]

    # --- main tick -------------------------------------------------------

    def run_once(self) -> list[str]:
        events: list[str] = []
        self.prepare()
        assert self.git_dir is not None and self.branch is not None

        busy = self._operation_in_progress()
        if busy:
            return events
        if self._changes():
            if not self.auto_commit:
                return events
            events.extend(self._commit_all())

        fetch = self.git("fetch", "--prune", self.remote, timeout=NETWORK_TIMEOUT)
        if fetch.returncode != 0:
            events.append(f"fetch не удался: {_first_line(fetch.stderr) or 'без вывода'}")
            return events

        remote_ref = f"refs/remotes/{self.remote}/{self.branch}"
        if self.git("rev-parse", "--verify", "--quiet", remote_ref).returncode != 0:
            events.extend(self._push("ветка создана"))
            return events

        ahead, behind = self._divergence(remote_ref)

        if self._read_marker() is not None:
            head = self._must("rev-parse", "HEAD")
            remote_sha = self._must("rev-parse", remote_ref)
            if self._read_marker() == (head, remote_sha, self.branch) and behind > 0:
                return events
            self._clear_marker()

        if behind > 0:
            if self._changes():
                events.append("pull отложен: рабочая копия изменилась во время синхронизации")
                return events
            pull = self.git("pull", "--rebase", self.remote, self.branch, timeout=NETWORK_TIMEOUT)
            if pull.returncode != 0:
                if self._operation_in_progress() == "rebase":
                    self.git("rebase", "--abort")
                    head = self._must("rev-parse", "HEAD")
                    remote_sha = self._must("rev-parse", remote_ref)
                    self._write_marker(head, remote_sha)
                    events.append(
                        f"конфликт при подтягивании {self.remote}/{self.branch}: rebase отменён. "
                        "Разрешите вручную (git pull --rebase), синхронизация ждёт"
                    )
                    return events
                events.append(f"pull не удался: {_first_line(pull.stderr) or _first_line(pull.stdout) or 'без вывода'}")
                return events
            events.append(f"получено из {self.remote}/{self.branch}: {behind} коммит(ов)")
            # После rebase локальные коммиты (ahead) лежат поверх origin, behind = 0.

        if ahead > 0:
            events.extend(self._push(f"{ahead} коммит(ов)"))
        return events


def default_repo() -> Path:
    # ops/git-sync/git_sync.py -> корень репозитория
    here = Path(__file__).resolve()
    return here.parents[2] if len(here.parents) > 2 else Path.cwd()


def _emit(text: str) -> None:
    stream = sys.stdout
    if stream is None:
        return
    try:
        stream.write(text + "\n")
        stream.flush()
    except OSError:
        pass


def _log(log_file: Path | None, text: str) -> None:
    line = f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {text}"
    _emit(line)
    if log_file is None:
        return
    try:
        if log_file.exists() and log_file.stat().st_size > 512 * 1024:
            log_file.unlink()
        with log_file.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except OSError:
        pass


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Фоновая синхронизация текущей ветки репозитория с origin (commit/push/pull --rebase)."
    )
    parser.add_argument("--interval", type=float, default=10.0, help="пауза между тактами в секундах (по умолчанию 10)")
    parser.add_argument("--once", action="store_true", help="выполнить один такт и выйти")
    parser.add_argument(
        "--no-commit",
        action="store_true",
        help="не коммитить локальные изменения самому, только pull/push готовых коммитов",
    )
    parser.add_argument("--remote", default="origin", help="имя remote (по умолчанию origin)")
    parser.add_argument("--repo", default=str(default_repo()), help="путь к рабочей копии (по умолчанию корень этого репозитория)")
    args = parser.parse_args(argv)

    sync = GitSync(args.repo, remote=args.remote, auto_commit=not args.no_commit)
    try:
        sync.prepare()
    except GitError as exc:
        _emit(f"git-sync: {exc}")
        return 2
    assert sync.git_dir is not None and sync.branch is not None
    log_file = sync.git_dir / LOG_NAME

    if args.once:
        try:
            for event in sync.run_once():
                _emit(event)
        except GitError as exc:
            _emit(f"git-sync: {exc}")
            return 1
        return 0

    _log(
        log_file,
        f"старт: {sync.repo}, ветка {sync.branch}, интервал {args.interval:g} с, "
        f"авто-коммит {'вкл' if sync.auto_commit else 'выкл'}; лог {log_file}",
    )
    try:
        while True:
            try:
                events = sync.run_once()
            except GitError as exc:
                events = [f"ошибка: {exc}"]
            except Exception as exc:  # noqa: BLE001 - фоновый процесс не должен падать
                events = [f"ошибка: {type(exc).__name__}: {exc}"]
            for event in events:
                _log(log_file, event)
            time.sleep(max(1.0, args.interval))
    except KeyboardInterrupt:
        _log(log_file, "остановлено")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
