#!/usr/bin/env python3
"""Build crisp, seamless 2048x2048 Basis Universal UASTC KTX2 PBR textures exclusively for
the `fort-morgan-mccook` leg (`src/generated/lines/fort-morgan-mccook/landmarks/textures/*.ktx2`).

Asset class: Leg (lazy-loaded one leg ahead by `LegDownload`; 0 bytes added to Shared boot or Initial JS).
Targeted together with the sculpted Blender 5.3 + Meshopt GLBs at ~40% of `ASSET_CLASS_CAPS.legBytes`
(~40-48 MiB of the 120 MiB per-leg cap).

Every texture family generates 3 seamless tileable 2048x2048 maps with genuine architectural/material
micro-geometry:
  - `*_albedo.ktx2`    (sRGB UASTC q=2, baked full mipmaps)
  - `*_normal.ktx2`    (linear UASTC q=2, tangent-space normals from analytical + multi-octave heightfield)
  - `*_roughness.ktx2` (linear ETC1S q=180 / UASTC, physical roughness calibrated per material)
"""
import math
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/fort-morgan-mccook/landmarks/textures"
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
    """Running-bond Colorado/High Plains kiln-fired clay brick with recessed lime mortar."""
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
    m_v = 0.085 + (wobble - 0.5) * 0.025
    m_u = 0.032 + (wobble - 0.5) * 0.012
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
        mortar_col[:, :, c] = mortar_rgb[c] + (fine - 0.5) * 0.09

    albedo = np.where(is_mortar[:, :, None], mortar_col, brick_col)
    height = np.where(is_mortar, 0.22 + fine * 0.12, 0.72 + fine * 0.22 + (b_val[:, :, 0] - 0.5) * 0.08)
    rough = np.where(is_mortar, 0.92 + (fine - 0.5) * 0.06, 0.80 + (fine - 0.5) * 0.12)
    return to_rgb_u8(albedo), height_to_normal(height, 4.8), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_pebbledash_stucco(seed: int):
    """1920s Eastern Colorado CB&Q roughcast warm grey-tan pebble-dash stucco."""
    n = SIZE
    macro = fbm_periodic(n, [(6, 0.45), (24, 0.35), (96, 0.20)], seed)
    pebble = fbm_periodic(n, [(128, 0.30), (256, 0.35), (512, 0.35)], seed + 7)
    h = 0.30 * macro + 0.70 * pebble
    base = (0.58, 0.55, 0.48)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base[c] + (macro - 0.5) * 0.11 + (pebble - 0.5) * 0.14
    rough = np.clip(0.89 + (0.5 - pebble) * 0.10, 0.72, 0.98)
    return to_rgb_u8(albedo), height_to_normal(h, 5.4), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_clay_tile_roof(seed: int):
    """Terracotta ribbed interlocking clay roof tiles (1923 CB&Q Fort Morgan depot & plains civic roofs)."""
    n = SIZE
    rng = np.random.default_rng(seed)
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n

    cols, rows = 32, 24
    row_id = np.floor(y * rows).astype(np.int32) % rows
    row_v = (y * rows) % 1.0
    col_id = np.floor(x * cols).astype(np.int32) % cols
    col_u = (x * cols) % 1.0

    tile_var = rng.random((rows, cols, 3), dtype=np.float32)[row_id, col_id]
    fine = fbm_periodic(n, [(24, 0.4), (96, 0.35), (384, 0.25)], seed + 4)

    # Interlocking horizontal course lap + subtle vertical pan/rib profile
    rib = 0.5 + 0.5 * np.cos(2.0 * math.pi * col_u)
    lap_shadow = np.exp(-((row_v) / 0.09) ** 2)
    seam_x = np.exp(-((np.minimum(col_u, 1.0 - col_u)) / 0.05) ** 2)

    base = (0.55, 0.28, 0.23)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = (
            base[c]
            + (tile_var[:, :, c] - 0.5) * 0.10
            + (fine - 0.5) * 0.08
            - lap_shadow * 0.14
            - seam_x * 0.06
        )
    height = 0.30 + 0.45 * row_v + 0.20 * rib - seam_x * 0.18 + fine * 0.08
    rough = np.clip(0.76 + (fine - 0.5) * 0.12 + lap_shadow * 0.10, 0.55, 0.96)
    return to_rgb_u8(albedo), height_to_normal(height, 5.2), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_slipform_concrete(seed: int):
    """Poured slip-form concrete grain elevator silos: horizontal lift seams, vertical rain streaks & aggregate."""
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
    tint = (0.85, 0.82, 0.77)
    for c in range(3):
        albedo[:, :, c] = tint[c] + (base - 0.5) * 0.10 - (streaks - 0.5) * 0.09 - seam * 0.10 - dimples * 0.12
    height = 0.65 + base * 0.25 - seam * 0.28 - dimples * 0.22
    rough = 0.82 + (base - 0.5) * 0.12 + seam * 0.08
    return to_rgb_u8(albedo), height_to_normal(height, 4.2), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_corrugated_galvanized(seed: int):
    """Galvanized corrugated steel silo, feedlot & sugar-warehouse panels."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    spangle = fbm_periodic(n, [(24, 0.35), (96, 0.35), (384, 0.30)], seed)
    streak_raw = fbm_periodic(n, [(32, 0.5), (128, 0.5)], seed + 5)
    streaks = np.asarray(Image.fromarray(streak_raw[::8, :], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    rib = 0.5 + 0.5 * np.sin(2.0 * math.pi * 64.0 * x)
    lap_v = (y * 6.0) % 1.0
    lap = np.exp(-((np.minimum(lap_v, 1.0 - lap_v)) / 0.010) ** 2)
    patina = np.clip(lap * 0.45 + (streaks - 0.62) * 0.5, 0.0, 0.35)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    zinc = (0.75, 0.77, 0.79)
    warm = (0.60, 0.52, 0.44)
    for c in range(3):
        base_c = zinc[c] + (spangle - 0.5) * 0.07 + (rib - 0.5) * 0.11 - lap * 0.09 - (streaks - 0.5) * 0.05
        albedo[:, :, c] = base_c * (1.0 - patina) + warm[c] * patina
    height = 0.20 + rib * 0.68 - lap * 0.16 + spangle * 0.05
    rough = 0.42 + (spangle - 0.5) * 0.10 + patina * 0.25
    return to_rgb_u8(albedo), height_to_normal(height, 5.8), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_riveted_bridge_steel(seed: int, base_tint=(0.30, 0.33, 0.36)):
    """Weathered BNSF Brush Subdivision riveted steel plate-girder & truss plates."""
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

    rust_mask = np.clip((patina - 0.48) * 1.9 + seam * 0.45, 0.0, 1.0)
    rust_col = (0.46, 0.25, 0.15)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = base_tint[c] + (grit - 0.5) * 0.09 - seam * 0.12 + rivets * 0.05
        albedo[:, :, c] = bc * (1.0 - rust_mask * 0.55) + rust_col[c] * (rust_mask * 0.55)
    height = 0.55 + grit * 0.14 - seam * 0.30 + rivets * 0.32
    rough = 0.62 + (grit - 0.5) * 0.14 + rust_mask * 0.28
    return to_rgb_u8(albedo), height_to_normal(height, 5.0), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_ranch_timber(seed: int):
    """High Plains weathered red & sun-silvered ranch barn / stockyard planks."""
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
    red_c = (0.50, 0.19, 0.14)
    bare_c = (0.48, 0.42, 0.34)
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
    """Multi-scale crushed ballast, High Plains sandy loam, tar-gravel roof, or Lyons sandstone."""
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

    # 13 authentic Eastern Colorado / High Plains -> SW Nebraska 2048x2048 UASTC KTX2 PBR families
    # (39 maps -> ~42-46 MiB combined with sculpted GLBs + packs + line data = ~37-40% of 120 MiB leg cap!)
    families = [
        ("hp-colorado-brick", lambda: make_brick_family((0.52, 0.25, 0.19), (0.14, 0.08, 0.06), (0.68, 0.64, 0.58), seed=2101)),
        ("hp-plains-stucco", lambda: make_pebbledash_stucco(seed=2202)),
        ("hp-clay-tile-roof", lambda: make_clay_tile_roof(seed=2303)),
        ("hp-silo-concrete", lambda: make_slipform_concrete(seed=2404)),
        ("hp-corrugated-steel", lambda: make_corrugated_galvanized(seed=2505)),
        ("hp-bridge-steel", lambda: make_riveted_bridge_steel(seed=2606, base_tint=(0.31, 0.33, 0.35))),
        ("hp-bridge-concrete", lambda: make_aggregate_surface((0.68, 0.64, 0.58), 0.18, 0.88, 4.4, seed=2707, strata=True)),
        ("hp-sandstone-trim", lambda: make_aggregate_surface((0.84, 0.78, 0.68), 0.15, 0.79, 3.8, seed=2808, strata=True)),
        ("hp-ranch-timber", lambda: make_ranch_timber(seed=2909)),
        ("hp-roof-gravel", lambda: make_aggregate_surface((0.36, 0.33, 0.30), 0.20, 0.90, 5.2, seed=3010)),
        ("hp-yard-ballast", lambda: make_aggregate_surface((0.54, 0.49, 0.44), 0.26, 0.94, 5.8, seed=3111)),
        ("hp-hopper-steel", lambda: make_riveted_bridge_steel(seed=3212, base_tint=(0.50, 0.27, 0.20))),
        ("hp-high-plains-soil", lambda: make_aggregate_surface((0.66, 0.58, 0.45), 0.24, 0.94, 4.8, seed=3313)),
    ]

    from concurrent.futures import ThreadPoolExecutor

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
            f"[fort-morgan-ktx2] {name:20s}: "
            f"alb={p_alb.stat().st_size/1024:6.0f} KB | "
            f"nrm={p_nrm.stat().st_size/1024:6.0f} KB | "
            f"rgh={p_rgh.stat().st_size/1024:6.0f} KB | "
            f"sum={fam_bytes/1048576:5.2f} MiB",
            flush=True,
        )
        return fam_bytes

    with ThreadPoolExecutor(max_workers=2) as pool:
        total_bytes = sum(pool.map(build_family, families))
    print(f"\n[fort-morgan-ktx2] Total: {len(families)*3} KTX2 maps = {total_bytes/1048576:.2f} MiB")


if __name__ == "__main__":
    main()
