(() => {
  'use strict';

  const ICONS = {"download":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M12 15V3m9 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10l5 5l5-5\"/></g>","monitor":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\"/><path d=\"M8 21h8m-4-4v4\"/></g>","arrow-down-to-line":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 17V3m-6 8l6 6l6-6m1 10H5\"/>","users-round":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M14 21a6 6 0 0 0-12 0m20-4a6 6 0 0 0-6-6a4 4 0 1 0-3.2-6.4\"/><circle cx=\"8\" cy=\"11\" r=\"4\"/></g>","image":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21\"/></g>","square":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" rx=\"2\"/>","discord-line":"<path fill=\"currentColor\" d=\"M8.52 13.846c-1.04 0-1.888-.945-1.888-2.101s.827-2.102 1.889-2.102c1.05 0 1.91.945 1.889 2.102c0 1.156-.839 2.1-1.89 2.1m6.974 0c-1.04 0-1.89-.945-1.89-2.101s.829-2.102 1.89-2.102c1.05 0 1.91.945 1.89 2.102c0 1.156-.829 2.1-1.89 2.1m-5.369-9.523l-.308-.563l-.634.106a16.4 16.4 0 0 0-4.158 1.28l-.228.105l-.142.21c-2.613 3.853-3.33 7.648-2.975 11.375l.039.407l.33.24a16.9 16.9 0 0 0 5.078 2.543l.79.242L9.03 17.55c1.91.472 4.03.472 5.939 0l1.107 2.717l.79-.242a16.8 16.8 0 0 0 5.08-2.545l.327-.238l.04-.402c.436-4.32-.697-8.083-2.958-11.384l-.142-.208l-.228-.104a16.6 16.6 0 0 0-4.154-1.28l-.618-.103l-.314.542c-.088.15-.177.32-.263.493a16 16 0 0 0-3.263 0c-.085-.17-.17-.333-.248-.474M6.715 16.61c.197.114.405.226.61.328l-.449 1.096a15 15 0 0 1-3.428-1.778c-.225-3.138.413-6.305 2.564-9.57a14.6 14.6 0 0 1 2.824-.913c.06.125.116.248.162.356l.273.643l.692-.101a14.1 14.1 0 0 1 4.09 0l.69.1l.272-.642c.047-.112.102-.234.16-.356c.977.21 1.923.52 2.828.915c1.875 2.82 2.821 5.966 2.546 9.567a15 15 0 0 1-3.43 1.779l-.445-1.095c.206-.102.414-.214.613-.329c.49-.282 1.017-.634 1.353-.97l-1.28-1.28c-.163.164-.523.42-.977.682c-.444.256-.885.463-1.167.556c-2.003.663-4.428.663-6.432 0c-.281-.093-.722-.3-1.166-.556c-.454-.261-.814-.518-.978-.682l-1.28 1.28c.337.336.864.688 1.354.97\"/>","terminal":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 19h8M4 17l6-6l-6-6\"/>","copy":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/></g>","play":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>","chevron-down":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"m6 9l6 6l6-6\"/>","hard-drive":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M10 16h.01m-7.798-4.423a2 2 0 0 0-.212.896V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5.527a2 2 0 0 0-.212-.896L18.55 5.11A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zm19.734.436H2.054M6 16h.01\"/>","plus":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 12h14m-7-7v14\"/>","minus":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 12h14\"/>","rotate-ccw":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M3 12a9 9 0 1 0 9-9a9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/></g>","power":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 2v10m6.4-5.4a9 9 0 1 1-12.77.04\"/>","radio":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M16.247 7.761a6 6 0 0 1 0 8.478m2.828-11.306a10 10 0 0 1 0 14.134m-14.15 0a10 10 0 0 1 0-14.134m2.828 11.306a6 6 0 0 1 0-8.478\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/></g>","wifi":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.859a10 10 0 0 1 14 0m-10.5 3.57a5 5 0 0 1 7 0\"/>","trash-2":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M10 11v6m4-6v6m5-11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/>","settings-2":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M14 17H5M19 7h-9\"/><circle cx=\"17\" cy=\"17\" r=\"3\"/><circle cx=\"7\" cy=\"7\" r=\"3\"/></g>","loader-circle":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M21 12a9 9 0 1 1-6.219-8.56\"/>","maximize":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3\"/>","refresh-cw":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M3 12a9 9 0 0 1 9-9a9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5m5 4a9 9 0 0 1-9 9a9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/></g>","gamepad-2":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M6 11h4M8 9v4m7-1h.01M18 10h.01m-.69-5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5\"/>","server":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"20\" height=\"8\" x=\"2\" y=\"2\" rx=\"2\" ry=\"2\"/><rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" ry=\"2\"/><path d=\"M6 6h.01M6 18h.01\"/></g>","shield-check":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/><path d=\"m9 12l2 2l4-4\"/></g>","volume-2":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6m3.364 3.364a9 9 0 0 0 0-12.728\"/>","chevron-right":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"m9 18l6-6l-6-6\"/>","x":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M18 6L6 18M6 6l12 12\"/>","users":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1m20-6v-1a3 3 0 0 0-3-3h-4\"/><circle cx=\"16\" cy=\"5\" r=\"3\"/><circle cx=\"8\" cy=\"11\" r=\"3\"/></g>","check":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M20 6L9 17l-5-5\"/>","memory-stick":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M12 12v-2m0 8v-2m4-4v-2m0 8v-2M2 11h1.5M20 18v-2m.5-5H22M4 18v-2m4-4v-2m0 8v-2\"/><rect width=\"20\" height=\"10\" x=\"2\" y=\"6\" rx=\"2\"/></g>","circle-help":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5m0 4h.01\"/></g>","folder-open":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"m6 14l1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>","clock":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/></g>","external-link":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M15 3h6v6m-11 5L21 3m-3 10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/>","box":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z\"/><path d=\"m3.3 7l8.7 5l8.7-5M12 22V12\"/></g>","eye-off":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575a1 1 0 0 1 0 .696a10.8 10.8 0 0 1-1.444 2.49m-6.41-.679a3 3 0 0 1-4.242-4.242\"/><path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 4.446-5.143M2 2l20 20\"/></g>","file-text":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5M10 9H8m8 4H8m8 4H8\"/></g>","info":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4m0-4h.01\"/></g>","app-window":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\"/><path d=\"M14 4v4m4-4v4M2 8h20\"/></g>","triangle-alert":"<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"m21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4m0 4h.01\"/>","network":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"6\" height=\"6\" x=\"16\" y=\"16\" rx=\"1\"/><rect width=\"6\" height=\"6\" x=\"2\" y=\"16\" rx=\"1\"/><rect width=\"6\" height=\"6\" x=\"9\" y=\"2\" rx=\"1\"/><path d=\"M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3m-7-4V8\"/></g>","globe":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20a14.5 14.5 0 0 0 0-20M2 12h20\"/></g>","scroll-text":"<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M15 12h-5m5-4h-5m9 9V5a2 2 0 0 0-2-2H4\"/><path d=\"M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3\"/></g>"};
  const STATE_KEY = 'via.launcher.state.v1';
  const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;
  const LOGICAL_W = 1280;
  const LOGICAL_H = 800;

  const DEMO = {
    server: {
      name: 'Основной сервер',
      host: 'play.viadlc.ru',
      players: [24, 26, 23, 25],
      ping: [12, 11, 14, 13],
      maxPlayers: 60
    },
    system: { installedRamGb: 32, recommendedRamGb: 8, freeDiskGb: 89, usedDiskGb: 2.4, totalDiskGb: 91.4, resourceFiles: 128 },
    update: { version: '0.3.0', sizeMb: 46, changes: 4 },
    news: [
      { date: '28 дек', title: 'HUD: ровные плитки эффектов и брони' },
      { date: '21 дек', title: 'ClickGUI: чёрный экран после быстрого открытия исправлен' },
      { date: '14 дек', title: 'Сборка 0.2.97: Via DLC на Minecraft 26.3' }
    ],
    backgrounds: { caustics: 1, space: 2, aurora: 3 }
  };

  const RESOLUTION_PRESETS = {
    '1280x720': [1280, 720],
    '1600x900': [1600, 900],
    '1920x1080': [1920, 1080],
    '2560x1440': [2560, 1440]
  };

  const WINDOW_MODES = ['fullscreen', 'maximized', 'windowed'];
  const AFTER_LAUNCH = ['open', 'minimize', 'hide', 'close'];
  const NETWORK_MODES = ['system', 'direct', 'custom'];

  const DEFAULT_SETTINGS = {
    gameDir: 'D:\\Games\\Via DLC',
    dataDir: '%APPDATA%\\Via\\Launcher',
    ramGb: 8,
    resolutionPreset: '1920x1080',
    width: 1920,
    height: 1080,
    windowMode: 'windowed',
    fullscreen: false,
    renderDistance: 12,
    quickPlay: 'menu',
    server: 'play.viadlc.ru',
    world: 'New World',
    extraArgs: '',
    background: 'caustics',
    uiSound: true,
    reduceMotion: false,
    portableMode: false,
    afterLaunch: 'open',
    discreteGpu: true,
    discordRpc: true,
    recommendServer: true,
    ecoMode: true,
    crashReports: true,
    developerMode: false,
    trayOnClose: true,
    launchAtStartup: false,
    autoUpdate: true,
    updateChannel: 'stable',
    networkMode: 'system',
    proxy: ''
  };

  const TAB_TITLES = { launch: 'Запуск', files: 'Файлы игры', appearance: 'Оформление', integrations: 'Интеграции' };
  const WINDOW_LABELS = { fullscreen: 'Полный экран', maximized: 'Развёрнутый', windowed: 'Оконный' };
  const NETWORK_LABELS = { system: 'системный', direct: 'без прокси', custom: 'свой прокси' };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function icon(name, cls = '') {
    return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
  }

  function hydrateIcons(root = document) {
    $$('[data-icon]', root).forEach((el) => {
      if (el.dataset.iconReady === '1') return;
      el.innerHTML = icon(el.dataset.icon);
      el.dataset.iconReady = '1';
    });
  }

  function clampInt(value, min, max, fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function initials(name) {
    return String(name || '?').trim().slice(0, 2).toUpperCase();
  }

  function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }

  function defaultSettings() {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }

  function defaultState() {
    return { version: 1, accounts: ['Koi', 'Mira', 'Tundra'], activeAccount: 'Koi', settings: defaultSettings() };
  }

  function sanitizeSettings(raw) {
    const s = defaultSettings();
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.gameDir === 'string') s.gameDir = raw.gameDir;
    if (typeof raw.dataDir === 'string') s.dataDir = raw.dataDir;
    s.ramGb = clampInt(raw.ramGb, 2, 16, s.ramGb);
    if (raw.resolutionPreset === 'custom' || Object.prototype.hasOwnProperty.call(RESOLUTION_PRESETS, raw.resolutionPreset)) s.resolutionPreset = raw.resolutionPreset;
    s.width = clampInt(raw.width, 640, 7680, s.width);
    s.height = clampInt(raw.height, 480, 4320, s.height);
    if (WINDOW_MODES.includes(raw.windowMode)) s.windowMode = raw.windowMode;
    else if (typeof raw.fullscreen === 'boolean') s.windowMode = raw.fullscreen ? 'fullscreen' : 'windowed';
    s.fullscreen = s.windowMode === 'fullscreen';
    ['uiSound', 'reduceMotion', 'portableMode', 'discreteGpu', 'discordRpc', 'recommendServer', 'ecoMode', 'crashReports', 'developerMode', 'trayOnClose', 'launchAtStartup', 'autoUpdate'].forEach((key) => {
      if (typeof raw[key] === 'boolean') s[key] = raw[key];
    });
    if (AFTER_LAUNCH.includes(raw.afterLaunch)) s.afterLaunch = raw.afterLaunch;
    else if (typeof raw.minimizeOnLaunch === 'boolean') s.afterLaunch = raw.minimizeOnLaunch ? 'minimize' : 'open';
    s.renderDistance = clampInt(raw.renderDistance, 2, 32, s.renderDistance);
    if (['menu', 'server', 'world'].includes(raw.quickPlay)) s.quickPlay = raw.quickPlay;
    if (typeof raw.server === 'string') s.server = raw.server;
    if (typeof raw.world === 'string') s.world = raw.world;
    if (typeof raw.extraArgs === 'string') s.extraArgs = raw.extraArgs;
    if (Object.prototype.hasOwnProperty.call(DEMO.backgrounds, raw.background)) s.background = raw.background;
    if (raw.updateChannel === 'stable' || raw.updateChannel === 'beta') s.updateChannel = raw.updateChannel;
    if (NETWORK_MODES.includes(raw.networkMode)) s.networkMode = raw.networkMode;
    if (typeof raw.proxy === 'string') s.proxy = raw.proxy;
    if (s.resolutionPreset !== 'custom' && RESOLUTION_PRESETS[s.resolutionPreset]) {
      s.width = RESOLUTION_PRESETS[s.resolutionPreset][0];
      s.height = RESOLUTION_PRESETS[s.resolutionPreset][1];
    }
    return s;
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return base;
      const saved = JSON.parse(raw);
      const accounts = Array.isArray(saved.accounts) ? saved.accounts.filter((n) => typeof n === 'string' && NICK_RE.test(n)) : [];
      const st = {
        version: 1,
        accounts: accounts.length ? accounts : base.accounts,
        activeAccount: accounts.includes(saved.activeAccount) ? saved.activeAccount : (accounts[0] || base.activeAccount),
        settings: sanitizeSettings(saved.settings)
      };
      return st;
    } catch (err) {
      return base;
    }
  }

  let state = loadState();

  function saveState() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (err) { /* localStorage can be unavailable on file:// */ }
  }

  const runtime = {
    phase: 'idle',
    step: '',
    startedAt: 0,
    launchTimers: [],
    elapsedTimer: 0,
    update: { state: 'idle', progress: 0 },
    updateTimer: 0,
    serverIdx: 0,
    serverRefreshing: false,
    checkingFiles: false,
    lastSettingsTab: 'launch'
  };

  let currentModal = null;
  let lastFocus = null;

  /* ---------- Background shader (port of ClickGUI / Via DLC main menu) ---------- */
  const BG_VERT = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const BG_FRAG = `#version 300 es
precision highp float;
uniform vec4 u_res;
uniform float u_base;
out vec4 outColor;

const float TAU = 6.28318530718;

float hash21(vec2 p0) {
  vec2 p = fract(p0 * vec2(123.34, 456.21));
  p += vec2(dot(p, p + vec2(45.32, 45.32)));
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p0) {
  vec3 p3 = fract(vec3(p0.x, p0.y, p0.x) * vec3(0.1031, 0.1030, 0.0973));
  p3 += vec3(dot(p3, p3.yzx + vec3(33.33, 33.33, 33.33)));
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p0) {
  vec2 p = p0;
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}

vec2 glsl_mod(vec2 x, float y) {
  return x - vec2(y) * floor(x / vec2(y));
}

float causticLayer(vec2 uv, float t) {
  vec2 p = glsl_mod(uv * TAU, TAU) - vec2(250.0, 250.0);
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(
      cos(tt - i.x) + sin(tt + i.y),
      sin(tt - i.y) + cos(tt + i.x)
    );
    vec2 den = vec2(i.x + tt, i.y + tt);
    vec2 div = vec2(sin(den.x) / inten, cos(den.y) / inten);
    c += 1.0 / length(vec2(p.x / div.x, p.y / div.y));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

vec3 bgCaustics(vec2 p, vec2 res, float time) {
  vec2 uv = p / vec2(res.y);
  float t = time * 0.20;
  float c1 = causticLayer(uv * 1.55 + vec2(0.15, 0.35), t * 0.55);
  float c2 = causticLayer(uv * 2.25 + vec2(3.7, 1.2), t * 0.42 + 2.0);
  float c = c1 * 0.72 + c2 * 0.40;
  c = 1.0 - exp(-c * 1.15);
  c = smoothstep(0.06, 0.86, c);
  vec3 base = vec3(0.004, 0.007, 0.012);
  vec3 tint = vec3(0.34, 0.48, 0.66);
  vec3 col = base + tint * c * 0.62;
  col *= 1.0 - 0.42 * smoothstep(0.32, 1.05, length(uv));
  return col;
}

vec3 bgSpace(vec2 p, vec2 res, float time) {
  vec2 uv = (p - 0.5 * res) / vec2(res.y);
  vec3 col = vec3(0.0035, 0.0055, 0.011);
  float haze = fbm(uv * 2.1 + vec2(time * 0.006, 0.0));
  col += vec3(0.018, 0.028, 0.050) * smoothstep(0.45, 0.92, haze);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float sc = 15.0 + fl * 11.0;
    vec2 drift = vec2(time * (0.004 + 0.003 * fl), 0.0);
    vec2 g = (uv + drift) * sc + vec2(fl * 19.7);
    vec2 id = floor(g);
    vec2 f = fract(g) - vec2(0.5, 0.5);
    vec2 rnd = hash22(id);
    vec2 off = (rnd - vec2(0.5, 0.5)) * 0.7;
    float d = length(f - off);
    float present = step(0.70, hash21(id + vec2(3.1, 3.1)));
    float star = (1.0 - smoothstep(0.0, 0.045, d)) * present;
    float tw = 0.75 + 0.25 * sin(time * (0.5 + rnd.x) + rnd.y * 20.0);
    col += vec3(0.78, 0.87, 1.0) * star * tw * (0.30 + 0.26 * fl);
    float halo = exp(-d * d / 0.004) * step(0.93, hash21(id + vec2(9.7, 9.7)));
    col += vec3(0.30, 0.44, 0.72) * halo * 0.5;
  }
  col *= 1.0 - 0.30 * smoothstep(0.42, 1.08, length(uv));
  return col;
}

vec3 bgAurora(vec2 p, vec2 res, float time) {
  vec2 uv = (p - 0.5 * res) / vec2(res.y);
  float t = time * 0.032;
  vec2 q = uv * vec2(1.25, 1.9) + vec2(0.0, 0.15);
  float w = fbm(q * 1.35 + vec2(t, -t * 0.6));
  q += vec2(w * 0.95, w * 0.35);
  float n = fbm(q * 1.75 + vec2(-t * 0.8, t * 0.45));
  float band = smoothstep(0.42, 0.82, n);
  vec3 col = vec3(0.003, 0.004, 0.008);
  col += vec3(0.10, 0.16, 0.25) * band * band;
  col += vec3(0.18, 0.24, 0.32) * band * band * band * band;
  col *= 1.0 - 0.38 * smoothstep(0.38, 1.06, length(uv));
  return col;
}

void main() {
  vec2 res = u_res.xy;
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 col;
  if (u_base < 1.5) col = bgCaustics(p, res, u_res.w);
  else if (u_base < 2.5) col = bgSpace(p, res, u_res.w);
  else col = bgAurora(p, res, u_res.w);
  outColor = vec4(col, 1.0);
}`;

  const bg = { gl: null, program: null, uRes: null, uBase: null, raf: 0, elapsed: 0, startTime: 0, activeBg: '', activeReduced: null };

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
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
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    } catch (err) { gl = null; }
    if (!gl) { app.classList.add('no-webgl'); return; }
    const vs = compileShader(gl, gl.VERTEX_SHADER, BG_VERT);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, BG_FRAG);
    if (!vs || !fs) { app.classList.add('no-webgl'); return; }
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { app.classList.add('no-webgl'); return; }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);

    bg.gl = gl;
    bg.program = program;
    bg.uRes = gl.getUniformLocation(program, 'u_res');
    bg.uBase = gl.getUniformLocation(program, 'u_base');
    bg.canvas = canvas;
    document.addEventListener('visibilitychange', () => { updateBackground(); });
  }

  function stopBackgroundLoop() {
    if (bg.raf) {
      cancelAnimationFrame(bg.raf);
      bg.raf = 0;
    }
  }

  function drawBackground(t) {
    if (!bg.gl) return;
    const gl = bg.gl;
    gl.uniform4f(bg.uRes, bg.canvas.width, bg.canvas.height, 1, t);
    gl.uniform1f(bg.uBase, DEMO.backgrounds[state.settings.background] || 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function updateBackground() {
    const app = $('#app');
    app.dataset.background = state.settings.background;
    if (!bg.gl) return;
    stopBackgroundLoop();
    if (effectiveReducedMotion() || document.hidden) {
      drawBackground(bg.elapsed);
      return;
    }
    bg.startTime = performance.now() - bg.elapsed * 1000;
    const tick = (now) => {
      if (effectiveReducedMotion() || document.hidden) { bg.raf = 0; return; }
      bg.elapsed = (now - bg.startTime) / 1000;
      drawBackground(bg.elapsed);
      bg.raf = requestAnimationFrame(tick);
    };
    bg.raf = requestAnimationFrame(tick);
  }

  function effectiveReducedMotion() {
    if (state.settings.reduceMotion) return true;
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---------- Small helpers ---------- */
  function updateFit() {
    const pad = 40;
    const scale = Math.min((window.innerWidth - pad) / LOGICAL_W, (window.innerHeight - pad) / LOGICAL_H);
    const clamped = Math.max(0.45, Math.min(1.45, scale));
    document.documentElement.style.setProperty('--scale', clamped.toFixed(4));
  }

  function setValue(el, value) {
    if (el && el.value !== String(value)) el.value = String(value);
  }

  function formatElapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const sec = String(total % 60).padStart(2, '0');
    return `${m}:${sec}`;
  }

  function showToast(text, tone = 'success') {
    const host = $('#toasts');
    if (!host) return;
    while (host.children.length >= 4) host.removeChild(host.firstElementChild);
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.dataset.tone = tone;
    const iconName = tone === 'success' ? 'check' : (tone === 'error' ? 'triangle-alert' : 'info');
    toast.innerHTML = icon(iconName);
    const span = document.createElement('span');
    span.textContent = text;
    toast.appendChild(span);
    host.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('in'));
    setTimeout(() => {
      toast.classList.remove('in');
      toast.classList.add('out');
      setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
    }, 2800);
  }

  function buildLaunchArgs() {
    // RAM, fullscreen, window mode and launcher integrations are applied by the desktop host.
    // horizon-client.exe only receives the flags it understands.
    const s = state.settings;
    const dir = s.gameDir.trim().replace(/[\\/]+$/, '');
    const resources = dir ? `${dir}\\resources\\26.3` : 'resources\\26.3';
    const args = ['horizon-client.exe', '--resources', `"${resources}"`];
    args.push('--width', String(s.width), '--height', String(s.height));
    if (state.activeAccount) args.push('--name', state.activeAccount);
    args.push('--render-distance', String(s.renderDistance));
    if (s.quickPlay === 'server' && s.server.trim()) args.push('--server', s.server.trim());
    if (s.quickPlay === 'world' && s.world.trim()) args.push('--quickPlaySingleplayer', `"${s.world.trim()}"`);
    if (s.extraArgs.trim()) args.push(s.extraArgs.trim());
    args.push('--control');
    return args.join(' ');
  }

  function balanceAdvice(ramGb) {
    if (ramGb <= 4) return 'Меньше рекомендованных 8 ГБ: мир будет дольше загружаться, возможны рывки.';
    if (ramGb <= 8) return 'Рекомендуем 8 ГБ: клиенту хватит четверти установленной памяти.';
    if (ramGb <= 12) return '12 ГБ — с запасом для больших миров и дальней прорисовки.';
    return '16 ГБ — максимум. Остальным приложениям останется половина установленной памяти.';
  }

  /* ---------- Hero and launch ---------- */
  function renderAccountChip() {
    const name = state.activeAccount || 'Нет аккаунта';
    const avatar = $('#accountAvatar');
    const label = $('#accountName');
    if (avatar) avatar.textContent = initials(state.activeAccount);
    if (label) label.textContent = name;
    const btn = $('#accountBtn');
    if (btn) btn.setAttribute('aria-label', `Аккаунт ${name}. Открыть список аккаунтов`);
  }

  function renderMeta() {
    const s = state.settings;
    const ram = $('#metaRamText');
    const display = $('#metaDisplayText');
    const dir = $('#metaDirText');
    if (ram) ram.textContent = `${s.ramGb} ГБ ОЗУ`;
    if (display) display.textContent = `${s.width} × ${s.height} · ${WINDOW_LABELS[s.windowMode]}`;
    if (dir) dir.textContent = s.gameDir.trim() || 'Папка не выбрана';
    const dirBtn = $('#metaDir');
    if (dirBtn) dirBtn.title = `Папка игры: ${s.gameDir.trim() || 'не выбрана'}`;
    const metaRam = $('#metaRam');
    if (metaRam) metaRam.title = 'Изменить память';
    const metaDisplay = $('#metaDisplay');
    if (metaDisplay) metaDisplay.title = 'Изменить окно и разрешение';
    const devBadge = $('#devBadge');
    if (devBadge) devBadge.hidden = !s.developerMode;
  }

  function renderLaunchButton() {
    const btn = $('#playBtn');
    const iconHost = $('#playIcon');
    const label = $('#playLabel');
    if (!btn || !iconHost || !label) return;
    let iconName = 'play';
    let text = 'Играть';
    let busy = false;
    if (runtime.phase === 'preparing' || runtime.phase === 'starting') {
      iconName = 'loader-circle';
      text = runtime.step || 'Подготовка';
      busy = true;
    } else if (runtime.phase === 'running') {
      iconName = 'square';
      text = 'Остановить игру';
    } else if (runtime.phase === 'stopping') {
      iconName = 'loader-circle';
      text = 'Завершение';
      busy = true;
    }
    btn.dataset.phase = runtime.phase;
    iconHost.innerHTML = icon(iconName, iconName === 'loader-circle' ? 'spin' : '');
    label.textContent = text;
    btn.setAttribute('aria-label', text);
    if (busy) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
    if (busy) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
    const app = $('#app');
    if (app) app.dataset.phase = runtime.phase;
  }

  function renderStatus() {
    const title = $('#statusTitle');
    const sub = $('#statusSub');
    const dot = $('#statusDot');
    if (!title || !sub || !dot) return;
    const s = state.settings;
    if (runtime.phase === 'running') {
      title.textContent = 'Клиент запущен';
      sub.textContent = `Идёт ${formatElapsed(Date.now() - runtime.startedAt)} · ${s.ramGb} ГБ ОЗУ · ${state.activeAccount || 'без ника'}`;
      dot.dataset.tone = 'good';
    } else if (runtime.phase === 'preparing' || runtime.phase === 'starting' || runtime.phase === 'stopping') {
      title.textContent = runtime.step || 'Запуск';
      sub.textContent = runtime.phase === 'stopping' ? 'Закрываем клиент' : 'Проверяем файлы и готовим ресурсы';
      dot.dataset.tone = 'busy';
    } else if (!s.gameDir.trim()) {
      title.textContent = 'Папка игры не выбрана';
      sub.textContent = 'Открой настройки и укажи путь к файлам игры';
      dot.dataset.tone = 'error';
    } else {
      title.textContent = 'Готов к запуску';
      const dev = s.developerMode ? ' · dev' : '';
      sub.textContent = `Minecraft 26.3 · ${s.ramGb} ГБ ОЗУ · ${s.width}×${s.height}${dev}`;
      dot.dataset.tone = 'good';
    }
  }

  /* ---------- Server, update, news ---------- */
  function renderServer() {
    const data = DEMO.server;
    const idx = runtime.serverIdx % data.players.length;
    const host = $('#serverHost');
    const name = $('#serverName');
    const players = $('#serverPlayers');
    const ping = $('#serverPing');
    const stateText = $('#serverStateText');
    const refreshIcon = $('#refreshIcon');
    if (host) host.textContent = data.host;
    if (name) name.textContent = data.name;
    if (players) players.textContent = `${data.players[idx]} / ${data.maxPlayers}`;
    if (ping) ping.textContent = `${data.ping[idx]} мс`;
    if (stateText) stateText.textContent = runtime.serverRefreshing ? 'Обновление' : 'Онлайн';
    if (refreshIcon) refreshIcon.innerHTML = icon('refresh-cw', runtime.serverRefreshing ? 'spin' : '');
  }

  function renderNews() {
    const list = $('#newsList');
    if (!list) return;
    list.textContent = '';
    DEMO.news.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'news-item';
      const date = document.createElement('span');
      date.className = 'news-date';
      date.textContent = item.date;
      const title = document.createElement('span');
      title.className = 'news-title';
      title.textContent = item.title;
      row.appendChild(date);
      row.appendChild(title);
      list.appendChild(row);
    });
  }

  function renderUpdate() {
    const btn = $('#updateBtn');
    const status = $('#updateStatus');
    const progress = $('#updateProgress');
    const fill = $('#updateFill');
    const version = $('#updateVersion');
    if (!btn || !status || !progress || !fill) return;
    if (version) version.textContent = DEMO.update.version;
    const ui = runtime.update;
    if (ui.state === 'idle') {
      btn.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Скачать';
      status.textContent = `${DEMO.update.sizeMb} МБ · ${DEMO.update.changes} ${plural(DEMO.update.changes, ['изменение', 'изменения', 'изменений'])}`;
      progress.hidden = true;
      fill.style.width = '0%';
    } else if (ui.state === 'downloading') {
      btn.hidden = false;
      btn.disabled = true;
      btn.textContent = 'Загрузка';
      status.textContent = `Загрузка… ${Math.round(ui.progress)}%`;
      progress.hidden = false;
      fill.style.width = `${ui.progress}%`;
    } else {
      btn.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Готово';
      status.textContent = `Установлено · ${DEMO.update.version}`;
      progress.hidden = false;
      fill.style.width = '100%';
    }
  }

  /* ---------- Settings controls ---------- */
  function setRangeFill(input, value, min, max) {
    if (!input) return;
    const pct = ((Number(value) - min) / (max - min)) * 100;
    input.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct))}%`);
  }

  function renderSettingsControls() {
    const s = state.settings;

    const ramRange = $('#ramRange');
    setValue(ramRange, s.ramGb);
    setRangeFill(ramRange, s.ramGb, 2, 16);
    const ramValue = $('#ramValue');
    if (ramValue) ramValue.textContent = `${s.ramGb} ГБ`;
    const ramMb = $('#ramMb');
    if (ramMb) ramMb.textContent = `${s.ramGb * 1024} МБ`;
    const ramHint = $('#ramHint');
    if (ramHint) ramHint.textContent = `Сколько оперативной памяти отдать клиенту. Установлено ${DEMO.system.installedRamGb} ГБ.`;
    const ramAdvice = $('#ramAdvice');
    if (ramAdvice) ramAdvice.textContent = balanceAdvice(s.ramGb);
    $$('.seg-btn[data-ram]').forEach((btn) => btn.setAttribute('aria-pressed', String(Number(btn.dataset.ram) === s.ramGb)));

    $$('.choice-card[data-window-mode]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.windowMode === s.windowMode)));
    const preset = $('#resolutionPreset');
    setValue(preset, s.resolutionPreset);
    const customFields = $('#customResFields');
    if (customFields) customFields.hidden = s.resolutionPreset !== 'custom';
    setValue($('#widthInput'), s.width);
    setValue($('#heightInput'), s.height);

    $$('.choice-card[data-after-launch]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.afterLaunch === s.afterLaunch)));

    const renderRange = $('#renderRange');
    setValue(renderRange, s.renderDistance);
    setRangeFill(renderRange, s.renderDistance, 2, 32);
    const renderValue = $('#renderValue');
    if (renderValue) renderValue.textContent = `${s.renderDistance} ${plural(s.renderDistance, ['чанк', 'чанка', 'чанков'])}`;

    $$('.seg-btn[data-quick]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.quick === s.quickPlay)));
    const quickRow = $('#quickTargetRow');
    if (quickRow) quickRow.hidden = s.quickPlay === 'menu';
    const quickLabel = $('#quickTargetLabel');
    const quickInput = $('#quickTargetInput');
    if (quickLabel && quickInput) {
      const isServer = s.quickPlay === 'server';
      quickLabel.textContent = isServer ? 'Адрес сервера' : 'Название мира';
      quickInput.placeholder = isServer ? 'play.example.com' : 'New World';
      quickInput.setAttribute('aria-label', isServer ? 'Адрес сервера' : 'Название мира');
      if (s.quickPlay !== 'menu') setValue(quickInput, isServer ? s.server : s.world);
    }

    setValue($('#extraArgs'), s.extraArgs);
    const preview = $('#launchPreview');
    if (preview) preview.textContent = buildLaunchArgs();
    const previewMeta = $('#previewMeta');
    if (previewMeta) {
      const parts = [
        `Память ${s.ramGb} ГБ`,
        `${s.width}×${s.height}`,
        `${WINDOW_LABELS[s.windowMode].toLowerCase()} режим`,
        `сеть: ${NETWORK_LABELS[s.networkMode]}`,
        `папка ${s.gameDir.trim() || 'не выбрана'}`
      ];
      if (s.developerMode) parts.push('dev');
      previewMeta.textContent = parts.join(' · ');
    }

    const dir = s.gameDir.trim();
    const dirInput = $('#gameDirInput');
    setValue(dirInput, s.gameDir);
    const dirField = $('#gameDirField');
    if (dirField) dirField.classList.toggle('invalid', !dir);
    if (dirInput) dirInput.setAttribute('aria-invalid', dir ? 'false' : 'true');
    const dirError = $('#gameDirError');
    if (dirError) dirError.hidden = !!dir;
    const treeRoot = $('#treeRoot');
    if (treeRoot) treeRoot.textContent = dir || 'Папка не выбрана';

    setValue($('#dataDirInput'), s.dataDir);

    $$('.switch[data-setting]').forEach((btn) => {
      btn.setAttribute('aria-checked', String(!!state.settings[btn.dataset.setting]));
    });
    $$('.bg-option').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.bg === s.background)));
    $$('.seg-btn[data-channel]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.channel === s.updateChannel)));
    $$('.seg-btn[data-network]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.network === s.networkMode)));
    const proxyRow = $('#proxyRow');
    if (proxyRow) proxyRow.hidden = s.networkMode !== 'custom';
    setValue($('#proxyInput'), s.proxy);
  }

  function renderAccountsList() {
    const list = $('#accountsList');
    if (!list) return;
    list.textContent = '';
    state.accounts.forEach((name) => {
      const active = name === state.activeAccount;
      const row = document.createElement('div');
      row.className = 'account-row' + (active ? ' active' : '');

      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'account-pick';
      pick.dataset.accountSelect = name;
      pick.setAttribute('aria-pressed', String(active));
      pick.setAttribute('aria-label', active ? `${name}, активный аккаунт` : `Выбрать аккаунт ${name}`);

      const avatar = document.createElement('span');
      avatar.className = 'account-avatar';
      avatar.textContent = initials(name);
      const copy = document.createElement('span');
      copy.className = 'account-copy';
      const nick = document.createElement('span');
      nick.className = 'account-name';
      nick.textContent = name;
      const meta = document.createElement('span');
      meta.className = 'account-meta';
      meta.textContent = active ? 'Активный аккаунт' : 'Выбрать';
      copy.appendChild(nick);
      copy.appendChild(meta);
      pick.appendChild(avatar);
      pick.appendChild(copy);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn';
      remove.dataset.accountRemove = name;
      remove.setAttribute('aria-label', `Удалить аккаунт ${name}`);
      remove.title = state.accounts.length <= 1 ? 'Нужен хотя бы один аккаунт' : 'Удалить аккаунт';
      remove.disabled = state.accounts.length <= 1;
      remove.innerHTML = icon('trash-2');

      row.appendChild(pick);
      row.appendChild(remove);
      list.appendChild(row);
    });
    const summary = $('#accountsSummary');
    if (summary) {
      const n = state.accounts.length;
      summary.textContent = `${n} ${plural(n, ['аккаунт', 'аккаунта', 'аккаунтов'])} · via-alts.txt`;
    }
    const previewAvatar = $('#accountPreviewAvatar');
    const previewName = $('#accountPreviewName');
    if (previewAvatar) previewAvatar.textContent = initials(state.activeAccount);
    if (previewName) previewName.textContent = state.activeAccount || 'Нет аккаунта';
  }

  function syncUI() {
    const reduced = effectiveReducedMotion();
    document.body.classList.toggle('reduce-motion', reduced);
    const appearanceChanged = bg.activeBg !== state.settings.background || bg.activeReduced !== reduced;
    bg.activeBg = state.settings.background;
    bg.activeReduced = reduced;
    if (appearanceChanged) updateBackground();
    renderAccountChip();
    renderMeta();
    renderLaunchButton();
    renderStatus();
    renderServer();
    renderUpdate();
    renderSettingsControls();
    renderAccountsList();
  }

  /* ---------- Modals and tabs ---------- */
  const FOCUSABLE = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function setAppInert(inert) {
    ['.titlebar', '.stage', '.dock'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      if (inert) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }

  function openModal(overlay, preferredFocus) {
    if (!overlay) return;
    if (currentModal && currentModal !== overlay) closeModal(true);
    lastFocus = document.activeElement;
    currentModal = overlay;
    overlay.classList.add('open');
    overlay.removeAttribute('inert');
    overlay.setAttribute('aria-hidden', 'false');
    setAppInert(true);
    // Wait two frames: visibility is inherited from the fading overlay and is not focusable on the first frame.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const target = preferredFocus || overlay.querySelector('[data-autofocus]') || overlay.querySelector('.modal');
        if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
      });
    });
  }

  function closeModal(silent = false) {
    if (!currentModal) return;
    const overlay = currentModal;
    currentModal = null;
    overlay.classList.remove('open');
    overlay.setAttribute('inert', '');
    overlay.setAttribute('aria-hidden', 'true');
    setAppInert(false);
    if (!silent && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }

  function selectSettingsTab(tab, focusTab = false) {
    if (!TAB_TITLES[tab]) tab = 'launch';
    runtime.lastSettingsTab = tab;
    $$('.settings-tab').forEach((btn) => {
      const selected = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) btn.focus({ preventScroll: true });
    });
    $$('.settings-panel').forEach((panel) => { panel.hidden = panel.id !== `panel-${tab}`; });
    const title = $('#settingsPanelTitle');
    if (title) title.textContent = TAB_TITLES[tab];
    const body = $('#settingsBody');
    if (body) body.scrollTop = 0;
  }

  function openSettings(tab) {
    selectSettingsTab(tab || runtime.lastSettingsTab || 'launch');
    const active = $(`.settings-tab[data-tab="${runtime.lastSettingsTab}"]`);
    openModal($('#settingsOverlay'), active);
  }

  function openAccounts() {
    renderAccountsList();
    const active = $('#accountsOverlay .account-row.active .account-pick');
    openModal($('#accountsOverlay'), active || $('#accountsOverlay .modal'));
  }

  /* ---------- Accounts ---------- */
  function showAccountError(text) {
    const err = $('#accountError');
    if (!err) return;
    err.textContent = text;
    err.hidden = false;
  }

  function clearAccountError() {
    const err = $('#accountError');
    if (err) {
      err.textContent = '';
      err.hidden = true;
    }
  }

  function addAccount() {
    const input = $('#accountNameInput');
    if (!input) return;
    const name = input.value.trim();
    if (!NICK_RE.test(name)) {
      showAccountError('3–16 символов: латиница, цифры и _');
      input.focus();
      return;
    }
    if (state.accounts.some((n) => n.toLowerCase() === name.toLowerCase())) {
      showAccountError('Такой ник уже есть');
      input.focus();
      return;
    }
    state.accounts.push(name);
    state.activeAccount = name;
    saveState();
    input.value = '';
    clearAccountError();
    syncUI();
    showToast(`Аккаунт ${name} добавлен`, 'success');
    input.focus();
  }

  function focusActiveAccount() {
    if (currentModal !== $('#accountsOverlay')) return;
    requestAnimationFrame(() => {
      const active = $('#accountsOverlay .account-row.active .account-pick');
      if (active) active.focus({ preventScroll: true });
    });
  }

  function selectAccount(name) {
    if (!state.accounts.includes(name)) return;
    if (state.activeAccount === name) return;
    state.activeAccount = name;
    clearAccountError();
    saveState();
    syncUI();
    focusActiveAccount();
  }

  function removeAccount(name) {
    if (!state.accounts.includes(name)) return;
    if (state.accounts.length <= 1) {
      showAccountError('Нужен хотя бы один аккаунт');
      return;
    }
    state.accounts = state.accounts.filter((n) => n !== name);
    if (state.activeAccount === name) state.activeAccount = state.accounts[0];
    clearAccountError();
    saveState();
    syncUI();
    showToast(`Аккаунт ${name} удалён`, 'info');
    focusActiveAccount();
  }

  /* ---------- Launch, update, server ---------- */
  function clearLaunchTimers() {
    runtime.launchTimers.forEach((id) => clearTimeout(id));
    runtime.launchTimers = [];
  }

  function setPhase(phase, step = '') {
    runtime.phase = phase;
    runtime.step = step;
    renderLaunchButton();
    renderStatus();
  }

  function beginRunning() {
    clearLaunchTimers();
    runtime.startedAt = Date.now();
    runtime.phase = 'running';
    runtime.step = '';
    if (runtime.elapsedTimer) clearInterval(runtime.elapsedTimer);
    runtime.elapsedTimer = setInterval(() => { if (runtime.phase === 'running') renderStatus(); }, 1000);
    renderLaunchButton();
    renderStatus();
    showToast(`Клиент запущен · ${state.activeAccount} · демо-режим`, 'success');
  }

  function stopClient() {
    if (runtime.phase !== 'running') return;
    if (runtime.elapsedTimer) {
      clearInterval(runtime.elapsedTimer);
      runtime.elapsedTimer = 0;
    }
    clearLaunchTimers();
    playUiSound('stop');
    runtime.phase = 'stopping';
    runtime.step = 'Завершение';
    renderLaunchButton();
    renderStatus();
    runtime.launchTimers.push(setTimeout(() => {
      setPhase('idle', '');
      showToast('Клиент остановлен · демо-режим', 'info');
    }, 480));
  }

  function launchClient() {
    if (runtime.phase === 'running') {
      stopClient();
      return;
    }
    if (runtime.phase !== 'idle') return;
    if (!state.settings.gameDir.trim()) {
      showToast('Укажи папку игры в настройках', 'error');
      openSettings('files');
      return;
    }
    if (!state.activeAccount) {
      showToast('Добавь аккаунт', 'error');
      openAccounts();
      return;
    }
    clearLaunchTimers();
    playUiSound('launch');
    setPhase('preparing', 'Проверка файлов');
    runtime.launchTimers.push(setTimeout(() => {
      setPhase('preparing', 'Подготовка ресурсов');
      runtime.launchTimers.push(setTimeout(() => {
        setPhase('starting', 'Запуск Via DLC');
        runtime.launchTimers.push(setTimeout(() => { beginRunning(); }, 850));
      }, 750));
    }, 650));
  }

  function startUpdate() {
    if (runtime.update.state !== 'idle') return;
    runtime.update.state = 'downloading';
    runtime.update.progress = 0;
    renderUpdate();
    runtime.updateTimer = setInterval(() => {
      runtime.update.progress = Math.min(100, runtime.update.progress + 4 + Math.random() * 7);
      if (runtime.update.progress >= 100) {
        runtime.update.progress = 100;
        runtime.update.state = 'done';
        clearInterval(runtime.updateTimer);
        runtime.updateTimer = 0;
        renderUpdate();
        showToast(`Обновление ${DEMO.update.version} установлено · демо-режим`, 'success');
      } else {
        renderUpdate();
      }
    }, 170);
  }

  function refreshServer() {
    if (runtime.serverRefreshing) return;
    runtime.serverRefreshing = true;
    renderServer();
    setTimeout(() => {
      runtime.serverIdx += 1;
      runtime.serverRefreshing = false;
      renderServer();
    }, 650);
  }

  async function copyText(text, okMessage) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMessage, 'success');
      return;
    } catch (err) { /* try legacy path below */ }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      if (!ok) throw new Error('copy failed');
      showToast(okMessage, 'success');
    } catch (err) {
      showToast('Не удалось скопировать', 'error');
    }
  }

  function checkFiles() {
    if (runtime.checkingFiles) return;
    if (!state.settings.gameDir.trim()) {
      showToast('Сначала укажи папку игры', 'error');
      return;
    }
    runtime.checkingFiles = true;
    const btn = $('#checkFilesBtn');
    const label = $('#checkFilesLabel');
    if (btn) btn.disabled = true;
    if (label) label.textContent = 'Проверка…';
    setTimeout(() => {
      runtime.checkingFiles = false;
      if (btn) btn.disabled = false;
      if (label) label.textContent = 'Проверить файлы';
      const status = $('#filesCheckStatus');
      if (status) status.textContent = `Проверено · ${DEMO.system.resourceFiles} ${plural(DEMO.system.resourceFiles, ['файл', 'файла', 'файлов'])}`;
      showToast(`Файлы на месте: ${DEMO.system.resourceFiles} из ${DEMO.system.resourceFiles}`, 'success');
    }, 900);
  }

  let audioCtx = null;
  function playUiSound(kind) {
    if (!state.settings.uiSound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      if (kind === 'stop') {
        osc.frequency.setValueAtTime(360, t);
        osc.frequency.exponentialRampToValueAtTime(240, t + 0.09);
      } else {
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.exponentialRampToValueAtTime(560, t + 0.09);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    } catch (err) { /* sound is optional */ }
  }

  /* ---------- Events ---------- */
  function applySettings() {
    saveState();
    syncUI();
  }

  function handleWindowAction(action) {
    if (action === 'tray') {
      showToast('Сворачивание в трей работает в настольной версии', 'info');
    } else if (action === 'minimize') {
      showToast('Сворачивание окна работает в настольной версии', 'info');
    } else if (action === 'close') {
      showToast(state.settings.trayOnClose
        ? 'Закрытие в трей работает в настольной версии'
        : 'Закрытие окна работает в настольной версии', 'info');
    }
  }

  function handleDockAction(action) {
    if (action === 'accounts') openAccounts();
    else if (action === 'settings') openSettings();
    else if (action === 'folder') showToast('Открытие папки игры работает в настольной версии', 'info');
    else if (action === 'discord') {
      showToast(state.settings.discordRpc
        ? 'Discord Rich Presence подключится в настольной версии'
        : 'Статус в Discord выключен в настройках', 'info');
    }
  }

  function bindSettingsTabs() {
    const tabs = $$('.settings-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => selectSettingsTab(tab.dataset.tab));
      tab.addEventListener('keydown', (event) => {
        const idx = tabs.indexOf(tab);
        let next = -1;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        event.preventDefault();
        selectSettingsTab(tabs[next].dataset.tab, true);
      });
    });
  }

  function bindSettingsButtons() {
    const body = $('#settingsBody');
    if (!body) return;
    body.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn || btn.disabled) return;
      const s = state.settings;

      if (btn.classList.contains('seg-btn') && btn.dataset.ram !== undefined) {
        s.ramGb = clampInt(btn.dataset.ram, 2, 16, s.ramGb);
        applySettings();
        return;
      }
      if (btn.classList.contains('seg-btn') && btn.dataset.quick) {
        s.quickPlay = btn.dataset.quick;
        applySettings();
        return;
      }
      if (btn.classList.contains('seg-btn') && btn.dataset.channel) {
        s.updateChannel = btn.dataset.channel;
        applySettings();
        return;
      }
      if (btn.classList.contains('seg-btn') && btn.dataset.network) {
        s.networkMode = btn.dataset.network;
        applySettings();
        return;
      }
      if (btn.classList.contains('bg-option') && btn.dataset.bg) {
        s.background = btn.dataset.bg;
        applySettings();
        return;
      }
      if (btn.classList.contains('choice-card') && btn.dataset.windowMode) {
        s.windowMode = btn.dataset.windowMode;
        s.fullscreen = s.windowMode === 'fullscreen';
        applySettings();
        return;
      }
      if (btn.classList.contains('choice-card') && btn.dataset.afterLaunch) {
        s.afterLaunch = btn.dataset.afterLaunch;
        applySettings();
        return;
      }
      if (btn.classList.contains('switch') && btn.dataset.setting) {
        const key = btn.dataset.setting;
        if (typeof s[key] !== 'boolean') return;
        s[key] = !s[key];
        applySettings();
      }
    });

    const reset = $('#resetSettingsBtn');
    if (reset) {
      reset.addEventListener('click', () => {
        state.settings = defaultSettings();
        applySettings();
        showToast('Настройки сброшены к значениям по умолчанию', 'info');
      });
    }
  }

  function bindSettingsInputs() {
    const ramRange = $('#ramRange');
    if (ramRange) {
      ramRange.addEventListener('input', () => {
        state.settings.ramGb = clampInt(ramRange.value, 2, 16, state.settings.ramGb);
        applySettings();
      });
    }

    const renderRange = $('#renderRange');
    if (renderRange) {
      renderRange.addEventListener('input', () => {
        state.settings.renderDistance = clampInt(renderRange.value, 2, 32, state.settings.renderDistance);
        applySettings();
      });
    }

    const preset = $('#resolutionPreset');
    if (preset) {
      preset.addEventListener('change', () => {
        const value = preset.value;
        state.settings.resolutionPreset = value;
        if (value !== 'custom' && RESOLUTION_PRESETS[value]) {
          state.settings.width = RESOLUTION_PRESETS[value][0];
          state.settings.height = RESOLUTION_PRESETS[value][1];
        }
        applySettings();
      });
    }

    const bindDimension = (selector, key, min, max) => {
      const input = $(selector);
      if (!input) return;
      input.addEventListener('input', () => {
        const raw = input.value.trim();
        if (raw === '') return;
        const n = Math.round(Number(raw));
        if (!Number.isFinite(n) || n < min || n > max) return;
        if (state.settings[key] === n) return;
        state.settings[key] = n;
        state.settings.resolutionPreset = 'custom';
        saveState();
        syncUI();
      });
      input.addEventListener('change', () => {
        const raw = input.value.trim();
        state.settings[key] = raw === '' ? state.settings[key] : clampInt(raw, min, max, state.settings[key]);
        state.settings.resolutionPreset = 'custom';
        applySettings();
      });
    };
    bindDimension('#widthInput', 'width', 640, 7680);
    bindDimension('#heightInput', 'height', 480, 4320);

    const quickInput = $('#quickTargetInput');
    if (quickInput) {
      quickInput.addEventListener('input', () => {
        const s = state.settings;
        if (s.quickPlay === 'server') s.server = quickInput.value;
        else if (s.quickPlay === 'world') s.world = quickInput.value;
        else return;
        applySettings();
      });
    }

    const extraArgs = $('#extraArgs');
    if (extraArgs) {
      extraArgs.addEventListener('input', () => {
        state.settings.extraArgs = extraArgs.value;
        applySettings();
      });
    }

    const gameDir = $('#gameDirInput');
    if (gameDir) {
      gameDir.addEventListener('input', () => {
        state.settings.gameDir = gameDir.value;
        applySettings();
      });
      gameDir.addEventListener('blur', () => {
        if (state.settings.gameDir !== state.settings.gameDir.trim()) {
          state.settings.gameDir = state.settings.gameDir.trim();
          applySettings();
        }
      });
    }

    const dataDir = $('#dataDirInput');
    if (dataDir) {
      dataDir.addEventListener('input', () => {
        state.settings.dataDir = dataDir.value;
        applySettings();
      });
    }

    const proxyInput = $('#proxyInput');
    if (proxyInput) {
      proxyInput.addEventListener('input', () => {
        state.settings.proxy = proxyInput.value;
        applySettings();
      });
    }

    const copyPreview = $('#copyPreview');
    if (copyPreview) copyPreview.addEventListener('click', () => copyText(buildLaunchArgs(), 'Команда запуска скопирована'));

    const checkBtn = $('#checkFilesBtn');
    if (checkBtn) checkBtn.addEventListener('click', checkFiles);

    const browseMessages = [
      ['#browseDirBtn', 'Выбор папки игры через проводник работает в настольной версии — путь можно вписать вручную'],
      ['#browseDataDirBtn', 'Выбор папки профилей через проводник работает в настольной версии — путь можно вписать вручную'],
      ['#openDirBtn', 'Открытие папки игры работает в настольной версии'],
      ['#openLogsDirBtn', 'Открытие папки логов работает в настольной версии']
    ];
    browseMessages.forEach(([selector, message]) => {
      const el = $(selector);
      if (el) el.addEventListener('click', () => showToast(message, 'info'));
    });
  }

  function bindAccounts() {
    const addBtn = $('#addAccountBtn');
    if (addBtn) addBtn.addEventListener('click', addAccount);
    const input = $('#accountNameInput');
    if (input) {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addAccount();
        }
      });
      input.addEventListener('input', clearAccountError);
    }
    const list = $('#accountsList');
    if (list) {
      list.addEventListener('click', (event) => {
        const removeBtn = event.target.closest('[data-account-remove]');
        if (removeBtn && !removeBtn.disabled) {
          removeAccount(removeBtn.dataset.accountRemove);
          return;
        }
        const pickBtn = event.target.closest('[data-account-select]');
        if (pickBtn) selectAccount(pickBtn.dataset.accountSelect);
      });
    }
  }

  function bindGlobalEvents() {
    window.addEventListener('resize', updateFit);
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', syncUI);
    }

    const playBtn = $('#playBtn');
    if (playBtn) playBtn.addEventListener('click', launchClient);
    const accountBtn = $('#accountBtn');
    if (accountBtn) accountBtn.addEventListener('click', openAccounts);

    $$('.meta-btn[data-open-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.openTab || 'launch';
        openSettings(tab);
        const meta = btn.dataset.meta;
        const focusTarget = meta === 'ram' ? $('#ramRange') : (meta === 'display' ? $('#resolutionPreset') : (meta === 'dir' ? $('#gameDirInput') : null));
        if (focusTarget) requestAnimationFrame(() => focusTarget.focus({ preventScroll: true }));
      });
    });

    const updateBtn = $('#updateBtn');
    if (updateBtn) updateBtn.addEventListener('click', startUpdate);
    const refreshBtn = $('#refreshServer');
    if (refreshBtn) refreshBtn.addEventListener('click', refreshServer);
    const copyHost = $('#copyHost');
    if (copyHost) copyHost.addEventListener('click', () => copyText(DEMO.server.host, 'Адрес сервера скопирован'));

    $$('.dock-btn[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => handleDockAction(btn.dataset.action));
    });
    $$('.win-btn[data-window-action]').forEach((btn) => {
      btn.addEventListener('click', () => handleWindowAction(btn.dataset.windowAction));
    });

    $$('[data-close-modal]').forEach((btn) => btn.addEventListener('click', () => closeModal()));
    $$('.overlay').forEach((overlay) => {
      overlay.addEventListener('mousedown', (event) => {
        if (event.target === overlay) closeModal();
      });
    });

    document.addEventListener('keydown', (event) => {
      if (!currentModal) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = $$(FOCUSABLE, currentModal).filter((el) => !el.hidden && el.offsetParent !== null && !el.closest('[hidden]'));
      if (!focusable.length) {
        event.preventDefault();
        const modal = currentModal.querySelector('.modal');
        if (modal) modal.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !currentModal.contains(active)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last || !currentModal.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    });
  }

  function bindEvents() {
    bindSettingsTabs();
    bindSettingsButtons();
    bindSettingsInputs();
    bindAccounts();
    bindGlobalEvents();
  }

  function setSetting(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) return false;
    const next = Object.assign({}, state.settings, { [key]: value });
    if (key === 'fullscreen') next.windowMode = value ? 'fullscreen' : 'windowed';
    if (key === 'windowMode') next.fullscreen = value === 'fullscreen';
    state.settings = sanitizeSettings(next);
    applySettings();
    return true;
  }

  function exposeApi() {
    window.ViaLauncher = {
      state: () => JSON.parse(JSON.stringify(state)),
      launch: launchClient,
      stop: stopClient,
      addAccount(name) {
        const input = $('#accountNameInput');
        if (input && typeof name === 'string') input.value = name;
        addAccount();
      },
      removeAccount,
      selectAccount,
      setBackground(name) {
        return setSetting('background', name);
      },
      setSetting,
      resetSettings() {
        state.settings = defaultSettings();
        applySettings();
      },
      openSettings,
      openAccounts,
      closeModal: () => closeModal(),
      buildLaunchArgs
    };
  }

  function initLauncher() {
    hydrateIcons();
    renderNews();
    updateFit();
    initBackground();
    bindEvents();
    syncUI();
    exposeApi();
  }

  initLauncher();
})();
