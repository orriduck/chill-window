"""
Chill Window 2.0 — Blender 5.3.0 Contemporary Swiss / Nordic High-Speed Express Foundry (`build_train.py`)

Inspired by SBB Giruno / Stadler SMILE, Glacier Express Excellence Class, and refurbished SJ / Vy expresses.
Generates 4 sculpted, beveled, high-craft binary glTF 2.0 (.glb) assets:
  - public/models/train/locomotive.glb
  - public/models/train/coach-lounge.glb
  - public/models/train/coach-cafe.glb
  - public/models/train/coach-tail.glb

Hard Invariant:
  - 100% NON-WOOD interior & exterior architecture (mineral composite, brushed aluminum,
    Kvadrat acoustic wool-felt baffles, micro-perforated acoustic aluminum ceiling,
    frosted-glass luggage racks, dark acoustic quartz-terrazzo flooring).
  - Preserves ALL required runtime node names:
    `roof`, `wall_left`, `wall_right`, `window_left`, `window_right`, `floor_chassis`,
    `bogies` (`wheel_axle_0..3`), `end_bulkheads`, `gangway_bellows`,
    `vest_door_leaf_*`, `pane_vest_door_*`.

Coordinate Convention:
  +X = Left (hero window view side), +Y = Up (y=0 is rail top), +Z = Forward (prow).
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
    add_sphere,
    add_tube,
    add_wall_with_openings,
    export_glb,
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


def build_modern_air_bogies(mats, parent, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z)):
    """
    Sculpted modern Swiss/Nordic high-speed air-suspension bogies (Stadler SMILE / SBB Giruno):
    - Lathed flanged steel wheelsets (`wheel_axle_0..3`) with ventilated inboard brake discs
    - Clean welded dark-steel sideframes with aerodynamic cutout geometry
    - Pneumatic secondary air-spring bellows cylinders + angled hydraulic yaw dampers
    - Compact bolted primary axlebox housings (lean triangle budget, authentic high-speed silhouette!)
    """
    bogies_group = make_group('bogies', (0, 0, 0), parent=parent)
    steel = mats['ext_dark_steel']
    w_steel = mats['ext_wheel_steel']
    alu = mats['ext_ivory']
    iron = mats['cast_iron']
    rubber = mats['ext_rubber']

    # Pneumatic air-spring bellows profile (revolved cleanly in 14 segments)
    air_bellows_prof = [
        (0.001, 0.0), (0.145, 0.0), (0.160, 0.03), (0.175, 0.09),
        (0.155, 0.14), (0.175, 0.19), (0.158, 0.24), (0.145, 0.26), (0.001, 0.26),
    ]

    axle_idx = 0
    for b_idx, bz in enumerate(bogie_zs):
        b_node = make_group(f'bogie_{b_idx}', (0, 0, bz), parent=bogies_group)

        # Central bolster beam & pivot housing
        add_box(f'bolster_{b_idx}', (2.04, 0.22, 0.58), (0, 0.68, 0), material=steel, parent=b_node, bevel=0.020)
        add_cylinder(f'kingpin_{b_idx}', 0.22, 0.14, (0, 0.84, 0), segments=14, material=iron, parent=b_node)

        # Longitudinal brake rigging beams
        for sx in (-0.42, 0.42):
            add_box(f'tiebar_{b_idx}_{sx:+.1f}', (0.065, 0.075, 2.22), (sx, 0.56, 0), material=steel, parent=b_node, bevel=0.008)

        # Sculpted modern high-speed sideframes + pneumatic air-spring bellows
        for side_s in (-1, 1):
            fx = side_s * (HALF_GAUGE + 0.26)
            sf_poly = [
                (-1.38, 0.42), (-1.34, 0.62), (-0.78, 0.66), (-0.42, 0.72),
                (0.42, 0.72), (0.78, 0.66), (1.34, 0.62), (1.38, 0.42),
                (1.18, 0.37), (1.18, 0.52), (0.84, 0.52), (0.68, 0.36),
                (-0.68, 0.36), (-0.84, 0.52), (-1.18, 0.52), (-1.18, 0.37),
            ]
            add_extruded_polygon_x(
                f'sideframe_{b_idx}_{side_s:+.0f}', sf_poly, 0.12,
                pos=(fx, 0, 0), material=steel, parent=b_node, bevel=0.012, bevel_segments=1
            )

            # Pneumatic secondary air-spring bellows cushion (replaces legacy coil springs!)
            add_lathe(
                f'air_bellows_{b_idx}_{side_s:+.0f}', air_bellows_prof, segments=14,
                pos=(fx, 0.52, 0.0), material=rubber, parent=b_node, smooth=True, smooth_angle_deg=55.0
            )
            add_cylinder(f'air_cap_t_{b_idx}_{side_s:+.0f}', 0.165, 0.028, (fx, 0.79, 0.0), segments=14, material=alu, parent=b_node)
            add_cylinder(f'air_cap_b_{b_idx}_{side_s:+.0f}', 0.165, 0.028, (fx, 0.51, 0.0), segments=14, material=iron, parent=b_node)

            # Hydraulic yaw damper cylinder
            add_tube(
                f'damper_{b_idx}_{side_s:+.0f}',
                [(fx + side_s * 0.085, 0.65, -0.34), (fx + side_s * 0.085, 0.75, 0.36)],
                radius=0.028, radial_segments=7, material=iron, parent=b_node
            )

            # Compact primary axlebox housings + rubber Chevron primary cushions + brake calipers
            for az in (-AXLE_SPREAD, AXLE_SPREAD):
                add_box(f'axlebox_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.18, 0.22, 0.24), (fx + side_s * 0.02, WHEEL_R, az), material=iron, parent=b_node, bevel=0.018)
                add_cylinder(
                    f'axlecap_{b_idx}_{side_s:+.0f}_{az:+.1f}', 0.068, 0.04,
                    (fx + side_s * 0.105, WHEEL_R, az), rot=(0, 0, math.pi * 0.5),
                    segments=10, material=alu, parent=b_node
                )
                add_cylinder(f'pri_pad_{b_idx}_{side_s:+.0f}_{az:+.1f}', 0.062, 0.12, (fx, WHEEL_R + 0.16, az), segments=10, material=rubber, parent=b_node)
                shoe_z = az - (0.44 if az > 0 else -0.44)
                add_box(f'brakeshoe_{b_idx}_{side_s:+.0f}_{az:+.1f}', (0.11, 0.20, 0.075), (side_s * HALF_GAUGE, WHEEL_R, shoe_z), material=iron, parent=b_node, bevel=0.008)

        # Two animated flanged wheelset axles
        for az in (-AXLE_SPREAD, AXLE_SPREAD):
            w_pivot = make_group(f'wheel_axle_{axle_idx}', (0, WHEEL_R, bz + az), parent=bogies_group)
            axle_idx += 1

            add_cylinder(
                f'axle_shaft_{axle_idx}', 0.072, HALF_GAUGE * 2.0 + 0.42,
                (0, 0, 0), rot=(0, 0, math.pi * 0.5), segments=10, material=steel, parent=w_pivot
            )
            for dx in (-0.36, 0.36):
                add_cylinder(
                    f'brakedisc_{axle_idx}_{dx:+.2f}', 0.27, 0.042,
                    (dx, 0, 0), rot=(0, 0, math.pi * 0.5), segments=14, material=w_steel, parent=w_pivot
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

    return bogies_group


def build_articulated_gangway(mats, parent, z_pos, tag):
    """Streamlined articulated Swiss/Nordic inter-car gangway bellows with flush outer fairing."""
    rubber = mats['ext_rubber']
    graphite = mats['ext_slate_dark']
    alu = mats['ext_ivory']
    n_ribs = 4
    z_dir = 1.0 if z_pos > 0 else -1.0
    for i in range(n_ribs):
        rz = z_pos + z_dir * (0.06 + i * 0.10)
        w = 1.82 if i % 2 == 0 else 1.72
        h = 2.40 if i % 2 == 0 else 2.32
        add_rounded_frame(
            f'bellows_rib_{tag}_{i}', inner_w=w - 0.24, inner_h=h - 0.24,
            frame_w=0.13, depth=0.082, corner_r=0.22, corner_seg=4,
            pos=(0, 2.26, rz), material=rubber, parent=parent, bevel=0.006
        )
    add_box(f'bellows_core_{tag}', (1.50, 2.12, 0.44), (0, 2.24, z_pos + z_dir * 0.22), material=rubber, parent=parent, bevel=0.0)
    add_rounded_frame(
        f'bellows_face_{tag}', inner_w=1.48, inner_h=2.10,
        frame_w=0.12, depth=0.04, corner_r=0.20, corner_seg=4,
        pos=(0, 2.26, z_pos + z_dir * 0.43), material=graphite, parent=parent, bevel=0.005
    )
    # Clean flush anodized aerodynamic fairing collar at car end
    add_rounded_frame(
        f'bellows_collar_{tag}', inner_w=1.74, inner_h=2.34,
        frame_w=0.065, depth=0.06, corner_r=0.22, corner_seg=4,
        pos=(0, 2.26, z_pos + z_dir * 0.03), material=alu, parent=parent, bevel=0.004
    )


def build_aero_underframe(mats, parent, length_m):
    """Full flush aerodynamic Swiss/Nordic underbody fairing skirts & sealed technical bay."""
    steel = mats['ext_dark_steel']
    graphite = mats['ext_slate_dark']
    alu = mats['ext_ivory']

    # Main structural aluminum-steel solebar chassis slab
    add_box('solebar_frame', (CAR_WIDTH - 0.10, 0.22, length_m - 0.14), (0, 0.94, 0), material=steel, parent=parent, bevel=0.016)

    # Full flush aerodynamic matte-graphite underbody fairing skirts between bogies
    center_span = max(4.0, length_m - 9.2)
    for s in (-1, 1):
        add_box(f'aero_skirt_center_{s:+.0f}', (0.09, 0.56, center_span), (s * (CAR_HALF_W - 0.07), 0.74, 0), rot=(0, 0, s * -0.10), material=graphite, parent=parent, bevel=0.016)
        add_box(f'aero_skirt_sill_{s:+.0f}', (0.075, 0.28, length_m - 0.12), (s * (CAR_HALF_W - 0.045), 0.98, 0), material=graphite, parent=parent, bevel=0.012)
        add_box(f'aero_skirt_trim_{s:+.0f}', (0.030, 0.042, length_m - 0.14), (s * (CAR_HALF_W - 0.010), 1.12, 0), material=alu, parent=parent, bevel=0.005)

    # Flush sealed underbelly traction/HVAC equipment housing (clean contemporary bottom profile)
    add_box('underbody_belly_pan', (2.38, 0.36, center_span - 0.25), (0, 0.66, 0), material=steel, parent=parent, bevel=0.025)


def _smile_cross_section(z, half_w, y_bot, y_belt, y_shoulder, y_roof, prow_curve=0.0, taper_top=1.0):
    """
    Generate a 16-point closed aerodynamic cross-section ring (Stadler SMILE / SBB Giruno):
    Smooth tumblehome skirt, crisp horizontal shoulder crease, curved panoramic cant-rail,
    and streamlined low-drag roof crown.
    """
    w_bot = half_w * 0.92
    w_mid = half_w
    w_sh = half_w * (0.96 - 0.06 * prow_curve)
    w_cant = half_w * (0.86 * taper_top)
    w_crown = half_w * (0.58 * taper_top)
    dz_nose = prow_curve * 0.32
    dz_chin = prow_curve * 0.42
    pts = [
        (0.0, y_bot, z + dz_chin),
        (w_bot * 0.68, y_bot + 0.02, z + dz_chin * 0.65),
        (w_bot, y_bot + 0.10, z + dz_chin * 0.20),
        (w_mid, y_bot + 0.44, z),
        (w_mid + 0.012 * (1.0 - prow_curve * 0.5), y_belt, z),
        (w_sh, y_shoulder - 0.16, z),
        (w_cant, y_shoulder + 0.10, z + dz_nose * 0.10),
        (w_crown, y_roof - 0.05, z + dz_nose * 0.24),
        (0.0, y_roof, z + dz_nose * 0.34),
        (-w_crown, y_roof - 0.05, z + dz_nose * 0.24),
        (-w_cant, y_shoulder + 0.10, z + dz_nose * 0.10),
        (-w_sh, y_shoulder - 0.16, z),
        (-(w_mid + 0.012 * (1.0 - prow_curve * 0.5)), y_belt, z),
        (-w_mid, y_bot + 0.44, z),
        (-w_bot, y_bot + 0.10, z + dz_chin * 0.20),
        (-w_bot * 0.68, y_bot + 0.02, z + dz_chin * 0.65),
    ]
    return pts


def build_locomotive(out_dir):
    """
    Build `public/models/train/locomotive.glb`:
    Contemporary Swiss / Nordic High-Speed Aerodynamic Power Car (Stadler SMILE / SBB Giruno):
    - Continuous swept wedge-sloped aerodynamic prow (NOT boxy retro!)
    - Glacier-white & matte-graphite aluminum composite shell + subtle Swiss signal-red stripe
    - Wraparound smoked panoramic cab windshield with deep matte-black ceramic frit border
    - Crisp twin horizontal LED DRL lightbars + recessed twin LED headlamps
    - Smooth aerodynamic roof shroud + modern single-arm high-speed pantograph
    - Modern air-suspension bogies + full flush aerodynamic underbody fairing
    """
    reset_scene()
    mats = get_foundry_materials()

    root = make_group('LocomotiveRoot', (0, 0, 0))
    chassis = make_group('chassis', (0, 0, 0), parent=root)
    pantograph = make_group('pantograph', (0, 0, 0), parent=root)

    # 1. Modern Air-Suspension Bogies & Spinning Wheelsets
    build_modern_air_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))

    # 2. Full Flush Aerodynamic Underframe & Articulated Rear Gangway
    build_aero_underframe(mats, chassis, 16.8)
    build_articulated_gangway(mats, chassis, -8.52, 'loco_rear')

    hull_white = mats['ext_slate']        # Glacier-White Aluminum Composite
    graphite = mats['ext_slate_dark']     # Matte Graphite & Ceramic Frit
    alu = mats['ext_ivory']               # Brushed Satin Anodized Aluminum
    swiss_red = mats['ext_swiss_red']     # Understated Swiss Signal-Red Accent
    steel = mats['ext_dark_steel']
    ceramic = mats['ext_ceramic']
    glass = mats['glass_window']
    headlamp = mats['headlamp_lens']
    console_glow = mats['cab_console_glow']
    rubber = mats['ext_rubber']

    # 3. Single Continuous Sleek Swept Aerodynamic Fuselage & Prow (SBB Giruno / Stadler SMILE profile!)
    # Smoothly sweeps from full coach height (y=3.48) across the sloped panoramic cab down to a low sleek bullet prow (z=9.62)!
    fuselage_stations = [
        _smile_cross_section(-8.52, 1.50, 1.04, 1.78, 3.06, 3.46, 0.00, 1.00),
        _smile_cross_section(-8.36, 1.52, 1.04, 1.78, 3.08, 3.48, 0.00, 1.00),
        _smile_cross_section(4.60, 1.52, 1.04, 1.78, 3.08, 3.48, 0.00, 1.00),
        _smile_cross_section(5.45, 1.51, 1.02, 1.76, 3.02, 3.40, 0.10, 0.96),
        _smile_cross_section(6.30, 1.48, 1.00, 1.74, 2.74, 3.06, 0.24, 0.90),
        _smile_cross_section(7.10, 1.43, 0.98, 1.68, 2.34, 2.58, 0.42, 0.84),
        _smile_cross_section(7.85, 1.35, 0.96, 1.60, 2.02, 2.20, 0.60, 0.78),
        _smile_cross_section(8.50, 1.22, 0.96, 1.50, 1.80, 1.92, 0.76, 0.72),
        _smile_cross_section(9.05, 0.98, 0.98, 1.40, 1.60, 1.68, 0.90, 0.64),
        _smile_cross_section(9.42, 0.64, 1.04, 1.30, 1.42, 1.48, 0.97, 0.55),
        _smile_cross_section(9.58, 0.30, 1.12, 1.24, 1.30, 1.34, 1.00, 0.48),
    ]
    add_loft(
        'loco_main_hull', fuselage_stations, closed_ring=True, cap_start=True, cap_end=True,
        material=hull_white, parent=chassis, smooth=True, smooth_angle_deg=60.0
    )

    # Flush Swiss / Nordic Livery Bands:
    # - Sleek matte-graphite upper window/louver ribbon + lower brushed-aluminum sill trim + understated Swiss signal-red stripe!
    for s in (-1, 1):
        # Matte-graphite continuous upper technical & cab window band
        add_box(f'livery_graphite_ribbon_{s:+.0f}', (0.044, 0.86, 13.4), (s * 1.504, 2.52, -1.75), material=graphite, parent=chassis, bevel=0.008)
        # Brushed-aluminum lower sill band
        add_box(f'livery_alu_sill_{s:+.0f}', (0.040, 0.36, 13.6), (s * 1.514, 1.26, -1.65), material=alu, parent=chassis, bevel=0.008)
        # Crisp understated Swiss signal-red horizontal livery accent stripe
        add_box(f'livery_swiss_red_{s:+.0f}', (0.046, 0.068, 13.8), (s * 1.520, 1.54, -1.55), material=swiss_red, parent=chassis, bevel=0.005)
        # Cant-rail matte-graphite roof transition band
        add_box(f'livery_cant_graphite_{s:+.0f}', (0.038, 0.14, 13.4), (s * 1.488, 3.04, -1.75), material=graphite, parent=chassis, bevel=0.006)

        # Sweeping nose livery stripe (Swiss signal-red sweeping forward cleanly along the aerodynamic cheek)
        pts_red = [
            (s * 1.518, 1.54, 5.15),
            (s * 1.485, 1.52, 6.45),
            (s * 1.405, 1.47, 7.65),
            (s * 1.245, 1.40, 8.60),
            (s * 0.960, 1.34, 9.20),
        ]
        add_tube(f'prow_swiss_red_line_{s:+.0f}', pts_red, radius=0.026, radial_segments=8, material=swiss_red, parent=chassis)

        # Sweeping brushed-aluminum lower prow fairing trim
        pts_alu = [
            (s * 1.506, 1.24, 5.15),
            (s * 1.460, 1.20, 6.75),
            (s * 1.355, 1.15, 7.95),
            (s * 1.130, 1.10, 8.85),
            (s * 0.720, 1.08, 9.36),
        ]
        add_tube(f'prow_alu_trim_{s:+.0f}', pts_alu, radius=0.042, radial_segments=8, material=alu, parent=chassis)

        # Recessed side HVAC & traction cooling louver bays (clean horizontal dark slats)
        for bay_idx, lz in enumerate((-6.0, -3.4, -0.8, 1.8)):
            for sl in range(4):
                sy = 2.28 + sl * 0.14
                add_box(f'slat_{s:+.0f}_{bay_idx}_{sl}', (0.040, 0.022, 2.10), (s * 1.520, sy, lz), rot=(0, 0, s * 0.18), material=steel, parent=chassis, bevel=0.003)

        # Flush Swiss cab side door with dark ceramic frit glass + anodized flush handle
        door_z = 4.25
        add_box(f'cab_door_surround_{s:+.0f}', (0.044, 1.84, 0.76), (s * 1.506, 2.02, door_z), material=graphite, parent=chassis, bevel=0.006)
        add_rounded_pane(
            f'pane_cab_door_{s:+.0f}', 0.44, 0.68, corner_r=0.05, corner_seg=3,
            pos=(s * 1.530, 2.58, door_z), rot=(0, math.pi * 0.5 if s > 0 else -math.pi * 0.5, 0),
            material=glass, parent=chassis
        )
        add_box(f'cab_door_pull_{s:+.0f}', (0.024, 0.34, 0.040), (s * 1.524, 1.86, door_z - 0.28), material=alu, parent=chassis, bevel=0.004)

        # Wraparound smoked panoramic cab side window flowing smoothly into the front windshield mask!
        add_box(f'cab_side_frit_{s:+.0f}', (0.048, 0.90, 2.05), (s * 1.482, 2.58, 5.75), rot=(0, s * -0.06, 0), material=graphite, parent=chassis, bevel=0.010)
        add_rounded_pane(
            f'pane_cab_side_{s:+.0f}', 1.62, 0.72, corner_r=0.06, corner_seg=3,
            pos=(s * 1.508, 2.58, 5.72), rot=(0, (math.pi * 0.5 if s > 0 else -math.pi * 0.5) - s * 0.06, 0),
            material=glass, parent=chassis
        )

    # 4. Wraparound Smoked Panoramic Cab Windshield (flush ceramic-frit mask) + Non-Wood Glass Cockpit Inside!
    add_box('cab_int_floor', (2.34, 0.08, 1.50), (0, 2.08, 6.20), material=graphite, parent=chassis, bevel=0.0)
    add_box('cab_int_backwall', (2.30, 0.98, 0.10), (0, 2.56, 5.48), material=graphite, parent=chassis, bevel=0.0)
    add_box('cab_console_base', (2.16, 0.28, 0.54), (0, 2.28, 6.66), rot=(-0.18, 0, 0), material=graphite, parent=chassis, bevel=0.022)
    for dx in (-0.48, 0.48):
        add_box(f'cab_mfd_{dx:+.2f}', (0.62, 0.19, 0.036), (dx, 2.46, 6.72), rot=(-0.54, 0, 0), material=console_glow, parent=chassis, bevel=0.005)
    add_box('cab_center_display', (0.34, 0.15, 0.036), (0, 2.44, 6.74), rot=(-0.58, 0, 0), material=console_glow, parent=chassis, bevel=0.004)

    # Swept matte-black ceramic-frit panoramic windshield surround (matches Stadler SMILE 40° rake!)
    ws_angle = -0.68
    add_rounded_frame(
        'windshield_ceramic_frit', inner_w=2.44, inner_h=1.18, frame_w=0.14, depth=0.15,
        corner_r=0.14, corner_seg=4, pos=(0, 2.68, 6.94), rot=(ws_angle, 0, 0),
        material=graphite, parent=chassis, bevel=0.014
    )
    add_rounded_pane(
        'pane_windshield_main', 2.42, 1.16, corner_r=0.12, corner_seg=4,
        pos=(0, 2.68, 6.96), rot=(ws_angle, 0, 0), material=glass, parent=chassis
    )
    # Sleek center-parked pantograph windshield wiper
    add_box('wiper_center', (0.022, 0.52, 0.020), (0.0, 2.42, 7.20), rot=(ws_angle, 0, 0.28), material=steel, parent=chassis, bevel=0.003)

    # 5. Crisp Twin Horizontal LED Daytime Running Lightbars + Recessed Twin Headlamps + Roof Brow Marker
    # Full-width recessed matte-black headlamp fascia mask across the sleek nose
    add_box('led_fascia_mask', (2.06, 0.28, 0.16), (0, 1.46, 9.20), rot=(-0.28, 0, 0), material=graphite, parent=chassis, bevel=0.022)
    # Crisp Swiss red center nose badge accent bar
    add_box('nose_swiss_emblem', (0.28, 0.11, 0.04), (0, 1.68, 8.94), rot=(-0.38, 0, 0), material=swiss_red, parent=chassis, bevel=0.006)
    # Twin crisp horizontal LED DRL lightbars (upper & lower thin blades) + recessed main LED projectors
    for hx in (-0.72, 0.72):
        add_box(f'led_drl_upper_{hx:+.2f}', (0.48, 0.036, 0.055), (hx, 1.53, 9.26), rot=(-0.28, hx * 0.18, 0), material=headlamp, parent=chassis, bevel=0.005)
        add_box(f'led_main_beam_{hx:+.2f}', (0.36, 0.088, 0.060), (hx, 1.44, 9.31), rot=(-0.26, hx * 0.16, 0), material=headlamp, parent=chassis, bevel=0.008)
        add_box(f'led_drl_lower_{hx:+.2f}', (0.42, 0.030, 0.050), (hx, 1.36, 9.34), rot=(-0.24, hx * 0.16, 0), material=headlamp, parent=chassis, bevel=0.004)
    # Upper LED destination & third headlight bar cleanly integrated into the roof brow
    add_box('top_led_housing', (0.76, 0.12, 0.14), (0, 3.24, 6.26), rot=(-0.44, 0, 0), material=graphite, parent=chassis, bevel=0.016)
    add_box('top_led_bar', (0.60, 0.050, 0.055), (0, 3.24, 6.32), rot=(-0.44, 0, 0), material=headlamp, parent=chassis, bevel=0.006)

    # 6. Integrated Aerodynamic Lower Snow-Deflector & Flush Nose Coupler Hatch
    plow_s0 = [
        (0.0, 0.22, 9.74), (0.72, 0.22, 9.34), (1.34, 0.24, 8.58), (1.44, 0.24, 8.02),
        (-1.44, 0.24, 8.02), (-1.34, 0.24, 8.58), (-0.72, 0.22, 9.34),
    ]
    plow_s1 = [
        (0.0, 0.62, 9.64), (0.74, 0.62, 9.24), (1.38, 0.62, 8.48), (1.46, 0.62, 7.96),
        (-1.46, 0.62, 7.96), (-1.38, 0.62, 8.48), (-0.74, 0.62, 9.24),
    ]
    plow_s2 = [
        (0.0, 1.04, 9.48), (0.76, 1.04, 9.10), (1.40, 1.04, 8.40), (1.46, 1.04, 7.92),
        (-1.46, 1.04, 7.92), (-1.40, 1.04, 8.40), (-0.76, 1.04, 9.10),
    ]
    add_loft('snowplow_blade', [plow_s0, plow_s1, plow_s2], closed_ring=True, cap_start=True, cap_end=True, material=graphite, parent=chassis, smooth=True, smooth_angle_deg=44.0)
    # Flush glacier-white split nose coupler hatch seam + tucked Scharfenberg coupler
    add_box('coupler_hatch', (0.76, 0.34, 0.12), (0, 0.96, 9.46), rot=(-0.22, 0, 0), material=alu, parent=chassis, bevel=0.020)
    add_cylinder('scharfenberg_head', 0.10, 0.22, (0, 0.92, 9.58), rot=(math.pi * 0.5, 0, 0), segments=12, material=steel, parent=chassis, bevel=0.010)

    # 7. Clean Continuous Aerodynamic Roof Shroud hiding HVAC bays + Modern Single-Arm High-Speed Pantograph
    add_box('roof_shroud', (2.38, 0.22, 13.4), (0, 3.53, -1.65), material=graphite, parent=chassis, bevel=0.070, bevel_segments=2)
    add_box('roof_shroud_alu_trim', (2.42, 0.042, 13.2), (0, 3.44, -1.65), material=alu, parent=chassis, bevel=0.008)
    for fz in (-0.6, 1.4, 3.2):
        add_box(f'roof_grille_{fz:+.1f}', (1.38, 0.045, 1.22), (0, 3.65, fz), material=steel, parent=chassis, bevel=0.010)

    bus_pts = [(0.54, 3.76, -7.2), (0.54, 3.76, -4.4), (0.42, 3.84, -3.5)]
    add_tube('hv_busbar', bus_pts, radius=0.015, radial_segments=6, material=mats['ext_copper'], parent=chassis)
    for bz in (-7.0, -5.6, -4.5):
        add_lathe(
            f'bus_ins_{bz:+.1f}',
            [(0.042, 0.0), (0.064, 0.04), (0.034, 0.08), (0.064, 0.12), (0.034, 0.16), (0.052, 0.19)],
            segments=10, pos=(0.54, 3.60, bz), material=ceramic, parent=chassis
        )

    # Modern Single-Arm High-Speed Pantograph Assembly (`pantograph` node)
    pz = -4.35
    add_box('panto_subframe', (1.20, 0.075, 1.68), (0, 3.88, pz), material=steel, parent=pantograph, bevel=0.010)
    ins_prof = [
        (0.068, 0.0), (0.096, 0.04), (0.052, 0.08), (0.092, 0.12),
        (0.048, 0.16), (0.086, 0.20), (0.072, 0.24)
    ]
    for ix, iz in ((-0.46, pz - 0.66), (0.46, pz - 0.66), (0.0, pz + 0.66)):
        add_lathe(f'panto_ins_{ix:+.2f}_{iz:+.2f}', ins_prof, segments=12, pos=(ix, 3.64, iz), material=ceramic, parent=pantograph)

    elbow_y, elbow_z = 4.74, pz - 1.16
    head_y, head_z = 5.52, pz + 0.10
    add_tube('panto_lower_single_arm', [(0.0, 3.94, pz + 0.42), (0.0, elbow_y, elbow_z)], radii=[0.042, 0.032], radial_segments=8, material=alu, parent=pantograph)
    for sx in (-0.28, 0.28):
        add_tube(f'panto_hi_arm_{sx:+.2f}', [(sx * 0.22, elbow_y, elbow_z), (sx, head_y - 0.08, head_z)], radius=0.018, radial_segments=7, material=alu, parent=pantograph)
    add_tube('panto_balance_rod', [(0.16, 3.94, pz + 0.26), (0.16, elbow_y + 0.04, elbow_z + 0.10)], radius=0.012, radial_segments=6, material=steel, parent=pantograph)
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

    export_glb(os.path.join(out_dir, 'train', 'locomotive.glb'))


def build_coach_shell(out_dir, filename, has_skylight=True, is_tail=False):
    """
    Build a Contemporary Swiss / Nordic 18.0m Panoramic Express Coach GLB preserving EXACT cutaway nodes:
      `roof`, `wall_left`, `wall_right`, `window_left`, `window_right`,
      `floor_chassis`, `bogies` (`wheel_axle_0..3`), `end_bulkheads`, `gangway_bellows`

    Exterior:
      - Glacier-white & brushed-satin aluminum composite skins + matte-graphite continuous window ribbon
      - Curved upper panoramic cant-rail glazing (lounge & tail) + subtle Swiss signal-red accent pinstripe
      - Modern flush sliding plug doors with dark tinted glazing, brushed-aluminum frame & illuminated door-ready LED strip

    Interior (STRICTLY 100% NON-WOOD):
      - Smooth contoured matte architectural mineral-composite lower walls with anodized reveal channels
      - Flush brushed-aluminum window sill trim with subtle warm 3000K recessed indirect light strip
      - Slim matte-black panoramic window mullions
      - Micro-ribbed Kvadrat wool-felt acoustic wall baffles between windows & on end bulkheads
      - Micro-perforated acoustic aluminum ceiling panels with continuous recessed warm linear LED coves
      - Frosted-glass & brushed-aluminum cantilevered overhead luggage racks with slim anodized retainer rails
      - Dark speckled acoustic quartz-terrazzo flooring with brushed-aluminum aisle edge strips & floor pathway LED dots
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
    alu_ext = mats['ext_ivory']
    swiss_red = mats['ext_swiss_red']
    trim_alu = mats['theme_brass']
    mineral_wall = mats['theme_wainscot']
    mineral_sill = mats['theme_wood']
    terrazzo_floor = mats['theme_floor']
    acoustic_wool = mats['theme_acoustic_panel']
    perf_ceiling = mats['theme_ceiling']
    glass = mats['glass_window']
    sky_glass = mats['glass_skylight']
    frosted = mats['frosted_glass']
    cove_led = mats['cove_led_warm']
    floor_led = mats['floor_led_dot']
    door_led = mats['door_ready_led']
    taillamp = mats['taillamp_lens']

    # 1. Modern Air-Suspension Bogies & Flush Aerodynamic Underframe
    build_modern_air_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))
    build_aero_underframe(mats, floor_chassis, CAR_LENGTH)

    # Dark speckled acoustic quartz-terrazzo interior floor slab (strictly solid opaque to block downward light leak)
    add_box('interior_terrazzo_floor', (CAR_WIDTH - 0.16, 0.08, CAR_LENGTH - 0.24), (0, FLOOR_Y - 0.04, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.0)
    # Brushed-aluminum aisle edge strips + subtle floor-level warm pathway guidance LED dots!
    for s in (-1, 1):
        add_box(f'aisle_alu_strip_{s:+.0f}', (0.026, 0.008, CAR_LENGTH - 2.6), (s * 0.48, FLOOR_Y + 0.004, 0), material=trim_alu, parent=floor_chassis, bevel=0.001)
        for dot_z in (-6.4, -4.8, -3.2, -1.6, 0.0, 1.6, 3.2, 4.8, 6.4):
            add_box(f'aisle_led_dot_{s:+.0f}_{dot_z:+.1f}', (0.014, 0.006, 0.065), (s * 0.48, FLOOR_Y + 0.009, dot_z), material=floor_led, parent=floor_chassis, bevel=0.001)

    # Streamlined Articulated Inter-Car Gangway Bellows
    build_articulated_gangway(mats, gangway_bellows, CAR_HALF_L - 0.02, 'front')
    if not is_tail:
        build_articulated_gangway(mats, gangway_bellows, -(CAR_HALF_L - 0.02), 'rear')

    # 2. Split Cutaway Side Walls (`wall_left`, `wall_right`) & Panoramic Windows (`window_left`, `window_right`)
    bay_centers = [-6.4, -3.2, 0.0, 3.2, 6.4]
    win_w, win_h = 2.74, 1.18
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
        # Glacier-White Aluminum Composite Outer Wall Skin
        add_wall_with_openings(
            f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
            pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
            material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
        )

        # ---- EXTERIOR SWISS / NORDIC CONTINUOUS PANORAMIC LIVERY ----
        # Brushed-aluminum lower composite panel + crisp understated Swiss signal-red accent stripe
        add_box(f'ext_alu_skirt_{side_s:+.0f}', (0.026, 0.34, CAR_LENGTH - 0.08), (outer_x + side_s * 0.036, 1.28, 0), material=alu_ext, parent=w_node, bevel=0.005)
        add_box(f'ext_swiss_red_line_{side_s:+.0f}', (0.032, 0.052, CAR_LENGTH - 0.06), (outer_x + side_s * 0.038, 1.54, 0), material=swiss_red, parent=w_node, bevel=0.004)
        # Continuous deep matte-black panoramic window ribbon band (sill & cant-rail frit strips)
        add_box(f'ext_ribbon_sill_{side_s:+.0f}', (0.026, 0.062, CAR_LENGTH - 1.32), (outer_x + side_s * 0.036, 1.83, 0), material=graphite, parent=w_node, bevel=0.004)
        add_box(f'ext_ribbon_head_{side_s:+.0f}', (0.026, 0.068, CAR_LENGTH - 1.32), (outer_x + side_s * 0.036, 3.06, 0), material=graphite, parent=w_node, bevel=0.004)

        # ---- 100% NON-WOOD INTERIOR ARCHITECTURAL CLADDING ----
        # Smooth contoured matte mineral-composite lower wall (Corian-style)
        add_box(f'int_mineral_lower_{side_s:+.0f}', (0.048, 0.76, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=mineral_wall, parent=w_node, bevel=0.006)
        # Recessed dark-anodized architectural baseboard shadow gap
        add_box(f'int_baseboard_{side_s:+.0f}', (0.056, 0.082, CAR_LENGTH - 0.34), (inner_x - side_s * 0.010, 1.122, 0), material=graphite, parent=w_node, bevel=0.004)
        # Crisp horizontal recessed anodized-aluminum reveal channel across mid-dado
        add_box(f'int_dado_reveal_{side_s:+.0f}', (0.018, 0.022, CAR_LENGTH - 0.44), (inner_x - side_s * 0.024, 1.50, 0), material=trim_alu, parent=w_node, bevel=0.002)
        # Contoured matte mineral-composite window ledge + flush brushed-aluminum edge trim (y = 1.854)
        add_box(f'int_window_sill_{side_s:+.0f}', (0.158, 0.040, CAR_LENGTH - 0.40), (inner_x - side_s * 0.042, 1.854, 0), material=mineral_sill, parent=w_node, bevel=0.007)
        add_box(f'int_sill_alu_edge_{side_s:+.0f}', (0.018, 0.042, CAR_LENGTH - 0.40), (inner_x - side_s * 0.116, 1.854, 0), material=trim_alu, parent=w_node, bevel=0.003)
        # Subtle warm 3000K recessed indirect light strip tucked cleanly below sill overhang (flush, zero z-fight!)
        add_box(f'int_sill_indirect_led_{side_s:+.0f}', (0.016, 0.012, CAR_LENGTH - 2.8), (inner_x - side_s * 0.086, 1.826, 0), material=cove_led, parent=w_node, bevel=0.002)

        # Interior matte mineral-composite upper header cove + continuous recessed warm linear LED strip
        add_box(f'int_header_frieze_{side_s:+.0f}', (0.056, 0.19, CAR_LENGTH - 0.36), (inner_x, 3.13, 0), material=mineral_wall, parent=w_node, bevel=0.005)
        add_box(f'int_upper_cove_led_{side_s:+.0f}', (0.026, 0.020, CAR_LENGTH - 2.2), (inner_x - side_s * 0.048, 3.046, 0), material=cove_led, parent=w_node, bevel=0.002)

        # Architectural Frosted-Glass & Brushed-Aluminum Overhead Luggage Racks with slim anodized retainer rail!
        add_box(f'luggage_glass_shelf_{side_s:+.0f}', (0.28, 0.014, CAR_LENGTH - 2.6), (inner_x - side_s * 0.19, 2.975, 0), material=frosted, parent=w_node, bevel=0.002)
        add_box(f'luggage_retainer_rail_{side_s:+.0f}', (0.020, 0.026, CAR_LENGTH - 2.6), (inner_x - side_s * 0.325, 2.990, 0), material=trim_alu, parent=w_node, bevel=0.003)
        add_box(f'luggage_wall_channel_{side_s:+.0f}', (0.022, 0.032, CAR_LENGTH - 2.6), (inner_x - side_s * 0.056, 2.975, 0), material=trim_alu, parent=w_node, bevel=0.003)

        # Between-window piers: Exterior continuous dark ribbon mullions + Interior Kvadrat micro-ribbed acoustic wool-felt baffles!
        for p_z in (-7.78, -4.8, -1.6, 1.6, 4.8, 7.78):
            add_box(f'ext_ribbon_mullion_{side_s:+.0f}_{p_z:+.2f}', (0.034, win_h + 0.12, 0.44), (outer_x + side_s * 0.034, win_cy, p_z), material=graphite, parent=w_node, bevel=0.004)
            # Matte mineral-composite structural pier backing
            add_box(f'int_pilaster_base_{side_s:+.0f}_{p_z:+.2f}', (0.048, 1.20, 0.28), (inner_x - side_s * 0.008, win_cy, p_z), material=mineral_wall, parent=w_node, bevel=0.006)
            # Kvadrat wool-felt acoustic wall baffle cassette framed by slim anodized trim
            add_box(f'int_acoustic_baffle_{side_s:+.0f}_{p_z:+.2f}', (0.026, 1.12, 0.22), (inner_x - side_s * 0.038, win_cy, p_z), material=acoustic_wool, parent=w_node, bevel=0.005)
            # 3 crisp micro-ribbed acoustic felt flutes
            for rb_off in (-0.068, 0.0, 0.068):
                add_box(f'int_acoustic_rib_{side_s:+.0f}_{p_z:+.2f}_{rb_off:+.2f}', (0.014, 1.08, 0.024), (inner_x - side_s * 0.054, win_cy, p_z + rb_off), material=acoustic_wool, parent=w_node, bevel=0.003)
            # Cantilevered brushed-aluminum overhead luggage rack bracket at each pier
            if abs(p_z) < 7.0:
                add_box(f'luggage_bracket_{side_s:+.0f}_{p_z:+.2f}', (0.28, 0.028, 0.028), (inner_x - side_s * 0.185, 2.956, p_z), material=trim_alu, parent=w_node, bevel=0.003)

        # Flush Dark Ceramic-Frit Panoramic Windows + Slim Matte-Black Interior Mullions + Slim Aluminum Sunshade Pelmets
        for b_i, cz in enumerate(bay_centers):
            add_rounded_frame(
                f'win_ext_frit_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                frame_w=0.042, depth=0.115, corner_r=0.06, corner_seg=4,
                pos=(outer_x - side_s * 0.015, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.004
            )
            # Slim matte-black architectural interior window surround (ZERO wood frame!)
            add_rounded_frame(
                f'win_int_mullion_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                frame_w=0.036, depth=0.036, corner_r=0.06, corner_seg=4,
                pos=(inner_x - side_s * 0.008, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                material=graphite, parent=w_node, bevel=0.004
            )
            # Slim brushed-aluminum motorized sunshade pelmet housing above each window bay
            add_box(
                f'shade_pelmet_{side_s:+.0f}_{b_i}', (0.044, 0.042, win_w + 0.08),
                (inner_x - side_s * 0.066, 3.005, cz), material=trim_alu, parent=w_node, bevel=0.004
            )
            add_rounded_pane(
                f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.055, corner_seg=4,
                pos=(outer_x - side_s * 0.018, win_cy, cz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )

        # Modern Flush Sliding Plug Doors with dark tinted glazing, brushed-aluminum trim & illuminated door-ready status strip!
        for d_i, dz in enumerate(door_zs):
            # Preserve EXACT `vest_door_leaf_` & `pane_vest_door_` node names for runtime sliding animation!
            add_box(f'vest_door_leaf_{side_s:+.0f}_{d_i}', (0.052, 1.80, 0.72), (outer_x - side_s * 0.010, 2.04, dz), material=graphite, parent=w_node, bevel=0.006)
            # Crisp anodized aluminum perimeter portal frame around door opening
            add_rounded_frame(
                f'vest_door_frame_{side_s:+.0f}_{d_i}', inner_w=0.73, inner_h=1.81,
                frame_w=0.026, depth=0.065, corner_r=0.035, corner_seg=3,
                pos=(outer_x + side_s * 0.010, 2.04, dz), rot=(0, math.pi * 0.5, 0),
                material=alu_ext, parent=w_node, bevel=0.003
            )
            add_rounded_pane(
                f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.40, 0.88, corner_r=0.045, corner_seg=3,
                pos=(outer_x + side_s * 0.018, 2.40, dz),
                rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                material=glass, parent=win_node
            )
            # Subtle illuminated door-ready status LED strip + anodized boarding button bezel
            add_box(f'vest_status_led_{side_s:+.0f}_{d_i}', (0.016, 0.018, 0.52), (outer_x + side_s * 0.028, 2.98, dz), material=door_led, parent=w_node, bevel=0.002)
            add_cylinder(f'vest_btn_{side_s:+.0f}_{d_i}', 0.028, 0.014, (outer_x + side_s * 0.022, 1.72, dz + 0.25), rot=(0, 0, math.pi * 0.5), segments=12, material=alu_ext, parent=w_node)

    # 3. Sleek Aerodynamic Roof (`roof` node — Glacier Express Panoramic Cant-Rail Skylight vs Perforated Acoustic Vault)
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
        add_loft('roof_cap_front', cap_f, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)
        if not is_tail:
            cap_r = [roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.04, 0.44, 3.20, 14), roof_arch_ring(-7.1, CAR_HALF_W, 0.48, 3.20, 14)]
            add_loft('roof_cap_rear', cap_r, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)
        else:
            cap_t = [roof_arch_ring(-CAR_HALF_L + 0.04, CAR_HALF_W - 0.04, 0.44, 3.20, 14), roof_arch_ring(-8.35, CAR_HALF_W, 0.48, 3.20, 14)]
            add_loft('roof_cap_stern', cap_t, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)

        dome_z0 = -8.35 if is_tail else -7.1
        dome_z1 = 7.1

        n_arc = 18
        arc_s0, arc_s1 = [], []
        for i in range(n_arc + 1):
            a = 0.08 * math.pi + (i / n_arc) * (0.84 * math.pi)
            x = math.cos(a) * (CAR_HALF_W - 0.05)
            y = 3.20 + math.sin(a) * 0.46
            arc_s0.append((x, y, dome_z0))
            arc_s1.append((x, y, dome_z1))
        add_loft('pane_skylight_dome', [arc_s0, arc_s1], closed_ring=False, cap_start=False, cap_end=False, material=sky_glass, parent=roof, smooth=True, smooth_angle_deg=180.0)

        # Sleek dark-anodized architectural structural cant-rail arches (Glacier Express Excellence Class)
        rib_zs = [-7.78, -4.8, -1.6, 1.6, 4.8, 7.1] if is_tail else [-7.1, -4.8, -1.6, 1.6, 4.8, 7.1]
        for rz in rib_zs:
            rib_pts = []
            for i in range(15):
                a = 0.04 * math.pi + (i / 14.0) * (0.92 * math.pi)
                rib_pts.append((math.cos(a) * (CAR_HALF_W - 0.05), 3.20 + math.sin(a) * 0.47, rz))
            add_tube(f'skylight_rib_dark_{rz:+.2f}', rib_pts, radius=0.032, radial_segments=7, material=graphite, parent=roof)

        for s in (-1, 1):
            add_box(f'roof_cantrail_{s:+.0f}', (0.14, 0.13, dome_z1 - dome_z0 + 0.1), (s * (CAR_HALF_W - 0.08), 3.25, (dome_z0 + dome_z1) * 0.5), material=graphite, parent=roof, bevel=0.012)
        # Micro-perforated acoustic aluminum central ceiling cove spine with twin continuous warm 3000K linear LEDs!
        add_box('roof_center_spine', (0.48, 0.095, dome_z1 - dome_z0 + 0.2), (0, 3.64, (dome_z0 + dome_z1) * 0.5), material=perf_ceiling, parent=roof, bevel=0.016)
        for lx in (-0.25, 0.25):
            add_box(f'roof_spine_cove_led_{lx:+.2f}', (0.022, 0.020, dome_z1 - dome_z0 - 0.4), (lx, 3.605, (dome_z0 + dome_z1) * 0.5), material=cove_led, parent=roof, bevel=0.002)
            add_box(f'roof_spine_alu_trim_{lx:+.2f}', (0.016, 0.032, dome_z1 - dome_z0 + 0.1), (lx + math.copysign(0.014, lx), 3.635, (dome_z0 + dome_z1) * 0.5), material=trim_alu, parent=roof, bevel=0.002)
    else:
        # Bistro Coach: sleek aerodynamic glacier-white roof + matte-graphite HVAC shroud + perforated acoustic aluminum ceiling cove!
        main_roof_secs = [
            roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.03, 0.34, 3.20, 16),
            roof_arch_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.20, 16),
            roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.03, 0.34, 3.20, 16),
        ]
        add_loft('cafe_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)
        add_box('cafe_hvac_shroud', (1.94, 0.18, 12.6), (0, 3.55, 0), material=graphite, parent=roof, bevel=0.05, bevel_segments=2)
        add_box('cafe_ceiling_perf', (2.68, 0.055, CAR_LENGTH - 0.5), (0, 3.22, 0), material=perf_ceiling, parent=roof, bevel=0.012)
        for lx in (-0.54, 0.54):
            add_box(f'cafe_ceiling_cove_{lx:+.2f}', (0.032, 0.018, CAR_LENGTH - 2.4), (lx, 3.19, 0), material=cove_led, parent=roof, bevel=0.002)
            add_box(f'cafe_ceiling_rail_{lx:+.2f}', (0.020, 0.024, CAR_LENGTH - 2.2), (lx + math.copysign(0.028, lx), 3.195, 0), material=trim_alu, parent=roof, bevel=0.002)

    # 4. End Bulkheads (Exterior Glacier-White Composite + Interior Mineral-Composite & Kvadrat Acoustic Felt Baffles — ZERO WOOD!)
    def add_bulkhead_at(z_pos, tag):
        z_dir = 1.0 if z_pos > 0 else -1.0
        ext_z = z_pos + z_dir * 0.07
        int_z = z_pos - z_dir * 0.03
        add_box(f'bh_ext_l_{tag}', (1.02, 2.22, 0.08), (0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_r_{tag}', (1.02, 2.22, 0.08), (-0.99, 2.18, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)
        add_box(f'bh_ext_hdr_{tag}', (1.20, 0.38, 0.08), (0, 3.09, ext_z), material=hull_white, parent=end_bulkheads, bevel=0.014)

        # Interior matte mineral-composite bulkhead panels + recessed Kvadrat wool-felt acoustic cassettes
        add_box(f'bh_panel_l_{tag}', (0.94, 2.16, 0.06), (0.95, 2.17, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_panel_r_{tag}', (0.94, 2.16, 0.06), (-0.95, 2.17, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box(f'bh_header_{tag}', (1.12, 0.34, 0.06), (0, 3.08, int_z), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        for side_s in (-1, 1):
            add_box(f'bh_acoustic_panel_{tag}_{side_s:+.0f}', (0.76, 1.88, 0.026), (side_s * 0.94, 2.15, int_z - z_dir * 0.038), material=acoustic_wool, parent=end_bulkheads, bevel=0.005)
            add_box(f'bh_alu_reveal_{tag}_{side_s:+.0f}', (0.78, 0.022, 0.022), (side_s * 0.94, 1.50, int_z - z_dir * 0.044), material=trim_alu, parent=end_bulkheads, bevel=0.002)
        # Sleek brushed-aluminum automatic glass vestibule door frame
        add_rounded_frame(
            f'bh_door_frame_{tag}', inner_w=0.92, inner_h=1.96, frame_w=0.042, depth=0.16,
            corner_r=0.05, corner_seg=3, pos=(0, 2.06, z_pos), material=trim_alu, parent=end_bulkheads, bevel=0.004
        )

    add_bulkhead_at(CAR_HALF_L - 0.12, 'front')
    if not is_tail:
        add_bulkhead_at(-(CAR_HALF_L - 0.12), 'rear')
    else:
        # Sweeping Contemporary Panoramic Rear Observation Lounge Stern (-Z)
        # Curved brushed-aluminum mullions, wraparound rear glass, matte mineral-composite apron, Swiss crimson LED tailbar!
        sz = -CAR_HALF_L + 0.08
        add_box('stern_apron_ext', (CAR_WIDTH - 0.08, 0.80, 0.18), (0, 1.48, sz), material=hull_white, parent=end_bulkheads, bevel=0.03)
        add_box('stern_alu_band', (CAR_WIDTH - 0.04, 0.34, 0.20), (0, 1.28, sz - 0.01), material=alu_ext, parent=end_bulkheads, bevel=0.012)
        add_box('stern_swiss_red_line', (CAR_WIDTH - 0.02, 0.052, 0.21), (0, 1.54, sz - 0.01), material=swiss_red, parent=end_bulkheads, bevel=0.005)
        add_box('stern_int_mineral', (CAR_WIDTH - 0.24, 0.78, 0.08), (0, 1.47, sz + 0.10), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box('stern_int_sill_alu', (CAR_WIDTH - 0.26, 0.036, 0.14), (0, 1.854, sz + 0.12), material=trim_alu, parent=end_bulkheads, bevel=0.005)
        add_box('stern_header', (CAR_WIDTH - 0.12, 0.26, 0.18), (0, 3.13, sz), material=graphite, parent=end_bulkheads, bevel=0.025)
        # Outer dark ceramic-frit panoramic surround + inner curved brushed-aluminum panoramic mullions!
        add_rounded_frame(
            'stern_win_frame_ext', inner_w=2.56, inner_h=1.20, frame_w=0.065, depth=0.14,
            corner_r=0.16, corner_seg=5, pos=(0, 2.46, sz - 0.01), material=graphite, parent=end_bulkheads, bevel=0.006
        )
        add_rounded_frame(
            'stern_win_frame_alu', inner_w=2.54, inner_h=1.18, frame_w=0.040, depth=0.06,
            corner_r=0.16, corner_seg=5, pos=(0, 2.46, sz + 0.08), material=trim_alu, parent=end_bulkheads, bevel=0.005
        )
        # Curved brushed-aluminum corner mullions tucked cleanly into stern frame & header (zero protruding tips!)
        for sx in (-1, 1):
            m_pts = [
                (sx * 1.29, 1.88, sz + 0.10),
                (sx * 1.32, 2.46, sz + 0.09),
                (sx * 1.28, 3.00, sz + 0.09),
                (sx * 1.18, 3.09, sz + 0.09),
            ]
            add_tube(f'stern_curved_mullion_{sx:+.0f}', m_pts, radius=0.022, radial_segments=8, material=trim_alu, parent=end_bulkheads)

        add_rounded_pane(
            'pane_stern_glass', 2.56, 1.20, corner_r=0.14, corner_seg=5,
            pos=(0, 2.46, sz), rot=(0, math.pi, 0), material=glass, parent=end_bulkheads
        )
        # Sleek contemporary Swiss horizontal crimson LED tail lightbar + upper marker bar
        add_box('tail_led_housing', (2.38, 0.12, 0.08), (0, 1.72, sz - 0.10), material=graphite, parent=end_bulkheads, bevel=0.010)
        add_box('tail_led_bar', (2.24, 0.048, 0.04), (0, 1.72, sz - 0.14), material=taillamp, parent=end_bulkheads, bevel=0.005)
        add_box('tail_top_led', (0.50, 0.042, 0.04), (0, 3.16, sz - 0.11), material=taillamp, parent=end_bulkheads, bevel=0.004)

    export_glb(os.path.join(out_dir, 'train', filename))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_locomotive(out_dir)
    build_coach_shell(out_dir, 'coach-lounge.glb', has_skylight=True, is_tail=False)
    build_coach_shell(out_dir, 'coach-cafe.glb', has_skylight=False, is_tail=False)
    build_coach_shell(out_dir, 'coach-tail.glb', has_skylight=True, is_tail=True)


if __name__ == '__main__':
    main()
