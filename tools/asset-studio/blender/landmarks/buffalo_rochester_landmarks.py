"""Dedicated per-leg Empire Corridor landmarks (Buffalo-Depew <-> Rochester).

Generates Meshopt-ready GLBs directly into src/generated/lines/buffalo-rochester/landmarks/:
  1. genesee-river-high-falls-bridge.glb -- 186 m multi-span steel deck-truss & stone-pier viaduct over the Genesee River High Falls gorge with High Falls Dam ledge (pastM 97400, 0.5 km W of Rochester)
  2. erie-canal-bridge-chili.glb         -- 48 m riveted steel Warren through-truss rail bridge over the Erie Canal with concrete canal walls & abutments (pastM 92420, 5.5 km W of Rochester)
  3. tonawanda-creek-bridge-batavia.glb  -- 54 m riveted steel Pratt through-truss rail bridge over Tonawanda Creek at Batavia (pastM 45744, 52.2 km W of Rochester)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Buffalo-Depew -> Rochester)
  +X = left of rail (+flatLeft, north)
  -X = right of rail (-flatLeft, south)
  +Y = up (0 at railhead for anchor='rail')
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
    """Twin parallel riveted steel through-truss walls along Z clearing both Track 1 & Track 2."""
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


def build_genesee_river_high_falls_bridge(out_path: Path):
    """186 m Genesee River & High Falls viaduct: twin monumental riveted steel Pratt through-truss river spans, approach plate girders, battered Rochester limestone pier towers, and High Falls Dam cascade."""
    reset_scene()
    root = make_group("Genesee_River_High_Falls_Bridge")
    mat_steel = make_pbr_material("GRHF_Steel", "#3b444c", roughness=0.58, metallic=0.54)
    mat_stone = make_pbr_material("GRHF_Limestone", "#9c917f", roughness=0.88)
    mat_deck = make_pbr_material("GRHF_Deck", "#4d4843", roughness=0.88)
    mat_rock = make_pbr_material("GRHF_GorgeRock", "#6b6156", roughness=0.94)
    mat_foam = make_pbr_material("GRHF_Cascade", "#d0e0ea", roughness=0.32)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()
    bm_rock = bmesh.new()
    bm_foam = bmesh.new()

    # Clear both Track 1 (x=0, [-1.62..+1.62]) and Track 2 (x=-4.20, [-5.82..-2.58])
    x_left, x_right = 3.45, -7.65
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -93.0, 93.0

    # Continuous under-track ballast deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.75, -1.05, z_min, z_max)
    for tx in (x_left - 0.30, xm, x_right + 0.30):
        box(bm_steel, tx - 0.26, tx + 0.26, -2.55, -1.05, z_min, z_max)

    # Three monumental riveted steel Pratt through-truss spans across the Genesee River (-72..-24, -24..+24, +24..+72)
    # y_top = 8.40 m clears both tracks (> 5.80 m) and reads dramatically across downtown Rochester & High Falls!
    for za, zb in ((-72.0, -24.0), (-24.0, 24.0), (24.0, 72.0)):
        add_rail_through_truss_span(bm_steel, za, zb, x_left, x_right, -1.05, 8.40, panels=8, chord=0.60, web=0.36)

    # Heavy riveted steel approach plate-girder walls (-93..-72, +72..+93) outside swept envelopes
    for za, zb in ((-93.0, -72.0), (72.0, 93.0)):
        for xs in (x_left + 0.15, x_right - 0.15):
            box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 2.35, za, zb)
            for zp in range(int(za) + 3, int(zb), 4):
                box(bm_steel, xs - 0.36, xs + 0.36, -1.75, 2.40, zp - 0.14, zp + 0.14)

    # Battered Rochester limestone masonry bridge piers + tall corner cutwater pylons at span joints
    for zp in (-72.0, -24.0, 24.0, 72.0):
        box(bm_stone, x_right - 1.4, x_left + 1.4, -16.0, -0.95, zp - 2.3, zp + 2.3)
        # Flanking limestone pier pylons rising beside the truss portals (clear of x_right..x_left)
        for xp0, xp1 in ((x_left + 0.55, x_left + 2.35), (x_right - 2.35, x_right - 0.55)):
            box(bm_stone, xp0, xp1, -16.0, 3.20, zp - 2.1, zp + 2.1)
            box(bm_stone, xp0 - 0.18, xp1 + 0.18, 3.20, 3.65, zp - 2.3, zp + 2.3)

    # Stone portal abutments at both riverbanks
    for za, zb in ((-97.0, -91.5), (91.5, 97.0)):
        box(bm_stone, x_right - 2.8, x_left + 2.8, -14.0, -0.90, za, zb)
        for xp0, xp1 in ((x_left + 0.55, x_left + 2.65), (x_right - 2.65, x_right - 0.55)):
            box(bm_stone, xp0, xp1, -14.0, 3.60, za, zb)

    # High Falls Dam limestone weir & whitewater cascade ledge just south (-X) of the viaduct
    box(bm_rock, -48.0, -20.0, -10.0, 0.35, -42.0, 42.0)
    box(bm_stone, -40.0, -35.5, -10.0, 1.35, -36.0, 36.0)
    box(bm_foam, -35.6, -29.0, -1.6, 1.10, -34.0, 34.0)

    finish_bm_mesh("Genesee_DeckTruss", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Genesee_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Genesee_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    finish_bm_mesh("HighFalls_GorgeLedge", bm_rock, mat_rock, root, uv_scale=1.0)
    finish_bm_mesh("HighFalls_DamCascade", bm_foam, mat_foam, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_erie_canal_bridge_chili(out_path: Path):
    """48 m riveted steel Warren through-truss rail bridge over the Erie Canal (km 5.5 W of Rochester)."""
    reset_scene()
    root = make_group("Erie_Canal_Bridge_Chili")
    mat_steel = make_pbr_material("ECBC_Steel", "#37424a", roughness=0.60, metallic=0.50)
    mat_conc = make_pbr_material("ECBC_Concrete", "#928d85", roughness=0.90)
    mat_deck = make_pbr_material("ECBC_Deck", "#4d4741", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)
    # Deck & stringers below sleepers
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.75, -1.05, -26.0, 26.0)
    for sx in (x_left - 0.15, xm, x_right + 0.15):
        box(bm_steel, sx - 0.24, sx + 0.24, -2.30, -1.05, -26.0, 26.0)

    # 48 m riveted Warren through-truss span clearing Track 1 & Track 2 (y_top = 8.4 m > 5.80 m)
    add_rail_through_truss_span(bm_steel, -24.0, 24.0, x_left, x_right, -1.05, 8.40, panels=8)

    # Reinforced concrete Erie Canal abutments & wing walls + concrete canal retaining walls
    for za, zb in ((-30.0, -23.4), (23.4, 30.0)):
        box(bm_conc, x_right - 2.4, x_left + 2.4, -12.5, -0.95, za, zb)
        # Canal prism retaining walls extending +/- 26 m along canal banks
        box(bm_conc, -30.0, 24.0, -11.5, -6.4, za - 0.8 if za < 0 else za, zb if za < 0 else zb + 0.8)

    finish_bm_mesh("ErieCanal_TrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("ErieCanal_Abutments", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("ErieCanal_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_tonawanda_creek_bridge_batavia(out_path: Path):
    """54 m riveted steel Pratt through-truss rail bridge over Tonawanda Creek at Batavia (km 52.2 W of Rochester)."""
    reset_scene()
    root = make_group("Tonawanda_Creek_Bridge_Batavia")
    mat_steel = make_pbr_material("TCBB_Steel", "#4a433d", roughness=0.68, metallic=0.44)
    mat_stone = make_pbr_material("TCBB_StonePier", "#8d867b", roughness=0.91)
    mat_deck = make_pbr_material("TCBB_Deck", "#4f4a44", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.35, -7.55
    xm = 0.5 * (x_left + x_right)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.75, -1.05, -28.0, 28.0)
    for sx in (x_left - 0.15, xm, x_right + 0.15):
        box(bm_steel, sx - 0.24, sx + 0.24, -2.35, -1.05, -28.0, 28.0)

    # 54 m weathering-steel Pratt through-truss span clearing Track 1 & Track 2
    add_rail_through_truss_span(bm_steel, -27.0, 27.0, x_left, x_right, -1.05, 8.60, panels=9)

    # Cut-stone abutments & central creek pier footing
    for za, zb in ((-33.0, -26.4), (26.4, 33.0)):
        box(bm_stone, x_right - 2.3, x_left + 2.3, -11.0, -0.95, za, zb)
        box(bm_stone, x_right - 3.6, x_right - 2.2, -10.0, -2.4, za - 2.0, zb + 2.0)
        box(bm_stone, x_left + 2.2, x_left + 3.6, -10.0, -2.4, za - 2.0, zb + 2.0)

    finish_bm_mesh("Tonawanda_TrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Tonawanda_StoneAbutments", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Tonawanda_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


BUILDERS = {
    "genesee-river-high-falls-bridge": build_genesee_river_high_falls_bridge,
    "erie-canal-bridge-chili": build_erie_canal_bridge_chili,
    "tonawanda-creek-bridge-batavia": build_tonawanda_creek_bridge_batavia,
}


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    only = argv[argv.index("--only") + 1] if "--only" in argv else None
    out_dir = Path(argv[argv.index("--out") + 1]) if "--out" in argv else ROOT / "src/generated/lines/buffalo-rochester/landmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, fn in BUILDERS.items():
        if only and only != name:
            continue
        fn(out_dir / f"{name}.raw.glb")
