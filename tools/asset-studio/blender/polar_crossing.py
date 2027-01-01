"""Issue 611. Metres, Z up, approach from -Y. See docs/landscape/polar-crossing-kit.md."""

from math import cos, pi, sin, sqrt, tau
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
    if emit:
        # The two lamp families use constant emission (portable glTF emissiveFactor).
        shader.inputs["Emission Color"].default_value = (*rgb(warm if name == "Amber" else ice), 1)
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
    slots = sorted(set(finishes))
    for slot in slots:
        mesh.materials.append(bpy.data.materials[slot])
    tint = mesh.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="CORNER")
    uv = mesh.uv_layers.new(name="Metres")
    for poly, color, finish in zip(mesh.polygons, colors, finishes):
        poly.material_index = slots.index(finish)
        normal = poly.normal
        a = normal.orthogonal().normalized()
        b = normal.cross(a)
        for k in poly.loop_indices:
            tint.data[k].color = (*color, 1)
            v = mesh.vertices[mesh.loops[k].vertex_index].co
            uv.data[k].uv = (v.dot(a), v.dot(b))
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


def text(label, x, y, z, width, height, color, side=False):
    font = bpy.data.curves.new("Cut letters", "FONT")
    font.body, font.align_x, font.align_y = label, "CENTER", "CENTER"
    font.resolution_u = 3
    obj = bpy.data.objects.new("Stencil", font)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    for poly in mesh.polygons:
        points = []
        for i in poly.vertices:
            v = mesh.vertices[i].co
            dx, dz = v.x * width / obj.dimensions.x, v.y * height / obj.dimensions.y
            points.append((x, y + dx, z + dz) if side else (x + dx, y, z + dz))
        face(points, color)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(font)


def checkpoint():
    # The raised island occupies only the shoulder. Arm is independently hinged.
    slab(-3, 0, 0.12, 4.6, 12, 0.24, zinc, 0.85)
    slab(-3, 0, 0.25, 4.42, 11.8, 0.04, shell, 0.8)
    for y in (-4.75, 3.7, 4.5):
        post(-1.12, y, 0.27, 1.15, 0.118, gold)
        post(-1.12, y, 0.79, 0.92, 0.121, night)
    flush("Plinth")
    slab(-3, 0, 0.48, 3.52, 4.05, 0.42, night, 0.36)
    slab(-3, 0, 1.86, 3.4, 4, 2.76, petrol, 0.35)
    for i in range(23):
        slab(-1.286, -1.63 + i * 0.147, 0.95, 0.05, 0.046, 0.75, jade)
    for i in range(18):
        slab(-4.25 + i * 0.147, -2.012, 0.95, 0.05, 0.046, 0.75, jade)
    for z, h, c in [(1.36, 0.105, zinc), (1.47, 0.1, orange), (2.96, 0.16, night), (3.11, 0.09, snow)]:
        slab(-3, 0, z, 3.56, 4.15, h, c, 0.38)
    slab(-3, 0, 2.21, 3.48, 4.06, 1.36, glass, 0.36, "Glaze")
    for s in (-1, 1):
        for i in (-1.38, -0.46, 0.46, 1.38):
            slab(-3 + s * 1.75, i, 2.22, 0.07, 0.07, 1.42, zinc)
        for i in (-1.21, -0.42, 0.42, 1.21):
            slab(-3 + i, s * 2.04, 2.22, 0.07, 0.07, 1.42, zinc)
    slab(-1.105, 0, 1.42, 0.54, 1.8, 0.075, shell, 0.035)
    slab(-1.22, -0.86, 1.73, 0.16, 0.18, 0.38, night)
    slab(-1.13, -0.86, 1.74, 0.025, 0.125, 0.09, ice, finish="LED")
    slab(-3, 2.04, 1.56, 1.03, 0.15, 2.58, zinc)
    slab(-3, 2.13, 2.09, 0.85, 0.05, 1.15, glass)
    flush("CustomsBooth")
    for y in (-1.4, 1.4):
        rod((-3, y, 3.18), (-1.2, y, 4.85), 0.17, steel)
        rod((-3, y, 3.18), (-4.8, y, 4.85), 0.14, steel)
        rod((-1.7, y, 4.35), (2.7, y, 4.89), 0.09, steel)
    for z, w, d, h, c in [
        (4.92, 10, 6.3, 0.16, night),
        (5.08, 10.12, 6.42, 0.2, orange),
        (5.27, 10.16, 6.46, 0.21, snow),
        (5.41, 9.88, 6.18, 0.08, steel),
    ]:
        slab(-0.42, 0, z, w, d, h, c, 0.64)
    for i in range(18):
        slab(-4.68 + 0.5 * i, 0, 5.47, 0.04, 5.66, 0.05, zinc)
    for y in (-2.52, 0, 2.52):
        slab(1.5, y, 4.824, 5, 0.105, 0.04, warm, finish="Amber")
    flush("WeatherCanopy")
    slab(-3, -2.34, 3.82, 4.12, 0.18, 1.06, snow, 0.07)
    slab(-3, -2.44, 3.82, 3.99, 0.04, 0.94, petrol)
    text("CUSTOMS", -3, -2.468, 4.02, 2.84, 0.28, snow)
    text("DOUANE", -3, -2.468, 3.61, 2.44, 0.245, snow)
    for x in (-4.68, -1.32):
        slab(x, -2.47, 3.82, 0.07, 0.04, 0.7, gold)
        post(x, -2.34, 4.3, 4.88, 0.045, zinc)
    flush("BilingualSign")
    slab(-0.94, -3.72, 0.88, 0.44, 0.5, 1.25, orange, 0.09)
    rod((-0.94, -4.05, 1.32), (-0.94, -3.45, 1.32), 0.185, night, 16)
    post(-0.94, -3.72, 1.5, 1.63, 0.095, warm, finish="Amber")
    flush("GateDrive")
    slab(1.56, -4.1, 1.32, 5.25, 0.105, 0.156, snow)
    for i in range(9):
        slab(-0.56 + 0.55 * i, -4.1, 1.32, 0.265, 0.112, 0.162, red)
    # Meshopt recentres each mesh. Keep the physical pivot on its own transform.
    hinge = bpy.data.objects.new("GateHinge", None)
    bpy.context.collection.objects.link(hinge)
    hinge.location = (-0.94, -4.1, 1.32)
    arm = flush("DropArm", hinge.location)
    arm.parent = hinge
    arm.location = (0, 0, 0)
    for i, y in enumerate((-4.15, 4.15)):
        x = -4.78
        post(x, y, 0.27, 0.63, 0.18, steel)
        post(x, y, 0.63, 6.94, 0.071, zinc, 12, 0.038)
        post(x, y, 6.94, 7.06, 0.079, gold)
        for j in range(16):
            for k, c in enumerate(([red, snow, red], [petrol, snow, jade])[i]):

                def flag(u, v, x=x, y=y):
                    return (
                        x - u * 1.86,
                        y + 0.18 * sin(8 * u),
                        6.78 - v * 0.99 - 0.18 * u + 0.085 * sin(6 * u),
                    )

                face([flag(u / 16, v / 3) for u, v in [(j, k), (j + 1, k), (j + 1, k + 1), (j, k + 1)]], c)
    flush("TwinFlags")
    for y in (-5.07, 5.07):
        post(-4.42, y, 0.27, 0.88, 0.18, night)
        post(-4.42, y, 0.88, 4.18, 0.085, steel)
        rod((-4.42, y, 4.16), (-3.43, y, 4.64), 0.066, steel)
        slab(-3.25, y, 4.68, 0.82, 0.39, 0.16, night, 0.13)
        slab(-3.25, y, 4.58, 0.72, 0.31, 0.06, warm, 0.1, "Amber")
    flush("ApproachLights")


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
        slab(s * 4.64, 0, 16.057, 0.15, 160, 0.012, snow)
        slab(s * 6.8, 0, 15.41, 0.32, 160, 0.25, petrol)
    flush("BoxGirder")
    for s in (-1, 1):
        x = s * 5.4
        slab(x, 0, 16.38, 0.48, 160, 0.76, zinc)
        for i in range(40):
            slab(x, -78 + 4 * i, 17.16, 0.14, 0.12, 1.02, steel)
        for i in range(4):
            slab(x, 0, 16.84 + 0.23 * i, 0.095, 160, 0.09, shell)
        slab(x, 0, 17.63, 0.16, 160, 0.1, orange)
    flush("WindParapets")
    for s in (-1, 1):
        x = s * 4.52
        post(x, 0, -4, 1.1, 2.77, steel, 12)
        post(x, 0, 1.1, 12.46, 2.05, zinc, 12, 1.45)
        rod((x, 0, 8.6), (s * 6.47, 0, 15.88), 1.37, shell, 8, 1)
    slab(0, 0, 12.54, 13.9, 4.6, 1.68, shell, 0.52)
    flush("MarinePiers")
    for s in (-1, 1):
        for z, top, r, r2, c in [
            (-1, 0.58, 3.96, 3.96, night),
            (0.58, 1, 3.96, 3.7, orange),
            (1, 2.75, 3.7, 2.24, zinc),
            (2.75, 3.14, 2.24, 2.24, shell),
        ]:
            post(s * 4.52, 0, z, top, r, c, 16, r2)
    flush("IceCollars")
    for s in (-1, 1):
        rod((s * 6.5, 0, 15), (s * 3.4, 0, 52), 1.3, shell, 8, 0.74)
        rod((s * 3.4, 0, 52), (s * 3.1, 0, 55.5), 0.74, orange, 8, 0.66)
        post(s * 3.1, 0, 55.5, 55.79, 0.28, warm, finish="Amber")
        for j in (-1, 1):
            for i in range(10):
                z = 34 + 1.86 * i
                y = j * (17 + i * 6.5)
                rod((s * (6.5 - (z - 15) * 3.1 / 37), 0, z), (s * 6.29, y, 16.19), 0.095, snow, 6)
                slab(s * 6.29, y, 16.22, 0.59, 1.36, 0.51, steel)
    rod((-4.9, 0, 34), (4.9, 0, 34), 0.8, shell, 8)
    flush("FanStays")


def ramp(y):
    t = min(1, max(0, (y + 130) / 168))
    # Keep the sea horizon out of the portal sightline, with parallel end sockets.
    bend = 14 * sin(pi * (y - 38) / 92) ** 2 if y > 38 else 0
    return -12 * cos(pi * t) + bend, 16.05 - (y + 130) * 0.058 - max(0, y - 38) * 0.05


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
            for j in range(8):
                v = y + rng.uniform(0, 4)
                a = rng.uniform(1.2, 7)
                r = rng.uniform(0.98, 2.26)
                u = bank(v, s) + s * a
                z = 7.35 - a * 1.16
                angle = rng.random() * tau
                loop = [
                    (
                        u + r * cos(angle + k * tau / 5),
                        v + r * sin(angle + k * tau / 5),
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
    flush("ArmoredSkirt")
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
    flush("IceDeflector")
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
                (4.67, 0.012, 0.065, snow),
                (5.4, 0.83, 0.09, orange),
                (5.38, 0.52, 0.09, steel),
            ]:
                rod(point(y, d, h), point(y + 4, d, h), r, c, 6)
            if y < 38 and y % 16 == 14:
                x, v, z = point(y, 5.68, 0)
                post(x, v, z + 1, z + 5, 0.075, steel)
                rod((x, v, z + 5), (x - s * 0.83, v, z + 5.36), 0.08, steel, 6)
                slab(x - s * 0.85, v, z + 5.33, 0.64, 0.24, 0.08, warm, finish="Amber")
    flush("DescendingRamp")
    # Vault leaves the approach exposed. Its rear socket continues below the waterline on site.
    for y in range(38, 130, 4):
        for i in range(24):

            def arch(v, i=i):
                x, z = ramp(v)
                return [
                    (x + r * cos(t * pi / 24), v, z + 2.3 + r * sin(t * pi / 24))
                    for r, t in [(5.4, i), (6.2, i), (6.2, i + 1), (5.4, i + 1)]
                ]

            loft(arch(y), arch(y + 4), shell if i % 4 else zinc)
        for s in (-1, 1):

            def wall(v, s=s):
                x, z = ramp(v)
                return [(x + s * d, v, z + h) for d, h in [(5.4, 0), (5.4, 2.3), (6.2, 2.3), (6.2, 0)]]

            loft(wall(y), wall(y + 4), shell)
    for s in (-1, 1):
        for v in (38, 41, 45):

            def lip(t, s=s, v=v):
                a = pi * t / 24
                return (ramp(v)[0] + s * 5.74 * cos(a), v, ramp(v)[1] + 2.3 + 5.74 * sin(a))

            for i in range(12):
                rod(lip(i), lip(i + 1), 0.51, orange if v == 38 else petrol, 8)
            post(ramp(v)[0] + s * 5.74, v, ramp(v)[1], ramp(v)[1] + 2.3, 0.51, orange if v == 38 else petrol)
        for v in range(38, 130, 4):
            rod(
                (ramp(v)[0] + s * 4.7, v, ramp(v)[1] + 4.73),
                (ramp(v + 4)[0] + s * 4.7, v + 4, ramp(v + 4)[1] + 4.73),
                0.068,
                ice,
                6,
                finish="LED",
            )
    flush("PortalVault")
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
    for x, y, w, d in [(-22, 7, 15, 19), (22, -44, 23, 56), (-29, -46, 10, 43), (-12, 72, 12, 27)]:
        slab(x, y, 7.46, w, d, 0.12, shell, 1.1)
        for side in (-1, 1):
            slab(x + side * (w / 2 - 0.62), y, 7.54, 0.12, d - 1, 0.025, gold)
        for j in range(1, int(d / 4)):
            slab(x, y - d / 2 + 4 * j, 7.53, w - 0.3, 0.04, 0.02, zinc)
    for x, y, w, d in [(-21, 7, 11, 14), (22, -34, 12, 24)]:
        slab(x, y, 8.9, w, d, 2.8, petrol, 0.58)
        slab(x, y, 10.42, w + 0.4, d + 0.4, 0.25, orange, 0.66)
        slab(x, y, 10.68, w + 0.53, d + 0.53, 0.28, snow, 0.68)
        for i in range(6):
            slab(x - 4 + i * 1.6, y, 10.95, 1.2, d - 2, 0.26, steel)
        for side in (-1, 1):
            for j in range(5):
                slab(x + side * w / 2, y, 8.2 + 0.35 * j, 0.2, d - 2, 0.17, zinc)
    for x, y, s in [(-18, 37, -1), (-21, 7, -1), (22, -34, 1), (-12, 72, -1)]:
        end = bank(y, s) - s * 4
        slab((x + end) / 2, y, 7.46, abs(end - x), 3.8, 0.06, steel)
    for x, y in [(-29, -46), (-12, 72), (22, -59)]:
        for j in range(3):
            post(x, y - 5 + j * 5, 7.52, 9.26, 1.94, steel, 16)
            post(x, y - 5 + j * 5, 9.26, 9.59, 2.14, shell, 16)
            for i in range(7):
                slab(x, y - 5 + j * 5 + (i - 3) * 0.43, 9.62, 2.95, 0.17, 0.12, night)
    flush("ServiceApron")
    x, y = -18, 37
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
    x, y = -4, 100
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
    flush("SegmentalLining")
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
    flush("RecessedLED")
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
            for s in (-1, 1):
                a = 1.13 + (k + 0.5) * 0.68 / 28
                face(
                    [
                        pt(s * (a + da), v + dy, 5.277)
                        for da, dy in [
                            (-0.01145, -0.059),
                            (0.01145, -0.059),
                            (0.01145, 0.059),
                            (-0.01145, 0.059),
                        ]
                    ],
                    color,
                    "Ceramic",
                )
    flush("AuroraTransition" if border else "SeaMosaic")
    if border:
        for i in range(-24, 24):
            panel(i * 0.085, (i + 1) * 0.085, -0.15, 0.3, 5.14, 0.09, snow)
            panel(i * 0.085, (i + 1) * 0.085, -0.033, 0.066, 5.126, 0.018, ice, "LED")
        flush("NeutralSeam")


modules = {
    "checkpoint": checkpoint,
    "island": island,
    "viaduct": viaduct,
    "lining": lambda: tunnel(False),
    "lining-b": lambda: tunnel(False, True),
    "border": lambda: tunnel(True),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material("Paint", 0.54, 0.13)
    material("Glaze", 0.13, 0.56)
    material("Ceramic", 0.24, 0.18)
    material("Amber", 0.22, 0, 5)
    material("LED", 0.22, 0, 4)


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[3] / "public/models/world"
    for key, build in modules.items():
        reset()
        build()
        bpy.ops.export_scene.gltf(
            filepath=str(out / f"polar-{key}.glb"),
            export_format="GLB",
            export_yup=True,
            export_vertex_color="ACTIVE",
            export_texcoords=False,
            export_normals=True,
            export_extras=True,
        )
