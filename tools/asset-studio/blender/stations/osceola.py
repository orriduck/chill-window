"""Osceola Amtrak Station (OSC) — Historic 1907 CB&Q Prairie/Craftsman brick combination depot.

Photo-verified against Wikimedia Commons:
  - File:Osceola_station,_July_2016.jpg (trackside brick facade, limestone water table & belt course,
    projecting operator's telegraph bay window, steep dark-green shingled cross-gable over double freight
    doors, deep overhanging hipped roof with heavy angled knee brackets, brick chimney, twin-post Amtrak sign)
  - File:Osceola_Iowa_Station_Amtrak.jpg (view from eastbound California Zephyr: twin-post Osceola, IA sign,
    illuminated Amtrak timetable/route-map kiosk, platform brick coping & yellow safety stripe)
  - File:Chicago,_Burlington_and_Quincy_Railroad_(CB&Q)_Depot_Osceola,_IA_(38231893714).jpg (street-side
    251 N Main St elevation with matching central cross-gable, ADA ramp, continuous limestone bands)
  - File:Osceola_Amtrak_Station_platform.jpg (Superliner boarding on low concrete platform with yellow stripe)

Coordinate convention (even station #148, platformSideInGame = -1 / right):
  +Z = along (eastbound ENE 55.2 deg toward Chariton / Ottumwa / Burlington / Galesburg)
  -X = right (SE side: Platform 0 [-7.10..-1.68], 1907 CB&Q brick depot [-19.6..-7.6])
  +X = left (NW side: Track 2 at +4.20, swept [+2.58..+5.82] — kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform   -> heroAsphaltMat
  2. safety_tactile     -> heroTactileMat
  3. osceola_concrete   -> heroLimestoneMat (*_concrete)
  4. osceola_brick      -> heroBrickMat     (*_brick)
  5. osceola_limestone  -> heroLimestoneMat (*_limestone)
  6. roof_slate         -> heroSlateMat
  7. iron_dark          -> heroIronMat
  8. steel_brushed      -> heroSteelMat
  9. window_glow        -> heroWindowMat
 10. lamp_glow          -> lampBulbMat
 11. sign_board         -> signMat (Amtrak Osceola, IA)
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


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.09, segs=8):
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
        # +X face (outward normal +X facing Track 1; looking from +X toward -X, left=+Z u=0, right=-Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.062, cy + hh, cz + hw),
                    (cx + 0.062, cy - hh, cz + hw),
                    (cx + 0.062, cy - hh, cz - hw),
                    (cx + 0.062, cy + hh, cz - hw))
        # -X face (outward normal -X facing depot; looking from -X toward +X, left=-Z u=0, right=+Z u=1)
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


def add_hipped_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, inset_x, inset_z):
    """Four-sided hipped roof prism with flat soffit underside."""
    b0 = bm.verts.new((x0, y_eave, z0))
    b1 = bm.verts.new((x1, y_eave, z0))
    b2 = bm.verts.new((x1, y_eave, z1))
    b3 = bm.verts.new((x0, y_eave, z1))
    rx0, rx1 = x0 + inset_x, x1 - inset_x
    rz0, rz1 = z0 + inset_z, z1 - inset_z
    t0 = bm.verts.new((rx0, y_ridge, rz0))
    t1 = bm.verts.new((rx1, y_ridge, rz0))
    t2 = bm.verts.new((rx1, y_ridge, rz1))
    t3 = bm.verts.new((rx0, y_ridge, rz1))
    bm.faces.new((b0, b1, t1, t0))
    bm.faces.new((b1, b2, t2, t1))
    bm.faces.new((b2, b3, t3, t2))
    bm.faces.new((b3, b0, t0, t3))
    bm.faces.new((t0, t1, t2, t3))
    bm.faces.new((b3, b2, b1, b0))


def add_cross_gable_pos_x(bm_roof, bm_trim, x_face, x_back, z_mid, half_w, y_eave, y_peak, overhang=0.55):
    """Triangular cross-gable facing +X (toward Track 1) with dark-green shingled tympanum."""
    # Tympanum prism
    v0 = bm_trim.verts.new((x_face, y_eave, z_mid - half_w))
    v1 = bm_trim.verts.new((x_face, y_eave, z_mid + half_w))
    v2 = bm_trim.verts.new((x_face, y_peak - 0.16, z_mid))
    v3 = bm_trim.verts.new((x_face - 0.35, y_eave, z_mid - half_w))
    v4 = bm_trim.verts.new((x_face - 0.35, y_eave, z_mid + half_w))
    v5 = bm_trim.verts.new((x_face - 0.35, y_peak - 0.16, z_mid))
    bm_trim.faces.new((v0, v1, v2))
    bm_trim.faces.new((v3, v5, v4))
    bm_trim.faces.new((v0, v2, v5, v3))
    bm_trim.faces.new((v2, v1, v4, v5))
    bm_trim.faces.new((v0, v3, v4, v1))

    # Pitched shingled roof planes overhanging the gable triangle toward +X
    gx1 = x_face + overhang
    gx0 = x_back
    t = 0.22
    for side in (-1, 1):
        za = z_mid + side * (half_w + 0.55)
        zb = z_mid
        p0 = bm_roof.verts.new((gx0, y_eave - 0.10, za))
        p1 = bm_roof.verts.new((gx1, y_eave - 0.10, za))
        p2 = bm_roof.verts.new((gx1, y_peak, zb))
        p3 = bm_roof.verts.new((gx0, y_peak, zb))
        q0 = bm_roof.verts.new((gx0, y_eave - 0.10 - t, za))
        q1 = bm_roof.verts.new((gx1, y_eave - 0.10 - t, za))
        q2 = bm_roof.verts.new((gx1, y_peak - t, zb))
        q3 = bm_roof.verts.new((gx0, y_peak - t, zb))
        if side < 0:
            bm_roof.faces.new((p0, p1, p2, p3))
            bm_roof.faces.new((q3, q2, q1, q0))
            bm_roof.faces.new((p0, p3, q3, q0))
            bm_roof.faces.new((p1, q1, q2, p2))
            bm_roof.faces.new((p0, q0, q1, p1))
        else:
            bm_roof.faces.new((p3, p2, p1, p0))
            bm_roof.faces.new((q0, q1, q2, q3))
            bm_roof.faces.new((p3, p0, q0, q3))
            bm_roof.faces.new((p2, q2, q1, p1))
            bm_roof.faces.new((p1, q1, q0, p0))


def add_cross_gable_neg_x(bm_roof, bm_trim, x_face, x_back, z_mid, half_w, y_eave, y_peak, overhang=0.55):
    """Triangular cross-gable facing -X (toward 251 N Main St parking lot)."""
    v0 = bm_trim.verts.new((x_face, y_eave, z_mid - half_w))
    v1 = bm_trim.verts.new((x_face, y_eave, z_mid + half_w))
    v2 = bm_trim.verts.new((x_face, y_peak - 0.16, z_mid))
    v3 = bm_trim.verts.new((x_face + 0.35, y_eave, z_mid - half_w))
    v4 = bm_trim.verts.new((x_face + 0.35, y_eave, z_mid + half_w))
    v5 = bm_trim.verts.new((x_face + 0.35, y_peak - 0.16, z_mid))
    bm_trim.faces.new((v0, v2, v1))
    bm_trim.faces.new((v3, v4, v5))
    bm_trim.faces.new((v0, v3, v5, v2))
    bm_trim.faces.new((v2, v5, v4, v1))
    bm_trim.faces.new((v0, v1, v4, v3))

    gx0 = x_face - overhang
    gx1 = x_back
    t = 0.22
    for side in (-1, 1):
        za = z_mid + side * (half_w + 0.55)
        zb = z_mid
        p0 = bm_roof.verts.new((gx0, y_eave - 0.10, za))
        p1 = bm_roof.verts.new((gx1, y_eave - 0.10, za))
        p2 = bm_roof.verts.new((gx1, y_peak, zb))
        p3 = bm_roof.verts.new((gx0, y_peak, zb))
        q0 = bm_roof.verts.new((gx0, y_eave - 0.10 - t, za))
        q1 = bm_roof.verts.new((gx1, y_eave - 0.10 - t, za))
        q2 = bm_roof.verts.new((gx1, y_peak - t, zb))
        q3 = bm_roof.verts.new((gx0, y_peak - t, zb))
        if side < 0:
            bm_roof.faces.new((p0, p1, p2, p3))
            bm_roof.faces.new((q3, q2, q1, q0))
            bm_roof.faces.new((p0, p3, q3, q0))
            bm_roof.faces.new((p1, q1, q2, p2))
            bm_roof.faces.new((p0, q0, q1, p1))
        else:
            bm_roof.faces.new((p3, p2, p1, p0))
            bm_roof.faces.new((q0, q1, q2, q3))
            bm_roof.faces.new((p3, p0, q0, q3))
            bm_roof.faces.new((p2, q2, q1, p1))
            bm_roof.faces.new((p1, q1, q0, p0))


def build_headhouse(bm_conc, bm_brick, bm_stone, bm_roof, bm_iron, bm_win, bm_lamp):
    """Build 1907 CB&Q Osceola Brick Depot (OSM way/498093709, x in [-23.8, -12.4], z in [-14.2, +21.2]).

    Strictly clears Track 2 swept envelope [-10.38..-7.14] with > 0.25 m margin on roof eaves & bay window.
    """
    x_back, x_front = -23.8, -12.4
    z0, z1 = -14.2, 21.2

    # 1. Foundation concrete plinth plunging <= -2.4 m below railhead (ground contact safety, clear of Track 2!)
    box(bm_conc, x_back - 1.2, -10.70, -2.4, 0.96, z0 - 1.4, z1 + 1.4)

    # 2. Continuous cream limestone water table base (y = 0.96..1.38 m)
    box(bm_stone, x_back - 0.08, x_front + 0.08, 0.96, 1.38, z0 - 0.08, z1 + 0.08)

    # 3. Lower reddish-brown CB&Q brick wall (y = 1.38..2.06 m)
    box(bm_brick, x_back, x_front, 1.38, 2.06, z0, z1)

    # 4. Iconic continuous wrapping cream limestone window-sill belt course (y = 2.06..2.24 m)
    box(bm_stone, x_back - 0.10, x_front + 0.10, 2.06, 2.24, z0 - 0.10, z1 + 0.10)

    # 5. Upper reddish-brown brick wall (y = 2.24..4.15 m) + subtle brick header course
    box(bm_brick, x_back, x_front, 2.24, 4.15, z0, z1)

    # 6. Projecting trackside telegraph operator's bay window (x in [-12.4, -11.30], z in [+0.4, +5.6])
    #    Matches File:Osceola_station,_July_2016.jpg (between waiting room & baggage doors)
    bay_x = -11.30
    bay_z0, bay_z1 = 0.4, 5.6
    box(bm_stone, x_front, bay_x + 0.06, 0.96, 1.38, bay_z0 - 0.06, bay_z1 + 0.06)
    box(bm_brick, x_front, bay_x, 1.38, 2.06, bay_z0, bay_z1)
    box(bm_stone, x_front, bay_x + 0.08, 2.06, 2.24, bay_z0 - 0.08, bay_z1 + 0.08)
    box(bm_brick, x_front, bay_x, 2.24, 4.15, bay_z0, bay_z1)
    #    Three tall narrow operator bay windows on +X face + side windows on ±Z faces
    for wz in (1.5, 3.0, 4.5):
        box(bm_win, bay_x - 0.06, bay_x + 0.06, 2.28, 3.80, wz - 0.48, wz + 0.48)
        box(bm_iron, bay_x - 0.02, bay_x + 0.10, 2.24, 3.86, wz - 0.56, wz - 0.46)
        box(bm_iron, bay_x - 0.02, bay_x + 0.10, 2.24, 3.86, wz + 0.46, wz + 0.56)
        box(bm_iron, bay_x - 0.02, bay_x + 0.10, 3.78, 3.90, wz - 0.56, wz + 0.56)

    # 7. Trackside (+X) Waiting Room triple-pane windows (z in [+7..+20], left side of photo)
    for wz in (10.2, 16.4):
        box(bm_win, x_front - 0.06, x_front + 0.06, 2.28, 3.78, wz - 1.65, wz + 1.65)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.24, 3.86, wz - 1.75, wz - 1.62)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.24, 3.86, wz + 1.62, wz + 1.75)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.24, 3.86, wz - 0.58, wz - 0.48)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.24, 3.86, wz + 0.48, wz + 0.58)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 3.30, 3.40, wz - 1.75, wz + 1.75)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 3.76, 3.88, wz - 1.75, wz + 1.75)
    #    Passenger entry doorway between waiting-room windows (z = 13.3)
    box(bm_iron, x_front - 0.04, x_front + 0.10, 0.96, 3.68, 12.6, 14.0)
    box(bm_win, x_front - 0.02, x_front + 0.12, 2.15, 3.55, 12.76, 13.84)

    # 8. Trackside (+X) Baggage / Freight double paneled dark-green doors (z in [-11.5..-2.0])
    #    Matches File:Osceola_station,_July_2016.jpg (two tall recessed green freight doors + high transom lights)
    for dz in (-9.6, -4.4):
        box(bm_iron, x_front - 0.04, x_front + 0.12, 1.02, 3.75, dz - 1.25, dz + 1.25)
        box(bm_win, x_front - 0.02, x_front + 0.14, 3.22, 3.66, dz - 1.12, dz + 1.12)
        box(bm_stone, x_front, x_front + 0.24, 0.96, 1.08, dz - 1.35, dz + 1.35)
    #    Small high baggage-office windows flanking freight doors
    for wz in (-7.0, -1.6):
        box(bm_win, x_front - 0.06, x_front + 0.06, 2.55, 3.65, wz - 0.45, wz + 0.45)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.50, 3.72, wz - 0.54, wz - 0.44)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 2.50, 3.72, wz + 0.44, wz + 0.54)
        box(bm_iron, x_front - 0.02, x_front + 0.10, 3.64, 3.74, wz - 0.54, wz + 0.54)

    # 9. Street-side (-X, 251 N Main St) windows, central entrance & ADA concrete ramp
    for wz in (-9.8, -5.0, 7.6, 12.8, 17.5):
        box(bm_win, x_back - 0.06, x_back + 0.06, 2.28, 3.76, wz - 1.35, wz + 1.35)
        box(bm_iron, x_back - 0.10, x_back + 0.02, 2.24, 3.84, wz - 1.44, wz - 1.32)
        box(bm_iron, x_back - 0.10, x_back + 0.02, 2.24, 3.84, wz + 1.32, wz + 1.44)
        box(bm_iron, x_back - 0.10, x_back + 0.02, 2.24, 3.84, wz - 0.06, wz + 0.06)
        box(bm_iron, x_back - 0.10, x_back + 0.02, 3.74, 3.86, wz - 1.44, wz + 1.44)
    #    Main street entry doorway at z = +2.0 + ADA concrete ramp & railing
    box(bm_iron, x_back - 0.10, x_back + 0.04, 0.96, 3.72, 0.6, 3.4)
    box(bm_win, x_back - 0.12, x_back + 0.02, 1.30, 3.55, 0.85, 3.15)
    box(bm_conc, x_back - 1.8, x_back, 0.40, 1.05, -6.5, 4.0)

    # 10. End walls (-Z and +Z) tall paired windows
    for wx in (-20.4, -15.8):
        for ez, sign in ((z0, -1), (z1, 1)):
            box(bm_win, wx - 0.72, wx + 0.72, 2.28, 3.74, ez + sign * 0.05 - 0.05, ez + sign * 0.05 + 0.05)
            box(bm_iron, wx - 0.80, wx - 0.70, 2.24, 3.82, ez + sign * 0.06 - 0.04, ez + sign * 0.06 + 0.04)
            box(bm_iron, wx + 0.70, wx + 0.80, 2.24, 3.82, ez + sign * 0.06 - 0.04, ez + sign * 0.06 + 0.04)

    # 11. Deep Prairie/Craftsman overhanging hipped roof + forest-green fascia & heavy wooden knee brackets!
    rx0, rx1 = x_back - 1.65, x_front + 1.55  # overhangs to x = -10.85 m (strictly clear of Track 2 at -10.38!)
    rz0, rz1 = z0 - 1.75, z1 + 1.75
    #     Continuous dark-green eave fascia & soffit framing (recessed cleanly under roof plane!)
    box(bm_iron, rx0 + 0.05, rx1 - 0.05, 4.02, 4.24, rz0 + 0.05, rz1 - 0.05)
    #     Main wide low-pitched hipped shingled roof (eave 4.24 -> ridge 7.45 m)
    add_hipped_roof(bm_roof, rx0 - 0.12, rx1 + 0.12, rz0 - 0.12, rz1 + 0.12, 4.24, 7.45, inset_x=5.6, inset_z=6.2)

    #     Steep trackside (+X) cross-gable over the baggage doors (z_mid = -5.2, half_w = 3.2)
    add_cross_gable_pos_x(bm_roof, bm_iron, x_front + 1.30, x_front - 4.2, -5.2, half_w=3.2, y_eave=4.26, y_peak=6.65, overhang=0.45)
    #     Matching street-side (-X) cross-gable over the main entry (z_mid = +2.0, half_w = 3.2)
    add_cross_gable_neg_x(bm_roof, bm_iron, x_back - 1.30, x_back + 4.2, 2.0, half_w=3.2, y_eave=4.26, y_peak=6.65, overhang=0.45)

    #     Iconic angled Craftsman knee brackets supporting the deep eaves all around (visible in EVERY photo!)
    for bz in range(-13, 21, 3):
        # Trackside (+X) diagonal knee bracket
        add_beam_between(bm_iron, (x_front, 3.05, float(bz)), (rx1 - 0.25, 4.08, float(bz)), 0.18, 0.16)
        box(bm_iron, x_front - 0.04, x_front + 0.22, 2.90, 4.08, bz - 0.10, bz + 0.10)
        # Street-side (-X) diagonal knee bracket
        add_beam_between(bm_iron, (x_back, 3.05, float(bz)), (rx0 + 0.25, 4.08, float(bz)), 0.18, 0.16)
        box(bm_iron, x_back - 0.22, x_back + 0.04, 2.90, 4.08, bz - 0.10, bz + 0.10)
    for bx in (-21.9, -19.2, -16.5, -13.8):
        add_beam_between(bm_iron, (bx, 3.05, z0), (bx, 4.08, rz0 + 0.25), 0.16, 0.18)
        add_beam_between(bm_iron, (bx, 3.05, z1), (bx, 4.08, rz1 - 0.25), 0.16, 0.18)

    # 12. Tall CB&Q brick chimney rising on the baggage/west end of the roof (z = -9.2, x = -18.8)
    box(bm_brick, -19.5, -18.1, 5.2, 8.65, -9.85, -8.55)
    box(bm_stone, -19.62, -17.98, 8.55, 8.76, -9.97, -8.43)

    # 13. Warm under-eave soffit lamps along the trackside overhang
    for lz in (-11.0, -5.2, 0.2, 6.2, 13.3, 18.8):
        box(bm_lamp, x_front + 0.70, x_front + 1.05, 3.94, 4.06, lz - 0.18, lz + 0.18)


def build_platform_signage_and_furniture(bm_conc, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign):
    """Photo-verified Amtrak twin-post Osceola, IA signs, timetable kiosk, benches & lamp poles at y = 0.96 m."""
    # 1. Iconic twin-post brushed-aluminum Amtrak "Osceola, IA" signs facing Track 1 (+X)
    #    Positioned clearly along Platform 0 (x = -4.85, incl. Car-1 seated WINDOW view at z = +54!)
    for sz in (-78.0, -14.5, 29.0, 54.0, 86.0):
        px = -4.85
        add_cylinder_post(bm_steel, px, sz - 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.94, sz, width=2.56, height=0.58, facing="x")

    # 2. Amtrak brushed-aluminum timetable & route-map display kiosk right beside the west sign
    #    (Visible right in the foreground of File:Osceola_Iowa_Station_Amtrak.jpg!)
    kx, kz = -4.60, -19.2
    add_cylinder_post(bm_steel, kx, kz - 1.12, 0.96, 2.95, r=0.075, segs=8)
    add_cylinder_post(bm_steel, kx, kz + 1.12, 0.96, 2.95, r=0.075, segs=8)
    box(bm_steel, kx - 0.11, kx + 0.11, 1.48, 2.95, kz - 1.10, kz + 1.10)
    #    Blue/silver top header bar & illuminated map glass panels on both sides
    add_board(bm_sign, uv_sign, bm_steel, kx, 2.74, kz, width=2.10, height=0.38, facing="x")
    box(bm_win, kx - 0.13, kx + 0.13, 1.62, 2.48, kz - 0.96, kz + 0.96)

    # 3. Slatted platform benches seated strictly at y = 0.96 m
    for zp in (-92.0, -52.0, -28.0, 8.0, 44.0, 70.0, 96.0):
        add_slatted_bench(bm_iron, -5.40, zp)

    # 4. Tall bronze/steel platform lamp standards seated strictly at y = 0.96 m
    for zp in (-104.0, -64.0, -34.0, 38.0, 68.0, 102.0):
        px = -5.85
        box(bm_conc, px - 0.25, px + 0.25, 0.96, 1.32, zp - 0.25, zp + 0.25)
        add_cylinder_post(bm_steel, px, zp, 1.32, 5.50, r=0.10, segs=8)
        box(bm_steel, px - 0.10, px + 0.72, 5.42, 5.60, zp - 0.16, zp + 0.16)
        box(bm_lamp, px + 0.22, px + 0.68, 5.32, 5.44, zp - 0.14, zp + 0.14)


def build(out: str):
    reset_scene()
    root = make_group("OsceolaStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["osceola_concrete"] = make_pbr_material("osceola_concrete", "#c4beb2", roughness=0.86)
    mats["osceola_brick"] = make_pbr_material("osceola_brick", "#a65038", roughness=0.84)
    mats["osceola_limestone"] = make_pbr_material("osceola_limestone", "#e4dccb", roughness=0.76)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Main concrete boarding platform on RIGHT (-X) side, between Track 1 (0) and Track 2 (-8.76)
    add_platform_deck(bm_plat, bm_conc, bm_tact, -7.08, -1.68, -116.0, 116.0, ("pos", "neg"), ramp_z0=False)

    build_headhouse(bm_conc, bm_brick, bm_stone, bm_roof, bm_iron, bm_win, bm_lamp)
    build_platform_signage_and_furniture(bm_conc, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 11 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_concrete_plinth", bm_conc, mats["osceola_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_cbq_brick", bm_brick, mats["osceola_brick"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_limestone_bands", bm_stone, mats["osceola_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_trim_brackets_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_steel_posts_kiosk", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_depot_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("osceola_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-116.0, alongMax=116.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="osceola_headhouse", alongMin=-16.5, alongMax=23.5, leftMin=-25.5, leftMax=-7.2),
        dict(name="platform0", alongMin=-116.0, alongMax=116.0, leftMin=-7.12, leftMax=-1.65),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-116, alongMaxM=116, leftMinM=-25, leftMaxM=-1.68),
        ),
    )
    # Keep all 4 travelers on Platform 0 (-X right side, strictly clear of Track 1 & Track 2!)
    import bpy
    for i, tz in enumerate((-24.0, -6.0, 12.0, 34.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (-4.20, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
