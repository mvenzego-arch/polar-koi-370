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

        hero_match = re.search(
            r'<div class="brand-mark brand-mark--hero" id="brandHero".*?</div>',
            self.html,
            re.S,
        )
        self.assertIsNotNone(hero_match)
        hero = hero_match.group(0)
        self.assertIn('role="img"', hero)
        self.assertIn('aria-label="ViA DLC"', hero)
        self.assertIn('class="brand-mark__sheen" id="brandSheen"', hero)
        chars = re.findall(r'<span class="brand-char" data-brand-char="([^"]+)">([^<]+)</span>', hero)
        self.assertEqual(chars, [("V", "V"), ("i", "i"), ("A", "A"), ("D", "D"), ("L", "L"), ("C", "C")])
        self.assertEqual(len(re.findall(r'class="brand-char"', hero)), 6)

    def test_hero_css_overrides_base_brand_mark(self) -> None:
        base_lc = self.css.index(".brand-mark__lc {")
        hero_mark = self.css.index(".brand-mark--hero {")
        self.assertLess(base_lc, hero_mark, "hero rules must follow the shared brand-mark rules")
        self.assertIn("font-size: clamp(64px, 11.4vw, 184px);", self.css)
        lc_char_rule = re.search(r"\.brand-mark--hero \.brand-mark__lc \.brand-char \{([^}]*)\}", self.css, re.S)
        self.assertIsNotNone(lc_char_rule)
        self.assertIn("-webkit-background-clip: text", lc_char_rule.group(1))
        self.assertIn("background: linear-gradient", lc_char_rule.group(1))
        self.assertIn(".brand-mark__sheen {", self.css)

    def test_brand_animation_controller(self) -> None:
        self.assertIn("const BRAND_CHAR_COUNT = brandChars.length;", self.script)
        for token in ("function brandGlow(", "function resetBrand(", "function finishBrandErase(", "function updateBrand(t, sc)"):
            self.assertIn(token, self.script)
        self.assertIn("updateBrand(t, sc);", self.script)
        self.assertIn("resetBrand();", self.script)
        self.assertIn("VIA.brand = {", self.script)
        self.assertNotIn("function updateLogo(", self.script)
        self.assertNotIn("function resetLogo(", self.script)

    def test_no_new_network_or_dynamic_code_apis(self) -> None:
        for token in ("fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "eval(", "new Function("):
            self.assertNotIn(token, self.script)
        self.assertEqual(self.script.count("document.cookie"), 0)
        urls = re.findall(r"https?://[^\s\"'<>]+", self.html)
        allowed_prefixes = ("https://fonts.googleapis.com", "https://fonts.gstatic.com", "http://www.w3.org/2000/svg")
        for url in urls:
            self.assertTrue(url.startswith(allowed_prefixes), f"unexpected external URL: {url}")

    def test_menu_rail_and_pointer_spotlight(self) -> None:
        self.assertIn('<span class="menu-rail" id="menuRail" aria-hidden="true"></span>', self.html)
        self.assertIn("const menuRail = $('menuRail');", self.script)
        self.assertIn("function showMenuRail(index)", self.script)
        self.assertIn("function resetMenuHover()", self.script)
        self.assertIn("const menuApi = {", self.script)
        self.assertIn("VIA.menu = menuApi;", self.script)
        for token in ("pointerenter", "pointermove", "pointerleave", "focus", "blur"):
            self.assertIn(token, self.script)
        self.assertIn(".menu-rail {", self.css)
        self.assertIn(".menu-rail.is-active { opacity: 1; }", self.css)
        self.assertIn(".menu-button::before {", self.css)
        self.assertIn("radial-gradient(160px circle at var(--mx) var(--my)", self.css)
        self.assertIn("--mx: 50%;", self.css)
        self.assertIn("--my: 50%;", self.css)
        self.assertIn("menuRail.style.transform = 'translate3d(0, ' + slot.offsetTop + 'px, 0)';", self.script)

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
