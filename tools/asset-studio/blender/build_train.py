"""
Chill Window 2.0 — Blender 5.3.0 Hero Train Foundry (`build_train.py`)

Generates 4 sculpted, beveled, high-craft binary glTF 2.0 (.glb) assets:
  - public/models/train/locomotive.glb
  - public/models/train/coach-lounge.glb
  - public/models/train/coach-cafe.glb
  - public/models/train/coach-tail.glb

Coordinate Convention:
  +X = Left (hero window view side), +Y = Up (y=0 is rail top), +Z = Forward (prow).
  Standard Gauge = 1.435m (HALF_GAUGE = 0.7175m).
  Carriage Length = 18.0m, Width = 3.04m, Floor Top = 1.08m, Bogie Z = +/-6.2m.
"""

import math
import os
import sys
import bmesh
from mathutils import Vector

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
    add_sphere,
    add_torus,
    add_tube,
    add_wall_with_openings,
    export_glb,
    finalize_bmesh,
    get_foundry_materials,
    make_group,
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
AXLE_SPREAD = 1.05


def _helix_points(cx, y0, cz, radius, height, turns=4.5, steps_per_turn=10):
    pts = []
    total = int(turns * steps_per_turn) + 1
    for i in range(total):
        t = i / (total - 1)
        ang = t * turns * math.tau
        pts.append((cx + math.cos(ang) * radius, y0 + t * height, cz + math.sin(ang) * radius))
    return pts


def build_detailed_bogies(mats, parent, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z)):
    """
    Build two sculpted twin-axle railway bogie trucks with:
    - Lathed flanged steel wheels (conical tread, inner flange, dished web, hub boss)
    - Animated wheel_axle_0..3 Empties at exact axle centers (0, WHEEL_R, z)
    - Sculpted cast-steel sideframes with arch cutouts & bolted axlebox pedestals
    - Real 3D helical primary & secondary coil springs
    - Brake discs, clasp brake shoes, yaw dampers & central bolster beam
    """
    bogies_group = make_group('bogies', (0, 0, 0), parent=parent)
    steel = mats['ext_dark_steel']
    w_steel = mats['ext_wheel_steel']
    brass = mats['theme_brass']
    iron = mats['cast_iron']

    axle_idx = 0
    for b_idx, bz in enumerate(bogie_zs):
        b_node = make_group(f'bogie_{b_idx}', (0, 0, bz), parent=bogies_group)

        # Central cast bolster & pivot kingpin housing
        add_box(f'bolster_{b_idx}', (2.06, 0.24, 0.62), (0, 0.68, 0), material=steel, parent=b_node, bevel=0.025)
        add_cylinder(f'kingpin_{b_idx}', 0.24, 0.16, (0, 0.84, 0), segments=16, material=iron, parent=b_node)

        # Longitudinal brake rigging tie-bars
        for sx in (-0.42, 0.42):
            add_box(f'tiebar_{b_idx}_{sx:+.1f}', (0.07, 0.08, 2.25), (sx, 0.56, 0), material=steel, parent=b_node, bevel=0.01)

        # Sculpted sideframes (left & right outside the wheels)
        for side_s in (-1, 1):
            fx = side_s * (HALF_GAUGE + 0.26)
            # Sculpted arched sideframe profile in (z, y)
            sf_poly = [
                (-1.42, 0.40), (-1.38, 0.62), (-0.82, 0.66), (-0.45, 0.72),
                (0.45, 0.72), (0.82, 0.66), (1.38, 0.62), (1.42, 0.40),
                (1.22, 0.36), (1.22, 0.52), (0.86, 0.52), (0.72, 0.34),
                (-0.72, 0.34), (-0.86, 0.52), (-1.22, 0.52), (-1.22, 0.36),
            ]
            add_extruded_polygon_x(
                f'sideframe_{b_idx}_{side_s:+.0f}', sf_poly, 0.13,
                pos=(fx, 0, 0), material=steel, parent=b_node, bevel=0.014, bevel_segments=1
            )

            # Secondary suspension helical coil spring pair at bogie center
            for dz in (-0.18, 0.18):
                pts = _helix_points(fx, 0.50, dz, radius=0.082, height=0.28, turns=4.2, steps_per_turn=9)
                add_tube(f'sec_spring_{b_idx}_{side_s:+.0f}_{dz:+.2f}', pts, radius=0.019, radial_segments=6, material=brass, parent=b_node)
                add_cylinder(f'spring_cap_t_{b_idx}_{side_s:+.0f}_{dz:+.2f}', 0.105, 0.03, (fx, 0.79, dz), segments=12, material=iron, parent=b_node)
                add_cylinder(f'spring_cap_b_{b_idx}_{side_s:+.0f}_{dz:+.2f}', 0.105, 0.03, (fx, 0.49, dz), segments=12, material=iron, parent=b_node)

            # Yaw damper cylinder angled cleanly alongside the frame
            add_tube(
                f'damper_{b_idx}_{side_s:+.0f}',
                [(fx + side_s * 0.09, 0.66, -0.32), (fx + side_s * 0.09, 0.76, 0.38)],
                radius=0.032, radial_segments=8, material=iron, parent=b_node
            )

            # Axlebox journal housings + primary coil springs at front/rear axles
            for az in (-AXLE_SPREAD, AXLE_SPREAD):
                add_box(f'axlebox_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.19, 0.24, 0.25), (fx + side_s * 0.02, WHEEL_R, az), material=iron, parent=b_node, bevel=0.02)
                add_cylinder(
                    f'axlecap_{b_idx}_{side_s:+.0f}_{az:+.1f}', 0.075, 0.05,
                    (fx + side_s * 0.11, WHEEL_R, az), rot=(0, 0, math.pi * 0.5),
                    segments=10, material=brass, parent=b_node
                )
                # Twin small primary springs flanking axlebox
                for p_dz in (-0.16, 0.16):
                    pts = _helix_points(fx, WHEEL_R + 0.04, az + p_dz, radius=0.044, height=0.18, turns=3.5, steps_per_turn=8)
                    add_tube(f'pri_spring_{b_idx}_{side_s:+.0f}_{az:+.1f}_{p_dz:+.2f}', pts, radius=0.011, radial_segments=6, material=steel, parent=b_node)

                # Brake shoe blocks hugging wheel tread
                shoe_z = az - (0.45 if az > 0 else -0.45)
                add_box(f'brakeshoe_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.12, 0.22, 0.08), (side_s * HALF_GAUGE, WHEEL_R, shoe_z), material=iron, parent=b_node, bevel=0.01)

        # Two animated flanged wheelset axles
        for az in (-AXLE_SPREAD, AXLE_SPREAD):
            w_pivot = make_group(f'wheel_axle_{axle_idx}', (0, WHEEL_R, bz + az), parent=bogies_group)
            axle_idx += 1

            # Solid steel axle shaft
            add_cylinder(
                f'axle_shaft_{axle_idx}', 0.075, HALF_GAUGE * 2.0 + 0.44,
                (0, 0, 0), rot=(0, 0, math.pi * 0.5), segments=12, material=steel, parent=w_pivot
            )

            # Inboard ventilated brake discs
            for dx in (-0.36, 0.36):
                add_cylinder(
                    f'brakedisc_{axle_idx}_{dx:+.2f}', 0.28, 0.045,
                    (dx, 0, 0), rot=(0, 0, math.pi * 0.5), segments=16, material=w_steel, parent=w_pivot
                )

            # Left & right lathed flanged railway wheels (revolved around Y then rotated +/-90 around Z)
            # Profile (r, y_along_axle) where y=0 is tread centerline; inner flange faces toward x=0!
            for side_s in (-1, 1):
                wheel_prof = [
                    (0.075, -0.075),
                    (0.14, -0.075),
                    (0.15, -0.042),
                    (0.35, -0.032),
                    (0.365, -0.068),
                    (WHEEL_R - 0.008, -0.068),
                    (WHEEL_R, 0.042),
                    (WHEEL_R + 0.034, 0.056),  # inner flange crest!
                    (WHEEL_R + 0.034, 0.074),
                    (WHEEL_R - 0.015, 0.082),
                    (0.36, 0.078),
                    (0.34, 0.036),
                    (0.15, 0.044),
                    (0.14, 0.075),
                    (0.075, 0.075),
                ]
                # Rotate so +Y of lathe points toward x = 0 (inner flange on inside of rail!)
                rot_z = math.pi * 0.5 if side_s > 0 else -math.pi * 0.5
                add_lathe(
                    f'wheel_{axle_idx}_{side_s:+.0f}', wheel_prof, segments=22,
                    pos=(side_s * HALF_GAUGE, 0, 0), rot=(0, 0, rot_z),
                    material=w_steel, parent=w_pivot, smooth=True, smooth_angle_deg=48.0
                )

    return bogies_group


def build_gangway_bellows(mats, parent, z_pos, tag):
    """Build multi-ribbed accordion rubber inter-car gangway bellows with steel faceplate."""
    rubber = mats['ext_rubber']
    steel = mats['ext_dark_steel']
    n_ribs = 5
    z_dir = 1.0 if z_pos > 0 else -1.0
    for i in range(n_ribs):
        rz = z_pos + z_dir * (0.06 + i * 0.085)
        w = 1.56 if i % 2 == 0 else 1.44
        h = 2.28 if i % 2 == 0 else 2.18
        add_rounded_frame(
            f'bellows_rib_{tag}_{i}', inner_w=w - 0.28, inner_h=h - 0.28,
            frame_w=0.15, depth=0.075, corner_r=0.22, corner_seg=4,
            pos=(0, 2.22, rz), material=rubber, parent=parent, bevel=0.008
        )
    # Dark inner passage tunnel backing
    add_box(f'bellows_core_{tag}', (1.28, 2.02, 0.44), (0, 2.20, z_pos + z_dir * 0.22), material=rubber, parent=parent, bevel=0.0)
    # End steel buffer diaphragm plate
    add_rounded_frame(
        f'bellows_face_{tag}', inner_w=1.22, inner_h=1.96,
        frame_w=0.14, depth=0.04, corner_r=0.20, corner_seg=4,
        pos=(0, 2.22, z_pos + z_dir * 0.44), material=steel, parent=parent, bevel=0.005
    )


def build_underframe_equipment(mats, parent, length_m):
    """Build sculpted underframe sill beams, cylindrical air reservoirs, battery crates & skirt fairings."""
    steel = mats['ext_dark_steel']
    slate = mats['ext_slate']
    brass = mats['theme_brass']
    iron = mats['cast_iron']

    # Main heavy steel solebar chassis slab
    add_box('solebar_frame', (CAR_WIDTH - 0.12, 0.22, length_m - 0.16), (0, 0.93, 0), material=steel, parent=parent, bevel=0.018)

    # Recessed equipment skirts along lower flanks between bogies
    for s in (-1, 1):
        add_box(f'lower_skirt_{s:+.0f}', (0.08, 0.34, length_m - 0.12), (s * (CAR_HALF_W - 0.05), 0.97, 0), material=slate, parent=parent, bevel=0.015)
        add_box(f'belt_brass_{s:+.0f}', (0.045, 0.055, length_m - 0.04), (s * (CAR_HALF_W + 0.002), 1.15, 0), material=brass, parent=parent, bevel=0.008)

    # Under-belly battery boxes + twin cylindrical compressed-air reservoirs between bogies
    add_box('battery_box', (1.95, 0.40, 2.6), (0, 0.62, -1.6), material=steel, parent=parent, bevel=0.025)
    add_box('hvac_pod', (1.85, 0.36, 2.1), (0, 0.64, 2.2), material=iron, parent=parent, bevel=0.025)
    for ax in (-0.52, 0.52):
        add_cylinder(
            f'air_tank_{ax:+.2f}', 0.21, 2.2, (ax, 0.62, 0.1),
            rot=(math.pi * 0.5, 0, 0), segments=16, material=steel, parent=parent
        )
        for cap_z in (-1.0, 1.2):
            add_sphere(f'air_cap_{ax:+.2f}_{cap_z:+.1f}', 0.21, (ax, 0.62, cap_z), scale=(1, 1, 0.55), segments=14, rings=8, material=steel, parent=parent)


def _loco_cross_section(z, half_w, y_bot, y_belt, y_shoulder, y_roof, prow_curve=0.0):
    """
    Generate a 16-point closed smooth cross-section ring at station z for the aerodynamic locomotive hull.
    Includes tumblehome at sill, sculpted cheek rib crease, rounded cantrail shoulders, and vaulted crown.
    """
    w_bot = half_w * 0.94
    w_mid = half_w
    w_rib = half_w + 0.022 * (1.0 - prow_curve * 0.4)
    w_sh = half_w * 0.96
    w_crown = half_w * 0.66
    # Subtle forward crown curvature at prow
    dz_nose = prow_curve * 0.26
    pts = [
        (0.0, y_bot, z + dz_nose * 0.5),
        (w_bot * 0.65, y_bot + 0.02, z + dz_nose * 0.35),
        (w_bot, y_bot + 0.09, z),
        (w_mid, y_bot + 0.42, z),
        (w_rib, y_belt, z),
        (w_mid, y_belt + 0.16, z),
        (w_sh, y_shoulder - 0.14, z),
        (w_sh * 0.90, y_shoulder + 0.08, z),
        (w_crown, y_roof - 0.06, z + dz_nose * 0.15),
        (0.0, y_roof, z + dz_nose * 0.30),
        (-w_crown, y_roof - 0.06, z + dz_nose * 0.15),
        (-w_sh * 0.90, y_shoulder + 0.08, z),
        (-w_sh, y_shoulder - 0.14, z),
        (-w_mid, y_belt + 0.16, z),
        (-w_rib, y_belt, z),
        (-w_mid, y_bot + 0.42, z),
        (-w_bot, y_bot + 0.09, z),
        (-w_bot * 0.65, y_bot + 0.02, z + dz_nose * 0.35),
    ]
    return pts


def build_locomotive(out_dir):
    """
    Build `public/models/train/locomotive.glb`:
    Sculpted aerodynamic Snowpiercer-meets-Orient-Express Grand Locomotive (~17.8m long).
    """
    reset_scene()
    mats = get_foundry_materials()

    root = make_group('LocomotiveRoot', (0, 0, 0))
    chassis = make_group('chassis', (0, 0, 0), parent=root)
    pantograph = make_group('pantograph', (0, 0, 0), parent=root)

    # 1. Detailed Dual-Axle Bogies & Spinning Wheelsets
    build_detailed_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))

    # 2. Underframe & Rear Gangway Bellows
    build_underframe_equipment(mats, chassis, 16.8)
    build_gangway_bellows(mats, chassis, -8.52, 'loco_rear')

    slate = mats['ext_slate']
    slate_dk = mats['ext_slate_dark']
    ivory = mats['ext_ivory']
    brass = mats['theme_brass']
    steel = mats['ext_dark_steel']
    chrome = mats['espresso_chrome']
    ceramic = mats['ext_ceramic']
    glass = mats['glass_window']
    headlamp = mats['headlamp_lens']
    walnut = mats['theme_wood']
    console_glow = mats['cab_console_glow']
    rubber = mats['ext_rubber']

    # 3. Sculpted Aerodynamic Fuselage (Multi-station loft: body -> cab brow -> recessed nose -> swept prow!)
    # Main body section from rear (-8.52) to cab brow (+6.42)
    body_stations = [
        _loco_cross_section(-8.52, 1.50, 1.04, 1.78, 3.06, 3.46, 0.0),
        _loco_cross_section(-8.38, 1.52, 1.04, 1.78, 3.08, 3.48, 0.0),
        _loco_cross_section(4.60, 1.52, 1.04, 1.78, 3.08, 3.48, 0.0),
        _loco_cross_section(5.55, 1.50, 1.04, 1.78, 3.04, 3.44, 0.15),
        _loco_cross_section(6.32, 1.46, 1.04, 1.78, 2.96, 3.32, 0.35),
    ]
    add_loft('loco_main_hull', body_stations, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=chassis, smooth=True, smooth_angle_deg=44.0)

    # Lower sculpted aerodynamic nose prow (z = 6.15 .. 9.34) sweeping smoothly forward beneath recessed windshield!
    nose_stations = [
        _loco_cross_section(6.15, 1.47, 1.04, 1.76, 2.26, 2.40, 0.18),
        _loco_cross_section(6.85, 1.45, 1.04, 1.76, 2.25, 2.39, 0.34),
        _loco_cross_section(7.55, 1.41, 1.04, 1.74, 2.20, 2.33, 0.54),
        _loco_cross_section(8.18, 1.33, 1.05, 1.70, 2.10, 2.22, 0.74),
        _loco_cross_section(8.66, 1.19, 1.06, 1.64, 1.96, 2.06, 0.88),
        _loco_cross_section(9.00, 0.96, 1.09, 1.54, 1.78, 1.86, 0.96),
        _loco_cross_section(9.20, 0.64, 1.14, 1.44, 1.60, 1.66, 1.00),
        _loco_cross_section(9.30, 0.32, 1.22, 1.38, 1.46, 1.49, 1.00),
    ]
    add_loft('loco_aero_prow', nose_stations, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=chassis, smooth=True, smooth_angle_deg=65.0)

    # Sculpted side cheek ribs sweeping from cab cheeks into the prow flank
    for s in (-1, 1):
        for r_idx, ry in enumerate((1.52, 1.70, 1.92)):
            pts = [
                (s * 1.51, ry, 4.6),
                (s * 1.48, ry, 6.4),
                (s * 1.42, ry - 0.04, 7.6),
                (s * 1.28, ry - 0.10, 8.55),
                (s * 1.02, ry - 0.14, 9.04),
            ]
            mat_rib = brass if r_idx == 1 else (ivory if r_idx == 2 else slate_dk)
            add_tube(f'prow_cheek_rib_{s:+.0f}_{r_idx}', pts, radius=0.026 if r_idx != 2 else 0.044, radial_segments=8, material=mat_rib, parent=chassis)

    # Continuous side livery stripes (warm ivory & brushed brass beltline moldings)
    for s in (-1, 1):
        add_box(f'livery_ivory_{s:+.0f}', (0.04, 0.20, 13.4), (s * 1.515, 1.88, -1.75), material=ivory, parent=chassis, bevel=0.008)
        add_box(f'livery_brass_lo_{s:+.0f}', (0.048, 0.052, 13.6), (s * 1.522, 1.72, -1.70), material=brass, parent=chassis, bevel=0.008)
        add_box(f'livery_brass_hi_{s:+.0f}', (0.044, 0.044, 14.1), (s * 1.495, 3.06, -1.45), material=brass, parent=chassis, bevel=0.007)

        # Recessed side engine cooling louver bays with individual angled louver slats!
        for bay_idx, lz in enumerate((-6.2, -4.0, -1.8, 0.4, 2.4)):
            add_box(f'louver_recess_{s:+.0f}_{bay_idx}', (0.05, 0.78, 1.52), (s * 1.505, 2.52, lz), material=slate_dk, parent=chassis, bevel=0.006)
            add_rounded_frame(
                f'louver_frame_{s:+.0f}_{bay_idx}', inner_w=1.44, inner_h=0.70, frame_w=0.045, depth=0.06,
                corner_r=0.07, corner_seg=3, pos=(s * 1.52, 2.52, lz), rot=(0, math.pi * 0.5, 0),
                material=brass, parent=chassis, bevel=0.004
            )
            for sl in range(6):
                sy = 2.24 + sl * 0.112
                add_box(f'slat_{s:+.0f}_{bay_idx}_{sl}', (0.045, 0.025, 1.40), (s * 1.525, sy, lz), rot=(0, 0, s * 0.35), material=steel, parent=chassis, bevel=0.003)

        # Recessed engineer cab side door (z = 4.25) with curved glass porthole & twin vertical brass handrails
        door_z = 4.35
        add_rounded_frame(
            f'cab_door_frame_{s:+.0f}', inner_w=0.68, inner_h=1.74, frame_w=0.05, depth=0.06,
            corner_r=0.08, corner_seg=3, pos=(s * 1.51, 2.02, door_z), rot=(0, math.pi * 0.5, 0),
            material=slate_dk, parent=chassis, bevel=0.005
        )
        add_rounded_frame(
            f'cab_door_port_{s:+.0f}', inner_w=0.38, inner_h=0.50, frame_w=0.035, depth=0.06,
            corner_r=0.10, corner_seg=4, pos=(s * 1.525, 2.54, door_z), rot=(0, math.pi * 0.5, 0),
            material=brass, parent=chassis, bevel=0.004
        )
        add_rounded_pane(
            f'pane_cab_door_{s:+.0f}', 0.38, 0.50, corner_r=0.10, corner_seg=4,
            pos=(s * 1.52, 2.54, door_z), rot=(0, math.pi * 0.5 if s > 0 else -math.pi * 0.5, 0),
            material=glass, parent=chassis
        )
        # Vertical brass grab handrails flanking the cab door
        for hz in (door_z - 0.44, door_z + 0.44):
            pts = [
                (s * 1.52, 1.38, hz), (s * 1.59, 1.42, hz),
                (s * 1.59, 2.48, hz), (s * 1.52, 2.52, hz),
            ]
            add_tube(f'cab_handrail_{s:+.0f}_{hz:+.2f}', pts, radius=0.014, radial_segments=7, material=brass, parent=chassis)
        # Boarding stirrup ladder below cab door
        add_tube(
            f'cab_step_{s:+.0f}',
            [(s * 1.48, 0.96, door_z - 0.24), (s * 1.48, 0.62, door_z - 0.24), (s * 1.48, 0.62, door_z + 0.24), (s * 1.48, 0.96, door_z + 0.24)],
            radius=0.018, radial_segments=6, material=steel, parent=chassis
        )

        # Cab side observation window (z = 5.65)
        add_rounded_frame(
            f'cab_side_win_f_{s:+.0f}', inner_w=1.24, inner_h=0.66, frame_w=0.048, depth=0.08,
            corner_r=0.11, corner_seg=4, pos=(s * 1.495, 2.66, 5.65), rot=(0, math.pi * 0.5, 0),
            material=brass, parent=chassis, bevel=0.005
        )
        add_rounded_pane(
            f'pane_cab_side_{s:+.0f}', 1.24, 0.66, corner_r=0.11, corner_seg=4,
            pos=(s * 1.48, 2.66, 5.65), rot=(0, math.pi * 0.5 if s > 0 else -math.pi * 0.5, 0),
            material=glass, parent=chassis
        )

    # 4. Recessed Angled Cab Windshield + Detailed Illuminated Engineer Console Inside!
    # Recessed cab interior bay (tucked cleanly inside outer slate hull shoulders with zero poke-through)
    add_box('cab_int_floor', (2.36, 0.08, 1.44), (0, 2.18, 6.45), material=walnut, parent=chassis, bevel=0.0)
    add_box('cab_int_backwall', (2.32, 0.96, 0.12), (0, 2.66, 5.76), material=walnut, parent=chassis, bevel=0.0)
    # Sculpted sloped engineer control console with glowing instrument cluster & brass levers!
    add_box('cab_console_base', (2.12, 0.34, 0.48), (0, 2.38, 6.84), rot=(-0.18, 0, 0), material=slate_dk, parent=chassis, bevel=0.02)
    add_box('cab_console_gauges', (1.88, 0.16, 0.24), (0, 2.55, 6.88), rot=(-0.55, 0, 0), material=console_glow, parent=chassis, bevel=0.008)
    for lx in (-0.52, -0.34, 0.34, 0.52):
        add_cylinder(f'cab_lever_{lx:+.2f}', 0.012, 0.18, (lx, 2.66, 6.82), rot=(0.25, 0, 0), segments=8, material=brass, parent=chassis)
        add_sphere(f'cab_knob_{lx:+.2f}', 0.024, (lx, 2.75, 6.86), segments=8, rings=6, material=brass, parent=chassis)
    # Twin contoured engineer seats visible behind console
    for sx in (-0.64, 0.64):
        add_box(f'cab_seat_b_{sx:+.2f}', (0.44, 0.12, 0.42), (sx, 2.40, 6.26), material=mats['theme_upholstery_primary'], parent=chassis, bevel=0.03)
        add_box(f'cab_seat_back_{sx:+.2f}', (0.42, 0.52, 0.11), (sx, 2.68, 6.08), rot=(-0.12, 0, 0), material=mats['theme_upholstery_primary'], parent=chassis, bevel=0.03)

    # Outer raked windshield surround, mullions & sculpted roof brow visor
    ws_angle = -0.58  # raked smoothly backward
    add_rounded_frame(
        'windshield_outer_frame', inner_w=2.42, inner_h=0.92, frame_w=0.10, depth=0.16,
        corner_r=0.14, corner_seg=4, pos=(0, 2.76, 6.86), rot=(ws_angle, 0, 0),
        material=slate_dk, parent=chassis, bevel=0.012
    )
    add_rounded_frame(
        'windshield_brass_trim', inner_w=2.42, inner_h=0.92, frame_w=0.036, depth=0.18,
        corner_r=0.14, corner_seg=4, pos=(0, 2.76, 6.88), rot=(ws_angle, 0, 0),
        material=brass, parent=chassis, bevel=0.005
    )
    # Central structural mullion & twin wipers
    add_box('windshield_center_mullion', (0.09, 0.98, 0.14), (0, 2.76, 6.89), rot=(ws_angle, 0, 0), material=steel, parent=chassis, bevel=0.01)
    for wx in (-0.65, 0.65):
        add_box(f'wiper_{wx:+.2f}', (0.02, 0.44, 0.02), (wx, 2.58, 7.05), rot=(ws_angle, 0, 0.35), material=steel, parent=chassis, bevel=0.003)

    # Twin recessed angled glass windshield panes (tagged glass_window for TSL Fresnel + frost!)
    for wx in (-0.62, 0.62):
        add_rounded_pane(
            f'pane_windshield_{wx:+.2f}', 1.12, 0.86, corner_r=0.10, corner_seg=4,
            pos=(wx, 2.76, 6.87), rot=(ws_angle, 0, 0), material=glass, parent=chassis
        )

    # Sculpted curved sun-visor brow above windshield
    add_box('cab_visor_brow', (2.68, 0.08, 0.34), (0, 3.23, 6.46), rot=(0.18, 0, 0), material=slate, parent=chassis, bevel=0.018)

    # 5. Recessed Flanged Twin Headlamps + Upper Marker Light Housing + Prow Nose Emblem
    for hx in (-0.74, 0.74):
        # Sculpted streamlined headlamp nacelle pod sitting cleanly proud of the swept prow cheeks
        add_cylinder(
            f'headlamp_pod_{hx:+.2f}', 0.23, 0.48,
            (hx, 1.46, 8.94), rot=(math.pi * 0.5, 0, hx * 0.18),
            segments=20, material=slate_dk, parent=chassis, bevel=0.02
        )
        # Flanged chrome bezel ring & glowing glass headlamp lens!
        bezel_prof = [
            (0.24, -0.06), (0.24, 0.04), (0.22, 0.085), (0.185, 0.09),
            (0.175, 0.02), (0.16, 0.02), (0.16, -0.04)
        ]
        add_lathe(
            f'headlamp_bezel_{hx:+.2f}', bezel_prof, segments=22,
            pos=(hx, 1.46, 9.14), rot=(math.pi * 0.5, 0, hx * 0.18),
            material=chrome, parent=chassis, smooth=True, smooth_angle_deg=45.0
        )
        add_sphere(
            f'headlamp_lens_{hx:+.2f}', 0.178, (hx, 1.46, 9.20),
            rot=(0, hx * 0.18, 0), scale=(1.0, 1.0, 0.42), segments=18, rings=10,
            material=headlamp, parent=chassis
        )

    # Upper central marker lamp pod on roof brow
    add_cylinder('top_lamp_pod', 0.17, 0.24, (0, 3.30, 6.38), rot=(math.pi * 0.5, 0, 0), segments=18, material=chrome, parent=chassis, bevel=0.015)
    add_sphere('top_lamp_lens', 0.135, (0, 3.30, 6.50), scale=(1.0, 1.0, 0.38), segments=14, rings=8, material=headlamp, parent=chassis)

    # Brushed brass front nose medallion & ribbed nose grille standing cleanly proud of prow!
    add_box('prow_grille_plate', (0.86, 0.28, 0.16), (0, 1.44, 9.32), rot=(-0.20, 0, 0), material=slate_dk, parent=chassis, bevel=0.016)
    for gi in range(4):
        add_box(f'prow_grille_bar_{gi}', (0.78 - gi * 0.05, 0.024, 0.05), (0, 1.35 + gi * 0.062, 9.40 - gi * 0.014), material=brass, parent=chassis, bevel=0.004)
    # Full brushed-brass Nordlys Express nose medallion emblem + winged bars
    add_cylinder('prow_crest_disc', 0.145, 0.036, (0, 1.84, 9.20), rot=(math.pi * 0.5 - 0.36, 0, 0), segments=20, material=slate_dk, parent=chassis)
    add_torus('prow_crest_ring', 0.15, 0.024, (0, 1.84, 9.22), rot=(math.pi * 0.5 - 0.36, 0, 0), major_seg=22, minor_seg=8, material=brass, parent=chassis)
    add_box('prow_crest_wing', (0.58, 0.036, 0.045), (0, 1.84, 9.21), rot=(-0.36, 0, 0), material=brass, parent=chassis, bevel=0.006)

    # 6. Heavy Integrated Ribbed V-Snowplow, Buffer Beam, Coupling Hook & Air-Brake Hoses
    # Sculpted swept V-blade snowplow lofted cleanly down to y=0.14 (above rail head with zero clip)
    plow_s0 = [
        (0.0, 0.15, 9.58), (0.68, 0.15, 9.20), (1.36, 0.18, 8.48), (1.42, 0.18, 8.05),
        (-1.42, 0.18, 8.05), (-1.36, 0.18, 8.48), (-0.68, 0.15, 9.20),
    ]
    plow_s1 = [
        (0.0, 0.58, 9.40), (0.72, 0.58, 9.04), (1.40, 0.60, 8.38), (1.44, 0.60, 7.98),
        (-1.44, 0.60, 7.98), (-1.40, 0.60, 8.38), (-0.72, 0.58, 9.04),
    ]
    plow_s2 = [
        (0.0, 1.06, 9.24), (0.74, 1.06, 8.96), (1.42, 1.06, 8.34), (1.44, 1.06, 7.95),
        (-1.44, 1.06, 7.95), (-1.42, 1.06, 8.34), (-0.74, 1.06, 8.96),
    ]
    add_loft('snowplow_blade', [plow_s0, plow_s1, plow_s2], closed_ring=True, cap_start=True, cap_end=True, material=steel, parent=chassis, smooth=True, smooth_angle_deg=35.0)

    # Heavy vertical steel reinforcement ribs along V-plow face + brushed brass edge trim
    for s in (-1, 1):
        for ri, frac in enumerate((0.25, 0.55, 0.82)):
            rx = s * (1.34 * frac)
            rz_bot = 9.56 - 1.12 * frac
            rz_top = 9.24 - 0.92 * frac
            add_tube(f'plow_rib_{s:+.0f}_{ri}', [(rx, 0.18, rz_bot + 0.02), (rx, 1.04, rz_top + 0.02)], radius=0.026, radial_segments=6, material=slate_dk, parent=chassis)
    # Front central coupling hook & twin curved air-brake hoses
    add_box('coupler_shank', (0.16, 0.14, 0.42), (0, 1.02, 9.36), material=steel, parent=chassis, bevel=0.015)
    add_torus('coupler_hook', 0.10, 0.032, (0, 0.98, 9.58), rot=(0, math.pi * 0.5, 0), major_seg=14, minor_seg=7, arc_start=-0.4, arc_span=math.pi * 1.45, material=steel, parent=chassis)
    for s in (-1, 1):
        # Twin spring buffers flanking coupler
        add_cylinder(f'buffer_body_{s:+.0f}', 0.085, 0.28, (s * 0.86, 1.04, 8.96), rot=(math.pi * 0.5, 0, 0), segments=14, material=steel, parent=chassis)
        add_cylinder(f'buffer_head_{s:+.0f}', 0.14, 0.04, (s * 0.86, 1.04, 9.12), rot=(math.pi * 0.5, 0, 0), segments=16, material=chrome, parent=chassis, bevel=0.008)
        # Drooping curved rubber air-brake hose
        hose_pts = [
            (s * 0.36, 1.00, 9.24),
            (s * 0.42, 0.78, 9.38),
            (s * 0.34, 0.58, 9.36),
            (s * 0.22, 0.64, 9.28),
        ]
        add_tube(f'air_hose_{s:+.0f}', hose_pts, radius=0.022, radial_segments=8, material=rubber, parent=chassis)

    # 7. Roof Cooling Fans, Shroud, High-Voltage Busbar & Articulated Scissor Pantograph
    add_box('roof_shroud', (2.06, 0.26, 10.6), (0, 3.55, -1.75), material=slate_dk, parent=chassis, bevel=0.055, bevel_segments=2)
    # 3 recessed circular roof cooling fan housings with visible fan blades!
    for fz in (-0.8, 1.2, 3.0):
        add_torus(f'fan_ring_{fz:+.1f}', 0.52, 0.055, (0, 3.69, fz), major_seg=22, minor_seg=8, material=steel, parent=chassis)
        add_cylinder(f'fan_well_{fz:+.1f}', 0.50, 0.08, (0, 3.65, fz), segments=20, material=slate_dk, parent=chassis)
        add_cylinder(f'fan_hub_{fz:+.1f}', 0.11, 0.09, (0, 3.69, fz), segments=12, material=brass, parent=chassis)
        for bi in range(6):
            ang = (bi / 6.0) * math.tau
            add_box(
                f'fan_blade_{fz:+.1f}_{bi}', (0.36, 0.018, 0.09),
                (math.cos(ang) * 0.26, 3.69, fz + math.sin(ang) * 0.26),
                rot=(0.30, -ang, 0), material=steel, parent=chassis, bevel=0.003
            )

    # High-voltage roof busbar wire on ceramic standoffs
    bus_pts = [(0.58, 3.84, -7.2), (0.58, 3.84, -4.6), (0.48, 3.92, -3.5)]
    add_tube('hv_busbar', bus_pts, radius=0.018, radial_segments=7, material=mats['ext_copper'], parent=chassis)
    for bz in (-7.0, -5.6, -4.6):
        add_lathe(
            f'bus_ins_{bz:+.1f}',
            [(0.05, 0.0), (0.075, 0.04), (0.04, 0.08), (0.075, 0.12), (0.04, 0.16), (0.06, 0.20)],
            segments=12, pos=(0.58, 3.64, bz), material=ceramic, parent=chassis
        )

    # Articulated Scissor Pantograph Assembly (`pantograph` node)
    pz = -4.25
    add_box('panto_subframe', (1.28, 0.09, 1.85), (0, 3.96, pz), material=steel, parent=pantograph, bevel=0.012)
    # 4 ribbed ceramic roof insulators
    ins_prof = [
        (0.08, 0.0), (0.11, 0.03), (0.06, 0.07), (0.105, 0.11),
        (0.055, 0.15), (0.10, 0.19), (0.055, 0.23), (0.085, 0.27)
    ]
    for ix in (-0.54, 0.54):
        for iz in (pz - 0.78, pz + 0.78):
            add_lathe(f'panto_ins_{ix:+.2f}_{iz:+.2f}', ins_prof, segments=14, pos=(ix, 3.67, iz), material=ceramic, parent=pantograph)

    # Twin lower arms rising backward to elbow + upper arms returning forward to collector head
    elbow_y, elbow_z = 4.82, pz - 1.05
    head_y, head_z = 5.58, pz + 0.05
    for sx in (-0.36, 0.36):
        add_tube(f'panto_lo_arm_{sx:+.2f}', [(sx, 4.02, pz + 0.42), (sx * 0.72, elbow_y, elbow_z)], radius=0.028, radial_segments=8, material=brass, parent=pantograph)
        add_tube(f'panto_hi_arm_{sx:+.2f}', [(sx * 0.72, elbow_y, elbow_z), (sx * 0.45, head_y - 0.06, head_z)], radius=0.022, radial_segments=8, material=brass, parent=pantograph)
    # Stabilizer balance link & elbow crossbar
    add_tube('panto_elbow_bar', [(-0.30, elbow_y, elbow_z), (0.30, elbow_y, elbow_z)], radius=0.026, radial_segments=8, material=steel, parent=pantograph)
    add_tube('panto_balance_rod', [(0.0, 4.02, pz - 0.36), (0.0, elbow_y + 0.08, elbow_z + 0.08)], radius=0.015, radial_segments=6, material=steel, parent=pantograph)
    # Dual carbon-strip collector pan with curved wingtip horns
    for dz in (-0.11, 0.11):
        horn_pts = [
            (-0.88, head_y - 0.14, head_z + dz),
            (-0.70, head_y - 0.02, head_z + dz),
            (-0.52, head_y, head_z + dz),
            (0.52, head_y, head_z + dz),
            (0.70, head_y - 0.02, head_z + dz),
            (0.88, head_y - 0.14, head_z + dz),
        ]
        add_tube(f'panto_collector_{dz:+.2f}', horn_pts, radius=0.020, radial_segments=8, material=steel, parent=pantograph)

    export_glb(os.path.join(out_dir, 'train', 'locomotive.glb'))


def build_coach_shell(out_dir, filename, has_skylight=True, is_tail=False):
    """
    Build a sculpted 18.0m passenger coach GLB preserving EXACT split cutaway structural nodes:
      - `roof` (curved vaulted roof / arched panoramic skylight ribs + glass)
      - `wall_left` (+X exterior slate, ivory pinstripe, recessed rounded windows, interior walnut wainscoting, baseboards, vestibule doors & brass grab rails)
      - `wall_right` (-X mirror)
      - `window_left` (5 rounded-corner TSL glass panes with 0..1 planar UVs)
      - `window_right` (5 rounded-corner TSL glass panes)
      - `floor_chassis` (underframe, equipment pods, interior oak floor, lower livery skirts)
      - `bogies` (twin detailed bogies with spinning `wheel_axle_0..3`)
      - `end_bulkheads` (interior walnut bulkheads & brass-framed gangway doors; open panoramic stern for tail car!)
      - `gangway_bellows` (ribbed accordion bellows at connected ends)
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

    slate = mats['ext_slate']
    slate_dk = mats['ext_slate_dark']
    ivory = mats['ext_ivory']
    brass = mats['theme_brass']
    steel = mats['ext_dark_steel']
    wainscot = mats['theme_wainscot']
    wood = mats['theme_wood']
    oak_floor = mats['theme_floor']
    ceiling = mats['theme_ceiling']
    glass = mats['glass_window']
    sky_glass = mats['glass_skylight']
    taillamp = mats['taillamp_lens']
    chrome = mats['espresso_chrome']

    # 1. Detailed Bogies & Underframe Chassis
    build_detailed_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))
    build_underframe_equipment(mats, floor_chassis, CAR_LENGTH)

    # Interior oak floor slab (strictly solid opaque to block downward light leak)
    add_box('interior_oak_floor', (CAR_WIDTH - 0.16, 0.08, CAR_LENGTH - 0.24), (0, FLOOR_Y - 0.04, 0), material=oak_floor, parent=floor_chassis, bevel=0.0)

    # Ribbed inter-car gangway bellows
    build_gangway_bellows(mats, gangway_bellows, CAR_HALF_L - 0.02, 'front')
    if not is_tail:
        build_gangway_bellows(mats, gangway_bellows, -(CAR_HALF_L - 0.02), 'rear')

    # 2. Split Cutaway Side Walls (`wall_left`, `wall_right`) & Windows (`window_left`, `window_right`)
    # 5 generous panoramic bays at z = [-6.4, -3.2, 0.0, 3.2, 6.4], plus vestibule doors at +/-8.35!
    bay_centers = [-6.4, -3.2, 0.0, 3.2, 6.4]
    win_w, win_h = 2.62, 1.12
    win_cy = 2.44
    wall_h = 2.14  # spans y = 1.12 .. 3.26
    wall_cy = 2.19
    door_zs = [8.34] if is_tail else [-8.34, 8.34]

    for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
        outer_x = side_s * (CAR_HALF_W - 0.042)
        inner_x = side_s * (CAR_HALF_W - 0.115)

        # Build true pierced exterior wall panel with crisp rectangular openings for the 5 windows & doors
        # Local wall coords: X = longitudinal Z (after rot_y = +/-pi/2), Y = y - wall_cy
        holes = [(cz, win_cy - wall_cy, win_w + 0.04, win_h + 0.04) for cz in bay_centers]
        for dz in door_zs:
            holes.append((dz, 2.04 - wall_cy, 0.72, 1.80))

        # Exterior main slate shell (pierced cleanly, no overlapping z-fighting!)
        rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5
        # With rot_y = -pi/2, local +X maps to +Z; with rot_y = +pi/2, local +X maps to -Z (symmetric bays/doors match!)
        add_wall_with_openings(
            f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
            pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
            material=slate, parent=w_node, uv_scale=0.5, bevel=0.008
        )

        # Interior walnut wainscoting panel below windows (y = 1.08 .. 1.86) + baseboard + dado chair rail + deep window sill!
        add_box(f'int_wainscot_{side_s:+.0f}', (0.048, 0.78, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=wainscot, parent=w_node, bevel=0.006)
        add_box(f'int_baseboard_{side_s:+.0f}', (0.065, 0.11, CAR_LENGTH - 0.34), (inner_x - side_s * 0.015, 1.135, 0), material=wood, parent=w_node, bevel=0.008)
        add_box(f'int_dado_rail_{side_s:+.0f}', (0.068, 0.055, CAR_LENGTH - 0.34), (inner_x - side_s * 0.016, 1.56, 0), material=wood, parent=w_node, bevel=0.008)
        # Generous beveled walnut window sill shelf (where storm lantern & spyglass rest cleanly at y = 1.86!)
        add_box(f'int_window_sill_{side_s:+.0f}', (0.165, 0.052, CAR_LENGTH - 0.42), (inner_x - side_s * 0.045, 1.854, 0), material=wood, parent=w_node, bevel=0.012)

        # Interior raised wainscoting panel moldings under each window bay
        for b_i, cz in enumerate(bay_centers):
            add_rounded_frame(
                f'wainscot_panel_{side_s:+.0f}_{b_i}', inner_w=2.18, inner_h=0.38, frame_w=0.042, depth=0.025,
                corner_r=0.04, corner_seg=2, pos=(inner_x - side_s * 0.026, 1.38, cz), rot=(0, math.pi * 0.5, 0),
                material=wood, parent=w_node, bevel=0.004
            )

        # Exterior warm ivory livery band below windows + continuous brass trim moldings
        add_box(f'ext_ivory_band_{side_s:+.0f}', (0.026, 0.18, CAR_LENGTH - 0.08), (outer_x + side_s * 0.036, 1.72, 0), material=ivory, parent=w_node, bevel=0.005)
        add_box(f'ext_brass_sill_{side_s:+.0f}', (0.032, 0.042, CAR_LENGTH - 0.06), (outer_x + side_s * 0.038, 1.84, 0), material=brass, parent=w_node, bevel=0.005)
        add_box(f'ext_brass_cant_{side_s:+.0f}', (0.034, 0.046, CAR_LENGTH - 0.06), (outer_x + side_s * 0.036, 3.04, 0), material=brass, parent=w_node, bevel=0.005)

        # Interior upper frieze header, cornice molding & brass luggage rack rail + brackets
        add_box(f'int_header_frieze_{side_s:+.0f}', (0.06, 0.24, CAR_LENGTH - 0.36), (inner_x, 3.13, 0), material=wainscot, parent=w_node, bevel=0.006)
        add_box(f'int_cornice_brass_{side_s:+.0f}', (0.075, 0.038, CAR_LENGTH - 0.36), (inner_x - side_s * 0.015, 3.01, 0), material=brass, parent=w_node, bevel=0.006)
        # Overhead brass luggage rack bars + sculpted curved brackets
        for rx_off in (0.16, 0.28):
            add_cylinder(
                f'luggage_rail_{side_s:+.0f}_{rx_off:.2f}', 0.012, CAR_LENGTH - 2.4,
                (inner_x - side_s * rx_off, 2.98, 0), rot=(math.pi * 0.5, 0, 0),
                segments=8, material=brass, parent=w_node
            )
        for p_z in (-7.75, -4.8, -1.6, 1.6, 4.8, 7.75):
            # Interior fluted walnut pilaster between windows + brass accent strip + luggage bracket
            add_box(f'int_pilaster_{side_s:+.0f}_{p_z:+.2f}', (0.075, 1.14, 0.24), (inner_x - side_s * 0.015, win_cy, p_z), material=wainscot, parent=w_node, bevel=0.012)
            add_box(f'int_pilaster_brass_{side_s:+.0f}_{p_z:+.2f}', (0.082, 1.08, 0.032), (inner_x - side_s * 0.018, win_cy, p_z), material=brass, parent=w_node, bevel=0.004)
            # Curved brass luggage rack support bracket
            b_pts = [
                (inner_x - side_s * 0.03, 2.86, p_z),
                (inner_x - side_s * 0.14, 2.94, p_z),
                (inner_x - side_s * 0.30, 2.98, p_z),
            ]
            add_tube(f'rack_bracket_{side_s:+.0f}_{p_z:+.2f}', b_pts, radius=0.012, radial_segments=6, material=brass, parent=w_node)

        # Recessed rounded-corner brass-trimmed panoramic windows (exterior & interior frames + glass pane)
        for b_i, cz in enumerate(bay_centers):
            # Deep dark metal reveal casing + exterior brushed brass rounded bezel
            add_rounded_frame(
                f'win_ext_brass_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.04, inner_h=win_h - 0.04,
                frame_w=0.055, depth=0.145, corner_r=0.15, corner_seg=5,
                pos=(outer_x - side_s * 0.025, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=brass, parent=w_node, bevel=0.007
            )
            # Interior carved walnut rounded window surround framing the passenger view!
            add_rounded_frame(
                f'win_int_wood_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                frame_w=0.075, depth=0.055, corner_r=0.15, corner_seg=5,
                pos=(inner_x - side_s * 0.015, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=wood, parent=w_node, bevel=0.009
            )
            # Top curtain valance rod above each window bay
            add_cylinder(
                f'curtain_rod_{side_s:+.0f}_{b_i}', 0.013, win_w + 0.18,
                (inner_x - side_s * 0.08, 2.985, cz), rot=(math.pi * 0.5, 0, 0),
                segments=8, material=brass, parent=w_node
            )
            # Rounded-corner panoramic window glass pane in `window_left` / `window_right` (0..1 planar UVs!)
            add_rounded_pane(
                f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.14, corner_seg=5,
                pos=(outer_x - side_s * 0.025, win_cy, cz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )

        # Recessed Exterior Vestibule Doors with curved glass portholes & brass grab handrails!
        for d_i, dz in enumerate(door_zs):
            add_box(f'vest_door_leaf_{side_s:+.0f}_{d_i}', (0.055, 1.78, 0.70), (outer_x - side_s * 0.025, 2.04, dz), material=slate_dk, parent=w_node, bevel=0.008)
            add_rounded_frame(
                f'vest_door_porthole_{side_s:+.0f}_{d_i}', inner_w=0.34, inner_h=0.56, frame_w=0.036, depth=0.075,
                corner_r=0.14, corner_seg=4, pos=(outer_x - side_s * 0.018, 2.48, dz), rot=(0, math.pi * 0.5, 0),
                material=brass, parent=w_node, bevel=0.005
            )
            add_rounded_pane(
                f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.34, 0.56, corner_r=0.14, corner_seg=4,
                pos=(outer_x - side_s * 0.02, 2.48, dz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )
            for h_off in (-0.42, 0.42):
                h_pts = [
                    (outer_x + side_s * 0.02, 1.38, dz + h_off),
                    (outer_x + side_s * 0.09, 1.42, dz + h_off),
                    (outer_x + side_s * 0.09, 2.42, dz + h_off),
                    (outer_x + side_s * 0.02, 2.46, dz + h_off),
                ]
                add_tube(f'vest_handrail_{side_s:+.0f}_{d_i}_{h_off:+.2f}', h_pts, radius=0.014, radial_segments=7, material=brass, parent=w_node)

    # 3. Sculpted Curved Roof Crown (`roof` node — Panorama Arched Skylight vs Vaulted Clerestory)
    def roof_arch_ring(z, rx, ry, y_base, n=16):
        ring = []
        # Outer vaulted crown arc (+X to -X) + inner ceiling soffit return
        for i in range(n + 1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * rx, y_base + math.sin(a) * ry, z))
        for i in range(n, -1, -1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * (rx - 0.10), y_base + math.sin(a) * (ry - 0.10), z))
        return ring

    if has_skylight:
        # Solid sculpted curved vestibule roof caps at ends
        cap_f = [roof_arch_ring(7.1, CAR_HALF_W, 0.50, 3.20, 14), roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.04, 0.46, 3.20, 14)]
        add_loft('roof_cap_front', cap_f, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        if not is_tail:
            cap_r = [roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.04, 0.46, 3.20, 14), roof_arch_ring(-7.1, CAR_HALF_W, 0.50, 3.20, 14)]
            add_loft('roof_cap_rear', cap_r, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        else:
            # Tail car rear curved observation crown cap seamlessly framing the panoramic stern!
            cap_t = [roof_arch_ring(-CAR_HALF_L + 0.04, CAR_HALF_W - 0.04, 0.46, 3.20, 14), roof_arch_ring(-8.35, CAR_HALF_W, 0.50, 3.20, 14)]
            add_loft('roof_cap_stern', cap_t, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)

        dome_z0 = -8.35 if is_tail else -7.1
        dome_z1 = 7.1

        # Curved panorama skylight glass shell (lofted smooth elliptical arch, tagged glass_skylight!)
        n_arc = 18
        arc_s0 = []
        arc_s1 = []
        for i in range(n_arc + 1):
            a = 0.09 * math.pi + (i / n_arc) * (0.82 * math.pi)
            x = math.cos(a) * (CAR_HALF_W - 0.06)
            y = 3.20 + math.sin(a) * 0.47
            arc_s0.append((x, y, dome_z0))
            arc_s1.append((x, y, dome_z1))
        add_loft('pane_skylight_dome', [arc_s0, arc_s1], closed_ring=False, cap_start=False, cap_end=False, material=sky_glass, parent=roof, smooth=True, smooth_angle_deg=180.0)

        # Sculpted arched brass & slate structural skylight ribs aligned cleanly with window piers!
        rib_zs = [-7.75, -4.8, -1.6, 1.6, 4.8, 7.1] if is_tail else [-7.1, -4.8, -1.6, 1.6, 4.8, 7.1]
        for rz in rib_zs:
            rib_pts = []
            for i in range(17):
                a = 0.04 * math.pi + (i / 16.0) * (0.92 * math.pi)
                rib_pts.append((math.cos(a) * (CAR_HALF_W - 0.05), 3.20 + math.sin(a) * 0.48, rz))
            add_tube(f'skylight_rib_brass_{rz:+.2f}', rib_pts, radius=0.038, radial_segments=8, material=brass, parent=roof)
            outer_pts = [(p[0] * 1.02, p[1] + 0.025, rz) for p in rib_pts]
            add_tube(f'skylight_rib_slate_{rz:+.2f}', outer_pts, radius=0.032, radial_segments=8, material=slate, parent=roof)

        # Cantrail longitudinal skylight gutter rails + central ceiling ivory spine beam
        for s in (-1, 1):
            add_box(f'roof_cantrail_{s:+.0f}', (0.14, 0.14, dome_z1 - dome_z0 + 0.1), (s * (CAR_HALF_W - 0.08), 3.25, (dome_z0 + dome_z1) * 0.5), material=slate, parent=roof, bevel=0.015)
        add_box('roof_center_spine', (0.28, 0.11, dome_z1 - dome_z0 + 0.2), (0, 3.66, (dome_z0 + dome_z1) * 0.5), material=ceiling, parent=roof, bevel=0.02)
        add_box('roof_spine_brass', (0.31, 0.035, dome_z1 - dome_z0 + 0.2), (0, 3.60, (dome_z0 + dome_z1) * 0.5), material=brass, parent=roof, bevel=0.006)
    else:
        # Dining/Cafe Car: Sculpted curved vaulted roof with raised brass-trimmed clerestory monitor!
        main_roof_secs = [
            roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.03, 0.34, 3.20, 16),
            roof_arch_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.03, 0.34, 3.20, 16),
        ]
        add_loft('cafe_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        # Raised curved clerestory crown + brass frieze & ceiling vault liner
        clere_secs = [
            roof_arch_ring(-7.4, 0.96, 0.22, 3.46, 12),
            roof_arch_ring(-7.0, 1.00, 0.24, 3.46, 12),
            roof_arch_ring(7.0, 1.00, 0.24, 3.46, 12),
            roof_arch_ring(7.4, 0.96, 0.22, 3.46, 12),
        ]
        add_loft('cafe_clerestory', clere_secs, closed_ring=True, cap_start=True, cap_end=True, material=slate_dk, parent=roof, smooth=True, smooth_angle_deg=44.0)
        for s in (-1, 1):
            add_box(f'clere_brass_{s:+.0f}', (0.04, 0.045, 14.5), (s * 0.99, 3.49, 0), material=brass, parent=roof, bevel=0.006)
        add_box('cafe_ceiling_vault', (2.68, 0.06, CAR_LENGTH - 0.5), (0, 3.22, 0), material=ceiling, parent=roof, bevel=0.015)

    # 4. End Bulkheads (Exterior Slate Steel Outer Skin + Interior Walnut Bulkheads + Brass Gangway Doors)
    def add_bulkhead_at(z_pos, tag):
        z_dir = 1.0 if z_pos > 0 else -1.0
        ext_z = z_pos + z_dir * 0.07
        int_z = z_pos - z_dir * 0.03
        # Exterior slate-blue steel end walls (zero interior wood showing on outside!)
        add_box(f'bh_ext_l_{tag}', (1.02, 2.22, 0.08), (0.99, 2.18, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_r_{tag}', (1.02, 2.22, 0.08), (-0.99, 2.18, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_hdr_{tag}', (1.20, 0.38, 0.08), (0, 3.09, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        # Interior themeable walnut bulkhead panels
        add_box(f'bh_panel_l_{tag}', (0.94, 2.16, 0.07), (0.95, 2.17, int_z), material=wainscot, parent=end_bulkheads, bevel=0.010)
        add_box(f'bh_panel_r_{tag}', (0.94, 2.16, 0.07), (-0.95, 2.17, int_z), material=wainscot, parent=end_bulkheads, bevel=0.010)
        add_box(f'bh_header_{tag}', (1.12, 0.34, 0.07), (0, 3.08, int_z), material=wainscot, parent=end_bulkheads, bevel=0.010)
        add_rounded_frame(
            f'bh_door_brass_{tag}', inner_w=0.92, inner_h=1.96, frame_w=0.05, depth=0.18,
            corner_r=0.08, corner_seg=3, pos=(0, 2.06, z_pos), material=brass, parent=end_bulkheads, bevel=0.006
        )

    add_bulkhead_at(CAR_HALF_L - 0.12, 'front')
    if not is_tail:
        add_bulkhead_at(-(CAR_HALF_L - 0.12), 'rear')
    else:
        # Sweeping sculpted panoramic stern observation end (-Z) with curved wrap-around frame & twin ruby tail lanterns!
        sz = -CAR_HALF_L + 0.08
        add_box('stern_apron_ext', (CAR_WIDTH - 0.08, 0.80, 0.18), (0, 1.48, sz), material=slate, parent=end_bulkheads, bevel=0.03)
        add_box('stern_ivory_band', (CAR_WIDTH - 0.04, 0.18, 0.20), (0, 1.72, sz - 0.01), material=ivory, parent=end_bulkheads, bevel=0.015)
        add_box('stern_brass_sill', (CAR_WIDTH - 0.02, 0.05, 0.22), (0, 1.85, sz - 0.01), material=brass, parent=end_bulkheads, bevel=0.008)
        add_box('stern_int_wainscot', (CAR_WIDTH - 0.24, 0.78, 0.08), (0, 1.47, sz + 0.10), material=wainscot, parent=end_bulkheads, bevel=0.01)
        add_box('stern_header', (CAR_WIDTH - 0.12, 0.26, 0.18), (0, 3.13, sz), material=slate, parent=end_bulkheads, bevel=0.025)
        # Grand rounded panoramic stern window frame + glass pane
        add_rounded_frame(
            'stern_win_brass', inner_w=2.48, inner_h=1.14, frame_w=0.075, depth=0.18,
            corner_r=0.22, corner_seg=6, pos=(0, 2.44, sz), material=brass, parent=end_bulkheads, bevel=0.008
        )
        add_rounded_pane(
            'pane_stern_glass', 2.48, 1.14, corner_r=0.22, corner_seg=6,
            pos=(0, 2.44, sz), rot=(0, math.pi, 0), material=glass, parent=end_bulkheads
        )
        # Flanged chrome/brass twin ruby tail lanterns + upper central ruby marker lamp
        for tx, ty in ((1.04, 1.48), (-1.04, 1.48), (0.0, 3.16)):
            add_cylinder(f'tail_bezel_{tx:+.2f}_{ty:.2f}', 0.16, 0.10, (tx, ty, sz - 0.10), rot=(math.pi * 0.5, 0, 0), segments=16, material=chrome, parent=end_bulkheads, bevel=0.01)
            add_sphere(f'tail_lens_{tx:+.2f}_{ty:.2f}', 0.125, (tx, ty, sz - 0.14), scale=(1, 1, 0.4), segments=14, rings=8, material=taillamp, parent=end_bulkheads)

    export_glb(os.path.join(out_dir, 'train', filename))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_locomotive(out_dir)
    build_coach_shell(out_dir, 'coach-lounge.glb', has_skylight=True, is_tail=False)
    build_coach_shell(out_dir, 'coach-cafe.glb', has_skylight=False, is_tail=False)
    build_coach_shell(out_dir, 'coach-tail.glb', has_skylight=True, is_tail=True)


if __name__ == '__main__':
    main()
