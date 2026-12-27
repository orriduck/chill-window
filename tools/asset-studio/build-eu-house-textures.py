"""Surface textures of the European houses: clay tiles, boards, render and hedge leaves, all made here from noise.

R = shade of the tint, G and B = the normal in the plane of the face (U, V). One texture is TILE_M metres wide.
Run by build-eu-house-kit.mjs.  python build-eu-house-textures.py OUT_DIR
"""
import struct
import sys
import zlib
from pathlib import Path

import numpy as np

N, TILE_M = 1024, 2.4
rng = np.random.default_rng(7)
v, u = np.mgrid[0:N, 0:N] / N


def noise(cu, cv, seed):
    """Noise that repeats at the edges, `cu` x `cv` cells."""
    g = np.random.default_rng(seed).random((cv, cu))
    x, y = u * cu, v * cv
    i, j = x.astype(int), y.astype(int)
    f, h = x - i, y - j
    f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
    a, b = g[j % cv, i % cu], g[j % cv, (i + 1) % cu]
    c, d = g[(j + 1) % cv, i % cu], g[(j + 1) % cv, (i + 1) % cu]
    return (a * (1 - f) + b * f) * (1 - h) + (c * (1 - f) + d * f) * h


def save(name, shade, height, strength):
    """`height` in metres."""
    px = TILE_M / N
    gu = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px) * strength
    gv = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * px) * strength
    n = np.sqrt(1 + gu * gu + gv * gv)
    rgb = np.stack([shade, -gu / n * 0.5 + 0.5, -gv / n * 0.5 + 0.5], -1)
    rows = b"".join(b"\0" + r.tobytes() for r in (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    Path(sys.argv[1], name + ".png").write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 6)) + chunk(b"IEND", b""))


# Clay tiles: 10 in a course, 7 courses, each course half a tile on.
across, up = 10, 7
course = np.floor(v * up)
x = u * across + 0.5 * (course % 2)
tile, fx, fy = np.floor(x) % across, x % 1, (v * up) % 1
tone = rng.random((up, across))[course.astype(int), tile.astype(int)]
bow = np.sin(np.pi * fx) ** 0.6
height = 0.022 * (1 - fy) + 0.016 * bow - 0.012 * (np.minimum(fx, 1 - fx) < 0.035)
shade = 0.70 + 0.16 * tone + 0.07 * bow + 0.10 * (noise(40, 40, 1) - 0.5) - 0.16 * noise(5, 4, 2) * noise(90, 60, 3)
shade *= 1 - 0.5 * np.clip(1 - (1 - fy) / 0.10, 0, 1) - 0.22 * (np.minimum(fx, 1 - fx) < 0.035)
save("eu-roof", shade, height, 0.9)

# Boards 15 cm wide, upright.
boards = 16
x = u * boards
b, fx = np.floor(x).astype(int) % boards, x % 1
tone = rng.random(boards)[b]
groove = np.clip(1 - np.minimum(fx, 1 - fx) / 0.045, 0, 1)
grain = noise(260, 7, 4) * 0.6 + noise(120, 3, 5) * 0.4
streak = noise(48, 2, 6)
shade = (0.62 + 0.2 * tone + 0.22 * (grain - 0.5) + 0.16 * (streak - 0.5)) * (1 - 0.72 * groove)
save("eu-timber", shade, -0.012 * groove + 0.0012 * grain, 0.9)

# Render: a fine grain and hardly any stain.
grain = noise(420, 420, 8) * 0.5 + noise(190, 190, 9) * 0.5
shade = 0.93 + 0.045 * (noise(4, 3, 10) - 0.5) + 0.03 * (noise(17, 13, 11) - 0.5) + 0.04 * (grain - 0.5)
save("eu-render", shade, 0.0016 * grain, 1.0)

# Leaves of a cut hedge: thousands of small ovals, the higher one covers the lower one.
height, shade = np.full((N, N), -0.05), np.full((N, N), 0.12)
for k in range(9000):
    cx, cy, turn, size, up_ = rng.random() * N, rng.random() * N, rng.random() * np.pi, 11 + 9 * rng.random(), 0.05 * k / 9000
    r = int(size) + 1
    jj, ii = np.mgrid[-r:r + 1, -r:r + 1]
    a, b = ii * np.cos(turn) + jj * np.sin(turn), jj * np.cos(turn) - ii * np.sin(turn)
    leaf = (a / size) ** 2 + (b / (size * 0.52)) ** 2 < 1
    y, x = (int(cy) + jj[leaf]) % N, (int(cx) + ii[leaf]) % N
    height[y, x] = up_ - 0.05 + 0.006 * (1 - np.abs(b[leaf]) / size) + 0.004 * a[leaf] / size
    shade[y, x] = (0.3 + 0.62 * k / 9000) * (0.82 + 0.3 * rng.random()) * (0.85 + 0.15 * (np.abs(b[leaf]) > 1))
save("eu-leaf", shade, height, 0.35)
