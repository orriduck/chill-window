"""
Chill Window 2.0 — İzmit (`izmit`) Tier 2 Regional Coastal YHT Station (`izmit.py`).

Driven directly by `docs/landscape/stations/arch/izmit.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling İzmit Garı's modern Gulf of İzmit coastal
concrete-and-glass YHT headhouse, cantilevered platform canopies, underpass kiosks, and Turkish
TCDD signage while preserving the coastal sea water & surrounding OSM buildings intact.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only izmit
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'izmit.arch.json')


def build_izmit(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'izmit.hero.glb')
    build_izmit(out)
