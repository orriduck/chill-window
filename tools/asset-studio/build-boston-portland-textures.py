# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate 12 authentic 2048x2048 North-of-Boston / NH / Coastal Maine PBR texture
families (36 Basis Universal UASTC KTX2 maps: albedo, normal, roughness) strictly
inside `src/generated/lines/boston-portland/landmarks/`.

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports;
0 bytes in Shared boot / Initial JS).
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/boston-portland/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(
    size: int,
    seed: int,
    octaves=(4, 8, 16, 32, 64, 128, 256),
    weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03),
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    y_idx = np.arange(size, dtype=np.float32)
    x_idx = np.arange(size, dtype=np.float32)
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        gy = (y_idx * freq) / size
        gx = (x_idx * freq) / size
        y0 = np.floor(gy).astype(np.int32) % freq
        x0 = np.floor(gx).astype(np.int32) % freq
        y1 = (y0 + 1) % freq
        x1 = (x0 + 1) % freq
        fy = gy - np.floor(gy)
        fx = gx - np.floor(gx)
        sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
        sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
        v00 = grid[y0[:, None], x0[None, :]]
        v10 = grid[y0[:, None], x1[None, :]]
        v01 = grid[y1[:, None], x0[None, :]]
        v11 = grid[y1[:, None], x1[None, :]]
        top = v00 + (v10 - v00) * sx[None, :]
        bot = v01 + (v11 - v01) * sx[None, :]
        acc += w * (top + (bot - top) * sy[:, None])
    return (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))


def height_to_normal(h: np.ndarray, strength: float = 3.2) -> np.ndarray:
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    nx, ny = -dx, -dy
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name: str, albedo: np.ndarray, normal: np.ndarray, rough: np.ndarray, tmp: Path):
    specs = [
        (f"{name}_albedo", albedo, "srgb", "1.4"),
        (f"{name}_normal", normal, "linear", "1.6"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.8"),
    ]
    for stem, arr, oetf, rdo in specs:
        out = OUT_DIR / f"{stem}.ktx2"
        if out.exists() and out.stat().st_size > 100_000:
            print(f"  [skip] {out.name:<44s} {out.stat().st_size / 1024:.1f} KB")
            continue
        png = tmp / f"{stem}.png"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [
                TOKTX,
                "--t2",
                "--genmipmap",
                "--encode", "uastc",
                "--uastc_quality", "1",
                "--uastc_rdo_l", rdo,
                "--zcmp", "9",
                "--assign_oetf", oetf,
                str(out),
                str(png),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        kb = out.stat().st_size / 1024.0
        print(f"  [ktx2] {out.name:<44s} {kb:7.1f} KB ({kb/1024:.2f} MiB)")


def gen_brick(size: int, seed: int, tint=(0.50, 0.23, 0.17), rows=28, cols=12):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = ry - rid, fx - cid
    mortar = (ly < 0.095) | (ly > 0.905) | (lx < 0.042) | (lx > 0.958)
    bevel = np.clip(np.minimum(np.minimum(ly, 1.0 - ly) / 0.14, np.minimum(lx, 1.0 - lx) / 0.08), 0.0, 1.0)
    bv = rng.uniform(-0.08, 0.08, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    r = np.where(mortar, 0.61 + 0.08 * n2, tint[0] + bv + 0.08 * n1 - 0.05 * n2)
    g = np.where(mortar, 0.58 + 0.07 * n2, tint[1] + bv * 0.6 + 0.06 * n1 - 0.03 * n2)
    b = np.where(mortar, 0.53 + 0.06 * n2, tint[2] + bv * 0.4 + 0.05 * n1)
    h = np.where(mortar, 0.20 + 0.12 * n2, 0.56 + 0.26 * bevel + 0.14 * n2)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.4),
        np.clip(np.where(mortar, 0.90 + 0.07 * n2, 0.76 + 0.14 * n2) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_granite(size: int, seed: int, rows=12, cols=6, base_v=0.60, lichen_amt=0.25):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256, 512), weights=(0.26, 0.22, 0.18, 0.15, 0.11, 0.08))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5 + rid * 0.19) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = ry - rid, fx - cid
    mortar = (ly < 0.048) | (ly > 0.952) | (lx < 0.025) | (lx > 0.975)
    edge = np.clip(np.minimum(np.minimum(ly, 1.0 - ly) / 0.08, np.minimum(lx, 1.0 - lx) / 0.05), 0.0, 1.0)
    sv = rng.uniform(-0.08, 0.08, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    base = base_v + sv + 0.10 * n1 + 0.06 * n2
    lichen = np.clip((n1 - 0.70) * 2.2, 0.0, lichen_amt) * (~mortar)
    r = np.where(mortar, 0.36 + 0.06 * n2, base + 0.015) * (1.0 - lichen) + 0.40 * lichen
    g = np.where(mortar, 0.35 + 0.06 * n2, base + 0.008) * (1.0 - lichen) + 0.45 * lichen
    b = np.where(mortar, 0.33 + 0.05 * n2, base - 0.005) * (1.0 - lichen) + 0.35 * lichen
    h = np.where(mortar, 0.18 + 0.10 * n2, 0.54 + 0.30 * edge + 0.14 * n2)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.2),
        np.clip(np.where(mortar, 0.92, 0.72 + 0.16 * n2 + 0.08 * lichen) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_steel(size: int, seed: int):
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256, 512), weights=(0.3, 0.22, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    px, py = (x * 4.0) % 1.0, (y * 2.0) % 1.0
    seam = (px < 0.016) | (px > 0.984) | (py < 0.020) | (py > 0.980)
    rx_d = np.minimum(np.abs(px - 0.055), np.abs(px - 0.945))
    ry_d = np.minimum(np.abs(py - 0.070), np.abs(py - 0.930))
    rivets = np.clip(np.maximum(
        np.exp(-((rx_d * 85.0) ** 2 + (((y * 32.0) % 1.0 - 0.5) * 3.8) ** 2)),
        np.exp(-((ry_d * 60.0) ** 2 + (((x * 64.0) % 1.0 - 0.5) * 3.8) ** 2)),
    ), 0.0, 1.0)
    streak = tileable_fbm(size, seed + 2, octaves=(8, 16, 32, 64), weights=(0.4, 0.3, 0.2, 0.1))
    streak = streak * 0.65 + np.mean(streak, axis=0, keepdims=True) * 0.35
    rust = np.clip((streak * 0.65 + n1 * 0.45 - 0.55) * 2.4 + rivets * 0.22, 0.0, 0.85)
    r = (0.20 + 0.05 * n2) * (1.0 - rust) + (0.37 + 0.08 * n2) * rust
    g = (0.24 + 0.05 * n2) * (1.0 - rust) + (0.19 + 0.04 * n2) * rust
    b = (0.28 + 0.06 * n2) * (1.0 - rust) + (0.12 + 0.03 * n2) * rust
    r, g, b = [np.where(seam, c * 0.45, c) for c in (r, g, b)]
    h = np.where(seam, 0.18, 0.50 + 0.10 * n2 - 0.08 * rust + 0.42 * rivets)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.0),
        np.clip((0.46 + 0.14 * n2 + 0.34 * rust) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_clapboard(size: int, seed: int, tint=(0.79, 0.77, 0.72), boards=20):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    grain = tileable_fbm(size, seed + 1, octaves=(4, 8, 16, 64, 128), weights=(0.15, 0.15, 0.2, 0.25, 0.25))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    by = (y * boards) % 1.0
    bid = np.floor(y * boards).astype(np.int32)
    b_shift = rng.uniform(-0.035, 0.035, boards).astype(np.float32)[bid % boards]
    lip = np.where(by < 0.06, by / 0.06 * 0.25, 0.32 + (1.0 - by) * 0.58)
    h = np.clip(lip + 0.09 * grain + np.sin((x * 14.0 + grain * 2.2) * np.pi) * 0.015, 0.0, 1.0)
    wear = np.clip((n1 - 0.62) * 1.6, 0.0, 0.28)
    sh = np.where(by < 0.055, 0.62, 1.0)
    r = (tint[0] + b_shift - 0.10 * wear + 0.03 * grain) * sh
    g = (tint[1] + b_shift - 0.11 * wear + 0.03 * grain) * sh
    b = (tint[2] + b_shift - 0.12 * wear + 0.02 * grain) * sh
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.2),
        np.clip((0.70 + 0.18 * wear + 0.08 * grain) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_timber(size: int, seed: int, tint=(0.40, 0.33, 0.26), planks=12):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(8, 16, 32, 64, 256), weights=(0.2, 0.2, 0.2, 0.22, 0.18))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    py = (y * planks) % 1.0
    pid = np.floor(y * planks).astype(np.int32)
    pv = rng.uniform(-0.06, 0.06, planks).astype(np.float32)[pid % planks]
    gap = (py < 0.032) | (py > 0.968)
    grain = np.sin((y * 104.0 + n2 * 5.2 + x * 4.0) * np.pi) * 0.05
    ao = np.where(gap, 0.35, 1.0)
    r = (tint[0] + pv + 0.08 * n1 + grain * 0.4) * ao
    g = (tint[1] + pv * 0.85 + 0.07 * n1 + grain * 0.3) * ao
    b = (tint[2] + pv * 0.70 + 0.05 * n1 + grain * 0.2) * ao
    h = np.where(gap, 0.10, 0.56 + 0.22 * n2 + grain)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.6),
        np.clip((0.78 + 0.16 * n1 + 0.06 * n2) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_slate(size: int, seed: int):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    rows, cols = 22, 16
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = ry - rid, fx - cid
    seam = (ly < 0.045) | (lx < 0.028) | (lx > 0.972)
    sv = rng.uniform(-0.055, 0.055, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    moss = np.clip((n1 - 0.72) * 2.2, 0.0, 0.24)
    base = 0.21 + sv + 0.05 * n2
    sh = np.where(seam, 0.45, 0.88 + 0.14 * ly)
    r = (base * 0.92 * (1.0 - moss) + 0.23 * moss) * sh
    g = (base * 1.00 * (1.0 - moss) + 0.28 * moss) * sh
    b = (base * 1.14 * (1.0 - moss) + 0.20 * moss) * sh
    h = np.where(seam, 0.18, 0.42 + 0.36 * (1.0 - ly) + 0.12 * n2)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.0),
        np.clip((0.64 + 0.16 * n2 + 0.16 * moss) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_zinc_roof(size: int, seed: int):
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128), weights=(0.3, 0.28, 0.24, 0.18))
    x = np.arange(size, dtype=np.float32)[None, :] / size
    sx = (x * 16.0) % 1.0
    rib = np.exp(-(((np.minimum(sx, 1.0 - sx)) * 42.0) ** 2))
    patina = np.clip((n1 - 0.58) * 1.9, 0.0, 0.35)
    r = (0.28 + 0.05 * n2) * (1.0 - patina) + 0.30 * patina
    g = (0.31 + 0.05 * n2) * (1.0 - patina) + 0.41 * patina
    b = (0.33 + 0.05 * n2) * (1.0 - patina) + 0.39 * patina
    h = 0.35 + 0.08 * n2 + 0.60 * rib
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 6.0),
        np.clip((0.36 + 0.18 * n2 + 0.26 * patina) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_barn_siding(size: int, seed: int):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(8, 16, 32, 64, 128), weights=(0.2, 0.2, 0.22, 0.2, 0.18))
    x = np.arange(size, dtype=np.float32)[None, :] / size
    boards = 16
    bx = (x * boards) % 1.0
    bid = np.floor(x * boards).astype(np.int32)
    bv = rng.uniform(-0.045, 0.045, boards).astype(np.float32)[bid % boards]
    batten = (bx < 0.13) | (bx > 0.87)
    seam = (bx < 0.015) | (bx > 0.985)
    fiber = np.sin((x * 160.0 + n2 * 4.5) * np.pi) * 0.04
    ao = np.where(seam, 0.55, np.where(batten, 1.04, 0.92))
    r = (0.48 + bv + 0.08 * n1 - 0.06 * n2 + fiber * 0.25) * ao
    g = (0.15 + bv * 0.4 + 0.04 * n1 - 0.03 * n2) * ao
    b = (0.12 + bv * 0.3 + 0.03 * n1 - 0.02 * n2) * ao
    h = np.where(seam, 0.15, np.where(batten, 0.82 + 0.10 * n2, 0.45 + 0.12 * n2 + fiber))
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 5.8),
        np.clip((0.76 + 0.14 * n1 + 0.06 * n2) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_riprap(size: int, seed: int):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.24, 0.20, 0.17, 0.14))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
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
    moss = np.clip((n1 - 0.66) * 2.2, 0.0, 0.35)
    base = 0.45 + sv + 0.12 * n2
    r = np.where(gap, 0.24 + 0.05 * n1, base * (1.0 - moss) + 0.27 * moss)
    g = np.where(gap, 0.27 + 0.06 * n1, base * (1.0 - moss) + 0.33 * moss)
    b = np.where(gap, 0.22 + 0.04 * n1, base * (1.0 - moss) + 0.25 * moss)
    h = np.where(gap, 0.14 + 0.10 * n2, 0.40 + 0.48 * dome + 0.12 * n2)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 6.2),
        np.clip(np.where(gap, 0.94, 0.76 + 0.15 * n2) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_concrete(size: int, seed: int):
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    py, px = (y * 8.0) % 1.0, (x * 4.0) % 1.0
    seam = np.clip(np.minimum(np.minimum(py, 1.0 - py) / 0.03, np.minimum(px, 1.0 - px) / 0.02), 0.0, 1.0)
    streak = tileable_fbm(size, seed + 2, octaves=(8, 16, 32, 64), weights=(0.4, 0.3, 0.2, 0.1))
    stain = np.clip((streak * 0.65 + n1 * 0.35 - 0.50) * 2.2, 0.0, 0.45)
    base = 0.55 + 0.14 * n2 - 0.14 * stain
    h = (0.55 + 0.24 * n2 + 0.14 * n1) * (0.72 + 0.28 * seam)
    return (
        np.clip(np.stack([base + 0.01 * n1, base + 0.01 * n1, base - 0.02 * n1], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 4.8),
        np.clip((0.84 + 0.11 * n2 - 0.08 * stain) * 255.0, 0, 255).astype(np.uint8),
    )


def gen_cobble(size: int, seed: int):
    rng = np.random.default_rng(seed)
    n1 = tileable_fbm(size, seed)
    n2 = tileable_fbm(size, seed + 1, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    rows, cols = 24, 16
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly, lx = (ry - rid) - 0.5, (fx - cid) - 0.5
    dist = np.sqrt((lx * 2.0) ** 2 + (ly * 2.0) ** 2)
    dome = np.clip(1.0 - dist ** 2.4, 0.0, 1.0)
    gap = dist > 0.88
    cv = rng.uniform(-0.08, 0.08, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    r = np.where(gap, 0.24 + 0.05 * n2, 0.45 + cv + 0.08 * n1)
    g = np.where(gap, 0.23 + 0.05 * n2, 0.42 + cv + 0.07 * n1)
    b = np.where(gap, 0.21 + 0.04 * n2, 0.39 + cv + 0.06 * n1)
    h = np.where(gap, 0.14 + 0.08 * n2, 0.42 + 0.48 * dome + 0.10 * n2)
    return (
        np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        height_to_normal(h, 6.0),
        np.clip(np.where(gap, 0.90, 0.58 + 0.22 * n2) * 255.0, 0, 255).astype(np.uint8),
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    generators = [
        ("bp_merrimack_mill_brick", lambda s: gen_brick(s, 301, (0.50, 0.23, 0.17))),
        ("bp_new_england_granite", lambda s: gen_granite(s, 303)),
        ("bp_riveted_bridge_steel", lambda s: gen_steel(s, 305)),
        ("bp_coastal_cedar_shingle", lambda s: gen_clapboard(s, 308, (0.58, 0.56, 0.52), boards=24)),
        ("bp_oob_pier_timber", lambda s: gen_timber(s, 310, (0.44, 0.38, 0.32), planks=12)),
        ("bp_slate_hip_roof", lambda s: gen_slate(s, 312)),
        ("bp_georgian_white_trim", lambda s: gen_clapboard(s, 314, (0.83, 0.81, 0.76), boards=18)),
        ("bp_standing_seam_zinc", lambda s: gen_zinc_roof(s, 316)),
        ("bp_red_barn_timber", lambda s: gen_barn_siding(s, 318)),
        ("bp_granite_riprap", lambda s: gen_riprap(s, 320)),
        ("bp_weathered_concrete", lambda s: gen_concrete(s, 322)),
        ("bp_brick_cobble_apron", lambda s: gen_cobble(s, 324)),
    ]
    with tempfile.TemporaryDirectory(prefix="cw-bp-pbr-") as td:
        tmp = Path(td)
        for name, fn in generators:
            if only and name not in only:
                continue
            print(f"Generating 2048x2048 PBR set: {name}...")
            save_and_encode(name, *fn(SIZE), tmp)
    total = sum(f.stat().st_size for f in OUT_DIR.glob("*.ktx2"))
    print(f"\nTotal boston-portland KTX2 PBR library: {total / (1024 * 1024):.2f} MiB across {len(list(OUT_DIR.glob('*.ktx2')))} files.")


if __name__ == "__main__":
    main()
