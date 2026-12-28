const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const readline = require('readline');
const net = require('net');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const AUTO_OPEN = process.argv.includes('--open');
const LOG_PATH = path.join(app.getPath('temp'), 'via-clickgui.log');
const CMD_PATH = path.join(app.getPath('temp'), 'via-clickgui-cmd.txt');
const STATE_PATH = path.join(app.getPath('temp'), 'via-clickgui-state.txt');
const startTime = Date.now();

let win = null;
let watcher = null;
let bgcap = null;
let webReady = false;
let open = false;
let autoOpened = false;
let attached = false;
let game = null;
let gameSeen = false;
let lastBoundsKey = '';
let shuttingDown = false;
let wasCapturedBeforeOpen = false;
let closeTimer = 0;
let focusTimer = 0;
let openedAt = 0;
let pendingEscapeFocus = false;
let pendingEscapeClick = false;
let hudHover = false;
let overlayClosedAt = 0;
let focusReleaseTimer = 0;
let overlayFocusable = true;

function log(message) {
  try {
    const now = new Date();
    fs.appendFileSync(LOG_PATH, `${now.toLocaleTimeString('en-GB')}.${String(now.getMilliseconds()).padStart(3, '0')} ${message}\n`);
  } catch {}
}

function writeState(value) {
  try {
    fs.writeFileSync(STATE_PATH, value ? '1' : '0', 'utf8');
  } catch (error) {
    log(`state write failed: ${error.message}`);
  }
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

function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(closeTimer);
  clearTimeout(focusReleaseTimer);
  clearInterval(focusTimer);
  pendingEscapeFocus = false;
  log(`shutdown: ${reason}`);
  writeState(false);
  try { if (watcher) watcher.kill(); } catch {}
  try { if (bgcap) bgcap.kill(); } catch {}
  try { if (win && !win.isDestroyed()) win.destroy(); } catch {}
  app.quit();
}

function sendToPage(message) {
  if (!win || win.isDestroyed() || !webReady) return;
  win.webContents.send('via-host-msg', message);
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

function onBackgroundFrame(jpeg) {
  if (!open || !game || !webReady || !win || win.isDestroyed()) return;
  const scale = screen.getDisplayNearestPoint({ x: game.x + 1, y: game.y + 1 }).scaleFactor || 1;
  sendToPage({
    type: 'background',
    payload: {
      dataUrl: 'data:image/jpeg;base64,' + jpeg.toString('base64'),
      screenW: game.w / scale,
      screenH: game.h / scale
    }
  });
}

function applyOverlayMouseMode() {
  if (!win || win.isDestroyed()) return;
  const interactive = !!open || !!hudHover;
  if (interactive) {
    try { win.setIgnoreMouseEvents(false); } catch {}
  } else {
    try { win.setIgnoreMouseEvents(true, { forward: true }); } catch {
      try { win.setIgnoreMouseEvents(true); } catch {}
    }
  }
}

function setOverlayFocusable(value) {
  const next = !!value;
  if (overlayFocusable === next) return;
  overlayFocusable = next;
  if (!win || win.isDestroyed()) return;
  try { win.setFocusable(next); } catch {}
}

function attachOverlay() {
  if (!win || win.isDestroyed() || !webReady || !game || game.min || !game.visible) return;
  const bounds = physicalToDipRect(game);
  const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
  if (key !== lastBoundsKey) {
    lastBoundsKey = key;
    try { win.setBounds(bounds, false); } catch {}
  }
  if (!attached) {
    attached = true;
    setOverlayFocusable(false);
    applyOverlayMouseMode();
    try { win.setAlwaysOnTop(true, 'screen-saver'); } catch {}
    win.showInactive();
    log(`overlay attached ${JSON.stringify(bounds)}`);
  }
}

function openOverlay() {
  if (open || !webReady || !win || !game || game.min || !game.visible) return;
  if (!game.foreground) {
    log('open skipped: game not foreground');
    return;
  }
  if (!attached) attachOverlay();
  clearTimeout(closeTimer);
  clearTimeout(focusReleaseTimer);
  focusReleaseTimer = 0;
  pendingEscapeFocus = false;
  open = true;
  hudHover = false;
  openedAt = Date.now();
  wasCapturedBeforeOpen = !game.cursorShowing;
  const bounds = physicalToDipRect(game);
  lastBoundsKey = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
  try { win.setBounds(bounds, false); } catch {}
  writeState(true);
  sendToPage({ type: 'setOpen', value: true });
  sendGameState(game);
  clearInterval(focusTimer);
  focusTimer = setInterval(checkFocusLoss, 120);
  try {
    setOverlayFocusable(true);
    applyOverlayMouseMode();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.showInactive();
    win.moveTop();
    win.focus();
    win.webContents.focus();
  } catch (error) {
    log(`focus failed: ${error.message}`);
  }
  log(`overlay opened ${JSON.stringify(bounds)} captured=${wasCapturedBeforeOpen}`);
}

function checkFocusLoss() {
  if (!open || !win || win.isDestroyed()) return;
  if (Date.now() - openedAt < 350) return;
  if (win.isFocused()) return;
  if (game && game.foreground) return;
  log('focus left minecraft: closing overlay');
  closeOverlay(false);
}

function closeOverlay(focusGame, holdFocus = false) {
  if (!open) return;
  open = false;
  hudHover = false;
  overlayClosedAt = Date.now();
  clearTimeout(closeTimer);
  clearInterval(focusTimer);
  focusTimer = 0;
  pendingEscapeFocus = false;
  sendToPage({ type: 'setOpen', value: false });
  applyOverlayMouseMode();
  const deferUnfocus = !!(focusGame && holdFocus);
  if (!deferUnfocus) setOverlayFocusable(false);
  if (focusGame) {
    if (holdFocus) {
      pendingEscapeFocus = true;
      pendingEscapeClick = wasCapturedBeforeOpen;
      clearTimeout(focusReleaseTimer);
      focusReleaseTimer = setTimeout(() => {
        focusReleaseTimer = 0;
        if (pendingEscapeFocus && !open) {
          pendingEscapeFocus = false;
          releaseOverlayFocus(pendingEscapeClick);
        }
      }, 500);
    } else {
      clearTimeout(focusReleaseTimer);
      focusReleaseTimer = setTimeout(() => {
        focusReleaseTimer = 0;
        if (!open) writeFocusCommand(wasCapturedBeforeOpen);
      }, 40);
    }
  }
  log(`overlay closed focusGame=${focusGame} click=${focusGame && wasCapturedBeforeOpen} hold=${holdFocus}`);
  closeTimer = setTimeout(() => {
    if (open) return;
    writeState(false);
  }, 195);
}

function releaseOverlayFocus(click) {
  pendingEscapeFocus = false;
  setOverlayFocusable(false);
  clearTimeout(focusReleaseTimer);
  focusReleaseTimer = setTimeout(() => {
    focusReleaseTimer = 0;
    if (!open) writeFocusCommand(click);
  }, 40);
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
  if (parts.length < 14) return;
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
    cursorShowing: parts[12] === '1',
    foreground: parts[13] === '1'
  };
  if (rect.outerW <= 0 || rect.outerH <= 0) return;
  if (!rect.min && rect.visible && (rect.w <= 0 || rect.h <= 0)) return;
  if (!gameSeen) {
    gameSeen = true;
    log(`game window found ${JSON.stringify(rect)}`);
  }
  game = rect;
  sendGameState(rect);
  if (rect.min || !rect.visible) {
    if (open) closeOverlay(true);
    return;
  }
  if (webReady) attachOverlay();
  if (AUTO_OPEN && !autoOpened && webReady && rect.foreground) {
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

function startBackgroundCapture() {
  const script = path.join(__dirname, 'bgcap.ps1');
  bgcap = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  });
  let buffered = Buffer.alloc(0);
  bgcap.stdout.on('data', (chunk) => {
    buffered = buffered.length ? Buffer.concat([buffered, chunk]) : chunk;
    while (buffered.length >= 4) {
      const length = buffered.readUInt32LE(0);
      if (length <= 0 || length > 4 * 1024 * 1024) {
        buffered = Buffer.alloc(0);
        break;
      }
      if (buffered.length < 4 + length) break;
      const frame = buffered.subarray(4, 4 + length);
      buffered = buffered.subarray(4 + length);
      onBackgroundFrame(frame);
    }
  });
  bgcap.on('exit', () => { if (!shuttingDown) log('bgcap exited'); });
}

// ------------------------------------------------------------------ HUD control link
const CONTROL_PATH = path.join(app.getPath('temp'), 'horizon-control.json');
const controlSeq = ['state', 'status', 'state', 'effects', 'state', 'inventory', 'state', 'entities', 'state', 'messages'];
const controlLatest = { state: null, status: null, inventory: null, effects: null, entities: null, messages: null };
let controlSocket = null;
let controlBuffer = '';
let controlAuthPending = false;
let controlAuthed = false;
let controlInflight = null;
let controlTickIndex = 0;
let controlReconnectTimer = 0;
let controlPollTimer = 0;
let hudSendTimer = 0;
let lastHudSent = 0;

function sendGameState(rect) {
  if (!rect) return;
  sendToPage({
    type: 'gameState',
    payload: {
      active: !!((rect.foreground || open || Date.now() - overlayClosedAt < 350) && !rect.min && rect.visible),
      foreground: !!rect.foreground,
      minimized: !!rect.min,
      visible: !!rect.visible
    }
  });
}

function sendHud() {
  hudSendTimer = 0;
  lastHudSent = Date.now();
  if (!webReady) return;
  sendToPage({
    type: 'hudData',
    payload: {
      connected: controlAuthed,
      state: controlLatest.state,
      status: controlLatest.status,
      inventory: controlLatest.inventory,
      effects: controlLatest.effects,
      entities: controlLatest.entities,
      messages: controlLatest.messages
    }
  });
}

function scheduleHudSend(force) {
  if (force) {
    if (hudSendTimer) { clearTimeout(hudSendTimer); hudSendTimer = 0; }
    sendHud();
    return;
  }
  if (hudSendTimer) return;
  const delay = Math.max(20, 85 - (Date.now() - lastHudSent));
  hudSendTimer = setTimeout(sendHud, delay);
}

function scheduleControlReconnect(ms) {
  if (shuttingDown || controlReconnectTimer) return;
  controlReconnectTimer = setTimeout(() => {
    controlReconnectTimer = 0;
    connectControl();
  }, ms);
}

function connectControl() {
  if (controlSocket || shuttingDown) return;
  let endpoint = null;
  try {
    endpoint = JSON.parse(fs.readFileSync(CONTROL_PATH, 'utf8'));
  } catch {
    endpoint = null;
  }
  if (!endpoint || typeof endpoint !== 'object' || typeof endpoint.port !== 'number' || typeof endpoint.token !== 'string') {
    scheduleControlReconnect(900);
    return;
  }
  const sock = net.createConnection({ host: '127.0.0.1', port: endpoint.port });
  controlSocket = sock;
  controlBuffer = '';
  controlAuthPending = true;
  controlAuthed = false;
  controlInflight = null;
  sock.setNoDelay(true);
  sock.on('connect', () => {
    try { sock.write('auth ' + endpoint.token + '\n'); } catch {}
  });
  sock.on('data', (chunk) => {
    controlBuffer += chunk.toString('utf8');
    let idx = controlBuffer.indexOf('\n');
    while (idx >= 0) {
      const line = controlBuffer.slice(0, idx).trim();
      controlBuffer = controlBuffer.slice(idx + 1);
      if (line) handleControlLine(sock, line);
      if (sock !== controlSocket) break;
      idx = controlBuffer.indexOf('\n');
    }
  });
  sock.on('error', () => {});
  sock.on('close', () => {
    if (controlSocket === sock) {
      const wasConnected = controlAuthed;
      controlSocket = null;
      controlAuthed = false;
      controlAuthPending = false;
      controlInflight = null;
      if (wasConnected) scheduleHudSend(true);
    }
    scheduleControlReconnect(700);
  });
}

function handleControlLine(sock, line) {
  if (sock !== controlSocket) return;
  if (controlAuthPending) {
    controlAuthPending = false;
    if (line.indexOf('"ok"') >= 0) {
      controlAuthed = true;
      scheduleHudSend(true);
    } else {
      try { sock.destroy(); } catch {}
    }
    return;
  }
  const cmd = controlInflight;
  controlInflight = null;
  if (cmd) {
    let parsed = null;
    try { parsed = JSON.parse(line); } catch { parsed = null; }
    if (parsed && !parsed.error && !parsed.kind) controlLatest[cmd] = parsed;
    scheduleHudSend();
  }
  pumpControl(sock);
}

function pumpControl(sock) {
  if (!sock || sock !== controlSocket || !controlAuthed || controlInflight || sock.destroyed || !sock.writable) return;
  const cmd = controlSeq[controlTickIndex % controlSeq.length];
  controlTickIndex++;
  controlInflight = cmd;
  try {
    sock.write(cmd + '\n');
  } catch {
    controlInflight = null;
  }
}

function startControl() {
  connectControl();
  if (!controlPollTimer) {
    controlPollTimer = setInterval(() => {
      if (controlSocket && controlAuthed) pumpControl(controlSocket);
      else if (!controlSocket) connectControl();
    }, 95);
  }
}

function stopControl() {
  clearTimeout(controlReconnectTimer);
  clearInterval(controlPollTimer);
  clearTimeout(hudSendTimer);
  controlReconnectTimer = 0;
  controlPollTimer = 0;
  hudSendTimer = 0;
  if (controlSocket) {
    try { controlSocket.destroy(); } catch {}
    controlSocket = null;
  }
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
    alwaysOnTop: false,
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
    if (game) attachOverlay();
    if (game) sendGameState(game);
    sendHud();
    if (AUTO_OPEN && game && game.foreground && !autoOpened) {
      autoOpened = true;
      openOverlay();
    }
    return;
  }
  if (message.type === 'hudHover') {
    hudHover = !!message.value;
    applyOverlayMouseMode();
    return;
  }
  if (message.type === 'opened') {
    if (!open || !win || win.isDestroyed()) return;
    let hwnd = '';
    try {
      const handle = win.getNativeWindowHandle();
      if (handle && handle.length >= 8) hwnd = handle.readBigUInt64LE(0).toString();
      else if (handle && handle.length >= 4) hwnd = String(handle.readUInt32LE(0));
    } catch {}
    if (hwnd && hwnd !== '0') writeCommand(`A|${hwnd}`);
    return;
  }
  if (message.type === 'escapeUp') {
    if (pendingEscapeFocus && !open) {
      clearTimeout(focusReleaseTimer);
      focusReleaseTimer = 0;
      releaseOverlayFocus(pendingEscapeClick);
    }
    return;
  }

  if (message.type === 'open') {
    if (message.value && !open && webReady && game) {
      openOverlay();
    } else if (!message.value && open) {
      closeOverlay(true, !!message.holdFocus);
    }
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  log('app ready');
  writeState(false);
  try { fs.unlinkSync(CMD_PATH); } catch {}
  createWindow();
  startWatcher();
  startBackgroundCapture();
  startControl();
});

app.on('window-all-closed', (event) => {
  event.preventDefault();
});

app.on('before-quit', () => {
  stopControl();
  writeState(false);
  try { if (watcher) watcher.kill(); } catch {}
  try { if (bgcap) bgcap.kill(); } catch {}
});
