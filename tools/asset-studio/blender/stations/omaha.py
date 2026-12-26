"""Omaha Amtrak Station (OMA) — 1983 Amtrak Type 50C buff-brick & clerestory-glass depot + steel platform canopy.

Photo-verified against Wikimedia Commons (Category:Omaha (Amtrak station)):
  - File:Amtrak_Omaha_Station.jpg (single-story 1983 Type 50C variegated buff-brick depot with corner brick
    pilasters, floor-to-ceiling dark-tinted waiting room glazing, continuous wrap-around clerestory window
    ribbon, and thick dark-bronze vertical-ribbed overhanging cantilevered flat roof fascia with Amtrak sign)
  - File:Omaha_Amtrak_Station_Platform_2024.jpg (long single-column cantilevered steel butterfly platform canopy
    anchored on square concrete pier pedestals with curved arch knee braces, light corrugated soffit underside,
    concrete platform with yellow tactile warning stripe, and twin-post brushed-aluminum "Omaha, NE" sign)
  - File:California_Zephyr_at_Omaha.jpg (Superliner California Zephyr boarding along the concrete platform)

Coordinate convention (odd station #147, platformSideInGame = +1 / left):
  +Z = along (eastbound ESE 103.7 deg toward Gibson / Bellevue / Plattsmouth / Osceola)
  +X = left (Platform 0 [+1.68..+7.40], steel canopy [+4.30], 1983 Type 50C depot [+9.2..+24.6])
  -X = right (Track 2 at -4.20, swept [-5.82..-2.58] — kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform   -> heroAsphaltMat
  2. safety_tactile     -> heroTactileMat
  3. omaha_concrete     -> heroLimestoneMat (*_concrete)
  4. omaha_brick        -> heroBrickMat     (*_brick)
  5. omaha_limestone    -> heroLimestoneMat (*_limestone)
  6. roof_slate         -> heroSlateMat
  7. iron_dark          -> heroIronMat
  8. steel_brushed      -> heroSteelMat
  9. window_glow        -> heroWindowMat
 10. lamp_glow          -> lampBulbMat
 11. sign_board         -> signMat (Amtrak Omaha, NE)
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
        # -X face (outward normal -X facing Track 1; looking from -X toward +X, left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
        # +X face (outward normal +X facing depot; looking from +X toward -X, left=+Z u=0, right=-Z u=1)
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


def build_type50c_headhouse(bm_conc, bm_brick, bm_stone, bm_roof, bm_iron, bm_win, bm_lamp, bm_sign, uv_sign):
    """Build 1983 Amtrak Type 50C Omaha depot (x in [+9.4, +24.4], z in [-16.0, +14.0]).

    Matches File:Amtrak_Omaha_Station.jpg:
      - Warm variegated tan/buff brick walls with bold corner brick pilasters & recessed entry alcoves
      - Floor-to-ceiling dark-bronze glazed waiting room bays
      - Continuous wrap-around clerestory window ribbon creating the floating cantilevered roof look
      - Deep 1.20 m tall dark-bronze vertical-ribbed overhanging metal roof fascia
    """
    x_front, x_back = 9.4, 24.4
    z0, z1 = -16.0, 14.0

    # 1. Deep concrete foundation plinth plunging <= -2.4 m below railhead + paved apron linking to platform
    box(bm_conc, 7.2, x_back + 1.4, -2.4, 0.96, z0 - 2.0, z1 + 2.0)

    # 2. Main buff-brick core walls (y = 0.96..3.32 m, below the continuous clerestory ribbon!)
    box(bm_brick, x_front, x_back, 0.96, 3.32, z0, z1)

    # 3. Recessed brick corner & bay pilasters projecting slightly proud (signature Type 50C massing)
    for px in (x_front - 0.32, x_back + 0.32):
        xa, xb = (px, x_front + 0.15) if px < x_front else (x_back - 0.15, px)
        for pz in (z0, z0 + 9.2, z1 - 9.2, z1):
            box(bm_brick, xa, xb, 0.96, 3.34, pz - 0.72, pz + 0.72)
            box(bm_stone, xa - 0.04, xb + 0.04, 3.32, 3.42, pz - 0.76, pz + 0.76)

    # 4. Continuous wrap-around clerestory window ribbon (y = 3.32..3.96 m) recessed slightly inside brick
    cx0, cx1 = x_front + 0.22, x_back - 0.22
    cz0, cz1 = z0 + 0.22, z1 - 0.22
    box(bm_win, cx0, cx1, 3.32, 3.96, cz0, cz1)
    #    Dark bronze vertical clerestory mullions all around (every 2.0 m)
    for mz in range(int(z0), int(z1) + 1, 2):
        box(bm_iron, cx0 - 0.05, cx0 + 0.05, 3.30, 3.98, mz - 0.05, mz + 0.05)
        box(bm_iron, cx1 - 0.05, cx1 + 0.05, 3.30, 3.98, mz - 0.05, mz + 0.05)
    for mx in range(10, 25, 2):
        box(bm_iron, mx - 0.05, mx + 0.05, 3.30, 3.98, cz0 - 0.05, cz0 + 0.05)
        box(bm_iron, mx - 0.05, mx + 0.05, 3.30, 3.98, cz1 - 0.05, cz1 + 0.05)
    #    Horizontal sill & header frames for clerestory
    box(bm_iron, cx0 - 0.06, cx1 + 0.06, 3.28, 3.36, cz0 - 0.06, cz1 + 0.06)
    box(bm_iron, cx0 - 0.06, cx1 + 0.06, 3.92, 4.00, cz0 - 0.06, cz1 + 0.06)

    # 5. Trackside (-X) floor-to-ceiling waiting room glazing & glazed boarding doors (facing Platform 0!)
    #    Central triple waiting-room window wall (z in [-5.6 .. +3.6])
    box(bm_win, x_front - 0.06, x_front + 0.08, 1.06, 3.32, -5.6, 3.6)
    for mz in (-5.6, -3.3, -1.0, 1.3, 3.6):
        box(bm_iron, x_front - 0.10, x_front + 0.06, 0.96, 3.34, mz - 0.07, mz + 0.07)
    box(bm_iron, x_front - 0.10, x_front + 0.06, 0.96, 1.12, -5.68, 3.68)
    box(bm_iron, x_front - 0.10, x_front + 0.06, 2.55, 2.65, -5.68, 3.68)

    #    Flanking double-glass passenger entry doors on trackside (-X, z = -11.4 and z = +9.4)
    for dz in (-11.4, 9.4):
        box(bm_iron, x_front - 0.12, x_front + 0.06, 0.96, 3.32, dz - 1.50, dz + 1.50)
        box(bm_win, x_front - 0.14, x_front + 0.04, 1.10, 3.18, dz - 1.32, dz + 1.32)
        box(bm_iron, x_front - 0.15, x_front + 0.05, 0.96, 3.32, dz - 0.05, dz + 0.05)

    # 6. Street-side (+X, 1003 S 9th St parking lot) waiting room windows & recessed main entry
    box(bm_win, x_back - 0.08, x_back + 0.06, 1.06, 3.32, -4.5, 4.5)
    for mz in (-4.5, -2.25, 0.0, 2.25, 4.5):
        box(bm_iron, x_back - 0.06, x_back + 0.10, 0.96, 3.34, mz - 0.07, mz + 0.07)
    for dz in (-11.0, 9.0):
        box(bm_iron, x_back - 0.06, x_back + 0.12, 0.96, 3.32, dz - 1.4, dz + 1.4)
        box(bm_win, x_back - 0.04, x_back + 0.14, 1.12, 3.18, dz - 1.22, dz + 1.22)

    # 7. End walls (-Z and +Z) tall narrow corner glass panels matching File:Amtrak_Omaha_Station.jpg
    for ez, sgn in ((z0, -1), (z1, 1)):
        for wx in (12.2, 16.9, 21.6):
            box(bm_win, wx - 1.1, wx + 1.1, 1.18, 3.32, ez + sgn * 0.04 - 0.05, ez + sgn * 0.04 + 0.05)
            box(bm_iron, wx - 1.18, wx - 1.08, 0.96, 3.34, ez + sgn * 0.06 - 0.04, ez + sgn * 0.06 + 0.04)
            box(bm_iron, wx + 1.08, wx + 1.18, 0.96, 3.34, ez + sgn * 0.06 - 0.04, ez + sgn * 0.06 + 0.04)

    # 8. Signature 1983 Type 50C thick dark-bronze overhanging cantilevered flat roof fascia!
    #    Overhangs 1.45 m all around (x in [7.95..25.85], z in [-17.45..+15.45], y = 3.96..5.18 m)
    fx0, fx1 = x_front - 1.45, x_back + 1.45
    fz0, fz1 = z0 - 1.45, z1 + 1.45
    #    Clean light soffit panel under the overhang
    box(bm_stone, fx0 + 0.08, fx1 - 0.08, 3.94, 4.02, fz0 + 0.08, fz1 - 0.08)
    #    Thick dark-bronze fascia box
    box(bm_iron, fx0, fx1, 4.00, 5.18, fz0, fz1)
    #    Crisp brushed-aluminum top gravel-stop coping trim around the entire roof perimeter
    box(bm_stone, fx0 - 0.05, fx1 + 0.05, 5.14, 5.24, fz0 - 0.05, fz1 + 0.05)
    #    Flat membrane roof deck + subtle rooftop HVAC penthouse screened cleanly in dark bronze
    box(bm_roof, fx0 + 0.12, fx1 - 0.12, 5.18, 5.26, fz0 + 0.12, fz1 - 0.12)
    box(bm_iron, 14.5, 19.8, 5.24, 6.05, -4.5, 2.5)

    # 9. Photo-backed Amtrak fascia sign mounted prominently on trackside (-X) and street-side (+X) fascia!
    add_board(bm_sign, uv_sign, bm_iron, fx0 - 0.04, 4.58, -1.0, width=4.6, height=0.82, facing="x")
    add_board(bm_sign, uv_sign, bm_iron, fx1 + 0.04, 4.58, -1.0, width=4.6, height=0.82, facing="x")

    # 10. Warm recessed under-overhang soffit downlights around depot perimeter
    for lz in (-14.0, -9.0, -4.0, 1.0, 6.0, 11.0):
        box(bm_lamp, fx0 + 0.55, fx0 + 0.90, 3.88, 3.96, lz - 0.22, lz + 0.22)
        box(bm_lamp, fx1 - 0.90, fx1 - 0.55, 3.88, 3.96, lz - 0.22, lz + 0.22)


def build_platform_canopy(bm_conc, bm_stone, bm_roof, bm_iron, bm_lamp):
    """Photo-verified long single-column cantilevered steel butterfly canopy (File:Omaha_Amtrak_Station_Platform_2024.jpg).

    Runs 126 m along Platform 0 (z in [-66..+60]), columns at x = +4.45 m on square concrete pier pedestals
    with curved arch steel knee braces flaring out to support the gently sloped corrugated roof (x in [+2.30..+6.85]).
    Strictly clears Track 1 (x <= +1.68 m clearance envelope!).
    """
    col_x = 4.45
    z_start, z_end = -66.0, 60.0
    bay = 9.0
    zs = [z_start + i * bay for i in range(int((z_end - z_start) / bay) + 1)]

    # Roof canopy planes (gently pitched away from track: track edge y=4.72, rear edge y=4.30)
    # Build clean prism along Z using sloped top & soffit
    x_track = 2.32
    x_rear = 6.85
    y_track = 4.78
    y_rear = 4.32
    # Main dark roof shell + white/cream corrugated soffit underside
    for bm_target, dy0, dy1 in ((bm_stone, -0.18, -0.06), (bm_roof, -0.06, 0.08)):
        v0 = bm_target.verts.new((x_track, y_track + dy0, z_start - 1.5))
        v1 = bm_target.verts.new((x_rear, y_rear + dy0, z_start - 1.5))
        v2 = bm_target.verts.new((x_rear, y_rear + dy0, z_end + 1.5))
        v3 = bm_target.verts.new((x_track, y_track + dy0, z_end + 1.5))
        t0 = bm_target.verts.new((x_track, y_track + dy1, z_start - 1.5))
        t1 = bm_target.verts.new((x_rear, y_rear + dy1, z_start - 1.5))
        t2 = bm_target.verts.new((x_rear, y_rear + dy1, z_end + 1.5))
        t3 = bm_target.verts.new((x_track, y_track + dy1, z_end + 1.5))
        bm_target.faces.new((t0, t1, t2, t3))
        bm_target.faces.new((v3, v2, v1, v0))
        bm_target.faces.new((v0, v1, t1, t0))
        bm_target.faces.new((v1, v2, t2, t1))
        bm_target.faces.new((v2, v3, t3, t2))
        bm_target.faces.new((v3, v0, t0, t3))

    # Crisp dark charcoal steel fascia bands along trackside and rear eaves + longitudinal steel purlins
    box(bm_iron, x_track - 0.06, x_track + 0.06, y_track - 0.24, y_track + 0.14, z_start - 1.55, z_end + 1.55)
    box(bm_iron, x_rear - 0.06, x_rear + 0.06, y_rear - 0.22, y_rear + 0.12, z_start - 1.55, z_end + 1.55)
    box(bm_iron, col_x - 0.14, col_x + 0.14, 4.18, 4.42, z_start - 1.2, z_end + 1.2)

    # Columns on square concrete pier pedestals + curved arch knee braces (matching photo!)
    for cz in zs:
        # Square concrete pier pedestal seated strictly at y = 0.96..1.72 m
        box(bm_conc, col_x - 0.34, col_x + 0.34, 0.96, 1.72, cz - 0.34, cz + 0.34)
        # Dark steel H-column shaft (y = 1.72..4.42 m)
        box(bm_iron, col_x - 0.12, col_x + 0.12, 1.72, 4.42, cz - 0.12, cz + 0.12)
        # Transverse cantilever roof rib beam
        add_beam_between(bm_iron, (x_track + 0.08, y_track - 0.16, cz), (x_rear - 0.08, y_rear - 0.16, cz), 0.14, 0.18)
        # Paired curved/angled arch knee braces along X (trackside & rear) and along Z
        add_beam_between(bm_iron, (col_x, 3.18, cz), (col_x - 1.45, 4.52, cz), 0.10, 0.12)
        add_beam_between(bm_iron, (col_x, 3.18, cz), (col_x + 1.55, 4.24, cz), 0.10, 0.12)
        if cz > z_start:
            add_beam_between(bm_iron, (col_x, 3.35, cz), (col_x, 4.25, cz - 1.25), 0.09, 0.10)
        if cz < z_end:
            add_beam_between(bm_iron, (col_x, 3.35, cz), (col_x, 4.25, cz + 1.25), 0.09, 0.10)

    # Linear warm-white under-canopy LED fixtures centered in each bay
    for i in range(len(zs) - 1):
        zm = 0.5 * (zs[i] + zs[i + 1])
        box(bm_lamp, col_x - 0.95, col_x - 0.65, 4.42, 4.52, zm - 1.4, zm + 1.4)


def build_platform_signage_and_furniture(bm_conc, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign):
    """Photo-verified Amtrak twin-post Omaha, NE platform signs, timetable kiosk, benches & lamp poles."""
    # 1. Iconic twin-post brushed-aluminum Amtrak "Omaha, NE" signs facing Track 1 (-X)
    #    Positioned clearly along Platform 0 (x = +3.30, incl. Car-1 seated WINDOW view at z = +54!)
    for sz in (-82.0, -30.0, 22.0, 54.0, 88.0):
        px = 3.30
        box(bm_conc, px - 0.18, px + 0.18, 0.96, 1.38, sz - 1.42, sz - 1.18)
        box(bm_conc, px - 0.18, px + 0.18, 0.96, 1.38, sz + 1.18, sz + 1.42)
        add_cylinder_post(bm_steel, px, sz - 1.30, 1.38, 3.22, r=0.072, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.30, 1.38, 3.22, r=0.072, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.92, sz, width=2.52, height=0.58, facing="x")

    # 2. Amtrak brushed-aluminum timetable & route-map display kiosk right near the depot entry
    kx, kz = 6.20, -18.5
    add_cylinder_post(bm_steel, kx, kz - 1.10, 0.96, 2.94, r=0.072, segs=8)
    add_cylinder_post(bm_steel, kx, kz + 1.10, 0.96, 2.94, r=0.072, segs=8)
    box(bm_steel, kx - 0.11, kx + 0.11, 1.46, 2.94, kz - 1.08, kz + 1.08)
    add_board(bm_sign, uv_sign, bm_steel, kx, 2.72, kz, width=2.08, height=0.38, facing="x")
    box(bm_win, kx - 0.13, kx + 0.13, 1.60, 2.46, kz - 0.94, kz + 0.94)

    # 3. Slatted platform benches seated strictly at y = 0.96 m
    for zp in (-94.0, -52.0, -16.0, 12.0, 42.0, 74.0, 98.0):
        add_slatted_bench(bm_iron, 5.55, zp)

    # 4. Tall steel platform lamp standards beyond the canopy ends (seated strictly at y = 0.96 m)
    for zp in (-104.0, -76.0, 72.0, 102.0):
        px = 5.65
        box(bm_conc, px - 0.30, px + 0.30, 0.96, 1.56, zp - 0.30, zp + 0.30)
        add_cylinder_post(bm_steel, px, zp, 1.56, 5.60, r=0.10, segs=8)
        box(bm_steel, px - 0.72, px + 0.10, 5.52, 5.68, zp - 0.16, zp + 0.16)
        box(bm_lamp, px - 0.68, px - 0.22, 5.42, 5.54, zp - 0.14, zp + 0.14)


def build(out: str):
    reset_scene()
    root = make_group("OmahaStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["omaha_concrete"] = make_pbr_material("omaha_concrete", "#c6c1b7", roughness=0.86)
    mats["omaha_brick"] = make_pbr_material("omaha_brick", "#b89672", roughness=0.84)
    mats["omaha_limestone"] = make_pbr_material("omaha_limestone", "#e4dfd5", roughness=0.76)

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

    # Main concrete boarding platform on LEFT (+X) side [+1.68..+7.40], strictly clear of Track 1 & Track 2
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.40, -116.0, 116.0, ("neg", "pos"), ramp_z0=False)

    build_type50c_headhouse(bm_conc, bm_brick, bm_stone, bm_roof, bm_iron, bm_win, bm_lamp, bm_sign, uv_sign)
    build_platform_canopy(bm_conc, bm_stone, bm_roof, bm_iron, bm_lamp)
    build_platform_signage_and_furniture(bm_conc, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 11 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_concrete_plinth_piers", bm_conc, mats["omaha_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_type50c_buff_brick", bm_brick, mats["omaha_brick"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_canopy_soffit_trim", bm_stone, mats["omaha_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_bronze_fascia_canopy_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_steel_posts_kiosk", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_clerestory_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("omaha_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.40, alongMin=-116.0, alongMax=116.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="omaha_headhouse", alongMin=-19.0, alongMax=17.0, leftMin=8.0, leftMax=26.5),
        dict(name="platform0", alongMin=-116.0, alongMax=116.0, leftMin=1.65, leftMax=7.6),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-116, alongMaxM=116, leftMinM=1.68, leftMaxM=26.0),
        ),
    )
    # Keep all 4 travelers on Platform 0 (+X left side, strictly clear of Track 1 & Track 2!)
    import bpy
    for i, tz in enumerate((-26.0, -6.0, 14.0, 34.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (3.85, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
