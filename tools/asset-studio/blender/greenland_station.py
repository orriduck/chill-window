"""Greenland coastal stop. Blender X across, Y along, Z above rail, metres.
blender -b -t 2 --python-exit-code 1 -P tools/asset-studio/blender/greenland_station.py
Run from the repository root with node on PATH. Only this GLB is built.
"""

from math import cos, pi, sin
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
white, steel, dark, concrete = 'eceae1', '8c9fa9', '293b48', 'c1c3c2'
oak, honey, amber = 'ba7943', 'e1a66c', 'f7b54b'
palette = {'Nuuk': 'b9382d', 'Sisimiut': 'e89d1c', 'Qaqortoq': '245eaa', 'Paamiut': '50816b', 'Tasiilaq': '287f99'}


def linear(hexrgb):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(hexrgb)) + (1,)


def material(name, color, roughness, metal=0, alpha=1, lit=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = linear(color)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Alpha'].default_value = alpha
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    if lit:
        bsdf.inputs['Emission Color'].default_value = (1, 0.52, 0.18, 1)
        bsdf.inputs['Emission Strength'].default_value = 1
    m.use_backface_culling = alpha == 1
    return m


stone = material('Mineral', 'ffffff', 0.78)
alloy = material('PowderCoat', 'ffffff', 0.36, 0.32)
enamel = material('CoastalEnamel', palette['Nuuk'], 0.3, 0.24)
timber = material('Larch', 'ffffff', 0.65)
glass = material('InsulatedGlass', '71b5c9', 0.15, 0.18, 0.21)
light = material('WarmLED', 'ffdc99', 0.38, lit=True)


def root(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


parts = []


class Part:
    """Batch by construction trade. Shift the section centre to the Track 1 datum."""

    def __init__(self, parent, name, mat):
        parts.append(self)
        self.smooth = set()
        self.barrels = {}
        self.parent, self.name, self.mat = parent, name, mat
        self.verts, self.faces, self.colors = [], [], []

    def face(self, points, color='ffffff'):
        i = len(self.verts)
        self.verts.extend((x - 2.1, y, z) for x, y, z in points)
        self.faces.append(tuple(range(i, len(self.verts))))
        self.colors.append(linear(color))

    def loft(self, a, b, color='ffffff', caps=True):
        if caps:
            self.face(a[::-1], color)
            self.face(b, color)
        for i in range(len(a)):
            self.face([a[i - 1], a[i], b[i], b[i - 1]], color)

    def box(self, x, y, z, w, d, h, color='ffffff'):
        def ring(k):
            return [(x + i * w / 2, y + j * d / 2, z + k * h / 2) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]

        self.loft(ring(-1), ring(1), color)

    def beam(self, a, b, w, d, color, taper=1):
        # Cross-section in the plane of the arch, then perpendicular to it.
        axis = (Vector(b) - Vector(a)).normalized()
        u = Vector((0, 1, 0) if abs(axis.y) < 0.98 else (1, 0, 0)).cross(axis).normalized() * (w / 2)
        v = axis.cross(u).normalized() * (d / 2)
        offsets = [-u - v, u - v, u + v, -u + v]
        self.loft([Vector(a) + r for r in offsets], [Vector(b) + r * taper for r in offsets], color)

    def surface(self, points, polygons, color):
        # Share the ring vertices only along the barrel. Flat caps have independent normals.
        start = len(self.verts)
        self.verts.extend((x - 2.1, y, z) for x, y, z in points)
        for poly in polygons:
            self.smooth.add(len(self.faces))
            self.faces.append(tuple(start + i for i in poly))
            self.colors.append(linear(color))

    def pile(self, x, y, bottom, top, radius, color, flare=1):
        count = 24

        def ring(z, r):
            return [(x + r * cos(t * 2 * pi / count), y + r * sin(t * 2 * pi / count), z) for t in range(count)]

        a, b = ring(bottom, radius), ring(top, radius * flare)
        self.face(a[::-1], color)
        self.face(b, color)
        # Unwrap the full circumference with a single seam at the back.
        offset = (round(x * 2) + round(y / 24)) % 4
        for i in range(count):
            self.barrels[len(self.faces) + i] = (offset + 4 * i / count, offset + 4 * (i + 1) / count)
        self.surface(
            a + b, [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)], color
        )

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        uv = mesh.uv_layers.new()
        tint = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
        for face, color in zip(mesh.polygons, self.colors):
            face.use_smooth = face.index in self.smooth
            drop = max(range(3), key=lambda i: abs(face.normal[i]))
            a, b = ((1, 2), (0, 2), (0, 1))[drop]
            for j in face.loop_indices:
                xyz = self.verts[mesh.loops[j].vertex_index]
                x, y, z = xyz
                u, v = xyz[a], xyz[b]
                tone = 1
                if face.index in self.barrels:
                    left, right = self.barrels[face.index]
                    u = left if j - face.loop_start in (0, 3) else right
                    tone = min(1, max(0.54, 0.57 + (z + 9) * 0.087))
                elif self.name in ('PloughedBanks', 'PierDrifts', 'EntranceDrifts'):
                    u, v = x, y
                elif self.mat == enamel:
                    # Lighten the foot of the coated panels at snow and platform level.
                    frost_line = z < -9.2 or 0.86 < z < 1.05
                    tone = 0.89 if not frost_line else 1
                tint.data[j].color = tuple(c * tone for c in color[:3]) + (1,)
                uv.data[j].uv = (u, v)
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = self.parent


station, span = root('PolarStation'), root('PolarSpan')
deck = Part(station, 'Platforms', stone)
piers = Part(station, 'StationPiles', stone)
ribs = Part(station, 'CanopyRibs', alloy)
shell = Part(station, 'SnowRoofAndCladding', enamel)
wood = Part(station, 'SoffitAndSeats', timber)
panes = Part(station, 'WindbreakAndConcourse', glass)
core = Part(station, 'StairAndLift', alloy)
shelter = Part(station, 'WaitingShelters', alloy)
led = Part(station, 'LinearLights', light)
girder = Part(span, 'BoxGirder', stone)
legs = Part(span, 'TwinPiles', stone)
railings = Part(span, 'IceParapets', alloy)


def foundation(part, x, y, top, r):
    part.pile(x, y, -11, -8.85, r * 0.78, dark)
    part.pile(x, y, -9.48, -9.04, r * 1.32, steel)
    part.pile(x, y, -9.08, -8.93, r * 1.37, dark)
    part.pile(x, y, -8.93, top, r, concrete, 0.89)
    part.pile(x, y, top - 0.52, top, r * 0.96, white, 1.36)


def bridge(part, supports, length, width):
    # Identical running surface and keel through both joints. Underside flares at the shoulders.
    outline = [
        (-width, -0.55),
        (width, -0.55),
        (width, -0.86),
        (4, -1.22),
        (3.25, -2.13),
        (-3.25, -2.13),
        (-4, -1.22),
        (-width, -0.86),
    ]
    part.loft([(x, -length / 2, z) for x, z in outline], [(x, length / 2, z) for x, z in outline], concrete)
    for y in range(12 - length // 2, length // 2, 24):
        supports.box(0, y, -2.65, 7.5, 2.4, 0.66, concrete)
        for s in (-1, 1):
            foundation(supports, s * 2.48, y, -2.98, 0.77)
            supports.box(s * 2.48, y, -2.225, 1.48, 1.45, 0.19, dark)
            if width > 6:
                supports.beam((s * 2.75, y, -5.4), (s * 7.7, y, -1.02), 0.83, 1.45, concrete, 0.78)


bridge(deck, piers, 216, 9.35)
bridge(girder, legs, 24, 5.5)
for s in (-1, 1):
    railings.box(5.24 * s, 0, -0.19, 0.42, 24, 0.72, white)
    railings.box(5.25 * s, 0, 0.19, 0.3, 24, 0.09, dark)
    for y in range(-11, 12, 2):
        railings.beam((5.18 * s, y, 0.22), (5.4 * s, y, 1.34), 0.11, 0.115, steel)
    for i in range(6):
        railings.box((5.2 + 0.036 * i) * s, 0, 0.32 + 0.18 * i, 0.085, 24, 0.145, white if i < 5 else dark)


def arch(x):
    return 8.73 - 3.65 * (x / 16) ** 2


def end(x):
    return 40 - 16 * (x / 16) ** 2


def roof():
    def strip(part, a, b, low, high, color, inset=0):
        def section(x):
            reach, h = end(x) - inset, arch(x)
            return [(x, -reach, h + low), (x, reach, h + low), (x, reach, h + high), (x, -reach, h + high)]

        part.loft(section(a), section(b), color)

    def edge(x, side, offset):
        return (x, side * end(x), arch(x) + offset)

    def rib_section(x, y):
        return [(x, y + d, arch(x) + h) for d, h in [(-0.14, -0.48), (0.14, -0.48), (0.14, -0.10), (-0.14, -0.10)]]

    # The tips sweep back 16 m. A parallel reveal runs below the rolled white edge.
    for i in range(-32, 32):
        a, b = i / 2, (i + 1) / 2
        strip(shell, a, b, 0, 0.33, 'ffffff')
        strip(wood, a, b, -0.125, 0.005, (oak, honey, 'd49357')[i % 3], 0.12)
        for s in (-1, 1):
            ribs.beam(edge(a, s, 0.29), edge(b, s, 0.29), 0.13, 0.17, white)
            ribs.beam(edge(a, s, 0.015), edge(b, s, 0.015), 0.12, 0.17, dark)
            led.beam(edge(a, s, 0.13), edge(b, s, 0.13), 0.045, 0.18, 'ffffff')
    for x in range(-15, 16):
        shell.box(x, 0, arch(x) + 0.355, 0.046, 2 * end(x), 0.083, 'dbdbdb')
    for y in range(-36, 37, 6):
        post_y = 10.99 if y == 12 else y
        reach = min(16, int(4 * (40 - abs(y)) ** 0.5))
        ribs.face(rib_section(-reach, y)[::-1], white)
        ribs.face(rib_section(reach, y), white)
        for x in range(-reach, reach, 2):
            ribs.loft(rib_section(x, y), rib_section(x + 2, y), white, caps=False)
        for s in (-1, 1):
            ribs.box(7.7 * s, post_y, 2.8, 0.34, 0.4, 3.68, white)
            ribs.box(7.7 * s, post_y, 1.23, 0.47, 0.54, 0.54, dark)
            for tip in (4.35, min(11.6, reach)):
                ribs.beam((7.7 * s, post_y, 4.45), (tip * s, y, arch(tip) - 0.34), 0.34, 0.38, white, 0.64)
    for s in (-1, 1):
        for x in (4.25, 6.85, 10.25, 13.5):
            length = end(x) * 2 - 1
            ribs.box(s * x, 0, arch(x) - 0.18, 0.18, length, 0.12, dark)
            led.box(s * x, 0, arch(x) - 0.26, 0.11, length, 0.053)


def platform(s):
    deck.box(6.56 * s, 0, 0.205, 5.52, 216, 1.51, 'a3aaad')
    deck.box(4.1 * s, 0, 0.88, 0.6, 216, 0.16, white)
    deck.box(4.48 * s, 0, 0.97, 0.29, 216, 0.02, amber)
    deck.box(3.84 * s, 0, 0.97, 0.058, 216, 0.02, dark)
    for y in range(-105, 108, 3):
        deck.box(6.98 * s, y, 0.964, 4.66, 0.028, 0.008, steel)
    deck.box(9.35 * s, 0, 0.27, 0.14, 216, 0.86, dark)
    # Tactile warning ribs beside the waiting rooms.
    for y in range(-36, 36, 3):
        for i in (-1, 0, 1):
            deck.box((4.48 + i * 0.084) * s, y + 1.5, 0.986, 0.041, 2.96, 0.012, 'ffd376')
    for e in (-1, 1):
        # Continuous sill and cap, with an open centre leading into the hall.
        panes.box(9.13 * s, e * 63, 2.09, 0.048, 90, 2.06)
        for z in (1.07, 3.13):
            ribs.box(9.13 * s, e * 63, z, 0.16, 90, 0.14, dark)
        for z in (1.73, 1.85):
            ribs.box(9.13 * s, e * 63, z, 0.053, 90, 0.044, white)
        for y in range(18, 109, 3):
            ribs.box(9.13 * s, y * e, 2.05, 0.11, 0.105, 2.18, steel)
        ribs.box(6.56 * s, 107.92 * e, 1.57, 5.52, 0.12, 1.22, steel)
        for y in range(45, 108, 15):
            ribs.box(8.84 * s, e * y, 2.88, 0.105, 0.105, 3.84, dark)
            ribs.box(8.29 * s, e * y, 4.75, 1.2, 0.17, 0.11, dark)
            led.box(8.26 * s, e * y, 4.68, 1.07, 0.14, 0.05)


def waiting_room(s, y):
    shelter.box(8 * s, y, 3.91, 2.44, 5.52, 0.18, dark)
    wood.box(8 * s, y, 3.77, 2.32, 5.44, 0.1, honey)
    led.box(7.15 * s, y, 3.69, 0.08, 5.28, 0.06)
    warm_room(s, y)
    for e in (-1, 1):
        for x in (7, 8.95):
            shelter.box(x * s, y + 2.61 * e, 2.41, 0.095, 0.095, 2.9, dark)
        panes.box(7.98 * s, y + 2.61 * e, 2.36, 1.94, 0.045, 2.8)
        shell.box(7 * s, y + 1.89 * e, 1.21, 0.11, 1.44, 0.5)
        panes.box(7 * s, y + 1.89 * e, 2.59, 0.04, 1.44, 2.27)
        shelter.box(7 * s, y + 1.17 * e, 2.4, 0.08, 0.08, 2.88, dark)
        shelter.box(7 * s, y + 1.89 * e, 2.18, 0.053, 1.44, 0.065, white)
    for i in range(6):
        wood.box(8.08 * s + i * 0.092 * s, y - 0.72, 1.42, 0.078, 3.34, 0.09, honey)
        wood.box(8.61 * s, y - 0.72, 1.59 + i * 0.095, 0.078, 3.34, 0.077, oak)
    for k in (-2, -0.72, 0.58):
        shelter.box(8.36 * s, y + k, 1.18, 0.42, 0.13, 0.44, dark)
        shelter.box(8.68 * s, y + k, 1.73, 0.08, 0.13, 0.83, dark)


def hall(s):
    # Floor wraps the real stair opening. Each side has independent street access.
    for y in (-16.7, 16.7):
        for x in (10.15, 13.9):
            foundation(piers, s * x, y, 0.46, 0.48)
    for x, w in ((10.345, 2.05), (13.94, 0.82)):
        deck.box(x * s, 0, 0.71, w, 36, 0.5, concrete)
    for y, d in ((-15, 6), (13.4, 9.2)):
        deck.box(12.45 * s, y, 0.71, 2.16, d, 0.5, concrete)
    deck.box(11.9 * s, -2.25, -10.12, 5.2, 22.5, 0.48, concrete)
    for y in range(-12, 7, 6):
        for x in (9.9, 13.96):
            core.box(s * x, y, -4.72, 0.22, 0.24, 10.72, dark)
    # Five flights, 12 risers per flight, 1.2 m intermediate landings.
    for i in range(5):
        y, z = -12 + 4.4 * i, -9.88 + 2.168 * i
        for step in range(12):
            core.box(
                12.45 * s, y + (step + 0.5) * 3.2 / 12, z + (step + 1) * 2.168 / 12 - 0.1, 2.14, 0.27, 0.2, white
            )
        if i < 4:
            core.box(12.45 * s, y + 3.8, z + 2.048, 2.14, 1.2, 0.24, steel)
        for x in (11.42, 13.48):
            core.beam((x * s, y, z + 1), (x * s, y + 3.2, z + 3.168), 0.07, 0.07, dark)
            core.box(x * s, y, z + 0.5, 0.06, 0.06, 1, dark)
            if i < 4:
                core.box(x * s, y + 3.8, z + 3.168, 0.07, 1.2, 0.07, dark)
    for x in (11.33, 13.58):
        panes.box(x * s, -1.6, 1.48, 0.053, 20.8, 1.04)
        core.box(x * s, -1.6, 2.02, 0.084, 20.8, 0.08, dark)
    panes.box(12.45 * s, -12, 1.48, 2.22, 0.053, 1.04)
    core.box(12.45 * s, -12, 2.02, 2.25, 0.084, 0.08, dark)
    # Curtain wall below the concourse and projecting lift tower.
    for x in (9.83, 14.15):
        panes.box(x * s, -2.25, -4.71, 0.055, 22.5, 10.34)
        for y in range(-13, 10, 2):
            core.box(x * s, y, -4.71, 0.115, 0.09, 10.34, steel)
        for z in (-9.63, -7.03, -4.43, -1.83):
            core.box(x * s, -2.25, z, 0.12, 22.5, 0.12, steel)
    for y in (-13.5, 9):
        panes.box(12 * s, y, -4.71, 4.32, 0.065, 10.34)
        core.box(12 * s, y, -8.58, 0.09, 0.11, 2.6, dark)
        core.box(12 * s, y, -7.28, 4.35, 0.11, 0.14, dark)
    # Recessed, lit portal and paired door pulls on the snow side.
    shell.box(12 * s, -15.1, -7.09, 4.64, 3.55, 0.24)
    led.box(12 * s, -16.72, -7.24, 4.36, 0.075, 0.06)
    for i in (-1, 1):
        core.box((12 + i * 0.13) * s, -13.61, -8.7, 0.055, 0.08, 0.78, white)
        core.box((12 + i * 1.36) * s, -13.57, -8.58, 0.13, 0.16, 2.6, dark)
        core.box((12 + i * 0.66) * s, -13.57, -8.53, 1.3, 0.09, 0.062, white)
    shell.box(11.87 * s, 12.36, -2.68, 4.12, 3.32, 14.4)
    deck.box(11.87 * s, 11.6, -10.12, 4.6, 5.2, 0.48, concrete)
    for k in range(-4, 5):
        shell.box(13.98 * s, 12.36 + k * 0.36, -4.49, 0.13, 0.085, 10.7, 'd6d6d6')
    for z in (-9.88, 0.96):
        for i in (-1, 1):
            core.box(9.79 * s, 12.36 + i * 0.48, z + 1.16, 0.1, 0.935, 2.32, steel)
        led.box(9.71 * s, 12.36, z + 2.45, 0.12, 2, 0.075)
    shell.box(14.15 * s, 0, 0.53, 0.44, 36, 0.88)
    panes.box(14.25 * s, 0, 2.64, 0.08, 36, 3.32)
    shell.box(14.25 * s, 0, 4.86, 0.26, 36, 1.15)
    shell.box(14.25 * s, 0, 1.22, 0.28, 36, 0.54)
    # Wrap the sill with a contrasting return and a narrow shadow joint.
    core.box(14.34 * s, 0, 0.18, 0.32, 36, 0.11, dark)
    core.box(14.34 * s, 0, 4.26, 0.32, 36, 0.105, white)
    for y in range(-18, 19, 2):
        core.box(14.26 * s, y, 2.9, 0.18, 0.12, 3.1, dark)
        shell.box(14.45 * s, y, 2.78, 0.17, 0.15, 5.22)
    # Three edge spacers express a sealed triple unit with a single optical surface.
    for x in (14.18, 14.25, 14.32):
        core.box(x * s, 0, 1.52, 0.034, 36, 0.075, dark)
    for y in (-18, 18):
        panes.box(11.74 * s, y, 3.12, 5.02, 0.055, 4.32)
        for x in range(9, 15):
            core.box(x * s, y, 3.1, 0.1, 0.14, 4.28, dark)
    wood.box(11.8 * s, 0, 5.23, 5.22, 36, 0.19, honey)
    for y in range(-17, 18, 2):
        wood.box(11.82 * s, y, 5.05, 5.19, 0.13, 0.22, oak)
    led.box(13.7 * s, 0, 4.91, 0.09, 35.7, 0.09)


# Fittings are authored facing -Y. Orient the same drawing towards either platform.
lot = root('PolarForecourt')
boards = Part(station, 'DepartureBoards', alloy)
kiosk = Part(station, 'Timetables', alloy)
bins = Part(station, 'SortingBins', alloy)
access = Part(station, 'StepFreeAccess', alloy)
guides = Part(station, 'TactileGuidance', stone)
heat = Part(station, 'HeatingPlant', alloy)
infrared = material('RadiantAmber', 'ff6420', 0.32)
ir_shader = infrared.node_tree.nodes['Principled BSDF']
ir_shader.inputs['Emission Color'].default_value = (1, 0.105, 0.012, 1)
ir_shader.inputs['Emission Strength'].default_value = 1
tubes = Part(station, 'RadiantHeaters', infrared)
apron = Part(lot, 'ParkingPad', stone)
paint = Part(lot, 'BaysAndCrossing', stone)
equipment = Part(lot, 'ChargersAndRacks', alloy)
lamps = Part(lot, 'BollardLighting', light)
banks = Part(lot, 'PloughedBanks', stone)
drifts = Part(station, 'EntranceDrifts', stone)
span_snow = Part(span, 'PierDrifts', stone)
ink, blue, mint, frost = '071320', '1269ac', '4ba598', 'edf6ff'


class Panel:
    def __init__(self, x, y, z, turn=0):
        self.origin = Vector((x, y, z))
        self.right = Vector((cos(turn), sin(turn), 0))
        self.back = Vector((-sin(turn), cos(turn), 0))

    def at(self, x, y, z):
        return self.origin + self.right * x + self.back * y + Vector((0, 0, z))

    def box(self, part, x, y, z, w, d, h, c='ffffff'):
        part.box(*self.at(x, y, z), *((d, w) if abs(self.right.y) > 0.5 else (w, d)), h, c)

    def print(self, part, label, x, y, z, width, height):
        font = bpy.data.curves.new('lettering', 'FONT')
        font.body, font.align_x, font.align_y, font.resolution_u = label, 'CENTER', 'CENTER', 2
        obj = bpy.data.objects.new('legend', font)
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.update()
        mesh = obj.to_mesh()
        for poly in mesh.polygons:
            part.face(
                [
                    self.at(
                        x + mesh.vertices[i].co.x * width / obj.dimensions.x,
                        y,
                        z + mesh.vertices[i].co.y * height / obj.dimensions.y,
                    )
                    for i in poly.vertices
                ]
            )
        obj.to_mesh_clear()
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.curves.remove(font)


def display(x, y, z, track, header=False):
    boards.box(x, y, z, 3.18, 0.24, 0.85, ink)
    boards.box(x, y, z + 0.46, 3.3, 0.35, 0.08, dark)
    if not header:
        for dx in (-1.04, 1.04):
            top = arch(x + dx) - 0.18
            boards.box(x + dx, y, (z + 0.49 + top) / 2, 0.055, 0.08, top - z - 0.49, dark)
    for side in [0] if header else [0, pi]:
        panel = Panel(x, y, z, side)
        panel.box(boards, -1.17, -0.136, 0, 0.69, 0.04, 0.74, blue)
        if track == 1:
            panel.box(led, -1.15, -0.167, 0, 0.082, 0.019, 0.497)
            panel.box(led, -1.17, -0.167, -0.218, 0.281, 0.019, 0.062)
            panel.box(led, -1.226, -0.167, 0.168, 0.084, 0.019, 0.072)
        else:
            panel.print(led, '2', -1.17, -0.167, 0, 0.31, 0.51)
        panel.print(led, 'SISIMIUT' if track == 1 else 'PAAMIUT', -0.03, -0.144, 0.13, 1.32, 0.222)
        panel.print(led, '08:40' if track == 1 else '09:15', 1.09, -0.15, 0.13, 0.73, 0.205)
        for i, w in enumerate([0.33, 0.38, 0.28, 0.19, 0.42]):
            panel.box(led, -0.53 + i * 0.446, -0.145, -0.161, w, 0.022, 0.044)
        panel.box(boards, 0.39, -0.136, -0.291, 2.14, 0.012, 0.025, steel)


def timetable(x, y, z, turn):
    p = Panel(x, y, z, turn)
    p.box(kiosk, 0, 0, 0.16, 0.75, 0.37, 0.32, dark)
    p.box(kiosk, 0, 0, 1.12, 1.04, 0.19, 1.87, ink)
    p.box(kiosk, 0, -0.103, 1.15, 0.91, 0.02, 1.52, white)
    p.box(kiosk, 0, 0, 2.09, 1.14, 0.38, 0.08, dark)
    p.box(led, 0, -0.151, 2.037, 0.94, 0.05, 0.024)
    p.box(kiosk, 0, -0.12, 1.79, 0.91, 0.025, 0.24, blue)
    p.print(led, 'INFO', -0.21, -0.14, 1.79, 0.34, 0.099)
    for col in range(2):
        a = -0.403 + col * 0.447
        p.box(kiosk, a + 0.184, -0.13, 1.56, 0.37, 0.02, 0.06, ink)
        for i in range(8):
            h = 1.454 - 0.083 * i
            p.box(kiosk, a + 0.044, -0.13, h, 0.088, 0.02, 0.031, blue)
            w = 0.18 + 0.035 * ((i + col) % 3)
            p.box(kiosk, a + 0.127 + w / 2, -0.13, h, w, 0.02, 0.018, dark)
    p.box(kiosk, 0, -0.13, 0.626, 0.79, 0.02, 0.023, blue)
    for i in range(6):
        p.box(kiosk, -0.38 + 0.152 * i, -0.142, 0.626, 0.044, 0.018, 0.065, amber if i == 2 else ink)
    p.box(panes, 0, -0.162, 1.15, 0.93, 0.018, 1.55)


def bin_pair(part, x, y, z, turn):
    p = Panel(x, y, z, turn)
    p.box(part, 0, 0, 0.46, 1.08, 0.52, 0.92, ink)
    for s, c in [(-1, steel), (1, mint)]:
        p.box(part, s * 0.268, 0, 0.95, 0.53, 0.59, 0.078, dark)
        p.box(part, s * 0.268, -0.271, 0.787, 0.438, 0.036, 0.181, c)
        p.box(part, s * 0.268, -0.299, 0.787, 0.345, 0.026, 0.086, '10171a')
        for i in range(5):
            p.box(part, s * (0.07 + 0.099 * i), -0.276, 0.38, 0.076, 0.039, 0.53, oak if i % 2 else honey)
    p.box(part, 0, 0, 1.01, 1.145, 0.645, 0.058, steel)


def isa(part, x, y, z, size, turn=0, ground=False):
    # Blue sign with an open wheel arc, seated figure and raised footrest.
    p = Panel(x, y, z, turn)
    if not ground:
        p.box(part, 0, 0, 0, size, 0.047, size, blue)

    def point(u, v):
        if ground:
            return p.at(size * u, size * v, 0)
        return p.at(size * u, -0.031, size * v)

    # A single silhouette avoids coincident overlapping strokes on painted ground.
    part.face([point(-0.11 + 0.081 * cos(i * pi / 6), 0.307 + 0.081 * sin(i * pi / 6)) for i in range(12)])
    for i in range(6, 17):
        a, b = i * pi / 9, (i + 1) * pi / 9
        part.face(
            [
                point(-0.12 + r * cos(t), -0.14 + r * sin(t))
                for t, r in [(a, 0.245), (b, 0.245), (b, 0.184), (a, 0.184)]
            ]
        )
    part.face(
        [
            point(u, v)
            for u, v in [
                (-0.149, 0.206),
                (-0.108, -0.086),
                (0.104, -0.086),
                (0.222, -0.335),
                (0.371, -0.279),
                (0.346, -0.212),
                (0.261, -0.242),
                (0.158, -0.012),
                (-0.047, -0.012),
                (-0.056, 0.065),
                (0.13, 0.065),
                (0.13, 0.14),
                (-0.069, 0.14),
                (-0.077, 0.206),
            ]
        ]
    )


def heater(x, y, z, length):
    heat.box(x, y, z, 0.35, length, 0.13, ink)
    for dx in (-0.143, 0.143):
        heat.box(x + dx, y, z - 0.077, 0.042, length, 0.074, steel)
    for dx in (-0.065, 0.065):
        tubes.box(x + dx, y, z - 0.089, 0.046, length - 0.16, 0.052)


def radiator(x, y, z):
    heat.box(x, y, z + 0.365, 0.136, 1.35, 0.49, steel)
    for k in range(15):
        heat.box(x, y + 0.085 * (k - 7), z + 0.365, 0.19, 0.042, 0.47, white)
    for dy in (-0.55, 0.55):
        heat.box(x, y + dy, z + 0.075, 0.06, 0.055, 0.15, dark)


def warm_room(s, y):
    # Sealed sliding pair, full-height rear return and a narrow transom above the fixed panes.
    panes.box(8.98 * s, y, 2.36, 0.046, 5.23, 2.8)
    panes.box(7 * s, y, 2.36, 0.055, 2.34, 2.8)
    shelter.box(7 * s, y, 2.37, 0.084, 0.04, 2.82, dark)
    shelter.box(7 * s, y, 2.18, 0.069, 2.34, 0.064, white)
    shelter.box(7 * s, y, 3.519, 0.132, 5.26, 0.35, ink)
    for dy in (-0.56, 0.56):
        shelter.box(7 * s, y + dy, 2.03, 0.068, 0.19, 0.047, amber)
    for dy in (-0.043, 0, 0.043):
        shelter.box(7 * s + dy, y, 1, 0.023, 2.35, 0.066, steel)
    # Three convective waves above the entry.
    for col in (-0.115, 0, 0.115):
        for i in range(4):

            def wave(k, col=col):
                return (6.924 * s, y + col + 0.022 * sin(k * pi / 2), 3.417 + 0.049 * k)

            tubes.beam(wave(i), wave(i + 1), 0.026, 0.023, white)
    shelter.box(7 * s, y, 3.716, 0.13, 5.26, 0.064, ink)
    for e in (-1, 1):
        shelter.box(7 * s, y + 2.585 * e, 2.36, 0.13, 0.099, 2.8, ink)
    heater(7.64 * s, y, 3.637, 4.7)
    for dy in (-1.49, 1.49):
        heat.box(6.47 * s, y + dy, 3.88, 1.15, 0.09, 0.1, dark)
    heater(5.97 * s, y, 3.766, 3.36)
    radiator(8.83 * s, y + 1.76, 0.96)
    heat.box(8.26 * s, y - 0.72, 1.22, 0.33, 3.32, 0.29, dark)
    for z in (1.15, 1.22, 1.29):
        heat.box(8.08 * s, y - 0.72, z, 0.035, 3.29, 0.038, ink)
    tubes.box(8.058 * s, y - 0.72, 1.324, 0.016, 3.22, 0.016)


def guidance(s):
    # Longitudinal spine, branches at level open bays, stair return on the landing.
    def run(x, y, w, d):
        guides.box(x * s, y, 0.973, w, d, 0.018, amber)
        for i in (-1, 0, 1):
            a, b = (i * 0.077, 0) if d > w else (0, i * 0.077)
            guides.box((x + a) * s, y + b, 0.986, 0.04 if d > w else w, d if d > w else 0.04, 0.009, 'ffce58')

    run(5.43, 0, 0.268, 54.27)
    for y, stop in [(-27, 6.94), (27, 6.94), (12.36, 9.72), (9.83, 12.45)]:
        run((5.56 + stop) / 2, y, stop - 5.56, 0.268)
    run(12.45, 9.264, 0.268, 0.864)
    run(4.96, 15.1, 0.68, 0.268)
    for y in (12.36, 15.1):
        guides.box(5.43 * s, y, 0.995, 0.34, 0.34, 0.008, 'ffdb80')
    # Flush waiting zone outside the guide strip. Pole sits beyond its clear footprint.
    guides.box(6.76 * s, 15.1, 0.97, 1.65, 1.83, 0.017, blue)
    for e in (-1, 1):
        guides.box((6.76 + 0.78 * e) * s, 15.1, 0.984, 0.045, 1.82, 0.009, white)
        guides.box(6.76 * s, 15.1 + 0.88 * e, 0.984, 1.56, 0.045, 0.009, white)
    access.box(7.75 * s, 15.1, 1.83, 0.07, 0.07, 1.74, dark)
    isa(access, 7.75 * s, 15.04, 2.48, 0.43)
    isa(access, 7.75 * s, 15.16, 2.48, 0.43, pi)
    isa(guides, 6.76 * s, 15.1, 0.992, 1.47, -s * pi / 2, ground=True)
    for z in (0.96, -9.88):
        isa(access, 9.71 * s, 11.09, z + 1.58, 0.44, -s * pi / 2)
        access.box(9.7 * s, 11.09, z + 1.08, 0.071, 0.14, 0.27, dark)
        led.box(9.655 * s, 11.09, z + 1.08, 0.024, 0.077, 0.077)


def vestibule(s):
    x = 12 * s
    access.box(x, -14.8, -10.055, 4.65, 2.6, 0.35, concrete)
    panes.box(x, -16.1, -8.54, 4.36, 0.054, 2.68)
    for e in (-1, 1):
        panes.box(x + 2.18 * e, -14.8, -8.54, 0.055, 2.6, 2.68)
        for dx in (0, 1.18, 2.18):
            access.box(x + e * dx, -16.1, -8.54, 0.086, 0.115, 2.68, ink)
        access.box(x + e * 0.6, -16.1, -8.62, 1.16, 0.09, 0.08, amber)
    heat.box(x, -15.94, -7.39, 2.65, 0.33, 0.26, dark)
    tubes.box(x, -16, -7.535, 2.38, 0.14, 0.037)
    for y in (-13.86, -16.08):
        access.box(x, y, -9.879, 2.16, 0.396, 0.014, ink)
        for i in range(7):
            access.box(x, y + i * 0.051 - 0.153, -9.867, 2.16, 0.026, 0.014, steel)
    # Level landing then a 1:40 slope. Two rails surround the 1.80 m lane.
    access.box(x, -16.57, -9.98, 2.21, 0.94, 0.2, concrete)

    def wedge(dx):
        return [(x + dx, -19.44, -10.1), (x + dx, -17.04, -10.1), (x + dx, -17.04, -9.88), (x + dx, -19.44, -9.94)]

    access.loft(wedge(-1.08), wedge(1.08), white)
    for e in (-1, 1):
        for y, z in [(-17.04, -9.88), (-19.44, -9.94)]:
            access.box(x + e * 0.96, y, z + 0.45, 0.065, 0.065, 0.9, steel)
        for h in (0.61, 0.9):
            access.beam((x + e * 0.96, -19.44, -9.94 + h), (x + e * 0.96, -17.04, -9.88 + h), 0.066, 0.066, dark)
    access.box(x + 1.24 * s, -19.27, -9.39, 0.17, 0.21, 1.1, ink)
    access.box(x + 1.24 * s, -19.396, -9.03, 0.13, 0.045, 0.16, amber)
    isa(access, x + 1.24 * s, -19.402, -9.26, 0.16)
    # Level approach shared with the side lift, around the inner corner of the vestibule.
    access.box(x, -20.1, -10.04, 5.6, 1.32, 0.2, concrete)
    access.box(8.2 * s, -5.975, -10.04, 2, 29.57, 0.2, concrete)

    # A second 1:40 slope reaches the level lift landing from below the deck.
    def lift_ramp(dx):
        return [(dx, 8.81, -10.14), (dx, 11.21, -10.14), (dx, 11.21, -9.88), (dx, 8.81, -9.94)]

    access.loft(lift_ramp(8.2 * s - 1), lift_ramp(8.2 * s + 1), concrete)
    access.box(8.385 * s, 12.36, -10.01, 2.37, 2.3, 0.26, concrete)
    display(x, -16.3, -6.65, 1 if s == 1 else 2, True)
    timetable(14.94 * s, -15.3, -9.94, 0)
    timetable(10.12 * s, -10.63, -9.88, s * pi / 2)
    access.box(15.55 * s, -15.88, -10.04, 2.5, 3.52, 0.2, concrete)
    bin_pair(bins, 16.1 * s, -15.45, -9.94, 0)
    # Insulated supply/return pair, cabinet with louvres and isolation handles.
    heat.box(14.49 * s, 7.63, -8.84, 0.57, 1.57, 2.32, dark)
    for i in range(9):
        heat.box(14.79 * s, 7.63, -8.51 + i * 0.063, 0.052, 1.19, 0.033, steel)
    for i, c in [(-1, blue), (1, 'c84432')]:
        y = 7.63 + i * 0.32
        heat.pile(14.49 * s, y, -7.68, 0.42, 0.13, steel)
        for z in (-7.36, -4.32, -1.28):
            heat.pile(14.49 * s, y, z, z + 0.16, 0.148, c)
    radiator(14.06 * s, -6, 0.96)


def amenities(s):
    display(5.94 * s, -20.6, 4.21, 1 if s == 1 else 2)
    timetable(7.77 * s, -22.68, 0.96, -s * pi / 2)
    for y in (-30.99, 30.99):
        bin_pair(bins, 7.56 * s, y, 0.96, -s * pi / 2)
    guidance(s)
    vestibule(s)


rng = Random(611)


def drift(part, x, y, rx, ry, h):
    # Low windward toe, offset crest. The footprint stays inside the declared radii.
    points, faces = [], []
    count = 16
    for layer, (radius, height) in enumerate([(1, -0.14), (0.84, 0.24), (0.56, 0.72), (0.24, 0.96)]):
        for k in range(count):
            a = k * 2 * pi / count
            r = radius * rng.uniform(0.82, 1)
            points.append(
                (
                    x + rx * (r * cos(a) + 0.047 * layer),
                    y + ry * r * sin(a),
                    -10 + h * height * rng.uniform(0.82, 1.08),
                )
            )
            if layer:
                i = (layer - 1) * count + k
                j = (layer - 1) * count + (k + 1) % count
                faces.append((i, j, j + count, i + count))
    faces.append(tuple(range(3 * count, 4 * count)))
    part.surface(points, faces, frost)


def forecourt():
    # Local +X exit. The pad meets the station apron at y=-20.76, flush at the crossing.
    apron.box(22, -27.88, -10.065, 32, 14.24, 0.25, '4e5964')
    apron.box(26.4, -19.2, -10.04, 23.2, 3.12, 0.2, '9ba6ad')
    for x in (6.16, 37.84):
        equipment.box(x, -31, -9.823, 0.29, 7.98, 0.24, concrete)
    equipment.box(22, -34.8, -9.823, 31.6, 0.32, 0.24, concrete)
    for x, w in [(8.46, 4.46), (25.56, 24.52)]:
        equipment.box(x, -20.85, -9.875, w, 0.15, 0.13, white)
    for i in range(8):
        paint.box(12, -21.27 - i * 0.79, -9.93, 2.56, 0.39, 0.017, white)
    for i in range(11):
        y = -27.97 - i * 0.478
        paint.beam((10.97, y, -9.93), (13.03, y + 0.4, -9.93), 0.015, 0.098, white)
    # Accessible pair shares a 2.32 m transfer aisle. Seven ordinary spaces beyond.
    for i, x in enumerate([9.04, 14.96] + [18.155 + 2.79 * j for j in range(7)]):
        w = 3.6 if i < 2 else 2.79
        if i < 2:
            paint.box(x, -30.25, -9.928, w - 0.13, 5.22, 0.02, blue)
            equipment.box(x, -33.6, -9.02, 0.075, 0.075, 1.84, ink)
            isa(equipment, x, -33.545, -8.33, 0.53, pi)
            isa(equipment, x, -33.65, -8.33, 0.53)
            isa(paint, x, -29.97, -9.906, 2.27, pi, ground=True)
        for e in (-1, 1):
            paint.box(x + e * (w / 2 - 0.04), -30.25, -9.908, 0.074, 5.31, 0.016, white)
            equipment.box(x + e * 0.64, -32.18, -9.84, 0.68, 0.22, 0.2, ink)
            paint.box(x + e * 0.64, -32.18, -9.73, 0.49, 0.225, 0.025, amber)
        if i % 2 == 0:
            a = x + 0.96
            equipment.box(a, -33.47, -9.22, 0.27, 0.32, 1.44, dark)
            equipment.box(a, -33.47, -8.71, 0.316, 0.356, 0.43, white)
            equipment.box(a, -33.281, -8.73, 0.23, 0.038, 0.243, ink)
            equipment.box(a, -33.253, -8.73, 0.061, 0.027, 0.061, mint)
            lamps.box(a, -33.274, -8.553, 0.22, 0.034, 0.031)
            for k in range(8):

                def cord(j, a=a):
                    t = pi * j / 8
                    return (a + 0.173 + 0.124 * cos(t), -33.28, -8.85 - 0.69 * sin(t))

                equipment.beam(cord(k), cord(k + 1), 0.035, 0.035, ink)
    for i in range(8):
        paint.box(20 + i * 1.65, -23.12, -9.93, 0.99, 0.108, 0.017, amber)
    bin_pair(equipment, 19, -19.06, -9.94, 0)
    for x in (15.5, 21, 26, 31, 36):
        equipment.box(x, -20.26, -9.54, 0.18, 0.18, 0.8, ink)
        lamps.box(x, -20.26, -9.08, 0.174, 0.174, 0.12)
        equipment.box(x, -20.26, -8.97, 0.216, 0.216, 0.1, dark)
    for x in (22, 22.8, 23.6, 24.4):
        for y in (-19.76, -18.42):
            equipment.box(x, y, -9.56, 0.065, 0.065, 0.76, steel)
        equipment.box(x, -19.09, -9.16, 0.065, 1.4, 0.075, steel)
    for i in range(10):
        drift(banks, 6.7 + 3.47 * i, -36.46, 3.58, 1.55, rng.uniform(0.64, 1.28))
    for y in (-34, -30, -26, -22):
        drift(banks, 5.06, y, 0.99, 3.83, 0.63)
    for i in range(5):
        drift(banks, 20 + 4 * i, -16.63, 3.99, 0.98, 0.82)
    drift(banks, 38.63, -31.24, 0.77, 3.77, 0.83)
    for s in (-1, 1):
        drift(drifts, 16.18 * s, -12.8, 1.65, 1.19, 0.73)
        drift(drifts, 17.57 * s, -15.2, 0.76, 2.32, 0.51)
        drift(drifts, 15.51 * s, 1.4, 1.22, 4.55, 0.42)
        drift(drifts, 15.77 * s, 14.5, 1.32, 2.93, 0.84)
        for y in range(-96, 97, 24):
            drift(drifts, s * 2.84, y + 0.7, 1.84, 1.68, 0.61)
        drift(span_snow, s * 2.95, 0.69, 1.85, 1.61, 0.63)


roof()
for side in (-1, 1):
    platform(side)
    hall(side)
    amenities(side)
    for place in (-27, 27):
        waiting_room(side, place)
forecourt()
for part in parts:
    part.build()

# Both detached kits share the same metric texture bake and 16-bit Meshopt export.
with TemporaryDirectory() as scratch:
    raw = Path(scratch) / 'coastal.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(raw),
        export_format='GLB',
        export_yup=True,
        export_vertex_color='ACTIVE',
        export_all_vertex_colors=True,
    )
    run(
        [
            'node',
            '--input-type=module',
            '-e',
            """
        import { bakePolarKit } from './tools/asset-studio/polar-materials.mjs'
        import { generateAssetHashesFile } from './scripts/generate-asset-hashes.mjs'
        await bakePolarKit(process.argv[1], 'public/models/world/greenland_station_kit.glb')
        generateAssetHashesFile(process.cwd())
    """,
            str(raw),
        ],
        cwd=Path(__file__).resolve().parents[3],
        check=True,
    )
