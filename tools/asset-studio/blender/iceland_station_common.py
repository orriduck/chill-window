#!/usr/bin/env python3
"""
Shared Blender 5.3 geometry, PBR material, furniture, signage, and Cycles preview
toolkit for Chill Window 2.0 Icelandic Nordic modern stations (`Reykjavík` & `Höfn`).

Canonical Chill Window track-local frame:
  +X = flatLeft, +Y = up, +Z = forward (direction of travel)
  Railhead datum Y = 0.00 m, Platform top Y = 0.96 m, Plinth footing plunge <= -2.0 m.
"""

from __future__ import annotations

import math
import os
import random

import bmesh
import bpy
from mathutils import Vector

PLATFORM_TOP_Y = 0.96
RAIL_TOP_Y = 0.0
PLINTH_BOT_Y = -2.40  # Strictly <= -2.0 m footing skirt so zero floating on any coastal terrain

ATLAS_W = 1024.0
ATLAS_H = 512.0

# Exact pixel rectangles (x0, y0, x1, y1) matching generate-iceland-textures.py
UV_MAIN_SIGN = (0, 0, 1024, 150)
UV_HANG_SIGN = (0, 150, 512, 310)
UV_DEPARTURE_BOARD = (512, 150, 1024, 310)
UV_TIMETABLE = (0, 310, 512, 512)
UV_CLOCK = (512, 310, 714, 512)
UV_TRACK_BADGE = (714, 310, 1024, 512)


def bl(x: float, y: float, z: float) -> Vector:
    """Proper rotation from glTF (x_left, y_up, z_forward) to Blender (x_left, -z_forward, y_up)."""
    return Vector((x, -z, y))


def srgb(hex_str: str, jitter: float = 0.0, rng: random.Random | None = None) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    if jitter > 0.0 and rng is not None:
        j = rng.uniform(-jitter, jitter)
        r = max(0.0, min(1.0, r + j))
        g = max(0.0, min(1.0, g + j * 0.95))
        b = max(0.0, min(1.0, b + j * 0.9))
    return (r, g, b, 1.0)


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


def _load_packed_image(path: str, colorspace: str) -> bpy.types.Image:
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def make_pbr_material(
    name: str,
    tex_dir: str,
    prefix: str,
    normal_strength: float = 0.85,
    rough_scale: float = 1.0,
    metal_scale: float = 1.0,
    use_vcol: bool = True,
) -> bpy.types.Material:
    """Create a true PBR Principled BSDF material with Albedo + MetallicRoughness + Normal maps."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    # Albedo (multiplied by Vertex Color "Col" so single PBR draw call carries rich architectural tints)
    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = _load_packed_image(os.path.join(tex_dir, f"{prefix}_albedo.png"), "sRGB")
    if use_vcol:
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Col"
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        nt.links.new(tex_alb.outputs["Color"], mix.inputs["A"])
        nt.links.new(vcol.outputs["Color"], mix.inputs["B"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    # Metallic-Roughness (glTF packing: G = Roughness, B = Metallic)
    tex_mr = nt.nodes.new("ShaderNodeTexImage")
    tex_mr.image = _load_packed_image(os.path.join(tex_dir, f"{prefix}_mr.png"), "Non-Color")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_mr.outputs["Color"], sep.inputs["Color"])
    if abs(rough_scale - 1.0) > 1e-3:
        mul_r = nt.nodes.new("ShaderNodeMath")
        mul_r.operation = "MULTIPLY"
        mul_r.inputs[1].default_value = rough_scale
        nt.links.new(sep.outputs["Green"], mul_r.inputs[0])
        nt.links.new(mul_r.outputs["Value"], bsdf.inputs["Roughness"])
    else:
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    if abs(metal_scale - 1.0) > 1e-3:
        mul_m = nt.nodes.new("ShaderNodeMath")
        mul_m.operation = "MULTIPLY"
        mul_m.inputs[1].default_value = metal_scale
        nt.links.new(sep.outputs["Blue"], mul_m.inputs[0])
        nt.links.new(mul_m.outputs["Value"], bsdf.inputs["Metallic"])
    else:
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    # Tangent-space Normal map
    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = _load_packed_image(os.path.join(tex_dir, f"{prefix}_normal.png"), "Non-Color")
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_glass_material(name: str = "TripleGlazing") -> bpy.types.Material:
    """Nordic triple-glazed curtain-wall glass: crisp specular sky glint + warm interior visibility."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["Metallic"].default_value = 0.10
    bsdf.inputs["Alpha"].default_value = 0.28
    bsdf.inputs["IOR"].default_value = 1.50
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = False
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_glow_material(name: str = "HeatedInteriorGlow", strength: float = 2.6) -> bpy.types.Material:
    """Warm 2700K Nordic interior LED lighting, radiant heater strips, and bollard diffusers."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.22
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_sign_material(name: str, atlas_path: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = _load_packed_image(atlas_path, "sRGB")
    tex.extension = "CLIP"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.30
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Metallic"].default_value = 0.06
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


class MeshBucket:
    """Single draw-call mesh builder with automatic metric UVs and sRGB vertex color support."""

    def __init__(self, name: str, material: bpy.types.Material, uv_tile_m: float = 2.0, recalc_normals: bool = True):
        self.name = name
        self.material = material
        self.uv_tile_m = max(uv_tile_m, 0.05)
        self.recalc_normals = recalc_normals
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new("Col")
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def _auto_uvs(self, pts_gltf: list[tuple[float, float, float]], uv_tile: float | None = None) -> list[tuple[float, float]]:
        tile = uv_tile if uv_tile is not None else self.uv_tile_m
        inv = 1.0 / tile
        if len(pts_gltf) < 3:
            return [(0.0, 0.0)] * len(pts_gltf)
        p0, p1, p2 = Vector(pts_gltf[0]), Vector(pts_gltf[1]), Vector(pts_gltf[2])
        n = (p1 - p0).cross(p2 - p0)
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if ay >= ax and ay >= az:
            # Horizontal/sloped roof/platform surface -> project (x, z)
            return [(p[0] * inv, p[2] * inv) for p in pts_gltf]
        elif ax >= az:
            # Wall facing +/-X -> horizontal U along Z, vertical V along Y
            return [(p[2] * inv, p[1] * inv) for p in pts_gltf]
        else:
            # Wall facing +/-Z -> horizontal U along X, vertical V along Y
            return [(p[0] * inv, p[1] * inv) for p in pts_gltf]

    def face(
        self,
        pts_gltf: list[tuple[float, float, float]],
        color: tuple[float, float, float, float],
        uvs: list[tuple[float, float]] | None = None,
        uv_tile: float | None = None,
    ):
        verts = [self.bm.verts.new(bl(*p)) for p in pts_gltf]
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        resolved_uvs = uvs if uvs is not None else self._auto_uvs(pts_gltf, uv_tile)
        for i, loop in enumerate(f.loops):
            loop[self.col_layer] = color
            loop[self.uv_layer].uv = resolved_uvs[i]
        return f

    def quad(self, p0, p1, p2, p3, color, uvs=None, uv_tile: float | None = None):
        return self.face([p0, p1, p2, p3], color, uvs, uv_tile=uv_tile)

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
        uv_tile: float | None = None,
    ):
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        if z1 < z0:
            z0, z1 = z1, z0
        v000 = (x0, y0, z0)
        v100 = (x1, y0, z0)
        v110 = (x1, y1, z0)
        v010 = (x0, y1, z0)
        v001 = (x0, y0, z1)
        v101 = (x1, y0, z1)
        v111 = (x1, y1, z1)
        v011 = (x0, y1, z1)
        self.quad(v010, v011, v111, v110, color, uv_tile=uv_tile)  # +Y top
        if bottom:
            self.quad(v000, v100, v101, v001, color, uv_tile=uv_tile)  # -Y bottom
        self.quad(v001, v101, v111, v011, color, uv_tile=uv_tile)  # +Z front
        self.quad(v100, v000, v010, v110, color, uv_tile=uv_tile)  # -Z back
        self.quad(v101, v100, v110, v111, color, uv_tile=uv_tile)  # +X right
        self.quad(v000, v001, v011, v010, color, uv_tile=uv_tile)  # -X left

    def prism_quad(
        self,
        ring_a: list[tuple[float, float, float]],
        ring_b: list[tuple[float, float, float]],
        color: tuple[float, float, float, float],
        cap_a: bool = True,
        cap_b: bool = True,
        uv_tile: float | None = None,
    ):
        """Extrude/loft a closed polygon ring_a to ring_b with crisp flat faces."""
        n = len(ring_a)
        if cap_a:
            self.face(list(reversed(ring_a)), color, uv_tile=uv_tile)
        if cap_b:
            self.face(ring_b, color, uv_tile=uv_tile)
        for i in range(n):
            j = (i + 1) % n
            self.quad(ring_a[i], ring_a[j], ring_b[j], ring_b[i], color, uv_tile=uv_tile)

    def beam(
        self,
        a: tuple[float, float, float],
        b: tuple[float, float, float],
        w: float,
        h: float,
        color: tuple[float, float, float, float],
    ):
        """Oriented rectangular structural steel/timber strut between 3D glTF points a and b."""
        va, vb = Vector(a), Vector(b)
        axis = vb - va
        if axis.length < 1e-4:
            return
        axis.normalize()
        ref = Vector((0, 1, 0)) if abs(axis.y) < 0.94 else Vector((1, 0, 0))
        u = axis.cross(ref).normalized() * (w * 0.5)
        v = u.cross(axis).normalized() * (h * 0.5)
        offs = [-u - v, u - v, u + v, -u + v]
        ra = [tuple(va + o) for o in offs]
        rb = [tuple(vb + o) for o in offs]
        self.prism_quad(ra, rb, color, cap_a=True, cap_b=True)

    def cylinder_y(
        self,
        cx: float,
        cz: float,
        y0: float,
        y1: float,
        r0: float,
        r1: float,
        segs: int,
        color: tuple[float, float, float, float],
    ):
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ring0.append((cx + ca * r0, y0, cz + sa * r0))
            ring1.append((cx + ca * r1, y1, cz + sa * r1))
        for i in range(segs):
            j = (i + 1) % segs
            self.quad(ring0[i], ring1[i], ring1[j], ring0[j], color)
        if r1 > 0.004:
            self.face(list(reversed(ring1)), color)
        if r0 > 0.004:
            self.face(ring0, color)

    def slope_slab_z(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        z0: float,
        z1: float,
        thickness: float,
        color_top: tuple[float, float, float, float],
        color_edge: tuple[float, float, float, float],
        seam_ribs: bool = True,
        rib_spacing: float = 1.25,
        rib_height: float = 0.055,
        rib_width: float = 0.042,
    ):
        """
        Single pitched roof slab spanning (x0,y0) -> (x1,y1) across z in [z0, z1],
        with standing-seam UVs running cleanly down the slope AND optional 3D standing-seam ribs!
        """
        dx, dy = x1 - x0, y1 - y0
        slope_len = math.hypot(dx, dy)
        if slope_len < 1e-4:
            return
        # Outward up normal perpendicular to (dx, dy)
        nx, ny = -dy / slope_len, dx / slope_len
        if ny < 0:
            nx, ny = -nx, -ny
        ox, oy = nx * thickness, ny * thickness

        b00 = (x0, y0, z0)
        b01 = (x0, y0, z1)
        b10 = (x1, y1, z0)
        b11 = (x1, y1, z1)
        t00 = (x0 + ox, y0 + oy, z0)
        t01 = (x0 + ox, y0 + oy, z1)
        t10 = (x1 + ox, y1 + oy, z0)
        t11 = (x1 + ox, y1 + oy, z1)

        # U runs along Z (so vertical seams in texture run down the slope!), V runs along slope_len
        u0, u1 = z0 / self.uv_tile_m, z1 / self.uv_tile_m
        v0, v1 = 0.0, slope_len / self.uv_tile_m
        self.quad(t00, t01, t11, t10, color_top, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        # Edges + fascia
        self.quad(b01, b00, b10, b11, color_edge)
        self.quad(b00, b01, t01, t00, color_edge)
        self.quad(b11, b10, t10, t11, color_edge)
        self.quad(b01, b11, t11, t01, color_edge)
        self.quad(b10, b00, t00, t10, color_edge)

        # Sculpted 3D standing-seam ribs for crisp silhouette & shadow relief!
        if seam_ribs and z1 - z0 > rib_spacing:
            n_ribs = max(2, int(round((z1 - z0) / rib_spacing)))
            dz = (z1 - z0) / n_ribs
            hw = rib_width * 0.5
            rx, ry = nx * rib_height, ny * rib_height
            for i in range(n_ribs + 1):
                rz = z0 + i * dz
                rz0, rz1 = max(z0, rz - hw), min(z1, rz + hw)
                p_a0 = (x0 + ox, y0 + oy, rz0)
                p_a1 = (x0 + ox, y0 + oy, rz1)
                p_b0 = (x1 + ox, y1 + oy, rz0)
                p_b1 = (x1 + ox, y1 + oy, rz1)
                q_a0 = (x0 + ox + rx, y0 + oy + ry, rz0)
                q_a1 = (x0 + ox + rx, y0 + oy + ry, rz1)
                q_b0 = (x1 + ox + rx, y1 + oy + ry, rz0)
                q_b1 = (x1 + ox + rx, y1 + oy + ry, rz1)
                self.quad(q_a0, q_a1, q_b1, q_b0, color_edge)
                self.quad(p_a0, q_a0, q_b0, p_b0, color_edge)
                self.quad(p_b1, q_b1, q_a1, p_a1, color_edge)
                self.quad(p_a1, q_a1, q_a0, p_a0, color_edge)
                self.quad(p_b0, q_b0, q_b1, p_b1, color_edge)

    def soffit_plane_z(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        z0: float,
        z1: float,
        color: tuple[float, float, float, float],
        thickness: float = 0.06,
    ):
        """Warm oiled Nordic cedar slatted acoustic ceiling/soffit hugging the underside of a sloped roof."""
        dx, dy = x1 - x0, y1 - y0
        slope_len = math.hypot(dx, dy)
        if slope_len < 1e-4:
            return
        nx, ny = -dy / slope_len, dx / slope_len
        if ny < 0:
            nx, ny = -nx, -ny
        # Offset slightly downward (-n) so zero z-fighting with roof deck above
        ox, oy = -nx * thickness, -ny * thickness
        b00 = (x0 + ox, y0 + oy, z0)
        b01 = (x0 + ox, y0 + oy, z1)
        b10 = (x1 + ox, y1 + oy, z0)
        b11 = (x1 + ox, y1 + oy, z1)
        t00 = (x0, y0, z0)
        t01 = (x0, y0, z1)
        t10 = (x1, y1, z0)
        t11 = (x1, y1, z1)
        u0, u1 = 0.0, slope_len / self.uv_tile_m
        v0, v1 = z0 / self.uv_tile_m, z1 / self.uv_tile_m
        # Downward-facing visible soffit (wooden slats running parallel to platform Z)
        self.quad(b01, b00, b10, b11, color, uvs=[(u0, v1), (u0, v0), (u1, v0), (u1, v1)])
        # Visible end-edges of soffit lining
        self.quad(b00, t00, t01, b01, color)
        self.quad(b11, t11, t10, b10, color)
        self.quad(b01, t01, t11, b11, color)
        self.quad(b10, t10, t00, b00, color)

    def sign_quad(
        self,
        p0: tuple[float, float, float],
        p1: tuple[float, float, float],
        p2: tuple[float, float, float],
        p3: tuple[float, float, float],
        rect: tuple[int, int, int, int],
    ):
        """
        UV-mapped sign quad using top-left pixel rectangle on 1024x512 atlas.
        p0=bottom-left, p1=bottom-right, p2=top-right, p3=top-left facing viewer (CCW).
        """
        px0, py0, px1, py1 = rect
        u0, u1 = px0 / ATLAS_W, px1 / ATLAS_W
        v_top = 1.0 - py0 / ATLAS_H
        v_bot = 1.0 - py1 / ATLAS_H
        self.quad(p0, p1, p2, p3, (1.0, 1.0, 1.0, 1.0), uvs=[(u0, v_bot), (u1, v_bot), (u1, v_top), (u0, v_top)])

    def finalize(self, parent: bpy.types.Object) -> bpy.types.Object:
        if self.recalc_normals:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        if len(mesh.materials) == 0:
            mesh.materials.append(self.material)
        obj = bpy.data.objects.new(self.name, mesh)
        obj.parent = parent
        bpy.context.collection.objects.link(obj)
        return obj


# ── Shared Sculpted Icelandic Platform Amenities & Signage Helpers ──────────

def add_sign_board_x(
    signs: MeshBucket,
    steel: MeshBucket,
    x_face: float,
    yc: float,
    zc: float,
    width_z: float,
    height_y: float,
    facing_sign: int,
    rect: tuple[int, int, int, int],
    depth: float = 0.08,
    double_sided: bool = False,
    frame_color=None,
):
    """Mounted minimal enamel sign board with slim dark-steel casing bezel facing +/-X."""
    c_steel = frame_color or srgb("#1B2026")
    hz = width_z * 0.5
    hy = height_y * 0.5
    y0, y1 = yc - hy, yc + hy
    z0, z1 = zc - hz, zc + hz

    # Slim perimeter dark-steel frame
    if facing_sign < 0:
        # Front face at x_face facing -X, backing behind at x_face + depth
        steel.box(x_face + 0.008, x_face + depth, y0 - 0.03, y1 + 0.03, z0 - 0.03, z1 + 0.03, c_steel, bottom=True)
        signs.sign_quad((x_face, y0, z0), (x_face, y0, z1), (x_face, y1, z1), (x_face, y1, z0), rect)
        if double_sided:
            xb = x_face + depth + 0.008
            signs.sign_quad((xb, y0, z1), (xb, y0, z0), (xb, y1, z0), (xb, y1, z1), rect)
    else:
        # Front face at x_face facing +X, backing behind at x_face - depth
        steel.box(x_face - depth, x_face - 0.008, y0 - 0.03, y1 + 0.03, z0 - 0.03, z1 + 0.03, c_steel, bottom=True)
        signs.sign_quad((x_face, y0, z1), (x_face, y0, z0), (x_face, y1, z0), (x_face, y1, z1), rect)
        if double_sided:
            xb = x_face - depth - 0.008
            signs.sign_quad((xb, y0, z0), (xb, y0, z1), (xb, y1, z1), (xb, y1, z0), rect)


def add_sign_board_z(
    signs: MeshBucket,
    steel: MeshBucket,
    xc: float,
    yc: float,
    z_face: float,
    width_x: float,
    height_y: float,
    facing_sign: int,
    rect: tuple[int, int, int, int],
    depth: float = 0.08,
    double_sided: bool = False,
    frame_color=None,
):
    """Mounted minimal enamel sign board / hanging sign facing +/-Z."""
    c_steel = frame_color or srgb("#1B2026")
    hx = width_x * 0.5
    hy = height_y * 0.5
    x0, x1 = xc - hx, xc + hx
    y0, y1 = yc - hy, yc + hy

    if facing_sign > 0:
        steel.box(x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, z_face - depth, z_face - 0.008, c_steel, bottom=True)
        signs.sign_quad((x0, y0, z_face), (x1, y0, z_face), (x1, y1, z_face), (x0, y1, z_face), rect)
        if double_sided:
            zb = z_face - depth - 0.008
            signs.sign_quad((x1, y0, zb), (x0, y0, zb), (x0, y1, zb), (x1, y1, zb), rect)
    else:
        steel.box(x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, z_face + 0.008, z_face + depth, c_steel, bottom=True)
        signs.sign_quad((x1, y0, z_face), (x0, y0, z_face), (x0, y1, z_face), (x1, y1, z_face), rect)
        if double_sided:
            zb = z_face + depth + 0.008
            signs.sign_quad((x0, y0, zb), (x1, y0, zb), (x1, y1, zb), (x0, y1, zb), rect)


def add_nordic_bench(
    timber: MeshBucket,
    steel: MeshBucket,
    xc: float,
    base_y: float,
    zc: float,
    length_z: float = 2.4,
    back_side_x: int = 1,
):
    """Sculpted oiled Nordic cedar slat bench with chamfered dark-steel sled legs (flush at base_y)."""
    c_wood = srgb("#C98A4E")
    c_wood_dk = srgb("#A86E38")
    c_steel = srgb("#1D2228")
    hz = length_z * 0.5
    # Dark-steel sled legs touching base_y cleanly
    for dz in (-hz + 0.24, 0.0, hz - 0.24):
        steel.box(xc - 0.24, xc + 0.24, base_y, base_y + 0.045, zc + dz - 0.03, zc + dz + 0.03, c_steel)
        steel.box(xc - 0.22, xc - 0.16, base_y + 0.04, base_y + 0.44, zc + dz - 0.025, zc + dz + 0.025, c_steel)
        steel.box(xc + 0.16, xc + 0.22, base_y + 0.04, base_y + 0.44, zc + dz - 0.025, zc + dz + 0.025, c_steel)
        # Backrest upright
        bx = xc + back_side_x * 0.22
        steel.beam((bx, base_y + 0.42, zc + dz), (bx + back_side_x * 0.08, base_y + 0.88, zc + dz), 0.045, 0.04, c_steel)
    # 4 oiled Nordic cedar seat slats
    for dx in (-0.18, -0.06, 0.06, 0.18):
        timber.box(xc + dx - 0.048, xc + dx + 0.048, base_y + 0.44, base_y + 0.485, zc - hz, zc + hz, c_wood, bottom=True)
    # 2 oiled cedar backrest slats
    for dy, off in ((0.62, 0.03), (0.78, 0.06)):
        bx = xc + back_side_x * (0.21 + off)
        timber.box(bx - 0.024, bx + 0.024, base_y + dy, base_y + dy + 0.11, zc - hz, zc + hz, c_wood_dk, bottom=True)


def add_sorting_bin(steel: MeshBucket, timber: MeshBucket, xc: float, base_y: float, zc: float):
    """Nordic 3-compartment recycling & trash bin with cedar slat cladding and dark-steel hood."""
    c_steel = srgb("#1D2228")
    c_hood = srgb("#2A3038")
    c_cedar = srgb("#BD7F45")
    # Grounded plinth base (steel collar + flush inner cedar core resting at exact base_y = 0.96 m)
    steel.box(xc - 0.26, xc + 0.26, base_y, base_y + 0.08, zc - 0.48, zc + 0.48, c_steel)
    # Cedar-slatted body grounded cleanly at base_y
    timber.box(xc - 0.24, xc + 0.24, base_y, base_y + 0.82, zc - 0.46, zc + 0.46, c_cedar)
    # Hooded dark-steel sorting collar & weather cap
    steel.box(xc - 0.26, xc + 0.26, base_y + 0.82, base_y + 0.90, zc - 0.48, zc + 0.48, c_hood)
    for dz in (-0.30, 0.0, 0.30):
        steel.box(xc - 0.24, xc + 0.24, base_y + 0.90, base_y + 1.02, zc + dz - 0.03, zc + dz + 0.03, c_steel)
    steel.box(xc - 0.28, xc + 0.28, base_y + 1.02, base_y + 1.08, zc - 0.50, zc + 0.50, c_hood, bottom=True)


def add_pole_lamp(
    steel: MeshBucket,
    glow: MeshBucket,
    xc: float,
    base_y: float,
    zc: float,
    height: float = 4.6,
    arm_dir_x: int = -1,
):
    """Sleek minimalist Nordic dark-steel coastal pole lamp with hooded warm LED luminaire."""
    c_steel = srgb("#1C2127")
    c_glow = srgb("#FFD086")
    # Tapered pedestal & cylindrical mast
    steel.cylinder_y(xc, zc, base_y, base_y + 0.55, 0.12, 0.095, 8, c_steel)
    steel.cylinder_y(xc, zc, base_y + 0.55, base_y + height, 0.082, 0.058, 8, c_steel)
    # Sleek cantilevered Nordic arm
    arm_end_x = xc + arm_dir_x * 0.92
    steel.beam((xc, base_y + height - 0.12, zc), (arm_end_x, base_y + height + 0.08, zc), 0.075, 0.065, c_steel)
    # Hooded luminaire housing + warm glowing bottom lens
    hx0 = min(arm_end_x, arm_end_x + arm_dir_x * 0.42)
    hx1 = max(arm_end_x, arm_end_x + arm_dir_x * 0.42)
    steel.box(hx0, hx1, base_y + height + 0.04, base_y + height + 0.14, zc - 0.14, zc + 0.14, c_steel, bottom=True)
    glow.box(hx0 + 0.04, hx1 - 0.04, base_y + height + 0.005, base_y + height + 0.045, zc - 0.10, zc + 0.10, c_glow, bottom=True)


def add_bollard_lamp(steel: MeshBucket, glow: MeshBucket, xc: float, base_y: float, zc: float, height: float = 0.92):
    """Minimalist dark-steel architectural bollard lamp with warm glowing light collar."""
    c_steel = srgb("#1C2127")
    c_glow = srgb("#FFC978")
    steel.cylinder_y(xc, zc, base_y, base_y + height - 0.22, 0.085, 0.082, 8, c_steel)
    glow.cylinder_y(xc, zc, base_y + height - 0.22, base_y + height - 0.08, 0.072, 0.072, 8, c_glow)
    steel.cylinder_y(xc, zc, base_y + height - 0.08, base_y + height, 0.088, 0.086, 8, c_steel)


def add_radiant_heater(steel: MeshBucket, glow: MeshBucket, xc: float, yc: float, z0: float, z1: float):
    """Overhead Nordic infrared radiant heater bar (matte dark housing + glowing amber quartz element)."""
    c_steel = srgb("#1C2126")
    c_amber = srgb("#FF9C46")
    steel.box(xc - 0.12, xc + 0.12, yc, yc + 0.10, z0, z1, c_steel, bottom=True)
    glow.box(xc - 0.06, xc + 0.06, yc - 0.025, yc + 0.005, z0 + 0.08, z1 - 0.08, c_amber, bottom=True)
    # Suspension rods up 0.45 m
    for rz in (z0 + 0.25, z1 - 0.25):
        steel.cylinder_y(xc, rz, yc + 0.10, yc + 0.55, 0.014, 0.014, 6, c_steel)


def add_wind_break_shelter(
    steel: MeshBucket,
    glass: MeshBucket,
    timber: MeshBucket,
    glow: MeshBucket,
    x0: float,
    x1: float,
    base_y: float,
    zc: float,
    length_z: float = 5.4,
    open_side_x: int = -1,
):
    """Sculpted dark-steel & triple-glazed platform wind-break shelter with timber bench and radiant bar."""
    c_steel = srgb("#1D2228")
    c_glass = srgb("#96BECA")
    c_cedar = srgb("#C7884C")
    hz = length_z * 0.5
    z0, z1 = zc - hz, zc + hz
    h = 2.65
    y_top = base_y + h

    # Structural portal columns
    back_x = x1 if open_side_x < 0 else x0
    front_x = x0 if open_side_x < 0 else x1
    for pz in (z0 + 0.08, zc, z1 - 0.08):
        steel.box(back_x - 0.06, back_x + 0.06, base_y, y_top, pz - 0.06, pz + 0.06, c_steel)
        steel.beam((back_x, y_top - 0.06, pz), (front_x, y_top + 0.12, pz), 0.08, 0.09, c_steel)
    # Sloped minimal canopy roof + warm cedar soffit strip
    steel.box(min(x0, x1) - 0.10, max(x0, x1) + 0.10, y_top, y_top + 0.14, z0 - 0.12, z1 + 0.12, c_steel, bottom=True)
    timber.box(min(x0, x1) + 0.06, max(x0, x1) - 0.06, y_top - 0.03, y_top, z0 + 0.04, z1 - 0.04, c_cedar, bottom=True)
    # Back and side wind-break glass panels
    glass.quad((back_x, base_y + 0.18, z0 + 0.10), (back_x, base_y + 0.18, z1 - 0.10),
               (back_x, y_top - 0.08, z1 - 0.10), (back_x, y_top - 0.08, z0 + 0.10), c_glass)
    for ez in (z0 + 0.08, z1 - 0.08):
        steel.box(min(x0, x1) + 0.04, max(x0, x1) - 0.04, base_y + 0.14, base_y + 0.20, ez - 0.025, ez + 0.025, c_steel)
        glass.quad((x0 + 0.12, base_y + 0.20, ez), (x1 - 0.12, base_y + 0.20, ez),
                   (x1 - 0.12, y_top - 0.08, ez), (x0 + 0.12, y_top - 0.08, ez), c_glass)
    # Bench & warm LED light strip inside wind-break
    bench_x = back_x + open_side_x * 0.42
    add_nordic_bench(timber, steel, bench_x, base_y, zc, length_z=length_z - 1.2, back_side_x=-open_side_x)
    glow.box(0.5 * (x0 + x1) - 0.05, 0.5 * (x0 + x1) + 0.05, y_top - 0.06, y_top - 0.025, z0 + 0.6, z1 - 0.6, srgb("#FFCA7A"), bottom=True)


def add_accessible_ramp_z(
    paving: MeshBucket,
    basalt: MeshBucket,
    steel: MeshBucket,
    x0: float,
    x1: float,
    z_top: float,
    y_top: float,
    z_bot: float,
    y_bot: float,
    plinth_bot_y: float = PLINTH_BOT_Y,
):
    """Accessible 1:12 concrete/basalt ramp running along Z with deep plinth skirt, tactile pads & dual handrails."""
    c_ramp = srgb("#63676D")
    c_tactile = srgb("#E6B81A")
    c_basalt = srgb("#3A3F47")
    c_steel = srgb("#232830")

    za, zb = (z_top, z_bot) if z_top < z_bot else (z_bot, z_top)
    ya, yb = (y_top, y_bot) if z_top < z_bot else (y_bot, y_top)

    # Sloped ramp deck + grounded basalt retaining cheeks down to plinth_bot_y
    r_left = [(x0, plinth_bot_y, za), (x0, plinth_bot_y, zb), (x0, yb, zb), (x0, ya, za)]
    r_right = [(x1, plinth_bot_y, za), (x1, plinth_bot_y, zb), (x1, yb, zb), (x1, ya, za)]
    basalt.prism_quad(r_left, r_right, c_basalt, cap_a=True, cap_b=True)
    # Top wearing surface slightly above basalt body
    paving.quad((x0, ya + 0.012, za), (x0, yb + 0.012, zb), (x1, yb + 0.012, zb), (x1, ya + 0.012, za), c_ramp)

    # Yellow tactile warning pads at top & bottom landings
    dz_dir = 1.0 if z_bot > z_top else -1.0
    paving.box(x0 + 0.08, x1 - 0.08, y_top + 0.005, y_top + 0.028, z_top - dz_dir * 0.55, z_top - dz_dir * 0.05, c_tactile)
    paving.box(x0 + 0.08, x1 - 0.08, y_bot + 0.005, y_bot + 0.028, z_bot + dz_dir * 0.05, z_bot + dz_dir * 0.55, c_tactile)

    # Continuous dual-height dark-steel handrails + stanchions along both edges
    n_posts = max(3, int(round(abs(z_bot - z_top) / 1.8)) + 1)
    for rx in (x0 + 0.07, x1 - 0.07):
        steel.beam((rx, ya + 0.94, za), (rx, yb + 0.94, zb), 0.042, 0.042, c_steel)
        steel.beam((rx, ya + 0.72, za), (rx, yb + 0.72, zb), 0.032, 0.032, c_steel)
        for i in range(n_posts):
            t = i / (n_posts - 1)
            pz = za + (zb - za) * t
            py = ya + (yb - ya) * t
            steel.cylinder_y(rx, pz, py, py + 0.94, 0.022, 0.022, 6, c_steel)


def add_snow_drift_bank(
    snow: MeshBucket,
    x0: float,
    x1: float,
    base_y: float,
    peak_h: float,
    z0: float,
    z1: float,
    crest_bias_x: float = 0.25,
    segs_z: int = 6,
):
    """Low sculpted wind-driven snow drift bank tucked along windward eaves/plinths (grounded below base_y)."""
    c_snow = srgb("#EDF3FA")
    c_snow_sh = srgb("#D7E3F0")
    x_crest = x0 + (x1 - x0) * crest_bias_x
    rings = []
    for i in range(segs_z + 1):
        t = i / segs_z
        z = z0 + (z1 - z0) * t
        env = math.sin(t * math.pi) ** 0.72
        undul = 0.85 + 0.15 * math.sin(t * math.pi * 3.0 + x0 * 0.4)
        h = max(0.04, peak_h * env * undul)
        rings.append([
            (x0, base_y - 0.12, z),
            (x0 + (x_crest - x0) * 0.45, base_y + h * 0.72, z),
            (x_crest, base_y + h, z),
            (x_crest + (x1 - x_crest) * 0.52, base_y + h * 0.48, z),
            (x1, base_y - 0.12, z),
        ])
    for i in range(segs_z):
        ra, rb = rings[i], rings[i + 1]
        for k in range(len(ra) - 1):
            col = c_snow if k in (1, 2) else c_snow_sh
            snow.quad(ra[k], ra[k + 1], rb[k + 1], rb[k], col)


# ── Shared Headless Blender Cycles Studio & Preview Renderer ────────────────

def add_iceland_preview_context(
    ground_y: float,
    track2_x: float,
    z_span: tuple[float, float],
    ground_hex: str = "#2F3237",
    moss_hex: str = "#4E5B37",
    interior_lights: list[tuple[float, float, float, float]] | None = None,
):
    """Temporary volcanic basalt/tundra ground, ballast, and rails ONLY for Cycles previews (never exported)."""
    col = bpy.data.collections.new("PreviewContext")
    bpy.context.scene.collection.children.link(col)

    def studio_box(name, x0, x1, y0, y1, z0, z1, hex_color, rough=0.90, metal=0.0):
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
        bsdf.inputs["Metallic"].default_value = metal
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        col.objects.link(obj)
        return obj

    z0, z1 = z_span
    # Dark Icelandic volcanic sandur & mossy basalt tundra ground plane
    studio_box("VolcanicGround", -220, 220, ground_y - 0.6, ground_y, z0 - 120, z1 + 120, ground_hex, rough=0.94)
    # Subtle Icelandic mossy lava hummock bands outside track/forecourt
    studio_box("MossTundraEast", 26, 200, ground_y - 0.02, ground_y + 0.04, z0 - 90, z1 + 90, moss_hex, rough=0.96)
    studio_box("MossTundraWest", -200, -14, ground_y - 0.02, ground_y + 0.04, z0 - 90, z1 + 90, moss_hex, rough=0.96)
    # Crushed volcanic basalt track ballast bed (Track 1 + Track 2)
    b_min_x = min(-2.1, track2_x - 2.1)
    b_max_x = max(2.1, track2_x + 2.1)
    studio_box("BallastBed", b_min_x, b_max_x, ground_y, -0.14, z0 - 80, z1 + 80, "#383B40", rough=0.94)
    # Standard-gauge twin steel running rails + concrete sleepers on Track 1 (x=0) & Track 2
    for tx in (0.0, track2_x):
        for off in (-0.7175, 0.7175):
            studio_box(f"Rail_{tx}_{off}", tx + off - 0.04, tx + off + 0.04, -0.14, 0.0, z0 - 80, z1 + 80, "#8B939C", rough=0.32, metal=0.82)
        for sz in range(int(z0) - 20, int(z1) + 21, 2):
            studio_box(f"Tie_{tx}_{sz}", tx - 1.25, tx + 1.25, -0.22, -0.13, sz - 0.12, sz + 0.12, "#54575C", rough=0.90)

    # Interior warm golden area lights ONLY for Cycles preview realism (makes heated glass hall glow!)
    if interior_lights:
        for idx, (lx, ly, lz, energy) in enumerate(interior_lights):
            ld = bpy.data.lights.new(f"HeatedHallLight_{idx}", type="POINT")
            ld.energy = energy
            ld.shadow_soft_size = 0.9
            ld.color = (1.0, 0.74, 0.42)
            lo = bpy.data.objects.new(f"HeatedHallLight_{idx}", ld)
            lo.location = bl(lx, ly, lz)
            col.objects.link(lo)
    return col


def setup_iceland_cycles_scene(sun_elevation_deg: float = 14.0, sun_rotation_deg: float = 128.0, exposure: float = -1.65):
    """Subarctic crisp late-afternoon low-angle North Atlantic sunlight + cool sky fill under AgX."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 3.2
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "denoiser"):
        try:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
        except Exception:
            pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 6
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 91
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = exposure

    world = bpy.data.worlds.new("IcelandSubarcticSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(sun_elevation_deg)
    sky.sun_rotation = math.radians(sun_rotation_deg)
    sky.air_density = 1.05
    bg.inputs["Strength"].default_value = 0.22
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Cool blue-grey North Atlantic sky fill so dark volcanic basalt & charcoal ribs stay rich and readable
    fill = bpy.data.lights.new("ArcticSkyFill", type="AREA")
    fill.energy = 4500.0
    fill.size = 24.0
    fill.color = (0.76, 0.87, 1.0)
    fill_obj = bpy.data.objects.new("ArcticSkyFill", fill)
    fill_obj.location = bl(-24, 22, 18)
    fill_obj.rotation_euler = (bl(4, 3, 0) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(fill_obj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, cam_data


def shoot_preview(
    scene,
    cam_obj,
    cam_data,
    out_path: str,
    eye: tuple[float, float, float],
    target: tuple[float, float, float],
    lens: float = 30.0,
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
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[iceland-preview] Rendered {out_path}")


def export_glb(out_glb: str):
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
    print(f"[iceland-station] Exported raw GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")
