"""Dedicated per-leg Lake Shore / Erie Corridor landmarks (Erie <-> Buffalo-Depew).

Generates Meshopt-ready GLBs directly into src/generated/lines/erie-buffalo/landmarks/:
  1. buffalo-river-bascule-bridge.glb         -- 123 m 1915 Strauss heel-trunnion truss bascule rail bridge with overhead concrete counterweight tower & approach spans over Buffalo River (pastM 136748, 12.3 km W of Buffalo-Depew)
  2. cattaraugus-creek-bridge-irving.glb      -- 146 m multi-span riveted steel Warren through-truss & stone-pier rail bridge over Cattaraugus Creek near Sunset Bay / Lake Erie (pastM 94262, 54.8 km W of Buffalo-Depew)
  3. lake-shore-railway-museum-northeast.glb  -- 1899 Lake Shore & Michigan Southern brick & limestone passenger depot & heritage display coach at North East, PA (pastM 22420, 22 m north / Lake Erie side of track, 126.7 km W of Buffalo-Depew)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Erie -> Buffalo-Depew)
  +X = left of rail (+flatLeft, north / Lake Erie side)
  -X = right of rail (-flatLeft, south / inland side)
  +Y = up (0 at railhead for anchor='rail', 0 at ground for anchor='ground')
"""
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


def add_rail_through_truss_span(bm_steel, z0, z1, x_left, x_right, y_bot, y_top, panels, chord=0.58, web=0.34):
    """Twin parallel riveted steel Warren through-truss walls along Z clearing both Track 1 & Track 2."""
    for x in (x_left, x_right):
        add_beam_between(bm_steel, (x, y_bot, z0), (x, y_bot, z1), chord, chord)
        add_beam_between(bm_steel, (x, y_top, z0), (x, y_top, z1), chord, chord)
        for i in range(panels + 1):
            t = i / panels
            z = z0 + (z1 - z0) * t
            add_beam_between(bm_steel, (x, y_bot, z), (x, y_top, z), web, web)
            if i < panels:
                z2 = z0 + (z1 - z0) * (i + 1) / panels
                if i % 2 == 0:
                    add_beam_between(bm_steel, (x, y_bot, z), (x, y_top, z2), web * 0.9, web * 0.9)
                else:
                    add_beam_between(bm_steel, (x, y_top, z), (x, y_bot, z2), web * 0.9, web * 0.9)
    for i in range(panels + 1):
        z = z0 + (z1 - z0) * i / panels
        add_beam_between(bm_steel, (x_left, y_bot - 0.28, z), (x_right, y_bot - 0.28, z), 0.50, 0.50)
        add_beam_between(bm_steel, (x_left, y_top, z), (x_right, y_top, z), web * 0.88, web * 0.88)
        add_beam_between(bm_steel, (x_left, y_top - 1.3, z), (x_left - 1.1, y_top, z), 0.24, 0.24)
        add_beam_between(bm_steel, (x_right, y_top - 1.3, z), (x_right + 1.1, y_top, z), 0.24, 0.24)
        if i < panels:
            z2 = z0 + (z1 - z0) * (i + 1) / panels
            add_beam_between(bm_steel, (x_left, y_top, z), (x_right, y_top, z2), 0.22, 0.22)


def build_buffalo_river_bascule_bridge(out_path: Path):
    """123 m Buffalo River Strauss heel-trunnion truss bascule rail bridge (km 12.3 W of Buffalo-Depew)."""
    reset_scene()
    root = make_group("Buffalo_River_Bascule_Bridge")
    mat_steel = make_pbr_material("BRBB_Steel", "#364049", roughness=0.58, metallic=0.56)
    mat_conc = make_pbr_material("BRBB_Concrete", "#969086", roughness=0.88)
    mat_deck = make_pbr_material("BRBB_Deck", "#4d4843", roughness=0.88)
    mat_cabin = make_pbr_material("BRBB_OperatorHouse", "#6d5b4b", roughness=0.78)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()
    bm_cabin = bmesh.new()

    # Clear both Track 1 (x=0, [-1.62..+1.62]) and Track 2 (x=-4.20, [-5.82..-2.58])
    x_left, x_right = 3.55, -7.75
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -62.0, 62.0

    # Under-track ballast & girder deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.80, -1.05, z_min, z_max)
    for tx in (x_left - 0.25, xm, x_right + 0.25):
        box(bm_steel, tx - 0.26, tx + 0.26, -2.55, -1.05, z_min, z_max)

    # Main 48 m riveted steel Warren bascule leaf span (z in [-34, +14], y_top = 8.8 m > 5.80 m)
    add_rail_through_truss_span(bm_steel, -34.0, 14.0, x_left, x_right, -1.05, 8.80, panels=8, chord=0.60, web=0.36)

    # Signature 1915 Strauss heel-trunnion counterweight tower & overhead concrete counterweight (z in [+14, +32])
    # All structural members stay strictly outside x_right..x_left or above y = 8.4 m (well clear of 5.80 m!)
    for x in (x_left, x_right):
        # Tall A-frame trunnion tower legs rising to y = 17.8 m
        add_beam_between(bm_steel, (x, -1.05, 14.0), (x, 17.8, 18.0), 0.72, 0.72)
        add_beam_between(bm_steel, (x, -1.05, 29.0), (x, 17.8, 18.0), 0.72, 0.72)
        add_beam_between(bm_steel, (x, 8.80, 14.0), (x, 17.8, 18.0), 0.52, 0.52)
        add_beam_between(bm_steel, (x, 8.80, 14.0), (x, 13.8, 28.0), 0.58, 0.58)
        # Parallel counterweight linkage struts
        add_beam_between(bm_steel, (x, 17.8, 18.0), (x, 14.2, 29.0), 0.56, 0.56)
        add_beam_between(bm_steel, (x, 8.80, 29.0), (x, 14.2, 29.0), 0.48, 0.48)
    # Overhead portal bracing at tower apex (y = 17.8 m) & counterweight trunnion shaft
    add_beam_between(bm_steel, (x_left, 17.8, 18.0), (x_right, 17.8, 18.0), 0.65, 0.65)
    add_beam_between(bm_steel, (x_left, 13.6, 16.0), (x_right, 13.6, 16.0), 0.48, 0.48)
    add_beam_between(bm_steel, (x_left, 8.80, 29.0), (x_right, 8.80, 29.0), 0.50, 0.50)

    # Massive suspended reinforced-concrete Strauss counterweight block high above the tracks (y = 10.6..16.2 m)
    box(bm_conc, x_right - 0.6, x_left + 0.6, 10.6, 16.2, 21.5, 30.8)
    # Steel counterweight framing straps
    for zc in (22.2, 26.2, 30.2):
        box(bm_steel, x_right - 0.75, x_left + 0.75, 10.45, 16.35, zc - 0.25, zc + 0.25)

    # Elevated bridge-tender operator house perched on east tower flank (x in [+4.4, +8.4], y = 4.2..9.4 m, z in [+16, +24])
    box(bm_steel, x_left + 0.4, x_left + 4.8, -1.0, 4.2, 16.5, 23.5)
    box(bm_cabin, x_left + 0.6, x_left + 4.9, 4.2, 8.6, 16.2, 23.8)
    box(bm_steel, x_left + 0.4, x_left + 5.1, 8.6, 9.2, 15.9, 24.1)

    # Approach plate-girder walls (-62..-34 and +32..+62) outside swept envelopes
    for za, zb in ((-62.0, -34.0), (29.0, 62.0)):
        for xs in (x_left + 0.15, x_right - 0.15):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 2.35, za, zb)
            for zp in range(int(za) + 3, int(zb), 4):
                box(bm_steel, xs - 0.36, xs + 0.36, -1.75, 2.40, zp - 0.14, zp + 0.14)

    # Heavy concrete channel piers & river abutments plunging to -12 m
    for zp, hw in ((-34.0, 2.4), (14.5, 2.6), (29.0, 2.4)):
        box(bm_conc, x_right - 1.5, x_left + 1.5, -12.0, -0.95, zp - hw, zp + hw)
    for za, zb in ((-65.5, -60.5), (60.5, 65.5)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -11.5, -0.90, za, zb)

    finish_bm_mesh("BuffaloRiver_BasculeSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("BuffaloRiver_CounterweightConcrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("BuffaloRiver_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    finish_bm_mesh("BuffaloRiver_OperatorHouse", bm_cabin, mat_cabin, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_cattaraugus_creek_bridge_irving(out_path: Path):
    """146 m Cattaraugus Creek twin-span riveted steel Warren through-truss rail bridge (km 54.8 W of Buffalo-Depew)."""
    reset_scene()
    root = make_group("Cattaraugus_Creek_Bridge_Irving")
    mat_steel = make_pbr_material("CCBI_Steel", "#433f3b", roughness=0.64, metallic=0.48)
    mat_stone = make_pbr_material("CCBI_Limestone", "#9a9284", roughness=0.89)
    mat_deck = make_pbr_material("CCBI_Deck", "#4d4741", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.45, -7.65
    xm = 0.5 * (x_left + x_right)
    z_min, z_max = -74.0, 74.0

    # Continuous deck & stringers strictly below sleepers
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.75, -1.05, z_min, z_max)
    for tx in (x_left - 0.25, xm, x_right + 0.25):
        box(bm_steel, tx - 0.26, tx + 0.26, -2.50, -1.05, z_min, z_max)

    # Two monumental 54 m riveted steel Warren through-truss spans over Cattaraugus Creek (-54..0, 0..+54)
    for za, zb in ((-54.0, 0.0), (0.0, 54.0)):
        add_rail_through_truss_span(bm_steel, za, zb, x_left, x_right, -1.05, 8.60, panels=9, chord=0.60, web=0.35)

    # Plate-girder approach spans (-74..-54, +54..+74)
    for za, zb in ((-74.0, -54.0), (54.0, 74.0)):
        for xs in (x_left + 0.15, x_right - 0.15):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 2.30, za, zb)
            for zp in range(int(za) + 3, int(zb), 4):
                box(bm_steel, xs - 0.35, xs + 0.35, -1.75, 2.35, zp - 0.14, zp + 0.14)

    # Battered cut-limestone river piers with cutwater icebreakers (essential for Lake Erie winter ice!)
    for zp in (-54.0, 0.0, 54.0):
        box(bm_stone, x_right - 1.6, x_left + 1.6, -13.0, -0.95, zp - 2.3, zp + 2.3)
        for xp0, xp1 in ((x_left + 0.55, x_left + 2.25), (x_right - 2.25, x_right - 0.55)):
            box(bm_stone, xp0, xp1, -13.0, 2.80, zp - 2.0, zp + 2.0)
            box(bm_stone, xp0 - 0.16, xp1 + 0.16, 2.80, 3.20, zp - 2.2, zp + 2.2)

    # Stone bank abutments
    for za, zb in ((-78.0, -72.5), (72.5, 78.0)):
        box(bm_stone, x_right - 2.8, x_left + 2.8, -12.0, -0.90, za, zb)

    finish_bm_mesh("Cattaraugus_TrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Cattaraugus_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Cattaraugus_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def add_hipped_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, ridge_inset_x=5.0, ridge_inset_z=5.0):
    """True sloped 4-sided hipped roof mesh with flat soffit underside."""
    rx0 = min(0.5 * (x0 + x1), x0 + ridge_inset_x)
    rx1 = max(0.5 * (x0 + x1), x1 - ridge_inset_x)
    rz0 = min(0.5 * (z0 + z1), z0 + ridge_inset_z)
    rz1 = max(0.5 * (z0 + z1), z1 - ridge_inset_z)
    # Bottom eave fascia slab (y_eave - 0.25 .. y_eave)
    box(bm, x0, x1, y_eave - 0.25, y_eave, z0, z1)
    # 4 eave corners + 4 ridge corners (creating clean sloped hip planes)
    e0 = bm.verts.new((x0, y_eave, z0))
    e1 = bm.verts.new((x1, y_eave, z0))
    e2 = bm.verts.new((x1, y_eave, z1))
    e3 = bm.verts.new((x0, y_eave, z1))
    r0 = bm.verts.new((rx0, y_ridge, rz0))
    r1 = bm.verts.new((rx1, y_ridge, rz0))
    r2 = bm.verts.new((rx1, y_ridge, rz1))
    r3 = bm.verts.new((rx0, y_ridge, rz1))
    for face in ((e0, e1, r1, r0), (e1, e2, r2, r1), (e2, e3, r3, r2), (e3, e0, r0, r3), (r0, r1, r2, r3)):
        bm.faces.new(face)


def build_lake_shore_railway_museum_northeast(out_path: Path):
    """1899 Lake Shore & Michigan Southern brick passenger depot & heritage display coach at North East, PA (km 126.7 W of Buffalo-Depew)."""
    reset_scene()
    root = make_group("Lake_Shore_Railway_Museum_NorthEast")
    mat_brick = make_pbr_material("LSRM_Brick", "#8f4636", roughness=0.87)
    mat_stone = make_pbr_material("LSRM_Limestone", "#cdc4b4", roughness=0.85)
    mat_slate = make_pbr_material("LSRM_SlateRoof", "#3b434b", roughness=0.76)
    mat_glass = make_pbr_material("LSRM_Glass", "#243b4a", roughness=0.22, metallic=0.28)
    mat_coach = make_pbr_material("LSRM_PullmanGreen", "#2c4a3a", roughness=0.48, metallic=0.32)

    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_slate = bmesh.new()
    bm_glass = bmesh.new()
    bm_coach = bmesh.new()

    # Local origin sits at ground level (anchor='ground'), 22 m north of track (+X/left of eastbound track = right of westbound train!)
    # 1. Historic 1899 LS&MS 28 m x 11 m brick depot with deep limestone plinth (-2.2..+0.85 m)
    x0, x1, z0, z1 = -5.5, 5.5, -14.0, 14.0
    box(bm_stone, x0 - 0.35, x1 + 0.35, -2.2, 0.85, z0 - 0.35, z1 + 0.35)
    # Trackside brick platform apron
    box(bm_stone, x0 - 3.6, x0 - 0.3, -1.8, 0.28, z0 - 4.0, z1 + 4.0)
    # Main red-brick depot walls (y = 0.85..5.25 m) + projecting trackside operator bay window
    box(bm_brick, x0, x1, 0.85, 5.25, z0, z1)
    box(bm_brick, x0 - 1.6, x0 + 0.1, 0.85, 5.15, -3.4, 3.4)
    # Limestone belt course & window sills/lintels
    box(bm_stone, x0 - 0.15, x1 + 0.15, 2.02, 2.28, z0 - 0.15, z1 + 0.15)
    box(bm_stone, x0 - 0.15, x1 + 0.15, 4.35, 4.62, z0 - 0.15, z1 + 0.15)
    box(bm_stone, x0 - 1.72, x0 + 0.05, 2.02, 2.26, -3.5, 3.5)
    box(bm_stone, x0 - 1.72, x0 + 0.05, 4.35, 4.60, -3.5, 3.5)
    # Dark glazed depot windows framed by limestone trim along trackside (-X) and street (+X) walls
    for zp in (-10.5, -6.5, 6.5, 10.5):
        box(bm_glass, x0 - 0.14, x0 + 0.06, 2.28, 4.35, zp - 0.88, zp + 0.88)
        box(bm_glass, x1 - 0.06, x1 + 0.14, 2.28, 4.35, zp - 0.88, zp + 0.88)
    for zp in (-2.0, 0.0, 2.0):
        box(bm_glass, x0 - 1.72, x0 - 1.52, 2.26, 4.35, zp - 0.62, zp + 0.62)

    # True sloped 4-sided hipped Victorian slate station roof (wide overhanging eaves)
    add_hipped_roof(bm_slate, x0 - 2.6, x1 + 2.2, z0 - 2.4, z1 + 2.4, 5.45, 9.20, ridge_inset_x=7.2, ridge_inset_z=8.2)
    # Timber/limestone eave brackets under station overhang
    for zp in range(-13, 14, 4):
        add_beam_between(bm_stone, (x0 - 0.1, 4.10, zp), (x0 - 2.3, 5.18, zp), 0.18, 0.22)
    # Brick depot chimney
    box(bm_brick, 1.2, 2.6, 5.2, 10.6, 4.2, 5.6)
    box(bm_stone, 1.0, 2.8, 10.6, 10.95, 4.0, 5.8)

    # 2. Preserved Pullman-green heritage heavyweight passenger coach on museum display siding (z in [+18, +42], x in [-4.0, -0.8])
    box(bm_stone, -4.4, -0.4, -1.4, 0.25, 16.5, 43.5)
    box(bm_coach, -3.9, -0.9, 1.05, 3.85, 18.0, 42.0)
    box(bm_slate, -4.0, -0.8, 3.85, 4.35, 17.8, 42.2)
    box(bm_slate, -3.3, -1.5, 4.35, 4.65, 19.2, 40.8)  # Clerestory roof
    for zt in (21.5, 38.5):
        box(bm_slate, -3.7, -1.1, 0.25, 1.05, zt - 1.8, zt + 1.8)  # Trucks
    for zw in range(20, 41, 2):
        box(bm_glass, -3.96, -3.86, 2.15, 3.20, zw - 0.52, zw + 0.52)

    finish_bm_mesh("LSRM_BrickDepot", bm_brick, mat_brick, root, uv_scale=1.0)
    finish_bm_mesh("LSRM_LimestonePlinth", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("LSRM_SlateRoof", bm_slate, mat_slate, root, uv_scale=1.0)
    finish_bm_mesh("LSRM_Glazing", bm_glass, mat_glass, root, uv_scale=1.0)
    finish_bm_mesh("LSRM_HeritageCoach", bm_coach, mat_coach, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


BUILDERS = {
    "buffalo-river-bascule-bridge": build_buffalo_river_bascule_bridge,
    "cattaraugus-creek-bridge-irving": build_cattaraugus_creek_bridge_irving,
    "lake-shore-railway-museum-northeast": build_lake_shore_railway_museum_northeast,
}


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    only = argv[argv.index("--only") + 1] if "--only" in argv else None
    out_dir = Path(argv[argv.index("--out") + 1]) if "--out" in argv else ROOT / "src/generated/lines/erie-buffalo/landmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, fn in BUILDERS.items():
        if only and only != name:
            continue
        fn(out_dir / f"{name}.raw.glb")
