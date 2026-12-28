# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""Add 2 missing 2048x2048 UASTC KTX2 PBR families for `saint-georges-qc-quebec-city`
(bringing leg cap from ~48.08 MB / 40.07% squarely into the ~55-57 MB / 46-48% band):
  - citadelle_granite_slate -- Old Quebec Citadelle dark slate & rampart stone
  - saint_lawrence_riprap   -- St. Lawrence / Levis shoreline riprap stone
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/saint-georges-qc-quebec-city/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(size, seed, octaves=(4, 8, 16, 32, 64, 128, 256), weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03)):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    yi = np.arange(size, dtype=np.float32)
    xi = np.arange(size, dtype=np.float32)
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        gy, gx = (yi * freq) / size, (xi * freq) / size
        y0, x0 = np.floor(gy).astype(np.int32) % freq, np.floor(gx).astype(np.int32) % freq
        y1, x1 = (y0 + 1) % freq, (x0 + 1) % freq
        fy, fx = gy - np.floor(gy), gx - np.floor(gx)
        sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
        sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
        top = grid[y0[:, None], x0[None, :]] + (grid[y0[:, None], x1[None, :]] - grid[y0[:, None], x0[None, :]]) * sx[None, :]
        bot = grid[y1[:, None], x0[None, :]] + (grid[y1[:, None], x1[None, :]] - grid[y1[:, None], x0[None, :]]) * sx[None, :]
        acc += w * (top + (bot - top) * sy[:, None])
    return (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))


def height_to_normal(h, strength=5.0):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    return np.clip(np.stack([-dx * inv * 0.5 + 0.5, -dy * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1) * 255.0, 0, 255).astype(np.uint8)


def encode(name, albedo, normal, rough, tmp):
    for stem, arr, oetf, rdo in [
        (f"{name}_albedo", albedo, "srgb", "1.4"),
        (f"{name}_normal", normal, "linear", "1.6"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.8"),
    ]:
        png, out = tmp / f"{stem}.png", OUT_DIR / f"{stem}.ktx2"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [TOKTX, "--t2", "--genmipmap", "--encode", "uastc", "--uastc_quality", "1", "--uastc_rdo_l", rdo, "--zcmp", "9", "--assign_oetf", oetf, str(out), str(png)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        print(f"  [ktx2] {out.name:<40s} {out.stat().st_size / 1024:7.1f} KB")


def gen_citadelle_slate(size):
    rng = np.random.default_rng(401)
    n1 = tileable_fbm(size, 401)
    n2 = tileable_fbm(size, 402, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    y, x = np.arange(size, dtype=np.float32)[:, None] / size, np.arange(size, dtype=np.float32)[None, :] / size
    rows, cols = 18, 12
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = ry - rid, fx - cid
    seam = (ly < 0.05) | (lx < 0.03) | (lx > 0.97)
    sv = rng.uniform(-0.06, 0.06, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    base = 0.24 + sv + 0.06 * n2 + 0.04 * n1
    sh = np.where(seam, 0.44, 0.90 + 0.12 * ly)
    r, g, b = base * 0.93 * sh, base * 0.99 * sh, base * 1.12 * sh
    h = np.where(seam, 0.18, 0.46 + 0.34 * (1.0 - ly) + 0.12 * n2)
    return np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8), height_to_normal(h, 5.2), np.clip((0.66 + 0.18 * n2) * 255.0, 0, 255).astype(np.uint8)


def gen_st_lawrence_riprap(size):
    rng = np.random.default_rng(403)
    n1 = tileable_fbm(size, 403)
    n2 = tileable_fbm(size, 404, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.24, 0.20, 0.17, 0.14))
    y, x = np.arange(size, dtype=np.float32)[:, None] / size, np.arange(size, dtype=np.float32)[None, :] / size
    rows, cols = 10, 7
    ry = y * rows + 0.22 * (n1 - 0.5)
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5 + 0.20 * (n2 - 0.5)) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = (ry - np.floor(ry)) - 0.5, (fx - np.floor(fx)) - 0.5
    dist = np.sqrt((lx * 2.0) ** 2 + (ly * 2.0) ** 2)
    dome = np.clip(1.0 - dist ** 2.2, 0.0, 1.0)
    gap = dist > 0.86
    sv = rng.uniform(-0.09, 0.09, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    moss = np.clip((n1 - 0.68) * 2.2, 0.0, 0.30)
    base = 0.42 + sv + 0.12 * n2
    r = np.where(gap, 0.22 + 0.05 * n1, base * (1.0 - moss) + 0.26 * moss)
    g = np.where(gap, 0.25 + 0.05 * n1, base * (1.0 - moss) + 0.31 * moss)
    b = np.where(gap, 0.24 + 0.05 * n1, (base + 0.02) * (1.0 - moss) + 0.27 * moss)
    h = np.where(gap, 0.14 + 0.10 * n2, 0.40 + 0.48 * dome + 0.12 * n2)
    return np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8), height_to_normal(h, 6.2), np.clip(np.where(gap, 0.94, 0.74 + 0.16 * n2) * 255.0, 0, 255).astype(np.uint8)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cw-qc-pbr-") as td:
        tmp = Path(td)
        for name, fn in [("citadelle_granite_slate", gen_citadelle_slate), ("saint_lawrence_riprap", gen_st_lawrence_riprap)]:
            print(f"Generating 2048x2048 PBR set: {name}...")
            encode(name, *fn(SIZE), tmp)


if __name__ == "__main__":
    main()
