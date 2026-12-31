"""
Chill Window 2.0 — Blender 5.3.0 Contemporary Swiss / Nordic Non-Wood Interior & Props Foundry (`build_interior.py`)

Generates 15 sculpted, 100% NON-WOOD Contemporary Swiss / Nordic rail interior GLBs
in `public/models/interior/` (SBB Giruno / Glacier Express Excellence Class / refurbished SJ & Vy):

  Furniture & Fittings:
    - armchair.glb        (First-class sculpted mineral-composite & aluminum shell armchair, headrest wings, slim brushed-aluminum armrests, Kvadrat wool upholstery)
    - lounge-table.glb    (Cantilevered matte-mineral & brushed-aluminum lounge table, dark anodized bevel trim, flush inductive charger puck)
    - sleeper-berth.glb   (Modern Swiss/Nordic sleeping pods — curved matte mineral-composite privacy alcove, Kvadrat wool acoustic walls, crisp slate & white hotel linen, brushed-aluminum reading spotlight & fold-down tray)
    - table-lamp.glb      (Minimalist brushed-aluminum & matte-graphite architectural cordless lamp with frosted opal-glass dome)
    - tea-service.glb     (Matte ceramic mug on anodized coaster, charcoal stoneware carafe with brushed-aluminum lid, open minimalist notebook & anodized pen)
    - cafe-counter.glb    (Contemporary matte dark-slate & brushed-stainless espresso bar, dual-group brushed-steel espresso machine, crisp glass pastry vitrine)
    - cafe-stool.glb      (Architectural cantilevered brushed-aluminum & matte-graphite barstool with Kvadrat wool cushion & mineral-composite lumbar back)
    - curtain-panel.glb   (Modern crisp micro-pleated motorized architectural sunshade with brushed-aluminum weighted hem bar)

  6 Curated Modern Cozy Props (preserving exact IDs & `turntable` child node contract):
    - prop-gramophone.glb (Anodized brushed-aluminum & Kvadrat acoustic fabric Bang & Olufsen-inspired Hi-Fi speaker with spinning `turntable` CNC dial)
    - prop-sketchbook.glb (Minimalist hardcover travel journal + anodized aluminum pen)
    - prop-lantern.glb    (Matte-stone & opal-glass architectural portable lantern with brushed-aluminum carry loop)
    - prop-fern.glb       (Sculptural matte-ceramic cylindrical planter with Nordic fern fronds)
    - prop-spyglass.glb   (Sleek CNC brushed-aluminum laptop resting open)
    - prop-blanket.glb    (Fine-knit merino wool throw with slate architectural stripe)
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
    add_sculpted_cushion,
    add_sphere,
    add_torus,
    add_tube,
    add_wall_with_openings,
    export_glb,
    get_foundry_materials,
    make_group,
    make_pbr_material,
    make_socket,
    reset_scene,
)


def wrap_bolster_uv(obj, center, half_height, half_depth, tilt=0.0):
    """Continuous metre-scale cloth around X, with the seam under the cushion.

    Project the evaluated bevel, not the six cube faces before beveling. The
    old face UVs collapsed across the crown and doubled the yarn size on caps.
    End caps are separate cut pieces, as on an upholstered bolster.
    """
    from foundry_common import M_G2B
    inv = M_G2B.inverted()
    cp, sp = math.cos(tilt), math.sin(tilt)
    perimeter = math.pi * (3 * (half_height + half_depth) - math.sqrt(
        (3 * half_height + half_depth) * (half_height + 3 * half_depth)))
    uv = obj.data.uv_layers.active.data
    for face in obj.data.polygons:
        coords = []
        for li in face.loop_indices:
            v = inv @ obj.data.vertices[obj.data.loops[li].vertex_index].co
            x, dy, dz = v.x - center[0], v.y - center[1], v.z - center[2]
            y, z = dy * cp + dz * sp, -dy * sp + dz * cp
            angle = math.atan2(z / half_depth, y / half_height)
            coords.append((li, x, y, z, angle))
        # Keep a triangle crossing the hidden underside seam in one UV tile.
        seam = max(c[4] for c in coords) - min(c[4] for c in coords) > math.pi
        cap = abs((inv.to_3x3() @ face.normal).x) > 0.95
        for li, x, y, z, angle in coords:
            if cap:
                uv[li].uv = (z, y)
            else:
                if seam and angle < 0:
                    angle += 2 * math.pi
                uv[li].uv = (x, angle * perimeter / (2 * math.pi))


def rounded_grip_path(points, radius_fraction=0.28):
    """Fillet the bend in a grab rail without changing its mounting ends."""
    result = [points[0]]
    for prev, corner, following in zip(points, points[1:], points[2:]):
        a = tuple(c + (p - c) * radius_fraction for p, c in zip(prev, corner))
        b = tuple(c + (n - c) * radius_fraction for n, c in zip(following, corner))
        for i in range(7):
            t = i / 6
            result.append(tuple((1-t)**2*x + 2*(1-t)*t*c + t*t*y for x, c, y in zip(a, corner, b)))
    return result + [points[-1]]


def build_armchair(out_dir, style='giruno'):
    """
    Authentic SBB Giruno 1st Class High-Back Ergonomic Railway Seat (`armchair.glb`, facing +Z, 100% NON-WOOD!):
    Faithfully modeled from `01-giruno-1st-seat-sockets-1.jpg`, `02-giruno-1st-seat-sockets-2.jpg` & `03-seat-giruno-1st-class.jpg`:
      - Plush contoured dotted-grey technical wool seat pan & tall backrest (`theme_upholstery_primary`)
      - True trapezoidal SBB Signal Red headrest antimacassar (`theme_headrest_accent`) with crisp white `1` & SBB bar
      - Dark padded charcoal leather-top armrests (`matte_slate`) on satin-silver chamfered lower bars (`theme_brass`)
      - Recessed dual Swiss Type J power socket block (`ext_swiss_white` / `matte_slate` + cyan status LED) tucked directly beneath the armrest!
      - Brushed satin-aluminum D-shaped shoulder grab handles (`theme_brass`) & matte light composite rear shell (`theme_wood`)
      - Rounded upholstery and handles share one instanced seat mesh across the saloon.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ArmchairRoot', (0, 0, 0))

    shell_comp = mats['theme_wood']               # Matte light architectural composite rear shell (100% NON-WOOD!)
    trim_alu = mats['theme_brass']                # Brushed satin-aluminum D-grab handles & armrest lower bar
    slate = mats['matte_slate']                   # Dark charcoal padded leather armrest tops, pedestal & socket bezel
    uph = mats['theme_upholstery_primary']        # SBB Giruno dotted-grey technical wool upholstery
    headrest_red = mats['theme_headrest_accent']  # Iconic SBB Signal Red trapezoidal antimacassar (live-themeable!)
    swiss_white = mats['ext_swiss_white']         # Crisp white "1", SBB emblem bar & Swiss Type J socket faceplates
    socket_led = mats['cab_console_glow']         # Subtle cyan-blue Swiss power socket status LED dot (`01`!)

    # 1. Clean SBB Matte-Graphite Cantilevered Pedestal & Lower Composite Cheek Trim
    add_box('seat_pedestal_base', (0.38, 0.036, 0.34), (0, 0.018, -0.04), material=slate, parent=root, bevel=0.005, bevel_segments=1)
    add_box('seat_pedestal_col', (0.30, 0.27, 0.20), (0, 0.165, -0.06), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    add_box('seat_subframe', (0.46, 0.044, 0.46), (0, 0.318, 0.01), material=slate, parent=root, bevel=0.007, bevel_segments=1)
    for sx in (-1, 1):
        add_box(f'seat_side_cheek_{sx:+.0f}', (0.024, 0.10, 0.42), (sx * 0.242, 0.365, 0.02), material=shell_comp, parent=root, bevel=0.005, bevel_segments=1)

    # 2. Contoured Tall SBB 1st Class Matte Light Composite Rear Shell (100% NON-WOOD!)
    back_tilt = -0.16
    add_box('seat_back_shell_main', (0.47, 0.68, 0.038), (0, 0.69, -0.202), rot=(back_tilt, 0, 0), material=shell_comp, parent=root, bevel=0.012, bevel_segments=1)
    head_shell = add_box('seat_head_shell', (0.47, 0.21, 0.112), (0, 1.075, -0.228), rot=(back_tilt * 0.60, 0, 0), material=uph, parent=root, bevel=0.022, bevel_segments=8, smooth_angle_deg=180)
    wrap_bolster_uv(head_shell, (0, 1.075, -0.228), .105, .056, back_tilt * .60)
    for sx in (-1, 1):
        add_box(f'seat_back_spine_{sx:+.0f}', (0.032, 0.60, 0.056), (sx * 0.236, 0.66, -0.180), rot=(back_tilt, 0, 0), material=shell_comp, parent=root, bevel=0.007, bevel_segments=1)

    # 3. Plush Contoured Dotted-Grey Wool Seat Cushion (top y=0.43m) & Tall Ergonomic Backrest (`01` & `02`!)
    add_box('seat_cushion_pan', (0.47, 0.112, 0.48), (0, 0.382, 0.042), rot=(-0.04, 0, 0), material=uph, parent=root, bevel=0.030, bevel_segments=6)
    add_box('seat_cushion_front_roll', (0.46, 0.095, 0.11), (0, 0.372, 0.258), rot=(0.14, 0, 0), material=uph, parent=root, bevel=0.032, bevel_segments=6)
    # The lumbar crown projects beyond the sides, then recedes below the
    # headrest. First class has a broader shoulder and split side bolsters.
    from fleet_furniture import fittings
    _, tube, pad = fittings(root, mats)
    width = .220 if style == 'giruno' else .202
    pad('lumbar',[(.39,.183,-.124,.038),(.482,width,-.113,.061),
        (.591,width,-.121,.067),(.83,width-.014,-.166,.047),
        (.948,width,-.181,.049),(.992,width-.018,-.185,.034)],'theme_upholstery_primary')
    for side in (-1, 1):
        if style == 'giruno':
            add_box('bolster',(.053,.49,.071),(side*.196,.684,-.116),
                    rot=(back_tilt,side*.24,0),material=uph,parent=root,bevel=.022,bevel_segments=3)
        tube('edge_welt',[(side*(width-.027),.454,-.067),(side*(width-.024),.565,-.065),
                         (side*(width-.034),.83,-.127),(side*(width-.019),.944,-.144)],.004,'matte_slate')
    if style != 'giruno':
        add_box('padded_headrest',(.30,.185,.092),(0,1.063,-.145),
                rot=(-.09,0,0),material=headrest_red,parent=root,bevel=.043,bevel_segments=8,smooth_angle_deg=180)
        if style == 'quiet':
            for side in (-1,1):
                add_box('wraparound_wing',(.064,.29,.245),(side*.204,1.036,-.083),
                        rot=(-.10,side*.25,0),material=uph,parent=root,bevel=.031,bevel_segments=3)
                add_box('felt_screen',(.032,.52,.35),(side*.252,.949,-.072),
                        material=mats['theme_acoustic_panel'],parent=root,bevel=.015)
        if style == 'family':
            # Three mountain silhouettes woven into the seat backs.
            for idx in range(3):
                x = (idx-1)*.104
                add_tube('alpine_stitch',[(x-.047,.83,-.265),(x,.90,-.274),(x+.047,.83,-.265)],
                         radius=.009,radial_segments=6,material=headrest_red,parent=root)
        add_box('folding_tray',(.37,.224,.028),(0,.675,-.228),rot=(-.16,0,0),
                material=shell_comp,parent=root,bevel=.011)
        add_box('tray_latch',(.068,.042,.024),(0,.792,-.264),material=trim_alu,parent=root,bevel=.008)
    else:
        # 4. TRUE TRAPEZOIDAL SBB SIGNAL RED HEADREST ANTIMACASSAR COVER (`02-giruno-1st-seat-sockets-2.jpg`!)
        # Built directly in XY facing +Z and pitched cleanly around world +X (`head_pitch = back_tilt * 0.55`)
        # so the top & bottom edges stay 100% level (ZERO gimbal-lock roll!) and flush with the backrest!
        head_pitch = back_tilt * 0.55
        cp, sp = math.cos(head_pitch), math.sin(head_pitch)
        hy0, hz0 = 1.072, -0.172
        trap_xy = [
            (-0.190, 0.092),
            (0.190, 0.092),
            (0.190, -0.005),
            (0.132, -0.090),
            (-0.132, -0.090),
            (-0.190, -0.005),
        ]
        def _headrest_ring(lz, inset=0.0):
            ring = []
            for lx, ly in trap_xy:
                sx_l = lx - math.copysign(inset, lx) if abs(lx) > inset else 0.0
                sy_l = ly - math.copysign(inset, ly) if abs(ly) > inset else 0.0
                ring.append((sx_l, hy0 + sy_l * cp - lz * sp, hz0 + sy_l * sp + lz * cp))
            return ring

        # Upholstery backing follows the flap all the way down to its tapered
        # corners and overlaps both the crown shell and the lumbar cushion.
        backing_rings = []
        for depth in (-.075, -.010):
            backing_rings.append([(x * 1.055, hy0 + y * 1.06 * cp - depth * sp,
                                   hz0 + y * 1.06 * sp + depth * cp) for x, y in trap_xy])
        backing = add_loft('headrest_contact_pad', backing_rings, material=uph,
                           parent=root, bevel=.004, bevel_segments=4, smooth_angle_deg=180)
        wrap_bolster_uv(backing, (0, hy0, hz0), .098, .038, head_pitch)

        headrest_secs = [
            _headrest_ring(-0.016, 0.004),
            _headrest_ring(-0.011, 0.000),
            _headrest_ring(0.011, 0.000),
            _headrest_ring(0.016, 0.006),
        ]
        antimacassar = add_loft(
            'headrest_antimacassar_trap', headrest_secs, closed_ring=True, cap_start=True, cap_end=True,
            material=headrest_red, parent=root, bevel=.004, bevel_segments=4, smooth=True, smooth_angle_deg=180
        )
        wrap_bolster_uv(antimacassar, (0, hy0, hz0), .092, .016, head_pitch)
        crown = add_box('headrest_antimacassar_top', (0.38, 0.024, 0.104), (0, 1.168, -0.220), rot=(head_pitch, 0, 0), material=headrest_red, parent=root, bevel=0.010, bevel_segments=8, smooth_angle_deg=180)
        wrap_bolster_uv(crown, (0, 1.168, -0.220), .012, .052, head_pitch)
        # Embroidered marks follow the textile face, rather than floating
        # 8 mm extruded lacquer bars in front of it.
        thread = make_pbr_material('headrest_embroidery', '#e6e8ea', roughness=.52)
        def stitch_mark(name, size, lx, ly, roll=0.0):
            lz = .0170
            pos = (lx, hy0 + ly * cp - lz * sp, hz0 + ly * sp + lz * cp)
            add_box(name, (*size, .0016), pos, rot=(head_pitch, 0, roll),
                    material=thread, parent=root, bevel=.00035, bevel_segments=3)
        stitch_mark('headrest_class1_stem', (.011, .048), -.118, .044)
        stitch_mark('headrest_class1_serif', (.020, .010), -.125, .060, .42)
        stitch_mark('headrest_sbb_bar', (.072, .010), .056, -.060)

    # 5. ICONIC BRUSHED SATIN-ALUMINUM D-SHAPED AISLE SHOULDER GRAB HANDLES (`02` & `03-seat-giruno-1st-class.jpg`!)
    for sx in (-1, 1):
        handle_pts = [
            (sx * 0.232, 0.90, -0.202),
            (sx * 0.282, 0.90, -0.184),
            (sx * 0.282, 0.74, -0.156),
            (sx * 0.232, 0.74, -0.174),
        ]
        add_tube(f'sbb_grab_handle_{sx:+.0f}', rounded_grip_path(handle_pts), radius=0.010, radial_segments=12, material=trim_alu, parent=root)

    # 6. PADDED CHARCOAL LEATHER-TOP ARMRESTS ON SATIN-SILVER LOWER BARS (`01` & `02`!)
    for sx in (-1, 1):
        # Satin-silver / brushed-aluminum chamfered lower armrest carrier bar
        add_box(f'armrest_alu_lower_{sx:+.0f}', (0.044, 0.028, 0.34), (sx * 0.252, 0.576, 0.00), material=trim_alu, parent=root, bevel=0.006, bevel_segments=1)
        # Dark padded charcoal leather upper armrest cushion (`y = 0.592 .. 0.628`)
        add_box(f'armrest_leather_pad_{sx:+.0f}', (0.050, 0.036, 0.33), (sx * 0.252, 0.606, 0.008), rot=(0.04, 0, 0), material=slate, parent=root, bevel=0.010, bevel_segments=1)
        # Satin-silver rear pivot mount
        add_box(f'armrest_alu_pivot_{sx:+.0f}', (0.046, 0.052, 0.058), (sx * 0.252, 0.585, -0.168), material=trim_alu, parent=root, bevel=0.006, bevel_segments=1)

        # 7. RECESSED DUAL SWISS TYPE J POWER SOCKET BLOCK DIRECTLY BENEATH ARMREST (`01` & `02`!)
        # Dark charcoal vertical housing tucked under armrest (`y = 0.435 .. 0.558`), facing +Z toward seated passenger!
        sock_x = sx * 0.255
        add_box(f'swiss_socket_housing_{sx:+.0f}', (0.044, 0.126, 0.042), (sock_x, 0.494, -0.118), material=slate, parent=root, bevel=0.004, bevel_segments=1)
        for s_idx, sy in enumerate((0.522, 0.470)):
            # Light-grey/white recessed Type J octagonal/round outlet face + dark 3-pin recess slot
            add_box(f'swiss_socket_face_{sx:+.0f}_{s_idx}', (0.034, 0.040, 0.008), (sock_x, sy, -0.095), material=swiss_white, parent=root, bevel=0.002, bevel_segments=1)
            add_box(f'swiss_socket_pins_{sx:+.0f}_{s_idx}', (0.020, 0.012, 0.005), (sock_x, sy, -0.090), material=slate, parent=root, bevel=0.001, bevel_segments=1)
        # Tiny blue-cyan status LED right below the lower Swiss socket (`01-giruno-1st-seat-sockets-1.jpg`!)
        add_box(f'swiss_socket_led_{sx:+.0f}', (0.012, 0.006, 0.005), (sock_x, 0.440, -0.094), material=socket_led, parent=root, bevel=0.001, bevel_segments=1)

    # Named surface socket on seat cushion top (y = 0.382 + 0.056 = 0.438m above plinth)
    make_socket(
        'socket_throw', (0.0, 0.438, 0.0), rot_y=0.06, scale=1.0, parent=root,
        extras={'hostSurface': 'Car02_SoloSeatB', 'surfaceBounds': [-0.24, 0.24, -0.26, 0.26, 0.438]},
    )

    filename = 'armchair' if style == 'giruno' else 'seat-' + style
    export_glb(os.path.join(out_dir, 'interior', filename + '.glb'))


def build_lounge_table(out_dir):
    """
    Authentic SBB Giruno 1st Class Cantilevered Matte-Grey Window Table (`0.56m x 0.72m`, top at `y = 0.675m` above plinth = `0.740m` above floor):
    Faithfully modeled from `01-giruno-1st-seat-sockets-1.jpg` & `02-giruno-1st-seat-sockets-2.jpg`:
      - Crisp matte-grey composite cantilevered tabletop (`giruno_table_grey`), flush 6cm below the 0.80m brushed-aluminum window sill!
      - Dual recessed brushed-aluminum circular cupholders (`espresso_chrome` flange + dark well) near the window edge!
      - Sleek wall-side cantilevered support leg (`x = +0.22`) leaving full open passenger legroom!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('LoungeTableRoot', (0, 0, 0))

    table_grey = mats['giruno_table_grey']  # Crisp matte-grey cantilevered Giruno window table (`01` & `02`!)
    slate = mats['matte_slate']             # Dark charcoal under-support & recessed cupholder wells
    chrome = mats['espresso_chrome']        # Recessed brushed-aluminum circular cupholder flanges (`01` & `02`!)
    alu = mats['theme_brass']               # Satin anodized aluminum underside bevel trim

    # 1. Crisp Matte-Grey Cantilevered Giruno Window Tabletop (top y = 0.675m above 0.065m plinth -> 0.740m above floor!)
    add_box('tabletop_main', (0.56, 0.028, 0.72), (0.0, 0.661, 0.0), material=table_grey, parent=root, bevel=0.010, bevel_segments=2)
    add_box('tabletop_under_bevel', (0.52, 0.014, 0.68), (0.01, 0.642, 0.0), material=alu, parent=root, bevel=0.004, bevel_segments=1)

    # 2. Recessed Brushed-Aluminum Circular Cupholders (`01-giruno-1st-seat-sockets-1.jpg` & `02`!)
    for cz in (-0.23, 0.23):
        add_cylinder(f'cupholder_ring_{cz:+.2f}', 0.044, 0.005, (0.14, 0.675, cz), segments=18, material=chrome, parent=root)
        add_cylinder(f'cupholder_well_{cz:+.2f}', 0.036, 0.006, (0.14, 0.676, cz), segments=16, material=slate, parent=root)

    # 3. Sleek Wall-Side Cantilevered Support Bracket (`+X` window wall side — zero center leg blocking knees!)
    add_box('cantilever_beam', (0.38, 0.042, 0.095), (0.08, 0.618, 0.0), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    add_box('cantilever_wall_post', (0.055, 0.60, 0.14), (0.235, 0.305, 0.0), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    add_box('cantilever_floor_foot', (0.18, 0.022, 0.22), (0.19, 0.011, 0.0), material=slate, parent=root, bevel=0.005, bevel_segments=1)
    # Subtle lower window-wall footrest shelf matching `01-giruno-1st-seat-sockets-1.jpg`
    add_box('window_lower_ledge', (0.14, 0.024, 0.72), (0.21, 0.16, 0.0), material=slate, parent=root, bevel=0.005, bevel_segments=1)

    # Named tabletop sockets on exact tabletop_main top surface (y = 0.661 + 0.014 = 0.675m above plinth)
    tbl_bounds = [-0.28, 0.28, -0.36, 0.36, 0.675]
    make_socket('socket_tea_service', (-0.12, 0.675, -0.14), rot_y=0.0, scale=1.0, parent=root, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': tbl_bounds})
    make_socket('socket_journal', (-0.12, 0.675, 0.14), rot_y=-0.28, scale=0.74, parent=root, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': tbl_bounds})
    make_socket('socket_lantern', (0.06, 0.675, -0.02), rot_y=0.25, scale=0.68, parent=root, extras={'hostSurface': 'Car02_HeroSoloTable', 'surfaceBounds': tbl_bounds})
    make_socket('socket_fern', (0.06, 0.675, 0.18), rot_y=0.42, scale=0.50, parent=root, extras={'hostSurface': 'Car02_Bay2SoloTable', 'surfaceBounds': tbl_bounds})
    make_socket('socket_laptop', (-0.05, 0.675, -0.12), rot_y=0.95, scale=1.0, parent=root, extras={'hostSurface': 'Car02_Bay2SoloTable', 'surfaceBounds': tbl_bounds})
    make_socket('socket_speaker', (-0.026, 0.675, 0.0), rot_y=0.42, scale=1.0, parent=root, extras={'hostSurface': 'Car02_Bay2PairTable', 'surfaceBounds': tbl_bounds})

    export_glb(os.path.join(out_dir, 'interior', 'lounge-table.glb'))


def build_bistro_bench(out_dir):
    """
    Authentic SBB Giruno Restaurant / Speisewagen Dark-Anthracite Upholstered Diner Bench (`bistro-bench.glb`, facing +Z, 100% NON-WOOD!):
    Faithfully modeled from `04-giruno-restaurant-context.jpg`:
      - Symmetric 0.72m wide 1-person booth bench (scales cleanly along X for 1.06m 2-person benches while aisle grab handles are mounted unstretched in CarriageBuilder!)
      - Recessed dark-charcoal pedestal base (`y = 0..0.34m`), thick softly contoured dark-anthracite leather/vinyl seat (`y = 0.35..0.46m`)
      - Tall upright slightly raked dark-anthracite upholstered backrest (`y = 0.45..1.06m`, rear shell at `z = -0.24m`)
      - Clean chamfered side cheeks & recessed dark rear shell for crisp back-to-back booth placement on the 0.58m white wall piers!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('BistroBenchRoot', (0, 0, 0))

    bench_uph = mats['bistro_bench_anthracite']  # Sleek dark-anthracite leather/vinyl diner upholstery (`04`!)
    slate = mats['matte_slate']                  # Recessed dark base plinth & rear structural backing
    alu = mats['theme_brass']                    # Subtle satin-aluminum base kick reveal

    # 1. Recessed Dark Matte-Charcoal Pedestal Base (`y = 0 .. 0.35m`, tucked cleanly for foot space)
    add_box('bench_plinth', (0.66, 0.33, 0.44), (0, 0.165, -0.02), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    add_box('bench_kick_alu', (0.67, 0.016, 0.45), (0, 0.014, -0.02), material=alu, parent=root, bevel=0.002, bevel_segments=1)

    # 2. Thick Contoured Dark-Anthracite Diner Seat Cushion (`y = 0.35 .. 0.46m`, depth `0.48m`)
    add_box('bench_seat_pad', (0.72, 0.112, 0.48), (0, 0.405, 0.045), rot=(-0.03, 0, 0), material=bench_uph, parent=root, bevel=0.028, bevel_segments=2)
    add_box('bench_seat_front_roll', (0.71, 0.094, 0.10), (0, 0.396, 0.258), rot=(0.12, 0, 0), material=bench_uph, parent=root, bevel=0.028, bevel_segments=2)

    # 3. Tall Slightly Raked Dark-Anthracite Upholstered Backrest (`y = 0.45 .. 1.06m`, rear face at `z = -0.24m`)
    back_tilt = -0.10
    add_box('bench_back_cushion', (0.72, 0.62, 0.125), (0, 0.755, -0.162), rot=(back_tilt, 0, 0), material=bench_uph, parent=root, bevel=0.026, bevel_segments=2)
    add_box('bench_back_crown', (0.72, 0.068, 0.118), (0, 1.036, -0.190), rot=(back_tilt, 0, 0), material=bench_uph, parent=root, bevel=0.024, bevel_segments=2)
    add_box('bench_rear_shell', (0.70, 0.66, 0.034), (0, 0.72, -0.228), rot=(back_tilt, 0, 0), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    # Slim dark side cheek panels enclosing the lower backrest flanks (`04-giruno-restaurant-context.jpg`)
    for sx in (-1, 1):
        add_box(f'bench_side_cheek_{sx:+.0f}', (0.026, 0.42, 0.24), (sx * 0.352, 0.56, -0.10), material=slate, parent=root, bevel=0.006, bevel_segments=1)

    # Named seat-top socket flush on bench_seat_pad top (y = 0.405 + 0.056 = 0.461m)
    make_socket(
        'socket_throw', (0.0, 0.461, 0.0), rot_y=0.06, scale=1.0, parent=root,
        extras={'hostSurface': 'Car07_Bay2SoloBenchB', 'surfaceBounds': [-0.36, 0.36, -0.24, 0.24, 0.461]},
    )

    export_glb(os.path.join(out_dir, 'interior', 'bistro-bench.glb'))


def build_sleeper_berth(out_dir, tiers=2):
    """
    Authentic ÖBB/SBB Nightjet New Generation Private Sleeper Compartment (`Abteil`, `sleeper-berth.glb`, 100% NON-WOOD!):
    Faithfully modeled from `08-nightjet-liegewagen-angle1.jpg`, `09-compartment-nightjet-new.jpg` & `10-compartment-oebb-abteil.jpg`:
      - Occupies ONE exact `2.20m` Nightjet bay (`lz = -1.10 .. +1.10`, `lx = -0.96 .. +0.96`, mounted at `x = -0.42`):
        - `lx = -0.96` aligns flush with `coach-sleeper.glb`'s `-X` wall (centered lower rectangular window `1.08m x 0.66m`,
          `y = 0.72 .. 1.38m`, flanked by solid white piers and topped by a 100% SOLID curved white upper wall!)
        - `lx = +0.96` forms the architectural sliding-glass corridor partition (`x = +0.54`)!
      - Facing lower berths (`y_top = 0.48`) & facing upper berths (`y_top = 1.40`) flanking the central pedestal breakfast table!
      - **Continuous Sculpted Curved Matte-White Upper-Bunk Arch Bridge** sweeping seamlessly from the left upper berth
        across the top of the `y = 1.38m` window frame into the right upper berth (`08` & `09`)!
      - **Recessed Illuminated Curved Overhead Alcove** recessed into the 100% SOLID curved upper wall above the arch bridge,
        with curved white center shelf, dual Swiss Type J power outlets & soft indirect cool-blue/white cove LED glow (`08` & `09`)!
      - Vertical Swiss power sockets + light switches + phone holders on BOTH solid white piers flanking the lower window (`08`)!
      - Wraparound dark-charcoal Kvadrat-wool bolsters, hanging bedside pockets, Nightjet Signal-Red blankets, white pillows & red emergency hammer!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperBerthRoot', (0, 0, 0))

    wall_white = mats['theme_wainscot']          # Crisp matte glacier-white composite walls, curved upper wall & arch bridge
    collar_grey = mats['nightjet_collar_grey']   # Cool matte-grey composite table rim, shelf lip & arch accents
    charcoal = mats['nordic_charcoal_wool']      # Dark charcoal Kvadrat wool mattresses & wraparound bolsters
    pocket_wool = mats['theme_acoustic_panel']   # Dark charcoal wool-felt hanging storage pockets
    blanket_red = mats['theme_headrest_accent']  # Iconic Nightjet Signal-Red folded blanket (live-themeable!)
    duvet_white = mats['nordic_duvet']           # Crisp hotel-white folded sheet & plump pillow
    table_white = mats['bistro_table_white']     # Matte light-stone pedestal tabletop & overhead shelf
    alu = mats['theme_brass']                    # Brushed anodized aluminum mullions, pocket rods & pedestal base
    slate = mats['matte_slate']                  # Dark charcoal berth badges, cupholders, pedestal column & socket faces
    swiss_white = mats['ext_swiss_white']        # Power socket faces & crisp numeral marks on dark badges
    swiss_red = mats['ext_swiss_red']            # Red emergency hammer accent (`10-compartment-oebb-abteil.jpg`)
    cove = mats['cove_led_warm']                 # Warm under-bunk & under-shelf spotlights
    alcove_led = mats['nightjet_alcove_led']     # Signature soft Nightjet indirect overhead alcove LED glow (`08` & `09`)
    glass = mats['glass_clear']                  # Tall clear sliding glass corridor partition & drinking glass
    frosted = mats['frosted_glass']              # Subtle etched privacy band on corridor glass door
    water_blue = mats['nightjet_water_blue']     # Alpine mineral water bottle cap & water tint
    perf_wall = mats['theme_ceiling']            # Subtle micro-perforated acoustic side-wall accent (`08`)

    # 1. Transverse Matte-White Compartment Partition Bulkheads (`lz = -1.08` & `+1.08`, exact 2.20m Nightjet bay pitch!)
    for s_z in (-1, 1):
        wz = s_z * 1.08
        in_z = wz - s_z * 0.024
        add_box(f'abteil_wall_{s_z:+.0f}', (1.92, 2.12, 0.044), (0.0, 1.06, wz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'abteil_base_{s_z:+.0f}', (1.88, 0.060, 0.018), (0.0, 0.030, in_z), material=slate, parent=root, bevel=0.002, bevel_segments=1)
        # Subtle micro-perforated lower acoustic trim band along side wall (`08-nightjet-liegewagen-angle1.jpg`)
        add_box(f'abteil_perf_panel_{s_z:+.0f}', (1.56, 0.42, 0.008), (-0.08, 0.98, in_z - s_z * 0.004), material=perf_wall, parent=root, bevel=0.002, bevel_segments=1)

        # Wraparound Dark Charcoal Kvadrat-Wool Backrest Bolsters (`08` & `09`!)
        add_box(f'low_back_pad_{s_z:+.0f}', (1.76, 0.34, 0.046), (-0.02, 0.65, in_z - s_z * 0.022), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        add_box(f'low_win_cheek_{s_z:+.0f}', (0.052, 0.34, 0.68), (-0.91, 0.65, s_z * 0.72), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        # Upper backrest bolster + window-end wrap bolster (`09-compartment-nightjet-new.jpg`!)
        add_box(f'up_back_pad_{s_z:+.0f}', (1.76, 0.28, 0.044), (-0.02, 1.54, in_z - s_z * 0.022), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        add_box(f'up_win_cheek_{s_z:+.0f}', (0.050, 0.28, 0.56), (-0.91, 1.54, s_z * 0.78), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)

        # Hanging Charcoal Wool-Felt Bedside Storage Pockets on brushed-aluminum wall rods (`08`, `09`, `10`!)
        for p_idx, py in enumerate((0.94, 1.84)):
            px = -0.34 if p_idx == 0 else -0.40
            add_box(f'pocket_body_{s_z:+.0f}_{p_idx}', (0.34, 0.22, 0.026), (px, py, in_z - s_z * 0.014), material=pocket_wool, parent=root, bevel=0.008, bevel_segments=1)
            add_box(f'pocket_flap_{s_z:+.0f}_{p_idx}', (0.32, 0.11, 0.014), (px, py - 0.045, in_z - s_z * 0.026), material=charcoal, parent=root, bevel=0.005, bevel_segments=1)
            add_cylinder(f'pocket_rod_{s_z:+.0f}_{p_idx}', 0.006, 0.36, (px, py + 0.11, in_z - s_z * 0.012), rot=(0, 0, math.pi * 0.5), segments=8, material=alu, parent=root)

        # Round Dark-Charcoal Berth-Number Badges (`91`/`92` lower, `83`/`84` upper)
        for b_idx, by_b in enumerate((1.02, 1.86)):
            add_cylinder(f'badge_{s_z:+.0f}_{b_idx}', 0.026, 0.008, (-0.64, by_b, in_z - s_z * 0.004), rot=(math.pi * 0.5, 0, 0), segments=12, material=slate, parent=root)
            add_box(f'badge_num_{s_z:+.0f}_{b_idx}', (0.022, 0.012, 0.004), (-0.64, by_b, in_z - s_z * 0.009), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

        # Vertical Swiss Power Socket + Light-Switch + Phone-Holder Consoles on BOTH Solid Matte-White Window Piers (`08`!)
        pz_sock = s_z * 0.78
        add_box(f'pier_sock_plate_{s_z:+.0f}', (0.024, 0.34, 0.135), (-0.938, 1.04, pz_sock), material=swiss_white, parent=root, bevel=0.005, bevel_segments=1)
        add_box(f'pier_phone_cradle_{s_z:+.0f}', (0.028, 0.125, 0.095), (-0.922, 1.14, pz_sock), material=collar_grey, parent=root, bevel=0.004, bevel_segments=1)
        add_box(f'pier_phone_slot_{s_z:+.0f}', (0.016, 0.092, 0.070), (-0.910, 1.14, pz_sock), material=slate, parent=root, bevel=0.002, bevel_segments=1)
        add_box(f'pier_swiss_outlet_{s_z:+.0f}', (0.016, 0.115, 0.088), (-0.924, 0.96, pz_sock), material=collar_grey, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pier_outlet_recess_{s_z:+.0f}', (0.010, 0.072, 0.056), (-0.916, 0.96, pz_sock), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    # Signature Upright Soft Charcoal Corner Backrest Cushion on `+Z` lower berth (`08-nightjet-liegewagen-angle1.jpg`!)
    add_sculpted_cushion(
        'low_corner_backrest', (0.12, 0.38, 0.28),
        pos=(-0.83, 0.67, 0.44), crown=0.016, material=charcoal, parent=root, subsurf=0
    )

    # Signature Red Emergency Hammer mounted cleanly on the `+Z` white wall beside the window (`10-compartment-oebb-abteil.jpg`)
    add_box('hammer_mount', (0.068, 0.145, 0.024), (-0.78, 1.14, 1.042), material=slate, parent=root, bevel=0.004, bevel_segments=1)
    add_box('hammer_handle_red', (0.024, 0.132, 0.020), (-0.77, 1.13, 1.028), material=swiss_red, parent=root, bevel=0.004, bevel_segments=1)
    add_box('hammer_head_red', (0.072, 0.026, 0.022), (-0.78, 1.19, 1.028), material=swiss_red, parent=root, bevel=0.004, bevel_segments=1)

    # 2. Facing Lower Berths (`lz = -0.71` & `+0.71`, width `0.68m`, mattress top `y = 0.48`) + Iconic Nightjet Red Blankets & Pillows
    for s_z in (-1, 1):
        bz = s_z * 0.71
        inner_edge_z = s_z * 0.37
        add_box(f'low_plinth_{s_z:+.0f}', (1.76, 0.32, 0.64), (-0.02, 0.16, bz + s_z * 0.02), material=slate, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'low_deck_{s_z:+.0f}', (1.82, 0.062, 0.68), (-0.02, 0.352, bz), material=wall_white, parent=root, bevel=0.010, bevel_segments=1)
        add_box(f'low_trim_{s_z:+.0f}', (1.82, 0.016, 0.018), (-0.02, 0.322, inner_edge_z), material=collar_grey, parent=root, bevel=0.003, bevel_segments=1)

        # Tailored Dark-Charcoal Kvadrat Wool Mattress (top y = 0.48)
        add_box(f'low_mattress_{s_z:+.0f}', (1.78, 0.105, 0.66), (-0.02, 0.430, bz), material=charcoal, parent=root, bevel=0.024, bevel_segments=2)

        # Iconic Nightjet Signal-Red Folded Blanket + Neatly Folded Crisp White Sheet + Plump White Pillow (`10-compartment-oebb-abteil.jpg`!)
        add_sculpted_cushion(
            f'low_red_blanket_{s_z:+.0f}', (0.86, 0.042, 0.56),
            pos=(-0.34, 0.500, bz + s_z * 0.02), crown=0.011, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'low_white_sheet_{s_z:+.0f}', (0.44, 0.032, 0.38),
            pos=(-0.16, 0.530, bz), crown=0.007, material=duvet_white, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'low_pillow_{s_z:+.0f}', (0.40, 0.105, 0.30),
            pos=(-0.54, 0.565, bz + s_z * 0.12), rot=(s_z * -0.20, 0, -0.14),
            crown=0.022, material=duvet_white, parent=root, subsurf=0
        )

    # 3. Facing Upper Berths (`lz = -0.71` & `+0.71`, deck `y = 1.29`, mattress top `y = 1.40`)
    #    + CONTINUOUS SCULPTED CURVED MATTE-WHITE UPPER-BUNK ARCH BRIDGE (`08-nightjet-liegewagen-angle1.jpg` & `09`!)
    arch_bridge_poly = [
        (-1.05, 1.28),
        (-0.58, 1.28),
        (-0.50, 1.33),
        (-0.43, 1.38),
        (-0.34, 1.41),
        (0.34, 1.41),
        (0.43, 1.38),
        (0.50, 1.33),
        (0.58, 1.28),
        (1.05, 1.28),
        (1.05, 1.43),
        (0.54, 1.43),
        (0.46, 1.46),
        (0.41, 1.52),
        (0.37, 1.60),
        (0.33, 1.66),
        (-0.33, 1.66),
        (-0.37, 1.60),
        (-0.41, 1.52),
        (-0.46, 1.46),
        (-0.54, 1.43),
        (-1.05, 1.43),
    ]
    # Continuous curved matte-white arch bridge sweeping over the y=1.38m window top (`lx = -0.94 .. -0.56`)!
    add_extruded_polygon_x(
        'up_continuous_arch_bridge', arch_bridge_poly, 0.38,
        pos=(-0.75, 0.0, 0.0), material=wall_white, parent=root, bevel=0.010, bevel_segments=1
    )
    # Dark charcoal lower arch rubber lip & center window-head vertical housing under the arch bridge (`08` & `09`!)
    add_box('arch_center_column', (0.14, 0.25, 0.22), (-0.78, 1.52, 0.0), material=collar_grey, parent=root, bevel=0.008, bevel_segments=1)
    add_box('arch_window_dark_trim', (0.06, 0.022, 0.84), (-0.60, 1.395, 0.0), material=slate, parent=root, bevel=0.004, bevel_segments=1)
    # Dark round accent grommets on left/right cheeks of the sculpted arch bridge (`08` & `09`!)
    for s_z in (-1, 1):
        add_cylinder(f'arch_cheek_dot_{s_z:+.0f}', 0.018, 0.012, (-0.56, 1.58, s_z * 0.36), rot=(0, 0, math.pi * 0.5), segments=10, material=slate, parent=root)

    for s_z in (-1, 1):
        bz = s_z * 0.71
        rail_z = s_z * 0.37
        if tiers == 3:
            # Two transverse stacks of three. Guard hoops face the centre aisle.
            for deck in (.922,1.515):
                add_box('bunk_deck',(1.80,.052,.63),(-.02,deck,bz),material=wall_white,parent=root,bevel=.012)
                add_box('bunk_pad',(1.78,.08,.62),(-.02,deck+.066,bz),material=mats['theme_upholstery_primary'],
                        parent=root,bevel=.028)
                add_sculpted_cushion('bunk_pillow',(.46,.088,.35),(-.49,deck+.154,bz),
                                     crown=.012,material=duvet_white,parent=root,subsurf=0)
                add_sculpted_cushion('bunk_quilt',(.67,.064,.50),(.44,deck+.14,bz),
                                     crown=.01,material=duvet_white,parent=root,subsurf=0)
                add_tube('safety_hoop',[(-.43,deck,rail_z),(-.43,deck+.23,rail_z),(-.39,deck+.27,rail_z),
                                         (.05,deck+.27,rail_z),(.09,deck+.23,rail_z),(.09,deck,rail_z)],
                         radius=.015,radial_segments=8,material=alu,parent=root)
                add_box('berth_reading_light',(.25,.012,.042),(-.38,deck-.028,bz),
                        material=cove,parent=root,bevel=.005)
            for r in range(4):
                add_box('step',(.15,.035,.19),(.78,.305+r*.31,s_z*.35),material=alu,parent=root,bevel=.012)
            continue
        # Upper berth platform deck
        add_box(f'up_deck_{s_z:+.0f}', (1.82, 0.062, 0.68), (-0.02, 1.305, bz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
        # Continuous matte-white safety rail fascia running from arch bridge (`lx = -0.56`) to corridor (`lx = +0.86`)
        add_box(f'up_rail_fascia_{s_z:+.0f}', (1.44, 0.145, 0.034), (0.15, 1.358, rail_z), material=wall_white, parent=root, bevel=0.007, bevel_segments=1)
        # Dark anodized bottom rubber lip beneath the white safety rail (`08`, `09`, `10`)
        add_cylinder(
            f'up_rail_lip_{s_z:+.0f}', 0.013, 1.80,
            (-0.02, 1.280, rail_z - s_z * 0.008), rot=(0, 0, math.pi * 0.5),
            segments=10, material=slate, parent=root
        )
        # Round charcoal berth-number badge `44` on white safety rail face
        add_cylinder(
            f'rail_badge_{s_z:+.0f}', 0.032, 0.008,
            (-0.06, 1.365, rail_z - s_z * 0.019), rot=(math.pi * 0.5, 0, 0),
            segments=12, material=slate, parent=root
        )
        add_box(
            f'rail_badge_num_{s_z:+.0f}', (0.028, 0.014, 0.004),
            (-0.06, 1.365, rail_z - s_z * 0.024), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1
        )

        # Dark charcoal wool mattress + Nightjet Signal-Red folded blanket + crisp white sheet + plump white pillow (`09`)
        add_box(f'up_mattress_{s_z:+.0f}', (1.76, 0.095, 0.64), (-0.02, 1.378, bz), material=charcoal, parent=root, bevel=0.022, bevel_segments=2)
        add_sculpted_cushion(
            f'up_red_blanket_{s_z:+.0f}', (1.06, 0.042, 0.56),
            pos=(-0.22, 1.442, bz), crown=0.011, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'up_white_sheet_{s_z:+.0f}', (0.54, 0.032, 0.38),
            pos=(-0.10, 1.472, bz - s_z * 0.02), crown=0.007, material=duvet_white, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'up_pillow_{s_z:+.0f}', (0.38, 0.105, 0.30),
            pos=(0.56, 1.490, bz + s_z * 0.06), rot=(s_z * -0.18, 0, 0.24),
            crown=0.022, material=duvet_white, parent=root, subsurf=0
        )

        # Warm recessed under-bunk reading glow strip lighting the lower berth cleanly (`10`)
        add_box(f'low_reading_led_{s_z:+.0f}', (0.62, 0.014, 0.022), (-0.34, 1.268, bz + s_z * 0.20), material=cove, parent=root, bevel=0.002, bevel_segments=1)

    # 4. Central Pedestal Breakfast Table (`08-nightjet-liegewagen-angle1.jpg`!) + Cupholder, Water Bottle & Glass
    add_box('abteil_table_top', (0.56, 0.026, 0.40), (-0.46, 0.668, 0.0), material=table_white, parent=root, bevel=0.012, bevel_segments=2)
    add_box('abteil_table_rim', (0.576, 0.020, 0.418), (-0.46, 0.658, 0.0), material=collar_grey, parent=root, bevel=0.006, bevel_segments=1)
    # Sculpted central dark-slate pedestal column + brushed-aluminum floor flange (`08-nightjet-liegewagen-angle1.jpg`!)
    add_cylinder('abteil_table_pedestal', 0.066, 0.64, (-0.46, 0.33, 0.0), segments=14, material=slate, parent=root)
    add_cylinder('abteil_table_flange', 0.118, 0.024, (-0.46, 0.012, 0.0), radius_top=0.088, segments=14, material=alu, parent=root)
    # Recessed dark-grey circular cupholders near window edge
    for cz in (-0.11, 0.11):
        add_cylinder(f'table_cupholder_{cz:+.2f}', 0.036, 0.005, (-0.64, 0.681, cz), segments=12, material=collar_grey, parent=root)
        add_cylinder(f'table_cupwell_{cz:+.2f}', 0.030, 0.006, (-0.64, 0.682, cz), segments=12, material=slate, parent=root)
    # Alpine mineral water bottle + clear tumbler glass sitting neatly at the window end of the table (`10`)
    bottle_prof = [
        (0.001, 0.0), (0.028, 0.0), (0.030, 0.012), (0.029, 0.112),
        (0.024, 0.150), (0.013, 0.178), (0.013, 0.194), (0.001, 0.194),
    ]
    add_lathe('water_bottle', bottle_prof, segments=12, pos=(-0.64, 0.682, 0.11), material=glass, parent=root, smooth=True)
    add_cylinder('water_bottle_fill', 0.026, 0.102, (-0.64, 0.736, 0.11), segments=12, material=water_blue, parent=root)
    add_cylinder('water_bottle_cap', 0.015, 0.018, (-0.64, 0.880, 0.11), segments=10, material=water_blue, parent=root)
    add_cylinder('water_glass', 0.026, 0.078, (-0.64, 0.721, -0.11), radius_top=0.030, segments=12, material=glass, parent=root)

    # 5. RECESSED ILLUMINATED CURVED OVERHEAD ALCOVE + CURVED SHELF & DUAL SWISS OUTLETS (`08` & `09`!)
    #    100% SOLID matte-white canted upper outer wall behind the alcove — ZERO open glass above y = 1.38m!
    #    Curved matte-white overhead shelf resting seamlessly atop the continuous arch bridge (`y = 1.67m`)!
    add_box('alcove_center_shelf', (0.34, 0.028, 0.62), (-0.75, 1.674, 0.0), material=table_white, parent=root, bevel=0.009, bevel_segments=2)
    add_box('alcove_shelf_rim', (0.354, 0.020, 0.636), (-0.75, 1.666, 0.0), material=collar_grey, parent=root, bevel=0.005, bevel_segments=1)
    # Recessed warm spotlight under the center arch bridge (`10`)
    add_cylinder('alcove_under_spot_ring', 0.032, 0.008, (-0.74, 1.396, 0.0), segments=10, material=alu, parent=root)
    add_cylinder('alcove_under_spot_led', 0.022, 0.010, (-0.74, 1.394, 0.0), segments=10, material=cove, parent=root)

    # Solid Matte-White Canted Upper Wall Flanks surrounding the Recessed Illuminated Alcove (`lz = -1.06 .. -0.50` & `+0.50 .. +1.06`)
    for s_z in (-1, 1):
        add_box(
            f'upper_solid_canted_flank_{s_z:+.0f}', (0.068, 0.74, 0.58),
            (-0.87, 1.77, s_z * 0.78), rot=(0, 0, -0.14),
            material=wall_white, parent=root, bevel=0.008, bevel_segments=1
        )
    # Sculpted Rounded-Corner Matte-White Recessed Alcove Surround (`08-nightjet-liegewagen-angle1.jpg` & `09`!)
    add_rounded_frame(
        'alcove_rounded_niche_frame', inner_w=0.94, inner_h=0.35,
        frame_w=0.075, depth=0.14, corner_r=0.088, corner_seg=4,
        pos=(-0.875, 1.845, 0.0), rot=(0, math.pi * 0.5, 0),
        material=wall_white, parent=root, bevel=0.006
    )
    # Solid curved upper brow header above the recessed alcove (`y = 2.02 .. 2.13`)
    add_box('alcove_upper_brow', (0.20, 0.12, 2.12), (-0.84, 2.075, 0.0), rot=(0, 0, -0.10), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    # 100% Solid Matte-White Recessed Alcove Back Wall (`lx = -0.945`, `y = 1.62 .. 2.06`, `lz = -0.56 .. +0.56`)
    add_box('alcove_back_solid_white', (0.048, 0.46, 1.14), (-0.945, 1.84, 0.0), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    # Signature Indirect Cool-Blue / Soft-White Nightjet Recessed Alcove LED Cove Strip tucked neatly inside upper rounded lip (`08` & `09`!)
    add_box('alcove_indirect_led_bar', (0.042, 0.022, 0.80), (-0.895, 2.008, 0.0), material=alcove_led, parent=root, bevel=0.004, bevel_segments=1)

    # Rounded White Dual Swiss Type J Power-Socket Boss right behind the curved center shelf (`09-compartment-nightjet-new.jpg`!)
    add_box('up_socket_boss', (0.056, 0.088, 0.40), (-0.905, 1.725, 0.0), material=wall_white, parent=root, bevel=0.014, bevel_segments=2)
    for sz in (-0.11, 0.11):
        add_box(f'up_socket_box_{sz:+.2f}', (0.018, 0.058, 0.13), (-0.876, 1.725, sz), material=swiss_white, parent=root, bevel=0.004, bevel_segments=1)
        add_box(f'up_socket_face_{sz:+.2f}', (0.010, 0.036, 0.084), (-0.866, 1.725, sz), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    # 6. Architectural Sliding-Glass Corridor Partition (`lx = +0.94`, `lz = -1.08 .. +1.08`)
    #    Split cleanly into fixed flanking panels (`lz = ±0.74`) + animated center sliding door (`comp_door_leaf_a`)!
    flank = make_group('compartment_flank', parent=root) if tiers == 3 else root
    part_x = 0.94
    add_box('corr_part_header', (0.054, 0.14, 2.16), (part_x, 2.05, 0.0), material=wall_white, parent=flank, bevel=0.006, bevel_segments=1)
    for mz in (-1.06, -0.42, 0.42, 1.06):
        add_box(f'corr_mullion_{mz:+.2f}', (0.044, 2.08, 0.040), (part_x, 1.04, mz), material=alu, parent=flank, bevel=0.004, bevel_segments=1)
    for fz in (-0.74, 0.74):
        add_box(f'corr_part_base_{fz:+.2f}', (0.050, 0.34, 0.64), (part_x, 0.17, fz), material=wall_white, parent=flank, bevel=0.006, bevel_segments=1)
        add_box(f'corr_glass_side_{fz:+.2f}', (0.012, 1.62, 0.62), (part_x, 1.16, fz), material=glass, parent=flank, bevel=0.0, smooth=False)
        add_box(f'corr_frost_side_{fz:+.2f}', (0.016, 0.34, 0.60), (part_x, 1.06, fz), material=frosted, parent=flank, bevel=0.0, smooth=False)
    comp_door_a = make_group('comp_door_leaf_a', (0, 0, 0), parent=root)
    add_box('corr_door_base', (0.044, 0.34, 0.82), (part_x, 0.17, 0.0), material=wall_white, parent=comp_door_a, bevel=0.006, bevel_segments=1)
    add_box('corr_door_glass', (0.012, 1.62, 0.80), (part_x, 1.16, 0.0), material=glass, parent=comp_door_a, bevel=0.0, smooth=False)
    add_box('corr_door_frost', (0.016, 0.34, 0.78), (part_x, 1.06, 0.0), material=frosted, parent=comp_door_a, bevel=0.0, smooth=False)
    add_box('corr_door_stile_l', (0.036, 1.96, 0.028), (part_x, 0.99, -0.40), material=alu, parent=comp_door_a, bevel=0.003, bevel_segments=1)
    add_box('corr_door_stile_r', (0.036, 1.96, 0.028), (part_x, 0.99, 0.40), material=alu, parent=comp_door_a, bevel=0.003, bevel_segments=1)
    add_box('corr_door_top_rail', (0.036, 0.032, 0.82), (part_x, 1.96, 0.0), material=alu, parent=comp_door_a, bevel=0.003, bevel_segments=1)
    for hx_off in (-0.034, 0.034):
        add_cylinder(f'corr_door_handle_{hx_off:+.3f}', 0.010, 0.46, (part_x + hx_off, 1.12, 0.32), segments=8, material=alu, parent=comp_door_a)

    # 7. Authoritative Named Surface & Rail Sockets (single source of truth in compartment-local glTF space!)
    # Pedestal breakfast table top: abteil_table_top center=(-0.46, 0.668, 0.0), size=(0.56, 0.026, 0.40) -> topY=0.681
    abteil_tbl = [-0.74, -0.18, -0.20, 0.20, 0.681]
    make_socket('socket_tea_service', (-0.46, 0.681, 0.08), rot_y=0.0, scale=0.62, parent=root, extras={'hostSurface': 'Car04_HeroPedestalTable', 'surfaceBounds': abteil_tbl})
    make_socket('socket_journal', (-0.34, 0.681, -0.08), rot_y=-0.18, scale=0.56, parent=root, extras={'hostSurface': 'Car04_HeroPedestalTable', 'surfaceBounds': abteil_tbl})
    make_socket('socket_fern', (-0.42, 0.681, 0.0), rot_y=0.45, scale=0.60, parent=root, extras={'hostSurface': 'Car04_AdjPedestalTable', 'surfaceBounds': abteil_tbl})
    # Curved overhead arch-bridge shelf: alcove_center_shelf center=(-0.75, 1.674, 0.0), size=(0.34, 0.028, 0.62) -> topY=1.688
    alcove_shf = [-0.92, -0.58, -0.31, 0.31, 1.688]
    make_socket('socket_lantern', (-0.71, 1.688, 0.18), rot_y=0.18, scale=0.48, parent=root, extras={'hostSurface': 'Car04_HeroAlcoveShelf', 'surfaceBounds': alcove_shf})
    make_socket('socket_speaker', (-0.71, 1.688, -0.14), rot_y=math.pi * 0.5, scale=0.54, parent=root, extras={'hostSurface': 'Car04_HeroAlcoveShelf', 'surfaceBounds': alcove_shf})
    # Lower berth mattresses: low_mattress topY=0.430+0.0525=0.4825 (~0.483)
    make_socket('socket_throw', (0.50, 0.483, 0.72), rot_y=-0.14, scale=0.78, parent=root, extras={'hostSurface': 'Car04_HeroLowerBerthPosZ', 'surfaceBounds': [-0.91, 0.87, 0.38, 1.04, 0.483]})
    make_socket('socket_laptop', (0.06, 0.483, -0.70), rot_y=0.82, scale=0.80, parent=root, extras={'hostSurface': 'Car04_AdjLowerBerthNegZ', 'surfaceBounds': [-0.91, 0.87, -1.04, -0.38, 0.483]})
    # Corridor glass-partition privacy curtain rail (`lx = +0.895` -> carriage `x = +0.475`, strictly parallel to Z!)
    make_socket('socket_corridor_curtain', (0.895, 1.965, 1.02), rot_y=0.0, scale=1.0, parent=root, extras={'hostSurface': 'Car04_CorridorCurtainRail', 'spanZ': 2.04, 'height': 1.62})

    filename = 'sleeper-six.glb' if tiers == 3 else 'sleeper-berth.glb'
    export_glb(os.path.join(out_dir, 'interior', filename))


def build_sleeper_minicabin(out_dir):
    """
    Authentic ÖBB/SBB Nightjet New Generation Two-Tier Stacked Solo `Mini Cabins` + Locker/Stair Column
    (`sleeper-minicabin.glb`, exact `2.20m` pitch `lz = -1.10 .. +1.10`, `lx = -0.96 .. +0.96`, 100% NON-WOOD!):
    Faithfully modeled from `06-nightjet-minicabin-blue-inside.jpg`, `07-sleeper-nightjet-minicabins.jpg` & `08-sleeper-nightjet-minicabin-inside.jpg`:
      - Pod Pair (`lz = -1.08 .. +0.36`, interior `lz = -1.02 .. +0.30`, Lower `y = 0.06..1.10`, Upper `y = 1.16..2.12`):
        * **100% Solid Enclosed White Capsule Outer `-X` End Wall (`lx = -0.935`)** with exact small vertical rounded-rectangle
          private window cutouts (`0.44m x 0.48m` at `lz = -0.14`: Lower `y = 0.50..0.98`, Upper `y = 1.48..1.96`) aligned
          to the millimeter with `coach-sleeper.glb`!
        * Flush rounded-rectangle interior window bezel, slim roll-down blind cassette, and **RED EMERGENCY HAMMER mounted
          horizontally directly above each small window** (`06-nightjet-minicabin-blue-inside.jpg`)!
        * **Black Illuminated Digital Climate/Light Control Touch Panel** on upper-left (`+Z`) wall (`06`)!
        * **Micro-Perforated Alpine-Mountain-Peak Silhouette** sculpted on the white right (`-Z`) inner capsule wall (`06` & `07`)!
        * **Continuous Indirect Ceiling LED Cove Strip** running cleanly along the upper-right ceiling edge + ceiling vents/downlights (`06`)!
        * **Swiss Power Socket Console + Dark Charcoal Fabric Storage Pouch** near the window end on the right wall (`06`)!
        * Dark charcoal wool mattress & wraparound bolster, recessed light-stone left floor strip with circular service caps,
          Nightjet Signal-Red folded blanket + crisp white sheet + plump white pillow, and **rounded-corner folding breakfast tray**
          with recessed cupholder, white lidded travel coffee cup & golden breakfast roll (`08-sleeper-nightjet-minicabin-inside.jpg`)!
        * Corridor-facing `+X` portal (`07`): rounded matte-grey entry collars, glossy black RFID readers with cyan LED dot & oval
          `13`/`14` badges, sliding privacy door handles & recessed fluted shutter!
      - Locker & Pull-Out Stair Column (`lz = +0.36 .. +1.08`, width `0.72m`, center `lz = +0.72`):
        * Twin upper shoe lockers (`13`/`14`), twin luggage lockers, curved matte-grey grab rails, 3 staggered black-tread
          pull-out climbing steps & matte-black vertical climbing handrail (`07`)!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperMiniCabinRoot', (0, 0, 0))

    wall_white = mats['theme_wainscot']          # Crisp matte glacier-white enclosed capsule & locker shell
    comp_trim = mats['theme_wood']               # Cool off-white architectural composite outer cheek trim (NON-WOOD!)
    collar_grey = mats['nightjet_collar_grey']   # Signature rounded matte-grey Nightjet entry collars
    perf_wall = mats['theme_ceiling']            # Micro-perforated white acoustic alpine-peak silhouette accent
    charcoal = mats['nordic_charcoal_wool']      # Dark charcoal wool mattress & wraparound corner bolster
    bolster = mats['theme_acoustic_panel']       # Dark charcoal acoustic backrest bolster & hanging wall pouch
    blanket_red = mats['theme_headrest_accent']  # Iconic Nightjet Signal-Red folded blanket (live-themeable!)
    duvet_white = mats['nordic_duvet']           # Crisp hotel-white folded sheet & plump pillow
    table_white = mats['bistro_table_white']     # Rounded-corner folding breakfast tray top & recessed left floor strip
    alu = mats['theme_brass']                    # Brushed aluminum sliding door tracks & window blind cassette
    slate = mats['matte_slate']                  # Glossy black RFID reader, digital touch panel, handles, oval badges
    rubber = mats['ext_rubber']                  # Dark non-slip rubber climbing step treads
    swiss_white = mats['ext_swiss_white']        # Travel coffee cup + lid, serving tray, Swiss sockets, badge numbers
    swiss_red = mats['ext_swiss_red']            # Red emergency hammer mounted directly above each small capsule window!
    pastry = mats['pastry_golden']               # Crusty golden Austrian/Swiss breakfast roll (`08`!)
    cove = mats['cove_led_warm']                 # Warm downlight & indirect accent
    alcove_led = mats['nightjet_alcove_led']     # Luminous Nightjet continuous ceiling cove LED strip (`06`!)
    rfid_led = mats['cab_console_glow']          # Soft cyan/white RFID & digital touch-panel status indicators

    # Helper: sculpted rounded-corner matte-grey Nightjet entry collar wrapping the corridor portal (`lx = +0.94`, `lz = -1.06 .. +0.34`)
    def add_rounded_collar(name_prefix, y_bot, y_top):
        yc = (y_bot + y_top) * 0.5
        path_xz = [
            (0.42, -1.06),
            (0.74, -1.06),
            (0.86, -1.02),
            (0.92, -0.94),
            (0.94, -0.82),
            (0.94, 0.16),
            (0.91, 0.26),
            (0.84, 0.33),
            (0.72, 0.36),
        ]
        secs = []
        n = len(path_xz)
        for i, (px, pz) in enumerate(path_xz):
            if i == 0:
                tx, tz = path_xz[1][0] - px, path_xz[1][1] - pz
            elif i == n - 1:
                tx, tz = px - path_xz[i - 1][0], pz - path_xz[i - 1][1]
            else:
                tx, tz = path_xz[i + 1][0] - path_xz[i - 1][0], path_xz[i + 1][1] - path_xz[i - 1][1]
            tlen = max(1e-5, math.hypot(tx, tz))
            nx, nz = -tz / tlen, tx / tlen
            thick = 0.085
            ix, iz = px + nx * thick, pz + nz * thick
            secs.append([
                (px, y_bot, pz),
                (px + (nx * -0.008), yc, pz + (nz * -0.008)),
                (px, y_top, pz),
                (ix, y_top, iz),
                (ix, y_bot, iz),
            ])
        add_loft(
            f'{name_prefix}_band', secs, closed_ring=True, cap_start=True, cap_end=True,
            material=collar_grey, parent=root, smooth=True, smooth_angle_deg=55.0
        )

    # 1. Enclosed Solid White Capsule Shell Structure (`lz = -1.08 .. +0.36`, center `-0.36`, width `1.44m`)
    add_box('pod_wall_neg_z', (1.88, 2.12, 0.048), (-0.01, 1.06, -1.056), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('pod_wall_pos_z', (1.88, 2.12, 0.048), (-0.01, 1.06, 0.336), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)

    # 100% SOLID Enclosed Outer `-X` Capsule End Wall (`lx = -0.935`) with EXACT small vertical window openings (`0.44m x 0.48m` at `lz = -0.14`)!
    # Wall center `world_z = -0.36`, `rot_y = +pi/2` => hole `cx = -0.36 - (-0.14) = -0.22`!
    pod_outer_holes = [
        (-0.22, 0.74 - 1.06, 0.44, 0.48),  # Lower Mini Cabin window (`y = 0.50 .. 0.98`)
        (-0.22, 1.72 - 1.06, 0.44, 0.48),  # Upper Mini Cabin window (`y = 1.48 .. 1.96`)
    ]
    add_wall_with_openings(
        'pod_outer_solid_wall', 1.44, 2.12, 0.048, pod_outer_holes,
        pos=(-0.935, 1.06, -0.36), rot=(0, math.pi * 0.5, 0),
        material=wall_white, parent=root, uv_scale=0.5, bevel=0.006
    )

    # Pod horizontal decks (lower floor `0.00..0.06`, mid separator `1.08..1.16`, upper roof `2.10..2.15`)
    add_box('pod_deck_lower', (1.86, 0.060, 1.38), (-0.01, 0.030, -0.36), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_deck_mid', (1.86, 0.072, 1.38), (-0.01, 1.124, -0.36), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('pod_roof_cap', (1.86, 0.052, 1.42), (-0.01, 2.126, -0.36), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)

    # Signature Rounded Matte-Grey Composite Entry Collars (`07-sleeper-nightjet-minicabins.jpg`!)
    add_rounded_collar('collar_lower', 0.006, 0.130)
    add_rounded_collar('collar_mid', 1.045, 1.205)
    add_rounded_collar('collar_top', 2.065, 2.135)

    # Corridor-Facing `+X` Portal Frame, Anodized Sliding Tracks, Grab Handles, Glossy Black RFID Readers & Oval `13`/`14` Badges!
    add_box('pod_door_track_posz', (0.14, 2.08, 0.056), (0.85, 1.06, 0.30), material=alu, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_outer_fascia_negz', (0.24, 2.06, 0.048), (0.81, 1.06, -1.045), material=comp_trim, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_outer_alu_edge', (0.024, 2.06, 0.056), (0.932, 1.06, -1.045), material=alu, parent=root, bevel=0.003, bevel_segments=1)

    for h_idx, hy in enumerate((0.56, 1.62)):
        add_cylinder(f'pod_door_handle_{h_idx}', 0.010, 0.42, (0.932, hy, 0.245), segments=8, material=slate, parent=root)
        for dy in (-0.18, 0.18):
            add_box(f'pod_door_hbrk_{h_idx}_{dy:+.2f}', (0.036, 0.018, 0.018), (0.914, hy + dy, 0.245), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    for r_idx, ry in enumerate((0.70, 1.48)):
        add_box(f'rfid_reader_{r_idx}', (0.026, 0.165, 0.068), (0.942, ry, -1.025), material=slate, parent=root, bevel=0.005, bevel_segments=1)
        add_box(f'rfid_led_{r_idx}', (0.010, 0.010, 0.018), (0.954, ry + 0.064, -1.025), material=rfid_led, parent=root, bevel=0.001, bevel_segments=1)
        add_box(f'rfid_icon_{r_idx}', (0.008, 0.022, 0.022), (0.954, ry - 0.048, -1.025), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)
        add_cylinder(f'pod_oval_badge_{r_idx}', 0.036, 0.010, (0.944, ry - 0.132, -1.025), rot=(0, 0, math.pi * 0.5), segments=14, material=slate, parent=root)
        add_box(f'pod_oval_num_{r_idx}', (0.006, 0.022, 0.036), (0.950, ry - 0.132, -1.025), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # 2. Inside BOTH Lower (`by = 0.06`, `ceil_y = 1.088`, `win_cy = 0.74`) & Upper (`by = 1.16`, `ceil_y = 2.100`, `win_cy = 1.72`) Mini Cabins (`06` & `08-inside`!)
    # Sculpted Alpine-Mountain-Peak Silhouette profile in local `(X, Y)` (extruded along Z via `add_extruded_polygon_x` rotated +90 deg around Y!)
    # Note: with `rot = (0, +pi/2, 0)`, local `(z_poly, y_poly)` maps to `x = +z_poly, y = y_poly`!
    alpine_peak_poly_rel = [
        (-0.84, 0.00),
        (-0.84, 0.24),
        (-0.62, 0.44),
        (-0.46, 0.30),
        (-0.24, 0.56),
        (-0.04, 0.36),
        (0.18, 0.48),
        (0.42, 0.26),
        (0.64, 0.38),
        (0.78, 0.22),
        (0.78, 0.00),
    ]

    for p_idx, (by, ceil_y, win_cy) in enumerate(((0.06, 1.088, 0.74), (1.16, 2.100, 1.72))):
        win_top = win_cy + 0.24
        # Flush matte-white rounded-rectangle interior window bezel around the small vertical capsule window (`0.44m x 0.48m` at `lz = -0.14`)
        add_rounded_frame(
            f'pod_win_bezel_{p_idx}', inner_w=0.43, inner_h=0.47,
            frame_w=0.030, depth=0.034, corner_r=0.055, corner_seg=3,
            pos=(-0.916, win_cy, -0.14), rot=(0, math.pi * 0.5, 0),
            material=wall_white, parent=root, bevel=0.003
        )
        # Slim roll-down blind cassette right above the small window (`06-nightjet-minicabin-blue-inside.jpg`)
        add_box(f'pod_blind_cassette_{p_idx}', (0.038, 0.030, 0.48), (-0.905, win_top + 0.016, -0.14), material=collar_grey, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pod_blind_pull_{p_idx}', (0.022, 0.012, 0.44), (-0.892, win_top - 0.002, -0.14), material=slate, parent=root, bevel=0.002, bevel_segments=1)

        # RED EMERGENCY HAMMER MOUNTED HORIZONTALLY DIRECTLY ABOVE THE SMALL WINDOW (`06-nightjet-minicabin-blue-inside.jpg`!)
        hy_ham = win_top + 0.058
        add_box(f'pod_ham_cradle_{p_idx}', (0.024, 0.044, 0.165), (-0.905, hy_ham, -0.15), material=slate, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pod_ham_handle_{p_idx}', (0.022, 0.024, 0.145), (-0.890, hy_ham + 0.004, -0.14), material=swiss_red, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pod_ham_head_{p_idx}', (0.024, 0.056, 0.028), (-0.890, hy_ham - 0.006, -0.075), material=swiss_red, parent=root, bevel=0.003, bevel_segments=1)
        # Tiny dark emergency instruction pictogram strip right beside window (`06`)
        add_box(f'pod_safety_sign_{p_idx}', (0.008, 0.14, 0.046), (-0.908, win_cy + 0.12, -0.43), material=slate, parent=root, bevel=0.001, bevel_segments=1)

        # BLACK ILLUMINATED DIGITAL CLIMATE/LIGHT CONTROL TOUCH PANEL on Upper-Left (`+Z`) Wall (`06-nightjet-minicabin-blue-inside.jpg`!)
        add_box(f'pod_touch_panel_{p_idx}', (0.175, 0.088, 0.018), (-0.76, ceil_y - 0.082, 0.296), material=slate, parent=root, bevel=0.004, bevel_segments=1)
        for ic_i, ix in enumerate((-0.80, -0.76, -0.72)):
            add_box(f'pod_touch_led_{p_idx}_{ic_i}', (0.016, 0.016, 0.006), (ix, ceil_y - 0.082, 0.285), material=rfid_led if ic_i < 2 else swiss_red, parent=root, bevel=0.001, bevel_segments=1)

        # Solid Stepped Left (`+Z`) Privacy Cabinet Cheek (`06-nightjet-minicabin-blue-inside.jpg`!)
        add_box(f'pod_left_step_cabinet_{p_idx}', (0.64, ceil_y - by - 0.01, 0.115), (0.34, (by + ceil_y) * 0.5, 0.252), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)

        # MICRO-PERFORATED ALPINE-MOUNTAIN-PEAK SILHOUETTE on White Right (`-Z`) Inner Wall (`06` & `07`!)
        peak_pts = [(x_p, by + 0.14 + y_p) for (x_p, y_p) in alpine_peak_poly_rel]
        add_extruded_polygon_x(
            f'pod_alpine_peaks_{p_idx}', peak_pts, 0.008,
            pos=(0.0, 0.0, -1.024), rot=(0, math.pi * 0.5, 0),
            material=perf_wall, parent=root, bevel=0.001, bevel_segments=1
        )
        # Subtle recessed brushed-aluminum horizontal trim strip along right bolster edge (`06`!)
        add_box(f'pod_right_trim_rail_{p_idx}', (1.56, 0.022, 0.018), (-0.06, by + 0.29, -1.016), material=alu, parent=root, bevel=0.002, bevel_segments=1)

        # CONTINUOUS INDIRECT CEILING LED COVE STRIP running lengthwise along upper-right (`-Z`) ceiling edge (`06`!)
        add_box(f'pod_cove_led_housing_{p_idx}', (1.68, 0.024, 0.048), (-0.06, ceil_y - 0.012, -0.995), material=alu, parent=root, bevel=0.002, bevel_segments=1)
        add_box(f'pod_cove_led_strip_{p_idx}', (1.64, 0.018, 0.032), (-0.06, ceil_y - 0.022, -0.975), material=alcove_led, parent=root, bevel=0.002, bevel_segments=1)
        # Warm portal cove lip on `+X` corridor edge (`07`!)
        add_box(f'pod_cove_led_front_{p_idx}', (0.026, 0.016, 1.12), (0.78, ceil_y - 0.014, -0.36), material=cove, parent=root, bevel=0.002, bevel_segments=1)
        # 3 small recessed circular ceiling vent/downlight discs + warm pin spotlight (`06`)
        for v_i, (vx, vz) in enumerate(((-0.74, 0.08), (-0.64, -0.24), (-0.54, -0.58))):
            add_cylinder(f'pod_ceil_disc_{p_idx}_{v_i}', 0.036, 0.008, (vx, ceil_y - 0.006, vz), segments=10, material=collar_grey, parent=root)
        add_cylinder(f'pod_ceil_spot_{p_idx}', 0.018, 0.008, (-0.78, ceil_y - 0.006, -0.06), segments=10, material=cove, parent=root)

        # SWISS POWER SOCKETS (outer `-X` wall right of window) & DARK CHARCOAL FABRIC STORAGE POUCH (right `-Z` wall) (`06`!)
        add_box(f'pod_socket_plate_{p_idx}', (0.018, 0.145, 0.074), (-0.908, by + 0.50, -0.66), material=swiss_white, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pod_socket_face_{p_idx}', (0.010, 0.105, 0.048), (-0.898, by + 0.50, -0.66), material=slate, parent=root, bevel=0.002, bevel_segments=1)
        add_box(f'pod_fabric_pouch_{p_idx}', (0.26, 0.19, 0.022), (-0.79, by + 0.62, -1.012), material=bolster, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'pod_pouch_rim_{p_idx}', (0.27, 0.014, 0.024), (-0.79, by + 0.715, -1.012), material=slate, parent=root, bevel=0.002, bevel_segments=1)

        # Recessed Light-Stone Left Floor Strip with 2 Dark Circular Service Caps (`06-nightjet-minicabin-blue-inside.jpg`!)
        add_box(f'pod_left_floor_{p_idx}', (1.72, 0.020, 0.34), (-0.04, by + 0.010, 0.12), material=table_white, parent=root, bevel=0.003, bevel_segments=1)
        for cap_x in (-0.64, -0.28):
            add_cylinder(f'pod_floor_cap_{p_idx}_{cap_x:+.2f}', 0.032, 0.006, (cap_x, by + 0.022, 0.08), segments=10, material=slate, parent=root)

        # Recessed fluted light-grey sliding privacy shade parked cleanly near portal corner (`08`)
        for fl in range(4):
            add_box(f'pod_shade_flute_{p_idx}_{fl}', (0.026, ceil_y - by - 0.10, 0.016), (0.78 - fl * 0.034, (by + ceil_y) * 0.5, 0.292), material=collar_grey, parent=root, bevel=0.002, bevel_segments=1)

        # Charcoal Wool Mattress (`lz = -1.00 .. -0.06`, top `by + 0.11`) + Wraparound Corner Backrest Bolster (`06`!)
        add_box(f'pod_mattress_{p_idx}', (1.68, 0.105, 0.92), (-0.04, by + 0.056, -0.54), material=charcoal, parent=root, bevel=0.024, bevel_segments=2)
        # Low charcoal window-sill bench bolster resting FLUSH on floor directly beneath the small window (`06-nightjet-minicabin-blue-inside.jpg`!)
        add_box(f'pod_win_sill_bolster_{p_idx}', (0.14, 0.24, 0.48), (-0.84, by + 0.125, -0.14), material=bolster, parent=root, bevel=0.016, bevel_segments=1)
        # Tall charcoal corner bolster on right of window wrapping onto right wall (`06`!)
        add_box(f'pod_corner_bolster_x_{p_idx}', (0.11, 0.34, 0.56), (-0.85, by + 0.24, -0.72), material=bolster, parent=root, bevel=0.016, bevel_segments=1)
        add_box(f'pod_side_bolster_{p_idx}', (1.62, 0.20, 0.048), (-0.04, by + 0.18, -0.996), material=bolster, parent=root, bevel=0.012, bevel_segments=1)

        # Iconic Nightjet Signal-Red Folded Blanket + Crisp White Sheet + Plump White Pillow (`07`!)
        add_sculpted_cushion(
            f'pod_red_blanket_{p_idx}', (0.94, 0.042, 0.74),
            pos=(0.24, by + 0.128, -0.52), crown=0.010, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'pod_white_sheet_{p_idx}', (0.44, 0.032, 0.44),
            pos=(0.38, by + 0.158, -0.48), crown=0.007, material=duvet_white, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'pod_pillow_{p_idx}', (0.28, 0.26, 0.34),
            pos=(0.48, by + 0.23, -0.78), rot=(0.18, -0.22, -0.18),
            crown=0.022, material=duvet_white, parent=root, subsurf=0
        )

        # Rounded-Corner Folding Breakfast Tray (`08-sleeper-nightjet-minicabin-inside.jpg`!)
        # Mounted cleanly along right (`-Z`) wall rail at `lx = -0.16, tz = -0.74` so it frames cozily in lower-right foreground
        # of `Mini Cabin Pod` view WITHOUT ever overlapping the window (`lz = -0.14`) or fabric pouch (`lx = -0.79`)!
        tx, ty, tz = -0.16, by + 0.28, -0.74
        add_box(f'pod_tray_top_{p_idx}', (0.42, 0.016, 0.34), (tx, ty, tz), material=table_white, parent=root, bevel=0.009, bevel_segments=2)
        add_box(f'pod_tray_rim_{p_idx}', (0.436, 0.012, 0.356), (tx, ty - 0.004, tz), material=collar_grey, parent=root, bevel=0.005, bevel_segments=1)
        add_box(f'pod_tray_rail_{p_idx}', (0.44, 0.030, 0.022), (tx, ty - 0.010, -1.00), material=slate, parent=root, bevel=0.004, bevel_segments=1)
        # Recessed circular dark cupholder on outer corner of tray (`08-inside`)
        add_cylinder(f'pod_cup_ring_{p_idx}', 0.034, 0.005, (tx - 0.13, ty + 0.008, tz + 0.10), segments=12, material=collar_grey, parent=root)
        add_cylinder(f'pod_cup_well_{p_idx}', 0.028, 0.006, (tx - 0.13, ty + 0.009, tz + 0.10), segments=12, material=slate, parent=root)
        # Crisp white rectangular serving tray (`08-sleeper-nightjet-minicabin-inside.jpg`)
        add_box(f'pod_serving_tray_{p_idx}', (0.26, 0.007, 0.19), (tx + 0.03, ty + 0.012, tz - 0.02), material=swiss_white, parent=root, bevel=0.002, bevel_segments=1)
        # White lidded travel coffee cup (`08`)
        cup_prof = [
            (0.001, 0.0), (0.025, 0.0), (0.034, 0.095), (0.038, 0.101),
            (0.037, 0.111), (0.031, 0.115), (0.001, 0.115),
        ]
        add_lathe(f'pod_coffee_cup_{p_idx}', cup_prof, segments=12, pos=(tx + 0.06, ty + 0.015, tz - 0.03), material=swiss_white, parent=root, smooth=True)
        # Crusty golden breakfast roll (`Semmel`, `08-sleeper-nightjet-minicabin-inside.jpg`)
        add_sculpted_cushion(
            f'pod_breakfast_roll_{p_idx}', (0.098, 0.048, 0.084),
            pos=(tx - 0.04, ty + 0.040, tz - 0.02), crown=0.015, material=pastry, parent=root, subsurf=0
        )

    # 3. Between-Capsule Locker & Pull-Out Stair Column (`lz = +0.36 .. +1.08`, width `0.72m`, center `lz = +0.72`, matching `07`!)
    col_cz = 0.72
    add_box('locker_tower_back', (1.44, 2.12, 0.68), (-0.22, 1.06, col_cz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('locker_cheek_posz', (0.14, 2.12, 0.036), (0.48, 1.06, 1.06), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)

    for l_idx, lz in enumerate((0.55, 0.88)):
        add_box(f'shoe_locker_{l_idx}', (0.044, 0.30, 0.29), (0.52, 1.66, lz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'shoe_badge_{l_idx}', (0.012, 0.036, 0.078), (0.545, 1.56, lz), material=slate, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'shoe_badge_num_{l_idx}', (0.006, 0.016, 0.034), (0.552, 1.56, lz), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    add_box('luggage_locker_top', (0.044, 0.26, 0.62), (0.52, 1.28, col_cz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('luggage_locker_bot', (0.044, 0.28, 0.62), (0.52, 0.98, col_cz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('luggage_badge_13', (0.012, 0.036, 0.078), (0.545, 0.90, 0.55), material=slate, parent=root, bevel=0.003, bevel_segments=1)
    add_box('luggage_badge_13_n', (0.006, 0.016, 0.034), (0.552, 0.90, 0.55), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    for gy in (1.84, 1.46):
        grab_pts = [
            (0.52, gy, 0.41),
            (0.60, gy, 0.44),
            (0.60, gy, 1.00),
            (0.52, gy, 1.03),
        ]
        add_tube(f'locker_grab_bar_{gy:.2f}', grab_pts, radius=0.016, radial_segments=8, material=collar_grey, parent=root)

    step_specs = [
        (0.22, 0.84, 0.26),
        (0.48, 0.76, 0.24),
        (0.74, 0.66, 0.22),
    ]
    for st_i, (sy, sx_front, s_depth) in enumerate(step_specs):
        sx_c = sx_front - s_depth * 0.5
        add_box(f'step_shell_{st_i}', (s_depth, 0.044, 0.60), (sx_c, sy - 0.018, col_cz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
        add_box(f'step_tread_{st_i}', (s_depth - 0.036, 0.012, 0.54), (sx_c, sy + 0.006, col_cz), material=rubber, parent=root, bevel=0.003, bevel_segments=1)

    stair_hdl_pts = [
        (0.84, 1.24, 1.02),
        (0.92, 1.26, 1.02),
        (0.92, 1.64, 1.02),
        (0.84, 1.66, 1.02),
    ]
    add_tube('stair_black_handrail', stair_hdl_pts, radius=0.012, radial_segments=8, material=slate, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-minicabin.glb'))


def build_sleeper_deluxe(out_dir):
    """
    Car 05 · Deluxe Suite (`sleeper-deluxe.glb`, 5.00m private suite module, `lz = -2.50 .. +2.50`,
    `lx = -0.60 .. +1.39`, 100% NON-WOOD Swiss/Nordic Luxury Soft-Sleeper Suite):
    Directly modeled from `01-nightjet-deluxe-suite.jpg`, `02-caledonian-club-room.jpg` &
    `03-rw19k-deluxe-soft-sleeper.jpg`:
      - Brushed-silver / warm-mineral matte corridor partition wall (`lx = -0.60`) with sliding
        privacy corridor door, twin circular stainless recessed pulls, backlit service/climate
        control tower & private wardrobe cabinet
      - Wide hotel-grade soft bed (`软卧大床`, `2.00m x 1.14m`) with fluted Kvadrat acoustic-wool
        wraparound headboard, crisp layered quilted white duvet, two stacked plump pillows,
        tailored merino foot runner, bedside nightstand shelf, recessed reading spotlights & charging panel
      - Panoramic window lounge zone (`+X` side): twin curved dark-anthracite club armchairs facing
        across a sleek cantilevered matte-white mineral bistro table (matching `01-nightjet-deluxe-suite.jpg`!)
      - Curved frosted-glass private en-suite shower pod (`+X` forward end) with brushed stainless
        rainfall showerhead, mixer valve, grab bar & warm 2700K indirect rim light + sleek ceramic
        vanity washbasin & backlit mirror niche (`-X` forward end)
      - Deep plush woven acoustic suite carpet (`theme_rug`) contrasting cleanly with corridor floor
      - ZERO low upper bunk blocking the lounge! Full-height airy ceiling room!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperDeluxeRoot', (0, 0, 0))

    wall_white = mats['theme_wainscot']          # Crisp matte mineral-composite suite bulkheads
    silver_panel = mats['nightjet_collar_grey']  # Brushed silver/mineral matte corridor door & curved alcove shell
    alu = mats['theme_brass']                    # Brushed anodized aluminum trim, mullions & door pulls
    matte_alu = mats['matte_aluminum']           # Brushed satin silver service console & door stiles
    chrome = mats['espresso_chrome']             # Brushed stainless circular finger pulls, shower & vanity fixtures
    slate = mats['matte_slate']                  # Recessed shadow reveals, touch panel bezel & pedestal bases
    acoustic = mats['theme_acoustic_panel']      # Sculpted fluted acoustic-wool wraparound headboard
    carpet = mats['theme_rug']                   # Deep plush woven acoustic suite carpet
    club_shell = mats['bistro_bench_anthracite'] # Sculpted dark curved club armchair shells (`01`)
    club_uph = mats['theme_upholstery_primary']  # Plush Kvadrat wool club cushions (live-themeable!)
    table_white = mats['bistro_table_white']     # Cantilevered matte-white mineral window bistro table (`01`)
    duvet = mats['nordic_duvet']                 # Crisp layered hotel quilted duvet & stacked plump pillows
    bed_base = mats['nordic_charcoal_wool']      # Tailored dark-charcoal upholstered divan bed base
    accent_throw = mats['theme_headrest_accent'] # Subtle tailored hotel foot runner throw (live-themeable!)
    frosted = mats['frosted_glass']              # Curved translucent frosted-glass en-suite shower door (`01`)
    mirror_glass = mats['glass_clear']           # Frameless backlit vanity mirror surface
    ceramic = mats['ceramic_cream']              # Crisp cantilevered hotel ceramic washbasin & rolled towels
    swiss_white = mats['ext_swiss_white']        # Backlit call button & Swiss Type-J charging outlets
    swiss_red = mats['ext_swiss_red']            # Subtle emergency/service indicator plaques (`01`)
    cove = mats['cove_led_warm']                 # Warm 2700K indirect rim lighting, mirror halo & reading spots
    console_blue = mats['cab_console_glow']      # Subtle backlit climate/service status LEDs (`01`)

    # 1. Deep Plush Woven Acoustic Suite Carpet (`lx = -0.57 .. +1.37`, `lz = -2.46 .. +2.46`)
    add_box('suite_carpet', (1.94, 0.014, 4.92), (0.40, 0.007, 0.0), material=carpet, parent=root, bevel=0.002)

    # 2. Transverse Suite Partition Bulkheads (`lz = -2.47` & `+2.47`, full height `2.13m`)
    for s_z in (-1, 1):
        wz = s_z * 2.47
        in_z = wz - s_z * 0.026
        add_box(f'suite_bulkhead_{s_z:+.0f}', (1.99, 2.13, 0.044), (0.395, 1.065, wz), material=wall_white, parent=root, bevel=0.005, bevel_segments=1)
        add_box(f'suite_bh_base_{s_z:+.0f}', (1.95, 0.068, 0.018), (0.395, 0.034, in_z), material=slate, parent=root, bevel=0.002, bevel_segments=1)
        add_box(f'suite_bh_trim_{s_z:+.0f}', (1.95, 0.018, 0.016), (0.395, 2.11, in_z), material=alu, parent=root, bevel=0.002, bevel_segments=1)

    # 3. Brushed-Silver / Mineral-Matte Corridor Partition Wall & Sliding Privacy Door (`lx = -0.60`, `01-nightjet-deluxe-suite.jpg`!)
    # Rear solid wall behind bed (`lz = -2.46 .. -0.44`)
    add_box('corr_wall_bed', (0.046, 2.13, 2.02), (-0.60, 1.065, -1.45), material=silver_panel, parent=root, bevel=0.005, bevel_segments=1)
    # Forward solid wall behind wardrobe & vanity (`lz = +0.94 .. +2.46`)
    add_box('corr_wall_fwd', (0.046, 2.13, 1.52), (-0.60, 1.065, 1.70), material=silver_panel, parent=root, bevel=0.005, bevel_segments=1)
    # Overhead header above sliding corridor door (`lz = -0.44 .. +0.94`)
    add_box('corr_door_header', (0.054, 0.17, 1.40), (-0.60, 2.045, 0.25), material=silver_panel, parent=root, bevel=0.004, bevel_segments=1)
    # Vertical brushed-aluminum architectural reveal stiles along the partition wall (`01`)
    for rz in (-2.44, -1.46, -0.45, 0.04, 0.95, 1.66, 2.44):
        add_box(f'corr_stile_{rz:+.2f}', (0.056, 2.12, 0.022), (-0.60, 1.06, rz), material=matte_alu, parent=root, bevel=0.003, bevel_segments=1)

    # Sliding Privacy Corridor Door (`lz = +0.06 .. +0.94`, twin animated brushed-silver door leaves + circular stainless recessed pulls!)
    add_box('sliding_door_track', (0.044, 0.028, 1.00), (-0.580, 1.96, 0.50), material=alu, parent=root, bevel=0.003, bevel_segments=1)
    comp_door_a = make_group('comp_door_leaf_a', (0, 0, 0), parent=root)
    comp_door_b = make_group('comp_door_leaf_b', (0, 0, 0), parent=root)
    add_box('sliding_door_leaf_a', (0.036, 1.94, 0.42), (-0.585, 0.985, 0.28), material=silver_panel, parent=comp_door_a, bevel=0.006, bevel_segments=1)
    add_box('sliding_door_seam', (0.030, 1.94, 0.016), (-0.585, 0.985, 0.50), material=slate, parent=comp_door_a, bevel=0.001, bevel_segments=1)
    add_box('sliding_door_leaf_b', (0.036, 1.94, 0.42), (-0.585, 0.985, 0.72), material=silver_panel, parent=comp_door_b, bevel=0.006, bevel_segments=1)
    # Twin signature circular brushed-stainless recessed finger pulls (`01-nightjet-deluxe-suite.jpg`!) on both suite & corridor faces
    for pull_z, door_parent in ((0.38, comp_door_a), (0.62, comp_door_b)):
        for face_x in (-0.564, -0.606):
            add_cylinder(f'door_pull_ring_{pull_z:.2f}_{face_x:+.3f}', 0.036, 0.010, (face_x, 0.94, pull_z), rot=(0, 0, math.pi * 0.5), segments=14, material=chrome, parent=door_parent)
            add_cylinder(f'door_pull_cup_{pull_z:.2f}_{face_x:+.3f}', 0.022, 0.012, (face_x, 0.94, pull_z), rot=(0, 0, math.pi * 0.5), segments=12, material=slate, parent=door_parent)
    # Subtle brushed-aluminum privacy thumb-turn lock & railway service notice plaques (`01`)
    add_cylinder('door_lock_knob', 0.016, 0.022, (-0.558, 0.84, 0.40), rot=(0, 0, math.pi * 0.5), segments=10, material=chrome, parent=comp_door_a)
    add_box('door_placard_blue', (0.006, 0.075, 0.055), (-0.564, 1.04, 0.38), material=console_blue, parent=comp_door_a, bevel=0.001, bevel_segments=1)
    add_box('door_placard_red', (0.006, 0.145, 0.082), (-0.564, 1.72, 0.30), material=swiss_red, parent=comp_door_a, bevel=0.001, bevel_segments=1)

    # 4. Brushed-Aluminum Service / Climate Control Tower (`lz = -0.44 .. -0.02`, `lx = -0.58 .. -0.36`, `01-nightjet-deluxe-suite.jpg`!)
    add_box('service_tower_body', (0.22, 2.08, 0.40), (-0.47, 1.05, -0.23), material=silver_panel, parent=root, bevel=0.008, bevel_segments=1)
    add_box('service_tower_bezel', (0.018, 2.04, 0.36), (-0.356, 1.05, -0.23), material=matte_alu, parent=root, bevel=0.004, bevel_segments=1)
    # Recessed square service call button in upper oval recess (`01`)
    add_box('service_call_recess', (0.016, 0.24, 0.14), (-0.348, 1.46, -0.23), material=silver_panel, parent=root, bevel=0.008, bevel_segments=1)
    add_box('service_call_btn', (0.018, 0.072, 0.072), (-0.340, 1.46, -0.23), material=swiss_white, parent=root, bevel=0.004, bevel_segments=1)
    add_box('service_badge_blue', (0.010, 0.056, 0.115), (-0.346, 1.66, -0.23), material=console_blue, parent=root, bevel=0.002, bevel_segments=1)
    # Backlit climate & lighting strip (`y = 0.96`) + lower rotary thermostat dial
    add_box('climate_strip_bg', (0.016, 0.068, 0.34), (-0.348, 0.96, -0.23), material=slate, parent=root, bevel=0.003, bevel_segments=1)
    add_box('climate_led_red', (0.014, 0.028, 0.038), (-0.340, 0.96, -0.14), material=swiss_red, parent=root, bevel=0.001, bevel_segments=1)
    add_box('climate_led_warm', (0.014, 0.028, 0.038), (-0.340, 0.96, -0.23), material=cove, parent=root, bevel=0.001, bevel_segments=1)
    add_box('climate_led_blue', (0.014, 0.028, 0.038), (-0.340, 0.96, -0.32), material=console_blue, parent=root, bevel=0.001, bevel_segments=1)
    add_cylinder('service_lower_dial', 0.026, 0.014, (-0.346, 0.78, -0.16), rot=(0, 0, math.pi * 0.5), segments=12, material=chrome, parent=root)

    # 5. Private Wardrobe & Luggage Cabinet (`lz = +0.98 .. +1.64`, `lx = -0.58 .. -0.36`)
    add_box('wardrobe_body', (0.22, 2.08, 0.64), (-0.47, 1.05, 1.31), material=silver_panel, parent=root, bevel=0.008, bevel_segments=1)
    add_box('wardrobe_door_face', (0.018, 1.56, 0.58), (-0.356, 1.28, 1.31), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_cylinder('wardrobe_pull', 0.009, 0.34, (-0.336, 1.18, 1.08), segments=10, material=chrome, parent=root)
    # Recessed lower luggage niche with brushed-aluminum scuff rail
    add_box('wardrobe_luggage_niche', (0.20, 0.42, 0.56), (-0.46, 0.24, 1.31), material=slate, parent=root, bevel=0.005, bevel_segments=1)
    add_box('wardrobe_niche_ledge', (0.22, 0.024, 0.60), (-0.46, 0.48, 1.31), material=alu, parent=root, bevel=0.004, bevel_segments=1)

    # 6. Wide Hotel-Grade Soft Bed (`软卧大床`, `lz = -2.44 .. -0.46`, `lx = -0.56 .. +0.58` = 1.98m x 1.14m!)
    # Recessed toe-kick + warm under-bed courtesy LED strip + tailored dark-charcoal divan base
    add_box('bed_toe_kick', (1.02, 0.06, 1.86), (-0.01, 0.03, -1.45), material=slate, parent=root, bevel=0.004, bevel_segments=1)
    add_box('bed_under_led', (0.018, 0.016, 1.82), (0.51, 0.065, -1.45), material=cove, parent=root, bevel=0.002, bevel_segments=1)
    add_box('bed_divan_base', (1.14, 0.30, 1.98), (0.01, 0.21, -1.45), material=bed_base, parent=root, bevel=0.018, bevel_segments=2)
    add_box('bed_base_alu_trim', (1.15, 0.018, 1.99), (0.01, 0.075, -1.45), material=alu, parent=root, bevel=0.003, bevel_segments=1)

    # Plush hotel mattress (`y = 0.36 .. 0.52`)
    add_box('bed_mattress', (1.12, 0.16, 1.95), (0.01, 0.44, -1.45), material=duvet, parent=root, bevel=0.036, bevel_segments=2)

    # Crisp Layered Quilted White Hotel Duvet (`y = 0.51 .. 0.60`, sculpted organic crown + folded top cuff!)
    add_sculpted_cushion(
        'bed_quilted_duvet', (1.14, 0.095, 1.56),
        pos=(0.03, 0.552, -1.26), crown=0.022, material=duvet, parent=root, subsurf=1
    )
    add_sculpted_cushion(
        'bed_duvet_turnover', (1.12, 0.052, 0.34),
        pos=(0.03, 0.598, -1.86), crown=0.012, material=duvet, parent=root, subsurf=0
    )
    # Tailored Nordic / Nightjet luxury accent throw runner draped neatly near bed foot
    add_sculpted_cushion(
        'bed_accent_runner', (1.16, 0.038, 0.44),
        pos=(0.04, 0.596, -0.78), crown=0.010, material=accent_throw, parent=root, subsurf=0
    )

    # Two Stacked Plump Hotel Pillows angled against the padded `-X` headboard + accent cushion!
    for p_i, pz in enumerate((-1.96, -1.36)):
        add_sculpted_cushion(
            f'bed_pillow_back_{p_i}', (0.34, 0.14, 0.54),
            pos=(-0.36, 0.65, pz), rot=(0, 0, -0.34),
            crown=0.028, material=duvet, parent=root, subsurf=1
        )
        add_sculpted_cushion(
            f'bed_pillow_front_{p_i}', (0.28, 0.115, 0.46),
            pos=(-0.22, 0.62, pz + 0.02), rot=(0, 0, -0.22),
            crown=0.024, material=duvet, parent=root, subsurf=0
        )
    add_sculpted_cushion(
        'bed_lumbar_accent', (0.18, 0.16, 0.36),
        pos=(-0.10, 0.62, -1.66), rot=(0, 0.08, -0.18),
        crown=0.018, material=club_uph, parent=root, subsurf=0
    )

    # Sculpted Padded Fluted Acoustic-Wool Wraparound Headboard (`-X` wall & `-Z` rear corner, `02-caledonian-club-room.jpg`!)
    add_box('headboard_frame_x', (0.048, 0.78, 1.98), (-0.548, 0.94, -1.45), material=alu, parent=root, bevel=0.008, bevel_segments=1)
    for fi in range(8):
        fz = -2.32 + fi * 0.248
        add_box(f'headboard_flute_x_{fi}', (0.056, 0.72, 0.224), (-0.532, 0.94, fz), material=acoustic, parent=root, bevel=0.018, bevel_segments=2)
    add_box('headboard_frame_z', (1.14, 0.78, 0.048), (0.01, 0.94, -2.425), material=alu, parent=root, bevel=0.008, bevel_segments=1)
    for fi in range(4):
        fx = -0.41 + fi * 0.280
        add_box(f'headboard_flute_z_{fi}', (0.256, 0.72, 0.056), (fx, 0.94, -2.408), material=acoustic, parent=root, bevel=0.018, bevel_segments=2)
    # Warm 2700K indirect headboard halo cove strip tucked along the top edge of the padded headboard!
    add_box('headboard_top_cove_x', (0.026, 0.018, 1.90), (-0.540, 1.338, -1.45), material=cove, parent=root, bevel=0.002, bevel_segments=1)
    add_box('headboard_top_cove_z', (1.08, 0.018, 0.026), (0.01, 1.338, -2.420), material=cove, parent=root, bevel=0.002, bevel_segments=1)

    # Recessed Bedside Reading Spotlights & Wall Charging/Climate Panel (`-X` headboard wall)
    for sp_z in (-2.04, -1.16):
        add_box(f'bed_spot_plate_{sp_z:+.2f}', (0.016, 0.14, 0.072), (-0.548, 1.48, sp_z), material=alu, parent=root, bevel=0.004, bevel_segments=1)
        add_cylinder(f'bed_spot_cyl_{sp_z:+.2f}', 0.022, 0.075, (-0.506, 1.47, sp_z), rot=(0, 0, -math.pi * 0.36), segments=10, material=chrome, parent=root)
        add_cylinder(f'bed_spot_lens_{sp_z:+.2f}', 0.016, 0.012, (-0.474, 1.45, sp_z), rot=(0, 0, -math.pi * 0.36), segments=10, material=cove, parent=root)
    # Bedside Swiss charging + climate control console (`-Z` corner above nightstand)
    add_box('bed_charge_bezel', (0.18, 0.125, 0.024), (0.86, 0.94, -2.432), material=slate, parent=root, bevel=0.005, bevel_segments=1)
    add_box('bed_charge_sock_a', (0.044, 0.044, 0.010), (0.81, 0.94, -2.418), material=swiss_white, parent=root, bevel=0.002, bevel_segments=1)
    add_box('bed_charge_sock_b', (0.044, 0.044, 0.010), (0.91, 0.94, -2.418), material=swiss_white, parent=root, bevel=0.002, bevel_segments=1)
    add_box('bed_charge_led', (0.036, 0.010, 0.008), (0.86, 0.985, -2.418), material=console_blue, parent=root, bevel=0.001, bevel_segments=1)

    # Floating Bedside Nightstand Shelf tucked at `-Z` window corner (`lx = +0.62 .. +1.34`, `y_top = 0.62m`)
    add_box('nightstand_top', (0.72, 0.034, 0.38), (0.98, 0.603, -2.25), material=table_white, parent=root, bevel=0.008, bevel_segments=2)
    add_box('nightstand_drawer', (0.68, 0.16, 0.34), (0.98, 0.505, -2.26), material=silver_panel, parent=root, bevel=0.006, bevel_segments=1)
    add_box('nightstand_pull', (0.18, 0.012, 0.016), (0.98, 0.54, -2.085), material=chrome, parent=root, bevel=0.002, bevel_segments=1)

    # 7. Panoramic Window Lounge Zone (`+X` side, `lz = -0.18 .. +1.64`, `01-nightjet-deluxe-suite.jpg`!)
    # Sleek Cantilevered Matte-White Mineral Window Bistro Table (`lx = +1.04, lz = +0.76, y_top = 0.72m`)
    add_box('lounge_bistro_top', (0.56, 0.032, 0.72), (1.04, 0.704, 0.76), material=table_white, parent=root, bevel=0.014, bevel_segments=2)
    add_box('lounge_bistro_edge', (0.52, 0.016, 0.68), (1.05, 0.682, 0.76), material=alu, parent=root, bevel=0.004, bevel_segments=1)
    add_box('lounge_bistro_bracket', (0.42, 0.044, 0.11), (1.12, 0.652, 0.76), material=slate, parent=root, bevel=0.006, bevel_segments=1)
    add_box('lounge_bistro_wall_post', (0.055, 0.64, 0.14), (1.33, 0.33, 0.76), material=slate, parent=root, bevel=0.006, bevel_segments=1)

    # Twin Sculpted Curved Club Armchairs (`01-nightjet-deluxe-suite.jpg`! Dark wraparound tub shells + plush Kvadrat wool cushions)
    def add_club_armchair(tag, cx, cz, yaw_rad):
        chair = make_group(f'club_chair_{tag}', (cx, 0.0, cz), parent=root)
        chair.rotation_euler = (0.0, 0.0, yaw_rad)  # glTF Y-axis maps to Blender Z-axis!
        # Sleek brushed-aluminum swivel disc pedestal & dark stem
        add_cylinder(f'{tag}_base', 0.22, 0.022, (0, 0.011, 0), segments=18, material=alu, parent=chair)
        add_cylinder(f'{tag}_stem', 0.042, 0.30, (0, 0.17, 0), segments=12, material=slate, parent=chair)
        # Sculpted curved wraparound dark leather/anthracite tub backrest & armrests (smooth U-loft!)
        tub_secs = []
        for y_v, r_out, r_in in ((0.30, 0.30, 0.255), (0.58, 0.32, 0.270), (0.84, 0.31, 0.265)):
            ring = []
            n_arc = 12
            # Outer arc sweeping from left armrest (+X) around back (-Z) to right armrest (-X)
            for i in range(n_arc + 1):
                ang = -0.10 * math.pi + (i / n_arc) * (1.20 * math.pi)
                # ang=0 -> +X, ang=pi/2 -> -Z, ang=pi -> -X
                ring.append((math.cos(ang) * r_out, y_v, -math.sin(ang) * r_out))
            for i in range(n_arc, -1, -1):
                ang = -0.10 * math.pi + (i / n_arc) * (1.20 * math.pi)
                ring.append((math.cos(ang) * r_in, y_v, -math.sin(ang) * r_in))
            tub_secs.append(ring)
        add_loft(
            f'{tag}_tub_shell', tub_secs, closed_ring=True, cap_start=True, cap_end=True,
            material=club_shell, parent=chair, smooth=True, smooth_angle_deg=55.0
        )
        # Plush Kvadrat wool seat cushion (y_top = 0.44) & curved lumbar pad
        add_sculpted_cushion(
            f'{tag}_seat_cushion', (0.48, 0.125, 0.48),
            pos=(0.0, 0.382, 0.03), crown=0.016, material=club_uph, parent=chair, subsurf=0
        )
        add_sculpted_cushion(
            f'{tag}_lumbar_pad', (0.42, 0.34, 0.095),
            pos=(0.0, 0.61, -0.195), rot=(-0.16, 0, 0),
            crown=0.018, material=club_uph, parent=chair, subsurf=0
        )

    add_club_armchair('rear', 0.86, 0.10, 0.16)
    add_club_armchair('fwd', 0.86, 1.38, math.pi - 0.16)

    # 8. Curved Frosted-Glass Private En-Suite Shower & Ceramic Vanity Alcove (`lz = +1.68 .. +2.44`, `01` & `02`!)
    # 8a. Curved Frosted-Glass Shower Pod (`+X` forward corner: `lx = +0.36 .. +1.38`, `lz = +1.68 .. +2.44`)
    # Curved brushed-mineral upper/lower shower header & tray + quarter-round translucent frosted-glass sliding door!
    add_box('shower_tray', (1.00, 0.065, 0.76), (0.87, 0.033, 2.06), material=table_white, parent=root, bevel=0.012, bevel_segments=1)
    add_box('shower_tray_rim', (1.02, 0.022, 0.78), (0.87, 0.068, 2.06), material=alu, parent=root, bevel=0.004, bevel_segments=1)
    # Brushed-mineral curved architectural corner shroud cheek (`lx = +0.37`, `lz = +2.16 .. +2.44`, echoing `01-nightjet-deluxe-suite.jpg`!)
    add_box('shower_side_cheek', (0.048, 2.08, 0.28), (0.37, 1.05, 2.30), material=silver_panel, parent=root, bevel=0.008, bevel_segments=1)
    add_box('shower_top_fascia', (1.00, 0.15, 0.76), (0.87, 2.055, 2.06), material=silver_panel, parent=root, bevel=0.012, bevel_segments=1)
    # Curved translucent frosted-glass shower enclosure door sweeping gracefully from cheek `(0.37, 2.18)` to `+X` wall `(1.36, 1.68)`!
    frost_secs = []
    n_f = 12
    for y_f in (0.08, 1.98):
        row = []
        for i in range(n_f + 1):
            t = i / n_f
            ang = t * (math.pi * 0.50)
            fx = 1.36 - math.cos(ang) * 0.99
            fz = 2.18 - math.sin(ang) * 0.50
            row.append((fx, y_f, fz))
        frost_secs.append(row)
    add_loft(
        'shower_curved_frosted_door', frost_secs, closed_ring=False, cap_start=False, cap_end=False,
        material=frosted, parent=root, solidify=0.016, smooth=True, smooth_angle_deg=180.0
    )
    # Brushed stainless vertical shower door grab bar mounted cleanly on the curved glass face
    add_cylinder('shower_door_handle', 0.011, 0.46, (0.64, 1.08, 1.80), segments=10, material=chrome, parent=root)
    # Rainfall shower arm, rose & mixer tap silhouetted warmly inside the frosted-glass alcove!
    add_tube('shower_arm', [(1.34, 1.94, 2.12), (1.04, 1.94, 2.12), (1.04, 1.88, 2.12)], radius=0.012, radial_segments=8, material=chrome, parent=root)
    add_cylinder('shower_rainfall_head', 0.11, 0.016, (1.04, 1.87, 2.12), segments=14, material=chrome, parent=root)
    add_box('shower_mixer_bar', (0.045, 0.042, 0.24), (1.31, 1.12, 2.12), material=chrome, parent=root, bevel=0.008, bevel_segments=1)
    # Warm 2700K indirect vertical rim LED strip glowing softly inside the frosted en-suite alcove!
    add_box('shower_rim_led_v', (0.024, 1.84, 0.024), (0.43, 1.04, 2.38), material=cove, parent=root, bevel=0.003, bevel_segments=1)
    add_box('shower_rim_led_top', (0.82, 0.020, 0.024), (0.88, 1.96, 2.38), material=cove, parent=root, bevel=0.003, bevel_segments=1)

    # 8b. Sleek Modern Ceramic Vanity & Backlit Mirror Niche (`-X` forward end: `lx = -0.56 .. +0.32`, `lz = +1.88 .. +2.44`)
    # Cantilevered crisp white ceramic washbasin (`y_top = 0.84m`, echoing `02-caledonian-club-room.jpg`!)
    add_box('vanity_counter_slab', (0.84, 0.042, 0.44), (-0.12, 0.82, 2.22), material=table_white, parent=root, bevel=0.010, bevel_segments=2)
    add_box('vanity_basin_rim', (0.48, 0.095, 0.34), (-0.08, 0.865, 2.20), material=ceramic, parent=root, bevel=0.016, bevel_segments=2)
    add_box('vanity_basin_well', (0.40, 0.040, 0.26), (-0.08, 0.896, 2.20), material=silver_panel, parent=root, bevel=0.008, bevel_segments=1)
    add_box('vanity_under_shelf', (0.80, 0.028, 0.36), (-0.12, 0.46, 2.24), material=silver_panel, parent=root, bevel=0.005, bevel_segments=1)
    # Brushed stainless gooseneck vanity faucet
    add_tube('vanity_faucet', [(-0.08, 0.84, 2.35), (-0.08, 1.02, 2.35), (-0.08, 1.04, 2.27), (-0.08, 0.99, 2.24)], radius=0.010, radial_segments=8, material=chrome, parent=root)
    # Rolled crisp white hotel towels resting neatly beside the ceramic washbasin (`02`)
    for ti, tx in enumerate((-0.44, -0.36)):
        add_cylinder(f'vanity_towel_{ti}', 0.036, 0.24, (tx, 0.878, 2.20), rot=(math.pi * 0.5, 0, 0), segments=12, material=duvet, parent=root)
    # Frameless Backlit Vanity Mirror with warm 2700K indirect halo rim (`lz = +2.42`)
    add_box('vanity_mirror_halo', (0.76, 0.86, 0.014), (-0.12, 1.48, 2.432), material=cove, parent=root, bevel=0.004, bevel_segments=1)
    add_box('vanity_mirror_back', (0.70, 0.80, 0.016), (-0.12, 1.48, 2.418), material=slate, parent=root, bevel=0.004, bevel_segments=1)
    add_box('vanity_mirror_glass', (0.68, 0.78, 0.008), (-0.12, 1.48, 2.406), material=mirror_glass, parent=root, bevel=0.0, smooth=False)

    # 9. Authoritative Named Surface & Corridor-Rail Sockets (single source of truth in suite-local glTF space!)
    bistro_tbl = [0.76, 1.32, 0.40, 1.12, 0.720]
    nightstand_top = [0.62, 1.34, -2.44, -2.06, 0.620]
    bed_duvet = [-0.54, 0.60, -2.04, -0.48, 0.610]
    wardrobe_ledge = [-0.57, -0.35, 1.01, 1.61, 0.492]
    make_socket('socket_tea_service', (0.96, 0.720, 0.78), rot_y=0.0, scale=0.96, parent=root, extras={'hostSurface': 'Car05_HeroBistroTable', 'surfaceBounds': bistro_tbl})
    make_socket('socket_journal', (0.94, 0.720, 0.54), rot_y=-0.24, scale=0.72, parent=root, extras={'hostSurface': 'Car05_HeroBistroTable', 'surfaceBounds': bistro_tbl})
    make_socket('socket_table_lamp', (1.16, 0.720, 0.96), rot_y=0.0, scale=0.84, parent=root, extras={'hostSurface': 'Car05_HeroBistroTable', 'surfaceBounds': bistro_tbl})
    make_socket('socket_laptop', (0.98, 0.720, 0.76), rot_y=-0.42, scale=0.84, parent=root, extras={'hostSurface': 'Car05_Suite3BistroTable', 'surfaceBounds': bistro_tbl})
    make_socket('socket_lantern', (1.14, 0.620, -2.24), rot_y=0.22, scale=0.70, parent=root, extras={'hostSurface': 'Car05_HeroNightstand', 'surfaceBounds': nightstand_top})
    make_socket('socket_fern', (0.80, 0.620, -2.24), rot_y=0.35, scale=0.62, parent=root, extras={'hostSurface': 'Car05_HeroNightstand', 'surfaceBounds': nightstand_top})
    make_socket('socket_throw', (0.36, 0.610, -1.22), rot_y=0.14, scale=0.76, parent=root, extras={'hostSurface': 'Car05_HeroBedDuvet', 'surfaceBounds': bed_duvet})
    make_socket('socket_speaker', (-0.46, 0.492, 1.31), rot_y=math.pi * 0.5, scale=0.64, parent=root, extras={'hostSurface': 'Car05_HeroWardrobeLedge', 'surfaceBounds': wardrobe_ledge})
    make_socket('socket_corridor_curtain', (-0.52, 1.965, 0.96), rot_y=0.0, scale=1.0, parent=root, extras={'hostSurface': 'Car05_CorridorCurtainRail', 'spanZ': 0.94, 'height': 1.90})

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-deluxe.glb'))


def build_table_lamp(out_dir):
    """
    Minimalist Contemporary Swiss/Nordic Architectural Table Lamp:
    Brushed anodized aluminum weighted disc base, matte-graphite slender stem, and smooth frosted
    opal-glass architectural dome shade casting warm 3000K light.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TableLampRoot', (0, 0, 0))

    slate = mats['matte_slate']
    alu = mats['theme_brass']
    shade = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    stem_prof = [
        (0.088, 0.0), (0.088, 0.014), (0.080, 0.022), (0.017, 0.028),
        (0.012, 0.275), (0.022, 0.290), (0.001, 0.290),
    ]
    add_lathe('lamp_modern_stem', stem_prof, segments=20, pos=(0, 0, 0), material=slate, parent=root, smooth=True, smooth_angle_deg=55.0)
    add_torus('lamp_dimmer_ring', 0.086, 0.004, (0, 0.015, 0), major_seg=20, minor_seg=6, material=alu, parent=root)
    add_sphere('lamp_bulb', 0.034, (0, 0.288, 0), scale=(1.0, 0.85, 1.0), segments=12, rings=8, material=filament, parent=root)

    dome_prof = [
        (0.145, 0.256), (0.146, 0.278), (0.138, 0.315), (0.118, 0.352),
        (0.082, 0.382), (0.036, 0.398), (0.001, 0.402),
    ]
    add_lathe('lamp_opal_dome', dome_prof, segments=26, pos=(0, 0, 0), material=shade, parent=root, smooth=True, smooth_angle_deg=70.0)
    add_cylinder('lamp_top_cap', 0.016, 0.008, (0, 0.405, 0), segments=14, material=alu, parent=root, bevel=0.002)

    export_glb(os.path.join(out_dir, 'interior', 'table-lamp.glb'))


def build_tea_service(out_dir):
    """
    Contemporary Swiss/Nordic Tabletop Coffee & Tea Vignette (100% NON-WOOD, origin at tabletop y = 0):
    - Matte architectural ceramic mug resting on anodized matte-slate & brushed-aluminum coaster
    - Charcoal stoneware pour-over carafe with precision brushed-aluminum lid & matte-slate handle
    (Travel Journal is authored exclusively in `prop-sketchbook.glb` so zero duplicate books ever appear!)
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TeaServiceRoot', (0, 0, 0))

    ceramic = mats['ceramic_cream']
    stoneware = mats['ceramic_stoneware']
    tea_liq = mats['ceramic_tea']
    alu = mats['theme_brass']
    slate = mats['matte_slate']

    # 1. Matte ceramic mug on brushed-aluminum & matte-slate coaster at (-0.06, 0, -0.06)
    cx, cz = -0.06, -0.06
    add_cylinder('slate_coaster', 0.056, 0.007, (cx, 0.0035, cz), segments=20, material=slate, parent=root, bevel=0.002)
    add_torus('coaster_alu_rim', 0.056, 0.0025, (cx, 0.005, cz), major_seg=20, minor_seg=6, material=alu, parent=root)
    mug_prof = [
        (0.001, 0.008), (0.038, 0.008), (0.044, 0.020), (0.046, 0.088),
        (0.045, 0.098), (0.040, 0.098), (0.038, 0.022), (0.001, 0.018),
    ]
    add_lathe('nordic_mug', mug_prof, segments=22, pos=(cx, 0, cz), material=ceramic, parent=root, smooth=True, smooth_angle_deg=60.0)
    add_cylinder('tea_liquid', 0.041, 0.006, (cx, 0.084, cz), segments=18, material=tea_liq, parent=root)
    ear_pts = [
        (cx - 0.044, 0.082, cz), (cx - 0.066, 0.080, cz),
        (cx - 0.068, 0.054, cz), (cx - 0.044, 0.032, cz),
    ]
    add_tube('mug_handle', ear_pts, radius=0.0055, radial_segments=8, material=ceramic, parent=root)

    # 2. Charcoal stoneware minimalist carafe with precision brushed-aluminum lid at (+0.06, 0, +0.10)
    tx, tz = 0.06, 0.10
    pot_prof = [
        (0.001, 0.0), (0.064, 0.0), (0.072, 0.025), (0.070, 0.115),
        (0.056, 0.165), (0.046, 0.182), (0.042, 0.182), (0.001, 0.176),
    ]
    add_lathe('carafe_body', pot_prof, segments=22, pos=(tx, 0, tz), material=stoneware, parent=root, smooth=True, smooth_angle_deg=55.0)
    add_cylinder('carafe_alu_lid', 0.048, 0.015, (tx, 0.186, tz), segments=18, material=alu, parent=root, bevel=0.003)
    spout_pts = [
        (tx - 0.064, 0.072, tz - 0.026), (tx - 0.095, 0.105, tz - 0.042), (tx - 0.114, 0.160, tz - 0.052),
    ]
    add_tube('carafe_spout', spout_pts, radii=[0.013, 0.010, 0.007], radial_segments=8, material=stoneware, parent=root)
    hdl_pts = [
        (tx + 0.048, 0.160, tz + 0.022), (tx + 0.092, 0.152, tz + 0.044),
        (tx + 0.096, 0.088, tz + 0.044), (tx + 0.068, 0.056, tz + 0.030),
    ]
    add_tube('carafe_handle', hdl_pts, radius=0.0075, radial_segments=8, material=slate, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'tea-service.glb'))


def build_cafe_counter(out_dir):
    """
    Authentic SBB Giruno Bistro Galley & L-Counter (`cafe-counter.glb`, 3.9m along Z, facing +X, ZERO WOOD!):
    Matches `05-bistro-giruno-dining.jpg`:
      - Glossy black granite/stone L-countertop (`bistro_granite`, top surface y = 1.009m)
      - Continuous brushed stainless-steel tubular gallery guard rail (`espresso_chrome`) in front of counter
      - Deep aubergine/plum-anthracite recessed service galley alcove (`bistro_aubergine`) on rear galley side
        (clear of the front window sightline!) with overhead downlights, illuminated menu header strip,
        3-tier chrome wire snack/pastry racks, and commercial brushed-stainless-steel espresso machine
      - 3 dark woven snack/pastry display baskets + frameless glass pastry vitrine along the granite counter!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeCounterRoot', (0, 0, 0))

    slate = mats['matte_slate']
    granite = mats['bistro_granite']         # Glossy jet-black granite L-counter (`05-bistro-giruno-dining.jpg`!)
    aubergine = mats['bistro_aubergine']     # Deep SBB Giruno Bistro aubergine recessed galley alcove!
    chrome = mats['espresso_chrome']         # Brushed stainless steel gallery rail, espresso machine & wire racks
    alu = mats['theme_brass']                # Satin anodized aluminum trim
    ceramic = mats['ceramic_cream']
    pastry_tone = mats['pastry_golden']
    glass = mats['glass_clear']
    cove = mats['cove_led_warm']

    # 1. Anthracite Matte Architectural Counter Cabinet Core + Recessed Brushed-Steel Reveals
    add_box('counter_core', (0.68, 0.96, 3.86), (0, 0.48, 0), material=slate, parent=root, bevel=0.014)
    add_box('counter_plinth', (0.62, 0.10, 3.80), (-0.03, 0.05, 0), material=chrome, parent=root, bevel=0.005)
    for ry in (0.16, 0.52, 0.88):
        add_box(f'bar_steel_reveal_{ry:.2f}', (0.026, 0.014, 3.82), (0.344, ry, 0), material=alu, parent=root, bevel=0.002)
    # Continuous warm indirect under-counter LED strip
    add_box('counter_cove_led', (0.024, 0.018, 3.78), (0.360, 0.955, 0), material=cove, parent=root, bevel=0.002)

    # 2. Glossy Black Granite L-Countertop (y = 0.961 .. 1.009) + Continuous Brushed-Stainless Tubular Gallery Guard Rail!
    add_box('counter_granite_top', (0.82, 0.048, 3.96), (0.05, 0.985, 0), material=granite, parent=root, bevel=0.009, bevel_segments=2)
    # Front L-return granite bar shelf (z = +1.86) matching the L-turn in `05-bistro-giruno-dining.jpg`!
    add_box('counter_granite_L_return', (0.42, 0.048, 0.46), (0.28, 0.985, 1.75), material=granite, parent=root, bevel=0.009, bevel_segments=2)
    add_box('counter_steel_edge', (0.014, 0.046, 3.96), (0.460, 0.985, 0), material=chrome, parent=root, bevel=0.003)

    # Signature SBB Giruno Brushed-Stainless Tubular Gallery Guard Rail wrapping along the front counter!
    rail_pts = [
        (0.49, 0.0, -1.84),
        (0.49, 0.82, -1.84),
        (0.51, 0.82, 1.66),
        (0.51, 0.82, 1.98),
        (0.18, 0.82, 1.98),
        (0.18, 0.0, 1.98),
    ]
    add_tube('bistro_gallery_rail', rail_pts, radius=0.018, radial_segments=10, material=chrome, parent=root)
    for bz in (-0.95, 0.0, 0.95):
        add_cylinder(f'gallery_post_{bz:+.2f}', 0.014, 0.82, (0.50, 0.41, bz), segments=10, material=chrome, parent=root)
        add_tube(f'gallery_tie_{bz:+.2f}', [(0.34, 0.82, bz), (0.50, 0.82, bz)], radius=0.012, radial_segments=8, material=chrome, parent=root)
    # Stainless footrail along bottom
    add_cylinder('footrail_bar', 0.016, 3.60, (0.46, 0.18, 0), rot=(math.pi * 0.5, 0, 0), segments=10, material=chrome, parent=root)

    # 3. Deep Aubergine/Plum-Anthracite Recessed Service Galley Alcove (`05-bistro-giruno-dining.jpg`!)
    # Positioned cleanly along the rear half (z = -1.96 .. -0.30) so the front bistro window stays wide open!
    add_box('galley_aubergine_side_r', (0.46, 1.24, 0.075), (-0.12, 1.62, -1.92), material=aubergine, parent=root, bevel=0.008)
    add_box('galley_aubergine_side_f', (0.46, 1.24, 0.075), (-0.12, 1.62, -0.26), material=aubergine, parent=root, bevel=0.008)
    add_box('galley_aubergine_back', (0.065, 1.24, 1.72), (-0.34, 1.62, -1.09), material=aubergine, parent=root, bevel=0.008)
    add_box('galley_aubergine_header', (0.50, 0.14, 1.76), (-0.10, 2.24, -1.09), material=aubergine, parent=root, bevel=0.010)
    # Illuminated SBB Bistro Menu Header Strip + recessed galley alcove downlights!
    add_box('galley_menu_board', (0.022, 0.12, 1.56), (0.148, 2.24, -1.09), material=slate, parent=root, bevel=0.004)
    add_box('galley_menu_glow', (0.016, 0.032, 1.44), (0.156, 2.24, -1.09), material=cove, parent=root, bevel=0.002)
    for dl_z in (-1.56, -1.09, -0.62):
        add_cylinder(f'galley_downlight_{dl_z:+.2f}', 0.036, 0.012, (-0.06, 2.165, dl_z), segments=10, material=cove, parent=root)

    # 3-Tier Chrome Wire Snack/Pastry Wall Racks mounted inside the front aubergine alcove jamb (`05-bistro-giruno-dining.jpg`!)
    for ry in (1.28, 1.54, 1.80):
        add_box(f'wire_rack_shelf_{ry:.2f}', (0.28, 0.012, 0.095), (-0.08, ry, -0.34), material=chrome, parent=root, bevel=0.002)
        add_box(f'wire_rack_bar_{ry:.2f}', (0.28, 0.010, 0.010), (-0.08, ry + 0.055, -0.39), material=chrome, parent=root, bevel=0.001)
        # Packaged Swiss snacks/pastries neatly stacked inside each wire basket
        for sx_off in (-0.08, 0.0, 0.08):
            add_box(f'snack_pack_{ry:.2f}_{sx_off:+.2f}', (0.065, 0.095, 0.058), (-0.08 + sx_off, ry + 0.054, -0.34), material=pastry_tone if sx_off >= 0 else ceramic, parent=root, bevel=0.006, bevel_segments=1)

    # 4. Commercial Brushed-Stainless-Steel SBB Espresso Machine tucked neatly inside the aubergine galley alcove (z = -1.18)
    ez = -1.18
    add_box('esp_chassis_steel', (0.42, 0.36, 0.74), (-0.06, 1.24, ez), material=chrome, parent=root, bevel=0.018, bevel_segments=2)
    add_box('esp_side_cheek_l', (0.36, 0.28, 0.028), (-0.06, 1.24, ez - 0.372), material=slate, parent=root, bevel=0.008)
    add_box('esp_side_cheek_r', (0.36, 0.28, 0.028), (-0.06, 1.24, ez + 0.372), material=slate, parent=root, bevel=0.008)
    add_box('esp_front_fascia', (0.04, 0.15, 0.68), (0.15, 1.34, ez), material=slate, parent=root, bevel=0.006)
    add_box('esp_drip_tray', (0.24, 0.042, 0.68), (0.14, 1.032, ez), material=chrome, parent=root, bevel=0.006)
    add_box('esp_cup_rail', (0.36, 0.022, 0.66), (-0.06, 1.425, ez), material=chrome, parent=root, bevel=0.003)
    for cz_off in (-0.21, -0.07, 0.07, 0.21):
        add_cylinder(f'esp_cup_{cz_off:+.2f}', 0.030, 0.054, (-0.06, 1.460, ez + cz_off), radius_top=0.034, segments=12, material=ceramic, parent=root)
    for gz in (ez - 0.18, ez + 0.18):
        add_cylinder(f'group_head_{gz:+.2f}', 0.048, 0.076, (0.17, 1.25, gz), segments=14, material=chrome, parent=root)
        add_cylinder(f'portafilter_handle_{gz:+.2f}', 0.014, 0.135, (0.25, 1.195, gz), rot=(0, 0, math.pi * 0.5), segments=10, material=slate, parent=root)
    for sw_z in (ez - 0.30, ez + 0.30):
        add_tube(f'steam_wand_{sw_z:+.2f}', [(0.15, 1.30, sw_z), (0.21, 1.21, sw_z), (0.22, 1.12, sw_z)], radius=0.006, radial_segments=6, material=chrome, parent=root)

    # 5. Four Dark Woven Counter Snack Baskets & Frameless Glass Pastry Vitrine (`05-bistro-giruno-dining.jpg`!)
    for bz in (0.02, 0.34, 0.66, 0.98):
        add_box(f'snack_basket_{bz:.2f}', (0.24, 0.092, 0.25), (-0.06, 1.054, bz), material=slate, parent=root, bevel=0.010, bevel_segments=1)
        for px, pz in ((-0.05, -0.05), (0.05, 0.04), (-0.02, 0.06)):
            add_sphere(f'basket_pastry_{bz:.2f}_{px:+.2f}', 0.034, (-0.06 + px, 1.108, bz + pz), scale=(1.1, 0.65, 0.9), segments=8, rings=5, material=pastry_tone, parent=root)

    dz = 1.50
    add_box('vitrine_steel_base', (0.40, 0.026, 0.56), (0.02, 1.022, dz), material=chrome, parent=root, bevel=0.004)
    add_box('vitrine_slate_deck', (0.34, 0.010, 0.50), (0.02, 1.038, dz), material=slate, parent=root, bevel=0.002)
    add_box('vitrine_glass', (0.36, 0.25, 0.52), (0.02, 1.163, dz), material=glass, parent=root, bevel=0.004)
    for px, pz in ((-0.06, -0.12), (0.06, -0.08), (-0.04, 0.08), (0.07, 0.12)):
        add_cylinder(f'pastry_plate_{px:+.2f}_{pz:+.2f}', 0.050, 0.006, (0.02 + px, 1.046, dz + pz), segments=12, material=ceramic, parent=root)
        add_sphere(f'pastry_{px:+.2f}_{pz:+.2f}', 0.034, (0.02 + px, 1.068, dz + pz), scale=(1.15, 0.65, 0.88), segments=10, rings=6, material=pastry_tone, parent=root)

    # Named surface socket on front granite L-return bar shelf (topY = 0.985 + 0.024 = 1.009m)
    make_socket(
        'socket_lantern', (0.34, 1.009, 1.78), rot_y=0.18, scale=0.72, parent=root,
        extras={'hostSurface': 'Car07_EspressoBarLReturn', 'surfaceBounds': [0.07, 0.49, 1.52, 1.98, 1.009]},
    )

    export_glb(os.path.join(out_dir, 'interior', 'cafe-counter.glb'))


def build_cafe_stool(out_dir):
    """Architectural cantilevered brushed-aluminum & matte-graphite Swiss bistro barstool (ZERO WOOD!)."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeStoolRoot', (0, 0, 0))

    mineral = mats['theme_wood']
    alu = mats['theme_brass']
    slate = mats['matte_slate']
    uph = mats['theme_upholstery_primary']

    # Sleek architectural cantilevered tubular sled base + brushed-aluminum footrest
    for sz in (-0.17, 0.17):
        frame_pts = [
            (0.18, 0.014, sz),
            (-0.18, 0.014, sz),
            (-0.15, 0.66, sz * 0.82),
            (0.15, 0.66, sz * 0.82),
        ]
        add_tube(f'stool_sled_{sz:+.2f}', frame_pts, radius=0.013, radial_segments=8, material=slate, parent=root)
    add_box('stool_base_tie_f', (0.022, 0.022, 0.34), (-0.18, 0.014, 0), material=slate, parent=root, bevel=0.004)
    add_box('stool_base_tie_r', (0.022, 0.022, 0.34), (0.18, 0.014, 0), material=slate, parent=root, bevel=0.004)
    add_cylinder('stool_footbar_alu', 0.011, 0.36, (-0.165, 0.25, 0), rot=(math.pi * 0.5, 0, 0), segments=10, material=alu, parent=root)

    # Tailored Kvadrat wool round seat cushion
    seat_prof = [
        (0.001, 0.67), (0.185, 0.67), (0.202, 0.695), (0.202, 0.735),
        (0.185, 0.755), (0.001, 0.762),
    ]
    add_lathe('stool_cushion', seat_prof, segments=22, pos=(0, 0, 0), material=uph, parent=root, smooth=True, smooth_angle_deg=65.0)

    # Contoured matte mineral-composite low lumbar backrest on brushed-aluminum posts
    back_secs = []
    for y_val in (0.85, 0.96):
        ring = []
        for i in range(9):
            a = -0.34 * math.pi + (i / 8.0) * (0.68 * math.pi)
            ring.append((math.cos(a) * 0.20, y_val, math.sin(a) * 0.20))
        back_secs.append(ring)
    add_loft('stool_backrest', back_secs, closed_ring=False, cap_start=False, cap_end=False, material=mineral, parent=root, solidify=0.022, smooth=True, smooth_angle_deg=60.0)
    for sz in (-0.10, 0.10):
        add_tube(f'stool_back_post_{sz:+.2f}', [(0.15, 0.68, sz), (0.195, 0.74, sz), (0.195, 0.88, sz)], radius=0.009, radial_segments=7, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'cafe-stool.glb'))


def build_curtain_panel(out_dir):
    """
    Authentic SBB Giruno Motorized Top-Down Roller Sunshade (`curtain-panel.glb`, matches `02-giruno-1st-seat-sockets-2.jpg`!):
    - Ultra-lean single-mesh matte technical roller blind (y: 0..-0.92, z: -0.80..+0.80) so 1 blind per window
      scales cleanly top-down from the window pelmet (zero wavy vertical drapes & 65+ draw calls saved!).
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CurtainPanelRoot', (0, 0, 0))

    shade = mats['theme_curtain']
    add_box('sbb_roller_blind', (0.008, 0.92, 1.60), (0.0, -0.46, 0.0), material=shade, parent=root, bevel=0.0)

    export_glb(os.path.join(out_dir, 'interior', 'curtain-panel.glb'))


def build_prop_gramophone(out_dir):
    """
    Modernized `prop-gramophone.glb` (ZERO WOOD!):
    Anodized brushed-aluminum Bang & Olufsen-inspired Hi-Fi speaker with Kvadrat woven wool
    acoustic grille & precision CNC machined rotating `turntable` volume/playback dial on top!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropGramophoneRoot', (0, 0, 0))
    turntable = make_group('turntable', (0, 0.162, 0), parent=root)

    alu = mats['matte_aluminum']
    slate = mats['matte_slate']
    wool_grille = mats['theme_acoustic_panel']
    accent = mats['theme_brass']
    cove = mats['cove_led_warm']

    # Precision-milled anodized brushed-aluminum unibody shell + Kvadrat acoustic fabric front/back grilles
    add_box('hifi_rubber_feet', (0.30, 0.014, 0.16), (0, 0.007, 0), material=slate, parent=root, bevel=0.004)
    add_box('hifi_alu_chassis', (0.34, 0.145, 0.18), (0, 0.086, 0), material=alu, parent=root, bevel=0.022, bevel_segments=2)
    add_box('hifi_top_plate', (0.33, 0.012, 0.17), (0, 0.158, 0), material=alu, parent=root, bevel=0.005)
    for s_z in (-1, 1):
        add_box(f'hifi_wool_grille_{s_z:+.0f}', (0.30, 0.118, 0.014), (0, 0.086, s_z * 0.088), material=wool_grille, parent=root, bevel=0.004)
        # Subtle anodized acoustic micro-louvers framing the fabric grille
        for k in (-0.10, 0.0, 0.10):
            add_box(f'hifi_alu_bar_{s_z:+.0f}_{k:+.2f}', (0.006, 0.114, 0.008), (k, 0.086, s_z * 0.094), material=accent, parent=root, bevel=0.001)
    add_cylinder('hifi_led_dot', 0.005, 0.006, (0.12, 0.164, 0.055), segments=10, material=cove, parent=root)

    # Animated `turntable` precision-machined brushed-aluminum rotary dial disc
    add_cylinder('dial_platter', 0.058, 0.012, (0, 0.008, 0), segments=24, material=alu, parent=turntable, bevel=0.002)
    add_cylinder('dial_core', 0.044, 0.015, (0, 0.009, 0), segments=20, material=slate, parent=turntable)
    add_box('dial_index_mark', (0.005, 0.017, 0.022), (0, 0.010, 0.032), material=accent, parent=turntable, bevel=0.001)

    export_glb(os.path.join(out_dir, 'interior', 'prop-gramophone.glb'))


def build_prop_sketchbook(out_dir):
    """Minimalist hardcover travel journal with naturally arched pages & anodized brushed-aluminum pen."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSketchbookRoot', (0, 0, 0))

    cover = mats['book_cover']
    pages = mats['book_pages']
    ribbon = mats['theme_upholstery_primary']
    alu = mats['matte_aluminum']
    pen_grip = mats['matte_slate']

    add_box('sk_spine', (0.024, 0.008, 0.235), (0, 0.004, 0), material=cover, parent=root, bevel=0.002)
    add_box('sk_cov_l', (0.156, 0.007, 0.235), (-0.080, 0.005, 0), rot=(0, 0, -0.025), material=cover, parent=root, bevel=0.002)
    add_box('sk_cov_r', (0.156, 0.007, 0.235), (0.080, 0.005, 0), rot=(0, 0, 0.025), material=cover, parent=root, bevel=0.002)

    for side_s in (-1, 1):
        secs = []
        for z_loc in (-0.108, 0.108):
            ring = []
            for i in range(10):
                t = i / 9.0
                lx = side_s * (0.004 + t * 0.145)
                arch = math.sin(t * math.pi) * 0.018 + (1.0 - t) * 0.002
                ring.append((lx, 0.014 + arch, z_loc))
            for i in range(9, -1, -1):
                t = i / 9.0
                lx = side_s * (0.004 + t * 0.145)
                ring.append((lx, 0.008 + t * 0.002, z_loc))
            secs.append(ring)
        add_loft(f'sk_pages_{side_s:+.0f}', secs, closed_ring=True, cap_start=True, cap_end=True, material=pages, parent=root, smooth=True, smooth_angle_deg=45.0)

    add_tube('sk_ribbon', [(0, 0.016, 0.04), (0.010, 0.017, 0.11), (0.032, 0.004, 0.155)], radius=0.0035, radial_segments=6, material=ribbon, parent=root)

    pen_prof = [
        (0.002, -0.076), (0.0058, -0.066), (0.0062, 0.022), (0.0048, 0.050), (0.0006, 0.078),
    ]
    add_lathe('sk_anodized_pen', pen_prof, segments=12, pos=(0.045, 0.034, 0.035), rot=(0.05, 0.42, math.pi * 0.5), material=alu, parent=root)
    add_cylinder('sk_pen_ring', 0.0068, 0.012, (0.032, 0.034, 0.041), rot=(0.05, 0.42, math.pi * 0.5), segments=12, material=pen_grip, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-sketchbook.glb'))


def build_prop_lantern(out_dir):
    """Matte-stone & frosted opal-glass architectural portable lantern with brushed-aluminum carry loop."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropLanternRoot', (0, 0, 0))

    slate = mats['matte_slate']
    alu = mats['matte_aluminum']
    globe = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    base_prof = [
        (0.001, 0.0), (0.078, 0.0), (0.082, 0.012), (0.082, 0.076),
        (0.074, 0.082), (0.001, 0.082),
    ]
    add_lathe('lantern_base', base_prof, segments=22, pos=(0, 0, 0), material=slate, parent=root, smooth=True, smooth_angle_deg=50.0)
    add_sphere('lantern_opal_orb', 0.078, (0, 0.145, 0), segments=20, rings=12, material=globe, parent=root)
    add_sphere('lantern_led_core', 0.028, (0, 0.145, 0), segments=10, rings=8, material=filament, parent=root)

    loop_pts = [
        (-0.082, 0.072, 0), (-0.095, 0.155, 0), (-0.074, 0.245, 0),
        (0.0, 0.278, 0),
        (0.074, 0.245, 0), (0.095, 0.155, 0), (0.082, 0.072, 0),
    ]
    add_tube('lantern_carry_loop', loop_pts, radius=0.0055, radial_segments=8, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-lantern.glb'))


def build_prop_fern(out_dir):
    """Sculptural matte-ceramic architectural cylindrical planter with sculpted Nordic fern fronds."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropFernRoot', (0, 0, 0))

    pot = mats['terracotta']   # Architectural matte-ceramic pale stone (#dfe3e6)
    soil = mats['soil_dark']
    frond_mat = mats['fern_foliage']

    pot_prof = [
        (0.001, 0.0), (0.082, 0.0), (0.094, 0.014), (0.098, 0.175),
        (0.094, 0.184), (0.086, 0.184), (0.084, 0.158), (0.001, 0.155),
    ]
    add_lathe('fern_pot', pot_prof, segments=24, pos=(0, 0, 0), material=pot, parent=root, smooth=True, smooth_angle_deg=55.0)
    add_sphere('fern_soil', 0.086, (0, 0.156, 0), scale=(1.0, 0.22, 1.0), segments=14, rings=8, material=soil, parent=root)

    tiers = [
        (8, 0.24, 0.21, 0.10, 0.060, 0.165, 0.0),
        (6, 0.17, 0.25, 0.04, 0.048, 0.172, 0.48),
    ]
    frond_idx = 0
    for count, length, height, droop, max_w, y0, phase in tiers:
        for i in range(count):
            ang = (i / count) * math.tau + phase + (i % 2) * 0.11
            ca, sa = math.cos(ang), math.sin(ang)
            px, pz = -sa, ca
            secs = []
            n_seg = 9
            for k in range(n_seg + 1):
                t = k / n_seg
                r = 0.012 + t * length
                y = y0 + math.sin(t * math.pi * 0.68) * height - (t ** 2.6) * droop
                w = max_w * math.sin(t * math.pi) * (0.82 + 0.18 * math.sin(t * 9.0 * math.pi))
                v_dip = w * 0.18
                cx, cz = ca * r, sa * r
                secs.append([
                    (cx - px * w, y + v_dip, cz - pz * w),
                    (cx, y, cz),
                    (cx + px * w, y + v_dip, cz + pz * w),
                ])
            add_loft(
                f'fern_frond_{frond_idx}', secs, closed_ring=False, cap_start=False, cap_end=False,
                material=frond_mat, parent=root, smooth=True, smooth_angle_deg=180.0
            )
            frond_idx += 1

    export_glb(os.path.join(out_dir, 'interior', 'prop-fern.glb'))


def build_prop_spyglass(out_dir):
    """Sleek CNC brushed-aluminum laptop resting open on the window table (preserves `prop-spyglass` ID)."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSpyglassRoot', (0, 0, 0))

    alu = mats['matte_aluminum']
    slate = mats['matte_slate']
    screen = mats['laptop_screen']

    add_box('laptop_base', (0.28, 0.011, 0.195), (0, 0.006, 0.0), material=alu, parent=root, bevel=0.003)
    add_box('laptop_keys', (0.24, 0.003, 0.095), (0, 0.012, -0.022), material=slate, parent=root, bevel=0.001)
    add_box('laptop_trackpad', (0.092, 0.002, 0.056), (0, 0.012, 0.058), material=slate, parent=root, bevel=0.001)

    lid_tilt = -0.34
    add_box('laptop_lid_alu', (0.28, 0.188, 0.006), (0, 0.098, -0.125), rot=(lid_tilt, 0, 0), material=alu, parent=root, bevel=0.002)
    add_box('laptop_bezel', (0.268, 0.176, 0.004), (0, 0.098, -0.122), rot=(lid_tilt, 0, 0), material=slate, parent=root, bevel=0.001)
    add_box('laptop_display', (0.252, 0.158, 0.003), (0, 0.099, -0.120), rot=(lid_tilt, 0, 0), material=screen, parent=root, bevel=0.001)

    export_glb(os.path.join(out_dir, 'interior', 'prop-spyglass.glb'))


def build_prop_blanket(out_dir):
    """Fine-knit merino wool throw blanket draping organically over armchair."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropBlanketRoot', (0, 0, 0))

    wool = mats['wool_cream']
    stripe = mats['wool_stripe']

    path_zy = [
        (0.14, 0.018), (0.08, 0.036), (0.00, 0.044), (-0.08, 0.042),
        (-0.145, 0.020), (-0.178, -0.035), (-0.190, -0.115), (-0.198, -0.205),
    ]
    n_x = 16
    sections = []
    for k, (pz, py) in enumerate(path_zy):
        t_len = k / (len(path_zy) - 1)
        ring = []
        for ix in range(n_x + 1):
            tx = ix / n_x
            x = (tx - 0.5) * 0.44
            ripple = math.sin(tx * math.tau * 2.2 + t_len * 1.4) * (0.008 + 0.010 * t_len)
            edge_sag = -0.012 * ((tx - 0.5) * 2.0) ** 4
            ring.append((x, py + ripple + edge_sag, pz + ripple * 0.45))
        sections.append(ring)

    add_loft(
        'blanket_drape_body', sections, closed_ring=False, cap_start=False, cap_end=False,
        material=wool, parent=root, solidify=0.020, smooth=True, smooth_angle_deg=180.0
    )

    stripe_secs = []
    for k, (pz, py) in enumerate(path_zy[1:4]):
        t_len = (k + 1) / (len(path_zy) - 1)
        ring = []
        for ix in range(n_x + 1):
            tx = ix / n_x
            x = (tx - 0.5) * 0.445
            ripple = math.sin(tx * math.tau * 2.2 + t_len * 1.4) * (0.008 + 0.010 * t_len)
            edge_sag = -0.012 * ((tx - 0.5) * 2.0) ** 4
            ring.append((x, py + ripple + edge_sag + 0.012, pz + ripple * 0.45 - 0.006))
        stripe_secs.append(ring)
    add_loft(
        'blanket_stripe', stripe_secs, closed_ring=False, cap_start=False, cap_end=False,
        material=stripe, parent=root, solidify=0.007, smooth=True, smooth_angle_deg=180.0
    )

    for i in range(11):
        tx = i / 10.0
        fx = (tx - 0.5) * 0.41
        ripple = math.sin(tx * math.tau * 2.2 + 1.4) * 0.018
        pts = [
            (fx, -0.205 + ripple, -0.198 + ripple * 0.45),
            (fx + math.sin(i * 1.7) * 0.004, -0.245 + ripple, -0.202 + ripple * 0.45),
        ]
        add_tube(f'blanket_fringe_{i}', pts, radius=0.0045, radial_segments=5, material=wool if i % 2 == 0 else stripe, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-blanket.glb'))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_armchair(out_dir)
    build_lounge_table(out_dir)
    build_bistro_bench(out_dir)
    build_sleeper_berth(out_dir)
    build_sleeper_minicabin(out_dir)
    build_sleeper_deluxe(out_dir)
    build_table_lamp(out_dir)
    build_tea_service(out_dir)
    build_cafe_counter(out_dir)
    build_cafe_stool(out_dir)
    build_curtain_panel(out_dir)
    build_prop_gramophone(out_dir)
    build_prop_sketchbook(out_dir)
    build_prop_lantern(out_dir)
    build_prop_fern(out_dir)
    build_prop_spyglass(out_dir)
    build_prop_blanket(out_dir)


if __name__ == '__main__':
    main()
