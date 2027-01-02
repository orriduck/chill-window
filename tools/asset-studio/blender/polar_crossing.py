"""Issue 611. Metres, Z up, approach from -Y. See docs/landscape/polar-crossing-kit.md."""

import sys
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

snow, shell, zinc, steel = "fff9e9", "dfe5e3", "abbabd", "526579"
night, petrol, jade, glass = "112435", "115361", "10b6af", "1a4459"
orange, red, gold, asphalt = "fc632e", "e63729", "ffb726", "354350"
warm, ice = "ffb854", "c4faff"
verts, faces, colors, finishes = [], [], [], []


def rgb(hex_color):
    return tuple((v / 255) ** 2.2 for v in bytes.fromhex(hex_color))


def material(name, roughness, metal, emit=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Tint"
    tree.links.new(color.outputs[0], shader.inputs["Base Color"])
    if name == "Curtain":
        shader.inputs["Alpha"].default_value = 0.31
    if emit:
        # The two lamp families use constant emission (portable glTF emissiveFactor).
        shader.inputs["Emission Color"].default_value = (
            *rgb({"Go": "50ff95", "Stop": "ff3636", "Amber": warm}.get(name, ice)),
            1,
        )
        shader.inputs["Emission Strength"].default_value = emit
    return mat


def face(points, color, finish="Paint"):
    faces.append(range(len(verts), len(verts) + len(points)))
    verts.extend(points)
    colors.append(rgb(color) if isinstance(color, str) else color)
    finishes.append(finish)


def flush(name, pivot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(v) - Vector(pivot) for v in verts], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = pivot
    # Finish each surface before batching. Keep the two flags as single coloured meshes.
    for i, (finish, color) in enumerate(zip(finishes, colors)):
        if finish != "Paint":
            continue
        if name.endswith("Flag"):
            finishes[i] = "Weave"
        elif color == rgb(asphalt):
            finishes[i] = "Roadbed"
        elif color in (rgb(oak), rgb("766453")):
            finishes[i] = "Larch"
        elif name in ("BorderPlatforms", "QuayPaving"):
            finishes[i] = "Paving"
        elif name in ("MarinePiers", "IceCollars", "IceDeflector", "PortalVault", "DescendingRamp") and color in (
            rgb(zinc), rgb(shell), rgb("7e9097"), rgb(night)
        ):
            finishes[i] = "Formwork"
        elif name == "ArmoredSkirt" and color in (rgb(zinc), rgb(shell), rgb(steel)):
            finishes[i] = "Formwork"
        elif name == "SegmentalLining":
            finishes[i] = "Alloy"
    slots = sorted(set(finishes))
    for slot in slots:
        mesh.materials.append(bpy.data.materials[slot])
    tint = mesh.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="CORNER")
    uv = mesh.uv_layers.new(name="Metres")
    for poly, color, finish in zip(mesh.polygons, colors, finishes):
        poly.material_index = slots.index(finish)
        drop = max(range(3), key=lambda i: abs(poly.normal[i]))
        a, b = ((1, 2), (0, 2), (0, 1))[drop]
        for k in poly.loop_indices:
            x, y, z = verts[mesh.loops[k].vertex_index]
            if name in ("QuayPaving", "DescendingRamp", "ArmoredSkirt", "PortalVault", "RampRails", "PatrolPath"):
                y *= LONGITUDINAL
            if name in ("SegmentalLining", "RecessedLED", "NeutralSeam"):
                x *= 1.25
            tone = 1
            if name in ("MarinePiers", "IceCollars", "IceDeflector", "ArmoredSkirt"):
                tone = min(1, max(0.27, 0.32 + z * 0.17))
            tint.data[k].color = (*(c * tone for c in color), 1)
            if name in ("IceCollars", "MarinePiers") and finish == "Formwork" and abs(poly.normal.z) < 0.9:
                # Unroll around each shaft. Keep the wrap on one edge of the polygon.
                cx = 4.52 if poly.center.x > 0 else -4.52
                mid = atan2(poly.center.y, poly.center.x - cx) / tau
                angle = atan2(y, x - cx) / tau
                repeats = 5 if name == "IceCollars" else 3
                phase = 1 if cx < 0 else 0
                uv.data[k].uv = ((angle + round(mid - angle)) * repeats * 4 + phase, z)
            elif finish == "Ceramic":
                # Each tessera has a recessed matte joint and a rolled glaze edge,
                # including the half-pitch pieces in the two emblems.
                uv.data[k].uv = ((0, 1), (0, 0), (1, 0), (1, 1))[k - poly.loop_start]
            else:
                point = x, y, z
                uv.data[k].uv = (point[a], point[b])
    for values in (verts, faces, colors, finishes):
        values.clear()
    return obj


def loft(a, b, color, finish="Paint"):
    """Corresponding convex loops, wound around the direction of travel."""
    face(a[::-1], color, finish)
    face(b, color, finish)
    for i in range(len(a)):
        face([a[i - 1], a[i], b[i], b[i - 1]], color, finish)


def slab(x, y, z, w, d, h, color, bevel=0, finish="Paint"):
    loop = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(5 if bevel else 1):
            t = (i + j / 4) * pi / 2
            loop.append(
                (x + sx * (w / 2 - bevel) + bevel * cos(t), y + sy * (d / 2 - bevel) + bevel * sin(t))
            )
    loft(*[[(u, v, z + dz) for u, v in loop] for dz in (-h / 2, h / 2)], color, finish)


def rod(a, b, radius, color, n=10, tip=None, finish="Paint"):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    loop = [cos(tau * i / n) * u + sin(tau * i / n) * v for i in range(n)]
    loft([a + radius * p for p in loop], [b + (tip or radius) * p for p in loop], color, finish)


def post(x, y, a, b, r, color, *args, **kwargs):
    rod((x, y, a), (x, y, b), r, color, *args, **kwargs)


def text(label, x, y, z, width, height, color, side=False, reverse=False):
    font = bpy.data.curves.new("Cut letters", "FONT")
    font.body, font.align_x, font.align_y = label, "CENTER", "CENTER"
    font.resolution_u = 6
    obj = bpy.data.objects.new("Stencil", font)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    for poly in mesh.polygons:
        points = []
        for i in poly.vertices:
            v = mesh.vertices[i].co
            dx, dz = (-1 if reverse else 1) * v.x * width / obj.dimensions.x, v.y * height / obj.dimensions.y
            points.append((x, y + dx, z + dz) if side else (x + dx, y, z + dz))
        face(points, color)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(font)


# Davis Strait pilot. The hoist is on the left on approach along +Y.
flag_red, white = "ee0024", "ffffff"
# Right half of an eleven-point leaf in a 32-unit white square, tip first.
leaf_edge = [
    (0, 1.5),
    (2.65, 6.6),
    (5.5, 5.15),
    (4.1, 13.3),
    (8.1, 9.3),
    (8.8, 11.7),
    (14, 10.7),
    (12.6, 15.5),
    (15.1, 16.6),
    (8.0, 22.4),
    (8.7, 24.9),
    (0.58, 23.7),
    (0.89, 30.6),
]
maple = leaf_edge + [(-x, y) for x, y in leaf_edge[:0:-1]]


def inside_motif(motif, u, v):
    inside = False
    for i, (a, b) in enumerate(motif):
        c, d = motif[i - 1]
        if (b > v) != (d > v) and u < a + (c - a) * (v - b) / (d - b):
            inside = not inside
    return inside


def ensign(y, canada):
    from mathutils.geometry import delaunay_2d_cdt

    x = -65.5
    post(y, x, 0.96, 1.14, 0.16, night)
    post(y, x, 1.14, 7.32, 0.064, zinc, 12, 0.035)
    post(y, x, 7.32, 7.42, 0.065, gold)
    width = 3.2 if canada else 2.4
    height = width / (2 if canada else 1.5)

    def cloth(u, v):
        return (
            y + u * width,
            x + 0.105 * sin(9 * u) + 0.035 * sin(14 * u + 2 * v),
            7.2 - v * height - 0.12 * u + 0.055 * sin(5 * u),
        )

    # Triangulate the cloth and its motif together so the reverse face cannot float.
    points = []
    edges = []

    def line(a, b):
        edges.append((len(points), len(points) + 1))
        points.extend((Vector(a), Vector(b)))

    for i in range(17):
        line((i / 16, 0), (i / 16, 1))
    for j in (0, 0.5, 1):
        line((0, j), (1, j))
    motif = (
        [(0.5 + u / 64, v / 32) for u, v in maple]
        if canada
        else [((7 + 4 * cos(tau * i / 48)) / 18, 0.5 + sin(tau * i / 48) / 3) for i in range(48)]
    )
    for i, q in enumerate(motif):
        line(motif[i - 1], q)
    nodes, _, triangles, *_ = delaunay_2d_cdt(points, edges, [], 0, 0.0013)
    for triangle in triangles:
        u, v = sum((nodes[i] for i in triangle), Vector((0, 0))) / 3
        inside = inside_motif(motif, u, v)
        coloured = (u < 0.25 or u > 0.75 or inside) if canada else ((v > 0.5) != inside)
        face([cloth(*nodes[i]) for i in triangle], flag_red if coloured else white)
    flush("CanadaFlag" if canada else "GreenlandFlag")


# The customs concourse serves both directions. Rail top is Z=0.
navy, enamel, oak, graphite = "132944", "243846", "c99862", "303c46"


def checkpoint():
    rng = Random(953)
    for side in (-1, 1):
        # 204 m platforms extend beyond the glazed inspection halls.
        slab(side * 8.2, 0, 0.17, 8.4, 204, 1.46, "58626b")
        slab(side * 8.2, 0, 0.91, 8.46, 204, 0.10, "999d9c")
        slab(side * 4.1, 0, 0.968, 0.24, 204, 0.02, "f7f4e7")
        slab(side * 4.72, 0, 0.971, 0.12, 204, 0.022, gold)
        slab(side * 4.03, 0, 0.69, 0.18, 204, 0.13, graphite)
        for y in range(-101, 102, 2):
            slab(side * 4.43, y, 0.97, 0.33, 1.977, 0.018, rng.choice(["d9d6bd", "c3c3b4", "d2cab7"]))
            slab(side * 4.07, y, 0.3, 0.12, 1.985, 0.61, rng.choice(["909697", "818885", "818886"]))
            if y % 8 == 1:
                slab(side * 3.99, y, 0.53, 0.053, 0.54, 0.12, warm, finish="Amber")
        for y in range(-100, 100, 4):
            slab(side * 8.6, y, 0.964, 7.44, 0.024, 0.012, "717984")
            for n in range(4):
                xx = side * (6.05 + 1.9 * n)
                face(
                    [
                        (xx + dx, y + dy, 0.963)
                        for dx, dy in [(-0.94, 0.019), (0.94, 0.019), (0.94, 3.974), (-0.94, 3.974)]
                    ],
                    rng.choice(["a1a19e", "999b9a", "9b9d9b", "939896"]),
                )
        for i in range(4):
            slab(side * (5.1 + i * 1.9), 0, 0.964, 0.025, 204, 0.012, "74818a")
    flush("BorderPlatforms")

    # Independent glazed waiting and inspection wings with modular Arctic corrugated-steel/larch cladding,
    # recessed glazed curtain walls, snow-shed eaves, entry vestibules, stair access, and rooftop snow caps.
    for side in (-1, 1):
        # Deep grounded concrete foundation skirt plunging -2.2 m below rail datum (zero floating edges)
        slab(side * 17.7, 0, -0.58, 10.9, 64.4, 3.24, zinc, finish="Formwork")
        slab(side * 17.7, 0, 1.02, 11.1, 64.6, 0.22, "7e8890", finish="Formwork")
        # Core structural back wall recessed slightly behind modular facade cladding
        slab(side * 22.62, 0, 3.72, 0.28, 64.0, 5.44, "3c4955")
        # Projecting angled snow-shed roof fascia, standing-seam roof deck, and drifted snow cap
        slab(side * 17.6, 0, 6.62, 12.6, 65.4, 0.36, shell)
        slab(side * 17.6, 0, 6.86, 12.3, 64.8, 0.16, graphite, finish="Alloy")
        slab(side * 17.6, 0, 7.04, 11.6, 63.6, 0.24, "e5eef6", finish="Snow")
        slab(side * 23.65, 0, 6.46, 0.42, 65.4, 0.54, "485764", finish="Alloy")
        # Standing-seam metal roof ribs every 4 m
        for y in range(-30, 31, 4):
            slab(side * 17.6, y, 6.96, 12.1, 0.12, 0.14, steel, finish="Alloy")
        # Exterior modular Arctic facade (facing seaward / town forecourt at x = side * 22.78):
        # structural pilasters every 8 m, corrugated steel panels, warm larch timber bays, and recessed glazing
        for y in range(-32, 33, 8):
            slab(side * 22.92, y, 3.75, 0.34, 0.48, 5.55, graphite, finish="Alloy")
        for bay_idx, y0 in enumerate(range(-32, 32, 8)):
            ym = y0 + 4.0
            if abs(ym) < 5.0:
                # Central entry bay handled by projecting glazed vestibule below
                continue
            is_glazed = bay_idx in (1, 2, 5, 6)
            if is_glazed:
                # Recessed warm-tinted glazed curtain wall bay with dark steel mullions & spandrel sill
                slab(side * 22.84, ym, 1.62, 0.24, 7.45, 1.12, "4a5864", finish="Alloy")
                slab(side * 22.82, ym, 5.88, 0.24, 7.45, 0.92, "4a5864", finish="Alloy")
                # Warm muted interior backdrop so windows read with lived-in depth
                slab(side * 22.68, ym, 3.80, 0.08, 7.30, 3.22, "7c6c56")
                slab(side * 22.88, ym, 3.80, 0.08, 7.36, 3.24, "8eb8c6", finish="Curtain")
                for m_off in (-2.4, 0.0, 2.4):
                    slab(side * 22.92, ym + m_off, 3.80, 0.14, 0.11, 3.30, graphite, finish="Alloy")
                slab(side * 22.93, ym, 4.72, 0.15, 7.45, 0.12, graphite, finish="Alloy")
                slab(side * 22.94, ym, 2.18, 0.22, 7.48, 0.10, zinc, finish="Alloy")
            else:
                # Alternating corrugated steel siding & vertical weathered larch timber cladding ribs
                panel_col = "556470" if bay_idx % 2 == 0 else "485662"
                slab(side * 22.84, ym, 3.75, 0.22, 7.48, 5.42, panel_col, finish="Alloy")
                for r in range(7):
                    ry = y0 + 0.85 + r * 1.05
                    if bay_idx in (0, 7):
                        slab(side * 22.98, ry, 3.75, 0.12, 0.56, 5.15, oak if r % 2 == 0 else "766453", finish="Larch")
                    else:
                        slab(side * 22.97, ry, 3.75, 0.09, 0.24, 5.20, "657582", finish="Alloy")
                # Upper clerestory strip window on solid cladding bays
                slab(side * 22.98, ym, 5.45, 0.10, 6.2, 0.72, "8eb8c6", finish="Curtain")
                slab(side * 23.02, ym, 5.06, 0.16, 6.4, 0.09, graphite, finish="Alloy")
        # Projecting exterior Arctic entry vestibule (y = -4.2..+4.2), snow-shed porch canopy, and access stairs
        vx = side * 24.15
        slab(vx, 0, -0.35, 3.1, 8.6, 2.7, zinc, finish="Formwork")
        slab(vx, 0, 2.92, 2.6, 7.6, 3.85, "43515d", finish="Alloy")
        slab(side * 25.44, 0, 2.65, 0.12, 5.2, 3.05, "96bcc8", finish="Curtain")
        for dy in (-2.55, -0.88, 0.88, 2.55):
            slab(side * 25.48, dy, 2.65, 0.16, 0.14, 3.15, graphite, finish="Alloy")
        # Cantilevered vestibule snow-shed canopy + larch soffit + warm doorway light
        slab(side * 24.75, 0, 4.98, 4.2, 9.2, 0.28, shell)
        slab(side * 24.75, 0, 5.19, 3.9, 8.8, 0.18, "e6eff7", finish="Snow")
        slab(side * 24.75, 0, 4.78, 3.6, 8.2, 0.10, oak, finish="Larch")
        slab(side * 25.48, 0, 4.66, 0.16, 2.4, 0.08, warm, finish="Amber")
        # Exterior bilingual Arctic customs signage band above the vestibule
        slab(side * 24.35, 0, 5.88, 0.26, 13.4, 1.05, navy)
        slab(side * 24.48, 0, 5.36, 0.28, 13.5, 0.09, flag_red)
        text(
            "QIKIQTARJUAQ  ·  CUSTOMS / DOUANE",
            side * 24.52,
            0,
            5.88,
            11.8,
            0.52,
            snow,
            side=True,
            reverse=side < 0,
        )
        # Exterior galvanized steel access stair flight + handrails from vestibule landing down to forecourt grade
        for st in range(5):
            sx = side * (25.65 + st * 0.42)
            sz = 0.88 - st * 0.24
            slab(sx, 0, sz, 0.44, 4.2, 0.16, zinc, finish="Formwork")
        for d in (-2.05, 2.05):
            rod((side * 25.55, d, 1.92), (side * 27.45, d, 0.86), 0.045, graphite, 6, finish="Alloy")
            post(side * 25.55, d, 0.85, 1.92, 0.045, graphite, 6, finish="Alloy")
            post(side * 27.45, d, -0.35, 0.86, 0.045, graphite, 6, finish="Alloy")
        # Platform-facing glazed concourse wall (preserved intact)
        for y in range(-31, 32, 2):
            slab(side * 22.42, y, 3.77, 0.16, 1.95, 4.44, oak if y % 8 == 1 else "766453")
            if abs(y) > 14:
                slab(side * 12.44, y, 2.95, 0.09, 1.96, 3.94, "8dc2d0", finish="Curtain")
            slab(side * 12.44, y, 5.73, 0.09, 1.96, 1.37, "9dc2cc", finish="Curtain")
        for y in range(-32, 33, 2):
            if abs(y) >= 14:
                slab(side * 12.41, y, 2.98, 0.135, 0.095, 4.04, enamel)
            slab(side * 12.41, y, 5.78, 0.135, 0.095, 1.43, enamel)
        for end in (-1, 1):
            for i in range(5):
                slab(side * (13.4 + 2 * i), 32 * end, 3.55, 1.96, 0.14, 5.16, "96b8c0", finish="Curtain")
                slab(side * (12.4 + 2 * i), 32 * end, 3.6, 0.115, 0.2, 5.3, enamel)
            for z in (1.12, 3.8, 6.12):
                slab(side * 17.56, 32 * end, z, 10.6, 0.19, 0.13, enamel)
        for z in (4.99, 6.38):
            slab(side * 12.41, 0, z, 0.28, 64, 0.12, enamel)
        for x in (14.4, 17.5, 20.6):
            slab(side * x, 0, 6.38, 0.14, 62, 0.06, warm, finish="Amber")
        for y in (-23, -9, 9, 23):
            slab(side * 17.7, y, 7.34, 3, 4, 0.61, steel, 0.19, finish="Alloy")
            for j in range(9):
                slab(side * 17.7, y - 1.7 + 0.43 * j, 7.67, 2.8, 0.17, 0.07, enamel)
    flush("InspectionHalls")

    # Forked steel stanchions and daylight slots. Keep the centre span open over the wires.
    for side in (-1, 1):
        for y in range(-60, 61, 10):
            x = side * 8.8
            slab(x, y, 1.21, 0.72, 0.72, 0.5, zinc, 0.08)
            slab(x, y, 1.489, 0.63, 0.66, 0.058, graphite, finish="Alloy")
            for dx in (-0.263, 0.263):
                for dy in (-0.214, 0.214):
                    post(x + dx, y + dy, 1.51, 1.58, 0.038, zinc, 6, finish="Alloy")
            slab(x, y, 3.05, 0.39, 0.38, 3.95, graphite)
            for d in (-1, 1):
                slab(x + d * 0.205, y, 3.06, 0.058, 0.58, 3.97, steel)
                rod((x, y, 4.05), (x + d * 3.74, y, 6.83), 0.247, graphite, 6, 0.132)
                rod((x, y, 4.88), (x + d * 1.62, y, 6.79), 0.095, zinc, 6)
            slab(x, y, 6.77, 9.06, 0.31, 0.22, graphite)
        for i in range(3):
            x = side * (4.02 + i * 2.99)
            profile = [(x, 6.9), (x + side * 2.45, 7.69), (x + side * 2.45, 7.56), (x, 6.77)]
            loft(*[[(u, v, h) for u, h in profile] for v in (-61, 61)], shell)
            face(
                [
                    (x + side * u, v, h)
                    for u, v, h in [(2.45, -61, 7.69), (2.99, -61, 6.9), (2.99, 61, 6.9), (2.45, 61, 7.69)]
                ],
                "aed3db",
                "Curtain",
            )
            for y in range(-60, 61, 3):
                rod((x + side * 2.45, y, 7.68), (x + side * 2.99, y, 6.89), 0.047, enamel, 5)
            slab(x, 0, 6.74, 0.14, 122, 0.26, steel)
            slab(x, 0, 6.59, 0.09, 121, 0.052, warm, finish="Amber")
        for end in (-61, 61):
            slab(side * 8.52, end, 7.16, 9.12, 0.25, 0.63, zinc)
            slab(side * 8.52, end, 6.816, 9.13, 0.26, 0.074, flag_red)
        for y in range(-56, 57, 8):
            for i in range(7):
                slab(side * (5 + 0.42 * i), y, 6.62, 0.19, 7.92, 0.08, oak)
    flush("PlatformCanopies")

    for side in (-1, 1):
        for bay in range(6):
            y = -10 + 4 * bay
            x = side * 13.45
            # Six lanes per side. Glass partitions, desk, monitor and walk-through gates.
            slab(x, y, 1.48, 2.35, 1.65, 1.04, enamel, 0.105)
            slab(x, y, 2.025, 2.51, 1.78, 0.079, oak, 0.03)
            slab(x, y, 3.54, 2.38, 1.76, 0.2, navy, 0.07)
            for d in (-1, 1):
                slab(x, y + d * 0.79, 2.75, 2.24, 0.035, 1.38, "96bbc6", finish="Curtain")
                slab(x - side * 1.14, y + d * 0.79, 2.75, 0.086, 0.082, 1.45, shell)
            slab(x - side * 1.14, y, 2.87, 0.048, 1.49, 1.15, "a7cbd8", finish="Curtain")
            slab(x - side * 0.47, y, 2.42, 0.093, 0.62, 0.4, night)
            slab(x - side * 0.46, y, 2.22, 0.13, 0.095, 0.39, steel)
            slab(x - side * 1.21, y, 1.67, 0.08, 0.91, 0.36, steel)
            slab(x - side * 1.207, y, 3.91, 0.094, 1.64, 0.58, navy)
            text(f"{bay + 1:02}", x - side * 1.269, y, 3.91, 0.52, 0.31, snow, side=True, reverse=side > 0)
            if bay < 5:
                for d in (-0.62, 0.62):
                    slab(side * 11.46, y + 2 + d, 1.5, 1.5, 0.25, 1.08, zinc, 0.1, finish="Alloy")
                    slab(side * 11.46, y + 2 + d, 2.06, 1.46, 0.23, 0.078, night)
                    slab(side * 11.03, y + 2 + d, 2.104, 0.29, 0.17, 0.015, "00ddae")
                slab(side * 11.44, y + 2, 1.61, 0.063, 1.07, 1.14, "a3c8db", finish="Curtain")
        for y in (-12, -8, -4, 0, 4, 8, 12):
            for x in (9.7, 8.1, 6.5):
                post(side * x, y, 0.96, 1.045, 0.16, steel, 8)
                post(side * x, y, 1.045, 1.92, 0.037, zinc, 8)
            slab(side * 8.1, y, 1.83, 3.2, 0.025, 0.075, "892434")
    flush("PassportControl")
    # Stainless reader housings, exchange trays, seals, intercoms and lane signals.
    for side in (-1, 1):
        for i in range(6):
            y = -10 + 4 * i
            x = 12.17 * side
            for dy in (-0.76, 0.76):
                slab(x, y + dy, 1.55, 0.055, 0.045, 0.94, steel, finish="Alloy")
                slab(x, y + dy, 2.81, 0.071, 0.048, 1.45, night)
            for z in (1.08, 2.25, 3.46):
                slab(x, y, z, 0.065, 1.52, 0.064, zinc, finish="Alloy")
            slab(side * 12.11, y, 2.07, 0.36, 0.93, 0.045, zinc, finish="Alloy")
            slab(side * 12.06, y, 2.1, 0.2, 0.71, 0.02, graphite)
            slab(side * 12.13, y - 0.52, 2.43, 0.075, 0.18, 0.37, graphite, 0.025)
            for n in range(4):
                slab(side * 12.09, y - 0.52, 2.46 + n * 0.034, 0.015, 0.12, 0.012, zinc)
            slab(side * 12.079, y - 0.52, 2.34, 0.019, 0.048, 0.049, warm, finish="Amber")
            # Split document drawer with a recessed grille and keyed lock.
            for j in range(5):
                slab(side * 12.18, y, 1.565 + j * 0.042, 0.023, 0.69, 0.019, night)
            for dy in (-0.42, 0.42):
                rod(
                    (side * 12.185, y + dy, 1.73),
                    (side * 12.16, y + dy, 1.73),
                    0.029,
                    zinc,
                    8,
                    finish="Alloy",
                )
            slab(side * 12.04, y, 3.51, 0.125, 1.29, 0.175, graphite, 0.043)
            slab(side * 11.973, y, 3.51, 0.027, 1.13, 0.064, white, finish="Go" if i != 4 else "Stop")
            if i == 5:
                continue
            # Twin sliding leaves, safety dots and lower kick plates on the gate.
            for j in range(-4, 5):
                slab(side * 11.40, y + 2 + j * 0.105, 1.83, 0.022, 0.051, 0.05, shell)
            slab(side * 11.393, y + 2, 1.17, 0.038, 1.01, 0.064, steel, finish="Alloy")
            slab(side * 11.399, y + 2, 1.61, 0.033, 0.024, 1.12, zinc, finish="Alloy")
            for d in (-0.62, 0.62):
                yc = y + 2 + d
                slab(side * 11.46, yc, 1.055, 1.56, 0.263, 0.18, graphite, 0.05)
                slab(side * 10.693, yc, 1.56, 0.051, 0.23, 0.81, steel, 0.019, finish="Alloy")
                slab(side * 10.664, yc, 1.78, 0.021, 0.18, 0.265, night)
                for sign in (-1, 1):
                    rod(
                        (side * 10.646, yc, 1.849),
                        (side * 10.646, yc + 0.065 * sign, 1.766),
                        0.015,
                        white,
                        6,
                        finish="Go" if i != 4 else "Stop",
                    )
                slab(side * 10.936, yc, 2.13, 0.35, 0.206, 0.08, graphite, 0.035)
                slab(side * 10.931, yc, 2.177, 0.283, 0.155, 0.017, glass, finish="Glaze")
                slab(side * 10.942, yc, 2.19, 0.143, 0.086, 0.009, ice, finish="LED")
                for sign in (-1, 1):
                    slab(side * 11.46, yc + sign * 0.128, 1.55, 0.77, 0.015, 0.72, steel, finish="Alloy")
        flush("LaneReaders" if side < 0 else "ReturnReaders")
        for y in (-35, 35):
            # Two-sided analogue station clock suspended from the canopy.
            post(6.43 * side, y, 5.65, 6.71, 0.038, steel)
            x = 6.43 * side
            rod((x, y - 0.15, 5.18), (x, y + 0.15, 5.18), 0.525, enamel, 36)
            for d in (-1, 1):
                rod((x, y + 0.15 * d, 5.18), (x, y + 0.18 * d, 5.18), 0.475, snow, 36)
                for j in range(12):
                    a = j * tau / 12
                    rod(
                        (x + 0.364 * cos(a), y + d * 0.19, 5.18 + 0.364 * sin(a)),
                        (x + 0.444 * cos(a), y + d * 0.19, 5.18 + 0.444 * sin(a)),
                        0.016,
                        night,
                        5,
                    )
                for a, length, r, c in [
                    (2.48, 0.243, 0.029, night),
                    (0.55, 0.358, 0.022, night),
                    (-1.4, 0.415, 0.012, red),
                ]:
                    rod(
                        (x, y + d * 0.208, 5.18),
                        (x - d * length * cos(a), y + d * 0.208, 5.18 + length * sin(a)),
                        r,
                        c,
                        6,
                    )
        for y in (-23, 23):
            for j in range(4):
                x = side * (15 + j * 1.42)
                slab(x, y, 1.42, 0.64, 8, 0.14, "5a7b85", 0.065)
                slab(x + side * 0.29, y, 1.76, 0.085, 8, 0.65, enamel)
                for d in (-3, 0, 3):
                    slab(x, y + d, 1.2, 0.45, 0.088, 0.49, zinc)
            for j in range(5):
                slab(side * 12.256, y - 4 + j * 2, 2.26, 0.045, 1.85, 0.089, shell)
        flush("WaitingRoom" if side < 0 else "ReturnLounge")
        for j in range(-25, 26):
            y = 4 * j
            for dx in (4.32, 4.43, 4.54):
                slab(side * dx, y, 0.987, 0.048, 3.91, 0.02, "b6aa7a")
            slab(side * 4.933, y, 0.978, 0.094, 3.976, 0.018, steel, finish="Alloy")
        flush("PlatformEdges" if side < 0 else "ReturnEdges")

    for side in (-1, 1):
        for y in (-53, -43, -25, -19, 19, 25, 43, 53):
            x = side * 9.84
            slab(x, y, 1.26, 0.23, 4, 0.11, steel)
            for dy in (-1.42, 1.42):
                slab(x, y + dy, 1.1, 0.48, 0.14, 0.32, graphite)
            for i in range(6):
                v = y - 1.65 + 0.66 * i
                slab(x, v, 1.413, 0.55, 0.61, 0.115, oak, 0.055)
                slab(x + side * 0.26, v, 1.721, 0.086, 0.61, 0.52, oak, 0.033)
                slab(x, v - 0.3, 1.55, 0.43, 0.045, 0.064, graphite)
        for y in (-84, -73, 73, 84):
            post(side * 11.52, y, 0.96, 5.59, 0.088, graphite)
            slab(side * 11.52, y, 5.61, 2.36, 0.32, 0.13, steel)
            slab(side * 11.52, y, 5.52, 2.22, 0.25, 0.062, warm, finish="Amber")
    flush("SeatingAndLights")

    for side in (-1, 1):
        for y in (-50, -20, 20, 50):
            slab(side * 5.64, y, 5.41, 1.17, 0.14, 1.13, navy)
            post(side * 5.64, y, 5.93, 6.85, 0.045, steel)
            text("1" if side < 0 else "2", side * 5.64, y - 0.08, 5.4, 0.25 if side < 0 else 0.43, 0.76, snow)
            text(
                "1" if side < 0 else "2",
                side * 5.64,
                y + 0.08,
                5.4,
                0.25 if side < 0 else 0.43,
                0.76,
                snow,
                reverse=True,
            )
        slab(side * 12, 0, 4.84, 0.4, 28, 1.03, navy)
        text(
            "PASSPORT CONTROL   /   CONTRÔLE DES PASSEPORTS",
            side * 11.77,
            0,
            4.83,
            21,
            0.53,
            snow,
            side=True,
            reverse=side > 0,
        )
        for y, label in [(-23, "CANADA"), (23, "KALAALLIT NUNAAT")]:
            slab(side * 12, y, 4.55, 0.43, 14.5, 1.19, navy)
            text(label, side * 11.75, y, 4.55, 5.8 if y < 0 else 11, 0.65, snow, side=True, reverse=side > 0)
        for end in (-1, 1):
            slab(side * 17.53, end * 32.18, 4.96, 10.4, 0.27, 1.3, navy)
            text(
                "CUSTOMS" if side < 0 else "DOUANE",
                side * 17.53,
                end * 32.33,
                4.96,
                7.81,
                0.74,
                snow,
                reverse=end > 0,
            )
    flush("BorderNames")

    for end in (-1, 1):
        y = end * 61
        slab(0, y, 7.01, 13.8, 0.59, 1.52, navy, 0.08)
        slab(0, y, 7.77, 13.97, 0.62, 0.11, zinc)
        slab(0, y, 6.28, 13.94, 0.62, 0.085, flag_red)
        for d in (-1, 1):
            text("CUSTOMS   /   DOUANE", 0, y + d * 0.31, 7, 11.6, 0.75, white, reverse=d > 0)
            for x in (-6.33, 6.33):
                slab(x, y + d * 0.32, 7, 0.15, 0.047, 0.93, warm, finish="Amber")
    flush("CustomsGantry")
    ensign(-9.8, True)
    ensign(6.65, False)
    for side in (-1, 1):
        for i in range(34, 103, 4):
            for end in (-1, 1):
                post(side * 12.18, end * i, 0.96, 2.14, 0.048, steel, 6)
        for z in (1.49, 2.12):
            for end in (-1, 1):
                rod((side * 12.18, end * 32, z), (side * 12.18, end * 102, z), 0.044, steel, 6)
            rod((side * 12.18, 102, z), (side * 5.4, 102, z), 0.044, steel, 6)
    flush("PlatformReturns")


def perimeter():
    # Clean de-aliased Arctic bridgehead concrete abutment parapet + granite riprap embankment skirt
    # (replaces noisy 236-ribbon sub-pixel chain-link diamond mesh that aliased into static at Qikiqtarjuaq).
    rng = Random(612)
    for s in (-1, 1):
        x = s * 5.45
        # Solid battered concrete abutment wingwall & curb plunging -2.6 m into shore grade
        slab(x + s * 0.22, 6, -1.10, 0.92, 12.02, 3.05, zinc, finish="Formwork")
        slab(x + s * 0.18, 6, 0.48, 1.02, 12.02, 0.18, shell, finish="Formwork")
        # Clean widely-spaced (4 m) structural steel stanchions + 3 horizontal wind rails (zero moiré)
        for j in (0, 4, 8):
            slab(x, j, 1.24, 0.14, 0.14, 1.48, graphite, finish="Alloy")
            slab(x, j, 0.54, 0.26, 0.26, 0.08, steel, finish="Alloy")
        for h, c in [(0.92, "cdd7df"), (1.36, "cdd7df"), (1.82, steel)]:
            slab(x, 6, h, 0.09, 12.0, 0.085, c, finish="Alloy")
        # Low hooded amber approach marker at mid-repeat
        slab(x - s * 0.09, 6.0, 1.62, 0.08, 0.28, 0.09, night, finish="Alloy")
        slab(x - s * 0.11, 6.0, 1.60, 0.04, 0.20, 0.05, warm, finish="Amber")
        # Angular fractured granite riprap armour boulders banking the outer bridgehead abutment slope
        for k in range(6):
            by = 1.0 + k * 2.0 + rng.uniform(-0.35, 0.35)
            for row, (lat_off, bz, rad) in enumerate([(1.25, -0.35, 0.72), (2.25, -1.15, 0.92), (3.35, -1.95, 1.05)]):
                u = x + s * (lat_off + rng.uniform(-0.2, 0.25))
                ang = rng.random() * tau
                r = rad * rng.uniform(0.85, 1.18)
                loop = [
                    (u + r * cos(ang + m * tau / 5), by + 0.75 * r * sin(ang + m * tau / 5), bz - 0.55)
                    for m in range(5)
                ]
                loft(
                    loop,
                    [(u + 0.56 * (px - u), by + 0.56 * (py - by), bz + r * 0.62) for px, py, _ in loop],
                    rng.choice(["4d565f", "646e77", "58626b", "717b83", "3e4750"]),
                )
    flush("OutboundMesh")


def viaduct():
    # 160 m repeat with a single pair of swept stay pylons.
    profile = [
        (-7, 16),
        (7, 16),
        (7, 15.48),
        (4, 14.62),
        (3.3, 13.38),
        (-3.3, 13.38),
        (-4, 14.62),
        (-7, 15.48),
    ]
    loft(*[[(x, y, z) for x, z in profile] for y in (-80, 80)], shell)
    slab(0, 0, 16.025, 11, 160, 0.05, asphalt)
    for s in (-1, 1):
        slab(s * 6.8, 0, 15.41, 0.32, 160, 0.25, petrol)
    flush("BoxGirder")
    for s in (-1, 1):
        x = s * 5.4
        slab(x, 0, 16.38, 0.48, 160, 0.76, zinc)
        # Weathered steel curb coping edges + wind-packed frost crust along top of curb
        slab(x - s * 0.22, 0, 16.77, 0.06, 160, 0.04, graphite, finish="Alloy")
        slab(x + s * 0.22, 0, 16.77, 0.06, 160, 0.04, graphite, finish="Alloy")
        slab(x + s * 0.02, 0, 16.785, 0.34, 159.4, 0.036, "e4eef7", finish="Snow")
        for i in range(40):
            py = -78 + 4 * i
            # Bolted steel baseplate + 4 hex anchor bolts seated cleanly on the concrete curb
            slab(x, py, 16.795, 0.30, 0.28, 0.046, steel, finish="Alloy")
            for bx in (-0.105, 0.105):
                for by in (-0.095, 0.095):
                    post(x + bx, py + by, 16.815, 16.858, 0.018, zinc, 6, finish="Alloy")
            # Flanged I-beam stanchion: central web + inner/outer metallic flanges + base gusset
            slab(x, py, 17.20, 0.13, 0.055, 0.86, graphite, finish="Alloy")
            slab(x, py - 0.052, 17.20, 0.155, 0.028, 0.86, steel, finish="Alloy")
            slab(x, py + 0.052, 17.20, 0.155, 0.028, 0.86, steel, finish="Alloy")
            slab(x, py, 16.90, 0.22, 0.16, 0.16, steel, finish="Alloy")
            # Clamp brackets fastening each horizontal wind rail to the stanchion
            for k in range(4):
                slab(x, py, 16.84 + 0.23 * k, 0.175, 0.14, 0.108, graphite, finish="Alloy")
            # Warm amber hooded deck-edge marker luminaires every 8 m (trackside + seaward)
            if i % 2 == 0:
                slab(x - s * 0.115, py, 17.56, 0.075, 0.42, 0.068, night, finish="Alloy")
                slab(x - s * 0.132, py, 17.545, 0.036, 0.34, 0.038, warm, finish="Amber")
                slab(x + s * 0.115, py, 17.56, 0.065, 0.34, 0.062, night, finish="Alloy")
                slab(x + s * 0.132, py, 17.545, 0.032, 0.26, 0.034, warm, finish="Amber")
            # Cool-ice bay locator marker on outer rail every 16 m
            if i % 4 == 1:
                slab(x + s * 0.11, py, 17.20, 0.055, 0.085, 0.24, night, finish="Alloy")
                slab(x + s * 0.128, py, 17.20, 0.025, 0.048, 0.18, ice, finish="LED")
        for i in range(4):
            hz = 16.84 + 0.23 * i
            slab(x, 0, hz, 0.095, 160, 0.09, "cdd7df", finish="Alloy")
            # Subtle frost rim resting cleanly on the horizontal upper flange of lower wind bars
            if i in (0, 2):
                slab(x + s * 0.01, 0, hz + 0.054, 0.078, 159.4, 0.018, "e6f0f8", finish="Snow")
        slab(x, 0, 17.63, 0.16, 160, 0.1, orange)
        # Subtle frost trim along the horizontal upper cap of the safety handrail
        slab(x + s * 0.01, 0, 17.691, 0.105, 159.4, 0.022, "eaf3fa", finish="Snow")
        # The final fence post stands at the bridge joint, above the parapet.
        post(x, -80, 16.05, 19.03, 0.065, steel, 8, finish="Alloy")
        rod((x, -80, 19.03), (x + s * 0.26, -80, 19.42), 0.048, steel, 8, finish="Alloy")
    flush("WindParapets")
    for s in (-1, 1):
        x = s * 4.52
        post(x, 0, -8.5, 1.1, 2.77, steel, 12)
        post(x, 0, 1.1, 12.46, 2.05, zinc, 24, 1.45)
        rod((x, 0, 8.6), (s * 6.47, 0, 15.88), 1.37, shell, 8, 1)
        # Cast lifts, a ladder on the seaward face and the inspection landing.
        for level in range(4, 12, 2):
            radius = 2.05 - (level - 1.1) * 0.6 / 11.36 + 0.012
            post(x, 0, level, level + 0.054, radius, "7e9097", 24)
        for dx in (-0.31, 0.31):
            rod((x + dx, -2.21, 3.1), (x + dx, -1.81, 11.85), 0.05, orange, 8)
        for j in range(26):
            h = 3.27 + j * 0.33
            offset = -2.21 + (h - 3.1) * 0.4 / 8.75
            rod((x - 0.31, offset, h), (x + 0.31, offset, h), 0.035, shell, 6)
        slab(x, -1.79, 10.48, 2.9, 2.3, 0.22, steel, 0.17)
        for dx in (-1.29, 1.29):
            post(x + dx, -2.82, 10.57, 11.59, 0.06, graphite, 6)
            for h in (11, 11.53):
                rod((x + dx, -2.82, h), (x + dx, -0.73, h), 0.048, orange, 6)
                rod((x + dx, -2.82, h), (x + dx * 0.34, -2.82, h), 0.048, orange, 6)
    slab(0, 0, 12.54, 13.9, 4.6, 1.68, shell, 0.52)
    flush("MarinePiers")
    for s in (-1, 1):
        cx = s * 4.52
        # Deep submerged caisson skirt (-8.0..0), height-graded wet-darkening band (0..2.5 m),
        # weathered ice-breaker cone (2.5..3.55 m), pointed cutwater noses, and subtle waterline foam wake ring.
        for z, top, r, r2, c in [
            (-8.0, -0.20, 4.05, 4.05, night),
            (-0.20, 1.10, 4.05, 3.86, "1b2732"),
            (1.10, 2.20, 3.86, 3.24, "3d4c58"),
            (2.20, 2.52, 3.24, 3.02, "8a4c2e"),
            (2.52, 3.32, 3.02, 2.26, zinc),
            (3.32, 3.65, 2.26, 2.26, shell),
        ]:
            post(cx, 0, z, top, r, c, 32, r2)
        # Pointed conical Arctic ice-breaker cutwater prows (+Y / -Y into Davis Strait pack-ice drift)
        for d in (-1, 1):
            prow_bot = [(cx - 2.45, d * 2.8, -2.2), (cx, d * 5.85, -2.2), (cx + 2.45, d * 2.8, -2.2)]
            prow_wet = [(cx - 2.35, d * 2.75, 1.10), (cx, d * 5.55, 1.10), (cx + 2.35, d * 2.75, 1.10)]
            prow_mid = [(cx - 2.05, d * 2.45, 2.45), (cx, d * 4.55, 2.45), (cx + 2.05, d * 2.45, 2.45)]
            prow_top = [(cx - 1.45, d * 1.90, 3.45), (cx, d * 2.75, 3.45), (cx + 1.45, d * 1.90, 3.45)]
            loft(prow_bot, prow_wet, "1b2732", "Formwork")
            loft(prow_wet, prow_mid, "3d4c58", "Formwork")
            loft(prow_mid, prow_top, zinc, "Formwork")
        # Subtle hydrodynamic waterline foam & sea-froth wake collar around caisson base
        post(cx, 0, 0.04, 0.14, 4.95, "bfd3e0", 32, 4.08)
        post(cx, 0, -0.02, 0.05, 5.65, "7a99ae", 32, 4.88)
    flush("IceCollars")
    for s in (-1, 1):
        rod((s * 6.5, 0, 15), (s * 3.4, 0, 52), 1.3, shell, 12, 0.74)
        rod((s * 3.4, 0, 52), (s * 3.1, 0, 55.5), 0.74, orange, 12, 0.66)
        post(s * 3.1, 0, 55.5, 55.79, 0.28, warm, finish="Amber")
        # Welded steel splice flange rings (clean dark steel collar at 18.6 m — no glowing horizontal leak strip!)
        for hz in (18.7, 20.0, 27.0, 34.0, 42.0, 49.0):
            t_p = (hz - 15.0) / 37.0
            px = s * (6.5 - t_p * 3.1)
            pr = 1.3 - t_p * 0.56
            post(px, 0, hz - 0.14, hz + 0.14, pr + 0.07, steel, 12, pr + 0.07, finish="Alloy")
        for j in (-1, 1):
            for i in range(10):
                z = 34 + 1.86 * i
                y = j * (17 + i * 6.5)
                top = Vector((s * (6.5 - (z - 15) * 3.1 / 37), 0, z))
                bot = Vector((s * 6.29, y, 16.19))
                axis = (top - bot).normalized()
                # Smooth 10-sided stay cable with frosted-steel HDPE sheath
                rod(bot + axis * 3.65, top, 0.098, "d4dfe7", 10)
                # Flared metallic clevis socket, bolted damper collar, hydraulic sleeve, aviation band & boot
                rod(bot - axis * 0.18, bot + axis * 1.12, 0.20, graphite, 10, 0.165, finish="Alloy")
                rod(bot + axis * 1.08, bot + axis * 1.22, 0.225, zinc, 10, 0.225, finish="Alloy")
                rod(bot + axis * 1.22, bot + axis * 3.08, 0.158, "62788a", 10, 0.128, finish="Alloy")
                rod(bot + axis * 3.08, bot + axis * 3.44, 0.132, orange, 10, 0.126)
                rod(bot + axis * 3.44, bot + axis * 3.74, 0.118, night, 10, 0.102)
                # Gusseted flanged steel anchor pedestal seated into BoxGirder edge (zero floating gap)
                slab(s * 6.29, y, 16.22, 0.62, 1.42, 0.54, steel, finish="Alloy")
                slab(s * 6.29, y, 16.515, 0.70, 1.50, 0.055, zinc, finish="Alloy")
                for dy in (-0.56, 0.56):
                    slab(s * 6.29, y + dy, 16.24, 0.68, 0.075, 0.52, graphite, finish="Alloy")
                for dx in (-0.25, 0.25):
                    for dy in (-0.62, 0.62):
                        post(s * 6.29 + dx, y + dy, 16.54, 16.59, 0.026, zinc, 6, finish="Alloy")
                slab(s * 6.29, y + j * 0.42, 16.56, 0.46, 0.36, 0.032, "e6f0f8", finish="Snow")
    rod((-4.9, 0, 34), (4.9, 0, 34), 0.8, shell, 10)
    slab(0, 0, 34.82, 9.2, 0.42, 0.06, "e6f0f8", finish="Snow")
    flush("FanStays")


# Long civil sections use a 3 m longitudinal grid unit. Keep this scale on the
# node so quantization does not collapse thin detail over a 780 m descent.
LONGITUDINAL = 3


def ramp(y):
    t = (y + 130) / 260
    # Tangent to the bridge and to the continuation. Ease the grade for 60 m at each end.
    run = (y + 130) * LONGITUDINAL
    end = 260 * LONGITUDINAL
    fall = run - 30
    if run < 60:
        fall = run * run / 120
    elif run > end - 60:
        fall = end - 60 - (end - run) ** 2 / 120
    return -12 * cos(pi * t), 16.05 - 25.2 * fall / (end - 60)


def bank(y, s):
    return 12 * y / 130 + s * (11 + 37 * sqrt(max(0, 1 - (y / 130) ** 2)))


def island():
    rng = Random(611)
    for s in (-1, 1):
        for y in range(-130, 130, 4):

            def rim(v, s=s):
                x, _ = ramp(v)
                edge = bank(v, s)
                return [
                    (x + s * 6, v, 7.4),
                    (edge, v, 7.4),
                    (edge + s * 4, v, 3),
                    (edge + s * 8, v, -2.5),
                    (x + s * 6, v, -2.5),
                ]

            loft(rim(y), rim(y + 4), zinc)
            rod((bank(y, s), y, 7.47), (bank(y + 4, s), y + 4, 7.47), 0.32, shell, 6)
            for j in range(14):
                v = y + rng.uniform(0, 4)
                a = rng.uniform(1.2, 7)
                r = rng.uniform(1.1, 2.41)
                u = bank(v, s) + s * a
                z = 7.35 - a * 1.16
                angle = rng.random() * tau
                loop = [
                    (
                        u + r * cos(angle + k * tau / 5),
                        v + 0.55 * r * sin(angle + k * tau / 5),
                        z + rng.uniform(-0.4, 0.4),
                    )
                    for k in range(5)
                ]
                loft(
                    loop,
                    [(u + 0.58 * (i - u), v + 0.58 * (j - v), h + r) for i, j, h in loop],
                    rng.choice(["414d5c", "657584", "73828e", "384959", "83959c", "51616e"]),
                )
    slab(-12, -129.7, 6.5, 12, 0.6, 17.8, steel)
    for s in (-1, 1):
        slab(-12 + s * 5, -129.9, 6, 1.8, 1, 18, shell)
    flush("ArmoredSkirt").scale.y = LONGITUDINAL
    # Saw-cut joints, catch drains and access covers across the exposed concrete.
    for s in (-1, 1):
        for y in range(-126, 126, 2):

            def paver(v, u, s=s):
                inside = ramp(v)[0] + s * 6.06
                outside = bank(v, s) - s * 5.05
                return (inside + u * (outside - inside), v, 7.412)

            for j in range(6):
                a, b = (j + 0.005) / 6, (j + 0.995) / 6
                points = [paver(y, a), paver(y, b), paver(y + 1.986, b), paver(y + 1.986, a)]
                face(points, rng.choice(["a0acb0", "a6b1b4", "9fadb1", "a5afb3", "98a6ab"]))
            for i in (0, 1):
                a, b = paver(y, i), paver(y + 2, i)
                face(
                    [(x + dx, v, 7.429) for (x, v, _), dx in [(a, -0.07), (a, 0.07), (b, 0.07), (b, -0.07)]],
                    steel,
                )
            if y % 8 == 0:
                x = ramp(y)[0] + s * 7.5
                slab(x, y, 7.45, 1.8, 0.68, 0.055, steel)
                for j in range(7):
                    slab(x, y + 0.078 * (j - 3), 7.49, 1.65, 0.039, 0.03, graphite)
    flush("QuayPaving").scale.y = LONGITUDINAL
    # Split prow protects the two shoulders without sealing the tube behind it.
    for s in (-1, 1):
        for low, high, tip, c in [(-2.5, 1.1, 6, night), (1.1, 2, 6.5, orange), (2, 7.4, 8, shell)]:

            def prow(z, s=s, tip=tip):
                return [(12 + s * d, 130 + v, z) for d, v in [(6, 0), (11, 0), (10, 4), (6, tip)]]

            loft(prow(low), prow(high), c)
    # The far socket is below sea level. Carry the prow over its crown.
    slab(12, 134, 6.78, 12, 8, 1.24, zinc)
    for z, h, c in [(7.52, 0.24, shell), (7.74, 0.2, orange), (7.98, 0.28, shell)]:
        slab(12, 137.62, z, 12, 0.59, h, c)
    flush("IceDeflector").location.y = 130 * (LONGITUDINAL - 1)
    for y in range(-130, 130, 4):

        def section(v):
            x, z = ramp(v)
            return [(x - 6, v, z), (x + 6, v, z), (x + 6, v, z - 0.55), (x - 6, v, z - 0.55)]

        loft(section(y), section(y + 4), asphalt)
        for s in (-1, 1):

            def cheek(v, s=s):
                x, z = ramp(v)
                top = max(7.52, z + 1.16)
                return [(x + s * d, v, h) for d, h in [(5.42, top), (6.04, top), (6.04, -2.5), (5.42, -2.5)]]

            loft(cheek(y), cheek(y + 4), shell)

            def point(v, d, h, s=s):
                x, z = ramp(v)
                return (x + s * d, v, z + h)

            for d, h, r, c in [
                (5.4, 0.83, 0.09, orange),
                (5.38, 0.52, 0.09, steel),
            ]:
                rod(point(y, d, h), point(y + 4, d, h), r, c, 6)
            if y < 38 and y % 16 == 14:
                x, v, z = point(y, 5.68, 0)
                post(x, v, z + 1, z + 5, 0.075, steel)
                rod((x, v, z + 5), (x - s * 0.83, v, z + 5.36), 0.08, steel, 6)
                slab(x - s * 0.85, v, z + 5.33, 0.64, 0.24, 0.08, warm, finish="Amber")
    flush("DescendingRamp").scale.y = LONGITUDINAL
    # Vault leaves the approach exposed. Its rear socket continues below the waterline on site.
    for y in range(38, 130, 4):
        for i in range(24):

            def arch(v, i=i):
                x, z = ramp(v)
                return [
                    (x + r * cos(t * pi / 24), v, z + 3.12 + r * sin(t * pi / 24))
                    for r, t in [(5.4, i), (6.2, i), (6.2, i + 1), (5.4, i + 1)]
                ]

            loft(arch(y), arch(y + 4), shell if i % 4 else zinc)
            if y == 38:
                a, b = arch(y)[1:3]
                crown = ramp(y)[1] + 9.6
                face([a, b, (b[0], y, crown), (a[0], y, crown)], zinc)
        for s in (-1, 1):

            def wall(v, s=s):
                x, z = ramp(v)
                return [(x + s * d, v, z + h) for d, h in [(5.4, 0), (5.4, 3.12), (6.2, 3.12), (6.2, 0)]]

            loft(wall(y), wall(y + 4), shell)

        # Backfill over the descending crown. Leave a maintenance walk on top.
        def cap(v):
            x, z = ramp(v)
            top = max(7.55, z + 9.83)
            return [(x + d, v, top + h) for d, h in [(-6.23, 0), (6.23, 0), (6.23, -0.34), (-6.23, -0.34)]]

        loft(cap(y), cap(y + 4), "8e9c9e" if y % 8 == 2 else "97a4a4")
        for edge in (0, 1):
            a, b = cap(y)[edge], cap(y + 4)[edge]
            face([a, b, (b[0], b[1], 7.4), (a[0], a[1], 7.4)], steel)
        for d in (-5.95, 5.95):
            a, b = cap(y)[0], cap(y + 4)[0]
            rod((a[0] + 6.23 + d, y, a[2]), (b[0] + 6.23 + d, y + 4, b[2]), 0.12, shell, 6)
    for s in (-1, 1):
        for v in (38, 39, 40):

            def lip(t, s=s, v=v):
                a = pi * t / 24
                return (ramp(v)[0] + s * 5.74 * cos(a), v, ramp(v)[1] + 3.12 + 5.74 * sin(a))

            for i in range(12):
                rod(lip(i), lip(i + 1), 0.51, orange if v == 38 else petrol, 8)
            post(ramp(v)[0] + s * 5.74, v, ramp(v)[1], ramp(v)[1] + 3.12, 0.51, orange if v == 38 else petrol)
        for v in range(38, 130, 4):
            rod(
                (ramp(v)[0] + s * 4.7, v, ramp(v)[1] + 5.55),
                (ramp(v + 4)[0] + s * 4.7, v + 4, ramp(v + 4)[1] + 5.55),
                0.068,
                ice,
                6,
                finish="LED",
            )
    flush("PortalVault").scale.y = LONGITUDINAL
    # Stanchions, toe boards and handrails alongside the open cut.
    for s in (-1, 1):
        for y in range(-130, 38, 2):

            def rail_edge(v, h, s=s):
                x, z = ramp(v)
                return x + s * 5.88, v, max(7.52, z + 1.16) + h

            rod(rail_edge(y, 0), rail_edge(y, 1.14), 0.059, graphite, 6)
            for h in (0.5, 1.08):
                rod(rail_edge(y, h), rail_edge(y + 2, h), 0.046, steel, 6)
            if y % 4 == 2:

                def seam(v, h, s=s):
                    x, z = ramp(v)
                    return x + s * 5.405, v, max(7.52, z + 1.16) if h else z + 0.08

                rod(seam(y, 0), seam(y, 1), 0.028, steel, 6)
    flush("RampRails").scale.y = LONGITUDINAL
    # A maintenance lane follows the revetment. A sheltered service block faces the pad.
    for s in (-1, 1):
        for y in range(-122, 122, 4):

            def strip(v, d, s=s):
                return (bank(v, s) - s * d, v, 7.43)

            face([strip(y, 1), strip(y, 5), strip(y + 4, 5), strip(y + 4, 1)], steel)
            rod(strip(y, 1.4), strip(y + 4, 1.4), 0.061, snow, 6)
            rod(strip(y, 4.65), strip(y + 4, 4.65), 0.061, gold, 6)
            if y % 16 == 6:
                x = bank(y, s) - s * 0.7
                post(x, y, 7.4, 8.32, 0.12, petrol)
                post(x, y, 8.32, 8.61, 0.12, warm, finish="Amber")
    flush("PatrolPath").scale.y = LONGITUDINAL
    for x, y, w, d in [(-22, 7, 15, 19), (22, -44, 23, 56), (-29, -46, 10, 43), (-12, 72, 12, 27)]:
        y *= LONGITUDINAL
        slab(x, y, 7.46, w, d, 0.12, shell, 1.1)
        for side in (-1, 1):
            slab(x + side * (w / 2 - 0.62), y, 7.54, 0.12, d - 1, 0.025, gold)
        for j in range(1, int(d / 4)):
            slab(x, y - d / 2 + 4 * j, 7.53, w - 0.3, 0.04, 0.02, zinc)
    for x, y, w, d in [(-21, 7, 11, 14), (22, -44, 12, 24)]:
        y *= LONGITUDINAL
        slab(x, y, 8.9, w, d, 2.8, petrol, 0.58)
        slab(x, y, 10.42, w + 0.4, d + 0.4, 0.25, orange, 0.66)
        slab(x, y, 10.68, w + 0.53, d + 0.53, 0.28, snow, 0.68)
        for i in range(6):
            slab(x - 4 + i * 1.6, y, 10.95, 1.2, d - 2, 0.26, steel)
        for side in (-1, 1):
            for j in range(5):
                slab(x + side * w / 2, y, 8.2 + 0.35 * j, 0.2, d - 2, 0.17, zinc)
    for x, y, s in [(-18, 37, -1), (-21, 7, -1), (22, -44, 1), (-12, 72, -1), (-4, 100, -1)]:
        end = bank(y, s) - s * 4
        slab((x + end) / 2, y * LONGITUDINAL, 7.51, abs(end - x), 3.8, 0.06, steel)
        for d in (-1, 1):
            slab((x + end) / 2, y * LONGITUDINAL + d * 1.68, 7.55, abs(end - x), 0.09, 0.018, snow)
    for x, y in [(-29, -46), (-12, 72), (22, -50)]:
        y *= LONGITUDINAL
        for j in range(3):
            post(x, y - 5 + j * 5, 7.52, 9.26, 1.94, steel, 16)
            post(x, y - 5 + j * 5, 9.26, 9.59, 2.14, shell, 16)
            for i in range(7):
                slab(x, y - 5 + j * 5 + (i - 3) * 0.43, 9.62, 2.95, 0.17, 0.12, night)
    flush("ServiceApron")
    x, y = -18, 37 * LONGITUDINAL
    post(x, y, 7.4, 7.85, 13.6, night, 48)
    post(x, y, 7.85, 7.96, 13.28, petrol, 48)
    for i in range(48):
        a, b = tau * i / 48, tau * (i + 1) / 48
        face(
            [(x + r * cos(t), y + r * sin(t), 7.98) for r, t in [(10, a), (10.5, a), (10.5, b), (10, b)]],
            snow,
        )
        if i % 4 == 0:
            post(x + 12.5 * cos(a), y + 12.5 * sin(a), 7.96, 8.16, 0.19, warm, finish="Amber")
    for dx in (-2.2, 2.2):
        slab(x + dx, y, 7.99, 1.2, 8, 0.05, gold)
    slab(x, y, 7.99, 3.3, 1.18, 0.05, gold)
    flush("Helipad")
    x, y = -4, 100 * LONGITUDINAL
    for j in range(5):
        slab(x, y - 6.9 + 0.39 * j, 7.59 + 0.184 * j, 2.06, 0.44, 0.21, zinc)
    for d in (-1, 1):
        rod((x + d, y - 7.12, 8.64), (x + d, y - 4.98, 9.55), 0.066, graphite, 8)
        for dy in (-7.06, -5.08):
            h = 7.52 + 0.425 * (dy + 7.06)
            post(x + d, y + dy, h, h + 1.13, 0.055, graphite, 8)
    slab(x, y - 3.33, 9.55, 1.31, 0.16, 2.12, night)
    slab(x, y - 3.425, 9.57, 1.07, 0.083, 1.97, petrol)
    slab(x + 0.4, y - 3.49, 9.52, 0.075, 0.08, 0.38, gold)
    for a, b, r, t, c in [
        (7.4, 8.5, 5, 5, steel),
        (8.5, 14, 3.4, 2.9, snow),
        (14, 18, 2.9, 2.5, orange),
        (18, 23, 2.5, 2, snow),
        (23, 24, 2.4, 3.5, night),
        (24, 24.3, 3.5, 3.5, shell),
        (24.3, 27.4, 1.9, 1.9, warm),
        (27.4, 28, 2.5, 2.5, night),
        (28, 30.3, 2.5, 0.25, orange),
    ]:
        post(x, y, a, b, r, c, 24, t, finish="Amber" if c == warm else "Paint")
    for i in range(16):
        a, b = tau * i / 16, tau * (i + 1) / 16
        post(x + 1.94 * cos(a), y + 1.94 * sin(a), 24.3, 27.4, 0.085, night)
        post(x + 3.24 * cos(a), y + 3.24 * sin(a), 24.3, 25.48, 0.052, night)
        rod(
            (x + 3.24 * cos(a), y + 3.24 * sin(a), 25.48),
            (x + 3.24 * cos(b), y + 3.24 * sin(b), 25.48),
            0.061,
            night,
        )
    for z in (10, 15, 20):
        slab(x, y - (3.4 - (z - 8.5) * 0.096), z, 0.82, 0.35, 1.37, night)
    post(x, y, 30.3, 32, 0.073, steel)
    flush("Beacon")


def tunnel(border, country_b=False):
    length = 24 if border else 6
    start = -length / 2

    # Both sockets have the same radius and the same angular key.
    def pt(a, y, r):
        return (r * sin(a), y, 2.3 + r * cos(a))

    def panel(a, b, y, d, r, thickness, color, finish="Paint"):
        loft(
            *[
                [pt(t, v, r + dr) for t, dr in [(a, 0), (a, thickness), (b, thickness), (b, 0)]]
                for v in (y, y + d)
            ],
            color,
            finish,
        )

    for j in range(int(start), int(-start), 2):
        for i in range(-12, 12):
            a, b = i * 0.17, (i + 1) * 0.17
            panel(a, b, j, 2, 5.48, 0.32, night)
            panel(
                a + 0.003,
                b - 0.003,
                j + 0.018,
                1.964,
                5.4,
                0.09,
                ["9cabb6", "afbbc3", "b7c4cb", "a3b1bd"][(i + j // 2) % 4],
            )
        for s in (-1, 1):
            slab(s * 4.29, j + 1, 0.18, 1.08, 1.99, 0.36, zinc)
            slab(s * 3.8, j + 1, 0.36, 0.08, 1.99, 0.04, gold)
            for i in range(3):
                rod((s * 4.93, j, 0.56 + 0.12 * i), (s * 4.93, j + 2, 0.56 + 0.12 * i), 0.056, steel, 8)
    slab(0, 0, -0.16, 9.7, length, 0.32, asphalt)
    flush("SegmentalLining").scale.x = 1.25
    for s in (-1, 1):
        for i in range(4):
            a = 1.13 + 0.17 * i
            panel(s * a, s * (a + 0.17), start, length, 5.315, 0.1, night)
        for a in (1.122, 1.816):
            panel(s * (a - 0.01), s * (a + 0.01), start, length, 5.24, 0.15, zinc)
        for a in (1.03, 1.88):
            panel(s * (a - 0.046), s * (a + 0.046), start, length, 5.31, 0.15, night)
            for da in (-0.046, 0.046):
                panel(s * (a + da - 0.007), s * (a + da + 0.007), start, length, 5.21, 0.18, steel)
            for j in range(int(start), int(-start), 2):
                panel(s * (a - 0.012), s * (a + 0.012), j + 0.1, 1.8, 5.27, 0.045, ice, "LED")
    flush("RecessedLED").scale.x = 1.25
    rng = Random(170)
    # Wave, breaking foam, and a second luminous aurora ribbon. Linear-light interpolation
    # brings both shores to the same pearl-white seam at the neutral section.
    sea = [night, "104166", "08648e", "0baaaa", "4ff7cd", "e2ffff"]
    fire = ["301640", "622252", "b83564", "f7523d", "ffab35", "fff4be"]
    pearl = ["687c96", "92a9bd", "c3d4e2", "e2eef3", "fffefa", "ffffff"]
    for j in range(length * 8):
        if j and j % 48 == 0:
            rng.seed(170)
        v = start + (j + 0.5) / 8
        t = (v - start) * tau / 6
        for k in range(28):
            h = 27 - k
            swell = 9 + 3.6 * sin(t) + 2 * sin(2 * t + 0.3)
            glow = 18 + 4 * sin(t - 0.83) + 1.65 * sin(3 * t)
            d = h - swell
            band = 0 if d > 1 else 5 if d > -0.55 else 3 if d > -2.6 else 2 if d > -5 else 1
            if h > swell + 1:
                band = max(band, int(5 - min(5, abs(h - glow) * 0.85)))
                if rng.random() < 0.045:
                    band = 5
            if k in (0, 27):
                band = 4
            coast = fire if country_b or (border and v > 0) else sea
            blend = max(0, 1 - abs(v) / 4) ** 2 if border else 0
            tone = rng.uniform(0.78, 1)
            color = [tone * ((1 - blend) * a + blend * b) for a, b in zip(rgb(coast[band]), rgb(pearl[band]))]
            # Half-pitch tesserae preserve fine leaf points and the stem at the centre of the panel.
            u, w = (abs(v) - 4.5) * 8, h - 13.5
            detail = border and u * u + w * w < 12.1**2
            n = 2 if detail else 1
            for row in range(n):
                for col in range(n):
                    dx = (col + 0.5) / n - 0.5
                    dz = (row + 0.5) / n - 0.5
                    a = 1.13 + (k + 0.5 - dz) * 0.68 / 28
                    glaze = color
                    if detail:
                        x = u + (dx if v > 0 else -dx)
                        y = w + dz
                        r = sqrt(x * x + y * y)
                        if r <= 11.7:
                            crimson = (
                                inside_motif(maple, x * 1.55, 16 - y * 1.55)
                                if v < 0
                                else ((y < 0) != (r <= 7.6))
                            )
                            pigment = "e33238" if crimson else "fffaf1"
                            if r > 10.65:
                                pigment = "a6bbc2" if r < 11.2 else night
                            glaze = [tone * c for c in rgb(pigment)]
                    for s in (-1, 1):
                        face(
                            [
                                pt(s * (a + da / n), v + dx / 8 + dy / n, 5.277)
                                for da, dy in [
                                    (-0.01145, -0.059),
                                    (0.01145, -0.059),
                                    (0.01145, 0.059),
                                    (-0.01145, 0.059),
                                ]
                            ],
                            glaze,
                            "Ceramic",
                        )
    flush("AuroraTransition" if border else "SeaMosaic").scale.x = 1.25
    if border:
        for i in range(-24, 24):
            panel(i * 0.085, (i + 1) * 0.085, -0.15, 0.3, 5.14, 0.09, snow)
            panel(i * 0.085, (i + 1) * 0.085, -0.033, 0.066, 5.126, 0.018, ice, "LED")
        flush("NeutralSeam").scale.x = 1.25


modules = {
    "checkpoint": checkpoint,
    "perimeter": perimeter,
    "island": island,
    "viaduct": viaduct,
    "lining": lambda: tunnel(False),
    "lining-b": lambda: tunnel(False, True),
    "border": lambda: tunnel(True),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material("Paint", 0.54, 0.13)
    material("Curtain", 0.15, 0.32)
    material("Alloy", 0.32, 0.76)
    material("Go", 0.3, 0, 2)
    material("Stop", 0.3, 0, 2)
    material("Glaze", 0.13, 0.56)
    material("Ceramic", 0.24, 0)
    for finish in ("Weave", "Roadbed", "Larch", "Paving", "Formwork"):
        material(finish, 0.7, 0)
    material("Snow", 0.85, 0)
    material("Amber", 0.22, 0, 5)
    material("LED", 0.22, 0, 4)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    out = Path(args[0])
    selected = args[1:] if len(args) > 1 else list(modules.keys())
    for key in selected:
        build = modules[key]
        reset()
        build()
        bpy.ops.export_scene.gltf(
            filepath=str(out / f"polar-{key}.glb"),
            export_format="GLB",
            export_yup=True,
            export_vertex_color="ACTIVE",
            export_texcoords=True,
            export_normals=True,
            export_extras=True,
        )
