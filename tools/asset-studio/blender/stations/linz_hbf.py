"""
Chill Window 2.0 — Linz Hbf (`linz-hbf`) Pilot #2 Tier 2 Regional Through-Station (`linz_hbf.py`).

Driven directly by `docs/landscape/stations/arch/linz-hbf.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Wilhelm Holzbauer's 2004 Linz Hauptbahnhof
glass-and-steel concourse, cantilevered Bahnhofplatz forecourt roof, all 6 OSM-aligned island
platforms with sculpted ÖBB wave-arch canopies, glazed underpass elevator kiosks (`z = +62 m`),
ÖBB Wartekojen waiting booths, and blue-white ÖBB signage.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only linz-hbf
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'linz-hbf.arch.json')


def build_linz_hbf(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'linz-hbf.hero.glb')
    build_linz_hbf(out)
