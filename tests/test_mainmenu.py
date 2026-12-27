#!/usr/bin/env python3
"""Static and syntax checks for the standalone ViA DLC main menu."""

from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML_PATH = ROOT / "mainmenu.html"


class IdCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name == "id" and value:
                self.ids.append(value)


class MainMenuTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.html = HTML_PATH.read_text(encoding="utf-8")
        script_match = re.search(r"<script>(.*?)</script>", cls.html, re.S)
        assert script_match is not None, "mainmenu.html has no inline script"
        cls.script = script_match.group(1)
        style_match = re.search(r"<style>(.*?)</style>", cls.html, re.S)
        assert style_match is not None, "mainmenu.html has no inline stylesheet"
        cls.css = style_match.group(1)

    def test_document_is_utf8_html(self) -> None:
        self.assertTrue(self.html.startswith("<!DOCTYPE html>"))
        self.assertIn('<html lang="en">', self.html)
        self.assertIn("<title>ViA DLC</title>", self.html)
        self.assertNotIn("\ufffd", self.html)

    def test_ids_are_unique(self) -> None:
        parser = IdCollector()
        parser.feed(self.html)
        duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
        self.assertEqual(duplicates, [])

    def test_hero_brand_block_replaces_legacy_svg(self) -> None:
        self.assertNotIn('id="logo"', self.html)
        self.assertNotIn("class=\"ink-path\"", self.html)
        self.assertNotIn("sparkTrail", self.html)
        self.assertNotIn("inkGlow", self.html)
        self.assertNotIn("svg#logo", self.css)
        self.assertNotIn("brand-char", self.html)
        self.assertNotIn("brandSheen", self.html)

        hero_match = re.search(
            r'<div class="brand-mark brand-mark--hero" id="brandHero".*?</div>',
            self.html,
            re.S,
        )
        self.assertIsNotNone(hero_match)
        hero = hero_match.group(0)
        self.assertIn('role="img"', hero)
        self.assertIn('aria-label="ViA DLC"', hero)
        self.assertIn('<span class="brand-mark__via" aria-hidden="true">ViA</span>', hero)
        self.assertIn('<span class="brand-mark__d">D</span>', hero)
        self.assertIn('<span class="brand-mark__lc">LC</span>', hero)
        self.assertNotIn("<svg", hero)
        self.assertIn('<span class="brand-pen" id="brandPen" aria-hidden="true"></span>', self.html)

    def test_hero_css_uses_mask_sweep_and_fallback_stacks(self) -> None:
        base_lc = self.css.index(".brand-mark__lc {")
        hero_mark = self.css.index(".brand-mark--hero {")
        self.assertLess(base_lc, hero_mark, "hero rules must follow the shared brand-mark rules")
        self.assertIn("font-size: clamp(56px, 9.2vw, 128px);", self.css)
        self.assertIn("--brand-sweep: -15%;", self.css)
        self.assertIn("-webkit-mask-image: linear-gradient(105deg, #000 var(--brand-sweep), transparent calc(var(--brand-sweep) + 15%));", self.css)
        self.assertIn("mask-image: linear-gradient(105deg, #000 var(--brand-sweep), transparent calc(var(--brand-sweep) + 15%));", self.css)
        self.assertIn(".brand-mark--hero.is-mask-off {", self.css)
        lc_rule = re.search(r"\.brand-mark--hero \.brand-mark__lc \{([^}]*)\}", self.css, re.S)
        self.assertIsNotNone(lc_rule)
        self.assertIn("filter: drop-shadow(0 0 calc(var(--glow-blur) * 1.15) rgba(255, 255, 255, var(--glow-alpha)));", lc_rule.group(1))
        self.assertIn(".brand-pen {", self.css)
        pen_rule = re.search(r"\.brand-pen \{([^}]*)\}", self.css, re.S)
        self.assertIsNotNone(pen_rule)
        self.assertIn("radial-gradient(circle, #FFFFFF 0%", pen_rule.group(1))
        self.assertIn("will-change: transform, opacity;", pen_rule.group(1))
        self.assertIn(':root[data-fonts="fallback"] {', self.css)
        fallback = re.search(r':root\[data-fonts="fallback"\] \{([^}]*)\}', self.css, re.S)
        self.assertIsNotNone(fallback)
        self.assertIn("--font-display: Georgia, 'Times New Roman', serif;", fallback.group(1))
        self.assertIn("--font-script: 'Segoe Script', 'Brush Script MT', cursive;", fallback.group(1))
        self.assertIn("--font-ui: 'Segoe UI', system-ui, sans-serif;", fallback.group(1))

    def test_brand_animation_controller(self) -> None:
        self.assertIn("const BRAND_SWEEP_DEG = 105;", self.script)
        self.assertIn("const BRAND_SWEEP_FEATHER = 15;", self.script)
        self.assertIn("const brandState = { phase: 'hidden', progress: 0 };", self.script)
        for token in (
            "function brandSweepEdge(p)",
            "function hideBrandPen()",
            "function clearBrandMask()",
            "function updateBrandPen(p)",
            "function applyBrandSweep(p)",
            "function resetBrand()",
            "function showBrand()",
            "function finishBrandErase()",
            "function updateBrand(t, sc)",
        ):
            self.assertIn(token, self.script)
        self.assertIn("updateBrand(t, sc);", self.script)
        self.assertIn("resetBrand();", self.script)
        self.assertIn("brandHero.style.setProperty('--brand-sweep', brandSweepEdge(p).toFixed(3) + '%');", self.script)
        self.assertIn("logoLayer.style.filter = ep > 0.001 ? 'blur(' + (10 * ep).toFixed(2) + 'px)' : '';", self.script)
        self.assertIn("logoLayer.style.transform = 'translate(-50%, -50%) scale(' + (1 + 0.03 * ep).toFixed(4) + ')';", self.script)
        self.assertIn("VIA.brand = {", self.script)
        self.assertIn("getProgress() { return brandState.progress; }", self.script)
        for token in ("BRAND_CHAR_COUNT", "brandSheen", "brandChars", "brandGlow", "function updateLogo(", "function resetLogo("):
            self.assertNotIn(token, self.script)

    def test_font_fallback_is_sticky_for_the_session(self) -> None:
        self.assertIn("if (state.bootDone && fontsApi.fallback) return;", self.script)
        self.assertIn("if (fontsApi.fallback && fontsLink) {", self.script)
        self.assertIn("fontsLink.media = 'print';", self.script)
        self.assertIn("root.dataset.fonts = fontsApi.fallback ? 'fallback' : 'ready';", self.script)

    def test_no_new_network_or_dynamic_code_apis(self) -> None:
        for token in ("fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "eval(", "new Function("):
            self.assertNotIn(token, self.script)
        self.assertEqual(self.script.count("document.cookie"), 0)
        urls = re.findall(r"https?://[^\s\"'<>]+", self.html)
        allowed_prefixes = ("https://fonts.googleapis.com", "https://fonts.gstatic.com", "http://www.w3.org/2000/svg")
        for url in urls:
            self.assertTrue(url.startswith(allowed_prefixes), f"unexpected external URL: {url}")

    def test_liquid_glass_menu_cascade_and_magnetic_hover(self) -> None:
        self.assertIn('<span class="menu-backlight" id="menuBacklight" aria-hidden="true"></span>', self.html)
        self.assertNotIn("menu-rail", self.html)
        self.assertNotIn("menuRail", self.html)
        self.assertNotIn("menu-rail", self.css)
        self.assertNotIn("menuRail", self.script)
        self.assertNotIn("--mx", self.css)
        self.assertNotIn("--my", self.css)

        for token in (
            ".menu-backlight {",
            ".menu-backlight.is-live {",
            "opacity: 0.18;",
            ".menu-slot {",
            "transform: translateY(18px) scale(0.94);",
            ".menu-slot.is-ready {",
            ".menu-slot.is-ready .menu-button { pointer-events: auto; }",
            "--spot-x: 132.5px;",
            "--spot-y: 22px;",
            "--mag-x: 0px;",
            "--mag-y: 0px;",
            "--scale: 1;",
            "backdrop-filter: blur(24px) saturate(160%);",
            "border-radius: 14px;",
            "transform: translate3d(var(--mag-x, 0px), var(--mag-y, 0px), 0) scale(var(--scale, 1));",
            ".menu-button::before {",
            "radial-gradient(140px circle at var(--spot-x) var(--spot-y), rgba(255, 255, 255, 0.22), transparent 70%)",
            ".menu-button::after {",
            "mask-composite: exclude;",
            ".menu-button.is-hovered {",
            "--scale: 1.025;",
            ".menu-button.is-hovered::before,",
            '.menu-button[data-modal="quit"].is-hovered::before {',
            "rgba(255, 90, 95, 0.18)",
            ".menu-button:active {",
            "--scale: 0.96;",
            ".menu-button.is-physics-reset { transition: none !important; }",
            ".menu-button:focus-visible {",
            "outline: 2px solid #FFFFFF;",
            ".menu-button.is-hovered { --scale: 1; }",
            ".menu-button::before, .menu-button::after { display: none; }",
        ):
            self.assertIn(token, self.css)

        for token in (
            "const MENU_SLOT_COUNT = slots.length;",
            "const MENU_REVEAL_MARGIN = 0.02;",
            "const MENU_REDUCED_DUR = 0.18;",
            "const fineHoverQuery = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;",
            "function startMenuReveal(sc)",
            "function finishMenuReveal()",
            "function updateMenuReveal(dt)",
            "lastMenuSlot.addEventListener('transitionend'",
            "function measureMenuButton(index)",
            "function refreshMenuOnResize()",
            "function applyMagnet(index, clientX, clientY)",
            "const magX = clampMenu(dx * 0.12, -4, 4);",
            "const magY = clampMenu(dy * 0.10, -2, 2);",
            "function resetMenuPhysics()",
            "function beginMenuHover(index, event)",
            "function moveMenuHover(index, event)",
            "function endMenuHover(index)",
            "function updateMenuPhysics(dt)",
            "const k = 1 - Math.exp(-dt * 12);",
            "isRevealed() { return menuReveal.done && state.menuLive; }",
            "VIA.menu = menuApi;",
            "if (!menuReveal.started && t >= sc.menuStart) startMenuReveal(sc);",
            "resetMenuBacklight(true);",
            "hideMenuBacklight();",
            "updateMenuReveal(dt);",
            "updateMenuPhysics(dt);",
            "if (menuPhysics.active !== index) beginMenuHover(index, event);",
            "else moveMenuHover(index, event);",
        ):
            self.assertIn(token, self.script)
        self.assertIn("function resetMenuHover()", self.script)
        self.assertIn("if (VIA.menu && typeof VIA.menu.resetHover === 'function')", self.script)

    def test_account_dock_and_quick_switch_popover(self) -> None:
        self.assertIn('id="dockLayer"', self.html)
        self.assertIn('id="dockAnchor" data-via-dock', self.html)
        self.assertIn('id="profilePopover" data-via-popover role="dialog" aria-label="Quick account switch" data-i18n-aria="dock.popoverAria" hidden', self.html)
        self.assertIn('<button type="button" class="dock" id="dockTrigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="profilePopover">', self.html)
        self.assertIn('id="dockAvatar"', self.html)
        self.assertIn('id="dockName"', self.html)
        self.assertIn('id="dockMeta"', self.html)
        self.assertIn('id="dockCount"', self.html)
        self.assertIn('id="dockList"', self.html)
        self.assertIn('<button type="button" class="dock-manage" id="dockManage" data-i18n="dock.manage">Alt Manager</button>', self.html)

        self.assertIn(".dock-layer {", self.css)
        self.assertIn(".dock-layer.is-ready .dock { pointer-events: auto; }", self.css)
        self.assertIn(".popover {", self.css)
        self.assertIn(".popover.is-open {", self.css)
        self.assertIn(".popover[hidden] { display: none; }", self.css)
        self.assertIn(".dock-row {", self.css)
        self.assertIn(".dock-row.is-active {", self.css)
        self.assertIn(".dock-manage {", self.css)
        self.assertIn(".dock-layer { bottom: calc(54px + env(safe-area-inset-bottom)); }", self.css)

        for token in (
            "function focusElement(el)",
            "function popoverVisible()",
            "function renderDockListHtml()",
            "function renderDockPopover()",
            "function syncDock()",
            "function openDockPopover()",
            "function closeDockPopover(opts)",
            "function toggleDockPopover()",
            "const dockApi = {",
            "const popoverApi = {",
            "VIA.dock = dockApi;",
            "VIA.popover = popoverApi;",
            "dockTrigger.addEventListener('click', toggleDockPopover);",
            "dockManage.addEventListener('click', () => {",
            "openModal('altmanager', dockTrigger);",
            "closeDockPopover({ restoreFocus: true });",
            "closeDockPopover({ immediate: true });",
        ):
            self.assertIn(token, self.script)
        for token in ("{ el: dockLayer, delay: 0.15 }", "syncDock();", "data-dock-account", "setActiveAccount(row.dataset.dockAccount || '');"):
            self.assertIn(token, self.script)
        for key in ("dock.accounts", "dock.manage", "dock.triggerAria", "dock.currentAria", "dock.useAria", "dock.noAccount", "dock.popoverAria"):
            self.assertEqual(self.script.count("'" + key + "':"), 2, f"{key} must be translated in EN and RU")
        self.assertIn("if (!profilePopover || state.quit || !state.bootDone || modalState.name) return false;", self.script)
        self.assertIn("if (event.key === 'Escape' && popoverVisible()) {", self.script)
        self.assertIn("event.key === 'ArrowDown'", self.script)
        self.assertIn("if (dockAnchor.contains(event.target)) return;", self.script)
        self.assertNotIn("nodes[i].hasAttribute('data-via-dock')", self.script)

    def test_inline_script_parses(self) -> None:
        node = shutil.which("node")
        if node is None:
            self.skipTest("node is not installed; syntax check skipped")
        with tempfile.TemporaryDirectory() as tmp:
            script_path = Path(tmp) / "mainmenu-script.js"
            script_path.write_text(self.script, encoding="utf-8")
            result = subprocess.run([node, "--check", str(script_path)], capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr.strip())


if __name__ == "__main__":
    unittest.main()
