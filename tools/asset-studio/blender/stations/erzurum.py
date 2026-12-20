"""
Chill Window 2.0 — Erzurum (`erzurum`) Tier 2 Regional Through-Station (`erzurum.py`).

Driven directly by `docs/landscape/stations/arch/erzurum.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling historic 1939 volcanic basalt & cut-stone
Erzurum Garı headhouse (1,859 m), a town-facing -X winter entrance portico & forecourt apron,
winter-ready arched platform canopies, underpass lift kiosks, and Turkish TCDD signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only erzurum
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import add_quad_box  # noqa: E402
from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'erzurum.arch.json')


def _add_erzurum_portico(arch, bms):
    """Add -X İstasyon Meydanı winter basalt entrance portico & stone plaza apron."""
    bm_conc = bms['conc']
    bm_plinth = bms['plinth']
    bm_steel = bms['steel']
    bm_glass = bms['glass']
    bm_lamp = bms['lamp']

    plinth_y0 = float(arch.get('headhouse', {}).get('plinthDepthM', -1.6))
    fx0, fx1 = -46.2, -38.8
    fz0, fz1 = -13.5, 9.5
    fy = 6.2
    # Crisp dark-iron perimeter box girder & translucent winter skylight glass
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz0, fz0 + 0.42)
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz1 - 0.42, fz1)
    add_quad_box(bm_steel, fx0, fx0 + 0.48, fy - 0.18, fy + 0.24, fz0, fz1)
    add_quad_box(bm_glass, fx0 + 0.28, fx1 - 0.22, fy + 0.06, fy + 0.12, fz0 + 0.28, fz1 - 0.28)
    col_x = fx0 + 1.4
    for fz in (-10.5, -2.0, 6.5):
        add_quad_box(bm_plinth, col_x - 0.28, col_x + 0.28, plinth_y0, 0.55, fz - 0.28, fz + 0.28)
        add_quad_box(bm_steel, col_x - 0.16, col_x + 0.16, 0.50, fy - 0.12, fz - 0.16, fz + 0.16)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.24, fy + 0.08, fz - 0.15, fz + 0.15)
        add_quad_box(bm_lamp, fx0 + 1.2, fx1 - 1.2, fy - 0.30, fy - 0.22, fz - 0.12, fz + 0.12)

    # İstasyon Meydanı basalt forecourt apron & entry terrace step meeting the -X portal
    add_quad_box(bm_plinth, -52.0, -38.6, -1.20, -0.26, -38.0, 33.0)
    add_quad_box(bm_conc, -41.8, -38.6, -0.26, 0.16, -34.0, 29.0)


def build_erzurum(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_erzurum_portico)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'erzurum.hero.glb')
    build_erzurum(out)
