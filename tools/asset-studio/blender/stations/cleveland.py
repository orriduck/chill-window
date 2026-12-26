"""Cleveland Lakefront Station — 1977 Modernist reddish-brown masonry & Amtrak royal-blue fascia depot."""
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

# Odd station (index 153, platformSideInGame === 'left' / +1):
#   +Z = along (eastbound toward Collinwood / Ashtabula / Erie), +X = left (north toward Lakefront Station, Rock & Roll Hall of Fame & Lake Erie),
#   -X = right (south toward Downtown Cleveland skyline & Terminal Tower).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (odd station): x in [-5.82, -2.58] (-4.20 +/- 1.62), y in [0.05, 5.80].
#   North player side platform (platform0): x in [+1.68, +7.60], z in [-154.0, +168.0] (aligns OSM way/41020406, clears Track 1).
#   Cleveland Lakefront Station headhouse aligns directly to OSM way/131429481 (+X north side, completely clear of all tracks):
#     - Main reddish-brown split-face masonry pavilion: x in [+33.0, +56.6], z in [-23.8, +8.9]
#     - West entry & covered trackside walkway wing:    x in [+26.4, +33.4], z in [-16.4, +13.7]
#     - East drive-under exposed-truss porte-cochere:   x in [+36.1, +53.5], z in [+8.9, +23.8]
PLATFORMS = [
    (1.68, 7.60, -154.0, 168.0),
]


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.26, segs=8):
    """Low-poly octagonal cylindrical concrete/steel column seated cleanly between y0 and y1."""
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def headhouse(stone, brick, amtrak_blue, white_steel, glazing, roof):
    """Build the 1977 Modernist Cleveland Lakefront Station (OSM way/131429481, verified against Wikimedia photos)."""
    # 1. Foundation plinths plunging to -2.4 m under headhouse, walkway & porte-cochere plaza
    box(stone, 32.5, 57.0, -2.4, 0.96, -24.2, 9.4)
    box(stone, 26.0, 33.5, -2.4, 0.96, -16.8, 14.2)
    box(stone, 35.6, 54.0, -2.4, 0.96, 8.6, 24.4)

    # 2. Main single-story reddish-brown split-face masonry depot block
    # Main waiting hall: x in [33.0, 56.6], z in [-16.5, +8.9]
    box(brick, 33.0, 56.6, 0.96, 5.15, -16.5, 8.9)
    # West baggage & service wing: x in [44.8, 56.6], z in [-23.8, -16.5]
    box(brick, 44.8, 56.6, 0.96, 5.15, -23.8, -16.5)

    # Iconic bright Amtrak royal-blue metal parapet fascia band & crisp white roof coping
    box(amtrak_blue, 32.7, 56.9, 5.00, 5.62, -16.8, 9.2)
    box(amtrak_blue, 44.5, 56.9, 5.00, 5.62, -24.1, -16.4)
    box(white_steel, 32.65, 56.95, 5.62, 5.76, -16.85, 9.25)
    box(white_steel, 44.45, 56.95, 5.62, 5.76, -24.15, -16.35)
    box(roof, 33.1, 56.5, 5.45, 5.70, -16.4, 8.8)
    box(roof, 44.9, 56.5, 5.45, 5.70, -23.7, -16.4)

    # Recessed dark glazed waiting-room ribbon windows & doorways facing the tracks (-X = 33.0) and north (+X = 56.6)
    for zb0, zb1 in ((-14.5, -9.2), (-7.8, -2.4), (-1.0, 4.4), (5.2, 8.2)):
        box(glazing, 32.86, 33.06, 1.35, 4.15, zb0, zb1)
        box(white_steel, 32.82, 33.10, 4.12, 4.26, zb0 - 0.1, zb1 + 0.1)
        box(glazing, 56.54, 56.74, 1.85, 4.15, zb0, zb1)
    # Angled glazed clerestory recess above trackside entrance (visible in File:Cleveland Lakefront Amtrak.jpg!)
    box(glazing, 32.82, 33.12, 4.25, 5.00, -10.5, 5.5)

    # Central sawtooth / pyramidal skylight monitor on main roof (visible in 2021 overview photo!)
    sx0, sx1, sz0, sz1 = 40.2, 49.4, -7.8, 2.2
    box(white_steel, sx0 - 0.25, sx1 + 0.25, 5.65, 5.95, sz0 - 0.25, sz1 + 0.25)
    for k in range(5):
        za = sz0 + k * (sz1 - sz0) / 5.0
        zb = sz0 + (k + 1) * (sz1 - sz0) / 5.0
        zm = 0.5 * (za + zb)
        box(glazing, sx0, sx1, 5.95, 6.72, za + 0.12, zm)
        box(white_steel, sx0 - 0.08, sx1 + 0.08, 6.68, 6.82, zm - 0.08, zm + 0.08)
        box(roof, sx0, sx1, 5.95, 6.72, zm, zb - 0.12)

    # 3. Covered Trackside Passenger Walkway & West Entry Wing (white flat roof + Amtrak blue fascia + cylindrical columns)
    # Main trackside canopy: x in [29.2, 33.3], z in [-16.6, +13.7]
    box(white_steel, 29.2, 33.3, 3.85, 4.25, -16.6, 13.7)
    box(amtrak_blue, 29.05, 33.35, 3.92, 4.38, -16.75, 13.85)
    box(roof, 29.25, 33.25, 4.25, 4.40, -16.55, 13.65)
    # Projecting west covered walkway entrance (x in [26.4, 29.5], z in [-16.4, -12.2])
    box(white_steel, 26.4, 29.6, 3.85, 4.25, -16.4, -12.2)
    box(amtrak_blue, 26.25, 29.65, 3.92, 4.38, -16.55, -12.05)
    box(roof, 26.45, 29.55, 4.25, 4.40, -16.35, -12.25)
    for (cx, cz) in (
        (26.9, -15.8), (26.9, -12.8),
        (29.8, -15.8), (29.8, -10.5), (29.8, -5.0), (29.8, 0.5), (29.8, 6.0), (29.8, 12.8),
    ):
        add_cylinder_post(white_steel, cx, cz, 0.96, 3.88, r=0.26, segs=8)

    # 4. East Drive-Under Exposed-Truss Porte-Cochere (x in [36.1, 53.5], z in [+8.9, +23.8])
    px0, px1, pz0, pz1 = 36.1, 53.5, 8.9, 23.8
    box(white_steel, px0, px1, 4.82, 5.12, pz0, pz1)
    box(amtrak_blue, px0 - 0.18, px1 + 0.18, 4.88, 5.38, pz0 - 0.15, pz1 + 0.18)
    box(roof, px0 + 0.1, px1 - 0.1, 5.12, 5.35, pz0 + 0.1, pz1 - 0.1)
    # Exposed white structural steel space-frame trusses under porte-cochere (y = 3.95..4.82 m)
    for xp in (37.5, 41.2, 44.8, 48.5, 52.1):
        add_beam_between(white_steel, (xp, 4.02, pz0 + 0.6), (xp, 4.02, pz1 - 0.6), 0.16, 0.16)
        add_beam_between(white_steel, (xp, 4.78, pz0 + 0.6), (xp, 4.78, pz1 - 0.6), 0.16, 0.16)
        for i in range(6):
            za = pz0 + 0.6 + i * (pz1 - pz0 - 1.2) / 6.0
            zb = pz0 + 0.6 + (i + 1) * (pz1 - pz0 - 1.2) / 6.0
            if i % 2 == 0:
                add_beam_between(white_steel, (xp, 4.02, za), (xp, 4.78, zb), 0.10, 0.10)
            else:
                add_beam_between(white_steel, (xp, 4.78, za), (xp, 4.02, zb), 0.10, 0.10)
    for zp in (11.5, 16.4, 21.3):
        add_beam_between(white_steel, (px0 + 0.8, 4.02, zp), (px1 - 0.8, 4.02, zp), 0.16, 0.16)
    # Cylindrical concrete support columns of the porte-cochere
    for cx in (38.0, 51.6):
        for cz in (12.0, 21.8):
            add_cylinder_post(white_steel, cx, cz, 0.96, 4.05, r=0.32, segs=8)


def canopy_and_lamps(white_steel, amtrak_blue, roof, stone):
    """Amtrak royal-blue trimmed platform boarding canopy + iconic Cleveland Lakefront globe lamp posts."""
    # Modernist Amtrak platform canopy over central boarding zone (x in [+2.45, +7.35], z in [-122.0, +58.0])
    x0, x1, xc = 2.45, 7.35, 5.35
    z0, z1 = -122.0, 58.0
    box(white_steel, x0, x1, 4.35, 4.68, z0, z1)
    box(amtrak_blue, x0 - 0.08, x1 + 0.08, 4.42, 4.88, z0 - 0.08, z1 + 0.08)
    box(roof, x0 + 0.08, x1 - 0.08, 4.70, 4.86, z0 + 0.06, z1 - 0.06)
    box(white_steel, xc - 0.18, xc + 0.18, 4.06, 4.38, z0 + 0.6, z1 - 0.6)

    n_bays = 15  # 12.0 m bay pitch
    for i in range(n_bays + 1):
        zp = z0 + (z1 - z0) * (i / n_bays)
        if i == 0:
            zp += 1.6
        elif i == n_bays:
            zp -= 1.6
        box(stone, xc - 0.24, xc + 0.24, 0.96, 1.42, zp - 0.24, zp + 0.24)
        add_cylinder_post(white_steel, xc, zp, 1.42, 4.36, r=0.17, segs=8)
        add_beam_between(white_steel, (x0 + 0.16, 4.32, zp), (xc, 4.10, zp), 0.14, 0.16)
        add_beam_between(white_steel, (xc, 4.10, zp), (x1 - 0.16, 4.32, zp), 0.14, 0.16)

    # Iconic Cleveland Lakefront white cylindrical lamp posts with globe luminaires along the open platform ends!
    for zp in (-146.0, -134.0, 70.0, 86.0, 102.0, 118.0, 134.0, 150.0, 162.0):
        box(stone, 5.20, 5.70, 0.96, 1.32, zp - 0.25, zp + 0.25)
        add_cylinder_post(white_steel, 5.45, zp, 1.32, 4.45, r=0.13, segs=8)
        # Bright frosted luminaire globe head
        box(white_steel, 5.22, 5.68, 4.45, 4.92, zp - 0.23, zp + 0.23)


def furniture(bm_bench, bm_shelter_frame, bm_shelter_glass):
    """Slatted benches and glazed Amtrak passenger wind-shelters seated strictly at y = 0.96 m."""
    for zp in (-138.0, -108.0, -76.0, -48.0, -16.0, 14.0, 44.0, 78.0, 110.0):
        add_slatted_bench(bm_bench, 5.35, zp)

    for zc in (-90.0, -34.0, 26.0):
        x0, x1 = 4.35, 6.35
        z0, z1 = zc - 3.0, zc + 3.0
        box(bm_shelter_frame, x0, x1, 0.96, 1.04, z0, z1)
        box(bm_shelter_frame, x0, x1, 3.25, 3.42, z0, z1)
        for xp in (x0 + 0.08, x1 - 0.08):
            for zp in (z0 + 0.08, zc, z1 - 0.08):
                box(bm_shelter_frame, xp - 0.06, xp + 0.06, 0.96, 3.30, zp - 0.06, zp + 0.06)
        box(bm_shelter_glass, x1 - 0.10, x1 - 0.04, 1.04, 3.25, z0 + 0.12, z1 - 0.12)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z0 + 0.04, z0 + 0.10)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z1 - 0.10, z1 - 0.04)


def build(out: str):
    reset_scene()
    root = make_group("ClevelandLakefrontStation")
    mats = get_station_materials()
    mats["cle_concrete"] = make_pbr_material("cle_concrete", "#c6c1b8", roughness=0.84)
    mats["cle_brick"] = make_pbr_material("cle_brick", "#7b4534", roughness=0.87)
    mats["cle_amtrak_blue"] = make_pbr_material("cle_amtrak_blue", "#0f56a3", roughness=0.46, metallic=0.22)
    mats["cle_white_steel"] = make_pbr_material("cle_white_steel", "#e4e7ec", roughness=0.44, metallic=0.28)
    mats["cle_glass"] = make_pbr_material("cle_glass", "#243d4d", roughness=0.18, metallic=0.28, double_sided=True)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_stone = bmesh.new()
    bm_brick = bmesh.new()
    bm_blue = bmesh.new()
    bm_white = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()
    bm_bench = bmesh.new()
    bm_sh_frame = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # North player side platform (Track 1 on -X side -> yellow tactile on "neg")
    add_platform_deck(bm_plat, bm_stone, bm_tact, 1.68, 7.60, -154.0, 168.0, ("neg",), ramp_z0=False)

    headhouse(bm_stone, bm_brick, bm_blue, bm_white, bm_glass, bm_roof)
    canopy_and_lamps(bm_white, bm_blue, bm_roof, bm_stone)
    furniture(bm_bench, bm_sh_frame, bm_glass)

    # Photo-backed Amtrak "Cleveland, OH" double-sided hanging nameplates (strictly disjoint mid-bays, clear of columns & shelters)
    for sz in (-114.0, -66.0, -18.0, 6.0, 42.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 3.60, 3.15, sz, width=2.40, height=0.60, rod_top_y=4.38, facing='x')
    for sz in (-78.0, -6.0, 18.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 4.65, 3.45, sz, width=2.30, height=0.58, rod_top_y=4.38, facing='z')

    assert min(v.co.y for v in bm_stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("concrete_arch_headhouse_plinth_and_decks", bm_stone, mats["cle_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("cleveland_brick", bm_brick, mats["cle_brick"], root, uv_scale=1.0)
    finish_bm_mesh("cleveland_amtrak_blue", bm_blue, mats["cle_amtrak_blue"], root, uv_scale=1.0)
    finish_bm_mesh("cleveland_white_truss_and_columns", bm_white, mats["cle_white_steel"], root, uv_scale=1.0)
    finish_bm_mesh("cleveland_glass", bm_glass, mats["cle_glass"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("platform_shelter_frame", bm_sh_frame, mats["cle_amtrak_blue"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.60, alongMin=-154.0, alongMax=168.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="lakefront_headhouse", alongMin=-26.0, alongMax=26.0, leftMin=25.0, leftMax=58.0),
        dict(name="platform0", alongMin=-156.0, alongMax=170.0, leftMin=1.65, leftMax=8.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=170, leftMinM=1.65, leftMaxM=58),
        ),
    )

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
