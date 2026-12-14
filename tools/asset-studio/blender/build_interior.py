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
    Matches `03-seat-giruno-1st-class.jpg`, `04-seat-giruno-2nd-class.jpg` & `11-panorama-sbb-apm.jpg`:
      - Tall sculpted ergonomic railway backrest & contoured seat pan in SBB dotted technical wool (`theme_upholstery_primary`)
      - Iconic SBB Signal Red headrest antimacassar drape (`theme_headrest_accent`) with crisp white `1` badge
      - Contoured matte architectural mineral-composite rear seat shell (`theme_wood`, strictly NON-WOOD!)
      - Brushed satin-aluminum D-shaped aisle shoulder grab-handles (`theme_brass`)
      - Slim dark matte armrests with brushed-aluminum rail & integrated under-arm power-outlet bezel
      - Ultra-lean triangle budget (~1,600 tris) so 2+1 bays (30 seats/car) stay locked at 60 FPS!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ArmchairRoot', (0, 0, 0))

    shell_comp = mats['theme_wood']             # Contoured matte architectural composite rear seat shell (NON-WOOD!)
    trim_alu = mats['theme_brass']              # Brushed satin-aluminum D-grab handles & armrest trim
    slate = mats['matte_slate']                 # Matte-graphite cantilevered seat pedestal & slim armrests
    uph = mats['theme_upholstery_primary']      # SBB Giruno dark dotted technical wool fabric
    headrest_red = mats['theme_headrest_accent'] # Iconic SBB Signal Red headrest antimacassar (live-themeable!)
    swiss_white = mats['ext_swiss_white']       # Crisp white "1" class numeral on the red antimacassar

    # 1. Clean SBB Matte-Graphite Cantilevered Seat Pedestal & Side Frame Rails
    add_box('seat_pedestal_base', (0.40, 0.04, 0.36), (0, 0.02, -0.04), material=slate, parent=root, bevel=0.006, bevel_segments=1)
    add_box('seat_pedestal_col', (0.34, 0.28, 0.22), (0, 0.17, -0.06), material=slate, parent=root, bevel=0.010, bevel_segments=1)
    add_box('seat_subframe', (0.48, 0.048, 0.48), (0, 0.325, 0.01), material=slate, parent=root, bevel=0.008, bevel_segments=1)
    # Brushed-aluminum lower side trim blades flanking the seat base (matching `03-seat-giruno-1st-class.jpg`!)
    for sx in (-1, 1):
        add_box(f'seat_side_cheek_{sx:+.0f}', (0.026, 0.11, 0.44), (sx * 0.252, 0.375, 0.02), material=shell_comp, parent=root, bevel=0.006, bevel_segments=1)

    # 2. Contoured Tall SBB 1st Class Matte Composite Outer Rear Shell (100% NON-WOOD, sleek architectural bevel!)
    # Tilted back 12 deg cleanly from y=0.34 to y=1.10
    back_tilt = -0.20
    add_box('seat_back_shell_main', (0.50, 0.74, 0.042), (0, 0.72, -0.215), rot=(back_tilt, 0, 0), material=shell_comp, parent=root, bevel=0.014, bevel_segments=1)
    # Contoured upper headrest housing shell wrap
    add_box('seat_head_shell', (0.49, 0.22, 0.115), (0, 1.075, -0.242), rot=(back_tilt * 0.65, 0, 0), material=uph, parent=root, bevel=0.024, bevel_segments=1)
    # Slim vertical anodized side spine rails along the backrest flanks
    for sx in (-1, 1):
        add_box(f'seat_back_spine_{sx:+.0f}', (0.036, 0.62, 0.064), (sx * 0.248, 0.68, -0.192), rot=(back_tilt, 0, 0), material=shell_comp, parent=root, bevel=0.008, bevel_segments=1)

    # 3. Tailored SBB Dotted Technical Wool Seat Pan & Tall Ergonomic Backrest Cushion (crisp, zero excessive subsurf!)
    add_box('seat_cushion_pan', (0.49, 0.115, 0.50), (0, 0.395, 0.045), rot=(-0.05, 0, 0), material=uph, parent=root, bevel=0.032, bevel_segments=2)
    add_box('seat_cushion_front_roll', (0.48, 0.095, 0.11), (0, 0.382, 0.265), rot=(0.15, 0, 0), material=uph, parent=root, bevel=0.034, bevel_segments=2)
    add_box('back_cushion_main', (0.46, 0.64, 0.088), (0, 0.71, -0.165), rot=(back_tilt, 0, 0), material=uph, parent=root, bevel=0.026, bevel_segments=2)
    # Side lumbar bolsters flanking the backrest
    for sx in (-1, 1):
        add_box(f'back_bolster_{sx:+.0f}', (0.068, 0.58, 0.075), (sx * 0.205, 0.70, -0.140), rot=(back_tilt, sx * -0.18, 0), material=uph, parent=root, bevel=0.018, bevel_segments=1)

    # 4. ICONIC SBB SIGNAL RED HEADREST ANTIMACASSAR COVER (`03-seat-giruno-1st-class.jpg`!)
    # Sculpted trapezoid/rectangular draped red headrest pad mounted cleanly across the upper front headrest
    add_box('headrest_antimacassar_front', (0.37, 0.185, 0.036), (0, 1.072, -0.182), rot=(back_tilt * 0.55, 0, 0), material=headrest_red, parent=root, bevel=0.012, bevel_segments=1)
    add_box('headrest_antimacassar_top', (0.37, 0.028, 0.105), (0, 1.168, -0.232), rot=(back_tilt * 0.55, 0, 0), material=headrest_red, parent=root, bevel=0.008, bevel_segments=1)
    # Subtle crisp white SBB 1st Class "1" numeral tucked on upper-left of the red headrest antimacassar!
    add_box('headrest_class1_stem', (0.010, 0.046, 0.008), (0.115, 1.115, -0.160), rot=(back_tilt * 0.55, 0, 0), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)
    add_box('headrest_class1_serif', (0.018, 0.009, 0.008), (0.121, 1.132, -0.158), rot=(back_tilt * 0.55, 0, -0.35), material=swiss_white, parent=root, bevel=0.001, bevel_segments=1)

    # 5. ICONIC BRUSHED SATIN-ALUMINUM D-SHAPED SHOULDER GRAB HANDLES (`03` & `04`!)
    for sx in (-1, 1):
        handle_pts = [
            (sx * 0.242, 0.88, -0.215),
            (sx * 0.305, 0.88, -0.195),
            (sx * 0.305, 0.72, -0.165),
            (sx * 0.242, 0.72, -0.185),
        ]
        add_tube(f'sbb_grab_handle_{sx:+.0f}', handle_pts, radius=0.011, radial_segments=7, material=trim_alu, parent=root)

    # 6. Slim Dark Matte Armrests + Brushed-Aluminum Arm Pivot + Integrated Power-Outlet Bezel
    for sx in (-1, 1):
        add_box(f'armrest_strut_{sx:+.0f}', (0.036, 0.056, 0.34), (sx * 0.268, 0.565, -0.02), material=slate, parent=root, bevel=0.009, bevel_segments=1)
        add_box(f'armrest_alu_cap_{sx:+.0f}', (0.042, 0.048, 0.055), (sx * 0.268, 0.565, -0.18), material=trim_alu, parent=root, bevel=0.006, bevel_segments=1)
        add_box(f'armrest_pad_{sx:+.0f}', (0.048, 0.024, 0.31), (sx * 0.268, 0.598, 0.00), material=slate, parent=root, bevel=0.006, bevel_segments=1)
    # Recessed under-arm power outlet console panel on lower flank
    add_box('power_outlet_bezel', (0.052, 0.068, 0.085), (0.260, 0.445, -0.12), material=trim_alu, parent=root, bevel=0.004, bevel_segments=1)

    export_glb(os.path.join(out_dir, 'interior', 'armchair.glb'))


def build_lounge_table(out_dir):
    """
    Authentic SBB Giruno Cantilevered Split-Leaf Folding Window Table (`0.66m x 0.74m`, top at `y = 0.715m`):
    Matches `03-seat-giruno-1st-class.jpg`:
      - Matte charcoal-slate split-leaf cantilevered tabletop with subtle center folding leaf seam
      - Brushed anodized aluminum perimeter edge rail & flush recessed inductive charger puck
      - Slim cantilevered wall-side dark-anodized bracket & minimalist pedestal leg
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('LoungeTableRoot', (0, 0, 0))

    slate = mats['matte_slate']     # Matte charcoal-slate folding tabletop leaves (`03-seat-giruno-1st-class.jpg`!)
    mineral = mats['theme_wood']    # Accent architectural underside trim
    alu = mats['theme_brass']       # Brushed anodized aluminum edge rail & hinge spine
    led = mats['cove_led_warm']

    # Split-leaf folding dark-grey SBB window table (two crisp chamfered leaves with center anodized fold seam, top y = 0.715!)
    add_box('tabletop_leaf_a', (0.66, 0.026, 0.358), (0, 0.702, -0.184), material=slate, parent=root, bevel=0.008, bevel_segments=2)
    add_box('tabletop_leaf_b', (0.66, 0.026, 0.358), (0, 0.702, 0.184), material=slate, parent=root, bevel=0.008, bevel_segments=2)
    # Central brushed-aluminum folding hinge spine & perimeter edge rail
    add_box('tabletop_hinge_alu', (0.65, 0.022, 0.014), (0, 0.702, 0.0), material=alu, parent=root, bevel=0.002)
    add_box('tabletop_alu_rim', (0.674, 0.014, 0.738), (0, 0.692, 0), material=alu, parent=root, bevel=0.004)
    add_box('tabletop_under_chassis', (0.58, 0.016, 0.66), (0, 0.680, 0), material=mineral, parent=root, bevel=0.003)

    # Flush recessed inductive wireless charger puck (+0.20, -0.24 clear of tea & props!)
    add_cylinder('charger_puck', 0.042, 0.004, (0.20, 0.716, -0.24), segments=16, material=slate, parent=root)
    add_torus('charger_ring', 0.043, 0.0025, (0.20, 0.717, -0.24), major_seg=16, minor_seg=6, material=alu, parent=root)
    add_cylinder('charger_led', 0.004, 0.004, (0.20, 0.717, -0.194), segments=8, material=led, parent=root)

    # Sleek minimalist dark-anodized cantilevered pedestal column tucked toward window side
    add_box('pedestal_wall_beam', (0.36, 0.044, 0.075), (0.04, 0.652, 0), material=slate, parent=root, bevel=0.008)
    add_cylinder('pedestal_post', 0.036, 0.65, (0.08, 0.325, 0), segments=14, material=slate, parent=root)
    add_cylinder('pedestal_base_disc', 0.16, 0.018, (0.08, 0.009, 0), segments=16, material=slate, parent=root, bevel=0.004)
    add_torus('pedestal_alu_ring', 0.158, 0.004, (0.08, 0.014, 0), major_seg=16, minor_seg=6, material=alu, parent=root)
    add_cylinder('pedestal_alu_collar', 0.042, 0.055, (0.08, 0.625, 0), segments=14, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'lounge-table.glb'))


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
    Modern Swiss / Scandinavian Sleeping Pods (`sleeper-berth.glb`, ZERO WOOD!):
    - Curved matte mineral-composite acoustic privacy alcove (`theme_wainscot` + `theme_wood`)
    - Kvadrat wool-upholstered interior berth acoustic walls (`theme_acoustic_panel` + `theme_upholstery_primary`)
    - Crisp hotel-white linen duvet & plump pillow (`nordic_duvet`) + slate-charcoal wool runner (`nordic_charcoal_wool`)
    - Integrated brushed-aluminum reading spotlight (`theme_brass` + `cove_led_warm`) & cantilevered fold-down matte bedside tray
    - Slim brushed-aluminum bunk access ladder + sleek upper bunk safety guard rail
    - Preserves exact Stage 5 open `Lower Bunk Berth` and `Upper Bunk Loft` sightlines!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperBerthRoot', (0, 0, 0))

    mineral = mats['theme_wainscot']       # Matte architectural mineral-composite pod walls
    mineral_trim = mats['theme_wood']      # Satin mineral-composite bunk frame & tray
    acoustic_wool = mats['theme_acoustic_panel']  # Kvadrat wool acoustic berth lining
    slate = mats['matte_slate']
    alu = mats['theme_brass']              # Brushed anodized aluminum trim, spotlight & ladder
    duvet = mats['nordic_duvet']           # Crisp hotel-white linen
    charcoal = mats['nordic_charcoal_wool']  # Slate wool runner
    cove = mats['cove_led_warm']
    uph = mats['theme_upholstery_primary']

    # 1. Curved-edge Matte Mineral-Composite Privacy End Partition Walls (z = -1.00 and z = +1.00)
    for sz in (-1.00, 1.00):
        add_box(f'pod_end_wall_{sz:+.2f}', (0.94, 2.04, 0.056), (0.0, 1.02, sz), material=mineral, parent=root, bevel=0.014)
        # Brushed-aluminum vertical leading edge trim facing the aisle
        add_box(f'pod_edge_alu_{sz:+.2f}', (0.022, 2.02, 0.062), (0.468, 1.02, sz), material=alu, parent=root, bevel=0.004)
        # Kvadrat wool acoustic felt lining cassette facing into the sleeping pod (ZERO wood slats!)
        add_box(f'pod_wool_panel_{sz:+.2f}', (0.80, 1.88, 0.020), (-0.02, 1.04, sz - math.copysign(0.032, sz)), material=acoustic_wool, parent=root, bevel=0.005)

    # Under-bunk matte-graphite storage plinth & luggage bay
    add_box('lower_plinth', (0.86, 0.34, 1.94), (-0.02, 0.17, 0), material=slate, parent=root, bevel=0.008)

    # 2. Lower & Upper Sleeping Pods (mineral-composite deck, wool acoustic headboard, hotel linen, reading spotlight & cantilevered tray)
    for b_idx, by in enumerate((0.38, 1.24)):
        # Contoured matte mineral-composite bunk platform deck + brushed-aluminum front trim strip
        add_box(f'bunk_frame_{b_idx}', (0.92, 0.072, 1.96), (0.0, by, 0), material=mineral_trim, parent=root, bevel=0.012)
        add_box(f'bunk_alu_lip_{b_idx}', (0.018, 0.030, 1.96), (0.462, by + 0.012, 0), material=alu, parent=root, bevel=0.003)
        # Upholstered Kvadrat wool acoustic headboard pad
        add_box(f'bunk_head_pad_{b_idx}', (0.78, 0.34, 0.050), (-0.04, by + 0.30, -0.94), material=uph, parent=root, bevel=0.014)

        # Plush mattress + crisp hotel-white linen duvet
        add_sculpted_cushion(
            f'bunk_mattress_{b_idx}', (0.84, 0.14, 1.88), pos=(-0.01, by + 0.10, 0),
            crown=0.018, tuft_points=[], tuft_depth=0.0, material=duvet, parent=root, subsurf=1
        )
        # Crisp tailored slate-charcoal wool foot runner draped neatly across lower third
        add_sculpted_cushion(
            f'bunk_throw_{b_idx}', (0.86, 0.052, 0.56), pos=(0.01, by + 0.174, 0.56),
            crown=0.012, tuft_points=[], tuft_depth=0.0, material=charcoal, parent=root, subsurf=1
        )
        # Plump crisp hotel-white sleeping pillow
        add_sculpted_cushion(
            f'bunk_pillow_{b_idx}', (0.58, 0.125, 0.36), pos=(-0.04, by + 0.215, -0.68),
            rot=(0.14, 0, 0), crown=0.030, tuft_points=[], tuft_depth=0.0, material=duvet, parent=root, subsurf=1
        )

        # Integrated brushed-aluminum reading spotlight housing + recessed 3000K indirect sconce bar!
        add_box(f'bunk_spot_base_{b_idx}', (0.30, 0.034, 0.026), (-0.12, by + 0.52, -0.954), material=alu, parent=root, bevel=0.004)
        add_box(f'bunk_sconce_bar_{b_idx}', (0.26, 0.016, 0.016), (-0.12, by + 0.515, -0.942), material=cove, parent=root, bevel=0.002)
        add_cylinder(f'bunk_reading_spot_{b_idx}', 0.018, 0.055, (0.08, by + 0.48, -0.92), rot=(0.45, 0, 0), segments=10, material=alu, parent=root)

        # Cantilevered matte mineral-composite fold-down bedside tray + brushed-aluminum hinge rail (clear of upper bunk eye!)
        add_box(f'bunk_tray_{b_idx}', (0.17, 0.020, 0.32), (-0.34, by + 0.30, -0.46), material=mineral_trim, parent=root, bevel=0.004)
        add_box(f'bunk_tray_rail_{b_idx}', (0.018, 0.024, 0.32), (-0.425, by + 0.30, -0.46), material=alu, parent=root, bevel=0.002)

        # Sleek brushed-aluminum safety guard rail on upper bunk
        if b_idx == 1:
            add_tube(
                'upper_safety_rail',
                [(0.45, by + 0.04, -0.58), (0.45, by + 0.26, -0.52), (0.45, by + 0.26, 0.42), (0.45, by + 0.04, 0.48)],
                radius=0.013, radial_segments=8, material=alu, parent=root
            )

    # 3. Slim minimalist brushed-aluminum bunk access ladder mounted cleanly on +Z aisle corner
    for lz in (0.62, 0.90):
        add_cylinder(f'ladder_rail_{lz:.2f}', 0.014, 1.54, (0.465, 0.80, lz), segments=10, material=alu, parent=root)
    for ry in (0.34, 0.64, 0.94, 1.24):
        add_box(f'ladder_rung_{ry:.2f}', (0.042, 0.018, 0.28), (0.465, ry, 0.76), material=slate, parent=root, bevel=0.004)

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-berth.glb'))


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

    # 5. Dark Woven Counter Snack Baskets & Frameless Glass Pastry Vitrine on the Open Granite Front Counter (`z = +0.05 .. +1.55`)
    for bz in (0.18, 0.52):
        add_box(f'snack_basket_{bz:.2f}', (0.26, 0.095, 0.28), (-0.04, 1.056, bz), material=slate, parent=root, bevel=0.010, bevel_segments=1)
        for px, pz in ((-0.05, -0.06), (0.05, 0.04), (-0.02, 0.07)):
            add_sphere(f'basket_pastry_{bz:.2f}_{px:+.2f}', 0.038, (-0.04 + px, 1.112, bz + pz), scale=(1.1, 0.65, 0.9), segments=8, rings=5, material=pastry_tone, parent=root)

    dz = 1.18
    add_box('vitrine_steel_base', (0.42, 0.026, 0.64), (0.02, 1.022, dz), material=chrome, parent=root, bevel=0.004)
    add_box('vitrine_slate_deck', (0.36, 0.010, 0.58), (0.02, 1.038, dz), material=slate, parent=root, bevel=0.002)
    add_box('vitrine_glass', (0.38, 0.26, 0.60), (0.02, 1.168, dz), material=glass, parent=root, bevel=0.004)
    for px, pz in ((-0.06, -0.14), (0.06, -0.10), (-0.04, 0.08), (0.07, 0.14)):
        add_cylinder(f'pastry_plate_{px:+.2f}_{pz:+.2f}', 0.054, 0.006, (0.02 + px, 1.046, dz + pz), segments=12, material=ceramic, parent=root)
        add_sphere(f'pastry_{px:+.2f}_{pz:+.2f}', 0.036, (0.02 + px, 1.068, dz + pz), scale=(1.15, 0.65, 0.88), segments=10, rings=6, material=pastry_tone, parent=root)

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
    Modern Motorized Architectural Pleated Sunshade (`curtain-panel.glb`):
    - Replaces rustic linen drape with crisp micro-pleated Swiss technical sunshade cloth
    - Slim brushed-aluminum weighted bottom hem bar & precision top pelmet cassette gliders
    - Preserves exact local bounds (y: 0..-1.12, z: -0.48..+0.48) for click-to-toggle smooth animation!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CurtainPanelRoot', (0, 0, 0))

    shade = mats['theme_curtain']
    alu = mats['theme_brass']
    slate = mats['matte_slate']

    # Crisp architectural horizontal micro-pleated cellular shade profile (clean zig-zag accordion in Y!)
    n_y = 18
    n_z = 8
    sections = []
    for iy in range(n_y + 1):
        ty = iy / n_y
        y = -ty * 1.11
        # Crisp tight 14mm micro-pleat ridges running horizontally across the shade
        pleat_x = 0.011 if (iy % 2 == 1) else -0.004
        ring = []
        for iz in range(n_z + 1):
            tz = iz / n_z
            z = (tz - 0.5) * 0.96
            ring.append((pleat_x, y, z))
        sections.append(ring)

    add_loft(
        'architectural_sunshade', sections, closed_ring=False, cap_start=False, cap_end=False,
        material=shade, parent=root, solidify=0.006, smooth=False
    )

    # Slim brushed-aluminum weighted bottom hem bar & top cassette guide rail
    add_box('shade_bottom_hem_bar', (0.022, 0.024, 0.965), (0.003, -1.122, 0), material=alu, parent=root, bevel=0.003)
    add_box('shade_top_carrier', (0.022, 0.018, 0.965), (0.002, 0.008, 0), material=slate, parent=root, bevel=0.002)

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
    build_parlor_stove(out_dir)
    build_sleeper_berth(out_dir)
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
