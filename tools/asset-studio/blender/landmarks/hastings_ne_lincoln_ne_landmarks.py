"""Dedicated per-leg California Zephyr / BNSF Hastings Subdivision landmarks (Hastings <-> Lincoln).

Generates Meshopt-ready GLBs directly into src/generated/lines/hastings-ne-lincoln-ne/landmarks/:
  1. big-blue-river-crete-bridge.glb  -- 120 m historic 1901 CB&Q / BNSF Hastings Subdivision multi-span
                                         riveted steel deck plate-girder viaduct over the Big Blue River
                                         at Crete, NE (pastM 121714, covering [121655..121773]) on battered
                                         cutwater concrete river piers & flared bank abutments
  2. salt-creek-lincoln-bridge.glb    -- 98 m historic 1908 CB&Q (Morava Construction Co.) / BNSF riveted
                                         steel through plate-girder bridge over Salt Creek on Lincoln's
                                         southwest approach (pastM 153126, covering wideSpan [153079..153173])
  3. school-creek-sutton-bridge.glb   -- 56 m BNSF Hastings Subdivision riveted weathering-steel deck
                                         plate-girder bridge over School Creek near Sutton, NE (pastM 44329,
                                         covering [44303..44354])

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Hastings -> Sutton -> Fairmont -> Friend -> Crete -> Lincoln)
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


def add_cylinder_pier_column(bm, cx, cz, y0, y1, r=1.20, segs=10):
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=16.0, half_z=1.45, cap_y=-2.95):
    """Heavy battered concrete river pier with upstream/downstream ice-breaker cutwater noses."""
    box(bm_conc, x_right - 1.4, x_left + 1.4, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 1.8, x_left + 1.8, cap_y - 0.60, cap_y + 0.15, z_center - half_z - 0.28, z_center + half_z + 0.28)
    add_cylinder_pier_column(bm_conc, x_left + 1.4, z_center, -pier_depth, cap_y - 0.50, r=half_z * 0.90, segs=10)
    add_cylinder_pier_column(bm_conc, x_right - 1.4, z_center, -pier_depth, cap_y - 0.50, r=half_z * 0.90, segs=10)


def add_deck_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-3.10, y_top=-1.05, stiff_step=5.5):
    """Deep riveted CB&Q steel deck plate-girder viaduct beneath Track 1 & Track 2 + walkway handrail."""
    for gx in (x_left - 1.10, x_left - 3.30, x_right + 3.30, x_right + 1.10):
        box(bm_steel, gx - 0.20, gx + 0.20, y_bot, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_top - 0.14, y_top, za, zb)
        box(bm_steel, gx - 0.34, gx + 0.34, y_bot - 0.12, y_bot + 0.08, za, zb)
    for xs in (x_left + 0.18, x_right - 0.18):
        box(bm_steel, xs - 0.14, xs + 0.14, y_bot + 0.28, y_top + 0.18, za, zb)
        box(bm_steel, xs - 0.05, xs + 0.05, 0.98, 1.08, za, zb)
        box(bm_steel, xs - 0.04, xs + 0.04, 0.44, 0.52, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.06, xs + 0.06, y_top - 0.10, 1.08, zc - 0.06, zc + 0.06)
            box(bm_steel, x_right - 0.10, x_left + 0.10, y_bot + 0.20, y_bot + 0.48, zc - 0.12, zc + 0.12)
            zc += stiff_step


def add_through_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-2.35, y_top=1.80, stiff_step=5.0):
    """Heavy riveted through plate-girder span flanking both tracks (strictly outside clearance box)."""
    for xs in (x_left + 0.26, x_right - 0.26):
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_top - 0.14, y_top + 0.10, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_bot - 0.10, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.36, xs + 0.36, y_bot + 0.06, y_top - 0.06, zc - 0.12, zc + 0.12)
            add_beam_between(bm_steel, (xs, -1.05, zc), (xs + (-0.42 if xs > 0 else 0.42), 1.55, zc), 0.12, 0.14)
            zc += stiff_step


def add_abutment(bm_conc, x_left, x_right, z_face, direction, depth=14.0, len_z=5.0):
    """Concrete bank abutment with flared wing walls anchored cleanly into approach embankment."""
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_conc, x_right - 2.5, x_left + 2.5, -depth, -1.05, za, zb)
    box(bm_conc, x_right - 2.9, x_right - 1.3, -depth, 0.85, za, zb)
    box(bm_conc, x_left + 1.3, x_left + 2.9, -depth, 0.85, za, zb)


def build_bridge(out_path: Path, name: str, half_len: float, steel_hex: str, pier_zs: tuple[float, ...], deck_only: bool):
    reset_scene()
    root = make_group(name)
    mat_steel = make_pbr_material(f"{name}_Steel", steel_hex, roughness=0.70, metallic=0.50)
    mat_conc = make_pbr_material(f"{name}_Concrete", "#a7a195", roughness=0.86)
    mat_deck = make_pbr_material(f"{name}_Deck", "#48443f", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -half_len, half_len

    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.92, -1.05, z_min, z_max)
    if deck_only:
        add_deck_plate_girder(bm_steel, x_left, x_right, z_min, z_max, y_bot=-3.10, y_top=-1.05, stiff_step=6.0)
        cap_y = -3.00
    else:
        add_through_plate_girder(bm_steel, x_left, x_right, z_min, z_max, y_bot=-2.35, y_top=1.80, stiff_step=5.0)
        cap_y = -2.30

    for pz in pier_zs:
        add_river_pier(bm_conc, x_left, x_right, pz, pier_depth=16.0, half_z=1.40, cap_y=cap_y)

    add_abutment(bm_conc, x_left, x_right, z_min, -1, depth=14.0, len_z=5.0)
    add_abutment(bm_conc, x_left, x_right, z_max, 1, depth=14.0, len_z=5.0)

    finish_bm_mesh(f"{name}_Steel_Span", bm_steel, mat_steel, root, uv_scale=0.5)
    finish_bm_mesh(f"{name}_Concrete_Piers", bm_conc, mat_conc, root, uv_scale=0.25)
    finish_bm_mesh(f"{name}_Track_Deck", bm_deck, mat_deck, root, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    # 1. 1901 CB&Q Big Blue River Bridge at Crete, NE (120 m multi-span deck plate girder)
    build_bridge(
        out_dir / "big-blue-river-crete-bridge.raw.glb",
        "Big_Blue_River_Crete_Bridge",
        half_len=60.0,
        steel_hex="#3f454c",
        pier_zs=(-36.0, -12.0, 12.0, 36.0),
        deck_only=True,
    )
    # 2. 1908 CB&Q Morava Salt Creek Bridge at South Lincoln, NE (98 m through plate girder)
    build_bridge(
        out_dir / "salt-creek-lincoln-bridge.raw.glb",
        "Salt_Creek_Lincoln_Bridge",
        half_len=49.0,
        steel_hex="#3c4249",
        pier_zs=(-24.0, 0.0, 24.0),
        deck_only=False,
    )
    # 3. School Creek Bridge near Sutton, NE (56 m weathering-steel deck plate girder)
    build_bridge(
        out_dir / "school-creek-sutton-bridge.raw.glb",
        "School_Creek_Sutton_Bridge",
        half_len=28.0,
        steel_hex="#68432d",
        pier_zs=(-10.0, 10.0),
        deck_only=True,
    )


if __name__ == "__main__":
    main()
