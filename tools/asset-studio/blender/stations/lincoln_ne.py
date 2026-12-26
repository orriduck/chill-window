"""Lincoln Amtrak Station (LNK) — 2012 Sinclair Hille West Haymarket brick & arched-skylight depot + 800-ft Y-strut canopy.

Photo-verified against Wikimedia Commons (Category:Lincoln, Nebraska (Amtrak station)):
  - File:Lincoln,_Nebraska_Amtrak_station_from_NE_1.JPG (two warm reddish-terracotta brick flanking
    pavilions with contrasting buff-tan vertical brick bands and crisp white limestone coping & upper
    stringcourse trim, central recessed waiting room with arched barrel-vault curved skylight, brick-pier
    and dark-steel V-brace entry colonnade, tall vertical signature entry pylon, horizontal circular-motif
    south accent window, and West Haymarket red-brick context)
  - File:Lincoln,_Nebraska_Amtrak_station_from_SE_1.JPG (long 800-ft single-column Y-strut butterfly steel
    platform canopy running parallel to the concrete boarding platform west of the depot, yellow tactile edge)
  - File:Lincoln,_Nebraska_Amtrak_station_from_SE_2.JPG & SE_3.JPG (detail of brick pavilions, limestone
    stringcourse, colonnade piers with white caps, V-brace steel struts, and tall vertical pylon)

Coordinate convention (even station #146, platformSideInGame = -1 / right):
  +Z = along (northbound 0.0 deg through Lincoln Amtrak platform curving NE toward Waverly / Ashland / Omaha)
  -X = right (EAST side: Platform 0 [-7.40..-1.68], Y-strut steel canopy [-4.30], 2012 brick depot [-22.0..-8.6])
  +X = left (WEST side: Track 2 at +4.20, swept [+2.58..+5.82] — kept 100% clear!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform   -> heroAsphaltMat
  2. safety_tactile     -> heroTactileMat
  3. lincoln_concrete   -> heroLimestoneMat (*_concrete)
  4. lincoln_brick      -> heroBrickMat     (*_brick)
  5. sandstone_warm     -> heroSandstoneMat (buff-tan vertical brick accent bands)
  6. lincoln_limestone  -> heroLimestoneMat (*_limestone)
  7. glass_ribbed       -> heroRibbedGlassMat (curved barrel-vault waiting-room skylight)
  8. iron_dark          -> heroIronMat
  9. steel_brushed      -> heroSteelMat
 10. window_glow        -> heroWindowMat
 11. lamp_glow          -> lampBulbMat
 12. sign_board         -> signMat (Amtrak Lincoln, NE)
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


def add_barrel_skylight(bm_glass, bm_iron, x0, x1, z0, z1, y_base, rise, segs=10):
    """Curved arched barrel-vault skylight spanning z0..z1 across x0..x1."""
    cx = 0.5 * (x0 + x1)
    hx = 0.5 * (x1 - x0)
    # Vault arches across X (or Z — in Lincoln NE_1.JPG, arch spans along the north-south waiting room bay!)
    # Looking at NE_1.JPG: the barrel vault curves gracefully across the central waiting room (spanning X, running Z)!
    cz = 0.5 * (z0 + z1)
    hz = 0.5 * (z1 - z0)
    # Arched ribs running along Z (length of central waiting room) with curved profile across Z
    pts = []
    for i in range(segs + 1):
        t = i / segs
        ang = math.pi * t
        px = x0 + (x1 - x0) * t
        py = y_base + rise * math.sin(ang)
        pts.append((px, py))
    # Extrude shell along Z (z0..z1) with thickness 0.12 m
    for i in range(segs):
        xA, yA = pts[i]
        xB, yB = pts[i + 1]
        v0 = bm_glass.verts.new((xA, yA, z0))
        v1 = bm_glass.verts.new((xB, yB, z0))
        v2 = bm_glass.verts.new((xB, yB, z1))
        v3 = bm_glass.verts.new((xA, yA, z1))
        bm_glass.faces.new((v0, v1, v2, v3))
        # Underside face
        u0 = bm_glass.verts.new((xA, yA - 0.12, z0))
        u1 = bm_glass.verts.new((xB, yB - 0.12, z0))
        u2 = bm_glass.verts.new((xB, yB - 0.12, z1))
        u3 = bm_glass.verts.new((xA, yA - 0.12, z1))
        bm_glass.faces.new((u3, u2, u1, u0))
    # Ribbed steel arch mullion bands every 2.0 m along Z
    rib_zs = [z0 + 0.08 + k * ((z1 - z0 - 0.16) / 5.0) for k in range(6)]
    for rz in rib_zs:
        for i in range(segs):
            xA, yA = pts[i]
            xB, yB = pts[i + 1]
            add_beam_between(bm_iron, (xA, yA + 0.03, rz), (xB, yB + 0.03, rz), 0.07, 0.08)
    # Dark end-gable tympanum walls closing the barrel vault at z0 and z1
    for ez in (z0, z1):
        for i in range(segs):
            xA, yA = pts[i]
            xB, yB = pts[i + 1]
            box(bm_iron, min(xA, xB), max(xA, xB), y_base - 0.08, min(yA, yB), ez - 0.06, ez + 0.06)


def build_haymarket_headhouse(
    bm_conc, bm_brick, bm_buff, bm_stone, bm_glass, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign
):
    """Build 2012 Sinclair Hille Lincoln Amtrak depot (x in [-21.6, -8.8], z in [-16.5, +14.5]).

    Matches File:Lincoln,_Nebraska_Amtrak_station_from_NE_1.JPG & SE_1..3.JPG:
      - Two warm reddish-terracotta brick flanking pavilions (south z=-16.5..-6.2, north z=+5.4..+14.5)
      - Contrasting vertical buff-tan brick accent bands on each pavilion
      - Crisp white limestone roof coping & continuous upper stringcourse band (~4.05 m)
      - Central recessed waiting room (z=-6.2..+5.4) with floor-to-ceiling dark-framed glazing &
        curved barrel-vault ribbed skylight rising above the roofline (y = 4.95 -> 6.15 m)
      - Trackside (+X) & street-side (-X) brick-pier + dark-steel V-brace entry colonnade
      - Iconic tall vertical entry signage pylon rising to y = 7.45 m beside the north pavilion
    """
    x_track = -11.8   # Trackside (+X facing Track 2 / Platform 0, strictly <= -10.38 clear!)
    x_street = -24.2  # Street-side (-X facing Pinnacle Arena Dr / Haymarket)
    z_s0, z_s1 = -16.5, -5.8   # South terracotta brick pavilion
    z_n0, z_n1 = 5.4, 14.2     # North terracotta brick pavilion

    # 1. Deep concrete foundation plinth plunging <= -2.4 m below railhead (strictly clear of Track 2 at -10.38!)
    box(bm_conc, x_street - 1.4, x_track + 1.0, -2.4, 0.96, z_s0 - 2.2, z_n1 + 2.2)

    # 2. South & North flanking warm reddish-terracotta brick pavilions (y = 0.96..4.92 m)
    for za, zb in ((z_s0, z_s1), (z_n0, z_n1)):
        box(bm_brick, x_street, x_track, 0.96, 4.92, za, zb)
        # Crisp white limestone roof parapet coping (y = 4.92..5.10 m, overhanging 0.10 m)
        box(bm_stone, x_street - 0.12, x_track + 0.12, 4.92, 5.10, za - 0.12, zb + 0.12)
        # Signature horizontal white limestone upper stringcourse band (y = 4.10..4.26 m)
        box(bm_stone, x_street - 0.06, x_track + 0.06, 4.10, 4.26, za - 0.06, zb + 0.06)
        # Dark membrane flat roof deck recessed inside parapet
        box(bm_iron, x_street + 0.20, x_track - 0.20, 4.82, 4.96, za + 0.20, zb - 0.20)

    # 3. Contrasting vertical buff-tan brick accent bands (seen clearly in NE_1.JPG & SE_2.JPG!)
    #    South pavilion inner vertical band (near colonnade) & end-wall vertical band
    box(bm_buff, x_street - 0.03, x_track + 0.03, 0.96, 4.90, z_s1 - 3.6, z_s1 - 0.8)
    box(bm_buff, -19.4, -17.2, 0.96, 4.90, z_s0 - 0.03, z_s0 + 0.12)
    #    North pavilion vertical buff bands
    box(bm_buff, x_street - 0.03, x_track + 0.03, 0.96, 4.90, z_n0 + 0.8, z_n0 + 3.2)
    box(bm_buff, -19.2, -17.0, 0.96, 4.90, z_n1 - 0.12, z_n1 + 0.03)

    # 4. Horizontal framed accent window on south pavilion (trackside & street-side, like NE_1.JPG)
    for fx in (x_track + 0.05, x_street - 0.05):
        box(bm_stone, fx - 0.06, fx + 0.06, 2.38, 3.16, -9.8, -6.6)
        box(bm_win, fx - 0.08, fx + 0.08, 2.48, 3.06, -9.65, -6.75)
        for mz in (-9.0, -8.2, -7.4):
            box(bm_iron, fx - 0.09, fx + 0.09, 2.46, 3.08, mz - 0.04, mz + 0.04)

    #    Tall framed accent window on north pavilion (like NE_1.JPG right side!)
    for fx in (x_track + 0.05, x_street - 0.05):
        box(bm_stone, fx - 0.06, fx + 0.06, 1.32, 3.35, 6.2, 7.6)
        box(bm_win, fx - 0.08, fx + 0.08, 1.44, 3.23, 6.32, 7.48)

    #    Dark utility door on south end wall
    box(bm_iron, -19.0, -17.6, 0.96, 3.12, z_s0 - 0.08, z_s0 + 0.04)

    # 5. Central Waiting Room Core (recessed between the two brick pavilions, z in [-5.8 .. +5.4])
    #    Slightly recessed inside colonnade on both trackside (+X) & street-side (-X)
    x_core_t = x_track - 1.65
    x_core_s = x_street + 1.65
    #    Dark masonry/steel lower kneewall & warm floor-to-ceiling glazing
    box(bm_brick, x_core_s, x_core_t, 0.96, 1.38, z_s1, z_n0)
    box(bm_win, x_core_s, x_core_t, 1.38, 4.18, z_s1 + 0.10, z_n0 - 0.10)
    #    Dark steel mullions & double glazed boarding doors on both sides
    for mz in (-4.4, -2.4, -0.4, 1.6, 3.6):
        box(bm_iron, x_core_t - 0.08, x_core_t + 0.08, 0.96, 4.24, mz - 0.07, mz + 0.07)
        box(bm_iron, x_core_s - 0.08, x_core_s + 0.08, 0.96, 4.24, mz - 0.07, mz + 0.07)
    box(bm_iron, x_core_s - 0.08, x_core_t + 0.08, 3.32, 3.44, z_s1, z_n0)
    #    Waiting room ceiling roof slab + recessed dark attic band under curved skylight
    box(bm_iron, x_core_s - 0.10, x_core_t + 0.10, 4.18, 4.78, z_s1 - 0.10, z_n0 + 0.10)

    # 6. Signature Curved Barrel-Vault Skylight over the Central Waiting Room! (y = 4.78 -> 6.18 m)
    add_barrel_skylight(bm_glass, bm_iron, x_core_s + 0.15, x_core_t - 0.15, z_s1 + 0.25, z_n0 - 0.25, 4.78, 1.38, segs=10)

    # 7. Signature Brick-Pier & Dark-Steel V-Brace Entry Colonnades (on BOTH trackside +X and street-side -X!)
    for col_x, outer_x in ((x_track - 0.38, x_track), (x_street + 0.38, x_street)):
        # Upper terracotta fascia beam & limestone cap across the colonnade
        box(bm_brick, min(col_x, outer_x) - 0.32, max(col_x, outer_x) + 0.32, 3.82, 4.65, z_s1, z_n0)
        box(bm_stone, min(col_x, outer_x) - 0.38, max(col_x, outer_x) + 0.38, 4.65, 4.78, z_s1 - 0.06, z_n0 + 0.06)
        # Exposed dark-steel lintel beam beneath the colonnade fascia
        box(bm_iron, min(col_x, outer_x) - 0.34, max(col_x, outer_x) + 0.34, 3.55, 3.84, z_s1, z_n0)
        # Square brick colonnade piers with crisp white limestone caps (y = 0.96..2.72 m)
        pier_zs = (-4.0, -1.2, 1.6, 4.2)
        for pz in pier_zs:
            box(bm_brick, col_x - 0.36, col_x + 0.36, 0.96, 2.62, pz - 0.36, pz + 0.36)
            box(bm_stone, col_x - 0.42, col_x + 0.42, 2.62, 2.74, pz - 0.42, pz + 0.42)
            # Signature angled dark-steel V-brace struts springing from pier cap up to steel lintel!
            add_beam_between(bm_iron, (col_x, 2.72, pz), (col_x, 3.60, pz - 0.95), 0.13, 0.13)
            add_beam_between(bm_iron, (col_x, 2.72, pz), (col_x, 3.60, pz + 0.95), 0.13, 0.13)
        # Warm under-colonnade ceiling lamps
        for lz in (-3.2, -0.2, 2.8):
            box(bm_lamp, col_x - 0.25, col_x + 0.25, 3.50, 3.60, lz - 0.22, lz + 0.22)

    # 8. Signature Tall Vertical Entry Pylon (rising to y = 7.45 m beside the north entry bay on both sides!)
    for px in (x_track + 0.12, x_street - 0.12):
        # Brick pedestal base up to 2.72 m with limestone cap
        box(bm_brick, px - 0.50, px + 0.50, 0.96, 2.72, 3.25, 4.65)
        box(bm_stone, px - 0.56, px + 0.56, 2.72, 2.84, 3.19, 4.71)
        # Tall slender brushed-steel & terracotta-trimmed beacon shaft rising above roofline
        box(bm_steel, px - 0.38, px + 0.38, 2.84, 7.35, 3.45, 4.45)
        box(bm_iron, px - 0.42, px + 0.42, 7.35, 7.52, 3.40, 4.50)
        # Subtle warm illuminated vertical beacon strip on pylon face
        box(bm_lamp, px - 0.41, px + 0.41, 4.95, 7.15, 3.82, 4.08)

    # 9. Trackside (+X) & Street-side (-X) Amtrak Lincoln, NE signage mounted cleanly on colonnade fascia!
    add_board(bm_sign, uv_sign, bm_steel, x_track + 0.40, 4.24, -0.2, width=3.40, height=0.66, facing="x")
    add_board(bm_sign, uv_sign, bm_steel, x_street - 0.40, 4.24, -0.2, width=3.40, height=0.66, facing="x")


def build_platform_canopy_and_furniture(bm_conc, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign):
    """Build Lincoln's real 800-ft (~200 m) single-column Y-strut butterfly platform canopy + Amtrak signage.

    Matches File:Lincoln,_Nebraska_Amtrak_station_from_SE_1.JPG:
      - Center-row dark-steel H-columns anchored on square concrete pedestals at x = -4.55 m
      - Twin diagonal V/Y knee-brace struts supporting a sleek light-soffit flat butterfly canopy roof
        spanning x in [-6.80, -2.35] (strictly >= 0.73 m clear of Track 1 clearance envelope at -1.62 m!)
      - Continuous warm LED strip fixtures beneath the canopy + twin-post brushed-aluminum Lincoln, NE signs
    """
    cx = -4.45
    x_can_r, x_can_l = -6.70, -2.30  # Strictly clear of Track 1 [-1.62..+1.62] & Track 2 [-10.38..-7.14]!
    y_soffit, y_roof = 4.30, 4.56
    z_start, z_end = -98.0, 98.0

    # 1. Canopy fascia perimeter (dark steel) & light steel soffit/roof deck
    box(bm_iron, x_can_r, x_can_l, y_soffit + 0.04, y_roof, z_start, z_end)
    box(bm_steel, x_can_r + 0.08, x_can_l - 0.08, y_soffit, y_soffit + 0.08, z_start + 0.08, z_end - 0.08)
    #    Subtle center longitudinal spine girder
    box(bm_iron, cx - 0.14, cx + 0.14, y_soffit - 0.24, y_soffit + 0.02, z_start + 0.4, z_end - 0.4)

    # 2. Single-column dark-steel supports with twin diagonal Y-struts every 8.0 m (seen in SE_1.JPG!)
    col_zs = [z_start + 2.0 + k * 8.0 for k in range(25)]  # -96 .. +96
    for cz in col_zs:
        # Concrete pier base seated flush at y = 0.96 m
        box(bm_conc, cx - 0.26, cx + 0.26, 0.96, 1.38, cz - 0.26, cz + 0.26)
        # Vertical dark-steel H-column
        box(bm_iron, cx - 0.12, cx + 0.12, 1.38, y_soffit - 0.18, cz - 0.12, cz + 0.12)
        # Transverse Y-struts fanning out across the canopy width (-X and +X)
        add_beam_between(bm_iron, (cx, 3.25, cz), (x_can_r + 0.22, y_soffit - 0.04, cz), 0.10, 0.12)
        add_beam_between(bm_iron, (cx, 3.25, cz), (x_can_l - 0.22, y_soffit - 0.04, cz), 0.10, 0.12)
        # Transverse ceiling purlin beam
        box(bm_iron, x_can_r + 0.10, x_can_l - 0.10, y_soffit - 0.16, y_soffit, cz - 0.07, cz + 0.07)

    # 3. Warm under-canopy ceiling LEDs between column bays
    for cz in col_zs[:-1]:
        lz = cz + 4.0
        box(bm_lamp, cx - 0.16, cx + 0.16, y_soffit - 0.10, y_soffit + 0.01, lz - 1.0, lz + 1.0)

    # 4. Crisp twin-post brushed-aluminum Amtrak "Lincoln, NE" platform signs facing Track 1 (+X)!
    #    Including Car-1 seated WINDOW view (z = +54 m) and center boarding zone!
    for sz in (-76.0, -28.0, 22.0, 54.0, 84.0):
        px = -3.35
        add_cylinder_post(bm_steel, px, sz - 1.30, 0.96, 3.22, r=0.072, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.30, 0.96, 3.22, r=0.072, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.92, sz, width=2.54, height=0.58, facing="x")

    # 5. Slatted platform benches seated strictly at y = 0.96 m
    for zp in (-88.0, -52.0, -16.0, 10.0, 38.0, 68.0, 92.0):
        add_slatted_bench(bm_iron, -5.65, zp)

    # 6. Platform lamp standards beyond the canopy ends (z = +-108 m), strictly flush at y = 0.96 m
    for zp in (-108.0, 108.0):
        px = -5.60
        box(bm_conc, px - 0.24, px + 0.24, 0.96, 1.32, zp - 0.24, zp + 0.24)
        add_cylinder_post(bm_steel, px, zp, 1.32, 5.40, r=0.095, segs=8)
        box(bm_steel, px - 0.10, px + 0.72, 5.32, 5.50, zp - 0.16, zp + 0.16)
        box(bm_lamp, px + 0.20, px + 0.66, 5.22, 5.34, zp - 0.14, zp + 0.14)


def build(out: str):
    reset_scene()
    root = make_group("LincolnStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["lincoln_concrete"] = make_pbr_material("lincoln_concrete", "#c8c2b8", roughness=0.86)
    mats["lincoln_brick"] = make_pbr_material("lincoln_brick", "#b8563c", roughness=0.82)
    mats["lincoln_limestone"] = make_pbr_material("lincoln_limestone", "#ece6dc", roughness=0.72)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_buff = bmesh.new()
    bm_stone = bmesh.new()
    bm_glass = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Main concrete boarding platform on RIGHT (-X / East) side [-7.08..-1.68] (clear of Track 1 & Track 2!)
    add_platform_deck(bm_plat, bm_conc, bm_tact, -7.08, -1.68, -120.0, 120.0, ("pos", "neg"), ramp_z0=False)

    build_haymarket_headhouse(
        bm_conc, bm_brick, bm_buff, bm_stone, bm_glass, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign
    )
    build_platform_canopy_and_furniture(bm_conc, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 12 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_concrete_plinth", bm_conc, mats["lincoln_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_haymarket_brick", bm_brick, mats["lincoln_brick"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_buff_brick_bands", bm_buff, mats["sandstone_warm"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_limestone_trim", bm_stone, mats["lincoln_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_vault_skylight", bm_glass, mats["glass_ribbed"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_canopy_iron_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_steel_soffit_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_waiting_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("lincoln_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-120.0, alongMax=120.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="lincoln_headhouse", alongMin=-20.0, alongMax=18.0, leftMin=-26.0, leftMax=-10.5),
        dict(name="platform0", alongMin=-120.0, alongMax=120.0, leftMin=-7.12, leftMax=-1.65),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-120, alongMaxM=120, leftMinM=-26.0, leftMaxM=-1.68),
        ),
    )
    # Place all 4 travelers cleanly on Platform 0 (-X right side, strictly clear of Track 1 & Track 2!)
    import bpy
    for i, tz in enumerate((-26.0, -6.0, 14.0, 36.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (-3.90, -tz, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
