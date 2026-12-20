"""
Chill Window 2.0 — Belgrade Centar (`belgrade-centar`) Tier 2 Prokop Deck Station (`belgrade_centar.py`).

Driven directly by `docs/landscape/stations/arch/belgrade-centar.arch.json` via the reusable
parametric Tier 2 regional foundry (`station_tier2.py`), modeling the modern concrete-and-steel
Prokop elevated deck bridge (soffit 7.40 m clearing tracks), 2023 steel-and-glass terminal hall,
sculpted cantilever-glass platform canopy bays, underpass kiosks, and Srbija Voz signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only belgrade-centar
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'belgrade-centar.arch.json')


def build_belgrade_centar(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'belgrade-centar.hero.glb')
    build_belgrade_centar(out)
