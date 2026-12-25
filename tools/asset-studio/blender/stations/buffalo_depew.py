"""Buffalo-Depew — 1979 Amtrak Standard Stations Program Type 300B modernist red-brown brick & bronze-steel terminal."""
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

# Odd station (index 155, platformSideInGame === 'left' / +1):
#   +Z = along (eastbound toward Batavia / Rochester), +X = left (north), -X = right (south toward Dick Rd & Buffalo-Depew headhouse).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (odd station): x in [-5.82, -2.58] (-4.20 +/- 1.62), y in [0.05, 5.80].
#   North player platform (platform0): x in [+1.68, +7.20], z in [-158.0, +58.0] (clears Track 1).
#   South headhouse platform (platform1): x in [-11.80, -6.00], z in [-96.0, +115.0] (clears Track 2).
#   Buffalo-Depew Amtrak headhouse aligns directly to OSM way/93551693:
#     - Main modernist brick & bronze-fascia terminal: x in [-33.4, -17.3], z in [-15.5, +17.7]
#     - Covered south breezeway (OSM way/1118164305):  x in [-17.3, -11.2], z in [-2.2, +4.2]
#     - Enclosed glazed concourse skybridge over Tracks 1 & 2 (y_soffit = 6.50 m >= 5.80 m)
PLATFORMS = [
    (1.68, 7.20, -158.0, 58.0),
    (-11.80, -6.00, -96.0, 115.0),
]


def headhouse(stone, brick, steel, glazing, roof):
    """Build the 1979 Amtrak Standard Stations Program Type 300B Buffalo-Depew terminal."""
    # 1. Main headhouse footprint aligned to OSM way/93551693 (x in [-33.4, -17.3], z in [-15.5, +17.7])
    x0, x1 = -33.4, -17.3
    z0, z1 = -15.5, 17.7
    zm = 0.5 * (z0 + z1)  # +1.1

    # Deep limestone/concrete foundation plinth plunging to -2.4 m for sloping grade safety
    box(stone, x0 - 0.5, x1 + 0.5, -2.4, 0.96, z0 - 0.5, z1 + 0.5)
    # South parking-lot apron curb & entry terrace steps
    box(stone, x0 - 5.2, x0 - 0.4, -2.4, 0.96, zm - 10.5, zm + 10.5)
    # North breezeway terrace plinth linking headhouse to south platform
    box(stone, x1 + 0.4, -11.75, -2.4, 0.96, -12.0, 14.0)

    # Core modernist red-brown brick masonry walls (y = 0.96..4.85 m)
    box(brick, x0 + 0.35, x1 - 0.35, 0.96, 4.85, z0 + 0.35, z1 - 0.35)
    # End brick shear-wall pavilions (ticket/baggage east wing & mechanical west wing)
    box(brick, x0, x1, 0.96, 5.05, z0, z0 + 6.8)
    box(brick, x0, x1, 0.96, 5.05, z1 - 6.8, z1)

    # Recessed full-height waiting-room curtain-wall glazing on both track (+X) & street (-X) facades
    bay_z = (-8.2, -4.4, -0.6, 3.2, 7.0)
    for xw, side in [(x0 + 0.20, -1.0), (x1 - 0.20, 1.0)]:
        gx0, gx1 = sorted([xw, xw + side * 0.20])
        mx0, mx1 = sorted([xw, xw + side * 0.32])
        # Continuous glazed lobby band (z in [-8.6, +10.6], y in [1.35, 4.55])
        box(glazing, gx0, gx1, 1.35, 4.55, -8.5, 10.5)
        # Sill plinth & transom bar
        box(stone, mx0, mx1, 0.96, 1.38, -8.7, 10.7)
        box(steel, mx0, mx1, 3.45, 3.65, -8.6, 10.6)
        box(steel, mx0, mx1, 4.45, 4.70, -8.6, 10.6)
        # Vertical bronze-anodized mullions + brick piers framing the glazed waiting hall
        for zb in (-8.5, -4.7, -0.9, 2.9, 6.7, 10.5):
            box(steel, mx0, mx1, 1.35, 4.65, zb - 0.14, zb + 0.14)
        for zb in (-6.6, -2.8, 1.0, 4.8, 8.6):
            box(steel, mx0, mx1, 1.35, 4.65, zb - 0.06, zb + 0.06)

    # Signature 1979 Amtrak deep cantilevered dark-bronze fascia flat roof overhang
    box(steel, x0 - 2.4, x1 + 2.4, 4.70, 5.75, z0 - 2.0, z1 + 2.0)
    box(roof, x0 - 2.2, x1 + 2.2, 5.75, 6.25, z0 - 1.8, z1 + 1.8)
    # Recessed dark soffit under cantilevered eave
    box(stone, x0 - 2.1, x1 + 2.1, 4.58, 4.72, z0 - 1.7, z1 + 1.7)

    # Raised central clerestory daylight monitor over the waiting concourse (y = 6.25..8.35 m)
    cx0, cx1 = x0 + 3.2, x1 - 3.2
    cz0, cz1 = -10.5, 12.5
    box(brick, cx0, cx1, 6.20, 6.65, cz0, cz1)
    # Clerestory ribbon windows all around
    box(glazing, cx0 - 0.08, cx0 + 0.08, 6.65, 7.75, cz0 + 0.5, cz1 - 0.5)
    box(glazing, cx1 - 0.08, cx1 + 0.08, 6.65, 7.75, cz0 + 0.5, cz1 - 0.5)
    box(glazing, cx0 + 0.5, cx1 - 0.5, 6.65, 7.75, cz0 - 0.08, cz0 + 0.08)
    box(glazing, cx0 + 0.5, cx1 - 0.5, 6.65, 7.75, cz1 - 0.08, cz1 + 0.08)
    # Clerestory mullions
    for zp in (-9.0, -5.0, -1.0, 3.0, 7.0, 11.0):
        box(steel, cx0 - 0.14, cx0 + 0.14, 6.60, 7.80, zp - 0.08, zp + 0.08)
        box(steel, cx1 - 0.14, cx1 + 0.14, 6.60, 7.80, zp - 0.08, zp + 0.08)
    # Clerestory cantilevered bronze cap roof
    box(steel, cx0 - 0.9, cx1 + 0.9, 7.75, 8.20, cz0 - 0.9, cz1 + 0.9)
    box(roof, cx0 - 0.8, cx1 + 0.8, 8.20, 8.40, cz0 - 0.8, cz1 + 0.8)

    # South drop-off porte-cochere canopy (-X entrance plaza)
    box(steel, x0 - 6.8, x0 - 2.0, 4.10, 4.75, zm - 7.5, zm + 7.5)
    box(roof, x0 - 6.7, x0 - 2.1, 4.75, 4.92, zm - 7.4, zm + 7.4)
    for zp in (zm - 6.2, zm + 6.2):
        box(brick, x0 - 6.3, x0 - 5.4, 0.96, 4.15, zp - 0.45, zp + 0.45)

    # Covered south breezeway linking headhouse to south platform canopy (OSM way/1118164305)
    box(steel, x1 + 1.8, -11.2, 4.25, 4.75, -2.4, 4.4)
    box(roof, x1 + 1.9, -11.3, 4.75, 4.90, -2.3, 4.3)
    for zp in (-2.0, 4.0):
        for xp in (-14.8, -11.8):
            box(steel, xp - 0.14, xp + 0.14, 0.96, 4.30, zp - 0.14, zp + 0.14)


def skybridge_and_towers(stone, brick, steel, glazing, roof):
    """Enclosed glazed Amtrak pedestrian skybridge over Tracks 1 & 2 (y_soffit = 6.55 m >= 5.80 m)."""
    # South elevator/stair tower (x in [-16.6, -11.4], z in [-5.0, +6.2] — completely outside Track 2)
    box(stone, -16.7, -11.3, -2.4, 0.96, -5.2, 6.4)
    box(brick, -16.6, -11.4, 0.96, 10.6, -5.0, 6.2)
    box(glazing, -11.45, -11.25, 1.4, 9.8, -3.6, 4.8)
    box(steel, -16.9, -11.1, 10.55, 11.10, -5.3, 6.5)
    box(roof, -16.8, -11.2, 11.10, 11.30, -5.2, 6.4)

    # North player-platform elevator/stair tower (x in [+3.4, +7.2], z in [-4.8, +6.0] — clears Track 1 & 1.7 m platform front)
    box(stone, 3.3, 7.3, -2.4, 0.96, -5.0, 6.2)
    box(brick, 3.5, 7.1, 0.96, 10.6, -4.8, 6.0)
    box(glazing, 3.35, 3.55, 1.4, 9.8, -3.4, 4.6)
    box(glazing, 7.05, 7.25, 1.4, 9.8, -3.4, 4.6)
    box(steel, 3.2, 7.4, 10.55, 11.10, -5.1, 6.3)
    box(roof, 3.3, 7.3, 11.10, 11.30, -5.0, 6.2)

    # Elevated glazed concourse bridge spanning x in [-11.5, +3.6], z in [-3.4, +4.4], y_soffit = 6.55 m
    bx0, bx1 = -11.5, 3.6
    bz0, bz1 = -3.4, 4.4
    box(steel, bx0, bx1, 6.55, 7.05, bz0, bz1)
    box(steel, bx0, bx1, 9.95, 10.50, bz0 - 0.3, bz1 + 0.3)
    box(roof, bx0, bx1, 10.50, 10.68, bz0 - 0.2, bz1 + 0.2)
    # Full-length curtain-wall glazing on east (+Z) and west (-Z) elevations of bridge
    box(glazing, bx0 + 0.3, bx1 - 0.3, 7.05, 9.95, bz0, bz0 + 0.16)
    box(glazing, bx0 + 0.3, bx1 - 0.3, 7.05, 9.95, bz1 - 0.16, bz1)
    for xb in (-10.0, -7.2, -4.4, -1.6, 1.2, 3.2):
        box(steel, xb - 0.12, xb + 0.12, 7.05, 9.95, bz0 - 0.06, bz0 + 0.22)
        box(steel, xb - 0.12, xb + 0.12, 7.05, 9.95, bz1 - 0.22, bz1 + 0.06)


def canopies(steel, roof, glazing):
    """Matching dark-bronze steel cantilevered Amtrak canopies on north player platform & south platform."""
    # North player platform canopy: x in [+2.30, +7.00], z in [-142.0, +46.0], skipping tower box z in [-5.2, +6.4]
    for z0, z1 in ((-142.0, -5.2), (6.4, 46.0)):
        box(steel, 2.30, 7.00, 4.40, 4.88, z0, z1)
        box(roof, 2.38, 6.92, 4.88, 5.02, z0 + 0.05, z1 - 0.05)
        # Longitudinal spine girder & bronze-steel columns at x = 5.15 m
        box(steel, 4.95, 5.35, 4.10, 4.45, z0 + 0.5, z1 - 0.5)
        n_bays = max(1, int(round((z1 - z0) / 12.0)))
        for i in range(n_bays + 1):
            zp = z0 + (z1 - z0) * (i / n_bays)
            if i == 0:
                zp += 1.4
            elif i == n_bays:
                zp -= 1.4
            box(steel, 5.00, 5.30, 0.96, 4.42, zp - 0.15, zp + 0.15)
            # Tapered cantilever cross-ribs
            add_beam_between(steel, (2.45, 4.38, zp), (5.15, 4.22, zp), 0.14, 0.20)
            add_beam_between(steel, (5.15, 4.22, zp), (6.85, 4.38, zp), 0.14, 0.20)

    # South headhouse platform canopy (matching OSM way/1118164305 & way/1118164307): x in [-11.40, -6.30]
    for z0, z1 in ((-64.0, -5.2), (6.4, 44.0), (62.0, 110.0)):
        box(steel, -11.40, -6.30, 4.40, 4.88, z0, z1)
        box(roof, -11.32, -6.38, 4.88, 5.02, z0 + 0.05, z1 - 0.05)
        box(steel, -9.25, -8.85, 4.10, 4.45, z0 + 0.5, z1 - 0.5)
        n_bays = max(1, int(round((z1 - z0) / 12.0)))
        for i in range(n_bays + 1):
            zp = z0 + (z1 - z0) * (i / n_bays)
            if i == 0:
                zp += 1.4
            elif i == n_bays:
                zp -= 1.4
            box(steel, -9.20, -8.90, 0.96, 4.42, zp - 0.15, zp + 0.15)


def furniture(bm_bench, bm_shelter_frame, bm_shelter_glass):
    """Slatted benches and glazed Amtrak passenger wind-shelters seated strictly at y = 0.96 m."""
    # North player platform benches (x = 5.45 m)
    for zp in (-126.0, -102.0, -78.0, -54.0, -28.0, 18.0, 36.0):
        add_slatted_bench(bm_bench, 5.45, zp)
    # South platform benches (x = -9.45 m)
    for zp in (-48.0, -24.0, 22.0, 82.0):
        add_slatted_bench(bm_bench, -9.45, zp)

    # Glazed heated wind-shelters on north player platform (seated at y = 0.96 m)
    for zc in (-90.0, -40.0, 28.0):
        x0, x1 = 4.55, 6.45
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
    root = make_group("BuffaloDepewStation")
    mats = get_station_materials()
    mats["depew_stone"] = make_pbr_material("depew_stone", "#cfc8bc", roughness=0.84)
    mats["depew_brick"] = make_pbr_material("depew_brick", "#8c4a38", roughness=0.86)
    mats["depew_bronze"] = make_pbr_material("depew_bronze", "#3d332c", roughness=0.46, metallic=0.68)
    mats["depew_glass"] = make_pbr_material("depew_glass", "#2b4656", roughness=0.20, metallic=0.26, double_sided=True)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_stone = bmesh.new()
    bm_brick = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()
    bm_bench = bmesh.new()
    bm_sh_frame = bmesh.new()
    bm_sh_glass = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # North player platform (track 1 on -X side -> tactile on "neg"); south platform (track 2 on +X side -> tactile on "pos")
    add_platform_deck(bm_plat, bm_stone, bm_tact, 1.68, 7.20, -158.0, 58.0, ("neg",), ramp_z0=False)
    add_platform_deck(bm_plat, bm_stone, bm_tact, -11.80, -6.00, -96.0, 115.0, ("pos",), ramp_z0=False)

    headhouse(bm_stone, bm_brick, bm_steel, bm_glass, bm_roof)
    skybridge_and_towers(bm_stone, bm_brick, bm_steel, bm_glass, bm_roof)
    canopies(bm_steel, bm_roof, bm_glass)
    furniture(bm_bench, bm_sh_frame, bm_glass)

    # Photo-backed Amtrak Buffalo-Depew hanging nameplates (strictly clear of columns at x=5.15, towers, and shelters)
    for sz in (-116.0, -68.0, -22.0, 16.0, 38.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, 3.65, 3.15, sz, width=2.40, height=0.60, rod_top_y=4.44, facing='x')
    for sz in (-46.0, -18.0, 22.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, -7.60, 3.15, sz, width=2.40, height=0.60, rod_top_y=4.44, facing='x')
    for sz in (-54.0, -14.0, 34.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, 3.65, 3.42, sz, width=2.25, height=0.56, rod_top_y=4.44, facing='z')

    assert min(v.co.y for v in bm_stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("concrete_arch_headhouse_plinth_and_decks", bm_stone, mats["depew_stone"], root, uv_scale=1.0)
    finish_bm_mesh("depew_brick", bm_brick, mats["depew_brick"], root, uv_scale=1.0)
    finish_bm_mesh("iron_dark_canopies_and_mullions", bm_steel, mats["depew_bronze"], root, uv_scale=1.0)
    finish_bm_mesh("depew_glass", bm_glass, mats["depew_glass"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("platform_shelter_frame", bm_sh_frame, mats["depew_bronze"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.20, alongMin=-158.0, alongMax=58.0, role="player"),
        dict(name="platform1", leftMin=-11.80, leftMax=-6.00, alongMin=-96.0, alongMax=115.0, role="side"),
    ]
    exclude_boxes = [
        dict(name="depew_headhouse", alongMin=-17.0, alongMax=19.0, leftMin=-35.0, leftMax=-16.5),
        dict(name="depew_south_canopies", alongMin=-66.0, alongMax=236.0, leftMin=-12.5, leftMax=-2.5),
        dict(name="platform0", alongMin=-160.0, alongMax=60.0, leftMin=1.65, leftMax=7.8),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-160, alongMaxM=116, leftMinM=-36, leftMaxM=8),
        ),
    )

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
