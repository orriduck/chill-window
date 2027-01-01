"""Proposed junction waiting cabin; photo basis and limits in the area card."""
import json
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb,
                            finish_bm_mesh, get_station_materials, make_group,
                            make_pbr_material, paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("EmerilJunction")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/emeril-junction.arch.json").read_text())
    mats = get_station_materials()
    mats["roof_zinc"] = make_pbr_material("roof_zinc", "#a8afac", roughness=.6, metallic=.35)
    keys = ("asphalt_platform", "stone_ashlar", "safety_tactile", "steel_painted",
            "steel_brushed", "roof_zinc", "glass_ribbed", "iron_dark", "lamp_glow", "sign_board")
    meshes = [bmesh.new() for _ in keys]
    deck, stone, tactile, wall, trim, roof, glass, iron, lamp, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(deck, stone, tactile, p["leftMin"], p["leftMax"], p["alongMin"], p["alongMax"], ("pos", "neg"))
    box(stone, -6.5, -2.5, -1.5, .96, -31, -18)
    # The galvanized cabin has a low flat roof, a dark doorway and paired windows.
    box(wall, -6.4, -2.6, .96, 3.9, -30.8, -18.2)
    box(roof, -6.55, -2.45, 3.9, 4.08, -30.95, -18.05)
    for x in (-6.42, -2.58):
        for i in range(62):
            z = -30.65 + i*.2
            box(trim, x-.025, x+.025, 1.02, 3.84, z-.012, z+.012)
    for z in (-30.82, -18.18):
        for i in range(19):
            x = -6.3 + i*.2
            box(trim, x-.012, x+.012, 1.02, 3.84, z-.025, z+.025)
    for z in (-27.5, -25.8, -20.3):
        door = z == -20.3
        y = .98 if door else 1.95
        box(trim, -2.59, -2.49, y, 3.24, z-.64, z+.64)
        box(glass, -2.48, -2.44, y+.1, 3.12, z-.52, z+.52)
        if door:
            box(iron, -2.43, -2.39, 1.96, 2.02, z+.34, z+.46)
    box(iron, -5.6, -5.34, 4.06, 4.75, -27.1, -26.84)
    box(roof, -5.72, -5.22, 4.74, 4.84, -27.22, -26.72)
    # Furniture remains on the island, clear of both running envelopes.
    for z in (-180, -142, -104, -66, 12):
        add_slatted_bench(iron, -5.7, z, 0)
        box(iron, -6.65, -6.51, .96, 4.72, z+3, z+3.14)
        box(iron, -6.6, -4.6, 4.61, 4.76, z+2.98, z+3.2)
        box(lamp, -5.7, -4.67, 4.52, 4.62, z+3, z+3.18)
    for z in (-163, -94, -50, 28):
        for dz in (-1.4, 1.4):
            box(iron, -6.03, -5.89, .96, 3.6, z+dz-.06, z+dz+.06)
        box(iron, -6.04, -5.88, 3.48, 3.64, z-1.53, z+1.53)
        add_platform_hanging_sign(sign, uv, iron, -5.96, 2.91, z, 2.6, .7, 3.55)
    paint_bmesh_color(wall, (.78, .80, .79, 1))
    for key, mesh in zip(keys, meshes):
        name = "hall_plinth" if mesh is stone else "bench_and_posts" if mesh is iron else key
        finish_bm_mesh(name, mesh, mats[key], root, **({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root, arch, 4.6)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
