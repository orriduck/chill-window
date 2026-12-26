"""Dedicated per-leg California Zephyr / BNSF Creston & Omaha Subdivision landmarks (Lincoln <-> Omaha).

Generates Meshopt-ready GLBs directly into src/generated/lines/lincoln-ne-omaha/landmarks/:
  1. platte-river-ashland-bridge.glb -- 424 m iconic BNSF Omaha Subdivision Platte River Bridge #44.86
                                        between Ashland & Linoma Beach / Gretna, NE (pastM 43052, covering
                                        wideSpan [42840..43264]): heavy riveted steel through plate-girder
                                        main channel spans centered over the active east channel (43179 m)
                                        + long multi-span steel deck plate-girder viaduct across the wide
                                        braided Platte River sandbars on heavy battered cylindrical/ice-nose
                                        concrete piers & abutments
  2. salt-creek-ashland-bridge.glb   -- 76 m BNSF Creston Subdivision riveted steel through plate-girder
                                        bridge over Salt Creek at Ashland, NE (pastM 40804)
  3. west-papillion-creek-bridge.glb -- 84 m BNSF Omaha Subdivision weathering-steel deck plate-girder
                                        bridge over West Papillion Creek & West Papio Trail near Chalco/
                                        Millard (pastM 70055)
  4. big-papillion-creek-bridge.glb  -- 72 m BNSF Omaha Subdivision riveted steel through plate-girder
                                        bridge over Big Papillion Creek & Keystone Trail in Ralston /
                                        South Omaha (pastM 77366)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Lincoln -> Ashland -> Platte River -> Omaha)
  +X = left of rail (+flatLeft, N/W side)
  -X = right of rail (-flatLeft, S/E side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; deck <= -1.05 m, strictly clearing Track 1 & Track 2)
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


def add_cylinder_pier_column(bm, cx, cz, y0, y1, r=1.25, segs=12):
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=16.0, half_z=1.55, cap_y=-2.65):
    """Heavy battered concrete river pier with upstream/downstream ice-breaker cutwater noses."""
    box(bm_conc, x_right - 1.5, x_left + 1.5, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 1.9, x_left + 1.9, cap_y - 0.65, cap_y + 0.15, z_center - half_z - 0.30, z_center + half_z + 0.30)
    # Cylindrical scour-resistant ice-breaker cutwater noses (signature of 1912-1915 Ashland Platte rebuild!)
    add_cylinder_pier_column(bm_conc, x_left + 1.5, z_center, -pier_depth, cap_y - 0.55, r=half_z * 0.92, segs=10)
    add_cylinder_pier_column(bm_conc, x_right - 1.5, z_center, -pier_depth, cap_y - 0.55, r=half_z * 0.92, segs=10)


def add_deck_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-3.10, y_top=-1.05, stiff_step=6.0):
    """Heavy riveted/welded steel deck plate-girder span underneath Track 1 & Track 2 + walkway handrail."""
    # Four deep longitudinal main girders supporting Track 1 (0) and Track 2 (-4.20)
    for gx in (x_left - 1.10, x_left - 3.30, x_right + 3.30, x_right + 1.10):
        box(bm_steel, gx - 0.20, gx + 0.20, y_bot, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_top - 0.14, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_bot - 0.12, y_bot + 0.08, za, zb)
    # Outer vertical web stiffeners & service walkway railing along both edges
    for xs in (x_left + 0.18, x_right - 0.18):
        box(bm_steel, xs - 0.14, xs + 0.14, y_bot + 0.30, y_top + 0.18, za, zb)
        # Top handrail & midrail strictly outside clearance envelope
        box(bm_steel, xs - 0.05, xs + 0.05, 0.98, 1.08, za, zb)
        box(bm_steel, xs - 0.04, xs + 0.04, 0.44, 0.52, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.06, xs + 0.06, y_top - 0.10, 1.08, zc - 0.06, zc + 0.06)
            box(bm_steel, x_right - 0.10, x_left + 0.10, y_bot + 0.20, y_bot + 0.48, zc - 0.12, zc + 0.12)
            zc += stiff_step


def add_through_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-2.20, y_top=1.75, stiff_step=5.0):
    """Deep riveted through plate-girder span flanking both tracks (strictly outside x_left/+3.85 & x_right/-8.05)."""
    for xs in (x_left + 0.26, x_right - 0.26):
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_top - 0.14, y_top + 0.10, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_bot - 0.10, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.36, xs + 0.36, y_bot + 0.06, y_top - 0.06, zc - 0.12, zc + 0.12)
            # Knee gusset bracket on inner side below platform/clear level
            add_beam_between(bm_steel, (xs, -1.05, zc), (xs + (-0.42 if xs > 0 else 0.42), 1.55, zc), 0.12, 0.14)
            zc += stiff_step


def add_abutment(bm_conc, x_left, x_right, z_face, direction, depth=14.0, len_z=5.5):
    """Concrete bank abutment with wing walls anchored cleanly into approach embankment."""
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_conc, x_right - 2.6, x_left + 2.6, -depth, -1.05, za, zb)
    box(bm_conc, x_right - 3.0, x_right - 1.4, -depth, 0.85, za, zb)
    box(bm_conc, x_left + 1.4, x_left + 3.0, -depth, 0.85, za, zb)


def build_platte_river_ashland_bridge(out_path: Path):
    """424 m BNSF Platte River Bridge #44.86 (Ashland / Linoma Beach, pastM 43052, span [-212..+212]).

    Historically reconstructed 1912-1915 on scour-resistant cylindrical/cutwater concrete piers parallel
    to US-6:
      - Multi-span deep riveted steel deck plate-girder viaduct across the west & center braided Platte
        channels [-212 .. +68] (8 spans of 35 m on cylindrical ice-breaker concrete piers)
      - Heavy riveted through plate-girder channel spans [+68 .. +212] centered across the main active
        east channel (pastM 43179 = local z +127 m)
      - Concrete bank abutments with flared wing walls anchored cleanly at -212 m and +212 m
    """
    reset_scene()
    root = make_group("Platte_River_Ashland_Bridge")
    mat_steel = make_pbr_material("PRAB_Steel", "#3e444b", roughness=0.68, metallic=0.52)
    mat_conc = make_pbr_material("PRAB_Concrete", "#a9a397", roughness=0.86)
    mat_deck = make_pbr_material("PRAB_Deck", "#47433e", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -212.0, 212.0
    ch_za, ch_zb = 68.0, 212.0

    # Continuous ballast/tie deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.95, -1.05, z_min, z_max)

    # 1. West & central braided Platte deck plate-girder viaduct [-212 .. +68]
    add_deck_plate_girder(bm_steel, x_left, x_right, z_min, ch_za, y_bot=-3.15, y_top=-1.05, stiff_step=7.0)
    #    Heavy cylindrical/cutwater concrete piers every 35 m
    for pz in (-177.0, -142.0, -107.0, -72.0, -37.0, -2.0, 33.0, 68.0):
        add_river_pier(bm_conc, x_left, x_right, pz, pier_depth=16.5, half_z=1.55, cap_y=-3.05)

    # 2. Active east-channel heavy riveted through plate-girder spans [+68 .. +212] (3x48 m spans)
    add_through_plate_girder(bm_steel, x_left, x_right, ch_za, ch_zb, y_bot=-2.45, y_top=1.82, stiff_step=6.0)
    for pz in (116.0, 164.0):
        add_river_pier(bm_conc, x_left + 0.2, x_right - 0.2, pz, pier_depth=17.5, half_z=1.75, cap_y=-2.40)

    # 3. Bank abutments at Ashland (-212 m) & Linoma Beach (+212 m)
    add_abutment(bm_conc, x_left, x_right, z_min, -1, depth=14.0, len_z=6.0)
    add_abutment(bm_conc, x_left, x_right, z_max, 1, depth=14.0, len_z=6.0)

    finish_bm_mesh("PRAB_Steel_Girders", bm_steel, mat_steel, root, uv_scale=0.5)
    finish_bm_mesh("PRAB_Concrete_Piers", bm_conc, mat_conc, root, uv_scale=0.25)
    finish_bm_mesh("PRAB_Track_Deck", bm_deck, mat_deck, root, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_through_girder_creek_bridge(out_path: Path, name: str, half_len: float, steel_hex: str, pier_xs_z: tuple[float, ...], deck_only: bool = False):
    """Riveted/weathering steel creek bridge (Salt Creek, West Papillion Creek, Big Papillion Creek)."""
    reset_scene()
    root = make_group(name)
    mat_steel = make_pbr_material(f"{name}_Steel", steel_hex, roughness=0.70, metallic=0.48)
    mat_conc = make_pbr_material(f"{name}_Concrete", "#a6a094", roughness=0.86)
    mat_deck = make_pbr_material(f"{name}_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len

    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    if deck_only:
        add_deck_plate_girder(bm_steel, x_left, x_right, z_min, z_max, y_bot=-3.10, y_top=-1.05, stiff_step=5.5)
        cap_y = -3.00
    else:
        add_through_plate_girder(bm_steel, x_left, x_right, z_min, z_max, y_bot=-2.35, y_top=1.78, stiff_step=5.0)
        cap_y = -2.30

    for pz in pier_xs_z:
        add_river_pier(bm_conc, x_left, x_right, pz, pier_depth=15.0, half_z=1.35, cap_y=cap_y)

    add_abutment(bm_conc, x_left, x_right, z_min, -1, depth=13.0, len_z=4.5)
    add_abutment(bm_conc, x_left, x_right, z_max, 1, depth=13.0, len_z=4.5)

    finish_bm_mesh(f"{name}_Steel_Span", bm_steel, mat_steel, root, uv_scale=0.5)
    finish_bm_mesh(f"{name}_Concrete_Piers", bm_conc, mat_conc, root, uv_scale=0.25)
    finish_bm_mesh(f"{name}_Track_Deck", bm_deck, mat_deck, root, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_platte_river_ashland_bridge(out_dir / "platte-river-ashland-bridge.raw.glb")
    build_through_girder_creek_bridge(
        out_dir / "salt-creek-ashland-bridge.raw.glb",
        "Salt_Creek_Ashland_Bridge",
        half_len=38.0,
        steel_hex="#41474e",
        pier_xs_z=(-16.0, 16.0),
        deck_only=False,
    )
    build_through_girder_creek_bridge(
        out_dir / "west-papillion-creek-bridge.raw.glb",
        "West_Papillion_Creek_Bridge",
        half_len=42.0,
        steel_hex="#68432d",
        pier_xs_z=(-18.0, 18.0),
        deck_only=True,
    )
    build_through_girder_creek_bridge(
        out_dir / "big-papillion-creek-bridge.raw.glb",
        "Big_Papillion_Creek_Bridge",
        half_len=36.0,
        steel_hex="#3e444b",
        pier_xs_z=(-15.0, 15.0),
        deck_only=False,
    )


if __name__ == "__main__":
    main()
