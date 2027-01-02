use base64::Engine as _;
use serde::Serialize;
use sha2::{Digest, Sha256};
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

/// Reads the version resource of horizon-client.exe without launching it.
/// (`horizon-client.exe --version` prints the banner but then keeps starting,
/// so spawning it just to read a version would leave a stray client process.)
#[cfg(windows)]
pub fn read_client_version(game_dir: &Path) -> Option<String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW, VS_FIXEDFILEINFO,
    };
    let exe = game_dir.join(EXE_NAME);
    if !exe.is_file() {
        return None;
    }
    let wide: Vec<u16> = exe
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let mut handle: u32 = 0;
    let size = unsafe { GetFileVersionInfoSizeW(wide.as_ptr(), &mut handle) };
    if size == 0 {
        return None;
    }
    let mut buffer: Vec<u32> = vec![0; (size as usize + 3) / 4];
    let ok = unsafe {
        GetFileVersionInfoW(
            wide.as_ptr(),
            0,
            size,
            buffer.as_mut_ptr() as *mut std::ffi::c_void,
        )
    };
    if ok == 0 {
        return None;
    }
    let sub: Vec<u16> = "\\".encode_utf16().chain(std::iter::once(0)).collect();
    let mut ptr: *mut std::ffi::c_void = std::ptr::null_mut();
    let mut len: u32 = 0;
    let queried = unsafe {
        VerQueryValueW(
            buffer.as_ptr() as *const std::ffi::c_void,
            sub.as_ptr(),
            &mut ptr,
            &mut len,
        )
    };
    if queried == 0 || ptr.is_null() || (len as usize) < std::mem::size_of::<VS_FIXEDFILEINFO>() {
        return None;
    }
    let info = unsafe { std::ptr::read_unaligned(ptr as *const VS_FIXEDFILEINFO) };
    let major = (info.dwFileVersionMS >> 16) & 0xffff;
    let minor = info.dwFileVersionMS & 0xffff;
    let patch = (info.dwFileVersionLS >> 16) & 0xffff;
    let build = info.dwFileVersionLS & 0xffff;
    if major == 0 && minor == 0 && patch == 0 && build == 0 {
        return None;
    }
    if build > 0 {
        Some(format!("Horizon {major}.{minor}.{patch}.{build}"))
    } else {
        Some(format!("Horizon {major}.{minor}.{patch}"))
    }
}

#[cfg(not(windows))]
pub fn read_client_version(_game_dir: &Path) -> Option<String> {
    None
}

pub fn read_manifest(resources_dir: &Path) -> Option<serde_json::Value> {
    let text = fs::read_to_string(resources_dir.join("horizon-resources.json")).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn scan_resources(game_dir: &Path) -> Option<(ResourcesInfo, DirScan)> {
    let dir = find_resources_dir(game_dir)?;
    let version = dir.file_name()?.to_string_lossy().to_string();
    let scan = scan_dir(&dir);
    let manifest = read_manifest(&dir);
    let manifest_resource_files = manifest
        .as_ref()
        .and_then(|m| m.get("resource_files"))
        .and_then(|v| v.as_u64());
    let minecraft = manifest
        .as_ref()
        .and_then(|m| m.get("minecraft"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let info = ResourcesInfo {
        version,
        files: scan.files,
        bytes: scan.bytes,
        manifest_resource_files,
        minecraft,
    };
    Some((info, scan))
}

pub fn scan_storage(game_dir: &Path, resources_scan: Option<&DirScan>) -> Vec<StorageSlice> {
    let mut slices: Vec<StorageSlice> = Vec::new();
    if let Some(scan) = resources_scan {
        slices.push(StorageSlice {
            key: "resources".to_string(),
            bytes: scan.bytes,
        });
    } else if find_resources_dir(game_dir).is_some() {
        let scan = scan_resources(game_dir).map(|(_, s)| s);
        if let Some(s) = scan {
            slices.push(StorageSlice {
                key: "resources".to_string(),
                bytes: s.bytes,
            });
        }
    }
    let groups = [
        ("saves", game_dir.join("saves")),
        ("screenshots", game_dir.join("screenshots")),
        ("mods", game_dir.join("mods")),
        ("cache", game_dir.join(".horizon-cache")),
    ];
    for (key, path) in groups {
        if path.is_dir() {
            let scan = scan_dir(&path);
            slices.push(StorageSlice {
                key: key.to_string(),
                bytes: scan.bytes,
            });
        }
    }
    slices
}

#[cfg(windows)]
pub fn disk_info(path: &Path) -> Option<DiskInfo> {
    use std::os::windows::ffi::OsStrExt;
    let mut target = path.to_path_buf();
    while !target.exists() {
        if !target.pop() {
            break;
        }
    }
    if target.as_os_str().is_empty() {
        return None;
    }
    let wide: Vec<u16> = target
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let mut free_available: u64 = 0;
    let mut total: u64 = 0;
    let mut total_free: u64 = 0;
    let ok = unsafe {
        windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut free_available,
            &mut total,
            &mut total_free,
        )
    };
    if ok != 0 {
        Some(DiskInfo {
            total_bytes: total,
            free_bytes: free_available,
        })
    } else {
        None
    }
}

#[cfg(not(windows))]
pub fn disk_info(_path: &Path) -> Option<DiskInfo> {
    None
}

#[cfg(windows)]
pub fn memory_info() -> SystemInfo {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    let ok = unsafe { GlobalMemoryStatusEx(&mut status) };
    if ok != 0 {
        SystemInfo {
            total_ram_bytes: status.ullTotalPhys,
            available_ram_bytes: status.ullAvailPhys,
        }
    } else {
        SystemInfo::default()
    }
}

#[cfg(not(windows))]
pub fn memory_info() -> SystemInfo {
    SystemInfo::default()
}

pub fn default_skin_data_url(game_dir: &Path) -> Option<String> {
    let resources = find_resources_dir(game_dir)?;
    let skin_path = resources
        .join("assets")
        .join("minecraft")
        .join("textures")
        .join("entity")
        .join("player")
        .join("wide")
        .join("steve.png");
    let bytes = fs::read(&skin_path).ok()?;
    Some(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

pub fn skins_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("skins")
}

pub fn read_skins(data_dir: &Path, accounts: &[String]) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let dir = skins_dir(data_dir);
    for account in accounts {
        let path = dir.join(format!("{account}.png"));
        if let Ok(bytes) = fs::read(&path) {
            map.insert(
                account.clone(),
                format!(
                    "data:image/png;base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(bytes)
                ),
            );
        }
    }
    map
}

pub fn store_skin(data_dir: &Path, account: &str, data: &str) -> Result<String, String> {
    if !validate_nick(account) {
        return Err("Некорректный ник аккаунта".to_string());
    }
    let encoded = data
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(data)
        .trim();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|_| "Не удалось прочитать PNG".to_string())?;
    if bytes.len() < 24 || bytes.len() > 2_000_000 {
        return Err("Недопустимый размер файла скина".to_string());
    }
    if &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return Err("Файл не является PNG".to_string());
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    if width != 64 || (height != 64 && height != 32) {
        return Err("Нужен PNG 64×64 или 64×32".to_string());
    }
    let dir = skins_dir(data_dir);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{account}.png")), &bytes).map_err(|e| e.to_string())?;
    Ok(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

pub fn delete_skin(data_dir: &Path, account: &str) -> Result<bool, String> {
    if !validate_nick(account) {
        return Err("Некорректный ник аккаунта".to_string());
    }
    let path = skins_dir(data_dir).join(format!("{account}.png"));
    if !path.is_file() {
        return Ok(false);
    }
    fs::remove_file(path).map_err(|e| e.to_string())?;
    Ok(true)
}

pub fn resolve_game_dir(requested: Option<String>) -> PathBuf {
    if let Some(dir) = requested {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(expand_env(trimmed));
        }
    }
    detect_game_dir().unwrap_or_default()
}

pub fn resolve_data_dir(requested: Option<String>) -> PathBuf {
    if let Some(dir) = requested {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(expand_env(trimmed));
        }
    }
    default_data_dir()
}

pub fn build_bootstrap(game_dir_req: Option<String>, data_dir_req: Option<String>) -> Bootstrap {
    let game_dir = resolve_game_dir(game_dir_req);
    let data_dir = resolve_data_dir(data_dir_req);
    let game_dir_exists = game_dir.is_dir();
    let accounts = if game_dir_exists {
        read_accounts(&game_dir)
    } else {
        Vec::new()
    };
    let active_account = if game_dir_exists {
        normalized_active(&accounts, read_active_account(&game_dir))
    } else {
        None
    };
    let resources_pair = if game_dir_exists {
        scan_resources(&game_dir)
    } else {
        None
    };
    let resources = resources_pair.as_ref().map(|(info, _)| info.clone());
    let storage = if game_dir_exists {
        scan_storage(&game_dir, resources_pair.as_ref().map(|(_, scan)| scan))
    } else {
        Vec::new()
    };
    let logs = horizon_logs_dir();
    Bootstrap {
        host_version: env!("CARGO_PKG_VERSION").to_string(),
        game_dir: game_dir.to_string_lossy().to_string(),
        data_dir: data_dir.to_string_lossy().to_string(),
        game_dir_exists,
        client_exists: game_dir.join(EXE_NAME).is_file(),
        client_version: if game_dir_exists {
            read_client_version(&game_dir)
        } else {
            None
        },
        resources,
        skins: read_skins(&data_dir, &accounts),
        default_skin: if game_dir_exists {
            default_skin_data_url(&game_dir)
        } else {
            None
        },
        saves: if game_dir_exists {
            scan_saves(&game_dir)
        } else {
            Vec::new()
        },
        options: if game_dir_exists {
            read_options(&game_dir)
        } else {
            OptionsInfo::default()
        },
        storage,
        disk: if game_dir_exists {
            disk_info(&game_dir)
        } else {
            None
        },
        system: memory_info(),
        logs_dir: if logs.is_dir() {
            Some(logs.to_string_lossy().to_string())
        } else {
            None
        },
        accounts,
        active_account,
    }
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CheckResult {
    pub ok: bool,
    pub checked: u32,
    pub missing: Vec<String>,
    pub mismatched: Vec<String>,
    pub manifest_files: u64,
    pub actual_files: u64,
    pub resources_version: String,
}

pub fn check_resource_files(game_dir: &Path) -> Result<CheckResult, String> {
    let dir = find_resources_dir(game_dir).ok_or_else(|| "Папка resources не найдена".to_string())?;
    let manifest = read_manifest(&dir).ok_or_else(|| "Не найден horizon-resources.json".to_string())?;
    let mut result = CheckResult {
        resources_version: dir
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        manifest_files: manifest
            .get("resource_files")
            .and_then(|v| v.as_u64())
            .unwrap_or(0),
        actual_files: scan_dir(&dir).files,
        ..CheckResult::default()
    };
    for required in ["assets", "data", "worldgen", "biome-parameters"] {
        if !dir.join(required).is_dir() {
            result.missing.push(format!("{required}/"));
        }
    }
    if let Some(obj) = manifest.as_object() {
        let mut keys: Vec<&String> = obj
            .keys()
            .filter(|k| k.ends_with("_files_sha256"))
            .collect();
        keys.sort();
        for key in keys {
            let Some(map) = obj.get(key).and_then(|v| v.as_object()) else {
                continue;
            };
            for (name, expected_val) in map {
                let expected = expected_val.as_str().unwrap_or("");
                if expected.is_empty() {
                    continue;
                }
                result.checked += 1;
                let file_path = dir.join(name.replace('\\', std::path::MAIN_SEPARATOR_STR));
                match fs::read(&file_path) {
                    Ok(bytes) => {
                        let digest = Sha256::digest(&bytes);
                        let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
                        if hex != expected {
                            result.mismatched.push(name.clone());
                        }
                    }
                    Err(_) => result.missing.push(name.clone()),
                }
            }
        }
    }
    result.ok = result.missing.is_empty() && result.mismatched.is_empty();
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "via-launcher-test-{label}-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn nick_validation_matches_client_names() {
        assert!(validate_nick("deijim2alpha11"));
        assert!(validate_nick("echo555"));
        assert!(!validate_nick("ab"));
        assert!(!validate_nick("bad name"));
        assert!(!validate_nick("this_nick_is_too_long"));
    }

    #[test]
    fn accounts_roundtrip_and_active_update() {
        let dir = temp_dir("accounts");
        fs::write(dir.join(ALTS_FILE), "alpha1\nbeta22\r\nalpha1\n").unwrap();
        let accounts = read_accounts(&dir);
        assert_eq!(accounts, vec!["alpha1", "beta22"]);
        write_accounts(&dir, &accounts).unwrap();
        write_active_account(&dir, "beta22").unwrap();
        assert_eq!(read_active_account(&dir).as_deref(), Some("beta22"));
        assert_eq!(
            normalized_active(&accounts, Some("missing".into())).as_deref(),
            Some("alpha1")
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn fullscreen_flag_is_written_to_options_txt() {
        let dir = temp_dir("options");
        fs::write(
            dir.join("options.txt"),
            "version:5023\r\nfullscreen:true\r\nexclusiveFullscreen:true\r\nrenderDistance:8\r\n",
        )
        .unwrap();
        assert!(apply_fullscreen(&dir, false).unwrap());
        let text = fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(text.contains("fullscreen:false\r\n"));
        assert!(text.contains("exclusiveFullscreen:false\r\n"));
        assert!(text.contains("renderDistance:8\r\n"));
        assert!(!apply_fullscreen(&dir, false).unwrap());
        let opts = read_options(&dir);
        assert_eq!(opts.fullscreen, Some(false));
        assert_eq!(opts.render_distance, Some(8));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn skin_png_validation_and_storage() {
        let dir = temp_dir("skins");
        let mut fake = vec![0u8; 24];
        fake[..8].copy_from_slice(b"\x89PNG\r\n\x1a\n");
        fake[16..20].copy_from_slice(&64u32.to_be_bytes());
        fake[20..24].copy_from_slice(&64u32.to_be_bytes());
        let encoded = base64::engine::general_purpose::STANDARD.encode(&fake);
        let url = store_skin(&dir, "alpha1", &encoded).unwrap();
        assert!(url.starts_with("data:image/png;base64,"));
        assert!(delete_skin(&dir, "alpha1").unwrap());
        fake[20..24].copy_from_slice(&30u32.to_be_bytes());
        let bad = base64::engine::general_purpose::STANDARD.encode(&fake);
        assert!(store_skin(&dir, "alpha1", &bad).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn env_expansion_keeps_unknown_variables() {
        assert_eq!(expand_env("plain/path"), "plain/path");
        assert!(expand_env("%APPDATA%\\Via").contains("Via"));
        assert_eq!(expand_env("%VIA_UNKNOWN_VAR%\\x"), "%VIA_UNKNOWN_VAR%\\x");
    }
}
