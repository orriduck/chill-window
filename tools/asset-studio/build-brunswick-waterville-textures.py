# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 Midcoast & Kennebec Valley Maine PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal
UASTC KTX2 maps for the `brunswick-waterville-me` leg landmarks
(`src/generated/lines/brunswick-waterville-me/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports;
0 bytes in Shared boot / Initial JS).

Ten authentic Midcoast / Kennebec Valley material families (30 KTX2 maps):
  1. kennebec_mill_brick     -- Cabot/Edwards/Waterville red-terracotta kiln brick, lime mortar & rain patina
  2. hallowell_granite_ashlar -- quarried pale-gray/silver-pink Hallowell granite ashlar masonry (Kennebec Arsenal)
  3. maine_bridge_steel      -- dark slate-blue riveted bridge steel plates, bolt rows & oxide weathering
  4. new_england_clapboard   -- painted cream-white weathered cedar clapboard siding with subtle grain
  5. red_barn_siding         -- weathered Maine vertical board-and-batten red barn timber
  6. kennebec_slate_roof     -- dark blue-black New England split slate shingles with light moss
  7. mill_timber_plank       -- heavy weathered hemlock wharf planks, trestle timber & freight decking
  8. standing_seam_copper_tin -- aged charcoal-zinc standing-seam metal roof with subtle verdigris patina
  9. kennebec_granite_bluff  -- glaciated river-bluff granite bedrock with fissures & tidewater lichen
 10. cobblestone_yard_apron  -- worn granite cobbles & damp freight-yard apron stone
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/brunswick-waterville-me/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(
    size: int,
    seed: int,
    octaves=(4, 8, 16, 32, 64, 128, 256),
    weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03),
) -> np.ndarray:
    """Fast vectorized multi-octave tileable value noise in [0, 1]."""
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
    acc = (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))
    return acc


def height_to_normal(h: np.ndarray, strength: float = 3.2) -> np.ndarray:
    """Convert tileable float heightfield [0, 1] to uint8 tangent-space normal map (RGB)."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    nx = -dx
    ny = -dy
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name: str, albedo: np.ndarray, normal: np.ndarray, rough: np.ndarray, tmp: Path):
    """Save temporary PNGs and encode with Basis Universal UASTC + Zstd KTX2."""
    specs = [
        (f"{name}_albedo", albedo, "srgb", "1.4"),
        (f"{name}_normal", normal, "linear", "1.6"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.8"),
    ]
    for stem, arr, oetf, rdo in specs:
        out = OUT_DIR / f"{stem}.ktx2"
        if out.exists() and out.stat().st_size > 100_000:
            kb = out.stat().st_size / 1024.0
            print(f"  [skip] {out.name:<44s} {kb:7.1f} KB ({kb/1024:.2f} MiB)")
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


def gen_kennebec_mill_brick(size: int):
    rng = np.random.default_rng(201)
    n1 = tileable_fbm(size, 201)
    n2 = tileable_fbm(size, 202, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 28, 12
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly = ry - rid
    lx = fx - cid

    mortar = (ly < 0.095) | (ly > 0.905) | (lx < 0.042) | (lx > 0.958)
    edge_y = np.minimum(ly, 1.0 - ly)
    edge_x = np.minimum(lx, 1.0 - lx)
    bevel = np.clip(np.minimum(edge_y / 0.14, edge_x / 0.08), 0.0, 1.0)

    brick_lut = rng.uniform(-0.08, 0.08, (rows, cols)).astype(np.float32)
    brick_warm = rng.uniform(-0.04, 0.05, (rows, cols)).astype(np.float32)
    bv = brick_lut[rid % rows, cid % cols]
    bw = brick_warm[rid % rows, cid % cols]

    # Historic Kennebec mill terracotta-red with soot & pale lime mortar
    r = np.where(mortar, 0.62 + 0.08 * n2, 0.49 + bv + bw + 0.08 * n1 - 0.05 * n2)
    g = np.where(mortar, 0.59 + 0.07 * n2, 0.24 + bv * 0.65 + 0.06 * n1 - 0.03 * n2)
    b = np.where(mortar, 0.54 + 0.06 * n2, 0.18 + bv * 0.45 + 0.05 * n1)

    soot = np.clip((n1 - 0.62) * 1.9, 0.0, 0.32)
    r *= 1.0 - soot * 0.55
    g *= 1.0 - soot * 0.58
    b *= 1.0 - soot * 0.52

    h = np.where(mortar, 0.20 + 0.12 * n2, 0.56 + 0.26 * bevel + 0.14 * n2 + 0.04 * n1)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.4)
    rough = np.clip(np.where(mortar, 0.90 + 0.07 * n2, 0.76 + 0.14 * n2 - 0.06 * bv) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_hallowell_granite_ashlar(size: int):
    rng = np.random.default_rng(203)
    n1 = tileable_fbm(size, 203)
    n2 = tileable_fbm(size, 204, octaves=(16, 32, 64, 128, 256, 512), weights=(0.26, 0.22, 0.18, 0.15, 0.11, 0.08))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 12, 6
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5 + (rid * 0.19)) % cols
    cid = np.floor(fx).astype(np.int32)
    ly = ry - rid
    lx = fx - cid

    mortar = (ly < 0.048) | (ly > 0.952) | (lx < 0.025) | (lx > 0.975)
    edge = np.clip(np.minimum(np.minimum(ly, 1.0 - ly) / 0.08, np.minimum(lx, 1.0 - lx) / 0.05), 0.0, 1.0)
    lut = rng.uniform(-0.07, 0.07, (rows, cols)).astype(np.float32)
    sv = lut[rid % rows, cid % cols]
    speck = (rng.random((size, size), dtype=np.float32) - 0.5) * 0.10

    # Hallowell granite: pale silver-gray with warm quartz flecking
    base = 0.62 + sv + 0.10 * n1 + 0.06 * n2 + speck * 0.45
    r = np.where(mortar, 0.40 + 0.06 * n2, base + 0.015)
    g = np.where(mortar, 0.39 + 0.06 * n2, base + 0.008)
    b = np.where(mortar, 0.36 + 0.05 * n2, base - 0.005)

    lichen = np.clip((n1 - 0.72) * 2.2, 0.0, 0.25) * (~mortar)
    r = r * (1.0 - lichen) + 0.42 * lichen
    g = g * (1.0 - lichen) + 0.46 * lichen
    b = b * (1.0 - lichen) + 0.37 * lichen

    h = np.where(mortar, 0.18 + 0.10 * n2, 0.54 + 0.30 * edge + 0.14 * n2 + speck * 0.30)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=4.8)
    rough = np.clip(np.where(mortar, 0.92, 0.72 + 0.16 * n2 + 0.08 * lichen) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_maine_bridge_steel(size: int):
    n1 = tileable_fbm(size, 205)
    n2 = tileable_fbm(size, 206, octaves=(16, 32, 64, 128, 256, 512), weights=(0.3, 0.22, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    px = (x * 4.0) % 1.0
    py = (y * 2.0) % 1.0
    seam = (px < 0.016) | (px > 0.984) | (py < 0.020) | (py > 0.980)

    # Rivet rows along plate edges
    rx_dist = np.minimum(np.abs(px - 0.055), np.abs(px - 0.945))
    ry_dist = np.minimum(np.abs(py - 0.070), np.abs(py - 0.930))
    rivet_y = ((y * 32.0) % 1.0) - 0.5
    rivet_x = ((x * 64.0) % 1.0) - 0.5
    rv_side = np.exp(-((rx_dist * 85.0) ** 2 + (rivet_y * 3.8) ** 2))
    rv_top = np.exp(-((ry_dist * 60.0) ** 2 + (rivet_x * 3.8) ** 2))
    rivets = np.clip(np.maximum(rv_side, rv_top), 0.0, 1.0)

    streak = tileable_fbm(size, 207, octaves=(8, 16, 32, 64), weights=(0.4, 0.3, 0.2, 0.1))
    streak = np.roll(streak, 0, axis=0) * 0.65 + np.mean(streak, axis=0, keepdims=True) * 0.35
    rust = np.clip((streak * 0.65 + n1 * 0.45 - 0.56) * 2.4 + rivets * 0.22, 0.0, 0.85)

    base_r = 0.21 + 0.05 * n2
    base_g = 0.25 + 0.05 * n2
    base_b = 0.29 + 0.06 * n2
    r = base_r * (1.0 - rust) + (0.37 + 0.08 * n2) * rust
    g = base_g * (1.0 - rust) + (0.19 + 0.04 * n2) * rust
    b = base_b * (1.0 - rust) + (0.12 + 0.03 * n2) * rust
    r = np.where(seam, r * 0.45, r)
    g = np.where(seam, g * 0.45, g)
    b = np.where(seam, b * 0.45, b)

    h = np.where(seam, 0.18, 0.50 + 0.10 * n2 - 0.08 * rust + 0.42 * rivets)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.0)
    rough = np.clip((0.46 + 0.14 * n2 + 0.34 * rust - 0.08 * rivets) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_new_england_clapboard(size: int):
    n1 = tileable_fbm(size, 208)
    grain = tileable_fbm(size, 209, octaves=(4, 8, 16, 64, 128), weights=(0.15, 0.15, 0.2, 0.25, 0.25))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    boards = 20
    by = (y * boards) % 1.0
    bid = np.floor(y * boards).astype(np.int32)
    rng = np.random.default_rng(208)
    b_shift = rng.uniform(-0.025, 0.025, boards).astype(np.float32)[bid % boards]

    # Tapered clapboard profile + crisp bottom shadow groove
    lip = np.where(by < 0.06, by / 0.06 * 0.25, 0.32 + (1.0 - by) * 0.58)
    grain_x = np.sin((x * 14.0 + grain * 2.2) * np.pi) * 0.015
    h = np.clip(lip + 0.08 * grain + grain_x, 0.0, 1.0)

    wear = np.clip((n1 - 0.62) * 1.6, 0.0, 0.28)
    r = 0.80 + b_shift - 0.10 * wear + 0.03 * grain
    g = 0.78 + b_shift - 0.11 * wear + 0.03 * grain
    b = 0.73 + b_shift - 0.12 * wear + 0.02 * grain
    shadow = np.where(by < 0.055, 0.62, 1.0)

    albedo = np.clip(np.stack([r * shadow, g * shadow, b * shadow], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.2)
    rough = np.clip((0.68 + 0.18 * wear + 0.08 * grain) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_red_barn_siding(size: int):
    rng = np.random.default_rng(210)
    n1 = tileable_fbm(size, 210)
    n2 = tileable_fbm(size, 211, octaves=(8, 16, 32, 64, 128), weights=(0.2, 0.2, 0.22, 0.2, 0.18))
    x = np.arange(size, dtype=np.float32)[None, :] / size

    boards = 16
    bx = (x * boards) % 1.0
    bid = np.floor(x * boards).astype(np.int32)
    bv = rng.uniform(-0.045, 0.045, boards).astype(np.float32)[bid % boards]

    batten = (bx < 0.13) | (bx > 0.87)
    seam = (bx < 0.015) | (bx > 0.985)
    fiber = np.sin((x * 160.0 + n2 * 4.5) * np.pi) * 0.04

    r = 0.48 + bv + 0.08 * n1 - 0.06 * n2 + fiber * 0.25
    g = 0.15 + bv * 0.4 + 0.04 * n1 - 0.03 * n2
    b = 0.12 + bv * 0.3 + 0.03 * n1 - 0.02 * n2
    ao = np.where(seam, 0.55, np.where(batten, 1.04, 0.92))

    h = np.where(seam, 0.15, np.where(batten, 0.82 + 0.10 * n2, 0.45 + 0.12 * n2 + fiber))
    albedo = np.clip(np.stack([r * ao, g * ao, b * ao], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.8)
    rough = np.clip((0.76 + 0.14 * n1 + 0.06 * n2) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_kennebec_slate_roof(size: int):
    rng = np.random.default_rng(212)
    n1 = tileable_fbm(size, 212)
    n2 = tileable_fbm(size, 213, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 22, 16
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly = ry - rid
    lx = fx - cid

    seam = (ly < 0.045) | (lx < 0.028) | (lx > 0.972)
    sv = rng.uniform(-0.055, 0.055, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    moss = np.clip((n1 - 0.72) * 2.2, 0.0, 0.26)

    base = 0.21 + sv + 0.05 * n2
    r = base * 0.92 * (1.0 - moss) + 0.23 * moss
    g = base * 1.00 * (1.0 - moss) + 0.28 * moss
    b = base * 1.14 * (1.0 - moss) + 0.20 * moss
    sh = np.where(seam, 0.45, 0.88 + 0.14 * ly)

    h = np.where(seam, 0.18, 0.42 + 0.36 * (1.0 - ly) + 0.12 * n2)
    albedo = np.clip(np.stack([r * sh, g * sh, b * sh], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.0)
    rough = np.clip((0.64 + 0.16 * n2 + 0.16 * moss) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_mill_timber_plank(size: int):
    rng = np.random.default_rng(214)
    n1 = tileable_fbm(size, 214)
    n2 = tileable_fbm(size, 215, octaves=(8, 16, 32, 64, 256), weights=(0.2, 0.2, 0.2, 0.22, 0.18))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    planks = 12
    py = (y * planks) % 1.0
    pid = np.floor(y * planks).astype(np.int32)
    pv = rng.uniform(-0.06, 0.06, planks).astype(np.float32)[pid % planks]
    gap = (py < 0.032) | (py > 0.968)
    grain = np.sin((y * 96.0 + n2 * 5.0 + x * 4.0) * np.pi) * 0.05

    r = 0.42 + pv + 0.09 * n1 + grain * 0.4
    g = 0.34 + pv * 0.85 + 0.07 * n1 + grain * 0.3
    b = 0.26 + pv * 0.70 + 0.05 * n1 + grain * 0.2
    ao = np.where(gap, 0.38, 1.0)

    h = np.where(gap, 0.10, 0.56 + 0.22 * n2 + grain)
    albedo = np.clip(np.stack([r * ao, g * ao, b * ao], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.4)
    rough = np.clip((0.78 + 0.16 * n1 + 0.06 * n2) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_standing_seam_copper_tin(size: int):
    n1 = tileable_fbm(size, 216)
    n2 = tileable_fbm(size, 217, octaves=(16, 32, 64, 128), weights=(0.3, 0.28, 0.24, 0.18))
    x = np.arange(size, dtype=np.float32)[None, :] / size

    seams = 16
    sx = (x * seams) % 1.0
    rib = np.exp(-(((np.minimum(sx, 1.0 - sx)) * 42.0) ** 2))
    patina = np.clip((n1 - 0.58) * 1.9, 0.0, 0.35)

    r = (0.28 + 0.05 * n2) * (1.0 - patina) + 0.30 * patina
    g = (0.31 + 0.05 * n2) * (1.0 - patina) + 0.42 * patina
    b = (0.32 + 0.05 * n2) * (1.0 - patina) + 0.38 * patina

    h = 0.35 + 0.08 * n2 + 0.60 * rib
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.0)
    rough = np.clip((0.36 + 0.18 * n2 + 0.26 * patina - 0.06 * rib) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_kennebec_granite_bluff(size: int):
    n1 = tileable_fbm(size, 218)
    n2 = tileable_fbm(size, 219, octaves=(8, 16, 32, 64, 128, 256), weights=(0.24, 0.22, 0.18, 0.15, 0.12, 0.09))
    cracks = np.abs(tileable_fbm(size, 220, octaves=(6, 12, 24, 48), weights=(0.4, 0.3, 0.2, 0.1)) - 0.5) * 2.0
    fissure = np.clip((0.11 - cracks) / 0.11, 0.0, 1.0)

    moss = np.clip((n1 - 0.62) * 2.1, 0.0, 0.45) * (1.0 - fissure)
    base = 0.42 + 0.18 * n2 - 0.16 * fissure
    r = (base + 0.02 * n1) * (1.0 - moss) + 0.28 * moss
    g = (base + 0.01 * n1) * (1.0 - moss) + 0.34 * moss
    b = (base - 0.01 * n1) * (1.0 - moss) + 0.23 * moss

    h = np.clip(0.58 + 0.28 * n2 + 0.14 * n1 - 0.45 * fissure, 0.0, 1.0)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.2)
    rough = np.clip((0.80 + 0.14 * n2 + 0.10 * fissure) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_cobblestone_yard_apron(size: int):
    rng = np.random.default_rng(221)
    n1 = tileable_fbm(size, 221)
    n2 = tileable_fbm(size, 222, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 24, 16
    ry = y * rows
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5) % cols
    cid = np.floor(fx).astype(np.int32)
    ly = (ry - rid) - 0.5
    lx = (fx - cid) - 0.5

    dist = np.sqrt((lx * 2.0) ** 2 + (ly * 2.0) ** 2)
    dome = np.clip(1.0 - dist ** 2.4, 0.0, 1.0)
    gap = dist > 0.88
    cv = rng.uniform(-0.08, 0.08, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]

    r = np.where(gap, 0.25 + 0.05 * n2, 0.44 + cv + 0.08 * n1 + 0.05 * n2)
    g = np.where(gap, 0.24 + 0.05 * n2, 0.43 + cv + 0.07 * n1 + 0.04 * n2)
    b = np.where(gap, 0.22 + 0.04 * n2, 0.40 + cv + 0.06 * n1 + 0.03 * n2)

    h = np.where(gap, 0.14 + 0.08 * n2, 0.42 + 0.48 * dome + 0.10 * n2)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.0)
    rough = np.clip(np.where(gap, 0.90, 0.58 + 0.22 * n2 + 0.10 * n1) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_kennebec_weathered_concrete(size: int):
    n1 = tileable_fbm(size, 223)
    n2 = tileable_fbm(size, 224, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    py = (y * 8.0) % 1.0
    px = (x * 4.0) % 1.0
    seam = np.clip(np.minimum(np.minimum(py, 1.0 - py) / 0.03, np.minimum(px, 1.0 - px) / 0.02), 0.0, 1.0)
    streak = tileable_fbm(size, 225, octaves=(8, 16, 32, 64), weights=(0.4, 0.3, 0.2, 0.1))
    stain = np.clip((streak * 0.65 + n1 * 0.35 - 0.50) * 2.2, 0.0, 0.45)
    base = 0.54 + 0.14 * n2 - 0.14 * stain
    r = base + 0.01 * n1 - 0.02 * stain
    g = base + 0.01 * n1 - 0.01 * stain
    b = base - 0.01 * n1 - 0.03 * stain
    h = (0.55 + 0.24 * n2 + 0.14 * n1) * (0.72 + 0.28 * seam)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=4.8)
    rough = np.clip((0.84 + 0.11 * n2 - 0.08 * stain) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_maine_fieldstone_wall(size: int):
    rng = np.random.default_rng(226)
    n1 = tileable_fbm(size, 226)
    n2 = tileable_fbm(size, 227, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.24, 0.20, 0.17, 0.14))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    rows, cols = 10, 7
    ry = y * rows + 0.22 * (n1 - 0.5)
    rid = np.floor(ry).astype(np.int32)
    fx = (x * cols + (rid % 2) * 0.5 + 0.20 * (n2 - 0.5)) % cols
    cid = np.floor(fx).astype(np.int32)
    ly = (ry - np.floor(ry)) - 0.5
    lx = (fx - np.floor(fx)) - 0.5
    dist = np.sqrt((lx * 2.0) ** 2 + (ly * 2.0) ** 2)
    dome = np.clip(1.0 - dist ** 2.2, 0.0, 1.0)
    gap = dist > 0.86
    sv = rng.uniform(-0.09, 0.09, (rows, cols)).astype(np.float32)[rid % rows, cid % cols]
    moss = np.clip((n1 - 0.65) * 2.2, 0.0, 0.42)
    base = 0.48 + sv + 0.12 * n2
    r = np.where(gap, 0.26 + 0.05 * n1, base * (1.0 - moss) + 0.30 * moss)
    g = np.where(gap, 0.30 + 0.06 * n1, base * (1.0 - moss) + 0.36 * moss)
    b = np.where(gap, 0.21 + 0.04 * n1, (base - 0.01) * (1.0 - moss) + 0.24 * moss)
    h = np.where(gap, 0.14 + 0.10 * n2, 0.40 + 0.48 * dome + 0.12 * n2)
    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.2)
    rough = np.clip(np.where(gap, 0.94, 0.76 + 0.15 * n2 + 0.08 * moss) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_railroad_creosote_timber(size: int):
    rng = np.random.default_rng(228)
    n1 = tileable_fbm(size, 228)
    n2 = tileable_fbm(size, 229, octaves=(8, 16, 32, 64, 256), weights=(0.2, 0.2, 0.2, 0.22, 0.18))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size
    beams = 10
    py = (y * beams) % 1.0
    pid = np.floor(y * beams).astype(np.int32)
    pv = rng.uniform(-0.04, 0.04, beams).astype(np.float32)[pid % beams]
    gap = (py < 0.036) | (py > 0.964)
    grain = np.sin((y * 120.0 + n2 * 5.8 + x * 3.5) * np.pi) * 0.045
    r = 0.22 + pv + 0.06 * n1 + grain * 0.35
    g = 0.18 + pv * 0.85 + 0.05 * n1 + grain * 0.30
    b = 0.15 + pv * 0.70 + 0.04 * n1 + grain * 0.25
    ao = np.where(gap, 0.32, 1.0)
    h = np.where(gap, 0.10, 0.56 + 0.24 * n2 + grain)
    albedo = np.clip(np.stack([r * ao, g * ao, b * ao], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.8)
    rough = np.clip((0.72 + 0.18 * n1 + 0.08 * n2) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    generators = [
        ("kennebec_mill_brick", gen_kennebec_mill_brick),
        ("hallowell_granite_ashlar", gen_hallowell_granite_ashlar),
        ("maine_bridge_steel", gen_maine_bridge_steel),
        ("new_england_clapboard", gen_new_england_clapboard),
        ("red_barn_siding", gen_red_barn_siding),
        ("kennebec_slate_roof", gen_kennebec_slate_roof),
        ("mill_timber_plank", gen_mill_timber_plank),
        ("standing_seam_copper_tin", gen_standing_seam_copper_tin),
        ("kennebec_granite_bluff", gen_kennebec_granite_bluff),
        ("cobblestone_yard_apron", gen_cobblestone_yard_apron),
        ("kennebec_weathered_concrete", gen_kennebec_weathered_concrete),
        ("maine_fieldstone_wall", gen_maine_fieldstone_wall),
        ("railroad_creosote_timber", gen_railroad_creosote_timber),
    ]
    with tempfile.TemporaryDirectory(prefix="cw-bw-pbr-") as td:
        tmp = Path(td)
        for name, fn in generators:
            if only and name not in only:
                continue
            print(f"Generating 2048x2048 PBR set: {name}...")
            albedo, normal, rough = fn(SIZE)
            save_and_encode(name, albedo, normal, rough, tmp)
    total = sum(f.stat().st_size for f in OUT_DIR.glob("*.ktx2"))
    print(
        f"\nTotal Brunswick-Waterville leg KTX2 PBR library: "
        f"{total / (1024 * 1024):.2f} MiB across {len(list(OUT_DIR.glob('*.ktx2')))} files."
    )


if __name__ == "__main__":
    main()
