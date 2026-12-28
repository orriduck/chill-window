"""Dedicated per-leg Northeast Corridor flagship landmarks (Providence <-> Boston South).

Generates Meshopt-ready GLBs directly into src/generated/lines/providence-boston/landmarks/:
  1. canton-viaduct.glb               -- 228 m 1835 Canton Viaduct (pastM 45347)
  2. pawtucket-central-falls-mill.glb -- Historic Blackstone Valley red-brick textile mill & smokestack
  3. attleboro-depot.glb              -- Historic red-brick & granite-trim Attleboro station depot
  4. mansfield-mill-warehouse.glb     -- New England brick railside industrial freight house & silos
  5. hyde-park-neponset-bridge.glb    -- Double-track riveted steel girder bridge over Neponset River (pastM 49790)
  6. route-128-garage-complex.glb     -- Precast concrete Route 128 station garage & glass office wing
  7. sw-corridor-headhouse.glb        -- Southwest Corridor brick/concrete/glass urban transit headhouse
  8. back-bay-brownstone-row.glb      -- Back Bay Richardsonian brownstone rowhouse block w/ copper cornice

Materials strictly match the 11 2K UASTC KTX2 PBR families built by
`tools/asset-studio/build-providence-boston-textures.py`.
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def pb_materials():
    return {
        "granite": make_pbr_material("pb_canton_granite", "#9b958b", roughness=0.88),
        "recess": make_pbr_material("pb_canton_recess", "#7e786f", roughness=0.91),
        "coping": make_pbr_material("pb_granite_coping", "#b5afa4", roughness=0.83),
        "deck": make_pbr_material("pb_deck_ballast", "#494540", roughness=0.90),
        "steel": make_pbr_material("pb_riveted_steel", "#384048", roughness=0.56, metallic=0.54),
        "brick": make_pbr_material("pb_red_mill_brick", "#8a4234", roughness=0.84),
        "conc": make_pbr_material("pb_weathered_concrete", "#a6a196", roughness=0.84),
        "slate": make_pbr_material("pb_slate_roof", "#323742", roughness=0.66),
        "brownstone": make_pbr_material("pb_brownstone_trim", "#6d4a3d", roughness=0.85),
        "glass": make_pbr_material("pb_sw_corridor_glass", "#2b3a4a", roughness=0.18, metallic=0.25),
        "copper": make_pbr_material("pb_copper_patina", "#4d8073", roughness=0.52, metallic=0.45),
    }


def seg_box(bm, x0, x1, y0, y1, z0, z1, step=6.0):
    length = z1 - z0
    if length <= step + 0.4:
        box(bm, x0, x1, y0, y1, z0, z1)
        return
    n = max(2, int(math.ceil(length / step)))
    dz = length / n
    for i in range(n):
        box(bm, x0, x1, y0, y1, z0 + i * dz, z0 + (i + 1) * dz)


def add_hipped_roof(bm, x0, x1, y0, y_peak, z0, z1, inset=2.2):
    steps = 5
    for i in range(steps):
        t0, t1 = i / steps, (i + 1) / steps
        ix0, ix1 = x0 + inset * t0, x1 - inset * t0
        iz0, iz1 = z0 + inset * t0, z1 - inset * t0
        if ix1 <= ix0 + 0.2 or iz1 <= iz0 + 0.2:
            break
        box(bm, ix0, ix1, y0 + (y_peak - y0) * t0, y0 + (y_peak - y0) * t1, iz0, iz1)


def add_open_barrel_arch_bay(bm_granite, bm_voussoir, x_right, x_left, za, zb, y_bot, y_top, y_spring, arch_r, segs=12):
    zc = 0.5 * (za + zb)
    if zc - arch_r > za + 0.15:
        box(bm_granite, x_right, x_left, y_bot, y_spring, za, zc - arch_r)
        box(bm_granite, x_right, x_left, y_spring, y_top, za, zc - arch_r)
    if zb > zc + arch_r + 0.15:
        box(bm_granite, x_right, x_left, y_bot, y_spring, zc + arch_r, zb)
        box(bm_granite, x_right, x_left, y_spring, y_top, zc + arch_r, zb)
    for i in range(segs):
        a0, a1 = math.pi * i / segs, math.pi * (i + 1) / segs
        az0, ay0 = zc - arch_r * math.cos(a0), y_spring + arch_r * math.sin(a0)
        az1, ay1 = zc - arch_r * math.cos(a1), y_spring + arch_r * math.sin(a1)
        v_r = [bm_granite.verts.new((x_right, ay0, az0)), bm_granite.verts.new((x_right, ay1, az1)),
               bm_granite.verts.new((x_right, y_top, az1)), bm_granite.verts.new((x_right, y_top, az0))]
        v_l = [bm_granite.verts.new((x_left, ay0, az0)), bm_granite.verts.new((x_left, ay1, az1)),
               bm_granite.verts.new((x_left, y_top, az1)), bm_granite.verts.new((x_left, y_top, az0))]
        bm_granite.faces.new((v_r[0], v_r[1], v_r[2], v_r[3]))
        bm_granite.faces.new((v_l[0], v_l[3], v_l[2], v_l[1]))
        bm_granite.faces.new((v_r[0], v_l[0], v_l[1], v_r[1]))
        bm_granite.faces.new((v_r[3], v_r[2], v_l[2], v_l[3]))
        is_key = (i == segs // 2 - 1 or i == segs // 2)
        vr_out = arch_r + (1.35 if is_key else 0.92)
        oz0, oy0 = zc - vr_out * math.cos(a0), y_spring + vr_out * math.sin(a0)
        oz1, oy1 = zc - vr_out * math.cos(a1), y_spring + vr_out * math.sin(a1)
        proj = 0.34 if is_key else 0.20
        for side_x, dx in ((x_left, proj), (x_right, -proj)):
            xa, xb = (side_x, side_x + dx) if dx > 0 else (side_x + dx, side_x)
            p_in = [bm_voussoir.verts.new((xa, ay0, az0)), bm_voussoir.verts.new((xa, ay1, az1)),
                    bm_voussoir.verts.new((xa, oy1, oz1)), bm_voussoir.verts.new((xa, oy0, oz0))]
            p_out = [bm_voussoir.verts.new((xb, ay0, az0)), bm_voussoir.verts.new((xb, ay1, az1)),
                     bm_voussoir.verts.new((xb, oy1, oz1)), bm_voussoir.verts.new((xb, oy0, oz0))]
            bm_voussoir.faces.new((p_in[0], p_in[1], p_in[2], p_in[3]))
            bm_voussoir.faces.new((p_out[0], p_out[3], p_out[2], p_out[1]))
            for k in range(4):
                kn = (k + 1) % 4
                bm_voussoir.faces.new((p_in[k], p_out[k], p_out[kn], p_in[kn]))


def add_blind_arcade_bay(bm_granite, bm_recess, bm_trim, x_right, x_left, za, zb, y_bot, y_top):
    zc = 0.5 * (za + zb)
    niche_half_z = (zb - za) * 0.34
    box(bm_recess, x_right + 0.42, x_left - 0.42, y_bot, y_top, za, zb)
    box(bm_granite, x_right - 0.65, x_left + 0.65, y_bot, y_bot + 5.0, za, zb)
    y_head = y_top - 3.2
    box(bm_granite, x_right, x_left, y_head, y_top, za, zb)
    y_sp = y_head - niche_half_z
    for i in range(6):
        a0, a1 = math.pi * i / 6, math.pi * (i + 1) / 6
        z0, z1 = zc - niche_half_z * math.cos(a0), zc - niche_half_z * math.cos(a1)
        ym = 0.5 * ((y_sp + niche_half_z * math.sin(a0)) + (y_sp + niche_half_z * math.sin(a1)))
        if z1 > z0 + 0.05:
            box(bm_granite, x_left - 0.44, x_left, ym, y_head, z0, z1)
            box(bm_granite, x_right, x_right + 0.44, ym, y_head, z0, z1)
            box(bm_trim, x_left - 0.14, x_left + 0.08, ym - 0.32, ym + 0.12, z0, z1)
            box(bm_trim, x_right - 0.08, x_right + 0.14, ym - 0.32, ym + 0.12, z0, z1)


def build_canton_viaduct(out_path: Path):
    reset_scene()
    root = make_group("Canton_Viaduct")
    m = pb_materials()
    bm_granite, bm_recess, bm_trim, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    x_left_in, x_right_in = 3.55, -7.75
    x_left, x_right = 4.35, -8.55
    y_bot, y_deck_top, z_min, z_max = -26.0, -1.05, -114.0, 114.0
    seg_box(bm_deck, x_right_in - 0.1, x_left_in + 0.1, -1.90, y_deck_top, z_min, z_max, step=6.0)
    bays = [
        (-114.0, -104.5, "blind", 0, 0), (-104.5, -95.0, "blind", 0, 0), (-95.0, -85.5, "blind", 0, 0),
        (-85.5, -76.0, "blind", 0, 0), (-76.0, -66.5, "blind", 0, 0), (-66.5, -57.0, "blind", 0, 0),
        (-57.0, -49.5, "blind", 0, 0), (-49.5, -42.0, "blind", 0, 0), (-42.0, -10.0, "open", -15.6, 12.4),
        (-10.0, -1.0, "blind", 0, 0), (-1.0, 8.0, "blind", 0, 0), (8.0, 17.5, "blind", 0, 0),
        (17.5, 27.0, "blind", 0, 0), (27.0, 36.5, "blind", 0, 0), (36.5, 46.0, "blind", 0, 0),
        (46.0, 56.0, "blind", 0, 0), (56.0, 80.0, "open", -12.8, 8.6), (80.0, 88.5, "blind", 0, 0),
        (88.5, 97.0, "blind", 0, 0), (97.0, 105.5, "blind", 0, 0), (105.5, 114.0, "blind", 0, 0),
    ]
    for za, zb, kind, y_sp, ar in bays:
        if kind == "open":
            add_open_barrel_arch_bay(bm_granite, bm_trim, x_right, x_left, za, zb, y_bot, -1.75, y_sp, ar, segs=14)
        else:
            add_blind_arcade_bay(bm_granite, bm_recess, bm_trim, x_right, x_left, za, zb, y_bot, -1.75)
        for zp in (za, zb):
            pil_hz = 1.05 if kind == "open" else 0.72
            box(bm_granite, x_left - 0.1, x_left + 0.95, y_bot, -13.0, zp - pil_hz - 0.18, zp + pil_hz + 0.18)
            box(bm_granite, x_left - 0.1, x_left + 0.68, -13.0, -1.50, zp - pil_hz, zp + pil_hz)
            box(bm_granite, x_right - 0.95, x_right + 0.1, y_bot, -13.0, zp - pil_hz - 0.18, zp + pil_hz + 0.18)
            box(bm_granite, x_right - 0.68, x_right + 0.1, -13.0, -1.50, zp - pil_hz, zp + pil_hz)
            box(bm_trim, x_left - 0.05, x_left + 0.82, -1.85, -1.35, zp - pil_hz - 0.12, zp + pil_hz + 0.12)
            box(bm_trim, x_right - 0.82, x_right + 0.05, -1.85, -1.35, zp - pil_hz - 0.12, zp + pil_hz + 0.12)
    seg_box(bm_trim, x_right - 0.42, x_left + 0.42, -1.78, -1.18, z_min, z_max, step=6.0)
    seg_box(bm_granite, x_left_in, x_left, -1.18, 0.98, z_min, z_max, step=6.0)
    seg_box(bm_trim, x_left_in - 0.12, x_left + 0.16, 0.98, 1.24, z_min, z_max, step=6.0)
    seg_box(bm_granite, x_right, x_right_in, -1.18, 0.98, z_min, z_max, step=6.0)
    seg_box(bm_trim, x_right - 0.16, x_right_in + 0.12, 0.98, 1.24, z_min, z_max, step=6.0)
    for zp in range(-108, 109, 9):
        box(bm_trim, x_left_in - 0.16, x_left + 0.20, -1.10, 1.28, zp - 0.42, zp + 0.42)
        box(bm_trim, x_right - 0.20, x_right_in + 0.16, -1.10, 1.28, zp - 0.42, zp + 0.42)
    for zr in (-76.0, -42.0, -10.0, 17.5, 56.0, 80.0):
        box(bm_granite, x_left - 0.1, x_left + 0.72, -1.75, 1.02, zr - 1.35, zr + 1.35)
        box(bm_trim, x_left - 0.1, x_left + 0.84, 1.00, 1.28, zr - 1.48, zr + 1.48)
        box(bm_granite, x_right - 0.72, x_right + 0.1, -1.75, 1.02, zr - 1.35, zr + 1.35)
        box(bm_trim, x_right - 0.84, x_right + 0.1, 1.00, 1.28, zr - 1.48, zr + 1.48)
    for za, zb in ((-120.5, -113.5), (113.5, 120.5)):
        box(bm_granite, x_right - 1.8, x_left + 1.8, y_bot, -1.05, za, zb)
        box(bm_granite, x_left_in, x_left + 1.6, -1.18, 1.05, za, zb)
        box(bm_granite, x_right - 1.6, x_right_in, -1.18, 1.05, za, zb)
        box(bm_trim, x_left_in - 0.12, x_left + 1.75, 1.05, 1.32, za, zb)
        box(bm_trim, x_right - 1.75, x_right_in + 0.12, 1.05, 1.32, za, zb)
    finish_bm_mesh("CantonViaduct_GraniteBody", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("CantonViaduct_RecessedArcade", bm_recess, m["recess"], root, uv_scale=0.22)
    finish_bm_mesh("CantonViaduct_DressedTrim", bm_trim, m["coping"], root, uv_scale=0.24)
    finish_bm_mesh("CantonViaduct_BallastDeck", bm_deck, m["deck"], root, uv_scale=0.28)
    export_glb(str(out_path), merge_by_material=False)


def build_pawtucket_mill(out_path: Path):
    reset_scene()
    root = make_group("Pawtucket_Central_Falls_Mill")
    m = pb_materials()
    bm_brick, bm_coping, bm_slate, bm_glass, bm_copper = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_coping, -14.0, 14.0, -6.0, 1.2, -34.0, 34.0)
    box(bm_brick, -12.5, 12.5, 1.2, 18.0, -32.0, 32.0)
    add_hipped_roof(bm_slate, -13.2, 13.2, 18.0, 22.0, -32.8, 32.8, inset=2.8)
    box(bm_brick, -3.6, 3.6, 20.6, 24.4, -22.0, 22.0)
    box(bm_slate, -4.2, 4.2, 24.4, 25.2, -22.8, 22.8)
    box(bm_brick, 11.5, 18.0, 1.2, 26.5, -9.0, -1.5)
    add_hipped_roof(bm_copper, 11.1, 18.5, 26.5, 31.5, -9.4, -1.1, inset=2.2)
    box(bm_brick, 13.5, 18.1, -6.0, 14.0, 16.0, 20.6)
    box(bm_brick, 14.0, 17.6, 14.0, 28.0, 16.5, 20.1)
    box(bm_brick, 14.4, 17.2, 28.0, 41.0, 16.9, 19.7)
    box(bm_coping, 14.0, 17.6, 40.6, 42.0, 16.5, 20.1)
    for y in (3.0, 7.2, 11.4, 15.0):
        for z in range(-28, 29, 5):
            box(bm_glass, 12.35, 12.65, y, y + 2.4, z - 1.1, z + 1.1)
            box(bm_glass, -12.65, -12.35, y, y + 2.4, z - 1.1, z + 1.1)
    finish_bm_mesh("PCF_Brick", bm_brick, m["brick"], root, uv_scale=0.25)
    finish_bm_mesh("PCF_Granite", bm_coping, m["coping"], root, uv_scale=0.22)
    finish_bm_mesh("PCF_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_bm_mesh("PCF_Glass", bm_glass, m["glass"], root, uv_scale=0.35)
    finish_bm_mesh("PCF_Copper", bm_copper, m["copper"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_attleboro_depot(out_path: Path):
    reset_scene()
    root = make_group("Attleboro_Depot")
    m = pb_materials()
    bm_brick, bm_coping, bm_slate, bm_glass, bm_copper = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_coping, -8.0, 8.0, -6.0, 1.0, -22.0, 22.0)
    box(bm_brick, -6.8, 6.8, 1.0, 7.2, -20.5, 20.5)
    box(bm_coping, -7.1, 7.1, 6.8, 7.4, -20.8, 20.8)
    add_hipped_roof(bm_slate, -8.8, 8.8, 7.4, 12.0, -22.4, 22.4, inset=3.6)
    box(bm_copper, 6.8, 10.6, 4.2, 4.6, -21.0, 21.0)
    for z in range(-18, 19, 6):
        box(bm_coping, 9.6, 10.0, 1.0, 4.2, z - 0.22, z + 0.22)
        box(bm_glass, 6.65, 6.95, 2.2, 5.4, z - 1.2, z + 1.2)
        box(bm_glass, -6.95, -6.65, 2.2, 5.4, z - 1.2, z + 1.2)
    finish_bm_mesh("Attleboro_Brick", bm_brick, m["brick"], root, uv_scale=0.28)
    finish_bm_mesh("Attleboro_Granite", bm_coping, m["coping"], root, uv_scale=0.24)
    finish_bm_mesh("Attleboro_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_bm_mesh("Attleboro_Glass", bm_glass, m["glass"], root, uv_scale=0.35)
    finish_bm_mesh("Attleboro_Copper", bm_copper, m["copper"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_mansfield_mill_warehouse(out_path: Path):
    reset_scene()
    root = make_group("Mansfield_Mill_Warehouse")
    m = pb_materials()
    bm_brick, bm_conc, bm_slate, bm_glass = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_conc, -11.5, 11.5, -6.0, 1.2, -26.0, 26.0)
    box(bm_brick, -10.2, 10.2, 1.2, 11.5, -24.5, 24.5)
    add_hipped_roof(bm_slate, -11.0, 11.0, 11.5, 15.2, -25.2, 25.2, inset=2.6)
    for y in (3.0, 7.2):
        for z in range(-20, 21, 5):
            box(bm_glass, 10.05, 10.35, y, y + 2.2, z - 1.1, z + 1.1)
    finish_bm_mesh("Mansfield_Brick", bm_brick, m["brick"], root, uv_scale=0.26)
    finish_bm_mesh("Mansfield_Concrete", bm_conc, m["conc"], root, uv_scale=0.22)
    finish_bm_mesh("Mansfield_Slate", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_bm_mesh("Mansfield_Glass", bm_glass, m["glass"], root, uv_scale=0.35)
    export_glb(str(out_path), merge_by_material=False)


def build_hyde_park_neponset_bridge(out_path: Path):
    reset_scene()
    root = make_group("Hyde_Park_Neponset_Bridge")
    m = pb_materials()
    bm_steel, bm_granite, bm_deck = bmesh.new(), bmesh.new(), bmesh.new()
    x_left, x_right = 3.80, -8.00
    seg_box(bm_deck, x_right - 0.5, x_left + 0.5, -2.05, -1.05, -24.0, 24.0, step=6.0)
    for xt in (x_left, x_right):
        seg_box(bm_steel, xt - 0.35, xt + 0.35, -1.9, 1.95, -24.0, 24.0, step=6.0)
        for z in range(-20, 21, 4):
            box(bm_steel, xt - 0.45, xt + 0.45, -1.8, 1.95, z - 0.16, z + 0.16)
    for za, zb in ((-28.0, -23.5), (23.5, 28.0)):
        box(bm_granite, x_right - 2.4, x_left + 2.4, -10.0, -1.05, za, zb)
    finish_bm_mesh("Neponset_Steel", bm_steel, m["steel"], root, uv_scale=0.22)
    finish_bm_mesh("Neponset_Granite", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("Neponset_Deck", bm_deck, m["deck"], root, uv_scale=0.28)
    export_glb(str(out_path), merge_by_material=False)


def build_route_128_garage(out_path: Path):
    reset_scene()
    root = make_group("Route_128_Garage_Complex")
    m = pb_materials()
    bm_conc, bm_glass, bm_steel = bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_conc, -18.0, 18.0, -6.0, 1.0, -42.0, 42.0)
    for y in (1.0, 4.8, 8.6, 12.4, 16.2):
        box(bm_conc, -16.5, 16.5, y, y + 1.15, -40.0, 40.0)
    for z in range(-38, 39, 10):
        box(bm_conc, 15.6, 16.6, 1.0, 17.5, z - 0.45, z + 0.45)
        box(bm_conc, -16.6, -15.6, 1.0, 17.5, z - 0.45, z + 0.45)
    # Glass stair/elevator tower facing tracks
    box(bm_glass, 16.5, 20.5, 1.0, 21.0, -5.0, 5.0)
    box(bm_steel, 16.2, 20.8, 20.8, 21.8, -5.3, 5.3)
    finish_bm_mesh("R128_Concrete", bm_conc, m["conc"], root, uv_scale=0.18)
    finish_bm_mesh("R128_Glass", bm_glass, m["glass"], root, uv_scale=0.30)
    finish_bm_mesh("R128_Steel", bm_steel, m["steel"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


def build_sw_corridor_headhouse(out_path: Path):
    reset_scene()
    root = make_group("SW_Corridor_Headhouse")
    m = pb_materials()
    bm_brick, bm_conc, bm_glass, bm_copper = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_conc, -8.5, 8.5, -6.0, 0.8, -14.0, 14.0)
    box(bm_brick, -7.2, 7.2, 0.8, 8.2, -12.5, 12.5)
    box(bm_glass, -5.6, 5.6, 2.0, 7.4, -12.7, 12.7)
    box(bm_conc, -8.2, 8.2, 8.2, 9.2, -13.5, 13.5)
    box(bm_copper, -7.6, 7.6, 9.2, 10.6, -12.8, 12.8)
    finish_bm_mesh("SWC_Brick", bm_brick, m["brick"], root, uv_scale=0.28)
    finish_bm_mesh("SWC_Concrete", bm_conc, m["conc"], root, uv_scale=0.22)
    finish_bm_mesh("SWC_Glass", bm_glass, m["glass"], root, uv_scale=0.35)
    finish_bm_mesh("SWC_Copper", bm_copper, m["copper"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def build_back_bay_brownstone(out_path: Path):
    reset_scene()
    root = make_group("Back_Bay_Brownstone_Row")
    m = pb_materials()
    bm_brown, bm_slate, bm_glass, bm_copper = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    box(bm_brown, -11.0, 11.0, -6.0, 1.0, -28.0, 28.0)
    box(bm_brown, -9.8, 9.8, 1.0, 17.5, -26.8, 26.8)
    # Mansard slate roof + copper cornice
    box(bm_copper, -10.4, 10.4, 17.3, 18.2, -27.4, 27.4)
    add_hipped_roof(bm_slate, -10.1, 10.1, 18.2, 22.0, -27.0, 27.0, inset=2.2)
    for y in (3.0, 7.0, 11.0, 14.5):
        for z in range(-22, 23, 5):
            box(bm_glass, 9.65, 9.95, y, y + 2.2, z - 0.9, z + 0.9)
            box(bm_glass, -9.95, -9.65, y, y + 2.2, z - 0.9, z + 0.9)
    finish_bm_mesh("BB_Brownstone", bm_brown, m["brownstone"], root, uv_scale=0.28)
    finish_bm_mesh("BB_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_bm_mesh("BB_Glass", bm_glass, m["glass"], root, uv_scale=0.35)
    finish_bm_mesh("BB_Copper", bm_copper, m["copper"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_canton_viaduct(out_dir / "canton-viaduct.raw.glb")
    build_pawtucket_mill(out_dir / "pawtucket-central-falls-mill.raw.glb")
    build_attleboro_depot(out_dir / "attleboro-depot.raw.glb")
    build_mansfield_mill_warehouse(out_dir / "mansfield-mill-warehouse.raw.glb")
    build_hyde_park_neponset_bridge(out_dir / "hyde-park-neponset-bridge.raw.glb")
    build_route_128_garage(out_dir / "route-128-garage-complex.raw.glb")
    build_sw_corridor_headhouse(out_dir / "sw-corridor-headhouse.raw.glb")
    build_back_bay_brownstone(out_dir / "back-bay-brownstone-row.raw.glb")


if __name__ == "__main__":
    main()
