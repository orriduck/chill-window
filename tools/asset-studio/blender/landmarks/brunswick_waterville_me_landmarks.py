"""Dedicated per-leg Midcoast & Kennebec Valley landmarks (`brunswick-waterville-me`).

Generates 14 sculpted Blender 5.3 + Meshopt GLBs directly into
`src/generated/lines/brunswick-waterville-me/landmarks/`:

  Upgraded historic river bridges (`anchor='rail'`, exact existing `pastM`):
   1. androscoggin-river-brunswick-bridge.glb -- 280 m Brunswick-Topsham truss & girder bridge (km 1.76)
   2. augusta-kennebec-rail-bridge.glb        -- 404 m Maine Central Kennebec River bridge, Augusta (km 54.24)
   3. sebasticook-river-winslow-bridge.glb    --  84 m riveted plate-girder bridge, Winslow (km 82.21)
   4. ticonic-kennebec-waterville-bridge.glb  -- 196 m Ticonic through-truss rail bridge, Waterville (km 83.43)

  New Kennebec Valley historic mills, depots, farms & river landmarks (`anchor='ground'`):
   5. cabot-mill-brunswick.glb                -- Historic brick Cabot Mill textile complex (km 1.52)
   6. bowdoinham-cathance-wharf.glb           -- Cathance River timber freight shed & granite wharf (km 12.78)
   7. rural-maine-barn-farmstead.glb          -- Connected New England red barn, clapboard farmhouse & silo (km 28.40)
   8. gardiner-cobbossee-paper-mill.glb       -- Gardiner "Paper City" brick mill & smokestack (km 43.38)
   9. hallowell-granite-wharf-block.glb       -- Hallowell granite commercial row & slate gable (km 49.65)
  10. edwards-mill-augusta.glb                -- Edwards Manufacturing brick cotton mill & clock tower (km 53.82)
  11. kennebec-arsenal-augusta.glb            -- 1828 Kennebec Arsenal Hallowell granite storehouse (km 54.68)
  12. winslow-paper-mill-complex.glb          -- Winslow paper mill complex & twin smokestacks (km 82.46)
  13. two-cent-footbridge-waterville.glb      -- 1901 Two Cent suspension footbridge tribute (km 83.68)
  14. maine-central-freight-house-waterville.glb -- Waterville MEC brick freight house, apron & water tower (km 84.05)

Every mesh carries metric box-projected UVs (`UVMap`) and named materials matching the
10 lazy 2048x2048 UASTC KTX2 PBR families:
  - `kennebec_mill_brick`
  - `hallowell_granite_ashlar`
  - `maine_bridge_steel`
  - `new_england_clapboard`
  - `red_barn_siding`
  - `kennebec_slate_roof`
  - `mill_timber_plank`
  - `standing_seam_copper_tin`
  - `kennebec_granite_bluff`
  - `cobblestone_yard_apron`
  - `warm_window_glow` (emissive warm interior panes)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (northbound Brunswick -> Augusta -> Winslow -> Waterville)
  +X = left of rail (+flatLeft, west side)
  -X = right of rail (-flatLeft, east side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; ground plinth extends to y = -6.0 m)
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


def apply_box_uv(bm, scale=0.25):
    """Assign world-space metric box-projected UVs so 2K KTX2 PBR textures stay crisp and unstretched."""
    bm.normal_update()
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ay >= ax and ay >= az:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
            elif ax >= ay and ax >= az:
                loop[uv_layer].uv = (co.z * scale, co.y * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)


def finish_uv_mesh(name, bm, mat, parent, uv_scale=0.25):
    apply_box_uv(bm, scale=uv_scale)
    finish_bm_mesh(name, bm, mat, parent, uv_scale=uv_scale)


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


def add_cone(bm, cx, cy, cz, r0, height, segs=12):
    ring = [
        bm.verts.new((cx + r0 * math.cos(2 * math.pi * i / segs), cy, cz + r0 * math.sin(2 * math.pi * i / segs)))
        for i in range(segs)
    ]
    apex = bm.verts.new((cx, cy + height, cz))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring[i], ring[j], apex))
    bm.faces.new(tuple(reversed(ring)))


def add_pitched_roof(bm_roof, bm_wall, x0, x1, z0, z1, y_eave, y_ridge, ridge_axis="z", overhang=0.55, thick=0.22):
    if ridge_axis == "z":
        xm = 0.5 * (x0 + x1)
        rx0, rx1, rz0, rz1 = x0 - overhang, x1 + overhang, z0 - overhang, z1 + overhang
        for xa, xb, ya, yb in ((rx0, xm, y_eave, y_ridge), (xm, rx1, y_ridge, y_eave)):
            v = [
                bm_roof.verts.new(pt)
                for pt in (
                    (xa, ya, rz0), (xb, yb, rz0), (xb, yb, rz1), (xa, ya, rz1),
                    (xa, ya - thick, rz0), (xb, yb - thick, rz0), (xb, yb - thick, rz1), (xa, ya - thick, rz1),
                )
            ]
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
            v = [
                bm_roof.verts.new(pt)
                for pt in (
                    (rx0, ya, za), (rx1, ya, za), (rx1, yb, zb), (rx0, yb, zb),
                    (rx0, ya - thick, za), (rx1, ya - thick, za), (rx1, yb - thick, zb), (rx0, yb - thick, zb),
                )
            ]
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


def add_window_grid(bm_win, x_face, z_start, z_end, y_floors, w=1.25, h=1.85, step=3.6, normal_sign=1.0):
    xo = x_face + normal_sign * 0.08
    z = z_start
    while z <= z_end + 1e-4:
        for y0 in y_floors:
            box(bm_win, min(x_face, xo), max(x_face, xo), y0, y0 + h, z - w * 0.5, z + w * 0.5)
        z += step


def add_window_grid_z(bm_win, z_face, x_start, x_end, y_floors, w=1.25, h=1.85, step=3.6, normal_sign=1.0):
    zo = z_face + normal_sign * 0.08
    x = x_start
    while x <= x_end + 1e-4:
        for y0 in y_floors:
            box(bm_win, x - w * 0.5, x + w * 0.5, y0, y0 + h, min(z_face, zo), max(z_face, zo))
        x += step


def make_materials():
    return {
        "brick": make_pbr_material("kennebec_mill_brick", "#8a4232", roughness=0.80),
        "granite": make_pbr_material("hallowell_granite_ashlar", "#a3a09a", roughness=0.78),
        "steel": make_pbr_material("maine_bridge_steel", "#35404a", roughness=0.58, metallic=0.62),
        "clapboard": make_pbr_material("new_england_clapboard", "#d8d2c6", roughness=0.72),
        "barn": make_pbr_material("red_barn_siding", "#7a261f", roughness=0.80),
        "slate": make_pbr_material("kennebec_slate_roof", "#333944", roughness=0.68),
        "timber": make_pbr_material("mill_timber_plank", "#6d5743", roughness=0.84),
        "tin": make_pbr_material("standing_seam_copper_tin", "#485458", roughness=0.45, metallic=0.55),
        "bluff": make_pbr_material("kennebec_granite_bluff", "#6f6d66", roughness=0.88),
        "cobble": make_pbr_material("cobblestone_yard_apron", "#74716a", roughness=0.72),
        "win": make_pbr_material("warm_window_glow", "#f2cf8d", roughness=0.22, metallic=0.10, emissive_hex="#e8b86a", emission_strength=1.4),
    }


def add_cutwater_pier(bm_stone, x_left, x_right, z_center, pier_depth=18.0, half_z=1.70, cap_y=-2.50):
    box(bm_stone, x_right - 1.6, x_left + 1.6, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_stone, x_right - 2.0, x_left + 2.0, cap_y - 0.65, cap_y + 0.16, z_center - half_z - 0.34, z_center + half_z + 0.34)
    for cx in (x_left + 1.6, x_right - 1.6):
        add_cylinder(bm_stone, cx, -pier_depth, z_center, half_z * 0.94, half_z * 0.84, pier_depth + cap_y - 0.55, axis="y", segs=10)


def add_abutment(bm_stone, x_left, x_right, z_face, direction, depth=15.0, len_z=6.2):
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_stone, x_right - 2.6, x_left + 2.6, -depth, -1.05, za, zb)
    box(bm_stone, x_right - 3.0, x_right - 1.4, -depth, 1.15, za, zb)
    box(bm_stone, x_left + 1.4, x_left + 3.0, -depth, 1.15, za, zb)


def add_deck_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-3.10, y_top=-1.05, stiff_step=6.5):
    for gx in (x_left - 1.10, x_left - 3.30, x_right + 3.30, x_right + 1.10):
        box(bm_steel, gx - 0.20, gx + 0.20, y_bot, y_top, za, zb)
        box(bm_steel, gx - 0.36, gx + 0.36, y_top - 0.14, y_top, za, zb)
        box(bm_steel, gx - 0.36, gx + 0.36, y_bot - 0.12, y_bot + 0.08, za, zb)
    for xs in (x_left + 0.18, x_right - 0.18):
        box(bm_steel, xs - 0.14, xs + 0.14, y_bot + 0.30, y_top + 0.18, za, zb)
        box(bm_steel, xs - 0.05, xs + 0.05, 0.98, 1.08, za, zb)
        box(bm_steel, xs - 0.04, xs + 0.04, 0.44, 0.52, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.06, xs + 0.06, y_top - 0.10, 1.08, zc - 0.06, zc + 0.06)
            box(bm_steel, x_right - 0.10, x_left + 0.10, y_bot + 0.20, y_bot + 0.46, zc - 0.12, zc + 0.12)
            zc += stiff_step


def add_through_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-2.25, y_top=1.78, stiff_step=5.0):
    for xs in (x_left + 0.26, x_right - 0.26):
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.46, xs + 0.46, y_top - 0.14, y_top + 0.10, za, zb)
        box(bm_steel, xs - 0.46, xs + 0.46, y_bot - 0.10, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.38, xs + 0.38, y_bot + 0.06, y_top - 0.06, zc - 0.12, zc + 0.12)
            add_beam_between(bm_steel, (xs, -1.05, zc), (xs + (-0.42 if xs > 0 else 0.42), 1.55, zc), 0.12, 0.14)
            zc += stiff_step


def add_warren_through_truss_span(bm_steel, x_left, x_right, za, zb, panels=6, y_bot=-1.20, y_top=7.30):
    span = zb - za
    dz = span / panels
    x_l = x_left + 0.42
    x_r = x_right - 0.42
    for xs in (x_l, x_r):
        box(bm_steel, xs - 0.25, xs + 0.25, y_bot - 0.22, y_bot + 0.22, za, zb)
        box(bm_steel, xs - 0.25, xs + 0.25, y_top - 0.22, y_top + 0.22, za + dz, zb - dz)
        add_beam_between(bm_steel, (xs, y_bot, za), (xs, y_top, za + dz), 0.36, 0.40)
        add_beam_between(bm_steel, (xs, y_top, zb - dz), (xs, y_bot, zb), 0.36, 0.40)
        for i in range(1, panels):
            zp = za + i * dz
            box(bm_steel, xs - 0.15, xs + 0.15, y_bot, y_top, zp - 0.15, zp + 0.15)
        for i in range(1, panels - 1):
            z0 = za + i * dz
            z1 = za + (i + 1) * dz
            if i % 2 == 1:
                add_beam_between(bm_steel, (xs, y_top, z0), (xs, y_bot, z1), 0.22, 0.24)
            else:
                add_beam_between(bm_steel, (xs, y_bot, z0), (xs, y_top, z1), 0.22, 0.24)
    for i in range(1, panels):
        zp = za + i * dz
        box(bm_steel, x_r, x_l, y_top - 0.20, y_top + 0.20, zp - 0.18, zp + 0.18)
        if i < panels - 1:
            znext = za + (i + 1) * dz
            add_beam_between(bm_steel, (x_l, y_top, zp), (x_r, y_top, znext), 0.14, 0.14)
            add_beam_between(bm_steel, (x_r, y_top, zp), (x_l, y_top, znext), 0.14, 0.14)
    for i in range(panels + 1):
        zp = za + i * dz
        box(bm_steel, x_r - 0.15, x_l + 0.15, -2.15, -1.20, zp - 0.18, zp + 0.18)


def build_truss_river_bridge(out_path: Path, name: str, half_len: float, truss_spans, deck_spans, pier_zs):
    reset_scene()
    root = make_group(name)
    m = make_materials()
    bm_steel, bm_stone, bm_deck = bmesh.new(), bmesh.new(), bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    for za, zb in deck_spans:
        add_deck_plate_girder(bm_steel, x_left, x_right, za, zb)
    for za, zb, panels in truss_spans:
        add_warren_through_truss_span(bm_steel, x_left, x_right, za, zb, panels=panels)
    for pz in pier_zs:
        add_cutwater_pier(bm_stone, x_left, x_right, pz, pier_depth=18.0, half_z=1.75, cap_y=-2.25)
    add_abutment(bm_stone, x_left, x_right, z_min, -1)
    add_abutment(bm_stone, x_left, x_right, z_max, 1)

    finish_uv_mesh(f"{name}_Steel", bm_steel, m["steel"], root, uv_scale=0.35)
    finish_uv_mesh(f"{name}_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh(f"{name}_Deck", bm_deck, m["timber"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_girder_bridge(out_path: Path, name: str, half_len: float, pier_zs):
    reset_scene()
    root = make_group(name)
    m = make_materials()
    bm_steel, bm_stone, bm_deck = bmesh.new(), bmesh.new(), bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    add_through_plate_girder(bm_steel, x_left, x_right, z_min, z_max)
    for pz in pier_zs:
        add_cutwater_pier(bm_stone, x_left, x_right, pz, pier_depth=15.0, half_z=1.45, cap_y=-2.25)
    add_abutment(bm_stone, x_left, x_right, z_min, -1, depth=13.0, len_z=5.0)
    add_abutment(bm_stone, x_left, x_right, z_max, 1, depth=13.0, len_z=5.0)

    finish_uv_mesh(f"{name}_Steel", bm_steel, m["steel"], root, uv_scale=0.35)
    finish_uv_mesh(f"{name}_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh(f"{name}_Deck", bm_deck, m["timber"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_cabot_mill(out_path: Path):
    """Historic Cabot Mill brick textile complex along the Androscoggin River in Brunswick."""
    reset_scene()
    root = make_group("Cabot_Mill_Brunswick")
    m = make_materials()
    bm_brick, bm_stone, bm_slate, bm_tin, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Heavy granite river foundation (-6..+2.2 m)
    box(bm_stone, -13.0, 13.0, -6.0, 2.2, -31.0, 31.0)
    # Main 4-story brick mill hall
    box(bm_brick, -11.5, 11.5, 2.2, 16.5, -29.0, 29.0)
    # Stone stringcourses
    for y in (5.6, 9.2, 12.8, 16.3):
        box(bm_stone, -11.8, 11.8, y - 0.16, y + 0.16, -29.3, 29.3)
    # Slate pitched roof + central clerestory monitor
    add_pitched_roof(bm_slate, bm_brick, -11.5, 11.5, -29.0, 29.0, 16.5, 21.6, ridge_axis="z", overhang=0.7)
    box(bm_brick, -3.8, 3.8, 20.6, 23.0, -22.0, 22.0)
    add_pitched_roof(bm_tin, bm_brick, -3.8, 3.8, -22.0, 22.0, 23.0, 24.4, ridge_axis="z", overhang=0.4)
    # Iconic stair/clock tower on river face
    box(bm_brick, 11.0, 17.5, -6.0, 27.5, -4.5, 4.5)
    box(bm_stone, 10.7, 17.8, 26.9, 27.7, -4.8, 4.8)
    add_cone(bm_tin, 14.25, 27.7, 0.0, 5.2, 6.2, segs=4)
    # Window grids along both sides
    for sgn, xf in ((-1, -11.5), (1, 11.5)):
        add_window_grid(bm_win, xf, -25.0, 25.0, (3.2, 6.7, 10.2, 13.7), w=1.4, h=2.0, step=4.0, normal_sign=sgn)
    add_window_grid(bm_win, 17.5, -2.0, 2.0, (8.0, 13.0, 18.0, 23.0), w=1.5, h=2.2, step=4.0, normal_sign=1)

    finish_uv_mesh("Cabot_Brick", bm_brick, m["brick"], root, uv_scale=0.22)
    finish_uv_mesh("Cabot_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Cabot_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_uv_mesh("Cabot_Tin", bm_tin, m["tin"], root, uv_scale=0.30)
    finish_uv_mesh("Cabot_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_bowdoinham_wharf(out_path: Path):
    """Historic Bowdoinham timber freight shed & granite wharf on the Cathance River."""
    reset_scene()
    root = make_group("Bowdoinham_Cathance_Wharf")
    m = make_materials()
    bm_timber, bm_stone, bm_clap, bm_slate, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -10.0, 10.0, -6.0, 0.4, -18.0, 18.0)
    box(bm_timber, -10.8, 10.8, 0.4, 1.0, -19.0, 19.0)
    for z in range(-16, 17, 4):
        add_cylinder(bm_timber, 10.2, -6.0, z, 0.24, 0.24, 7.6, axis="y", segs=8)
    box(bm_clap, -6.5, 4.5, 1.0, 7.2, -13.0, 13.0)
    add_pitched_roof(bm_slate, bm_clap, -6.5, 4.5, -13.0, 13.0, 7.2, 10.8, ridge_axis="z", overhang=0.65)
    add_window_grid(bm_win, 4.5, -10.0, 10.0, (2.4,), w=1.4, h=1.8, step=5.0, normal_sign=1)
    add_window_grid(bm_win, -6.5, -10.0, 10.0, (2.4,), w=1.4, h=1.8, step=5.0, normal_sign=-1)

    finish_uv_mesh("Wharf_Timber", bm_timber, m["timber"], root, uv_scale=0.30)
    finish_uv_mesh("Wharf_Granite", bm_stone, m["granite"], root, uv_scale=0.22)
    finish_uv_mesh("Wharf_Clapboard", bm_clap, m["clapboard"], root, uv_scale=0.28)
    finish_uv_mesh("Wharf_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_uv_mesh("Wharf_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_rural_barn_farmstead(out_path: Path):
    """Connected New England red vertical-board barn, white clapboard farmhouse & silo."""
    reset_scene()
    root = make_group("Rural_Maine_Barn_Farmstead")
    m = make_materials()
    bm_barn, bm_clap, bm_slate, bm_tin, bm_stone, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -16.0, 16.0, -6.0, 0.5, -20.0, 20.0)
    # Main red barn
    box(bm_barn, -7.5, 7.5, 0.5, 8.2, -16.0, 2.0)
    add_pitched_roof(bm_slate, bm_barn, -7.5, 7.5, -16.0, 2.0, 8.2, 13.8, ridge_axis="z", overhang=0.6)
    # Cupola
    box(bm_clap, -1.6, 1.6, 13.2, 15.6, -8.6, -5.4)
    add_cone(bm_tin, 0.0, 15.6, -7.0, 2.3, 2.1, segs=4)
    # Cylindrical farm silo
    add_cylinder(bm_tin, -10.5, 0.5, -12.0, 2.6, 2.6, 14.5, axis="y", segs=16)
    add_cone(bm_tin, -10.5, 15.0, -12.0, 2.8, 3.0, segs=16)
    # Connector shed ("backhouse") + farmhouse
    box(bm_clap, -4.0, 4.0, 0.5, 5.2, 2.0, 8.0)
    add_pitched_roof(bm_slate, bm_clap, -4.0, 4.0, 2.0, 8.0, 5.2, 7.6, ridge_axis="z", overhang=0.45)
    box(bm_clap, -5.5, 5.5, 0.5, 7.0, 8.0, 17.5)
    add_pitched_roof(bm_slate, bm_clap, -5.5, 5.5, 8.0, 17.5, 7.0, 10.6, ridge_axis="x", overhang=0.55)
    add_window_grid(bm_win, 5.5, 10.0, 15.5, (1.8, 4.4), w=1.0, h=1.5, step=2.8, normal_sign=1)
    add_window_grid(bm_win, -5.5, 10.0, 15.5, (1.8, 4.4), w=1.0, h=1.5, step=2.8, normal_sign=-1)

    finish_uv_mesh("Farm_Barn", bm_barn, m["barn"], root, uv_scale=0.25)
    finish_uv_mesh("Farm_Clapboard", bm_clap, m["clapboard"], root, uv_scale=0.28)
    finish_uv_mesh("Farm_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_uv_mesh("Farm_Tin", bm_tin, m["tin"], root, uv_scale=0.32)
    finish_uv_mesh("Farm_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Farm_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_gardiner_paper_mill(out_path: Path):
    """Gardiner 'Paper City' brick mill & tall tapered smokestack at Cobbosseecontee Stream."""
    reset_scene()
    root = make_group("Gardiner_Cobbossee_Paper_Mill")
    m = make_materials()
    bm_brick, bm_stone, bm_slate, bm_timber, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -13.0, 13.0, -6.0, 1.8, -24.0, 24.0)
    box(bm_brick, -10.5, 10.5, 1.8, 13.6, -21.0, 16.0)
    add_pitched_roof(bm_slate, bm_brick, -10.5, 10.5, -21.0, 16.0, 13.6, 17.8, ridge_axis="z", overhang=0.6)
    # Boiler house + tall tapered brick smokestack
    box(bm_brick, -7.0, 8.0, 1.8, 9.2, 16.0, 23.0)
    add_cylinder(bm_brick, 2.5, 1.8, 20.5, 2.3, 1.25, 34.0, axis="y", segs=16)
    box(bm_stone, 0.9, 4.1, 35.0, 36.2, 18.9, 22.1)
    # Timber sluice wing
    box(bm_timber, -12.8, -10.5, -4.0, 4.0, -14.0, 12.0)
    for sgn, xf in ((-1, -10.5), (1, 10.5)):
        add_window_grid(bm_win, xf, -17.0, 13.0, (3.2, 6.8, 10.2), w=1.4, h=2.0, step=4.2, normal_sign=sgn)

    finish_uv_mesh("Gardiner_Brick", bm_brick, m["brick"], root, uv_scale=0.22)
    finish_uv_mesh("Gardiner_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Gardiner_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_uv_mesh("Gardiner_Timber", bm_timber, m["timber"], root, uv_scale=0.28)
    finish_uv_mesh("Gardiner_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_hallowell_granite_block(out_path: Path):
    """Hallowell dressed-granite commercial row & riverside quay sheds."""
    reset_scene()
    root = make_group("Hallowell_Granite_Wharf_Block")
    m = make_materials()
    bm_granite, bm_brick, bm_slate, bm_cobble, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_cobble, -11.0, 11.0, -6.0, 0.5, -24.0, 24.0)
    box(bm_granite, -7.8, 7.8, 0.5, 11.6, -21.0, -3.0)
    add_pitched_roof(bm_slate, bm_granite, -7.8, 7.8, -21.0, -3.0, 11.6, 15.2, ridge_axis="z", overhang=0.5)
    box(bm_brick, -7.4, 7.4, 0.5, 10.4, -3.0, 14.0)
    add_pitched_roof(bm_slate, bm_brick, -7.4, 7.4, -3.0, 14.0, 10.4, 13.8, ridge_axis="z", overhang=0.5)
    box(bm_granite, -6.8, 6.8, 0.5, 8.8, 14.0, 22.0)
    add_pitched_roof(bm_slate, bm_granite, -6.8, 6.8, 14.0, 22.0, 8.8, 11.6, ridge_axis="z", overhang=0.5)
    for sgn, xf in ((-1, -7.8), (1, 7.8)):
        add_window_grid(bm_win, xf, -18.0, -6.0, (2.2, 5.6, 8.8), w=1.25, h=1.8, step=3.8, normal_sign=sgn)
    for sgn, xf in ((-1, -7.4), (1, 7.4)):
        add_window_grid(bm_win, xf, -1.0, 12.0, (2.2, 5.4, 8.2), w=1.2, h=1.7, step=3.6, normal_sign=sgn)

    finish_uv_mesh("Hallowell_Granite", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_uv_mesh("Hallowell_Brick", bm_brick, m["brick"], root, uv_scale=0.24)
    finish_uv_mesh("Hallowell_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_uv_mesh("Hallowell_Cobble", bm_cobble, m["cobble"], root, uv_scale=0.28)
    finish_uv_mesh("Hallowell_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_edwards_mill_augusta(out_path: Path):
    """Historic Edwards Manufacturing Co. cotton mill complex beside the Kennebec in Augusta."""
    reset_scene()
    root = make_group("Edwards_Mill_Augusta")
    m = make_materials()
    bm_brick, bm_stone, bm_slate, bm_tin, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -13.5, 13.5, -6.0, 2.0, -34.0, 34.0)
    box(bm_brick, -11.5, 11.5, 2.0, 18.2, -32.0, 32.0)
    for y in (5.8, 9.8, 13.8, 18.0):
        box(bm_stone, -11.8, 11.8, y - 0.16, y + 0.16, -32.3, 32.3)
    add_pitched_roof(bm_slate, bm_brick, -11.5, 11.5, -32.0, 32.0, 18.2, 22.8, ridge_axis="z", overhang=0.65)
    # Twin stair towers
    for tz in (-20.0, 20.0):
        box(bm_brick, -15.5, -11.0, -6.0, 26.0, tz - 3.6, tz + 3.6)
        add_cone(bm_tin, -13.25, 26.0, tz, 4.2, 4.8, segs=4)
    for sgn, xf in ((-1, -11.5), (1, 11.5)):
        add_window_grid(bm_win, xf, -28.0, 28.0, (3.2, 7.0, 10.8, 14.6), w=1.45, h=2.1, step=4.2, normal_sign=sgn)

    finish_uv_mesh("Edwards_Brick", bm_brick, m["brick"], root, uv_scale=0.22)
    finish_uv_mesh("Edwards_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Edwards_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_uv_mesh("Edwards_Tin", bm_tin, m["tin"], root, uv_scale=0.30)
    finish_uv_mesh("Edwards_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_kennebec_arsenal_augusta(out_path: Path):
    """1828 Kennebec Arsenal (National Historic Landmark) Hallowell granite storehouse complex."""
    reset_scene()
    root = make_group("Kennebec_Arsenal_Augusta")
    m = make_materials()
    bm_granite, bm_bluff, bm_slate, bm_tin, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_bluff, -18.0, 18.0, -6.0, 0.8, -28.0, 28.0)
    # Main granite arsenal storehouse
    box(bm_granite, -9.5, 9.5, 0.8, 13.4, -21.0, 21.0)
    box(bm_granite, -10.2, 10.2, 13.0, 13.8, -21.6, 21.6)
    add_pitched_roof(bm_slate, bm_granite, -9.5, 9.5, -21.0, 21.0, 13.8, 18.2, ridge_axis="z", overhang=0.65)
    # Flanking magazine pavilion
    box(bm_granite, 11.0, 16.5, 0.8, 7.6, -12.0, 12.0)
    add_pitched_roof(bm_tin, bm_granite, 11.0, 16.5, -12.0, 12.0, 7.6, 10.2, ridge_axis="z", overhang=0.45)
    for sgn, xf in ((-1, -9.5), (1, 9.5)):
        add_window_grid(bm_win, xf, -17.0, 17.0, (2.6, 6.4, 9.8), w=1.35, h=2.0, step=4.2, normal_sign=sgn)

    finish_uv_mesh("Arsenal_Granite", bm_granite, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Arsenal_Bluff", bm_bluff, m["bluff"], root, uv_scale=0.22)
    finish_uv_mesh("Arsenal_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_uv_mesh("Arsenal_Tin", bm_tin, m["tin"], root, uv_scale=0.30)
    finish_uv_mesh("Arsenal_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_winslow_paper_mill(out_path: Path):
    """Historic Winslow paper mill complex with twin smokestacks near the Sebasticook confluence."""
    reset_scene()
    root = make_group("Winslow_Paper_Mill_Complex")
    m = make_materials()
    bm_brick, bm_steel, bm_stone, bm_tin, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -16.0, 16.0, -6.0, 1.5, -34.0, 34.0)
    box(bm_brick, -12.5, 12.5, 1.5, 14.8, -28.0, 18.0)
    add_pitched_roof(bm_tin, bm_brick, -12.5, 12.5, -28.0, 18.0, 14.8, 17.8, ridge_axis="z", overhang=0.5)
    # Pulp digester tower
    box(bm_steel, -6.5, 6.5, 1.5, 25.0, 18.0, 30.0)
    box(bm_tin, -7.2, 7.2, 24.6, 25.6, 17.3, 30.7)
    # Twin tall industrial smokestacks
    for sx in (-6.0, 6.0):
        add_cylinder(bm_brick, sx, 1.5, -30.5, 2.5, 1.35, 38.0, axis="y", segs=16)
        box(bm_stone, sx - 1.7, sx + 1.7, 38.6, 39.8, -32.2, -28.8)
    for sgn, xf in ((-1, -12.5), (1, 12.5)):
        add_window_grid(bm_win, xf, -24.0, 14.0, (3.2, 7.4, 11.2), w=1.6, h=2.1, step=4.8, normal_sign=sgn)

    finish_uv_mesh("Winslow_Brick", bm_brick, m["brick"], root, uv_scale=0.22)
    finish_uv_mesh("Winslow_Steel", bm_steel, m["steel"], root, uv_scale=0.30)
    finish_uv_mesh("Winslow_Granite", bm_stone, m["granite"], root, uv_scale=0.20)
    finish_uv_mesh("Winslow_Tin", bm_tin, m["tin"], root, uv_scale=0.28)
    finish_uv_mesh("Winslow_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_two_cent_footbridge(out_path: Path):
    """1901 Two Cent Bridge wire-cable suspension pedestrian footbridge between Waterville & Winslow."""
    reset_scene()
    root = make_group("Two_Cent_Footbridge_Waterville")
    m = make_materials()
    bm_steel, bm_stone, bm_timber = bmesh.new(), bmesh.new(), bmesh.new()

    span_half = 42.0
    tower_z = 26.0
    deck_y = 6.5
    tower_top = 20.5
    # Granite shore piers
    for tz in (-tower_z, tower_z):
        box(bm_stone, -3.4, 3.4, -6.0, deck_y + 0.4, tz - 2.2, tz + 2.2)
        # Steel suspension portal towers
        for sx in (-2.2, 2.2):
            box(bm_steel, sx - 0.35, sx + 0.35, deck_y + 0.4, tower_top, tz - 0.38, tz + 0.38)
        box(bm_steel, -2.5, 2.5, tower_top - 0.6, tower_top + 0.2, tz - 0.4, tz + 0.4)
        box(bm_steel, -2.3, 2.3, deck_y + 6.5, deck_y + 7.1, tz - 0.32, tz + 0.32)
    # Timber pedestrian deck + railings
    box(bm_timber, -2.1, 2.1, deck_y - 0.35, deck_y + 0.15, -span_half, span_half)
    for sx in (-2.0, 2.0):
        box(bm_steel, sx - 0.08, sx + 0.08, deck_y + 1.05, deck_y + 1.22, -span_half, span_half)
    # Main catenary cables & vertical suspenders
    segs = 14
    for sx in (-2.2, 2.2):
        prev = None
        for i in range(segs + 1):
            t = i / segs
            z = -tower_z + t * (2.0 * tower_z)
            sag = 4.0 * t * (1.0 - t)
            y = tower_top - sag * 11.2
            if prev is not None:
                add_beam_between(bm_steel, prev, (sx, y, z), 0.16, 0.16)
            prev = (sx, y, z)
            if 0 < i < segs:
                add_beam_between(bm_steel, (sx, y, z), (sx, deck_y + 0.1, z), 0.06, 0.06)
        add_beam_between(bm_steel, (sx, tower_top, -tower_z), (sx, 2.0, -span_half), 0.16, 0.16)
        add_beam_between(bm_steel, (sx, tower_top, tower_z), (sx, 2.0, span_half), 0.16, 0.16)

    finish_uv_mesh("TwoCent_Steel", bm_steel, m["steel"], root, uv_scale=0.35)
    finish_uv_mesh("TwoCent_Granite", bm_stone, m["granite"], root, uv_scale=0.22)
    finish_uv_mesh("TwoCent_Timber", bm_timber, m["timber"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_mec_freight_house(out_path: Path):
    """Historic Waterville Maine Central brick freight house, cobblestone apron & water tank."""
    reset_scene()
    root = make_group("Maine_Central_Freight_House_Waterville")
    m = make_materials()
    bm_brick, bm_cobble, bm_slate, bm_timber, bm_steel, bm_win = (
        bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    )

    box(bm_cobble, -11.5, 11.5, -6.0, 0.6, -28.0, 28.0)
    box(bm_brick, -6.5, 6.5, 0.6, 6.8, -22.0, 14.0)
    add_pitched_roof(bm_slate, bm_brick, -6.5, 6.5, -22.0, 14.0, 6.8, 10.6, ridge_axis="z", overhang=1.4)
    # Trackside freight loading deck & canopy
    box(bm_timber, 6.5, 9.2, 0.6, 1.35, -22.0, 14.0)
    for z in range(-20, 13, 6):
        box(bm_timber, 8.6, 8.9, 1.35, 5.2, z - 0.15, z + 0.15)
    # Classic timber railroad water tank on steel legs
    for sx in (-2.4, 2.4):
        for sz in (19.6, 24.4):
            box(bm_steel, sx - 0.25, sx + 0.25, 0.6, 6.8, sz - 0.25, sz + 0.25)
    add_cylinder(bm_timber, 0.0, 6.8, 22.0, 3.6, 3.6, 6.2, axis="y", segs=16)
    add_cone(bm_slate, 0.0, 13.0, 22.0, 4.0, 3.4, segs=16)
    add_window_grid(bm_win, 6.5, -18.0, 10.0, (2.6,), w=1.4, h=1.8, step=5.0, normal_sign=1)
    add_window_grid(bm_win, -6.5, -18.0, 10.0, (2.6,), w=1.4, h=1.8, step=5.0, normal_sign=-1)

    finish_uv_mesh("MEC_Brick", bm_brick, m["brick"], root, uv_scale=0.24)
    finish_uv_mesh("MEC_Cobble", bm_cobble, m["cobble"], root, uv_scale=0.28)
    finish_uv_mesh("MEC_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_uv_mesh("MEC_Timber", bm_timber, m["timber"], root, uv_scale=0.28)
    finish_uv_mesh("MEC_Steel", bm_steel, m["steel"], root, uv_scale=0.35)
    finish_uv_mesh("MEC_Win", bm_win, m["win"], root, uv_scale=0.50)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    # 1–4. Existing river bridges (upgraded with KTX2 PBR material names & box-projected UVs)
    build_truss_river_bridge(
        out_dir / "androscoggin-river-brunswick-bridge.raw.glb",
        "Androscoggin_River_Brunswick_Bridge",
        half_len=140.0,
        truss_spans=[(-70.0, 0.0, 6), (0.0, 70.0, 6)],
        deck_spans=[(-140.0, -70.0), (70.0, 140.0)],
        pier_zs=(-105.0, -70.0, 0.0, 70.0, 105.0),
    )
    build_truss_river_bridge(
        out_dir / "augusta-kennebec-rail-bridge.raw.glb",
        "Augusta_Kennebec_Rail_Bridge",
        half_len=202.0,
        truss_spans=[(-112.0, -37.0, 6), (-37.0, 38.0, 6), (38.0, 113.0, 6)],
        deck_spans=[(-202.0, -112.0), (113.0, 202.0)],
        pier_zs=(-157.0, -112.0, -37.0, 38.0, 113.0, 158.0),
    )
    build_girder_bridge(
        out_dir / "sebasticook-river-winslow-bridge.raw.glb",
        "Sebasticook_River_Winslow_Bridge",
        half_len=42.0,
        pier_zs=(-16.0, 16.0),
    )
    build_truss_river_bridge(
        out_dir / "ticonic-kennebec-waterville-bridge.raw.glb",
        "Ticonic_Kennebec_Waterville_Bridge",
        half_len=98.0,
        truss_spans=[(-64.0, 0.0, 6), (0.0, 64.0, 6)],
        deck_spans=[(-98.0, -64.0), (64.0, 98.0)],
        pier_zs=(-64.0, 0.0, 64.0),
    )
    # 5–14. New iconic Midcoast & Kennebec Valley landmarks
    build_cabot_mill(out_dir / "cabot-mill-brunswick.raw.glb")
    build_bowdoinham_wharf(out_dir / "bowdoinham-cathance-wharf.raw.glb")
    build_rural_barn_farmstead(out_dir / "rural-maine-barn-farmstead.raw.glb")
    build_gardiner_paper_mill(out_dir / "gardiner-cobbossee-paper-mill.raw.glb")
    build_hallowell_granite_block(out_dir / "hallowell-granite-wharf-block.raw.glb")
    build_edwards_mill_augusta(out_dir / "edwards-mill-augusta.raw.glb")
    build_kennebec_arsenal_augusta(out_dir / "kennebec-arsenal-augusta.raw.glb")
    build_winslow_paper_mill(out_dir / "winslow-paper-mill-complex.raw.glb")
    build_two_cent_footbridge(out_dir / "two-cent-footbridge-waterville.raw.glb")
    build_mec_freight_house(out_dir / "maine-central-freight-house-waterville.raw.glb")


if __name__ == "__main__":
    main()
