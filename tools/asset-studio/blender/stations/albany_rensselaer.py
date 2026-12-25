"""Albany-Rensselaer Station (2002 Neo-Classical red-brick & limestone headhouse, skybridge overpass, and two island platforms)."""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_platform_deck,
    add_platform_hanging_sign,
    add_quad_box as box,
    add_slatted_bench,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_pbr_material,
    reset_scene,
)
from station_tier2 import create_tier2_sockets

# Even station (index 158, platformSideInGame === 'right' / -1):
#   +Z = along (southbound toward Poughkeepsie), +X = left (east toward headhouse / East St), -X = right (west toward Hudson River).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope: x in [-10.38, -7.14], y in [0.05, 5.80] (S-curves back toward -4.20 for z > +55 m).
#   East island platform sits cleanly between Track 1 and Track 2 and terminates at z = +46 m (before Track 2 S-curve!).
#   West island platform sits cleanly at x in [-22.6, -16.8], matching OSM way/86977279 and canopies way/238317552/238317554.
PLATFORMS = [
    (-7.08, -1.68, -165.0, 46.0),
    (-22.50, -16.80, -155.0, 46.0),
]


def panel(mesh, points):
    mesh.faces.new([mesh.verts.new(p) for p in points])


def arched_window(brick, stone, steel, glazing, x, side, zc, y0, y_spring, radius, half_w):
    """Neo-Classical arched window on a vertical wall at x facing `side` (-1 west/tracks, +1 east/forecourt)."""
    def face(mesh, depth, lo, hi, a, b):
        x0, x1 = sorted([x, x + side * depth])
        box(mesh, x0, x1, lo, hi, a, b)

    face(stone, 0.24, y0 - 0.18, y0, zc - half_w - 0.16, zc + half_w + 0.16)
    face(glazing, 0.08, y0, y_spring, zc - half_w, zc + half_w)
    for off in (-half_w * 0.55, 0.0, half_w * 0.55):
        h_top = y_spring + math.sqrt(max(0.0, radius * radius - off * off))
        face(steel, 0.15, y0, h_top, zc + off - 0.05, zc + off + 0.05)
    for y in (y0 + 1.8, y0 + 3.6, y_spring - 0.06):
        if y < y_spring:
            face(steel, 0.15, y, y + 0.10, zc - half_w, zc + half_w)
    segs = 12
    for i in range(segs):
        a, b = math.pi * i / segs, math.pi * (i + 1) / segs

        def pt(t, r, d):
            return (x + side * d, y_spring + r * math.sin(t), zc + r * math.cos(t))

        tri = [(x + side * 0.08, y_spring, zc), pt(a, radius, 0.08), pt(b, radius, 0.08)]
        glazing.faces.new([glazing.verts.new(q) for q in (tri if side < 0 else tri[::-1])])
        arch_mesh = stone if i in (0, segs // 2 - 1, segs // 2, segs - 1) else brick
        add_beam_between(arch_mesh, pt(a, radius + 0.14, 0.16), pt(b, radius + 0.14, 0.16), 0.28, 0.28)


def sash_window(stone, steel, glazing, x, side, zc, y0, y1, half_w):
    def face(mesh, depth, lo, hi, a, b):
        x0, x1 = sorted([x, x + side * depth])
        box(mesh, x0, x1, lo, hi, a, b)

    face(stone, 0.20, y0 - 0.12, y0, zc - half_w - 0.12, zc + half_w + 0.12)
    face(stone, 0.20, y1, y1 + 0.18, zc - half_w - 0.12, zc + half_w + 0.12)
    face(glazing, 0.07, y0, y1, zc - half_w, zc + half_w)
    face(steel, 0.14, y0, y1, zc - 0.045, zc + 0.045)
    face(steel, 0.14, (y0 + y1) * 0.5 - 0.045, (y0 + y1) * 0.5 + 0.045, zc - half_w, zc + half_w)


def hipped_roof(mesh, x0, x1, z0, z1, y_eave, y_ridge, inset_x, inset_z):
    """Thick hipped roof prism from outer eave rectangle up to inner ridge rectangle."""
    rx0, rx1 = x0 + inset_x, x1 - inset_x
    rz0, rz1 = z0 + inset_z, z1 - inset_z
    e = [
        (x0, y_eave, z0),
        (x1, y_eave, z0),
        (x1, y_eave, z1),
        (x0, y_eave, z1),
    ]
    r = [
        (rx0, y_ridge, rz0),
        (rx1, y_ridge, rz0),
        (rx1, y_ridge, rz1),
        (rx0, y_ridge, rz1),
    ]
    for i in range(4):
        j = (i + 1) % 4
        panel(mesh, [e[i], e[j], r[j], r[i]])
    panel(mesh, [r[0], r[1], r[2], r[3]])
    panel(mesh, [e[3], e[2], e[1], e[0]])


def headhouse(brick, stone, steel, glazing, roof, copper, bronze):
    """Build the 2002 Albany-Rensselaer Neo-Classical headhouse (OSM way/86977282: x in [8.8, 38.4], z in [-34.0, +43.4])."""
    # Main rectangular 3-story brick-and-limestone headhouse block (x in [10.0, 37.8], z in [-28.5, +34.0])
    x0, x1 = 10.0, 37.8
    z0, z1 = -28.5, 34.0
    # Deep Indiana limestone foundation plinth plunging cleanly to -2.4 m
    box(stone, x0 - 0.25, x1 + 0.25, -2.4, 2.35, z0 - 0.25, z1 + 0.25)
    box(stone, x0 - 0.45, x1 + 0.45, 2.20, 2.55, z0 - 0.45, z1 + 0.45)
    # Main red-brick masonry body
    box(brick, x0, x1, 2.55, 12.15, z0, z1)
    # Limestone mid-level stringcourse & classical entablature cornice
    box(stone, x0 - 0.22, x1 + 0.22, 7.20, 7.52, z0 - 0.22, z1 + 0.22)
    box(stone, x0 - 0.24, x1 + 0.24, 11.85, 12.25, z0 - 0.24, z1 + 0.24)
    box(stone, x0 - 0.58, x1 + 0.58, 12.25, 12.88, z0 - 0.58, z1 + 0.58)

    # North and south stepped wings matching OSM way/86977282 footprint (z in [-34.0, -28.5] and [+34.0, +43.4])
    for wx0, wx1, wz0, wz1 in [
        (16.8, 30.2, -34.0, -28.4),   # North administrative / baggage wing
        (15.8, 33.0, 33.9, 43.4),     # South retail / waiting wing
    ]:
        box(stone, wx0 - 0.2, wx1 + 0.2, -2.4, 2.25, wz0 - 0.2, wz1 + 0.2)
        box(brick, wx0, wx1, 2.25, 9.85, wz0, wz1)
        box(stone, wx0 - 0.38, wx1 + 0.38, 9.85, 10.40, wz0 - 0.38, wz1 + 0.38)
        hipped_roof(roof, wx0 - 0.3, wx1 + 0.3, wz0 - 0.3, wz1 + 0.3, 10.40, 12.60, 4.0, 3.0)

    # Rhythmic Neo-Classical fenestration & limestone pilasters along BOTH trackside (west, -1) and East St (east, +1) facades
    for side, xw in [(-1, x0), (1, x1)]:
        for zc in (-22.0, -14.5, -7.0, 0.5, 8.0, 15.5, 23.0, 29.0):
            # Central 3 bays get monumental arched atrium windows; flanking bays get double-tier sash windows
            if -8.0 <= zc <= 16.0:
                arched_window(brick, stone, steel, glazing, xw, side, zc, 3.1, 8.6, 2.2, 2.2)
            else:
                sash_window(stone, steel, glazing, xw, side, zc, 3.1, 6.4, 1.35)
                sash_window(stone, steel, glazing, xw, side, zc, 8.1, 11.1, 1.35)
        for zp in (-26.0, -18.2, -10.8, -3.2, 4.2, 11.8, 19.2, 26.2, 32.0):
            px0, px1 = sorted([xw, xw + side * 0.28])
            box(stone, px0, px1, 2.55, 11.85, zp - 0.45, zp + 0.45)
            box(stone, px0, px1, 11.35, 11.85, zp - 0.58, zp + 0.58)

    # Steep hipped slate main roof (y = 12.88 .. 17.40 m)
    hipped_roof(roof, x0 - 0.65, x1 + 0.65, z0 - 0.65, z1 + 0.65, 12.88, 17.40, 9.5, 10.5)

    # Iconic central glazed clerestory cupola / atrium lantern (copper-verdigris trim + vaulted monitor)
    cx0, cx1 = 18.0, 29.8
    cz0, cz1 = -10.5, 16.5
    box(stone, cx0 - 0.25, cx1 + 0.25, 16.4, 17.75, cz0 - 0.25, cz1 + 0.25)
    box(glazing, cx0, cx1, 17.75, 20.15, cz0, cz1)
    for zp in range(-10, 17, 3):
        box(copper, cx0 - 0.14, cx0 + 0.14, 17.75, 20.25, zp - 0.11, zp + 0.11)
        box(copper, cx1 - 0.14, cx1 + 0.14, 17.75, 20.25, zp - 0.11, zp + 0.11)
    box(copper, cx0 - 0.35, cx1 + 0.35, 20.15, 20.55, cz0 - 0.35, cz1 + 0.35)
    hipped_roof(copper, cx0 - 0.35, cx1 + 0.35, cz0 - 0.35, cz1 + 0.35, 20.55, 22.85, 4.5, 5.5)

    # Projecting East Street entrance portico & bronze doors (x = 37.8 .. 41.8, z in [-5.5, +11.5])
    box(stone, 37.6, 41.4, -2.4, 11.8, -5.5, 11.5)
    box(stone, 37.4, 41.8, 11.8, 12.5, -6.0, 12.0)
    hipped_roof(copper, 37.4, 41.8, -6.0, 12.0, 12.5, 14.9, 2.0, 3.5)
    box(glazing, 41.35, 41.55, 0.2, 8.8, -3.6, 9.6)
    for zp in (-3.6, -1.2, 1.2, 3.6, 6.0, 8.4, 9.6):
        box(bronze, 41.40, 41.68, 0.2, 8.9, zp - 0.09, zp + 0.09)
    for y in (0.2, 3.2, 6.0, 8.8):
        box(bronze, 41.40, 41.66, y, y + 0.12, -3.6, 9.6)
    # East Street vehicular drop-off canopy
    box(steel, 41.4, 45.2, 4.35, 4.72, -6.5, 12.5)
    for zp in (-5.5, 0.5, 6.5, 11.5):
        box(stone, 44.5, 45.1, -1.8, 4.35, zp - 0.30, zp + 0.30)

    # Trackside west concourse lobby apron (x in [8.4, 10.2], z in [-16.0, +24.0])
    box(stone, 8.4, 10.2, -2.4, 2.35, -16.0, 24.0)
    box(glazing, 8.5, 10.1, 2.35, 8.2, -14.5, 22.5)
    box(stone, 8.2, 10.3, 8.2, 8.75, -16.2, 24.2)
    box(copper, 8.3, 10.2, 8.75, 9.10, -16.0, 24.0)

    # Elevated Enclosed Steel-and-Glass Pedestrian Skybridge (matching OSM way/86977282 overpass at z in [-34.5, -14.5])
    # Centered at z = -24.5, width 6.4 m (z in [-27.7, -21.3]), spanning from headhouse (x=+10.2) across all 4 tracks to West Island (x=-21.6).
    # Underside strictly at y = 6.42 m (62 cm clearance above 5.80 m train kinematic envelope!).
    bx0, bx1 = -21.6, 10.4
    bz0, bz1 = -27.7, -21.3
    box(stone, bx0, bx1, 6.42, 6.86, bz0, bz1)
    box(copper, bx0 - 0.25, bx1 + 0.25, 9.95, 10.32, bz0 - 0.25, bz1 + 0.25)
    hipped_roof(copper, bx0 - 0.25, bx1 + 0.25, bz0 - 0.25, bz1 + 0.25, 10.32, 11.25, 1.5, 2.8)
    for bz in (bz0, bz1):
        box(brick, bx0, bx1, 6.86, 7.55, bz - 0.12, bz + 0.12)
        box(glazing, bx0, bx1, 7.55, 9.72, bz - 0.06, bz + 0.06)
        box(steel, bx0, bx1, 9.72, 9.98, bz - 0.12, bz + 0.12)
    for x in range(-21, 11, 3):
        for bz in (bz0, bz1):
            box(steel, x - 0.10, x + 0.10, 6.86, 9.98, bz - 0.14, bz + 0.14)
        box(steel, x - 0.09, x + 0.09, 6.34, 6.46, bz0, bz1)
    # West end glazed wall of skybridge
    box(glazing, bx0 - 0.06, bx0 + 0.06, 7.55, 9.72, bz0, bz1)
    box(brick, bx0 - 0.12, bx0 + 0.12, 6.86, 7.55, bz0, bz1)

    # Platform elevator & escalator vertical enclosures strictly inside East & West island bounds (zero track clearance violations!)
    # East island x in [-7.08, -1.68] -> tower x in [-6.0, -2.7] (clears Track 1 [-1.62,+1.62] and Track 2 [-10.38,-7.14])
    # West island x in [-22.50, -16.80] -> tower x in [-21.4, -17.9]
    for px0, px1 in [(-6.0, -2.7), (-21.4, -17.9)]:
        box(stone, px0, px1, 0.96, 1.65, bz0 - 0.2, bz1 + 0.2)
        box(steel, px0, px1, 1.65, 6.44, bz0 - 0.1, bz1 + 0.1)
        box(glazing, px0 + 0.14, px1 - 0.14, 1.75, 6.20, bz0 - 0.15, bz1 + 0.15)
        # Escalator/stair leg descending south from skybridge onto island platform
        box(steel, px0 + 0.25, px1 - 0.25, 0.96, 2.25, bz1, bz1 + 7.2)
        box(glazing, px0 + 0.35, px1 - 0.35, 1.60, 4.20, bz1, bz1 + 6.4)


def build(out):
    reset_scene()
    root = make_group('AlbanyRensselaer')
    mats = get_station_materials()
    mats['alb_brick'] = make_pbr_material('alb_brick', '#8c4334', roughness=0.88)
    mats['alb_limestone'] = make_pbr_material('alb_limestone', '#cfc6b4', roughness=0.84)
    mats['alb_copper'] = make_pbr_material('alb_copper', '#4d6b61', roughness=0.58, metallic=0.32)
    mats['alb_glass'] = make_pbr_material('alb_glass', '#304958', roughness=0.22, metallic=0.24, double_sided=True)
    mats['alb_bronze'] = make_pbr_material('alb_bronze', '#4a3728', roughness=0.42, metallic=0.56)
    names = [
        'alb_brick',
        'alb_limestone',
        'iron_dark',
        'alb_glass',
        'roof_slate',
        'alb_copper',
        'alb_bronze',
        'asphalt_platform',
        'safety_tactile',
    ]
    meshes = [bmesh.new() for _ in names]
    brick, stone, steel, glazing, roof, copper, bronze, paving, edge = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    headhouse(brick, stone, steel, glazing, roof, copper, bronze)
    assert min(v.co.y for v in stone.verts) <= -1.0, 'Headhouse foundation must anchor below terrace'

    boxes = [
        dict(name='headhouse', leftMin=8.0, leftMax=45.6, alongMin=-35.0, alongMax=44.5),
        dict(name='skybridge', leftMin=-22.5, leftMax=10.5, alongMin=-29.0, alongMax=-13.5),
    ]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(
            dict(
                name=f'platform{i}',
                leftMin=a,
                leftMax=b,
                alongMin=start,
                alongMax=end,
                role='player' if i == 0 else 'island',
            )
        )
        add_platform_deck(paving, stone, edge, a, b, start, end, ('neg', 'pos'), ramp_z0=False)
        mid = (a + b) * 0.5
        # Standing-seam pitched platform canopies matching OSM way/238317551..238317554, breaking cleanly at the skybridge
        for lo, hi in [(-102.0, -30.0), (-11.5, 43.5)]:
            if hi - lo < 10.0:
                continue
            # Pitched standing-seam canopy roof with copper/greenish-grey fascia trim
            hipped_roof(copper, a + 0.18, b - 0.18, lo, hi, 5.18, 5.76, 1.8, 1.6)
            for x in (a + 0.18, b - 0.18):
                box(steel, x - 0.07, x + 0.07, 4.98, 5.26, lo, hi)
            bays = max(1, math.ceil((hi - lo) / 10.5))
            for j in range(bays):
                z = lo + (j + 0.5) * (hi - lo) / bays
                box(steel, mid - 0.13, mid + 0.13, 0.96, 5.18, z - 0.13, z + 0.13)
                box(steel, a + 0.28, b - 0.28, 5.00, 5.20, z - 0.09, z + 0.09)
                if j % 3 == 1:
                    v0 = len(steel.verts)
                    add_slatted_bench(steel, mid + 0.58, z + 2.8)
                    steel.verts.ensure_lookup_table()
                    assert abs(min(steel.verts[k].co.y for k in range(v0, len(steel.verts))) - 0.96) < 0.001

    # Photo-backed Amtrak Albany-Rensselaer hanging nameplates under pitched canopies (clear of skybridge [-30, -11.5])
    for sz in (-90.0, -64.0, -40.0, 2.0, 22.0, 36.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -3.35, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.24, facing='x')
    for sz in (-72.0, -40.0, 12.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -18.50, 3.25, sz, width=2.45, height=0.60, rod_top_y=5.24, facing='x')
    for sz in (-52.0, -2.0, 28.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -4.38, 3.68, sz, width=2.35, height=0.58, rod_top_y=5.42, facing='z')

    create_tier2_sockets(
        root,
        dict(
            platforms=boxes[2:],
            excludeBoxes=boxes,
            heroBoundsLocal=dict(alongMinM=-166, alongMaxM=48, leftMinM=-24, leftMaxM=46),
        ),
    )
    roles = {
        'alb_limestone': 'concrete_arch_headhouse_plinth_and_decks',
        'iron_dark': 'iron_dark_columns_benches_and_mullions',
    }
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(roles.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], root, uv_mode='keep')
    export_glb(out, merge_by_material=False)


if __name__ == '__main__':
    build(sys.argv[sys.argv.index('--') + 1])
