"""Dedicated per-leg Kennebec Valley -> Appalachian Pass -> Moose River / Jackman landmarks (`waterville-me-jackman-me`).

Generates 12 sculpted Blender 5.3 + Meshopt GLBs directly into `src/generated/lines/waterville-me-jackman-me/landmarks/`:
  1. shawmut-kennebec-bridge.glb         -- 220 m riveted steel Warren through-truss & plate-girder bridge over the Kennebec River (km 9.31)
  2. skowhegan-lumber-mill.glb           -- Kennebec Valley historic sawmill complex: timber sawshed, sawdust cyclone, kiln stacks & lumber decks (km 27.51)
  3. madison-kennebec-mill-bridge.glb    -- Riverside brick-and-timber paper/lumber mill complex & granite mill race beside the Kennebec (km 35.50)
  4. solon-slate-granite-quarry.glb      -- Northern Maine granite & slate quarry: stepped rock benches, timber derrick crane & stone crusher house (km 49.50)
  5. bingham-logging-yard.glb            -- Active Kennebec Valley logging reload yard: stacked spruce log decks, overhead gantry & scale house (km 64.00)
  6. wyman-dam-hydro-powerhouse.glb      -- Granite & concrete hydroelectric powerhouse, penstock gallery & spillway piers beside Wyman Lake (km 72.50)
  7. the-forks-kennebec-trestle.glb      -- 220 m tall multi-tower steel deck-truss trestle spanning the Kennebec / Dead River gorge (km 100.61)
  8. appalachian-pass-south-portal.glb   -- Monumental dressed Maine granite mountain tunnel portal, voussoir arch, wing walls & granite rock face (km 109.00)
  9. appalachian-pass-north-portal.glb   -- North Appalachian granite tunnel portal emerging into Moose River highlands with fractured cliff ledges (km 127.50)
 10. appalachian-pass-snow-shed.glb      -- 140 m heavy timber-crib & Monson-slate mountain snow shed gallery with avalanche deflector ribs (km 127.92)
 11. moose-river-appalachian-viaduct.glb -- 260 m high-altitude multi-tower steel deck-truss viaduct spanning the Moose River / Parlin gorge (km 130.23)
 12. jackman-logging-camp-cabins.glb     -- Northern Maine Appalachian timber cabins, woodshed & stacked pulpwood/spruce log yard near Wood Pond (km 145.20)

Every mesh carries metric box-projected UVs (`UVMap`) and named materials matching the 6 lazy 2K UASTC KTX2 PBR families:
  - `maine_granite_ashlar`
  - `weathered_bridge_steel`
  - `cedar_lumber_clapboard`
  - `stacked_spruce_logs`
  - `slate_shingle_roof`
  - `granite_cliff_lichen`
  - `warm_window_glow` (emissive interior windows on mills, powerhouses, cabins)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (northbound Waterville -> Appalachian Pass -> Jackman)
  +X = left of rail (+flatLeft)
  -X = right of rail (-flatLeft; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; girder tops <= -1.05 m, steel floor below the track bed, strictly clearing Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58]!)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def apply_metric_box_uv(bm, scale=0.25):
    """Assign clean world-space triplanar/box-projected UVs to every face so 2K KTX2 PBR textures never stretch."""
    bm.normal_update()
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ay >= ax and ay >= az:
                u, v = co.x * scale, co.z * scale
            elif ax >= ay and ax >= az:
                u, v = co.z * scale, co.y * scale
            else:
                u, v = co.x * scale, co.y * scale
            loop[uv_layer].uv = (u, v)


def add_cylinder(bm, cx, cy, cz, r0, r1, length, axis="y", segs=12):
    """Add a closed tapered cylinder along x, y, or z."""
    ring0, ring1 = [], []
    for i in range(segs):
        a = 2.0 * math.pi * i / segs
        ca, sa = math.cos(a), math.sin(a)
        if axis == "y":
            p0 = (cx + r0 * ca, cy, cz + r0 * sa)
            p1 = (cx + r1 * ca, cy + length, cz + r1 * sa)
        elif axis == "z":
            p0 = (cx + r0 * ca, cy + r0 * sa, cz)
            p1 = (cx + r1 * ca, cy + r1 * sa, cz + length)
        else:
            p0 = (cx, cy + r0 * ca, cz + r0 * sa)
            p1 = (cx + length, cy + r1 * ca, cz + r1 * sa)
        ring0.append(bm.verts.new(p0))
        ring1.append(bm.verts.new(p1))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_pitched_roof(bm_roof, bm_wall, x0, x1, z0, z1, y_eave, y_ridge, ridge_axis="z", overhang=0.6, thick=0.22):
    """Pitched gable roof with solid thickness and gable end walls."""
    if ridge_axis == "z":
        xm = 0.5 * (x0 + x1)
        rx0, rx1, rz0, rz1 = x0 - overhang, x1 + overhang, z0 - overhang, z1 + overhang
        for xa, xb, ya, yb in ((rx0, xm, y_eave, y_ridge), (xm, rx1, y_ridge, y_eave)):
            p = [
                (xa, ya, rz0), (xb, yb, rz0), (xb, yb, rz1), (xa, ya, rz1),
                (xa, ya - thick, rz0), (xb, yb - thick, rz0), (xb, yb - thick, rz1), (xa, ya - thick, rz1),
            ]
            v = [bm_roof.verts.new(pt) for pt in p]
            bm_roof.faces.new((v[0], v[1], v[2], v[3]))
            bm_roof.faces.new((v[7], v[6], v[5], v[4]))
            bm_roof.faces.new((v[0], v[4], v[5], v[1]))
            bm_roof.faces.new((v[2], v[6], v[7], v[3]))
            bm_roof.faces.new((v[0], v[3], v[7], v[4]))
            bm_roof.faces.new((v[1], v[5], v[6], v[2]))
        for zf, rev in ((z0, False), (z1, True)):
            g0 = bm_wall.verts.new((x0, y_eave - 0.05, zf))
            g1 = bm_wall.verts.new((x1, y_eave - 0.05, zf))
            g2 = bm_wall.verts.new((xm, y_ridge - 0.12, zf))
            bm_wall.faces.new((g0, g2, g1) if rev else (g0, g1, g2))
    else:
        zm = 0.5 * (z0 + z1)
        rx0, rx1, rz0, rz1 = x0 - overhang, x1 + overhang, z0 - overhang, z1 + overhang
        for za, zb, ya, yb in ((rz0, zm, y_eave, y_ridge), (zm, rz1, y_ridge, y_eave)):
            p = [
                (rx0, ya, za), (rx1, ya, za), (rx1, yb, zb), (rx0, yb, zb),
                (rx0, ya - thick, za), (rx1, ya - thick, za), (rx1, yb - thick, zb), (rx0, yb - thick, zb),
            ]
            v = [bm_roof.verts.new(pt) for pt in p]
            bm_roof.faces.new((v[0], v[1], v[2], v[3]))
            bm_roof.faces.new((v[7], v[6], v[5], v[4]))
            bm_roof.faces.new((v[0], v[4], v[5], v[1]))
            bm_roof.faces.new((v[2], v[6], v[7], v[3]))
            bm_roof.faces.new((v[0], v[3], v[7], v[4]))
            bm_roof.faces.new((v[1], v[5], v[6], v[2]))
        for xf, rev in ((x0, False), (x1, True)):
            g0 = bm_wall.verts.new((xf, y_eave - 0.05, z0))
            g1 = bm_wall.verts.new((xf, y_eave - 0.05, z1))
            g2 = bm_wall.verts.new((xf, y_ridge - 0.12, zm))
            bm_wall.faces.new((g0, g1, g2) if rev else (g0, g2, g1))


def add_rock_crag(bm, cx, cy, cz, rx, ry, rz, seed=1):
    """Sculpted faceted Appalachian granite crag / rock outcrop ledge."""
    rings = 5
    segs = 10
    grid = []
    for j in range(rings):
        t = j / (rings - 1)
        y = cy + t * ry
        r_scale = (1.0 - 0.65 * (t ** 1.45)) * (1.0 + 0.14 * math.sin(t * 4.5 + seed))
        ring = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            wobble = 1.0 + 0.22 * math.sin(a * 3.0 + seed * 1.7 + j * 0.9) + 0.12 * math.cos(a * 5.0 - seed)
            px = cx + rx * r_scale * wobble * math.cos(a)
            pz = cz + rz * r_scale * wobble * math.sin(a)
            ring.append(bm.verts.new((px, y, pz)))
        grid.append(ring)
    for j in range(rings - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((grid[j][i], grid[j][ni], grid[j + 1][ni], grid[j + 1][i]))
    bm.faces.new(tuple(reversed(grid[0])))
    bm.faces.new(tuple(grid[-1]))


def make_leg_materials():
    return {
        "maine_granite_ashlar": make_pbr_material("maine_granite_ashlar", "#9e9a94", roughness=0.86, metallic=0.0),
        "weathered_bridge_steel": make_pbr_material("weathered_bridge_steel", "#5c646d", roughness=0.58, metallic=0.55),
        "cedar_lumber_clapboard": make_pbr_material("cedar_lumber_clapboard", "#9c826a", roughness=0.82, metallic=0.0),
        "stacked_spruce_logs": make_pbr_material("stacked_spruce_logs", "#967858", roughness=0.84, metallic=0.0),
        "slate_shingle_roof": make_pbr_material("slate_shingle_roof", "#545e68", roughness=0.72, metallic=0.05),
        "granite_cliff_lichen": make_pbr_material("granite_cliff_lichen", "#7b7d76", roughness=0.90, metallic=0.0),
        "kineo_red_mill_brick": make_pbr_material("kineo_red_mill_brick", "#944d3e", roughness=0.85, metallic=0.0),
        "hydro_weathered_concrete": make_pbr_material("hydro_weathered_concrete", "#9a9890", roughness=0.88, metallic=0.0),
        "warm_window_glow": make_pbr_material("warm_window_glow", "#facc7a", roughness=0.18, metallic=0.10, emissive_hex="#ffc261", emission_strength=1.35),
    }


def emit_landmark(out_dir: Path, name: str, meshes: list[tuple[str, object, str, float]], _unused=None):
    """Finalize UV-mapped bmeshes and export raw GLB."""
    mats = make_leg_materials()
    root = make_group(name)
    for mesh_name, bm, mat_key, uv_scale in meshes:
        if len(bm.verts) == 0:
            bm.free()
            continue
        apply_metric_box_uv(bm, scale=uv_scale)
        finish_bm_mesh(mesh_name, bm, mats[mat_key], root, uv_mode="keep")
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


# ── Shared bridge / trestle helpers (double-track clear: Track 1 x=0, Track 2 x=-4.20) ──
# Strictly clear envelopes: Track 1 [-1.62..+1.62], Track 2 [-5.82..-2.58], y in [0.05..5.80]
X_LEFT_CLEAR = 2.65
X_RIGHT_CLEAR = -6.85


def add_granite_cutwater_pier(bm_stone, z_center, depth=24.0, cap_y=-2.60, half_z=1.75):
    box(bm_stone, X_RIGHT_CLEAR - 1.6, X_LEFT_CLEAR + 1.6, -depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_stone, X_RIGHT_CLEAR - 2.1, X_LEFT_CLEAR + 2.1, cap_y - 0.65, cap_y + 0.15, z_center - half_z - 0.35, z_center + half_z + 0.35)
    for cx in (X_LEFT_CLEAR + 1.6, X_RIGHT_CLEAR - 1.6):
        add_cylinder(bm_stone, cx, -depth, z_center, half_z * 0.96, half_z * 0.80, depth + cap_y - 0.55, axis="y", segs=10)


def add_granite_abutment(bm_stone, z_face, direction, depth=20.0, len_z=7.5):
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_stone, X_RIGHT_CLEAR - 2.8, X_LEFT_CLEAR + 2.8, -depth, -1.08, za, zb)
    # Wing parapet walls outside track gauge
    box(bm_stone, X_RIGHT_CLEAR - 3.2, X_RIGHT_CLEAR - 0.8, -depth, 1.35, za, zb)
    box(bm_stone, X_LEFT_CLEAR + 0.8, X_LEFT_CLEAR + 3.2, -depth, 1.35, za, zb)


def add_bridge_floor(bm_steel, za, zb, base):
    # Carry the ballast tray to BRIDGE_BED_Y. Short sections follow the
    # longitudinal grade rather than cutting a chord between abutments.
    bays = math.ceil((zb - za) / 4)
    step = (zb - za) / bays
    for i in range(bays):
        z = za + step * i
        box(bm_steel, X_RIGHT_CLEAR, X_LEFT_CLEAR, base, -.32, z, z + step)


def add_deck_truss_bay(bm_steel, za, zb, y_top=-1.10, y_bot=-6.80, panels=6):
    """Deep riveted steel deck-truss span strictly below railhead (y <= -1.10 m)."""
    span = zb - za
    dz = span / panels
    add_bridge_floor(bm_steel, za, zb, y_top - .04)
    for gx in (X_LEFT_CLEAR - 0.8, X_LEFT_CLEAR - 3.2, X_RIGHT_CLEAR + 3.2, X_RIGHT_CLEAR + 0.8):
        box(bm_steel, gx - 0.24, gx + 0.24, y_top - 0.36, y_top, za, zb)
        box(bm_steel, gx - 0.24, gx + 0.24, y_bot, y_bot + 0.36, za + dz * 0.5, zb - dz * 0.5)
        for i in range(panels + 1):
            zp = za + i * dz
            box(bm_steel, gx - 0.16, gx + 0.16, y_bot, y_top, zp - 0.16, zp + 0.16)
        for i in range(panels):
            z0, z1 = za + i * dz, za + (i + 1) * dz
            if i % 2 == 0:
                add_beam_between(bm_steel, (gx, y_top - 0.15, z0), (gx, y_bot + 0.15, z1), 0.22, 0.24)
            else:
                add_beam_between(bm_steel, (gx, y_bot + 0.15, z0), (gx, y_top - 0.15, z1), 0.22, 0.24)
    # Lateral floorbeams & walkway safety rails strictly outside track gauge
    for i in range(panels + 1):
        zp = za + i * dz
        box(bm_steel, X_RIGHT_CLEAR - 0.3, X_LEFT_CLEAR + 0.3, y_top - 0.45, y_top - 0.05, zp - 0.16, zp + 0.16)
        box(bm_steel, X_RIGHT_CLEAR + 0.6, X_LEFT_CLEAR - 0.6, y_bot + 0.05, y_bot + 0.35, zp - 0.14, zp + 0.14)
    # Carry each inspection walk back to the outer longitudinal girder.
    # Seat the post shoes on the walk, with a bracket under every shoe.
    for edge, side in ((X_LEFT_CLEAR, 1), (X_RIGHT_CLEAR, -1)):
        x = edge + side * .28
        inner = edge - side * .8
        x0, x1 = sorted((inner, x + side * .14))
        walk = y_top + .18
        box(bm_steel, x0, x1, y_top - .08, walk, za, zb)
        for height in (.54, 1.08):
            box(bm_steel, x - .045, x + .045, walk + height - .04, walk + height + .04, za, zb)
        bays = math.ceil(span / 3.0)
        for i in range(bays + 1):
            z = za + .18 + (span - .36) * i / bays
            box(bm_steel, x0, x1, y_top - .32, y_top, z - .07, z + .07)
            box(bm_steel, x - .12, x + .12, walk - .02, walk + .065, z - .12, z + .12)
            box(bm_steel, x - .05, x + .05, walk, walk + 1.08, z - .05, z + .05)


def add_steel_trestle_tower(bm_steel, bm_stone, z_center, y_top=-6.70, y_bot=-34.0, half_z=5.5):
    """Battered 4-leg riveted steel viaduct tower resting on Maine granite masonry pedestals."""
    top_x_l, top_x_r = X_LEFT_CLEAR - 0.6, X_RIGHT_CLEAR + 0.6
    bot_x_l, bot_x_r = X_LEFT_CLEAR + 3.6, X_RIGHT_CLEAR - 3.6
    levels = 4
    ys = [y_top + (y_bot - y_top) * (k / levels) for k in range(levels + 1)]
    def leg_x(is_left, y):
        t = (y_top - y) / max(1.0, y_top - y_bot)
        return (top_x_l + (bot_x_l - top_x_l) * t) if is_left else (top_x_r + (bot_x_r - top_x_r) * t)
    for zs in (z_center - half_z, z_center + half_z):
        add_beam_between(bm_steel, (top_x_l, y_top, zs), (bot_x_l, y_bot, zs), 0.46, 0.46)
        add_beam_between(bm_steel, (top_x_r, y_top, zs), (bot_x_r, y_bot, zs), 0.46, 0.46)
        # X-bracing across tower face
        for k in range(levels):
            ya, yb = ys[k], ys[k + 1]
            xla, xra = leg_x(True, ya), leg_x(False, ya)
            xlb, xrb = leg_x(True, yb), leg_x(False, yb)
            add_beam_between(bm_steel, (xla, ya, zs), (xra, ya, zs), 0.28, 0.28)
            add_beam_between(bm_steel, (xla, ya, zs), (xrb, yb, zs), 0.20, 0.20)
            add_beam_between(bm_steel, (xra, ya, zs), (xlb, yb, zs), 0.20, 0.20)
        # Granite pedestal footings plunging deep into valley floor
        box(bm_stone, bot_x_l - 1.4, bot_x_l + 1.4, y_bot - 12.0, y_bot + 1.8, zs - 1.4, zs + 1.4)
        box(bm_stone, bot_x_r - 1.4, bot_x_r + 1.4, y_bot - 12.0, y_bot + 1.8, zs - 1.4, zs + 1.4)
    # Longitudinal tower bracing along Z
    for is_left in (True, False):
        for k in range(levels):
            ya, yb = ys[k], ys[k + 1]
            xa, xb = leg_x(is_left, ya), leg_x(is_left, yb)
            z0, z1 = z_center - half_z, z_center + half_z
            add_beam_between(bm_steel, (xa, ya, z0), (xa, ya, z1), 0.26, 0.26)
            add_beam_between(bm_steel, (xa, ya, z0), (xb, yb, z1), 0.18, 0.18)
            add_beam_between(bm_steel, (xa, ya, z1), (xb, yb, z0), 0.18, 0.18)


def add_warren_through_truss(bm_steel, za, zb, panels=7, y_bot=-1.20, y_top=7.40):
    """Riveted Warren through-truss clearing Track 1 & Track 2 (overhead y >= 7.05 m!)."""
    span = zb - za
    dz = span / panels
    add_bridge_floor(bm_steel, za, zb, y_bot)
    xl, xr = X_LEFT_CLEAR + 0.40, X_RIGHT_CLEAR - 0.40
    for xs in (xl, xr):
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot - 0.22, y_bot + 0.22, za, zb)
        box(bm_steel, xs - 0.26, xs + 0.26, y_top - 0.22, y_top + 0.22, za + dz, zb - dz)
        add_beam_between(bm_steel, (xs, y_bot, za), (xs, y_top, za + dz), 0.36, 0.40)
        add_beam_between(bm_steel, (xs, y_top, zb - dz), (xs, y_bot, zb), 0.36, 0.40)
        for i in range(1, panels):
            zp = za + i * dz
            box(bm_steel, xs - 0.16, xs + 0.16, y_bot, y_top, zp - 0.16, zp + 0.16)
        for i in range(1, panels - 1):
            z0, z1 = za + i * dz, za + (i + 1) * dz
            if i % 2 == 1:
                add_beam_between(bm_steel, (xs, y_top, z0), (xs, y_bot, z1), 0.24, 0.26)
            else:
                add_beam_between(bm_steel, (xs, y_bot, z0), (xs, y_top, z1), 0.24, 0.26)
    # Bearing seats close the gap between bottom chord and granite cap.
    for z in (za + .6, zb - .6):
        box(bm_steel, xr - .32, xl + .32, -1.83, y_bot - .14, z - .53, z + .53)
        for x in (xr, xl):
            box(bm_steel, x - .48, x + .48, -2.28, -1.81, z - .47, z + .47)
    for i in range(1, panels):
        zp = za + i * dz
        box(bm_steel, xr, xl, y_top - 0.28, y_top + 0.22, zp - 0.18, zp + 0.18)
        box(bm_steel, xr - 0.1, xl + 0.1, y_bot - 0.45, y_bot + 0.05, zp - 0.18, zp + 0.18)
        if i < panels - 1:
            z1 = za + (i + 1) * dz
            add_beam_between(bm_steel, (xl, y_top, zp), (xr, y_top, z1), 0.15, 0.15)
            add_beam_between(bm_steel, (xr, y_top, zp), (xl, y_top, z1), 0.15, 0.15)


# ═══════════════════════════════════════════════════════════════════════════════
# 12 DEDICATED NORTHERN MAINE LANDMARK GENERATORS
# ═══════════════════════════════════════════════════════════════════════════════

def build_shawmut_kennebec_bridge(out_dir: Path, mats: dict):
    reset_scene()
    bm_steel, bm_stone = bmesh.new(), bmesh.new()
    add_granite_abutment(bm_stone, -110.0, -1, depth=18.0)
    add_granite_abutment(bm_stone, 110.0, 1, depth=18.0)
    for zp in (-66.0, 0.0, 66.0):
        add_granite_cutwater_pier(bm_stone, zp, depth=22.0, cap_y=-2.40)
    # Approach plate girders + twin Warren through-truss channel spans
    add_deck_truss_bay(bm_steel, -110.0, -66.0, y_top=-1.08, y_bot=-3.40, panels=4)
    add_warren_through_truss(bm_steel, -66.0, 0.0, panels=6)
    add_warren_through_truss(bm_steel, 0.0, 66.0, panels=6)
    add_deck_truss_bay(bm_steel, 66.0, 110.0, y_top=-1.08, y_bot=-3.40, panels=4)
    emit_landmark(out_dir, "shawmut-kennebec-bridge", [
        ("bridge_steel", bm_steel, "weathered_bridge_steel", 0.22),
        ("bridge_granite", bm_stone, "maine_granite_ashlar", 0.18),
    ], mats)


def build_skowhegan_lumber_mill(out_dir: Path, mats: dict):
    reset_scene()
    bm_wood, bm_roof, bm_stone, bm_steel, bm_logs, bm_win = [bmesh.new() for _ in range(6)]
    # Granite mill plinth plunging -6 m for slope grounding
    box(bm_stone, -26.0, 26.0, -6.0, 1.1, -34.0, 34.0)
    # Main two-story cedar timber sawshed (x in [-16..+12], z in [-24..+18])
    box(bm_wood, -16.0, 12.0, 1.0, 11.2, -24.0, 18.0)
    add_pitched_roof(bm_roof, bm_wood, -16.0, 12.0, -24.0, 18.0, 11.2, 16.5, ridge_axis="z", overhang=1.1)
    # Monitor clerestory cupola along sawshed ridge
    box(bm_wood, -4.5, 0.5, 14.5, 18.2, -16.0, 10.0)
    add_pitched_roof(bm_roof, bm_wood, -4.5, 0.5, -16.0, 10.0, 18.2, 19.8, ridge_axis="z", overhang=0.5)
    for wz in range(-20, 16, 5):
        box(bm_win, -16.1, -15.85, 3.2, 5.4, wz - 1.1, wz + 1.1)
        box(bm_win, 11.85, 12.1, 3.2, 5.4, wz - 1.1, wz + 1.1)
        box(bm_win, -16.1, -15.85, 7.2, 9.2, wz - 1.0, wz + 1.0)
        box(bm_win, 11.85, 12.1, 7.2, 9.2, wz - 1.0, wz + 1.0)
    # Planing wing + covered rail loading shed
    box(bm_wood, 12.0, 22.0, 1.0, 7.2, -18.0, 14.0)
    add_pitched_roof(bm_roof, bm_wood, 12.0, 22.0, -18.0, 14.0, 7.2, 9.8, ridge_axis="z", overhang=0.8)
    # Steel sawdust cyclone collector tower & twin boiler smokestacks
    add_cylinder(bm_steel, -19.5, 1.0, 14.0, 2.8, 2.8, 12.0, axis="y", segs=14)
    add_cylinder(bm_steel, -19.5, 13.0, 14.0, 2.8, 1.0, 4.5, axis="y", segs=14)
    add_cylinder(bm_steel, -18.0, 1.0, -14.0, 1.25, 0.95, 24.0, axis="y", segs=12)
    add_cylinder(bm_steel, -18.0, 1.0, -9.5, 1.10, 0.85, 21.0, axis="y", segs=12)
    add_beam_between(bm_steel, (-16.0, 11.0, 12.0), (-19.5, 14.5, 14.0), 0.7, 0.7)
    # Stacked spruce lumber & log piles at south & north ends of yard
    for lz in (-31.0, -27.5, 22.5, 26.5, 30.5):
        box(bm_logs, -18.0, 14.0, 1.0, 5.2, lz - 1.35, lz + 1.35)
    emit_landmark(out_dir, "skowhegan-lumber-mill", [
        ("mill_timber", bm_wood, "cedar_lumber_clapboard", 0.25),
        ("mill_roof", bm_roof, "slate_shingle_roof", 0.28),
        ("mill_granite", bm_stone, "maine_granite_ashlar", 0.20),
        ("mill_steel", bm_steel, "weathered_bridge_steel", 0.25),
        ("mill_logs", bm_logs, "stacked_spruce_logs", 0.35),
        ("mill_windows", bm_win, "warm_window_glow", 0.50),
    ], mats)


def build_madison_kennebec_mill(out_dir: Path, mats: dict):
    reset_scene()
    bm_stone, bm_wood, bm_roof, bm_steel, bm_logs, bm_win = [bmesh.new() for _ in range(6)]
    # Massive granite river retaining wall & millrace arches
    box(bm_stone, -24.0, 24.0, -8.0, 3.2, -32.0, 32.0)
    # Historic granite & timber pulp/paper mill hall
    box(bm_stone, -18.0, 14.0, 3.0, 13.5, -24.0, 16.0)
    add_pitched_roof(bm_roof, bm_stone, -18.0, 14.0, -24.0, 16.0, 13.5, 18.8, ridge_axis="z", overhang=0.9)
    # Timber wood-room annex & pulpwood conveyor trestle
    box(bm_wood, -14.0, 10.0, 3.0, 10.0, 16.0, 29.0)
    add_pitched_roof(bm_roof, bm_wood, -14.0, 10.0, 16.0, 29.0, 10.0, 13.5, ridge_axis="z", overhang=0.7)
    add_beam_between(bm_steel, (14.0, 10.0, 20.0), (23.0, 3.5, 28.0), 1.4, 1.4)
    # Tall brick/granite mill chimney stack + steel water tank on trestle legs
    add_cylinder(bm_stone, -20.5, 3.0, -18.0, 1.8, 1.2, 28.0, axis="y", segs=12)
    add_cylinder(bm_steel, 18.5, 12.0, -14.0, 2.8, 2.8, 6.2, axis="y", segs=14)
    add_cylinder(bm_roof, 18.5, 18.2, -14.0, 3.0, 0.2, 2.4, axis="y", segs=14)
    for ox, oz in ((-1.8, -1.8), (1.8, -1.8), (-1.8, 1.8), (1.8, 1.8)):
        add_beam_between(bm_steel, (18.5 + ox * 1.2, 3.0, -14.0 + oz * 1.2), (18.5 + ox, 12.2, -14.0 + oz), 0.25, 0.25)
    # Glowing factory mill windows
    for wz in range(-20, 14, 4):
        for wy in (5.0, 9.2):
            box(bm_win, -18.12, -17.85, wy, wy + 2.4, wz - 0.9, wz + 0.9)
            box(bm_win, 13.85, 14.12, wy, wy + 2.4, wz - 0.9, wz + 0.9)
    # Stacked pulpwood cord decks
    for lz in (-29.5, -26.5):
        box(bm_logs, -16.0, 16.0, 3.0, 6.8, lz - 1.2, lz + 1.2)
    emit_landmark(out_dir, "madison-kennebec-mill-bridge", [
        ("mill_brick_hall", bm_stone, "kineo_red_mill_brick", 0.24),
        ("mill_timber", bm_wood, "cedar_lumber_clapboard", 0.25),
        ("mill_roof", bm_roof, "slate_shingle_roof", 0.28),
        ("mill_steel", bm_steel, "weathered_bridge_steel", 0.25),
        ("mill_logs", bm_logs, "stacked_spruce_logs", 0.35),
        ("mill_windows", bm_win, "warm_window_glow", 0.50),
    ])


def build_solon_slate_granite_quarry(out_dir: Path, mats: dict):
    reset_scene()
    bm_cliff, bm_stone, bm_wood, bm_roof, bm_steel = [bmesh.new() for _ in range(5)]
    # Stepped northern Maine granite/slate quarry benches carved into hillside
    box(bm_cliff, -32.0, 28.0, -6.0, 1.5, -34.0, 34.0)
    box(bm_cliff, -32.0, 8.0, 1.5, 6.5, -30.0, 30.0)
    box(bm_cliff, -32.0, -6.0, 6.5, 12.5, -26.0, 26.0)
    box(bm_cliff, -32.0, -18.0, 12.5, 19.0, -22.0, 22.0)
    # Sculpted granite crags flanking quarry rim
    for i, (cx, cy, cz, rx, ry, rz) in enumerate([
        (-24.0, 17.0, -24.0, 9.0, 10.0, 9.0),
        (-25.0, 17.5, 0.0, 10.0, 12.0, 11.0),
        (-23.0, 16.5, 22.0, 9.0, 10.5, 9.5),
    ]):
        add_rock_crag(bm_cliff, cx, cy, cz, rx, ry, rz, seed=10 + i)
    # Quarried ashlar granite block stacks waiting on rail siding bench
    for idx, bz in enumerate((-18.0, -12.0, -6.0, 14.0, 20.0)):
        box(bm_stone, 12.0, 22.0, 1.5, 4.6 + (idx % 2) * 1.1, bz - 2.2, bz + 2.2)
    # Stone crusher headhouse & slate-splitting shed
    box(bm_wood, 6.0, 20.0, 1.5, 11.5, -2.0, 10.0)
    add_pitched_roof(bm_roof, bm_wood, 6.0, 20.0, -2.0, 10.0, 11.5, 15.2, ridge_axis="x", overhang=0.7)
    # Tall stiff-leg timber & steel quarry derrick crane hoisting granite blocks
    add_cylinder(bm_steel, 4.0, 1.5, -14.0, 0.55, 0.40, 24.0, axis="y", segs=10)
    add_beam_between(bm_steel, (4.0, 24.5, -14.0), (-8.0, 6.5, -22.0), 0.35, 0.35)
    add_beam_between(bm_steel, (4.0, 24.5, -14.0), (-8.0, 6.5, -6.0), 0.35, 0.35)
    add_beam_between(bm_steel, (4.0, 3.0, -14.0), (19.0, 18.5, -12.0), 0.38, 0.38)
    add_beam_between(bm_steel, (4.0, 24.0, -14.0), (19.0, 18.5, -12.0), 0.14, 0.14)
    emit_landmark(out_dir, "solon-slate-granite-quarry", [
        ("quarry_cliff", bm_cliff, "granite_cliff_lichen", 0.14),
        ("quarry_blocks", bm_stone, "maine_granite_ashlar", 0.22),
        ("quarry_shed", bm_wood, "cedar_lumber_clapboard", 0.25),
        ("quarry_roof", bm_roof, "slate_shingle_roof", 0.28),
        ("quarry_derrick", bm_steel, "weathered_bridge_steel", 0.25),
    ], mats)


def build_bingham_logging_yard(out_dir: Path, mats: dict):
    reset_scene()
    bm_logs, bm_wood, bm_roof, bm_steel, bm_stone, bm_win = [bmesh.new() for _ in range(6)]
    # Compacted gravel/granite log reload apron plunging -6 m
    box(bm_stone, -26.0, 26.0, -6.0, 0.6, -42.0, 42.0)
    # Six massive stacked spruce/fir log decks arranged in neat northern Maine logging-yard rows
    for row_x in (-16.0, -4.0, 10.0):
        for row_z in (-30.0, -14.0, 4.0, 20.0):
            # Tapered log deck with vertical steel bunk stakes
            box(bm_logs, row_x - 4.8, row_x + 4.8, 0.6, 5.2, row_z - 5.5, row_z + 5.5)
            box(bm_logs, row_x - 3.6, row_x + 3.6, 5.2, 7.0, row_z - 5.3, row_z + 5.3)
            for sx in (row_x - 5.0, row_x + 5.0):
                for sz in (row_z - 4.0, row_z, row_z + 4.0):
                    box(bm_steel, sx - 0.14, sx + 0.14, 0.6, 6.2, sz - 0.14, sz + 0.14)
    # Overhead steel log-loader gantry crane straddling the reload lane
    for gz in (-6.0, 12.0):
        for gx in (1.5, 18.5):
            add_beam_between(bm_steel, (gx, 0.6, gz - 2.2), (gx, 13.5, gz), 0.36, 0.36)
            add_beam_between(bm_steel, (gx, 0.6, gz + 2.2), (gx, 13.5, gz), 0.36, 0.36)
        box(bm_steel, 0.5, 19.5, 12.8, 14.2, gz - 0.5, gz + 0.5)
    box(bm_steel, 1.2, 2.0, 12.2, 13.2, -10.0, 16.0)
    box(bm_steel, 18.0, 18.8, 12.2, 13.2, -10.0, 16.0)
    # Timber scale house & logging office with glowing windows
    box(bm_wood, -20.0, -10.0, 0.6, 5.0, 30.0, 39.0)
    add_pitched_roof(bm_roof, bm_wood, -20.0, -10.0, 30.0, 39.0, 5.0, 7.6, ridge_axis="z", overhang=0.6)
    box(bm_win, -10.1, -9.85, 2.0, 3.6, 32.0, 37.0)
    emit_landmark(out_dir, "bingham-logging-yard", [
        ("yard_logs", bm_logs, "stacked_spruce_logs", 0.32),
        ("yard_office", bm_wood, "cedar_lumber_clapboard", 0.26),
        ("yard_roof", bm_roof, "slate_shingle_roof", 0.28),
        ("yard_gantry", bm_steel, "weathered_bridge_steel", 0.25),
        ("yard_apron", bm_stone, "maine_granite_ashlar", 0.18),
        ("yard_windows", bm_win, "warm_window_glow", 0.50),
    ], mats)


def build_wyman_dam_hydro(out_dir: Path, mats: dict):
    reset_scene()
    bm_stone, bm_steel, bm_roof, bm_win = [bmesh.new() for _ in range(4)]
    # Monumental battered Maine granite/concrete hydroelectric spillway wall & piers (Wyman Dam inspiration)
    box(bm_stone, -18.0, 18.0, -14.0, 14.0, -38.0, 38.0)
    # Five deep spillway pier buttresses with Tainter gate slots
    for pz in (-28.0, -14.0, 0.0, 14.0, 28.0):
        box(bm_stone, 16.0, 25.0, -14.0, 15.5, pz - 1.8, pz + 1.8)
    # Steel spillway Tainter gates & overhead gantry bridge deck
    for gz in (-21.0, -7.0, 7.0, 21.0):
        box(bm_steel, 17.5, 21.5, 2.0, 11.5, gz - 5.2, gz + 5.2)
    box(bm_steel, 15.0, 25.5, 14.2, 15.6, -38.0, 38.0)
    # Powerhouse turbine hall rising above the north abutment
    box(bm_stone, -14.0, 14.0, 14.0, 25.5, -24.0, 14.0)
    add_pitched_roof(bm_roof, bm_stone, -14.0, 14.0, -24.0, 14.0, 25.5, 29.0, ridge_axis="z", overhang=0.8)
    for wz in range(-20, 12, 6):
        box(bm_win, -14.15, -13.85, 16.0, 23.2, wz - 1.6, wz + 1.6)
        box(bm_win, 13.85, 14.15, 16.0, 23.2, wz - 1.6, wz + 1.6)
    # Switchyard steel bus-bar lattice frames on roof deck
    for sz in (18.0, 26.0, 34.0):
        for sx in (-8.0, 0.0, 8.0):
            box(bm_steel, sx - 0.22, sx + 0.22, 14.0, 23.0, sz - 0.22, sz + 0.22)
        box(bm_steel, -9.0, 9.0, 21.5, 22.3, sz - 0.25, sz + 0.25)
    emit_landmark(out_dir, "wyman-dam-hydro-powerhouse", [
        ("dam_concrete", bm_stone, "hydro_weathered_concrete", 0.16),
        ("dam_steel", bm_steel, "weathered_bridge_steel", 0.24),
        ("dam_roof", bm_roof, "slate_shingle_roof", 0.26),
        ("dam_windows", bm_win, "warm_window_glow", 0.50),
    ])


def build_the_forks_trestle(out_dir: Path, mats: dict):
    reset_scene()
    bm_steel, bm_stone = bmesh.new(), bmesh.new()
    # 220 m Kennebec / Dead River steel through-truss & granite pier viaduct at The Forks
    add_granite_abutment(bm_stone, -110.0, -1, depth=26.0)
    add_granite_abutment(bm_stone, 110.0, 1, depth=26.0)
    for zp in (-66.0, 0.0, 66.0):
        add_granite_cutwater_pier(bm_stone, zp, depth=26.0, cap_y=-2.40)
    # Approach plate girders + twin riveted Warren through-truss main spans rising +7.4 m above the rail
    add_deck_truss_bay(bm_steel, -110.0, -66.0, y_top=-1.08, y_bot=-4.20, panels=4)
    add_warren_through_truss(bm_steel, -66.0, 0.0, panels=6)
    add_warren_through_truss(bm_steel, 0.0, 66.0, panels=6)
    add_deck_truss_bay(bm_steel, 66.0, 110.0, y_top=-1.08, y_bot=-4.20, panels=4)
    emit_landmark(out_dir, "the-forks-kennebec-trestle", [
        ("trestle_steel", bm_steel, "weathered_bridge_steel", 0.22),
        ("trestle_granite", bm_stone, "maine_granite_ashlar", 0.18),
    ], mats)


def build_appalachian_tunnel_portal(out_dir: Path, name: str, mats: dict, facing_dir: int):
    """Monumental dressed-granite mountain tunnel portal strictly clearing Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58] up to y = 7.4 m!"""
    reset_scene()
    bm_stone, bm_cliff, bm_steel = bmesh.new(), bmesh.new(), bmesh.new()
    # Portal bore centered between Track 1 (x=0) and Track 2 (x=-4.20) -> cx = -2.10, clear half-width = 4.65 m (x in [-6.75..+2.55] open!)
    cx = -2.10
    open_r = 4.95
    spring_y = 4.45
    z_a, z_b = (-2.0, 10.0) if facing_dir > 0 else (-10.0, 2.0)

    # Massive dressed-granite portal side piers (strictly outside [-7.05..+2.85]!)
    box(bm_stone, cx - open_r - 4.6, cx - open_r, -8.0, spring_y + 5.8, z_a, z_b)
    box(bm_stone, cx + open_r, cx + open_r + 4.6, -8.0, spring_y + 5.8, z_a, z_b)
    # Semicircular stepped granite voussoir arch crown (strictly above y = spring_y + open_r * sin(a), min clear at track edges > 6.8 m!)
    segs = 14
    for i in range(segs):
        a0 = math.pi * (i / segs)
        a1 = math.pi * ((i + 1) / segs)
        r_in = open_r
        r_out = open_r + 2.4
        p_in0 = (cx + r_in * math.cos(a0), spring_y + r_in * math.sin(a0))
        p_in1 = (cx + r_in * math.cos(a1), spring_y + r_in * math.sin(a1))
        p_out0 = (cx + r_out * math.cos(a0), spring_y + r_out * math.sin(a0))
        p_out1 = (cx + r_out * math.cos(a1), spring_y + r_out * math.sin(a1))
        pts = [
            (p_in0[0], p_in0[1], z_a), (p_out0[0], p_out0[1], z_a), (p_out1[0], p_out1[1], z_a), (p_in1[0], p_in1[1], z_a),
            (p_in0[0], p_in0[1], z_b), (p_out0[0], p_out0[1], z_b), (p_out1[0], p_out1[1], z_b), (p_in1[0], p_in1[1], z_b),
        ]
        v = [bm_stone.verts.new(pt) for pt in pts]
        bm_stone.faces.new((v[0], v[1], v[2], v[3]))
        bm_stone.faces.new((v[7], v[6], v[5], v[4]))
        bm_stone.faces.new((v[0], v[4], v[5], v[1]))
        bm_stone.faces.new((v[2], v[6], v[7], v[3]))
        bm_stone.faces.new((v[0], v[3], v[7], v[4]))
        bm_stone.faces.new((v[1], v[5], v[6], v[2]))
    # Upper spandrel parapet headwall & stone coping cornice above arch crown
    crown_y = spring_y + open_r + 1.8
    box(bm_stone, cx - open_r - 5.2, cx + open_r + 5.2, crown_y - 0.8, crown_y + 2.8, z_a - 0.3, z_b + 0.3)
    box(bm_stone, cx - open_r - 5.6, cx + open_r + 5.6, crown_y + 2.6, crown_y + 3.4, z_a - 0.7, z_b + 0.7)
    # Battered wing retaining walls flaring cleanly into the natural granite mountain cut
    z_wing0 = z_a - 16.0 if facing_dir > 0 else z_b
    z_wing1 = z_a if facing_dir > 0 else z_b + 16.0
    box(bm_stone, cx - open_r - 5.2, cx - open_r - 0.5, -8.0, 7.6, z_wing0, z_wing1)
    box(bm_stone, cx + open_r + 0.5, cx + open_r + 5.2, -8.0, 7.6, z_wing0, z_wing1)
    # Stepped granite pilaster caps & outer rock-cut revetment shoulders (embedded cleanly into hill flanks)
    box(bm_stone, cx - open_r - 5.5, cx - open_r + 0.1, 7.4, 8.2, z_wing0 - 0.3, z_wing1 + 0.3)
    box(bm_stone, cx + open_r - 0.1, cx + open_r + 5.5, 7.4, 8.2, z_wing0 - 0.3, z_wing1 + 0.3)
    box(bm_cliff, cx - open_r - 12.0, cx - open_r - 4.8, -6.0, 10.2, z_a - 4.0, z_b + 4.0)
    box(bm_cliff, cx + open_r + 4.8, cx + open_r + 12.0, -6.0, 10.2, z_a - 4.0, z_b + 4.0)
    # Steel date-plaque & tunnel ventilation louvers on spandrel
    box(bm_steel, cx - 2.2, cx + 2.2, crown_y + 0.4, crown_y + 1.8, z_a - 0.5, z_b + 0.5)
    emit_landmark(out_dir, name, [
        ("portal_granite", bm_stone, "maine_granite_ashlar", 0.20),
        ("portal_cliff", bm_cliff, "granite_cliff_lichen", 0.16),
        ("portal_steel", bm_steel, "weathered_bridge_steel", 0.30),
    ], mats)


def build_appalachian_snow_shed(out_dir: Path, mats: dict):
    """140 m heavy timber-crib & Monson-slate Appalachian mountain snow shed gallery strictly clear of Track 1 & Track 2!"""
    reset_scene()
    bm_wood, bm_roof, bm_stone, bm_steel = [bmesh.new() for _ in range(4)]
    z0, z1 = -70.0, 70.0
    # Left wall outside Track 1 (x >= +2.85), right wall outside Track 2 (x <= -7.05), clear roof >= y = 6.95 m!
    x_l, x_r = 2.95, -7.15
    # Heavy Maine granite uphill crib foundation & downhill masonry footing
    box(bm_stone, x_r - 2.4, x_r, -6.0, 3.2, z0, z1)
    box(bm_stone, x_l, x_l + 2.2, -6.0, 1.4, z0, z1)
    # Massive heavy-timber posts & knee-braced bents every 5.0 m (open scenic window bays on downhill +X side!)
    for i in range(29):
        zb = z0 + i * 5.0
        box(bm_wood, x_r - 0.65, x_r + 0.10, 3.0, 8.6, zb - 0.26, zb + 0.26)
        box(bm_wood, x_l - 0.10, x_l + 0.65, 1.2, 7.2, zb - 0.26, zb + 0.26)
        # Sloped roof rafters from uphill (-X, y=8.8) down to downhill (+X, y=7.15) — avalanche shedding!
        add_beam_between(bm_wood, (x_r - 1.2, 9.0, zb), (x_l + 1.4, 7.15, zb), 0.38, 0.44)
        # Diagonal timber knee braces strictly above y = 6.10 m at gauge edge
        add_beam_between(bm_wood, (x_r, 6.2, zb), (x_r + 1.4, 8.2, zb), 0.24, 0.24)
        add_beam_between(bm_wood, (x_l, 5.4, zb), (x_l - 1.0, 7.2, zb), 0.24, 0.24)
        # Steel tie-rod bolts & gusset plates
        box(bm_steel, x_r - 0.8, x_r + 0.2, 8.3, 8.9, zb - 0.34, zb + 0.34)
        box(bm_steel, x_l - 0.2, x_l + 0.8, 6.9, 7.5, zb - 0.34, zb + 0.34)
    # Solid uphill cedar timber snow-wall sheathing & downhill low guard rail
    box(bm_wood, x_r - 0.95, x_r - 0.55, 3.0, 8.8, z0, z1)
    box(bm_wood, x_l + 0.45, x_l + 0.75, 1.2, 2.2, z0, z1)
    # Continuous heavy pitched Monson-slate avalanche shed roof slab
    p = [
        (x_r - 1.5, 9.35, z0 - 1.0), (x_l + 1.6, 7.50, z0 - 1.0), (x_l + 1.6, 7.50, z1 + 1.0), (x_r - 1.5, 9.35, z1 + 1.0),
        (x_r - 1.5, 8.95, z0 - 1.0), (x_l + 1.6, 7.10, z0 - 1.0), (x_l + 1.6, 7.10, z1 + 1.0), (x_r - 1.5, 8.95, z1 + 1.0),
    ]
    v = [bm_roof.verts.new(pt) for pt in p]
    bm_roof.faces.new((v[0], v[1], v[2], v[3]))
    bm_roof.faces.new((v[7], v[6], v[5], v[4]))
    bm_roof.faces.new((v[0], v[4], v[5], v[1]))
    bm_roof.faces.new((v[2], v[6], v[7], v[3]))
    bm_roof.faces.new((v[0], v[3], v[7], v[4]))
    bm_roof.faces.new((v[1], v[5], v[6], v[2]))
    emit_landmark(out_dir, "appalachian-pass-snow-shed", [
        ("shed_timber", bm_wood, "cedar_lumber_clapboard", 0.25),
        ("shed_roof", bm_roof, "slate_shingle_roof", 0.24),
        ("shed_granite", bm_stone, "maine_granite_ashlar", 0.20),
        ("shed_steel", bm_steel, "weathered_bridge_steel", 0.30),
    ], mats)


def build_moose_river_viaduct(out_dir: Path, mats: dict):
    """260 m high-altitude multi-tower steel deck-truss viaduct spanning the Moose River / Parlin gorge."""
    reset_scene()
    bm_steel, bm_stone, bm_cliff = bmesh.new(), bmesh.new(), bmesh.new()
    add_granite_abutment(bm_stone, -130.0, -1, depth=32.0, len_z=9.0)
    add_granite_abutment(bm_stone, 130.0, 1, depth=32.0, len_z=9.0)
    # Flanking granite gorge crags around both bridgeheads
    for i, (cx, cz) in enumerate([(-16.0, -134.0), (14.0, -134.0), (-16.0, 134.0), (14.0, 134.0)]):
        add_rock_crag(bm_cliff, cx, -30.0, cz, 10.0, 29.0, 11.0, seed=90 + i)
    # Five tall battered steel viaduct towers plunging 36 m into the pine-granite Moose River gorge
    for tz in (-92.0, -46.0, 0.0, 46.0, 92.0):
        add_steel_trestle_tower(bm_steel, bm_stone, tz, y_top=-6.70, y_bot=-36.0, half_z=5.5)
    for za, zb in [(-130.0, -92.0), (-92.0, -46.0), (-46.0, 0.0), (0.0, 46.0), (46.0, 92.0), (92.0, 130.0)]:
        add_deck_truss_bay(bm_steel, za, zb, y_top=-1.08, y_bot=-6.80, panels=6)
    emit_landmark(out_dir, "moose-river-appalachian-viaduct", [
        ("viaduct_steel", bm_steel, "weathered_bridge_steel", 0.22),
        ("viaduct_granite", bm_stone, "maine_granite_ashlar", 0.18),
        ("viaduct_cliff", bm_cliff, "granite_cliff_lichen", 0.14),
    ], mats)


def build_jackman_logging_camp_cabins(out_dir: Path, mats: dict):
    """Appalachian north-woods timber cabins, woodshed & stacked pulpwood/spruce yard near Wood Pond / Jackman."""
    reset_scene()
    bm_wood, bm_roof, bm_stone, bm_logs, bm_win, bm_cliff = [bmesh.new() for _ in range(6)]
    # Grounding granite pad plunging -6 m
    box(bm_stone, -24.0, 24.0, -6.0, 0.5, -30.0, 30.0)
    # Main timber lodge / north-woods cookhouse cabin with covered front porch & stone chimney
    box(bm_wood, -10.0, 6.0, 0.5, 5.4, -10.0, 10.0)
    add_pitched_roof(bm_roof, bm_wood, -10.0, 6.0, -10.0, 10.0, 5.4, 9.0, ridge_axis="z", overhang=1.6)
    box(bm_stone, -11.4, -9.6, 0.5, 10.4, -1.5, 1.5)
    # Porch columns along +X side
    for pz in (-8.5, -4.2, 0.0, 4.2, 8.5):
        box(bm_wood, 7.1, 7.4, 0.5, 5.2, pz - 0.15, pz + 0.15)
    for wz in (-6.5, -2.2, 2.2, 6.5):
        box(bm_win, 5.9, 6.12, 2.0, 3.8, wz - 0.8, wz + 0.8)
        box(bm_win, -10.12, -9.9, 2.0, 3.8, wz - 0.8, wz + 0.8)
    # Two smaller bunkhouse cabins
    for cz in (-22.0, 21.0):
        box(bm_wood, -14.0, -2.0, 0.5, 4.3, cz - 5.0, cz + 5.0)
        add_pitched_roof(bm_roof, bm_wood, -14.0, -2.0, cz - 5.0, cz + 5.0, 4.3, 6.8, ridge_axis="z", overhang=0.9)
        box(bm_stone, -14.9, -13.7, 0.5, 7.8, cz - 0.8, cz + 0.8)
        box(bm_win, -2.1, -1.88, 1.7, 3.1, cz - 2.2, cz - 0.6)
        box(bm_win, -2.1, -1.88, 1.7, 3.1, cz + 0.6, cz + 2.2)
    # Stacked spruce pulpwood & firewood ricks + granite glacial boulders
    for lx, lz in ((13.0, -16.0), (13.0, 0.0), (13.0, 16.0)):
        box(bm_logs, lx - 3.6, lx + 3.6, 0.5, 4.2, lz - 4.5, lz + 4.5)
    add_rock_crag(bm_cliff, -19.0, 0.0, -8.0, 4.5, 4.2, 4.0, seed=121)
    add_rock_crag(bm_cliff, -18.5, 0.0, 10.0, 5.0, 4.8, 4.5, seed=122)
    emit_landmark(out_dir, "jackman-logging-camp-cabins", [
        ("camp_cabins", bm_wood, "cedar_lumber_clapboard", 0.28),
        ("camp_roofs", bm_roof, "slate_shingle_roof", 0.30),
        ("camp_stone", bm_stone, "maine_granite_ashlar", 0.22),
        ("camp_logs", bm_logs, "stacked_spruce_logs", 0.35),
        ("camp_windows", bm_win, "warm_window_glow", 0.50),
        ("camp_boulders", bm_cliff, "granite_cliff_lichen", 0.20),
    ], mats)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    mats = {}

    build_shawmut_kennebec_bridge(out_dir, mats)
    build_skowhegan_lumber_mill(out_dir, mats)
    build_madison_kennebec_mill(out_dir, mats)
    build_solon_slate_granite_quarry(out_dir, mats)
    build_bingham_logging_yard(out_dir, mats)
    build_wyman_dam_hydro(out_dir, mats)
    build_the_forks_trestle(out_dir, mats)
    build_appalachian_tunnel_portal(out_dir, "appalachian-pass-south-portal", mats, facing_dir=1)
    build_appalachian_tunnel_portal(out_dir, "appalachian-pass-north-portal", mats, facing_dir=-1)
    build_appalachian_snow_shed(out_dir, mats)
    build_moose_river_viaduct(out_dir, mats)
    build_jackman_logging_camp_cabins(out_dir, mats)


if __name__ == "__main__":
    main()
