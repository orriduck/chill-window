#!/usr/bin/env python3
"""
Chill Window 2.0 — Thurso Ground-Level Caithness Stone Station Hero (Blender 5.3)

Real northern terminus of the Far North Line (CRS: THS, 1874) aligned to
OpenStreetMap references surveyed in PR #983:
  - Building way/439067727 (along [-24.4, +21.4], left [-11.4, +6.3])
  - Platform 1 way/289096371 (along [+21.4, +191.8], left [-7.3, -1.70], top Y=0.915m)
  - Track 1 clear envelope: X in [-1.62, +1.62], Y in [0.05, 5.80], Z in [+21.4, +192.0]
  - Siding clear envelope:  X in [+1.78, +5.02], Y in [0.05, 5.80], Z in [+21.4, +192.0]
  - Ground / Station Square datum: Y = -0.58 m (flush, NOT elevated viaduct)
  - Foundation plinth plunge: Y = -1.25 m (<= -1.0 m)

Usage:
  blender -b -t 3 --factory-startup --python-exit-code 1 \
    -P tools/asset-studio/blender/thurso_station.py -- <out.glb> <atlas.png> [preview_dir]
"""

from __future__ import annotations

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

PLATFORM_TOP_Y = 0.915
GROUND_Y = -0.58
PLINTH_BOT_Y = -1.25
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
        g = max(0.0, min(1.0, g + j * 0.95))
        b = max(0.0, min(1.0, b + j * 0.9))
    return (r, g, b, 1.0)


def make_vc_material(name: str, roughness: float = 0.8, metallic: float = 0.0,
                     emissive: tuple[float, float, float] | None = None,
                     emissive_strength: float = 0.0,
                     alpha: float = 1.0) -> bpy.types.Material:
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
    img = bpy.data.images.load(img_path, check_existing=True)
    img.pack()
    tex.image = img
    tex.extension = "CLIP"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.22
    bsdf.inputs["Roughness"].default_value = 0.34
    bsdf.inputs["Metallic"].default_value = 0.05
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


class MeshBucket:
    def __init__(self, name: str, material: bpy.types.Material):
        self.name = name
        self.material = material
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new("Col")
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def face(self, pts_gltf: list[tuple[float, float, float]], color: tuple[float, float, float, float],
             uvs: list[tuple[float, float]] | None = None):
        verts = [self.bm.verts.new(bl(*p)) for p in pts_gltf]
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        auto_uvs = uvs
        if auto_uvs is None and len(pts_gltf) >= 3:
            p0, p1, p2 = pts_gltf[0], pts_gltf[1], pts_gltf[2]
            ax, ay, az = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
            bx, by, bz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
            nx = abs(ay * bz - az * by)
            ny = abs(az * bx - ax * bz)
            nz = abs(ax * by - ay * bx)
            if ny >= nx and ny >= nz:
                auto_uvs = [(p[0], p[2]) for p in pts_gltf]
            elif nx >= nz:
                auto_uvs = [(p[2], p[1]) for p in pts_gltf]
            else:
                auto_uvs = [(p[0], p[1]) for p in pts_gltf]
        for i, loop in enumerate(f.loops):
            loop[self.col_layer] = color
            if auto_uvs is not None:
                loop[self.uv_layer].uv = auto_uvs[i]
        return f

    def quad(self, p0, p1, p2, p3, color, uvs=None):
        return self.face([p0, p1, p2, p3], color, uvs)

    def box(self, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float,
            color: tuple[float, float, float, float], bottom: bool = False):
        # Watertight 6-face closed manifold so bmesh.ops.recalc_face_normals ALWAYS orients every face outward!
        v000 = (x0, y0, z0)
        v100 = (x1, y0, z0)
        v110 = (x1, y1, z0)
        v010 = (x0, y1, z0)
        v001 = (x0, y0, z1)
        v101 = (x1, y0, z1)
        v111 = (x1, y1, z1)
        v011 = (x0, y1, z1)
        self.quad(v010, v011, v111, v110, color)  # +Y top
        if bottom:
            self.quad(v000, v100, v101, v001, color)  # -Y bottom
        self.quad(v001, v101, v111, v011, color)  # +Z front
        self.quad(v100, v000, v010, v110, color)  # -Z back
        self.quad(v101, v100, v110, v111, color)  # +X right
        self.quad(v000, v001, v011, v010, color)  # -X left

    def gable_prism_z(self, x0: float, x1: float, y_eave: float, y_ridge: float,
                      z0: float, z1: float, color_wall, color_gable_end=None):
        """Closed 3D triangular gable prism running along Z so outward normals never invert."""
        xm = 0.5 * (x0 + x1)
        c_end = color_gable_end if color_gable_end is not None else color_wall
        # South gable (+Z)
        self.face([(x0, y_eave, z1), (x1, y_eave, z1), (xm, y_ridge, z1)], c_end)
        # North gable (-Z)
        self.face([(x1, y_eave, z0), (x0, y_eave, z0), (xm, y_ridge, z0)], c_end)
        # Close the prism along bottom and sloped sides so recalc_face_normals sees a solid manifold
        self.quad((x0, y_eave, z0), (x1, y_eave, z0), (x1, y_eave, z1), (x0, y_eave, z1), color_wall)
        self.quad((x0, y_eave, z0), (x0, y_eave, z1), (xm, y_ridge, z1), (xm, y_ridge, z0), color_wall)
        self.quad((x1, y_eave, z1), (x1, y_eave, z0), (xm, y_ridge, z0), (xm, y_ridge, z1), color_wall)

    def pitched_roof_z(self, x0: float, x1: float, y_eave: float, y_ridge: float,
                       z0: float, z1: float, overhang_x: float, overhang_z: float,
                       thickness: float, color_top, color_edge):
        """Two sloped roof slabs with eaves overhang and crisp thick fascia edge."""
        xm = 0.5 * (x0 + x1)
        dx = xm - x0
        dy = y_ridge - y_eave
        slope = dy / max(dx, 1e-4)
        xe0 = x0 - overhang_x
        xe1 = x1 + overhang_x
        ye = y_eave - overhang_x * slope
        ze0 = z0 - overhang_z
        ze1 = z1 + overhang_z
        t = thickness
        # Left slope (-X side)
        p_bl0 = (xe0, ye, ze0)
        p_bl1 = (xe0, ye, ze1)
        p_tl0 = (xm, y_ridge, ze0)
        p_tl1 = (xm, y_ridge, ze1)
        # Normal offset up
        nx, ny = -dy, dx
        ln = math.hypot(nx, ny)
        nx, ny = nx / ln * t, ny / ln * t
        q_bl0 = (xe0 + nx, ye + ny, ze0)
        q_bl1 = (xe0 + nx, ye + ny, ze1)
        q_tl0 = (xm + nx, y_ridge + ny, ze0)
        q_tl1 = (xm + nx, y_ridge + ny, ze1)
        slope_run = math.hypot(xm - xe0, y_ridge - ye)
        uv_l = [(ze0, 0.0), (ze1, 0.0), (ze1, slope_run), (ze0, slope_run)]
        self.quad(q_bl0, q_bl1, q_tl1, q_tl0, color_top, uvs=uv_l)
        self.quad(p_bl1, p_bl0, p_tl0, p_tl1, color_edge)
        self.quad(p_bl0, p_bl1, q_bl1, q_bl0, color_edge)
        self.quad(p_bl1, p_tl1, q_tl1, q_bl1, color_edge)
        self.quad(p_tl0, p_bl0, q_bl0, q_tl0, color_edge)
        # Right slope (+X side)
        p_br0 = (xe1, ye, ze0)
        p_br1 = (xe1, ye, ze1)
        rx, ry = dy, dx
        lr = math.hypot(rx, ry)
        rx, ry = rx / lr * t, ry / lr * t
        q_br0 = (xe1 + rx, ye + ry, ze0)
        q_br1 = (xe1 + rx, ye + ry, ze1)
        q_tr0 = (xm + rx, y_ridge + ry, ze0)
        q_tr1 = (xm + rx, y_ridge + ry, ze1)
        uv_r = [(ze0, slope_run), (ze1, slope_run), (ze1, 0.0), (ze0, 0.0)]
        self.quad(q_tr0, q_tr1, q_br1, q_br0, color_top, uvs=uv_r)
        self.quad(p_tl0, p_br0, p_br1, p_tl1, color_edge)
        self.quad(p_br1, p_br0, q_br0, q_br1, color_edge)
        self.quad(p_tl1, p_br1, q_br1, q_tr1, color_edge)
        self.quad(p_br0, p_tl0, q_tr0, q_br0, color_edge)
        # Beveled Scottish clay/slate ridge tile cap
        ry0 = y_ridge + t * 0.72
        ry1 = y_ridge + t * 1.18
        ry2 = y_ridge + t * 1.62
        self.box(xm - 0.16, xm + 0.16, ry0, ry1, ze0, ze1, color_edge, bottom=True)
        self.box(xm - 0.09, xm + 0.09, ry1, ry2, ze0, ze1, color_edge, bottom=False)

    def cylinder_y(self, cx: float, cz: float, y0: float, y1: float, r0: float, r1: float,
                   segs: int, color):
        ring0 = []
        ring1 = []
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
        ring0 = []
        ring1 = []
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
        ring0 = []
        ring1 = []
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
        """
        UV-mapped sign quad using top-left pixel coordinates on 1024x512 atlas.
        p0=bottom-left, p1=bottom-right, p2=top-right, p3=top-left facing viewer.
        """
        u0, u1 = px0 / ATLAS_W, px1 / ATLAS_W
        v_top = 1.0 - py0 / ATLAS_H
        v_bot = 1.0 - py1 / ATLAS_H
        self.quad(p0, p1, p2, p3, (1, 1, 1, 1), uvs=[(u0, v_bot), (u1, v_bot), (u1, v_top), (u0, v_top)])

    def finalize(self, parent: bpy.types.Object) -> bpy.types.Object:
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


def build_station(atlas_path: str) -> bpy.types.Object:
    rng = random.Random(1874)

    root = bpy.data.objects.new("ThursoStation", None)
    bpy.context.collection.objects.link(root)

    # Materials matched to Chill Window StationBuilder naming conventions
    m_stone = make_vc_material("stone_ashlar", roughness=0.90)
    m_slate = make_vc_material("roof_slate", roughness=0.72)
    m_paving = make_vc_material("paving_granite", roughness=0.84)
    m_timber = make_vc_material("wood_timber", roughness=0.68)
    m_iron = make_vc_material("iron_dark", roughness=0.42, metallic=0.74)
    m_glass = make_vc_material("glass_ribbed", roughness=0.10, metallic=0.12, alpha=0.58)
    m_glow = make_vc_material("lamp_glow", roughness=0.28, emissive=(1.0, 0.72, 0.36), emissive_strength=0.65)
    m_sign = make_sign_material("sign_board", atlas_path)

    stone = MeshBucket("ThursoHeadhouse", m_stone)
    roofs = MeshBucket("ThursoRoofs", m_slate)
    platform = MeshBucket("ThursoPlatform", m_paving)
    timber = MeshBucket("ThursoTimberCanopy", m_timber)
    iron = MeshBucket("ThursoIronwork", m_iron)
    glass = MeshBucket("ThursoGlazing", m_glass)
    glow = MeshBucket("ThursoWarmGlow", m_glow)
    signs = MeshBucket("ThursoSignsAndClock", m_sign)
    # Kept strictly flushed at PLATFORM_TOP_Y = 0.915 m for automated contact verification.
    furniture = MeshBucket("ThursoPlatformFurniture", m_timber)

    # Palette — authentic weathered Caithness flagstone & dressed Scottish sandstone
    C_PLINTH = srgb("#424441")
    C_ASHLAR_TRIM = srgb("#9A8D77")
    C_QUOIN = srgb("#91826C")
    C_CHIMNEY = srgb("#6D675D")
    C_SLATE_DARK = srgb("#282E36")
    C_SLATE_MID = srgb("#333B45")
    C_RIDGE = srgb("#1D2228")
    C_POT = srgb("#8A432C")
    C_COPING = srgb("#8F846F")
    C_PAVING = srgb("#575955")
    C_ASPHALT = srgb("#383B3F")
    C_TACTILE = srgb("#B58F5B")
    C_WHITE_LINE = srgb("#DCDCD6")
    C_DRYSTONE = srgb("#52544F")
    C_TIMBER_DARK = srgb("#3A2518")
    C_TIMBER_GREEN = srgb("#163828")
    C_TIMBER_CREAM = srgb("#DBD1BA")
    C_DOOR_NAVY = srgb("#132E45")
    C_IRON = srgb("#181D21")
    C_BUFFER_RED = srgb("#98221D")
    C_GLASS = srgb("#263848")
    C_WARM = srgb("#D89D52")
    C_HEATHER = srgb("#664A5B")
    C_GRASS = srgb("#3F5432")

    def wall_stone(x0, x1, y0, y1, z0, z1, base_hex="#8C877E", courses=1):
        """Continuous watertight Caithness flagstone wall with closed bottom so normals never invert."""
        stone.box(x0, x1, y0, y1, z0, z1, srgb(base_hex, 0.012, rng), bottom=True)

    def add_quoins(x: float, z: float, y0: float, y1: float, sx: float, sz: float):
        """Alternating dressed sandstone ashlar corner quoins."""
        step = 0.42
        y = y0
        idx = 0
        while y + 0.05 < y1:
            yh = min(step, y1 - y)
            w = 0.56 if idx % 2 == 0 else 0.34
            d = 0.34 if idx % 2 == 0 else 0.56
            xa = x if sx > 0 else x - w
            xb = x + w if sx > 0 else x
            za = z if sz > 0 else z - d
            zb = z + d if sz > 0 else z
            stone.box(xa - 0.03 * (-sx), xb + 0.03 * sx, y, y + yh, za - 0.03 * (-sz), zb + 0.03 * sz,
                      srgb("#B4A58E", 0.02, rng))
            y += step
            idx += 1

    def add_chimney(cx: float, cz: float, y_base: float, y_top: float, w: float = 0.95, d: float = 1.65, pots: int = 2):
        # Main stone stack
        stone.box(cx - w * 0.5, cx + w * 0.5, y_base, y_top, cz - d * 0.5, cz + d * 0.5, C_CHIMNEY)
        # Necking band
        stone.box(cx - w * 0.57, cx + w * 0.57, y_top - 0.48, y_top - 0.30, cz - d * 0.56, cz + d * 0.56, C_ASHLAR_TRIM)
        # Stepped oversailing cornice cap
        stone.box(cx - w * 0.62, cx + w * 0.62, y_top, y_top + 0.20, cz - d * 0.62, cz + d * 0.62, C_COPING)
        stone.box(cx - w * 0.52, cx + w * 0.52, y_top + 0.20, y_top + 0.34, cz - d * 0.52, cz + d * 0.52, C_COPING)
        # Octagonal terracotta chimney pots
        if pots == 1:
            offsets = [0.0]
        else:
            offsets = [(-0.5 + i / (pots - 1)) * (d - 0.68) for i in range(pots)]
        for oz in offsets:
            roofs.cylinder_y(cx, cz + oz, y_top + 0.34, y_top + 0.92, 0.145, 0.125, 8, C_POT)
            roofs.cylinder_y(cx, cz + oz, y_top + 0.90, y_top + 1.00, 0.155, 0.145, 8, C_POT)

    def add_window_x(x_face: float, out_dir: float, zc: float, y_sill: float, w: float, h: float):
        """Recessed Victorian sash window on an X-facing stone wall (out_dir = -1 or +1)."""
        z0, z1 = zc - w * 0.5, zc + w * 0.5
        y_top = y_sill + h
        # Projecting stone sill & segmental lintel
        sx0 = min(x_face, x_face + out_dir * 0.16)
        sx1 = max(x_face, x_face + out_dir * 0.16)
        stone.box(sx0, sx1, y_sill - 0.14, y_sill + 0.02, z0 - 0.10, z1 + 0.10, C_ASHLAR_TRIM)
        stone.box(sx0, sx1, y_top, y_top + 0.24, z0 - 0.12, z1 + 0.12, C_ASHLAR_TRIM)
        # Thin side jamb surrounds
        stone.box(min(x_face, x_face + out_dir * 0.08), max(x_face, x_face + out_dir * 0.08),
                  y_sill, y_top, z0 - 0.09, z0, C_QUOIN)
        stone.box(min(x_face, x_face + out_dir * 0.08), max(x_face, x_face + out_dir * 0.08),
                  y_sill, y_top, z1, z1 + 0.09, C_QUOIN)
        # Timber sash frame & mullions
        fx = x_face + out_dir * 0.03
        timber.box(fx - 0.03, fx + 0.03, y_sill + 0.02, y_top, z0, z0 + 0.07, C_TIMBER_CREAM)
        timber.box(fx - 0.03, fx + 0.03, y_sill + 0.02, y_top, z1 - 0.07, z1, C_TIMBER_CREAM)
        timber.box(fx - 0.03, fx + 0.03, y_sill + 0.02, y_sill + 0.09, z0, z1, C_TIMBER_CREAM)
        timber.box(fx - 0.03, fx + 0.03, y_top - 0.07, y_top, z0, z1, C_TIMBER_CREAM)
        # Meeting rail & vertical glazing bar
        ym = y_sill + h * 0.52
        timber.box(fx - 0.03, fx + 0.03, ym - 0.035, ym + 0.035, z0, z1, C_TIMBER_CREAM)
        timber.box(fx - 0.025, fx + 0.025, y_sill + 0.02, y_top, zc - 0.025, zc + 0.025, C_TIMBER_CREAM)
        # Clean dark reflective glass pane with subtle lower warm tint (no blown-out corner dots)
        gx = x_face + out_dir * 0.012
        px = x_face + out_dir * 0.036
        if out_dir < 0:
            glass.quad((gx, y_sill + 0.03, z0 + 0.03), (gx, y_sill + 0.03, z1 - 0.03),
                       (gx, y_top - 0.03, z1 - 0.03), (gx, y_top - 0.03, z0 + 0.03), C_GLASS)
            glow.quad((px, y_sill + 0.14, z0 + 0.12), (px, y_sill + 0.14, z1 - 0.12),
                      (px, y_sill + h * 0.42, z1 - 0.12), (px, y_sill + h * 0.42, z0 + 0.12), C_WARM)
        else:
            glass.quad((gx, y_sill + 0.03, z1 - 0.03), (gx, y_sill + 0.03, z0 + 0.03),
                       (gx, y_top - 0.03, z0 + 0.03), (gx, y_top - 0.03, z1 - 0.03), C_GLASS)
            glow.quad((px, y_sill + 0.14, z1 - 0.12), (px, y_sill + 0.14, z0 + 0.12),
                      (px, y_sill + h * 0.42, z0 + 0.12), (px, y_sill + h * 0.42, z1 - 0.12), C_WARM)

    def add_window_z(z_face: float, out_dir: float, xc: float, y_sill: float, w: float, h: float):
        x0, x1 = xc - w * 0.5, xc + w * 0.5
        y_top = y_sill + h
        sz0 = min(z_face, z_face + out_dir * 0.16)
        sz1 = max(z_face, z_face + out_dir * 0.16)
        stone.box(x0 - 0.10, x1 + 0.10, y_sill - 0.14, y_sill + 0.02, sz0, sz1, C_ASHLAR_TRIM)
        stone.box(x0 - 0.12, x1 + 0.12, y_top, y_top + 0.24, sz0, sz1, C_ASHLAR_TRIM)
        fz = z_face + out_dir * 0.03
        timber.box(x0, x0 + 0.07, y_sill + 0.02, y_top, fz - 0.03, fz + 0.03, C_TIMBER_CREAM)
        timber.box(x1 - 0.07, x1, y_sill + 0.02, y_top, fz - 0.03, fz + 0.03, C_TIMBER_CREAM)
        timber.box(x0, x1, y_sill + 0.02, y_sill + 0.09, fz - 0.03, fz + 0.03, C_TIMBER_CREAM)
        timber.box(x0, x1, y_top - 0.07, y_top, fz - 0.03, fz + 0.03, C_TIMBER_CREAM)
        ym = y_sill + h * 0.52
        timber.box(x0, x1, ym - 0.035, ym + 0.035, fz - 0.03, fz + 0.03, C_TIMBER_CREAM)
        timber.box(xc - 0.025, xc + 0.025, y_sill + 0.02, y_top, fz - 0.025, fz + 0.025, C_TIMBER_CREAM)
        gz = z_face + out_dir * 0.012
        pz = z_face + out_dir * 0.036
        if out_dir > 0:
            glass.quad((x0 + 0.03, y_sill + 0.03, gz), (x1 - 0.03, y_sill + 0.03, gz),
                       (x1 - 0.03, y_top - 0.03, gz), (x0 + 0.03, y_top - 0.03, gz), C_GLASS)
            glow.quad((x0 + 0.12, y_sill + 0.14, pz), (x1 - 0.12, y_sill + 0.14, pz),
                      (x1 - 0.12, y_sill + h * 0.42, pz), (x0 + 0.12, y_sill + h * 0.42, pz), C_WARM)
        else:
            glass.quad((x1 - 0.03, y_sill + 0.03, gz), (x0 + 0.03, y_sill + 0.03, gz),
                       (x0 + 0.03, y_top - 0.03, gz), (x1 - 0.03, y_top - 0.03, gz), C_GLASS)
            glow.quad((x1 - 0.12, y_sill + 0.14, pz), (x0 + 0.12, y_sill + 0.14, pz),
                      (x0 + 0.12, y_sill + h * 0.42, pz), (x1 - 0.12, y_sill + h * 0.42, pz), C_WARM)

    # ════════════════════════════════════════════════════════════════════════
    # 1. Ground-level Station Square forecourt apron (flush at Y = -0.58 m)
    # ════════════════════════════════════════════════════════════════════════
    platform.box(-17.8, 6.2, PLINTH_BOT_Y, GROUND_Y, -27.5, 21.4, C_PAVING, bottom=True)
    # Dressed kerb along west Station Square edge
    stone.box(-18.0, -17.7, GROUND_Y - 0.15, GROUND_Y + 0.09, -27.5, 21.4, C_COPING)

    # ════════════════════════════════════════════════════════════════════════
    # 2. Main 2-Storey Victorian Caithness Stone Headhouse (way/439067727)
    # ════════════════════════════════════════════════════════════════════════
    HX0, HX1 = -10.8, 5.6
    HZ0, HZ1 = -12.0, 16.2
    H_EAVE, H_RIDGE = 6.95, 11.15

    # Deep foundation plinth plunging below railhead (-1.25 m)
    stone.box(HX0 - 0.14, HX1 + 0.14, PLINTH_BOT_Y, 0.50, HZ0 - 0.14, HZ1 + 0.14, C_PLINTH, bottom=True)
    # Main coursed Caithness flagstone body
    wall_stone(HX0, HX1, 0.50, H_EAVE, HZ0, HZ1, "#746F66", courses=9)
    # Moulded sandstone stringcourse between ground & upper floor + eaves cornice
    stone.box(HX0 - 0.12, HX1 + 0.12, 3.45, 3.68, HZ0 - 0.12, HZ1 + 0.12, C_ASHLAR_TRIM)
    stone.box(HX0 - 0.16, HX1 + 0.16, H_EAVE - 0.24, H_EAVE + 0.04, HZ0 - 0.16, HZ1 + 0.16, C_ASHLAR_TRIM)
    # Gable triangles tucked tightly beneath roof ridge (zero sky gap)
    stone.gable_prism_z(HX0, HX1, H_EAVE - 0.04, H_RIDGE + 0.26, HZ0, HZ1, srgb("#6F6A62"))
    add_quoins(HX0, HZ0, 0.50, H_EAVE, 1, 1)
    add_quoins(HX1, HZ0, 0.50, H_EAVE, -1, 1)
    add_quoins(HX0, HZ1, 0.50, H_EAVE, 1, -1)
    add_quoins(HX1, HZ1, 0.50, H_EAVE, -1, -1)

    # Pitched grey Scottish slate roof + gable barge/coping stones
    roofs.pitched_roof_z(HX0, HX1, H_EAVE, H_RIDGE, HZ0, HZ1, overhang_x=0.58, overhang_z=0.45,
                         thickness=0.22, color_top=C_SLATE_DARK, color_edge=C_RIDGE)
    # Three tall Caithness stone chimney stacks with terracotta pots
    add_chimney(-2.6, HZ0 + 0.9, H_RIDGE - 0.6, H_RIDGE + 2.35, w=1.05, d=1.80, pots=2)
    add_chimney(-2.6, HZ1 - 0.9, H_RIDGE - 0.6, H_RIDGE + 2.35, w=1.05, d=1.80, pots=2)
    add_chimney(HX1 - 1.2, 2.2, H_EAVE + 0.4, H_RIDGE + 1.45, w=0.92, d=1.40, pots=2)

    # Sash windows on Station Square (-X) facade (ground + upper storeys)
    for zc in (-8.6, -4.4, 10.2, 13.4):
        add_window_x(HX0, -1, zc, 0.95, 1.35, 2.05)
        add_window_x(HX0, -1, zc, 4.15, 1.28, 1.80)
    # Upper windows above entrance portico
    for zc in (0.4, 4.0):
        add_window_x(HX0, -1, zc, 4.15, 1.28, 1.80)
    # East (+X) side facade sash windows
    for zc in (-8.0, -2.5, 3.0, 8.5, 13.2):
        add_window_x(HX1, 1, zc, 0.95, 1.35, 2.05)
        add_window_x(HX1, 1, zc, 4.15, 1.28, 1.80)
    # North upper gable window
    add_window_z(HZ0, -1, -2.6, 4.25, 1.50, 1.95)
    add_window_z(HZ0, -1, -2.6, 7.65, 1.15, 1.45)

    # Half-round cast-iron eaves gutters & downpipes
    for gx in (HX0 - 0.60, HX1 + 0.60):
        iron.cylinder_z(gx, H_EAVE - 0.28, HZ0 - 0.45, HZ1 + 0.45, 0.09, 6, C_IRON)
    for dx, dz in ((HX0 - 0.08, HZ0 + 0.65), (HX0 - 0.08, HZ1 - 0.65), (HX1 + 0.08, HZ0 + 0.65)):
        iron.cylinder_y(dx, dz, GROUND_Y, H_EAVE - 0.28, 0.06, 0.06, 6, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 3. Arched Station Square Entrance Portico (-X frontage)
    # ════════════════════════════════════════════════════════════════════════
    PX0, PX1 = -12.6, HX0
    PZ0, PZ1 = -1.6, 6.2
    # Raised landing + 2 wide steps down to Station Square (-0.58 m)
    stone.box(PX0 - 1.1, HX0, PLINTH_BOT_Y, GROUND_Y + 0.28, PZ0 - 0.4, PZ1 + 0.4, C_COPING)
    stone.box(PX0 - 1.5, PX0 - 1.1, PLINTH_BOT_Y, GROUND_Y + 0.14, PZ0 - 0.2, PZ1 + 0.2, C_COPING)
    # Side stone portico piers & cornice pediment
    stone.box(PX0, PX1, GROUND_Y + 0.28, 3.85, PZ0, PZ0 + 0.85, C_QUOIN)
    stone.box(PX0, PX1, GROUND_Y + 0.28, 3.85, PZ1 - 0.85, PZ1, C_QUOIN)
    stone.box(PX0 - 0.18, PX1, 3.60, 4.18, PZ0 - 0.25, PZ1 + 0.25, C_ASHLAR_TRIM)
    # Gabled portico slate roof
    roofs.box(PX0 - 0.28, PX1 + 0.05, 4.18, 4.42, PZ0 - 0.30, PZ1 + 0.30, C_SLATE_MID)
    # Recessed double timber station entrance doors + fanlight
    timber.box(HX0 - 0.16, HX0 + 0.02, GROUND_Y + 0.28, 2.75, 0.85, 3.75, C_DOOR_NAVY)
    timber.box(HX0 - 0.19, HX0 - 0.15, GROUND_Y + 0.34, 2.68, 2.26, 2.34, C_TIMBER_CREAM)
    # Keystone arch trim & warm transom fanlight
    stone.box(HX0 - 0.20, HX0 + 0.02, 2.75, 3.22, 0.72, 0.90, C_ASHLAR_TRIM)
    stone.box(HX0 - 0.20, HX0 + 0.02, 2.75, 3.22, 3.70, 3.88, C_ASHLAR_TRIM)
    stone.box(HX0 - 0.24, HX0 + 0.02, 3.18, 3.46, 2.12, 2.48, C_COPING)  # keystone
    glow.quad((HX0 - 0.12, 2.78, 0.92), (HX0 - 0.12, 2.78, 3.68),
              (HX0 - 0.12, 3.20, 3.68), (HX0 - 0.12, 3.20, 0.92), C_WARM)
    # Brass-on-slate EST. 1874 heritage plaque mounted cleanly on solid stone pier between portico & window
    stone.box(HX0 - 0.12, HX0, 1.50, 2.68, 6.60, 8.92, C_ASHLAR_TRIM)
    signs.sign_quad((HX0 - 0.15, 1.58, 6.68), (HX0 - 0.15, 1.58, 8.84),
                    (HX0 - 0.15, 2.60, 8.84), (HX0 - 0.15, 2.60, 6.68), 512, 160, 1024, 320)
    # Main Station Square THURSO fascia board mounted cleanly ABOVE the portico cornice (zero clipping!)
    iron.box(PX0 - 0.24, PX0 - 0.10, 4.44, 5.56, -1.55, 6.15, C_IRON)
    signs.sign_quad((PX0 - 0.27, 4.52, -1.45), (PX0 - 0.27, 4.52, 6.05),
                    (PX0 - 0.27, 5.48, 6.05), (PX0 - 0.27, 5.48, -1.45), 0, 0, 1024, 160)
    # Flanking portico globe lanterns
    for lz in (PZ0 + 0.42, PZ1 - 0.42):
        iron.box(PX0 - 0.28, PX0, 2.65, 2.75, lz - 0.05, lz + 0.05, C_IRON)
        glow.cylinder_y(PX0 - 0.22, lz, 2.38, 2.66, 0.13, 0.11, 8, C_WARM)
        iron.cylinder_y(PX0 - 0.22, lz, 2.66, 2.82, 0.15, 0.02, 8, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 4. North Single-Storey Stone Parcel & Baggage Wing (Z in [-24.0, -12.0])
    # ════════════════════════════════════════════════════════════════════════
    WX0, WX1 = -10.8, -1.8
    WZ0, WZ1 = -24.0, -12.0
    stone.box(WX0 - 0.12, WX1 + 0.12, PLINTH_BOT_Y, 0.45, WZ0 - 0.12, WZ1 + 0.12, C_PLINTH)
    wall_stone(WX0, WX1, 0.45, 3.90, WZ0, WZ1, "#868178", courses=4)
    stone.box(WX0 - 0.14, WX1 + 0.14, 3.68, 3.94, WZ0 - 0.14, WZ1 + 0.14, C_ASHLAR_TRIM)
    stone.gable_prism_z(WX0, WX1, 3.90, 6.45, WZ0, WZ1, srgb("#837E75"))
    roofs.pitched_roof_z(WX0, WX1, 3.90, 6.45, WZ0, WZ1, overhang_x=0.45, overhang_z=0.38,
                         thickness=0.18, color_top=C_SLATE_MID, color_edge=C_RIDGE)
    add_chimney(-6.3, WZ0 + 0.85, 6.0, 8.20, w=0.88, d=1.20, pots=2)
    add_quoins(WX0, WZ0, 0.45, 3.90, 1, 1)
    add_quoins(WX1, WZ0, 0.45, 3.90, -1, 1)
    for zc in (-20.8, -15.6):
        add_window_x(WX0, -1, zc, 1.05, 1.25, 1.75)
    # Track-facing parcel loading door on +X
    stone.box(WX1 - 0.05, WX1 + 0.12, 2.55, 2.82, -19.2, -16.6, C_ASHLAR_TRIM)
    timber.box(WX1 - 0.02, WX1 + 0.06, GROUND_Y + 0.06, 2.55, -19.0, -16.8, C_TIMBER_DARK)

    # ════════════════════════════════════════════════════════════════════════
    # 5. South Terminus Cross-Concourse Gable (Z in [+16.2, +19.6])
    #    Leaves 1.8 m covered terminus bay so red buffer stops stand proud!
    # ════════════════════════════════════════════════════════════════════════
    CZ0, CZ1 = 16.2, 19.6
    CC_EAVE, CC_RIDGE = 5.85, 8.85
    stone.box(HX0 - 0.12, HX1 + 0.12, PLINTH_BOT_Y, 0.50, CZ0, CZ1 + 0.10, C_PLINTH, bottom=True)
    wall_stone(HX0, HX1, 0.50, CC_EAVE, CZ0, CZ1, "#746F66", courses=6)
    stone.box(HX0 - 0.14, HX1 + 0.14, CC_EAVE - 0.20, CC_EAVE + 0.04, CZ0, CZ1 + 0.14, C_ASHLAR_TRIM)
    stone.gable_prism_z(HX0, HX1, CC_EAVE - 0.04, CC_RIDGE + 0.22, CZ0, CZ1, srgb("#6F6A62"))
    roofs.pitched_roof_z(HX0, HX1, CC_EAVE, CC_RIDGE, CZ0, CZ1, overhang_x=0.52, overhang_z=0.50,
                         thickness=0.20, color_top=C_SLATE_DARK, color_edge=C_RIDGE)
    # Recessed glazed concourse archway window facing south down the rails
    add_window_z(CZ1, 1, 0.0, 2.25, 3.60, 2.40)
    add_window_z(CZ1, 1, -6.4, 2.25, 3.20, 2.40)
    add_window_z(CZ1, 1, 3.4, 2.25, 2.10, 2.40)
    # Main South Gable THURSO Signboard (facing +Z down Platform 1 & approach, shifted clear of wing roofline)
    iron.box(-6.10, 2.30, 5.26, 6.72, CZ1 + 0.04, CZ1 + 0.14, C_IRON)
    signs.sign_quad((-6.00, 5.34, CZ1 + 0.16), (2.20, 5.34, CZ1 + 0.16),
                    (2.20, 6.64, CZ1 + 0.16), (-6.00, 6.64, CZ1 + 0.16), 0, 0, 1024, 160)
    # Crisp cast-iron overhead trough light bar illuminating THURSO signboard at twilight
    iron.box(-6.12, 2.32, 6.76, 6.88, CZ1 + 0.06, CZ1 + 0.44, C_IRON)
    for bx in (-5.6, -2.0, 1.8):
        iron.box(bx - 0.04, bx + 0.04, 6.70, 6.80, CZ1 + 0.04, CZ1 + 0.36, C_IRON)
    glow.quad((-5.96, 6.75, CZ1 + 0.40), (2.16, 6.75, CZ1 + 0.40),
              (2.16, 6.75, CZ1 + 0.16), (-5.96, 6.75, CZ1 + 0.16), C_WARM)
    # Victorian Station Clock centered in the south gable above the fascia!
    iron.cylinder_z(-2.6, 7.72, CZ1 + 0.02, CZ1 + 0.22, 0.88, 20, C_IRON)
    signs.sign_quad((-3.38, 6.94, CZ1 + 0.24), (-1.82, 6.94, CZ1 + 0.24),
                    (-1.82, 8.50, CZ1 + 0.24), (-3.38, 8.50, CZ1 + 0.24), 512, 320, 704, 512)
    # Cross-concourse eaves gutters & downpipes
    for gx in (HX0 - 0.54, HX1 + 0.54):
        iron.cylinder_z(gx, CC_EAVE - 0.24, CZ0, CZ1 + 0.48, 0.08, 6, C_IRON)
    iron.cylinder_y(HX1 + 0.08, CZ1 - 0.35, GROUND_Y, CC_EAVE - 0.24, 0.055, 0.055, 6, C_IRON)
    # Gable finial
    iron.cylinder_y(-2.6, CZ1 + 0.40, CC_RIDGE, CC_RIDGE + 1.05, 0.045, 0.015, 6, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 6. Platform 1 Trackside Waiting Room Wing (Z in [+21.4, +47.0], X in [-10.6, -5.6])
    # ════════════════════════════════════════════════════════════════════════
    RX0, RX1 = -10.6, -5.6
    RZ0, RZ1 = 21.4, 47.0
    # Solid foundation plinth plunging well below ground (-1.45 m) through platform level (+1.10 m)
    stone.box(RX0 - 0.12, RX1 + 0.12, PLINTH_BOT_Y - 0.20, PLATFORM_TOP_Y + 0.18, RZ0, RZ1 + 0.12, C_PLINTH, bottom=True)
    # Continuous closed stone annex body seated solidly onto the plinth + dressed sandstone stringcourse
    wall_stone(RX0, RX1, PLATFORM_TOP_Y + 0.16, 4.45, RZ0, RZ1, "#8A847B", courses=1)
    stone.box(RX0 - 0.12, RX1 + 0.12, 4.24, 4.48, RZ0, RZ1 + 0.12, C_ASHLAR_TRIM, bottom=True)
    # Closed triangular gable end prism tucked snugly beneath the slate roof ridge
    stone.gable_prism_z(RX0, RX1, 4.44, 6.12, RZ0, RZ1, srgb("#868077"))
    roofs.pitched_roof_z(RX0, RX1, 4.45, 6.05, RZ0, RZ1, overhang_x=0.35, overhang_z=0.35,
                         thickness=0.16, color_top=C_SLATE_MID, color_edge=C_RIDGE)
    add_quoins(RX0, RZ1, GROUND_Y, 4.45, 1, -1)
    # Tucked onto outer west shoulder (Z=29.0) so south gable "THURSO" signboard is 100% unobstructed from chase views!
    add_chimney(-9.85, 29.0, 5.15, 6.35, w=0.74, d=0.92, pots=1)
    # Waiting-room cast-iron west gutter & downpipes
    iron.cylinder_z(RX0 - 0.36, 4.26, RZ0, RZ1 + 0.35, 0.075, 6, C_IRON)
    for dz in (23.0, 35.0, 46.2):
        iron.cylinder_y(RX0 - 0.08, dz, GROUND_Y, 4.26, 0.052, 0.052, 6, C_IRON)
    for zc in (26.0, 34.5, 42.5):
        add_window_x(RX0, -1, zc, 1.35, 1.30, 1.85)
    # Waiting-room doors & windows facing Platform 1 (+X)
    for dz in (28.0, 39.2):
        timber.box(RX1 - 0.04, RX1 + 0.06, PLATFORM_TOP_Y, 3.05, dz - 0.72, dz + 0.72, C_TIMBER_GREEN)
        glass.quad((RX1 + 0.07, 1.90, dz + 0.50), (RX1 + 0.07, 1.90, dz - 0.50),
                   (RX1 + 0.07, 2.90, dz - 0.50), (RX1 + 0.07, 2.90, dz + 0.50), C_GLASS)
        glow.quad((RX1 + 0.085, 1.98, dz + 0.40), (RX1 + 0.085, 1.98, dz - 0.40),
                  (RX1 + 0.085, 2.40, dz - 0.40), (RX1 + 0.085, 2.40, dz + 0.40), C_WARM)
    for wz in (25.2, 36.2, 43.4):
        add_window_x(RX1, 1, wz, 1.65, 1.30, 1.50)

    # Platform 1 badge & Far North Line timetable poster mounted on waiting-room wall
    iron.box(RX1, RX1 + 0.05, 1.48, 2.74, 22.8, 24.5, C_IRON)
    signs.sign_quad((RX1 + 0.06, 1.54, 24.44), (RX1 + 0.06, 1.54, 22.86),
                    (RX1 + 0.06, 2.68, 22.86), (RX1 + 0.06, 2.68, 24.44), 704, 320, 1024, 512)
    iron.box(RX1, RX1 + 0.05, 1.38, 2.48, 30.8, 33.7, C_IRON)
    signs.sign_quad((RX1 + 0.06, 1.44, 33.64), (RX1 + 0.06, 1.44, 30.86),
                    (RX1 + 0.06, 2.42, 30.86), (RX1 + 0.06, 2.42, 33.64), 0, 320, 512, 512)

    # ════════════════════════════════════════════════════════════════════════
    # 7. Ground-Level Platform 1 (way/289096371): 170.4 m long, Y = 0.915 m
    #    Clear of Track 1 (x = -1.70 leaves 80 mm beyond -1.62 envelope)
    # ════════════════════════════════════════════════════════════════════════
    PLAT_X0, PLAT_X1 = -7.30, -1.70
    PLAT_Z0, PLAT_Z1 = 21.4, 191.8
    # Masonry platform front skirt plunging down below railhead
    stone.box(PLAT_X0, PLAT_X1 - 0.12, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, PLAT_Z0, PLAT_Z1, C_PLINTH)
    # Rear stone retaining lip along ground level
    stone.box(PLAT_X0 - 0.08, PLAT_X0 + 0.25, PLINTH_BOT_Y, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_DRYSTONE)
    # Platform top asphalt/granite surface (exact Y = 0.915 m)
    platform.box(PLAT_X0, PLAT_X1 - 0.55, PLATFORM_TOP_Y - 0.14, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_ASPHALT)
    # Dressed sandstone coping edge slabs (overhanging lip)
    platform.box(PLAT_X1 - 0.55, PLAT_X1, PLATFORM_TOP_Y - 0.14, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_COPING)
    # Tactile blister paving strip & crisp white safety line (raised +2 mm to prevent z-fighting)
    platform.box(PLAT_X1 - 1.15, PLAT_X1 - 0.72, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.004, PLAT_Z0 + 0.4, PLAT_Z1 - 0.4, C_TACTILE)
    platform.box(PLAT_X1 - 0.70, PLAT_X1 - 0.58, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.005, PLAT_Z0 + 0.4, PLAT_Z1 - 0.4, C_WHITE_LINE)

    # Low Caithness dry-stone boundary wall along the rear of Platform 1 (south of waiting room)
    # Articulated with stone buttress piers and chamfered coping slabs so window views (d4) read cleanly with depth.
    wall_stone(PLAT_X0, PLAT_X0 + 0.48, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.02, RZ1, PLAT_Z1, "#6C6A63", courses=1)
    stone.box(PLAT_X0 - 0.08, PLAT_X0 + 0.56, PLATFORM_TOP_Y + 1.02, PLATFORM_TOP_Y + 1.15, RZ1, PLAT_Z1, C_COPING)
    stone.box(PLAT_X0 - 0.03, PLAT_X0 + 0.51, PLATFORM_TOP_Y + 1.15, PLATFORM_TOP_Y + 1.21, RZ1, PLAT_Z1, C_ASHLAR_TRIM)
    for pz in (55.0, 64.0, 73.0, 86.0, 100.0, 114.0, 128.0, 142.0, 156.0, 170.0, 184.0):
        stone.box(PLAT_X0 - 0.08, PLAT_X0 + 0.62, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.05, pz - 0.34, pz + 0.34, C_QUOIN)
        stone.box(PLAT_X0 - 0.12, PLAT_X0 + 0.66, PLATFORM_TOP_Y + 1.05, PLATFORM_TOP_Y + 1.24, pz - 0.39, pz + 0.39, C_COPING)
    # Freestanding ScotRail running-in nameplate in the open platform bay (visible from lounge window d4)
    for sz in (68.4, 114.0):
        iron.cylinder_y(-6.50, sz - 1.15, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.78, 0.045, 0.045, 8, C_IRON)
        iron.cylinder_y(-6.50, sz + 1.15, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.78, 0.045, 0.045, 8, C_IRON)
        iron.box(-6.54, -6.44, PLATFORM_TOP_Y + 1.06, PLATFORM_TOP_Y + 1.76, sz - 1.25, sz + 1.25, C_IRON)
        signs.sign_quad((-6.43, PLATFORM_TOP_Y + 1.10, sz + 1.20), (-6.43, PLATFORM_TOP_Y + 1.10, sz - 1.20),
                        (-6.43, PLATFORM_TOP_Y + 1.72, sz - 1.20), (-6.43, PLATFORM_TOP_Y + 1.72, sz + 1.20), 0, 160, 512, 320)
    # South end timber gate/railing return
    iron.box(PLAT_X0, PLAT_X1, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.02, PLAT_Z1 - 0.08, PLAT_Z1, C_IRON)

    # ════════════════════════════════════════════════════════════════════════
    # 8. Signature Timber & Cast-Iron Awning Canopy over Platform 1
    #    X in [-5.65, -1.82] (180 mm clear of Track 1 envelope), Z in [+21.4, +57.8]
    # ════════════════════════════════════════════════════════════════════════
    CAN_X0, CAN_X1 = -5.65, -1.82
    CAN_Z0, CAN_Z1 = 21.4, 57.8
    CAN_Y0, CAN_Y1 = 4.65, 3.68  # slopes down toward trackside
    # Sloped canopy top (slate-zinc)
    dx_c = CAN_X1 - CAN_X0
    dy_c = CAN_Y1 - CAN_Y0
    roofs.quad((CAN_X0, CAN_Y0 + 0.14, CAN_Z0), (CAN_X0, CAN_Y0 + 0.14, CAN_Z1),
               (CAN_X1, CAN_Y1 + 0.14, CAN_Z1), (CAN_X1, CAN_Y1 + 0.14, CAN_Z0), C_SLATE_DARK)
    # Underside dark-timber soffit boarding
    timber.quad((CAN_X0, CAN_Y0, CAN_Z1), (CAN_X0, CAN_Y0, CAN_Z0),
                (CAN_X1, CAN_Y1, CAN_Z0), (CAN_X1, CAN_Y1, CAN_Z1), C_TIMBER_DARK)
    # Exposed longitudinal timber purlins
    for f in (0.20, 0.45, 0.72, 0.96):
        px = CAN_X0 + dx_c * f
        py = CAN_Y0 + dy_c * f
        timber.box(px - 0.07, px + 0.07, py - 0.14, py + 0.04, CAN_Z0, CAN_Z1, C_TIMBER_DARK)
    # Trackside eaves fascia beam & scalloped Victorian cream timber valance
    timber.box(CAN_X1 - 0.08, CAN_X1 + 0.02, CAN_Y1 - 0.18, CAN_Y1 + 0.18, CAN_Z0, CAN_Z1, C_TIMBER_GREEN)
    tooth_pitch = 0.65
    zt = CAN_Z0
    while zt + tooth_pitch <= CAN_Z1 + 0.01:
        zm = zt + tooth_pitch * 0.5
        timber.box(CAN_X1 - 0.04, CAN_X1 + 0.01, CAN_Y1 - 0.36, CAN_Y1 - 0.18, zt + 0.03, zt + tooth_pitch - 0.03, C_TIMBER_CREAM)
        timber.box(CAN_X1 - 0.04, CAN_X1 + 0.01, CAN_Y1 - 0.48, CAN_Y1 - 0.36, zm - 0.14, zm + 0.14, C_TIMBER_CREAM)
        zt += tooth_pitch
    # Guttered trackside eaves
    iron.cylinder_z(CAN_X1 + 0.08, CAN_Y1 - 0.08, CAN_Z0, CAN_Z1, 0.075, 6, C_IRON)

    # 8 Cast-iron Scottish heritage columns with ornate diagonal + scroll brackets
    col_x = -2.42
    col_zs = [23.8 + i * 4.8 for i in range(8)]
    for cz in col_zs:
        # Moulded octagonal plinth base flush at PLATFORM_TOP_Y
        iron.cylinder_y(col_x, cz, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.38, 0.21, 0.16, 8, C_IRON)
        iron.cylinder_y(col_x, cz, PLATFORM_TOP_Y + 0.38, PLATFORM_TOP_Y + 0.54, 0.16, 0.11, 8, C_IRON)
        # Fluted column shaft
        col_top_y = CAN_Y0 + dy_c * ((col_x - CAN_X0) / dx_c) - 0.12
        iron.cylinder_y(col_x, cz, PLATFORM_TOP_Y + 0.54, col_top_y - 0.24, 0.09, 0.075, 8, C_IRON)
        # Ornate capital ring
        iron.cylinder_y(col_x, cz, col_top_y - 0.24, col_top_y, 0.10, 0.18, 8, C_IRON)
        # Cross timber rafter beam
        timber.box(CAN_X0, CAN_X1, col_top_y - 0.04, col_top_y + 0.16, cz - 0.08, cz + 0.08, C_TIMBER_DARK)
        # Ornate diagonal cast-iron brace brackets (+/-Z along eaves beam)
        for sd in (-1.0, 1.0):
            iron.box(col_x - 0.035, col_x + 0.035, col_top_y - 0.90, col_top_y - 0.08,
                     min(cz, cz + sd * 0.85), max(cz, cz + sd * 0.85), C_IRON)
        # Inner bracket reaching toward the waiting room wall (raised clear of hanging THURSO sign sightline)
        iron.box(CAN_X0 + 0.05, col_x, col_top_y - 0.16, col_top_y - 0.02, cz - 0.04, cz + 0.04, C_IRON)
        iron.box(CAN_X0 + 0.05, col_x - 0.65, col_top_y - 0.48, col_top_y - 0.36, cz - 0.04, cz + 0.04, C_IRON)
        # Under-canopy pendant globe light centered between column pairs (skip sign-occupied bays!)
        if cz < 56.0:
            lz = cz + 2.4
            if abs(lz - 26.2) > 0.5 and abs(lz - 40.6) > 0.5:
                ly = CAN_Y0 + dy_c * 0.52 - 0.10
                iron.cylinder_y(-3.65, lz, ly - 0.52, ly, 0.025, 0.025, 6, C_IRON)
                glow.cylinder_y(-3.65, lz, ly - 0.76, ly - 0.52, 0.13, 0.16, 8, C_WARM)
                iron.cylinder_y(-3.65, lz, ly - 0.54, ly - 0.44, 0.18, 0.05, 8, C_IRON)

    # Rear timber support posts for canopy south of waiting room (Z in [47.0, 57.8])
    for cz in (49.2, 53.6, 57.4):
        iron.cylinder_y(CAN_X0 + 0.18, cz, PLATFORM_TOP_Y, CAN_Y0, 0.08, 0.07, 8, C_IRON)

    # Double-sided hanging canopy THURSO signs in column-free mid-bays (Z=26.2 and Z=40.6, lowered clear of canopy beam)
    for sz in (26.2, 40.6):
        iron.cylinder_y(-4.65, sz, 3.36, 4.38, 0.024, 0.024, 6, C_IRON)
        iron.cylinder_y(-3.05, sz, 3.36, 4.02, 0.024, 0.024, 6, C_IRON)
        iron.box(-5.02, -2.68, 2.62, 3.38, sz - 0.035, sz + 0.035, C_IRON)
        signs.sign_quad((-4.96, 2.68, sz + 0.055), (-2.74, 2.68, sz + 0.055),
                        (-2.74, 3.32, sz + 0.055), (-4.96, 3.32, sz + 0.055), 0, 160, 512, 320)
        signs.sign_quad((-2.74, 2.68, sz - 0.055), (-4.96, 2.68, sz - 0.055),
                        (-4.96, 3.32, sz - 0.055), (-2.74, 3.32, sz - 0.055), 0, 160, 512, 320)

    # ════════════════════════════════════════════════════════════════════════
    # 9. Platform Furniture (strictly min-Y = PLATFORM_TOP_Y = 0.915 m)
    # ════════════════════════════════════════════════════════════════════════
    def add_bench(xc: float, zc: float, length: float = 2.15):
        y0 = PLATFORM_TOP_Y
        # Cast-iron side legs / scroll frames (placed inside furniture bucket for clean contact gate)
        for sd in (-0.42, 0.42):
            zz = zc + sd * length
            furniture.box(xc - 0.28, xc + 0.28, y0, y0 + 0.44, zz - 0.05, zz + 0.05, C_TIMBER_GREEN, bottom=True)
            furniture.box(xc - 0.30, xc - 0.16, y0 + 0.44, y0 + 0.90, zz - 0.05, zz + 0.05, C_TIMBER_GREEN)
            furniture.box(xc - 0.24, xc + 0.24, y0 + 0.62, y0 + 0.68, zz - 0.04, zz + 0.04, C_TIMBER_GREEN)
        # Slatted timber seat & backrest
        for i in range(4):
            sx = xc - 0.16 + i * 0.13
            furniture.box(sx, sx + 0.095, y0 + 0.44, y0 + 0.49, zc - length * 0.5, zc + length * 0.5, C_TIMBER_DARK)
        for j in range(3):
            by = y0 + 0.58 + j * 0.12
            furniture.box(xc - 0.22, xc - 0.16, by, by + 0.09, zc - length * 0.5, zc + length * 0.5, C_TIMBER_DARK)

    def add_shelter(zc: float):
        y0 = PLATFORM_TOP_Y
        sx0, sx1 = -6.75, -4.45
        sz0, sz1 = zc - 3.0, zc + 3.0
        # Timber/green base plinth flush at PLATFORM_TOP_Y
        furniture.box(sx0, sx1, y0, y0 + 0.32, sz0, sz1, C_TIMBER_GREEN, bottom=True)
        # Corner posts & rear frame
        for px in (sx0, sx1 - 0.12):
            for pz in (sz0, zc, sz1 - 0.12):
                furniture.box(px, px + 0.12, y0 + 0.32, y0 + 2.48, pz, pz + 0.12, C_TIMBER_GREEN)
        furniture.box(sx0, sx0 + 0.10, y0 + 0.32, y0 + 2.48, sz0, sz1, C_TIMBER_GREEN)
        furniture.box(sx0 - 0.15, sx1 + 0.22, y0 + 2.46, y0 + 2.66, sz0 - 0.20, sz1 + 0.20, C_SLATE_DARK)
        # Glass windbreak side panes
        glass.quad((sx0 + 0.12, y0 + 0.42, sz0 + 0.05), (sx1 - 0.12, y0 + 0.42, sz0 + 0.05),
                   (sx1 - 0.12, y0 + 2.36, sz0 + 0.05), (sx0 + 0.12, y0 + 2.36, sz0 + 0.05), C_GLASS)
        glass.quad((sx1 - 0.12, y0 + 0.42, sz1 - 0.05), (sx0 + 0.12, y0 + 0.42, sz1 - 0.05),
                   (sx0 + 0.12, y0 + 2.36, sz1 - 0.05), (sx1 - 0.12, y0 + 2.36, sz1 - 0.05), C_GLASS)
        add_bench(sx0 + 0.52, zc, length=2.4)

    def add_planter(xc: float, zc: float, base_y: float, in_furniture: bool = False):
        target = furniture if in_furniture else timber
        target.cylinder_y(xc, zc, base_y, base_y + 0.54, 0.38, 0.44, 8, C_TIMBER_DARK)
        target.cylinder_y(xc, zc, base_y + 0.54, base_y + 0.78, 0.42, 0.24, 7, C_GRASS)
        target.cylinder_y(xc, zc, base_y + 0.72, base_y + 0.90, 0.26, 0.08, 6, C_HEATHER)

    for bz in (26.2, 35.8, 46.8, 52.8, 68.4, 114.0):
        add_bench(-5.85 if bz > 60.0 else -5.05, bz)
    add_shelter(88.0)
    add_shelter(134.0)
    add_planter(-4.75, 22.8, PLATFORM_TOP_Y, in_furniture=True)
    add_planter(-5.95, 65.4, PLATFORM_TOP_Y, in_furniture=True)
    add_planter(-5.95, 71.4, PLATFORM_TOP_Y, in_furniture=True)
    # Station Square forecourt planters (seated at GROUND_Y)
    add_planter(-14.2, -1.9, GROUND_Y, in_furniture=False)
    add_planter(-14.2, 6.5, GROUND_Y, in_furniture=False)

    # ════════════════════════════════════════════════════════════════════════
    # 10. Scottish Heritage Cast-Iron Lampposts (Platform 1 + Station Square)
    #     Spaced clear of the lounge window seat at Z~68 m so no black pole cuts the frame!
    # ════════════════════════════════════════════════════════════════════════
    def add_lamp(xc: float, zc: float, base_y: float, height: float = 3.75):
        iron.cylinder_y(xc, zc, base_y, base_y + 0.65, 0.18, 0.11, 6, C_IRON)
        iron.cylinder_y(xc, zc, base_y + 0.65, base_y + height - 0.58, 0.075, 0.048, 8, C_IRON)
        # Traditional ladder cross-bar
        iron.cylinder_z(xc, base_y + height - 0.92, zc - 0.32, zc + 0.32, 0.025, 6, C_IRON)
        # Victorian glazed four-sided lantern crown
        ly0 = base_y + height - 0.58
        ly1 = base_y + height - 0.08
        iron.cylinder_y(xc, zc, ly0 - 0.06, ly0, 0.08, 0.16, 4, C_IRON)
        glow.cylinder_y(xc, zc, ly0, ly1, 0.14, 0.19, 4, C_WARM)
        iron.cylinder_y(xc, zc, ly1, ly1 + 0.22, 0.23, 0.025, 4, C_IRON)

    for lz in (61.5, 81.5, 106.0, 136.0, 164.0, 186.0):
        add_lamp(-3.05, lz, PLATFORM_TOP_Y, height=3.80)
    for lz in (-10.0, 2.3, 14.5):
        add_lamp(-15.8, lz, GROUND_Y, height=4.05)

    # ════════════════════════════════════════════════════════════════════════
    # 11. Terminus Buffer Stops (safely north of Z = +21.4 m clear envelope!)
    # ════════════════════════════════════════════════════════════════════════
    def add_buffer_stop(tx: float, tz: float = 20.3):
        for dx in (-0.72, 0.72):
            iron.box(tx + dx - 0.08, tx + dx + 0.08, RAIL_TOP_Y, 1.05, tz - 0.18, tz + 0.18, C_IRON)
            iron.box(tx + dx - 0.07, tx + dx + 0.07, RAIL_TOP_Y, 0.55, tz - 0.75, tz - 0.08, C_IRON)
        iron.box(tx - 1.15, tx + 1.15, 0.88, 1.18, tz + 0.12, tz + 0.28, C_BUFFER_RED)
        for dx in (-0.87, 0.87):
            iron.cylinder_z(tx + dx, 1.03, tz + 0.28, tz + 0.48, 0.16, 8, C_IRON)

    add_buffer_stop(0.0, 20.3)
    add_buffer_stop(3.4, 20.3)

    # Finalize meshes
    for bucket in (stone, roofs, platform, timber, iron, glass, glow, signs, furniture):
        bucket.finalize(root)

    # Required Chill Window sockets (matching station-craft contract)
    add_socket(root, "socket_sign_0", -2.6, 5.95, 19.78)
    add_socket(root, "socket_sign_1", -3.85, 3.24, 26.2)
    add_socket(root, "socket_clock_0", -2.6, 7.62, 19.82)
    add_socket(root, "socket_canopy_light_0", -3.65, 3.45, 31.0)
    add_socket(root, "socket_canopy_light_1", -3.65, 3.45, 45.4)
    for i, tz in enumerate((27.0, 34.0, 41.0, 50.0)):
        add_socket(root, f"socket_traveler_{i}", -3.45, PLATFORM_TOP_Y, tz)

    return root


def add_preview_context():
    """Temporary studio ground, gravel, grass & twin rails ONLY for Cycles previews (never exported)."""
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

    # Broad Caithness coastal meadow ground plane at GROUND_Y
    studio_box("GroundMeadow", -180, 180, GROUND_Y - 0.5, GROUND_Y - 0.01, -180, 260, "#5F6B50", 0.94)
    # Station Square tarmac approach
    studio_box("ForecourtRoad", -48, -17.8, GROUND_Y - 0.04, GROUND_Y, -45, 55, "#4A4E52", 0.85)
    # Ballast bed for Track 1 & run-round siding
    studio_box("BallastBed", -2.2, 5.8, GROUND_Y, -0.14, 18.0, 220.0, "#6E6A63", 0.92)
    # Twin running rails (standard gauge 1.435 m) on both tracks
    for tx in (0.0, 3.4):
        for off in (-0.7175, 0.7175):
            studio_box(f"Rail_{tx}_{off}", tx + off - 0.04, tx + off + 0.04, -0.14, 0.0, 20.5, 220.0, "#8B9096", 0.35)
    return col


def render_previews(preview_dir: str):
    os.makedirs(preview_dir, exist_ok=True)
    ctx_col = add_preview_context()

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "AgX"

    # Crisp Scottish Highland late-afternoon sun + cool coastal sky (balanced AgX exposure!)
    scene.view_settings.exposure = -1.75
    world = bpy.data.worlds.new("ScottishSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(22.0)
    sky.sun_rotation = math.radians(122.0)
    sky.air_density = 1.15
    bg.inputs["Strength"].default_value = 0.24
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Soft fill lamp from north-west for readable shadow detail in masonry
    fill_data = bpy.data.lights.new("Fill", type="AREA")
    fill_data.energy = 6000.0
    fill_data.size = 18.0
    fill_data.color = (0.82, 0.90, 1.0)
    fill_obj = bpy.data.objects.new("Fill", fill_data)
    fill_obj.location = bl(-26, 18, -14)
    direction = bl(-4, 4, 8) - fill_obj.location
    fill_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    ctx_col.objects.link(fill_obj)

    # Soft under-canopy preview fill ONLY so rafters, brackets & hanging sign read clearly
    canopy_fill = bpy.data.lights.new("CanopyFill", type="AREA")
    canopy_fill.energy = 260.0
    canopy_fill.size = 4.0
    canopy_fill.color = (1.0, 0.88, 0.70)
    cf_obj = bpy.data.objects.new("CanopyFill", canopy_fill)
    cf_obj.location = bl(-3.8, 3.1, 31.5)
    cf_dir = bl(-3.8, 2.9, 25.0) - cf_obj.location
    cf_obj.rotation_euler = cf_dir.to_track_quat("-Z", "Y").to_euler()
    ctx_col.objects.link(cf_obj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    ctx_col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename: str, eye: tuple[float, float, float], target: tuple[float, float, float],
              lens: float = 32.0, ortho_scale: float | None = None, roll_90: bool = False):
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
        print(f"[thurso-preview] Rendered {scene.render.filepath}")

    # 1. Hero 3/4 exterior (track-and-platform side looking at south gable, canopy, buffer stops & chimneys)
    shoot("thurso_01_exterior_3q.jpg", eye=(14.5, 9.2, 56.0), target=(-4.5, 3.8, 17.5), lens=32.0)
    # 2. Platform & timber awning canopy close-up (eye-level looking north toward column-free THURSO sign & clock)
    shoot("thurso_02_platform_canopy.jpg", eye=(-3.9, 2.55, 37.5), target=(-3.9, 3.15, 20.0), lens=28.0)
    # 3. Station Square gable, Caithness masonry, portico, non-overlapping THURSO sign & EST. 1874 plaque
    shoot("thurso_03_gable_masonry.jpg", eye=(-28.5, 4.2, 11.5), target=(-10.8, 3.9, 2.5), lens=36.0)
    # 4. Orthographic top-down footprint (rotated horizontally so full 216 m station fills frame!)
    shoot("thurso_04_topdown_footprint.jpg", eye=(-4.0, 120.0, 84.0), target=(-4.0, 0.0, 84.0), ortho_scale=238.0, roll_90=True)


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    if len(args) < 2:
        raise SystemExit("Usage: thurso_station.py -- <out.glb> <atlas.png> [preview_dir]")
    out_glb, atlas_png = args[0], args[1]
    preview_dir = args[2] if len(args) >= 3 else None

    clear_scene()
    build_station(atlas_png)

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
    print(f"[thurso-station] Exported raw GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")

    if preview_dir:
        render_previews(preview_dir)


if __name__ == "__main__":
    main()
