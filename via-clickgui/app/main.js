const { app, BrowserWindow, ipcMain, screen, desktopCapturer, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const readline = require('readline');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const AUTO_OPEN = process.argv.includes('--open');
const LOG_PATH = path.join(app.getPath('temp'), 'via-clickgui.log');
const CMD_PATH = path.join(app.getPath('temp'), 'via-clickgui-cmd.txt');
const startTime = Date.now();

let win = null;
let watcher = null;
let webReady = false;
let open = false;
let autoOpened = false;
let game = null;
let gameSeen = false;
let lastBoundsKey = '';
let shuttingDown = false;
let wasCapturedBeforeOpen = false;

function log(message) {
  try {
    const now = new Date();
    fs.appendFileSync(LOG_PATH, `${now.toLocaleTimeString('en-GB')}.${String(now.getMilliseconds()).padStart(3, '0')} ${message}\n`);
  } catch {}
}

function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  log(`shutdown: ${reason}`);
  try { if (watcher) watcher.kill(); } catch {}
  try { if (win && !win.isDestroyed()) win.destroy(); } catch {}
  app.quit();
}

function sendToPage(message) {
  if (!win || win.isDestroyed() || !webReady) return;
  win.webContents.send('via-host-msg', message);
}

function writeCommand(cmd) {
  try {
    fs.writeFileSync(CMD_PATH, cmd, 'utf8');
  } catch (error) {
    log(`command failed: ${error.message}`);
  }
}

function writeFocusCommand(click) {
  writeCommand(click ? 'F|1' : 'F|0');
}

function physicalToDipRect(r) {
  const scale = screen.getDisplayNearestPoint({ x: r.x, y: r.y }).scaleFactor || 1;
  const a = screen.screenToDipPoint ? screen.screenToDipPoint({ x: r.x, y: r.y }) : { x: r.x / scale, y: r.y / scale };
  const b = screen.screenToDipPoint ? screen.screenToDipPoint({ x: r.x + r.w, y: r.y + r.h }) : { x: (r.x + r.w) / scale, y: (r.y + r.h) / scale };
  return {
    x: Math.round(a.x),
    y: Math.round(a.y),
    width: Math.max(1, Math.round(b.x - a.x)),
    height: Math.max(1, Math.round(b.y - a.y))
  };
}

async function captureGameBackground(gameInfo) {
  try {
    const display = screen.getDisplayNearestPoint({ x: gameInfo.x, y: gameInfo.y });
    const scale = display.scaleFactor || 1;
    const outerW = Math.max(1, Math.round(gameInfo.outerW));
    const outerH = Math.max(1, Math.round(gameInfo.outerH));
    const sources = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width: outerW, height: outerH },
      fetchWindowIcons: false
    });
    let source = sources.find((s) => s.id.includes(`:${gameInfo.hwnd}:`));
    if (!source) source = sources.find((s) => /^Via dlc$/i.test(s.name));
    if (!source || !source.thumbnail || source.thumbnail.isEmpty()) return null;
    return {
      dataUrl: source.thumbnail.toDataURL(),
      offsetX: (gameInfo.x - gameInfo.outerX) / scale,
      offsetY: (gameInfo.y - gameInfo.outerY) / scale,
      screenW: outerW / scale,
      screenH: outerH / scale
    };
  } catch (error) {
    log(`capture failed: ${error.message}`);
    return null;
  }
}

function openOverlay() {
  if (open || !webReady || !win || !game || game.min || !game.visible) return;
  open = true;
  const bounds = physicalToDipRect(game);
  lastBoundsKey = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
  wasCapturedBeforeOpen = !game.cursorShowing;
  win.setBounds(bounds, false);
  win.webContents.executeJavaScript('window.__viaSetBackground(null)').catch(() => {});
  win.setAlwaysOnTop(true, 'screen-saver');
  win.show();
  win.focus();
  writeCommand('A');
  sendToPage({ type: 'setOpen', value: true });
  setTimeout(() => {
    if (open && win && !win.isDestroyed()) {
      win.focus();
      win.webContents.focus();
    }
  }, 70);
  log(`overlay opened ${JSON.stringify(bounds)} captured=${wasCapturedBeforeOpen}`);
  const snapshot = game;
  captureGameBackground(snapshot).then((payload) => {
    if (!open || !payload || !win || win.isDestroyed()) return;
    const script = `window.__viaSetBackground(${JSON.stringify(payload)}); (()=>{const r=document.getElementById('clickgui');return r.className+' bg='+!!document.getElementById('via-bg');})()`;
    win.webContents.executeJavaScript(script).then((res) => log(`bg set ${res}`)).catch((error) => log(`bg script failed: ${error.message}`));
  });
}

function closeOverlay(focusGame) {
  if (!open) return;
  open = false;
  sendToPage({ type: 'setOpen', value: false });
  if (win && !win.isDestroyed()) win.hide();
  if (focusGame) {
    writeFocusCommand(wasCapturedBeforeOpen);
  }
  log(`overlay closed focusGame=${focusGame} click=${focusGame && wasCapturedBeforeOpen}`);
}

function toggleOverlay() {
  if (open) closeOverlay(true);
  else openOverlay();
}

function onWatcherLine(line) {
  line = line.trim();
  if (!line) return;
  if (line === 'K') {
    toggleOverlay();
    return;
  }
  if (line === 'N') {
    if (gameSeen) shutdown('game exited');
    else if (Date.now() - startTime > 120000) shutdown('game window did not appear');
    return;
  }
  if (!line.startsWith('W|')) return;
  const parts = line.split('|');
  if (parts.length < 12) return;
  const rect = {
    hwnd: parts[1],
    x: parseInt(parts[2], 10) || 0,
    y: parseInt(parts[3], 10) || 0,
    w: parseInt(parts[4], 10) || 0,
    h: parseInt(parts[5], 10) || 0,
    outerX: parseInt(parts[6], 10) || 0,
    outerY: parseInt(parts[7], 10) || 0,
    outerW: parseInt(parts[8], 10) || 0,
    outerH: parseInt(parts[9], 10) || 0,
    min: parts[10] === '1',
    visible: parts[11] === '1',
    cursorShowing: parts[12] === '1'
  };
  if (rect.w <= 0 || rect.h <= 0 || rect.outerW <= 0 || rect.outerH <= 0) return;
  if (!gameSeen) {
    gameSeen = true;
    log(`game window found ${JSON.stringify(rect)}`);
  }
  game = rect;
  if (open) {
    if (rect.min || !rect.visible) {
      closeOverlay(true);
      return;
    }
    const bounds = physicalToDipRect(rect);
    const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
    if (key !== lastBoundsKey && win && !win.isDestroyed()) {
      lastBoundsKey = key;
      try { win.setBounds(bounds, false); } catch {}
    }
  }
  if (AUTO_OPEN && !autoOpened && webReady) {
    autoOpened = true;
    openOverlay();
  }
}

function startWatcher() {
  const script = path.join(__dirname, 'watcher.ps1');
  watcher = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  });
  const rl = readline.createInterface({ input: watcher.stdout });
  rl.on('line', onWatcherLine);
  watcher.on('exit', () => { if (!shuttingDown) log('watcher exited'); });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    title: 'Via ClickGUI',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setMenuBarVisibility(false);
  win.setBounds({ x: -32000, y: -32000, width: 1280, height: 720 }, false);
  win.loadFile(path.join(__dirname, '..', 'web', 'clickgui.html'));
  win.webContents.on('did-fail-load', (_e, code, desc) => log(`load failed ${code} ${desc}`));
  win.on('closed', () => { win = null; });
}

ipcMain.on('via-msg', (_event, message) => {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'ready') {
    webReady = true;
    log('page ready');
    if (AUTO_OPEN && game && !autoOpened) {
      autoOpened = true;
      openOverlay();
    }
    return;
  }
  if (message.type === 'open') {
    if (message.value && !open && webReady && game) {
      openOverlay();
    } else if (!message.value && open) {
      closeOverlay(true);
    }
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  log('app ready');
  createWindow();
  startWatcher();
});

app.on('window-all-closed', (event) => {
  event.preventDefault();
});

app.on('before-quit', () => {
  try { if (watcher) watcher.kill(); } catch {}
});
