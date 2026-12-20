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
    add_beam_between,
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
      - 'butterfly': Classic regional V-wing butterfly steel & glass canopy.
      - 'cantilever-glass': Sleek flat-pitched cantilevered glass-and-steel canopy.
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
    sky_hw = hw * max(0.18, min(0.50, skylight_frac))

    def profile_y(t_abs):
        """Height profile across half-width t_abs in [0, 1] (0 = spine, 1 = eave)."""
        if archetype == 'butterfly':
            # Low central valley, rising outward eaves
            return y_eave + rise * (0.25 + 0.75 * t_abs)
        if archetype == 'cantilever-glass':
            # Gentle linear pitch from spine to eaves
            return y_crown - rise * 0.65 * t_abs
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

    y_fork = y_eave - 1.35
    segs = 6 if archetype == 'oebb-wave-arch' else 4

    def is_blocked(z_val):
        return any(a <= z_val <= b for (a, b) in blocked_z_ranges)

    for cz in col_zs:
        if not is_blocked(cz):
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
        for i in range(segs + 1):
            t = -1.0 + 2.0 * (i / segs)
            pt = (xc + hw * t, profile_y(abs(t)) - 0.08, cz)
            if prev is not None:
                add_beam_between(bm_steel, prev, pt, 0.14, 0.20)
            prev = pt

        # Recessed warm-white LED linear luminaire bay along central spine
        lum_y = profile_y(0.0) - 0.28
        add_quad_box(bm_steel, xc - 0.14, xc + 0.14, lum_y + 0.04, lum_y + 0.14, cz - 3.6, cz + 3.6)
        add_quad_box(bm_lamp, xc - 0.10, xc + 0.10, lum_y, lum_y + 0.06, cz - 3.4, cz + 3.4)

    # 2. Continuous longitudinal roof deck strips (central glass skylight + sculpted metal wing haunches)
    strip_ts = (-1.0, -0.66, -skylight_frac, skylight_frac, 0.66, 1.0)
    thick = 0.11
    for i in range(len(strip_ts) - 1):
        t0, t1 = strip_ts[i], strip_ts[i + 1]
        tm = 0.5 * (t0 + t1)
        is_glass = abs(tm) < skylight_frac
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
    ys = profile_y(skylight_frac)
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


def add_tier2_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh_cfg):
    """
    Build a parametric Tier 2 modern regional concrete-and-glass headhouse concourse wing
    (modeled on Wilhelm Holzbauer's 2004 Linz Hbf and adaptable to modern European/Asian hubs):
      - Deep foundation plinth plunging <= -1.6 m below railhead y = 0.
      - Architectural concrete core piers, floor slab edge spandrels, and full-height curtain wall.
      - Curtain-wall glazing mounted strictly IN FRONT of backing structural core (+0.14 m proud)
        so daylight reflections & dusk/night interior warmth NEVER occlude behind solid concrete!
      - Cantilevered silver-steel roof overhang + glazed clerestory skylight monitor.
      - Optional cantilevered forecourt canopy (e.g. Linz Bahnhofplatz roof) & paved plaza apron.
    """
    main = hh_cfg.get('mainHallLocalM') or hh_cfg['footprintLocalM']
    x0, x1 = float(main['leftMin']), float(main['leftMax'])
    z0, z1 = float(main['alongMin']), float(main['alongMax'])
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
    ez0 = 0.5 * (z0 + z1) - 22.0
    ez1 = 0.5 * (z0 + z1) + 22.0
    if ez0 > z0 + 6.0 and ez1 < z1 - 6.0:
        add_quad_box(bm_conc, x1 - 0.2, x1 + 1.05, 0.90, eave_y + 0.3, ez0 - 1.2, ez0 + 0.6)
        add_quad_box(bm_conc, x1 - 0.2, x1 + 1.05, 0.90, eave_y + 0.3, ez1 - 0.6, ez1 + 1.2)
        add_quad_box(bm_roof, x1 - 0.2, x1 + 1.15, eave_y - 0.45, eave_y + 0.55, ez0 - 1.2, ez1 + 1.2)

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
        col_x = fx1 - 3.2
        fz = fz0 + 6.0
        while fz <= fz1 - 4.0:
            add_quad_box(bm_plinth, col_x - 0.32, col_x + 0.32, plinth_y0, 0.45, fz - 0.32, fz + 0.32)
            add_quad_box(bm_steel, col_x - 0.20, col_x + 0.20, 0.40, fy - 0.15, fz - 0.20, fz + 0.20)
            add_quad_box(bm_steel, fx0, fx1, fy - 0.26, fy + 0.10, fz - 0.18, fz + 0.18)
            add_quad_box(bm_lamp, fx0 + 2.5, fx1 - 2.5, fy - 0.32, fy - 0.22, fz - 0.14, fz + 0.14)
            fz += fpitch

    # 5. Bahnhofplatz Granite / Concrete Forecourt Plaza Apron
    apron = hh_cfg.get('forecourtApron')
    if apron:
        ax0, ax1 = float(apron['leftMin']), float(apron['leftMax'])
        az0, az1 = float(apron['alongMin']), float(apron['alongMax'])
        add_quad_box(bm_plinth, ax0, ax1, -1.20, -0.26, az0, az1)
        # Subtle entry terrace step along the headhouse entrance facade
        add_quad_box(bm_conc, ax0, ax0 + 4.5, -0.26, 0.16, z0 + 4.0, z1 - 4.0)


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


def create_tier2_sockets(root, arch):
    """Create canonical socket_* Empties (sign, clock, <=2 canopy lights, 4 travelers, footprint & exclude boxes)."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    platforms = arch.get('platforms', [])
    player_plat = next((p for p in platforms if p.get('role') == 'player'), platforms[0] if platforms else None)
    island_plat = next((p for p in platforms if p.get('role') == 'island'), None)
    pxc = 0.5 * (player_plat['leftMin'] + player_plat['leftMax']) if player_plat else 5.24
    ixc = 0.5 * (island_plat['leftMin'] + island_plat['leftMax']) if island_plat else -8.58
    op = str(arch.get('signageAndFurniture', {}).get('operator', 'regional')).lower()

    # Signage sockets
    make_socket('socket_sign_0', (pxc - 0.4, 3.35, -1.5), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_station_sign'})
    make_socket('socket_sign_1', (pxc - 0.4, 3.35, 16.0), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_station_sign'})
    make_socket('socket_sign_2', (ixc, 3.80, 10.0), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_sector_sign'})

    # Station clock sockets
    make_socket('socket_clock_0', (pxc - 1.0, 3.85, 7.4), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_clock'})
    make_socket('socket_clock_1', (ixc, 3.85, 6.0), rot_y=0.0, parent=sock_grp, extras={'kind': f'{op}_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (pxc - 0.7, 4.65, -17.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (pxc - 0.7, 4.65, 10.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    make_socket('socket_traveler_0', (pxc - 1.45, PLATFORM_TOP_Y, -16.2), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (pxc - 0.55, PLATFORM_TOP_Y, -4.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (pxc - 1.55, PLATFORM_TOP_Y, 12.5), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (ixc + 1.15, PLATFORM_TOP_Y, -4.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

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

    # 2. All OSM-aligned island/side platforms & sculpted wave-arch/butterfly canopies
    can_defaults = arch.get('canopies', {})
    eave_h = float(can_defaults.get('eaveHeightAbovePlatformM', 4.55))
    crown_h = float(can_defaults.get('crownHeightAbovePlatformM', 5.55))
    sky_frac = float(can_defaults.get('skylightWidthFraction', 0.34))
    rod_top = PLATFORM_TOP_Y + crown_h - 0.15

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
        if 'canopyAlongMin' in p and 'canopyAlongMax' in p:
            plat_cols[p['name']] = add_tier2_wave_canopy(
                bm_steel,
                bm_roof,
                bm_glass,
                bm_lamp,
                lx0,
                lx1,
                float(p['canopyAlongMin']),
                float(p['canopyAlongMax']),
                eave_h=eave_h,
                crown_h=crown_h,
                pitch=float(p.get('canopyPitchM', can_defaults.get('columnPitchM', 16.0))),
                skylight_frac=sky_frac,
                archetype=p.get('canopyType', can_defaults.get('archetype', 'oebb-wave-arch')),
                blocked_z_ranges=blocked,
            )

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
    #    Every sign & clock snaps strictly to a column-free mid-bay so zero Y-columns ever bisect signage!
    player_plat = next((p for p in platforms if p.get('role') == 'player'), platforms[0] if platforms else None)
    island_plat = next((p for p in platforms if p.get('role') == 'island'), None)
    if player_plat:
        pxc = 0.5 * (float(player_plat['leftMin']) + float(player_plat['leftMax']))
        pcols = plat_cols.get(player_plat['name'], [])
        pblk = plat_blocked.get(player_plat['name'], [])
        for bz in (-210.0, -132.0, -64.0, -10.0, 6.0, 26.0, 86.0):
            add_slatted_bench(bm_furn_steel, pxc, _snap_mid_bay(bz, pcols, pblk), yaw_deg=0.0)
        # Window-facing hanging signs (snapped to mid-bay, readable from Car 01/02 window seat looking +X!)
        seen_wx = set()
        for sz in (-124.0, -98.0, -66.0, -24.0, -8.0, 14.0, 42.0):
            mz = _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wx:
                continue
            seen_wx.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc - 0.55, 3.12, mz, width=2.45, height=0.58, rod_top_y=rod_top, facing='x')
        # Cross-platform hanging signs (directly readable in platform eye-level view looking +Z!)
        seen_wz = set()
        for sz in (-52.0, -12.0, 18.0, 46.0):
            mz = _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wz:
                continue
            seen_wz.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc, 3.85, mz, width=2.55, height=0.60, rod_top_y=rod_top, facing='z')
        # Double-sided station clocks (strictly mid-bay & offset from signs!)
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, pxc - 1.05, 3.85, _snap_mid_bay(4.0, pcols, pblk), radius=0.44, rod_top_y=rod_top, facing='z')
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, pxc - 1.05, 3.60, _snap_mid_bay(-28.0, pcols, pblk), radius=0.44, rod_top_y=rod_top, facing='x')

    if island_plat:
        ixc = 0.5 * (float(island_plat['leftMin']) + float(island_plat['leftMax']))
        icols = plat_cols.get(island_plat['name'], [])
        iblk = plat_blocked.get(island_plat['name'], [])
        for bz in (-195.0, -124.0, -62.0, -12.0, 16.0):
            add_slatted_bench(bm_furn_steel, ixc, _snap_mid_bay(bz, icols, iblk), yaw_deg=0.0)
        seen_iz = set()
        for sz in (-74.0, -18.0, 10.0, 44.0):
            mz = _snap_mid_bay(sz, icols, iblk)
            if mz in seen_iz:
                continue
            seen_iz.add(mz)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, ixc, 3.85, mz, width=2.30, height=0.56, rod_top_y=rod_top, facing='z')
        add_mondaine_clock(bm_clock, uv_clock, bm_steel, ixc, 3.85, _snap_mid_bay(-4.0, icols, iblk), radius=0.44, rod_top_y=rod_top, facing='z')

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

    # Finalize structural meshes (8 draw calls)
    finish_bm_mesh('headhouse_and_plinth_concrete', bm_masonry, mats['concrete_arch'], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('canopies_and_roofs_metal', bm_roof, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('canopies_and_headhouse_steel', bm_steel, mats['steel_brushed'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('canopies_and_facade_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_curtain_windows', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('canopy_overhead_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 11 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_steel, mats['steel_brushed'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('operator_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_tier2_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)
