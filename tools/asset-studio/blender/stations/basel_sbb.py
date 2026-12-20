"""
Chill Window 2.0 — Basel SBB (`basel-sbb`) Sculpted 1907 Neo-Baroque Swiss Hero Hub (`basel_sbb.py`).

Driven directly by `docs/landscape/stations/arch/basel-sbb.arch.json`, reusing the modular
architectural primitives in `station_tier2.py` and `station_common.py`:
  - Iconic 1907 Emil Faesch & Emmanuel La Roche Neo-Baroque pale Vosges/Bernese sandstone headhouse
    along Centralbahnplatz (`+X`) with rusticated arched ground colonnade, grand central triumphal
    entrance pavilion with broken baroque pediment & monumental SBB Mondaine facade clock, and
    twin octagonal copper-slate domed flanking pavilions topped with glazed lanterns & finials.
  - Multi-bay 1907 Swiss riveted steel-and-glass arched platform hall (Perronhalle) spanning tracks
    1–9 (`along ∈ [-28, +168]`, `left ∈ [-52, +10.4]`) plus concourse glass arcade to the headhouse,
    and west SBB butterfly canopies extending to `-286 m` for reversed-consist window-seat framing.
  - Reuses SBB borderless cobalt-blue signage (`Basel SBB`) and double-sided SBB Mondaine clocks
    from `zurich-hb`/`sargans`.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only basel-sbb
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
    add_mansard_roof,
    add_mondaine_clock,
    add_parabolic_truss_bay,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    add_vault_roof_strip,
    add_west_fanlight_screen,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    merge_bmeshes_with_colors,
    reset_scene,
)
from station_tier2 import (  # noqa: E402
    _hex_to_linear_rgba,
    _snap_mid_bay,
    add_tier2_elevator_kiosk,
    add_tier2_platform_deck,
    add_tier2_waiting_booth,
    add_tier2_wave_canopy,
    create_tier2_sockets,
)

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'basel-sbb.arch.json')


def _add_octagonal_baroque_dome(bm_roof, bm_stone, bm_glass, bm_steel, cx, cz, rx, rz, y_drum0, y_drum1, y_dome1, y_lantern1):
    """Build a sculpted Neo-Baroque octagonal stone drum, curved ogee/bell copper-slate dome, glazed lantern & spire."""
    segs = 8

    def ring_pts(rad_x, rad_z, y):
        pts = []
        for i in range(segs):
            a = (i + 0.5) * math.tau / segs
            pts.append((cx + math.cos(a) * rad_x, y, cz + math.sin(a) * rad_z))
        return pts

    def loft(bm, rings, cap_top=False):
        vrings = [[bm.verts.new(p) for p in r] for r in rings]
        for k in range(len(vrings) - 1):
            r0, r1 = vrings[k], vrings[k + 1]
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((r0[i], r1[i], r1[j], r0[j]))
        if cap_top:
            bm.faces.new(list(reversed(vrings[-1])))

    # 1. Stepped octagonal sandstone drum & cornice collar
    loft(bm_stone, [
        ring_pts(rx * 1.02, rz * 1.02, y_drum0),
        ring_pts(rx * 1.00, rz * 1.00, y_drum1 - 0.25),
        ring_pts(rx * 1.06, rz * 1.06, y_drum1),
    ], cap_top=True)

    # 2. Curved Neo-Baroque copper-slate bell dome (4 profiles for rich silhouette!)
    dh = y_dome1 - y_drum1
    dome_rings = [
        ring_pts(rx * 0.98, rz * 0.98, y_drum1),
        ring_pts(rx * 0.90, rz * 0.90, y_drum1 + dh * 0.32),
        ring_pts(rx * 0.68, rz * 0.68, y_drum1 + dh * 0.68),
        ring_pts(rx * 0.36, rz * 0.36, y_dome1),
    ]
    loft(bm_roof, dome_rings, cap_top=True)

    # 3. Glazed octagonal cupola lantern + miniature bell cap & bronze finial spire
    lr = min(rx, rz) * 0.30
    loft(bm_glass, [
        ring_pts(lr, lr, y_dome1 - 0.05),
        ring_pts(lr, lr, y_lantern1 - 0.45),
    ], cap_top=False)
    for i in range(segs):
        a = (i + 0.5) * math.tau / segs
        px = cx + math.cos(a) * lr * 1.04
        pz = cz + math.sin(a) * lr * 1.04
        add_quad_box(bm_steel, px - 0.12, px + 0.12, y_dome1, y_lantern1 - 0.35, pz - 0.12, pz + 0.12)
    loft(bm_roof, [
        ring_pts(lr * 1.18, lr * 1.18, y_lantern1 - 0.48),
        ring_pts(lr * 0.85, lr * 0.85, y_lantern1),
        ring_pts(0.22, 0.22, y_lantern1 + 1.15),
    ], cap_top=True)
    add_quad_box(bm_steel, cx - 0.09, cx + 0.09, y_lantern1 + 1.0, y_lantern1 + 2.55, cz - 0.09, cz + 0.09)


def _add_basel_neo_baroque_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, bm_clock, uv_clock, hh_cfg):
    """Build Basel SBB's 1907 Faesch & La Roche Neo-Baroque sandstone headhouse with twin domed pavilions."""
    main = hh_cfg['mainHallLocalM']
    x0, x1 = float(main['leftMin']), float(main['leftMax'])
    z0, z1 = float(main['alongMin']), float(main['alongMax'])
    plinth_y0 = float(hh_cfg.get('plinthDepthM', -1.6))
    eave_y = float(hh_cfg.get('eaveM', 12.8))
    roof_y = float(hh_cfg.get('roofTopM', 16.8))
    bay_w = float(hh_cfg.get('facadeRhythm', {}).get('bayWidthM', 6.4))

    # 1. Main Neo-Baroque sandstone wings & dressed plinths
    add_quad_box(bm_plinth, x0 - 0.45, x1 + 0.45, plinth_y0, 1.15, z0 - 0.45, z1 + 0.45)
    add_quad_box(bm_conc, x0, x1, 1.05, eave_y, z0, z1)
    add_quad_box(bm_plinth, x0 - 0.32, x1 + 0.32, 5.80, 6.35, z0 - 0.32, z1 + 0.32)
    add_quad_box(bm_plinth, x0 - 0.48, x1 + 0.48, eave_y - 0.50, eave_y + 0.24, z0 - 0.48, z1 + 0.48)
    add_mansard_roof(bm_roof, x0 - 0.35, x1 + 0.35, z0 - 0.35, z1 + 0.35, eave_y + 0.22, roof_y, inset_x=3.2, inset_z=3.4)

    # 2. Central Triumphal Entrance Hall (Centralbahnplatz focal arch, baroque pediment & grand SBB Mondaine clock)
    cp = hh_cfg['centralPavilion']
    cx0, cx1 = float(cp['leftMin']), float(cp['leftMax'])
    cz0, cz1 = float(cp['alongMin']), float(cp['alongMax'])
    czc = 0.5 * (cz0 + cz1)
    cp_eave = float(cp['eaveM'])
    cp_roof = float(cp['roofTopM'])
    ped_top = float(cp['pedimentTopM'])

    add_quad_box(bm_plinth, cx0 - 0.35, cx1 + 0.35, plinth_y0, 1.25, cz0 - 0.35, cz1 + 0.35)
    add_quad_box(bm_conc, cx0, cx1, 1.15, cp_eave, cz0, cz1)
    add_quad_box(bm_plinth, cx0 - 0.35, cx1 + 0.35, 6.20, 6.85, cz0 - 0.35, cz1 + 0.35)
    add_quad_box(bm_plinth, cx0 - 0.55, cx1 + 0.55, cp_eave - 0.55, cp_eave + 0.28, cz0 - 0.55, cz1 + 0.55)
    add_mansard_roof(bm_roof, cx0 - 0.40, cx1 + 0.40, cz0 - 0.40, cz1 + 0.40, cp_eave + 0.25, cp_roof, inset_x=3.4, inset_z=3.6)

    # Sculpted Neo-Baroque stepped pediment gable on Centralbahnplatz (+X) & platform (-X) faces
    for sign, fx in ((-1.0, cx0), (1.0, cx1)):
        pa, pb = sorted((fx - sign * 0.5, fx + sign * 0.65))
        add_quad_box(bm_conc, pa, pb, cp_eave + 0.15, cp_eave + 2.8, czc - 10.5, czc + 10.5)
        add_quad_box(bm_conc, pa, pb, cp_eave + 2.8, ped_top, czc - 6.8, czc + 6.8)
        add_quad_box(bm_plinth, pa - 0.15, pb + 0.15, ped_top - 0.35, ped_top + 0.35, czc - 7.3, czc + 7.3)
        # Triple monumental semicircular entrance portals & grand upper concourse arched windows
        for dz in (-10.0, 0.0, 10.0):
            add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, czc + dz - 2.6, czc + dz + 2.6, 1.25, 4.6, 2.4, 0.42, sign, segs=10)
            add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, czc + dz - 2.1, czc + dz + 2.1, 7.6, 11.4, 1.95, 0.38, sign, segs=10)

    # Monumental SBB Mondaine facade clock centered in the Centralbahnplatz Neo-Baroque pediment!
    add_mondaine_clock(bm_clock, uv_clock, bm_steel, cx1 + 0.78, cp_eave + 3.0, czc, radius=1.65, rod_top_y=cp_eave + 3.0, facing='x')

    # 3. Twin Neo-Baroque Domed Flanking Pavilions (iconic Basel SBB skyline signature!)
    for dp in hh_cfg['domedPavilions']:
        dzc = float(dp['alongCenter'])
        dhz = float(dp['halfZ'])
        dx0, dx1 = float(dp['leftMin']), float(dp['leftMax'])
        deave = float(dp['eaveM'])
        ddrum = float(dp['drumTopM'])
        ddome = float(dp['domeTopM'])
        dlan = float(dp['lanternTopM'])
        dxc = 0.5 * (dx0 + dx1)

        add_quad_box(bm_plinth, dx0 - 0.35, dx1 + 0.35, plinth_y0, 1.20, dzc - dhz - 0.35, dzc + dhz + 0.35)
        add_quad_box(bm_conc, dx0, dx1, 1.10, deave, dzc - dhz, dzc + dhz)
        add_quad_box(bm_plinth, dx0 - 0.35, dx1 + 0.35, 5.90, 6.50, dzc - dhz - 0.35, dzc + dhz + 0.35)
        add_quad_box(bm_plinth, dx0 - 0.50, dx1 + 0.50, deave - 0.50, deave + 0.25, dzc - dhz - 0.50, dzc + dhz + 0.50)

        # Octagonal stone drum + curved copper-slate Neo-Baroque bell dome + glazed cupola lantern
        _add_octagonal_baroque_dome(
            bm_roof, bm_conc, bm_glass, bm_steel,
            dxc, dzc, rx=0.44 * (dx1 - dx0), rz=0.84 * dhz,
            y_drum0=deave + 0.15, y_drum1=ddrum, y_dome1=ddome, y_lantern1=dlan,
        )

        # Paired semicircular arched openings on both +X and -X faces of each domed pavilion
        for sign, fx in ((-1.0, dx0), (1.0, dx1)):
            for dz in (-5.6, 5.6):
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, dzc + dz - 1.75, dzc + dz + 1.75, 1.35, 4.15, 1.65, 0.34, sign, segs=8)
                add_arch_opening_strip(bm_plinth, bm_win, 'x', fx, dzc + dz - 1.55, dzc + dz + 1.55, 7.10, 10.20, 1.45, 0.32, sign, segs=8)

    # 4. Rhythmic Arched Windows along connecting wings ([-10, +20] and [+60, +90])
    for sign, base_x in ((-1.0, x0), (1.0, x1)):
        for seg_a, seg_b in ((-8.0, 18.0), (62.0, 88.0)):
            wz = seg_a + 1.8
            while wz <= seg_b - 1.8:
                add_arch_opening_strip(bm_plinth, bm_win, 'x', base_x, wz - 1.35, wz + 1.35, 1.45, 3.95, 1.28, 0.28, sign, segs=6)
                add_arch_opening_strip(bm_plinth, bm_win, 'x', base_x, wz - 1.25, wz + 1.25, 6.85, 9.50, 1.20, 0.28, sign, segs=6)
                wz += bay_w

    # 5. Centralbahnplatz Glazed Entrance Canopy & Granite Promenade Apron
    fc = hh_cfg['forecourtCanopy']
    fx0, fx1 = float(fc['leftMin']), float(fc['leftMax'])
    fz0, fz1 = float(fc['alongMin']), float(fc['alongMax'])
    fy = float(fc['roofY'])
    fpitch = float(fc['columnPitchM'])
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz0, fz0 + 0.42)
    add_quad_box(bm_steel, fx0, fx1, fy - 0.18, fy + 0.24, fz1 - 0.42, fz1)
    add_quad_box(bm_steel, fx1 - 0.45, fx1, fy - 0.18, fy + 0.24, fz0, fz1)
    add_quad_box(bm_glass, fx0 + 0.25, fx1 - 0.25, fy + 0.06, fy + 0.12, fz0 + 0.25, fz1 - 0.25)
    col_x = fx1 - 1.4
    fz = fz0 + 4.0
    while fz <= fz1 - 3.0:
        add_quad_box(bm_plinth, col_x - 0.26, col_x + 0.26, plinth_y0, 0.45, fz - 0.26, fz + 0.26)
        add_quad_box(bm_steel, col_x - 0.15, col_x + 0.15, 0.40, fy - 0.12, fz - 0.15, fz + 0.15)
        add_quad_box(bm_steel, fx0, fx1, fy - 0.22, fy + 0.08, fz - 0.14, fz + 0.14)
        add_quad_box(bm_lamp, fx0 + 1.2, fx1 - 1.2, fy - 0.28, fy - 0.20, fz - 0.12, fz + 0.12)
        fz += fpitch

    apron = hh_cfg['forecourtApron']
    ax0, ax1 = float(apron['leftMin']), float(apron['leftMax'])
    az0, az1 = float(apron['alongMin']), float(apron['alongMax'])
    add_quad_box(bm_plinth, ax0, ax1, -1.20, -0.26, az0, az1)
    add_quad_box(bm_conc, ax0, ax0 + 3.2, -0.26, 0.16, z0 + 2.0, z1 - 2.0)

    # Paved station concourse promenade connecting Platform 1/2 (+9.8 m) to the Neo-Baroque headhouse (+18.0 m)
    add_quad_box(bm_plinth, 9.80, 18.00, -0.65, PLATFORM_TOP_Y - 0.04, -42.0, 126.0)
    add_quad_box(bm_conc, 9.80, 18.00, PLATFORM_TOP_Y - 0.05, PLATFORM_TOP_Y, -42.0, 126.0)


def _add_basel_perronhalle(bm_iron, bm_roof, bm_glass, bm_lamp, bm_plinth, shed_cfg):
    """Build Basel SBB's iconic 1907 multi-bay riveted steel-and-glass arched Perronhalle."""
    z0 = float(shed_cfg['alongMin'])
    z1 = float(shed_cfg['alongMax'])
    pitch = float(shed_cfg.get('bayPitchM', 16.0))
    bays = shed_cfg['bays']

    bay_zs = []
    zc = z0
    while zc <= z1 + 0.1:
        bay_zs.append(min(zc, z1))
        zc += pitch
    if abs(bay_zs[-1] - z1) > 1.0:
        bay_zs.append(z1)

    col_xs = set()
    for bay in bays:
        x0, x1 = float(bay['leftMin']), float(bay['leftMax'])
        ys, yc = float(bay['springY']), float(bay['crownY'])
        sky_frac = float(bay.get('skylightFrac', 0.45))

        add_vault_roof_strip(bm_roof, bm_glass, bm_iron, x0, x1, z0, z1, ys, yc, skylight_frac=sky_frac, segs=10)
        for bz in bay_zs:
            add_parabolic_truss_bay(bm_iron, x0, x1, bz, ys, yc, depth=0.72, segs=8, lattice=True)
            xc = 0.5 * (x0 + x1)
            add_quad_box(bm_lamp, xc - 0.14, xc + 0.14, ys + 0.18, ys + 0.28, bz - 2.6, bz + 2.6)

        add_west_fanlight_screen(bm_iron, bm_glass, x0, x1, z0, ys, yc, segs=10)
        add_west_fanlight_screen(bm_iron, bm_glass, x0, x1, z1, ys, yc, segs=10)
        add_quad_box(bm_iron, x0 - 0.16, x0 + 0.16, ys - 0.58, ys + 0.16, z0, z1)
        add_quad_box(bm_iron, x1 - 0.16, x1 + 0.16, ys - 0.58, ys + 0.16, z0, z1)
        col_xs.add((x0, ys))
        col_xs.add((x1, ys))

    for cx, ys in sorted(col_xs):
        for bz in bay_zs:
            add_quad_box(bm_plinth, cx - 0.32, cx + 0.32, -0.70, PLATFORM_TOP_Y + 0.68, bz - 0.32, bz + 0.32)
            add_quad_box(bm_iron, cx - 0.18, cx + 0.18, PLATFORM_TOP_Y + 0.65, ys - 0.20, bz - 0.18, bz + 0.18)
            add_quad_box(bm_iron, cx - 0.34, cx + 0.34, ys - 0.70, ys - 0.14, bz - 0.34, bz + 0.34)

    # Glazed concourse gallery roof connecting Perronhalle (+10.4 m) to the Neo-Baroque headhouse (+17.5 m)
    add_quad_box(bm_glass, 10.4, 17.5, 8.20, 8.28, -28.0, 122.0)
    for bz in bay_zs:
        if bz <= 122.0:
            add_beam_between(bm_iron, (10.4, 8.12, bz), (17.5, 8.12, bz), 0.16, 0.20)

    return bay_zs


def build_basel_sbb(out_path):
    with open(_ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('Hero_basel_sbb_Root')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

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
    bm_furn_steel = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    # 1. 1907 Neo-Baroque sandstone headhouse + twin domed pavilions + grand SBB facade clock
    hh = arch['headhouse']
    _add_basel_neo_baroque_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, bm_clock, uv_clock, hh)

    # 2. 1907 Swiss multi-bay riveted steel-and-glass Perronhalle
    shed_cfg = arch['trainShed']
    shed_z0, shed_z1 = float(shed_cfg['alongMin']), float(shed_cfg['alongMax'])
    shed_zs = _add_basel_perronhalle(bm_steel, bm_roof, bm_glass, bm_lamp, bm_plinth, shed_cfg)
    shed_tie_y = float(shed_cfg['bays'][0]['springY']) + 0.15

    # 3. Platforms & west SBB butterfly canopies (extending to -286 m for reversed-consist window framing!)
    can_defaults = arch['canopies']
    eave_h = float(can_defaults['eaveHeightAbovePlatformM'])
    crown_h = float(can_defaults['crownHeightAbovePlatformM'])
    sky_frac = float(can_defaults['skylightWidthFraction'])

    circ = arch.get('circulation', {})
    all_enclosures = []
    for k in circ.get('elevatorKiosks', []):
        all_enclosures.append((float(k['leftM']), float(k['alongM']), float(k.get('lengthZ', 9.0)) * 0.5 + 1.4))
    for wb in circ.get('waitingBooths', []):
        all_enclosures.append((float(wb['leftM']), float(wb['alongM']), float(wb.get('lengthZ', 7.0)) * 0.5 + 1.2))

    platforms = arch['platforms']
    plat_cols = {}
    plat_blocked = {}
    for p in platforms:
        add_tier2_platform_deck(bm_asphalt, bm_coping, bm_tactile, p)
        lx0, lx1 = float(p['leftMin']), float(p['leftMax'])
        blocked = [(az - hlen, az + hlen) for (ex, az, hlen) in all_enclosures if lx0 <= ex <= lx1]
        plat_blocked[p['name']] = blocked
        cols = []
        if 'canopyAlongMin' in p and 'canopyAlongMax' in p:
            cols.extend(add_tier2_wave_canopy(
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
                pitch=float(p.get('canopyPitchM', 16.0)),
                skylight_frac=sky_frac,
                archetype='butterfly',
                blocked_z_ranges=blocked,
            ))
        cols.extend(z for z in shed_zs if float(p['alongMin']) <= z <= float(p['alongMax']))
        cols = sorted(set(cols))
        plat_cols[p['name']] = cols

    # 4. Passerelle & Ost-Unterführung stair/lift kiosks + SBB glass waiting booths
    for k in circ.get('elevatorKiosks', []):
        add_tier2_elevator_kiosk(
            bm_furn_steel, bm_glass, bm_lamp,
            float(k['leftM']), float(k['alongM']),
            width_x=float(k.get('widthX', 2.2)), length_z=float(k.get('lengthZ', 9.0)),
            with_lift_tower=True,
        )
    for wb in circ.get('waitingBooths', []):
        add_tier2_waiting_booth(
            bm_furn_steel, bm_glass, bm_lamp,
            float(wb['leftM']), float(wb['alongM']),
            width_x=float(wb.get('widthX', 2.0)), length_z=float(wb.get('lengthZ', 7.0)),
        )

    # 5. SBB slatted benches, borderless SBB cobalt hanging signs & double-sided SBB Mondaine clocks
    butterfly_rod_y = PLATFORM_TOP_Y + eave_h + 0.25 * (crown_h - eave_h) - 0.06

    def rod_top_for(z_val):
        if shed_z0 <= z_val <= shed_z1:
            return shed_tie_y
        return butterfly_rod_y

    for p in platforms:
        if not p.get('hasDetailedFurniture'):
            continue
        pxc = 0.5 * (float(p['leftMin']) + float(p['leftMax']))
        pside = 1.0 if pxc >= 0.0 else -1.0
        pcols = plat_cols[p['name']]
        pblk = plat_blocked[p['name']]
        pz0, pz1 = float(p['alongMin']) + 8.0, float(p['alongMax']) - 8.0

        seen_b = set()
        for bz in (-264.0, -214.0, -158.0, -96.0, -14.0, 26.0, 68.0, 126.0):
            if not (pz0 <= bz <= pz1):
                continue
            mz = _snap_mid_bay(bz, pcols, pblk)
            if mz in seen_b or not (pz0 <= mz <= pz1):
                continue
            seen_b.add(mz)
            add_slatted_bench(bm_furn_steel, pxc, mz, yaw_deg=0.0)

        seen_wx = set()
        for sz in p.get('windowSignAlongZs', ()):
            if not (pz0 <= sz <= pz1):
                continue
            mz = _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wx or not (pz0 <= mz <= pz1):
                continue
            seen_wx.add(mz)
            rt = rod_top_for(mz)
            if shed_z0 <= mz <= shed_z1:
                add_quad_box(bm_steel, pxc - pside * 0.55 - 0.06, pxc - pside * 0.55 + 0.06, rt - 0.06, rt + 0.06, mz - 8.2, mz + 8.2)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc - pside * 0.55, 3.12, mz, width=2.45, height=0.58, rod_top_y=rt, facing='x')

        seen_wz = set()
        for sz in p.get('crossSignAlongZs', ()):
            if not (pz0 <= sz <= pz1):
                continue
            mz = _snap_mid_bay(sz, pcols, pblk)
            if mz in seen_wz or mz in seen_wx or not (pz0 <= mz <= pz1):
                continue
            seen_wz.add(mz)
            rt = rod_top_for(mz)
            if shed_z0 <= mz <= shed_z1:
                add_quad_box(bm_steel, pxc - 0.06, pxc + 0.06, rt - 0.06, rt + 0.06, max(shed_z0, mz - 8.2), min(shed_z1, mz + 8.2))
                add_quad_box(bm_steel, pxc - 1.4, pxc + 1.4, rt - 0.06, rt + 0.06, mz - 0.06, mz + 0.06)
            add_sbb_hanging_sign(bm_sign, uv_sign, bm_steel, pxc, 3.85, mz, width=2.55, height=0.60, rod_top_y=rt, facing='z')

        for clk_target, facing in ((28.0, 'z'), (-20.0, 'x'), (-256.0, 'x'), (76.0, 'z')):
            if not (pz0 <= clk_target <= pz1):
                continue
            cz = _snap_mid_bay(clk_target, pcols, pblk)
            if not (pz0 <= cz <= pz1):
                continue
            rt = rod_top_for(cz)
            cx_clk = pxc - pside * 1.05
            if shed_z0 <= cz <= shed_z1:
                add_quad_box(bm_steel, cx_clk - 0.05, cx_clk + 0.05, rt - 0.05, rt + 0.05, max(shed_z0, cz - 8.2), min(shed_z1, cz + 8.2))
            add_mondaine_clock(bm_clock, uv_clock, bm_steel, cx_clk, 3.85 if facing == 'z' else 3.60, cz, radius=0.44, rod_top_y=rt, facing=facing)

    pal = hh['palette']
    c_main = _hex_to_linear_rgba(pal['concretePrimaryHex'], (0.94, 0.87, 0.72, 1.0))
    c_plinth = _hex_to_linear_rgba(pal['concretePlinthHex'], (0.31, 0.27, 0.22, 1.0))
    c_coping = (0.64, 0.65, 0.67, 1.0)
    bm_masonry = merge_bmeshes_with_colors([
        (bm_conc, c_main),
        (bm_plinth, c_plinth),
        (bm_coping, c_coping),
    ])

    finish_bm_mesh('headhouse_and_plinth_sandstone', bm_masonry, mats[pal['masonryMaterial']], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('shed_and_domes_roof', bm_roof, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('shed_and_canopies_iron', bm_steel, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('shed_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_curtain_windows', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('canopy_overhead_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    finish_bm_mesh('furniture_benches_kiosks', bm_furn_steel, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('operator_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_tier2_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'basel-sbb.hero.glb')
    build_basel_sbb(out)
