"""Dedicated per-leg Northeast Corridor flagship landmarks (New Haven <-> Providence).

Generates Meshopt-ready GLBs directly into src/generated/lines/new-haven-providence/landmarks/:
  1. connecticut-river-bridge.glb -- 484 m 1907 NYNH&H / Amtrak Connecticut River Railroad Bridge
                                     between Old Saybrook & Old Lyme, CT (pastM 55856): eight riveted
                                     Baltimore/Pratt through-truss river spans + iconic Scherzer
                                     rolling-lift bascule drawspan with curved rocker cradle, overhead
                                     concrete counterweight & signal tower on dressed granite piers.
  2. thames-river-bridge.glb      -- 428 m 1919/2008 Amtrak Thames River Vertical-Lift Bridge between
                                     New London & Groton, CT (pastM 83521): twin monumental 45 m steel
                                     vertical-lift towers with top machinery houses, spoked cable sheave
                                     wheels, hanging concrete counterweights, 57 m Warren through-truss
                                     lift span + four heavy fixed through-truss river spans on massive
                                     1919 granite-faced river piers.

Coordinate convention (glTF Y-up via station_common, curved along track via followTrack=true):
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
    # Overhead portal & sway struts strictly y >= 8.2 m!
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
    """Spoked lift-bridge cable sheave wheel oriented in the YZ plane at x = cx."""
    pts_outer = [(cy + r * math.cos(2 * math.pi * i / segs), cz + r * math.sin(2 * math.pi * i / segs)) for i in range(segs)]
    r_in = r * 0.78
    pts_inner = [(cy + r_in * math.cos(2 * math.pi * i / segs), cz + r_in * math.sin(2 * math.pi * i / segs)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        oy0, oz0 = pts_outer[i]
        oy1, oz1 = pts_outer[j]
        iy0, iz0 = pts_inner[i]
        iy1, iz1 = pts_inner[j]
        # Rim segment box via beam
        add_beam_between(bm, (cx, 0.5 * (oy0 + iy0), 0.5 * (oz0 + iz0)), (cx, 0.5 * (oy1 + iy1), 0.5 * (oz1 + iz1)), half_w * 2.0, r - r_in)
    # 4 diametric spokes
    for k in range(4):
        a = math.pi * k / 4.0
        dy, dz = r_in * math.cos(a), r_in * math.sin(a)
        add_beam_between(bm, (cx, cy - dy, cz - dz), (cx, cy + dy, cz + dz), half_w * 1.1, 0.28)
    # Hub block
    box(bm, cx - half_w * 1.4, cx + half_w * 1.4, cy - 0.55, cy + 0.55, cz - 0.55, cz + 0.55)


def build_connecticut_river_bridge(out_path: Path):
    """484 m 1907 Connecticut River Railroad Bridge (Old Saybrook - Old Lyme, pastM 55856, span [-242..+242]).

    Signature features:
      - Eight multi-span riveted Baltimore/Pratt through-truss river spans across the broad mouth
        of the Connecticut River ([-242..-80] west spans and [-20..+242] east spans)
      - Historic 1907 Scherzer rolling-lift bascule channel drawspan (z in [-80..-20]) near the Old Saybrook
        navigation channel, complete with curved rolling track, high concrete overhead counterweight, and
        operator control house on the north (+X) channel pier
      - Heavy New England brownstone/granite piers with ice-breaker cutwaters plunging to y = -16 m
    """
    reset_scene()
    root = make_group("Connecticut_River_Bridge")
    mat_steel = make_pbr_material("CTRB_Steel", "#3c434a", roughness=0.58, metallic=0.52)
    mat_granite = make_pbr_material("CTRB_Granite", "#8c8277", roughness=0.88)
    mat_conc = make_pbr_material("CTRB_Concrete", "#a9a296", roughness=0.86)
    mat_deck = make_pbr_material("CTRB_Deck", "#494540", roughness=0.90)

    bm_steel = bmesh.new()
    bm_granite = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left = 3.80
    x_right = -8.00
    z_min, z_max = -242.0, 242.0

    # Continuous segmented ballast trough deck strictly below sleepers (y <= -1.05 m)
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, z_min, z_max, step=8.0)

    # 1. Eight Fixed Riveted Through-Truss River Spans (54 m each)
    fixed_spans = [
        (-242.0, -188.0, 5),
        (-188.0, -134.0, 5),
        (-134.0, -80.0, 5),
        (-20.0, 32.0, 5),
        (32.0, 84.0, 5),
        (84.0, 136.0, 5),
        (136.0, 189.0, 5),
        (189.0, 242.0, 5),
    ]
    for za, zb, npan in fixed_spans:
        add_truss_span(bm_steel, x_left, x_right, za, zb, n_panels=npan, top_y=10.6, hip_ends=True)

    # 2. Scherzer Rolling-Lift Bascule Drawspan (z in [-80..-20], heel on west pier -80..-58, leaf -58..-20)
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
        # Rocker quadrant & overhead counterweight portal frame (z in [-80..-58])
        add_beam_between(bm_steel, (xt, -1.45, -80.0), (xt, -1.45, -58.0), 0.66, 0.66)
        add_beam_between(bm_steel, (xt, -1.45, -80.0), (xt, 17.6, -74.0), 0.68, 0.68)
        add_beam_between(bm_steel, (xt, -1.45, -58.0), (xt, 17.6, -65.0), 0.68, 0.68)
        add_beam_between(bm_steel, (xt, 17.6, -74.0), (xt, 17.6, -65.0), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, 11.0, -58.0), (xt, 17.6, -74.0), 0.46, 0.46)
        # Curved rocker quadrant arc
        add_beam_between(bm_steel, (xt, -1.45, -79.0), (xt, 3.0, -73.0), 0.56, 0.56)
        add_beam_between(bm_steel, (xt, 3.0, -73.0), (xt, 7.4, -65.5), 0.56, 0.56)
        add_beam_between(bm_steel, (xt, 7.4, -65.5), (xt, 11.0, -58.0), 0.56, 0.56)

    for z, yt in ((-58.0, 11.0), (-48.5, 9.6), (-39.0, 8.2)):
        add_beam_between(bm_steel, (x_right, yt, z), (x_left, yt, z), 0.42, 0.42)
    # Concrete overhead counterweight block with steel framing straps & vertical stiffener ribs (y = 11.8..17.0 m)
    box(bm_conc, x_right - 0.4, x_left + 0.4, 11.8, 17.0, -75.2, -65.8)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 11.6, 12.15, -75.4, -65.6)
    box(bm_steel, x_right - 0.55, x_left + 0.55, 16.65, 17.2, -75.4, -65.6)
    for xr in (x_right + 0.4, XM - 2.6, XM + 2.6, x_left - 0.4):
        box(bm_steel, xr - 0.22, xr + 0.22, 11.6, 17.2, -75.45, -65.55)

    # Sculpted cantilevered operator signal tower on +X bascule pier (recessed windows + hip roof!)
    box(bm_granite, x_left + 0.9, x_left + 5.2, -16.0, 2.0, -75.0, -65.5)
    box(bm_granite, x_left + 0.7, x_left + 5.4, 1.65, 2.15, -75.2, -65.3)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 2.15, 4.05, -74.6, -65.9)
    box(bm_steel, x_left + 1.1, x_left + 5.0, 5.85, 6.65, -74.6, -65.9)
    box(bm_deck, x_left + 1.32, x_left + 4.78, 4.00, 5.90, -74.38, -66.12)
    for mx in (x_left + 1.18, x_left + 3.05, x_left + 4.92):
        for mz in (-74.52, -70.25, -65.98):
            if not (abs(mx - (x_left + 3.05)) < 0.2 and abs(mz + 70.25) < 0.2):
                box(bm_steel, mx - 0.14, mx + 0.14, 4.00, 5.90, mz - 0.14, mz + 0.14)
    box(bm_steel, x_left + 0.55, x_left + 5.55, 6.60, 7.02, -75.15, -65.35)
    box(bm_steel, x_left + 1.25, x_left + 4.85, 7.02, 7.85, -74.25, -66.25)
    box(bm_steel, x_left + 2.05, x_left + 4.05, 7.85, 8.45, -73.25, -67.25)

    # 3. Cut-Granite River Piers with Ice-Breaker Cutwaters & Shore Abutments (y = -16.0..-1.85 m)
    for zp in (-188.0, -134.0, -80.0, -58.0, -20.0, 32.0, 84.0, 136.0, 189.0):
        hz = 3.0 if zp in (-80.0, -58.0, -20.0) else 2.1
        add_cutwater_pier(bm_granite, x_left, x_right, zp, y_bot=-16.0, y_top=-1.85, half_z=hz, nose_x=2.4)

    for za, zb in ((-249.0, -241.5), (241.5, 249.0)):
        box(bm_granite, x_right - 2.8, x_left + 2.8, -16.0, -1.05, za, zb)
        box(bm_granite, x_right - 3.2, x_right - 1.5, -16.0, 1.10, za, zb)
        box(bm_granite, x_left + 1.5, x_left + 3.2, -16.0, 1.10, za, zb)

    finish_bm_mesh("CTRiver_TrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("CTRiver_GranitePiers", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("CTRiver_Counterweight", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("CTRiver_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_thames_river_bridge(out_path: Path):
    """428 m 1919/2008 Amtrak Thames River Vertical-Lift Bridge (New London - Groton, pastM 83521, span [-214..+214]).

    Signature features:
      - Central 58 m (190 ft) modern 2008 heavy Warren through-truss vertical-lift span (z in [-29..+29])
      - Twin monumental 44 m (145 ft) steel vertical-lift towers at z = +/-30 m with battered rear
        back-stay legs, open lattice portal X-bracing (strictly y >= 8.4 m!), top machinery houses,
        spoked 4.6 m diameter lift sheave wheels, vertical steel lift cables, and massive hanging
        concrete counterweights riding inside the upper towers
      - Four massive 1919 fixed heavy riveted Warren/Pratt through-truss approach river spans
        ([-214..-126], [-126..-44], [+44..+129], [+129..+214])
      - Over-engineered 1919 granite-faced river piers plunging to y = -18 m
    """
    reset_scene()
    root = make_group("Thames_River_Bridge")
    mat_steel = make_pbr_material("TRB_Steel", "#353c43", roughness=0.55, metallic=0.56)
    mat_lift = make_pbr_material("TRB_LiftSteel", "#464f58", roughness=0.50, metallic=0.58)
    mat_granite = make_pbr_material("TRB_Granite", "#969085", roughness=0.87)
    mat_conc = make_pbr_material("TRB_Concrete", "#aaa499", roughness=0.85)
    mat_deck = make_pbr_material("TRB_Deck", "#484540", roughness=0.90)

    bm_steel = bmesh.new()
    bm_lift = bmesh.new()
    bm_granite = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left = 3.80
    x_right = -8.00
    z_min, z_max = -214.0, 214.0

    # Continuous segmented ballast trough deck strictly below sleepers (y <= -1.05 m)
    seg_box(bm_deck, x_right - 0.50, x_left + 0.50, -2.05, -1.05, z_min, z_max, step=8.0)

    # 1. Central 58 m 2008 Modern Vertical-Lift Warren Through-Truss Span (z in [-29..+29])
    add_truss_span(bm_lift, x_left, x_right, -29.0, 29.0, n_panels=6, top_y=11.8, hip_ends=False)

    # 2. Twin Iconic 44 m Vertical-Lift Steel Towers flanking the channel at z = +/-29.5..+/-43.5 m
    for sign in (-1.0, 1.0):
        zf = sign * 29.8
        zb = sign * 43.2
        z_top_rear = zf + sign * 4.6
        levels = [-1.4, 8.6, 16.0, 23.4, 30.8, 38.2, 44.0]
        for xt in (x_left + 0.15, x_right - 0.15):
            # Vertical main lift-guide tower column + battered back-stay leg
            add_beam_between(bm_lift, (xt, -1.5, zf), (xt, 44.0, zf), 0.78, 0.78)
            add_beam_between(bm_lift, (xt, -1.5, zb), (xt, 44.0, z_top_rear), 0.70, 0.70)
            # Horizontal struts & K/X side bracing between front & back tower legs
            for k in range(len(levels) - 1):
                y0, y1 = levels[k], levels[k + 1]
                t0 = (y0 + 1.5) / 45.5
                t1 = (y1 + 1.5) / 45.5
                zr0 = zb + (z_top_rear - zb) * t0
                zr1 = zb + (z_top_rear - zb) * t1
                add_beam_between(bm_lift, (xt, y1, zf), (xt, y1, zr1), 0.40, 0.40)
                add_beam_between(bm_lift, (xt, y0, zf), (xt, y1, zr1), 0.30, 0.30)
                add_beam_between(bm_lift, (xt, y1, zf), (xt, y0, zr0), 0.30, 0.30)
            # Vertical steel counterweight hoist cables running from sheave down to lift-span corner & counterweight
            add_beam_between(bm_steel, (xt, 11.8, zf - sign * 0.5), (xt, 45.5, zf - sign * 0.5), 0.16, 0.16)
            add_beam_between(bm_steel, (xt, 34.0, zf + sign * 2.5), (xt, 45.5, zf + sign * 2.5), 0.18, 0.18)
            # Sculpted spoked cable sheave wheel perched atop each tower corner!
            add_sheave_wheel(bm_steel, xt, 45.8, zf + sign * 1.1, r=2.2, half_w=0.40, segs=12)

        # Transverse tower portal bracing strictly for y >= 8.6 m (clears trains & catenary by 2.8+ m!)
        for k in range(1, len(levels)):
            yl = levels[k]
            add_beam_between(bm_lift, (x_right - 0.15, yl, zf), (x_left + 0.15, yl, zf), 0.50, 0.50)
            if k < len(levels) - 1:
                yn = levels[k + 1]
                add_beam_between(bm_lift, (x_right - 0.15, yl, zf), (x_left + 0.15, yn, zf), 0.28, 0.28)
                add_beam_between(bm_lift, (x_left + 0.15, yl, zf), (x_right - 0.15, yn, zf), 0.28, 0.28)

        # Top machinery & operator house spanning tower crown with recessed louver/window bands & pitched cap (y = 43.8..48.8 m)
        zm0, zm1 = sorted((zf - sign * 0.7, zf + sign * 5.2))
        box(bm_lift, x_right - 0.65, x_left + 0.65, 43.8, 45.2, zm0, zm1)
        box(bm_lift, x_right - 0.65, x_left + 0.65, 46.7, 47.7, zm0, zm1)
        box(bm_deck, x_right - 0.48, x_left + 0.48, 45.15, 46.75, zm0 + 0.16, zm1 - 0.16)
        for mx in (x_right - 0.55, XM - 2.6, XM + 2.6, x_left + 0.55):
            box(bm_lift, mx - 0.22, mx + 0.22, 45.15, 46.75, zm0 - 0.05, zm1 + 0.05)
        box(bm_steel, x_right - 1.05, x_left + 1.05, 47.65, 48.20, zm0 - 0.35, zm1 + 0.35)
        box(bm_steel, x_right - 0.35, x_left + 0.35, 48.20, 48.95, zm0 + 0.55, zm1 - 0.55)
        # Hanging concrete counterweight block with steel guide-shoe frame & vertical stiffener ribs (y = 28.5..35.8 m)
        zc0, zc1 = sorted((zf + sign * 1.0, zf + sign * 3.8))
        box(bm_conc, x_right + 0.45, x_left - 0.45, 28.5, 35.8, zc0, zc1)
        box(bm_steel, x_right + 0.30, x_left - 0.30, 28.3, 28.9, zc0 - 0.15, zc1 + 0.15)
        box(bm_steel, x_right + 0.30, x_left - 0.30, 35.4, 36.0, zc0 - 0.15, zc1 + 0.15)
        for xc in (x_right + 0.55, XM - 2.2, XM + 2.2, x_left - 0.55):
            box(bm_steel, xc - 0.20, xc + 0.20, 28.3, 36.0, zc0 - 0.18, zc1 + 0.18)

        # Short plate-girder transition under tower base between lift span & approach truss
        z_t0, z_t1 = sorted((sign * 29.0, sign * 44.0))
        for xs in (x_left + 0.15, x_right - 0.15):
            seg_box(bm_steel, xs - 0.28, xs + 0.28, -2.0, 1.85, z_t0, z_t1, step=7.5)

    # 3. Four Massive 1919 Fixed Heavy Steel Through-Truss Approach Spans (85 m each)
    for za, zb in ((-214.0, -129.0), (-129.0, -44.0), (44.0, 129.0), (129.0, 214.0)):
        add_truss_span(bm_steel, x_left, x_right, za, zb, n_panels=8, top_y=12.4, hip_ends=True)

    # 4. Massive Over-Engineered 1919 Granite-Faced River Piers (built wide for 4 tracks!) plunging to y = -18 m
    for zp in (-129.0, -36.5, 36.5, 129.0):
        hz = 7.8 if abs(zp) < 50.0 else 2.8
        add_cutwater_pier(bm_granite, x_left + 0.8, x_right - 0.8, zp, y_bot=-18.0, y_top=-1.85, half_z=hz, nose_x=2.8)

    # Bank abutments anchored cleanly into New London & Groton shorelines
    for za, zb in ((-221.0, -213.5), (213.5, 221.0)):
        box(bm_granite, x_right - 3.0, x_left + 3.0, -18.0, -1.05, za, zb)
        box(bm_granite, x_right - 3.4, x_right - 1.6, -18.0, 1.15, za, zb)
        box(bm_granite, x_left + 1.6, x_left + 3.4, -18.0, 1.15, za, zb)

    finish_bm_mesh("Thames_FixedTrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Thames_LiftTowersSteel", bm_lift, mat_lift, root, uv_scale=1.0)
    finish_bm_mesh("Thames_GranitePiers", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("Thames_Counterweights", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("Thames_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_connecticut_river_bridge(out_dir / "connecticut-river-bridge.raw.glb")
    build_thames_river_bridge(out_dir / "thames-river-bridge.raw.glb")


if __name__ == "__main__":
    main()
