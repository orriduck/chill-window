"""Poughkeepsie Station (1918 Warren & Wetmore Beaux-Arts headhouse, overpass, and Hudson Line platforms)."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets

# Local x is left (+east toward headhouse/Main St), z is along (+south toward NYC).
# Track 1 runs at x = 0 (clearance [-1.62, 1.62]), Track 2 at x = -4.2 (clearance [-5.82, -2.58]).
PLATFORMS = [
    (1.68, 7.08, -165.0, 95.0),
    (-11.28, -5.88, -150.0, 90.0),
]


def panel(mesh, points):
    mesh.faces.new([mesh.verts.new(p) for p in points])


def arched_window(brick, stone, steel, glazing, x, side, zc, y0, y_spring, radius, half_w):
    """Monumental Beaux-Arts arched window on a vertical wall at x facing `side` (-1 west / +1 east)."""
    def face(mesh, depth, lo, hi, a, b):
        x0, x1 = sorted([x, x + side * depth])
        box(mesh, x0, x1, lo, hi, a, b)

    # Recessed sill, glazing, mullions and transoms
    face(stone, 0.24, y0 - 0.18, y0, zc - half_w - 0.14, zc + half_w + 0.14)
    face(glazing, 0.08, y0, y_spring, zc - half_w, zc + half_w)
    for off in (-half_w * 0.6, 0.0, half_w * 0.6):
        h_top = y_spring + math.sqrt(max(0.0, radius * radius - off * off))
        face(steel, 0.16, y0, h_top, zc + off - 0.055, zc + off + 0.055)
    for y in (y0 + 1.8, y0 + 3.6, y_spring - 0.08):
        if y < y_spring:
            face(steel, 0.16, y, y + 0.11, zc - half_w, zc + half_w)
    # Semicircular fanlight and brick/limestone voussoir arch surround
    segs = 14
    for i in range(segs):
        a, b = math.pi * i / segs, math.pi * (i + 1) / segs

        def pt(t, r, d):
            return (x + side * d, y_spring + r * math.sin(t), zc + r * math.cos(t))

        tri = [(x + side * 0.08, y_spring, zc), pt(a, radius, 0.08), pt(b, radius, 0.08)]
        glazing.faces.new([glazing.verts.new(q) for q in (tri if side < 0 else tri[::-1])])
        arch_mesh = stone if i in (0, segs // 2 - 1, segs // 2, segs - 1) else brick
        add_beam_between(arch_mesh, pt(a, radius + 0.14, 0.16), pt(b, radius + 0.14, 0.16), 0.30, 0.30)


def sash_window(stone, steel, glazing, x, side, zc, y0, y1, half_w):
    def face(mesh, depth, lo, hi, a, b):
        x0, x1 = sorted([x, x + side * depth])
        box(mesh, x0, x1, lo, hi, a, b)

    face(stone, 0.20, y0 - 0.12, y0, zc - half_w - 0.10, zc + half_w + 0.10)
    face(stone, 0.18, y1, y1 + 0.16, zc - half_w - 0.10, zc + half_w + 0.10)
    face(glazing, 0.07, y0, y1, zc - half_w, zc + half_w)
    face(steel, 0.14, y0, y1, zc - 0.045, zc + 0.045)
    face(steel, 0.14, (y0 + y1) * 0.5 - 0.045, (y0 + y1) * 0.5 + 0.045, zc - half_w, zc + half_w)


def headhouse(brick, stone, steel, glazing, roof, bronze):
    """Build the 1918 Warren & Wetmore headhouse aligned to OSM way/1020983949 and its building:parts."""
    # Main Waiting Room Pavilion (way/1456418585: 33 m x 13.3 m, gabled roof, centred near x=26.7, z=-2.6)
    # Build in local rectangular coords and warp onto the 4 mapped corners of part 1.
    kit = json.loads((ROOT / 'public/stations/poughkeepsie.json').read_text())
    p1 = kit['station']['parts'][1][3:]  # [a0,l0, a1,l1, a2,l2, a3,l3] in dm
    assert len(p1) == 8
    # Local hall space: u in [0, 13.3] (west->east), w in [-16.5, 16.5] (north->south)
    W_HALL, L_HALL = 13.3, 33.0
    v_start = [len(m.verts) for m in (brick, stone, steel, glazing, roof, bronze)]

    # Base plinth, brick walls, limestone belt & cornice
    box(stone, 0.0, W_HALL, -1.6, 1.65, -L_HALL / 2, L_HALL / 2)
    box(brick, 0.0, W_HALL, 1.65, 11.45, -L_HALL / 2, L_HALL / 2)
    box(stone, -0.22, W_HALL + 0.22, 1.55, 1.85, -L_HALL / 2 - 0.22, L_HALL / 2 + 0.22)
    box(stone, -0.20, W_HALL + 0.20, 11.25, 11.58, -L_HALL / 2 - 0.20, L_HALL / 2 + 0.20)
    box(stone, -0.44, W_HALL + 0.44, 11.58, 12.05, -L_HALL / 2 - 0.44, L_HALL / 2 + 0.44)

    # Three monumental arched Beaux-Arts Palladian windows on both west (track/Hudson) and east (Main St) facades
    for side in (-1, 1):
        xw = 0.0 if side < 0 else W_HALL
        for zc in (-9.6, 0.0, 9.6):
            arched_window(brick, stone, steel, glazing, xw, side, zc, 2.55, 7.65, 2.35, 2.35)
        # Flanking pilasters between the three grand arches
        for zp in (-14.2, -4.8, 4.8, 14.2):
            x0, x1 = sorted([xw, xw + side * 0.24])
            box(brick, x0, x1, 1.85, 11.25, zp - 0.55, zp + 0.55)
            box(stone, x0, x1, 10.75, 11.25, zp - 0.65, zp + 0.65)

    # Pitched gabled slate roof + triangular brick/limestone pediments with oculus windows at north & south ends
    eave_y, ridge_y = 12.05, 15.75
    mid_x = W_HALL * 0.5
    over_x, over_z = 0.55, 0.45
    z0, z1 = -L_HALL / 2 - over_z, L_HALL / 2 + over_z
    # Two roof slopes (thickened via extruded slab polygons)
    for sign in (-1, 1):
        ex = mid_x + sign * (W_HALL * 0.5 + over_x)
        t_y = 0.28
        top = [(mid_x, ridge_y, z0), (mid_x, ridge_y, z1), (ex, eave_y, z1), (ex, eave_y, z0)]
        bot = [(px, py - t_y, pz) for px, py, pz in top]
        panel(roof, top if sign > 0 else top[::-1])
        panel(roof, bot[::-1] if sign > 0 else bot)
        for k in range(4):
            a, b = top[k], top[(k + 1) % 4]
            c, d = bot[(k + 1) % 4], bot[k]
            panel(roof, [a, b, c, d] if sign > 0 else [d, c, b, a])
    # Dark metal ridge cresting
    box(steel, mid_x - 0.16, mid_x + 0.16, ridge_y - 0.05, ridge_y + 0.24, z0, z1)
    # Gable pediment end walls + round oculus window
    for end_z, sgn in [(-L_HALL / 2, -1), (L_HALL / 2, 1)]:
        tri = [(0.0, eave_y, end_z), (W_HALL, eave_y, end_z), (mid_x, ridge_y - 0.15, end_z)]
        panel(brick, tri if sgn > 0 else tri[::-1])
        # Oculus circular window centred in gable
        oc_y = eave_y + 1.45
        for i in range(12):
            a, b = math.tau * i / 12, math.tau * (i + 1) / 12
            q0 = (mid_x, oc_y, end_z + sgn * 0.08)
            q1 = (mid_x + 0.92 * math.cos(a), oc_y + 0.92 * math.sin(a), end_z + sgn * 0.08)
            q2 = (mid_x + 0.92 * math.cos(b), oc_y + 0.92 * math.sin(b), end_z + sgn * 0.08)
            panel(glazing, [q0, q1, q2] if sgn > 0 else [q0, q2, q1])
            add_beam_between(stone, (mid_x + 1.0 * math.cos(a), oc_y + 1.0 * math.sin(a), end_z + sgn * 0.14),
                             (mid_x + 1.0 * math.cos(b), oc_y + 1.0 * math.sin(b), end_z + sgn * 0.14), 0.22, 0.22)

    # Warp Main Hall onto mapped 4-corner OSM polygon p1 = [a0,l0, a1,l1, a2,l2, a3,l3]
    for mesh, start in zip((brick, stone, steel, glazing, roof, bronze), v_start):
        mesh.verts.ensure_lookup_table()
        for i in range(start, len(mesh.verts)):
            v = mesh.verts[i].co
            u = v.x / W_HALL
            w = (v.z + L_HALL / 2) / L_HALL
            # Corners of p1: 0=(north,west), 1=(south,west), 2=(south,east), 3=(north,east)
            wts = [(1 - u) * (1 - w), (1 - u) * w, u * w, u * (1 - w)]
            v.z = sum(c * t for c, t in zip(wts, p1[0::2])) / 10.0
            v.x = sum(c * t for c, t in zip(wts, p1[1::2])) / 10.0

    # Lower 1-story brick wings (part 2: trackside west concourse & north/south side wings)
    # South wing (along +14.0 .. +23.2, left +15.0 .. +33.6)
    box(stone, 15.0, 33.6, -1.6, 1.25, 13.8, 23.2)
    box(brick, 15.0, 33.6, 1.25, 6.75, 13.8, 23.2)
    box(stone, 14.75, 33.85, 6.75, 7.20, 13.55, 23.45)
    box(roof, 15.0, 33.6, 7.20, 7.42, 13.8, 23.2)
    for zc in (16.5, 20.4):
        sash_window(stone, steel, glazing, 15.0, -1, zc, 2.0, 5.2, 0.95)
        sash_window(stone, steel, glazing, 33.6, 1, zc, 2.0, 5.2, 0.95)

    # Trackside west concourse apron between Main Hall and track (along -26.5 .. +14.2, left +12.8 .. +20.4)
    box(stone, 12.8, 20.6, -1.6, 1.25, -26.5, 14.2)
    box(brick, 12.8, 20.6, 1.25, 6.65, -26.5, 14.2)
    box(stone, 12.55, 20.6, 6.65, 7.10, -26.75, 14.45)
    box(roof, 12.8, 20.6, 7.10, 7.32, -26.5, 14.2)
    for zc in (-23.0, -13.0, -6.5, 0.0, 6.5, 11.5):
        sash_window(stone, steel, glazing, 12.8, -1, zc, 2.0, 5.1, 0.90)

    # North wing (part 2 north + part 3 + part 0 baggage wing: along -50.0 .. -26.5, left +11.2 .. +22.2)
    box(stone, 11.2, 22.0, -1.6, 1.05, -50.0, -26.5)
    box(brick, 11.2, 22.0, 1.05, 4.45, -50.0, -26.5)
    box(stone, 11.0, 22.2, 4.45, 4.82, -50.2, -26.5)
    box(roof, 11.2, 22.0, 4.82, 5.05, -50.0, -26.5)
    for zc in (-45.5, -40.5, -35.5, -30.5):
        sash_window(stone, steel, glazing, 11.2, -1, zc, 1.6, 3.7, 0.80)

    # Main Street east entrance portico (part 4: along -6.7 .. +1.4, left +33.1 .. +36.1)
    box(stone, 32.8, 36.1, -1.6, 5.65, -6.7, 1.4)
    box(stone, 32.6, 36.4, 5.65, 6.15, -7.0, 1.7)
    box(roof, 32.8, 36.1, 6.15, 6.38, -6.7, 1.4)
    # Bronze double doors and glass transom on Main Street facade
    box(glazing, 36.05, 36.22, 0.0, 3.6, -4.8, -0.5)
    for zp in (-4.8, -3.4, -2.65, -1.9, -0.5):
        box(bronze, 36.10, 36.32, 0.0, 3.68, zp - 0.07, zp + 0.07)
    for y in (0.0, 2.35, 3.55):
        box(bronze, 36.10, 36.30, y, y + 0.11, -4.8, -0.5)
    # Steel entrance marquee over Main Street sidewalk
    box(steel, 36.1, 38.6, 3.95, 4.28, -6.4, 1.1)
    for zp in (-5.6, -2.65, 0.3):
        add_beam_between(steel, (36.1, 5.35, zp), (38.4, 4.25, zp), 0.06, 0.06)

    # Enclosed Steel-and-Glass Pedestrian Overpass (part 5 headhouse tower + bridge across tracks at z=-18.8)
    # Headhouse elevator/bridge tower (left +17.3 .. +20.6, along -20.2 .. -17.1)
    box(brick, 17.3, 20.6, 6.65, 11.8, -20.2, -17.1)
    box(stone, 17.1, 20.8, 11.8, 12.2, -20.4, -16.9)
    box(roof, 17.3, 20.6, 12.2, 12.45, -20.2, -17.1)
    # Overhead bridge deck & truss spanning from headhouse (x=+17.5) to west platform (x=-10.2)
    # Bottom of structure is at y = 6.32 m, strictly clear of the 5.6 m train clearance envelope!
    bx0, bx1 = -10.2, 17.5
    bz0, bz1 = -20.3, -17.1
    box(stone, bx0, bx1, 6.32, 6.68, bz0, bz1)
    box(roof, bx0, bx1, 9.45, 9.75, bz0 - 0.18, bz1 + 0.18)
    for bz in (bz0, bz1):
        box(steel, bx0, bx1, 6.68, 7.25, bz - 0.09, bz + 0.09)
        box(glazing, bx0, bx1, 7.25, 9.25, bz - 0.04, bz + 0.04)
        box(steel, bx0, bx1, 9.25, 9.48, bz - 0.09, bz + 0.09)
    for x in range(-10, 18, 3):
        for bz in (bz0, bz1):
            box(steel, x - 0.09, x + 0.09, 6.68, 9.48, bz - 0.11, bz + 0.11)
        box(steel, x - 0.08, x + 0.08, 6.26, 6.38, bz0, bz1)
    # Platform stair/elevator vertical enclosures strictly inside platform bounds (clear of Track 1 & Track 2)
    for px0, px1 in [(2.4, 6.3), (-10.5, -6.6)]:
        box(steel, px0, px1, 0.96, 6.35, bz0, bz1)
        box(glazing, px0 + 0.12, px1 - 0.12, 1.35, 6.05, bz0 - 0.05, bz1 + 0.05)


def build(out):
    reset_scene()
    root = make_group('Poughkeepsie')
    mats = get_station_materials()
    mats['pok_brick'] = make_pbr_material('pok_brick', '#8c4b3c', roughness=0.90)
    mats['pok_limestone'] = make_pbr_material('pok_limestone', '#c7bda8', roughness=0.86)
    mats['pok_glass'] = make_pbr_material('pok_glass', '#324852', roughness=0.25, metallic=0.22, double_sided=True)
    mats['pok_bronze'] = make_pbr_material('pok_bronze', '#4e3929', roughness=0.42, metallic=0.58)
    names = ['pok_brick', 'pok_limestone', 'iron_dark', 'pok_glass', 'roof_slate',
             'pok_bronze', 'asphalt_platform', 'safety_tactile']
    meshes = [bmesh.new() for _ in names]
    brick, stone, steel, glazing, roof, bronze, paving, edge = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    headhouse(brick, stone, steel, glazing, roof, bronze)
    assert min(v.co.y for v in stone.verts) <= -1.0, 'Headhouse foundation must anchor below terrace'

    boxes = [dict(name='headhouse', leftMin=10.5, leftMax=39.0, alongMin=-51.0, alongMax=24.0)]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(dict(name=f'platform{i}', leftMin=a, leftMax=b, alongMin=start, alongMax=end,
                          role='player' if i == 0 else 'island'))
        add_platform_deck(paving, stone, edge, a, b, start, end, ('neg', 'pos'), ramp_z0=False)
        mid = (a + b) * 0.5
        # Metro-North / Amtrak butterfly steel canopy along the central passenger zone (breaks cleanly at overpass)
        for lo, hi in [(start + 35.0, -21.5), (-16.0, end - 8.0)]:
            if hi - lo < 10.0:
                continue
            box(roof, a + 0.25, b - 0.25, 5.18, 5.40, lo, hi)
            for x in (a + 0.25, b - 0.25):
                box(steel, x - 0.08, x + 0.08, 4.96, 5.44, lo, hi)
            bays = max(1, math.ceil((hi - lo) / 11.0))
            for j in range(bays):
                z = lo + (j + 0.5) * (hi - lo) / bays
                box(steel, mid - 0.12, mid + 0.12, 0.96, 5.18, z - 0.12, z + 0.12)
                box(steel, a + 0.35, b - 0.35, 4.98, 5.20, z - 0.09, z + 0.09)
                if j % 3 == 1:
                    v0 = len(steel.verts)
                    add_slatted_bench(steel, mid + 0.62, z + 3.0)
                    steel.verts.ensure_lookup_table()
                    assert abs(min(steel.verts[k].co.y for k in range(v0, len(steel.verts))) - 0.96) < 0.001

    # Photo-backed MTA Metro-North Hudson Line / Amtrak Poughkeepsie hanging nameplates (strictly mid-bay & disjoint!)
    # Columns on (-130, -21.5) sit every 10.85m (-124.6 .. -26.9); on (-16, 87) every 10.3m (-10.85, -0.55, +9.75, +20.05, +30.35, +40.65)
    for sz in (-119.2, -86.6, -54.1, -14.2, 4.6, 45.8):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 3.25, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.20, facing='x')
    for sz in (-86.6, -43.2, 14.9, 45.8):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -7.45, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.20, facing='x')
    for sz in (-65.0, 14.9, 35.5):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 4.38, 3.68, sz, width=2.35, height=0.58, rod_top_y=5.20, facing='z')

    create_tier2_sockets(root, dict(
        platforms=boxes[1:],
        excludeBoxes=boxes,
        heroBoundsLocal=dict(alongMinM=-166, alongMaxM=96, leftMinM=-12, leftMaxM=40)
    ))
    roles = {
        'pok_limestone': 'concrete_arch_headhouse_plinth_and_decks',
        'iron_dark': 'iron_dark_columns_benches_and_mullions'
    }
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(roles.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], root, uv_mode='keep')
    export_glb(out, merge_by_material=False)


if __name__ == '__main__':
    build(sys.argv[sys.argv.index('--') + 1])
