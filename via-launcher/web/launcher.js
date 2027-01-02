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

  // __PART2__
})();
