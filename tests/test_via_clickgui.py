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
        self.assertIn("function viaBgCommitRaw(bytes, width, height)", self.page)
        self.assertIn("ctx.putImageData(new ImageData(clamped, width, height), 0, 0)", self.page)
        self.assertIn("getContext('webgl2'", self.page)
        self.assertIn("function viaBgGlBytes(bytes, width, height)", self.page)

    def test_webview_host_prewarms_and_keeps_backdrop_without_black_flash(self) -> None:
        self.assertIn("message.type === 'stage'", self.page)
        self.assertIn("notifyHost({ type: 'staged' })", self.page)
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
        self.assertIn("const allowed = open || viaBgClosing || viaPrewarmRequested || viaBgShown;", self.page)
        self.assertIn("function viaStageWarmStart(ms)", self.page)
        self.assertIn("function viaBuildRevealAnims()", self.page)
        self.assertIn("function viaPlayRevealAnims()", self.page)
        self.assertIn("function viaPauseCssAnims()", self.page)
        self.assertIn("setTimeout(warmUiAudio, 50)", self.page)
        self.assertIn("function warmUiAudio()", self.page)
        self.assertIn("html, body { background: #04060a !important; }", self.page)
        self.assertNotIn("html.webview-host #via-bg { display: none !important; }", self.page)
        self.assertIn("backgroundReady", self.readme)
        self.assertIn("staged", self.readme)
        self.assertIn("WAAPI", self.readme)

    def test_clickgui_blurs_backdrop_smoothly_without_hud_overlay(self) -> None:
        self.assertIn("ctx.putImageData(new ImageData(clamped, width, height), 0, 0)", self.page)
        self.assertIn("getContext('2d', { alpha: false })", self.page)
        self.assertIn("texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)", self.page)
        self.assertIn("gl.drawArrays(gl.TRIANGLES, 0, 3)", self.page)
        self.assertIn("viaBgClosing", self.page)
        self.assertNotIn("viaBgCtx.filter", self.page)
        self.assertNotIn("viaBgAnimateBlur", self.page)
        self.assertNotIn("VIA_BG_BLUR_PX", self.page)
        self.assertNotIn("body.gui-open:not(.via-closing) #via-bg canvas", self.page)
        self.assertNotIn("hud", self.page.lower())
        self.assertNotIn("#via-hud-layer", self.readme)
        self.assertNotIn("отдельным прозрачным слоем", self.readme)
        self.assertNotIn("~8 Гц", self.readme)
        self.assertNotIn("Нативный HUD поверх игры сохранён", self.readme)
        self.assertIn("Пользовательский HUD вырезан", self.readme)
        self.assertIn("штатный HUD игры", self.readme)
        self.assertIn("GPU через wgpu", self.readme)
        self.assertIn("без CSS-фильтра", self.readme)
        self.assertIn("0 → 8px за 320 мс", self.readme)
        self.assertIn("8 → 0px за 160 мс", self.readme)
        self.assertIn("60–240 Гц", self.readme)
        self.assertIn("не упирается в 30 Гц", self.readme)
        self.assertIn("WebGL2-текстура", self.readme)
        self.assertIn("в полном разрешении окна", self.readme)

    def test_webview_host_keeps_controller_warm_and_waits_for_fresh_frame(self) -> None:
        self.assertIn("if (fresh && viaBgShown)", self.page)
        self.assertIn(
            "requestAnimationFrame(() => notifyHost({ type: 'freshPainted' }))",
            self.page,
        )
        self.assertNotIn("function viaPreprimeUi", self.page)
        self.assertNotIn("type: 'prime'", self.page)
        self.assertIn("fill: 'backwards'", self.page)
        self.assertIn("document.body.classList.add('via-idle')", self.page)
        self.assertNotIn("const pending = ++viaOpenPending", self.page)
        self.assertNotIn("renderer only resumes when shown", self.page)

    def test_vertical_gui_reveals_the_panel_not_stacked_category_columns(self) -> None:
        self.assertIn("if (root.dataset.style === 'vertical') {", self.page)
        self.assertIn("const panel = root.querySelector('.columns');", self.page)
        self.assertIn("duration: 200,\n            easing: 'ease',", self.page)
        self.assertIn("viaBuildRevealAnims();\n    for (const anim of viaRevealAnims) {", self.page)
        self.assertIn("try { anim.cancel(); } catch (error) {}", self.page)

    def test_liquid_jelly_warp_keeps_color_grading_without_blur(self) -> None:
        self.assertIn(
            ".clickgui.jelly-warping[data-appearance=\"liquid\"] .backdrop {\n"
            "    -webkit-backdrop-filter: saturate(1.4) brightness(1.16) contrast(1.04) !important;\n"
            "    backdrop-filter: saturate(1.4) brightness(1.16) contrast(1.04) !important;\n"
            "  }",
            self.page,
        )
        self.assertIn(
            ".clickgui.jelly-warping[data-appearance=\"liquid\"]:not([data-style=\"vertical\"]) .column,\n"
            "  .clickgui.jelly-warping[data-style=\"vertical\"][data-appearance=\"liquid\"] .columns {\n"
            "    -webkit-backdrop-filter: saturate(1.15) brightness(1.12) contrast(1.04) !important;\n"
            "    backdrop-filter: saturate(1.15) brightness(1.12) contrast(1.04) !important;\n"
            "  }",
            self.page,
        )
        self.assertIn(
            ".clickgui.jelly-warping[data-appearance=\"liquid\"][data-style] .module-row {\n"
            "    -webkit-backdrop-filter: saturate(1.6) !important;\n"
            "    backdrop-filter: saturate(1.6) !important;\n"
            "  }",
            self.page,
        )
        self.assertIn(
            ".clickgui.jelly-warping[data-bg=\"custom\"][data-fg=\"dark\"] .module-row {\n"
            "    -webkit-backdrop-filter: saturate(0.85) !important;\n"
            "    backdrop-filter: saturate(0.85) !important;\n"
            "  }",
            self.page,
        )
        self.assertIn(
            ".clickgui.jelly-warping[data-appearance=\"liquid\"] .search-input {\n"
            "    -webkit-backdrop-filter: saturate(1.1) !important;\n"
            "    backdrop-filter: saturate(1.1) !important;\n"
            "  }",
            self.page,
        )

    def test_shared_buffer_live_backdrop_beats_png_transport(self) -> None:
        self.assertIn("sharedbufferreceived", self.page)
        self.assertIn("viaInstallSharedBackdrop", self.page)
        self.assertIn("function viaBgCommitRaw(bytes, width, height)", self.page)
        self.assertIn("new Uint8Array(buffer, 0, needed)", self.page)
        self.assertIn("viaBgCommitRaw(new Uint8Array(buffer, 0, needed), width, height)", self.page)
        self.assertIn("host.releaseBuffer(buffer)", self.page)
        self.assertIn("type: 'bgRelease'", self.page)
        self.assertIn("viaBgCommitRaw(bytes, width, height)", self.page)
        self.assertIn("общую память WebView2", self.readme)
        self.assertIn("RGBA", self.readme)
        self.assertNotIn("~8 Гц", self.readme)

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

    def test_legacy_electron_host_drops_hud_control_link(self) -> None:
        main = (ROOT / "via-clickgui" / "app" / "main.js").read_text(
            encoding="utf-8"
        )
        self.assertNotIn("hud", main.lower())
        self.assertNotIn("gameState", main)
        self.assertNotIn("horizon-control.json", main)

    def test_runtime_state_files_are_ignored(self) -> None:
        ignore = (ROOT / ".gitignore").read_text(encoding="utf-8", errors="replace")
        for name in ("horizon/via-menu.txt", "horizon/via-alts.txt", "horizon/horizon-player.txt", "via-clickgui.json"):
            self.assertIn(name, ignore)


if __name__ == "__main__":
    unittest.main()
