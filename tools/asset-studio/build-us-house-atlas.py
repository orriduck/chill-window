"""Linear 4 x 2 atlas. R = reflectance modulation, GB = tangent normal xy.
Each swatch covers 2 metres. Eight periodic guard texels at every edge.
"""

import sys
import numpy as np
from PIL import Image

rng = np.random.default_rng(177)
n = 240
v, u = np.mgrid[:n, :n] / n
grain = rng.random(u.shape) - 0.5
tiles = []


def tile(shade, height):
    gu, gv = [(np.roll(height, 1, a) - np.roll(height, -1, a)) * n / 4 for a in (1, 0)]
    norm = np.sqrt(1 + gu * gu + gv * gv)
    rgb = np.stack((shade, 0.5 + 0.5 * gu / norm, 0.5 + 0.5 * gv / norm), axis=-1)
    tiles.append(np.pad(rgb, ((8, 8), (8, 8), (0, 0)), mode="wrap"))


# Lap siding, running-bond brick, offset asphalt shingle tabs.
y = v * 12 % 1
tile(0.94 + 0.055 * grain - 0.22 * (y < 0.1), 0.012 * y + 0.0005 * grain)
for rows, cols, mortar in [(26, 9, 0.009), (13, 6, 0.006)]:
    j = (v * rows).astype(int)
    x, y = (u * cols + 0.5 * (j % 2)) % cols, v * rows % 1
    var = rng.random((rows, cols))[j, x.astype(int)]
    joint = (x % 1 < mortar * cols / 2) | (y < mortar * rows / 2)
    tile(
        0.76 + 0.19 * var + 0.11 * grain + (0.11 if rows == 26 else -0.36) * joint,
        0.0015 * grain - 0.006 * joint + (0.004 * y if rows == 13 else 0),
    )
# Grain, clipped leaves, standing seam steel and two neutral swatches.
wood = np.sin(2 * np.pi * (u * 43 + np.sin(2 * np.pi * v) * 0.55 + np.sin(2 * np.pi * u * 8)))
tile(0.84 + 0.08 * wood + 0.12 * grain, 0.001 * wood)
leaves = np.zeros_like(u)
for _ in range(3200):
    x, y = rng.integers(n, size=2)
    j, i = np.mgrid[-6:7, -6:7]
    a = rng.random() * np.pi
    mask = (i * np.cos(a) + j * np.sin(a)) ** 2 / 32 + (i * np.sin(a) - j * np.cos(a)) ** 2 / 10 < 1
    leaves[(j[mask] + y) % n, (i[mask] + x) % n] = rng.uniform(0.26, 0.96)
tile(0.14 + 0.85 * leaves, 0.008 * leaves)
rib = (u * 8 % 1) < 0.08
tile(0.91 - 0.16 * rib + 0.04 * grain, 0.012 * rib)
for _ in range(2):
    tile(0.99 + 0.02 * grain, 0 * u)
pixels = np.vstack((np.hstack(tiles[:4]), np.hstack(tiles[4:])))
Image.fromarray(np.clip(pixels * 255, 0, 255).astype("uint8")).save(sys.argv[1])
