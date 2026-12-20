"""
Chill Window 2.0 — Plovdiv (`plovdiv`) Tier 2 Regional Through-Station (`plovdiv.py`).

Driven directly by `docs/landscape/stations/arch/plovdiv.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Prof. Mariano Pernigoni's 1908 historic
creamy-limestone tripartite pavilion headhouse, 4 OSM-aligned through platforms with restored
Viennese cast-iron arched canopies, underpass lift kiosks, and bilingual BDŽ signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only plovdiv
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'plovdiv.arch.json')


def build_plovdiv(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'plovdiv.hero.glb')
    build_plovdiv(out)
