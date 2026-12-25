"""Erie Union Station — 1927 Fellheimer & Wagner Art Deco buff-brick & Indiana-limestone terminal."""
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

# Even station (index 154, platformSideInGame === 'right' / -1):
#   +Z = along (eastbound toward North East / Buffalo-Depew), +X = left (north toward W 14th St, Downtown Erie & Lake Erie),
#   -X = right (south).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (even station): x in [-10.38, -7.14] (-8.76 +/- 1.62), S-curving toward -4.20 for z > +55 m.
#   South player island platform (platform0): x in [-7.08, -1.68], z in [-152.0, +48.0] (terminates before S-curve).
#   North station-side platform (platform1):  x in [+1.70, +7.80], z in [-154.0, +84.0] (clears Track 1, aligns OSM way/542275232).
#   Erie Union Station headhouse aligns directly to OSM way/841499506 (+X north side, completely clear of all tracks):
#     - Main 3-story Art Deco concourse pavilion: x in [+15.0, +46.5], z in [-12.5, +63.5]
#     - Projecting W 14th St Art Deco entry bay:  x in [+46.5, +50.2], z in [-8.2, +6.2]
#     - Long 2-story Art Deco west express wing:  x in [+18.8, +35.5], z in [-135.5, -12.5]
#     - Trackside covered arcade & concourse link: x in [+7.6, +15.2], z in [-10.0, +44.0]
PLATFORMS = [
    (-7.08, -1.68, -152.0, 48.0),
    (1.70, 7.80, -154.0, 84.0),
]


def headhouse(stone, brick, steel, glazing, terra, roof):
    """Build the 1927 Fellheimer & Wagner Art Deco Erie Union Station (way/841499506)."""
    # 1. Main 3-story Art Deco Concourse Pavilion (x in [+15.0, +46.5], z in [-12.5, +63.5])
    x0, x1 = 15.0, 46.5
    z0, z1 = -12.5, 63.5
    zm = 25.5

    # Deep Indiana-limestone foundation plinth plunging to -2.4 m
    box(stone, x0 - 0.5, x1 + 0.5, -2.4, 1.05, z0 - 0.5, z1 + 0.5)
    # Trackside terrace & W 14th St north plaza apron
    box(stone, 7.75, x0 + 0.2, -2.4, 0.96, -135.0, 64.0)
    box(stone, x1 - 0.2, 51.2, -2.4, 0.96, -12.0, 63.0)

    # Rusticated Indiana-limestone ground story (y = 0.96..5.25 m)
    box(stone, x0, x1, 0.96, 5.25, z0, z1)
    # Stone water-table belt course & molded stringcourse
    box(stone, x0 - 0.35, x1 + 0.35, 5.10, 5.65, z0 - 0.35, z1 + 0.35)

    # Upper 2nd & 3rd story Art Deco tan/buff brick shaft (y = 5.65..13.8 m)
    box(brick, x0 + 0.25, x1 - 0.25, 5.65, 13.80, z0 + 0.25, z1 - 0.25)

    # Stepped Art Deco terracotta & limestone geometric parapet + triangular frieze cornice (y = 13.8..16.2 m)
    box(stone, x0 - 0.35, x1 + 0.35, 13.65, 14.35, z0 - 0.35, z1 + 0.35)
    box(terra, x0 - 0.15, x1 + 0.15, 14.35, 15.35, z0 - 0.15, z1 + 0.15)
    box(stone, x0 - 0.25, x1 + 0.25, 15.35, 15.95, z0 - 0.25, z1 + 0.25)
    box(roof, x0 + 0.30, x1 - 0.30, 15.65, 16.05, z0 + 0.30, z1 - 0.30)

    # Central raised Art Deco hexagonal/stepped concourse rotunda crown (z in [+4.0, +46.0], x in [+20.0, +41.5])
    rx0, rx1, rz0, rz1 = 20.0, 41.5, 4.0, 46.0
    box(brick, rx0, rx1, 15.95, 17.85, rz0, rz1)
    box(stone, rx0 - 0.3, rx1 + 0.3, 17.85, 18.45, rz0 - 0.3, rz1 + 0.3)
    box(roof, rx0 + 0.2, rx1 - 0.2, 18.30, 18.65, rz0 + 0.2, rz1 - 0.2)
    # Clerestory daylight band on rotunda monitor
    box(glazing, rx0 - 0.08, rx0 + 0.08, 16.35, 17.55, rz0 + 2.5, rz1 - 2.5)
    box(glazing, rx1 - 0.08, rx1 + 0.08, 16.35, 17.55, rz0 + 2.5, rz1 - 2.5)

    # Tall vertical Art Deco fluted limestone pilasters & recessed bronze-mullioned glazed bays on track (-X) & street (+X) facades
    n_bays = 10
    bay_w = (z1 - z0 - 4.0) / n_bays
    for xw, side in ((x0, -1.0), (x1, 1.0)):
        px0, px1 = sorted([xw, xw + side * 0.55])
        gx0, gx1 = sorted([xw + side * 0.05, xw + side * 0.24])
        mx0, mx1 = sorted([xw + side * 0.05, xw + side * 0.36])
        for i in range(n_bays + 1):
            zp = z0 + 2.0 + i * bay_w
            # Full-height fluted limestone pilaster rising into stepped Art Deco parapet finial
            box(stone, px0, px1, 0.96, 15.85, zp - 0.58, zp + 0.58)
            box(terra, px0, px1, 15.85, 16.55, zp - 0.42, zp + 0.42)
            if i < n_bays:
                zb0, zb1 = zp + 0.72, zp + bay_w - 0.72
                zmid = 0.5 * (zb0 + zb1)
                # Ground-floor arched/tall station concourse window/doorway
                box(glazing, gx0, gx1, 1.45, 4.75, zb0 + 0.25, zb1 - 0.25)
                box(steel, mx0, mx1, 3.65, 3.85, zb0 + 0.20, zb1 - 0.20)
                # Upper 2-story vertical Art Deco window bay with bronze spandrel panel between floors
                box(glazing, gx0, gx1, 6.25, 13.05, zb0 + 0.20, zb1 - 0.20)
                box(steel, mx0, mx1, 9.20, 10.10, zb0 + 0.12, zb1 - 0.12)
                box(steel, mx0, mx1, 6.25, 13.05, zmid - 0.10, zmid + 0.10)
                # Geometric Art Deco triangular frieze chevron accents along cornice
                box(terra, px0, px1, 14.45, 15.20, zmid - 0.65, zmid + 0.65)

    # Projecting W 14th Street Art Deco Grand Entrance Pavilion (+X street front, z in [-8.2, +6.2], x in [+46.5, +50.2])
    box(stone, x1 - 0.2, 50.2, -2.4, 5.65, -8.2, 6.2)
    box(brick, x1 - 0.2, 49.9, 5.65, 14.60, -7.9, 5.9)
    box(stone, x1 - 0.2, 50.4, 14.60, 16.40, -8.4, 6.4)
    box(roof, x1, 49.8, 16.25, 16.55, -7.8, 5.8)
    # Recessed monumental triple-portal Art Deco entrance + cantilevered bronze marquee
    box(glazing, 50.05, 50.28, 1.10, 4.95, -5.8, 3.8)
    box(glazing, 49.85, 50.08, 6.40, 13.60, -5.6, 3.6)
    box(steel, 50.10, 53.60, 4.70, 5.45, -7.0, 5.0)
    box(roof, 50.15, 53.50, 5.45, 5.60, -6.9, 4.9)

    # 2. Long 2-story Art Deco West Express & Mail Wing (x in [+18.8, +35.5], z in [-135.5, -12.5])
    wx0, wx1 = 18.8, 35.5
    wz0, wz1 = -135.5, -12.5
    box(stone, wx0 - 0.4, wx1 + 0.4, -2.4, 1.05, wz0 - 0.4, wz1 + 0.4)
    box(stone, wx0, wx1, 0.96, 4.65, wz0, wz1)
    box(brick, wx0 + 0.2, wx1 - 0.2, 4.65, 9.85, wz0 + 0.2, wz1 - 0.2)
    box(stone, wx0 - 0.25, wx1 + 0.25, 9.75, 10.75, wz0 - 0.25, wz1 + 0.25)
    box(terra, wx0 - 0.10, wx1 + 0.10, 10.75, 11.25, wz0 - 0.10, wz1 + 0.10)
    box(roof, wx0 + 0.25, wx1 - 0.25, 10.95, 11.30, wz0 + 0.25, wz1 - 0.25)

    # West wing vertical pilasters & rhythm of express/office windows facing the tracks (-X) and street (+X)
    wn = 16
    wbw = (wz1 - wz0 - 3.0) / wn
    for xw, side in ((wx0, -1.0), (wx1, 1.0)):
        px0, px1 = sorted([xw, xw + side * 0.40])
        gx0, gx1 = sorted([xw + side * 0.04, xw + side * 0.20])
        for i in range(wn + 1):
            zp = wz0 + 1.5 + i * wbw
            box(stone, px0, px1, 0.96, 11.15, zp - 0.45, zp + 0.45)
            if i < wn:
                zb0, zb1 = zp + 0.65, zp + wbw - 0.65
                box(glazing, gx0, gx1, 1.75, 4.10, zb0 + 0.25, zb1 - 0.25)
                box(glazing, gx0, gx1, 5.45, 8.95, zb0 + 0.25, zb1 - 0.25)

    # 3. Covered Trackside Concourse Arcade linking Main Hall (-X = 15.0) to North Platform (+X = 7.8)
    box(steel, 7.6, 15.1, 4.45, 5.05, -10.0, 44.0)
    box(roof, 7.7, 15.0, 5.05, 5.20, -9.9, 43.9)
    for zp in (-8.0, 2.0, 12.0, 22.0, 32.0, 42.0):
        box(stone, 10.8, 11.5, 0.96, 4.50, zp - 0.35, zp + 0.35)


def canopies(steel, roof, stone):
    """Riveted Art Deco dark-iron butterfly/cantilevered Amtrak platform canopies on both platforms."""
    # South player island platform canopy (x in [-6.65, -2.15], z in [-142.0, +44.0], strictly clearing Tracks 1 & 2)
    for (x0, x1, xc, z0, z1) in (
        (-6.65, -2.15, -4.40, -142.0, 44.0),
        (2.35, 7.45, 5.10, -142.0, 68.0),
    ):
        box(steel, x0, x1, 4.45, 4.90, z0, z1)
        box(roof, x0 + 0.08, x1 - 0.08, 4.90, 5.06, z0 + 0.06, z1 - 0.06)
        # Longitudinal spine girder & riveted Art Deco steel columns
        box(steel, xc - 0.18, xc + 0.18, 4.12, 4.48, z0 + 0.6, z1 - 0.6)
        n_bays = max(1, int(round((z1 - z0) / 12.0)))
        for i in range(n_bays + 1):
            zp = z0 + (z1 - z0) * (i / n_bays)
            if i == 0:
                zp += 1.6
            elif i == n_bays:
                zp -= 1.6
            box(stone, xc - 0.24, xc + 0.24, 0.96, 1.48, zp - 0.24, zp + 0.24)
            box(steel, xc - 0.15, xc + 0.15, 1.48, 4.45, zp - 0.15, zp + 0.15)
            add_beam_between(steel, (x0 + 0.15, 4.42, zp), (xc, 4.18, zp), 0.14, 0.18)
            add_beam_between(steel, (xc, 4.18, zp), (x1 - 0.15, 4.42, zp), 0.14, 0.18)


def furniture(bm_bench, bm_shelter_frame, bm_shelter_glass):
    """Slatted benches and glazed Amtrak passenger shelters seated strictly at y = 0.96 m."""
    # South player island platform benches (x = -4.40 m)
    for zp in (-124.0, -98.0, -72.0, -46.0, -18.0, 14.0, 34.0):
        add_slatted_bench(bm_bench, -4.40, zp)
    # North station platform benches (x = +5.45 m)
    for zp in (-118.0, -82.0, -44.0, -14.0, 18.0, 48.0):
        add_slatted_bench(bm_bench, 5.45, zp)

    # Glazed wind-shelters on south player island platform (seated strictly at y = 0.96 m)
    for zc in (-84.0, -32.0, 24.0):
        x0, x1 = -5.40, -3.40
        z0, z1 = zc - 3.0, zc + 3.0
        box(bm_shelter_frame, x0, x1, 0.96, 1.04, z0, z1)
        box(bm_shelter_frame, x0, x1, 3.25, 3.42, z0, z1)
        for xp in (x0 + 0.08, x1 - 0.08):
            for zp in (z0 + 0.08, zc, z1 - 0.08):
                box(bm_shelter_frame, xp - 0.06, xp + 0.06, 0.96, 3.30, zp - 0.06, zp + 0.06)
        box(bm_shelter_glass, x0 + 0.04, x0 + 0.10, 1.04, 3.25, z0 + 0.12, z1 - 0.12)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z0 + 0.04, z0 + 0.10)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z1 - 0.10, z1 - 0.04)


def build(out: str):
    reset_scene()
    root = make_group("ErieUnionStation")
    mats = get_station_materials()
    mats["erie_limestone"] = make_pbr_material("erie_limestone", "#d3cab9", roughness=0.83)
    mats["erie_brick"] = make_pbr_material("erie_brick", "#c4a780", roughness=0.86)
    mats["erie_terra"] = make_pbr_material("erie_terra", "#b5956c", roughness=0.82)
    mats["erie_bronze"] = make_pbr_material("erie_bronze", "#36332f", roughness=0.45, metallic=0.68)
    mats["erie_glass"] = make_pbr_material("erie_glass", "#2b4656", roughness=0.20, metallic=0.26, double_sided=True)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_stone = bmesh.new()
    bm_brick = bmesh.new()
    bm_terra = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()
    bm_bench = bmesh.new()
    bm_sh_frame = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # South player island platform (between Track 1 on +X and Track 2 on -X -> tactile on both sides!)
    add_platform_deck(bm_plat, bm_stone, bm_tact, -7.08, -1.68, -152.0, 48.0, ("pos", "neg"), ramp_z0=False)
    # North station-side platform (Track 1 on -X side -> tactile on "neg")
    add_platform_deck(bm_plat, bm_stone, bm_tact, 1.70, 7.80, -154.0, 84.0, ("neg",), ramp_z0=False)

    headhouse(bm_stone, bm_brick, bm_steel, bm_glass, bm_terra, bm_roof)
    canopies(bm_steel, bm_roof, bm_stone)
    furniture(bm_bench, bm_sh_frame, bm_glass)

    # Photo-backed Amtrak Erie Union Station double-sided hanging nameplates (strictly mid-bay & clear of shelters)
    for sz in (-114.0, -62.0, -14.0, 10.0, 36.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, -3.45, 3.15, sz, width=2.40, height=0.60, rod_top_y=4.48, facing='x')
    for sz in (-96.0, -50.0, -14.0, 18.0, 48.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, 3.65, 3.15, sz, width=2.40, height=0.60, rod_top_y=4.48, facing='x')
    for sz in (-74.0, -22.0, 2.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_steel, -4.40, 3.45, sz, width=2.30, height=0.58, rod_top_y=4.48, facing='z')

    assert min(v.co.y for v in bm_stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("concrete_arch_headhouse_plinth_and_decks", bm_stone, mats["erie_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("erie_brick", bm_brick, mats["erie_brick"], root, uv_scale=1.0)
    finish_bm_mesh("erie_terracotta_frieze", bm_terra, mats["erie_terra"], root, uv_scale=1.0)
    finish_bm_mesh("iron_dark_canopies_and_mullions", bm_steel, mats["erie_bronze"], root, uv_scale=1.0)
    finish_bm_mesh("erie_glass", bm_glass, mats["erie_glass"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("platform_shelter_frame", bm_sh_frame, mats["erie_bronze"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-152.0, alongMax=48.0, role="player"),
        dict(name="platform1", leftMin=1.70, leftMax=7.80, alongMin=-154.0, alongMax=84.0, role="side"),
    ]
    exclude_boxes = [
        dict(name="union_station_east_hall", alongMin=-14.0, alongMax=66.0, leftMin=14.0, leftMax=52.0),
        dict(name="union_station_west_wing", alongMin=-138.0, alongMax=-12.0, leftMin=17.0, leftMax=43.0),
        dict(name="platform0", alongMin=-154.0, alongMax=50.0, leftMin=-7.2, leftMax=-1.65),
        dict(name="platform1", alongMin=-156.0, alongMax=86.0, leftMin=1.65, leftMax=8.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=86, leftMinM=-8, leftMaxM=52),
        ),
    )

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
