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
    mat_red = make_pbr_material("HGB_HellGateRed", "#a5685d", roughness=0.64, metallic=0.31, double_sided=True)
    mat_dark = make_pbr_material("HGB_SteelDark", "#3a3635", roughness=0.64, metallic=0.52)
    mat_granite = make_pbr_material("HGB_Granite", "#aba396", roughness=0.86)
    mat_trim = make_pbr_material("HGB_GraniteTrim", "#c4bcb0", roughness=0.82)
    mat_deck = make_pbr_material("HGB_Deck", "#494642", roughness=0.90)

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
    mat_steel = make_pbr_material("DHB_Steel", "#3d454d", roughness=0.58, metallic=0.52)
    mat_granite = make_pbr_material("DHB_Granite", "#8f897e", roughness=0.87)
    mat_conc = make_pbr_material("DHB_Concrete", "#a59f94", roughness=0.85)
    mat_deck = make_pbr_material("DHB_Deck", "#494540", roughness=0.90)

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


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_hell_gate_bridge(out_dir / "hell-gate-bridge.raw.glb")
    build_devon_housatonic_bridge(out_dir / "devon-housatonic-bridge.raw.glb")


if __name__ == "__main__":
    main()
