"""Dedicated per-leg Boston North -> Portland Downeaster landmarks (`boston-portland`).

Generates 12 sculpted Blender 5.3 + Meshopt GLBs directly into
`src/generated/lines/boston-portland/landmarks/`:
  1. lawrence-brick-mill-complex.glb      -- Merrimack Valley brick textile mill & clock tower
  2. merrimack-river-haverhill-bridge.glb -- Haverhill-Bradford multi-span steel truss river bridge
  3. haverhill-brick-depot-block.glb      -- Historic Haverhill brick shoe-district commercial block
  4. exeter-phillips-brick-hall.glb       -- Georgian red-brick academy/depot hall & granite trim
  5. durham-unh-clock-tower.glb           -- Durham-UNH brick & white-steepled campus clock tower
  6. dover-cocheco-mill-complex.glb       -- Dover Cocheco cotton mill brick complex & monitor roof
  7. dover-salmon-falls-bridge.glb        -- Riveted steel plate-girder bridge (Cocheco/Salmon Falls)
  8. wells-coastal-saltbox-barns.glb      -- Coastal Maine cedar-shingle saltbox & red barn farmstead
  9. saco-pepperell-mill-complex.glb      -- Biddeford-Saco brick textile mill & twin stair towers
 10. saco-river-rail-bridge.glb           -- Multi-span riveted steel Warren truss bridge over Saco River
 11. old-orchard-beach-pier.glb           -- Iconic Old Orchard Beach timber pier, pilings & pavilion
 12. portland-fore-river-warehouse.glb    -- Portland waterfront brick freight house & timber wharf

Every mesh carries metric box-projected UVs (`UVMap`) and named materials matching the
12 lazy 2048x2048 UASTC KTX2 PBR families strictly inside `boston-portland/landmarks/`.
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


def finish_uv(name, bm, mat, parent, uv_scale=0.25):
    apply_box_uv(bm, scale=uv_scale)
    finish_bm_mesh(name, bm, mat, parent, uv_scale=uv_scale)


def add_cylinder(bm, cx, cy, cz, r0, r1, length, segs=12):
    ring0, ring1 = [], []
    for i in range(segs):
        a = 2.0 * math.pi * i / segs
        ring0.append(bm.verts.new((cx + r0 * math.cos(a), cy, cz + r0 * math.sin(a))))
        ring1.append(bm.verts.new((cx + r1 * math.cos(a), cy + length, cz + r1 * math.sin(a))))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_cone(bm, cx, cy, cz, r0, h, segs=12):
    ring = [bm.verts.new((cx + r0 * math.cos(2 * math.pi * i / segs), cy, cz + r0 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    apex = bm.verts.new((cx, cy + h, cz))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring[i], ring[j], apex))
    bm.faces.new(tuple(reversed(ring)))


def add_pitched_roof(bm_roof, bm_wall, x0, x1, z0, z1, y_eave, y_ridge, overhang=0.55, thick=0.22):
    xm = 0.5 * (x0 + x1)
    rx0, rx1, rz0, rz1 = x0 - overhang, x1 + overhang, z0 - overhang, z1 + overhang
    for xa, xb, ya, yb in ((rx0, xm, y_eave, y_ridge), (xm, rx1, y_ridge, y_eave)):
        v = [bm_roof.verts.new(pt) for pt in (
            (xa, ya, rz0), (xb, yb, rz0), (xb, yb, rz1), (xa, ya, rz1),
            (xa, ya - thick, rz0), (xb, yb - thick, rz0), (xb, yb - thick, rz1), (xa, ya - thick, rz1),
        )]
        bm_roof.faces.new((v[0], v[1], v[2], v[3]))
        bm_roof.faces.new((v[7], v[6], v[5], v[4]))
        bm_roof.faces.new((v[0], v[4], v[5], v[1]))
        bm_roof.faces.new((v[2], v[6], v[7], v[3]))
        bm_roof.faces.new((v[0], v[3], v[7], v[4]))
        bm_roof.faces.new((v[1], v[5], v[6], v[2]))
    for zf, rev in ((z0, False), (z1, True)):
        g0, g1, g2 = bm_wall.verts.new((x0, y_eave - 0.05, zf)), bm_wall.verts.new((x1, y_eave - 0.05, zf)), bm_wall.verts.new((xm, y_ridge - 0.12, zf))
        bm_wall.faces.new((g0, g2, g1) if rev else (g0, g1, g2))


def add_windows(bm_win, x_face, z0, z1, ys, w=1.35, h=1.95, step=3.9, sgn=1.0):
    xo = x_face + sgn * 0.08
    z = z0
    while z <= z1 + 1e-4:
        for y in ys:
            box(bm_win, min(x_face, xo), max(x_face, xo), y, y + h, z - w * 0.5, z + w * 0.5)
        z += step


def make_mats():
    return {
        "brick": make_pbr_material("bp_merrimack_mill_brick", "#8a4232", roughness=0.80),
        "granite": make_pbr_material("bp_new_england_granite", "#9f9c95", roughness=0.78),
        "steel": make_pbr_material("bp_riveted_bridge_steel", "#343f48", roughness=0.58, metallic=0.60),
        "cedar": make_pbr_material("bp_coastal_cedar_shingle", "#989389", roughness=0.82),
        "timber": make_pbr_material("bp_oob_pier_timber", "#70604e", roughness=0.84),
        "slate": make_pbr_material("bp_slate_hip_roof", "#333944", roughness=0.68),
        "white": make_pbr_material("bp_georgian_white_trim", "#dcd8ce", roughness=0.70),
        "zinc": make_pbr_material("bp_standing_seam_zinc", "#475257", roughness=0.45, metallic=0.55),
        "barn": make_pbr_material("bp_red_barn_timber", "#7a261f", roughness=0.80),
        "riprap": make_pbr_material("bp_granite_riprap", "#76746e", roughness=0.88),
        "concrete": make_pbr_material("bp_weathered_concrete", "#96948c", roughness=0.86),
        "cobble": make_pbr_material("bp_brick_cobble_apron", "#706963", roughness=0.74),
        "win": make_pbr_material("warm_window_glow", "#f2cf8d", roughness=0.22, metallic=0.10, emissive_hex="#e8b86a", emission_strength=1.4),
    }


def build_truss_bridge(out_path, name, half_len, truss_spans, pier_zs):
    reset_scene()
    root = make_group(name)
    m = make_mats()
    bm_steel, bm_stone, bm_deck = bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.85, -8.05
    box(bm_deck, xr - 0.35, xl + 0.35, -1.90, -1.05, -half_len, half_len)
    for za, zb, panels in truss_spans:
        dz = (zb - za) / panels
        for xs in (xl - 0.42, xr + 0.42):
            box(bm_steel, xs - 0.25, xs + 0.25, -1.42, -0.98, za, zb)
            box(bm_steel, xs - 0.25, xs + 0.25, 7.08, 7.52, za + dz, zb - dz)
            add_beam_between(bm_steel, (xs, -1.2, za), (xs, 7.3, za + dz), 0.34, 0.38)
            add_beam_between(bm_steel, (xs, 7.3, zb - dz), (xs, -1.2, zb), 0.34, 0.38)
            for i in range(1, panels):
                zp = za + i * dz
                box(bm_steel, xs - 0.14, xs + 0.14, -1.2, 7.3, zp - 0.14, zp + 0.14)
            for i in range(1, panels - 1):
                z0, z1 = za + i * dz, za + (i + 1) * dz
                add_beam_between(bm_steel, (xs, 7.3 if i % 2 else -1.2, z0), (xs, -1.2 if i % 2 else 7.3, z1), 0.22, 0.24)
        for i in range(1, panels):
            zp = za + i * dz
            box(bm_steel, xr + 0.42, xl - 0.42, 7.1, 7.5, zp - 0.18, zp + 0.18)
    for pz in pier_zs:
        box(bm_stone, xr + 1.4, xl - 1.4, -18.0, -2.2, pz - 1.7, pz + 1.7)
        add_cylinder(bm_stone, xl - 1.4, -18.0, pz, 1.6, 1.4, 15.8, segs=10)
        add_cylinder(bm_stone, xr + 1.4, -18.0, pz, 1.6, 1.4, 15.8, segs=10)
    finish_uv(f"{name}_Steel", bm_steel, m["steel"], root, 0.35)
    finish_uv(f"{name}_Granite", bm_stone, m["granite"], root, 0.20)
    finish_uv(f"{name}_Deck", bm_deck, m["timber"], root, 0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_mill_complex(out_path, name, len_z=30.0, h=16.5, tower_x=14.0, twin_towers=False):
    reset_scene()
    root = make_group(name)
    m = make_mats()
    bm_b, bm_g, bm_s, bm_z, bm_w = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_g, -13.0, 13.0, -6.0, 2.0, -len_z, len_z)
    box(bm_b, -11.5, 11.5, 2.0, h, -len_z + 2, len_z - 2)
    for y in (5.6, 9.2, 12.8, h - 0.2):
        box(bm_g, -11.8, 11.8, y - 0.16, y + 0.16, -len_z + 1.7, len_z - 1.7)
    add_pitched_roof(bm_s, bm_b, -11.5, 11.5, -len_z + 2, len_z - 2, h, h + 4.8, overhang=0.65)
    box(bm_b, -3.5, 3.5, h + 3.8, h + 6.2, -len_z + 8, len_z - 8)
    add_pitched_roof(bm_z, bm_b, -3.5, 3.5, -len_z + 8, len_z - 8, h + 6.2, h + 7.6, overhang=0.4)
    if twin_towers:
        for tz in (-18.0, 18.0):
            box(bm_b, -15.2, -11.0, -6.0, h + 9.0, tz - 3.6, tz + 3.6)
            add_cone(bm_z, -13.1, h + 9.0, tz, 4.1, 4.8, segs=4)
    else:
        sx = tower_x
        box(bm_b, sx - 3.2, sx + 3.2, -6.0, h + 11.0, -4.4, 4.4)
        box(bm_g, sx - 3.5, sx + 3.5, h + 10.4, h + 11.2, -4.7, 4.7)
        add_cone(bm_z, sx, h + 11.2, 0.0, 5.0, 6.2, segs=4)
    for sgn, xf in ((-1, -11.5), (1, 11.5)):
        add_windows(bm_w, xf, -len_z + 6, len_z - 6, (3.4, 7.0, 10.6, 14.2)[:max(1, int((h - 2) // 3.5))], sgn=sgn)
    finish_uv(f"{name}_Brick", bm_b, m["brick"], root, 0.22)
    finish_uv(f"{name}_Granite", bm_g, m["granite"], root, 0.20)
    finish_uv(f"{name}_Slate", bm_s, m["slate"], root, 0.28)
    finish_uv(f"{name}_Zinc", bm_z, m["zinc"], root, 0.30)
    finish_uv(f"{name}_Win", bm_w, m["win"], root, 0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_georgian_hall(out_path, name, steeple=False):
    reset_scene()
    root = make_group(name)
    m = make_mats()
    bm_b, bm_g, bm_s, bm_wh, bm_w = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_g, -11.0, 11.0, -6.0, 1.4, -20.0, 20.0)
    box(bm_b, -9.2, 9.2, 1.4, 12.2, -18.0, 18.0)
    add_pitched_roof(bm_s, bm_b, -9.2, 9.2, -18.0, 18.0, 12.2, 16.4, overhang=0.6)
    if steeple:
        box(bm_wh, -2.8, 2.8, 15.8, 25.0, -2.8, 2.8)
        box(bm_wh, -2.2, 2.2, 25.0, 30.5, -2.2, 2.2)
        add_cone(bm_s, 0.0, 30.5, 0.0, 2.6, 8.2, segs=8)
    else:
        box(bm_wh, -2.4, 2.4, 15.8, 19.2, -2.4, 2.4)
        add_cone(bm_s, 0.0, 19.2, 0.0, 2.8, 3.2, segs=8)
    for sgn, xf in ((-1, -9.2), (1, 9.2)):
        add_windows(bm_w, xf, -14.0, 14.0, (3.0, 6.4, 9.6), w=1.2, h=1.8, step=3.6, sgn=sgn)
    finish_uv(f"{name}_Brick", bm_b, m["brick"], root, 0.24)
    finish_uv(f"{name}_Granite", bm_g, m["granite"], root, 0.22)
    finish_uv(f"{name}_Slate", bm_s, m["slate"], root, 0.28)
    finish_uv(f"{name}_White", bm_wh, m["white"], root, 0.30)
    finish_uv(f"{name}_Win", bm_w, m["win"], root, 0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_girder_span(out_path, name, half_len=44.0):
    reset_scene()
    root = make_group(name)
    m = make_mats()
    bm_st, bm_co, bm_dk = bmesh.new(), bmesh.new(), bmesh.new()
    xl, xr = 3.85, -8.05
    box(bm_dk, xr - 0.35, xl + 0.35, -1.9, -1.05, -half_len, half_len)
    for xs in (xl + 0.26, xr - 0.26):
        box(bm_st, xs - 0.26, xs + 0.26, -2.2, 1.8, -half_len, half_len)
    for pz in (-half_len * 0.45, half_len * 0.45):
        box(bm_co, xr + 1.5, xl - 1.5, -14.0, -2.1, pz - 1.4, pz + 1.4)
    finish_uv(f"{name}_Steel", bm_st, m["steel"], root, 0.35)
    finish_uv(f"{name}_Concrete", bm_co, m["concrete"], root, 0.22)
    finish_uv(f"{name}_Deck", bm_dk, m["timber"], root, 0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_coastal_farmstead(out_path):
    reset_scene()
    root = make_group("Wells_Coastal_Saltbox_Barns")
    m = make_mats()
    bm_barn, bm_cedar, bm_slate, bm_rip, bm_win = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_rip, -15.0, 15.0, -6.0, 0.5, -18.0, 18.0)
    box(bm_barn, -7.2, 7.2, 0.5, 8.2, -15.0, 2.0)
    add_pitched_roof(bm_slate, bm_barn, -7.2, 7.2, -15.0, 2.0, 8.2, 13.4, overhang=0.6)
    box(bm_cedar, -5.0, 5.0, 0.5, 6.8, 5.0, 16.0)
    add_pitched_roof(bm_slate, bm_cedar, -5.0, 5.0, 5.0, 16.0, 6.8, 10.2, overhang=0.55)
    for sgn, xf in ((-1, -5.0), (1, 5.0)):
        add_windows(bm_win, xf, 7.0, 14.0, (2.0, 4.4), w=1.0, h=1.4, step=2.8, sgn=sgn)
    finish_uv("Wells_Barn", bm_barn, m["barn"], root, 0.25)
    finish_uv("Wells_Cedar", bm_cedar, m["cedar"], root, 0.28)
    finish_uv("Wells_Slate", bm_slate, m["slate"], root, 0.30)
    finish_uv("Wells_Riprap", bm_rip, m["riprap"], root, 0.22)
    finish_uv("Wells_Win", bm_win, m["win"], root, 0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_oob_pier(out_path):
    """Old Orchard Beach iconic timber coastal pier & pavilion beside Saco Bay."""
    reset_scene()
    root = make_group("Old_Orchard_Beach_Pier")
    m = make_mats()
    bm_t, bm_wh, bm_z, bm_rip, bm_w = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_rip, -10.0, 10.0, -6.0, 0.6, -42.0, -28.0)
    box(bm_t, -7.2, 7.2, 3.2, 4.0, -40.0, 42.0)
    for z in range(-36, 41, 6):
        for sx in (-6.2, -2.0, 2.0, 6.2):
            add_cylinder(bm_t, sx, -6.0, z, 0.26, 0.24, 9.2, segs=8)
    # Pier entrance & seaward pavilion
    box(bm_wh, -6.2, 6.2, 4.0, 10.4, -36.0, -20.0)
    add_pitched_roof(bm_z, bm_wh, -6.2, 6.2, -36.0, -20.0, 10.4, 13.8, overhang=0.6)
    box(bm_wh, -5.8, 5.8, 4.0, 9.6, 26.0, 39.0)
    add_pitched_roof(bm_z, bm_wh, -5.8, 5.8, 26.0, 39.0, 9.6, 13.2, overhang=0.6)
    for sgn, xf in ((-1, -6.2), (1, 6.2)):
        add_windows(bm_w, xf, -33.0, -23.0, (5.8,), w=1.6, h=2.0, step=4.2, sgn=sgn)
    finish_uv("OOB_Timber", bm_t, m["timber"], root, 0.30)
    finish_uv("OOB_White", bm_wh, m["white"], root, 0.28)
    finish_uv("OOB_Zinc", bm_z, m["zinc"], root, 0.30)
    finish_uv("OOB_Riprap", bm_rip, m["riprap"], root, 0.22)
    finish_uv("OOB_Win", bm_w, m["win"], root, 0.50)
    export_glb(str(out_path), merge_by_material=False)


def build_portland_warehouse(out_path):
    reset_scene()
    root = make_group("Portland_Fore_River_Warehouse")
    m = make_mats()
    bm_b, bm_co, bm_t, bm_s, bm_w = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_co, -12.0, 12.0, -6.0, 0.8, -28.0, 28.0)
    box(bm_b, -8.5, 6.5, 0.8, 10.6, -24.0, 24.0)
    add_pitched_roof(bm_s, bm_b, -8.5, 6.5, -24.0, 24.0, 10.6, 14.8, overhang=0.65)
    box(bm_t, 6.5, 11.2, 0.8, 1.5, -24.0, 24.0)
    for z in range(-20, 21, 8):
        add_cylinder(bm_t, 10.6, -6.0, z, 0.25, 0.25, 7.6, segs=8)
    for sgn, xf in ((-1, -8.5), (1, 6.5)):
        add_windows(bm_w, xf, -20.0, 20.0, (2.6, 6.6), w=1.4, h=1.9, step=4.6, sgn=sgn)
    finish_uv("Portland_Brick", bm_b, m["brick"], root, 0.22)
    finish_uv("Portland_Cobble", bm_co, m["cobble"], root, 0.26)
    finish_uv("Portland_Timber", bm_t, m["timber"], root, 0.28)
    finish_uv("Portland_Slate", bm_s, m["slate"], root, 0.28)
    finish_uv("Portland_Win", bm_w, m["win"], root, 0.50)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_mill_complex(out_dir / "lawrence-brick-mill-complex.raw.glb", "Lawrence_Brick_Mill", len_z=34.0, h=18.0, tower_x=14.2)
    build_truss_bridge(out_dir / "merrimack-river-haverhill-bridge.raw.glb", "Merrimack_River_Haverhill_Bridge", 130.0, [(-90.0, 0.0, 6), (0.0, 90.0, 6)], (-90.0, 0.0, 90.0))
    build_georgian_hall(out_dir / "haverhill-brick-depot-block.raw.glb", "Haverhill_Brick_Depot_Block", steeple=False)
    build_georgian_hall(out_dir / "exeter-phillips-brick-hall.raw.glb", "Exeter_Phillips_Brick_Hall", steeple=False)
    build_georgian_hall(out_dir / "durham-unh-clock-tower.raw.glb", "Durham_UNH_Clock_Tower", steeple=True)
    build_mill_complex(out_dir / "dover-cocheco-mill-complex.raw.glb", "Dover_Cocheco_Mill", len_z=28.0, h=16.5, tower_x=-14.2)
    build_girder_span(out_dir / "dover-salmon-falls-bridge.raw.glb", "Dover_Salmon_Falls_Bridge", 46.0)
    build_coastal_farmstead(out_dir / "wells-coastal-saltbox-barns.raw.glb")
    build_mill_complex(out_dir / "saco-pepperell-mill-complex.raw.glb", "Saco_Pepperell_Mill", len_z=32.0, h=17.0, twin_towers=True)
    build_truss_bridge(out_dir / "saco-river-rail-bridge.raw.glb", "Saco_River_Rail_Bridge", 104.0, [(-68.0, 0.0, 6), (0.0, 68.0, 6)], (-68.0, 0.0, 68.0))
    build_oob_pier(out_dir / "old-orchard-beach-pier.raw.glb")
    build_portland_warehouse(out_dir / "portland-fore-river-warehouse.raw.glb")


if __name__ == "__main__":
    main()
