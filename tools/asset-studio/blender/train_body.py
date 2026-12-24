"""The skin of a train and everything painted on it. Metres, Y up from the rail head, nose along +Z.

The photographs behind the numbers are in docs/landscape/train/refs/player-fleet.md.
"""

import bisect
import json
import math
import os

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_rounded_frame,
    add_tube,
    finalize_bmesh,
    make_pbr_material,
)

TIP = 9.55
REAR = 18.55
HALF_W = 1.52
BAYS = [2.2 * i for i in range(-3, 4)]
PAIRS = [z + dz for z in BAYS for dz in (-0.55, 0.55)]

# u from the tip, top, height of the widest point, bottom, half width, exponent above and below that point.
CABS = {
    "cr400bf": [
        (0.00, 1.42, 1.32, 1.22, 0.42, 2.2, 2.2),
        (0.04, 1.51, 1.28, 1.06, 0.68, 2.3, 2.4),
        (0.15, 1.58, 1.20, 0.86, 0.93, 2.4, 2.8),
        (0.37, 1.65, 1.12, 0.64, 1.12, 2.4, 3.2),
        (0.67, 1.79, 1.08, 0.52, 1.23, 2.3, 3.6),
        (0.96, 1.96, 1.08, 0.44, 1.30, 2.2, 4.0),
        (1.41, 2.21, 1.10, 0.36, 1.37, 2.1, 4.4),
        (2.15, 2.62, 1.16, 0.30, 1.44, 2.1, 5.0),
        (2.89, 2.95, 1.24, 0.29, 1.48, 2.1, 5.0),
        (3.63, 3.19, 1.34, 0.29, 1.50, 2.15, 5.0),
        (4.38, 3.39, 1.46, 0.29, 1.51, 2.3, 5.0),
        (5.12, 3.53, 1.58, 0.29, 1.52, 2.5, 5.0),
        (5.86, 3.63, 1.70, 0.29, 1.52, 2.8, 5.0),
        (6.60, 3.71, 1.80, 0.29, 1.52, 3.2, 5.0),
        (7.60, 3.78, 1.88, 0.29, 1.52, 3.9, 5.0),
        (8.60, 3.80, 1.90, 0.29, 1.52, 4.5, 5.0),
    ],
    "e5": [
        (0.00, 1.22, 1.16, 1.10, 0.26, 2.0, 2.0),
        (0.04, 1.36, 1.16, 0.97, 0.52, 2.0, 2.0),
        (0.14, 1.52, 1.16, 0.84, 0.78, 1.95, 2.0),
        (0.35, 1.70, 1.17, 0.71, 1.00, 1.9, 2.0),
        (0.70, 1.87, 1.18, 0.60, 1.17, 1.85, 2.1),
        (1.15, 2.00, 1.19, 0.51, 1.28, 1.85, 2.2),
        (2.00, 2.14, 1.20, 0.40, 1.37, 1.85, 2.5),
        (3.10, 2.28, 1.22, 0.33, 1.42, 1.85, 3.0),
        (4.20, 2.42, 1.27, 0.30, 1.46, 1.85, 3.8),
        (5.20, 2.57, 1.36, 0.29, 1.50, 1.9, 4.6),
        (6.50, 2.83, 1.50, 0.28, 1.52, 2.1, 5.0),
        (8.00, 3.20, 1.65, 0.28, 1.52, 2.8, 5.0),
        (9.30, 3.48, 1.73, 0.28, 1.52, 4.2, 5.0),
        (10.40, 3.58, 1.75, 0.28, 1.52, 6.0, 5.0),
    ],
    "acela": [
        (0.00, 1.42, 1.22, 0.90, 0.62, 2.6, 2.6),
        (0.04, 1.60, 1.21, 0.74, 0.90, 2.8, 2.8),
        (0.14, 1.77, 1.20, 0.65, 1.10, 2.9, 3.0),
        (0.36, 1.95, 1.20, 0.59, 1.23, 2.9, 3.2),
        (0.80, 2.17, 1.20, 0.54, 1.33, 2.8, 3.5),
        (1.35, 2.40, 1.24, 0.50, 1.40, 2.8, 3.8),
        (1.95, 2.68, 1.32, 0.46, 1.45, 2.9, 4.2),
        (2.40, 2.96, 1.42, 0.44, 1.48, 3.1, 4.6),
        (2.95, 3.36, 1.56, 0.44, 1.50, 3.4, 5.0),
        (3.45, 3.67, 1.70, 0.44, 1.51, 3.7, 5.0),
        (4.00, 3.86, 1.82, 0.44, 1.52, 4.0, 5.0),
        (4.80, 3.96, 1.92, 0.44, 1.52, 4.3, 5.0),
        (5.80, 4.00, 1.96, 0.44, 1.52, 4.5, 5.0),
    ],
    "lyria": [
        (0.00, 1.24, 1.02, 0.80, 0.46, 2.3, 2.3),
        (0.04, 1.44, 1.00, 0.64, 0.76, 2.4, 2.5),
        (0.13, 1.66, 0.98, 0.54, 0.98, 2.5, 2.8),
        (0.32, 1.88, 0.97, 0.47, 1.14, 2.5, 3.2),
        (0.65, 2.10, 0.98, 0.43, 1.26, 2.5, 3.6),
        (1.10, 2.32, 1.02, 0.41, 1.35, 2.5, 4.0),
        (1.75, 2.64, 1.12, 0.40, 1.42, 2.5, 4.4),
        (2.45, 3.03, 1.28, 0.40, 1.47, 2.6, 5.0),
        (3.15, 3.42, 1.48, 0.40, 1.50, 2.8, 5.0),
        (3.90, 3.76, 1.70, 0.40, 1.51, 3.2, 5.0),
        (4.70, 4.02, 1.90, 0.40, 1.52, 3.8, 5.0),
        (5.60, 4.19, 2.04, 0.40, 1.52, 4.8, 5.0),
        (6.80, 4.28, 2.10, 0.40, 1.52, 6.0, 5.0),
    ],
    "giruno": [
        (0.00, 1.34, 1.10, 0.86, 0.74, 3.4, 3.0),
        (0.04, 1.42, 1.09, 0.76, 0.93, 3.8, 3.0),
        (0.10, 1.52, 1.08, 0.69, 1.05, 4.0, 3.2),
        (0.28, 1.74, 1.08, 0.60, 1.18, 4.3, 3.6),
        (0.56, 2.02, 1.10, 0.55, 1.28, 4.4, 4.0),
        (0.90, 2.335, 1.14, 0.50, 1.36, 4.3, 4.4),
        (1.50, 2.755, 1.26, 0.42, 1.43, 4.1, 4.8),
        (1.96, 3.06, 1.40, 0.38, 1.47, 3.9, 5.0),
        (2.66, 3.44, 1.62, 0.36, 1.50, 3.7, 5.0),
        (3.22, 3.66, 1.80, 0.35, 1.51, 3.7, 5.0),
        (3.59, 3.78, 1.88, 0.35, 1.52, 3.8, 5.0),
        (4.01, 3.85, 1.94, 0.35, 1.52, 4.0, 5.0),
        (5.00, 3.87, 1.96, 0.35, 1.52, 4.2, 5.0),
    ],
    "avelia": [
        (0.00, 1.20, 1.00, 0.80, 0.54, 2.5, 2.5),
        (0.04, 1.28, 0.99, 0.70, 0.80, 2.7, 2.8),
        (0.13, 1.39, 0.98, 0.60, 0.99, 2.8, 3.2),
        (0.40, 1.57, 0.98, 0.52, 1.18, 2.8, 3.6),
        (0.95, 1.82, 1.00, 0.47, 1.31, 2.8, 4.0),
        (1.55, 2.08, 1.05, 0.45, 1.39, 2.7, 4.4),
        (2.10, 2.32, 1.15, 0.44, 1.44, 2.7, 4.8),
        (2.60, 2.57, 1.28, 0.44, 1.47, 2.7, 5.0),
        (3.15, 2.88, 1.42, 0.44, 1.49, 2.7, 5.0),
        (3.70, 3.22, 1.56, 0.44, 1.505, 2.75, 5.0),
        (4.25, 3.54, 1.70, 0.44, 1.515, 2.85, 5.0),
        (4.80, 3.80, 1.82, 0.44, 1.52, 3.0, 5.0),
        (5.40, 3.99, 1.92, 0.44, 1.52, 3.4, 5.0),
        (6.10, 4.10, 1.98, 0.44, 1.52, 3.9, 5.0),
        (7.00, 4.13, 2.00, 0.44, 1.52, 4.4, 5.0),
        (8.20, 4.06, 1.98, 0.44, 1.52, 4.6, 5.0),
        (9.40, 4.02, 1.96, 0.44, 1.52, 4.7, 5.0),
    ],
    "inoui": [
        (0.00, 1.31, 1.07, 0.83, 0.52, 2.5, 2.5),
        (0.04, 1.37, 1.06, 0.76, 0.76, 2.6, 2.7),
        (0.12, 1.45, 1.05, 0.70, 0.94, 2.6, 3.0),
        (0.44, 1.64, 1.04, 0.62, 1.17, 2.6, 3.5),
        (0.98, 1.91, 1.06, 0.56, 1.32, 2.6, 4.0),
        (1.52, 2.18, 1.10, 0.52, 1.40, 2.5, 4.4),
        (2.06, 2.42, 1.18, 0.50, 1.45, 2.5, 4.8),
        (2.60, 2.67, 1.30, 0.48, 1.48, 2.5, 5.0),
        (3.14, 2.96, 1.44, 0.47, 1.50, 2.6, 5.0),
        (3.68, 3.30, 1.58, 0.46, 1.51, 2.7, 5.0),
        (4.22, 3.62, 1.74, 0.45, 1.515, 2.8, 5.0),
        (4.76, 3.89, 1.88, 0.44, 1.52, 3.0, 5.0),
        (5.30, 4.06, 1.98, 0.44, 1.52, 3.4, 5.0),
        (5.84, 4.20, 2.04, 0.44, 1.52, 3.9, 5.0),
        (6.40, 4.28, 2.08, 0.44, 1.52, 4.6, 5.0),
        (7.20, 4.30, 2.10, 0.44, 1.52, 5.2, 5.0),
    ],
    "cr220j": [
        (0.00, 1.53, 1.05, 0.55, 0.82, 3.2, 3.0),
        (0.04, 1.60, 1.05, 0.46, 0.96, 3.2, 3.0),
        (0.12, 1.69, 1.05, 0.38, 1.08, 3.2, 3.4),
        (0.27, 1.80, 1.06, 0.33, 1.19, 3.2, 3.8),
        (0.55, 1.99, 1.08, 0.29, 1.28, 3.1, 4.2),
        (0.90, 2.19, 1.12, 0.27, 1.35, 3.0, 4.6),
        (1.35, 2.46, 1.20, 0.26, 1.41, 2.9, 5.0),
        (1.90, 2.79, 1.34, 0.26, 1.46, 2.8, 5.0),
        (2.45, 3.11, 1.50, 0.26, 1.49, 2.8, 5.0),
        (3.00, 3.42, 1.66, 0.26, 1.51, 2.9, 5.0),
        (3.60, 3.70, 1.80, 0.26, 1.52, 3.1, 5.0),
        (4.20, 3.88, 1.90, 0.26, 1.52, 3.4, 5.0),
        (5.00, 3.98, 1.96, 0.26, 1.52, 3.8, 5.0),
        (6.00, 4.00, 1.98, 0.26, 1.52, 4.1, 5.0),
    ],
}
# The cab of the E5 stands on the long nose: extra height at the centre line and its half width.
CANOPY = [(4.0, 0.0, 0.86), (4.5, 0.12, 0.94), (5.1, 0.40, 1.02), (5.7, 0.60, 1.10), (6.5, 0.64, 1.18),
          (7.6, 0.44, 1.26), (8.8, 0.18, 1.32), (10.0, 0.0, 1.36)]
# Wheel openings in the lower edge of the cab: centre of the bogie, half length, height of the opening.
WELLS = {
    "cr400bf": [(4.55, 1.62, 0.88), (15.75, 1.62, 0.88)],
    "e5": [(6.05, 1.50, 0.62), (15.75, 1.50, 0.62)],
    "acela": [(4.45, 1.95, 0.94), (13.95, 1.95, 0.94)],
    "lyria": [(5.31, 1.95, 1.04), (14.49, 1.95, 1.04)],
    "giruno": [(4.90, 1.70, 0.97), (19.0, 2.00, 0.97)],
    "avelia": [(5.31, 1.95, 0.98), (14.49, 1.95, 0.98)],
    "inoui": [(5.31, 1.95, 1.02), (14.49, 1.95, 1.02)],
    # The three-axle trucks stand free under a straight frame.
    "cr220j": [(11.35, 8.60, 0.82)],
}


def pchip(keys, u, k):
    us = [q[0] for q in keys]
    if u <= us[0]:
        return keys[0][k]
    if u >= us[-1]:
        return keys[-1][k]
    i = bisect.bisect_right(us, u) - 1

    def slope(j):
        if j == len(keys) - 1:
            return 0.0
        after = (keys[j + 1][k] - keys[j][k]) / (us[j + 1] - us[j])
        if j == 0:
            return after
        before = (keys[j][k] - keys[j - 1][k]) / (us[j] - us[j - 1])
        return 2 * before * after / (before + after) if before * after > 0 else 0.0

    h = us[i + 1] - us[i]
    t = (u - us[i]) / h
    a, b = keys[i][k], keys[i + 1][k]
    return a + (b - a) * t * t * (3 - 2 * t) + h * t * (1 - t) * ((1 - t) * slope(i) - t * slope(i + 1))


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


class Body:
    """The outer surface. `angle` runs from 0 at the crown to pi at the keel, negative on the right side."""

    def __init__(self, model):
        self.model = model
        self.keys = CABS[model]
        self.crown = self.keys[-1][1]

    def stations(self):
        """Rings of the skin. Paint uses the same rings, so it lies on the same facets."""
        us = {0.0, 0.02, 0.07, 0.17, 0.27, 0.35, 0.52, 0.62, 0.76, 0.9, 1.06, REAR} | {k[0] for k in self.keys}
        us |= {round(1.2 + 0.13 * i, 3) for i in range(74)} | {round(11 + 0.6 * i, 3) for i in range(12)}
        for centre, half, _ in WELLS[self.model]:
            us |= {round(centre + s * (half + d), 3) for s in (-1, 1) for d in (-0.17, -0.09, 0, 0.09, 0.17)}
        ordered = []
        for u in sorted(us):
            if u <= REAR and (not ordered or u - ordered[-1] > 0.016):
                ordered.append(u)
        return ordered

    def section(self, u):
        top, mid, low, w, nu, nl = (pchip(self.keys, u, k) for k in range(1, 7))
        return top, mid, min(low, mid - 0.05), w, nu, nl

    def xy(self, u, angle):
        top, mid, low, w, nu, nl = self.section(u)
        s, c = math.sin(angle), math.cos(angle)
        n, h = (nu, top - mid) if c >= 0 else (nl, mid - low)
        r = (abs(s / w) ** n + abs(c / h) ** n) ** (-1 / n)
        x, y = r * s, mid + r * c
        for centre, half, height in WELLS[self.model]:
            y = max(y, low + (height - low) * smooth((half - abs(u - centre)) / 0.34 + 0.5))
        if self.model == "e5" and c > 0:
            rise, half = pchip(CANOPY, u, 1), pchip(CANOPY, u, 2)
            y += rise * (1 - smooth((abs(x) / half) ** 1.5))
        return x, y

    def at(self, u, angle, offset=0.0):
        x, y = self.xy(u, angle)
        if not offset:
            return x, y, TIP - u
        du, da = 0.012, 0.008
        a0, a1 = self.xy(u, angle - da), self.xy(u, angle + da)
        b0, b1 = self.xy(max(0, u - du), angle), self.xy(u + du, angle)
        along = Vector((b1[0] - b0[0], b1[1] - b0[1], -(u + du - max(0, u - du))))
        round_ = Vector((a1[0] - a0[0], a1[1] - a0[1], 0))
        n = round_.cross(along)
        if n.length < 1e-9:
            return x, y, TIP - u
        n.normalize()
        if n.x * x + n.y * (y - self.section(u)[1]) < 0:
            n = -n
        return x + n.x * offset, y + n.y * offset, TIP - u + n.z * offset

    def angle_at_height(self, u, y):
        lo, hi = 0.0, math.pi
        for _ in range(32):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if self.xy(u, mid)[1] > y else (lo, mid)
        return (lo + hi) / 2

    def angle_at_width(self, u, x):
        lo, hi = 0.0, math.pi / 2
        for _ in range(32):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if self.xy(u, mid)[0] < x else (lo, mid)
        return (lo + hi) / 2

    def half_width(self, y):
        """Half width of the full body at a height, for the coaches."""
        top, mid, low, w, nu, nl = self.keys[-1][1:]
        t, n = ((y - mid) / (top - mid), nu) if y > mid else ((mid - y) / (mid - low), nl)
        return w * max(0.0, 1 - min(1, t) ** n) ** (1 / n)


def curve(points, step=0.11, closed=False):
    """Catmull-Rom through the picks, as an evenly divided line."""
    out = []
    n = len(points)
    for i in range(n if closed else n - 1):
        p = [points[(i + j) % n] if closed else points[max(0, min(n - 1, i + j))] for j in (-1, 0, 1, 2)]
        steps = max(1, math.ceil(math.dist(p[1], p[2]) / step))
        for j in range(steps):
            t = j / steps
            out.append(tuple(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(*p)))
    return out if closed else out + [points[-1]]


def straight(points, step=0.11, closed=True):
    out = []
    for i in range(len(points) if closed else len(points) - 1):
        a, b = points[i], points[(i + 1) % len(points)]
        steps = max(1, math.ceil(math.dist(a, b) / step))
        out += [tuple(p + (q - p) * j / steps for p, q in zip(a, b)) for j in range(steps)]
    return out if closed else out + [points[-1]]


def oval(u, v, du, dv, n=26, power=2.0, tilt=0.0):
    pts = []
    for i in range(n):
        a = math.tau * i / n
        p = math.copysign(abs(math.cos(a)) ** (2 / power), math.cos(a)) * du
        q = math.copysign(abs(math.sin(a)) ** (2 / power), math.sin(a)) * dv
        pts.append((u + p * math.cos(tilt) - q * math.sin(tilt), v + p * math.sin(tilt) + q * math.cos(tilt)))
    return pts


class Skin:
    """Paint, glass, seams and lamps that lie on a body."""

    def __init__(self, body, parent):
        self.body, self.parent = body, parent

    def side(self, points):
        """(u, height) picks from a side photo."""
        return [(u, self.body.angle_at_height(u, y)) for u, y in points]

    def top(self, points):
        """(u, x) picks from a front or top photo."""
        return [(u, self.body.angle_at_width(u, x)) for u, x in points]

    def mirrored(self, half):
        """A half outline that starts and ends on the centre line."""
        return half + [(u, -a) for u, a in reversed(half) if a > 1e-4]

    def decal(self, name, outline, material, offset, sides=(1,), parent=None, grid=0.09):
        radius = 1.3
        rows = []
        for u in self.body.stations():
            if not rows or u - rows[-1] > 0.07:
                rows.append(u)
        flat = [(u, a * radius) for u, a in outline]
        flat = [p for i, p in enumerate(flat) if math.dist(p, flat[i - 1]) > 1e-3]
        clean = []
        for (u0, a0), (u1, a1) in zip(flat, flat[1:] + flat[:1]):
            cuts = {(u - u0) / (u1 - u0) for u in rows if min(u0, u1) + 0.01 < u < max(u0, u1) - 0.01}
            steps = math.ceil(abs(a1 - a0) / grid)
            cuts |= {i / steps for i in range(1, steps)}
            clean += [(u0 + (u1 - u0) * t, a0 + (a1 - a0) * t) for t in [0, *sorted(cuts)]]
        n = len(clean)

        low, high = min(p[1] for p in clean), max(p[1] for p in clean)
        extra = [(u, low + j * grid) for u in rows for j in range(1, math.ceil((high - low) / grid))]
        extra = [p for p in extra if self._holds(clean, p) and min(math.dist(p, q) for q in clean) > 0.035]
        verts, _, faces, *_ = delaunay_2d_cdt(
            [Vector(p) for p in clean + extra], [(i, (i + 1) % n) for i in range(n)], [], 1, 1e-6)
        for side in sides:
            bm = bmesh.new()
            points = [bm.verts.new(self.body.at(v.x, side * v.y / radius, offset)) for v in verts]
            for face in faces:
                try:
                    bm.faces.new([points[i] for i in face])
                except ValueError:
                    pass
            bm.normal_update()
            for face in list(bm.faces):
                c = face.calc_center_median()
                mid = self.body.section(max(0, TIP - c.z))[1]
                if face.normal.x * c.x + face.normal.y * (c.y - mid) + max(0, face.normal.z) * 0.4 < 0:
                    face.normal_flip()
            finalize_bmesh(name, bm, material, parent=parent or self.parent, smooth_angle_deg=60, recalc_normals=False)

    def front(self, name, outline, material, offset, grid=0.07):
        """A shape given as (x, height) picks from a front photo, laid on the nose."""
        def depth(x, y):
            lo, hi = 0.0, 1.2
            for _ in range(24):
                mid = (lo + hi) / 2
                top, waist, low, w, nu, nl = self.body.section(mid)
                h, n = ((y - waist) / (top - waist), nu) if y > waist else ((waist - y) / (waist - low), nl)
                inside = h < 1 and (abs(x) / w) ** n + h ** n < 1
                lo, hi = (lo, mid) if inside else (mid, hi)
            return hi

        fine = []
        for a, b in zip(outline, outline[1:] + outline[:1]):
            steps = max(1, math.ceil(math.dist(a, b) / 0.025))
            fine += [(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps) for i in range(steps)]
        outline, n = fine, len(fine)
        xs, ys = [p[0] for p in outline], [p[1] for p in outline]
        extra = [(min(xs) + i * grid, min(ys) + j * grid) for i in range(1, int((max(xs) - min(xs)) / grid) + 1)
                 for j in range(1, int((max(ys) - min(ys)) / grid) + 1)]
        # The rings of the skin are its edges. Points on them keep the shape above each edge.
        rings = [self.body.xy(u, math.tau * i / 192) for u in self.body.stations() if u < 1.2 for i in range(192)]
        extra = [p for p in extra if min(math.dist(p, q) for q in rings) > grid * 0.4] + rings
        extra = [p for p in extra if self._holds(outline, p) and min(math.dist(p, q) for q in outline) > grid * 0.3]
        verts, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in outline + extra], [(i, (i + 1) % n) for i in range(n)], [], 1, 1e-6)
        inside = [f for f in faces if self._holds(outline, sum((verts[i] for i in f), Vector((0, 0))) / len(f))]
        bm = bmesh.new()
        points = []
        for v in verts:
            u = depth(v.x, v.y)
            lifted = self.body.at(u, math.atan2(v.x, v.y - self.body.section(u)[1]), offset) if u > 0.004 else (v.x, v.y, TIP + offset)
            points.append(bm.verts.new(lifted))
        for face in inside:
            bm.faces.new([points[i] for i in face])
        bm.normal_update()
        for face in list(bm.faces):
            if face.normal.z < 0:
                face.normal_flip()
        finalize_bmesh(name, bm, material, parent=self.parent, smooth_angle_deg=180, recalc_normals=False)

    @staticmethod
    def _holds(outline, p):
        hit = False
        for (x0, y0), (x1, y1) in zip(outline, outline[1:] + outline[:1]):
            if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0:
                hit = not hit
        return hit

    def line(self, name, points, material, radius=0.006, offset=0.006, sides=(1,), step=0.05):
        # Short steps, so that a joint does not sink into the curve between two picks.
        fine = []
        for (u0, a0), (u1, a1) in zip(points, points[1:]):
            steps = max(1, math.ceil(math.hypot(u1 - u0, (a1 - a0) * 1.3) / step))
            fine += [(u0 + (u1 - u0) * i / steps, a0 + (a1 - a0) * i / steps) for i in range(steps)]
        for side in sides:
            add_tube(name, [self.body.at(u, side * a, offset) for u, a in fine + [points[-1]]], radius=radius,
                     radial_segments=5, material=material, parent=self.parent)

    def hull(self, materials, borders, count=60, tail=None):
        """The closed skin, cut along every border (a height for each u and x) so that the paint edge is exact.

        `tail` is (u, materials): the paint of every band behind that point.
        """
        slots = materials + (tail[1] if tail else [])
        half = count // 2
        bm = bmesh.new()
        rings = []
        for u in self.body.stations():
            angles = [math.tau * i / count for i in range(half + 1)]
            rings.append([bm.verts.new(self.body.at(u, a)) for a in angles + [-a for a in reversed(angles[1:-1])]])
        for front, back in zip(rings, rings[1:]):
            for i in range(count):
                j = (i + 1) % count
                bm.faces.new((front[i], back[i], back[j], front[j]))
        for ring, front in ((rings[0], True), (rings[-1], False)):
            for i in range(half):
                quad = list(dict.fromkeys([ring[i], ring[i + 1], ring[(count - i - 1) % count], ring[(count - i) % count]]))
                if len(quad) > 2:
                    bm.faces.new(quad if front else quad[::-1])
        for border in borders:
            above = {v: v.co.y - border(TIP - v.co.z, abs(v.co.x)) for v in bm.verts}
            on = [v for v, h in above.items() if abs(h) < 1e-3]
            for edge in list(bm.edges):
                a, b = edge.verts
                if abs(above[a]) >= 1e-3 and abs(above[b]) >= 1e-3 and above[a] * above[b] < 0:
                    on.append(bmesh.utils.edge_split(edge, a, above[a] / (above[a] - above[b]))[1])
            bmesh.ops.connect_verts(bm, verts=on)
        for face in bm.faces:
            at = face.calc_center_median()
            u = TIP - at.z
            band = sum(at.y < border(u, abs(at.x)) for border in borders)
            face.material_index = band + (len(materials) if tail and u > tail[0] else 0)
        obj = finalize_bmesh(self.body.model + "_monocoque", bm, materials[0], parent=self.parent, smooth_angle_deg=70)
        for material in slots[1:]:
            obj.data.materials.append(material)
        return obj


def paint(colour, name, roughness=0.26, metallic=0.05):
    return make_pbr_material(name, colour, roughness=roughness, metallic=metallic)


def lettering(body, parent, text, side, y, z, size, material, shear=0.0, bold=0.0):
    """Factory lettering that follows the curve of the body side."""
    font = bpy.data.curves.new("service", "FONT")
    font.body = text
    font.resolution_u = 2
    font.align_x, font.align_y = "CENTER", "CENTER"
    font.shear, font.size, font.offset = shear, size, bold
    source = bpy.data.objects.new("outline", font)
    bpy.context.collection.objects.link(source)
    bm = bmesh.new()
    bm.from_mesh(source.to_mesh())
    source.to_mesh_clear()
    bpy.data.objects.remove(source, do_unlink=True)
    for v in bm.verts:
        across, up, _ = v.co
        v.co = (side * (body.half_width(y + up) + 0.016), y + up, z - side * across)
    finalize_bmesh("service_mark", bm, material, parent=parent, smooth=False, recalc_normals=False)


def kai_lettering(body, parent, side, y, z, size, pitch, material):
    """The three characters of the Fuxing mark in a regular script, set wide apart as on the train."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kai-glyphs.json"), encoding="utf8") as f:
        glyphs = json.load(f)
    for i, contours in enumerate(glyphs.values()):
        shape = bpy.data.curves.new("kai", "CURVE")
        shape.dimensions, shape.fill_mode = "2D", "BOTH"
        for contour in contours:
            line = shape.splines.new("POLY")
            line.points.add(len(contour) - 1)
            for point, (a, b) in zip(line.points, contour):
                point.co = (a * size + (i - 1) * pitch, b * size, 0, 1)
            line.use_cyclic_u = True
        source = bpy.data.objects.new("kai", shape)
        bpy.context.collection.objects.link(source)
        bm = bmesh.new()
        bm.from_mesh(source.to_mesh())
        source.to_mesh_clear()
        bpy.data.objects.remove(source, do_unlink=True)
        for v in bm.verts:
            across, up, _ = v.co
            v.co = (side * (body.half_width(y + up) + 0.016), y + up, z - side * across)
        bm.normal_update()
        for face in list(bm.faces):
            if face.normal.x * side < 0:
                face.normal_flip()
        finalize_bmesh("service_mark", bm, material, parent=parent, smooth=False, recalc_normals=False)


def flat_side(body, parent, name, outline, side, material, offset=0.012):
    """A flat painted shape on the straight part of the body, as (z, y) with z towards the nose."""
    verts, _, faces, *_ = delaunay_2d_cdt(
        [Vector(p) for p in outline], [(i, (i + 1) % len(outline)) for i in range(len(outline))], [], 1, 1e-6)
    bm = bmesh.new()
    points = [bm.verts.new((side * (body.half_width(v.y) + offset), v.y, v.x)) for v in verts]
    for face in faces:
        bm.faces.new([points[i] for i in face])
    bm.normal_update()
    for face in list(bm.faces):
        if face.normal.x * side < 0:
            face.normal_flip()
    finalize_bmesh(name, bm, material, parent=parent, smooth=False, recalc_normals=False)


def feathers(z, y, size, mirror):
    """The three blades of the Acela mark: rounded roots on the left, points that sweep right and down."""
    shapes = [
        [(-0.42, 1.00), (-0.20, 1.02), (0.22, 0.78), (0.52, 0.36), (0.60, 0.02), (0.36, 0.28), (0.02, 0.50), (-0.40, 0.70)],
        [(-0.30, 0.52), (0.02, 0.38), (0.34, 0.12), (0.52, -0.16), (0.26, -0.10), (0.02, 0.02), (-0.16, 0.24)],
        [(-0.02, -0.08), (0.20, -0.20), (0.50, -0.28), (0.44, -0.52), (0.30, -0.66), (0.12, -0.44)],
    ]
    return [curve([(z + mirror * a * size, y + b * size) for a, b in shape], 0.09, closed=True) for shape in shapes]


def panel_outline(skin, z, y, w, h, r):
    """A rounded rectangle on the side of the body, as (u, angle)."""
    corners = []
    for sz, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(6):
            a = math.radians(a0 + 18 * i)
            corners.append((TIP - z - sz * (w / 2 - r) - r * math.cos(a), y + sy * (h / 2 - r) + r * math.sin(a)))
    return skin.side(straight(corners, 0.12))


def flush_pane(skin, side, z, y, w, h, r, glass, seal, rim=0.028, lift=0.013):
    """A window in the surface of the body: the rubber and the glass both follow its curve."""
    skin.decal("gasket", panel_outline(skin, z, y, w, h, r), seal, lift, (side,))
    skin.decal("pane_cab", panel_outline(skin, z, y, w - 2 * rim, h - 2 * rim, max(0.02, r - rim)), glass, lift + 0.004, (side,))


def cab_door(skin, side, z, y, w, h, seal, glass=None, light=(0.3, 0.6, 0.45), leaf=None):
    """A flush door: its joint, and the leaf and light where they differ from the paint."""
    outline = panel_outline(skin, z, y, w, h, 0.09)
    if leaf:
        skin.decal("leaf", outline, leaf, 0.013, (side,))
    skin.line("door_joint", outline + outline[:1], seal, 0.007, 0.012, (side,))
    if glass:
        lw, lh, up = light
        flush_pane(skin, side, z, y + up, lw, lh, min(lw, lh) * 0.42, glass, seal, 0.022, 0.015)


def grab(body, parent, side, z, low, high, material):
    x = body.half_width((low + high) / 2)
    add_tube("grab", [(side * a, y, z) for a, y in ((x, low), (x + 0.055, low + 0.05), (x + 0.055, high - 0.05), (x, high))],
             radius=0.015, radial_segments=6, material=material, parent=parent)


def pantograph(parent, mats, z, base, arm, *, plates=None):
    """Single arm collector. The contact strip stays at the height of the wire, 5.54 m."""
    ceramic, steel = mats["ext_ceramic"], mats["ext_dark_steel"]
    seat = base + 0.30
    for x, dz in ((-0.42, -0.5), (0.42, -0.5), (-0.42, 0.45), (0.42, 0.45)):
        for i in range(5):
            add_cylinder("shed", 0.075 - 0.02 * (i % 2), 0.045, (x, base + 0.03 + i * 0.05, z + dz), segments=10,
                         material=ceramic, parent=parent)
    for x in (-0.42, 0.42):
        add_box("frame", (0.07, 0.06, 1.15), (x, seat, z), material=arm, parent=parent, bevel=0.01)
    add_box("frame", (0.9, 0.07, 0.12), (0, seat, z + 0.42), material=arm, parent=parent, bevel=0.01)
    add_box("motor", (0.34, 0.16, 0.42), (0, seat + 0.05, z - 0.15), material=steel, parent=parent, bevel=0.03)
    knee, head = (0, seat + (5.44 - seat) * 0.50, z - 1.10), (0, 5.44, z + 0.06)
    add_tube("lower_arm", [(0, seat + 0.05, z + 0.42), knee], radii=[0.055, 0.042], radial_segments=8, material=arm, parent=parent)
    add_tube("rod", [(0.12, seat + 0.02, z + 0.22), (0.10, knee[1] + 0.07, knee[2] + 0.10)], radius=0.014, radial_segments=6,
             material=steel, parent=parent)
    for x in (-0.16, 0.16):
        add_tube("upper_arm", [(x * 0.3, knee[1], knee[2]), (x, head[1], head[2])], radius=0.024, radial_segments=7,
                 material=arm, parent=parent)
    for dz in (-0.13, 0.13):
        add_tube("horn", [(-0.92, 5.30, z + dz), (-0.76, 5.44, z + dz), (-0.54, 5.50, z + dz), (0.54, 5.50, z + dz),
                          (0.76, 5.44, z + dz), (0.92, 5.30, z + dz)], radius=0.017, radial_segments=6, material=arm, parent=parent)
        add_box("contact_strip", (1.04, 0.03, 0.045), (0, 5.525, z + dz), material=steel, parent=parent, bevel=0)
    add_box("head", (0.40, 0.035, 0.30), (0, 5.47, z), material=arm, parent=parent, bevel=0.008)
    for side in (-1, 1) if plates else ():
        rings = [[(side * (x + t), y, z + dz) for t, dz in ((0, a), (0, b), (-0.05, b), (-0.05, a))]
                 for x, y, a, b in ((1.24, base - 0.42, -1.75, 1.75), (1.20, base + 0.62, -1.18, 1.18))]
        add_loft("noise_plate", rings, material=plates, parent=parent, smooth=False)


def roof_deck(body, parent, mats, spans, width=1.5, material="ext_dark_steel"):
    """Flush equipment covers with slotted grilles."""
    for z0, z1 in spans:
        mid, length = (z0 + z1) / 2, z1 - z0
        add_box("cover", (width, 0.10, length), (0, body.crown - 0.012, mid), material=mats[material], parent=parent, bevel=0.035)
        n = max(3, int(length / 0.26))
        for i in range(n):
            add_box("slot", (width * 0.80, 0.02, 0.09), (0, body.crown + 0.044, z0 + 0.18 + i * (length - 0.36) / (n - 1)),
                    material=mats["ext_slate_dark"], parent=parent, bevel=0)


def bellows(body, parent, mats, end, depth=0.44):
    """A folded gangway from one car end (z) to the middle of the gap. It follows the body section, a little inside it."""
    crown = body.crown
    outline = []
    for i in range(48):
        x, y = body.xy(REAR, math.tau * i / 48)
        outline.append((x, max(y, 0.98)))
    folds, turn = 5, math.copysign(1, end)
    rings = []
    for i in range(2 * folds + 1):
        inset = 0.05 if i % 2 else 0.12
        rings.append([(x * (1 - inset / 1.5), 2.2 + (y - 2.2) * (1 - inset / 1.5), end + turn * depth * i / (2 * folds)) for x, y in outline])
    add_loft("bellows", rings if turn > 0 else rings[::-1], material=mats["ext_rubber"], parent=parent, smooth_angle_deg=20)
    add_box("bellows_core", (2.3, crown - 1.45, depth), (0, (crown + 0.95) / 2, end + turn * depth / 2), material=mats["ext_rubber"], parent=parent, bevel=0)


def nose_split(skin, back, under, material):
    """The one joint between the two coupler doors: from the top of the cover, down the front, to its lower edge."""
    at = skin.body.at
    steps = [0.7, 0.4, 0.2, 0.08, 0.02, 0.0]
    path = [at(back * t, 0.0, 0.004) for t in [1.0, *steps]] + [at(under * t, math.pi, 0.004) for t in [*reversed(steps), 1.0]]
    add_tube("nose_split", path, radius=0.007, radial_segments=5, material=material, parent=skin.parent)


def railway_badge(skin, u, material, r=0.13):
    """The China Railway mark: a ring open at the foot round the section of a rail."""
    ring = [(u + r * math.cos(a), r * 1.04 * math.sin(a)) for a in (i * math.tau / 24 for i in range(-9, 10))]
    skin.line("badge", ring, material, 0.018, 0.024)
    skin.line("badge", [(u - r * 1.1, 0.0), (u + r * 0.35, 0.0)], material, 0.018, 0.024)
    for du, half in ((0.35, 0.36), (-1.1, 0.55)):
        skin.line("badge", [(u + r * du, -r * half), (u + r * du, r * half)], material, 0.017, 0.024)


def wiper(skin, u0, a0, u1, a1, material):
    skin.line("wiper", [(u0, a0), ((u0 + u1) / 2, (a0 + a1) / 2 + 0.01), (u1, a1)], material, 0.012, 0.05)


def lamp(skin, u, a, r, glass, offset, sides=(1, -1), name="projector", stretch=1.0):
    """A round lens of radius r metres, measured on the surface."""
    at, d = skin.body.at, 0.01
    along = math.dist(at(u - d, a), at(u + d, a)) / (2 * d)
    across = math.dist(at(u, a - d), at(u, a + d)) / (2 * d)
    skin.decal(name, oval(u, a, r * stretch / along, r / across, 18), glass, offset, sides)

def outline_text(text, size, bold=0.0):
    font = bpy.data.curves.new("tag", "FONT")
    font.body, font.size, font.resolution_u, font.offset = text, size, 2, bold
    font.align_x, font.align_y = "CENTER", "CENTER"
    source = bpy.data.objects.new("outline", font)
    bpy.context.collection.objects.link(source)
    bm = bmesh.new()
    bm.from_mesh(source.to_mesh())
    source.to_mesh_clear()
    bpy.data.objects.remove(source, do_unlink=True)
    return bm


def nose_text(skin, parent, text, side, u, y, size, material, offset=0.024):
    bm = outline_text(text, size)
    for v in bm.verts:
        uu = u + side * v.co.x
        v.co = skin.body.at(uu, side * skin.body.angle_at_height(uu, y + v.co.y), offset)
    finalize_bmesh("tag_text", bm, material, parent=parent, smooth=False, recalc_normals=False)


def front_text(skin, parent, text, u, x, size, material, bold=0.0, offset=0.024):
    """Lettering across the front, upright for a person ahead of the train."""
    bm = outline_text(text, size, bold)
    slope = math.dist(skin.body.at(u - 0.05, 0), skin.body.at(u + 0.05, 0)) / 0.1
    for v in bm.verts:
        uu, xx = u + v.co.y / slope, x + v.co.x
        v.co = skin.body.at(uu, math.copysign(skin.body.angle_at_width(uu, abs(xx)), xx), offset)
    finalize_bmesh("front_text", bm, material, parent=parent, smooth=False, recalc_normals=False)


def skirt_joints(body, wall, side, mats, zs, top):
    """Service panel joints in the lower fairing."""
    for z in zs:
        add_tube("joint", [(side * (body.half_width(y) + 0.003), y, z) for y in (top, 0.85, 0.66, 0.50, 0.42)], radius=0.006,
                 radial_segments=4, material=mats["ext_rubber"], parent=wall)
    lo, hi = min(zs), max(zs)
    add_tube("joint", [(side * (body.half_width(top) + 0.002), top, lo), (side * (body.half_width(top) + 0.002), top, hi)],
             radius=0.006, radial_segments=4, material=mats["ext_rubber"], parent=wall)
