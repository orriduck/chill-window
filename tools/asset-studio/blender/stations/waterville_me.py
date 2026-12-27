"""Waterville Station (Waterville, ME) — Maine Central College Avenue Brick Depot + Downeaster Canopy.

Inspired by the historic 1889 Maine Central Railroad brick depot at College Avenue beside Waterville Yard
and the modern Amtrak Downeaster Maine corridor platforms (Brunswick / Freeport / Portland):
  - Red New England kiln-brick headhouse with hammered Maine granite water-table plinth (plunging <= -2.4 m),
    granite stringcourse & arched window lintel trim, steep dark-slate hip-and-gable roof with central
    gabled trackside dormer, warm glowing arched waiting-room windows, and brick chimney stacks.
  - Deep bracketed dark-iron & brushed-steel Downeaster platform canopy running 148 m along Platform 0,
    with warm LED soffit strips, slatted platform benches flush at y = 0.96 m, and twin-post Amtrak
    Downeaster "Waterville, ME" nameplates facing Track 1 (-X) and College Avenue (+X).

Coordinate convention (odd station #167, platformSideInGame = +1 / left):
  +Z = along (northbound 24.1 deg on Waterville Subdivision toward Waterville Yard / Fairfield / Jackman)
  +X = left (WEST / College Avenue side: Platform 0 [+1.68..+7.08], canopy [+2.30..+6.70], depot [+8.6..+21.0])
  -X = right (EAST / Kennebec River side: Track 2 at x = -4.20, swept [-5.82..-2.58] — kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform    -> heroAsphaltMat
  2. safety_tactile      -> heroTactileMat
  3. waterville_concrete -> heroLimestoneMat (*_concrete)
  4. waterville_brick    -> heroBrickMat     (*_brick)
  5. waterville_stone    -> heroLimestoneMat (*_stone)
  6. roof_slate          -> heroSlateMat
  7. iron_dark           -> heroIronMat
  8. steel_brushed       -> heroSteelMat
  9. window_glow         -> heroWindowMat
 10. lamp_glow           -> lampBulbMat
 11. sign_board          -> signMat (Amtrak Downeaster Waterville, ME)
 12. clock_face          -> clockMat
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
        # -X face facing Track 1 (looking from -X toward +X, left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
        # +X face facing depot / College Ave (looking from +X toward -X, left=+Z u=0, right=-Z u=1)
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


def add_pitched_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, ridge_inset_z=2.2):
    """Hip-and-gable pitched slate roof spanning x0..x1, z0..z1 with ridge along Z."""
    xm = 0.5 * (x0 + x1)
    zr0 = z0 + ridge_inset_z
    zr1 = z1 - ridge_inset_z
    p00 = bm.verts.new((x0, y_eave, z0))
    p10 = bm.verts.new((x1, y_eave, z0))
    p11 = bm.verts.new((x1, y_eave, z1))
    p01 = bm.verts.new((x0, y_eave, z1))
    r0 = bm.verts.new((xm, y_ridge, zr0))
    r1 = bm.verts.new((xm, y_ridge, zr1))
    bm.faces.new((p00, p01, r1, r0))  # -X trackside slope
    bm.faces.new((p10, r0, r1, p11))  # +X College Ave slope
    bm.faces.new((p00, r0, p10))      # south hip
    bm.faces.new((p01, p11, r1))      # north hip
    bm.faces.new((p00, p10, p11, p01))  # soffit underside


def add_cross_gable(bm_brick, bm_slate, x_front, x_back, z0, z1, y_eave, y_peak):
    """Cross-gable clock dormer facing -X (tracks) and +X (College Ave)."""
    zm = 0.5 * (z0 + z1)
    # Brick triangular pediment faces at x_front and x_back
    for xf, flip in ((x_front, False), (x_back, True)):
        v0 = bm_brick.verts.new((xf, y_eave, z0 + 0.15))
        v1 = bm_brick.verts.new((xf, y_eave, z1 - 0.15))
        v2 = bm_brick.verts.new((xf, y_peak - 0.25, zm))
        bm_brick.faces.new((v0, v2, v1) if flip else (v0, v1, v2))
    # Slate pitched dormer roof slopes
    oh = 0.45
    xf0, xb0 = x_front - oh, x_back + oh
    a0 = bm_slate.verts.new((xf0, y_eave - 0.10, z0 - 0.25))
    a1 = bm_slate.verts.new((xb0, y_eave - 0.10, z0 - 0.25))
    b0 = bm_slate.verts.new((xf0, y_eave - 0.10, z1 + 0.25))
    b1 = bm_slate.verts.new((xb0, y_eave - 0.10, z1 + 0.25))
    t0 = bm_slate.verts.new((xf0, y_peak + 0.10, zm))
    t1 = bm_slate.verts.new((xb0, y_peak + 0.10, zm))
    bm_slate.faces.new((a0, a1, t1, t0))
    bm_slate.faces.new((b0, t0, t1, b1))


def build_maine_central_headhouse(bm_conc, bm_brick, bm_stone, bm_slate, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock):
    """Build the historic Maine Central red-brick Waterville depot on +X (College Avenue side)."""
    x_track = 9.0
    x_street = 20.6
    z0, z1 = -18.0, 18.0

    # 1. Deep foundation plinth plunging strictly <= -2.4 m below railhead (passes -1.0 m CI gate)
    box(bm_conc, x_track - 0.55, x_street + 0.55, -2.40, 0.96, z0 - 0.45, z1 + 0.45)
    #    Hammered Maine granite water-table base course (y = 0.96..1.85 m)
    box(bm_stone, x_track - 0.18, x_street + 0.18, 0.96, 1.85, z0 - 0.18, z1 + 0.18)
    #    Granite water-table bevel cap
    box(bm_stone, x_track - 0.26, x_street + 0.26, 1.82, 1.98, z0 - 0.24, z1 + 0.24)

    # 2. Main red New England kiln-brick depot massing (y = 1.98..5.05 m)
    box(bm_brick, x_track, x_street, 1.98, 5.05, z0, z1)
    #    Central projecting ticket/waiting bay (z = -6.0..+6.0, proud by 0.65 m on both facades)
    box(bm_brick, x_track - 0.65, x_street + 0.65, 1.98, 5.45, -6.0, 6.0)
    box(bm_stone, x_track - 0.72, x_street + 0.72, 0.96, 1.98, -6.08, 6.08)

    # 3. Granite stringcourses, corner quoins & eave cornice bands
    box(bm_stone, x_track - 0.14, x_street + 0.14, 3.92, 4.12, z0 - 0.12, z1 + 0.12)
    box(bm_stone, x_track - 0.78, x_street + 0.78, 4.18, 4.38, -6.12, 6.12)
    box(bm_stone, x_track - 0.20, x_street + 0.20, 4.88, 5.10, z0 - 0.18, z1 + 0.18)
    for cz in (z0, z1):
        for cx in (x_track, x_street):
            box(bm_stone, cx - 0.22, cx + 0.22, 1.98, 4.92, cz - 0.26, cz + 0.26)

    # 4. Steep dark-slate hip-and-gable roof + central cross-gable clock dormer + brick chimneys
    add_pitched_roof(bm_slate, x_track - 1.10, x_street + 1.10, z0 - 1.10, z1 + 1.10, y_eave=5.02, y_ridge=8.25, ridge_inset_z=3.4)
    add_cross_gable(bm_brick, bm_slate, x_track - 0.65, x_street + 0.65, -5.6, 5.6, y_eave=5.40, y_peak=8.55)
    #    Twin red-brick Maine chimneys with granite caps
    for chz in (-11.2, 11.2):
        box(bm_brick, 13.8, 15.8, 5.0, 9.20, chz - 0.75, chz + 0.75)
        box(bm_stone, 13.68, 15.92, 9.15, 9.40, chz - 0.88, chz + 0.88)

    # 5. Tall warm waiting-room windows with granite sills & lintels on trackside (-X) & College Ave (+X)
    win_zs = (-14.5, -11.2, -8.0, -3.2, 0.0, 3.2, 8.0, 11.2, 14.5)
    for wz in win_zs:
        is_center = abs(wz) <= 4.0
        wx_t = (x_track - 0.65) if is_center else x_track
        wx_s = (x_street + 0.65) if is_center else x_street
        hw = 0.82 if is_center else 0.72
        y_bot, y_top = (1.65, 3.85) if wz == 0.0 else (2.08, 3.82)
        sash(bm_iron, wx_t, wz, y_bot, y_top, hw, -1)
        sash(bm_iron, wx_s, wz, y_bot, y_top, hw, 1)
        box(bm_iron, wx_s + .06, wx_s + .14, 2.92, 3.0, wz - hw, wz + hw)
        # Trackside (-X)
        box(bm_win, wx_t - 0.06, wx_t + 0.06, y_bot, y_top, wz - hw, wz + hw)
        box(bm_iron, wx_t - 0.10, wx_t + 0.02, y_bot - 0.04, y_top + 0.04, wz - 0.05, wz + 0.05)
        box(bm_iron, wx_t - 0.10, wx_t + 0.02, 2.90, 2.98, wz - hw, wz + hw)
        box(bm_stone, wx_t - 0.18, wx_t + 0.06, y_bot - 0.14, y_bot, wz - hw - 0.12, wz + hw + 0.12)
        box(bm_stone, wx_t - 0.18, wx_t + 0.06, y_top, y_top + 0.22, wz - hw - 0.14, wz + hw + 0.14)
        # College Ave (+X)
        box(bm_win, wx_s - 0.06, wx_s + 0.06, y_bot, y_top, wz - hw, wz + hw)
        box(bm_iron, wx_s - 0.02, wx_s + 0.10, y_bot - 0.04, y_top + 0.04, wz - 0.05, wz + 0.05)
        box(bm_stone, wx_s - 0.06, wx_s + 0.18, y_bot - 0.14, y_bot, wz - hw - 0.12, wz + hw + 0.12)
        box(bm_stone, wx_s - 0.06, wx_s + 0.18, y_top, y_top + 0.22, wz - hw - 0.14, wz + hw + 0.14)

    entrance(bm_conc, bm_stone, bm_iron, bm_steel, bm_win, bm_slate, x_street + 0.65, 1, 14, 5.7)

    # 6. Illuminated station clock mounted in the trackside & street-side cross-gable dormers
    for cx, flip in ((x_track - 0.72, False), (x_street + 0.72, True)):
        r = 0.62
        cy = 6.72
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

    # 7. Covered College Avenue entry portico (+X) & trackside breezeway overhang (-X)
    box(bm_iron, x_street + 0.65, x_street + 3.10, 4.18, 4.42, -5.8, 5.8)
    for pz in (-5.2, -1.8, 1.8, 5.2):
        box(bm_stone, x_street + 2.55, x_street + 3.05, 0.96, 1.85, pz - 0.25, pz + 0.25)
        box(bm_iron, x_street + 2.68, x_street + 2.92, 1.85, 4.22, pz - 0.12, pz + 0.12)
    #    Warm entry porch lanterns
    for lz in (-3.2, 0.0, 3.2):
        box(bm_lamp, x_track - 0.95, x_track - 0.70, 3.85, 4.02, lz - 0.16, lz + 0.16)
        box(bm_lamp, x_street + 1.50, x_street + 1.95, 4.08, 4.19, lz - 0.20, lz + 0.20)

    # 8. Trackside (-X) and College Avenue (+X) Waterville, ME fascia boards
    add_board(bm_sign, uv_sign, bm_steel, x_track - 0.82, 4.55, 0.0, width=4.30, height=0.86, facing="x")
    add_board(bm_sign, uv_sign, bm_steel, x_street + 3.15, 4.62, 0.0, width=4.30, height=0.86, facing="x")


def build_downeaster_canopy_and_furniture(bm_conc, bm_slate, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign):
    """Build 148 m bracketed New England steel-and-slate Downeaster platform canopy on +X (left)."""
    cx = 4.55
    x_can_r, x_can_l = 2.30, 6.80  # Strictly clear of Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58]!
    y_soffit, y_roof = 4.25, 4.62
    z_start, z_end = -74.0, 74.0

    # 1. Canopy fascia, light-steel soffit & gently pitched slate rain cap
    box(bm_iron, x_can_r, x_can_l, y_soffit + 0.04, y_soffit + 0.24, z_start, z_end)
    box(bm_steel, x_can_r + 0.10, x_can_l - 0.10, y_soffit, y_soffit + 0.08, z_start + 0.08, z_end - 0.08)
    add_pitched_roof(bm_slate, x_can_r - 0.08, x_can_l + 0.08, z_start - 0.08, z_end + 0.08, y_eave=y_soffit + 0.22, y_ridge=y_roof + 0.36, ridge_inset_z=1.2)
    #    Longitudinal spine beam
    box(bm_iron, cx - 0.14, cx + 0.14, y_soffit - 0.22, y_soffit + 0.02, z_start + 0.4, z_end - 0.4)

    # 2. Single-row bracketed dark-iron columns on granite/concrete bases every 7.4 m
    col_zs = [z_start + 2.0 + k * 7.4 for k in range(20)]
    for cz in col_zs:
        box(bm_conc, cx - 0.24, cx + 0.24, 0.96, 1.38, cz - 0.24, cz + 0.24)
        box(bm_iron, cx - 0.11, cx + 0.11, 1.38, y_soffit - 0.18, cz - 0.11, cz + 0.11)
        add_beam_between(bm_iron, (cx, 3.20, cz), (x_can_r + 0.22, y_soffit - 0.04, cz), 0.09, 0.11)
        add_beam_between(bm_iron, (cx, 3.20, cz), (x_can_l - 0.22, y_soffit - 0.04, cz), 0.09, 0.11)
        box(bm_iron, x_can_r + 0.10, x_can_l - 0.10, y_soffit - 0.14, y_soffit, cz - 0.06, cz + 0.06)

    # 3. Warm under-canopy ceiling LED strips
    for cz in col_zs[:-1]:
        lz = cz + 3.7
        box(bm_lamp, cx - 0.15, cx + 0.15, y_soffit - 0.09, y_soffit + 0.01, lz - 0.95, lz + 0.95)

    # 4. Twin-post Amtrak Downeaster "Waterville, ME" platform signs facing Track 1 (-X)
    for sz in (-62.0, -24.0, 18.0, 52.0, 86.0):
        px = 3.40
        add_cylinder_post(bm_steel, px, sz - 1.25, 0.96, 3.20, r=0.070, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.25, 0.96, 3.20, r=0.070, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.90, sz, width=2.48, height=0.58, facing="x")

    # 5. Slatted platform benches flush at y = 0.96 m
    for zp in (-66.0, -40.0, -14.0, 12.0, 38.0, 64.0):
        add_slatted_bench(bm_iron, 5.65, zp)

    # 6. Platform lamp standards beyond canopy ends (strictly flush at y = 0.96 m)
    for zp in (-94.0, 94.0):
        px = 5.55
        box(bm_conc, px - 0.22, px + 0.22, 0.96, 1.32, zp - 0.22, zp + 0.22)
        add_cylinder_post(bm_steel, px, zp, 1.32, 5.35, r=0.090, segs=8)
        box(bm_steel, px - 0.70, px + 0.10, 5.26, 5.44, zp - 0.15, zp + 0.15)
        box(bm_lamp, px - 0.64, px - 0.18, 5.16, 5.28, zp - 0.13, zp + 0.13)


def build(out: str):
    reset_scene()
    root = make_group("WatervilleStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["waterville_concrete"] = make_pbr_material("waterville_concrete", "#c2bcb2", roughness=0.86)
    mats["waterville_brick"] = make_pbr_material("waterville_brick", "#9f4634", roughness=0.84)
    mats["waterville_stone"] = make_pbr_material("waterville_stone", "#b8b4ac", roughness=0.80)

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

    # Main platform on LEFT (+X / College Avenue) side [+1.68..+7.08]
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.08, -115.0, 115.0, ("neg", "pos"), ramp_z0=False)

    build_maine_central_headhouse(
        bm_conc, bm_brick, bm_stone, bm_slate, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock
    )
    build_downeaster_canopy_and_furniture(bm_conc, bm_slate, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 12 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_concrete_plinth", bm_conc, mats["waterville_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_maine_brick", bm_brick, mats["waterville_brick"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_granite_trim", bm_stone, mats["waterville_stone"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_slate_roof", bm_slate, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_canopy_iron_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_steel_soffit_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_waiting_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("waterville_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")
    finish_bm_mesh("station_gable_clocks", bm_clock, mats["clock_face"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.08, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="waterville_headhouse", alongMin=-20.0, alongMax=20.0, leftMin=8.2, leftMax=29.0),
        dict(name="platform0", alongMin=-115.0, alongMax=115.0, leftMin=1.65, leftMax=7.15),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-115, alongMaxM=115, leftMinM=1.68, leftMaxM=29.0),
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
