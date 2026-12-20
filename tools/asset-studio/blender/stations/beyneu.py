"""
Chill Window 2.0 — Beyneu (`beyneu`) Tier 2 Kazakh Steppe Through-Reverse Junction (`beyneu.py`).

Driven directly by `docs/landscape/stations/arch/beyneu.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Beyneu Ustyurt steppe junction station
with pale sandstone-concrete headhouse, wave-arch canopies at PLATFORM_TOP_Y = 0.96 m, open SE
through-reverse throat (ZERO buffer stop wall!), and KTZ Kazakh signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only beyneu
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
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'beyneu.arch.json')


def _add_beyneu_terrace(_arch, bms):
    """Add steppe station concourse terrace linking the headhouse platform (+18.2 m) to the headhouse (+30.2 m)."""
    add_quad_box(bms['plinth'], 18.2, 30.2, -0.65, 0.14, -56.5, 8.0)
    add_quad_box(bms['conc'], 26.8, 30.2, 0.14, 0.42, -52.0, 4.0)


def build_beyneu(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_beyneu_terrace)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'beyneu.hero.glb')
    build_beyneu(out)
