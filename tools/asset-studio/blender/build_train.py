"""
Chill Window 2.0 — Blender 5.3.0 Authentic SBB Giruno (RABe 501) & SBB EC Apm Panorama Foundry (`build_train.py`)

Faithfully modeled from real SBB RABe 501 Giruno, SBB IC2000 Speisewagen, and SBB EC Apm Panorama photographs:
  - public/models/train/locomotive.glb    (SBB Giruno aerodynamic power car: red roof-to-nose smile, white body, angled LED headlamps, Swiss cross)
  - public/models/train/coach-lounge.glb  (SBB Giruno 1st Class Saloon: full-height red plug doors, red cant stripe, 2+1 raised plinths, frosted luggage racks, perforated acoustic ceiling)
  - public/models/train/coach-cafe.glb    (SBB Giruno Bistro / IC2000 Speisewagen shell: full-height red plug doors, red cant stripe, dual indirect dining coves)
  - public/models/train/coach-tail.glb    (SBB EC Apm Panorama coach: deeply curved side-to-roof panoramic dome glass arches with slim graphite ribs, central aluminum spine with downlights, curved stern panorama window)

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
    """Sculpted Stadler SMILE / SBB Giruno high-speed air-suspension bogies with spinning `wheel_axle_0..3`."""
    bogies_group = make_group('bogies', (0, 0, 0), parent=parent)
    steel = mats['ext_dark_steel']
    w_steel = mats['ext_wheel_steel']
    alu = mats['ext_ivory']
    iron = mats['cast_iron']
    rubber = mats['ext_rubber']

    air_bellows_prof = [
        (0.001, 0.0), (0.145, 0.0), (0.160, 0.03), (0.175, 0.09),
        (0.155, 0.14), (0.175, 0.19), (0.158, 0.24), (0.145, 0.26), (0.001, 0.26),
    ]

    axle_idx = 0
    for b_idx, bz in enumerate(bogie_zs):
        b_node = make_group(f'bogie_{b_idx}', (0, 0, bz), parent=bogies_group)

        add_box(f'bolster_{b_idx}', (2.04, 0.22, 0.58), (0, 0.68, 0), material=steel, parent=b_node, bevel=0.020)
        add_cylinder(f'kingpin_{b_idx}', 0.22, 0.14, (0, 0.84, 0), segments=14, material=iron, parent=b_node)

        for sx in (-0.42, 0.42):
            add_box(f'tiebar_{b_idx}_{sx:+.1f}', (0.065, 0.075, 2.22), (sx, 0.56, 0), material=steel, parent=b_node, bevel=0.008)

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

            add_lathe(
                f'air_bellows_{b_idx}_{side_s:+.0f}', air_bellows_prof, segments=14,
                pos=(fx, 0.52, 0.0), material=rubber, parent=b_node, smooth=True, smooth_angle_deg=55.0
            )
            add_cylinder(f'air_cap_t_{b_idx}_{side_s:+.0f}', 0.165, 0.028, (fx, 0.79, 0.0), segments=14, material=alu, parent=b_node)
            add_cylinder(f'air_cap_b_{b_idx}_{side_s:+.0f}', 0.165, 0.028, (fx, 0.51, 0.0), segments=14, material=iron, parent=b_node)

            add_tube(
                f'damper_{b_idx}_{side_s:+.0f}',
                [(fx + side_s * 0.085, 0.65, -0.34), (fx + side_s * 0.085, 0.75, 0.36)],
                radius=0.028, radial_segments=7, material=iron, parent=b_node
            )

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
    """Streamlined SBB Giruno black articulated inter-car gangway bellows."""
    rubber = mats['ext_rubber']
    graphite = mats['ext_slate_dark']
    n_ribs = 4
    z_dir = 1.0 if z_pos > 0 else -1.0
    for i in range(n_ribs):
        rz = z_pos + z_dir * (0.06 + i * 0.10)
        w = 1.88 if i % 2 == 0 else 1.78
        h = 2.46 if i % 2 == 0 else 2.38
        add_rounded_frame(
            f'bellows_rib_{tag}_{i}', inner_w=w - 0.24, inner_h=h - 0.24,
            frame_w=0.13, depth=0.082, corner_r=0.22, corner_seg=4,
            pos=(0, 2.26, rz), material=rubber, parent=parent, bevel=0.006
        )
    add_box(f'bellows_core_{tag}', (1.54, 2.16, 0.44), (0, 2.24, z_pos + z_dir * 0.22), material=rubber, parent=parent, bevel=0.0)
    add_rounded_frame(
        f'bellows_face_{tag}', inner_w=1.50, inner_h=2.12,
        frame_w=0.12, depth=0.04, corner_r=0.20, corner_seg=4,
        pos=(0, 2.26, z_pos + z_dir * 0.43), material=graphite, parent=parent, bevel=0.005
    )


def build_aero_underframe(mats, parent, length_m):
    """Full dark-charcoal SBB Giruno underbody fairing skirts & technical belly bay."""
    steel = mats['ext_dark_steel']
    graphite = mats['ext_slate_dark']

    add_box('solebar_frame', (CAR_WIDTH - 0.10, 0.22, length_m - 0.14), (0, 0.94, 0), material=steel, parent=parent, bevel=0.016)

    center_span = max(4.0, length_m - 9.2)
    for s in (-1, 1):
        add_box(f'aero_skirt_center_{s:+.0f}', (0.09, 0.56, center_span), (s * (CAR_HALF_W - 0.07), 0.74, 0), rot=(0, 0, s * -0.10), material=graphite, parent=parent, bevel=0.016)
        add_box(f'aero_skirt_sill_{s:+.0f}', (0.082, 0.30, length_m - 0.10), (s * (CAR_HALF_W - 0.042), 0.98, 0), material=graphite, parent=parent, bevel=0.012)

    add_box('underbody_belly_pan', (2.38, 0.36, center_span - 0.25), (0, 0.66, 0), material=steel, parent=parent, bevel=0.025)


def _giruno_cross_section(z, half_w, y_bot, y_belt, y_shoulder, y_roof, prow_curve=0.0, taper_top=1.0):
    """
    16-point closed aerodynamic cross-section ring matching real SBB RABe 501 Giruno (`01-ext-giruno-rabe501.jpg`).
    Strictly monotonic Y progression from y_bot -> y_belt -> y_shoulder -> y_roof with planar Z sections
    on the bullet nose so the white lower chin forms a silky-smooth rounded ellipsoid dome with ZERO pinch crease!
    """
    w_bot = half_w * (0.92 - 0.14 * prow_curve)
    w_mid = half_w
    w_sh = half_w * (0.97 - 0.06 * prow_curve)
    w_cant = half_w * (0.87 * taper_top)
    w_crown = half_w * (0.56 * taper_top)

    dy_low = max(0.02, y_belt - y_bot)
    dy_mid = max(0.02, y_shoulder - y_belt)
    dy_top = max(0.02, y_roof - y_shoulder)

    y_ch1 = y_bot + dy_low * 0.08
    y_ch2 = y_bot + dy_low * 0.28
    y_ch3 = y_bot + dy_low * 0.64
    y_sh_lo = y_belt + dy_mid * 0.80
    y_cant_y = y_shoulder + dy_top * 0.34
    y_crown_y = y_roof - dy_top * 0.14

    return [
        (0.0, y_bot, z),
        (w_bot * 0.50, y_ch1, z),
        (w_bot * 0.88, y_ch2, z),
        (w_mid, y_ch3, z),
        (w_mid + 0.008 * (1.0 - prow_curve), y_belt, z),
        (w_sh, y_sh_lo, z),
        (w_cant, y_cant_y, z),
        (w_crown, y_crown_y, z),
        (0.0, y_roof, z),
        (-w_crown, y_crown_y, z),
        (-w_cant, y_cant_y, z),
        (-w_sh, y_sh_lo, z),
        (-(w_mid + 0.008 * (1.0 - prow_curve)), y_belt, z),
        (-w_mid, y_ch3, z),
        (-w_bot * 0.88, y_ch2, z),
        (-w_bot * 0.50, y_ch1, z),
    ]


def build_locomotive(out_dir):
    """
    Build `public/models/train/locomotive.glb` matching `01-ext-giruno-rabe501.jpg`:
      - Crisp glacier-white aerodynamic body, jet-black recessed window band, dark charcoal roof & underbody skirt
      - Iconic SBB Signal Red (#DF001B) upper roof-edge cant stripe curving smoothly down both sides
        of the black wraparound windshield and meeting across the front prow in the iconic red smile nose!
      - Crisp white Swiss cross emblem centered on the red nose prow above the white lower chin
      - Sharp angled trapezoidal recessed LED headlamp clusters flanking the red nose fascia
      - Modern single-arm high-speed pantograph & dark recessed HVAC roof bays
    """
    reset_scene()
    mats = get_foundry_materials()

    root = make_group('LocomotiveRoot', (0, 0, 0))
    chassis = make_group('chassis', (0, 0, 0), parent=root)
    pantograph = make_group('pantograph', (0, 0, 0), parent=root)

    build_modern_air_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))
    build_aero_underframe(mats, chassis, 16.8)
    build_articulated_gangway(mats, chassis, -8.52, 'loco_rear')

    hull_white = mats['ext_slate']
    graphite = mats['ext_slate_dark']
    alu = mats['ext_ivory']
    swiss_red = mats['ext_swiss_red']
    swiss_white = mats['ext_swiss_white']
    steel = mats['ext_dark_steel']
    ceramic = mats['ext_ceramic']
    glass = mats['glass_window']
    headlamp = mats['headlamp_lens']
    console_glow = mats['cab_console_glow']

    # 1. Single Continuous Glacier-White SBB Giruno Swept Aerodynamic Fuselage & Bullet Prow
    # Lowered slightly across z=5.5..9.5 upper deck so the sculpted jet-black panoramic windshield canopy
    # and SBB Signal Red smile fascia wrap cleanly over the prow with ZERO white hull bleed-through!
    fuselage_stations = [
        _giruno_cross_section(-8.52, 1.50, 1.04, 1.78, 3.08, 3.48, 0.00, 1.00),
        _giruno_cross_section(-8.36, 1.52, 1.04, 1.78, 3.10, 3.50, 0.00, 1.00),
        _giruno_cross_section(4.65, 1.52, 1.04, 1.78, 3.10, 3.50, 0.00, 1.00),
        _giruno_cross_section(5.45, 1.50, 1.02, 1.74, 2.94, 3.28, 0.08, 0.94),
        _giruno_cross_section(6.30, 1.46, 1.00, 1.66, 2.50, 2.74, 0.20, 0.86),
        _giruno_cross_section(7.15, 1.40, 0.98, 1.56, 2.08, 2.24, 0.36, 0.78),
        _giruno_cross_section(7.95, 1.32, 0.96, 1.48, 1.76, 1.88, 0.52, 0.72),
        _giruno_cross_section(8.55, 1.20, 0.96, 1.42, 1.58, 1.68, 0.64, 0.68),
        _giruno_cross_section(9.00, 1.04, 0.97, 1.36, 1.49, 1.56, 0.74, 0.66),
        _giruno_cross_section(9.35, 0.84, 0.99, 1.30, 1.41, 1.47, 0.82, 0.64),
        _giruno_cross_section(9.60, 0.60, 1.02, 1.24, 1.34, 1.39, 0.89, 0.64),
        _giruno_cross_section(9.76, 0.36, 1.07, 1.20, 1.27, 1.31, 0.95, 0.64),
        _giruno_cross_section(9.84, 0.16, 1.13, 1.18, 1.22, 1.25, 1.00, 0.64),
    ]
    add_loft(
        'loco_main_hull', fuselage_stations, closed_ring=True, cap_start=True, cap_end=True,
        material=hull_white, parent=chassis, smooth=True, smooth_angle_deg=85.0
    )

    # 2. Iconic SBB Giruno Exterior Livery (`01-ext-giruno-rabe501.jpg`):
    #    - Continuous jet-black window/equipment band on rear power car section
    #    - Continuous SBB Signal Red upper roof-edge cant stripe sweeping smoothly down both cheeks
    #      of the jet-black wraparound windshield and joining seamlessly into the bold red smile prow!
    for s in (-1, 1):
        add_box(f'livery_black_window_band_{s:+.0f}', (0.044, 1.08, 11.6), (s * 1.506, 2.48, -2.60), material=graphite, parent=chassis, bevel=0.008)
        for bay_idx, lz in enumerate((-6.2, -3.6, -1.0, 1.4)):
            for sl in range(4):
                sy = 2.22 + sl * 0.14
                add_box(f'slat_{s:+.0f}_{bay_idx}_{sl}', (0.042, 0.020, 2.05), (s * 1.522, sy, lz), rot=(0, 0, s * 0.16), material=steel, parent=chassis, bevel=0.003)

        # Crisp SBB Signal Red upper roof-edge cant stripe (exact y=3.18 alignment with all 15 coaches!)
        add_box(
            f'livery_cant_red_straight_{s:+.0f}', (0.068, 0.185, 13.35),
            (s * 1.455, 3.165, -1.85), rot=(0, 0, s * 0.28),
            material=swiss_red, parent=chassis, bevel=0.008
        )

        # Sweeping SBB Signal Red cheek arch framing the black windshield canopy cleanly down to the nose smile!
        cheek_arc = [
            (s * 1.455, 3.165, 4.78, 0.18),
            (s * 1.442, 3.040, 5.45, 0.19),
            (s * 1.405, 2.740, 6.22, 0.20),
            (s * 1.350, 2.380, 7.02, 0.21),
            (s * 1.275, 2.040, 7.80, 0.22),
            (s * 1.140, 1.760, 8.48, 0.23),
            (s * 0.900, 1.540, 9.02, 0.24),
            (s * 0.540, 1.420, 9.38, 0.24),
        ]
        ribbon_secs = []
        for cx, cy, cz, h_band in cheek_arc:
            inset_x = cx - s * 0.11
            ribbon_secs.append([
                (cx + s * 0.032, cy + h_band * 0.50, cz + 0.03),
                (cx + s * 0.036, cy - h_band * 0.50, cz + 0.05),
                (inset_x, cy - h_band * 0.50, cz - 0.02),
                (inset_x, cy + h_band * 0.50, cz - 0.02),
            ])
        add_loft(
            f'giruno_red_cheek_smile_{s:+.0f}', ribbon_secs, closed_ring=True, cap_start=True, cap_end=True,
            material=swiss_red, parent=chassis, smooth=True, smooth_angle_deg=55.0
        )

        # Small flush trapezoidal black cab side window (`01-ext-giruno-rabe501.jpg`)
        add_box(f'cab_side_frit_{s:+.0f}', (0.048, 0.54, 0.72), (s * 1.498, 2.52, 4.88), rot=(0, s * -0.04, 0), material=graphite, parent=chassis, bevel=0.010)
        add_rounded_pane(
            f'pane_cab_side_{s:+.0f}', 0.52, 0.40, corner_r=0.05, corner_seg=3,
            pos=(s * 1.526, 2.52, 4.88), rot=(0, (math.pi * 0.5 if s > 0 else -math.pi * 0.5) - s * 0.04, 0),
            material=glass, parent=chassis
        )
        add_box(f'cab_door_pull_{s:+.0f}', (0.024, 0.34, 0.036), (s * 1.525, 1.88, 3.95), material=alu, parent=chassis, bevel=0.004)

    # 3. Sculpted Jet-Black Wraparound SBB Giruno Windshield Canopy Mask (smooth arched loft, ZERO white poke-through!)
    #    Spans seamlessly from roof brow (z=4.75, y=3.54) down the raked cockpit hood to the red smile arch (z=8.05, y=1.96)!
    canopy_specs = [
        (4.75, 1.24, 3.30, 3.55, 0.06),
        (5.40, 1.28, 3.06, 3.44, 0.14),
        (6.20, 1.26, 2.66, 3.08, 0.24),
        (7.05, 1.20, 2.26, 2.62, 0.32),
        (7.85, 1.10, 1.94, 2.22, 0.36),
        (8.18, 1.00, 1.84, 2.04, 0.36),
    ]
    canopy_secs = []
    for cz, hw, y_edge, y_top, z_bow in canopy_specs:
        ring = []
        n_u = 10
        for i in range(n_u + 1):
            t = -1.0 + 2.0 * (i / n_u)
            px = t * hw
            arch = math.cos(t * math.pi * 0.5)
            py = y_edge + (y_top - y_edge) * (arch ** 0.75)
            pz = cz + (1.0 - t * t) * z_bow
            ring.append((px, py, pz))
        # Close smoothly underneath inside the lowered hull
        for i in range(n_u, -1, -1):
            t = -1.0 + 2.0 * (i / n_u)
            px = t * (hw * 0.90)
            ring.append((px, y_edge - 0.14, cz + (1.0 - t * t) * (z_bow - 0.10)))
        canopy_secs.append(ring)
    add_loft(
        'giruno_black_windshield_canopy', canopy_secs, closed_ring=True, cap_start=True, cap_end=True,
        material=graphite, parent=chassis, smooth=True, smooth_angle_deg=55.0
    )

    # Flush smoked curved panoramic windshield glass panel gliding cleanly across the upper black canopy!
    glass_specs = [
        (5.65, 1.06, 2.98, 3.34, 0.18),
        (6.45, 1.04, 2.58, 2.94, 0.28),
        (7.25, 0.98, 2.22, 2.54, 0.35),
        (7.88, 0.88, 1.98, 2.24, 0.38),
    ]
    glass_secs = []
    for cz, hw, y_edge, y_top, z_bow in glass_specs:
        row = []
        n_u = 10
        for i in range(n_u + 1):
            t = -1.0 + 2.0 * (i / n_u)
            px = t * hw
            arch = math.cos(t * math.pi * 0.5)
            py = y_edge + (y_top - y_edge) * (arch ** 0.75) + 0.028
            pz = cz + (1.0 - t * t) * z_bow + 0.032
            row.append((px, py, pz))
        glass_secs.append(row)
    add_loft(
        'pane_windshield_main', glass_secs, closed_ring=False, cap_start=False, cap_end=False,
        material=glass, parent=chassis, smooth=True, smooth_angle_deg=180.0
    )
    add_box('wiper_center', (0.024, 0.58, 0.022), (0.0, 2.38, 7.62), rot=(-0.62, 0, 0.24), material=steel, parent=chassis, bevel=0.003)

    # 4. Iconic Bold SBB Signal Red Front Nose Smile Fascia Cap (completely flush with rounded white lower chin!)
    smile_z_specs = [
        (7.85, 1.14, 2.08, 1.84, 0.34),
        (8.35, 1.10, 1.92, 1.65, 0.36),
        (8.85, 0.94, 1.74, 1.48, 0.36),
        (9.20, 0.68, 1.58, 1.38, 0.30),
        (9.38, 0.36, 1.46, 1.32, 0.22),
    ]
    smile_secs = []
    for sz, hw, y_top, y_bot, z_bow in smile_z_specs:
        ring = []
        n_u = 10
        for i in range(n_u + 1):
            t = -1.0 + 2.0 * (i / n_u)
            px = t * hw
            arch = math.cos(t * math.pi * 0.5)
            py = y_bot + (y_top - y_bot) * (0.35 + 0.65 * (arch ** 0.65))
            pz = sz + (1.0 - t * t) * z_bow + 0.025
            ring.append((px, py, pz))
        for i in range(n_u, -1, -1):
            t = -1.0 + 2.0 * (i / n_u)
            px = t * (hw * 0.88)
            pz = sz + (1.0 - t * t) * (z_bow - 0.14)
            ring.append((px, y_bot - 0.08, pz))
        smile_secs.append(ring)
    add_loft(
        'giruno_red_nose_smile_cap', smile_secs, closed_ring=True, cap_start=True, cap_end=True,
        material=swiss_red, parent=chassis, smooth=True, smooth_angle_deg=55.0
    )

    # Crisp Pure-White Swiss Cross Emblem proud on the center of the SBB Signal Red nose fascia!
    emblem_rot = (-0.46, 0, 0)
    add_box('swiss_cross_h', (0.20, 0.056, 0.042), (0, 1.78, 9.21), rot=emblem_rot, material=swiss_white, parent=chassis, bevel=0.004)
    add_box('swiss_cross_v', (0.056, 0.20, 0.042), (0, 1.78, 9.21), rot=emblem_rot, material=swiss_white, parent=chassis, bevel=0.004)

    # 5. Sharp Angled Recessed Dark LED Headlamp Clusters Flanking the Red Nose Smile (`01-ext-giruno-rabe501.jpg`!)
    for s in (-1, 1):
        hx = s * 0.86
        add_box(
            f'led_cluster_housing_{s:+.0f}', (0.44, 0.18, 0.24),
            (hx, 1.66, 8.96), rot=(-0.38, s * 0.44, s * -0.22),
            material=graphite, parent=chassis, bevel=0.018
        )
        add_box(
            f'led_drl_blade_{s:+.0f}', (0.38, 0.032, 0.06),
            (hx + s * 0.04, 1.72, 9.05), rot=(-0.38, s * 0.44, s * -0.22),
            material=headlamp, parent=chassis, bevel=0.004
        )
        add_box(
            f'led_main_proj_{s:+.0f}', (0.24, 0.068, 0.065),
            (hx + s * 0.04, 1.63, 9.08), rot=(-0.36, s * 0.44, s * -0.22),
            material=headlamp, parent=chassis, bevel=0.006
        )

    # Upper roof-brow 3rd LED headlight integrated cleanly into the black windshield canopy
    add_box('top_led_housing', (0.72, 0.12, 0.16), (0, 3.40, 5.75), rot=(-0.48, 0, 0), material=graphite, parent=chassis, bevel=0.014)
    add_box('top_led_bar', (0.48, 0.048, 0.055), (0, 3.41, 5.82), rot=(-0.48, 0, 0), material=headlamp, parent=chassis, bevel=0.005)

    # 6. Sleek White Lower Nose Chin + Flush Dark Snow-Deflector Under-Skirt & Recessed Coupler Panel Seam
    plow_s0 = [
        (0.0, 0.24, 9.66), (0.58, 0.24, 9.42), (1.16, 0.24, 8.86), (1.44, 0.24, 8.00),
        (-1.44, 0.24, 8.00), (-1.16, 0.24, 8.86), (-0.58, 0.24, 9.42),
    ]
    plow_s1 = [
        (0.0, 0.62, 9.62), (0.60, 0.62, 9.38), (1.20, 0.62, 8.80), (1.46, 0.62, 7.96),
        (-1.46, 0.62, 7.96), (-1.20, 0.62, 8.80), (-0.60, 0.62, 9.38),
    ]
    plow_s2 = [
        (0.0, 0.98, 9.48), (0.62, 0.98, 9.24), (1.24, 0.98, 8.68), (1.46, 0.98, 7.92),
        (-1.46, 0.98, 7.92), (-1.24, 0.98, 8.68), (-0.62, 0.98, 9.24),
    ]
    add_loft('snowplow_blade', [plow_s0, plow_s1, plow_s2], closed_ring=True, cap_start=True, cap_end=True, material=graphite, parent=chassis, smooth=True, smooth_angle_deg=55.0)

    # 7. Dark Charcoal Aerodynamic Roof Shroud + Recessed HVAC Bays + Modern Single-Arm Pantograph
    add_box('roof_shroud', (2.38, 0.22, 13.8), (0, 3.53, -1.55), material=graphite, parent=chassis, bevel=0.070, bevel_segments=2)
    add_box('roof_shroud_alu_trim', (2.44, 0.042, 13.6), (0, 3.44, -1.55), material=alu, parent=chassis, bevel=0.008)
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


def _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x):
    """
    Authentic SBB Giruno FULL-HEIGHT SIGNAL RED PLUG DOOR (`#DF001B`) matching `01-ext-giruno-rabe501.jpg`:
      - Preserves EXACT `vest_door_leaf_*` & `pane_vest_door_*` node names for sliding door animation!
      - Tall SBB Signal Red door leaf spanning from underbody skirt to cant stripe (y = 1.14 .. 3.04)
      - Crisp silver-aluminum perimeter portal frame + tall narrow vertical dark door glazing
      - Illuminated green door-ready status bar & brushed-aluminum boarding button bezel
    """
    swiss_red = mats['ext_swiss_red']
    alu_ext = mats['ext_ivory']
    graphite = mats['ext_slate_dark']
    glass = mats['glass_window']
    door_led = mats['door_ready_led']

    # Full-height SBB Signal Red plug door leaf!
    add_box(
        f'vest_door_leaf_{side_s:+.0f}_{d_i}', (0.058, 1.90, 0.84),
        (outer_x + side_s * 0.008, 2.09, dz), material=swiss_red, parent=w_node, bevel=0.006
    )
    # Crisp anodized silver-aluminum perimeter surround framing the red plug door
    add_rounded_frame(
        f'vest_door_frame_{side_s:+.0f}_{d_i}', inner_w=0.85, inner_h=1.91,
        frame_w=0.026, depth=0.068, corner_r=0.032, corner_seg=3,
        pos=(outer_x + side_s * 0.014, 2.09, dz), rot=(0, math.pi * 0.5, 0),
        material=alu_ext, parent=w_node, bevel=0.003
    )
    # Narrow black frit recess + tall vertical dark glazing inside the red plug door leaf (`01-ext-giruno-rabe501.jpg`)
    add_rounded_pane(
        f'pane_vest_door_{side_s:+.0f}_{d_i}', 0.36, 1.14, corner_r=0.04, corner_seg=3,
        pos=(outer_x + side_s * 0.044, 2.38, dz),
        rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
        material=graphite, parent=win_node
    )
    add_box(f'vest_status_led_{side_s:+.0f}_{d_i}', (0.016, 0.018, 0.54), (outer_x + side_s * 0.034, 3.07, dz), material=door_led, parent=w_node, bevel=0.002)
    add_cylinder(f'vest_btn_{side_s:+.0f}_{d_i}', 0.026, 0.016, (outer_x + side_s * 0.036, 1.68, dz + 0.28), rot=(0, 0, math.pi * 0.5), segments=12, material=graphite, parent=w_node)


def build_coach_shell(out_dir, filename, variant='giruno-saloon'):
    """
    Build an Authentic SBB 18.0m Coach GLB preserving EXACT cutaway & door contracts:
      variant = 'giruno-saloon'  -> Car 02 (`coach-lounge.glb`): SBB Giruno 1st Class Saloon (2+1 raised plinths, frosted illuminated luggage racks, perforated acoustic ceiling & dual indirect coves)
      variant = 'bistro'         -> Car 07 (`coach-cafe.glb`):   SBB Giruno Bistro / IC2000 Speisewagen (flat floor, continuous dual indirect dining ceiling coves)
      variant = 'apm-panorama'   -> Car 16 (`coach-tail.glb`):   SBB EC Apm Panorama (deeply curved side-to-roof panoramic dome glass arches, slim graphite ribs, central brushed-aluminum spine with downlights, wraparound stern window)
    """
    reset_scene()
    mats = get_foundry_materials()

    is_tail = (variant == 'apm-panorama')
    is_saloon = (variant == 'giruno-saloon')
    is_bistro = (variant == 'bistro')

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
    clear_glass = mats['glass_clear']
    frosted = mats['frosted_glass']
    cove_led = mats['cove_led_warm']
    floor_led = mats['floor_led_dot']
    taillamp = mats['taillamp_lens']

    # 1. Modern Air-Suspension Bogies & Dark Charcoal Underframe
    build_modern_air_bogies(mats, root, bogie_zs=(-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z))
    build_aero_underframe(mats, floor_chassis, CAR_LENGTH)

    # Dark speckled SBB interior floor slab (strictly solid opaque to block downward light leak)
    add_box('interior_terrazzo_floor', (CAR_WIDTH - 0.16, 0.08, CAR_LENGTH - 0.24), (0, FLOOR_Y - 0.04, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.0)

    if is_saloon:
        # Authentic SBB Giruno 1st Class 2+1 Raised Window Seating Plinths with Brushed-Aluminum Edge Trim (`03-seat-giruno-1st-class.jpg`!)
        plinth_h = 0.065
        # -X side (2 seats side-by-side): x = -1.40 .. -0.22 (width 1.18m)
        add_box('plinth_2seat_right', (1.18, plinth_h, 14.8), (-0.81, FLOOR_Y + plinth_h * 0.5, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.004)
        add_box('plinth_edge_alu_right', (0.026, plinth_h + 0.008, 14.82), (-0.215, FLOOR_Y + plinth_h * 0.5 + 0.002, 0), material=trim_alu, parent=floor_chassis, bevel=0.003)
        # +X side (1 wide solo 1st-class seat): x = +0.58 .. +1.40 (width 0.82m)
        add_box('plinth_1seat_left', (0.82, plinth_h, 14.8), (0.99, FLOOR_Y + plinth_h * 0.5, 0), material=terrazzo_floor, parent=floor_chassis, bevel=0.004)
        add_box('plinth_edge_alu_left', (0.026, plinth_h + 0.008, 14.82), (0.575, FLOOR_Y + plinth_h * 0.5 + 0.002, 0), material=trim_alu, parent=floor_chassis, bevel=0.003)
        # Subtle floor pathway LED dots along the brushed aluminum plinth steps
        for step_x in (-0.19, 0.55):
            for dot_z in (-6.4, -4.8, -3.2, -1.6, 0.0, 1.6, 3.2, 4.8, 6.4):
                add_box(f'aisle_led_dot_{step_x:+.2f}_{dot_z:+.1f}', (0.012, 0.006, 0.060), (step_x, FLOOR_Y + 0.006, dot_z), material=floor_led, parent=floor_chassis, bevel=0.001)
    else:
        for s in (-1, 1):
            add_box(f'aisle_alu_strip_{s:+.0f}', (0.024, 0.008, CAR_LENGTH - 2.6), (s * 0.48, FLOOR_Y + 0.004, 0), material=trim_alu, parent=floor_chassis, bevel=0.001)
            for dot_z in (-6.4, -4.8, -3.2, -1.6, 0.0, 1.6, 3.2, 4.8, 6.4):
                add_box(f'aisle_led_dot_{s:+.0f}_{dot_z:+.1f}', (0.014, 0.006, 0.065), (s * 0.48, FLOOR_Y + 0.009, dot_z), material=floor_led, parent=floor_chassis, bevel=0.001)

    build_articulated_gangway(mats, gangway_bellows, CAR_HALF_L - 0.02, 'front')
    if not is_tail:
        build_articulated_gangway(mats, gangway_bellows, -(CAR_HALF_L - 0.02), 'rear')

    # 2. Split Cutaway Side Walls (`wall_left`, `wall_right`) & Windows (`window_left`, `window_right`)
    bay_centers = [-6.4, -3.2, 0.0, 3.2, 6.4]
    win_w, win_h = 2.74, 1.18
    win_cy = 2.45
    wall_h = 2.14
    wall_cy = 2.19
    door_zs = [8.30] if is_tail else [-8.30, 8.30]

    def roof_arch_ring(z, rx, ry, y_base, n=16):
        ring = []
        for i in range(n + 1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * rx, y_base + math.sin(a) * ry, z))
        for i in range(n, -1, -1):
            a = (i / n) * math.pi
            ring.append((math.cos(a) * (rx - 0.10), y_base + math.sin(a) * (ry - 0.10), z))
        return ring

    if is_tail:
        # =========================================================================
        # SBB EC `Apm` PANORAMA COACH (`coach-tail.glb`) — matching `11-panorama-sbb-apm.jpg`!
        # Deeply curved side-to-roof panoramic glass dome arches separated by slim matte-graphite
        # curved structural ribs, meeting a central brushed-aluminum ceiling spine with downlights!
        # =========================================================================
        dome_z0 = -8.42
        dome_z1 = 7.45

        # Parametric cross-section curve of the SBB Apm Panorama curved dome (side_s = +1 left, -1 right):
        # Sweeps smoothly from vertical window sill (x=1.49, y=1.84) up and inward to ceiling spine (x=0.32, y=3.56)!
        def apm_dome_pt(side_s, t, r_offset=0.0):
            # Quarter-ellipse arch: t=0 at window sill (y=1.84, x=1.49), t=1 at ceiling spine edge (y=3.56, x=0.31)
            ang = t * (math.pi * 0.48)
            rx = 1.18 + r_offset
            ry = 1.72 + r_offset
            x = side_s * (0.31 + math.cos(ang) * rx)
            y = 1.84 + math.sin(ang) * ry
            return (x, y)

        for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
            outer_x = side_s * (CAR_HALF_W - 0.042)
            inner_x = side_s * (CAR_HALF_W - 0.115)

            # Lower crisp glacier-white bodyside up to window sill (y = 1.12 .. 1.86) along the panoramic salon
            add_box(f'apm_ext_lower_white_{side_s:+.0f}', (0.075, 0.74, dome_z1 - dome_z0 + 0.10), (outer_x, 1.49, (dome_z0 + dome_z1) * 0.5), material=hull_white, parent=w_node, bevel=0.008)
            # Front vestibule full-height white end section (z = 7.45 .. 8.96) with cutout for SBB Red Plug Door!
            rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5
            add_wall_with_openings(
                f'apm_front_vest_wall_{side_s:+.0f}', 1.56, wall_h, 0.075,
                [(8.30 - 8.20, 2.09 - wall_cy, 0.86, 1.92)],
                pos=(outer_x, wall_cy, 8.20), rot=(0, rot_y, 0),
                material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
            )
            # SBB Signal Red upper cant stripe on front vestibule section & rear corner cap
            add_box(f'ext_cant_red_front_{side_s:+.0f}', (0.055, 0.17, 1.56), (outer_x + side_s * 0.020, 3.17, 8.20), material=swiss_red, parent=w_node, bevel=0.005)
            # Sleek SBB Signal Red lower window-sill accent stripe along the Apm Panorama lower shoulder
            add_box(f'apm_ext_sill_band_{side_s:+.0f}', (0.032, 0.085, dome_z1 - dome_z0), (outer_x + side_s * 0.034, 1.84, (dome_z0 + dome_z1) * 0.5), material=graphite, parent=w_node, bevel=0.004)

            # Interior non-wood matte mineral-composite lower wall, brushed aluminum window sill & indirect cove LED
            add_box(f'int_mineral_lower_{side_s:+.0f}', (0.048, 0.74, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=mineral_wall, parent=w_node, bevel=0.006)
            add_box(f'int_baseboard_{side_s:+.0f}', (0.056, 0.082, CAR_LENGTH - 0.34), (inner_x - side_s * 0.010, 1.122, 0), material=graphite, parent=w_node, bevel=0.004)
            add_box(f'int_window_sill_{side_s:+.0f}', (0.165, 0.040, CAR_LENGTH - 0.40), (inner_x - side_s * 0.044, 1.854, 0), material=mineral_sill, parent=w_node, bevel=0.007)
            add_box(f'int_sill_alu_edge_{side_s:+.0f}', (0.018, 0.042, CAR_LENGTH - 0.40), (inner_x - side_s * 0.122, 1.854, 0), material=trim_alu, parent=w_node, bevel=0.003)
            add_box(f'int_sill_indirect_led_{side_s:+.0f}', (0.016, 0.012, CAR_LENGTH - 2.8), (inner_x - side_s * 0.090, 1.826, 0), material=cove_led, parent=w_node, bevel=0.002)

            # Slim matte-graphite curved panoramic dome structural ribs arching from window sill into central spine!
            # Exact visual rhythm from `11-panorama-sbb-apm.jpg`!
            apm_rib_zs = [-8.38, -6.30, -4.20, -2.10, 0.0, 2.10, 4.20, 6.20, 7.45]
            for rz in apm_rib_zs:
                rib_pts = []
                for k in range(13):
                    px, py = apm_dome_pt(side_s, k / 12.0, r_offset=-0.015)
                    rib_pts.append((px, py, rz))
                add_tube(f'apm_dome_rib_{side_s:+.0f}_{rz:+.2f}', rib_pts, radius=0.036, radial_segments=8, material=graphite, parent=w_node)
                # Subtle slim brushed-aluminum inner accent bead along each curved dome arch
                inner_pts = []
                for k in range(13):
                    px, py = apm_dome_pt(side_s, k / 12.0, r_offset=-0.048)
                    inner_pts.append((px, py, rz))
                add_tube(f'apm_dome_rib_alu_{side_s:+.0f}_{rz:+.2f}', inner_pts, radius=0.010, radial_segments=6, material=trim_alu, parent=w_node)

            # Horizontal slim dark structural rail along the dome transition shoulder (y ≈ 2.98)
            sh_x, sh_y = apm_dome_pt(side_s, 0.48, r_offset=-0.01)
            add_box(f'apm_shoulder_rail_{side_s:+.0f}', (0.045, 0.045, dome_z1 - dome_z0), (sh_x, sh_y, (dome_z0 + dome_z1) * 0.5), material=graphite, parent=w_node, bevel=0.005)

            # Sweeping curved side-to-roof panoramic dome glass lofted cleanly from sill (t=0) to spine (t=1)!
            n_seg = 12
            g_s0, g_s1 = [], []
            for k in range(n_seg + 1):
                px, py = apm_dome_pt(side_s, k / n_seg, r_offset=0.0)
                g_s0.append((px, py, dome_z0))
                g_s1.append((px, py, dome_z1))
            add_loft(
                f'pane_apm_dome_{side_s:+.0f}', [g_s0, g_s1], closed_ring=False, cap_start=False, cap_end=False,
                material=glass, parent=win_node, smooth=True, smooth_angle_deg=180.0
            )

            # Full-height SBB Signal Red Plug Door at front vestibule (z = +8.30)
            _add_sbb_plug_door(mats, w_node, win_node, side_s, 0, 8.30, outer_x)

        # Roof node (`roof`): Front vestibule roof cap, rear stern cap, central brushed-aluminum ceiling spine + downlights!
        cap_f = [roof_arch_ring(7.42, CAR_HALF_W, 0.44, 3.20, 14), roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.04, 0.40, 3.20, 14)]
        add_loft('roof_cap_front', cap_f, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)
        cap_t = [roof_arch_ring(-CAR_HALF_L + 0.04, CAR_HALF_W - 0.04, 0.40, 3.20, 14), roof_arch_ring(-8.40, CAR_HALF_W, 0.44, 3.20, 14)]
        add_loft('roof_cap_stern', cap_t, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)

        # Central Brushed-Aluminum & Perforated Acoustic Ceiling Spine (`11-panorama-sbb-apm.jpg`!)
        spine_len = dome_z1 - dome_z0 + 0.25
        spine_cz = (dome_z0 + dome_z1) * 0.5
        add_box('apm_roof_spine_ext', (0.72, 0.14, spine_len), (0, 3.62, spine_cz), material=graphite, parent=roof, bevel=0.025)
        # SBB Signal Red twin accent stripes flanking the exterior crown of the Panorama spine!
        for sx in (-0.36, 0.36):
            add_box(f'apm_roof_red_trim_{sx:+.2f}', (0.045, 0.065, spine_len - 0.10), (sx, 3.60, spine_cz), material=swiss_red, parent=roof, bevel=0.006)
        # Interior brushed-aluminum central ceiling spine + recessed warm LED downlights every 2.1m!
        add_box('apm_ceiling_spine_alu', (0.64, 0.075, spine_len), (0, 3.53, spine_cz), material=perf_ceiling, parent=roof, bevel=0.014)
        for lx in (-0.31, 0.31):
            add_box(f'apm_spine_alu_edge_{lx:+.2f}', (0.028, 0.046, spine_len), (lx, 3.52, spine_cz), material=trim_alu, parent=roof, bevel=0.004)
            add_box(f'apm_spine_cove_led_{lx:+.2f}', (0.018, 0.016, spine_len - 0.5), (lx - math.copysign(0.022, lx), 3.495, spine_cz), material=cove_led, parent=roof, bevel=0.002)
        for dz in (-7.2, -5.2, -3.2, -1.2, 0.8, 2.8, 4.8, 6.6):
            add_cylinder(f'apm_downlight_ring_{dz:+.1f}', 0.062, 0.014, (0, 3.490, dz), segments=14, material=trim_alu, parent=roof)
            add_cylinder(f'apm_downlight_led_{dz:+.1f}', 0.046, 0.016, (0, 3.487, dz), segments=12, material=cove_led, parent=roof)
        # Overhead sky strip glass bridging spine edges cleanly
        add_box('pane_skylight_bridge', (0.06, 0.01, 0.06), (0, 3.60, 0), material=sky_glass, parent=roof, bevel=0.0)

    else:
        # =========================================================================
        # SBB GIRUNO 1ST CLASS SALOON (`coach-lounge.glb`) & BISTRO (`coach-cafe.glb`)
        # Authentic SBB Giruno Exterior: Glacier-white bodyside, continuous jet-black window band,
        # SBB Signal Red upper roof-edge cant stripe, FULL-HEIGHT SBB Signal Red plug doors!
        # =========================================================================
        for side_s, w_node, win_node in ((1, wall_left, window_left), (-1, wall_right, window_right)):
            outer_x = side_s * (CAR_HALF_W - 0.042)
            inner_x = side_s * (CAR_HALF_W - 0.115)

            holes = [(cz, win_cy - wall_cy, win_w + 0.04, win_h + 0.04) for cz in bay_centers]
            for dz in door_zs:
                holes.append((dz, 2.09 - wall_cy, 0.86, 1.92))

            rot_y = -math.pi * 0.5 if side_s > 0 else math.pi * 0.5
            # Pure Glacier-White Aluminum Composite Outer Wall Skin (`01-ext-giruno-rabe501.jpg`)
            add_wall_with_openings(
                f'ext_wall_slate_{side_s:+.0f}', CAR_LENGTH - 0.06, wall_h, 0.075, holes,
                pos=(outer_x, wall_cy, 0), rot=(0, rot_y, 0),
                material=hull_white, parent=w_node, uv_scale=0.5, bevel=0.008
            )

            # ---- AUTHENTIC SBB GIRUNO EXTERIOR LIVERY ----
            # Iconic Continuous SBB Signal Red Upper Roof-Edge Cant Stripe (y = 3.16, matching loco cant stripe!)
            add_box(
                f'ext_cant_red_stripe_{side_s:+.0f}', (0.046, 0.175, CAR_LENGTH - 0.04),
                (outer_x + side_s * 0.022, 3.18, 0), rot=(0, 0, side_s * 0.14),
                material=swiss_red, parent=w_node, bevel=0.005
            )
            # Continuous Jet-Black Window Band (horizontal top/bottom frit ribbons between the red plug doors)
            add_box(f'ext_ribbon_sill_{side_s:+.0f}', (0.028, 0.068, CAR_LENGTH - 2.25), (outer_x + side_s * 0.036, 1.83, 0), material=graphite, parent=w_node, bevel=0.004)
            add_box(f'ext_ribbon_head_{side_s:+.0f}', (0.028, 0.078, CAR_LENGTH - 2.25), (outer_x + side_s * 0.036, 3.06, 0), material=graphite, parent=w_node, bevel=0.004)

            # ---- 100% NON-WOOD SBB INTERIOR ARCHITECTURAL CLADDING ----
            add_box(f'int_mineral_lower_{side_s:+.0f}', (0.048, 0.76, CAR_LENGTH - 0.34), (inner_x, 1.47, 0), material=mineral_wall, parent=w_node, bevel=0.006)
            add_box(f'int_baseboard_{side_s:+.0f}', (0.056, 0.082, CAR_LENGTH - 0.34), (inner_x - side_s * 0.010, 1.122, 0), material=graphite, parent=w_node, bevel=0.004)
            add_box(f'int_dado_reveal_{side_s:+.0f}', (0.018, 0.020, CAR_LENGTH - 0.44), (inner_x - side_s * 0.024, 1.50, 0), material=trim_alu, parent=w_node, bevel=0.002)
            # Clean Brushed-Aluminum & Mineral Window Sill (`03-seat-giruno-1st-class.jpg`)
            add_box(f'int_window_sill_{side_s:+.0f}', (0.158, 0.038, CAR_LENGTH - 0.40), (inner_x - side_s * 0.042, 1.854, 0), material=mineral_sill, parent=w_node, bevel=0.007)
            add_box(f'int_sill_alu_edge_{side_s:+.0f}', (0.020, 0.042, CAR_LENGTH - 0.40), (inner_x - side_s * 0.116, 1.854, 0), material=trim_alu, parent=w_node, bevel=0.003)
            add_box(f'int_sill_indirect_led_{side_s:+.0f}', (0.016, 0.012, CAR_LENGTH - 2.8), (inner_x - side_s * 0.086, 1.826, 0), material=cove_led, parent=w_node, bevel=0.002)

            # Interior upper header frieze + indirect cove LED
            add_box(f'int_header_frieze_{side_s:+.0f}', (0.056, 0.20, CAR_LENGTH - 0.36), (inner_x, 3.13, 0), material=mineral_wall, parent=w_node, bevel=0.005)
            add_box(f'int_upper_cove_led_{side_s:+.0f}', (0.028, 0.022, CAR_LENGTH - 2.2), (inner_x - side_s * 0.052, 3.046, 0), material=cove_led, parent=w_node, bevel=0.002)

            if is_saloon:
                # Iconic SBB Giruno Overhead Illuminated Frosted-Glass Luggage Racks (`03` & `04`!)
                # Translucent frosted-glass shelf, matte-black front fascia strip, seat-number accent tabs & uplight LED!
                rack_len = CAR_LENGTH - 2.9
                add_box(f'luggage_glass_shelf_{side_s:+.0f}', (0.36, 0.016, rack_len), (inner_x - side_s * 0.23, 2.92, 0), material=frosted, parent=w_node, bevel=0.002)
                # Matte-black anodized front fascia rail (signature Giruno black seat-number strip!)
                add_box(f'luggage_black_fascia_{side_s:+.0f}', (0.032, 0.056, rack_len), (inner_x - side_s * 0.415, 2.935, 0), material=graphite, parent=w_node, bevel=0.004)
                add_box(f'luggage_alu_lip_{side_s:+.0f}', (0.014, 0.014, rack_len), (inner_x - side_s * 0.432, 2.912, 0), material=trim_alu, parent=w_node, bevel=0.002)
                add_box(f'luggage_wall_channel_{side_s:+.0f}', (0.024, 0.034, rack_len), (inner_x - side_s * 0.056, 2.92, 0), material=trim_alu, parent=w_node, bevel=0.003)
                # Recessed warm uplight LED strip along top of luggage rack washing the white curved ceiling shoulder
                add_box(f'luggage_uplight_led_{side_s:+.0f}', (0.022, 0.014, rack_len - 0.4), (inner_x - side_s * 0.34, 2.952, 0), material=cove_led, parent=w_node, bevel=0.002)
                # Crisp white/silver seat-number accent badges along the black fascia at each bay (62, 66, 75...)
                for bz in bay_centers:
                    add_box(f'luggage_seat_num_{side_s:+.0f}_{bz:+.1f}', (0.008, 0.022, 0.14), (inner_x - side_s * 0.433, 2.940, bz), material=trim_alu, parent=w_node, bevel=0.001)

            # Between-window piers: Exterior jet-black continuous window ribbon + crisp white/matte interior piers
            for p_z in (-7.78, -4.8, -1.6, 1.6, 4.8, 7.78):
                add_box(f'ext_ribbon_mullion_{side_s:+.0f}_{p_z:+.2f}', (0.034, win_h + 0.12, 0.44), (outer_x + side_s * 0.034, win_cy, p_z), material=graphite, parent=w_node, bevel=0.004)
                add_box(f'int_pilaster_base_{side_s:+.0f}_{p_z:+.2f}', (0.048, 1.20, 0.34), (inner_x - side_s * 0.008, win_cy, p_z), material=mineral_wall, parent=w_node, bevel=0.006)
                if is_bistro:
                    # Subtle charcoal-slate acoustic pier panel matching Speisewagen styling
                    add_box(f'int_acoustic_baffle_{side_s:+.0f}_{p_z:+.2f}', (0.022, 1.12, 0.22), (inner_x - side_s * 0.036, win_cy, p_z), material=acoustic_wool, parent=w_node, bevel=0.004)
                else:
                    # Clean glacier-white architectural pier with slim anodized coat hook rail (`04-seat-giruno-2nd-class.jpg`)
                    add_box(f'int_coat_rail_{side_s:+.0f}_{p_z:+.2f}', (0.016, 0.022, 0.24), (inner_x - side_s * 0.038, 2.80, p_z), material=trim_alu, parent=w_node, bevel=0.002)
                if is_saloon and abs(p_z) < 7.0:
                    add_box(f'luggage_bracket_{side_s:+.0f}_{p_z:+.2f}', (0.36, 0.028, 0.032), (inner_x - side_s * 0.23, 2.90, p_z), material=trim_alu, parent=w_node, bevel=0.003)

            # Flush Jet-Black Panoramic Windows + Slim Interior Mullions + Motorized Sunshade Pelmets
            for b_i, cz in enumerate(bay_centers):
                add_rounded_frame(
                    f'win_ext_frit_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                    frame_w=0.042, depth=0.115, corner_r=0.06, corner_seg=4,
                    pos=(outer_x - side_s * 0.015, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                    material=graphite, parent=w_node, bevel=0.004
                )
                add_rounded_frame(
                    f'win_int_mullion_{side_s:+.0f}_{b_i}', inner_w=win_w - 0.02, inner_h=win_h - 0.02,
                    frame_w=0.034, depth=0.036, corner_r=0.06, corner_seg=4,
                    pos=(inner_x - side_s * 0.008, win_cy, cz), rot=(0, math.pi * 0.5, 0),
                    material=graphite, parent=w_node, bevel=0.004
                )
                add_box(
                    f'shade_pelmet_{side_s:+.0f}_{b_i}', (0.042, 0.038, win_w + 0.06),
                    (inner_x - side_s * 0.062, 3.008, cz), material=trim_alu, parent=w_node, bevel=0.004
                )
                add_rounded_pane(
                    f'pane_win_{side_s:+.0f}_{b_i}', win_w, win_h, corner_r=0.055, corner_seg=4,
                    pos=(outer_x - side_s * 0.018, win_cy, cz),
                    rot=(0, math.pi * 0.5 if side_s > 0 else -math.pi * 0.5, 0),
                    material=glass, parent=win_node
                )

            # Full-Height SBB Signal Red Plug Doors at both vestibule ends (`z = -8.30, +8.30`)!
            for d_i, dz in enumerate(door_zs):
                _add_sbb_plug_door(mats, w_node, win_node, side_s, d_i, dz, outer_x)

        # ---- SBB GIRUNO / SPEISEWAGEN ROOF (`roof` node) ----
        main_roof_secs = [
            roof_arch_ring(-(CAR_HALF_L - 0.04), CAR_HALF_W - 0.03, 0.34, 3.22, 16),
            roof_arch_ring(-(CAR_HALF_L - 0.35), CAR_HALF_W, 0.38, 3.22, 16),
            roof_arch_ring(CAR_HALF_L - 0.35, CAR_HALF_W, 0.38, 3.22, 16),
            roof_arch_ring(CAR_HALF_L - 0.04, CAR_HALF_W - 0.03, 0.34, 3.22, 16),
        ]
        add_loft('coach_vault_roof', main_roof_secs, closed_ring=True, cap_start=True, cap_end=True, material=hull_white, parent=roof, smooth=True, smooth_angle_deg=44.0)
        # Dark recessed rooftop HVAC equipment shroud matching `01-ext-giruno-rabe501.jpg`
        add_box('coach_hvac_shroud', (1.96, 0.16, 13.4), (0, 3.56, 0), material=graphite, parent=roof, bevel=0.05, bevel_segments=2)

        if is_saloon:
            # SBB Giruno Interior Ceiling (`04-seat-giruno-2nd-class.jpg`):
            # Smooth glacier-white side ceiling shoulders + central micro-perforated acoustic aluminum strip + dual indirect LED coves!
            add_box('saloon_ceiling_center_perf', (0.82, 0.050, CAR_LENGTH - 0.5), (0, 3.26, 0), material=perf_ceiling, parent=roof, bevel=0.010)
            for s in (-1, 1):
                add_box(f'saloon_ceiling_shoulder_{s:+.0f}', (0.94, 0.048, CAR_LENGTH - 0.6), (s * 0.90, 3.22, 0), rot=(0, 0, s * -0.07), material=mineral_wall, parent=roof, bevel=0.008)
                add_box(f'saloon_ceiling_cove_led_{s:+.0f}', (0.045, 0.020, CAR_LENGTH - 2.0), (s * 0.43, 3.235, 0), material=cove_led, parent=roof, bevel=0.002)
                add_box(f'saloon_ceiling_alu_rail_{s:+.0f}', (0.020, 0.028, CAR_LENGTH - 1.8), (s * 0.46, 3.235, 0), material=trim_alu, parent=roof, bevel=0.002)
        else:
            # SBB IC2000 Speisewagen Interior Ceiling (`06-bistro-ic2000-speisewagen.jpg`):
            # Light vaulted center ceiling flanked by deep dark-slate cant coves & continuous linear dining light strips!
            add_box('bistro_ceiling_center', (1.16, 0.055, CAR_LENGTH - 0.5), (0, 3.25, 0), material=perf_ceiling, parent=roof, bevel=0.012)
            for s in (-1, 1):
                add_box(f'bistro_ceiling_cove_dark_{s:+.0f}', (0.82, 0.055, CAR_LENGTH - 0.6), (s * 0.96, 3.16, 0), rot=(0, 0, s * -0.18), material=graphite, parent=roof, bevel=0.010)
                add_box(f'bistro_ceiling_light_strip_{s:+.0f}', (0.058, 0.022, CAR_LENGTH - 2.2), (s * 0.68, 3.17, 0), material=cove_led, parent=roof, bevel=0.002)
                add_box(f'bistro_ceiling_alu_rail_{s:+.0f}', (0.020, 0.026, CAR_LENGTH - 2.0), (s * 0.60, 3.22, 0), material=trim_alu, parent=roof, bevel=0.002)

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
        for side_s in (-1, 1):
            add_box(f'bh_acoustic_panel_{tag}_{side_s:+.0f}', (0.76, 1.88, 0.024), (side_s * 0.94, 2.15, int_z - z_dir * 0.038), material=acoustic_wool, parent=end_bulkheads, bevel=0.005)
            add_box(f'bh_alu_reveal_{tag}_{side_s:+.0f}', (0.78, 0.022, 0.022), (side_s * 0.94, 1.50, int_z - z_dir * 0.044), material=trim_alu, parent=end_bulkheads, bevel=0.002)
        add_rounded_frame(
            f'bh_door_frame_{tag}', inner_w=0.92, inner_h=1.96, frame_w=0.042, depth=0.16,
            corner_r=0.05, corner_seg=3, pos=(0, 2.06, z_pos), material=trim_alu, parent=end_bulkheads, bevel=0.004
        )
        # Sleek SBB glass vestibule partition screen inset inside the saloon (`03` & `04`)
        if is_saloon:
            part_z = z_pos - z_dir * 1.25
            for side_s in (-1, 1):
                px = side_s * 0.92 if side_s > 0 else side_s * 0.86
                pw = 0.72 if side_s > 0 else 0.92
                add_box(f'vest_glass_frame_v_{tag}_{side_s:+.0f}', (0.032, 2.04, 0.038), (px - side_s * (pw * 0.5), 2.12, part_z), material=trim_alu, parent=end_bulkheads, bevel=0.003)
                add_box(f'vest_glass_pane_{tag}_{side_s:+.0f}', (pw, 1.98, 0.014), (px, 2.12, part_z), material=clear_glass, parent=end_bulkheads, bevel=0.0, smooth=False)
                # SBB blue/dark overhead class signage strip above glass vestibule doorway!
                add_box(f'vest_sign_strip_{tag}_{side_s:+.0f}', (pw, 0.08, 0.036), (px, 3.04, part_z), material=graphite, parent=end_bulkheads, bevel=0.003)

    add_bulkhead_at(CAR_HALF_L - 0.12, 'front')
    if not is_tail:
        add_bulkhead_at(-(CAR_HALF_L - 0.12), 'rear')
    else:
        # Sweeping SBB EC Apm Panorama Rear Stern Observation Window (-Z)
        sz = -CAR_HALF_L + 0.08
        add_box('stern_apron_ext', (CAR_WIDTH - 0.08, 0.80, 0.18), (0, 1.48, sz), material=hull_white, parent=end_bulkheads, bevel=0.03)
        add_box('stern_swiss_red_line', (CAR_WIDTH - 0.02, 0.14, 0.20), (0, 3.16, sz - 0.01), material=swiss_red, parent=end_bulkheads, bevel=0.006)
        add_box('stern_int_mineral', (CAR_WIDTH - 0.24, 0.78, 0.08), (0, 1.47, sz + 0.10), material=mineral_wall, parent=end_bulkheads, bevel=0.008)
        add_box('stern_int_sill_alu', (CAR_WIDTH - 0.26, 0.036, 0.14), (0, 1.854, sz + 0.12), material=trim_alu, parent=end_bulkheads, bevel=0.005)
        add_box('stern_header', (CAR_WIDTH - 0.12, 0.26, 0.18), (0, 3.13, sz), material=graphite, parent=end_bulkheads, bevel=0.025)
        add_rounded_frame(
            'stern_win_frame_ext', inner_w=2.58, inner_h=1.24, frame_w=0.065, depth=0.14,
            corner_r=0.18, corner_seg=5, pos=(0, 2.48, sz - 0.01), material=graphite, parent=end_bulkheads, bevel=0.006
        )
        add_rounded_frame(
            'stern_win_frame_alu', inner_w=2.56, inner_h=1.22, frame_w=0.038, depth=0.06,
            corner_r=0.18, corner_seg=5, pos=(0, 2.48, sz + 0.08), material=trim_alu, parent=end_bulkheads, bevel=0.005
        )
        for sx in (-1, 1):
            m_pts = [
                (sx * 1.30, 1.88, sz + 0.10),
                (sx * 1.32, 2.48, sz + 0.09),
                (sx * 1.28, 3.02, sz + 0.09),
                (sx * 1.18, 3.11, sz + 0.09),
            ]
            add_tube(f'stern_curved_mullion_{sx:+.0f}', m_pts, radius=0.022, radial_segments=8, material=trim_alu, parent=end_bulkheads)

        add_rounded_pane(
            'pane_stern_glass', 2.58, 1.24, corner_r=0.16, corner_seg=5,
            pos=(0, 2.48, sz), rot=(0, math.pi, 0), material=glass, parent=end_bulkheads
        )
        add_box('tail_led_housing', (2.38, 0.12, 0.08), (0, 1.72, sz - 0.10), material=graphite, parent=end_bulkheads, bevel=0.010)
        add_box('tail_led_bar', (2.24, 0.048, 0.04), (0, 1.72, sz - 0.14), material=taillamp, parent=end_bulkheads, bevel=0.005)
        add_box('tail_top_led', (0.50, 0.042, 0.04), (0, 3.18, sz - 0.11), material=taillamp, parent=end_bulkheads, bevel=0.004)

    export_glb(os.path.join(out_dir, 'train', filename))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_locomotive(out_dir)
    build_coach_shell(out_dir, 'coach-lounge.glb', variant='giruno-saloon')
    build_coach_shell(out_dir, 'coach-cafe.glb', variant='bistro')
    build_coach_shell(out_dir, 'coach-tail.glb', variant='apm-panorama')


if __name__ == '__main__':
    main()
