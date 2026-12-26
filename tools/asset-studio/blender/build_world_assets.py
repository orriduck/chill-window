"""
Chill Window 2.0 — Blender 5.3.0 Wave 2 World, Station, Landmark & Traveler Foundry (`build_world_assets.py`)

Generates 16 sculpted, beveled, high-craft binary glTF 2.0 (.glb) assets:
  Stations & Platform Props (`public/models/stations/`):
    - station-house.glb
    - station-canopy-bay.glb
    - station-bench.glb
    - luggage-cart.glb
    - passenger-a.glb
    - passenger-b.glb
    - passenger-c.glb

  Regional Villages, Landmarks, Railway Structures & Granite Crags (`public/models/world/`):
    - chalet-a.glb
    - chalet-b.glb
    - hokkaido-house-flat.glb
    - hokkaido-house-gable.glb
    - boathouse.glb
    - lighthouse.glb
    - observatory.glb
    - tunnel-portal.glb
    - level-crossing.glb
    - boulder-crag-a.glb
    - boulder-crag-b.glb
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
    export_glb,
    finalize_bmesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def get_world_materials():
    """Semantic PBR materials for Wave 2 stations, travelers, villages, landmarks & crags."""
    return {
        'wall_primary': make_pbr_material('wall_primary', '#8b372b', roughness=0.78, metallic=0.0),
        'wall_ochre': make_pbr_material('wall_ochre', '#bc8542', roughness=0.78, metallic=0.0),
        'wall_slate': make_pbr_material('wall_slate', '#384f61', roughness=0.76, metallic=0.0),
        'wall_cream': make_pbr_material('wall_cream', '#ded6c7', roughness=0.80, metallic=0.0),
        'trim_white': make_pbr_material('trim_white', '#f2ede3', roughness=0.72, metallic=0.0),
        'timber_dark': make_pbr_material('timber_dark', '#4a3222', roughness=0.80, metallic=0.0),
        'timber_warm': make_pbr_material('timber_warm', '#7c5536', roughness=0.76, metallic=0.0),
        'stone_ashlar': make_pbr_material('stone_ashlar', '#7e8690', roughness=0.88, metallic=0.0),
        'stone_dark': make_pbr_material('stone_dark', '#525a64', roughness=0.90, metallic=0.0),
        'brick_chimney': make_pbr_material('brick_chimney', '#7b4338', roughness=0.86, metallic=0.0),
        'roof_slate': make_pbr_material('roof_slate', '#28333e', roughness=0.64, metallic=0.14),
        'roof_steel': make_pbr_material('roof_steel', '#525c66', roughness=0.46, metallic=0.52),
        'roof_snow': make_pbr_material('roof_snow', '#edf3f9', roughness=0.74, metallic=0.0),
        'copper_patina': make_pbr_material('copper_patina', '#4e7c71', roughness=0.46, metallic=0.78),
        'iron_dark': make_pbr_material('iron_dark', '#20262d', roughness=0.52, metallic=0.82),
        'brass': make_pbr_material('brass', '#d1a65e', roughness=0.26, metallic=0.92),
        'steel_painted': make_pbr_material('steel_painted', '#515c67', roughness=0.48, metallic=0.74),
        'glass_canopy': make_pbr_material('glass_canopy', '#9fc0d8', roughness=0.14, metallic=0.08, alpha=0.38, double_sided=True),
        'glass_clear': make_pbr_material('glass_clear', '#c7dce9', roughness=0.08, metallic=0.05, alpha=0.28, double_sided=True),
        'window_glow': make_pbr_material('window_glow', '#ffe2a6', roughness=0.22, metallic=0.0, emissive_hex='#ffbc5e', emission_strength=2.1),
        'lamp_glow': make_pbr_material('lamp_glow', '#fff4d8', roughness=0.20, metallic=0.0, emissive_hex='#ffc56b', emission_strength=3.2),
        'clock_face': make_pbr_material('clock_face', '#f5efe2', roughness=0.35, metallic=0.0, emissive_hex='#ffe1a8', emission_strength=0.45),
        'lighthouse_red': make_pbr_material('lighthouse_red', '#a82d27', roughness=0.68, metallic=0.0),
        'lighthouse_white': make_pbr_material('lighthouse_white', '#f3eee4', roughness=0.72, metallic=0.0),
        'obs_dome_white': make_pbr_material('obs_dome_white', '#e5ebf0', roughness=0.42, metallic=0.18),
        'crossing_lamp_a': make_pbr_material('crossing_lamp_a', '#6b1414', roughness=0.22, metallic=0.0, emissive_hex='#ff2820', emission_strength=3.4),
        'crossing_lamp_b': make_pbr_material('crossing_lamp_b', '#6b1414', roughness=0.22, metallic=0.0, emissive_hex='#ff2820', emission_strength=0.1),
        'leather_brown': make_pbr_material('leather_brown', '#683b22', roughness=0.58, metallic=0.0),
        'leather_tan': make_pbr_material('leather_tan', '#a46b3b', roughness=0.60, metallic=0.0),
        'leather_burgundy': make_pbr_material('leather_burgundy', '#6e2829', roughness=0.56, metallic=0.0),
        'rock_granite': make_pbr_material('rock_granite', '#66707b', roughness=0.88, metallic=0.0),

        # Editorial Nordic Traveler apparel materials
        'skin_warm': make_pbr_material('skin_warm', '#e4bea4', roughness=0.74, metallic=0.0),
        'hair_dark': make_pbr_material('hair_dark', '#3a2b22', roughness=0.82, metallic=0.0),
        'coat_navy': make_pbr_material('coat_navy', '#26394c', roughness=0.88, metallic=0.0),
        'coat_burgundy': make_pbr_material('coat_burgundy', '#7e2f2b', roughness=0.88, metallic=0.0),
        'coat_forest': make_pbr_material('coat_forest', '#2e4c3f', roughness=0.88, metallic=0.0),
        'scarf_ochre': make_pbr_material('scarf_ochre', '#c98e3b', roughness=0.94, metallic=0.0),
        'scarf_cream': make_pbr_material('scarf_cream', '#ece2d0', roughness=0.94, metallic=0.0),
        'scarf_rust': make_pbr_material('scarf_rust', '#a64933', roughness=0.94, metallic=0.0),
        'trousers_charcoal': make_pbr_material('trousers_charcoal', '#2c3138', roughness=0.86, metallic=0.0),
        'boots_leather': make_pbr_material('boots_leather', '#3a2417', roughness=0.55, metallic=0.0),

        # Modern Scandinavian Electric Crossover / Wagon (`nordic-car.glb`)
        'car_paint': make_pbr_material('car_paint', '#2c3d49', roughness=0.22, metallic=0.44),
        'car_chrome': make_pbr_material('car_chrome', '#c9d2da', roughness=0.20, metallic=0.88),
        'car_rubber': make_pbr_material('car_rubber', '#1b1e22', roughness=0.84, metallic=0.04),
        'car_interior': make_pbr_material('car_interior', '#24272c', roughness=0.86, metallic=0.0),
        'car_headlight': make_pbr_material('car_headlight', '#f4f8ff', roughness=0.10, metallic=0.06, emissive_hex='#fff0d0', emission_strength=4.4),
        'car_taillight': make_pbr_material('car_taillight', '#b31f1d', roughness=0.16, metallic=0.06, emissive_hex='#ff2e22', emission_strength=3.6),
        'car_amber': make_pbr_material('car_amber', '#df8c22', roughness=0.22, metallic=0.04, emissive_hex='#ff9a2a', emission_strength=1.4),

        # Contemporary Global Stations, Urban City Blocks, Marsh Reeds & Civil-Engineering Bridge
        'concrete_arch': make_pbr_material('concrete_arch', '#c9c6be', roughness=0.78, metallic=0.0),
        'limestone_warm': make_pbr_material('limestone_warm', '#cfc4b0', roughness=0.76, metallic=0.0),
        'brick_urban': make_pbr_material('brick_urban', '#7a483c', roughness=0.82, metallic=0.0),
        'steel_brushed': make_pbr_material('steel_brushed', '#9aa4ae', roughness=0.30, metallic=0.84),
        'cedar_warm': make_pbr_material('cedar_warm', '#a6764c', roughness=0.66, metallic=0.0),
        'glass_curtainwall': make_pbr_material('glass_curtainwall', '#25394a', roughness=0.12, metallic=0.22),
        'luggage_shell_a': make_pbr_material('luggage_shell_a', '#354858', roughness=0.34, metallic=0.18),
        'luggage_shell_b': make_pbr_material('luggage_shell_b', '#c6beb2', roughness=0.36, metallic=0.12),
        'luggage_duffel': make_pbr_material('luggage_duffel', '#3e4246', roughness=0.88, metallic=0.0),
        'reed_green': make_pbr_material('reed_green', '#495a33', roughness=0.80, metallic=0.0, double_sided=True),
        'reed_cattail': make_pbr_material('reed_cattail', '#4a2e1c', roughness=0.90, metallic=0.0),
    }


def _add_station_clock_node(root, mats, x=1.32, y=2.82, z=4.0, stem_len=1.02, rim_mat=None):
    """Double-sided contemporary railway analog clock inside `clock_node` (Swiss/Nordic legible bezel)."""
    iron = mats['iron_dark']
    rim = rim_mat or mats['steel_brushed']
    clock_node = make_group('clock_node', (x, y, z), parent=root)
    add_cylinder('cb_clk_stem', 0.022, stem_len, (0, stem_len * 0.5 + 0.14, 0), segments=8, material=iron, parent=clock_node)
    add_cylinder('cb_clk_body', 0.44, 0.15, (0, 0, 0), rot=(math.pi * 0.5, 0, 0), segments=24, material=iron, parent=clock_node, bevel=0.015)
    add_torus('cb_clk_rim_f', 0.43, 0.024, (0, 0, 0.075), rot=(math.pi * 0.5, 0, 0), major_seg=24, minor_seg=8, material=rim, parent=clock_node)
    add_torus('cb_clk_rim_b', 0.43, 0.024, (0, 0, -0.075), rot=(math.pi * 0.5, 0, 0), major_seg=24, minor_seg=8, material=rim, parent=clock_node)
    add_rounded_pane('keep_clock_face_f', 0.78, 0.78, corner_r=0.38, corner_seg=8, pos=(0, 0, 0.088), material=mats['clock_face'], parent=clock_node)
    add_rounded_pane('keep_clock_face_b', 0.78, 0.78, corner_r=0.38, corner_seg=8, pos=(0, 0, -0.088), rot=(0, math.pi, 0), material=mats['clock_face'], parent=clock_node)
    return clock_node


def _add_muntin_window(name_prefix, x, y, z, rot_y, width, height, mats, parent, shutters=False):
    """Recessed multi-pane Nordic muntin window with sill, header lintel, casings & 3D crossbars."""
    trim = mats['trim_white']
    glow = mats['window_glow']
    g = make_group(name_prefix, (x, y, z), parent=parent)
    g.rotation_euler = (0, 0, rot_y)  # Blender Z-up corresponds to glTF Y-up!
    # Wait: because make_group lives in Blender space, build directly in glTF coords via manual trig!
    # Remove empty and place directly in parent so merge_children_by_material merges cleanly!
    import bpy
    bpy.data.objects.remove(g)

    ca, sa = math.cos(rot_y), math.sin(rot_y)
    def xf(lx, ly, lz):
        return (x + lx * ca + lz * sa, y + ly, z - lx * sa + lz * ca)

    # Recessed glowing glass plane slightly set back inside casing
    add_box(f'{name_prefix}_gl', (width - 0.08, height - 0.08, 0.04), xf(0, 0, 0.01), (0, rot_y, 0), material=glow, parent=parent, bevel=0.0, smooth=False)
    # Outer white wooden casing frame
    add_rounded_frame(f'{name_prefix}_fr', inner_w=width - 0.14, inner_h=height - 0.14, frame_w=0.09, depth=0.12, corner_r=0.02, corner_seg=2, pos=xf(0, 0, 0.04), rot=(0, rot_y, 0), material=trim, parent=parent, bevel=0.008)
    # Projecting beveled sill & molded crown lintel
    add_box(f'{name_prefix}_sill', (width + 0.18, 0.085, 0.19), xf(0, -height * 0.5 - 0.03, 0.06), (0, rot_y, 0), material=trim, parent=parent, bevel=0.01)
    add_box(f'{name_prefix}_lintel', (width + 0.22, 0.10, 0.18), xf(0, height * 0.5 + 0.05, 0.06), (0, rot_y, 0), material=trim, parent=parent, bevel=0.012)
    # Crisp 3D cross muntin bars (2x3 panes)
    add_box(f'{name_prefix}_mv', (0.042, height - 0.14, 0.055), xf(0, 0, 0.045), (0, rot_y, 0), material=trim, parent=parent, bevel=0.004)
    for hy in (-height * 0.16, height * 0.18):
        add_box(f'{name_prefix}_mh_{hy:+.2f}', (width - 0.14, 0.04, 0.055), xf(0, hy, 0.045), (0, rot_y, 0), material=trim, parent=parent, bevel=0.004)
    if shutters:
        sh_w = width * 0.44
        for s in (-1, 1):
            add_box(f'{name_prefix}_sh_{s:+.0f}', (sh_w, height, 0.045), xf(s * (width * 0.5 + sh_w * 0.52), 0, 0.04), (0, rot_y, 0), material=mats['timber_dark'], parent=parent, bevel=0.008)


def _add_gabled_roof(name_prefix, width, depth, eave_y, ridge_h, overhang_x, overhang_z, mats, parent, ridge_axis='z', add_snow=True):
    """Build thick beveled dual-slope timber roof with exposed rafter tails, gable fills & sculpted snowdrift."""
    slate = mats['roof_slate']
    snow = mats['roof_snow']
    trim = mats['trim_white']
    timber = mats['timber_dark']
    wall = mats['wall_primary']

    if ridge_axis == 'z':
        half_span = width * 0.5 + overhang_x
        slope_ang = math.atan2(ridge_h, width * 0.5)
        slope_len = math.hypot(half_span, half_span * math.tan(slope_ang))
        drop_y = overhang_x * math.tan(slope_ang)
        full_z = depth + overhang_z * 2.0
        mid_x = half_span * 0.5
        mid_y = eave_y - drop_y + (ridge_h + drop_y) * 0.5 + 0.08

        for s, tag in ((1, 'l'), (-1, 'r')):
            add_box(f'{name_prefix}_sl_{tag}', (slope_len, 0.18, full_z), (s * mid_x, mid_y, 0), (0, 0, -s * slope_ang), material=slate, parent=parent, bevel=0.02)
            if add_snow:
                add_box(f'{name_prefix}_sn_{tag}', (slope_len + 0.06, 0.24, full_z + 0.06), (s * mid_x, mid_y + 0.15, 0), (0, 0, -s * slope_ang), material=snow, parent=parent, bevel=0.07, bevel_segments=2)
            # Exposed decorative rafter tails under eaves
            n_raf = max(4, int(full_z / 1.35))
            for ri in range(n_raf):
                rz = ((ri / max(1, n_raf - 1)) - 0.5) * (full_z - 0.5)
                add_box(f'{name_prefix}_raf_{tag}_{ri}', (overhang_x + 0.15, 0.12, 0.09), (s * (width * 0.5 + overhang_x * 0.45), eave_y - drop_y * 0.65, rz), (0, 0, -s * slope_ang), material=timber, parent=parent, bevel=0.008)

        # Ridge beam & gable end triangles + white bargeboards
        add_box(f'{name_prefix}_ridge', (0.24, 0.22, full_z + 0.12), (0, eave_y + ridge_h + 0.10, 0), material=trim, parent=parent, bevel=0.02)
        for gz_s in (-1, 1):
            # Solid triangular gable wall fill
            bm = bmesh.new()
            hw = width * 0.5
            z0 = gz_s * (depth * 0.5 - 0.02)
            z1 = gz_s * (depth * 0.5 - 0.24)
            v0, v1, v2 = bm.verts.new((-hw, eave_y, z0)), bm.verts.new((hw, eave_y, z0)), bm.verts.new((0, eave_y + ridge_h, z0))
            v3, v4, v5 = bm.verts.new((-hw, eave_y, z1)), bm.verts.new((hw, eave_y, z1)), bm.verts.new((0, eave_y + ridge_h, z1))
            bm.faces.new((v0, v1, v2))
            bm.faces.new((v3, v5, v4))
            bm.faces.new((v0, v3, v4, v1))
            bm.faces.new((v1, v4, v5, v2))
            bm.faces.new((v2, v5, v3, v0))
            finalize_bmesh(f'{name_prefix}_gable_{gz_s:+.0f}', bm, wall, parent=parent, smooth=False)
            # Crisp white gable bargeboards
            bg_z = gz_s * (full_z * 0.5 - 0.04)
            for s in (-1, 1):
                add_box(f'{name_prefix}_barge_{gz_s:+.0f}_{s:+.0f}', (slope_len + 0.06, 0.22, 0.08), (s * mid_x, mid_y - 0.05, bg_z), (0, 0, -s * slope_ang), material=trim, parent=parent, bevel=0.01)


def build_station_house(out_dir):
    """
    Contemporary Scandinavian CLT / Larch-Timber & Warm-Glass Station Hall (`station-house.glb`,
    `nordic-timber` style for Zurich, Bergen, Banff, Kamchatka — platform entrance facing +X):
    Clean concrete/stone plinth (-2.8m plunge), warm vertical larch-timber cladding, floor-to-ceiling
    glulam-mullioned warm-lit waiting hall glazing, crisp gabled dark-zinc overhang & modern timber portico.
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationHouseRoot', (0, 0, 0))

    w, h, d = 7.6, 4.9, 17.6
    wall_base = 0.65
    eave_y = wall_base + h

    stone = mats['stone_ashlar']
    timber = mats['cedar_warm']
    timber_dk = mats['timber_dark']
    iron = mats['iron_dark']
    glow = mats['window_glow']
    slate = mats['roof_slate']
    snow = mats['roof_snow']

    # 1. Deep ground-hugging ashlar/concrete plinth (-2.6m plunge)
    add_box('sh_plinth', (w + 0.36, 3.25, d + 0.36), (0, -0.98, 0), material=stone, parent=root, bevel=0.04)

    # 2. Clean CLT warm-timber main hall + vertical architectural larch slats
    add_box('sh_walls', (w, h, d), (0, wall_base + h * 0.5, 0), material=mats['wall_primary'], parent=root, bevel=0.02)
    for k in range(18):
        sz = -8.2 + k * 0.96
        add_box(f'sh_batten_p_{k}', (0.06, h - 0.2, 0.08), (w * 0.5 + 0.02, wall_base + h * 0.5, sz), material=timber, parent=root, bevel=0.006)
        add_box(f'sh_batten_b_{k}', (0.06, h - 0.2, 0.08), (-w * 0.5 - 0.02, wall_base + h * 0.5, sz), material=timber, parent=root, bevel=0.006)

    # 3. Clean cantilevered Scandinavian gabled dark-zinc roof + glulam underside rafters + snow cap
    _add_gabled_roof('sh_roof', w, d, eave_y, ridge_h=2.85, overhang_x=1.05, overhang_z=0.90, mats=mats, parent=root, ridge_axis='z', add_snow=True)

    # 4. Generous floor-to-ceiling Scandinavian warm-lit glass bays framed in dark anodized aluminum
    for wz in (-6.0, -3.2, 3.2, 6.0):
        for sx in (1, -1):
            wx = sx * (w * 0.5 + 0.04)
            add_box(f'sh_gl_{sx:+.0f}_{wz:+.1f}', (0.05, 3.20, 2.05), (wx, wall_base + 2.05, wz), material=glow, parent=root, bevel=0.0)
            add_rounded_frame(f'sh_fr_{sx:+.0f}_{wz:+.1f}', inner_w=2.00, inner_h=3.14, frame_w=0.08, depth=0.14, corner_r=0.02, corner_seg=2, pos=(wx, wall_base + 2.05, wz), rot=(0, math.pi * 0.5, 0), material=iron, parent=root, bevel=0.008)
            add_box(f'sh_mull_{sx:+.0f}_{wz:+.1f}', (0.10, 3.18, 0.05), (wx + sx * 0.03, wall_base + 2.05, wz), material=iron, parent=root)

    # Gable end modern vertical clerestory glazing
    for gz_s in (-1, 1):
        add_box(f'sh_gable_gl_{gz_s:+.0f}', (3.4, 3.0, 0.06), (0, wall_base + 2.2, gz_s * (d * 0.5 + 0.03)), material=glow, parent=root)
        add_rounded_frame(f'sh_gable_fr_{gz_s:+.0f}', inner_w=3.34, inner_h=2.94, frame_w=0.09, depth=0.14, corner_r=0.02, corner_seg=2, pos=(0, wall_base + 2.2, gz_s * (d * 0.5 + 0.04)), material=iron, parent=root)

    # 5. Clean Contemporary Glulam Timber & Glass Entrance Portico (+X platform side)
    px0 = w * 0.5
    add_box('porch_steps', (2.3, 0.68, 4.8), (px0 + 1.05, 0.34, 0), material=stone, parent=root, bevel=0.03)
    add_box('door_glass_wall', (0.08, 3.35, 3.6), (px0 + 0.06, wall_base + 1.72, 0), material=glow, parent=root)
    add_rounded_frame('door_frame', inner_w=3.52, inner_h=3.28, frame_w=0.09, depth=0.14, corner_r=0.02, corner_seg=2, pos=(px0 + 0.08, wall_base + 1.72, 0), rot=(0, math.pi * 0.5, 0), material=iron, parent=root)
    for pz in (-2.05, 2.05):
        add_box(f'porch_glulam_{pz:+.2f}', (0.18, 3.35, 0.18), (px0 + 2.00, wall_base + 1.68, pz), material=timber, parent=root, bevel=0.01)
    add_box('porch_canopy', (2.45, 0.22, 4.9), (px0 + 1.15, wall_base + 3.42, 0), material=slate, parent=root, bevel=0.02)
    add_box('porch_canopy_snow', (2.50, 0.18, 4.95), (px0 + 1.15, wall_base + 3.60, 0), material=snow, parent=root, bevel=0.04)
    add_box('porch_linear_led', (0.14, 0.05, 3.4), (px0 + 1.45, wall_base + 3.29, 0), material=mats['lamp_glow'], parent=root)

    # Minimalist dark architectural flue stack (clean modern timber-stove exhaust)
    add_cylinder('sh_flue_stack', 0.24, 3.4, (1.35, eave_y + 2.1, 3.8), segments=14, material=iron, parent=root)

    export_glb(os.path.join(out_dir, 'stations', 'station-house.glb'))


def build_station_canopy_bay(out_dir):
    """
    Contemporary Scandinavian Glulam Timber & Glass Platform Canopy Bay (`station-canopy-bay.glb`,
    `nordic-timber` style): sculptural glulam V-columns, translucent skylight roof, crisp dark steel
    tie-rods, minimalist linear LED light bar & Swiss-Nordic double-sided station clock (`clock_node`).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationCanopyBayRoot', (0, 0, 0))

    timber = mats['timber_dark']
    cedar = mats['cedar_warm']
    stone = mats['stone_ashlar']
    iron = mats['iron_dark']
    slate = mats['roof_slate']
    snow = mats['roof_snow']
    glass = mats['glass_canopy']

    # 1. Clean concrete plinth + sculptural glulam V-column pair
    add_box('cb_plinth', (0.46, 0.36, 0.56), (0, 0.18, 0), material=stone, parent=root, bevel=0.025)
    add_box('cb_shoe', (0.34, 0.14, 0.44), (0, 0.42, 0), material=iron, parent=root, bevel=0.01)
    for s in (-1, 1):
        add_tube(f'cb_vpost_{s:+.0f}', [(0, 0.44, s * 0.12), (0, 3.72, s * 0.92)], radius=0.11, radial_segments=8, material=timber, parent=root)
    add_box('cb_beam', (5.45, 0.22, 0.22), (0.32, 3.78, 0), (0, 0, 0.07), material=timber, parent=root, bevel=0.012)
    for px, py in ((-1.85, 3.68), (0.0, 3.84), (2.25, 4.00)):
        add_box(f'cb_purlin_{px:+.2f}', (0.14, 0.16, 8.06), (px, py, 0), material=cedar, parent=root, bevel=0.008)

    # 2. Skylight glass + standing-seam zinc eaves + snow cap
    add_box('cb_glass', (2.35, 0.05, 8.04), (0.35, 3.96, 0), (0, 0, 0.07), material=glass, parent=root, bevel=0.0)
    add_box('cb_roof_f', (1.65, 0.13, 8.08), (2.15, 4.09, 0), (0, 0, 0.07), material=slate, parent=root, bevel=0.014)
    add_box('cb_roof_b', (1.75, 0.13, 8.08), (-1.55, 3.82, 0), (0, 0, 0.07), material=slate, parent=root, bevel=0.014)
    add_box('cb_snow_f', (1.68, 0.15, 8.10), (2.15, 4.21, 0), (0, 0, 0.07), material=snow, parent=root, bevel=0.05)
    add_box('cb_snow_b', (1.78, 0.15, 8.10), (-1.55, 3.94, 0), (0, 0, 0.07), material=snow, parent=root, bevel=0.05)
    add_box('cb_fascia', (0.10, 0.22, 8.08), (2.94, 4.08, 0), material=iron, parent=root, bevel=0.008)

    # 3. Clean architectural linear suspended pendant light bar + opal globe
    lx = 1.32
    for dz in (-1.2, 1.2):
        add_cylinder(f'cb_l_rod_{dz:+.1f}', 0.014, 0.62, (lx, 3.55, dz), segments=6, material=iron, parent=root)
    add_box('cb_l_bar_housing', (0.14, 0.08, 3.0), (lx, 3.22, 0), material=iron, parent=root, bevel=0.008)
    add_box('cb_l_bar_glow', (0.10, 0.05, 2.86), (lx, 3.17, 0), material=mats['lamp_glow'], parent=root, bevel=0.004)

    # 4. Crisp legible double-sided analog station clock (`clock_node`)
    _add_station_clock_node(root, mats, x=lx, y=2.82, z=4.0, stem_len=1.02, rim_mat=mats['steel_brushed'])

    export_glb(os.path.join(out_dir, 'stations', 'station-canopy-bay.glb'))


def build_station_european_stone(out_dir):
    """
    Restored Cut-Stone European Grand Concourse Hall (`station-european-stone.glb`,
    `european-grand` style for Edinburgh, Samarkand, Istanbul, Vienna):
    Ashlar limestone walls, classical pilasters, tall arched warm-lit concourse windows,
    central arched steel-and-glass vestibule portico & slate mansard roof.
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationEuropeanStoneRoot', (0, 0, 0))

    stone = mats['limestone_warm']
    ashlar = mats['stone_ashlar']
    iron = mats['iron_dark']
    slate = mats['roof_slate']
    snow = mats['roof_snow']
    glow = mats['window_glow']

    w, h, d = 8.0, 5.8, 18.4
    wall_base = 0.65
    eave_y = wall_base + h

    # Deep ashlar base plinth + main cut-stone concourse mass
    add_box('eu_plinth', (w + 0.45, 3.3, d + 0.45), (0, -0.98, 0), material=ashlar, parent=root, bevel=0.04)
    add_box('eu_walls', (w, h, d), (0, wall_base + h * 0.5, 0), material=stone, parent=root, bevel=0.03)
    # Stone stringcourse & classical dentil cornice parapet
    add_box('eu_belt', (w + 0.24, 0.22, d + 0.24), (0, wall_base + 1.25, 0), material=ashlar, parent=root, bevel=0.02)
    add_box('eu_cornice', (w + 0.48, 0.36, d + 0.48), (0, eave_y + 0.08, 0), material=ashlar, parent=root, bevel=0.03)
    add_box('eu_parapet', (w + 0.20, 0.55, d + 0.20), (0, eave_y + 0.50, 0), material=stone, parent=root, bevel=0.02)

    # Vertical cut-stone pilasters dividing the grand concourse bays
    for pz in (-8.4, -4.8, -1.8, 1.8, 4.8, 8.4):
        for sx in (-1, 1):
            add_box(f'eu_pil_{sx:+.0f}_{pz:+.1f}', (0.28, h, 0.46), (sx * (w * 0.5 + 0.05), wall_base + h * 0.5, pz), material=ashlar, parent=root, bevel=0.02)

    # Tall arched warm-lit concourse windows along +X and -X facades
    for wz in (-6.6, -3.3, 3.3, 6.6):
        for sx in (-1, 1):
            wx = sx * (w * 0.5 + 0.04)
            add_box(f'eu_win_g_{sx:+.0f}_{wz:+.1f}', (0.06, 3.45, 1.95), (wx, wall_base + 2.85, wz), material=glow, parent=root)
            add_rounded_frame(f'eu_win_f_{sx:+.0f}_{wz:+.1f}', inner_w=1.88, inner_h=3.40, frame_w=0.11, depth=0.16, corner_r=0.88, corner_seg=6, pos=(wx + sx * 0.03, wall_base + 2.85, wz), rot=(0, math.pi * 0.5, 0), material=iron, parent=root, bevel=0.008)
            add_box(f'eu_win_m_{sx:+.0f}_{wz:+.1f}', (0.10, 3.38, 0.05), (wx + sx * 0.05, wall_base + 2.85, wz), material=iron, parent=root)

    # Central grand arched entrance hall facing platform (+X)
    px0 = w * 0.5
    add_box('eu_steps', (2.5, 0.68, 4.6), (px0 + 1.15, 0.34, 0), material=ashlar, parent=root, bevel=0.03)
    add_box('eu_portal_glass', (0.08, 4.2, 3.1), (px0 + 0.06, wall_base + 2.15, 0), material=glow, parent=root)
    add_rounded_frame('eu_portal_arch', inner_w=3.0, inner_h=4.1, frame_w=0.16, depth=0.22, corner_r=1.35, corner_seg=7, pos=(px0 + 0.12, wall_base + 2.15, 0), rot=(0, math.pi * 0.5, 0), material=iron, parent=root, bevel=0.01)
    # Restored slate-and-steel hipped roof + roof snow cap
    add_box('eu_mansard', (w - 0.8, 1.95, d - 1.2), (0, eave_y + 1.45, 0), material=slate, parent=root, bevel=0.45, bevel_segments=2)
    add_box('eu_mansard_snow', (w - 1.2, 0.24, d - 1.6), (0, eave_y + 2.48, 0), material=snow, parent=root, bevel=0.08)

    export_glb(os.path.join(out_dir, 'stations', 'station-european-stone.glb'))


def build_canopy_european_arch(out_dir):
    """
    Soaring Dark-Steel & Vaulted Glass European Train Shed Bay (`canopy-european-arch.glb`,
    `european-grand` style): curved structural steel portal arch, translucent barrel-vaulted glass
    roof, suspended heritage-modern opal globe & crisp analog railway clock (`clock_node`).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('CanopyEuropeanArchRoot', (0, 0, 0))

    iron = mats['iron_dark']
    stone = mats['stone_ashlar']
    glass = mats['glass_canopy']
    slate = mats['roof_slate']
    snow = mats['roof_snow']

    # Cast-iron fluted column on cut-stone plinth
    add_box('eu_cb_plinth', (0.50, 0.48, 0.50), (0, 0.24, 0), material=stone, parent=root, bevel=0.03)
    add_cylinder('eu_cb_col', 0.15, 3.55, (0, 2.22, 0), segments=14, material=iron, parent=root)
    add_cylinder('eu_cb_cap', 0.24, 0.18, (0, 3.92, 0), segments=14, material=iron, parent=root, bevel=0.015)

    # Vaulted dark-steel curved train-shed arch ribs (spanning -2.2m to +3.1m across platform)
    arch_pts = []
    for i in range(13):
        t = i / 12.0
        ax = -2.20 + t * 5.20
        ay = 3.95 + math.sin(t * math.pi) * 1.15
        arch_pts.append((ax, ay, 0.0))
    add_tube('eu_arch_rib', arch_pts, radius=0.105, radial_segments=8, material=iron, parent=root)
    # Lower horizontal steel tie-rod & vertical king tension rods
    add_cylinder('eu_tie_rod', 0.028, 5.10, (0.40, 3.96, 0), rot=(0, 0, math.pi * 0.5), segments=8, material=iron, parent=root)
    for tx in (-0.8, 0.4, 1.6):
        add_cylinder(f'eu_vert_rod_{tx:+.1f}', 0.022, 0.96, (tx, 4.46, 0), segments=6, material=iron, parent=root)

    # Curved barrel-vaulted glass roof panels + longitudinal steel purlins
    for i in range(6):
        t0 = i / 6.0
        t1 = (i + 1) / 6.0
        tm = (t0 + t1) * 0.5
        x0, x1 = -2.20 + t0 * 5.20, -2.20 + t1 * 5.20
        y0, y1 = 3.95 + math.sin(t0 * math.pi) * 1.15, 3.95 + math.sin(t1 * math.pi) * 1.15
        seg_w = math.hypot(x1 - x0, y1 - y0)
        ang = math.atan2(y1 - y0, x1 - x0)
        mat_p = glass if 1 <= i <= 4 else slate
        add_box(f'eu_vault_{i}', (seg_w + 0.04, 0.06, 8.06), ((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.06, 0), (0, 0, ang), material=mat_p, parent=root)
        if i in (0, 5):
            add_box(f'eu_vault_sn_{i}', (seg_w + 0.06, 0.12, 8.08), ((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.14, 0), (0, 0, ang), material=snow, parent=root, bevel=0.03)
    for tx, ty in ((-2.15, 3.96), (0.40, 5.08), (2.95, 3.96)):
        add_box(f'eu_purlin_{tx:+.2f}', (0.14, 0.16, 8.08), (tx, ty, 0), material=iron, parent=root, bevel=0.008)

    # Suspended heritage-modern opal globe pendant
    lx = 1.32
    add_cylinder('eu_l_stem', 0.020, 1.35, (lx, 3.85, 0), segments=8, material=iron, parent=root)
    add_sphere('eu_l_globe', 0.18, (lx, 3.08, 0), segments=14, rings=10, material=mats['lamp_glow'], parent=root)

    _add_station_clock_node(root, mats, x=lx, y=2.82, z=4.0, stem_len=1.55, rim_mat=mats['iron_dark'])

    export_glb(os.path.join(out_dir, 'stations', 'canopy-european-arch.glb'))


def build_station_metro_terminal(out_dir):
    """
    Contemporary Limestone & Curtainwall Metropolitan Terminal Hall (`station-metro-terminal.glb`,
    `metropolitan-artdeco` style for New York Hudson Central):
    Soaring vertical limestone piers framing recessed warm-lit curtainwall atrium glass, stepped
    contemporary metropolitan setback parapet & clean steel entrance canopy.
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationMetroTerminalRoot', (0, 0, 0))

    lime = mats['limestone_warm']
    stone_dk = mats['stone_dark']
    iron = mats['iron_dark']
    curtain = mats['glass_curtainwall']
    glow = mats['window_glow']
    snow = mats['roof_snow']

    w, h, d = 8.4, 7.6, 18.8
    wall_base = 0.65

    add_box('mt_plinth', (w + 0.5, 3.3, d + 0.5), (0, -0.98, 0), material=stone_dk, parent=root, bevel=0.04)
    add_box('mt_core', (w, h, d), (0, wall_base + h * 0.5, 0), material=lime, parent=root, bevel=0.03)
    # Recessed curtainwall atrium glass facade + warm interior glow strip
    for sx in (-1, 1):
        add_box(f'mt_curtain_{sx:+.0f}', (0.08, h - 1.2, d - 2.6), (sx * (w * 0.5 + 0.02), wall_base + h * 0.5, 0), material=curtain, parent=root)
        for wy in (wall_base + 2.0, wall_base + 4.8):
            add_box(f'mt_glow_{sx:+.0f}_{wy:.1f}', (0.10, 1.85, d - 3.2), (sx * (w * 0.5 + 0.04), wy, 0), material=glow, parent=root)
        # Tall vertical limestone & dark-steel architectural piers (clean modern metropolitan rhythm)
        for pz in (-8.4, -5.6, -2.8, 0.0, 2.8, 5.6, 8.4):
            add_box(f'mt_pier_{sx:+.0f}_{pz:+.1f}', (0.38, h + 0.45, 0.68), (sx * (w * 0.5 + 0.14), wall_base + h * 0.5 + 0.2, pz), material=lime, parent=root, bevel=0.025)
        add_box(f'mt_spandrel_{sx:+.0f}', (0.28, 0.55, d + 0.15), (sx * (w * 0.5 + 0.08), wall_base + 3.45, 0), material=iron, parent=root, bevel=0.015)

    # Stepped contemporary architectural setback penthouse & roof cap
    add_box('mt_parapet', (w + 0.45, 0.48, d + 0.45), (0, wall_base + h + 0.22, 0), material=stone_dk, parent=root, bevel=0.025)
    add_box('mt_setback', (w - 2.2, 2.1, d - 4.4), (0, wall_base + h + 1.45, 0), material=lime, parent=root, bevel=0.03)
    add_box('mt_setback_glow', (w - 2.0, 0.95, d - 5.2), (0, wall_base + h + 1.50, 0), material=glow, parent=root)
    add_box('mt_roof_snow', (w - 2.0, 0.18, d - 4.2), (0, wall_base + h + 2.58, 0), material=snow, parent=root, bevel=0.04)

    # Broad steel-and-glass cantilevered concourse entry marquee (+X)
    px0 = w * 0.5
    add_box('mt_entry_steps', (2.4, 0.68, 5.6), (px0 + 1.15, 0.34, 0), material=stone_dk, parent=root, bevel=0.03)
    add_box('mt_marquee', (2.6, 0.26, 6.2), (px0 + 1.25, wall_base + 3.45, 0), material=iron, parent=root, bevel=0.02)
    add_box('mt_marquee_led', (0.18, 0.05, 5.4), (px0 + 1.65, wall_base + 3.30, 0), material=mats['lamp_glow'], parent=root)

    export_glb(os.path.join(out_dir, 'stations', 'station-metro-terminal.glb'))


def build_canopy_metro_modern(out_dir):
    """
    Broad Architectural Steel-and-Glass Cantilevered Metropolitan Canopy Bay (`canopy-metro-modern.glb`,
    `metropolitan-artdeco` style): twin dark-steel H-columns, wide flat architectural box fascia,
    linear skylight deck, recessed warm LED light troughs & double-sided station clock (`clock_node`).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('CanopyMetroModernRoot', (0, 0, 0))

    iron = mats['iron_dark']
    steel = mats['steel_brushed']
    stone = mats['stone_dark']
    glass = mats['glass_canopy']
    snow = mats['roof_snow']

    # Twin clean steel H-column uprights on dark granite plinth
    add_box('mt_cb_plinth', (0.56, 0.36, 0.68), (0, 0.18, 0), material=stone, parent=root, bevel=0.02)
    for sz in (-0.18, 0.18):
        add_box(f'mt_cb_col_{sz:+.2f}', (0.24, 3.65, 0.12), (0, 2.15, sz), material=iron, parent=root, bevel=0.01)
    add_box('mt_cb_girder', (5.75, 0.28, 0.26), (0.38, 3.96, 0), material=iron, parent=root, bevel=0.015)

    # Wide cantilevered crisp steel-and-glass flat canopy roof
    add_box('mt_cb_fascia_f', (0.16, 0.34, 8.08), (3.18, 4.02, 0), material=steel, parent=root, bevel=0.012)
    add_box('mt_cb_fascia_b', (0.16, 0.34, 8.08), (-2.42, 4.02, 0), material=steel, parent=root, bevel=0.012)
    add_box('mt_cb_deck_f', (1.85, 0.14, 8.06), (2.25, 4.10, 0), material=iron, parent=root, bevel=0.01)
    add_box('mt_cb_deck_b', (1.90, 0.14, 8.06), (-1.45, 4.10, 0), material=iron, parent=root, bevel=0.01)
    add_box('mt_cb_glass', (2.10, 0.06, 8.04), (0.40, 4.12, 0), material=glass, parent=root)
    add_box('mt_cb_snow_f', (1.80, 0.14, 8.04), (2.25, 4.24, 0), material=snow, parent=root, bevel=0.04)
    add_box('mt_cb_snow_b', (1.85, 0.14, 8.04), (-1.45, 4.24, 0), material=snow, parent=root, bevel=0.04)

    # Recessed architectural linear warm LED light strips
    lx = 1.32
    add_box('mt_cb_led_strip', (0.22, 0.06, 7.4), (lx, 3.98, 0), material=mats['lamp_glow'], parent=root)
    _add_station_clock_node(root, mats, x=lx, y=2.82, z=4.0, stem_len=1.08, rim_mat=steel)

    export_glb(os.path.join(out_dir, 'stations', 'canopy-metro-modern.glb'))


def build_station_eastasian_modern(out_dir):
    """
    Minimalist Japanese / East-Asian Steel-and-Cedar Architectural Station (`station-eastasian-modern.glb`,
    `east-asian-modern` style for Sapporo Kita-Terminal, Lanzhou Hub — Kengo Kuma / modern JR Hokkaido aesthetic):
    Clean light architectural concrete base, crisp deep cantilevered flat roof with warm cedar slat soffit,
    vertical cedar architectural louver screens, and luminous floor-to-ceiling transit concourse glazing!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationEastAsianModernRoot', (0, 0, 0))

    conc = mats['concrete_arch']
    cedar = mats['cedar_warm']
    iron = mats['iron_dark']
    slate = mats['roof_slate']
    snow = mats['roof_snow']
    glow = mats['window_glow']

    w, h, d = 7.8, 5.2, 18.0
    wall_base = 0.65

    add_box('ea_plinth', (w + 0.4, 3.3, d + 0.4), (0, -0.98, 0), material=conc, parent=root, bevel=0.03)
    add_box('ea_hall', (w, h, d), (0, wall_base + h * 0.5, 0), material=conc, parent=root, bevel=0.02)

    # Luminous glass concourse + warm vertical cedar architectural screen fins along +X and -X
    for sx in (-1, 1):
        add_box(f'ea_glass_{sx:+.0f}', (0.08, 3.85, d - 2.0), (sx * (w * 0.5 + 0.03), wall_base + 2.25, 0), material=glow, parent=root)
        for k in range(22):
            sz = -8.2 + k * 0.78
            # Leave open central entry span on platform side (+X)
            if sx > 0 and abs(sz) < 2.2:
                continue
            add_box(f'ea_louver_{sx:+.0f}_{k}', (0.16, 4.1, 0.075), (sx * (w * 0.5 + 0.14), wall_base + 2.35, sz), material=cedar, parent=root, bevel=0.008)

    # Crisp wide cantilevered flat horizontal steel-and-cedar eaves roof (iconic Japanese station silhouette!)
    add_box('ea_roof_soffit', (w + 3.4, 0.16, d + 2.8), (0.55, wall_base + h + 0.08, 0), material=cedar, parent=root, bevel=0.015)
    add_box('ea_roof_cap', (w + 3.6, 0.24, d + 3.0), (0.55, wall_base + h + 0.26, 0), material=slate, parent=root, bevel=0.02)
    add_box('ea_roof_snow', (w + 3.4, 0.20, d + 2.8), (0.55, wall_base + h + 0.46, 0), material=snow, parent=root, bevel=0.06)
    # Minimalist steel roof columns supporting the wide platform-side eave overhang
    for cz in (-7.2, -2.8, 2.8, 7.2):
        add_cylinder(f'ea_col_{cz:+.1f}', 0.095, h, (w * 0.5 + 1.85, wall_base + h * 0.5, cz), segments=12, material=iron, parent=root)

    # Warm illuminated vertical Japanese transit entrance totems flanking the central vestibule
    for tz in (-2.4, 2.4):
        add_box(f'ea_totem_frame_{tz:+.1f}', (0.28, 3.1, 0.34), (w * 0.5 + 1.35, wall_base + 1.55, tz), material=iron, parent=root, bevel=0.012)
        add_box(f'ea_totem_glow_{tz:+.1f}', (0.31, 2.3, 0.20), (w * 0.5 + 1.35, wall_base + 1.72, tz), material=mats['lamp_glow'], parent=root)

    export_glb(os.path.join(out_dir, 'stations', 'station-eastasian-modern.glb'))


def build_canopy_eastasian(out_dir):
    """
    Minimalist East-Asian Cantilevered Timber-Slat Platform Canopy (`canopy-eastasian.glb`,
    `east-asian-modern` style): slender dark-steel column, ultra-thin cantilevered steel roof with
    warm horizontal cedar slat soffit, warm vertical station light totem & crisp clock (`clock_node`).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('CanopyEastAsianRoot', (0, 0, 0))

    iron = mats['iron_dark']
    cedar = mats['cedar_warm']
    conc = mats['concrete_arch']
    slate = mats['roof_slate']
    snow = mats['roof_snow']

    # Slender minimalist cylindrical steel column + clean base collar
    add_cylinder('ea_cb_base', 0.22, 0.22, (0, 0.11, 0), segments=14, material=conc, parent=root)
    add_cylinder('ea_cb_post', 0.125, 3.72, (0, 2.02, 0), segments=14, material=iron, parent=root)
    add_box('ea_cb_arm', (5.5, 0.16, 0.22), (0.35, 3.88, 0), material=iron, parent=root, bevel=0.01)

    # Cantilevered crisp dark roof deck + warm cedar slat underside soffit
    add_box('ea_cb_roof', (5.7, 0.14, 8.08), (0.35, 4.04, 0), material=slate, parent=root, bevel=0.012)
    add_box('ea_cb_snow', (5.6, 0.16, 8.06), (0.35, 4.18, 0), material=snow, parent=root, bevel=0.04)
    for sx in (-1.9, -1.1, -0.3, 0.5, 1.3, 2.1):
        add_box(f'ea_cb_slat_{sx:+.1f}', (0.28, 0.06, 8.04), (sx, 3.92, 0), material=cedar, parent=root, bevel=0.005)

    # Warm vertical architectural light totem mounted beside column + flush linear ceiling LED
    add_box('ea_cb_totem_post', (0.20, 2.55, 0.22), (-0.42, 1.32, 0.45), material=iron, parent=root, bevel=0.01)
    add_box('ea_cb_totem_glow', (0.22, 1.95, 0.12), (-0.42, 1.48, 0.45), material=mats['lamp_glow'], parent=root)

    lx = 1.32
    add_box('ea_cb_led', (0.14, 0.04, 6.8), (lx, 3.90, 0), material=mats['lamp_glow'], parent=root)
    _add_station_clock_node(root, mats, x=lx, y=2.82, z=4.0, stem_len=1.02, rim_mat=iron)

    export_glb(os.path.join(out_dir, 'stations', 'canopy-eastasian.glb'))


def build_station_arctic_modern(out_dir):
    """
    Grounded Contemporary Insulated Polar Transit Terminal (`station-arctic-modern.glb`,
    `arctic-modern` style for Bering Strait Terminal — Svalbard / Kiruna / Tromsø civil engineering):
    Reinforced concrete frost-heave stilts/plinth, brushed insulated brushed-steel & charred dark-timber
    wind-aerodynamic hall, recessed triple-glazed warm-amber panoramic windows & steep snow-shedding roof.
    NO futuristic domes or sci-fi neon!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationArcticModernRoot', (0, 0, 0))

    conc = mats['concrete_arch']
    steel = mats['steel_brushed']
    iron = mats['iron_dark']
    timber_dk = mats['timber_dark']
    cedar = mats['cedar_warm']
    glow = mats['window_glow']
    snow = mats['roof_snow']

    w, h, d = 7.8, 4.8, 17.8
    wall_base = 0.72

    # Heavy insulated concrete permafrost foundation plinth
    add_box('ar_plinth', (w + 0.5, 3.35, d + 0.5), (0, -0.95, 0), material=conc, parent=root, bevel=0.04)
    # Brushed insulated metal upper hull + warm charred-timber lower wind-cladding
    add_box('ar_walls_steel', (w, h, d), (0, wall_base + h * 0.5, 0), material=steel, parent=root, bevel=0.04)
    add_box('ar_walls_timber', (w + 0.12, 1.75, d + 0.12), (0, wall_base + 0.90, 0), material=timber_dk, parent=root, bevel=0.02)

    # Steep single-slope snow-shedding modern Nordic arctic metal roof
    add_box('ar_roof_deck', (w + 2.2, 0.32, d + 1.8), (0.35, wall_base + h + 0.55, 0), (0, 0, -0.18), material=iron, parent=root, bevel=0.03)
    add_box('ar_roof_soffit', (w + 2.0, 0.08, d + 1.6), (0.35, wall_base + h + 0.36, 0), (0, 0, -0.18), material=cedar, parent=root)
    add_box('ar_roof_snow', (w + 2.1, 0.26, d + 1.7), (0.35, wall_base + h + 0.80, 0), (0, 0, -0.18), material=snow, parent=root, bevel=0.06)

    # Recessed triple-glazed warm-amber thermal windows in heavy insulated dark-steel frames
    for wz in (-6.2, -3.1, 3.1, 6.2):
        for sx in (-1, 1):
            wx = sx * (w * 0.5 + 0.04)
            add_box(f'ar_win_g_{sx:+.0f}_{wz:+.1f}', (0.06, 1.85, 2.15), (wx, wall_base + 2.90, wz), material=glow, parent=root)
            add_rounded_frame(f'ar_win_f_{sx:+.0f}_{wz:+.1f}', inner_w=2.10, inner_h=1.80, frame_w=0.14, depth=0.22, corner_r=0.05, corner_seg=3, pos=(wx + sx * 0.04, wall_base + 2.90, wz), rot=(0, math.pi * 0.5, 0), material=iron, parent=root, bevel=0.01)

    # Sheltered insulated arctic vestibule airlock facing platform (+X)
    px0 = w * 0.5
    add_box('ar_vest_box', (2.1, 3.4, 4.4), (px0 + 1.0, wall_base + 1.70, 0), material=iron, parent=root, bevel=0.03)
    add_box('ar_vest_glass', (0.08, 2.5, 2.6), (px0 + 2.05, wall_base + 1.45, 0), material=glow, parent=root)
    add_box('ar_vest_led', (0.14, 0.08, 3.6), (px0 + 2.06, wall_base + 3.05, 0), material=mats['lamp_glow'], parent=root)

    export_glb(os.path.join(out_dir, 'stations', 'station-arctic-modern.glb'))


def build_canopy_arctic_modern(out_dir):
    """
    Insulated Brushed-Steel & Dark-Timber Polar Platform Canopy (`canopy-arctic-modern.glb`,
    `arctic-modern` style): angled wind-deflecting steel portal frames, cedar acoustic ceiling liner,
    protective glass windbreak back screen, warm-amber linear LED strip & clock (`clock_node`).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('CanopyArcticModernRoot', (0, 0, 0))

    iron = mats['iron_dark']
    steel = mats['steel_brushed']
    cedar = mats['cedar_warm']
    glass = mats['glass_canopy']
    snow = mats['roof_snow']

    # Angled heavy-duty steel snow-load portal frame column & windbreak screen on back edge (-X)
    add_box('ar_cb_plinth', (0.52, 0.38, 0.52), (0, 0.19, 0), material=iron, parent=root, bevel=0.025)
    add_box('ar_cb_col', (0.28, 3.62, 0.30), (0, 2.12, 0), material=steel, parent=root, bevel=0.015)
    add_box('ar_cb_windscreen_f', (0.08, 2.35, 7.6), (-0.85, 1.45, 0), material=glass, parent=root)
    add_box('ar_cb_windscreen_bar', (0.12, 0.14, 8.0), (-0.85, 2.65, 0), material=iron, parent=root)

    # Sloped aerodynamic insulated brushed-steel canopy roof + warm cedar interior soffit
    add_box('ar_cb_roof', (5.65, 0.20, 8.08), (0.35, 3.96, 0), (0, 0, 0.12), material=steel, parent=root, bevel=0.02)
    add_box('ar_cb_soffit', (5.40, 0.06, 8.02), (0.35, 3.84, 0), (0, 0, 0.12), material=cedar, parent=root)
    add_box('ar_cb_snow', (5.60, 0.22, 8.06), (0.35, 4.16, 0), (0, 0, 0.12), material=snow, parent=root, bevel=0.05)

    lx = 1.32
    add_box('ar_cb_led', (0.18, 0.05, 7.2), (lx, 3.90, 0), material=mats['lamp_glow'], parent=root)
    _add_station_clock_node(root, mats, x=lx, y=2.82, z=4.0, stem_len=1.02, rim_mat=steel)

    export_glb(os.path.join(out_dir, 'stations', 'canopy-arctic-modern.glb'))


def build_station_bench(out_dir):
    """Contemporary Scandinavian Oak-Slat & Matte-Black Steel Architectural Platform Bench (2.3m along Z)."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationBenchRoot', (0, 0, 0))

    iron = mats['iron_dark']
    wood = mats['cedar_warm']

    # 3 clean minimalist bent-flat-bar matte-black steel legs
    for bz in (-0.96, 0.0, 0.96):
        add_box(f'bn_leg_f_{bz:+.2f}', (0.045, 0.44, 0.055), (0.20, 0.22, bz), material=iron, parent=root, bevel=0.006)
        add_box(f'bn_leg_r_{bz:+.2f}', (0.045, 0.44, 0.055), (-0.20, 0.22, bz), material=iron, parent=root, bevel=0.006)
        add_box(f'bn_tie_{bz:+.2f}', (0.46, 0.042, 0.055), (0.0, 0.42, bz), material=iron, parent=root, bevel=0.005)
        add_box(f'bn_back_up_{bz:+.2f}', (0.042, 0.48, 0.050), (-0.25, 0.66, bz), (0, 0, 0.20), material=iron, parent=root, bevel=0.005)

    # Clean thick Scandinavian oak architectural bench slats
    for si, sx in enumerate((0.20, 0.09, -0.02, -0.13)):
        add_box(f'bn_seat_{si}', (0.088, 0.036, 2.32), (sx, 0.46, 0), material=wood, parent=root, bevel=0.006)
    for bi, (bx, by) in enumerate(((-0.24, 0.64), (-0.27, 0.78), (-0.30, 0.91))):
        add_box(f'bn_back_{bi}', (0.034, 0.098, 2.32), (bx, by, 0), (0, 0, 0.20), material=wood, parent=root, bevel=0.006)

    export_glb(os.path.join(out_dir, 'stations', 'station-bench.glb'))


def build_luggage_cart(out_dir):
    """Contemporary Sleek Rail / Airport Brushed-Steel Luggage Trolley with Modern Hardshell Carry-Ons & Duffel."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('LuggageCartRoot', (0, 0, 0))

    steel = mats['steel_brushed']
    iron = mats['iron_dark']
    rubber = mats['car_rubber']
    shell_a = mats['luggage_shell_a']
    shell_b = mats['luggage_shell_b']
    duffel = mats['luggage_duffel']

    # 4 smooth modern rubber-caster wheels
    for wz in (-0.50, 0.50):
        for wx in (-0.36, 0.36):
            add_cylinder(f'lc_wheel_{wx:+.2f}_{wz:+.2f}', 0.095, 0.045, (wx, 0.095, wz), rot=(0, 0, math.pi * 0.5), segments=16, material=rubber, parent=root)
            add_box(f'lc_fork_{wx:+.2f}_{wz:+.2f}', (0.06, 0.14, 0.06), (wx, 0.18, wz), material=iron, parent=root)

    # Sleek modern brushed-steel tubular flatbed frame + angled ergonomic push bar
    add_box('lc_deck', (0.78, 0.045, 1.36), (0, 0.24, 0), material=iron, parent=root, bevel=0.010)
    add_tube('lc_push_frame', [(-0.34, 0.26, -0.64), (-0.34, 0.98, -0.74), (-0.26, 1.04, -0.74), (0.26, 1.04, -0.74), (0.34, 0.98, -0.74), (0.34, 0.26, -0.64)], radius=0.018, radial_segments=8, material=steel, parent=root)
    add_tube('lc_front_bumper', [(-0.34, 0.26, 0.64), (-0.34, 0.54, 0.64), (0.34, 0.54, 0.64), (0.34, 0.26, 0.64)], radius=0.016, radial_segments=8, material=steel, parent=root)

    # Modern ribbed matte hardshell suitcases + minimalist charcoal weekender duffel
    add_box('hc_large', (0.54, 0.26, 0.72), (-0.02, 0.395, -0.14), (0, 0.06, 0), material=shell_a, parent=root, bevel=0.032, bevel_segments=2)
    add_box('hc_carryon', (0.44, 0.22, 0.56), (0.02, 0.635, -0.12), (0, -0.14, 0), material=shell_b, parent=root, bevel=0.028, bevel_segments=2)
    add_cylinder('hc_tele_hdl', 0.012, 0.18, (0.02, 0.635, 0.22), rot=(math.pi * 0.5, 0, 0), segments=8, material=steel, parent=root)
    add_cylinder('duffel_bag', 0.16, 0.52, (0.03, 0.42, 0.42), rot=(0, 0.15, math.pi * 0.5), segments=16, material=duffel, parent=root, bevel=0.03)

    export_glb(os.path.join(out_dir, 'stations', 'luggage-cart.glb'))


def build_sculpted_traveler(out_dir, filename, variant='a'):
    """
    Proportioned stylized Nordic editorial human traveler (~1.72m tall, facing +Z):
    Tailored winter wool overcoat with flared skirt & folded lapels, knit scarf with hanging tails,
    winter boots & trousers, sculpted head/shoulders/arms/gloves, distinctive hat, and leather luggage!
    ZERO peg-doll cones!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group(f'Traveler_{variant}', (0, 0, 0))

    if variant == 'a':
        coat_mat, scarf_mat, bag_mat = mats['coat_navy'], mats['scarf_ochre'], mats['leather_brown']
    elif variant == 'b':
        coat_mat, scarf_mat, bag_mat = mats['coat_burgundy'], mats['scarf_cream'], mats['leather_tan']
    else:
        coat_mat, scarf_mat, bag_mat = mats['coat_forest'], mats['scarf_rust'], mats['leather_burgundy']

    trousers = mats['trousers_charcoal']
    boots = mats['boots_leather']
    skin = mats['skin_warm']
    hair = mats['hair_dark']
    brass = mats['brass']

    # 1. Relaxed stance legs & winter boots (one foot slightly forward for natural life!)
    for side, z_off in ((-1, -0.02), (1, 0.05)):
        lx = side * 0.095
        add_tube(f'leg_{side:+.0f}', [(lx, 0.10, z_off), (lx * 1.02, 0.44, z_off * 0.5), (lx * 0.95, 0.78, 0.0)], radii=[0.052, 0.062, 0.072], radial_segments=12, material=trousers, parent=root)
        # Sculpted winter boot with toe box & heel
        add_cylinder(f'boot_shaft_{side:+.0f}', 0.056, 0.14, (lx, 0.09, z_off), segments=12, material=boots, parent=root)
        add_box(f'boot_foot_{side:+.0f}', (0.105, 0.078, 0.22), (lx, 0.042, z_off + 0.048), material=boots, parent=root, bevel=0.026, bevel_segments=2)

    # 2. Sculpted tailored wool overcoat (lofted oval cross-sections from flared hem -> belted waist -> broad shoulders!)
    coat_stations = []
    for y_val, rx, rz, z_c in (
        (0.48, 0.225, 0.175, -0.01),
        (0.70, 0.205, 0.155, 0.00),
        (0.94, 0.178, 0.132, 0.01),  # tailored waist pinch!
        (1.16, 0.215, 0.142, 0.01),  # chest fullness
        (1.33, 0.228, 0.125, 0.00),  # structured coat shoulders
        (1.40, 0.115, 0.098, 0.00),  # collar base
    ):
        ring = []
        for i in range(18):
            a = (i / 18.0) * math.tau
            ring.append((math.cos(a) * rx, y_val, z_c + math.sin(a) * rz))
        coat_stations.append(ring)
    add_loft('coat_torso', coat_stations, closed_ring=True, cap_start=True, cap_end=True, material=coat_mat, parent=root, smooth=True, smooth_angle_deg=180.0)

    # Tailored waist belt, folded coat lapels & double-breasted brass buttons
    add_torus('coat_belt', 0.165, 0.022, (0, 0.94, 0.01), rot=(0, 0, 0), major_seg=20, minor_seg=7, material=coat_mat, parent=root)
    add_box('belt_buckle', (0.055, 0.048, 0.024), (0, 0.94, 0.148), material=brass, parent=root, bevel=0.006)
    for s in (-1, 1):
        add_box(f'lapel_{s:+.0f}', (0.075, 0.22, 0.032), (s * 0.068, 1.24, 0.138), (0.14, -s * 0.25, s * 0.22), material=coat_mat, parent=root, bevel=0.01)
        for by in (0.98, 1.10):
            add_sphere(f'btn_{s:+.0f}_{by:.2f}', 0.014, (s * 0.048, by, 0.145), scale=(1, 1, 0.5), segments=8, rings=6, material=brass, parent=root)

    # 3. Cozy wrapped knit scarf + hanging front tail
    add_torus('scarf_ring', 0.108, 0.046, (0, 1.40, 0.01), major_seg=18, minor_seg=10, material=scarf_mat, parent=root)
    add_tube('scarf_tail', [(0.055, 1.38, 0.115), (0.068, 1.24, 0.152), (0.075, 1.08, 0.148)], radii=[0.042, 0.046, 0.038], radial_segments=8, material=scarf_mat, parent=root)

    # 4. Sculpted arms, coat sleeves & gloved hands
    if variant == 'a':
        # Right arm down holding belted suitcase; left arm slightly bent across coat
        add_tube('arm_r', [(0.21, 1.32, 0.0), (0.25, 1.05, 0.02), (0.26, 0.78, 0.04)], radii=[0.064, 0.054, 0.046], radial_segments=10, material=coat_mat, parent=root)
        add_sphere('hand_r', 0.044, (0.26, 0.74, 0.04), segments=10, rings=8, material=boots, parent=root)
        add_tube('arm_l', [(-0.21, 1.32, 0.0), (-0.24, 1.06, 0.03), (-0.16, 0.90, 0.12)], radii=[0.064, 0.054, 0.046], radial_segments=10, material=coat_mat, parent=root)
        add_sphere('hand_l', 0.042, (-0.14, 0.88, 0.13), segments=10, rings=8, material=boots, parent=root)
        # Belted leather suitcase resting cleanly at y = 0 right under hand_r!
        add_box('trav_case', (0.18, 0.44, 0.56), (0.31, 0.22, 0.05), material=bag_mat, parent=root, bevel=0.022, bevel_segments=2)
        add_torus('trav_case_hdl', 0.07, 0.014, (0.31, 0.45, 0.05), rot=(0, math.pi * 0.5, 0), major_seg=12, minor_seg=6, arc_start=0, arc_span=math.pi, material=brass, parent=root)
    elif variant == 'b':
        # Relaxed arms tucked lightly toward pockets + leather shoulder satchel strap & bag
        add_tube('arm_r', [(0.21, 1.32, 0.0), (0.24, 1.05, 0.02), (0.17, 0.88, 0.10)], radii=[0.062, 0.052, 0.044], radial_segments=10, material=coat_mat, parent=root)
        add_tube('arm_l', [(-0.21, 1.32, 0.0), (-0.24, 1.05, 0.02), (-0.17, 0.88, 0.10)], radii=[0.062, 0.052, 0.044], radial_segments=10, material=coat_mat, parent=root)
        add_tube('satchel_strap', [(-0.14, 1.36, 0.08), (0.04, 1.12, 0.155), (0.22, 0.84, 0.06)], radius=0.015, radial_segments=6, material=bag_mat, parent=root)
        add_box('satchel_bag', (0.12, 0.28, 0.34), (0.24, 0.78, -0.02), (0, 0.12, -0.10), material=bag_mat, parent=root, bevel=0.022, bevel_segments=2)
    else:
        # Holding warm coffee cup in left hand + resting leather duffle bag on platform beside feet!
        add_tube('arm_r', [(0.21, 1.32, 0.0), (0.25, 1.04, 0.0), (0.23, 0.82, 0.05)], radii=[0.064, 0.054, 0.046], radial_segments=10, material=coat_mat, parent=root)
        add_sphere('hand_r', 0.042, (0.23, 0.78, 0.05), segments=10, rings=8, material=boots, parent=root)
        add_tube('arm_l', [(-0.21, 1.32, 0.0), (-0.23, 1.08, 0.06), (-0.12, 1.14, 0.20)], radii=[0.064, 0.054, 0.046], radial_segments=10, material=coat_mat, parent=root)
        add_sphere('hand_l', 0.042, (-0.10, 1.14, 0.22), segments=10, rings=8, material=boots, parent=root)
        add_cylinder('trav_cup', 0.038, 0.11, (-0.09, 1.16, 0.24), radius_top=0.044, segments=12, material=mats['trim_white'], parent=root)
        add_cylinder('duffle_bag', 0.14, 0.48, (-0.34, 0.14, 0.04), rot=(math.pi * 0.5, 0.2, 0), segments=14, material=bag_mat, parent=root, bevel=0.025)

    # 5. Sculpted head, neck, hair silhouette & distinct Nordic winter hat!
    add_cylinder('neck', 0.055, 0.10, (0, 1.44, 0.01), segments=12, material=skin, parent=root)
    add_sphere('head', 0.112, (0, 1.56, 0.02), scale=(0.90, 1.08, 0.96), segments=16, rings=12, material=skin, parent=root)
    # Subtle stylized nose bridge & back hair volume
    add_sphere('nose', 0.022, (0, 1.545, 0.122), scale=(0.75, 1.1, 0.9), segments=8, rings=6, material=skin, parent=root)
    add_sphere('hair_back', 0.112, (0, 1.57, -0.008), scale=(0.94, 1.04, 0.94), segments=14, rings=10, material=hair, parent=root)

    if variant == 'a':
        # Knit wool beanie with folded ribbed cuff & pom-pom!
        add_sphere('beanie_crown', 0.118, (0, 1.615, 0.012), scale=(0.95, 0.92, 0.98), segments=16, rings=10, material=scarf_mat, parent=root)
        add_torus('beanie_cuff', 0.108, 0.026, (0, 1.605, 0.015), rot=(0.14, 0, 0), major_seg=18, minor_seg=8, material=scarf_mat, parent=root)
        add_sphere('beanie_pom', 0.036, (0, 1.735, -0.015), segments=10, rings=8, material=scarf_mat, parent=root)
    elif variant == 'b':
        # Classic Nordic wide-brimmed felt traveler hat with ribbon band!
        add_cylinder('hat_brim', 0.195, 0.016, (0, 1.635, 0.015), rot=(-0.10, 0, 0), segments=20, material=coat_mat, parent=root, bevel=0.006)
        add_cylinder('hat_crown', 0.112, 0.115, (0, 1.685, 0.010), radius_top=0.095, rot=(-0.10, 0, 0), segments=18, material=coat_mat, parent=root, bevel=0.022)
        add_torus('hat_ribbon', 0.112, 0.014, (0, 1.648, 0.014), rot=(-0.10, 0, 0), major_seg=18, minor_seg=6, material=scarf_mat, parent=root)
    else:
        # Warm knit winter cap with brim visor
        add_sphere('cap_crown', 0.116, (0, 1.615, 0.014), scale=(0.95, 0.84, 0.98), segments=16, rings=10, material=coat_mat, parent=root)
        add_box('cap_visor', (0.14, 0.018, 0.09), (0, 1.61, 0.115), (0.18, 0, 0), material=coat_mat, parent=root, bevel=0.007)

    export_glb(os.path.join(out_dir, 'stations', filename))


def build_chalet(out_dir, filename, variant='a'):
    """
    2 distinct Nordic/Alpine timber chalets:
      - chalet-a: cantilevered timber balcony with turned balusters, snow roof, glowing muntin windows & firewood stack
      - chalet-b: gabled roof dormer, warm ochre/slate cladding, stone chimney & shuttered windows
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group(f'Chalet_{variant}', (0, 0, 0))

    w, h, d = (6.4, 4.0, 9.6) if variant == 'a' else (7.0, 4.3, 10.4)
    wall_base = 0.65
    eave_y = wall_base + h

    # Deep stone plinth plunging -2.8m into mountain slopes (ZERO floating!)
    add_box('ch_plinth', (w + 0.36, 3.45, d + 0.36), (0, -1.08, 0), material=mats['stone_ashlar'], parent=root, bevel=0.04)
    add_box('ch_walls', (w, h, d), (0, wall_base + h * 0.5, 0), material=mats['wall_primary'], parent=root, bevel=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_box(f'ch_quoin_{sx:+.0f}_{sz:+.0f}', (0.22, h + 0.04, 0.22), (sx * (w * 0.5 - 0.03), wall_base + h * 0.5, sz * (d * 0.5 - 0.03)), material=mats['trim_white'], parent=root, bevel=0.01)

    _add_gabled_roof('ch_roof', w, d, eave_y, ridge_h=2.75 if variant == 'a' else 3.05, overhang_x=0.82, overhang_z=0.72, mats=mats, parent=root, ridge_axis='z', add_snow=True)

    # Recessed glowing muntin windows on sides & gables
    for wz in (-2.4, 2.4):
        _add_muntin_window(f'ch_wl_{wz:+.1f}', w * 0.5, wall_base + 2.15, wz, math.pi * 0.5, 1.12, 1.38, mats, root, shutters=(variant == 'b'))
        _add_muntin_window(f'ch_wr_{wz:+.1f}', -w * 0.5, wall_base + 2.15, wz, -math.pi * 0.5, 1.12, 1.38, mats, root, shutters=(variant == 'b'))
    for gz_s in (-1, 1):
        ry = 0.0 if gz_s > 0 else math.pi
        _add_muntin_window(f'ch_wg_lo_{gz_s:+.0f}', 0.0, wall_base + 2.05, gz_s * (d * 0.5), ry, 1.24, 1.38, mats, root)
        _add_muntin_window(f'ch_wg_hi_{gz_s:+.0f}', 0.0, eave_y + 1.05, gz_s * (d * 0.5), ry, 0.96, 1.08, mats, root)

    if variant == 'a':
        # Cantilevered timber Alpine balcony on +Z gable front with turned railing balusters
        bz = d * 0.5 + 0.65
        add_box('balc_deck', (w * 0.72, 0.14, 1.35), (0, eave_y - 0.12, bz), material=mats['timber_dark'], parent=root, bevel=0.015)
        add_box('balc_rail_f', (w * 0.72, 0.09, 0.09), (0, eave_y + 0.86, bz + 0.62), material=mats['timber_warm'], parent=root, bevel=0.01)
        for bx in (-w * 0.34, -w * 0.17, 0.0, w * 0.17, w * 0.34):
            add_box(f'balc_post_{bx:+.2f}', (0.09, 0.96, 0.09), (bx, eave_y + 0.38, bz + 0.62), material=mats['timber_warm'], parent=root, bevel=0.008)
            add_box(f'balc_corbel_{bx:+.2f}', (0.14, 0.22, 1.25), (bx, eave_y - 0.28, bz - 0.08), material=mats['timber_dark'], parent=root, bevel=0.01)
        # Stacked firewood pile sheltered under +X side eave
        for r in range(3):
            for c in range(5):
                add_cylinder(f'fw_{r}_{c}', 0.075, 0.52, (w * 0.5 + 0.30, wall_base + 0.08 + r * 0.13, -0.5 + c * 0.16), rot=(0, 0, math.pi * 0.5), segments=7, material=mats['timber_warm'], parent=root)
    else:
        # Gabled roof dormer facing +X + stone entryway awning
        add_box('dormer_box', (1.95, 1.45, 2.05), (w * 0.32, eave_y + 1.05, 0.0), material=mats['wall_primary'], parent=root, bevel=0.015)
        for s in (-1, 1):
            add_box(f'dormer_rf_{s:+.0f}', (2.35, 0.14, 1.45), (w * 0.36, eave_y + 1.98, s * 0.56), (s * 0.52, 0, 0), material=mats['roof_snow'], parent=root, bevel=0.04)
        _add_muntin_window('dormer_win', w * 0.32 + 0.98, eave_y + 1.08, 0.0, math.pi * 0.5, 0.95, 1.02, mats, root)

    # Masonry chimney
    add_box('ch_chim', (0.76, 2.6, 0.76), (-w * 0.22, eave_y + 2.1, -d * 0.18), material=mats['brick_chimney'], parent=root, bevel=0.02)
    add_box('ch_chim_cap', (0.92, 0.14, 0.92), (-w * 0.22, eave_y + 3.42, -d * 0.18), material=mats['stone_ashlar'], parent=root, bevel=0.015)

    export_glb(os.path.join(out_dir, 'world', filename))


def _add_jp_sliding_window(name_prefix, x, y, z, rot_y, width, height, mats, parent):
    """Modern Hokkaido aluminum-sash insulated sliding window (flush casing, deep sill, central mullion)."""
    trim = mats['trim_white']
    glow = mats['window_glow']
    ca, sa = math.cos(rot_y), math.sin(rot_y)

    def xf(lx, ly, lz):
        return (x + lx * ca + lz * sa, y + ly, z - lx * sa + lz * ca)

    # Recessed warm glazed pane
    add_box(f'{name_prefix}_gl', (width - 0.08, height - 0.08, 0.04), xf(0, 0, 0.015), (0, rot_y, 0), material=glow, parent=parent, bevel=0.0, smooth=False)
    # Crisp insulated white sash frame + projecting drip sill + head hood
    add_rounded_frame(f'{name_prefix}_fr', inner_w=width - 0.14, inner_h=height - 0.14, frame_w=0.08, depth=0.11, corner_r=0.012, corner_seg=1, pos=xf(0, 0, 0.045), rot=(0, rot_y, 0), material=trim, parent=parent, bevel=0.0)
    add_box(f'{name_prefix}_sill', (width + 0.12, 0.075, 0.17), xf(0, -height * 0.5 - 0.025, 0.065), (0, rot_y, 0), material=trim, parent=parent, bevel=0.008, bevel_segments=1, smooth=False)
    add_box(f'{name_prefix}_drip', (width + 0.14, 0.055, 0.13), xf(0, height * 0.5 + 0.03, 0.055), (0, rot_y, 0), material=mats['steel_painted'], parent=parent, bevel=0.0, smooth=False)
    # Vertical sliding-sash center bar (no alpine cross-muntins or shutters!)
    add_box(f'{name_prefix}_mv', (0.048, height - 0.14, 0.055), xf(0, 0, 0.048), (0, rot_y, 0), material=trim, parent=parent, bevel=0.0, smooth=False)


def build_hokkaido_house(out_dir, filename, variant='flat'):
    """
    Hokkaido detached vernacular house (Sapporo / Asahikawa / Abashiri suburbs & farmland):
      - Deep concrete plinth plunging -2.8m into terrain slopes (zero floating!)
      - Two-storey pale/blue siding box with horizontal drip band & corner flashing
      - Protruding enclosed winter porch vestibule (fujoshitsu / genkan) with steps, awning & porch lamp
      - Wall-mounted kerosene heater flue (FF stove exhaust) + steel exterior kerosene tank on legs
      - variant == 'flat': snow-holding flat box roof with raised steel parapet & recessed membrane deck
      - variant == 'gable': low-pitch standing-seam steel gable roof with seam ribs, snow-stop rails & true gable triangles
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group(f'HokkaidoHouse_{variant}', (0, 0, 0))

    conc = mats['concrete_arch']
    wall = mats['wall_primary']
    trim = mats['trim_white']
    steel = mats['steel_painted']
    slate = mats['roof_slate']
    roof_steel = mats['roof_steel']
    snow = mats['roof_snow']

    w, h, d = (7.6, 5.15, 9.2) if variant == 'flat' else (8.0, 5.05, 10.0)
    wall_base = 0.72
    eave_y = wall_base + h

    # 1. Deep reinforced-concrete plinth plunging -2.8m below y = 0 + water-table ledge
    add_box('hk_plinth', (w + 0.18, 3.52, d + 0.18), (0, -1.04, 0), material=conc, parent=root, bevel=0.03, bevel_segments=1, smooth=False)
    add_box('hk_plinth_cap', (w + 0.24, 0.08, d + 0.24), (0, wall_base - 0.02, 0), material=steel, parent=root, bevel=0.0, smooth=False)
    # Basement foundation vent grilles
    for sx in (-1, 1):
        for vz in (-d * 0.28, d * 0.28):
            add_box(f'hk_vent_{sx:+.0f}_{vz:+.1f}', (0.06, 0.16, 0.44), (sx * (w * 0.5 + 0.10), 0.36, vz), material=slate, parent=root, bevel=0.0, smooth=False)

    # 2. Main 2-storey insulated siding volume + horizontal floor drip band + crisp corner flashing
    add_box('hk_walls', (w, h, d), (0, wall_base + h * 0.5, 0), material=wall, parent=root, bevel=0.025, bevel_segments=1, smooth=False)
    add_box('hk_belt', (w + 0.10, 0.11, d + 0.10), (0, wall_base + 2.58, 0), material=trim, parent=root, bevel=0.0, smooth=False)
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_box(f'hk_corner_{sx:+.0f}_{sz:+.0f}', (0.14, h + 0.04, 0.14), (sx * (w * 0.5 - 0.01), wall_base + h * 0.5, sz * (d * 0.5 - 0.01)), material=steel, parent=root, bevel=0.0, smooth=False)

    # 3. Roof assembly
    if variant == 'flat':
        # Recessed flat snow-holding membrane roof + thick raised steel parapet coping on all 4 edges
        parapet_h = 0.56
        parapet_t = 0.26
        add_box('hk_roof_deck', (w - 0.16, 0.18, d - 0.16), (0, eave_y + 0.06, 0), material=slate, parent=root, bevel=0.0, smooth=False)
        for sx in (-1, 1):
            add_box(f'hk_para_x_{sx:+.0f}', (parapet_t, parapet_h, d + 0.20), (sx * (w * 0.5 + 0.01), eave_y + parapet_h * 0.5 - 0.04, 0), material=steel, parent=root, bevel=0.015, bevel_segments=1, smooth=False)
            add_box(f'hk_cope_x_{sx:+.0f}', (parapet_t + 0.10, 0.09, d + 0.30), (sx * (w * 0.5 + 0.01), eave_y + parapet_h - 0.02, 0), material=steel, parent=root, bevel=0.01, bevel_segments=1, smooth=False)
        for sz in (-1, 1):
            add_box(f'hk_para_z_{sz:+.0f}', (w + 0.20, parapet_h, parapet_t), (0, eave_y + parapet_h * 0.5 - 0.04, sz * (d * 0.5 + 0.01)), material=steel, parent=root, bevel=0.015, bevel_segments=1, smooth=False)
            add_box(f'hk_cope_z_{sz:+.0f}', (w + 0.30, 0.09, parapet_t + 0.10), (0, eave_y + parapet_h - 0.02, sz * (d * 0.5 + 0.01)), material=steel, parent=root, bevel=0.01, bevel_segments=1, smooth=False)
        # Beveled snow pack held neatly inside the parapet basin
        add_box('hk_roof_snow', (w - 0.32, 0.38, d - 0.32), (0, eave_y + 0.34, 0), material=snow, parent=root, bevel=0.08, bevel_segments=1)
        # Rainwater scupper / roof vent cowl
        add_cylinder('hk_roof_vent', 0.14, 0.42, (-w * 0.22, eave_y + 0.36, -d * 0.24), segments=8, material=steel, parent=root, bevel=0.0)
    else:
        # Low-pitch standing-seam steel gable roof (authentic Hokkaido sheet-metal silhouette!)
        overhang_x = 0.62
        overhang_z = 0.52
        rise = 1.38
        half_span = w * 0.5 + overhang_x
        slope_ang = math.atan2(rise, w * 0.5)
        slope_len = math.hypot(half_span, half_span * math.tan(slope_ang))
        drop_y = overhang_x * math.tan(slope_ang)
        full_z = d + overhang_z * 2.0
        mid_x = half_span * 0.5
        mid_y = eave_y - drop_y + (rise + drop_y) * 0.5 + 0.08

        for s, tag in ((1, 'l'), (-1, 'r')):
            # Main metal roof panel
            add_box(f'hk_roof_{tag}', (slope_len, 0.14, full_z), (s * mid_x, mid_y, 0), (0, 0, -s * slope_ang), material=roof_steel, parent=root, bevel=0.012, bevel_segments=1, smooth=False)
            # Crisp raised standing-seam ribs running ridge-to-eave
            for ri in range(-3, 4):
                rz = ri * (full_z / 7.2)
                add_box(f'hk_seam_{tag}_{ri:+d}', (slope_len - 0.08, 0.06, 0.05), (s * mid_x, mid_y + 0.085, rz), (0, 0, -s * slope_ang), material=roof_steel, parent=root, bevel=0.0, smooth=False)
            # Metal eave fascia + Hokkaido snow-stop guard rail (yukidome)
            eave_x = s * (half_span - 0.04)
            eave_edge_y = eave_y - drop_y + 0.02
            add_box(f'hk_fascia_{tag}', (0.08, 0.22, full_z + 0.04), (eave_x, eave_edge_y, 0), material=steel, parent=root, bevel=0.0, smooth=False)
            stop_x = s * (w * 0.5 + 0.12)
            stop_y = eave_y + 0.20
            add_box(f'hk_snowstop_{tag}', (0.06, 0.10, full_z - 0.36), (stop_x, stop_y, 0), (0, 0, -s * slope_ang), material=steel, parent=root, bevel=0.0, smooth=False)
            # Sculpted snow blanket resting neatly behind snow-stop rail
            add_box(f'hk_roof_snow_{tag}', (slope_len - 0.18, 0.20, full_z - 0.08), (s * mid_x * 0.96, mid_y + 0.16, 0), (0, 0, -s * slope_ang), material=snow, parent=root, bevel=0.06, bevel_segments=1)

        # Ridge cap
        add_box('hk_ridge', (0.28, 0.18, full_z + 0.08), (0, eave_y + rise + 0.14, 0), material=roof_steel, parent=root, bevel=0.012, bevel_segments=1, smooth=False)

        # Solid triangular gable end walls (true extruded prism, zero cylinder hack!) + gable vent louvres
        for gz_s in (-1, 1):
            bm = bmesh.new()
            hw = w * 0.5
            z0 = gz_s * (d * 0.5 - 0.02)
            z1 = gz_s * (d * 0.5 - 0.26)
            v0, v1, v2 = bm.verts.new((-hw, eave_y - 0.02, z0)), bm.verts.new((hw, eave_y - 0.02, z0)), bm.verts.new((0, eave_y + rise + 0.02, z0))
            v3, v4, v5 = bm.verts.new((-hw, eave_y - 0.02, z1)), bm.verts.new((hw, eave_y - 0.02, z1)), bm.verts.new((0, eave_y + rise + 0.02, z1))
            bm.faces.new((v0, v1, v2))
            bm.faces.new((v3, v5, v4))
            bm.faces.new((v0, v3, v4, v1))
            bm.faces.new((v1, v4, v5, v2))
            bm.faces.new((v2, v5, v3, v0))
            finalize_bmesh(f'hk_gable_{gz_s:+.0f}', bm, wall, parent=root, smooth=False)
            # Small horizontal gable attic vent
            add_box(f'hk_gvent_{gz_s:+.0f}', (0.72, 0.30, 0.06), (0, eave_y + rise * 0.50, gz_s * (d * 0.5 + 0.02)), material=steel, parent=root, bevel=0.0, smooth=False)

    # 4. Modern insulated aluminum-sash windows on all 4 elevations
    for sx in (-1, 1):
        ry = math.pi * 0.5 if sx > 0 else -math.pi * 0.5
        for wz in (-d * 0.26, d * 0.24):
            _add_jp_sliding_window(f'hk_w1_{sx:+.0f}_{wz:+.1f}', sx * (w * 0.5), wall_base + 1.48, wz, ry, 1.56, 1.18, mats, root)
            _add_jp_sliding_window(f'hk_w2_{sx:+.0f}_{wz:+.1f}', sx * (w * 0.5), wall_base + 3.82, wz, ry, 1.24, 1.02, mats, root)
    # Front (+Z) upper window (above/beside vestibule) & rear (-Z) windows
    _add_jp_sliding_window('hk_wf_hi', -w * 0.22, wall_base + 3.82, d * 0.5, 0.0, 1.52, 1.02, mats, root)
    _add_jp_sliding_window('hk_wf_lo', -w * 0.22, wall_base + 1.48, d * 0.5, 0.0, 1.62, 1.18, mats, root)
    for wx in (-w * 0.24, w * 0.24):
        _add_jp_sliding_window(f'hk_wb_hi_{wx:+.1f}', wx, wall_base + 3.82, -d * 0.5, math.pi, 1.28, 1.02, mats, root)
        _add_jp_sliding_window(f'hk_wb_lo_{wx:+.1f}', wx, wall_base + 1.48, -d * 0.5, math.pi, 1.38, 1.14, mats, root)

    # 5. Winter porch vestibule (fujoshitsu / genkan entry box) on +Z facade
    vx = w * 0.22
    vd = 1.62
    vw = 2.35
    vh = 2.52
    vz_c = d * 0.5 + vd * 0.5
    add_box('hk_vest_base', (vw + 0.14, 1.55, vd + 0.14), (vx, -0.05, vz_c), material=conc, parent=root, bevel=0.02, bevel_segments=1, smooth=False)
    add_box('hk_vest_step', (vw * 0.68, 0.34, 0.52), (vx, 0.17, d * 0.5 + vd + 0.30), material=conc, parent=root, bevel=0.015, bevel_segments=1, smooth=False)
    add_box('hk_vest_body', (vw, vh, vd), (vx, wall_base + vh * 0.5, vz_c), material=wall, parent=root, bevel=0.02, bevel_segments=1, smooth=False)
    # Recessed dark aluminum entry door + glazed sidelight
    add_box('hk_vest_door', (0.94, 2.02, 0.07), (vx - 0.22, wall_base + 1.04, d * 0.5 + vd + 0.02), material=slate, parent=root, bevel=0.0, smooth=False)
    add_box('hk_vest_handle', (0.04, 0.26, 0.07), (vx + 0.12, wall_base + 1.02, d * 0.5 + vd + 0.06), material=steel, parent=root, bevel=0.0, smooth=False)
    add_box('hk_vest_sidegl', (0.48, 1.72, 0.05), (vx + 0.64, wall_base + 1.14, d * 0.5 + vd + 0.015), material=mats['window_glow'], parent=root, bevel=0.0, smooth=False)
    # Overhanging flat steel vestibule canopy + snow pad + warm entry sconce
    add_box('hk_vest_canopy', (vw + 0.42, 0.14, vd + 0.48), (vx, wall_base + vh + 0.08, vz_c + 0.14), (0.04, 0, 0), material=steel, parent=root, bevel=0.012, bevel_segments=1, smooth=False)
    add_box('hk_vest_snow', (vw + 0.36, 0.14, vd + 0.40), (vx, wall_base + vh + 0.20, vz_c + 0.14), (0.04, 0, 0), material=snow, parent=root, bevel=0.04, bevel_segments=1)
    add_box('hk_vest_lamp', (0.20, 0.14, 0.14), (vx + 0.88, wall_base + 2.04, d * 0.5 + vd + 0.07), material=mats['lamp_glow'], parent=root, bevel=0.0, smooth=False)

    # 6. Signature Hokkaido winter equipment: FF kerosene heater flue + exterior steel oil tank on legs + downspout
    add_box('hk_flue_plate', (0.26, 0.26, 0.05), (-w * 0.34, wall_base + 2.15, d * 0.5 + 0.025), material=steel, parent=root, bevel=0.0, smooth=False)
    add_cylinder('hk_flue_pipe', 0.065, 0.46, (-w * 0.34, wall_base + 2.15, d * 0.5 + 0.24), rot=(math.pi * 0.5, 0, 0), segments=8, material=steel, parent=root, bevel=0.0)
    add_cylinder('hk_flue_hood', 0.105, 0.08, (-w * 0.34, wall_base + 2.15, d * 0.5 + 0.47), rot=(math.pi * 0.5, 0, 0), segments=8, material=steel, parent=root, bevel=0.0)

    # Exterior steel kerosene tank (`toyu tank`) on 4 legs along -X wall
    tx = -w * 0.5 - 0.56
    tz = -d * 0.12
    add_box('hk_tank_pad', (0.76, 0.90, 1.38), (tx, -0.35, tz), material=conc, parent=root, bevel=0.015, bevel_segments=1, smooth=False)
    add_box('hk_tank_body', (0.56, 1.08, 1.12), (tx, 1.38, tz), material=trim, parent=root, bevel=0.04, bevel_segments=1)
    add_box('hk_tank_roof', (0.62, 0.08, 1.18), (tx, 1.94, tz), material=steel, parent=root, bevel=0.0, smooth=False)
    for lx in (-0.22, 0.22):
        for lz in (-0.46, 0.46):
            add_box(f'hk_tank_leg_{lx:+.2f}_{lz:+.2f}', (0.055, 0.80, 0.055), (tx + lx, 0.46, tz + lz), material=steel, parent=root, bevel=0.0, smooth=False)

    # Vertical corner rainwater downspout
    add_cylinder('hk_downspout', 0.042, h + 0.12, (w * 0.5 + 0.08, wall_base + h * 0.5, -d * 0.5 + 0.08), segments=8, material=steel, parent=root)

    export_glb(os.path.join(out_dir, 'world', filename))


def build_nordic_car(out_dir):
    """
    Sculpted Vintage Nordic Country Station Wagon (`nordic-car.glb`, Volvo 240 / Saab estate silhouette):
    4.56m long (+Z front) x 1.76m wide x 1.56m tall, resting cleanly on y = 0.
    Includes beveled body shell, chrome beltline & grille, recessed cabin glass, snow-dusted roof cap,
    chrome & oak roof rack with vintage skis, 4 sculpted wheels, glowing warm twin headlights & red taillights!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('NordicCarRoot', (0, 0, 0))

    paint = mats['car_paint']
    chrome = mats['car_chrome']
    rubber = mats['car_rubber']
    interior = mats['car_interior']
    glass = mats['glass_clear']
    snow = mats['roof_snow']
    wood = mats['timber_warm']
    head_l = mats['car_headlight']
    tail_l = mats['car_taillight']
    amber = mats['car_amber']

    # 1. Underbody chassis & beveled main wagon body (y = 0.28 .. 0.94, z = -2.20 .. +2.24)
    add_box('car_underbody', (1.54, 0.16, 3.92), (0, 0.30, 0.0), material=rubber, parent=root, bevel=0.02)
    add_box('car_lower_hull', (1.74, 0.56, 4.38), (0, 0.64, 0.02), material=paint, parent=root, bevel=0.07, bevel_segments=3)
    # Sculpted subtly sloped bonnet / hood ridge (+Z nose)
    add_box('car_hood', (1.64, 0.14, 1.48), (0, 0.92, 1.44), (0.045, 0, 0), material=paint, parent=root, bevel=0.045, bevel_segments=2)
    # Rear shoulder deck / tailgate beltline
    add_box('car_belt_trim', (1.78, 0.045, 4.32), (0, 0.66, 0.02), material=rubber, parent=root, bevel=0.01)
    add_box('car_chrome_trim', (1.79, 0.022, 4.26), (0, 0.68, 0.02), material=chrome, parent=root, bevel=0.004)

    # 2. Classic boxy-beveled Nordic estate greenhouse (z = -2.02 .. +0.78, y = 0.90 .. 1.48)
    # Dark interior passenger core visible subtly behind recessed glass
    add_box('car_cabin_core', (1.36, 0.48, 2.38), (0, 1.16, -0.62), material=interior, parent=root, bevel=0.04)
    # Roof cap & subtle snow cushion on top of the estate roof!
    add_box('car_roof_metal', (1.46, 0.10, 2.48), (0, 1.44, -0.66), material=paint, parent=root, bevel=0.04, bevel_segments=2)
    add_box('car_roof_snow', (1.38, 0.095, 2.34), (0, 1.505, -0.66), material=snow, parent=root, bevel=0.042, bevel_segments=2)

    # Structural roof pillars (A, B, C, D estate pillars)
    pillar_specs = [
        # (z_top, z_bot, pitch_x, thick_z)
        (0.56, 0.84, 0.42, 0.075),   # sloped windshield A-pillar
        (-0.22, -0.22, 0.0, 0.085),  # B-pillar
        (-1.08, -1.08, 0.0, 0.090),  # C-pillar
        (-1.90, -2.04, -0.22, 0.11), # estate tailgate D-pillar
    ]
    for idx_p, (zt, zb, rx, tz) in enumerate(pillar_specs):
        zm = (zt + zb) * 0.5
        for sx in (-1, 1):
            add_box(f'car_pil_{idx_p}_{sx:+.0f}', (0.075, 0.56, tz), (sx * 0.71, 1.18, zm), (rx, 0, 0), material=paint, parent=root, bevel=0.014)

    # Recessed glass panes: windshield, rear estate window, side greenhouse windows
    add_box('car_windshield', (1.40, 0.54, 0.03), (0, 1.18, 0.69), (0.44, 0, 0), material=glass, parent=root, bevel=0.0)
    add_box('car_rear_glass', (1.36, 0.48, 0.03), (0, 1.19, -1.97), (-0.22, 0, 0), material=glass, parent=root, bevel=0.0)
    for sx in (-1, 1):
        add_box(f'car_side_gl_{sx:+.0f}', (0.03, 0.46, 2.42), (sx * 0.725, 1.18, -0.64), material=glass, parent=root, bevel=0.0)
        # Side chrome wing mirrors
        add_box(f'car_mir_arm_{sx:+.0f}', (0.12, 0.025, 0.035), (sx * 0.86, 0.96, 0.58), material=chrome, parent=root, bevel=0.005)
        add_box(f'car_mir_head_{sx:+.0f}', (0.11, 0.085, 0.055), (sx * 0.94, 0.99, 0.57), material=chrome, parent=root, bevel=0.016)

    # 3. Chrome & oak roof luggage rack + pair of vintage wooden alpine skis!
    rack_y = 1.56
    for sx in (-1, 1):
        add_tube(f'car_rack_rail_{sx:+.0f}', [(sx * 0.56, 1.48, 0.25), (sx * 0.56, rack_y, 0.16), (sx * 0.56, rack_y, -1.48), (sx * 0.56, 1.48, -1.58)], radius=0.018, radial_segments=8, material=chrome, parent=root)
        add_cylinder(f'car_rack_foot_{sx:+.0f}', 0.016, 0.10, (sx * 0.56, 1.52, -0.66), segments=8, material=chrome, parent=root)
    for rz in (0.04, -0.44, -0.92, -1.36):
        add_box(f'car_rack_slat_{rz:+.2f}', (1.12, 0.022, 0.068), (0, rack_y - 0.01, rz), material=wood, parent=root, bevel=0.005)
    # Pair of vintage wooden alpine skis strapped neatly on left side of roof rack
    for ox in (-0.28, -0.14):
        add_box(f'car_ski_{ox:+.2f}', (0.085, 0.018, 1.92), (ox, rack_y + 0.015, -0.68), material=mats['lighthouse_red'], parent=root, bevel=0.004)
        add_box(f'car_ski_tip_{ox:+.2f}', (0.082, 0.016, 0.18), (ox, rack_y + 0.045, 0.34), (-0.42, 0, 0), material=mats['lighthouse_red'], parent=root, bevel=0.004)

    # 4. Iconic Nordic front grille, wrap-around chrome/rubber bumpers, glowing headlights & crimson taillights!
    # Front chrome radiator grille + diagonal Nordic badge bar
    add_box('car_grille_frame', (0.86, 0.26, 0.06), (0, 0.68, 2.21), material=chrome, parent=root, bevel=0.012)
    add_box('car_grille_core', (0.78, 0.20, 0.065), (0, 0.68, 2.215), material=rubber, parent=root, bevel=0.005)
    add_box('car_grille_slash', (0.68, 0.026, 0.072), (0, 0.68, 2.22), (0, 0, -0.34), material=chrome, parent=root, bevel=0.004)

    # Twin warm glowing round/rectangular headlights + amber corner signal markers
    for sx in (-1, 1):
        add_box(f'car_hl_bezel_{sx:+.0f}', (0.28, 0.22, 0.08), (sx * 0.60, 0.68, 2.20), material=chrome, parent=root, bevel=0.015)
        add_cylinder(f'car_hl_lens_{sx:+.0f}', 0.095, 0.055, (sx * 0.60, 0.68, 2.23), rot=(math.pi * 0.5, 0, 0), segments=16, material=head_l, parent=root)
        add_box(f'car_turn_f_{sx:+.0f}', (0.11, 0.19, 0.11), (sx * 0.81, 0.68, 2.16), material=amber, parent=root, bevel=0.015)
        # Tall vertical Nordic estate crimson taillights + amber upper turn cap!
        add_box(f'car_tl_red_{sx:+.0f}', (0.15, 0.34, 0.09), (sx * 0.76, 0.68, -2.18), material=tail_l, parent=root, bevel=0.014)
        add_box(f'car_tl_amb_{sx:+.0f}', (0.15, 0.10, 0.09), (sx * 0.76, 0.88, -2.18), material=amber, parent=root, bevel=0.012)

    # Wrap-around heavy steel/rubber front & rear bumpers + license plates
    for sz_s, bz in ((1, 2.28), (-1, -2.26)):
        add_box(f'car_bump_chr_{sz_s:+.0f}', (1.82, 0.13, 0.14), (0, 0.43, bz), material=chrome, parent=root, bevel=0.024)
        add_box(f'car_bump_rub_{sz_s:+.0f}', (1.84, 0.075, 0.155), (0, 0.43, bz + sz_s * 0.012), material=rubber, parent=root, bevel=0.014)
        add_box(f'car_plate_{sz_s:+.0f}', (0.44, 0.11, 0.025), (0, 0.56 if sz_s < 0 else 0.44, bz + sz_s * 0.075 if sz_s > 0 else -2.19), material=mats['lighthouse_white'], parent=root, bevel=0.004)

    # 5. 4 Sculpted Wheels with rounded rubber tires & chrome dish hubcaps (radius = 0.33m, resting cleanly at y = 0)
    for wz in (1.32, -1.32):
        for sx in (-1, 1):
            wx = sx * 0.82
            add_cylinder(f'car_tire_{sx:+.0f}_{wz:+.2f}', 0.33, 0.22, (wx, 0.33, wz), rot=(0, 0, math.pi * 0.5), segments=20, material=rubber, parent=root, bevel=0.035, bevel_segments=2)
            add_cylinder(f'car_rim_{sx:+.0f}_{wz:+.2f}', 0.21, 0.24, (wx, 0.33, wz), rot=(0, 0, math.pi * 0.5), segments=18, material=chrome, parent=root, bevel=0.015)
            add_sphere(f'car_cap_{sx:+.0f}_{wz:+.2f}', 0.11, (wx + sx * 0.105, 0.33, wz), scale=(0.45, 1.0, 1.0), segments=14, rings=8, material=chrome, parent=root)

    export_glb(os.path.join(out_dir, 'world', 'nordic-car.glb'))


def build_boathouse(out_dir):
    """Fjord waterfront timber boathouse on wooden pilings + sculpted clinker rowboat tied alongside."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('BoathouseRoot', (0, 0, 0))

    # 1. Cross-braced wooden wharf pilings plunging -3.2m into fjord water + planked deck
    for px in (-2.8, -0.9, 0.9, 2.8):
        for pz in (-4.4, -1.5, 1.5, 4.4):
            add_cylinder(f'bh_pile_{px:+.1f}_{pz:+.1f}', 0.15, 4.4, (px, -1.35, pz), segments=8, material=mats['timber_dark'], parent=root)
    add_box('bh_deck', (6.4, 0.22, 9.6), (0, 0.86, 0), material=mats['timber_warm'], parent=root, bevel=0.02)

    # 2. Falu-red clapboard boathouse structure + overhanging gable roof
    w, h, d = 5.2, 3.4, 7.2
    add_box('bh_walls', (w, h, d), (0, 0.97 + h * 0.5, -0.5), material=mats['wall_primary'], parent=root, bevel=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_box(f'bh_q_{sx:+.0f}_{sz:+.0f}', (0.18, h, 0.18), (sx * (w * 0.5 - 0.02), 0.97 + h * 0.5, -0.5 + sz * (d * 0.5 - 0.02)), material=mats['trim_white'], parent=root, bevel=0.008)
    _add_gabled_roof('bh_roof', w, d, 0.97 + h, ridge_h=2.35, overhang_x=0.65, overhang_z=0.58, mats=mats, parent=root, ridge_axis='z', add_snow=False)
    # Wide boat-bay double doors facing +Z + warm side windows
    add_box('bh_doors', (2.6, 2.45, 0.14), (0, 2.20, 3.12), material=mats['timber_dark'], parent=root, bevel=0.015)
    _add_muntin_window('bh_win_l', w * 0.5, 2.75, -0.5, math.pi * 0.5, 1.10, 1.15, mats, root)
    _add_muntin_window('bh_win_r', -w * 0.5, 2.75, -0.5, -math.pi * 0.5, 1.10, 1.15, mats, root)
    _add_muntin_window('bh_win_loft', 0, 5.10, 3.10, 0.0, 0.95, 0.95, mats, root)

    # 3. Sculpted Clinker Wooden Rowboat floating beside wharf at (+4.6, 0.12, 1.2)
    bx, by, bz = 4.6, 0.12, 1.2
    boat_secs = []
    for z_loc, hw, hb, y_bot, y_top in (
        (-2.1, 0.04, 0.02, 0.25, 0.72),
        (-1.2, 0.62, 0.42, 0.02, 0.58),
        (0.0, 0.78, 0.56, 0.00, 0.54),
        (1.2, 0.64, 0.44, 0.02, 0.58),
        (2.1, 0.05, 0.02, 0.26, 0.74),
    ):
        boat_secs.append([
            (bx - hw, by + y_top, bz + z_loc),
            (bx - hb, by + y_bot + 0.12, bz + z_loc),
            (bx, by + y_bot, bz + z_loc),
            (bx + hb, by + y_bot + 0.12, bz + z_loc),
            (bx + hw, by + y_top, bz + z_loc),
        ])
    add_loft('rowboat_hull', boat_secs, closed_ring=False, cap_start=False, cap_end=False, material=mats['wall_cream'], parent=root, solidify=0.06, smooth=True, smooth_angle_deg=48.0)
    # Wooden bench thwarts & resting oars inside boat
    for tz in (-0.85, 0.0, 0.85):
        add_box(f'boat_thwart_{tz:+.2f}', (1.15, 0.05, 0.26), (bx, by + 0.36, bz + tz), material=mats['timber_warm'], parent=root, bevel=0.008)
    add_cylinder('boat_oar', 0.022, 2.2, (bx + 0.22, by + 0.46, bz), rot=(math.pi * 0.5, 0.14, 0), segments=8, material=mats['timber_warm'], parent=root)

    export_glb(os.path.join(out_dir, 'world', 'boathouse.glb'))


def build_lighthouse(out_dir):
    """Tapered red-and-white masonry coastal lighthouse (~23m) with corbeled gallery, Fresnel lens & copper cupola."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('LighthouseRoot', (0, 0, 0))

    # 1. Battered octagonal stone plinth plunging -2.6m + keeper entry porch
    add_cylinder('lh_plinth', 4.35, 5.2, (0, 0.1, 0), radius_top=3.55, segments=12, material=mats['stone_ashlar'], parent=root, bevel=0.06)
    add_box('lh_entry', (2.6, 3.1, 2.8), (0, 3.6, 3.2), material=mats['lighthouse_white'], parent=root, bevel=0.03)
    add_box('lh_entry_door', (1.15, 2.1, 0.16), (0, 3.15, 4.58), material=mats['timber_dark'], parent=root, bevel=0.015)
    add_box('lh_entry_roof', (2.9, 0.22, 3.1), (0, 5.25, 3.2), (0.14, 0, 0), material=mats['copper_patina'], parent=root, bevel=0.02)

    # 2. 5 crisp tapered alternating white & red masonry bands (y = 2.6 .. 18.6)
    for b in range(5):
        y0 = 2.6 + b * 3.2
        r_bot = 2.65 - b * 0.21
        r_top = 2.65 - (b + 1) * 0.21
        mat = mats['lighthouse_white'] if b % 2 == 0 else mats['lighthouse_red']
        add_cylinder(f'lh_band_{b}', r_bot, 3.22, (0, y0 + 1.6, 0), radius_top=r_top, segments=22, material=mat, parent=root, smooth=True, smooth_angle_deg=55.0)
        # Recessed spiral-stair porthole window
        ang = b * 1.35
        rm = (r_bot + r_top) * 0.5
        add_rounded_frame(f'lh_win_{b}', 0.42, 0.64, 0.07, 0.18, 0.08, 3, (math.sin(ang) * rm, y0 + 1.6, math.cos(ang) * rm), (0, ang, 0), material=mats['iron_dark'], parent=root)
        add_box(f'lh_wingl_{b}', (0.40, 0.62, 0.12), (math.sin(ang) * (rm - 0.02), y0 + 1.6, math.cos(ang) * (rm - 0.02)), (0, ang, 0), material=mats['window_glow'], parent=root, bevel=0.0)

    # 3. Corbeled stone watch gallery & wrought-iron railing stanchions (y = 18.6 .. 19.8)
    gal_prof = [(1.58, 18.3), (1.72, 18.55), (2.15, 18.80), (2.20, 19.02), (0.01, 19.02)]
    add_lathe('lh_gallery', gal_prof, segments=22, material=mats['stone_dark'], parent=root)
    add_torus('lh_rail_top', 2.08, 0.035, (0, 19.95, 0), major_seg=22, minor_seg=7, material=mats['iron_dark'], parent=root)
    add_torus('lh_rail_mid', 2.08, 0.025, (0, 19.48, 0), major_seg=22, minor_seg=7, material=mats['iron_dark'], parent=root)
    for i in range(12):
        a = (i / 12.0) * math.tau
        add_cylinder(f'lh_post_{i}', 0.028, 0.96, (math.cos(a) * 2.08, 19.48, math.sin(a) * 2.08), segments=6, material=mats['iron_dark'], parent=root)

    # 4. Recessed glass lantern room + glowing brass Fresnel optic lens + patinated copper cupola dome!
    add_cylinder('lh_lantern_base', 1.38, 0.65, (0, 19.34, 0), segments=18, material=mats['lighthouse_red'], parent=root)
    add_cylinder('lh_lantern_glass', 1.24, 1.95, (0, 20.62, 0), segments=18, cap_ends=False, material=mats['glass_clear'], parent=root)
    for i in range(8):
        a = (i / 8.0) * math.tau
        add_cylinder(f'lh_mull_{i}', 0.032, 2.02, (math.cos(a) * 1.28, 20.62, math.sin(a) * 1.28), segments=6, material=mats['iron_dark'], parent=root)
    # Glowing multi-ring Fresnel optic core inside glass
    add_lathe('lh_fresnel', [(0.45, 19.9), (0.72, 20.3), (0.76, 20.65), (0.68, 21.0), (0.38, 21.35)], segments=16, material=mats['lamp_glow'], parent=root)
    add_torus('lh_fresnel_brass', 0.78, 0.04, (0, 20.65, 0), major_seg=18, minor_seg=7, material=mats['brass'], parent=root)
    # Patinated copper cupola dome + lightning rod finial
    cup_prof = [(1.46, 21.58), (1.42, 21.72), (1.18, 22.25), (0.72, 22.85), (0.24, 23.22), (0.28, 23.42), (0.04, 23.62), (0.02, 24.35)]
    add_lathe('lh_cupola', cup_prof, segments=22, material=mats['copper_patina'], parent=root, smooth=True, smooth_angle_deg=55.0)

    export_glb(os.path.join(out_dir, 'world', 'lighthouse.glb'))


def build_observatory(out_dir):
    """Arctic ridge masonry observatory with slotted ribbed metal dome, telescope & glowing entry annex."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('ObservatoryRoot', (0, 0, 0))

    # 1. Heavy battered masonry drum plinth (-2.8m plunge) & cylindrical upper wall
    add_cylinder('obs_plinth', 6.8, 5.4, (0, 0.1, 0), radius_top=5.9, segments=22, material=mats['stone_ashlar'], parent=root, bevel=0.06)
    add_cylinder('obs_drum', 5.65, 3.0, (0, 4.2, 0), segments=24, material=mats['obs_dome_white'], parent=root)
    add_torus('obs_ring', 5.75, 0.18, (0, 5.68, 0), major_seg=26, minor_seg=8, material=mats['steel_painted'], parent=root)

    # 2. Ribbed metal observatory hemisphere dome with slotted shutter & brass telescope barrel!
    dome_prof = []
    for i in range(11):
        a = (i / 10.0) * math.pi * 0.5
        dome_prof.append((max(0.01, math.cos(a) * 5.55), 5.68 + math.sin(a) * 5.15))
    add_lathe('obs_dome', dome_prof, segments=26, material=mats['obs_dome_white'], parent=root, smooth=True, smooth_angle_deg=60.0)
    # Raised twin shutter tracks flanking the observation slit
    for sx in (-0.82, 0.82):
        pts = []
        for i in range(11):
            a = -0.1 + (i / 10.0) * (math.pi * 0.62)
            pts.append((sx, 5.68 + math.sin(a) * 5.26, math.cos(a) * 5.58))
        add_tube(f'obs_shutter_rib_{sx:+.2f}', pts, radius=0.14, radial_segments=8, material=mats['steel_painted'], parent=root)
    # Warm glowing interior observatory slit + brass telescope barrel aiming skyward
    add_box('obs_slit_glow', (1.28, 3.8, 0.8), (0, 8.6, 3.8), (-0.52, 0, 0), material=mats['lamp_glow'], parent=root, bevel=0.04)
    add_cylinder('obs_scope', 0.42, 4.2, (0, 9.2, 4.4), rot=(0.72, 0, 0), segments=16, material=mats['brass'], parent=root)

    # 3. Glowing masonry research entry annex
    add_box('obs_annex', (4.4, 3.6, 5.2), (5.8, 2.2, 0), material=mats['stone_ashlar'], parent=root, bevel=0.04)
    add_box('obs_annex_roof', (4.9, 0.36, 5.7), (5.8, 4.15, 0), material=mats['roof_snow'], parent=root, bevel=0.10)
    _add_muntin_window('obs_win_f', 5.8, 2.55, 2.62, 0.0, 1.45, 1.25, mats, root)
    _add_muntin_window('obs_win_b', 5.8, 2.55, -2.62, math.pi, 1.45, 1.25, mats, root)

    export_glb(os.path.join(out_dir, 'world', 'observatory.glb'))


def build_tunnel_portal(out_dir):
    """
    Sculpted cut-stone arched railway tunnel portal with a watertight curved arch headwall,
    continuous interlocking radial voussoirs, prominent keystone, stepped cornice parapet,
    deeply grounded battered wing buttresses & generous clearance (3.45m radius @ y=2.65m).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('TunnelPortalRoot', (0, 0, 0))

    stone = mats['stone_ashlar']
    snow = mats['roof_snow']

    arch_r = 3.36
    arch_cy = 2.40
    wall_half_w = 6.8
    wall_bot = -2.2
    wall_top = 8.05
    wall_depth = 2.15
    back_d = -1.85
    arch_segs = 24

    # 1. Single watertight extruded headwall around the smooth semicircular arch bore (zero box gaps!)
    # Scaled by (1.62, 1.14, 1.0) in WorldStructures.ts -> opening ±5.44 m wide x 6.57 m tall, tucked cleanly
    # inside the ±5.55 m x 6.80 m dark rock bore vault with back_d extending -1.85 m into the bore to seal curves.
    bm = bmesh.new()
    half_d = wall_depth * 0.5
    # Build outer rectangular boundary + semicircular arch opening as radial strip quads for clean topology.
    front_inner = []
    front_outer = []
    back_inner = []
    back_outer = []
    for i in range(arch_segs + 1):
        ang = (i / arch_segs) * math.pi  # 0 (+X) -> pi (-X)
        ix = math.cos(ang) * arch_r
        iy = arch_cy + math.sin(ang) * arch_r
        # Project ray from arch center to outer headwall rectangle (x in [-wall_half_w, wall_half_w], y <= wall_top).
        dx = math.cos(ang)
        dy = math.sin(ang)
        tx = (wall_half_w / abs(dx)) if abs(dx) > 1e-5 else 1e9
        ty = ((wall_top - arch_cy) / dy) if dy > 1e-5 else 1e9
        t_hit = min(tx, ty)
        ox = dx * t_hit
        oy = arch_cy + dy * t_hit
        front_inner.append(bm.verts.new((ix, iy, half_d)))
        front_outer.append(bm.verts.new((ox, oy, half_d)))
        back_inner.append(bm.verts.new((ix, iy, back_d)))
        back_outer.append(bm.verts.new((ox, oy, back_d)))

    for i in range(arch_segs):
        bm.faces.new((front_inner[i], front_outer[i], front_outer[i + 1], front_inner[i + 1]))
        bm.faces.new((back_inner[i + 1], back_outer[i + 1], back_outer[i], back_inner[i]))
        # Intrados (inner arch soffit lining)
        bm.faces.new((front_inner[i + 1], back_inner[i + 1], back_inner[i], front_inner[i]))
        # Outer rim
        bm.faces.new((front_outer[i], back_outer[i], back_outer[i + 1], front_outer[i + 1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finalize_bmesh('tp_headwall', bm, stone, parent=root, uv_mode='cubic', uv_scale=0.35, bevel=0.0, bevel_segments=1, smooth=False)

    # Lower solid piers continuing smoothly from arch springing line (y = arch_cy) deep into cut (y = wall_bot).
    pier_h = arch_cy - wall_bot
    pier_cy = wall_bot + pier_h * 0.5
    pier_w = wall_half_w - arch_r
    pier_d = half_d - back_d
    pier_cz = (half_d + back_d) * 0.5
    for s in (-1, 1):
        add_box(f'tp_pier_{s:+.0f}', (pier_w, pier_h, pier_d), (s * (arch_r + pier_w * 0.5), pier_cy, pier_cz), material=stone, parent=root, bevel=0.02, bevel_segments=1, uv_scale=0.35, smooth=False)
        # Deeply grounded flared wing buttresses anchoring cleanly into steep rock-cut slopes
        add_box(f'tp_wing_{s:+.0f}', (4.2, 7.6, 1.55), (s * 7.6, 1.6, 0.95), (0, -s * 0.32, 0), material=stone, parent=root, bevel=0.02, bevel_segments=1, uv_scale=0.35, smooth=False)
        add_box(f'tp_wing_cap_{s:+.0f}', (4.35, 0.30, 1.72), (s * 7.6, 5.45, 0.95), (0, -s * 0.32, 0), material=snow, parent=root, bevel=0.04, bevel_segments=1)

    # Stepped dressed ashlar cornice parapet + winter-only snow cap
    add_box('tp_cornice', (wall_half_w * 2.0 + 0.7, 0.48, pier_d + 0.42), (0, wall_top + 0.22, pier_cz), material=stone, parent=root, bevel=0.02, bevel_segments=1, uv_scale=0.35, smooth=False)
    add_box('tp_snow_top', (wall_half_w * 2.0 + 0.5, 0.42, pier_d + 0.25), (0, wall_top + 0.62, pier_cz), material=snow, parent=root, bevel=0.05, bevel_segments=1)

    # 2. Continuous interlocking radial arch ring proud of headwall front face (zero Z-fighting on intrados!) + sculpted keystone
    n_vous = 19
    vous_r = arch_r + 0.38
    arc_step = (math.pi * vous_r) / (n_vous - 1)
    for i in range(n_vous):
        t = i / (n_vous - 1)
        ang = t * math.pi  # 0 (+X) -> pi (-X)
        is_key = i == n_vous // 2
        r_here = vous_r + (0.09 if is_key else 0.0)
        vx = math.cos(ang) * r_here
        vy = arch_cy + math.sin(ang) * r_here
        rad_thick = 0.80 if is_key else 0.62
        tang_wide = arc_step * (1.28 if is_key else 1.18)
        front_v = half_d + (0.24 if is_key else 0.16)
        back_v = half_d - 0.08
        depth_v = front_v - back_v
        add_box(f'tp_vous_{i}', (rad_thick, tang_wide, depth_v), (vx, vy, (front_v + back_v) * 0.5), (0, 0, ang), material=stone, parent=root, bevel=0.015, bevel_segments=1, uv_scale=0.35, smooth=False)

    export_glb(os.path.join(out_dir, 'world', 'tunnel-portal.glb'))


def build_level_crossing(out_dir):
    """
    Detailed Nordic railway level crossing mast assembly:
    Concrete plinth, cast-iron relay box, St. Andrew's crossbuck, hooded twin red lamps
    (`crossing_lamp_a`, `crossing_lamp_b`), and articulated `gate_boom` Empty with counterweighted striped barrier!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('LevelCrossingRoot', (0, 0, 0))

    steel = mats['steel_painted']
    iron = mats['iron_dark']
    red = mats['lighthouse_red']
    white = mats['lighthouse_white']

    # 1. Concrete plinth, cast-iron relay cabinet & tapered steel signal mast
    add_box('lc_plinth', (0.72, 0.36, 0.72), (0, 0.14, 0), material=mats['stone_ashlar'], parent=root, bevel=0.03)
    add_box('lc_relay', (0.58, 0.95, 0.42), (-0.52, 0.56, 0), material=iron, parent=root, bevel=0.02)
    add_cylinder('lc_mast', 0.11, 4.15, (0, 2.15, 0), radius_top=0.085, segments=12, material=steel, parent=root)

    # 2. Classic red-bordered white St. Andrew's crossbuck (`X`) at y = 3.42
    for s in (-1, 1):
        add_box(f'lc_xb_r_{s:+.0f}', (1.28, 0.20, 0.045), (0, 3.42, 0.09), (0, 0, s * 0.65), material=red, parent=root, bevel=0.008)
        add_box(f'lc_xb_w_{s:+.0f}', (1.20, 0.13, 0.055), (0, 3.42, 0.10), (0, 0, s * 0.65), material=white, parent=root, bevel=0.005)

    # 3. Hooded twin alternating red warning lamps (`crossing_lamp_a`, `crossing_lamp_b`)
    add_box('lc_lampbar', (1.02, 0.12, 0.12), (0, 2.66, 0), material=iron, parent=root, bevel=0.01)
    for lx, mat_key, tag in ((-0.40, 'crossing_lamp_a', 'a'), (0.40, 'crossing_lamp_b', 'b')):
        add_cylinder(f'lc_backplate_{tag}', 0.24, 0.04, (lx, 2.66, 0.05), rot=(math.pi * 0.5, 0, 0), segments=16, material=iron, parent=root)
        add_cylinder(f'lc_hood_{tag}', 0.16, 0.18, (lx, 2.71, 0.14), rot=(math.pi * 0.5, 0, 0), segments=14, cap_ends=False, material=iron, parent=root)
        add_sphere(f'keep_lamp_{tag}', 0.135, (lx, 2.66, 0.10), scale=(1, 1, 0.5), segments=12, rings=8, material=mats[mat_key], parent=root)

    # 4. Articulated `gate_boom` Empty at (0, 1.05, 0) extending along -Z with heavy cast-iron counterweight!
    gate_boom = make_group('gate_boom', (0, 1.05, 0), parent=root)
    add_cylinder('gb_pivot_hub', 0.18, 0.24, (0, 0, 0), rot=(0, 0, math.pi * 0.5), segments=12, material=iron, parent=gate_boom)
    # Counterweight arm (+Z side)
    add_box('gb_cw_arm', (0.09, 0.12, 0.95), (0, 0, 0.45), material=iron, parent=gate_boom, bevel=0.01)
    add_cylinder('gb_cw_disc', 0.22, 0.16, (0, 0, 0.88), rot=(0, 0, math.pi * 0.5), segments=14, material=iron, parent=gate_boom, bevel=0.015)
    # Tapered 6-segment red-and-white striped boom arm extending -Z (5.1m)
    for k in range(6):
        seg_len = 0.85
        add_box(f'gb_seg_{k}', (0.085, 0.115 - k * 0.008, seg_len), (0, 0, -(k + 0.5) * seg_len), material=red if k % 2 == 0 else white, parent=gate_boom, bevel=0.008)

    export_glb(os.path.join(out_dir, 'world', 'level-crossing.glb'))


def build_boulder_crag(out_dir, filename, seed=101, elongated=False):
    """Sculpted stratified granite cliff outcrop / alpine boulder with stepped rock ledges & crisp bevels."""
    reset_scene()
    mats = get_world_materials()
    root = make_group(f'Crag_{seed}', (0, 0, 0))

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    sx, sy, sz = (1.65, 1.15, 1.25) if elongated else (1.28, 0.88, 1.18)

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Multi-frequency stratified granite rock fracture + stepped horizontal bedding planes
        n1 = math.sin(x * 2.9 + seed * 0.7) * math.cos(z * 2.7 - seed * 0.4)
        n2 = math.sin((x + z) * 5.2 + y * 3.8 + seed) * 0.5
        strata = math.sin(y * 7.5 + n1 * 1.4) * 0.085
        facet = 0.84 + 0.24 * n1 + 0.11 * n2 + strata
        # Flatten bottom subtly so crag seats deeply into terrain slopes
        py = y * sy * facet
        if py < -0.45:
            py = -0.45 + (py + 0.45) * 0.35
        v.co = Vector((x * sx * facet, py + 0.28, z * sz * facet))

    finalize_bmesh(
        'crag_rock', bm, mats['rock_granite'], parent=root,
        uv_mode='cubic', uv_scale=0.5, smooth=True, smooth_angle_deg=34.0
    )
    export_glb(os.path.join(out_dir, 'world', filename))


def build_nordic_car(out_dir):
    """
    Contemporary Scandinavian Electric Crossover / Wagon (`nordic-car.glb`, Volvo EX40 / Polestar 4 style):
    4.58m long (+Z front) x 1.84m wide x 1.54m tall, resting cleanly on y = 0.
    Flush sculpted aerodynamic body, panoramic dark glass roof, sleek full-width front LED lightbar
    headlights, full-width crimson LED taillight bar, clean dark-alloy wheels & subtle winter roof box!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('NordicCarRoot', (0, 0, 0))

    paint = mats['car_paint']
    alloy = mats['car_chrome']
    rubber = mats['car_rubber']
    interior = mats['car_interior']
    glass = mats['glass_clear']
    snow = mats['roof_snow']
    head_l = mats['car_headlight']
    tail_l = mats['car_taillight']

    # 1. Flush modern lower dark-clad EV battery sill + sleek sculpted crossover body shell
    add_box('car_underbody', (1.68, 0.14, 4.10), (0, 0.30, 0.0), material=rubber, parent=root, bevel=0.025)
    add_box('car_lower_hull', (1.82, 0.54, 4.46), (0, 0.64, 0.02), material=paint, parent=root, bevel=0.09, bevel_segments=3)
    # Clean subtly tapered EV hood & nose fascia (no bulky radiator grille!)
    add_box('car_hood', (1.72, 0.14, 1.46), (0, 0.90, 1.44), (0.06, 0, 0), material=paint, parent=root, bevel=0.055, bevel_segments=2)
    add_box('car_rear_spoiler', (1.46, 0.06, 0.24), (0, 1.44, -1.86), (-0.08, 0, 0), material=rubber, parent=root, bevel=0.015)

    # 2. Sleek dark-tinted flush greenhouse & panoramic glass roof
    add_box('car_cabin_core', (1.44, 0.48, 2.48), (0, 1.15, -0.44), material=interior, parent=root, bevel=0.05)
    add_box('car_roof_glass', (1.48, 0.08, 2.38), (0, 1.42, -0.52), material=rubber, parent=root, bevel=0.035, bevel_segments=2)
    add_box('car_roof_snow', (1.36, 0.075, 2.18), (0, 1.475, -0.52), material=snow, parent=root, bevel=0.035, bevel_segments=2)

    # Sleek raked A/B/C/D pillars (dark anodized B/C pillars for modern floating-roof look)
    pillar_specs = [
        (0.62, 0.96, 0.56, 0.075, paint),
        (-0.18, -0.18, 0.0, 0.080, rubber),
        (-1.02, -1.02, 0.0, 0.085, rubber),
        (-1.68, -1.96, -0.46, 0.12, paint),
    ]
    for idx_p, (zt, zb, rx, tz, mat_p) in enumerate(pillar_specs):
        zm = (zt + zb) * 0.5
        for sx in (-1, 1):
            add_box(f'car_pil_{idx_p}_{sx:+.0f}', (0.07, 0.52, tz), (sx * 0.74, 1.16, zm), (rx, 0, 0), material=mat_p, parent=root, bevel=0.014)

    add_box('car_windshield', (1.46, 0.58, 0.03), (0, 1.16, 0.78), (0.58, 0, 0), material=glass, parent=root)
    add_box('car_rear_glass', (1.40, 0.48, 0.03), (0, 1.17, -1.82), (-0.44, 0, 0), material=glass, parent=root)
    for sx in (-1, 1):
        add_box(f'car_side_gl_{sx:+.0f}', (0.03, 0.44, 2.36), (sx * 0.755, 1.16, -0.52), material=glass, parent=root)
        add_box(f'car_mir_head_{sx:+.0f}', (0.14, 0.075, 0.065), (sx * 0.96, 0.98, 0.56), material=paint, parent=root, bevel=0.020)

    # 3. Sleek Scandinavian Low-Profile Matte-Black Aerodynamic Ski Roof Box
    add_box('car_roofbox', (0.74, 0.24, 1.76), (0, 1.58, -0.56), material=rubber, parent=root, bevel=0.065, bevel_segments=2)

    # 4. Crisp Modern Full-Width Front LED Lightbar Headlights & Rear Crimson LED Taillight Bar!
    add_box('car_front_fascia', (1.68, 0.14, 0.08), (0, 0.72, 2.24), material=rubber, parent=root, bevel=0.014)
    add_box('car_front_led_bar', (1.58, 0.048, 0.045), (0, 0.74, 2.275), material=head_l, parent=root, bevel=0.008)
    for sx in (-1, 1):
        add_box(f'car_front_drl_{sx:+.0f}', (0.28, 0.085, 0.055), (sx * 0.64, 0.71, 2.265), material=head_l, parent=root, bevel=0.010)
    # Rear full-width crimson LED taillight blade
    add_box('car_rear_fascia', (1.66, 0.14, 0.08), (0, 0.80, -2.20), material=rubber, parent=root, bevel=0.014)
    add_box('car_rear_led_bar', (1.58, 0.058, 0.050), (0, 0.80, -2.235), material=tail_l, parent=root, bevel=0.008)
    for sz_s, bz in ((1, 2.26), (-1, -2.22)):
        add_box(f'car_plate_{sz_s:+.0f}', (0.44, 0.10, 0.022), (0, 0.48 if sz_s > 0 else 0.56, bz + sz_s * 0.025), material=mats['lighthouse_white'], parent=root, bevel=0.004)

    # 5. 4 Sculpted Contemporary EV Aero-Alloy Wheels (radius = 0.34m, resting cleanly at y = 0)
    for wz in (1.36, -1.36):
        for sx in (-1, 1):
            wx = sx * 0.85
            add_cylinder(f'car_tire_{sx:+.0f}_{wz:+.2f}', 0.34, 0.23, (wx, 0.34, wz), rot=(0, 0, math.pi * 0.5), segments=20, material=rubber, parent=root, bevel=0.036, bevel_segments=2)
            add_cylinder(f'car_rim_{sx:+.0f}_{wz:+.2f}', 0.23, 0.25, (wx, 0.34, wz), rot=(0, 0, math.pi * 0.5), segments=18, material=alloy, parent=root, bevel=0.015)

    export_glb(os.path.join(out_dir, 'world', 'nordic-car.glb'))


def build_city_block(out_dir, filename, variant='a'):
    """
    Contemporary Mid-Rise Urban Approach Building (`city-block-a/b/c.glb`, for Edinburgh, New York,
    Sapporo, Lanzhou, Istanbul, Vienna station approaches 180-500m from stations):
    Deep -3.4m stone plinth so hillside placement NEVER floats, clean stone/brick/concrete architectural
    facades, recessed warm-lit window grids, dark metal spandrels, parapets & subtle rooftop penthouse/HVAC!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group(f'CityBlock_{variant}', (0, 0, 0))

    iron = mats['iron_dark']
    stone_dk = mats['stone_dark']
    curtain = mats['glass_curtainwall']
    glow = mats['window_glow']
    snow = mats['roof_snow']

    if variant == 'a':
        # 5-story contemporary warm-limestone & glass European/Metropolitan apartment & office block
        w, h, d = 11.4, 15.6, 13.6
        facade_mat = mats['limestone_warm']
        trim_mat = mats['concrete_arch']
        floors = 5
    elif variant == 'b':
        # 6-story contemporary dark-steel curtainwall & architectural concrete transit-district tower
        w, h, d = 12.2, 18.8, 12.4
        facade_mat = mats['concrete_arch']
        trim_mat = mats['steel_brushed']
        floors = 6
    else:
        # 4-story warm Nordic brick-and-timber contemporary residential corner block with corner balconies
        w, h, d = 13.0, 12.6, 14.4
        facade_mat = mats['brick_urban']
        trim_mat = mats['cedar_warm']
        floors = 4

    # 1. Deep grounded plinth extending -3.4m below local anchor (y = 0)
    add_box('cb_plinth', (w + 0.6, 4.4, d + 0.6), (0, -1.2, 0), material=stone_dk, parent=root, bevel=0.04)
    # 2. Main building mass (y = 1.0 .. 1.0 + h)
    add_box('cb_body', (w, h, d), (0, 1.0 + h * 0.5, 0), material=facade_mat, parent=root, bevel=0.04)

    # Ground-floor double-height retail/lobby glazing along railway-facing facades (+X and -X)
    for sx in (-1, 1):
        add_box(f'cb_lobby_gl_{sx:+.0f}', (0.10, 2.5, d - 2.0), (sx * (w * 0.5 + 0.03), 2.35, 0), material=glow, parent=root)
        add_box(f'cb_lobby_canopy_{sx:+.0f}', (0.95, 0.14, d - 1.4), (sx * (w * 0.5 + 0.45), 3.72, 0), material=iron, parent=root, bevel=0.01)

    # Upper-floor rhythmic architectural window bays (mix of warm glowing & dark reflective curtainwall panes!)
    floor_h = (h - 3.0) / max(1, floors - 1)
    bay_count = 4
    bay_span = d - 2.6
    for f in range(1, floors):
        fy = 1.0 + 3.4 + (f - 1) * floor_h
        # Horizontal architectural spandrel band
        add_box(f'cb_spandrel_{f}', (w + 0.18, 0.24, d + 0.18), (0, fy - floor_h * 0.44, 0), material=trim_mat, parent=root, bevel=0.01)
        for sx in (-1, 1):
            for bi in range(bay_count):
                bz = -bay_span * 0.5 + (bi + 0.5) * (bay_span / bay_count)
                # Natural living occupancy pattern: ~65% warm lit windows, ~35% dark reflective glass
                lit = ((f * 7 + bi * 5 + (ord(variant) - 97) * 3) % 5) < 3
                wmat = glow if lit else curtain
                add_box(f'cb_win_{sx:+.0f}_{f}_{bi}', (0.08, floor_h * 0.56, (bay_span / bay_count) * 0.66), (sx * (w * 0.5 + 0.03), fy, bz), material=wmat, parent=root)
        # End-wall ribbon windows (+Z / -Z)
        for sz in (-1, 1):
            add_box(f'cb_endwin_{sz:+.0f}_{f}', (w - 3.0, floor_h * 0.48, 0.08), (0, fy, sz * (d * 0.5 + 0.03)), material=curtain if (f % 2 == 0) else glow, parent=root)

    # 3. Clean architectural roof parapet, snow-reactive flat roof cap & subtle rooftop mechanical penthouse
    top_y = 1.0 + h
    add_box('cb_parapet', (w + 0.34, 0.55, d + 0.34), (0, top_y + 0.24, 0), material=iron, parent=root, bevel=0.02)
    add_box('cb_roof_snow', (w - 0.1, 0.22, d - 0.1), (0, top_y + 0.48, 0), material=snow, parent=root, bevel=0.05)
    add_box('cb_penthouse', (w * 0.44, 2.2, d * 0.38), (-w * 0.12, top_y + 1.45, -d * 0.10), material=trim_mat, parent=root, bevel=0.03)
    add_box('cb_hvac', (1.8, 0.95, 2.2), (w * 0.22, top_y + 0.90, d * 0.18), material=iron, parent=root, bevel=0.02)

    export_glb(os.path.join(out_dir, 'world', filename))


def build_marsh_reeds(out_dir):
    """
    Wetland Marsh Reed & Cattail Cluster (`marsh-reeds.glb`):
    Organic clump of 14 gracefully arched marsh sedge/reed blades + 4 upright brown cattail heads
    (~1.55m tall, resting cleanly at y = 0, ultra-lean single-draw-call-ready geometry for instancing!).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('MarshReedsRoot', (0, 0, 0))

    reed = mats['reed_green']
    cattail = mats['reed_cattail']

    # 14 organically splayed arched reed blades using thin tapered loft ribbons
    golden = 2.3999632
    for i in range(14):
        ang = i * golden + (i % 3) * 0.18
        ca, sa = math.cos(ang), math.sin(ang)
        px, pz = -sa, ca
        r0 = 0.05 + (i % 5) * 0.085
        h = 0.95 + (i % 4) * 0.22
        lean = 0.26 + (i % 3) * 0.14
        droop = 0.12 + (i % 2) * 0.08
        w0 = 0.036
        secs = []
        for s in range(5):
            t = s / 4.0
            r = r0 + lean * (t ** 1.6)
            y = -0.06 + h * t - droop * (t ** 2.6)
            hw = w0 * (1.0 - t * 0.82) * 0.5
            cx, cz = ca * r, sa * r
            secs.append([(cx - px * hw, y, cz - pz * hw), (cx + px * hw, y, cz + pz * hw)])
        add_loft(f'reed_blade_{i}', secs, closed_ring=False, cap_start=False, cap_end=False, material=reed, parent=root, smooth=True)

    # 4 iconic upright wetland cattail stalks & velvety dark-brown seed heads
    for i, (ox, oz, h) in enumerate(((-0.14, 0.10, 1.48), (0.18, -0.08, 1.62), (-0.05, -0.22, 1.38), (0.08, 0.24, 1.54))):
        add_cylinder(f'cattail_stem_{i}', 0.011, h, (ox, h * 0.5 - 0.05, oz), rot=(0.04 * (i - 1.5), 0, -0.03 * (i - 1.5)), segments=5, material=reed, parent=root)
        add_cylinder(f'cattail_head_{i}', 0.026, 0.22, (ox, h - 0.24, oz), segments=7, material=cattail, parent=root, bevel=0.008)

    export_glb(os.path.join(out_dir, 'world', 'marsh-reeds.glb'))


def build_cable_stayed_pylon(out_dir):
    """
    Grounded Contemporary Civil-Engineering Cable-Stayed Rail Bridge Tower (`cable-stayed-pylon.glb`,
    inspired by Øresund Bridge / Bering Strait & Bosphorus contemporary concrete-and-steel crossings):
    - Origin at rail deck center `(0, 0, 0)`, track runs along Z!
    - Reinforced marine concrete foundation pier descending to y = -18m
    - Twin sculpted tapered concrete A-frame / H-frame pylon legs rising 44m above deck with chamfered
      cross-struts & dark-steel cable anchor saddle housings
    - Semi-fan array of taut steel stay cables extending +/-28m along Z to deck edge
    - Subtle warm maritime aviation beacons at the tower crown (NO sci-fi neon!).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('CableStayedPylonRoot', (0, 0, 0))

    conc = mats['concrete_arch']
    stone_dk = mats['stone_dark']
    steel = mats['steel_painted']
    iron = mats['iron_dark']
    beacon = mats['lamp_glow']

    # 1. Reinforced marine concrete caisson pier & ice-breaker cutwater nose descending into sea (-18m..0m)
    add_box('py_marine_caisson', (11.6, 18.5, 4.8), (0, -10.4, 0), material=stone_dk, parent=root, bevel=0.18)
    add_box('py_pier_cap', (10.4, 1.4, 4.2), (0, -1.2, 0), material=conc, parent=root, bevel=0.10)

    # 2. Twin tapered inward-canted architectural concrete A-frame pylon legs (y = -1.0 .. 44.0m)
    for side in (-1, 1):
        leg_secs = []
        for y_v, x_c, hw, hd in (
            (-1.0, side * 4.55, 1.05, 1.45),
            (12.0, side * 4.25, 0.92, 1.32),
            (26.0, side * 3.85, 0.80, 1.18),
            (42.5, side * 3.30, 0.68, 1.02),
            (44.2, side * 3.24, 0.56, 0.86),
        ):
            leg_secs.append([
                (x_c - hw, y_v, -hd), (x_c + hw, y_v, -hd),
                (x_c + hw, y_v, hd), (x_c - hw, y_v, hd),
            ])
        add_loft(f'py_leg_{side:+.0f}', leg_secs, closed_ring=True, cap_start=True, cap_end=True, material=conc, parent=root, smooth=False)

        # Steel cable anchor saddle box & subtle warm aviation warning lantern on crown
        add_box(f'py_saddle_{side:+.0f}', (1.42, 16.5, 2.10), (side * 3.55, 34.0, 0), material=steel, parent=root, bevel=0.05)
        add_cylinder(f'py_beacon_mast_{side:+.0f}', 0.08, 1.6, (side * 3.24, 45.0, 0), segments=8, material=iron, parent=root)
        add_sphere(f'py_beacon_lamp_{side:+.0f}', 0.24, (side * 3.24, 45.9, 0), segments=10, rings=8, material=beacon, parent=root)

        # Semi-fan array of taut steel stay cables fanning fore & aft (+Z / -Z) to the rail deck edge!
        for dir_s in (-1, 1):
            for k in range(1, 6):
                top_y = 24.0 + k * 3.6
                top_x = side * (3.75 - k * 0.10)
                deck_z = dir_s * (6.2 + k * 4.6)
                deck_x = side * 3.22
                add_tube(f'py_cable_{side:+.0f}_{dir_s:+.0f}_{k}', [(top_x, top_y, 0.0), (deck_x, 0.25, deck_z)], radius=0.068, radial_segments=6, material=steel, parent=root)

    # 3. Sleek chamfered lower & upper portal cross-beams bracing the two towers cleanly above overhead catenary clearance
    add_box('py_cross_low', (9.0, 1.85, 2.1), (0, 13.0, 0), material=conc, parent=root, bevel=0.08)
    add_box('py_cross_mid', (8.1, 1.65, 1.85), (0, 27.5, 0), material=conc, parent=root, bevel=0.08)
    add_box('py_cross_top', (7.2, 1.75, 1.75), (0, 40.5, 0), material=conc, parent=root, bevel=0.08)

    export_glb(os.path.join(out_dir, 'world', 'cable-stayed-pylon.glb'))


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_station_house(out_dir)
    build_station_canopy_bay(out_dir)
    build_station_european_stone(out_dir)
    build_canopy_european_arch(out_dir)
    build_station_metro_terminal(out_dir)
    build_canopy_metro_modern(out_dir)
    build_station_eastasian_modern(out_dir)
    build_canopy_eastasian(out_dir)
    build_station_arctic_modern(out_dir)
    build_canopy_arctic_modern(out_dir)
    build_station_bench(out_dir)
    build_luggage_cart(out_dir)
    build_sculpted_traveler(out_dir, 'passenger-a.glb', 'a')
    build_sculpted_traveler(out_dir, 'passenger-b.glb', 'b')
    build_sculpted_traveler(out_dir, 'passenger-c.glb', 'c')
    build_chalet(out_dir, 'chalet-a.glb', 'a')
    build_chalet(out_dir, 'chalet-b.glb', 'b')
    build_hokkaido_house(out_dir, 'hokkaido-house-flat.glb', 'flat')
    build_hokkaido_house(out_dir, 'hokkaido-house-gable.glb', 'gable')
    build_city_block(out_dir, 'city-block-a.glb', 'a')
    build_city_block(out_dir, 'city-block-b.glb', 'b')
    build_city_block(out_dir, 'city-block-c.glb', 'c')
    build_boathouse(out_dir)
    build_lighthouse(out_dir)
    build_observatory(out_dir)
    build_tunnel_portal(out_dir)
    build_level_crossing(out_dir)
    build_boulder_crag(out_dir, 'boulder-crag-a.glb', seed=101, elongated=False)
    build_boulder_crag(out_dir, 'boulder-crag-b.glb', seed=209, elongated=True)
    build_nordic_car(out_dir)
    build_marsh_reeds(out_dir)
    build_cable_stayed_pylon(out_dir)


if __name__ == '__main__':
    main()
