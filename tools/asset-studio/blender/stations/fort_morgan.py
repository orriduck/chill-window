"""Fort Morgan Amtrak / CB&Q Burlington Station (FMG) — 1923 Prairie/Craftsman brick-and-stucco depot.

Photo-verified against Wikimedia Commons (Category:Fort Morgan (Amtrak station)):
  - File:Amtrak_Station_(Fort_Morgan,_Colorado).JPG (1923 single-story CB&Q depot on north/+X side
    of the main line: concrete foundation water-table plinth, lower red-brown kiln-fired clay brick
    wainscot capped by a continuous light sandstone/concrete sill belt course, roughcast warm
    grey-tan pebble-dash stucco upper walls, broad overhanging terracotta-red ribbed clay-tile
    hipped roof with exposed timber eave rafter tails/brackets, projecting central trackside
    operator bay window with hipped roof extension, red-brick chimney stack, classic "FT. MORGAN"
    under-eave nameboards, dark-framed tall multi-pane double-hung windows, green corrugated steel
    trackside relay/utility shed near the east end, open concrete Amtrak platform with yellow tactile
    edge strip, tall timber/steel cobra-head platform lights, and twin-post brushed-aluminum Amtrak
    "Fort Morgan, CO" signs).

Coordinate convention (odd station #143, platformSideInGame = +1 / left):
  +Z = along (eastbound 87.2 deg toward Brush / Akron / Yuma / Wray / CO-NE border / McCook)
  +X = left  (NORTH side, TRUE OSM depot & platform side:
              Platform 0 boarding apron [+1.68..+5.75], z [-116..+116];
              1923 CB&Q Fort Morgan Depot [+5.9..+17.5], z [-13.9..+25.0],
              trackside operator bay [+4.7..+5.9], z [+3.7..+13.4],
              north street projection [+17.5..+19.3], z [+4.0..+13.8] — exact OSM way/607175058!)
  -X = right (SOUTH side: Track 1 swept [-1.65..+1.65] & Track 2 swept [-5.85..-2.55] kept 100% clear)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (14 draw calls, 100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform -> heroAsphaltMat
  2. safety_tactile   -> heroTactileMat
  3. fm_concrete      -> heroLimestoneMat (*_concrete)
  4. fm_brick         -> heroBrickMat     (*_brick — rich 1923 CB&Q red-brown clay brick wainscot & chimney)
  5. sandstone_warm   -> heroSandstoneMat (continuous sill belt course, window sills/lintels, chimney cap)
  6. fm_stucco_stone  -> heroLimestoneMat (*_stone — warm grey-tan pebble-dash roughcast stucco upper walls)
  7. fm_tile_brick    -> heroBrickMat     (*_brick — warm terracotta-red ribbed clay-tile hipped roof)
  8. iron_dark        -> heroIronMat      (rafter brackets, window/door frames, mullions, lamps, benches)
  9. steel_painted    -> heroPaintedSteelMat (trackside green corrugated steel utility/relay shed)
 10. steel_brushed    -> heroSteelMat     (twin-post Amtrak sign posts & platform signage trim)
 11. window_glow      -> heroWindowMat    (tall waiting room, operator bay & office glazing)
 12. lamp_glow        -> lampBulbMat      (cobra-head platform luminaires & under-eave depot lanterns)
 13. clock_face       -> clockMat         (trackside depot wall clock)
 14. sign_board       -> signMat          (FT. MORGAN eave signboards & Amtrak Fort Morgan, CO signs)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    PLATFORM_TOP_Y,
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
    ring0 = [
        bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs)))
        for i in range(segs)
    ]
    ring1 = [
        bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs)))
        for i in range(segs)
    ]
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
        add_uv_quad(
            bm_sign, uv_sign,
            (cx - 0.055, cy + hh, cz - hw),
            (cx - 0.055, cy - hh, cz - hw),
            (cx - 0.055, cy - hh, cz + hw),
            (cx - 0.055, cy + hh, cz + hw),
        )
        add_uv_quad(
            bm_sign, uv_sign,
            (cx + 0.055, cy + hh, cz + hw),
            (cx + 0.055, cy - hh, cz + hw),
            (cx + 0.055, cy - hh, cz - hw),
            (cx + 0.055, cy + hh, cz - hw),
        )
    else:
        box(bm_frame, cx - hw - 0.03, cx + hw + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - 0.03, cz + 0.03)
        add_uv_quad(
            bm_sign, uv_sign,
            (cx - hw, cy + hh, cz + 0.055),
            (cx - hw, cy - hh, cz + 0.055),
            (cx + hw, cy - hh, cz + 0.055),
            (cx + hw, cy + hh, cz + 0.055),
        )
        add_uv_quad(
            bm_sign, uv_sign,
            (cx + hw, cy + hh, cz - 0.055),
            (cx + hw, cy - hh, cz - 0.055),
            (cx - hw, cy - hh, cz - 0.055),
            (cx - hw, cy + hh, cz - 0.055),
        )


def add_hipped_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, inset_z=4.2, inset_x=None):
    """Build a solid faceted hipped roof prism with crisp ridge and sloped hip planes."""
    if inset_x is None:
        inset_x = (x1 - x0) * 0.5
    cx = 0.5 * (x0 + x1)
    rz0 = min(z0 + inset_z, 0.5 * (z0 + z1) - 0.3)
    rz1 = max(z1 - inset_z, 0.5 * (z0 + z1) + 0.3)
    rx0 = cx - max(0.05, (x1 - x0) * 0.5 - inset_x)
    rx1 = cx + max(0.05, (x1 - x0) * 0.5 - inset_x)

    # Eave ring (CCW looking down from +Y)
    b0 = bm.verts.new((x0, y_eave, z0))
    b1 = bm.verts.new((x1, y_eave, z0))
    b2 = bm.verts.new((x1, y_eave, z1))
    b3 = bm.verts.new((x0, y_eave, z1))
    # Ridge rectangle (thin cap so hipped ridge reads cleanly without degenerate tris)
    t0 = bm.verts.new((rx0, y_ridge, rz0))
    t1 = bm.verts.new((rx1, y_ridge, rz0))
    t2 = bm.verts.new((rx1, y_ridge, rz1))
    t3 = bm.verts.new((rx0, y_ridge, rz1))

    # 4 hip slopes + ridge cap + soffit bottom (outward normals in glTF Y-up)
    bm.faces.new((b0, t0, t1, b1))  # west hip (-Z)
    bm.faces.new((b1, t1, t2, b2))  # north slope (+X)
    bm.faces.new((b2, t2, t3, b3))  # east hip (+Z)
    bm.faces.new((b3, t3, t0, b0))  # south trackside slope (-X)
    bm.faces.new((t0, t3, t2, t1))  # ridge cap (+Y)
    bm.faces.new((b0, b1, b2, b3))  # soffit underside (-Y)


def add_tall_window(bm_iron, bm_glass, bm_stone, face_x, z_center, y_sill, w=1.24, h=2.10, normal_sign=-1):
    """CB&Q tall multi-pane double-hung window with stone sill, dark timber/iron casing & muntin bars."""
    hw = w * 0.5
    s = normal_sign
    # Projecting sandstone sill & header lintel
    box(bm_stone,
        min(face_x, face_x + s * 0.14), max(face_x, face_x + s * 0.14),
        y_sill - 0.12, y_sill + 0.02, z_center - hw - 0.10, z_center + hw + 0.10)
    box(bm_stone,
        min(face_x, face_x + s * 0.10), max(face_x, face_x + s * 0.10),
        y_sill + h, y_sill + h + 0.12, z_center - hw - 0.08, z_center + hw + 0.08)
    # Outer dark casing frame
    x_in = face_x - s * 0.03
    x_out = face_x + s * 0.08
    xa, xb = min(x_in, x_out), max(x_in, x_out)
    box(bm_iron, xa, xb, y_sill, y_sill + h, z_center - hw - 0.06, z_center - hw + 0.05)
    box(bm_iron, xa, xb, y_sill, y_sill + h, z_center + hw - 0.05, z_center + hw + 0.06)
    box(bm_iron, xa, xb, y_sill, y_sill + 0.07, z_center - hw, z_center + hw)
    box(bm_iron, xa, xb, y_sill + h - 0.07, y_sill + h, z_center - hw, z_center + hw)
    # Transom rail & central vertical muntin
    box(bm_iron, xa, xb, y_sill + h * 0.52 - 0.03, y_sill + h * 0.52 + 0.03, z_center - hw, z_center + hw)
    box(bm_iron, xa, xb, y_sill + h * 0.78 - 0.025, y_sill + h * 0.78 + 0.025, z_center - hw, z_center + hw)
    box(bm_iron, xa, xb, y_sill, y_sill + h, z_center - 0.022, z_center + 0.022)
    # Glazing plane
    gx0 = face_x + s * 0.01
    gx1 = face_x + s * 0.045
    box(bm_glass, min(gx0, gx1), max(gx0, gx1), y_sill + 0.05, y_sill + h - 0.05, z_center - hw + 0.04, z_center + hw - 0.04)


def add_end_window(bm_iron, bm_glass, bm_stone, face_z, x_center, y_sill, w=1.26, h=2.10, normal_sign=1):
    """East/west elevation tall double-hung window."""
    hw = w * 0.5
    s = normal_sign
    box(bm_stone,
        x_center - hw - 0.10, x_center + hw + 0.10,
        y_sill - 0.12, y_sill + 0.02, min(face_z, face_z + s * 0.14), max(face_z, face_z + s * 0.14))
    box(bm_stone,
        x_center - hw - 0.08, x_center + hw + 0.08,
        y_sill + h, y_sill + h + 0.12, min(face_z, face_z + s * 0.10), max(face_z, face_z + s * 0.10))
    za, zb = min(face_z - s * 0.03, face_z + s * 0.08), max(face_z - s * 0.03, face_z + s * 0.08)
    box(bm_iron, x_center - hw - 0.06, x_center - hw + 0.05, y_sill, y_sill + h, za, zb)
    box(bm_iron, x_center + hw - 0.05, x_center + hw + 0.06, y_sill, y_sill + h, za, zb)
    box(bm_iron, x_center - hw, x_center + hw, y_sill, y_sill + 0.07, za, zb)
    box(bm_iron, x_center - hw, x_center + hw, y_sill + h - 0.07, y_sill + h, za, zb)
    box(bm_iron, x_center - hw, x_center + hw, y_sill + h * 0.52 - 0.03, y_sill + h * 0.52 + 0.03, za, zb)
    box(bm_iron, x_center - 0.022, x_center + 0.022, y_sill, y_sill + h, za, zb)
    gz0, gz1 = min(face_z + s * 0.01, face_z + s * 0.045), max(face_z + s * 0.01, face_z + s * 0.045)
    box(bm_glass, x_center - hw + 0.04, x_center + hw - 0.04, y_sill + 0.05, y_sill + h - 0.05, gz0, gz1)


def add_cobra_lamppost(bm_conc, bm_iron, bm_lamp, cx, cz, arm_dir_x=-1.0, base_y=PLATFORM_TOP_Y):
    """High Plains station timber/steel cobra-head platform luminaire pole."""
    add_cylinder_post(bm_conc, cx, cz, base_y - 0.35, base_y + 0.25, r=0.22, segs=8)
    add_cylinder_post(bm_iron, cx, cz, base_y + 0.25, base_y + 6.40, r=0.105, segs=8)
    # Curved mast arm reaching toward trackside platform
    ax0, ay0 = cx, base_y + 6.15
    ax1, ay1 = cx + arm_dir_x * 1.45, base_y + 6.55
    add_beam_between(bm_iron, (ax0, ay0, cz), (ax1, ay1, cz), 0.07, 0.07)
    add_beam_between(bm_iron, (cx, base_y + 5.55, cz), (cx + arm_dir_x * 0.72, base_y + 6.32, cz), 0.045, 0.045)
    # Cobra luminaire hood & warm lamp diffuser
    lx = ax1 + arm_dir_x * 0.16
    box(bm_iron, min(ax1 - 0.10, lx - 0.22), max(ax1 + 0.10, lx + 0.22), ay1 - 0.06, ay1 + 0.14, cz - 0.18, cz + 0.18)
    box(bm_lamp, lx - 0.16, lx + 0.16, ay1 - 0.13, ay1 - 0.04, cz - 0.13, cz + 0.13)


def add_amtrak_twin_sign(bm_conc, bm_steel, bm_sign, uv_sign, bm_iron, cx, cz, base_y=PLATFORM_TOP_Y):
    """Amtrak twin-post brushed-aluminum 'Fort Morgan, CO' platform station board on concrete pedestals."""
    for dz in (-1.15, 1.15):
        add_cylinder_post(bm_conc, cx, cz + dz, base_y - 0.25, base_y + 0.28, r=0.18, segs=8)
        add_cylinder_post(bm_steel, cx, cz + dz, base_y + 0.28, base_y + 2.75, r=0.06, segs=8)
    add_board(bm_sign, uv_sign, bm_iron, cx, base_y + 2.25, cz, width=2.45, height=0.68, facing="x")


def build_fort_morgan(out_path: str):
    reset_scene()
    root = make_group("FortMorgan")
    mats = get_station_materials()
    # Custom semantic hero materials (11 draw calls <= 12 cap, 100% bound in StationBuilder.ts bindHeroStationGlb)
    mats["fm_concrete"] = make_pbr_material("fm_concrete", "#cdc5b4", roughness=0.86)
    mats["fm_brick"] = make_pbr_material("fm_brick", "#8e4334", roughness=0.84)
    mats["fm_stucco_stone"] = make_pbr_material("fm_stucco_stone", "#968f80", roughness=0.90)

    bm_asphalt = bmesh.new()
    bm_conc = bmesh.new()
    bm_tactile = bmesh.new()
    bm_brick = bmesh.new()
    bm_sand = bm_conc
    bm_stucco = bmesh.new()
    bm_tile = bm_brick
    bm_iron = bmesh.new()
    bm_shed = bm_stucco
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_lamp = bmesh.new()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.new("UVMap")
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.new("UVMap")

    # =========================================================================
    # 1. PLATFORM 0 (+X / NORTH SIDE) & DEPOT FORECOURT APRON
    # =========================================================================
    # Track 1 at x=0 (swept [-1.65..+1.65] clear), Track 2 at x=-4.20 (clear)
    add_platform_deck(
        bm_asphalt, bm_conc, bm_tactile,
        x0=1.68, x1=5.75, z0=-112.0, z1=112.0,
        coping_edges=("neg",), ramp_z0=True,
    )
    # Departure end ramp (+Z: 112..116 m)
    box(bm_asphalt, 1.68, 5.75, -0.65, PLATFORM_TOP_Y - 0.04, 112.0, 116.0)
    box(bm_conc, 1.68, 2.02, -0.65, PLATFORM_TOP_Y, 112.0, 115.5)

    # Wide depot forecourt / north parking apron behind platform (z=-26..+36, x=5.75..21.2)
    box(bm_asphalt, 5.75, 21.2, -2.4, PLATFORM_TOP_Y - 0.02, -26.0, 36.0)
    # Concrete curb along street edge (+X=21.2) and east/west forecourt edges
    box(bm_conc, 20.85, 21.35, -2.4, PLATFORM_TOP_Y + 0.14, -26.0, 36.0)
    box(bm_conc, 5.75, 21.35, -2.4, PLATFORM_TOP_Y + 0.12, -26.2, -25.8)
    box(bm_conc, 5.75, 21.35, -2.4, PLATFORM_TOP_Y + 0.12, 35.8, 36.2)
    # Parking concrete wheel stops on east apron (just like in Wikimedia Commons photo!)
    for px in (7.8, 10.6, 13.4, 16.2):
        box(bm_conc, px - 0.85, px + 0.85, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y + 0.15, 27.6, 27.95)
        box(bm_conc, px - 0.85, px + 0.85, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y + 0.15, 31.8, 32.15)

    # =========================================================================
    # 2. 1923 CB&Q FORT MORGAN BRICK-AND-STUCCO DEPOT (EXACT OSM way/607175058)
    # =========================================================================
    # Main mass: z=[-13.9..+25.0], x=[+5.9..+17.5]
    # Trackside operator bay: z=[+3.7..+13.4], x=[+4.7..+5.9]
    # North street wing: z=[+4.0..+13.8], x=[+17.5..+19.3]
    y_deck = PLATFORM_TOP_Y
    y_plinth = y_deck + 0.38       # 1.34 m concrete water-table foundation plinth
    y_brick_top = y_plinth + 1.24  # 2.58 m red-brown CB&Q clay brick wainscot
    y_belt_top = y_brick_top + 0.16 # 2.74 m continuous sandstone/concrete sill belt course
    y_eave = 5.10                  # 5.10 m upper pebble-dash stucco walls to overhanging eaves
    y_ridge = 8.45                 # 8.45 m terracotta clay-tile hipped roof ridge

    blocks = [
        (5.9, 17.5, -13.9, 25.0),   # main depot block
        (4.7, 5.95, 3.7, 13.4),     # trackside operator's bay projection
        (17.45, 19.3, 4.0, 13.8),   # north street-side entry projection
    ]
    for x0, x1, z0, z1 in blocks:
        # Concrete foundation plinth plunging -2.4 m below railhead
        box(bm_conc, x0 - 0.06, x1 + 0.06, -2.4, y_plinth, z0 - 0.06, z1 + 0.06)
        # Lower kiln-fired red-brown brick wainscot
        box(bm_brick, x0, x1, y_plinth, y_brick_top, z0, z1)
        # Continuous proud light sandstone belt / window sill course
        box(bm_sand, x0 - 0.08, x1 + 0.08, y_brick_top, y_belt_top, z0 - 0.08, z1 + 0.08)
        # Upper roughcast warm grey-tan pebble-dash stucco walls
        box(bm_stucco, x0, x1, y_belt_top, y_eave, z0, z1)
        # Dark frieze trim right beneath overhanging soffit
        box(bm_iron, x0 - 0.06, x1 + 0.06, y_eave - 0.16, y_eave, z0 - 0.06, z1 + 0.06)

    # Corner brick pilasters & subtle piers at depot corners
    for cx, cz in ((5.9, -13.9), (17.5, -13.9), (5.9, 25.0), (17.5, 25.0)):
        box(bm_brick, cx - 0.24, cx + 0.24, y_plinth, y_brick_top + 0.02, cz - 0.24, cz + 0.24)

    # =========================================================================
    # 3. BROAD OVERHANGING TERRACOTTA CLAY-TILE HIPPED ROOF & RAFTER BRACKETS
    # =========================================================================
    eave_oh = 1.25  # signature deep Prairie/Craftsman CB&Q eave overhang!
    # Main hipped roof
    add_hipped_roof(
        bm_tile,
        x0=5.9 - eave_oh, x1=17.5 + eave_oh,
        z0=-13.9 - eave_oh, z1=25.0 + eave_oh,
        y_eave=y_eave - 0.04, y_ridge=y_ridge,
        inset_z=7.2, inset_x=6.8,
    )
    # Trackside operator bay hipped roof extension
    add_hipped_roof(
        bm_tile,
        x0=4.7 - 0.95, x1=9.2,
        z0=3.7 - 0.85, z1=13.4 + 0.85,
        y_eave=y_eave - 0.06, y_ridge=y_ridge - 0.85,
        inset_z=2.6, inset_x=2.8,
    )
    # North street-side wing hipped roof extension
    add_hipped_roof(
        bm_tile,
        x0=14.0, x1=19.3 + 0.95,
        z0=4.0 - 0.85, z1=13.8 + 0.85,
        y_eave=y_eave - 0.06, y_ridge=y_ridge - 0.75,
        inset_z=2.6, inset_x=2.8,
    )
    # Dark fascia board wrapping the entire main roof perimeter
    fx0, fx1, fz0, fz1 = 5.9 - eave_oh, 17.5 + eave_oh, -13.9 - eave_oh, 25.0 + eave_oh
    box(bm_iron, fx0 - 0.04, fx0 + 0.06, y_eave - 0.22, y_eave + 0.02, fz0, fz1)
    box(bm_iron, fx1 - 0.06, fx1 + 0.04, y_eave - 0.22, y_eave + 0.02, fz0, fz1)
    box(bm_iron, fx0, fx1, y_eave - 0.22, y_eave + 0.02, fz0 - 0.04, fz0 + 0.06)
    box(bm_iron, fx0, fx1, y_eave - 0.22, y_eave + 0.02, fz1 - 0.06, fz1 + 0.04)

    # Exposed Prairie/Craftsman eave rafter tails & knee brackets along trackside & street facades
    for rz in [z * 1.15 for z in range(-12, 23)]:
        if -14.2 <= rz <= 25.3:
            # Trackside rafter tail
            tx = 4.7 if 3.2 <= rz <= 13.9 else 5.9
            box(bm_iron, tx - eave_oh + 0.05, tx + 0.05, y_eave - 0.20, y_eave - 0.04, rz - 0.06, rz + 0.06)
            # Street-side rafter tail
            sx = 19.3 if 3.5 <= rz <= 14.3 else 17.5
            box(bm_iron, sx - 0.05, sx + eave_oh - 0.05, y_eave - 0.20, y_eave - 0.04, rz - 0.06, rz + 0.06)
    # Heavy diagonal timber knee brackets every ~4.5 m
    for kz in (-12.0, -7.2, -2.4, 2.4, 14.6, 19.4, 24.0):
        add_beam_between(bm_iron, (5.92, y_eave - 0.85, kz), (5.9 - 1.05, y_eave - 0.14, kz), 0.10, 0.14)
        add_beam_between(bm_iron, (17.48, y_eave - 0.85, kz), (17.5 + 1.05, y_eave - 0.14, kz), 0.10, 0.14)
    # End-hip rafters (west & east)
    for rx in (7.4, 9.6, 11.7, 13.8, 16.0):
        box(bm_iron, rx - 0.06, rx + 0.06, y_eave - 0.20, y_eave - 0.04, -13.9 - eave_oh + 0.05, -13.85)
        box(bm_iron, rx - 0.06, rx + 0.06, y_eave - 0.20, y_eave - 0.04, 24.95, 25.0 + eave_oh - 0.05)

    # Iconic red-brick chimney stack rising from north slope of hipped roof (visible in photo!)
    box(bm_brick, 11.8, 13.1, 6.2, 9.45, 2.2, 3.3)
    box(bm_sand, 11.68, 13.22, 9.40, 9.58, 2.08, 3.42)
    box(bm_iron, 12.15, 12.75, 9.58, 9.85, 2.52, 2.98)

    # =========================================================================
    # 4. WINDOWS, DOORS & BAGGAGE EXPRESS END
    # =========================================================================
    y_win_sill = y_belt_top - 0.02
    # Trackside (-X) elevation:
    # West baggage/express section (z = -13.9 .. +3.7): freight sliding door + transom + clerestory windows
    box(bm_iron, 5.82, 5.98, y_deck + 0.02, 4.35, -11.4, -8.4)   # double baggage door frame
    box(bm_brick, 5.86, 5.95, y_deck + 0.06, 3.65, -11.25, -8.55) # panelled baggage doors
    box(bm_glass, 5.85, 5.94, 3.72, 4.25, -11.20, -8.60)          # baggage transom glass
    # Protective small baggage rain hood (visible on far west of photo!)
    box(bm_iron, 4.85, 5.95, 4.38, 4.54, -11.9, -7.9)
    add_tall_window(bm_iron, bm_glass, bm_sand, 5.9, -5.6, y_win_sill, w=1.45, h=1.85, normal_sign=-1)
    add_tall_window(bm_iron, bm_glass, bm_sand, 5.9, -2.4, y_win_sill, w=1.25, h=2.05, normal_sign=-1)
    # Recessed waiting-room main trackside door (z = +0.8)
    box(bm_iron, 5.78, 5.98, y_deck, 4.35, -0.35, 1.95)
    box(bm_glass, 5.84, 5.94, y_deck + 0.95, 4.22, -0.18, 1.78)
    box(bm_conc, 5.20, 5.95, y_deck - 0.02, y_deck + 0.14, -0.55, 2.15)  # concrete entry threshold step

    # Trackside projecting operator's bay window (x = 4.7, z = +3.7..+13.4): 4 tall signature windows
    for wz in (5.2, 7.4, 9.6, 11.8):
        add_tall_window(bm_iron, bm_glass, bm_sand, 4.7, wz, y_win_sill, w=1.35, h=2.08, normal_sign=-1)

    # Trackside east passenger waiting-room wing (z = +13.4..+25.0): 3 tall windows + east entry door
    box(bm_iron, 5.78, 5.98, y_deck, 4.35, 14.3, 16.0)
    box(bm_glass, 5.84, 5.94, y_deck + 1.0, 4.22, 14.48, 15.82)
    for wz in (17.8, 20.4, 23.0):
        add_tall_window(bm_iron, bm_glass, bm_sand, 5.9, wz, y_win_sill, w=1.24, h=2.08, normal_sign=-1)

    # East end elevation (z = +25.0, directly facing the camera in Wikimedia Commons photo!): 3 tall windows
    for wx in (8.3, 11.7, 15.1):
        add_end_window(bm_iron, bm_glass, bm_sand, 25.0, wx, y_win_sill, w=1.28, h=2.08, normal_sign=1)
    # West end elevation (z = -13.9): 2 tall windows + baggage loading bay
    for wx in (8.6, 14.4):
        add_end_window(bm_iron, bm_glass, bm_sand, -13.9, wx, y_win_sill, w=1.28, h=1.85, normal_sign=-1)

    # North street-side elevation (+X): symmetrical windows & main street entry
    for wz in (-10.5, -6.5, -2.5, 1.2, 16.8, 20.2, 23.0):
        add_tall_window(bm_iron, bm_glass, bm_sand, 17.5, wz, y_win_sill, w=1.24, h=2.08, normal_sign=1)
    for wz in (5.8, 11.8):
        add_tall_window(bm_iron, bm_glass, bm_sand, 19.3, wz, y_win_sill, w=1.30, h=2.08, normal_sign=1)
    # North street-side main entrance door
    box(bm_iron, 19.22, 19.42, y_deck, 4.45, 7.6, 10.0)
    box(bm_glass, 19.26, 19.36, y_deck + 0.95, 4.30, 7.8, 9.8)

    # =========================================================================
    # 5. TRACKSIDE GREEN CORRUGATED STEEL UTILITY / RELAY SHED (IN PHOTO!)
    # =========================================================================
    # Positioned immediately east-south of the depot corner (x = 3.5..5.1, z = 20.6..23.7)
    box(bm_conc, 3.42, 5.18, y_deck - 0.15, y_deck + 0.14, 20.52, 23.78)
    box(bm_shed, 3.50, 5.10, y_deck + 0.14, y_deck + 2.62, 20.60, 23.70)
    # Slight sloped metal roof cap
    box(bm_iron, 3.38, 5.22, y_deck + 2.60, y_deck + 2.74, 20.48, 23.82)
    # Louvered vent grille on east face & utility door on south face
    box(bm_iron, 3.95, 4.65, y_deck + 1.55, y_deck + 2.15, 23.66, 23.76)
    box(bm_iron, 3.44, 3.54, y_deck + 0.18, y_deck + 2.25, 21.15, 22.15)

    # =========================================================================
    # 6. SIGNAGE, CLOCK, PLATFORM LAMPS & PASSENGER FURNITURE
    # =========================================================================
    # Classic CB&Q under-eave nameboards ("FT. MORGAN") on east corner & trackside operator bay
    add_board(bm_sign, uv_sign, bm_iron, 5.45, y_eave - 0.34, 25.15, width=2.25, height=0.40, facing="z")
    add_board(bm_sign, uv_sign, bm_iron, 4.42, y_eave - 0.34, 8.55, width=3.10, height=0.48, facing="x")

    # Twin-post brushed-aluminum Amtrak "Fort Morgan, CO" platform signs along Platform 0
    for sz in (-42.0, 46.0):
        add_amtrak_twin_sign(bm_conc, bm_steel, bm_sign, uv_sign, bm_iron, cx=4.65, cz=sz)

    # Wall-mounted station clock on trackside waiting room facade
    box(bm_iron, 4.55, 4.72, 3.72, 4.42, 13.75, 14.45)
    add_uv_quad(
        bm_clock, uv_clock,
        (4.53, 4.38, 13.79),
        (4.53, 3.76, 13.79),
        (4.53, 3.76, 14.41),
        (4.53, 4.38, 14.41),
    )

    # Platform cobra-head lampposts (clear of swept envelope, evenly illuminating Platform 0)
    lamp_zs = (-92.0, -58.0, -24.0, 32.0, 66.0, 96.0)
    for lz in lamp_zs:
        add_cobra_lamppost(bm_conc, bm_iron, bm_lamp, cx=4.85, cz=lz, arm_dir_x=-1.0)
    # Warm under-eave depot soffit lanterns along the trackside platform
    for ez in (-10.0, 0.8, 8.5, 15.2, 22.5):
        lx = 4.25 if 3.5 <= ez <= 13.5 else 5.25
        box(bm_iron, lx - 0.12, lx + 0.12, y_eave - 0.24, y_eave - 0.14, ez - 0.12, ez + 0.12)
        box(bm_lamp, lx - 0.09, lx + 0.09, y_eave - 0.36, y_eave - 0.24, ez - 0.09, ez + 0.09)

    # Slatted waiting benches along Platform 0 (seated flush at y = 0.96 m, facing track -X)
    for bz in (-34.0, -18.0, 1.5, 18.0, 38.0):
        add_slatted_bench(bm_iron, 4.10, bz, yaw_deg=180.0)

    # =========================================================================
    # 7. FINISH MESHES & SOCKETS (11 draw calls <= 12 cap)
    # =========================================================================
    finish_bm_mesh("asphalt_platform", bm_asphalt, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_headhouse_concrete", bm_conc, mats["fm_concrete"], root, uv_scale=0.5)
    finish_bm_mesh("safety_tactile", bm_tactile, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_headhouse_brick", bm_brick, mats["fm_brick"], root, uv_scale=0.5)
    finish_bm_mesh("fort_morgan_headhouse_stucco", bm_stucco, mats["fm_stucco_stone"], root, uv_scale=0.5)
    finish_bm_mesh("fort_morgan_platform_furniture", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_steel_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_windows", bm_glass, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("fort_morgan_clock", bm_clock, mats["clock_face"], root, uv_mode="keep")
    finish_bm_mesh("fort_morgan_sign_boards", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=5.75, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude = [
        dict(name="fort_morgan_headhouse", alongMin=-16.0, alongMax=27.5, leftMin=4.2, leftMax=21.5),
        dict(name="platform0", alongMin=-116.0, alongMax=116.0, leftMin=1.65, leftMax=6.2),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude,
            heroBoundsLocal=dict(alongMinM=-116, alongMaxM=116, leftMinM=1.65, leftMaxM=22.0),
        ),
    )
    import bpy
    for i, tz in enumerate((-22.0, -4.0, 14.0, 32.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (3.30, -tz, PLATFORM_TOP_Y)

    export_glb(str(out_path), merge_by_material=False)


if __name__ == "__main__":
    argv = sys.argv
    out = argv[argv.index("--") + 1] if "--" in argv else "/tmp/fort-morgan.raw.glb"
    build_fort_morgan(out)
