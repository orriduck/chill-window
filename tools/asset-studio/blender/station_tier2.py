"""
Chill Window 2.0 — Reusable Parametric Tier 2 Regional Station Blender 5.3 Kit (`station_tier2.py`).

Establishes the parametric Tier 2 through-station blueprint for ~125 regional stations, driven
directly by `docs/landscape/stations/arch/<id>.arch.json`.

Design goals:
  - Lean meshopt output (target <= 250 KB raw / <= 90 KB gzip, <= 11 draw calls, 0 embedded textures).
  - Clean architectural massing & crisp regional details:
      * Contemporary concrete-and-glass headhouse concourse with recessed/proud curtain-wall glazing,
        steel transoms/mullions, cantilevered roof overhang, roof clerestory skylight, and optional
        forecourt canopy + granite plaza apron.
      * Sculpted ÖBB wave-arch / butterfly / cantilever-glass steel-and-glass platform canopies
        with angled Y-columns, curved arch ribs, central skylight spine, and recessed linear LEDs.
      * Poured-asphalt island & side platform decks at exact PLATFORM_TOP_Y = 0.96 m with dressed
        concrete/granite coping, crisp white tactile safety strips, and sloped ramps at both ends.
      * Glazed underpass stair/elevator kiosks, glass waiting booths (Wartekojen), slatted regional
        benches, backlit double-sided operator hanging signs, and double-sided station clocks.
  - Strict Track 1/2 kinematic clearance & exact 0.96 m platform furniture contact.
  - Multi-box `socket_exclude_<name>_0..3` Empties so dense neighboring OSM landmarks (e.g. Linz
    Terminal Tower, LDZ) stay intact while overlapping station halls/canopies/elevators are replaced.
"""

import json
import math
import os
import sys
import bmesh

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_arch_opening_strip,
    add_beam_between,
    add_buffer_stop,
    add_mansard_roof,
    add_mondaine_clock,
    add_platform_deck,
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


def _rotate_bm_verts_y(verts, cx, cz, yaw_deg):
    """Rotate a collection of BMVerts around vertical axis (cx, *, cz) by yaw_deg (glTF Y-up)."""
    if abs(yaw_deg) < 1e-4:
        return
    rad = math.radians(yaw_deg)
    c, s = math.cos(rad), math.sin(rad)
    for v in verts:
        dx = v.co.x - cx
        dz = v.co.z - cz
        v.co.x = cx + dx * c + dz * s
        v.co.z = cz - dx * s + dz * c


def _hex_to_linear_rgba(hex_str, default=(0.82, 0.84, 0.86, 1.0)):
    if not hex_str or not isinstance(hex_str, str):
        return default
    h = hex_str.lstrip('#')
    if len(h) != 6:
        return default
    vals = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        vals.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (vals[0], vals[1], vals[2], 1.0)


def add_tier2_platform_deck(bm_asphalt, bm_coping, bm_tactile, plat_cfg):
    """
    Build a regional poured-asphalt platform deck at exact PLATFORM_TOP_Y = 0.96 m with dressed
    coping edges, white tactile safety strips, and sloped through-station end ramps at z0 and z1.
    """
    x0 = float(plat_cfg['leftMin'])
    x1 = float(plat_cfg['leftMax'])
    z0 = float(plat_cfg['alongMin'])
    z1 = float(plat_cfg['alongMax'])
    edges = tuple(plat_cfg.get('copingEdges', ('neg', 'pos')))

    add_platform_deck(bm_asphalt, bm_coping, bm_tactile, x0, x1, z0, z1, coping_edges=edges, ramp_z0=True)

    # Through-station departure end ramp at z1
    if plat_cfg.get('rampZ1', True):
        rl = 5.4
        top_y = PLATFORM_TOP_Y
        bot_y = -0.65
        v0 = bm_asphalt.verts.new((x0, top_y, z1))
        v1 = bm_asphalt.verts.new((x1, top_y, z1))
        v2 = bm_asphalt.verts.new((x1, 0.05, z1 + rl))
        v3 = bm_asphalt.verts.new((x0, 0.05, z1 + rl))
        bm_asphalt.faces.new((v0, v3, v2, v1))
        add_quad_box(bm_coping, x0, x1, bot_y, 0.08, z1, z1 + rl)


def add_tier2_wave_canopy(
    bm_steel,
    bm_roof,
    bm_glass,
    bm_lamp,
    x0,
    x1,
    z0,
    z1,
    eave_h=4.55,
    crown_h=5.55,
    pitch=16.0,
    skylight_frac=0.34,
    archetype='oebb-wave-arch',
    blocked_z_ranges=(),
):
    """
    Parametric regional platform canopy grounded cleanly at PLATFORM_TOP_Y = 0.96 m.
    Supports:
      - 'oebb-wave-arch': Wilhelm Holzbauer / ÖBB sculpted arched-rib steel & glass canopy
        with angled twin Y-columns, curved arch fascia ribs, central longitudinal glass skylight,
        and continuous warm recessed LED spine luminaires.
      - 'historic-arch': Historic imperial/heritage arched steel-and-glass through-station canopy
        with twin flanged iron columns, open-web curved arch lattice ribs, wide glazed barrel
        skylight, and heritage hanging luminaires (e.g. Salzburg Hbf).
      - 'butterfly': Classic regional V-wing butterfly steel & glass canopy (e.g. SBB Sargans).
      - 'cantilever-glass': Sleek flat-pitched cantilevered glass-and-steel canopy (e.g. Innsbruck Hbf).
    Omits vertical Y-columns inside `blocked_z_ranges` (kiosks/waiting booths) while preserving
    the continuous overhead arch ribs and roof, and returns the list of bay Z positions so signs
    and clocks snap strictly to column-free mid-bays.
    Keeps 100% of geometry strictly inside [x0 + 0.16, x1 - 0.16] for guaranteed track clearance.
    """
    xc = 0.5 * (x0 + x1)
    cx0 = x0 + 0.18
    cx1 = x1 - 0.18
    hw = 0.5 * (cx1 - cx0)
    if hw < 1.0 or z1 - z0 < 4.0:
        return []

    y_base = PLATFORM_TOP_Y
    y_eave = y_base + eave_h
    y_crown = y_base + crown_h
    rise = y_crown - y_eave
    is_historic = archetype == 'historic-arch'
    eff_sky_frac = max(0.18, min(0.58 if is_historic else 0.50, skylight_frac))
    sky_hw = hw * eff_sky_frac

    def profile_y(t_abs):
        """Height profile across half-width t_abs in [0, 1] (0 = spine, 1 = eave)."""
        if archetype == 'butterfly':
            # Low central valley, rising outward eaves
            return y_eave + rise * (0.25 + 0.75 * t_abs)
        if archetype == 'cantilever-glass':
            # Gentle linear pitch from spine to eaves
            return y_crown - rise * 0.65 * t_abs
        if is_historic:
            # Tall heritage barrel-arch vault over the platform
            return y_eave + rise * (1.0 - t_abs * t_abs)
        # Default 'oebb-wave-arch': graceful parabolic arch with crisp upturned drip-edge hint
        return y_eave + rise * (1.0 - t_abs * t_abs)

    # 1. Column & transverse rib bays along Z
    col_zs = []
    z_cur = z0 + 6.0
    while z_cur <= z1 - 4.0:
        col_zs.append(z_cur)
        z_cur += pitch
    if not col_zs:
        col_zs = [0.5 * (z0 + z1)]

    y_fork = y_eave - (1.55 if is_historic else 1.35)
    segs = 6 if (is_historic or archetype == 'oebb-wave-arch') else 4

    def is_blocked(z_val):
        return any(a <= z_val <= b for (a, b) in blocked_z_ranges)

    for cz in col_zs:
        if not is_blocked(cz):
            if is_historic:
                # Heritage cast-iron plinth + slender paired column shafts with arched capital brackets
                add_quad_box(bm_steel, xc - 0.24, xc + 0.24, y_base, y_base + 0.55, cz - 0.24, cz + 0.24)
                add_quad_box(bm_steel, xc - 0.14, xc + 0.14, y_base + 0.52, y_fork, cz - 0.14, cz + 0.14)
                # Twin arched haunch braces & central collar ring
                strut_x = hw * 0.62
                y_strut_top = profile_y(0.62) - 0.14
                add_beam_between(bm_steel, (xc, y_fork, cz), (xc - strut_x, y_strut_top, cz), 0.13, 0.18)
                add_beam_between(bm_steel, (xc, y_fork, cz), (xc + strut_x, y_strut_top, cz), 0.13, 0.18)
                add_beam_between(bm_steel, (xc - strut_x * 0.55, y_fork + 0.65, cz), (xc + strut_x * 0.55, y_fork + 0.65, cz), 0.10, 0.12)
            else:
                # Grounded brushed-steel pedestal + twin slender Y-column arms
                add_quad_box(bm_steel, xc - 0.18, xc + 0.18, y_base, y_base + 0.42, cz - 0.22, cz + 0.22)
                add_quad_box(bm_steel, xc - 0.12, xc + 0.12, y_base + 0.40, y_fork, cz - 0.14, cz + 0.14)
                # Angled Y-struts branching cleanly to transverse arch rib
                strut_x = hw * 0.54
                y_strut_top = profile_y(0.54) - 0.10
                add_beam_between(bm_steel, (xc, y_fork, cz), (xc - strut_x, y_strut_top, cz), 0.13, 0.16)
                add_beam_between(bm_steel, (xc, y_fork, cz), (xc + strut_x, y_strut_top, cz), 0.13, 0.16)

        # Curved / profiled transverse steel arch rib (continuous even over kiosks/booths)
        prev = None
        prev_lo = None
        for i in range(segs + 1):
            t = -1.0 + 2.0 * (i / segs)
            pt = (xc + hw * t, profile_y(abs(t)) - 0.08, cz)
            if prev is not None:
                add_beam_between(bm_steel, prev, pt, 0.14, 0.20)
            if is_historic:
                pt_lo = (xc + hw * t, profile_y(abs(t)) - 0.44, cz)
                if prev_lo is not None:
                    add_beam_between(bm_steel, prev_lo, pt_lo, 0.10, 0.12)
                if 0 < i < segs and i % 2 == 0:
                    add_beam_between(bm_steel, pt_lo, pt, 0.08, 0.08)
                prev_lo = pt_lo
            prev = pt

        # Recessed warm-white LED linear luminaire bay along central spine
        lum_y = profile_y(0.0) - (0.56 if is_historic else 0.28)
        add_quad_box(bm_steel, xc - 0.14, xc + 0.14, lum_y + 0.04, lum_y + 0.14, cz - 3.6, cz + 3.6)
        add_quad_box(bm_lamp, xc - 0.10, xc + 0.10, lum_y, lum_y + 0.06, cz - 3.4, cz + 3.4)

    # 2. Continuous longitudinal roof deck strips (central glass skylight + sculpted metal wing haunches)
    mid_t = 0.5 * (eff_sky_frac + 1.0)
    strip_ts = (-1.0, -mid_t, -eff_sky_frac, eff_sky_frac, mid_t, 1.0)
    thick = 0.11
    for i in range(len(strip_ts) - 1):
        t0, t1 = strip_ts[i], strip_ts[i + 1]
        tm = 0.5 * (t0 + t1)
        is_glass = abs(tm) < eff_sky_frac
        xa, xb = xc + hw * t0, xc + hw * t1
        ya, yb = profile_y(abs(t0)), profile_y(abs(t1))

        if is_glass:
            # Raised glazed skylight spine (gives unmistakable translucent light-band from aerial & platform!)
            p0 = bm_glass.verts.new((xa, ya + 0.06, z0))
            p1 = bm_glass.verts.new((xb, yb + 0.06, z0))
            p2 = bm_glass.verts.new((xb, yb + 0.06, z1))
            p3 = bm_glass.verts.new((xa, ya + 0.06, z1))
            bm_glass.faces.new((p0, p3, p2, p1))
        else:
            # Solid metal wing cladding (top + soffit so it reads crisp from underneath & aerial)
            p0 = bm_roof.verts.new((xa, ya + 0.04, z0))
            p1 = bm_roof.verts.new((xb, yb + 0.04, z0))
            p2 = bm_roof.verts.new((xb, yb + 0.04, z1))
            p3 = bm_roof.verts.new((xa, ya + 0.04, z1))
            bm_roof.faces.new((p0, p3, p2, p1))

            q0 = bm_steel.verts.new((xa, ya - thick, z0))
            q1 = bm_steel.verts.new((xb, yb - thick, z0))
            q2 = bm_steel.verts.new((xb, yb - thick, z1))
            q3 = bm_steel.verts.new((xa, ya - thick, z1))
            bm_steel.faces.new((q0, q1, q2, q3))

    # 3. Crisp longitudinal brushed-steel eave fascia gutters & skylight curb purlins
    ye = profile_y(1.0)
    ys = profile_y(eff_sky_frac)
    add_quad_box(bm_steel, cx0 - 0.04, cx0 + 0.12, ye - 0.16, ye + 0.12, z0, z1)
    add_quad_box(bm_steel, cx1 - 0.12, cx1 + 0.04, ye - 0.16, ye + 0.12, z0, z1)
    add_quad_box(bm_steel, xc - sky_hw - 0.07, xc - sky_hw + 0.07, ys - 0.10, ys + 0.10, z0, z1)
    add_quad_box(bm_steel, xc + sky_hw - 0.07, xc + sky_hw + 0.07, ys - 0.10, ys + 0.10, z0, z1)
    return col_zs


def _snap_mid_bay(target_z, col_zs, blocked_z_ranges=()):
    """Snap a sign/clock/bench Z strictly to the nearest mid-bay point away from columns & kiosks."""
    if len(col_zs) < 2:
        return target_z
    mids = [0.5 * (col_zs[i] + col_zs[i + 1]) for i in range(len(col_zs) - 1)]
    valid = [m for m in mids if not any(a <= m <= b for (a, b) in blocked_z_ranges)]
    pool = valid if valid else mids
    return min(pool, key=lambda m: abs(m - target_z))


def add_tier2_historic_pavilion_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg):
    """
    Build a sculpted historic Central European pavilion headhouse (e.g. 1860 imperial Salzburg Hbf):
      - Deep dressed-stone foundation plinth plunging <= -1.6 m.
      - Tripartite composition: projecting central entrance pavilion (risalit) with classical attic
        pediment + flanking arcaded 2-storey wings + projecting end pavilions.
      - Steep mansard/hipped slate roofs over main block, central pavilion, and end pavilions.
      - Rhythmic arched ground & piano-nobile windows mounted strictly proud of backing masonry
        so evening interior warmth glows cleanly without occluding behind solid stone.
      - Optional glazed entrance canopy & granite forecourt plaza apron.
    """
    main = hh_cfg.get('mainHallLocalM') or hh_cfg['footprintLocalM']
    x0, x1 = float(main['leftMin']), float(main['leftMax'])
    z0, z1 = float(main['alongMin']), float(main['alongMax'])
    plinth_y0 = float(hh_cfg.get('plinthDepthM', -1.6))
    eave_y = float(hh_cfg.get('eaveM', 12.0))
    roof_y = float(hh_cfg.get('roofTopM', 16.2))
    bay_w = float(hh_cfg.get('facadeRhythm', {}).get('bayWidthM', 6.4))

    zc = 0.5 * (z0 + z1)
    span_z = z1 - z0
    pav_hz = min(14.5, span_z * 0.22)
    end_w = min(11.0, span_z * 0.15)
    proj = 1.65

    # 1. Deep plinth & main wing masonry block
    add_quad_box(bm_plinth, x0 - 0.45, x1 + 0.45, plinth_y0, 1.05, z0 - 0.45, z1 + 0.45)
    add_quad_box(bm_conc, x0, x1, 0.95, eave_y, z0, z1)
    # Stone stringcourse & eaves cornice wrapping main block
    add_quad_box(bm_plinth, x0 - 0.30, x1 + 0.30, 5.45, 5.95, z0 - 0.30, z1 + 0.30)
    add_quad_box(bm_plinth, x0 - 0.45, x1 + 0.45, eave_y - 0.45, eave_y + 0.20, z0 - 0.45, z1 + 0.45)
    add_mansard_roof(bm_roof, x0 - 0.35, x1 + 0.35, z0 - 0.35, z1 + 0.35, eave_y + 0.18, roof_y, inset_x=3.2, inset_z=3.4)

    # 2. Projecting Central Pavilion (Risalit) with classical attic & higher hipped mansard crown
    cp_eave = eave_y + 2.2
    cp_roof = roof_y + 2.4
    add_quad_box(bm_plinth, x0 - proj, x1 + proj, plinth_y0, 1.15, zc - pav_hz, zc + pav_hz)
    add_quad_box(bm_conc, x0 - proj, x1 + proj, 1.05, cp_eave, zc - pav_hz, zc + pav_hz)
    add_quad_box(bm_plinth, x0 - proj - 0.32, x1 + proj + 0.32, 5.45, 6.05, zc - pav_hz - 0.32, zc + pav_hz + 0.32)
    add_quad_box(bm_plinth, x0 - proj - 0.45, x1 + proj + 0.45, cp_eave - 0.45, cp_eave + 0.25, zc - pav_hz - 0.45, zc + pav_hz + 0.45)
    add_mansard_roof(bm_roof, x0 - proj - 0.35, x1 + proj + 0.35, zc - pav_hz - 0.35, zc + pav_hz + 0.35, cp_eave + 0.22, cp_roof, inset_x=2.8, inset_z=3.0)

    # 3. Projecting End Pavilions at z0 and z1
    ep_eave = eave_y + 1.15
    ep_roof = roof_y + 1.15
    for ez0, ez1 in ((z0 - 0.3, z0 + end_w), (z1 - end_w, z1 + 0.3)):
        add_quad_box(bm_plinth, x0 - 1.0, x1 + 1.0, plinth_y0, 1.10, ez0, ez1)
        add_quad_box(bm_conc, x0 - 1.0, x1 + 1.0, 1.05, ep_eave, ez0, ez1)
        add_quad_box(bm_plinth, x0 - 1.35, x1 + 1.35, ep_eave - 0.40, ep_eave + 0.20, ez0 - 0.35, ez1 + 0.35)
        add_mansard_roof(bm_roof, x0 - 1.25, x1 + 1.25, ez0 - 0.25, ez1 + 0.25, ep_eave + 0.18, ep_roof, inset_x=2.2, inset_z=2.0)

    # Optional adjacent historic wing (e.g. Salzburg south wing)
    notch = hh_cfg.get('notchedSouthWingLocalM')
    if notch:
        nx0, nx1 = float(notch['leftMin']), float(notch['leftMax'])
        nz0, nz1 = float(notch['alongMin']), float(notch['alongMax'])
        nw_eave = eave_y - 0.8
        add_quad_box(bm_plinth, nx0 - 0.30, nx1 + 0.30, plinth_y0, 1.05, nz0 - 0.30, nz1 + 0.30)
        add_quad_box(bm_conc, nx0, nx1, 0.95, nw_eave, nz0, nz1)
        add_quad_box(bm_plinth, nx0 - 0.35, nx1 + 0.35, nw_eave - 0.35, nw_eave + 0.18, nz0 - 0.35, nz1 + 0.35)
        add_mansard_roof(bm_roof, nx0 - 0.30, nx1 + 0.30, nz0 - 0.30, nz1 + 0.30, nw_eave + 0.15, nw_eave + 3.4, inset_x=2.4, inset_z=2.4)
        for sign, fx in ((-1.0, nx0), (1.0, nx1)):
            wz = nz0 + 4.0
            while wz <= nz1 - 4.0:
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, wz - 1.3, wz + 1.3, 1.5, 4.0, 1.25, 0.3, sign, segs=6)
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, wz - 1.2, wz + 1.2, 6.4, 8.6, 1.15, 0.3, sign, segs=6)
                wz += bay_w

    # 4. Rhythmic Arched Windows & Central Grand Portal Arcades on BOTH long elevations (-X trackside & +X plaza)
    for sign, base_x in ((-1.0, x0), (1.0, x1)):
        # Central pavilion 3 grand portals + upper arched hall windows
        fx_cp = base_x + sign * proj
        for dz in (-7.2, 0.0, 7.2):
            if abs(dz) + 2.4 < pav_hz:
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx_cp, zc + dz - 1.85, zc + dz + 1.85, 1.15, 4.1, 1.75, 0.35, sign, segs=8)
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx_cp, zc + dz - 1.55, zc + dz + 1.55, 6.6, 9.8, 1.50, 0.32, sign, segs=8)
        # Flanking wing windows
        for seg_a, seg_b in ((z0 + end_w + 2.2, zc - pav_hz - 2.2), (zc + pav_hz + 2.2, z1 - end_w - 2.2)):
            wz = seg_a + 1.6
            while wz <= seg_b - 1.6:
                add_arch_opening_strip(bm_plinth, bm_win, 'x', base_x, wz - 1.30, wz + 1.30, 1.45, 3.85, 1.25, 0.28, sign, segs=6)
                add_arch_opening_strip(bm_plinth, bm_win, 'x', base_x, wz - 1.25, wz + 1.25, 6.50, 8.95, 1.20, 0.28, sign, segs=6)
                wz += bay_w
        # End pavilion paired windows
        fx_ep = base_x + sign * 1.0
        for ez in (z0 + end_w * 0.5, z1 - end_w * 0.5):
            add_arch_opening_strip(bm_plinth, bm_win, 'x', fx_ep, ez - 1.5, ez + 1.5, 1.45, 4.0, 1.45, 0.30, sign, segs=6)
            add_arch_opening_strip(bm_plinth, bm_win, 'x', fx_ep, ez - 1.4, ez + 1.4, 6.50, 9.2, 1.35, 0.30, sign, segs=6)

    # 5. Optional Glazed Forecourt Entrance Canopy (Südtiroler Platz) & Granite Apron
    fc = hh_cfg.get('forecourtCanopy')
    if fc:
        fx0, fx1 = float(fc['leftMin']), float(fc['leftMax'])
        fz0, fz1 = float(fc['alongMin']), float(fc['alongMax'])
        fy = float(fc.get('roofY', 6.4))
        fpitch = float(fc.get('columnPitchM', 12.0))
        add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.22, fz0, fz0 + 0.40)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.22, fz1 - 0.40, fz1)
        add_quad_box(bm_steel, fx1 - 0.45, fx1, fy - 0.18, fy + 0.22, fz0, fz1)
        add_quad_box(bm_glass, fx0 + 0.25, fx1 - 0.25, fy + 0.06, fy + 0.12, fz0 + 0.25, fz1 - 0.25)
        col_x = fx1 - 1.6
        fz = fz0 + 4.0
        while fz <= fz1 - 3.0:
            add_quad_box(bm_plinth, col_x - 0.24, col_x + 0.24, plinth_y0, 0.45, fz - 0.24, fz + 0.24)
            add_quad_box(bm_steel, col_x - 0.15, col_x + 0.15, 0.40, fy - 0.12, fz - 0.15, fz + 0.15)
            add_quad_box(bm_steel, fx0, fx1, fy - 0.22, fy + 0.08, fz - 0.14, fz + 0.14)
            add_quad_box(bm_lamp, fx0 + 1.4, fx1 - 1.4, fy - 0.28, fy - 0.20, fz - 0.12, fz + 0.12)
            fz += fpitch

    apron = hh_cfg.get('forecourtApron')
    if apron:
        ax0, ax1 = float(apron['leftMin']), float(apron['leftMax'])
        az0, az1 = float(apron['alongMin']), float(apron['alongMax'])
        add_quad_box(bm_plinth, ax0, ax1, -1.20, -0.26, az0, az1)
        add_quad_box(bm_conc, ax0, ax0 + 3.5, -0.26, 0.16, z0 + 2.0, z1 - 2.0)


def add_tier2_deck_concourse_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg):
    """
    Build a modern elevated over-track concrete-and-steel deck concourse station (e.g. Belgrade Centar / Prokop):
      - Reinforced concrete bridge deck slab spanning cleanly above Track 1/2 (soffitY >= 7.20 m > 5.80 m
        train clearance envelope!) with longitudinal structural spine girders, soffit ribs & warm LED bays.
      - Sculpted concrete portal columns seated strictly on configured platform-aligned `pierXs`
        (plunging <= -1.6 m below railhead y = 0, zero track intrusion) + optional outer abutment walls.
      - Elevated modern steel-and-glass concourse pavilion on top of the deck slab (`upperHallLocalM`)
        with full-height proud curtain wall, steel mullions/transoms, cantilevered roof, and clerestory monitor.
    """
    deck = hh_cfg.get('deckSlabLocalM') or hh_cfg['footprintLocalM']
    dx0, dx1 = float(deck['leftMin']), float(deck['leftMax'])
    dz0, dz1 = float(deck['alongMin']), float(deck['alongMax'])
    plinth_y0 = float(hh_cfg.get('plinthDepthM', -1.6))
    soffit_y = float(hh_cfg.get('deckSoffitY', 7.40))
    deck_top_y = float(hh_cfg.get('deckTopY', 8.85))
    pier_pitch = float(hh_cfg.get('pierPitchM', 18.0))
    pier_xs = [float(px) for px in hh_cfg.get('pierXs', (-30.6, -16.2, -4.38, 6.2))]

    # 1. Main elevated concrete deck slab & crisp dark-steel perimeter edge fascia
    add_quad_box(bm_conc, dx0, dx1, soffit_y + 0.35, deck_top_y, dz0, dz1)
    add_quad_box(bm_plinth, dx0 - 0.25, dx1 + 0.25, soffit_y, soffit_y + 0.42, dz0 - 0.25, dz1 + 0.25)
    # Perimeter deck-edge parapet & glass/steel safety balustrade facing open platform approaches (-Z & +Z)
    for ez in (dz0, dz1):
        add_quad_box(bm_plinth, dx0, dx1, deck_top_y, deck_top_y + 0.45, ez - 0.22, ez + 0.22)
        add_quad_box(bm_steel, dx0, dx1, deck_top_y + 1.15, deck_top_y + 1.28, ez - 0.08, ez + 0.08)
        add_quad_box(bm_glass, dx0 + 0.4, dx1 - 0.4, deck_top_y + 0.44, deck_top_y + 1.16, ez - 0.03, ez + 0.03)

    # 2. Platform-aligned concrete portal piers & transverse concrete box girders (100% clear of tracks!)
    pier_zs = []
    pz = dz0 + 6.0
    while pz <= dz1 - 5.0:
        pier_zs.append(pz)
        pz += pier_pitch
    if not pier_zs:
        pier_zs = [0.5 * (dz0 + dz1)]

    for pz in pier_zs:
        # Transverse box girder beneath deck slab (stays strictly at y >= soffit_y - 0.45 >= 6.95 m!)
        add_quad_box(bm_plinth, dx0, dx1, soffit_y - 0.45, soffit_y + 0.05, pz - 0.52, pz + 0.52)
        for px in pier_xs:
            # Grounded flared pedestal plunging below railhead + sculpted concrete column shaft + flared capital
            add_quad_box(bm_plinth, px - 0.56, px + 0.56, plinth_y0, PLATFORM_TOP_Y + 0.55, pz - 0.72, pz + 0.72)
            add_quad_box(bm_conc, px - 0.42, px + 0.42, PLATFORM_TOP_Y + 0.50, soffit_y - 0.95, pz - 0.55, pz + 0.55)
            add_quad_box(bm_plinth, px - 0.62, px + 0.62, soffit_y - 0.98, soffit_y - 0.35, pz - 0.78, pz + 0.78)
            # Linear recessed LED soffit luminaire flanking each pier line
            add_quad_box(bm_lamp, px - 0.16, px + 0.16, soffit_y - 0.06, soffit_y + 0.02, max(dz0 + 2.0, pz - 5.5), min(dz1 - 2.0, pz + 5.5))

    # Longitudinal soffit spine ribs along each pier line (adds authentic Prokop waffle-slab depth!)
    for px in pier_xs:
        add_quad_box(bm_plinth, px - 0.46, px + 0.46, soffit_y - 0.38, soffit_y + 0.04, dz0, dz1)

    # 3. Optional outer flank concrete retaining / abutment piers outside outer tracks
    for ab in hh_cfg.get('flankAbutments', []):
        ax0, ax1 = float(ab['leftMin']), float(ab['leftMax'])
        az0, az1 = float(ab['alongMin']), float(ab['alongMax'])
        add_quad_box(bm_plinth, ax0, ax1, plinth_y0, deck_top_y, az0, az1)
        # Rhythmic architectural reveal pilasters along the retaining wall face
        az = az0 + 6.0
        while az <= az1 - 4.0:
            add_quad_box(bm_conc, ax0 - 0.25, ax1 + 0.25, 0.2, deck_top_y - 0.2, az - 0.55, az + 0.55)
            az += 12.0

    # 4. Elevated Modern Steel-and-Glass Terminal Pavilion sitting ON TOP of the Prokop Deck Slab!
    hall = hh_cfg.get('upperHallLocalM')
    if hall:
        hx0, hx1 = float(hall['leftMin']), float(hall['leftMax'])
        hz0, hz1 = float(hall['alongMin']), float(hall['alongMax'])
        eave_y = float(hh_cfg.get('eaveM', deck_top_y + 10.6))
        roof_y = float(hh_cfg.get('roofTopM', eave_y + 1.4))
        mon_y = float(hh_cfg.get('skylightMonitorTopM', roof_y + 1.5))
        bay_w = float(hh_cfg.get('facadeRhythm', {}).get('bayWidthM', 7.5))

        # Recessed core + corner pylons + mezzanine spandrel band
        add_quad_box(bm_conc, hx0 + 0.65, hx1 - 0.65, deck_top_y, eave_y - 0.2, hz0 + 0.65, hz1 - 0.65)
        for px0, px1 in ((hx0, hx0 + 2.8), (hx1 - 2.8, hx1)):
            for pz0, pz1 in ((hz0, hz0 + 3.2), (hz1 - 3.2, hz1)):
                add_quad_box(bm_conc, px0, px1, deck_top_y, eave_y + 0.15, pz0, pz1)
        mid_y = deck_top_y + 4.8
        add_quad_box(bm_conc, hx0 - 0.18, hx1 + 0.18, mid_y, mid_y + 0.85, hz0 - 0.18, hz1 + 0.18)
        add_quad_box(bm_roof, hx0 - 0.24, hx1 + 0.24, mid_y - 0.12, mid_y + 0.06, hz0 - 0.24, hz1 + 0.24)

        # Soaring cantilevered terminal roof & glazed clerestory skylight monitor
        overhang = 2.6
        add_quad_box(bm_steel, hx0 - overhang, hx1 + overhang, eave_y - 0.25, eave_y + 0.50, hz0 - overhang, hz1 + overhang)
        add_quad_box(bm_roof, hx0 - overhang + 0.18, hx1 + overhang - 0.18, eave_y + 0.46, roof_y, hz0 - overhang + 0.18, hz1 + overhang - 0.18)
        mx0, mx1 = hx0 + (hx1 - hx0) * 0.22, hx1 - (hx1 - hx0) * 0.22
        mz0, mz1 = hz0 + 10.0, hz1 - 10.0
        if mx1 - mx0 > 4.0 and mz1 - mz0 > 10.0:
            add_quad_box(bm_steel, mx0 - 0.25, mx1 + 0.25, roof_y - 0.1, roof_y + 0.35, mz0 - 0.25, mz1 + 0.25)
            add_quad_box(bm_glass, mx0, mx1, roof_y + 0.32, mon_y, mz0, mz1)
            add_quad_box(bm_steel, mx0 - 0.20, mx1 + 0.20, mon_y - 0.12, mon_y + 0.16, mz0 - 0.20, mz1 + 0.20)
            rz = mz0 + 7.5
            while rz <= mz1 - 5.0:
                add_quad_box(bm_steel, mx0 - 0.22, mx1 + 0.22, roof_y + 0.2, mon_y + 0.18, rz - 0.16, rz + 0.16)
                rz += 10.0

        # Full-height proud curtain walls on all 4 elevations of the upper terminal pavilion
        for face_x, sign in ((hx0, -1.0), (hx1, 1.0)):
            gx = face_x + sign * 0.14
            xa, xb = sorted((gx, gx - sign * 0.10))
            add_quad_box(bm_win, xa, xb, deck_top_y + 0.30, mid_y - 0.05, hz0 + 3.4, hz1 - 3.4)
            add_quad_box(bm_win, xa, xb, mid_y + 0.88, eave_y - 0.30, hz0 + 3.4, hz1 - 3.4)
            zc = hz0 + 3.4
            while zc <= hz1 - 3.2:
                mxa, mxb = sorted((face_x, face_x + sign * 0.34))
                add_quad_box(bm_steel, mxa, mxb, deck_top_y + 0.1, eave_y - 0.20, zc - 0.14, zc + 0.14)
                zc += bay_w
        for face_z, sign in ((hz0, -1.0), (hz1, 1.0)):
            gz = face_z + sign * 0.14
            za, zb = sorted((gz, gz - sign * 0.10))
            add_quad_box(bm_win, hx0 + 3.0, hx1 - 3.0, deck_top_y + 0.30, mid_y - 0.05, za, zb)
            add_quad_box(bm_win, hx0 + 3.0, hx1 - 3.0, mid_y + 0.88, eave_y - 0.30, za, zb)
            xc = hx0 + 3.0
            while xc <= hx1 - 2.8:
                mza, mzb = sorted((face_z, face_z + sign * 0.34))
                add_quad_box(bm_steel, xc - 0.14, xc + 0.14, deck_top_y + 0.1, eave_y - 0.20, mza, mzb)
                xc += bay_w


def add_tier2_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg):
    """
    Build a parametric Tier 2 regional headhouse concourse wing:
      - archetype == 'historic-pavilion': sculpted tripartite European masonry pavilion with mansard
        slate roofs and arched proud windows (e.g. Salzburg Hbf, Győr, Szeged).
      - archetype == 'deck-concourse': elevated modern concrete-and-steel deck concourse bridge
        spanning cleanly above tracks with an upper steel-and-glass terminal hall (e.g. Belgrade Centar Prokop).
      - default (modern concrete-and-glass, e.g. Linz Hbf, Innsbruck Hbf, Sargans Max Vogt):
        concrete core piers, full-height proud curtain wall, overhanging steel roof & clerestory monitor.
    Supports optional `yawDeg` rotation around the main hall center for wedge junctions (e.g. Sargans).
    """
    if hh_cfg.get('archetype') == 'historic-pavilion':
        add_tier2_historic_pavilion_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg)
        return
    if hh_cfg.get('archetype') == 'deck-concourse':
        add_tier2_deck_concourse_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg)
        return

    yaw_deg = float(hh_cfg.get('yawDeg', 0.0))
    main = hh_cfg.get('mainHallLocalM') or hh_cfg['footprintLocalM']
    x0, x1 = float(main['leftMin']), float(main['leftMax'])
    z0, z1 = float(main['alongMin']), float(main['alongMax'])
    cx, cz = 0.5 * (x0 + x1), 0.5 * (z0 + z1)

    bms_all = (bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp)
    pre_counts = [len(b.verts) for b in bms_all] if abs(yaw_deg) > 1e-4 else None

    plinth_y0 = float(hh_cfg.get('plinthDepthM', -1.6))
    eave_y = float(hh_cfg.get('eaveM', 12.2))
    roof_y = float(hh_cfg.get('roofTopM', 13.4))
    mon_y = float(hh_cfg.get('skylightMonitorTopM', 14.6))
    bay_w = float(hh_cfg.get('facadeRhythm', {}).get('bayWidthM', 8.0))

    # 1. Deep foundation plinth (y in [plinth_y0, +0.95]) & solid inner structural core
    add_quad_box(bm_plinth, x0 - 0.30, x1 + 0.30, plinth_y0, 0.95, z0 - 0.30, z1 + 0.30)
    # Recessed structural concrete core behind curtain wall (inset 0.65 m on long facades so glazing reads deep!)
    add_quad_box(bm_conc, x0 + 0.55, x1 - 0.55, 0.90, eave_y - 0.2, z0 + 0.55, z1 - 0.55)

    # Optional notched secondary wing (e.g. Linz south service wing along [-62.9, -50.0] x [46.9, 60.5])
    notch = hh_cfg.get('notchedSouthWingLocalM')
    if notch:
        nx0, nx1 = float(notch['leftMin']), float(notch['leftMax'])
        nz0, nz1 = float(notch['alongMin']), float(notch['alongMax'])
        add_quad_box(bm_plinth, nx0 - 0.25, nx1 + 0.25, plinth_y0, 0.95, nz0 - 0.25, nz1 + 0.25)
        add_quad_box(bm_conc, nx0, nx1, 0.90, eave_y - 1.2, nz0, nz1)
        add_quad_box(bm_roof, nx0 - 0.35, nx1 + 0.35, eave_y - 1.2, eave_y - 0.3, nz0 - 0.35, nz1 + 0.35)
        # Glazed ribbons on notched wing
        add_quad_box(bm_win, nx0 - 0.12, nx0 + 0.05, 1.4, eave_y - 2.2, nz0 + 1.4, nz1 - 1.0)
        add_quad_box(bm_win, nx1 - 0.05, nx1 + 0.12, 1.4, eave_y - 2.2, nz0 + 1.4, nz1 - 1.0)

    # 2. Architectural concrete corner pylons, mid-height floor slab fascia & crisp cantilevered roof deck
    pylon_w = 2.6
    for px0, px1 in ((x0, x0 + pylon_w), (x1 - pylon_w, x1)):
        for pz0, pz1 in ((z0, z0 + 3.4), (z1 - 3.4, z1)):
            add_quad_box(bm_conc, px0, px1, 0.90, eave_y + 0.15, pz0, pz1)

    # Mid-level concourse mezzanine spandrel band + crisp dark metallic reveal line
    add_quad_box(bm_conc, x0 - 0.18, x1 + 0.18, 5.65, 6.45, z0 - 0.18, z1 + 0.18)
    add_quad_box(bm_roof, x0 - 0.24, x1 + 0.24, 5.52, 5.72, z0 - 0.24, z1 + 0.24)
    add_quad_box(bm_roof, x0 - 0.24, x1 + 0.24, 6.42, 6.60, z0 - 0.24, z1 + 0.24)

    # Soaring overhanging steel-and-metal concourse roof deck + crisp brushed-steel eaves cornice
    overhang = 2.2
    add_quad_box(bm_steel, x0 - overhang, x1 + overhang, eave_y - 0.25, eave_y + 0.45, z0 - overhang, z1 + overhang)
    add_quad_box(bm_roof, x0 - overhang + 0.15, x1 + overhang - 0.15, eave_y + 0.42, roof_y, z0 - overhang + 0.15, z1 + overhang - 0.15)
    # Central Bahnhofplatz main concourse entrance portal frame (Holzbauer focal accent)
    ent_neg = str(hh_cfg.get('entranceSide', 'pos')).lower() == 'neg'
    ent_x = x0 if ent_neg else x1
    ent_s = -1.0 if ent_neg else 1.0
    ez0 = 0.5 * (z0 + z1) - 22.0
    ez1 = 0.5 * (z0 + z1) + 22.0
    if ez0 > z0 + 6.0 and ez1 < z1 - 6.0:
        pxa, pxb = sorted((ent_x - ent_s * 0.2, ent_x + ent_s * 1.05))
        rxa, rxb = sorted((ent_x - ent_s * 0.2, ent_x + ent_s * 1.15))
        add_quad_box(bm_conc, pxa, pxb, 0.90, eave_y + 0.3, ez0 - 1.2, ez0 + 0.6)
        add_quad_box(bm_conc, pxa, pxb, 0.90, eave_y + 0.3, ez1 - 0.6, ez1 + 1.2)
        add_quad_box(bm_roof, rxa, rxb, eave_y - 0.45, eave_y + 0.55, ez0 - 1.2, ez1 + 1.2)

    # Raised glazed concourse clerestory skylight monitor along the central hall spine
    mx0 = x0 + (x1 - x0) * 0.26
    mx1 = x1 - (x1 - x0) * 0.26
    mz0 = z0 + 14.0
    mz1 = z1 - 14.0
    if mx1 - mx0 > 4.0 and mz1 - mz0 > 12.0:
        add_quad_box(bm_steel, mx0 - 0.25, mx1 + 0.25, roof_y - 0.1, roof_y + 0.35, mz0 - 0.25, mz1 + 0.25)
        add_quad_box(bm_glass, mx0, mx1, roof_y + 0.32, mon_y, mz0, mz1)
        add_quad_box(bm_steel, mx0 - 0.2, mx1 + 0.2, mon_y - 0.12, mon_y + 0.15, mz0 - 0.2, mz1 + 0.2)
        # Transverse steel roof skylight ribs
        rz = mz0 + 8.0
        while rz <= mz1 - 6.0:
            add_quad_box(bm_steel, mx0 - 0.22, mx1 + 0.22, roof_y + 0.2, mon_y + 0.18, rz - 0.16, rz + 0.16)
            rz += 12.0

    # 3. Full-height glazed curtain walls on BOTH long elevations (Bahnhofplatz +X & Trackside -X) + end walls
    # Placed strictly proud of backing core so glazing reads gleaming dark-blue in day & warm gold at night!
    for face_x, sign in ((x0, -1.0), (x1, +1.0)):
        gx = face_x + sign * 0.12
        # Lower concourse hall glass + upper mezzanine gallery glass
        add_quad_box(bm_win, min(gx, gx - sign * 0.10), max(gx, gx - sign * 0.10), 1.05, 5.60, z0 + 3.6, z1 - 3.6)
        add_quad_box(bm_win, min(gx, gx - sign * 0.10), max(gx, gx - sign * 0.10), 6.50, eave_y - 0.30, z0 + 3.6, z1 - 3.6)
        # Vertical steel curtain-wall mullions + rhythmic architectural concrete structural piers
        z_cur = z0 + 3.6
        bay_idx = 0
        while z_cur <= z1 - 3.4:
            if bay_idx % 3 == 0:
                # Structural architectural concrete pier every 24 m
                pxa, pxb = sorted((face_x - sign * 0.10, face_x + sign * 0.42))
                add_quad_box(bm_conc, pxa, pxb, 0.90, eave_y - 0.15, z_cur - 0.42, z_cur + 0.42)
            else:
                # Brushed-steel curtain-wall fin mullion
                mxa, mxb = sorted((face_x, face_x + sign * 0.32))
                add_quad_box(bm_steel, mxa, mxb, 0.95, eave_y - 0.20, z_cur - 0.12, z_cur + 0.12)
            z_cur += bay_w
            bay_idx += 1
        # Horizontal steel transoms
        for ty in (3.40, 9.10):
            txa, txb = sorted((face_x, face_x + sign * 0.26))
            add_quad_box(bm_steel, txa, txb, ty - 0.10, ty + 0.10, z0 + 3.5, z1 - 3.5)

    # End facade glazed panels (-Z and +Z)
    for face_z, sign in ((z0, -1.0), (z1, +1.0)):
        gz = face_z + sign * 0.12
        za, zb = sorted((gz, gz - sign * 0.10))
        add_quad_box(bm_win, x0 + 3.0, x1 - 3.0, 1.10, 5.60, za, zb)
        add_quad_box(bm_win, x0 + 3.0, x1 - 3.0, 6.50, eave_y - 0.30, za, zb)
        xc = x0 + 3.0
        while xc <= x1 - 2.8:
            mza, mzb = sorted((face_z, face_z + sign * 0.30))
            add_quad_box(bm_steel, xc - 0.14, xc + 0.14, 0.95, eave_y - 0.20, mza, mzb)
            xc += 6.5

    # 4. Iconic Cantilevered Forecourt Canopy (e.g. Linz Bahnhofplatz roof `way/141476244`)
    fc = hh_cfg.get('forecourtCanopy')
    if fc:
        fx0, fx1 = float(fc['leftMin']), float(fc['leftMax'])
        fz0, fz1 = float(fc['alongMin']), float(fc['alongMax'])
        fy = float(fc.get('roofY', 9.2))
        fpitch = float(fc.get('columnPitchM', 16.0))
        # Exposed brushed-steel perimeter box girder + glass skylight grid
        add_quad_box(bm_steel, fx0, fx1, fy - 0.22, fy + 0.28, fz0, fz0 + 0.55)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.22, fy + 0.28, fz1 - 0.55, fz1)
        add_quad_box(bm_steel, fx1 - 0.60, fx1, fy - 0.22, fy + 0.28, fz0, fz1)
        add_quad_box(bm_steel, fx0, fx0 + 0.55, fy - 0.22, fy + 0.28, fz0, fz1)
        # Translucent forecourt canopy glass deck
        add_quad_box(bm_glass, fx0 + 0.4, fx1 - 0.4, fy + 0.08, fy + 0.16, fz0 + 0.4, fz1 - 0.4)
        # Slender cylindrical-profile steel columns & transverse trusses + warm soffit luminaires
        fc_neg = str(fc.get('side', hh_cfg.get('entranceSide', 'pos'))).lower() == 'neg'
        col_x = fx0 + min(3.2, 0.35 * (fx1 - fx0)) if fc_neg else fx1 - min(3.2, 0.35 * (fx1 - fx0))
        fz = fz0 + 6.0
        while fz <= fz1 - 4.0:
            add_quad_box(bm_plinth, col_x - 0.32, col_x + 0.32, plinth_y0, 0.45, fz - 0.32, fz + 0.32)
            add_quad_box(bm_steel, col_x - 0.20, col_x + 0.20, 0.40, fy - 0.15, fz - 0.20, fz + 0.20)
            add_quad_box(bm_steel, fx0, fx1, fy - 0.26, fy + 0.10, fz - 0.18, fz + 0.18)
            add_quad_box(bm_lamp, fx0 + 1.4, fx1 - 1.4, fy - 0.32, fy - 0.22, fz - 0.14, fz + 0.14)
            fz += fpitch

    # 5. Bahnhofplatz Granite / Concrete Forecourt Plaza Apron
    apron = hh_cfg.get('forecourtApron')
    if apron:
        ax0, ax1 = float(apron['leftMin']), float(apron['leftMax'])
        az0, az1 = float(apron['alongMin']), float(apron['alongMax'])
        ap_neg = str(apron.get('side', hh_cfg.get('entranceSide', 'pos'))).lower() == 'neg'
        add_quad_box(bm_plinth, ax0, ax1, -1.20, -0.26, az0, az1)
        # Subtle entry terrace step along the headhouse entrance facade
        step_w = min(4.5, ax1 - ax0)
        sx0, sx1 = (ax1 - step_w, ax1) if ap_neg else (ax0, ax0 + step_w)
        add_quad_box(bm_conc, sx0, sx1, -0.26, 0.16, z0 + 4.0, z1 - 4.0)

    if pre_counts is not None:
        for bm, start_n in zip(bms_all, pre_counts):
            bm.verts.ensure_lookup_table()
            _rotate_bm_verts_y(list(bm.verts)[start_n:], cx, cz, yaw_deg)


def add_tier2_elevator_kiosk(bm_furn_steel, bm_glass, bm_lamp, x, z, width_x=2.4, length_z=10.0, with_lift_tower=True):
    """
    Build a regional ÖBB glazed underpass stair + elevator kiosk grounded at exact PLATFORM_TOP_Y = 0.96 m.
    All steel frames go into `bm_furn_steel` (exact minY == 0.96 m for CI contact verification).
    """
    y0 = PLATFORM_TOP_Y
    y_rail = y0 + 1.15
    y_roof = y0 + 3.05
    hx = width_x * 0.5
    hz = length_z * 0.5

    # Stair balustrade enclosure (occupies [z - hz, z + hz - 2.4] when lift tower is attached)
    stair_z1 = z + hz - (2.4 if with_lift_tower else 0.0)
    stair_z0 = z - hz
    for sx in (-hx, hx):
        add_quad_box(bm_furn_steel, x + sx - 0.06, x + sx + 0.06, y0, y0 + 0.12, stair_z0, stair_z1)
        add_quad_box(bm_furn_steel, x + sx - 0.05, x + sx + 0.05, y_rail - 0.05, y_rail + 0.04, stair_z0, stair_z1)
        add_quad_box(bm_furn_steel, x + sx - 0.07, x + sx + 0.07, y_roof - 0.10, y_roof, stair_z0, stair_z1)
        for t in (0.0, 0.35, 0.70, 1.0):
            pz = stair_z0 + (stair_z1 - stair_z0) * t
            add_quad_box(bm_furn_steel, x + sx - 0.06, x + sx + 0.06, y0, y_roof, pz - 0.06, pz + 0.06)
    add_quad_box(bm_furn_steel, x - hx, x + hx, y0, y_rail, stair_z0 - 0.06, stair_z0 + 0.06)
    add_quad_box(bm_furn_steel, x - hx, x + hx, y_roof - 0.10, y_roof, stair_z0 - 0.06, stair_z0 + 0.06)

    # Glass stairwell sidewalls & glass overhead weather hood (grounded cleanly at y0)
    for sx in (-hx, hx):
        add_quad_box(bm_glass, x + sx - 0.02, x + sx + 0.02, y0 + 0.10, y_roof - 0.08, stair_z0, stair_z1)
    add_quad_box(bm_glass, x - hx - 0.10, x + hx + 0.10, y_roof, y_roof + 0.05, stair_z0 - 0.15, stair_z1 + 0.15)
    add_quad_box(bm_lamp, x - 0.18, x + 0.18, y_roof - 0.18, y_roof - 0.10, stair_z0 + 0.8, stair_z1 - 0.6)

    # Glazed brushed-steel elevator shaft tower (e.g. Linz Hbf Lift K012 C, rising to y0 + 4.15 m)
    if with_lift_tower:
        lz0 = stair_z1
        lz1 = z + hz
        y_lift = y0 + 4.10
        lhx = min(hx, 1.10)
        for sx in (-lhx, lhx):
            for sz in (lz0, lz1):
                add_quad_box(bm_furn_steel, x + sx - 0.08, x + sx + 0.08, y0, y_lift, sz - 0.08, sz + 0.08)
        # Lift roof cap & mid portal lintel
        add_quad_box(bm_furn_steel, x - lhx - 0.08, x + lhx + 0.08, y_lift - 0.24, y_lift, lz0 - 0.08, lz1 + 0.08)
        add_quad_box(bm_furn_steel, x - lhx - 0.06, x + lhx + 0.06, y0 + 2.35, y0 + 2.52, lz0 - 0.06, lz1 + 0.06)
        # Glazed elevator shaft walls
        for sx in (-lhx, lhx):
            add_quad_box(bm_glass, x + sx - 0.02, x + sx + 0.02, y0 + 0.08, y_lift - 0.22, lz0 + 0.06, lz1 - 0.06)
        add_quad_box(bm_glass, x - lhx + 0.06, x + lhx - 0.06, y0 + 0.08, y_lift - 0.22, lz1 - 0.02, lz1 + 0.02)
        add_quad_box(bm_lamp, x - 0.40, x + 0.40, y_lift - 0.34, y_lift - 0.24, lz0 + 0.35, lz1 - 0.35)


def add_tier2_waiting_booth(bm_furn_steel, bm_glass, bm_lamp, x, z, width_x=2.1, length_z=7.4):
    """
    Build a regional enclosed glass waiting booth (ÖBB Wartekoje) with brushed-steel portal frames,
    glazed wind-shield panels, recessed warm interior LED bar, and internal slatted bench.
    Grounded at exact PLATFORM_TOP_Y = 0.96 m.
    """
    y0 = PLATFORM_TOP_Y
    y1 = y0 + 2.65
    hx = width_x * 0.5
    hz = length_z * 0.5

    # Corner & mid brushed-steel posts resting at exact y0 = 0.96 m
    for sx in (-hx, hx):
        for dz in (-hz, -hz * 0.33, hz * 0.33, hz):
            add_quad_box(bm_furn_steel, x + sx - 0.055, x + sx + 0.055, y0, y1, z + dz - 0.055, z + dz + 0.055)
        add_quad_box(bm_furn_steel, x + sx - 0.06, x + sx + 0.06, y0, y0 + 0.10, z - hz, z + hz)
    # Roof perimeter frame + transverse rafters
    add_quad_box(bm_furn_steel, x - hx - 0.08, x + hx + 0.08, y1 - 0.12, y1 + 0.04, z - hz - 0.08, z + hz + 0.08)
    # Full glazed sidewalls (with clean central doorway opening on both sides) + end walls + roof glass
    for sx in (-hx, hx):
        add_quad_box(bm_glass, x + sx - 0.02, x + sx + 0.02, y0 + 0.08, y1 - 0.10, z - hz, z - 0.75)
        add_quad_box(bm_glass, x + sx - 0.02, x + sx + 0.02, y0 + 0.08, y1 - 0.10, z + 0.75, z + hz)
    for dz in (-hz, hz):
        add_quad_box(bm_glass, x - hx, x + hx, y0 + 0.08, y1 - 0.10, z + dz - 0.02, z + dz + 0.02)
    add_quad_box(bm_glass, x - hx, x + hx, y1 + 0.02, y1 + 0.06, z - hz, z + hz)
    add_quad_box(bm_lamp, x - 0.10, x + 0.10, y1 - 0.20, y1 - 0.12, z - hz + 0.8, z + hz - 0.8)

    # Integrated slatted waiting bench inside the booth
    add_slatted_bench(bm_furn_steel, x, z - hz * 0.52, yaw_deg=0.0)
    add_slatted_bench(bm_furn_steel, x, z + hz * 0.52, yaw_deg=0.0)


def _clamp_z(z, p_cfg, margin=6.0):
    if not p_cfg:
        return z
    lo = float(p_cfg.get('canopyAlongMin', p_cfg['alongMin'])) + margin
    hi = float(p_cfg.get('canopyAlongMax', p_cfg['alongMax'])) - margin
    if lo >= hi:
        return 0.5 * (float(p_cfg['alongMin']) + float(p_cfg['alongMax']))
    return max(lo, min(hi, z))


def create_tier2_sockets(root, arch, canopy_eave_h=None):
    """Create canonical socket_* Empties (sign, clock, <=2 canopy lights, 4 travelers, footprint & exclude boxes)."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    platforms = arch.get('platforms', [])
    player_plat = next((p for p in platforms if p.get('role') == 'player'), platforms[0] if platforms else None)
    island_plat = next((p for p in platforms if p.get('role') == 'island'), None)
    pxc = 0.5 * (player_plat['leftMin'] + player_plat['leftMax']) if player_plat else 5.24
    ixc = 0.5 * (island_plat['leftMin'] + island_plat['leftMax']) if island_plat else -8.58
    side_sign = 1.0 if pxc >= 0.0 else -1.0
    iside_sign = 1.0 if ixc >= 0.0 else -1.0
    op = str(arch.get('signageAndFurniture', {}).get('operator', 'regional')).lower()

    # Signage sockets (oriented cleanly toward Track 1 at x = 0 for both platformSide = +1 and -1!)
    make_socket('socket_sign_0', (pxc - side_sign * 0.4, 3.35, _clamp_z(-1.5, player_plat)), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_station_sign'})
    make_socket('socket_sign_1', (pxc - side_sign * 0.4, 3.35, _clamp_z(16.0, player_plat)), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_station_sign'})
    make_socket('socket_sign_2', (ixc, 3.80, _clamp_z(10.0, island_plat)), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_sector_sign'})

    # Station clock sockets
    make_socket('socket_clock_0', (pxc - side_sign * 1.0, 3.85, _clamp_z(7.4, player_plat)), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_clock'})
    make_socket('socket_clock_1', (ixc, 3.85, _clamp_z(6.0, island_plat)), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!, tucked cleanly beneath canopy soffits)
    if canopy_eave_h is not None:
        canopy_light_y = min(4.65, float(canopy_eave_h) - 0.25)
    else:
        can_cfg = arch.get('canopies', {}) if isinstance(arch.get('canopies'), dict) else {}
        if 'eaveHeightAbovePlatformM' in can_cfg:
            canopy_light_y = min(4.65, PLATFORM_TOP_Y + float(can_cfg['eaveHeightAbovePlatformM']) - 0.25)
        elif 'canopyEaveY' in can_cfg:
            canopy_light_y = min(4.65, float(can_cfg['canopyEaveY']) - 0.25)
        else:
            canopy_light_y = 3.40
    make_socket('socket_canopy_light_0', (pxc - side_sign * 0.7, canopy_light_y, _clamp_z(-17.0, player_plat)), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (pxc - side_sign * 0.7, canopy_light_y, _clamp_z(10.0, player_plat)), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    make_socket('socket_traveler_0', (pxc - side_sign * 1.45, PLATFORM_TOP_Y, _clamp_z(-16.2, player_plat)), rot_y=-side_sign * 1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (pxc - side_sign * 0.55, PLATFORM_TOP_Y, _clamp_z(-4.5, player_plat)), rot_y=-side_sign * 1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (pxc - side_sign * 1.55, PLATFORM_TOP_Y, _clamp_z(12.5, player_plat)), rot_y=-side_sign * 1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (ixc - iside_sign * 1.15, PLATFORM_TOP_Y, _clamp_z(-4.0, island_plat)), rot_y=-iside_sign * 1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall ground footprint corner sockets (for CI bounds audit)
    hb = arch.get('heroBoundsLocal', {'alongMinM': -284, 'alongMaxM': 214, 'leftMinM': -45, 'leftMaxM': 98})
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (preserves adjacent landmarks like Terminal Tower / LDZ!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_tier2_station_from_arch(arch_path, out_path, extra_builder=None):
    """
    Build any Tier 2 regional station hero GLB directly from its `arch.json` specification.
    """
    with open(arch_path, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    st_id = arch['id']
    root = make_group(f'Tier2_{st_id}_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Structural bmeshes (7 draw calls)
    bm_conc = bmesh.new()
    bm_plinth = bmesh.new()
    bm_coping = bmesh.new()
    bm_asphalt = bmesh.new()
    bm_roof = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_tactile = bmesh.new()

    # Detail furniture & live CanvasTexture bmeshes (3 draw calls -> 11 draw calls total, <= 12 cap!)
    bm_furn_steel = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    # 1. Headhouse concourse, cantilevered forecourt canopy & Bahnhofplatz apron
    hh = arch.get('headhouse')
    if hh:
        add_tier2_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh)

    # Optional dead-end terminus hydraulic buffer stops & transverse concourse (Keresztperon)
    term_cfg = arch.get('terminus')
    if term_cfg:
        buf_z = float(term_cfg.get('bufferZ', float(arch.get('terminusEndZM', 30.5)) + 0.7))
        for tx in term_cfg.get('bufferTrackXs', (0.0, -4.20)):
            add_buffer_stop(bm_steel, bm_tactile, float(tx), buf_z)
        cc = term_cfg.get('crossConcourse')
        if cc:
            cx0, cx1 = float(cc['leftMin']), float(cc['leftMax'])
            cz0_cc, cz1_cc = float(cc['alongMin']), float(cc['alongMax'])
            add_quad_box(bm_coping, cx0, cx1, -0.65, PLATFORM_TOP_Y - 0.04, cz0_cc, cz1_cc)
            add_quad_box(bm_asphalt, cx0, cx1, PLATFORM_TOP_Y - 0.045, PLATFORM_TOP_Y, cz0_cc + 0.36, cz1_cc)
            add_quad_box(bm_coping, cx0, cx1, PLATFORM_TOP_Y - 0.05, PLATFORM_TOP_Y + 0.004, cz0_cc, cz0_cc + 0.36)
            add_quad_box(bm_tactile, cx0 + 0.6, cx1 - 0.6, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.012, cz0_cc + 0.54, cz0_cc + 0.80)

    # 2. All OSM-aligned island/side platforms & sculpted wave-arch/butterfly canopies
    can_defaults = arch.get('canopies', {})
    eave_h = float(can_defaults.get('eaveHeightAbovePlatformM', 4.55))
    crown_h = float(can_defaults.get('crownHeightAbovePlatformM', 5.55))
    sky_frac = float(can_defaults.get('skylightWidthFraction', 0.34))
    default_arch = can_defaults.get('archetype', 'oebb-wave-arch')

    deck_slab = hh.get('deckSlabLocalM') if (hh and hh.get('archetype') == 'deck-concourse') else None
    deck_z_range = (float(deck_slab['alongMin']), float(deck_slab['alongMax'])) if deck_slab else None
    deck_soffit_y = float(hh.get('deckSoffitY', 7.40)) if deck_slab else None
    deck_pier_zs = []
    if deck_z_range:
        dp = float(hh.get('pierPitchM', 18.0))
        pz_cur = deck_z_range[0] + 6.0
        while pz_cur <= deck_z_range[1] - 5.0:
            deck_pier_zs.append(pz_cur)
            pz_cur += dp

    def canopy_rod_top_y(p_cfg, z_val=None):
        if deck_z_range and z_val is not None and deck_z_range[0] <= z_val <= deck_z_range[1]:
            return deck_soffit_y - 0.04
        c_arch = p_cfg.get('canopyType', default_arch) if p_cfg else default_arch
        if c_arch == 'butterfly':
            return PLATFORM_TOP_Y + eave_h + 0.25 * (crown_h - eave_h) - 0.06
        return PLATFORM_TOP_Y + crown_h - 0.15

    # Gather kiosk & waiting-booth Z intervals per platform so canopy Y-columns never collide with enclosures!
    circ = arch.get('circulation', {})
    all_enclosures = []
    for k in circ.get('elevatorKiosks', []):
        all_enclosures.append((float(k['leftM']), float(k['alongM']), float(k.get('lengthZ', 9.8)) * 0.5 + 1.4))
    for k in circ.get('secondaryStairKiosks', []):
        all_enclosures.append((float(k['leftM']), float(k['alongM']), float(k.get('lengthZ', 9.2)) * 0.5 + 1.4))
    for wb in circ.get('waitingBooths', []):
        all_enclosures.append((float(wb['leftM']), float(wb['alongM']), float(wb.get('lengthZ', 7.4)) * 0.5 + 1.2))

    platforms = arch.get('platforms', [])
    plat_cols = {}
    plat_blocked = {}
    for p in platforms:
        add_tier2_platform_deck(bm_asphalt, bm_coping, bm_tactile, p)
        lx0, lx1 = float(p['leftMin']), float(p['leftMax'])
        blocked = [(az - hlen, az + hlen) for (ex, az, hlen) in all_enclosures if lx0 <= ex <= lx1]
        plat_blocked[p['name']] = blocked
        runs = p.get('canopyRuns')
        if not runs and 'canopyAlongMin' in p and 'canopyAlongMax' in p:
            runs = [[float(p['canopyAlongMin']), float(p['canopyAlongMax'])]]
        cols = []
        for (rz0, rz1) in (runs or ()):
            cols.extend(add_tier2_wave_canopy(
                bm_steel,
                bm_roof,
                bm_glass,
                bm_lamp,
                lx0,
                lx1,
                float(rz0),
                float(rz1),
                eave_h=eave_h,
                crown_h=crown_h,
                pitch=float(p.get('canopyPitchM', can_defaults.get('columnPitchM', 16.0))),
                skylight_frac=sky_frac,
                archetype=p.get('canopyType', can_defaults.get('archetype', 'oebb-wave-arch')),
                blocked_z_ranges=blocked,
            ))
        if deck_pier_zs:
            cols.extend(deck_pier_zs)
            cols.sort()
        plat_cols[p['name']] = cols

    # 3. Underpass stair + elevator kiosks & glass waiting booths
    for k in circ.get('elevatorKiosks', []):
        add_tier2_elevator_kiosk(
            bm_furn_steel,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.4)),
            length_z=float(k.get('lengthZ', 9.8)),
            with_lift_tower=True,
        )
    for k in circ.get('secondaryStairKiosks', []):
        add_tier2_elevator_kiosk(
            bm_furn_steel,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.3)),
            length_z=float(k.get('lengthZ', 9.2)),
            with_lift_tower=False,
        )
    for wb in circ.get('waitingBooths', []):
        add_tier2_waiting_booth(
            bm_furn_steel,
            bm_glass,
            bm_lamp,
            float(wb['leftM']),
            float(wb['alongM']),
            width_x=float(wb.get('widthX', 2.1)),
            length_z=float(wb.get('lengthZ', 7.4)),
        )

    # 4. Regional benches, backlit operator hanging signs & double-sided station clocks on active platforms
    #    Every sign & clock snaps strictly to a column-free mid-bay inside the platform & canopy span
    #    so zero Y-columns ever bisect signage and nothing overhangs shorter regional platforms!
    player_plat = next((p for p in platforms if p.get('role') == 'player'), platforms[0] if platforms else None)
    island_plat = next((p for p in platforms if p.get('role') == 'island'), None)
    if player_plat:
        pxc = 0.5 * (float(player_plat['leftMin']) + float(player_plat['leftMax']))
        pside = 1.0 if pxc >= 0.0 else -1.0
        pcols = plat_cols.get(player_plat['name'], [])
        pblk = plat_blocked.get(player_plat['name'], [])
        pz0, pz1 = float(player_plat['alongMin']) + 8.0, float(player_plat['alongMax']) - 8.0
        cz0 = float(player_plat.get('canopyAlongMin', player_plat['alongMin'])) + 4.0
        cz1 = float(player_plat.get('canopyAlongMax', player_plat['alongMax'])) - 4.0
        seen_pb = set()
        for bz in player_plat.get('benchAlongZs', (-210.0, -132.0, -64.0, -10.0, 6.0, 26.0, 86.0)):
            if not (pz0 <= bz <= pz1):
                continue
            mz = _snap_mid_bay(bz, pcols, pblk) if cz0 <= bz <= cz1 else bz
            if mz in seen_pb or not (pz0 <= mz <= pz1):
                continue
            seen_pb.add(mz)
            add_slatted_bench(bm_furn_steel, pxc, mz, yaw_deg=0.0)
        # Window-facing hanging signs (snapped to mid-bay, readable from Car 01/02 window seat!)
        seen_wx = set()
        for sz in player_plat.get('windowSignAlongZs', (-124.0, -98.0, -66.0, -24.0, -8.0, 14.0, 42.0)):
            if not (cz0 <= sz <= cz1):
                continue
            mz = _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wx or not (cz0 <= mz <= cz1):
                continue
            seen_wx.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc - pside * 0.55, 3.12, mz, width=2.45, height=0.58, rod_top_y=canopy_rod_top_y(player_plat, mz), facing='x')
        # Cross-platform hanging signs (strictly disjoint from window-facing signs; pick nearest free mid-bay!)
        seen_wz = set()
        all_mids = []
        if len(pcols) >= 2:
            for ci in range(len(pcols) - 1):
                m = round(0.5 * (pcols[ci] + pcols[ci + 1]), 2)
                if cz0 <= m <= cz1 and not any(lo <= m <= hi for (lo, hi) in pblk):
                    all_mids.append(m)
        for sz in player_plat.get('crossSignAlongZs', (-52.0, -12.0, 18.0, 46.0)):
            if not (cz0 <= sz <= cz1):
                continue
            free_mids = [m for m in all_mids if m not in seen_wz and all(abs(m - wz) >= 5.0 for wz in seen_wx)]
            mz = min(free_mids, key=lambda m: abs(m - sz)) if free_mids else _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wz or not (cz0 <= mz <= cz1) or any(abs(mz - wz) < 5.0 for wz in seen_wx):
                continue
            seen_wz.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc, 3.85, mz, width=2.55, height=0.60, rod_top_y=canopy_rod_top_y(player_plat, mz), facing='z')
        # Double-sided station clocks (strictly mid-bay & offset from signs!)
        clk_z0 = _snap_mid_bay(_clamp_z(4.0, player_plat, 5.0), pcols, pblk)
        clk_z1 = _snap_mid_bay(_clamp_z(-28.0, player_plat, 5.0), pcols, pblk)
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, pxc - pside * 1.05, 3.85, clk_z0, radius=0.44, rod_top_y=canopy_rod_top_y(player_plat, clk_z0), facing='z')
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, pxc - pside * 1.05, 3.60, clk_z1, radius=0.44, rod_top_y=canopy_rod_top_y(player_plat, clk_z1), facing='x')

    if island_plat:
        ixc = 0.5 * (float(island_plat['leftMin']) + float(island_plat['leftMax']))
        iside = 1.0 if ixc >= 0.0 else -1.0
        icols = plat_cols.get(island_plat['name'], [])
        iblk = plat_blocked.get(island_plat['name'], [])
        iz0, iz1 = float(island_plat['alongMin']) + 8.0, float(island_plat['alongMax']) - 8.0
        icz0 = float(island_plat.get('canopyAlongMin', island_plat['alongMin'])) + 4.0
        icz1 = float(island_plat.get('canopyAlongMax', island_plat['alongMax'])) - 4.0
        seen_ib = set()
        for bz in island_plat.get('benchAlongZs', (-195.0, -124.0, -62.0, -12.0, 16.0)):
            if not (iz0 <= bz <= iz1):
                continue
            mz = _snap_mid_bay(bz, icols, iblk) if icz0 <= bz <= icz1 else bz
            if mz in seen_ib or not (iz0 <= mz <= iz1):
                continue
            seen_ib.add(mz)
            add_slatted_bench(bm_furn_steel, ixc, mz, yaw_deg=0.0)
        seen_iz = set()
        for sz in island_plat.get('crossSignAlongZs', (-74.0, -18.0, 10.0, 44.0)):
            if not (icz0 <= sz <= icz1):
                continue
            mz = _snap_mid_bay(sz, icols, iblk)
            if mz in seen_iz or not (icz0 <= mz <= icz1):
                continue
            seen_iz.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, ixc, 3.85, mz, width=2.30, height=0.56, rod_top_y=canopy_rod_top_y(island_plat, mz), facing='z')
        # On even stations (`platformSide = -1`) where the adjacent island sits on +X (facing Car 01/02 left window),
        # also mount crisp window-facing hanging signs on that island so the window seat always sees operator signage!
        if ixc > 0.0 or 'windowSignAlongZs' in island_plat:
            seen_ix = set()
            for sz in island_plat.get('windowSignAlongZs', (-60.0, -24.0, -6.0, 14.0, 34.0)):
                if not (icz0 <= sz <= icz1):
                    continue
                mz = _snap_mid_bay(sz, icols, iblk)
                if mz in seen_ix or not (icz0 <= mz <= icz1):
                    continue
                seen_ix.add(mz)
                add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, ixc - iside * 0.55, 3.12, mz, width=2.35, height=0.58, rod_top_y=canopy_rod_top_y(island_plat, mz), facing='x')
        iclk_z = _snap_mid_bay(_clamp_z(-4.0, island_plat, 5.0), icols, iblk)
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, ixc, 3.85, iclk_z, radius=0.44, rod_top_y=canopy_rod_top_y(island_plat, iclk_z), facing='z')

    if extra_builder:
        extra_builder(arch, {
            'conc': bm_conc,
            'plinth': bm_plinth,
            'coping': bm_coping,
            'asphalt': bm_asphalt,
            'roof': bm_roof,
            'steel': bm_steel,
            'glass': bm_glass,
            'win': bm_win,
            'lamp': bm_lamp,
            'tactile': bm_tactile,
            'furn_steel': bm_furn_steel,
        })

    # Merge concrete/plinth/coping with subtle vertex-color tonal separation -> 1 draw call for all concrete/masonry!
    pal = hh.get('palette', {}) if hh else {}
    c_main = _hex_to_linear_rgba(pal.get('concretePrimaryHex', '#d0d4d8'), (0.82, 0.84, 0.86, 1.0))
    c_plinth = _hex_to_linear_rgba(pal.get('concretePlinthHex', '#8a8f96'), (0.42, 0.44, 0.47, 1.0))
    c_coping = (0.64, 0.66, 0.69, 1.0)
    bm_masonry = merge_bmeshes_with_colors([
        (bm_conc, c_main),
        (bm_plinth, c_plinth),
        (bm_coping, c_coping),
    ])

    masonry_mat_key = pal.get('masonryMaterial', 'concrete_arch')
    steel_mat_key = can_defaults.get('structureMaterial', 'steel_brushed')
    masonry_mat = mats.get(masonry_mat_key, mats['concrete_arch'])
    steel_mat = mats.get(steel_mat_key, mats['steel_brushed'])

    # Finalize structural meshes (8 draw calls)
    finish_bm_mesh('headhouse_and_plinth_concrete', bm_masonry, masonry_mat, grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('canopies_and_roofs_metal', bm_roof, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('canopies_and_headhouse_steel', bm_steel, steel_mat, grp_struct, uv_scale=0.50)
    finish_bm_mesh('canopies_and_facade_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_curtain_windows', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('canopy_overhead_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 11 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_steel, steel_mat, grp_detail, uv_scale=0.60)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('operator_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_tier2_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)
