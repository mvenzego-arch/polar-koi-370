(() => {
  'use strict';

  const ICONS = window.ViaIcons || {};
  const STATE_KEY = 'via.launcher.state.v2';
  const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;
  const RESOLUTION_PRESETS = {
    '1280x720': [1280, 720],
    '1600x900': [1600, 900],
    '1920x1080': [1920, 1080],
    '2560x1440': [2560, 1440]
  };
  const WINDOW_MODES = ['fullscreen', 'windowed'];
  const AFTER_LAUNCH = ['open', 'minimize', 'hide', 'close'];
  const QUICK_MODES = ['menu', 'server', 'world'];
  const VIEW_TITLES = { home: 'Главная', accounts: 'Аккаунты', settings: 'Настройки' };
  const WINDOW_LABELS = { fullscreen: 'Полноэкранный', windowed: 'Оконный' };
  const AFTER_LABELS = { open: 'оставить открытым', minimize: 'свернуть', hide: 'скрыть при игре', close: 'закрыть' };
  const QUICK_LABELS = { menu: 'Главное меню', server: 'Сервер', world: 'Мир' };
  const STORAGE_LABELS = {
    resources: 'resources',
    saves: 'saves',
    screenshots: 'screenshots',
    mods: 'mods',
    cache: '.horizon-cache'
  };

  const DEFAULT_SETTINGS = {
    gameDir: '',
    dataDir: '',
    ramGb: 8,
    windowMode: 'windowed',
    resolutionPreset: '1920x1080',
    width: 1920,
    height: 1080,
    afterLaunch: 'open',
    renderDistance: 12,
    quickPlay: 'menu',
    server: '',
    world: '',
    extraArgs: '',
    uiSound: true,
    reduceMotion: false,
    trayOnClose: true,
    launchAtStartup: false,
    developerMode: false
  };

  const tauri = window.__TAURI__;
  const HAS_HOST = !!(tauri && tauri.core && typeof tauri.core.invoke === 'function');
  const invoke = HAS_HOST ? tauri.core.invoke.bind(tauri.core) : null;
  const tauriListen = HAS_HOST && tauri.event && typeof tauri.event.listen === 'function'
    ? tauri.event.listen.bind(tauri.event)
    : null;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function icon(name, cls = '') {
    return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
  }

  function applyIcons() {
    $$('[data-icon]').forEach((el) => {
      if (el.hasChildNodes()) return;
      el.innerHTML = icon(el.dataset.icon);
    });
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fmtError(err) {
    if (typeof err === 'string') return err;
    if (err && typeof err.message === 'string') return err.message;
    return 'Неизвестная ошибка';
  }

  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${Math.round(n)} Б`;
    const units = ['КБ', 'МБ', 'ГБ', 'ТБ'];
    let value = n / 1024;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
    return `${value.toLocaleString('ru-RU', { maximumFractionDigits: digits })} ${units[index]}`;
  }

  function formatCount(value) {
    return (Number(value) || 0).toLocaleString('ru-RU');
  }

  function formatDate(ms) {
    const time = Number(ms) || 0;
    if (!time) return '—';
    return new Date(time).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatElapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function joinPath(base, ...parts) {
    const cleanBase = String(base || '').replace(/[\\/]+$/, '');
    const sep = cleanBase.includes('\\') ? '\\' : '/';
    const tail = parts
      .map((part) => String(part ?? '').replace(/^[\\/]+|[\\/]+$/g, ''))
      .filter((part) => part.length > 0);
    return [cleanBase, ...tail].join(sep);
  }

  function quoteArg(value) {
    const text = String(value);
    if (!text) return '""';
    if (!/[\s"]/.test(text)) return text;
    return `"${text.replace(/"/g, '\\"')}"`;
  }

  function parseCliArgs(input) {
    const text = String(input || '');
    const args = [];
    let current = '';
    let quote = '';
    let active = false;
    let error = '';
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (quote) {
        if (ch === quote) {
          quote = '';
        } else if (ch === '\\' && quote === '"' && i + 1 < text.length && (text[i + 1] === '"' || text[i + 1] === '\\')) {
          current += text[i + 1];
          i += 1;
        } else {
          current += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        active = true;
      } else if (/\s/.test(ch)) {
        if (active) {
          args.push(current);
          current = '';
          active = false;
        }
      } else {
        current += ch;
        active = true;
      }
    }
    if (quote) error = 'Не закрыта кавычка в дополнительных аргументах.';
    else if (active) args.push(current);
    return { args, error };
  }

  /* ---------- Settings storage ---------- */

  let savedExisted = false;

  function readSettings(parsed) {
    const s = { ...DEFAULT_SETTINGS };
    if (!parsed || typeof parsed !== 'object') return s;
    const readString = (key, max) => {
      if (typeof parsed[key] === 'string') s[key] = parsed[key].slice(0, max);
    };
    readString('gameDir', 400);
    readString('dataDir', 400);
    readString('server', 120);
    readString('world', 200);
    readString('extraArgs', 1000);
    s.gameDir = s.gameDir.trim();
    s.dataDir = s.dataDir.trim();
    s.server = s.server.trim();
    s.world = s.world.trim();
    if (Number.isFinite(parsed.ramGb)) s.ramGb = clamp(Math.round(parsed.ramGb), 2, 64);
    if (Number.isFinite(parsed.renderDistance)) s.renderDistance = clamp(Math.round(parsed.renderDistance), 2, 64);
    if (Number.isFinite(parsed.width)) s.width = clamp(Math.round(parsed.width), 640, 7680);
    if (Number.isFinite(parsed.height)) s.height = clamp(Math.round(parsed.height), 480, 4320);
    if (WINDOW_MODES.includes(parsed.windowMode)) s.windowMode = parsed.windowMode;
    if (AFTER_LAUNCH.includes(parsed.afterLaunch)) s.afterLaunch = parsed.afterLaunch;
    if (QUICK_MODES.includes(parsed.quickPlay)) s.quickPlay = parsed.quickPlay;
    if (typeof parsed.resolutionPreset === 'string' &&
      (parsed.resolutionPreset === 'custom' || Object.prototype.hasOwnProperty.call(RESOLUTION_PRESETS, parsed.resolutionPreset))) {
      s.resolutionPreset = parsed.resolutionPreset;
    }
    for (const key of ['uiSound', 'reduceMotion', 'trayOnClose', 'launchAtStartup', 'developerMode']) {
      if (typeof parsed[key] === 'boolean') s[key] = parsed[key];
    }
    if (s.resolutionPreset !== 'custom' && RESOLUTION_PRESETS[s.resolutionPreset]) {
      s.width = RESOLUTION_PRESETS[s.resolutionPreset][0];
      s.height = RESOLUTION_PRESETS[s.resolutionPreset][1];
    }
    return s;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw === null) return { ...DEFAULT_SETTINGS };
      savedExisted = true;
      return readSettings(JSON.parse(raw));
    } catch (err) {
      savedExisted = true;
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(settings));
    } catch (err) {
      /* хранилище может быть недоступно, настройки останутся в памяти */
    }
  }

  /* ---------- State ---------- */

  let settings = loadSettings();
  const state = {
    view: 'home',
    tab: 'launch',
    phase: 'idle',
    pid: null,
    startedAt: 0,
    lastExit: null,
    lastStopped: false,
    boot: null,
    host: HAS_HOST ? 'detecting' : 'offline',
    accountBusy: false,
    checkBusy: false,
    filesCheck: { text: 'Проверка ещё не запускалась', tone: '' },
    studioUrl: null,
    studioAccount: null,
    studioOwn: false,
    viewerUnsupported: false,
    launchSeq: 0,
    stoppingRequested: false,
    initializedFromBoot: false,
    pollBusy: false,
    refreshing: false,
    bootError: ''
  };

  let bg = null;
  let viewer = null;
  let ticker = null;
  let tickCount = 0;

  function effectiveReducedMotion() {
    const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
    return !!(settings.reduceMotion || media);
  }

  /* ---------- Background shader ---------- */

  const BG_VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const BG_FRAG = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform float u_time;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_time;
  vec2 drift = vec2(t * 0.018, -t * 0.013);
  float f1 = fbm(uv * 1.35 + drift + vec2(4.2, 1.7));
  float f2 = fbm(uv * 2.1 - drift * 1.4 + f1 * 0.85 + vec2(8.3, 2.9));
  float field = f1 * 0.72 + f2 * 0.5;

  vec2 glowPos = vec2(0.34 + 0.05 * sin(t * 0.05), 0.26 + 0.035 * cos(t * 0.045));
  float glow = smoothstep(1.05, 0.0, length((uv - glowPos) * vec2(0.9, 1.0)));

  float lineA = smoothstep(0.472, 0.5, abs(fract(field * 4.6 + t * 0.008) - 0.5));
  float lineB = smoothstep(0.486, 0.5, abs(fract(f2 * 6.0 - t * 0.006 + f1 * 0.6) - 0.5));

  vec3 col = vec3(0.021, 0.027, 0.036);
  col += vec3(0.075, 0.105, 0.145) * glow * (0.28 + 0.36 * smoothstep(0.25, 0.85, f2));
  col += vec3(0.014, 0.019, 0.028) * f1;
  col += vec3(0.30, 0.39, 0.50) * lineA * (0.035 + 0.13 * glow) * smoothstep(0.2, 0.8, f2);
  col += vec3(0.17, 0.22, 0.30) * lineB * 0.11 * smoothstep(0.1, 0.9, glow);

  float vig = 1.0 - smoothstep(0.35, 1.15, length(uv * vec2(0.82, 1.0)));
  col *= mix(0.52, 1.0, vig);
  float grain = (hash(gl_FragCoord.xy + fract(t) * 61.7) - 0.5) * 0.016;
  col += grain;

  outColor = vec4(max(col, 0.0), 1.0);
}`;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function initBackground() {
    const canvas = $('#bg-canvas');
    const app = $('#app');
    const fallback = { supported: false, setReducedMotion() {} };
    if (!canvas) return fallback;
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    } catch (err) {
      gl = null;
    }
    if (!gl) {
      app.classList.add('no-webgl');
      return fallback;
    }
    const vs = compileShader(gl, gl.VERTEX_SHADER, BG_VERT);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, BG_FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      app.classList.add('no-webgl');
      return fallback;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      app.classList.add('no-webgl');
      return fallback;
    }
    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const vao = gl.createVertexArray();
    const loop = {
      supported: true,
      reduced: false,
      raf: 0,
      time: 0,
      last: 0
    };

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }

    function draw() {
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, loop.time);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    function frame(now) {
      loop.raf = 0;
      if (loop.reduced || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0, (now - loop.last) / 1000));
      loop.last = now;
      loop.time += dt * 0.62;
      draw();
      loop.raf = requestAnimationFrame(frame);
    }

    function start() {
      if (loop.raf || loop.reduced || document.hidden) return;
      loop.last = performance.now();
      loop.raf = requestAnimationFrame(frame);
    }

    function setReducedMotion(reduced) {
      const next = !!reduced;
      if (loop.reduced === next) return;
      loop.reduced = next;
      if (next) {
        if (loop.raf) cancelAnimationFrame(loop.raf);
        loop.raf = 0;
        loop.time = 24;
        draw();
      } else {
        start();
      }
    }

    window.addEventListener('resize', () => {
      if (loop.reduced) draw();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (loop.raf) cancelAnimationFrame(loop.raf);
        loop.raf = 0;
      } else if (!loop.reduced) {
        start();
      }
    });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (loop.raf) cancelAnimationFrame(loop.raf);
      loop.raf = 0;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (!loop.reduced) start();
    });

    draw();
    start();
    return loop;
  }

  /* ---------- Interface sound ---------- */

  let audioCtx = null;

  function playUiSound() {
    if (!settings.uiSound) return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.02, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch (err) {
      /* звук интерфейса не критичен для работы */
    }
  }

  /* ---------- Toasts ---------- */

  function toast(message, tone = 'info', timeout = 0) {
    const host = $('#toasts');
    if (!host) return;
    const item = document.createElement('div');
    item.className = 'toast';
    item.dataset.tone = tone;
    item.innerHTML = icon(tone === 'success' ? 'check' : tone === 'error' ? 'triangle-alert' : 'info');
    const text = document.createElement('span');
    text.textContent = message;
    item.appendChild(text);
    host.appendChild(item);
    requestAnimationFrame(() => item.classList.add('in'));
    const duration = timeout || (tone === 'error' ? 6500 : 4200);
    const close = () => {
      item.classList.remove('in');
      item.classList.add('out');
      setTimeout(() => item.remove(), 340);
    };
    const timer = setTimeout(close, duration);
    item.addEventListener('click', () => {
      clearTimeout(timer);
      close();
    });
  }

  /* ---------- Skin images ---------- */

  const imageCache = new Map();
  let imageSeq = 0;

  function loadImage(url) {
    if (!url) return Promise.reject(new Error('no skin'));
    let entry = imageCache.get(url);
    if (!entry) {
      const id = ++imageSeq;
      const promise = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('skin image'));
        img.src = url;
      });
      entry = { id, promise };
      imageCache.set(url, entry);
      if (imageCache.size > 40) {
        const oldest = imageCache.keys().next().value;
        if (oldest !== url) imageCache.delete(oldest);
      }
    }
    return entry.promise.then((img) => ({ img, id: entry.id }));
  }

  const skinInfoCache = new Map();

  function skinInfo(url) {
    if (!url) return Promise.resolve(null);
    let promise = skinInfoCache.get(url);
    if (!promise) {
      promise = new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          let slim = false;
          if (img.height >= 64) {
            try {
              const work = document.createElement('canvas');
              work.width = 64;
              work.height = 64;
              const ctx = work.getContext('2d', { willReadFrequently: true });
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(img, 0, 0);
              slim = ctx.getImageData(54, 20, 1, 1).data[3] === 0;
            } catch (err) {
              slim = false;
            }
          }
          resolve({ width: img.width, height: img.height, slim, legacy: img.height <= 32 });
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
      skinInfoCache.set(url, promise);
      if (skinInfoCache.size > 24) skinInfoCache.delete(skinInfoCache.keys().next().value);
    }
    return promise;
  }

  async function paintFace(canvas, url) {
    if (!canvas || !url) return;
    const frame = canvas.closest('.avatar-frame, .account-face');
    try {
      const loaded = await loadImage(url);
      if (!canvas.isConnected) return;
      const idText = String(loaded.id);
      if (canvas.dataset.faceId !== idText) {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(loaded.img, 8, 8, 8, 8, 0, 0, canvas.width, canvas.height);
        canvas.dataset.faceId = idText;
      }
      if (frame) frame.classList.add('has-face');
    } catch (err) {
      if (frame) frame.classList.remove('has-face');
    }
  }

  /* ---------- Host bridge ---------- */

  function setHostState(next) {
    state.host = next;
    const app = $('#app');
    if (app) app.dataset.host = next;
    const pill = $('#hostPill');
    const label = $('#hostPillText');
    if (!pill || !label) return;
    if (next === 'ok') {
      pill.dataset.tone = 'ok';
      label.textContent = 'Хост активен';
      pill.title = 'Настольный хост Tauri подключён';
    } else if (next === 'detecting') {
      pill.dataset.tone = 'idle';
      label.textContent = 'Подключение';
      pill.title = 'Проверяем локальный хост';
    } else {
      pill.dataset.tone = 'offline';
      label.textContent = HAS_HOST ? 'Хост недоступен' : 'Веб-режим';
      pill.title = HAS_HOST ? 'Не удалось получить данные хоста' : 'Настольный хост Tauri не подключён';
    }
  }

  function invokeHost(cmd, args) {
    if (!invoke) return Promise.reject(new Error('Настольный хост недоступен'));
    return invoke(cmd, args);
  }

  function maxRamGb() {
    const b = state.boot;
    const total = b && b.system ? Math.floor((b.system.totalRamBytes || 0) / (1024 ** 3)) : 0;
    return total > 0 ? clamp(total, 4, 64) : 16;
  }

  function normalizeSettingsToBoot() {
    const b = state.boot;
    if (!b) return;
    const limit = maxRamGb();
    if (settings.ramGb > limit) settings.ramGb = limit;
    if (settings.ramGb < 2) settings.ramGb = 2;
    if (b.saves && b.saves.length > 0) {
      const exists = b.saves.some((save) => save.name === settings.world);
      if (!settings.world || !exists) {
        settings.world = b.saves[0].name;
      }
    }
    saveSettings();
  }

  async function configureHost(quiet = false) {
    if (!HAS_HOST) return false;
    try {
      await invokeHost('configure', {
        trayOnClose: settings.trayOnClose,
        launchAtStartup: settings.launchAtStartup
      });
      return true;
    } catch (err) {
      if (!quiet) toast(`Не удалось применить настройки хоста: ${fmtError(err)}`, 'error');
      return false;
    }
  }

  async function ensureClientStatus() {
    if (!HAS_HOST) return;
    try {
      const st = await invokeHost('client_status');
      if (st && st.running) {
        state.phase = 'running';
        state.pid = st.pid || null;
        state.startedAt = Date.now() - (Number(st.elapsedMs) || 0);
        state.lastExit = null;
        state.lastStopped = false;
        startTicker();
      } else if (state.phase === 'idle' && st && st.lastExit) {
        state.lastExit = st.lastExit;
        state.lastStopped = false;
      }
    } catch (err) {
      /* статус подтянется при следующем обновлении или опросе */
    }
  }

  async function refreshBootstrap(options = {}) {
    if (!HAS_HOST) {
      setHostState('offline');
      renderAll();
      return false;
    }
    if (state.refreshing) return false;
    state.refreshing = true;
    const silent = !!options.silent;
    if (!silent) setHostState('detecting');
    const refreshIcon = $('#refreshWorlds .icon');
    if (refreshIcon) refreshIcon.classList.add('spin');
    try {
      const b = await invokeHost('bootstrap', {
        request: {
          gameDir: settings.gameDir || null,
          dataDir: settings.dataDir || null
        }
      });
      state.boot = b;
      state.bootError = '';
      setHostState('ok');
      if (!state.initializedFromBoot) {
        state.initializedFromBoot = true;
        if (!savedExisted) {
          const opts = b.options || {};
          if (Number.isFinite(opts.renderDistance)) {
            settings.renderDistance = clamp(Math.round(opts.renderDistance), 2, 64);
          }
          settings.windowMode = opts.fullscreen === true ? 'fullscreen' : 'windowed';
        }
        savedExisted = true;
        saveSettings();
      }
      normalizeSettingsToBoot();
      await ensureClientStatus();
      await configureHost(true);
      state.refreshing = false;
      if (refreshIcon) refreshIcon.classList.remove('spin');
      renderAll();
      syncStudio(true);
      return true;
    } catch (err) {
      state.refreshing = false;
      state.bootError = fmtError(err);
      state.boot = null;
      setHostState('offline');
      if (refreshIcon) refreshIcon.classList.remove('spin');
      renderAll();
      if (!silent) toast(`Хост недоступен: ${state.bootError}`, 'error');
      return false;
    }
  }

  function handleClientExit(info, stopRequested = false) {
    const wasStopping = stopRequested || state.stoppingRequested || state.phase === 'stopping';
    state.launchSeq += 1;
    state.phase = 'idle';
    state.pid = null;
    state.lastExit = info && typeof info === 'object' ? info : { code: null, atMs: Date.now() };
    state.lastStopped = wasStopping;
    state.stoppingRequested = false;
    stopTicker();
    renderPhase();
    playUiSound();
    if (wasStopping) {
      toast('Клиент остановлен', 'info');
      return;
    }
    const code = state.lastExit.code;
    if (code === 0) toast('Клиент завершил работу', 'success');
    else if (code === null || code === undefined) toast('Клиент завершил работу', 'info');
    else toast(`Клиент завершился с кодом ${code}`, 'error');
  }

  function startTicker() {
    if (ticker) return;
    tickCount = 0;
    ticker = setInterval(async () => {
      tickCount += 1;
      if (state.phase === 'running') {
        const timer = $('#statusTimer');
        if (timer) {
          timer.hidden = false;
          timer.textContent = formatElapsed(Date.now() - state.startedAt);
        }
      }
      if (tickCount % 4 === 0 && state.phase === 'running' && !state.pollBusy && HAS_HOST) {
        state.pollBusy = true;
        try {
          const st = await invokeHost('client_status');
          if (st && !st.running && state.phase === 'running') {
            handleClientExit(st.lastExit || { code: null, atMs: Date.now() });
          }
        } catch (err) {
          /* следующий опрос повторит проверку */
        }
        state.pollBusy = false;
      }
    }, 1000);
  }

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  /* ---------- Derived helpers ---------- */

  function activeAccount() {
    return state.boot && state.boot.activeAccount ? state.boot.activeAccount : null;
  }

  function skinForAccount(account) {
    const b = state.boot;
    if (!b) return { url: null, own: false };
    if (account && b.skins && b.skins[account]) return { url: b.skins[account], own: true };
    if (b.defaultSkin) return { url: b.defaultSkin, own: false };
    return { url: null, own: false };
  }

  function pluralRu(n, forms) {
    const abs = Math.abs(Number(n) || 0);
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  }

  function makeEmpty(className, iconName, text) {
    const box = document.createElement('div');
    box.className = className;
    const glyph = document.createElement('span');
    glyph.innerHTML = icon(iconName);
    const label = document.createElement('span');
    label.textContent = text;
    box.append(glyph, label);
    return box;
  }

  /* ---------- Rendering: header and sidebar ---------- */

  function renderHeader() {
    const b = state.boot;
    const hostVersion = `v${b && b.hostVersion ? b.hostVersion : '0.1.0'}`;
    $('#versionBadge').textContent = hostVersion;
    $('#wordmarkVersion').textContent = hostVersion;
    $('#clientVersion').textContent = b && b.clientVersion
      ? b.clientVersion
      : (HAS_HOST ? (b ? 'Horizon не найден' : 'Загрузка…') : 'Хост не подключён');
    $('#viewCrumb').textContent = VIEW_TITLES[state.view] || '';
    $('#devBadge').hidden = !settings.developerMode;
    const chip = $('#homeHostChip');
    if (chip) {
      chip.textContent = !HAS_HOST ? 'Веб-режим' : (b && b.clientVersion ? b.clientVersion : (b ? 'Хост активен' : 'Подключение'));
    }
  }

  function renderStatusCard() {
    const dot = $('#statusDot');
    const title = $('#statusTitle');
    const sub = $('#statusSub');
    const timer = $('#statusTimer');
    if (!dot || !title || !sub || !timer) return;
    dot.dataset.tone = 'idle';
    timer.hidden = true;
    if (!HAS_HOST) {
      title.textContent = 'Хост не подключён';
      sub.textContent = 'Запустите настольное приложение Via Launcher';
      return;
    }
    if (state.host === 'offline') {
      dot.dataset.tone = 'error';
      title.textContent = 'Хост недоступен';
      sub.textContent = state.bootError || 'Не удалось прочитать данные';
      return;
    }
    if (state.host === 'detecting' || !state.boot) {
      title.textContent = 'Подключение к хосту';
      sub.textContent = 'Читаем файлы игры и профили';
      return;
    }
    if (state.phase === 'starting') {
      dot.dataset.tone = 'busy';
      title.textContent = 'Запуск клиента';
      sub.textContent = 'Создаём процесс horizon-client.exe';
      return;
    }
    if (state.phase === 'running') {
      dot.dataset.tone = 'good';
      title.textContent = 'Клиент запущен';
      const version = state.boot.clientVersion ? ` · ${state.boot.clientVersion}` : '';
      sub.textContent = `PID ${state.pid ?? '—'}${version}`;
      timer.hidden = false;
      timer.textContent = formatElapsed(Date.now() - state.startedAt);
      return;
    }
    if (state.phase === 'stopping') {
      dot.dataset.tone = 'busy';
      title.textContent = 'Остановка клиента';
      sub.textContent = 'Завершаем процесс';
      return;
    }
    if (state.lastExit) {
      const code = state.lastExit.code;
      title.textContent = state.lastStopped ? 'Клиент остановлен' : 'Клиент завершён';
      sub.textContent = code === null || code === undefined ? 'Код выхода неизвестен' : `Код выхода: ${code}`;
      if (!state.lastStopped && code !== null && code !== undefined && code !== 0) dot.dataset.tone = 'error';
      return;
    }
    const b = state.boot;
    if (b.clientExists) {
      title.textContent = 'Готов к запуску';
      sub.textContent = b.clientVersion || 'horizon-client.exe найден';
    } else if (b.gameDirExists) {
      dot.dataset.tone = 'error';
      title.textContent = 'Клиент не найден';
      sub.textContent = 'В папке игры нет horizon-client.exe';
    } else {
      dot.dataset.tone = 'error';
      title.textContent = 'Папка игры не найдена';
      sub.textContent = 'Укажите её в настройках → Файлы';
    }
  }

  function renderSidebar() {
    const b = state.boot;
    const active = activeAccount();
    const skin = skinForAccount(active);
    const own = !!(active && b && b.skins && b.skins[active]);
    const accountBtn = $('#sidebarAccount');
    accountBtn.classList.remove('has-face');
    $('#sidebarAccountName').textContent = active || 'Нет аккаунта';
    $('#sidebarAccountSub').textContent = active
      ? (own ? 'Свой скин' : 'Стандартный скин')
      : (b ? 'Добавить аккаунт' : (HAS_HOST ? 'Загрузка…' : 'Хост не подключён'));
    $('#sidebarAvatar').textContent = active ? active.charAt(0).toUpperCase() : '?';
    if (skin.url) paintFace($('#sidebarFace'), skin.url);

    $$('.nav-item').forEach((btn) => {
      if (btn.dataset.view === state.view) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const count = $('#navAccountCount');
    count.textContent = b ? String((b.accounts || []).length) : '';
    renderStatusCard();
  }

  /* ---------- Rendering: home ---------- */

  function launchHintText() {
    const b = state.boot;
    if (!HAS_HOST) return 'Настольный хост не подключён. Запустите Via Launcher как приложение Tauri, чтобы управлять Horizon.';
    if (state.host === 'offline') return state.bootError ? `Хост недоступен: ${state.bootError}` : 'Хост недоступен. Проверьте локальные файлы.';
    if (!b) return 'Загрузка данных из папки игры…';
    if (!b.gameDirExists) return 'Папка игры не найдена. Укажите её в настройках → Файлы.';
    if (!b.clientExists) return 'В папке игры нет horizon-client.exe.';
    if (state.phase === 'starting') return 'Запускаем horizon-client.exe…';
    if (state.phase === 'stopping') return 'Останавливаем процесс клиента…';
    if (state.phase === 'running') return 'Horizon работает. Кнопка справа останавливает процесс.';
    if (state.lastExit) {
      const code = state.lastExit.code;
      if (state.lastStopped) return 'Клиент остановлен. Можно запустить снова.';
      return code === null || code === undefined
        ? 'Клиент завершил работу. Можно запустить снова.'
        : `Клиент завершился с кодом ${code}. Можно запустить снова.`;
    }
    const active = activeAccount();
    if (!active) return 'Аккаунт не выбран — Horizon создаст имя сам. Добавьте аккаунт в разделе «Аккаунты».';
    const quick = settings.quickPlay === 'menu'
      ? ''
      : ` · быстрый вход: ${QUICK_LABELS[settings.quickPlay].toLowerCase()}`;
    return `Horizon запустится от имени ${active}${quick}.`;
  }

  function renderOrb() {
    const app = $('#app');
    app.dataset.phase = state.phase;
    const btn = $('#playBtn');
    const iconBox = $('#playIcon');
    const label = $('#playLabel');
    const step = $('#playStep');
    const b = state.boot;
    const busy = state.phase === 'starting' || state.phase === 'stopping';
    let mode = 'idle';
    if (state.phase === 'running') mode = 'running';
    else if (busy) mode = 'busy';
    let canClick = false;
    if (HAS_HOST && state.host === 'ok') {
      if (state.phase === 'idle') canClick = !!(b && b.clientExists);
      else if (state.phase === 'running') canClick = true;
    }
    btn.disabled = !canClick;
    btn.dataset.phase = state.phase;
    if (state.phase === 'starting') {
      iconBox.innerHTML = icon('loader-circle', 'spin');
      label.textContent = 'Запуск';
      step.textContent = 'Создаём процесс';
      btn.setAttribute('aria-label', 'Запуск клиента');
    } else if (state.phase === 'stopping') {
      iconBox.innerHTML = icon('loader-circle', 'spin');
      label.textContent = 'Остановка';
      step.textContent = 'Завершаем процесс';
      btn.setAttribute('aria-label', 'Остановка клиента');
    } else if (state.phase === 'running') {
      iconBox.innerHTML = icon('square');
      label.textContent = 'Остановить';
      step.textContent = 'Идёт игра';
      btn.setAttribute('aria-label', 'Остановить клиент');
    } else {
      iconBox.innerHTML = icon('play');
      label.textContent = 'Играть';
      if (!HAS_HOST) step.textContent = 'Нет хоста';
      else if (!b) step.textContent = 'Загрузка…';
      else if (!b.gameDirExists) step.textContent = 'Нет папки игры';
      else if (!b.clientExists) step.textContent = 'Клиент не найден';
      else {
        const display = settings.windowMode === 'fullscreen'
          ? 'полный экран'
          : `${settings.width}×${settings.height}`;
        step.textContent = `${settings.ramGb} ГБ · ${display}`;
      }
      btn.setAttribute('aria-label', 'Играть');
    }
    btn.title = btn.disabled ? (label.textContent === 'Играть' ? 'Запуск сейчас недоступен' : '') : '';
    const foot = $('#launchFoot');
    if (!HAS_HOST) foot.textContent = 'Настольный хост не подключён';
    else if (state.host !== 'ok' || !b) foot.textContent = state.host === 'offline' ? 'Хост недоступен' : 'Подключение к хосту…';
    else if (!b.gameDirExists) foot.textContent = 'Папка игры не найдена';
    else if (!b.clientExists) foot.textContent = 'В папке нет horizon-client.exe';
    else if (state.phase === 'running') foot.textContent = 'Лаунчер можно свернуть';
    else if (state.phase === 'starting') foot.textContent = 'Ожидаем запуск процесса';
    else if (state.phase === 'stopping') foot.textContent = 'Останавливаем клиент';
    else if (state.lastExit) foot.textContent = state.lastStopped ? 'Клиент остановлен' : 'Клиент завершил работу';
    else foot.textContent = 'Готов к запуску';
  }

  function renderWorlds() {
    const list = $('#worldList');
    if (!list) return;
    const b = state.boot;
    list.innerHTML = '';
    const sub = $('#worldsSub');
    if (sub) {
      sub.textContent = b && b.gameDirExists
        ? `${b.saves.length} ${pluralRu(b.saves.length, ['мир', 'мира', 'миров'])} · saves/`
        : 'Папка saves';
    }
    const refreshBtn = $('#refreshWorlds');
    if (refreshBtn) refreshBtn.disabled = !HAS_HOST || state.refreshing;
    if (!HAS_HOST) {
      list.appendChild(makeEmpty('world-empty', 'globe', 'Хост не подключён — список миров из saves/ недоступен.'));
      return;
    }
    if (!b) {
      list.appendChild(makeEmpty('world-empty', 'loader-circle', 'Загрузка миров…'));
      return;
    }
    if (!b.gameDirExists) {
      list.appendChild(makeEmpty('world-empty', 'folder-open', 'Папка игры не найдена. Укажите её в настройках → Файлы.'));
      return;
    }
    if (!b.saves.length) {
      list.appendChild(makeEmpty('world-empty', 'box', 'В папке saves/ пока нет миров с level.dat.'));
      return;
    }
    const canRun = state.phase === 'idle' && b.clientExists && state.host === 'ok';
    b.saves.forEach((save, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'world-card';
      btn.disabled = !canRun;
      btn.title = canRun
        ? `Запустить «${save.name}»`
        : (state.phase !== 'idle' ? 'Клиент уже запущен' : 'Запуск сейчас недоступен');
      btn.innerHTML = `
        <span class="world-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="world-copy">
          <span class="world-name"></span>
          <span class="world-meta"></span>
        </span>
        <span class="world-go">${icon('play')}</span>`;
      btn.querySelector('.world-name').textContent = save.name;
      btn.querySelector('.world-meta').textContent = `${formatBytes(save.sizeBytes)} · ${formatDate(save.modifiedMs)}`;
      btn.addEventListener('click', () => {
        if (state.phase !== 'idle') return;
        playUiSound();
        launchGame({ quickPlay: 'world', target: save.name });
      });
      list.appendChild(btn);
    });
  }

  function renderHome() {
    const b = state.boot;
    const active = activeAccount();
    $('#homeAccountName').textContent = active || 'Нет аккаунта';
    $('#launchHint').textContent = launchHintText();

    const ramText = $('#metaRamText');
    if (ramText) {
      ramText.textContent = state.host === 'ok'
        ? `${settings.ramGb} ГБ${b && b.system ? ` из ${Math.round(b.system.totalRamBytes / (1024 ** 3))} ГБ` : ''}`
        : `${settings.ramGb} ГБ`;
    }
    const metaRam = $('#metaRam');
    if (metaRam) {
      metaRam.title = b && b.system
        ? `Лимит процесса ${settings.ramGb} ГБ через Job Object · в системе ${formatBytes(b.system.totalRamBytes)}, доступно ${formatBytes(b.system.availableRamBytes)}`
        : 'Лимит памяти процесса через Job Object';
    }
    const display = settings.windowMode === 'fullscreen'
      ? 'Полноэкранный'
      : `Оконный · ${settings.width} × ${settings.height}`;
    $('#metaDisplayText').textContent = display;
    $('#metaDirText').textContent = b
      ? (b.gameDir || '—')
      : (HAS_HOST ? 'Загрузка…' : 'Хост не подключён');
    $('#metaDir').title = b ? b.gameDir : 'Путь к папке игры';

    renderWorlds();
    renderOrb();
  }

  function renderPhase() {
    renderOrb();
    renderStatusCard();
    const hint = $('#launchHint');
    if (hint) hint.textContent = launchHintText();
    renderWorlds();
    const b = state.boot;
    const folderBtn = $('[data-action="open-folder"]');
    if (folderBtn) folderBtn.disabled = !(HAS_HOST && state.host === 'ok' && b && b.gameDirExists);
    const reloadBtn = $('[data-action="reload-data"]');
    if (reloadBtn) reloadBtn.disabled = !HAS_HOST || state.refreshing;
  }

  /* ---------- Actions ---------- */

  function buildLaunchPlan(override = null) {
    const quick = override && override.quickPlay ? override.quickPlay : settings.quickPlay;
    const targetRaw = override && typeof override.target === 'string'
      ? override.target
      : (quick === 'server' ? settings.server : quick === 'world' ? settings.world : '');
    const target = targetRaw.trim();
    const errors = [];
    const b = state.boot;
    if (!HAS_HOST) errors.push('Настольный хост недоступен.');
    else if (!b) errors.push('Данные хоста ещё не загружены.');
    else if (!b.gameDirExists) errors.push('Папка игры не найдена. Укажите её в настройках → Файлы.');
    else if (!b.clientExists) errors.push('В папке игры нет horizon-client.exe.');

    const args = [];
    if (b && b.resources && b.resources.version) {
      args.push('--resources', joinPath(b.gameDir, 'resources', b.resources.version));
    }
    args.push('--render-distance', String(settings.renderDistance));
    if (settings.windowMode === 'windowed') {
      args.push('--width', String(settings.width), '--height', String(settings.height));
    }
    if (quick === 'server') {
      const serverError = validateServer(target);
      if (serverError) errors.push(serverError);
      else args.push('--server', target);
    } else if (quick === 'world') {
      if (!target) errors.push('Выберите мир из saves/.');
      else if (b && !(b.saves || []).some((save) => save.name === target)) errors.push(`Мир «${target}» не найден в saves/.`);
      else args.push('--quickPlaySingleplayer', target);
    }
    const extra = parseCliArgs(settings.extraArgs);
    if (extra.error) errors.push(extra.error);
    args.push(...extra.args);
    const exe = b ? joinPath(b.gameDir, 'horizon-client.exe') : 'horizon-client.exe';
    const commandLine = [quoteArg(exe), ...args.map(quoteArg)].join(' ');
    return { args, errors, quick, target, exe, commandLine };
  }

  async function launchGame(override = null) {
    if (state.phase !== 'idle') return;
    if (!HAS_HOST) {
      toast('Настольный хост недоступен: запуск работает только в настольном приложении.', 'error');
      return;
    }
    const plan = buildLaunchPlan(override);
    if (plan.errors.length) {
      toast(plan.errors[0], 'error');
      return;
    }
    const token = ++state.launchSeq;
    state.phase = 'starting';
    state.lastExit = null;
    state.lastStopped = false;
    state.stoppingRequested = false;
    playUiSound();
    renderPhase();
    try {
      const res = await invokeHost('launch', {
        request: {
          gameDir: state.boot.gameDir,
          args: plan.args,
          ramGb: settings.ramGb,
          windowMode: settings.windowMode,
          afterLaunch: settings.afterLaunch,
          showOnExit: true
        }
      });
      if (token !== state.launchSeq) return;
      if (state.phase !== 'starting') return;
      state.phase = 'running';
      state.pid = res.pid;
      state.startedAt = Date.now();
      state.lastExit = null;
      startTicker();
      playUiSound();
      renderPhase();
      if (!res.ramLimitApplied) {
        toast('Клиент запущен, но лимит памяти не применён: Job Object недоступен.', 'info');
      } else {
        toast(`Horizon запущен · PID ${res.pid} · лимит ${settings.ramGb} ГБ`, 'success');
      }
    } catch (err) {
      if (token !== state.launchSeq) return;
      state.phase = 'idle';
      state.pid = null;
      renderPhase();
      toast(`Не удалось запустить клиент: ${fmtError(err)}`, 'error');
    }
  }

  async function stopClient() {
    if (state.phase !== 'running') return;
    playUiSound();
    state.stoppingRequested = true;
    state.phase = 'stopping';
    renderPhase();
    try {
      const stopped = await invokeHost('stop_client');
      if (!stopped && state.phase === 'stopping') {
        const st = await invokeHost('client_status');
        if (st && !st.running) {
          handleClientExit(st.lastExit || { code: null, atMs: Date.now() }, true);
        }
      }
    } catch (err) {
      state.stoppingRequested = false;
      state.phase = 'running';
      renderPhase();
      toast(`Не удалось остановить клиент: ${fmtError(err)}`, 'error');
    }
  }

  /* ---------- Rendering: accounts and skin studio ---------- */

  let studioInfoSeq = 0;

  function showAccountError(message) {
    const el = $('#accountError');
    if (!el) return;
    el.textContent = message;
    el.hidden = !message;
  }

  function setAccountBusy(busy) {
    state.accountBusy = busy;
    const input = $('#accountNameInput');
    const addBtn = $('#addAccountBtn');
    if (input) input.disabled = !HAS_HOST || busy;
    if (addBtn) addBtn.disabled = !HAS_HOST || busy;
    $$('#accountsList .account-pick, #accountsList .account-remove').forEach((btn) => {
      btn.disabled = busy;
    });
    syncStudio(false);
  }

  function applyAccountsResult(res) {
    const b = state.boot;
    if (!b) return;
    if (Array.isArray(res.accounts)) b.accounts = res.accounts;
    b.activeAccount = res.activeAccount || null;
    renderHome();
    renderSidebar();
    renderAccounts();
    syncStudio(true);
    renderSettings();
  }

  function renderAccounts() {
    const b = state.boot;
    const list = $('#accountsList');
    if (!list) return;
    list.innerHTML = '';
    const accounts = b && Array.isArray(b.accounts) ? b.accounts : [];
    if (!HAS_HOST) {
      list.appendChild(makeEmpty('accounts-empty', 'users-round', 'Хост не подключён. Список аккаунтов читается из via-alts.txt настольным приложением.'));
    } else if (!b) {
      list.appendChild(makeEmpty('accounts-empty', 'loader-circle', 'Загрузка списка аккаунтов…'));
    } else if (!accounts.length) {
      list.appendChild(makeEmpty('accounts-empty', 'users-round', 'В via-alts.txt пока нет аккаунтов. Добавьте первый ник ниже.'));
    } else {
      accounts.forEach((name) => {
        const active = b.activeAccount === name;
        const own = !!(b.skins && b.skins[name]);
        const row = document.createElement('div');
        row.className = `account-row${active ? ' active' : ''}`;
        row.dataset.account = name;
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'account-pick';
        pick.disabled = state.accountBusy;
        pick.setAttribute('aria-pressed', active ? 'true' : 'false');
        pick.title = active ? 'Активный аккаунт' : `Сделать ${name} активным`;
        const meta = active
          ? (own ? 'Активный · свой скин' : 'Активный · стандартный скин')
          : (own ? 'Свой скин' : 'Стандартный скин');
        pick.innerHTML = `
          <span class="account-face">
            <canvas width="64" height="64" aria-hidden="true"></canvas>
            <span>${escapeHtml(name.charAt(0).toUpperCase())}</span>
          </span>
          <span class="account-copy">
            <span class="account-name">${escapeHtml(name)}</span>
            <span class="account-meta">${meta}</span>
          </span>`;
        pick.addEventListener('click', () => accountSelect(name));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'account-remove';
        remove.disabled = state.accountBusy;
        remove.title = `Удалить аккаунт ${name}`;
        remove.setAttribute('aria-label', `Удалить аккаунт ${name}`);
        remove.innerHTML = icon('trash-2');
        remove.addEventListener('click', () => accountRemove(name));
        row.append(pick, remove);
        list.appendChild(row);
        const skin = skinForAccount(name);
        if (skin.url) paintFace(pick.querySelector('canvas'), skin.url);
      });
    }
    const input = $('#accountNameInput');
    const addBtn = $('#addAccountBtn');
    if (input) input.disabled = !HAS_HOST || state.accountBusy;
    if (addBtn) addBtn.disabled = !HAS_HOST || state.accountBusy;
    const summary = $('#accountsSummary');
    if (summary) {
      if (!HAS_HOST) summary.textContent = 'via-alts.txt и horizon-player.txt читаются настольным хостом.';
      else if (b) {
        const count = accounts.length;
        summary.textContent = `${count} ${pluralRu(count, ['аккаунт', 'аккаунта', 'аккаунтов'])} в via-alts.txt${b.activeAccount ? ` · активный: ${b.activeAccount}` : ' · активный не выбран'}`;
      } else summary.textContent = '';
    }
  }

  function syncStudio(force = false) {
    const b = state.boot;
    const active = activeAccount();
    const own = !!(b && active && b.skins && b.skins[active]);
    const url = active ? (own ? b.skins[active] : (b.defaultSkin || null)) : null;
    if (force || active !== state.studioAccount || url !== state.studioUrl || own !== state.studioOwn) {
      state.studioAccount = active;
      state.studioUrl = url;
      state.studioOwn = own;
      if (viewer) viewer.setSkin(url || null);
    }
    const nameEl = $('#skinStageName');
    const subEl = $('#skinStageSub');
    const emptyEl = $('#skinEmpty');
    const hintEl = $('#skinHint');
    const stage = $('#skinStage');
    if (!nameEl || !subEl || !emptyEl || !hintEl) return;
    nameEl.textContent = active || 'Нет аккаунта';
    const empty = !url || state.viewerUnsupported;
    emptyEl.hidden = !empty;
    if (empty) {
      const defaultPath = `${b && b.resources ? `resources/${b.resources.version}` : 'resources'}/assets/minecraft/textures/entity/player/wide/steve.png`;
      emptyEl.textContent = state.viewerUnsupported
        ? 'WebGL2 недоступен в этой среде — скин не отобразить.'
        : (!HAS_HOST
          ? 'Скин появится после подключения к локальному хосту'
          : (active ? `Файл скина не найден: ${defaultPath}` : 'Добавьте аккаунт, чтобы выбрать скин'));
    }
    if (stage) stage.classList.toggle('is-empty', empty);
    const token = ++studioInfoSeq;
    if (!active) {
      subEl.textContent = !HAS_HOST ? 'Хост не подключён' : 'Добавьте аккаунт слева';
    } else if (!url) {
      subEl.textContent = 'Скин не найден';
    } else {
      subEl.textContent = own ? 'Свой скин' : 'Стандартный скин';
      skinInfo(url).then((info) => {
        if (!info || token !== studioInfoSeq) return;
        const arms = info.legacy ? 'старый формат 64×32' : (info.slim ? 'тонкие руки' : 'классические руки');
        subEl.textContent = `${own ? 'Свой скин' : 'Стандартный скин'} · PNG ${info.width}×${info.height} · ${arms}`;
      });
    }
    const upload = $('#uploadSkinBtn');
    const remove = $('#removeSkinBtn');
    if (upload) {
      upload.disabled = !HAS_HOST || !active || state.accountBusy;
      upload.title = !HAS_HOST ? 'Хост не подключён' : (!active ? 'Сначала выберите аккаунт' : '');
    }
    if (remove) {
      remove.disabled = !HAS_HOST || !active || !own || state.accountBusy;
      remove.title = own ? 'Удалить свой скин' : 'Свой скин не загружен';
    }
    hintEl.textContent = state.viewerUnsupported
      ? 'WebGL2 недоступен: трёхмерный просмотр отключён.'
      : 'Двигайте курсором, чтобы повернуть · колесо — приблизить';
  }

  async function accountSelect(name) {
    if (!HAS_HOST || state.accountBusy) return;
    const b = state.boot;
    if (!b) return;
    if (b.activeAccount === name) {
      playUiSound();
      return;
    }
    setAccountBusy(true);
    showAccountError('');
    try {
      const res = await invokeHost('account_select', { gameDir: b.gameDir, name });
      applyAccountsResult(res);
      playUiSound();
    } catch (err) {
      toast(`Не удалось выбрать аккаунт: ${fmtError(err)}`, 'error');
    } finally {
      setAccountBusy(false);
      renderAccounts();
      syncStudio(true);
    }
  }

  async function accountAdd() {
    if (!HAS_HOST || state.accountBusy) return;
    const b = state.boot;
    if (!b) return;
    const input = $('#accountNameInput');
    const name = input ? input.value.trim() : '';
    if (!NICK_RE.test(name)) {
      showAccountError('Ник: 3–16 символов, латиница, цифры и _.');
      if (input) input.focus();
      return;
    }
    setAccountBusy(true);
    showAccountError('');
    try {
      const res = await invokeHost('account_add', { gameDir: b.gameDir, name });
      if (input) input.value = '';
      applyAccountsResult(res);
      playUiSound();
      toast(`Аккаунт ${name} добавлен`, 'success');
    } catch (err) {
      showAccountError(fmtError(err));
    } finally {
      setAccountBusy(false);
      renderAccounts();
      syncStudio(false);
    }
  }

  async function accountRemove(name) {
    if (!HAS_HOST || state.accountBusy) return;
    const b = state.boot;
    if (!b) return;
    setAccountBusy(true);
    showAccountError('');
    try {
      const res = await invokeHost('account_remove', {
        gameDir: b.gameDir,
        dataDir: b.dataDir,
        name
      });
      if (b.skins && Object.prototype.hasOwnProperty.call(b.skins, name)) {
        delete b.skins[name];
      }
      applyAccountsResult(res);
      playUiSound();
      toast(`Аккаунт ${name} удалён`, 'info');
    } catch (err) {
      toast(`Не удалось удалить аккаунт: ${fmtError(err)}`, 'error');
    } finally {
      setAccountBusy(false);
      renderAccounts();
      syncStudio(true);
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('read error'));
      reader.readAsDataURL(file);
    });
  }

  async function onSkinFileChosen(file) {
    const input = $('#skinFileInput');
    const reset = () => {
      if (input) input.value = '';
    };
    if (!file) return;
    const b = state.boot;
    const active = activeAccount();
    if (!HAS_HOST || !b || !active || state.accountBusy) {
      reset();
      return;
    }
    const fail = (message) => {
      toast(message, 'error');
      reset();
    };
    if (file.size > 2_000_000) {
      fail('Файл скина больше 2 МБ.');
      return;
    }
    if (file.type && file.type !== 'image/png') {
      fail('Нужен PNG-файл 64×64 или 64×32.');
      return;
    }
    let dataUrl = '';
    try {
      dataUrl = await readFileAsDataUrl(file);
    } catch (err) {
      fail('Не удалось прочитать файл.');
      return;
    }
    if (!dataUrl.startsWith('data:image/png;base64,')) {
      fail('Файл не является PNG.');
      return;
    }
    let img = null;
    try {
      const loaded = await loadImage(dataUrl);
      img = loaded.img;
    } catch (err) {
      fail('Не удалось открыть PNG.');
      return;
    }
    if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) {
      fail(`Нужен PNG 64×64 или 64×32. Выбран файл ${img.width}×${img.height}.`);
      return;
    }
    setAccountBusy(true);
    try {
      const savedUrl = await invokeHost('save_skin', {
        dataDir: b.dataDir,
        account: active,
        pngBase64: dataUrl
      });
      if (!b.skins) b.skins = {};
      b.skins[active] = savedUrl;
      playUiSound();
      toast(`Скин для аккаунта ${active} сохранён`, 'success');
    } catch (err) {
      toast(`Не удалось сохранить скин: ${fmtError(err)}`, 'error');
    } finally {
      reset();
      setAccountBusy(false);
      renderHome();
      renderSidebar();
      renderAccounts();
      syncStudio(true);
    }
  }

  async function removeSkin() {
    if (!HAS_HOST || state.accountBusy) return;
    const b = state.boot;
    const active = activeAccount();
    if (!b || !active || !b.skins || !b.skins[active]) return;
    setAccountBusy(true);
    try {
      await invokeHost('remove_skin', { dataDir: b.dataDir, account: active });
      delete b.skins[active];
      playUiSound();
      toast(`Свой скин для ${active} убран`, 'info');
    } catch (err) {
      toast(`Не удалось убрать скин: ${fmtError(err)}`, 'error');
    } finally {
      setAccountBusy(false);
      renderHome();
      renderSidebar();
      renderAccounts();
      syncStudio(true);
    }
  }

  // __PART3__
})();
