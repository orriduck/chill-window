"""Union Station, New Haven. See the Penn area card for sources and fitted dimensions."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between, add_platform_deck, add_quad_box as box,
                            add_slatted_bench, export_glb, finish_bm_mesh, get_station_materials,
                            make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets

# Local x is left, z is along. Fit the two occupied platforms to the game's
# four tracks. Keep the two yard islands inside their mapped coping edges.
PLATFORMS = [
    (1.68, 7.08, -277, 33),
    (-11.28, -5.88, -241.5, 13.5),
    (-44.3, -39.4, -8, 198),
    (-57.2, -53, -50, 161),
]


def terminal(brick, stone, steel, glazing, roof):
    # A light stone base, recessed office wings, and five three-storey lights.
    # Lay out a rectangle first and warp it onto all four mapped corners.
    for z0, z1, inset in [(-46, -24, 0.7), (-24, 24, 0), (24, 46, 0.7)]:
        box(stone, inset, 27 - inset, -1.6, 1.15, z0, z1)
        box(brick, inset, 27 - inset, 1.15, 17.4, z0, z1)
        for y in (13.25, 17.25):
            box(stone, inset - 0.32, 27.32 - inset, y, y + 0.31, z0, z1)
        box(roof, inset, 27 - inset, 17.5, 17.65, z0, z1)
        for side in (-1, 1):
            x = inset if side < 0 else 27 - inset

            def face(mesh, depth, y0, y1, a, b):
                lo, hi = sorted([x, x + side * depth])
                box(mesh, lo, hi, y0, y1, a, b)

            for i in range(round((z1-z0) / 3)):
                z = z0 + (z1-z0) * (i + 0.5) / round((z1-z0) / 3)
                face(glazing, 0.09, 14.2, 16.3, z - 0.72, z + 0.72)
            if inset:
                for i in range(6):
                    z = z0 + (i + 0.5) * (z1-z0) / 6
                    face(glazing, 0.08, 1.4, 11.9, z-1.06, z+1.06)
                    for y in (4.6, 8.2):
                        face(brick, 0.16, y, y+0.48, z-1.14, z+1.14)
                continue
            for z in (-18, -9, 0, 9, 18):
                # Stepped brickwork around an arched, divided fanlight.
                face(glazing, 0.08, 1.3, 8.6, z-3, z+3)
                for i in range(16):
                    a, b = (math.pi * k / 16 for k in (i, i+1))
                    def edge(t, r, d):
                        return (x + side*d, 8.6 + r*math.sin(t), z + r*math.cos(t))
                    p = [(x + side*0.08, 8.6, z), edge(a, 3, 0.08), edge(b, 3, 0.08)]
                    glazing.faces.new([glazing.verts.new(q) for q in (p if side < 0 else p[::-1])])
                    add_beam_between(brick, edge(a, 3.14, 0.14), edge(b, 3.14, 0.14), 0.32, 0.32)
                for offset in (-2, -1, 0, 1, 2):
                    face(steel, 0.19, 1.28, 8.6 + math.sqrt(9-offset**2), z+offset-0.06, z+offset+0.06)
                for y in (4, 6.3, 8.5):
                    face(steel, 0.18, y, y+0.12, z-3, z+3)
    # Marquee only on Union Avenue.
    box(roof, 27, 30.3, 4.1, 4.38, -24, 24)
    for z in range(-22, 23, 9):
        add_beam_between(steel, (27, 2.7, z), (29.7, 4.1, z), 0.18, 0.2)
    kit = json.loads((BLENDER.parents[2] / 'public/stations/new-haven-union.json').read_text())
    pts = kit['station']['pts']
    assert len(pts) == 8
    for mesh in (brick, stone, steel, glazing, roof):
        for v in mesh.verts:
            u, w = v.co.x / 27, (v.co.z + 46) / 92
            weights = [u*(1-w), (1-u)*(1-w), (1-u)*w, u*w]
            v.co.z, v.co.x = (sum(c*t for c, t in zip(weights, pts[k::2])) / 10 for k in (0, 1))


def build(out):
    reset_scene()
    root = make_group('New_Haven_Union')
    mats = get_station_materials()
    mats['new_haven_brick'] = make_pbr_material('new_haven_brick', '#995741', roughness=0.91)
    mats['new_haven_glass'] = make_pbr_material('new_haven_glass', '#354b53', roughness=0.27, metallic=0.24)
    names = ['new_haven_brick', 'concrete_arch', 'iron_dark', 'new_haven_glass', 'roof_slate',
             'asphalt_platform', 'safety_tactile']
    meshes = [bmesh.new() for _ in names]
    terminal(*meshes[:5])
    _, stone, steel, _, roof, paving, edge = meshes
    assert min(v.co.y for v in stone.verts) <= -1, 'Headhouse foundation must reach into the terrace'
    boxes = [dict(name='headhouse', leftMin=21, leftMax=50, alongMin=-49, alongMax=45)]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(dict(name=f'platform{i}', leftMin=a, leftMax=b, alongMin=start, alongMax=end,
                          role='player' if i == 0 else 'island'))
        add_platform_deck(paving, stone, edge, a, b, start, end, ('neg', 'pos'), ramp_z0=False)
        mid = (a+b) / 2
        lo, hi = start + 9, end - 4
        box(roof, a+0.2, b-0.2, 5.25, 5.49, lo, hi)
        bays = math.ceil((hi-lo)/12)
        for j in range(bays):
            z = lo + (j+0.5)*(hi-lo)/bays
            box(steel, mid-0.12, mid+0.12, 0.96, 5.18, z-0.12, z+0.12)
            box(steel, a+0.32, b-0.32, 5.02, 5.26, z-0.1, z+0.1)
            if i < 2 and j % 3 == 1:
                start_vertex = len(steel.verts)
                add_slatted_bench(steel, mid + 0.62, z + 3)
                steel.verts.ensure_lookup_table()
                lowest = min(steel.verts[k].co.y for k in range(start_vertex, len(steel.verts)))
                assert abs(lowest - 0.96) < 0.001, 'Bench feet must touch the deck'
    create_tier2_sockets(root, dict(platforms=boxes[1:], excludeBoxes=boxes,
        heroBoundsLocal=dict(alongMinM=-277, alongMaxM=198, leftMinM=-57.2, leftMaxM=53)))
    # Keep material batches intact while naming the contact-bearing meshes.
    parts = {'concrete_arch': 'concrete_arch_headhouse_plinth_and_decks', 'iron_dark': 'iron_dark_columns_benches_and_mullions'}
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(parts.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    export_glb(out, merge_by_material=False)


if __name__ == '__main__':
    build(sys.argv[sys.argv.index('--') + 1])
