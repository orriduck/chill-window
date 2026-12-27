"""US town kit. Metres, glTF +Z faces the street, grade at zero. Run build-us-house-kit.mjs."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
# Reuse only the mesh writer and architectural primitives. No European models or textures ship.
from eu_houses import (
    House,
    Wall,
    base,
    chimney,
    dormer,
    gable_roof,
    hip_roof,
    hedge,
    SLOTS,
    WHITE,
    STONE,
    ZINC,
    DARK,
    GREEN,
    BLUE,
    BROWN,
)

SLOTS.update(
    plaster="US_Siding",
    brick="US_Brick",
    roof="US_Shingle",
    timber="US_Wood",
    leaf="US_Leaf",
    metal="US_Metal",
    detail="US_Trim",
    glass="US_Pane",
)
RED, NAVY, SAGE = "#983e30", "#264255", "#456154"


def entrance(w, x=0, porch=1.3, paint=NAVY):
    w.quad("detail", x - 0.57, x + 0.57, 0.34, 2.54, 0.015, paint)
    for a in (x - 0.69, x + 0.57):
        w.box("detail", a, a + 0.12, 0.34, 2.55, 0, 0.12, WHITE)
    w.box("detail", x - 0.76, x + 0.76, 2.54, 2.68, 0, 0.16, WHITE)
    for a in (x - 0.44, x + 0.04):
        w.quad("glass", a, a + 0.4, 1.55, 2.38, 0.03)
        w.box("detail", a, a + 0.4, 0.52, 1.4, 0.02, 0.055, paint)
    w.box("detail", x + 0.45, x + 0.51, 1.25, 1.34, 0.03, 0.14, "#ba9458")
    w.box("brick", x - porch, x + porch, -3.5, 0.34, 0, 1.33, "#a08c77", skip="")
    w.box("detail", x - porch - 0.03, x + porch + 0.03, 0.34, 0.4, 0, 1.38, "#d1caba")
    for s in (-1, 1):
        u = x + s * (porch - 0.16)
        w.box("brick", u - 0.17, u + 0.17, 0.4, 1.05, 0.98, 1.32, "#965749", skip="")
        w.box("detail", u - 0.11, u + 0.11, 1.05, 2.86, 1.04, 1.26, WHITE, skip="")
        w.box("detail", u - 0.17, u + 0.17, 2.6, 2.83, 0.98, 1.32, WHITE, skip="")
        if porch > 2:
            for j in range(int((porch - 1) * 6)):
                a = x + s * (1 + j / 6)
                w.box("detail", a - 0.026, a + 0.026, 0.4, 1.2, 1.15, 1.2, WHITE, skip="")
            w.box("timber", x + s * 0.95, u, 1.18, 1.26, 1.1, 1.25, BROWN, skip="")
    w.box("detail", x - porch, x + porch, 2.78, 2.93, 0, 1.47, WHITE)
    a, b = x - porch - 0.12, x + porch + 0.12
    w.h.poly("roof", [w.at(a, 2.92, 1.5), w.at(b, 2.92, 1.5), w.at(b, 3.28), w.at(a, 3.28)])


def overhead(w, x, width):
    a, b = x - width / 2, x + width / 2
    for j in range(5):
        y = j * 0.48
        w.box("detail", a, b, y, y + 0.465, 0, 0.085, "#d2cdc2")
    for u in (a, b - 0.1):
        w.box("detail", u, u + 0.1, 0, 2.5, 0, 0.13, WHITE)
    for j in range(4):
        u = a + width * (j + 0.5) / 4
        w.quad("glass", u - width * 0.09, u + width * 0.09, 1.99, 2.3, 0.09)


def shell(h, style, W, D, floors, rise, entry=True, garage=False):
    farm = style in ("barn", "metal")
    hip = style == "foursquare"
    eave = floors * 2.95 + 0.55 if not farm else 4.25
    base(h, W, D, 0.36, "#948e84")
    skin = "metal" if style == "metal" else "brick" if style in ("colonial", "split") else "plaster"
    for face in "snwe":
        w = Wall(h, face, W, D)
        front = face == "s"
        if not hip and face in "ew":
            a = w.half
            pts = [w.at(-a, eave), w.at(a, eave), w.at(0, eave + rise)]
            if style == "barn":
                pts = pts[:2] + [w.at(a * 0.68, eave + rise * 0.67), pts[2], w.at(-a * 0.68, eave + rise * 0.67)]
            h.poly(skin, pts)
            if rise >= 2:
                for j in range(5):
                    w.box("detail", -0.33, 0.33, eave + 0.39 + j * 0.09, eave + 0.45 + j * 0.09, 0, 0.065, WHITE)
        for f in range(floors):
            floor = f * 2.95
            n = max(1, int(w.half * 2 / 2.65))
            if front and entry and style != "duplex":
                n += 1 - n % 2
            holes = []
            for j in range(n):
                x = 2 * w.half * ((j + 0.5) / n - 0.5)
                if front and f == 0:
                    if farm or garage or (entry and abs(x) < 1.3):
                        continue
                    if style == "duplex" and abs(abs(x) - W / 4) < 1.45:
                        continue
                if farm and j % 2:
                    continue
                sill = floor + (2.35 if farm else 1.12)
                holes.append((x - 0.61, x + 0.61, sill, sill + (0.85 if farm else 1.38)))
            w.fill(skin, 0.36 + floor, eave if f == floors - 1 else 3.31 + floor, holes)
            for o in holes:
                shutter = (
                    (GREEN if style == "cape" else NAVY)
                    if style in ("cape", "colonial", "farmhouse") and w.half * 2 / n > 2.8
                    else None
                )
                w.window(o, slot=skin, deep=0.19, transom=True, surround=True, shutter=shutter)
        if front:
            if farm or garage:
                overhead(w, 0, min(W - 0.65, 4.9))
            elif entry:
                if style == "duplex":
                    for s in (-1, 1):
                        entrance(w, s * W / 4, 1.22, SAGE if s > 0 else RED)
                else:
                    wide = style in ("craftsman", "farmhouse", "foursquare")
                    entrance(w, 0, W / 2 - 0.42 if wide else 1.24, RED if style == "cape" else NAVY)
        if face == "n" and not farm and W > 7:
            w.box("detail", -w.half + 0.12, -w.half + 0.44, 1.2, 1.7, 0, 0.15, ZINC)
        for s in (-1, 1):
            u = s * w.half
            w.box("detail", u, u - s * 0.11, 0.35, eave, 0, 0.06, WHITE)
        if farm:
            for j in range(1, int(w.half * 4)):
                u = -w.half + j * 0.5
                if front and abs(u) < 2.55:
                    continue
                w.box("detail", u, u + 0.035, 0.37, 2.32, 0, 0.04, ZINC if style == "metal" else RED)
    ex = 0.56 if style == "craftsman" else 0.3
    if hip:
        hip_roof(h, W, D, eave, rise, 0.5, 0.5)
        dormer(h, 0, 1, W, D, eave, rise / (D / 2), WHITE, 2.8)
        for s in (-1, 1):
            h.box(
                "detail",
                (-W / 2 - 0.45, eave - 0.25, s * (D / 2 + 0.47)),
                (W / 2 + 0.45, eave - 0.11, s * (D / 2 + 0.6)),
                ZINC,
            )
            h.box("detail", (-W / 2, 0, s * D / 2), (-W / 2 + 0.1, eave, s * (D / 2 + 0.13)), ZINC)
    elif style == "barn":
        for s in (-1, 1):
            points = [(s * (D / 2 + 0.32), eave - 0.32), (s * D * 0.34, eave + rise * 0.67), (0, eave + rise)]
            for (z, y), (v, t) in zip(points, points[1:]):
                x = W / 2 + 0.35
                q = [(-x, y, z), (x, y, z), (x, t, v), (-x, t, v)]
                h.poly("roof", q if s > 0 else q[::-1])
                for end in (-x, x):
                    h.box("detail", (end - 0.05, y - 0.09, z - 0.05), (end + 0.05, y + 0.07, z + 0.05), WHITE)
            h.box(
                "detail",
                (-W / 2 - 0.35, eave - 0.36, points[0][0]),
                (W / 2 + 0.35, eave - 0.2, points[0][0] + s * 0.14),
                ZINC,
            )
    else:
        _, slope = gable_roof(h, W, D, eave, rise, ex, ex, False, rafters=style in ("farmhouse", "craftsman"))
        if style == "cape":
            for s in (-1, 1):
                dormer(h, s * W * 0.245, 1, W, D, eave, slope, WHITE, 1.77)
    if entry and not farm and style != "manufactured":
        chimney(h, -W * 0.34, -D * 0.13, eave - 0.1, eave + rise + 0.42, "#954a3b")
    return h


def house(style, W, D, floors, rise):
    h = shell(House(), style, W, D, floors, rise)
    if style in ("split", "suburban"):
        wing = shell(House(), "wing", 6, D - 0.6, 1, 1.23, False, style == "suburban")
        for slot, faces in wing.faces.items():
            for points, texcoords, colour in faces:
                for p in points:
                    p.x += W / 2 + 3
                    p.y += 0.95 if style == "split" and p.y > 0 else 0
                h.faces[slot].append((points, texcoords, colour))
        if style == "split":
            h.box("brick", (W / 2, -3.5, -D / 2 + 0.3), (W / 2 + 6, 1.31, D / 2 - 0.3), "#9a604f")
    return h


def boundary(kind):
    h = House()
    wood = kind in ("privacy", "picket")
    height = 1.86 if kind == "privacy" else 1.1
    c = WHITE if kind == "picket" else "#976e4d" if wood else ZINC
    slot = "timber" if kind == "privacy" else "detail"
    for x in (-1.2, 1.2):
        h.box(slot, (x - 0.05, -0.55, -0.05), (x + 0.05, height + 0.09, 0.05), c)
        h.box("detail", (x - 0.07, height + 0.09, -0.07), (x + 0.07, height + 0.13, 0.07), c)
    for j in range(2 if wood else 4):
        y = height * (0.2 + j * (0.58 if wood else 0.26))
        h.box(slot, (-1.2, y, -0.025), (1.2, y + (0.09 if wood else 0.015), 0.025), c)
    if wood:
        n = 17 if kind == "privacy" else 12
        for j in range(n):
            x = -1.16 + 2.32 * (j + 0.5) / n
            a = 1.13 / n if n == 17 else 0.058
            h.box(slot, (x - a, 0.025, 0.026), (x + a, height, 0.07), c)
            if n == 12:
                for z in (0.07, 0.026):
                    q = [(x - a, height, z), (x + a, height, z), (x, height + 0.105, z)]
                    h.poly(slot, q if z > 0.03 else q[::-1], c)
    elif kind == "chain":
        for slope in (-1, 1):
            for j in range(-18, 19):
                x = j * 0.1
                y0, y1 = max(0.1, (-1.17 - slope * x) * 2), min(1.08, (1.17 - slope * x) * 2)
                if y0 >= y1:
                    continue
                q = [(x + slope * y * 0.5 + dx, y, 0) for dx, y in ((0, y0), (0.012, y0), (0.012, y1), (0, y1))]
                h.poly("detail", q, ZINC)
                h.poly("detail", q[::-1], ZINC)
    return h


def detail(name):
    h = House()
    if name == "steps":
        for j in range(3):
            h.box("detail", (-0.82, -0.65, -0.48 + j * 0.32), (0.82, 0.34 - j * 0.11, -0.16 + j * 0.32), STONE)
    elif name == "deck":
        for j in range(16):
            h.box("timber", (-2, 0.29, -1.2 + j * 0.15), (2, 0.41, -1.06 + j * 0.15), "#ad8059")
        for s in (-1, 1):
            for t in (-1, 1):
                h.box("timber", (s * 1.9 - 0.065, -0.7, t * 1.1 - 0.06), (s * 1.9 + 0.065, 1.25, t * 1.1 + 0.06), BROWN)
            h.box("timber", (s * 1.9 - 0.08, 1.21, -1.16), (s * 1.9 + 0.08, 1.3, 1.16), BROWN)
    elif name == "bins":
        for x, c in ((-0.36, "#365347"), (0.36, "#2c5578")):
            h.box("detail", (x - 0.29, -0.08, -0.31), (x + 0.29, 0.91, 0.31), c)
            h.box("detail", (x - 0.32, 0.91, -0.33), (x + 0.32, 1, 0.33), DARK)
            for s in (-1, 1):
                h.box("detail", (x + s * 0.28 - 0.05, -0.12, -0.32), (x + s * 0.28 + 0.05, 0.16, -0.16), DARK)
    elif name == "mailbox":
        h.box("timber", (-0.055, -0.48, -0.06), (0.055, 1.17, 0.06), BROWN)
        h.box("detail", (-0.14, 1.12, -0.25), (0.14, 1.38, 0.25), NAVY)
        h.box("detail", (0.14, 1.24, 0), (0.17, 1.52, 0.04), RED)
        h.box("detail", (0.14, 1.46, 0), (0.17, 1.52, 0.15), RED)
    elif name == "walk":
        h.box("detail", (-0.5, -0.35, -0.5), (0.5, 0.05, 0.5), "#bcb4a8")
    elif name == "window":
        # Back of the glass is the mounting plane.
        Wall(h, "s", 2, 0.4).window((-0.62, 0.62, 0, 1.38), deep=0.19, transom=True, surround=True)
    elif name == "door":
        entrance(Wall(h, "s", 3, 0))
    return h


HOMES = {
    "cape": (10, 7, 1, 3.36),
    "colonial": (12, 8, 2, 3.22),
    "craftsman": (9, 11, 1, 2.25),
    "ranch": (16, 8, 1, 1.74),
    "split": (8, 9, 2, 1.94),
    "duplex": (15, 9, 2, 2.28),
    "farmhouse": (10, 9, 2, 3.66),
    "foursquare": (10, 10, 2, 3.05),
    "suburban": (10, 9, 2, 2.7),
    "manufactured": (18, 4.8, 1, 0.82),
    "barn": (16, 11, 1, 4.1),
    "metal": (18, 12, 1, 1.3),
}
if __name__ == "__main__":
    out = Path(sys.argv[sys.argv.index("--") + 1])
    for name, spec in HOMES.items():
        house(name, *spec).export(out / (name + ".glb"))
    for name in ("picket", "privacy", "chain", "wire"):
        boundary(name).export(out / (name + ".glb"))
    for name in ("steps", "deck", "bins", "mailbox", "walk", "window", "door"):
        detail(name).export(out / (name + ".glb"))
    hedge().export(out / "hedge.glb")
    shell(House(), "garage", 5.4, 6, 1, 1.27, False, True).export(out / "garage.glb")
    shell(House(), "shed", 3, 2.7, 1, 0.89, False, True).export(out / "shed.glb")
