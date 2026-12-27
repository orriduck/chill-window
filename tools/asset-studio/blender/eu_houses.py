"""Chill Window 2.0 — houses beside the open European legs (`eu_houses.py`, Blender 5.3).

One parametric house, set up for the building types of Tyrol, Upper Bavaria and the Swiss lake shores.
`tools/asset-studio/build-eu-house-kit.mjs` packs the raw GLBs into `src/world/stations/euHouseModels/*.glb`
(leg assets: 0 B in the shared boot and in the initial JS).

Contracts:
  - glTF Y-up: +X long axis, +Z short axis, y = 0 the ground at the door. The walls fill W x D exactly.
    Eaves and balconies reach out over that, as on the real houses.
  - The gable ends stand at +X and -X. The front, with the balconies, is +X.
  - The foundation goes down to y = -3.5.
  - The red channel of a pane is its own number, so that the runtime can draw a curtain or a light in it.
  - Material slots: EU_Plaster and EU_Roof (tinted per house), EU_Timber (tinted per house), EU_Detail (vertex
    colours), EU_Glass (lit rooms at night), EU_Leaf (hedges, vertex colours). UVs are metres; on a slope V runs up the slope.
"""

from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from foundry_common import _hex_to_linear_rgb, export_glb, g2b, make_group, make_pbr_material, reset_scene  # noqa: E402

FOOT = -3.5
UP = Vector((0, 1, 0))
SLOTS = {"plaster": "EU_Plaster", "timber": "EU_Timber", "roof": "EU_Roof", "detail": "EU_Detail", "glass": "EU_Glass", "leaf": "EU_Leaf"}
WHITE, STONE, ZINC, DARK, RED = "#e9e7e1", "#8b867d", "#80868a", "#33363a", "#a8322b"
GREEN, BROWN, GREY, BLUE = "#2f5a41", "#5b3c26", "#6d7276", "#1b2a44"
LEAF, DOOR, GLASSY = "#3f5f2c", "#4a3020", "#a9bcc0"


class House:
    def __init__(self):
        self.faces = {k: [] for k in SLOTS}
        self.panes = 0

    def pane(self):
        self.panes += 1
        return "#%02x0000" % (40 + (self.panes * 83) % 216)

    def poly(self, slot, pts, colour=None, turn=False):
        p = [Vector(q) for q in pts]
        n = (p[1] - p[0]).cross(p[2] - p[0])
        if n.length < 1e-9:
            return
        n.normalize()
        if slot == "glass" and not colour:
            colour = self.pane()
        t = Vector((1, 0, 0)) if abs(n.y) > 0.98 else UP.cross(n).normalized()
        s = n.cross(t)
        uv = [(q.dot(t), q.dot(s)) for q in p]
        self.faces[slot].append((p, [(v, u) for u, v in uv] if turn else uv, _hex_to_linear_rgb(colour or "#ffffff")))

    def box(self, slot, a, b, colour=None, turn=False, skip=""):
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        z0, z1 = sorted((a[2], b[2]))
        for key, q in {
            "d": ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)),
            "u": ((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)),
            "n": ((x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)),
            "s": ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)),
            "w": ((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)),
            "e": ((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)),
        }.items():
            if key not in skip:
                self.poly(slot, q, colour, turn)

    def export(self, path):
        reset_scene()
        root = make_group("eu_house")
        for slot, faces in self.faces.items():
            if not faces:
                continue
            verts, polys = [], []
            for p, _, _ in faces:
                polys.append(range(len(verts), len(verts) + len(p)))
                verts += [g2b(q) for q in p]
            mesh = bpy.data.meshes.new(slot)
            mesh.from_pydata(verts, [], polys)
            uv, col = mesh.uv_layers.new(name="UVMap"), mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
            i = 0
            for _, uvs, c in faces:
                for q in uvs:
                    uv.data[i].uv, col.data[i].color = q, (*c, 1)
                    i += 1
            mesh.materials.append(make_pbr_material(SLOTS[slot], "#ffffff", roughness=0.8))
            obj = bpy.data.objects.new(slot, mesh)
            obj.parent = root
            bpy.context.collection.objects.link(obj)
        export_glb(str(path), merge_by_material=False)


class Wall:
    """A wall in its own axes: u to the right as seen from outside, y up, d out of the wall."""

    def __init__(self, h, side, W, D):
        self.h, self.side = h, side
        x, z = {"e": (1, 0), "w": (-1, 0), "s": (0, 1), "n": (0, -1)}[side]
        self.n, self.t = Vector((x, 0, z)), Vector((z, 0, -x))
        self.half, self.off = (D / 2, W / 2) if x else (W / 2, D / 2)

    def at(self, u, y, d=0.0):
        return self.n * (self.off + d) + self.t * u + UP * y

    def quad(self, slot, u0, u1, y0, y1, d=0.0, colour=None, turn=False):
        self.h.poly(slot, [self.at(u0, y0, d), self.at(u1, y0, d), self.at(u1, y1, d), self.at(u0, y1, d)], colour, turn)

    def box(self, slot, u0, u1, y0, y1, d0, d1, colour=None, turn=False, skip=None):
        back = {"e": "w", "w": "e", "s": "n", "n": "s"}[self.side]
        self.h.box(slot, self.at(u0, y0, d0), self.at(u1, y1, d1), colour, turn, back if skip is None else skip)

    def fill(self, slot, y0, y1, holes, half=None, colour=None, turn=False):
        """The wall between two heights with real openings. Every cell shares its corners, so no light comes through."""
        half = half or self.half
        us = sorted({-half, half, *(v for o in holes for v in o[:2])})
        ys = sorted({y0, y1, *(v for o in holes for v in o[2:4])})
        for u0, u1 in zip(us, us[1:]):
            for v0, v1 in zip(ys, ys[1:]):
                um, vm = (u0 + u1) / 2, (v0 + v1) / 2
                if not any(o[0] < um < o[1] and o[2] < vm < o[3] for o in holes):
                    self.quad(slot, u0, u1, v0, v1, 0, colour, turn)

    def window(self, o, slot="plaster", frame=WHITE, shutter=None, sill=True, deep=0.17, wings=2, transom=False, surround=False):
        u0, u1, y0, y1 = o
        a = self.at
        for q in ([a(u0, y0, 0), a(u1, y0, 0), a(u1, y0, -deep), a(u0, y0, -deep)], [a(u0, y1, -deep), a(u1, y1, -deep), a(u1, y1, 0), a(u0, y1, 0)],
                  [a(u0, y0, -deep), a(u0, y1, -deep), a(u0, y1, 0), a(u0, y0, 0)], [a(u1, y0, 0), a(u1, y1, 0), a(u1, y1, -deep), a(u1, y0, -deep)]):
            self.h.poly(slot, q)
        self.quad("glass", u0, u1, y0, y1, -deep)
        f, d = 0.075, -deep + 0.045
        for q in ((u0, u1, y0, y0 + f), (u0, u1, y1 - f, y1), (u0, u0 + f, y0 + f, y1 - f), (u1 - f, u1, y0 + f, y1 - f)):
            self.quad("detail", *q, d, frame)
        for k in range(1, wings):
            m = u0 + (u1 - u0) * k / wings
            self.quad("detail", m - f * 0.6, m + f * 0.6, y0 + f, y1 - f, d, frame)
        if transom:
            m = y0 + (y1 - y0) * 0.68
            self.quad("detail", u0 + f, u1 - f, m - 0.03, m + 0.03, d + 0.004, frame)
        if sill:
            self.box("detail", u0 - 0.08, u1 + 0.08, y0 - 0.07, y0, -0.02, 0.09, "#b9b5aa")
        if surround:
            for q in ((u0 - 0.14, u1 + 0.14, y1, y1 + 0.16), (u0 - 0.14, u0, y0, y1), (u1, u1 + 0.14, y0, y1)):
                self.quad("detail", *q, 0.012, "#f7f5ef")
        if shutter:
            w = (u1 - u0) / 2
            for s0 in (u0 - w - 0.05, u1 + 0.05):
                self.box("detail", s0, s0 + w, y0 - 0.03, y1 + 0.03, 0.015, 0.06, shutter)
                for k in range(1, 6):
                    y = y0 + (y1 - y0) * k / 6
                    self.quad("detail", s0 + 0.07, s0 + w - 0.07, y - 0.03, y + 0.02, 0.063, "#1f2a22" if shutter == GREEN else "#33241a" if shutter == BROWN else "#4c5155")

    def rail(self, u0, u1, y, d, kind, returns=True):
        """The balustrade of a balcony whose floor lies at `y`, `d` out of the wall."""
        spans = [(0, u0, u1)] + ([(1, u0, 0), (-1, u1, 0)] if returns else [])
        for way, a, b in spans:
            def piece(slot, p0, p1, y0, y1, t, colour=None, turn=False):
                if way == 0:
                    self.box(slot, p0, p1, y0, y1, d - t, d, colour, turn, "")
                else:
                    self.box(slot, a - t / 2 if way < 0 else a, (a if way < 0 else a + t / 2), y0, y1, p0, p1, colour, turn, "")
            lo, hi = (a, b) if way == 0 else (0.0, d - 0.05)
            if kind == "timber":
                piece("timber", lo, hi, y + 0.95, y + 1.05, 0.12, turn=True)
                piece("timber", lo, hi, y + 0.08, y + 0.17, 0.08, turn=True)
                n = max(2, round((hi - lo) / 0.27))
                for k in range(n):
                    c = lo + (hi - lo) * (k + 0.5) / n
                    piece("timber", c - 0.095, c + 0.095, y + 0.13, y + 0.97, 0.03)
            elif kind == "bars":
                piece("detail", lo, hi, y + 0.98, y + 1.04, 0.06, DARK)
                n = max(2, round((hi - lo) / 0.24))
                for k in range(n + 1):
                    c = lo + (hi - lo) * k / n
                    piece("detail", c - 0.013, c + 0.013, y, y + 0.98, 0.026, DARK)
            elif kind == "panel":
                piece("detail", lo, hi, y + 0.06, y + 0.98, 0.04, GLASSY)
                piece("detail", lo, hi, y + 0.98, y + 1.03, 0.07, ZINC)
            else:
                piece("plaster", lo, hi, y, y + 0.98, 0.12)
                piece("detail", lo, hi, y + 0.98, y + 1.02, 0.16, ZINC)

    def balcony(self, u0, u1, y, deep, kind, flowers=False, slab=None):
        slot = "timber" if kind == "timber" else "detail"
        self.box(slot, u0, u1, y - 0.18, y, 0, deep, slab or "#c9c6bd", True)
        if kind == "timber":
            n = max(2, round((u1 - u0) / 2.4))
            for k in range(n + 1):
                c = u0 + 0.12 + (u1 - u0 - 0.24) * k / n
                self.box("timber", c - 0.08, c + 0.08, y - 0.4, y - 0.18, 0, deep * 0.9, turn=True)
        self.rail(u0, u1, y, deep, kind)
        if flowers:
            self.box("detail", u0 + 0.25, u1 - 0.25, y + 0.84, y + 1.02, deep, deep + 0.2, BROWN)
            n = max(3, round((u1 - u0) / 0.42))
            for k in range(n):
                c = u0 + 0.35 + (u1 - u0 - 0.7) * (k + 0.5) / n
                s = 0.15 + 0.05 * ((k * 7) % 3)
                self.box("detail", c - s, c + s, y + 0.96, y + 1.12 + s * 0.6, deep + 0.0, deep + 0.27, (RED, LEAF, "#c2476a", LEAF)[k % 4], skip="")
            self.box("detail", u0 + 0.3, u1 - 0.3, y + 0.74, y + 0.95, deep + 0.18, deep + 0.28, LEAF)


def row(half, n, w, margin=1.0):
    """Middles of `n` windows of width `w` on a wall."""
    room = 2 * half - 2 * margin
    return [(-half + margin + room * (k + 0.5) / n - w / 2, -half + margin + room * (k + 0.5) / n + w / 2) for k in range(n)]


def gable_roof(h, W, D, eave, rise, ex, ez, timber, solar=False, rafters=True, gutter=ZINC):
    slope = rise / (D / 2)
    low, x, z, t = eave - slope * ez, W / 2 + ex, D / 2 + ez, 0.24
    top = eave + rise
    for s in (-1, 1):
        a = [(-x, low + t, s * z), (x, low + t, s * z), (x, top + t, 0), (-x, top + t, 0)]
        b = [(-x, low, s * z), (-x, top, 0), (x, top, 0), (x, low, s * z)]
        h.poly("roof", a if s > 0 else a[::-1])
        h.poly("timber", b if s > 0 else b[::-1])
        q = [(-x, low, s * z), (x, low, s * z), (x, low + t, s * z), (-x, low + t, s * z)]
        h.poly("timber", q if s > 0 else q[::-1], turn=True)
        for e in (-1, 1):
            v = [(e * x, low, s * z), (e * x, low + t, s * z), (e * x, top + t, 0), (e * x, top, 0)]
            h.poly("timber", v if e * s < 0 else v[::-1], turn=True)
        h.box("detail", (-x, low + 0.05, s * z), (x, low + 0.19, s * (z + 0.13)), gutter)
        for e in (-1, 1):
            h.box("detail", (e * (W / 2 - 0.25), 0.1, s * (D / 2 + 0.02)), (e * (W / 2 - 0.15), low + 0.1, s * (D / 2 + 0.12)), gutter)
        if rafters:
            n = max(3, round(W / 0.95))
            for k in range(n + 1):
                c, w = -W / 2 + W * k / n, 0.06
                y0, y1, z0, z1 = low - 0.16, eave - 0.16, s * z * 0.985, s * D / 2
                for q in ([(c + w, y0, z0), (c + w, y1, z1), (c + w, y1 + 0.17, z1), (c + w, y0 + 0.17, z0)], [(c - w, y0, z0), (c + w, y0, z0), (c + w, y0 + 0.17, z0), (c - w, y0 + 0.17, z0)],
                          [(c - w, y0, z0), (c - w, y0 + 0.17, z0), (c - w, y1 + 0.17, z1), (c - w, y1, z1)], [(c - w, y0, z0), (c - w, y1, z1), (c + w, y1, z1), (c + w, y0, z0)]):
                    h.poly("timber", q[::-1] if s > 0 else q)
        for e in (-1, 1):
            for f in ((0.0, 0.5, 0.97) if ex > 0.8 else ()):
                y, c = top - slope * f * D / 2 - 0.02, s * f * D / 2
                if f or s > 0:
                    h.box("timber", (e * W / 2, y - 0.24, c - 0.09), (e * (x - 0.12), y - 0.02, c + 0.09), turn=True)
    h.box("roof", (-x, top + t - 0.03, -0.14), (x, top + t + 0.07, 0.14))
    if solar:
        n = Vector((0, D / 2, rise)).normalized()
        along = Vector((0, rise, -D / 2)).normalized()
        o = Vector((0, eave + t, D / 2)) + n * 0.1
        L = (Vector((0, rise, D / 2))).length
        for i in range(int(W * 0.62 / 1.08)):
            for j in range(2 if L < 6.5 else 3):
                p = o + Vector((-W * 0.33 + i * 1.08, 0, 0)) + along * (0.7 + j * 1.76)
                c = [p, p + Vector((1.03, 0, 0)), p + Vector((1.03, 0, 0)) + along * 1.7, p + along * 1.7]
                h.poly("detail", c, BLUE)
                g = n * 0.004
                h.poly("detail", [c[0] + Vector((0.49, 0, 0)) + g, c[0] + Vector((0.53, 0, 0)) + g, c[3] + Vector((0.53, 0, 0)) + g, c[3] + Vector((0.49, 0, 0)) + g], "#5b6675")
    return top + t, slope


def chimney(h, x, z, y0, y1, colour="#a29a8d"):
    h.box("detail", (x - 0.32, y0, z - 0.32), (x + 0.32, y1, z + 0.32), colour, skip="d")
    h.box("detail", (x - 0.4, y1, z - 0.4), (x + 0.4, y1 + 0.1, z + 0.4), "#6f6b64")
    h.box("detail", (x - 0.22, y1 + 0.1, z - 0.22), (x + 0.22, y1 + 0.34, z + 0.22), DARK, skip="d")
    h.box("detail", (x - 0.36, y1 + 0.34, z - 0.36), (x + 0.36, y1 + 0.39, z + 0.36), ZINC)


def dormer(h, x, s, W, D, eave, slope, frame, width=2.2):
    """A small gabled dormer on the slope at side `s`."""
    zf, y0 = s * D * 0.36, eave + slope * D * 0.14 + 0.2
    y1, w = y0 + 1.45, width / 2
    back = lambda y: s * max(0.05, D / 2 - (y - eave - 0.22) / slope)
    P = lambda u, y, z: (x + u * s, y, z)
    h.poly("plaster", [P(-w, y0, zf), P(w, y0, zf), P(w, y1, zf), P(-w, y1, zf)])
    h.poly("timber", [P(-w, y1, zf), P(w, y1, zf), P(0, y1 + w * 0.7, zf)])
    h.poly("glass", [P(-w + 0.4, y0 + 0.2, zf + s * 0.02), P(w - 0.4, y0 + 0.2, zf + s * 0.02), P(w - 0.4, y1 - 0.1, zf + s * 0.02), P(-w + 0.4, y1 - 0.1, zf + s * 0.02)])
    for a, b, c, d in ((-w + 0.34, w - 0.34, y0 + 0.14, y0 + 0.24), (-w + 0.34, w - 0.34, y1 - 0.14, y1 - 0.04), (-w + 0.34, -w + 0.43, y0 + 0.2, y1 - 0.1), (w - 0.43, w - 0.34, y0 + 0.2, y1 - 0.1), (-0.05, 0.05, y0 + 0.2, y1 - 0.1)):
        h.poly("detail", [P(a, c, zf + s * 0.035), P(b, c, zf + s * 0.035), P(b, d, zf + s * 0.035), P(a, d, zf + s * 0.035)], frame)
    for e in (-1, 1):
        q = [P(e * w, y0, zf), P(e * w, y0, back(y0)), P(e * w, y1, back(y1)), P(e * w, y1, zf)]
        h.poly("plaster", q if e > 0 else q[::-1])
        o, yl, yt = w + 0.28, y1 - 0.2, y1 + w * 0.7 + 0.1
        r = [P(e * o, yl, zf + s * 0.35), P(e * o, yl, back(yl)), P(0, yt, back(yt)), P(0, yt, zf + s * 0.35)]
        h.poly("roof", r if e > 0 else r[::-1])
        u = [(a, b - 0.1, c) for a, b, c in r]
        h.poly("timber", u[::-1] if e > 0 else u)
        v = [r[0], r[3], u[3], u[0]]
        h.poly("timber", v if e > 0 else v[::-1], turn=True)


def door(w, u, y=0.0, colour=DOOR, porch="roof", timber=True):
    o = (u - 0.62, u + 0.62, y + 0.02, y + 2.25)
    a = w.at
    w.quad("detail", o[0], o[1], o[2], o[3], 0.02, colour)
    for q in ((o[0] - 0.1, o[0], 0, 2.35), (o[1], o[1] + 0.1, 0, 2.35), (o[0] - 0.1, o[1] + 0.1, 2.25, 2.37)):
        w.box("detail", q[0], q[1], y + q[2], y + q[3], 0, 0.06, WHITE if not timber else BROWN)
    w.quad("glass", u - 0.18, u + 0.36, y + 1.2, y + 2.0, 0.03)
    w.box("detail", u - 1.1, u + 1.1, -0.6, y + 0.02, 0, 1.1, STONE, skip="")
    if porch == "roof":
        for q in ([a(u - 1.3, y + 2.55, 1.3), a(u + 1.3, y + 2.55, 1.3), a(u + 1.3, y + 3.1, 0), a(u - 1.3, y + 3.1, 0)],):
            w.h.poly("roof", q)
            w.h.poly("timber", [p - UP * 0.1 for p in q][::-1])
            w.box("timber", u - 1.3, u + 1.3, y + 2.42, y + 2.56, 1.18, 1.3, turn=True, skip="")
        for s in (-1.15, 1.05):
            w.box("timber", u + s, u + s + 0.1, y, y + 2.45, 1.16, 1.26, skip="")
    elif porch == "slab":
        w.box("detail", u - 1.2, u + 1.2, y + 2.5, y + 2.64, 0, 1.2, GREY, skip="")


def base(h, W, D, y=0.35, colour=STONE):
    """The plinth: it goes into the hill."""
    h.box("detail", (-W / 2 - 0.04, FOOT, -D / 2 - 0.04), (W / 2 + 0.04, y, D / 2 + 0.04), colour, skip="d")


def pitched_house(W, D, H, floors, pitch, *, ex=1.1, ez=1.1, timber_from=None, gable_timber=True, balconies=(), rail="timber", flowers=True, shutter=None,
                  frame=WHITE, dormers=0, solar=False, rafters=True, surround=False, barn=0.0, win=(1.15, 1.3), porch="roof", hip=False, chimneys=1, terrace=True):
    h = House()
    rise = pitch * D / 2
    eave = H - rise - 0.24
    storey = (eave - 0.15) / floors
    # The lowest floor is a little higher, the rest is even.
    level = [0.15 + storey * k for k in range(floors)]
    house = W * (1 - barn)
    walls = {s: Wall(h, s, W, D) for s in "ewsn"}
    base(h, W, D)
    ww, wh = win
    split = level[timber_from] if timber_from is not None and timber_from < floors else None
    for s, w in walls.items():
        side = s in "sn"
        n = max(2, round((2 * w.half - 1.6) / (3.0 if not side else 3.3)))
        opens, doors = [], []
        for f, y in enumerate(level):
            for k, (a, b) in enumerate(row(w.half, n, ww, 0.7)):
                mid = (a + b) / 2
                x = w.at(mid, 0).x
                if barn and x < W / 2 - house + 0.4:
                    continue
                if s == "w" and barn:
                    continue
                if side and f == 0 and k == n // 2 and s == "s":
                    doors.append(mid)
                    continue
                french = s == "e" and ((f in balconies) or (f == 0 and terrace)) and k % 2 == (0 if n > 2 else k % 2)
                if french:
                    c = mid
                    opens.append((c - 0.85, c + 0.85, y + 0.08, y + 2.2, True))
                elif not ((k + f) % 7 == 5 and side):
                    s0 = min(0.95, storey - wh - 0.35)
                    opens.append((a, b, y + s0, y + s0 + wh, False))
        parts = [(0.0, eave)] if split is None else [(0.0, split), (split, eave)]
        for k, (y0, y1) in enumerate(parts):
            slot = "timber" if k else "plaster"
            holes = [o for o in opens if y0 <= o[2] < y1]
            if barn and side:
                # The barn half is boarded.
                cut = (W / 2 - house) * (1 if w.t.x > 0 else -1)
                lo, hi = (-w.half, cut) if w.t.x > 0 else (cut, w.half)
                w.quad("timber", lo, hi, y0, y1)
                rest = (cut, w.half) if w.t.x > 0 else (-w.half, cut)
                us = sorted({*rest, *(v for o in holes for v in o[:2])})
                ys = sorted({y0, y1, *(v for o in holes for v in o[2:4])})
                for u0, u1 in zip(us, us[1:]):
                    for v0, v1 in zip(ys, ys[1:]):
                        if not any(o[0] < (u0 + u1) / 2 < o[1] and o[2] < (v0 + v1) / 2 < o[3] for o in holes):
                            w.quad(slot, u0, u1, v0, v1)
                if k == 0:
                    m = (lo + hi) / 2
                    w.box("detail", m - 1.9, m + 1.9, 0.05, 3.4, 0.02, 0.09, "#3b2a1c")
                    w.box("timber", m - 2.0, m + 2.0, 3.4, 3.58, 0, 0.16, turn=True)
                    for q in (m - 1.9, m - 0.06, m + 1.78):
                        w.box("timber", q, q + 0.12, 0.05, 3.4, 0.05, 0.13)
            else:
                w.fill("timber" if barn and s == "w" else slot, y0, y1, holes)
        for o in opens:
            y = o[2]
            slot = "timber" if split is not None and y >= split else "plaster"
            tight = (2 * w.half - 1.4) / n < ww * 2.15
            w.window(o[:4], slot, frame, None if o[4] or tight else shutter, not o[4], wings=2, transom=False, surround=surround and slot == "plaster" and not o[4])
        for u in doors:
            door(w, u, 0.12, porch=porch, timber=frame != DARK)
        if split is not None:
            w.box("timber", -w.half - 0.05, w.half + 0.05, split - 0.16, split + 0.06, 0, 0.07, turn=True)
    e = walls["e"]
    for f in balconies:
        if f < floors:
            e.balcony(-e.half * 0.9, e.half * 0.9, level[f] + 0.02, min(1.15, ex) if ex > 0.8 else 1.15, rail, flowers)
    slope = rise / (D / 2)
    if hip:
        hip_roof(h, W, D, eave, rise, ex, ez)
    else:
        gable_slot = "timber" if gable_timber or split is not None else "plaster"
        for s in "ew":
            w = walls[s]
            h.poly("timber" if barn and s == "w" else gable_slot, [w.at(-w.half, eave), w.at(w.half, eave), w.at(0, eave + rise)])
            if s == "w" and barn:
                continue
            if rise > 2.0:
                hh = min(1.15, rise - 1.0)
                o = (-0.55, 0.55, eave + 0.35, eave + 0.35 + hh)
                w.quad("glass", *o, 0.02)
                for q in ((o[0] - 0.07, o[1] + 0.07, o[2] - 0.07, o[2] + 0.02), (o[0] - 0.07, o[1] + 0.07, o[3] - 0.02, o[3] + 0.07), (o[0] - 0.07, o[0] + 0.02, o[2], o[3]), (o[1] - 0.02, o[1] + 0.07, o[2], o[3]), (-0.04, 0.04, o[2], o[3])):
                    w.box("detail", *q, 0, 0.06, frame)
            if gable_slot == "timber" and split is None:
                w.box("timber", -w.half - 0.02, w.half + 0.02, eave - 0.1, eave + 0.1, 0, 0.08, turn=True)
        gable_roof(h, W, D, eave, rise, ex, ez, True, solar, rafters)
    for k in range(chimneys):
        x = W * (0.18 - 0.42 * k)
        chimney(h, x, -D * 0.12, eave + rise - slope * D * 0.12, eave + rise + 0.95)
    for k in range(dormers):
        for s in (-1, 1):
            if not (solar and s > 0):
                dormer(h, W * ((k + 0.5) / dormers - 0.5) * 0.8, s, W, D, eave, slope, frame)
    return h


def hip_roof(h, W, D, eave, rise, ex, ez):
    slope, t = rise / (D / 2), 0.2
    low, x, z, top, r = eave - slope * ez, W / 2 + ex, D / 2 + ez, eave + rise + 0.0, max(0.0, W / 2 - D / 2 * 0.92)
    c = [(-x, low + t, -z), (x, low + t, -z), (x, low + t, z), (-x, low + t, z)]
    a, b = (-r, top + t, 0), (r, top + t, 0)
    h.poly("roof", [c[3], c[2], b, a])
    h.poly("roof", [c[1], c[0], a, b])
    h.poly("roof", [c[2], c[1], b])
    h.poly("roof", [c[0], c[3], a])
    h.poly("detail", [(-x, low, -z), (x, low, -z), (x, low, z), (-x, low, z)], WHITE)
    for p, q in (((-x, z), (x, z)), ((x, z), (x, -z)), ((x, -z), (-x, -z)), ((-x, -z), (-x, z))):
        h.poly("detail", [(p[0], low, p[1]), (q[0], low, q[1]), (q[0], low + t, q[1]), (p[0], low + t, p[1])], ZINC)


def flat_house(W, D, H, floors, *, rail="panel", balconies=True, attic=False, frame=DARK, shop=False, win=(1.7, 1.45), band=False):
    h = House()
    top = H - 0.45 - (2.7 if attic else 0)
    storey = (top - 0.1) / floors
    base(h, W, D, 0.2, "#77746e")
    walls = {s: Wall(h, s, W, D) for s in "ewsn"}
    for s, w in walls.items():
        side = s in "sn"
        n = max(2, round((2 * w.half - 1.2) / 3.5))
        opens, doors = [], []
        for f in range(floors):
            y = 0.1 + storey * f
            for k, (a, b) in enumerate(row(w.half, n, win[0], 0.6)):
                mid = (a + b) / 2
                if s == "s" and shop and f == 0:
                    opens.append((mid - (w.half - 0.6) / n + 0.2, mid + (w.half - 0.6) / n - 0.2, 0.35, min(3.0, storey - 0.7), 3))
                elif s == "n" and f == 0 and k == n // 2:
                    doors.append(mid)
                elif s == "s" and balconies and k % 3 != 2:
                    opens.append((mid - 1.2, mid + 1.2, y + 0.1, y + 2.3, 3))
                elif not (s in "ew" and k == n // 2 and n > 2):
                    s0 = min(0.9, storey - win[1] - 0.4)
                    opens.append((a, b, y + s0, y + s0 + win[1], 2))
        w.fill("plaster", 0.0, top + 0.45, opens)
        for o in opens:
            w.window(o[:4], "plaster", frame, None, o[4] == 2, wings=o[4], deep=0.2)
        for u in doors:
            door(w, u, 0.1, "#4b5257", "slab", False)
        if s == "s" and balconies:
            for f in range(1, floors):
                k = 0
                cols = row(w.half, n, win[0], 0.6)
                while k < n:
                    if k % 3 == 2:
                        k += 1
                        continue
                    j = min(k + 1, n - 1) if (k + 1) % 3 != 2 or k % 3 == 0 else k
                    a, b = cols[k][0] - 0.75, cols[j][1] + 0.75
                    w.balcony(max(-w.half + 0.1, a), min(w.half - 0.1, b), 0.1 + storey * f + 0.03, 1.5, rail, False, "#d4d1c9")
                    k = j + 1
        if s == "s" and shop:
            y = min(3.0, storey - 0.7)
            w.box("detail", -w.half + 0.2, w.half - 0.2, y + 0.12, y + 0.2, 0, 1.5, ZINC, skip="")
            w.box("detail", -w.half + 0.6, w.half * 0.1, y + 0.35, y + 0.95, 0, 0.12, RED)
            w.quad("detail", -w.half + 1.0, -w.half * 0.1, y + 0.54, y + 0.76, 0.125, WHITE)
        w.box("detail", -w.half - 0.06, w.half + 0.06, top + 0.45, top + 0.53, -0.3, 0.06, ZINC, skip="")
    h.poly("detail", [(-W / 2, top + 0.12, -D / 2), (-W / 2, top + 0.12, D / 2), (W / 2, top + 0.12, D / 2), (W / 2, top + 0.12, -D / 2)], "#8f8d86")
    if attic:
        aw, ad, y0 = W * 0.7, D * 0.66, top + 0.12
        h.box("plaster", (-aw / 2, y0, -ad / 2), (aw / 2, H - 0.25, ad / 2), skip="du")
        h.box("detail", (-aw / 2 - 0.7, H - 0.25, -ad / 2 - 0.7), (aw / 2 + 0.7, H, ad / 2 + 0.9), "#77797a")
        for k in range(max(2, int(aw / 3))):
            x = -aw / 2 + aw * (k + 0.5) / max(2, int(aw / 3))
            h.poly("glass", [(x - 1.1, y0 + 0.1, ad / 2 + 0.02), (x + 1.1, y0 + 0.1, ad / 2 + 0.02), (x + 1.1, y0 + 2.2, ad / 2 + 0.02), (x - 1.1, y0 + 2.2, ad / 2 + 0.02)])
            for a, b in ((-1.15, -1.05), (-0.04, 0.04), (1.05, 1.15)):
                h.box("detail", (x + a, y0 + 0.05, ad / 2), (x + b, y0 + 2.28, ad / 2 + 0.06), frame)
        for s in "sew":
            w = walls[s]
            n = round(2 * w.half / 1.6)
            w.box("detail", -w.half + 0.1, w.half - 0.1, top + 1.35, top + 1.4, -0.35, -0.3, DARK, skip="")
            for k in range(n + 1):
                c = -w.half + 0.1 + (2 * w.half - 0.24) * k / n
                w.box("detail", c, c + 0.04, top + 0.5, top + 1.35, -0.35, -0.3, DARK, skip="")
    else:
        h.box("detail", (W * 0.14, top + 0.12, -1.5), (W * 0.14 + 2.6, top + 1.1, 1.2), "#a5a6a3", skip="d")
        h.box("detail", (-W * 0.3, top + 0.12, -0.8), (-W * 0.3 + 1.4, top + 0.55, 0.6), GLASSY, skip="d")
        for k in range(3):
            x = -W * 0.18 + k * 1.3
            h.box("detail", (x, top + 0.12, D * 0.22), (x + 0.24, top + 0.75, D * 0.22 + 0.24), ZINC, skip="d")
    return h


def barn(W, D, H, pitch=0.42, stone=1.0, ex=1.0, ez=1.0):
    h = House()
    rise = pitch * D / 2
    eave = H - rise - 0.24
    base(h, W, D, stone, "#98928a")
    for s in "ewsn":
        w = Wall(h, s, W, D)
        w.quad("timber", -w.half, w.half, stone, eave)
        n = max(2, round(2 * w.half / 3.2))
        for k in range(n + 1):
            c = -w.half + 2 * w.half * k / n
            w.box("timber", max(-w.half, c - 0.1), min(w.half, c + 0.1), stone, eave, 0, 0.07)
        w.box("timber", -w.half, w.half, stone - 0.04, stone + 0.16, 0, 0.1, turn=True)
        if s in "ew":
            h.poly("timber", [w.at(-w.half, eave), w.at(w.half, eave), w.at(0, eave + rise)])
            w.box("timber", -w.half, w.half, eave - 0.1, eave + 0.1, 0, 0.09, turn=True)
            for k in range(-2, 3):
                w.quad("detail", k * 0.5 - 0.06, k * 0.5 + 0.06, eave + 0.3, eave + rise * 0.5, 0.012, "#120d09")
        if s in "es":
            d = min(1.9, w.half * 0.42)
            y1 = min(3.6, eave - 0.3)
            w.box("detail", -d, d, 0.05, y1, 0.02, 0.1, "#4a3524")
            for c in (-d, -0.07, d - 0.14):
                w.box("timber", c, c + 0.14, 0.05, y1, 0.06, 0.15)
            for y in (0.4, y1 * 0.5, y1 - 0.4):
                w.box("timber", -d, d, y, y + 0.14, 0.06, 0.14, turn=True)
            w.box("detail", -d - 0.3, d * 1.6, y1 + 0.02, y1 + 0.12, 0, 0.16, DARK)
        else:
            for k in range(n):
                c = -w.half + 2 * w.half * (k + 0.5) / n
                if k % 2 == 0 and eave - stone > 1.9:
                    w.quad("glass", c - 0.4, c + 0.4, stone + 0.5, stone + 1.1, 0.02)
                    for q in ((c - 0.46, c + 0.46, stone + 0.42, stone + 0.5), (c - 0.46, c + 0.46, stone + 1.1, stone + 1.18), (c - 0.46, c - 0.38, stone + 0.5, stone + 1.1), (c + 0.38, c + 0.46, stone + 0.5, stone + 1.1)):
                        w.box("detail", *q, 0, 0.05, WHITE)
    gable_roof(h, W, D, eave, rise, ex, ez, True, W > 18)
    return h


def garage(W, D, H):
    h = House()
    base(h, W, D, 0.15)
    for s in "ewsn":
        w = Wall(h, s, W, D)
        w.quad("plaster", -w.half, w.half, 0, H - 0.3)
        if s == "s":
            n = max(1, int(W / 3))
            for k in range(n):
                c = -w.half + 2 * w.half * (k + 0.5) / n
                w.quad("detail", c - 1.2, c + 1.2, 0.05, 2.2, 0.02, "#c9cbc9")
                for j in range(1, 6):
                    w.quad("detail", c - 1.2, c + 1.2, 0.05 + j * 0.36, 0.08 + j * 0.36, 0.024, "#8c8f8f")
                for q in ((c - 1.3, c - 1.2, 0, 2.3), (c + 1.2, c + 1.3, 0, 2.3), (c - 1.3, c + 1.3, 2.2, 2.3)):
                    w.box("detail", *q, 0, 0.06, WHITE)
        elif s == "e":
            w.quad("detail", -0.5, 0.45, 0.05, 2.1, 0.02, BROWN)
    h.box("detail", (-W / 2 - 0.25, H - 0.3, -D / 2 - 0.25), (W / 2 + 0.25, H, D / 2 + 0.4), "#7d7f7e")
    return h


def hall(W, D, H, office=True):
    """A works hall: ribbed metal, roller doors, a window band, roof lights."""
    h = House()
    base(h, W, D, 0.6, "#a3a09a")
    for s in "ewsn":
        w = Wall(h, s, W, D)
        lo, hi = H - 2.6, H - 1.4
        n = max(2, round(2 * w.half / 5.0))
        band = [(-w.half + 0.8, w.half - 0.8, lo, hi)] if s != "w" else []
        w.fill("plaster", 0.0, H, band)
        for o in band:
            a, b = o[0], o[1]
            m = max(3, round((b - a) / 1.6))
            w.window(o, "plaster", "#c9cccb", wings=m, sill=False, deep=0.12)
        k = round(2 * w.half / 0.6)
        for j in range(k + 1):
            c = -w.half + 2 * w.half * j / k
            w.box("plaster", max(-w.half, c - 0.05), min(w.half, c + 0.05), 0.6, lo - 0.12 if band else H - 0.35, 0, 0.045, skip="nsew"[("snwe").index(s)] + "ud")
        w.box("detail", -w.half - 0.06, w.half + 0.06, H - 0.32, H + 0.06, 0, 0.1, GREY)
        if s in "se":
            for j in range(n):
                c = -w.half + 2 * w.half * (j + 0.5) / n
                if j % 2 == 0 and lo > 3.9:
                    w.box("detail", c - 1.75, c + 1.75, 0.05, 3.7, 0.03, 0.09, "#d3d5d2")
                    for y in range(1, 9):
                        w.quad("detail", c - 1.75, c + 1.75, 0.05 + y * 0.41, 0.09 + y * 0.41, 0.093, "#9da1a1")
                    for q in ((c - 1.95, c - 1.75, 0, 3.9), (c + 1.75, c + 1.95, 0, 3.9), (c - 1.95, c + 1.95, 3.7, 3.9)):
                        w.box("detail", *q, 0, 0.14, "#4c5357")
                elif lo > 2.9:
                    w.box("detail", c - 0.55, c + 0.55, 0.05, 2.2, 0.02, 0.08, "#5d666b")
                    w.box("detail", c - 0.9, c + 0.9, 2.5, 2.6, 0, 0.9, GREY, skip="")
    h.poly("detail", [(-W / 2, H, -D / 2), (-W / 2, H, D / 2), (W / 2, H, D / 2), (W / 2, H, -D / 2)], "#96978f")
    n = max(2, round(W / 6))
    for k in range(n):
        x = -W / 2 + W * (k + 0.5) / n
        h.box("detail", (x - 0.8, H, -D * 0.3), (x + 0.8, H + 0.5, D * 0.3), "#b9c6c7", skip="d")
    h.box("detail", (W * 0.36, H, D * 0.34), (W * 0.36 + 1.8, H + 1.2, D * 0.34 + 1.4), ZINC, skip="d")
    return h


def hedge():
    h, rng = House(), random.Random(3)
    L, n = 2.7, 10
    ring = [(-0.42, -0.6), (-0.47, 0.2), (-0.46, 0.7), (-0.44, 1.12), (-0.3, 1.32), (0.0, 1.38), (0.3, 1.32), (0.44, 1.12), (0.46, 0.7), (0.47, 0.2), (0.42, -0.6)]
    grid = [[(-L / 2 + L * i / n, y + rng.uniform(-0.035, 0.035) * (y > 0), z + rng.uniform(-0.05, 0.05)) for z, y in ring] for i in range(n + 1)]
    for i in range(n):
        for j in range(len(ring) - 1):
            h.poly("leaf", (grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], grid[i][j]), "#5d7a42")
    for e, g in ((-1, grid[0]), (1, grid[-1])):
        for j in range(1, len(ring) - 1):
            q = (g[0], g[j], g[j + 1])
            h.poly("leaf", q if e > 0 else q[::-1], "#5d7a42")
    return h


def fence():
    h = House()
    for x in (-1.25, 0.0):
        h.box("timber", (x - 0.05, -0.6, -0.05), (x + 0.05, 1.08, 0.05), skip="d")
    for y in (0.3, 0.78):
        h.box("timber", (-1.3, y, 0.03), (1.3, y + 0.09, 0.07), turn=True)
    for k in range(17):
        x = -1.25 + 2.5 * (k + 0.5) / 17
        h.box("timber", (x - 0.045, 0.1, 0.07), (x + 0.045, 1.0 + 0.03 * (k % 2), 0.095), skip="d")
    return h


def car():
    """A parked estate car on a paved bay. The paint takes the tint of a wall."""
    h = House()
    h.box("detail", (-3.0, -0.9, -1.6), (3.0, 0.03, 1.6), "#8d8981", skip="d")
    side = [(-2.2, 0.32), (2.2, 0.32), (2.25, 0.72), (2.05, 0.92), (1.05, 1.02), (0.35, 1.45), (-1.75, 1.48), (-2.15, 1.05)]
    for e in (-1, 1):
        w = lambda y: 0.9 if y < 1.1 else 0.68
        q = [(x, y, e * w(y)) for x, y in side[:5] + side[7:]]
        h.poly("plaster", q if e > 0 else q[::-1])
        g = [(1.05, 1.02, e * 0.9), (0.35, 1.45, e * 0.68), (-1.75, 1.48, e * 0.68), (-2.15, 1.05, e * 0.9)]
        h.poly("detail", g if e > 0 else g[::-1], "#1a2128")
        for x in (-1.35, 1.38):
            for r, c, d in ((0.33, "#1b1b1c", 0.01), (0.2, "#9aa0a3", 0.02)):
                o = [(x + r * a, 0.34 + r * b, e * (0.9 + d)) for a, b in ((1, 0), (0.7, 0.7), (0, 1), (-0.7, 0.7), (-1, 0), (-0.7, -0.7), (0, -1), (0.7, -0.7))]
                h.poly("detail", o if e > 0 else o[::-1], c)
        h.box("detail", (2.12, 0.66, e * 0.5), (2.26, 0.8, e * 0.86), "#e8ecec")
        h.box("detail", (-2.24, 0.74, e * 0.6), (-2.12, 0.94, e * 0.88), "#9a1d1a")
    for a, b, glass in ((0, 1, False), (1, 2, False), (2, 3, False), (3, 4, False), (4, 5, True), (5, 6, False), (6, 7, True), (7, 0, False)):
        (x0, y0), (x1, y1) = side[a], side[b]
        w0, w1 = (0.9 if y0 < 1.1 else 0.68), (0.9 if y1 < 1.1 else 0.68)
        q = [(x0, y0, w0), (x0, y0, -w0), (x1, y1, -w1), (x1, y1, w1)]
        h.poly("detail" if glass or b == 1 else "plaster", q, "#1a2128" if glass or b == 1 else None)
    return h


def shed():
    return barn(3.2, 2.6, 2.7, 0.5, 0.12, 0.3, 0.3)


def woodpile():
    h, rng = House(), random.Random(5)
    for x in (-1.5, 1.5):
        h.box("timber", (x - 0.05, -0.5, -0.4), (x + 0.05, 1.75, 0.4), skip="d")
    h.poly("roof", [(-1.75, 1.7, 0.6), (1.75, 1.7, 0.6), (1.75, 1.95, -0.5), (-1.75, 1.95, -0.5)])
    h.poly("timber", [(-1.75, 1.68, 0.6), (-1.75, 1.93, -0.5), (1.75, 1.93, -0.5), (1.75, 1.68, 0.6)])
    h.box("detail", (-1.45, 0.05, -0.38), (1.45, 1.5, 0.3), "#3a2a1c")
    for j in range(9):
        for i in range(17):
            x, y, r = -1.36 + i * 0.17 + 0.085 * (j % 2), 0.13 + j * 0.16, 0.078
            h.poly("detail", [(x + r * a, y + r * b, 0.31 + rng.uniform(0, 0.05)) for a, b in ((1, 0), (0.5, 0.87), (-0.5, 0.87), (-1, 0), (-0.5, -0.87), (0.5, -0.87))], rng.choice(("#c69a62", "#b98a55", "#d2ac78", "#a87c4c")))
    return h


def loose_window(french):
    """A window that stands on a wall drawn from a map outline: x along the wall, +Z out of it, y = 0 the lower edge."""
    h = House()
    w = Wall(h, "s", 0, 0)
    u, y1, f = (0.95, 2.15, 0.08) if french else (0.62, 1.45, 0.075)
    w.quad("glass", -u, u, 0, y1, 0.02)
    for q in ((-u, u, 0, f), (-u, u, y1 - f, y1), (-u, -u + f, 0, y1), (u - f, u, 0, y1), (-f * 0.6, f * 0.6, 0, y1)):
        w.box("detail", *q, 0, 0.07, WHITE)
    for q in ((-u - 0.13, u + 0.13, y1, y1 + 0.15), (-u - 0.13, -u, 0, y1), (u, u + 0.13, 0, y1)):
        w.box("detail", *q, 0, 0.035, "#f3f0e8")
    if french:
        w.balcony(-1.6, 1.6, -0.02, 1.15, "bars", False, "#d4d1c9")
    else:
        w.box("detail", -u - 0.16, u + 0.16, -0.08, 0, 0, 0.13, "#b9b5aa")
    return h


MODELS = {
    # Tyrol: shallow gables, wide eaves, boarded upper floors and carved balconies.
    "tirol-small": lambda: pitched_house(11, 10, 8.4, 2, 0.44, balconies=(1,), shutter=GREEN, surround=True),
    "tirol-house": lambda: pitched_house(14, 12, 9.2, 2, 0.42, ex=1.3, timber_from=1, balconies=(1,), shutter=BROWN, solar=True),
    "tirol-farm": lambda: pitched_house(19, 13, 10.6, 3, 0.42, ex=1.4, ez=1.3, timber_from=2, balconies=(1, 2), shutter=GREEN, surround=True, chimneys=2),
    "tirol-pension": lambda: pitched_house(22, 14, 13.2, 4, 0.4, ex=1.4, ez=1.2, timber_from=3, balconies=(1, 2, 3), shutter=None, surround=True, chimneys=2),
    # Upper Bavaria: steeper red roofs, white walls, one long balcony; farms with the barn under the same ridge.
    "bavaria-small": lambda: pitched_house(12, 10, 8.6, 2, 0.52, gable_timber=False, balconies=(1,), shutter=GREEN),
    "bavaria-house": lambda: pitched_house(15, 11, 9.2, 2, 0.5, balconies=(1,), shutter=BROWN, dormers=1, solar=True),
    "bavaria-farm": lambda: pitched_house(27, 13, 10.4, 2, 0.5, balconies=(1,), shutter=GREEN, barn=0.48, surround=True),
    # Swiss lake shores: steep tile roofs with small eaves, dormers, shutters, metal balconies.
    "swiss-small": lambda: pitched_house(11, 10, 9.2, 2, 0.74, ex=0.6, ez=0.7, gable_timber=False, balconies=(1,), rail="bars", flowers=False, shutter=GREEN, dormers=1),
    "swiss-house": lambda: pitched_house(15, 11, 9.8, 2, 0.7, ex=0.6, ez=0.7, gable_timber=False, balconies=(1,), rail="bars", flowers=False, shutter=GREY, dormers=2),
    "swiss-block": lambda: pitched_house(22, 12, 12.6, 3, 0.6, ex=0.5, ez=0.6, gable_timber=False, balconies=(1, 2), rail="wall", flowers=False, shutter=GREY, dormers=3, rafters=False, porch="slab"),
    # Shapes that every region has: a narrow house, a cabin and a row of homes.
    "narrow": lambda: pitched_house(14, 7.5, 8.2, 2, 0.6, ex=0.8, ez=0.8, balconies=(1,), shutter=BROWN),
    "cabin": lambda: pitched_house(8, 6, 5.4, 1, 0.62, ex=0.8, ez=0.8, shutter=GREEN, win=(1.0, 1.1), rafters=True),
    "row": lambda: pitched_house(27, 9.5, 8.8, 2, 0.62, ex=0.4, ez=0.6, gable_timber=False, rail="bars", flowers=False, dormers=4, rafters=False, chimneys=2),
    "hip-villa": lambda: pitched_house(13, 12, 9.4, 2, 0.6, ex=0.7, ez=0.7, hip=True, balconies=(1,), rail="bars", flowers=False, shutter=GREEN, rafters=False),
    "hip-block": lambda: pitched_house(20, 13, 11.4, 3, 0.5, ex=0.6, ez=0.6, hip=True, balconies=(1, 2), rail="bars", flowers=False, shutter=GREY, rafters=False, porch="slab"),
    # Flat roofs of all three legs.
    "flat-villa": lambda: flat_house(14, 11, 6.6, 2),
    "flat-block": lambda: flat_house(21, 14, 10.0, 3, rail="wall"),
    "flat-attic": lambda: flat_house(24, 14, 13.6, 3, attic=True),
    "flat-long": lambda: flat_house(38, 13, 9.4, 3, rail="wall"),
    "flat-shop": lambda: flat_house(22, 15, 7.2, 2, balconies=False, shop=True),
    # City blocks beside the stations.
    "city-house": lambda: pitched_house(20, 14, 18.6, 5, 0.66, ex=0.25, ez=0.55, gable_timber=False, balconies=(2, 3), rail="bars", flowers=False, surround=True, dormers=4, rafters=False, porch="slab", win=(1.15, 1.7), terrace=False, chimneys=2),
    "city-flat": lambda: flat_house(26, 14, 19.4, 6, rail="wall"),
    "city-office": lambda: flat_house(30, 16, 22, 6, balconies=False, shop=True, win=(2.4, 1.8)),
    # Farm and works buildings.
    "barn-small": lambda: barn(9, 7, 5.4, stone=0.5, ex=0.7, ez=0.7),
    "barn-large": lambda: barn(20, 12, 8.8),
    "garage": lambda: garage(7, 6, 3.0),
    "hall-small": lambda: hall(22, 14, 6.6),
    "hall-large": lambda: hall(36, 22, 8.6),
    "loose-window": lambda: loose_window(False),
    "loose-balcony": lambda: loose_window(True),
    # The yard of a house.
    "yard-hedge": hedge,
    "yard-fence": fence,
    "yard-car": car,
    "yard-shed": shed,
    "yard-wood": woodpile,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    out = Path(argv[0])
    out.mkdir(parents=True, exist_ok=True)
    for name in argv[1:] or MODELS:
        MODELS[name]().export(out / f"{name}.raw.glb")


if __name__ == "__main__":
    main()
