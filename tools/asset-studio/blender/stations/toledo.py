"""Toledo Martin Luther King Jr. Plaza (Central Union Terminal, 1950) — Streamline Moderne buff-brick & glass-block depot."""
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

# Even station (index 152, platformSideInGame === 'right' / -1):
#   +Z = along (eastbound toward Maumee River / Sandusky Bay / Cleveland),
#   +X = left (north toward MLK Jr. Plaza terminal headhouse, Swan Creek & Downtown Toledo),
#   -X = right (south).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (even station): x in [-10.38, -7.14] (-8.76 +/- 1.62), S-curving toward -4.20 for z > +55 m.
#   South player island platform (platform0): x in [-7.08, -1.68], z in [-152.0, +48.0] (terminates before S-curve).
#   North station-side platform (platform1):  x in [+1.70, +7.80], z in [-154.0, +90.0] (clears Track 1).
#   MLK Jr. Plaza headhouse & trackside wing stand on +X north side (x in [+14.0, +47.5], z in [-34.0, +46.0]),
#   connected by the iconic 1950 barrel-vaulted glass-block concourse skybridge spanning above Track 1 & 2 at y = 6.60..11.50 m
#   (strictly above the 5.80 m train clearance envelope).
PLATFORMS = [
    (-7.08, -1.68, -152.0, 48.0),
    (1.70, 7.80, -154.0, 90.0),
]


def add_curved_bracket(bm, x_col, x_tip, y_bot, y_top, z, thick=0.14):
    """Streamline Moderne haunched curved-bracket canopy arm (verified against AmtrakToledo1/2.JPG)."""
    xm = 0.5 * (x_col + x_tip)
    ym = y_bot + 0.68 * (y_top - y_bot)
    add_beam_between(bm, (x_col, y_top, z), (x_tip, y_top + 0.14, z), thick, 0.20)
    add_beam_between(bm, (x_col, y_bot, z), (xm, ym, z), thick, 0.16)
    add_beam_between(bm, (xm, ym, z), (x_tip, y_top + 0.08, z), thick, 0.14)


def headhouse_and_concourse(stone, buff_brick, glass_block, verdigris, dark_glass, vault_roof):
    """Build 1950 Streamline Moderne Toledo Martin Luther King Jr. Plaza (Central Union Terminal)."""
    # 1. Deep limestone foundation plinths plunging to -2.4 m under headhouse, trackside wing & stair towers
    box(stone, 13.4, 48.2, -2.4, 1.05, -35.0, 47.0)
    box(stone, 7.75, 14.2, -2.4, 0.96, -120.0, 62.0)

    # 2. Main 4-story Streamline Moderne buff-brick terminal block (x in [18.0, 47.5], z in [-34.0, +46.0])
    x0, x1 = 18.0, 47.5
    z0, z1 = -34.0, 46.0
    # Ground story buff brick + limestone water-table base (y = 1.05..4.60 m)
    box(buff_brick, x0, x1, 1.05, 4.60, z0, z1)
    box(stone, x0 - 0.25, x1 + 0.25, 0.96, 1.85, z0 - 0.25, z1 + 0.25)

    # Upper 3 stories with alternating buff-brick spandrel bands and continuous horizontal glass-block ribbons!
    # Verified directly from File:Martin Luther King Jr. Plaza.jpg & File:Toledo Amtrak station (1).png
    # Floor 2 spandrel + glass-block ribbon (y = 4.60..8.60 m)
    box(buff_brick, x0, x1, 4.60, 5.75, z0, z1)
    box(glass_block, x0 - 0.06, x1 + 0.06, 5.75, 8.35, z0 + 1.2, z1 - 1.2)
    box(buff_brick, x0, x1, 5.75, 8.35, z0, z0 + 1.2)
    box(buff_brick, x0, x1, 5.75, 8.35, z1 - 1.2, z1)
    # Floor 3 spandrel + glass-block ribbon (y = 8.35..12.50 m)
    box(buff_brick, x0, x1, 8.35, 9.75, z0, z1)
    box(glass_block, x0 - 0.06, x1 + 0.06, 9.75, 12.25, z0 + 1.2, z1 - 1.2)
    box(buff_brick, x0, x1, 9.75, 12.25, z0, z0 + 1.2)
    box(buff_brick, x0, x1, 9.75, 12.25, z1 - 1.2, z1)
    # Floor 4 spandrel + glass-block ribbon + limestone parapet coping (y = 12.25..16.80 m)
    box(buff_brick, x0, x1, 12.25, 13.60, z0, z1)
    box(glass_block, x0 - 0.06, x1 + 0.06, 13.60, 15.65, z0 + 1.2, z1 - 1.2)
    box(buff_brick, x0, x1, 13.60, 15.65, z0, z0 + 1.2)
    box(buff_brick, x0, x1, 13.60, 15.65, z1 - 1.2, z1)
    box(buff_brick, x0, x1, 15.65, 16.55, z0, z1)
    box(stone, x0 - 0.22, x1 + 0.22, 16.50, 16.90, z0 - 0.22, z1 + 0.22)
    box(vault_roof, x0 + 0.3, x1 - 0.3, 16.45, 16.75, z0 + 0.3, z1 - 0.3)

    # Inset clear rectangular windows punched cleanly along the glass-block ribbons on trackside (-X) and street (+X)
    for y_lo, y_hi in ((6.10, 7.65), (10.05, 11.60), (13.90, 15.20)):
        for zc in range(-28, 43, 6):
            box(dark_glass, x0 - 0.12, x0 - 0.03, y_lo, y_hi, zc - 1.35, zc + 1.35)
            box(dark_glass, x1 + 0.03, x1 + 0.12, y_lo, y_hi, zc - 1.35, zc + 1.35)
    # Ground-floor dark-framed doorways & waiting-room windows
    for zc in range(-26, 40, 8):
        box(dark_glass, x0 - 0.10, x0 + 0.05, 1.95, 3.85, zc - 1.8, zc + 1.8)
        box(dark_glass, x1 - 0.05, x1 + 0.10, 1.95, 3.85, zc - 1.8, zc + 1.8)

    # 3. Projecting Central Vertical Glass-Block Entry & Stair Tower (x in [14.2, 23.0], z in [-12.0, +6.0], y up to 17.8 m)
    box(buff_brick, 14.2, 18.6, 1.05, 17.65, -12.0, 6.0)
    box(stone, 14.0, 18.8, 17.60, 17.95, -12.2, 6.2)
    # Tall vertical glass-block mullions framing the concourse tower
    for zm in (-9.6, -6.2, 0.2, 3.6):
        box(glass_block, 14.12, 14.32, 4.80, 16.80, zm - 1.15, zm + 1.15)
    # Trackside low buff-brick baggage/service arcade wing (visible in Toledo Amtrak station (10).png!)
    box(buff_brick, 11.4, 18.2, 0.96, 6.40, -112.0, -34.0)
    box(buff_brick, 11.4, 18.2, 0.96, 6.40, 46.0, 66.0)
    box(stone, 11.2, 18.4, 6.35, 6.65, -112.2, -33.8)
    box(stone, 11.2, 18.4, 6.35, 6.65, 45.8, 66.2)
    for zc in (-96.0, -76.0, -56.0, 56.0):
        box(glass_block, 11.34, 11.54, 4.20, 5.85, zc - 6.0, zc + 6.0)
        box(dark_glass, 11.34, 11.50, 1.25, 3.55, zc - 2.2, zc + 2.2)

    # 4. Iconic 1950 Elevated Barrel-Vaulted Glass-Block Concourse Skybridge
    # Spans cleanly across Track 1 ([-1.62..+1.62]) and Track 2 ([-10.38..-7.14]) at y = 6.60..11.45 m (> 5.80 m clearance!)
    cx0, cx1 = -6.85, 14.60
    cz0, cz1 = -8.40, 2.40
    # Lower structural buff-brick & limestone fascia girder (y = 6.60..8.15 m)
    box(buff_brick, cx0, cx1, 6.60, 8.15, cz0, cz1)
    box(stone, cx0 - 0.15, cx1 + 0.15, 6.50, 6.82, cz0 - 0.15, cz1 + 0.15)
    # Continuous glass-block concourse wall band with inset square viewing windows (y = 8.15..9.85 m)
    box(glass_block, cx0 + 0.10, cx1 - 0.10, 8.15, 9.85, cz0 + 0.08, cz1 - 0.08)
    for xb in (-5.0, -1.8, 1.4, 4.6, 7.8, 11.0):
        box(dark_glass, xb - 0.65, xb + 0.65, 8.45, 9.50, cz0 - 0.04, cz0 + 0.12)
        box(dark_glass, xb - 0.65, xb + 0.65, 8.45, 9.50, cz1 - 0.12, cz1 + 0.04)
    # Segmented barrel-vault corrugated silver-grey metal roof (y = 9.85..11.45 m)
    vault_steps = 6
    half_z = 0.5 * (cz1 - cz0)
    z_mid = 0.5 * (cz0 + cz1)
    for k in range(vault_steps):
        a0 = math.pi * k / vault_steps
        a1 = math.pi * (k + 1) / vault_steps
        za = z_mid - half_z * math.cos(a0)
        zb = z_mid - half_z * math.cos(a1)
        ym = 9.85 + 1.55 * math.sin(0.5 * (a0 + a1))
        box(vault_roof, cx0 - 0.12, cx1 + 0.12, ym - 0.22, ym + 0.22, min(za, zb), max(za, zb))

    # Grounded concourse stair/elevator piers on platform0 (x in [-6.5, -2.6]) and platform1 (x in [+4.4, +7.6]) — strictly clear of tracks!
    box(buff_brick, -6.45, -2.75, 0.96, 6.65, -7.8, 1.8)
    box(glass_block, -6.52, -2.68, 3.60, 5.80, -6.5, 0.5)
    box(dark_glass, -2.80, -2.68, 1.05, 3.25, -4.8, -1.2)
    box(buff_brick, 4.65, 11.80, 0.96, 6.65, -8.2, 2.2)
    box(glass_block, 4.58, 11.86, 3.60, 5.80, -6.8, 0.8)
    box(dark_glass, 4.58, 4.72, 1.05, 3.25, -4.8, -1.2)

    # 5. Street-side & Plaza Verdigris/Seafoam-Green Porte-Cochere Canopies (+X plaza side, x in [47.5, 53.2])
    box(verdigris, 47.4, 52.8, 4.25, 4.70, -26.0, 38.0)
    for zp in range(-22, 36, 10):
        box(verdigris, 51.8, 52.3, 0.96, 4.30, zp - 0.22, zp + 0.22)
        add_curved_bracket(verdigris, 52.05, 47.6, 3.25, 4.30, zp)


def platform_canopies_and_lamps(verdigris, vault_roof, stone, white_lamp):
    """Authentic 1950 Toledo verdigris/seafoam-green curved-bracket steel butterfly canopies on both platforms."""
    # South player island platform0 canopy (x in [-6.55, -2.20], z in [-124.0, +42.0], split cleanly around concourse pier [-8.0..+2.0])
    for z0, z1, bays in ((-124.0, -8.0, 12), (2.0, 42.0, 4)):
        x0, x1, xc = -6.55, -2.20, -4.38
        box(verdigris, x0, x1, 4.28, 4.62, z0, z1)
        box(vault_roof, x0 + 0.08, x1 - 0.08, 4.62, 4.76, z0 + 0.05, z1 - 0.05)
        box(verdigris, xc - 0.16, xc + 0.16, 4.00, 4.32, z0 + 0.4, z1 - 0.4)
        for i in range(bays + 1):
            zp = z0 + (z1 - z0) * (i / bays)
            if i == 0:
                zp += 1.2
            elif i == bays:
                zp -= 1.2
            box(stone, xc - 0.28, xc + 0.28, 0.96, 1.52, zp - 0.28, zp + 0.28)
            box(verdigris, xc - 0.16, xc + 0.16, 1.52, 4.30, zp - 0.16, zp + 0.16)
            add_curved_bracket(verdigris, xc, x0 + 0.12, 3.25, 4.28, zp)
            add_curved_bracket(verdigris, xc, x1 - 0.12, 3.25, 4.28, zp)
            # Industrial warm pendant luminaire under soffit
            box(white_lamp, xc - 0.18, xc + 0.18, 3.82, 4.02, zp - 0.18, zp + 0.18)

    # North station-side platform1 canopy (x in [+2.25, +7.60], z in [-124.0, +72.0], split cleanly around concourse pier)
    for z0, z1, bays in ((-124.0, -8.2, 12), (2.2, 72.0, 7)):
        x0, x1, xc = 2.25, 7.60, 5.10
        box(verdigris, x0, x1, 4.28, 4.62, z0, z1)
        box(vault_roof, x0 + 0.08, x1 - 0.08, 4.62, 4.76, z0 + 0.05, z1 - 0.05)
        box(verdigris, xc - 0.16, xc + 0.16, 4.00, 4.32, z0 + 0.4, z1 - 0.4)
        for i in range(bays + 1):
            zp = z0 + (z1 - z0) * (i / bays)
            if i == 0:
                zp += 1.2
            elif i == bays:
                zp -= 1.2
            box(stone, xc - 0.28, xc + 0.28, 0.96, 1.52, zp - 0.28, zp + 0.28)
            box(verdigris, xc - 0.16, xc + 0.16, 1.52, 4.30, zp - 0.16, zp + 0.16)
            add_curved_bracket(verdigris, xc, x0 + 0.12, 3.25, 4.28, zp)
            add_curved_bracket(verdigris, xc, x1 - 0.12, 3.25, 4.28, zp)
            box(white_lamp, xc - 0.18, xc + 0.18, 3.82, 4.02, zp - 0.18, zp + 0.18)

    # Open-end platform lamp standards beyond canopies
    for xp, zs in ((-4.38, (-144.0, -134.0)), (5.10, (-144.0, -134.0, 82.0))):
        for zp in zs:
            box(stone, xp - 0.22, xp + 0.22, 0.96, 1.32, zp - 0.22, zp + 0.22)
            box(verdigris, xp - 0.09, xp + 0.09, 1.32, 4.35, zp - 0.09, zp + 0.09)
            box(white_lamp, xp - 0.20, xp + 0.20, 4.35, 4.75, zp - 0.20, zp + 0.20)


def furniture(bm_bench, bm_shelter_frame, bm_shelter_glass):
    """Slatted benches and glazed Amtrak passenger wind shelters seated strictly at y = 0.96 m."""
    for zp in (-110.0, -82.0, -52.0, -24.0, 18.0, 34.0):
        add_slatted_bench(bm_bench, -4.38, zp)
    for zp in (-104.0, -68.0, -34.0, 22.0, 52.0):
        add_slatted_bench(bm_bench, 5.10, zp)

    # Compact glazed Amtrak waiting shelters on island & north platforms (strictly at y = 0.96 m)
    for xc, zc in ((-4.38, -68.0), (5.10, -48.0), (5.10, 38.0)):
        x0, x1 = xc - 0.95, xc + 0.95
        z0, z1 = zc - 2.8, zc + 2.8
        box(bm_shelter_frame, x0, x1, 0.96, 1.04, z0, z1)
        box(bm_shelter_frame, x0, x1, 3.22, 3.38, z0, z1)
        for xp in (x0 + 0.08, x1 - 0.08):
            for zp in (z0 + 0.08, zc, z1 - 0.08):
                box(bm_shelter_frame, xp - 0.05, xp + 0.05, 0.96, 3.26, zp - 0.05, zp + 0.05)
        box(bm_shelter_glass, x0 + 0.10, x1 - 0.10, 1.04, 3.22, z0 + 0.04, z0 + 0.09)
        box(bm_shelter_glass, x0 + 0.10, x1 - 0.10, 1.04, 3.22, z1 - 0.09, z1 - 0.04)


def build(out: str):
    reset_scene()
    root = make_group("ToledoMLKPlazaStation")
    mats = get_station_materials()
    mats["tol_concrete"] = make_pbr_material("tol_concrete", "#c9c3b6", roughness=0.84)
    mats["tol_buff_brick"] = make_pbr_material("tol_buff_brick", "#cbb898", roughness=0.86)
    mats["tol_glass_block"] = make_pbr_material("tol_glass_block", "#8fa6ab", roughness=0.26, metallic=0.18, double_sided=True)
    mats["tol_verdigris"] = make_pbr_material("tol_verdigris", "#4b7b72", roughness=0.52, metallic=0.32)
    mats["tol_amtrak_blue"] = make_pbr_material("tol_amtrak_blue", "#0f56a3", roughness=0.46, metallic=0.22)
    mats["tol_vault_roof"] = make_pbr_material("tol_vault_roof", "#9ea4a8", roughness=0.56, metallic=0.38)
    mats["tol_dark_glass"] = make_pbr_material("tol_dark_glass", "#243a47", roughness=0.18, metallic=0.28, double_sided=True)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_stone = bmesh.new()
    bm_brick = bmesh.new()
    bm_gblock = bmesh.new()
    bm_verd = bmesh.new()
    bm_blue = bmesh.new()
    bm_roof = bmesh.new()
    bm_glass = bmesh.new()
    bm_bench = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Platform 0: south player island between Track 1 (+X) and Track 2 (-X) -> tactile on both edges
    add_platform_deck(bm_plat, bm_stone, bm_tact, -7.08, -1.68, -152.0, 48.0, ("pos", "neg"), ramp_z0=False)
    # Platform 1: north station-side platform beside Track 1 (-X edge)
    add_platform_deck(bm_plat, bm_stone, bm_tact, 1.70, 7.80, -154.0, 90.0, ("neg",), ramp_z0=False)

    headhouse_and_concourse(bm_stone, bm_brick, bm_gblock, bm_verd, bm_glass, bm_roof)
    platform_canopies_and_lamps(bm_verd, bm_roof, bm_stone, bm_gblock)
    furniture(bm_bench, bm_blue, bm_glass)

    # Photo-backed Amtrak "TOLEDO" double-sided hanging nameplates (mid-bays, clear of columns/shelters/concourse)
    # Both window-facing ('x') and cross-platform ('z') across forward and tail-first consist window spans!
    for sz in (-100.0, -60.0, -28.0, 16.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, -2.95, 3.15, sz, width=2.35, height=0.58, rod_top_y=4.32, facing='x')
    for sz in (-88.0, -38.0, 26.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, -4.38, 3.45, sz, width=2.25, height=0.56, rod_top_y=4.32, facing='z')
    for sz in (-100.0, -60.0, -22.0, 18.0, 56.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 3.35, 3.15, sz, width=2.35, height=0.58, rod_top_y=4.32, facing='x')
    for sz in (-80.0, -34.0, 28.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 4.90, 3.45, sz, width=2.25, height=0.56, rod_top_y=4.32, facing='z')

    assert min(v.co.y for v in bm_stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    # Exactly 11 draw calls (<= 12 budget cap!)
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("concrete_arch_headhouse_plinth_and_decks", bm_stone, mats["tol_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("toledo_buff_brick", bm_brick, mats["tol_buff_brick"], root, uv_scale=1.0)
    finish_bm_mesh("toledo_glass_block_and_lamps", bm_gblock, mats["tol_glass_block"], root, uv_scale=1.0)
    finish_bm_mesh("toledo_verdigris_canopies", bm_verd, mats["tol_verdigris"], root, uv_scale=1.0)
    finish_bm_mesh("platform_shelter_frame", bm_blue, mats["tol_amtrak_blue"], root, uv_scale=1.0)
    finish_bm_mesh("toledo_vault_roof", bm_roof, mats["tol_vault_roof"], root, uv_scale=1.0)
    finish_bm_mesh("toledo_dark_glass", bm_glass, mats["tol_dark_glass"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-152.0, alongMax=48.0, role="player"),
        dict(name="platform1", leftMin=1.70, leftMax=7.80, alongMin=-154.0, alongMax=90.0, role="station"),
    ]
    exclude_boxes = [
        dict(name="mlk_plaza_headhouse", alongMin=-40.0, alongMax=52.0, leftMin=12.5, leftMax=52.0),
        dict(name="platform0", alongMin=-154.0, alongMax=50.0, leftMin=-7.3, leftMax=-1.65),
        dict(name="platform1", alongMin=-156.0, alongMax=92.0, leftMin=1.65, leftMax=8.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=92, leftMinM=-8.2, leftMaxM=50),
        ),
    )

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
