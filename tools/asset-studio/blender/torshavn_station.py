#!/usr/bin/env python3
"""
Chill Window 2.0 — Tórshavn Turf-Roof Timber Station Hero (Faroe Islands, Blender 5.3)

Inspired by historic Tinganes & modern Faroese civic timber architecture, aligned to
TORSHAVN_ANCHOR (62.011256, -6.758143, travelBearingDeg=165.0°, platformSide='left'):
  - Canonical Track-Local Frame: +X = flatLeft (Platform 1 & station side),
    +Y = up (Railhead Y = 0.00 m), +Z = forward (SSE toward Lerwick).
  - Ground / Yviri við Strond terrace datum: Y = -0.58 m (rail +16.00 m / pad +15.42 m).
  - Heavy dark basalt/fieldstone foundation plinth & retaining base: plunges to Y = -2.00 m.
  - Platform 1: X in [+1.72, +7.60], Z in [-88.0, +88.0], exact PLATFORM_TOP_Y = +0.96 m.
  - Track 1 clear envelope: X in [-1.62, +1.62], Y in [0.05, 5.80], Z in [-100, +100].
  - Track 2 clear envelope: X in [-5.82, -2.58], Y in [0.05, 5.80], Z in [-100, +100].

Usage:
  blender -b -t 3 --factory-startup --python-exit-code 1 \
    -P tools/asset-studio/blender/torshavn_station.py -- <out.glb> <tex_dir> [preview_dir]
"""

from __future__ import annotations

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

PLATFORM_TOP_Y = 0.96
GROUND_Y = -0.58
PLINTH_BOT_Y = -2.00
RAIL_TOP_Y = 0.0

ATLAS_W = 1024.0
ATLAS_H = 512.0


def bl(x: float, y: float, z: float) -> Vector:
    """Canonical glTF (x_left, y_up, z_along) -> Blender (x_left, -z_along, y_up)."""
    return Vector((x, -z, y))


def srgb(hex_str: str, jitter: float = 0.0, rng: random.Random | None = None) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    if jitter > 0.0 and rng is not None:
        j = rng.uniform(-jitter, jitter)
        r = max(0.0, min(1.0, r + j))
        g = max(0.0, min(1.0, g + j * 0.96))
        b = max(0.0, min(1.0, b + j * 0.92))
    return (r, g, b, 1.0)


def load_packed_image(path: str, name: str, non_color: bool = False) -> bpy.types.Image:
    img = bpy.data.images.load(path, check_existing=True)
    img.name = name
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img


def make_pbr_vc_material(
    name: str,
    tex_dir: str,
    tex_prefix: str,
    normal_strength: float = 0.85,
) -> bpy.types.Material:
    """Principled BSDF combining embedded PBR albedo/MR/normal textures with vertex color tint."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"

    # Albedo texture multiplied by vertex color
    t_col = nt.nodes.new("ShaderNodeTexImage")
    t_col.image = load_packed_image(os.path.join(tex_dir, f"{tex_prefix}_albedo.png"), f"{tex_prefix}_albedo", False)

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "MULTIPLY"
    mix_col.inputs["Factor"].default_value = 1.0
    nt.links.new(t_col.outputs["Color"], mix_col.inputs[6])
    nt.links.new(vcol.outputs["Color"], mix_col.inputs[7])
    nt.links.new(mix_col.outputs[2], bsdf.inputs["Base Color"])

    # MetallicRoughness packed map (G = roughness, B = metallic)
    t_mr = nt.nodes.new("ShaderNodeTexImage")
    t_mr.image = load_packed_image(os.path.join(tex_dir, f"{tex_prefix}_mr.png"), f"{tex_prefix}_mr", True)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(t_mr.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    # Tangent-space normal map
    t_nrm = nt.nodes.new("ShaderNodeTexImage")
    t_nrm.image = load_packed_image(os.path.join(tex_dir, f"{tex_prefix}_normal.png"), f"{tex_prefix}_normal", True)
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = normal_strength
    nt.links.new(t_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_vc_material(
    name: str,
    roughness: float = 0.72,
    metallic: float = 0.0,
    emissive: tuple[float, float, float] | None = None,
    emissive_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive is not None and emissive_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_sign_material(name: str, img_path: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_packed_image(img_path, "torshavn_signs", False)
    tex.extension = "CLIP"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.34
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Metallic"].default_value = 0.06
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


class MeshBucket:
    def __init__(self, name: str, material: bpy.types.Material, uv_scale: float = 2.0):
        self.name = name
        self.material = material
        self.uv_scale = uv_scale
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new("Col")
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def _auto_uvs(self, pts_gltf: list[tuple[float, float, float]]) -> list[tuple[float, float]]:
        """Metric box-projected UVs in glTF coordinates so vertical timber & horizontal stone courses align."""
        p0, p1, p2 = Vector(pts_gltf[0]), Vector(pts_gltf[1]), Vector(pts_gltf[2])
        n = (p1 - p0).cross(p2 - p0)
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        s = 1.0 / max(self.uv_scale, 1e-4)
        if ay >= ax and ay >= az:
            # Horizontal roof/floor/paving: X vs Z
            return [(p[0] * s, p[2] * s) for p in pts_gltf]
        if ax >= az:
            # X-facing wall: Z horizontal (u), Y vertical (v)
            return [(p[2] * s, p[1] * s) for p in pts_gltf]
        # Z-facing wall: X horizontal (u), Y vertical (v)
        return [(p[0] * s, p[1] * s) for p in pts_gltf]

    def face(
        self,
        pts_gltf: list[tuple[float, float, float]],
        color: tuple[float, float, float, float] | list[tuple[float, float, float, float]],
        uvs: list[tuple[float, float]] | None = None,
    ):
        verts = [self.bm.verts.new(bl(*p)) for p in pts_gltf]
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        use_uvs = uvs if uvs is not None else self._auto_uvs(pts_gltf)
        per_vert = isinstance(color, list)
        for i, loop in enumerate(f.loops):
            loop[self.col_layer] = color[i] if per_vert else color
            loop[self.uv_layer].uv = use_uvs[i]
        return f

    def quad(self, p0, p1, p2, p3, color, uvs=None):
        return self.face([p0, p1, p2, p3], color, uvs)

    def box(
        self,
        x0: float,
        x1: float,
        y0: float,
        y1: float,
        z0: float,
        z1: float,
        color: tuple[float, float, float, float],
        bottom: bool = False,
        top: bool = True,
    ):
        v000 = (x0, y0, z0)
        v100 = (x1, y0, z0)
        v110 = (x1, y1, z0)
        v010 = (x0, y1, z0)
        v001 = (x0, y0, z1)
        v101 = (x1, y0, z1)
        v111 = (x1, y1, z1)
        v011 = (x0, y1, z1)
        if top:
            self.quad(v010, v011, v111, v110, color)  # +Y
        if bottom:
            self.quad(v000, v100, v101, v001, color)  # -Y
        self.quad(v001, v101, v111, v011, color)  # +Z
        self.quad(v100, v000, v010, v110, color)  # -Z
        self.quad(v101, v100, v110, v111, color)  # +X
        self.quad(v000, v001, v011, v010, color)  # -X

    def box_grad_y(
        self,
        x0: float,
        x1: float,
        y0: float,
        y1: float,
        z0: float,
        z1: float,
        color_bot: tuple[float, float, float, float],
        color_top: tuple[float, float, float, float],
        bottom: bool = False,
        top: bool = True,
    ):
        """Box with zero-extra-tri vertical per-vertex weathering/AO gradient (damp moss base -> weathered top)."""
        v000 = (x0, y0, z0)
        v100 = (x1, y0, z0)
        v110 = (x1, y1, z0)
        v010 = (x0, y1, z0)
        v001 = (x0, y0, z1)
        v101 = (x1, y0, z1)
        v111 = (x1, y1, z1)
        v011 = (x0, y1, z1)
        if top:
            self.quad(v010, v011, v111, v110, color_top)
        if bottom:
            self.quad(v000, v100, v101, v001, color_bot)
        self.quad(v001, v101, v111, v011, [color_bot, color_bot, color_top, color_top])
        self.quad(v100, v000, v010, v110, [color_bot, color_bot, color_top, color_top])
        self.quad(v101, v100, v110, v111, [color_bot, color_bot, color_top, color_top])
        self.quad(v000, v001, v011, v010, [color_bot, color_bot, color_top, color_top])

    def prism_ramp_z(
        self,
        x0: float,
        x1: float,
        z0: float,
        z1: float,
        y_bot: float,
        y_top0: float,
        y_top1: float,
        color: tuple[float, float, float, float],
    ):
        """Sloped ramp volume from (z0, y_top0) to (z1, y_top1) down to solid skirt y_bot."""
        self.quad((x0, y_top0, z0), (x0, y_top1, z1), (x1, y_top1, z1), (x1, y_top0, z0), color)  # top slope
        self.quad((x0, y_bot, z0), (x0, y_bot, z1), (x0, y_top1, z1), (x0, y_top0, z0), color)  # -X side
        self.quad((x1, y_bot, z1), (x1, y_bot, z0), (x1, y_top0, z0), (x1, y_top1, z1), color)  # +X side
        if y_top0 > y_bot + 0.01:
            self.quad((x1, y_bot, z0), (x0, y_bot, z0), (x0, y_top0, z0), (x1, y_top0, z0), color)  # z0 cap
        if y_top1 > y_bot + 0.01:
            self.quad((x0, y_bot, z1), (x1, y_bot, z1), (x1, y_top1, z1), (x0, y_top1, z1), color)  # z1 cap

    def beam(self, p0: tuple[float, float, float], p1: tuple[float, float, float], w: float, h: float, color):
        """Oriented rectangular timber/iron beam between two 3D glTF points."""
        a, b = Vector(p0), Vector(p1)
        d = b - a
        if d.length < 1e-4:
            return
        axis = d.normalized()
        up = Vector((0.0, 1.0, 0.0))
        if abs(axis.dot(up)) > 0.96:
            up = Vector((1.0, 0.0, 0.0))
        side = axis.cross(up).normalized()
        true_up = side.cross(axis).normalized()
        hw, hh = side * (w * 0.5), true_up * (h * 0.5)
        r0 = [tuple(a - hw - hh), tuple(a + hw - hh), tuple(a + hw + hh), tuple(a - hw + hh)]
        r1 = [tuple(b - hw - hh), tuple(b + hw - hh), tuple(b + hw + hh), tuple(b - hw + hh)]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(r0[i], r1[i], r1[j], r0[j], color)
        self.face(list(reversed(r0)), color)
        self.face(r1, color)

    def cylinder_y(self, cx: float, cz: float, y0: float, y1: float, r0: float, r1: float, segs: int, color):
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ring0.append((cx + ca * r0, y0, cz + sa * r0))
            ring1.append((cx + ca * r1, y1, cz + sa * r1))
        for i in range(segs):
            j = (i + 1) % segs
            self.quad(ring0[i], ring1[i], ring1[j], ring0[j], color)
        if r1 > 0.005:
            self.face(list(reversed(ring1)), color)
        if r0 > 0.005:
            self.face(ring0, color)

    def cylinder_x(self, cy: float, cz: float, x0: float, x1: float, r: float, segs: int, color):
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ring0.append((x0, cy + ca * r, cz + sa * r))
            ring1.append((x1, cy + ca * r, cz + sa * r))
        for i in range(segs):
            j = (i + 1) % segs
            self.quad(ring0[i], ring0[j], ring1[j], ring1[i], color)
        self.face(ring0, color)
        self.face(list(reversed(ring1)), color)

    def cylinder_z(self, cx: float, cy: float, z0: float, z1: float, r: float, segs: int, color):
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ring0.append((cx + ca * r, cy + sa * r, z0))
            ring1.append((cx + ca * r, cy + sa * r, z1))
        for i in range(segs):
            j = (i + 1) % segs
            self.quad(ring0[i], ring1[i], ring1[j], ring0[j], color)
        self.face(list(reversed(ring0)), color)
        self.face(ring1, color)

    def sign_quad(self, p0, p1, p2, p3, px0: float, py0: float, px1: float, py1: float):
        """UV-mapped sign quad using top-left pixel coordinates on 1024x512 atlas."""
        u0, u1 = px0 / ATLAS_W, px1 / ATLAS_W
        v_top = 1.0 - py0 / ATLAS_H
        v_bot = 1.0 - py1 / ATLAS_H
        self.quad(p0, p1, p2, p3, (1, 1, 1, 1), uvs=[(u0, v_bot), (u1, v_bot), (u1, v_top), (u0, v_top)])

    def finalize(self, parent: bpy.types.Object, smooth: bool = False) -> bpy.types.Object:
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        if smooth:
            for f in self.bm.faces:
                f.smooth = True
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        if len(mesh.materials) == 0:
            mesh.materials.append(self.material)
        obj = bpy.data.objects.new(self.name, mesh)
        obj.parent = parent
        bpy.context.collection.objects.link(obj)
        return obj


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_socket(parent: bpy.types.Object, name: str, x: float, y: float, z: float):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.35
    emp.location = bl(x, y, z)
    emp.parent = parent
    bpy.context.collection.objects.link(emp)
    return emp


def build_station(tex_dir: str) -> bpy.types.Object:
    rng = random.Random(6201)

    root = bpy.data.objects.new("TorshavnStation", None)
    bpy.context.collection.objects.link(root)

    # 10 draw calls total (strictly <= 10), combining embedded WebP PBR textures + crisp vertex tinting
    m_timber = make_pbr_vc_material("wood_timber_tarred", tex_dir, "tarred_timber", normal_strength=0.95)
    m_turf = make_pbr_vc_material("roof_turf", tex_dir, "living_turf", normal_strength=1.45)
    m_basalt = make_pbr_vc_material("stone_basalt", tex_dir, "basalt_stone", normal_strength=1.20)
    m_platform = make_pbr_vc_material("paving_basalt", tex_dir, "basalt_paving", normal_strength=0.75)
    m_white = make_vc_material("timber_trim_white", roughness=0.58, metallic=0.0)
    m_iron = make_vc_material("iron_dark", roughness=0.40, metallic=0.76)
    m_glass = make_vc_material("glass_glazing", roughness=0.08, metallic=0.14, alpha=0.34)
    m_glow = make_vc_material("lamp_glow", roughness=0.22, emissive=(1.0, 0.72, 0.34), emissive_strength=1.35)
    m_sign = make_sign_material("sign_board", os.path.join(tex_dir, "torshavn_signs.png"))
    # Reuse tarred_timber PBR wood grain maps (deduped at 0 extra texture bytes!) for natural oak bench grain & roughness breakup
    m_furn = make_pbr_vc_material("furniture_timber", tex_dir, "tarred_timber", normal_strength=0.45)

    basalt = MeshBucket("TorshavnBasaltPlinth", m_basalt, uv_scale=2.0)
    timber = MeshBucket("TorshavnTarredTimber", m_timber, uv_scale=1.8)
    turf = MeshBucket("TorshavnTurfRoof", m_turf, uv_scale=1.8)
    platform = MeshBucket("TorshavnPlatform", m_platform, uv_scale=2.4)
    white_trim = MeshBucket("TorshavnWhiteTrim", m_white, uv_scale=1.5)
    iron = MeshBucket("TorshavnIronwork", m_iron, uv_scale=1.0)
    glass = MeshBucket("TorshavnGlazing", m_glass, uv_scale=2.0)
    glow = MeshBucket("TorshavnWarmGlow", m_glow, uv_scale=1.0)
    signs = MeshBucket("TorshavnSignage", m_sign, uv_scale=1.0)
    furniture = MeshBucket("TorshavnPlatformFurniture", m_furn, uv_scale=0.95)

    # Authentic Tinganes & Faroe Islands color palette (sRGB vertex colors)
    C_TAR_WALL = srgb("#231F1D")         # deep black-brown coal tar timber
    C_TAR_BATTEN = srgb("#1B1816")       # slightly darker vertical battens for crisp shadow
    C_FASCIA = srgb("#1A1715")           # weathered dark fascia & bargeboards
    C_RAFTER = srgb("#7B5332")           # warm oiled Nordic timber rafters
    C_GUTTER = srgb("#5A3E26")           # weathered heartwood wooden gutter
    C_CANOPY_SOFFIT = srgb("#8C623D")    # warm cedar/larch canopy ceiling planking
    C_CANOPY_ROOF = srgb("#282E34")      # dark weathered zinc canopy top
    C_WHITE = srgb("#F3F0E7")            # crisp painted white Faroese window & corner trim
    C_OAK_INT = srgb("#C9965B")          # warm glowing Nordic oak interior panelling
    C_OAK_CEIL = srgb("#D7A96D")         # warm slatted interior ceiling
    C_BASALT_DARK = srgb("#393D42")      # heavy dark volcanic Faroese basalt plinth
    C_BASALT_MOSS_AO = srgb("#232925")   # damp mossy splash-zone base AO on basalt plinths
    C_BASALT_MID = srgb("#4B5056")       # weathered mid-tone coursed basalt
    C_BASALT_CAP = srgb("#60656A")       # dressed basalt ledge/coping
    C_PAVING = srgb("#4E5358")           # wet Nordic basalt platform flagstones
    C_COPING = srgb("#73787D")           # pale basalt platform safety coping
    C_TACTILE_YELLOW = srgb("#E0B82C")   # high-visibility safety yellow tactile warning strip
    C_IRON = srgb("#1C2126")             # matte dark architectural iron
    C_BRASS = srgb("#A88B4A")            # warm weathered brass door hardware
    C_HEATER_STEEL = srgb("#7A828A")     # satin brushed interior convector heater strip
    C_GLASS = srgb("#324E60")            # subtle cool North Atlantic glazing tint
    C_WARM_GLOW = srgb("#FFB85C")        # warm 2700K amber glow
    C_BENCH_WOOD = srgb("#826142")       # toned weathered Nordic oiled oak slats (no bright peach!)
    C_BENCH_WOOD_ALT = srgb("#735438")   # subtle slat-to-slat oak grain breakup
    C_BIN_BODY = srgb("#2A3036")         # charcoal recycling bin housing
    C_BIN_GREEN = srgb("#3B7A4A")        # glass/organic bin slot accent
    C_BIN_BLUE = srgb("#2A68A4")         # paper/plastic recycling slot accent
    C_TURF_SOIL = srgb("#2C291E")        # dark damp peat/sod soil along eave retainer

    def turf_color(u_norm: float, v_norm: float, ridge_prox: float, seed_val: float) -> tuple[float, float, float, float]:
        """Authentic weathered Faroese sod: darker damp moss/soil along eaves & valleys, olive & dry straw breakup on slopes."""
        wave = math.sin(u_norm * 7.4 + seed_val) * math.cos(v_norm * 5.6 - seed_val * 0.7)
        thatch = max(0.0, math.sin(u_norm * 13.5 - v_norm * 9.8 + seed_val * 1.9)) ** 1.6
        moss_patch = 0.5 + 0.5 * math.sin(u_norm * 10.2 + v_norm * 12.1 + seed_val * 2.3)
        # Dampness darkening right near eaves (ridge_prox -> 0) and gentle straw/olive lightening toward sun-exposed ridge
        eave_damp = 0.66 + 0.34 * min(1.0, ridge_prox * 2.2)
        r = (0.20 + 0.08 * ridge_prox + 0.04 * wave + 0.13 * thatch - 0.03 * moss_patch) * eave_damp
        g = (0.27 + 0.08 * ridge_prox + 0.045 * wave + 0.07 * thatch - 0.02 * moss_patch) * eave_damp
        b = (0.11 + 0.02 * ridge_prox + 0.015 * wave + 0.02 * thatch - 0.02 * moss_patch) * eave_damp
        return (max(0.09, min(0.46, r)), max(0.14, min(0.46, g)), max(0.05, min(0.22, b)), 1.0)

    def add_sculpted_turf_roof_z(
        x0: float,
        x1: float,
        y_eave: float,
        y_ridge: float,
        z0: float,
        z1: float,
        overhang_x: float = 0.68,
        overhang_z_neg: float = 0.55,
        overhang_z_pos: float = 0.55,
        turf_thick: float = 0.42,
        nx_half: int = 7,
        nz: int = 12,
        seed_offset: float = 0.0,
    ):
        """
        Sculpt a thick, softly contoured living green turf pitched roof seated cleanly behind
        consistent Faroese timber turf-retaining boards (torvhald) & clean dark bargeboards:
          - Rounded grass crest over the ridge (never a knife edge)
          - Smooth organic sod pillowing with damp moss darkening along eaves & dry straw breakup
          - Zero sawtooth eave overhang, zero hairline white bargeboard sliver, zero gable corner pinching!
        """
        xm = 0.5 * (x0 + x1)
        half_w = (x1 - x0) * 0.5
        slope_dy = y_ridge - y_eave
        slope = slope_dy / max(half_w, 1e-4)

        xe0 = x0 - overhang_x
        xe1 = x1 + overhang_x
        ye = y_eave - overhang_x * slope
        ze0 = z0 - overhang_z_neg
        ze1 = z1 + overhang_z_pos

        # 1. Warm timber roof boarding, consistent turf-retaining fascia (torvhald) & projecting rafters
        deck_t = 0.14
        for side in (-1, 1):
            xs = xe0 if side < 0 else xe1
            pts_top = [(xm, y_ridge, ze0), (xm, y_ridge, ze1), (xs, ye, ze1), (xs, ye, ze0)]
            pts_bot = [(p[0], p[1] - deck_t, p[2]) for p in pts_top]
            if side < 0:
                timber.quad(pts_bot[0], pts_bot[3], pts_bot[2], pts_bot[1], C_RAFTER)
                timber.quad(pts_top[0], pts_top[1], pts_top[2], pts_top[3], C_FASCIA)
            else:
                timber.quad(pts_bot[0], pts_bot[1], pts_bot[2], pts_bot[3], C_RAFTER)
                timber.quad(pts_top[0], pts_top[3], pts_top[2], pts_top[1], C_FASCIA)
            # Consistent timber turf-retaining board (torvhald) + dark drip edge along the full eave!
            timber.box(
                xs - (0.06 if side < 0 else 0.04),
                xs + (0.04 if side < 0 else 0.06),
                ye - deck_t - 0.06,
                ye + 0.19,
                ze0,
                ze1,
                C_FASCIA,
                bottom=True,
            )

        # Exposed warm timber rafters projecting to eaves (every ~1.05 m along Z)
        n_raf = max(4, int(round((z1 - z0) / 1.05)))
        for i in range(n_raf + 1):
            rz = z0 + (z1 - z0) * (i / n_raf)
            timber.beam((xm, y_ridge - 0.16, rz), (xe0 - 0.12, ye - 0.18, rz), 0.11, 0.18, C_RAFTER)
            timber.beam((xm, y_ridge - 0.16, rz), (xe1 + 0.12, ye - 0.18, rz), 0.11, 0.18, C_RAFTER)

        # Clean substantial weathered dark bargeboards on free gable verges (NO thin white sliver!)
        barge_zs = []
        if overhang_z_neg > 0.05:
            barge_zs.append(ze0 + 0.05)
        if overhang_z_pos > 0.05:
            barge_zs.append(ze1 - 0.05)
        for gz in barge_zs:
            timber.beam((xm, y_ridge + 0.10, gz), (xe0 - 0.05, ye + 0.02, gz), 0.12, 0.34, C_FASCIA)
            timber.beam((xm, y_ridge + 0.10, gz), (xe1 + 0.05, ye + 0.02, gz), 0.12, 0.34, C_FASCIA)

        # Authentic Faroese carved wooden rain gutters suspended cleanly below projecting rafter tails + iron brackets
        for side, gx in ((-1, xe0 - 0.14), (1, xe1 + 0.14)):
            gy = ye - 0.32
            timber.box(gx - 0.085, gx + 0.085, gy - 0.05, gy, ze0, ze1, C_GUTTER, bottom=True)
            timber.box(gx + side * 0.065 - 0.025, gx + side * 0.065 + 0.025, gy, gy + 0.11, ze0, ze1, C_GUTTER)
            timber.box(gx - side * 0.065 - 0.02, gx - side * 0.065 + 0.02, gy, gy + 0.09, ze0, ze1, C_GUTTER)
            n_br = max(3, int(round((z1 - z0) / 2.4)))
            for bi in range(n_br + 1):
                bz = z0 + (z1 - z0) * (bi / n_br)
                iron.box(gx - 0.095, gx + 0.095, gy - 0.075, gy - 0.04, bz - 0.02, bz + 0.02, C_IRON, bottom=True)

        # 2. Thick, softly contoured living turf blanket tucked neatly behind the torvhald retaining board
        nx_total = nx_half * 2
        grid_top: list[list[tuple[float, float, float]]] = []
        grid_bot: list[list[tuple[float, float, float]]] = []
        grid_col: list[list[tuple[float, float, float, float]]] = []

        # Seat turf flush inside the outer retaining board face so corners NEVER pinch or clip
        tx0 = xe0 - 0.03
        tx1 = xe1 + 0.03
        span_x = tx1 - tx0
        span_z = ze1 - ze0

        for iz in range(nz + 1):
            vz = iz / nz
            zz = ze0 + vz * span_z
            # Smoothly taper any slight edge pillow to 0 at gable verges so bargeboard joins stay razor-clean
            end_fade = math.sin(min(1.0, min(vz, 1.0 - vz) * 6.0) * math.pi * 0.5)
            row_t = []
            row_b = []
            row_c = []
            for ix in range(nx_total + 1):
                ux = ix / nx_total
                xx = tx0 + ux * span_x
                dist_from_ridge = abs(xx - xm)
                base_y = y_ridge - dist_from_ridge * slope

                if dist_from_ridge < 0.85:
                    t_r = 1.0 - dist_from_ridge / 0.85
                    ridge_round = -0.13 * (t_r * t_r)
                else:
                    ridge_round = 0.0

                eave_taper = math.sin(min(1.0, min(ux, 1.0 - ux) * 4.5) * math.pi * 0.5)
                contour = (
                    0.058 * math.sin(xx * 0.85 + zz * 0.55 + seed_offset)
                    + 0.038 * math.cos(xx * 1.6 - zz * 1.15 + seed_offset * 1.7)
                    + 0.022 * math.sin(zz * 2.3 + xx * 0.9 - seed_offset)
                ) * (0.35 + 0.65 * eave_taper) * (0.30 + 0.70 * end_fade)

                # Softly pillowed living sod resting cleanly above the torvhald retaining board (y = ye + 0.19)
                local_thick = turf_thick * (0.64 + 0.40 * eave_taper) + contour
                drape_x = 0.0
                if ix == 0:
                    drape_x = (-0.05 - 0.025 * math.sin(zz * 2.0 + seed_offset)) * end_fade
                elif ix == nx_total:
                    drape_x = (0.05 + 0.025 * math.cos(zz * 1.9 - seed_offset)) * end_fade

                row_t.append((xx + drape_x, base_y + ridge_round + local_thick, zz))
                # Bottom edge sits cleanly at the top of the timber retaining board (no dark drooping skirt!)
                row_b.append((xx, base_y + ridge_round + 0.12, zz))
                ridge_prox = 1.0 - abs(ux - 0.5) * 2.0
                row_c.append(turf_color(ux, vz, ridge_prox, seed_offset))

            grid_top.append(row_t)
            grid_bot.append(row_b)
            grid_col.append(row_c)

        # Smooth contoured living turf surface + clean rolled sod tuck into timber retaining boards
        for iz in range(nz):
            for ix in range(nx_total):
                p00 = grid_top[iz][ix]
                p10 = grid_top[iz][ix + 1]
                p11 = grid_top[iz + 1][ix + 1]
                p01 = grid_top[iz + 1][ix]
                c00 = grid_col[iz][ix]
                c10 = grid_col[iz][ix + 1]
                c11 = grid_col[iz + 1][ix + 1]
                c01 = grid_col[iz + 1][ix]
                turf.quad(p00, p01, p11, p10, [c00, c01, c11, c10])

            # Clean rolled mossy sod shoulder meeting the timber turf-retaining board (zero sawtooth!)
            cl0, cl1 = grid_col[iz][0], grid_col[iz + 1][0]
            cr0, cr1 = grid_col[iz][-1], grid_col[iz + 1][-1]
            turf.quad(grid_top[iz][0], grid_bot[iz][0], grid_bot[iz + 1][0], grid_top[iz + 1][0], [cl0, C_TURF_SOIL, C_TURF_SOIL, cl1])
            turf.quad(grid_top[iz + 1][-1], grid_bot[iz + 1][-1], grid_bot[iz][-1], grid_top[iz][-1], [cr1, C_TURF_SOIL, C_TURF_SOIL, cr0])

        # Clean gable end turf thickness caps sealed flush onto the bargeboards
        for ix in range(nx_total):
            c_n0, c_n1 = grid_col[0][ix], grid_col[0][ix + 1]
            c_s0, c_s1 = grid_col[nz][ix], grid_col[nz][ix + 1]
            turf.quad(grid_top[0][ix], grid_top[0][ix + 1], grid_bot[0][ix + 1], grid_bot[0][ix], [c_n0, c_n1, C_TURF_SOIL, C_TURF_SOIL])
            turf.quad(grid_top[nz][ix + 1], grid_top[nz][ix], grid_bot[nz][ix], grid_bot[nz][ix + 1], [c_s1, c_s0, C_TURF_SOIL, C_TURF_SOIL])

    def add_sculpted_turf_cross_gable_x(
        x0: float,
        x1: float,
        z0: float,
        z1: float,
        y_eave: float,
        y_ridge: float,
        overhang_z: float = 0.52,
        overhang_x: float = 0.45,
        turf_thick: float = 0.36,
    ):
        """Cross-gable living turf roof whose ridge runs along X (for the East Forecourt Entrance Porch)."""
        zm = 0.5 * (z0 + z1)
        half_w = (z1 - z0) * 0.5
        slope = (y_ridge - y_eave) / max(half_w, 1e-4)
        ze0, ze1 = z0 - overhang_z, z1 + overhang_z
        ye = y_eave - overhang_z * slope
        xe0, xe1 = x0, x1 + overhang_x

        # Rafters + clean dark bargeboards + torvhald retaining board + wooden gutters (NO white bargeboard sliver!)
        for rx in (x0 + 0.3, 0.5 * (x0 + x1), x1, xe1 - 0.08):
            timber.beam((rx, y_ridge - 0.12, zm), (rx, ye - 0.12, ze0 - 0.05), 0.09, 0.14, C_RAFTER)
            timber.beam((rx, y_ridge - 0.12, zm), (rx, ye - 0.12, ze1 + 0.05), 0.09, 0.14, C_RAFTER)
        timber.beam((xe1, y_ridge + 0.08, zm), (xe1, ye + 0.01, ze0 - 0.04), 0.11, 0.28, C_FASCIA)
        timber.beam((xe1, y_ridge + 0.08, zm), (xe1, ye + 0.01, ze1 + 0.04), 0.11, 0.28, C_FASCIA)
        # Consistent turf-retaining boards & wooden gutters along north/south porch eaves
        for side, gz in ((-1, ze0), (1, ze1)):
            timber.box(xe0, xe1 + 0.04, ye - 0.12, ye + 0.16, gz - 0.04, gz + 0.04, C_FASCIA, bottom=True)
            timber.box(xe0, xe1 + 0.04, ye - 0.26, ye - 0.14, gz + side * 0.08 - 0.06, gz + side * 0.08 + 0.06, C_GUTTER, bottom=True)

        # Contoured turf mesh along X/Z seated cleanly behind the retaining board
        nz_half, nx = 5, 5
        nz_tot = nz_half * 2
        g_top, g_bot, g_col = [], [], []
        for ix in range(nx + 1):
            ux = ix / nx
            xx = xe0 + ux * (xe1 - xe0)
            end_fade = math.sin(min(1.0, (1.0 - ux) * 5.0) * math.pi * 0.5)
            rt, rb, rc = [], [], []
            for iz in range(nz_tot + 1):
                uz = iz / nz_tot
                zz = ze0 + uz * (ze1 - ze0)
                dr = abs(zz - zm)
                by = y_ridge - dr * slope
                rr = -0.09 * ((1.0 - dr / 0.65) ** 2) if dr < 0.65 else 0.0
                et = math.sin(min(1.0, min(uz, 1.0 - uz) * 4.5) * math.pi * 0.5)
                cont = 0.04 * math.sin(zz * 1.4 + xx * 0.9 + 3.1) * (0.4 + 0.6 * end_fade)
                lt = turf_thick * (0.64 + 0.38 * et) + cont
                dz = (-0.04 if iz == 0 else (0.04 if iz == nz_tot else 0.0)) * end_fade
                rt.append((xx, by + rr + lt, zz + dz))
                rb.append((xx, by + rr + 0.10, zz))
                rc.append(turf_color(uz, ux, 1.0 - abs(uz - 0.5) * 2.0, 4.2))
            g_top.append(rt)
            g_bot.append(rb)
            g_col.append(rc)

        for ix in range(nx):
            for iz in range(nz_tot):
                turf.quad(
                    g_top[ix][iz], g_top[ix + 1][iz], g_top[ix + 1][iz + 1], g_top[ix][iz + 1],
                    [g_col[ix][iz], g_col[ix + 1][iz], g_col[ix + 1][iz + 1], g_col[ix][iz + 1]],
                )
            turf.quad(g_top[ix][0], g_bot[ix][0], g_bot[ix + 1][0], g_top[ix + 1][0], [g_col[ix][0], C_TURF_SOIL, C_TURF_SOIL, g_col[ix + 1][0]])
            turf.quad(g_top[ix + 1][-1], g_bot[ix + 1][-1], g_bot[ix][-1], g_top[ix][-1], [g_col[ix + 1][-1], C_TURF_SOIL, C_TURF_SOIL, g_col[ix][-1]])
        for iz in range(nz_tot):
            turf.quad(g_top[nx][iz], g_bot[nx][iz], g_bot[nx][iz + 1], g_top[nx][iz + 1], [g_col[nx][iz], C_TURF_SOIL, C_TURF_SOIL, g_col[nx][iz + 1]])

    def add_vertical_battens_x(x_face: float, out_dir: float, y0: float, y1: float, z0: float, z1: float, pitch: float = 0.62, skip_z: list[tuple[float, float]] | None = None):
        """Real 3D vertical board-and-batten timber ribs on an X-facing elevation."""
        x_a = min(x_face, x_face + out_dir * 0.045)
        x_b = max(x_face, x_face + out_dir * 0.045)
        z = z0 + 0.32
        while z < z1 - 0.25:
            if not skip_z or not any(a <= z <= b for a, b in skip_z):
                timber.box(x_a, x_b, y0, y1, z - 0.032, z + 0.032, C_TAR_BATTEN)
            z += pitch

    def add_vertical_battens_z(z_face: float, out_dir: float, y0: float, y_eave: float, y_ridge: float, x0: float, x1: float, pitch: float = 0.62, skip_x: list[tuple[float, float]] | None = None):
        """Real 3D vertical board-and-batten timber ribs on a Z-facing gable elevation."""
        z_a = min(z_face, z_face + out_dir * 0.045)
        z_b = max(z_face, z_face + out_dir * 0.045)
        xm = 0.5 * (x0 + x1)
        half_w = (x1 - x0) * 0.5
        x = x0 + 0.32
        while x < x1 - 0.25:
            if not skip_x or not any(a <= x <= b for a, b in skip_x):
                y_top = y_ridge - (abs(x - xm) / max(half_w, 1e-4)) * (y_ridge - y_eave) - 0.04
                if y_top > y0 + 0.15:
                    timber.box(x - 0.032, x + 0.032, y0, y_top, z_a, z_b, C_TAR_BATTEN)
            x += pitch

    def add_faroese_window_x(x_face: float, out_dir: float, zc: float, y0: float, w: float, h: float, panes_x: int = 2, panes_y: int = 3, lit: bool = True):
        """Authentic Tinganes crisp painted white multi-pane timber casement window on an X-facing wall."""
        z0, z1 = zc - w * 0.5, zc + w * 0.5
        y1 = y0 + h
        xf = x_face + out_dir * 0.055
        xa, xb = min(x_face, xf), max(x_face, xf)
        # Outer white casing + proud sill + subtle top drip header
        ft = 0.095
        white_trim.box(xa, xb, y0 - 0.08, y0 + 0.03, z0 - 0.12, z1 + 0.12, C_WHITE, bottom=True)  # sill
        white_trim.box(xa, xb + (0.03 if out_dir > 0 else 0), y1 - 0.02, y1 + 0.11, z0 - 0.12, z1 + 0.12, C_WHITE, bottom=True)  # lintel
        white_trim.box(xa, xb, y0, y1, z0 - ft, z0 + 0.02, C_WHITE)
        white_trim.box(xa, xb, y0, y1, z1 - 0.02, z1 + ft, C_WHITE)
        # Mullions & muntins
        for i in range(1, panes_x):
            zm = z0 + (z1 - z0) * (i / panes_x)
            white_trim.box(xa, xb, y0, y1, zm - 0.024, zm + 0.024, C_WHITE)
        for j in range(1, panes_y):
            ym = y0 + (y1 - y0) * (j / panes_y)
            white_trim.box(xa, xb, ym - 0.02, ym + 0.02, z0, z1, C_WHITE)
        # Recessed warm Nordic timber room backing (subtle top-down interior light gradient) + architectural glazing
        xg = x_face + out_dir * 0.028
        xbk = x_face + out_dir * 0.008
        c_room_bot = srgb("#4D3520") if lit else srgb("#1D242B")
        c_room_top = srgb("#B57B42") if lit else srgb("#29343E")
        if out_dir > 0:
            white_trim.quad((xbk, y0 + 0.02, z1 - 0.02), (xbk, y0 + 0.02, z0 + 0.02), (xbk, y1 - 0.02, z0 + 0.02), (xbk, y1 - 0.02, z1 - 0.02), [c_room_bot, c_room_bot, c_room_top, c_room_top])
            if lit:
                glow.quad((xbk + 0.004, y1 - 0.24, z1 - 0.16), (xbk + 0.004, y1 - 0.24, z0 + 0.16), (xbk + 0.004, y1 - 0.12, z0 + 0.16), (xbk + 0.004, y1 - 0.12, z1 - 0.16), C_WARM_GLOW)
            glass.quad((xg, y0 + 0.02, z1 - 0.02), (xg, y0 + 0.02, z0 + 0.02), (xg, y1 - 0.02, z0 + 0.02), (xg, y1 - 0.02, z1 - 0.02), C_GLASS)
        else:
            white_trim.quad((xbk, y0 + 0.02, z0 + 0.02), (xbk, y0 + 0.02, z1 - 0.02), (xbk, y1 - 0.02, z1 - 0.02), (xbk, y1 - 0.02, z0 + 0.02), [c_room_bot, c_room_bot, c_room_top, c_room_top])
            if lit:
                glow.quad((xbk - 0.004, y1 - 0.24, z0 + 0.16), (xbk - 0.004, y1 - 0.24, z1 - 0.16), (xbk - 0.004, y1 - 0.12, z1 - 0.16), (xbk - 0.004, y1 - 0.12, z0 + 0.16), C_WARM_GLOW)
            glass.quad((xg, y0 + 0.02, z0 + 0.02), (xg, y0 + 0.02, z1 - 0.02), (xg, y1 - 0.02, z1 - 0.02), (xg, y1 - 0.02, z0 + 0.02), C_GLASS)

    def add_faroese_window_z(z_face: float, out_dir: float, xc: float, y0: float, w: float, h: float, panes_x: int = 2, panes_y: int = 3, lit: bool = True):
        """Authentic Tinganes crisp painted white multi-pane timber casement window on a Z-facing gable."""
        x0, x1 = xc - w * 0.5, xc + w * 0.5
        y1 = y0 + h
        zf = z_face + out_dir * 0.055
        za, zb = min(z_face, zf), max(z_face, zf)
        ft = 0.095
        white_trim.box(x0 - 0.12, x1 + 0.12, y0 - 0.08, y0 + 0.03, za, zb, C_WHITE, bottom=True)
        white_trim.box(x0 - 0.12, x1 + 0.12, y1 - 0.02, y1 + 0.11, za, zb, C_WHITE, bottom=True)
        white_trim.box(x0 - ft, x0 + 0.02, y0, y1, za, zb, C_WHITE)
        white_trim.box(x1 - 0.02, x1 + ft, y0, y1, za, zb, C_WHITE)
        for i in range(1, panes_x):
            xm = x0 + (x1 - x0) * (i / panes_x)
            white_trim.box(xm - 0.024, xm + 0.024, y0, y1, za, zb, C_WHITE)
        for j in range(1, panes_y):
            ym = y0 + (y1 - y0) * (j / panes_y)
            white_trim.box(x0, x1, ym - 0.02, ym + 0.02, za, zb, C_WHITE)
        zg = z_face + out_dir * 0.028
        zbk = z_face + out_dir * 0.008
        c_room_bot = srgb("#4D3520") if lit else srgb("#1D242B")
        c_room_top = srgb("#B57B42") if lit else srgb("#29343E")
        if out_dir > 0:
            white_trim.quad((x0 + 0.02, y0 + 0.02, zbk), (x1 - 0.02, y0 + 0.02, zbk), (x1 - 0.02, y1 - 0.02, zbk), (x0 + 0.02, y1 - 0.02, zbk), [c_room_bot, c_room_bot, c_room_top, c_room_top])
            if lit:
                glow.quad((x0 + 0.16, y1 - 0.24, zbk + 0.004), (x1 - 0.16, y1 - 0.24, zbk + 0.004), (x1 - 0.16, y1 - 0.12, zbk + 0.004), (x0 + 0.16, y1 - 0.12, zbk + 0.004), C_WARM_GLOW)
            glass.quad((x0 + 0.02, y0 + 0.02, zg), (x1 - 0.02, y0 + 0.02, zg), (x1 - 0.02, y1 - 0.02, zg), (x0 + 0.02, y1 - 0.02, zg), C_GLASS)
        else:
            white_trim.quad((x1 - 0.02, y0 + 0.02, zbk), (x0 + 0.02, y0 + 0.02, zbk), (x0 + 0.02, y1 - 0.02, zbk), (x1 - 0.02, y1 - 0.02, zbk), [c_room_bot, c_room_bot, c_room_top, c_room_top])
            if lit:
                glow.quad((x1 - 0.16, y1 - 0.24, zbk - 0.004), (x0 + 0.16, y1 - 0.24, zbk - 0.004), (x0 + 0.16, y1 - 0.12, zbk - 0.004), (x1 - 0.16, y1 - 0.12, zbk - 0.004), C_WARM_GLOW)
            glass.quad((x1 - 0.02, y0 + 0.02, zg), (x0 + 0.02, y0 + 0.02, zg), (x0 + 0.02, y1 - 0.02, zg), (x1 - 0.02, y1 - 0.02, zg), C_GLASS)

    def add_wall_lantern_x(x_wall: float, out_dir: float, y: float, z: float):
        """Warm dark-iron Nordic gooseneck wall lantern."""
        # Wall backplate
        iron.box(min(x_wall, x_wall + out_dir * 0.05), max(x_wall, x_wall + out_dir * 0.05), y - 0.14, y + 0.14, z - 0.07, z + 0.07, C_IRON)
        # Bracket arm
        lx = x_wall + out_dir * 0.34
        iron.beam((x_wall, y + 0.06, z), (lx, y + 0.14, z), 0.035, 0.035, C_IRON)
        # Conical iron cap + warm glowing glass cage + bottom finial
        iron.cylinder_y(lx, z, y + 0.04, y + 0.16, 0.16, 0.04, 8, C_IRON)
        glow.cylinder_y(lx, z, y - 0.22, y + 0.04, 0.09, 0.11, 8, C_WARM_GLOW)
        iron.cylinder_y(lx, z, y - 0.27, y - 0.22, 0.03, 0.10, 8, C_IRON)

    def add_wall_lantern_z(z_wall: float, out_dir: float, x: float, y: float):
        iron.box(x - 0.07, x + 0.07, y - 0.14, y + 0.14, min(z_wall, z_wall + out_dir * 0.05), max(z_wall, z_wall + out_dir * 0.05), C_IRON)
        lz = z_wall + out_dir * 0.34
        iron.beam((x, y + 0.06, z_wall), (x, y + 0.14, lz), 0.035, 0.035, C_IRON)
        iron.cylinder_y(x, lz, y + 0.04, y + 0.16, 0.16, 0.04, 8, C_IRON)
        glow.cylinder_y(x, lz, y - 0.22, y + 0.04, 0.09, 0.11, 8, C_WARM_GLOW)
        iron.cylinder_y(x, lz, y - 0.27, y - 0.22, 0.03, 0.10, 8, C_IRON)

    def add_bollard_light(x: float, z: float, y_base: float):
        """Low dark-iron coastal bollard light with warm amber louvered glow ring."""
        iron.cylinder_y(x, z, y_base, y_base + 0.64, 0.105, 0.095, 8, C_IRON)
        glow.cylinder_y(x, z, y_base + 0.64, y_base + 0.78, 0.092, 0.092, 8, C_WARM_GLOW)
        iron.cylinder_y(x, z, y_base + 0.78, y_base + 0.88, 0.112, 0.088, 8, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 1. PLATFORM 1 (+X LEFT OF TRACK 1), BASALT RETAINING SKIRT (-2.0 m),
    #    YELLOW TACTILE WARNING STRIP, ACCESSIBLE RAMP & FORECOURT PLAZA
    # ════════════════════════════════════════════════════════════════════════
    # Main boarding platform deck: X in [+1.72, +7.60], Z in [-82.0, +82.0], top exact Y = 0.96 m
    # Heavy dark basalt retaining base plunges to Y = -2.00 m (-2.0 m skirt!) with damp mossy base AO gradient
    basalt.box_grad_y(1.74, 7.62, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.10, -82.0, 82.0, C_BASALT_MOSS_AO, C_BASALT_MID)
    # Stepped coastal basalt buttresses along outer retaining wall so sloped terrain stays rock-solid
    for bz in (-74.0, -58.0, -42.0, -26.0, 44.0, 60.0, 74.0):
        basalt.box_grad_y(7.55, 8.05, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.12, bz - 0.65, bz + 0.65, C_BASALT_MOSS_AO, C_BASALT_MID)

    # Platform top paving slab (0.10 m thick, top exactly PLATFORM_TOP_Y = 0.96 m)
    platform.box(2.08, 7.60, PLATFORM_TOP_Y - 0.10, PLATFORM_TOP_Y, -82.0, 82.0, C_PAVING)
    # Dressed light-basalt platform coping edge along Track 1 (X in [+1.72, +2.08])
    platform.box(1.72, 2.08, PLATFORM_TOP_Y - 0.10, PLATFORM_TOP_Y + 0.002, -82.0, 82.0, C_COPING)
    # Bright safety-yellow tactile warning strip (X in [+2.16, +2.56], raised +3 mm)
    platform.box(2.16, 2.56, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.004, -81.5, 81.5, C_TACTILE_YELLOW)

    # End platform ramps descending cleanly to GROUND_Y (-0.58 m) with -2.0 m basalt skirt
    platform.prism_ramp_z(1.72, 7.60, -88.0, -82.0, PLINTH_BOT_Y, GROUND_Y, PLATFORM_TOP_Y, C_PAVING)
    platform.prism_ramp_z(1.72, 7.60, 82.0, 88.0, PLINTH_BOT_Y, PLATFORM_TOP_Y, GROUND_Y, C_PAVING)

    # Low Faroese dry-stone basalt rear platform wall outside station building & ramp zones
    basalt.box(7.24, 7.62, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.72, -81.5, -18.2, C_BASALT_MID)
    basalt.box(7.20, 7.66, PLATFORM_TOP_Y + 0.72, PLATFORM_TOP_Y + 0.80, -81.5, -18.2, C_BASALT_CAP)
    basalt.box(7.24, 7.62, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.72, 36.2, 81.5, C_BASALT_MID)
    basalt.box(7.20, 7.66, PLATFORM_TOP_Y + 0.72, PLATFORM_TOP_Y + 0.80, 36.2, 81.5, C_BASALT_CAP)

    # ── Accessible Step-Free Forecourt Ramp with Dual Handrails (Z in [+16.8, +35.3]) ──
    # Connects south heated waiting hall platform (Y = +0.96 m) gently down to forecourt plaza (Y = -0.58 m)
    # Rise = 1.54 m over 18.5 m (~1:12 ADA / Nordic accessible grade!)
    ramp_x0, ramp_x1 = 7.60, 9.75
    ramp_z0, ramp_z1 = 16.8, 35.3
    # Top landing connecting Platform 1 at Z in [+15.6, +17.4]
    basalt.box(7.55, 9.85, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.10, 15.2, 17.4, C_BASALT_DARK)
    platform.box(7.55, 9.80, PLATFORM_TOP_Y - 0.10, PLATFORM_TOP_Y, 15.2, 17.4, C_PAVING)
    platform.box(7.65, 9.70, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.004, 16.2, 16.8, C_TACTILE_YELLOW)
    # Main sloped ramp deck + basalt retaining wall down to -2.0 m
    basalt.prism_ramp_z(ramp_x0 - 0.06, ramp_x1 + 0.10, ramp_z0, ramp_z1, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.10, GROUND_Y - 0.10, C_BASALT_DARK)
    platform.prism_ramp_z(ramp_x0, ramp_x1, ramp_z0, ramp_z1, GROUND_Y - 0.12, PLATFORM_TOP_Y, GROUND_Y, C_PAVING)
    # Curb upstands along both ramp edges
    platform.prism_ramp_z(ramp_x0, ramp_x0 + 0.12, ramp_z0, ramp_z1, GROUND_Y, PLATFORM_TOP_Y + 0.10, GROUND_Y + 0.10, C_COPING)
    platform.prism_ramp_z(ramp_x1 - 0.12, ramp_x1, ramp_z0, ramp_z1, GROUND_Y, PLATFORM_TOP_Y + 0.10, GROUND_Y + 0.10, C_COPING)
    # Bottom yellow tactile warning pad on forecourt landing
    platform.box(ramp_x0, ramp_x1, GROUND_Y, GROUND_Y + 0.006, ramp_z1, ramp_z1 + 0.65, C_TACTILE_YELLOW)

    # Dual-height dark-iron accessible ramp handrails (top rail +0.94 m, lower rail +0.72 m) + posts
    for hx in (ramp_x0 + 0.06, ramp_x1 - 0.06):
        iron.beam((hx, PLATFORM_TOP_Y + 0.94, ramp_z0), (hx, GROUND_Y + 0.94, ramp_z1), 0.045, 0.045, C_IRON)
        iron.beam((hx, PLATFORM_TOP_Y + 0.72, ramp_z0), (hx, GROUND_Y + 0.72, ramp_z1), 0.032, 0.032, C_IRON)
        # Level return rails at top landing & bottom landing
        iron.beam((hx, PLATFORM_TOP_Y + 0.94, 15.6), (hx, PLATFORM_TOP_Y + 0.94, ramp_z0), 0.045, 0.045, C_IRON)
        iron.beam((hx, GROUND_Y + 0.94, ramp_z1), (hx, GROUND_Y + 0.94, ramp_z1 + 0.55), 0.045, 0.045, C_IRON)
        n_posts = 9
        for pi in range(n_posts + 1):
            t = pi / n_posts
            pz = ramp_z0 + t * (ramp_z1 - ramp_z0)
            py = PLATFORM_TOP_Y + t * (GROUND_Y - PLATFORM_TOP_Y)
            iron.cylinder_y(hx, pz, py, py + 0.96, 0.026, 0.024, 6, C_IRON)
        iron.cylinder_y(hx, 15.6, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.96, 0.026, 0.024, 6, C_IRON)
        iron.cylinder_y(hx, ramp_z1 + 0.55, GROUND_Y, GROUND_Y + 0.96, 0.026, 0.024, 6, C_IRON)

    # Forecourt arrival paving plaza on town side (Yviri við Strond, +X side) at GROUND_Y = -0.58 m
    basalt.box(7.60, 21.8, PLINTH_BOT_Y, GROUND_Y - 0.08, -14.0, 38.5, C_BASALT_DARK)
    platform.box(7.60, 21.8, GROUND_Y - 0.08, GROUND_Y, -14.0, 38.5, C_PAVING)

    # ════════════════════════════════════════════════════════════════════════
    # 2. HEAVY DARK BASALT / FIELDSTONE FOUNDATION PLINTH UNDER ALL VOLUMES (-2.0 m)
    #    Zero coplanar faces + bottom-edge dampness/moss AO gradient!
    # ════════════════════════════════════════════════════════════════════════
    # Main Tinganes Hall plinth: X in [+7.10, +16.40], Z in [-10.6, +9.6], Y in [-2.00, +1.34]
    basalt.box_grad_y(7.10, 16.40, PLINTH_BOT_Y, 1.34, -10.6, 9.6, C_BASALT_MOSS_AO, C_BASALT_MID)
    basalt.box(7.02, 16.48, 1.34, 1.46, -10.68, 9.68, C_BASALT_CAP)  # weathered basalt drip ledge

    # North Gable Wing plinth: X in [+7.50, +15.20], Z in [-17.6, -10.6], Y in [-2.00, +1.30]
    basalt.box_grad_y(7.50, 15.20, PLINTH_BOT_Y, 1.30, -17.6, -10.6, C_BASALT_MOSS_AO, C_BASALT_MID)
    basalt.box(7.42, 15.28, 1.30, 1.42, -17.68, -10.60, C_BASALT_CAP)

    # South Heated Glazed Waiting Hall Pavilion plinth: X in [+6.00, +14.70], Z in [+9.5, +15.8], Y in [-2.00, +0.92]
    basalt.box_grad_y(5.96, 14.78, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.04, 9.4, 15.88, C_BASALT_MOSS_AO, C_BASALT_MID)
    # Low basalt kneewall along the south & east base of the glazed pavilion (Y = 0.96..1.34 m)
    basalt.box_grad_y(5.98, 14.72, PLATFORM_TOP_Y, 1.34, 15.48, 15.84, C_BASALT_DARK, C_BASALT_MID)
    basalt.box_grad_y(14.36, 14.72, PLATFORM_TOP_Y, 1.34, 9.5, 15.84, C_BASALT_DARK, C_BASALT_MID)

    # East Forecourt Entrance Porch plinth & basalt entry steps down to GROUND_Y (-0.58 m)
    # Strictly below PLATFORM_TOP_Y - 0.06 so the basalt coping slab on top has ZERO coplanar Z-fighting!
    basalt.box_grad_y(16.20, 18.60, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.08, -3.8, 3.8, C_BASALT_MOSS_AO, C_BASALT_MID)
    basalt.box(16.20, 18.66, PLATFORM_TOP_Y - 0.08, PLATFORM_TOP_Y, -3.86, 3.86, C_BASALT_CAP)
    # 9 crisp basalt steps descending east from X = 18.60 (Y = 0.96) to X = 21.12 (Y = -0.58)
    n_steps = 9
    for si in range(n_steps):
        sx0 = 18.60 + si * 0.28
        sy_top = PLATFORM_TOP_Y - (si + 1) * ((PLATFORM_TOP_Y - GROUND_Y) / n_steps)
        basalt.box_grad_y(sx0, sx0 + 0.30, PLINTH_BOT_Y, sy_top, -2.5, 2.5, C_BASALT_MOSS_AO, C_BASALT_MID)
    # Cheek walls & iron handrails flanking the east steps
    for sz in (-2.65, 2.65):
        basalt.box_grad_y(18.58, 21.20, GROUND_Y - 0.10, PLATFORM_TOP_Y + 0.22, sz - 0.18, sz + 0.18, C_BASALT_MOSS_AO, C_BASALT_MID)
        basalt.box(18.56, 21.22, PLATFORM_TOP_Y + 0.22, PLATFORM_TOP_Y + 0.30, sz - 0.21, sz + 0.21, C_BASALT_CAP)
        iron.beam((18.65, PLATFORM_TOP_Y + 0.92, sz), (21.10, GROUND_Y + 0.92, sz), 0.04, 0.04, C_IRON)
        iron.cylinder_y(18.65, sz, PLATFORM_TOP_Y + 0.30, PLATFORM_TOP_Y + 0.94, 0.025, 0.022, 6, C_IRON)
        iron.cylinder_y(21.10, sz, GROUND_Y, GROUND_Y + 0.94, 0.025, 0.022, 6, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 3. MAIN TINGANES STATION HALL (DARK TARRED BOARD-AND-BATTEN TIMBER + WHITE TRIM)
    # ════════════════════════════════════════════════════════════════════════
    mh_x0, mh_x1 = 7.20, 16.30
    mh_z0, mh_z1 = -10.5, 9.5
    mh_eave, mh_ridge = 4.65, 8.15
    mh_xm = 0.5 * (mh_x0 + mh_x1)

    # Rear (east) dark tarred wall, north wall, and solid platform-side sections outside glazed hall
    timber.box(15.90, mh_x1, 1.44, mh_eave, mh_z0, mh_z1, C_TAR_WALL)           # East (town) wall
    timber.box(mh_x0, mh_x1, 1.44, mh_eave, mh_z0, mh_z0 + 0.36, C_TAR_WALL)   # North gable base wall
    timber.box(mh_x0, mh_x0 + 0.38, 1.44, mh_eave, mh_z0, -6.5, C_TAR_WALL)    # Platform NW corner wall
    # Upper timber spandrel/fascia beam above platform glazed waiting hall (Y = 3.78..4.65 m)
    timber.box(mh_x0, mh_x0 + 0.42, 3.78, mh_eave, -6.5, mh_z1, C_TAR_WALL)
    # South upper gable wall above the heated glazed pavilion roof junction
    timber.box(mh_x0, mh_x1, 3.78, mh_eave, mh_z1 - 0.36, mh_z1, C_TAR_WALL)

    # Triangular dark tarred gable ends (north Z = -10.5 and south Z = +9.5)
    timber.face([(mh_x1, mh_eave, mh_z0), (mh_x0, mh_eave, mh_z0), (mh_xm, mh_ridge, mh_z0)], C_TAR_WALL)
    timber.face([(mh_x0, mh_eave, mh_z1), (mh_x1, mh_eave, mh_z1), (mh_xm, mh_ridge, mh_z1)], C_TAR_WALL)

    # Real 3D vertical board-and-batten ribs on all Main Hall elevations
    add_vertical_battens_x(mh_x1, +1.0, 1.46, mh_eave - 0.04, mh_z0, mh_z1, pitch=0.60, skip_z=[(-3.6, 3.6)])
    add_vertical_battens_x(mh_x0, -1.0, 1.46, mh_eave - 0.04, mh_z0, -6.5, pitch=0.60)
    add_vertical_battens_z(mh_z0, -1.0, 1.46, mh_eave, mh_ridge, mh_x0, mh_x1, pitch=0.62)
    add_vertical_battens_z(mh_z1, +1.0, 4.30, mh_eave, mh_ridge, mh_x0, mh_x1, pitch=0.62)

    # Crisp painted white vertical corner trim boards on Main Hall
    for cx in (mh_x0, mh_x1):
        for cz in (mh_z0, mh_z1):
            white_trim.box(cx - 0.09, cx + 0.09, 1.44, mh_eave + 0.04, cz - 0.09, cz + 0.09, C_WHITE)

    # Crisp white Faroese 6-pane casement windows on East (town) facade & upper Gables
    for wz in (-8.2, -5.6, 5.6, 8.0):
        add_faroese_window_x(mh_x1, +1.0, wz, 2.05, 1.32, 1.82, panes_x=2, panes_y=3, lit=True)
    # Upper gable windows (south gable facing arrival & north gable above wing)
    add_faroese_window_z(mh_z1, +1.0, mh_xm, 5.25, 1.65, 1.45, panes_x=3, panes_y=2, lit=True)
    add_faroese_window_z(mh_z0, -1.0, mh_xm, 5.35, 1.40, 1.25, panes_x=2, panes_y=2, lit=True)
    # Platform NW wall window
    add_faroese_window_x(mh_x0, -1.0, -8.5, 2.05, 1.25, 1.72, panes_x=2, panes_y=3, lit=True)

    # ════════════════════════════════════════════════════════════════════════
    # 4. NORTH TINGANES GABLE WING (STEPPED SILHOUETTE + BASALT CHIMNEY)
    # ════════════════════════════════════════════════════════════════════════
    nw_x0, nw_x1 = 7.60, 15.10
    nw_z0, nw_z1 = -17.5, -10.5
    nw_eave, nw_ridge = 4.15, 7.05
    nw_xm = 0.5 * (nw_x0 + nw_x1)

    timber.box(nw_x0, nw_x1, 1.40, nw_eave, nw_z0, nw_z1, C_TAR_WALL)
    timber.face([(nw_x1, nw_eave, nw_z0), (nw_x0, nw_eave, nw_z0), (nw_xm, nw_ridge, nw_z0)], C_TAR_WALL)
    add_vertical_battens_x(nw_x0, -1.0, 1.42, nw_eave - 0.04, nw_z0, nw_z1, pitch=0.60)
    add_vertical_battens_x(nw_x1, +1.0, 1.42, nw_eave - 0.04, nw_z0, nw_z1, pitch=0.60)
    add_vertical_battens_z(nw_z0, -1.0, 1.42, nw_eave, nw_ridge, nw_x0, nw_x1, pitch=0.62)

    # Crisp white corner boards + multi-pane windows on North Wing
    for cx in (nw_x0, nw_x1):
        white_trim.box(cx - 0.085, cx + 0.085, 1.40, nw_eave + 0.04, nw_z0 - 0.085, nw_z0 + 0.085, C_WHITE)
    for wz in (-15.5, -12.6):
        add_faroese_window_x(nw_x0, -1.0, wz, 1.98, 1.22, 1.62, panes_x=2, panes_y=3, lit=True)
        add_faroese_window_x(nw_x1, +1.0, wz, 1.98, 1.22, 1.62, panes_x=2, panes_y=3, lit=True)
    add_faroese_window_z(nw_z0, -1.0, nw_xm, 2.02, 1.38, 1.55, panes_x=2, panes_y=3, lit=True)
    add_faroese_window_z(nw_z0, -1.0, nw_xm, 4.75, 1.15, 1.15, panes_x=2, panes_y=2, lit=True)

    # Traditional dark basalt chimney rising cleanly through the North Wing turf roof
    basalt.box(nw_xm - 0.48, nw_xm + 0.48, 5.20, 8.25, -14.8, -13.6, C_BASALT_MID)
    basalt.box(nw_xm - 0.56, nw_xm + 0.56, 8.25, 8.42, -14.88, -13.52, C_BASALT_CAP)
    iron.cylinder_y(nw_xm, -14.2, 8.42, 8.82, 0.16, 0.14, 8, C_IRON)
    iron.cylinder_y(nw_xm, -14.2, 8.82, 8.94, 0.24, 0.06, 8, C_IRON)  # rain cowl

    # ════════════════════════════════════════════════════════════════════════
    # 5. EAST FORECOURT ENTRANCE PORCH (TOWN-SIDE ARRIVAL CROSS-GABLE)
    # ════════════════════════════════════════════════════════════════════════
    ep_x0, ep_x1 = 16.20, 18.30
    ep_z0, ep_z1 = -3.4, 3.4
    ep_eave, ep_ridge = 3.65, 5.40
    timber.box(ep_x0, ep_x1, PLATFORM_TOP_Y, ep_eave, ep_z0, ep_z0 + 0.26, C_TAR_WALL)
    timber.box(ep_x0, ep_x1, PLATFORM_TOP_Y, ep_eave, ep_z1 - 0.26, ep_z1, C_TAR_WALL)
    timber.box(ep_x1 - 0.24, ep_x1, 3.18, ep_eave, ep_z0, ep_z1, C_TAR_WALL)
    timber.face([(ep_x1, ep_eave, ep_z1), (ep_x1, ep_eave, ep_z0), (ep_x1, ep_ridge, 0.0)], C_TAR_WALL)
    # Crisp white entry portal frame & authentic recessed paneled/glazed wooden double doors (NO flat yellow slab!)
    white_trim.box(ep_x1 - 0.18, ep_x1 + 0.06, PLATFORM_TOP_Y, 3.20, -1.65, -1.48, C_WHITE)
    white_trim.box(ep_x1 - 0.18, ep_x1 + 0.06, PLATFORM_TOP_Y, 3.20, 1.48, 1.65, C_WHITE)
    white_trim.box(ep_x1 - 0.18, ep_x1 + 0.06, 3.08, 3.24, -1.65, 1.65, C_WHITE)
    white_trim.box(ep_x1 - 0.14, ep_x1 + 0.02, 2.74, 2.86, -1.52, 1.52, C_WHITE)  # door transom bar
    # Transom fanlight mullions (4 lites above double doors)
    for tz in (-0.74, 0.0, 0.74):
        white_trim.box(ep_x1 - 0.12, ep_x1 - 0.04, 2.86, 3.08, tz - 0.025, tz + 0.025, C_WHITE)
    # Recessed double wooden door leaves (seated cleanly 10 cm back inside portal reveal)
    dx_door = ep_x1 - 0.10
    # Iron threshold sill plate
    iron.box(ep_x1 - 0.18, ep_x1 + 0.04, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.04, -1.50, 1.50, C_IRON)
    # Each door leaf: dark tarred wooden stiles/rails + lower recessed timber panel + upper 6-pane white muntin glazing!
    for z_a, z_b, h_z in ((-1.46, -0.04, -0.18), (0.04, 1.46, 0.18)):
        zm_d = 0.5 * (z_a + z_b)
        # Outer white door leaf stiles & bottom/mid/top rails
        white_trim.box(dx_door - 0.06, dx_door + 0.02, PLATFORM_TOP_Y + 0.04, 2.74, z_a, z_a + 0.12, C_WHITE)
        white_trim.box(dx_door - 0.06, dx_door + 0.02, PLATFORM_TOP_Y + 0.04, 2.74, z_b - 0.12, z_b, C_WHITE)
        white_trim.box(dx_door - 0.06, dx_door + 0.02, PLATFORM_TOP_Y + 0.04, 1.72, z_a + 0.10, z_b - 0.10, C_WHITE)
        white_trim.box(dx_door - 0.06, dx_door + 0.02, 2.60, 2.74, z_a + 0.10, z_b - 0.10, C_WHITE)
        # Recessed dark-timber lower kick-panel inside white door frame
        timber.box(dx_door - 0.04, dx_door + 0.03, PLATFORM_TOP_Y + 0.16, 1.58, z_a + 0.18, z_b - 0.18, C_TAR_WALL)
        # Upper 6-pane white muntins (2 cols x 3 rows) matching trackside & gable windows
        white_trim.box(dx_door - 0.04, dx_door + 0.01, 1.72, 2.62, zm_d - 0.022, zm_d + 0.022, C_WHITE)
        for ry_m in (2.02, 2.32):
            white_trim.box(dx_door - 0.04, dx_door + 0.01, ry_m - 0.02, ry_m + 0.02, z_a + 0.10, z_b - 0.10, C_WHITE)
        # Brass/dark vertical door pull handle on each leaf
        iron.box(dx_door + 0.02, dx_door + 0.09, 1.80, 1.84, h_z - 0.02, h_z + 0.02, C_IRON)
        iron.box(dx_door + 0.02, dx_door + 0.09, 2.26, 2.30, h_z - 0.02, h_z + 0.02, C_IRON)
        iron.cylinder_y(dx_door + 0.09, h_z, 1.78, 2.32, 0.022, 0.022, 8, C_BRASS)
    # Recessed warm Nordic timber vestibule interior behind the upper door glass & fanlight (NO flat yellow slab!)
    c_vest_bot = srgb("#3E2A19")
    c_vest_top = srgb("#9E6A36")
    white_trim.quad((dx_door - 0.16, 1.70, 1.44), (dx_door - 0.16, 1.70, -1.44), (dx_door - 0.16, 3.08, -1.44), (dx_door - 0.16, 3.08, 1.44), [c_vest_bot, c_vest_bot, c_vest_top, c_vest_top])
    glow.quad((dx_door - 0.15, 2.88, 1.10), (dx_door - 0.15, 2.88, -1.10), (dx_door - 0.15, 3.00, -1.10), (dx_door - 0.15, 3.00, 1.10), C_WARM_GLOW)
    glass.quad((dx_door - 0.01, 1.72, 1.44), (dx_door - 0.01, 1.72, -1.44), (dx_door - 0.01, 3.08, -1.44), (dx_door - 0.01, 3.08, 1.44), C_GLASS)
    # Side sidelight frames
    for dz in (-2.5, 2.5):
        add_faroese_window_x(ep_x1, +1.0, dz, 1.60, 1.15, 1.55, panes_x=2, panes_y=2, lit=True)
    for cz in (ep_z0, ep_z1):
        white_trim.box(ep_x1 - 0.08, ep_x1 + 0.08, PLATFORM_TOP_Y, ep_eave, cz - 0.08, cz + 0.08, C_WHITE)
    add_wall_lantern_x(ep_x1, +1.0, 2.75, -1.85)
    add_wall_lantern_x(ep_x1, +1.0, 2.75, 1.85)

    # ════════════════════════════════════════════════════════════════════════
    # 6. ENCLOSED HEATED GLAZED WAITING HALL (WARM GLOWING INTERIOR, BENCHES,
    #    HEATER STRIPS, LIVE DEPARTURES BOARD, TIMETABLE, RECYCLING BINS!)
    # ════════════════════════════════════════════════════════════════════════
    # Spans Z in [-6.5, +15.6] along the platform side!
    # Main Hall recessed gallery (Z in [-6.5, +9.5], X in [+6.05, +15.85]) +
    # South Panoramic Glazed Pavilion (Z in [+9.5, +15.6], X in [+6.05, +14.60])
    wh_x_front = 6.05
    wh_x_back = 14.35
    wh_z0 = -6.5
    wh_z1 = 15.6
    wh_y0 = PLATFORM_TOP_Y
    wh_eave = 4.35
    wh_ridge = 7.15

    # Warm Nordic oak interior floor, rear acoustic timber wall, and warm slatted ceiling
    platform.box(wh_x_front, wh_x_back, wh_y0 - 0.04, wh_y0 + 0.015, wh_z0, wh_z1, C_BASALT_MID)
    white_trim.box(wh_x_back - 0.25, wh_x_back, wh_y0, 4.10, wh_z0, 9.5, C_OAK_INT)       # Warm oak rear wall
    white_trim.box(wh_x_front, wh_x_back, 3.80, 3.96, wh_z0, wh_z1, C_OAK_CEIL, bottom=True)  # Warm slatted ceiling
    white_trim.box(wh_x_front, wh_x_back, wh_y0, 3.90, wh_z0, wh_z0 + 0.22, C_OAK_INT)    # North interior bulkhead

    # Warm glowing recessed linear ceiling coves inside the waiting hall (visible through glass!)
    for lz_a, lz_b in ((-5.4, -0.6), (0.8, 6.2), (7.6, 14.4)):
        glow.box(wh_x_front + 1.15, wh_x_front + 1.45, 3.74, 3.81, lz_a, lz_b, C_WARM_GLOW, bottom=True)
        glow.box(wh_x_front + 3.80, wh_x_front + 4.10, 3.74, 3.81, lz_a, lz_b, C_WARM_GLOW, bottom=True)
    # Warm backlit timber wall wash strips inside the waiting hall so the interior radiates cozy amber!
    glow.box(wh_x_back - 0.34, wh_x_back - 0.24, 3.45, 3.68, -5.8, 8.8, C_WARM_GLOW, bottom=True)

    # Structural dark tarred timber posts & header beam of the glazed waiting hall facade (X = +6.05)
    timber.box(wh_x_front - 0.06, wh_x_front + 0.20, 3.74, wh_eave, wh_z0, wh_z1, C_TAR_WALL)
    # South pavilion gable timber spandrel & roof frame (Z = +15.6)
    sp_xm = 0.5 * (wh_x_front + 14.60)
    timber.box(wh_x_front, 14.60, 3.74, wh_eave, wh_z1 - 0.26, wh_z1, C_TAR_WALL)
    timber.face([(wh_x_front, wh_eave, wh_z1), (14.60, wh_eave, wh_z1), (sp_xm, wh_ridge, wh_z1)], C_TAR_WALL)
    add_vertical_battens_z(wh_z1, +1.0, wh_eave - 0.2, wh_eave, wh_ridge, wh_x_front, 14.60, pitch=0.60)
    # South pavilion east timber beam & corner trim
    timber.box(14.36, 14.64, 3.74, wh_eave, 9.5, wh_z1, C_TAR_WALL)
    for cx in (wh_x_front, 14.60):
        white_trim.box(cx - 0.08, cx + 0.08, PLATFORM_TOP_Y, wh_eave + 0.04, wh_z1 - 0.08, wh_z1 + 0.08, C_WHITE)

    # Glazed bays along Track-1 facade (X = +6.05, Z in [-6.5, +15.6]) with crisp white frames + double glass doors
    # Bay posts at Z = -6.5, -3.7, -1.0, +1.7, +4.4, +7.1, +9.8, +12.7, +15.6
    bay_zs = [-6.5, -3.7, -1.0, 1.7, 4.4, 7.1, 9.8, 12.7, 15.6]
    door_bays = {1, 5}  # Double framed glass entrance doors at [-3.7..-1.0] and [+7.1..+9.8]!
    for idx, bz in enumerate(bay_zs):
        timber.box(wh_x_front - 0.06, wh_x_front + 0.16, wh_y0, 3.78, bz - 0.11, bz + 0.11, C_TAR_BATTEN)
        white_trim.box(wh_x_front - 0.08, wh_x_front + 0.02, wh_y0, 3.74, bz - 0.06, bz + 0.06, C_WHITE)
        if idx < len(bay_zs) - 1:
            za, zb = bay_zs[idx] + 0.10, bay_zs[idx + 1] - 0.10
            # Crisp white upper transom bar (Y = 3.05 m) & top head bar (Y = 3.72 m)
            white_trim.box(wh_x_front - 0.06, wh_x_front + 0.08, 3.02, 3.12, za, zb, C_WHITE)
            white_trim.box(wh_x_front - 0.06, wh_x_front + 0.08, 3.66, 3.76, za, zb, C_WHITE)
            if idx in door_bays:
                # Framed double glass entrance doors with dark iron push handles
                zm = 0.5 * (za + zb)
                white_trim.box(wh_x_front - 0.05, wh_x_front + 0.07, wh_y0, 3.04, zm - 0.045, zm + 0.045, C_WHITE)
                white_trim.box(wh_x_front - 0.05, wh_x_front + 0.07, wh_y0, wh_y0 + 0.18, za, zb, C_WHITE)
                # Brushed iron vertical door pull bars
                for h_off in (-0.18, 0.18):
                    iron.cylinder_y(wh_x_front - 0.10, zm + h_off, wh_y0 + 0.92, wh_y0 + 1.56, 0.02, 0.02, 6, C_IRON)
                # Clear glazed door panels + transom
                glass.quad((wh_x_front, wh_y0 + 0.18, za), (wh_x_front, wh_y0 + 0.18, zb), (wh_x_front, 3.66, zb), (wh_x_front, 3.66, za), C_GLASS)
            else:
                # Full-height panoramic heated window bay with low basalt/timber sill & crisp white muntin
                basalt.box(wh_x_front - 0.04, wh_x_front + 0.18, wh_y0, wh_y0 + 0.36, za, zb, C_BASALT_MID)
                white_trim.box(wh_x_front - 0.07, wh_x_front + 0.14, wh_y0 + 0.35, wh_y0 + 0.43, za, zb, C_WHITE)
                zm = 0.5 * (za + zb)
                white_trim.box(wh_x_front - 0.04, wh_x_front + 0.04, wh_y0 + 0.42, 3.68, zm - 0.032, zm + 0.032, C_WHITE)
                glass.quad((wh_x_front, wh_y0 + 0.43, za), (wh_x_front, wh_y0 + 0.43, zb), (wh_x_front, 3.66, zb), (wh_x_front, 3.66, za), C_GLASS)
                # Subtle interior baseboard convector heater strip directly behind window sill (visible through glass!)
                iron.box(wh_x_front + 0.18, wh_x_front + 0.32, wh_y0 + 0.12, wh_y0 + 0.40, za + 0.15, zb - 0.15, C_HEATER_STEEL, bottom=True)
                # Warm subtle thermostat / convection glow slot on heater strip top
                glow.box(wh_x_front + 0.22, wh_x_front + 0.28, wh_y0 + 0.40, wh_y0 + 0.43, za + 0.28, zb - 0.28, C_WARM_GLOW)

    # South & East panoramic glazed walls of the South Waiting Hall Pavilion (Z = +15.6 & X = +14.60)
    sp_xs = [6.05, 8.90, 11.75, 14.60]
    for i, sx in enumerate(sp_xs):
        timber.box(sx - 0.10, sx + 0.10, 1.32, 3.78, wh_z1 - 0.16, wh_z1 + 0.04, C_TAR_BATTEN)
        if i < len(sp_xs) - 1:
            xa, xb = sp_xs[i] + 0.09, sp_xs[i + 1] - 0.09
            xm_b = 0.5 * (xa + xb)
            white_trim.box(xa, xb, 1.32, 1.40, wh_z1 - 0.08, wh_z1 + 0.06, C_WHITE)
            white_trim.box(xa, xb, 3.02, 3.12, wh_z1 - 0.06, wh_z1 + 0.05, C_WHITE)
            white_trim.box(xa, xb, 3.66, 3.76, wh_z1 - 0.06, wh_z1 + 0.05, C_WHITE)
            white_trim.box(xm_b - 0.03, xm_b + 0.03, 1.40, 3.68, wh_z1 - 0.05, wh_z1 + 0.04, C_WHITE)
            glass.quad((xa, 1.40, wh_z1), (xb, 1.40, wh_z1), (xb, 3.66, wh_z1), (xa, 3.66, wh_z1), C_GLASS)
            # Interior convector heater strip along south glass wall
            iron.box(xa + 0.16, xb - 0.16, wh_y0 + 0.12, wh_y0 + 0.40, wh_z1 - 0.34, wh_z1 - 0.20, C_HEATER_STEEL, bottom=True)

    # East glazed wall of South Pavilion (X = +14.60, Z in [+9.5, +15.6])
    white_trim.box(14.52, 14.66, 1.32, 1.40, 9.6, 15.5, C_WHITE)
    white_trim.box(14.52, 14.66, 3.02, 3.12, 9.6, 15.5, C_WHITE)
    white_trim.box(14.52, 14.66, 3.66, 3.76, 9.6, 15.5, C_WHITE)
    white_trim.box(14.54, 14.64, 1.40, 3.68, 12.50, 12.58, C_WHITE)
    glass.quad((14.60, 1.40, 15.5), (14.60, 1.40, 9.6), (14.60, 3.66, 9.6), (14.60, 3.66, 15.5), C_GLASS)

    # Warm dark-iron wall lanterns flanking the glazed waiting hall doors & south gable
    for lz in (-4.0, -0.7, 6.8, 10.1):
        add_wall_lantern_x(wh_x_front - 0.06, -1.0, 2.86, lz)
    add_wall_lantern_z(wh_z1, +1.0, 7.45, 2.86)
    add_wall_lantern_z(wh_z1, +1.0, 13.15, 2.86)

    # ════════════════════════════════════════════════════════════════════════
    # 7. AUTHENTIC THICK, SOFTLY CONTOURED LIVING GREEN TURF PITCHED ROOFS
    #    (Flush gable junctions: overhang ONLY on free gable ends -> zero valley pinching!)
    # ════════════════════════════════════════════════════════════════════════
    # Main Hall turf roof (free overhangs on both ends; clean bargeboards!)
    add_sculpted_turf_roof_z(mh_x0, mh_x1, mh_eave, mh_ridge, mh_z0, mh_z1, overhang_x=0.72, overhang_z_neg=0.52, overhang_z_pos=0.52, turf_thick=0.45, nx_half=6, nz=12, seed_offset=0.3)
    # North Gable Wing turf roof (tucks cleanly into Main Hall at nw_z1 = -10.50 with 0.0 overhang!)
    add_sculpted_turf_roof_z(nw_x0, nw_x1, nw_eave, nw_ridge, nw_z0, nw_z1, overhang_x=0.62, overhang_z_neg=0.50, overhang_z_pos=0.0, turf_thick=0.42, nx_half=5, nz=7, seed_offset=2.1)
    # South Heated Glazed Waiting Hall Pavilion turf roof (tucks cleanly into Main Hall at Z = 9.50 with 0.0 overhang!)
    add_sculpted_turf_roof_z(wh_x_front, 14.60, wh_eave + 0.16, wh_ridge + 0.12, 9.50, wh_z1, overhang_x=0.62, overhang_z_neg=0.0, overhang_z_pos=0.52, turf_thick=0.43, nx_half=5, nz=7, seed_offset=5.4)
    # East Forecourt Porch cross-gable turf roof
    add_sculpted_turf_cross_gable_x(ep_x0 - 0.35, ep_x1, ep_z0, ep_z1, ep_eave, ep_ridge, overhang_z=0.52, overhang_x=0.46, turf_thick=0.38)

    # ════════════════════════════════════════════════════════════════════════
    # 8. COVERED TIMBER WALKWAY CANOPY (X in [+2.15, +6.05], Z in [-35.2, +28.0])
    #    Track-clear (+2.15 > +1.62 m!) with standing-seam zinc roof ribs & flashing!
    # ════════════════════════════════════════════════════════════════════════
    can_x0, can_x1 = 2.15, 6.08
    can_z0, can_z1 = -35.2, 28.0
    can_y_track = 3.74  # High on track side so rain drains smoothly away from train to rear wooden gutter
    can_y_rear = 3.44

    # Sloped canopy roof deck: transverse standing-seam UVs (u along Z so ribs run across X!) + warm timber soffit
    uv_canopy = [(can_z0 / 1.8, can_x0 / 1.8), (can_z1 / 1.8, can_x0 / 1.8), (can_z1 / 1.8, can_x1 / 1.8), (can_z0 / 1.8, can_x1 / 1.8)]
    timber.quad(
        (can_x0, can_y_track + 0.14, can_z0),
        (can_x0, can_y_track + 0.14, can_z1),
        (can_x1, can_y_rear + 0.14, can_z1),
        (can_x1, can_y_rear + 0.14, can_z0),
        C_CANOPY_ROOF,
        uvs=uv_canopy,
    )
    timber.quad((can_x0, can_y_track, can_z1), (can_x0, can_y_track, can_z0), (can_x1, can_y_rear, can_z0), (can_x1, can_y_rear, can_z1), C_CANOPY_SOFFIT)
    # Crisp dark-zinc standing-seam roof battens & perimeter flashing cap along canopy top!
    iron.box(can_x0 - 0.05, can_x0 + 0.10, can_y_track + 0.14, can_y_track + 0.24, can_z0 - 0.06, can_z1 + 0.06, C_IRON)
    seam_z = can_z0
    while seam_z <= can_z1 + 0.05:
        iron.beam((can_x0 + 0.08, can_y_track + 0.16, seam_z), (can_x1 - 0.02, can_y_rear + 0.16, seam_z), 0.045, 0.045, C_IRON)
        seam_z += 3.2
    # Crisp dark timber fascia along track edge & canopy ends
    timber.box(can_x0 - 0.04, can_x0 + 0.06, can_y_track - 0.06, can_y_track + 0.16, can_z0, can_z1, C_FASCIA, bottom=True)
    timber.box(can_x0, can_x1, can_y_rear, can_y_track + 0.16, can_z0 - 0.06, can_z0 + 0.06, C_FASCIA, bottom=True)
    timber.box(can_x0, can_x1, can_y_rear, can_y_track + 0.16, can_z1 - 0.06, can_z1 + 0.06, C_FASCIA, bottom=True)
    # Rear wooden gutter along canopy back edge
    timber.box(can_x1 - 0.02, can_x1 + 0.14, can_y_rear - 0.14, can_y_rear + 0.02, can_z0, can_z1, C_GUTTER, bottom=True)

    # Transverse canopy beams spaced every 3.2 m (aligned with posts so mid-bays stay 100% sign-clear!)
    post_zs = [-35.2, -28.8, -22.4, -16.0, -9.6, 16.0, 22.4, 27.6]
    beam_z = can_z0
    while beam_z <= can_z1 + 0.05:
        timber.beam((can_x0 + 0.04, can_y_track - 0.08, beam_z), (can_x1 - 0.02, can_y_rear - 0.08, beam_z), 0.11, 0.16, C_RAFTER)
        beam_z += 3.2

    # Heavy laminated dark-timber canopy columns along X = +5.35 (strictly clear of waiting hall front [-9.6..+16.0]!)
    for pz in post_zs:
        # Dark iron base shoe seated cleanly on Platform 1 at PLATFORM_TOP_Y
        iron.box(5.21, 5.49, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.22, pz - 0.14, pz + 0.14, C_IRON, bottom=True)
        timber.box(5.24, 5.46, PLATFORM_TOP_Y + 0.22, can_y_rear + 0.02, pz - 0.11, pz + 0.11, C_TAR_BATTEN)
        # Angled timber knee braces supporting cantilever toward Track 1
        timber.beam((5.28, can_y_rear - 0.88, pz), (3.85, can_y_track - 0.20, pz), 0.09, 0.12, C_RAFTER)
        # Clean bracketed downspout tucked flush against back face of select north posts (removed from foreground pz=22.4!)
        if pz in (-28.8, -16.0):
            iron.cylinder_y(5.50, pz, PLATFORM_TOP_Y, can_y_rear - 0.22, 0.036, 0.036, 6, C_IRON)
            iron.beam((5.50, can_y_rear - 0.22, pz), (can_x1 + 0.06, can_y_rear - 0.10, pz), 0.06, 0.06, C_IRON)
            for by_strap in (1.55, 2.45):
                iron.box(5.44, 5.56, by_strap - 0.02, by_strap + 0.02, pz - 0.06, pz + 0.06, C_IRON)

    # Warm linear under-canopy LED strips (subtle Nordic architectural lighting)
    for lz_a, lz_b in ((-33.0, -29.6), (-20.4, -17.0), (-8.2, -4.4), (1.0, 5.4), (17.2, 21.2), (23.6, 26.8)):
        glow.box(3.85, 3.96, can_y_track - 0.18, can_y_track - 0.13, lz_a, lz_b, C_WARM_GLOW, bottom=True)

    # ════════════════════════════════════════════════════════════════════════
    # 9. MINIMAL CLEAN TÓRSHAVN ENAMEL SIGNS, LIVE DEPARTURES, TIMETABLE & CLOCK
    #    (Strictly zero beam / post clipping!)
    # ════════════════════════════════════════════════════════════════════════
    def add_enamel_board_x(x_face: float, facing: float, zc: float, y0: float, w: float, h: float, cell: tuple[float, float, float, float], frame: bool = True):
        z0, z1 = zc - w * 0.5, zc + w * 0.5
        y1 = y0 + h
        if frame:
            iron.box(
                x_face - (0.04 if facing < 0 else 0.08),
                x_face + (0.08 if facing < 0 else 0.04),
                y0 - 0.04,
                y1 + 0.04,
                z0 - 0.04,
                z1 + 0.04,
                C_IRON,
                bottom=True,
            )
        xf = x_face + facing * 0.045
        if facing < 0:  # Facing Track 1 (-X)
            signs.sign_quad((xf, y0, z0), (xf, y0, z1), (xf, y1, z1), (xf, y1, z0), *cell)
        else:  # Facing Town (+X)
            signs.sign_quad((xf, y0, z1), (xf, y0, z0), (xf, y1, z0), (xf, y1, z1), *cell)

    def add_hanging_sign_z(xc: float, zc: float, y_bot: float, y_top: float, w: float, rod_top_y: float):
        """Double-sided hanging TÓRSHAVN enamel sign suspended cleanly at canopy mid-bay (zero beam clipping)."""
        x0, x1 = xc - w * 0.5, xc + w * 0.5
        iron.box(x0 - 0.03, x1 + 0.03, y_bot - 0.03, y_top + 0.03, zc - 0.04, zc + 0.04, C_IRON, bottom=True)
        for rx in (x0 + 0.24, x1 - 0.24):
            iron.cylinder_y(rx, zc, y_top + 0.02, rod_top_y, 0.018, 0.018, 6, C_IRON)
        # +Z face (readable looking north along platform)
        signs.sign_quad((x0, y_bot, zc + 0.044), (x1, y_bot, zc + 0.044), (x1, y_top, zc + 0.044), (x0, y_top, zc + 0.044), 0, 160, 512, 320)
        # -Z face (readable looking south along platform)
        signs.sign_quad((x1, y_bot, zc - 0.044), (x0, y_bot, zc - 0.044), (x0, y_top, zc - 0.044), (x1, y_top, zc - 0.044), 0, 160, 512, 320)

    # Primary minimal clean TÓRSHAVN enamel fascia sign proudly above the canopy/waiting hall (ZERO beam clipping!)
    # Canopy top is Y = 3.88 m; mount sign cleanly at Y in [3.98, 4.62] on track-side fascia of main hall (X = 5.96 m)
    add_enamel_board_x(5.96, -1.0, 1.5, 3.98, 4.40, 0.68, (0, 0, 1024, 160))

    # Two double-sided hanging TÓRSHAVN enamel boards at exact canopy mid-bays (-25.6 m and +19.2 m)
    # Posts are at -28.8/-22.4 and +16.0/+22.4, rafters at every 3.2 m (so mid-bays -24.0 / +20.8 are strictly clear!)
    add_hanging_sign_z(3.85, -24.0, 2.86, 3.36, 1.72, can_y_track - 0.04)
    add_hanging_sign_z(3.85, 20.8, 2.86, 3.36, 1.72, can_y_track - 0.04)

    # Forecourt arrival enamel plaque above the East Entrance Porch + coordinates plaque clear of step handrail
    add_enamel_board_x(ep_x1 + 0.04, +1.0, 0.0, 3.26, 2.40, 0.44, (0, 0, 1024, 160))
    add_enamel_board_x(mh_x1 + 0.05, +1.0, -4.35, 2.15, 1.15, 0.70, (704, 320, 1024, 512))

    # Live Departures Display Board INSIDE the heated glazed waiting hall (clearly visible through glazing!)
    add_enamel_board_x(wh_x_back - 0.36, -1.0, 3.0, 2.18, 2.55, 0.84, (512, 160, 1024, 320))
    # Companion exterior/vestibule live departures board on waiting hall platform pier (Z = +11.2 m)
    add_enamel_board_x(wh_x_front - 0.08, -1.0, 11.25, 2.28, 1.92, 0.64, (512, 160, 1024, 320))

    # Illuminated Timetable Frame mounted on platform facade beside north waiting hall entrance (Z = -5.1 m)
    add_enamel_board_x(wh_x_front - 0.08, -1.0, -5.1, 1.66, 1.56, 0.92, (0, 320, 512, 512))

    # Minimalist Nordic double-sided Station Clock mounted cleanly at Z = -11.2 m (mid-bay between beams!)
    clk_x, clk_y, clk_z, clk_r = 3.95, 3.16, -11.2, 0.36
    iron.cylinder_y(clk_x, clk_z, clk_y + clk_r - 0.02, can_y_track - 0.04, 0.026, 0.026, 6, C_IRON)
    iron.cylinder_z(clk_x, clk_y, clk_z - 0.075, clk_z + 0.075, clk_r + 0.035, 16, C_IRON)
    signs.sign_quad((clk_x - clk_r, clk_y - clk_r, clk_z + 0.08), (clk_x + clk_r, clk_y - clk_r, clk_z + 0.08), (clk_x + clk_r, clk_y + clk_r, clk_z + 0.08), (clk_x - clk_r, clk_y + clk_r, clk_z + 0.08), 512, 320, 704, 512)
    signs.sign_quad((clk_x + clk_r, clk_y - clk_r, clk_z - 0.08), (clk_x - clk_r, clk_y - clk_r, clk_z - 0.08), (clk_x - clk_r, clk_y + clk_r, clk_z - 0.08), (clk_x + clk_r, clk_y + clk_r, clk_z - 0.08), 512, 320, 704, 512)

    # ════════════════════════════════════════════════════════════════════════
    # 10. LOW WIND-BREAK GLASS SCREENS & LOW BOLLARD LIGHTS ON EXPOSED PLATFORM
    # ════════════════════════════════════════════════════════════════════════
    def add_windbreak_screen(zc: float, length: float = 6.2):
        """North Atlantic coastal low wind-break glass screen (height 2.02 m) with return wings."""
        x_back = 6.65
        x_wing = 5.10
        z0, z1 = zc - length * 0.5, zc + length * 0.5
        y0, y1 = PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.02
        # Dark-iron base shoe & top rail + slender mullions
        iron.box(x_back - 0.06, x_back + 0.06, y0, y0 + 0.14, z0, z1, C_IRON, bottom=True)
        iron.box(x_back - 0.05, x_back + 0.05, y1 - 0.06, y1, z0, z1, C_IRON)
        for mz in (z0, zc - length * 0.17, zc + length * 0.17, z1):
            iron.box(x_back - 0.05, x_back + 0.05, y0, y1, mz - 0.04, mz + 0.04, C_IRON)
        # Side return wind-wings at z0 and z1
        for wz in (z0, z1):
            iron.box(x_wing, x_back, y0, y0 + 0.14, wz - 0.05, wz + 0.05, C_IRON, bottom=True)
            iron.box(x_wing, x_back, y1 - 0.06, y1, wz - 0.04, wz + 0.04, C_IRON)
            iron.box(x_wing - 0.04, x_wing + 0.04, y0, y1, wz - 0.04, wz + 0.04, C_IRON)
            glass.quad((x_wing + 0.04, y0 + 0.14, wz), (x_back - 0.04, y0 + 0.14, wz), (x_back - 0.04, y1 - 0.06, wz), (x_wing + 0.04, y1 - 0.06, wz), C_GLASS)
        # Main back glass pane
        glass.quad((x_back, y0 + 0.14, z0 + 0.04), (x_back, y0 + 0.14, z1 - 0.04), (x_back, y1 - 0.06, z1 - 0.04), (x_back, y1 - 0.06, z0 + 0.04), C_GLASS)

    for wz in (-62.0, -45.0, 44.0, 62.0):
        add_windbreak_screen(wz, length=6.0)

    # Low coastal bollard lights along exposed north/south platform + accessible ramp + forecourt plaza
    for bz in (-76.0, -68.0, -54.0, -39.0, 34.0, 52.0, 70.0, 78.0):
        add_bollard_light(3.25, bz, PLATFORM_TOP_Y)
    for fx, fz in ((11.2, 36.8), (15.0, 36.8), (19.6, 12.0), (19.6, 4.8), (19.6, -4.8), (19.6, -11.0)):
        add_bollard_light(fx, fz, GROUND_Y)

    # ════════════════════════════════════════════════════════════════════════
    # 11. PLATFORM & HEATED HALL FURNITURE (STRICTLY FLUSH AT PLATFORM_TOP_Y = 0.96 m!)
    # ════════════════════════════════════════════════════════════════════════
    def add_bench(xc: float, zc: float, length: float = 2.4, facing_track: bool = True):
        """Nordic slatted oak waiting bench with dark-iron legs seated exactly at PLATFORM_TOP_Y."""
        y0 = PLATFORM_TOP_Y
        z0, z1 = zc - length * 0.5, zc + length * 0.5
        # Legs strictly touching y0 = PLATFORM_TOP_Y
        for lz in (z0 + 0.24, z1 - 0.24):
            furniture.box(xc - 0.26, xc + 0.26, y0, y0 + 0.44, lz - 0.04, lz + 0.04, C_IRON, bottom=True)
            back_x = xc + 0.22 if facing_track else xc - 0.22
            furniture.box(back_x - 0.035, back_x + 0.035, y0 + 0.44, y0 + 0.88, lz - 0.035, lz + 0.035, C_IRON)
        # Toned weathered Nordic oak seat slats with subtle per-slat tonal & grain breakup
        for si_s, sx in enumerate((-0.16, 0.0, 0.16)):
            slat_col = C_BENCH_WOOD if si_s != 1 else C_BENCH_WOOD_ALT
            furniture.box(xc + sx - 0.065, xc + sx + 0.065, y0 + 0.44, y0 + 0.50, z0, z1, slat_col, bottom=True)
        # Slatted oak backrest
        bx = xc + 0.19 if facing_track else xc - 0.19
        for si_b, sy in enumerate((0.64, 0.80)):
            back_col = C_BENCH_WOOD_ALT if si_b == 0 else C_BENCH_WOOD
            furniture.box(bx - 0.03, bx + 0.03, y0 + sy - 0.055, y0 + sy + 0.055, z0, z1, back_col)

    def add_recycling_station(xc: float, zc: float):
        """Twin segregated Nordic trash & recycling bin unit strictly seated at PLATFORM_TOP_Y."""
        y0 = PLATFORM_TOP_Y
        # Base plinth + dual charcoal housings
        furniture.box(xc - 0.24, xc + 0.24, y0, y0 + 0.92, zc - 0.44, zc + 0.44, C_BIN_BODY, bottom=True)
        # Warm oak front trim panel
        furniture.box(xc - 0.26, xc - 0.22, y0 + 0.10, y0 + 0.72, zc - 0.40, zc + 0.40, C_BENCH_WOOD)
        # Color-coded recycling hood slots (Blue = Paper/Plastic, Green = Organic/General)
        furniture.box(xc - 0.25, xc + 0.25, y0 + 0.92, y0 + 1.02, zc - 0.42, zc - 0.02, C_BIN_BLUE)
        furniture.box(xc - 0.25, xc + 0.25, y0 + 0.92, y0 + 1.02, zc + 0.02, zc + 0.42, C_BIN_GREEN)

    # Interior benches inside the heated glazed waiting hall (visible through the glazing!)
    for bz in (-4.8, 0.4, 5.6, 12.2):
        add_bench(8.25, bz, length=2.4, facing_track=True)
    # Interior recycling/trash station inside the south vestibule
    add_recycling_station(7.15, 14.35)

    # Platform benches under the covered timber walkway canopy
    for bz in (-31.5, -19.2, 18.8, 25.0):
        add_bench(5.85, bz, length=2.4, facing_track=True)
    # Platform benches sheltered behind the 4 low wind-break glass screens
    for bz in (-62.0, -45.0, 44.0, 62.0):
        add_bench(6.05, bz, length=2.6, facing_track=True)

    # Platform segregated trash & recycling bins beside entrances & canopy ends
    for rx, rz in ((5.55, -7.8), (5.55, 14.4), (5.55, -27.5)):
        add_recycling_station(rx, rz)

    # Finalize all 10 meshes (smooth normals on sculpted living turf roof!)
    for bucket, sm in (
        (basalt, False),
        (timber, False),
        (turf, True),
        (platform, False),
        (white_trim, False),
        (iron, False),
        (glass, False),
        (glow, False),
        (signs, False),
        (furniture, False),
    ):
        bucket.finalize(root, smooth=sm)

    # Required Chill Window sockets (matching station-craft contract, canopy light pool <= 2)
    add_socket(root, "socket_sign_0", 5.96, 4.32, 1.5)
    add_socket(root, "socket_sign_1", 3.85, 3.11, -24.0)
    add_socket(root, "socket_sign_2", 3.85, 3.11, 20.8)
    add_socket(root, "socket_clock_0", clk_x, clk_y, clk_z)
    add_socket(root, "socket_canopy_light_0", 3.90, 3.45, -18.0)
    add_socket(root, "socket_canopy_light_1", 3.90, 3.45, 4.5)
    for i, tz in enumerate((-14.0, -2.4, 8.2, 22.0)):
        add_socket(root, f"socket_traveler_{i}", 3.75, PLATFORM_TOP_Y, tz)
    # Tight OSM exclusion box corners around station hall + forecourt footprint
    for i, (ex, ez) in enumerate(((1.5, -20.0), (22.0, -20.0), (22.0, 38.5), (1.5, 38.5))):
        add_socket(root, f"socket_exclude_main_{i}", ex, GROUND_Y, ez)

    return root


def add_preview_context():
    """Temporary studio coastal terrain, ballast & twin tracks ONLY for Cycles previews (never exported)."""
    col = bpy.data.collections.new("PreviewContext")
    bpy.context.scene.collection.children.link(col)

    def studio_box(name, x0, x1, y0, y1, z0, z1, hex_color, rough=0.88):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = x1 - x0, z1 - z0, y1 - y0
        cx, cy, cz = 0.5 * (x0 + x1), -0.5 * (z0 + z1), 0.5 * (y0 + y1)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=bm.verts)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mat = bpy.data.materials.new(name + "_mat")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        c = srgb(hex_color)
        bsdf.inputs["Base Color"].default_value = (c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        col.objects.link(obj)
        return obj

    # Sloped Faroese moorland & dark basalt coastal shelf (shows off the -2.0 m basalt skirt cleanly!)
    studio_box("FaroeMoorland", -180, 180, GROUND_Y - 1.4, GROUND_Y - 0.02, -180, 180, "#4E5F3E", 0.94)
    # Yviri við Strond coastal asphalt road east of forecourt
    studio_box("YviriVidStrondRoad", 21.8, 30.0, GROUND_Y - 0.05, GROUND_Y, -140, 140, "#3C4045", 0.84)
    # Dark crushed basalt track ballast bed for Track 1 (X=0) & Track 2 (X=-4.20)
    studio_box("BallastBed", -6.4, 2.0, GROUND_Y - 0.04, -0.14, -140, 140, "#4A4C4F", 0.92)
    # Twin standard-gauge running rails (1.435 m gauge) on Track 1 (X=0) & Track 2 (X=-4.20)
    for tx in (0.0, -4.20):
        for off in (-0.7175, 0.7175):
            studio_box(f"Rail_{tx}_{off}", tx + off - 0.04, tx + off + 0.04, -0.14, 0.0, -140, 140, "#868D94", 0.34)
    return col


def render_previews(preview_dir: str):
    os.makedirs(preview_dir, exist_ok=True)
    ctx_col = add_preview_context()

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "AgX"

    # Atmospheric North Atlantic late-afternoon coastal light (dramatic raking sun + cool blue maritime sky!)
    scene.view_settings.exposure = -1.65
    world = bpy.data.worlds.new("FaroeseSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(17.5)
    sky.sun_rotation = math.radians(248.0)  # Low warm sun raking across track-side timber & turf roof!
    sky.air_density = 1.25
    bg.inputs["Strength"].default_value = 0.22
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Soft cool maritime fill from east-north-east so town-side gable & turf tufts read crisply
    fill_data = bpy.data.lights.new("MaritimeFill", type="AREA")
    fill_data.energy = 7500.0
    fill_data.size = 20.0
    fill_data.color = (0.80, 0.90, 1.0)
    fill_obj = bpy.data.objects.new("MaritimeFill", fill_data)
    fill_obj.location = bl(32.0, 16.0, -16.0)
    fill_obj.rotation_euler = (bl(10.0, 3.5, -2.0) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()
    ctx_col.objects.link(fill_obj)

    # Warm amber interior area lamps INSIDE the heated waiting hall (preview only) so glazing glows authentically!
    for idx, (ix, iz) in enumerate(((9.5, -2.0), (9.5, 5.0), (9.5, 12.2))):
        il = bpy.data.lights.new(f"WarmHall_{idx}", type="AREA")
        il.energy = 1150.0
        il.size = 3.6
        il.color = (1.0, 0.74, 0.38)
        io_obj = bpy.data.objects.new(f"WarmHall_{idx}", il)
        io_obj.location = bl(ix, 3.55, iz)
        io_obj.rotation_euler = (bl(ix - 1.5, 1.3, iz) - io_obj.location).to_track_quat("-Z", "Y").to_euler()
        ctx_col.objects.link(io_obj)

    # Gentle under-canopy warm bounce for platform shot readability
    cf_data = bpy.data.lights.new("CanopyBounce", type="AREA")
    cf_data.energy = 280.0
    cf_data.size = 4.5
    cf_data.color = (1.0, 0.84, 0.62)
    cf_obj = bpy.data.objects.new("CanopyBounce", cf_data)
    cf_obj.location = bl(4.2, 3.1, 14.0)
    cf_obj.rotation_euler = (bl(6.2, 2.2, 5.0) - cf_obj.location).to_track_quat("-Z", "Y").to_euler()
    ctx_col.objects.link(cf_obj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    ctx_col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(
        filename: str,
        eye: tuple[float, float, float],
        target: tuple[float, float, float],
        lens: float = 32.0,
        ortho_scale: float | None = None,
        roll_90: bool = False,
    ):
        cam_obj.location = bl(*eye)
        aim = bl(*target) - cam_obj.location
        cam_obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
        if roll_90:
            cam_obj.rotation_euler.z += math.pi * 0.5
        if ortho_scale is not None:
            cam_data.type = "ORTHO"
            cam_data.ortho_scale = ortho_scale
        else:
            cam_data.type = "PERSP"
            cam_data.lens = lens
        scene.render.filepath = os.path.join(preview_dir, filename)
        bpy.ops.render.render(write_still=True)
        print(f"[torshavn-preview] Rendered {scene.render.filepath}")

    # 1. Hero 3/4 exterior (track-and-platform side showing Tinganes turf roofs, tarred timber, heated hall, canopy, ramp & twin rails)
    shoot("torshavn_01_exterior_3q.jpg", eye=(-13.5, 7.6, 36.5), target=(8.2, 3.2, 2.5), lens=32.0)
    # 2. Platform & heated glazed waiting hall close-up (eye-level showing uncropped hanging TÓRSHAVN sign, warm amber interior, benches, departures board, ramp, tactile strip & canopy)
    shoot("torshavn_02_platform_heated_hall.jpg", eye=(3.45, 2.22, 27.6), target=(6.15, 2.48, 4.0), lens=28.0)
    # 3. Turf roof & Tinganes gable craftsmanship close-up (thick contoured mossy turf overhang + edge tufts, warm timber rafters, wooden gutters, dark board-and-batten, white trim & basalt plinth)
    shoot("torshavn_03_turf_gable_detail.jpg", eye=(24.8, 4.5, -18.2), target=(12.2, 3.8, -3.5), lens=35.0)
    # 4. Top-down orthographic footprint (rotated horizontally so full 176 m platform + stepped turf roofs + ramp + dual track clearance fill frame)
    shoot("torshavn_04_topdown_footprint.jpg", eye=(6.0, 120.0, 0.0), target=(6.0, 0.0, 0.0), ortho_scale=194.0, roll_90=True)


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    if len(args) < 2:
        raise SystemExit("Usage: torshavn_station.py -- <out.glb> <tex_dir> [preview_dir]")
    out_glb, tex_dir = args[0], args[1]
    preview_dir = args[2] if len(args) >= 3 else None

    clear_scene()
    build_station(tex_dir)

    os.makedirs(os.path.dirname(out_glb) or ".", exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
    )
    print(f"[torshavn-station] Exported raw GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")

    if preview_dir:
        render_previews(preview_dir)


if __name__ == "__main__":
    main()
