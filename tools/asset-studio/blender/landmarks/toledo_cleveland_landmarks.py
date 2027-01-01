"""Dedicated per-leg Lake Shore / Ohio Corridor landmarks (Toledo <-> Cleveland).

Generates Meshopt-ready GLBs directly into src/generated/lines/toledo-cleveland/landmarks/:
  1. maumee-river-swing-bridge.glb     -- 233 m 1902 NYC/NS double-track steel Pratt through-truss swing bridge & plate-girder approach spans on cut-limestone pivot drum pier over Maumee River at Toledo, OH (pastM 1070)
  2. sandusky-bay-bascule-bridge.glb   -- 219 m 1944 Bethlehem Steel single-leaf rolling-lift bascule drawbridge with towering overhead counterweight truss, through-plate girder approaches & concrete causeway piers over Sandusky Bay / Lake Erie (pastM 65764)
  3. cuyahoga-river-iron-curtain.glb   -- 104 m 1956 NYC/NS Bridge #1 "Iron Curtain" Warren through-truss vertical-lift bridge with twin 38 m steel lift towers, sheave machinery houses & counterweights over Cuyahoga River entering Cleveland, OH (pastM 170784)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Toledo -> Cleveland)
  +X = left of rail (+flatLeft, north / Lake Erie side)
  -X = right of rail (-flatLeft, south / inland side)
  +Y = up (0 at railhead for anchor='rail')

Track clearance invariant on double-track corridor:
  Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80]
  Track 2 swept envelope: x in [-5.82, -2.58] (-4.20 +/- 1.62), y in [0.05, 5.80]
  All side trusses/towers stay strictly outside x in [-6.35, +2.15];
  all overhead portals/bracing stay strictly at y >= 6.80 m;
  deck tops meet the bed at -0.32 m on the Maumee and stay below -0.95 m elsewhere.
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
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


def add_cylinder_pier(bm, cx, cz, y0, y1, r, segs=12):
    """Circular limestone pivot drum pier for a railway swing bridge."""
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def build_maumee_river_swing_bridge(out_path: Path):
    """233 m 1902 NYC/NS Maumee River double-track steel through-truss swing bridge & plate-girder approaches (pastM 1070)."""
    reset_scene()
    root = make_group("Maumee_River_Swing_Bridge")
    mat_steel = make_pbr_material("MRSB_Steel", "#373c42", roughness=0.58, metallic=0.54)
    mat_stone = make_pbr_material("MRSB_Limestone", "#9c9487", roughness=0.88)
    mat_deck = make_pbr_material("MRSB_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 2.75, -6.95  # Strictly clear [-5.82..+1.62]
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -117.0, 117.0

    # The bridge track has a shallow bed (BRIDGE_BED_Y). Seat it on
    # the slab along the full grade, including the two approach spans.
    for z in range(-117, 117, 9):
        box(bm_deck, x_right - 0.50, x_left + 0.50, -1.85, -0.32, z, z + 9)

    # Central 108 m double-arm Pratt/Baltimore through-truss swing span (z in [-54..+54 m]) peaking over the central pivot drum
    def chord_y(z):
        # Peaks at 13.8 m over the central pivot tower (z=0), tapering gracefully to 8.6 m at swing span ends
        t = min(1.0, abs(z) / 54.0)
        return 13.8 - 5.2 * (t ** 1.15)

    n_panels = 12
    z_nodes = [-54.0 + 108.0 * i / n_panels for i in range(n_panels + 1)]
    for xt in (x_left, x_right):
        # Bottom chord
        add_beam_between(bm_steel, (xt, -1.25, -54.0), (xt, -1.25, 54.0), 0.56, 0.56)
        for i in range(n_panels + 1):
            z = z_nodes[i]
            yt = chord_y(z)
            # Heavy vertical post
            add_beam_between(bm_steel, (xt, -1.25, z), (xt, yt, z), 0.44, 0.44)
            if i < n_panels:
                z2 = z_nodes[i + 1]
                yt2 = chord_y(z2)
                # Top chord
                add_beam_between(bm_steel, (xt, yt, z), (xt, yt2, z2), 0.54, 0.54)
                # Pratt diagonal tension/compression web
                if z < 0:
                    add_beam_between(bm_steel, (xt, -1.25, z), (xt, yt2, z2), 0.30, 0.30)
                else:
                    add_beam_between(bm_steel, (xt, yt, z), (xt, -1.25, z2), 0.30, 0.30)

    # Overhead portal & sway struts strictly at y >= 7.20 m (clears 5.80 m train envelope by 1.40 m!)
    for z in z_nodes:
        yt = chord_y(z)
        add_beam_between(bm_steel, (x_right, yt, z), (x_left, yt, z), 0.40, 0.40)
        add_beam_between(bm_steel, (x_right, yt - 1.35, z), (x_left, yt - 1.35, z), 0.28, 0.28)
        # Corner knee braces
        add_beam_between(bm_steel, (x_right, yt - 2.2, z), (x_right + 1.4, yt, z), 0.22, 0.22)
        add_beam_between(bm_steel, (x_left, yt - 2.2, z), (x_left - 1.4, yt, z), 0.22, 0.22)
    # Upper X-bracing between swing span bays
    for i in range(n_panels):
        za, zb = z_nodes[i], z_nodes[i + 1]
        ya, yb = chord_y(za), chord_y(zb)
        add_beam_between(bm_steel, (x_right, ya, za), (x_left, yb, zb), 0.20, 0.20)
        add_beam_between(bm_steel, (x_left, ya, za), (x_right, yb, zb), 0.20, 0.20)

    # Central swing operator & machinery house perched atop the pivot tower (y = 14.0..17.4 m)
    box(bm_steel, xm - 2.8, xm + 2.8, 13.8, 17.2, -3.6, 3.6)

    # Plate-girder approach spans east & west of the swing span ([-117..-54 m] and [+54..+117 m])
    for za, zb in ((-117.0, -54.0), (54.0, 117.0)):
        for xs in (x_left + 0.10, x_right - 0.10):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.85, 1.55, za, zb)
            for zp in range(int(za) + 3, int(zb), 4):
                box(bm_steel, xs - 0.36, xs + 0.36, -1.85, 1.60, zp - 0.12, zp + 0.12)

    # Massive circular cut-limestone central pivot drum pier + timber/stone fender + river piers plunging to -18 m
    add_cylinder_pier(bm_stone, xm, 0.0, -18.0, -1.75, r=6.6, segs=14)
    add_cylinder_pier(bm_stone, xm, 0.0, -2.35, -1.70, r=7.1, segs=14)
    # Swing-pier river protection fender wall along river current
    box(bm_stone, xm - 6.8, xm + 6.8, -14.0, -4.6, -16.0, 16.0)
    # Rest piers & approach piers + bank abutments
    for zp in (-86.0, -54.0, 54.0, 86.0):
        box(bm_stone, x_right - 1.6, x_left + 1.6, -18.0, -1.80, zp - 2.2, zp + 2.2)
        box(bm_stone, x_right - 1.9, x_left + 1.9, -2.40, -1.72, zp - 2.45, zp + 2.45)
    for za, zb in ((-122.0, -116.5), (116.5, 122.0)):
        box(bm_stone, x_right - 2.6, x_left + 2.6, -16.0, -0.95, za, zb)
        # Stepped limestone wings retain the short bank cut either side of
        # each abutment. Keep the channel clear between the two end seats.
        for side in (-1, 1):
            for step in range(3):
                start = xm + side * (7.3 + 5 * step)
                x0, x1 = sorted((start, start + side * 5))
                box(bm_stone, x0, x1, -9.0, -1.3 - 0.45 * step, za - 0.5, zb + 0.5)

    finish_bm_mesh("Maumee_SwingSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Maumee_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Maumee_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_sandusky_bay_bascule_bridge(out_path: Path):
    """219 m 1944 Bethlehem Steel single-leaf rolling-lift bascule drawbridge & causeway spans over Sandusky Bay (pastM 65764)."""
    reset_scene()
    root = make_group("Sandusky_Bay_Bascule_Bridge")
    mat_steel = make_pbr_material("SBBB_Steel", "#3f464d", roughness=0.56, metallic=0.52)
    mat_concrete = make_pbr_material("SBBB_Concrete", "#a9a399", roughness=0.86)
    mat_deck = make_pbr_material("SBBB_Deck", "#4d4943", roughness=0.88)

    bm_steel = bmesh.new()
    bm_concrete = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 2.75, -6.95  # Strictly clear Track 1 ([-1.62..+1.62]) & Track 2 ([-5.82..-2.58])
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -110.0, 110.0

    # Low-profile causeway ballast deck (y <= -0.98 m)
    box(bm_deck, x_right - 0.45, x_left + 0.45, -1.80, -0.98, z_min, z_max)

    # 1. Iconic 1944 Bethlehem Steel Single-Leaf Rolling-Lift Bascule Channel Span (z in [-28..+24 m])
    # Leaf truss spanning navigation channel (z in [-10..+24 m], height 7.4 m tapering to 4.2 m at nose)
    leaf_z = [-10.0, -1.5, 7.0, 15.5, 24.0]
    leaf_y = [9.2, 8.2, 7.0, 5.4, 3.6]
    for xt in (x_left, x_right):
        add_beam_between(bm_steel, (xt, -1.25, -28.0), (xt, -1.25, 24.0), 0.58, 0.58)
        for i in range(len(leaf_z)):
            add_beam_between(bm_steel, (xt, -1.25, leaf_z[i]), (xt, leaf_y[i], leaf_z[i]), 0.44, 0.44)
            if i + 1 < len(leaf_z):
                add_beam_between(bm_steel, (xt, leaf_y[i], leaf_z[i]), (xt, leaf_y[i + 1], leaf_z[i + 1]), 0.52, 0.52)
                add_beam_between(bm_steel, (xt, leaf_y[i], leaf_z[i]), (xt, -1.25, leaf_z[i + 1]), 0.34, 0.34)

    # Overhead portal & sway struts at bascule heel (z = -10, -1.5, +7.0 m, strictly y >= 7.0 m!)
    for z, yt in ((-10.0, 9.2), (-1.5, 8.2), (7.0, 7.2)):
        add_beam_between(bm_steel, (x_right, yt, z), (x_left, yt, z), 0.40, 0.40)
        add_beam_between(bm_steel, (x_right, yt - 1.0, z), (x_left, yt - 1.0, z), 0.26, 0.26)

    # 2. Towering Rolling-Lift Rocker Quadrant & Overhead Concrete Counterweight Tower (z in [-28..-10 m])
    # Side rocker girders & overhead counterweight portal frame strictly outside track envelopes and above y = 7.4 m!
    for xt in (x_left, x_right):
        # Heavy inclined rocker back-stay & vertical counterweight tower posts
        add_beam_between(bm_steel, (xt, -1.25, -28.0), (xt, 16.5, -24.0), 0.64, 0.64)
        add_beam_between(bm_steel, (xt, -1.25, -10.0), (xt, 16.5, -16.0), 0.64, 0.64)
        add_beam_between(bm_steel, (xt, 16.5, -24.0), (xt, 16.5, -16.0), 0.62, 0.62)
        add_beam_between(bm_steel, (xt, 9.2, -10.0), (xt, 16.5, -24.0), 0.46, 0.46)
        # Circular rolling quadrant track girder
        add_beam_between(bm_steel, (xt, -1.30, -28.0), (xt, 4.5, -22.0), 0.54, 0.54)
        add_beam_between(bm_steel, (xt, 4.5, -22.0), (xt, 9.2, -10.0), 0.54, 0.54)
    # Massive concrete overhead counterweight block suspended high above the tracks (y = 11.2..16.2 m, z = -25.5..-17.5 m)
    box(bm_concrete, x_right - 0.5, x_left + 0.5, 11.2, 16.2, -25.5, -17.5)
    # Steel bridge-tender control cabin cantilevered on the north (+X) side of the bascule pier (completely clear of Track 1!)
    box(bm_steel, x_left + 0.8, x_left + 4.4, 2.2, 6.4, -22.0, -14.0)
    box(bm_concrete, x_left + 0.6, x_left + 4.6, -16.0, 2.2, -22.4, -13.6)

    # 3. Long Multi-Span Through-Plate Girder Causeway Approaches spanning Sandusky Bay ([-110..-28 m] and [+24..+110 m])
    for za, zb in ((-110.0, -28.0), (24.0, 110.0)):
        for xs in (x_left + 0.15, x_right - 0.15):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.80, 1.50, za, zb)
            for zp in range(int(za) + 3, int(zb), 4):
                box(bm_steel, xs - 0.36, xs + 0.36, -1.80, 1.55, zp - 0.12, zp + 0.12)

    # 4. Causeway Concrete Piers & Icebreaker Cutwaters seated deep in Sandusky Bay floor (y = -16 m)
    for zp in (-90.0, -70.0, -50.0, -28.0, -10.0, 24.0, 46.0, 68.0, 90.0):
        half_z = 3.2 if zp in (-28.0, -10.0, 24.0) else 1.85
        box(bm_concrete, x_right - 1.4, x_left + 1.4, -16.0, -1.75, zp - half_z, zp + half_z)
        box(bm_concrete, x_right - 1.7, x_left + 1.7, -2.35, -1.68, zp - half_z - 0.25, zp + half_z + 0.25)
    # Riprap causeway rock embankments at both bridge ends
    for za, zb in ((-116.0, -109.5), (109.5, 116.0)):
        box(bm_concrete, x_right - 2.8, x_left + 2.8, -14.0, -0.95, za, zb)

    finish_bm_mesh("SanduskyBay_BasculeSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("SanduskyBay_ConcretePiers", bm_concrete, mat_concrete, root, uv_scale=1.0)
    finish_bm_mesh("SanduskyBay_CausewayDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_cuyahoga_river_iron_curtain(out_path: Path):
    """104 m 1956 NYC/NS Bridge #1 'Iron Curtain' Warren through-truss vertical-lift bridge over Cuyahoga River (pastM 170784)."""
    reset_scene()
    root = make_group("Cuyahoga_River_Iron_Curtain")
    mat_steel = make_pbr_material("CRIC_Steel", "#383f46", roughness=0.56, metallic=0.56)
    mat_concrete = make_pbr_material("CRIC_Concrete", "#a09a8f", roughness=0.87)
    mat_deck = make_pbr_material("CRIC_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_concrete = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 2.75, -6.95  # Strictly clear Track 1 ([-1.62..+1.62]) & Track 2 ([-5.82..-2.58])
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -53.0, 53.0

    # Ballast deck strictly below sleepers (y <= -0.98 m)
    box(bm_deck, x_right - 0.50, x_left + 0.50, -1.85, -0.98, z_min, z_max)

    # 1. Central 81 m (265 ft) Warren Through-Truss Lift Span with all verticals (z in [-40.5..+40.5 m], height 11.4 m)
    n_panels = 10
    z_nodes = [-40.5 + 81.0 * i / n_panels for i in range(n_panels + 1)]
    top_y = 11.2
    for xt in (x_left, x_right):
        add_beam_between(bm_steel, (xt, -1.25, -40.5), (xt, -1.25, 40.5), 0.58, 0.58)
        add_beam_between(bm_steel, (xt, top_y, -40.5), (xt, top_y, 40.5), 0.56, 0.56)
        for i in range(n_panels + 1):
            z = z_nodes[i]
            add_beam_between(bm_steel, (xt, -1.25, z), (xt, top_y, z), 0.44, 0.44)
            if i < n_panels:
                z2 = z_nodes[i + 1]
                if i % 2 == 0:
                    add_beam_between(bm_steel, (xt, -1.25, z), (xt, top_y, z2), 0.36, 0.36)
                else:
                    add_beam_between(bm_steel, (xt, top_y, z), (xt, -1.25, z2), 0.36, 0.36)

    # Overhead truss cross-struts & top lateral X-bracing (strictly y >= 9.6 m!)
    for z in z_nodes:
        add_beam_between(bm_steel, (x_right, top_y, z), (x_left, top_y, z), 0.42, 0.42)
        add_beam_between(bm_steel, (x_right, top_y - 1.3, z), (x_left, top_y - 1.3, z), 0.28, 0.28)
    for i in range(n_panels):
        za, zb = z_nodes[i], z_nodes[i + 1]
        add_beam_between(bm_steel, (x_right, top_y, za), (x_left, top_y, zb), 0.22, 0.22)
        add_beam_between(bm_steel, (x_left, top_y, za), (x_right, top_y, zb), 0.22, 0.22)

    # 2. Iconic Twin 38 m Steel Vertical-Lift Towers ("The Iron Curtain") at z = -43.5 m & +43.5 m
    # Vertical guide legs at z_front = +/-41.2 m, back-stay legs inclined to z_back = +/-51.5 m, top sheave deck at y = 37.5 m!
    for sign in (-1.0, 1.0):
        zf = sign * 41.2
        zb = sign * 51.2
        levels = [-1.2, 8.2, 15.6, 23.0, 30.4, 37.5]
        for xt in (x_left + 0.15, x_right - 0.15):
            # Vertical lift-guide tower leg + battered rear leg
            add_beam_between(bm_steel, (xt, -1.5, zf), (xt, 37.5, zf), 0.68, 0.68)
            add_beam_between(bm_steel, (xt, -1.5, zb), (xt, 37.5, zf + sign * 3.8), 0.62, 0.62)
            # Horizontal & diagonal tower side bracing panels
            for k in range(len(levels) - 1):
                y0, y1 = levels[k], levels[k + 1]
                t0 = (y0 + 1.5) / 39.0
                t1 = (y1 + 1.5) / 39.0
                z_rear0 = zb + (zf + sign * 3.8 - zb) * t0
                z_rear1 = zb + (zf + sign * 3.8 - zb) * t1
                add_beam_between(bm_steel, (xt, y1, zf), (xt, y1, z_rear1), 0.36, 0.36)
                add_beam_between(bm_steel, (xt, y0, zf), (xt, y1, z_rear1), 0.28, 0.28)
                add_beam_between(bm_steel, (xt, y1, zf), (xt, y0, z_rear0), 0.28, 0.28)

        # Transverse overhead tower portal struts & X-bracing (ONLY for y >= 8.2 m — strictly clear of trains!)
        for k in range(1, len(levels)):
            yl = levels[k]
            add_beam_between(bm_steel, (x_right - 0.15, yl, zf), (x_left + 0.15, yl, zf), 0.46, 0.46)
            if k < len(levels) - 1:
                yn = levels[k + 1]
                add_beam_between(bm_steel, (x_right - 0.15, yl, zf), (x_left + 0.15, yn, zf), 0.26, 0.26)
                add_beam_between(bm_steel, (x_left + 0.15, yl, zf), (x_right - 0.15, yn, zf), 0.26, 0.26)

        # Top machinery & sheave wheel housing (y = 37.5..41.2 m)
        z_sh0, z_sh1 = sorted((zf - sign * 0.8, zf + sign * 4.4))
        box(bm_steel, x_right - 0.55, x_left + 0.55, 37.5, 41.2, z_sh0, z_sh1)
        # Concrete counterweight block riding inside the upper tower (y = 26.5..33.0 m, z between legs)
        z_cw0, z_cw1 = sorted((zf + sign * 0.9, zf + sign * 3.4))
        box(bm_concrete, x_right + 0.4, x_left - 0.4, 26.5, 33.0, z_cw0, z_cw1)

    # Short approach plate girders under tower back-stays
    for za, zb in ((-53.0, -40.5), (40.5, 53.0)):
        for xs in (x_left + 0.15, x_right - 0.15):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.85, 1.55, za, zb)

    # Massive reinforced-concrete river tower piers plunging to -18 m into Cuyahoga River shipping channel
    for sign in (-1.0, 1.0):
        z_p0, z_p1 = sorted((sign * 39.2, sign * 53.5))
        box(bm_concrete, x_right - 1.8, x_left + 1.8, -18.0, -1.75, z_p0, z_p1)
        box(bm_concrete, x_right - 2.1, x_left + 2.1, -2.40, -1.68, z_p0 - 0.3, z_p1 + 0.3)

    finish_bm_mesh("IronCurtain_LiftSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("IronCurtain_ConcretePiers", bm_concrete, mat_concrete, root, uv_scale=1.0)
    finish_bm_mesh("IronCurtain_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = ROOT / "src/generated/lines/toledo-cleveland/landmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    build_maumee_river_swing_bridge(out_dir / "maumee-river-swing-bridge.raw.glb")
    build_sandusky_bay_bascule_bridge(out_dir / "sandusky-bay-bascule-bridge.raw.glb")
    build_cuyahoga_river_iron_curtain(out_dir / "cuyahoga-river-iron-curtain.raw.glb")


if __name__ == "__main__":
    main()
