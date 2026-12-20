"""
Chill Window 2.0 — Budapest-Keleti (`budapest-keleti`) Tier 1 Sculpted Hero Landmark (`budapest_keleti.py`).

Driven by `docs/landscape/stations/arch/budapest-keleti.arch.json`, OSM `relation/9906133`
(Gyula Rochlitz & János Feketeházy, 1884), `way/1512257035` (Baross tér 43 m Neo-Renaissance
Triumphal-Arch Headhouse), `way/1512257036` (180.7 m x 46.2 m x 31 m glazed iron barrel vault),
and symmetrical Thököly út / Kerepesi út pavilion wings (`way/1512257037..1512257046`).

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (South / Kerepesi út), +Y = up,
    +Z = forward (West, bearing 270.1° toward Baross tér dead-end terminus).
  - West-end dead-end terminus (`terminusEndZM = 30.5 m`, `foldAheadM = 32.0 m`):
      * Sculpted MÁV friction buffer stops at z = 30.5 m (2.2 m clear ahead of Car 01 nose!).
      * Broad stone-paved Keresztperon cross-concourse in z in [31.6, 64.4] under the vault.
      * Baross tér Triumphal-Arch Headhouse Facade at z in [64.3, 69.4] (36 m ahead of train!).
  - Even station (`platformSideInGame = -1`):
      * Track 1 at x = 0.00 m (kinematic envelope [-1.62, +1.62], y in [0.05, 5.80], z <= 30.0) 100% clear.
      * Track 2 at x = -8.76 m (kinematic envelope [-10.38, -7.14], y in [0.05, 5.80], z <= 30.0) 100% clear.
      * Track 3 (parked neighbor train) at x = -12.96 m — 100% clear inside the 46.2 m barrel vault!
      * Player boarding island Vágány 6/7 in [-7.08, -1.68]; window-seat island Vágány 7/8 in [+1.68, +9.80].
  - Platforms & furniture at exact PLATFORM_TOP_Y = 0.96 m; headhouse plinths plunge to y = -1.8 m.
  - Shared canonical PBR material names only (0 embedded textures, 11 draw calls <= 12 cap).
  - Tight multi-box `socket_exclude_*` replaces OSM station massing while preserving surrounding Budapest blocks.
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
    add_beam_between,
    add_buffer_stop,
    add_glass_windbreak,
    add_mansard_roof,
    add_mondaine_clock,
    add_open_canopy_run,
    add_platform_deck,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    add_underpass_kiosk,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)
from station_tier2 import _hex_to_linear_rgba  # noqa: E402

ARCH_PATH = os.path.abspath(
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'budapest-keleti.arch.json')
)

TERMINUS_END_Z = 30.5
VAULT_X0 = -19.8
VAULT_X1 = 26.4
VAULT_XC = 0.5 * (VAULT_X0 + VAULT_X1)  # +3.30 m
VAULT_HW = 0.5 * (VAULT_X1 - VAULT_X0)  # 23.10 m
VAULT_Z0 = -116.3
VAULT_Z1 = 64.4
VAULT_SPRING_Y = 13.2
VAULT_CROWN_Y = 30.8


def vault_arc_y(t):
    """Feketeházy catenary-elliptical barrel vault profile (t in [-1, 1], span 46.2 m, rise 17.6 m)."""
    u = max(-1.0, min(1.0, t))
    # Blended semi-ellipse + parabola matching Keleti's crisp steep haunches and high luminous crown
    semi = math.sqrt(max(0.0, 1.0 - u * u))
    para = 1.0 - u * u
    return VAULT_SPRING_Y + (VAULT_CROWN_Y - VAULT_SPRING_Y) * (0.62 * semi + 0.38 * para)


def add_keleti_barrel_vault(bm_iron, bm_slate, bm_glass, bm_lamp, bm_lime, bm_shade, bm_plinth, bm_win):
    """
    1884 János Feketeházy Single-Span Glazed Iron Barrel Vault (`way/1512257036`):
      - 46.2 m column-free span (`x in [-19.8, +26.4]`), 180.7 m length (`z in [-116.3, +64.4]`)
      - Springing at y = 13.2 m from Neo-Renaissance inner hall arcade walls, rising to 30.8 m crown
      - 15 open-web curved iron lattice arch ribs + longitudinal purlins + raised glazed ridge monitor (32.6 m)
      - East portal open-web iron & glass arched fanlight screen (`z = -116.3 m`, clear above y = 11.4 m!)
      - Suspended warm heritage hall chandeliers/luminaires above the platforms
    """
    # 1. Inner Hall Longitudinal Masonry Arcade Walls (north x = -19.8, south x = +26.4)
    #    Plunge to y = -1.8 m, support the barrel vault springing corbels at y = 13.2 m
    for wx, inward_sign in ((VAULT_X0, +1), (VAULT_X1, -1)):
        xa, xb = (wx - 1.2, wx) if inward_sign > 0 else (wx, wx + 1.2)
        add_quad_box(bm_plinth, xa, xb, -1.80, 4.60, VAULT_Z0, VAULT_Z1)
        add_quad_box(bm_lime, xa, xb, 4.60, VAULT_SPRING_Y + 0.55, VAULT_Z0, VAULT_Z1)
        # Projecting horizontal cornice & stone springing ledge inside the hall
        la, lb = sorted((wx, wx + inward_sign * 0.58))
        add_quad_box(bm_shade, la, lb, 6.20, 6.65, VAULT_Z0, VAULT_Z1)
        add_quad_box(bm_shade, la, lb, VAULT_SPRING_Y - 0.55, VAULT_SPRING_Y + 0.35, VAULT_Z0, VAULT_Z1)

    # Arched hall arcade & clerestory windows on both interior hall walls + truss springing pilasters
    truss_zs = [VAULT_Z0 + 0.5 + i * ((VAULT_Z1 - VAULT_Z0 - 1.5) / 14.0) for i in range(15)]
    for i, tz in enumerate(truss_zs):
        for wx, inward_sign in ((VAULT_X0, +1), (VAULT_X1, -1)):
            pa, pb = sorted((wx, wx + inward_sign * 0.65))
            add_quad_box(bm_shade, pa, pb, PLATFORM_TOP_Y, VAULT_SPRING_Y, tz - 0.55, tz + 0.55)
            # Stone corbel bracket under iron truss shoe
            ca, cb = sorted((wx, wx + inward_sign * 0.95))
            add_quad_box(bm_lime, ca, cb, VAULT_SPRING_Y - 1.20, VAULT_SPRING_Y, tz - 0.72, tz + 0.72)
        if i < len(truss_zs) - 1:
            zm = 0.5 * (truss_zs[i] + truss_zs[i + 1])
            for wx, inward_sign in ((VAULT_X0, +1), (VAULT_X1, -1)):
                # Ground-level concourse/arcade arch & upper clerestory arch strictly in front of wall
                add_arch_opening_strip(bm_shade, bm_win, 'x', wx, zm - 2.3, zm + 2.3, PLATFORM_TOP_Y + 0.3, 4.2, 2.1, 0.28, inward_sign, segs=4)
                add_arch_opening_strip(bm_shade, bm_win, 'x', wx, zm - 2.1, zm + 2.1, 7.2, 9.9, 1.9, 0.25, inward_sign, segs=4)

    # 2. 15 Monumental Single-Span Open-Web Iron Arch Trusses (Feketeházy lattice ribs!)
    segs = 14
    truss_depth = 1.65
    for idx, tz in enumerate(truss_zs):
        # Alternate slightly lighter interior web bracing on non-hero bays to stay lean in meshopt
        full_lattice = (idx in (0, 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14))
        prev_t = None
        prev_b = None
        for si in range(segs + 1):
            t = -1.0 + 2.0 * (si / segs)
            x = VAULT_XC + VAULT_HW * t
            yt = vault_arc_y(t)
            # Radial-inward lower chord offset so haunches stay deep & graceful
            yb = yt - truss_depth * (0.72 + 0.28 * (1.0 - t * t))
            pt_t = (x, yt, tz)
            pt_b = (x, yb, tz)
            if prev_t is not None:
                add_beam_between(bm_iron, prev_t, pt_t, 0.30, 0.30)
                add_beam_between(bm_iron, prev_b, pt_b, 0.26, 0.26)
                if full_lattice:
                    if si % 2 == 1:
                        add_beam_between(bm_iron, prev_b, pt_t, 0.14, 0.14)
                    else:
                        add_beam_between(bm_iron, prev_t, pt_b, 0.14, 0.14)
            if 0 < si < segs and (si % 2 == 0 or full_lattice):
                add_beam_between(bm_iron, pt_b, pt_t, 0.15, 0.15)
            prev_t = pt_t
            prev_b = pt_b

    # 3. Continuous Curved Barrel Vault Cladding (zinc/slate lower haunches + wide glazed skylight crown)
    roof_segs = 14
    skylight_frac = 0.56
    thick = 0.22
    for si in range(roof_segs):
        t0 = -1.0 + 2.0 * (si / roof_segs)
        t1 = -1.0 + 2.0 * ((si + 1) / roof_segs)
        tm = 0.5 * (t0 + t1)
        is_glass = abs(tm) <= skylight_frac
        target = bm_glass if is_glass else bm_slate
        xa, xb = VAULT_XC + VAULT_HW * t0, VAULT_XC + VAULT_HW * t1
        ya, yb = vault_arc_y(t0) + 0.16, vault_arc_y(t1) + 0.16

        p0 = target.verts.new((xa, ya, VAULT_Z0))
        p1 = target.verts.new((xb, yb, VAULT_Z0))
        p2 = target.verts.new((xb, yb, VAULT_Z1))
        p3 = target.verts.new((xa, ya, VAULT_Z1))
        target.faces.new((p0, p3, p2, p1))
        if not is_glass:
            q0 = target.verts.new((xa, ya - thick, VAULT_Z0))
            q1 = target.verts.new((xb, yb - thick, VAULT_Z0))
            q2 = target.verts.new((xb, yb - thick, VAULT_Z1))
            q3 = target.verts.new((xa, ya - thick, VAULT_Z1))
            target.faces.new((q0, q1, q2, q3))

        # Continuous longitudinal iron purlins along the barrel ribs
        if si in (1, 2, 3, 5, 7, 9, 11, 12, 13):
            add_beam_between(bm_iron, (xa, ya - 0.22, VAULT_Z0), (xa, ya - 0.22, VAULT_Z1), 0.20, 0.24)

    # Raised Glazed Ridge Ventilation Monitor Lantern (signature Keleti crown silhouette at y = 30.8..32.7 m!)
    mon_hw = 3.85
    y_m0 = VAULT_CROWN_Y + 0.08
    y_m1 = VAULT_CROWN_Y + 1.05
    y_m2 = VAULT_CROWN_Y + 1.95
    for side in (-1.0, 1.0):
        xs = VAULT_XC + side * mon_hw
        # Monitor side clerestory frame & glass
        add_beam_between(bm_iron, (xs, y_m0, VAULT_Z0), (xs, y_m0, VAULT_Z1), 0.18, 0.22)
        add_beam_between(bm_iron, (xs, y_m1, VAULT_Z0), (xs, y_m1, VAULT_Z1), 0.18, 0.22)
        # Sloped lantern roof glass
        v0 = bm_glass.verts.new((VAULT_XC, y_m2, VAULT_Z0))
        v1 = bm_glass.verts.new((xs, y_m1, VAULT_Z0))
        v2 = bm_glass.verts.new((xs, y_m1, VAULT_Z1))
        v3 = bm_glass.verts.new((VAULT_XC, y_m2, VAULT_Z1))
        bm_glass.faces.new((v0, v1, v2, v3) if side > 0 else (v0, v3, v2, v1))
        # Vertical side vent louver glass
        u0 = bm_glass.verts.new((xs, y_m0, VAULT_Z0))
        u1 = bm_glass.verts.new((xs, y_m1, VAULT_Z0))
        u2 = bm_glass.verts.new((xs, y_m1, VAULT_Z1))
        u3 = bm_glass.verts.new((xs, y_m0, VAULT_Z1))
        bm_glass.faces.new((u0, u1, u2, u3) if side > 0 else (u0, u3, u2, u1))
    add_beam_between(bm_iron, (VAULT_XC, y_m2, VAULT_Z0), (VAULT_XC, y_m2, VAULT_Z1), 0.22, 0.24)
    # Monitor transverse ribs aligned with main trusses
    for tz in truss_zs:
        add_beam_between(bm_iron, (VAULT_XC - mon_hw, y_m1, tz), (VAULT_XC, y_m2, tz), 0.14, 0.16)
        add_beam_between(bm_iron, (VAULT_XC + mon_hw, y_m1, tz), (VAULT_XC, y_m2, tz), 0.14, 0.16)

    # 4. Iconic East Open-Portal Glazed Iron Fanlight Screen (`z = -116.3 m`, facing approaching trains!)
    #    Clearance: bottom valance beam at y = 11.6 m -> massive clearance above 6.2 m train/catenary envelope!
    ze = VAULT_Z0
    add_beam_between(bm_iron, (VAULT_X0, VAULT_SPRING_Y, ze), (VAULT_X1, VAULT_SPRING_Y, ze), 0.42, 0.52)
    add_beam_between(bm_iron, (VAULT_X0, VAULT_SPRING_Y - 1.55, ze), (VAULT_X1, VAULT_SPRING_Y - 1.55, ze), 0.22, 0.28)
    # Horizontal transoms across the glazed gable
    for ty in (18.4, 24.2):
        # Solve horizontal chord at ty
        frac = max(0.0, (ty - VAULT_SPRING_Y) / (VAULT_CROWN_Y - VAULT_SPRING_Y))
        half_span = VAULT_HW * math.sqrt(max(0.0, 1.0 - frac * frac * 0.92))
        add_beam_between(bm_iron, (VAULT_XC - half_span, ty, ze), (VAULT_XC + half_span, ty, ze), 0.20, 0.22)
    fan_segs = 12
    for si in range(fan_segs):
        t0 = -1.0 + 2.0 * (si / fan_segs)
        t1 = -1.0 + 2.0 * ((si + 1) / fan_segs)
        xa, xb = VAULT_XC + VAULT_HW * t0, VAULT_XC + VAULT_HW * t1
        ya, yb = vault_arc_y(t0), vault_arc_y(t1)
        p0 = bm_glass.verts.new((xa, VAULT_SPRING_Y, ze))
        p1 = bm_glass.verts.new((xb, VAULT_SPRING_Y, ze))
        p2 = bm_glass.verts.new((xb, yb, ze))
        p3 = bm_glass.verts.new((xa, ya, ze))
        bm_glass.faces.new((p0, p1, p2, p3))
        if si > 0:
            add_beam_between(bm_iron, (xa, VAULT_SPRING_Y - 1.55, ze), (xa, ya, ze), 0.16, 0.18)

    # 5. Suspended Heritage Hall Luminaires over the four hall platforms (subtle tension cable up to vault)
    for lx in (-17.0, -4.38, 5.74, 22.2):
        t_lx = (lx - VAULT_XC) / VAULT_HW
        y_ceil = vault_arc_y(t_lx) - 1.2
        for lz in range(-106, 56, 18):
            add_quad_box(bm_iron, lx - 0.24, lx + 0.24, 7.65, 7.88, lz - 1.8, lz + 1.8)
            add_quad_box(bm_lamp, lx - 0.18, lx + 0.18, 7.50, 7.66, lz - 1.7, lz + 1.7)
            for dz in (-1.3, 1.3):
                add_quad_box(bm_iron, lx - 0.025, lx + 0.025, 7.88, y_ceil, lz + dz - 0.025, lz + dz + 0.025)


def build_baross_ter_headhouse_and_wings(bm_lime, bm_shade, bm_plinth, bm_slate, bm_iron, bm_win, bm_glass, bm_clock, uv_clock):
    """
    1884 Gyula Rochlitz Neo-Renaissance Headhouse & Flanking Pavilion Wings:
      - Baross tér Triumphal-Arch Main Facade (`way/1512257035`, z in [64.3, 69.5], x in [-19.8, +26.4], h = 42.8 m!):
          * Towering 23.6 m wide arched portal framing warm-lit radial fanlight glazing (visible from BOTH Baross tér & inside hall!)
          * Twin monumental rusticated piers with paired pilasters & James Watt / George Stephenson statue niches
          * Sculpted cornice (31.8 m), attic parapet (37.6 m) with Baross tér clock medallion, and Bezerédi allegorical crown (42.8 m)
          * Grand granite entrance steps & Baross tér forecourt apron (`z in [68.5, 82.0]`)
      - Symmetrical North (Thököly út) & South (Kerepesi út) Wings with 6 Mansard Pavilions (`way/1512257037..1512257046`)
    """
    plinth_y0 = -1.80
    plinth_y1 = 4.60

    # --- 1. Monumental Baross tér Triumphal-Arch Headhouse Facade (`z = 64.3 .. 69.4 m`) ---
    fz0, fz1 = 64.3, 69.4
    xc = VAULT_XC  # +3.30 m
    o_half = 11.8  # 23.6 m wide central triumphal arch opening!
    spring_y = 13.4
    crown_y = 25.8
    arch_rise = crown_y - spring_y

    # Twin monumental piers flanking the grand triumphal arch (`x = -19.8..-8.5` & `x = +15.1..+26.4`)
    pier_spans = ((VAULT_X0 - 0.4, xc - o_half), (xc + o_half, VAULT_X1 + 0.4))
    for px0, px1 in pier_spans:
        add_quad_box(bm_plinth, px0 - 0.35, px1 + 0.35, plinth_y0, 6.2, fz0 - 0.2, fz1 + 0.45)
        add_quad_box(bm_lime, px0, px1, 6.2, 31.8, fz0, fz1)
        # Horizontal Neo-Renaissance string courses wrapping each pier
        for by, bh, bo in ((6.2, 0.55, 0.55), (16.4, 0.50, 0.48), (26.6, 0.65, 0.58), (31.0, 1.05, 0.95)):
            add_quad_box(bm_shade, px0 - bo, px1 + bo, by, by + bh, fz0 - 0.35, fz1 + bo)
        # Paired Corinthian pilasters on front (+Z Baross tér) elevation
        for pil_x in (px0 + 1.35, px1 - 1.35):
            add_quad_box(bm_shade, pil_x - 0.72, pil_x + 0.72, 6.2, 31.0, fz1 - 0.1, fz1 + 0.92)
            add_quad_box(bm_plinth, pil_x - 0.96, pil_x + 0.96, 5.6, 6.4, fz1 - 0.1, fz1 + 1.15)
            add_quad_box(bm_lime, pil_x - 0.98, pil_x + 0.98, 30.2, 31.1, fz1 - 0.1, fz1 + 1.18)
        # Sculpted Recessed Statue Niche (James Watt on South Pier, George Stephenson on North Pier!)
        pmx = 0.5 * (px0 + px1)
        add_arch_opening_strip(bm_shade, bm_win, 'z', fz1, pmx - 2.1, pmx + 2.1, 7.6, 12.6, 1.95, 0.35, +1, segs=6)
        # Statue pedestal & iconic silhouette figure proudly framed in front of niche
        add_quad_box(bm_plinth, pmx - 1.15, pmx + 1.15, 6.5, 8.6, fz1 + 0.15, fz1 + 1.25)
        add_quad_box(bm_shade, pmx - 0.58, pmx + 0.58, 8.6, 11.4, fz1 + 0.30, fz1 + 1.05)
        add_quad_box(bm_shade, pmx - 0.34, pmx + 0.34, 11.4, 12.15, fz1 + 0.38, fz1 + 0.96)
        # Upper arched pier gallery window (`y = 18.2..24.8 m`)
        add_arch_opening_strip(bm_shade, bm_win, 'z', fz1, pmx - 1.85, pmx + 1.85, 18.2, 22.8, 1.75, 0.30, +1, segs=6)
        # Stepped pier turret finial crowns (`y = 31.8..36.2 m`)
        add_quad_box(bm_lime, px0 + 0.4, px1 - 0.4, 31.8, 34.8, fz0 + 0.3, fz1 + 0.3)
        add_quad_box(bm_shade, px0 + 0.1, px1 - 0.1, 34.6, 35.4, fz0 + 0.1, fz1 + 0.55)
        add_mansard_roof(bm_slate, px0 + 0.8, px1 - 0.8, fz0 + 0.5, fz1 + 0.1, 35.4, 37.8, inset_x=1.8, inset_z=1.4)

    # Smooth semicircular spandrel wall spanning the 23.6 m triumphal arch (`y_arch .. 31.8 m`)
    # Built as exact curved-bottom trapezoid wedges so zero stair-stepping appears inside the archivolt!
    arch_segs = 18
    for i in range(arch_segs):
        t0 = -1.0 + 2.0 * (i / arch_segs)
        t1 = -1.0 + 2.0 * ((i + 1) / arch_segs)
        xa, xb = xc + o_half * t0, xc + o_half * t1
        ya0 = spring_y + arch_rise * math.sqrt(max(0.0, 1.0 - t0 * t0))
        ya1 = spring_y + arch_rise * math.sqrt(max(0.0, 1.0 - t1 * t1))
        yt = 31.8
        z_a, z_b = fz0, fz1 + 0.25
        # 8 vertices of the tapered spandrel wedge (bottom follows exact arch curve ya0..ya1)
        vb = [
            bm_lime.verts.new((xa, ya0, z_a)),
            bm_lime.verts.new((xb, ya1, z_a)),
            bm_lime.verts.new((xb, ya1, z_b)),
            bm_lime.verts.new((xa, ya0, z_b)),
            bm_lime.verts.new((xa, yt, z_a)),
            bm_lime.verts.new((xb, yt, z_a)),
            bm_lime.verts.new((xb, yt, z_b)),
            bm_lime.verts.new((xa, yt, z_b)),
        ]
        bm_lime.faces.new((vb[0], vb[1], vb[2], vb[3]))  # intrados soffit
        bm_lime.faces.new((vb[4], vb[7], vb[6], vb[5]))  # top
        bm_lime.faces.new((vb[0], vb[4], vb[5], vb[1]))  # -Z hall face
        bm_lime.faces.new((vb[3], vb[2], vb[6], vb[7]))  # +Z Baross ter face
        # Projecting carved limestone archivolt hood ring on both front (+Z) & hall (-Z) faces
        a0 = math.pi * (i / arch_segs)
        a1 = math.pi * ((i + 1) / arch_segs)
        p0_f = (xc - math.cos(a0) * (o_half + 0.35), spring_y + math.sin(a0) * (arch_rise + 0.35), fz1 + 0.52)
        p1_f = (xc - math.cos(a1) * (o_half + 0.35), spring_y + math.sin(a1) * (arch_rise + 0.35), fz1 + 0.52)
        add_beam_between(bm_shade, p0_f, p1_f, 0.72, 0.78)
        p0_b = (p0_f[0], p0_f[1], fz0 - 0.35)
        p1_b = (p1_f[0], p1_f[1], fz0 - 0.35)
        add_beam_between(bm_shade, p0_b, p1_b, 0.55, 0.58)

    # Central Entablature, Sculpted Attic Parapet (`31.8..37.6 m`) & 43 m Allegorical Crown Pediment!
    add_quad_box(bm_shade, VAULT_X0 - 1.2, VAULT_X1 + 1.2, 31.0, 32.3, fz0 - 0.4, fz1 + 1.35)
    add_quad_box(bm_lime, xc - 13.8, xc + 13.8, 32.3, 37.6, fz0 + 0.2, fz1 + 0.75)
    add_quad_box(bm_shade, xc - 14.2, xc + 14.2, 37.2, 38.2, fz0, fz1 + 1.15)
    # Bezerédi allegorical crowning sculpture plinth & triumphant central crest (`38.2..42.8 m`)
    add_quad_box(bm_lime, xc - 6.8, xc + 6.8, 38.2, 40.6, fz0 + 0.8, fz1 + 0.65)
    add_quad_box(bm_shade, xc - 7.3, xc + 7.3, 40.4, 41.0, fz0 + 0.6, fz1 + 0.90)
    add_quad_box(bm_shade, xc - 3.6, xc + 3.6, 41.0, 42.8, fz0 + 1.2, fz1 + 0.55)
    # Flanking ornamental urn/scroll finials along the Baross tér parapet
    for fx in (xc - 11.5, xc - 8.2, xc + 8.2, xc + 11.5):
        add_quad_box(bm_shade, fx - 0.75, fx + 0.75, 38.2, 40.2, fz1 - 0.6, fz1 + 0.75)

    # Recessed Warm-Lit Grand Arch Glazing (proud of backing screen on BOTH Baross tér & interior hall sides!)
    # Lower 3-bay limestone entrance loggia arcade (`y = 0..7.2 m`) separating the hall from Baross tér
    add_quad_box(bm_plinth, xc - o_half, xc + o_half, plinth_y0, 0.4, fz0, fz1)
    for col_x in (xc - 4.2, xc + 4.2):
        add_quad_box(bm_lime, col_x - 1.15, col_x + 1.15, 0.2, 7.6, fz0 + 0.2, fz1 - 0.2)
    add_quad_box(bm_shade, xc - o_half, xc + o_half, 7.2, 8.2, fz0 - 0.2, fz1 + 0.35)
    # Warm-lit lower portal doors + soaring arched window wall (`y = 0.3..25.5 m`)
    gz_mid = 0.5 * (fz0 + fz1)
    add_quad_box(bm_win, xc - o_half + 0.3, xc + o_half - 0.3, 0.3, 13.8, gz_mid - 0.25, gz_mid + 0.25)
    # Curved fanlight glazing panels strictly matching arch crown so zero square glow pokes above arch!
    for i in range(10):
        t0 = -0.96 + 1.92 * (i / 10)
        t1 = -0.96 + 1.92 * ((i + 1) / 10)
        xa, xb = xc + o_half * t0, xc + o_half * t1
        ya = spring_y + (arch_rise - 0.3) * math.sqrt(max(0.0, 1.0 - t0 * t0))
        yb = spring_y + (arch_rise - 0.3) * math.sqrt(max(0.0, 1.0 - t1 * t1))
        for z_off, flip in ((0.26, False), (-0.26, True)):
            v0 = bm_win.verts.new((xa, spring_y - 0.2, gz_mid + z_off))
            v1 = bm_win.verts.new((xb, spring_y - 0.2, gz_mid + z_off))
            v2 = bm_win.verts.new((xb, yb, gz_mid + z_off))
            v3 = bm_win.verts.new((xa, ya, gz_mid + z_off))
            bm_win.faces.new((v0, v1, v2, v3) if not flip else (v0, v3, v2, v1))
    # Ornate iron mullions & radial fanlight ribs framing the giant triumphal arch glazing (both sides)
    for mx in (xc - 8.4, xc - 4.2, xc, xc + 4.2, xc + 8.4):
        t_m = (mx - xc) / o_half
        y_top = spring_y + arch_rise * math.sqrt(max(0.0, 1.0 - t_m * t_m))
        add_quad_box(bm_iron, mx - 0.16, mx + 0.16, 0.3, y_top, gz_mid - 0.42, gz_mid + 0.42)
    for my in (4.5, 10.6, 13.4, 17.6, 21.8):
        if my <= spring_y:
            hw_m = o_half
        else:
            frac = (my - spring_y) / arch_rise
            hw_m = o_half * math.sqrt(max(0.0, 1.0 - frac * frac))
        add_quad_box(bm_iron, xc - hw_m, xc + hw_m, my - 0.16, my + 0.16, gz_mid - 0.42, gz_mid + 0.42)
    # Radial rose mullions radiating from arch center `(xc, spring_y)`
    for ri in range(1, 8):
        ang = math.pi * (ri / 8.0)
        p_out = (xc - math.cos(ang) * (o_half - 0.2), spring_y + math.sin(ang) * (arch_rise - 0.2), gz_mid)
        add_beam_between(bm_iron, (xc, spring_y, gz_mid), p_out, 0.16, 0.48)

    # Baross tér Exterior Attic Clock (`+Z` face visible via rod_top_y <= y+r_outer) & Interior Monumental Hall Clock (`-Z`)!
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, xc, 34.8, fz1 + 0.92, radius=1.65, rod_top_y=34.8, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, xc, 10.2, fz0 - 0.32, radius=1.35, rod_top_y=None, facing='z')

    # --- 2. Symmetrical North (Thököly út) & South (Kerepesi út) Neo-Renaissance Wings ---
    # Exact OSM footprints (`way/1512257037..1512257046`)
    pavilions = [
        # (x0, x1, z0, z1, ext_x_side, has_west_front, has_east_front)
        (-45.7, -19.8, 46.2, 64.4, -1, True, False),    # NW Corner Pavilion (Baross tér / Thököly út)
        (26.4, 51.0, 46.1, 64.3, +1, True, False),      # SW Corner Pavilion (Baross tér / Kerepesi út)
        (-52.2, -19.8, -42.8, -12.4, -1, False, False), # North-Center Arrival Pavilion (Érkezési oldal)
        (26.4, 48.6, -42.9, -12.5, +1, False, False),   # South-Center Departure & Royal Pavilion (Királyi Váró)
        (-45.3, -19.8, -116.2, -98.3, -1, False, True), # NE Corner Pavilion
        (26.4, 51.3, -116.3, -98.4, +1, False, True),   # SE Corner Pavilion
    ]
    for px0, px1, pz0, pz1, x_sign, has_west, has_east in pavilions:
        add_quad_box(bm_plinth, px0 - 0.30, px1 + 0.30, plinth_y0, plinth_y1, pz0 - 0.30, pz1 + 0.30)
        add_quad_box(bm_lime, px0, px1, plinth_y1, 15.6, pz0, pz1)
        # Classical cornice & belt courses
        for by, bh, bo in ((4.6, 0.42, 0.42), (10.2, 0.38, 0.36), (15.0, 0.72, 0.65)):
            add_quad_box(bm_shade, px0 - bo, px1 + bo, by, by + bh, pz0 - bo, pz1 + bo)
        add_mansard_roof(bm_slate, px0 - 0.15, px1 + 0.15, pz0 - 0.15, pz1 + 0.15, 15.6, 19.6, inset_x=3.2, inset_z=3.0)
        # Decorative iron roof cresting
        cx_p, cz_p = 0.5 * (px0 + px1), 0.5 * (pz0 + pz1)
        add_quad_box(bm_iron, cx_p - 2.4, cx_p + 2.4, 19.5, 20.1, cz_p - 2.0, cz_p + 2.0)

        # Arched windows along outer long facade (Thököly út / Kerepesi út)
        outer_x = px0 if x_sign < 0 else px1
        zc = pz0 + 4.5
        while zc <= pz1 - 4.0:
            add_arch_opening_strip(bm_shade, bm_win, 'x', outer_x, zc - 1.5, zc + 1.5, 0.6, 3.3, 1.4, 0.25, x_sign, segs=4)
            add_arch_opening_strip(bm_shade, bm_win, 'x', outer_x, zc - 1.4, zc + 1.4, 6.2, 8.5, 1.3, 0.25, x_sign, segs=4)
            add_arch_opening_strip(bm_shade, bm_win, 'x', outer_x, zc - 1.2, zc + 1.2, 11.4, 13.0, 1.1, 0.22, x_sign, segs=4)
            zc += 6.6

        # Baross tér front (+Z) or East front (-Z) arched fenestration on corner pavilions
        if has_west:
            xc_w = px0 + 4.8
            while xc_w <= px1 - 4.0:
                add_arch_opening_strip(bm_shade, bm_win, 'z', pz1, xc_w - 1.5, xc_w + 1.5, 0.6, 3.3, 1.4, 0.28, +1, segs=4)
                add_arch_opening_strip(bm_shade, bm_win, 'z', pz1, xc_w - 1.4, xc_w + 1.4, 6.2, 8.6, 1.3, 0.28, +1, segs=4)
                add_arch_opening_strip(bm_shade, bm_win, 'z', pz1, xc_w - 1.2, xc_w + 1.2, 11.4, 13.0, 1.1, 0.24, +1, segs=4)
                xc_w += 6.6
        if has_east:
            xc_e = px0 + 4.8
            while xc_e <= px1 - 4.0:
                add_arch_opening_strip(bm_shade, bm_win, 'z', pz0, xc_e - 1.5, xc_e + 1.5, 0.6, 3.3, 1.4, 0.26, -1, segs=4)
                add_arch_opening_strip(bm_shade, bm_win, 'z', pz0, xc_e - 1.3, xc_e + 1.3, 6.4, 8.8, 1.2, 0.26, -1, segs=4)
                xc_e += 6.8

    # Connecting Two-Storey Wing Galleries (`way/1512257043..1512257046`, eave 10.6 m, hipped ridge 13.0 m)
    galleries = [
        (-45.4, -19.8, -12.5, 46.2, -1),  # North-West Gallery (Thököly út)
        (-45.4, -19.8, -98.4, -42.8, -1), # North-East Gallery (Thököly út)
        (26.4, 40.9, -12.6, 46.1, +1),   # South-West Gallery (Kerepesi út)
        (26.4, 41.0, -98.5, -42.9, +1),  # South-East Gallery (Kerepesi út)
    ]
    for gx0, gx1, gz0, gz1, x_sign in galleries:
        add_quad_box(bm_plinth, gx0 - 0.25, gx1 + 0.25, plinth_y0, plinth_y1, gz0, gz1)
        add_quad_box(bm_lime, gx0, gx1, plinth_y1, 10.6, gz0, gz1)
        add_quad_box(bm_shade, gx0 - 0.45, gx1 + 0.45, 10.1, 10.7, gz0, gz1)
        add_mansard_roof(bm_slate, gx0 - 0.1, gx1 + 0.1, gz0, gz1, 10.6, 13.0, inset_x=2.6, inset_z=1.5)
        outer_x = gx0 if x_sign < 0 else gx1
        zc = gz0 + 6.5
        while zc <= gz1 - 6.0:
            add_arch_opening_strip(bm_shade, bm_win, 'x', outer_x, zc - 1.5, zc + 1.5, 0.6, 3.2, 1.4, 0.24, x_sign, segs=4)
            add_arch_opening_strip(bm_shade, bm_win, 'x', outer_x, zc - 1.35, zc + 1.35, 5.8, 8.0, 1.25, 0.24, x_sign, segs=4)
            zc += 8.6

    # --- 3. Baross tér Grand Granite Steps & Forecourt Apron (`z = 68.4 .. 82.0 m`) ---
    add_quad_box(bm_plinth, -48.0, 52.0, -1.20, -0.22, 68.4, 82.0)
    # Broad stepped entrance terrace leading into the Baross tér Triumphal Arch loggia
    add_quad_box(bm_shade, xc - 15.5, xc + 15.5, -0.22, 0.14, 68.4, 74.8)
    add_quad_box(bm_shade, xc - 13.5, xc + 13.5, 0.14, 0.46, 68.4, 72.2)

    # Subtle east glass service awning on NE wing (`way/712547984`, z in [-134, -116.2], x in [-45.2, -19.8])
    add_quad_box(bm_iron, -45.2, -19.8, 6.2, 6.5, -134.0, -116.2)
    add_quad_box(bm_glass, -44.8, -20.2, 6.5, 6.58, -133.6, -116.4)


def build_platforms_canopies_and_buffers(arch, bm_asphalt, bm_stone, bm_tactile, bm_iron, bm_glass, bm_lamp):
    """
    Budapest-Keleti dark poured-asphalt & granite-coping terminus platforms (PLATFORM_TOP_Y = 0.96 m),
    grand stone-paved Keresztperon cross-concourse (`z in [31.6, 64.4]`), east open-platform glass/iron
    canopies beyond the 1884 barrel vault (`z in [-252, -116.3]`), and heavy MÁV friction buffer stops
    aligned at `TERMINUS_END_Z = 30.5 m`!
    """
    for p in arch['platforms']:
        add_platform_deck(
            bm_asphalt,
            bm_stone,
            bm_tactile,
            float(p['leftMin']),
            float(p['leftMax']),
            float(p['alongMin']),
            float(p['alongMax']),
            coping_edges=tuple(p.get('copingEdges', ('neg', 'pos'))),
            ramp_z0=True,
        )

    # Grand Keresztperon Cross-Platform Concourse inside the western end of the 31 m vault (`z = 31.6 .. 64.4 m`)
    # Strictly past TERMINUS_END_Z = 30.5 m so zero trains ever touch it!
    add_quad_box(bm_stone, VAULT_X0 + 0.1, VAULT_X1 - 0.1, -0.65, PLATFORM_TOP_Y - 0.04, 31.6, 64.4)
    add_quad_box(bm_asphalt, VAULT_X0 + 0.2, VAULT_X1 - 0.2, PLATFORM_TOP_Y - 0.045, PLATFORM_TOP_Y, 31.6, 64.4)
    # Crisp tactile warning strip along the buffer head edge of the Keresztperon
    add_quad_box(bm_tactile, VAULT_X0 + 0.6, VAULT_X1 - 0.6, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.012, 31.85, 32.15)

    # East Open-Platform Glass & Iron Canopies extending eastward past the barrel vault (`z in [-252, -116.3]`)
    add_open_canopy_run(bm_iron, bm_glass, bm_lamp, -4.38, -6.55, -2.20, -252.0, VAULT_Z0, pitch=16.0)
    add_open_canopy_run(bm_iron, bm_glass, bm_lamp, 5.74, 2.35, 9.10, -252.0, VAULT_Z0, pitch=16.0)
    add_open_canopy_run(bm_iron, bm_glass, bm_lamp, -17.07, -19.10, -15.05, -238.0, VAULT_Z0, pitch=18.0)
    add_open_canopy_run(bm_iron, bm_glass, bm_lamp, 22.25, 18.90, 25.60, -232.0, VAULT_Z0, pitch=18.0)

    # Heavy Friction Buffer Stops strictly aligned at `TERMINUS_END_Z = 30.5 m`!
    # Active Tracks 1 (0.0), 2 (-8.76), 3 (-12.96) + visual south hall tracks (+12.10, +16.30)
    for tx in (0.0, -8.76, -12.96, 12.10, 16.30):
        add_buffer_stop(bm_iron, bm_tactile, tx, TERMINUS_END_Z)


def add_platform_sign_gantry(bm_sign, uv_sign, bm_iron, x, z, width=2.45, height=0.60, facing='x', y_sign=None):
    """
    Mount a double-sided MÁV platform sign cleanly on a slim freestanding dark-iron portal post
    grounded at exact PLATFORM_TOP_Y = 0.96 m (authentic inside Keleti's 31 m high barrel vault —
    zero 25-meter spaghetti suspension rods!).
    """
    if y_sign is None:
        y_sign = 2.82 if facing == 'x' else 3.95
    y_top = y_sign + height * 0.5 + 0.14
    add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, x, y_sign, z, width=width, height=height, rod_top_y=y_top, facing=facing)
    # Slim twin stanchion legs dropping strictly to PLATFORM_TOP_Y = 0.96 m
    span = width * 0.44
    if facing == 'x':
        add_quad_box(bm_iron, x - 0.05, x + 0.05, y_top - 0.04, y_top + 0.06, z - span - 0.08, z + span + 0.08)
        for dz in (-span, span):
            add_quad_box(bm_iron, x - 0.05, x + 0.05, PLATFORM_TOP_Y, y_top, z + dz - 0.05, z + dz + 0.05)
    else:
        add_quad_box(bm_iron, x - span - 0.08, x + span + 0.08, y_top - 0.04, y_top + 0.06, z - 0.05, z + 0.05)
        for dx in (-span, span):
            add_quad_box(bm_iron, x + dx - 0.05, x + dx + 0.05, PLATFORM_TOP_Y, y_top, z - 0.05, z + 0.05)


def add_platform_clock_post(bm_clock, uv_clock, bm_iron, x, z, radius=0.46, facing='z', y_clk=3.82):
    """Mount a double-sided circular station clock on a slim heritage iron pedestal post at exact PLATFORM_TOP_Y."""
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y_clk, z, radius=radius, rod_top_y=y_clk + radius + 0.10, facing=facing)
    add_quad_box(bm_iron, x - 0.06, x + 0.06, PLATFORM_TOP_Y, y_clk - radius, z - 0.06, z + 0.06)


def build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    """
    Budapest-Keleti dark-iron slatted benches, glazed waiting windbreaks, M2/M4 Metro underpass stair
    kiosks, and authentic MÁV Signal-Blue / White / Yellow platform signs & clocks.
    ALL resting furniture inside `bm_furn_iron` starts at exact PLATFORM_TOP_Y = 0.960 m!
    """
    circ = arch.get('circulation', {})

    # 1. Underpass Stair Kiosks (`M2/M4 Aluljáró`)
    for k in circ.get('underpassKiosks', []):
        add_underpass_kiosk(
            bm_furn_iron,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.6)),
            length_z=float(k.get('lengthZ', 10.0)),
        )

    # 2. Glazed Platform Waiting Windbreaks (outside the vault & mid-hall)
    for wz in (-188.0, -104.0):
        add_glass_windbreak(bm_furn_iron, bm_glass, 5.74, wz, length_z=5.6, width_x=1.55)
    for wz in (-180.0, -124.0):
        add_glass_windbreak(bm_furn_iron, bm_glass, -4.38, wz, length_z=5.2, width_x=1.35)

    # 3. Dark-Iron Slatted Platform Benches (Vágány 7/8 window-side `+X`, Vágány 6/7 boarding `-X`, Vágány 5 & 9/10)
    for bz in (-214.0, -132.0, -82.0, -34.0, -10.0, 8.0, 22.0):
        add_slatted_bench(bm_furn_iron, 5.74, bz, yaw_deg=0.0)
    for bz in (-210.0, -148.0, -96.0, -44.0, -16.0, 12.0, 22.0):
        add_slatted_bench(bm_furn_iron, -4.38, bz, yaw_deg=0.0)
    for bz in (-120.0, -40.0, 10.0):
        add_slatted_bench(bm_furn_iron, -17.07, bz, yaw_deg=0.0)
        add_slatted_bench(bm_furn_iron, 22.25, bz, yaw_deg=0.0)

    # 4. Authentic MÁV Hanging & Portal Platform Signs (window-facing + platform-axis!)
    #    Window-facing (`facing='x'`) on Vágány 7/8 (+X) at z = -16.5, -2.4, 15.5 -> framed 100% uncropped in Car 01/02 window!
    for sz in (-88.0, -16.5, -2.4, 15.5):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, 4.45, sz, width=2.45, height=0.58, facing='x', y_sign=2.80)
    #    Cross-platform (`facing='z'`) signs readable walking down Vágány 7/8 (+X) and Vágány 6/7 (-X)
    for sz in (-38.0, 9.5, 25.5):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, 5.95, sz, width=2.55, height=0.62, facing='z')
    for sz in (-32.0, 4.0, 24.0):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, -4.38, sz, width=2.30, height=0.58, facing='z')
    #    Under east open canopies (`z < -116.3`), snap strictly to mid-bay (`z = -160, -208`, posts at `-168, -152, -216, -200`!)
    for sz in (-160.0, -208.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.74, 3.85, sz, width=2.45, height=0.60, rod_top_y=5.31, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 3.85, sz, width=2.25, height=0.58, rod_top_y=5.31, facing='z')

    # 5. Double-Sided Platform Station Clocks (pedestal-mounted inside the 31 m vault, clear of signs & uncropped in window!)
    add_platform_clock_post(bm_clock, uv_clock, bm_furn_iron, 4.25, -7.2, radius=0.42, facing='x', y_clk=2.92)
    add_platform_clock_post(bm_clock, uv_clock, bm_furn_iron, 5.10, 20.5, radius=0.46, facing='z', y_clk=3.82)
    add_platform_clock_post(bm_clock, uv_clock, bm_furn_iron, -3.75, 14.5, radius=0.45, facing='z', y_clk=3.82)


def create_sockets(root, arch):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Signage sockets (MÁV-START)
    make_socket('socket_sign_0', (4.35, 3.12, 0.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_station_sign'})
    make_socket('socket_sign_1', (4.35, 3.12, 16.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_station_sign'})
    make_socket('socket_sign_2', (-4.38, 3.95, 4.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_platform_sign'})

    # Clock sockets
    make_socket('socket_clock_0', (3.65, 3.82, -8.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_clock'})
    make_socket('socket_clock_1', (-3.75, 3.82, 14.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_clock'})

    # Departure board socket on Keresztperon cross-concourse
    make_socket('socket_departure_board_0', (VAULT_XC, 5.20, 34.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'mav_departure'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.40, 5.20, 4.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (-4.38, 5.20, -12.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    # 3 visible outside Car 01/02 left window (+X Vágány 7/8) + 1 on boarding island (-X Vágány 6/7)
    make_socket('socket_traveler_0', (3.55, PLATFORM_TOP_Y, -13.0), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.15, PLATFORM_TOP_Y, 4.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.75, PLATFORM_TOP_Y, 19.0), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-3.45, PLATFORM_TOP_Y, -6.5), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (replaces OSM station massing while preserving Baross tér & Kerepesi út blocks!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_budapest_keleti(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('BudapestKeleti_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 11 draw calls total (<= 12 CI cap, 0 embedded textures!)
    bm_lime = bmesh.new()      # Warm Hungarian Neo-Renaissance limestone
    bm_shade = bmesh.new()     # Deeper warm ochre pilasters, cornices, archivolts & steps
    bm_plinth = bmesh.new()    # Dressed granite plinths, coping & Baross tér forecourt paving
    bm_asphalt = bmesh.new()   # Dark poured-asphalt platform decks
    bm_slate = bmesh.new()     # Barrel vault zinc/slate lower haunches & wing mansard roofs
    bm_iron = bmesh.new()      # Open-web barrel vault iron lattice trusses, east canopies, buffers
    bm_glass = bmesh.new()     # Vault ridge skylight, east fanlight, canopy & kiosk glazing
    bm_win = bmesh.new()       # Warm-lit triumphal arch & Neo-Renaissance facade windows
    bm_lamp = bmesh.new()      # Suspended hall & canopy luminaires + kiosk light cores
    bm_tactile = bmesh.new()   # Crisp white tactile edge strips & buffer stripes

    # Detail furniture & live CanvasTexture meshes (strictly minY == 0.960 m for furniture!)
    bm_furn_iron = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    add_keleti_barrel_vault(bm_iron, bm_slate, bm_glass, bm_lamp, bm_lime, bm_shade, bm_plinth, bm_win)
    build_baross_ter_headhouse_and_wings(bm_lime, bm_shade, bm_plinth, bm_slate, bm_iron, bm_win, bm_glass, bm_clock, uv_clock)
    build_platforms_canopies_and_buffers(arch, bm_asphalt, bm_plinth, bm_tactile, bm_iron, bm_glass, bm_lamp)
    build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron)

    # Merge limestone, ochre trim & granite plinths/coping into ONE vertex-colored sandstone_warm mesh!
    pal = arch['headhouse']['palette']
    bm_masonry = merge_bmeshes_with_colors([
        (bm_lime, _hex_to_linear_rgba(pal['limestonePrimaryHex'], (0.86, 0.78, 0.62, 1.0))),
        (bm_shade, _hex_to_linear_rgba(pal['limestoneWarmShadeHex'], (0.72, 0.63, 0.48, 1.0))),
        (bm_plinth, _hex_to_linear_rgba(pal['granitePlinthHex'], (0.46, 0.44, 0.40, 1.0))),
    ])

    # Finalize structural meshes (8 draw calls)
    finish_bm_mesh('headhouse_and_plinth_stone', bm_masonry, mats['sandstone_warm'], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('vault_haunches_and_wings_slate', bm_slate, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('vault_trusses_and_canopies_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('vault_skylights_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_arched_windows_glow', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('hall_and_canopy_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 11 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('mav_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('mav_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'budapest-keleti.hero.glb'))
    build_budapest_keleti(out)
