"""Dedicated per-leg Maine Central Lower Road & Kennebec Valley landmarks (Brunswick <-> Waterville).

Generates Meshopt-ready GLBs directly into src/generated/lines/brunswick-waterville-me/landmarks/:
  1. androscoggin-river-brunswick-bridge.glb -- 280 m Brunswick-Topsham multi-span steel deck/through
                                                plate-girder bridge over the Androscoggin River
                                                (pastM 1759, span [1619..1898])
  2. augusta-kennebec-rail-bridge.glb        -- 404 m historic Maine Central Railroad Bridge across the
                                                Kennebec River at Augusta (pastM 54241, span [54039..54442]):
                                                multi-span riveted steel Warren through-truss channel spans
                                                and plate-girder approach viaducts on battered Maine granite
                                                & concrete ice-breaker piers
  3. sebasticook-river-winslow-bridge.glb    -- 84 m riveted steel through plate-girder bridge over the
                                                Sebasticook River at Winslow (pastM 82205, span [82163..82246])
  4. ticonic-kennebec-waterville-bridge.glb  -- 196 m iconic multi-span riveted Pratt/Warren steel through-truss
                                                Ticonic Rail Bridge across the Kennebec River between Winslow
                                                and Waterville (pastM 83425, span [83327..83522])

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (northbound Brunswick -> Augusta -> Winslow -> Waterville)
  +X = left of rail (+flatLeft, west side)
  -X = right of rail (-flatLeft, east side; Track 2 at x = -4.20 m)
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


def add_cutwater_pier(bm_stone, x_left, x_right, z_center, pier_depth=18.0, half_z=1.70, cap_y=-2.50):
    """Battered Maine granite / concrete river pier with pointed upstream & downstream ice cutwaters."""
    box(bm_stone, x_right - 1.6, x_left + 1.6, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_stone, x_right - 2.0, x_left + 2.0, cap_y - 0.60, cap_y + 0.15, z_center - half_z - 0.32, z_center + half_z + 0.32)
    # Tapered cylindrical ice-breaker noses
    for cx in (x_left + 1.6, x_right - 1.6):
        segs = 8
        r = half_z * 0.94
        ring0 = [bm_stone.verts.new((cx + r * math.cos(2 * math.pi * i / segs), -pier_depth, z_center + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        ring1 = [bm_stone.verts.new((cx + r * 0.85 * math.cos(2 * math.pi * i / segs), cap_y - 0.55, z_center + r * 0.85 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            bm_stone.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
        bm_stone.faces.new(tuple(reversed(ring0)))
        bm_stone.faces.new(tuple(ring1))


def add_abutment(bm_stone, x_left, x_right, z_face, direction, depth=15.0, len_z=6.0):
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_stone, x_right - 2.6, x_left + 2.6, -depth, -1.05, za, zb)
    box(bm_stone, x_right - 3.0, x_right - 1.4, -depth, 1.10, za, zb)
    box(bm_stone, x_left + 1.4, x_left + 3.0, -depth, 1.10, za, zb)


def add_deck_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-3.10, y_top=-1.05, stiff_step=6.5):
    for gx in (x_left - 1.10, x_left - 3.30, x_right + 3.30, x_right + 1.10):
        box(bm_steel, gx - 0.20, gx + 0.20, y_bot, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_top - 0.14, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_bot - 0.12, y_bot + 0.08, za, zb)
    for xs in (x_left + 0.18, x_right - 0.18):
        box(bm_steel, xs - 0.14, xs + 0.14, y_bot + 0.30, y_top + 0.18, za, zb)
        box(bm_steel, xs - 0.05, xs + 0.05, 0.98, 1.08, za, zb)
        box(bm_steel, xs - 0.04, xs + 0.04, 0.44, 0.52, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.06, xs + 0.06, y_top - 0.10, 1.08, zc - 0.06, zc + 0.06)
            box(bm_steel, x_right - 0.10, x_left + 0.10, y_bot + 0.20, y_bot + 0.46, zc - 0.12, zc + 0.12)
            zc += stiff_step


def add_through_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-2.25, y_top=1.78, stiff_step=5.0):
    for xs in (x_left + 0.26, x_right - 0.26):
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_top - 0.14, y_top + 0.10, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_bot - 0.10, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.36, xs + 0.36, y_bot + 0.06, y_top - 0.06, zc - 0.12, zc + 0.12)
            add_beam_between(bm_steel, (xs, -1.05, zc), (xs + (-0.42 if xs > 0 else 0.42), 1.55, zc), 0.12, 0.14)
            zc += stiff_step


def add_warren_through_truss_span(bm_steel, x_left, x_right, za, zb, panels=6, y_bot=-1.20, y_top=7.25):
    """Riveted New England Warren through-truss span clearing Track 1 & Track 2 (overhead y >= 6.95 m!)."""
    span = zb - za
    dz = span / panels
    x_l = x_left + 0.42
    x_r = x_right - 0.42
    # Bottom chords, top chords (inset by 1 panel for inclined end posts), and overhead portal bracing
    for xs in (x_l, x_r):
        box(bm_steel, xs - 0.24, xs + 0.24, y_bot - 0.22, y_bot + 0.22, za, zb)
        box(bm_steel, xs - 0.24, xs + 0.24, y_top - 0.22, y_top + 0.22, za + dz, zb - dz)
        # Inclined end portals
        add_beam_between(bm_steel, (xs, y_bot, za), (xs, y_top, za + dz), 0.34, 0.38)
        add_beam_between(bm_steel, (xs, y_top, zb - dz), (xs, y_bot, zb), 0.34, 0.38)
        # Interior verticals & alternating Warren diagonals
        for i in range(1, panels):
            zp = za + i * dz
            box(bm_steel, xs - 0.14, xs + 0.14, y_bot, y_top, zp - 0.14, zp + 0.14)
        for i in range(1, panels - 1):
            z0 = za + i * dz
            z1 = za + (i + 1) * dz
            if i % 2 == 1:
                add_beam_between(bm_steel, (xs, y_top, z0), (xs, y_bot, z1), 0.22, 0.24)
            else:
                add_beam_between(bm_steel, (xs, y_bot, z0), (xs, y_top, z1), 0.22, 0.24)
    # Overhead portal struts and top lateral sway bracing strictly above y = 6.90 m (well clear of 5.80 m gauge!)
    for i in range(1, panels):
        zp = za + i * dz
        box(bm_steel, x_r, x_l, y_top - 0.20, y_top + 0.20, zp - 0.18, zp + 0.18)
        if i < panels - 1:
            znext = za + (i + 1) * dz
            add_beam_between(bm_steel, (x_l, y_top, zp), (x_r, y_top, znext), 0.14, 0.14)
            add_beam_between(bm_steel, (x_r, y_top, zp), (x_l, y_top, znext), 0.14, 0.14)
    # Floor transverse beams below deck
    for i in range(panels + 1):
        zp = za + i * dz
        box(bm_steel, x_r - 0.15, x_l + 0.15, -2.15, -1.20, zp - 0.18, zp + 0.18)


def build_truss_river_bridge(out_path: Path, name: str, half_len: float, truss_spans: list[tuple[float, float, int]], deck_spans: list[tuple[float, float]], pier_zs: tuple[float, ...], steel_hex: str = "#384048"):
    reset_scene()
    root = make_group(name)
    mat_steel = make_pbr_material(f"{name}_Steel", steel_hex, roughness=0.68, metallic=0.52)
    mat_stone = make_pbr_material(f"{name}_Granite", "#96928a", roughness=0.86)
    mat_deck = make_pbr_material(f"{name}_Deck", "#46423d", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len

    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    for za, zb in deck_spans:
        add_deck_plate_girder(bm_steel, x_left, x_right, za, zb)
    for za, zb, panels in truss_spans:
        add_warren_through_truss_span(bm_steel, x_left, x_right, za, zb, panels=panels)
    for pz in pier_zs:
        add_cutwater_pier(bm_stone, x_left, x_right, pz, pier_depth=18.0, half_z=1.70, cap_y=-2.25)

    add_abutment(bm_stone, x_left, x_right, z_min, -1, depth=15.0, len_z=6.0)
    add_abutment(bm_stone, x_left, x_right, z_max, 1, depth=15.0, len_z=6.0)

    finish_bm_mesh(f"{name}_Steel_Truss", bm_steel, mat_steel, root, uv_scale=0.5)
    finish_bm_mesh(f"{name}_Granite_Piers", bm_stone, mat_stone, root, uv_scale=0.25)
    finish_bm_mesh(f"{name}_Track_Deck", bm_deck, mat_deck, root, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_girder_bridge(out_path: Path, name: str, half_len: float, pier_zs: tuple[float, ...], steel_hex: str = "#40464e"):
    reset_scene()
    root = make_group(name)
    mat_steel = make_pbr_material(f"{name}_Steel", steel_hex, roughness=0.70, metallic=0.48)
    mat_stone = make_pbr_material(f"{name}_Granite", "#9a968e", roughness=0.86)
    mat_deck = make_pbr_material(f"{name}_Deck", "#47433e", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    add_through_plate_girder(bm_steel, x_left, x_right, z_min, z_max)
    for pz in pier_zs:
        add_cutwater_pier(bm_stone, x_left, x_right, pz, pier_depth=15.0, half_z=1.40, cap_y=-2.25)
    add_abutment(bm_stone, x_left, x_right, z_min, -1, depth=13.0, len_z=5.0)
    add_abutment(bm_stone, x_left, x_right, z_max, 1, depth=13.0, len_z=5.0)

    finish_bm_mesh(f"{name}_Steel_Span", bm_steel, mat_steel, root, uv_scale=0.5)
    finish_bm_mesh(f"{name}_Granite_Piers", bm_stone, mat_stone, root, uv_scale=0.25)
    finish_bm_mesh(f"{name}_Track_Deck", bm_deck, mat_deck, root, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    # 1. Androscoggin River Bridge (Brunswick-Topsham, 280 m, pastM 1759)
    build_truss_river_bridge(
        out_dir / "androscoggin-river-brunswick-bridge.raw.glb",
        "Androscoggin_River_Brunswick_Bridge",
        half_len=140.0,
        truss_spans=[(-70.0, 0.0, 6), (0.0, 70.0, 6)],
        deck_spans=[(-140.0, -70.0), (70.0, 140.0)],
        pier_zs=(-105.0, -70.0, 0.0, 70.0, 105.0),
        steel_hex="#3c444c",
    )
    # 2. Augusta Kennebec River Railroad Bridge (Maine Central Railroad Bridge, 404 m, pastM 54241)
    build_truss_river_bridge(
        out_dir / "augusta-kennebec-rail-bridge.raw.glb",
        "Augusta_Kennebec_Rail_Bridge",
        half_len=202.0,
        truss_spans=[(-112.0, -37.0, 6), (-37.0, 38.0, 6), (38.0, 113.0, 6)],
        deck_spans=[(-202.0, -112.0), (113.0, 202.0)],
        pier_zs=(-157.0, -112.0, -37.0, 38.0, 113.0, 158.0),
        steel_hex="#363e46",
    )
    # 3. Sebasticook River Bridge (Winslow, 84 m, pastM 82205)
    build_girder_bridge(
        out_dir / "sebasticook-river-winslow-bridge.raw.glb",
        "Sebasticook_River_Winslow_Bridge",
        half_len=42.0,
        pier_zs=(-16.0, 16.0),
        steel_hex="#424950",
    )
    # 4. Kennebec River Ticonic Rail Bridge (Winslow-Waterville, 196 m, pastM 83425)
    build_truss_river_bridge(
        out_dir / "ticonic-kennebec-waterville-bridge.raw.glb",
        "Ticonic_Kennebec_Waterville_Bridge",
        half_len=98.0,
        truss_spans=[(-64.0, 0.0, 6), (0.0, 64.0, 6)],
        deck_spans=[(-98.0, -64.0), (64.0, 98.0)],
        pier_zs=(-64.0, 0.0, 64.0),
        steel_hex="#38424b",
    )


if __name__ == "__main__":
    main()
