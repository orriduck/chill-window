"""One side of a 2.20 m sleeping bay, local Y measured from the lower floor."""
import math
import os

from foundry_common import (add_box, add_cylinder, add_loft, add_tube, export_glb,
                            get_foundry_materials, make_group, make_socket, reset_scene)


def bedding(parent, m, x, y, width, folded):
    """Rounded pillow with a swollen centre, piped mattress and folded duvet."""
    linen = m["theme_curtain"]
    add_box("mattress", (width, .12, 2.035), (x, y-.06, 0), material=m["theme_upholstery_primary"], parent=parent, bevel=.046)
    add_box("sheet", (width-.012, .028, 2.015), (x, y+.008, 0), material=linen, parent=parent, bevel=.013)
    rings = []
    for dz, w, h in [(-.18, .23, .008), (-.14, .27, .043), (0, .28, .07), (.14, .27, .045), (.18, .23, .008)]:
        rings.append([(x+w*math.cos(a), y+.087+h*math.sin(a), -.767+dz)
                      for a in (i*math.pi/10 for i in range(20))])
    add_loft("pillow", rings, material=linen, parent=parent, u_scale=1.2, v_scale=.36)
    length = .43 if folded else 1.21
    for i in range(2):
        add_box("duvet", (width-.06, .058, length-.04*i), (x, y+.05+.047*i, .82-length/2),
                material=linen, parent=parent, bevel=.026)
    if folded:
        for i in range(14):
            add_box("yukata_stripe", (.012, .004, .264), (x-.18+i*.027, y+.13, .57),
                    material=m["theme_headrest_accent"], parent=parent, bevel=0)


def service_shelf(parent, m, y, wood):
    # At the foot of the bed, clear of the door and the window.
    add_box("ledge", (.79, .04, .323), (.91, y-.02, .902), material=wood, parent=parent, bevel=.019)
    for name, x, scale in (("tea_service", 1.105, .55), ("journal", .716, .77),
                           ("lantern", 1.18, .52), ("speaker", .79, .52),
                           ("fern", .69, .54), ("laptop", 1.04, .62)):
        make_socket("socket_"+name, (x, y, .906), scale=scale, parent=parent,
                    extras={"hostSurface": "ledge", "surfaceBounds": [.515, 1.305, .74, 1.064, y]})


def single_room(root, m):
    wood, metal = m["theme_wood"], m["theme_brass"]
    for tier, base in enumerate((0, 1.77)):
        room = make_group("room_"+str(tier), (0, base, 0), root)
        for z in (-1.083, 1.083):
            add_box("bulkhead", (.99, 1.67, .033), (.873, .835, z), material=wood, parent=room)
        # The sliding panel runs in a pocket on the aisle face.
        for z in (-.718, .718):
            add_box("partition", (.058, 1.675, .758), (.397, .838, z), material=wood, parent=room)
        door = make_group("comp_door_"+str(tier), parent=room)
        add_box("slider", (.038, 1.625, .71), (.355, .819, 0), material=wood, parent=door)
        for z in (-.34, .34):
            add_box("seal", (.049, 1.61, .016), (.355, .812, z), material=m["ext_rubber"], parent=door)
        for x in (.313, .403):
            add_tube("pull", [(.355, .78, -.26), (x, .8, -.26), (x, 1.02, -.26), (.355, 1.04, -.26)],
                     radius=.012, radial_segments=8, material=metal, parent=door)
        add_box("lock", (.036, .17, .09), (.35, .93, -.423), material=m["ext_dark_steel"], parent=room)
        for i in range(3):
            for j in range(3):
                add_box("key", (.01, .012, .012), (.328, .899+i*.023, -.446+.023*j), material=metal, parent=room, bevel=.002)
        add_box("plinth", (.758, .236, 2.12), (.962, .118, 0), material=wood, parent=room)
        bedding(room, m, .965, .356, .76, True)
        add_box("bolster", (.746, .388, .044), (.965, .541, -1.033), material=m["theme_upholstery_primary"], parent=room, bevel=.021)
        add_box("switchplate", (.024, .278, .142), (1.346, .824, -.85), material=metal, parent=room)
        for i in range(4):
            add_box("rocker", (.016, .026, .067), (1.326, .742+i*.055, -.85), material=m["ext_rubber"], parent=room)
        for z in (-.84, .84):
            outline = [(.60, 1.664), (.91, 1.637), (1.11, 1.586), (1.265, 1.46), (1.37, 1.26), (1.37, 1.665)]
            add_loft("arch", [[(x, y, z+d) for x, y in outline] for d in (-.212, .212)], material=wood, parent=room)
        add_box("interactive_reading", (.315, .032, .14), (.863, 1.604, -.88), material=m["lamp_shade_warm"], parent=room)
        add_box("sill", (.135, .028, 1.49), (1.29, .485 if tier else .59, 0), material=wood, parent=room)
        if tier == 1:
            service_shelf(room, m, .742, wood)
            make_socket("socket_throw", (.963, .378, 0), parent=room, scale=.57,
                        extras={"hostSurface": "sheet", "surfaceBounds": [.59, 1.34, -1., 1., .378]})
        else:
            add_box("desk", (.78, .039, .30), (.914, .71, .91), material=wood, parent=room, bevel=.017)


def capsule(root, m):
    trim, ivory, metal = m["theme_acoustic_panel"], m["theme_ceiling"], m["theme_brass"]
    # One unbroken aisle. Stanchions run past both tiers and carry the steps.
    add_box("stanchion", (.083, 2.64, .103), (.413, 1.32, -1.041), material=trim, parent=root, bevel=.022)
    add_tube("upright", [(.394, .13, -.93), (.357, .18, -.93), (.357, 2.26, -.93), (.419, 2.32, -.93)],
             radius=.016, radial_segments=10, material=metal, parent=root)
    for y in (.298, .66, 1.02):
        add_box("step", (.155, .048, .24), (.429, y, -.791), material=metal, parent=root, bevel=.016)
        add_box("tread", (.14, .011, .216), (.429, y+.026, -.791), material=m["ext_rubber"], parent=root, bevel=.004)
    for tier, base in enumerate((0, 1.175)):
        pod = make_group("pod_"+str(tier), (0, base, 0), root)
        add_box("tray", (.915, .147, 2.17), (.903, .114, 0), material=ivory, parent=pod, bevel=.034)
        add_box("partition", (.93, 1.173, .048), (.90, .586, -1.072), material=ivory, parent=pod)
        add_box("headpad", (.83, .427, .055), (.929, .56, -1.017), material=trim, parent=pod, bevel=.023)
        add_box("side_pad", (.045, .22, 1.96), (1.335, .385, 0), material=trim, parent=pod)
        bedding(pod, m, .892, .315, .804, False)
        add_box("valance", (.034, .372, .49), (.449, .503, .786), material=m["theme_headrest_accent"], parent=pod, bevel=.016)
        add_tube("safety_rail", [(.44, .32, .029), (.44, .54, .029), (.44, .68, .14),
                                 (.44, .701, .245), (.44, .701, 1.04)], radius=.019, radial_segments=9, material=metal, parent=pod)
        add_tube("grab", [(.57, .793, -1.05), (.57, .96, -.99), (.65, 1.01, -.99), (.94, 1.01, -.99)],
                 radius=.017, radial_segments=9, material=metal, parent=pod)
        add_box("control", (.237, .123, .036), (1.146, .815, -1.029), material=metal, parent=pod)
        for x in (1.078, 1.145, 1.212):
            add_cylinder("switch", .021, .02, (x, .815, -1.006), rot=(math.pi/2, 0, 0), segments=10, material=m["ext_rubber"], parent=pod)
        add_box("interactive_reading", (.265, .04, .059), (1.105, 1.066, -.993), material=m["lamp_shade_warm"], parent=pod)
        add_box("rail", (.04, .034, 2.117), (.397, 1.184, 0), material=metal, parent=pod)
        make_socket("socket_corridor_curtain_"+str(tier), (.397, 1.168, 1.034), parent=pod,
                    extras={"hostSurface": "rail", "spanZ": 2.068, "height": .85})
        if tier == 0:
            service_shelf(pod, m, .654, ivory)
            make_socket("socket_throw", (.89, .441, .05), parent=pod, scale=.54,
                        extras={"hostSurface": "duvet", "surfaceBounds": [.53, 1.25, -.36, .79, .441]})
        else:
            add_box("table", (.79, .037, .32), (.91, .634, .902), material=ivory, parent=pod, bevel=.016)


def build_rooms(out_dir):
    for model, build in (("jr285", single_room), ("crh2e", capsule)):
        reset_scene()
        build(make_group(model + "_bay"), get_foundry_materials())
        export_glb(os.path.join(out_dir, "interior", model + "-bay.glb"))
