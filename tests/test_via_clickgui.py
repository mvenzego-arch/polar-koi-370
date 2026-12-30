# -*- coding: utf-8 -*-
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class ViaClickGuiEmbedTest(unittest.TestCase):
    def setUp(self) -> None:
        self.page = (ROOT / "via-clickgui" / "web" / "clickgui.html").read_text(
            encoding="utf-8"
        )
        self.readme = (ROOT / "README.md").read_text(encoding="utf-8")

    def test_html_detects_webview2_host(self) -> None:
        self.assertIn("window.chrome && window.chrome.webview", self.page)
        self.assertIn("webview-host", self.page)
        self.assertIn("html.webview-host .scene", self.page)

    def test_embedded_host_is_transparent_over_the_game(self) -> None:
        self.assertNotIn("html.webview-host, html.webview-host body { background: #08090a", self.page)
        self.assertIn("html.webview-host .scene { display: none !important; }", self.page)
        self.assertIn("html.webview-host #via-bg { display: none !important; }", self.page)

    def test_html_forwards_module_state_to_native_host(self) -> None:
        self.assertIn("notifyHost({ type: 'state', payload: viaCollectState() })", self.page)
        save_at = self.page.index("function viaSaveState()")
        self.assertIn(
            "notifyHost({ type: 'state', payload: viaCollectState() })",
            self.page[save_at : save_at + 900],
        )

    def test_start_scripts_use_embedded_clickgui(self) -> None:
        horizon = (ROOT / "start_horizon.bat").read_text(encoding="utf-8", errors="replace")
        clickgui = (ROOT / "start_clickgui.bat").read_text(encoding="utf-8", errors="replace")
        self.assertNotIn("call \"%HERE%start_clickgui.bat\"", horizon)
        self.assertIn("horizon-client.exe", horizon)
        self.assertIn("start_horizon.bat", clickgui)
        self.assertNotIn("electron.exe", clickgui.lower())

    def test_readme_documents_embedded_clickgui_and_menu(self) -> None:
        self.assertIn("WebView2", self.readme)
        self.assertIn("via-clickgui/web/clickgui.html", self.readme)
        self.assertIn("Alt Manager", self.readme)
        self.assertIn("вордмарк скрывается", self.readme)
        self.assertIn("остаётся прозрачной", self.readme)
        self.assertIn("start_horizon.bat", self.readme)

    def test_runtime_state_files_are_ignored(self) -> None:
        ignore = (ROOT / ".gitignore").read_text(encoding="utf-8", errors="replace")
        for name in ("horizon/via-menu.txt", "horizon/via-alts.txt", "horizon/horizon-player.txt", "via-clickgui.json"):
            self.assertIn(name, ignore)


if __name__ == "__main__":
    unittest.main()
