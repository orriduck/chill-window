"""Galesburg Amtrak Station (GBB) — 1984/2015 Midwest brick-wainscot & steep-gable depot + trackside shelter.

Photo-verified against Wikimedia Commons:
  - File:GalesburgStation3.JPG (trackside depot facade: brick wainscot, cream upper siding, steep central gable over 3-window bay, hipped dark-shingled roof, flanking porticoes, gooseneck eave lamps, GALESBURG nameplate)
  - File:GalesburgStation4.JPG (brick-base & ribbed-glass trackside platform shelter + flanking steel canopies)
  - File:GalesburgStation1.JPG (concrete platform with wide yellow tactile warning edge & BNSF signal bridge)

Coordinate convention (odd station #149, platformSideInGame = +1 / left):
  +Z = along (eastbound NNE 37.4 deg toward Wataga / Princeton / Mendota / Chicago)
  +X = left (NW side: Platform 0 [1.68..7.20], museum spur at +15.8, access lane at +22, brick depot [30.6..44.2])
  -X = right (SE side: Track 2 at -4.20, swept [-5.82..-2.58])
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform      -> heroAsphaltMat
  2. safety_tactile        -> heroTactileMat
  3. galesburg_concrete    -> heroLimestoneMat (*_concrete)
  4. galesburg_brick       -> heroBrickMat     (*_brick)
  5. galesburg_trim_stone  -> heroLimestoneMat (*_trim_stone)
  6. roof_slate            -> heroSlateMat
  7. iron_dark             -> heroIronMat
  8. steel_brushed         -> heroSteelMat
  9. glass_ribbed          -> heroRibbedGlassMat
 10. window_glow           -> heroWindowMat
 11. lamp_glow             -> lampBulbMat
 12. sign_board            -> signMat (Amtrak Galesburg, IL)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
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


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.12, segs=8):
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
        # -X face (outward normal -X facing Track 1; left=-Z u=0, right=+Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy - hh, cz - hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy + hh, cz + hw))
        # +X face (outward normal +X facing depot; left=+Z u=0, right=-Z u=1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.062, cy + hh, cz + hw),
                    (cx + 0.062, cy - hh, cz + hw),
                    (cx + 0.062, cy - hh, cz - hw),
                    (cx + 0.062, cy + hh, cz - hw))
    else:
        box(bm_frame, cx - hw - 0.03, cx + hw + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - 0.03, cz + 0.03)
        # +Z face (outward normal +Z)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - hw, cy + hh, cz + 0.062),
                    (cx - hw, cy - hh, cz + 0.062),
                    (cx + hw, cy - hh, cz + 0.062),
                    (cx + hw, cy + hh, cz + 0.062))
        # -Z face (outward normal -Z)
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


def add_cross_gable(bm_roof, bm_wall, x0, x1, z_mid, half_w, y_eave, y_peak, overhang=0.45):
    """Steep triangular front-facing cross-gable projecting toward Track 1 (-X)."""
    # Gable tympanum wall (cream siding triangle on -X face)
    v0 = bm_wall.verts.new((x0, y_eave, z_mid - half_w))
    v1 = bm_wall.verts.new((x0, y_eave, z_mid + half_w))
    v2 = bm_wall.verts.new((x0, y_peak - 0.18, z_mid))
    v3 = bm_wall.verts.new((x0 + 0.35, y_eave, z_mid - half_w))
    v4 = bm_wall.verts.new((x0 + 0.35, y_eave, z_mid + half_w))
    v5 = bm_wall.verts.new((x0 + 0.35, y_peak - 0.18, z_mid))
    bm_wall.faces.new((v0, v2, v1))
    bm_wall.faces.new((v3, v4, v5))
    bm_wall.faces.new((v0, v3, v5, v2))
    bm_wall.faces.new((v2, v5, v4, v1))
    bm_wall.faces.new((v0, v1, v4, v3))

    # Pitched shingled roof planes overhanging the gable triangle
    gx0 = x0 - overhang
    gx1 = x1
    t = 0.24
    for side in (-1, 1):
        za = z_mid + side * (half_w + 0.55)
        zb = z_mid
        # Upper & lower faces of sloped roof slab
        p0 = bm_roof.verts.new((gx0, y_eave - 0.12, za))
        p1 = bm_roof.verts.new((gx1, y_eave - 0.12, za))
        p2 = bm_roof.verts.new((gx1, y_peak, zb))
        p3 = bm_roof.verts.new((gx0, y_peak, zb))
        q0 = bm_roof.verts.new((gx0, y_eave - 0.12 - t, za))
        q1 = bm_roof.verts.new((gx1, y_eave - 0.12 - t, za))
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


def build_headhouse(bm_conc, bm_brick, bm_trim, bm_roof, bm_iron, bm_win, bm_lamp, bm_sign, uv_sign):
    """Build Galesburg Amtrak Station (OSM way/188257452, x in [30.6, 44.2], z in [-24.6, +9.8]).

    Strictly leaves x in [7.2, 27.5] completely open for the museum spur track (x = 15.8) and access lane (x = 22).
    """
    zc = -7.4  # exact OSM building center along track ([-24.6..+9.8])

    # 1. Foundation concrete plinth plunging to -2.4 m below railhead (ground contact safety)
    box(bm_conc, 28.4, 45.2, -2.4, 0.96, -26.2, 11.4)

    # 2. Central enclosed depot body (x in [31.2, 43.4], z in [-18.4, +3.6])
    #    Red-brown Purington brick wainscot base (y = 0.96..2.12 m)
    box(bm_brick, 31.1, 43.5, 0.96, 2.12, -18.4, 3.6)
    #    Limestone sill cap band above brick wainscot
    box(bm_trim, 31.02, 43.58, 2.12, 2.24, -18.48, 3.68)
    #    Cream upper clapboard walls (y = 2.24..4.25 m)
    box(bm_trim, 31.2, 43.4, 2.24, 4.25, -18.35, 3.55)

    # 3. Projecting trackside 3-window central bay (x in [29.6, 31.2], z in [zc-3.4, zc+3.4])
    box(bm_brick, 29.55, 31.25, 0.96, 2.12, zc - 3.45, zc + 3.45)
    box(bm_trim, 29.48, 31.25, 2.12, 2.24, zc - 3.52, zc + 3.52)
    box(bm_trim, 29.60, 31.25, 2.24, 4.25, zc - 3.40, zc + 3.40)

    #    Three tall glazed windows in the central trackside bay with dark-green vertical mullions
    for wz in (zc - 2.1, zc, zc + 2.1):
        box(bm_win, 29.52, 29.66, 2.28, 3.85, wz - 0.72, wz + 0.72)
        box(bm_iron, 29.46, 29.62, 2.24, 3.92, wz - 0.82, wz - 0.70)
        box(bm_iron, 29.46, 29.62, 2.24, 3.92, wz + 0.70, wz + 0.82)
        box(bm_iron, 29.46, 29.62, 3.84, 3.96, wz - 0.82, wz + 0.82)

    #    Flanking trackside windows & waiting-room double entry doors (matching photo)
    for wz in (-16.2, -13.6, -1.8, 0.8):
        box(bm_win, 31.12, 31.26, 2.28, 3.82, wz - 0.70, wz + 0.70)
        box(bm_iron, 31.06, 31.22, 2.24, 3.90, wz - 0.78, wz - 0.68)
        box(bm_iron, 31.06, 31.22, 2.24, 3.90, wz + 0.68, wz + 0.78)
        box(bm_iron, 31.06, 31.22, 3.82, 3.92, wz - 0.78, wz + 0.78)
    #    Double entry doors near north side of central wing
    box(bm_iron, 31.08, 31.24, 0.96, 3.55, 1.8, 3.2)
    box(bm_win, 31.04, 31.18, 1.15, 3.42, 1.92, 2.44)
    box(bm_win, 31.04, 31.18, 1.15, 3.42, 2.56, 3.08)

    #    Street-side (+X Seminary St) windows & civic entry
    for wz in (-15.5, -11.5, -7.4, -3.3, 0.8):
        box(bm_win, 43.34, 43.48, 2.28, 3.82, wz - 0.85, wz + 0.85)
        box(bm_iron, 43.38, 43.52, 2.24, 3.90, wz - 0.94, wz - 0.84)
        box(bm_iron, 43.38, 43.52, 2.24, 3.90, wz + 0.84, wz + 0.94)

    # 4. Flanking North & South brick-pier portico wings (enclosed glazed expansion wings, matching 2014-2015 renovation!)
    #    South wing: z in [-24.6, -18.4]; North wing: z in [+3.6, +9.8]
    for za, zb in ((-24.6, -18.4), (3.6, 9.8)):
        # Brick knee wall & corner brick piers
        box(bm_brick, 31.1, 43.5, 0.96, 2.02, za, zb)
        box(bm_trim, 31.04, 43.56, 2.02, 2.14, za - 0.04, zb + 0.04)
        # Corner brick columns supporting wide hipped roof overhang
        for px in (30.6, 43.8):
            for pz in (za + 0.35, zb - 0.35):
                box(bm_brick, px - 0.42, px + 0.42, 0.96, 2.25, pz - 0.42, pz + 0.42)
                box(bm_iron, px - 0.16, px + 0.16, 2.25, 4.18, pz - 0.16, pz + 0.16)
        # Recessed waiting-room expansion glazing inside wing bays
        box(bm_win, 31.22, 43.32, 2.14, 3.95, za + 0.55, zb - 0.55)
        # Dark vertical mullions dividing the glazed wing
        for mz in (za + 2.1, zb - 2.1):
            box(bm_iron, 31.12, 31.30, 2.10, 4.05, mz - 0.08, mz + 0.08)
            box(bm_iron, 43.24, 43.42, 2.10, 4.05, mz - 0.08, mz + 0.08)

    # 5. Roof system (iconic Galesburg silhouette from GalesburgStation3.JPG):
    #    Dark-green/slate eave fascia band wrapping the entire perimeter
    box(bm_iron, 28.9, 45.0, 4.08, 4.38, -25.8, 11.0)
    #    Main wide hipped roof covering central body + both portico wings (eave 4.32 -> ridge 7.35 m)
    add_hipped_roof(bm_roof, 28.8, 45.1, -25.9, 11.1, 4.32, 7.35, inset_x=5.8, inset_z=7.4)
    #    Steeply pitched central crown hip over the waiting hall (seated cleanly from eave 4.32 -> ridge 8.35 m)
    add_hipped_roof(bm_roof, 30.2, 43.8, zc - 8.2, zc + 8.2, 4.32, 8.35, inset_x=4.6, inset_z=4.2)
    #    Prominent steep triangular trackside gable projecting over the 3-window bay (eave 4.32 -> peak 8.85 m!)
    add_cross_gable(bm_roof, bm_trim, 29.45, 37.6, zc, half_w=3.75, y_eave=4.32, y_peak=8.85, overhang=0.55)
    #    Dark-green bargeboard trim framing the front gable triangle
    box(bm_iron, 29.32, 29.52, 4.18, 4.44, zc - 3.95, zc + 3.95)
    #    Matching street-side (+X) entrance gable
    add_cross_gable(bm_roof, bm_trim, 37.6, 44.3, zc, half_w=3.2, y_eave=4.32, y_peak=7.95, overhang=0.0)

    # 6. Classic "GALESBURG" nameplate mounted right under the central front gable (facing Track 1)
    add_board(bm_sign, uv_sign, bm_iron, 29.22, 4.68, zc, width=3.40, height=0.54, facing="x")

    # 7. Warm gooseneck barn eave lamps along the trackside overhang (visible in GalesburgStation3.JPG!)
    for lz in (-22.0, -16.2, -12.8, -2.0, 1.4, 6.8):
        box(bm_iron, 29.9, 30.4, 3.86, 4.10, lz - 0.24, lz + 0.24)
        box(bm_lamp, 30.0, 30.3, 3.72, 3.88, lz - 0.14, lz + 0.14)


def build_platform_shelters_and_canopies(bm_brick, bm_trim, bm_roof, bm_iron, bm_steel, bm_ribbed, bm_lamp, bm_sign, uv_sign):
    """Photo-verified Galesburg trackside shelter & flanking canopies (File:GalesburgStation4.JPG).

    Sits cleanly on Platform 0 (x in [1.68, 7.20], z in [-166, +126]), completely clear of Track 1 ([-1.62..+1.62])
    and the museum spur track (x = 15.8).
    """
    # 1. Central long brick-and-ribbed-glass trackside boarding shelter (z in [-28, +14], with central 4.8 m opening)
    #    Three windbreak bays matching GalesburgStation4.JPG: [-27..-13], [-10..-4], [0..+12]
    for za, zb in ((-27.0, -13.0), (-10.0, -4.0), (0.0, 12.0)):
        # Brick knee wall on back (+X) edge of shelter
        box(bm_brick, 6.25, 6.85, 0.96, 1.68, za, zb)
        box(bm_trim, 6.20, 6.90, 1.68, 1.78, za - 0.04, zb + 0.04)
        # Translucent ribbed-glass windbreak panels above brick knee wall
        box(bm_ribbed, 6.42, 6.62, 1.78, 3.35, za + 0.16, zb - 0.16)
        # Vertical dark steel mullions every 2 m
        n_mull = max(2, int(round((zb - za) / 2.0)))
        for i in range(n_mull + 1):
            mz = za + (zb - za) * i / n_mull
            box(bm_iron, 6.32, 6.72, 0.96, 3.45, mz - 0.07, mz + 0.07)
    #    Continuous low-pitched dark-shingled shelter canopy roof spanning all three bays (x in [3.2, 7.3], z in [-28.5, +13.5])
    for pz in (-27.0, -19.5, -13.0, -10.0, -4.0, 0.0, 6.0, 12.0):
        add_cylinder_post(bm_iron, 4.95, pz, 0.96, 3.45, r=0.09, segs=8)
    box(bm_iron, 3.25, 7.35, 3.38, 3.58, -28.5, 13.5)
    add_hipped_roof(bm_roof, 3.15, 7.45, -28.7, 13.7, 3.56, 4.28, inset_x=1.6, inset_z=1.8)
    #    Under-canopy warm luminaire strips
    for lz in (-23.0, -16.0, -7.0, 6.0):
        box(bm_lamp, 4.35, 4.85, 3.30, 3.38, lz - 0.90, lz + 0.90)

    # 2. Flanking modern curved-eave steel platform canopies visible on left & right of GalesburgStation4.JPG
    for za, zb in ((-96.0, -46.0), (30.0, 80.0)):
        n_posts = 6
        for i in range(n_posts):
            pz = za + 4.0 + (zb - za - 8.0) * i / (n_posts - 1)
            add_cylinder_post(bm_steel, 5.10, pz, 0.96, 3.55, r=0.11, segs=8)
            box(bm_iron, 3.60, 6.45, 3.48, 3.68, pz - 0.12, pz + 0.12)
        box(bm_trim, 3.20, 6.80, 3.66, 3.92, za, zb)
        box(bm_roof, 3.28, 6.72, 3.88, 4.04, za + 0.1, zb - 0.1)
        for lz in (za + 10.0, (za + zb) * 0.5, zb - 10.0):
            box(bm_lamp, 4.40, 4.90, 3.58, 3.66, lz - 1.1, lz + 1.1)

    # 3. Photo-backed Amtrak "Galesburg, IL" signage along Platform 0 (disjoint from canopy posts!)
    #    Freestanding brushed-aluminum twin-post Amtrak signs
    for sz in (-124.0, -37.0, 21.5, 98.0):
        px = 5.35
        add_cylinder_post(bm_steel, px, sz - 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_cylinder_post(bm_steel, px, sz + 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_board(bm_sign, uv_sign, bm_steel, px, 2.94, sz, width=2.56, height=0.58, facing="x")

    #    Hanging under-canopy Amtrak signs visible directly from the seated WINDOW view ([-96..-46] & [-28..+13])
    for sz in (-82.0, -60.0, -18.0, 6.0, 55.0):
        add_board(bm_sign, uv_sign, bm_iron, 3.42, 3.10, sz, width=2.20, height=0.44, facing="x")


def build_platform_furniture(bm_bench, bm_steel, bm_conc, bm_lamp):
    """Slatted benches and platform lamp poles seated strictly at y = 0.96 m."""
    for zp in (-142.0, -108.0, -72.0, -20.0, 6.0, 52.0, 108.0):
        add_slatted_bench(bm_bench, 5.45, zp)

    for zp in (-154.0, -134.0, -104.0, -34.0, 24.0, 88.0, 118.0):
        box(bm_conc, 5.75, 6.25, 0.96, 1.30, zp - 0.25, zp + 0.25)
        add_cylinder_post(bm_steel, 6.00, zp, 1.30, 5.40, r=0.10, segs=8)
        box(bm_steel, 5.25, 6.08, 5.34, 5.52, zp - 0.16, zp + 0.16)
        box(bm_lamp, 5.28, 5.72, 5.24, 5.36, zp - 0.14, zp + 0.14)


def build(out: str):
    reset_scene()
    root = make_group("GalesburgStation")
    mats = get_station_materials()
    # 100% bindHeroStationGlb-mapped material names (zero Play-Doh untextured fallback!)
    mats["galesburg_concrete"] = make_pbr_material("galesburg_concrete", "#c2bcb0", roughness=0.86)
    mats["galesburg_brick"] = make_pbr_material("galesburg_brick", "#8a4637", roughness=0.84)
    mats["galesburg_trim_stone"] = make_pbr_material("galesburg_trim_stone", "#e0d7c5", roughness=0.72)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_trim = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_ribbed = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Main concrete boarding platform (+X side, Track 1 tactile edge on "neg")
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.20, -166.0, 126.0, ("neg",), ramp_z0=False)

    build_headhouse(bm_conc, bm_brick, bm_trim, bm_roof, bm_iron, bm_win, bm_lamp, bm_sign, uv_sign)
    build_platform_shelters_and_canopies(bm_brick, bm_trim, bm_roof, bm_iron, bm_steel, bm_ribbed, bm_lamp, bm_sign, uv_sign)
    build_platform_furniture(bm_iron, bm_steel, bm_conc, bm_lamp)

    assert min(v.co.y for v in bm_conc.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 12 draw calls (<= 12 static hero limit), EVERY material bound in StationBuilder.ts!
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_concrete_plinth", bm_conc, mats["galesburg_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_headhouse_brick", bm_brick, mats["galesburg_brick"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_siding_trim", bm_trim, mats["galesburg_trim_stone"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_iron_frame_and_benches", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_steel_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_windbreak_ribbed_glass", bm_ribbed, mats["glass_ribbed"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_depot_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("galesburg_station_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.20, alongMin=-166.0, alongMax=126.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="galesburg_headhouse", alongMin=-27.0, alongMax=12.0, leftMin=27.5, leftMax=46.0),
        dict(name="platform0", alongMin=-166.0, alongMax=126.0, leftMin=1.65, leftMax=8.0),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-166, alongMaxM=126, leftMinM=1.68, leftMaxM=46),
        ),
    )
    # Keep all 4 travelers on Platform 0 (single-side hero platform, clear of Track 2!)
    import bpy
    t3 = bpy.data.objects.get("socket_traveler_3")
    if t3 is not None:
        t3.location = (4.45, -18.0, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
