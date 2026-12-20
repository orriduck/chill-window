"""
Chill Window 2.0 — Baku Central (`baku-central`, Station #28) Tier 1 Sculpted Hero Landmark.

Driven by `docs/landscape/stations/arch/baku-central.arch.json`, grounded in real OSM footprints
(`relation/3983639` "Bakı Dəmiryol Vağzalı", `way/249192721` 40 m railway tower, `way/188605208`
terminus concourse connector, `way/299627012` 1926 Sabunchu Station, `way/299627011` platforms,
Q4076080):
  1. Main Baku Central Terminal Complex (`relation/3983639`, rotated 24.18° to exact OSM street grid
     at center left=3.9 m, along=129.9 m):
       - NW Historic 1884 Moorish-Azeri `aghlay` pale limestone courtyard wing (`u in [-66.8, -20.0]`)
         with pointed/horseshoe arcades, crenellated parapets, corner domed turrets, and recessed
         shabaka-mullioned warm arched glazing.
       - Central 2017 Renovated Glass-and-Limestone Concourse Rotunda (`u in [-20.0, +20.0]`) with
         soaring pointed-arch glass curtain wall, octagonal skylight dome crown (27.6 m), and
         illuminated monumental station clocks facing both 28 May Square and the terminus platforms.
       - SE Caspian Wing & Iconic 40 m Baku Railway Station Tower (`way/249192721`, `u in [33.1, 61.9]`,
         `v in [8.2, 24.5]`, `h = 41.2 m`) with rhythmic pale `aghlay` vertical fins & glazed strips.
  2. 1926 Historic Sabunchu Station Pavilion (`way/299627012`, `u in [-19.8, +19.8]`, `v in [37.4, 98.4]`):
     N. G. Bayev Shirvanshah-inspired Moorish-Azeri pale limestone landmark with monumental pointed
     iwan portal (19.8 m), corner domed turrets (21.6 m), scalloped stone merlons, and arched arcades.
  3. Terminus Glass-and-Limestone Concourse Atrium (`way/188605208`): bridges the straight terminus
     cross-concourse (`z = 40.0 m`) cleanly into the angled 24.18° main terminal trackside face.
  4. Three-Nave Moorish-Arched Steel-and-Glass Terminus Train Shed (`z in [-124.0, +40.0]`), extended
     cantilevered platform canopies (`z in [-302.0, -124.0]`), aligned ADY hydraulic friction buffer
     stops (`TERMINUS_END_Z = 30.5 m`), 5 asphalt & tactile-coped platforms (`PLATFORM_TOP_Y = 0.960 m`),
     28 May Metro underpass kiosks, waiting booths, benches, and ADY bilingual signage & clocks.

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (SE / Baku Bay & Caspian Sea), +Y = up (y = 0 railhead,
    PLATFORM_TOP_Y = 0.960 m), +Z = forward (SW, bearing 223.0° into dead-end headhouse).
  - Dead-end terminus (`TERMINUS_END_Z = 30.5 m`, `platformSideInGame = -1`, `revCount = 3`):
      * Track 1 at x = 0.00 m (envelope [-1.62, +1.62], y in [0.05, 5.80], z <= 30.0) 100% clear.
      * Track 2 at x = -8.76 m (envelope [-10.38, -7.14], y in [0.05, 5.80], z <= 30.0) 100% clear.
      * Game sidings (-12.96, -21.72, -25.92, -34.68 m) & OSM +X rails (+7.4, +19.7, +24.7, +36.3 m) clear.
      * Reversed Car 02 window seat (`along = -282.75 m`, looking -X onto Platform 1 `[-7.08, -1.68]`)
        directly frames arched steel canopy bays, ADY bilingual signs, circular clock, booths & travelers.
  - Shared canonical PBR material names only (0 embedded textures, 12 draw calls <= 12 CI cap).
  - Reuses `station_common.py` directly (zero `station_tier2.py` edits or imports).
"""

import json
import math
import os
import sys
import bmesh
from mathutils import Vector

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_beam_between,
    add_buffer_stop,
    add_glass_windbreak,
    add_mondaine_clock,
    add_open_canopy_run,
    add_platform_deck,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    add_underpass_kiosk,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)

ARCH_PATH = os.path.abspath(
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'baku-central.arch.json')
)

TERMINUS_END_Z = 30.5
SHED_Z0 = -124.0
SHED_Z1 = 40.0

# Rotated headhouse frame matching OSM relation/3983639 & way/299627012
ROT_CX = 3.9
ROT_CZ = 129.9
ROT_RAD = math.radians(24.18)
ROT_COS = math.cos(ROT_RAD)
ROT_SIN = math.sin(ROT_RAD)


def _uv_to_xz(u, v):
    """Map rotated headhouse local (u, v) to track-local glTF (x=left, z=along)."""
    x = ROT_CX + u * ROT_COS - v * ROT_SIN
    z = ROT_CZ + u * ROT_SIN + v * ROT_COS
    return (x, z)


def _uv_dir_to_xz(du, dv):
    """Map a direction vector in rotated (u, v) frame to glTF (dx, dz)."""
    return (du * ROT_COS - dv * ROT_SIN, du * ROT_SIN + dv * ROT_COS)


def _hex_to_srgb_rgba(hex_str, fallback=(0.92, 0.88, 0.78, 1.0)):
    """Convert #RRGGBB into sRGB [0..1] RGBA for Blender ByteColor (glTF converts once to linear)."""
    s = str(hex_str or '').strip().lstrip('#')
    if len(s) != 6:
        return fallback
    return (
        int(s[0:2], 16) / 255.0,
        int(s[2:4], 16) / 255.0,
        int(s[4:6], 16) / 255.0,
        1.0,
    )


def _wire_vertex_color_bsdf(mat):
    """Wire ShaderNodeVertexColor ('Col') into Principled BSDF Base Color so Blender 5.3 exports COLOR_0."""
    if not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is not None:
        vc_node = nt.nodes.new('ShaderNodeVertexColor')
        vc_node.layer_name = 'Col'
        nt.links.new(vc_node.outputs['Color'], bsdf.inputs['Base Color'])


def _set_active_col_attr(obj):
    if obj is not None and len(obj.data.color_attributes) > 0:
        obj.data.color_attributes[0].name = 'Col'
        obj.data.color_attributes.active_color_index = 0
        obj.data.color_attributes.render_color_index = 0


def _add_face_oriented(bm, pts, ref_dir):
    """Create a tri/quad face in glTF space guaranteed to wind outward along ref_dir."""
    if len(pts) < 3:
        return None
    p0, p1, p2 = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    n = (p1 - p0).cross(p2 - p0)
    if n.length_squared < 1e-10:
        return None
    ordered = list(pts) if n.dot(Vector(ref_dir)) >= 0.0 else list(reversed(pts))
    verts = [bm.verts.new(p) for p in ordered]
    try:
        return bm.faces.new(verts)
    except ValueError:
        return None


def add_rot_box(bm, u0, u1, y0, y1, v0, v1):
    """Append an outward-normal box aligned to Baku Central's 24.18° headhouse frame."""
    c00 = _uv_to_xz(u0, v0)
    c10 = _uv_to_xz(u1, v0)
    c11 = _uv_to_xz(u1, v1)
    c01 = _uv_to_xz(u0, v1)
    v = [
        bm.verts.new((c00[0], y0, c00[1])),
        bm.verts.new((c10[0], y0, c10[1])),
        bm.verts.new((c11[0], y0, c11[1])),
        bm.verts.new((c01[0], y0, c01[1])),
        bm.verts.new((c00[0], y1, c00[1])),
        bm.verts.new((c10[0], y1, c10[1])),
        bm.verts.new((c11[0], y1, c11[1])),
        bm.verts.new((c01[0], y1, c01[1])),
    ]
    faces = [
        (v[0], v[1], v[2], v[3]),  # -Y
        (v[4], v[7], v[6], v[5]),  # +Y
        (v[0], v[4], v[5], v[1]),  # -V
        (v[3], v[2], v[6], v[7]),  # +V
        (v[0], v[3], v[7], v[4]),  # -U
        (v[1], v[5], v[6], v[2]),  # +U
    ]
    for f in faces:
        bm.faces.new(f)


def add_pointed_arch_curve(t, spring_y, crown_y, pointedness=0.35):
    """Moorish-Azeri pointed/ogee arch profile for t in [-1, 1]."""
    u = max(-1.0, min(1.0, t))
    au = abs(u)
    semi = math.sqrt(max(0.0, 1.0 - u * u))
    pointed = math.pow(max(0.0, 1.0 - au), 0.72)
    return spring_y + (crown_y - spring_y) * ((1.0 - pointedness) * semi + pointedness * pointed)


def add_rot_moorish_arch_window(
    bm_trim,
    bm_win,
    bm_iron,
    axis,
    fixed_coord,
    out_sign,
    w0,
    w1,
    y_base,
    y_spring,
    y_crown,
    segs=6,
    shabaka=True,
):
    """
    Build a sculpted Moorish-Azeri pointed-arch window/portal in the rotated headhouse frame,
    with warm illuminated glazing strictly proud (+0.14 m) of backing limestone and carved hood trim.
      axis == 'v': facade runs along u at v = fixed_coord, outward along out_sign * +v
      axis == 'u': facade runs along v at u = fixed_coord, outward along out_sign * +u
    """
    wc = 0.5 * (w0 + w1)
    hw = 0.5 * (w1 - w0)
    if hw < 0.35:
        return

    def pt3(w, y, off):
        if axis == 'v':
            x, z = _uv_to_xz(w, fixed_coord + out_sign * off)
        else:
            x, z = _uv_to_xz(fixed_coord + out_sign * off, w)
        return (x, y, z)

    out_xz = _uv_dir_to_xz(0.0, out_sign) if axis == 'v' else _uv_dir_to_xz(out_sign, 0.0)
    ref_n = (out_xz[0], 0.0, out_xz[1])

    # 1. Warm glazed pane proud of backing wall (+0.14 m) — rectangle + pointed crown fan
    g_off = 0.14
    _add_face_oriented(
        bm_win,
        (
            pt3(wc - hw * 0.90, y_base, g_off),
            pt3(wc + hw * 0.90, y_base, g_off),
            pt3(wc + hw * 0.90, y_spring, g_off),
            pt3(wc - hw * 0.90, y_spring, g_off),
        ),
        ref_n,
    )
    # Pointed arch tympanum glazing
    apex_pt = pt3(wc, y_crown - 0.06, g_off)
    for i in range(segs):
        t0 = -0.90 + 1.80 * (i / segs)
        t1 = -0.90 + 1.80 * ((i + 1) / segs)
        p0 = pt3(wc + hw * t0, add_pointed_arch_curve(t0, y_spring, y_crown - 0.04, 0.38), g_off)
        p1 = pt3(wc + hw * t1, add_pointed_arch_curve(t1, y_spring, y_crown - 0.04, 0.38), g_off)
        _add_face_oriented(bm_win, (pt3(wc, y_spring, g_off), p0, p1), ref_n)

    # 2. Carved `aghlay` limestone sill, side colonnettes & Moorish pointed archivolt hood
    if axis == 'v':
        va, vb = sorted((fixed_coord, fixed_coord + out_sign * 0.34))
        ja, jb = sorted((fixed_coord, fixed_coord + out_sign * 0.26))
        add_rot_box(bm_trim, w0 - 0.20, w1 + 0.20, y_base - 0.22, y_base + 0.08, va, vb)
        add_rot_box(bm_trim, w0 - 0.14, w0 + 0.18, y_base, y_spring + 0.14, ja, jb)
        add_rot_box(bm_trim, w1 - 0.18, w1 + 0.14, y_base, y_spring + 0.14, ja, jb)
    else:
        ua, ub = sorted((fixed_coord, fixed_coord + out_sign * 0.34))
        ja, jb = sorted((fixed_coord, fixed_coord + out_sign * 0.26))
        add_rot_box(bm_trim, ua, ub, y_base - 0.22, y_base + 0.08, w0 - 0.20, w1 + 0.20)
        add_rot_box(bm_trim, ja, jb, y_base, y_spring + 0.14, w0 - 0.14, w0 + 0.18)
        add_rot_box(bm_trim, ja, jb, y_base, y_spring + 0.14, w1 - 0.18, w1 + 0.14)

    # Pointed archivolt ribs
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        p0 = pt3(wc + (hw + 0.10) * t0, add_pointed_arch_curve(t0, y_spring, y_crown + 0.16, 0.40), 0.24)
        p1 = pt3(wc + (hw + 0.10) * t1, add_pointed_arch_curve(t1, y_spring, y_crown + 0.16, 0.40), 0.24)
        add_beam_between(bm_trim, p0, p1, 0.28, 0.28)

    # 3. Delicate Azeri `shabaka` dark-iron mullions (hero portals & large arches)
    if shabaka:
        add_beam_between(bm_iron, pt3(wc, y_base, 0.20), apex_pt, 0.10, 0.10)
        add_beam_between(bm_iron, pt3(wc - hw * 0.88, y_spring, 0.20), pt3(wc + hw * 0.88, y_spring, 0.20), 0.10, 0.10)
        if hw > 2.4:
            add_beam_between(bm_iron, pt3(wc - hw * 0.45, y_base, 0.20), pt3(wc - hw * 0.45, y_spring, 0.20), 0.09, 0.09)
            add_beam_between(bm_iron, pt3(wc + hw * 0.45, y_base, 0.20), pt3(wc + hw * 0.45, y_spring, 0.20), 0.09, 0.09)


def add_rot_crenellations(bm_trim, axis, fixed_coord, w0, w1, y_base, height=1.20, pitch=3.6, depth=0.58):
    """Shirvanshah-inspired bold stepped Azeri crenellated parapet merlons along a rotated facade."""
    w = w0 + 0.9
    while w <= w1 - 0.9:
        mw = min(1.35, (w1 - w) * 0.6)
        if axis == 'v':
            add_rot_box(bm_trim, w - mw * 0.5, w + mw * 0.5, y_base, y_base + height, fixed_coord - depth * 0.5, fixed_coord + depth * 0.5)
        else:
            add_rot_box(bm_trim, fixed_coord - depth * 0.5, fixed_coord + depth * 0.5, y_base, y_base + height, w - mw * 0.5, w + mw * 0.5)
        w += pitch


def add_azeri_cupola_dome(bm_slate, bm_iron, bm_trim, u_c, v_c, y_base, radius, dome_h, segs=8):
    """Build an octagonal drum + ribbed Moorish-Azeri pointed cupola dome + finial spire in rotated frame."""
    # Octagonal stone drum collar
    drum_h = max(1.1, dome_h * 0.28)
    y_spring = y_base + drum_h
    cx, cz = _uv_to_xz(u_c, v_c)

    def ring_verts(bm, y, r):
        out = []
        for i in range(segs):
            a = ROT_RAD + (i / segs) * math.tau + math.pi / segs
            out.append(bm.verts.new((cx + math.cos(a) * r, y, cz + math.sin(a) * r)))
        return out

    # Drum
    r_bot = ring_verts(bm_trim, y_base, radius * 1.04)
    r_top = ring_verts(bm_trim, y_spring, radius * 1.04)
    for i in range(segs):
        j = (i + 1) % segs
        bm_trim.faces.new((r_bot[i], r_top[i], r_top[j], r_bot[j]))
    bm_trim.faces.new(r_top)

    # Multi-tier pointed Moorish-Azeri cupola profile (slight bulb/ogee swell then crisp point)
    tiers = [
        (0.00, 1.00),
        (0.28, 1.06),
        (0.58, 0.84),
        (0.84, 0.42),
    ]
    rings = [ring_verts(bm_slate, y_spring + frac * dome_h, radius * rfac) for frac, rfac in tiers]
    for ti in range(len(rings) - 1):
        ra, rb = rings[ti], rings[ti + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm_slate.faces.new((ra[i], rb[i], rb[j], ra[j]))
    apex = bm_slate.verts.new((cx, y_spring + dome_h, cz))
    last = rings[-1]
    for i in range(segs):
        j = (i + 1) % segs
        bm_slate.faces.new((last[i], apex, last[j]))

    # Slender iron crescent/spire finial
    add_beam_between(bm_iron, (cx, y_spring + dome_h - 0.1, cz), (cx, y_spring + dome_h + 2.2, cz), 0.14, 0.14, cap_ends=True)


def add_turret_pavilion(bm_lime, bm_trim, bm_plinth, bm_slate, bm_iron, bm_win, u_c, v_c, half_w, y_eave, dome_h=4.6, plinth_y0=-2.4):
    """Corner or portal Moorish-Azeri square turret pavilion with arched gallery & pointed cupola."""
    u0, u1 = u_c - half_w, u_c + half_w
    v0, v1 = v_c - half_w, v_c + half_w
    add_rot_box(bm_plinth, u0 - 0.25, u1 + 0.25, plinth_y0, 3.8, v0 - 0.25, v1 + 0.25)
    add_rot_box(bm_lime, u0, u1, 3.8, y_eave, v0, v1)
    # Molded belt courses & overhanging corbel cornice
    add_rot_box(bm_trim, u0 - 0.35, u1 + 0.35, 3.6, 4.1, v0 - 0.35, v1 + 0.35)
    add_rot_box(bm_trim, u0 - 0.32, u1 + 0.32, 9.6, 10.0, v0 - 0.32, v1 + 0.32)
    add_rot_box(bm_trim, u0 - 0.55, u1 + 0.55, y_eave - 0.65, y_eave + 0.35, v0 - 0.55, v1 + 0.55)
    # Upper arched lantern openings on all four sides
    aw = half_w * 0.56
    for sgn in (-1, 1):
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_c + sgn * half_w, sgn, u_c - aw, u_c + aw, y_eave - 5.2, y_eave - 2.6, y_eave - 1.2, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', u_c + sgn * half_w, sgn, v_c - aw, v_c + aw, y_eave - 5.2, y_eave - 2.6, y_eave - 1.2, segs=2, shabaka=False)
    add_azeri_cupola_dome(bm_slate, bm_iron, bm_trim, u_c, v_c, y_eave + 0.30, half_w * 0.88, dome_h, segs=8)


def add_rot_clock(bm_clock, uv_clock, bm_iron, u, y, v, radius=1.35, face_v_sign=1, segs=20):
    """Place a sculpted circular station clock facing along +-v in the rotated headhouse frame."""
    cx, cz = _uv_to_xz(u, v)
    nx, nz = _uv_dir_to_xz(0.0, face_v_sign)
    tx, tz = _uv_dir_to_xz(1.0, 0.0)
    ht = 0.14
    dial_off = ht + 0.04
    r_out = radius + 0.10

    ring_b = []
    ring_f = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        dx = tx * ca * r_out
        dz = tz * ca * r_out
        dy = sa * r_out
        ring_b.append(bm_iron.verts.new((cx + dx - nx * ht, y + dy, cz + dz - nz * ht)))
        ring_f.append(bm_iron.verts.new((cx + dx + nx * ht, y + dy, cz + dz + nz * ht)))
    for i in range(segs):
        j = (i + 1) % segs
        bm_iron.faces.new((ring_b[i], ring_f[i], ring_f[j], ring_b[j]))
    bm_iron.faces.new(list(reversed(ring_b)))
    bm_iron.faces.new(ring_f)

    # Front dial facing outward along (nx, 0, nz)
    vc = bm_clock.verts.new((cx + nx * dial_off, y, cz + nz * dial_off))
    pts = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        # Left-to-right upright UVs when viewed facing -n
        u_uv = 0.5 + (0.5 * ca if face_v_sign > 0 else -0.5 * ca)
        v_uv = 0.5 + 0.5 * sa
        pt = (cx + tx * ca * radius + nx * dial_off, y + sa * radius, cz + tz * ca * radius + nz * dial_off)
        pts.append((bm_clock.verts.new(pt), (u_uv, v_uv)))
    for i in range(segs):
        j = (i + 1) % segs
        vi, uvi = pts[i]
        vj, uvj = pts[j]
        p0 = Vector(vc.co)
        p1 = Vector(vi.co)
        p2 = Vector(vj.co)
        nrm = (p1 - p0).cross(p2 - p0)
        if nrm.dot(Vector((nx, 0.0, nz))) >= 0:
            f = bm_clock.faces.new((vc, vi, vj))
            uvs = ((0.5, 0.5), uvi, uvj)
        else:
            f = bm_clock.faces.new((vc, vj, vi))
            uvs = ((0.5, 0.5), uvj, uvi)
        for loop, uv in zip(f.loops, uvs):
            loop[uv_clock].uv = uv


def build_baku_headhouse_complex(
    arch,
    bm_lime,
    bm_warm,
    bm_trim,
    bm_ochre,
    bm_plinth,
    bm_slate,
    bm_iron,
    bm_glass,
    bm_win,
    bm_lamp,
    bm_clock,
    uv_clock,
):
    """
    Build the complete Baku Central Headhouse Complex grounded in OSM `relation/3983639`,
    `way/249192721` (40 m tower), `way/188605208` (concourse atrium), and `way/299627012`
    (1926 Sabunchu Station pavilion).
    """
    hh = arch['headhouse']
    plinth_y0 = float(hh.get('plinthDepthM', -2.40))
    mt = hh['mainTerminal']
    tw = hh['railwayTower']
    sb = hh['sabunchuPavilion']

    # =========================================================================
    # 1. MAIN TERMINAL COMPLEX (`relation/3983639`, u in [-66.8, +66.8], v in [-24.5, +24.5])
    # =========================================================================
    u_min, u_max = float(mt['uMin']), float(mt['uMax'])
    v_min, v_max = float(mt['vMin']), float(mt['vMax'])
    c_u0, c_u1 = float(mt['centralRotundaUMin']), float(mt['centralRotundaUMax'])

    # --- 1A. NW Historic 1884 Moorish-Azeri Courtyard Wing (`u in [-66.8, -20.0]`) ---
    # Encloses OSM courtyard `u in [-52.6, -36.0], v in [-8.7, +11.9]` with 4 solid wings!
    hw_eave = float(mt['historicWingEaveM'])   # 15.8 m
    hw_par = float(mt['historicWingParapetM']) # 17.6 m
    courtyard_wings = [
        (u_min, -52.6, v_min, v_max),          # West outer wing
        (-36.0, c_u0, v_min, v_max),           # East inner wing joining central rotunda
        (-52.6, -36.0, v_min, -8.7),           # Trackside (-v) gallery bar
        (-52.6, -36.0, 11.9, v_max),           # City-front (+v) gallery bar
    ]
    for wu0, wu1, wv0, wv1 in courtyard_wings:
        add_rot_box(bm_plinth, wu0 - 0.25, wu1 + 0.25, plinth_y0, 3.4, wv0 - 0.25, wv1 + 0.25)
        add_rot_box(bm_lime, wu0, wu1, 3.4, hw_eave, wv0, wv1)
        add_rot_box(bm_warm, wu0 - 0.15, wu1 + 0.15, hw_eave, hw_par, wv0 - 0.15, wv1 + 0.15)
        add_rot_box(bm_slate, wu0 + 0.6, wu1 - 0.6, hw_eave - 0.2, hw_eave + 0.15, wv0 + 0.6, wv1 - 0.6)
    # Continuous carved stone string courses & cornice wrapping the historic NW wing
    for by, bh, bo in ((3.2, 0.48, 0.42), (9.2, 0.44, 0.36), (hw_eave - 0.55, 0.68, 0.62)):
        add_rot_box(bm_trim, u_min - bo, c_u0 + 0.2, by, by + bh, v_max - 0.4, v_max + bo)
        add_rot_box(bm_trim, u_min - bo, c_u0 + 0.2, by, by + bh, v_min - bo, v_min + 0.4)
        add_rot_box(bm_trim, u_min - bo, u_min + 0.4, by, by + bh, v_min - bo, v_max + bo)
    # Stepped Azeri crenellations along city-front (+v) & outer (-u) parapets
    add_rot_crenellations(bm_ochre, 'v', v_max, u_min + 4.8, c_u0 - 2.0, hw_par, height=1.20, pitch=3.8)
    add_rot_crenellations(bm_ochre, 'u', u_min, v_min + 4.8, v_max - 4.8, hw_par, height=1.20, pitch=3.8)

    # Moorish-Azeri double-tier arched fenestration on NW Historic Wing (+v city facade, -v trackside, -u end)
    uc = u_min + 9.0
    while uc <= c_u0 - 5.5:
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_max, +1, uc - 1.80, uc + 1.80, 0.6, 4.4, 6.2, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_max, +1, uc - 1.70, uc + 1.70, 10.0, 12.6, 14.3, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, uc - 1.80, uc + 1.80, 1.0, 4.5, 6.2, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, uc - 1.70, uc + 1.70, 10.0, 12.6, 14.3, segs=2, shabaka=False)
        uc += 8.2
    vc = v_min + 10.0
    while vc <= v_max - 9.5:
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', u_min, -1, vc - 1.75, vc + 1.75, 0.8, 4.4, 6.1, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', u_min, -1, vc - 1.65, vc + 1.65, 10.0, 12.6, 14.2, segs=2, shabaka=False)
        vc += 9.5

    # Twin Corner Moorish-Azeri Domed Turret Pavilions on NW Historic Wing
    add_turret_pavilion(bm_lime, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, u_min + 3.0, v_max - 3.0, 4.0, 19.2, dome_h=5.0, plinth_y0=plinth_y0)
    add_turret_pavilion(bm_lime, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, u_min + 3.0, v_min + 3.0, 4.0, 18.8, dome_h=4.6, plinth_y0=plinth_y0)

    # --- 1B. Central 2017 Renovated Concourse Rotunda & Grand Moorish-Arch Portal (`u in [-20.0, +20.0]`) ---
    cr_eave = float(mt['centralRotundaEaveM'])   # 21.8 m
    cr_crown = float(mt['centralRotundaCrownM']) # 27.6 m
    # Monumental limestone-clad main hall box plunging cleanly to -2.40 m
    add_rot_box(bm_plinth, c_u0 - 0.35, c_u1 + 0.35, plinth_y0, 3.6, v_min - 0.35, v_max + 0.35)
    add_rot_box(bm_lime, c_u0, c_u1, 3.6, cr_eave, v_min, v_max)
    # Stepped carved cornice & grand central pediment crest on both +v (28 May Sq) and -v (Terminus) faces
    add_rot_box(bm_trim, c_u0 - 0.75, c_u1 + 0.75, cr_eave - 0.75, cr_eave + 0.45, v_min - 0.75, v_max + 0.75)
    add_rot_box(bm_warm, c_u0 + 2.4, c_u1 - 2.4, cr_eave + 0.45, cr_eave + 2.20, v_min + 0.3, v_max - 0.3)
    add_rot_box(bm_ochre, -12.8, 12.8, cr_eave + 2.0, cr_eave + 4.4, v_max - 3.0, v_max + 0.75)
    add_rot_box(bm_ochre, -12.8, 12.8, cr_eave + 2.0, cr_eave + 4.4, v_min - 0.75, v_min + 3.0)
    add_rot_crenellations(bm_ochre, 'v', v_max + 0.2, c_u0 + 3.2, -13.4, cr_eave + 2.2, height=1.2, pitch=3.2)
    add_rot_crenellations(bm_ochre, 'v', v_max + 0.2, 13.4, c_u1 - 3.2, cr_eave + 2.2, height=1.2, pitch=3.2)
    # Flanking portal piers on +v and -v elevations
    for pu in (-18.0, -11.4, 11.4, 18.0):
        add_rot_box(bm_trim, pu - 1.1, pu + 1.1, 0.0, cr_eave + 0.2, v_max - 0.2, v_max + 1.05)
        add_rot_box(bm_trim, pu - 1.1, pu + 1.1, 0.0, cr_eave + 0.2, v_min - 1.05, v_min + 0.2)
    # Grand Soaring Pointed-Arch Glass Curtain-Wall Portals on BOTH city front (+v) and trackside (-v)!
    add_rot_moorish_arch_window(bm_ochre, bm_win, bm_iron, 'v', v_max, +1, -10.2, 10.2, 0.4, 12.4, 19.6, segs=6, shabaka=True)
    add_rot_moorish_arch_window(bm_ochre, bm_win, bm_iron, 'v', v_min, -1, -10.2, 10.2, 0.6, 12.4, 19.6, segs=6, shabaka=True)
    # Side flanking tall Moorish arches on central hall
    for su in (-14.7, 14.7):
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_max, +1, su - 2.1, su + 2.1, 0.6, 6.2, 8.8, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_max, +1, su - 1.9, su + 1.9, 10.8, 15.2, 17.6, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, su - 2.1, su + 2.1, 1.0, 6.2, 8.8, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, su - 1.9, su + 1.9, 10.8, 15.2, 17.6, segs=2, shabaka=False)
    # Central Octagonal Azeri Dome Crown rising to 27.6 m over the Main Rotunda!
    add_azeri_cupola_dome(bm_slate, bm_iron, bm_ochre, 0.0, 0.0, cr_eave + 1.8, 8.2, cr_crown - (cr_eave + 1.8) + 2.2, segs=10)
    # Monumental Illuminated Station Clocks on both 28 May Square (+v) and Trackside (-v) pediments!
    add_rot_clock(bm_clock, uv_clock, bm_iron, 0.0, cr_eave + 2.4, v_max + 0.90, radius=1.55, face_v_sign=+1)
    add_rot_clock(bm_clock, uv_clock, bm_iron, 0.0, cr_eave + 2.4, v_min - 0.90, radius=1.55, face_v_sign=-1)

    # --- 1C. SE Caspian Concourse Wing (`u in [+20.0, +66.8]`, `eave 14.6 m`) ---
    ec_eave = float(mt['eastConcourseEaveM'])
    ec_par = float(mt['eastConcourseParapetM'])
    add_rot_box(bm_plinth, c_u1, u_max + 0.25, plinth_y0, 3.4, v_min - 0.25, v_max + 0.25)
    add_rot_box(bm_lime, c_u1, u_max, 3.4, ec_eave, v_min, v_max)
    add_rot_box(bm_warm, c_u1, u_max + 0.15, ec_eave, ec_par, v_min - 0.15, v_max + 0.15)
    add_rot_box(bm_slate, c_u1 + 0.5, u_max - 0.5, ec_eave - 0.2, ec_eave + 0.15, v_min + 0.5, v_max - 0.5)
    for by, bh, bo in ((3.2, 0.44, 0.36), (8.8, 0.40, 0.32), (ec_eave - 0.50, 0.62, 0.54)):
        add_rot_box(bm_trim, c_u1, u_max + bo, by, by + bh, v_min - bo, v_min + 0.35)
        add_rot_box(bm_trim, u_max - 0.35, u_max + bo, by, by + bh, v_min - bo, v_max + bo)
        add_rot_box(bm_trim, c_u1, float(tw['uMin']), by, by + bh, v_max - 0.35, v_max + bo)
    # Arched limestone bays along SE wing trackside (-v) & Caspian east (+u) facades
    uc = c_u1 + 6.5
    while uc <= u_max - 6.0:
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, uc - 1.80, uc + 1.80, 1.0, 4.4, 6.0, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', v_min, -1, uc - 1.70, uc + 1.70, 9.6, 11.8, 13.4, segs=2, shabaka=False)
        uc += 8.6
    vc = v_min + 9.5
    while vc <= v_max - 9.0:
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', u_max, +1, vc - 1.70, vc + 1.70, 1.0, 4.4, 6.0, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', u_max, +1, vc - 1.60, vc + 1.60, 9.6, 11.8, 13.3, segs=2, shabaka=False)
        vc += 9.8
    # Corner domed pavilion anchoring the SE Caspian corner (-v, +u)
    add_turret_pavilion(bm_lime, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, u_max - 3.0, v_min + 3.0, 3.8, 18.2, dome_h=4.4, plinth_y0=plinth_y0)

    # =========================================================================
    # 2. ICONIC 40 m BAKU RAILWAY STATION TOWER (`way/249192721`)
    #    u in [33.1, 61.9], v in [8.2, 24.5], rising cleanly to 41.2 m!
    # =========================================================================
    tu0, tu1 = float(tw['uMin']), float(tw['uMax'])
    tv0, tv1 = float(tw['vMin']), float(tw['vMax'])
    teave = float(tw['eaveM'])     # 38.4 m
    tcrown = float(tw['crownTopM']) # 41.2 m

    add_rot_box(bm_lime, tu0, tu1, ec_eave - 0.5, teave, tv0, tv1)
    add_rot_box(bm_trim, tu0 - 0.55, tu1 + 0.55, teave - 0.80, teave + 0.45, tv0 - 0.55, tv1 + 0.55)
    add_rot_box(bm_warm, tu0 + 0.5, tu1 - 0.5, teave + 0.45, tcrown, tv0 + 0.5, tv1 - 0.5)
    add_rot_box(bm_slate, tu0 + 1.2, tu1 - 1.2, tcrown - 0.1, tcrown + 0.2, tv0 + 1.2, tv1 - 1.2)
    add_rot_crenellations(bm_ochre, 'v', tv1 + 0.2, tu0 + 1.4, tu1 - 1.4, tcrown, height=1.10, pitch=3.8)
    add_rot_crenellations(bm_ochre, 'v', tv0 - 0.2, tu0 + 1.4, tu1 - 1.4, tcrown, height=1.10, pitch=3.8)

    # Rhythmic modern-Azeri vertical `aghlay` limestone fins & luminous vertical curtain-wall bays on all 4 tower faces
    n_u_bays = 7
    du = (tu1 - tu0 - 2.0) / n_u_bays
    for bi in range(n_u_bays + 1):
        fu = tu0 + 1.0 + bi * du
        for vs, sgn in ((tv1, +1), (tv0, -1)):
            va, vb = sorted((vs, vs + sgn * 0.58))
            add_rot_box(bm_trim, fu - 0.34, fu + 0.34, ec_eave - 0.2, teave - 0.6, va, vb)
            if bi < n_u_bays:
                u_a, u_b = fu + 0.34, fu + du - 0.34
                g_v = vs + sgn * 0.14
                out_xz = _uv_dir_to_xz(0.0, sgn)
                c0 = _uv_to_xz(u_a, g_v)
                c1 = _uv_to_xz(u_b, g_v)
                _add_face_oriented(
                    bm_win,
                    ((c0[0], ec_eave + 1.0, c0[1]), (c1[0], ec_eave + 1.0, c1[1]), (c1[0], teave - 1.2, c1[1]), (c0[0], teave - 1.2, c0[1])),
                    (out_xz[0], 0.0, out_xz[1]),
                )
    # Horizontal floor spandrel bands across tower curtain walls
    for sy in (18.6, 22.4, 26.2, 30.0, 33.8):
        add_rot_box(bm_iron, tu0 + 0.6, tu1 - 0.6, sy - 0.22, sy + 0.22, tv1 + 0.12, tv1 + 0.30)
        add_rot_box(bm_iron, tu0 + 0.6, tu1 - 0.6, sy - 0.22, sy + 0.22, tv0 - 0.30, tv0 - 0.12)
        add_rot_box(bm_iron, tu1 + 0.12, tu1 + 0.30, sy - 0.22, sy + 0.22, tv0 + 0.6, tv1 - 0.6)
        add_rot_box(bm_iron, tu0 - 0.30, tu0 - 0.12, sy - 0.22, sy + 0.22, tv0 + 0.6, tv1 - 0.6)
    # Side (+u and -u) vertical glass panels on the tower
    for us, sgn in ((tu1, +1), (tu0, -1)):
        for fv in (tv0 + 1.2, tv0 + 5.8, tv0 + 10.4, tv1 - 1.2):
            ua, ub = sorted((us, us + sgn * 0.52))
            add_rot_box(bm_trim, ua, ub, ec_eave - 0.2, teave - 0.6, fv - 0.34, fv + 0.34)
        g_u = us + sgn * 0.14
        out_xz = _uv_dir_to_xz(sgn, 0.0)
        c0 = _uv_to_xz(g_u, tv0 + 1.5)
        c1 = _uv_to_xz(g_u, tv1 - 1.5)
        _add_face_oriented(
            bm_win,
            ((c0[0], ec_eave + 1.0, c0[1]), (c1[0], ec_eave + 1.0, c1[1]), (c1[0], teave - 1.2, c1[1]), (c0[0], teave - 1.2, c0[1])),
            (out_xz[0], 0.0, out_xz[1]),
        )

    # =========================================================================
    # 3. TERMINUS GLASS-AND-LIMESTONE CONCOURSE ATRIUM (`way/188605208`)
    #    Bridges straight cross-concourse (`z = 40.0 m`, `x in [-36.5, +36.8]`)
    #    seamlessly to the angled 24.18° trackside face of the Main Terminal (`v = -24.5 m`)!
    # =========================================================================
    # Track-local wedge polygon matching exact OSM `way/188605208`:
    #   P0 = (x=-36.5, z=40.0), P1 = (x=+36.8, z=40.0)  [straight terminus portal facing tracks!]
    #   P2 = _uv_to_xz(+26.0, -24.5) = (x=+37.7, z=118.2)
    #   P3 = _uv_to_xz(-61.4, -24.5) = (x=-42.1, z=82.4)
    p_nw = (-36.5, 40.0)
    p_ne = (36.8, 40.0)
    p_se = _uv_to_xz(26.0, v_min + 0.4)
    p_sw = _uv_to_xz(-61.4, v_min + 0.4)
    atr_eave = 10.6
    atr_ridge = 13.4

    # Solid limestone plinth & perimeter concourse enclosure (plunging to -2.40 m)
    wedge_pts = [p_nw, p_ne, p_se, p_sw]
    # Extrude concourse podium (-2.40 .. 1.05 m) and main hall walls (1.05 .. atr_eave)
    def extrude_poly_ccw(bm, pts, y0, y1):
        # Ensure CCW in (x, z) so +Y cap faces up and side faces face out
        area = 0.0
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
        ordered = list(pts) if area < 0 else list(reversed(pts))
        bot = [bm.verts.new((px, y0, pz)) for (px, pz) in ordered]
        top = [bm.verts.new((px, y1, pz)) for (px, pz) in ordered]
        bm.faces.new(list(reversed(bot)))
        bm.faces.new(top)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((bot[i], bot[j], top[j], top[i]))

    extrude_poly_ccw(bm_plinth, wedge_pts, plinth_y0, 2.2)
    extrude_poly_ccw(bm_warm, wedge_pts, 2.2, atr_eave)
    # Raised translucent glazed skylight atrium monitor running across the concourse roof!
    cx_m = 0.25 * sum(p[0] for p in wedge_pts)
    cz_m = 0.25 * sum(p[1] for p in wedge_pts)
    inner_pts = [(cx_m + (px - cx_m) * 0.72, cz_m + (pz - cz_m) * 0.72) for (px, pz) in wedge_pts]
    # Perimeter cornice collar + roof deck framing skylight
    for i in range(4):
        j = (i + 1) % 4
        add_beam_between(bm_trim, (wedge_pts[i][0], atr_eave + 0.15, wedge_pts[i][1]), (wedge_pts[j][0], atr_eave + 0.15, wedge_pts[j][1]), 0.90, 0.75)
        add_beam_between(bm_iron, (inner_pts[i][0], atr_eave + 0.45, inner_pts[i][1]), (inner_pts[j][0], atr_eave + 0.45, inner_pts[j][1]), 0.26, 0.45)
        add_beam_between(bm_iron, (inner_pts[i][0], atr_eave + 0.45, inner_pts[i][1]), (cx_m, atr_ridge, cz_m), 0.22, 0.24)
        _add_face_oriented(
            bm_glass,
            ((inner_pts[i][0], atr_eave + 0.45, inner_pts[i][1]), (inner_pts[j][0], atr_eave + 0.45, inner_pts[j][1]), (cx_m, atr_ridge, cz_m)),
            (0.0, 1.0, 0.0),
        )

    # Grand Trackside Terminus Facade (`z = 40.0 m`, facing `-Z` directly over the buffer stops & platforms!)
    # Sculpted Moorish-Azeri pale limestone arcade piers + warm recessed arched concourse entry portals!
    add_quad_box(bm_trim, -37.0, 37.2, atr_eave - 0.45, atr_eave + 0.55, 39.4, 40.4)
    add_quad_box(bm_ochre, -18.0, 4.4, atr_eave + 0.55, atr_eave + 2.85, 39.5, 40.4)
    # 8 monumental pointed-arch concourse portals facing the platforms (`z = 40.0`, outward `-Z`)
    portal_xs = [-31.0, -21.5, -12.0, -4.4, 3.6, 13.5, 24.5, 32.5]
    for px in portal_xs:
        hw = 3.1 if abs(px + 4.4) < 1.0 else 2.5
        y_sp = 6.2 if abs(px + 4.4) < 1.0 else 5.6
        y_cr = 8.9 if abs(px + 4.4) < 1.0 else 7.8
        # Warm glowing glass strictly following pointed-arch contour (proud of z=40.0 at z=39.84, ZERO square corners!)
        _add_face_oriented(
            bm_win,
            ((px - hw, 1.0, 39.84), (px + hw, 1.0, 39.84), (px + hw, y_sp, 39.84), (px - hw, y_sp, 39.84)),
            (0.0, 0.0, -1.0),
        )
        for si in range(4):
            t0 = -1.0 + 2.0 * (si / 4)
            t1 = -1.0 + 2.0 * ((si + 1) / 4)
            p0 = (px + hw * t0, add_pointed_arch_curve(t0, y_sp, y_cr - 0.04, 0.40), 39.84)
            p1 = (px + hw * t1, add_pointed_arch_curve(t1, y_sp, y_cr - 0.04, 0.40), 39.84)
            _add_face_oriented(bm_win, ((px, y_sp, 39.84), p0, p1), (0.0, 0.0, -1.0))
        # Carved limestone jambs & pointed archivolt hood proud on -Z face
        add_quad_box(bm_trim, px - hw - 0.35, px - hw + 0.18, 0.96, y_sp + 0.15, 39.62, 40.08)
        add_quad_box(bm_trim, px + hw - 0.18, px + hw + 0.35, 0.96, y_sp + 0.15, 39.62, 40.08)
        for si in range(4):
            t0 = -1.0 + 2.0 * (si / 4)
            t1 = -1.0 + 2.0 * ((si + 1) / 4)
            q0 = (px + (hw + 0.12) * t0, add_pointed_arch_curve(t0, y_sp, y_cr + 0.18, 0.40), 39.72)
            q1 = (px + (hw + 0.12) * t1, add_pointed_arch_curve(t1, y_sp, y_cr + 0.18, 0.40), 39.72)
            add_beam_between(bm_ochre, q0, q1, 0.30, 0.30)
        # Dark-iron mullion crossbars
        add_quad_box(bm_iron, px - 0.08, px + 0.08, 1.0, y_cr, 39.74, 39.86)
        add_quad_box(bm_iron, px - hw, px + hw, y_sp - 0.08, y_sp + 0.08, 39.74, 39.86)
    # Monumental Terminus Concourse Clock centered above the Grand Central Nave (`x = -6.81, y = 11.8, z = 39.2`)!
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, -6.81, 11.80, 39.22, radius=1.28, rod_top_y=None, facing='z')

    # =========================================================================
    # 4. 1926 HISTORIC SABUNCHU STATION PAVILION (`way/299627012`)
    #    u in [-19.8, +19.8], v in [37.4, 98.4] — Shirvanshah-Revival Jewel on 28 May Square!
    # =========================================================================
    su0, su1 = float(sb['uMin']), float(sb['uMax'])
    sv0, sv1 = float(sb['vMin']), float(sb['vMax'])
    seave = float(sb['eaveM'])       # 13.2 m
    spar = float(sb['parapetTopM'])  # 15.2 m
    siwan = float(sb['centralIwanTopM']) # 19.8 m

    # 28 May Square Granite Pedestrian Esplanade linking Main Terminal (+v=24.5) & Sabunchu Pavilion (+v=37.4..106)
    add_rot_box(bm_plinth, -68.0, 68.0, plinth_y0, -0.18, v_max - 0.4, sv0 + 0.4)
    add_rot_box(bm_plinth, su0 - 6.0, su1 + 6.0, plinth_y0, -0.18, sv0 - 0.4, sv1 + 8.0)

    # Sabunchu Pavilion Main Limestone Body
    add_rot_box(bm_plinth, su0 - 0.30, su1 + 0.30, plinth_y0, 3.0, sv0 - 0.30, sv1 + 0.30)
    add_rot_box(bm_lime, su0, su1, 3.0, seave, sv0, sv1)
    add_rot_box(bm_warm, su0 - 0.15, su1 + 0.15, seave, spar, sv0 - 0.15, sv1 + 0.15)
    add_rot_box(bm_slate, su0 + 0.8, su1 - 0.8, seave - 0.15, seave + 0.15, sv0 + 0.8, sv1 - 0.8)
    for by, bh, bo in ((2.9, 0.42, 0.38), (8.0, 0.36, 0.32), (seave - 0.50, 0.64, 0.56)):
        add_rot_box(bm_trim, su0 - bo, su1 + bo, by, by + bh, sv0 - bo, sv1 + bo)

    # Monumental Shirvanshah Pointed Iwan Portal facing 28 May Square (`+v = sv1`) & West Square (`-u = su0`)!
    # Main portal body uses warm pale `aghlay` limestone (`bm_warm`) framed by golden carved `bm_ochre` cornice & archivolt!
    add_rot_box(bm_warm, -8.4, 8.4, 0.0, siwan, sv1 - 3.6, sv1 + 1.15)
    add_rot_box(bm_ochre, -9.0, 9.0, siwan - 0.65, siwan + 0.45, sv1 - 4.0, sv1 + 1.55)
    add_rot_crenellations(bm_ochre, 'v', sv1 + 1.20, -8.0, 8.0, siwan + 0.45, height=1.05, pitch=3.2)
    add_rot_moorish_arch_window(bm_ochre, bm_win, bm_iron, 'v', sv1 + 1.15, +1, -5.2, 5.2, 0.4, 9.6, 15.8, segs=6, shabaka=True)
    # Grand side iwan portal along the 28 May Square boulevard (`-u = su0`)
    sv_mid = 0.5 * (sv0 + sv1)
    add_rot_box(bm_warm, su0 - 1.15, su0 + 3.2, 0.0, siwan - 1.0, sv_mid - 7.8, sv_mid + 7.8)
    add_rot_box(bm_ochre, su0 - 1.50, su0 + 3.4, siwan - 1.55, siwan - 0.55, sv_mid - 8.2, sv_mid + 8.2)
    add_rot_moorish_arch_window(bm_ochre, bm_win, bm_iron, 'u', su0 - 1.15, -1, sv_mid - 4.8, sv_mid + 4.8, 0.4, 8.8, 14.6, segs=6, shabaka=True)

    # Twin Corner Moorish-Azeri Domed Turrets crowning the 1926 Sabunchu Pavilion!
    add_turret_pavilion(bm_lime, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, su0 + 2.8, sv1 - 2.8, 3.6, 16.4, dome_h=4.6, plinth_y0=plinth_y0)
    add_turret_pavilion(bm_lime, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, su1 - 2.8, sv1 - 2.8, 3.6, 16.4, dome_h=4.6, plinth_y0=plinth_y0)
    add_rot_crenellations(bm_ochre, 'u', su0, sv0 + 3.5, sv_mid - 8.4, spar, height=1.10, pitch=3.8)
    add_rot_crenellations(bm_ochre, 'u', su0, sv_mid + 8.4, sv1 - 5.2, spar, height=1.10, pitch=3.8)
    add_rot_crenellations(bm_ochre, 'u', su1, sv0 + 3.5, sv1 - 5.2, spar, height=1.10, pitch=3.8)

    # Pointed Moorish-Azeri rhythmic arcades along both long elevations (`-u` and `+u`) & back (`-v`)
    vc = sv0 + 6.5
    while vc <= sv1 - 6.8:
        if abs(vc - sv_mid) > 8.6:
            add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', su0, -1, vc - 1.65, vc + 1.65, 0.6, 4.2, 5.8, segs=2, shabaka=False)
            add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', su0, -1, vc - 1.55, vc + 1.55, 8.6, 10.6, 12.1, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', su1, +1, vc - 1.65, vc + 1.65, 0.6, 4.2, 5.8, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'u', su1, +1, vc - 1.55, vc + 1.55, 8.6, 10.6, 12.1, segs=2, shabaka=False)
        vc += 9.2
    for uc in (-12.5, -4.5, 4.5, 12.5):
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', sv0, -1, uc - 1.65, uc + 1.65, 0.6, 4.2, 5.8, segs=2, shabaka=False)
        add_rot_moorish_arch_window(bm_trim, bm_win, bm_iron, 'v', sv0, -1, uc - 1.55, uc + 1.55, 8.6, 10.6, 12.1, segs=2, shabaka=False)


def add_baku_train_shed(arch, bm_iron, bm_slate, bm_glass, bm_lamp):
    """
    Three-Nave Sculpted Moorish-Arched Steel-and-Glass Terminus Train Shed (`z in [-124.0, +40.0]`):
      - Columns sit ONLY on Platform 3 (`-30.30`), Platform 2 (`-17.34`), Platform 4 (`+3.72`),
        and Platform 5 (`+14.65`) -> 100% column-free over Track 1 (`0.0`), Track 2 (`-8.76`),
        Track 3 (`-12.96`), AND the entire Player Boarding Island `[-7.08, -1.68]`!
      - Graceful pointed Moorish-inspired arched lattice trusses, translucent central skylights,
        raised skylight monitor over the Grand Central Nave, open NE arched portal valance (`z = -124 m`,
        clear above `y = 7.4 m`), and warm suspended luminaires over every platform!
    """
    shed = arch['trainShed']
    z0, z1 = float(shed['alongMinM']), float(shed['alongMaxM'])
    n_trusses = int(shed['trussCount'])
    truss_zs = [z0 + i * ((z1 - z0) / (n_trusses - 1)) for i in range(n_trusses)]

    # 1. Sculpted Arched Steel Support Columns grounded at exact PLATFORM_TOP_Y along nave lines
    col_xs = [-30.30, -17.34, 3.72, 14.65]
    y_spring = 8.40
    for cx in col_xs:
        # Longitudinal eaves box girder tying all column heads
        add_beam_between(bm_iron, (cx, y_spring - 0.25, z0), (cx, y_spring - 0.25, z1), 0.34, 0.42)
        for tz in truss_zs:
            if tz > 31.0 and cx in (-30.30, -17.34, 3.72, 14.65):
                # Last bay at z=40 lands cleanly at concourse wall; skip post inside buffer apron 31..39
                pass
            # Paired fluted steel stanchion + decorative plinth collar at exact PLATFORM_TOP_Y
            add_quad_box(bm_iron, cx - 0.24, cx + 0.24, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.55, tz - 0.24, tz + 0.24)
            add_quad_box(bm_iron, cx - 0.16, cx + 0.16, PLATFORM_TOP_Y + 0.55, y_spring, tz - 0.16, tz + 0.16)
            # Graceful curved-feel diagonal haunch brackets toward the eaves girder
            if tz > z0 + 1.0:
                add_beam_between(bm_iron, (cx, y_spring - 1.55, tz), (cx, y_spring - 0.28, tz - 1.85), 0.12, 0.14)
            if tz < z1 - 1.0:
                add_beam_between(bm_iron, (cx, y_spring - 1.55, tz), (cx, y_spring - 0.28, tz + 1.85), 0.12, 0.14)

    # 2. Three Arched Naves (Pointed Moorish-Elliptical Open-Web Trusses + Skylight Vaults)
    for ni, nave in enumerate(shed['naves']):
        x0, x1 = float(nave['leftMin']), float(nave['leftMax'])
        xc = 0.5 * (x0 + x1)
        hw = 0.5 * (x1 - x0)
        ys = float(nave['springY'])
        yc = float(nave['crownY'])
        sky_frac = float(nave['skylightFrac'])
        is_central = (ni == 1)
        truss_depth = 0.92 if is_central else 0.68
        segs = 8 if is_central else 6

        # Transverse open-web Moorish-arched iron trusses
        for ti, tz in enumerate(truss_zs):
            full_web = is_central and (ti in (0, 2, 4, 6, 8))
            prev_t = None
            prev_b = None
            for si in range(segs + 1):
                t = -1.0 + 2.0 * (si / segs)
                x = xc + hw * t
                yt = add_pointed_arch_curve(t, ys, yc, pointedness=0.22)
                yb = yt - truss_depth * (0.78 + 0.22 * (1.0 - t * t))
                pt_t = (x, yt, tz)
                pt_b = (x, yb, tz)
                if prev_t is not None:
                    add_beam_between(bm_iron, prev_t, pt_t, 0.20, 0.20)
                    add_beam_between(bm_iron, prev_b, pt_b, 0.16, 0.18)
                    if full_web:
                        if si % 2 == 1:
                            add_beam_between(bm_iron, prev_b, pt_t, 0.09, 0.09)
                        else:
                            add_beam_between(bm_iron, prev_t, pt_b, 0.09, 0.09)
                if 0 < si < segs and (si % 2 == 0 or full_web):
                    add_beam_between(bm_iron, pt_b, pt_t, 0.10, 0.10)
                prev_t = pt_t
                prev_b = pt_b
            # Slim horizontal tension tie-rod at springing (`y = 8.55 m`, 2.75 m above train envelope!)
            if is_central or ti in (0, len(truss_zs) - 1):
                add_beam_between(bm_iron, (x0 + 0.2, ys + 0.15, tz), (x1 - 0.2, ys + 0.15, tz), 0.08, 0.08)

        # Continuous Curved Vault Cladding (zinc/slate haunches + translucent central skylight!)
        thick = 0.16
        for si in range(segs):
            t0 = -1.0 + 2.0 * (si / segs)
            t1 = -1.0 + 2.0 * ((si + 1) / segs)
            tm = 0.5 * (t0 + t1)
            is_glass = abs(tm) <= sky_frac
            target = bm_glass if is_glass else bm_slate
            xa, xb = xc + hw * t0, xc + hw * t1
            ya = add_pointed_arch_curve(t0, ys, yc, pointedness=0.22) + 0.10
            yb = add_pointed_arch_curve(t1, ys, yc, pointedness=0.22) + 0.10
            p0 = target.verts.new((xa, ya, z0))
            p1 = target.verts.new((xb, yb, z0))
            p2 = target.verts.new((xb, yb, z1))
            p3 = target.verts.new((xa, ya, z1))
            target.faces.new((p0, p3, p2, p1))
            if not is_glass:
                q0 = target.verts.new((xa, ya - thick, z0))
                q1 = target.verts.new((xb, yb - thick, z0))
                q2 = target.verts.new((xb, yb - thick, z1))
                q3 = target.verts.new((xa, ya - thick, z1))
                target.faces.new((q0, q1, q2, q3))
            if si in (2, 4, 6, 8) and si < segs:
                add_beam_between(bm_iron, (xa, ya - 0.14, z0), (xa, ya - 0.14, z1), 0.14, 0.18)

        # Raised Glazed Ridge Monitor Crown on the Grand Central Nave (`y = 16.6..17.8 m`)
        if is_central:
            m_hw = 2.6
            ym0, ym1, ym2 = yc + 0.05, yc + 0.65, yc + 1.25
            for side in (-1.0, 1.0):
                xs = xc + side * m_hw
                add_beam_between(bm_iron, (xs, ym0, z0), (xs, ym0, z1), 0.14, 0.16)
                add_beam_between(bm_iron, (xs, ym1, z0), (xs, ym1, z1), 0.14, 0.16)
                v0 = bm_glass.verts.new((xc, ym2, z0))
                v1 = bm_glass.verts.new((xs, ym1, z0))
                v2 = bm_glass.verts.new((xs, ym1, z1))
                v3 = bm_glass.verts.new((xc, ym2, z1))
                bm_glass.faces.new((v0, v1, v2, v3) if side > 0 else (v0, v3, v2, v1))
            add_beam_between(bm_iron, (xc, ym2, z0), (xc, ym2, z1), 0.16, 0.18)

        # Open NE Approach Portal Arched Fanlight Screen (`z = -124.0 m`, bottom beam at y = 7.45 m -> massive clearance!)
        add_beam_between(bm_iron, (x0, ys, z0), (x1, ys, z0), 0.28, 0.34)
        add_beam_between(bm_iron, (x0, ys - 0.95, z0), (x1, ys - 0.95, z0), 0.16, 0.20)
        for si in range(segs):
            t0 = -1.0 + 2.0 * (si / segs)
            t1 = -1.0 + 2.0 * ((si + 1) / segs)
            xa, xb = xc + hw * t0, xc + hw * t1
            ya = add_pointed_arch_curve(t0, ys, yc, pointedness=0.22)
            yb = add_pointed_arch_curve(t1, ys, yc, pointedness=0.22)
            p0 = bm_glass.verts.new((xa, ys, z0))
            p1 = bm_glass.verts.new((xb, ys, z0))
            p2 = bm_glass.verts.new((xb, yb, z0))
            p3 = bm_glass.verts.new((xa, ya, z0))
            bm_glass.faces.new((p0, p1, p2, p3))
            if si > 0:
                add_beam_between(bm_iron, (xa, ys - 0.95, z0), (xa, ya, z0), 0.12, 0.14)

    # 3. Warm Suspended Train-Shed Linear Luminaires over the 3 central terminus platforms
    for lx in (-17.34, -4.38, 3.72):
        if lx <= 3.72:
            yc_l = add_pointed_arch_curve((lx - (-6.81)) / 10.53, 8.40, 16.60, 0.22) - 0.8
        else:
            yc_l = add_pointed_arch_curve((lx - 9.185) / 5.465, 8.40, 13.40, 0.22) - 0.7
        for lz in range(-110, 36, 22):
            add_quad_box(bm_iron, lx - 0.20, lx + 0.20, 6.95, 7.14, lz - 1.6, lz + 1.6)
            add_quad_box(bm_lamp, lx - 0.14, lx + 0.14, 6.82, 6.96, lz - 1.5, lz + 1.5)
            for dz in (-1.1, 1.1):
                add_quad_box(bm_iron, lx - 0.025, lx + 0.025, 7.14, yc_l, lz + dz - 0.025, lz + dz + 0.025)


def build_platforms_canopies_and_buffers(arch, bm_asphalt, bm_coping, bm_tactile, bm_iron, bm_glass, bm_lamp):
    """
    Five dark-asphalt & granite-coped terminus platforms at exact PLATFORM_TOP_Y = 0.960 m,
    grand stone-paved Cross-Concourse Promenade (`z in [31.6, 40.6]`), extended steel-and-glass
    open-platform canopies (`z in [-302, -124]`), and aligned ADY hydraulic friction buffer stops
    at `TERMINUS_END_Z = 30.5 m` across ALL game & OSM tracks!
    """
    for p in arch['platforms']:
        x0, x1 = float(p['leftMin']), float(p['leftMax'])
        z0, z1 = float(p['alongMin']), float(p['alongMax'])
        add_platform_deck(
            bm_asphalt,
            bm_coping,
            bm_tactile,
            x0,
            x1,
            z0,
            z1,
            coping_edges=tuple(p.get('copingEdges', ('neg', 'pos'))),
            ramp_z0=True,
        )
        # Extended steel-and-glass cantilevered open-platform canopies NE of the main train shed!
        if 'canopyAlongMin' in p and 'canopyAlongMax' in p:
            xc = 0.5 * (x0 + x1)
            add_open_canopy_run(
                bm_iron,
                bm_glass,
                bm_lamp,
                xc,
                x0 + 0.42,
                x1 - 0.42,
                float(p['canopyAlongMin']),
                float(p['canopyAlongMax']),
                pitch=16.0,
            )

    # Grand Baku Cross-Platform Concourse Promenade directly behind the buffer stops (`z = 31.6 .. 40.6 m`)
    # Strictly past TERMINUS_END_Z = 30.5 m so zero trains ever touch or clip it!
    add_quad_box(bm_coping, -37.6, 38.9, -0.65, PLATFORM_TOP_Y - 0.04, 31.6, 40.6)
    add_quad_box(bm_asphalt, -37.4, 38.7, PLATFORM_TOP_Y - 0.045, PLATFORM_TOP_Y, 31.6, 40.6)
    # Crisp white tactile safety strip along the terminus buffer headwall
    add_quad_box(bm_tactile, -37.0, 38.2, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.012, 31.85, 32.15)

    # Heavy ADY Hydraulic Friction Buffer Stops strictly aligned at `TERMINUS_END_Z = 30.5 m`!
    # All 6 game tracks (0.0, -8.76, -12.96, -21.72, -25.92, -34.68) + primary +X OSM tracks (+7.4, +19.7)
    for tx in (0.0, -8.76, -12.96, -21.72, -25.92, -34.68, 7.40, 19.70):
        add_buffer_stop(bm_iron, bm_tactile, tx, TERMINUS_END_Z)


def add_platform_sign_gantry(bm_sign, uv_sign, bm_iron, x, z, width=2.40, height=0.58, facing='x', y_sign=None):
    """Freestanding dark-iron portal sign post grounded at exact PLATFORM_TOP_Y = 0.960 m inside the 16.6 m shed."""
    if y_sign is None:
        y_sign = 2.65 if facing == 'x' else 3.85
    y_top = y_sign + height * 0.5 + 0.14
    add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, x, y_sign, z, width=width, height=height, rod_top_y=y_top, facing=facing)
    span = width * 0.44
    if facing == 'x':
        add_quad_box(bm_iron, x - 0.05, x + 0.05, y_top - 0.04, y_top + 0.06, z - span - 0.08, z + span + 0.08)
        for dz in (-span, span):
            add_quad_box(bm_iron, x - 0.05, x + 0.05, PLATFORM_TOP_Y, y_top, z + dz - 0.05, z + dz + 0.05)
    else:
        add_quad_box(bm_iron, x - span - 0.08, x + span + 0.08, y_top - 0.04, y_top + 0.06, z - 0.05, z + 0.05)
        for dx in (-span, span):
            add_quad_box(bm_iron, x + dx - 0.05, x + dx + 0.05, PLATFORM_TOP_Y, y_top, z - 0.05, z + 0.05)


def add_platform_clock_post(bm_clock, uv_clock, bm_iron, x, z, radius=0.44, facing='z', y_clk=3.80):
    """Heritage dark-iron pedestal clock post grounded at exact PLATFORM_TOP_Y = 0.960 m."""
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y_clk, z, radius=radius, rod_top_y=y_clk + radius + 0.10, facing=facing)
    add_quad_box(bm_iron, x - 0.06, x + 0.06, PLATFORM_TOP_Y, y_clk - radius, z - 0.06, z + 0.06)


def build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    """
    28 May Metro underpass kiosks, glazed waiting booths, dark-iron slatted benches, and bilingual
    ADY (Azərbaycan Dəmir Yolları) hanging & portal signs + circular station clocks.
    ALL geometry inside `bm_furn_iron` starts strictly at exact PLATFORM_TOP_Y = 0.960 m!
    """
    circ = arch.get('circulation', {})

    # 1. Underpass Stair Kiosks (`28 May Metro Underpass`)
    for k in circ.get('underpassKiosks', []):
        add_underpass_kiosk(
            bm_furn_iron,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.2)),
            length_z=float(k.get('lengthZ', 9.8)),
        )

    # 2. Glazed Platform Waiting Booths / Windbreaks
    for wb in circ.get('waitingBooths', []):
        add_glass_windbreak(
            bm_furn_iron,
            bm_glass,
            float(wb['leftM']),
            float(wb['alongM']),
            length_z=float(wb.get('lengthZ', 5.4)),
            width_x=float(wb.get('widthX', 1.48)),
        )

    # 3. Dark-Iron Slatted Platform Benches (strictly clear of kiosks, booths, and canopy posts!)
    #    Platform 1 (-4.38) canopy posts start at -302+4 = -298, pitch 12 -> -298, -286, -274, -262, -250...
    for bz in (-292.0, -268.0, -220.0, -162.0, -102.0, -34.0, -8.0, 14.0):
        add_slatted_bench(bm_furn_iron, -4.38, bz, yaw_deg=0.0)
    for bz in (-244.0, -158.0, -98.0, -32.0, 10.0):
        add_slatted_bench(bm_furn_iron, -17.34, bz, yaw_deg=0.0)
    for bz in (-266.0, -170.0, -92.0, -26.0, 12.0):
        add_slatted_bench(bm_furn_iron, 3.72, bz, yaw_deg=0.0)

    # 4. Bilingual ADY (`BAKI DƏMİRYOL VAĞZALI · ADY`) Platform Signs
    #    a) Reversed Car 02 window-seat zone (`along = -282.75 m`, looking -X onto Platform 1 at `x = -4.38`!)
    #       Canopy posts on Platform 1 (`canopyAlongMin=-300`, pitch 16) sit at -296, -280, -264, -248 -> mid-bays -288, -272, -256!
    #       Exact canopy roof soffit = PLATFORM_TOP_Y + 4.35 = 5.31 m!
    canopy_soffit = PLATFORM_TOP_Y + 4.35
    for sz in (-288.0, -272.0, -256.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 2.28, sz, width=2.35, height=0.56, rod_top_y=canopy_soffit, facing='x')
    #       Also frame Platform 4 (+3.72, posts at -290, -274, -258 -> mid-bays -282, -266)
    for sz in (-282.0, -266.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 3.72, 2.28, sz, width=2.15, height=0.54, rod_top_y=canopy_soffit, facing='x')

    #    b) Cross-platform (`facing='z'`) hanging signs under NE open canopies (strictly mid-bay & disjoint!)
    #       Platform 1 posts at -232, -216, -200, -184, -168, -152 -> mid-bays -208, -160
    #       Platform 2 (`canopyAlongMin=-276`, pitch 16) posts at -272, -256, -240, -224, -208, -192, -176, -160 -> mid-bays -216, -152
    for sz in (-208.0, -160.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 3.82, sz, width=2.30, height=0.58, rod_top_y=canopy_soffit, facing='z')
    for sz in (-216.0, -152.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -17.34, 3.82, sz, width=2.30, height=0.58, rod_top_y=canopy_soffit, facing='z')

    #    c) Inside the 16.6 m Grand Train Shed (`z in [-124, +32]`): slim freestanding ADY portal posts grounded at 0.96 m!
    for sz in (-20.0, 2.0, 22.0):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, -4.38, sz, width=2.35, height=0.58, facing='z', y_sign=3.85)
    for sz in (-42.0, 12.0):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, -17.34, sz, width=2.30, height=0.58, facing='z', y_sign=3.85)
    for sz in (-12.0, 18.0):
        add_platform_sign_gantry(bm_sign, uv_sign, bm_furn_iron, 3.72, sz, width=2.15, height=0.56, facing='x', y_sign=2.70)

    # 5. Double-Sided Circular ADY Station Clocks
    #    - Directly visible outside reversed Car 02's main window on Platform 1 (`z = -284.0`, clear of posts at -296/-280!)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, -4.38, 2.34, -284.0, radius=0.36, rod_top_y=canopy_soffit, facing='x')
    #    - Pedestal clocks inside the Grand Train Shed on Platform 1 & Platform 2 (clear of signage!)
    add_platform_clock_post(bm_clock, uv_clock, bm_furn_iron, -4.38, 12.5, radius=0.44, facing='z', y_clk=3.82)
    add_platform_clock_post(bm_clock, uv_clock, bm_furn_iron, -17.34, -8.0, radius=0.44, facing='z', y_clk=3.82)


def create_sockets(root, arch):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Bilingual ADY signage sockets
    make_socket('socket_sign_0', (-4.38, 2.28, -288.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_bilingual_sign'})
    make_socket('socket_sign_1', (-4.38, 3.85, 2.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_bilingual_sign'})
    make_socket('socket_sign_2', (3.72, 2.70, 18.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_bilingual_sign'})

    # Clock sockets
    make_socket('socket_clock_0', (-4.38, 2.34, -284.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_clock'})
    make_socket('socket_clock_1', (-4.38, 3.82, 12.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_clock'})

    # Terminus departure board socket on cross-concourse
    make_socket('socket_departure_board_0', (-6.81, 4.80, 35.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'ady_departure'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2: 1 in reversed Car 02 window zone, 1 in train shed!)
    make_socket('socket_canopy_light_0', (-4.38, 5.00, -286.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (-4.38, 5.40, 12.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.960 m!)
    # 2 directly visible outside reversed Car 02's window on Platform 1 (-X) + 2 inside the terminus train shed
    make_socket('socket_traveler_0', (-3.25, PLATFORM_TOP_Y, -286.5), rot_y=1.48, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (-3.60, PLATFORM_TOP_Y, -278.5), rot_y=1.62, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (-3.40, PLATFORM_TOP_Y, 10.5), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (3.15, PLATFORM_TOP_Y, -6.0), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (drops flat `way/188605208` concourse box while preserving city blocks!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_baku_central(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('BakuCentral_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 12 draw calls total (<= 12 CI cap, 0 embedded textures!)
    # Group A (concrete_arch, vertex-colored -> crisp neutral mineral base): pale luminous Baku `aghlay` limestone & coping
    bm_lime = bmesh.new()
    bm_warm = bmesh.new()
    bm_coping = bmesh.new()

    # Group B (sandstone_warm, vertex-colored): carved Moorish-Azeri ochre trim, crenellations & deep stone plinths
    bm_trim = bmesh.new()
    bm_ochre = bmesh.new()
    bm_plinth = bmesh.new()

    # Shared structural & transparent meshes
    bm_asphalt = bmesh.new()
    bm_slate = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_tactile = bmesh.new()

    # Detail furniture & live CanvasTexture meshes (furniture strictly minY == 0.960 m!)
    bm_furn_iron = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    build_baku_headhouse_complex(
        arch,
        bm_lime,
        bm_warm,
        bm_trim,
        bm_ochre,
        bm_plinth,
        bm_slate,
        bm_iron,
        bm_glass,
        bm_win,
        bm_lamp,
        bm_clock,
        uv_clock,
    )
    add_baku_train_shed(arch, bm_iron, bm_slate, bm_glass, bm_lamp)
    build_platforms_canopies_and_buffers(arch, bm_asphalt, bm_coping, bm_tactile, bm_iron, bm_glass, bm_lamp)
    build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron)

    # Wire ShaderNodeVertexColor into BOTH vertex-colored materials so Blender 5.3 exports exact COLOR_0!
    conc_mat = mats['concrete_arch']
    stone_mat = mats['sandstone_warm']
    _wire_vertex_color_bsdf(conc_mat)
    _wire_vertex_color_bsdf(stone_mat)

    pal = arch['headhouse']['palette']
    bm_aghlay_merged = merge_bmeshes_with_colors([
        (bm_lime, _hex_to_srgb_rgba(pal['aghlayCreamHex'], (0.96, 0.92, 0.85, 1.0))),
        (bm_warm, _hex_to_srgb_rgba(pal['aghlayWarmHex'], (0.89, 0.83, 0.71, 1.0))),
        (bm_coping, _hex_to_srgb_rgba(pal['copingStoneHex'], (0.59, 0.57, 0.54, 1.0))),
    ])
    bm_carved_merged = merge_bmeshes_with_colors([
        (bm_trim, _hex_to_srgb_rgba(pal['aghlayCarvedHex'], (0.80, 0.71, 0.55, 1.0))),
        (bm_ochre, _hex_to_srgb_rgba(pal['aghlayOchreHex'], (0.71, 0.59, 0.40, 1.0))),
        (bm_plinth, _hex_to_srgb_rgba(pal['limestonePlinthHex'], (0.49, 0.45, 0.40, 1.0))),
    ])

    # Finalize structural meshes (9 draw calls)
    aghlay_obj = finish_bm_mesh('headhouse_aghlay_limestone_facades', bm_aghlay_merged, conc_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(aghlay_obj)
    carved_obj = finish_bm_mesh('headhouse_moorish_trim_and_plinth_stone', bm_carved_merged, stone_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(carved_obj)

    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('shed_haunches_and_cupolas_slate', bm_slate, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('shed_arches_buffers_and_mullions_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('shed_and_concourse_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_arched_windows_glow', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('shed_and_canopy_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 12 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('ady_baku_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('ady_baku_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(
        os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'baku-central.hero.glb')
    )
    build_baku_central(out)
