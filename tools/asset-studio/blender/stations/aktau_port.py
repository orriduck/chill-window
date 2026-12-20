"""
Chill Window 2.0 — Aktau Port / Mangistau (`aktau-port`) Tier 2 Regional Through-Station (`aktau_port.py`).

Driven directly by `docs/landscape/stations/arch/aktau-port.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Mangistau / Mangyshlak Caspian steppe
regional station with shell-limestone concrete headhouse, wave-arch canopies at PLATFORM_TOP_Y = 0.96 m,
and Kazakh KTZ signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only aktau-port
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
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'aktau-port.arch.json')


def _add_mangistau_terrace(_arch, bms):
    """Add concrete station walkway linking Platform 1 (+8.8 m) to the Mangistau headhouse (+18.9 m)."""
    add_quad_box(bms['plinth'], 8.8, 18.9, -0.65, 0.14, -28.5, 35.0)
    add_quad_box(bms['conc'], 15.8, 18.9, 0.14, 0.36, -24.0, 31.0)


def build_aktau_port(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_mangistau_terrace)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'aktau-port.hero.glb')
    build_aktau_port(out)
