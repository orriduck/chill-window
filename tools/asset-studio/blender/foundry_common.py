"""
Chill Window 2.0 — Blender 5.3.0 Asset Foundry Common Library.

Coordinate Convention (matching Three.js / glTF 2.0):
  All helper functions accept glTF coordinates:
    +X = Left (passenger window side in Chill Window), +Y = Up, +Z = Forward (locomotive prow).
  Vertices are converted via orthonormal Rx(+90 deg):
    (x_g, y_g, z_g) -> Blender (x_g, -z_g, y_g)
  so Blender's glTF 2.0 exporter (`export_yup=True`) round-trips positions,
  normals, UVs, and Empty transform node origins with mathematical precision.
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

M_G2B = Matrix.Rotation(math.pi * 0.5, 4, 'X')
_MAT_CACHE = {}


def g2b(v):
    """Convert glTF (x, y, z) tuple/Vector to Blender Vector(x, -z, y)."""
    return Vector((float(v[0]), -float(v[2]), float(v[1])))


def reset_scene():
    """Start from a clean metric Blender 5.3 scene and clear material caches."""
    global _MAT_CACHE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    _MAT_CACHE = {}


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _hex_to_linear_rgb(hex_color):
    h = str(hex_color).strip().lstrip('#')
    return tuple(_srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def make_pbr_material(
    name,
    hex_color,
    roughness=0.55,
    metallic=0.0,
    emissive_hex=None,
    emission_strength=0.0,
    alpha=1.0,
    double_sided=False,
    coat_weight=0.0,
):
    """
    Create & cache a clean Principled BSDF PBR material with strict dielectric vs metallic
    separation (avoiding semi-metallic plastic look).
    """
    if name in _MAT_CACHE:
        return _MAT_CACHE[name]

    mat = bpy.data.materials.new(name=name)
    if hasattr(mat, 'use_nodes') and not mat.use_nodes:
        mat.use_nodes = True
    mat.use_backface_culling = not double_sided

    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    r, g, b = _hex_to_linear_rgb(hex_color)
    bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
    bsdf.inputs['Roughness'].default_value = float(roughness)
    bsdf.inputs['Metallic'].default_value = float(metallic)

    if coat_weight > 0.0 and 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = float(coat_weight)
        if 'Coat Roughness' in bsdf.inputs:
            bsdf.inputs['Coat Roughness'].default_value = 0.14

    if alpha < 0.999:
        bsdf.inputs['Alpha'].default_value = float(alpha)

    if emissive_hex is not None and emission_strength > 0.0:
        er, eg, eb = _hex_to_linear_rgb(emissive_hex)
        bsdf.inputs['Emission Color'].default_value = (er, eg, eb, 1.0)
        bsdf.inputs['Emission Strength'].default_value = float(emission_strength)

    _MAT_CACHE[name] = mat
    return mat


def get_foundry_materials():
    """
    Canonical named material palette shared across all Wave 1 Contemporary Swiss / Nordic
    train & interior GLBs (STRICTLY NON-WOOD inside the train!).
    Runtime `CarriageBuilder` / `TrainMaterials` recognizes `theme_*`, `glass_*`, `frosted_glass`,
    `cove_led_warm`, `floor_led_dot`, `door_ready_led`, `lamp_shade_warm`, `stove_ember`,
    `headlamp_lens`, `taillamp_lens`, and `ext_swiss_red` for live theme tinting, TSL window
    frost/glow, indirect cove LEDs, and cutaway binding.
    """
    return {
        # Authentic SBB Giruno (RABe 501) & SBB EC Apm Panorama Exterior
        'ext_slate': make_pbr_material('ext_slate', '#eef2f6', roughness=0.22, metallic=0.28, coat_weight=0.45),
        'ext_slate_dark': make_pbr_material('ext_slate_dark', '#14181e', roughness=0.26, metallic=0.18, coat_weight=0.18),
        'ext_ivory': make_pbr_material('ext_ivory', '#cfd7df', roughness=0.28, metallic=0.82, coat_weight=0.12),
        'ext_swiss_red': make_pbr_material('ext_swiss_red', '#df001b', roughness=0.22, metallic=0.18, coat_weight=0.45),
        'ext_swiss_white': make_pbr_material('ext_swiss_white', '#f7f9fb', roughness=0.20, metallic=0.04, coat_weight=0.35),
        'ext_champagne': make_pbr_material('ext_champagne', '#df001b', roughness=0.22, metallic=0.18, coat_weight=0.45),
        'ext_dark_steel': make_pbr_material('ext_dark_steel', '#1e232a', roughness=0.46, metallic=0.84),
        'ext_wheel_steel': make_pbr_material('ext_wheel_steel', '#5a6470', roughness=0.28, metallic=0.92),
        'ext_rubber': make_pbr_material('ext_rubber', '#15181d', roughness=0.90, metallic=0.0),
        'ext_ceramic': make_pbr_material('ext_ceramic', '#e2e6ea', roughness=0.22, metallic=0.0),
        'ext_copper': make_pbr_material('ext_copper', '#b86b43', roughness=0.32, metallic=0.90),

        # Live-themeable 100% NON-WOOD SBB Giruno Interior Architectural Materials (Default: SBB Giruno)
        'theme_wood': make_pbr_material('theme_wood', '#e2e7ed', roughness=0.50, metallic=0.02),
        'theme_wainscot': make_pbr_material('theme_wainscot', '#edf1f5', roughness=0.54, metallic=0.02),
        'theme_floor': make_pbr_material('theme_floor', '#252a32', roughness=0.52, metallic=0.03),
        'theme_rug': make_pbr_material('theme_rug', '#2c323b', roughness=0.90, metallic=0.0),
        'theme_upholstery_primary': make_pbr_material('theme_upholstery_primary', '#464e5a', roughness=0.88, metallic=0.0),
        'theme_upholstery_secondary': make_pbr_material('theme_upholstery_secondary', '#38404b', roughness=0.88, metallic=0.0),
        'theme_headrest_accent': make_pbr_material('theme_headrest_accent', '#d60b22', roughness=0.82, metallic=0.0),
        'theme_acoustic_panel': make_pbr_material('theme_acoustic_panel', '#56606b', roughness=0.92, metallic=0.0),
        'theme_brass': make_pbr_material('theme_brass', '#cfd7e0', roughness=0.26, metallic=0.86),
        'theme_curtain': make_pbr_material('theme_curtain', '#e4e8ed', roughness=0.84, metallic=0.0, double_sided=True),
        'theme_ceiling': make_pbr_material('theme_ceiling', '#e6ebf0', roughness=0.40, metallic=0.42),

        # Authentic SBB Giruno Bistro & Restaurant Materials
        'bistro_aubergine': make_pbr_material('bistro_aubergine', '#4d2d40', roughness=0.54, metallic=0.04),
        'bistro_granite': make_pbr_material('bistro_granite', '#16191e', roughness=0.14, metallic=0.06, coat_weight=0.50),
        'bistro_table_white': make_pbr_material('bistro_table_white', '#f0f2f5', roughness=0.38, metallic=0.02),
        'bistro_table_grey': make_pbr_material('bistro_table_grey', '#cfd4da', roughness=0.36, metallic=0.02),
        'giruno_table_grey': make_pbr_material('giruno_table_grey', '#8e959e', roughness=0.36, metallic=0.04),
        'bistro_bench_anthracite': make_pbr_material('bistro_bench_anthracite', '#2b3038', roughness=0.54, metallic=0.02),
        'bistro_chair_cognac': make_pbr_material('bistro_chair_cognac', '#8f4a2e', roughness=0.58, metallic=0.02),
        'amber_window_lamp': make_pbr_material('amber_window_lamp', '#ffb84a', roughness=0.22, metallic=0.0, emissive_hex='#ff9a24', emission_strength=2.8, double_sided=True),

        # Glazing & Emissive TSL-bound slots
        'glass_window': make_pbr_material('glass_window', '#1a2632', roughness=0.06, metallic=0.06, alpha=0.24, double_sided=True),
        'glass_skylight': make_pbr_material('glass_skylight', '#1a2632', roughness=0.06, metallic=0.06, alpha=0.18, double_sided=True),
        'glass_clear': make_pbr_material('glass_clear', '#d8e6f0', roughness=0.06, metallic=0.02, alpha=0.24, double_sided=True),
        'frosted_glass': make_pbr_material('frosted_glass', '#d8e3ec', roughness=0.34, metallic=0.04, alpha=0.36, double_sided=True),
        'cove_led_warm': make_pbr_material('cove_led_warm', '#fff4e0', roughness=0.28, metallic=0.0, emissive_hex='#ffd28e', emission_strength=2.2),
        'floor_led_dot': make_pbr_material('floor_led_dot', '#fff5e4', roughness=0.20, metallic=0.0, emissive_hex='#ffda9e', emission_strength=2.0),
        'door_ready_led': make_pbr_material('door_ready_led', '#dcf8e4', roughness=0.18, metallic=0.0, emissive_hex='#7af0a8', emission_strength=2.2),
        'lamp_shade_warm': make_pbr_material('lamp_shade_warm', '#faf5ec', roughness=0.26, metallic=0.0, emissive_hex='#ffd086', emission_strength=1.9, double_sided=True),
        'lamp_filament': make_pbr_material('lamp_filament', '#fff7e6', roughness=0.14, metallic=0.0, emissive_hex='#ffe0a4', emission_strength=3.0),
        'stove_ember': make_pbr_material('stove_ember', '#281d18', roughness=0.45, metallic=0.0, emissive_hex='#ff9248', emission_strength=3.2),
        'headlamp_lens': make_pbr_material('headlamp_lens', '#f4f8ff', roughness=0.08, metallic=0.06, emissive_hex='#f4f7ff', emission_strength=3.8),
        'taillamp_lens': make_pbr_material('taillamp_lens', '#c22026', roughness=0.14, metallic=0.06, emissive_hex='#ff2e28', emission_strength=3.0),
        'cab_console_glow': make_pbr_material('cab_console_glow', '#88c4e4', roughness=0.22, metallic=0.0, emissive_hex='#74bce0', emission_strength=1.5),

        # Specialized Contemporary Swiss / Nordic Non-Wood Interior & Prop Materials
        'cast_iron': make_pbr_material('cast_iron', '#1f242b', roughness=0.46, metallic=0.76),
        'matte_aluminum': make_pbr_material('matte_aluminum', '#c6cfd8', roughness=0.26, metallic=0.86),
        'matte_slate': make_pbr_material('matte_slate', '#262c34', roughness=0.42, metallic=0.16),
        'hearth_tile': make_pbr_material('hearth_tile', '#30363e', roughness=0.44, metallic=0.04),
        'firewood_char': make_pbr_material('firewood_char', '#c2cbd4', roughness=0.36, metallic=0.55),
        'ceramic_cream': make_pbr_material('ceramic_cream', '#eef0f2', roughness=0.34, metallic=0.0),
        'ceramic_stoneware': make_pbr_material('ceramic_stoneware', '#434b54', roughness=0.46, metallic=0.0),
        'ceramic_tea': make_pbr_material('ceramic_tea', '#5a301a', roughness=0.12, metallic=0.0),
        'pastry_golden': make_pbr_material('pastry_golden', '#c48646', roughness=0.66, metallic=0.0),
        'espresso_chrome': make_pbr_material('espresso_chrome', '#d6dee6', roughness=0.16, metallic=0.94),
        'stone_top': make_pbr_material('stone_top', '#2c323a', roughness=0.38, metallic=0.04),
        'book_cover': make_pbr_material('book_cover', '#2e3c48', roughness=0.78, metallic=0.0),
        'book_pages': make_pbr_material('book_pages', '#f4f2ec', roughness=0.88, metallic=0.0),
        'terracotta': make_pbr_material('terracotta', '#dfe3e6', roughness=0.48, metallic=0.0),
        'soil_dark': make_pbr_material('soil_dark', '#2e2925', roughness=0.95, metallic=0.0),
        'fern_foliage': make_pbr_material('fern_foliage', '#2f6142', roughness=0.66, metallic=0.0, double_sided=True),
        'vinyl_black': make_pbr_material('vinyl_black', '#181c22', roughness=0.30, metallic=0.48),
        'wool_cream': make_pbr_material('wool_cream', '#e6e8ea', roughness=0.92, metallic=0.0),
        'wool_stripe': make_pbr_material('wool_stripe', '#454e58', roughness=0.92, metallic=0.0),
        'nordic_duvet': make_pbr_material('nordic_duvet', '#f5f6f8', roughness=0.88, metallic=0.0),
        'nordic_charcoal_wool': make_pbr_material('nordic_charcoal_wool', '#3b444e', roughness=0.92, metallic=0.0),
        'nightjet_collar_grey': make_pbr_material('nightjet_collar_grey', '#7c848d', roughness=0.46, metallic=0.06),
        'nightjet_water_blue': make_pbr_material('nightjet_water_blue', '#52aedc', roughness=0.14, metallic=0.02, alpha=0.72),
        'nightjet_alcove_led': make_pbr_material('nightjet_alcove_led', '#dce8ff', roughness=0.20, metallic=0.0, emissive_hex='#8cb4ff', emission_strength=2.4),
        'laptop_screen': make_pbr_material('laptop_screen', '#1e2c3a', roughness=0.14, metallic=0.06, emissive_hex='#6c96be', emission_strength=0.72),
        'graphite_pencil': make_pbr_material('graphite_pencil', '#242930', roughness=0.36, metallic=0.45),
    }


def make_group(name, pos_gltf=(0.0, 0.0, 0.0), parent=None):
    """Create a named Empty transform node at exact glTF coordinates with identity rotation & scale."""
    empty = bpy.data.objects.new(name, None)
    empty.location = g2b(pos_gltf)
    empty.rotation_euler = (0.0, 0.0, 0.0)
    empty.scale = (1.0, 1.0, 1.0)
    bpy.context.collection.objects.link(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def make_socket(name, pos_gltf=(0.0, 0.0, 0.0), rot_y=0.0, scale=1.0, parent=None, extras=None):
    """
    Create a named Blender Empty socket (`socket_*`) at exact glTF coordinates, Y-yaw rotation,
    and uniform scale so Blender geometry and Three.js runtime props share ONE single source of truth.
    """
    empty = bpy.data.objects.new(name, None)
    empty.location = g2b(pos_gltf)
    # With export_yup=True, glTF +Y yaw maps directly to Blender +Z Euler rotation.
    empty.rotation_euler = (0.0, 0.0, float(rot_y))
    s = float(scale)
    empty.scale = (s, s, s)
    if extras:
        for k, v in extras.items():
            empty[k] = v
    bpy.context.collection.objects.link(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def _gltf_xform(pos=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), scale=(1.0, 1.0, 1.0)):
    m_t = Matrix.Translation(Vector(pos))
    m_r = Euler(rot, 'XYZ').to_matrix().to_4x4()
    m_s = Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    return m_t @ m_r @ m_s


def _project_uvs_gltf(bm, uv_mode='cubic', uv_scale=1.0):
    """Assign deterministic metric UVs (1 UV unit = 1 meter at uv_scale=1.0) in glTF space (+Y up)."""
    if uv_mode == 'keep':
        return
    uv_layer = bm.loops.layers.uv.verify()
    su, sv = (float(uv_scale[0]), float(uv_scale[1])) if isinstance(uv_scale, (tuple, list)) else (float(uv_scale), float(uv_scale))

    if uv_mode in ('planar_01_xy', 'planar_01_zy', 'planar_01_xz', 'planar_01_zx'):
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        if not xs:
            return
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        min_z, max_z = min(zs), max(zs)
        dx = max(max_x - min_x, 1e-5)
        dy = max(max_y - min_y, 1e-5)
        dz = max(max_z - min_z, 1e-5)
        for f in bm.faces:
            for l in f.loops:
                p = l.vert.co
                if uv_mode == 'planar_01_xy':
                    u, v = (p.x - min_x) / dx, (p.y - min_y) / dy
                elif uv_mode == 'planar_01_zy':
                    u, v = (p.z - min_z) / dz, (p.y - min_y) / dy
                elif uv_mode == 'planar_01_zx':
                    u, v = (p.z - min_z) / dz, (p.x - min_x) / dx
                else:
                    u, v = (p.x - min_x) / dx, (p.z - min_z) / dz
                l[uv_layer].uv = (u, v)
        return

    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            p = l.vert.co
            if ay >= ax and ay >= az:
                u, v = p.x * su, p.z * sv
            elif ax >= az:
                u, v = p.z * su, p.y * sv
            else:
                u, v = p.x * su, p.y * sv
            l[uv_layer].uv = (u, v)


def _apply_shading_and_modifiers(
    obj,
    bevel=0.0,
    bevel_segments=2,
    bevel_angle_deg=30.0,
    subsurf=0,
    solidify=0.0,
    smooth=True,
    smooth_angle_deg=38.0,
):
    """Apply Blender modifiers cleanly and configure Blender 5.3 smooth-by-angle normals."""
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    if solidify != 0.0:
        mod = obj.modifiers.new('Solidify', 'SOLIDIFY')
        mod.thickness = float(abs(solidify))
        mod.offset = 0.0 if solidify > 0 else -1.0
        bpy.ops.object.modifier_apply(modifier=mod.name)

    if bevel > 0.0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = float(bevel)
        mod.segments = int(bevel_segments)
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(bevel_angle_deg)
        mod.harden_normals = False
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    if subsurf > 0:
        mod = obj.modifiers.new('Subsurf', 'SUBSURF')
        mod.levels = int(subsurf)
        mod.render_levels = int(subsurf)
        bpy.ops.object.modifier_apply(modifier=mod.name)

    mesh = obj.data
    n_polys = len(mesh.polygons)
    if n_polys > 0:
        if smooth:
            if smooth_angle_deg >= 179.0:
                mesh.polygons.foreach_set('use_smooth', [True] * n_polys)
            else:
                bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle_deg))
        else:
            mesh.polygons.foreach_set('use_smooth', [False] * n_polys)
    mesh.update()
    obj.select_set(False)


def finalize_bmesh(
    name,
    bm,
    material,
    parent=None,
    uv_mode='cubic',
    uv_scale=1.0,
    bevel=0.0,
    bevel_segments=2,
    bevel_angle_deg=30.0,
    subsurf=0,
    solidify=0.0,
    smooth=True,
    smooth_angle_deg=38.0,
    recalc_normals=True,
):
    """Project UVs in glTF space, transform to Blender space, create Object & apply modifiers."""
    if recalc_normals and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    _project_uvs_gltf(bm, uv_mode=uv_mode, uv_scale=uv_scale)

    bmesh.ops.transform(bm, matrix=M_G2B, verts=bm.verts)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    if parent is not None:
        obj.parent = parent

    _apply_shading_and_modifiers(
        obj,
        bevel=bevel,
        bevel_segments=bevel_segments,
        bevel_angle_deg=bevel_angle_deg,
        subsurf=subsurf,
        solidify=solidify,
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )
    return obj


def add_box(
    name,
    size,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    material=None,
    parent=None,
    uv_mode='cubic',
    uv_scale=1.0,
    bevel=0.008,
    bevel_segments=2,
    subsurf=0,
    smooth=True,
    smooth_angle_deg=38.0,
):
    """Add a beveled box of dimensions (sx, sy, sz) centered at glTF pos."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, size), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode=uv_mode,
        uv_scale=uv_scale,
        bevel=bevel,
        bevel_segments=bevel_segments,
        subsurf=subsurf,
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )


def add_cylinder(
    name,
    radius,
    height,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    segments=20,
    radius_top=None,
    cap_ends=True,
    material=None,
    parent=None,
    uv_mode='cubic',
    uv_scale=1.0,
    bevel=0.0,
    bevel_segments=2,
    smooth=True,
    smooth_angle_deg=44.0,
):
    """Add a vertical (+Y in glTF) cylinder or truncated cone centered at pos."""
    r1 = float(radius)
    r2 = r1 if radius_top is None else float(radius_top)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=int(segments),
        radius1=r1,
        radius2=r2,
        depth=float(height),
    )
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-math.pi * 0.5, 4, 'X'), verts=bm.verts)
    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode=uv_mode,
        uv_scale=uv_scale,
        bevel=bevel,
        bevel_segments=bevel_segments,
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )


def add_sphere(
    name,
    radius,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    scale=(1, 1, 1),
    segments=20,
    rings=14,
    material=None,
    parent=None,
    uv_mode='cubic',
    uv_scale=1.0,
):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=int(segments), v_segments=int(rings), radius=float(radius))
    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, scale), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode=uv_mode,
        uv_scale=uv_scale,
        smooth=True,
        smooth_angle_deg=180.0,
    )


def add_torus(
    name,
    major_r,
    minor_r,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    major_seg=24,
    minor_seg=10,
    arc_start=0.0,
    arc_span=math.tau,
    material=None,
    parent=None,
    uv_scale=1.0,
):
    """Full or partial torus in glTF XZ plane (axis along +Y) before rot."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    closed_major = abs(arc_span - math.tau) < 1e-4
    ring_count = major_seg if closed_major else major_seg + 1
    rings = []
    for i in range(ring_count):
        t = i / major_seg
        theta = arc_start + t * arc_span
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_seg):
            phi = (j / minor_seg) * math.tau
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            ring.append(bm.verts.new((r * ct, minor_r * sp, r * st)))
        rings.append(ring)

    seg_limit = major_seg if closed_major else major_seg
    for i in range(seg_limit):
        i_next = (i + 1) % ring_count
        for j in range(minor_seg):
            j_next = (j + 1) % minor_seg
            f = bm.faces.new((rings[i][j], rings[i_next][j], rings[i_next][j_next], rings[i][j_next]))
            u0, u1 = (i / major_seg) * uv_scale, ((i + 1) / major_seg) * uv_scale
            w0, w1 = (j / minor_seg) * uv_scale, ((j + 1) / minor_seg) * uv_scale
            for loop, uv in zip(f.loops, ((u0, w0), (u1, w0), (u1, w1), (u0, w1))):
                loop[uv_layer].uv = uv

    if not closed_major:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='keep',
        smooth=True,
        smooth_angle_deg=180.0,
    )


def add_loft(
    name,
    sections,
    closed_ring=True,
    cap_start=True,
    cap_end=True,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    scale=(1, 1, 1),
    material=None,
    parent=None,
    u_scale=1.0,
    v_scale=1.0,
    bevel=0.0,
    bevel_segments=2,
    subsurf=0,
    solidify=0.0,
    smooth=True,
    smooth_angle_deg=55.0,
):
    """Loft a smooth surface through a list of cross-section rings in glTF space."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    ring_verts = [[bm.verts.new(tuple(p)) for p in ring] for ring in sections]

    n_rings = len(ring_verts)
    n_pts = len(ring_verts[0])
    seg_count = n_pts if closed_ring else (n_pts - 1)

    for r in range(n_rings - 1):
        v0 = (r / max(1, n_rings - 1)) * v_scale
        v1 = ((r + 1) / max(1, n_rings - 1)) * v_scale
        for i in range(seg_count):
            i_next = (i + 1) % n_pts
            u0 = (i / max(1, seg_count)) * u_scale
            u1 = ((i + 1) / max(1, seg_count)) * u_scale
            a, b, c, d = ring_verts[r][i], ring_verts[r][i_next], ring_verts[r + 1][i_next], ring_verts[r + 1][i]
            if len({a, b, c, d}) == 4:
                f = bm.faces.new((a, b, c, d))
                for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    loop[uv_layer].uv = uv

    if cap_start and closed_ring and n_pts >= 3:
        try:
            f = bm.faces.new(list(reversed(ring_verts[0])))
            for loop in f.loops:
                loop[uv_layer].uv = (loop.vert.co.x * 0.5, loop.vert.co.y * 0.5)
        except ValueError:
            pass
    if cap_end and closed_ring and n_pts >= 3:
        try:
            f = bm.faces.new(ring_verts[-1])
            for loop in f.loops:
                loop[uv_layer].uv = (loop.vert.co.x * 0.5, loop.vert.co.y * 0.5)
        except ValueError:
            pass

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, scale), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='keep',
        bevel=bevel,
        bevel_segments=bevel_segments,
        subsurf=subsurf,
        solidify=solidify,
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )


def add_lathe(
    name,
    profile_ry,
    segments=28,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    scale=(1, 1, 1),
    material=None,
    parent=None,
    u_scale=1.0,
    v_scale=1.0,
    flute_count=0,
    flute_depth=0.0,
    smooth=True,
    smooth_angle_deg=55.0,
):
    """Revolve a 2D (radius, y) profile around glTF +Y, with optional decorative fluting/pleating."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    for idx, (r, y) in enumerate(profile_ry):
        ring = []
        for s in range(segments):
            ang = (s / segments) * math.tau
            rad = float(r)
            if flute_count > 0 and rad > 1e-4:
                rad += math.cos(ang * flute_count) * flute_depth
            ring.append(bm.verts.new((rad * math.cos(ang), float(y), rad * math.sin(ang))))
        rings.append(ring)

    n_prof = len(rings)
    for k in range(n_prof - 1):
        v0 = (k / max(1, n_prof - 1)) * v_scale
        v1 = ((k + 1) / max(1, n_prof - 1)) * v_scale
        for s in range(segments):
            s_next = (s + 1) % segments
            u0 = (s / segments) * u_scale
            u1 = ((s + 1) / segments) * u_scale
            a, b, c, d = rings[k][s], rings[k][s_next], rings[k + 1][s_next], rings[k + 1][s]
            f = bm.faces.new((a, b, c, d))
            for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv_layer].uv = uv

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, scale), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='keep',
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )


def add_tube(
    name,
    points,
    radius=0.02,
    radii=None,
    radial_segments=12,
    cap_ends=True,
    material=None,
    parent=None,
    u_scale=1.0,
    v_scale=2.0,
    smooth_angle_deg=180.0,
):
    """Sweep a circular cross-section (constant or variable radius) along a 3D glTF polyline."""
    pts = [Vector(p) for p in points]
    sections = []
    n = len(pts)
    prev_nrm = None
    for idx, p in enumerate(pts):
        if idx == 0:
            t = (pts[1] - pts[0]).normalized()
        elif idx == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[idx + 1] - pts[idx - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 1, 0))
        if prev_nrm is None:
            ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
            nrm = t.cross(ref).normalized()
        else:
            nrm = prev_nrm - t * prev_nrm.dot(t)
            nrm = nrm.normalized() if nrm.length > 1e-5 else prev_nrm
        binrm = t.cross(nrm).normalized()
        prev_nrm = nrm

        r = float(radii[idx]) if radii is not None else float(radius)
        ring = []
        for s in range(radial_segments):
            a = (s / radial_segments) * math.tau
            ring.append(p + (nrm * math.cos(a) + binrm * math.sin(a)) * r)
        sections.append(ring)

    return add_loft(
        name,
        sections,
        closed_ring=True,
        cap_start=cap_ends,
        cap_end=cap_ends,
        material=material,
        parent=parent,
        u_scale=u_scale,
        v_scale=v_scale,
        smooth=True,
        smooth_angle_deg=smooth_angle_deg,
    )


def add_extruded_polygon_x(
    name,
    pts_zy,
    width_x,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    material=None,
    parent=None,
    bevel=0.015,
    bevel_segments=2,
    smooth=True,
    smooth_angle_deg=42.0,
):
    """Extrude a 2D closed polygon in (z, y) symmetrically along X by width_x."""
    bm = bmesh.new()
    hw = width_x * 0.5
    ring_l = [bm.verts.new((hw, float(y), float(z))) for (z, y) in pts_zy]
    ring_r = [bm.verts.new((-hw, float(y), float(z))) for (z, y) in pts_zy]
    bm.faces.new(ring_l)
    bm.faces.new(list(reversed(ring_r)))
    n = len(pts_zy)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ring_l[i], ring_r[i], ring_r[j], ring_l[j]))

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='cubic',
        uv_scale=1.0,
        bevel=bevel,
        bevel_segments=bevel_segments,
        smooth=smooth,
        smooth_angle_deg=smooth_angle_deg,
    )


def rounded_rect_points(width, height, radius, corner_seg=5):
    """Generate 2D counter-clockwise perimeter points of a rounded rectangle centered at (0, 0)."""
    hw = width * 0.5
    hh = height * 0.5
    r = min(float(radius), hw - 1e-3, hh - 1e-3)
    corners = [
        (hw - r, hh - r, 0.0, math.pi * 0.5),
        (-hw + r, hh - r, math.pi * 0.5, math.pi),
        (-hw + r, -hh + r, math.pi, math.pi * 1.5),
        (hw - r, -hh + r, math.pi * 1.5, math.tau),
    ]
    pts = []
    for cx, cy, a0, a1 in corners:
        for k in range(corner_seg + 1):
            a = a0 + (a1 - a0) * (k / corner_seg)
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def add_rounded_frame(
    name,
    inner_w,
    inner_h,
    frame_w,
    depth,
    corner_r=0.14,
    corner_seg=5,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    material=None,
    parent=None,
    bevel=0.008,
):
    """
    Build a continuous beveled rounded-corner window/door frame lying in local XY plane
    (thickness along Z) so railway windows have authentic luxury curved brass/wood corners!
    """
    inner_pts = rounded_rect_points(inner_w, inner_h, corner_r, corner_seg)
    outer_pts = rounded_rect_points(inner_w + frame_w * 2.0, inner_h + frame_w * 2.0, corner_r + frame_w * 0.85, corner_seg)
    hd = depth * 0.5
    n = len(inner_pts)
    bm = bmesh.new()

    in_f = [bm.verts.new((x, y, hd)) for (x, y) in inner_pts]
    in_b = [bm.verts.new((x, y, -hd)) for (x, y) in inner_pts]
    out_f = [bm.verts.new((x, y, hd)) for (x, y) in outer_pts]
    out_b = [bm.verts.new((x, y, -hd)) for (x, y) in outer_pts]

    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((in_f[i], out_f[i], out_f[j], in_f[j]))
        bm.faces.new((out_b[i], in_b[i], in_b[j], out_b[j]))
        bm.faces.new((out_f[i], out_b[i], out_b[j], out_f[j]))
        bm.faces.new((in_b[i], in_f[i], in_f[j], in_b[j]))

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='cubic',
        uv_scale=1.0,
        bevel=bevel,
        bevel_segments=1,
        smooth=True,
        smooth_angle_deg=42.0,
    )


def add_rounded_pane(
    name,
    width,
    height,
    corner_r=0.14,
    corner_seg=5,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    material=None,
    parent=None,
):
    """Single-sheet rounded-corner glass pane in local XY plane with exact 0..1 planar UVs."""
    pts = rounded_rect_points(width, height, corner_r, corner_seg)
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0.0)) for (x, y) in pts]
    bm.faces.new(verts)
    _project_uvs_gltf(bm, uv_mode='planar_01_xy')
    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='keep',
        smooth=False,
        recalc_normals=False,
    )


def add_sculpted_cushion(
    name,
    size,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    crown=0.032,
    tuft_points=None,
    tuft_depth=0.016,
    material=None,
    parent=None,
    subsurf=1,
):
    """
    Build a genuinely plump, softly crowned, subdivided upholstery cushion (ZERO boxy slabs!)
    with optional button-tufting dimples along the top (+Y) surface.
    """
    sx, sy, sz = [float(v) for v in size]
    nx, ny, nz = 8, 4, 8
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=4, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # [-1, 1]
        # Soft pillowing taper near corners & edges
        r2 = min(1.0, (x * x + z * z) * 0.5)
        edge_round = math.sqrt(max(0.15, 1.0 - 0.22 * (x * x * z * z)))
        belly = (1.0 - 0.55 * r2)
        px = x * 0.5 * sx * (1.0 - 0.06 * y * y) * edge_round
        pz = z * 0.5 * sz * (1.0 - 0.06 * y * y) * edge_round
        py = y * 0.5 * sy
        if y > 0.0:
            py += crown * belly * y
        else:
            py -= crown * 0.35 * belly * (-y)

        # Optional subtle button tufting dimples on +Y face
        if tuft_points and y > 0.25:
            for (tx, tz) in tuft_points:
                d = math.hypot(px - tx, pz - tz)
                if d < 0.085:
                    dimple = math.cos((d / 0.085) * math.pi * 0.5) ** 2
                    py -= tuft_depth * dimple * y

        v.co = Vector((px, py, pz))

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='cubic',
        uv_scale=1.5,
        subsurf=subsurf,
        smooth=True,
        smooth_angle_deg=180.0,
    )


def add_wall_with_openings(
    name,
    width,
    height,
    thickness,
    holes,
    pos=(0, 0, 0),
    rot=(0, 0, 0),
    material=None,
    parent=None,
    uv_scale=0.5,
    bevel=0.008,
):
    """
    Build a manifold solid wall in local XY plane (thickness along Z) with clean rectangular cutouts
    (no boolean artifacts!). Each hole is (cx, cy, w, h).
    """
    hw, hh, ht = width * 0.5, height * 0.5, thickness * 0.5
    raw_xs = sorted(
        [-hw, hw]
        + [max(-hw, min(hw, v)) for (cx, cy, w, h) in holes for v in (cx - w * 0.5, cx + w * 0.5)]
    )
    raw_ys = sorted(
        [-hh, hh]
        + [max(-hh, min(hh, v)) for (cx, cy, w, h) in holes for v in (cy - h * 0.5, cy + h * 0.5)]
    )
    xs = [raw_xs[0]]
    for v in raw_xs[1:]:
        if v - xs[-1] > 1e-4:
            xs.append(v)
    ys = [raw_ys[0]]
    for v in raw_ys[1:]:
        if v - ys[-1] > 1e-4:
            ys.append(v)

    def is_hole(mx, my):
        for (cx, cy, w, h) in holes:
            if (cx - w * 0.5) < mx < (cx + w * 0.5) and (cy - h * 0.5) < my < (cy + h * 0.5):
                return True
        return False

    nx = len(xs) - 1
    ny = len(ys) - 1
    solid = [
        [not is_hole((xs[ix] + xs[ix + 1]) * 0.5, (ys[iy] + ys[iy + 1]) * 0.5) for iy in range(ny)]
        for ix in range(nx)
    ]

    bm = bmesh.new()
    vcache = {}

    def get_v(x, y, z):
        key = (round(x, 5), round(y, 5), round(z, 5))
        v = vcache.get(key)
        if v is None:
            v = bm.verts.new((x, y, z))
            vcache[key] = v
        return v

    def add_quad(p0, p1, p2, p3):
        try:
            bm.faces.new((get_v(*p0), get_v(*p1), get_v(*p2), get_v(*p3)))
        except ValueError:
            pass

    for ix in range(nx):
        x0, x1 = xs[ix], xs[ix + 1]
        for iy in range(ny):
            if not solid[ix][iy]:
                continue
            y0, y1 = ys[iy], ys[iy + 1]
            # Front (+Z) & Back (-Z) exterior faces
            add_quad((x0, y0, ht), (x1, y0, ht), (x1, y1, ht), (x0, y1, ht))
            add_quad((x1, y0, -ht), (x0, y0, -ht), (x0, y1, -ht), (x1, y1, -ht))
            # Left (-X), Right (+X), Bottom (-Y), Top (+Y) boundary faces only where neighbor is empty/hole
            if ix == 0 or not solid[ix - 1][iy]:
                add_quad((x0, y0, -ht), (x0, y0, ht), (x0, y1, ht), (x0, y1, -ht))
            if ix == nx - 1 or not solid[ix + 1][iy]:
                add_quad((x1, y0, ht), (x1, y0, -ht), (x1, y1, -ht), (x1, y1, ht))
            if iy == 0 or not solid[ix][iy - 1]:
                add_quad((x0, y0, -ht), (x1, y0, -ht), (x1, y0, ht), (x0, y0, ht))
            if iy == ny - 1 or not solid[ix][iy + 1]:
                add_quad((x0, y1, ht), (x1, y1, ht), (x1, y1, -ht), (x0, y1, -ht))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    bmesh.ops.transform(bm, matrix=_gltf_xform(pos, rot, (1, 1, 1)), verts=bm.verts)
    return finalize_bmesh(
        name,
        bm,
        material,
        parent=parent,
        uv_mode='cubic',
        uv_scale=uv_scale,
        bevel=bevel,
        bevel_segments=1,
        smooth=True,
        smooth_angle_deg=36.0,
    )


def merge_children_by_material():
    """
    Merge direct mesh children of each parent Empty that share the exact same material,
    preserving every named Empty node (`roof`, `wall_left`, `wheel_*`, `turntable`, etc.)
    while minimizing WebGPU draw calls!
    """
    parents = [o for o in bpy.data.objects if o.type == 'EMPTY']
    for parent in parents:
        buckets = {}
        for child in list(parent.children):
            if child.type != 'MESH':
                continue
            # Preserve meshes explicitly tagged as standalone (interactive / animated / panes)
            if child.name.startswith(('keep_', 'interactive_', 'pane_', 'wheel_', 'turntable')):
                continue
            mat_key = child.data.materials[0].name if len(child.data.materials) > 0 and child.data.materials[0] else '__none__'
            buckets.setdefault(mat_key, []).append(child)

        for mat_key, objs in buckets.items():
            if len(objs) <= 1:
                continue
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            bpy.ops.object.join()
            joined = bpy.context.view_layer.objects.active
            joined.name = f'{parent.name}_{mat_key}'
            joined.select_set(False)


def export_glb(filepath, merge_by_material=True):
    """Export the active Blender 5.3 scene to a clean binary glTF 2.0 (.glb)."""
    if merge_by_material:
        merge_children_by_material()
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(filepath),
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_extras=True,
        export_apply=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f'[Blender Foundry] Exported {os.path.relpath(filepath)} ({size_kb:.1f} KB)')
