"""
Chill Window 2.0 — Blender 5.3.0 Authentic SBB Giruno (RABe 501) Foundry (`build_train.py`)

Faithfully modeled from real multi-angle SBB RABe 501 Giruno photographs:
  - public/models/train/locomotive.glb    (SBB Giruno aerodynamic driving power car — reused mirrored 180 deg at Car 16 rear!)
  - public/models/train/coach-lounge.glb  (Car 02 SBB Giruno 1st Class Saloon: 7x 1.62m rectangular windows on exact 2.20m bay pitch, 0.58m solid white piers, raised 2+1 plinths, frosted luggage racks, bright dual-cove ceiling)
  - public/models/train/coach-sleeper.glb (Car 04 Nightjet New Generation Sleeper & Mini Cabins: Zone A lower-level Abteil windows + solid upper curved alcove wall; Zone B two-tier stacked small rounded-rectangle Mini Cabin windows; +X corridor panoramic windows & handrail)
  - public/models/train/coach-cafe.glb    (Car 07 SBB Giruno Restaurant / Speisewagen: bold wide SBB Signal Red exterior window band, 2.20m 1-to-1 aligned dining windows, crisp matte-white piers, bright sculpted white dual-cove ceiling & overhead coat rails)

Hard Invariants:
  - 100% NON-WOOD interior & exterior architecture.
  - Preserves ALL required runtime node names:
    `roof`, `wall_left`, `wall_right`, `window_left`, `window_right`, `floor_chassis`,
    `bogies` (`wheel_axle_0..3`), `end_bulkheads`, `gangway_bellows`,
    `vest_door_leaf_*`, `pane_vest_door_*`.

Coordinate Convention:
  +X = Left (hero platform/window side), +Y = Up (y=0 is rail top), +Z = Forward (prow).
  Standard Gauge = 1.435m (HALF_GAUGE = 0.7175m).
  Carriage Length = 18.0m, Width = 3.04m, Floor Top = 1.08m, Bogie Z = +/-6.2m.
"""

import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from foundry_common import (
    add_box,
    add_cylinder,
    add_extruded_polygon_x,
    add_lathe,
    add_loft,
    add_rounded_frame,
    add_rounded_pane,
    add_tube,
    add_wall_with_openings,
    export_glb,
    get_foundry_materials,
    make_group,
    make_socket,
    reset_scene,
)

HALF_GAUGE = 0.7175
CAR_LENGTH = 18.0
CAR_HALF_L = CAR_LENGTH * 0.5
CAR_WIDTH = 3.04
CAR_HALF_W = CAR_WIDTH * 0.5
FLOOR_Y = 1.08
WHEEL_R = 0.44
BOGIE_OFFSET_Z = 6.2
AXLE_SPREAD = 1.35  # half the 2700 mm SMILE trailer wheelbase


def build_modern_air_bogies(mats, parent, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z)):
    """Sculpted Stadler SMILE / SBB Giruno high-speed air-suspension bogies with coil-spring housings,
    machined disc brake rotors, angled hydraulic yaw dampers, and railhead-seated `wheel_axle_0..3`."""
    bogies_group = make_group('bogies', (0, 0, 0), parent=parent)
    steel = mats['ext_dark_steel']
    w_steel = mats['ext_wheel_steel']
    alu = mats['ext_ivory']
    iron = mats['cast_iron']
    rubber = mats['ext_rubber']
    chrome = mats['ext_wheel_steel']

    air_bellows_prof = [
        (0.001, 0.0), (0.145, 0.0), (0.160, 0.03), (0.175, 0.09),
        (0.155, 0.14), (0.175, 0.19), (0.158, 0.24), (0.145, 0.26), (0.001, 0.26),
    ]
    coil_spring_prof = [
        (0.048, 0.0), (0.068, 0.015), (0.052, 0.032), (0.068, 0.050),
        (0.052, 0.068), (0.068, 0.086), (0.052, 0.104), (0.068, 0.122),
        (0.050, 0.140), (0.066, 0.156), (0.048, 0.170),
    ]

    axle_idx = 0
    for b_idx, bz in enumerate(bogie_zs):
        b_node = make_group(f'bogie_{b_idx}', (0, 0, bz), parent=bogies_group)

        add_box(f'bolster_{b_idx}', (2.06, 0.22, 0.58), (0, 0.68, 0), material=steel, parent=b_node, bevel=0.020)
        add_cylinder(f'kingpin_{b_idx}', 0.22, 0.14, (0, 0.84, 0), segments=14, material=iron, parent=b_node)

        for sx in (-0.42, 0.42):
            add_box(f'tiebar_{b_idx}_{sx:+.1f}', (0.065, 0.075, 2.24), (sx, 0.56, 0), material=steel, parent=b_node, bevel=0.008)

        for side_s in (-1, 1):
            fx = side_s * (HALF_GAUGE + 0.26)
            sf_poly = [
                (-1.40, 0.42), (-1.34, 0.64), (-0.78, 0.68), (-0.42, 0.74),
                (0.42, 0.74), (0.78, 0.68), (1.34, 0.64), (1.40, 0.42),
                (1.18, 0.37), (1.18, 0.52), (0.84, 0.52), (0.68, 0.36),
                (-0.68, 0.36), (-0.84, 0.52), (-1.18, 0.52), (-1.18, 0.37),
            ]
            add_extruded_polygon_x(
                f'sideframe_{b_idx}_{side_s:+.0f}', [(z*AXLE_SPREAD/1.05,y) for z,y in sf_poly], 0.125,
                pos=(fx, 0, 0), material=steel, parent=b_node, bevel=0.012, bevel_segments=1
            )

            # Secondary pneumatic air-spring bellows + brushed-aluminum top crown
            add_lathe(
                f'air_bellows_{b_idx}_{side_s:+.0f}', air_bellows_prof, segments=14,
                pos=(fx, 0.52, 0.0), material=rubber, parent=b_node, smooth=True, smooth_angle_deg=55.0
            )
            add_cylinder(f'air_cap_t_{b_idx}_{side_s:+.0f}', 0.168, 0.030, (fx, 0.79, 0.0), segments=14, material=alu, parent=b_node)
            add_cylinder(f'air_cap_b_{b_idx}_{side_s:+.0f}', 0.168, 0.028, (fx, 0.51, 0.0), segments=14, material=iron, parent=b_node)

            # High-speed hydraulic yaw damper (outer dark cylinder + bright chrome piston rod + carbody bracket)
            add_tube(
                f'yaw_damper_body_{b_idx}_{side_s:+.0f}',
                [(fx + side_s * 0.095, 0.66, -0.44), (fx + side_s * 0.095, 0.72, 0.08)],
                radius=0.034, radial_segments=8, material=iron, parent=b_node
            )
            add_tube(
                f'yaw_damper_rod_{b_idx}_{side_s:+.0f}',
                [(fx + side_s * 0.095, 0.72, 0.06), (fx + side_s * 0.095, 0.79, 0.52)],
                radius=0.018, radial_segments=8, material=chrome, parent=b_node
            )
            add_box(
                f'yaw_damper_brk_{b_idx}_{side_s:+.0f}', (0.065, 0.095, 0.11),
                (fx + side_s * 0.085, 0.80, 0.52), material=alu, parent=b_node, bevel=0.008
            )

            for az in (-AXLE_SPREAD, AXLE_SPREAD):
                # Sculpted primary axlebox housing + machined bearing end-cap + bolt flange
                add_box(f'axlebox_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.19, 0.23, 0.26), (fx + side_s * 0.025, WHEEL_R, az), material=iron, parent=b_node, bevel=0.018)
                add_cylinder(
                    f'axlecap_{b_idx}_{side_s:+.0f}_{az:+.1f}', 0.074, 0.044,
                    (fx + side_s * 0.112, WHEEL_R, az), rot=(0, 0, math.pi * 0.5),
                    segments=12, material=alu, parent=b_node
                )
                # Visible primary steel coil-spring housing flanking each axlebox!
                for cz_off in (-0.17, 0.17):
                    add_lathe(
                        f'pri_coil_{b_idx}_{side_s:+.0f}_{az:+.1f}_{cz_off:+.2f}', coil_spring_prof, segments=10,
                        pos=(fx + side_s * 0.02, WHEEL_R + 0.05, az + cz_off), material=w_steel, parent=b_node, smooth=True
                    )
                # Brake caliper clamp housing straddling the machined disc brake rotor
                shoe_z = az - (0.42 if az > 0 else -0.42)
                add_box(f'brake_caliper_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.14, 0.22, 0.11), (side_s * HALF_GAUGE, WHEEL_R + 0.04, shoe_z), material=iron, parent=b_node, bevel=0.010)
                add_box(f'caliper_actuator_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.10, 0.11, 0.14), (side_s * (HALF_GAUGE - 0.18), WHEEL_R + 0.06, shoe_z), material=alu, parent=b_node, bevel=0.010)

        for az in (-AXLE_SPREAD, AXLE_SPREAD):
            w_pivot = make_group(f'wheel_axle_{axle_idx}', (0, WHEEL_R, bz + az), parent=bogies_group)
            axle_idx += 1

            add_cylinder(
                f'axle_shaft_{axle_idx}', 0.072, HALF_GAUGE * 2.0 + 0.44,
                (0, 0, 0), rot=(0, 0, math.pi * 0.5), segments=10, material=steel, parent=w_pivot
            )
            # Twin axle-mounted + wheel-cheek machined steel disc brake rotors
            for dx in (-0.36, 0.36):
                add_cylinder(
                    f'brakedisc_{axle_idx}_{dx:+.2f}', 0.29, 0.046,
                    (dx, 0, 0), rot=(0, 0, math.pi * 0.5), segments=16, material=chrome, parent=w_pivot
                )
            for side_s in (-1, 1):
                wheel_prof = [
                    (0.072, -0.072), (0.14, -0.072), (0.15, -0.040), (0.35, -0.032),
                    (0.365, -0.066), (WHEEL_R - 0.008, -0.066), (WHEEL_R, 0.042),
                    (WHEEL_R + 0.034, 0.056), (WHEEL_R + 0.034, 0.072), (WHEEL_R - 0.015, 0.080),
                    (0.36, 0.076), (0.34, 0.036), (0.15, 0.042), (0.14, 0.072), (0.072, 0.072),
                ]
                rot_z = math.pi * 0.5 if side_s > 0 else -math.pi * 0.5
                add_lathe(
                    f'wheel_{axle_idx}_{side_s:+.0f}', wheel_prof, segments=20,
                    pos=(side_s * HALF_GAUGE, 0, 0), rot=(0, 0, rot_z),
                    material=w_steel, parent=w_pivot, smooth=True, smooth_angle_deg=48.0
                )
                # Outer wheel-web cheek brake disc ring visible through bogie sideframe cutouts
                add_cylinder(
                    f'wheel_cheek_disc_{axle_idx}_{side_s:+.0f}', 0.30, 0.018,
                    (side_s * (HALF_GAUGE + 0.048), 0, 0), rot=(0, 0, math.pi * 0.5),
                    segments=16, material=chrome, parent=w_pivot
                )

    return bogies_group


def build_articulated_gangway(mats, parent, z_pos, tag, span_m=0.48):
    """Full-body-profile corrugated Jacobs neoprene inter-car gangway bellows bridging the 0.85m
    inter-car gap flush from underbody skirt to roof shroud with ZERO daylight seam."""
    rubber = mats['ext_rubber']
    graphite = mats['ext_slate_dark']
    alu = mats['ext_ivory']
    n_ribs = 5
    z_dir = 1.0 if z_pos > 0 else -1.0
    step_z = span_m / n_ribs

    # Full-profile outer corrugated neoprene accordion diaphragm (2.74m wide x 2.44m tall)
    for i in range(n_ribs):
        rz = z_pos + z_dir * (step_z * 0.45 + i * step_z)
        is_crest = (i % 2 == 0)
        w = 2.74 if is_crest else 2.56
        h = 2.44 if is_crest else 2.30
        add_rounded_frame(
            f'bellows_rib_{tag}_{i}', inner_w=w - 0.28, inner_h=h - 0.28,
            frame_w=0.15, depth=step_z * 0.86, corner_r=0.28, corner_seg=4,
            pos=(0, 2.26, rz), material=rubber, parent=parent, bevel=0.008
        )
    # Solid dark inner gangway tunnel core sealing any curve articulation sliver completely
    add_box(
        f'bellows_core_{tag}', (2.46, 2.26, span_m + 0.04),
        (0, 2.24, z_pos + z_dir * (span_m * 0.5)), material=rubber, parent=parent, bevel=0.0
    )
    # Lower under-gangway skirt apron + roof fairing bridge cap flush with unified 2.02m roof trough (y_top = 3.58m)
    add_box(
        f'bellows_roof_apron_{tag}', (2.06, 0.14, span_m + 0.04),
        (0, 3.51, z_pos + z_dir * (span_m * 0.5)), material=graphite, parent=parent, bevel=0.024
    )
    add_box(
        f'bellows_skirt_apron_{tag}', (2.50, 0.34, span_m),
        (0, 0.94, z_pos + z_dir * (span_m * 0.5)), material=graphite, parent=parent, bevel=0.015
    )
    # Matte-graphite mating collar flange + slim anodized coupling seal at center plane
    add_rounded_frame(
        f'bellows_face_{tag}', inner_w=2.38, inner_h=2.14,
        frame_w=0.14, depth=0.045, corner_r=0.26, corner_seg=4,
        pos=(0, 2.26, z_pos + z_dir * span_m), material=graphite, parent=parent, bevel=0.006
    )
    add_box(
        f'bellows_trim_ring_{tag}', (2.06, 0.020, 0.024),
        (0, 3.57, z_pos + z_dir * 0.03), material=alu, parent=parent, bevel=0.003
    )


def build_aero_underframe(mats, parent, length_m):
    """Full dark-charcoal SBB Giruno aerodynamic underbody fairing skirts, panel seams & traction louver bays."""
    steel = mats['ext_dark_steel']
    graphite = mats['ext_slate_dark']
    alu = mats['ext_ivory']

    add_box('solebar_frame', (CAR_WIDTH - 0.10, 0.22, length_m - 0.14), (0, 0.94, 0), material=steel, parent=parent, bevel=0.016)

    center_span = max(4.0, length_m - 9.2)
    for s in (-1, 1):
        add_box(f'aero_skirt_center_{s:+.0f}', (0.095, 0.58, center_span), (s * (CAR_HALF_W - 0.072), 0.73, 0), rot=(0, 0, s * -0.10), material=graphite, parent=parent, bevel=0.016)
        add_box(f'aero_skirt_sill_{s:+.0f}', (0.085, 0.30, length_m - 0.10), (s * (CAR_HALF_W - 0.042), 0.98, 0), material=graphite, parent=parent, bevel=0.012)
        # Sleek brushed-aluminum underframe maintenance latch strips & inverter cooling louvers
        for uz in (-3.0, -1.0, 1.0, 3.0):
            if abs(uz) > center_span * 0.44:
                continue
            add_box(f'skirt_seam_{s:+.0f}_{uz:+.1f}', (0.016, 0.50, 0.018), (s * (CAR_HALF_W - 0.026), 0.74, uz), material=steel, parent=parent, bevel=0.002)
            add_box(f'skirt_grille_{s:+.0f}_{uz:+.1f}', (0.020, 0.22, 0.88), (s * (CAR_HALF_W - 0.030), 0.72, uz + 0.55), material=steel, parent=parent, bevel=0.004)
            add_box(f'skirt_latch_{s:+.0f}_{uz:+.1f}', (0.018, 0.024, 0.08), (s * (CAR_HALF_W - 0.022), 0.92, uz + 0.55), material=alu, parent=parent, bevel=0.002)

    add_box('underbody_belly_pan', (2.38, 0.36, center_span - 0.25), (0, 0.66, 0), material=steel, parent=parent, bevel=0.025)


def build_locomotive(out_dir):
    """RABe 501 driving trailer. Horizontal stations share one surface for paint and glass."""
    reset_scene()
    m = get_foundry_materials()
    root = make_group('LocomotiveRoot')
    chassis = make_group('chassis', parent=root)
    pantograph = make_group('pantograph', parent=root)
    build_modern_air_bogies(m, root, bogie_zs=(-9.425, 6.2))
    build_aero_underframe(m, chassis, 16.6)
    build_articulated_gangway(m, chassis, -8.92, 'loco_rear', span_m=.52)
    white, dark, red = m['ext_slate'], m['ext_slate_dark'], m['ext_swiss_red']
    steel, lens = m['ext_dark_steel'], m['headlamp_lens']

    # Height, half width, tangent point on the flank, centreline. The upper
    # windscreen recedes much faster than the almost upright coupler hatch.
    stations = [
        (.39, 1.20, 7.58, 9.30), (.52, 1.35, 7.73, 9.53),
        (.75, 1.42, 7.90, 9.68), (1.05, 1.47, 7.97, 9.77),
        (1.41, 1.50, 8.02, 9.82), (1.62, 1.51, 8.00, 9.83),
        (1.83, 1.52, 7.97, 9.78), (2.04, 1.52, 7.87, 9.66),
        (2.24, 1.52, 7.68, 9.46), (2.57, 1.51, 7.32, 9.01),
        (2.94, 1.49, 6.94, 8.47), (3.16, 1.46, 6.61, 8.07),
        (3.34, 1.37, 6.26, 7.66), (3.48, 1.18, 5.94, 7.18),
        (3.55, .91, 5.54, 6.78), (3.58, .49, 5.32, 6.28),
    ]

    def surface(y, t, stand=.0):
        for a, b in zip(stations, stations[1:]):
            if y <= b[0]:
                w, flank, tip = [p+(q-p)*(y-a[0])/(b[0]-a[0]) for p,q in zip(a[1:],b[1:])]
                return ((w+stand)*math.sin(t), y, flank+(tip-flank+stand)*math.cos(t)**.70)
        raise ValueError(y)

    def ring(y, width, flank, tip):
        # Keep the area behind the first axle open to expose the wheelset.
        back = -8.96 if y >= 1.05 else 7.48
        return [(-width, y, back)] + [surface(y, i*math.pi/48) for i in range(-24,25)] + [(width,y,back)]

    # Separate the fairing from the saloon so the floor line does not slope down over the bogies.
    body = [ring(*s) for s in stations[3:]]
    chin = [ring(*s) for s in stations[:4]]
    chin[-1][0], chin[-1][-1] = (-1.47,1.05,7.48), (1.47,1.05,7.48)
    add_loft('loco_main_hull', body, material=white, parent=chassis, u_scale=40, v_scale=2.6)
    add_loft('coupler_fairing', chin, material=white, parent=chassis, u_scale=6, v_scale=.7)

    def patch(name, rows, mat, depth, n=28):
        # Interpolate through the hull stations to prevent paint cutting the convex shell.
        grid = []
        for (y0,l0,r0),(y1,l1,r1) in zip(rows,rows[1:]):
            for y in [y0]+[a[0] for a in stations if y0 < a[0] < y1]:
                t = (y-y0)/(y1-y0)
                l, r = l0+(l1-l0)*t, r0+(r1-r0)*t
                grid.append([surface(y,l+(r-l)*i/n,depth) for i in range(n+1)])
        y,l,r = rows[-1]
        grid.append([surface(y,l+(r-l)*i/n,depth) for i in range(n+1)])
        add_loft(name,grid,closed_ring=False,material=mat,parent=chassis,
                 u_scale=abs(r-l)*1.5,v_scale=y-rows[0][0])

    def face(name, rows, mat, depth):
        patch(name,[(y,-a,a) for y,a in rows],mat,depth,48)

    face('signal_red',[(1.33,.19),(1.37,.39),(1.49,.57),(1.73,.77),(2.04,1.03),
         (2.57,1.18),(2.94,1.32),(3.16,1.57),(3.34,1.56),(3.48,1.30)],red,.012)
    face('black_mask',[(2.09,.24),(2.15,.59),(2.26,.78),(2.94,.94),(3.27,1.10),
         (3.41,1.44),(3.48,1.57),(3.55,1.57),(3.58,1.57)],dark,.026)
    face('pane_windshield_main',[(2.27,.50),(2.32,.66),(2.45,.70),(3.07,.77),
         (3.18,.72),(3.21,.65)],m['glass_window'],.044)
    face('top_led_bar',[(3.29,.105),(3.34,.095)],lens,.052)
    face('deflector',[(.40,1.54),(.52,1.55),(.59,1.53)],steel,.017)
    # The lower service socket, crest and three columns of vents sit on the centreline.
    face('service_socket',[(.627,.056),(.702,.058),(.757,.038),(.77,.012)],dark,.041)
    add_tube('socket_cover',[surface(.68,0,.05),(.0,.638,9.81)],radius=.029,
             radial_segments=8,material=steel,parent=chassis)
    face('crest_plate',[(1.656,.054),(1.694,.115),(1.734,.055)],steel,.049)
    face('crest_bar',[(1.686,.082),(1.700,.082)],white,.058)
    face('windscreen_filter',[(2.975,.738),(3.034,.756)],steel,.059)
    for a in (-.065,.065):
        for slope in (-1,1):
            add_tube('crest_arrow',[surface(1.692,a,.063),surface(1.692+.031*slope,a*.62,.063)],
                     radius=.009,radial_segments=5,material=white,parent=chassis)
    for s in (-1,1):
        def side_patch(name, rows, mat, depth):
            patch(name,[(y,min(s*l,s*r),max(s*l,s*r)) for y,l,r in rows],mat,depth,10)
        side_patch('teardrop_bezel',[(1.65,.52,.60),(1.70,.49,.73),(1.97,.64,.94),
                   (2.04,.69,.90),(2.06,.72,.84)],dark,.035)
        side_patch('led_main_proj',[(1.73,.56,.65),(1.78,.57,.72),(1.93,.72,.83),
                   (1.97,.76,.81)],lens,.052)
        side_patch('led_drl_blade',[(1.74,.68,.71),(1.94,.86,.89)],lens,.055)
        add_tube('wiper', [surface(2.29,s*.09,.072),surface(2.37,s*.52,.074),
                 surface(2.84,s*.60,.074)],radius=.013,radial_segments=6,material=steel,parent=chassis)
        add_tube('hatch_joint',[surface(y,s*a,.024) for y,a in
                 [(.66,.04),(.68,.66),(.76,.75),(1.05,.76),(1.41,.74),(1.62,.63)]],
                 radius=.009,radial_segments=5,material=dark,parent=chassis)
        add_tube('body_join',[surface(y,s*r,.027) for y,r in
                 [(.68,.72),(.78,.91),(.92,1.18),(1.02,1.49),(1.30,1.40),(1.74,1.24),(2.04,1.05)]],
                 radius=.006,radial_segments=5,material=steel,parent=chassis)
        add_box('cant_red',(.045,.16,15.62),(s*1.458,3.17,-1.09),rot=(0,0,s*.30),material=red,parent=chassis)
        add_box('saloon_band',(.042,1.05,12.68),(s*1.507,2.34,-2.36),material=dark,parent=chassis)
        # Door interrupts the Swiss window band, with a yellow first-class header.
        rot = (0,s*math.pi/2,0)
        add_box('plug_door',(.032,2.28,1.11),(s*1.54,1.98,-3.06),material=red,parent=chassis,bevel=.012)
        add_box('door_header',(.032,.081,1.11),(s*1.54,3.07,-3.06),material=m['theme_brass'],parent=chassis)
        for dz in (-.26,.26):
            add_rounded_pane('plug_light',.39,.94,.059,4,(s*1.561,2.34,-3.06+dz),rot,dark,chassis)
        add_box('door_split',(.02,2.17,.021),(s*1.554,1.94,-3.06),material=dark,parent=chassis)
        add_box('access_tread',(.13,.067,1.15),(s*1.47,.816,-3.06),material=steel,parent=chassis)
        add_box('crest_tile',(.015,.259,.51),(s*1.529,1.51,-6.83),material=red,parent=chassis)
        add_box('crest_line',(.016,.031,.375),(s*1.541,1.51,-6.83),material=white,parent=chassis)
        for z in (-7.46,-5.26,-.86,1.34,3.1):
            add_rounded_pane('pane_saloon',1.56 if z < 3 else 1.20,.91,.065,4,
                             (s*1.532,2.34,z),(0,s*math.pi/2,0),m['glass_window'],chassis)
        add_box('cab_hatch',(.036,1.95,.86),(s*1.509,2.08,4.78),material=steel,parent=chassis,bevel=.016)
        add_box('cab_door',(.036,1.91,.823),(s*1.517,2.08,4.78),material=white,parent=chassis,bevel=.015)
        add_box('door_pull',(.046,.29,.041),(s*1.55,1.88,4.51),material=steel,parent=chassis,bevel=.012)
        add_box('side_frit',(.05,.53,.62),(s*1.494,2.63,5.79),material=dark,parent=chassis,bevel=.022)
        add_rounded_pane('pane_cab_side',.52,.43,.055,4,(s*1.522,2.63,5.79),
                         (0,s*math.pi/2,0),m['glass_window'],chassis)
    for j in range(3):
        for i in (-1,0,1):
            y = 1.792+.069*j
            patch('air_intake',[(y,.112*i-.039,.112*i+.039),(y+.025,.112*i-.036,.112*i+.036)],steel,.033,4)
    face('hatch_reveal',[(1.621,.62),(1.634,.63)],dark,.036)
    build_power_roof(m, chassis, pantograph)
    export_glb(os.path.join(out_dir, 'train', 'locomotive.glb'))


def build_power_roof(mats, chassis, pantograph, *, giruno_shroud=True):
    hull_white, graphite = mats['ext_slate'], mats['ext_slate_dark']
    alu, steel, ceramic = mats['ext_ivory'], mats['ext_dark_steel'], mats['ext_ceramic']
    if giruno_shroud:
        # 7. Flush Low-Profile Aerodynamic Roof Shroud (EXACT 2.02m width & 3.62m profile matching ALL coaches!)
        # Terminates cleanly at `z = +3.60` with a tapered front nose-ramp blending flush into the roof brow at `z = +4.40`
        # so ZERO square overhang EVER sticks out over the sloped windshield (`z = 4.75..8.18`)!
        add_box('roof_shroud', (2.02, 0.12, 12.25), (0, 3.55, -2.55), material=graphite, parent=chassis, bevel=0.036, bevel_segments=2)
        # Tapered front aerodynamic transition cap blending roof shroud smoothly down into the windshield canopy brow
        add_box('roof_shroud_front_ramp', (1.96, 0.08, 0.95), (0, 3.54, 3.92), rot=(0.09, 0, 0), material=graphite, parent=chassis, bevel=0.026, bevel_segments=2)
        for s in (-1, 1):
            add_box(f'loco_roof_fairing_wall_{s:+.0f}', (0.11, 0.095, 12.15), (s * 1.01, 3.595, -2.55), rot=(0, 0, s * -0.24), material=hull_white, parent=chassis, bevel=0.020)
            add_box(f'loco_roof_fairing_lip_{s:+.0f}', (0.024, 0.018, 12.10), (s * 1.07, 3.555, -2.55), material=alu, parent=chassis, bevel=0.003)
    # Compact recessed rooftop HVAC condenser pods strictly inside the flat equipment bay (`z = -1.35 .. +2.75`)
    for fz in ((-1.0, 0.95, 2.65) if giruno_shroud else (-1.0, 0.65)):
        add_box(f'roof_hvac_pod_{fz:+.1f}', (1.50, 0.075, 1.38), (0, 3.615, fz), material=graphite, parent=chassis, bevel=0.018)
        add_box(f'roof_grille_{fz:+.1f}', (1.32, 0.024, 1.14), (0, 3.652, fz), material=steel, parent=chassis, bevel=0.006)
        for fan_x in (-0.36, 0.36):
            add_cylinder(f'roof_fan_ring_{fz:+.1f}_{fan_x:+.2f}', 0.24, 0.022, (fan_x, 3.662, fz), segments=14, material=alu, parent=chassis)

    bus_pts = [(0.58, 3.70, -8.94), (0.58, 3.70, -4.4), (0.42, 3.78, -3.5)]
    add_tube('hv_busbar', bus_pts, radius=0.015, radial_segments=6, material=mats['ext_copper'], parent=chassis)
    for bz in (-8.4, -7.0, -5.6, -4.5):
        add_lathe(
            f'bus_ins_{bz:+.1f}',
            [(0.038, 0.0), (0.056, 0.032), (0.030, 0.064), (0.056, 0.096), (0.032, 0.128), (0.044, 0.155)],
            segments=10, pos=(0.58, 3.55, bz), material=ceramic, parent=chassis
        )
    # Rooftop HV vacuum circuit breaker & surge arrestor pod beside pantograph well
    add_cylinder('hv_breaker_body', 0.095, 0.62, (-0.42, 3.67, -2.55), rot=(math.pi * 0.5, 0, 0), segments=12, material=ceramic, parent=chassis)
    add_box('hv_breaker_mount', (0.26, 0.08, 0.34), (-0.42, 3.61, -2.55), material=steel, parent=chassis, bevel=0.008)

    pz = -4.35
    add_box('panto_subframe', (1.20, 0.065, 1.66), (0, 3.80, pz), material=steel, parent=pantograph, bevel=0.010)
    add_cylinder('panto_spring_cyl', 0.052, 0.48, (0.0, 3.88, pz + 0.12), rot=(math.pi * 0.5, 0, 0), segments=10, material=alu, parent=pantograph)
    ins_prof = [
        (0.062, 0.0), (0.088, 0.036), (0.048, 0.072), (0.084, 0.108),
        (0.044, 0.144), (0.078, 0.180), (0.064, 0.215)
    ]
    for ix, iz in ((-0.46, pz - 0.66), (0.46, pz - 0.66), (0.0, pz + 0.66)):
        add_lathe(f'panto_ins_{ix:+.2f}_{iz:+.2f}', ins_prof, segments=12, pos=(ix, 3.58, iz), material=ceramic, parent=pantograph)

    elbow_y, elbow_z = 4.68, pz - 1.16
    head_y, head_z = 5.52, pz + 0.10
    add_tube('panto_lower_single_arm', [(0.0, 3.86, pz + 0.42), (0.0, elbow_y, elbow_z)], radii=[0.042, 0.030], radial_segments=8, material=alu, parent=pantograph)
    for sx in (-0.28, 0.28):
        add_tube(f'panto_hi_arm_{sx:+.2f}', [(sx * 0.22, elbow_y, elbow_z), (sx, head_y - 0.08, head_z)], radius=0.018, radial_segments=7, material=alu, parent=pantograph)
    add_tube('panto_balance_rod', [(0.16, 3.86, pz + 0.26), (0.16, elbow_y + 0.04, elbow_z + 0.10)], radius=0.012, radial_segments=6, material=steel, parent=pantograph)
    for dz in (-0.11, 0.11):
        horn_pts = [
            (-0.88, head_y - 0.14, head_z + dz),
            (-0.68, head_y - 0.02, head_z + dz),
            (-0.50, head_y, head_z + dz),
            (0.50, head_y, head_z + dz),
            (0.68, head_y - 0.02, head_z + dz),
            (0.88, head_y - 0.14, head_z + dz),
        ]
        add_tube(f'panto_collector_{dz:+.2f}', horn_pts, radius=0.018, radial_segments=7, material=steel, parent=pantograph)
        # Carbon contact shoe strip across pantograph collector head
        add_box(f'panto_carbon_shoe_{dz:+.2f}', (1.02, 0.026, 0.042), (0.0, head_y + 0.022, head_z + dz), material=graphite, parent=pantograph, bevel=0.004)




def _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x, class_mark='1'):
    """
    Authentic SBB Giruno FULL-HEIGHT SIGNAL RED PLUG DOOR (`#DF001B`) matching `01-ext-giruno-rabe501.jpg`:
      - Preserves EXACT `vest_door_leaf_*` & `pane_vest_door_*` node names for sliding door animation!
      - Tall SBB Signal Red door leaf spanning from underbody skirt to cant stripe (y = 1.14 .. 3.04)
      - Recessed upper & lower stainless plug-door sliding guide tracks
      - Crisp silver-aluminum perimeter portal frame + tall narrow vertical dark door glazing
      - Illuminated green door-ready status bar + LED push-button ring + exterior side destination LED strip
      - Crisp class marking (`1` / `2` / `B`) beside the vestibule doorway
    """
    swiss_red = mats['ext_swiss_red']
    hull_white = mats['ext_slate']
    alu_ext = mats['ext_ivory']
    graphite = mats['ext_slate_dark']
    door_led = mats['door_ready_led']
    amber_led = mats['cove_led_warm']
    inward_z = -1.0 if dz > 0 else 1.0

    # Group the moving panel and its push button before material batching.
    # The fixed rear leaf can still join the wall. The glazing slides separately.
    door = make_group(f'vest_door_leaf_{side_s:+.0f}_{d_i}', parent=w_node) if d_i == 1 else w_node
    add_box(
        'plug_panel', (0.058, 1.90, 0.84),
        (outer_x + side_s * 0.008, 2.09, dz), material=swiss_red, parent=door, bevel=0.006
    )
    # Crisp anodized silver-aluminum perimeter surround & neoprene seal framing the red plug door
    add_rounded_frame(
        f'vest_door_frame_{side_s:+.0f}_{d_i}', inner_w=0.85, inner_h=1.91,
        frame_w=0.026, depth=0.068, corner_r=0.032, corner_seg=3,
        pos=(outer_x + side_s * 0.014, 2.09, dz), rot=(0, math.pi * 0.5, 0),
        material=alu_ext, parent=w_node, bevel=0.0
    )
    add_rounded_frame(
        f'vest_door_seal_{side_s:+.0f}_{d_i}', inner_w=0.83, inner_h=1.89,
        frame_w=0.014, depth=0.072, corner_r=0.028, corner_seg=3,
        pos=(outer_x + side_s * 0.016, 2.09, dz), rot=(0, math.pi * 0.5, 0),
        material=graphite, parent=w_node, bevel=0.0
    )
    # Recessed upper & lower stainless plug-door sliding guide tracks extending toward car interior
    track_z = dz + inward_z * 0.42
    add_box(f'vest_door_track_top_{side_s:+.0f}_{d_i}', (0.026, 0.034, 1.68), (outer_x + side_s * 0.030, 3.055, track_z), material=graphite, parent=w_node, bevel=0.003)
    add_box(f'vest_door_track_bot_{side_s:+.0f}_{d_i}', (0.026, 0.032, 1.68), (outer_x + side_s * 0.030, 1.125, track_z), material=graphite, parent=w_node, bevel=0.003)
    add_box(f'vest_door_rail_alu_{side_s:+.0f}_{d_i}', (0.012, 0.014, 1.64), (outer_x + side_s * 0.042, 3.055, track_z), material=alu_ext, parent=w_node, bevel=0.001)

    # Narrow black frit recess + tall vertical dark glazing inside the red plug door leaf (`01-ext-giruno-rabe501.jpg`)
    add_rounded_pane(
        f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.36, 1.14, corner_r=0.04, corner_seg=3,
        pos=(outer_x + side_s * 0.044, 2.38, dz),
        rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
        material=graphite, parent=win_node
    )
    # Illuminated green door-ready status bar + circular green-ring LED push-button bezel
    add_box(f'vest_status_led_{side_s:+.0f}_{d_i}', (0.016, 0.020, 0.56), (outer_x + side_s * 0.038, 3.08, dz), material=door_led, parent=w_node, bevel=0.002)
    add_cylinder(f'vest_btn_ring_{side_s:+.0f}_{d_i}', 0.036, 0.016, (outer_x + side_s * 0.040, 1.68, dz + 0.28), rot=(0, 0, math.pi * 0.5), segments=12, material=door_led, parent=door)
    add_cylinder(f'vest_btn_{side_s:+.0f}_{d_i}', 0.022, 0.022, (outer_x + side_s * 0.043, 1.68, dz + 0.28), rot=(0, 0, math.pi * 0.5), segments=12, material=graphite, parent=door)

    # Exterior side LED destination display strip & crisp class numeral (`1` / `2` / `B`) proud beside the boarding door!
    sign_z = dz + inward_z * 0.66
    add_box(f'ext_dest_led_bezel_{side_s:+.0f}_{d_i}', (0.020, 0.135, 0.44), (outer_x + side_s * 0.052, 2.52, sign_z), material=graphite, parent=w_node, bevel=0.004)
    add_box(f'ext_dest_led_strip_{side_s:+.0f}_{d_i}', (0.012, 0.048, 0.36), (outer_x + side_s * 0.060, 2.52, sign_z), material=amber_led, parent=w_node, bevel=0.001)
    # Crisp white class numeral (`1` / `2` / Bistro bar) proud on dark fascia above destination display
    cz_m = dz + inward_z * 0.62
    cy_m = 2.82
    if class_mark == '1':
        add_box(f'ext_class1_stem_{side_s:+.0f}_{d_i}', (0.014, 0.18, 0.034), (outer_x + side_s * 0.058, cy_m, cz_m), material=hull_white, parent=w_node, bevel=0.002)
        add_box(f'ext_class1_serif_{side_s:+.0f}_{d_i}', (0.014, 0.032, 0.072), (outer_x + side_s * 0.058, cy_m + 0.070, cz_m - inward_z * 0.022), material=hull_white, parent=w_node, bevel=0.002)
    elif class_mark == '2':
        add_box(f'ext_class2_top_{side_s:+.0f}_{d_i}', (0.014, 0.028, 0.095), (outer_x + side_s * 0.058, cy_m + 0.068, cz_m), material=hull_white, parent=w_node, bevel=0.002)
        add_box(f'ext_class2_mid_{side_s:+.0f}_{d_i}', (0.014, 0.028, 0.095), (outer_x + side_s * 0.058, cy_m, cz_m), material=hull_white, parent=w_node, bevel=0.002)
        add_box(f'ext_class2_bot_{side_s:+.0f}_{d_i}', (0.014, 0.028, 0.095), (outer_x + side_s * 0.058, cy_m - 0.068, cz_m), material=hull_white, parent=w_node, bevel=0.002)
        add_box(f'ext_class2_r_{side_s:+.0f}_{d_i}', (0.014, 0.072, 0.028), (outer_x + side_s * 0.058, cy_m + 0.034, cz_m + inward_z * 0.034), material=hull_white, parent=w_node, bevel=0.002)
        add_box(f'ext_class2_l_{side_s:+.0f}_{d_i}', (0.014, 0.072, 0.028), (outer_x + side_s * 0.058, cy_m - 0.034, cz_m - inward_z * 0.034), material=hull_white, parent=w_node, bevel=0.002)
    else:
        add_box(f'ext_bistro_badge_{side_s:+.0f}_{d_i}', (0.014, 0.14, 0.14), (outer_x + side_s * 0.058, cy_m, cz_m), material=hull_white, parent=w_node, bevel=0.003)
        add_box(f'ext_bistro_cut_{side_s:+.0f}_{d_i}', (0.016, 0.09, 0.026), (outer_x + side_s * 0.062, cy_m, cz_m), material=swiss_red, parent=w_node, bevel=0.002)


def build_coach_shell(out_dir, filename, variant='giruno-saloon'):
    """
    Build an Authentic SBB Giruno 18.0m Coach GLB preserving EXACT cutaway & door contracts:
      variant = 'giruno-saloon' -> Car 02 (`coach-lounge.glb`):
        - 7x crisp rectangular windows (`1.62m x 0.92m`, sill `y=0.80m`, top `y=1.72m`) on exact `2.20m` pitch
        - Solid matte-white `0.58m` wall piers strictly behind seatbacks (`[-5.5,-3.3,-1.1,+1.1,+3.3,+5.5]`)
        - Raised `2+1` window seating plinths with brushed-aluminum step trim (`03-seat-giruno-1st-class.jpg`)
        - Overhead frosted-glass illuminated luggage racks with matte-black reservation strip (`05-giruno-family-tables.jpg`)
        - Bright sculpted matte-white ceiling with central perforated acoustic strip & dual continuous warm indirect LED coves
      variant = 'bistro'        -> Car 07 (`coach-cafe.glb`):
        - Authentic bold wide SBB Signal Red exterior window band (`03-giruno-restaurant-dining.jpg`)
        - Exact `2.20m` 1-to-1 aligned dining windows (`1.62m x 0.92m`, sill `y=0.80m`, top `y=1.72m`, galley `-X` rear solid!)
        - Solid matte-white `0.58m` interior piers strictly behind bench backs (`04-giruno-restaurant-context.jpg`)
        - Flat dark matte-charcoal floor, bright sculpted white ceiling with dual warm LED coves & perforated center strip
        - Overhead brushed-aluminum luggage/coat rails & paired aluminum coat hooks on every white pier!
    """
    reset_scene()
    mats = get_foundry_materials()

    is_saloon = (variant == 'giruno-saloon')
    is_bistro = (variant == 'bistro')
    is_sleeper = variant in ('sleeper', 'compartments')
    is_deluxe = (variant == 'deluxe')

    root = make_group('CoachRoot', (0, 0, 0))
    floor_chassis = make_group('floor_chassis', (0, 0, 0), parent=root)
    roof = make_group('roof', (0, 0, 0), parent=root)
    wall_left = make_group('wall_left', (0, 0, 0), parent=root)
    wall_right = make_group('wall_right', (0, 0, 0), parent=root)
    window_left = make_group('window_left', (0, 0, 0), parent=root)
    window_right = make_group('window_right', (0, 0, 0), parent=root)
    end_bulkheads = make_group('end_bulkheads', (0, 0, 0), parent=root)
    gangway_bellows = make_group('gangway_bellows', (0, 0, 0), parent=root)

    hull_white = mats['ext_slate']
    graphite = mats['ext_slate_dark']
    swiss_red = mats['ext_swiss_red']
    alu_ext = mats['ext_ivory']
    steel = mats['ext_dark_steel']
    rubber = mats['ext_rubber']
    ceramic = mats['ext_ceramic']
    copper = mats['ext_copper']
    chrome = mats['espresso_chrome']
    trim_alu = mats['theme_brass']
    mineral_wall = mats['theme_wainscot']
    mineral_sill = mats['theme_wood']
    terrazzo_floor = mats['theme_floor']
    acoustic_wool = mats['theme_acoustic_panel']
    perf_ceiling = mats['theme_ceiling']
    glass = mats['glass_window']
    clear_glass = mats['glass_clear']
    frosted = mats['frosted_glass']
    cove_led = mats['cove_led_warm']
    floor_led = mats['floor_led_dot']
    door_class_mark = '1' if (is_saloon or is_deluxe) else ('2' if is_sleeper else 'B')

    # 1. Modern Air-Suspension Bogies & Dark Charcoal Underframe
    # Only the saloon stores the chassis kit. Other shells mount it by name at load.
    if is_saloon:
        build_modern_air_bogies(mats, root)
        build_aero_underframe(mats, floor_chassis, CAR_LENGTH)
    else:
        make_group('bogies', parent=root)

    # Dark matte-charcoal SBB interior floor slab (strictly solid opaque to block downward light leak)
    add_box('interior_terrazzo_floor', (CAR_WIDTH - 0.16, 0.08, CAR_LENGTH - 0.24), (0, FLOOR_Y - 0.04, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.0)

    if is_saloon:
        # Authentic SBB Giruno 1st Class 2+1 Raised Window Seating Plinths with Brushed-Aluminum Edge Trim (`03-seat-giruno-1st-class.jpg`!)
        plinth_h = 0.065
        # -X side (2 seats side-by-side): x = -1.40 .. -0.22 (width 1.18m)
        add_box('plinth_2seat_right', (1.18, plinth_h, 15.4), (-0.81, FLOOR_Y + plinth_h * 0.5, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.004)
        add_box('plinth_edge_alu_right', (0.026, plinth_h + 0.008, 15.42), (-0.215, FLOOR_Y + plinth_h * 0.5 + 0.002, 0), material=trim_alu, parent=floor_chassis, bevel=0.003)
        # +X side (1 wide solo 1st-class seat): x = +0.58 .. +1.40 (width 0.82m)
        add_box('plinth_1seat_left', (0.82, plinth_h, 15.4), (0.99, FLOOR_Y + plinth_h * 0.5, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.004)
        add_box('plinth_edge_alu_left', (0.026, plinth_h + 0.008, 15.42), (0.575, FLOOR_Y + plinth_h * 0.5 + 0.002, 0), material=trim_alu, parent=floor_chassis, bevel=0.003)
        # Subtle floor pathway LED dots along the brushed aluminum plinth steps
        for step_x in (-0.19, 0.55):
            for dot_z in (-6.6, -4.4, -2.2, 0.0, 2.2, 4.4, 6.6):
                add_box(f'aisle_led_dot_{step_x:+.2f}_{dot_z:+.1f}', (0.012, 0.006, 0.060), (step_x, FLOOR_Y + 0.006, dot_z), material=floor_led, parent=floor_chassis, bevel=0.001)
    elif is_sleeper:
        # Flat dark matte-charcoal Nightjet Sleeper interior floor with subtle brushed-aluminum corridor edge trim
        add_box('sleeper_corridor_edge_alu', (0.018, 0.006, CAR_LENGTH - 2.4), (0.54, FLOOR_Y + 0.003, 0), material=trim_alu, parent=floor_chassis, bevel=0.001)
    elif is_deluxe:
        # Car 05 Deluxe Suite floor zoning: brushed-aluminum divider strip separating `-X` corridor from `+X` private suite carpet
        add_box('deluxe_corridor_edge_alu', (0.022, 0.006, CAR_LENGTH - 2.6), (-0.60, FLOOR_Y + 0.003, 0), material=trim_alu, parent=floor_chassis, bevel=0.001)
    else:
        # Flat dark matte-charcoal Restaurant saloon floor (`04-giruno-restaurant-context.jpg`)
        for edge_x in (-0.32, 0.64):
            add_box(f'aisle_alu_strip_{edge_x:+.2f}', (0.018, 0.006, CAR_LENGTH - 2.6), (edge_x, FLOOR_Y + 0.003, 0), material=trim_alu, parent=floor_chassis, bevel=0.001)

    # Distinct architectural floor zoning: brushed-aluminum threshold strips separating matte speckled
    # vestibule flooring (`|z| > 7.74`) from the saloon carpet zone (`|z| < 7.74`)!
    for vz in (-7.74, 7.74):
        add_box(f'vest_floor_threshold_{vz:+.2f}', (CAR_WIDTH - 0.34, 0.010, 0.068), (0, FLOOR_Y + 0.005, vz), material=trim_alu, parent=floor_chassis, bevel=0.002)
    for vz_end in (-8.30, 8.30):
        # Subtle recessed stainless vestibule entry mat grid at each boarding doorway
        add_box(f'vest_door_mat_{vz_end:+.2f}', (CAR_WIDTH - 0.44, 0.008, 0.88), (0, FLOOR_Y + 0.004, vz_end), material=graphite, parent=floor_chassis, bevel=0.001)

    if is_saloon:
        build_articulated_gangway(mats, gangway_bellows, CAR_HALF_L - 0.02, 'front', span_m=0.48)
        build_articulated_gangway(mats, gangway_bellows, -(CAR_HALF_L - 0.02), 'rear', span_m=0.48)

    # 2. Split Cutaway Side Walls (`wall_left`, `wall_right`) & Windows (`window_left`, `window_right`)
    # Strict 1-to-1 SBB Giruno Window-to-Bay Pitch (`2.20m` pitch = `1.62m` rectangular glass + `0.58m` solid white pier!)
    # Sill at `y = FLOOR_Y + 0.80 = 1.88m`, Window top at `y = FLOOR_Y + 1.72 = 2.80m` (`win_h = 0.92m`, `win_cy = 2.34m`)!
    all_bay_centers = [-6.60, -4.40, -2.20, 0.00, 2.20, 4.40, 6.60]
    inner_pier_zs = [-5.50, -3.30, -1.10, 1.10, 3.30, 5.50]
    win_w, win_h = 1.62, 0.92
    win_sill_y = FLOOR_Y + 0.80  # 1.88m world
    win_top_y = FLOOR_Y + 1.72   # 2.80m world
    win_cy = (win_sill_y + win_top_y) * 0.5  # 2.34m world
    wall_h = 2.14
    wall_cy = 2.19
    door_zs = [-8.30, 8.30]

    def roof_arch_ring(z, rx, ry, y_base, n=16):
        ring = []
        for i in range(n + 1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * rx, y_base + math.sin(a) * ry, z))
        for i in range(n, -1, -1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * (rx - 0.10), y_base + math.sin(a) * (ry - 0.10), z))
        return ring

    # =========================================================================
    # SBB GIRUNO SALOON (`coach-lounge`), NIGHTJET SLEEPER (`coach-sleeper`) & RESTAURANT (`coach-cafe`)
    # =========================================================================
    zone_a_bays = all_bay_centers if variant == 'compartments' else [-4.40, -2.20, 0.00]
    zone_b_bays = [] if variant == 'compartments' else [2.20, 4.40, 6.60]
    mc_win_zs = [bz - 0.14 for bz in zone_b_bays]  # [+2.06, +4.26, +6.46]
    abteil_win_w, abteil_win_h = 1.08, 0.66
    abteil_sill_y = FLOOR_Y + 0.72   # 1.80m world
    abteil_top_y = FLOOR_Y + 1.38    # 2.46m world
    abteil_cy = (abteil_sill_y + abteil_top_y) * 0.5  # 2.13m world
    mc_win_w, mc_win_h = 0.44, 0.48
    mc_low_cy = FLOOR_Y + 0.74       # 1.82m world (y_local = 0.50 .. 0.98)
    mc_up_cy = FLOOR_Y + 1.72        # 2.80m world (y_local = 1.48 .. 1.96)

    for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
        outer_x = side_s * (CAR_HALF_W - 0.042)
        inner_x = side_s * (CAR_HALF_W - 0.115)
        rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5

        if is_deluxe:
            # -----------------------------------------------------------------
            # CAR 05 DELUXE SUITE (`coach-deluxe.glb`) — 3 Spacious Private Suites (`z_c = -5, 0, +5`)
            #   - `+X` Suite Flank (`wall_left` / `window_left`): 6 generous panoramic windows (`1.04m` tall:
            #     `1.88m` bed panorama + `1.62m` lounge panorama per suite) + solid en-suite shower end bays!
            #   - `-X` Corridor Flank (`wall_right` / `window_right`): 5 narrower privacy-frosted corridor windows
            #     (`1.04m x 0.78m`) + brushed-aluminum corridor handrail!
            #   - Subtle brushed-aluminum DELUXE/1st exterior shoulder pinstripe & emblem plaque beside doors!
            # -----------------------------------------------------------------
            suite_centers = (-5.00, 0.00, 5.00)
            if side_s > 0:
                dlx_sill_y = FLOOR_Y + 0.72   # 1.80m world
                dlx_top_y = FLOOR_Y + 1.76    # 2.84m world
                dlx_win_h = dlx_top_y - dlx_sill_y  # 1.04m tall panoramic glass
                dlx_win_cy = (dlx_sill_y + dlx_top_y) * 0.5  # 2.32m world
                dlx_windows = []
                for sc in suite_centers:
                    dlx_windows.append((sc - 1.35, 1.88))  # Wide bed panoramic window
                    dlx_windows.append((sc + 0.72, 1.62))  # Private lounge panoramic window

                win_holes = [(cz * side_s, dlx_win_cy - wall_cy, ww + 0.04, dlx_win_h + 0.04) for cz, ww in dlx_windows]
                ext_holes = list(win_holes)
                for dz in door_zs:
                    ext_holes.append((dz * side_s, 2.09 - wall_cy, 0.86, 1.92))

                add_wall_with_openings(
                    'ext_wall_slate_+1', CAR_LENGTH - 0.06, wall_h, 0.075, ext_holes,
                    pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
                    material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
                )
                add_wall_with_openings(
                    'int_deluxe_wall_+1', CAR_LENGTH - 0.36, wall_h - 0.04, 0.048, win_holes,
                    pos=(inner_x, wall_cy - 0.02, 0), rot=(0, rot_y, 0),
                    material=mineral_wall, parent=w_node, uv_scale=0.5, bevel=0.005
                )
                add_box('int_baseboard_+1', (0.056, 0.078, CAR_LENGTH - 0.36), (inner_x - 0.010, 1.12, 0), material=graphite, parent=w_node, bevel=0.004)
                add_box('int_deluxe_sill_+1', (0.140, 0.034, CAR_LENGTH - 0.44), (inner_x - 0.036, dlx_sill_y - 0.017, 0), material=mineral_wall, parent=w_node, bevel=0.006)
                add_box('int_deluxe_sill_alu_+1', (0.018, 0.036, CAR_LENGTH - 0.44), (inner_x - 0.104, dlx_sill_y - 0.017, 0), material=trim_alu, parent=w_node, bevel=0.003)
                add_box('int_deluxe_cove_led_+1', (0.026, 0.020, CAR_LENGTH - 2.4), (inner_x - 0.056, 2.89, 0), material=cove_led, parent=w_node, bevel=0.002)

                # Continuous SBB Signal Red upper cant stripe + jet-black panoramic window band + subtle brushed-aluminum DELUXE shoulder trim!
                add_box('ext_cant_red_stripe_+1', (0.046, 0.165, CAR_LENGTH - 0.04), (outer_x + 0.022, 3.18, 0), rot=(0, 0, 0.14), material=swiss_red, parent=w_node, bevel=0.005)
                band_holes = [(cz * side_s, 0.0, ww + 0.05, dlx_win_h + 0.05) for cz, ww in dlx_windows]
                add_wall_with_openings(
                    'ext_deluxe_band_+1', CAR_LENGTH - 2.24, 1.24, 0.024, band_holes,
                    pos=(outer_x + 0.035, dlx_win_cy, 0), rot=(0, rot_y, 0),
                    material=graphite, parent=w_node, uv_scale=0.5, bevel=0.004
                )
                add_box('ext_deluxe_silver_pinstripe_+1', (0.020, 0.042, CAR_LENGTH - 2.24), (outer_x + 0.042, 1.65, 0), material=alu_ext, parent=w_node, bevel=0.003)
                for ez in (-7.22, 7.22):
                    add_box(f'ext_deluxe_emblem_bar_+1_{ez:+.2f}', (0.018, 0.036, 0.48), (outer_x + 0.052, 2.94, ez), material=alu_ext, parent=w_node, bevel=0.002)
                    add_box(f'ext_deluxe_emblem_dot_+1_{ez:+.2f}', (0.018, 0.036, 0.08), (outer_x + 0.052, 2.94, ez + (0.30 if ez < 0 else -0.30)), material=swiss_red, parent=w_node, bevel=0.002)

                # Suite pier coat hooks + recessed warm lounge soffit reading spots
                for sc in suite_centers:
                    pz = sc - 0.25
                    add_box(f'deluxe_coat_plate_{sc:+.1f}', (0.014, 0.095, 0.036), (inner_x - 0.036, 2.58, pz), material=trim_alu, parent=w_node, bevel=0.004)
                    add_box(f'deluxe_coat_hook_{sc:+.1f}', (0.032, 0.052, 0.014), (inner_x - 0.050, 2.566, pz), material=trim_alu, parent=w_node, bevel=0.003)
                    # Overhead angled warm reading spot in window soffit directly over cantilevered bistro table (`01-nightjet-deluxe-suite.jpg`!)
                    add_box(f'deluxe_soffit_spot_housing_{sc:+.1f}', (0.14, 0.052, 0.22), (inner_x - 0.095, 2.92, sc + 0.72), material=mineral_wall, parent=w_node, bevel=0.008)
                    add_cylinder(f'deluxe_soffit_spot_led_{sc:+.1f}', 0.028, 0.012, (inner_x - 0.095, 2.892, sc + 0.72), segments=10, material=cove_led, parent=w_node)

                for b_i, (cz, ww) in enumerate(dlx_windows):
                    add_rounded_frame(
                        f'win_ext_frit_dlx_{b_i}', inner_w=ww - 0.01, inner_h=dlx_win_h - 0.01,
                        frame_w=0.042, depth=0.118, corner_r=0.040, corner_seg=2,
                        pos=(outer_x - 0.012, dlx_win_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.0
                    )
                    add_rounded_frame(
                        f'win_ext_gasket_dlx_{b_i}', inner_w=ww - 0.01, inner_h=dlx_win_h - 0.01,
                        frame_w=0.024, depth=0.026, corner_r=0.040, corner_seg=2,
                        pos=(outer_x + 0.042, dlx_win_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.005
                    )
                    add_rounded_frame(
                        f'win_int_mullion_dlx_{b_i}', inner_w=ww - 0.01, inner_h=dlx_win_h - 0.01,
                        frame_w=0.030, depth=0.034, corner_r=0.028, corner_seg=2,
                        pos=(inner_x - 0.008, dlx_win_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.0
                    )
                    add_box(
                        f'shade_pelmet_dlx_{b_i}', (0.036, 0.032, ww + 0.04),
                        (inner_x - 0.052, dlx_top_y + 0.016, cz), material=trim_alu, parent=w_node, bevel=0.0
                    )
                    add_rounded_pane(
                        f'pane_win_+1_{b_i}', ww, dlx_win_h, corner_r=0.034, corner_seg=2,
                        pos=(outer_x - 0.016, dlx_win_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=glass, parent=win_node
                    )
            else:
                corr_zs = (-5.00, -2.50, 0.00, 2.50, 5.00)
                corr_w, corr_h = 1.04, 0.78
                corr_sill_y = FLOOR_Y + 0.88  # 1.96m world
                corr_top_y = FLOOR_Y + 1.66   # 2.74m world
                corr_cy = (corr_sill_y + corr_top_y) * 0.5  # 2.35m world
                win_holes = [(cz * side_s, corr_cy - wall_cy, corr_w + 0.04, corr_h + 0.04) for cz in corr_zs]
                ext_holes = list(win_holes)
                for dz in door_zs:
                    ext_holes.append((dz * side_s, 2.09 - wall_cy, 0.86, 1.92))

                add_wall_with_openings(
                    'ext_wall_slate_-1', CAR_LENGTH - 0.06, wall_h, 0.075, ext_holes,
                    pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
                    material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
                )
                add_wall_with_openings(
                    'int_deluxe_corr_wall_-1', CAR_LENGTH - 0.36, wall_h - 0.04, 0.048, win_holes,
                    pos=(inner_x, wall_cy - 0.02, 0), rot=(0, rot_y, 0),
                    material=mineral_wall, parent=w_node, uv_scale=0.5, bevel=0.005
                )
                add_box('int_baseboard_-1', (0.056, 0.078, CAR_LENGTH - 0.36), (inner_x + 0.010, 1.12, 0), material=graphite, parent=w_node, bevel=0.004)
                add_box('int_corr_sill_-1', (0.110, 0.030, CAR_LENGTH - 0.44), (inner_x + 0.028, corr_sill_y - 0.015, 0), material=mineral_wall, parent=w_node, bevel=0.005)
                add_box('ext_cant_red_stripe_-1', (0.046, 0.165, CAR_LENGTH - 0.04), (outer_x - 0.022, 3.18, 0), rot=(0, 0, -0.14), material=swiss_red, parent=w_node, bevel=0.005)
                band_holes = [(cz * side_s, 0.0, corr_w + 0.05, corr_h + 0.05) for cz in corr_zs]
                add_wall_with_openings(
                    'ext_deluxe_band_-1', CAR_LENGTH - 2.24, 1.02, 0.024, band_holes,
                    pos=(outer_x - 0.035, corr_cy, 0), rot=(0, rot_y, 0),
                    material=graphite, parent=w_node, uv_scale=0.5, bevel=0.004
                )
                add_box('ext_deluxe_silver_pinstripe_-1', (0.020, 0.042, CAR_LENGTH - 2.24), (outer_x - 0.042, 1.65, 0), material=alu_ext, parent=w_node, bevel=0.003)

                # Continuous brushed-aluminum corridor handrail along `-X`
                add_cylinder(
                    'deluxe_corr_handrail', 0.018, 14.8,
                    (-1.26, FLOOR_Y + 0.94, 0.0), rot=(math.pi * 0.5, 0, 0),
                    segments=10, material=trim_alu, parent=w_node
                )
                for p_z in (-6.25, -3.75, -1.25, 1.25, 3.75, 6.25):
                    add_box(f'deluxe_rail_brk_{p_z:+.2f}', (0.14, 0.034, 0.034), (-1.33, FLOOR_Y + 0.94, p_z), material=graphite, parent=w_node, bevel=0.003)

                for c_i, cz in enumerate(corr_zs):
                    add_rounded_frame(
                        f'win_ext_frit_corr_{c_i}', inner_w=corr_w - 0.01, inner_h=corr_h - 0.01,
                        frame_w=0.040, depth=0.118, corner_r=0.044, corner_seg=2,
                        pos=(outer_x + 0.012, corr_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.0
                    )
                    add_rounded_frame(
                        f'win_ext_gasket_corr_{c_i}', inner_w=corr_w - 0.01, inner_h=corr_h - 0.01,
                        frame_w=0.022, depth=0.026, corner_r=0.044, corner_seg=2,
                        pos=(outer_x - 0.042, corr_cy, cz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.005
                    )
                    add_rounded_pane(
                        f'pane_win_-1_{c_i}', corr_w, corr_h, corner_r=0.036, corner_seg=2,
                        pos=(outer_x + 0.016, corr_cy, cz), rot=(0, -math.pi * 0.5, 0),
                        material=glass, parent=win_node
                    )
                    # Subtle lower frosted privacy band on corridor windows
                    add_box(
                        f'pane_corr_frost_{c_i}', (0.010, 0.26, corr_w - 0.04),
                        (inner_x + 0.012, corr_sill_y + 0.14, cz), material=frosted, parent=win_node, bevel=0.0, smooth=False
                    )

            for d_i, dz in enumerate(door_zs):
                _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x, class_mark=door_class_mark)
            continue

        if is_sleeper and side_s < 0:
            # -----------------------------------------------------------------
            # CAR 04 NIGHTJET SLEEPER OUTER `-X` FLANK (`wall_right` & `window_right`)
            #   - Rear service end (`-7.70 .. -5.50`): 100% solid white composite wall
            #   - Zone A (`-4.40, -2.20, 0.00`): 3 centered lower-level rectangular Abteil windows
            #     (`1.08m x 0.66m`, y_local = 0.72..1.38m) + 100% SOLID curved upper wall above y_local=1.38m!
            #   - Zone B (`+2.20, +4.40, +6.60`, window centers `+2.06, +4.26, +6.46`):
            #     TWO-TIER STACKED SMALL VERTICAL ROUNDED-RECTANGLE MINI CABIN WINDOWS (`0.44m x 0.48m` each:
            #     lower y_local=0.50..0.98m, upper y_local=1.48..1.96m) inside continuous dark-charcoal bands!
            # -----------------------------------------------------------------
            sleeper_win_holes = []
            for cz in zone_a_bays:
                sleeper_win_holes.append((cz * side_s, abteil_cy - wall_cy, abteil_win_w + 0.03, abteil_win_h + 0.03))
            for mz in mc_win_zs:
                sleeper_win_holes.append((mz * side_s, mc_low_cy - wall_cy, mc_win_w + 0.03, mc_win_h + 0.03))
                sleeper_win_holes.append((mz * side_s, mc_up_cy - wall_cy, mc_win_w + 0.03, mc_win_h + 0.03))

            ext_holes = list(sleeper_win_holes)
            for dz in door_zs:
                ext_holes.append((dz * side_s, 2.09 - wall_cy, 0.86, 1.92))

            # 100% Solid Glacier-White Outer Aluminum Composite Wall Skin (openings ONLY at exact real windows & doors!)
            add_wall_with_openings(
                'ext_wall_slate_-1', CAR_LENGTH - 0.06, wall_h, 0.075, ext_holes,
                pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
                material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
            )
            # 100% Solid Matte-White Interior Composite Wall Skin (ZERO glass leaking behind Zone A alcoves or Zone B pods!)
            add_wall_with_openings(
                'int_sleeper_solid_wall_-1', CAR_LENGTH - 0.36, wall_h - 0.04, 0.048, sleeper_win_holes,
                pos=(inner_x, wall_cy - 0.02, 0), rot=(0, rot_y, 0),
                material=mineral_wall, parent=w_node, uv_scale=0.5, bevel=0.005
            )
            add_box('int_baseboard_-1', (0.056, 0.078, CAR_LENGTH - 0.36), (inner_x + 0.010, 1.12, 0), material=graphite, parent=w_node, bevel=0.004)

            # Continuous SBB Signal Red Upper Roof-Edge Cant Stripe (exact y=3.18 Giruno fleet coherence!)
            add_box(
                'ext_cant_red_stripe_-1', (0.046, 0.165, CAR_LENGTH - 0.04),
                (outer_x - 0.022, 3.18, 0), rot=(0, 0, -0.14),
                material=swiss_red, parent=w_node, bevel=0.005
            )

            # Exterior Dark-Charcoal Window Band — Zone A (`z = -5.50 .. +1.10`, center `-2.20`, height `0.82m`, cy `2.13m`)
            za_cz = 0 if variant == 'compartments' else -2.20
            za_band_holes = [((cz - za_cz) * side_s, 0.0, abteil_win_w + 0.04, abteil_win_h + 0.04) for cz in zone_a_bays]
            add_wall_with_openings(
                'ext_sleeper_band_zone_a', 2.2 * len(zone_a_bays), 0.82, 0.024, za_band_holes,
                pos=(outer_x - 0.036, abteil_cy, za_cz), rot=(0, rot_y, 0),
                material=graphite, parent=w_node, uv_scale=0.5, bevel=0.004
            )

            # Exterior Dark-Charcoal Double-Row Window Bands — Zone B (`z = +1.10 .. +7.70`, center `+4.40`, matching `07-nightjet-couchette-ext-windows.jpg`!)
            if zone_b_bays:
                zb_cz = 4.40
                zb_low_holes = [((mz - zb_cz) * side_s, 0.0, mc_win_w + 0.04, mc_win_h + 0.04) for mz in mc_win_zs]
                add_wall_with_openings(
                    'ext_sleeper_band_zone_b_low', 6.60, 0.62, 0.024, zb_low_holes,
                    pos=(outer_x - 0.036, mc_low_cy, zb_cz), rot=(0, rot_y, 0),
                    material=graphite, parent=w_node, uv_scale=0.5, bevel=0.004
                )
                zb_up_holes = [((mz - zb_cz) * side_s, 0.0, mc_win_w + 0.04, mc_win_h + 0.04) for mz in mc_win_zs]
                add_wall_with_openings(
                    'ext_sleeper_band_zone_b_up', 6.60, 0.60, 0.024, zb_up_holes,
                    pos=(outer_x - 0.036, mc_up_cy, zb_cz), rot=(0, rot_y, 0),
                    material=graphite, parent=w_node, uv_scale=0.5, bevel=0.004
                )
                # Sleek thin horizontal graphite pinstripe accent between Zone B lower & upper rows + transition trim at z = +1.10
                add_box('ext_sleeper_mid_accent', (0.018, 0.042, 6.60), (outer_x - 0.036, 2.31, zb_cz), material=swiss_red, parent=w_node, bevel=0.002)

            # Zone A Lower-Level Abteil Window Frames, Flush Sills & Glazing Panes
            for b_i, cz in enumerate(zone_a_bays):
                add_rounded_frame(
                    f'win_ext_frit_abteil_{b_i}', inner_w=abteil_win_w - 0.01, inner_h=abteil_win_h - 0.01,
                    frame_w=0.044, depth=0.118, corner_r=0.055, corner_seg=3,
                    pos=(outer_x + 0.012, abteil_cy, cz), rot=(0, math.pi * 0.5, 0),
                    material=graphite, parent=w_node, bevel=0.0
                )
                add_rounded_frame(
                    f'win_int_frit_abteil_{b_i}', inner_w=abteil_win_w - 0.01, inner_h=abteil_win_h - 0.01,
                    frame_w=0.032, depth=0.036, corner_r=0.048, corner_seg=3,
                    pos=(inner_x + 0.008, abteil_cy, cz), rot=(0, math.pi * 0.5, 0),
                    material=graphite, parent=w_node, bevel=0.0
                )
                # Sleek recessed white/aluminum window sill & roll-down blind cassette strictly on the lower window!
                add_box(f'abteil_win_sill_{b_i}', (0.115, 0.032, abteil_win_w + 0.08), (inner_x + 0.032, abteil_sill_y - 0.016, cz), material=mineral_wall, parent=w_node, bevel=0.005)
                add_box(f'abteil_blind_bar_{b_i}', (0.044, 0.036, abteil_win_w + 0.04), (inner_x + 0.022, abteil_top_y + 0.016, cz), material=trim_alu, parent=w_node, bevel=0.003)
                add_rounded_pane(
                    f'pane_win_abteil_{b_i}', abteil_win_w, abteil_win_h, corner_r=0.048, corner_seg=3,
                    pos=(outer_x + 0.016, abteil_cy, cz), rot=(0, -math.pi * 0.5, 0),
                    material=glass, parent=win_node
                )

            # Zone B Two-Tier Stacked Small Vertical Rounded-Rectangle Mini Cabin Window Frames & Glazing (`06` & `07-ext`!)
            for m_i, mz in enumerate(mc_win_zs):
                for tier_tag, m_cy in (('low', mc_low_cy), ('up', mc_up_cy)):
                    add_rounded_frame(
                        f'win_ext_frit_mc_{tier_tag}_{m_i}', inner_w=mc_win_w - 0.01, inner_h=mc_win_h - 0.01,
                        frame_w=0.038, depth=0.118, corner_r=0.062, corner_seg=3,
                        pos=(outer_x + 0.012, m_cy, mz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.0
                    )
                    # Crisp silver exterior surround lip making every small stacked capsule window unmistakable in daylight!
                    add_rounded_frame(
                        f'win_ext_silver_mc_{tier_tag}_{m_i}', inner_w=mc_win_w + 0.06, inner_h=mc_win_h + 0.06,
                        frame_w=0.012, depth=0.016, corner_r=0.072, corner_seg=3,
                        pos=(outer_x - 0.046, m_cy, mz), rot=(0, math.pi * 0.5, 0),
                        material=trim_alu, parent=w_node, bevel=0.0
                    )
                    add_rounded_frame(
                        f'win_int_frit_mc_{tier_tag}_{m_i}', inner_w=mc_win_w - 0.01, inner_h=mc_win_h - 0.01,
                        frame_w=0.028, depth=0.036, corner_r=0.056, corner_seg=3,
                        pos=(inner_x + 0.008, m_cy, mz), rot=(0, math.pi * 0.5, 0),
                        material=graphite, parent=w_node, bevel=0.0
                    )
                    add_rounded_pane(
                        f'pane_win_mc_{tier_tag}_{m_i}', mc_win_w, mc_win_h, corner_r=0.054, corner_seg=3,
                        pos=(outer_x + 0.016, m_cy, mz), rot=(0, -math.pi * 0.5, 0),
                        material=glass, parent=win_node
                    )

            # Full-Height SBB Signal Red Plug Doors at both vestibule ends (`z = -8.30, +8.30`)!
            for d_i, dz in enumerate(door_zs):
                _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x, class_mark=door_class_mark)
            continue

        # On Car 07 Restaurant `-X` side, keep the rear galley bay (`z = -6.60`) solid behind the espresso machine alcove!
        side_bays = [cz for cz in all_bay_centers if not (is_bistro and side_s < 0 and cz < -5.5)]

        # Remember: rot_y = -pi/2 (side_s=+1) maps local +X -> world +Z; rot_y = +pi/2 (side_s=-1) maps local +X -> world -Z!
        holes = [(cz * side_s, win_cy - wall_cy, win_w + 0.04, win_h + 0.04) for cz in side_bays]
        for dz in door_zs:
            holes.append((dz * side_s, 2.09 - wall_cy, 0.86, 1.92))

        # Pure Glacier-White Aluminum Composite Outer Wall Skin (`01-ext-giruno-rabe501.jpg` & `03-giruno-restaurant-dining.jpg`)
        add_wall_with_openings(
            f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
            pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
            material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
        )

        # ---- AUTHENTIC SBB GIRUNO EXTERIOR LIVERY ----
        # Continuous SBB Signal Red Upper Roof-Edge Cant Stripe (y = 3.18, matching lead & rear power cars!)
        add_box(
            f'ext_cant_red_stripe_{side_s:+.0f}', (0.046, 0.165, CAR_LENGTH - 0.04),
            (outer_x + side_s * 0.022, 3.18, 0), rot=(0, 0, side_s * 0.14),
            material=swiss_red, parent=w_node, bevel=0.005
        )

        if is_bistro:
            # AUTHENTIC BOLD WIDE SBB SIGNAL RED EXTERIOR WINDOW BAND (`03-giruno-restaurant-dining.jpg`!)
            # Wraps solidly from y=1.56 to y=2.92 (1.36m tall!) across all dining bays & piers between the red plug doors!
            red_band_h = 1.36
            red_band_cy = 2.24
            red_band_len = CAR_LENGTH - 2.24  # cleanly meets the silver frames of the full-height red plug doors at +/-8.30
            red_holes = [(cz * side_s, win_cy - red_band_cy, win_w + 0.05, win_h + 0.05) for cz in side_bays]
            add_wall_with_openings(
                f'ext_restaurant_red_band_{side_s:+.0f}', red_band_len, red_band_h, 0.026, red_holes,
                pos=(outer_x + side_s * 0.036, red_band_cy, 0), rot=(0, rot_y, 0),
                material=swiss_red, parent=w_node, uv_scale=0.5, bevel=0.004
            )
        else:
            # Continuous Jet-Black Giruno Window Band (horizontal top/bottom frit ribbons + black piers between windows)
            add_box(f'ext_ribbon_sill_{side_s:+.0f}', (0.026, 0.075, CAR_LENGTH - 2.25), (outer_x + side_s * 0.035, win_sill_y - 0.045, 0), material=graphite, parent=w_node, bevel=0.004)
            add_box(f'ext_ribbon_head_{side_s:+.0f}', (0.026, 0.085, CAR_LENGTH - 2.25), (outer_x + side_s * 0.035, win_top_y + 0.048, 0), material=graphite, parent=w_node, bevel=0.004)
            for p_z in inner_pier_zs:
                add_box(f'ext_ribbon_mullion_{side_s:+.0f}_{p_z:+.2f}', (0.028, win_h + 0.14, 0.62), (outer_x + side_s * 0.035, win_cy, p_z), material=graphite, parent=w_node, bevel=0.004)
            for end_pz in (-7.62, 7.62):
                add_box(f'ext_ribbon_end_{side_s:+.0f}_{end_pz:+.2f}', (0.028, win_h + 0.14, 0.44), (outer_x + side_s * 0.035, win_cy, end_pz), material=graphite, parent=w_node, bevel=0.004)

        # ---- 100% NON-WOOD SBB INTERIOR ARCHITECTURAL CLADDING ----
        # Matte-white lower wall cladding strictly from floor (1.08) up to window sill (1.88)
        add_box(f'int_mineral_lower_{side_s:+.0f}', (0.048, 0.78, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=mineral_wall, parent=w_node, bevel=0.006)
        add_box(f'int_baseboard_{side_s:+.0f}', (0.056, 0.078, CAR_LENGTH - 0.34), (inner_x - side_s * 0.010, 1.12, 0), material=graphite, parent=w_node, bevel=0.004)
        # Clean brushed-aluminum horizontal trim & window sill (`y = 1.88m` world = `0.80m` above floor!)
        add_box(f'int_window_sill_{side_s:+.0f}', (0.148, 0.036, CAR_LENGTH - 0.40), (inner_x - side_s * 0.038, win_sill_y - 0.018, 0), material=mineral_wall if is_bistro else mineral_sill, parent=w_node, bevel=0.006)
        add_box(f'int_sill_alu_edge_{side_s:+.0f}', (0.018, 0.038, CAR_LENGTH - 0.40), (inner_x - side_s * 0.110, win_sill_y - 0.018, 0), material=trim_alu, parent=w_node, bevel=0.003)

        # Interior matte-white upper header frieze (`y = 2.81 .. 3.16`)
        add_box(f'int_header_frieze_{side_s:+.0f}', (0.056, 0.35, CAR_LENGTH - 0.36), (inner_x, 2.985, 0), material=mineral_wall, parent=w_node, bevel=0.005)
        add_box(f'int_upper_cove_led_{side_s:+.0f}', (0.026, 0.020, CAR_LENGTH - 2.3), (inner_x - side_s * 0.056, 2.865, 0), material=cove_led, parent=w_node, bevel=0.002)

        # SOLID MATTE-WHITE INTERIOR WALL PIERS (`0.58m` wide) STRICTLY BEHIND SEATBACKS / BENCH BACKS!
        for p_z in inner_pier_zs:
            add_box(f'int_white_pier_{side_s:+.0f}_{p_z:+.2f}', (0.058, win_h + 0.04, 0.58), (inner_x - side_s * 0.008, win_cy, p_z), material=mineral_wall, parent=w_node, bevel=0.006)
            # Sculpted brushed-aluminum coat hooks with rounded escutcheon backplates on every window pier!
            if not is_sleeper or side_s > 0:
                hook_y = 2.62 if is_sleeper else 2.74
                hook_offsets = (0.0,) if is_sleeper else (-0.11, 0.11)
                for hz in hook_offsets:
                    add_box(f'int_coat_plate_{side_s:+.0f}_{p_z:+.2f}_{hz:+.2f}', (0.014, 0.095, 0.036), (inner_x - side_s * 0.038, hook_y, p_z + hz), material=trim_alu, parent=w_node, bevel=0.004)
                    add_box(f'int_coat_hook_{side_s:+.0f}_{p_z:+.2f}_{hz:+.2f}', (0.032, 0.055, 0.014), (inner_x - side_s * 0.052, hook_y - 0.014, p_z + hz), material=trim_alu, parent=w_node, bevel=0.003)
                    add_box(f'int_coat_tip_{side_s:+.0f}_{p_z:+.2f}_{hz:+.2f}', (0.038, 0.016, 0.016), (inner_x - side_s * 0.062, hook_y - 0.032, p_z + hz), material=trim_alu, parent=w_node, bevel=0.003)
            if is_saloon:
                add_box(f'luggage_bracket_{side_s:+.0f}_{p_z:+.2f}', (0.36, 0.026, 0.032), (inner_x - side_s * 0.23, 2.89, p_z), material=trim_alu, parent=w_node, bevel=0.004)
            elif is_bistro:
                # Sleek arched aluminum coat/luggage rail bracket (`04-giruno-restaurant-context.jpg`)
                add_box(f'bistro_rail_bracket_{side_s:+.0f}_{p_z:+.2f}', (0.26, 0.022, 0.026), (inner_x - side_s * 0.17, 2.89, p_z), material=trim_alu, parent=w_node, bevel=0.004)

        # End white wall piers flanking the outer windows (`z = +/-7.62`) + solid galley interior wall on Car 07 `-X` rear!
        for end_pz in (-7.62, 7.62):
            add_box(f'int_white_end_pier_{side_s:+.0f}_{end_pz:+.2f}', (0.058, win_h + 0.04, 0.44), (inner_x - side_s * 0.008, win_cy, end_pz), material=mineral_wall, parent=w_node, bevel=0.006)
        if is_bistro and side_s < 0:
            # Solid matte-white interior backing behind the rear galley espresso alcove (`z = -6.60`)
            add_box('int_galley_solid_wall', (0.058, win_h + 0.06, 1.72), (inner_x - side_s * 0.008, win_cy, -6.60), material=mineral_wall, parent=w_node, bevel=0.006)

        if is_saloon:
            # Train-Sim World SBB Giruno Continuous Brushed-Aluminum Overhead Luggage Racks:
            # Subtle slatted glass deck, brushed-aluminum longitudinal rails, seat-number rail plaques,
            # and recessed warm circular reading spotlight bezels underneath every seat!
            rack_len = CAR_LENGTH - 2.6
            for z in inner_pier_zs:
                add_tube('swept_rack_bracket', [(side_s*x,y,z) for x,y in
                         [(1.34,3.13),(1.21,3.10),(1.05,3.02),(.983,2.925)]],
                         radius=.014, radial_segments=6, material=trim_alu, parent=w_node)
                add_box('reservation_housing',(.027,.071,.30),(side_s*.99,2.927,z),
                        material=graphite,parent=w_node,bevel=.006)
                for dz in (-.09,.09):
                    add_box('seat_reservation',(.01,.012,.045),(side_s*.973,2.93,z+dz),
                            material=ceramic,parent=w_node)
            add_box(f'luggage_glass_shelf_{side_s:+.0f}', (0.34, 0.014, rack_len), (inner_x - side_s * 0.22, 2.912, 0), material=frosted, parent=w_node, bevel=0.002)
            # Continuous brushed-aluminum longitudinal deck slats on top of the frosted glass shelf
            for sx_off in (0.12, 0.22, 0.32):
                add_box(f'luggage_alu_slat_{side_s:+.0f}_{sx_off:.2f}', (0.022, 0.008, rack_len - 0.12), (inner_x - side_s * sx_off, 2.923, 0), material=trim_alu, parent=w_node, bevel=0.002)
            add_box(f'luggage_black_fascia_{side_s:+.0f}', (0.032, 0.056, rack_len), (inner_x - side_s * 0.398, 2.926, 0), material=graphite, parent=w_node, bevel=0.004)
            add_box(f'luggage_alu_lip_{side_s:+.0f}', (0.018, 0.016, rack_len), (inner_x - side_s * 0.415, 2.902, 0), material=trim_alu, parent=w_node, bevel=0.002)
            add_box(f'luggage_wall_channel_{side_s:+.0f}', (0.026, 0.034, rack_len), (inner_x - side_s * 0.054, 2.91, 0), material=trim_alu, parent=w_node, bevel=0.003)
            add_box(f'luggage_uplight_led_{side_s:+.0f}', (0.024, 0.016, rack_len - 0.4), (inner_x - side_s * 0.32, 2.944, 0), material=cove_led, parent=w_node, bevel=0.002)
            for bz in all_bay_centers:
                # Brushed-aluminum seat-number rail plaques + tiny illuminated reservation accent dot
                add_box(f'luggage_seat_num_{side_s:+.0f}_{bz:+.1f}', (0.010, 0.026, 0.18), (inner_x - side_s * 0.417, 2.930, bz), material=trim_alu, parent=w_node, bevel=0.002)
                # Recessed warm circular reading spotlight bezels mounted cleanly underneath over both facing seats!
                for seat_dz in (-0.68, 0.68):
                    add_cylinder(f'luggage_spot_bezel_{side_s:+.0f}_{bz:+.1f}_{seat_dz:+.2f}', 0.034, 0.012, (inner_x - side_s * 0.25, 2.898, bz + seat_dz), segments=10, material=graphite, parent=w_node)
                    add_cylinder(f'luggage_spot_lens_{side_s:+.0f}_{bz:+.1f}_{seat_dz:+.2f}', 0.022, 0.010, (inner_x - side_s * 0.25, 2.893, bz + seat_dz), segments=10, material=cove_led, parent=w_node)
        elif is_bistro:
            # SBB Giruno Restaurant Continuous Brushed-Aluminum Slatted Coat/Luggage Shelf + Warm Reading Bezels (`04-giruno-restaurant-context.jpg`!)
            rack_len = CAR_LENGTH - 2.6
            add_box(f'bistro_overhead_glass_{side_s:+.0f}', (0.24, 0.012, rack_len), (inner_x - side_s * 0.16, 2.912, 0), material=frosted, parent=w_node, bevel=0.002)
            for sx_off in (0.10, 0.18, 0.24):
                add_box(f'bistro_overhead_slat_{side_s:+.0f}_{sx_off:.2f}', (0.020, 0.008, rack_len - 0.12), (inner_x - side_s * sx_off, 2.922, 0), material=trim_alu, parent=w_node, bevel=0.002)
            add_box(f'bistro_overhead_front_rail_{side_s:+.0f}', (0.026, 0.052, rack_len), (inner_x - side_s * 0.285, 2.930, 0), material=graphite, parent=w_node, bevel=0.005)
            add_box(f'bistro_overhead_alu_lip_{side_s:+.0f}', (0.016, 0.018, rack_len), (inner_x - side_s * 0.300, 2.908, 0), material=trim_alu, parent=w_node, bevel=0.002)
            add_box(f'bistro_overhead_uplight_{side_s:+.0f}', (0.026, 0.016, rack_len - 0.5), (inner_x - side_s * 0.22, 2.942, 0), material=cove_led, parent=w_node, bevel=0.002)
            for bz in (-2.20, 0.00, 2.20, 4.40, 6.60):
                add_cylinder(f'bistro_spot_bezel_{side_s:+.0f}_{bz:+.1f}', 0.032, 0.012, (inner_x - side_s * 0.18, 2.898, bz), segments=10, material=graphite, parent=w_node)
                add_cylinder(f'bistro_spot_lens_{side_s:+.0f}_{bz:+.1f}', 0.020, 0.010, (inner_x - side_s * 0.18, 2.893, bz), segments=10, material=cove_led, parent=w_node)
        elif is_sleeper:
            # Authentic Nightjet Corridor Brushed-Aluminum Handrail & Red Emergency Hammers (`07-sleeper-nightjet-minicabins.jpg`)
            add_cylinder(
                'sleeper_corr_handrail', 0.018, 15.2,
                (1.24, FLOOR_Y + 0.94, 0.0), rot=(math.pi * 0.5, 0, 0),
                segments=10, material=trim_alu, parent=w_node
            )
            for p_z in (-7.62, -5.50, -3.30, -1.10, 1.10, 3.30, 5.50, 7.62):
                add_box(f'sleeper_rail_brk_{p_z:+.2f}', (0.14, 0.034, 0.034), (1.32, FLOOR_Y + 0.94, p_z), material=graphite, parent=w_node, bevel=0.003)
            for hz in (1.10, 3.30, 5.50):
                add_box(f'sleeper_corr_hbase_{hz:+.2f}', (0.022, 0.13, 0.064), (1.36, FLOOR_Y + 1.66, hz), material=graphite, parent=w_node, bevel=0.003)
                add_box(f'sleeper_corr_hred_{hz:+.2f}', (0.024, 0.115, 0.026), (1.345, FLOOR_Y + 1.65, hz), material=swiss_red, parent=w_node, bevel=0.003)
                add_box(f'sleeper_corr_hhead_{hz:+.2f}', (0.024, 0.028, 0.066), (1.345, FLOOR_Y + 1.70, hz), material=swiss_red, parent=w_node, bevel=0.003)

        # Crisp Rectangular Right-Angled Windows Centered 1-to-1 on Each Bay (`win_w = 1.62m`, `win_h = 0.92m`)!
        for b_i, cz in enumerate(side_bays):
            ext_corner_r = 0.065 if is_bistro else 0.036
            add_rounded_frame(
                f'win_ext_frit_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.01, inner_h=win_h - 0.01,
                frame_w=0.044, depth=0.118, corner_r=ext_corner_r, corner_seg=2,
                pos=(outer_x - side_s * 0.012, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.0
            )
            # Beveled dark neoprene rubber exterior window gasket frame flush around every glass pane!
            add_rounded_frame(
                f'win_ext_gasket_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.01, inner_h=win_h - 0.01,
                frame_w=0.024, depth=0.026, corner_r=ext_corner_r, corner_seg=2,
                pos=(outer_x + side_s * 0.042, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.005
            )
            add_rounded_frame(
                f'win_int_mullion_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.01, inner_h=win_h - 0.01,
                frame_w=0.030, depth=0.034, corner_r=0.024, corner_seg=2,
                pos=(inner_x - side_s * 0.008, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.0
            )
            add_box(
                f'shade_pelmet_{side_s:+.0f}_{b_i}', (0.036, 0.032, win_w + 0.04),
                (inner_x - side_s * 0.052, win_top_y + 0.016, cz), material=trim_alu, parent=w_node, bevel=0.0
            )
            add_rounded_pane(
                f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.032, corner_seg=2,
                pos=(outer_x - side_s * 0.016, win_cy, cz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )

        # Full-Height SBB Signal Red Plug Doors at both vestibule ends (`z = -8.30, +8.30`)!
        for d_i, dz in enumerate(door_zs):
            _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x, class_mark=door_class_mark)

    # ---- BRIGHT SCULPTED MATTE-WHITE SBB GIRUNO CEILING & UNIFIED FLUSH ROOF ANATOMY (`roof` node) ----
    # Exact crown y = 3.58m matching `locomotive.glb` (`3.58m`) with flush 2.02m recessed dark equipment trough
    # running end-to-end (`z = -8.75..+8.75`) so Car 01 -> Bellows -> Coaches 02..15 -> Car 16 align seamlessly!
    main_roof_secs = [
        roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.02, 0.36, 3.20, 16),
        roof_arch_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.20, 16),
        roof_arch_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.20, 16),
        roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.02, 0.36, 3.20, 16),
    ]
    add_loft('coach_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)

    # Flush continuous dark recessed equipment shroud (EXACT 2.02m width & 3.55m center matching `locomotive.glb`!)
    add_box('coach_hvac_shroud', (2.02, 0.12, 17.5), (0, 3.55, 0), material=graphite, parent=roof, bevel=0.036, bevel_segments=2)
    for s in (-1, 1):
        add_box(f'coach_roof_fairing_{s:+.0f}', (0.11, 0.095, 17.3), (s * 1.01, 3.595, 0), rot=(0, 0, s * -0.24), material=hull_white, parent=roof, bevel=0.020)
        add_box(f'coach_roof_fairing_lip_{s:+.0f}', (0.024, 0.018, 17.2), (s * 1.07, 3.555, 0), material=trim_alu, parent=roof, bevel=0.003)
    # Low-profile recessed twin louvered rooftop HVAC condenser pods with flush fan rings!
    for hz in (-3.8, 3.8):
        add_box(f'coach_hvac_pod_{hz:+.1f}', (1.52, 0.085, 2.55), (0, 3.62, hz), material=graphite, parent=roof, bevel=0.020)
        add_box(f'coach_hvac_cover_{hz:+.1f}', (1.38, 0.022, 2.38), (0, 3.662, hz), material=graphite, parent=roof, bevel=0.006)
        for fan_z in (-0.62, 0.62):
            add_cylinder(f'coach_hvac_fan_{hz:+.1f}_{fan_z:+.2f}', 0.32, 0.020, (0, 3.672, hz + fan_z), segments=14, material=trim_alu, parent=roof)
            add_cylinder(f'coach_hvac_hub_{hz:+.1f}_{fan_z:+.2f}', 0.10, 0.026, (0, 3.675, hz + fan_z), segments=10, material=graphite, parent=roof)
        for s in (-1, 1):
            for l_i in range(4):
                lz_slat = hz - 0.86 + l_i * 0.58
                add_box(f'coach_hvac_louver_{hz:+.1f}_{s:+.0f}_{l_i}', (0.036, 0.056, 0.40), (s * 0.77, 3.625, lz_slat), material=trim_alu, parent=roof, bevel=0.003)

    # Continuous metallic HV roof busbar at EXACT (x=0.58, y=3.70) matching `locomotive.glb`!
    add_tube(
        'coach_hv_busbar',
        [(0.58, 3.70, -(CAR_HALF_L + 0.12)), (0.58, 3.70, CAR_HALF_L + 0.12)],
        radius=0.015, radial_segments=6, material=trim_alu, parent=roof
    )
    ins_coach_prof = [(0.036, 0.0), (0.054, 0.030), (0.028, 0.060), (0.054, 0.090), (0.030, 0.120), (0.042, 0.148)]
    for iz in (-7.6, -5.4, -1.6, 1.6, 5.4, 7.6):
        add_lathe(f'coach_hv_ins_{iz:+.1f}', ins_coach_prof, segments=8, pos=(0.58, 3.55, iz), material=hull_white, parent=roof)

    if is_saloon:
        # Low-profile folded secondary single-arm pantograph tucked cleanly inside the recessed center roof well
        add_box('coach_panto_frame', (1.12, 0.048, 1.44), (-0.08, 3.64, 0.0), material=graphite, parent=roof, bevel=0.008)
        for px, pz_i in ((-0.46, -0.56), (0.30, -0.56), (-0.08, 0.56)):
            add_lathe(f'coach_panto_ins_{px:+.2f}_{pz_i:+.2f}', ins_coach_prof, segments=8, pos=(px, 3.54, pz_i), material=hull_white, parent=roof)
        add_tube('coach_panto_arm_lo', [(-0.08, 3.68, 0.44), (-0.08, 3.80, -0.64)], radius=0.024, radial_segments=7, material=trim_alu, parent=roof)
        add_tube('coach_panto_arm_hi', [(-0.08, 3.80, -0.64), (-0.08, 3.86, 0.26)], radius=0.016, radial_segments=7, material=trim_alu, parent=roof)
        for c_dz in (-0.09, 0.09):
            add_box(f'coach_panto_carbon_{c_dz:+.2f}', (1.10, 0.024, 0.038), (-0.08, 3.88, 0.26 + c_dz), material=graphite, parent=roof, bevel=0.004)
            add_box(f'coach_panto_horn_{c_dz:+.2f}', (1.42, 0.016, 0.018), (-0.08, 3.855, 0.26 + c_dz), material=trim_alu, parent=roof, bevel=0.003)

    if is_sleeper:
        # Clean Nightjet Glacier-White Interior Ceiling + Perforated Corridor Strip + Recessed Compartment & Corridor Spotlights (`07` & `09`!)
        add_box('sleeper_ceil_center_perf', (0.86, 0.044, CAR_LENGTH - 0.5), (0.88, 3.23, 0), material=perf_ceiling, parent=roof, bevel=0.008)
        add_box('sleeper_ceil_comp_main', (1.96, 0.048, CAR_LENGTH - 0.5), (-0.42, 3.22, 0), material=mineral_wall, parent=roof, bevel=0.008)
        add_box('sleeper_ceil_corr_cove', (0.055, 0.022, CAR_LENGTH - 2.0), (1.24, 3.165, 0), material=cove_led, parent=roof, bevel=0.002)
        for cz in zone_a_bays:
            for sz in (-0.64, -0.38, 0.38, 0.64):
                add_cylinder(f'sleeper_comp_ring_{cz:+.1f}_{sz:+.2f}', 0.040, 0.010, (-0.54, 3.194, cz + sz), segments=10, material=graphite, parent=roof)
                add_cylinder(f'sleeper_comp_led_{cz:+.1f}_{sz:+.2f}', 0.026, 0.012, (-0.54, 3.190, cz + sz), segments=10, material=cove_led, parent=roof)
        for cz in (-5.50, -3.30, -1.10, 1.10, 3.30, 5.50, 7.10):
            add_cylinder(f'sleeper_corr_ring_{cz:+.1f}', 0.044, 0.010, (0.88, 3.204, cz), segments=10, material=graphite, parent=roof)
            add_cylinder(f'sleeper_corr_led_{cz:+.1f}', 0.028, 0.012, (0.88, 3.200, cz), segments=10, material=cove_led, parent=roof)
    elif is_deluxe:
        # Full-Height Airy Deluxe Suite Ceiling: perforated acoustic suite panel + recessed 2700K indirect coves + corridor strip!
        add_box('deluxe_ceil_suite_perf', (1.24, 0.046, CAR_LENGTH - 0.5), (0.40, 3.25, 0), material=perf_ceiling, parent=roof, bevel=0.010)
        add_box('deluxe_ceil_suite_sh_pos', (0.44, 0.046, CAR_LENGTH - 0.55), (1.16, 3.19, 0), rot=(0, 0, -0.14), material=mineral_wall, parent=roof, bevel=0.008)
        add_box('deluxe_ceil_suite_sh_neg', (0.44, 0.046, CAR_LENGTH - 0.55), (-0.36, 3.22, 0), material=mineral_wall, parent=roof, bevel=0.008)
        add_box('deluxe_ceil_corr_perf', (0.72, 0.044, CAR_LENGTH - 0.5), (-1.00, 3.23, 0), material=perf_ceiling, parent=roof, bevel=0.008)
        # Dual warm 2700K indirect suite ceiling cove LED strips + brushed-aluminum shadow trim
        for cx in (-0.22, 1.04):
            add_box(f'deluxe_suite_cove_{cx:+.2f}', (0.052, 0.020, CAR_LENGTH - 2.2), (cx, 3.222, 0), material=cove_led, parent=roof, bevel=0.002)
            add_box(f'deluxe_suite_rail_{cx:+.2f}', (0.016, 0.024, CAR_LENGTH - 2.1), (cx + (0.032 if cx > 0 else -0.032), 3.222, 0), material=trim_alu, parent=roof, bevel=0.002)
        add_box('deluxe_corr_cove_led', (0.048, 0.020, CAR_LENGTH - 2.2), (-1.28, 3.17, 0), material=cove_led, parent=roof, bevel=0.002)
        for sc in (-5.00, 0.00, 5.00):
            for sx, sz in ((0.22, sc - 1.35), (0.58, sc + 0.72), (0.25, sc + 1.85)):
                add_cylinder(f'deluxe_down_ring_{sx:+.2f}_{sz:+.2f}', 0.044, 0.010, (sx, 3.224, sz), segments=10, material=graphite, parent=roof)
                add_cylinder(f'deluxe_down_led_{sx:+.2f}_{sz:+.2f}', 0.028, 0.012, (sx, 3.220, sz), segments=10, material=cove_led, parent=roof)
        for cz in (-5.00, -2.50, 0.00, 2.50, 5.00):
            add_cylinder(f'deluxe_corr_ring_{cz:+.1f}', 0.040, 0.010, (-1.00, 3.204, cz), segments=10, material=graphite, parent=roof)
            add_cylinder(f'deluxe_corr_led_{cz:+.1f}', 0.026, 0.012, (-1.00, 3.200, cz), segments=10, material=cove_led, parent=roof)
    else:
        # BOTH Car 02 1st Class Saloon & Car 07 Giruno Restaurant share the bright sculpted white SBB Giruno ceiling:
        # flat central micro-perforated acoustic strip + dual continuous warm indirect LED coves + bright matte-white curved shoulders!
        add_box('giruno_ceiling_center_perf', (0.88, 0.048, CAR_LENGTH - 0.5), (0, 3.26, 0), material=perf_ceiling, parent=roof, bevel=0.010)
        for s in (-1, 1):
            add_box(f'giruno_ceiling_shoulder_{s:+.0f}', (0.96, 0.048, CAR_LENGTH - 0.55), (s * 0.92, 3.21, 0), rot=(0, 0, s * -0.09), material=mineral_wall, parent=roof, bevel=0.008)
            add_box(f'giruno_ceiling_cove_led_{s:+.0f}', (0.055, 0.022, CAR_LENGTH - 1.8), (s * 0.455, 3.235, 0), material=cove_led, parent=roof, bevel=0.002)
            add_box(f'giruno_ceiling_alu_rail_{s:+.0f}', (0.018, 0.026, CAR_LENGTH - 1.7), (s * 0.485, 3.235, 0), material=trim_alu, parent=roof, bevel=0.002)

    # 3. End Bulkheads & Glass Vestibule Partitions
    def add_bulkhead_at(z_pos, tag):
        z_dir = 1.0 if z_pos > 0 else -1.0
        ext_z = z_pos + z_dir * 0.07
        int_z = z_pos - z_dir * 0.03
        add_box(f'bh_ext_l_{tag}', (1.02, 2.22, 0.08), (0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_r_{tag}', (1.02, 2.22, 0.08), (-0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_hdr_{tag}', (1.20, 0.38, 0.08), (0, 3.09, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)

        add_box(f'bh_panel_l_{tag}', (0.94, 2.16, 0.06), (0.95, 2.17, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_panel_r_{tag}', (0.94, 2.16, 0.06), (-0.95, 2.17, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_header_{tag}', (1.12, 0.34, 0.06), (0, 3.08, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        if is_saloon:
            for side_s in (-1, 1):
                add_box(f'bh_acoustic_panel_{tag}_{side_s:+.0f}', (0.76, 1.88, 0.024), (side_s * 0.94, 2.15, int_z - z_dir * 0.038), material=acoustic_wool, parent=end_bulkheads, bevel=0.005)
                add_box(f'bh_alu_reveal_{tag}_{side_s:+.0f}', (0.78, 0.022, 0.022), (side_s * 0.94, 1.50, int_z - z_dir * 0.044), material=trim_alu, parent=end_bulkheads, bevel=0.002)
        add_rounded_frame(
            f'bh_door_frame_{tag}', inner_w=0.92, inner_h=1.96, frame_w=0.042, depth=0.16,
            corner_r=0.04, corner_seg=3, pos=(0, 2.06, z_pos), material=trim_alu, parent=end_bulkheads, bevel=0.004
        )
        # Sleek SBB Transparent Glass Vestibule-to-Saloon Partition Doors with slim brushed-aluminum frames
        # & vertical stainless grab handles at the car ends (`z = +/-7.74`, completely clear of +/-6.60 end bays!)
        if is_saloon:
            part_z = z_dir * 7.74
            for side_s in (-1, 1):
                px = side_s * 0.98 if side_s > 0 else side_s * 0.80
                pw = 0.78 if side_s > 0 else 1.12
                add_box(f'vest_glass_frame_v_{tag}_{side_s:+.0f}', (0.032, 2.04, 0.038), (px - side_s * (pw * 0.5), 2.12, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
                add_box(f'vest_glass_pane_{tag}_{side_s:+.0f}', (pw, 1.98, 0.014), (px, 2.12, part_z), material=clear_glass, parent=end_bulkheads, bevel=0.0, smooth=False)
                add_box(f'vest_sign_strip_{tag}_{side_s:+.0f}', (pw, 0.08, 0.036), (px, 3.04, part_z), material=graphite, parent=end_bulkheads, bevel=0.003)
            # Transparent glass sliding aisle partition door spanning the 2+1 aisle (`x = -0.22 .. +0.58`, center `x = +0.18`)
            aisle_cx = 0.18
            aisle_w = 0.76
            add_box(f'vest_slide_hdr_{tag}', (aisle_w + 0.08, 0.09, 0.052), (aisle_cx, 3.06, part_z), material=graphite, parent=end_bulkheads, bevel=0.004)
            add_box(f'vest_slide_top_{tag}', (aisle_w, 0.034, 0.032), (aisle_cx, 2.98, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'vest_slide_bot_{tag}', (aisle_w, 0.068, 0.032), (aisle_cx, 1.14, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            for dsx in (-1, 1):
                add_box(f'vest_slide_stile_{tag}_{dsx:+.0f}', (0.028, 1.88, 0.034), (aisle_cx + dsx * (aisle_w * 0.5 - 0.014), 2.06, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'vest_slide_glass_{tag}', (aisle_w - 0.05, 1.78, 0.012), (aisle_cx, 2.06, part_z), material=clear_glass, parent=end_bulkheads, bevel=0.0, smooth=False)
            add_box(f'vest_slide_stripe_{tag}', (aisle_w - 0.06, 0.026, 0.018), (aisle_cx, 2.18, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.002)
            # Vertical brushed stainless-steel grab handles on both faces of the glass partition door
            for gz_off in (-0.042, 0.042):
                add_cylinder(
                    f'vest_slide_grab_{tag}_{gz_off:+.3f}', 0.011, 0.52,
                    (aisle_cx - 0.24, 2.10, part_z + gz_off), segments=10, material=trim_alu, parent=end_bulkheads
                )
                for gy in (1.88, 2.32):
                    add_box(f'vest_slide_standoff_{tag}_{gz_off:+.3f}_{gy:.2f}', (0.018, 0.018, 0.044), (aisle_cx - 0.24, gy, part_z + gz_off * 0.5), material=trim_alu, parent=end_bulkheads, bevel=0.002)
        elif is_sleeper:
            # Transparent glass Nightjet corridor-to-vestibule partition door (`+X` corridor `x = 0.54 .. 1.36`)
            part_z = z_dir * 7.74
            corr_cx = 0.95
            corr_w = 0.78
            add_box(f'sleeper_vest_hdr_{tag}', (corr_w + 0.06, 0.09, 0.048), (corr_cx, 3.06, part_z), material=graphite, parent=end_bulkheads, bevel=0.004)
            add_box(f'sleeper_vest_top_{tag}', (corr_w, 0.032, 0.030), (corr_cx, 2.98, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'sleeper_vest_bot_{tag}', (corr_w, 0.064, 0.030), (corr_cx, 1.14, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            for dsx in (-1, 1):
                add_box(f'sleeper_vest_stile_{tag}_{dsx:+.0f}', (0.026, 1.88, 0.032), (corr_cx + dsx * (corr_w * 0.5 - 0.013), 2.06, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'sleeper_vest_glass_{tag}', (corr_w - 0.05, 1.78, 0.012), (corr_cx, 2.06, part_z), material=clear_glass, parent=end_bulkheads, bevel=0.0, smooth=False)
            for gz_off in (-0.040, 0.040):
                add_cylinder(
                    f'sleeper_vest_grab_{tag}_{gz_off:+.3f}', 0.011, 0.48,
                    (corr_cx - 0.24, 2.10, part_z + gz_off), segments=10, material=trim_alu, parent=end_bulkheads
                )
        elif is_deluxe:
            # Transparent glass Deluxe Suite corridor-to-vestibule partition door (`-X` corridor `x = -1.36 .. -0.60`)
            part_z = z_dir * 7.74
            corr_cx = -0.99
            corr_w = 0.74
            add_box(f'deluxe_vest_hdr_{tag}', (corr_w + 0.06, 0.09, 0.048), (corr_cx, 3.06, part_z), material=graphite, parent=end_bulkheads, bevel=0.004)
            add_box(f'deluxe_vest_top_{tag}', (corr_w, 0.032, 0.030), (corr_cx, 2.98, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'deluxe_vest_bot_{tag}', (corr_w, 0.064, 0.030), (corr_cx, 1.14, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            for dsx in (-1, 1):
                add_box(f'deluxe_vest_stile_{tag}_{dsx:+.0f}', (0.026, 1.88, 0.032), (corr_cx + dsx * (corr_w * 0.5 - 0.013), 2.06, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
            add_box(f'deluxe_vest_glass_{tag}', (corr_w - 0.05, 1.78, 0.012), (corr_cx, 2.06, part_z), material=clear_glass, parent=end_bulkheads, bevel=0.0, smooth=False)
            for gz_off in (-0.040, 0.040):
                add_cylinder(
                    f'deluxe_vest_grab_{tag}_{gz_off:+.3f}', 0.011, 0.48,
                    (corr_cx + 0.22, 2.10, part_z + gz_off), segments=10, material=trim_alu, parent=end_bulkheads
                )
            # Solid end closure bulkhead behind the outer suite end walls (`z = +/-7.56`, `+X` suite zone)
            add_box(f'deluxe_end_suite_wall_{tag}', (1.98, 2.14, 0.052), (0.39, FLOOR_Y + 1.07, z_dir * 7.56), material=mineral_wall, parent=end_bulkheads, bevel=0.006)

    add_bulkhead_at(CAR_HALF_L - 0.12, 'front')
    add_bulkhead_at(-(CAR_HALF_L - 0.12), 'rear')
    if is_sleeper:
        # Rear washroom / service compartment enclosure (`z = -7.70 .. -5.50`, `-X` side) so rear end of Car 04 is cleanly enclosed!
        add_box('sleeper_wc_bulkhead_corr', (0.052, 2.12, 2.20), (0.54, FLOOR_Y + 1.06, -6.60), material=mineral_wall, parent=end_bulkheads, bevel=0.006)
        add_box('sleeper_wc_door_trim', (0.020, 1.94, 0.72), (0.57, FLOOR_Y + 0.98, -6.60), material=trim_alu, parent=end_bulkheads, bevel=0.003)

    # Authoritative Carriage Interior Prop & Rail Sockets (parented at y = FLOOR_Y = 1.08m)
    # Single source of truth consumed by CarriageBuilder.ts & cabinProps.ts and audited by scripts/ci/check-interiors.mjs!
    interior_sockets = make_group('interior_sockets', (0.0, FLOOR_Y, 0.0))
    if is_saloon:
        # Car 02 · SBB 1st Class Saloon (tabletop y = 0.065 plinth + 0.675 = 0.740m, seat cushion top = 0.503m)
        hero_tbl = [0.80, 1.36, -0.36, 0.36, 0.740]
        bay2_solo = [0.80, 1.36, 1.84, 2.56, 0.740]
        bay2_pair = [-1.345, -0.495, 1.84, 2.56, 0.740]
        solo_seat = [0.76, 1.24, 0.56, 1.08, 0.503]
        make_socket('socket_tea_service', (0.96, 0.740, -0.14), rot_y=0.0, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_journal', (0.96, 0.740, 0.14), rot_y=-0.28, scale=0.74, parent=interior_sockets, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_lantern', (1.14, 0.740, -0.02), rot_y=0.25, scale=0.68, parent=interior_sockets, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_throw', (1.00, 0.503, 0.82), rot_y=0.06, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car02_SoloSeatB', 'surfaceBounds': solo_seat})
        make_socket('socket_fern', (1.14, 0.740, 2.38), rot_y=0.42, scale=0.50, parent=interior_sockets, extras={'hostSurface': 'Car02_Bay2SoloTable', 'surfaceBounds': bay2_solo})
        make_socket('socket_speaker', (-0.88, 0.740, 2.20), rot_y=0.42, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car02_Bay2PairTable', 'surfaceBounds': bay2_pair})
        make_socket('socket_laptop', (1.03, 0.740, 2.08), rot_y=0.95, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car02_Bay2SoloTable', 'surfaceBounds': bay2_solo})
    elif is_sleeper:
        # Car 04 · Nightjet Sleeper (Abteil mounted at x = -0.42; speaker placed on dedicated curved alcove shelf!)
        hero_tbl = [-1.16, -0.60, -0.20, 0.20, 0.681]
        hero_shf = [-1.34, -1.00, -0.31, 0.31, 1.688]
        hero_berth = [-1.33, 0.45, 0.38, 1.04, 0.483]
        adj_tbl = [-1.16, -0.60, -2.40, -2.00, 0.681]
        adj_berth = [-1.33, 0.45, -3.24, -2.58, 0.483]
        make_socket('socket_tea_service', (-0.88, 0.681, 0.08), rot_y=0.0, scale=0.62, parent=interior_sockets, extras={'hostSurface': 'Car04_HeroPedestalTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_journal', (-0.76, 0.681, -0.08), rot_y=-0.18, scale=0.56, parent=interior_sockets, extras={'hostSurface': 'Car04_HeroPedestalTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_lantern', (-1.13, 1.688, 0.18), rot_y=0.18, scale=0.48, parent=interior_sockets, extras={'hostSurface': 'Car04_HeroAlcoveShelf', 'surfaceBounds': hero_shf})
        make_socket('socket_speaker', (-1.13, 1.688, -0.14), rot_y=math.pi * 0.5, scale=0.54, parent=interior_sockets, extras={'hostSurface': 'Car04_HeroAlcoveShelf', 'surfaceBounds': hero_shf})
        make_socket('socket_throw', (0.08, 0.483, 0.72), rot_y=-0.14, scale=0.78, parent=interior_sockets, extras={'hostSurface': 'Car04_HeroLowerBerthPosZ', 'surfaceBounds': hero_berth})
        make_socket('socket_fern', (-0.84, 0.681, -2.20), rot_y=0.45, scale=0.60, parent=interior_sockets, extras={'hostSurface': 'Car04_AdjPedestalTable', 'surfaceBounds': adj_tbl})
        make_socket('socket_laptop', (-0.36, 0.483, -2.90), rot_y=0.82, scale=0.80, parent=interior_sockets, extras={'hostSurface': 'Car04_AdjLowerBerthNegZ', 'surfaceBounds': adj_berth})
        make_socket('socket_corridor_curtain', (0.475, 1.965, 1.02), rot_y=0.0, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car04_CorridorCurtainRail', 'spanZ': 2.04, 'height': 1.62})
    elif is_deluxe:
        # Car 05 · Deluxe Suite (Suites at z = -5, 0, +5)
        hero_tbl = [0.76, 1.32, 0.40, 1.12, 0.720]
        hero_ns = [0.62, 1.34, -2.44, -2.06, 0.620]
        hero_bed = [-0.54, 0.60, -2.04, -0.48, 0.610]
        hero_ward = [-0.57, -0.35, 1.01, 1.61, 0.492]
        suite3_tbl = [0.76, 1.32, 5.40, 6.12, 0.720]
        make_socket('socket_tea_service', (0.96, 0.720, 0.78), rot_y=0.0, scale=0.96, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroBistroTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_journal', (0.94, 0.720, 0.54), rot_y=-0.24, scale=0.72, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroBistroTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_lantern', (1.14, 0.620, -2.24), rot_y=0.22, scale=0.70, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroNightstand', 'surfaceBounds': hero_ns})
        make_socket('socket_fern', (0.80, 0.620, -2.24), rot_y=0.35, scale=0.62, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroNightstand', 'surfaceBounds': hero_ns})
        make_socket('socket_throw', (0.36, 0.610, -1.22), rot_y=0.14, scale=0.76, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroBedDuvet', 'surfaceBounds': hero_bed})
        make_socket('socket_speaker', (-0.46, 0.492, 1.31), rot_y=math.pi * 0.5, scale=0.64, parent=interior_sockets, extras={'hostSurface': 'Car05_HeroWardrobeLedge', 'surfaceBounds': hero_ward})
        make_socket('socket_laptop', (0.98, 0.720, 5.76), rot_y=-0.42, scale=0.84, parent=interior_sockets, extras={'hostSurface': 'Car05_Suite3BistroTable', 'surfaceBounds': suite3_tbl})
        make_socket('socket_corridor_curtain', (-0.52, 1.965, 0.96), rot_y=0.0, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car05_CorridorCurtainRail', 'spanZ': 0.94, 'height': 1.90})
    elif is_bistro:
        # Car 07 · SBB Giruno Restaurant
        hero_tbl = [0.73, 1.37, -0.34, 0.34, 0.750]
        bar_ret = [-0.89, -0.47, -3.98, -3.52, 1.009]
        stand_bar = [1.02, 1.38, -5.65, -3.45, 1.006]
        bench_b = [0.66, 1.38, 2.78, 3.26, 0.461]
        bay2_dbl = [-1.36, -0.32, 1.86, 2.54, 0.750]
        bay4_dbl = [-1.36, -0.32, 4.06, 4.74, 0.750]
        make_socket('socket_tea_service', (1.04, 0.750, 0.04), rot_y=0.0, scale=0.96, parent=interior_sockets, extras={'hostSurface': 'Car07_HeroSoloTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_journal', (0.94, 0.750, -0.18), rot_y=-0.26, scale=0.76, parent=interior_sockets, extras={'hostSurface': 'Car07_HeroSoloTable', 'surfaceBounds': hero_tbl})
        make_socket('socket_lantern', (-0.62, 1.009, -3.72), rot_y=0.18, scale=0.72, parent=interior_sockets, extras={'hostSurface': 'Car07_EspressoBarLReturn', 'surfaceBounds': bar_ret})
        make_socket('socket_fern', (1.18, 1.006, -4.55), rot_y=0.35, scale=0.76, parent=interior_sockets, extras={'hostSurface': 'Car07_StandUpWindowBar', 'surfaceBounds': stand_bar})
        make_socket('socket_throw', (1.02, 0.461, 3.02), rot_y=0.06, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car07_Bay2SoloBenchB', 'surfaceBounds': bench_b})
        make_socket('socket_speaker', (-0.82, 0.750, 2.20), rot_y=0.48, scale=1.0, parent=interior_sockets, extras={'hostSurface': 'Car07_Bay2DoubleTable', 'surfaceBounds': bay2_dbl})
        make_socket('socket_laptop', (-0.82, 0.750, 4.40), rot_y=0.78, scale=0.88, parent=interior_sockets, extras={'hostSurface': 'Car07_Bay4DoubleTable', 'surfaceBounds': bay4_dbl})

    if variant == 'compartments':
        # The corridor, floor and ceiling stay in coach-sleeper. Only this flank changes.
        import bpy
        for obj in list(bpy.data.objects):
            if obj not in (wall_right, window_right, *wall_right.children_recursive, *window_right.children_recursive):
                bpy.data.objects.remove(obj, do_unlink=True)
    export_glb(os.path.join(out_dir, 'train', filename))


def _build_lod_bogies(mats, parent, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z)):
    """Sculpted exterior-LOD air-suspension bogies matching exact wheel/sideframe silhouette & railhead contact (y=0)."""
    bogies_group = make_group('bogies', (0, 0, 0), parent=parent)
    steel = mats['ext_dark_steel']
    w_steel = mats['ext_wheel_steel']
    alu = mats['ext_ivory']
    rubber = mats['ext_rubber']

    sf_poly = [
        (-1.40, 0.42), (-1.34, 0.64), (-0.78, 0.68), (-0.42, 0.74),
        (0.42, 0.74), (0.78, 0.68), (1.34, 0.64), (1.40, 0.42),
        (1.18, 0.37), (1.18, 0.52), (0.84, 0.52), (0.68, 0.36),
        (-0.68, 0.36), (-0.84, 0.52), (-1.18, 0.52), (-1.18, 0.37),
    ]
    wheel_prof = [
        (0.072, -0.068), (0.35, -0.064), (WHEEL_R - 0.008, -0.064), (WHEEL_R, 0.044),
        (WHEEL_R + 0.032, 0.056), (WHEEL_R + 0.032, 0.072), (0.35, 0.072), (0.072, 0.068),
    ]

    axle_idx = 0
    for b_idx, bz in enumerate(bogie_zs):
        b_node = make_group(f'bogie_{b_idx}', (0, 0, bz), parent=bogies_group)
        add_box(f'bolster_{b_idx}', (2.06, 0.22, 0.58), (0, 0.68, 0), material=steel, parent=b_node, bevel=0.0)
        for side_s in (-1, 1):
            fx = side_s * (HALF_GAUGE + 0.26)
            add_extruded_polygon_x(
                f'sideframe_{b_idx}_{side_s:+.0f}', [(z*AXLE_SPREAD/1.05,y) for z,y in sf_poly], 0.125,
                pos=(fx, 0, 0), material=steel, parent=b_node, bevel=0.0
            )
            add_cylinder(f'air_bellows_{b_idx}_{side_s:+.0f}', 0.165, 0.26, (fx, 0.65, 0.0), segments=8, material=rubber, parent=b_node)
            add_cylinder(f'air_cap_t_{b_idx}_{side_s:+.0f}', 0.168, 0.030, (fx, 0.79, 0.0), segments=8, material=alu, parent=b_node)
            for az in (-AXLE_SPREAD, AXLE_SPREAD):
                add_box(f'axlebox_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.19, 0.23, 0.26), (fx + side_s * 0.025, WHEEL_R, az), material=steel, parent=b_node, bevel=0.0)
                add_cylinder(
                    f'axlecap_{b_idx}_{side_s:+.0f}_{az:+.1f}', 0.074, 0.044,
                    (fx + side_s * 0.112, WHEEL_R, az), rot=(0, 0, math.pi * 0.5),
                    segments=8, material=alu, parent=b_node
                )

        for az in (-AXLE_SPREAD, AXLE_SPREAD):
            w_pivot = make_group(f'wheel_axle_{axle_idx}', (0, WHEEL_R, bz + az), parent=bogies_group)
            axle_idx += 1
            add_cylinder(
                f'axle_shaft_{axle_idx}', 0.072, HALF_GAUGE * 2.0 + 0.44,
                (0, 0, 0), rot=(0, 0, math.pi * 0.5), segments=6, material=steel, parent=w_pivot
            )
            for side_s in (-1, 1):
                rot_z = math.pi * 0.5 if side_s > 0 else -math.pi * 0.5
                add_lathe(
                    f'wheel_{axle_idx}_{side_s:+.0f}', wheel_prof, segments=12,
                    pos=(side_s * HALF_GAUGE, 0, 0), rot=(0, 0, rot_z),
                    material=w_steel, parent=w_pivot, smooth=True, smooth_angle_deg=48.0
                )
    return bogies_group


def _build_lod_gangway(mats, parent, z_pos, tag, span_m=0.48):
    """Exterior-LOD corrugated Jacobs neoprene gangway bellows matching exact silhouette & inter-car span."""
    rubber = mats['ext_rubber']
    graphite = mats['ext_slate_dark']
    n_ribs = 3
    z_dir = 1.0 if z_pos > 0 else -1.0
    step_z = span_m / n_ribs
    for i in range(n_ribs):
        rz = z_pos + z_dir * (step_z * 0.5 + i * step_z)
        is_crest = (i % 2 == 0)
        w = 2.74 if is_crest else 2.56
        h = 2.44 if is_crest else 2.30
        add_rounded_frame(
            f'bellows_rib_{tag}_{i}', inner_w=w - 0.28, inner_h=h - 0.28,
            frame_w=0.15, depth=step_z * 0.86, corner_r=0.28, corner_seg=2,
            pos=(0, 2.26, rz), material=rubber, parent=parent, bevel=0.0
        )
    add_box(
        f'bellows_core_{tag}', (2.46, 2.26, span_m + 0.04),
        (0, 2.24, z_pos + z_dir * (span_m * 0.5)), material=rubber, parent=parent, bevel=0.0
    )
    add_box(
        f'bellows_roof_apron_{tag}', (2.06, 0.14, span_m + 0.04),
        (0, 3.51, z_pos + z_dir * (span_m * 0.5)), material=graphite, parent=parent, bevel=0.0
    )
    add_box(
        f'bellows_skirt_apron_{tag}', (2.50, 0.34, span_m),
        (0, 0.94, z_pos + z_dir * (span_m * 0.5)), material=graphite, parent=parent, bevel=0.0
    )
    add_rounded_frame(
        f'bellows_face_{tag}', inner_w=2.38, inner_h=2.14,
        frame_w=0.14, depth=0.045, corner_r=0.26, corner_seg=2,
        pos=(0, 2.26, z_pos + z_dir * span_m), material=graphite, parent=parent, bevel=0.0
    )


def build_coach_exterior_lod(out_dir, filename='coach-lounge-lod.glb'):
    """
    Build sculpted ~6k-9k-tri exterior LOD (`coach-lounge-lod.glb`) for distant instanced passenger coaches.
    Preserves 100% identical dimensions (18.0 m x 3.04 m, y=0..3.89 m), 7-window 2.20 m pitch, SBB Signal Red
    cant stripe & plug doors, rounded roof vault, HVAC pods, folded pantograph, corrugated Jacobs gangway bellows,
    aero skirts, and railhead-seated air-suspension bogies — stripping all invisible interior trim and sub-cm bevels.
    """
    reset_scene()
    mats = get_foundry_materials()

    root = make_group('CoachRoot', (0, 0, 0))
    floor_chassis = make_group('floor_chassis', (0, 0, 0), parent=root)
    roof = make_group('roof', (0, 0, 0), parent=root)
    wall_left = make_group('wall_left', (0, 0, 0), parent=root)
    wall_right = make_group('wall_right', (0, 0, 0), parent=root)
    window_left = make_group('window_left', (0, 0, 0), parent=root)
    window_right = make_group('window_right', (0, 0, 0), parent=root)
    end_bulkheads = make_group('end_bulkheads', (0, 0, 0), parent=root)
    gangway_bellows = make_group('gangway_bellows', (0, 0, 0), parent=root)

    hull_white = mats['ext_slate']
    graphite = mats['ext_slate_dark']
    swiss_red = mats['ext_swiss_red']
    alu_ext = mats['ext_ivory']
    steel = mats['ext_dark_steel']
    door_led = mats['door_ready_led']
    amber_led = mats['cove_led_warm']
    glass = mats['glass_window']

    # 1. Railhead-seated air-suspension bogies & aerodynamic underbody fairing skirts
    _build_lod_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))

    center_span = max(4.0, CAR_LENGTH - 9.2)
    add_box('solebar_frame', (CAR_WIDTH - 0.10, 0.22, CAR_LENGTH - 0.14), (0, 0.94, 0), material=steel, parent=floor_chassis, bevel=0.0)
    for s in (-1, 1):
        add_box(f'aero_skirt_center_{s:+.0f}', (0.095, 0.58, center_span), (s * (CAR_HALF_W - 0.072), 0.73, 0), rot=(0, 0, s * -0.10), material=graphite, parent=floor_chassis, bevel=0.0)
        add_box(f'aero_skirt_sill_{s:+.0f}', (0.085, 0.30, CAR_LENGTH - 0.10), (s * (CAR_HALF_W - 0.042), 0.98, 0), material=graphite, parent=floor_chassis, bevel=0.0)
    add_box('underbody_belly_pan', (2.38, 0.36, center_span - 0.25), (0, 0.66, 0), material=steel, parent=floor_chassis, bevel=0.0)

    # 2. Corrugated Jacobs gangway bellows at both ends
    _build_lod_gangway(mats, gangway_bellows, CAR_HALF_L - 0.02, 'front', span_m=0.48)
    _build_lod_gangway(mats, gangway_bellows, -(CAR_HALF_L - 0.02), 'rear', span_m=0.48)

    # 3. Exterior side walls, SBB Giruno window band, cant stripe, window frames/glazing & red plug doors
    all_bay_centers = [-6.60, -4.40, -2.20, 0.00, 2.20, 4.40, 6.60]
    inner_pier_zs = [-5.50, -3.30, -1.10, 1.10, 3.30, 5.50]
    win_w, win_h = 1.62, 0.92
    win_sill_y = FLOOR_Y + 0.80
    win_top_y = FLOOR_Y + 1.72
    win_cy = (win_sill_y + win_top_y) * 0.5
    wall_h = 2.14
    wall_cy = 2.19
    door_zs = [-8.30, 8.30]

    for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
        outer_x = side_s * (CAR_HALF_W - 0.042)
        rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5
        holes = [(cz * side_s, win_cy - wall_cy, win_w + 0.04, win_h + 0.04) for cz in all_bay_centers]
        for dz in door_zs:
            holes.append((dz * side_s, 2.09 - wall_cy, 0.86, 1.92))

        add_wall_with_openings(
            f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
            pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
            material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.0
        )
        add_box(
            f'ext_cant_red_stripe_{side_s:+.0f}', (0.046, 0.165, CAR_LENGTH - 0.04),
            (outer_x + side_s * 0.022, 3.18, 0), rot=(0, 0, side_s * 0.14),
            material=swiss_red, parent=w_node, bevel=0.0
        )
        add_box(f'ext_ribbon_sill_{side_s:+.0f}', (0.026, 0.075, CAR_LENGTH - 2.25), (outer_x + side_s * 0.035, win_sill_y - 0.045, 0), material=graphite, parent=w_node, bevel=0.0)
        add_box(f'ext_ribbon_head_{side_s:+.0f}', (0.026, 0.085, CAR_LENGTH - 2.25), (outer_x + side_s * 0.035, win_top_y + 0.048, 0), material=graphite, parent=w_node, bevel=0.0)
        for p_z in inner_pier_zs:
            add_box(f'ext_ribbon_mullion_{side_s:+.0f}_{p_z:+.2f}', (0.028, win_h + 0.14, 0.62), (outer_x + side_s * 0.035, win_cy, p_z), material=graphite, parent=w_node, bevel=0.0)
        for end_pz in (-7.62, 7.62):
            add_box(f'ext_ribbon_end_{side_s:+.0f}_{end_pz:+.2f}', (0.028, win_h + 0.14, 0.44), (outer_x + side_s * 0.035, win_cy, end_pz), material=graphite, parent=w_node, bevel=0.0)

        for b_i, cz in enumerate(all_bay_centers):
            add_rounded_frame(
                f'win_ext_frit_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.01, inner_h=win_h - 0.01,
                frame_w=0.044, depth=0.090, corner_r=0.036, corner_seg=1,
                pos=(outer_x + side_s * 0.008, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.0
            )
            add_rounded_pane(
                f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.032, corner_seg=1,
                pos=(outer_x - side_s * 0.016, win_cy, cz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )

        for d_i, dz in enumerate(door_zs):
            inward_z = -1.0 if dz > 0 else 1.0
            add_box(
                f'vest_door_leaf_{side_s:+.0f}_{d_i}', (0.058, 1.90, 0.84),
                (outer_x + side_s * 0.008, 2.09, dz), material=swiss_red, parent=w_node, bevel=0.0
            )
            add_rounded_frame(
                f'vest_door_frame_{side_s:+.0f}_{d_i}', inner_w=0.85, inner_h=1.91,
                frame_w=0.028, depth=0.068, corner_r=0.032, corner_seg=1,
                pos=(outer_x + side_s * 0.014, 2.09, dz), rot=(0, math.pi * 0.5, 0),
                material=alu_ext, parent=w_node, bevel=0.0
            )
            add_rounded_pane(
                f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.36, 1.14, corner_r=0.04, corner_seg=1,
                pos=(outer_x + side_s * 0.044, 2.38, dz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=graphite, parent=win_node
            )
            add_box(f'vest_status_led_{side_s:+.0f}_{d_i}', (0.016, 0.020, 0.56), (outer_x + side_s * 0.038, 3.08, dz), material=door_led, parent=w_node, bevel=0.0)
            sign_z = dz + inward_z * 0.66
            add_box(f'ext_dest_led_bezel_{side_s:+.0f}_{d_i}', (0.020, 0.135, 0.44), (outer_x + side_s * 0.052, 2.52, sign_z), material=graphite, parent=w_node, bevel=0.0)
            add_box(f'ext_dest_led_strip_{side_s:+.0f}_{d_i}', (0.012, 0.048, 0.36), (outer_x + side_s * 0.060, 2.52, sign_z), material=amber_led, parent=w_node, bevel=0.0)

    # 4. Rounded Giruno roof vault (12-seg outer arch), recessed dark trough, HVAC pods, HV busbar & folded pantograph
    def outer_roof_ring(z, rx, ry, y_base, n=12):
        ring = []
        for i in range(n + 1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * rx, y_base + math.sin(a) * ry, z))
        return ring

    main_roof_secs = [
        outer_roof_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.02, 0.36, 3.20, 12),
        outer_roof_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.20, 12),
        outer_roof_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.20, 12),
        outer_roof_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.02, 0.36, 3.20, 12),
    ]
    add_loft('coach_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=48.0)
    add_box('coach_hvac_shroud', (2.02, 0.12, 17.5), (0, 3.55, 0), material=graphite, parent=roof, bevel=0.0)
    for s in (-1, 1):
        add_box(f'coach_roof_fairing_{s:+.0f}', (0.11, 0.095, 17.3), (s * 1.01, 3.595, 0), rot=(0, 0, s * -0.24), material=hull_white, parent=roof, bevel=0.0)
    for hz in (-3.8, 3.8):
        add_box(f'coach_hvac_pod_{hz:+.1f}', (1.52, 0.085, 2.55), (0, 3.62, hz), material=graphite, parent=roof, bevel=0.0)
        for fan_z in (-0.62, 0.62):
            add_cylinder(f'coach_hvac_fan_{hz:+.1f}_{fan_z:+.2f}', 0.32, 0.020, (0, 3.672, hz + fan_z), segments=8, material=alu_ext, parent=roof)

    add_tube(
        'coach_hv_busbar',
        [(0.58, 3.70, -(CAR_HALF_L + 0.12)), (0.58, 3.70, CAR_HALF_L + 0.12)],
        radius=0.015, radial_segments=5, material=alu_ext, parent=roof
    )
    for iz in (-7.6, -5.4, -1.6, 1.6, 5.4, 7.6):
        add_cylinder(f'coach_hv_ins_{iz:+.1f}', 0.044, 0.148, (0.58, 3.624, iz), segments=6, material=hull_white, parent=roof)

    # Folded secondary single-arm pantograph tucked cleanly inside the center roof well
    add_box('coach_panto_frame', (1.12, 0.048, 1.44), (-0.08, 3.64, 0.0), material=graphite, parent=roof, bevel=0.0)
    add_tube('coach_panto_arm_lo', [(-0.08, 3.68, 0.44), (-0.08, 3.80, -0.64)], radius=0.024, radial_segments=5, material=alu_ext, parent=roof)
    add_tube('coach_panto_arm_hi', [(-0.08, 3.80, -0.64), (-0.08, 3.86, 0.26)], radius=0.016, radial_segments=5, material=alu_ext, parent=roof)
    for c_dz in (-0.09, 0.09):
        add_box(f'coach_panto_carbon_{c_dz:+.2f}', (1.10, 0.024, 0.038), (-0.08, 3.88, 0.26 + c_dz), material=graphite, parent=roof, bevel=0.0)
        add_box(f'coach_panto_horn_{c_dz:+.2f}', (1.42, 0.016, 0.018), (-0.08, 3.855, 0.26 + c_dz), material=alu_ext, parent=roof, bevel=0.0)

    # 5. Exterior end bulkheads
    for z_pos, tag in ((CAR_HALF_L - 0.12, 'front'), (-(CAR_HALF_L - 0.12), 'rear')):
        z_dir = 1.0 if z_pos > 0 else -1.0
        ext_z = z_pos + z_dir * 0.07
        add_box(f'bh_ext_l_{tag}', (1.02, 2.22, 0.08), (0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.0)
        add_box(f'bh_ext_r_{tag}', (1.02, 2.22, 0.08), (-0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.0)
        add_box(f'bh_ext_hdr_{tag}', (1.20, 0.38, 0.08), (0, 3.09, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.0)

    export_glb(os.path.join(out_dir, 'train', filename))


def main():
    extra = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only_lod = '--only-lod' in extra
    pos_args = [a for a in extra if not a.startswith('--')]
    out_dir = pos_args[0] if pos_args else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    if only_lod:
        build_coach_exterior_lod(out_dir, 'coach-lounge-lod.glb')
        return
    build_locomotive(out_dir)
    build_coach_shell(out_dir, 'coach-lounge.glb', variant='giruno-saloon')
    build_coach_shell(out_dir, 'coach-sleeper.glb', variant='sleeper')
    build_coach_shell(out_dir, 'coach-deluxe.glb', variant='deluxe')
    build_coach_shell(out_dir, 'coach-cafe.glb', variant='bistro')


if __name__ == '__main__':
    main()
