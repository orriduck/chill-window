"""McCook Amtrak / CB&Q Burlington Station (MCK) — 1926 Tudor/Gothic Revival red-brick depot.

Photo-verified against Wikimedia Commons (Category:McCook station):
  - File:McCook_station,_June_2022.jpg (open concrete Amtrak platform with yellow tactile strip,
    black heritage acorn lampposts on concrete cylinder bases, twin-post brushed-aluminum Amtrak
    "McCook, NE" sign on concrete pedestals, beige utility shed, red-brick 1926 depot on north side,
    BNSF lattice microwave tower behind roof, towering concrete grain elevator down the line east,
    freight tank cars in BNSF yard to the south)
  - File:McCook_station_building,_June_2022.jpg (SW three-quarter close-up: rusticated brown-red stone
    base plinth, three monumental pointed-arch bays on west and south facades, stepped brick buttresses
    with peaked stone finials, paired dark-framed 2nd-floor windows, wrap-around checkerboard diamond
    brick-and-stone parapet frieze, tie-rod suspended entrance canopies, SW ADA ramp with pipe railings)
  - File:McCook,_Nebraska_RR_station_from_SE.JPG (SE trackside elevation: 4-bay two-story brick office
    east wing, stepped brick cornice, arched ground-floor doors, rusticated stone plinth, east gable
    red-iron fire escape stair balcony)
  - File:McCook,_Nebraska_RR_station_from_NW.JPG (NW corner: stepped buttresses, peaked stone finials,
    checkerboard diamond frieze, pointed-arch waiting room windows, tie-rod entrance canopy)

Coordinate convention (even station #144, platformSideInGame = -1 / right):
  +Z = along (eastbound 92.9 deg toward Indianola / Cambridge / Arapahoe / Oxford / Holdrege / Hastings)
  -X = right (SOUTH side: Platform 0 boarding island [-7.08..-1.68] between Track 1 [0] and Track 2 [-8.76];
              Track 2 swept [-10.38..-7.14] kept 100% clear; BNSF freight yard lies further south <-11.3 m)
  +X = left  (NORTH side, TRUE OSM depot side: north Amtrak platform apron [+1.68..+13.0],
              1926 Tudor Revival McCook Depot [+13.2..+28.8], z [-16.8..+18.6], matching OSM way/403559520!)
  +Y = up (0 at railhead, PLATFORM_TOP_Y = 0.96 m)

Material audit (12 draw calls, 100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback!):
  1. asphalt_platform -> heroAsphaltMat
  2. safety_tactile   -> heroTactileMat
  3. mccook_concrete  -> heroLimestoneMat (*_concrete)
  4. mccook_brick     -> heroBrickMat     (*_brick — rich 1926 CB&Q dark red-brown clay brick)
  5. sandstone_warm   -> heroSandstoneMat (rusticated stone plinth, peaked buttress finials, diamond frieze, sills)
  6. roof_slate       -> heroSlateMat     (parapet roof membrane & platform utility shed siding)
  7. iron_dark        -> heroIronMat      (heritage acorn lampposts, tie-rod canopies, ADA rails, benches, frames)
  8. steel_brushed    -> heroSteelMat     (twin-post Amtrak sign posts, BNSF microwave radio tower & dishes)
  9. window_glow      -> heroWindowMat    (pointed-arch waiting room glazing & 2nd-story sash windows)
 10. lamp_glow        -> lampBulbMat      (warm heritage acorn globes & entrance canopy lights)
 11. clock_face       -> clockMat         (station clock)
 12. sign_board       -> signMat          (Amtrak "McCook, NE" platform boards & entrance signs)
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
        # -X face (facing -X)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.055, cy + hh, cz - hw),
                    (cx - 0.055, cy - hh, cz - hw),
                    (cx - 0.055, cy - hh, cz + hw),
                    (cx - 0.055, cy + hh, cz + hw))
        # +X face (facing +X)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.055, cy + hh, cz + hw),
                    (cx + 0.055, cy - hh, cz + hw),
                    (cx + 0.055, cy - hh, cz - hw),
                    (cx + 0.055, cy + hh, cz - hw))
    else:
        box(bm_frame, cx - hw - 0.03, cx + hw + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - 0.03, cz + 0.03)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - hw, cy + hh, cz + 0.055),
                    (cx - hw, cy - hh, cz + 0.055),
                    (cx + hw, cy - hh, cz + 0.055),
                    (cx + hw, cy + hh, cz + 0.055))
        add_uv_quad(bm_sign, uv_sign,
                    (cx + hw, cy + hh, cz - 0.055),
                    (cx + hw, cy - hh, cz - 0.055),
                    (cx - hw, cy - hh, cz - 0.055),
                    (cx - hw, cy + hh, cz - 0.055))


def add_heritage_lamppost(bm_conc, bm_iron, bm_lamp, cx, cz, base_y=0.96):
    """McCook's real black Victorian/heritage acorn lamppost on a concrete cylinder pedestal."""
    add_cylinder_post(bm_conc, cx, cz, base_y - 0.30, base_y + 0.14, r=0.26, segs=8)
    add_cylinder_post(bm_iron, cx, cz, base_y + 0.14, base_y + 0.45, r=0.18, segs=8)
    add_cylinder_post(bm_iron, cx, cz, base_y + 0.45, base_y + 3.65, r=0.075, segs=8)
    # Collar & lantern housing
    add_cylinder_post(bm_iron, cx, cz, base_y + 3.55, base_y + 3.74, r=0.14, segs=8)
    add_cylinder_post(bm_lamp, cx, cz, base_y + 3.74, base_y + 4.18, r=0.19, segs=8)
    # Acorn cap & finial
    add_cylinder_post(bm_iron, cx, cz, base_y + 4.18, base_y + 4.30, r=0.24, segs=8)
    add_cylinder_post(bm_iron, cx, cz, base_y + 4.30, base_y + 4.48, r=0.07, segs=6)


def add_amtrak_twin_post_sign(bm_conc, bm_steel, bm_sign, uv_sign, cx, cz, base_y=0.96):
    """Photo-verified Amtrak twin-post brushed-aluminum 'McCook, NE' sign on concrete pedestals."""
    for dz in (-0.98, 0.98):
        add_cylinder_post(bm_conc, cx, cz + dz, base_y - 0.30, base_y + 0.48, r=0.19, segs=8)
        add_cylinder_post(bm_steel, cx, cz + dz, base_y + 0.48, base_y + 2.48, r=0.06, segs=8)
    add_board(bm_sign, uv_sign, bm_steel, cx, base_y + 2.16, cz, width=1.92, height=0.52, facing="x")


def add_peaked_finial(bm_stone, x0, x1, z0, z1, y0, y1):
    """Tudor Revival peaked sandstone buttress finial cap."""
    ym = y0 + (y1 - y0) * 0.42
    box(bm_stone, x0, x1, y0, ym, z0, z1)
    # Gabled peak along X or Z depending on longer side
    xm = 0.5 * (x0 + x1)
    zm = 0.5 * (z0 + z1)
    if (x1 - x0) >= (z1 - z0):
        # Ridge along X
        p0 = bm_stone.verts.new((x0, ym, z0))
        p1 = bm_stone.verts.new((x1, ym, z0))
        p2 = bm_stone.verts.new((x1, ym, z1))
        p3 = bm_stone.verts.new((x0, ym, z1))
        r0 = bm_stone.verts.new((x0, y1, zm))
        r1 = bm_stone.verts.new((x1, y1, zm))
        bm_stone.faces.new((p0, p1, r1, r0))
        bm_stone.faces.new((p2, p3, r0, r1))
        bm_stone.faces.new((p3, p0, r0))
        bm_stone.faces.new((p1, p2, r1))
    else:
        # Ridge along Z
        p0 = bm_stone.verts.new((x0, ym, z0))
        p1 = bm_stone.verts.new((x1, ym, z0))
        p2 = bm_stone.verts.new((x1, ym, z1))
        p3 = bm_stone.verts.new((x0, ym, z1))
        r0 = bm_stone.verts.new((xm, y1, z0))
        r1 = bm_stone.verts.new((xm, y1, z1))
        bm_stone.faces.new((p1, p2, r1, r0))
        bm_stone.faces.new((p3, p0, r0, r1))
        bm_stone.faces.new((p0, p1, r0))
        bm_stone.faces.new((p2, p3, r1))


def add_pointed_arch_bay(bm_win, bm_iron, bm_stone, face_axis, face_coord, center_u, y_sill, y_spring, y_apex, half_w, normal_sign):
    """Recessed Tudor pointed-arch window/door opening with frame, mullions & stone sill/voussoir."""
    n = normal_sign
    # Stone sill projecting proud
    if face_axis == "x":
        box(bm_stone, face_coord + min(0, n * 0.18), face_coord + max(0, n * 0.18),
            y_sill - 0.16, y_sill + 0.04, center_u - half_w - 0.16, center_u + half_w + 0.16)
        # Main rectangular lower glazing (proud of solid brick wall, recessed inside buttresses & stone arch trim)
        gx = face_coord + n * 0.04
        box(bm_win, gx - 0.04, gx + 0.04, y_sill + 0.04, y_spring, center_u - half_w, center_u + half_w)
        # Pointed arch upper glazing (3-step Gothic/Tudor arch approximation)
        steps = 4
        for i in range(steps):
            t0 = i / steps
            t1 = (i + 1) / steps
            ya = y_spring + (y_apex - y_spring) * t0
            yb = y_spring + (y_apex - y_spring) * t1
            wa = half_w * math.cos(t0 * math.pi * 0.48)
            wb = half_w * math.cos(t1 * math.pi * 0.48)
            w_mid = 0.5 * (wa + wb)
            if w_mid > 0.08:
                box(bm_win, gx - 0.04, gx + 0.04, ya, yb, center_u - w_mid, center_u + w_mid)
                # Arch brick/stone surround trim
                box(bm_stone, face_coord + min(0, n * 0.12), face_coord + max(0, n * 0.12),
                    ya, yb, center_u - w_mid - 0.18, center_u - w_mid)
                box(bm_stone, face_coord + min(0, n * 0.12), face_coord + max(0, n * 0.12),
                    ya, yb, center_u + w_mid, center_u + w_mid + 0.18)
        # Keystone at apex
        box(bm_stone, face_coord + min(0, n * 0.18), face_coord + max(0, n * 0.18),
            y_apex - 0.14, y_apex + 0.28, center_u - 0.22, center_u + 0.22)
        # Iron mullions & transom bar
        fx = face_coord + n * 0.09
        box(bm_iron, fx - 0.05, fx + 0.05, y_sill, y_spring, center_u - half_w - 0.06, center_u - half_w + 0.06)
        box(bm_iron, fx - 0.05, fx + 0.05, y_sill, y_spring, center_u + half_w - 0.06, center_u + half_w + 0.06)
        box(bm_iron, fx - 0.05, fx + 0.05, y_sill, y_apex - 0.10, center_u - 0.05, center_u + 0.05)
        box(bm_iron, fx - 0.05, fx + 0.05, y_spring - 0.08, y_spring + 0.08, center_u - half_w, center_u + half_w)
        box(bm_iron, fx - 0.05, fx + 0.05, y_sill + 1.55, y_sill + 1.67, center_u - half_w, center_u + half_w)
    else:
        box(bm_stone, center_u - half_w - 0.16, center_u + half_w + 0.16,
            y_sill - 0.16, y_sill + 0.04, face_coord + min(0, n * 0.18), face_coord + max(0, n * 0.18))
        gz = face_coord + n * 0.04
        box(bm_win, center_u - half_w, center_u + half_w, y_sill + 0.04, y_spring, gz - 0.04, gz + 0.04)
        steps = 4
        for i in range(steps):
            t0 = i / steps
            t1 = (i + 1) / steps
            ya = y_spring + (y_apex - y_spring) * t0
            yb = y_spring + (y_apex - y_spring) * t1
            wa = half_w * math.cos(t0 * math.pi * 0.48)
            wb = half_w * math.cos(t1 * math.pi * 0.48)
            w_mid = 0.5 * (wa + wb)
            if w_mid > 0.08:
                box(bm_win, center_u - w_mid, center_u + w_mid, ya, yb, gz - 0.04, gz + 0.04)
                box(bm_stone, center_u - w_mid - 0.18, center_u - w_mid, ya, yb,
                    face_coord + min(0, n * 0.12), face_coord + max(0, n * 0.12))
                box(bm_stone, center_u + w_mid, center_u + w_mid + 0.18, ya, yb,
                    face_coord + min(0, n * 0.12), face_coord + max(0, n * 0.12))
        box(bm_stone, center_u - 0.22, center_u + 0.22, y_apex - 0.14, y_apex + 0.28,
            face_coord + min(0, n * 0.18), face_coord + max(0, n * 0.18))
        fz = face_coord + n * 0.09
        box(bm_iron, center_u - half_w - 0.06, center_u - half_w + 0.06, y_sill, y_spring, fz - 0.05, fz + 0.05)
        box(bm_iron, center_u + half_w - 0.06, center_u + half_w + 0.06, y_sill, y_spring, fz - 0.05, fz + 0.05)
        box(bm_iron, center_u - 0.05, center_u + 0.05, y_sill, y_apex - 0.10, fz - 0.05, fz + 0.05)
        box(bm_iron, center_u - half_w, center_u + half_w, y_spring - 0.08, y_spring + 0.08, fz - 0.05, fz + 0.05)


def add_checkerboard_frieze(bm_stone, face_axis, face_coord, u0, u1, y0, y1, normal_sign):
    """McCook's signature checkerboard / crosshatch stone-and-brick decorative parapet band."""
    n = normal_sign
    tile_u = 0.42
    tile_y = 0.34
    nu = max(2, int((u1 - u0) / tile_u))
    ny = max(2, int((y1 - y0) / tile_y))
    du = (u1 - u0) / nu
    dy = (y1 - y0) / ny
    depth = 0.10
    for iy in range(ny):
        ya = y0 + iy * dy + 0.02
        yb = y0 + (iy + 1) * dy - 0.02
        for iu in range(nu):
            if (iu + iy) % 2 != 0:
                continue
            ua = u0 + iu * du + 0.03
            ub = u0 + (iu + 1) * du - 0.03
            if face_axis == "x":
                box(bm_stone, face_coord + min(0, n * depth), face_coord + max(0, n * depth), ya, yb, ua, ub)
            else:
                box(bm_stone, ua, ub, ya, yb, face_coord + min(0, n * depth), face_coord + max(0, n * depth))


def build_mccook_depot(bm_brick, bm_stone, bm_conc, bm_roof, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock):
    """Build the real 1926 Tudor Revival CB&Q McCook Depot on the NORTH (+X) side of Track 1.

    Footprint matches OSM way/403559520: along z in [-16.6, +18.6] (35.2 m), left x in [+13.4, +28.8] (15.4 m).
    Plinth plunges to y = -2.40 m (strictly <= -1.0 m).
    """
    x_front = 13.4   # South trackside facade facing Track 1 (-X)
    x_back = 28.8    # North street-side facade (+X)
    z_west = -16.6   # West end (Norris Ave / passenger waiting room)
    z_mid = -3.4     # Division between taller 3-bay Tudor waiting room & 4-bay BNSF office wing
    z_east = 18.6    # East end (fire escape & service bay)

    y_plinth_bot = -2.40
    y_plinth_top = 1.45
    y_west_top = 10.65
    y_east_top = 9.75

    # 1. Heavy rusticated red-brown sandstone ashlar base plinth (wraps entire depot & plunges to -2.40 m)
    box(bm_stone, x_front - 0.22, x_back + 0.22, y_plinth_bot, y_plinth_top, z_west - 0.22, z_east + 0.22)
    # Plinth chamfered water-table cap course
    box(bm_stone, x_front - 0.28, x_back + 0.28, y_plinth_top - 0.14, y_plinth_top + 0.10, z_west - 0.28, z_east + 0.28)

    # 2. Main red-brown brick volumes: taller West Tudor waiting-room block + East BNSF office wing
    box(bm_brick, x_front, x_back, y_plinth_top, y_west_top, z_west, z_mid)
    box(bm_brick, x_front + 0.25, x_back, y_plinth_top, y_east_top, z_mid, z_east)
    # Recessed dark gravel flat roof inside brick parapets
    box(bm_roof, x_front + 0.45, x_back - 0.45, y_west_top - 0.30, y_west_top + 0.02, z_west + 0.45, z_mid - 0.35)
    box(bm_roof, x_front + 0.70, x_back - 0.45, y_east_top - 0.28, y_east_top + 0.02, z_mid, z_east - 0.45)

    # 3. Continuous sandstone parapet coping & horizontal belt courses
    # West wing parapet coping & mid-height belt course (above pointed arches)
    box(bm_stone, x_front - 0.24, x_back + 0.24, y_west_top - 0.12, y_west_top + 0.22, z_west - 0.24, z_mid + 0.24)
    box(bm_stone, x_front - 0.18, x_back + 0.18, 6.25, 6.55, z_west - 0.18, z_mid + 0.18)
    box(bm_stone, x_front - 0.14, x_back + 0.14, 8.75, 8.95, z_west - 0.14, z_mid + 0.14)
    # East wing parapet coping & stringcourses
    box(bm_stone, x_front + 0.05, x_back + 0.22, y_east_top - 0.12, y_east_top + 0.18, z_mid, z_east + 0.22)
    box(bm_stone, x_front + 0.12, x_back + 0.16, 6.20, 6.42, z_mid, z_east + 0.16)
    box(bm_stone, x_front + 0.12, x_back + 0.16, 8.55, 8.75, z_mid, z_east + 0.16)

    # 4. Stepped brick buttresses with peaked sandstone finials on West Tudor waiting-room block
    # 4 buttresses along South trackside (-X) and North (+X) faces
    butt_zs = [z_west + 0.45, z_west + 4.55, z_west + 8.65, z_mid - 0.45]
    for bz in butt_zs:
        for fx, sgn in ((x_front, -1), (x_back, 1)):
            # Lower thicker stage (plinth -> belt course)
            box(bm_brick, fx + min(0, sgn * 0.55), fx + max(0, sgn * 0.55), y_plinth_top, 6.35, bz - 0.48, bz + 0.48)
            # Sandstone weathering shoulder at mid-height
            box(bm_stone, fx + min(0, sgn * 0.62), fx + max(0, sgn * 0.62), 6.20, 6.62, bz - 0.54, bz + 0.54)
            # Upper slender pier rising above parapet
            box(bm_brick, fx + min(0, sgn * 0.38), fx + max(0, sgn * 0.38), 6.55, y_west_top + 0.45, bz - 0.38, bz + 0.38)
            add_peaked_finial(bm_stone, fx + min(0, sgn * 0.44), fx + max(0, sgn * 0.44),
                              bz - 0.44, bz + 0.44, y_west_top + 0.35, y_west_top + 0.92)
    # 4 buttresses along West street facade (-Z)
    butt_xs = [x_front + 0.45, x_front + 5.25, x_front + 10.15, x_back - 0.45]
    for bx in butt_xs:
        box(bm_brick, bx - 0.48, bx + 0.48, y_plinth_top, 6.35, z_west - 0.55, z_west)
        box(bm_stone, bx - 0.54, bx + 0.54, 6.20, 6.62, z_west - 0.62, z_west + 0.05)
        box(bm_brick, bx - 0.38, bx + 0.38, 6.55, y_west_top + 0.45, z_west - 0.38, z_west)
        add_peaked_finial(bm_stone, bx - 0.44, bx + 0.44, z_west - 0.44, z_west + 0.06, y_west_top + 0.35, y_west_top + 0.92)

    # 5. Signature checkerboard stone-and-brick diamond parapet frieze band (between buttresses)
    for i in range(3):
        add_checkerboard_frieze(bm_stone, "x", x_front, butt_zs[i] + 0.48, butt_zs[i + 1] - 0.48, 8.95, 10.15, -1)
        add_checkerboard_frieze(bm_stone, "x", x_back, butt_zs[i] + 0.48, butt_zs[i + 1] - 0.48, 8.95, 10.15, 1)
        add_checkerboard_frieze(bm_stone, "z", z_west, butt_xs[i] + 0.48, butt_xs[i + 1] - 0.48, 8.95, 10.15, -1)

    # 6. Monumental pointed-arch ground-floor bays + paired 2nd-story windows on West Tudor wing
    # South trackside (-X) 3 bays:
    for i in range(3):
        cz = 0.5 * (butt_zs[i] + butt_zs[i + 1])
        add_pointed_arch_bay(bm_win, bm_iron, bm_stone, "x", x_front, cz, 1.55, 4.35, 5.45, 1.25, -1)
        # Paired 2nd-story dark-framed rectangular windows
        box(bm_win, x_front - 0.08, x_front + 0.02, 6.68, 8.55, cz - 1.28, cz + 1.28)
        box(bm_iron, x_front - 0.12, x_front - 0.02, 6.65, 8.58, cz - 0.06, cz + 0.06)
        box(bm_iron, x_front - 0.12, x_front - 0.02, 7.58, 7.68, cz - 1.32, cz + 1.32)
        box(bm_stone, x_front - 0.18, x_front + 0.02, 6.55, 6.70, cz - 1.38, cz + 1.38)
        # Matching North (+X) 3 bays
        add_pointed_arch_bay(bm_win, bm_iron, bm_stone, "x", x_back, cz, 1.55, 4.35, 5.45, 1.25, 1)
        box(bm_win, x_back - 0.02, x_back + 0.08, 6.68, 8.55, cz - 1.28, cz + 1.28)
        box(bm_iron, x_back + 0.02, x_back + 0.12, 6.65, 8.58, cz - 0.06, cz + 0.06)
    # West street facade (-Z) 3 bays:
    for i in range(3):
        cx = 0.5 * (butt_xs[i] + butt_xs[i + 1])
        add_pointed_arch_bay(bm_win, bm_iron, bm_stone, "z", z_west, cx, 1.55, 4.35, 5.45, 1.38, -1)
        box(bm_win, cx - 1.35, cx + 1.35, 6.68, 8.55, z_west - 0.08, z_west + 0.02)
        box(bm_iron, cx - 0.06, cx + 0.06, 6.65, 8.58, z_west - 0.12, z_west - 0.02)
        box(bm_stone, cx - 1.45, cx + 1.45, 6.55, 6.70, z_west - 0.18, z_west + 0.02)

    # 7. East BNSF office wing windows & doorways (4 bays along z_mid..z_east)
    east_bays = [z_mid + 2.75, z_mid + 8.05, z_mid + 13.35, z_mid + 18.45]
    xf_e = x_front + 0.25
    for idx, bz in enumerate(east_bays):
        # Upper 2nd-story paired windows (both south trackside and north)
        for fx, sgn in ((xf_e, -1), (x_back, 1)):
            for dz in (-0.82, 0.82):
                box(bm_win, fx + min(-0.04, sgn * 0.08), fx + max(0.04, sgn * 0.08), 6.58, 8.28, bz + dz - 0.55, bz + dz + 0.55)
                box(bm_iron, fx + min(-0.02, sgn * 0.11), fx + max(0.02, sgn * 0.11), 7.38, 7.46, bz + dz - 0.58, bz + dz + 0.58)
                box(bm_stone, fx + min(0, sgn * 0.16), fx + max(0, sgn * 0.16), 6.44, 6.58, bz + dz - 0.65, bz + dz + 0.65)
            # Mezzanine / lower-story office windows (y = 3.85..5.45)
            box(bm_win, fx + min(-0.04, sgn * 0.08), fx + max(0.04, sgn * 0.08), 3.85, 5.45, bz - 0.85, bz + 0.85)
            box(bm_stone, fx + min(0, sgn * 0.16), fx + max(0, sgn * 0.16), 3.72, 3.86, bz - 0.95, bz + 0.95)
        # Ground-floor office doors / windows on trackside (-X)
        if idx in (1, 2):
            box(bm_iron, xf_e - 0.14, xf_e + 0.04, 1.00, 3.35, bz - 0.72, bz + 0.72)
            box(bm_win, xf_e - 0.10, xf_e + 0.02, 1.85, 3.15, bz - 0.52, bz + 0.52)
            box(bm_stone, xf_e - 0.16, xf_e + 0.04, 3.35, 3.55, bz - 0.85, bz + 0.85)
    # East gable windows + exterior red-iron fire-escape balcony & ladder (visible in se.jpg!)
    for cx in (x_front + 3.8, x_front + 8.0, x_front + 12.2):
        box(bm_win, cx - 1.05, cx + 1.05, 6.58, 8.28, z_east - 0.02, z_east + 0.08)
        box(bm_win, cx - 0.95, cx + 0.95, 3.85, 5.45, z_east - 0.02, z_east + 0.08)
    # Fire escape balcony & vertical caged ladder on east wall
    bx_fe = x_front + 8.0
    box(bm_iron, bx_fe - 1.35, bx_fe + 1.35, 6.20, 6.32, z_east, z_east + 1.45)
    box(bm_iron, bx_fe - 1.35, bx_fe + 1.35, 7.20, 7.28, z_east + 1.38, z_east + 1.45)
    for lx in (bx_fe - 1.30, bx_fe + 1.30):
        box(bm_iron, lx - 0.04, lx + 0.04, 6.25, 7.28, z_east + 1.38, z_east + 1.45)
    # Ladder down to grade
    for lx in (bx_fe + 0.55, bx_fe + 1.10):
        box(bm_iron, lx - 0.04, lx + 0.04, 1.00, 7.20, z_east + 1.25, z_east + 1.35)
    for ry in range(13, 72, 4):
        box(bm_iron, bx_fe + 0.55, bx_fe + 1.10, ry * 0.10, ry * 0.10 + 0.04, z_east + 1.26, z_east + 1.34)

    # 8. Tie-rod suspended steel entrance canopies (trackside middle bay & west street middle bay)
    # Trackside (-X) entrance canopy at cz = -10.0 m
    cz_ent = 0.5 * (butt_zs[1] + butt_zs[2])
    box(bm_iron, x_front - 2.35, x_front + 0.05, 3.65, 3.92, cz_ent - 2.15, cz_ent + 2.15)
    for dz in (-1.85, 1.85):
        add_beam_between(bm_iron, (x_front, 5.35, cz_ent + dz), (x_front - 2.15, 3.88, cz_ent + dz), 0.045, 0.045)
    box(bm_lamp, x_front - 1.55, x_front - 0.85, 3.55, 3.65, cz_ent - 0.45, cz_ent + 0.45)
    add_board(bm_sign, uv_sign, bm_iron, x_front - 2.38, 3.80, cz_ent, width=2.40, height=0.46, facing="x")

    # West street (-Z) entrance canopy at cx = 21.1 m
    cx_ent = 0.5 * (butt_xs[1] + butt_xs[2])
    box(bm_iron, cx_ent - 2.20, cx_ent + 2.20, 3.65, 3.92, z_west - 2.35, z_west + 0.05)
    for dx in (-1.85, 1.85):
        add_beam_between(bm_iron, (cx_ent + dx, 5.35, z_west), (cx_ent + dx, 3.88, z_west - 2.15), 0.045, 0.045)
    add_board(bm_sign, uv_sign, bm_iron, cx_ent, 3.80, z_west - 2.38, width=2.40, height=0.46, facing="z")

    # 9. SW corner ADA concrete ramp with galvanized steel pipe railings (photo-verified bldg2022.jpg!)
    box(bm_conc, x_front - 2.20, x_front, -0.40, 1.32, z_west - 2.00, cz_ent + 2.00)
    # Ramp railings along outer edge x = x_front - 2.10
    for rz in range(-18, -7, 2):
        box(bm_iron, x_front - 2.14, x_front - 2.06, 1.30, 2.25, float(rz), float(rz) + 0.06)
    box(bm_iron, x_front - 2.14, x_front - 2.06, 2.20, 2.26, z_west - 1.95, cz_ent + 1.95)
    box(bm_iron, x_front - 2.14, x_front - 2.06, 1.75, 1.81, z_west - 1.95, cz_ent + 1.95)

    # 10. Station clock mounted cleanly on trackside Tudor bay wall above entrance canopy
    add_uv_quad(bm_clock, uv_clock,
                (x_front - 0.14, 6.20, cz_ent - 0.48),
                (x_front - 0.14, 5.24, cz_ent - 0.48),
                (x_front - 0.14, 5.24, cz_ent + 0.48),
                (x_front - 0.14, 6.20, cz_ent + 0.48))
    box(bm_iron, x_front - 0.12, x_front + 0.02, 5.20, 6.24, cz_ent - 0.52, cz_ent + 0.52)

    # 11. Iconic BNSF lattice microwave radio tower rising behind the depot roof (june2022.jpg!)
    tx_c, tz_c = x_back + 1.8, z_mid - 2.0
    t_h0, t_h1 = -1.0, 26.5
    legs_bot = [(tx_c - 1.35, tz_c - 1.35), (tx_c + 1.35, tz_c - 1.35), (tx_c + 1.35, tz_c + 1.35), (tx_c - 1.35, tz_c + 1.35)]
    legs_top = [(tx_c - 0.45, tz_c - 0.45), (tx_c + 0.45, tz_c - 0.45), (tx_c + 0.45, tz_c + 0.45), (tx_c - 0.45, tz_c + 0.45)]
    for (bx0, bz0), (bx1, bz1) in zip(legs_bot, legs_top):
        add_beam_between(bm_steel, (bx0, t_h0, bz0), (bx1, t_h1, bz1), 0.08, 0.08)
    # Cross-bracing tiers
    tiers = 8
    for ti in range(tiers):
        f0 = ti / tiers
        f1 = (ti + 1) / tiers
        ya = t_h0 + (t_h1 - t_h0) * f0
        yb = t_h0 + (t_h1 - t_h0) * f1
        p0s = [(legs_bot[k][0] * (1 - f0) + legs_top[k][0] * f0, ya, legs_bot[k][1] * (1 - f0) + legs_top[k][1] * f0) for k in range(4)]
        p1s = [(legs_bot[k][0] * (1 - f1) + legs_top[k][0] * f1, yb, legs_bot[k][1] * (1 - f1) + legs_top[k][1] * f1) for k in range(4)]
        for k in range(4):
            kn = (k + 1) % 4
            add_beam_between(bm_steel, p1s[k], p1s[kn], 0.05, 0.05)
            add_beam_between(bm_steel, p0s[k], p1s[kn], 0.04, 0.04)
    # 3 microwave drum dishes near tower top
    for dy, dr, dz_off in ((21.5, 0.95, -0.7), (23.6, 0.85, 0.7), (25.2, 0.75, -0.6)):
        box(bm_steel, tx_c - dr, tx_c + dr, dy - dr * 0.85, dy + dr * 0.85, tz_c + dz_off - 0.32, tz_c + dz_off + 0.32)
    # Red aviation beacon top
    box(bm_lamp, tx_c - 0.14, tx_c + 0.14, t_h1, t_h1 + 0.42, tz_c - 0.14, tz_c + 0.14)


def build_platforms_and_furniture(bm_plat, bm_conc, bm_tact, bm_roof, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign):
    """Build BOTH McCook's open concrete Amtrak boarding platforms (game Platform 0 on -X + real north apron on +X)."""
    # 1. Game Platform 0 on RIGHT (-X) side [-7.08..-1.68] (strictly clear of Track 1 [0] & Track 2 [-8.76]!)
    add_platform_deck(bm_plat, bm_conc, bm_tact, -7.08, -1.68, -115.0, 115.0, ("pos", "neg"), ramp_z0=False)

    # 2. Real North depot-side Amtrak concrete platform apron (+X) [+1.68..+13.2], z in [-46..+94]
    # Ends cleanly before north spur way/542909438 at z = -53.7 m and spur way/542909436 at z = +111.9 m!
    add_platform_deck(bm_plat, bm_conc, bm_tact, 1.68, 7.20, -46.0, 94.0, ("neg",), ramp_z0=False)
    # Paved concrete courtyard apron between north platform & 1926 depot front wall (+7.20..+13.45)
    box(bm_conc, 7.18, 13.45, -0.50, 0.94, -36.0, 34.0)

    # 3. Real beige/slate metal platform utility shed on North platform (visible right beside depot in june2022.jpg!)
    box(bm_roof, 6.10, 8.95, 0.96, 3.25, 22.0, 26.8)
    box(bm_iron, 6.02, 9.03, 3.22, 3.38, 21.9, 26.9)
    box(bm_iron, 6.05, 6.12, 1.85, 2.55, 23.8, 25.0)  # louver vent

    # 4. Black heritage acorn lampposts lining BOTH Platform 0 (-X) and North depot platform (+X)
    for lz in (-92.0, -68.0, -44.0, -22.0, 0.0, 22.0, 44.0, 68.0, 92.0):
        add_heritage_lamppost(bm_conc, bm_iron, bm_lamp, -4.40, lz, base_y=0.96)
    for lz in (-36.0, -18.0, 0.0, 18.0, 36.0, 56.0, 76.0):
        add_heritage_lamppost(bm_conc, bm_iron, bm_lamp, 5.20, lz, base_y=0.96)

    # 5. Twin-post brushed-aluminum Amtrak "McCook, NE" signs (on Platform 0 & North depot platform!)
    for sz in (-40.0, 6.0, 52.0):
        add_amtrak_twin_post_sign(bm_conc, bm_steel, bm_sign, uv_sign, -4.40, sz, base_y=0.96)
    for sz in (-26.0, 12.0, 48.0):
        add_amtrak_twin_post_sign(bm_conc, bm_steel, bm_sign, uv_sign, 5.20, sz, base_y=0.96)

    # 6. Slatted Amtrak platform benches seated strictly flush at y = 0.96 m!
    for bz in (-28.0, -12.0, 14.0, 32.0):
        add_slatted_bench(bm_iron, -4.60, bz, yaw_deg=0.0)
    for bz in (-14.0, 6.0):
        add_slatted_bench(bm_iron, 5.80, bz, yaw_deg=180.0)


def main():
    out_path = Path(sys.argv[sys.argv.index("--") + 1])
    reset_scene()
    root = make_group("McCook_Hero")
    mats = get_station_materials()
    mat_brick = make_pbr_material("mccook_brick", "#7a3b2e", roughness=0.86)
    mat_conc = make_pbr_material("mccook_concrete", "#c4beb2", roughness=0.88)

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
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.new("UVMap")
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.new("UVMap")

    build_platforms_and_furniture(bm_plat, bm_conc, bm_tact, bm_roof, bm_iron, bm_steel, bm_lamp, bm_sign, uv_sign)
    build_mccook_depot(bm_brick, bm_stone, bm_conc, bm_roof, bm_iron, bm_steel, bm_win, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock)

    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("mccook_concrete", bm_conc, mat_conc, root, uv_scale=0.5)
    finish_bm_mesh("mccook_headhouse_brick", bm_brick, mat_brick, root, uv_scale=0.5)
    finish_bm_mesh("mccook_headhouse_stone", bm_stone, mats["sandstone_warm"], root, uv_scale=0.5)
    finish_bm_mesh("mccook_roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=0.5)
    finish_bm_mesh("mccook_platform_furniture", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("mccook_steel_posts", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("mccook_windows", bm_win, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("mccook_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("mccook_clock", bm_clock, mats["clock_face"], root, uv_mode="keep")
    finish_bm_mesh("mccook_sign_boards", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-115.0, alongMax=115.0, role="player"),
    ]
    exclude = [
        dict(name="mccook_headhouse", alongMin=-20.0, alongMax=22.0, leftMin=11.5, leftMax=32.5),
        dict(name="platform0", alongMin=-116.0, alongMax=116.0, leftMin=-7.2, leftMax=-1.65),
        dict(name="platform_north_apron", alongMin=-48.0, alongMax=96.0, leftMin=1.65, leftMax=13.5),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude,
            heroBoundsLocal=dict(alongMinM=-116, alongMaxM=116, leftMinM=-7.2, leftMaxM=31.5),
        ),
    )
    import bpy
    for i, tz in enumerate((-22.0, -4.0, 14.0, 32.0)):
        obj = bpy.data.objects.get(f"socket_traveler_{i}")
        if obj is not None:
            obj.location = (-3.90, -tz, 0.96)
    export_glb(str(out_path), merge_by_material=False)


if __name__ == "__main__":
    main()
