"""Hastings Amtrak / Burlington Station (HAS) — 1902 Thomas Rogers Kimball Spanish Colonial Revival depot.

Photo-verified against Wikimedia Commons (Category:Burlington Station (Hastings, Nebraska)):
  - File:Burlington_Station_(Hastings,_Nebraska)_from_SW_1.JPG (trackside south-west view: two-story hipped
    central block with warm grey-taupe stucco upper story, deep chocolate-brown Spanish barrel-tile roofs,
    single-story flanking wings, black wrought-iron perimeter fence with landscaped garden setback, covered
    breezeway to gabled Spanish-tile platform canopy on Y-braced timber/iron posts with HASTINGS gable sign)
  - File:Hastings_Amtrak_station.jpg (dusk close-up of gabled Spanish-tile platform canopy, Y-braced posts,
    under-eave warm lanterns, HASTINGS gable board, wrought-iron fence & red brick platform edge)
  - File:Burlington_Station_(Hastings,_Nebraska)_from_N.JPG (north street-side view: central projecting
    gabled clock pediment with round clock, carved corbels, framed upper sash window, chimney, paired
    clerestory windows with lattice muntins, wrap-around bracketed veranda colonnade, warm tan brick base)

Coordinate convention (odd station #145, platformSideInGame = +1 / left):
  +Z = along (eastbound 86.9 deg toward Harvard / Sutton / Crete / Lincoln)
  +X = left (NORTH side: Platform 0 [+1.68..+7.10], wrought-iron fence [+7.15], breezeway [+6.8..+20.5],
             1902 Spanish Colonial Revival Burlington Station headhouse [+20.0..+41.5])
  -X = right (SOUTH side: Track 2 at -4.20, swept [-5.82..-2.58] — kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform  -> heroAsphaltMat
  2. safety_tactile    -> heroTactileMat
  3. hastings_concrete -> heroLimestoneMat (*_concrete)
  4. hastings_brick    -> heroBrickMat     (*_brick — warm buff-tan lower brick story & paver strip)
  5. hastings_stone    -> heroLimestoneMat (*_stone — warm grey-taupe stucco upper walls & gable)
  6. sandstone_warm    -> heroSandstoneMat (carved corbels, window surrounds, cornice trim)
  7. roof_slate        -> heroSlateMat     (deep chocolate-brown Spanish barrel-tile roofs)
  8. iron_dark         -> heroIronMat      (Y-braced posts, veranda columns, wrought-iron fence, benches)
  9. window_glow       -> heroWindowMat    (sash windows & upper clerestory openings)
 10. lamp_glow         -> lampBulbMat      (warm under-eave lanterns & platform lamps)
 11. clock_face        -> clockMat         (central gable pediment station clock)
 12. sign_board        -> signMat          (Amtrak Hastings, NE platform boards & HASTINGS gable sign)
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


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.08, segs=8):
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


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
        # -X face (facing Track 1 on +X platform; looking from -X toward +X, left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
        # +X face (facing depot; looking from +X toward -X, left=+Z u=0, right=-Z u=1)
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


def add_hip_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, inset_x, inset_z, thick=0.18):
    """Build a solid hipped Spanish-tile roof block with overhang & ridge beam."""
    rx0, rx1 = x0 + inset_x, x1 - inset_x
    rz0, rz1 = z0 + inset_z, z1 - inset_z
    if rx1 < rx0:
        rx0 = rx1 = 0.5 * (x0 + x1)
    if rz1 < rz0:
        rz0 = rz1 = 0.5 * (z0 + z1)
    # Bottom eave ring
    b0 = bm.verts.new((x0, y_eave, z0))
    b1 = bm.verts.new((x1, y_eave, z0))
    b2 = bm.verts.new((x1, y_eave, z1))
    b3 = bm.verts.new((x0, y_eave, z1))
    # Top ridge ring
    t0 = bm.verts.new((rx0, y_ridge, rz0))
    t1 = bm.verts.new((rx1, y_ridge, rz0))
    t2 = bm.verts.new((rx1, y_ridge, rz1))
    t3 = bm.verts.new((rx0, y_ridge, rz1))
    # Outer slopes (CCW looking from outside)
    bm.faces.new((b0, b1, t1, t0))
    bm.faces.new((b1, b2, t2, t1))
    bm.faces.new((b2, b3, t3, t2))
    bm.faces.new((b3, b0, t0, t3))
    # Ridge cap & soffit underside
    if abs(rx1 - rx0) > 0.02 or abs(rz1 - rz0) > 0.02:
        bm.faces.new((t0, t1, t2, t3))
    bm.faces.new((b3, b2, b1, b0))
    # Subtle eave fascia skirt
    box(bm, x0, x1, y_eave - thick, y_eave + 0.04, z0, z0 + 0.16)
    box(bm, x0, x1, y_eave - thick, y_eave + 0.04, z1 - 0.16, z1)
    box(bm, x0, x0 + 0.16, y_eave - thick, y_eave + 0.04, z0, z1)
    box(bm, x1 - 0.16, x1, y_eave - thick, y_eave + 0.04, z0, z1)


def add_gable_roof_z(bm_roof, bm_trim, x0, x1, z0, z1, y_eave, y_ridge, thick=0.16):
    """Pitched gable roof whose ridge runs along Z (spanning X from x0 to x1)."""
    xm = 0.5 * (x0 + x1)
    # Left slope (x0 -> xm) & right slope (xm -> x1), both upper and soffit
    for sign, xe in ((-1, x0), (1, x1)):
        p0 = (xe, y_eave, z0)
        p1 = (xm, y_ridge, z0)
        p2 = (xm, y_ridge, z1)
        p3 = (xe, y_eave, z1)
        q0 = (xe, y_eave - thick, z0)
        q1 = (xm, y_ridge - thick, z0)
        q2 = (xm, y_ridge - thick, z1)
        q3 = (xe, y_eave - thick, z1)
        if sign < 0:
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p0, p3, p2, p1)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q0, q1, q2, q3)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q0, q3, p3, p0)])
        else:
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p1, p2, p3, p0)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q3, q2, q1, q0)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p0, p3, q3, q0)])
        # End bargeboards at z0 and z1
        for ze in (z0, z1):
            add_beam_between(bm_trim, (xe, y_eave - thick * 0.5, ze), (xm, y_ridge - thick * 0.5, ze), 0.14, thick)
    # Ridge tile cap
    box(bm_roof, xm - 0.16, xm + 0.16, y_ridge - 0.06, y_ridge + 0.14, z0 - 0.04, z1 + 0.04)


def add_gable_pediment_x(bm_wall, bm_roof, bm_trim, x_face, z0, z1, y_base, y_peak, depth_x, face_dir=-1):
    """Projecting triangular Mission/Spanish Colonial gable pediment facing -X (track) or +X (street)."""
    zm = 0.5 * (z0 + z1)
    x_back = x_face - face_dir * depth_x
    xa, xb = min(x_face, x_back), max(x_face, x_back)
    # Triangular gable prism
    f0 = bm_wall.verts.new((x_face, y_base, z0))
    f1 = bm_wall.verts.new((x_face, y_base, z1))
    f2 = bm_wall.verts.new((x_face, y_peak, zm))
    b0 = bm_wall.verts.new((x_back, y_base, z0))
    b1 = bm_wall.verts.new((x_back, y_base, z1))
    b2 = bm_wall.verts.new((x_back, y_peak, zm))
    if face_dir < 0:
        bm_wall.faces.new((f0, f1, f2))
        bm_wall.faces.new((b1, b0, b2))
        bm_wall.faces.new((b0, f0, f2, b2))
        bm_wall.faces.new((f1, b1, b2, f2))
    else:
        bm_wall.faces.new((f1, f0, f2))
        bm_wall.faces.new((b0, b1, b2))
        bm_wall.faces.new((f0, b0, b2, f2))
        bm_wall.faces.new((b1, f1, f2, b2))
    # Overhanging tile roof cap along both slopes of the pediment
    ox0, ox1 = xa - 0.42, xb + 0.42
    for z_end in (z0 - 0.45, z1 + 0.45):
        add_beam_between(bm_roof, (0.5 * (ox0 + ox1), y_base - 0.12, z_end), (0.5 * (ox0 + ox1), y_peak + 0.18, zm), abs(ox1 - ox0), 0.22)
        add_beam_between(bm_trim, (x_face + face_dir * 0.16, y_base - 0.18, z_end), (x_face + face_dir * 0.16, y_peak + 0.04, zm), 0.16, 0.18)


def add_clock_disc(bm_clock, uv_clock, bm_trim, cx, cy, cz, radius, face_dir=-1, segs=16):
    """Circular white station clock mounted on the gable pediment facing -X or +X."""
    # Molded sandstone bezel frame
    box(bm_trim, cx - 0.10, cx + 0.10, cy - radius - 0.16, cy + radius + 0.16, cz - radius - 0.16, cz + radius + 0.16)
    x_dial = cx + face_dir * 0.12
    ring = []
    for i in range(segs):
        ang = 2 * math.pi * i / segs
        if face_dir < 0:
            v = bm_clock.verts.new((x_dial, cy + radius * math.sin(ang), cz + radius * math.cos(ang)))
        else:
            v = bm_clock.verts.new((x_dial, cy + radius * math.sin(ang), cz - radius * math.cos(ang)))
        ring.append((v, 0.5 + 0.48 * math.cos(ang), 0.5 + 0.48 * math.sin(ang)))
    face = bm_clock.faces.new([r[0] for r in ring])
    for loop, (_, u, v) in zip(face.loops, ring):
        loop[uv_clock].uv = (u, v)


def build_burlington_headhouse(
    bm_conc, bm_brick, bm_stucco, bm_trim, bm_roof, bm_iron, bm_win, bm_lamp, bm_clock, uv_clock, bm_sign, uv_sign
):
    """Build 1902 Thomas Rogers Kimball Spanish Colonial Revival Burlington Station.

    Positioned strictly on the +X (NORTH / left) side matching OSM way/267599294:
      - Main two-story central pavilion: x in [+21.5, +38.5], z in [-16.0, +16.0]
      - Single-story east & west wings:  x in [+22.5, +38.5], z in [-38.0..-16.0] and [+16.0..+37.5]
      - Continuous bracketed Spanish-tile veranda colonnade wrapping all four facades
      - Central projecting gabled clock pediments on BOTH trackside (-X) and street-side (+X)
      - Trackside covered Spanish-tile breezeway connecting depot (+21.5) to platform canopy (+6.5)
    """
    x_tr, x_st = 21.5, 38.5
    z_c0, z_c1 = -16.0, 16.0
    z_w0, z_e1 = -38.0, 37.5

    # 1. Deep concrete foundation plinth plunging <= -2.4 m below railhead (ground contact gate!)
    box(bm_conc, x_tr - 2.8, x_st + 2.8, -2.4, 0.96, z_w0 - 2.0, z_e1 + 2.0)

    # 2. Ground-story warm tan-buff brick walls across full depot footprint (y = 0.96..4.10 m)
    box(bm_brick, x_tr, x_st, 0.96, 4.10, z_c0, z_c1)
    box(bm_brick, x_tr + 1.0, x_st, 0.96, 3.85, z_w0, z_c0)
    box(bm_brick, x_tr + 1.0, x_st, 0.96, 3.85, z_c1, z_e1)
    #    Stone base water-table plinth & stringcourse band
    box(bm_trim, x_tr - 0.08, x_st + 0.08, 0.96, 1.38, z_c0 - 0.08, z_c1 + 0.08)
    box(bm_trim, x_tr + 0.92, x_st + 0.08, 0.96, 1.38, z_w0 - 0.08, z_e1 + 0.08)

    # 3. Upper-story grey-taupe stucco clerestory pavilion (y = 4.10..6.95 m, central block z in [-16..+16])
    box(bm_stucco, x_tr + 0.4, x_st - 0.4, 4.10, 6.95, z_c0 + 0.4, z_c1 - 0.4)
    #    Central projecting two-story pediment bay (z in [-5.4..+5.4]) on trackside & street-side
    box(bm_stucco, x_tr - 0.8, x_st + 0.8, 3.95, 7.10, -5.4, 5.4)
    #    Deep hipped Spanish clay barrel-tile main roof over central two-story block (y = 6.75 -> 9.40 m)
    add_hip_roof(bm_roof, x_tr - 0.9, x_st + 0.9, z_c0 - 0.9, z_c1 + 0.9, 6.75, 9.40, 6.2, 6.2)

    # 4. Central Mission / Spanish Colonial gabled clock pediments (BOTH -X trackside & +X street-side!)
    add_gable_pediment_x(bm_stucco, bm_roof, bm_trim, x_tr - 0.8, -5.4, 5.4, 7.05, 9.85, 3.4, face_dir=-1)
    add_gable_pediment_x(bm_stucco, bm_roof, bm_trim, x_st + 0.8, -5.4, 5.4, 7.05, 9.85, 3.4, face_dir=1)
    #    Signature round station clock & framed upper sash window + decorative corbels (north.jpg!)
    for face_x, fdir in ((x_tr - 0.8, -1), (x_st + 0.8, 1)):
        add_clock_disc(bm_clock, uv_clock, bm_trim, face_x, 8.58, 0.0, radius=0.58, face_dir=fdir)
        # Framed central upper sash window beneath the clock
        wx = face_x + fdir * 0.06
        box(bm_trim, wx - 0.10, wx + 0.10, 4.95, 7.15, -1.55, 1.55)
        box(bm_win, wx - 0.13, wx + 0.13, 5.15, 6.92, -1.25, 1.25)
        box(bm_iron, wx - 0.15, wx + 0.15, 6.00, 6.10, -1.28, 1.28)
        # Flanking carved sandstone corbels & mini tile hoods at corners of the pediment bay
        for cz in (-4.4, 4.4):
            box(bm_trim, face_x + fdir * 0.10 - 0.26, face_x + fdir * 0.10 + 0.26, 6.10, 7.05, cz - 0.42, cz + 0.42)
            box(bm_roof, face_x + fdir * 0.15 - 0.45, face_x + fdir * 0.15 + 0.45, 7.05, 7.30, cz - 0.75, cz + 0.75)

    #    Tall masonry chimney rising beside the north-west slope (visible in north.jpg!)
    box(bm_stucco, x_tr + 4.5, x_tr + 6.0, 6.80, 10.65, -8.5, -7.0)
    box(bm_trim, x_tr + 4.35, x_tr + 6.15, 10.55, 10.85, -8.65, -6.85)

    # 5. Upper-story square clerestory windows with lattice muntins along both central faces (north.jpg!)
    for face_x, fdir in ((x_tr + 0.4, -1), (x_st - 0.4, 1)):
        for wz in (-13.2, -10.8, -8.4, 8.4, 10.8, 13.2):
            wx = face_x + fdir * 0.04
            box(bm_trim, wx - 0.08, wx + 0.08, 5.20, 6.38, wz - 0.72, wz + 0.72)
            box(bm_win, wx - 0.11, wx + 0.11, 5.32, 6.26, wz - 0.58, wz + 0.58)
            box(bm_iron, wx - 0.13, wx + 0.13, 5.75, 5.83, wz - 0.60, wz + 0.60)
            box(bm_iron, wx - 0.13, wx + 0.13, 5.30, 6.28, wz - 0.04, wz + 0.04)

    # 6. Single-story east & west wing hipped Spanish-tile roofs (y = 3.70 -> 6.30 m)
    add_hip_roof(bm_roof, x_tr - 1.4, x_st + 2.4, z_w0 - 2.0, z_c0 + 0.5, 3.70, 6.35, 6.0, 5.5)
    add_hip_roof(bm_roof, x_tr - 1.4, x_st + 2.4, z_c1 - 0.5, z_e1 + 2.0, 3.70, 6.35, 6.0, 5.5)

    # 7. Continuous deep overhanging Spanish-tile veranda colonnade wrapping central block (y = 3.55..4.45 m)
    for vx0, vx1, col_x, fdir in ((x_tr - 2.8, x_tr + 0.2, x_tr - 2.35, -1), (x_st - 0.2, x_st + 2.8, x_st + 2.35, 1)):
        # Sloped lean-to veranda skirt roof
        y_outer, y_inner = 3.65, 4.65
        for za, zb in ((z_c0 - 0.4, z_c1 + 0.4),):
            p0 = (vx0, y_outer if fdir < 0 else y_inner, za)
            p1 = (vx1, y_inner if fdir < 0 else y_outer, za)
            p2 = (vx1, y_inner if fdir < 0 else y_outer, zb)
            p3 = (vx0, y_outer if fdir < 0 else y_inner, zb)
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p0, p3, p2, p1)])
            q0, q1, q2, q3 = ((x, y - 0.18, z) for (x, y, z) in (p0, p1, p2, p3))
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q0, q1, q2, q3)])
            # Eave fascia beam
            box(bm_iron, col_x - 0.14, col_x + 0.14, 3.45, 3.70, z_w0 - 1.4, z_e1 + 1.4)
        # Slender dark-iron/timber veranda columns with angled brackets every 4.2 m
        for cz in [z_w0 + 1.0 + k * 4.2 for k in range(19)]:
            if cz > z_e1 - 0.5:
                continue
            box(bm_conc, col_x - 0.20, col_x + 0.20, 0.96, 1.32, cz - 0.20, cz + 0.20)
            box(bm_iron, col_x - 0.10, col_x + 0.10, 1.32, 3.55, cz - 0.10, cz + 0.10)
            add_beam_between(bm_iron, (col_x, 2.90, cz), (col_x, 3.52, cz - 0.55), 0.08, 0.09)
            add_beam_between(bm_iron, (col_x, 2.90, cz), (col_x, 3.52, cz + 0.55), 0.08, 0.09)
        # Warm ground-floor depot windows & waiting-room doorway bays
        for wz in (-31.0, -25.0, -19.5, -13.0, -8.5, -3.5, 0.0, 3.5, 8.5, 13.0, 19.5, 25.0, 31.0):
            wx = (x_tr if abs(wz) < 16 else x_tr + 1.0) if fdir < 0 else x_st
            box(bm_trim, wx + fdir * 0.04 - 0.08, wx + fdir * 0.04 + 0.08, 1.55, 3.30, wz - 0.95, wz + 0.95)
            box(bm_win, wx + fdir * 0.06 - 0.09, wx + fdir * 0.06 + 0.09, 1.65, 3.18, wz - 0.80, wz + 0.80)
        # Warm under-veranda ceiling lanterns
        for lz in (-22.0, -11.0, 0.0, 11.0, 22.0):
            box(bm_lamp, col_x - 0.18, col_x + 0.18, 3.38, 3.48, lz - 0.18, lz + 0.18)

    # 8. Trackside Covered Breezeway connecting the depot (-X) to the platform canopy (x in [+6.2..+20.2], z in [-5.4..+3.4])
    bz0, bz1 = -5.4, 3.4
    box(bm_conc, 6.2, 20.6, -1.8, 0.96, bz0 - 0.4, bz1 + 0.4)
    #    Low gabled Spanish-tile breezeway roof running east-west across X
    ym_b, ye_b, yr_b = 0.5 * (bz0 + bz1), 3.62, 4.75
    for sign, ze in ((-1, bz0 - 0.5), (1, bz1 + 0.5)):
        p0 = (6.0, ye_b, ze)
        p1 = (6.0, yr_b, ym_b)
        p2 = (20.4, yr_b, ym_b)
        p3 = (20.4, ye_b, ze)
        q0, q1, q2, q3 = ((x, y - 0.15, z) for (x, y, z) in (p0, p1, p2, p3))
        if sign < 0:
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p0, p1, p2, p3)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q3, q2, q1, q0)])
        else:
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (p3, p2, p1, p0)])
            bm_roof.faces.new([bm_roof.verts.new(p) for p in (q0, q1, q2, q3)])
    #    Breezeway side posts + warm lanterns
    for bx in (9.5, 13.5, 17.5):
        for bz in (bz0 + 0.35, bz1 - 0.35):
            box(bm_iron, bx - 0.10, bx + 0.10, 0.96, 3.55, bz - 0.10, bz + 0.10)
            add_beam_between(bm_iron, (bx, 2.85, bz), (bx, 3.55, bz + (0.55 if bz < ym_b else -0.55)), 0.08, 0.08)
        box(bm_lamp, bx - 0.16, bx + 0.16, 3.45, 3.56, ym_b - 0.16, ym_b + 0.16)

    #    Depot fascia Amtrak board on north street-side & trackside pediment
    add_board(bm_sign, uv_sign, bm_iron, x_tr - 2.60, 3.92, 0.0, width=3.20, height=0.62, facing="x")
    add_board(bm_sign, uv_sign, bm_iron, x_st + 2.60, 3.92, 0.0, width=3.20, height=0.62, facing="x")


def build_platform_canopy_and_furniture(bm_conc, bm_brick, bm_roof, bm_iron, bm_lamp, bm_sign, uv_sign):
    """Build Hastings' signature Y-braced gabled Spanish-tile platform canopy, wrought-iron fence & Amtrak signage.

    Matches File:Burlington_Station_(Hastings,_Nebraska)_from_SW_1.JPG & File:Hastings_Amtrak_station.jpg:
      - Gabled chocolate-brown Spanish clay tile canopy along the platform (x in [+2.30..+6.80], z in [-28..+24])
      - Single center row of Y-braced dark timber/iron columns at x = +4.55 m with 4-way diagonal knee braces
      - Warm glowing lanterns tucked under the eaves
      - Signature HASTINGS station board mounted under the south/west & east gable ends + twin-post Amtrak signs
      - Black wrought-iron decorative perimeter fence along x = +7.10 m separating garden from platform (with open gate at breezeway!)
    """
    cx = 4.55
    x0, x1 = 2.35, 6.75  # Strictly >= +2.35 m (> 0.73 m clear of Track 1 clearance envelope at +1.62 m!)
    z0, z1 = -28.0, 24.0
    y_eave, y_ridge = 3.62, 4.82

    # 1. Red-brick edge paving inlay along platform boarding zone (seen in sw1.jpg & platform.jpg!)
    box(bm_brick, 2.25, 6.80, 0.94, 0.965, -45.0, 45.0)

    # 2. Gabled Spanish-tile platform canopy roof
    add_gable_roof_z(bm_roof, bm_iron, x0, x1, z0, z1, y_eave, y_ridge, thick=0.15)
    #    Longitudinal purlin & ridge beam
    box(bm_iron, cx - 0.12, cx + 0.12, y_eave - 0.10, y_eave + 0.12, z0 + 0.3, z1 - 0.3)

    # 3. Single-row Y-braced dark columns every 6.5 m (signature feature in platform.jpg!)
    col_zs = [z0 + 1.5 + k * 6.5 for k in range(8)] + [z1 - 1.5]
    for cz in col_zs:
        box(bm_conc, cx - 0.24, cx + 0.24, 0.96, 1.32, cz - 0.24, cz + 0.24)
        box(bm_iron, cx - 0.13, cx + 0.13, 1.32, y_eave + 0.45, cz - 0.13, cz + 0.13)
        # Transverse Y-braces fanning to left & right eaves
        add_beam_between(bm_iron, (cx, 2.72, cz), (x0 + 0.25, y_eave - 0.05, cz), 0.10, 0.11)
        add_beam_between(bm_iron, (cx, 2.72, cz), (x1 - 0.25, y_eave - 0.05, cz), 0.10, 0.11)
        # Longitudinal knee braces along Z
        if cz > z0 + 2.0:
            add_beam_between(bm_iron, (cx, 2.75, cz), (cx, y_eave - 0.02, cz - 1.15), 0.09, 0.10)
        if cz < z1 - 2.0:
            add_beam_between(bm_iron, (cx, 2.75, cz), (cx, y_eave - 0.02, cz + 1.15), 0.09, 0.10)
        # Transverse tie beam under the gable rafters
        box(bm_iron, x0 + 0.18, x1 - 0.18, y_eave - 0.14, y_eave + 0.02, cz - 0.07, cz + 0.07)

    # 4. Warm glowing lanterns under both canopy eaves (seen glowing warmly in platform.jpg!)
    for cz in col_zs[:-1]:
        lz = cz + 3.25
        box(bm_lamp, x0 + 0.45, x0 + 0.75, y_eave - 0.20, y_eave - 0.06, lz - 0.15, lz + 0.15)
        box(bm_lamp, x1 - 0.75, x1 - 0.45, y_eave - 0.20, y_eave - 0.06, lz - 0.15, lz + 0.15)

    # 5. Signature HASTINGS gable-end boards mounted cleanly under both canopy gable ends (sw1.jpg & platform.jpg!)
    add_board(bm_sign, uv_sign, bm_iron, cx, 3.42, z0 + 0.25, width=2.40, height=0.52, facing="z")
    add_board(bm_sign, uv_sign, bm_iron, cx, 3.42, z1 - 0.25, width=2.40, height=0.52, facing="z")

    # 6. Twin-post Amtrak "Hastings, NE" platform signs facing Track 1 (-X), visible from seated WINDOW view!
    for sz in (-80.0, -44.0, 2.0, 42.0, 80.0):
        px = 3.45 if abs(sz) > 30 else 3.15
        add_cylinder_post(bm_iron, px, sz - 1.28, 0.96, 3.18, r=0.068, segs=8)
        add_cylinder_post(bm_iron, px, sz + 1.28, 0.96, 3.18, r=0.068, segs=8)
        add_board(bm_sign, uv_sign, bm_iron, px, 2.86, sz, width=2.50, height=0.56, facing="x")

    # 7. Black wrought-iron perimeter fence along x = +7.02 m (with open gate at breezeway z in [-4.5..+2.5])
    fx = 7.02
    for za, zb in ((-92.0, -4.5), (2.5, 92.0)):
        # Top & bottom horizontal rails
        box(bm_iron, fx - 0.04, fx + 0.04, 2.58, 2.66, za, zb)
        box(bm_iron, fx - 0.04, fx + 0.04, 1.12, 1.18, za, zb)
        # Main fence posts every 3.5 m & slender pickets every 0.85 m
        zp = za
        while zp <= zb + 0.05:
            box(bm_iron, fx - 0.06, fx + 0.06, 0.96, 2.74, zp - 0.06, zp + 0.06)
            zp += 3.5
        zk = za + 0.85
        while zk < zb - 0.2:
            box(bm_iron, fx - 0.025, fx + 0.025, 1.14, 2.62, zk - 0.025, zk + 0.025)
            zk += 0.85

    # 8. Slatted platform benches seated strictly flush at y = 0.96 m
    for zp in (-70.0, -34.0, -14.0, 12.0, 34.0, 70.0):
        add_slatted_bench(bm_iron, 5.75, zp)

    # 9. Historic dark-iron globe lamp standards along the open platform wings (flush at y = 0.96 m)
    for zp in (-95.0, -60.0, -36.0, 34.0, 62.0, 95.0):
        px = 5.65
        box(bm_conc, px - 0.22, px + 0.22, 0.96, 1.28, zp - 0.22, zp + 0.22)
        add_cylinder_post(bm_iron, px, zp, 1.28, 4.95, r=0.085, segs=8)
        box(bm_iron, px - 0.65, px + 0.12, 4.86, 5.02, zp - 0.14, zp + 0.14)
        box(bm_lamp, px - 0.62, px - 0.26, 4.62, 4.88, zp - 0.16, zp + 0.16)


def build(out: str):
    reset_scene()
    root = make_group("HastingsStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["hastings_concrete"] = make_pbr_material("hastings_concrete", "#c5bfb4", roughness=0.86)
    mats["hastings_brick"] = make_pbr_material("hastings_brick", "#a88267", roughness=0.82)
    mats["hastings_stone"] = make_pbr_material("hastings_stone", "#9c968b", roughness=0.78)
    mats["roof_slate"] = make_pbr_material("roof_slate", "#4c352d", roughness=0.76)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_stucco = bmesh.new()
    bm_trim = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Main concrete boarding platform on LEFT (+X / North) side [+1.68..+7.10] (clear of Track 1 & Track 2!)
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.10, -115.0, 115.0, ("neg",), ramp_z0=False)

    build_burlington_headhouse(
        bm_conc, bm_brick, bm_stucco, bm_trim, bm_roof, bm_iron, bm_win, bm_lamp, bm_clock, uv_clock, bm_sign, uv_sign
    )
    build_platform_canopy_and_furniture(bm_conc, bm_brick, bm_roof, bm_iron, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 12 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_concrete_plinth", bm_conc, mats["hastings_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_depot_brick", bm_brick, mats["hastings_brick"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_stucco_walls", bm_stucco, mats["hastings_stone"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_sandstone_trim", bm_trim, mats["sandstone_warm"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_tile_roof", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_iron_canopy_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_depot_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("hastings_gable_clock", bm_clock, mats["clock_face"], root, uv_mode="keep")
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.10, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="hastings_headhouse", alongMin=-40.5, alongMax=40.5, leftMin=1.8, leftMax=45.0),
        dict(name="platform0", alongMin=-115.0, alongMax=115.0, leftMin=1.65, leftMax=7.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-115, alongMaxM=115, leftMinM=1.68, leftMaxM=44.5),
        ),
    )
    # Place all 4 travelers cleanly on Platform 0 (+X left side, strictly clear of Track 1!)
    import bpy
    for i, tz in enumerate((-22.0, -4.0, 14.0, 34.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (3.60, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
