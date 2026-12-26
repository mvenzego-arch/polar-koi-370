#!/usr/bin/env python3
"""Watch the public GitHub repository for new commits, branches, tags, releases, and metadata.

The script uses only the anonymous public GitHub API: no token, no Authorization header.
A private, renamed, or missing repository is reported as "no-access" (HTTP 404).

Usage:
    python ops/polar-koi-watch/watch_polar_koi.py
    python ops/polar-koi-watch/watch_polar_koi.py --json
    python ops/polar-koi-watch/watch_polar_koi.py --repo OWNER/NAME --state PATH

Exit codes:
    0  check completed; inspect "status" (ok: unchanged, baseline, changed, no-access)
    1  network or non-404 API error; inspect "message"
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API_ROOT = "https://api.github.com"
DEFAULT_REPO = "mvenzego-arch/polar-koi-370"
HERE = Path(__file__).resolve().parent
DEFAULT_STATE = HERE / "state.json"
KEEP_SHAS = 300
COMMITS_PER_PAGE = 30
MAX_TITLE = 160


class ApiError(RuntimeError):
    def __init__(self, status: int, message: str, url: str) -> None:
        super().__init__(f"HTTP {status}: {message} ({url})")
        self.status = status
        self.message = message
        self.url = url


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def request_json(url: str) -> tuple[int, object]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "iii-polar-koi-watch/1.0",
    }
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        message = raw
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and parsed.get("message"):
                message = str(parsed["message"])
        except json.JSONDecodeError:
            pass
        return exc.code, {"message": message}
    except urllib.error.URLError as exc:
        raise ApiError(0, f"network error: {exc.reason}", url) from exc


def get_object(url: str, allow_404: bool = False) -> object | None:
    status, payload = request_json(url)
    if status == 404 and allow_404:
        return None
    if status >= 400:
        message = payload.get("message") if isinstance(payload, dict) else str(payload)
        raise ApiError(status, str(message or "request failed"), url)
    return payload


def first_line(message: str) -> str:
    line = (message or "").strip().splitlines()[0] if (message or "").strip() else ""
    if len(line) > MAX_TITLE:
        line = line[: MAX_TITLE - 1] + "…"
    return line


def fetch_snapshot(repo: str) -> dict | None:
    base = f"{API_ROOT}/repos/{repo}"
    repo_data = get_object(base, allow_404=True)
    if not isinstance(repo_data, dict):
        return None

    default_branch = str(repo_data.get("default_branch") or "main")

    commits_raw = get_object(
        f"{base}/commits?sha={urllib.parse.quote(default_branch, safe='')}&per_page={COMMITS_PER_PAGE}"
    )
    commits = []
    for item in commits_raw if isinstance(commits_raw, list) else []:
        commit = item.get("commit") or {}
        author = commit.get("author") or {}
        commits.append(
            {
                "sha": str(item.get("sha") or ""),
                "short": str(item.get("sha") or "")[:7],
                "title": first_line(str(commit.get("message") or "")),
                "author": str((item.get("author") or {}).get("login") or author.get("name") or "unknown"),
                "date": str(author.get("date") or ""),
                "url": str(item.get("html_url") or ""),
            }
        )

    branches_raw = get_object(f"{base}/branches?per_page=100")
    branches = {}
    for item in branches_raw if isinstance(branches_raw, list) else []:
        name = item.get("name")
        sha = (item.get("commit") or {}).get("sha")
        if name and sha:
            branches[str(name)] = str(sha)

    tags_raw = get_object(f"{base}/tags?per_page=100")
    tags = []
    for item in tags_raw if isinstance(tags_raw, list) else []:
        name = item.get("name")
        if name:
            tags.append(str(name))

    releases_raw = get_object(f"{base}/releases?per_page=30")
    releases = []
    for item in releases_raw if isinstance(releases_raw, list) else []:
        tag_name = item.get("tag_name")
        if not tag_name:
            continue
        releases.append(
            {
                "tag_name": str(tag_name),
                "name": str(item.get("name") or tag_name),
                "url": str(item.get("html_url") or ""),
                "published_at": str(item.get("published_at") or ""),
                "prerelease": bool(item.get("prerelease")),
                "draft": bool(item.get("draft")),
            }
        )

    return {
        "repo": repo,
        "html_url": str(repo_data.get("html_url") or f"https://github.com/{repo}"),
        "default_branch": default_branch,
        "description": str(repo_data.get("description") or ""),
        "private": bool(repo_data.get("private")),
        "visibility": str(repo_data.get("visibility") or ""),
        "pushed_at": str(repo_data.get("pushed_at") or ""),
        "updated_at": str(repo_data.get("updated_at") or ""),
        "open_issues": int(repo_data.get("open_issues_count") or 0),
        "stargazers": int(repo_data.get("stargazers_count") or 0),
        "commits": commits,
        "branches": branches,
        "tags": tags,
        "releases": releases,
    }


def load_state(path: Path) -> dict:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def save_state(path: Path, state: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def diff_and_capture(repo: str, snap: dict, prev: dict) -> tuple[dict, dict]:
    first_run = prev.get("repo") != repo
    old_shas = list(prev.get("known_shas") or []) if not first_run else []
    old_sha_set = set(old_shas)
    old_branches = dict(prev.get("branches") or {}) if not first_run else {}
    old_tags = list(prev.get("tags") or []) if not first_run else []
    old_releases = [str(r) for r in (prev.get("release_keys") or [])] if not first_run else []

    new_commits = [c for c in snap["commits"] if c["sha"] not in old_sha_set] if not first_run else []
    new_branches = [name for name in snap["branches"] if name not in old_branches] if not first_run else []
    updated_branches = [
        {"name": name, "from": old_branches[name], "to": sha}
        for name, sha in snap["branches"].items()
        if name in old_branches and old_branches[name] != sha
    ]
    new_tags = [name for name in snap["tags"] if name not in set(old_tags)]
    release_keys = [f"{r['tag_name']}:{r['published_at']}:{r['name']}" for r in snap["releases"]]
    new_releases = [r for r, key in zip(snap["releases"], release_keys) if key not in set(old_releases)]

    meta_changes = []
    if not first_run:
        for field in ("description", "default_branch", "private", "visibility", "pushed_at"):
            if prev.get(field) != snap[field]:
                meta_changes.append({"field": field, "from": prev.get(field), "to": snap[field]})

    changed = bool(
        first_run or new_commits or new_branches or updated_branches or new_tags or new_releases or meta_changes
    )
    if first_run:
        status = "baseline"
    elif changed:
        status = "changed"
    else:
        status = "unchanged"

    head = snap["commits"][0] if snap["commits"] else None
    result = {
        "status": status,
        "changed": changed,
        "first_run": first_run,
        "repo": repo,
        "url": snap["html_url"],
        "http_status": 200,
        "checked_at_utc": utc_now(),
        "default_branch": snap["default_branch"],
        "head_sha": (head["sha"] if head else ""),
        "head": head,
        "new_commits": new_commits,
        "new_branches": new_branches,
        "updated_branches": updated_branches,
        "new_tags": new_tags,
        "new_releases": new_releases,
        "meta_changes": meta_changes,
        "commits_total_seen": len(snap["commits"]),
        "branches": sorted(snap["branches"].keys()),
        "tags_total": len(snap["tags"]),
        "message": "",
    }
    if first_run:
        head_text = head["short"] if head else "no commits yet"
        result["message"] = f"baseline captured on {snap['default_branch']} at {head_text}"

    known = []
    seen = set()
    for c in snap["commits"]:
        if c["sha"] and c["sha"] not in seen:
            known.append(c["sha"])
            seen.add(c["sha"])
    for sha in old_shas:
        if sha and sha not in seen:
            known.append(sha)
            seen.add(sha)
    known = known[:KEEP_SHAS]

    state = {
        "repo": repo,
        "checked_at_utc": result["checked_at_utc"],
        "default_branch": snap["default_branch"],
        "description": snap["description"],
        "private": snap["private"],
        "visibility": snap["visibility"],
        "pushed_at": snap["pushed_at"],
        "html_url": snap["html_url"],
        "known_shas": known,
        "branches": snap["branches"],
        "tags": snap["tags"],
        "release_keys": release_keys,
    }
    return result, state


def describe_human(result: dict) -> str:
    status = result["status"]
    if status == "no-access":
        return f"{result.get('repo')}: no-access (HTTP 404) — private, renamed, or not created yet"
    if status == "error":
        return f"{result.get('repo')}: error — {result.get('message')}"

    lines = []
    lines.append(
        f"{result['checked_at_utc']} {result['repo']}: {status} "
        f"(HTTP {result.get('http_status')}, {result.get('default_branch')} @ "
        f"{str(result.get('head_sha') or 'no commits')[:7]})"
    )
    if result.get("message"):
        lines.append(f"  {result['message']}")
    head = result.get("head")
    if head:
        lines.append(f"  head {head['short']} {head['date']} {head['author']}: {head['title']}")
    for c in result.get("new_commits") or []:
        lines.append(f"  commit {c['short']} {c['date']} {c['author']}: {c['title']}")
    for name in result.get("new_branches") or []:
        lines.append(f"  new branch: {name}")
    for b in result.get("updated_branches") or []:
        lines.append(f"  branch moved: {b['name']} {b['from'][:7]} -> {b['to'][:7]}")
    for name in result.get("new_tags") or []:
        lines.append(f"  new tag: {name}")
    for r in result.get("new_releases") or []:
        lines.append(f"  new release: {r['name']} ({r['tag_name']}) {r['published_at']}")
    for m in result.get("meta_changes") or []:
        lines.append(f"  meta {m['field']}: {m['from']!r} -> {m['to']!r}")
    return "\n".join(lines)


def run(repo: str, state_path: Path) -> tuple[int, dict]:
    checked_at = utc_now()
    prev = load_state(state_path)
    try:
        snap = fetch_snapshot(repo)
    except ApiError as exc:
        result = {
            "status": "error",
            "changed": False,
            "first_run": False,
            "repo": repo,
            "url": f"https://github.com/{repo}",
            "http_status": exc.status,
            "checked_at_utc": checked_at,
            "message": str(exc),
        }
        return 1, result

    if snap is None:
        result = {
            "status": "no-access",
            "changed": False,
            "first_run": False,
            "repo": repo,
            "url": f"https://github.com/{repo}",
            "http_status": 404,
            "checked_at_utc": checked_at,
            "message": f"{repo} returned 404 — private, renamed, or not created yet",
        }
        return 0, result

    result, state = diff_and_capture(repo, snap, prev)
    save_state(state_path, state)
    return 0, result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Watch a public GitHub repository for updates.")
    parser.add_argument("--repo", default=DEFAULT_REPO, help="OWNER/NAME (default: %(default)s)")
    parser.add_argument("--state", default=str(DEFAULT_STATE), help="state file path")
    parser.add_argument("--json", action="store_true", help="emit one JSON object")
    args = parser.parse_args(argv)

    exit_code, result = run(args.repo, Path(args.state))
    if args.json:
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
        print(describe_human(result))
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
