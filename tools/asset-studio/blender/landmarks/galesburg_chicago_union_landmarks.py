"""Dedicated per-leg California Zephyr / BNSF Mendota & Chicago Sub landmarks (Galesburg <-> Chicago Union).

Generates Meshopt-ready GLBs directly into src/generated/lines/galesburg-chicago-union/landmarks/:
  1. big-bureau-creek-viaduct.glb  -- 122 m multi-span steel deck plate-girder viaduct over Big Bureau Creek valley near Princeton (pastM 89892)
  2. fox-river-aurora-bridge.glb   -- 80 m riveted CB&Q/BNSF steel through-truss & stone pier bridge over the Fox River at Aurora (pastM 199894)
  3. des-plaines-river-bridge.glb  -- 94 m multi-span riveted steel plate-girder BNSF Racetrack bridge over Des Plaines River at Riverside (pastM 242880)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Galesburg -> Chicago Union)
  +X = left of rail (+flatLeft, NW side)
  -X = right of rail (-flatLeft, SE side)
  +Y = up (0 at railhead for anchor='rail')
"""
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


def build_deck_girder_viaduct(
    out_path: Path,
    group_name: str,
    prefix: str,
    total_len: float,
    span_m: float,
    pier_depth: float,
    steel_hex: str,
):
    """Multi-span riveted steel deck plate-girder viaduct with battered concrete piers."""
    reset_scene()
    root = make_group(group_name)
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.60, metallic=0.52)
    mat_conc = make_pbr_material(f"{prefix}_Concrete", "#928d82", roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.65, -7.85
    z_min, z_max = -0.5 * total_len, 0.5 * total_len

    # Ballast trough deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)

    # Heavy outer & inner steel plate girders with vertical stiffener ribs
    for xs in (x_left + 0.18, x_right - 0.18):
        box(bm_steel, xs - 0.26, xs + 0.26, -3.40, 1.42, z_min, z_max)
        # Top & bottom flange plates
        box(bm_steel, xs - 0.40, xs + 0.40, 1.32, 1.50, z_min, z_max)
        box(bm_steel, xs - 0.40, xs + 0.40, -3.52, -3.32, z_min, z_max)
        step = 6
        z_int = int(total_len * 0.5) - 3
        for zp in range(-z_int, z_int + 1, step):
            box(bm_steel, xs - 0.34, xs + 0.34, -3.35, 1.38, zp - 0.11, zp + 0.11)

    # Under-deck transverse floor beams
    n_spans = max(2, int(round(total_len / span_m)))
    for i in range(1, n_spans):
        zp = z_min + total_len * i / n_spans
        # Concrete river/valley pier + pier cap
        box(bm_conc, x_right - 1.5, x_left + 1.5, -pier_depth, -3.50, zp - 1.25, zp + 1.25)
        box(bm_conc, x_right - 1.9, x_left + 1.9, -3.95, -3.35, zp - 1.55, zp + 1.55)
        # Cutwater nose on upstream/downstream pier ends
        box(bm_conc, x_left + 1.5, x_left + 2.6, -pier_depth, -4.10, zp - 0.85, zp + 0.85)
        box(bm_conc, x_right - 2.6, x_right - 1.5, -pier_depth, -4.10, zp - 0.85, zp + 0.85)

    # Concrete abutments anchored into valley banks at both ends
    for za, zb in ((z_min - 5.5, z_min + 1.2), (z_max - 1.2, z_max + 5.5)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -pier_depth, -0.95, za, zb)

    finish_bm_mesh(f"{prefix}_SteelGirders", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_fox_river_truss_bridge(out_path: Path):
    """80 m riveted CB&Q/BNSF steel Warren through-truss & stone pier bridge over the Fox River at Aurora."""
    reset_scene()
    root = make_group("Fox_River_Aurora_Bridge")
    mat_steel = make_pbr_material("FRAB_Steel", "#3d444a", roughness=0.58, metallic=0.55)
    mat_stone = make_pbr_material("FRAB_Limestone", "#9c9484", roughness=0.88)
    mat_deck = make_pbr_material("FRAB_Deck", "#4a4640", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.75, -7.95
    z_min, z_max = -40.0, 40.0
    truss_z = 34.0
    y_top = 10.6

    # Deck trough strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.85, -1.05, z_min, z_max)

    # Low side plate girders running full span
    for xs in (x_left + 0.22, x_right - 0.22):
        box(bm_steel, xs - 0.24, xs + 0.24, -1.85, 1.50, z_min, z_max)

    # Riveted Warren through-truss spanning main Fox River channel (clears Track 1 & 2 + catenary height!)
    panels = 8
    for xs in (x_left + 0.35, x_right - 0.35):
        # Top horizontal chord & battered end portals
        add_beam_between(bm_steel, (xs, 1.50, -truss_z), (xs, y_top, -truss_z + 7.5), 0.46, 0.46)
        add_beam_between(bm_steel, (xs, y_top, -truss_z + 7.5), (xs, y_top, truss_z - 7.5), 0.44, 0.44)
        add_beam_between(bm_steel, (xs, y_top, truss_z - 7.5), (xs, 1.50, truss_z), 0.46, 0.46)
        for i in range(1, panels):
            z = -truss_z + (2.0 * truss_z) * i / panels
            add_beam_between(bm_steel, (xs, 1.50, z), (xs, y_top, z), 0.24, 0.24)
            if i < panels - 1:
                z2 = -truss_z + (2.0 * truss_z) * (i + 1) / panels
                if i % 2 == 0:
                    add_beam_between(bm_steel, (xs, 1.50, z), (xs, y_top, z2), 0.22, 0.22)
                else:
                    add_beam_between(bm_steel, (xs, y_top, z), (xs, 1.50, z2), 0.22, 0.22)

    # Overhead cross-portal bracing strictly above y = 9.4 m
    for i in range(1, panels):
        z = -truss_z + (2.0 * truss_z) * i / panels
        add_beam_between(bm_steel, (x_right - 0.35, y_top, z), (x_left + 0.35, y_top, z), 0.28, 0.28)
        add_beam_between(bm_steel, (x_right - 0.35, y_top - 1.1, z), (x_left + 0.35, y_top - 1.1, z), 0.20, 0.20)

    # Limestone river piers & abutments plunging into Fox River channel
    for zp in (-36.0, 0.0, 36.0):
        box(bm_stone, x_right - 1.8, x_left + 1.8, -16.0, -1.80, zp - 2.2, zp + 2.2)
        box(bm_stone, x_left + 1.8, x_left + 3.0, -16.0, -2.20, zp - 1.2, zp + 1.2)
        box(bm_stone, x_right - 3.0, x_right - 1.8, -16.0, -2.20, zp - 1.2, zp + 1.2)

    finish_bm_mesh("FRAB_TrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("FRAB_StonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("FRAB_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main(out_dir: str):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 1. Big Bureau Creek Viaduct (122 m, pastM 89892, near Princeton IL)
    build_deck_girder_viaduct(
        out / "big-bureau-creek-viaduct.raw.glb",
        "Big_Bureau_Creek_Viaduct",
        "BBCV",
        total_len=122.0,
        span_m=24.4,
        pier_depth=18.0,
        steel_hex="#43474b",
    )
    # 2. Fox River Aurora Bridge (80 m, pastM 199894, Aurora IL)
    build_fox_river_truss_bridge(out / "fox-river-aurora-bridge.raw.glb")
    # 3. Des Plaines River Bridge (94 m, pastM 242880, Riverside / Lyons IL)
    build_deck_girder_viaduct(
        out / "des-plaines-river-bridge.raw.glb",
        "Des_Plaines_River_Bridge",
        "DPRB",
        total_len=94.0,
        span_m=23.5,
        pier_depth=14.0,
        steel_hex="#3c4248",
    )


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
