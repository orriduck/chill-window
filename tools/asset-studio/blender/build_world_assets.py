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

        # Vintage Nordic Country Car materials (`nordic-car.glb`)
        'car_paint': make_pbr_material('car_paint', '#24464e', roughness=0.24, metallic=0.36),
        'car_chrome': make_pbr_material('car_chrome', '#d6dde3', roughness=0.18, metallic=0.92),
        'car_rubber': make_pbr_material('car_rubber', '#1d2024', roughness=0.84, metallic=0.04),
        'car_interior': make_pbr_material('car_interior', '#262425', roughness=0.88, metallic=0.0),
        'car_headlight': make_pbr_material('car_headlight', '#fff6dc', roughness=0.14, metallic=0.08, emissive_hex='#ffd27a', emission_strength=4.2),
        'car_taillight': make_pbr_material('car_taillight', '#b31f1d', roughness=0.18, metallic=0.06, emissive_hex='#ff2e22', emission_strength=3.4),
        'car_amber': make_pbr_material('car_amber', '#df8c22', roughness=0.22, metallic=0.04, emissive_hex='#ff9a2a', emission_strength=1.4),
    }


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
    Hero Nordic Timber Station House (7.4m x 17.5m, platform entrance facing +X):
    Ashlar stone plinth (-2.8m plunge), clapboard walls, white corner quoins, exposed rafter eaves,
    sculpted roof snowdrift, recessed muntin glowing windows, gabled entrance porch & brick chimney.
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationHouseRoot', (0, 0, 0))

    w, h, d = 7.4, 4.6, 17.5
    wall_base = 0.65
    eave_y = wall_base + h

    # 1. Deep battered ashlar stone plinth plunging -2.6m into terrain + beveled stone water-table cap
    add_box('sh_plinth', (w + 0.36, 3.25, d + 0.36), (0, -0.98, 0), material=mats['stone_ashlar'], parent=root, bevel=0.04)
    add_box('sh_watertable', (w + 0.46, 0.14, d + 0.46), (0, wall_base + 0.02, 0), material=mats['stone_dark'], parent=root, bevel=0.02)

    # 2. Main clapboard timber shell + vertical horizontal clapboard relief ribs + crisp white corner quoins
    add_box('sh_walls', (w, h, d), (0, wall_base + h * 0.5, 0), material=mats['wall_primary'], parent=root, bevel=0.02)
    # Decorative timber belt course & fascia cornice
    add_box('sh_belt', (w + 0.14, 0.12, d + 0.14), (0, wall_base + 1.15, 0), material=mats['trim_white'], parent=root, bevel=0.01)
    add_box('sh_frieze', (w + 0.16, 0.18, d + 0.16), (0, eave_y - 0.08, 0), material=mats['trim_white'], parent=root, bevel=0.012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_box(f'sh_quoin_{sx:+.0f}_{sz:+.0f}', (0.26, h + 0.06, 0.26), (sx * (w * 0.5 - 0.04), wall_base + h * 0.5, sz * (d * 0.5 - 0.04)), material=mats['trim_white'], parent=root, bevel=0.012)

    # 3. Deep overhanging gabled roof with exposed rafter tails & sculpted roof snowdrift
    _add_gabled_roof('sh_roof', w, d, eave_y, ridge_h=3.15, overhang_x=0.88, overhang_z=0.78, mats=mats, parent=root, ridge_axis='z', add_snow=True)

    # 4. Recessed multi-pane muntin glowing windows on all 4 facades (central +X doorway clear!)
    win_zs = [-6.4, -3.5, 3.5, 6.4]
    for wz in win_zs:
        _add_muntin_window(f'sh_win_p_{wz:+.1f}', w * 0.5, wall_base + 2.38, wz, math.pi * 0.5, 1.18, 1.56, mats, root)
        _add_muntin_window(f'sh_win_b_{wz:+.1f}', -w * 0.5, wall_base + 2.38, wz, -math.pi * 0.5, 1.18, 1.56, mats, root)
    _add_muntin_window('sh_win_b_mid', -w * 0.5, wall_base + 2.38, 0.0, -math.pi * 0.5, 1.24, 1.56, mats, root)
    # Gable end upper & lower windows
    for gz_s in (-1, 1):
        ry = 0.0 if gz_s > 0 else math.pi
        for wx in (-1.55, 1.55):
            _add_muntin_window(f'sh_win_g_{gz_s:+.0f}_{wx:+.1f}', wx, wall_base + 2.38, gz_s * (d * 0.5), ry, 1.10, 1.48, mats, root)
        _add_muntin_window(f'sh_win_attic_{gz_s:+.0f}', 0.0, eave_y + 1.18, gz_s * (d * 0.5), ry, 1.02, 1.16, mats, root)

    # 5. Gabled Entrance Porch on +X platform side with turned posts, paneled double door & brass lantern!
    px0 = w * 0.5
    add_box('porch_steps', (2.15, 0.68, 4.30), (px0 + 0.96, 0.34, 0), material=mats['stone_ashlar'], parent=root, bevel=0.03)
    # Recessed paneled timber double station door with glowing transom
    add_box('door_casing', (0.18, 2.75, 1.88), (px0 + 0.02, wall_base + 1.38, 0), material=mats['trim_white'], parent=root, bevel=0.015)
    add_box('door_leaf', (0.14, 2.52, 1.58), (px0 + 0.05, wall_base + 1.26, 0), material=mats['timber_dark'], parent=root, bevel=0.012)
    add_box('door_glass', (0.16, 0.78, 1.16), (px0 + 0.07, wall_base + 1.92, 0), material=mats['window_glow'], parent=root, bevel=0.0)
    for dz in (-0.12, 0.12):
        add_sphere(f'door_knob_{dz:+.2f}', 0.045, (px0 + 0.16, wall_base + 1.12, dz), segments=10, rings=7, material=mats['brass'], parent=root)

    # Turned porch columns on stone pedestals
    col_prof = [(0.13, 0.0), (0.13, 0.38), (0.095, 0.46), (0.088, 2.45), (0.11, 2.55), (0.13, 2.78)]
    for pz in (-1.85, 1.85):
        add_lathe(f'porch_col_{pz:+.2f}', col_prof, segments=14, pos=(px0 + 1.82, wall_base, pz), material=mats['trim_white'], parent=root)
        add_box(f'porch_brace_{pz:+.2f}', (0.72, 0.10, 0.10), (px0 + 1.46, wall_base + 2.48, pz), (0, 0, 0.65), material=mats['trim_white'], parent=root, bevel=0.008)
    # Porch gable canopy & hanging lantern
    porch_y = wall_base + 2.86
    for s in (-1, 1):
        add_box(f'porch_roof_{s:+.0f}', (2.35, 0.16, 2.55), (px0 + 1.05, porch_y + 0.45, s * 1.12), (s * 0.38, 0, 0), material=mats['roof_slate'], parent=root, bevel=0.018)
        add_box(f'porch_snow_{s:+.0f}', (2.40, 0.20, 2.58), (px0 + 1.05, porch_y + 0.58, s * 1.12), (s * 0.38, 0, 0), material=mats['roof_snow'], parent=root, bevel=0.05)
    add_cylinder('porch_lamp_stem', 0.02, 0.42, (px0 + 1.08, porch_y + 0.10, 0), segments=8, material=mats['iron_dark'], parent=root)
    add_cylinder('porch_lamp_hood', 0.22, 0.14, (px0 + 1.08, porch_y - 0.10, 0), radius_top=0.05, segments=10, material=mats['iron_dark'], parent=root)
    add_sphere('porch_lamp_bulb', 0.14, (px0 + 1.08, porch_y - 0.22, 0), segments=12, rings=8, material=mats['lamp_glow'], parent=root)

    # 6. Brick chimney with stepped stone cap & twin clay flue pots
    add_box('sh_chimney', (0.96, 3.1, 0.96), (1.35, eave_y + 2.35, 3.8), material=mats['brick_chimney'], parent=root, bevel=0.025)
    add_box('sh_chimney_cap', (1.16, 0.18, 1.16), (1.35, eave_y + 3.92, 3.8), material=mats['stone_ashlar'], parent=root, bevel=0.02)
    for cz_off in (-0.22, 0.22):
        add_cylinder(f'sh_flue_{cz_off:+.2f}', 0.14, 0.38, (1.35, eave_y + 4.18, 3.8 + cz_off), radius_top=0.11, segments=10, material=mats['brick_chimney'], parent=root)

    export_glb(os.path.join(out_dir, 'stations', 'station-house.glb'))


def build_station_canopy_bay(out_dir):
    """
    Modular 8.0m heavy-timber king-post truss platform canopy bay:
    Stone column plinth, timber column with iron gussets, sloped king-post truss + diagonal knee braces,
    standing-seam + skylight glass roof + snow cap, wrought-iron hanging lantern & brass-rimmed station clock!
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationCanopyBayRoot', (0, 0, 0))

    timber = mats['timber_dark']
    stone = mats['stone_ashlar']
    iron = mats['iron_dark']
    brass = mats['brass']
    slate = mats['roof_slate']
    snow = mats['roof_snow']
    glass = mats['glass_canopy']

    # 1. Chamfered stone column plinth + iron base shoe + heavy timber column
    add_box('cb_plinth', (0.48, 0.44, 0.48), (0, 0.22, 0), material=stone, parent=root, bevel=0.03)
    add_box('cb_shoe', (0.32, 0.16, 0.32), (0, 0.48, 0), material=iron, parent=root, bevel=0.01)
    add_box('cb_post', (0.26, 3.45, 0.26), (0, 2.20, 0), material=timber, parent=root, bevel=0.015)

    # 2. Heavy-timber king-post truss + diagonal knee braces + iron tie plates
    add_box('cb_tiebeam', (5.35, 0.22, 0.24), (0.30, 3.74, 0), (0, 0, 0.08), material=timber, parent=root, bevel=0.014)
    add_box('cb_kingpost', (0.20, 0.65, 0.20), (0.30, 4.12, 0), material=timber, parent=root, bevel=0.01)
    add_box('cb_iron_strap', (0.30, 0.36, 0.28), (0.0, 3.68, 0), material=iron, parent=root, bevel=0.008)
    for s in (-1, 1):
        add_box(f'cb_knee_{s:+.0f}', (1.35, 0.14, 0.16), (s * 0.56, 3.24, 0), (0, 0, s * 0.74), material=timber, parent=root, bevel=0.01)
        add_box(f'cb_long_knee_{s:+.0f}', (0.16, 0.14, 1.25), (0, 3.22, s * 0.52), (-s * 0.72, 0, 0), material=timber, parent=root, bevel=0.01)
    # Longitudinal purlins spanning the 8.0m bay
    for px, py in ((-1.85, 3.66), (0.0, 3.84), (2.25, 4.02)):
        add_box(f'cb_purlin_{px:+.2f}', (0.16, 0.18, 8.06), (px, py, 0), material=timber, parent=root, bevel=0.01)

    # 3. Standing-seam slate eaves + central skylight glass + snow cap
    add_box('cb_glass', (2.30, 0.06, 8.04), (0.35, 3.96, 0), (0, 0, 0.08), material=glass, parent=root, bevel=0.0)
    add_box('cb_roof_f', (1.65, 0.14, 8.08), (2.15, 4.10, 0), (0, 0, 0.08), material=slate, parent=root, bevel=0.015)
    add_box('cb_roof_b', (1.75, 0.14, 8.08), (-1.55, 3.80, 0), (0, 0, 0.08), material=slate, parent=root, bevel=0.015)
    add_box('cb_snow_f', (1.68, 0.16, 8.10), (2.15, 4.22, 0), (0, 0, 0.08), material=snow, parent=root, bevel=0.05)
    add_box('cb_snow_b', (1.78, 0.16, 8.10), (-1.55, 3.92, 0), (0, 0, 0.08), material=snow, parent=root, bevel=0.05)
    add_box('cb_fascia', (0.14, 0.28, 8.08), (2.94, 4.08, 0), material=timber, parent=root, bevel=0.012)

    # 4. Wrought-iron hanging lantern globe
    lx = 1.32
    add_cylinder('cb_l_stem', 0.022, 0.72, (lx, 3.48, 0), segments=8, material=iron, parent=root)
    add_lathe('cb_l_hood', [(0.26, 0.0), (0.24, 0.04), (0.12, 0.12), (0.04, 0.18)], segments=14, pos=(lx, 3.04, 0), material=iron, parent=root)
    add_sphere('cb_l_bulb', 0.15, (lx, 2.94, 0), scale=(1.0, 1.15, 1.0), segments=14, rings=10, material=mats['lamp_glow'], parent=root)

    # 5. Double-sided vintage brass-rimmed analog railway clock (named `clock_node` so StationBuilder can toggle per bay!)
    clock_node = make_group('clock_node', (lx, 2.82, 4.0), parent=root)
    add_cylinder('cb_clk_stem', 0.024, 1.05, (0, 0.65, 0), segments=8, material=iron, parent=clock_node)
    add_cylinder('cb_clk_body', 0.44, 0.16, (0, 0, 0), rot=(math.pi * 0.5, 0, 0), segments=22, material=iron, parent=clock_node, bevel=0.015)
    add_torus('cb_clk_rim_f', 0.43, 0.028, (0, 0, 0.08), rot=(math.pi * 0.5, 0, 0), major_seg=22, minor_seg=8, material=brass, parent=clock_node)
    add_torus('cb_clk_rim_b', 0.43, 0.028, (0, 0, -0.08), rot=(math.pi * 0.5, 0, 0), major_seg=22, minor_seg=8, material=brass, parent=clock_node)
    add_rounded_pane('keep_clock_face_f', 0.76, 0.76, corner_r=0.37, corner_seg=8, pos=(0, 0, 0.095), material=mats['clock_face'], parent=clock_node)
    add_rounded_pane('keep_clock_face_b', 0.76, 0.76, corner_r=0.37, corner_seg=8, pos=(0, 0, -0.095), rot=(0, math.pi, 0), material=mats['clock_face'], parent=clock_node)

    export_glb(os.path.join(out_dir, 'stations', 'station-canopy-bay.glb'))


def build_station_bench(out_dir):
    """Curved cast-iron scroll-arm wooden slat railway station bench (2.3m along Z, facing +X)."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('StationBenchRoot', (0, 0, 0))

    iron = mats['iron_dark']
    wood = mats['timber_warm']

    # 3 curved cast-iron scroll frame supports
    for bz in (-0.98, 0.0, 0.98):
        # Front curved leg & scrolled armrest
        add_tube(f'bn_fl_{bz:+.2f}', [(0.26, 0.0, bz), (0.24, 0.24, bz), (0.22, 0.45, bz), (0.24, 0.64, bz), (0.10, 0.66, bz), (-0.22, 0.64, bz)], radius=0.022, radial_segments=8, material=iron, parent=root)
        # Rear curved leg & backrest upright
        add_tube(f'bn_rl_{bz:+.2f}', [(-0.26, 0.0, bz), (-0.22, 0.25, bz), (-0.20, 0.45, bz), (-0.28, 0.76, bz), (-0.34, 0.96, bz)], radius=0.022, radial_segments=8, material=iron, parent=root)
        # Under-seat tie bar
        add_tube(f'bn_tie_{bz:+.2f}', [(0.24, 0.44, bz), (-0.20, 0.44, bz)], radius=0.020, radial_segments=7, material=iron, parent=root)

    # Ergonomically contoured hardwood seat slats (5 slats) + backrest slats (4 slats)
    for si, (sx, sy, rot_z) in enumerate((
        (0.24, 0.46, -0.14), (0.14, 0.465, -0.04), (0.04, 0.46, 0.04), (-0.06, 0.455, 0.08), (-0.16, 0.455, 0.12)
    )):
        add_box(f'bn_seat_{si}', (0.085, 0.028, 2.30), (sx, sy, 0), (0, 0, rot_z), material=wood, parent=root, bevel=0.006)
    for bi, (bx, by, rot_z) in enumerate((
        (-0.22, 0.58, 0.22), (-0.25, 0.70, 0.24), (-0.28, 0.82, 0.24), (-0.31, 0.94, 0.20)
    )):
        add_box(f'bn_back_{bi}', (0.030, 0.095, 2.30), (bx, by, 0), (0, 0, rot_z), material=wood, parent=root, bevel=0.006)

    export_glb(os.path.join(out_dir, 'stations', 'station-bench.glb'))


def build_luggage_cart(out_dir):
    """Vintage brass-and-oak railway luggage trolley with spoked wheels, leather suitcases & hatbox."""
    reset_scene()
    mats = get_world_materials()
    root = make_group('LuggageCartRoot', (0, 0, 0))

    wood = mats['timber_warm']
    brass = mats['brass']
    iron = mats['iron_dark']

    # 1. 4 spoked cast-iron trolley wheels (radius 0.16m) + axles
    for wz in (-0.54, 0.54):
        add_cylinder(f'lc_axle_{wz:+.2f}', 0.018, 0.92, (0, 0.16, wz), rot=(0, 0, math.pi * 0.5), segments=8, material=iron, parent=root)
        for wx in (-0.44, 0.44):
            add_torus(f'lc_rim_{wx:+.2f}_{wz:+.2f}', 0.15, 0.022, (wx, 0.16, wz), rot=(0, 0, math.pi * 0.5), major_seg=18, minor_seg=7, material=iron, parent=root)
            add_cylinder(f'lc_hub_{wx:+.2f}_{wz:+.2f}', 0.036, 0.05, (wx, 0.16, wz), rot=(0, 0, math.pi * 0.5), segments=10, material=brass, parent=root)
            for sp in range(6):
                a = (sp / 6.0) * math.tau
                add_cylinder(f'lc_sp_{wx:+.2f}_{wz:+.2f}_{sp}', 0.008, 0.28, (wx, 0.16, wz), rot=(a, 0, 0), segments=6, material=iron, parent=root)

    # 2. Slatted oak trolley deck & tubular brass end push-rails
    add_box('lc_deck', (0.86, 0.065, 1.56), (0, 0.30, 0), material=wood, parent=root, bevel=0.014)
    for ez in (-0.76, 0.76):
        pts = [(-0.38, 0.32, ez), (-0.38, 1.02, ez), (-0.28, 1.12, ez), (0.28, 1.12, ez), (0.38, 1.02, ez), (0.38, 0.32, ez)]
        add_tube(f'lc_rail_{ez:+.2f}', pts, radius=0.020, radial_segments=8, material=brass, parent=root)
        add_tube(f'lc_midbar_{ez:+.2f}', [(-0.38, 0.70, ez), (0.38, 0.70, ez)], radius=0.014, radial_segments=7, material=brass, parent=root)

    # 3. Stacked belted leather suitcases + round leather hatbox
    def add_suitcase(tag, size, pos, rot_y, mat):
        sx, sy, sz = size
        add_box(f'{tag}_body', size, pos, (0, rot_y, 0), material=mat, parent=root, bevel=0.024, bevel_segments=2)
        # Twin leather belt straps wrapping around case
        ca, sa = math.cos(rot_y), math.sin(rot_y)
        for off in (-sz * 0.26, sz * 0.26):
            bx, bz = pos[0] + off * sa, pos[2] + off * ca
            add_box(f'{tag}_strap_{off:+.2f}', (sx + 0.018, sy + 0.018, 0.038), (bx, pos[1], bz), (0, rot_y, 0), material=mats['leather_tan'], parent=root, bevel=0.005)
        # Top stitched handle
        add_torus(f'{tag}_hdl', 0.065, 0.012, (pos[0], pos[1] + sy * 0.5 + 0.005, pos[2]), rot=(0, rot_y, 0), major_seg=12, minor_seg=6, arc_start=0, arc_span=math.pi, material=brass, parent=root)

    add_suitcase('sc1', (0.58, 0.28, 0.78), (-0.02, 0.47, -0.16), 0.08, mats['leather_burgundy'])
    add_suitcase('sc2', (0.48, 0.22, 0.64), (0.02, 0.72, -0.14), -0.16, mats['leather_brown'])
    add_suitcase('sc3', (0.52, 0.24, 0.46), (0.04, 0.45, 0.44), 0.14, mats['leather_tan'])
    # Round vintage leather hatbox on top!
    add_cylinder('hatbox_body', 0.175, 0.21, (-0.02, 0.935, -0.14), segments=18, material=mats['wall_cream'], parent=root, bevel=0.015)
    add_cylinder('hatbox_lid', 0.184, 0.052, (-0.02, 1.025, -0.14), segments=18, material=mats['leather_burgundy'], parent=root, bevel=0.01)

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
    Sculpted cut-stone arched railway tunnel portal with radial stone voussoirs, prominent keystone,
    stepped cornice parapet, battered wing buttresses & generous clearance (3.45m radius @ y=2.65m).
    """
    reset_scene()
    mats = get_world_materials()
    root = make_group('TunnelPortalRoot', (0, 0, 0))

    stone = mats['stone_ashlar']
    stone_dk = mats['stone_dark']
    snow = mats['roof_snow']

    # 1. Main cut-stone masonry portal headwall with semicircular arch cutout via clean extruded piers & spandrels
    # Left & right massive piers (x: +/-3.45 .. +/-6.4, y: -1.4 .. 6.2)
    for s in (-1, 1):
        add_box(f'tp_pier_{s:+.0f}', (2.95, 7.6, 2.05), (s * 4.92, 2.4, 0), material=stone, parent=root, bevel=0.05)
        # Flared battered wing buttress wall angling outward to anchor cleanly into mountainside!
        add_box(f'tp_wing_{s:+.0f}', (3.8, 6.2, 1.45), (s * 7.1, 1.8, 0.85), (0, -s * 0.32, 0), material=stone, parent=root, bevel=0.06)
        add_box(f'tp_wing_cap_{s:+.0f}', (3.95, 0.32, 1.65), (s * 7.1, 5.0, 0.85), (0, -s * 0.32, 0), material=snow, parent=root, bevel=0.08)

    # Spandrel wall above arch (y = 6.1 .. 7.8) + stepped cornice parapet & snow cap
    add_box('tp_spandrel_top', (12.8, 1.9, 2.05), (0, 6.95, 0), material=stone, parent=root, bevel=0.05)
    add_box('tp_cornice', (13.4, 0.42, 2.45), (0, 8.02, 0), material=stone_dk, parent=root, bevel=0.04)
    add_box('tp_snow_top', (13.2, 0.48, 2.25), (0, 8.42, 0), material=snow, parent=root, bevel=0.14)

    # 2. Radial cut-stone arch voussoir blocks + prominent sculpted central keystone!
    n_vous = 15
    arch_r = 3.68
    arch_cy = 2.65
    for i in range(n_vous):
        t = i / (n_vous - 1)
        ang = t * math.pi  # 0 (+X) -> pi (-X)
        is_key = i == n_vous // 2
        vx = math.cos(ang) * arch_r
        vy = arch_cy + math.sin(ang) * arch_r
        vw = 0.68 if is_key else 0.56
        vh = 0.92 if is_key else 0.68
        vd = 2.45 if is_key else 2.22
        add_box(f'tp_vous_{i}', (vh, vw, vd), (vx, vy, 0), (0, 0, ang), material=stone_dk if is_key or i % 2 == 0 else stone, parent=root, bevel=0.03)
        # Spandrel masonry filler behind outer arch corners
        if i in (1, 2, 3, 11, 12, 13):
            sx = math.cos(ang) * 4.55
            sy = arch_cy + math.sin(ang) * 4.55
            add_box(f'tp_fill_{i}', (1.6, 1.4, 1.98), (sx, sy, 0), material=stone, parent=root, bevel=0.02)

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


def main():
    out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath(os.path.join(SCRIPT_DIR, '../../../public/models'))
    build_station_house(out_dir)
    build_station_canopy_bay(out_dir)
    build_station_bench(out_dir)
    build_luggage_cart(out_dir)
    build_sculpted_traveler(out_dir, 'passenger-a.glb', 'a')
    build_sculpted_traveler(out_dir, 'passenger-b.glb', 'b')
    build_sculpted_traveler(out_dir, 'passenger-c.glb', 'c')
    build_chalet(out_dir, 'chalet-a.glb', 'a')
    build_chalet(out_dir, 'chalet-b.glb', 'b')
    build_boathouse(out_dir)
    build_lighthouse(out_dir)
    build_observatory(out_dir)
    build_tunnel_portal(out_dir)
    build_level_crossing(out_dir)
    build_boulder_crag(out_dir, 'boulder-crag-a.glb', seed=101, elongated=False)
    build_boulder_crag(out_dir, 'boulder-crag-b.glb', seed=209, elongated=True)
    build_nordic_car(out_dir)


if __name__ == '__main__':
    main()
