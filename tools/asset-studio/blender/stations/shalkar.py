"""
Chill Window 2.0 — Shalkar (`shalkar`) Tier 2 Kazakh Steppe Regional Station (`shalkar.py`).

Driven directly by `docs/landscape/stations/arch/shalkar.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling the 1905 Trans-Aral steppe regional station
(Шалқар ЖД Вокзал) with warm ochre-sandstone pavilion headhouse, -X station square portico and
plaza apron, cantilevered steel-and-glass canopies extending to -284 m for reversed-consist window
framing, and KTZ Kazakh signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only shalkar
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
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'shalkar.arch.json')


def _add_shalkar_portico(arch, bms):
    """Add -X Shalkar station square entrance portico and granite forecourt apron."""
    bm_conc = bms['conc']
    bm_plinth = bms['plinth']
    bm_steel = bms['steel']
    bm_glass = bms['glass']
    bm_lamp = bms['lamp']

    plinth_y0 = float(arch.get('headhouse', {}).get('plinthDepthM', -1.6))
    fx0, fx1 = -44.5, -36.5
    fz0, fz1 = -12.0, 18.0
    fy = 5.8
    add_quad_box(bm_steel, fx0, fx1, fy - 0.16, fy + 0.22, fz0, fz0 + 0.38)
    add_quad_box(bm_steel, fx0, fx1, fy - 0.16, fy + 0.22, fz1 - 0.38, fz1)
    add_quad_box(bm_steel, fx0, fx0 + 0.44, fy - 0.16, fy + 0.22, fz0, fz1)
    add_quad_box(bm_glass, fx0 + 0.25, fx1 - 0.20, fy + 0.06, fy + 0.12, fz0 + 0.25, fz1 - 0.25)
    col_x = fx0 + 1.4
    for fz in (-8.0, 3.0, 14.0):
        add_quad_box(bm_plinth, col_x - 0.26, col_x + 0.26, plinth_y0, 0.50, fz - 0.26, fz + 0.26)
        add_quad_box(bm_steel, col_x - 0.15, col_x + 0.15, 0.45, fy - 0.12, fz - 0.15, fz + 0.15)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.22, fy + 0.08, fz - 0.14, fz + 0.14)
        add_quad_box(bm_lamp, fx0 + 1.2, fx1 - 1.2, fy - 0.28, fy - 0.20, fz - 0.12, fz + 0.12)

    add_quad_box(bm_plinth, -50.5, -36.5, -1.20, -0.26, -33.5, 40.0)
    add_quad_box(bm_conc, -39.5, -36.5, -0.26, 0.16, -30.0, 37.0)


def build_shalkar(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_shalkar_portico)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'shalkar.hero.glb')
    build_shalkar(out)
