use base64::Engine as _;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const EXE_NAME: &str = "horizon-client.exe";
pub const ALTS_FILE: &str = "via-alts.txt";
pub const PLAYER_FILE: &str = "horizon-player.txt";

pub fn expand_env(input: &str) -> String {
    let mut out = String::new();
    let mut rest = input;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        if let Some(end) = after.find('%') {
            let var = &after[..end];
            match std::env::var(var) {
                Ok(val) => out.push_str(&val),
                Err(_) => {
                    out.push('%');
                    out.push_str(var);
                    out.push('%');
                }
            }
            rest = &after[end + 1..];
        } else {
            out.push('%');
            out.push_str(after);
            rest = "";
            break;
        }
    }
    out.push_str(rest);
    out
}

pub fn default_data_dir() -> PathBuf {
    match std::env::var("APPDATA") {
        Ok(appdata) if !appdata.trim().is_empty() => PathBuf::from(appdata).join("Via").join("Launcher"),
        _ => PathBuf::from(".via-launcher"),
    }
}

pub fn horizon_logs_dir() -> PathBuf {
    match std::env::var("APPDATA") {
        Ok(appdata) if !appdata.trim().is_empty() => PathBuf::from(appdata).join("horizon").join("logs"),
        _ => PathBuf::from("logs"),
    }
}

pub fn detect_game_dir() -> Option<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        roots.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent().map(|p| p.to_path_buf());
        for _ in 0..8 {
            match cur.clone() {
                Some(p) => {
                    roots.push(p.clone());
                    cur = p.parent().map(|q| q.to_path_buf());
                }
                None => break,
            }
        }
    }
    for root in roots {
        let nested = root.join("horizon");
        if nested.join(EXE_NAME).is_file() {
            return Some(nested);
        }
        if root.join(EXE_NAME).is_file() {
            return Some(root);
        }
    }
    None
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SaveInfo {
    pub name: String,
    pub size_bytes: u64,
    pub modified_ms: u64,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct OptionsInfo {
    pub render_distance: Option<i32>,
    pub fullscreen: Option<bool>,
    pub max_fps: Option<i32>,
    pub data_version: Option<i32>,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ResourcesInfo {
    pub version: String,
    pub files: u64,
    pub bytes: u64,
    pub manifest_resource_files: Option<u64>,
    pub minecraft: Option<String>,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StorageSlice {
    pub key: String,
    pub bytes: u64,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub total_bytes: u64,
    pub free_bytes: u64,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub total_ram_bytes: u64,
    pub available_ram_bytes: u64,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub host_version: String,
    pub game_dir: String,
    pub data_dir: String,
    pub game_dir_exists: bool,
    pub client_exists: bool,
    pub client_version: Option<String>,
    pub resources: Option<ResourcesInfo>,
    pub accounts: Vec<String>,
    pub active_account: Option<String>,
    pub skins: HashMap<String, String>,
    pub default_skin: Option<String>,
    pub saves: Vec<SaveInfo>,
    pub options: OptionsInfo,
    pub storage: Vec<StorageSlice>,
    pub disk: Option<DiskInfo>,
    pub system: SystemInfo,
    pub logs_dir: Option<String>,
}

pub struct DirScan {
    pub bytes: u64,
    pub files: u64,
    pub modified_ms: u64,
}

pub fn scan_dir(path: &Path) -> DirScan {
    let mut scan = DirScan {
        bytes: 0,
        files: 0,
        modified_ms: 0,
    };
    if !path.is_dir() {
        return scan;
    }
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let entries = match fs::read_dir(&dir) {
            Ok(rd) => rd,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let p = entry.path();
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.is_dir() {
                stack.push(p);
            } else {
                scan.files += 1;
                scan.bytes += meta.len();
                if let Ok(modified) = meta.modified() {
                    if let Ok(d) = modified.duration_since(UNIX_EPOCH) {
                        let ms = d.as_millis() as u64;
                        if ms > scan.modified_ms {
                            scan.modified_ms = ms;
                        }
                    }
                }
            }
        }
    }
    scan
}

pub fn find_resources_dir(game_dir: &Path) -> Option<PathBuf> {
    let base = game_dir.join("resources");
    let preferred = base.join("26.3");
    if preferred.is_dir() {
        return Some(preferred);
    }
    let mut dirs: Vec<PathBuf> = fs::read_dir(&base)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_dir())
        .collect();
    dirs.sort();
    dirs.pop()
}

pub fn read_options(game_dir: &Path) -> OptionsInfo {
    let mut info = OptionsInfo::default();
    let text = match fs::read_to_string(game_dir.join("options.txt")) {
        Ok(t) => t,
        Err(_) => return info,
    };
    for line in text.lines() {
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let value = value.trim();
        match key.trim() {
            "renderDistance" => info.render_distance = value.parse().ok(),
            "fullscreen" => info.fullscreen = value.parse().ok(),
            "maxFps" => info.max_fps = value.parse().ok(),
            "version" => info.data_version = value.parse().ok(),
            _ => {}
        }
    }
    info
}

pub fn apply_fullscreen(game_dir: &Path, fullscreen: bool) -> Result<bool, String> {
    let path = game_dir.join("options.txt");
    if !path.is_file() {
        return Ok(false);
    }
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let nl = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let trailing = text.ends_with('\n');
    let mut saw_fullscreen = false;
    let mut lines: Vec<String> = Vec::new();
    for raw in text.lines() {
        let line = if let Some((key, _)) = raw.split_once(':') {
            match key.trim() {
                "fullscreen" => {
                    saw_fullscreen = true;
                    format!("fullscreen:{fullscreen}")
                }
                "exclusiveFullscreen" => "exclusiveFullscreen:false".to_string(),
                _ => raw.to_string(),
            }
        } else {
            raw.to_string()
        };
        lines.push(line);
    }
    if !saw_fullscreen {
        lines.push(format!("fullscreen:{fullscreen}"));
    }
    let mut out = lines.join(nl);
    if trailing || !saw_fullscreen {
        out.push_str(nl);
    }
    if out != text {
        fs::write(&path, out).map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}

pub fn read_accounts(game_dir: &Path) -> Vec<String> {
    let text = fs::read_to_string(game_dir.join(ALTS_FILE)).unwrap_or_default();
    let mut out: Vec<String> = Vec::new();
    for line in text.lines() {
        let name = line.trim();
        if !name.is_empty() && !out.iter().any(|n| n == name) {
            out.push(name.to_string());
        }
    }
    out
}

pub fn validate_nick(name: &str) -> bool {
    (3..=16).contains(&name.len()) && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub fn read_active_account(game_dir: &Path) -> Option<String> {
    let text = fs::read_to_string(game_dir.join(PLAYER_FILE)).ok()?;
    for line in text.lines() {
        if let Some(rest) = line.trim().strip_prefix("name:") {
            let name = rest.trim();
            if !name.is_empty() {
                return Some(name.to_string());
            }
        }
    }
    None
}

pub fn normalized_active(accounts: &[String], active: Option<String>) -> Option<String> {
    match active {
        Some(a) if accounts.iter().any(|n| n == &a) => Some(a),
        _ => accounts.first().cloned(),
    }
}

pub fn write_accounts(game_dir: &Path, accounts: &[String]) -> Result<(), String> {
    let mut text = accounts.join("\n");
    if !accounts.is_empty() {
        text.push('\n');
    }
    fs::write(game_dir.join(ALTS_FILE), text).map_err(|e| e.to_string())
}

pub fn write_active_account(game_dir: &Path, name: &str) -> Result<(), String> {
    fs::write(game_dir.join(PLAYER_FILE), format!("name:{name}\n")).map_err(|e| e.to_string())
}

pub fn scan_saves(game_dir: &Path) -> Vec<SaveInfo> {
    let saves_dir = game_dir.join("saves");
    let mut out: Vec<SaveInfo> = Vec::new();
    if let Ok(rd) = fs::read_dir(&saves_dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_dir() || !path.join("level.dat").is_file() {
                continue;
            }
            let scan = scan_dir(&path);
            out.push(SaveInfo {
                name: entry.file_name().to_string_lossy().to_string(),
                size_bytes: scan.bytes,
                modified_ms: scan.modified_ms,
            });
        }
    }
    out.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    out
}

pub fn read_client_version(game_dir: &Path) -> Option<String> {
    let exe = game_dir.join(EXE_NAME);
    if !exe.is_file() {
        return None;
    }
    let mut cmd = std::process::Command::new(&exe);
    cmd.arg("--version")
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let output = cmd.output().ok()?;
    let text = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with("Horizon ") {
            return Some(line.to_string());
        }
    }
    text.lines()
        .map(str::trim)
        .find(|l| l.starts_with("Horizon "))
        .map(|l| l.to_string())
}

// __PART2__
