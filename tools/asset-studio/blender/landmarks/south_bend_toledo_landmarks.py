"""Dedicated per-leg Lake Shore / NS Chicago Line landmarks (South Bend <-> Toledo).

Generates Meshopt-ready GLBs directly into src/generated/lines/south-bend-toledo/landmarks/:
  1. st-joseph-river-bridge-south-bend.glb  -- 149 m multi-span steel deck plate-girder & riveted Warren truss bridge on cut-limestone piers over St. Joseph River (pastM 3932)
  2. elkhart-river-bridge-elkhart.glb       -- 93 m riveted steel Pratt deck-truss & plate-girder rail bridge near Mishawaka/Elkhart (pastM 13042)
  3. tiffin-river-bridge-stryker.glb        -- 61 m riveted steel deck-truss & limestone-abutment rail bridge over Tiffin River near Stryker/Bryan, OH (pastM 165404)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound South Bend -> Toledo)
  +X = left of rail (+flatLeft, north)
  -X = right of rail (-flatLeft, south)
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


def build_deck_truss_bridge(
    out_path: Path,
    group_name: str,
    prefix: str,
    total_len: float,
    pier_zs: tuple,
    truss_depth: float,
    pier_bottom_y: float,
    steel_hex: str,
    stone_hex: str,
):
    """Reusable riveted steel deck-truss & plate-girder double-track rail bridge clearing Track 1 & Track 2."""
    reset_scene()
    root = make_group(group_name)
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.60, metallic=0.52)
    mat_stone = make_pbr_material(f"{prefix}_Limestone", stone_hex, roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#4c4742", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    # Strictly clear Track 1 ([-1.62..+1.62]) and Track 2 ([-5.82..-2.58])
    x_left, x_right = 3.55, -7.75
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -0.5 * total_len, 0.5 * total_len

    # Ballast trough deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.80, -1.05, z_min, z_max)

    # Low riveted side plate girders outside swept envelopes
    stiffener_step = 4.0 if total_len >= 120 else 3.0
    for xs in (x_left + 0.16, x_right - 0.16):
        box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 1.48, z_min, z_max)
        zp = z_min + 2.0
        while zp <= z_max - 1.5:
            box(bm_steel, xs - 0.35, xs + 0.35, -1.75, 1.54, zp - 0.11, zp + 0.11)
            zp += stiffener_step

    # Under-deck Warren truss spans between consecutive river piers
    for za, zb in zip(pier_zs[:-1], pier_zs[1:]):
        span_len = zb - za
        panels = max(6, int(round(span_len / 6.0)))
        for xt in (x_left - 0.48, xm, x_right + 0.48):
            add_beam_between(bm_steel, (xt, -1.80, za), (xt, -1.80, zb), 0.46, 0.46)
            add_beam_between(bm_steel, (xt, -truss_depth, za), (xt, -truss_depth, zb), 0.50, 0.50)
            for i in range(panels + 1):
                z = za + span_len * i / panels
                add_beam_between(bm_steel, (xt, -truss_depth, z), (xt, -1.80, z), 0.28, 0.28)
                if i < panels:
                    z2 = za + span_len * (i + 1) / panels
                    if i % 2 == 0:
                        add_beam_between(bm_steel, (xt, -truss_depth, z), (xt, -1.80, z2), 0.26, 0.26)
                    else:
                        add_beam_between(bm_steel, (xt, -1.80, z), (xt, -truss_depth, z2), 0.26, 0.26)
        for i in range(panels + 1):
            z = za + span_len * i / panels
            add_beam_between(bm_steel, (x_right + 0.48, -truss_depth, z), (x_left - 0.48, -truss_depth, z), 0.24, 0.24)

    # Battered cut-limestone river piers with capstones plunging deep into riverbed
    for zp in pier_zs:
        box(bm_stone, x_right - 1.5, x_left + 1.5, pier_bottom_y, -truss_depth + 0.15, zp - 2.1, zp + 2.1)
        box(bm_stone, x_right - 1.85, x_left + 1.85, -truss_depth - 0.10, -truss_depth + 0.42, zp - 2.4, zp + 2.4)

    # Wing-walled limestone bank abutments
    for za, zb in ((z_min - 5.0, z_min + 1.2), (z_max - 1.2, z_max + 5.0)):
        box(bm_stone, x_right - 2.6, x_left + 2.6, pier_bottom_y + 2.0, -0.95, za, zb)

    finish_bm_mesh(f"{prefix}_DeckTrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_clear_span_girder_overpass(
    out_path: Path,
    group_name: str,
    prefix: str,
    total_len: float,
    pier_zs: tuple,
    pier_half_z: float,
    soffit_y: float,
    pier_bottom_y: float,
    steel_hex: str,
    stone_hex: str,
):
    """Clear-span riveted steel through plate-girder overpass with NO under-deck truss/diagonals.

    Designed for road underpasses (e.g. Capital Ave / SR 331 under NS Chicago Line at pastM 13042)
    where piers must sit strictly outside both carriageway envelopes and the full soffit stays clear.
    """
    reset_scene()
    root = make_group(group_name)
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.60, metallic=0.52)
    mat_stone = make_pbr_material(f"{prefix}_Limestone", stone_hex, roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#4c4742", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    # Strictly clear Track 1 ([-1.62..+1.62]) and Track 2 ([-5.82..-2.58])
    x_left, x_right = 3.55, -7.75
    z_min, z_max = -0.5 * total_len, 0.5 * total_len

    # Ballast trough deck strictly above soffit_y and below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, soffit_y, -1.05, z_min, z_max)

    # Riveted steel side plate girders with external stiffeners & bottom soffit flange (no truss below soffit_y)
    for xs in (x_left + 0.16, x_right - 0.16):
        box(bm_steel, xs - 0.24, xs + 0.24, soffit_y, 1.48, z_min, z_max)
        # Top & bottom flange plates
        box(bm_steel, xs - 0.36, xs + 0.36, 1.40, 1.54, z_min, z_max)
        box(bm_steel, xs - 0.36, xs + 0.36, soffit_y, soffit_y + 0.16, z_min, z_max)
        zp = z_min + 2.0
        while zp <= z_max - 1.5:
            box(bm_steel, xs - 0.35, xs + 0.35, soffit_y, 1.54, zp - 0.11, zp + 0.11)
            zp += 3.0

    # Cut-limestone piers strictly outside both Capital Ave carriageways
    for zp in pier_zs:
        box(bm_stone, x_right - 1.4, x_left + 1.4, pier_bottom_y, soffit_y - 0.35, zp - pier_half_z, zp + pier_half_z)
        box(bm_stone, x_right - 1.7, x_left + 1.7, soffit_y - 0.45, soffit_y + 0.05, zp - pier_half_z - 0.25, zp + pier_half_z + 0.25)

    # Wing-walled limestone bank abutments
    for za, zb in ((z_min - 5.0, z_min + 1.2), (z_max - 1.2, z_max + 5.0)):
        box(bm_stone, x_right - 2.6, x_left + 2.6, pier_bottom_y + 2.0, -0.95, za, zb)

    finish_bm_mesh(f"{prefix}_PlateGirderSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main(out_dir: str):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 1. St. Joseph River Bridge (South Bend, IN) -- 149 m, 3 main deck-truss river spans
    build_deck_truss_bridge(
        out / "st-joseph-river-bridge-south-bend.raw.glb",
        "St_Joseph_River_Bridge_South_Bend",
        "SJRB",
        total_len=152.0,
        pier_zs=(-56.0, -18.0, 18.0, 56.0),
        truss_depth=7.8,
        pier_bottom_y=-20.0,
        steel_hex="#3c4248",
        stone_hex="#9c9385",
    )
    # 2. NS Chicago Line clear-span overpass over Capital Ave / SR 331 (Mishawaka / Elkhart, IN, pastM 13042)
    #    Clears SB carriageway (z in [-18.75, -11.25]) and 5-lane NB carriageway (z in [-1.0, +17.0]) with zero piers or diagonals inside either roadway.
    build_clear_span_girder_overpass(
        out / "elkhart-river-bridge-elkhart.raw.glb",
        "Elkhart_River_Bridge_Elkhart",
        "ERBE",
        total_len=96.0,
        pier_zs=(-25.0, 24.0),
        pier_half_z=1.5,
        soffit_y=-1.80,
        pier_bottom_y=-18.0,
        steel_hex="#43474d",
        stone_hex="#a09686",
    )
    # 3. Tiffin River Bridge (Stryker / Bryan, OH) -- 61 m, single deck-truss main span
    build_deck_truss_bridge(
        out / "tiffin-river-bridge-stryker.raw.glb",
        "Tiffin_River_Bridge_Stryker",
        "TRBS",
        total_len=64.0,
        pier_zs=(-24.0, 24.0),
        truss_depth=6.6,
        pier_bottom_y=-17.0,
        steel_hex="#3f4348",
        stone_hex="#999184",
    )


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
