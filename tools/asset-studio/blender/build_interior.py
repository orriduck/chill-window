"""
Chill Window 2.0 — Blender 5.3.0 Contemporary Modern Nordic Interior & Cozy Props Foundry (`build_interior.py`)

Generates 15 sculpted, contemporary Scandinavian rail interior binary glTF 2.0 (.glb) assets
in `public/models/interior/` (SJ Nordic Night Train / Vy Bergen Line / ÖBB Nightjet NextGen style):
  Furniture & Fittings:
    - armchair.glb        (Hay/Muuto/Vy sculpted pale-oak plywood shell + tailored wool-felt cushions)
    - lounge-table.glb    (thin chamfered Scandinavian oak top, matte dark slate inlay, sleek steel pedestal)
    - parlor-stove.glb    (architectural matte-black cylindrical Scandinavian glass-fronted hearth stove + birch logs)
    - sleeper-berth.glb   (NEW: authentic modern Nordic night-train sleeper berth alcove — lower & upper bunks, duvet, wool throw, 2700K reading sconce, fold-down oak tray, anodized ladder)
    - table-lamp.glb      (minimalist architectural dark-aluminum stem + frosted matte opal-glass dome shade)
    - tea-service.glb     (matte ceramic Nordic mug, sleek stoneware carafe, open minimalist linen notebook & pen)
    - cafe-counter.glb    (vertical oak-slat Nordic bistro bar, honed matte stone top, modern black espresso machine, glass pastry vitrine)
    - cafe-stool.glb      (sleek Scandinavian tapered oak & wool-felt bistro barstool)
    - curtain-panel.glb   (clean architectural sheer linen ripple-fold drape on minimalist track gliders)

  6 Curated Modern Cozy Props (preserving exact IDs & `turntable` child node contract):
    - prop-gramophone.glb (Bang & Olufsen / Teenage Engineering Scandinavian oak & brushed-aluminum Hi-Fi speaker with spinning `turntable` machined dial!)
    - prop-sketchbook.glb (open contemporary linen travel journal + matte aluminum fountain pen)
    - prop-lantern.glb    (minimalist cordless opal-glass ambient lantern with slender brushed carry handle)
    - prop-fern.glb       (matte architectural stoneware planter with sculpted Nordic fern fronds)
    - prop-spyglass.glb   (sleek compact matte-aluminum laptop / e-reader resting open on the window table)
    - prop-blanket.glb    (softly folded merino wool throw blanket draping organically over armchair)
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
    """Contemporary Scandinavian curved light-oak shell lounge armchair with tailored wool-felt cushions (facing +Z)."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ArmchairRoot', (0, 0, 0))

    wood = mats['theme_wood']
    slate = mats['matte_slate']
    uph = mats['theme_upholstery_primary']
    linen = mats['theme_curtain']

    # 1. 4 slender splayed Nordic oak legs with clean dark-anodized minimalist glides
    for sx in (-1, 1):
        for sz in (-1, 1):
            x_top, z_top = sx * 0.25, sz * 0.22
            x_bot, z_bot = sx * 0.29, sz * 0.26
            add_tube(f'leg_w_{sx:+.0f}_{sz:+.0f}', [(x_bot, 0.015, z_bot), (x_top, 0.29, z_top)], radii=[0.014, 0.022], radial_segments=10, material=wood, parent=root)
            add_cylinder(f'leg_glide_{sx:+.0f}_{sz:+.0f}', 0.015, 0.018, (x_bot, 0.009, z_bot), segments=10, material=slate, parent=root)

    # Clean minimalist matte-steel under-frame chassis supporting bent-oak shell
    add_box('seat_subframe', (0.52, 0.042, 0.48), (0, 0.285, -0.01), material=slate, parent=root, bevel=0.008)

    # 2. Sculpted bent-plywood Scandinavian oak outer shell wrapping smoothly around back & low angled wings
    shell_sections = []
    n_arc = 18
    for y_frac, y_val, rx, rz, z_shift in (
        (0.0, 0.27, 0.340, 0.295, -0.02),
        (0.35, 0.46, 0.355, 0.315, -0.04),
        (0.70, 0.70, 0.348, 0.325, -0.08),
        (1.0, 0.92, 0.310, 0.300, -0.12),
    ):
        ring = []
        for i in range(n_arc + 1):
            t = i / n_arc
            wing_drop = 0.32 * (abs(t - 0.5) * 2.0) ** 1.65 * y_frac
            ang = -0.16 * math.pi + t * (1.32 * math.pi)
            px = math.cos(ang) * rx
            pz = -math.sin(ang) * rz + z_shift
            py = max(0.27, y_val - wing_drop)
            ring.append((px, py, pz))
        shell_sections.append(ring)

    add_loft(
        'bentwood_shell', shell_sections, closed_ring=False, cap_start=False, cap_end=False,
        material=wood, parent=root, solidify=0.022, smooth=True, smooth_angle_deg=60.0
    )

    # 3. Clean tailored wool-felt seat cushion (crisp ergonomic Scandinavian profile, no heavy button tufts)
    add_sculpted_cushion(
        'seat_cushion', (0.56, 0.125, 0.54), pos=(0, 0.365, 0.04),
        crown=0.024, tuft_points=[], tuft_depth=0.0, material=uph, parent=root, subsurf=1
    )

    # 4. Ergonomic contoured wool-felt backrest cushion + minimalist magnetic headrest bolster
    add_sculpted_cushion(
        'back_cushion', (0.52, 0.11, 0.56), pos=(0, 0.655, -0.185),
        rot=(math.pi * 0.5 - 0.20, 0, 0), crown=0.026,
        tuft_points=[], tuft_depth=0.0, material=uph, parent=root, subsurf=1
    )
    add_sculpted_cushion(
        'headrest_bolster', (0.36, 0.068, 0.145), pos=(0, 0.915, -0.222),
        rot=(0.24, 0, 0), crown=0.020,
        tuft_points=[], tuft_depth=0.0, material=linen, parent=root, subsurf=2
    )

    export_glb(os.path.join(out_dir, 'interior', 'armchair.glb'))


def build_lounge_table(out_dir):
    """
    Minimalist Scandinavian railway lounge table (`0.68m x 0.74m`, top at `y = 0.715m`):
    Thin chamfered oak tabletop with recessed matte-slate center inlay & sleek brushed-steel pedestal.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('LoungeTableRoot', (0, 0, 0))

    wood = mats['theme_wood']
    slate = mats['matte_slate']
    steel = mats['matte_aluminum']

    # Thin chamfered Scandinavian oak tabletop (y = 0.685 .. 0.715)
    add_box('tabletop_slab', (0.68, 0.032, 0.74), (0, 0.699, 0), material=wood, parent=root, bevel=0.012, bevel_segments=3)
    # Recessed matte dark-slate architectural center inlay strip (subtle anti-glare desk surface)
    add_box('table_slate_inlay', (0.44, 0.004, 0.50), (0, 0.715, 0), material=slate, parent=root, bevel=0.002)

    # Sleek minimalist tapered dark-anodized pedestal column & ultra-low weighted disc base
    ped_prof = [
        (0.21, 0.0), (0.21, 0.012), (0.18, 0.022), (0.048, 0.034),
        (0.038, 0.66), (0.095, 0.675), (0.11, 0.685), (0.001, 0.685),
    ]
    add_lathe('pedestal_modern', ped_prof, segments=24, pos=(0, 0, 0), material=slate, parent=root, smooth=True, smooth_angle_deg=52.0)
    # Thin brushed-aluminum base ring accent
    add_torus('pedestal_trim_ring', 0.195, 0.005, (0, 0.016, 0), major_seg=24, minor_seg=6, material=steel, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'lounge-table.glb'))


def build_parlor_stove(out_dir):
    """
    Sleek Contemporary Architectural Scandinavian Cylindrical Hearth Stove (Jøtul / Rais modern style,
    facing +X into lounge): matte-black steel cylinder, curved panoramic glass firebox with stacked
    pale birch logs & pulsing embers (`stove_ember`), honed slate hearth pad & slim black flue.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ParlorStoveRoot', (0, 0, 0))

    iron = mats['cast_iron']
    slate = mats['hearth_tile']
    alu = mats['matte_aluminum']
    ember = mats['stove_ember']
    birch = mats['firewood_char']
    glass = mats['glass_clear']

    # 1. Ultra-clean chamfered dark slate hearth pad flush on floor
    add_box('hearth_plinth', (0.78, 0.036, 0.88), (0, 0.018, 0), material=slate, parent=root, bevel=0.008)

    # 2. Sleek contemporary cylindrical matte-black architectural Nordic stove body (with firewood storage niche below)
    drum_prof = [
        (0.001, 0.036), (0.275, 0.036), (0.280, 0.060), (0.280, 1.08),
        (0.268, 1.11), (0.220, 1.12), (0.001, 1.12),
    ]
    add_lathe('stove_cylinder', drum_prof, segments=28, pos=(0, 0, 0), material=iron, parent=root, smooth=True, smooth_angle_deg=55.0)
    # Subtle brushed aluminum air-control slider bar & tall vertical minimalist door handle
    add_box('stove_door_handle', (0.018, 0.42, 0.022), (0.312, 0.66, -0.155), material=alu, parent=root, bevel=0.004)
    add_box('stove_air_slider', (0.016, 0.016, 0.14), (0.295, 0.34, 0), material=alu, parent=root, bevel=0.003)

    # 3. Tall minimalist glass-fronted firebox bay (+X face) revealing pale Scandinavian birch logs & glowing embers!
    add_rounded_frame(
        'firebox_modern_frame', inner_w=0.25, inner_h=0.44, frame_w=0.026, depth=0.055,
        corner_r=0.028, corner_seg=3, pos=(0.275, 0.66, 0), rot=(0, math.pi * 0.5, 0),
        material=iron, parent=root, bevel=0.004
    )
    add_sphere('ember_bed', 0.145, (0.20, 0.49, 0), scale=(0.72, 0.42, 0.94), segments=14, rings=10, material=ember, parent=root)
    add_cylinder('birch_log_a', 0.034, 0.22, (0.20, 0.54, 0.02), rot=(1.12, 0.32, 0.22), segments=9, material=birch, parent=root)
    add_cylinder('birch_log_b', 0.030, 0.21, (0.21, 0.56, -0.03), rot=(-1.05, -0.25, 0.16), segments=9, material=birch, parent=root)
    add_sphere('ember_flame_core', 0.095, (0.22, 0.61, 0), scale=(0.52, 1.05, 0.82), segments=12, rings=8, material=ember, parent=root)
    add_box('firebox_glass', (0.008, 0.43, 0.24), (0.296, 0.66, 0), material=glass, parent=root, bevel=0.0, smooth=False)

    # 4. Clean matte-black vertical flue pipe rising smoothly to ceiling with recessed collar
    add_cylinder('flue_collar', 0.090, 0.04, (0, 1.13, 0), segments=18, material=alu, parent=root, bevel=0.004)
    add_cylinder('flue_pipe', 0.074, 1.50, (0, 1.88, 0), segments=18, material=iron, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'parlor-stove.glb'))


def build_sleeper_berth(out_dir):
    """
    NEW: Authentic Contemporary Modern Nordic Night-Train Sleeper Berth Alcove (`sleeper-berth.glb`,
    inspired by ÖBB Nightjet NextGen / SJ Nordic Night Train):
    - Fits cleanly against cabin side wall (back at x = -0.46, opens inward toward +X aisle, length 2.02m along Z, y = 0..2.06m).
    - Warm Scandinavian acoustic oak privacy dividers & slatted headboard
    - Lower bunk (y = 0.44m) & upper bunk (y = 1.28m) with plush mattress, crisp folded white linen duvet,
      charcoal wool throw & plump pillow
    - Slim anodized bunk access ladder, subtle 2700K indirect reading sconce (`cove_led_warm`), & compact fold-down oak tray!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('SleeperBerthRoot', (0, 0, 0))

    wood = mats['theme_wood']
    wainscot = mats['theme_wainscot']
    slate = mats['matte_slate']
    alu = mats['matte_aluminum']
    duvet = mats['nordic_duvet']
    charcoal = mats['nordic_charcoal_wool']
    cove = mats['cove_led_warm']
    uph = mats['theme_upholstery_primary']

    # 1. Privacy end partition walls (z = -1.01 and z = +1.01) framing the modern sleeper pod
    for sz in (-1.00, 1.00):
        add_box(f'pod_end_wall_{sz:+.2f}', (0.94, 2.04, 0.055), (0.0, 1.02, sz), material=wainscot, parent=root, bevel=0.010)
        # Vertical Scandinavian oak acoustic slats facing into the berth
        for k in range(4):
            sx = -0.34 + k * 0.21
            add_box(f'pod_slat_{sz:+.2f}_{k}', (0.045, 1.96, 0.018), (sx, 1.02, sz - math.copysign(0.032, sz)), material=wood, parent=root, bevel=0.003)

    # Under-bunk matte dark storage plinth & luggage recess
    add_box('lower_plinth', (0.86, 0.34, 1.94), (-0.02, 0.17, 0), material=slate, parent=root, bevel=0.008)

    # 2. Lower & Upper Bunks (oak frame, upholstered privacy rail, crisp white duvet, charcoal throw & pillow)
    for b_idx, by in enumerate((0.38, 1.24)):
        # Clean oak bunk platform deck & front chamfered lip
        add_box(f'bunk_frame_{b_idx}', (0.92, 0.075, 1.96), (0.0, by, 0), material=wood, parent=root, bevel=0.010)
        # Upholstered soft acoustic backrest panel along outer wall behind bunk (tucked below window on lower)
        add_box(f'bunk_head_pad_{b_idx}', (0.78, 0.34, 0.055), (-0.04, by + 0.30, -0.94), material=uph, parent=root, bevel=0.014)

        # Mattress + crisp folded white Scandinavian linen duvet
        add_sculpted_cushion(
            f'bunk_mattress_{b_idx}', (0.84, 0.14, 1.88), pos=(-0.01, by + 0.10, 0),
            crown=0.018, tuft_points=[], tuft_depth=0.0, material=duvet, parent=root, subsurf=1
        )
        # Folded charcoal merino wool foot throw blanket draped neatly across lower third of bunk
        add_sculpted_cushion(
            f'bunk_throw_{b_idx}', (0.86, 0.055, 0.56), pos=(0.01, by + 0.175, 0.56),
            crown=0.014, tuft_points=[], tuft_depth=0.0, material=charcoal, parent=root, subsurf=1
        )
        # Plump sleeping pillow resting cleanly against headboard (-Z end)
        add_sculpted_cushion(
            f'bunk_pillow_{b_idx}', (0.58, 0.125, 0.36), pos=(-0.04, by + 0.215, -0.68),
            rot=(0.14, 0, 0), crown=0.032, tuft_points=[], tuft_depth=0.0, material=duvet, parent=root, subsurf=1
        )

        # Recessed 2700K indirect warm reading sconce bar tucked neatly on headboard divider!
        add_box(f'bunk_sconce_bar_{b_idx}', (0.28, 0.024, 0.022), (-0.12, by + 0.52, -0.955), material=cove, parent=root, bevel=0.003)
        # Compact fold-down oak bedside shelf & USB/reading panel
        add_box(f'bunk_tray_{b_idx}', (0.18, 0.022, 0.34), (-0.34, by + 0.30, -0.45), material=wood, parent=root, bevel=0.004)

        # Subtle modern dark-anodized safety guard rail on upper bunk
        if b_idx == 1:
            add_tube(
                'upper_safety_rail',
                [(0.45, by + 0.04, -0.58), (0.45, by + 0.26, -0.52), (0.45, by + 0.26, 0.42), (0.45, by + 0.04, 0.48)],
                radius=0.013, radial_segments=8, material=alu, parent=root
            )

    # 3. Slim minimalist brushed-aluminum bunk access ladder mounted cleanly on the +Z aisle corner
    for lz in (0.62, 0.90):
        add_cylinder(f'ladder_rail_{lz:.2f}', 0.014, 1.54, (0.465, 0.80, lz), segments=10, material=alu, parent=root)
    for ry in (0.34, 0.64, 0.94, 1.24):
        add_box(f'ladder_rung_{ry:.2f}', (0.042, 0.018, 0.28), (0.465, ry, 0.76), material=slate, parent=root, bevel=0.004)

    export_glb(os.path.join(out_dir, 'interior', 'sleeper-berth.glb'))


def build_table_lamp(out_dir):
    """
    Minimalist Contemporary Nordic Architectural Table Lamp (Louis Poulsen / &Tradition Flowerpot style):
    Matte dark-anodized weighted disc base, slender stem & smooth frosted matte opal-glass dome shade
    casting soft warm 2700K light.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TableLampRoot', (0, 0, 0))

    slate = mats['matte_slate']
    accent = mats['theme_brass']
    shade = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    # Weighted minimalist disc base & sleek cylindrical stem
    stem_prof = [
        (0.088, 0.0), (0.088, 0.014), (0.080, 0.022), (0.018, 0.028),
        (0.013, 0.275), (0.022, 0.290), (0.001, 0.290),
    ]
    add_lathe('lamp_modern_stem', stem_prof, segments=24, pos=(0, 0, 0), material=slate, parent=root, smooth=True, smooth_angle_deg=55.0)
    # Subtle warm-champagne tactile dimmer ring on base
    add_torus('lamp_dimmer_ring', 0.086, 0.004, (0, 0.015, 0), major_seg=24, minor_seg=6, material=accent, parent=root)

    # Inner glowing warm LED diffuser core
    add_sphere('lamp_bulb', 0.036, (0, 0.288, 0), scale=(1.0, 0.85, 1.0), segments=14, rings=10, material=filament, parent=root)

    # Smooth sculpted frosted matte opal-glass Nordic dome shade (clean hemispherical mushroom silhouette!)
    dome_prof = [
        (0.145, 0.255), (0.146, 0.278), (0.138, 0.315), (0.118, 0.352),
        (0.082, 0.382), (0.036, 0.398), (0.001, 0.402),
    ]
    add_lathe('lamp_opal_dome', dome_prof, segments=32, pos=(0, 0, 0), material=shade, parent=root, smooth=True, smooth_angle_deg=70.0)
    # Minimalist brushed top finial button
    add_cylinder('lamp_top_cap', 0.016, 0.008, (0, 0.405, 0), segments=16, material=accent, parent=root, bevel=0.002)

    export_glb(os.path.join(out_dir, 'interior', 'table-lamp.glb'))


def build_tea_service(out_dir):
    """
    Minimalist Scandinavian tabletop vignette (origin at tabletop surface y = 0):
    - Matte ceramic Nordic mug on recessed oak coaster
    - Sleek minimalist stoneware carafe / pour-over pot with oak lid
    - Open minimalist linen notebook & matte dark pen
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TeaServiceRoot', (0, 0, 0))

    ceramic = mats['ceramic_cream']
    stoneware = mats['ceramic_stoneware']
    tea_liq = mats['ceramic_tea']
    wood = mats['theme_wood']
    book_cov = mats['book_cover']
    pages = mats['book_pages']
    pen_mat = mats['graphite_pencil']

    # 1. Matte Nordic ceramic mug resting on minimalist round oak coaster at (-0.06, 0, -0.06)
    cx, cz = -0.06, -0.06
    add_cylinder('oak_coaster', 0.056, 0.008, (cx, 0.004, cz), segments=22, material=wood, parent=root, bevel=0.002)
    mug_prof = [
        (0.001, 0.008), (0.038, 0.008), (0.044, 0.020), (0.046, 0.088),
        (0.045, 0.098), (0.040, 0.098), (0.038, 0.022), (0.001, 0.018),
    ]
    add_lathe('nordic_mug', mug_prof, segments=24, pos=(cx, 0, cz), material=ceramic, parent=root, smooth=True, smooth_angle_deg=60.0)
    add_cylinder('tea_liquid', 0.041, 0.006, (cx, 0.084, cz), segments=20, material=tea_liq, parent=root)
    ear_pts = [
        (cx - 0.044, 0.082, cz), (cx - 0.066, 0.080, cz),
        (cx - 0.068, 0.054, cz), (cx - 0.044, 0.032, cz),
    ]
    add_tube('mug_handle', ear_pts, radius=0.0055, radial_segments=8, material=ceramic, parent=root)

    # 2. Sleek minimalist charcoal-stoneware Scandinavian teapot/carafe with pale-oak lid at (+0.06, 0, +0.10)
    tx, tz = 0.06, 0.10
    pot_prof = [
        (0.001, 0.0), (0.064, 0.0), (0.072, 0.025), (0.070, 0.115),
        (0.056, 0.165), (0.046, 0.182), (0.042, 0.182), (0.001, 0.176),
    ]
    add_lathe('carafe_body', pot_prof, segments=24, pos=(tx, 0, tz), material=stoneware, parent=root, smooth=True, smooth_angle_deg=55.0)
    add_cylinder('carafe_oak_lid', 0.048, 0.016, (tx, 0.186, tz), segments=20, material=wood, parent=root, bevel=0.004)
    spout_pts = [
        (tx - 0.064, 0.072, tz - 0.026), (tx - 0.095, 0.105, tz - 0.042), (tx - 0.114, 0.160, tz - 0.052),
    ]
    add_tube('carafe_spout', spout_pts, radii=[0.013, 0.010, 0.007], radial_segments=10, material=stoneware, parent=root)
    hdl_pts = [
        (tx + 0.048, 0.160, tz + 0.022), (tx + 0.092, 0.152, tz + 0.044),
        (tx + 0.096, 0.088, tz + 0.044), (tx + 0.068, 0.056, tz + 0.030),
    ]
    add_tube('carafe_handle', hdl_pts, radius=0.0075, radial_segments=8, material=wood, parent=root)

    # 3. Open Minimalist Linen Notebook & Matte Dark Pen at (+0.11, 0, -0.17)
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
    Contemporary Scandinavian vertical oak-slat Bistro Bar (3.8m along Z, facing +X into aisle):
    Honed pale stone counter, recessed 2700K under-counter cove LED, matte-black specialty espresso
    machine & minimalist glass pastry vitrine.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeCounterRoot', (0, 0, 0))

    wood = mats['theme_wood']
    wainscot = mats['theme_wainscot']
    slate = mats['matte_slate']
    stone = mats['stone_top']
    chrome = mats['espresso_chrome']
    ceramic = mats['ceramic_cream']
    glass = mats['glass_clear']
    cove = mats['cove_led_warm']

    # 1. Clean Scandinavian vertical oak-slat bar counter body
    add_box('counter_core', (0.66, 0.96, 3.84), (0, 0.48, 0), material=wainscot, parent=root, bevel=0.016)
    add_box('counter_plinth', (0.60, 0.10, 3.78), (-0.03, 0.05, 0), material=slate, parent=root, bevel=0.006)
    # Vertical oak acoustic slats along +X bar facade
    for k in range(28):
        sz = -1.82 + k * 0.135
        add_box(f'bar_slat_{k}', (0.026, 0.82, 0.042), (0.342, 0.53, sz), material=wood, parent=root, bevel=0.004)
    # Recessed 2700K linear under-counter LED strip casting warm glow across the oak slats!
    add_box('counter_cove_led', (0.024, 0.018, 3.76), (0.355, 0.955, 0), material=cove, parent=root, bevel=0.002)

    # 2. Honed pale Nordic limestone countertop + minimalist matte-black steel footrest bar
    add_box('counter_stone_top', (0.80, 0.048, 3.96), (0.04, 0.985, 0), material=stone, parent=root, bevel=0.010, bevel_segments=2)
    add_cylinder('footrail_bar', 0.018, 3.60, (0.46, 0.18, 0), rot=(math.pi * 0.5, 0, 0), segments=12, material=slate, parent=root)
    for bz in (-1.65, 0.0, 1.65):
        add_tube(f'footrail_brkt_{bz:+.2f}', [(0.32, 0.18, bz), (0.46, 0.18, bz), (0.46, 0.0, bz)], radius=0.013, radial_segments=8, material=slate, parent=root)

    # 3. Contemporary Matte-Black & Brushed-Steel Specialty Espresso Machine (La Marzocco Linea PB style)
    ez = -0.35
    add_box('esp_chassis', (0.42, 0.34, 0.72), (-0.06, 1.22, ez), material=slate, parent=root, bevel=0.018, bevel_segments=2)
    add_box('esp_top_steel', (0.38, 0.028, 0.68), (-0.06, 1.40, ez), material=chrome, parent=root, bevel=0.006)
    add_box('esp_drip_tray', (0.24, 0.045, 0.66), (0.14, 1.032, ez), material=chrome, parent=root, bevel=0.006)
    for cz_off in (-0.20, -0.07, 0.07, 0.20):
        add_cylinder(f'esp_cup_{cz_off:+.2f}', 0.032, 0.056, (-0.06, 1.445, ez + cz_off), radius_top=0.036, segments=12, material=ceramic, parent=root)
    for gz in (ez - 0.18, ez + 0.18):
        add_cylinder(f'group_head_{gz:+.2f}', 0.048, 0.075, (0.16, 1.24, gz), segments=14, material=chrome, parent=root)
        add_cylinder(f'portafilter_handle_{gz:+.2f}', 0.015, 0.13, (0.24, 1.18, gz), rot=(0, 0, math.pi * 0.5), segments=10, material=wood, parent=root)

    # 4. Minimalist Glass Pastry Vitrine Box + Warm Nordic Cardamom Buns at z = +1.05
    dz = 1.05
    add_box('vitrine_base', (0.40, 0.024, 0.62), (0.02, 1.02, dz), material=wood, parent=root, bevel=0.004)
    add_box('vitrine_glass', (0.38, 0.26, 0.60), (0.02, 1.16, dz), material=glass, parent=root, bevel=0.004)
    for px, pz in ((-0.06, -0.14), (0.06, -0.10), (-0.04, 0.08), (0.07, 0.14)):
        add_sphere(f'pastry_{px:+.2f}_{pz:+.2f}', 0.046, (0.02 + px, 1.06, dz + pz), scale=(1.1, 0.68, 0.92), segments=10, rings=7, material=mats['theme_wood'], parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'cafe-counter.glb'))


def build_cafe_stool(out_dir):
    """Minimalist Scandinavian tapered oak & tailored wool-felt bistro barstool."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeStoolRoot', (0, 0, 0))

    wood = mats['theme_wood']
    slate = mats['matte_slate']
    uph = mats['theme_upholstery_primary']

    for i in range(4):
        a = (i / 4.0) * math.tau + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        add_tube(f'stool_leg_{i}', [(ca * 0.22, 0.0, sa * 0.22), (ca * 0.13, 0.67, sa * 0.13)], radii=[0.014, 0.020], radial_segments=9, material=wood, parent=root)

    add_torus('stool_footring', 0.195, 0.011, (0, 0.24, 0), major_seg=24, minor_seg=8, material=slate, parent=root)

    seat_prof = [
        (0.001, 0.67), (0.185, 0.67), (0.205, 0.695), (0.205, 0.735),
        (0.185, 0.755), (0.001, 0.762),
    ]
    add_lathe('stool_cushion', seat_prof, segments=24, pos=(0, 0, 0), material=uph, parent=root, smooth=True, smooth_angle_deg=65.0)

    # Low sculpted curved bent-oak lumbar backrest
    back_secs = []
    for y_val in (0.85, 0.96):
        ring = []
        for i in range(9):
            a = -0.34 * math.pi + (i / 8.0) * (0.68 * math.pi)
            ring.append((math.cos(a) * 0.20, y_val, math.sin(a) * 0.20))
        back_secs.append(ring)
    add_loft('stool_backrest', back_secs, closed_ring=False, cap_start=False, cap_end=False, material=wood, parent=root, solidify=0.024, smooth=True, smooth_angle_deg=60.0)
    for sz in (-0.10, 0.10):
        add_tube(f'stool_back_post_{sz:+.2f}', [(0.15, 0.68, sz), (0.195, 0.74, sz), (0.195, 0.88, sz)], radius=0.009, radial_segments=7, material=slate, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'cafe-stool.glb'))


def build_curtain_panel(out_dir):
    """Clean architectural Scandinavian ripple-fold sheer linen curtain panel on minimalist dark gliders."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CurtainPanelRoot', (0, 0, 0))

    curtain = mats['theme_curtain']
    slate = mats['matte_slate']

    n_z = 26
    n_y = 10
    folds = 5.0
    sections = []
    for iy in range(n_y + 1):
        ty = iy / n_y
        y = -ty * 1.12
        amp_x = 0.018 + 0.010 * ty
        ring = []
        for iz in range(n_z + 1):
            tz = iz / n_z
            z = (tz - 0.5) * 0.96
            x = math.sin(tz * folds * math.tau) * amp_x
            ring.append((x, y, z))
        sections.append(ring)

    add_loft(
        'curtain_draped_fabric', sections, closed_ring=False, cap_start=False, cap_end=False,
        material=curtain, parent=root, solidify=0.008, smooth=True, smooth_angle_deg=65.0
    )

    for i in range(6):
        rz = -0.42 + (i / 5.0) * 0.84
        add_box(f'curtain_glider_{i}', (0.012, 0.018, 0.014), (0, 0.009, rz), material=slate, parent=root, bevel=0.002)

    export_glb(os.path.join(out_dir, 'interior', 'curtain-panel.glb'))


def build_prop_gramophone(out_dir):
    """
    Modernized `prop-gramophone.glb`: Sleek Scandinavian Oak & Brushed-Aluminum Hi-Fi Tabletop Speaker
    (Bang & Olufsen / Teenage Engineering minimalist design) preserving animated `turntable` child node
    as a precision-machined rotating brushed-aluminum volume/playback dial disc on the top deck!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropGramophoneRoot', (0, 0, 0))
    turntable = make_group('turntable', (0, 0.162, 0), parent=root)

    wood = mats['theme_wood']
    alu = mats['matte_aluminum']
    slate = mats['matte_slate']
    accent = mats['theme_brass']
    cove = mats['cove_led_warm']

    # 1. Precision-milled brushed-aluminum & dark-acoustic fabric cylindrical-rounded Nordic speaker enclosure
    add_box('hifi_rubber_feet', (0.30, 0.014, 0.16), (0, 0.007, 0), material=slate, parent=root, bevel=0.004)
    add_box('hifi_body_core', (0.34, 0.145, 0.18), (0, 0.086, 0), material=slate, parent=root, bevel=0.022, bevel_segments=3)
    add_box('hifi_top_plate', (0.33, 0.012, 0.17), (0, 0.158, 0), material=alu, parent=root, bevel=0.005)
    # Front & rear Scandinavian vertical oak acoustic grille slats!
    for s_z in (-1, 1):
        for k in range(11):
            sx = -0.145 + k * 0.029
            add_box(f'hifi_slat_{s_z:+.0f}_{k}', (0.012, 0.122, 0.014), (sx, 0.086, s_z * 0.092), material=wood, parent=root, bevel=0.002)
    # Subtle warm 2700K LED power dot indicator
    add_cylinder('hifi_led_dot', 0.005, 0.006, (0.12, 0.164, 0.055), segments=10, material=cove, parent=root)

    # 2. Animated `turntable` machined aluminum rotary dial disc & tactile center knurl
    add_cylinder('dial_platter', 0.058, 0.012, (0, 0.008, 0), segments=28, material=alu, parent=turntable, bevel=0.002)
    add_cylinder('dial_core', 0.044, 0.015, (0, 0.009, 0), segments=24, material=slate, parent=turntable)
    add_box('dial_index_mark', (0.005, 0.017, 0.022), (0, 0.010, 0.032), material=accent, parent=turntable, bevel=0.001)

    export_glb(os.path.join(out_dir, 'interior', 'prop-gramophone.glb'))


def build_prop_sketchbook(out_dir):
    """Open contemporary linen hardcover travel journal with naturally arched pages & minimalist fountain pen."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSketchbookRoot', (0, 0, 0))

    cover = mats['book_cover']
    pages = mats['book_pages']
    ribbon = mats['theme_upholstery_primary']
    alu = mats['matte_aluminum']
    pen_body = mats['matte_slate']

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
    add_lathe('sk_fountain_pen', pen_prof, segments=12, pos=(0.045, 0.034, 0.035), rot=(0.05, 0.42, math.pi * 0.5), material=pen_body, parent=root)
    add_cylinder('sk_pen_ring', 0.0068, 0.010, (0.032, 0.034, 0.041), rot=(0.05, 0.42, math.pi * 0.5), segments=12, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-sketchbook.glb'))


def build_prop_lantern(out_dir):
    """Minimalist Cordless Opal-Glass Nordic Ambient Lantern (Menu Carrie / Audo Copenhagen style)."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropLanternRoot', (0, 0, 0))

    slate = mats['matte_slate']
    alu = mats['matte_aluminum']
    globe = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    # Clean matte dark-slate cylindrical cradle base
    base_prof = [
        (0.001, 0.0), (0.078, 0.0), (0.082, 0.012), (0.082, 0.076),
        (0.074, 0.082), (0.001, 0.082),
    ]
    add_lathe('lantern_base', base_prof, segments=24, pos=(0, 0, 0), material=slate, parent=root, smooth=True, smooth_angle_deg=50.0)

    # Frosted spherical matte opal-glass glowing diffuser orb
    add_sphere('lantern_opal_orb', 0.078, (0, 0.145, 0), segments=22, rings=14, material=globe, parent=root)
    add_sphere('lantern_led_core', 0.028, (0, 0.145, 0), segments=12, rings=8, material=filament, parent=root)

    # Slender minimalist brushed-aluminum arching carry loop
    loop_pts = [
        (-0.082, 0.072, 0), (-0.095, 0.155, 0), (-0.074, 0.245, 0),
        (0.0, 0.278, 0),
        (0.074, 0.245, 0), (0.095, 0.155, 0), (0.082, 0.072, 0),
    ]
    add_tube('lantern_carry_loop', loop_pts, radius=0.0055, radial_segments=8, material=alu, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-lantern.glb'))


def build_prop_fern(out_dir):
    """Matte architectural stoneware cylindrical planter with sculpted organically arched Nordic fern fronds."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropFernRoot', (0, 0, 0))

    pot = mats['terracotta']
    soil = mats['soil_dark']
    frond_mat = mats['fern_foliage']

    pot_prof = [
        (0.001, 0.0), (0.088, 0.0), (0.096, 0.012), (0.098, 0.175),
        (0.094, 0.184), (0.086, 0.184), (0.084, 0.158), (0.001, 0.155),
    ]
    add_lathe('fern_pot', pot_prof, segments=26, pos=(0, 0, 0), material=pot, parent=root, smooth=True, smooth_angle_deg=55.0)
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
    """
    Modernized `prop-spyglass.glb`: Sleek Compact Matte-Aluminum Laptop / E-Reader resting open
    at a relaxed reading angle on the window table or sill (preserving prop ID compatibility).
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSpyglassRoot', (0, 0, 0))

    alu = mats['matte_aluminum']
    slate = mats['matte_slate']
    screen = mats['laptop_screen']

    # Thin unibody machined aluminum keyboard deck base (resting cleanly at y = 0)
    add_box('laptop_base', (0.28, 0.011, 0.195), (0, 0.006, 0.0), material=alu, parent=root, bevel=0.003)
    # Recessed matte-charcoal keyboard well & glass trackpad
    add_box('laptop_keys', (0.24, 0.003, 0.095), (0, 0.012, -0.022), material=slate, parent=root, bevel=0.001)
    add_box('laptop_trackpad', (0.092, 0.002, 0.056), (0, 0.012, 0.058), material=slate, parent=root, bevel=0.001)

    # Slim display lid opened gracefully backward (-Z hinge) with subtle soft-lit reader screen
    lid_tilt = -0.34
    add_box('laptop_lid_alu', (0.28, 0.188, 0.006), (0, 0.098, -0.125), rot=(lid_tilt, 0, 0), material=alu, parent=root, bevel=0.002)
    add_box('laptop_bezel', (0.268, 0.176, 0.004), (0, 0.098, -0.122), rot=(lid_tilt, 0, 0), material=slate, parent=root, bevel=0.001)
    add_box('laptop_display', (0.252, 0.158, 0.003), (0, 0.099, -0.120), rot=(lid_tilt, 0, 0), material=screen, parent=root, bevel=0.001)

    export_glb(os.path.join(out_dir, 'interior', 'prop-spyglass.glb'))


def build_prop_blanket(out_dir):
    """Softly folded Scandinavian merino wool throw blanket with muted charcoal stripe & stitched fringe."""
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
