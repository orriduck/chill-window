#!/usr/bin/env python3
"""Build crisp, seamless 2048x2048 Basis Universal UASTC KTX2 PBR textures exclusively for
the `denver-union-fort-morgan` leg (`src/generated/lines/denver-union-fort-morgan/landmarks/textures/*.ktx2`).

Asset class: Leg (lazy-loaded one leg ahead by `LegDownload`; 0 bytes added to Shared boot or Initial JS).
Targeted together with the sculpted Blender 5.3 + Meshopt GLBs at ~40% of `ASSET_CLASS_CAPS.legBytes`
(~40-48 MiB of the 120 MiB per-leg cap).

Every texture family generates 3 seamless tileable 2048x2048 maps with genuine architectural/material
micro-geometry:
  - `*_albedo.ktx2`    (sRGB UASTC q=2, baked full mipmaps)
  - `*_normal.ktx2`    (linear UASTC q=2, tangent-space normals from analytical + multi-octave heightfield)
  - `*_roughness.ktx2` (linear ETC1S q=180, physical roughness calibrated per material)
"""
import math
import os
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/denver-union-fort-morgan/landmarks/textures"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def fbm_periodic(n: int, octaves: list[tuple[int, float]], seed: int) -> np.ndarray:
    """Fast, strictly tileable periodic multi-octave value noise via wrap-padded bicubic upsampling."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((n, n), dtype=np.float32)
    weight_sum = 0.0
    for freq, amp in octaves:
        grid = rng.random((freq, freq), dtype=np.float32)
        pad = 2
        g_pad = np.pad(grid, pad, mode="wrap")
        up_size = int(n * (freq + 2 * pad) / freq)
        img_f = Image.fromarray(g_pad, mode="F").resize((up_size, up_size), Image.Resampling.BICUBIC)
        arr = np.asarray(img_f, dtype=np.float32)
        crop0 = int(round(n * pad / freq))
        layer = arr[crop0:crop0 + n, crop0:crop0 + n]
        if layer.shape != (n, n):
            layer = np.asarray(Image.fromarray(layer, mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
        acc += layer * amp
        weight_sum += amp
    return np.clip(acc / max(weight_sum, 1e-6), 0.0, 1.0)


def height_to_normal(height: np.ndarray, strength: float = 3.0) -> np.ndarray:
    """Convert periodic [0..1] heightmap to tangent-space RGB uint8 normal map."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * (0.5 * strength)
    nx = -dx
    ny = -dy
    nz = np.ones_like(nx)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv * 0.5 + 0.5), (ny * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def to_rgb_u8(arr: np.ndarray) -> np.ndarray:
    return np.clip(arr * 255.0, 0, 255).astype(np.uint8)


def make_brick_family(base_rgb: tuple[float, float, float], var_rgb: tuple[float, float, float],
                      mortar_rgb: tuple[float, float, float], seed: int, cols=16, rows=48):
    """Running-bond Denver LoDo / Front Range pressed kiln clay brick with recessed lime mortar."""
    n = SIZE
    rng = np.random.default_rng(seed)
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n

    row_id = np.floor(y * rows).astype(np.int32) % rows
    row_v = (y * rows) % 1.0
    x_shift = (x * cols + (row_id % 2) * 0.5)
    col_id = np.floor(x_shift).astype(np.int32) % cols
    col_u = x_shift % 1.0

    brick_hash = rng.random((rows, cols, 3), dtype=np.float32)
    b_val = brick_hash[row_id, col_id]

    wobble = fbm_periodic(n, [(16, 0.5), (64, 0.35), (256, 0.15)], seed + 1)
    m_v = 0.082 + (wobble - 0.5) * 0.022
    m_u = 0.030 + (wobble - 0.5) * 0.011
    is_mortar = (row_v < m_v) | (row_v > 1.0 - m_v * 0.4) | (col_u < m_u) | (col_u > 1.0 - m_u * 0.4)

    fine = fbm_periodic(n, [(32, 0.4), (128, 0.35), (512, 0.25)], seed + 2)
    weather = fbm_periodic(n, [(4, 0.5), (16, 0.3), (64, 0.2)], seed + 3)

    brick_col = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        brick_col[:, :, c] = (
            base_rgb[c]
            + (b_val[:, :, c] - 0.5) * var_rgb[c]
            + (fine - 0.5) * 0.08
            - (weather - 0.5) * 0.06
        )
    mortar_col = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        mortar_col[:, :, c] = mortar_rgb[c] + (fine - 0.5) * 0.08

    albedo = np.where(is_mortar[:, :, None], mortar_col, brick_col)
    height = np.where(is_mortar, 0.22 + fine * 0.12, 0.72 + fine * 0.22 + (b_val[:, :, 0] - 0.5) * 0.08)
    rough = np.where(is_mortar, 0.92 + (fine - 0.5) * 0.06, 0.79 + (fine - 0.5) * 0.12)
    return to_rgb_u8(albedo), height_to_normal(height, 4.8), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_ashlar_limestone(seed: int):
    """Dressed Beaux-Arts Colorado ashlar limestone blocks with chamfered joints and subtle mineral grain."""
    n = SIZE
    rng = np.random.default_rng(seed)
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n

    rows, cols = 12, 6
    row_id = np.floor(y * rows).astype(np.int32) % rows
    row_v = (y * rows) % 1.0
    x_shift = (x * cols + (row_id % 2) * 0.5)
    col_id = np.floor(x_shift).astype(np.int32) % cols
    col_u = x_shift % 1.0

    block_var = rng.random((rows, cols, 3), dtype=np.float32)[row_id, col_id]
    fine = fbm_periodic(n, [(16, 0.35), (64, 0.35), (256, 0.30)], seed + 5)
    vein = fbm_periodic(n, [(6, 0.5), (24, 0.3), (96, 0.2)], seed + 11)

    joint_v = np.minimum(row_v, 1.0 - row_v)
    joint_u = np.minimum(col_u, 1.0 - col_u)
    chamfer = np.clip(np.minimum(joint_v / 0.045, joint_u / 0.025), 0.0, 1.0)
    is_joint = (joint_v < 0.015) | (joint_u < 0.008)

    base = (0.84, 0.79, 0.70)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = base[c] + (block_var[:, :, c] - 0.5) * 0.07 + (fine - 0.5) * 0.06 - (vein - 0.5) * 0.05
        albedo[:, :, c] = np.where(is_joint, bc * 0.68, bc * (0.86 + 0.14 * chamfer))
    height = np.where(is_joint, 0.12, 0.42 + 0.42 * chamfer + fine * 0.14)
    rough = np.clip(0.80 + (1.0 - chamfer) * 0.12 + (fine - 0.5) * 0.10, 0.62, 0.96)
    return to_rgb_u8(albedo), height_to_normal(height, 4.4), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_slipform_concrete(seed: int):
    """Poured slip-form concrete Front Range shuttle grain silos: lift seams, vertical streaks & tie holes."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    base = fbm_periodic(n, [(8, 0.45), (32, 0.30), (128, 0.15), (512, 0.10)], seed)
    streak_1d = fbm_periodic(n, [(32, 0.5), (128, 0.3), (256, 0.2)], seed + 10)
    streaks = np.mean(streak_1d.reshape(16, n // 16, n), axis=1)
    streaks = np.asarray(Image.fromarray(streaks, mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    lift_v = (y * 12.0) % 1.0
    seam = np.exp(-((np.minimum(lift_v, 1.0 - lift_v)) / 0.014) ** 2)
    dimple_u = ((x * 24.0) % 1.0) - 0.5
    dimple_v = ((y * 12.0 + 0.5) % 1.0) - 0.5
    dimples = np.exp(-(dimple_u * dimple_u + dimple_v * dimple_v) / 0.0025)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    tint = (0.84, 0.81, 0.76)
    for c in range(3):
        albedo[:, :, c] = tint[c] + (base - 0.5) * 0.10 - (streaks - 0.5) * 0.09 - seam * 0.10 - dimples * 0.12
    height = 0.65 + base * 0.25 - seam * 0.28 - dimples * 0.22
    rough = 0.82 + (base - 0.5) * 0.12 + seam * 0.08
    return to_rgb_u8(albedo), height_to_normal(height, 4.2), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_corrugated_galvanized(seed: int):
    """Galvanized corrugated steel BNSF shop, warehouse & Front Range agricultural cladding."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    spangle = fbm_periodic(n, [(24, 0.35), (96, 0.35), (384, 0.30)], seed)
    streak_raw = fbm_periodic(n, [(32, 0.5), (128, 0.5)], seed + 5)
    streaks = np.asarray(Image.fromarray(streak_raw[::8, :], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    rib = 0.5 + 0.5 * np.sin(2.0 * math.pi * 64.0 * x)
    lap_v = (y * 6.0) % 1.0
    lap = np.exp(-((np.minimum(lap_v, 1.0 - lap_v)) / 0.010) ** 2)
    patina = np.clip(lap * 0.42 + (streaks - 0.62) * 0.48, 0.0, 0.34)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    zinc = (0.74, 0.76, 0.79)
    warm = (0.58, 0.50, 0.43)
    for c in range(3):
        base_c = zinc[c] + (spangle - 0.5) * 0.07 + (rib - 0.5) * 0.11 - lap * 0.09 - (streaks - 0.5) * 0.05
        albedo[:, :, c] = base_c * (1.0 - patina) + warm[c] * patina
    height = 0.20 + rib * 0.68 - lap * 0.16 + spangle * 0.05
    rough = 0.42 + (spangle - 0.5) * 0.10 + patina * 0.25
    return to_rgb_u8(albedo), height_to_normal(height, 5.8), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_refinery_cladding(seed: int):
    """Commerce City Suncor / industrial refinery insulated aluminum-jacketing & bolted vessel seams."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    brush_raw = fbm_periodic(n, [(16, 0.4), (64, 0.35), (256, 0.25)], seed)
    brush = np.asarray(Image.fromarray(brush_raw[:, ::4], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    smudge = fbm_periodic(n, [(6, 0.55), (24, 0.45)], seed + 8)

    band_v = (y * 10.0) % 1.0
    band_seam = np.exp(-((np.minimum(band_v, 1.0 - band_v)) / 0.012) ** 2)
    panel_u = (x * 8.0) % 1.0
    panel_seam = np.exp(-((np.minimum(panel_u, 1.0 - panel_u)) / 0.009) ** 2)
    seam = np.clip(band_seam + panel_seam * 0.7, 0.0, 1.0)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    silver = (0.78, 0.80, 0.82)
    for c in range(3):
        albedo[:, :, c] = silver[c] + (brush - 0.5) * 0.07 - (smudge - 0.5) * 0.08 - seam * 0.16
    height = 0.62 + brush * 0.10 - seam * 0.34
    rough = np.clip(0.36 + (smudge - 0.5) * 0.16 + seam * 0.25, 0.22, 0.88)
    return to_rgb_u8(albedo), height_to_normal(height, 4.6), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_riveted_bridge_steel(seed: int, base_tint=(0.30, 0.33, 0.36)):
    """Weathered BNSF Front Range / South Platte riveted steel plate-girder & truss plates."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    grit = fbm_periodic(n, [(12, 0.45), (48, 0.30), (192, 0.25)], seed)
    patina = fbm_periodic(n, [(6, 0.55), (24, 0.45)], seed + 7)

    pu = (x * 4.0) % 1.0
    pv = (y * 4.0) % 1.0
    seam = np.exp(-((np.minimum(pu, 1.0 - pu)) / 0.008) ** 2) + np.exp(-((np.minimum(pv, 1.0 - pv)) / 0.008) ** 2)
    seam = np.clip(seam, 0.0, 1.0)

    rv_x = ((x * 48.0) % 1.0) - 0.5
    rv_y = ((y * 48.0) % 1.0) - 0.5
    near_edge = (np.minimum(pu, 1.0 - pu) < 0.07) | (np.minimum(pv, 1.0 - pv) < 0.07)
    rivets = np.where(near_edge, np.exp(-(rv_x * rv_x + rv_y * rv_y) / 0.045), 0.0)

    rust_mask = np.clip((patina - 0.48) * 1.85 + seam * 0.42, 0.0, 1.0)
    rust_col = (0.46, 0.25, 0.15)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = base_tint[c] + (grit - 0.5) * 0.09 - seam * 0.12 + rivets * 0.05
        albedo[:, :, c] = bc * (1.0 - rust_mask * 0.52) + rust_col[c] * (rust_mask * 0.52)
    height = 0.55 + grit * 0.14 - seam * 0.30 + rivets * 0.32
    rough = 0.62 + (grit - 0.5) * 0.14 + rust_mask * 0.28
    return to_rgb_u8(albedo), height_to_normal(height, 5.0), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_highway_concrete_deck(seed: int):
    """CDOT I-25 / I-76 grooved concrete overpass deck & expansion joints."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    agg = fbm_periodic(n, [(16, 0.40), (64, 0.35), (256, 0.25)], seed)
    wear = fbm_periodic(n, [(4, 0.55), (16, 0.45)], seed + 9)
    groove = 0.5 + 0.5 * np.sin(2.0 * math.pi * 96.0 * y)
    joint = np.exp(-(((y * 4.0) % 1.0) / 0.010) ** 2)
    tire_track = np.exp(-(((x - 0.32) / 0.11) ** 2)) + np.exp(-(((x - 0.68) / 0.11) ** 2))

    base = (0.64, 0.62, 0.59)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base[c] + (agg - 0.5) * 0.10 - (wear - 0.5) * 0.08 - tire_track * 0.07 - joint * 0.18
    height = 0.58 + agg * 0.18 + groove * 0.06 - joint * 0.35
    rough = np.clip(0.84 + (agg - 0.5) * 0.10 - tire_track * 0.06, 0.64, 0.96)
    return to_rgb_u8(albedo), height_to_normal(height, 4.4), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_ranch_timber(seed: int):
    """Front Range weathered red barn & stockyard planks."""
    n = SIZE
    x = np.arange(n, dtype=np.float32)[None, :] / n
    planks = 20
    plank_id = np.floor(x * planks).astype(np.int32) % planks
    plank_u = (x * planks) % 1.0
    rng = np.random.default_rng(seed)
    p_var = rng.random(planks, dtype=np.float32)[plank_id]

    grain_raw = fbm_periodic(n, [(16, 0.4), (64, 0.35), (256, 0.25)], seed + 3)
    grain = np.asarray(Image.fromarray(grain_raw[::4, :], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    weath = fbm_periodic(n, [(6, 0.5), (24, 0.3), (96, 0.2)], seed + 9)

    gap = (plank_u < 0.045) | (plank_u > 0.965)
    peel = np.clip((weath - 0.62) * 2.8, 0.0, 1.0)
    red_c = (0.49, 0.19, 0.15)
    bare_c = (0.48, 0.42, 0.35)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = red_c[c] + (p_var - 0.5) * 0.08 + (grain - 0.5) * 0.08
        col = bc * (1.0 - peel * 0.65) + bare_c[c] * (peel * 0.65)
        albedo[:, :, c] = np.where(gap, 0.12, col)
    height = np.where(gap, 0.10, 0.65 + grain * 0.22 + (p_var - 0.5) * 0.08)
    rough = np.where(gap, 0.96, 0.85 + (grain - 0.5) * 0.10)
    return to_rgb_u8(albedo), height_to_normal(height, 4.6), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_aggregate_surface(base_rgb: tuple[float, float, float], var: float, rough_base: float,
                           normal_str: float, seed: int, strata=False):
    """Multi-scale board-formed concrete, Lyons red sandstone, roof slate/gravel, or Front Range earth."""
    n = SIZE
    c1 = fbm_periodic(n, [(8, 0.45), (32, 0.35), (128, 0.20)], seed)
    c2 = fbm_periodic(n, [(64, 0.35), (256, 0.40), (512, 0.25)], seed + 11)
    if strata:
        y = np.arange(n, dtype=np.float32)[:, None] / n
        band = 0.5 + 0.5 * np.sin(2.0 * math.pi * 16.0 * y + c1 * 2.5)
        h = 0.45 * c1 + 0.35 * c2 + 0.20 * band
    else:
        h = 0.42 * c1 + 0.58 * c2
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] + (h - 0.5) * var + (c2 - 0.5) * (var * 0.45)
    rough = np.clip(rough_base + (0.5 - c2) * 0.14, 0.35, 0.98)
    return to_rgb_u8(albedo), height_to_normal(h, normal_str), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def encode_ktx2(img_u8: np.ndarray, out_ktx2: Path, srgb: bool, mode: str = "uastc", rdo_l: float = 2.4):
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = Path(tf.name)
    try:
        Image.fromarray(img_u8, mode="RGB").save(tmp_png)
        if mode == "etc1s":
            cmd = [
                TOKTX,
                "--t2",
                "--genmipmap",
                "--encode", "etc1s",
                "--clevel", "3",
                "--qlevel", "180",
                "--assign_oetf", "srgb" if srgb else "linear",
                str(out_ktx2),
                str(tmp_png),
            ]
        else:
            cmd = [
                TOKTX,
                "--t2",
                "--genmipmap",
                "--encode", "uastc",
                "--uastc_quality", "2",
                "--uastc_rdo_l", str(rdo_l),
                "--zcmp", "19",
                "--assign_oetf", "srgb" if srgb else "linear",
                str(out_ktx2),
                str(tmp_png),
            ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        tmp_png.unlink(missing_ok=True)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 12 authentic Denver Metro / Colorado Front Range 2048x2048 UASTC KTX2 PBR families
    # (36 maps -> ~39-43 MiB; combined with sculpted GLBs + denver-union/fort-morgan packs + line data
    # targets ~42-48 MiB / 120 MiB = ~35-40% of ASSET_CLASS_CAPS.legBytes!)
    families = [
        ("fr-lodo-brick", lambda: make_brick_family((0.50, 0.23, 0.18), (0.14, 0.08, 0.06), (0.70, 0.66, 0.60), seed=4101)),
        ("fr-beaux-limestone", lambda: make_ashlar_limestone(seed=4202)),
        ("fr-sandstone-red", lambda: make_aggregate_surface((0.68, 0.42, 0.30), 0.18, 0.84, 4.4, seed=4303, strata=True)),
        ("fr-bridge-steel", lambda: make_riveted_bridge_steel(seed=4404, base_tint=(0.30, 0.33, 0.36))),
        ("fr-bridge-concrete", lambda: make_aggregate_surface((0.68, 0.65, 0.59), 0.18, 0.88, 4.4, seed=4505, strata=True)),
        ("fr-highway-deck", lambda: make_highway_concrete_deck(seed=4606)),
        ("fr-refinery-steel", lambda: make_refinery_cladding(seed=4707)),
        ("fr-silo-concrete", lambda: make_slipform_concrete(seed=4808)),
        ("fr-corrugated-steel", lambda: make_corrugated_galvanized(seed=4909)),
        ("fr-ranch-timber", lambda: make_ranch_timber(seed=5010)),
        ("fr-roof-slate", lambda: make_aggregate_surface((0.35, 0.34, 0.33), 0.19, 0.88, 5.0, seed=5111)),
        ("fr-front-range-soil", lambda: make_aggregate_surface((0.63, 0.52, 0.41), 0.24, 0.94, 4.8, seed=5212)),
    ]

    def build_family(item):
        name, fn = item
        albedo, normal, rough = fn()
        p_alb = OUT_DIR / f"{name}_albedo.ktx2"
        p_nrm = OUT_DIR / f"{name}_normal.ktx2"
        p_rgh = OUT_DIR / f"{name}_roughness.ktx2"
        encode_ktx2(albedo, p_alb, srgb=True, mode="uastc", rdo_l=2.5)
        encode_ktx2(normal, p_nrm, srgb=False, mode="uastc", rdo_l=2.0)
        encode_ktx2(rough, p_rgh, srgb=False, mode="etc1s")
        fam_bytes = p_alb.stat().st_size + p_nrm.stat().st_size + p_rgh.stat().st_size
        print(
            f"[denver-union-ktx2] {name:20s}: "
            f"alb={p_alb.stat().st_size/1024:6.0f} KB | "
            f"nrm={p_nrm.stat().st_size/1024:6.0f} KB | "
            f"rgh={p_rgh.stat().st_size/1024:6.0f} KB | "
            f"sum={fam_bytes/1048576:5.2f} MiB",
            flush=True,
        )
        return fam_bytes

    with ThreadPoolExecutor(max_workers=2) as pool:
        total_bytes = sum(pool.map(build_family, families))
    print(f"\n[denver-union-ktx2] Total: {len(families)*3} KTX2 maps = {total_bytes/1048576:.2f} MiB")


if __name__ == "__main__":
    main()
