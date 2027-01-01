"""Tshiuetin passenger terminus: mapped buildings, photo-backed blue/cream office."""
import json
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck,
                            add_platform_hanging_sign, add_quad_box as box,
                            add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def gable(mesh, x0, x1, z0, z1, eave, ridge):
    ends = [[mesh.verts.new((x, y, z)) for x, y in
             ((x0, eave), (x1, eave), (x1, eave+.16), ((x0+x1)/2, ridge), (x0, eave+.16))]
            for z in (z0, z1)]
    a, b = ends
    mesh.faces.new(a[::-1])
    mesh.faces.new(b)
    for i in range(5):
        mesh.faces.new((a[i-1], a[i], b[i], b[i-1]))


def build(out):
    reset_scene()
    root = make_group("Schefferville")
    arch = json.loads((BLENDER.parents[2]/"docs/landscape/stations/arch/schefferville.arch.json").read_text())
    materials = get_station_materials()
    keys = ("asphalt_platform", "concrete_arch", "safety_tactile", "steel_painted",
            "steel_painted", "roof_slate", "steel_brushed", "iron_dark",
            "glass_ribbed", "window_glow", "lamp_glow", "sign_board")
    meshes = [bmesh.new() for _ in keys]
    platform, base, tactile, blue, cream, roof, trim, iron, glass, warm, lamp, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(platform, base, tactile, p["leftMin"], p["leftMax"],
                      p["alongMin"], p["alongMax"], ("pos",))
    # The original platform is 142 m; the game extends it to hold eight cars.
    # Keep the 2011 office at its mapped location, 58 m behind the stop.
    box(base, -22.4, -11.7, -2.4, .96, -69, -47)
    box(blue, -21.5, -12.2, .96, 3.65, -68, -48)
    box(cream, -21.5, -12.2, 3.65, 6.6, -68, -48)
    gable(roof, -22.1, -11.6, -68.7, -47.3, 6.6, 8.1)
    # Pale metal seams above the blue lower storey.
    for x in (-21.55, -12.15):
        for i in range(80):
            z = -67.9+i*.25
            box(cream, x-.035, x+.035, 3.7, 6.57, z-.018, z+.018)
        for z in (-64, -58, -52):
            box(trim, x-.08, x+.08, 4.25, 5.75, z-.96, z+.96)
            box(glass, x-.095, x+.095, 4.37, 5.63, z-.83, z+.83)
            box(trim, x-.11, x+.11, 4.25, 5.75, z-.04, z+.04)
    # Accessible connection to the platform; entrance faces the railway.
    box(trim, -12.12, -11.98, .96, 3.37, -59.15, -56.85)
    box(warm, -11.97, -11.92, 1.1, 3.22, -59, -57)
    box(roof, -12.3, -10.9, 3.6, 3.82, -60.3, -55.7)
    for z in (-60, -56):
        box(iron, -11.18, -11.02, .96, 3.64, z-.08, z+.08)
    # The newer passenger hall remains on footprint 1524136341, beyond the
    # north end of the old platform. No building is moved onto the train.
    box(base, -54.4, -34.7, -2.4, .96, 145.7, 182.2)
    box(cream, -53.2, -35.5, .96, 5.9, 147, 181)
    gable(roof, -54, -34.7, 146.2, 181.8, 5.9, 7.4)
    for z in (151, 157, 164, 171, 177):
        box(trim, -35.45, -35.29, 1.75, 3.6, z-1.1, z+1.1)
        box(warm if z == 164 else glass, -35.28, -35.22, 1.88, 3.46, z-.96, z+.96)
        box(trim, -35.21, -35.17, 1.75, 3.6, z-.04, z+.04)
    for z in (-182, -132, -83, -28, 18):
        add_slatted_bench(iron, -5.3, z, 0)
        box(iron, -5.78, -5.62, .96, 4.8, z+3, z+3.16)
        box(trim, -5.7, -3.6, 4.65, 4.83, z+2.9, z+3.26)
        box(lamp, -5.1, -3.7, 4.56, 4.65, z+2.94, z+3.22)
    for z in (-163, -98, -20):
        for dz in (-1.6, 1.6):
            box(iron, -5.27, -5.13, .96, 3.93, z+dz-.06, z+dz+.06)
        box(iron, -5.29, -5.11, 3.79, 3.97, z-1.72, z+1.72)
        add_platform_hanging_sign(sign, uv, iron, -5.2, 3.1, z, 2.9, .72, 3.88)
    paint_bmesh_color(blue, (.035, .27, .49, 1))
    paint_bmesh_color(cream, (.8, .79, .65, 1))
    for i, (key, mesh) in enumerate(zip(keys, meshes)):
        name = "hall_plinth" if mesh is base else "bench_and_posts" if mesh is iron else f"{key}_{i}"
        finish_bm_mesh(name, mesh, materials[key], root,
                       **({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root, arch, 3.6)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--")+1])
