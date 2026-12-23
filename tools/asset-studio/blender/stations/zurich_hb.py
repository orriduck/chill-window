"""
Zürich HB (`zurich-hb`) sculpted hero station. Runs headless in Blender 5.3 via `build-station-hero.mjs`.

Track-local frame: +X = left (north, Museumstrasse), +Y = up, +Z = forward (east, Bahnhofquai).
Measured (OSM, SWISSIMAGE orthophoto): platform edges and tracks left of Track 1, west portal, nave count, wings.
Estimated from photos: every height, the rib profile, the rib pitch, parapets, signs and small furniture.
The game buffers stand 40 m east of the real ones, so the hall is longer and the concourse shorter than in reality.
"""

import json
import math
import os
import sys
import bmesh

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_arch_opening_strip,
    add_buffer_stop,
    add_mansard_roof,
    add_mondaine_clock,
    add_quad_box,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)

TERMINUS_END_Z = 30.5
HALL_Z0 = -291.0
HALL_Z1 = 34.3
RIB_PITCH = 16.45
COLUMN_XS = (-50.4, -34.7, -21.44, -8.58, 5.0, 18.5, 35.6, 52.5)
ACTIVE_TRACK_XS = (0.0, -4.20, -12.96, -17.16, -25.72, -29.92)


def build_headhouse(bm_sand, bm_stone, bm_slate, bm_glass, bm_glow, bm_iron):
    """
    1871 Jakob Friedrich Wanner Neo-Renaissance Hauptbau:
      - Central Wannerhalle (z in [34.5, 148.0], x in [-20.0, 24.0], eave 20 m, mansard 24.8 m)
      - North Wing / Nordtrakt (z in [34.5, 148.0], x in [24.0, 63.0], eave 16.5 m, mansard 19.6 m)
      - South Wing / Südtrakt (z in [34.5, 148.0] x [-62,-20] + west return z in [16.0, 34.5] x [-62,-34.2])
      - 4 Corner Pavilions rising to 22.8 m with steep pyramidal slate caps
      - Iconic Bahnhofplatz Triumphal Arch Portal (east facade at z = 148..155.2 m, x = +2 m)
      - West Querbahnsteig Concourse Arcade Wall (z = 34.5 m) facing the train platforms
      - Bahnhofplatz Granite Forecourt Apron (z in [154.0, 166.5])
    """
    plinth_y0 = -1.80
    plinth_y1 = 5.40

    # --- 1. Central Wannerhalle Massing ---
    cx0, cx1, cz0, cz1 = -20.0, 24.0, 34.5, 148.0
    add_quad_box(bm_stone, cx0 - 0.35, cx1 + 0.35, plinth_y0, plinth_y1, cz0 - 0.35, cz1 + 0.35)
    add_quad_box(bm_sand, cx0, cx1, plinth_y1, 20.0, cz0, cz1)
    # Moulded horizontal sandstone belt courses & cornice parapet
    for by, bh, bo in ((5.4, 0.55, 0.50), (12.6, 0.50, 0.45), (19.3, 0.85, 0.72)):
        add_quad_box(bm_sand, cx0 - bo, cx1 + bo, by, by + bh, cz0 - bo, cz1 + bo)
    add_quad_box(bm_sand, cx0 - 0.25, cx1 + 0.25, 20.0, 21.4, cz0 - 0.25, cz1 + 0.25)
    add_mansard_roof(bm_slate, cx0 - 0.1, cx1 + 0.1, cz0 - 0.1, cz1 + 0.1, 20.0, 24.8, inset_x=4.5, inset_z=4.5)
    # Central Wannerhalle roof clerestory skylight lantern
    add_quad_box(bm_iron, -7.5, 11.5, 24.5, 25.1, 48.0, 134.0)
    add_quad_box(bm_glass, -6.8, 10.8, 25.0, 26.2, 49.0, 133.0)
    add_quad_box(bm_slate, -7.2, 11.2, 26.1, 26.6, 48.5, 133.5)

    # --- 2. North Wing (Nordtrakt, facing Landesmuseum / Museumstrasse) ---
    nx0, nx1, nz0, nz1 = 24.0, 63.0, 34.5, 148.0
    add_quad_box(bm_stone, nx0, nx1 + 0.35, plinth_y0, plinth_y1, nz0 - 0.35, nz1 + 0.35)
    add_quad_box(bm_sand, nx0, nx1, plinth_y1, 16.5, nz0, nz1)
    for by, bh, bo in ((5.4, 0.48, 0.45), (11.2, 0.42, 0.40), (15.9, 0.72, 0.65)):
        add_quad_box(bm_sand, nx0, nx1 + bo, by, by + bh, nz0 - bo, nz1 + bo)
    add_mansard_roof(bm_slate, nx0, nx1 + 0.1, nz0 - 0.1, nz1 + 0.1, 16.5, 19.6, inset_x=3.2, inset_z=3.2)

    # --- 3. South Wing (Südtrakt, facing Bahnhofquai / Bahnhofstrasse) ---
    # Main east block behind Querbahnsteig
    sx0, sx1, sz0, sz1 = -62.0, -20.0, 34.5, 148.0
    add_quad_box(bm_stone, sx0 - 0.35, sx1, plinth_y0, plinth_y1, sz0 - 0.35, sz1 + 0.35)
    add_quad_box(bm_sand, sx0, sx1, plinth_y1, 16.5, sz0, sz1)
    for by, bh, bo in ((5.4, 0.48, 0.45), (11.2, 0.42, 0.40), (15.9, 0.72, 0.65)):
        add_quad_box(bm_sand, sx0 - bo, sx1, by, by + bh, sz0 - bo, sz1 + bo)
    add_mansard_roof(bm_slate, sx0 - 0.1, sx1, sz0 - 0.1, sz1 + 0.1, 16.5, 19.6, inset_x=3.2, inset_z=3.2)

    # West return of South Wing (strictly south of Track 6 clearance x <= -34.2!)
    add_quad_box(bm_stone, -62.35, -34.2, plinth_y0, plinth_y1, 15.65, 34.6)
    add_quad_box(bm_sand, -62.0, -34.2, plinth_y1, 16.5, 16.0, 34.6)
    add_mansard_roof(bm_slate, -62.1, -34.2, 15.9, 34.6, 16.5, 19.6, inset_x=2.6, inset_z=2.6)

    # --- 4. Four Corner Pavilions (signature Wanner skyline silhouette) ---
    pavilions = [
        (50.0, 64.2, 136.0, 149.2),   # NE (Bahnhofplatz / Landesmuseum)
        (50.0, 64.2, 34.5, 47.7),     # NW (Landesmuseum / Sihlquai)
        (-63.2, -49.0, 136.0, 149.2), # SE (Bahnhofplatz / Bahnhofstrasse)
        (-63.2, -49.0, 15.2, 28.4),   # SW (Südtrakt / Sihlpost)
    ]
    for px0, px1, pz0, pz1 in pavilions:
        add_quad_box(bm_stone, px0 - 0.25, px1 + 0.25, plinth_y0, plinth_y1, pz0 - 0.25, pz1 + 0.25)
        add_quad_box(bm_sand, px0, px1, plinth_y1, 18.8, pz0, pz1)
        add_quad_box(bm_sand, px0 - 0.55, px1 + 0.55, 18.2, 19.0, pz0 - 0.55, pz1 + 0.55)
        add_mansard_roof(bm_slate, px0 - 0.15, px1 + 0.15, pz0 - 0.15, pz1 + 0.15, 18.8, 23.0, inset_x=3.8, inset_z=3.8)
        # Crown finial ridge
        add_quad_box(bm_iron, 0.5 * (px0 + px1) - 1.8, 0.5 * (px0 + px1) + 1.8, 22.9, 23.5, 0.5 * (pz0 + pz1) - 1.8, 0.5 * (pz0 + pz1) + 1.8)

    # --- 5. Iconic Bahnhofplatz Triumphal Arch Portal (East Facade, +Z = 148..155.4 m) ---
    axc = 2.0
    az0, az1 = 147.8, 155.0
    # Twin monumental rusticated piers
    for sx0, sx1 in ((axc - 13.5, axc - 5.5), (axc + 5.5, axc + 13.5)):
        add_quad_box(bm_stone, sx0 - 0.35, sx1 + 0.35, plinth_y0, 6.2, az0, az1 + 0.35)
        add_quad_box(bm_sand, sx0, sx1, 6.2, 19.8, az0, az1)
        # Paired classical pilasters on front (+Z) face
        for pil_x in (sx0 + 1.1, sx1 - 1.1):
            add_quad_box(bm_sand, pil_x - 0.75, pil_x + 0.75, 5.8, 19.4, az1 - 0.1, az1 + 0.85)
            add_quad_box(bm_stone, pil_x - 0.95, pil_x + 0.95, 5.4, 6.2, az1 - 0.1, az1 + 1.05)
            add_quad_box(bm_sand, pil_x - 0.95, pil_x + 0.95, 18.8, 19.6, az1 - 0.1, az1 + 1.05)
    # Proud attic entablature & stepped pediment crowning the triumphal arch
    add_quad_box(bm_sand, axc - 14.4, axc + 14.4, 19.4, 20.5, az0 - 0.2, az1 + 1.15)
    add_quad_box(bm_sand, axc - 13.8, axc + 13.8, 20.5, 24.4, az0, az1 + 0.55)
    add_quad_box(bm_sand, axc - 14.2, axc + 14.2, 24.2, 25.0, az0 - 0.1, az1 + 0.90)
    add_quad_box(bm_sand, axc - 7.8, axc + 7.8, 25.0, 26.4, az0 + 0.6, az1 + 0.65)
    # Semicircular stone spandrel arch spanning the 11 m opening (spring y = 11.5, crown y = 17.0)
    o_half = 5.5
    spring_y = 11.5
    segs = 14
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        x_a, x_b = axc + o_half * t0, axc + o_half * t1
        tm = max(abs(t0), abs(t1))
        y_arch = spring_y + o_half * math.sqrt(max(0.0, 1.0 - tm * tm))
        if y_arch < 19.4:
            add_quad_box(bm_sand, x_a, x_b, y_arch, 19.5, az0, az1 + 0.25)
    # Recessed warm-illuminated arch glazing mounted strictly IN FRONT of backing wall (+0.4 m ahead of az0!)
    add_quad_box(bm_glow, axc - 5.35, axc + 5.35, 0.2, 16.8, az1 - 2.6, az1 - 2.2)
    # Iron mullions across triumphal arch glazing
    for mx in (axc - 3.6, axc - 1.8, axc, axc + 1.8, axc + 3.6):
        add_quad_box(bm_iron, mx - 0.12, mx + 0.12, 0.2, 16.6, az1 - 2.22, az1 - 1.98)
    for my in (4.8, 9.2, 11.5, 14.2):
        add_quad_box(bm_iron, axc - 5.4, axc + 5.4, my - 0.14, my + 0.14, az1 - 2.22, az1 - 1.98)

    # --- 6. Neo-Renaissance Arched Fenestration & Arcades on ALL 4 Elevations ---
    # East Bahnhofplatz facade (+Z = 148.0, flanking Triumphal Arch)
    east_xs = [-54, -46, -38, -30, -22, 22, 30, 38, 46, 54]
    for wx in east_xs:
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.8, wx + 1.8, 0.4, 3.6, 1.7, 0.3, +1, segs=4)
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.5, wx + 1.5, 6.8, 9.4, 1.4, 0.3, +1, segs=4)
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.3, wx + 1.3, 12.2, 14.0, 1.2, 0.25, +1, segs=4)

    # North (Museumstrasse, +X = 63.0) & South (Bahnhofquai, -X = -62.0) long elevations
    for side_x, out_sign in ((63.0, +1), (-62.0, -1)):
        z_cur = 34.0
        while z_cur <= 130.0:
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.8, z_cur + 1.8, 0.4, 3.6, 1.7, 0.3, out_sign, segs=4)
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.45, z_cur + 1.45, 6.8, 9.4, 1.35, 0.3, out_sign, segs=4)
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.25, z_cur + 1.25, 12.2, 14.0, 1.15, 0.25, out_sign, segs=4)
            # Projecting pier between bays
            p_xa, p_xb = sorted((side_x, side_x + out_sign * 0.42))
            add_quad_box(bm_sand, p_xa, p_xb, 5.4, 16.0, z_cur + 5.2, z_cur + 6.2)
            z_cur += 12.0

    # West Querbahnsteig Concourse Arcade Wall (-Z = 34.5, facing the platforms & parked train!)
    west_xs = [-28, -18, -10, -2, 6, 14, 22]
    for wx in west_xs:
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 34.5, wx - 2.6, wx + 2.6, PLATFORM_TOP_Y + 0.1, 6.2, 2.4, 0.35, -1, segs=6)
        if -18 <= wx <= 22:
            add_arch_opening_strip(bm_sand, bm_glow, 'z', 34.5, wx - 2.0, wx + 2.0, 12.2, 15.8, 1.9, 0.35, -1, segs=6)

    # --- 7. Bahnhofplatz Granite Forecourt Apron (+Z = 154..166.5 m) ---
    add_quad_box(bm_stone, -64.0, 65.0, -1.20, -0.28, 154.0, 166.5)
    add_quad_box(bm_stone, -16.0, 20.0, -0.28, 0.12, 154.0, 158.2)


# sRGB vertex colours
STEEL = (0.42, 0.425, 0.42, 1.0)
ROOF_BOARDS = (0.21, 0.20, 0.19, 1.0)
IRON = (0.17, 0.18, 0.20, 1.0)
FURNITURE = (0.40, 0.41, 0.42, 1.0)
CONCRETE = (0.86, 0.87, 0.88, 1.0)
CONCRETE_WALL = (0.70, 0.70, 0.70, 1.0)
DARK_VOID = (0.16, 0.16, 0.17, 1.0)

# Half-nave rib, column centre to crown: (top edge x, y, bottom edge x, y) for a half span of 8.7 m.
RIB = (
    (0.0, 0.96, 0.27, 0.96),
    (0.0, 4.20, 0.36, 4.20),
    (0.0, 6.00, 0.64, 5.70),
    (0.0, 7.50, 1.20, 6.95),
    (1.4, 8.45, 2.15, 8.05),
    (3.0, 9.65, 3.55, 9.02),
    (4.6, 10.85, 5.05, 10.08),
    (6.7, 12.05, 6.85, 11.28),
    (8.7, 12.55, 8.70, 11.85),
)


def quad(bm, a, b, c, d):
    bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)])


def quad_facing(bm, pts, toward):
    """Quad wound so its normal points along `toward`."""
    a, b, c = pts[0], pts[1], pts[2]
    u = [b[i] - a[i] for i in range(3)]
    v = [c[i] - a[i] for i in range(3)]
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    quad(bm, *(pts if sum(n[i] * toward[i] for i in range(3)) >= 0 else pts[::-1]))


def two_sided(bm, a, b, c, d):
    quad(bm, a, b, c, d)
    quad(bm, d, c, b, a)


def add_half_rib(bm, x0, xc, z, full):
    """Riveted plate arm from the column at x0 to the crown at xc, with a flange along its lower edge."""
    k = (xc - x0) / 8.7
    side = 1 if k > 0 else -1
    rows = RIB if full else (RIB[0], RIB[2], RIB[3], RIB[5], RIB[7], RIB[8])
    web, flange = 0.11, 0.30
    for (ta, ya, ba, wa), (tb, yb, bb, wb) in zip(rows, rows[1:]):
        t0, t1, b0, b1 = x0 + ta * k, x0 + tb * k, x0 + ba * k, x0 + bb * k
        for dz in (-web, web):
            quad_facing(bm, [(t0, ya, z + dz), (t1, yb, z + dz), (b1, wb, z + dz), (b0, wa, z + dz)], (0, 0, dz))
        quad_facing(bm, [(b0, wa, z - flange), (b1, wb, z - flange), (b1, wb, z + flange), (b0, wa, z + flange)], (side, -1.2, 0))
        if full:
            for dz in (-flange, flange):
                quad_facing(bm, [(b0, wa, z + dz), (b1, wb, z + dz), (b1, wb + 0.09, z + dz), (b0, wa + 0.09, z + dz)], (0, 0, dz))


def add_nave_cladding(bm_steel, bm_glazing, bm_boards, bm_roof, xa, xb, z0, z1):
    """Glazed lower slopes, dark roof boards and the raised ridge skylight of one nave."""
    xc = 0.5 * (xa + xb)
    for x0 in (xa, xb):
        k = (xc - x0) / 8.7

        def strip(bm, o0, y0, o1, y1):
            two_sided(bm, (x0 + o0 * k, y0, z0), (x0 + o1 * k, y1, z0), (x0 + o1 * k, y1, z1), (x0 + o0 * k, y0, z1))

        strip(bm_glazing, 0.55, 7.98, 4.7, 11.08)
        for bm, lift, up in ((bm_boards, 0.0, -1), (bm_roof, 0.10, 1)):
            for oa, ya, ob, yb in ((0.5, 7.96, 4.7, 11.08), (4.7, 11.08, 7.1, 12.42)):
                if up > 0 or oa > 1:
                    ends = ((oa, ya, z0), (ob, yb, z0), (ob, yb, z1), (oa, ya, z1))
                    quad_facing(bm, [(x0 + o * k, y + lift, z) for o, y, z in ends], (0, up, 0))
        strip(bm_steel, 7.1, 12.42, 7.1, 12.95)
        strip(bm_glazing, 7.1, 12.95, 8.7, 13.55)
        for o, y in ((0.75, 7.95), (4.7, 10.95), (7.1, 12.30)):
            x = x0 + o * k
            add_quad_box(bm_steel, x - 0.13, x + 0.13, y - 0.24, y + 0.04, z0, z1)


def add_gable_screen(bm_steel, bm_glazing, xa, xb, z, sill=7.6):
    """Glazed end wall between the eaves tie and the roof line of one nave."""
    xc = 0.5 * (xa + xb)
    line = ((0.55, 7.98), (2.6, 9.51), (4.7, 11.08), (7.1, 12.42), (8.7, 13.4))
    for x0 in (xa, xb):
        k = (xc - x0) / 8.7
        for (oa, ya), (ob, yb) in zip(line, line[1:]):
            two_sided(bm_glazing, (x0 + oa * k, sill, z), (x0 + ob * k, sill, z), (x0 + ob * k, yb, z), (x0 + oa * k, ya, z))
            x = x0 + ob * k
            add_quad_box(bm_steel, x - 0.07, x + 0.07, sill, yb, z - 0.09, z + 0.09)
    add_quad_box(bm_steel, xa, xb, sill - 0.28, sill, z - 0.12, z + 0.12)


def build_platform_hall(bm_steel, bm_glazing, bm_boards, bm_roof, bm_glow):
    """Six-nave Perronhalle of 1933. A seventh, narrower nave covers the game's own track pair."""
    ribs = [HALL_Z0 + 0.4 + RIB_PITCH * i for i in range(int((HALL_Z1 - HALL_Z0) / RIB_PITCH) + 1)]
    for i, (xa, xb) in enumerate(zip(COLUMN_XS, COLUMN_XS[1:])):
        z1 = 15.6 if i == 0 else HALL_Z1
        xc = 0.5 * (xa + xb)
        add_nave_cladding(bm_steel, bm_glazing, bm_boards, bm_roof, xa, xb, HALL_Z0, z1)
        add_gable_screen(bm_steel, bm_glazing, xa, xb, HALL_Z0)
        for z in ribs:
            if z < z1:
                add_half_rib(bm_steel, xa, xc, z, 2 <= i <= 5)
                add_half_rib(bm_steel, xb, xc, z, 2 <= i <= 5)
        for z in range(-280, 24, 11):
            add_quad_box(bm_steel, xc - 3.05, xc - 2.95, 9.4, 11.6, z - 0.05, z + 0.05)
            add_quad_box(bm_glow, xc - 3.2, xc - 2.8, 9.1, 9.4, z - 0.2, z + 0.2)
    for x in COLUMN_XS:
        z1 = 15.6 if x == COLUMN_XS[0] else HALL_Z1
        add_quad_box(bm_steel, x - 0.55, x + 0.55, 7.45, 7.75, HALL_Z0, z1)


# (x0, x1, z0, z1, edges, detailed): left platforms sit at their surveyed edges.
PLATFORMS = (
    (1.68, 5.95, -277.0, HALL_Z1, ('neg', 'pos'), True),
    (13.8, 23.1, -300.0, HALL_Z1, ('neg', 'pos'), True),
    (30.8, 40.4, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (48.1, 57.0, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (-11.28, -5.88, -258.0, HALL_Z1, ('neg', 'pos'), True),
    (-24.04, -18.84, -238.0, HALL_Z1, ('neg', 'pos'), True),
    (-37.8, -31.7, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (-55.1, -45.7, -300.0, 15.6, ('neg', 'pos'), False),
)


def build_platforms(bm_asphalt, bm_concrete, bm_wall, bm_tactile, bm_iron):
    top = PLATFORM_TOP_Y
    for x0, x1, z0, z1, edges, detailed in PLATFORMS:
        add_quad_box(bm_wall, x0 + 0.10, x1 - 0.10, -0.65, top - 0.16, z0, z1)
        add_quad_box(bm_asphalt, x0 + 0.34, x1 - 0.34, top - 0.05, top, z0, z1)
        for edge in edges:
            s = 1 if edge == 'neg' else -1
            x = x0 if edge == 'neg' else x1
            xa, xb = sorted((x, x + s * 0.34))
            add_quad_box(bm_concrete, xa, xb, top - 0.18, top + 0.003, z0, z1)
            lines = [0.62 + 0.085 * i for i in range(4)] if detailed else [0.66]
            for o in lines:
                xa, xb = sorted((x + s * o, x + s * (o + (0.04 if detailed else 0.24))))
                quad_facing(bm_tactile, [(xa, top + 0.008, z0 + 1), (xb, top + 0.008, z0 + 1), (xb, top + 0.008, z1 - 7), (xa, top + 0.008, z1 - 7)], (0, 1, 0))
        quad_facing(bm_asphalt, [(x0, top, z0), (x1, top, z0), (x1, 0.05, z0 - 5.4), (x0, 0.05, z0 - 5.4)], (0, 1, 0))
        add_quad_box(bm_wall, x0, x1, -0.65, 0.06, z0 - 5.4, z0)
    # Cross-platform behind the buffers, with its own guide line
    add_quad_box(bm_wall, -45.0, 60.0, -0.65, top - 0.06, 32.2, HALL_Z1)
    add_quad_box(bm_asphalt, -45.0, 60.0, top - 0.06, top + 0.001, 32.2, HALL_Z1)
    for i in range(4):
        z = 34.2 + 0.085 * i
        quad_facing(bm_tactile, [(-44, top + 0.008, z), (59, top + 0.008, z), (59, top + 0.008, z + 0.04), (-44, top + 0.008, z + 0.04)], (0, 1, 0))
    # Track bed under the whole hall: the kit ground shows lawn and the culverted Sihl here
    add_quad_box(bm_asphalt, -62.0, 66.0, -0.62, -0.40, HALL_Z0 - 9.0, 34.0)
    add_quad_box(bm_wall, 5.9, 13.9, -0.62, -0.19, HALL_Z0 - 9.0, 34.0)
    for tx in ACTIVE_TRACK_XS + (7.5, 11.75, 24.45, 29.45, 41.9, 46.6):
        add_buffer_stop(bm_iron, bm_tactile, tx, TERMINUS_END_Z)


def add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, x, z, half=1.75):
    """Concrete stair walls of the ShopVille and Sihlquai passages: a portal frame that slopes down to a parapet."""
    y0 = PLATFORM_TOP_Y
    side = ((0.0, 0.0), (0.35, 3.05), (1.55, 3.05), (2.7, 1.75), (9.2, 1.30), (9.7, 0.0))
    t = 0.26
    for s in (-1, 1):
        xo, xi = x + s * half, x + s * (half - t)
        for xs, face in ((xo, s), (xi, -s)):
            pts = [(xs, y0 + y, z + dz) for dz, y in side]
            for i in range(1, len(pts) - 1):
                a, b, c = pts[0], pts[i], pts[i + 1]
                n = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
                bm_concrete.faces.new([bm_concrete.verts.new(p) for p in ((a, b, c) if n * face > 0 else (a, c, b))])
        for (za, ya), (zb, yb) in zip(side, side[1:]):
            quad_facing(bm_concrete, [(xo, y0 + ya, z + za), (xo, y0 + yb, z + zb), (xi, y0 + yb, z + zb), (xi, y0 + ya, z + za)], (0, 1, (yb - ya) * -1e-3 - (0.5 if za == 0.0 else 0.0)))
    add_quad_box(bm_concrete, x - half, x + half, y0 + 2.55, y0 + 3.05, z + 0.32, z + 1.55)
    add_quad_box(bm_concrete, x - half, x + half, y0, y0 + 1.30, z + 9.2, z + 9.5)
    quad_facing(bm_void, [(x - half + t, y0 + 0.01, z + 0.3), (x + half - t, y0 + 0.01, z + 0.3), (x + half - t, y0 + 0.01, z + 9.2), (x - half + t, y0 + 0.01, z + 9.2)], (0, 1, 0))
    add_sign_cell(bm_sign, uv_sign, x, y0 + 2.8, z + 0.29, 2.9, 0.40, 'z', -1, 14, span=2)


def add_sign_cell(bm_sign, uv_sign, x, y, z, w, h, axis, facing, cell, span=1):
    """One face of a square SBB sign: cells 0-15 fill the lower half of the Zürich sign atlas, 8 to a row."""
    u0, v0 = (cell % 8) / 8, 0.5 + (cell // 8) * 0.25
    u1, v1 = u0 + span / 8, v0 + 0.25
    hw, hh = w / 2, h / 2
    if axis == 'x':
        left, right = (z - hw, z + hw) if facing < 0 else (z + hw, z - hw)
        p = [(x, y - hh, left), (x, y - hh, right), (x, y + hh, right), (x, y + hh, left)]
    else:
        left, right = (x + hw, x - hw) if facing < 0 else (x - hw, x + hw)
        p = [(left, y - hh, z), (right, y - hh, z), (right, y + hh, z), (left, y + hh, z)]
    f = bm_sign.faces.new([bm_sign.verts.new(q) for q in p])
    for loop, uv in zip(f.loops, ((u0, 1 - v1), (u1, 1 - v1), (u1, 1 - v0), (u0, 1 - v0))):
        loop[uv_sign].uv = uv


def add_track_signs(bm_sign, uv_sign, bm_steel, x, z, left, right, sector):
    """Paired square signs on the column row: track number and sector for each platform side."""
    y = PLATFORM_TOP_Y + 3.35
    add_quad_box(bm_steel, x - 0.05, x + 0.05, y - 0.05, y + 0.05, z - 2.3, z + 2.3)
    for face in (-1, 1):
        order = (left, sector) if face < 0 else (right, sector)
        for i, cell in enumerate(order):
            for side in (-1, 1):
                dz = side * (0.95 + 0.72 * i)
                add_sign_cell(bm_sign, uv_sign, x + face * 0.09, y, z + dz, 0.66, 0.66, 'x', face, cell)
    for dz in (-1.67, -0.95, 0.95, 1.67):
        add_quad_box(bm_steel, x - 0.07, x + 0.07, y - 0.35, y + 0.35, z + dz - 0.35, z + dz + 0.35)


def add_bench(bm, x, z):
    """Steel bench with seat and back slats."""
    y = PLATFORM_TOP_Y
    for dz in (-0.95, 0.95):
        add_quad_box(bm, x - 0.27, x + 0.27, y, y + 0.42, z + dz - 0.03, z + dz + 0.03)
        add_quad_box(bm, x - 0.03, x + 0.03, y + 0.42, y + 0.86, z + dz - 0.03, z + dz + 0.03)
    for ox in (-0.20, -0.07, 0.07, 0.20):
        add_quad_box(bm, x + ox - 0.05, x + ox + 0.05, y + 0.42, y + 0.455, z - 1.15, z + 1.15)
    for oy in (0.60, 0.72, 0.84):
        add_quad_box(bm, x - 0.02, x + 0.02, y + oy - 0.045, y + oy + 0.045, z - 1.15, z + 1.15)


def build_furniture(bm_furn, bm_concrete, bm_void, bm_steel, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    y0 = PLATFORM_TOP_Y
    ribs = [HALL_Z0 + 0.4 + RIB_PITCH * i for i in range(21)]
    mid = lambda i: ribs[i] + RIB_PITCH * 0.5
    # Platform 12/13 faces the seat across tracks 11 and 12
    for z in (-172.0, -106.0, -57.0, -22.0, 9.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, 18.5, z)
    for z in (-150.0, -84.0, -20.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, 35.6, z)
    for z in (-120.0, -46.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, -8.58, z, half=1.35)
    for i in range(1, 20, 2):
        sector = 8 + min(3, (19 - i) // 5)
        add_track_signs(bm_sign, uv_sign, bm_steel, 18.5, mid(i), 4, 5, sector)
        add_track_signs(bm_sign, uv_sign, bm_steel, -8.58, mid(i), 1, 0, sector)
        add_track_signs(bm_sign, uv_sign, bm_steel, 5.0, mid(i), 2, 3, sector)
        if i % 4 == 1:
            add_track_signs(bm_sign, uv_sign, bm_steel, 35.6, mid(i), 6, 7, sector)
    for x, zs in ((18.5, (-190.0, -128.0, -72.0, -36.0, -6.0)), (4.6, (-176.0, -112.0, -62.0, -30.5, 9.8)), (-8.58, (-140.0, -74.0, -10.0)), (-21.44, (-120.0, -40.0, 8.0)), (35.6, (-60.0, 6.0))):
        for z in zs:
            add_bench(bm_furn, x, z)
    # Recycling stations and ticket pillars
    for x, z in ((16.2, -38.5), (16.2, -3.0), (20.6, -70.0), (16.2, -101.0), (-7.4, -30.0), (4.7, -48.0), (4.7, 15.0)):
        add_quad_box(bm_furn, x - 0.32, x + 0.32, y0, y0 + 1.12, z - 0.9, z + 0.9)
    for x, z in ((21.0, -12.0), (16.0, 20.0), (-9.6, -22.0)):
        add_quad_box(bm_furn, x - 0.2, x + 0.2, y0, y0 + 2.1, z - 0.5, z + 0.5)
    # Station name boards (upper half of the atlas) and clocks
    for x, z, face in ((14.6, -46.5, -1), (14.6, -13.6, -1), (14.6, 3.0, -1), (-11.0, -13.6, 1)):
        add_name_board(bm_sign, uv_sign, bm_steel, x, y0 + 2.75, z, face)
    for x, i in ((18.5, 17), (18.5, 11), (5.0, 18), (-8.58, 17)):
        add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y0 + 3.9, ribs[i] + 1.3, radius=0.42, rod_top_y=7.5, facing='x')
        add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y0 + 3.9, ribs[i] - 1.3, radius=0.42, rod_top_y=7.5, facing='z')


def add_name_board(bm_sign, uv_sign, bm_steel, x, y, z, face, w=2.6, h=0.65):
    for dz in (-w * 0.36, w * 0.36):
        add_quad_box(bm_steel, x - 0.04, x + 0.04, PLATFORM_TOP_Y, y + h / 2, z + dz - 0.04, z + dz + 0.04)
    add_quad_box(bm_steel, x - 0.05, x + 0.05, y - h / 2 - 0.03, y + h / 2 + 0.03, z - w / 2 - 0.03, z + w / 2 + 0.03)
    for f in (-1, 1):
        xs = x + f * 0.07
        left, right = (z - w / 2, z + w / 2) if f < 0 else (z + w / 2, z - w / 2)
        q = bm_sign.faces.new([bm_sign.verts.new(p) for p in ((xs, y - h / 2, left), (xs, y - h / 2, right), (xs, y + h / 2, right), (xs, y + h / 2, left))])
        for loop, uv in zip(q.loops, ((0, 0.5), (1, 0.5), (1, 1), (0, 1))):
            loop[uv_sign].uv = uv


def create_sockets(root):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    make_socket('socket_sign_0', (5.0, 4.31, 13.7), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_sign_1', (5.0, 4.31, -19.2), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_sign_2', (-8.58, 4.31, 13.7), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_clock_0', (5.0, 4.86, 6.8), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})
    make_socket('socket_clock_1', (-8.58, 4.86, -9.6), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})
    make_socket('socket_departure_board_0', (5.0, 4.15, 18.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_departure'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.35, 4.60, -17.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (4.35, 4.60, 10.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    make_socket('socket_traveler_0', (3.95, PLATFORM_TOP_Y, -16.2), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.85, PLATFORM_TOP_Y, -4.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, 12.5), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-7.45, PLATFORM_TOP_Y, -4.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Ground footprint corner sockets (for exclusion & CI bounds audit)
    make_socket('socket_ground_footprint_0', (-64.0, 0.0, -297.0), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (65.0, 0.0, -297.0), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (65.0, 0.0, 167.0), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (-64.0, 0.0, 167.0), parent=sock_grp)


def build_zurich_hb(out_path):
    reset_scene()
    mats = get_station_materials()
    root = make_group('ZurichHB_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    names = 'sand stone asphalt slate iron steel boards glazing glow tactile concrete wall void furn sign clock'
    bm = {name: bmesh.new() for name in names.split()}
    uv_sign = bm['sign'].loops.layers.uv.verify()
    uv_clock = bm['clock'].loops.layers.uv.verify()

    build_headhouse(bm['sand'], bm['stone'], bm['slate'], bm['glazing'], bm['glow'], bm['iron'])
    build_platform_hall(bm['steel'], bm['glazing'], bm['boards'], bm['slate'], bm['glow'])
    build_platforms(bm['asphalt'], bm['concrete'], bm['wall'], bm['tactile'], bm['iron'])
    build_furniture(bm['furn'], bm['concrete'], bm['void'], bm['steel'], bm['sign'], uv_sign, bm['clock'], uv_clock, bm['iron'])

    masonry = merge_bmeshes_with_colors([
        (bm['sand'], (0.97, 0.95, 0.90, 1.0)),
        (bm['stone'], (0.82, 0.81, 0.79, 1.0)),
    ])
    concrete = merge_bmeshes_with_colors([(bm['concrete'], CONCRETE), (bm['wall'], CONCRETE_WALL), (bm['void'], DARK_VOID)])
    steel = merge_bmeshes_with_colors([(bm['steel'], STEEL), (bm['boards'], ROOF_BOARDS), (bm['iron'], IRON)])
    furniture = merge_bmeshes_with_colors([(bm['furn'], FURNITURE)])

    finish_bm_mesh('headhouse_and_plinth_stone', masonry, mats['sandstone_warm'], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm['asphalt'], mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('platforms_concrete', concrete, mats['concrete_arch'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('roofs_slate', bm['slate'], mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('gleishalle_steel', steel, mats['steel_painted'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('gleishalle_glazing', bm['glazing'], mats['glass_ribbed'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('windows_and_luminaires_glow', bm['glow'], mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('platforms_safety_tactile', bm['tactile'], mats['safety_tactile'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('furniture_benches_bins', furniture, mats['steel_painted'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('sbb_station_signs', bm['sign'], mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('sbb_mondaine_clocks', bm['clock'], mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'zurich-hb.hero.glb'))
    build_zurich_hb(out)
