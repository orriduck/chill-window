"""
Chill Window 2.0 — Blender 5.3.0 Station Hero Foundry Common Library (`station_common.py`).

Reusable metric-UV architectural primitives for sculpted Tier 1 hero stations and modular Tier 2
station assemblies, sharing canonical PBR material names bound at runtime by `StationManager` to
existing `public/textures/pbr/*` textures (0 new texture files, 0 extra WebGPU shader pipelines).

Coordinate Convention (matching StationBuilder, StationSurroundings.bakedRoot, and glTF 2.0):
  +X = flatLeft (passenger window side on odd stations like zurich-hb)
  +Y = Up (y = 0 is Track 1 railhead; PLATFORM_TOP_Y = 0.96 m)
  +Z = Forward along travel axis (z = 0 is stopS; terminusEndZ = 30.5 m at zurich-hb)
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from foundry_common import (  # noqa: E402
    M_G2B,
    add_box,
    add_cylinder,
    export_glb,
    finalize_bmesh,
    g2b,
    make_group,
    make_pbr_material,
    make_socket,
    reset_scene,
)

PLATFORM_TOP_Y = 0.96


def get_station_materials():
    """
    Canonical named placeholder materials for station hero GLBs.
    Runtime `StationManager.bindHeroStationGlb()` replaces these with pre-warmed shared
    WebGPU `MeshStandardNodeMaterial`s backed by `public/textures/pbr/*` and live CanvasTextures.
    """
    return {
        'sandstone_warm': make_pbr_material('sandstone_warm', '#cdbf9f', roughness=0.82, metallic=0.02),
        'stone_ashlar': make_pbr_material('stone_ashlar', '#9b968d', roughness=0.84, metallic=0.02),
        'limestone_warm': make_pbr_material('limestone_warm', '#d8ceb9', roughness=0.78, metallic=0.03),
        'concrete_arch': make_pbr_material('concrete_arch', '#c8c6be', roughness=0.78, metallic=0.04),
        'asphalt_platform': make_pbr_material('asphalt_platform', '#3b3e42', roughness=0.76, metallic=0.02),
        'paving_granite': make_pbr_material('paving_granite', '#8c8a84', roughness=0.82, metallic=0.02),
        'roof_slate': make_pbr_material('roof_slate', '#3a424d', roughness=0.62, metallic=0.08),
        'iron_dark': make_pbr_material('iron_dark', '#2a3038', roughness=0.48, metallic=0.78),
        'steel_brushed': make_pbr_material('steel_brushed', '#9aa4ae', roughness=0.34, metallic=0.82),
        'steel_painted': make_pbr_material('steel_painted', '#6b6d6b', roughness=0.55, metallic=0.10),
        'glass_ribbed': make_pbr_material('glass_ribbed', '#c3cac6', roughness=0.42, metallic=0.02),
        'glass_canopy': make_pbr_material('glass_canopy', '#a6c2d8', roughness=0.14, metallic=0.08, alpha=0.42, double_sided=True),
        'window_glow': make_pbr_material('window_glow', '#f8dfaa', roughness=0.22, metallic=0.04, emissive_hex='#ffbc5e', emission_strength=1.8),
        'lamp_glow': make_pbr_material('lamp_glow', '#fff3d6', roughness=0.22, metallic=0.02, emissive_hex='#ffc46b', emission_strength=2.4),
        'safety_tactile': make_pbr_material('safety_tactile', '#eceee9', roughness=0.68, metallic=0.0),
        'sign_board': make_pbr_material('sign_board', '#183b75', roughness=0.24, metallic=0.12),
        'clock_face': make_pbr_material('clock_face', '#f2ede1', roughness=0.36, metallic=0.02),
        'swiss_red': make_pbr_material('swiss_red', '#c81d25', roughness=0.36, metallic=0.14),
    }


def add_quad_box(bm, x0, x1, y0, y1, z0, z1):
    """Append an axis-aligned box directly into an existing glTF-space bmesh with 100% outward normals."""
    v = [
        bm.verts.new((x0, y0, z0)),
        bm.verts.new((x1, y0, z0)),
        bm.verts.new((x1, y0, z1)),
        bm.verts.new((x0, y0, z1)),
        bm.verts.new((x0, y1, z0)),
        bm.verts.new((x1, y1, z0)),
        bm.verts.new((x1, y1, z1)),
        bm.verts.new((x0, y1, z1)),
    ]
    faces = [
        (v[0], v[1], v[2], v[3]),  # -Y outward
        (v[4], v[7], v[6], v[5]),  # +Y outward
        (v[0], v[4], v[5], v[1]),  # -Z outward
        (v[3], v[2], v[6], v[7]),  # +Z outward
        (v[0], v[3], v[7], v[4]),  # -X outward
        (v[1], v[5], v[6], v[2]),  # +X outward
    ]
    for f in faces:
        bm.faces.new(f)


def add_beam_between(bm, p0, p1, width, height, cap_ends=False):
    """Append a rectangular strut in glTF space from p0 to p1 with cross-section (width, height) and outward normals."""
    a = Vector(p0)
    b = Vector(p1)
    d = b - a
    length = d.length
    if length < 1e-5:
        return
    fwd = d / length
    ref = Vector((0.0, 1.0, 0.0)) if abs(fwd.y) < 0.92 else Vector((1.0, 0.0, 0.0))
    side = fwd.cross(ref).normalized()
    up = fwd.cross(side).normalized()  # right-handed: side x up = +fwd
    hw = side * (width * 0.5)
    hh = up * (height * 0.5)

    r0 = [
        bm.verts.new(a - hw - hh),
        bm.verts.new(a + hw - hh),
        bm.verts.new(a + hw + hh),
        bm.verts.new(a - hw + hh),
    ]
    r1 = [
        bm.verts.new(b - hw - hh),
        bm.verts.new(b + hw - hh),
        bm.verts.new(b + hw + hh),
        bm.verts.new(b - hw + hh),
    ]
    if cap_ends:
        bm.faces.new((r0[0], r0[3], r0[2], r0[1]))
        bm.faces.new((r1[0], r1[1], r1[2], r1[3]))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))


def add_prism_xz(bm, pts_xz, y0, y1):
    """Extrude a 2D polygon [(x, z), ...] vertically from y0 to y1 in glTF space."""
    n = len(pts_xz)
    if n < 3:
        return
    bot = [bm.verts.new((float(x), float(y0), float(z))) for (x, z) in pts_xz]
    top = [bm.verts.new((float(x), float(y1), float(z))) for (x, z) in pts_xz]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))


def add_mansard_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, inset_x=2.4, inset_z=2.4):
    """Append a steep classical mansard/hipped roof frustum from y_eave to y_ridge."""
    ix = min(inset_x, (x1 - x0) * 0.35)
    iz = min(inset_z, (z1 - z0) * 0.35)
    b = [
        bm.verts.new((x0, y_eave, z0)),
        bm.verts.new((x1, y_eave, z0)),
        bm.verts.new((x1, y_eave, z1)),
        bm.verts.new((x0, y_eave, z1)),
    ]
    t = [
        bm.verts.new((x0 + ix, y_ridge, z0 + iz)),
        bm.verts.new((x1 - ix, y_ridge, z0 + iz)),
        bm.verts.new((x1 - ix, y_ridge, z1 - iz)),
        bm.verts.new((x0 + ix, y_ridge, z1 - iz)),
    ]
    bm.faces.new((t[0], t[3], t[2], t[1]))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((b[i], t[i], t[j], b[j]))


def add_arch_opening_strip(bm_stone, bm_glow, axis, coord_fixed, u0, u1, y_base, y_spring, radius, depth, outward_sign, segs=10):
    """
    Build a Neo-Renaissance semicircular arched window/portal surround with warm-lit glazing
    mounted strictly IN FRONT of the backing wall plane so it never occludes behind solid stone.
      axis == 'z': wall runs along X at z = coord_fixed, outward along outward_sign * +Z
      axis == 'x': wall runs along Z at x = coord_fixed, outward along outward_sign * +X
    """
    uc = 0.5 * (u0 + u1)
    hw = 0.5 * (u1 - u0)
    r = min(radius, hw)

    def pt(u, y, off):
        if axis == 'z':
            return (u, y, coord_fixed + outward_sign * off)
        return (coord_fixed + outward_sign * off, y, u)

    # Forward warm glazing quad placed strictly in front of wall plane (+0.12 m) — 2 tris instead of 12!
    g_off = 0.12
    if axis == 'z':
        zg = coord_fixed + outward_sign * g_off
        u_a, u_b = uc - r * 0.94, uc + r * 0.94
        y_t = y_spring + r * 0.88
        verts = [bm_glow.verts.new((u_a, y_base, zg)), bm_glow.verts.new((u_b, y_base, zg)), bm_glow.verts.new((u_b, y_t, zg)), bm_glow.verts.new((u_a, y_t, zg))]
        bm_glow.faces.new(verts if outward_sign > 0 else list(reversed(verts)))
    else:
        xg = coord_fixed + outward_sign * g_off
        u_a, u_b = uc - r * 0.94, uc + r * 0.94
        y_t = y_spring + r * 0.88
        verts = [bm_glow.verts.new((xg, y_base, u_b)), bm_glow.verts.new((xg, y_base, u_a)), bm_glow.verts.new((xg, y_t, u_a)), bm_glow.verts.new((xg, y_t, u_b))]
        bm_glow.faces.new(verts if outward_sign > 0 else list(reversed(verts)))

    # Projecting stone sill & side jamb pilasters + semicircular hood arch surround
    sill_off = 0.34
    jamb_off = 0.28
    if axis == 'z':
        za, zb = sorted((coord_fixed, coord_fixed + outward_sign * sill_off))
        add_quad_box(bm_stone, u0 - 0.18, u1 + 0.18, y_base - 0.22, y_base + 0.08, za, zb)
        ja, jb = sorted((coord_fixed, coord_fixed + outward_sign * jamb_off))
        add_quad_box(bm_stone, u0 - 0.12, u0 + 0.18, y_base, y_spring + 0.12, ja, jb)
        add_quad_box(bm_stone, u1 - 0.18, u1 + 0.12, y_base, y_spring + 0.12, ja, jb)
    else:
        xa, xb = sorted((coord_fixed, coord_fixed + outward_sign * sill_off))
        add_quad_box(bm_stone, xa, xb, y_base - 0.22, y_base + 0.08, u0 - 0.18, u1 + 0.18)
        ja, jb = sorted((coord_fixed, coord_fixed + outward_sign * jamb_off))
        add_quad_box(bm_stone, ja, jb, y_base, y_spring + 0.12, u0 - 0.12, u0 + 0.18)
        add_quad_box(bm_stone, ja, jb, y_base, y_spring + 0.12, u1 - 0.18, u1 + 0.12)

    # Arch hood moulding segments
    r_arch = r + 0.14
    for i in range(segs):
        a0 = math.pi * (i / segs)
        a1 = math.pi * ((i + 1) / segs)
        p0 = pt(uc - math.cos(a0) * r_arch, y_spring + math.sin(a0) * r_arch, 0.22)
        p1 = pt(uc - math.cos(a1) * r_arch, y_spring + math.sin(a1) * r_arch, 0.22)
        add_beam_between(bm_stone, p0, p1, 0.28, 0.28)


def add_parabolic_truss_bay(bm_iron, x0, x1, z, y_spring, y_crown, depth=0.72, segs=8, lattice=True):
    """Append an open-web riveted cast-iron parabolic arch truss spanning x0..x1 at z."""
    xc = 0.5 * (x0 + x1)
    hw = 0.5 * (x1 - x0)
    rise = y_crown - y_spring

    def arc_y(t):
        return y_spring + rise * (1.0 - t * t)

    prev_top = None
    prev_bot = None
    for i in range(segs + 1):
        t = -1.0 + 2.0 * (i / segs)
        x = xc + hw * t
        yt = arc_y(t)
        yb = yt - depth
        pt_t = (x, yt, z)
        pt_b = (x, yb, z)
        if prev_top is not None:
            add_beam_between(bm_iron, prev_top, pt_t, 0.22, 0.22)
            add_beam_between(bm_iron, prev_bot, pt_b, 0.18, 0.20)
            if lattice:
                if i % 2 == 1:
                    add_beam_between(bm_iron, prev_bot, pt_t, 0.10, 0.10)
                else:
                    add_beam_between(bm_iron, prev_top, pt_b, 0.10, 0.10)
        if 0 < i < segs and i % 2 == 0:
            add_beam_between(bm_iron, pt_b, pt_t, 0.11, 0.11)
        prev_top = pt_t
        prev_bot = pt_b

    # Horizontal iron tension tie-rod at springing line
    add_beam_between(bm_iron, (x0 + 0.2, y_spring + 0.15, z), (x1 - 0.2, y_spring + 0.15, z), 0.08, 0.08)


def add_vault_roof_strip(bm_slate, bm_glass, bm_iron, x0, x1, z0, z1, y_spring, y_crown, skylight_frac=0.46, segs=12):
    """
    Append continuous vault roof cladding (opaque slate/zinc lower haunches + translucent central
    skylight monitor + longitudinal iron purlins) along z0..z1 across x0..x1.
    """
    xc = 0.5 * (x0 + x1)
    hw = 0.5 * (x1 - x0)
    rise = y_crown - y_spring
    thick = 0.14

    def arc_y(t):
        return y_spring + rise * (1.0 - t * t)

    # Vault strips
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        tm = 0.5 * (t0 + t1)
        is_glass = abs(tm) <= skylight_frac
        target_bm = bm_glass if is_glass else bm_slate

        xa, xb = xc + hw * t0, xc + hw * t1
        ya, yb = arc_y(t0) + 0.08, arc_y(t1) + 0.08
        # Top surface + thin soffit so vault reads solid from both platform eye-level and aerial
        p0 = target_bm.verts.new((xa, ya, z0))
        p1 = target_bm.verts.new((xb, yb, z0))
        p2 = target_bm.verts.new((xb, yb, z1))
        p3 = target_bm.verts.new((xa, ya, z1))
        target_bm.faces.new((p0, p3, p2, p1))
        if not is_glass:
            q0 = target_bm.verts.new((xa, ya - thick, z0))
            q1 = target_bm.verts.new((xb, yb - thick, z0))
            q2 = target_bm.verts.new((xb, yb - thick, z1))
            q3 = target_bm.verts.new((xa, ya - thick, z1))
            target_bm.faces.new((q0, q1, q2, q3))

        # Longitudinal iron purlin at key ribs
        if i in (2, 4, 6, 8, 10):
            add_beam_between(bm_iron, (xa, ya - 0.14, z0), (xa, ya - 0.14, z1), 0.14, 0.18)

    # Raised ridge skylight monitor crown (authentic Zürich HB ventilation ridge!)
    rx_hw = hw * 0.14
    y_mon0 = y_crown + 0.04
    y_mon1 = y_crown + 0.85
    add_beam_between(bm_iron, (xc - rx_hw, y_mon0 + 0.35, z0), (xc - rx_hw, y_mon0 + 0.35, z1), 0.12, 0.14)
    add_beam_between(bm_iron, (xc + rx_hw, y_mon0 + 0.35, z0), (xc + rx_hw, y_mon0 + 0.35, z1), 0.12, 0.14)
    add_beam_between(bm_iron, (xc, y_mon1, z0), (xc, y_mon1, z1), 0.16, 0.16)
    for side in (-1, 1):
        xs = xc + side * rx_hw
        v0 = bm_glass.verts.new((xc, y_mon1, z0))
        v1 = bm_glass.verts.new((xs, y_mon0 + 0.42, z0))
        v2 = bm_glass.verts.new((xs, y_mon0 + 0.42, z1))
        v3 = bm_glass.verts.new((xc, y_mon1, z1))
        bm_glass.faces.new((v0, v1, v2, v3) if side > 0 else (v0, v3, v2, v1))


def add_west_fanlight_screen(bm_iron, bm_glass, x0, x1, z, y_spring, y_crown, segs=12):
    """Append glazed arched end-gable fanlight screen + iron valance apron at the open shed portal."""
    xc = 0.5 * (x0 + x1)
    hw = 0.5 * (x1 - x0)
    rise = y_crown - y_spring

    def arc_y(t):
        return y_spring + rise * (1.0 - t * t)

    # Transverse apron girder & delicate valance skirt (y >= 7.6 m -> well above 6.2 m clearance!)
    add_beam_between(bm_iron, (x0, y_spring, z), (x1, y_spring, z), 0.28, 0.36)
    add_beam_between(bm_iron, (x0, y_spring - 1.35, z), (x1, y_spring - 1.35, z), 0.16, 0.22)
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        xa, xb = xc + hw * t0, xc + hw * t1
        ya, yb = arc_y(t0), arc_y(t1)
        # Glazed fanlight panel
        p0 = bm_glass.verts.new((xa, y_spring, z))
        p1 = bm_glass.verts.new((xb, y_spring, z))
        p2 = bm_glass.verts.new((xb, yb, z))
        p3 = bm_glass.verts.new((xa, ya, z))
        bm_glass.faces.new((p0, p1, p2, p3))
        # Vertical mullion & valance rib
        if i > 0:
            add_beam_between(bm_iron, (xa, y_spring - 1.35, z), (xa, ya, z), 0.12, 0.14)


def add_platform_deck(bm_asphalt, bm_stone, bm_tactile, x0, x1, z0, z1, coping_edges=('left', 'right'), ramp_z0=True):
    """
    Build a Swiss dark poured-asphalt platform deck at exact PLATFORM_TOP_Y (0.96 m) with
    dressed granite edge coping, SBB white tactile safety strip(s), and deep foundation skirt.
    """
    coping_w = 0.36
    tactile_w = 0.26
    tactile_inset = 0.54
    top_y = PLATFORM_TOP_Y
    bot_y = -0.65

    # Solid concrete/granite sub-body & coping edges
    add_quad_box(bm_stone, x0, x1, bot_y, top_y - 0.04, z0, z1)

    ax0, ax1 = x0, x1
    if 'neg' in coping_edges:
        add_quad_box(bm_stone, x0, x0 + coping_w, top_y - 0.05, top_y + 0.004, z0, z1)
        add_quad_box(bm_tactile, x0 + tactile_inset, x0 + tactile_inset + tactile_w, top_y, top_y + 0.012, z0 + 0.6, z1 - 0.6)
        ax0 = x0 + coping_w
    if 'pos' in coping_edges:
        add_quad_box(bm_stone, x1 - coping_w, x1, top_y - 0.05, top_y + 0.004, z0, z1)
        add_quad_box(bm_tactile, x1 - tactile_inset - tactile_w, x1 - tactile_inset, top_y, top_y + 0.012, z0 + 0.6, z1 - 0.6)
        ax1 = x1 - coping_w

    # Dark Swiss poured asphalt wearing course (flush at exact PLATFORM_TOP_Y = 0.96 m)
    add_quad_box(bm_asphalt, ax0, ax1, top_y - 0.045, top_y, z0, z1)

    # End ramp at z0 (sloping down toward track throat)
    if ramp_z0:
        rl = 5.4
        v0 = bm_asphalt.verts.new((x0, top_y, z0))
        v1 = bm_asphalt.verts.new((x1, top_y, z0))
        v2 = bm_asphalt.verts.new((x1, 0.05, z0 - rl))
        v3 = bm_asphalt.verts.new((x0, 0.05, z0 - rl))
        bm_asphalt.faces.new((v0, v1, v2, v3))
        add_quad_box(bm_stone, x0, x1, bot_y, 0.08, z0 - rl, z0)


def add_open_canopy_run(bm_iron, bm_glass, bm_glow, x_col, x0, x1, z0, z1, pitch=12.0):
    """Build sleek Swiss cantilevered steel-and-glass open-platform canopy extensions beyond the Gleishalle."""
    y_base = PLATFORM_TOP_Y
    y_roof = PLATFORM_TOP_Y + 4.35
    z = z0 + 4.0
    while z <= z1 - 2.0:
        # Steel V-post grounded at exact PLATFORM_TOP_Y
        add_quad_box(bm_iron, x_col - 0.14, x_col + 0.14, y_base, y_roof - 0.9, z - 0.14, z + 0.14)
        add_beam_between(bm_iron, (x_col, y_roof - 1.0, z), (x0 + 0.45, y_roof - 0.06, z), 0.16, 0.18)
        add_beam_between(bm_iron, (x_col, y_roof - 1.0, z), (x1 - 0.45, y_roof - 0.06, z), 0.16, 0.18)
        add_beam_between(bm_iron, (x0, y_roof, z), (x1, y_roof, z), 0.14, 0.18)
        # Hanging linear LED luminaire
        add_quad_box(bm_glow, x_col - 0.10, x_col + 0.10, y_roof - 0.24, y_roof - 0.14, z - 2.6, z + 2.6)
        z += pitch

    # Longitudinal fascia & spine beams
    add_beam_between(bm_iron, (x0, y_roof, z0), (x0, y_roof, z1), 0.14, 0.22)
    add_beam_between(bm_iron, (x1, y_roof, z0), (x1, y_roof, z1), 0.14, 0.22)
    add_beam_between(bm_iron, (x_col, y_roof + 0.18, z0), (x_col, y_roof + 0.18, z1), 0.18, 0.22)

    # Slightly pitched translucent glass canopy sheets
    for side_x in (x0, x1):
        p0 = bm_glass.verts.new((x_col, y_roof + 0.24, z0))
        p1 = bm_glass.verts.new((side_x, y_roof + 0.04, z0))
        p2 = bm_glass.verts.new((side_x, y_roof + 0.04, z1))
        p3 = bm_glass.verts.new((x_col, y_roof + 0.24, z1))
        bm_glass.faces.new((p0, p1, p2, p3) if side_x > x_col else (p0, p3, p2, p1))


def add_slatted_bench(bm_iron, x, z, yaw_deg=0.0):
    """Build a Swiss SBB dark-steel slatted platform bench grounded at exact y = PLATFORM_TOP_Y."""
    y0 = PLATFORM_TOP_Y
    # Bench aligned along Z (length 2.4 m, width 0.62 m)
    if abs(yaw_deg) < 45.0:
        hx, hz = 0.31, 1.20
    else:
        hx, hz = 1.20, 0.31
    # Twin cast-iron end legs (flush at y0 = 0.96 m)
    for sign in (-0.82, 0.82):
        if abs(yaw_deg) < 45.0:
            add_quad_box(bm_iron, x - hx, x + hx, y0, y0 + 0.44, z + sign - 0.05, z + sign + 0.05)
        else:
            add_quad_box(bm_iron, x + sign - 0.05, x + sign + 0.05, y0, y0 + 0.44, z - hz, z + hz)
    # Seat deck + backrest slats
    add_quad_box(bm_iron, x - hx, x + hx, y0 + 0.43, y0 + 0.49, z - hz, z + hz)
    if abs(yaw_deg) < 45.0:
        add_quad_box(bm_iron, x - 0.04, x + 0.04, y0 + 0.48, y0 + 0.88, z - hz, z + hz)
    else:
        add_quad_box(bm_iron, x - hx, x + hx, y0 + 0.48, y0 + 0.88, z - 0.04, z + 0.04)


def add_glass_windbreak(bm_iron, bm_glass, x, z, length_z=5.6, width_x=1.55):
    """Build a frameless Swiss platform glass waiting windbreak grounded at exact y = PLATFORM_TOP_Y."""
    y0 = PLATFORM_TOP_Y
    y1 = y0 + 2.55
    hx = width_x * 0.5
    hz = length_z * 0.5
    # Corner & mid steel posts resting at exact y0 = 0.96 m
    for dz in (-hz, 0.0, hz):
        add_quad_box(bm_iron, x - 0.05, x + 0.05, y0, y1, z + dz - 0.05, z + dz + 0.05)
    # Top canopy rail + end return frames
    add_quad_box(bm_iron, x - hx, x + hx, y1 - 0.10, y1 + 0.02, z - hz - 0.06, z + hz + 0.06)
    # Spine glass wall + end windbreak glass wings (base rests on 0.04 m steel shoe at y0 = 0.96 m)
    add_quad_box(bm_glass, x - 0.02, x + 0.02, y0, y1 - 0.08, z - hz, z + hz)
    for dz in (-hz, hz):
        add_quad_box(bm_glass, x - hx, x + hx, y0, y1 - 0.08, z + dz - 0.02, z + dz + 0.02)
    # Integrated shelter bench
    add_slatted_bench(bm_iron, x + 0.34, z, yaw_deg=0.0)


def add_underpass_kiosk(bm_iron, bm_glass, bm_glow, x, z, width_x=3.2, length_z=11.0):
    """
    Build a Zürich HB ShopVille glazed stair/escalator entrance kiosk grounded at exact PLATFORM_TOP_Y.
    """
    y0 = PLATFORM_TOP_Y
    y_rail = y0 + 1.15
    y_roof = y0 + 3.25
    hx = width_x * 0.5
    hz = length_z * 0.5

    # Perimeter steel frame & vertical stanchions grounded at y0 = 0.96 m
    for sx in (-hx, hx):
        add_quad_box(bm_iron, x + sx - 0.07, x + sx + 0.07, y0, y0 + 0.14, z - hz, z + hz)
        add_quad_box(bm_iron, x + sx - 0.06, x + sx + 0.06, y_rail - 0.06, y_rail + 0.04, z - hz, z + hz)
        add_quad_box(bm_iron, x + sx - 0.08, x + sx + 0.08, y_roof - 0.12, y_roof, z - hz, z + hz)
        for dz in (-hz, -hz * 0.33, hz * 0.33, hz):
            add_quad_box(bm_iron, x + sx - 0.07, x + sx + 0.07, y0, y_roof, z + dz - 0.07, z + dz + 0.07)
    # Back end wall & overhead steel ribs
    add_quad_box(bm_iron, x - hx, x + hx, y0, y_rail, z - hz - 0.07, z - hz + 0.07)
    for dz in (-hz, -hz * 0.33, hz * 0.33, hz):
        add_beam_between(bm_iron, (x - hx, y_roof - 0.04, z + dz), (x + hx, y_roof - 0.04, z + dz), 0.14, 0.14)

    # Glass balustrade sidewalls + glass roof canopy (base grounded at y0 = 0.96 m)
    for sx in (-hx, hx):
        add_quad_box(bm_glass, x + sx - 0.02, x + sx + 0.02, y0, y_roof - 0.10, z - hz, z + hz)
    add_quad_box(bm_glass, x - hx - 0.18, x + hx + 0.18, y_roof, y_roof + 0.06, z - hz - 0.25, z + hz + 0.25)

    # Warm illuminated stairwell glow core & descending stair steps hint
    add_quad_box(bm_glow, x - hx + 0.32, x + hx - 0.32, y_roof - 0.22, y_roof - 0.14, z - hz + 1.0, z + hz - 1.0)


def add_buffer_stop(bm_iron, bm_tactile, track_x, z):
    """Build a heavy SBB hydraulic friction buffer stop cleanly aligned at terminusEndZ."""
    hg = 0.7175
    for side in (-1.0, 1.0):
        px = track_x + side * hg
        # Main vertical rail clamp & inclined front/rear struts
        add_quad_box(bm_iron, px - 0.13, px + 0.13, 0.0, 1.12, z - 0.14, z + 0.14)
        add_beam_between(bm_iron, (px, 1.04, z + 0.04), (px, 0.04, z + 1.85), 0.18, 0.18)
        add_beam_between(bm_iron, (px, 0.55, z + 0.04), (px, 0.04, z + 1.10), 0.14, 0.14)
        # Hydraulic buffer disc head facing approaching train (-Z)
        add_quad_box(bm_iron, px - 0.22, px + 0.22, 0.84, 1.24, z - 0.32, z - 0.12)
    # Heavy transverse impact beam + crisp white visibility stripes
    add_quad_box(bm_iron, track_x - 1.38, track_x + 1.38, 0.86, 1.24, z - 0.18, z + 0.12)
    for sx in (-0.95, 0.0, 0.95):
        add_quad_box(bm_tactile, track_x + sx - 0.20, track_x + sx + 0.20, 0.88, 1.22, z - 0.20, z + 0.14)


def add_uv_panel(bm, uv_layer, p0, p1, p2, p3):
    """Add a quad with exact [0..1] UVs (p0=BL, p1=BR, p2=TR, p3=TL) for CanvasTexture signage/clocks."""
    v0 = bm.verts.new(p0)
    v1 = bm.verts.new(p1)
    v2 = bm.verts.new(p2)
    v3 = bm.verts.new(p3)
    f = bm.faces.new((v0, v1, v2, v3))
    for loop, uv in zip(f.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop[uv_layer].uv = uv


def add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, x, y, z, width=2.40, height=0.58, rod_top_y=9.6, facing='x'):
    """
    Add a double-sided SBB cobalt-blue hanging platform sign with steel frame & suspension rods.
    Outward normals + upright left-to-right UVs (glTF flipY=false).
    """
    hw = width * 0.5
    hh = height * 0.5
    ht = 0.055
    face_off = ht + 0.032

    if facing == 'x':
        add_quad_box(bm_iron, x - ht, x + ht, y + hh, y + hh + 0.06, z - hw - 0.05, z + hw + 0.05)
        add_quad_box(bm_iron, x - ht, x + ht, y - hh - 0.06, y - hh, z - hw - 0.05, z + hw + 0.05)
        add_quad_box(bm_iron, x - ht, x + ht, y - hh, y + hh, z - hw - 0.05, z - hw)
        add_quad_box(bm_iron, x - ht, x + ht, y - hh, y + hh, z + hw, z + hw + 0.05)
        for dz in (-hw * 0.72, hw * 0.72):
            add_quad_box(bm_iron, x - 0.025, x + 0.025, y + hh + 0.05, rod_top_y, z + dz - 0.025, z + dz + 0.025)
        # -X face (normal -X, readable from Car 02 window seat looking +X: left=-Z, right=+Z)
        add_uv_panel(bm_sign, uv_sign, (x - face_off, y - hh, z - hw), (x - face_off, y - hh, z + hw), (x - face_off, y + hh, z + hw), (x - face_off, y + hh, z - hw))
        # +X face (normal +X, readable from platform looking -X: left=+Z, right=-Z)
        add_uv_panel(bm_sign, uv_sign, (x + face_off, y - hh, z + hw), (x + face_off, y - hh, z - hw), (x + face_off, y + hh, z - hw), (x + face_off, y + hh, z + hw))
    else:
        add_quad_box(bm_iron, x - hw - 0.05, x + hw + 0.05, y + hh, y + hh + 0.06, z - ht, z + ht)
        add_quad_box(bm_iron, x - hw - 0.05, x + hw + 0.05, y - hh - 0.06, y - hh, z - ht, z + ht)
        add_quad_box(bm_iron, x - hw - 0.05, x - hw, y - hh, y + hh, z - ht, z + ht)
        add_quad_box(bm_iron, x + hw, x + hw + 0.05, y - hh, y + hh, z - ht, z + ht)
        for dx in (-hw * 0.72, hw * 0.72):
            add_quad_box(bm_iron, x + dx - 0.025, x + dx + 0.025, y + hh + 0.05, rod_top_y, z - 0.025, z + 0.025)
        # -Z face (normal -Z, readable walking along platform looking +Z: left=+X, right=-X)
        add_uv_panel(bm_sign, uv_sign, (x + hw, y - hh, z - face_off), (x - hw, y - hh, z - face_off), (x - hw, y + hh, z - face_off), (x + hw, y + hh, z - face_off))
        # +Z face (normal +Z, readable looking -Z: left=-X, right=+X)
        add_uv_panel(bm_sign, uv_sign, (x - hw, y - hh, z + face_off), (x + hw, y - hh, z + face_off), (x + hw, y + hh, z + face_off), (x - hw, y + hh, z + face_off))


# Operator-agnostic alias used by US NEC/Empire & regional hero station scripts
add_platform_hanging_sign = add_sbb_hanging_sign


def add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y, z, radius=0.44, rod_top_y=9.6, facing='z', segs=20):
    """Add an iconic double-sided circular SBB Mondaine station clock with brushed metal drum."""
    ht = 0.09
    dial_off = ht + 0.036
    r_outer = radius + 0.05
    if rod_top_y is not None and rod_top_y > y + r_outer:
        add_quad_box(bm_iron, x - 0.035, x + 0.035, y + r_outer - 0.02, rod_top_y, z - 0.035, z + 0.035)

    # Outer cylindrical housing drum (outward normals)
    ring_a = []
    ring_b = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        if facing == 'z':
            ring_a.append(bm_iron.verts.new((x + ca * r_outer, y + sa * r_outer, z - ht)))
            ring_b.append(bm_iron.verts.new((x + ca * r_outer, y + sa * r_outer, z + ht)))
        else:
            ring_a.append(bm_iron.verts.new((x - ht, y + sa * r_outer, z + ca * r_outer)))
            ring_b.append(bm_iron.verts.new((x + ht, y + sa * r_outer, z + ca * r_outer)))
    for i in range(segs):
        j = (i + 1) % segs
        if facing == 'z':
            bm_iron.faces.new((ring_a[i], ring_b[i], ring_b[j], ring_a[j]))
        else:
            bm_iron.faces.new((ring_a[i], ring_a[j], ring_b[j], ring_b[i]))
    bm_iron.faces.new(list(reversed(ring_a)) if facing == 'z' else ring_a)
    bm_iron.faces.new(ring_b if facing == 'z' else list(reversed(ring_b)))

    # Double-sided circular clock dial proud of drum by 36 mm (zero quantization z-fighting!)
    def add_dial(sign):
        center = (x, y, z + sign * dial_off) if facing == 'z' else (x + sign * dial_off, y, z)
        vc = bm_clock.verts.new(center)
        pts = []
        for i in range(segs):
            a = (i / segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            if facing == 'z':
                u = 0.5 + (-0.5 * ca if sign < 0 else 0.5 * ca)
                v = 0.5 + 0.5 * sa
                pt = (x + ca * radius, y + sa * radius, z + sign * dial_off)
            else:
                u = 0.5 + (0.5 * ca if sign < 0 else -0.5 * ca)
                v = 0.5 + 0.5 * sa
                pt = (x + sign * dial_off, y + sa * radius, z + ca * radius)
            pts.append((bm_clock.verts.new(pt), (u, v)))
        for i in range(segs):
            j = (i + 1) % segs
            vi, uvi = pts[i]
            vj, uvj = pts[j]
            if (facing == 'z' and sign > 0) or (facing == 'x' and sign < 0):
                f = bm_clock.faces.new((vc, vi, vj))
                uvs = ((0.5, 0.5), uvi, uvj)
            else:
                f = bm_clock.faces.new((vc, vj, vi))
                uvs = ((0.5, 0.5), uvj, uvi)
            for loop, uv in zip(f.loops, uvs):
                loop[uv_clock].uv = uv

    add_dial(-1.0)
    if rod_top_y is not None:
        add_dial(1.0)


def paint_bmesh_color(bm, linear_rgba):
    """Assign a uniform vertex color (COLOR_0) to all loops of a bmesh."""
    col_layer = bm.loops.layers.color.verify()
    for f in bm.faces:
        for l in f.loops:
            l[col_layer] = linear_rgba


def merge_bmeshes_with_colors(pairs):
    """Merge [(bm, linear_rgba), ...] into a single bmesh carrying per-face vertex colors."""
    out = bmesh.new()
    col_layer = out.loops.layers.color.verify()
    for src, rgba in pairs:
        vmap = {}
        for v in src.verts:
            vmap[v] = out.verts.new(v.co)
        for f in src.faces:
            try:
                nf = out.faces.new([vmap[v] for v in f.verts])
                for l in nf.loops:
                    l[col_layer] = rgba
            except ValueError:
                pass
        src.free()
    return out


def finish_bm_mesh(name, bm, mat, parent, uv_mode='cubic', uv_scale=0.5, smooth=False):
    """Finalize a pre-populated bmesh into a clean Blender mesh object."""
    if len(bm.faces) == 0:
        bm.free()
        return None
    return finalize_bmesh(
        name,
        bm,
        mat,
        parent=parent,
        uv_mode=uv_mode,
        uv_scale=uv_scale,
        bevel=0.0,
        smooth=smooth,
        smooth_angle_deg=35.0,
        recalc_normals=False,
    )
