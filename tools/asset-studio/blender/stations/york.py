"""
Chill Window 2.0 — York (`york`) Sculpted Victorian ECML Hero Station (`york.py`).

Driven directly by `docs/landscape/stations/arch/york.arch.json`, reusing the modular architectural
primitives in `station_tier2.py` and `station_common.py`:
  - Grade II* 1877 Victorian Scarborough yellow-brick & Yorkshire sandstone headhouse + Station Road
    glazed porte-cochère canopy & stone forecourt terrace.
  - Iconic 3-bay curved-rib open-web wrought-iron & glass arched train shed spanning the East Coast
    Main Line (`along ∈ [-178, +80]`, `left ∈ [-32.4, +39.8]`) with fluted Victorian iron colonnades,
    continuous glazed barrel skylights, raised ventilation ridge monitors, and ornate arched glazed
    north & south end-gable fanlight screens.
  - North heritage platform canopies extending to `-286 m` for reversed-consist window-seat framing,
    strictly clear of Track 1 (`[-1.62, +1.62]`) & Track 2 (`[-10.38, -7.14]`) and ending player island
    at `+48 m` ahead of Track 2's S-curve.
  - Crisp UK / LNER National Rail hanging signage and double-sided Victorian station clocks.

Runs headless in Blender 5.3 via:
  node tools/asset-studio/build-station-hero.mjs --only york
"""

import json
import os
import sys
import bmesh

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_beam_between,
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
    add_tier2_headhouse,
    add_tier2_platform_deck,
    add_tier2_waiting_booth,
    add_tier2_wave_canopy,
    create_tier2_sockets,
)

_REPO_ROOT = os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..'))
_ARCH_PATH = os.path.join(_REPO_ROOT, 'docs', 'landscape', 'stations', 'arch', 'york.arch.json')


def _add_york_curved_rib_train_shed(bm_iron, bm_roof, bm_glass, bm_lamp, bm_plinth, shed_cfg):
    """Build York's iconic 3-bay 1877 curved-rib wrought-iron & glass arched train shed."""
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
        sky_frac = float(bay.get('skylightFrac', 0.46))

        # Continuous vaulted slate haunches + wide central glass barrel skylight + ridge monitor
        add_vault_roof_strip(bm_roof, bm_glass, bm_iron, x0, x1, z0, z1, ys, yc, skylight_frac=sky_frac, segs=12)

        # Open-web curved-rib wrought-iron lattice arch trusses & warm pendant luminaires
        for bz in bay_zs:
            add_parabolic_truss_bay(bm_iron, x0, x1, bz, ys, yc, depth=0.78, segs=10, lattice=True)
            xc = 0.5 * (x0 + x1)
            add_quad_box(bm_lamp, xc - 0.14, xc + 0.14, ys + 0.18, ys + 0.28, bz - 2.6, bz + 2.6)

        # Ornate glazed semicircular end-gable fanlight screens at BOTH north (-Z) and south (+Z) portals
        add_west_fanlight_screen(bm_iron, bm_glass, x0, x1, z0, ys, yc, segs=10)
        add_west_fanlight_screen(bm_iron, bm_glass, x0, x1, z1, ys, yc, segs=10)

        # Longitudinal eaves spandrel arcade girders along bay edges
        add_quad_box(bm_iron, x0 - 0.18, x0 + 0.18, ys - 0.65, ys + 0.18, z0, z1)
        add_quad_box(bm_iron, x1 - 0.18, x1 + 0.18, ys - 0.65, ys + 0.18, z0, z1)

        if x0 < 38.0:
            col_xs.add((x0, ys))
        if x1 < 38.0:
            col_xs.add((x1, ys))

    # Victorian fluted cast-iron colonnades seated on dressed Yorkshire stone plinths (100% clear of Tracks 1 & 2!)
    for cx, ys in sorted(col_xs):
        for bz in bay_zs:
            # Grounded stone pedestal plunging below platform/ballast + slender iron shaft + capital haunches
            add_quad_box(bm_plinth, cx - 0.34, cx + 0.34, -0.70, PLATFORM_TOP_Y + 0.72, bz - 0.34, bz + 0.34)
            add_quad_box(bm_iron, cx - 0.19, cx + 0.19, PLATFORM_TOP_Y + 0.68, ys - 0.20, bz - 0.19, bz + 0.19)
            add_quad_box(bm_iron, cx - 0.36, cx + 0.36, ys - 0.75, ys - 0.15, bz - 0.36, bz + 0.36)
            # Longitudinal arched spandrel braces flanking each column
            if bz + 3.2 <= z1:
                add_beam_between(bm_iron, (cx, ys - 1.65, bz), (cx, ys - 0.45, bz + 2.6), 0.12, 0.14)
            if bz - 3.2 >= z0:
                add_beam_between(bm_iron, (cx, ys - 1.65, bz), (cx, ys - 0.45, bz - 2.6), 0.12, 0.14)

    return bay_zs


def build_york(out_path):
    with open(_ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('Hero_york_Root')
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

    # 1. Historic Victorian yellow-brick headhouse & Station Road porte-cochère
    hh = arch['headhouse']
    add_tier2_headhouse(bm_conc, bm_plinth, bm_steel, bm_roof, bm_glass, bm_win, bm_lamp, hh)

    # 2. Iconic 3-bay curved-rib wrought-iron & glass train shed
    shed_cfg = arch['trainShed']
    shed_z0, shed_z1 = float(shed_cfg['alongMin']), float(shed_cfg['alongMax'])
    shed_zs = _add_york_curved_rib_train_shed(bm_steel, bm_roof, bm_glass, bm_lamp, bm_plinth, shed_cfg)
    shed_tie_y = float(shed_cfg['bays'][1]['springY']) + 0.15

    # 3. Platforms & north approach heritage canopies (outside shed for reversed-consist Car 02!)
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
                archetype='historic-arch',
                blocked_z_ranges=blocked,
            ))
        cols.extend(z for z in shed_zs if float(p['alongMin']) <= z <= float(p['alongMax']))
        cols = sorted(set(cols))
        plat_cols[p['name']] = cols

    # 4. Subway stair/lift kiosks & enclosed glass waiting booths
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

    # 5. Benches, UK/LNER hanging signage & double-sided Victorian station clocks
    def rod_top_for(z_val):
        if shed_z0 <= z_val <= shed_z1:
            return shed_tie_y
        return PLATFORM_TOP_Y + crown_h - 0.15

    for p in platforms:
        if not p.get('hasDetailedFurniture'):
            continue
        pxc = 0.5 * (float(p['leftMin']) + float(p['leftMax']))
        pside = 1.0 if pxc >= 0.0 else -1.0
        pcols = plat_cols[p['name']]
        pblk = plat_blocked[p['name']]
        pz0, pz1 = float(p['alongMin']) + 8.0, float(p['alongMax']) - 8.0

        seen_b = set()
        for bz in (-264.0, -214.0, -158.0, -96.0, -22.0, 12.0, 34.0, 62.0):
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
            # Inside shed, hang from longitudinal overhead iron tie beam spanning the bay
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

        for clk_target, facing in ((22.0, 'z'), (-26.0, 'x'), (-256.0, 'x')):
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

    # Grand Victorian clock on Station Road (+X) central pavilion facade (rod_top_y=y emits both dials cleanly!)
    add_mondaine_clock(bm_clock, uv_clock, bm_steel, 61.95, 13.8, -23.0, radius=1.25, rod_top_y=13.8, facing='x')

    pal = hh['palette']
    c_main = _hex_to_linear_rgba(pal['concretePrimaryHex'], (0.90, 0.80, 0.56, 1.0))
    c_plinth = _hex_to_linear_rgba(pal['concretePlinthHex'], (0.32, 0.28, 0.20, 1.0))
    c_coping = (0.64, 0.62, 0.58, 1.0)
    bm_masonry = merge_bmeshes_with_colors([
        (bm_conc, c_main),
        (bm_plinth, c_plinth),
        (bm_coping, c_coping),
    ])

    finish_bm_mesh('headhouse_and_plinth_stone', bm_masonry, mats[pal['masonryMaterial']], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('shed_and_roofs_slate', bm_roof, mats['roof_slate'], grp_struct, uv_scale=0.30)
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
    out = args[0] if args else os.path.join(_REPO_ROOT, 'public', 'stations', 'york.hero.glb')
    build_york(out)
