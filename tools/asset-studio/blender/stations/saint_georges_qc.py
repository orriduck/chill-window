"""Saint-Georges Station (Saint-Georges, QC) — Beauce / Chaudiere-Appalaches Heritage Quebec Railway Depot & VIA Rail Canopy.

Inspired by historic Quebec Central Railway / Beauce regional stone-and-brick depots along the Chaudiere River
valley (Saint-Georges-de-Beauce / Vallee-Jonction / Sainte-Marie) and modern VIA Rail Canada regional platforms:
  - Hammered Laurentian / Beauce greystone foundation plinth (plunging <= -2.4 m), dressed limestone water-table
    course, corner quoins, and window lintels/sills.
  - Warm Quebec red-terracotta kiln-brick passenger headhouse with a distinctive Beauce chateauesque octagonal
    ticket turret & steep snow-shedding slate hip-and-gable roof, central cross-gable clock dormer, brick chimney
    stacks, and warm glowing arched waiting-room sash windows.
  - 148 m dark-iron & brushed-steel VIA Rail / QCR heritage platform canopy along Platform 0 (x in [+1.68..+7.08]),
    warm LED soffit strips, slatted platform benches strictly flush at y = 0.96 m, and twin-post bilingual VIA Rail
    "Saint-Georges, QC" nameplates facing Track 1 (-X) and town side (+X).

Coordinate convention (odd station #169, platformSideInGame = +1 / left):
  +Z = along (north-northwest outbound along the Chaudiere valley)
  +X = left (TOWN side: Platform 0 [+1.68..+7.08], canopy [+2.30..+6.80], depot headhouse [+9.0..+21.0])
  -X = right (CHAUDIERE RIVER side: Track 2 at x = -4.20, swept [-5.82..-2.58] kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — 12 draw calls, zero Play-Doh fallback!):
  1. asphalt_platform -> heroAsphaltMat
  2. safety_tactile   -> heroTactileMat
  3. sg_concrete      -> heroLimestoneMat (*_concrete)
  4. sg_brick         -> heroBrickMat     (*_brick — Quebec Beauce red kiln brick)
  5. sg_stone         -> heroLimestoneMat (*_stone — Laurentian/Beauce greystone trim & plinth)
  6. roof_slate       -> heroSlateMat     (steep snow-shedding Quebec slate / dark standing-seam roof)
  7. iron_dark        -> heroIronMat      (wrought-iron heritage canopy columns, brackets, finials, benches)
  8. steel_brushed    -> heroSteelMat     (soffit panels, twin sign posts, snow-guard rails)
  9. window_glow      -> heroWindowMat    (warm glowing waiting-room & turret sash windows)
 10. lamp_glow        -> lampBulbMat      (warm under-canopy LED strips & entry lanterns)
 11. sign_board       -> signMat          (VIA Rail Canada bilingual Saint-Georges, QC)
 12. clock_face       -> clockMat         (round illuminated Beauce station gable clock)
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


def add_octagonal_turret(bm_stone, bm_brick, bm_slate, bm_iron, bm_win, cx, cz, radius=2.35):
    """Chateauesque Quebec railway corner turret with octagonal spire and finial."""
    segs = 8
    # Stone base (y = 0.96..2.05) + Brick shaft (y = 2.05..6.85) + Steep octagonal spire (y = 6.85..10.65)
    for bm, y0, y1, r in ((bm_stone, 0.96, 2.05, radius + 0.14), (bm_brick, 2.05, 6.85, radius), (bm_stone, 6.65, 6.92, radius + 0.16)):
        ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs + math.pi / 8), y0, cz + r * math.sin(2 * math.pi * i / segs + math.pi / 8))) for i in range(segs)]
        ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs + math.pi / 8), y1, cz + r * math.sin(2 * math.pi * i / segs + math.pi / 8))) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
        bm.faces.new(tuple(reversed(ring0)))
        bm.faces.new(tuple(ring1))

    # Steep octagonal spire roof
    r_eave = radius + 0.42
    eave = [bm_slate.verts.new((cx + r_eave * math.cos(2 * math.pi * i / segs + math.pi / 8), 6.82, cz + r_eave * math.sin(2 * math.pi * i / segs + math.pi / 8))) for i in range(segs)]
    apex = bm_slate.verts.new((cx, 10.65, cz))
    for i in range(segs):
        j = (i + 1) % segs
        bm_slate.faces.new((eave[i], eave[j], apex))
    bm_slate.faces.new(tuple(reversed(eave)))

    # Iron finial on turret apex
    add_cylinder_post(bm_iron, cx, cz, 10.55, 11.45, r=0.06, segs=6)

    # Orient the glazing and frame to each octagonal facet.
    from mathutils import Matrix, Vector
    for i in range(segs):
        ang = i * math.pi / 4
        def panel(bm, d, lo, hi, a, b):
            first = len(bm.verts)
            x = radius * math.cos(math.pi / 8) + d
            box(bm, x - .04, x + .04, lo, hi, a, b)
            bm.verts.ensure_lookup_table()
            transform = Matrix.Translation(Vector((cx, 0, cz))) @ Matrix.Rotation(-ang, 4, 'Y')
            bmesh.ops.transform(bm, matrix=transform, verts=list(bm.verts)[first:])
        panel(bm_win, 0, 3.10, 4.95, -.43, .43)
        for z in (-.43, 0, .43):
            panel(bm_iron, .07, 3.08, 4.97, z - .03, z + .03)
        panel(bm_iron, .07, 4.17, 4.24, -.43, .43)
        for y in (3.03, 4.95):
            panel(bm_stone, .08, y, y + .09, -.52, .52)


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
        # -X face facing Track 1 (looking from -X toward +X, left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
        # +X face facing depot / town (looking from +X toward -X, left=+Z u=0, right=-Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.062, cy + hh, cz + hw),
                    (cx + 0.062, cy - hh, cz + hw),
                    (cx + 0.062, cy - hh, cz - hw),
                    (cx + 0.062, cy + hh, cz - hw))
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


def add_pitched_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, ridge_inset_z=2.4):
    xm = 0.5 * (x0 + x1)
    zr0 = z0 + ridge_inset_z
    zr1 = z1 - ridge_inset_z
    p00 = bm.verts.new((x0, y_eave, z0))
    p10 = bm.verts.new((x1, y_eave, z0))
    p11 = bm.verts.new((x1, y_eave, z1))
    p01 = bm.verts.new((x0, y_eave, z1))
    r0 = bm.verts.new((xm, y_ridge, zr0))
    r1 = bm.verts.new((xm, y_ridge, zr1))
    bm.faces.new((p00, p01, r1, r0))
    bm.faces.new((p10, r0, r1, p11))
    bm.faces.new((p00, r0, p10))
    bm.faces.new((p01, p11, r1))
    bm.faces.new((p00, p10, p11, p01))


def add_cross_gable(bm_brick, bm_slate, x_front, x_back, z0, z1, y_eave, y_peak):
    zm = 0.5 * (z0 + z1)
    # Closed solid brick gable triangular prism
    f0 = bm_brick.verts.new((x_front, y_eave, z0 + 0.15))
    f1 = bm_brick.verts.new((x_front, y_eave, z1 - 0.15))
    f2 = bm_brick.verts.new((x_front, y_peak - 0.18, zm))
    k0 = bm_brick.verts.new((x_back, y_eave, z0 + 0.15))
    k1 = bm_brick.verts.new((x_back, y_eave, z1 - 0.15))
    k2 = bm_brick.verts.new((x_back, y_peak - 0.18, zm))
    bm_brick.faces.new((f0, f2, f1))
    bm_brick.faces.new((k0, k1, k2))
    bm_brick.faces.new((f0, k0, k2, f2))
    bm_brick.faces.new((f1, f2, k2, k1))
    bm_brick.faces.new((f0, f1, k1, k0))

    # Closed solid gable roof prism (guaranteed outward normals on every face)
    oh = 0.52
    th = 0.24
    xf0, xb0 = x_front - oh, x_back + oh
    for side_z in (z0 - 0.30, z1 + 0.30):
        # Build each roof slope as a closed 8-vertex slab from eave to ridge
        p0 = bm_slate.verts.new((xf0, y_eave - 0.08, side_z))
        p1 = bm_slate.verts.new((xb0, y_eave - 0.08, side_z))
        p2 = bm_slate.verts.new((xb0, y_peak + 0.08, zm))
        p3 = bm_slate.verts.new((xf0, y_peak + 0.08, zm))
        q0 = bm_slate.verts.new((xf0, y_eave - 0.08 - th, side_z))
        q1 = bm_slate.verts.new((xb0, y_eave - 0.08 - th, side_z))
        q2 = bm_slate.verts.new((xb0, y_peak + 0.08 - th, zm))
        q3 = bm_slate.verts.new((xf0, y_peak + 0.08 - th, zm))
        if side_z < zm:
            bm_slate.faces.new((p0, p3, p2, p1))  # top
            bm_slate.faces.new((q0, q1, q2, q3))  # bottom
            bm_slate.faces.new((p0, q0, q3, p3))  # front fascia (-X)
            bm_slate.faces.new((p1, p2, q2, q1))  # back fascia (+X)
            bm_slate.faces.new((p0, p1, q1, q0))  # eave edge
            bm_slate.faces.new((p3, q3, q2, p2))  # ridge cap
        else:
            bm_slate.faces.new((p0, p1, p2, p3))  # top
            bm_slate.faces.new((q0, q3, q2, q1))  # bottom
            bm_slate.faces.new((p0, p3, q3, q0))  # front fascia (-X)
            bm_slate.faces.new((p1, q1, q2, p2))  # back fascia (+X)
            bm_slate.faces.new((p0, q0, q1, p1))  # eave edge
            bm_slate.faces.new((p3, p2, q2, q3))  # ridge cap


def build_gare_saint_georges_headhouse(bm_conc, bm_brick, bm_stone, bm_slate, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock):
    """Build the chateauesque Beauce brick-and-greystone Gare de Saint-Georges headhouse on +X (town side)."""
    x_track = 9.1
    x_street = 20.9
    z0, z1 = -18.5, 18.5

    # 1. Deep foundation plinth plunging strictly <= -2.4 m below railhead
    box(bm_conc, x_track - 0.55, x_street + 0.55, -2.40, 0.96, z0 - 0.45, z1 + 0.45)
    #    Laurentian / Beauce dressed greystone base plinth & water-table cap
    box(bm_stone, x_track - 0.20, x_street + 0.20, 0.96, 1.92, z0 - 0.20, z1 + 0.20)
    box(bm_stone, x_track - 0.28, x_street + 0.28, 1.88, 2.05, z0 - 0.26, z1 + 0.26)

    # 2. Warm Quebec kiln-brick passenger depot body & proud central ticket pavilion
    box(bm_brick, x_track, x_street, 2.05, 5.25, z0, z1)
    box(bm_brick, x_track - 0.70, x_street + 0.70, 2.05, 5.70, -6.2, 6.2)
    box(bm_stone, x_track - 0.78, x_street + 0.78, 0.96, 2.05, -6.28, 6.28)

    # 3. Chateauesque octagonal Beauce corner turret on the south-trackside corner (x=9.8, z=-16.8)
    add_octagonal_turret(bm_stone, bm_brick, bm_slate, bm_iron, bm_win, cx=x_track + 0.95, cz=z0 + 1.15, radius=2.30)

    # 4. Dressed greystone stringcourses, corner quoins & molded eave cornice
    box(bm_stone, x_track - 0.16, x_street + 0.16, 4.05, 4.25, z0 - 0.14, z1 + 0.14)
    box(bm_stone, x_track - 0.84, x_street + 0.84, 4.35, 4.55, -6.32, 6.32)
    box(bm_stone, x_track - 0.22, x_street + 0.22, 5.06, 5.30, z0 - 0.20, z1 + 0.20)
    for cz in (z0, z1):
        for cx in (x_track, x_street):
            box(bm_stone, cx - 0.24, cx + 0.24, 2.05, 5.12, cz - 0.26, cz + 0.26)

    # 5. Steep snow-shedding Beauce hip-and-gable roof + central clock dormer + snow-guard rails + chimneys
    add_pitched_roof(bm_slate, x_track - 1.25, x_street + 1.25, z0 - 1.20, z1 + 1.20, y_eave=5.20, y_ridge=8.95, ridge_inset_z=3.8)
    add_cross_gable(bm_brick, bm_slate, x_track - 0.70, x_street + 0.70, -5.8, 5.8, y_eave=5.65, y_peak=8.85)
    #    Roof crest iron railing & snow-guards along eaves
    box(bm_iron, 14.91, 15.09, 8.87, 9.22, z0 + 4.0, z1 - 4.0)
    # Short snow fences on both pitches, seated in standing seam brackets.
    for ex in (x_track - .8, x_street + .8):
        for a, b in ((-16, -6.5), (6.5, 16)):
            box(bm_steel, ex - .05, ex + .05, 5.55, 5.66, a, b)
            for i in range(7):
                z = a + (b - a) * i / 6
                box(bm_steel, ex - .045, ex + .045, 5.34, 5.60, z - .05, z + .05)
    #    Twin Quebec brick chimneys with dressed stone caps
    for chz in (-9.6, 11.4):
        box(bm_brick, 14.0, 16.0, 5.2, 9.85, chz - 0.78, chz + 0.78)
        box(bm_stone, 13.86, 16.14, 9.80, 10.08, chz - 0.90, chz + 0.90)

    # 6. Tall warm waiting-room windows with stone sills & lintels on both facades
    win_zs = (-11.6, -8.2, -3.4, 0.0, 3.4, 8.2, 11.6, 15.0)
    for wz in win_zs:
        is_center = abs(wz) <= 4.2
        wx_t = (x_track - 0.70) if is_center else x_track
        wx_s = (x_street + 0.70) if is_center else x_street
        hw = 0.84 if is_center else 0.74
        y_bot, y_top = (1.65, 3.98) if wz == 0.0 else (2.15, 3.96)
        sash(bm_iron, wx_t, wz, y_bot, y_top, hw, -1)
        sash(bm_iron, wx_s, wz, y_bot, y_top, hw, 1)
        box(bm_iron, wx_s + .06, wx_s + .14, 2.92, 3.0, wz - hw, wz + hw)
        # Trackside (-X)
        box(bm_win, wx_t - 0.06, wx_t + 0.06, y_bot, y_top, wz - hw, wz + hw)
        box(bm_iron, wx_t - 0.10, wx_t + 0.02, y_bot - 0.04, y_top + 0.04, wz - 0.05, wz + 0.05)
        box(bm_iron, wx_t - 0.10, wx_t + 0.02, 3.00, 3.08, wz - hw, wz + hw)
        box(bm_stone, wx_t - 0.18, wx_t + 0.06, y_bot - 0.15, y_bot, wz - hw - 0.13, wz + hw + 0.13)
        box(bm_stone, wx_t - 0.18, wx_t + 0.06, y_top, y_top + 0.24, wz - hw - 0.15, wz + hw + 0.15)
        # Town side (+X)
        box(bm_win, wx_s - 0.06, wx_s + 0.06, y_bot, y_top, wz - hw, wz + hw)
        box(bm_iron, wx_s - 0.02, wx_s + 0.10, y_bot - 0.04, y_top + 0.04, wz - 0.05, wz + 0.05)
        box(bm_stone, wx_s - 0.06, wx_s + 0.18, y_bot - 0.15, y_bot, wz - hw - 0.13, wz + hw + 0.13)
        box(bm_stone, wx_s - 0.06, wx_s + 0.18, y_top, y_top + 0.24, wz - hw - 0.15, wz + hw + 0.15)

    entrance(bm_conc, bm_stone, bm_iron, bm_steel, bm_win, bm_slate, x_street + 0.70, 1, 13, 5.1)

    # 7. Illuminated gable clock on trackside (-X) and town (+X) dormers
    for cx, flip in ((x_track - 0.78, False), (x_street + 0.78, True)):
        r = 0.66
        cy = 7.20
        box(bm_iron, cx - 0.08, cx + 0.08, cy - r - 0.08, cy + r + 0.08, -r - 0.08, r + 0.08)
        if not flip:
            add_uv_quad(bm_clock, uv_clock,
                        (cx - 0.10, cy + r, -r),
                        (cx - 0.10, cy - r, -r),
                        (cx - 0.10, cy - r, r),
                        (cx - 0.10, cy + r, r))
        else:
            add_uv_quad(bm_clock, uv_clock,
                        (cx + 0.10, cy + r, r),
                        (cx + 0.10, cy - r, r),
                        (cx + 0.10, cy - r, -r),
                        (cx + 0.10, cy + r, -r))

    # 8. Covered Rue de la Gare / 1re Avenue portico (+X) & entry lanterns
    box(bm_iron, x_street + 0.70, x_street + 3.25, 4.30, 4.54, -6.0, 6.0)
    for pz in (-5.4, -1.8, 1.8, 5.4):
        box(bm_stone, x_street + 2.68, x_street + 3.18, 0.96, 1.90, pz - 0.26, pz + 0.26)
        box(bm_iron, x_street + 2.80, x_street + 3.06, 1.90, 4.34, pz - 0.12, pz + 0.12)
    for lz in (-3.4, 0.0, 3.4):
        box(bm_lamp, x_track - 1.00, x_track - 0.74, 3.98, 4.16, lz - 0.18, lz + 0.18)
        box(bm_lamp, x_street + 1.55, x_street + 2.02, 4.18, 4.30, lz - 0.22, lz + 0.22)

    # 9. Trackside (-X) and town-side (+X) VIA Rail bilingual "Saint-Georges, QC" fascia boards
    add_board(bm_sign, uv_sign, bm_steel, x_track - 0.88, 4.72, 0.0, width=4.50, height=0.92, facing="x")
    add_board(bm_sign, uv_sign, bm_steel, x_street + 3.30, 4.78, 0.0, width=4.50, height=0.92, facing="x")


def build_via_canopy_and_furniture(bm_conc, bm_slate, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign):
    """Build 148 m heritage wrought-iron & steep snow-shedding slate canopy along Platform 0 (+X left)."""
    cx = 4.55
    x_can_r, x_can_l = 2.30, 6.80  # Strictly clear of Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58]!
    y_soffit, y_roof = 4.28, 4.72
    z_start, z_end = -74.0, 74.0

    # 1. Canopy fascia, brushed-steel soffit & steep pitched snow-shedding roof
    box(bm_iron, x_can_r, x_can_l, y_soffit + 0.04, y_soffit + 0.24, z_start, z_end)
    box(bm_steel, x_can_r + 0.10, x_can_l - 0.10, y_soffit, y_soffit + 0.08, z_start + 0.08, z_end - 0.08)
    add_pitched_roof(bm_slate, x_can_r - 0.10, x_can_l + 0.10, z_start - 0.10, z_end + 0.10, y_eave=y_soffit + 0.22, y_ridge=y_roof + 0.44, ridge_inset_z=1.3)
    box(bm_iron, cx - 0.14, cx + 0.14, y_soffit - 0.22, y_soffit + 0.02, z_start + 0.4, z_end - 0.4)

    # 2. Single-row heritage columns with diagonal brackets on stone bases every 7.4 m
    col_zs = [z_start + 2.0 + k * 7.4 for k in range(20)]
    for cz in col_zs:
        box(bm_conc, cx - 0.24, cx + 0.24, 0.96, 1.40, cz - 0.24, cz + 0.24)
        box(bm_iron, cx - 0.11, cx + 0.11, 1.40, y_soffit - 0.18, cz - 0.11, cz + 0.11)
        add_beam_between(bm_iron, (cx, 3.22, cz), (x_can_r + 0.22, y_soffit - 0.04, cz), 0.09, 0.11)
        add_beam_between(bm_iron, (cx, 3.22, cz), (x_can_l - 0.22, y_soffit - 0.04, cz), 0.09, 0.11)
        box(bm_iron, x_can_r + 0.10, x_can_l - 0.10, y_soffit - 0.14, y_soffit, cz - 0.06, cz + 0.06)

    # 3. Warm under-canopy ceiling luminaires
    for cz in col_zs[:-1]:
        lz = cz + 3.7
        box(bm_lamp, cx - 0.16, cx + 0.16, y_soffit - 0.09, y_soffit + 0.01, lz - 0.95, lz + 0.95)

    # 4. Twin-post VIA Rail Canada "Saint-Georges, QC" bilingual platform signs
    for sz in (-62.0, -24.0, 18.0, 52.0, 86.0):
        px = 3.42
        add_cylinder_post(bm_steel, px, sz - 1.28, 0.96, 3.24, r=0.070, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.28, 0.96, 3.24, r=0.070, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.92, sz, width=2.56, height=0.60, facing="x")

    # 5. Slatted platform benches flush at y = 0.96 m
    for zp in (-66.0, -40.0, -14.0, 12.0, 38.0, 64.0):
        add_slatted_bench(bm_iron, 5.65, zp)

    # 6. Platform lamp standards beyond canopy ends (strictly flush at y = 0.96 m)
    for zp in (-94.0, 94.0):
        px = 5.55
        box(bm_conc, px - 0.22, px + 0.22, 0.96, 1.32, zp - 0.22, zp + 0.22)
        add_cylinder_post(bm_steel, px, zp, 1.32, 5.38, r=0.090, segs=8)
        box(bm_steel, px - 0.70, px + 0.10, 5.28, 5.46, zp - 0.15, zp + 0.15)
        box(bm_lamp, px - 0.64, px - 0.18, 5.18, 5.30, zp - 0.13, zp + 0.13)


def build(out: str):
    reset_scene()
    root = make_group("SaintGeorgesStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["sg_concrete"] = make_pbr_material("sg_concrete", "#beb9b0", roughness=0.86)
    mats["sg_brick"] = make_pbr_material("sg_brick", "#9a4434", roughness=0.84)
    mats["sg_stone"] = make_pbr_material("sg_stone", "#b4b6b8", roughness=0.80)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_slate = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    # Main platform on LEFT (+X / town) side [+1.68..+7.08]
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.08, -115.0, 115.0, ("neg", "pos"), ramp_z0=False)

    build_gare_saint_georges_headhouse(
        bm_conc, bm_brick, bm_stone, bm_slate, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock
    )
    build_via_canopy_and_furniture(bm_conc, bm_slate, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    for mesh in (bm_slate, bm_brick, bm_stone):
        for face in mesh.faces:
            face.smooth = False

    # Exactly 12 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("sg_concrete_plinth", bm_conc, mats["sg_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("sg_beauce_brick", bm_brick, mats["sg_brick"], root, uv_scale=1.0)
    finish_bm_mesh("sg_greystone_trim", bm_stone, mats["sg_stone"], root, uv_scale=1.0)
    finish_bm_mesh("sg_slate_roof", bm_slate, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("sg_canopy_iron_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("sg_steel_soffit_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("sg_waiting_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("sg_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")
    finish_bm_mesh("station_gable_clocks", bm_clock, mats["clock_face"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.08, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="saint_georges_headhouse", alongMin=-20.5, alongMax=20.5, leftMin=8.2, leftMax=28.6),
        dict(name="platform0", alongMin=-115.0, alongMax=115.0, leftMin=1.65, leftMax=7.15),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-115, alongMaxM=115, leftMinM=1.68, leftMaxM=28.6),
        ),
    )
    # Place all 4 travelers cleanly on Platform 0 (+X left side, strictly clear of Track 1 & Track 2!)
    import bpy
    for i, tz in enumerate((-24.0, -4.0, 14.0, 34.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (3.95, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
