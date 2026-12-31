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

    def test_embedded_host_is_opaque_without_global_background_canvas(self) -> None:
        self.assertIn("html, body { background: #04060a !important; }", self.page)
        self.assertIn("html.webview-host .scene { display: none !important; }", self.page)
        self.assertNotIn("html.webview-host #via-bg { display: none !important; }", self.page)
        self.assertNotIn('id="via-menu-bg"', self.page)
        self.assertIn("window.__viaSetBackground", self.page)
        self.assertIn("viaBgQueue.push(img)", self.page)

    def test_webview_host_prewarms_and_keeps_backdrop_without_black_flash(self) -> None:
        self.assertIn("message.type === 'prime'", self.page)
        self.assertIn("notifyHost({ type: 'painted' })", self.page)
        self.assertIn("notifyHost({ type: 'backgroundReady' })", self.page)
        self.assertIn("function viaBgPrewarm(payload)", self.page)
        self.assertIn("body:not(.gui-open):not(.via-prewarmed) #via-bg", self.page)
        self.assertIn(
            "body:not(.gui-open):not(.via-prewarmed) #via-bg { visibility: hidden !important; }",
            self.page,
        )
        self.assertIn("viaBgShowImmediate();", self.page)
        self.assertIn("document.body.classList.add('via-prewarmed')", self.page)
        self.assertIn("document.body.classList.remove('via-closing', 'via-prewarmed')", self.page)
        self.assertIn("message.type === 'prewarm'", self.page)
        self.assertIn("viaPrewarmRequested", self.page)
        self.assertIn("if (!viaPrewarmRequested) return;", self.page)
        self.assertIn("html, body { background: #04060a !important; }", self.page)
        self.assertNotIn("html.webview-host #via-bg { display: none !important; }", self.page)
        self.assertIn("backgroundReady", self.readme)
        self.assertIn("painted", self.readme)

    def test_clickgui_blurs_backdrop_smoothly_and_keeps_hud_crisp_below_windows(self) -> None:
        self.assertIn("const VIA_BG_BLUR_PX = 8;", self.page)
        self.assertIn("function viaBgAnimateBlur(target, duration)", self.page)
        self.assertIn("viaBgAnimateBlur(VIA_BG_BLUR_PX, 320);", self.page)
        self.assertIn("viaBgAnimateBlur(0, 160);", self.page)
        self.assertIn("viaBgCtx.filter = 'blur('", self.page)
        self.assertNotIn("body.gui-open:not(.via-closing) #via-bg canvas", self.page)
        self.assertIn("viaHudLayerBox.id = 'via-hud-layer'", self.page)
        self.assertIn("z-index: 6;", self.page)
        self.assertIn("window.__viaSetHudLayer", self.page)
        self.assertIn("message.type === 'hudLayer'", self.page)
        self.assertIn("body.gui-open #via-hud-layer", self.page)
        self.assertIn("body.via-prewarmed #via-hud-layer", self.page)
        self.assertIn("#via-hud-layer", self.readme)
        self.assertIn("без HUD", self.readme)
        self.assertIn("плавно уходит в размытие", self.readme)

    def test_shared_buffer_live_backdrop_beats_png_transport(self) -> None:
        self.assertIn("sharedbufferreceived", self.page)
        self.assertIn("viaInstallSharedBackdrop", self.page)
        self.assertIn("function viaBgCommitRaw(pixels, width, height)", self.page)
        self.assertIn("new ImageData(bytes.subarray(0, needed), width, height)", self.page)
        self.assertIn("host.releaseBuffer(buffer)", self.page)
        self.assertIn("type: 'bgRelease'", self.page)
        self.assertIn("viaBgRawDirty", self.page)
        self.assertIn("viaEnsureBackground();\n    viaBgRawDirty = true;", self.page)
        self.assertIn("общую память WebView2", self.readme)
        self.assertIn("RGBA", self.readme)
        self.assertIn("~60 раз в секунду", self.readme)
        self.assertIn("~60 Гц", self.readme)
        self.assertIn("~8 Гц", self.readme)

    def test_clickgui_column_backgrounds_include_main_menu_shaders(self) -> None:
        for preset in (
            "{ id: 'caustics', label: 'Caustics' }",
            "{ id: 'deepspace', label: 'Deep Space' }",
            "{ id: 'aurorawaves', label: 'Aurora Waves' }",
        ):
            self.assertIn(preset, self.page)
        self.assertIn("const BACKGROUND_SHADERS = { caustics: 1, deepspace: 2, aurorawaves: 3 };", self.page)
        self.assertIn("function drawColumnShader(t)", self.page)
        self.assertIn(".bg-layers .bg-shader", self.page)
        self.assertIn("menuBgCompileProgram", self.page)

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
        self.assertIn("--width 1920", clickgui)
        self.assertIn("--height 1080", clickgui)
        self.assertNotIn("electron.exe", clickgui.lower())

    def test_readme_documents_embedded_clickgui_and_menu(self) -> None:
        self.assertIn("WebView2", self.readme)
        self.assertIn("via-clickgui/web/clickgui.html", self.readme)
        self.assertIn("Alt Manager", self.readme)
        self.assertIn("вордмарк скрывается", self.readme)
        self.assertIn("непрозрачный фон", self.readme)
        self.assertIn("Aurora Waves", self.readme)
        self.assertIn("start_horizon.bat", self.readme)

    def test_readme_documents_settings_page_without_quick_card(self) -> None:
        self.assertNotIn("Быстрые настройки", self.readme)
        self.assertNotIn("карточка быстрых настроек", self.readme)
        self.assertIn("Все настройки...", self.readme)
        self.assertIn("options.txt", self.readme)
        self.assertIn("Настройки", self.readme)

    def test_runtime_state_files_are_ignored(self) -> None:
        ignore = (ROOT / ".gitignore").read_text(encoding="utf-8", errors="replace")
        for name in ("horizon/via-menu.txt", "horizon/via-alts.txt", "horizon/horizon-player.txt", "via-clickgui.json"):
            self.assertIn(name, ignore)


if __name__ == "__main__":
    unittest.main()
