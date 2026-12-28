"""Dedicated per-leg Northeast Corridor flagship landmarks (New York Penn <-> New Haven).

Generates Meshopt-ready GLBs directly into src/generated/lines/penn-new-haven/landmarks/:
  1. hell-gate-bridge.glb        -- 460 m Gustav Lindenthal & Henry Hornbostel 1917 Hell Gate Bridge
                                    over the East River (pastM 11563): 23-panel spandrel-braced
                                    through-arch, pierced Romanesque portals and steel approaches.
  2. devon-housatonic-bridge.glb -- 330 m 1905 NYNH&H Devon Railroad Bridge over the Housatonic River
                                    between Stratford & Milford, CT (pastM 101826): Scherzer rolling-
                                    lift bascule channel span with circular rocker cradle, suspended
                                    concrete counterweight & cantilevered tender cabin, flanked by five
                                    riveted steel Warren/Pratt through-truss spans on battered granite
                                    cutwater river piers.

Coordinate convention (glTF Y-up via station_common, curved along track via followTrack=true):
  +Z = arc-length forward along rail (eastbound Penn -> New Haven)
  +X = left of rail (+flatLeft; Track 1 at x = 0.0, Track 2 at x = -4.20, centerline xm = -2.10)
  +Y = up from railhead (y = 0 at railhead; deck strictly y <= -1.05 m; overhead strictly y >= 7.8 m)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_prism_xz,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)

XM = -2.10  # Exact double-track centerline between Track 1 (0.0) and Track 2 (-4.20)


def seg_box(bm, x0, x1, y0, y1, z0, z1, step=8.0):
    """Subdivide a longitudinal box along Z so followTrack spline warping curves smoothly."""
    length = z1 - z0
    if length <= step + 0.5:
        box(bm, x0, x1, y0, y1, z0, z1)
        return
    n = max(2, int(math.ceil(length / step)))
    dz = length / n
    for i in range(n):
        box(bm, x0, x1, y0, y1, z0 + i * dz, z0 + (i + 1) * dz)


def add_cutwater_pier(bm, x_left, x_right, zc, y_bot, y_top, half_z=2.2, nose_x=2.6):
    """Battered granite masonry river pier with pointed upstream/downstream ice-breaker cutwaters."""
    # Main shaft with subtle batter (wider at base)
    def ring_pts(pad_x, pad_z):
        xl = x_left + pad_x
        xr = x_right - pad_x
        hz = half_z + pad_z
        return [
            (xr - nose_x, zc),
            (xr, zc - hz),
            (xl, zc - hz),
            (xl + nose_x, zc),
            (xl, zc + hz),
            (xr, zc + hz),
        ]

    # Lower submerged footing + upper shaft
    y_mid = max(y_bot + 2.0, y_top - 4.5)
    add_prism_xz(bm, ring_pts(1.9, 0.55), y_bot, y_mid)
    add_prism_xz(bm, ring_pts(1.4, 0.25), y_mid, y_top - 0.55)
    # Dressed granite bridge-seat coping cap overhanging the shaft
    add_prism_xz(bm, ring_pts(1.85, 0.58), y_top - 0.55, y_top)


def add_arched_portal_wall(bm, x0, x1, z_center, half_z, y_bot, y_spring, y_top, arch_r, segs=10):
    """Build a solid masonry wall pierced by a semicircular arched opening centered at x = (x0+x1)/2."""
    xm_w = 0.5 * (x0 + x1)
    za, zb = z_center - half_z, z_center + half_z
    # Left & right piers flanking the arch opening
    if xm_w - arch_r > x0 + 0.2:
        box(bm, x0, xm_w - arch_r, y_bot, y_spring, za, zb)
    if x1 > xm_w + arch_r + 0.2:
        box(bm, xm_w + arch_r, x1, y_bot, y_spring, za, zb)
    # Spandrel blocks over the semicircular arch intrados up to y_top
    # Use uniform chordwise spacing only on the small attic arches, where
    # equal angles would collapse the springing in the 25 cm spline bins.
    def angle(i):
        return math.acos(1 - 2 * i / segs) if arch_r < 2 else math.pi * i / segs

    for i in range(segs):
        a0, a1 = angle(i), angle(i + 1)
        ax0 = xm_w - arch_r * math.cos(a0)
        ay0 = y_spring + arch_r * math.sin(a0)
        ax1 = xm_w - arch_r * math.cos(a1)
        ay1 = y_spring + arch_r * math.sin(a1)
        # Extrude spandrel quad between [ax0..ax1] from arch curve up to y_top
        v_f = [
            bm.verts.new((ax0, ay0, za)),
            bm.verts.new((ax1, ay1, za)),
            bm.verts.new((ax1, y_top, za)),
            bm.verts.new((ax0, y_top, za)),
        ]
        v_b = [
            bm.verts.new((ax0, ay0, zb)),
            bm.verts.new((ax1, ay1, zb)),
            bm.verts.new((ax1, y_top, zb)),
            bm.verts.new((ax0, y_top, zb)),
        ]
        bm.faces.new((v_f[0], v_f[3], v_f[2], v_f[1]))  # -Z face
        bm.faces.new((v_b[0], v_b[1], v_b[2], v_b[3]))  # +Z face
        bm.faces.new((v_f[0], v_f[1], v_b[1], v_b[0]))  # Arch intrados
        bm.faces.new((v_f[3], v_b[3], v_b[2], v_f[2]))  # Top face
    # Flanking spandrel pillars outside the arch diameter up to y_top
    if xm_w - arch_r > x0 + 0.2:
        box(bm, x0, xm_w - arch_r, y_spring, y_top, za, zb)
    if x1 > xm_w + arch_r + 0.2:
        box(bm, xm_w + arch_r, x1, y_spring, y_top, za, zb)


def hell_gate_tower(stone, trim, dark, zt, depth):
    """Hornbostel's hollow tower. Both the side and end arches open into the chamber."""
    half_width = 17.0
    # Carry the wall centres on the existing foundations. Keep the base buried
    # and let the survey set the deck level, independent of the real tidal datum.
    for bm, pad, bottom, top in (
        (stone, 1.0, -28, -14), (stone, 0.4, -14, -1.25),
        (trim, 0.85, -14.4, -13.4), (trim, 0.7, -2.1, -1.2),
    ):
        box(bm, XM - half_width - pad, XM + half_width + pad, bottom, top,
            zt - depth - pad, zt + depth + pad)

    # Make a wall in local XY, then turn it around the tower axis. A closed
    # window texture would hide the river during the ride through the portal.
    for forward in (True, False):
        span, reach = (half_width, depth) if forward else (depth - 1.6, half_width)
        for side in (-1, 1):
            first_stone, first_trim, first_dark = len(stone.verts), len(trim.verts), len(dark.verts)
            if forward:
                add_arched_portal_wall(stone, -10, 10, reach - 0.8, 0.8, -1.25, 10, 22, 9.15)
                # Walkways have their own small portals either side of the railway.
                for sign in (-1, 1):
                    x = sign * 13.5
                    add_arched_portal_wall(stone, x - 3.5, x + 3.5, reach - 0.8, 0.8,
                                           -1.25, 5.1, 22, 2.2, 8)
            else:
                add_arched_portal_wall(stone, -span, span, reach - 0.8, 0.8,
                                       -1.25, 11, 22, 7.0)
            # Tall narrow loopholes below the crown, with stone reveals.
            for sign in (-1, 1):
                x = sign * (13.5 if forward else 10.0)
                box(dark, x - 0.21, x + 0.21, 11.8, 17.8, reach - 0.16, reach + 0.19)
                for dx in (-0.35, 0.35):
                    box(trim, x + dx - 0.14, x + dx + 0.14, 11.6, 18.0, reach - 0.1, reach + 0.45)
                for y in (11.6, 18.0):
                    box(trim, x - 0.6, x + 0.6, y - 0.22, y + 0.22, reach - 0.1, reach + 0.48)
            # Pierced attic set between continuous sill and coping.
            bays = 8 if forward else 6
            pitch = 2 * span / bays
            for i in range(bays):
                x = -span + pitch * i
                add_arched_portal_wall(trim, x, x + pitch, reach - 0.8, 0.8,
                                       23.6, 24.6, 26.0, 1.03, 6)
            for bm, start in ((stone, first_stone), (trim, first_trim), (dark, first_dark)):
                bm.verts.ensure_lookup_table()
                for i in range(start, len(bm.verts)):
                    v = bm.verts[i]
                    a, y, b = v.co
                    x, z = (a, b) if forward else (b, -a)
                    v.co = (XM + side * x, y, zt + side * z)

    # Stepped projecting cornice and roof. Use the same two stone materials
    # across both towers and the approach bents.
    for bm, pad, low, high in (
        (trim, 0.3, 21.1, 21.65), (stone, 0.55, 21.65, 22.4),
        (trim, 0.95, 22.4, 23.1), (stone, 0.35, 23.1, 23.65),
        (trim, 0.28, 26.0, 26.45),
    ):
        box(bm, XM - half_width - pad, XM + half_width + pad, low, high,
            zt - depth - pad, zt + depth + pad)


def hell_gate_balustrade(steel, dark, x, start, end, bays, lattice):
    """Open steel railing with flat, crossed straps on the river span."""
    seg_box(steel, x - 0.14, x + 0.14, -0.31, 0.06, start, end)
    seg_box(dark, x - 0.11, x + 0.11, 1.31, 1.44, start, end)
    pitch = (end - start) / bays
    for i in range(bays + 1):
        z = start + i * pitch
        box(steel, x - 0.09, x + 0.09, 0, 1.37, max(start, z - 0.16), min(end, z + 0.16))
    if not lattice:
        seg_box(steel, x - 0.06, x + 0.06, 0.55, 0.65, start, end)
        return

    # Each thin strap is a double-sided sheet. Keep each pair of end vertices
    # at the same Z so the spline's 25 cm sample bins cannot collapse its width.
    steps = bays * 5
    for i in range(steps - 1):
        a = start + (end - start) * i / steps
        b = start + (end - start) * (i + 2) / steps
        for sign in (-1, 1):
            px = x + sign * 0.035
            ya, yb = (0.02, 1.35) if sign > 0 else (1.35, 0.02)
            steel.faces.new([steel.verts.new((px, y + h, z))
                             for z, y, h in ((a, ya, -0.04), (b, yb, -0.04),
                                             (b, yb, 0.04), (a, ya, 0.04))])


def build_hell_gate_bridge(out_path: Path):
    """Hell Gate Bridge, Penn +11,563 m, with approaches to +/-230 m.

    Panel spacing and truss centres from Oviatt-Lawrence, STRUCTURE (2013).
    Portal openings, walkway section and faded paint estimated from the Acela
    approach and Astoria side views. All dimensions local to the railhead.
    """
    reset_scene()
    root = make_group("Hell_Gate_Bridge")
    mat_red = make_pbr_material("pnh_hellgate_steel", "#a5685d", roughness=0.64, metallic=0.31, double_sided=True)
    mat_dark = make_pbr_material("pnh_rail_steel", "#3a3635", roughness=0.64, metallic=0.52)
    mat_granite = make_pbr_material("pnh_granite_viaduct", "#aba396", roughness=0.86)
    mat_trim = make_pbr_material("pnh_weathered_conc", "#c4bcb0", roughness=0.82)
    mat_deck = make_pbr_material("pnh_deck_ballast", "#494642", roughness=0.90)

    bm_red = bmesh.new()
    bm_dark = bmesh.new()
    bm_granite = bmesh.new()
    bm_trim = bmesh.new()
    bm_deck = bmesh.new()

    # 60 ft between truss centres, 23 bays of 42.5 ft between tower faces.
    x_left, x_right = XM + 9.144, XM - 9.144
    n_panels = 23
    z_arch = 0.5 * n_panels * 42.5 * 0.3048
    z_min, z_max = -230.0, 230.0
    tower_z = 163.5
    tower_depth = tower_z - z_arch
    tower_end = tower_z + tower_depth

    seg_box(bm_deck, x_right - 0.55, x_left + 0.55, -2.35, -1.05, z_min, z_max)
    for side in (-1, 1):
        truss = XM + side * 9.144
        outer = XM + side * 14.1  # 93 ft floor truss, including walks
        walk = sorted((truss, outer))
        seg_box(bm_dark, *walk, -0.62, -0.25, z_min, z_max)
        seg_box(bm_red, truss - 0.4, truss + 0.4, -2.65, -0.31, z_min, z_max)
        hell_gate_balustrade(bm_red, bm_dark, outer, -z_arch, z_arch, n_panels * 4, True)
        for a, b in ((z_min, -tower_end), (tower_end, z_max)):
            hell_gate_balustrade(bm_red, bm_dark, outer, a, b, 16, False)

    # 1. Spandrel-braced arch and transverse deck framing.
    z_nodes = [-z_arch + (2.0 * z_arch) * i / n_panels for i in range(n_panels + 1)]

    def y_lower(z):
        u = z / z_arch  # -1..+1
        return 36.5 - 55.0 * u * u

    def y_upper(z):
        u = abs(z) / z_arch
        return 46.8 - 29.8 * (2 * u * u - u ** 3)

    def floor_beam(z):
        # Keep the central crossbeam below the deck. Only the outboard
        # cantilevers rise to meet the walks.
        add_beam_between(bm_dark, (x_right, -1.7, z), (x_left, -1.7, z), 0.55, 1.0)
        for sign in (-1, 1):
            add_beam_between(bm_dark, (XM + sign * 9.14, -0.97, z),
                             (XM + sign * 14.1, -0.97, z), 0.55, 0.74, True)
            add_beam_between(bm_red, (XM + sign * 9.14, -2.32, z),
                             (XM + sign * 13.95, -0.91, z), 0.36, 0.43)

    for z in z_nodes:
        floor_beam(z)

    for xt in (x_left, x_right):
        for i in range(n_panels):
            za, zb = z_nodes[i], z_nodes[i + 1]
            yl0, yl1 = y_lower(za), y_lower(zb)
            yu0, yu1 = y_upper(za), y_upper(zb)
            # Massive lower parabolic arch rib (deep box-section member)
            add_beam_between(bm_red, (xt, yl0, za), (xt, yl1, zb), 1.35, 2.05)
            # Upper spandrel-braced chord
            add_beam_between(bm_red, (xt, yu0, za), (xt, yu1, zb), 1.05, 1.25)
            # Spandrel vertical post between lower rib & upper chord
            add_beam_between(bm_red, (xt, yl0, za), (xt, yu0, za), 0.72, 0.78)
            # Spandrel diagonal web strut (alternating Pratt tension/compression orientation)
            if za + zb < 0:
                add_beam_between(bm_red, (xt, yl0, za), (xt, yu1, zb), 0.56, 0.56)
            else:
                add_beam_between(bm_red, (xt, yu0, za), (xt, yl1, zb), 0.56, 0.56)
            # Paired flanges and gusseted shoes on the passenger-facing hangers.
            # Where the arch drops below the deck the spandrel post already
            # crosses the floor. Do not add a coincident second post there.
            if yl0 > 1.2:
                box(bm_red, xt - 0.21, xt + 0.21, -1.65, yl0, za - 0.23, za + 0.23)
                for dx in (-0.25, 0.25):
                    box(bm_red, xt + dx - 0.06, xt + dx + 0.06, -1.65, yl0, za - 0.36, za + 0.36)
                box(bm_dark, xt - 0.4, xt + 0.4, -0.29, 0.32, za - 0.61, za + 0.61)
                for sign in (-1, 1):
                    add_beam_between(bm_red, (xt, yl0 - 2.5, za),
                                     (xt, yl0 - 0.55, za + sign * 1.42), 0.52, 0.47)
        # Final post at +z_arch
        add_beam_between(bm_red, (xt, y_lower(z_arch), z_arch), (xt, y_upper(z_arch), z_arch), 0.78, 0.78)

    # Overhead transverse arch portals, cross-struts & lateral X-bracing (STRICTLY y >= 8.2 m!)
    for i in range(n_panels + 1):
        z = z_nodes[i]
        yl, yu = y_lower(z), y_upper(z)
        # Upper chord transverse strut
        add_beam_between(bm_red, (x_right, yu, z), (x_left, yu, z), 0.68, 0.72)
        # Lower arch rib transverse strut where strictly clear of train & catenary (y >= 8.8 m) or below deck (y <= -3.2 m)
        if yl >= 8.8:
            add_beam_between(bm_red, (x_right, yl, z), (x_left, yl, z), 0.76, 0.76)
            # Diagonal sway X-bracing between upper & lower arch struts
            if yu - yl > 4.5:
                add_beam_between(bm_red, (x_right, yl, z), (x_left, yu, z), 0.34, 0.34)
                add_beam_between(bm_red, (x_left, yl, z), (x_right, yu, z), 0.34, 0.34)
        elif yl <= -3.2:
            add_beam_between(bm_red, (x_right, yl, z), (x_left, yl, z), 0.72, 0.72)

    # Lateral X-bracing between adjacent panels along upper chord (and lower rib where high)
    for i in range(n_panels):
        za, zb = z_nodes[i], z_nodes[i + 1]
        yua, yub = y_upper(za), y_upper(zb)
        add_beam_between(bm_red, (x_right, yua, za), (x_left, yub, zb), 0.34, 0.34)
        add_beam_between(bm_red, (x_left, yua, za), (x_right, yub, zb), 0.34, 0.34)
        yla, ylb = y_lower(za), y_lower(zb)
        if yla >= 9.0 and ylb >= 9.0:
            add_beam_between(bm_red, (x_right, yla, za), (x_left, ylb, zb), 0.36, 0.36)
            add_beam_between(bm_red, (x_left, yla, za), (x_right, ylb, zb), 0.36, 0.36)

    # 2. Hornbostel towers and braced deck approaches.
    for sign in (-1, 1):
        hell_gate_tower(bm_granite, bm_trim, bm_dark, sign * tower_z, tower_depth)
        for dz in (194.0, 218.0):
            z = sign * dz
            box(bm_granite, x_right - 1.6, x_left + 1.6, -28.0, -2.35, z - 2.4, z + 2.4)
            box(bm_trim, x_right - 2.0, x_left + 2.0, -3.1, -2.25, z - 2.8, z + 2.8)
        for i in range(6):
            z = sign * (tower_end + (i + 0.5) * (z_max - tower_end) / 6)
            floor_beam(z)

    finish_bm_mesh("HellGate_RedArchSteel", bm_red, mat_red, root, uv_scale=1.0)
    finish_bm_mesh("HellGate_DarkSteel", bm_dark, mat_dark, root, uv_scale=1.0)
    finish_bm_mesh("HellGate_GraniteTowers", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("HellGate_GraniteTrim", bm_trim, mat_trim, root, uv_scale=1.0)
    finish_bm_mesh("HellGate_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_devon_housatonic_bridge(out_path: Path):
    """330 m 1905 NYNH&H Devon Railroad Bridge over Housatonic River (pastM 101826, span [-165..+165]).

    Signature features:
      - Historic Scherzer rolling-lift bascule channel drawspan (z in [-36..+14]) with heavy curved
        rolling quadrant track, overhead concrete counterweight block (y = 11.4..16.2 m), and cantilevered
        slate-roofed bridge-tender signal tower on the +X (north/upstream) pier
      - Five riveted steel Warren/Pratt through-truss river spans covering [-165..-36] and [+14..+165]
      - Battered New England granite cutwater piers plunging to y = -20 m (well below waterRel = -10.75 m)
      - All side trusses strictly at x_left = +3.45 m, x_right = -7.65 m; overhead portals strictly y >= 7.8 m
    """
    reset_scene()
    root = make_group("Devon_Housatonic_Bridge")
    mat_steel = make_pbr_material("pnh_rail_steel", "#3d454d", roughness=0.58, metallic=0.52)
    mat_granite = make_pbr_material("pnh_granite_viaduct", "#8f897e", roughness=0.87)
    mat_conc = make_pbr_material("pnh_weathered_conc", "#a59f94", roughness=0.85)
    mat_deck = make_pbr_material("pnh_deck_ballast", "#494540", roughness=0.90)

    bm_steel = bmesh.new()
    bm_granite = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left = 3.80
    x_right = -8.00
    z_min, z_max = -165.0, 165.0

    # Continuous segmented ballast trough deck (strictly y <= -1.05 m)
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, z_min, z_max, step=8.0)

    def add_truss_span(za, zb, n_panels=6, top_y=10.6):
        z_nodes = [za + (zb - za) * i / n_panels for i in range(n_panels + 1)]
        for xt in (x_left, x_right):
            for i in range(n_panels):
                z0, z1 = z_nodes[i], z_nodes[i + 1]
                # Bottom chord & outer deck floor-beam flange
                add_beam_between(bm_steel, (xt, -1.45, z0), (xt, -1.45, z1), 0.56, 0.62)
                # Inclined end posts on first/last panel, flat top chord on interior panels
                y0 = -1.45 if i == 0 else top_y
                y1 = -1.45 if i == n_panels - 1 else top_y
                add_beam_between(bm_steel, (xt, y0, z0), (xt, y1, z1), 0.56, 0.56)
                if i > 0:
                    add_beam_between(bm_steel, (xt, -1.45, z0), (xt, top_y, z0), 0.38, 0.38)
                # Interior Warren/Pratt diagonals
                if 0 < i < n_panels - 1:
                    if i % 2 == 1:
                        add_beam_between(bm_steel, (xt, -1.45, z0), (xt, top_y, z1), 0.30, 0.30)
                    else:
                        add_beam_between(bm_steel, (xt, top_y, z0), (xt, -1.45, z1), 0.30, 0.30)
        # Overhead portal struts & upper X-bracing (strictly y >= 8.2 m!)
        for i in range(1, n_panels):
            z = z_nodes[i]
            add_beam_between(bm_steel, (x_right, top_y, z), (x_left, top_y, z), 0.42, 0.42)
            add_beam_between(bm_steel, (x_right, top_y - 1.35, z), (x_left, top_y - 1.35, z), 0.26, 0.26)
            add_beam_between(bm_steel, (x_right, top_y - 2.1, z), (x_right + 1.3, top_y, z), 0.22, 0.22)
            add_beam_between(bm_steel, (x_left, top_y - 2.1, z), (x_left - 1.3, top_y, z), 0.22, 0.22)
        for i in range(1, n_panels - 1):
            z0, z1 = z_nodes[i], z_nodes[i + 1]
            add_beam_between(bm_steel, (x_right, top_y, z0), (x_left, top_y, z1), 0.22, 0.22)
            add_beam_between(bm_steel, (x_left, top_y, z0), (x_right, top_y, z1), 0.22, 0.22)

    # 1. Fixed Riveted Through-Truss River Spans (2 west spans + 3 east spans)
    fixed_spans = [
        (-165.0, -100.0, 6),
        (-100.0, -36.0, 6),
        (14.0, 65.0, 5),
        (65.0, 115.0, 5),
        (115.0, 165.0, 5),
    ]
    for za, zb, npan in fixed_spans:
        add_truss_span(za, zb, n_panels=npan, top_y=10.6)

    # 2. Scherzer Rolling-Lift Bascule Drawspan over Navigation Channel (z in [-36..+14])
    # Moving leaf truss spanning [-16..+14] tapering from y = 10.6 m at heel to 4.2 m at nose
    leaf_z = [-16.0, -8.5, -1.0, 6.5, 14.0]
    leaf_y = [10.6, 9.2, 7.8, 6.0, 4.0]
    for xt in (x_left, x_right):
        for i in range(len(leaf_z) - 1):
            z0, z1 = leaf_z[i], leaf_z[i + 1]
            add_beam_between(bm_steel, (xt, -1.45, z0), (xt, -1.45, z1), 0.60, 0.60)
            add_beam_between(bm_steel, (xt, leaf_y[i], z0), (xt, leaf_y[i + 1], z1), 0.54, 0.54)
            add_beam_between(bm_steel, (xt, -1.45, z0), (xt, leaf_y[i], z0), 0.44, 0.44)
            add_beam_between(bm_steel, (xt, leaf_y[i], z0), (xt, -1.45, z1), 0.34, 0.34)
        add_beam_between(bm_steel, (xt, -1.45, 14.0), (xt, 4.0, 14.0), 0.42, 0.42)
        # Scherzer rolling-lift curved rocker quadrant & counterweight tower (z in [-36..-16])
        add_beam_between(bm_steel, (xt, -1.45, -36.0), (xt, -1.45, -16.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -36.0), (xt, 16.8, -30.5), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -16.0), (xt, 16.8, -22.5), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, 16.8, -30.5), (xt, 16.8, -22.5), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, 10.6, -16.0), (xt, 16.8, -30.5), 0.46, 0.46)
        # Circular segmental rocker track (3-chord arc)
        add_beam_between(bm_steel, (xt, -1.45, -35.0), (xt, 2.8, -29.5), 0.54, 0.54)
        add_beam_between(bm_steel, (xt, 2.8, -29.5), (xt, 7.2, -22.5), 0.54, 0.54)
        add_beam_between(bm_steel, (xt, 7.2, -22.5), (xt, 10.6, -16.0), 0.54, 0.54)

    # Overhead bascule portal struts strictly y >= 8.0 m
    for z, yt in ((-16.0, 10.6), (-8.5, 9.2), (-1.0, 8.0)):
        add_beam_between(bm_steel, (x_right, yt, z), (x_left, yt, z), 0.42, 0.42)
    # Massive suspended concrete counterweight block with steel framing straps & vertical stiffener ribs (y = 11.4..16.4 m)
    box(bm_conc, x_right - 0.4, x_left + 0.4, 11.4, 16.4, -31.8, -23.2)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 11.2, 11.75, -32.0, -23.0)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 16.05, 16.6, -32.0, -23.0)
    for xr in (x_right + 0.4, XM - 2.6, XM + 2.6, x_left - 0.4):
        box(bm_steel, xr - 0.22, xr + 0.22, 11.2, 16.6, -32.05, -22.95)

    # Sculpted cantilevered bridge-tender signal tower on +X pier (recessed observation windows + overhanging hip roof!)
    box(bm_granite, x_left + 0.9, x_left + 5.2, -20.0, 2.2, -31.0, -22.0)
    box(bm_granite, x_left + 0.7, x_left + 5.4, 1.85, 2.35, -31.2, -21.8)
    # Lower steel cabin dado & upper frieze framing panoramic observation windows (y = 4.2..6.1 m)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 2.35, 4.25, -30.6, -22.4)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 6.05, 6.85, -30.6, -22.4)
    # Recessed dark observation glazing core + 4 corner mullions + intermediate window mullions
    box(bm_deck, x_left + 1.32, x_left + 4.78, 4.20, 6.10, -30.38, -22.62)
    for mx in (x_left + 1.18, x_left + 3.05, x_left + 4.92):
        for mz in (-30.52, -26.5, -22.48):
            if not (abs(mx - (x_left + 3.05)) < 0.2 and abs(mz + 26.5) < 0.2):
                box(bm_steel, mx - 0.14, mx + 0.14, 4.20, 6.10, mz - 0.14, mz + 0.14)
    # Projecting cornice eave & stepped hip roof atop tender cabin
    box(bm_steel, x_left + 0.55, x_left + 5.55, 6.80, 7.22, -31.15, -21.85)
    box(bm_steel, x_left + 1.25, x_left + 4.85, 7.22, 8.05, -30.25, -22.75)
    box(bm_steel, x_left + 2.05, x_left + 4.05, 8.05, 8.65, -29.25, -23.75)

    # 3. Cut-Granite River Piers with Ice-Breaker Cutwaters & Bank Abutments (y = -20.0..-1.85 m)
    for zp in (-100.0, -36.0, -16.0, 14.0, 65.0, 115.0):
        hz = 3.0 if zp in (-36.0, -16.0, 14.0) else 2.1
        add_cutwater_pier(bm_granite, x_left, x_right, zp, y_bot=-20.0, y_top=-1.85, half_z=hz, nose_x=2.4)

    # Bank abutments with flared wing walls anchored into east & west shorelines
    for za, zb in ((-172.0, -164.5), (164.5, 172.0)):
        box(bm_granite, x_right - 2.8, x_left + 2.8, -20.0, -1.05, za, zb)
        box(bm_granite, x_right - 3.2, x_right - 1.5, -20.0, 1.10, za, zb)
        box(bm_granite, x_left + 1.5, x_left + 3.2, -20.0, 1.10, za, zb)

    finish_bm_mesh("Devon_BridgeSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Devon_GranitePiers", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("Devon_Counterweight", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("Devon_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def pnh_materials():
    return {
        "steel": make_pbr_material("pnh_rail_steel", "#3f4750", roughness=0.56, metallic=0.54),
        "hellgate": make_pbr_material("pnh_hellgate_steel", "#8f4b40", roughness=0.62, metallic=0.35),
        "granite": make_pbr_material("pnh_granite_viaduct", "#948c80", roughness=0.86),
        "conc": make_pbr_material("pnh_weathered_conc", "#a9a396", roughness=0.85),
        "deck": make_pbr_material("pnh_deck_ballast", "#494540", roughness=0.90),
        "brick": make_pbr_material("pnh_red_brick", "#8a4234", roughness=0.84),
        "brown": make_pbr_material("pnh_brownstone", "#7c5442", roughness=0.86),
        "wood": make_pbr_material("pnh_clapboard_wood", "#dcd6c8", roughness=0.72),
        "slate": make_pbr_material("pnh_slate_shingle", "#343942", roughness=0.66),
        "riprap": make_pbr_material("pnh_coastal_riprap", "#76726b", roughness=0.92),
    }


def _add_truss_span(bm_steel, x_left, x_right, za, zb, n_panels=6, top_y=10.4, hip_ends=True):
    z_nodes = [za + (zb - za) * i / n_panels for i in range(n_panels + 1)]
    for xt in (x_left, x_right):
        for i in range(n_panels):
            z0, z1 = z_nodes[i], z_nodes[i + 1]
            add_beam_between(bm_steel, (xt, -1.45, z0), (xt, -1.45, z1), 0.54, 0.58)
            y0 = -1.45 if (hip_ends and i == 0) else top_y
            y1 = -1.45 if (hip_ends and i == n_panels - 1) else top_y
            add_beam_between(bm_steel, (xt, y0, z0), (xt, y1, z1), 0.52, 0.52)
            if (not hip_ends) or i > 0:
                add_beam_between(bm_steel, (xt, -1.45, z0), (xt, top_y, z0), 0.42, 0.42)
            if i % 2 == 0:
                add_beam_between(bm_steel, (xt, -1.45, z0), (xt, y1, z1), 0.32, 0.32)
            else:
                add_beam_between(bm_steel, (xt, y0, z0), (xt, -1.45, z1), 0.32, 0.32)
        if not hip_ends:
            add_beam_between(bm_steel, (xt, -1.45, zb), (xt, top_y, zb), 0.42, 0.42)
    for i in range(1 if hip_ends else 0, n_panels if hip_ends else n_panels + 1):
        z = z_nodes[i]
        add_beam_between(bm_steel, (x_right, top_y, z), (x_left, top_y, z), 0.42, 0.42)
    for i in range(n_panels):
        z0, z1 = z_nodes[i], z_nodes[i + 1]
        if (hip_ends and i == 0) or (hip_ends and i == n_panels - 1):
            continue
        add_beam_between(bm_steel, (x_right, top_y, z0), (x_left, top_y, z1), 0.24, 0.24)
        add_beam_between(bm_steel, (x_left, top_y, z0), (x_right, top_y, z1), 0.24, 0.24)


def _add_catenary_portal(bm_steel, x_left, x_right, z, y_top=9.2, y_bot=-1.45):
    for xt in (x_left + 0.35, x_right - 0.35):
        box(bm_steel, xt - 0.22, xt + 0.22, y_bot, y_top + 0.8, z - 0.22, z + 0.22)
    box(bm_steel, x_right - 0.55, x_left + 0.55, y_top - 0.28, y_top + 0.32, z - 0.24, z + 0.24)
    add_beam_between(bm_steel, (x_right - 0.35, y_top - 1.6, z), (x_right + 1.4, y_top, z), 0.16, 0.16)
    add_beam_between(bm_steel, (x_left + 0.35, y_top - 1.6, z), (x_left - 1.4, y_top, z), 0.16, 0.16)


def build_bronx_river_bridge(out_path: Path):
    """64 m Bronx River plate-girder & dressed granite abutment bridge (pastM 18221)."""
    reset_scene()
    root = make_group("Bronx_River_Bridge")
    m = pnh_materials()
    bm_steel, bm_granite, bm_deck, bm_riprap = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.85, -8.05
    seg_box(bm_deck, xr - 0.5, xl + 0.5, -2.05, -1.05, -32.0, 32.0, step=6.0)
    for xt in (xr - 0.25, XM, xl + 0.25):
        seg_box(bm_steel, xt - 0.32, xt + 0.32, -2.2, 1.35, -32.0, 32.0, step=6.0)
        seg_box(bm_steel, xt - 0.52, xt + 0.52, 1.25, 1.50, -32.0, 32.0, step=6.0)
    for z in range(-28, 29, 4):
        for xt in (xr - 0.25, xl + 0.25):
            box(bm_steel, xt - 0.44, xt + 0.44, -2.0, 1.35, z - 0.14, z + 0.14)
    for z in (-24.0, 0.0, 24.0):
        _add_catenary_portal(bm_steel, xl, xr, z, y_top=8.8)
    for zp in (-16.0, 16.0):
        add_cutwater_pier(bm_granite, xl, xr, zp, y_bot=-14.0, y_top=-1.8, half_z=1.9, nose_x=2.0)
    for za, zb in ((-36.0, -30.5), (30.5, 36.0)):
        box(bm_granite, xr - 2.6, xl + 2.6, -14.0, -1.05, za, zb)
        box(bm_riprap, xr - 3.6, xl + 3.6, -14.0, -4.5, za - 2.5, zb + 2.5)
    finish_bm_mesh("Bronx_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh("Bronx_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("Bronx_Deck", bm_deck, m["deck"], root)
    finish_bm_mesh("Bronx_Riprap", bm_riprap, m["riprap"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_cos_cob_bascule_bridge(out_path: Path):
    """333 m 1904 Mianus River / Cos Cob rolling-lift bascule & plate girder viaduct (pastM 52736)."""
    reset_scene()
    root = make_group("Cos_Cob_Bascule_Bridge")
    m = pnh_materials()
    bm_steel, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.95, -8.15
    seg_box(bm_deck, xr - 0.55, xl + 0.55, -2.10, -1.05, -166.0, 166.0, step=8.0)
    # Approach plate girders flanking central rolling-lift bascule [-38..+30]
    for za, zb in ((-166.0, -38.0), (30.0, 166.0)):
        for xt in (xr - 0.30, XM, xl + 0.30):
            seg_box(bm_steel, xt - 0.30, xt + 0.30, -2.35, 1.30, za, zb, step=8.0)
            seg_box(bm_steel, xt - 0.50, xt + 0.50, 1.22, 1.48, za, zb, step=8.0)
    # Rolling-lift bascule leaf & curved counterweight cradle [-38..+30]
    _add_truss_span(bm_steel, xl, xr, -14.0, 30.0, n_panels=4, top_y=10.2, hip_ends=False)
    for xt in (xl, xr):
        add_beam_between(bm_steel, (xt, -1.45, -38.0), (xt, -1.45, -14.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -38.0), (xt, 16.2, -31.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -14.0), (xt, 16.2, -21.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, 16.2, -31.0), (xt, 16.2, -21.0), 0.60, 0.60)
        add_beam_between(bm_steel, (xt, -1.45, -36.0), (xt, 5.2, -24.5), 0.52, 0.52)
        add_beam_between(bm_steel, (xt, 5.2, -24.5), (xt, 10.2, -14.0), 0.52, 0.52)
    box(bm_conc, xr - 0.4, xl + 0.4, 11.2, 16.0, -32.2, -21.8)
    box(bm_steel, xr - 0.55, xl + 0.55, 11.0, 11.5, -32.4, -21.6)
    box(bm_steel, xr - 0.55, xl + 0.55, 15.8, 16.3, -32.4, -21.6)
    # Control house on +X pier
    box(bm_granite, xl + 0.9, xl + 5.0, -18.0, 2.0, -31.0, -22.5)
    box(bm_steel, xl + 1.1, xl + 4.8, 2.0, 6.2, -30.6, -22.9)
    box(bm_steel, xl + 0.6, xl + 5.3, 6.2, 7.1, -31.1, -22.4)
    # Cutwater piers across Mianus River
    for zp in (-132.0, -96.0, -64.0, -38.0, -14.0, 30.0, 68.0, 104.0, 136.0):
        hz = 3.0 if zp in (-38.0, -14.0, 30.0) else 2.1
        add_cutwater_pier(bm_granite, xl, xr, zp, y_bot=-18.0, y_top=-1.85, half_z=hz, nose_x=2.3)
    for z in (-150.0, -100.0, -52.0, 48.0, 98.0, 148.0):
        _add_catenary_portal(bm_steel, xl, xr, z, y_top=9.4)
    finish_bm_mesh("CosCob_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh("CosCob_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("CosCob_Counterweight", bm_conc, m["conc"], root)
    finish_bm_mesh("CosCob_Deck", bm_deck, m["deck"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_norwalk_swing_bridge(out_path: Path):
    """172 m 1896 Norwalk River 'WALK' Swing Bridge with center pivot tower & truss spans (pastM 71407)."""
    reset_scene()
    root = make_group("Norwalk_Swing_Bridge")
    m = pnh_materials()
    bm_steel, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 4.05, -8.25
    seg_box(bm_deck, xr - 0.55, xl + 0.55, -2.10, -1.05, -86.0, 86.0, step=8.0)
    # Central swing truss span [-34..+34] peaking over center pivot pier
    _add_truss_span(bm_steel, xl, xr, -34.0, 34.0, n_panels=6, top_y=11.4, hip_ends=False)
    # Elevated swing operator house perched above the center pivot (strictly y >= 11.4 m!)
    box(bm_steel, xr + 1.0, xl - 1.0, 11.4, 15.8, -6.5, 6.5)
    box(bm_steel, xr + 0.4, xl - 0.4, 15.8, 16.5, -7.1, 7.1)
    box(bm_steel, xr + 1.5, xl - 1.5, 16.5, 18.0, -5.5, 5.5)
    # Overhead diagonal stay rods to center tower apex
    for xt in (xl, xr):
        for zs in (-34.0, -17.0, 17.0, 34.0):
            add_beam_between(bm_steel, (xt, 16.2, 0.0), (xt, 11.4, zs), 0.34, 0.34)
    # Flanking fixed Pratt approach trusses
    _add_truss_span(bm_steel, xl, xr, -86.0, -34.0, n_panels=5, top_y=9.8, hip_ends=True)
    _add_truss_span(bm_steel, xl, xr, 34.0, 86.0, n_panels=5, top_y=9.8, hip_ends=True)
    # Cylindrical granite swing pivot pier & fender dolphin
    add_cutwater_pier(bm_granite, xl + 1.2, xr - 1.2, 0.0, y_bot=-18.0, y_top=-1.85, half_z=6.2, nose_x=3.5)
    box(bm_conc, xr - 2.2, xl + 2.2, -18.0, -2.5, -16.0, 16.0)
    for zp in (-84.0, -34.0, 34.0, 84.0):
        add_cutwater_pier(bm_granite, xl, xr, zp, y_bot=-18.0, y_top=-1.85, half_z=2.4, nose_x=2.2)
    for z in (-86.0, 86.0):
        _add_catenary_portal(bm_steel, xl, xr, z, y_top=9.6)
    finish_bm_mesh("Norwalk_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh("Norwalk_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("Norwalk_Fender", bm_conc, m["conc"], root)
    finish_bm_mesh("Norwalk_Deck", bm_deck, m["deck"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_saugatuck_bascule_bridge(out_path: Path):
    """140 m 1905 Saugatuck River rolling-lift bascule bridge in Westport, CT (pastM 75918)."""
    reset_scene()
    root = make_group("Saugatuck_Bascule_Bridge")
    m = pnh_materials()
    bm_steel, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.90, -8.10
    seg_box(bm_deck, xr - 0.50, xl + 0.50, -2.05, -1.05, -70.0, 70.0, step=8.0)
    _add_truss_span(bm_steel, xl, xr, -70.0, -24.0, n_panels=4, top_y=10.2, hip_ends=True)
    _add_truss_span(bm_steel, xl, xr, 20.0, 70.0, n_panels=4, top_y=10.2, hip_ends=True)
    _add_truss_span(bm_steel, xl, xr, -8.0, 20.0, n_panels=3, top_y=9.8, hip_ends=False)
    for xt in (xl, xr):
        add_beam_between(bm_steel, (xt, -1.45, -24.0), (xt, 15.2, -18.5), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, -1.45, -8.0), (xt, 15.2, -12.5), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, 15.2, -18.5), (xt, 15.2, -12.5), 0.56, 0.56)
    box(bm_conc, xr - 0.3, xl + 0.3, 10.6, 15.0, -19.5, -11.5)
    for zp in (-68.0, -24.0, -8.0, 20.0, 68.0):
        add_cutwater_pier(bm_granite, xl, xr, zp, y_bot=-16.0, y_top=-1.85, half_z=2.3, nose_x=2.2)
    finish_bm_mesh("Saugatuck_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh("Saugatuck_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("Saugatuck_Counterweight", bm_conc, m["conc"], root)
    finish_bm_mesh("Saugatuck_Deck", bm_deck, m["deck"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_bridgeport_pequonnock_bridge(out_path: Path):
    """240 m Bridgeport Harbor / Pequonnock River elevated steel viaduct & lift span (pastM 94349)."""
    reset_scene()
    root = make_group("Bridgeport_Pequonnock_Bridge")
    m = pnh_materials()
    bm_steel, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 4.10, -8.30
    seg_box(bm_deck, xr - 0.55, xl + 0.55, -2.15, -1.05, -120.0, 120.0, step=8.0)
    # Central vertical-lift truss span [-30..+30] with twin steel lift towers
    _add_truss_span(bm_steel, xl, xr, -30.0, 30.0, n_panels=5, top_y=11.0, hip_ends=False)
    for zt in (-30.0, 30.0):
        for xt in (xl + 0.25, xr - 0.25):
            box(bm_steel, xt - 0.85, xt + 0.85, -1.8, 24.5, zt - 1.3, zt + 1.3)
        box(bm_steel, xr - 0.85, xl + 0.85, 22.8, 24.6, zt - 1.1, zt + 1.1)
        add_beam_between(bm_steel, (xr, 12.0, zt), (xl, 22.8, zt), 0.34, 0.34)
        add_beam_between(bm_steel, (xl, 12.0, zt), (xr, 22.8, zt), 0.34, 0.34)
        box(bm_conc, xr + 0.6, xl - 0.6, 17.5, 21.8, zt - 1.2, zt + 1.2)
    # Approach plate girders [-120..-30] and [+30..+120]
    for za, zb in ((-120.0, -30.0), (30.0, 120.0)):
        for xt in (xr - 0.30, XM, xl + 0.30):
            seg_box(bm_steel, xt - 0.32, xt + 0.32, -2.4, 1.25, za, zb, step=8.0)
    for zp in (-104.0, -72.0, -30.0, 30.0, 72.0, 104.0):
        add_cutwater_pier(bm_granite, xl, xr, zp, y_bot=-18.0, y_top=-1.85, half_z=2.8 if abs(zp) == 30 else 2.0, nose_x=2.4)
    for z in (-110.0, -64.0, 64.0, 110.0):
        _add_catenary_portal(bm_steel, xl, xr, z, y_top=9.5)
    finish_bm_mesh("Bridgeport_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh("Bridgeport_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("Bridgeport_Counterweight", bm_conc, m["conc"], root)
    finish_bm_mesh("Bridgeport_Deck", bm_deck, m["deck"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_milford_wepawaug_bridge(out_path: Path):
    """44 m dressed granite double-arch railroad bridge over the Wepawaug River (pastM 106817)."""
    reset_scene()
    root = make_group("Milford_Wepawaug_Bridge")
    m = pnh_materials()
    bm_granite, bm_conc, bm_deck, bm_steel = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.90, -8.10
    seg_box(bm_deck, xr - 0.5, xl + 0.5, -2.0, -1.05, -24.0, 24.0, step=6.0)
    for side_x in (xr - 1.2, xl + 0.2):
        box(bm_granite, side_x, side_x + 1.0, -1.05, 0.85, -24.0, 24.0)
        box(bm_conc, side_x - 0.12, side_x + 1.12, 0.85, 1.15, -24.2, 24.2)
    # Center pier & flanking arched spandrel walls
    box(bm_granite, xr - 1.4, xl + 1.4, -12.0, -1.05, -2.2, 2.2)
    for z_mid in (-12.5, 12.5):
        box(bm_granite, xr - 1.2, xl + 1.2, -5.0, -1.05, z_mid - 10.0, z_mid + 10.0)
    for za, zb in ((-28.0, -21.0), (21.0, 28.0)):
        box(bm_granite, xr - 2.4, xl + 2.4, -12.0, -1.05, za, zb)
    _add_catenary_portal(bm_steel, xl, xr, -18.0, y_top=8.8)
    _add_catenary_portal(bm_steel, xl, xr, 18.0, y_top=8.8)
    finish_bm_mesh("Wepawaug_Granite", bm_granite, m["granite"], root)
    finish_bm_mesh("Wepawaug_Coping", bm_conc, m["conc"], root)
    finish_bm_mesh("Wepawaug_Deck", bm_deck, m["deck"], root)
    finish_bm_mesh("Wepawaug_Catenary", bm_steel, m["steel"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_brick_depot(out_path: Path, name: str, length: float = 46.0, width: float = 14.0, height: float = 9.5, use_brown: bool = False):
    """Historic NYNH&H red-brick / brownstone commuter station depot with slate hip roof & track canopy."""
    reset_scene()
    root = make_group(name)
    m = pnh_materials()
    bm_wall, bm_slate, bm_conc, bm_steel, bm_wood = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    hl, hw = length * 0.5, width * 0.5
    # Grounded plinth extending to y = -2.5 m so nothing floats on sloped ground
    box(bm_conc, -hw - 0.6, hw + 0.6, -2.5, 0.8, -hl - 0.6, hl + 0.6)
    box(bm_wall, -hw, hw, 0.8, height, -hl, hl)
    # Stone stringcourse & cornice bands
    box(bm_conc, -hw - 0.25, hw + 0.25, 4.4, 4.85, -hl - 0.25, hl + 0.25)
    box(bm_conc, -hw - 0.45, hw + 0.45, height - 0.35, height + 0.35, -hl - 0.45, hl + 0.45)
    # Recessed window bays
    n_bays = max(4, int(length // 6.5))
    for i in range(n_bays):
        zc = -hl + (i + 0.5) * (length / n_bays)
        for sx in (-hw, hw):
            dx = -0.18 if sx < 0 else 0.18
            box(bm_steel, sx - 0.12 + dx * 0.2, sx + 0.12 + dx * 0.2, 2.0, 4.1, zc - 1.1, zc + 1.1)
            box(bm_steel, sx - 0.12 + dx * 0.2, sx + 0.12 + dx * 0.2, 5.4, 7.6, zc - 1.0, zc + 1.0)
    # Stepped slate hipped roof & central clock cupola
    box(bm_slate, -hw - 1.1, hw + 1.1, height + 0.35, height + 1.9, -hl - 1.1, hl + 1.1)
    box(bm_slate, -hw * 0.72, hw * 0.72, height + 1.9, height + 3.4, -hl * 0.78, hl * 0.78)
    box(bm_slate, -hw * 0.36, hw * 0.36, height + 3.4, height + 4.6, -hl * 0.52, hl * 0.52)
    box(bm_wood, -3.2, 3.2, height + 4.4, height + 8.0, -3.2, 3.2)
    box(bm_slate, -3.8, 3.8, height + 8.0, height + 9.2, -3.8, 3.8)
    box(bm_slate, -2.0, 2.0, height + 9.2, height + 11.4, -2.0, 2.0)
    # Trackside platform canopy
    box(bm_steel, hw, hw + 4.8, 3.8, 4.25, -hl - 4.0, hl + 4.0)
    for zc in (-hl, -hl * 0.5, 0.0, hl * 0.5, hl):
        box(bm_steel, hw + 3.9, hw + 4.3, -1.5, 3.8, zc - 0.2, zc + 0.2)
    finish_bm_mesh(f"{name}_Wall", bm_wall, m["brown"] if use_brown else m["brick"], root)
    finish_bm_mesh(f"{name}_Slate", bm_slate, m["slate"], root)
    finish_bm_mesh(f"{name}_Trim", bm_conc, m["conc"], root)
    finish_bm_mesh(f"{name}_Steel", bm_steel, m["steel"], root)
    finish_bm_mesh(f"{name}_Cupola", bm_wood, m["wood"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_ct_shoreline_boathouse(out_path: Path):
    """Long Island Sound cedar-clapboard boathouse, timber pier pilings & slate gable roof."""
    reset_scene()
    root = make_group("CT_Shoreline_Boathouse")
    m = pnh_materials()
    bm_wood, bm_slate, bm_conc, bm_riprap = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_riprap, -16.0, 16.0, -8.0, -1.2, -14.0, 14.0)
    box(bm_conc, -14.0, 14.0, -1.2, 0.4, -12.0, 12.0)
    box(bm_wood, -10.0, 10.0, 0.4, 6.2, -8.5, 8.5)
    box(bm_slate, -11.0, 11.0, 6.2, 7.6, -9.4, 9.4)
    box(bm_slate, -7.2, 7.2, 7.6, 9.2, -9.0, 9.0)
    box(bm_slate, -3.4, 3.4, 9.2, 10.6, -8.6, 8.6)
    # Pier pilings & wooden dock deck
    box(bm_wood, -14.0, 14.0, 0.1, 0.45, 11.0, 22.0)
    for px in (-12.0, -6.0, 0.0, 6.0, 12.0):
        for pz in (13.0, 17.5, 21.5):
            box(bm_conc, px - 0.3, px + 0.3, -8.0, 1.4, pz - 0.3, pz + 0.3)
    finish_bm_mesh("Boathouse_Wood", bm_wood, m["wood"], root)
    finish_bm_mesh("Boathouse_Slate", bm_slate, m["slate"], root)
    finish_bm_mesh("Boathouse_Conc", bm_conc, m["conc"], root)
    finish_bm_mesh("Boathouse_Riprap", bm_riprap, m["riprap"], root)
    export_glb(str(out_path), merge_by_material=False)


def build_fairfield_brick_mill(out_path: Path):
    """Historic Fairfield County red-brick mill complex with clerestory roof & tall smokestack."""
    reset_scene()
    root = make_group("Fairfield_Brick_Mill")
    m = pnh_materials()
    bm_brick, bm_slate, bm_conc, bm_steel = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_conc, -14.5, 14.5, -2.5, 0.6, -34.5, 34.5)
    box(bm_brick, -14.0, 14.0, 0.6, 15.8, -34.0, 34.0)
    box(bm_conc, -14.4, 14.4, 15.4, 16.2, -34.4, 34.4)
    box(bm_slate, -14.8, 14.8, 16.2, 17.6, -34.8, 34.8)
    box(bm_slate, -9.0, 9.0, 17.6, 19.6, -30.0, 30.0)
    box(bm_brick, -4.0, 4.0, 19.6, 21.8, -26.0, 26.0)
    for z in range(-28, 29, 8):
        for sx in (-14.0, 14.0):
            box(bm_steel, sx - 0.16, sx + 0.16, 2.2, 13.8, z - 1.6, z + 1.6)
    # Tall square-base tapered brick chimney
    box(bm_brick, 16.0, 21.0, -2.5, 10.0, -24.0, -19.0)
    box(bm_brick, 16.6, 20.4, 10.0, 26.0, -23.4, -19.6)
    box(bm_brick, 17.1, 19.9, 26.0, 36.0, -22.9, -20.1)
    box(bm_conc, 16.8, 20.2, 35.6, 36.8, -23.2, -19.8)
    finish_bm_mesh("Mill_Brick", bm_brick, m["brick"], root)
    finish_bm_mesh("Mill_Slate", bm_slate, m["slate"], root)
    finish_bm_mesh("Mill_Conc", bm_conc, m["conc"], root)
    finish_bm_mesh("Mill_Steel", bm_steel, m["steel"], root)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_hell_gate_bridge(out_dir / "hell-gate-bridge.raw.glb")
    build_devon_housatonic_bridge(out_dir / "devon-housatonic-bridge.raw.glb")
    build_bronx_river_bridge(out_dir / "bronx-river-bridge.raw.glb")
    build_cos_cob_bascule_bridge(out_dir / "cos-cob-bascule-bridge.raw.glb")
    build_norwalk_swing_bridge(out_dir / "norwalk-swing-bridge.raw.glb")
    build_saugatuck_bascule_bridge(out_dir / "saugatuck-bascule-bridge.raw.glb")
    build_bridgeport_pequonnock_bridge(out_dir / "bridgeport-pequonnock-bridge.raw.glb")
    build_milford_wepawaug_bridge(out_dir / "milford-wepawaug-bridge.raw.glb")
    build_brick_depot(out_dir / "new-rochelle-depot.raw.glb", "New_Rochelle_Depot", 42.0, 13.5, 9.0, use_brown=True)
    build_brick_depot(out_dir / "stamford-depot.raw.glb", "Stamford_Depot", 54.0, 15.0, 11.0, use_brown=False)
    build_ct_shoreline_boathouse(out_dir / "ct-shoreline-boathouse.raw.glb")
    build_fairfield_brick_mill(out_dir / "fairfield-brick-mill.raw.glb")


if __name__ == "__main__":
    main()
