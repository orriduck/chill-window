"""Dedicated per-leg Empire Corridor / Water Level Route landmarks (Syracuse <-> Albany-Rensselaer).

Generates Meshopt-ready GLBs directly into src/generated/lines/syracuse-albany/landmarks/:
  1. livingston-avenue-bridge.glb         -- 1901–02 American Bridge Co. Pratt through-truss + central swing span on 1866 granite piers (Hudson River, km 238.6)
  2. mohawk-river-bridge-schenectady.glb  -- 221 m multi-span steel Warren/Pratt through-truss & plate-girder rail bridge over Mohawk River (Schenectady, km 210.7)
  3. utica-union-station.glb              -- 1914 Stem & Fellheimer Italian Renaissance Revival Boehlert Transportation Center (Utica, km 86.9)
  4. lock-e10-cranesville-dam.glb         -- 1915 NYS Barge Canal / Erie Canal Movable Bridge Dam E-6 & Lock E10 on Mohawk River (Cranesville, km 190.9)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Syracuse -> Albany-Rensselaer)
  +X = left of rail (+flatLeft, north)
  -X = right of rail (-flatLeft, south)
  +Y = up (0 at railhead for anchor='rail', 0 at ground for anchor='ground')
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


def panel(bm, pts):
    bm.faces.new([bm.verts.new(p) for p in pts])


def add_octa_prism(bm, cx, cz, y0, y1, rx, rz=None, segs=8):
    if rz is None:
        rz = rx
    bot = [bm.verts.new((cx + rx * math.cos(math.tau * i / segs), y0, cz + rz * math.sin(math.tau * i / segs))) for i in range(segs)]
    top = [bm.verts.new((cx + rx * math.cos(math.tau * i / segs), y1, cz + rz * math.sin(math.tau * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((bot[i], top[i], top[j], bot[j]))
    bm.faces.new(tuple(reversed(top)))
    bm.faces.new(tuple(bot))


def add_hipped(bm, x0, x1, z0, z1, y0, y1, ix, iz):
    e = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
    r = [(x0 + ix, y1, z0 + iz), (x1 - ix, y1, z0 + iz), (x1 - ix, y1, z1 - iz), (x0 + ix, y1, z1 - iz)]
    for i in range(4):
        j = (i + 1) % 4
        panel(bm, [e[i], e[j], r[j], r[i]])
    panel(bm, r)
    panel(bm, list(reversed(e)))


def add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot0, y_bot1, y_top0, y_top1, panels, chord=0.62, web=0.38):
    """Twin parallel steel through-truss walls along Z (z0..z1) at x_left and x_right, clearing both Track 1 & Track 2."""
    for x in (x_left, x_right):
        # Bottom chord (strictly below railhead y_bot <= -0.95) and top chord (strictly above train roof >= 7.6 m)
        add_beam_between(bm_steel, (x, y_bot0, z0), (x, y_bot1, z1), chord, chord)
        add_beam_between(bm_steel, (x, y_top0, z0), (x, y_top1, z1), chord, chord)
        for i in range(panels + 1):
            t = i / panels
            z = z0 + (z1 - z0) * t
            yb = y_bot0 + (y_bot1 - y_bot0) * t
            yt = y_top0 + (y_top1 - y_top0) * t
            add_beam_between(bm_steel, (x, yb, z), (x, yt, z), web, web)
            if i < panels:
                t2 = (i + 1) / panels
                z2 = z0 + (z1 - z0) * t2
                yb2 = y_bot0 + (y_bot1 - y_bot0) * t2
                yt2 = y_top0 + (y_top1 - y_top0) * t2
                if i % 2 == 0:
                    add_beam_between(bm_steel, (x, yb, z), (x, yt2, z2), web * 0.9, web * 0.9)
                else:
                    add_beam_between(bm_steel, (x, yt, z), (x, yb2, z2), web * 0.9, web * 0.9)
    # Overhead portal & lateral sway struts strictly at y >= 7.5 m (clears 5.80 m train + catenary by >= 1.7 m)
    for i in range(panels + 1):
        t = i / panels
        z = z0 + (z1 - z0) * t
        yb = y_bot0 + (y_bot1 - y_bot0) * t
        yt = y_top0 + (y_top1 - y_top0) * t
        # Floor beam strictly beneath rail sleepers
        add_beam_between(bm_steel, (x_left, yb - 0.28, z), (x_right, yb - 0.28, z), 0.55, 0.55)
        if yt >= 7.6:
            add_beam_between(bm_steel, (x_left, yt, z), (x_right, yt, z), web * 0.9, web * 0.9)
            add_beam_between(bm_steel, (x_left, yt - 1.3, z), (x_left - 1.1, yt, z), 0.28, 0.28)
            add_beam_between(bm_steel, (x_right, yt - 1.3, z), (x_right + 1.1, yt, z), 0.28, 0.28)
        if i < panels and yt >= 7.6:
            t2 = (i + 1) / panels
            z2 = z0 + (z1 - z0) * t2
            yt2 = y_top0 + (y_top1 - y_top0) * t2
            if yt2 >= 7.6:
                add_beam_between(bm_steel, (x_left, yt, z), (x_right, yt2, z2), 0.24, 0.24)


def build_livingston_avenue_bridge(out_path: Path):
    """1901–1902 Livingston Avenue Bridge over Hudson River (Albany/Rensselaer): dark-steel Pratt through-trusses + central swing span on 1866 stone piers."""
    reset_scene()
    root = make_group("Livingston_Avenue_Bridge")
    mat_steel = make_pbr_material("LAB_Steel", "#373e44", roughness=0.66, metallic=0.48)
    mat_stone = make_pbr_material("LAB_Granite", "#767168", roughness=0.92)
    mat_deck = make_pbr_material("LAB_Deck", "#4d4741", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    # Open-line tracks: Track 1 at x = 0 ([-1.62..+1.62]), Track 2 at x = -4.20 ([-5.82..-2.58]).
    # Wide 10.9 m clear inner width (+3.35 .. -7.55) and sloped -0.0033 grade matching the rail descent toward Albany.
    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)  # -2.10
    grade = -0.0033
    yb = lambda z: -1.10 + grade * z
    yt = lambda z, h: h + grade * z

    # Segmented under-track steel deck & stringers following rail grade strictly below sleepers (y <= rail - 1.05 m)
    for z0 in range(-140, 140, 20):
        z1 = z0 + 20
        zm = 0.5 * (z0 + z1)
        ym = yb(zm)
        box(bm_deck, x_right - 0.35, x_left + 0.35, ym - 0.75, ym, z0, z1)
        for sx in (x_left - 0.15, x_right + 0.15):
            box(bm_steel, sx - 0.30, sx + 0.30, ym - 1.15, ym + 0.05, z0, z1)

    # 1866 Civil War-era dressed-granite Hudson River masonry piers (plunging to -22 m into river)
    add_octa_prism(bm_stone, xm, 0.0, -22.0, -2.2, 7.4, 7.4, segs=12)
    add_octa_prism(bm_stone, xm, 0.0, -2.2, -1.75, 7.9, 7.9, segs=12)
    add_octa_prism(bm_steel, xm, 0.0, -2.2, -1.25, 5.8, 5.8, segs=12)
    # Grounded pivot pier fender collar (plunging to -22 m riverbed instead of a 68 m floating cross-beam)
    add_octa_prism(bm_deck, xm, 0.0, -22.0, -8.5, 9.2, 9.2, segs=12)

    for pz in (-140.0, -94.0, -48.0, 48.0, 94.0, 140.0):
        abut = abs(pz) >= 138.0
        half_z = 3.2 if abut else 2.2
        half_x = 7.8 if abut else 9.6
        yp = yb(pz) - 0.75
        box(bm_stone, xm - half_x, xm + half_x, -22.0, yp - 0.5, pz - half_z, pz + half_z)
        box(bm_stone, xm - half_x - 0.4, xm + half_x + 0.4, yp - 0.5, yp + 0.1, pz - half_z - 0.35, pz + half_z + 0.35)

    # Central double-cantilever rotating swing span (z = -48..+48 m, peaking at +15.2 m over central pivot!)
    add_rail_through_truss_span(bm_steel, -48.0, -14.0, x_left, x_right, yb(-48.0), yb(-14.0), yt(-48.0, 9.2), yt(-14.0, 14.8), 4, chord=0.66, web=0.40)
    add_rail_through_truss_span(bm_steel, -14.0, 14.0, x_left, x_right, yb(-14.0), yb(14.0), yt(-14.0, 14.8), yt(14.0, 14.8), 2, chord=0.72, web=0.44)
    add_rail_through_truss_span(bm_steel, 14.0, 48.0, x_left, x_right, yb(14.0), yb(48.0), yt(14.0, 14.8), yt(48.0, 9.2), 4, chord=0.66, web=0.40)
    # Operator control house perched atop the central swing-span portal (y = 14.8..18.2 m)
    box(bm_steel, xm - 2.6, xm + 2.6, 14.8, 18.0, -3.2, 3.2)
    add_hipped(bm_steel, xm - 3.0, xm + 3.0, -3.6, 3.6, 18.0, 19.3, 1.2, 1.4)

    # Four flanking 1901 Pratt through-truss river spans (-140..-94, -94..-48, +48..+94, +94..+140)
    for z0, z1 in [(-140.0, -94.0), (-94.0, -48.0), (48.0, 94.0), (94.0, 140.0)]:
        add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, yb(z0), yb(z1), yt(z0, 9.4), yt(z1, 9.4), 5, chord=0.60, web=0.36)

    finish_bm_mesh("LAB_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("LAB_Granite", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("LAB_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_mohawk_river_bridge_schenectady(out_path: Path):
    """221 m Mohawk River Railroad Bridge at Schenectady: multi-span steel Warren/Pratt through-truss & girder bridge on masonry river piers."""
    reset_scene()
    root = make_group("Mohawk_River_Bridge_Schenectady")
    mat_steel = make_pbr_material("MRB_Steel", "#424a50", roughness=0.64, metallic=0.46)
    mat_stone = make_pbr_material("MRB_Stone", "#858077", roughness=0.90)
    mat_deck = make_pbr_material("MRB_Deck", "#534e48", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)
    y_bot = -1.10

    # Under-track steel plate girder floor & deck strictly below rail sleepers (y <= -1.05)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.85, -1.05, -110.0, 110.0)
    for sx in (x_left - 0.15, x_right + 0.15):
        box(bm_steel, sx - 0.28, sx + 0.28, -2.25, -1.00, -110.0, 110.0)

    # Heavy ashlar/concrete river piers with pointed upstream cutwaters plunging cleanly to -18 m
    for pz in (-110.0, -56.0, 0.0, 56.0, 110.0):
        abut = abs(pz) >= 108.0
        hz = 2.8 if abut else 2.0
        hx = 7.6 if abut else 9.2
        box(bm_stone, xm - hx, xm + hx, -18.0, -2.35, pz - hz, pz + hz)
        box(bm_stone, xm - hx - 0.35, xm + hx + 0.35, -2.35, -1.80, pz - hz - 0.3, pz + hz + 0.3)

    # Two central 56 m riveted steel Pratt through-truss navigation spans (-56..0, 0..+56) + flanking through-plate-girder approach spans
    for z0, z1 in [(-56.0, 0.0), (0.0, 56.0)]:
        add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot, y_bot, 9.4, 9.4, 6, chord=0.58, web=0.36)
    # Flanking deep riveted steel through-plate-girder spans (-110..-56, +56..+110) with side stiffener ribs
    for z0, z1 in [(-110.0, -56.0), (56.0, 110.0)]:
        for sx in (x_left, x_right):
            box(bm_steel, sx - 0.26, sx + 0.26, -1.95, 2.20, z0, z1)
            for k in range(11):
                zk = z0 + (z1 - z0) * k / 10.0
                box(bm_steel, sx - 0.42, sx + 0.42, -1.90, 2.25, zk - 0.14, zk + 0.14)

    finish_bm_mesh("MRB_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("MRB_Stone", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("MRB_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_utica_union_station(out_path: Path):
    """1914 Stem & Fellheimer Italian Renaissance Revival Utica Union Station / Boehlert Transportation Center."""
    reset_scene()
    root = make_group("Utica_Union_Station")
    mat_granite = make_pbr_material("UTC_Granite", "#9c968b", roughness=0.88)
    mat_brick = make_pbr_material("UTC_BuffBrick", "#cbb898", roughness=0.84)
    mat_roof = make_pbr_material("UTC_Roof", "#4e5256", roughness=0.76)
    mat_glass = make_pbr_material("UTC_Glass", "#293d4a", roughness=0.22, metallic=0.22)
    mat_bronze = make_pbr_material("UTC_Bronze", "#3d332a", roughness=0.50, metallic=0.48)

    bm_granite = bmesh.new()
    bm_brick = bmesh.new()
    bm_roof = bmesh.new()
    bm_glass = bmesh.new()
    bm_bronze = bmesh.new()

    # Monumental symmetrical Italian Renaissance Revival block (78 m along tracks z in [-39, +39], 28 m deep x in [-14, +14])
    # Rusticated granite ground story plunging cleanly to -6.0 m for valley grounding
    box(bm_granite, -14.4, 14.4, -6.0, 5.2, -39.4, 39.4)
    box(bm_granite, -14.7, 14.7, 5.0, 5.55, -39.7, 39.7)
    # Buff-brick upper 2.5 stories (Grand Central sister firm aesthetic)
    box(bm_brick, -14.0, 14.0, 5.55, 16.4, -39.0, 39.0)
    # Projecting classical stone entablature cornice & brick parapet crown
    box(bm_granite, -14.8, 14.8, 16.2, 17.3, -39.8, 39.8)
    box(bm_brick, -14.1, 14.1, 17.3, 18.9, -39.1, 39.1)
    box(bm_granite, -14.3, 14.3, 18.8, 19.25, -39.3, 39.3)
    # Low hipped skylight monitor over the 15,000 sq ft vaulted marble waiting room
    add_hipped(bm_roof, -11.5, 11.5, -34.0, 34.0, 19.2, 21.8, 4.5, 6.0)

    # Central sculptural rooftop clock pediment facing both tracks (+X) and Main Street (-X)
    for xw, side in [(14.0, 1), (-14.0, -1)]:
        px0, px1 = sorted([xw, xw + side * 0.9])
        box(bm_granite, px0, px1, 17.2, 21.6, -5.2, 5.2)
        box(bm_bronze, sorted([xw, xw + side * 1.05])[0], sorted([xw, xw + side * 1.05])[1], 18.2, 20.6, -1.2, 1.2)
        # 13 rhythmic Italianate arched window bays across the 78 m facade
        for k in range(13):
            zc = -33.0 + k * 5.5
            # Ground-floor rusticated arch opening
            gx0, gx1 = sorted([xw, xw + side * 0.16])
            box(bm_glass, gx0, gx1, 0.8, 4.3, zc - 1.5, zc + 1.5)
            # Tall piano-nobile waiting-room arched window + mezzanine sash
            box(bm_glass, gx0, gx1, 6.6, 12.2, zc - 1.45, zc + 1.45)
            box(bm_glass, gx0, gx1, 13.3, 15.3, zc - 1.25, zc + 1.25)
            mx0, mx1 = sorted([xw, xw + side * 0.28])
            box(bm_bronze, mx0, mx1, 6.6, 12.2, zc - 0.08, zc + 0.08)
            box(bm_granite, mx0, mx1, 6.3, 6.65, zc - 1.65, zc + 1.65)
            box(bm_granite, mx0, mx1, 12.2, 12.55, zc - 1.65, zc + 1.65)

    # End-wall fenestration along z = -39 and +39
    for zw, side in [(-39.0, -1), (39.0, 1)]:
        for xc in (-8.5, -2.8, 2.8, 8.5):
            gz0, gz1 = sorted([zw, zw + side * 0.16])
            box(bm_glass, xc - 1.5, xc + 1.5, 6.6, 12.2, gz0, gz1)
            box(bm_glass, xc - 1.2, xc + 1.2, 13.3, 15.3, gz0, gz1)

    # Track-facing (+X) iron-and-glass marquee & platform canopy
    box(bm_bronze, 14.0, 18.8, 4.6, 5.1, -35.0, 35.0)
    for zc in range(-32, 33, 8):
        box(bm_bronze, 18.1, 18.4, 0.0, 4.7, zc - 0.14, zc + 0.14)

    finish_bm_mesh("UTC_Granite", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("UTC_BuffBrick", bm_brick, mat_brick, root, uv_scale=1.0)
    finish_bm_mesh("UTC_Roof", bm_roof, mat_roof, root, uv_scale=1.0)
    finish_bm_mesh("UTC_Glass", bm_glass, mat_glass, root, uv_scale=1.0)
    finish_bm_mesh("UTC_Bronze", bm_bronze, mat_bronze, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_lock_e10_cranesville_dam(out_path: Path):
    """1915 NYS Barge Canal / Erie Canal Movable Bridge Dam E-6 & Lock E10 spanning the Mohawk River beside the track."""
    reset_scene()
    root = make_group("Lock_E10_Cranesville_Dam")
    mat_steel = make_pbr_material("E10_Steel", "#465159", roughness=0.62, metallic=0.45)
    mat_conc = make_pbr_material("E10_Concrete", "#a5a096", roughness=0.88)
    mat_gate = make_pbr_material("E10_Gate", "#2f373d", roughness=0.58, metallic=0.42)
    mat_roof = make_pbr_material("E10_Roof", "#604338", roughness=0.80)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_gate = bmesh.new()
    bm_roof = bmesh.new()

    # Placed at lateralM = +75 m (south/right of eastbound rail, over the Mohawk River).
    # Local +X points toward the track (north bank), local -X points across the river toward south lock bank.
    # Span x in [-64, +64] (128 m total across Mohawk River, clearing track by >= 11 m!)
    y_deck = 6.2
    y_top = 13.8
    half_z = 3.2

    # Three massive mass-concrete Mohawk River piers & north/south abutments plunging to -12 m
    for px in (-64.0, -21.0, 21.0, 64.0):
        box(bm_conc, px - 2.6, px + 2.6, -12.0, y_deck, -7.2, 7.2)
        box(bm_conc, px - 3.0, px + 3.0, y_deck - 0.6, y_deck + 0.2, -7.6, 7.6)

    # Three iconic steel Pratt-truss movable bridge-dam spans (-64..-21, -21..+21, +21..+64)
    box(bm_conc, -64.0, 64.0, y_deck - 0.5, y_deck + 0.3, -half_z, half_z)
    for x0, x1 in [(-64.0, -21.0), (-21.0, 21.0), (21.0, 64.0)]:
        n_pan = 6
        for sz in (-1, 1):
            z = sz * half_z
            add_beam_between(bm_steel, (x0, y_deck, z), (x1, y_deck, z), 0.52, 0.52)
            add_beam_between(bm_steel, (x0, y_top, z), (x1, y_top, z), 0.52, 0.52)
            for i in range(n_pan + 1):
                t = i / n_pan
                x = x0 + (x1 - x0) * t
                add_beam_between(bm_steel, (x, y_deck, z), (x, y_top, z), 0.34, 0.34)
                if i < n_pan:
                    x2 = x0 + (x1 - x0) * (i + 1) / n_pan
                    if i % 2 == 0:
                        add_beam_between(bm_steel, (x, y_deck, z), (x2, y_top, z), 0.30, 0.30)
                    else:
                        add_beam_between(bm_steel, (x, y_top, z), (x2, y_deck, z), 0.30, 0.30)
        # Signature suspended vertical steel dam uprights & sluice gates hanging down into the Mohawk River
        for i in range(1, n_pan):
            x = x0 + (x1 - x0) * i / n_pan
            add_beam_between(bm_steel, (x, y_top, -half_z), (x, y_top, half_z), 0.30, 0.30)
            box(bm_gate, x - 0.25, x + 0.25, -8.0, y_deck, -half_z - 0.5, -half_z + 0.5)
            # Horizontal impounding steel gate plates spanning between uprights
            if i < n_pan - 1:
                x2 = x0 + (x1 - x0) * (i + 1) / n_pan
                box(bm_gate, x + 0.2, x2 - 0.2, -7.0, 2.2, -half_z - 0.18, -half_z + 0.18)

    # Monolithic concrete Erie Canal Lock E10 chamber & miter gates on the south bank (x in [-84, -64], z in [-38, +38])
    box(bm_conc, -68.0, -64.0, -12.0, 3.6, -38.0, 38.0)
    box(bm_conc, -84.0, -80.0, -12.0, 3.6, -38.0, 38.0)
    # V-angled steel miter gates at both ends of lock chamber
    for gz in (-30.0, 30.0):
        add_beam_between(bm_gate, (-80.0, 0.8, gz), (-74.0, 0.8, gz + 3.2), 0.45, 5.2)
        add_beam_between(bm_gate, (-68.0, 0.8, gz), (-74.0, 0.8, gz + 3.2), 0.45, 5.2)
    # Iconic 2-story NYS Barge Canal concrete lock control house with coved cornice
    box(bm_conc, -86.5, -80.5, -4.0, 9.8, -6.5, 6.5)
    box(bm_conc, -87.0, -80.0, 9.6, 10.3, -7.0, 7.0)
    add_hipped(bm_roof, -87.0, -80.0, -7.0, 7.0, 10.3, 12.2, 2.2, 2.4)

    finish_bm_mesh("E10_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("E10_Concrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("E10_Gate", bm_gate, mat_gate, root, uv_scale=1.0)
    finish_bm_mesh("E10_Roof", bm_roof, mat_roof, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_livingston_avenue_bridge(out_dir / "livingston-avenue-bridge.raw.glb")
    build_mohawk_river_bridge_schenectady(out_dir / "mohawk-river-bridge-schenectady.raw.glb")
    build_utica_union_station(out_dir / "utica-union-station.raw.glb")
    build_lock_e10_cranesville_dam(out_dir / "lock-e10-cranesville-dam.raw.glb")


if __name__ == "__main__":
    main()
