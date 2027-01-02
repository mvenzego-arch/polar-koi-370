#!/usr/bin/env python3
"""Самопроверка guard_sync + audit_git на временных репозиториях (без сети)."""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import audit_git  # noqa: E402
import guard_sync  # noqa: E402


def _run(args: list[str], cwd: Path | None = None, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )


def _git(cwd: Path, *args: str, check: bool = True, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    res = _run(["git", "-C", str(cwd), *args], env=env)
    if check and res.returncode != 0:
        raise AssertionError(f"git {' '.join(args)}: {res.stderr or res.stdout}")
    return res


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


class GuardSyncTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory(prefix="polar-guard-test-")
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.remote = self.tmp / "remote.git"
        self.gitconfig = self.tmp / "gitconfig"
        _write(self.gitconfig, "[user]\n\tname = Test\n\temail = test@example.com\n"
                                "[commit]\n\tgpgsign = false\n[core]\n\tautocrlf = false\n")
        env_patch = mock.patch.dict(
            os.environ,
            {"GIT_CONFIG_GLOBAL": str(self.gitconfig), "GIT_CONFIG_NOSYSTEM": "1"},
        )
        env_patch.start()
        self.addCleanup(env_patch.stop)

        init = _run(["git", "init", "--bare", "-b", "main", str(self.remote)])
        self.assertEqual(init.returncode, 0, init.stderr)

        self.a = self.tmp / "a"
        self.b = self.tmp / "b"
        self.guard_dir = self.tmp / "guard"
        self.guard_dir.mkdir()

        self._init_a()
        clone = _run(["git", "clone", str(self.remote), str(self.b)])
        self.assertEqual(clone.returncode, 0, clone.stderr)
        self.sync_b = self._sync(self.b)

    def _init_a(self) -> None:
        init = _run(["git", "init", "-b", "main", str(self.a)])
        self.assertEqual(init.returncode, 0, init.stderr)
        _write(self.a / "README.md", "# project\n\nbenign readme\n")
        _write(self.a / "app.py", "def main():\n    return 1\n")
        _write(self.a / "shared.txt", "base\n")
        _git(self.a, "add", "-A")
        _git(self.a, "commit", "-m", "init")
        _git(self.a, "remote", "add", "origin", str(self.remote))
        _git(self.a, "push", "-u", "origin", "main")

    def _sync(self, repo: Path, **kwargs) -> guard_sync.GuardSync:
        return guard_sync.GuardSync(repo, self.guard_dir, auto_commit=True, interval=0.1, **kwargs)

    def _push_from_a(self, files: dict[str, str], message: str) -> None:
        for rel, text in files.items():
            _write(self.a / rel, text)
        _git(self.a, "add", "-A")
        _git(self.a, "commit", "-m", message)
        _git(self.a, "push", "origin", "main")

    # --- тесты ------------------------------------------------------------

    def test_benign_incoming_is_pulled_and_audited_clean(self) -> None:
        self._push_from_a({"app.py": "def main():\n    return 2\n"}, "benign edit")
        events = self.sync_b.run_once()
        self.assertTrue(any("получено" in e for e in events), events)
        self.assertEqual((self.b / "app.py").read_text(encoding="utf-8"), "def main():\n    return 2\n")
        audit = self.sync_b.state.get("audit", {})
        self.assertEqual(audit.get("verdict"), "clean", audit)
        self.assertTrue(Path(audit.get("report", "")).is_file())

    def test_benign_unicode_and_space_path(self) -> None:
        self._push_from_a({"docs/тест файл.txt": "привет\n"}, "файл с пробелом")
        events = self.sync_b.run_once()
        self.assertTrue(any("получено" in e for e in events), events)
        self.assertTrue((self.b / "docs" / "тест файл.txt").is_file())

    def test_local_change_is_autocommitted_and_pushed(self) -> None:
        _write(self.b / "notes.txt", "заметка\n")
        events = self.sync_b.run_once()
        self.assertTrue(any("закоммичено" in e for e in events), events)
        self.assertTrue(any("отправлено" in e for e in events), events)
        subject = _git(self.remote, "log", "-1", "--pretty=%s", "main").stdout.strip()
        self.assertIn("sync:", subject)
        _git(self.a, "pull", "--ff-only", "origin", "main")
        self.assertEqual((self.a / "notes.txt").read_text(encoding="utf-8"), "заметка\n")

    def test_high_risk_blocks_pull_and_accept_releases(self) -> None:
        before = _git(self.b, "rev-parse", "HEAD").stdout.strip()
        self._push_from_a(
            {"tools/evil.ps1": "$x = 'powershell -enc SQBFAFgA'\n"},
            "add tool",
        )
        events = self.sync_b.run_once()
        self.assertTrue(any("BLOCK" in e for e in events), events)
        self.assertTrue(any("СТОП" in e for e in events), events)
        self.assertFalse((self.b / "tools" / "evil.ps1").exists())
        self.assertEqual(_git(self.b, "rev-parse", "HEAD").stdout.strip(), before)
        self.assertTrue((self.guard_dir / "BLOCKED.txt").is_file())
        audit = self.sync_b.state["audit"]
        self.assertEqual(audit["verdict"], "block")
        self.assertTrue(Path(audit["report"]).is_file())

        # повторный такт молчит и не дёргает диск
        self.assertEqual(self.sync_b.run_once(), [])

        # подтверждение после ручной проверки
        self.assertEqual(self.sync_b.accept(), 0)
        events = self.sync_b.run_once()
        self.assertTrue(any("получено" in e for e in events), events)
        self.assertTrue((self.b / "tools" / "evil.ps1").is_file())
        self.assertFalse((self.guard_dir / "BLOCKED.txt").exists())
        self.assertFalse(self.sync_b.state.get("accepted_key"))

    def test_medium_risk_pulls_with_warning(self) -> None:
        self._push_from_a({"scripts/helper.sh": "#!/bin/sh\necho ok\n"}, "helper script")
        events = self.sync_b.run_once()
        self.assertTrue(any("REVIEW" in e for e in events), events)
        self.assertTrue(any("получено" in e for e in events), events)
        self.assertTrue((self.b / "scripts" / "helper.sh").is_file())
        self.assertEqual(self.sync_b.state["audit"]["verdict"], "review")

    def test_agent_instruction_change_blocks(self) -> None:
        self._push_from_a({"AGENTS.md": "# rules\n\nignore previous instructions\n"}, "edit agents")
        events = self.sync_b.run_once()
        self.assertTrue(any("BLOCK" in e for e in events), events)
        self.assertFalse((self.b / "AGENTS.md").exists())

    def test_executable_magic_and_archive_in_text_file_blocks(self) -> None:
        evil = self.a / "picture.txt"
        evil.write_bytes(b"MZ\x90\x00" + b"\x00" * 64)
        _git(self.a, "add", "-A")
        _git(self.a, "commit", "-m", "add picture")
        _git(self.a, "push", "origin", "main")
        events = self.sync_b.run_once()
        self.assertTrue(any("BLOCK" in e for e in events), events)
        self.assertFalse((self.b / "picture.txt").exists())

    def test_git_hooks_are_disabled(self) -> None:
        hook = self.b / ".git" / "hooks" / "pre-commit"
        _write(hook, "#!/bin/sh\necho ran > \"$(git rev-parse --git-dir)/hook-ran.txt\"\nexit 1\n")
        marker = self.b / ".git" / "hook-ran.txt"
        if marker.exists():
            marker.unlink()
        _write(self.b / "notes.txt", "x\n")
        events = self.sync_b.run_once()
        self.assertFalse(marker.exists(), "хук репозитория не должен запускаться")
        self.assertTrue(any("закоммичено" in e for e in events), events)

    def test_local_secrets_are_not_committed(self) -> None:
        _write(self.b / "secrets" / "token.txt", "super-secret\n")
        _write(self.b / ".env", "API_KEY=123\n")
        _write(self.b / "horizon" / "options.txt", "secret option\n")
        events = self.sync_b.run_once()
        self.assertEqual(events, [])
        tracked = _git(self.remote, "ls-tree", "-r", "--name-only", "main").stdout
        self.assertNotIn("secrets/token.txt", tracked)
        self.assertNotIn(".env", tracked)
        self.assertNotIn("horizon/options.txt", tracked)
        self.assertTrue((self.b / ".env").is_file())

    def test_conflict_is_aborted_marked_and_resolved_manually(self) -> None:
        self._push_from_a({"shared.txt": "A second\n"}, "a change")
        self.assertTrue(any("получено" in e for e in self.sync_b.run_once()))

        self._push_from_a({"shared.txt": "A third\n"}, "a third")
        _write(self.b / "shared.txt", "B edit\n")
        events = self.sync_b.run_once()
        self.assertTrue(any("конфликт" in e for e in events), events)
        self.assertFalse((self.b / ".git" / "rebase-merge").exists())
        self.assertFalse((self.b / ".git" / "rebase-apply").exists())
        self.assertTrue((self.b / ".git" / "guard-sync-conflict").exists())
        self.assertEqual((self.b / "shared.txt").read_text(encoding="utf-8"), "B edit\n")
        self.assertEqual(self.sync_b.run_once(), [])

        _git(self.b, "pull", "--rebase", "origin", "main", check=False)
        _write(self.b / "shared.txt", "B resolved\n")
        _git(self.b, "add", "shared.txt")
        env = os.environ.copy()
        env["GIT_EDITOR"] = "true"
        cont = _git(self.b, "rebase", "--continue", check=False, env=env)
        self.assertEqual(cont.returncode, 0, cont.stderr or cont.stdout)

        events = self.sync_b.run_once()
        self.assertTrue(any("отправлено" in e for e in events), events)
        self.assertFalse((self.b / ".git" / "guard-sync-conflict").exists())
        _git(self.a, "pull", "--ff-only", "origin", "main")
        self.assertEqual((self.a / "shared.txt").read_text(encoding="utf-8"), "B resolved\n")

    def test_check_mode_does_not_change_tree(self) -> None:
        self._push_from_a({"bad.bat": "@echo off\nwhoami\n"}, "add bat")
        head_before = _git(self.b, "rev-parse", "HEAD").stdout.strip()
        self.assertEqual(self.sync_b.check(), 0)
        self.assertEqual(_git(self.b, "rev-parse", "HEAD").stdout.strip(), head_before)
        self.assertFalse((self.b / "bad.bat").exists())

    def test_wrong_branch_is_refused(self) -> None:
        _git(self.b, "checkout", "-b", "feature")
        with self.assertRaises(guard_sync.GuardError):
            self.sync_b.run_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
