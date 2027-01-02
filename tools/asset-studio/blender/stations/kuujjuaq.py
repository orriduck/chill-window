"""Proposed Kuujjuaq stop. Metres in the platform frame, north along +Z."""
import json
from pathlib import Path
import sys

import bmesh
import bpy

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_mondaine_clock,
                            add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb,
                            finish_bm_mesh, get_station_materials, make_group,
                            paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("Kuujjuaq")
    arch = json.loads((BLENDER.parents[2]/"docs/landscape/stations/arch/kuujjuaq.arch.json").read_text())
    materials = get_station_materials()
    keys = ("asphalt_platform", "stone_ashlar", "safety_tactile", "steel_painted",
            "steel_painted", "steel_painted", "steel_brushed", "iron_dark",
            "window_glow", "lamp_glow", "sign_board", "clock_face")
    meshes = [bmesh.new() for _ in keys]
    platform, base, tactile, red, trim, snow, metal, iron, glass, lamp, sign, clock = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    clock_uv = clock.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(platform, base, tactile, p["leftMin"], p["leftMax"],
                      p["alongMin"], p["alongMax"], ("neg",))
    centre = 10.8

    def pitched_roof(half, south, north, eave, ridge):
        # Close each gable under two projecting snow-covered standing seams.
        for z in (south, north):
            triangle = [(centre-half, eave, z), (centre+half, eave, z), (centre, ridge, z)]
            red.faces.new([red.verts.new(v) for v in (triangle if z == north else triangle[::-1])])
        for side in (-1, 1):
            edge = centre + side*(half+.48)
            low = eave - (ridge-eave)*.48/half
            mid = (south+north)/2
            beam(snow, (edge, low+.11, mid), (centre, ridge+.11, mid), north-south+.96, .21, True)
            for z in (south-.48, north+.48):
                beam(trim, (edge, low, z), (centre, ridge, z), .16, .28, True)
            for i in range(north-south+1):
                z = south+i
                beam(metal, (edge, low+.24, z), (centre, ridge+.24, z), .045, .06, True)
            box(iron, edge-.07, edge+.07, low-.08, low+.09, south-.52, north+.52)
        box(metal, centre-.11, centre+.11, ridge+.15, ridge+.31, south-.54, north+.54)

    def opening(x, z, front=False, door=False, roadside=False):
        # Local U runs along the facade, depth runs out towards the platform.
        def layer(mat, u0, u1, y0, y1, d):
            if front:
                box(mat, x+u0, x+u1, y0, y1, z-d, z-.04)
            elif roadside:
                box(mat, x+.04, x+d, y0, y1, z+u0, z+u1)
            else:
                box(mat, x-d, x-.04, y0, y1, z+u0, z+u1)
        bottom = .96 if door else 1.69
        layer(iron, -.94, .94, bottom, 3.47, .10)
        layer(glass, -.8, .8, 1.73, 3.32, .12)
        for u in (-.87, .87):
            layer(trim, u-.065, u+.065, bottom, 3.5, .18)
        layer(trim, -1.04, 1.04, 3.4, 3.54, .23)
        layer(trim, -.98, .98, bottom, bottom+.1, .21)
        layer(iron, -.8, .8, 2.89, 2.95, .16)
        layer(iron, -.045, .045, bottom, 3.38, .17)
        if door:
            for u in (-.14, .14):
                layer(metal, u-.025, u+.025, 1.81, 2.26, .25)

    # The road and the platform have different grades. Carry both pieces of
    # the foundation below the snow, including the landing under the doors.
    for half, south, north, eave, ridge in ((3.6, -13, 12, 5.2, 7.6), (1.4, -16, -13, 3.87, 4.52)):
        a, b = centre-half, centre+half
        box(base, a-.06, b+.06, arch["headhouse"]["plinthDepthM"], .96, south-.1, north+.1)
        box(metal, a-.09, b+.09, .9, 1.01, south-.12, north+.12)
        box(red, a, b, .96, eave, south, north)
        for x in (a, b):
            for z in (south, north):
                box(trim, x-.085, x+.085, .98, eave, z-.085, z+.085)
            for i in range(1, 4*(north-south)):
                z = south+i*.25
                box(red, x-.055, x+.055, 1, eave, z-.02, z+.02)
        for i in range(1, int(half*8)):
            x = a+i*.25
            top = ridge-abs(x-centre)*(ridge-eave)/half
            box(red, x-.023, x+.023, 1, top, south-.055, south)
        pitched_roof(half, south, north, eave, ridge)

    for x in (8.38, 13.22):
        opening(x, -13, True)
    opening(centre, -16, True, True)
    opening(9.4, -14.5)
    add_platform_hanging_sign(sign, uv, iron, centre, 5.19, -13.17, 3.85, .74, 5.56, facing="z")
    add_mondaine_clock(clock, clock_uv, iron, centre, 6.39, -13.16, .53, 7.25)
    for z in range(-11, 11, 3):
        opening(7.2, z, door=z in (-5, 7))
        opening(14.4, z, roadside=True)
    for z in (-9, 6):
        box(iron, 11.82, 12.36, 6.15, 8.24, z-.27, z+.27)
        box(metal, 11.71, 12.47, 8.19, 8.31, z-.38, z+.38)
        box(iron, 11.95, 12.23, 8.31, 8.51, z-.14, z+.14)
        box(metal, 11.8, 12.38, 8.51, 8.58, z-.29, z+.29)

    # Paired handrails follow the stairs off the storm porch.
    # A low paved landing connects the last tread to the gravel loop.
    box(platform, 9.36, 16.8, -.72, -.34, -22.64, -19.84)
    box(base, 9.34, 12.26, -4, .96, -17.5, -16)
    for i in range(1, 8):
        z = -17.5-i*.34
        box(base, 9.4, 12.2, -4, .96-i*.17, z, z+.34)
    for x in (9.52, 12.08):
        for z, y in ((-16, 1.9), (-17.5, 1.9), (-19.88, .71)):
            box(metal, x-.04, x+.04, y-1.12, y, z-.04, z+.04)
        for dy in (0, -.44):
            beam(metal, (x, 1.9+dy, -16), (x, 1.9+dy, -17.5), .07, .07, True)
            beam(metal, (x, 1.9+dy, -17.5), (x, .71+dy, -19.88), .07, .07, True)
    for x in (9.68, 11.92):
        box(iron, x-.13, x+.13, 3.53, 3.74, -16.32, -16)
        box(lamp, x-.09, x+.09, 3.45, 3.55, -16.28, -16.1)

    # Continuous sloping gallery with knee braces, and two smaller windbreaks.
    for start, end in ((-16, 16), (-84, -72), (-164, -152)):
        mid = (start+end)/2
        beam(snow, (3, 4.12, mid), (7.26, 4.8, mid), end-start+.8, .19, True)
        box(red, 3.04, 3.27, 3.8, 4.11, start-.4, end+.4)
        for z in range(start, end+1, 4):
            beam(trim, (3.03, 3.92, z), (7.23, 4.6, z), .18, .24, True)
            for x in (3.5, 6.88):
                top = 3.93+(x-3)*.16
                box(base, x-.16, x+.16, .96, 1.26, z-.16, z+.16)
                box(red, x-.095, x+.095, 1.26, top, z-.095, z+.095)
                for side in (-1, 1):
                    if start <= z+side <= end:
                        beam(red, (x, top-.9, z), (x, top, z+side), .135, .135, True)
            if z < end:
                box(lamp, 4.86, 5.04, 4.19, 4.35, z+1.2, z+2.8)
        if start < -20:
            box(red, 6.83, 6.98, .96, 2.06, start, end)
            for z in range(start+1, end, 2):
                box(trim, 6.84, 6.96, 2, 4.51, z-.04, z+.04)
        add_platform_hanging_sign(sign, uv, iron, 3.55, 3.22, start+2, 2.8, .61, 3.98)
        for z in (start+2, end-2):
            add_slatted_bench(iron, 6.14, z, 180)
    for z in (-198, -178, -140, -116, -94, -58, -35, -22, 25):
        box(iron, 5.95, 6.05, .96, 5.42, z-.05, z+.05)
        box(iron, 4.66, 6.06, 5.33, 5.47, z-.13, z+.13)
        box(lamp, 4.74, 5.48, 5.24, 5.33, z-.11, z+.11)
    paint_bmesh_color(red, (.42, .046, .026, 1))
    paint_bmesh_color(trim, (.91, .82, .64, 1))
    paint_bmesh_color(snow, (.74, .81, .88, 1))
    for i, (key, mesh) in enumerate(zip(keys, meshes)):
        name = "hall_plinth" if mesh is base else "bench_and_posts" if mesh is iron else f"{key}_{i}"
        finish_bm_mesh(name, mesh, materials[key], root,
                       **({"uv_mode": "keep"} if mesh in (sign, clock) else {"uv_scale": 1.0}))
    create_tier2_sockets(root, arch, 4.2)
    # Only the village side has a platform. Keep all four passengers on it,
    # clear of the canopy feet and the storm porch.
    for i, (x, z) in enumerate(((4.2, -17.2), (4.45, -5), (3.05, 12.8), (5.15, -77))):
        bpy.data.objects[f"socket_traveler_{i}"].location = (x, .96, z)
    for i, z in enumerate((-14, -82, -162)):
        bpy.data.objects[f"socket_sign_{i}"].location = (3.55, 3.22, z)
    for i, z in enumerate((-10, 10)):
        bpy.data.objects[f"socket_canopy_light_{i}"].location = (4.95, 3.84, z)
    bpy.data.objects["socket_clock_0"].location = (centre, 6.39, -13.16)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--")+1])
