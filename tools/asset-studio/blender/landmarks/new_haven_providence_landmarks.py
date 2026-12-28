"""Dedicated per-leg Northeast Corridor flagship landmarks (New Haven <-> Providence).

Generates Meshopt-ready GLBs directly into src/generated/lines/new-haven-providence/landmarks/:
  1. connecticut-river-bridge.glb -- 484 m 1907 NYNH&H / Amtrak Connecticut River Railroad Bridge (Old Saybrook - Old Lyme)
  2. thames-river-bridge.glb      -- 428 m 1919/2008 Amtrak Thames River Vertical-Lift Bridge (New London - Groton)
  3. gold-star-bridge.glb         -- 620 m I-95 Gold Star Memorial Bridge flanking the Thames River corridor
  4. mystic-river-bascule.glb     -- 128 m Amtrak Mystic River Bascule Bridge with counterweight truss & control cabin
  5. new-london-union-station.glb -- 1887 H.H. Richardson Romanesque red-brick Union Station with slate hipped roof
  6. westerly-depot.glb           -- Historic 1912 Westerly RI red-brick station depot on the CT/RI border
  7. kingston-depot.glb           -- 1875 Victorian Stick-style painted clapboard depot with steep slate gable roof
  8. coastal-mill-complex.glb     -- Classic New England red-brick coastal textile mill with clerestory & smokestack
  9. coastal-church-steeple.glb   -- Classic New England white clapboard congregational church with tapered steeple
 10. coastal-marina-boathouse.glb -- Shoreline timber boathouse, pier pilings, dock finger piers & coastal boats

Materials strictly match the 8 2K UASTC KTX2 PBR families built by
`tools/asset-studio/build-new-haven-providence-textures.py`:
  nhp_riveted_steel, nhp_lift_steel, nhp_granite_pier, nhp_weathered_concrete,
  nhp_deck_ballast, nhp_red_brick, nhp_clapboard_wood, nhp_slate_shingle

Coordinate convention (glTF Y-up via station_common):
  +Z = arc-length forward along rail (eastbound New Haven -> Providence)
  +X = left of rail (+flatLeft; Track 1 at x = 0.0, Track 2 at x = -4.20, centerline xm = -2.10)
  +Y = up from railhead (y = 0 at railhead; deck strictly y <= -1.05 m; overhead strictly y >= 7.8 m)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_prism_xz,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)

XM = -2.10


def nhp_materials():
    return {
        "steel": make_pbr_material("nhp_riveted_steel", "#3c434a", roughness=0.58, metallic=0.52),
        "lift": make_pbr_material("nhp_lift_steel", "#464f58", roughness=0.50, metallic=0.58),
        "granite": make_pbr_material("nhp_granite_pier", "#8c8277", roughness=0.88),
        "conc": make_pbr_material("nhp_weathered_concrete", "#a9a296", roughness=0.86),
        "deck": make_pbr_material("nhp_deck_ballast", "#494540", roughness=0.90),
        "brick": make_pbr_material("nhp_red_brick", "#8a4234", roughness=0.84),
        "wood": make_pbr_material("nhp_clapboard_wood", "#dcd6c8", roughness=0.72),
        "slate": make_pbr_material("nhp_slate_shingle", "#343942", roughness=0.66),
    }


def seg_box(bm, x0, x1, y0, y1, z0, z1, step=8.0):
    length = z1 - z0
    if length <= step + 0.5:
        box(bm, x0, x1, y0, y1, z0, z1)
        return
    n = max(2, int(math.ceil(length / step)))
    dz = length / n
    for i in range(n):
        box(bm, x0, x1, y0, y1, z0 + i * dz, z0 + (i + 1) * dz)


def add_cutwater_pier(bm, x_left, x_right, zc, y_bot, y_top, half_z=2.2, nose_x=2.5):
    def ring_pts(pad_x, pad_z):
        xl = x_left + pad_x
        xr = x_right - pad_x
        hz = half_z + pad_z
        return [
            (xr - nose_x, zc),
            (xr, zc - hz),
            (xl, zc - hz),
            (xl + nose_x, zc),
            (xl, zc + hz),
            (xr, zc + hz),
        ]

    y_mid = max(y_bot + 2.0, y_top - 4.0)
    add_prism_xz(bm, ring_pts(1.85, 0.50), y_bot, y_mid)
    add_prism_xz(bm, ring_pts(1.35, 0.22), y_mid, y_top - 0.55)
    add_prism_xz(bm, ring_pts(1.80, 0.52), y_top - 0.55, y_top)


def add_truss_span(bm, x_left, x_right, za, zb, n_panels=6, top_y=10.8, hip_ends=True):
    z_nodes = [za + (zb - za) * i / n_panels for i in range(n_panels + 1)]
    for xt in (x_left, x_right):
        for i in range(n_panels):
            z0, z1 = z_nodes[i], z_nodes[i + 1]
            add_beam_between(bm, (xt, -1.45, z0), (xt, -1.45, z1), 0.56, 0.62)
            y0 = -1.45 if (hip_ends and i == 0) else top_y
            y1 = -1.45 if (hip_ends and i == n_panels - 1) else top_y
            add_beam_between(bm, (xt, y0, z0), (xt, y1, z1), 0.56, 0.56)
            if (not hip_ends) or i > 0:
                add_beam_between(bm, (xt, -1.45, z0), (xt, top_y, z0), 0.38, 0.38)
            if (not hip_ends) or (0 < i < n_panels - 1):
                if i % 2 == 0:
                    add_beam_between(bm, (xt, -1.45, z0), (xt, top_y, z1), 0.30, 0.30)
                else:
                    add_beam_between(bm, (xt, top_y, z0), (xt, -1.45, z1), 0.30, 0.30)
        if not hip_ends:
            add_beam_between(bm, (xt, -1.45, zb), (xt, top_y, zb), 0.44, 0.44)
    i0 = 1 if hip_ends else 0
    i1 = n_panels if hip_ends else n_panels + 1
    for i in range(i0, i1):
        z = z_nodes[i]
        add_beam_between(bm, (x_right, top_y, z), (x_left, top_y, z), 0.42, 0.42)
        add_beam_between(bm, (x_right, top_y - 1.35, z), (x_left, top_y - 1.35, z), 0.26, 0.26)
        add_beam_between(bm, (x_right, top_y - 2.1, z), (x_right + 1.3, top_y, z), 0.22, 0.22)
        add_beam_between(bm, (x_left, top_y - 2.1, z), (x_left - 1.3, top_y, z), 0.22, 0.22)
    for i in range(i0, i1 - 1):
        z0, z1 = z_nodes[i], z_nodes[i + 1]
        add_beam_between(bm, (x_right, top_y, z0), (x_left, top_y, z1), 0.22, 0.22)
        add_beam_between(bm, (x_left, top_y, z0), (x_right, top_y, z1), 0.22, 0.22)


def add_sheave_wheel(bm, cx, cy, cz, r=2.3, half_w=0.38, segs=12):
    pts_outer = [(cy + r * math.cos(2 * math.pi * i / segs), cz + r * math.sin(2 * math.pi * i / segs)) for i in range(segs)]
    r_in = r * 0.78
    pts_inner = [(cy + r_in * math.cos(2 * math.pi * i / segs), cz + r_in * math.sin(2 * math.pi * i / segs)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        oy0, oz0 = pts_outer[i]
        oy1, oz1 = pts_outer[j]
        iy0, iz0 = pts_inner[i]
        iy1, iz1 = pts_inner[j]
        add_beam_between(bm, (cx, 0.5 * (oy0 + iy0), 0.5 * (oz0 + iz0)), (cx, 0.5 * (oy1 + iy1), 0.5 * (oz1 + iz1)), half_w * 2.0, r - r_in)
    for k in range(4):
        a = math.pi * k / 4.0
        dy, dz = r_in * math.cos(a), r_in * math.sin(a)
        add_beam_between(bm, (cx, cy - dy, cz - dz), (cx, cy + dy, cz + dz), half_w * 1.1, 0.28)
    box(bm, cx - half_w * 1.4, cx + half_w * 1.4, cy - 0.55, cy + 0.55, cz - 0.55, cz + 0.55)


def add_hipped_roof(bm, x0, x1, y0, y_peak, z0, z1, inset=2.2):
    """Stepped hipped slate roof prism layers for clean silhouette and metric UVs."""
    steps = 5
    for i in range(steps):
        t0 = i / steps
        t1 = (i + 1) / steps
        ix0 = x0 + inset * t0
        ix1 = x1 - inset * t0
        iz0 = z0 + inset * t0
        iz1 = z1 - inset * t0
        if ix1 <= ix0 + 0.2 or iz1 <= iz0 + 0.2:
            break
        box(bm, ix0, ix1, y0 + (y_peak - y0) * t0, y0 + (y_peak - y0) * t1, iz0, iz1)


def build_connecticut_river_bridge(out_path: Path):
    reset_scene()
    root = make_group("Connecticut_River_Bridge")
    m = nhp_materials()
    bm_steel, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    x_left, x_right = 3.80, -8.00
    z_min, z_max = -242.0, 242.0
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, z_min, z_max, step=8.0)

    fixed_spans = [
        (-242.0, -188.0, 5), (-188.0, -134.0, 5), (-134.0, -80.0, 5),
        (-20.0, 32.0, 5), (32.0, 84.0, 5), (84.0, 136.0, 5), (136.0, 189.0, 5), (189.0, 242.0, 5),
    ]
    for za, zb, npan in fixed_spans:
        add_truss_span(bm_steel, x_left, x_right, za, zb, n_panels=npan, top_y=10.6, hip_ends=True)

    leaf_z = [-58.0, -48.5, -39.0, -29.5, -20.0]
    leaf_y = [11.0, 9.6, 8.2, 6.2, 4.2]
    for xt in (x_left, x_right):
        for i in range(len(leaf_z) - 1):
            z0, z1 = leaf_z[i], leaf_z[i + 1]
            add_beam_between(bm_steel, (xt, -1.45, z0), (xt, -1.45, z1), 0.60, 0.60)
            add_beam_between(bm_steel, (xt, leaf_y[i], z0), (xt, leaf_y[i + 1], z1), 0.54, 0.54)
            add_beam_between(bm_steel, (xt, -1.45, z0), (xt, leaf_y[i], z0), 0.44, 0.44)
            add_beam_between(bm_steel, (xt, leaf_y[i], z0), (xt, -1.45, z1), 0.34, 0.34)
        add_beam_between(bm_steel, (xt, -1.45, -20.0), (xt, 4.2, -20.0), 0.42, 0.42)
        add_beam_between(bm_steel, (xt, -1.45, -80.0), (xt, -1.45, -58.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -80.0), (xt, 17.6, -74.0), 0.68, 0.68)
        add_beam_between(bm_steel, (xt, -1.45, -58.0), (xt, 17.6, -65.0), 0.68, 0.68)
        add_beam_between(bm_steel, (xt, 17.6, -74.0), (xt, 17.6, -65.0), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, 11.0, -58.0), (xt, 17.6, -74.0), 0.46, 0.46)
        add_beam_between(bm_steel, (xt, -1.45, -79.0), (xt, 3.0, -73.0), 0.56, 0.56)
        add_beam_between(bm_steel, (xt, 3.0, -73.0), (xt, 7.4, -65.5), 0.56, 0.56)
        add_beam_between(bm_steel, (xt, 7.4, -65.5), (xt, 11.0, -58.0), 0.56, 0.56)

    for z, yt in ((-58.0, 11.0), (-48.5, 9.6), (-39.0, 8.2)):
        add_beam_between(bm_steel, (x_right, yt, z), (x_left, yt, z), 0.42, 0.42)
    box(bm_conc, x_right - 0.4, x_left + 0.4, 11.8, 17.0, -75.2, -65.8)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 11.6, 12.15, -75.4, -65.6)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 16.65, 17.2, -75.4, -65.6)
    for xr in (x_right + 0.4, XM - 2.6, XM + 2.6, x_left - 0.4):
        box(bm_steel, xr - 0.22, xr + 0.22, 11.6, 17.2, -75.45, -65.55)

    # Control house on +X bascule pier
    box(bm_granite, x_left + 0.9, x_left + 5.2, -16.0, 2.0, -75.0, -65.5)
    box(bm_granite, x_left + 0.7, x_left + 5.4, 1.65, 2.15, -75.2, -65.3)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 2.15, 4.05, -74.6, -65.9)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 5.85, 6.65, -74.6, -65.9)
    box(bm_deck, x_left + 1.32, x_left + 4.78, 4.00, 5.90, -74.38, -66.12)
    for mx in (x_left + 1.18, x_left + 3.05, x_left + 4.92):
        for mz in (-74.52, -70.25, -65.98):
            if not (abs(mx - (x_left + 3.05)) < 0.2 and abs(mz + 70.25) < 0.2):
                box(bm_steel, mx - 0.14, mx + 0.14, 4.00, 5.90, mz - 0.14, mz + 0.14)
    add_hipped_roof(bm_steel, x_left + 0.55, x_left + 5.55, 6.60, 8.55, -75.15, -65.35, inset=1.5)

    for zp in (-188.0, -134.0, -80.0, -58.0, -20.0, 32.0, 84.0, 136.0, 189.0):
        hz = 3.0 if zp in (-80.0, -58.0, -20.0) else 2.1
        add_cutwater_pier(bm_granite, x_left, x_right, zp, y_bot=-16.0, y_top=-1.85, half_z=hz, nose_x=2.4)
    for za, zb in ((-249.0, -241.5), (241.5, 249.0)):
        box(bm_granite, x_right - 2.8, x_left + 2.8, -16.0, -1.05, za, zb)
        box(bm_granite, x_right - 3.2, x_right - 1.5, -16.0, 1.10, za, zb)
        box(bm_granite, x_left + 1.5, x_left + 3.2, -16.0, 1.10, za, zb)

    finish_bm_mesh("CTRiver_TrussSteel", bm_steel, m["steel"], root, uv_scale=0.18)
    finish_bm_mesh("CTRiver_GranitePiers", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("CTRiver_Counterweight", bm_conc, m["conc"], root, uv_scale=0.20)
    finish_bm_mesh("CTRiver_Deck", bm_deck, m["deck"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


def build_thames_river_bridge(out_path: Path):
    reset_scene()
    root = make_group("Thames_River_Bridge")
    m = nhp_materials()
    bm_steel, bm_lift, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    x_left, x_right = 3.80, -8.00
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, -214.0, 214.0, step=8.0)
    add_truss_span(bm_lift, x_left, x_right, -29.0, 29.0, n_panels=6, top_y=11.8, hip_ends=False)

    for sign in (-1.0, 1.0):
        zf = sign * 29.8
        zb = sign * 43.2
        z_top_rear = zf + sign * 4.6
        levels = [-1.4, 8.6, 16.0, 23.4, 30.8, 38.2, 44.0]
        for xt in (x_left + 0.15, x_right - 0.15):
            add_beam_between(bm_lift, (xt, -1.5, zf), (xt, 44.0, zf), 0.78, 0.78)
            add_beam_between(bm_lift, (xt, -1.5, zb), (xt, 44.0, z_top_rear), 0.70, 0.70)
            for k in range(len(levels) - 1):
                y0, y1 = levels[k], levels[k + 1]
                zr0 = zb + (z_top_rear - zb) * ((y0 + 1.5) / 45.5)
                zr1 = zb + (z_top_rear - zb) * ((y1 + 1.5) / 45.5)
                add_beam_between(bm_lift, (xt, y1, zf), (xt, y1, zr1), 0.40, 0.40)
                add_beam_between(bm_lift, (xt, y0, zf), (xt, y1, zr1), 0.30, 0.30)
                add_beam_between(bm_lift, (xt, y1, zf), (xt, y0, zr0), 0.30, 0.30)
            add_beam_between(bm_steel, (xt, 11.8, zf - sign * 0.5), (xt, 45.5, zf - sign * 0.5), 0.16, 0.16)
            add_beam_between(bm_steel, (xt, 34.0, zf + sign * 2.5), (xt, 45.5, zf + sign * 2.5), 0.18, 0.18)
            add_sheave_wheel(bm_steel, xt, 45.8, zf + sign * 1.1, r=2.2, half_w=0.40, segs=12)

        for k in range(1, len(levels)):
            yl = levels[k]
            add_beam_between(bm_lift, (x_right - 0.15, yl, zf), (x_left + 0.15, yl, zf), 0.50, 0.50)
            if k < len(levels) - 1:
                yn = levels[k + 1]
                add_beam_between(bm_lift, (x_right - 0.15, yl, zf), (x_left + 0.15, yn, zf), 0.28, 0.28)
                add_beam_between(bm_lift, (x_left + 0.15, yl, zf), (x_right - 0.15, yn, zf), 0.28, 0.28)

        zm0, zm1 = sorted((zf - sign * 0.7, zf + sign * 5.2))
        box(bm_lift, x_right - 0.65, x_left + 0.65, 43.8, 45.2, zm0, zm1)
        box(bm_lift, x_right - 0.65, x_left + 0.65, 46.7, 47.7, zm0, zm1)
        box(bm_deck, x_right - 0.48, x_left + 0.48, 45.15, 46.75, zm0 + 0.16, zm1 - 0.16)
        for mx in (x_right - 0.55, XM - 2.6, XM + 2.6, x_left + 0.55):
            box(bm_lift, mx - 0.22, mx + 0.22, 45.15, 46.75, zm0 - 0.05, zm1 + 0.05)
        add_hipped_roof(bm_steel, x_right - 1.05, x_left + 1.05, 47.65, 49.1, zm0 - 0.35, zm1 + 0.35, inset=1.0)
        zc0, zc1 = sorted((zf + sign * 1.0, zf + sign * 3.8))
        box(bm_conc, x_right + 0.45, x_left - 0.45, 28.5, 35.8, zc0, zc1)
        box(bm_steel, x_right + 0.30, x_left - 0.30, 28.3, 28.9, zc0 - 0.15, zc1 + 0.15)
        box(bm_steel, x_right + 0.30, x_left - 0.30, 35.4, 36.0, zc0 - 0.15, zc1 + 0.15)
        for xc in (x_right + 0.55, XM - 2.2, XM + 2.2, x_left - 0.55):
            box(bm_steel, xc - 0.20, xc + 0.20, 28.3, 36.0, zc0 - 0.18, zc1 + 0.18)

        z_t0, z_t1 = sorted((sign * 29.0, sign * 44.0))
        for xs in (x_left + 0.15, x_right - 0.15):
            seg_box(bm_steel, xs - 0.28, xs + 0.28, -2.0, 1.85, z_t0, z_t1, step=7.5)

    for za, zb in ((-214.0, -129.0), (-129.0, -44.0), (44.0, 129.0), (129.0, 214.0)):
        add_truss_span(bm_steel, x_left, x_right, za, zb, n_panels=8, top_y=12.4, hip_ends=True)

    for zp in (-129.0, -36.5, 36.5, 129.0):
        hz = 7.8 if abs(zp) < 50.0 else 2.8
        add_cutwater_pier(bm_granite, x_left + 0.8, x_right - 0.8, zp, y_bot=-18.0, y_top=-1.85, half_z=hz, nose_x=2.8)
    for za, zb in ((-221.0, -213.5), (213.5, 221.0)):
        box(bm_granite, x_right - 3.0, x_left + 3.0, -18.0, -1.05, za, zb)
        box(bm_granite, x_right - 3.4, x_right - 1.6, -18.0, 1.15, za, zb)
        box(bm_granite, x_left + 1.6, x_left + 3.4, -18.0, 1.15, za, zb)

    finish_bm_mesh("Thames_FixedTrussSteel", bm_steel, m["steel"], root, uv_scale=0.18)
    finish_bm_mesh("Thames_LiftTowersSteel", bm_lift, m["lift"], root, uv_scale=0.18)
    finish_bm_mesh("Thames_GranitePiers", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("Thames_Counterweights", bm_conc, m["conc"], root, uv_scale=0.20)
    finish_bm_mesh("Thames_Deck", bm_deck, m["deck"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


def build_gold_star_bridge(out_path: Path):
    """I-95 Gold Star Memorial Bridge (high cantilever steel highway deck truss flanking Thames River corridor)."""
    reset_scene()
    root = make_group("Gold_Star_Bridge")
    m = nhp_materials()
    bm_lift, bm_conc, bm_granite = bmesh.new(), bmesh.new(), bmesh.new()

    deck_y = 32.0
    half_w = 14.0
    z_min, z_max = -260.0, 260.0
    # Continuous twin highway deck slab + jersey barriers
    seg_box(bm_conc, -half_w, half_w, deck_y, deck_y + 2.2, z_min, z_max, step=20.0)
    seg_box(bm_conc, -half_w, -half_w + 0.9, deck_y + 2.2, deck_y + 3.5, z_min, z_max, step=20.0)
    seg_box(bm_conc, half_w - 0.9, half_w, deck_y + 2.2, deck_y + 3.5, z_min, z_max, step=20.0)

    # Haunched cantilever under-deck truss silhouette (twin ribs at +/-11.5 m)
    z_pts = list(range(-260, 261, 20))
    for xt in (-11.5, 11.5):
        for i in range(len(z_pts) - 1):
            z0, z1 = z_pts[i], z_pts[i + 1]
            # Deeper truss over main channel piers at +/-90 m
            d0 = 8.5 + 11.0 * max(0.0, 1.0 - abs(abs(z0) - 90.0) / 70.0)
            d1 = 8.5 + 11.0 * max(0.0, 1.0 - abs(abs(z1) - 90.0) / 70.0)
            y0, y1 = deck_y - d0, deck_y - d1
            add_beam_between(bm_lift, (xt, y0, z0), (xt, y1, z1), 0.95, 0.95)
            add_beam_between(bm_lift, (xt, deck_y, z0), (xt, y0, z0), 0.72, 0.72)
            add_beam_between(bm_lift, (xt, deck_y, z0), (xt, y1, z1), 0.56, 0.56)

    # Concrete H-frame piers plunging into the Thames River
    for zp in (-210.0, -90.0, 90.0, 210.0):
        box(bm_granite, -14.5, 14.5, -18.0, 3.0, zp - 4.5, zp + 4.5)
        for xp in (-10.5, 10.5):
            box(bm_conc, xp - 2.6, xp + 2.6, 3.0, deck_y - 12.0, zp - 3.0, zp + 3.0)
        box(bm_conc, -13.0, 13.0, deck_y - 15.0, deck_y - 11.5, zp - 2.6, zp + 2.6)

    finish_bm_mesh("GoldStar_TrussSteel", bm_lift, m["lift"], root, uv_scale=0.14)
    finish_bm_mesh("GoldStar_ConcreteDeck", bm_conc, m["conc"], root, uv_scale=0.14)
    finish_bm_mesh("GoldStar_GranitePiers", bm_granite, m["granite"], root, uv_scale=0.16)
    export_glb(str(out_path), merge_by_material=False)


def build_mystic_river_bascule(out_path: Path):
    """128 m Amtrak Mystic River Bascule Bridge (Mystic, CT) with counterweight tower & operator cabin."""
    reset_scene()
    root = make_group("Mystic_River_Bascule")
    m = nhp_materials()
    bm_steel, bm_lift, bm_granite, bm_conc, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    x_left, x_right = 3.80, -8.00
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, -64.0, 64.0, step=8.0)

    # Fixed approach plate-girder spans
    for za, zb in ((-64.0, -30.0), (26.0, 64.0)):
        for xt in (x_left, x_right):
            seg_box(bm_steel, xt - 0.35, xt + 0.35, -1.9, 1.85, za, zb, step=8.0)

    # Central bascule Warren through-truss leaf (z in [-26..+26])
    leaf_z = [-26.0, -13.0, 0.0, 13.0, 26.0]
    leaf_y = [11.2, 9.5, 7.6, 5.4, 3.6]
    for xt in (x_left, x_right):
        for i in range(len(leaf_z) - 1):
            z0, z1 = leaf_z[i], leaf_z[i + 1]
            add_beam_between(bm_lift, (xt, -1.45, z0), (xt, -1.45, z1), 0.62, 0.62)
            add_beam_between(bm_lift, (xt, leaf_y[i], z0), (xt, leaf_y[i + 1], z1), 0.56, 0.56)
            add_beam_between(bm_lift, (xt, -1.45, z0), (xt, leaf_y[i], z0), 0.46, 0.46)
            add_beam_between(bm_lift, (xt, leaf_y[i], z0), (xt, -1.45, z1), 0.36, 0.36)
        # Overhead heel counterweight frame (-30..-20)
        add_beam_between(bm_lift, (xt, -1.45, -30.0), (xt, 16.5, -26.0), 0.72, 0.72)
        add_beam_between(bm_lift, (xt, -1.45, -20.0), (xt, 16.5, -23.0), 0.68, 0.68)
        add_beam_between(bm_lift, (xt, 16.5, -26.0), (xt, 16.5, -23.0), 0.60, 0.60)
    for z, yt in ((-26.0, 11.2), (-13.0, 9.5)):
        add_beam_between(bm_lift, (x_right, yt, z), (x_left, yt, z), 0.42, 0.42)
    box(bm_conc, x_right - 0.35, x_left + 0.35, 11.2, 16.2, -31.0, -21.5)

    # Control house perched on +X pier
    box(bm_granite, x_left + 0.9, x_left + 4.8, -12.0, 1.8, -32.0, -22.5)
    box(bm_steel, x_left + 1.1, x_left + 4.6, 1.8, 3.8, -31.6, -22.9)
    box(bm_deck, x_left + 1.28, x_left + 4.42, 3.8, 5.4, -31.4, -23.1)
    add_hipped_roof(bm_steel, x_left + 0.65, x_left + 5.05, 5.4, 7.1, -32.0, -22.5, inset=1.3)

    # Granite piers & shore abutments
    for zp in (-28.0, 26.0):
        add_cutwater_pier(bm_granite, x_left, x_right, zp, y_bot=-12.0, y_top=-1.85, half_z=3.0, nose_x=2.2)
    for za, zb in ((-68.0, -63.0), (63.0, 68.0)):
        box(bm_granite, x_right - 2.6, x_left + 2.6, -12.0, -1.05, za, zb)

    finish_bm_mesh("Mystic_ApproachSteel", bm_steel, m["steel"], root, uv_scale=0.18)
    finish_bm_mesh("Mystic_BasculeSteel", bm_lift, m["lift"], root, uv_scale=0.18)
    finish_bm_mesh("Mystic_GranitePiers", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("Mystic_Counterweight", bm_conc, m["conc"], root, uv_scale=0.20)
    finish_bm_mesh("Mystic_Deck", bm_deck, m["deck"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


def build_new_london_union_station(out_path: Path):
    """1887 H.H. Richardson Romanesque red-brick New London Union Station with hipped slate roof."""
    reset_scene()
    root = make_group("New_London_Union_Station")
    m = nhp_materials()
    bm_brick, bm_granite, bm_slate, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Ground plinth sinking to -6 m for clean slope seating
    box(bm_granite, -11.0, 11.0, -6.0, 1.2, -30.0, 30.0)
    # Main red-brick hall (60 m x 20 m x 11 m)
    box(bm_brick, -9.8, 9.8, 1.2, 11.2, -28.0, 28.0)
    # Corner Romanesque projecting pavilions
    for sz in (-21.0, 21.0):
        box(bm_brick, -11.2, 11.2, 1.2, 13.0, sz - 5.5, sz + 5.5)
        add_hipped_roof(bm_slate, -12.4, 12.4, sz - 6.7 if False else 13.0, 17.5, sz - 6.7, sz + 6.7, inset=3.2)
    # Main steep hipped slate roof with deep overhanging Richardson eaves
    add_hipped_roof(bm_slate, -11.6, 11.6, 11.2, 19.2, -29.8, 29.8, inset=4.8)
    # Central projecting gabled entrance porch facing tracks (+X)
    box(bm_brick, 9.8, 13.4, 1.2, 10.6, -7.5, 7.5)
    box(bm_granite, 10.0, 13.6, 1.2, 6.2, -5.0, 5.0)
    add_hipped_roof(bm_slate, 9.2, 14.2, 10.6, 15.0, -8.2, 8.2, inset=2.6)
    # Recessed dark window bays along both long facades
    for z in range(-24, 25, 6):
        if abs(z) < 6:
            continue
        box(bm_deck, 9.65, 9.95, 3.0, 8.6, z - 1.6, z + 1.6)
        box(bm_deck, -9.95, -9.65, 3.0, 8.6, z - 1.6, z + 1.6)
        box(bm_granite, 9.6, 10.05, 8.6, 9.2, z - 1.9, z + 1.9)
        box(bm_granite, -10.05, -9.6, 8.6, 9.2, z - 1.9, z + 1.9)

    finish_bm_mesh("NLUS_Brick", bm_brick, m["brick"], root, uv_scale=0.28)
    finish_bm_mesh("NLUS_Granite", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("NLUS_SlateRoof", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_bm_mesh("NLUS_Windows", bm_deck, m["deck"], root, uv_scale=0.40)
    export_glb(str(out_path), merge_by_material=False)


def build_westerly_depot(out_path: Path):
    """Historic 1912 Westerly RI brick & granite-trim station depot near Pawcatuck River."""
    reset_scene()
    root = make_group("Westerly_Depot")
    m = nhp_materials()
    bm_brick, bm_granite, bm_slate, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_granite, -7.8, 7.8, -6.0, 1.0, -21.0, 21.0)
    box(bm_brick, -6.8, 6.8, 1.0, 6.8, -19.5, 19.5)
    # Granite belt course & cornice trim
    box(bm_granite, -7.1, 7.1, 6.4, 7.0, -19.8, 19.8)
    add_hipped_roof(bm_slate, -8.8, 8.8, 7.0, 11.4, -21.6, 21.6, inset=3.6)
    # Trackside canopy overhang
    box(bm_slate, 6.8, 10.6, 4.1, 4.5, -20.5, 20.5)
    for z in range(-18, 19, 6):
        box(bm_granite, 9.6, 10.0, 1.0, 4.1, z - 0.2, z + 0.2)
    for z in range(-15, 16, 5):
        box(bm_deck, 6.65, 6.95, 2.2, 5.2, z - 1.2, z + 1.2)
        box(bm_deck, -6.95, -6.65, 2.2, 5.2, z - 1.2, z + 1.2)

    finish_bm_mesh("Westerly_Brick", bm_brick, m["brick"], root, uv_scale=0.30)
    finish_bm_mesh("Westerly_Granite", bm_granite, m["granite"], root, uv_scale=0.25)
    finish_bm_mesh("Westerly_SlateRoof", bm_slate, m["slate"], root, uv_scale=0.32)
    finish_bm_mesh("Westerly_Windows", bm_deck, m["deck"], root, uv_scale=0.40)
    export_glb(str(out_path), merge_by_material=False)


def build_kingston_depot(out_path: Path):
    """1875 Victorian Stick-style painted clapboard Kingston RI depot with steep slate roof."""
    reset_scene()
    root = make_group("Kingston_Depot")
    m = nhp_materials()
    bm_wood, bm_granite, bm_slate, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_granite, -7.2, 7.2, -6.0, 0.9, -18.0, 18.0)
    box(bm_wood, -5.8, 5.8, 0.9, 6.6, -15.8, 15.8)
    # Steep Stick-style roof & overhanging eaves
    add_hipped_roof(bm_slate, -8.2, 8.2, 6.6, 12.6, -18.2, 18.2, inset=3.2)
    # Bay window turret facing track (+X)
    box(bm_wood, 5.8, 7.8, 0.9, 6.2, -3.2, 3.2)
    add_hipped_roof(bm_slate, 5.4, 8.4, 6.2, 9.6, -3.8, 3.8, inset=1.5)
    # Wraparound porch posts
    for z in range(-14, 15, 7):
        box(bm_wood, 7.1, 7.45, 0.9, 3.9, z - 0.18, z + 0.18)
        box(bm_wood, -7.45, -7.1, 0.9, 3.9, z - 0.18, z + 0.18)
    for z in range(-12, 13, 6):
        box(bm_deck, 5.65, 5.95, 2.1, 5.0, z - 1.0, z + 1.0)
        box(bm_deck, -5.95, -5.65, 2.1, 5.0, z - 1.0, z + 1.0)

    finish_bm_mesh("Kingston_Clapboard", bm_wood, m["wood"], root, uv_scale=0.35)
    finish_bm_mesh("Kingston_Granite", bm_granite, m["granite"], root, uv_scale=0.25)
    finish_bm_mesh("Kingston_SlateRoof", bm_slate, m["slate"], root, uv_scale=0.32)
    finish_bm_mesh("Kingston_Windows", bm_deck, m["deck"], root, uv_scale=0.40)
    export_glb(str(out_path), merge_by_material=False)


def build_coastal_mill_complex(out_path: Path):
    """Historic New England red-brick coastal textile mill with clerestory roof & tall smokestack."""
    reset_scene()
    root = make_group("Coastal_Mill_Complex")
    m = nhp_materials()
    bm_brick, bm_granite, bm_slate, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_granite, -13.0, 13.0, -6.0, 1.2, -32.0, 32.0)
    # Four-story main brick mill block
    box(bm_brick, -11.8, 11.8, 1.2, 16.5, -30.5, 30.5)
    # Slate roof + central clerestory monitor
    add_hipped_roof(bm_slate, -12.6, 12.6, 16.5, 20.5, -31.2, 31.2, inset=2.6)
    box(bm_brick, -3.5, 3.5, 19.2, 22.8, -22.0, 22.0)
    box(bm_slate, -4.1, 4.1, 22.8, 23.6, -22.6, 22.6)
    # Corner stair tower
    box(bm_brick, 11.0, 17.5, 1.2, 23.5, -10.0, -2.5)
    add_hipped_roof(bm_slate, 10.6, 18.0, 23.5, 27.0, -10.4, -2.1, inset=2.0)
    # Tall square-base tapering brick smokestack
    box(bm_brick, 13.0, 17.6, -6.0, 12.0, 15.0, 19.6)
    box(bm_brick, 13.5, 17.1, 12.0, 26.0, 15.5, 19.1)
    box(bm_brick, 13.9, 16.7, 26.0, 38.0, 15.9, 18.7)
    box(bm_granite, 13.5, 17.1, 37.6, 39.0, 15.5, 19.1)
    # Industrial window rhythm
    for y in (3.2, 7.0, 10.8, 13.8):
        for z in range(-26, 27, 5):
            box(bm_deck, 11.65, 11.95, y, y + 2.3, z - 1.1, z + 1.1)
            box(bm_deck, -11.95, -11.65, y, y + 2.3, z - 1.1, z + 1.1)

    finish_bm_mesh("Mill_Brick", bm_brick, m["brick"], root, uv_scale=0.25)
    finish_bm_mesh("Mill_Granite", bm_granite, m["granite"], root, uv_scale=0.22)
    finish_bm_mesh("Mill_SlateRoof", bm_slate, m["slate"], root, uv_scale=0.28)
    finish_bm_mesh("Mill_Windows", bm_deck, m["deck"], root, uv_scale=0.35)
    export_glb(str(out_path), merge_by_material=False)


def build_coastal_church_steeple(out_path: Path):
    """Classic New England white clapboard congregational church with tall tapered steeple."""
    reset_scene()
    root = make_group("Coastal_Church_Steeple")
    m = nhp_materials()
    bm_wood, bm_granite, bm_slate, bm_deck = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_granite, -9.0, 9.0, -6.0, 1.1, -15.5, 15.5)
    # Nave
    box(bm_wood, -7.8, 7.8, 1.1, 9.8, -14.0, 12.0)
    add_hipped_roof(bm_slate, -8.8, 8.8, 9.8, 15.8, -14.8, 12.8, inset=2.8)
    # Front vestibule + portico columns
    box(bm_wood, -5.2, 5.2, 1.1, 9.2, 12.0, 15.6)
    for cx in (-4.0, -1.4, 1.4, 4.0):
        box(bm_wood, cx - 0.35, cx + 0.35, 1.1, 8.4, 16.0, 16.7)
    box(bm_wood, -5.4, 5.4, 8.4, 9.4, 15.4, 17.2)
    # Tiered white steeple + tall slate spire
    box(bm_wood, -3.2, 3.2, 12.0, 19.5, 9.2, 15.6)
    box(bm_wood, -2.5, 2.5, 19.5, 24.5, 9.9, 14.9)
    box(bm_wood, -1.7, 1.7, 24.5, 28.0, 10.7, 14.1)
    # Tapered spire stages
    for i, (w, y0, y1) in enumerate([(1.5, 28.0, 32.0), (1.05, 32.0, 36.0), (0.65, 36.0, 40.0), (0.28, 40.0, 43.5)]):
        box(bm_slate, -w, w, y0, y1, 12.4 - w, 12.4 + w)
    # Tall arched side windows
    for z in range(-10, 10, 5):
        box(bm_deck, 7.65, 7.95, 2.8, 7.6, z - 0.9, z + 0.9)
        box(bm_deck, -7.95, -7.65, 2.8, 7.6, z - 0.9, z + 0.9)

    finish_bm_mesh("Church_Clapboard", bm_wood, m["wood"], root, uv_scale=0.35)
    finish_bm_mesh("Church_Granite", bm_granite, m["granite"], root, uv_scale=0.25)
    finish_bm_mesh("Church_Slate", bm_slate, m["slate"], root, uv_scale=0.32)
    finish_bm_mesh("Church_Windows", bm_deck, m["deck"], root, uv_scale=0.40)
    export_glb(str(out_path), merge_by_material=False)


def build_coastal_marina_boathouse(out_path: Path):
    """New England shoreline timber boathouse, pier pilings, dock finger piers & moored boats."""
    reset_scene()
    root = make_group("Coastal_Marina_Boathouse")
    m = nhp_materials()
    bm_wood, bm_slate, bm_deck, bm_granite = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Main pier deck & pilings
    box(bm_deck, -18.0, 18.0, 0.8, 1.35, -6.0, 6.0)
    for x in range(-16, 17, 8):
        for z in (-5.2, 5.2):
            box(bm_deck, x - 0.35, x + 0.35, -6.5, 1.9, z - 0.35, z + 0.35)
    # Boathouse perched on pier
    box(bm_wood, -10.0, 10.0, 1.35, 6.8, -5.0, 5.0)
    add_hipped_roof(bm_slate, -11.0, 11.0, 6.8, 10.8, -6.0, 6.0, inset=2.4)
    # Finger piers extending out
    for x in (-12.0, 0.0, 12.0):
        box(bm_deck, x - 1.2, x + 1.2, 0.6, 1.0, 6.0, 22.0)
        for z in (12.0, 20.0):
            box(bm_deck, x - 0.3, x + 0.3, -6.0, 2.1, z - 0.3, z + 0.3)
    # Three simple stylized moored coastal sailboats/launches (hull + cabin)
    for bx in (-6.0, 6.0, 18.0):
        box(bm_wood, bx - 1.9, bx + 1.9, -0.3, 1.1, 10.0, 20.5)
        box(bm_granite, bx - 1.2, bx + 1.2, 1.1, 2.5, 12.5, 16.5)

    finish_bm_mesh("Marina_Wood", bm_wood, m["wood"], root, uv_scale=0.35)
    finish_bm_mesh("Marina_Slate", bm_slate, m["slate"], root, uv_scale=0.30)
    finish_bm_mesh("Marina_Deck", bm_deck, m["deck"], root, uv_scale=0.30)
    finish_bm_mesh("Marina_HullCabin", bm_granite, m["granite"], root, uv_scale=0.30)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_connecticut_river_bridge(out_dir / "connecticut-river-bridge.raw.glb")
    build_thames_river_bridge(out_dir / "thames-river-bridge.raw.glb")
    build_gold_star_bridge(out_dir / "gold-star-bridge.raw.glb")
    build_mystic_river_bascule(out_dir / "mystic-river-bascule.raw.glb")
    build_new_london_union_station(out_dir / "new-london-union-station.raw.glb")
    build_westerly_depot(out_dir / "westerly-depot.raw.glb")
    build_kingston_depot(out_dir / "kingston-depot.raw.glb")
    build_coastal_mill_complex(out_dir / "coastal-mill-complex.raw.glb")
    build_coastal_church_steeple(out_dir / "coastal-church-steeple.raw.glb")
    build_coastal_marina_boathouse(out_dir / "coastal-marina-boathouse.raw.glb")


if __name__ == "__main__":
    main()
