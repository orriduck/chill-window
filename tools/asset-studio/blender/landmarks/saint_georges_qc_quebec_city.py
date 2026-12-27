"""Québec Central and the St Lawrence crossing. Local +Z follows the railway."""
from pathlib import Path
import sys
import math

import bmesh

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from station_common import (add_beam_between as beam, add_mansard_roof as hip,
                            add_quad_box as box, export_glb, finish_bm_mesh,
                            make_group, make_pbr_material, reset_scene)
from jackman_me_saint_georges_qc_landmarks import (
    add_cylinder, add_icebreaker_pier, apply_metric_box_uv, add_warren_truss_span,
)

MATERIALS = {
    "pont_graphite": ("#3e474b", .66), "sillery_sandstone": ("#b9aea1", 0),
    "levis_pier": ("#a6a396", 0), "cap_diamant": ("#776d65", 0),
    "vert_de_gris": ("#588c83", .42), "palais_ochre": ("#9a674a", 0),
    "beauce_whitewash": ("#b2b09f", 0), "quay_timber": ("#77553c", 0),
    "recess": ("#263940", .18), "ochre": ("#dab370", .2),
}


def pont(m):
    """987 m overall. The 549 m clear span carries a 195 m suspended truss.
    Each tower supports the cantilever at a main pier, with the short
    approach girders outside the anchor arms. No duplicate rail or bed.
    """
    steel, rock, concrete = m["pont_graphite"], m["cap_diamant"], m["levis_pier"]
    left, right = -14.6, 12.2
    # Chord control sections (longitudinal distance, lower and upper heights).
    sections = [(0,-3,26), (97.5,-3,15), (127,-4,17), (186,-8,26),
                (245,-15,52), (274.5,-19,70), (305,-15,52),
                (366,-8,26), (427,-3,10)]
    stations = []
    for (a,lo,hi),(b,l,h) in zip(sections,sections[1:]):
        n = round((b-a)/15)
        for j in range(n):
            t = j/n
            stations.append((a+(b-a)*t,lo+(l-lo)*t,hi+(h-hi)*t))
    stations.append(sections[-1])
    stations = [(-z,l,h) for z,l,h in stations[:0:-1]] + stations
    for i,(z,lo,hi) in enumerate(stations):
        w = 1.8 if abs(z)==274.5 else .64
        for x in (left,right):
            box(steel,x-w/2,x+w/2,lo,hi,z-w/2,z+w/2)
            for y in (lo,hi):
                box(steel,x-.61,x+.61,y-.95,y+.95,z-1.3,z+1.3)
        beam(steel,(left,hi,z),(right,hi,z),.58,.62)
        box(steel,left,right,-2.25,-1.18,z-.46,z+.46)
        if i == 0:
            continue
        a,l,h = stations[i-1]
        for x in (left,right):
            for y,v in ((l,lo),(h,hi)):
                beam(steel,(x,y,a),(x,v,z),1.15,1.22)
            # Double diagonal lattice, subdivided at the high main frames.
            mid = (x,(h+hi+l+lo)/4,(a+z)/2)
            for p in [(x,l,a),(x,lo,z),(x,h,a),(x,hi,z)]:
                beam(steel,p,mid,.46,.49)
            if hi-lo>30:
                for p in [(x,(l+h)/2,a),(x,(lo+hi)/2,z)]:
                    beam(steel,p,mid,.36,.39)
        for x,y in [(left,right),(right,left)]:
            beam(steel,(x,h,a),(y,hi,z),.30,.32)
            beam(steel,(x,l,a),(y,lo,z),.35,.36)
    for s in (-1,1):
        for z,bottom,top,r in [(274.5,-70,-19,7),(427,-64,-3,4),(492,-65,-3,5)]:
            add_icebreaker_pier(rock,s*z,left-1,right+1,top,bottom,half_z=r)
            box(concrete,left-2,right+2,top-1.65,top+.3,s*z-r-1,s*z+r+1)
        a,b=sorted((427*s,493.5*s))
        for x in (left,-7,3,right):
            box(steel,x-.5,x+.5,-4,-.85,a,b)
    for i in range(47):
        z = -493.5+i*21
        box(concrete,left,right,-1.19,-.72,z,z+21)
        # Roadway alongside the railway, separated by a riveted barrier.
        box(m["recess"],3,right-.4,-.71,-.36,z,z+21)
        for x in (2.9,right-.4,left+.4):
            box(steel,x-.09,x+.09,.62,.78,z,z+21)
            for j in range(7):
                box(steel,x-.085,x+.085,-.74,.68,z+j*3,z+j*3+.13)
        for x in (6.5,10.1):
            for j in range(3):
                box(m["ochre"],x-.06,x+.06,-.36,-.34,z+j*7,z+j*7+3)


def river_bridge(m, span, bays):
    metal = m["pont_graphite"]
    for i in range(bays):
        z = -span/2+i*span/bays
        add_warren_truss_span(metal,z,z+span/bays,-7.3,3.1,-1,9.2,8)
        box(metal,-7.3,3.1,-1.7,-.8,z,z+span/bays)
    for i in range(bays+1):
        add_icebreaker_pier(m["sillery_sandstone"],-span/2+i*span/bays,-7.7,3.5,-1.2,-48,half_z=2.6)


def block(m, wall, cx, cz, width, depth, height, floors):
    a,b=cx-width/2,cx+width/2
    c,d=cz-depth/2,cz+depth/2
    box(m["sillery_sandstone"],a-.2,b+.2,-7,1.5,c-.2,d+.2)
    box(m[wall],a,b,1.5,height,c,d)
    hip(m["vert_de_gris"],a-.55,b+.55,c-.55,d+.55,height,height+depth*.4,width*.24,depth*.35)
    for j in range(floors):
        y=2+j*(height-2)/floors
        for k in range(int(width/3.2)):
            x=a+2+k*3.2
            for z in (c,d):
                box(m["recess"],x-.62,x+.62,y,y+1.84,z-.09,z+.09)
                box(m["sillery_sandstone"],x-.78,x+.78,y-.18,y,z-.15,z+.15)
        for z in range(round(c+2),round(d-1),4):
            for x in (a,b):
                box(m["recess"],x-.1,x+.1,y,y+1.84,z-.7,z+.7)


def frontenac(m):
    block(m,"palais_ochre",0,0,96,26,28,7)
    block(m,"palais_ochre",-35,25,24,45,32,8)
    block(m,"palais_ochre",35,25,24,45,32,8)
    block(m,"palais_ochre",0,7,33,29,61,15)
    for x,z,y,r in [(-46,-12,32,4.8),(46,-12,32,4.8),(-16,-7,62,3),(16,-7,62,3),(-46,47,35,5),(46,47,35,5)]:
        add_cylinder(m["palais_ochre"],x,-5,z,r,r,y+5,segs=16)
        add_cylinder(m["vert_de_gris"],x,y,z,r+.65,.14,14,segs=16)
        for i in range(2,y-1,4):
            add_cylinder(m["sillery_sandstone"],x,i,z,r+.1,r+.1,.25,segs=16)


def silos(m):
    for i in range(15):
        for j in range(3):
            add_cylinder(m["levis_pier"],(i-7)*7,-6,(j-1)*7,3.48,3.48,41,segs=16)
    box(m["levis_pier"],-53,53,35,38,-11,11)
    box(m["beauce_whitewash"],-52,52,38,43,-3,3)
    box(m["levis_pier"],-60,-43,-5,55,-12,12)
    for x in range(-58,-45,3):
        box(m["recess"],x,x+1,43,49,12,12.2)
    for x in range(-60,55,4):
        box(m["quay_timber"],x,x+1.8,-9,2,13,16)


def depot(m):
    block(m,"sillery_sandstone",0,0,38,12,8.2,2)
    block(m,"beauce_whitewash",0,-5,9,5,11.2,2)
    box(m["vert_de_gris"],-20,20,4.3,4.63,-10,-5)
    for x in range(-18,19,4):
        box(m["quay_timber"],x-.15,x+.15,-1,4.3,-9.4,-9.1)
        beam(m["quay_timber"],(x,3,-9.3),(x,4.3,-7),.16,.16)


def chateau(m):
    block(m,"palais_ochre",0,0,27,15,12,3)
    for x in (-12,12):
        add_cylinder(m["sillery_sandstone"],x,-4,-7,2.7,2.7,18,segs=8)
        add_cylinder(m["vert_de_gris"],x,14,-7,3,.1,7,segs=8)


def main(folder):
    for name,draw in [
        ("pont-de-quebec",pont), ("beauce-chaudiere",lambda m: river_bridge(m,157,3)),
        ("levis-chaudiere",lambda m: river_bridge(m,233,4)),
        ("saint-charles",lambda m: river_bridge(m,148,3)),
        ("vallee-jonction",depot), ("chateau-beauce",chateau),
        ("chateau-frontenac",frontenac), ("bassin-louise-silos",silos),
    ]:
        reset_scene()
        root = make_group(name)
        meshes = {key:bmesh.new() for key in MATERIALS}
        draw(meshes)
        for key,bm in meshes.items():
            if not bm.verts:
                bm.free()
                continue
            color,metal = MATERIALS[key]
            mat = make_pbr_material(key,color,roughness=.62 if metal else .83,metallic=metal)
            apply_metric_box_uv(bm,.25)
            finish_bm_mesh(key,bm,mat,root,uv_mode="keep")
        export_glb(str(folder / (name+".raw.glb")),merge_by_material=False)


if __name__ == "__main__":
    main(Path(sys.argv[sys.argv.index("--")+1]))
