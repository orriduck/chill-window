"""Dedicated per-leg Maine -> US-Canada Border -> Beauce / Saint-Georges landmarks (`jackman-me-saint-georges-qc`).

Generates 12 sculpted Blender 5.3 + Meshopt GLBs directly into `src/generated/lines/jackman-me-saint-georges-qc/landmarks/`:
  1. jackman-moose-river-bridge.glb      -- 140 m riveted steel deck-plate girder bridge & granite abutments over Moose River (USA)
  2. boundary-mountains-south-portal.glb -- Monumental dressed granite south portal of the 12.15 km Boundary Mountains Tunnel (km 5.20, USA)
  3. boundary-mountains-north-portal.glb -- North granite portal emerging into upper Maine boreal spruce highlands (km 17.35, USA)
  4. sandy-bay-snow-shed.glb             -- 120 m heavy cedar-timber & standing-seam tin mountain snow shed gallery (km 17.76, USA)
  5. us-cbp-jackman-customs-post.glb     -- US Customs & Border Protection Jackman Port of Entry pavilion & inspection bays (USA side)
  6. cbsa-armstrong-customs-station.glb  -- CBSA / ASFC Armstrong-Beauce Canadian border inspection complex with sloped tin roof (Canada side)
  7. saint-theophile-spruce-mill.glb     -- Beauce highland spruce sawmill: sawshed, sawdust cyclone, kiln stacks & snow-dusted pulpwood (Canada)
  8. beauce-sugar-shack-and-barn.glb     -- Traditional Quebec cabane a sucre (maple sugarbush house) & Beauce gambrel tin-roof barn (Canada)
  9. riviere-du-loup-liniere-bridge.glb  -- 180 m riveted steel Warren through-truss bridge & Quebec greystone piers over Riviere du Loup (Canada)
 10. saint-come-timber-depot.glb         -- Beauce timber reload yard: cedar freight depot, overhead log gantry & stacked spruce ricks (Canada)
 11. saint-georges-chaudiere-bridge.glb  -- 260 m monumental Chaudiere River steel Warren through-truss & ice-breaker greystone pier bridge (Canada)
 12. beauce-brick-textile-mill.glb       -- Historic 19th-century Saint-Georges red kiln-brick riverside mill & brick smokestack (Canada)

Every mesh carries metric box-projected UVs (`UVMap`) and named materials matching the 8 lazy 2K UASTC KTX2 PBR families:
  - `quebec_greystone_ashlar`
  - `chaudiere_riveted_steel`
  - `beauce_cedar_clapboard`
  - `quebec_red_kiln_brick`
  - `standing_seam_tin_roof`
  - `snow_dusted_spruce_logs`
  - `border_granite_outcrop`
  - `customs_concrete_panel`
  - `warm_window_glow`

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (Jackman -> Boundary Mountains -> US-CA Border -> Saint-Georges)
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


def add_pitched_roof(bm_roof, bm_wall, x0, x1, z0, z1, y_eave, y_ridge, ridge_axis="z", overhang=0.65, thick=0.22):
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
    rings, segs = 5, 10
    levels = []
    for ri in range(rings + 1):
        t = ri / rings
        y = cy + ry * t
        rad_scale = math.sin(t * math.pi * 0.85 + 0.15) * (1.0 - 0.35 * t)
        ring = []
        for si in range(segs):
            a = 2.0 * math.pi * si / segs
            jit = 0.82 + 0.34 * abs(math.sin(a * 3.0 + ri * 1.7 + seed * 2.3))
            px = cx + rx * rad_scale * jit * math.cos(a)
            pz = cz + rz * rad_scale * jit * math.sin(a)
            ring.append(bm.verts.new((px, y, pz)))
        levels.append(ring)
    for ri in range(rings):
        r0, r1 = levels[ri], levels[ri + 1]
        for si in range(segs):
            sj = (si + 1) % segs
            bm.faces.new((r0[si], r0[sj], r1[sj], r1[si]))
    bm.faces.new(tuple(reversed(levels[0])))
    bm.faces.new(tuple(levels[-1]))


def make_mats():
    return {
        "stone": make_pbr_material("quebec_greystone_ashlar", "#9ca0a4", roughness=0.84, metallic=0.04),
        "steel": make_pbr_material("chaudiere_riveted_steel", "#454c54", roughness=0.56, metallic=0.72),
        "cedar": make_pbr_material("beauce_cedar_clapboard", "#967d60", roughness=0.82, metallic=0.02),
        "brick": make_pbr_material("quebec_red_kiln_brick", "#944534", roughness=0.85, metallic=0.02),
        "tin": make_pbr_material("standing_seam_tin_roof", "#4f6260", roughness=0.52, metallic=0.45),
        "logs": make_pbr_material("snow_dusted_spruce_logs", "#8e704c", roughness=0.86, metallic=0.02),
        "cliff": make_pbr_material("border_granite_outcrop", "#7e8286", roughness=0.90, metallic=0.02),
        "concrete": make_pbr_material("customs_concrete_panel", "#a8aca8", roughness=0.84, metallic=0.04),
        "glow": make_pbr_material("warm_window_glow", "#ffd68a", roughness=0.22, metallic=0.05, emissive_hex="#ffbe5c", emission_strength=1.45),
    }


def add_warren_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot, y_top, panels, overhead_bracing=True):
    """Riveted steel Warren through-truss railway span strictly clearing Track 1 & Track 2."""
    step = (z1 - z0) / panels
    for x in (x_left, x_right):
        box(bm_steel, x - 0.34, x + 0.34, y_bot - 0.42, y_bot + 0.38, z0, z1)
        box(bm_steel, x - 0.32, x + 0.32, y_top - 0.34, y_top + 0.36, z0 + step, z1 - step)
        add_beam_between(bm_steel, (x, y_bot, z0), (x, y_top, z0 + step), 0.50, 0.50)
        add_beam_between(bm_steel, (x, y_bot, z1), (x, y_top, z1 - step), 0.50, 0.50)
        for p in range(1, panels - 1):
            za = z0 + p * step
            zb = za + step
            if p % 2 == 1:
                add_beam_between(bm_steel, (x, y_top, za), (x, y_bot, zb), 0.34, 0.34)
            else:
                add_beam_between(bm_steel, (x, y_bot, za), (x, y_top, zb), 0.34, 0.34)
            # Slender intermediate vertical hanger
            box(bm_steel, x - 0.16, x + 0.16, y_bot, y_top, za - 0.16, za + 0.16)
    for p in range(panels + 1):
        zz = z0 + p * step
        box(bm_steel, x_left, x_right, y_bot - 0.95, y_bot - 0.10, zz - 0.24, zz + 0.24)
        if overhead_bracing and 1 <= p <= panels - 1:
            box(bm_steel, x_left, x_right, y_top - 0.24, y_top + 0.24, zz - 0.22, zz + 0.22)
            # Knee braces strictly above y = 7.4 m so trains have 100% clearance
            add_beam_between(bm_steel, (x_left, y_top - 1.35, zz), (x_left + 1.45, y_top, zz), 0.20, 0.20)
            add_beam_between(bm_steel, (x_right, y_top - 1.35, zz), (x_right - 1.45, y_top, zz), 0.20, 0.20)
            if p < panels - 1:
                add_beam_between(bm_steel, (x_left, y_top, zz), (x_right, y_top, zz + step), 0.18, 0.18)
                add_beam_between(bm_steel, (x_right, y_top, zz), (x_left, y_top, zz + step), 0.18, 0.18)
    # Four continuous longitudinal rail stringers below deck (<= -1.10 m)
    for sx in (-4.90, -3.50, -0.70, 0.70):
        box(bm_steel, sx - 0.20, sx + 0.20, y_bot - 0.78, y_bot - 0.05, z0, z1)


def add_icebreaker_pier(bm_stone, z_center, x_left, x_right, y_top, y_bot, half_z=2.6):
    """Quebec Chaudiere River cutwater masonry pier with sloped upstream brise-glace ice-breaker nose."""
    box(bm_stone, x_left - 1.4, x_right + 1.4, y_bot, y_top - 0.4, z_center - half_z, z_center + half_z)
    box(bm_stone, x_left - 1.9, x_right + 1.9, y_top - 0.4, y_top + 0.15, z_center - half_z - 0.4, z_center + half_z + 0.4)
    # Triangular upstream & downstream ice-breaker cutwaters
    for side_x, nose_x in ((x_right + 1.4, x_right + 5.2), (x_left - 1.4, x_left - 4.4)):
        b0 = bm_stone.verts.new((side_x, y_bot, z_center - half_z))
        b1 = bm_stone.verts.new((side_x, y_bot, z_center + half_z))
        b2 = bm_stone.verts.new((nose_x, y_bot, z_center))
        t0 = bm_stone.verts.new((side_x, y_top - 1.2, z_center - half_z * 0.75))
        t1 = bm_stone.verts.new((side_x, y_top - 1.2, z_center + half_z * 0.75))
        t2 = bm_stone.verts.new((side_x + (nose_x - side_x) * 0.35, y_top - 1.2, z_center))
        if nose_x > side_x:
            bm_stone.faces.new((b0, b2, t2, t0))
            bm_stone.faces.new((b2, b1, t1, t2))
            bm_stone.faces.new((t0, t2, t1))
        else:
            bm_stone.faces.new((b2, b0, t0, t2))
            bm_stone.faces.new((b1, b2, t2, t1))
            bm_stone.faces.new((t0, t1, t2))


def build_jackman_moose_river_bridge(out_dir: Path):
    """1. 140 m riveted steel deck-plate girder bridge & granite abutments over Moose River leaving Jackman."""
    reset_scene()
    root = make_group("JackmanMooseRiverBridge")
    mats = make_mats()
    bm_stone, bm_steel = bmesh.new(), bmesh.new()

    x_r, x_l = -6.70, 2.50
    y_deck = -1.12
    # Continuous floor on the three girders, including the abutment
    # seats. Subdivide with the grade and meet the track at BRIDGE_BED_Y.
    for z in range(-70, 70, 4):
        box(bm_steel, x_r, x_l, y_deck - .06, -.32, z, z + 4)
    # Three 36 m plate-girder spans (-54..+54) + flanking granite abutments (-70..-54, +54..+70)
    for sx in (x_r, -2.10, x_l):
        box(bm_steel, sx - 0.32, sx + 0.32, y_deck - 2.35, y_deck, -56.0, 56.0)
        box(bm_steel, sx - 0.50, sx + 0.50, y_deck - 0.20, y_deck + 0.04, -56.0, 56.0)
        box(bm_steel, sx - 0.50, sx + 0.50, y_deck - 2.50, y_deck - 2.25, -56.0, 56.0)
        # Vertical web stiffeners every 4 m
        for z in range(-54, 55, 4):
            box(bm_steel, sx - 0.44, sx + 0.44, y_deck - 2.30, y_deck - 0.15, z - 0.10, z + 0.10)
    # Under-deck cross-frames & handrail walkways strictly outside swept envelopes
    for z in range(-54, 55, 6):
        box(bm_steel, x_r, x_l, y_deck - 1.95, y_deck - 0.45, z - 0.14, z + 0.14)
    for edge, side in ((x_r, -1), (x_l, 1)):
        rx = edge + side * .72
        x0, x1 = sorted((edge - side * .30, rx + side * .13))
        walk = y_deck + .16
        box(bm_steel, x0, x1, y_deck - .07, walk, -56, 56)
        for height in (.54, 1.08):
            box(bm_steel, rx - .045, rx + .045, walk + height - .04, walk + height + .04, -56, 56)
        for z in range(-54, 55, 3):
            box(bm_steel, x0, x1, y_deck - .36, y_deck, z - .09, z + .09)
            box(bm_steel, rx - .12, rx + .12, walk - .02, walk + .065, z - .12, z + .12)
            box(bm_steel, rx - .05, rx + .05, walk, walk + 1.08, z - .05, z + .05)

    # Two river piers + massive granite abutments plunging to -20 m
    for pz in (-18.0, 18.0):
        add_icebreaker_pier(bm_stone, pz, x_r, x_l, y_deck - 2.45, -20.0, half_z=1.8)
    for az0, az1 in ((-70.0, -54.5), (54.5, 70.0)):
        box(bm_stone, x_r - 1.8, x_l + 1.8, -20.0, y_deck - 0.05, az0, az1)
        box(bm_stone, x_r - 2.2, x_l + 2.2, y_deck - 0.45, y_deck + 0.10, az0 - 0.3, az1 + 0.3)

    for bm in (bm_stone, bm_steel):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("moose_bridge_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("moose_bridge_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    export_glb(str(out_dir / "jackman-moose-river-bridge.raw.glb"), merge_by_material=False)


def build_boundary_tunnel_portal(out_dir: Path, filename: str, flip_z=False):
    """2 & 3. Monumental dressed Quebec/Maine granite portal & fractured mountain crags for Boundary Mountains Tunnel."""
    reset_scene()
    root = make_group("BoundaryMountainsPortal")
    mats = make_mats()
    bm_stone, bm_cliff, bm_steel = bmesh.new(), bmesh.new(), bmesh.new()

    s = -1.0 if flip_z else 1.0
    # Clear twin-track opening: x in [-6.8..+2.8], y in [0..7.2], strictly outside Track 1 & 2 envelopes!
    x_r, x_l = -7.0, 3.0
    # Massive dressed granite headwall piers & lintel above y = 7.4 m
    box(bm_stone, x_r - 4.4, x_r, -5.0, 11.4, -3.4, 3.4)
    box(bm_stone, x_l, x_l + 4.4, -5.0, 11.4, -3.4, 3.4)
    box(bm_stone, x_r - 4.8, x_l + 4.8, 7.35, 12.2, -3.8, 3.8)
    box(bm_stone, x_r - 5.2, x_l + 5.2, 11.8, 12.8, -4.3, 4.3)
    # Keystone & dressed granite parapet coping
    box(bm_stone, -2.9, -1.1, 7.15, 10.6, -4.15, 4.15)
    # Flared granite retaining wing walls
    for side, wx0, wx1 in ((-1, x_r - 6.8, x_r - 3.6), (1, x_l + 3.6, x_l + 6.8)):
        for k in range(4):
            zz0 = s * (3.2 + k * 4.0)
            zz1 = s * (3.2 + (k + 1) * 4.0)
            za, zb = min(zz0, zz1), max(zz0, zz1)
            h_top = 9.4 - k * 1.9
            shift = side * k * 1.4
            box(bm_stone, wx0 + shift, wx1 + shift, -5.0, h_top, za, zb)
    # Steel portal avalanche brow & drainage louver
    box(bm_steel, x_r - 3.8, x_l + 3.8, 12.6, 13.0, -4.4, 4.4)
    # Sculpted Boundary Mountains granite rock crags flanking & crowning the portal
    for idx, (cx, cy, cz, rx, ry, rz) in enumerate((
        (x_r - 9.0, -4.0, -s * 4.0, 8.0, 19.0, 11.0),
        (x_l + 9.0, -4.0, -s * 4.0, 8.0, 18.5, 11.0),
        (-2.0, 11.6, -s * 6.0, 14.0, 11.0, 10.0),
        (x_r - 14.0, -4.5, s * 6.0, 7.0, 12.5, 9.0),
        (x_l + 14.0, -4.5, s * 6.0, 7.0, 13.0, 9.0),
    )):
        add_rock_crag(bm_cliff, cx, cy, cz, rx, ry, rz, seed=idx + (10 if flip_z else 1))

    for bm in (bm_stone, bm_cliff, bm_steel):
        apply_metric_box_uv(bm, 0.20)
    finish_bm_mesh("portal_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("portal_cliff", bm_cliff, mats["cliff"], root, uv_mode="keep")
    finish_bm_mesh("portal_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    export_glb(str(out_dir / f"{filename}.raw.glb"), merge_by_material=False)


def build_sandy_bay_snow_shed(out_dir: Path):
    """4. 120 m heavy timber-and-steel mountain avalanche snow shed north of Boundary Mountains Tunnel."""
    reset_scene()
    root = make_group("SandyBaySnowShed")
    mats = make_mats()
    bm_stone, bm_cedar, bm_tin, bm_steel = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    x_r, x_l = -7.0, 2.8
    # Concrete/granite foundation knee walls plunging -4.5 m
    box(bm_stone, x_r - 1.2, x_r, -4.5, 1.4, -60.0, 60.0)
    box(bm_stone, x_l, x_l + 1.2, -4.5, 1.4, -60.0, 60.0)
    # Heavy cedar timber bents & open valley-side viewing bays (every 6 m)
    for z in range(-60, 61, 6):
        box(bm_cedar, x_r - 0.85, x_r - 0.05, 1.3, 7.6, z - 0.32, z + 0.32)
        box(bm_cedar, x_l + 0.05, x_l + 0.85, 1.3, 8.8, z - 0.32, z + 0.32)
        # Overhead slanted snow-deflector rafters strictly above y = 7.4 m
        add_beam_between(bm_steel, (x_r - 0.6, 7.4, z), (x_l + 0.6, 8.6, z), 0.36, 0.42)
        # Diagonal wind knee-braces well outside train sweep
        add_beam_between(bm_cedar, (x_r - 0.4, 5.8, z), (x_r + 0.8, 7.4, z), 0.24, 0.24)
        add_beam_between(bm_cedar, (x_l + 0.4, 6.4, z), (x_l - 0.8, 8.2, z), 0.24, 0.24)
    # Uphill (+X) closed cedar timber crib wall; valley side (-X) open viewing window gallery!
    box(bm_cedar, x_l + 0.45, x_l + 0.95, 1.3, 8.8, -60.0, 60.0)
    # Slanted standing-seam tin avalanche roof shedding snow downhill (-X)
    p = [
        (x_r - 1.5, 7.45, -61.0), (x_l + 1.5, 8.95, -61.0), (x_l + 1.5, 8.95, 61.0), (x_r - 1.5, 7.45, 61.0),
        (x_r - 1.5, 7.05, -61.0), (x_l + 1.5, 8.55, -61.0), (x_l + 1.5, 8.55, 61.0), (x_r - 1.5, 7.05, 61.0),
    ]
    v = [bm_tin.verts.new(pt) for pt in p]
    bm_tin.faces.new((v[0], v[1], v[2], v[3]))
    bm_tin.faces.new((v[7], v[6], v[5], v[4]))
    bm_tin.faces.new((v[0], v[4], v[5], v[1]))
    bm_tin.faces.new((v[2], v[6], v[7], v[3]))
    bm_tin.faces.new((v[0], v[3], v[7], v[4]))
    bm_tin.faces.new((v[1], v[5], v[6], v[2]))

    for bm in (bm_stone, bm_cedar, bm_tin, bm_steel):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("snow_shed_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("snow_shed_cedar", bm_cedar, mats["cedar"], root, uv_mode="keep")
    finish_bm_mesh("snow_shed_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("snow_shed_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    export_glb(str(out_dir / "sandy-bay-snow-shed.raw.glb"), merge_by_material=False)


def build_us_cbp_customs_post(out_dir: Path):
    """5. US CBP Jackman Port of Entry inspection pavilion, administration hall & canopy bays (USA side)."""
    reset_scene()
    root = make_group("UsCbpJackmanPost")
    mats = make_mats()
    bm_conc, bm_brick, bm_steel, bm_tin, bm_glow = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Deep concrete apron plinth (-3.5..0.5 m)
    box(bm_conc, -20.0, 20.0, -3.5, 0.45, -24.0, 24.0)
    # Main red-brick & precast federal administration building
    box(bm_brick, -16.0, -2.0, 0.45, 7.6, -15.0, 15.0)
    box(bm_conc, -16.4, -1.6, 0.45, 1.5, -15.4, 15.4)
    box(bm_conc, -16.3, -1.7, 7.2, 7.9, -15.3, 15.3)
    add_pitched_roof(bm_tin, bm_brick, -16.0, -2.0, -15.0, 15.0, 7.6, 10.6, ridge_axis="z", overhang=0.9)
    # Tall cantilevered steel & precast customs inspection canopy spanning inspection lanes (+X side)
    box(bm_conc, -2.0, 17.5, 5.9, 7.0, -19.0, 19.0)
    box(bm_steel, -2.2, 17.8, 5.75, 6.05, -19.2, 19.2)
    for cz in (-16.0, -5.5, 5.5, 16.0):
        for cx in (4.5, 14.5):
            box(bm_conc, cx - 0.6, cx + 0.6, 0.45, 1.6, cz - 0.6, cz + 0.6)
            box(bm_steel, cx - 0.32, cx + 0.32, 1.6, 5.9, cz - 0.32, cz + 0.32)
    # Three illuminated customs inspection booths under the canopy
    for bz in (-10.5, 0.0, 10.5):
        box(bm_conc, 7.5, 11.2, 0.45, 1.6, bz - 2.4, bz + 2.4)
        box(bm_steel, 7.7, 11.0, 1.6, 3.6, bz - 2.2, bz + 2.2)
        box(bm_glow, 7.6, 11.1, 1.8, 3.2, bz - 2.0, bz + 2.0)
    # Warm windows along federal hall + communications mast
    for wz in (-11.0, -6.5, -2.0, 2.0, 6.5, 11.0):
        box(bm_glow, -16.1, -1.9, 2.2, 5.4, wz - 1.2, wz + 1.2)
    add_cylinder(bm_steel, -14.0, 7.6, -13.0, 0.22, 0.08, 12.0, axis="y", segs=8)

    for bm in (bm_conc, bm_brick, bm_steel, bm_tin, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("cbp_concrete", bm_conc, mats["concrete"], root, uv_mode="keep")
    finish_bm_mesh("cbp_brick", bm_brick, mats["brick"], root, uv_mode="keep")
    finish_bm_mesh("cbp_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    finish_bm_mesh("cbp_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("cbp_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "us-cbp-jackman-customs-post.raw.glb"), merge_by_material=False)


def build_cbsa_armstrong_customs_station(out_dir: Path):
    """6. CBSA / ASFC Armstrong-Beauce Canadian border inspection complex (Canada side)."""
    reset_scene()
    root = make_group("CbsaArmstrongCustoms")
    mats = make_mats()
    bm_stone, bm_conc, bm_cedar, bm_tin, bm_steel, bm_glow = (bmesh.new() for _ in range(6))

    # Grounded concrete & Quebec greystone base pad (-3.5..0.5 m)
    box(bm_conc, -22.0, 22.0, -3.5, 0.50, -25.0, 25.0)
    # Main CBSA architectural pavilion (Quebec stone plinth + warm timber/precast upper facade + dramatic sloped tin roof)
    box(bm_stone, -17.5, -2.5, 0.50, 2.60, -16.5, 16.5)
    box(bm_cedar, -17.0, -3.0, 2.60, 7.80, -16.0, 16.0)
    box(bm_conc, -17.4, -2.6, 7.50, 8.10, -16.4, 16.4)
    # Sweeping sloped architectural standing-seam tin roof spanning both pavilion and inspection lanes!
    p = [
        (-19.5, 8.0, -21.0), (19.0, 10.8, -21.0), (19.0, 10.8, 21.0), (-19.5, 8.0, 21.0),
        (-19.5, 7.3, -21.0), (19.0, 10.1, -21.0), (19.0, 10.1, 21.0), (-19.5, 7.3, 21.0),
    ]
    v = [bm_tin.verts.new(pt) for pt in p]
    bm_tin.faces.new((v[0], v[1], v[2], v[3]))
    bm_tin.faces.new((v[7], v[6], v[5], v[4]))
    bm_tin.faces.new((v[0], v[4], v[5], v[1]))
    bm_tin.faces.new((v[2], v[6], v[7], v[3]))
    bm_tin.faces.new((v[0], v[3], v[7], v[4]))
    bm_tin.faces.new((v[1], v[5], v[6], v[2]))
    # V-shaped steel canopy struts + primary inspection kiosks
    for cz in (-17.5, -6.0, 6.0, 17.5):
        box(bm_stone, 11.8, 13.4, 0.50, 1.80, cz - 0.8, cz + 0.8)
        add_beam_between(bm_steel, (12.6, 1.7, cz), (7.5, 9.6, cz), 0.34, 0.34)
        add_beam_between(bm_steel, (12.6, 1.7, cz), (16.5, 10.2, cz), 0.34, 0.34)
    for bz in (-11.5, 0.0, 11.5):
        box(bm_stone, 5.2, 8.8, 0.50, 1.65, bz - 2.3, bz + 2.3)
        box(bm_steel, 5.4, 8.6, 1.65, 3.85, bz - 2.1, bz + 2.1)
        box(bm_glow, 5.3, 8.7, 1.90, 3.45, bz - 1.9, bz + 1.9)
    # Warm panoramic customs hall glazing + twin flagpoles
    for wz in (-12.0, -7.2, -2.4, 2.4, 7.2, 12.0):
        box(bm_glow, -17.1, -2.9, 2.9, 6.4, wz - 1.5, wz + 1.5)
    for fz in (-19.5, 19.5):
        add_cylinder(bm_steel, 17.5, 0.5, fz, 0.14, 0.07, 13.5, axis="y", segs=8)

    for bm in (bm_stone, bm_conc, bm_cedar, bm_tin, bm_steel, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("cbsa_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("cbsa_concrete", bm_conc, mats["concrete"], root, uv_mode="keep")
    finish_bm_mesh("cbsa_cedar", bm_cedar, mats["cedar"], root, uv_mode="keep")
    finish_bm_mesh("cbsa_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("cbsa_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    finish_bm_mesh("cbsa_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "cbsa-armstrong-customs-station.raw.glb"), merge_by_material=False)


def build_saint_theophile_spruce_mill(out_dir: Path):
    """7. Beauce highland lumber & pulpwood sawmill with snow-dusted spruce ricks & sawdust cyclone."""
    reset_scene()
    root = make_group("SaintTheophileSpruceMill")
    mats = make_mats()
    bm_stone, bm_cedar, bm_tin, bm_steel, bm_logs, bm_glow = (bmesh.new() for _ in range(6))

    box(bm_stone, -24.0, 24.0, -3.5, 0.40, -26.0, 26.0)
    # Main cedar sawshed with clerestory monitor & standing-seam tin roof
    box(bm_cedar, -18.0, 4.0, 0.40, 8.4, -18.0, 14.0)
    add_pitched_roof(bm_tin, bm_cedar, -18.0, 4.0, -18.0, 14.0, 8.4, 13.2, ridge_axis="z", overhang=0.9)
    # Drying kiln annex + sawdust cyclone tower & twin steel flues
    box(bm_cedar, -16.0, 2.0, 0.40, 5.6, 14.0, 23.0)
    add_pitched_roof(bm_tin, bm_cedar, -16.0, 2.0, 14.0, 23.0, 5.6, 8.2, ridge_axis="z")
    add_cylinder(bm_steel, 8.5, 5.0, -6.0, 2.6, 2.6, 6.2, axis="y", segs=12)
    add_cylinder(bm_steel, 8.5, 1.8, -6.0, 0.6, 2.6, 3.2, axis="y", segs=12)
    for lx, lz in ((6.5, -8.0), (10.5, -8.0), (6.5, -4.0), (10.5, -4.0)):
        box(bm_steel, lx - 0.2, lx + 0.2, 0.4, 6.2, lz - 0.2, lz + 0.2)
    add_cylinder(bm_steel, -13.0, 8.4, 8.0, 0.72, 0.54, 11.5, axis="y", segs=10)
    add_cylinder(bm_steel, -13.0, 8.4, 11.5, 0.64, 0.48, 9.8, axis="y", segs=10)
    # Snow-dusted stacked spruce pulpwood ricks
    for lz in (-20.0, -10.0, 4.0, 15.0):
        box(bm_logs, 8.5, 21.5, 0.4, 4.6, lz - 3.6, lz + 3.6)
    for wz in (-14.0, -8.0, -2.0, 4.0, 10.0):
        box(bm_glow, -18.1, 4.1, 3.0, 5.6, wz - 1.1, wz + 1.1)

    for bm in (bm_stone, bm_cedar, bm_tin, bm_steel, bm_logs, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("mill_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("mill_cedar", bm_cedar, mats["cedar"], root, uv_mode="keep")
    finish_bm_mesh("mill_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("mill_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    finish_bm_mesh("mill_logs", bm_logs, mats["logs"], root, uv_mode="keep")
    finish_bm_mesh("mill_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "saint-theophile-spruce-mill.raw.glb"), merge_by_material=False)


def build_beauce_sugar_shack_and_barn(out_dir: Path):
    """8. Traditional Quebec cabane a sucre (maple sugarbush house) & Beauce gambrel barn with tin roof."""
    reset_scene()
    root = make_group("BeauceSugarShackBarn")
    mats = make_mats()
    bm_stone, bm_cedar, bm_brick, bm_tin, bm_logs, bm_glow = (bmesh.new() for _ in range(6))

    box(bm_stone, -20.0, 20.0, -3.5, 0.35, -22.0, 22.0)
    # Classic Beauce cedar-and-brick barn with high standing-seam tin roof & cupola
    box(bm_stone, -16.0, -2.0, 0.35, 1.9, -17.0, 5.0)
    box(bm_cedar, -15.6, -2.4, 1.9, 7.2, -16.6, 4.6)
    add_pitched_roof(bm_tin, bm_cedar, -15.6, -2.4, -16.6, 4.6, 7.2, 12.6, ridge_axis="z", overhang=0.8)
    # Barn roof ventilator cupola
    box(bm_cedar, -10.5, -7.5, 11.8, 14.2, -7.5, -4.5)
    add_pitched_roof(bm_tin, bm_cedar, -10.5, -7.5, -7.5, -4.5, 14.2, 15.8, ridge_axis="z", overhang=0.35)
    # Traditional Quebec cabane a sucre (maple evaporator house) with steam vent cupola & stacked cordwood
    box(bm_cedar, 4.5, 16.5, 0.35, 4.8, -8.0, 10.0)
    add_pitched_roof(bm_tin, bm_cedar, 4.5, 16.5, -8.0, 10.0, 4.8, 8.2, ridge_axis="z", overhang=0.7)
    box(bm_cedar, 8.8, 12.2, 7.6, 9.6, -5.0, 6.0)
    add_pitched_roof(bm_tin, bm_cedar, 8.8, 12.2, -5.0, 6.0, 9.6, 10.6, ridge_axis="z", overhang=0.3)
    # Brick evaporator chimney + stacked snow-dusted maple cordwood
    box(bm_brick, 11.5, 13.0, 4.8, 12.2, 7.0, 8.5)
    box(bm_logs, 5.0, 16.0, 0.35, 3.0, 12.5, 18.5)
    box(bm_logs, -15.0, -4.0, 0.35, 2.8, 8.0, 14.5)
    for wz in (-12.0, -6.0, 0.0):
        box(bm_glow, -15.7, -2.3, 2.8, 4.8, wz - 0.9, wz + 0.9)
    for wz in (-4.0, 1.0, 6.0):
        box(bm_glow, 4.4, 16.6, 1.8, 3.6, wz - 0.85, wz + 0.85)

    for bm in (bm_stone, bm_cedar, bm_brick, bm_tin, bm_logs, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("sugar_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("sugar_cedar", bm_cedar, mats["cedar"], root, uv_mode="keep")
    finish_bm_mesh("sugar_brick", bm_brick, mats["brick"], root, uv_mode="keep")
    finish_bm_mesh("sugar_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("sugar_logs", bm_logs, mats["logs"], root, uv_mode="keep")
    finish_bm_mesh("sugar_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "beauce-sugar-shack-and-barn.raw.glb"), merge_by_material=False)


def build_riviere_du_loup_bridge(out_dir: Path):
    """9. 180 m riveted steel Warren through-truss bridge & Quebec greystone piers over Riviere du Loup."""
    reset_scene()
    root = make_group("RiviereDuLoupBridge")
    mats = make_mats()
    bm_stone, bm_steel = bmesh.new(), bmesh.new()

    x_r, x_l = -7.05, 2.85  # Strictly clear of Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58]!
    y_bot, y_top = -1.10, 9.60
    # Two 60 m Warren through-truss main spans (-60..0, 0..+60) + 30 m deck-girder approaches
    add_warren_truss_span(bm_steel, -60.0, 0.0, x_r, x_l, y_bot, y_top, panels=8)
    add_warren_truss_span(bm_steel, 0.0, 60.0, x_r, x_l, y_bot, y_top, panels=8)
    for za, zb in ((-88.0, -60.0), (60.0, 88.0)):
        for sx in (x_r + 0.35, -2.10, x_l - 0.35):
            box(bm_steel, sx - 0.30, sx + 0.30, y_bot - 2.15, y_bot, za, zb)
    # Three ice-breaker greystone river piers + massive bank abutments
    for pz in (-60.0, 0.0, 60.0):
        add_icebreaker_pier(bm_stone, pz, x_r, x_l, y_bot - 1.05, -22.0, half_z=2.2)
    for az0, az1 in ((-98.0, -86.0), (86.0, 98.0)):
        box(bm_stone, x_r - 1.8, x_l + 1.8, -22.0, y_bot - 0.05, az0, az1)

    for bm in (bm_stone, bm_steel):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("rdl_bridge_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("rdl_bridge_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    export_glb(str(out_dir / "riviere-du-loup-liniere-bridge.raw.glb"), merge_by_material=False)


def build_saint_come_timber_depot(out_dir: Path):
    """10. Beauce timber reload yard: cedar freight depot, overhead log gantry & snow-dusted pulpwood stacks."""
    reset_scene()
    root = make_group("SaintComeTimberDepot")
    mats = make_mats()
    bm_stone, bm_cedar, bm_tin, bm_steel, bm_logs, bm_glow = (bmesh.new() for _ in range(6))

    box(bm_stone, -24.0, 24.0, -3.5, 0.40, -28.0, 28.0)
    # Freight scale house & cedar timber depot
    box(bm_cedar, -18.0, -4.0, 0.40, 6.2, -20.0, -4.0)
    add_pitched_roof(bm_tin, bm_cedar, -18.0, -4.0, -20.0, -4.0, 6.2, 9.8, ridge_axis="z", overhang=0.9)
    # Open covered lumber drying shed
    for lz in (2.0, 9.0, 16.0, 23.0):
        for lx in (-17.5, -4.5):
            box(bm_cedar, lx - 0.3, lx + 0.3, 0.40, 6.0, lz - 0.3, lz + 0.3)
    add_pitched_roof(bm_tin, bm_cedar, -17.5, -4.5, 2.0, 23.0, 6.0, 8.6, ridge_axis="z", overhang=0.8)
    box(bm_logs, -16.0, -6.0, 0.40, 4.2, 4.0, 21.0)
    # Overhead steel log-loader gantry crane spanning snow-dusted spruce decks
    for gz in (-18.0, 14.0):
        for gx in (3.0, 18.5):
            box(bm_steel, gx - 0.42, gx + 0.42, 0.40, 11.2, gz - 0.42, gz + 0.42)
        box(bm_steel, 2.5, 19.0, 10.6, 11.6, gz - 0.45, gz + 0.45)
    for gx in (3.2, 18.3):
        box(bm_steel, gx - 0.35, gx + 0.35, 10.4, 11.4, -18.5, 14.5)
    box(bm_steel, 2.8, 18.8, 11.3, 12.2, -4.0, -1.5)
    for lz in (-14.0, -4.0, 6.0, 17.0):
        box(bm_logs, 4.8, 16.8, 0.40, 4.4, lz - 3.6, lz + 3.6)
    for wz in (-16.0, -12.0, -8.0):
        box(bm_glow, -18.1, -3.9, 2.2, 4.4, wz - 1.0, wz + 1.0)

    for bm in (bm_stone, bm_cedar, bm_tin, bm_steel, bm_logs, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("stcome_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("stcome_cedar", bm_cedar, mats["cedar"], root, uv_mode="keep")
    finish_bm_mesh("stcome_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("stcome_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    finish_bm_mesh("stcome_logs", bm_logs, mats["logs"], root, uv_mode="keep")
    finish_bm_mesh("stcome_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "saint-come-timber-depot.raw.glb"), merge_by_material=False)


def build_saint_georges_chaudiere_bridge(out_dir: Path):
    """11. HERO 260 m Chaudiere River Steel Warren Through-Truss & Brise-Glace Greystone Pier Bridge."""
    reset_scene()
    root = make_group("SaintGeorgesChaudiereBridge")
    mats = make_mats()
    bm_stone, bm_steel = bmesh.new(), bmesh.new()

    x_r, x_l = -7.15, 2.95  # Strictly clear of Track 1 [-1.62..+1.62] & Track 2 [-5.82..-2.58]!
    y_bot, y_top = -1.12, 10.60
    # Three 64 m riveted Warren through-truss river spans (-96..-32, -32..+32, +32..+96)
    add_warren_truss_span(bm_steel, -96.0, -32.0, x_r, x_l, y_bot, y_top, panels=8)
    add_warren_truss_span(bm_steel, -32.0, 32.0, x_r, x_l, y_bot, y_top, panels=8)
    add_warren_truss_span(bm_steel, 32.0, 96.0, x_r, x_l, y_bot, y_top, panels=8)
    # 34 m riveted plate-girder approach spans (-130..-96, +96..+130)
    for za, zb in ((-130.0, -96.0), (96.0, 130.0)):
        for sx in (x_r + 0.35, -2.10, x_l - 0.35):
            box(bm_steel, sx - 0.34, sx + 0.34, y_bot - 2.35, y_bot, za, zb)
            box(bm_steel, sx - 0.52, sx + 0.52, y_bot - 0.22, y_bot + 0.04, za, zb)
        for z in range(int(za) + 4, int(zb), 6):
            box(bm_steel, x_r + 0.35, x_l - 0.35, y_bot - 1.95, y_bot - 0.45, z - 0.14, z + 0.14)
    # Four monumental Chaudiere brise-glace (ice-breaker) Quebec greystone piers + massive shore abutments
    for pz in (-96.0, -32.0, 32.0, 96.0):
        add_icebreaker_pier(bm_stone, pz, x_r, x_l, y_bot - 1.05, -24.0, half_z=2.7)
    for az0, az1 in ((-142.0, -128.0), (128.0, 142.0)):
        box(bm_stone, x_r - 2.2, x_l + 2.2, -24.0, y_bot - 0.05, az0, az1)
        box(bm_stone, x_r - 2.6, x_l + 2.6, y_bot - 0.50, y_bot + 0.12, az0 - 0.4, az1 + 0.4)

    for bm in (bm_stone, bm_steel):
        apply_metric_box_uv(bm, 0.22)
    finish_bm_mesh("chaudiere_bridge_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("chaudiere_bridge_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    export_glb(str(out_dir / "saint-georges-chaudiere-bridge.raw.glb"), merge_by_material=False)


def build_beauce_brick_textile_mill(out_dir: Path):
    """12. Historic 19th-century Saint-Georges red kiln-brick riverside mill & brick smokestack."""
    reset_scene()
    root = make_group("BeauceBrickTextileMill")
    mats = make_mats()
    bm_stone, bm_brick, bm_tin, bm_steel, bm_glow = (bmesh.new() for _ in range(5))

    # Riverbank greystone foundation plunging -5.0 m
    box(bm_stone, -20.0, 20.0, -5.0, 1.8, -24.0, 24.0)
    # Four-story Beauce kiln-brick mill hall with stair tower & clerestory monitor
    box(bm_brick, -16.0, 8.0, 1.8, 13.8, -20.0, 16.0)
    box(bm_stone, -16.3, 8.3, 6.2, 6.6, -20.3, 16.3)
    box(bm_stone, -16.3, 8.3, 13.4, 14.0, -20.3, 16.3)
    add_pitched_roof(bm_tin, bm_brick, -16.0, 8.0, -20.0, 16.0, 13.8, 18.2, ridge_axis="z", overhang=0.8)
    # Corner bell/stair tower
    box(bm_brick, 5.0, 12.5, 1.8, 19.6, -20.5, -13.0)
    add_pitched_roof(bm_tin, bm_brick, 5.0, 12.5, -20.5, -13.0, 19.6, 23.8, ridge_axis="z", overhang=0.6)
    # Tall tapered red-brick industrial smokestack with stone collar
    add_cylinder(bm_brick, 14.0, 1.8, 12.0, 2.2, 1.25, 25.0, axis="y", segs=12)
    add_cylinder(bm_stone, 14.0, 26.2, 12.0, 1.45, 1.45, 0.9, axis="y", segs=12)
    # Boiler house annex + warm multi-story factory windows
    box(bm_brick, 8.0, 17.0, 1.8, 7.6, -4.0, 16.0)
    add_pitched_roof(bm_tin, bm_brick, 8.0, 17.0, -4.0, 16.0, 7.6, 10.4, ridge_axis="z")
    for floor_y in (3.2, 7.2, 10.6):
        for wz in (-16.0, -10.5, -5.0, 0.5, 6.0, 11.5):
            box(bm_glow, -16.1, 8.1, floor_y, floor_y + 2.1, wz - 1.2, wz + 1.2)
    box(bm_steel, -16.4, 8.4, 18.0, 18.6, -18.0, 14.0)

    for bm in (bm_stone, bm_brick, bm_tin, bm_steel, bm_glow):
        apply_metric_box_uv(bm, 0.25)
    finish_bm_mesh("beauce_mill_stone", bm_stone, mats["stone"], root, uv_mode="keep")
    finish_bm_mesh("beauce_mill_brick", bm_brick, mats["brick"], root, uv_mode="keep")
    finish_bm_mesh("beauce_mill_tin", bm_tin, mats["tin"], root, uv_mode="keep")
    finish_bm_mesh("beauce_mill_steel", bm_steel, mats["steel"], root, uv_mode="keep")
    finish_bm_mesh("beauce_mill_glow", bm_glow, mats["glow"], root, uv_mode="keep")
    export_glb(str(out_dir / "beauce-brick-textile-mill.raw.glb"), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_jackman_moose_river_bridge(out_dir)
    build_boundary_tunnel_portal(out_dir, "boundary-mountains-south-portal", flip_z=False)
    build_boundary_tunnel_portal(out_dir, "boundary-mountains-north-portal", flip_z=True)
    build_sandy_bay_snow_shed(out_dir)
    build_us_cbp_customs_post(out_dir)
    build_cbsa_armstrong_customs_station(out_dir)
    build_saint_theophile_spruce_mill(out_dir)
    build_beauce_sugar_shack_and_barn(out_dir)
    build_riviere_du_loup_bridge(out_dir)
    build_saint_come_timber_depot(out_dir)
    build_saint_georges_chaudiere_bridge(out_dir)
    build_beauce_brick_textile_mill(out_dir)
    print(f"Built 12 raw landmarks in {out_dir}")


if __name__ == "__main__":
    main()
