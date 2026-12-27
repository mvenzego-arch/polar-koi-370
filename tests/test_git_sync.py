import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ops" / "git-sync"))

import git_sync  # noqa: E402


def _run(args: list[str], *, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )


def _git(cwd: Path, *args: str, check: bool = True, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    result = _run(["git", "-C", str(cwd), *args], env=env)
    if check and result.returncode != 0:
        raise AssertionError(f"git {' '.join(args)}: {result.stderr or result.stdout}")
    return result


@unittest.skipUnless(shutil.which("git"), "нужен git")
class GitSyncTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory(prefix="git-sync-test-")
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.remote = self.tmp / "remote.git"
        init = _run(["git", "init", "--bare", "-b", "main", str(self.remote)])
        if init.returncode != 0:
            self.fail(init.stderr or init.stdout)

        self.gitconfig = self.tmp / "gitconfig"
        self.gitconfig.write_text(
            "[user]\n\tname = Test\n\temail = test@example.com\n"
            "[commit]\n\tgpgsign = false\n"
            "[core]\n\tautocrlf = false\n",
            encoding="utf-8",
        )
        env_patch = mock.patch.dict(
            os.environ,
            {"GIT_CONFIG_GLOBAL": str(self.gitconfig), "GIT_CONFIG_NOSYSTEM": "1"},
        )
        env_patch.start()
        self.addCleanup(env_patch.stop)

        self.a = self.tmp / "a"
        self.b = self.tmp / "b"
        init = _run(["git", "init", "-b", "main", str(self.a)])
        if init.returncode != 0:
            self.fail(init.stderr or init.stdout)

        (self.a / "shared.txt").write_text("base\n", encoding="utf-8")
        _git(self.a, "add", "shared.txt")
        _git(self.a, "commit", "-m", "init")
        _git(self.a, "remote", "add", "origin", str(self.remote))
        _git(self.a, "push", "-u", "origin", "main")

        clone = _run(["git", "clone", str(self.remote), str(self.b)])
        if clone.returncode != 0:
            self.fail(clone.stderr or clone.stdout)

    def _sync(self, repo: Path, **kwargs) -> list[str]:
        sync = git_sync.GitSync(repo, timeout=30, **kwargs)
        return sync.run_once()

    def test_changes_reach_other_clone(self) -> None:
        (self.a / "shared.txt").write_text("from A\n", encoding="utf-8")

        events_a = self._sync(self.a)
        self.assertTrue(any("отправлено" in event for event in events_a), events_a)
        subject = _git(self.remote, "log", "-1", "--pretty=%s", "main").stdout.strip()
        self.assertIn("sync:", subject)

        events_b = self._sync(self.b)
        self.assertTrue(any("получено" in event for event in events_b), events_b)
        self.assertEqual((self.b / "shared.txt").read_text(encoding="utf-8"), "from A\n")

        self.assertEqual(self._sync(self.b), [])
        self.assertEqual(self._sync(self.a), [])

    def test_autocommits_new_files(self) -> None:
        (self.a / "new.txt").write_text("новый файл\n", encoding="utf-8")

        events_a = self._sync(self.a)
        self.assertTrue(any("отправлено" in event for event in events_a), events_a)

        self._sync(self.b)
        self.assertEqual((self.b / "new.txt").read_text(encoding="utf-8"), "новый файл\n")

    def test_conflict_is_reported_aborted_and_resolved_manually(self) -> None:
        (self.a / "shared.txt").write_text("A first\n", encoding="utf-8")
        self._sync(self.a)
        self._sync(self.b)

        (self.a / "shared.txt").write_text("A second\n", encoding="utf-8")
        self._sync(self.a)

        (self.b / "shared.txt").write_text("B edit\n", encoding="utf-8")
        events_b = self._sync(self.b)
        self.assertTrue(any("конфликт" in event for event in events_b), events_b)
        self.assertFalse((self.b / ".git" / "rebase-merge").exists())
        self.assertFalse((self.b / ".git" / "rebase-apply").exists())
        self.assertTrue((self.b / ".git" / "git-sync-conflict").exists())
        self.assertEqual((self.b / "shared.txt").read_text(encoding="utf-8"), "B edit\n")

        # Пока конфликт не разрешён, повторные такты ничего не делают и молчат.
        self.assertEqual(self._sync(self.b), [])
        self.assertEqual((self.b / "shared.txt").read_text(encoding="utf-8"), "B edit\n")

        pull = _git(self.b, "pull", "--rebase", "origin", "main", check=False)
        self.assertNotEqual(pull.returncode, 0)
        (self.b / "shared.txt").write_text("B resolved\n", encoding="utf-8")
        _git(self.b, "add", "shared.txt")
        env = os.environ.copy()
        env["GIT_EDITOR"] = "true"
        cont = _git(self.b, "rebase", "--continue", check=False, env=env)
        self.assertEqual(cont.returncode, 0, cont.stderr or cont.stdout)

        events_b = self._sync(self.b)
        self.assertTrue(any("отправлено" in event for event in events_b), events_b)
        self.assertFalse((self.b / ".git" / "git-sync-conflict").exists())

        self._sync(self.a)
        self.assertEqual((self.a / "shared.txt").read_text(encoding="utf-8"), "B resolved\n")

    def test_no_commit_waits_for_clean_tree(self) -> None:
        (self.a / "shared.txt").write_text("dirty\n", encoding="utf-8")

        sync = git_sync.GitSync(self.a, auto_commit=False, timeout=30)
        self.assertEqual(sync.run_once(), [])
        self.assertEqual(_git(self.a, "status", "--porcelain").stdout.strip(), "M shared.txt")

        _git(self.a, "add", "shared.txt")
        _git(self.a, "commit", "-m", "change")
        events = sync.run_once()
        self.assertTrue(any("отправлено" in event for event in events), events)


if __name__ == "__main__":
    unittest.main()
