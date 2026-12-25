"""Dedicated Blender 5.3 per-station NEC landmark GLBs (Leg asset class, streamed in Pack v2).

Outputs raw GLBs (optimized to Meshopt/Quantized via tools/asset-studio/build-station-landmarks.mjs):
  1. providence.landmarks.glb       -- Providence Place Mall (relation/19481357, 54,942 m2)
  2. boston-south.landmarks.glb     -- Boston South U.S. Postal Annex (way/29621359, 32,683 m2)
  3. new-haven-union.landmarks.glb  -- New Haven Rail Yard Maintenance Shop (relation/18990144, 12,088 m2)

Coordinate convention (matching station_common.py & hero-station.glb):
  +X = left of train, +Y = up (m above railhead), +Z = along (direction of travel).
  0 embedded textures; pure PBR materials + canonical station materials; Meshopt quantized.
"""
import json
import math
from pathlib import Path
import sys

import bmesh
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between as beam,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_pbr_material,
    make_socket,
    paint_bmesh_color,
    reset_scene,
)


def ring_area_2d(pts):
    """Signed area of [(a, l), ...]. Positive = CCW in (a, l)."""
    s = 0.0
    n = len(pts)
    for i in range(n):
        a0, l0 = pts[i]
        a1, l1 = pts[(i + 1) % n]
        s += a0 * l1 - a1 * l0
    return 0.5 * s


def dedup_ring(pts, eps=0.05):
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > eps:
            out.append((float(p[0]), float(p[1])))
    if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) <= eps:
        out.pop()
    return out


def add_cap_poly(bm, rings_al, y, face_up=True):
    """Tessellate a 2D polygon (with optional holes) in (along, left) -> (x=left, y, z=along)."""
    clean = [dedup_ring(r) for r in rings_al if len(r) >= 3]
    if not clean:
        return
    poly_vecs = [[Vector((l, a)) for a, l in r] for r in clean]
    flat_pts = [pt for r in clean for pt in r]
    verts = [bm.verts.new((l, y, a)) for a, l in flat_pts]
    tris = tessellate_polygon(poly_vecs)
    for i0, i1, i2 in tris:
        v0, v1, v2 = verts[i0], verts[i1], verts[i2]
        if v0 == v1 or v1 == v2 or v2 == v0:
            continue
        # Ensure normal points +Y (face_up) or -Y (!face_up).
        e1 = v1.co - v0.co
        e2 = v2.co - v0.co
        ny = e1.z * e2.x - e1.x * e2.z
        tri = (v0, v1, v2) if (ny >= 0) == face_up else (v0, v2, v1)
        try:
            bm.faces.new(tri)
        except ValueError:
            pass


def add_wall_quad(bm, x0, z0, x1, z1, y0, y1, out_nx, out_nz):
    """Add a vertical quad whose outward normal matches (out_nx, 0, out_nz)."""
    v0 = bm.verts.new((x0, y0, z0))
    v1 = bm.verts.new((x1, y0, z1))
    v2 = bm.verts.new((x1, y1, z1))
    v3 = bm.verts.new((x0, y1, z0))
    # Cross of (v1 - v0) x (v3 - v0) = (dx, 0, dz) x (0, dy, 0) = (-dz*dy, 0, dx*dy)
    dx, dz = x1 - x0, z1 - z0
    if (-dz * out_nx + dx * out_nz) >= 0:
        bm.faces.new((v0, v1, v2, v3))
    else:
        bm.faces.new((v1, v0, v3, v2))


def add_extruded_poly(bm, rings_al, y0, y1, cap_top=True, cap_bottom=True):
    """Extrude a polygon (with optional holes) cleanly from y0 to y1."""
    clean = [dedup_ring(r) for r in rings_al if len(r) >= 3]
    if not clean:
        return
    for ri, r in enumerate(clean):
        # Outer ring (ri == 0) faces outward; hole rings (ri > 0) face inward.
        area = ring_area_2d(r)
        is_hole = ri > 0
        n = len(r)
        for i in range(n):
            a0, l0 = r[i]
            a1, l1 = r[(i + 1) % n]
            da, dl = a1 - a0, l1 - l0
            seg = math.hypot(da, dl)
            if seg < 0.05:
                continue
            # In (a, l), left normal of (da, dl) is (-dl, da).
            # If area > 0 (CCW in a,l), outward normal is (dl, -da); flip for holes.
            sgn = -1.0 if (area > 0) == is_hole else 1.0
            out_a = sgn * (dl / seg)
            out_l = sgn * (-da / seg)
            add_wall_quad(bm, l0, a0, l1, a1, y0, y1, out_l, out_a)
    if cap_top:
        add_cap_poly(bm, clean, y1, face_up=True)
    if cap_bottom:
        add_cap_poly(bm, clean, y0, face_up=False)


def add_facade_strip(bm, x0, z0, x1, z1, y0, y1, out_nx, out_nz, d_in, d_out):
    """Thin 3D slab extruded along outward normal from d_in to d_out along a facade segment."""
    p0 = (x0 + out_nx * d_in, z0 + out_nz * d_in)
    p1 = (x1 + out_nx * d_in, z1 + out_nz * d_in)
    q1 = (x1 + out_nx * d_out, z1 + out_nz * d_out)
    q0 = (x0 + out_nx * d_out, z0 + out_nz * d_out)
    ring = [(p0[1], p0[0]), (p1[1], p1[0]), (q1[1], q1[0]), (q0[1], q0[0])]
    add_extruded_poly(bm, [ring], y0, y1)


def add_barrel_skylight(bm_glass, bm_frame, x0, x1, z0, z1, y_base, rise, yaw_rad=0.0, cx=0.0, cz=0.0, segs=8):
    """Arched glazed barrel-vault skylight monitor along local Z in [z0, z1], width [x0, x1], rotated by yaw_rad around (cx, cz)."""
    c, s = math.cos(yaw_rad), math.sin(yaw_rad)
    def xf(lx, ly, lz):
        return (cx + lx * c + lz * s, ly, cz - lx * s + lz * c)
    w = (x1 - x0) * 0.5
    xm = (x0 + x1) * 0.5
    # Glazed curved vault
    for i in range(segs):
        t0 = math.pi * i / segs
        t1 = math.pi * (i + 1) / segs
        ax0, ay0 = xm - w * math.cos(t0), y_base + rise * math.sin(t0)
        ax1, ay1 = xm - w * math.cos(t1), y_base + rise * math.sin(t1)
        v = [bm_glass.verts.new(p) for p in [xf(ax0, ay0, z0), xf(ax1, ay1, z0), xf(ax1, ay1, z1), xf(ax0, ay0, z1)]]
        bm_glass.faces.new(v)
        # End gable panels at z0 and z1
        for zz, flip in ((z0, False), (z1, True)):
            g = [bm_glass.verts.new(p) for p in [xf(xm, y_base, zz), xf(ax0, ay0, zz), xf(ax1, ay1, zz)]]
            bm_glass.faces.new(g[::-1] if flip else g)
    # Transverse structural ribs every ~8 m + ridge bar
    length = z1 - z0
    n_ribs = max(2, round(length / 8.0))
    for k in range(n_ribs + 1):
        zz = z0 + length * k / n_ribs
        for i in range(segs):
            t0 = math.pi * i / segs
            t1 = math.pi * (i + 1) / segs
            p0 = xf(xm - w * math.cos(t0), y_base + rise * math.sin(t0) + 0.06, zz)
            p1 = xf(xm - w * math.cos(t1), y_base + rise * math.sin(t1) + 0.06, zz)
            beam(bm_frame, p0, p1, 0.22, 0.22)
    beam(bm_frame, xf(xm, y_base + rise + 0.08, z0), xf(xm, y_base + rise + 0.08, z1), 0.26, 0.26)


def add_octagonal_turret(bm_wall, bm_trim, bm_glass, bm_roof, cx, cz, y0, y_eave, y_peak, radius):
    """Civic-classical octagonal brick/limestone corner pavilion turret with hipped copper/slate roof."""
    segs = 8
    ring_base = [(cz + radius * math.sin(math.tau * i / segs + math.pi / 8),
                  cx + radius * math.cos(math.tau * i / segs + math.pi / 8)) for i in range(segs)]
    ring_trim = [(cz + (radius + 0.28) * math.sin(math.tau * i / segs + math.pi / 8),
                  cx + (radius + 0.28) * math.cos(math.tau * i / segs + math.pi / 8)) for i in range(segs)]
    add_extruded_poly(bm_wall, [ring_base], y0, y_eave, cap_top=True, cap_bottom=False)
    add_extruded_poly(bm_trim, [ring_trim], y_eave - 0.65, y_eave + 0.25, cap_top=True, cap_bottom=True)
    # Clerestory windows around the turret drum
    for i in range(segs):
        a0, l0 = ring_base[i]
        a1, l1 = ring_base[(i + 1) % segs]
        da, dl = a1 - a0, l1 - l0
        seg = math.hypot(da, dl)
        out_l, out_a = (da / seg, -dl / seg)
        # Ensure outward from turret center
        if (l0 + l1) * 0.5 - cx != 0 or (a0 + a1) * 0.5 - cz != 0:
            if out_l * ((l0 + l1) * 0.5 - cx) + out_a * ((a0 + a1) * 0.5 - cz) < 0:
                out_l, out_a = -out_l, -out_a
        p0x, p0z = l0 + dl * 0.22, a0 + da * 0.22
        p1x, p1z = l0 + dl * 0.78, a0 + da * 0.78
        add_facade_strip(bm_glass, p0x, p0z, p1x, p1z, y_eave - 3.6, y_eave - 1.0, out_l, out_a, 0.02, 0.14)
    # Pyramid/octagonal roof
    apex = bm_roof.verts.new((cx, y_peak, cz))
    rim = [bm_roof.verts.new((l, y_eave + 0.22, a)) for a, l in ring_trim]
    for i in range(segs):
        v0, v1 = rim[i], rim[(i + 1) % segs]
        e1, e2 = v1.co - v0.co, apex.co - v0.co
        n = e1.cross(e2)
        tri = (v0, v1, apex) if n.y >= 0 else (v1, v0, apex)
        bm_roof.faces.new(tri)


def pt_to_polyline_dist(a, l, poly):
    best = 1e9
    for (a0, l0), (a1, l1) in zip(poly, poly[1:]):
        da, dl = a1 - a0, l1 - l0
        l2 = da * da + dl * dl
        if l2 < 1e-6:
            continue
        t = max(0.0, min(1.0, ((a - a0) * da + (l - l0) * dl) / l2))
        d = math.hypot(a - (a0 + da * t), l - (l0 + dl * t))
        if d < best:
            best = d
    return best


def build_providence_mall(out_path: Path):
    """Providence Place Mall (relation/19481357, 54,942 m2) — Friedrich St. Florian / Arrowstreet (1999).

    New England red brick + warm buff precast limestone civic-classical facade, glazed arched Wintergarden
    bridging the NEC tracks & Woonasquatucket River (strict >= 8.5 m rail clearance), corner turrets,
    west precast parking deck, and stepped upper retail/cinema crown with barrel-vault galleria skylights.
    """
    reset_scene()
    root = make_group('Providence_Place_Mall')

    osm = json.loads((ROOT / 'docs/landscape/stations/osm/providence.json').read_text())
    mall = next(b for b in osm['buildings'] if b['id'] == 'relation/19481357')
    outer = dedup_ring([(float(a), float(l)) for a, l in mall['local'][0]])
    inner = dedup_ring([(float(a), float(l)) for a, l in mall['local'][1]]) if len(mall['local']) > 1 else None

    # Exact NEC Track 1 & Track 2 centerline curve under Providence Place Mall (measured from WorldSpline).
    rail_track1 = [
        (-465.0, 126.0), (-447.6, 112.0), (-428.5, 95.9), (-409.2, 80.0),
        (-389.5, 64.7), (-369.2, 50.1), (-348.1, 36.6), (-326.2, 24.6),
        (-303.3, 14.6), (-279.5, 7.1), (-254.9, 2.5), (-230.0, 0.5), (-180.0, 0.0),
    ]
    rail_track2 = [(a, l - 8.5) for a, l in rail_track1]

    def over_rail_or_river(a, l):
        # Strictly clear both NEC tracks (min 15.5 m lateral clearance) plus the Woonasquatucket River arch.
        if pt_to_polyline_dist(a, l, rail_track1) < 15.5 or pt_to_polyline_dist(a, l, rail_track2) < 15.5:
            return True
        # Woonasquatucket River passes under the south-east Wintergarden notch around along [-335..-295], left [-35..25]
        if -340 <= a <= -290 and -35 <= l <= 25:
            return True
        return False

    mats = get_station_materials()
    mats['pvd_mall_brick'] = make_pbr_material('pvd_mall_brick', '#98503c', roughness=0.88)
    mats['pvd_mall_limestone'] = make_pbr_material('pvd_mall_limestone', '#d2c7b2', roughness=0.82)
    mats['pvd_mall_precast'] = make_pbr_material('pvd_mall_precast', '#beb8ac', roughness=0.86)
    mats['pvd_mall_glazing'] = make_pbr_material('pvd_mall_glazing', '#344f5c', roughness=0.22, metallic=0.22, double_sided=True)
    mats['pvd_mall_copper'] = make_pbr_material('pvd_mall_copper', '#557367', roughness=0.58, metallic=0.25)

    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_precast = bmesh.new()
    bm_glass = bmesh.new()
    bm_iron = bmesh.new()
    bm_roof = bmesh.new()
    bm_copper = bmesh.new()

    ground_plunge = -1.6
    soffit_y = 8.60
    base_top = 5.0
    mid_belt = 12.6
    main_parapet = 21.4

    # 1. Main roof deck and bridge soffit using exact OSM outer + inner courtyard rings.
    rings = [outer, inner] if inner else [outer]
    add_cap_poly(bm_roof, rings, main_parapet - 0.35, face_up=True)
    # Continuous closed underside soffit over the rail/river corridor at y = 8.60 m (zero floating gaps!).
    add_cap_poly(bm_precast, rings, soffit_y, face_up=False)

    # 2. Articulated exterior perimeter walls (subdivided into <= 8 m architectural bays).
    area_outer = ring_area_2d(outer)
    n_out = len(outer)
    for i in range(n_out):
        a0, l0 = outer[i]
        a1, l1 = outer[(i + 1) % n_out]
        seg_len = math.hypot(a1 - a0, l1 - l0)
        if seg_len < 0.2:
            continue
        da, dl = (a1 - a0) / seg_len, (l1 - l0) / seg_len
        sgn = 1.0 if area_outer > 0 else -1.0
        out_a, out_l = sgn * dl, sgn * (-da)

        n_bays = max(1, round(seg_len / 7.5))
        bay_len = seg_len / n_bays
        for k in range(n_bays):
            t0, t1 = k / n_bays, (k + 1) / n_bays
            ba0, bl0 = a0 + (a1 - a0) * t0, l0 + (l1 - l0) * t0
            ba1, bl1 = a0 + (a1 - a0) * t1, l0 + (l1 - l0) * t1
            ma, ml = (ba0 + ba1) * 0.5, (bl0 + bl1) * 0.5

            is_bridge = over_rail_or_river(ma, ml)
            is_garage = ma < -385.0 and ml > -50.0
            foot_y = soffit_y if is_bridge else ground_plunge

            if is_bridge:
                # Glazed Wintergarden / Skybridge truss span over the NEC tracks & Woonasquatucket River
                add_wall_quad(bm_precast, bl0, ba0, bl1, ba1, soffit_y, soffit_y + 1.4, out_l, out_a)
                add_facade_strip(bm_iron, bl0, ba0, bl1, ba1, soffit_y, soffit_y + 1.1, out_l, out_a, 0.0, 0.35)
                add_wall_quad(bm_glass, bl0, ba0, bl1, ba1, soffit_y + 1.4, main_parapet - 1.6, out_l, out_a)
                add_wall_quad(bm_stone, bl0, ba0, bl1, ba1, main_parapet - 1.6, main_parapet + 0.6, out_l, out_a)
                add_facade_strip(bm_stone, bl0, ba0, bl1, ba1, main_parapet - 0.6, main_parapet + 0.6, out_l, out_a, 0.0, 0.55)
                # Steel truss mullions & horizontal transoms across the glazed bridge facade
                add_facade_strip(bm_iron, bl0, ba0, bl0 + (bl1 - bl0) * 0.07, ba0 + (ba1 - ba0) * 0.07,
                                 soffit_y + 1.2, main_parapet - 1.4, out_l, out_a, 0.0, 0.28)
                for ty in (13.2, 16.8):
                    add_facade_strip(bm_iron, bl0, ba0, bl1, ba1, ty - 0.16, ty + 0.16, out_l, out_a, 0.0, 0.22)
            elif is_garage:
                # Multi-level precast concrete parking wing on the west side: rhythmic spandrel ribbons & recessed deck openings
                add_wall_quad(bm_precast, bl0, ba0, bl1, ba1, foot_y, main_parapet, out_l, out_a)
                add_facade_strip(bm_stone, bl0, ba0, bl1, ba1, main_parapet - 0.8, main_parapet + 0.35, out_l, out_a, 0.0, 0.45)
                if bay_len >= 4.2:
                    pa0, pl0 = ba0 + (ba1 - ba0) * 0.10, bl0 + (bl1 - bl0) * 0.10
                    pa1, pl1 = ba0 + (ba1 - ba0) * 0.90, bl0 + (bl1 - bl0) * 0.90
                    for lvl_y in (3.2, 6.4, 9.6, 12.8, 16.0):
                        add_facade_strip(bm_iron, pl0, pa0, pl1, pa1, lvl_y, lvl_y + 1.35, out_l, out_a, 0.02, 0.14)
                    # Vertical precast pier between parking bays
                    add_facade_strip(bm_stone, bl0, ba0, bl0 + (bl1 - bl0) * 0.11, ba0 + (ba1 - ba0) * 0.11,
                                     -0.4, main_parapet, out_l, out_a, 0.0, 0.35)
            else:
                # Civic-classical New England red brick + warm precast limestone retail facade
                # Ground-floor limestone watertable & base
                add_wall_quad(bm_stone, bl0, ba0, bl1, ba1, foot_y, base_top, out_l, out_a)
                # Red-brick main gallery wall
                add_wall_quad(bm_brick, bl0, ba0, bl1, ba1, base_top, main_parapet - 2.0, out_l, out_a)
                # Classical limestone entablature & parapet cornice
                add_wall_quad(bm_stone, bl0, ba0, bl1, ba1, main_parapet - 2.0, main_parapet, out_l, out_a)
                add_facade_strip(bm_stone, bl0, ba0, bl1, ba1, base_top - 0.35, base_top + 0.30, out_l, out_a, 0.0, 0.42)
                add_facade_strip(bm_stone, bl0, ba0, bl1, ba1, mid_belt - 0.25, mid_belt + 0.25, out_l, out_a, 0.0, 0.30)
                add_facade_strip(bm_stone, bl0, ba0, bl1, ba1, main_parapet - 0.65, main_parapet + 0.35, out_l, out_a, 0.0, 0.58)

                if bay_len >= 4.0:
                    # Projecting limestone pilaster framing every bay
                    add_facade_strip(bm_stone, bl0, ba0, bl0 + (bl1 - bl0) * 0.11, ba0 + (ba1 - ba0) * 0.11,
                                     -0.4, main_parapet - 0.6, out_l, out_a, 0.0, 0.32)
                    # Tall recessed dark-framed display windows (ground arcade + 2nd & 3rd retail levels — zero fabricated logos)
                    pa0, pl0 = ba0 + (ba1 - ba0) * 0.20, bl0 + (bl1 - bl0) * 0.20
                    pa1, pl1 = ba0 + (ba1 - ba0) * 0.80, bl0 + (bl1 - bl0) * 0.80
                    for w0, w1 in ((0.4, 4.1), (6.4, 11.4), (13.8, 18.2)):
                        add_facade_strip(bm_glass, pl0, pa0, pl1, pa1, w0, w1, out_l, out_a, 0.02, 0.14)
                        add_facade_strip(bm_iron, pl0, pa0, pl1, pa1, w1 - 0.14, w1 + 0.08, out_l, out_a, 0.02, 0.20)
                        add_facade_strip(bm_stone, pl0, pa0, pl1, pa1, w0 - 0.22, w0 + 0.04, out_l, out_a, 0.02, 0.28)
                        # Center vertical mullion
                        m_a, m_l = (pa0 + pa1) * 0.5, (pl0 + pl1) * 0.5
                        add_facade_strip(bm_iron, m_l - (bl1 - bl0) * 0.02, m_a - (ba1 - ba0) * 0.02,
                                         m_l + (bl1 - bl0) * 0.02, m_a + (ba1 - ba0) * 0.02,
                                         w0, w1, out_l, out_a, 0.02, 0.22)

    # 3. Inner courtyard walls (if hole ring present)
    if inner:
        area_in = ring_area_2d(inner)
        n_in = len(inner)
        for i in range(n_in):
            a0, l0 = inner[i]
            a1, l1 = inner[(i + 1) % n_in]
            seg = math.hypot(a1 - a0, l1 - l0)
            if seg < 0.2:
                continue
            da, dl = (a1 - a0) / seg, (l1 - l0) / seg
            sgn = -1.0 if area_in > 0 else 1.0
            out_a, out_l = sgn * dl, sgn * (-da)
            add_wall_quad(bm_stone, l0, a0, l1, a1, soffit_y, main_parapet, out_l, out_a)
        # Glazed courtyard atrium roof at y = 14.5 m
        add_cap_poly(bm_glass, [inner], 14.5, face_up=True)

    # 4. Stepped upper roofscape: central anchor/cinema crown, parking upper deck, barrel-vault galleria skylights & corner turrets!
    # Main mall axis runs along ~40 deg from station axis: let's align rooftop volumes cleanly inside the OSM polygon.
    # (a) North-east anchor / cinema upper volume (strictly inside along [-295..-165], left [55..175])
    anchor_poly = [(-275, 65), (-180, 142), (-232, 206), (-326, 128)]
    add_extruded_poly(bm_brick, [anchor_poly], main_parapet - 0.5, 25.4, cap_top=False, cap_bottom=False)
    add_cap_poly(bm_roof, [anchor_poly], 25.4, face_up=True)
    # Limestone parapet trim around the raised anchor volume
    for (a0, l0), (a1, l1) in zip(anchor_poly, anchor_poly[1:] + anchor_poly[:1]):
        beam(bm_stone, (l0, 25.45, a0), (l1, 25.45, a1), 0.7, 0.75)

    # (b) South-west anchor / multi-level parking deck upper tier (inside along [-442..-345], left [-75..35])
    west_poly = [(-442, -20), (-360, -52), (-336, 18), (-422, 62)]
    add_extruded_poly(bm_precast, [west_poly], main_parapet - 0.5, 24.4, cap_top=False, cap_bottom=False)
    add_cap_poly(bm_roof, [west_poly], 24.4, face_up=True)
    for (a0, l0), (a1, l1) in zip(west_poly, west_poly[1:] + west_poly[:1]):
        beam(bm_stone, (l0, 24.45, a0), (l1, 24.45, a1), 0.65, 0.65)

    # (c) Signature arched glazed barrel-vault galleria skylights along the mall spine!
    # Axis from (-370, 5) to (-205, 142): angle = atan2(dx=137, dz=165) = 0.693 rad
    spine_yaw = math.atan2(137.0, 165.0)
    add_barrel_skylight(bm_glass, bm_iron, -7.5, 7.5, -42.0, 42.0, 25.4, 4.2, yaw_rad=spine_yaw, cx=132.0, cz=-232.0, segs=10)
    add_barrel_skylight(bm_glass, bm_iron, -6.5, 6.5, -34.0, 34.0, main_parapet - 0.1, 3.8, yaw_rad=spine_yaw, cx=42.0, cz=-305.0, segs=10)
    add_barrel_skylight(bm_glass, bm_iron, -5.5, 5.5, -24.0, 24.0, 24.4, 3.2, yaw_rad=spine_yaw, cx=-18.0, cz=-392.0, segs=8)

    # (d) Signature Friedrich St. Florian octagonal civic turrets framing the Waterplace / station corners!
    for tx, tz, rad, ye, yp in [
        (-95.0, -405.0, 6.2, 24.8, 30.2),   # South-east Waterplace corner turret
        (-36.0, -335.0, 5.8, 24.2, 29.0),   # River/Wintergarden east pavilion turret
        (25.0, -248.0, 6.0, 24.5, 29.8),    # Francis St / Station-facing grand entry turret
        (122.0, -146.0, 6.2, 24.8, 30.2),   # North-east corner pavilion turret
    ]:
        add_octagonal_turret(bm_brick, bm_stone, bm_glass, bm_copper, tx, tz, main_parapet - 1.5, ye, yp, rad)

    # (e) Screened rooftop HVAC mechanical penthouses (breaking up remaining roof decks cleanly)
    for mx0, mx1, mz0, mz1, y0, y1 in [
        (72.0, 96.0, -250.0, -225.0, 25.2, 28.0),
        (145.0, 170.0, -238.0, -214.0, 25.2, 27.8),
        (-52.0, -28.0, -395.0, -372.0, 24.2, 26.8),
    ]:
        box(bm_precast, mx0, mx1, y0, y1, mz0, mz1)
        box(bm_iron, mx0 - 0.1, mx1 + 0.1, y1 - 0.35, y1 + 0.08, mz0 - 0.1, mz1 + 0.1)

    # 5. Tight centroid-exclusion sockets matching ONLY Providence Place Mall (kit.a[55], centroid [-314.9, 42.5]).
    for i, (x, z) in enumerate(((20.0, -340.0), (20.0, -290.0), (70.0, -290.0), (70.0, -340.0))):
        make_socket(f'socket_exclude_mall_{i}', (x, 0.0, z), parent=root)

    for name, mesh, mat_key in [
        ('PVD_Mall_Brick', bm_brick, 'pvd_mall_brick'),
        ('PVD_Mall_Limestone', bm_stone, 'pvd_mall_limestone'),
        ('PVD_Mall_Precast', bm_precast, 'pvd_mall_precast'),
        ('PVD_Mall_Glazing', bm_glass, 'pvd_mall_glazing'),
        ('PVD_Mall_Iron', bm_iron, 'iron_dark'),
        ('PVD_Mall_Roof', bm_roof, 'roof_slate'),
        ('PVD_Mall_Copper', bm_copper, 'pvd_mall_copper'),
    ]:
        # All wall quads, extruded polygons, and caps are explicitly outward-oriented;
        # do NOT run recalc_face_normals on open architectural wall sheets.
        finish_bm_mesh(name, mesh, mats[mat_key], root, uv_scale=1.0)

    export_glb(str(out_path), merge_by_material=False)


def build_boston_postal_annex(out_path: Path):
    """Boston South U.S. Postal Annex (way/29621359, 32,683 m2) — 25 Dorchester Ave on Fort Point Channel.

    1934 core / 1980 Perry Dean Rogers renovation in the exact MassGIS track-4 stop frame & USGS 2021 LiDAR
    4-tier stepped roof heights (9.4 m loading dock, 17.75 m south wing, 25.0 m central block, 31.2 m north block).
    """
    reset_scene()
    root = make_group('Boston_Postal_Annex')

    arch = json.loads((ROOT / 'docs/landscape/stations/arch/boston-south.arch.json').read_text())
    postal_roofs = arch['postalRoofs']  # [[top, ring], ...]

    mats = get_station_materials()
    # 1980 Perry Dean Rogers ribbed silver-grey architectural metal cladding + dark industrial glazing + concrete plinth
    mats['usps_panel_light'] = make_pbr_material('usps_panel_light', '#b5bac0', roughness=0.58, metallic=0.22)
    mats['usps_panel_spandrel'] = make_pbr_material('usps_panel_spandrel', '#7b828a', roughness=0.64, metallic=0.20)
    mats['usps_glazing'] = make_pbr_material('usps_glazing', '#293e4a', roughness=0.20, metallic=0.28, double_sided=True)
    mats['usps_mullion'] = make_pbr_material('usps_mullion', '#4a5056', roughness=0.45, metallic=0.55)

    bm_conc = bmesh.new()
    bm_panel = bmesh.new()
    bm_spandrel = bmesh.new()
    bm_glass = bmesh.new()
    bm_mullion = bmesh.new()
    bm_roof = bmesh.new()

    tier_specs = [
        # (top, ring, base_y, plinth_top, has_docks)
        (postal_roofs[0][0], postal_roofs[0][1], -1.4, 3.2, True),   # 17.75 m south wing
        (postal_roofs[1][0], postal_roofs[1][1], 17.5, 17.5, False), # 25.0 m raised central operations block
        (postal_roofs[2][0], postal_roofs[2][1], -1.4, 2.8, True),   # 9.4 m trackside loading dock wing
        (postal_roofs[3][0], postal_roofs[3][1], 9.2, 9.2, False),   # 31.2 m north 7-story main waterfront block
    ]

    for tier_idx, (top, raw_ring, base_y, plinth_top, has_docks) in enumerate(tier_specs):
        ring = dedup_ring([(float(a), float(l)) for a, l in raw_ring])
        area = ring_area_2d(ring)
        # Roof membrane + structural concrete slab
        add_cap_poly(bm_roof, [ring], top - 0.28, face_up=True)
        n = len(ring)
        for i in range(n):
            a0, l0 = ring[i]
            a1, l1 = ring[(i + 1) % n]
            seg = math.hypot(a1 - a0, l1 - l0)
            if seg < 0.2:
                continue
            da, dl = (a1 - a0) / seg, (l1 - l0) / seg
            sgn = 1.0 if area > 0 else -1.0
            out_a, out_l = sgn * dl, sgn * (-da)

            # Skip internal shared seam at along == -38 where adjacent tiers abut
            is_internal_seam = abs(a0 - (-38.0)) < 0.6 and abs(a1 - (-38.0)) < 0.6

            # Cast-in-place concrete base plinth (ground-reaching tiers) + metal-panel upper cladding
            if base_y < 0.0:
                add_wall_quad(bm_conc, l0, a0, l1, a1, base_y, plinth_top, out_l, out_a)
                add_wall_quad(bm_panel, l0, a0, l1, a1, plinth_top, top - 0.55, out_l, out_a)
            else:
                add_wall_quad(bm_panel, l0, a0, l1, a1, base_y, top - 0.55, out_l, out_a)

            # Crisp raised parapet & coping cap
            add_wall_quad(bm_spandrel, l0, a0, l1, a1, top - 0.55, top + 0.32, out_l, out_a)
            add_facade_strip(bm_conc, l0, a0, l1, a1, top + 0.05, top + 0.36, out_l, out_a, -0.35, 0.22)

            if is_internal_seam or seg < 10.0:
                continue

            # Articulated structural piers every ~9.5 m along long facades
            n_bays = max(1, round(seg / 9.5))
            for k in range(n_bays + 1):
                t = k / n_bays
                pa = a0 + (a1 - a0) * t
                pl = l0 + (l1 - l0) * t
                p_lo = max(-0.8, base_y)
                add_facade_strip(
                    bm_conc if base_y < 0 else bm_spandrel,
                    pl - dl * 0.32, pa - da * 0.32, pl + dl * 0.32, pa + da * 0.32,
                    p_lo, top + 0.12, out_l, out_a, 0.0, 0.36
                )

            # Industrial ribbon glazing bands with vertical aluminum mullions & horizontal spandrel reveals
            floor_start = round(max(4.5, base_y + 2.2))
            floor_step = 4.1
            y_fl = float(floor_start)
            while y_fl + 1.8 < top - 0.8:
                # Continuous recessed ribbon glazing band
                add_facade_strip(bm_glass, l0 + dl * 0.4, a0 + da * 0.4, l1 - dl * 0.4, a1 - da * 0.4,
                                 y_fl, y_fl + 1.65, out_l, out_a, 0.02, 0.14)
                # Horizontal spandrel shadow trim & sill/lintel drip moldings
                add_facade_strip(bm_spandrel, l0, a0, l1, a1, y_fl - 0.24, y_fl + 0.02, out_l, out_a, 0.0, 0.26)
                add_facade_strip(bm_mullion, l0, a0, l1, a1, y_fl + 1.60, y_fl + 1.80, out_l, out_a, 0.0, 0.24)
                # Vertical aluminum window mullions every ~3.2 m
                n_mull = max(2, round(seg / 3.2))
                for m in range(1, n_mull):
                    mt = m / n_mull
                    ma = a0 + (a1 - a0) * mt
                    ml = l0 + (l1 - l0) * mt
                    add_facade_strip(
                        bm_mullion,
                        ml - dl * 0.055, ma - da * 0.055, ml + dl * 0.055, ma + da * 0.055,
                        y_fl, y_fl + 1.65, out_l, out_a, 0.02, 0.22
                    )
                y_fl += floor_step

            # Ground-level postal loading dock canopies & recessed dark bay portals along trackside & waterfront edges
            if has_docks and seg > 35.0:
                is_rail_side = max(l0, l1) > -90.0
                # Concrete loading dock canopy overhang
                add_facade_strip(bm_conc, l0 + dl * 2.0, a0 + da * 2.0, l1 - dl * 2.0, a1 - da * 2.0,
                                 3.25, 3.65, out_l, out_a, 0.0, 2.2 if is_rail_side else 1.5)
                # Loading bay service doors tucked beneath canopy (no fabricated logos)
                for k in range(n_bays):
                    t0, t1 = (k + 0.18) / n_bays, (k + 0.82) / n_bays
                    da0, dl0 = a0 + (a1 - a0) * t0, l0 + (l1 - l0) * t0
                    da1, dl1 = a0 + (a1 - a0) * t1, l0 + (l1 - l0) * t1
                    add_facade_strip(bm_mullion, dl0, da0, dl1, da1, 0.1, 3.15, out_l, out_a, 0.02, 0.16)

    # Rooftop industrial mechanical penthouses, elevator overruns & HVAC air-handler monitors (matching real postal facility)
    rooftop_units = [
        # On 31.2 m north main block (along [-38..139], left [-164..-97])
        (-146.0, -118.0, 31.0, 35.6, -10.0, 38.0),
        (-144.0, -120.0, 31.0, 34.4, 58.0, 108.0),
        # On 25.0 m central raised block (along [-122..-38], left [-133..-91])
        (-124.0, -102.0, 24.8, 28.4, -105.0, -56.0),
        # On 17.75 m south wing (along [-301..-38], left [-144..-55])
        (-116.0, -86.0, 17.5, 20.6, -245.0, -175.0),
        (-114.0, -90.0, 17.5, 20.2, -160.0, -128.0),
    ]
    for x0, x1, y0, y1, z0, z1 in rooftop_units:
        box(bm_spandrel, x0, x1, y0, y1, z0, z1)
        box(bm_roof, x0 + 0.2, x1 - 0.2, y1, y1 + 0.18, z0 + 0.2, z1 - 0.2)
        # Louvered horizontal intake strips along sides
        for ly in (y0 + 1.0, y0 + 2.1):
            if ly + 0.4 < y1:
                box(bm_mullion, x0 - 0.08, x1 + 0.08, ly, ly + 0.35, z0 + 1.0, z1 - 1.0)

    # Paint vertex color on concrete_arch to match boston_south.py heroConcreteMat contract
    paint_bmesh_color(bm_conc, (0.91, 0.92, 0.94, 1.0))
    tree = mats['concrete_arch'].node_tree
    vcol = tree.nodes.new('ShaderNodeVertexColor')
    tree.links.new(vcol.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])

    for name, mesh, mat_key in [
        ('USPS_Concrete_Plinth', bm_conc, 'concrete_arch'),
        ('USPS_Metal_Panels', bm_panel, 'usps_panel_light'),
        ('USPS_Spandrel_Trim', bm_spandrel, 'usps_panel_spandrel'),
        ('USPS_Ribbon_Glazing', bm_glass, 'usps_glazing'),
        ('USPS_Mullions_Docks', bm_mullion, 'usps_mullion'),
        ('USPS_Roof_Membrane', bm_roof, 'roof_slate'),
    ]:
        finish_bm_mesh(name, mesh, mats[mat_key], root, uv_scale=1.0)

    export_glb(str(out_path), merge_by_material=False)


def build_new_haven_rail_shop(out_path: Path):
    """New Haven Rail Yard Maintenance & Component Change-Out Facility (relation/18990144, 12,088 m2).

    Modern CTDOT / Metro-North industrial rail maintenance shop across the New Haven yard:
    concrete plinth, ribbed steel industrial siding, horizontal clerestory glazing ribbons,
    stepped high-bay maintenance roof monitors, and yard-facing roll-up train bay doors.
    """
    reset_scene()
    root = make_group('NewHaven_Rail_Shop')

    osm = json.loads((ROOT / 'docs/landscape/stations/osm/new-haven-union.json').read_text())
    shop = next(b for b in osm['buildings'] if b['id'] == 'relation/18990144')
    outer = dedup_ring([(float(a), float(l)) for a, l in shop['local'][0]])

    mats = get_station_materials()
    mats['nh_shop_siding'] = make_pbr_material('nh_shop_siding', '#a7adb3', roughness=0.62, metallic=0.25)
    mats['nh_shop_trim'] = make_pbr_material('nh_shop_trim', '#5d656d', roughness=0.58, metallic=0.32)
    mats['nh_shop_glass'] = make_pbr_material('nh_shop_glass', '#304754', roughness=0.22, metallic=0.26)
    mats['nh_shop_roof'] = make_pbr_material('nh_shop_roof', '#6f7479', roughness=0.76, metallic=0.18)

    bm_conc = bmesh.new()
    bm_siding = bmesh.new()
    bm_trim = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()

    eave_y = 11.2
    plinth_y = 2.6
    add_cap_poly(bm_roof, [outer], eave_y - 0.15, face_up=True)

    area = ring_area_2d(outer)
    n = len(outer)
    for i in range(n):
        a0, l0 = outer[i]
        a1, l1 = outer[(i + 1) % n]
        seg = math.hypot(a1 - a0, l1 - l0)
        if seg < 0.2:
            continue
        da, dl = (a1 - a0) / seg, (l1 - l0) / seg
        sgn = 1.0 if area > 0 else -1.0
        out_a, out_l = sgn * dl, sgn * (-da)

        add_wall_quad(bm_conc, l0, a0, l1, a1, -1.6, plinth_y, out_l, out_a)
        add_wall_quad(bm_siding, l0, a0, l1, a1, plinth_y, eave_y, out_l, out_a)
        add_facade_strip(bm_trim, l0, a0, l1, a1, eave_y - 0.55, eave_y + 0.35, out_l, out_a, -0.25, 0.24)
        add_facade_strip(bm_trim, l0, a0, l1, a1, plinth_y - 0.18, plinth_y + 0.14, out_l, out_a, 0.0, 0.18)

        if seg >= 8.0:
            # Upper clerestory translucent/glass ribbon along long shop walls
            add_facade_strip(bm_glass, l0 + dl * 1.2, a0 + da * 1.2, l1 - dl * 1.2, a1 - da * 1.2,
                             7.8, 9.8, out_l, out_a, 0.02, 0.14)
            n_bays = max(1, round(seg / 8.5))
            for k in range(n_bays + 1):
                t = k / n_bays
                pa, pl = a0 + (a1 - a0) * t, l0 + (l1 - l0) * t
                add_facade_strip(bm_trim, pl - dl * 0.16, pa - da * 0.16, pl + dl * 0.16, pa + da * 0.16,
                                 -0.4, eave_y + 0.1, out_l, out_a, 0.0, 0.22)
            # Roll-up railcar service doors on track-facing ends (normals pointing roughly along +/-Z)
            if abs(out_a) > 0.75 and seg >= 16.0:
                n_doors = max(1, round(seg / 9.0))
                for k in range(n_doors):
                    t0, t1 = (k + 0.22) / n_doors, (k + 0.78) / n_doors
                    da0, dl0 = a0 + (a1 - a0) * t0, l0 + (l1 - l0) * t0
                    da1, dl1 = a0 + (a1 - a0) * t1, l0 + (l1 - l0) * t1
                    add_facade_strip(bm_trim, dl0, da0, dl1, da1, -0.2, 5.6, out_l, out_a, 0.02, 0.20)

    # Raised high-bay clerestory roof monitors running lengthwise over the maintenance shop
    for x0, x1, z0, z1 in [
        (-242.0, -220.0, 92.0, 210.0),
        (-268.0, -248.0, 140.0, 218.0),
    ]:
        box(bm_siding, x0, x1, eave_y - 0.2, eave_y + 3.4, z0, z1)
        box(bm_roof, x0 - 0.2, x1 + 0.2, eave_y + 3.4, eave_y + 3.7, z0 - 0.2, z1 + 0.2)
        # Side clerestory glass ribbons on the high-bay monitors
        box(bm_glass, x0 - 0.08, x1 + 0.08, eave_y + 1.2, eave_y + 2.8, z0 + 2.5, z1 - 2.5)

    # Tight centroid exclusion for New Haven kit.a[29] (centroid along=146.6, left=-245.7)
    for i, (x, z) in enumerate(((-265.0, 125.0), (-265.0, 170.0), (-225.0, 170.0), (-225.0, 125.0))):
        make_socket(f'socket_exclude_nhshop_{i}', (x, 0.0, z), parent=root)

    paint_bmesh_color(bm_conc, (0.88, 0.89, 0.90, 1.0))
    tree = mats['concrete_arch'].node_tree
    vcol = tree.nodes.new('ShaderNodeVertexColor')
    tree.links.new(vcol.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])

    for name, mesh, mat_key in [
        ('NHShop_Plinth', bm_conc, 'concrete_arch'),
        ('NHShop_Siding', bm_siding, 'nh_shop_siding'),
        ('NHShop_Trim', bm_trim, 'nh_shop_trim'),
        ('NHShop_Glass', bm_glass, 'nh_shop_glass'),
        ('NHShop_Roof', bm_roof, 'nh_shop_roof'),
    ]:
        finish_bm_mesh(name, mesh, mats[mat_key], root, uv_scale=1.0)

    export_glb(str(out_path), merge_by_material=False)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out_dir = Path(argv[0]) if argv else ROOT / '.cache/station-landmarks'
    out_dir.mkdir(parents=True, exist_ok=True)
    only = set(argv[1:]) if len(argv) > 1 else {'providence', 'boston-south', 'new-haven-union'}
    if 'providence' in only:
        build_providence_mall(out_dir / 'providence.raw.glb')
    if 'boston-south' in only:
        build_boston_postal_annex(out_dir / 'boston-south.raw.glb')
    if 'new-haven-union' in only:
        build_new_haven_rail_shop(out_dir / 'new-haven-union.raw.glb')
    print('[nec_station_landmarks] exported raw GLBs ->', out_dir, sorted(only))


if __name__ == '__main__':
    main()
