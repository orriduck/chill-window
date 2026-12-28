"""Dedicated per-leg Empire Corridor / Erie Canal landmarks (Rochester <-> Syracuse).

Generates Meshopt-ready GLBs directly into src/generated/lines/rochester-syracuse/landmarks/:
  1. seneca-river-bridge.glb         -- 542 m multi-span steel Pratt through-truss & plate-girder rail bridge over Seneca River / Montezuma Marsh (km 82.1)
  2. erie-canal-bridge-montezuma.glb -- 62 m riveted steel Warren/Pratt through-truss rail bridge over Erie Canal (km 83.2)
  3. fairport-lift-bridge.glb        -- 1914 NRHP Fairport Main Street decagonal-skew vertical lift bridge & control tower over Erie Canal (km 15.8)
  4. nys-fairgrounds-colonnade.glb   -- New York State Fairgrounds grand Exposition Center & Classical Colonnade beside Onondaga Lake (km 122.2)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Rochester -> Syracuse)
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


def add_hipped(bm, x0, x1, z0, z1, y0, y1, ix, iz):
    e = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
    r = [(x0 + ix, y1, z0 + iz), (x1 - ix, y1, z0 + iz), (x1 - ix, y1, z1 - iz), (x0 + ix, y1, z1 - iz)]
    for i in range(4):
        j = (i + 1) % 4
        panel(bm, [e[i], e[j], r[j], r[i]])
    panel(bm, r)
    panel(bm, list(reversed(e)))


def add_gable(bm, x0, x1, z0, z1, y_eave, y_ridge, ridge_along_z=True, overhang=0.5):
    ax0, ax1 = x0 - overhang, x1 + overhang
    az0, az1 = z0 - overhang, z1 + overhang
    if ridge_along_z:
        xm = 0.5 * (ax0 + ax1)
        e = [(ax0, y_eave, az0), (ax1, y_eave, az0), (ax1, y_eave, az1), (ax0, y_eave, az1)]
        r0, r1 = (xm, y_ridge, az0), (xm, y_ridge, az1)
        panel(bm, [e[0], e[3], r1, r0])
        panel(bm, [e[2], e[1], r0, r1])
        panel(bm, [e[0], r0, e[1]])
        panel(bm, [e[2], r1, e[3]])
        panel(bm, [e[3], e[2], e[1], e[0]])
    else:
        zm = 0.5 * (az0 + az1)
        e = [(ax0, y_eave, az0), (ax1, y_eave, az0), (ax1, y_eave, az1), (ax0, y_eave, az1)]
        r0, r1 = (ax0, y_ridge, zm), (ax1, y_ridge, zm)
        panel(bm, [e[0], e[1], r1, r0])
        panel(bm, [e[2], e[3], r0, r1])
        panel(bm, [e[0], r0, e[3]])
        panel(bm, [e[1], e[2], r1])
        panel(bm, [e[3], e[2], e[1], e[0]])


def add_segmented_box_z(bm, x0, x1, y0, y1, z0, z1, seg_m=14.0):
    """Emit a box subdivided along Z so curveLandmarkAlongSpline bends smoothly along curved rails."""
    n = max(1, int(math.ceil((z1 - z0) / seg_m)))
    for k in range(n):
        za = z0 + (z1 - z0) * k / n
        zb = z0 + (z1 - z0) * (k + 1) / n
        box(bm, x0, x1, y0, y1, za, zb)


def add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot, y_top, panels, chord=0.60, web=0.36):
    """Twin parallel riveted steel through-truss walls along Z clearing both Track 1 & Track 2."""
    for x in (x_left, x_right):
        for i in range(panels + 1):
            t = i / panels
            z = z0 + (z1 - z0) * t
            add_beam_between(bm_steel, (x, y_bot, z), (x, y_top, z), web, web)
            if i < panels:
                z2 = z0 + (z1 - z0) * (i + 1) / panels
                add_beam_between(bm_steel, (x, y_bot, z), (x, y_bot, z2), chord, chord)
                add_beam_between(bm_steel, (x, y_top, z), (x, y_top, z2), chord, chord)
                if i % 2 == 0:
                    add_beam_between(bm_steel, (x, y_bot, z), (x, y_top, z2), web * 0.9, web * 0.9)
                else:
                    add_beam_between(bm_steel, (x, y_top, z), (x, y_bot, z2), web * 0.9, web * 0.9)
    for i in range(panels + 1):
        z = z0 + (z1 - z0) * i / panels
        add_beam_between(bm_steel, (x_left, y_bot - 0.28, z), (x_right, y_bot - 0.28, z), 0.52, 0.52)
        add_beam_between(bm_steel, (x_left, y_top, z), (x_right, y_top, z), web * 0.9, web * 0.9)
        add_beam_between(bm_steel, (x_left, y_top - 1.3, z), (x_left - 1.1, y_top, z), 0.26, 0.26)
        add_beam_between(bm_steel, (x_right, y_top - 1.3, z), (x_right + 1.1, y_top, z), 0.26, 0.26)
        if i < panels:
            z2 = z0 + (z1 - z0) * (i + 1) / panels
            add_beam_between(bm_steel, (x_left, y_top, z), (x_right, y_top, z2), 0.24, 0.24)


def build_seneca_river_bridge(out_path: Path):
    """542 m CSX/Amtrak Seneca River & Montezuma Marsh Bridge (km 82.1): twin steel through-truss river spans + long steel deck-girder marsh spans on concrete piers."""
    reset_scene()
    root = make_group("Seneca_River_Bridge")
    mat_steel = make_pbr_material("SRB_Steel", "#3f464c", roughness=0.66, metallic=0.46)
    mat_stone = make_pbr_material("SRB_ConcretePier", "#8d887f", roughness=0.90)
    mat_deck = make_pbr_material("SRB_Deck", "#524c46", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    # Track 1 at x = 0 ([-1.62..+1.62]), Track 2 at x = -4.20 ([-5.82..-2.58]) -> clear inner span x in [-7.55, +3.35]
    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)  # -2.10
    y_bot = -1.10

    # Continuous under-track steel ballast-deck & longitudinal girders strictly below sleepers (y <= -1.05 m) across full 542 m (-271..+271)
    # Segmented along Z so curveLandmarkAlongSpline seats both ends & mid-spans directly under curved rails.
    add_segmented_box_z(bm_deck, x_right - 0.35, x_left + 0.35, -1.85, -1.05, -271.0, 271.0, seg_m=12.0)
    for sx in (x_left - 0.15, xm, x_right + 0.15):
        add_segmented_box_z(bm_steel, sx - 0.26, sx + 0.26, -2.45, -1.05, -271.0, 271.0, seg_m=12.0)

    # Central navigation channel: two 56 m riveted Pratt through-truss spans (-56..0, 0..+56) over the Seneca River channel
    for z0, z1 in [(-56.0, 0.0), (0.0, 56.0)]:
        add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot, 9.5, 6, chord=0.60, web=0.36)

    # Flanking long Montezuma Marsh steel through-plate-girder & walkway spans (-271..-56 and +56..+271)
    for z0, z1 in [(-271.0, -56.0), (56.0, 271.0)]:
        for sx in (x_left, x_right):
            # Side plate girder reaching y = +1.85 m (clears train at x = +3.35 / -7.55), segmented along Z for curve tracking.
            add_segmented_box_z(bm_steel, sx - 0.24, sx + 0.24, -2.05, 1.85, z0, z1, seg_m=14.0)
            # Stiffener ribs every 14 m
            n_ribs = int((z1 - z0) / 14.0)
            for k in range(n_ribs + 1):
                zk = z0 + (z1 - z0) * k / n_ribs
                box(bm_steel, sx - 0.40, sx + 0.40, -2.00, 1.90, zk - 0.14, zk + 0.14)

    # Heavy mass-concrete river & marsh piers with beveled ice-breakers plunging to -14 m
    pier_zs = [-271.0, -228.0, -185.0, -142.0, -99.0, -56.0, 0.0, 56.0, 99.0, 142.0, 185.0, 228.0, 271.0]
    for pz in pier_zs:
        abut = abs(pz) >= 269.0
        main_pier = abs(pz) <= 58.0
        hz = 3.0 if abut else (2.2 if main_pier else 1.55)
        hx = 7.8 if abut else (8.8 if main_pier else 7.6)
        box(bm_stone, xm - hx, xm + hx, -14.0, -2.45, pz - hz, pz + hz)
        box(bm_stone, xm - hx - 0.35, xm + hx + 0.35, -2.45, -1.85, pz - hz - 0.30, pz + hz + 0.30)

    finish_bm_mesh("SRB_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("SRB_ConcretePier", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("SRB_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_erie_canal_bridge_montezuma(out_path: Path):
    """62 m New York Central riveted steel Warren/Pratt through-truss rail bridge over the Erie Canal (Montezuma, km 83.2)."""
    reset_scene()
    root = make_group("Erie_Canal_Bridge_Montezuma")
    mat_steel = make_pbr_material("ECM_Steel", "#3b454c", roughness=0.64, metallic=0.48)
    mat_conc = make_pbr_material("ECM_Concrete", "#928d84", roughness=0.90)
    mat_deck = make_pbr_material("ECM_Deck", "#4f4a44", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)
    y_bot = -1.10

    # Under-track steel floor & stringers strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.85, -1.05, -32.0, 32.0)
    for sx in (x_left - 0.15, x_right + 0.15):
        box(bm_steel, sx - 0.28, sx + 0.28, -2.25, -1.00, -32.0, 32.0)

    # Single clear-span 62 m heavy steel through-truss over the NYS Barge Canal / Erie Canal
    add_rail_through_truss_span(bm_steel, -31.0, 31.0, x_left, x_right, y_bot, 9.6, 6, chord=0.62, web=0.38)

    # Massive Erie Canal masonry/concrete abutments & angled wing walls plunging to -12 m
    for pz in (-32.0, 32.0):
        box(bm_conc, xm - 8.2, xm + 8.2, -12.0, -1.75, pz - 2.6, pz + 2.6)
        box(bm_conc, xm - 8.6, xm + 8.6, -2.35, -1.65, pz - 2.9, pz + 2.9)
        sign = 1.0 if pz > 0 else -1.0
        for sx in (xm - 7.8, xm + 7.8):
            box(bm_conc, sx - 0.9, sx + 0.9, -10.0, 0.8, pz + sign * 2.2, pz + sign * 7.8)

    finish_bm_mesh("ECM_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("ECM_Concrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("ECM_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_fairport_lift_bridge(out_path: Path):
    """1914 NRHP Fairport Main Street Vertical Lift Bridge over the Erie Canal (145 m south of tracks, km 15.8)."""
    reset_scene()
    root = make_group("Fairport_Lift_Bridge")
    # Iconic painted Fairport Erie Canal lift bridge warm yellow-ochre steel + dark counterweight frames + concrete canal walls
    mat_steel = make_pbr_material("FLB_YellowSteel", "#c29b38", roughness=0.58, metallic=0.38)
    mat_dark = make_pbr_material("FLB_DarkSteel", "#373e44", roughness=0.62, metallic=0.46)
    mat_conc = make_pbr_material("FLB_Concrete", "#9c978d", roughness=0.88)
    mat_brick = make_pbr_material("FLB_OperatorBrick", "#8f4a3c", roughness=0.85)
    mat_roof = make_pbr_material("FLB_Roof", "#4b545a", roughness=0.72)

    bm_steel = bmesh.new()
    bm_dark = bmesh.new()
    bm_conc = bmesh.new()
    bm_brick = bmesh.new()
    bm_roof = bmesh.new()

    # Main St runs roughly N-S (along local X) across the E-W Erie Canal (along local Z).
    # Bridge span: x in [-22, +22] (44 m clear span over Erie Canal), roadway width z in [-6.0, +6.0] (12 m).
    y_deck = 3.2
    y_truss_top = 9.4
    y_tower_top = 15.6

    # Erie Canal concrete lock-wall abutments & canal banks plunging to -8.0 m
    for ax in (-23.5, 23.5):
        box(bm_conc, ax - 3.5, ax + 3.5, -8.0, y_deck, -18.0, 18.0)
        box(bm_conc, ax - 4.0, ax + 4.0, y_deck - 0.5, y_deck + 0.3, -10.5, 10.5)

    # Roadway deck & timber/asphalt wearing surface
    box(bm_conc, -22.5, 22.5, y_deck - 0.65, y_deck + 0.15, -6.2, 6.2)

    # Iconic Fairport diagonal-skewed Warren through-truss lift span (painted warm yellow-ochre)
    n_panels = 6
    for sz in (-6.0, 6.0):
        # Slight horizontal skew offset (characteristic Fairport decagonal bridge profile!)
        skew = 2.4 if sz > 0 else -2.4
        x0, x1 = -21.0 + skew, 21.0 + skew
        add_beam_between(bm_steel, (x0, y_deck, sz), (x1, y_deck, sz), 0.50, 0.50)
        add_beam_between(bm_steel, (x0 + 3.0, y_truss_top, sz), (x1 - 3.0, y_truss_top, sz), 0.48, 0.48)
        # End inclined portal posts
        add_beam_between(bm_steel, (x0, y_deck, sz), (x0 + 3.0, y_truss_top, sz), 0.46, 0.46)
        add_beam_between(bm_steel, (x1, y_deck, sz), (x1 - 3.0, y_truss_top, sz), 0.46, 0.46)
        for i in range(n_panels):
            xa = x0 + (x1 - x0) * i / n_panels
            xb = x0 + (x1 - x0) * (i + 1) / n_panels
            xm_p = 0.5 * (xa + xb)
            if i > 0:
                add_beam_between(bm_steel, (xa, y_deck, sz), (xa, y_truss_top, sz), 0.28, 0.28)
            add_beam_between(bm_steel, (xa, y_deck, sz), (xm_p, y_truss_top, sz), 0.32, 0.32)
            add_beam_between(bm_steel, (xm_p, y_truss_top, sz), (xb, y_deck, sz), 0.32, 0.32)

    # Overhead transverse portal struts linking the twin yellow trusses
    for k in range(5):
        xk = -14.0 + k * 7.0
        add_beam_between(bm_steel, (xk - 1.2, y_truss_top, -6.0), (xk + 1.2, y_truss_top, 6.0), 0.34, 0.34)

    # Four tall corner steel lift-cable towers with overhead sheave frames & counterweight boxes
    for tx in (-22.0, 22.0):
        for tz in (-7.2, 7.2):
            # Twin vertical guide legs + cross-bracing up to y_tower_top = 15.6 m
            for dx in (-0.85, 0.85):
                box(bm_dark, tx + dx - 0.18, tx + dx + 0.18, y_deck, y_tower_top, tz - 0.22, tz + 0.22)
            for yh in (6.5, 10.2, 13.8):
                add_beam_between(bm_dark, (tx - 0.85, yh, tz), (tx + 0.85, yh + 1.6, tz), 0.16, 0.16)
            # Overhead sheave wheel housing atop each lift tower
            box(bm_dark, tx - 1.35, tx + 1.35, y_tower_top - 0.4, y_tower_top + 1.4, tz - 0.85, tz + 0.85)
        # Overhead portal beam connecting twin towers at each end of the lift span
        add_beam_between(bm_dark, (tx, y_tower_top + 0.4, -7.2), (tx, y_tower_top + 0.4, 7.2), 0.45, 0.45)

    # Iconic 2-story brick & concrete Erie Canal Operator's Control Tower beside the north-east corner of the bridge
    ox0, ox1, oz0, oz1 = 19.5, 25.5, 9.5, 15.5
    box(bm_conc, ox0 - 0.2, ox1 + 0.2, -4.0, 3.6, oz0 - 0.2, oz1 + 0.2)
    box(bm_brick, ox0, ox1, 3.6, 10.2, oz0, oz1)
    box(bm_dark, ox0 - 0.15, ox1 + 0.15, 7.2, 9.6, oz0 - 0.15, oz1 + 0.15)
    add_hipped(bm_roof, ox0 - 0.5, ox1 + 0.5, oz0 - 0.5, oz1 + 0.5, 10.2, 12.1, 1.8, 1.8)

    finish_bm_mesh("FLB_YellowSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("FLB_DarkSteel", bm_dark, mat_dark, root, uv_scale=1.0)
    finish_bm_mesh("FLB_Concrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("FLB_OperatorBrick", bm_brick, mat_brick, root, uv_scale=1.0)
    finish_bm_mesh("FLB_Roof", bm_roof, mat_roof, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_nys_fairgrounds_colonnade(out_path: Path):
    """New York State Fairgrounds grand Exposition Center & Classical Colonnade (Syracuse / Onondaga Lake, km 122.2)."""
    reset_scene()
    root = make_group("NYS_Fairgrounds_Colonnade")
    mat_cream = make_pbr_material("NYSF_Limestone", "#dcd4c4", roughness=0.84)
    mat_brick = make_pbr_material("NYSF_RedBrick", "#994c3d", roughness=0.86)
    mat_roof = make_pbr_material("NYSF_StandingSeam", "#485963", roughness=0.60, metallic=0.35)
    mat_glass = make_pbr_material("NYSF_Glass", "#2d4554", roughness=0.22, metallic=0.24)
    mat_gold = make_pbr_material("NYSF_Trim", "#b8964e", roughness=0.48, metallic=0.45)

    bm_cream = bmesh.new()
    bm_brick = bmesh.new()
    bm_roof = bmesh.new()
    bm_glass = bmesh.new()
    bm_gold = bmesh.new()

    # Grand symmetrical Exposition Hall (88 m along tracks z in [-44, +44], 32 m deep x in [-16, +16])
    # Plunging base plinth to -5.0 m for clean grounding along Onondaga Lake shore
    box(bm_cream, -16.4, 16.4, -5.0, 2.4, -44.4, 44.4)
    box(bm_brick, -16.0, 16.0, 2.4, 11.8, -44.0, 44.0)
    box(bm_cream, -16.6, 16.6, 11.4, 12.6, -44.6, 44.6)

    # Tall gabled standing-seam exhibition hall roof with raised central clerestory monitor
    add_gable(bm_roof, -16.0, 16.0, -44.0, 44.0, 12.6, 19.2, ridge_along_z=True, overhang=1.0)
    box(bm_glass, -5.0, 5.0, 17.5, 20.4, -34.0, 34.0)
    add_gable(bm_roof, -5.4, 5.4, -34.4, 34.4, 20.4, 22.0, ridge_along_z=True, overhang=0.4)

    # Monumental Classical Colonnade & Triumphal Arch Pavilion facing the railway (-X, toward Track 1)
    box(bm_cream, -20.5, -16.0, -3.5, 1.8, -36.0, 36.0)
    box(bm_cream, -20.6, -15.8, 9.6, 11.4, -36.4, 36.4)
    # Central pedimented triumphal arch entrance facing the train
    box(bm_cream, -21.2, -15.6, 11.4, 15.6, -11.0, 11.0)
    box(bm_gold, -21.4, -21.1, 12.4, 14.4, -8.5, 8.5)
    add_gable(bm_roof, -21.4, -15.4, -11.4, 11.4, 15.6, 18.8, ridge_along_z=False, overhang=0.4)

    # 14 classical columns along the track-facing colonnade
    for k in range(15):
        zc = -35.0 + k * 5.0
        if abs(zc) < 4.5:
            continue
        box(bm_cream, -20.2, -19.2, 1.8, 9.6, zc - 0.45, zc + 0.45)
        box(bm_cream, -20.4, -19.0, 9.2, 9.6, zc - 0.65, zc + 0.65)

    # Tall glazed exhibition windows along both track-facing (-X) and lake-facing (+X) walls
    for xw, side in [(-16.0, -1), (16.0, 1)]:
        gx0, gx1 = sorted([xw, xw + side * 0.16])
        for k in range(11):
            zc = -37.5 + k * 7.5
            box(bm_glass, gx0, gx1, 3.2, 9.6, zc - 2.2, zc + 2.2)

    finish_bm_mesh("NYSF_Limestone", bm_cream, mat_cream, root, uv_scale=1.0)
    finish_bm_mesh("NYSF_RedBrick", bm_brick, mat_brick, root, uv_scale=1.0)
    finish_bm_mesh("NYSF_StandingSeam", bm_roof, mat_roof, root, uv_scale=1.0)
    finish_bm_mesh("NYSF_Glass", bm_glass, mat_glass, root, uv_scale=1.0)
    finish_bm_mesh("NYSF_Trim", bm_gold, mat_gold, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_seneca_river_bridge(out_dir / "seneca-river-bridge.raw.glb")
    build_erie_canal_bridge_montezuma(out_dir / "erie-canal-bridge-montezuma.raw.glb")
    build_fairport_lift_bridge(out_dir / "fairport-lift-bridge.raw.glb")
    build_nys_fairgrounds_colonnade(out_dir / "nys-fairgrounds-colonnade.raw.glb")


if __name__ == "__main__":
    main()
