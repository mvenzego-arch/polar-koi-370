#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod scan;

use scan::{
    apply_fullscreen, build_bootstrap, check_resource_files, delete_skin, expand_env,
    find_resources_dir, horizon_logs_dir, normalized_active, read_accounts, read_active_account,
    resolve_data_dir, store_skin, validate_nick, write_accounts, write_active_account, Bootstrap,
    CheckResult, EXE_NAME,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct Running {
    child: Child,
    job: Option<isize>,
    pid: u32,
    started: Instant,
    show_on_exit: bool,
}

#[derive(Default)]
struct AppState {
    running: Mutex<Option<Running>>,
    last_exit: Mutex<Option<ExitInfo>>,
    tray_on_close: AtomicBool,
    quitting: AtomicBool,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
struct ExitInfo {
    code: Option<i32>,
    at_ms: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BootstrapRequest {
    game_dir: Option<String>,
    data_dir: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AccountsResult {
    accounts: Vec<String>,
    active_account: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LaunchRequest {
    game_dir: String,
    args: Vec<String>,
    ram_gb: u32,
    window_mode: String,
    after_launch: String,
    show_on_exit: Option<bool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LaunchResult {
    pid: u32,
    ram_limit_applied: bool,
    started_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClientStatus {
    running: bool,
    pid: Option<u32>,
    elapsed_ms: u64,
    last_exit: Option<ExitInfo>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[tauri::command]
async fn bootstrap(request: Option<BootstrapRequest>) -> Result<Bootstrap, String> {
    let request = request.unwrap_or(BootstrapRequest {
        game_dir: None,
        data_dir: None,
    });
    tauri::async_runtime::spawn_blocking(move || build_bootstrap(request.game_dir, request.data_dir))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn account_add(game_dir: String, name: String) -> Result<AccountsResult, String> {
    let dir = PathBuf::from(expand_env(&game_dir));
    if !dir.is_dir() {
        return Err("Папка игры не найдена".to_string());
    }
    let name = name.trim().to_string();
    if !validate_nick(&name) {
        return Err("Ник: 3–16 символов, латиница, цифры и _".to_string());
    }
    let mut accounts = read_accounts(&dir);
    if accounts.iter().any(|n| n == &name) {
        return Err("Такой аккаунт уже есть".to_string());
    }
    accounts.push(name);
    write_accounts(&dir, &accounts)?;
    let stored = read_active_account(&dir);
    let active = normalized_active(&accounts, stored.clone());
    if let Some(current) = &active {
        if stored.as_deref() != Some(current.as_str()) {
            write_active_account(&dir, current)?;
        }
    }
    Ok(AccountsResult {
        accounts,
        active_account: active,
    })
}

#[tauri::command]
fn account_remove(
    game_dir: String,
    data_dir: String,
    name: String,
) -> Result<AccountsResult, String> {
    let dir = PathBuf::from(expand_env(&game_dir));
    if !dir.is_dir() {
        return Err("Папка игры не найдена".to_string());
    }
    let mut accounts = read_accounts(&dir);
    let before = accounts.len();
    accounts.retain(|n| n != &name);
    if accounts.len() == before {
        return Err("Аккаунт не найден".to_string());
    }
    write_accounts(&dir, &accounts)?;
    let active = normalized_active(&accounts, read_active_account(&dir));
    match &active {
        Some(current) => write_active_account(&dir, current)?,
        None => {
            let _ = fs::write(dir.join(scan::PLAYER_FILE), "");
        }
    }
    let data = resolve_data_dir(Some(data_dir));
    let _ = delete_skin(&data, &name);
    Ok(AccountsResult {
        accounts,
        active_account: active,
    })
}

#[tauri::command]
fn account_select(game_dir: String, name: String) -> Result<AccountsResult, String> {
    let dir = PathBuf::from(expand_env(&game_dir));
    if !dir.is_dir() {
        return Err("Папка игры не найдена".to_string());
    }
    let accounts = read_accounts(&dir);
    if !accounts.iter().any(|n| n == &name) {
        return Err("Аккаунт не найден".to_string());
    }
    write_active_account(&dir, &name)?;
    Ok(AccountsResult {
        accounts,
        active_account: Some(name),
    })
}

#[tauri::command]
fn save_skin(data_dir: String, account: String, png_base64: String) -> Result<String, String> {
    let data = resolve_data_dir(Some(data_dir));
    store_skin(&data, &account, &png_base64)
}

#[tauri::command]
fn remove_skin(data_dir: String, account: String) -> Result<bool, String> {
    let data = resolve_data_dir(Some(data_dir));
    delete_skin(&data, &account)
}

#[tauri::command]
fn check_files(game_dir: String) -> Result<CheckResult, String> {
    let dir = PathBuf::from(expand_env(&game_dir));
    check_resource_files(&dir)
}

#[tauri::command]
async fn pick_directory(initial: Option<String>) -> Option<String> {
    let mut dialog = rfd::AsyncFileDialog::new();
    if let Some(init) = initial {
        let trimmed = init.trim();
        if !trimmed.is_empty() {
            let path = PathBuf::from(expand_env(trimmed));
            if path.is_dir() {
                dialog = dialog.set_directory(&path);
            }
        }
    }
    dialog
        .pick_folder()
        .await
        .map(|handle| handle.path().to_string_lossy().to_string())
}

#[tauri::command]
fn open_folder(
    kind: String,
    game_dir: Option<String>,
    data_dir: Option<String>,
) -> Result<(), String> {
    let gd = PathBuf::from(expand_env(game_dir.unwrap_or_default().as_str()));
    let dd = resolve_data_dir(data_dir);
    let target = match kind.as_str() {
        "game" => gd.clone(),
        "screenshots" => gd.join("screenshots"),
        "resources" => find_resources_dir(&gd).unwrap_or_else(|| gd.join("resources")),
        "logs" => horizon_logs_dir(),
        "data" => {
            let _ = fs::create_dir_all(&dd);
            dd.clone()
        }
        _ => return Err("Неизвестная папка".to_string()),
    };
    if !target.exists() {
        return Err(format!("Папка не найдена: {}", target.display()));
    }
    open::that(&target).map_err(|e| e.to_string())
}

#[tauri::command]
fn window_action(app: AppHandle, state: State<AppState>, action: String) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Окно не найдено".to_string())?;
    match action.as_str() {
        "minimize" => window.minimize().map_err(|e| e.to_string()),
        "maximize" => {
            if window.is_maximized().unwrap_or(false) {
                window.unmaximize().map_err(|e| e.to_string())
            } else {
                window.maximize().map_err(|e| e.to_string())
            }
        }
        "tray" | "hide" => window.hide().map_err(|e| e.to_string()),
        "show" => {
            window.show().map_err(|e| e.to_string())?;
            window.set_focus().map_err(|e| e.to_string())
        }
        "close" => {
            if state.tray_on_close.load(Ordering::Relaxed) {
                window.hide().map_err(|e| e.to_string())
            } else {
                state.quitting.store(true, Ordering::Relaxed);
                app.exit(0);
                Ok(())
            }
        }
        "quit" => {
            state.quitting.store(true, Ordering::Relaxed);
            app.exit(0);
            Ok(())
        }
        _ => Err(format!("Неизвестное действие окна: {action}")),
    }
}

#[tauri::command]
fn configure(
    app: AppHandle,
    state: State<AppState>,
    tray_on_close: bool,
    launch_at_startup: bool,
) -> Result<(), String> {
    state
        .tray_on_close
        .store(tray_on_close, Ordering::Relaxed);
    set_autostart(launch_at_startup)?;
    let _ = app;
    Ok(())
}

#[cfg(windows)]
fn set_autostart(enabled: bool) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Run")
        .map_err(|e| e.to_string())?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let value = format!("\"{}\"", exe.display());
        key.set_value("ViaLauncher", &value)
            .map_err(|e| e.to_string())?;
    } else {
        match key.delete_value("ViaLauncher") {
            Ok(()) => {}
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            Err(err) => return Err(err.to_string()),
        }
    }
    Ok(())
}

#[cfg(not(windows))]
fn set_autostart(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn apply_memory_limit(child: &Child, ram_gb: u32) -> (Option<isize>, bool) {
    use std::mem::{size_of, zeroed};
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_PROCESS_MEMORY,
    };
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() {
            return (None, false);
        }
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_PROCESS_MEMORY;
        info.ProcessMemoryLimit = (ram_gb as usize).saturating_mul(1024 * 1024 * 1024);
        let set_ok = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const _,
            size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        let assign_ok = if set_ok != 0 {
            AssignProcessToJobObject(job, child.as_raw_handle() as _)
        } else {
            0
        };
        if set_ok == 0 || assign_ok == 0 {
            CloseHandle(job);
            return (None, false);
        }
        (Some(job as isize), true)
    }
}

#[cfg(not(windows))]
fn apply_memory_limit(_child: &Child, _ram_gb: u32) -> (Option<isize>, bool) {
    (None, false)
}

fn monitor_client(app: AppHandle, raw_handle: Option<isize>) {
    std::thread::spawn(move || {
        #[cfg(windows)]
        if let Some(handle) = raw_handle {
            unsafe {
                windows_sys::Win32::System::Threading::WaitForSingleObject(
                    handle as _,
                    windows_sys::Win32::System::Threading::INFINITE,
                );
            }
        }
        #[cfg(not(windows))]
        let _ = raw_handle;
        #[cfg(not(windows))]
        std::thread::sleep(std::time::Duration::from_millis(200));

        let state = app.state::<AppState>();
        let mut exit = ExitInfo {
            code: None,
            at_ms: now_ms(),
        };
        let mut show_on_exit = false;
        {
            let mut guard = match state.running.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            if let Some(mut run) = guard.take() {
                if let Ok(status) = run.child.wait() {
                    exit.code = status.code();
                }
                #[cfg(windows)]
                if let Some(job) = run.job {
                    unsafe {
                        windows_sys::Win32::Foundation::CloseHandle(job as _);
                    }
                }
                show_on_exit = run.show_on_exit;
                exit.at_ms = now_ms();
                if let Ok(mut last) = state.last_exit.lock() {
                    *last = Some(exit.clone());
                }
            }
        }
        if show_on_exit {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        let _ = app.emit("client-exited", exit);
    });
}

#[tauri::command]
fn launch(
    app: AppHandle,
    state: State<AppState>,
    request: LaunchRequest,
) -> Result<LaunchResult, String> {
    let game_dir = PathBuf::from(expand_env(&request.game_dir));
    let exe = game_dir.join(EXE_NAME);
    if !exe.is_file() {
        return Err(format!(
            "В папке {} нет {EXE_NAME}",
            game_dir.display()
        ));
    }
    let mut guard = state
        .running
        .lock()
        .map_err(|_| "Состояние клиента недоступно".to_string())?;
    if guard.is_some() {
        return Err("Клиент уже запущен".to_string());
    }
    let _ = apply_fullscreen(&game_dir, request.window_mode == "fullscreen");

    let mut cmd = Command::new(&exe);
    cmd.args(&request.args)
        .current_dir(&game_dir)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let child = cmd
        .spawn()
        .map_err(|e| format!("Не удалось запустить {EXE_NAME}: {e}"))?;
    let pid = child.id();
    #[cfg(windows)]
    let raw_handle = Some(child.as_raw_handle() as isize);
    #[cfg(not(windows))]
    let raw_handle = None;
    let ram_gb = request.ram_gb.clamp(1, 256);
    let (job, ram_limit_applied) = apply_memory_limit(&child, ram_gb);

    let show_on_exit = request.after_launch == "hide" && request.show_on_exit.unwrap_or(true);
    *guard = Some(Running {
        child,
        job,
        pid,
        started: Instant::now(),
        show_on_exit,
    });
    drop(guard);
    if let Ok(mut last) = state.last_exit.lock() {
        *last = None;
    }
    monitor_client(app.clone(), raw_handle);

    match request.after_launch.as_str() {
        "minimize" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.minimize();
            }
        }
        "hide" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.hide();
            }
        }
        "close" => {
            state.quitting.store(true, Ordering::Relaxed);
            app.exit(0);
        }
        _ => {}
    }

    Ok(LaunchResult {
        pid,
        ram_limit_applied,
        started_ms: now_ms(),
    })
}

#[tauri::command]
fn stop_client(state: State<AppState>) -> Result<bool, String> {
    let mut guard = state
        .running
        .lock()
        .map_err(|_| "Состояние клиента недоступно".to_string())?;
    if let Some(run) = guard.as_mut() {
        match run.child.kill() {
            Ok(()) => Ok(true),
            Err(err) if err.kind() == std::io::ErrorKind::InvalidInput => Ok(false),
            Err(err) => Err(err.to_string()),
        }
    } else {
        Ok(false)
    }
}

#[tauri::command]
fn client_status(state: State<AppState>) -> ClientStatus {
    let (running, pid, elapsed_ms) = match state.running.lock() {
        Ok(guard) => match guard.as_ref() {
            Some(run) => (true, Some(run.pid), run.started.elapsed().as_millis() as u64),
            None => (false, None, 0),
        },
        Err(_) => (false, None, 0),
    };
    let last_exit = state.last_exit.lock().ok().and_then(|g| g.clone());
    ClientStatus {
        running,
        pid,
        elapsed_ms,
        last_exit,
    }
}

fn main() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            account_add,
            account_remove,
            account_select,
            save_skin,
            remove_skin,
            check_files,
            pick_directory,
            open_folder,
            window_action,
            configure,
            launch,
            stop_client,
            client_status
        ])
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Открыть", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;
            let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))?;
            let _tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .tooltip("Via Launcher")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        let state = app.state::<AppState>();
                        state.quitting.store(true, Ordering::Relaxed);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let state = window.app_handle().state::<AppState>();
                if state.tray_on_close.load(Ordering::Relaxed)
                    && !state.quitting.load(Ordering::Relaxed)
                {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("ошибка запуска Via Launcher");
}
