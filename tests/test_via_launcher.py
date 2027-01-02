# -*- coding: utf-8 -*-
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "via-launcher" / "web"


class ViaLauncherTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.html = (WEB / "launcher.html").read_text(encoding="utf-8")
        cls.css = (WEB / "launcher.css").read_text(encoding="utf-8")
        cls.js = (WEB / "launcher.js").read_text(encoding="utf-8")
        cls.readme = (ROOT / "README.md").read_text(encoding="utf-8")

    def js_slice(self, start: str, end: str) -> str:
        at = self.js.index(start)
        return self.js[at : self.js.index(end, at)]

    def test_files_fonts_and_no_external_urls(self) -> None:
        for name in ("launcher.html", "launcher.css", "launcher.js"):
            path = WEB / name
            self.assertTrue(path.is_file(), name)
            self.assertGreater(path.stat().st_size, 1000, name)

        for font in (
            "Montserrat-Variable.ttf",
            "PlayfairDisplay-Italic.ttf",
            "OFL-Montserrat.txt",
            "OFL-PlayfairDisplay.txt",
        ):
            path = WEB / "fonts" / font
            self.assertTrue(path.is_file(), font)
            self.assertGreater(path.stat().st_size, 1000, font)

        self.assertIn('src: url("fonts/Montserrat-Variable.ttf") format("truetype");', self.css)
        self.assertIn('src: url("fonts/PlayfairDisplay-Italic.ttf") format("truetype");', self.css)
        self.assertIn('rel="stylesheet" href="launcher.css"', self.html)
        self.assertIn('<script src="launcher.js"></script>', self.html)

        for name, text in (("html", self.html), ("css", self.css), ("js", self.js)):
            self.assertIsNone(re.search(r"https?://", text), f"{name} must not contain external URLs")
            self.assertNotRegex(text, r"""(?:src|href)\s*=\s*["']//""")
        self.assertNotIn("@import", self.css)

    def test_shaders_reuse_via_backgrounds_and_reduced_motion(self) -> None:
        for marker in (
            "const BG_VERT = `#version 300 es",
            "const BG_FRAG = `#version 300 es",
            "uniform vec4 u_res;",
            "uniform float u_base;",
            "float causticLayer(vec2 uv, float t)",
            "vec3 bgCaustics(vec2 p, vec2 res, float time)",
            "vec3 bgSpace(vec2 p, vec2 res, float time)",
            "vec3 bgAurora(vec2 p, vec2 res, float time)",
            "getContext('webgl2'",
            "app.classList.add('no-webgl')",
            "function effectiveReducedMotion()",
            "'(prefers-reduced-motion: reduce)'",
        ):
            self.assertIn(marker, self.js)
        self.assertIn("body.reduce-motion .overlay", self.css)
        self.assertIn("@media (prefers-reduced-motion: reduce)", self.css)
        for preset in ("caustics", "space", "aurora"):
            self.assertIn(f'data-bg="{preset}"', self.html)
        self.assertIn("backgrounds: { caustics: 1, space: 2, aurora: 3 }", self.js)

    def test_html_ids_are_unique_and_core_regions_exist(self) -> None:
        ids = re.findall(r'\bid="([^"]+)"', self.html)
        self.assertEqual(len(ids), len(set(ids)), "duplicate ids in launcher.html")
        for element_id in (
            "app",
            "bg-canvas",
            "devBadge",
            "accountBtn",
            "accountName",
            "accountAvatar",
            "playBtn",
            "playLabel",
            "metaRam",
            "metaDisplay",
            "metaDir",
            "serverPlayers",
            "serverPing",
            "refreshServer",
            "updateBtn",
            "updateProgress",
            "updateFill",
            "newsList",
            "settingsOverlay",
            "accountsOverlay",
            "settingsBody",
            "settingsPanelTitle",
            "resetSettingsBtn",
            "ramRange",
            "ramValue",
            "ramMb",
            "ramAdvice",
            "resolutionPreset",
            "customResFields",
            "widthInput",
            "heightInput",
            "renderRange",
            "renderValue",
            "quickTargetRow",
            "quickTargetInput",
            "extraArgs",
            "launchPreview",
            "previewMeta",
            "copyPreview",
            "gameDirField",
            "gameDirInput",
            "browseDirBtn",
            "treeRoot",
            "dataDirInput",
            "browseDataDirBtn",
            "diskUsedTotal",
            "diskFreeTotal",
            "checkFilesBtn",
            "filesCheckStatus",
            "openDirBtn",
            "openLogsDirBtn",
            "proxyRow",
            "proxyInput",
            "accountsList",
            "accountsSummary",
            "accountPreviewAvatar",
            "accountPreviewName",
            "accountNameInput",
            "addAccountBtn",
            "accountError",
            "toasts",
        ):
            self.assertIn(element_id, ids, element_id)

    def test_launcher_controls_cover_reference_settings(self) -> None:
        for tab in ("launch", "files", "appearance", "integrations"):
            self.assertIn(f'id="tab-{tab}"', self.html)
            self.assertIn(f'id="panel-{tab}"', self.html)
            self.assertIn(f'aria-controls="panel-{tab}"', self.html)
            self.assertIn(f'aria-labelledby="tab-{tab}"', self.html)

        self.assertIn('id="ramRange" type="range" min="2" max="16" step="1" value="8"', self.html)
        for ram in ("4", "8", "12", "16"):
            self.assertIn(f'data-ram="{ram}"', self.html)
        for mode in ("fullscreen", "maximized", "windowed"):
            self.assertIn(f'data-window-mode="{mode}"', self.html)
        for behavior in ("open", "minimize", "hide", "close"):
            self.assertIn(f'data-after-launch="{behavior}"', self.html)
        for quick in ("menu", "server", "world"):
            self.assertIn(f'data-quick="{quick}"', self.html)
        for network in ("system", "direct", "custom"):
            self.assertIn(f'data-network="{network}"', self.html)
        for channel in ("stable", "beta"):
            self.assertIn(f'data-channel="{channel}"', self.html)

        self.assertIn('id="renderRange" type="range" min="2" max="32" step="1" value="12"', self.html)
        self.assertIn('id="resolutionPreset"', self.html)
        for preset in ("1280x720", "1600x900", "1920x1080", "2560x1440", "custom"):
            self.assertIn(f'<option value="{preset}">', self.html)
        self.assertIn("Директория профилей", self.html)
        self.assertIn("segmented-bar", self.html)
        self.assertIn("storage-legend", self.html)
        self.assertIn("account-preview", self.html)

        switch_keys = set(re.findall(r'data-setting="([^"]+)"', self.html))
        self.assertEqual(
            switch_keys,
            {
                "portableMode",
                "uiSound",
                "reduceMotion",
                "discreteGpu",
                "discordRpc",
                "recommendServer",
                "ecoMode",
                "crashReports",
                "trayOnClose",
                "launchAtStartup",
                "autoUpdate",
                "developerMode",
            },
        )
        self.assertEqual(self.html.count('role="switch"'), len(switch_keys))

    def test_defaults_sanitize_and_migrations(self) -> None:
        defaults = self.js_slice("const DEFAULT_SETTINGS = {", "const TAB_TITLES")
        for key in (
            "gameDir",
            "dataDir",
            "ramGb",
            "windowMode",
            "fullscreen",
            "renderDistance",
            "quickPlay",
            "extraArgs",
            "afterLaunch",
            "discreteGpu",
            "discordRpc",
            "recommendServer",
            "ecoMode",
            "crashReports",
            "developerMode",
            "trayOnClose",
            "launchAtStartup",
            "autoUpdate",
            "updateChannel",
            "networkMode",
            "proxy",
        ):
            self.assertRegex(defaults, rf"\b{key}:", key)

        self.assertIn("const WINDOW_MODES = ['fullscreen', 'maximized', 'windowed'];", self.js)
        self.assertIn("const AFTER_LAUNCH = ['open', 'minimize', 'hide', 'close'];", self.js)
        self.assertIn("const NETWORK_MODES = ['system', 'direct', 'custom'];", self.js)
        sanitize = self.js_slice("function sanitizeSettings(raw)", "function loadState()")
        self.assertIn("s.ramGb = clampInt(raw.ramGb, 2, 16, s.ramGb);", sanitize)
        self.assertIn("WINDOW_MODES.includes(raw.windowMode)", sanitize)
        self.assertIn("raw.fullscreen ? 'fullscreen' : 'windowed'", sanitize)
        self.assertIn("s.fullscreen = s.windowMode === 'fullscreen';", sanitize)
        self.assertIn("AFTER_LAUNCH.includes(raw.afterLaunch)", sanitize)
        self.assertIn("raw.minimizeOnLaunch ? 'minimize' : 'open'", sanitize)
        self.assertIn("NETWORK_MODES.includes(raw.networkMode)", sanitize)
        self.assertIn("if (typeof raw.dataDir === 'string') s.dataDir = raw.dataDir;", sanitize)
        self.assertIn("if (typeof raw.proxy === 'string') s.proxy = raw.proxy;", sanitize)

    def test_launch_args_use_only_real_horizon_flags(self) -> None:
        body = self.js_slice("function buildLaunchArgs()", "function balanceAdvice")
        for token in (
            "'horizon-client.exe'",
            "'--resources'",
            "'--width'",
            "'--height'",
            "'--name'",
            "'--render-distance'",
            "'--server'",
            "'--quickPlaySingleplayer'",
            "s.extraArgs.trim()",
            "args.push('--control')",
        ):
            self.assertIn(token, body)
        for invented in (
            "'--fullscreen'",
            "'--ram'",
            "'--memory'",
            "'--max-memory'",
            "'--xmx'",
            "'--gpu'",
            "'--discrete-gpu'",
            "'--proxy'",
            "'--window-mode'",
            "'--after-launch'",
        ):
            self.assertNotIn(invented, body)
        self.assertIn("applied by the desktop host", body)

    def test_state_persistence_debug_api_and_icons(self) -> None:
        self.assertIn("const STATE_KEY = 'via.launcher.state.v1';", self.js)
        self.assertIn("localStorage.getItem(STATE_KEY)", self.js)
        self.assertIn("localStorage.setItem(STATE_KEY", self.js)
        self.assertIn("accounts: ['Koi', 'Mira', 'Tundra'], activeAccount: 'Koi'", self.js)
        for method in (
            "state: () =>",
            "launch: launchClient",
            "stop: stopClient",
            "addAccount(name)",
            "removeAccount",
            "selectAccount",
            "setBackground(name)",
            "setSetting",
            "openSettings",
            "openAccounts",
            "closeModal:",
            "buildLaunchArgs",
        ):
            self.assertIn(method, self.js)
        self.assertIn("window.ViaLauncher = {", self.js)

        self.assertNotIn("/*__VIA_ICONS__*/", self.js)
        start = self.js.index("const ICONS = ") + len("const ICONS = ")
        icons = json.loads(self.js[start : self.js.index(";\n", start)])
        self.assertGreaterEqual(len(icons), 40)
        used = set(re.findall(r'data-icon="([^"]+)"', self.html))
        self.assertTrue(used.issubset(icons.keys()), used - set(icons.keys()))
        for name, svg in icons.items():
            self.assertTrue(svg.strip(), name)
            self.assertNotIn("xmlns", svg, name)
            self.assertNotIn("http", svg, name)
        self.assertIn("function hydrateIcons(root = document)", self.js)
        self.assertIn("hydrateIcons();", self.js)

    def test_settings_renderer_handles_new_controls(self) -> None:
        render = self.js_slice("function renderSettingsControls()", "function renderAccountsList()")
        for marker in (
            "$$('.choice-card[data-window-mode]')",
            "$$('.choice-card[data-after-launch]')",
            "$$('.seg-btn[data-network]')",
            "$('#ramMb')",
            "$('#ramAdvice')",
            "$('#proxyRow')",
            "$('#proxyInput')",
            "$('#dataDirInput')",
            "buildLaunchArgs()",
            "balanceAdvice(s.ramGb)",
        ):
            self.assertIn(marker, render)
        self.assertIn("devBadge.hidden = !s.developerMode;", self.js)
        self.assertIn("function bindSettingsButtons()", self.js)
        self.assertIn("function bindSettingsInputs()", self.js)
        self.assertIn("function bindAccounts()", self.js)
        self.assertIn("function bindGlobalEvents()", self.js)
        for action in ("tray", "minimize", "close", "accounts", "settings", "folder", "discord"):
            self.assertIn(action, self.js)

    def test_modals_are_accessible_with_focus_trap_and_escape(self) -> None:
        self.assertIn('id="settingsOverlay" inert aria-hidden="true"', self.html)
        self.assertIn('id="accountsOverlay" inert aria-hidden="true"', self.html)
        self.assertEqual(self.html.count('role="dialog"'), 2)
        self.assertEqual(self.html.count('aria-modal="true"'), 2)
        self.assertEqual(self.html.count("data-close-modal"), 3)
        self.assertIn('id="toasts" role="status" aria-live="polite"', self.html)
        self.assertIn("overlay.removeAttribute('inert');", self.js)
        self.assertIn("overlay.setAttribute('inert', '');", self.js)
        self.assertIn("setAppInert(true);", self.js)
        self.assertIn("setAppInert(false);", self.js)
        self.assertIn("if (event.key === 'Escape')", self.js)
        self.assertIn("if (event.key !== 'Tab') return;", self.js)
        self.assertIn("lastFocus.focus({ preventScroll: true })", self.js)
        self.assertIn("pointer-events: none;", self.css)
        self.assertIn("pointer-events: auto;", self.css)

    def test_readme_documents_launcher_demo_and_host_boundaries(self) -> None:
        self.assertIn("via-launcher/web/launcher.html", self.readme)
        self.assertIn("via-launcher/web/fonts/", self.readme)
        self.assertIn("Открывается как обычный файл в браузере", self.readme)
        self.assertIn("внешних запросов нет", self.readme)
        self.assertIn("Caustics", self.readme)
        self.assertIn("Deep Space", self.readme)
        self.assertIn("Aurora Waves", self.readme)
        self.assertIn("play.viadlc.ru", self.readme)
        self.assertIn("`--resources`", self.readme)
        self.assertIn("`--quickPlaySingleplayer`", self.readme)
        self.assertIn("`--control`", self.readme)
        self.assertIn("`via.launcher.state.v1`", self.readme)
        self.assertIn("`window.ViaLauncher`", self.readme)
        self.assertIn("Tauri 2", self.readme)
        self.assertIn("`options.txt`", self.readme)
        self.assertIn("дочернему процессу", self.readme)
        self.assertIn("Демо-режим", self.readme)


if __name__ == "__main__":
    unittest.main()
