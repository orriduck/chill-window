"""
Chill Window 2.0 — Wien Hauptbahnhof (`wien-hbf`) Tier 1 Sculpted Hero Landmark (`wien_hbf.py`).

Driven by `docs/landscape/stations/arch/wien-hbf.arch.json`, OSM `way/423692233` (Wien Hauptbahnhof),
the 14 monumental OSM Rautendach diamond shells (`way/1027693364..1028368571`), the staggered eastern
platform diamond prows (`way/1029344096..1277681833`), and Theo Hotz Partner Architekten's 2014 design.

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (NNE / Südtiroler Platz / Wiedner Gürtel), +Y = up,
    +Z = forward (ESE, bearing 103.9° toward Ostbahn / Győr).
  - Even station (`platformSideInGame = -1`):
      * Track 1 at x = 0.00 m (kinematic envelope x in [-1.62, +1.62], y in [0.05, 5.80]) 100% clear.
      * Track 2 at x = -8.76 m (kinematic envelope x in [-10.38, -7.14], y in [0.05, 5.80]) 100% clear.
      * Player island platform Bahnsteig 7/8 in [-7.08, -1.68] terminates within [-292, +48] m
        (clear of Track 2's S-curve past -310 m and +55 m).
      * Window-side island platform Bahnsteig 5/6 in [+1.68, +7.40] sits directly outside Car 01/02's
        left (+X) window with crisp ÖBB hanging signs, clocks, shelters, kiosks, and animated travelers.
  - Platform decks & furniture at exact PLATFORM_TOP_Y = 0.96 m; headhouse plinths plunge to y = -1.8 m.
  - Shared canonical PBR material names only (0 embedded textures, 11 draw calls <= 12 cap).
  - Tight multi-box `socket_exclude_*` preserves surrounding Vienna skyline towers (Erste Campus, QBC, ÖBB HQ).
"""

import json
import math
import os
import sys
import bmesh
from mathutils import Vector

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_beam_between,
    add_mondaine_clock,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)
from station_tier2 import (  # noqa: E402
    _hex_to_linear_rgba,
    add_tier2_elevator_kiosk,
    add_tier2_platform_deck,
    add_tier2_waiting_booth,
)

ARCH_PATH = os.path.abspath(
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'wien-hbf.arch.json')
)


def _add_face_oriented(bm, pts, ref_dir):
    """Create a tri/quad face in glTF space guaranteed to wind outward along ref_dir."""
    if len(pts) < 3:
        return None
    p0, p1, p2 = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    n = (p1 - p0).cross(p2 - p0)
    if n.length_squared < 1e-10:
        return None
    ordered = list(pts) if n.dot(Vector(ref_dir)) >= 0.0 else list(reversed(pts))
    verts = [bm.verts.new(p) for p in ordered]
    try:
        return bm.faces.new(verts)
    except ValueError:
        return None


def add_rautendach_vpier(bm_steel, bm_plinth, x, z, y_top, arm_dz=3.0, arm_dx=0.0):
    """
    Sculpted Viennese brushed-steel V-pier grounded cleanly on an island platform at PLATFORM_TOP_Y.
    Branches longitudinally (+-arm_dz) and/or transversely (+-arm_dx) into the diamond roof spine.
    """
    y0 = PLATFORM_TOP_Y
    y_ped = y0 + 0.52
    y_fork = min(y0 + 2.55, y_top - 2.2)

    # Tapered concrete-plinth collar + steel vertical stem
    add_quad_box(bm_plinth, x - 0.24, x + 0.24, y0, y_ped, z - 0.28, z + 0.28)
    add_quad_box(bm_steel, x - 0.16, x + 0.16, y_ped - 0.04, y_fork + 0.10, z - 0.18, z + 0.18)

    # Sculptural V-arms reaching diamond spine knuckles
    fork_pt = (x, y_fork, z)
    if arm_dz > 0.2:
        add_beam_between(bm_steel, fork_pt, (x + arm_dx, y_top, z - arm_dz), 0.18, 0.22)
        add_beam_between(bm_steel, fork_pt, (x + arm_dx, y_top, z + arm_dz), 0.18, 0.22)
    else:
        add_beam_between(bm_steel, fork_pt, (x - abs(arm_dx), y_top, z), 0.18, 0.22)
        add_beam_between(bm_steel, fork_pt, (x + abs(arm_dx), y_top, z), 0.18, 0.22)


def add_rautendach_diamond(
    bm_bright,
    bm_shade,
    bm_steel,
    bm_iron,
    bm_glass,
    bm_lamp,
    cx,
    cz,
    hx,
    hz,
    y_eave_w,
    y_eave_e,
    y_ridge_w,
    y_ridge_e,
    thick_ridge=0.46,
    thick_eave=0.18,
    add_side_skylights=True,
    skylight_wing_x=1.05,
    led_spine=True,
):
    """
    Sculpt one iconic Theo Hotz folded origami *Rautendach* diamond roof shell in glTF space.

    Geometry:
      - Elongated hexagonal-diamond planform: sharp west/east prows (w_tip, e_tip) and angled
        north/south shoulders (nw, ne, sw, se), folded upward along central spine (rw, re).
      - Distinct bright white-silver (+X) and cool pearl-silver (-X) upper folded planes so
        directional sunlight draws unmistakable diagonal chevron facets from aerial & approach views.
      - Crisp bright folded underside soffit with brushed-steel fascia edge beams, central spine rib,
        transverse ribs, recessed linear warm LED light trough, and translucent glass clerestory wings.
    """
    sh_z = hz * 0.36
    rd_z = hz * 0.26
    y_tip_w = 0.55 * y_eave_w + 0.45 * y_ridge_w - 0.35
    y_tip_e = 0.55 * y_eave_e + 0.45 * y_ridge_e - 0.35

    # Upper shell vertices
    wt = (cx, y_tip_w, cz - hz)
    et = (cx, y_tip_e, cz + hz)
    nw = (cx + hx, y_eave_w, cz - sh_z)
    ne = (cx + hx, y_eave_e, cz + sh_z)
    sw = (cx - hx, y_eave_w, cz - sh_z)
    se = (cx - hx, y_eave_e, cz + sh_z)
    rw = (cx, y_ridge_w, cz - rd_z)
    re = (cx, y_ridge_e, cz + rd_z)

    # Lower soffit vertices (tapered box wing profile -> razor-sharp eaves!)
    wt_b = (cx, y_tip_w - thick_eave, cz - hz)
    et_b = (cx, y_tip_e - thick_eave, cz + hz)
    nw_b = (cx + hx, y_eave_w - thick_eave, cz - sh_z)
    ne_b = (cx + hx, y_eave_e - thick_eave, cz + sh_z)
    sw_b = (cx - hx, y_eave_w - thick_eave, cz - sh_z)
    se_b = (cx - hx, y_eave_e - thick_eave, cz + sh_z)
    rw_b = (cx, y_ridge_w - thick_ridge, cz - rd_z)
    re_b = (cx, y_ridge_e - thick_ridge, cz + rd_z)

    # 1. Top folded origami facets (alternating sunlit bright & cool pearl silver for crisp chevron contrast)
    _add_face_oriented(bm_bright, (wt, nw, rw), (0.3, 1.0, 0.0))
    _add_face_oriented(bm_bright, (nw, ne, re, rw), (0.3, 1.0, 0.0))
    _add_face_oriented(bm_bright, (ne, et, re), (0.3, 1.0, 0.0))

    _add_face_oriented(bm_shade, (wt, rw, sw), (-0.3, 1.0, 0.0))
    _add_face_oriented(bm_shade, (sw, rw, re, se), (-0.3, 1.0, 0.0))
    _add_face_oriented(bm_shade, (se, re, et), (-0.3, 1.0, 0.0))

    # 2. Bright architectural white-silver folded underside soffit (bright & clean from platform eye-level!)
    _add_face_oriented(bm_bright, (wt_b, rw_b, nw_b), (0.0, -1.0, 0.0))
    _add_face_oriented(bm_bright, (nw_b, rw_b, re_b, ne_b), (0.0, -1.0, 0.0))
    _add_face_oriented(bm_bright, (ne_b, re_b, et_b), (0.0, -1.0, 0.0))

    _add_face_oriented(bm_bright, (wt_b, sw_b, rw_b), (0.0, -1.0, 0.0))
    _add_face_oriented(bm_bright, (sw_b, se_b, re_b, rw_b), (0.0, -1.0, 0.0))
    _add_face_oriented(bm_bright, (se_b, et_b, re_b), (0.0, -1.0, 0.0))

    # 3. Crisp perimeter edge fascia closure + brushed-steel structural spine & transverse ribs
    ring_top = (wt, nw, ne, et, se, sw)
    ring_bot = (wt_b, nw_b, ne_b, et_b, se_b, sw_b)
    for i in range(6):
        j = (i + 1) % 6
        a, b = ring_top[i], ring_top[j]
        ab, bb = ring_bot[i], ring_bot[j]
        mid_out = (0.5 * (a[0] + b[0]) - cx, 0.0, 0.5 * (a[2] + b[2]) - cz)
        _add_face_oriented(bm_steel, (a, b, bb, ab), mid_out)

    # Structural brushed-steel spine & transverse diamond knuckle ribs
    add_beam_between(bm_steel, wt_b, rw_b, 0.20, 0.22)
    add_beam_between(bm_steel, rw_b, re_b, 0.24, 0.26)
    add_beam_between(bm_steel, re_b, et_b, 0.20, 0.22)
    add_beam_between(bm_steel, sw_b, rw_b, 0.16, 0.20)
    add_beam_between(bm_steel, rw_b, nw_b, 0.16, 0.20)
    add_beam_between(bm_steel, se_b, re_b, 0.16, 0.20)
    add_beam_between(bm_steel, re_b, ne_b, 0.16, 0.20)

    # 4. Recessed warm-white LED linear luminaire running along the folded spine
    if led_spine:
        add_beam_between(
            bm_lamp,
            (cx, y_ridge_w - thick_ridge - 0.12, cz - rd_z * 1.15),
            (cx, y_ridge_e - thick_ridge - 0.12, cz + rd_z * 1.15),
            0.18,
            0.09,
        )

    # 5. Translucent clerestory glass skylight ribbons tucked along the diagonal diamond seams!
    if add_side_skylights and skylight_wing_x > 0.2:
        for sgn, s_w, s_e in ((1.0, nw, ne), (-1.0, sw, se)):
            # Diagonal skylight glass skirts along the tapered prow edges & shoulder ribbon
            g_nw = (s_w[0] + sgn * skylight_wing_x, s_w[1] - 0.14, s_w[2])
            g_ne = (s_e[0] + sgn * skylight_wing_x, s_e[1] - 0.14, s_e[2])
            g_wt = (wt[0] + sgn * (hx * 0.42), wt[1] - 0.18, wt[2] + hz * 0.14)
            g_et = (et[0] + sgn * (hx * 0.42), et[1] - 0.18, et[2] - hz * 0.14)
            _add_face_oriented(bm_glass, (s_w, g_nw, g_ne, s_e), (0.0, 1.0, 0.0))
            _add_face_oriented(bm_glass, (wt, g_wt, g_nw, s_w), (0.0, 1.0, 0.0))
            _add_face_oriented(bm_glass, (s_e, g_ne, g_et, et), (0.0, 1.0, 0.0))
            # Crisp dark-anthracite outer skylight curb mullion + shoulder outrigger brackets tied to diamond wing
            add_beam_between(bm_iron, g_wt, g_nw, 0.09, 0.11)
            add_beam_between(bm_iron, g_nw, g_ne, 0.09, 0.11)
            add_beam_between(bm_iron, g_ne, g_et, 0.09, 0.11)
            add_beam_between(bm_steel, s_w, g_nw, 0.09, 0.11)
            add_beam_between(bm_steel, s_e, g_ne, 0.09, 0.11)


def build_west_grand_rautendach(arch, bm_bright, bm_shade, bm_steel, bm_iron, bm_plinth, bm_glass, bm_lamp, blocked_by_x):
    """
    Build the iconic West Grand *Rautendach* Hall (`z in [-344, -144]`, 5 staggered diamond rows
    covering all 12 tracks and 6 platforms, mirroring OSM `way/1027693364..1028368571`).
    """
    grand = arch['rautendach']['westGrandHall']
    z0, z1 = float(grand['alongRangeM'][0]), float(grand['alongRangeM'][1])
    mod_len = float(grand['moduleLengthM'])  # 50 m
    hz = mod_len * 0.50  # exact tip-to-tip diamond contact with clean triangular sky voids between rows!
    y_eave = float(grand['eaveHeightM'])     # 9.8 m
    y_ridge = float(grand['ridgeHeightM'])   # 16.8 m

    for row in grand['rows']:
        cx = float(row['centerX'])
        hx = float(row['halfWidthX'])
        stagger = float(row.get('stagger', 0.0))
        pier_xs = [float(px) for px in row['pierXs']]

        # Staggered diamond centers covering z0..z1
        cz = z0 + hz + stagger * (mod_len * 0.5)
        if stagger > 0.0:
            cz -= mod_len * 0.5
        while cz <= z1 - hz * 0.35:
            # Crisp stepped crest over the central Südtiroler Platz hall (-300..-220 m)
            crest = 1.0 if -300.0 <= cz <= -215.0 else 0.0
            ye = y_eave + 0.40 * crest
            yr = y_ridge + 1.00 * crest
            add_rautendach_diamond(
                bm_bright,
                bm_shade,
                bm_steel,
                bm_iron,
                bm_glass,
                bm_lamp,
                cx=cx,
                cz=cz,
                hx=hx,
                hz=hz * 0.98,
                y_eave_w=ye,
                y_eave_e=ye,
                y_ridge_w=yr,
                y_ridge_e=yr,
                thick_ridge=0.58,
                thick_eave=0.22,
                add_side_skylights=True,
                skylight_wing_x=1.25 if abs(cx) < 10.0 else 0.90,
                led_spine=True,
            )

            # Sculpted V-piers strictly on island platforms (skipping blocked kiosk/booth intervals!)
            for px in pier_xs:
                # Only plant piers where the platform actually exists!
                p_min_z = -288.0 if px < 0 else -240.0
                if not (p_min_z <= cz <= z1 + 4.0):
                    continue
                blocked = blocked_by_x.get(round(px, 1), ())
                if any(a <= cz <= b for (a, b) in blocked):
                    continue
                # Height of underside soffit directly above pier X
                frac_x = min(0.95, abs(px - cx) / max(1.0, hx))
                y_soffit = (yr - 0.58) * (1.0 - frac_x) + (ye - 0.22) * frac_x
                add_rautendach_vpier(bm_steel, bm_plinth, px, cz, y_soffit, arm_dz=4.2, arm_dx=0.0)

            cz += mod_len


def build_east_platform_rautendach(arch, bm_bright, bm_shade, bm_steel, bm_iron, bm_plinth, bm_glass, bm_lamp, blocked_by_x):
    """
    Build the staggered East Platform *Rautendach* Diamond Canopies (`z in [-144, +28]`) over all 6
    platforms, culminating in Wien Hbf's soaring upturned eastern diamond prows right beside Car 01/02!
    Returns dict `{platform_name: [pier_zs]}` so signs & clocks snap strictly to column-free mid-bays.
    """
    east = arch['rautendach']['eastPlatformCanopies']
    mod_len = float(east['moduleLengthM'])  # 34 m
    y_eave = float(east['eaveHeightM'])     # 6.85 m
    y_ridge = float(east['ridgeHeightM'])   # 9.85 m
    y_prow = float(east['eastProwRidgeHeightM'])  # 11.8 m

    plat_piers = {}
    for pi, p in enumerate(arch['platforms']):
        lx0, lx1 = float(p['leftMin']), float(p['leftMax'])
        pxc = 0.5 * (lx0 + lx1)
        pw = lx1 - lx0
        cz0 = float(p['canopyAlongMin'])
        cz1 = float(p['canopyAlongMax'])
        blocked = blocked_by_x.get(round(pxc, 1), ())

        # Generous canopy width hovering over platform (keep strictly clear of adjacent platform canopies!)
        # For Bahnsteig 7/8 (-4.38) and 5/6 (+4.54), Track 1 sits at x = 0 between them (half-gap = 4.46 m),
        # so hx = 3.70 m keeps a crisp 1.5 m open sky slot directly over Track 1's catenary wire!
        if p.get('role') in ('player', 'island'):
            hx = 3.70
            sky_w = 0.65
        else:
            hx = min(5.6, pw * 0.5 + 2.0)
            sky_w = 1.05

        n_bays = max(2, int(round((cz1 - cz0) / mod_len)))
        bay_len = (cz1 - cz0) / n_bays
        pier_zs = []
        bay_meta = []

        for bi in range(n_bays):
            b_z0 = cz0 + bi * bay_len
            b_z1 = b_z0 + bay_len
            b_zc = 0.5 * (b_z0 + b_z1)
            is_east_prow = (bi == n_bays - 1)

            # Alternating crisp stepped height rhythm + soaring eastern upturned prow
            ye_w = y_eave
            ye_e = y_eave + (1.15 if is_east_prow else 0.0)
            yr_w = y_ridge
            yr_e = y_prow if is_east_prow else y_ridge

            add_rautendach_diamond(
                bm_bright,
                bm_shade,
                bm_steel,
                bm_iron,
                bm_glass,
                bm_lamp,
                cx=pxc,
                cz=b_zc,
                hx=hx,
                hz=bay_len * 0.505,
                y_eave_w=ye_w,
                y_eave_e=ye_e,
                y_ridge_w=yr_w,
                y_ridge_e=yr_e,
                thick_ridge=0.38,
                thick_eave=0.14,
                add_side_skylights=True,
                skylight_wing_x=sky_w,
                led_spine=True,
            )
            bay_meta.append((b_z0, b_z1, b_zc, hx, ye_w, ye_e, yr_w, yr_e))

            # Two sculptural V-piers per bay unless inside a kiosk/waiting booth!
            for pz in (b_z0 + bay_len * 0.25, b_z0 + bay_len * 0.75):
                pier_zs.append(pz)
                if any(a <= pz <= b for (a, b) in blocked):
                    continue
                t_e = (pz - b_z0) / max(1.0, bay_len)
                y_top = (yr_w * (1.0 - t_e) + yr_e * t_e) - 0.38
                add_rautendach_vpier(bm_steel, bm_plinth, pxc, pz, y_top, arm_dz=2.3, arm_dx=0.0)

        plat_piers[p['name']] = {'piers': sorted(pier_zs), 'bays': bay_meta, 'pxc': pxc}

    return plat_piers


def add_concourse_wing(bm_conc, bm_plinth, bm_steel, bm_iron, bm_win, bm_glass, bm_lamp, cfg, plinth_y0, bay_w=8.0):
    """
    Build a sleek contemporary Viennese glass-and-concrete concourse hall / BahnhofCity podium wing:
      - Deep foundation plinth plunging <= -1.8 m.
      - Recessed structural concrete core behind gleaming proud full-height curtain-wall glazing.
      - Rhythmic architectural concrete vertical fins, mezzanine spandrel slab, dark anthracite mullions,
        brushed-steel cantilevered eaves overhang, and roof skylight monitor.
    """
    x0, x1 = float(cfg['leftMin']), float(cfg['leftMax'])
    z0, z1 = float(cfg['alongMin']), float(cfg['alongMax'])
    eave_y = float(cfg['eaveM'])
    roof_y = float(cfg['roofTopM'])

    # Deep plinth & inner structural concrete core
    add_quad_box(bm_plinth, x0 - 0.30, x1 + 0.30, plinth_y0, 0.90, z0 - 0.30, z1 + 0.30)
    add_quad_box(bm_conc, x0 + 0.55, x1 - 0.55, 0.85, eave_y - 0.15, z0 + 0.55, z1 - 0.55)

    # Corner architectural concrete pylons
    for px0, px1 in ((x0, x0 + 2.2), (x1 - 2.2, x1)):
        for pz0, pz1 in ((z0, z0 + 2.8), (z1 - 2.8, z1)):
            add_quad_box(bm_conc, px0, px1, 0.85, eave_y + 0.10, pz0, pz1)

    # Mezzanine concrete floor spandrel + anthracite reveal trims
    mid_y = min(5.4, eave_y * 0.48)
    add_quad_box(bm_conc, x0 - 0.16, x1 + 0.16, mid_y, mid_y + 0.72, z0 - 0.16, z1 + 0.16)
    add_quad_box(bm_iron, x0 - 0.22, x1 + 0.22, mid_y - 0.10, mid_y + 0.04, z0 - 0.22, z1 + 0.22)
    add_quad_box(bm_iron, x0 - 0.22, x1 + 0.22, mid_y + 0.68, mid_y + 0.82, z0 - 0.22, z1 + 0.22)

    # Overhanging brushed-steel roof cornice & dark anthracite roof cap
    ov = 1.4
    add_quad_box(bm_steel, x0 - ov, x1 + ov, eave_y - 0.20, eave_y + 0.35, z0 - ov, z1 + ov)
    add_quad_box(bm_iron, x0 - ov + 0.18, x1 + ov - 0.18, eave_y + 0.32, roof_y, z0 - ov + 0.18, z1 + ov - 0.18)

    # Roof clerestory glass monitor on main halls (span > 120 m)
    if (z1 - z0) > 120.0 and (x1 - x0) > 9.0:
        mx0, mx1 = x0 + 2.4, x1 - 2.4
        mz0, mz1 = z0 + 18.0, z1 - 18.0
        add_quad_box(bm_steel, mx0 - 0.2, mx1 + 0.2, roof_y - 0.05, roof_y + 0.28, mz0 - 0.2, mz1 + 0.2)
        add_quad_box(bm_glass, mx0, mx1, roof_y + 0.25, roof_y + 1.35, mz0, mz1)
        add_quad_box(bm_steel, mx0 - 0.15, mx1 + 0.15, roof_y + 1.25, roof_y + 1.48, mz0 - 0.15, mz1 + 0.15)

    # Proud full-height curtain-wall glazing on BOTH long facades (-X trackside & +X plaza)
    for face_x, sgn in ((x0, -1.0), (x1, +1.0)):
        gx = face_x + sgn * 0.14
        xa, xb = sorted((gx, gx - sgn * 0.10))
        add_quad_box(bm_win, xa, xb, 1.00, mid_y - 0.08, z0 + 3.0, z1 - 3.0)
        add_quad_box(bm_win, xa, xb, mid_y + 0.78, eave_y - 0.22, z0 + 3.0, z1 - 3.0)

        # Rhythmic structural concrete piers (every 24 m) + sleek anthracite curtain-wall mullions (every 8 m)
        zc = z0 + 3.0
        idx = 0
        while zc <= z1 - 2.8:
            if idx % 3 == 0:
                pxa, pxb = sorted((face_x - sgn * 0.08, face_x + sgn * 0.38))
                add_quad_box(bm_conc, pxa, pxb, 0.85, eave_y - 0.12, zc - 0.36, zc + 0.36)
            else:
                mxa, mxb = sorted((face_x, face_x + sgn * 0.28))
                add_quad_box(bm_iron, mxa, mxb, 0.90, eave_y - 0.16, zc - 0.10, zc + 0.10)
            zc += bay_w
            idx += 1

        # Horizontal steel transoms
        txa, txb = sorted((face_x, face_x + sgn * 0.24))
        add_quad_box(bm_steel, txa, txb, 3.20, 3.38, z0 + 2.9, z1 - 2.9)
        if eave_y > 9.5:
            add_quad_box(bm_steel, txa, txb, mid_y + 3.15, mid_y + 3.33, z0 + 2.9, z1 - 2.9)

    # End facade glazed panels (-Z and +Z)
    for face_z, sgn in ((z0, -1.0), (z1, +1.0)):
        gz = face_z + sgn * 0.14
        za, zb = sorted((gz, gz - sgn * 0.10))
        add_quad_box(bm_win, x0 + 2.4, x1 - 2.4, 1.05, mid_y - 0.08, za, zb)
        add_quad_box(bm_win, x0 + 2.4, x1 - 2.4, mid_y + 0.78, eave_y - 0.22, za, zb)


def build_headhouses_and_forecourts(arch, bm_bright, bm_shade, bm_conc, bm_plinth, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp):
    """
    Build Wien Hbf's North (Südtiroler Platz / Wiedner Gürtel) and South (Am Hauptbahnhof /
    Sonnwendviertel) modern glass/concrete concourses, cantilevered *Rautendach* entrance diamond
    canopies, and granite forecourt aprons — strictly inside station boundaries so all adjacent
    Vienna skyline towers (Erste Campus, QBC, ÖBB Konzernzentrale) stay 100% intact.
    """
    hh = arch['headhouse']
    plinth_y0 = float(hh.get('plinthDepthM', -1.8))
    bay_w = float(hh.get('facadeRhythm', {}).get('bayWidthM', 8.0))

    # 1. North Main Concourse Hall + North-East Wing
    add_concourse_wing(bm_conc, bm_plinth, bm_steel, bm_iron, bm_win, bm_glass, bm_lamp, hh['northMainHallLocalM'], plinth_y0, bay_w)
    add_concourse_wing(bm_conc, bm_plinth, bm_steel, bm_iron, bm_win, bm_glass, bm_lamp, hh['northEastWingLocalM'], plinth_y0, bay_w)

    # 2. Iconic Südtiroler Platz Cantilevered *Rautendach* North Forecourt Canopy (3 dramatic diamond shells!)
    nfc = hh['northForecourtCanopy']
    nx0, nx1 = float(nfc['leftMin']), float(nfc['leftMax'])
    nz0, nz1 = float(nfc['alongMin']), float(nfc['alongMax'])
    n_cnt = int(nfc.get('diamondCount', 3))
    n_len = (nz1 - nz0) / n_cnt
    ncx = 0.5 * (nx0 + nx1)
    nhx = 0.5 * (nx1 - nx0)
    col_x = nx1 - 2.0
    for i in range(n_cnt):
        cz = nz0 + (i + 0.5) * n_len
        add_rautendach_diamond(
            bm_bright,
            bm_shade,
            bm_steel,
            bm_iron,
            bm_glass,
            bm_lamp,
            cx=ncx,
            cz=cz,
            hx=nhx,
            hz=n_len * 0.49,
            y_eave_w=float(nfc['eaveY']),
            y_eave_e=float(nfc['eaveY']),
            y_ridge_w=float(nfc['ridgeY']),
            y_ridge_e=float(nfc['ridgeY']),
            thick_ridge=0.44,
            thick_eave=0.18,
            add_side_skylights=True,
            skylight_wing_x=0.65,
            led_spine=True,
        )
        # Tall slender entrance forecourt steel columns grounded into deep plinth
        add_quad_box(bm_plinth, col_x - 0.30, col_x + 0.30, plinth_y0, 0.45, cz - 0.30, cz + 0.30)
        add_quad_box(bm_steel, col_x - 0.18, col_x + 0.18, 0.40, float(nfc['eaveY']) - 0.16, cz - 0.18, cz + 0.18)

    # North Südtiroler Platz Granite Forecourt Apron
    na = hh['northForecourtApron']
    add_quad_box(bm_plinth, float(na['leftMin']), float(na['leftMax']), -1.25, -0.24, float(na['alongMin']), float(na['alongMax']))
    add_quad_box(bm_conc, float(na['leftMin']), float(na['leftMin']) + 2.8, -0.24, 0.18, nz0 + 4.0, nz1 - 4.0)

    # 3. South Main Concourse Hall + South-East Wing (facing Am Hauptbahnhof / Sonnwendviertel)
    add_concourse_wing(bm_conc, bm_plinth, bm_steel, bm_iron, bm_win, bm_glass, bm_lamp, hh['southMainHallLocalM'], plinth_y0, bay_w)
    add_concourse_wing(bm_conc, bm_plinth, bm_steel, bm_iron, bm_win, bm_glass, bm_lamp, hh['southEastWingLocalM'], plinth_y0, bay_w)

    # 4. South Forecourt Diamond Canopy (2 cantilevered diamond shells!)
    sfc = hh['southForecourtCanopy']
    sx0, sx1 = float(sfc['leftMin']), float(sfc['leftMax'])
    sz0, sz1 = float(sfc['alongMin']), float(sfc['alongMax'])
    s_cnt = int(sfc.get('diamondCount', 2))
    s_len = (sz1 - sz0) / s_cnt
    scx = 0.5 * (sx0 + sx1)
    shx = 0.5 * (sx1 - sx0)
    scol_x = sx0 + 2.0
    for i in range(s_cnt):
        cz = sz0 + (i + 0.5) * s_len
        add_rautendach_diamond(
            bm_bright,
            bm_shade,
            bm_steel,
            bm_iron,
            bm_glass,
            bm_lamp,
            cx=scx,
            cz=cz,
            hx=shx,
            hz=s_len * 0.49,
            y_eave_w=float(sfc['eaveY']),
            y_eave_e=float(sfc['eaveY']),
            y_ridge_w=float(sfc['ridgeY']),
            y_ridge_e=float(sfc['ridgeY']),
            thick_ridge=0.38,
            thick_eave=0.16,
            add_side_skylights=True,
            skylight_wing_x=0.55,
            led_spine=True,
        )
        add_quad_box(bm_plinth, scol_x - 0.28, scol_x + 0.28, plinth_y0, 0.45, cz - 0.28, cz + 0.28)
        add_quad_box(bm_steel, scol_x - 0.16, scol_x + 0.16, 0.40, float(sfc['eaveY']) - 0.14, cz - 0.16, cz + 0.16)

    # South Am Hauptbahnhof Forecourt Apron
    sa = hh['southForecourtApron']
    add_quad_box(bm_plinth, float(sa['leftMin']), float(sa['leftMax']), -1.25, -0.24, float(sa['alongMin']), float(sa['alongMax']))
    add_quad_box(bm_conc, float(sa['leftMax']) - 2.8, float(sa['leftMax']), -0.24, 0.18, sz0 + 4.0, sz1 - 4.0)


def create_wien_sockets(root, arch):
    """Create canonical socket_* Empties for signage, clocks, 2 canopy lights, 4 travelers, and 4 exclude boxes."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Bahnsteig 7/8 (player, x = -4.38) & Bahnsteig 5/6 (window-side, x = +4.54)
    # Signage sockets (oriented cleanly toward Track 1 at x = 0)
    make_socket('socket_sign_0', (3.90, 3.35, -8.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'oebb_station_sign'})
    make_socket('socket_sign_1', (-3.80, 3.35, -8.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'oebb_station_sign'})
    make_socket('socket_sign_2', (4.54, 3.85, 6.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'oebb_sector_sign'})

    # Station clock sockets
    make_socket('socket_clock_0', (3.65, 3.80, -16.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'oebb_clock'})
    make_socket('socket_clock_1', (-3.55, 3.80, 4.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'oebb_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2! One on window-side Bahnsteig 5/6 near front cars, one on Bahnsteig 7/8)
    make_socket('socket_canopy_light_0', (4.10, 5.10, 14.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (-4.10, 5.10, -12.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    # 3 visible directly outside Car 01/02 window on Bahnsteig 5/6 (+X) + 1 on Bahnsteig 7/8 (-X)
    make_socket('socket_traveler_0', (3.15, PLATFORM_TOP_Y, -14.5), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (3.65, PLATFORM_TOP_Y, 12.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.25, PLATFORM_TOP_Y, 22.0), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-3.15, PLATFORM_TOP_Y, -11.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (preserves Erste Campus, QBC, ÖBB Konzernzentrale!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_wien_hbf(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('WienHbf_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 11 draw calls total (<= 12 CI cap, 0 embedded textures!)
    bm_bright = bmesh.new()   # Bright white-silver Rautendach facets & underside soffits (vertex-colored concrete_arch)
    bm_shade = bmesh.new()    # Cool pearl-silver alternating Rautendach facets (vertex-colored concrete_arch)
    bm_conc = bmesh.new()     # Light architectural concrete concourses (vertex-colored concrete_arch)
    bm_plinth = bmesh.new()   # Darker concrete plinths & forecourt aprons (vertex-colored concrete_arch)
    bm_coping = bmesh.new()   # Granite platform edge coping (vertex-colored concrete_arch)
    bm_asphalt = bmesh.new()  # Dark poured-asphalt platform wearing decks
    bm_steel = bmesh.new()    # Brushed silver-steel V-piers, diamond spines, fascia & transoms
    bm_iron = bmesh.new()     # Anthracite dark-steel mullions, skylight curbs & concourse roof caps
    bm_glass = bmesh.new()    # Translucent Rautendach clerestory skylights & kiosk/booth glass
    bm_win = bmesh.new()      # Proud curtain-wall glazing (reflective blue-grey day, warm amber dusk/night)
    bm_lamp = bmesh.new()     # Recessed warm LED luminaires along diamond spines & kiosks
    bm_tactile = bmesh.new()  # Crisp ÖBB white tactile edge strips

    # Detail furniture & live CanvasTexture meshes (3 draw calls -> 11 draw calls total!)
    bm_furn_steel = bmesh.new()  # Strictly minY == 0.960 m for CI contact gate!
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    # Gather enclosure Z ranges per platform centerline so V-piers & signs never collide with kiosks/booths!
    circ = arch.get('circulation', {})
    blocked_by_x = {}
    for k in circ.get('elevatorKiosks', []):
        key = round(float(k['leftM']), 1)
        az = float(k['alongM'])
        hlen = float(k.get('lengthZ', 10.2)) * 0.5 + 2.4
        blocked_by_x.setdefault(key, []).append((az - hlen, az + hlen))
    for wb in circ.get('waitingBooths', []):
        key = round(float(wb['leftM']), 1)
        az = float(wb['alongM'])
        hlen = float(wb.get('lengthZ', 7.6)) * 0.5 + 2.0
        blocked_by_x.setdefault(key, []).append((az - hlen, az + hlen))

    # 1. All 6 Wien Hbf island platforms at exact PLATFORM_TOP_Y = 0.96 m
    for p in arch['platforms']:
        add_tier2_platform_deck(bm_asphalt, bm_coping, bm_tactile, p)

    # 2. Iconic 2014 *Rautendach* — West Monumental Diamond Hall + East Staggered Diamond Platform Canopies
    build_west_grand_rautendach(arch, bm_bright, bm_shade, bm_steel, bm_iron, bm_plinth, bm_glass, bm_lamp, blocked_by_x)
    plat_piers = build_east_platform_rautendach(
        arch, bm_bright, bm_shade, bm_steel, bm_iron, bm_plinth, bm_glass, bm_lamp, blocked_by_x
    )

    # 3. North (Südtiroler Platz) & South (Am Hauptbahnhof) Concourse Halls + Cantilevered Forecourt Diamond Canopies
    build_headhouses_and_forecourts(
        arch, bm_bright, bm_shade, bm_conc, bm_plinth, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp
    )

    # 4. BahnhofCity Glazed Underpass Escalator/Lift Kiosks & Glass Waiting Booths (all grounded at y = 0.96 m!)
    for k in circ.get('elevatorKiosks', []):
        add_tier2_elevator_kiosk(
            bm_furn_steel,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.2)),
            length_z=float(k.get('lengthZ', 10.2)),
            with_lift_tower=True,
        )
    for wb in circ.get('waitingBooths', []):
        add_tier2_waiting_booth(
            bm_furn_steel,
            bm_glass,
            bm_lamp,
            float(wb['leftM']),
            float(wb['alongM']),
            width_x=float(wb.get('widthX', 1.95)),
            length_z=float(wb.get('lengthZ', 7.6)),
        )

    # 5. ÖBB Slatted Platform Benches, Backlit Blue-White Hanging Signs & Double-Sided Clocks
    #    Mounted cleanly on Bahnsteig 5/6 (window-side +X) and Bahnsteig 7/8 (player -X),
    #    with suspension rods clamped strictly to exact local diamond soffit height (zero roof poke-through!).
    def eval_soffit_y(bay_meta, pxc, x_val, z_val):
        for (b_z0, b_z1, b_zc, hx, ye_w, ye_e, yr_w, yr_e) in bay_meta:
            if b_z0 - 0.5 <= z_val <= b_z1 + 0.5:
                hz = 0.5 * (b_z1 - b_z0)
                t_e = max(0.0, min(1.0, (z_val - b_z0) / max(1.0, b_z1 - b_z0)))
                ye = ye_w * (1.0 - t_e) + ye_e * t_e
                yr = yr_w * (1.0 - t_e) + yr_e * t_e
                fx = min(0.95, abs(x_val - pxc) / max(1.0, hx))
                # Slight longitudinal taper toward diamond tips beyond central 0.26*hz ridge plateau
                dz_frac = max(0.0, (abs(z_val - b_zc) / max(1.0, hz) - 0.26) / 0.74)
                y_spine = (yr - 0.38) * (1.0 - dz_frac) + (0.55 * ye + 0.45 * yr - 0.55) * dz_frac
                y_edge = ye - 0.16
                return y_spine * (1.0 - fx) + y_edge * fx - 0.04
        return 6.6

    for p in arch['platforms']:
        role = p.get('role')
        if role not in ('player', 'island'):
            continue
        pxc = 0.5 * (float(p['leftMin']) + float(p['leftMax']))
        side = 1.0 if pxc >= 0.0 else -1.0
        pinfo = plat_piers.get(p['name'], {'piers': [], 'bays': [], 'pxc': pxc})
        piers = pinfo['piers']
        bays = pinfo['bays']
        blk = blocked_by_x.get(round(pxc, 1), ())
        # Pick bay centers (where diamond soffit is tallest & widest, strictly column-free!)
        bay_centers = [b[2] for b in bays if not any(a <= b[2] <= c for (a, c) in blk)]

        # Slatted ÖBB benches along the platform spine (skipping kiosks/booths!)
        for bz in (-240.0, -190.0, -142.0, -82.0, -24.0, -6.0, 12.0, 36.0):
            if float(p['alongMin']) + 10.0 <= bz <= float(p['alongMax']) - 10.0:
                if not any(a <= bz <= b for (a, b) in blk):
                    add_slatted_bench(bm_furn_steel, pxc, bz, yaw_deg=0.0)

        # Window-facing ÖBB blue-white hanging signs (`facing='x'`, snapped to diamond bay centers so rods anchor flush!)
        sx = pxc - side * 0.65
        seen_wx = set()
        for target_z in (-126.0, -90.0, -14.0, 24.0):
            mz = round(min(bay_centers, key=lambda c: abs(c - target_z)), 1) if bay_centers else target_z
            if mz in seen_wx:
                continue
            seen_wx.add(mz)
            rt = min(eval_soffit_y(bays, pxc, sx, mz - 0.9), eval_soffit_y(bays, pxc, sx, mz + 0.9))
            add_sbb_hanging_sign(
                bm_sign,
                uv_sign,
                bm_steel,
                sx,
                3.22,
                mz,
                width=2.55,
                height=0.60,
                rod_top_y=rt,
                facing='x',
            )

        # Cross-platform ÖBB hanging signs (`facing='z'`, strictly mid-bay so zero V-piers bisect signage!)
        seen_wz = set()
        for target_z in (-126.0, -90.0, -14.0, 24.0):
            mz = round(min(bay_centers, key=lambda c: abs(c - target_z)), 1) if bay_centers else target_z
            if mz in seen_wz:
                continue
            seen_wz.add(mz)
            rt = min(eval_soffit_y(bays, pxc, pxc - 0.95, mz), eval_soffit_y(bays, pxc, pxc + 0.95, mz))
            add_sbb_hanging_sign(
                bm_sign,
                uv_sign,
                bm_steel,
                pxc,
                4.05,
                mz,
                width=2.60,
                height=0.62,
                rod_top_y=rt,
                facing='z',
            )

        # Double-sided ÖBB station clocks (offset cleanly from bay-center signs, clamped strictly to soffit!)
        cx_clk = pxc - side * 0.95
        for target_z, face_dir in ((-18.0, 'x'), (19.0, 'z')):
            cz_base = min(bay_centers, key=lambda c: abs(c - target_z)) if bay_centers else target_z
            cz_clk = cz_base + (3.2 if face_dir == 'z' else -3.2)
            rt = eval_soffit_y(bays, pxc, cx_clk, cz_clk)
            add_mondaine_clock(bm_clock, uv_clock, bm_steel, cx_clk, 3.85, cz_clk, radius=0.45, rod_top_y=rt, facing=face_dir)

    # Merge all matte architectural finishes into ONE vertex-colored concrete_arch mesh (1 draw call!)
    pal = arch['headhouse']['palette']
    bm_masonry_and_roof = merge_bmeshes_with_colors([
        (bm_bright, _hex_to_linear_rgba(pal['rautendachBrightHex'], (0.94, 0.96, 0.99, 1.0))),
        (bm_shade, _hex_to_linear_rgba(pal['rautendachShadeHex'], (0.68, 0.72, 0.78, 1.0))),
        (bm_conc, _hex_to_linear_rgba(pal['concretePrimaryHex'], (0.62, 0.65, 0.69, 1.0))),
        (bm_plinth, _hex_to_linear_rgba(pal['concretePlinthHex'], (0.20, 0.22, 0.25, 1.0))),
        (bm_coping, _hex_to_linear_rgba(pal['graniteCopingHex'], (0.42, 0.45, 0.48, 1.0))),
    ])

    # Finalize structural meshes (8 draw calls)
    finish_bm_mesh('headhouse_rautendach_and_plinth_concrete', bm_masonry_and_roof, mats['concrete_arch'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('rautendach_and_concourse_steel', bm_steel, mats['steel_brushed'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('concourse_trim_and_roofs_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('rautendach_skylights_and_facade_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('concourse_curtain_windows', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('rautendach_led_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 11 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_steel, mats['steel_brushed'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('oebb_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('oebb_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_wien_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'wien-hbf.hero.glb'))
    build_wien_hbf(out)
