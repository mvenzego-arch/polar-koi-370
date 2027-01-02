# -*- coding: utf-8 -*-
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class ViaHudPrototypeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.page = (ROOT / "via-clickgui" / "web" / "hud.html").read_text(
            encoding="utf-8"
        )
        self.readme = (ROOT / "README.md").read_text(encoding="utf-8")

    def test_page_is_self_contained(self) -> None:
        self.assertIn('<meta charset="utf-8">', self.page)
        self.assertIn('url("fonts/Montserrat-Variable.ttf")', self.page)
        self.assertNotIn("http://", self.page)
        self.assertNotIn("https://", self.page)

    def test_required_hud_elements_present(self) -> None:
        for el_id in (
            "watermark",
            "keybinds",
            "cooldowns",
            "targethud",
            "notification",
            "totem",
            "potions",
            "armor",
            "serverhelper",
        ):
            self.assertIn(f'data-el="{el_id}"', self.page)
        self.assertIn('id="nametags"', self.page)

    def test_integration_hooks_present(self) -> None:
        self.assertIn("window.ViaHud = {", self.page)
        self.assertIn("sim.watermark", self.page)
        self.assertIn("sim.helper", self.page)
        self.assertIn("applyDefaultDock", self.page)

    def test_free_color_picker_and_centered_notification(self) -> None:
        self.assertIn("function hsvToRgb", self.page)
        self.assertIn("function stepNotifications", self.page)
        for slider in ("hueSlider", "satSlider", "valSlider", "alphaSlider"):
            self.assertIn(f'id="{slider}"', self.page)
        self.assertIn("draggable: false, fixed: true", self.page)

    def test_potion_rows_and_armor_slot_order(self) -> None:
        self.assertIn("background: var(--hud-row);", self.page)
        self.assertIn("const SLOT_ORDER = { helmet: 0, chestplate: 1, leggings: 2, boots: 3 };", self.page)
        self.assertIn("function sortArmor(list)", self.page)
        self.assertIn("const armor = sortArmor(p.armor);", self.page)
        self.assertIn("const list = sortArmor(sim.armor);", self.page)

    def test_readme_documents_hud_prototype(self) -> None:
        self.assertIn("via-clickgui/web/hud.html", self.readme)
        self.assertIn("window.ViaHud", self.readme)


if __name__ == "__main__":
    unittest.main()
