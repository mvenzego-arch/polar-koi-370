#!/usr/bin/env python3
"""Статический аудит входящих коммитов в локальном git-репозитории.

Читает объекты через `git cat-file`, ничего не выполняет, не распаковывает
архивы и не пишет файлы репозитория на диск. Вердикты:
    clean   — замечаний нет
    review  — средние замечания (новые скрипты, опасные API, обфускация, ...)
    block   — высокие замечания (exe/dll/jar, закодированный PowerShell,
              download+exec, вебхуки, кража паролей, автозагрузка, ...)

Аудит смотрит diff(base..head), где base — merge-base локального HEAD и
origin/main, поэтому проверяются только изменения удалённой стороны.
"""

from __future__ import annotations

import os
import re
import subprocess
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

AUDIT_VERSION = 2
MAX_SCAN_BYTES = 2_000_000
MAX_FINDINGS = 300
EXCERPT_LEN = 160
MAX_FILES = 400

DOC_EXTS = {"md", "markdown", "txt", "rst", "adoc"}
MEDIA_EXTS = {
    "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "mp4", "webm", "mov", "mkv", "avi",
    "wav", "mp3", "ogg", "flac", "woff", "woff2", "ttf", "otf", "eot", "pdf",
}
HIGH_RISK_EXTS = {
    "exe", "dll", "scr", "msi", "msp", "com", "pif", "lnk", "sys", "drv", "ocx", "cpl",
    "reg", "jar", "class", "vbe", "vbs", "jse", "wsf", "wsh", "hta", "ps1", "psm1",
    "psd1", "bat", "cmd",
}
REVIEW_EXTS = {
    "sh", "bash", "zsh", "pyw", "rb", "pl", "php", "lua", "ahk", "zip", "rar", "7z",
    "tar", "gz", "tgz", "bz2", "xz", "cab", "iso", "img", "vhd", "vhdx", "dmg",
}
EXE_OWN_EXTS = {"exe", "dll", "sys", "drv", "ocx", "scr", "com", "cpl", "class", "msi"}
PK_OK_EXTS = {
    "zip", "jar", "docx", "xlsx", "pptx", "odt", "ods", "odp", "apk", "epub",
    "whl", "egg", "vsix", "nupkg", "xpi", "crx",
}

DOUBLE_EXT_RE = re.compile(
    r"(?i)\.(?:pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|bmp|txt|md|csv|json|ya?ml|zip|rar|7z|mp3|mp4|wav)"
    r"\.(?:exe|scr|bat|cmd|com|pif|ps1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|msi|dll)$"
)
BIDI_RE = re.compile("[\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff]")

AGENT_TOP_FILES = {"agents.md", "claude.md", "opencode.json", "system.md", ".cursorrules", "gemini.md"}
AGENT_DIRS = (".opencode/", ".claude/", ".cursor/", ".github/copilot", ".codex/", ".gemini/")
LOCAL_TOOLING_PATHS = {".npmrc", ".vscode/tasks.json", ".vscode/settings.json", ".vscode/extensions.json"}

# (rule, severity, regex) — проверяется построчно
CONTENT_RULES: list[tuple[str, str, re.Pattern[str]]] = [
    # --- BLOCK: исполнение кода / загрузка ---
    ("ps_encoded", "high", re.compile(
        r"(?i)\b(?:powershell|pwsh)(?:\.exe)?\b[^\n]{0,200}\s-(?:e|en|enc|encodedcommand)\b")),
    ("ps_iex", "high", re.compile(
        r"(?i)\b(?:iex|invoke-expression)\b|\[(?:system\.)?convert\]::frombase64string\b"
        r"|\bFromBase64String\s*\(")),
    ("ps_webclient_bits", "high", re.compile(
        r"(?i)\b(?:WebClient|Start-BitsTransfer|bitsadmin)\b")),
    ("download_exec", "high", re.compile(
        r"(?i)\b(?:curl|wget)\b[^\n]{0,300}(?:\|\s*(?:sudo\s+)?(?:ba|z|k|da)?sh\b"
        r"|(?:&&|;)\s*(?:chmod\s+\+x\s+\S+\s*(?:&&|;)\s*)?(?:\./|(?:ba|z|k|da)?sh\b))"
        r"|\b(?:iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n]{0,300}"
        r"(?:\|\s*(?:iex|invoke-expression)\b|(?:&&|;)\s*(?:iex|invoke-expression)\b)"
        r"|\bDownloadString\s*\(")),
    ("external_upload", "high", re.compile(
        r"(?i)\bcurl(?:\.exe)?\b[^\n]{0,200}\s(?:-F|-T|--form|--upload-file|--data-binary\s+@)"
        r"|\bInvoke-RestMethod\b[^\n]{0,200}-InFile\b"
        r"|\brequests\.(?:post|put)\s*\([^\n)]{0,200}files\s*=")),
    ("js_eval_obf", "high", re.compile(
        r"(?i)\beval\s*\(\s*(?:atob|base64|buffer\.from|decodeuri|unescape|new\s+function)\b"
        r"|new\s+function\s*\(\s*(?:atob|base64|buffer\.from)")),
    ("py_exec_obf", "high", re.compile(
        r"(?i)\bexec\s*\(\s*(?:base64|codecs\.decode|zlib\.decompress|marshal\.loads|bytes\.fromhex)\b")),
    ("activex_shell", "high", re.compile(
        r"(?i)\b(?:wscript\.shell|windows\.run|shell\.application)\b"
        r"|createobject\s*\(\s*[\"'](?:wscript\.shell|shell\.application)")),
    ("long_base64", "high", re.compile(r"[A-Za-z0-9+/]{400,}={0,2}")),
    ("base64_pipe_shell", "high", re.compile(r"(?i)base64\s+(?:-d|--decode)\b[^\n]{0,120}\|\s*(?:ba|z)?sh\b")),

    # --- BLOCK: слив данных ---
    ("webhook_exfil", "high", re.compile(
        r"(?i)(?:discord(?:app)?\.com/api/webhooks/|api\.telegram\.org/bot|hooks\.slack\.com/services/"
        r"|pastebin\.com/(?:raw/|api/)|interact\.sh|webhook\.site|requestbin|oast\.(?:fun|pro|site|live|me))")),
    ("private_key", "high", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----")),
    ("credential_access", "high", re.compile(
        r"(?i)\\AppData\\Local\\Google\\Chrome\\[^\n]{0,80}(?:Login Data|Cookies|Local State)"
        r"|\bLogin Data\b|\bLocal State\b|[\\/]Cookies\b"
        r"|\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles"
        r"|logins\.json|key[34]\.db"
        r"|CryptUnprotectData|ProtectedData\]::Unprotect"
        r"|\.ssh[\\/](?:id_(?:rsa|ed25519|ecdsa|dsa)|config|known_hosts)"
        r"|wallet\.dat|discord[\\/](?:Local Storage|leveldb)"
        r"|\.aws[\\/]credentials|\.npmrc[^\n]{0,80}_authToken|\bcmdkey\b[^\n]{0,60}/list\b")),

    # --- BLOCK: закрепление и отключение защиты ---
    ("persistence", "high", re.compile(
        r"(?i)CurrentVersion\\+Run(?:Once)?\b|schtasks(?:\.exe)?\s+/create\b|Register-ScheduledTask\b"
        r"|New-ScheduledTask\b|shell:(?:common\s+)?startup|/etc/systemd/system/|LaunchAgents"
        r"|Start Menu[\\/]Programs[\\/]Startup")),
    ("defensive_tamper", "high", re.compile(
        r"(?i)vssadmin(?:\.exe)?\s+delete\b|bcdedit\s+/set\b|wevtutil\s+cl\b|Clear-EventLog\b"
        r"|Set-MpPreference\b|Add-MpPreference\b|DisableRealtimeMonitoring\b"
        r"|DisableAntiSpyware\b|DisableAntiVirus\b|DisableSmartScreen\b|SmartScreenEnabled\b"
        r"|Set-ExecutionPolicy\s+(?:Unrestricted|Bypass)\b"
        r"|netsh(?:\.exe)?\s+advfirewall\s+set\b[^\n]{0,120}\bstate\s+off\b"
        r"|Set-NetFirewallProfile\b[^\n]{0,120}-Enabled\s+(?:False|0|No)\b"
        r"|\b(?:sc|Stop-Service|net\s+stop)\b[^\n]{0,40}\b(?:WinDefend|wscsvc|SecurityHealthService|MsMpEng|MpsSvc)\b"
        r"|taskkill(?:\.exe)?\b[^\n]{0,80}\b(?:MsMpEng|SecurityHealthService)\b")),
    ("reverse_shell", "high", re.compile(r"(?i)/dev/tcp/|\bnc\s+-e\b|\bncat\s+-e\b|\bsocat\b[^\n]{0,80}\bexec:")),
    ("account_tamper", "high", re.compile(
        r"(?i)\bnet\s+(?:user|localgroup)\b[^\n]{0,100}\/add\b|New-LocalUser\b|Add-LocalGroupMember\b")),

    # --- BLOCK: подмена git-поведения ---
    ("git_config_write", "high", re.compile(
        r"(?i)git\s+config\s+--global\b|core\.hookspath|core\.sshcommand"
        r"|git\s+config\b[^\n]{0,100}\balias\.")),
    ("git_hooks_write", "high", re.compile(r"(?i)\.git[\\/]hooks[\\/]|husky\s+install\b")),

    # --- REVIEW: средний риск ---
    ("ps_download", "medium", re.compile(
        r"(?i)\b(?:invoke-webrequest|invoke-restmethod|iwr|irm|downloadstring|downloadfile|net\.webclient)\b")),
    ("ps_exec", "medium", re.compile(
        r"(?i)\b(?:powershell|pwsh)(?:\.exe)?\b[^\n]{0,160}\s-(?:c|command|file|exec|executionpolicy|w|windowstyle|nop|noprofile|ep|bypass|hidden)\b")),
    ("subprocess_shell", "medium", re.compile(
        r"(?i)subprocess\.(?:run|popen|call|check_output|check_call|Popen)\s*\([^\n)]{0,300}shell\s*=\s*true")),
    ("os_system", "medium", re.compile(r"(?i)\bos\.(?:system|popen)\s*\(")),
    ("eval_call", "medium", re.compile(r"(?i)(?<![\w.])eval\s*\(")),
    ("exec_call", "medium", re.compile(r"(?i)(?<![\w.])exec\s*\(")),
    ("hex_blob", "medium", re.compile(r"(?:\\x[0-9a-fA-F]{2}){60,}|(?:%[0-9a-fA-F]{2}){80,}")),
    ("lolbin", "medium", re.compile(r"(?i)\b(?:certutil|rundll32|regsvr32|mshta)(?:\.exe)?\b")),
    ("hidden_window", "medium", re.compile(r"(?i)\s-(?:w|windowstyle)\s+hidden\b")),
    ("raw_ip_url", "medium", re.compile(r"https?://\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?")),
    ("shortener_url", "medium", re.compile(
        r"(?i)https?://(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|t\.me|discord\.gg)/")),
    ("miner", "medium", re.compile(r"(?i)stratum\+tcp://|xmrig|minergate|nicehash")),
    ("cmd_c", "medium", re.compile(r"(?i)\bcmd(?:\.exe)?\s*/c\b")),
    ("cscript_wscript", "medium", re.compile(r"(?i)\b(?:cscript|wscript)(?:\.exe)?\b")),
    ("reg_add", "medium", re.compile(r"(?i)\breg(?:\.exe)?\s+add\b")),
    ("shell_profile_write", "medium", re.compile(
        r"(?i)(?:>>?|tee\s+-a)\s*[^\n]{0,40}\.(?:bashrc|zshrc|bash_profile|profile)\b")),
    ("token_file", "medium", re.compile(r"(?i)(?:^|[^\w/])(?:discord[_\-]?)?tokens?\.(?:json|txt|dat)\b")),
]

WORKFLOW_TRIGGER_RE = re.compile(r"(?i)\b(?:pull_request_target|workflow_run)\b")
NPM_HOOK_RE = re.compile(r'"(?:pre|post)?(?:install|prepare|prepack|prepublish)"\s*:\s*"')
GITATTR_FILTER_RE = re.compile(r"(?i)\bfilter\s*=")


class AuditError(RuntimeError):
    """Не удалось прочитать git-объекты для аудита."""


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _git_env() -> dict[str, str]:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GCM_INTERACTIVE"] = "never"
    return env


def run_git(repo: Path, args: list[str], timeout: float = 60.0) -> subprocess.CompletedProcess[bytes]:
    cmd = ["git", "-C", str(repo), "-c", "core.quotepath=false", *args]
    try:
        return subprocess.run(
            cmd,
            capture_output=True,
            timeout=timeout,
            env=_git_env(),
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, b"", b"timeout")
    except FileNotFoundError as exc:
        raise AuditError("git не найден в PATH") from exc


def git_text(repo: Path, args: list[str], timeout: float = 60.0) -> str:
    res = run_git(repo, args, timeout=timeout)
    if res.returncode != 0:
        raise AuditError(
            f"git {' '.join(args[:3])}: "
            + (res.stderr.decode("utf-8", "replace").strip().splitlines() or ["ошибка"])[0]
        )
    return res.stdout.decode("utf-8", "replace")


def split_ext(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    return name.rsplit(".", 1)[-1].lower() if "." in name else ""


def excerpt(line: str) -> str:
    text = line.strip()
    if len(text) > EXCERPT_LEN:
        return text[: EXCERPT_LEN - 1] + "…"
    return text


@dataclass
class Finding:
    path: str
    rule: str
    severity: str
    line: int | None = None
    excerpt: str = ""

    def to_dict(self) -> dict:
        item: dict = {"path": self.path, "rule": self.rule, "severity": self.severity}
        if self.line is not None:
            item["line"] = self.line
        if self.excerpt:
            item["excerpt"] = self.excerpt
        return item


@dataclass
class CommitInfo:
    sha: str
    author: str
    date: str
    subject: str


@dataclass
class AuditResult:
    base: str
    head: str
    verdict: str = "clean"
    findings: list[Finding] = field(default_factory=list)
    files_changed: list[str] = field(default_factory=list)
    files_scanned: int = 0
    truncated: bool = False
    commits: list[CommitInfo] = field(default_factory=list)
    checked_at: str = ""

    @property
    def counts(self) -> dict[str, int]:
        high = sum(1 for f in self.findings if f.severity == "high")
        medium = sum(1 for f in self.findings if f.severity == "medium")
        return {"high": high, "medium": medium}


def add_finding(findings: list[Finding], path: str, rule: str, severity: str,
                line_no: int | None = None, line: str = "") -> None:
    if len(findings) >= MAX_FINDINGS:
        return
    findings.append(Finding(path=path, rule=rule, severity=severity,
                            line=line_no, excerpt=excerpt(line) if line else ""))


def executable_magic(data: bytes) -> str:
    if data[:2] == b"MZ":
        return "PE"
    if data[:4] == b"\x7fELF":
        return "ELF"
    if data[:4] in (b"\xfe\xed\xfa\xce", b"\xfe\xed\xfa\xcf", b"\xce\xfa\xed\xfe", b"\xcf\xfa\xed\xfe"):
        return "Mach-O"
    if data[:4] == b"\xca\xfe\xba\xbe":
        return "Java class"
    return ""


def magic_slug(magic: str) -> str:
    return magic.lower().replace("-", "").replace(" ", "_")


def check_path(path: str, mode: str, ext: str, findings: list[Finding]) -> None:
    low = path.lower()
    if BIDI_RE.search(path):
        add_finding(findings, path, "bidi_or_invisible_chars_in_path", "high")
    if DOUBLE_EXT_RE.search(path):
        add_finding(findings, path, "double_extension", "high")
    if mode == "120000":
        add_finding(findings, path, "symlink", "medium")
    if mode == "160000":
        add_finding(findings, path, "submodule", "high")
    if ext in HIGH_RISK_EXTS:
        add_finding(findings, path, "risky_file_type", "high")
    if ext in REVIEW_EXTS:
        add_finding(findings, path, "review_file_type", "medium")
    if low in AGENT_TOP_FILES or low.startswith(AGENT_DIRS):
        add_finding(findings, path, "agent_instruction_change", "high")
    if low == ".gitmodules":
        add_finding(findings, path, "gitmodules", "high")
    if low.startswith(".husky/"):
        add_finding(findings, path, "git_hook_config", "high")
    if low.startswith(".github/") and ext in ("yml", "yaml"):
        add_finding(findings, path, "ci_workflow", "medium")
    if low in LOCAL_TOOLING_PATHS:
        add_finding(findings, path, "local_tooling_config", "medium")
    if ext == "pth":
        add_finding(findings, path, "python_path_hook", "medium")


def scan_text(path: str, ext: str, text: str, findings: list[Finding]) -> None:
    lines = text.splitlines()
    for rule, severity, pattern in CONTENT_RULES:
        for idx, line in enumerate(lines, start=1):
            if pattern.search(line):
                add_finding(findings, path, rule, severity, idx, line)
                break
    if path.lower() == ".gitattributes":
        for idx, line in enumerate(lines, start=1):
            if GITATTR_FILTER_RE.search(line):
                add_finding(findings, path, "gitattributes_filter", "high", idx, line)
                break
    if path.lower().endswith("package.json") and NPM_HOOK_RE.search(text):
        add_finding(findings, path, "npm_lifecycle_hook", "medium")
    if path.startswith(".github/") and WORKFLOW_TRIGGER_RE.search(text):
        add_finding(findings, path, "unsafe_workflow_trigger", "high")


def scan_content(path: str, ext: str, data: bytes, findings: list[Finding]) -> None:
    is_text = b"\x00" not in data[:8192]
    text = ""
    if is_text:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            is_text = False
    if not is_text:
        if ext not in REVIEW_EXTS:
            add_finding(findings, path, "binary_content", "medium", None, data[:16].hex())
        return
    scan_text(path, ext, text, findings)


def changed_entries(repo: Path, base: str, head: str) -> list[tuple[str, str, str, str]]:
    """[(status, path, dst_mode, dst_sha)] для изменённых файлов base..head."""
    res = run_git(repo, ["diff", "--raw", "-z", "--no-renames", "--no-ext-diff", base, head])
    if res.returncode != 0:
        raise AuditError("git diff: " + res.stderr.decode("utf-8", "replace").strip()[:200])
    parts = res.stdout.split(b"\x00")
    entries: list[tuple[str, str, str, str]] = []
    i = 0
    while i < len(parts):
        meta = parts[i]
        i += 1
        if not meta.strip():
            continue
        if not meta.startswith(b":"):
            raise AuditError("неожиданный формат git diff --raw")
        fields = meta[1:].decode("utf-8", "replace").split(" ")
        if len(fields) < 5:
            raise AuditError("неожиданный формат заголовка git diff --raw")
        if i >= len(parts):
            raise AuditError("оборванный вывод git diff --raw")
        path = parts[i].decode("utf-8", "replace")
        i += 1
        _old_mode, new_mode, _old_sha, new_sha, status = fields[:5]
        entries.append((status[:1], path, new_mode, new_sha))
    return entries


def blob_bytes(repo: Path, sha: str) -> bytes:
    res = run_git(repo, ["cat-file", "blob", sha], timeout=60)
    if res.returncode != 0:
        raise AuditError(f"git cat-file blob {sha[:12]}: {res.stderr.decode('utf-8', 'replace').strip()[:160]}")
    return res.stdout


def blob_head(repo: Path, sha: str, size: int = 8) -> bytes:
    """Первые `size` байт блоба без чтения файла целиком."""
    cmd = ["git", "-C", str(repo), "-c", "core.quotepath=false", "cat-file", "blob", sha]
    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env=_git_env(),
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except FileNotFoundError as exc:
        raise AuditError("git не найден в PATH") from exc
    data = b""
    try:
        if proc.stdout is not None:
            data = proc.stdout.read(size)
    finally:
        try:
            proc.kill()
        except OSError:
            pass
        try:
            proc.wait(timeout=10)
        except Exception:  # noqa: BLE001
            pass
    return data or b""


def blob_size(repo: Path, sha: str) -> int:
    out = git_text(repo, ["cat-file", "-s", sha], timeout=30).strip()
    return int(out) if out.isdigit() else 0


def commits_in_range(repo: Path, base: str, head: str) -> list[CommitInfo]:
    out = git_text(
        repo,
        ["log", "--format=%H%x1f%an <%ae>%x1f%aI%x1f%s%x1e", "-n", "100", f"{base}..{head}"],
    )
    commits: list[CommitInfo] = []
    for chunk in out.split("\x1e"):
        chunk = chunk.strip("\n")
        if not chunk.strip():
            continue
        parts = chunk.split("\x1f")
        if len(parts) < 4:
            continue
        commits.append(CommitInfo(sha=parts[0], author=parts[1], date=parts[2], subject=parts[3]))
    return commits


def audit_range(repo: Path, base: str, head: str) -> AuditResult:
    repo = Path(repo)
    result = AuditResult(base=base, head=head, checked_at=utc_now())
    entries = changed_entries(repo, base, head)
    result.commits = commits_in_range(repo, base, head)
    result.truncated = len(entries) > MAX_FILES

    findings: list[Finding] = []
    scanned = 0
    for status, path, mode, sha in entries:
        if len(result.files_changed) < MAX_FILES:
            result.files_changed.append(f"{status} {path}")
        if status == "D":
            continue
        ext = split_ext(path)
        scanned += 1
        check_path(path, mode, ext, findings)

        if mode == "160000":
            continue

        if mode == "120000":
            data = blob_bytes(repo, sha)
            if len(data) <= 4096 and b"\x00" not in data:
                scan_text(path, ext, data.decode("utf-8", "replace"), findings)
            continue

        if ext in HIGH_RISK_EXTS:
            # расширение уже даёт BLOCK; содержимое не разбираем
            continue

        head_bytes = blob_head(repo, sha, 8)
        magic = executable_magic(head_bytes)
        if magic:
            add_finding(findings, path, f"executable_magic_{magic_slug(magic)}", "high")
            continue
        if head_bytes[:4] == b"PK\x03\x04":
            if ext not in PK_OK_EXTS:
                add_finding(findings, path, "archive_magic", "high")
            continue

        if ext in MEDIA_EXTS:
            continue

        size = blob_size(repo, sha)
        if size > MAX_SCAN_BYTES:
            add_finding(findings, path, "large_file_not_scanned", "medium")
            continue

        data = blob_bytes(repo, sha)
        scan_content(path, ext, data, findings)

    if result.truncated:
        add_finding(findings, "", "too_many_files", "high")

    result.findings = findings
    result.files_scanned = scanned
    sev = {f.severity for f in findings}
    result.verdict = "block" if "high" in sev else ("review" if "medium" in sev else "clean")
    return result


VERDICT_LABEL = {"clean": "чисто", "review": "ПРОВЕРИТЬ (средний риск)", "block": "БЛОК (высокий риск)"}


def format_report(result: AuditResult, repo: Path) -> str:
    counts = result.counts
    lines = [
        f"АУДИТ ВХОДЯЩИХ ИЗМЕНЕНИЙ  {result.checked_at}",
        f"репозиторий: {repo}",
        f"диапазон: {result.base[:12]}..{result.head[:12]}  коммитов: {len(result.commits)}  файлов: {len(result.files_changed)}  просканировано: {result.files_scanned}",
        f"вердикт: {result.verdict.upper()} ({VERDICT_LABEL[result.verdict]})  high={counts['high']}  medium={counts['medium']}",
        "",
        "КОММИТЫ:",
    ]
    for c in result.commits:
        lines.append(f"  {c.sha[:10]}  {c.date}  {c.author}  {c.subject}")
    if not result.commits:
        lines.append("  (нет)")
    lines.append("")
    lines.append("ИЗМЕНЁННЫЕ ФАЙЛЫ:")
    for f in result.files_changed:
        lines.append(f"  {f}")
    if result.truncated:
        lines.append(f"  ... и ещё (показаны первые {MAX_FILES})")
    if len(result.files_changed) == 0:
        lines.append("  (нет)")
    lines.append("")
    lines.append(f"ЗАМЕЧАНИЯ ({len(result.findings)}):")
    for f in result.findings:
        loc = f"{f.path}:{f.line}" if f.line else f.path
        extra = f" — {f.excerpt}" if f.excerpt else ""
        lines.append(f"  [{f.severity}] {loc}  {f.rule}{extra}")
    if not result.findings:
        lines.append("  (нет)")
    lines.append("")
    return "\n".join(lines)
