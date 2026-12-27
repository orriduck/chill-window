# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""Generate the Québec approach materials. Reuse the Beauce masonry and metal recipes."""
import importlib.util
import tempfile
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("beauce", Path(__file__).with_name("build-saint-georges-leg-textures.py"))
beauce = importlib.util.module_from_spec(spec)
spec.loader.exec_module(beauce)
beauce.OUT_DIR = beauce.ROOT / "src/generated/lines/saint-georges-qc-quebec-city/landmarks"

# Tint and relief of each exposed surface. Washed copper on steep roofs, iron
# bleed on the steelwork, salt streaks on the stonework at the river edge.
SURFACES = {
    "cap_diamant": (beauce.gen_border_granite_outcrop, (0.83, 0.86, 0.93), 0.16),
    "sillery_sandstone": (beauce.gen_quebec_greystone_ashlar, (1.21, 1.10, 0.93), 0.08),
    "palais_ochre": (beauce.gen_quebec_red_kiln_brick, (1.05, 1.38, 1.10), 0.05),
    "pont_graphite": (beauce.gen_chaudiere_riveted_steel, (0.86, 0.89, 0.92), 0.10),
    "vert_de_gris": (beauce.gen_standing_seam_tin_roof, (0.93, 1.38, 1.32), 0.04),
    "levis_pier": (beauce.gen_customs_concrete_panel, (0.92, 0.93, 0.95), 0.12),
    "beauce_whitewash": (beauce.gen_beauce_cedar_clapboard, (1.17, 1.29, 1.40), 0.09),
    "quay_timber": (beauce.gen_snow_dusted_spruce_logs, (0.76, 0.79, 0.73), 0.15),
}


def bake():
    beauce.OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        for i, (name, (recipe, tint, relief)) in enumerate(SURFACES.items()):
            rgb, normal, rough = recipe(beauce.SIZE)
            stain = beauce.tileable_fbm(beauce.SIZE, 6110 + i) - 0.5
            # Vertical rain runnels. Wrap on both axes to keep the normal seamless.
            streak = np.mean([np.roll(stain, k, axis=0) for k in range(-48, 49, 8)], axis=0)
            gain = 1 + 0.36 * streak
            rgb = np.clip(rgb * np.float32(tint) * gain[:, :, None], 0, 255).astype(np.uint8)
            # Suppress single-texel specular noise at grazing window angles.
            # A separable tent filter wraps over the seam of each tile.
            rough = rough.astype(np.float32) - 32 * streak
            for axis in (0, 1):
                rough = (np.roll(rough, 1, axis) + 2 * rough + np.roll(rough, -1, axis)) / 4
            # Six bits are enough for the matte stone and masonry finishes.
            if name in {"cap_diamant", "sillery_sandstone", "palais_ochre"}:
                rough = 4 * np.rint(rough / 4)
            rough = np.clip(rough, 0, 255).astype(np.uint8)
            micro = beauce.height_to_normal(stain, strength=relief * 10)
            n = normal.astype(np.float32) - 127.5
            n[:, :, :2] += micro[:, :, :2].astype(np.float32) - 127.5
            n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1)
            normal = np.rint(127.5 * (1 + n)).astype(np.uint8)
            beauce.save_and_encode(name, rgb, normal, rough, Path(work))


if __name__ == "__main__":
    bake()
