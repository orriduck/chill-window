"""Gare du Palais. +Z points to the city, with the covered platform to the north."""

import json
import math
import sys
from itertools import pairwise
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

BLENDER = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(BLENDER), str(BLENDER / "stations")]
from saint_georges_qc import add_board, add_uv_quad
from station_common import add_beam_between as beam
from station_common import (
    add_buffer_stop,
    add_mondaine_clock,
    add_platform_deck,
    add_slatted_bench,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_pbr_material,
    reset_scene,
)
from station_common import add_quad_box as box
from station_tier2 import create_tier2_sockets


def add_cylinder(bm, cx, cy, cz, r0, r1, length, segs):
    # A positive angle goes from +X toward +Z, so the lower ring faces down.
    def ring(radius, y):
        return [
            bm.verts.new(
                (cx + radius * math.cos(i * math.tau / segs), y, cz + radius * math.sin(i * math.tau / segs))
            )
            for i in range(segs)
        ]

    a, b = ring(r0, cy), ring(r1, cy + length)
    for i in range(segs):
        bm.faces.new((a[i - 1], b[i - 1], b[i], a[i]))
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))


arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/quebec-city.arch.json").read_text())


def build(out):
    reset_scene()
    root = make_group("GareDuPalais")
    mats = get_station_materials()
    mats["palais_brick"] = make_pbr_material("palais_brick", "#905f3b", roughness=0.82)
    mats["palais_copper"] = make_pbr_material("palais_copper", "#557e77", roughness=0.52, metallic=0.42)
    mats["palais_ashlar"] = make_pbr_material("palais_ashlar", "#e3d4ba", roughness=0.78)
    names = [
        "asphalt_platform",
        "safety_tactile",
        "concrete_arch",
        "palais_brick",
        "palais_ashlar",
        "palais_copper",
        "iron_dark",
        "steel_brushed",
        "window_glow",
        "lamp_glow",
        "sign_board",
        "clock_face",
    ]
    meshes = {name: bmesh.new() for name in names}
    deck, tactile, base, brick, stone, roof, iron, steel, glass, lamp, sign, clock = meshes.values()
    uv_sign = sign.loops.layers.uv.verify()
    uv_clock = clock.loops.layers.uv.verify()

    # Island between the two running tracks. The end concourse is beyond
    # the buffers. There is no raised walkway or staircase across a track.
    add_platform_deck(deck, base, tactile, -7.08, -1.68, -180, 32, ("neg", "pos"))
    for x in arch["terminus"]["bufferTrackXs"]:
        add_buffer_stop(steel, tactile, x, 31.2)
    box(base, -14, 7, -2.4, 0.92, 32, 136)
    box(deck, -14, 7, 0.92, 0.96, 32, 136)
    for x in (-13.6, 6.6):
        box(stone, x - 0.3, x + 0.3, 0.96, 2.2, 32, 133)
        for z in range(34, 128, 6):
            box(iron, x - 0.16, x + 0.16, 0.96, 6.8, z - 0.17, z + 0.17)
            box(glass, x - 0.08, x + 0.08, 2.2, 6.4, z + 0.17, z + 5.83)
    # Covered train shed and glazed spine leading into the station hall.
    for z in range(-168, 129, 12):
        for x in (-13.6, 6.6):
            # In front of the concourse the columns stand outside the
            # island. Carry their feet down to the yard, below rail level.
            if z < 32:
                box(base, x - 0.23, x + 0.23, -0.75, 0.96, z - 0.24, z + 0.24)
            box(iron, x - 0.15, x + 0.15, 0.96, 6.9, z - 0.16, z + 0.16)
            beam(iron, (x, 6.1, z), (x * 0.65 - 1.3, 6.95, z), 0.18, 0.22)
        box(iron, -14, 7, 6.8, 7.12, z - 0.17, z + 0.17)
        box(lamp, -4.6, -4.16, 6.69, 6.81, z - 1.7, z + 1.7)
    for a, b in [(-14.2, -5.8), (-1.2, 7.2)]:
        box(steel, a, b, 7.12, 7.38, -172, 132)
    box(roof, -5.8, -1.2, 7.25, 7.67, -172, 132)
    for z in (-157, -109, -61, -13, 23):
        for offset in (-1.62, 1.62):
            box(iron, -4.46, -4.30, 0.96, 3.7, z + offset - 0.07, z + offset + 0.07)
        add_board(sign, uv_sign, steel, -4.38, 3.32, z, 3.24, 0.74)
        add_slatted_bench(iron, -4.38, z - 6)

    def face(bm, *points):
        bm.faces.new(tuple(bm.verts.new(p) for p in points))

    def panel(bm, axis, side, wall, u0, u1, bottom, top, back, front):
        near, far = sorted((wall + side * back, wall + side * front))
        if axis == "z":
            box(bm, u0, u1, bottom, top, near, far)
        else:
            box(bm, near, far, bottom, top, u0, u1)

    def lights(axis, side, wall, mid, sill, spring, radius, divisions=2):
        # The arch has a deep reveal with the divided light behind its voussoirs.
        def strip(bm, u0, u1, low, high, d0, d1):
            panel(bm, axis, side, wall, mid + u0, mid + u1, low, high, d0, d1)

        def at(u, y, depth):
            d = wall + side * depth
            return (mid + u, y, d) if axis == "z" else (d, y, mid + u)

        r = radius
        front = side == (1 if axis == "z" else -1)

        def quad(bm, *pts):
            face(bm, *(pts if front else reversed(pts)))

        quad(glass, at(-r, sill, 0.055), at(r, sill, 0.055), at(r, spring, 0.055), at(-r, spring, 0.055))
        strip(stone, -r - 0.25, r + 0.25, sill - 0.19, sill + 0.05, -0.03, 0.52)
        for s in (-1, 1):
            strip(stone, s * r - 0.105, s * r + 0.105, sill, spring, 0, 0.37)
            strip(iron, s * (r - 0.115) - 0.035, s * (r - 0.115) + 0.035, sill, spring, 0.06, 0.15)

        def arc(t, radius, d):
            return at(radius * math.cos(t), spring + radius * math.sin(t), d)

        for a, b in pairwise(i * math.pi / 8 for i in range(9)):
            quad(glass, at(0, spring, 0.055), arc(a, r, 0.055), arc(b, r, 0.055))
            quad(
                stone,
                arc(a, r + 0.115, 0.37),
                arc(b, r + 0.115, 0.37),
                arc(b, r - 0.105, 0.37),
                arc(a, r - 0.105, 0.37),
            )
            quad(
                stone,
                arc(a, r - 0.105, 0.37),
                arc(b, r - 0.105, 0.37),
                arc(b, r - 0.105, 0.05),
                arc(a, r - 0.105, 0.05),
            )
        strip(stone, -0.125, 0.125, spring + r - 0.12, spring + r + 0.29, 0.22, 0.48)
        strip(iron, -0.043, 0.043, sill, spring + r - 0.08, 0.06, 0.16)
        for j in range(1, divisions + 1):
            y = sill + j * (spring - sill) / divisions
            strip(iron, -r + 0.08, r - 0.08, y - 0.041, y + 0.041, 0.06, 0.16)
        if divisions > 3:
            for signum in (-1, 1):
                strip(iron, signum * 0.31 - 0.024, signum * 0.31 + 0.024, sill, spring, 0.07, 0.14)

    def hip(x0, x1, z0, z1, low, high, ix, iz, pitch=0.78):
        # The metal sheets are parallel up the slope and terminate at the hip.
        bottom = [(x0, low, z0), (x1, low, z0), (x1, low, z1), (x0, low, z1)]
        top = [
            (x0 + ix, high, z0 + iz),
            (x1 - ix, high, z0 + iz),
            (x1 - ix, high, z1 - iz),
            (x0 + ix, high, z1 - iz),
        ]
        face(roof, *reversed(top))
        for i in range(4):
            j = (i + 1) % 4
            a, b, c, d = [Vector(v) for v in (bottom[i], bottom[j], top[i], top[j])]
            face(roof, a, c, d, b)
            beam(roof, a, c, 0.16, 0.16)
            beam(iron, a, b, 0.17, 0.17)
            beam(roof, c, d, 0.20, 0.20)
            width = (b - a).length
            inset = (width - (d - c).length) / 2
            rise = (c + d - a - b) / 2
            n = round(width / pitch)
            for k in range(1, n):
                v = a.lerp(b, k / n)
                t = min(1, width * min(k, n - k) / (n * inset))
                v.y += 0.055
                beam(iron, v, v + rise * t, 0.063, 0.087)
            # Two continuous low snow rails, offset from the standing seams.
            for h in (0.115, 0.155):
                p, q = a.lerp(c, h), b.lerp(d, h)
                beam(iron, p + Vector((0, 0.16, 0)), q + Vector((0, 0.16, 0)), 0.065, 0.065)
            for k in range(1, round(width / 2)):
                p = a.lerp(b, 2 * k / width) + rise * 0.135
                beam(iron, p, p + Vector((0, 0.28, 0)), 0.07, 0.07)
        if z1 - z0 > x1 - x0:
            a, b = Vector(top[0]), Vector(top[3])
        else:
            a, b = Vector(top[2]), Vector(top[3])
        beam(iron, a + Vector((0, 0.38, 0)), b + Vector((0, 0.38, 0)), 0.075, 0.075)
        n = max(1, round((b - a).length / 0.92))
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            beam(iron, p, p + Vector((0, 0.92 if i in (0, n) else 0.51, 0)), 0.08, 0.08)

    def dormer(axis, side, wall, u, y, width, height, depth, stone_gable=False):
        # Projected gable, triangular cheeks, paired copper slopes and vent slats.
        def pt(du, dy, d):
            w = wall + side * d
            return (u + du, y + dy, w) if axis == "z" else (w, y + dy, u + du)

        def slab(bm, lo, hi, y0, y1, a, b):
            panel(bm, axis, side, wall, u + lo, u + hi, y + y0, y + y1, a, b)

        material = stone if stone_gable else roof
        w, h = width / 2, height
        slab(material, -w, w, 0, h * 0.45, -depth, 0.05)
        for s in (-1, 1):
            beam(material, pt(s * w, 0.43 * h, 0), pt(0, h, 0), 0.18, 0.18)
            p = [pt(s * w, 0.43 * h, 0.1), pt(0, h, 0.1), pt(0, h, -depth), pt(s * w, 0.43 * h, -depth)]
            face(roof, *(p if (axis == "z") == (s * side > 0) else reversed(p)))
        tri = [pt(-w, 0.44 * h, 0.02), pt(w, 0.44 * h, 0.02), pt(0, h, 0.02)]
        face(material, *(tri if (axis == "z") == (side > 0) else reversed(tri)))
        slab(iron, -w * 0.66, w * 0.66, 0.07 * h, 0.43 * h, 0.045, 0.1)
        for i in range(3):
            dy = h * (0.12 + i * 0.112)
            slab(roof, -w * 0.68, w * 0.68, dy, dy + 0.05, 0.1, 0.17)
        if stone_gable:
            slab(glass, -w * 0.64, w * 0.64, 0.073 * h, 0.43 * h, 0.174, 0.19)
            slab(stone, -0.085, 0.085, 0, 0.4 * h, 0.19, 0.32)
            for direction in (-1, 1):
                beam(iron, pt(0, h, 0.14), pt(direction * w, 0.45 * h, 0.14), 0.10, 0.10)
            slab(stone, -w - 0.18, w + 0.18, 0.4 * h, 0.47 * h, -depth, 0.22)
            slab(iron, -0.055, 0.055, h - 0.1, h + 0.58, -0.055, 0.055)

    # Wings follow the truncated Y of way 33893247. Their upper windows sit
    # between the cornice and the string course as in GarePalaisQuebec.JPG.
    for root_x, length, angle in [(-12, 46, 1.17), (11, 37, -0.42)]:
        before = {bm: len(bm.verts) for bm in meshes.values()}
        box(base, -8.9, 8.9, -2.4, 2.9, -length, 0)
        box(brick, -8.9, 8.9, 2.9, 9.6, -length, 0)
        for y, h, w in [(0.89, 0.21, 9.02), (5.81, 0.23, 9.07), (9.0, 0.28, 9.12), (9.45, 0.18, 9.37)]:
            box(stone, -w, w, y, y + h, -length - 0.14, 0.14)
        hip(-9.4, 9.4, -length - 0.4, 0.4, 9.61, 17.3, 8.95, 6)
        for z in range(-length + 3, -2, 5):
            for s in (-1, 1):
                lights("x", s, s * 8.9, z, 1.35, 4.15, 1.26)
                lights("x", s, s * 8.9, z, 6.18, 7.89, 0.91)
                if s == (1 if angle < 0 else -1):
                    dormer("x", s, s * 8.27, z, 10.69, 1.56, 2.25, 3.08)
        for x in (-5, 0, 5):
            lights("z", -1, -length, x, 1.4, 4.2, 1.21)
            lights("z", -1, -length, x, 6.18, 7.88, 0.89)
        transform = Matrix.Translation(Vector((root_x, 0, 139))) @ Matrix.Rotation(angle, 4, "Y")
        for bm, first in before.items():
            bm.verts.ensure_lookup_table()
            for v in list(bm.verts)[first:]:
                v.co = transform @ v.co

    # The clock pavilion has seven tall bays and round corbelled turrets.
    box(base, -18, 24, -2.4, 0.96, 132, 155)
    for x0, x1 in [(-18, -6), (6, 24)]:
        box(brick, x0, x1, 0.96, 10, 132, 155)
        box(stone, x0, x1, 0.95, 3.36, 155, 155.18)
        for y, h, d in [(0.94, 0.19, 0.32), (5.92, 0.24, 0.33), (9.23, 0.26, 0.31), (9.79, 0.22, 0.51)]:
            box(stone, x0, x1, y, y + h, 154.99, 155 + d)
        hip(x0 - 0.45, x1 + 0.45, 131.6, 155.65, 10.03, 18.3, 2.65, 7.0)
        for x in range(x0 + 3, x1 - 1, 4):
            lights("z", 1, 155.18, x, 1.3, 3.94, 1.32)
            lights("z", 1, 155, x, 6.3, 8.04, 1.02)
            for s in (-1, 1):
                for y in range(6, 9):
                    box(stone, x + s * 1.24 - 0.13, x + s * 1.24 + 0.13, y + 0.2, y + 0.61, 155, 155.19)
        for x in range(x0 + 3, x1 - 1, 4):
            big = x == x0 + 7
            dormer(
                "z",
                1,
                155.55 if big else 154.67,
                x,
                9.42 if big else 11.5,
                3.37 if big else 1.4,
                5.9 if big else 2.5,
                5.3 if big else 3.6,
                big,
            )
    box(stone, -8.5, 8.5, 4.8, 16.4, 130, 157)
    for i in range(-3, 4):
        x = i * 1.56
        lights("z", 1, 157, x, 5.14, 13.75, 0.705, 6)
        y = 12.66 - 0.021 * x * x
        box(stone, x - 0.78, x + 0.78, y, y + 0.22, 157.1, 157.38)
    for y, w, d in [(14.95, 0.24, 0.53), (15.8, 0.25, 0.65), (16.27, 0.2, 0.82)]:
        box(stone, -8.8, 8.8, y, y + w, 130, 157 + d)
    for x in range(-8, 9):
        box(stone, x - 0.20, x + 0.20, 15.12, 15.85, 157, 157.58)
    hip(-9, 9, 129.5, 157.7, 16.48, 27.2, 8.8, 6.85, 0.69)
    for x, y in [(-4.5, 20.3), (-2, 22.9), (0, 25.5), (2, 22.9), (4.5, 20.3)]:
        dormer("z", 1, 157.74 - (y - 16.48) * 0.64, x, y, 0.94, 0.83, 0.72)
    for x in (-7.35, 7.35):
        for y0, y1, r0, r1, bm in [
            (8, 8.65, 0.24, 1.42, stone),
            (8.65, 9.16, 1.42, 1.88, stone),
            (9.16, 9.54, 1.96, 1.96, stone),
            (9.54, 14.84, 1.84, 1.84, brick),
            (14.84, 15.15, 1.91, 2.05, stone),
            (15.15, 17.25, 2.05, 2.05, stone),
            (17.25, 17.55, 2.39, 2.39, iron),
            (17.55, 18.7, 2.39, 1.66, roof),
            (18.7, 23.7, 1.66, 0.11, roof),
            (23.7, 24.6, 0.11, 0.055, iron),
        ]:
            add_cylinder(bm, x, y0, 156.5, r0, r1, y1 - y0, segs=20)
        for i in range(14):
            a = i * math.pi / 7

            def radial(r, y, x=x, a=a):
                return (x + r * math.cos(a), y, 156.5 + r * math.sin(a))

            beam(roof, radial(2.4, 17.55), radial(1.68, 18.7), 0.076, 0.076)
            beam(roof, radial(1.68, 18.7), radial(0.115, 23.7), 0.076, 0.076)
            beam(stone, radial(2, 15.04), radial(2.22, 15.88), 0.24, 0.34)
        box(stone, x - 0.3, x + 0.3, 12.9, 14.34, 158.22, 158.4)
        box(iron, x - 0.155, x + 0.155, 13.05, 14.22, 158.36, 158.47)
        beam(iron, (x - 0.3, 24.4, 156.5), (x + 0.3, 24.4, 156.5), 0.11, 0.11)
    box(stone, -2.1, 2.1, 16.2, 19.8, 155.7, 157.95)
    box(iron, -1.68, 1.68, 16.44, 19.68, 157.96, 158.05)
    box(stone, -2.38, 2.38, 19.61, 19.84, 156.67, 158.28)
    for s in (-1, 1):
        beam(iron, (0, 21.65, 158.02), (s * 1.48, 19.84, 158.02), 0.115, 0.115)
    box(stone, -0.29, 0.29, 20.03, 20.84, 157.97, 158.11)
    face(stone, (-2.1, 19.8, 157.95), (2.1, 19.8, 157.95), (0, 22.3, 157.95))
    for x in (-2.18, 2.18):
        box(stone, x - 0.17, x + 0.17, 16.15, 20.1, 154.3, 158.13)
        beam(stone, (x, 19.7, 158.1), (0, 22.45, 158.1), 0.3, 0.37)
    add_mondaine_clock(clock, uv_clock, iron, 0, 18.05, 158.14, 1.35, 19.6, "z", 32)

    # Glazed vestibule, copper canopy and projecting bilingual VIA sign.
    box(roof, -6.4, 6.4, 4.55, 4.85, 156.9, 161.2)
    box(iron, -6.49, 6.49, 4.46, 4.64, 161, 161.3)
    add_board(sign, uv_sign, iron, 0, 5.04, 161.34, 7.94, 1.78, "z")
    # Gold fascia letters to the left of the canopy, paired with the nameboard.
    # Sample the blank centre of its gold header to share the same sign draw.
    box(iron, -8.64, -5.62, 6.01, 7.47, 157.04, 157.32)
    for a, b, c, d in [
        (-8.47, -8.22, -8.10, -7.84),
        (-7.80, -7.55, -8.10, -7.84),
        (-7.30, -7.04, -7.30, -7.04),
        (-6.52, -6.27, -6.89, -6.64),
        (-6.52, -6.27, -6.12, -5.87),
    ]:
        add_uv_quad(
            sign,
            uv_sign,
            (a, 7.29, 157.36),
            (c, 6.2, 157.36),
            (d, 6.2, 157.36),
            (b, 7.29, 157.36),
            uvs=[(0.51, 0.9)] * 4,
        )
    add_uv_quad(
        sign,
        uv_sign,
        (-6.65, 6.71, 157.37),
        (-6.65, 6.54, 157.37),
        (-6.15, 6.54, 157.37),
        (-6.15, 6.71, 157.37),
        uvs=[(0.51, 0.9)] * 4,
    )
    for x in (-5.5, -4.5, 4.5, 5.5):
        box(lamp, x - 0.22, x + 0.22, 4.31, 4.48, 160.99, 161.19)
    for i in range(-3, 4):
        x = i * 1.63
        box(glass, x - 0.77, x + 0.77, 1, 4.55, 156.86, 156.97)
        box(iron, x - 0.83, x - 0.75, 0.96, 4.58, 156.92, 157.09)
        box(iron, x - 0.81, x + 0.81, 3.46, 3.56, 156.95, 157.15)
        box(steel, x + 0.49, x + 0.55, 1.8, 2.63, 157.03, 157.12)
        box(lamp, x - 0.36, x + 0.36, 4.4, 4.55, 158.79, 159.23)
        beam(iron, (x, 3.66, 157), (x, 4.55, 160.9), 0.1, 0.12)

    # Keep all plaza railings and bollards in the outdoor steel batch. The
    # dark-iron platform fittings seat at the separate 0.96 m deck datum.
    # Threshold at platform height. The axial ramp spans the 0.93 m drop
    # to the pavement. Rue de la Gare-du-Palais crosses diagonally beyond it.
    box(base, -18, 24, -1.5, 0.88, 154.85, 159.6)
    box(stone, -18, 24, 0.88, 0.96, 155.23, 159.6)
    box(base, -23, 26, -1.6, 0.008, 155.18, 162.61)
    for s in (-1, 1):
        x0, x1 = (-18, -3.2) if s < 0 else (3.2, 24)
        for i in range(7):
            z = 159.6 + i * 0.43
            y = 0.96 - (i + 1) * 0.116
            box(stone, x0, x1, -0.33, y, z, z + 0.43)
        for x in (s * 3.31, s * 14):
            for z, y in [(159.6, 0.96), (161, 0.5), (162.6, 0.03)]:
                box(steel, x - 0.04, x + 0.04, y, y + 0.94, z - 0.04, z + 0.04)
            beam(steel, (x, 1.9, 159.6), (x, 0.97, 162.78), 0.082, 0.082)
    # The ramp has two solid cheeks above the paving. The stair flights
    # meet those cheeks and the last riser lands on the same slab.
    face(stone, (-3.2, 0.96, 159.6), (-3.2, 0.034, 168.8), (3.2, 0.034, 168.8), (3.2, 0.96, 159.6))
    for x in (-3.2, 3.2):
        cheek = [(x, 0.96, 159.6), (x, 0.034, 168.8), (x, -0.44, 168.8), (x, -0.44, 159.6)]
        face(stone, *(cheek if x > 0 else reversed(cheek)))
    for x in (-3.2, 3.2):
        beam(stone, (x, 1.02, 159.6), (x, 0.09, 168.8), 0.13, 0.13)
        for z in (159.6, 162.6, 165.7, 168.8):
            y = 0.96 - (z - 159.6) * 0.93 / 9.2
            box(steel, x - 0.04, x + 0.04, y, y + 0.87, z - 0.04, z + 0.04)
        beam(steel, (x, 1.83, 159.6), (x, 0.9, 168.8), 0.08, 0.08)
    # The packed near-side edge runs from (-30.345, 174.311) through
    # (-3.388, 171.455) in (left, along) metres. Follow it across the
    # whole forecourt, including the narrow east end. The stone material
    # provides the joints, so there are no open slots between paving rows.
    def curb(x):
        return 171.18 - 0.106 * x

    def landing(x):
        return min(168.8, curb(x) - 1.6)

    def curb_y(x):
        return -0.16 if abs(x) <= 3.2 else -0.075

    edges = [-23, -4.2, -3.2, 3.2, 4.2, 7.35, 26]
    for a, b in pairwise(edges):
        left = (a, 0.034, landing(a))
        right = (b, 0.034, landing(b))
        if a >= 3.2 or b <= -3.2:
            face(stone, (a, 0.034, 162.61), left, right, (b, 0.034, 162.61))
        front_a = (a, curb_y(a), curb(a))
        front_b = (b, curb_y(b), curb(b))
        face(stone, left, front_a, front_b, right)
        face(base, front_a, (a, -0.5, curb(a)), (b, -0.5, curb(b)), front_b)
    for x in (edges[0], edges[-1]):
        rim = [(x, 0.034, 162.61), (x, 0.034, landing(x)), (x, curb_y(x), curb(x))]
        for a, b in pairwise(rim):
            wall = [a, b, (x, -0.5, b[2]), (x, -0.5, a[2])]
            face(base, *(wall if x > 0 else reversed(wall)))
    plaza = {bm: len(bm.verts) for bm in meshes.values()}
    for x in range(-21, 26, 3):
        if abs(x) < 4:
            continue
        z = landing(x) - 0.48
        add_cylinder(steel, x, -0.36, z, 0.125, 0.098, 1.04, segs=8)
        add_cylinder(tactile, x, 0.47, z, 0.127, 0.127, 0.103, segs=8)
    for x in (-19, -9, 9, 20):
        box(stone, x - 2.2, x + 2.2, -0.32, 0.37, 163.4, 164.9)
        box(base, x - 2.29, x + 2.29, 0.37, 0.49, 163.32, 164.98)
        for i in range(-2, 3):
            h = 0.43 + 0.08 * math.cos(5 * i)
            add_cylinder(roof, x + i * 0.78, 0.49, 164.14, 0.35, 0.48, h, segs=7)
            add_cylinder(roof, x + i * 0.78, 0.49 + h, 164.14, 0.48, 0.2, 0.28, segs=7)
        for off in (-1.32, 1.32):
            box(steel, x + off - 0.065, x + off + 0.065, -0.31, 0.23, 165.02, 165.53)
            beam(steel, (x + off, 0.14, 165.09), (x + off, 0.84, 164.99), 0.082, 0.082)
        for i in range(4):
            box(brick, x - 1.62, x + 1.62, 0.21, 0.285, 165 + i * 0.148, 165.12 + i * 0.148)
            box(brick, x - 1.62, x + 1.62, 0.39 + i * 0.132, 0.49 + i * 0.132, 165, 165.13)
    for x in (-6, 6):
        add_cylinder(steel, x, -0.32, 166.6, 0.19, 0.11, 0.9, segs=10)
        add_cylinder(steel, x, 0.56, 166.6, 0.095, 0.062, 3.85, segs=10)
        for offset in (-0.43, 0, 0.43):
            y = 4.32 if offset else 4.63
            beam(steel, (x, 3.86, 166.6), (x + offset, y, 166.6), 0.085, 0.085)
            add_cylinder(steel, x + offset, y, 166.6, 0.10, 0.18, 0.15, segs=8)
            add_cylinder(lamp, x + offset, y + 0.15, 166.6, 0.14, 0.23, 0.23, segs=8)
            add_cylinder(lamp, x + offset, y + 0.38, 166.6, 0.23, 0.075, 0.19, segs=8)

    for bm, first in plaza.items():
        for v in list(bm.verts)[first:]:
            v.co.y += 0.32

    for name, bm in meshes.items():
        label = {"concrete_arch": "palais_headhouse_plinth", "iron_dark": "palais_canopy_benches"}.get(name, name)
        finish_bm_mesh(label, bm, mats[name], root, uv_mode="keep" if bm in (clock, sign) else "cubic", uv_scale=1)
    player = dict(arch["excludeBoxes"][-1], role="player")
    create_tier2_sockets(root, dict(arch, platforms=[player]))
    for i, z in enumerate((-54, -27, -5, 12)):
        bpy.data.objects[f"socket_traveler_{i}"].location = (-4.85, -z, 0.96)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
