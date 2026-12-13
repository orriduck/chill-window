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
    titanium = mats['ext_ivory']
    champagne = mats['ext_champagne']
    steel = mats['ext_dark_steel']
    ceramic = mats['ext_ceramic']
    glass = mats['glass_window']
    headlamp = mats['headlamp_lens']
    walnut = mats['theme_wood']
    console_glow = mats['cab_console_glow']
    rubber = mats['ext_rubber']

    # 3. Sleek Flush-Curved Contemporary Modern Nordic Aerodynamic Fuselage (SJ / Vy / Stadler Giruno style)
    body_stations = [
        _loco_cross_section(-8.52, 1.50, 1.04, 1.78, 3.06, 3.46, 0.0),
        _loco_cross_section(-8.38, 1.52, 1.04, 1.78, 3.08, 3.48, 0.0),
        _loco_cross_section(4.80, 1.52, 1.04, 1.78, 3.08, 3.48, 0.0),
        _loco_cross_section(5.70, 1.50, 1.04, 1.78, 3.04, 3.42, 0.18),
        _loco_cross_section(6.50, 1.46, 1.04, 1.78, 2.94, 3.26, 0.36),
    ]
    add_loft('loco_main_hull', body_stations, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=chassis, smooth=True, smooth_angle_deg=44.0)

    # Swept seamless aerodynamic nose cone (z = 6.20 .. 9.52) with clean flush contours
    nose_stations = [
        _loco_cross_section(6.20, 1.47, 1.02, 1.74, 2.24, 2.38, 0.22),
        _loco_cross_section(7.00, 1.44, 1.00, 1.72, 2.20, 2.34, 0.40),
        _loco_cross_section(7.78, 1.38, 0.98, 1.66, 2.12, 2.24, 0.60),
        _loco_cross_section(8.42, 1.28, 0.98, 1.58, 1.98, 2.08, 0.78),
        _loco_cross_section(8.92, 1.10, 1.00, 1.48, 1.80, 1.88, 0.90),
        _loco_cross_section(9.26, 0.82, 1.04, 1.38, 1.62, 1.68, 0.96),
        _loco_cross_section(9.46, 0.42, 1.12, 1.32, 1.44, 1.48, 1.00),
    ]
    add_loft('loco_aero_prow', nose_stations, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=chassis, smooth=True, smooth_angle_deg=65.0)

    # Brushed titanium-silver lower aerodynamic skirt band & thin warm champagne Nordic accent line!
    for s in (-1, 1):
        add_box(f'livery_titanium_skirt_{s:+.0f}', (0.042, 0.44, 14.4), (s * 1.515, 1.32, -1.25), material=titanium, parent=chassis, bevel=0.010)
        add_box(f'livery_champagne_line_{s:+.0f}', (0.048, 0.042, 14.6), (s * 1.522, 1.58, -1.15), material=champagne, parent=chassis, bevel=0.006)
        add_box(f'livery_cant_dark_{s:+.0f}', (0.040, 0.14, 14.2), (s * 1.495, 3.02, -1.45), material=slate_dk, parent=chassis, bevel=0.006)

        # Sweeping flush side nose accent bar & brushed-titanium cheek fairing
        pts_champ = [
            (s * 1.515, 1.58, 5.2),
            (s * 1.47, 1.56, 6.8),
            (s * 1.38, 1.50, 7.95),
            (s * 1.20, 1.42, 8.85),
            (s * 0.92, 1.36, 9.26),
        ]
        add_tube(f'prow_champagne_line_{s:+.0f}', pts_champ, radius=0.020, radial_segments=8, material=champagne, parent=chassis)
        pts_ti = [
            (s * 1.505, 1.32, 5.2),
            (s * 1.46, 1.28, 6.9),
            (s * 1.36, 1.22, 8.1),
            (s * 1.15, 1.16, 8.95),
            (s * 0.78, 1.12, 9.34),
        ]
        add_tube(f'prow_titanium_trim_{s:+.0f}', pts_ti, radius=0.055, radial_segments=8, material=titanium, parent=chassis)

        # Sleek dark-anodized architectural side cooling louver band (clean flush horizontal slits)
        add_box(f'side_ribbon_dark_{s:+.0f}', (0.045, 0.64, 11.4), (s * 1.505, 2.52, -2.1), material=slate_dk, parent=chassis, bevel=0.008)
        for bay_idx, lz in enumerate((-6.0, -3.4, -0.8, 1.8)):
            for sl in range(4):
                sy = 2.30 + sl * 0.135
                add_box(f'slat_{s:+.0f}_{bay_idx}_{sl}', (0.042, 0.022, 2.15), (s * 1.522, sy, lz), rot=(0, 0, s * 0.22), material=steel, parent=chassis, bevel=0.003)

        # Clean flush contemporary cab door + recessed frameless tinted glass strip
        door_z = 4.35
        add_box(f'cab_door_seam_{s:+.0f}', (0.045, 1.80, 0.74), (s * 1.508, 2.02, door_z), material=slate_dk, parent=chassis, bevel=0.006)
        add_rounded_pane(
            f'pane_cab_door_{s:+.0f}', 0.42, 0.64, corner_r=0.05, corner_seg=3,
            pos=(s * 1.532, 2.58, door_z), rot=(0, math.pi * 0.5 if s > 0 else -math.pi * 0.5, 0),
            material=glass, parent=chassis
        )
        # Flush anodized recessed door pull
        add_box(f'cab_door_pull_{s:+.0f}', (0.026, 0.34, 0.042), (s * 1.526, 1.88, door_z - 0.28), material=titanium, parent=chassis, bevel=0.004)

        # Wrap-around flush dark-tinted cab side window seamlessly meeting the front windshield
        add_box(f'cab_side_mask_{s:+.0f}', (0.046, 0.86, 1.92), (s * 1.490, 2.66, 5.62), material=slate_dk, parent=chassis, bevel=0.008)
        add_rounded_pane(
            f'pane_cab_side_{s:+.0f}', 1.56, 0.70, corner_r=0.06, corner_seg=3,
            pos=(s * 1.516, 2.66, 5.62), rot=(0, math.pi * 0.5 if s > 0 else -math.pi * 0.5, 0),
            material=glass, parent=chassis
        )

    # 4. Wide Panoramic Flush Tinted Cab Windshield + Modern Glass-Cockpit Desk Inside!
    add_box('cab_int_floor', (2.36, 0.08, 1.48), (0, 2.18, 6.45), material=walnut, parent=chassis, bevel=0.0)
    add_box('cab_int_backwall', (2.32, 0.98, 0.10), (0, 2.66, 5.74), material=walnut, parent=chassis, bevel=0.0)
    # Contemporary sloped ergonomic glass-cockpit desk with dual modern digital displays
    add_box('cab_console_base', (2.18, 0.30, 0.52), (0, 2.38, 6.86), rot=(-0.16, 0, 0), material=slate_dk, parent=chassis, bevel=0.024)
    for dx in (-0.48, 0.48):
        add_box(f'cab_mfd_{dx:+.2f}', (0.64, 0.20, 0.04), (dx, 2.57, 6.92), rot=(-0.52, 0, 0), material=console_glow, parent=chassis, bevel=0.006)
    add_box('cab_center_display', (0.34, 0.16, 0.04), (0, 2.55, 6.94), rot=(-0.56, 0, 0), material=console_glow, parent=chassis, bevel=0.005)
    for sx in (-0.64, 0.64):
        add_box(f'cab_seat_b_{sx:+.2f}', (0.44, 0.10, 0.44), (sx, 2.40, 6.26), material=mats['theme_upholstery_primary'], parent=chassis, bevel=0.025)
        add_box(f'cab_seat_back_{sx:+.2f}', (0.42, 0.56, 0.09), (sx, 2.70, 6.08), rot=(-0.14, 0, 0), material=mats['theme_upholstery_primary'], parent=chassis, bevel=0.025)

    # Flush dark-anodized panoramic windshield mask + single seamless wide tinted glass pane
    ws_angle = -0.62
    add_rounded_frame(
        'windshield_outer_frame', inner_w=2.48, inner_h=0.98, frame_w=0.11, depth=0.14,
        corner_r=0.12, corner_seg=4, pos=(0, 2.74, 6.96), rot=(ws_angle, 0, 0),
        material=slate_dk, parent=chassis, bevel=0.012
    )
    add_rounded_pane(
        'pane_windshield_main', 2.46, 0.96, corner_r=0.10, corner_seg=4,
        pos=(0, 2.74, 6.98), rot=(ws_angle, 0, 0), material=glass, parent=chassis
    )
    # Sleek modern single-arm pantograph wipers tucked low
    for wx in (-0.58, 0.58):
        add_box(f'wiper_{wx:+.2f}', (0.018, 0.46, 0.018), (wx, 2.52, 7.16), rot=(ws_angle, 0, 0.30), material=steel, parent=chassis, bevel=0.003)

    # 5. Recessed Flush Modern LED Headlamp Lightbar + Vertical DRL Blades + Upper LED Marker Bar
    # Dark recessed full-width modern headlamp fascia strip across the aerodynamic nose
    add_box('led_fascia_recess', (1.96, 0.24, 0.14), (0, 1.46, 9.26), rot=(-0.24, 0, 0), material=slate_dk, parent=chassis, bevel=0.020)
    # Continuous crisp thin upper LED signature bar
    add_box('led_signature_bar', (1.82, 0.045, 0.055), (0, 1.54, 9.32), rot=(-0.24, 0, 0), material=headlamp, parent=chassis, bevel=0.006)
    # Recessed twin main LED projector strips + sleek vertical outer DRL blades!
    for hx in (-0.72, 0.72):
        add_box(f'led_main_beam_{hx:+.2f}', (0.36, 0.10, 0.06), (hx, 1.44, 9.33), rot=(-0.24, hx * 0.14, 0), material=headlamp, parent=chassis, bevel=0.010)
        add_box(f'led_drl_blade_{hx:+.2f}', (0.045, 0.32, 0.06), (hx * 1.28, 1.38, 9.18), rot=(-0.20, hx * 0.24, 0), material=headlamp, parent=chassis, bevel=0.006)
    # Sleek flush upper LED destination & marker bar on roof brow
    add_box('top_led_housing', (0.72, 0.12, 0.14), (0, 3.22, 6.52), rot=(-0.42, 0, 0), material=slate_dk, parent=chassis, bevel=0.016)
    add_box('top_led_bar', (0.58, 0.055, 0.06), (0, 3.22, 6.58), rot=(-0.42, 0, 0), material=headlamp, parent=chassis, bevel=0.008)

    # 6. Integrated Clean Aerodynamic Lower Snow-Deflector Skirt & Flush Scharfenberg Coupler Hatch
    plow_s0 = [
        (0.0, 0.20, 9.64), (0.72, 0.20, 9.28), (1.36, 0.22, 8.56), (1.44, 0.22, 8.05),
        (-1.44, 0.22, 8.05), (-1.36, 0.22, 8.56), (-0.72, 0.20, 9.28),
    ]
    plow_s1 = [
        (0.0, 0.62, 9.52), (0.74, 0.62, 9.16), (1.40, 0.62, 8.46), (1.46, 0.62, 7.98),
        (-1.46, 0.62, 7.98), (-1.40, 0.62, 8.46), (-0.74, 0.62, 9.16),
    ]
    plow_s2 = [
        (0.0, 1.06, 9.38), (0.76, 1.06, 9.04), (1.42, 1.06, 8.38), (1.46, 1.06, 7.95),
        (-1.46, 1.06, 7.95), (-1.42, 1.06, 8.38), (-0.76, 1.06, 9.04),
    ]
    add_loft('snowplow_blade', [plow_s0, plow_s1, plow_s2], closed_ring=True, cap_start=True, cap_end=True, material=slate_dk, parent=chassis, smooth=True, smooth_angle_deg=42.0)
    # Clean flush titanium nose coupler hatch cover + compact modern Scharfenberg coupler head
    add_box('coupler_hatch', (0.74, 0.34, 0.10), (0, 0.96, 9.40), rot=(-0.18, 0, 0), material=titanium, parent=chassis, bevel=0.018)
    add_cylinder('scharfenberg_head', 0.11, 0.24, (0, 0.94, 9.54), rot=(math.pi * 0.5, 0, 0), segments=14, material=steel, parent=chassis, bevel=0.012)
    for s in (-1, 1):
        hose_pts = [(s * 0.30, 0.90, 9.36), (s * 0.34, 0.70, 9.44), (s * 0.24, 0.62, 9.38)]
        add_tube(f'air_hose_{s:+.0f}', hose_pts, radius=0.018, radial_segments=7, material=rubber, parent=chassis)

    # 7. Smooth Continuous Aerodynamic Roof Shroud + Recessed Cooling Grilles + Modern Single-Arm High-Speed Pantograph
    add_box('roof_shroud', (2.34, 0.24, 13.6), (0, 3.54, -1.45), material=slate_dk, parent=chassis, bevel=0.075, bevel_segments=3)
    add_box('roof_shroud_ti_trim', (2.38, 0.04, 13.2), (0, 3.44, -1.45), material=titanium, parent=chassis, bevel=0.008)
    for fz in (-0.6, 1.4, 3.2):
        add_box(f'roof_grille_{fz:+.1f}', (1.35, 0.05, 1.25), (0, 3.67, fz), material=steel, parent=chassis, bevel=0.012)

    bus_pts = [(0.56, 3.80, -7.2), (0.56, 3.80, -4.4), (0.44, 3.88, -3.5)]
    add_tube('hv_busbar', bus_pts, radius=0.016, radial_segments=7, material=mats['ext_copper'], parent=chassis)
    for bz in (-7.0, -5.6, -4.5):
        add_lathe(
            f'bus_ins_{bz:+.1f}',
            [(0.045, 0.0), (0.068, 0.04), (0.036, 0.08), (0.068, 0.12), (0.036, 0.16), (0.055, 0.20)],
            segments=12, pos=(0.56, 3.62, bz), material=ceramic, parent=chassis
        )

    # Modern Single-Arm High-Speed Pantograph Assembly (`pantograph` node)
    pz = -4.35
    add_box('panto_subframe', (1.22, 0.08, 1.70), (0, 3.92, pz), material=steel, parent=pantograph, bevel=0.012)
    ins_prof = [
        (0.07, 0.0), (0.10, 0.04), (0.055, 0.08), (0.095, 0.12),
        (0.050, 0.16), (0.090, 0.20), (0.075, 0.25)
    ]
    for ix, iz in ((-0.48, pz - 0.68), (0.48, pz - 0.68), (0.0, pz + 0.68)):
        add_lathe(f'panto_ins_{ix:+.2f}_{iz:+.2f}', ins_prof, segments=14, pos=(ix, 3.66, iz), material=ceramic, parent=pantograph)

    # Sleek modern single-arm lower boom + twin upper graphite-collector V-arms
    elbow_y, elbow_z = 4.78, pz - 1.18
    head_y, head_z = 5.56, pz + 0.10
    add_tube('panto_lower_single_arm', [(0.0, 3.98, pz + 0.44), (0.0, elbow_y, elbow_z)], radii=[0.044, 0.034], radial_segments=10, material=titanium, parent=pantograph)
    for sx in (-0.28, 0.28):
        add_tube(f'panto_hi_arm_{sx:+.2f}', [(sx * 0.22, elbow_y, elbow_z), (sx, head_y - 0.08, head_z)], radius=0.020, radial_segments=8, material=titanium, parent=pantograph)
    add_tube('panto_balance_rod', [(0.16, 3.98, pz + 0.28), (0.16, elbow_y + 0.04, elbow_z + 0.10)], radius=0.013, radial_segments=6, material=steel, parent=pantograph)
    for dz in (-0.11, 0.11):
        horn_pts = [
            (-0.88, head_y - 0.14, head_z + dz),
            (-0.68, head_y - 0.02, head_z + dz),
            (-0.50, head_y, head_z + dz),
            (0.50, head_y, head_z + dz),
            (0.68, head_y - 0.02, head_z + dz),
            (0.88, head_y - 0.14, head_z + dz),
        ]
        add_tube(f'panto_collector_{dz:+.2f}', horn_pts, radius=0.019, radial_segments=8, material=steel, parent=pantograph)

    export_glb(os.path.join(out_dir, 'train', 'locomotive.glb'))


def build_coach_shell(out_dir, filename, has_skylight=True, is_tail=False):
    """
    Build a Contemporary Modern Nordic 18.0m passenger coach GLB preserving EXACT cutaway nodes:
      - `roof`, `wall_left`, `wall_right`, `window_left`, `window_right`,
        `floor_chassis`, `bogies` (with `wheel_axle_0..3`), `end_bulkheads`, `gangway_bellows`
    Features flush continuous dark-tinted panoramic ribbon glass with dark-anodized architectural
    mullions, brushed titanium lower skirt + thin champagne accent stripe, Scandinavian vertical
    acoustic oak-slat wall panels, and recessed 2700K indirect linear cove LED strips (`cove_led_warm`).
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
    titanium = mats['ext_ivory']
    champagne = mats['ext_champagne']
    brass = mats['theme_brass']
    steel = mats['ext_dark_steel']
    wainscot = mats['theme_wainscot']
    wood = mats['theme_wood']
    oak_floor = mats['theme_floor']
    ceiling = mats['theme_ceiling']
    glass = mats['glass_window']
    sky_glass = mats['glass_skylight']
    cove_led = mats['cove_led_warm']
    taillamp = mats['taillamp_lens']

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
    bay_centers = [-6.4, -3.2, 0.0, 3.2, 6.4]
    win_w, win_h = 2.72, 1.16
    win_cy = 2.45
    wall_h = 2.14
    wall_cy = 2.19
    door_zs = [8.34] if is_tail else [-8.34, 8.34]

    for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
        outer_x = side_s * (CAR_HALF_W - 0.042)
        inner_x = side_s * (CAR_HALF_W - 0.115)

        holes = [(cz, win_cy - wall_cy, win_w + 0.04, win_h + 0.04) for cz in bay_centers]
        for dz in door_zs:
            holes.append((dz, 2.04 - wall_cy, 0.74, 1.82))

        rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5
        add_wall_with_openings(
            f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
            pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
            material=slate, parent=w_node, uv_scale=0.5, bevel=0.008
        )

        # Contemporary Scandinavian interior pale-oak lower wall, recessed aluminum kickplate & sleek chamfered sill
        add_box(f'int_wainscot_{side_s:+.0f}', (0.046, 0.78, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=wainscot, parent=w_node, bevel=0.005)
        add_box(f'int_baseboard_{side_s:+.0f}', (0.056, 0.085, CAR_LENGTH - 0.34), (inner_x - side_s * 0.010, 1.125, 0), material=slate_dk, parent=w_node, bevel=0.004)
        # Clean minimalist chamfered Scandinavian oak window sill (y = 1.854 for tabletop/lantern/laptop!)
        add_box(f'int_window_sill_{side_s:+.0f}', (0.162, 0.042, CAR_LENGTH - 0.40), (inner_x - side_s * 0.044, 1.854, 0), material=wood, parent=w_node, bevel=0.008)
        # Recessed 2700K indirect linear cove LED strip tucked cleanly beneath the window sill lip!
        add_box(f'int_sill_cove_led_{side_s:+.0f}', (0.022, 0.018, CAR_LENGTH - 2.6), (inner_x - side_s * 0.055, 1.824, 0), material=cove_led, parent=w_node, bevel=0.002)

        # Exterior brushed titanium-silver lower band + crisp thin warm champagne accent stripe
        add_box(f'ext_titanium_skirt_{side_s:+.0f}', (0.026, 0.42, CAR_LENGTH - 0.08), (outer_x + side_s * 0.036, 1.33, 0), material=titanium, parent=w_node, bevel=0.005)
        add_box(f'ext_champagne_line_{side_s:+.0f}', (0.032, 0.038, CAR_LENGTH - 0.06), (outer_x + side_s * 0.038, 1.58, 0), material=champagne, parent=w_node, bevel=0.004)
        # Flush continuous dark-anodized architectural ribbon glazing band connecting all 5 windows!
        add_box(f'ext_ribbon_sill_{side_s:+.0f}', (0.024, 0.048, CAR_LENGTH - 1.4), (outer_x + side_s * 0.035, 1.84, 0), material=slate_dk, parent=w_node, bevel=0.004)
        add_box(f'ext_ribbon_head_{side_s:+.0f}', (0.024, 0.055, CAR_LENGTH - 1.4), (outer_x + side_s * 0.035, 3.05, 0), material=slate_dk, parent=w_node, bevel=0.004)

        # Interior sleek upper valance cove & minimalist brushed anodized luggage shelf
        add_box(f'int_header_frieze_{side_s:+.0f}', (0.055, 0.20, CAR_LENGTH - 0.36), (inner_x, 3.13, 0), material=wainscot, parent=w_node, bevel=0.005)
        # Continuous 2700K indirect linear ceiling cove LED washing upward into the vault!
        add_box(f'int_upper_cove_led_{side_s:+.0f}', (0.028, 0.022, CAR_LENGTH - 2.2), (inner_x - side_s * 0.048, 3.045, 0), material=cove_led, parent=w_node, bevel=0.002)
        # Minimalist modern aluminum & glass-edge overhead luggage rack bar
        add_box(f'luggage_rail_slim_{side_s:+.0f}', (0.24, 0.020, CAR_LENGTH - 2.6), (inner_x - side_s * 0.17, 2.98, 0), material=brass, parent=w_node, bevel=0.004)

        # Clean Scandinavian vertical acoustic oak-slat pilasters + dark exterior ribbon mullions between windows
        for p_z in (-7.78, -4.8, -1.6, 1.6, 4.8, 7.78):
            add_box(f'ext_ribbon_mullion_{side_s:+.0f}_{p_z:+.2f}', (0.032, win_h + 0.10, 0.44), (outer_x + side_s * 0.034, win_cy, p_z), material=slate_dk, parent=w_node, bevel=0.004)
            add_box(f'int_pilaster_{side_s:+.0f}_{p_z:+.2f}', (0.055, 1.18, 0.22), (inner_x - side_s * 0.012, win_cy, p_z), material=wainscot, parent=w_node, bevel=0.008)
            # 3 crisp Scandinavian vertical acoustic slats on each interior window pier
            for sl_off in (-0.065, 0.0, 0.065):
                add_box(f'int_slat_{side_s:+.0f}_{p_z:+.2f}_{sl_off:+.2f}', (0.022, 1.14, 0.024), (inner_x - side_s * 0.044, win_cy, p_z + sl_off), material=wood, parent=w_node, bevel=0.003)

        # Flush dark-anodized panoramic ribbon windows + minimalist oak interior reveals
        for b_i, cz in enumerate(bay_centers):
            add_rounded_frame(
                f'win_ext_anodized_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                frame_w=0.042, depth=0.115, corner_r=0.07, corner_seg=4,
                pos=(outer_x - side_s * 0.015, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=slate_dk, parent=w_node, bevel=0.004
            )
            add_rounded_frame(
                f'win_int_oak_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                frame_w=0.046, depth=0.042, corner_r=0.07, corner_seg=4,
                pos=(inner_x - side_s * 0.008, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=wood, parent=w_node, bevel=0.005
            )
            # Minimalist recessed anodized curtain track above each bay
            add_box(
                f'curtain_track_{side_s:+.0f}_{b_i}', (0.022, 0.024, win_w + 0.14),
                (inner_x - side_s * 0.072, 2.985, cz), material=slate_dk, parent=w_node, bevel=0.003
            )
            add_rounded_pane(
                f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.06, corner_seg=4,
                pos=(outer_x - side_s * 0.018, win_cy, cz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )

        # Flush modern sliding vestibule doors with tall narrow frameless tinted glass strip
        for d_i, dz in enumerate(door_zs):
            add_box(f'vest_door_leaf_{side_s:+.0f}_{d_i}', (0.052, 1.80, 0.72), (outer_x - side_s * 0.012, 2.04, dz), material=slate_dk, parent=w_node, bevel=0.006)
            add_rounded_pane(
                f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.36, 0.78, corner_r=0.05, corner_seg=3,
                pos=(outer_x + side_s * 0.018, 2.42, dz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )
            # Subtle illuminated modern boarding push-button ring
            add_cylinder(f'vest_btn_{side_s:+.0f}_{d_i}', 0.028, 0.014, (outer_x + side_s * 0.020, 1.72, dz + 0.24), rot=(0, 0, math.pi * 0.5), segments=12, material=titanium, parent=w_node)

    # 3. Sleek Curved Contemporary Roof (`roof` node — Glacier Express Panoramic Skylight vs Modern Acoustic Vault)
    def roof_arch_ring(z, rx, ry, y_base, n=16):
        ring = []
        for i in range(n + 1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * rx, y_base + math.sin(a) * ry, z))
        for i in range(n, -1, -1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * (rx - 0.10), y_base + math.sin(a) * (ry - 0.10), z))
        return ring

    if has_skylight:
        cap_f = [roof_arch_ring(7.1, CAR_HALF_W, 0.48, 3.20, 14), roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.04, 0.44, 3.20, 14)]
        add_loft('roof_cap_front', cap_f, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        if not is_tail:
            cap_r = [roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.04, 0.44, 3.20, 14), roof_arch_ring(-7.1, CAR_HALF_W, 0.48, 3.20, 14)]
            add_loft('roof_cap_rear', cap_r, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        else:
            cap_t = [roof_arch_ring(-CAR_HALF_L + 0.04, CAR_HALF_W - 0.04, 0.44, 3.20, 14), roof_arch_ring(-8.35, CAR_HALF_W, 0.48, 3.20, 14)]
            add_loft('roof_cap_stern', cap_t, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)

        dome_z0 = -8.35 if is_tail else -7.1
        dome_z1 = 7.1

        n_arc = 18
        arc_s0, arc_s1 = [], []
        for i in range(n_arc + 1):
            a = 0.09 * math.pi + (i / n_arc) * (0.82 * math.pi)
            x = math.cos(a) * (CAR_HALF_W - 0.06)
            y = 3.20 + math.sin(a) * 0.46
            arc_s0.append((x, y, dome_z0))
            arc_s1.append((x, y, dome_z1))
        add_loft('pane_skylight_dome', [arc_s0, arc_s1], closed_ring=False, cap_start=False, cap_end=False, material=sky_glass, parent=roof, smooth=True, smooth_angle_deg=180.0)

        # Sleek dark-anodized architectural structural skylight arches (clean Glacier Express styling)
        rib_zs = [-7.78, -4.8, -1.6, 1.6, 4.8, 7.1] if is_tail else [-7.1, -4.8, -1.6, 1.6, 4.8, 7.1]
        for rz in rib_zs:
            rib_pts = []
            for i in range(17):
                a = 0.04 * math.pi + (i / 16.0) * (0.92 * math.pi)
                rib_pts.append((math.cos(a) * (CAR_HALF_W - 0.05), 3.20 + math.sin(a) * 0.47, rz))
            add_tube(f'skylight_rib_dark_{rz:+.2f}', rib_pts, radius=0.036, radial_segments=8, material=slate_dk, parent=roof)

        for s in (-1, 1):
            add_box(f'roof_cantrail_{s:+.0f}', (0.14, 0.13, dome_z1 - dome_z0 + 0.1), (s * (CAR_HALF_W - 0.08), 3.25, (dome_z0 + dome_z1) * 0.5), material=slate, parent=roof, bevel=0.014)
        # Clean architectural central ceiling spine with twin recessed 2700K indirect linear cove LEDs!
        add_box('roof_center_spine', (0.34, 0.10, dome_z1 - dome_z0 + 0.2), (0, 3.65, (dome_z0 + dome_z1) * 0.5), material=ceiling, parent=roof, bevel=0.018)
        for lx in (-0.18, 0.18):
            add_box(f'roof_spine_cove_led_{lx:+.2f}', (0.022, 0.020, dome_z1 - dome_z0 - 0.4), (lx, 3.61, (dome_z0 + dome_z1) * 0.5), material=cove_led, parent=roof, bevel=0.002)
    else:
        # Car 2 Modern Nordic Sleeper & Bistro Coach: sleek aerodynamic roof + recessed linear ceiling light cove
        main_roof_secs = [
            roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.03, 0.34, 3.20, 16),
            roof_arch_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.03, 0.34, 3.20, 16),
        ]
        add_loft('cafe_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=slate, parent=roof, smooth=True, smooth_angle_deg=44.0)
        # Low-profile modern rooftop HVAC fairing shroud
        add_box('cafe_hvac_shroud', (1.92, 0.18, 12.6), (0, 3.56, 0), material=slate_dk, parent=roof, bevel=0.05, bevel_segments=2)
        add_box('cafe_ceiling_vault', (2.68, 0.055, CAR_LENGTH - 0.5), (0, 3.22, 0), material=ceiling, parent=roof, bevel=0.012)
        # Recessed dual continuous 2700K indirect linear ceiling cove strips running down Car 2!
        for lx in (-0.52, 0.52):
            add_box(f'cafe_ceiling_cove_{lx:+.2f}', (0.032, 0.018, CAR_LENGTH - 2.4), (lx, 3.19, 0), material=cove_led, parent=roof, bevel=0.002)

    # 4. End Bulkheads (Exterior Slate Steel + Scandinavian Vertical Acoustic Oak-Slat Interior Bulkheads)
    def add_bulkhead_at(z_pos, tag):
        z_dir = 1.0 if z_pos > 0 else -1.0
        ext_z = z_pos + z_dir * 0.07
        int_z = z_pos - z_dir * 0.03
        add_box(f'bh_ext_l_{tag}', (1.02, 2.22, 0.08), (0.99, 2.18, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_r_{tag}', (1.02, 2.22, 0.08), (-0.99, 2.18, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_hdr_{tag}', (1.20, 0.38, 0.08), (0, 3.09, ext_z), material=slate, parent=end_bulkheads, bevel=0.014)
        # Interior Scandinavian acoustic backing + crisp vertical oak slats!
        add_box(f'bh_panel_l_{tag}', (0.94, 2.16, 0.06), (0.95, 2.17, int_z), material=wainscot, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_panel_r_{tag}', (0.94, 2.16, 0.06), (-0.95, 2.17, int_z), material=wainscot, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_header_{tag}', (1.12, 0.34, 0.06), (0, 3.08, int_z), material=wainscot, parent=end_bulkheads, bevel=0.008)
        for side_s in (-1, 1):
            for k in range(5):
                sx = side_s * (0.58 + k * 0.175)
                add_box(f'bh_slat_{tag}_{side_s:+.0f}_{k}', (0.042, 2.08, 0.025), (sx, 2.16, int_z - z_dir * 0.038), material=wood, parent=end_bulkheads, bevel=0.003)
        # Sleek dark-anodized automatic sliding vestibule door frame
        add_rounded_frame(
            f'bh_door_frame_{tag}', inner_w=0.92, inner_h=1.96, frame_w=0.042, depth=0.16,
            corner_r=0.05, corner_seg=3, pos=(0, 2.06, z_pos), material=slate_dk, parent=end_bulkheads, bevel=0.004
        )

    add_bulkhead_at(CAR_HALF_L - 0.12, 'front')
    if not is_tail:
        add_bulkhead_at(-(CAR_HALF_L - 0.12), 'rear')
    else:
        # Sweeping contemporary panoramic stern observation end (-Z) + sleek modern horizontal LED tail lightbar!
        sz = -CAR_HALF_L + 0.08
        add_box('stern_apron_ext', (CAR_WIDTH - 0.08, 0.80, 0.18), (0, 1.48, sz), material=slate, parent=end_bulkheads, bevel=0.03)
        add_box('stern_titanium_band', (CAR_WIDTH - 0.04, 0.42, 0.20), (0, 1.33, sz - 0.01), material=titanium, parent=end_bulkheads, bevel=0.012)
        add_box('stern_champagne_line', (CAR_WIDTH - 0.02, 0.04, 0.21), (0, 1.58, sz - 0.01), material=champagne, parent=end_bulkheads, bevel=0.005)
        add_box('stern_int_wainscot', (CAR_WIDTH - 0.24, 0.78, 0.08), (0, 1.47, sz + 0.10), material=wainscot, parent=end_bulkheads, bevel=0.008)
        add_box('stern_header', (CAR_WIDTH - 0.12, 0.26, 0.18), (0, 3.13, sz), material=slate, parent=end_bulkheads, bevel=0.025)
        add_rounded_frame(
            'stern_win_frame', inner_w=2.52, inner_h=1.18, frame_w=0.065, depth=0.16,
            corner_r=0.14, corner_seg=5, pos=(0, 2.45, sz), material=slate_dk, parent=end_bulkheads, bevel=0.006
        )
        add_rounded_pane(
            'pane_stern_glass', 2.52, 1.18, corner_r=0.12, corner_seg=5,
            pos=(0, 2.45, sz), rot=(0, math.pi, 0), material=glass, parent=end_bulkheads
        )
        # Sleek contemporary horizontal LED tail lightbar + upper crimson marker bar
        add_box('tail_led_housing', (2.36, 0.12, 0.08), (0, 1.72, sz - 0.10), material=slate_dk, parent=end_bulkheads, bevel=0.010)
        add_box('tail_led_bar', (2.22, 0.048, 0.04), (0, 1.72, sz - 0.14), material=taillamp, parent=end_bulkheads, bevel=0.005)
        add_box('tail_top_led', (0.48, 0.042, 0.04), (0, 3.16, sz - 0.11), material=taillamp, parent=end_bulkheads, bevel=0.004)

    export_glb(os.path.join(out_dir, 'train', filename))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_locomotive(out_dir)
    build_coach_shell(out_dir, 'coach-lounge.glb', has_skylight=True, is_tail=False)
    build_coach_shell(out_dir, 'coach-cafe.glb', has_skylight=False, is_tail=False)
    build_coach_shell(out_dir, 'coach-tail.glb', has_skylight=True, is_tail=True)


if __name__ == '__main__':
    main()
