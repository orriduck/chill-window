"""
Chill Window 2.0 — Akhalkalaki (`akhalkalaki`) Tier 2 International Halt Station (`akhalkalaki.py`).

Driven directly by `docs/landscape/stations/arch/akhalkalaki.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`) plus a compact J. MAYER H.-inspired folded/cantilevered
architectural concrete canopy & origami portal rib overlay for Georgia's 1,705 m international
break-of-gauge (1435 mm <-> 1520 mm) station on the Javakheti plateau.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only akhalkalaki
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import add_beam_between, add_quad_box  # noqa: E402
from station_tier2 import build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'akhalkalaki.arch.json')


def _add_folded_slab(bm, x0, y0, x1, y1, z0, z1, thickness):
    """Build a crisp sloped/folded architectural concrete wing slab between (x0,y0) and (x1,y1) over [z0,z1]."""
    dy = thickness
    v = [
        bm.verts.new((x0, y0 - dy, z0)),  # 0: x0 bot z0
        bm.verts.new((x1, y1 - dy, z0)),  # 1: x1 bot z0
        bm.verts.new((x1, y1 - dy, z1)),  # 2: x1 bot z1
        bm.verts.new((x0, y0 - dy, z1)),  # 3: x0 bot z1
        bm.verts.new((x0, y0, z0)),       # 4: x0 top z0
        bm.verts.new((x1, y1, z0)),       # 5: x1 top z0
        bm.verts.new((x1, y1, z1)),       # 6: x1 top z1
        bm.verts.new((x0, y0, z1)),       # 7: x0 top z1
    ]
    for f in (
        (v[0], v[1], v[2], v[3]),  # -Y soffit
        (v[4], v[7], v[6], v[5]),  # +Y roof
        (v[0], v[4], v[5], v[1]),  # -Z end
        (v[3], v[2], v[6], v[7]),  # +Z end
        (v[0], v[3], v[7], v[4]),  # -X edge
        (v[1], v[5], v[6], v[2]),  # +X edge
    ):
        bm.faces.new(f)


def _add_jmayerh_cantilever(arch, bms):
    """
    Sculpt a J. MAYER H.-inspired folded & cantilevered architectural concrete canopy ribbon
    over Akhalkalaki's trackside concourse apron (x in [11.2, 16.8]) and town forecourt
    (x in [46.8, 56.8]), anchored by bold angled origami portal ribs plunging to -1.6 m.
    """
    bm_conc = bms['conc']
    bm_plinth = bms['plinth']
    bm_roof = bms['roof']
    bm_steel = bms['steel']
    bm_glass = bms['glass']
    bm_lamp = bms['lamp']

    plinth_y0 = float(arch.get('headhouse', {}).get('plinthDepthM', -1.6))

    # 1. Soaring asymmetric folded concrete roof wing cantilevered over trackside apron & forecourt
    #    Central dramatic lifted origami crest (z in [-22, +44]) + flanking lower folded wings
    z_a, z_b = -24.0, 46.0
    # Trackside cantilevered wing: sweeps upward from roof spine (x=28, y=13.4) out to dramatic edge (x=11.4, y=16.8)
    _add_folded_slab(bm_conc, 11.4, 16.8, 28.0, 13.4, z_a, z_b, 0.72)
    _add_folded_slab(bm_roof, 11.55, 17.02, 28.0, 13.62, z_a + 0.15, z_b - 0.15, 0.22)
    # Forecourt cantilevered wing: folds outward from spine (x=28, y=13.4) to bold brow (x=56.8, y=15.8)
    _add_folded_slab(bm_conc, 28.0, 13.4, 56.8, 15.8, z_a, z_b, 0.72)
    _add_folded_slab(bm_roof, 28.0, 13.62, 56.65, 16.02, z_a + 0.15, z_b - 0.15, 0.22)

    # Flanking stepped lower cantilevered eaves along [-43, -24] and [+46, +67] for multi-plane origami rhythm
    for (fa, fb) in ((-43.5, -23.5), (45.5, 67.5)):
        _add_folded_slab(bm_conc, 12.6, 13.8, 22.0, 12.2, fa, fb, 0.52)
        _add_folded_slab(bm_roof, 12.75, 14.00, 22.0, 12.40, fa + 0.12, fb - 0.12, 0.20)
        _add_folded_slab(bm_conc, 42.0, 12.2, 53.6, 13.6, fa, fb, 0.52)
        _add_folded_slab(bm_roof, 42.0, 12.40, 53.45, 13.80, fa + 0.12, fb - 0.12, 0.20)

    # 2. Bold sculpted leaning origami portal piers on +X forecourt & -X concourse edge
    #    Creates the unmistakable J. MAYER H. angled concrete frame silhouette!
    for pz in (-22.0, -4.0, 14.0, 32.0, 44.0):
        # Forecourt dramatic V-angled concrete portal rib (x=47.0..55.4, grounded deep to plinth_y0)
        add_quad_box(bm_plinth, 51.4, 53.4, plinth_y0, 0.45, pz - 0.95, pz + 0.95)
        add_beam_between(bm_conc, (52.4, 0.2, pz), (55.2, 15.3, pz), 1.05, 1.35, cap_ends=True)
        add_beam_between(bm_conc, (52.4, 0.2, pz), (47.2, 11.4, pz), 0.95, 1.25, cap_ends=True)
        # Trackside cantilevered underside structural rib & leaning haunch bracket (stays x >= 15.8 at platform level!)
        add_beam_between(bm_conc, (16.4, 11.2, pz), (12.0, 16.1, pz), 0.72, 0.92, cap_ends=True)
        add_beam_between(bm_steel, (16.5, 9.8, pz), (12.2, 15.8, pz), 0.24, 0.30)
        # Crisp recessed linear warm LED soffit strips under both cantilevered wings
        add_quad_box(bm_lamp, 12.6, 15.8, 15.3, 15.42, pz - 0.16, pz + 0.16)
        add_quad_box(bm_lamp, 48.2, 54.8, 14.4, 14.52, pz - 0.16, pz + 0.16)

    # 3. Sleek glazed international concourse wind-screen canopy at entry level (y = 6.2 m) on +X forecourt
    add_quad_box(bm_steel, 46.8, 53.6, 5.95, 6.22, -16.0, 38.0)
    add_quad_box(bm_glass, 47.0, 53.4, 6.22, 6.28, -15.8, 37.8)
    for fz in (-12.0, 4.0, 20.0, 34.0):
        add_quad_box(bm_lamp, 47.8, 52.8, 5.84, 5.94, fz - 0.14, fz + 0.14)


def build_akhalkalaki(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_add_jmayerh_cantilever)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'akhalkalaki.hero.glb')
    build_akhalkalaki(out)
