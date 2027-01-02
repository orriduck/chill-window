"""Menihek boarding adaptation. No mapped station hall; shelters are estimates."""
import json
from pathlib import Path
import sys

import bmesh
import bpy

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck,
                            add_platform_hanging_sign, add_quad_box as box,
                            add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("Menihek")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/menihek.arch.json").read_text())
    mats = get_station_materials()
    keys = ("asphalt_platform", "concrete_arch", "safety_tactile", "steel_painted",
            "steel_brushed", "iron_dark", "glass_ribbed", "lamp_glow", "sign_board")
    meshes = [bmesh.new() for _ in keys]
    asphalt, concrete, tactile, steel, roof, iron, glass, lamp, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(asphalt, concrete, tactile, p["leftMin"], p["leftMax"],
                      p["alongMin"], p["alongMax"], ("neg", "pos"))
    # Compact wind shelters leave the lake view open. No invented depot.
    for centre in (-245, -105):
        for x in (-6.55, -2.21):
            for z in (centre-3.6, centre+3.6):
                box(concrete,x-.2,x+.2,-1.6,1.1,z-.2,z+.2)
                box(steel,x-.065,x+.065,1.0,3.8,z-.065,z+.065)
        for z in (centre-3.6, centre+3.6):
            box(steel,-6.55,-2.21,1.3,1.4,z-.055,z+.055)
            box(steel,-6.55,-2.21,3.52,3.62,z-.055,z+.055)
            # Wind panels with a dark kick plate and open sightline over
            # the top. Place the name board above the eye-level glazing.
            box(iron,-6.45,-2.31,1.4,1.68,z-.04,z+.04)
            for x in (-5.76,-4.38,-3.0):
                box(glass,x-.64,x+.64,1.68,2.53,z-.022,z+.022)
                box(steel,x-.69,x+.69,2.53,2.6,z-.04,z+.04)
                box(iron,x-.69,x-.64,1.68,2.6,z-.045,z+.045)
        box(iron,-6.54,-6.50,1.42,1.68,centre-3.55,centre+3.55)
        for offset in (-2.64,-.88,.88,2.64):
            box(glass,-6.54,-6.50,1.68,2.53,centre+offset-.84,centre+offset+.84)
            box(steel,-6.58,-6.46,1.68,3.52,centre+offset-.88,centre+offset-.84)
        box(steel,-6.58,-6.46,2.53,2.61,centre-3.55,centre+3.55)
        box(steel,-6.59,-6.45,1.3,1.4,centre-3.6,centre+3.6)
        for z in (centre-3.8,centre+3.8):
            beam(roof,(-6.9,3.81,z),(-4.38,4.25,z),.16,.2,True)
            beam(roof,(-4.38,4.25,z),(-1.9,3.81,z),.16,.2,True)
        for i in range(38):
            z=centre-3.8+i*.2
            beam(roof,(-6.9,3.81,z),(-4.38,4.25,z),.22,.09,True)
            beam(roof,(-4.38,4.25,z),(-1.9,3.81,z),.22,.09,True)
        box(lamp,-4.8,-3.95,3.7,3.78,centre-.14,centre+.14)
        add_platform_hanging_sign(sign,uv,iron,-4.38,3.13,centre,2.5,.56,3.77)
    benches=bmesh.new()
    for z in (-259,-241,-121,-101,-42,18):
        add_slatted_bench(benches,-5.7,z,0)
    finish_bm_mesh("halt_benches",benches,mats["iron_dark"],root,uv_scale=1.0)
    for key,mesh in zip(keys,meshes):
        label = "platform_plinth" if key == "concrete_arch" else key
        finish_bm_mesh(label,mesh,mats[key],root,**({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root,arch,3.8)
    # A halt has one island. Keep every pool socket on it, including the
    # fourth traveler that the shared regional helper puts on a second island.
    for i,z in enumerate((-108,-114,-242,-248)):
        bpy.data.objects[f"socket_traveler_{i}"].location=(-4.5,.96,z)
    for i,z in enumerate((-105,-245)):
        bpy.data.objects[f"socket_canopy_light_{i}"].location=(-4.38,3.55,z)
    for i,z in enumerate((-105,-245,-42)):
        bpy.data.objects[f"socket_sign_{i}"].location=(-4.38,3.13,z)
    export_glb(out,merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--")+1])
