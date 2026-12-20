"""
Chill Window 2.0 — Innsbruck Hbf (`innsbruck-hbf`) Tier 2 Regional Through-Station (`innsbruck_hbf.py`).

Driven directly by `docs/landscape/stations/arch/innsbruck-hbf.arch.json` via the reusable
parametric Tier 2 regional foundry (`station_tier2.py`), modeling Riegler Riewe's 2004 glass-and-
steel alpine concourse hall, Südtiroler Platz forecourt canopy, 4 OSM-aligned island/side platforms
with sleek cantilever-glass canopies, underpass elevator kiosks, and ÖBB blue-white signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only innsbruck-hbf
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'innsbruck-hbf.arch.json')


def build_innsbruck_hbf(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'innsbruck-hbf.hero.glb')
    build_innsbruck_hbf(out)
