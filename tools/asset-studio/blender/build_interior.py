"""
Chill Window 2.0 — Blender 5.3.0 Contemporary Swiss / Nordic Non-Wood Interior & Props Foundry (`build_interior.py`)

Generates 15 sculpted, 100% NON-WOOD Contemporary Swiss / Nordic rail interior GLBs
in `public/models/interior/` (SBB Giruno / Glacier Express Excellence Class / refurbished SJ & Vy):

  Furniture & Fittings:
    - armchair.glb        (First-class sculpted mineral-composite & aluminum shell armchair, headrest wings, slim brushed-aluminum armrests, Kvadrat wool upholstery)
    - lounge-table.glb    (Cantilevered matte-mineral & brushed-aluminum lounge table, dark anodized bevel trim, flush inductive charger puck)
    - parlor-stove.glb    (Sleek architectural vapor/linear ambient light console — zero antique cast-iron look, preserves toggleable warm `stove_ember` glow!)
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
    export_glb,
    get_foundry_materials,
    make_group,
    reset_scene,
)


def build_armchair(out_dir):
    """
    Authentic SBB Giruno 1st Class High-Back Ergonomic Railway Seat (`armchair.glb`, facing +Z, 100% NON-WOOD!):
    Faithfully modeled from `01-giruno-1st-seat-sockets-1.jpg`, `02-giruno-1st-seat-sockets-2.jpg` & `03-seat-giruno-1st-class.jpg`:
      - Plush contoured dotted-grey technical wool seat pan & tall backrest (`theme_upholstery_primary`)
      - True trapezoidal SBB Signal Red headrest antimacassar (`theme_headrest_accent`) with crisp white `1` & SBB bar
      - Dark padded charcoal leather-top armrests (`matte_slate`) on satin-silver chamfered lower bars (`theme_brass`)
      - Recessed dual Swiss Type J power socket block (`ext_swiss_white` / `matte_slate` + cyan status LED) tucked directly beneath the armrest!
      - Brushed satin-aluminum D-shaped shoulder grab handles (`theme_brass`) & matte light composite rear shell (`theme_wood`)
      - Ultra-lean triangle budget (~1,250 tris) so 7x (2+1) bays stay locked at 60 FPS!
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
    add_box('seat_head_shell', (0.47, 0.21, 0.112), (0, 1.075, -0.228), rot=(back_tilt * 0.60, 0, 0), material=uph, parent=root, bevel=0.022, bevel_segments=1)
    for sx in (-1, 1):
        add_box(f'seat_back_spine_{sx:+.0f}', (0.032, 0.60, 0.056), (sx * 0.236, 0.66, -0.180), rot=(back_tilt, 0, 0), material=shell_comp, parent=root, bevel=0.007, bevel_segments=1)

    # 3. Plush Contoured Dotted-Grey Wool Seat Cushion (top y=0.43m) & Tall Ergonomic Backrest (`01` & `02`!)
    add_box('seat_cushion_pan', (0.47, 0.112, 0.48), (0, 0.382, 0.042), rot=(-0.04, 0, 0), material=uph, parent=root, bevel=0.030, bevel_segments=2)
    add_box('seat_cushion_front_roll', (0.46, 0.095, 0.11), (0, 0.372, 0.258), rot=(0.14, 0, 0), material=uph, parent=root, bevel=0.032, bevel_segments=2)
    add_box('back_cushion_main', (0.44, 0.62, 0.088), (0, 0.69, -0.152), rot=(back_tilt, 0, 0), material=uph, parent=root, bevel=0.024, bevel_segments=2)
    for sx in (-1, 1):
        add_box(f'back_bolster_{sx:+.0f}', (0.062, 0.56, 0.072), (sx * 0.194, 0.68, -0.130), rot=(back_tilt, sx * -0.16, 0), material=uph, parent=root, bevel=0.016, bevel_segments=1)

    # 4. TRUE TRAPEZOIDAL SBB SIGNAL RED HEADREST ANTIMACASSAR COVER (`02-giruno-1st-seat-sockets-2.jpg`!)
    # Wide upper band tapering cleanly to chamfered lower corners, extruded along X then rotated Ry(+pi/2) to face +Z!
    trap_poly = [
        (-0.190, 0.092),
        (0.190, 0.092),
        (0.190, -0.005),
        (0.132, -0.090),
        (-0.132, -0.090),
        (-0.190, -0.005),
    ]
    add_extruded_polygon_x(
        'headrest_antimacassar_trap', trap_poly, 0.032,
        pos=(0, 1.072, -0.172), rot=(back_tilt * 0.55, math.pi * 0.5, 0),
        material=headrest_red, parent=root, bevel=0.008, bevel_segments=1
    )
    add_box('headrest_antimacassar_top', (0.38, 0.024, 0.104), (0, 1.168, -0.220), rot=(back_tilt * 0.55, 0, 0), material=headrest_red, parent=root, bevel=0.006, bevel_segments=1)
    # Crisp white SBB 1st Class "1" numeral (viewer's top-left -> -X!) + subtle white SBB emblem bar (viewer's bottom-right -> +X)!
    add_box('headrest_class1_stem', (0.011, 0.048, 0.008), (-0.118, 1.116, -0.150), rot=(back_tilt * 0.55, 0, 0), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)
    add_box('headrest_class1_serif', (0.020, 0.010, 0.008), (-0.125, 1.132, -0.148), rot=(back_tilt * 0.55, 0, 0.42), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)
    add_box('headrest_sbb_bar', (0.072, 0.010, 0.006), (0.056, 1.012, -0.146), rot=(back_tilt * 0.55, 0, 0), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # 5. ICONIC BRUSHED SATIN-ALUMINUM D-SHAPED AISLE SHOULDER GRAB HANDLES (`02` & `03-seat-giruno-1st-class.jpg`!)
    for sx in (-1, 1):
        handle_pts = [
            (sx * 0.232, 0.90, -0.202),
            (sx * 0.282, 0.90, -0.184),
            (sx * 0.282, 0.74, -0.156),
            (sx * 0.232, 0.74, -0.174),
        ]
        add_tube(f'sbb_grab_handle_{sx:+.0f}', handle_pts, radius=0.010, radial_segments=7, material=trim_alu, parent=root)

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

    export_glb(os.path.join(out_dir, 'interior', 'armchair.glb'))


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

    export_glb(os.path.join(out_dir, 'interior', 'bistro-bench.glb'))


def build_parlor_stove(out_dir):
    """
    Contemporary Swiss Architectural Ambient Vapor / Linear Glow Console (`parlor-stove.glb`,
    facing +X into Lounge):
    - Replaces antique cast-iron stove & logs with a minimalist brushed-aluminum, dark-basalt,
      and smoked-glass architectural hearth monolith!
    - Preserves interactive warm toggleable `stove_ember` linear glow & ceiling column integration.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ParlorStoveRoot', (0, 0, 0))

    slate = mats['matte_slate']
    basalt = mats['hearth_tile']
    alu = mats['theme_brass']
    ember = mats['stove_ember']
    glass = mats['glass_clear']

    # 1. Flush honed dark-basalt architectural plinth
    add_box('console_plinth', (0.72, 0.036, 0.92), (0, 0.018, 0), material=basalt, parent=root, bevel=0.008)

    # 2. Monolithic matte-graphite architectural ambient console body with vertical brushed-aluminum framing fins
    add_box('console_lower_body', (0.44, 0.44, 0.78), (-0.04, 0.256, 0), material=slate, parent=root, bevel=0.016)
    add_box('console_upper_body', (0.44, 0.44, 0.78), (-0.04, 1.12, 0), material=slate, parent=root, bevel=0.016)
    add_box('console_back_column', (0.16, 0.48, 0.78), (-0.18, 0.69, 0), material=slate, parent=root, bevel=0.010)
    # Brushed-aluminum vertical framing blades flanking the recessed light hearth
    for sz in (-0.37, 0.37):
        add_box(f'console_alu_fin_{sz:+.2f}', (0.46, 1.30, 0.032), (-0.03, 0.69, sz), material=alu, parent=root, bevel=0.005)
    # Horizontal brushed-aluminum ledge trims above & below the light bay
    for sy in (0.475, 0.905):
        add_box(f'console_alu_ledge_{sy:.3f}', (0.47, 0.022, 0.78), (-0.03, sy, 0), material=alu, parent=root, bevel=0.004)

    # 3. Recessed Contemporary Linear Vapor-Glow Hearth Bay (+X face — warm amber architectural glow!)
    add_box('vapor_glow_bar', (0.10, 0.065, 0.62), (0.04, 0.52, 0), material=ember, parent=root, bevel=0.012)
    add_box('vapor_glow_plume', (0.055, 0.24, 0.56), (0.04, 0.67, 0), material=ember, parent=root, bevel=0.018)
    # Architectural brushed-aluminum light-diffuser louvers inside bay
    for lz in (-0.22, -0.11, 0.0, 0.11, 0.22):
        add_box(f'console_diffuser_rib_{lz:+.2f}', (0.06, 0.38, 0.012), (-0.08, 0.69, lz), material=alu, parent=root, bevel=0.002)
    # Flush smoked glass screen shielding the vapor-glow bay
    add_box('console_glass_pane', (0.010, 0.41, 0.68), (0.185, 0.69, 0), material=glass, parent=root, bevel=0.0, smooth=False)

    # 4. Sleek slim vertical matte-graphite & brushed-aluminum architectural ceiling conduit column
    add_box('console_ceiling_conduit', (0.18, 1.36, 0.24), (-0.08, 2.02, 0), material=slate, parent=root, bevel=0.012)
    add_box('console_conduit_strip', (0.016, 1.34, 0.055), (0.015, 2.02, 0), material=alu, parent=root, bevel=0.003)

    export_glb(os.path.join(out_dir, 'interior', 'parlor-stove.glb'))


def build_sleeper_berth(out_dir):
    """
    Authentic ÖBB/SBB Nightjet New Generation Private Sleeper Compartment (`Abteil`, `sleeper-berth.glb`, 100% NON-WOOD!):
    Faithfully modeled from `09-compartment-nightjet-new.jpg` & `10-compartment-oebb-abteil.jpg`:
      - Occupies ONE full 3.12m panoramic window bay (`lz = -1.56 .. +1.56`, `lx = -0.96 .. +0.96`, mounted at `x = -0.42`):
        - `lx = -0.96` aligns flush with the `-X` panoramic coach window (`x = -1.38`)
        - `lx = +0.96` forms the modern Architectural Glass Corridor Partition (`x = +0.54`) separating the private
          compartment from the `+X` side walkway!
      - Facing Lower Berths (`y = 0.42`, mattress top `0.52`) & Facing Upper Berths (`y = 1.34`, mattress top `1.44`)
        flanking the wide unobstructed `-X` panoramic window!
      - Sculpted curved matte-white composite upper-bunk safety rails (`09` & `10`) sweeping gracefully up toward
        the illuminated recessed white overhead power-socket & reading-lamp alcove, with dark lower trim & round
        charcoal berth badges (`44`, `83`, `84`).
      - Dark charcoal Kvadrat wool mattresses, side backrest bolsters & hanging charcoal fabric bedside storage pockets!
      - Iconic Nightjet Signal-Red folded blankets (`theme_headrest_accent` — live-themeable!) + crisp white pillows
        + neatly folded crisp white sheets (`nordic_duvet`) on every berth!
      - Cantilevered window-side breakfast table with recessed cupholders, alpine mineral water bottle & drinking glass!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperBerthRoot', (0, 0, 0))

    wall_white = mats['theme_wainscot']          # Crisp matte glacier-white composite walls & curved upper guards
    comp_trim = mats['theme_wood']               # Architectural mineral-composite trim & bunk substructure
    collar_grey = mats['nightjet_collar_grey']   # Cool matte-grey composite table rim & shelf brackets
    charcoal = mats['nordic_charcoal_wool']      # Dark charcoal Kvadrat wool mattresses & bolsters
    pocket_wool = mats['theme_acoustic_panel']   # Dark charcoal wool-felt wall cushions & hanging storage pockets
    blanket_red = mats['theme_headrest_accent']  # Iconic Nightjet Signal-Red folded blanket (live-themeable!)
    duvet_white = mats['nordic_duvet']           # Crisp hotel-white folded sheet & plump pillow
    table_white = mats['bistro_table_white']     # Matte light-stone cantilevered breakfast tabletop
    alu = mats['theme_brass']                    # Brushed anodized aluminum mullions, pocket rods & handles
    slate = mats['matte_slate']                  # Dark charcoal berth badges, cupholders & rubber rail trim
    swiss_white = mats['ext_swiss_white']        # Power socket faces & crisp numeral marks on dark badges
    swiss_red = mats['ext_swiss_red']            # Red emergency hammer accent (`10-compartment-oebb-abteil.jpg`)
    cove = mats['cove_led_warm']                 # Warm indirect recessed overhead alcove & reading spotlights
    glass = mats['glass_clear']                  # Tall clear sliding glass corridor partition & drinking glass
    frosted = mats['frosted_glass']              # Subtle etched privacy band on corridor glass door
    water_blue = mats['nightjet_water_blue']     # Alpine mineral water bottle cap & water tint
    perf_ceil = mats['theme_ceiling']            # Perforated acoustic ceiling insert with recessed spotlights

    # 1. Transverse Matte-White Compartment Partition Bulkheads (`lz = -1.54` & `+1.54`, aligning cleanly on coach piers!)
    for s_z in (-1, 1):
        wz = s_z * 1.54
        in_z = wz - s_z * 0.036
        add_box(f'abteil_wall_{s_z:+.0f}', (1.92, 2.12, 0.056), (0.0, 1.06, wz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
        # Subtle charcoal baseboard strip
        add_box(f'abteil_base_{s_z:+.0f}', (1.88, 0.065, 0.020), (0.0, 0.033, in_z), material=slate, parent=root, bevel=0.002, bevel_segments=1)

        # Lower & Upper Charcoal Wool Wall Backrest Bolsters wrapping cleanly along each berth wall (`09` & `10`!)
        # Lower backrest bolster + window-end bolster cheek
        add_box(f'low_back_pad_{s_z:+.0f}', (1.76, 0.34, 0.048), (-0.02, 0.68, in_z - s_z * 0.018), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        add_box(f'low_win_cheek_{s_z:+.0f}', (0.052, 0.34, 0.66), (-0.91, 0.68, s_z * 1.15), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        # Upper backrest bolster + window-end charcoal wrap cushion (`09-compartment-nightjet-new.jpg`!)
        add_box(f'up_back_pad_{s_z:+.0f}', (1.76, 0.30, 0.046), (-0.02, 1.58, in_z - s_z * 0.018), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)
        add_box(f'up_win_cheek_{s_z:+.0f}', (0.052, 0.30, 0.64), (-0.91, 1.58, s_z * 1.15), material=charcoal, parent=root, bevel=0.014, bevel_segments=1)

        # Hanging Charcoal Wool-Felt Bedside Storage Pockets on thin brushed-aluminum wall rods (`09` & `10`!)
        for p_idx, py in enumerate((0.96, 1.86)):
            px = -0.34 if p_idx == 0 else -0.44
            add_box(f'pocket_body_{s_z:+.0f}_{p_idx}', (0.34, 0.24, 0.028), (px, py, in_z - s_z * 0.014), material=pocket_wool, parent=root, bevel=0.008, bevel_segments=1)
            add_box(f'pocket_flap_{s_z:+.0f}_{p_idx}', (0.32, 0.12, 0.016), (px, py - 0.05, in_z - s_z * 0.028), material=charcoal, parent=root, bevel=0.005, bevel_segments=1)
            add_cylinder(f'pocket_rod_{s_z:+.0f}_{p_idx}', 0.006, 0.36, (px, py + 0.12, in_z - s_z * 0.012), rot=(0, 0, math.pi * 0.5), segments=8, material=alu, parent=root)

        # Round Dark-Charcoal Berth-Number Badges (`83` / `84` beside upper pockets)
        add_cylinder(f'up_badge_{s_z:+.0f}', 0.028, 0.008, (-0.70, 1.88, in_z - s_z * 0.004), rot=(math.pi * 0.5, 0, 0), segments=12, material=slate, parent=root)
        add_box(f'up_badge_num_{s_z:+.0f}', (0.024, 0.014, 0.004), (-0.70, 1.88, in_z - s_z * 0.009), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # Signature Red Emergency Hammer Accent mounted cleanly on the +Z white wall beside the window (`10-compartment-oebb-abteil.jpg`)
    add_box('hammer_mount', (0.068, 0.145, 0.024), (-0.72, 1.14, 1.495), material=slate, parent=root, bevel=0.004, bevel_segments=1)
    add_box('hammer_handle_red', (0.024, 0.132, 0.020), (-0.71, 1.13, 1.482), material=swiss_red, parent=root, bevel=0.004, bevel_segments=1)
    add_box('hammer_head_red', (0.072, 0.026, 0.022), (-0.72, 1.19, 1.482), material=swiss_red, parent=root, bevel=0.004, bevel_segments=1)

    # 2. Facing Lower Berths (`lz = -1.10` & `+1.10`, mattress top `y = 0.50`) + Iconic Nightjet Red Blankets & White Pillows
    for s_z in (-1, 1):
        bz = s_z * 1.10
        inner_edge_z = s_z * 0.70
        # Recessed under-berth luggage plinth + matte-white front bunk fascia
        add_box(f'low_plinth_{s_z:+.0f}', (1.76, 0.34, 0.72), (-0.02, 0.17, bz + s_z * 0.04), material=slate, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'low_deck_{s_z:+.0f}', (1.84, 0.072, 0.80), (-0.02, 0.376, bz), material=wall_white, parent=root, bevel=0.012, bevel_segments=1)
        add_box(f'low_trim_{s_z:+.0f}', (1.84, 0.018, 0.020), (-0.02, 0.342, inner_edge_z), material=collar_grey, parent=root, bevel=0.003, bevel_segments=1)

        # Tailored Dark-Charcoal Kvadrat Wool Mattress (top y = 0.50)
        add_box(f'low_mattress_{s_z:+.0f}', (1.80, 0.115, 0.76), (-0.02, 0.455, bz), material=charcoal, parent=root, bevel=0.028, bevel_segments=2)

        # Iconic Nightjet Signal-Red Folded Blanket + Neatly Folded Crisp White Sheet + Plump White Pillow (`10-compartment-oebb-abteil.jpg`!)
        add_sculpted_cushion(
            f'low_red_blanket_{s_z:+.0f}', (0.94, 0.046, 0.68),
            pos=(-0.38, 0.530, bz), crown=0.012, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'low_white_sheet_{s_z:+.0f}', (0.48, 0.036, 0.44),
            pos=(-0.22, 0.562, bz - s_z * 0.04), crown=0.008, material=duvet_white, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'low_pillow_{s_z:+.0f}', (0.46, 0.115, 0.36),
            pos=(-0.54, 0.595, bz + s_z * 0.12), rot=(s_z * -0.22, 0, -0.14),
            crown=0.026, material=duvet_white, parent=root, subsurf=0
        )

    # 3. Facing Upper Berths (`lz = -1.10` & `+1.10`, deck `y = 1.34`, mattress top `y = 1.46`) + Sculpted Curved Matte-White Safety Rails!
    #    Sculpted 2D profile in (X, Y) extruded along Z (via add_extruded_polygon_x rotated 90 deg around Y):
    #    Rises gracefully near the window end (`lx = -0.92 .. -0.34`) to cradle the illuminated center shelf (`09` & `10`!)
    rail_poly = [
        (-0.92, 1.32),
        (-0.92, 1.72),
        (-0.82, 1.72),
        (-0.74, 1.70),
        (-0.66, 1.65),
        (-0.58, 1.59),
        (-0.50, 1.54),
        (-0.40, 1.51),
        (0.86, 1.51),
        (0.88, 1.48),
        (0.88, 1.32),
    ]
    for s_z in (-1, 1):
        bz = s_z * 1.10
        rail_z = s_z * 0.70
        # Upper berth platform deck
        add_box(f'up_deck_{s_z:+.0f}', (1.84, 0.068, 0.78), (-0.02, 1.344, bz), material=wall_white, parent=root, bevel=0.010, bevel_segments=1)
        # Signature Sculpted Curved Matte-White Upper-Bunk Safety Rail (`09` & `10`!)
        # Note: add_extruded_polygon_x extrudes (z, y) along X; rotating rot=(0, -pi/2, 0) maps local +Z -> +X!
        # Let's check: Rx/Ry rotation of (0, y, z) by Ry(-pi/2): x' = -z, z' = x; by Ry(+pi/2): x' = +z, z' = -x!
        add_extruded_polygon_x(
            f'up_curved_rail_{s_z:+.0f}', rail_poly, 0.036,
            pos=(0.0, 0.0, rail_z), rot=(0, math.pi * 0.5, 0),
            material=wall_white, parent=root, bevel=0.008, bevel_segments=1
        )
        # Dark matte anodized rubber bottom lip rail beneath the curved white guard (`10-compartment-oebb-abteil.jpg`)
        add_cylinder(
            f'up_rail_lip_{s_z:+.0f}', 0.014, 1.80,
            (-0.02, 1.318, rail_z - s_z * 0.010), rot=(0, 0, math.pi * 0.5),
            segments=10, material=slate, parent=root
        )
        # Round charcoal berth-number badge `44` centered cleanly on the white safety rail face!
        add_cylinder(
            f'rail_badge_{s_z:+.0f}', 0.036, 0.008,
            (-0.14, 1.415, rail_z - s_z * 0.020), rot=(math.pi * 0.5, 0, 0),
            segments=14, material=slate, parent=root
        )
        add_box(
            f'rail_badge_num_{s_z:+.0f}', (0.034, 0.016, 0.004),
            (-0.14, 1.415, rail_z - s_z * 0.025), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1
        )

        # Dark charcoal wool mattress + Nightjet Signal-Red folded blanket + white sheet + crisp white pillow!
        add_box(f'up_mattress_{s_z:+.0f}', (1.78, 0.105, 0.74), (-0.02, 1.425, bz), material=charcoal, parent=root, bevel=0.026, bevel_segments=2)
        add_sculpted_cushion(
            f'up_red_blanket_{s_z:+.0f}', (1.14, 0.044, 0.64),
            pos=(-0.20, 1.495, bz), crown=0.011, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'up_white_sheet_{s_z:+.0f}', (0.58, 0.034, 0.42),
            pos=(-0.08, 1.525, bz - s_z * 0.04), crown=0.008, material=duvet_white, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'up_pillow_{s_z:+.0f}', (0.44, 0.115, 0.34),
            pos=(0.56, 1.545, bz + s_z * 0.08), rot=(s_z * -0.18, 0, 0.24),
            crown=0.024, material=duvet_white, parent=root, subsurf=0
        )

        # Warm recessed under-bunk reading glow strip lighting the lower berth cleanly (`10-compartment-oebb-abteil.jpg`)
        add_box(f'low_reading_led_{s_z:+.0f}', (0.64, 0.014, 0.024), (-0.36, 1.304, bz + s_z * 0.28), material=cove, parent=root, bevel=0.002, bevel_segments=1)

    # 4. Cantilevered Window-Side Breakfast Table (`lx = -0.58, lz = 0.0, top y = 0.68`) + Cupholders, Water Bottle & Glass (`10`)!
    add_box('abteil_table_top', (0.62, 0.028, 0.56), (-0.58, 0.666, 0.0), material=table_white, parent=root, bevel=0.010, bevel_segments=2)
    add_box('abteil_table_rim', (0.638, 0.022, 0.582), (-0.58, 0.656, 0.0), material=collar_grey, parent=root, bevel=0.006, bevel_segments=1)
    add_box('abteil_table_bracket', (0.44, 0.042, 0.12), (-0.72, 0.628, 0.0), material=collar_grey, parent=root, bevel=0.006, bevel_segments=1)
    # Recessed dark-grey circular cupholders near the outer edge
    for cz in (-0.17, 0.17):
        add_cylinder(f'table_cupholder_{cz:+.2f}', 0.040, 0.005, (-0.76, 0.680, cz), segments=14, material=collar_grey, parent=root)
        add_cylinder(f'table_cupwell_{cz:+.2f}', 0.034, 0.006, (-0.76, 0.681, cz), segments=14, material=slate, parent=root)
    # Alpine mineral water bottle + clear tumbler glass sitting cleanly on the breakfast table (`10-compartment-oebb-abteil.jpg`!)
    bottle_prof = [
        (0.001, 0.0), (0.030, 0.0), (0.032, 0.012), (0.031, 0.115),
        (0.026, 0.155), (0.014, 0.182), (0.014, 0.198), (0.001, 0.198),
    ]
    add_lathe('water_bottle', bottle_prof, segments=14, pos=(-0.76, 0.682, 0.17), material=glass, parent=root, smooth=True)
    add_cylinder('water_bottle_fill', 0.028, 0.105, (-0.76, 0.738, 0.17), segments=12, material=water_blue, parent=root)
    add_cylinder('water_bottle_cap', 0.016, 0.018, (-0.76, 0.884, 0.17), segments=12, material=water_blue, parent=root)
    add_cylinder('water_glass', 0.028, 0.082, (-0.76, 0.723, -0.17), radius_top=0.032, segments=14, material=glass, parent=root)
    # Window-sill Swiss power-outlet strip (`10-compartment-oebb-abteil.jpg`)
    add_box('low_socket_strip', (0.055, 0.068, 0.22), (-0.91, 0.76, 0.62), material=swiss_white, parent=root, bevel=0.004, bevel_segments=1)
    add_box('low_socket_recess', (0.012, 0.042, 0.16), (-0.88, 0.76, 0.62), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    # 5. Illuminated Recessed White Overhead Power-Socket & Reading-Lamp Alcove (`09-compartment-nightjet-new.jpg`!)
    #    Positioned cleanly above the panoramic window upper rim (`y = 1.66 .. 2.08`, compact Z span `-0.42 .. +0.42`)
    #    so BOTH Lower & Upper Berth vistas have huge unobstructed alpine panoramic views!
    add_box('alcove_center_shelf', (0.34, 0.032, 0.88), (-0.78, 1.676, 0.0), material=table_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('alcove_shelf_rim', (0.355, 0.024, 0.90), (-0.78, 1.668, 0.0), material=collar_grey, parent=root, bevel=0.005, bevel_segments=1)
    # Recessed warm spotlight under the overhead window shelf (`10-compartment-oebb-abteil.jpg`!)
    add_cylinder('alcove_under_spot_ring', 0.038, 0.008, (-0.74, 1.656, 0.0), segments=12, material=alu, parent=root)
    add_cylinder('alcove_under_spot_led', 0.028, 0.010, (-0.74, 1.654, 0.0), segments=12, material=cove, parent=root)
    # Sculpted curved white upper alcove fascia & illuminated top light wash (`09-compartment-nightjet-new.jpg`)
    add_box('alcove_back_white', (0.045, 0.36, 0.96), (-0.93, 1.92, 0.0), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('alcove_top_brow', (0.28, 0.055, 1.12), (-0.82, 2.08, 0.0), material=wall_white, parent=root, bevel=0.010, bevel_segments=1)
    add_box('alcove_indirect_led', (0.042, 0.022, 0.78), (-0.84, 2.045, 0.0), material=cove, parent=root, bevel=0.002, bevel_segments=1)
    # Dual Swiss power-outlet blocks resting right above the center shelf!
    for sz in (-0.16, 0.16):
        add_box(f'up_socket_box_{sz:+.2f}', (0.042, 0.072, 0.14), (-0.89, 1.73, sz), material=swiss_white, parent=root, bevel=0.005, bevel_segments=1)
        add_box(f'up_socket_face_{sz:+.2f}', (0.010, 0.042, 0.088), (-0.866, 1.73, sz), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    # 6. Architectural Glass Corridor Partition (`lx = +0.96`, separating Private Compartment from `+X` side corridor!)
    #    Tall clear/frosted architectural sliding glass door + sidelights so BOTH interior compartment & Cabin cutaway look authentic!
    part_x = 0.94
    add_box('corr_part_header', (0.056, 0.14, 3.12), (part_x, 2.05, 0.0), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('corr_part_base', (0.052, 0.34, 3.12), (part_x, 0.17, 0.0), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    # Brushed-aluminum vertical mullions framing left/right sidelights & center sliding glass door (`lz = -0.46 .. +0.46`)
    for mz in (-1.52, -0.48, 0.48, 1.52):
        add_box(f'corr_mullion_{mz:+.2f}', (0.046, 2.08, 0.042), (part_x, 1.04, mz), material=alu, parent=root, bevel=0.004, bevel_segments=1)
    # Tall clear architectural glass panes (full visibility in Cabin cutaway + bright natural corridor light!)
    add_box('corr_glass_main', (0.012, 1.62, 3.00), (part_x, 1.16, 0.0), material=glass, parent=root, bevel=0.0, smooth=False)
    # Subtle etched frosted-glass privacy band at mid-height (`y = 0.88 .. 1.24`)
    add_box('corr_glass_frost_band', (0.016, 0.34, 2.96), (part_x, 1.06, 0.0), material=frosted, parent=root, bevel=0.0, smooth=False)
    # Sleek vertical brushed-aluminum sliding door pull handle on both sides of the corridor door
    for hx_off in (-0.036, 0.036):
        add_cylinder(f'corr_door_handle_{hx_off:+.3f}', 0.010, 0.46, (part_x + hx_off, 1.12, 0.36), segments=8, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-berth.glb'))


def build_sleeper_minicabin(out_dir):
    """
    Authentic ÖBB/SBB Nightjet New Generation Two-Tier Stacked Solo `Mini Cabins` + Locker/Stair Column
    (`sleeper-minicabin.glb`, 1.96m along Z, 1.92m along X, 2.08m tall, 100% NON-WOOD!):
    Faithfully modeled from `07-sleeper-nightjet-minicabins.jpg` & `08-sleeper-nightjet-minicabin-inside.jpg`:
      - Local footprint: `lx = -0.96 .. +0.96` (mounted at `x = -0.42` -> spans `x = -1.38 .. +0.54`, corridor on `+X`!),
        `lz = -0.98 .. +0.98`:
        - Stacked Capsule Pod Pair (`lz = -0.98 .. +0.34`, clear portal opening ~1.00m wide):
          * Signature **rounded matte-grey composite entry collars** (`nightjet_collar_grey`) wrapping the lower & upper pod entrances!
          * Sleek light matte-composite outer trim cheek (ZERO wood!), dark vertical sliding door tracks, matte-black grab handles,
            **glossy black RFID keycard readers** with glowing cyan/white status LED dot (`cab_console_glow`) & tap outline,
            and **dark charcoal oval cabin number badges (`13`, `14`)**!
          * Inside BOTH Lower (`y = 0.06..1.00`) & Upper (`y = 1.08..2.04`) Mini Cabins:
            - Micro-perforated crisp white acoustic inner walls (`theme_ceiling`), recessed fluted light-grey privacy shade,
              glowing warm recessed indirect ceiling LED bar (`cove_led_warm`),
            - Dark charcoal wool mattress (`nordic_charcoal_wool`) + charcoal backrest bolster (`theme_acoustic_panel`),
            - Iconic **Nightjet Signal-Red folded blanket** (`theme_headrest_accent` — live-themeable!) + folded crisp white sheet + plump white pillow (`nordic_duvet`),
            - **Rounded-corner cantilevered folding breakfast tray** (`08-sleeper-nightjet-minicabin-inside.jpg`) with matte-grey rim,
              recessed dark circular cupholder, white serving tray, **white lidded travel coffee cup**, and **golden breakfast roll**!
        - Between-Capsule Locker & Pull-Out Stair Column (`lz = +0.34 .. +0.98`, width 0.64m):
          * Sculpted matte-white shoe/luggage locker doors (`13`, `14`) with curved matte-grey grab rails,
          * **3 staggered dark non-slip rubber-tread pull-out climbing steps** stepping up to the upper Mini Cabin,
          * Matte-black angled stair entry handrail!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperMiniCabinRoot', (0, 0, 0))

    wall_white = mats['theme_wainscot']          # Crisp matte glacier-white capsule & locker shell
    comp_trim = mats['theme_wood']               # Cool off-white architectural composite outer cheek trim (NON-WOOD!)
    collar_grey = mats['nightjet_collar_grey']   # Signature rounded matte-grey Nightjet entry collars!
    perf_wall = mats['theme_ceiling']            # Micro-perforated white acoustic inner capsule walls
    charcoal = mats['nordic_charcoal_wool']      # Charcoal wool mattress
    bolster = mats['theme_acoustic_panel']       # Dark charcoal acoustic backrest bolster
    blanket_red = mats['theme_headrest_accent']  # Iconic Nightjet Signal-Red folded blanket (live-themeable!)
    duvet_white = mats['nordic_duvet']           # Crisp hotel-white folded sheet & plump pillow
    table_white = mats['bistro_table_white']     # Rounded-corner folding breakfast tray top
    alu = mats['theme_brass']                    # Brushed aluminum sliding door tracks & locker trim
    slate = mats['matte_slate']                  # Glossy black RFID reader, grab handles, oval `13`/`14` badges
    rubber = mats['ext_rubber']                  # Dark non-slip rubber climbing step treads
    swiss_white = mats['ext_swiss_white']        # Travel coffee cup + lid, serving tray, RFID tap icon, badge numbers
    pastry = mats['pastry_golden']               # Crusty golden Austrian/Swiss breakfast roll (`08`!)
    cove = mats['cove_led_warm']                 # Warm indirect recessed ceiling LED strip inside each pod
    rfid_led = mats['cab_console_glow']          # Soft cyan/white RFID keycard reader status LED dot (`07`!)

    # Helper: sculpted rounded-corner matte-grey Nightjet entry collar wrapping the corridor portal (`lx = +0.94`, `lz = -0.94 .. +0.32`)
    def add_rounded_collar(name_prefix, y_bot, y_top):
        h = y_top - y_bot
        yc = (y_bot + y_top) * 0.5
        # Smooth rounded corner loft along corridor face: curves cleanly from lz=-0.94 (x=+0.66) around corner (x=+0.94, z=-0.76)
        # across the corridor sill (x=+0.94, z=-0.76..+0.20) and curves neatly into the stair column (x=+0.76, z=+0.32)!
        path_xz = [
            (0.42, -0.94),
            (0.74, -0.94),
            (0.86, -0.90),
            (0.92, -0.82),
            (0.94, -0.70),
            (0.94, 0.14),
            (0.91, 0.24),
            (0.84, 0.31),
            (0.72, 0.34),
        ]
        # Build inner offset so collar is a solid 0.095m thick curved composite bumper band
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
            # Inward normal pointing into the pod (-X / +Z interior)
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

    # 1. Outer Capsule Shell Structure (Rear -Z wall, divider wall at +0.34, top crown, rear -X acoustic backing)
    add_box('pod_wall_neg_z', (1.84, 2.08, 0.048), (-0.02, 1.04, -0.956), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('pod_wall_pos_z', (1.86, 2.08, 0.048), (-0.01, 1.04, 0.336), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    # Outer -X side wall framing a cozy interior window recess (keeps light coming in without ugly solid slab)
    add_box('pod_back_lower', (0.048, 0.84, 1.32), (-0.935, 0.42, -0.31), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_back_mid', (0.048, 0.36, 1.32), (-0.935, 1.04, -0.31), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_back_top', (0.048, 0.24, 1.32), (-0.935, 1.96, -0.31), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    # Pod decks (lower base floor, mid separator deck, upper roof cap)
    add_box('pod_deck_lower', (1.82, 0.070, 1.26), (-0.01, 0.045, -0.31), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('pod_deck_mid', (1.84, 0.092, 1.26), (-0.01, 1.036, -0.31), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    add_box('pod_roof_cap', (1.84, 0.068, 1.30), (-0.01, 2.048, -0.31), material=wall_white, parent=root, bevel=0.010, bevel_segments=1)

    # Signature Rounded Matte-Grey Composite Entry Collars (`07-sleeper-nightjet-minicabins.jpg`!)
    add_rounded_collar('collar_lower', 0.008, 0.145)
    add_rounded_collar('collar_mid', 0.965, 1.138)
    add_rounded_collar('collar_top', 2.012, 2.082)

    # Sleek Light-Composite Outer Vertical Trim Cheeks + Anodized Sliding Door Tracks + RFID Readers + Oval `13`/`14` Badges!
    # Vertical front-right anodized door frame column (at `lz = +0.29`, `lx = +0.88`)
    add_box('pod_door_track_posz', (0.14, 2.04, 0.056), (0.85, 1.04, 0.29), material=alu, parent=root, bevel=0.006, bevel_segments=1)
    # Outer vertical light-composite fascia panel (100% NON-WOOD!) on `-Z` flank (`lz = -0.94`, `lx = +0.84`) hosting RFID + oval badge!
    add_box('pod_outer_fascia_negz', (0.24, 2.02, 0.048), (0.81, 1.04, -0.935), material=comp_trim, parent=root, bevel=0.006, bevel_segments=1)
    add_box('pod_outer_alu_edge', (0.024, 2.02, 0.056), (0.932, 1.04, -0.935), material=alu, parent=root, bevel=0.003, bevel_segments=1)

    # Slim vertical matte-black sliding door grab handles on both lower & upper portals (`07`)
    for h_idx, hy in enumerate((0.54, 1.56)):
        add_cylinder(f'pod_door_handle_{h_idx}', 0.010, 0.42, (0.932, hy, 0.235), segments=8, material=slate, parent=root)
        for dy in (-0.18, 0.18):
            add_box(f'pod_door_hbrk_{h_idx}_{dy:+.2f}', (0.036, 0.018, 0.018), (0.914, hy + dy, 0.235), material=slate, parent=root, bevel=0.002, bevel_segments=1)

    # Glossy Black RFID Keycard Readers (with cyan LED dot & white tap square) + Oval Dark Charcoal `13` / `14` Badges!
    # Mounted SOLIDLY on the corridor-facing `+X` outer fascia post (`lx = +0.942, lz = -0.91`) — ZERO floating in portal & clearly visible down the corridor (`07`!)
    for r_idx, ry in enumerate((0.68, 1.42)):
        add_box(f'rfid_reader_{r_idx}', (0.026, 0.165, 0.068), (0.942, ry, -0.915), material=slate, parent=root, bevel=0.005, bevel_segments=1)
        # Soft glowing cyan/white status LED dot at top of RFID reader (`07-sleeper-nightjet-minicabins.jpg`)
        add_box(f'rfid_led_{r_idx}', (0.010, 0.010, 0.018), (0.954, ry + 0.064, -0.915), material=rfid_led, parent=root, bevel=0.001, bevel_segments=1)
        # Small white tap icon square at bottom of RFID reader
        add_box(f'rfid_icon_{r_idx}', (0.008, 0.022, 0.022), (0.954, ry - 0.048, -0.915), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)
        # Oval Dark Charcoal Cabin Number Badge (`13` / `14`) cleanly tucked below RFID reader on the outer corridor post
        add_cylinder(f'pod_oval_badge_{r_idx}', 0.036, 0.010, (0.944, ry - 0.132, -0.915), rot=(0, 0, math.pi * 0.5), segments=14, material=slate, parent=root)
        add_box(f'pod_oval_num_{r_idx}', (0.006, 0.022, 0.036), (0.950, ry - 0.132, -0.915), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # 2. Inside BOTH Lower (`by = 0.08`) & Upper (`by = 1.08`) Solo Mini Cabins (`07` & `08`!)
    for p_idx, by in enumerate((0.08, 1.08)):
        ceil_y = by + 0.90
        # Sleek crisp glacier-white acoustic inner wall panels + subtle anodized horizontal acoustic reveal strips (`07` & `08`!)
        add_box(f'pod_inner_negz_{p_idx}', (1.70, 0.80, 0.014), (-0.02, by + 0.45, -0.922), material=wall_white, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'pod_inner_posz_{p_idx}', (1.70, 0.80, 0.014), (-0.02, by + 0.45, 0.302), material=wall_white, parent=root, bevel=0.003, bevel_segments=1)
        # Subtle recessed acoustic dado strip along inner walls
        add_box(f'pod_dado_negz_{p_idx}', (1.64, 0.014, 0.010), (-0.02, by + 0.32, -0.912), material=collar_grey, parent=root, bevel=0.002, bevel_segments=1)
        add_box(f'pod_dado_posz_{p_idx}', (1.64, 0.014, 0.010), (-0.02, by + 0.32, 0.292), material=collar_grey, parent=root, bevel=0.002, bevel_segments=1)
        # Recessed fluted/slatted light-grey sliding privacy shade parked cleanly near the portal corner (`08`)
        for fl in range(4):
            add_box(f'pod_shade_flute_{p_idx}_{fl}', (0.028, 0.80, 0.018), (0.76 - fl * 0.036, by + 0.44, 0.285), material=collar_grey, parent=root, bevel=0.002, bevel_segments=1)

        # Warm recessed indirect ceiling LED cove strip running cleanly along the front top inner lip (`07`!)
        add_box(f'pod_cove_led_front_{p_idx}', (0.028, 0.016, 1.04), (0.78, ceil_y - 0.012, -0.31), material=cove, parent=root, bevel=0.002, bevel_segments=1)

        # Charcoal Wool Mattress (`top = by + 0.13`) + Dark Charcoal Backrest Bolsters
        add_box(f'pod_mattress_{p_idx}', (1.76, 0.125, 1.14), (-0.02, by + 0.068, -0.31), material=charcoal, parent=root, bevel=0.028, bevel_segments=2)
        add_box(f'pod_head_bolster_{p_idx}', (0.065, 0.28, 1.08), (-0.87, by + 0.26, -0.31), material=bolster, parent=root, bevel=0.014, bevel_segments=1)
        add_box(f'pod_side_bolster_{p_idx}', (1.58, 0.22, 0.048), (-0.04, by + 0.23, 0.265), material=bolster, parent=root, bevel=0.012, bevel_segments=1)

        # Iconic Nightjet Signal-Red Folded Blanket + Folded Crisp White Sheet + Plump White Pillow (`07`!)
        add_sculpted_cushion(
            f'pod_red_blanket_{p_idx}', (1.06, 0.044, 0.86),
            pos=(0.24, by + 0.145, -0.24), crown=0.011, material=blanket_red, parent=root, subsurf=0
        )
        add_sculpted_cushion(
            f'pod_white_sheet_{p_idx}', (0.46, 0.034, 0.48),
            pos=(0.38, by + 0.178, -0.18), crown=0.008, material=duvet_white, parent=root, subsurf=0
        )
        # Plump white Nightjet pillow propped neatly against the rear-right bolster (clearly visible in Corridor `07` & clear of Pod camera!)
        add_sculpted_cushion(
            f'pod_pillow_{p_idx}', (0.30, 0.30, 0.38),
            pos=(-0.38, by + 0.26, 0.04), rot=(-0.20, 0.22, 0.18),
            crown=0.024, material=duvet_white, parent=root, subsurf=0
        )

        # Rounded-Corner Folding Breakfast Tray (`08-sleeper-nightjet-minicabin-inside.jpg`!)
        tx, ty, tz = 0.22, by + 0.34, -0.64
        add_box(f'pod_tray_top_{p_idx}', (0.44, 0.018, 0.36), (tx, ty, tz), material=table_white, parent=root, bevel=0.009, bevel_segments=2)
        add_box(f'pod_tray_rim_{p_idx}', (0.456, 0.014, 0.376), (tx, ty - 0.004, tz), material=collar_grey, parent=root, bevel=0.005, bevel_segments=1)
        # Folding wall slide rail behind tray
        add_box(f'pod_tray_rail_{p_idx}', (0.46, 0.034, 0.024), (tx, ty - 0.012, -0.90), material=slate, parent=root, bevel=0.004, bevel_segments=1)
        # Recessed circular dark cupholder on front corner of tray
        add_cylinder(f'pod_cup_ring_{p_idx}', 0.036, 0.005, (tx + 0.14, ty + 0.009, tz + 0.10), segments=14, material=collar_grey, parent=root)
        add_cylinder(f'pod_cup_well_{p_idx}', 0.030, 0.006, (tx + 0.14, ty + 0.010, tz + 0.10), segments=14, material=slate, parent=root)
        # Crisp white rectangular serving tray (`08-sleeper-nightjet-minicabin-inside.jpg`)
        add_box(f'pod_serving_tray_{p_idx}', (0.28, 0.008, 0.20), (tx - 0.04, ty + 0.013, tz - 0.02), material=swiss_white, parent=root, bevel=0.002, bevel_segments=1)
        # White lidded travel coffee cup (`08`)
        cup_prof = [
            (0.001, 0.0), (0.026, 0.0), (0.035, 0.098), (0.039, 0.104),
            (0.038, 0.114), (0.032, 0.118), (0.001, 0.118),
        ]
        add_lathe(f'pod_coffee_cup_{p_idx}', cup_prof, segments=14, pos=(tx - 0.08, ty + 0.017, tz - 0.02), material=swiss_white, parent=root, smooth=True)
        # Crusty golden breakfast roll (`Semmel`, `08-sleeper-nightjet-minicabin-inside.jpg`)
        add_sculpted_cushion(
            f'pod_breakfast_roll_{p_idx}', (0.105, 0.052, 0.088),
            pos=(tx + 0.04, ty + 0.044, tz - 0.02), crown=0.016, material=pastry, parent=root, subsurf=0
        )

    # 3. Between-Capsule Locker & Pull-Out Stair Column (`lz = +0.34 .. +0.98`, width `0.64m`, matching `07`!)
    #    Completely OPEN on `+X` corridor face so all 3 pull-out climbing steps & shoe/luggage lockers (`13`/`14`) are crystal clear!
    col_cz = 0.66
    # Main recessed matte-white locker tower housing
    add_box('locker_tower_back', (1.42, 2.08, 0.60), (-0.22, 1.04, col_cz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
    # Recessed side frame trim only (never jutting past the steps!)
    add_box('locker_cheek_posz', (0.14, 2.08, 0.036), (0.48, 1.04, 0.96), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)

    # Upper Twin Shoe Locker Doors (`y = 1.48 .. 1.82`) with dark charcoal `13` / `14` oval badges
    for l_idx, lz in enumerate((0.50, 0.80)):
        add_box(f'shoe_locker_{l_idx}', (0.044, 0.30, 0.27), (0.52, 1.64, lz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'shoe_badge_{l_idx}', (0.012, 0.036, 0.078), (0.545, 1.54, lz), material=slate, parent=root, bevel=0.003, bevel_segments=1)
        add_box(f'shoe_badge_num_{l_idx}', (0.006, 0.016, 0.034), (0.552, 1.54, lz), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # Lower Twin Luggage Locker Doors (`y = 0.84 .. 1.40`)
    add_box('luggage_locker_top', (0.044, 0.26, 0.56), (0.52, 1.26, col_cz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('luggage_locker_bot', (0.044, 0.28, 0.56), (0.52, 0.96, col_cz), material=wall_white, parent=root, bevel=0.006, bevel_segments=1)
    add_box('luggage_badge_13', (0.012, 0.036, 0.078), (0.545, 0.88, 0.50), material=slate, parent=root, bevel=0.003, bevel_segments=1)
    add_box('luggage_badge_13_n', (0.006, 0.016, 0.034), (0.552, 0.88, 0.50), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # Sculpted Curved Matte-Grey Grab Rails above the shoe & luggage lockers (`07-sleeper-nightjet-minicabins.jpg`)
    for gy in (1.82, 1.44):
        grab_pts = [
            (0.52, gy, 0.39),
            (0.60, gy, 0.42),
            (0.60, gy, 0.90),
            (0.52, gy, 0.93),
        ]
        add_tube(f'locker_grab_bar_{gy:.2f}', grab_pts, radius=0.016, radial_segments=8, material=collar_grey, parent=root)

    # 3 Staggered Pull-Out Climbing Steps (`y = 0.22, 0.48, 0.74`) with Dark Non-Slip Rubber Treads & Crisp White Edges (`07`!)
    step_specs = [
        (0.22, 0.84, 0.26),
        (0.48, 0.76, 0.24),
        (0.74, 0.66, 0.22),
    ]
    for st_i, (sy, sx_front, s_depth) in enumerate(step_specs):
        sx_c = sx_front - s_depth * 0.5
        # Crisp matte-white/grey sculpted step riser & surround
        add_box(f'step_shell_{st_i}', (s_depth, 0.044, 0.54), (sx_c, sy - 0.018, col_cz), material=wall_white, parent=root, bevel=0.008, bevel_segments=1)
        # Non-slip black rubber step tread pad on top
        add_box(f'step_tread_{st_i}', (s_depth - 0.036, 0.012, 0.48), (sx_c, sy + 0.006, col_cz), material=rubber, parent=root, bevel=0.003, bevel_segments=1)

    # Angled Matte-Black Vertical Corridor Climbing Handrail beside the steps (`07-sleeper-nightjet-minicabins.jpg`)
    stair_hdl_pts = [
        (0.84, 1.24, 0.92),
        (0.92, 1.26, 0.92),
        (0.92, 1.62, 0.92),
        (0.84, 1.64, 0.92),
    ]
    add_tube('stair_black_handrail', stair_hdl_pts, radius=0.012, radial_segments=8, material=slate, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-minicabin.glb'))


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
    Contemporary Swiss/Nordic Tabletop Vignette (100% NON-WOOD, origin at tabletop y = 0):
    - Matte architectural ceramic mug resting on anodized matte-slate & brushed-aluminum coaster
    - Charcoal stoneware pour-over carafe with precision brushed-aluminum lid & matte-slate handle
    - Open minimalist hardcover travel notebook & brushed-aluminum pen
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TeaServiceRoot', (0, 0, 0))

    ceramic = mats['ceramic_cream']
    stoneware = mats['ceramic_stoneware']
    tea_liq = mats['ceramic_tea']
    alu = mats['theme_brass']
    slate = mats['matte_slate']
    book_cov = mats['book_cover']
    pages = mats['book_pages']
    pen_mat = mats['matte_aluminum']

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

    # 3. Open Minimalist Notebook & Anodized Aluminum Pen at (+0.11, 0, -0.17)
    bx, bz = 0.11, -0.17
    add_box('book_spine', (0.022, 0.007, 0.21), (bx, 0.0035, bz), rot=(0, 0.26, 0), material=book_cov, parent=root, bevel=0.002)
    add_box('book_cov_l', (0.132, 0.006, 0.21), (bx - 0.068, 0.005, bz + 0.018), rot=(0, 0.26, -0.03), material=book_cov, parent=root, bevel=0.002)
    add_box('book_cov_r', (0.132, 0.006, 0.21), (bx + 0.068, 0.005, bz - 0.018), rot=(0, 0.26, 0.03), material=book_cov, parent=root, bevel=0.002)

    for side_s in (-1, 1):
        p_secs = []
        for z_local in (-0.096, 0.096):
            ring = []
            for i in range(9):
                t = i / 8.0
                lx = side_s * (0.004 + t * 0.120)
                arch = math.sin(t * math.pi) * 0.014 + (1.0 - t) * 0.002
                ring.append((lx, 0.013 + arch, z_local))
            for i in range(8, -1, -1):
                t = i / 8.0
                lx = side_s * (0.004 + t * 0.120)
                ring.append((lx, 0.008 + t * 0.002, z_local))
            p_secs.append(ring)
        add_loft(
            f'book_pages_{side_s:+.0f}', p_secs, closed_ring=True, cap_start=True, cap_end=True,
            pos=(bx, 0, bz), rot=(0, 0.26, 0), material=pages, parent=root, smooth=True, smooth_angle_deg=45.0
        )

    add_cylinder('book_pen', 0.0045, 0.145, (bx + 0.02, 0.030, bz - 0.01), rot=(0.05, 0.56, math.pi * 0.5), segments=8, material=pen_mat, parent=root)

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
    build_parlor_stove(out_dir)
    build_sleeper_berth(out_dir)
    build_sleeper_minicabin(out_dir)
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
