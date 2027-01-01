"""Oreway boarding platform: mapped plan, estimated small weather shelter.

No hall or canopy is mapped. Keep the neighbouring OSM camp buildings.
The extended 0.96 m accessible platform and furniture are game adaptations.
"""
import json
import sys
from pathlib import Path

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench,
                            export_glb, finish_bm_mesh, get_station_materials,
                            make_group, paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("Oreway")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/oreway.arch.json").read_text())
    mats = get_station_materials()
    keys = ("asphalt_platform", "stone_ashlar", "safety_tactile", "steel_painted",
            "roof_slate", "iron_dark", "glass_ribbed", "lamp_glow", "sign_board")
    meshes = [bmesh.new() for _ in keys]
    asphalt, stone, tactile, wall, slate, iron, pane, light, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    add_platform_deck(asphalt, stone, tactile, -7.08, -1.68, -205, 48, ("pos",))
    # Low insulated refuge, open to the train, with a pitched snow roof.
    box(stone, -6.5, -2.4, -1.5, .96, -105, -85)
    box(wall, -6.45, -6.25, .96, 3.5, -104.8, -85.2)
    for z in (-104.7, -85.3):
        box(wall, -6.3, -2.65, .96, 1.8, z-.1, z+.1)
        box(pane, -6.25, -2.7, 1.8, 3.4, z-.05, z+.05)
    for x in (-6.25, -2.8):
        for z in (-104.4, -95, -85.6):
            box(iron, x-.065, x+.065, .96, 3.5, z-.065, z+.065)
    for x0, x1, y0, y1 in ((-6.8, -4.5, 3.45, 4.2), (-4.5, -2.15, 4.2, 3.45)):
        a = [slate.verts.new(v) for v in ((x0,y0,-105.2),(x1,y1,-105.2),(x1,y1,-84.8),(x0,y0,-84.8))]
        slate.faces.new(a)
        b = [slate.verts.new((v.co.x,v.co.y-.14,v.co.z)) for v in a]
        slate.faces.new(b[::-1])
        for i in range(4): slate.faces.new((a[i-1],a[i],b[i],b[i-1]))
    for z in (-101, -89, -160, -30, 25):
        add_slatted_bench(iron, -5.5, z, 0)
    for z in (-160, -94, -30, 25):
        for dz in (-1.5, 1.5): box(iron, -6.05, -5.95, .96, 3.95, z+dz-.06, z+dz+.06)
        add_platform_hanging_sign(sign, uv, iron, -6, 3.1, z, 2.8, .7, 3.9)
    for z in (-101, -89): box(light, -5.8, -3.2, 3.39, 3.46, z-.1, z+.1)
    paint_bmesh_color(wall, (.72, .72, .65, 1))
    for key, mesh in zip(keys, meshes):
        name = "hall_plinth" if mesh is stone else "bench_and_posts" if mesh is iron else key
        finish_bm_mesh(name, mesh, mats[key], root,
                       **({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root, arch, 3.5)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
