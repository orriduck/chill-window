"""Greenland coastal stop. Blender X across, Y along, Z above rail, metres.
blender -b -t 2 --python-exit-code 1 -P tools/asset-studio/blender/greenland_station.py
Run from the repository root with node on PATH. Only this GLB is built.
"""

from math import cos, pi, sin
from pathlib import Path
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


class Part:
    """Batch by construction trade. Shift the section centre to the Track 1 datum."""

    def __init__(self, parent, name, mat):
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
        u = Vector((0, 1, 0)).cross(axis).normalized() * (w / 2)
        v = axis.cross(u).normalized() * (d / 2)
        offsets = [-u - v, u - v, u + v, -u + v]
        self.loft([Vector(a) + r for r in offsets], [Vector(b) + r * taper for r in offsets], color)

    def pile(self, x, y, bottom, top, radius, color, flare=1):
        def ring(z, r):
            return [(x + r * cos(t * pi / 6), y + r * sin(t * pi / 6), z) for t in range(12)]

        self.loft(ring(bottom, radius), ring(top, radius * flare), color)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        uv = mesh.uv_layers.new()
        tint = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
        for face, color in zip(mesh.polygons, self.colors):
            axes = sorted(range(3), key=lambda i: abs(face.normal[i]))[:2]
            origin = self.verts[mesh.loops[face.loop_start].vertex_index]
            for j in face.loop_indices:
                tint.data[j].color = color
                xyz = self.verts[mesh.loops[j].vertex_index]
                uv.data[j].uv = [round(xyz[i] - origin[i], 3) for i in axes]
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
        reach = min(16, int(4 * (40 - abs(y)) ** 0.5))
        ribs.face(rib_section(-reach, y)[::-1], white)
        ribs.face(rib_section(reach, y), white)
        for x in range(-reach, reach, 2):
            ribs.loft(rib_section(x, y), rib_section(x + 2, y), white, caps=False)
        for s in (-1, 1):
            ribs.box(7.7 * s, y, 2.8, 0.34, 0.4, 3.68, white)
            ribs.box(7.7 * s, y, 1.23, 0.47, 0.54, 0.54, dark)
            for tip in (4.35, min(11.6, reach)):
                ribs.beam((7.7 * s, y, 4.45), (tip * s, y, arch(tip) - 0.34), 0.34, 0.38, white, 0.64)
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
    for y in range(-36, 36):
        for i in (-1, 0, 1):
            deck.box((4.48 + i * 0.084) * s, y + 0.5, 0.986, 0.041, 0.92, 0.012, 'ffd376')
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
    for e in (-1, 1):
        for x in (7, 8.95):
            shelter.box(x * s, y + 2.61 * e, 2.41, 0.095, 0.095, 2.9, dark)
        panes.box(7.98 * s, y + 2.61 * e, 2.36, 1.94, 0.045, 2.8)
        shell.box(7 * s, y + 1.89 * e, 1.21, 0.11, 1.44, 0.5)
        panes.box(7 * s, y + 1.89 * e, 2.59, 0.04, 1.44, 2.27)
        shelter.box(7 * s, y + 1.17 * e, 2.4, 0.08, 0.08, 2.88, dark)
        shelter.box(7 * s, y + 1.89 * e, 2.18, 0.053, 1.44, 0.065, white)
    for i in range(6):
        wood.box(8.08 * s + i * 0.092 * s, y, 1.42, 0.078, 4.84, 0.09, honey)
        wood.box(8.61 * s, y, 1.59 + i * 0.095, 0.078, 4.84, 0.077, oak)
    for k in (-2, 0, 2):
        shelter.box(8.36 * s, y + k, 1.18, 0.42, 0.13, 0.44, dark)
        shelter.box(8.68 * s, y + k, 1.73, 0.08, 0.13, 0.83, dark)


def hall(s):
    # Floor wraps the real stair opening. Each side has independent street access.
    for y in (-16.7, 16.7):
        for x in (10.6, 13.5):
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
    shell.box(12 * s, -14.36, -7.09, 4.64, 1.99, 0.24)
    led.box(12 * s, -15.18, -7.24, 4.36, 0.075, 0.06)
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


roof()
for side in (-1, 1):
    platform(side)
    hall(side)
    for place in (-27, 27):
        waiting_room(side, place)
for part in (deck, piers, ribs, shell, wood, panes, core, shelter, led, girder, legs, railings):
    part.build()

# Reuse the station optimizer for 16-bit positions and preserve explicit normals.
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
        import { optimizeHeroGlb } from './tools/asset-studio/build-station-hero.mjs'
        import { generateAssetHashesFile } from './scripts/generate-asset-hashes.mjs'
        await optimizeHeroGlb(process.argv[1], 'public/models/world/greenland_station_kit.glb')
        generateAssetHashesFile(process.cwd())
    """,
            str(raw),
        ],
        cwd=Path(__file__).resolve().parents[3],
        check=True,
    )
