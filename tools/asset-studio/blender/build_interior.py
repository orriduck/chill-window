"""
Chill Window 2.0 — Blender 5.3.0 Sculpted Interior & Cozy Props Foundry (`build_interior.py`)

Generates 14 sculpted, beveled, high-craft binary glTF 2.0 (.glb) assets in `public/models/interior/`:
  Furniture & Fittings:
    - armchair.glb        (curved bent-walnut shell, rolled armrests, plump tufted cushions, brass ferrules)
    - lounge-table.glb    (beveled hardwood top with raised fiddle-rail lip, turned pedestal & brass base)
    - parlor-stove.glb    (fluted Nordic cast-iron stove, arched glass door, carved logs & embers, tiled hearth)
    - table-lamp.glb      (turned brass base, fluted stem, pleated fabric shade, brass finial & filament core)
    - tea-service.glb     (curved porcelain cup+ear handle, saucer, brass-lidded teapot, open arched book)
    - cafe-counter.glb    (curved paneled espresso bar, stone top, brass footrail, sculpted espresso machine)
    - cafe-stool.glb      (swivel brass-ring bar stool with plump tufted velvet seat & curved backrest)
    - curtain-panel.glb   (softly draped multi-fold sinusoidal linen curtain with brass hanger rings)

  6 Curated Cozy Props:
    - prop-gramophone.glb (curved fluted brass morning-glory horn, beveled plinth, spinning `turntable` vinyl)
    - prop-sketchbook.glb (open hardcover travel sketchbook with naturally arched pages & fountain pen)
    - prop-lantern.glb    (multi-rib brass storm lantern with bulged globe, chimney hood & bail handle)
    - prop-fern.glb       (fluted terracotta pot, saucer & 14 organically arched alpine fern fronds)
    - prop-spyglass.glb   (stepped 3-draw brass telescope on pivoted yoke & miniature 3-leg tripod)
    - prop-blanket.glb    (softly draped folded wool throw blanket with accent stripe & stitched fringe)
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
    add_lathe,
    add_loft,
    add_rounded_frame,
    add_sculpted_cushion,
    add_sphere,
    add_torus,
    add_tube,
    export_glb,
    finalize_bmesh,
    get_foundry_materials,
    make_group,
    reset_scene,
)


def build_armchair(out_dir):
    """Plush curved Orient-Express club armchair facing +Z, resting cleanly on y = 0."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ArmchairRoot', (0, 0, 0))

    wood = mats['theme_wood']
    brass = mats['theme_brass']
    uph = mats['theme_upholstery_primary']
    linen = mats['theme_curtain']

    # 1. 4 gently splayed tapered walnut legs with brushed-brass ferrule boots
    for sx in (-1, 1):
        for sz in (-1, 1):
            x_top, z_top = sx * 0.27, sz * 0.24
            x_bot, z_bot = sx * 0.31, sz * 0.28
            # Main tapered wooden leg shaft (y = 0.06 .. 0.27)
            leg_pts = [(x_bot + (x_top - x_bot) * 0.22, 0.06, z_bot + (z_top - z_bot) * 0.22), (x_top, 0.27, z_top)]
            add_tube(f'leg_w_{sx:+.0f}_{sz:+.0f}', leg_pts, radii=[0.017, 0.028], radial_segments=10, material=wood, parent=root)
            # Brushed brass ferrule tip touching y = 0.0
            fer_pts = [(x_bot, 0.0, z_bot), (x_bot + (x_top - x_bot) * 0.24, 0.065, z_bot + (z_top - z_bot) * 0.24)]
            add_tube(f'leg_f_{sx:+.0f}_{sz:+.0f}', fer_pts, radii=[0.015, 0.0185], radial_segments=10, material=brass, parent=root)

    # Under-seat apron rails connecting legs
    add_box('seat_frame', (0.60, 0.075, 0.54), (0, 0.265, -0.01), material=wood, parent=root, bevel=0.014)

    # 2. Contoured bent-walnut curved outer tub shell wrapping smoothly around back & sides
    shell_sections = []
    n_arc = 18
    for y_frac, y_val, rx, rz, z_shift in (
        (0.0, 0.24, 0.355, 0.31, -0.02),
        (0.35, 0.44, 0.365, 0.325, -0.03),
        (0.70, 0.68, 0.360, 0.335, -0.06),
        (1.0, 0.90, 0.335, 0.320, -0.10),
    ):
        ring = []
        # Horseshoe arc from front-left (+X, +Z) around rear (-Z) to front-right (-X, +Z)
        for i in range(n_arc + 1):
            t = i / n_arc
            # Higher at back center (t=0.5), sweeping gracefully down toward armrests at ends (t=0, 1)
            arm_drop = 0.28 * (abs(t - 0.5) * 2.0) ** 1.8 * y_frac
            ang = -0.18 * math.pi + t * (1.36 * math.pi)
            px = math.cos(ang) * rx
            pz = -math.sin(ang) * rz + z_shift
            py = max(0.24, y_val - arm_drop)
            ring.append((px, py, pz))
        shell_sections.append(ring)

    add_loft(
        'bentwood_shell', shell_sections, closed_ring=False, cap_start=False, cap_end=False,
        material=wood, parent=root, solidify=0.032, smooth=True, smooth_angle_deg=55.0
    )

    # 3. Sculpted curved rolled wooden armrests with upholstered elbow pads
    for sx in (-1, 1):
        arm_pts = [
            (sx * 0.33, 0.28, 0.23),
            (sx * 0.34, 0.52, 0.24),
            (sx * 0.35, 0.58, 0.16),
            (sx * 0.355, 0.59, -0.02),
            (sx * 0.34, 0.62, -0.18),
        ]
        add_tube(f'armrest_rail_{sx:+.0f}', arm_pts, radii=[0.022, 0.026, 0.032, 0.032, 0.028], radial_segments=10, material=wood, parent=root)
        # Brass accent collar on front arm post
        add_cylinder(f'arm_brass_{sx:+.0f}', 0.027, 0.024, (sx * 0.335, 0.42, 0.235), segments=12, material=brass, parent=root)

    # 4. Plump, softly crowned sculpted seat cushion (ZERO boxy slabs!)
    add_sculpted_cushion(
        'seat_cushion', (0.58, 0.145, 0.56), pos=(0, 0.365, 0.045),
        crown=0.036, tuft_points=[(-0.14, 0.04), (0.14, 0.04), (-0.14, -0.10), (0.14, -0.10)],
        tuft_depth=0.012, material=uph, parent=root, subsurf=1
    )

    # 5. Contoured tufted backrest cushion leaning comfortably backward
    add_sculpted_cushion(
        'back_cushion', (0.56, 0.14, 0.58), pos=(0, 0.66, -0.185),
        rot=(math.pi * 0.5 - 0.18, 0, 0), crown=0.038,
        tuft_points=[(-0.13, 0.08), (0.13, 0.08), (0.0, -0.04), (-0.13, -0.14), (0.13, -0.14)],
        tuft_depth=0.015, material=uph, parent=root, subsurf=1
    )

    # 6. Softly contoured, pillowed linen headrest cushion resting cleanly along the curved upper backrest crest
    #    (uses sculpted subsurf cushion matching seat/back UV layout -> ZERO boxy corners, ZERO velvet poke-through!)
    add_sculpted_cushion(
        'headrest_antimacassar', (0.38, 0.082, 0.165), pos=(0, 0.928, -0.215),
        rot=(0.24, 0, 0), crown=0.026,
        tuft_points=[], tuft_depth=0.0, material=linen, parent=root, subsurf=2
    )

    export_glb(os.path.join(out_dir, 'interior', 'armchair.glb'))


def build_lounge_table(out_dir):
    """
    Authentic luxury railway dining/lounge table (`0.68m x 0.74m`, top at `y = 0.72m`):
    Beveled rounded-corner hardwood tabletop with raised fiddle-rail anti-slip rim,
    turned pedestal column, curved under-brackets & flanged brass floor base.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('LoungeTableRoot', (0, 0, 0))

    wood = mats['theme_wood']
    brass = mats['theme_brass']

    # 1. Rounded-corner beveled hardwood tabletop (y = 0.675 .. 0.715, surface at 0.715)
    add_box('tabletop_slab', (0.68, 0.042, 0.74), (0, 0.695, 0), material=wood, parent=root, bevel=0.016, bevel_segments=3)
    # Recessed decorative brass inlay border near rim
    add_rounded_frame(
        'table_brass_inlay', inner_w=0.58, inner_h=0.64, frame_w=0.012, depth=0.008,
        corner_r=0.06, corner_seg=4, pos=(0, 0.716, 0), rot=(math.pi * 0.5, 0, 0),
        material=brass, parent=root, bevel=0.002
    )
    # Raised fiddle-rail anti-slip hardwood rim (authentic railway dining table detail!)
    add_rounded_frame(
        'table_fiddle_rail', inner_w=0.635, inner_h=0.695, frame_w=0.026, depth=0.024,
        corner_r=0.065, corner_seg=5, pos=(0, 0.722, 0), rot=(math.pi * 0.5, 0, 0),
        material=wood, parent=root, bevel=0.006
    )

    # 2. Flanged cast-brass floor base & turned pedestal column
    base_prof = [
        (0.22, 0.0), (0.22, 0.018), (0.19, 0.032), (0.14, 0.048),
        (0.085, 0.075), (0.065, 0.11), (0.046, 0.14), (0.056, 0.165),
        (0.040, 0.19), (0.036, 0.54), (0.052, 0.57), (0.042, 0.60),
        (0.095, 0.65), (0.11, 0.675), (0.001, 0.675),
    ]
    add_lathe('pedestal_brass', base_prof, segments=24, pos=(0, 0, 0), material=brass, parent=root, smooth=True, smooth_angle_deg=50.0)

    # Turned walnut decorative sleeve around middle pedestal shaft
    sleeve_prof = [
        (0.042, 0.20), (0.056, 0.28), (0.062, 0.38), (0.054, 0.48), (0.042, 0.54),
    ]
    add_lathe('pedestal_wood_sleeve', sleeve_prof, segments=20, pos=(0, 0, 0), material=wood, parent=root, smooth=True, smooth_angle_deg=60.0)

    # 4 curved brass under-table support scroll brackets
    for ang_deg in (45, 135, 225, 315):
        a = math.radians(ang_deg)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (ca * 0.045, 0.54, sa * 0.045),
            (ca * 0.12, 0.61, sa * 0.12),
            (ca * 0.24, 0.672, sa * 0.24),
        ]
        add_tube(f'table_bracket_{ang_deg}', pts, radius=0.012, radial_segments=7, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'lounge-table.glb'))


def build_parlor_stove(out_dir):
    """
    Sculpted Nordic cast-iron parlor stove facing +X (inward into lounge):
    Tiled hearth plinth, brass fender, cabriole cast legs, fluted stove drum with cast relief bands,
    arched firebox door with glass, brass latch & glowing carved firewood logs, collared stovepipe.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('ParlorStoveRoot', (0, 0, 0))

    iron = mats['cast_iron']
    brass = mats['theme_brass']
    tile = mats['hearth_tile']
    ember = mats['stove_ember']
    log_mat = mats['firewood_char']
    glass = mats['glass_clear']

    # 1. Beveled dark slate hearth plinth + brushed brass safety fender rail
    add_box('hearth_plinth', (0.82, 0.06, 0.92), (0, 0.03, 0), material=tile, parent=root, bevel=0.012)
    add_rounded_frame(
        'hearth_brass_fender', inner_w=0.78, inner_h=0.88, frame_w=0.025, depth=0.055,
        corner_r=0.05, corner_seg=3, pos=(0, 0.055, 0), rot=(math.pi * 0.5, 0, 0),
        material=brass, parent=root, bevel=0.006
    )

    # 2. 4 curved cabriole cast-iron legs lifting the stove belly cleanly off the hearth
    for ang_deg in (42, 138, 222, 318):
        a = math.radians(ang_deg)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (ca * 0.30, 0.06, sa * 0.30),
            (ca * 0.32, 0.13, sa * 0.32),
            (ca * 0.25, 0.19, sa * 0.25),
            (ca * 0.22, 0.23, sa * 0.22),
        ]
        add_tube(f'stove_leg_{ang_deg}', pts, radii=[0.024, 0.028, 0.026, 0.030], radial_segments=8, material=iron, parent=root)

    # 3. Sculpted fluted Nordic cast-iron stove drum + decorative cast bands + stepped dome crown
    drum_prof = [
        (0.001, 0.21), (0.29, 0.21), (0.315, 0.235), (0.315, 0.265),
        (0.285, 0.29), (0.280, 0.52), (0.302, 0.54), (0.302, 0.57),
        (0.275, 0.595), (0.268, 0.86), (0.298, 0.89), (0.298, 0.925),
        (0.260, 0.96), (0.200, 1.03), (0.145, 1.07), (0.11, 1.09), (0.001, 1.09),
    ]
    add_lathe('stove_drum', drum_prof, segments=28, pos=(0, 0, 0), flute_count=14, flute_depth=0.007, material=iron, parent=root, smooth=True, smooth_angle_deg=44.0)

    # Decorative brushed brass waist bands & top kettle-warmer ring + finial
    for band_y, band_r in ((0.25, 0.318), (0.555, 0.304), (0.91, 0.302)):
        add_torus(f'stove_brass_band_{band_y:.2f}', band_r, 0.014, (0, band_y, 0), major_seg=26, minor_seg=8, material=brass, parent=root)
    add_torus('stove_kettle_ring', 0.18, 0.016, (0, 1.05, 0), major_seg=20, minor_seg=8, material=brass, parent=root)

    # Projecting scalloped ash-tray lip protruding on +X door side
    add_box('ash_lip', (0.14, 0.028, 0.34), (0.31, 0.25, 0), material=iron, parent=root, bevel=0.008)

    # 4. Arched Firebox Door Frame (+X face), Glass Window, Brass Latch & Glowing Carved Firewood Logs!
    add_rounded_frame(
        'firebox_door_frame', inner_w=0.24, inner_h=0.28, frame_w=0.042, depth=0.065,
        corner_r=0.09, corner_seg=5, pos=(0.285, 0.44, 0), rot=(0, math.pi * 0.5, 0),
        material=iron, parent=root, bevel=0.007
    )
    add_rounded_frame(
        'firebox_brass_trim', inner_w=0.23, inner_h=0.27, frame_w=0.014, depth=0.072,
        corner_r=0.085, corner_seg=5, pos=(0.288, 0.44, 0), rot=(0, math.pi * 0.5, 0),
        material=brass, parent=root, bevel=0.003
    )
    # Brass latch handle & hinge pins
    add_cylinder('door_latch', 0.012, 0.085, (0.335, 0.44, -0.145), rot=(0.45, 0, 0), segments=8, material=brass, parent=root)
    add_sphere('door_knob', 0.020, (0.342, 0.48, -0.155), segments=10, rings=7, material=brass, parent=root)
    for hy in (0.35, 0.53):
        add_cylinder(f'door_hinge_{hy:.2f}', 0.014, 0.045, (0.31, hy, 0.145), segments=8, material=brass, parent=root)

    # Glowing coal ember bed + 3 crossed carved firewood logs visible inside firebox!
    add_sphere('ember_bed', 0.15, (0.20, 0.36, 0), scale=(0.75, 0.48, 0.95), segments=14, rings=10, material=ember, parent=root)
    add_cylinder('log_a', 0.036, 0.22, (0.21, 0.40, 0.01), rot=(1.15, 0.35, 0.25), segments=9, material=log_mat, parent=root)
    add_cylinder('log_b', 0.032, 0.21, (0.22, 0.42, -0.02), rot=(-1.08, -0.28, 0.18), segments=9, material=log_mat, parent=root)
    add_sphere('ember_flame_core', 0.10, (0.22, 0.45, 0), scale=(0.55, 0.95, 0.85), segments=12, rings=8, material=ember, parent=root)
    # Slight tinted mica glass pane across firebox opening
    add_box('firebox_glass', (0.008, 0.26, 0.22), (0.308, 0.44, 0), material=glass, parent=root, bevel=0.0, smooth=False)

    # 5. Collared Cast-Iron Flue Stovepipe rising cleanly to ceiling
    add_cylinder('flue_base_collar', 0.095, 0.07, (0, 1.10, 0), segments=16, material=brass, parent=root, bevel=0.008)
    add_cylinder('flue_pipe', 0.076, 1.48, (0, 1.84, 0), segments=16, material=iron, parent=root)
    add_torus('flue_damper_ring', 0.084, 0.012, (0, 1.42, 0), major_seg=18, minor_seg=7, material=brass, parent=root)
    add_cylinder('flue_damper_key', 0.008, 0.08, (0.10, 1.42, 0), rot=(0, 0, math.pi * 0.5), segments=8, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'parlor-stove.glb'))


def build_table_lamp(out_dir):
    """
    Turned brass weighted base, slender fluted column, gently pleated warm cream fabric shade
    with brass trim rings, finial & glowing inner filament bulb core.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TableLampRoot', (0, 0, 0))

    brass = mats['theme_brass']
    shade = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    # 1. Turned weighted brass base & fluted stem with decorative knops
    stem_prof = [
        (0.098, 0.0), (0.098, 0.014), (0.088, 0.026), (0.068, 0.038),
        (0.042, 0.052), (0.028, 0.068), (0.017, 0.088), (0.024, 0.110),
        (0.015, 0.130), (0.014, 0.220), (0.026, 0.242), (0.016, 0.264),
        (0.018, 0.295), (0.001, 0.295),
    ]
    add_lathe('lamp_brass_base', stem_prof, segments=24, pos=(0, 0, 0), material=brass, parent=root, smooth=True, smooth_angle_deg=50.0)

    # Pull-chain brass stem & tiny acorn drop
    add_cylinder('pull_chain', 0.0025, 0.065, (0.032, 0.23, 0.0), segments=6, material=brass, parent=root)
    add_sphere('pull_acorn', 0.007, (0.032, 0.195, 0.0), scale=(0.85, 1.35, 0.85), segments=8, rings=6, material=brass, parent=root)

    # 2. Inner glowing filament bulb visible beneath shade
    add_sphere('lamp_bulb', 0.032, (0, 0.305, 0), scale=(0.85, 1.20, 0.85), segments=14, rings=10, material=filament, parent=root)

    # 3. Gently pleated / scalloped warm cream fabric lampshade (20 soft pleats!)
    shade_prof = [
        (0.148, 0.248), (0.142, 0.265), (0.125, 0.308), (0.105, 0.352), (0.082, 0.392),
    ]
    add_lathe(
        'lamp_pleated_shade', shade_prof, segments=40, pos=(0, 0, 0),
        flute_count=20, flute_depth=0.0055, material=shade, parent=root,
        smooth=True, smooth_angle_deg=55.0
    )

    # Upper & lower brass shade trim rings + turned harp finial
    add_torus('shade_rim_bot', 0.148, 0.0055, (0, 0.248, 0), major_seg=28, minor_seg=6, material=brass, parent=root)
    add_torus('shade_rim_top', 0.082, 0.0055, (0, 0.392, 0), major_seg=24, minor_seg=6, material=brass, parent=root)
    finial_prof = [(0.001, 0.392), (0.018, 0.394), (0.009, 0.406), (0.017, 0.422), (0.006, 0.438), (0.001, 0.445)]
    add_lathe('lamp_finial', finial_prof, segments=14, pos=(0, 0, 0), material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'table-lamp.glb'))


def build_tea_service(out_dir):
    """
    Curated passenger window tabletop vignette (origin at tabletop surface y = 0):
    - Sculpted curved porcelain teacup with delicate ear handle & tea liquid on recessed saucer
    - Pear-shaped brass-lidded teapot/carafe with gooseneck spout & curved handle
    - Open hardcover book with naturally arched curved pages & resting pencil
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('TeaServiceRoot', (0, 0, 0))

    ceramic = mats['ceramic_cream']
    tea_liq = mats['ceramic_tea']
    brass = mats['theme_brass']
    wood = mats['theme_wood']
    book_cov = mats['book_cover']
    pages = mats['book_pages']
    graphite = mats['graphite_pencil']

    # 1. Recessed porcelain saucer + sculpted curved teacup with delicate ear handle at (-0.06, 0, -0.06)
    cx, cz = -0.06, -0.06
    saucer_prof = [
        (0.001, 0.0), (0.045, 0.0), (0.062, 0.006), (0.082, 0.018),
        (0.080, 0.021), (0.056, 0.011), (0.040, 0.008), (0.001, 0.008),
    ]
    add_lathe('tea_saucer', saucer_prof, segments=24, pos=(cx, 0, cz), material=ceramic, parent=root, smooth=True, smooth_angle_deg=55.0)
    add_torus('saucer_gold_rim', 0.081, 0.0022, (cx, 0.0195, cz), major_seg=24, minor_seg=6, material=brass, parent=root)

    cup_prof = [
        (0.001, 0.009), (0.031, 0.009), (0.036, 0.022), (0.048, 0.052),
        (0.052, 0.088), (0.055, 0.098), (0.051, 0.099), (0.046, 0.085),
        (0.041, 0.050), (0.028, 0.020), (0.001, 0.018),
    ]
    add_lathe('tea_cup', cup_prof, segments=24, pos=(cx, 0, cz), material=ceramic, parent=root, smooth=True, smooth_angle_deg=60.0)
    add_torus('cup_gold_rim', 0.053, 0.0020, (cx, 0.0985, cz), major_seg=24, minor_seg=6, material=brass, parent=root)
    add_cylinder('tea_liquid', 0.046, 0.006, (cx, 0.082, cz), segments=20, material=tea_liq, parent=root)
    # Delicate curved porcelain ear handle
    ear_pts = [
        (cx - 0.048, 0.084, cz),
        (cx - 0.072, 0.082, cz),
        (cx - 0.078, 0.060, cz),
        (cx - 0.068, 0.038, cz),
        (cx - 0.042, 0.032, cz),
    ]
    add_tube('cup_ear_handle', ear_pts, radius=0.0052, radial_segments=8, material=ceramic, parent=root)

    # 2. Sculpted Brass-Lidded Teapot / Carafe at (+0.06, 0, +0.10)
    tx, tz = 0.06, 0.10
    pot_prof = [
        (0.001, 0.0), (0.056, 0.0), (0.062, 0.012), (0.078, 0.052),
        (0.080, 0.095), (0.068, 0.135), (0.048, 0.162), (0.054, 0.172),
        (0.046, 0.178), (0.042, 0.195), (0.024, 0.212), (0.008, 0.218),
        (0.015, 0.228), (0.001, 0.236),
    ]
    add_lathe('teapot_body', pot_prof, segments=24, pos=(tx, 0, tz), material=brass, parent=root, smooth=True, smooth_angle_deg=52.0)
    # Graceful S-curved gooseneck spout
    spout_pts = [
        (tx - 0.066, 0.068, tz - 0.030),
        (tx - 0.098, 0.086, tz - 0.050),
        (tx - 0.116, 0.135, tz - 0.062),
        (tx - 0.132, 0.170, tz - 0.072),
    ]
    add_tube('teapot_spout', spout_pts, radii=[0.015, 0.012, 0.009, 0.007], radial_segments=10, material=brass, parent=root)
    # Contoured walnut & brass teapot loop handle
    hdl_pts = [
        (tx + 0.050, 0.155, tz + 0.024),
        (tx + 0.096, 0.152, tz + 0.048),
        (tx + 0.108, 0.108, tz + 0.054),
        (tx + 0.092, 0.062, tz + 0.044),
        (tx + 0.064, 0.052, tz + 0.028),
    ]
    add_tube('teapot_handle', hdl_pts, radius=0.0085, radial_segments=8, material=wood, parent=root)

    # 3. Open Hardcover Book with Naturally Arched Double Pages + Resting Pencil at (+0.11, 0, -0.17)
    bx, bz = 0.11, -0.17
    # Slight angled covers opening outward from spine
    add_box('book_spine', (0.024, 0.008, 0.21), (bx, 0.004, bz), rot=(0, 0.26, 0), material=book_cov, parent=root, bevel=0.002)
    add_box('book_cov_l', (0.135, 0.007, 0.21), (bx - 0.070, 0.006, bz + 0.019), rot=(0, 0.26, -0.04), material=book_cov, parent=root, bevel=0.002)
    add_box('book_cov_r', (0.135, 0.007, 0.21), (bx + 0.070, 0.006, bz - 0.019), rot=(0, 0.26, 0.04), material=book_cov, parent=root, bevel=0.002)

    # Arched left & right page blocks lofted with natural gull-wing open-book curvature!
    for side_s in (-1, 1):
        p_secs = []
        for z_local in (-0.096, 0.096):
            ring = []
            # Top arched curve + flat underside
            for i in range(9):
                t = i / 8.0
                lx = side_s * (0.005 + t * 0.122)
                arch = math.sin(t * math.pi) * 0.016 + (1.0 - t) * 0.003
                ring.append((lx, 0.014 + arch, z_local))
            for i in range(8, -1, -1):
                t = i / 8.0
                lx = side_s * (0.005 + t * 0.122)
                ring.append((lx, 0.009 + t * 0.003, z_local))
            p_secs.append(ring)
        add_loft(
            f'book_pages_{side_s:+.0f}', p_secs, closed_ring=True, cap_start=True, cap_end=True,
            pos=(bx, 0, bz), rot=(0, 0.26, 0), material=pages, parent=root, smooth=True, smooth_angle_deg=45.0
        )

    # Resting brass-ferrule pencil across open pages
    add_cylinder('book_pencil', 0.0042, 0.155, (bx + 0.02, 0.032, bz - 0.01), rot=(0.06, 0.58, math.pi * 0.5), segments=6, material=graphite, parent=root)
    add_cylinder('book_pencil_tip', 0.0042, 0.018, (bx + 0.088, 0.032, bz - 0.055), rot=(0.06, 0.58, math.pi * 0.5), radius_top=0.0005, segments=6, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'tea-service.glb'))


def build_cafe_counter(out_dir):
    """
    Curved paneled espresso bar counter (4.8m along Z) with stone top, brushed brass footrail,
    glass pastry cloche dome, and sculpted brass-and-chrome Italian espresso machine!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeCounterRoot', (0, 0, 0))

    wood = mats['theme_wood']
    wainscot = mats['theme_wainscot']
    brass = mats['theme_brass']
    stone = mats['stone_top']
    chrome = mats['espresso_chrome']
    iron = mats['cast_iron']
    ceramic = mats['ceramic_cream']
    glass = mats['glass_clear']

    # 1. Paneled curved-end walnut counter body (facing +X into the aisle!)
    add_box('counter_core', (0.68, 0.96, 4.72), (0, 0.48, 0), material=wainscot, parent=root, bevel=0.024, bevel_segments=2)
    add_box('counter_plinth', (0.64, 0.10, 4.66), (-0.02, 0.05, 0), material=iron, parent=root, bevel=0.008)
    # Front recessed decorative wainscoting frames along +X facade
    for pz in (-1.75, -0.58, 0.58, 1.75):
        add_rounded_frame(
            f'counter_panel_{pz:+.2f}', inner_w=0.92, inner_h=0.58, frame_w=0.048, depth=0.035,
            corner_r=0.04, corner_seg=2, pos=(0.345, 0.52, pz), rot=(0, math.pi * 0.5, 0),
            material=wood, parent=root, bevel=0.006
        )
        add_rounded_frame(
            f'counter_brass_inlay_{pz:+.2f}', inner_w=0.86, inner_h=0.52, frame_w=0.012, depth=0.042,
            corner_r=0.035, corner_seg=2, pos=(0.348, 0.52, pz), rot=(0, math.pi * 0.5, 0),
            material=brass, parent=root, bevel=0.003
        )

    # 2. Overhanging beveled pale Nordic stone countertop + brass bullnose edge molding
    add_box('counter_stone_top', (0.82, 0.058, 4.88), (0.04, 0.99, 0), material=stone, parent=root, bevel=0.016, bevel_segments=3)
    add_box('counter_brass_edge', (0.022, 0.032, 4.89), (0.455, 0.975, 0), material=brass, parent=root, bevel=0.006)

    # 3. Tubular brushed-brass footrail with curved mounting stanchions along +X front
    add_cylinder('footrail_bar', 0.022, 4.46, (0.48, 0.18, 0), rot=(math.pi * 0.5, 0, 0), segments=14, material=brass, parent=root)
    for bz in (-2.05, -0.70, 0.70, 2.05):
        add_tube(f'footrail_brkt_{bz:+.2f}', [(0.32, 0.18, bz), (0.48, 0.18, bz), (0.48, 0.0, bz)], radius=0.016, radial_segments=8, material=brass, parent=root)

    # 4. Sculpted Brass-and-Chrome Italian Espresso Machine at z = -0.35 (top of counter y = 1.02)
    ez = -0.35
    add_box('esp_chassis', (0.42, 0.36, 0.72), (-0.06, 1.24, ez), material=chrome, parent=root, bevel=0.028, bevel_segments=2)
    add_box('esp_top_brass', (0.38, 0.04, 0.68), (-0.06, 1.43, ez), material=brass, parent=root, bevel=0.008)
    add_box('esp_drip_tray', (0.24, 0.05, 0.66), (0.14, 1.045, ez), material=iron, parent=root, bevel=0.008)
    # Cup warmer rail on top + 4 stacked porcelain espresso cups!
    add_rounded_frame(
        'esp_cup_rail', inner_w=0.30, inner_h=0.58, frame_w=0.012, depth=0.018,
        corner_r=0.04, corner_seg=3, pos=(-0.06, 1.485, ez), rot=(math.pi * 0.5, 0, 0),
        material=brass, parent=root, bevel=0.003
    )
    for cz_off in (-0.20, -0.07, 0.07, 0.20):
        add_cylinder(f'esp_cup_{cz_off:+.2f}', 0.032, 0.058, (-0.06, 1.475, ez + cz_off), radius_top=0.038, segments=12, material=ceramic, parent=root)
    # Twin group heads + portafilter handles extending toward barista/aisle (+X)
    for gz in (ez - 0.18, ez + 0.18):
        add_cylinder(f'group_head_{gz:+.2f}', 0.052, 0.08, (0.16, 1.26, gz), segments=14, material=chrome, parent=root)
        add_cylinder(f'portafilter_basket_{gz:+.2f}', 0.044, 0.042, (0.16, 1.20, gz), segments=14, material=brass, parent=root)
        add_cylinder(f'portafilter_handle_{gz:+.2f}', 0.016, 0.14, (0.25, 1.20, gz), rot=(0, 0, math.pi * 0.5), segments=10, material=wood, parent=root)
    # Curved chrome steam wand + round brass pressure gauge
    add_tube('esp_steam_wand', [(0.14, 1.32, ez + 0.30), (0.22, 1.24, ez + 0.34), (0.24, 1.12, ez + 0.32)], radius=0.007, radial_segments=7, material=chrome, parent=root)
    add_cylinder('esp_gauge', 0.042, 0.025, (0.155, 1.36, ez), rot=(0, 0, math.pi * 0.5), segments=16, material=brass, parent=root)

    # 5. Brass Cake Stand & Glass Pastry Cloche Dome at z = +1.15
    dz = 1.15
    stand_prof = [(0.11, 0.0), (0.11, 0.012), (0.032, 0.028), (0.024, 0.085), (0.18, 0.105), (0.19, 0.115), (0.001, 0.115)]
    add_lathe('pastry_stand', stand_prof, segments=20, pos=(0.04, 1.02, dz), material=brass, parent=root)
    # Sculpted domed glass cloche with finial knob
    cloche_prof = [
        (0.175, 0.0), (0.175, 0.05), (0.165, 0.11), (0.135, 0.16), (0.08, 0.195), (0.02, 0.21), (0.001, 0.212)
    ]
    add_lathe('pastry_cloche_glass', cloche_prof, segments=22, pos=(0.04, 1.135, dz), material=glass, parent=root)
    add_sphere('pastry_cloche_knob', 0.018, (0.04, 1.36, dz), segments=12, rings=8, material=brass, parent=root)
    # Warm golden pastries inside dome
    for px, pz in ((-0.05, -0.04), (0.06, -0.03), (0.0, 0.06)):
        add_sphere(f'pastry_{px:+.2f}', 0.045, (0.04 + px, 1.16, dz + pz), scale=(1.1, 0.72, 0.85), segments=12, rings=8, material=mats['wool_stripe'], parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'cafe-counter.glb'))


def build_cafe_stool(out_dir):
    """Padded swivel espresso bar stool with splayed legs, circular brass footrest & curved lumbar back."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CafeStoolRoot', (0, 0, 0))

    wood = mats['theme_wood']
    brass = mats['theme_brass']
    uph = mats['theme_upholstery_primary']

    # 4 splayed tapered wooden legs with brass ferrule feet
    for i in range(4):
        a = (i / 4.0) * math.tau + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        add_tube(f'stool_leg_{i}', [(ca * 0.23, 0.045, sa * 0.23), (ca * 0.13, 0.64, sa * 0.13)], radii=[0.015, 0.022], radial_segments=9, material=wood, parent=root)
        add_tube(f'stool_fer_{i}', [(ca * 0.24, 0.0, sa * 0.24), (ca * 0.228, 0.052, sa * 0.228)], radii=[0.013, 0.016], radial_segments=9, material=brass, parent=root)

    # Circular brushed-brass footrest ring + central swivel stem
    add_torus('stool_footring', 0.205, 0.013, (0, 0.24, 0), major_seg=24, minor_seg=8, material=brass, parent=root)
    add_cylinder('stool_swivel', 0.042, 0.09, (0, 0.64, 0), segments=14, material=brass, parent=root)

    # Plump round upholstered velvet seat cushion
    seat_prof = [
        (0.001, 0.66), (0.19, 0.66), (0.215, 0.685), (0.220, 0.725),
        (0.205, 0.758), (0.150, 0.775), (0.001, 0.782),
    ]
    add_lathe('stool_cushion', seat_prof, segments=24, pos=(0, 0, 0), material=uph, parent=root, smooth=True, smooth_angle_deg=65.0)
    add_torus('stool_brass_piping', 0.212, 0.007, (0, 0.682, 0), major_seg=24, minor_seg=6, material=brass, parent=root)

    # Low sculpted curved lumbar backrest on twin brass uprights (facing -X toward counter)
    for sz in (-0.11, 0.11):
        add_tube(f'stool_back_post_{sz:+.2f}', [(0.16, 0.67, sz), (0.21, 0.74, sz), (0.21, 0.92, sz)], radius=0.010, radial_segments=7, material=brass, parent=root)
    back_secs = []
    for y_val in (0.86, 0.99):
        ring = []
        for i in range(9):
            a = -0.35 * math.pi + (i / 8.0) * (0.70 * math.pi)
            ring.append((math.cos(a) * 0.22, y_val, math.sin(a) * 0.22))
        back_secs.append(ring)
    add_loft('stool_backrest', back_secs, closed_ring=False, cap_start=False, cap_end=False, material=uph, parent=root, solidify=0.042, smooth=True, smooth_angle_deg=60.0)

    export_glb(os.path.join(out_dir, 'interior', 'cafe-stool.glb'))


def build_curtain_panel(out_dir):
    """
    Softly draped multi-fold sinusoidal linen curtain panel (`1.0m` wide along Z, `1.12m` tall `y: -1.12..0`)
    with natural gather pleat depth & brass hanger rings along the top hem!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('CurtainPanelRoot', (0, 0, 0))

    curtain = mats['theme_curtain']
    brass = mats['theme_brass']

    # Draped pleated fabric surface (n_z = 25 across 6 rich folds, n_y = 10 vertically with gentle bottom flare)
    n_z = 26
    n_y = 10
    folds = 5.5
    sections = []
    for iy in range(n_y + 1):
        ty = iy / n_y  # 0 at top rod, 1 at bottom hem
        y = -ty * 1.12
        # Slightly deeper flowing ripples near bottom hem + subtle pinch near 62% tieback zone
        pinch = 1.0 - 0.12 * math.exp(-((ty - 0.64) / 0.18) ** 2)
        amp_x = 0.022 + 0.016 * ty
        ring = []
        for iz in range(n_z + 1):
            tz = iz / n_z
            z = (tz - 0.5) * 1.0 * pinch
            x = math.sin(tz * folds * math.tau) * amp_x + math.sin(ty * math.pi) * 0.008
            ring.append((x, y, z))
        sections.append(ring)

    add_loft(
        'curtain_draped_fabric', sections, closed_ring=False, cap_start=False, cap_end=False,
        material=curtain, parent=root, solidify=0.009, smooth=True, smooth_angle_deg=65.0
    )

    # Top brass curtain rings gripping the valance rod
    for i in range(6):
        rz = -0.44 + (i / 5.0) * 0.88
        add_torus(f'curtain_ring_{i}', 0.018, 0.004, (0, 0.012, rz), rot=(math.pi * 0.5, 0, 0), major_seg=12, minor_seg=6, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'curtain-panel.glb'))


def build_prop_gramophone(out_dir):
    """
    Curved fluted brass morning-glory horn gramophone on beveled walnut plinth
    with animated `turntable` Empty (vinyl record + label), curved tonearm & crank handle.
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropGramophoneRoot', (0, 0, 0))
    turntable = make_group('turntable', (0, 0.152, 0), parent=root)

    wood = mats['theme_wood']
    brass = mats['theme_brass']
    vinyl = mats['vinyl_black']
    label = mats['theme_upholstery_primary']
    iron = mats['cast_iron']

    # 1. Stepped beveled walnut gramophone plinth with brass feet & winding crank
    add_box('gram_plinth_base', (0.34, 0.032, 0.34), (0, 0.022, 0), material=wood, parent=root, bevel=0.008)
    add_box('gram_plinth_body', (0.30, 0.105, 0.30), (0, 0.088, 0), material=wood, parent=root, bevel=0.012)
    add_box('gram_plinth_trim', (0.32, 0.022, 0.32), (0, 0.140, 0), material=brass, parent=root, bevel=0.006)
    # Winding crank handle on side
    add_tube('gram_crank', [(0.15, 0.085, 0), (0.20, 0.085, 0), (0.20, 0.050, 0.035), (0.24, 0.050, 0.035)], radius=0.006, radial_segments=7, material=brass, parent=root)

    # 2. Animated `turntable` child holding brass platter, grooved black vinyl record & terracotta label
    add_cylinder('tt_platter', 0.132, 0.014, (0, 0.007, 0), segments=28, material=brass, parent=turntable)
    add_cylinder('tt_vinyl', 0.124, 0.006, (0, 0.017, 0), segments=28, material=vinyl, parent=turntable)
    add_cylinder('tt_label', 0.044, 0.008, (0, 0.018, 0), segments=18, material=label, parent=turntable)
    add_cylinder('tt_spindle', 0.005, 0.026, (0, 0.026, 0), segments=8, material=brass, parent=turntable)

    # 3. Curved gooseneck brass horn bracket, reproducer tonearm & flared fluted morning-glory brass horn!
    add_tube('gram_bracket', [(-0.12, 0.145, -0.12), (-0.15, 0.21, -0.14), (-0.11, 0.275, -0.11)], radius=0.011, radial_segments=8, material=iron, parent=root)
    add_tube('gram_tonearm', [(-0.11, 0.255, -0.11), (-0.06, 0.215, -0.05), (0.04, 0.186, 0.04)], radius=0.0075, radial_segments=8, material=brass, parent=root)
    add_cylinder('gram_reproducer', 0.024, 0.012, (0.048, 0.180, 0.048), rot=(0.4, 0.6, 0.9), segments=14, material=brass, parent=root)

    # Curved flared 10-petal fluted morning-glory brass horn!
    horn_sections = []
    n_len = 14
    n_seg = 30
    n_petals = 10
    for i in range(n_len + 1):
        t = i / n_len
        # Exponential bell flare along a graceful upward-and-forward arc
        cx = -0.11 + t * 0.24
        cy = 0.275 + math.sin(t * math.pi * 0.55) * 0.17
        cz = -0.11 + t * 0.14
        r_base = 0.014 + 0.168 * (t ** 2.35)
        flute_amp = 0.012 * (t ** 1.8)
        # Tangent orientation along curve
        tx = 0.24
        ty = math.cos(t * math.pi * 0.55) * 0.55 * math.pi * 0.17
        tz = 0.14
        t_vec = Vector((tx, ty, tz)).normalized()
        up_ref = Vector((0, 1, 0))
        u_vec = t_vec.cross(up_ref).normalized()
        v_vec = u_vec.cross(t_vec).normalized()
        ring = []
        for s in range(n_seg):
            ang = (s / n_seg) * math.tau
            rad = r_base + math.cos(ang * n_petals) * flute_amp
            p = Vector((cx, cy, cz)) + (u_vec * math.cos(ang) + v_vec * math.sin(ang)) * rad
            ring.append(tuple(p))
        horn_sections.append(ring)

    add_loft(
        'gram_fluted_horn', horn_sections, closed_ring=True, cap_start=True, cap_end=False,
        material=brass, parent=root, solidify=0.004, smooth=True, smooth_angle_deg=55.0
    )

    export_glb(os.path.join(out_dir, 'interior', 'prop-gramophone.glb'))


def build_prop_sketchbook(out_dir):
    """Open travel sketchbook with naturally arched stacked pages, leather bookmark & fountain pen."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSketchbookRoot', (0, 0, 0))

    cover = mats['theme_wood']
    pages = mats['book_pages']
    ribbon = mats['theme_upholstery_primary']
    brass = mats['theme_brass']
    pen_body = mats['book_cover']

    add_box('sk_spine', (0.026, 0.009, 0.235), (0, 0.0045, 0), material=cover, parent=root, bevel=0.003)
    add_box('sk_cov_l', (0.158, 0.008, 0.235), (-0.082, 0.006, 0), rot=(0, 0, -0.03), material=cover, parent=root, bevel=0.003)
    add_box('sk_cov_r', (0.158, 0.008, 0.235), (0.082, 0.006, 0), rot=(0, 0, 0.03), material=cover, parent=root, bevel=0.003)

    for side_s in (-1, 1):
        secs = []
        for z_loc in (-0.108, 0.108):
            ring = []
            for i in range(10):
                t = i / 9.0
                lx = side_s * (0.004 + t * 0.145)
                arch = math.sin(t * math.pi) * 0.020 + (1.0 - t) * 0.003
                ring.append((lx, 0.015 + arch, z_loc))
            for i in range(9, -1, -1):
                t = i / 9.0
                lx = side_s * (0.004 + t * 0.145)
                ring.append((lx, 0.009 + t * 0.002, z_loc))
            secs.append(ring)
        add_loft(f'sk_pages_{side_s:+.0f}', secs, closed_ring=True, cap_start=True, cap_end=True, material=pages, parent=root, smooth=True, smooth_angle_deg=45.0)

    # Flowing bookmark ribbon emerging from center spine
    add_tube('sk_ribbon', [(0, 0.017, 0.04), (0.012, 0.018, 0.11), (0.035, 0.005, 0.155)], radius=0.004, radial_segments=6, material=ribbon, parent=root)

    # Sculpted fountain pen with tapered barrel, brass cap band & gold nib resting across right page
    pen_prof = [
        (0.002, -0.080), (0.0062, -0.068), (0.0068, 0.020), (0.0052, 0.048),
        (0.0040, 0.062), (0.0006, 0.082),
    ]
    add_lathe('sk_fountain_pen', pen_prof, segments=12, pos=(0.045, 0.036, 0.035), rot=(0.05, 0.42, math.pi * 0.5), material=pen_body, parent=root)
    add_cylinder('sk_pen_ring', 0.0074, 0.012, (0.032, 0.036, 0.041), rot=(0.05, 0.42, math.pi * 0.5), segments=12, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-sketchbook.glb'))


def build_prop_lantern(out_dir):
    """Detailed multi-rib brass storm lantern with bulged warm globe, vent hood & bail handle."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropLanternRoot', (0, 0, 0))

    brass = mats['theme_brass']
    globe = mats['lamp_shade_warm']
    filament = mats['lamp_filament']

    # 1. Stepped weighted oil fount base
    fount_prof = [
        (0.001, 0.0), (0.095, 0.0), (0.100, 0.016), (0.088, 0.042),
        (0.092, 0.062), (0.072, 0.086), (0.064, 0.098), (0.001, 0.098),
    ]
    add_lathe('lantern_fount', fount_prof, segments=22, pos=(0, 0, 0), material=brass, parent=root, smooth=True, smooth_angle_deg=48.0)

    # 2. Bulged hurricane glass globe + glowing wick core
    globe_prof = [
        (0.056, 0.096), (0.072, 0.135), (0.078, 0.175), (0.072, 0.215), (0.056, 0.248),
    ]
    add_lathe('lantern_globe', globe_prof, segments=22, pos=(0, 0, 0), material=globe, parent=root, smooth=True, smooth_angle_deg=65.0)
    add_sphere('lantern_wick_glow', 0.022, (0, 0.158, 0), scale=(0.8, 1.45, 0.8), segments=12, rings=8, material=filament, parent=root)

    # 3. 4 curved brass protective guard ribs arching around the globe
    for i in range(4):
        a = (i / 4.0) * math.tau + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (ca * 0.080, 0.078, sa * 0.080),
            (ca * 0.092, 0.132, sa * 0.092),
            (ca * 0.095, 0.175, sa * 0.095),
            (ca * 0.088, 0.222, sa * 0.088),
            (ca * 0.074, 0.258, sa * 0.074),
        ]
        add_tube(f'lantern_rib_{i}', pts, radius=0.0055, radial_segments=7, material=brass, parent=root)

    # 4. Perforated stepped chimney vent hood + arched wire bail handle
    hood_prof = [
        (0.072, 0.244), (0.096, 0.258), (0.092, 0.268), (0.058, 0.288),
        (0.042, 0.312), (0.052, 0.324), (0.024, 0.338), (0.001, 0.342),
    ]
    add_lathe('lantern_hood', hood_prof, segments=22, pos=(0, 0, 0), material=brass, parent=root)
    add_torus('lantern_bail', 0.088, 0.006, (0, 0.268, 0), rot=(math.pi * 0.5, 0, 0), major_seg=18, minor_seg=7, arc_start=0.0, arc_span=math.pi, material=brass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-lantern.glb'))


def build_prop_fern(out_dir):
    """Fluted terracotta pot with saucer, dark soil & 14 layered organically arched alpine fern fronds."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropFernRoot', (0, 0, 0))

    pot = mats['terracotta']
    soil = mats['soil_dark']
    frond_mat = mats['fern_foliage']

    # 1. Terracotta drainage saucer & fluted tapered planter pot with rolled lip
    saucer_prof = [(0.001, 0.0), (0.085, 0.0), (0.098, 0.018), (0.092, 0.022), (0.076, 0.008), (0.001, 0.008)]
    add_lathe('fern_saucer', saucer_prof, segments=20, pos=(0, 0, 0), material=pot, parent=root)
    pot_prof = [
        (0.001, 0.010), (0.074, 0.010), (0.095, 0.090), (0.112, 0.155),
        (0.122, 0.165), (0.122, 0.186), (0.106, 0.188), (0.096, 0.158), (0.001, 0.155),
    ]
    add_lathe('fern_pot', pot_prof, segments=24, pos=(0, 0, 0), flute_count=12, flute_depth=0.0032, material=pot, parent=root, smooth=True, smooth_angle_deg=48.0)
    add_sphere('fern_soil', 0.098, (0, 0.156, 0), scale=(1.0, 0.24, 1.0), segments=16, rings=8, material=soil, parent=root)

    # 2. 14 Layered organically arched alpine fern fronds (outer drooping tier + inner upright tier!)
    tiers = [
        # (count, length, height, droop, width, y0, phase)
        (8, 0.25, 0.22, 0.10, 0.065, 0.165, 0.0),
        (6, 0.18, 0.26, 0.04, 0.052, 0.172, 0.48),
    ]
    frond_idx = 0
    for count, length, height, droop, max_w, y0, phase in tiers:
        for i in range(count):
            ang = (i / count) * math.tau + phase + (i % 2) * 0.11
            ca, sa = math.cos(ang), math.sin(ang)
            # Perpendicular vector for blade width
            px, pz = -sa, ca
            secs = []
            n_seg = 9
            for k in range(n_seg + 1):
                t = k / n_seg
                # Graceful parabolic outward arch + gentle tip droop
                r = 0.012 + t * length
                y = y0 + math.sin(t * math.pi * 0.68) * height - (t ** 2.6) * droop
                # Tapered fern silhouette with subtle pinna scalloping!
                w = max_w * math.sin(t * math.pi) * (0.82 + 0.18 * math.sin(t * 9.0 * math.pi))
                v_dip = w * 0.18  # gentle central V-gutter midrib crease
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
    """Stepped 3-draw brushed-brass telescope/spyglass on pivoted brass yoke & miniature walnut tripod."""
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropSpyglassRoot', (0, 0, 0))

    brass = mats['theme_brass']
    wood = mats['theme_wood']
    leather = mats['theme_upholstery_primary']
    glass = mats['glass_window']

    # 1. Miniature 3-leg splayed walnut & brass tabletop tripod
    add_cylinder('tripod_hub', 0.022, 0.028, (0, 0.132, 0), segments=14, material=brass, parent=root)
    for i in range(3):
        a = (i / 3.0) * math.tau + 0.35
        ca, sa = math.cos(a), math.sin(a)
        add_tube(f'tripod_leg_{i}', [(ca * 0.088, 0.018, sa * 0.088), (ca * 0.016, 0.130, sa * 0.016)], radii=[0.0065, 0.0095], radial_segments=8, material=wood, parent=root)
        add_tube(f'tripod_foot_{i}', [(ca * 0.094, 0.0, sa * 0.094), (ca * 0.086, 0.022, sa * 0.086)], radii=[0.0055, 0.0072], radial_segments=8, material=brass, parent=root)

    # Pivoted U-shaped brass cradle yoke
    add_tube('spy_yoke', [(-0.036, 0.195, 0), (-0.032, 0.155, 0), (0, 0.145, 0), (0.032, 0.155, 0), (0.036, 0.195, 0)], radius=0.0055, radial_segments=7, material=brass, parent=root)

    # 2. Stepped 3-draw telescoping brass spyglass tilted gently upward (+Z forward, angled slightly up)
    scope_prof = [
        (0.001, -0.185), (0.014, -0.185), (0.016, -0.175), (0.012, -0.168),  # eyepiece
        (0.013, -0.095), (0.018, -0.092), (0.018, -0.082),                    # draw 1 collar
        (0.021, -0.080), (0.022, 0.015), (0.027, 0.018), (0.027, 0.028),     # draw 2 collar
        (0.030, 0.030), (0.032, 0.165), (0.037, 0.172), (0.038, 0.215),      # objective hood
        (0.034, 0.216), (0.032, 0.185), (0.001, 0.185),
    ]
    add_lathe('spy_barrel', scope_prof, segments=20, pos=(0, 0.198, 0.01), rot=(math.pi * 0.5 - 0.16, 0, 0), material=brass, parent=root, smooth=True, smooth_angle_deg=48.0)
    # Leather hand-grip sleeve wrapping the main barrel
    add_cylinder('spy_leather_wrap', 0.0325, 0.115, (0, 0.212, 0.098), rot=(math.pi * 0.5 - 0.16, 0, 0), segments=18, material=leather, parent=root)
    # Objective glass lens glint
    add_sphere('spy_lens', 0.031, (0, 0.228, 0.195), rot=(-0.16, 0, 0), scale=(1, 1, 0.28), segments=14, rings=8, material=glass, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-spyglass.glb'))


def build_prop_blanket(out_dir):
    """
    Softly draped folded wool throw blanket conforming naturally over an armchair seat
    & cascading gently over the front cushion edge, with woven terracotta stripe & stitched fringe tassels!
    """
    reset_scene()
    mats = get_foundry_materials()
    root = make_group('PropBlanketRoot', (0, 0, 0))

    wool = mats['wool_cream']
    stripe = mats['wool_stripe']

    # Softly draped layered wool sheet: rests flat with organic cloth ripples on seat (z: -0.14..0.14)
    # and cascades organically down over front edge (z: -0.14..-0.24, y: 0.05..-0.22)
    path_zy = [
        (0.14, 0.018),
        (0.08, 0.038),
        (0.00, 0.046),
        (-0.08, 0.044),
        (-0.145, 0.022),
        (-0.178, -0.035),
        (-0.190, -0.115),
        (-0.198, -0.205),
    ]
    n_x = 16
    sections = []
    for k, (pz, py) in enumerate(path_zy):
        t_len = k / (len(path_zy) - 1)
        ring = []
        for ix in range(n_x + 1):
            tx = ix / n_x
            x = (tx - 0.5) * 0.44
            # Soft natural drape folds across width & gentle edge curl
            ripple = math.sin(tx * math.tau * 2.2 + t_len * 1.4) * (0.008 + 0.010 * t_len)
            edge_sag = -0.012 * ((tx - 0.5) * 2.0) ** 4
            ring.append((x, py + ripple + edge_sag, pz + ripple * 0.45))
        sections.append(ring)

    add_loft(
        'blanket_drape_body', sections, closed_ring=False, cap_start=False, cap_end=False,
        material=wool, parent=root, solidify=0.022, smooth=True, smooth_angle_deg=180.0
    )

    # Woven Nordic terracotta accent stripe band hugging the draped surface
    stripe_secs = []
    for k, (pz, py) in enumerate(path_zy[1:7]):
        t_len = (k + 1) / (len(path_zy) - 1)
        ring = []
        for ix in range(n_x + 1):
            tx = ix / n_x
            x = (tx - 0.5) * 0.445
            ripple = math.sin(tx * math.tau * 2.2 + t_len * 1.4) * (0.008 + 0.010 * t_len)
            edge_sag = -0.012 * ((tx - 0.5) * 2.0) ** 4
            ring.append((x, py + ripple + edge_sag + 0.013, pz + ripple * 0.45 - 0.006))
        stripe_secs.append(ring)
    add_loft(
        'blanket_stripe', stripe_secs[0:3], closed_ring=False, cap_start=False, cap_end=False,
        material=stripe, parent=root, solidify=0.008, smooth=True, smooth_angle_deg=180.0
    )

    # Stitched wool fringe tassels hanging along the lower cascading hem!
    for i in range(11):
        tx = i / 10.0
        fx = (tx - 0.5) * 0.41
        ripple = math.sin(tx * math.tau * 2.2 + 1.4) * 0.018
        pts = [
            (fx, -0.205 + ripple, -0.198 + ripple * 0.45),
            (fx + math.sin(i * 1.7) * 0.005, -0.248 + ripple, -0.202 + ripple * 0.45),
        ]
        add_tube(f'blanket_fringe_{i}', pts, radius=0.005, radial_segments=5, material=wool if i % 2 == 0 else stripe, parent=root)

    export_glb(os.path.join(out_dir, 'interior', 'prop-blanket.glb'))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_armchair(out_dir)
    build_lounge_table(out_dir)
    build_parlor_stove(out_dir)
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
