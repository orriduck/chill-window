"""
Chill Window 2.0 — Kurdamir (`kurdamir`) Tier 2 Regional Through-Station (`kurdamir.py`).

Driven directly by `docs/landscape/stations/arch/kurdamir.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling compact Kura–Aras steppe regional station
Kürdəmir Stansiyası with matte slate roof, cantilevered steel platform canopies, and ADY signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only kurdamir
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
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'kurdamir.arch.json')


def _add_kurdamir_terrace(_arch, bms):
    """Add clean concrete concourse walkway bridging Platform 1 (+8.6 m) to the headhouse (+22.0 m)."""
    add_quad_box(bms['plinth'], 8.6, 22.0, -0.65, 0.14, -26.0, 25.0)
    add_quad_box(bms['conc'], 18.8, 22.0, 0.14, 0.36, -22.0, 21.0)


def build_kurdamir(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_kurdamir_terrace)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'kurdamir.hero.glb')
    build_kurdamir(out)
