"""Jackman Station (Jackman, ME) — 1910 Canadian Pacific / Moosehead Subdivision Northern Maine Timber & Granite Halt Depot.

Inspired by the historic 1910 Canadian Pacific Railway depot in Jackman, Maine along the Moosehead Subdivision
(preserved by the Jackman Station Preservation Society) and northern New England north-woods railway halts:
  - Hammered Maine granite foundation plinth (plunging <= -2.4 m) and dressed granite chimney stack.
  - Weathered northern Maine cedar-timber & sandstone-warm clapboard passenger headhouse with projecting
    three-sided bay window for the station agent/telegrapher, deep snow-shedding Monson-slate gable roof
    with heavy dark-iron eaves brackets, and glowing multi-pane sash windows.
  - Covered timber-and-iron platform canopy along island Platform 0 (x in [-7.12..-1.68]) with warm
    overhead station lanterns, slatted platform benches flush at y = 0.96 m, and twin-post Amtrak Downeaster
    "Jackman, ME" nameplates facing Track 1 (+X) and Track 2 (-X).

Coordinate convention (even station #168, platformSideInGame = -1 / right):
  +Z = along (westbound 253.9 deg on Moosehead Subdivision toward Holeb / Quebec border)
  -X = right (NORTH/TOWN side: Platform 0 [-7.12..-1.68], Track 2 at x = -8.76 swept [-10.38..-7.14] kept 100% clear!,
              Jackman Timber Halt Depot headhouse [-23.4..-11.4] strictly <= -10.4 clear!)
  +X = left (SOUTH/WOOD POND side: Track 1 at x = 0, swept [-1.62..+1.62] kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — 12 draw calls, zero Play-Doh fallback!):
  1. asphalt_platform -> heroAsphaltMat
  2. safety_tactile   -> heroTactileMat
  3. jackman_stone    -> heroLimestoneMat (*_stone — Maine granite plinth, platform coping & foundation)
  4. stone_ashlar     -> stoneMat         (dressed granite ashlar chimney & corner piers)
  5. sandstone_warm   -> heroSandstoneMat (warm weathered northern Maine cedar clapboard & gable siding)
  6. roof_slate       -> heroSlateMat     (steep Monson blue-gray split-slate snow-shedding roof & canopy)
  7. iron_dark        -> heroIronMat      (wrought-iron eaves brackets, canopy columns, trusses, benches)
  8. steel_brushed    -> heroSteelMat     (signage twin posts & snow-guard rail)
  9. window_glow      -> heroWindowMat    (warm glowing telegrapher bay & waiting-room sash windows)
 10. lamp_glow        -> lampBulbMat      (warm station lanterns under canopy & eaves)
 11. sign_board       -> signMat          (Amtrak Downeaster Jackman, ME)
 12. clock_face       -> clockMat         (round station gable clock)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_platform_deck,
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
from maritime_depot import entrance, sash


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.075, segs=8):
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(reversed(ring1)))


def add_uv_quad(bm, uv_layer, p0, p1, p2, p3, uvs=((0.0, 1.0), (0.0, 0.0), (1.0, 0.0), (1.0, 1.0))):
    verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    face = bm.faces.new(verts)
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv


def add_board(bm_sign, uv_sign, bm_frame, cx, cy, cz, width, height, facing="x"):
    hw = width * 0.5
    hh = height * 0.5
    if facing == "x":
        box(bm_frame, cx - 0.03, cx + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - hw - 0.03, cz + hw + 0.03)
        # +X face facing Track 1 (looking from +X toward -X, left=+Z u=0, right=-Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.062, cy + hh, cz + hw),
                    (cx + 0.062, cy - hh, cz + hw),
                    (cx + 0.062, cy - hh, cz - hw),
                    (cx + 0.062, cy + hh, cz - hw))
        # -X face facing Track 2 / depot (looking from -X toward +X, left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
    else:
        box(bm_frame, cx - hw - 0.03, cx + hw + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - 0.03, cz + 0.03)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - hw, cy + hh, cz + 0.062),
                    (cx - hw, cy - hh, cz + 0.062),
                    (cx + hw, cy - hh, cz + 0.062),
                    (cx + hw, cy + hh, cz + 0.062))
        add_uv_quad(bm_sign, uv_sign,
                    (cx + hw, cy + hh, cz - 0.062),
                    (cx + hw, cy - hh, cz - 0.062),
                    (cx - hw, cy - hh, cz - 0.062),
                    (cx - hw, cy + hh, cz - 0.062))


def add_gable_roof(bm_roof, bm_wall, x0, x1, z0, z1, y_eave, y_ridge, over_x=0.95, over_z=0.85, thick=0.20):
    """Steep northern Maine snow-shedding gable roof with ridge along Z."""
    xm = 0.5 * (x0 + x1)
    rx0, rx1 = x0 - over_x, x1 + over_x
    rz0, rz1 = z0 - over_z, z1 + over_z
    # Two sloped roof planes with solid thickness
    for xa, xb in ((rx0, xm), (xm, rx1)):
        ya = y_eave if xa == rx0 else y_ridge
        yb = y_ridge if xb == xm else y_eave
        p = [
            (xa, ya, rz0), (xb, yb, rz0), (xb, yb, rz1), (xa, ya, rz1),
            (xa, ya - thick, rz0), (xb, yb - thick, rz0), (xb, yb - thick, rz1), (xa, ya - thick, rz1),
        ]
        v = [bm_roof.verts.new(pt) for pt in p]
        bm_roof.faces.new((v[0], v[1], v[2], v[3]))
        bm_roof.faces.new((v[7], v[6], v[5], v[4]))
        bm_roof.faces.new((v[0], v[4], v[5], v[1]))
        bm_roof.faces.new((v[2], v[6], v[7], v[3]))
        bm_roof.faces.new((v[0], v[3], v[7], v[4]))
        bm_roof.faces.new((v[1], v[5], v[6], v[2]))
    # Gable end triangles at z0 and z1
    for zf, rev in ((z0, False), (z1, True)):
        g0 = bm_wall.verts.new((x0, y_eave - 0.05, zf))
        g1 = bm_wall.verts.new((x1, y_eave - 0.05, zf))
        g2 = bm_wall.verts.new((xm, y_ridge - 0.12, zf))
        bm_wall.faces.new((g0, g2, g1) if rev else (g0, g1, g2))


def build_jackman_depot(bm_stone, bm_ashlar, bm_wood, bm_roof, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock):
    """Build 1910 CPR / Moosehead Subdivision Jackman northern Maine timber-and-granite halt depot.

    Placed strictly at x in [-23.4, -11.4], clearing Track 2 (-10.38..-7.14) with > 1.0 m margin.
    """
    x_track = -13.2   # +X facade facing Track 2 & Island Platform 0 (eaves strictly <= -11.30 < -10.38!)
    x_town = -23.0    # -X facade facing Main Street / Station Road
    z0, z1 = -14.2, 14.2
    y_plat = 0.96
    y_eave = 4.45
    y_ridge = 7.65

    # 1. Deep hammered Maine granite plinth plunging to -2.4 m below railhead
    box(bm_stone, x_town - .10, x_track + 0.8, -2.4, y_plat - .04, z0 - 2.2, z1 + 2.2)
    box(bm_stone, x_town - .1, x_track + .1, y_plat - .04, y_plat + .68, z0, z1)
    # Granite corner quoins / piers
    for cx in (x_town - 0.12, x_track + 0.12):
        for cz in (z0 - 0.12, -5.0, 5.0, z1 + 0.12):
            box(bm_ashlar, cx - 0.26, cx + 0.26, y_plat + 0.55, y_eave + 0.05, cz - 0.26, cz + 0.26)

    # 2. Main cedar-clapboard depot timber body (y = 1.60..4.45 m)
    box(bm_wood, x_town, x_track, y_plat + 0.62, y_eave, z0, z1)
    # Horizontal timber beltcourse & window sill band
    box(bm_iron, x_town - 0.08, x_track + 0.08, y_plat + 1.42, y_plat + 1.54, z0 - 0.08, z1 + 0.08)
    box(bm_iron, x_town - 0.10, x_track + 0.10, y_eave - 0.22, y_eave + 0.02, z0 - 0.10, z1 + 0.10)

    # 3. Projecting CPR telegrapher's bay window facing tracks (+X: x = -12.0..-10.85, z = -3.2..+3.2)
    x_bay = x_track + 1.10  # -10.90 (still strictly <= -10.38 clear of Track 2!)
    box(bm_stone, x_track - 0.1, x_bay + 0.05, -2.4, y_plat + 0.66, -3.3, 3.3)
    box(bm_wood, x_track - 0.1, x_bay, y_plat + 0.66, y_eave + 0.10, -3.2, 3.2)
    # Steep gabled dormer over the telegrapher bay
    add_gable_roof(bm_roof, bm_wood, x_track - 2.4, x_bay + 0.45, -3.4, 3.4, y_eave + 0.05, y_ridge - 0.55, over_x=0.35, over_z=0.55, thick=0.16)
    # Bay sash windows (front + angled cheeks)
    for wz in (-2.0, 0.0, 2.0):
        box(bm_win, x_bay - 0.04, x_bay + 0.04, y_plat + 1.56, y_plat + 3.05, wz - 0.65, wz + 0.65)
        box(bm_iron, x_bay - 0.06, x_bay + 0.07, y_plat + 1.50, y_plat + 3.12, wz - 0.72, wz - 0.64)
        box(bm_iron, x_bay - 0.06, x_bay + 0.07, y_plat + 1.50, y_plat + 3.12, wz + 0.64, wz + 0.72)

    # 4. Steep northern Maine Monson-slate gable roof with deep snow-shedding overhanging eaves
    add_gable_roof(bm_roof, bm_wood, x_town, x_track, z0, z1, y_eave, y_ridge, over_x=1.25, over_z=1.35, thick=0.22)
    # Ridge cap & snow-guard iron rail along eaves
    xm = 0.5 * (x_town + x_track)
    box(bm_iron, xm - 0.16, xm + 0.16, y_ridge - 0.04, y_ridge + 0.18, z0 - 1.38, z1 + 1.38)
    box(bm_steel, x_track + 0.85, x_track + 0.94, y_eave + 0.14, y_eave + 0.28, z0 - 1.2, z1 + 1.2)

    # Heavy knee-brace timber/iron brackets supporting the deep snow eaves every 3.5 m
    for bz in (-12.2, -8.7, -5.2, 5.2, 8.7, 12.2):
        add_beam_between(bm_iron, (x_track + 0.05, y_eave - 1.15, bz), (x_track + 1.05, y_eave - 0.06, bz), 0.14, 0.14)
        add_beam_between(bm_iron, (x_town - 0.05, y_eave - 1.15, bz), (x_town - 1.05, y_eave - 0.06, bz), 0.14, 0.14)

    # 5. Tall Maine granite chimney stack rising above the north ridge
    box(bm_ashlar, xm - 0.75, xm + 0.75, y_eave, y_ridge + 1.95, 6.4, 7.9)
    box(bm_stone, xm - 0.90, xm + 0.90, y_ridge + 1.85, y_ridge + 2.10, 6.25, 8.05)

    # 6. Freight & express baggage wing on the south end (z = -21.0..-14.2) with loading deck
    box(bm_stone, x_town + 0.6, x_track - 0.4, -2.4, y_plat + 0.55, -21.2, z0 + 0.2)
    box(bm_wood, x_town + 1.0, x_track - 0.6, y_plat + 0.55, y_eave - 0.45, -20.6, z0 + 0.1)
    add_gable_roof(bm_roof, bm_wood, x_town + 1.0, x_track - 0.6, -20.6, z0 + 0.2, y_eave - 0.45, y_ridge - 1.15, over_x=0.85, over_z=0.75, thick=0.18)
    # Sliding freight door
    box(bm_iron, x_track - 0.66, x_track - 0.50, y_plat + 0.58, y_eave - 1.05, -18.8, -16.2)

    # 7. Waiting-room sash windows along both facades
    for wz in (-11.2, -8.2, -5.6, 5.6, 8.2, 11.2):
        for wx, sign_x in ((x_track, 1.0), (x_town, -1.0)):
            box(bm_win, wx - 0.05, wx + 0.05, y_plat + 1.56, y_plat + 3.05, wz - 0.72, wz + 0.72)
            box(bm_iron, wx + sign_x * 0.04, wx + sign_x * 0.12, y_plat + 1.48, y_plat + 1.58, wz - 0.80, wz + 0.80)
            box(bm_iron, wx + sign_x * 0.04, wx + sign_x * 0.12, y_plat + 3.04, y_plat + 3.16, wz - 0.80, wz + 0.80)
            box(bm_iron, wx + sign_x * 0.04, wx + sign_x * 0.09, y_plat + 2.26, y_plat + 2.34, wz - 0.74, wz + 0.74)

            sash(bm_iron, wx, wz, y_plat + 1.56, y_plat + 3.05, .72, sign_x)
            box(bm_iron, wx - .10, wx + .10, y_plat + 1.56, y_plat + 3.05, wz - .035, wz + .035)

    # 8. Warm lanterns under the trackside eaves & round clock on the bay gable
    for lz in (-10.0, -4.4, 4.4, 10.0):
        box(bm_iron, x_track + 0.35, x_track + 0.65, y_eave - 0.35, y_eave - 0.06, lz - 0.12, lz + 0.12)
        box(bm_lamp, x_track + 0.40, x_track + 0.60, y_eave - 0.60, y_eave - 0.34, lz - 0.10, lz + 0.10)

    # Station clock mounted on the bay gable facing the platform (+X)
    cx, cy, cz, cr = x_bay + 0.10, y_eave + 1.15, 0.0, 0.56
    box(bm_iron, cx - 0.08, cx + 0.02, cy - cr - 0.06, cy + cr + 0.06, cz - cr - 0.06, cz + cr + 0.06)
    add_uv_quad(bm_clock, uv_clock,
                (cx + 0.04, cy + cr, cz + cr),
                (cx + 0.04, cy - cr, cz + cr),
                (cx + 0.04, cy - cr, cz - cr),
                (cx + 0.04, cy + cr, cz - cr))

    # The timber hood protects the street entrance and carries the nameboard.
    box(bm_roof, x_town - 2.45, x_town, 3.76, 3.92, -3.5, 3.5)
    for z in (-3.15, 3.15):
        box(bm_iron, x_town - 2.2, x_town - 2.0, y_plat, 3.8, z - .10, z + .10)
        add_beam_between(bm_iron, (x_town - 2.1, 3.05, z), (x_town - .6, 3.78, z), .11, .11)
    # Trackside & town-side headhouse nameboards
    add_board(bm_sign, uv_sign, bm_steel, x_bay + 0.12, y_eave - 0.36, 0.0, 3.8, 0.68, facing="x")
    add_board(bm_sign, uv_sign, bm_steel, x_town - 2.44, 4.02, 0.0, 4.0, 0.78, facing="x")


def build_island_canopy_and_furniture(bm_roof, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign, bm_furn):
    """Build north-woods timber-and-iron butterfly/gabled canopy along island Platform 0 (x in [-7.12..-1.68])."""
    cx = -4.40
    z_start, z_end = -54.0, 54.0
    col_zs = [z_start + i * 9.0 for i in range(13)]  # -54 .. +54 every 9 m

    # Canopy columns & diagonal Y-braces on Platform 0 (strictly inside x in [-6.8..-2.0]!)
    for cz in col_zs:
        add_cylinder_post(bm_iron, cx, cz, 0.96, 4.35, r=0.11, segs=8)
        box(bm_iron, cx - 0.24, cx + 0.24, 0.96, 1.16, cz - 0.24, cz + 0.24)
        # Twin angled roof struts reaching out toward platform edges
        add_beam_between(bm_iron, (cx, 3.25, cz), (cx - 1.95, 4.30, cz), 0.11, 0.12)
        add_beam_between(bm_iron, (cx, 3.25, cz), (cx + 1.95, 4.30, cz), 0.11, 0.12)
        # Longitudinal knee braces
        if cz < z_end - 1.0:
            add_beam_between(bm_iron, (cx, 3.45, cz), (cx, 4.32, cz + 1.65), 0.09, 0.10)
        if cz > z_start + 1.0:
            add_beam_between(bm_iron, (cx, 3.45, cz), (cx, 4.32, cz - 1.65), 0.09, 0.10)

    # Longitudinal purlins & pitched Monson-slate shelter canopy roof (x in [-6.65..-2.15])
    box(bm_iron, cx - 0.14, cx + 0.14, 4.25, 4.55, z_start - 1.8, z_end + 1.8)
    for ox in (-2.05, 2.05):
        box(bm_iron, cx + ox - 0.08, cx + ox + 0.08, 4.18, 4.34, z_start - 1.8, z_end + 1.8)

    # Pitched canopy deck (two slopes meeting at ridge y = 4.92 m)
    for xa, xb, ya, yb in ((cx - 2.25, cx, 4.28, 4.92), (cx, cx + 2.25, 4.92, 4.28)):
        t = 0.14
        p = [
            (xa, ya, z_start - 1.8), (xb, yb, z_start - 1.8), (xb, yb, z_end + 1.8), (xa, ya, z_end + 1.8),
            (xa, ya - t, z_start - 1.8), (xb, yb - t, z_start - 1.8), (xb, yb - t, z_end + 1.8), (xa, ya - t, z_end + 1.8),
        ]
        v = [bm_roof.verts.new(pt) for pt in p]
        bm_roof.faces.new((v[0], v[1], v[2], v[3]))
        bm_roof.faces.new((v[7], v[6], v[5], v[4]))
        bm_roof.faces.new((v[0], v[4], v[5], v[1]))
        bm_roof.faces.new((v[2], v[6], v[7], v[3]))
        bm_roof.faces.new((v[0], v[3], v[7], v[4]))
        bm_roof.faces.new((v[1], v[5], v[6], v[2]))

    # Warm linear LED / lantern strips along canopy centerline
    for lz in range(-45, 46, 9):
        box(bm_lamp, cx - 0.18, cx + 0.18, 4.18, 4.26, lz - 1.4, lz + 1.4)

    # Twin-post platform station nameboards facing Track 1 & Track 2
    for sz in (-32.0, 0.0, 32.0):
        add_cylinder_post(bm_steel, cx, sz - 1.15, 0.96, 3.25, r=0.055, segs=8)
        add_cylinder_post(bm_steel, cx, sz + 1.15, 0.96, 3.25, r=0.055, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, cx, 2.72, sz, 2.55, 0.56, facing="x")

    # Open-air north/south platform lamp posts beyond the canopy
    for lz in (-78.0, -64.0, 64.0, 78.0):
        add_cylinder_post(bm_iron, cx, lz, 0.96, 4.45, r=0.07, segs=8)
        box(bm_iron, cx - 0.55, cx + 0.55, 4.35, 4.48, lz - 0.06, lz + 0.06)
        box(bm_lamp, cx - 0.50, cx - 0.25, 4.15, 4.36, lz - 0.12, lz + 0.12)
        box(bm_lamp, cx + 0.25, cx + 0.50, 4.15, 4.36, lz - 0.12, lz + 0.12)

    # Slatted north-woods benches flush at y = 0.96 m (placed in dedicated furniture mesh for CI contact check!)
    for bz in (-40.5, -22.5, -13.5, 13.5, 22.5, 40.5):
        add_slatted_bench(bm_furn, cx, bz)


def build(out: str):
    reset_scene()
    root = make_group("JackmanStation")

    base_mats = get_station_materials()
    mats = {
        "asphalt_platform": base_mats["asphalt_platform"],
        "safety_tactile": base_mats["safety_tactile"],
        "jackman_stone": make_pbr_material("jackman_stone", "#8e8a82", roughness=0.86, metallic=0.0),
        "stone_ashlar": base_mats["stone_ashlar"],
        "sandstone_warm": base_mats["sandstone_warm"],
        "roof_slate": base_mats["roof_slate"],
        "iron_dark": base_mats["iron_dark"],
        "steel_brushed": base_mats["steel_brushed"],
        "window_glow": base_mats["window_glow"],
        "lamp_glow": base_mats["lamp_glow"],
        "sign_board": base_mats["sign_board"],
        "clock_face": base_mats["clock_face"],
    }

    bm_asph = bmesh.new()
    bm_tact = bmesh.new()
    bm_stone = bmesh.new()
    bm_ashlar = bmesh.new()
    bm_wood = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()
    bm_furn = bmesh.new()

    # Island Platform 0 (x in [-7.12..-1.68], z in [-115..+115], top at y = 0.96 m, strictly clearing Track 1 & Track 2!)
    add_platform_deck(bm_asph, bm_stone, bm_tact, -7.12, -1.68, -115.0, 115.0, ("neg", "pos"), ramp_z0=False)

    build_jackman_depot(
        bm_stone, bm_ashlar, bm_wood, bm_roof, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock
    )
    build_island_canopy_and_furniture(bm_roof, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign, bm_furn)

    entrance(bm_asph, bm_stone, bm_iron, bm_steel, bm_win, bm_roof, -23.0, -1, 11, 4.5)

    # Merge ashlar chimney/quoins into bm_stone to stay at exact 12 draw calls (<= 12 static hero cap!)
    for f in bm_ashlar.faces:
        verts = [bm_stone.verts.new(v.co) for v in f.verts]
        bm_stone.faces.new(verts)
    bm_ashlar.free()

    assert min(v.co.y for v in bm_stone.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    finish_bm_mesh("platform_asphalt", bm_asph, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("platform_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("headhouse_stone_plinth", bm_stone, mats["jackman_stone"], root, uv_scale=1.0)
    finish_bm_mesh("headhouse_cedar_walls", bm_wood, mats["sandstone_warm"], root, uv_scale=1.0)
    finish_bm_mesh("depot_slate_roof", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("canopy_iron_frame", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("platform_furniture_benches", bm_furn, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("signage_steel_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("depot_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")
    finish_bm_mesh("station_gable_clocks", bm_clock, mats["clock_face"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.12, leftMax=-1.68, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="jackman_headhouse", alongMin=-22.0, alongMax=16.0, leftMin=-29.4, leftMax=-10.5),
        dict(name="platform0", alongMin=-115.0, alongMax=115.0, leftMin=-7.12, leftMax=-1.65),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-115, alongMaxM=115, leftMinM=-29.4, leftMaxM=-1.68),
        ),
    )
    import bpy
    for i, tz in enumerate((-26.0, -8.0, 12.0, 30.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (-3.35, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
