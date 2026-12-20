"""
Chill Window 2.0 — Ganja (`ganja`) Tier 2 Regional Through-Station (`ganja.py`).

Driven directly by `docs/landscape/stations/arch/ganja.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Gəncə Dəmiryol Vağzalı in matte cream
Aghlay limestone with a -X Vağzal Meydanı portico and granite plaza, arched platform canopies,
underpass lift kiosks, and Azerbaijani ADY signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only ganja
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
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'ganja.arch.json')


def _add_ganja_portico(arch, bms):
    """Add -X Vağzal Meydanı entrance portico and granite plaza apron (strictly clear of kit.a[2] at a <= -41.3)."""
    bm_conc = bms['conc']
    bm_plinth = bms['plinth']
    bm_steel = bms['steel']
    bm_glass = bms['glass']
    bm_lamp = bms['lamp']

    plinth_y0 = float(arch.get('headhouse', {}).get('plinthDepthM', -1.6))
    fx0, fx1 = -71.0, -62.5
    fz0, fz1 = -10.0, 20.0
    fy = 6.4
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz0, fz0 + 0.42)
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz1 - 0.42, fz1)
    add_quad_box(bm_steel, fx0, fx0 + 0.48, fy - 0.18, fy + 0.24, fz0, fz1)
    add_quad_box(bm_glass, fx0 + 0.28, fx1 - 0.22, fy + 0.06, fy + 0.12, fz0 + 0.28, fz1 - 0.28)
    col_x = fx0 + 1.4
    for fz in (-6.5, 5.0, 16.5):
        add_quad_box(bm_plinth, col_x - 0.28, col_x + 0.28, plinth_y0, 0.55, fz - 0.28, fz + 0.28)
        add_quad_box(bm_steel, col_x - 0.16, col_x + 0.16, 0.50, fy - 0.12, fz - 0.16, fz + 0.16)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.24, fy + 0.08, fz - 0.15, fz + 0.15)
        add_quad_box(bm_lamp, fx0 + 1.2, fx1 - 1.2, fy - 0.30, fy - 0.22, fz - 0.12, fz + 0.12)

    add_quad_box(bm_plinth, -76.0, -62.2, -1.20, -0.26, -39.0, 49.0)
    add_quad_box(bm_conc, -65.5, -62.2, -0.26, 0.16, -36.0, 46.0)


def build_ganja(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_ganja_portico)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'ganja.hero.glb')
    build_ganja(out)
