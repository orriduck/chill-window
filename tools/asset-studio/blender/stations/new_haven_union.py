"""Union Station, New Haven. See the Penn area card for sources and fitted dimensions."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets

# Local x is left, z is along. Fit the two occupied platforms to the game's
# four tracks. Keep the two yard islands inside their mapped coping edges.
PLATFORMS = [
    (1.68, 7.08, -277, 33),
    (-11.28, -5.88, -241.5, 13.5),
    (-44.3, -39.4, -8, 198),
    (-57.2, -53, -50, 161),
]


def office_bays(face, glazing, steel, stone, start, end, count):
    # Tall steel sash, two dark spandrels, transom vents and a separate attic.
    pitch = (end-start) / count
    for i in range(count):
        c = start + (i+.5)*pitch
        w = .245*pitch
        for lo, hi in [(1.4, 11.42), (14.08, 16.44)]:
            face(glazing, .055, lo, hi, c-w, c+w)
            for u in (c-w, c, c+w):
                face(steel, .15, lo, hi, u-.045, u+.045)
            face(steel, .16, hi, hi+.12, c-w-.07, c+w+.07)
            face(stone, .21, lo-.11, lo, c-w-.09, c+w+.09)
        for y in (4.12, 7.83):
            face(steel, .13, y, y+.84, c-w, c+w)
        for y in (3.43, 7.14, 10.73, 15.55):
            face(steel, .12, y, y+.08, c-w, c+w)
        face(steel, .07, 12.08, 12.56, c-.53, c+.53)


def entry(face, glazing, steel, c, width):
    # Project the transom and frame past the mullions above the stone base.
    a, b = c-width/2, c+width/2
    face(glazing, .22, -.16, 3.22, a, b)
    for u in (a, c, b):
        face(steel, .32, -.16, 3.3, u-.065, u+.065)
    for y in (-.1, .92, 2.36, 3.2):
        face(steel, .3, y, y+.1, a, b)


def forecourt(stone, kit):
    # Follow the Union Avenue drop-off lane (way 165741400) in station
    # metres, after the building warp. The baked lane top is at -0.217 m.
    lane, = [row for row in kit['roads'] if row[0] == 9 and row[3:5] == [-446, 730]]
    a, x, b, y = [v/10 for v in lane[9:13]]
    def curb(z):
        return x + (y-x)*(z-a)/(b-a) - lane[2]/10 + .09

    # Lower only the last 1.3 m of each crossing. Keep the main walk level.
    cuts = [a, -18.3, -17.7, -15.5, -14.9, 14.6, 15.2, 17.4, 18.0, b]
    for i, (lo, hi) in enumerate(zip(cuts, cuts[1:])):
        n = len(stone.verts)
        box(stone, 0, 1, -.55, -.1, lo, hi)
        box(stone, 1, 2, -.55, -.1, lo, hi)
        stone.verts.ensure_lookup_table()
        for k in range(n, len(stone.verts)):
            v = stone.verts[k].co
            if v.x == 2 and v.y > -.2 and (i if v.z < lo+.1 else i+1) in (2, 3, 6, 7):
                v.y = -.202
            v.x = (46.5, curb(v.z)-1.3, curb(v.z))[int(v.x)]


def terminal(brick, stone, steel, glazing, roof, bronze):
    kit = json.loads((BLENDER.parents[2] / 'public/stations/new-haven-union.json').read_text())
    pts = kit['station']['pts']
    assert len(pts) == 8
    # Invert the Union Avenue edge for OSM entrance nodes 2441601835 and 2441601855.
    doors = [(a*10-pts[0])/(pts[6]-pts[0])*92-46 for a in (-16.3, 16.6)]
    front = [doors[0] + (doors[1]-doors[0])*i/4 for i in range(5)]
    # A light stone base, recessed office wings, and five three-storey lights.
    # Lay out a rectangle first and warp it onto all four mapped corners.
    for z0, z1, inset in [(-46, -24, 0.7), (-24, 24, 0), (24, 46, 0.7)]:
        box(stone, inset, 27 - inset, -1.6, 1.15, z0, z1)
        box(brick, inset, 27 - inset, 1.15, 17.4, z0, z1)
        # Return both limestone bands around the blank ends of the brick core.
        lo, hi = z0 - (.4 if z0 == -46 else 0), z1 + (.4 if z1 == 46 else 0)
        for y, depth, h in [(13.04, .19, .27), (13.31, .4, .26),
                            (16.89, .18, .19), (17.08, .4, .32)]:
            box(stone, inset-depth, 27+depth-inset, y, y+h, lo, hi)
        box(roof, inset, 27 - inset, 17.4, 17.65, z0, z1)
        if inset:
            end = z0 if z0 < -24 else z1
            def return_face(mesh, depth, y0, y1, a, b):
                near, far = sorted([end, end + math.copysign(depth, end)])
                box(mesh, a, b, y0, y1, near, far)
            office_bays(return_face, glazing, steel, stone, inset, 27-inset, 7)
        for side in (-1, 1):
            x = inset if side < 0 else 27 - inset

            def face(mesh, depth, y0, y1, a, b):
                lo, hi = sorted([x, x + side * depth])
                box(mesh, lo, hi, y0, y1, a, b)

            if inset:
                office_bays(face, glazing, steel, stone, z0, z1, 5)
                continue
            for z in [-22, 22] + [c+k for c in (-18, -9, 0, 9, 18) for k in (-2.4, 0, 2.4)]:
                face(glazing, .07, 14.08, 16.44, z-.76, z+.76)
                face(steel, .14, 14.08, 16.44, z-.05, z+.05)
                face(steel, .13, 15.55, 15.64, z-.76, z+.76)
            for z in (-22, 22):
                for y in (5.1, 8.85):
                    face(glazing, .07, y, y+2.43, z-.43, z+.43)
                    face(stone, .19, y-.11, y, z-.5, z+.5)
            if side > 0:
                for z in doors:
                    entry(face, glazing, bronze, z, 4.35)
            for z in (front if side > 0 else (-18, -9, 0, 9, 18)):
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
    # The service cabinet sits back from the north parapet in the platform view.
    box(roof, 10, 16, 17.65, 19.08, 36, 39)
    for x in range(10, 17):
        box(steel, x-.06, x+.06, 17.65, 19.12, 35.94, 39.06)
    # Marquee only on Union Avenue.
    box(roof, 27, 30.3, 4.1, 4.38, -24, 24)
    box(steel, 30.23, 30.42, 3.94, 4.46, -24, 24)
    for z in [-22, -17.6, 22.65] + [(a+b)/2 for a, b in zip(front, front[1:])]:
        add_beam_between(steel, (27, 2.7, z), (29.7, 4.1, z), .18, .2)
        add_beam_between(steel, (27, 6.2, z), (30.35, 4.38, z), .06, .06)
    for mesh in (brick, stone, steel, glazing, roof, bronze):
        for v in mesh.verts:
            u, w = v.co.x / 27, (v.co.z + 46) / 92
            weights = [u*(1-w), (1-u)*(1-w), (1-u)*w, u*w]
            v.co.z, v.co.x = (sum(c*t for c, t in zip(weights, pts[k::2])) / 10 for k in (0, 1))
    forecourt(stone, kit)


def build(out):
    reset_scene()
    root = make_group('New_Haven_Union')
    mats = get_station_materials()
    mats['new_haven_brick'] = make_pbr_material('new_haven_brick', '#995741', roughness=0.91)
    mats['new_haven_glass'] = make_pbr_material('new_haven_glass', '#354b53', roughness=0.27, metallic=0.24)
    # The street doors meet the forecourt, independently of the platform furniture.
    mats['nh_entry_bronze'] = make_pbr_material('nh_entry_bronze', '#543d2d', roughness=.44, metallic=.6)
    names = ['new_haven_brick', 'concrete_arch', 'iron_dark', 'new_haven_glass', 'roof_slate',
             'nh_entry_bronze', 'asphalt_platform', 'safety_tactile']
    meshes = [bmesh.new() for _ in names]
    terminal(*meshes[:6])
    _, stone, steel, _, roof, _, paving, edge = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    assert min(v.co.y for v in stone.verts) <= -1, 'Headhouse foundation must reach into the terrace'
    boxes = [dict(name='headhouse', leftMin=21, leftMax=50, alongMin=-49, alongMax=45)]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(dict(name=f'platform{i}', leftMin=a, leftMax=b, alongMin=start, alongMax=end,
                          role='player' if i == 0 else 'island'))
        add_platform_deck(paving, stone, edge, a, b, start, end, ('neg', 'pos'), ramp_z0=False)
        mid = (a+b) / 2
        lo, hi = start + 9, end - 4
        box(roof, a+0.2, b-0.2, 5.25, 5.49, lo, hi)
        for x in (a+.2, b-.2):
            box(stone, x-.075, x+.075, 4.92, 5.54, lo, hi)
            box(steel, x-.09, x+.09, 5.37, 5.43, lo, hi)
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
    # Photo-backed MTA Metro-North New Haven Line / Amtrak hanging nameplates under platform canopies
    for sz in (-126.0, -90.0, -54.0, -22.0, 2.0, 20.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 3.25, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.26, facing='x')
    for sz in (-108.0, -66.0, -30.0, 2.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -7.45, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.26, facing='x')
    for sz in (-72.0, -36.0, -8.0, 14.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 4.38, 3.68, sz, width=2.35, height=0.58, rod_top_y=5.26, facing='z')

    create_tier2_sockets(root, dict(platforms=boxes[1:], excludeBoxes=boxes,
        heroBoundsLocal=dict(alongMinM=-277, alongMaxM=198, leftMinM=-57.2, leftMaxM=56)))
    # Keep material batches intact while naming the contact-bearing meshes.
    parts = {'concrete_arch': 'concrete_arch_headhouse_plinth_and_decks', 'iron_dark': 'iron_dark_columns_benches_and_mullions'}
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(parts.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], root, uv_mode='keep')
    export_glb(out, merge_by_material=False)


if __name__ == '__main__':
    build(sys.argv[sys.argv.index('--') + 1])
