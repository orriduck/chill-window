"""Baie-Comeau. Proposed harbour waiting room and sheltered north platform."""
import json
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("BaieComeau")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/baie-comeau.arch.json").read_text())
    mats = get_station_materials()
    mats["harbour_brick"] = make_pbr_material("harbour_brick", "#944938")
    keys = ["asphalt_platform", "stone_ashlar", "safety_tactile", "harbour_brick",
            "limestone_warm", "roof_slate", "iron_dark", "steel_painted",
            "glass_ribbed", "window_glow", "lamp_glow", "sign_board"]
    meshes = [bmesh.new() for _ in keys]
    deck, stone, tactile, brick, trim, roof, iron, steel, glass, warm, lamp, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(deck, stone, tactile, p["leftMin"], p["leftMax"], p["alongMin"], p["alongMax"], ("neg",))

    # Flush apron across the whole frontage, then a stepped landing on the land side.
    box(stone, 6.8, 21, -2.8, .96, -26, 18)
    for i in range(8):
        box(stone, 21+i*.45, 21+(i+1)*.45, -1.7, .834-i*.126, -8, 0)
    # Proposed foot crossing beyond the east platform end. The south return
    # meets the circular head of the harbour access road. Separate rubber
    # panels leave the running rails and flange channels open.
    # Both harbour sidings as well as the two running tracks.
    for a, b in ((-19.3, -18), (-17.74, -16.58), (-16.32, -13.8),
                 (-13.54, -12.38), (-12.12, -5.04), (-4.78, -3.62),
                 (-3.36, -.84), (-.58, .58), (.84, 2.4)):
        box(deck, a, b, -.23, -.033, 36.5, 39.5)
    box(stone, -23, -19.3, -.9, -.052, 36.5, 39.5)
    box(stone, -23, -20, -.9, -.052, -15.5, 36.5)
    box(stone, -24.4, -23, -.9, -.11, -15.5, -12.5)
    box(stone, 2.4, 27.6, -.9, -.052, 36.5, 39.5)
    box(stone, 24.6, 27.6, -.9, -.052, -8, 36.5)
    for x in (-20.5, 3.3):
        box(tactile, x, x+.46, -.05, -.037, 36.55, 39.45)
        for z in (36.34, 39.66):
            box(steel, x, x+.11, -.15, 1.35, z, z+.11)
            box(trim, x-.02, x+.13, .86, 1.16, z-.02, z+.13)
    # The two lamp standards also mark the turn from the rear landing.
    for z in (1, 21, 35):
        box(steel, 27.6, 27.76, -.65, 3.56, z, z+.16)
        box(steel, 26.95, 27.76, 3.48, 3.62, z-.07, z+.23)
        box(lamp, 26.98, 27.42, 3.39, 3.48, z-.05, z+.21)
    box(brick, 9, 19, .96, 5.5, -24, 16)
    for x, side in [(9, -1), (19, 1)]:
        def face(mesh, depth, y0, y1, z0, z1):
            box(mesh, min(x, x+side*depth), max(x, x+side*depth), y0, y1, z0, z1)

        face(trim, .16, 4.94, 5.26, -24, 16)
        for z in range(-22, 16, 4):
            door = z in (-6, -2)
            sill = .97 if door else 1.8
            face(trim, .09, sill-.01, 4.68, z-1.56, z+1.56)
            face(glass if door else warm, .14, sill+.06, 4.53, z-1.41, z+1.41)
            face(iron, .19, sill, 4.55, z-.045, z+.045)
            face(iron, .19, 3.85, 3.94, z-1.44, z+1.44)
            if door:
                for dz in (-.22, .22):
                    face(steel, .25, 1.86, 2.32, z+dz-.04, z+dz+.04)
            else:
                face(trim, .26, 1.71, 1.82, z-1.63, z+1.63)

    # Two pitched wings around a raised, glazed port lookout.
    for a, b in [(-24.7, -8), (0, 16.7)]:
        for x in (8.3, 19.7):
            beam(roof, (x, 5.5, (a+b)/2), (14, 7.22, (a+b)/2), b-a, .24, True)
            for i in range(22):
                z = a + (b-a)*i/21
                beam(steel, (x, 5.63, z), (14, 7.35, z), .045, .055, True)
        end = -24 if a < -8 else 16
        for i in range(10):
            h = 5.54 + .16*i
            box(trim, 9+.5*i, 19-.5*i, h-.08, h+.09, end-.08, end+.08)
        for x in (10.9, 14, 17.1):
            box(glass, x-1.12, x+1.12, 1.91, 4.47, end-.12, end+.12)
            box(trim, x-1.24, x+1.24, 1.75, 1.92, end-.18, end+.18)
            box(steel, x-.045, x+.045, 1.9, 4.5, end-.15, end+.15)
    box(brick, 8.8, 19.2, 5.24, 7.4, -8, 0)
    box(trim, 8.54, 19.46, 7.3, 7.54, -8.2, .2)
    box(glass, 8.8, 19.2, 7.54, 9.28, -8, 0)
    for x in (8.74, 19.26):
        for z in range(-8, 1):
            box(iron, x-.09, x+.09, 7.5, 9.35, z-.055, z+.055)
    for z in (-8, 0):
        for x in range(9, 20):
            box(steel, x-.06, x+.06, 7.5, 9.35, z-.12, z+.12)
    box(roof, 8.1, 19.9, 9.25, 9.6, -8.65, .65)

    # Cantilever storm roof. Keep supports behind the walking strip.
    box(roof, 2.64, 9.05, 4.42, 4.64, -27.5, 19.5)
    box(trim, 2.61, 2.73, 4.33, 4.7, -27.5, 19.5)
    for z in range(-26, 19, 4):
        box(steel, 6.22, 6.46, .96, 4.42, z-.12, z+.12)
        beam(steel, (6.34, 3.02, z), (3.33, 4.34, z), .15, .17, True)
        box(steel, 2.72, 8.98, 4.24, 4.42, z-.09, z+.09)
        box(lamp, 4.25, 4.5, 4.35, 4.43, z+.9, z+2.6)
    for z in (-181, -151, -121, -91, -61, -31, 24):
        add_slatted_bench(iron, 5.9, z, 180)
        box(iron, 6, 6.14, .96, 4.79, z-2.4, z-2.26)
        box(iron, 4.95, 6.15, 4.65, 4.82, z-2.48, z-2.18)
        box(lamp, 5, 5.62, 4.56, 4.65, z-2.45, z-2.21)
    for z in (-164, -103, -46, 12):
        for dz in (-1.64, 1.64):
            box(iron, 5.51, 5.65, .96, 3.72, z+dz-.06, z+dz+.06)
        box(iron, 5.5, 5.66, 3.65, 3.79, z-1.77, z+1.77)
        add_platform_hanging_sign(sign, uv, iron, 5.58, 3.09, z, 3, .76, 3.7)
    for key, mesh in zip(keys, meshes):
        name = "harbour_plinth" if mesh is stone else "platform_furniture" if mesh is iron else key
        finish_bm_mesh(name, mesh, mats[key], root, **({"uv_mode": "keep"} if mesh is sign else {"uv_scale": 1.0}))
    create_tier2_sockets(root, arch, 4.42)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
