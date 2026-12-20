"""
Chill Window 2.0 — Sargans (`sargans`) Tier 2 Regional Keilbahnhof Wedge Station (`sargans.py`).

Driven directly by `docs/landscape/stations/arch/sargans.arch.json` via the reusable parametric
Tier 2 regional foundry (`station_tier2.py`), modeling Max Vogt's 1983 compact Swiss concrete-
and-glass wedge headhouse, 3 untruncated through-reverse platforms (strictly zero buffer walls!)
with SBB butterfly canopies, underpass kiosks, SBB cobalt-blue signage, and Mondaine clocks.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only sargans
"""

import os
import sys

import bmesh
import bpy

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import add_quad_box, finish_bm_mesh, paint_bmesh_color  # noqa: E402
from station_tier2 import _rotate_bm_verts_y, build_tier2_station_from_arch  # noqa: E402

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'sargans.arch.json')


def _detail_glazing(arch, meshes):
    """SA092 142639 / 142737 (Moritz Twente, Commons): burgundy frames, silver external blinds."""
    house = arch['headhouse']
    hall = house['mainHallLocalM']
    x0, x1 = hall['leftMin'], hall['leftMax']
    z0, z1 = hall['alongMin'], hall['alongMax']
    pitch = house['facadeRhythm']['bayWidthM']
    # Match the Tier 2 window reveals and leave its concrete piers and entry bays clear.
    start, end = z0 + 3.6, z1 - 3.6
    bays = round((end - start) / pitch)
    frames = bmesh.new()
    steel, glass = meshes['steel'], meshes['glass']
    first_steel, first_glass = len(steel.verts), len(glass.verts)
    for x, sign in ((x0, -1), (x1, 1)):
        def strip(mesh, near, far, bottom, top, a, b):
            lo, hi = sorted((x + sign * near, x + sign * far))
            add_quad_box(mesh, lo, hi, bottom, top, a, b)

        for bay in range(bays):
            a = start + bay * pitch + (0.42 if bay % 3 == 0 else 0.12)
            b = min(end, start + (bay + 1) * pitch - (0.42 if (bay + 1) % 3 == 0 else 0.12))
            shaded = bay in (0, bays - 1)
            if not shaded:
                # Continue the painted frame over the existing silver transom.
                strip(frames, 0.25, 0.30, 3.30, 3.50, a, b)
            # A thin outer pane keeps the existing night-lit window behind it.
            for bottom, top in ((1.05, 5.52), (6.60, house['eaveM'] - 0.30)):
                if shaded and bottom == 1.05:
                    strip(frames, 0.13, 0.21, bottom, 2.45, a, b)
                    for i in range(16):
                        y = 2.46 + i * 0.19
                        strip(steel, 0.15, 0.35, y, y + 0.11, a, b)
                else:
                    strip(glass, 0.14, 0.16, bottom, top, a, b)
                for j in range(1, 4):
                    z = a + (b - a) * j / 4
                    strip(frames, 0.12, 0.24, bottom, top, z - 0.05, z + 0.05)
                strip(frames, 0.12, 0.25, bottom, bottom + 0.12, a, b)

    for mesh, offset in ((steel, first_steel), (glass, first_glass), (frames, 0)):
        _rotate_bm_verts_y(list(mesh.verts)[offset:], (x0 + x1) / 2, (z0 + z1) / 2, house['yawDeg'])
    # Restrict the colour link to the painted panels. Blender otherwise exports white COLOR_0.
    paint_bmesh_color(frames, (0.54, 0.19, 0.25, 1.0))
    finish = bpy.data.materials['concrete_arch'].copy()
    tree = finish.node_tree
    colour = tree.nodes.new('ShaderNodeVertexColor')
    colour.layer_name = 'Col'
    tree.links.new(colour.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj = finish_bm_mesh('sargans_window_frames', frames, finish, bpy.data.objects['hero_structure'], uv_scale=0.35)
    obj.data.color_attributes[0].name = 'Col'


def build_sargans(out_path):
    build_tier2_station_from_arch(_ARCH_PATH, out_path, extra_builder=_detail_glazing)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'sargans.hero.glb')
    build_sargans(out)
