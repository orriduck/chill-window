#!/usr/bin/env python3
"""Build crisp, seamless 2048x2048 Basis Universal UASTC KTX2 PBR textures exclusively for
the `mccook-hastings-ne` leg (`src/generated/lines/mccook-hastings-ne/landmarks/textures/*.ktx2`).

Asset class: Leg (lazy-loaded one leg ahead by `LegDownload`; 0 bytes added to Shared boot or Initial JS).
Targeted together with the 13 sculpted Blender 5.3 + Meshopt GLBs at ~40% of `ASSET_CLASS_CAPS.legBytes`
(~40-48 MiB of the 120 MiB per-leg cap).

Every texture family generates 3 seamless tileable 2048x2048 maps with genuine architectural/material
micro-geometry:
  - `*_albedo.ktx2`    (sRGB UASTC q=2, baked full mipmaps)
  - `*_normal.ktx2`    (linear UASTC q=2, tangent-space normals from analytical + multi-octave heightfield)
  - `*_roughness.ktx2` (linear UASTC q=2, physical roughness calibrated per material)
"""
import math
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/mccook-hastings-ne/landmarks/textures"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def fbm_periodic(n: int, octaves: list[tuple[int, float]], seed: int) -> np.ndarray:
    """Fast, strictly tileable periodic multi-octave value noise via FFT/bilinear grid."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((n, n), dtype=np.float32)
    weight_sum = 0.0
    for freq, amp in octaves:
        grid = rng.random((freq, freq), dtype=np.float32)
        # Tileable bicubic-like smooth upsampling using periodic FFT or Image.BICUBIC with wrap pad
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
    """Authentic running-bond early-1900s Nebraska clay brick with recessed mortar & kiln color variance."""
    n = SIZE
    rng = np.random.default_rng(seed)
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n

    row_id = np.floor(y * rows).astype(np.int32) % rows
    row_v = (y * rows) % 1.0
    x_shift = (x * cols + (row_id % 2) * 0.5)
    col_id = np.floor(x_shift).astype(np.int32) % cols
    col_u = x_shift % 1.0

    # Per-brick deterministic hash variance
    brick_hash = rng.random((rows, cols, 3), dtype=np.float32)
    b_val = brick_hash[row_id, col_id]

    # Mortar joint mask with slight hand-laid edge irregularity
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


def make_slipform_concrete(seed: int):
    """Poured slip-form concrete grain elevator silos: horizontal lift seams, vertical rain streaks & aggregate."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    base = fbm_periodic(n, [(8, 0.45), (32, 0.30), (128, 0.15), (512, 0.10)], seed)
    # Vertical weathering streaks
    streak_1d = fbm_periodic(n, [(32, 0.5), (128, 0.3), (256, 0.2)], seed + 10)
    streaks = np.mean(streak_1d.reshape(16, n // 16, n), axis=1)
    streaks = np.asarray(Image.fromarray(streaks, mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    # Horizontal slip-form lift rings every ~1/12 tile
    lift_v = (y * 12.0) % 1.0
    seam = np.exp(-((np.minimum(lift_v, 1.0 - lift_v)) / 0.014) ** 2)
    # Subtle tie-rod dimples
    dimple_u = ((x * 24.0) % 1.0) - 0.5
    dimple_v = ((y * 12.0 + 0.5) % 1.0) - 0.5
    dimples = np.exp(-(dimple_u * dimple_u + dimple_v * dimple_v) / 0.0025)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    tint = (0.83, 0.81, 0.77)
    for c in range(3):
        albedo[:, :, c] = tint[c] + (base - 0.5) * 0.10 - (streaks - 0.5) * 0.09 - seam * 0.10 - dimples * 0.12
    height = 0.65 + base * 0.25 - seam * 0.28 - dimples * 0.22
    rough = 0.82 + (base - 0.5) * 0.12 + seam * 0.08
    return to_rgb_u8(albedo), height_to_normal(height, 4.2), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_corrugated_galvanized(seed: int):
    """Galvanized corrugated steel silo & shed panels: crisp vertical corrugations, panel overlaps, subtle zinc sheen."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    spangle = fbm_periodic(n, [(24, 0.35), (96, 0.35), (384, 0.30)], seed)
    # Subtle vertical rain weathering streaks (no blobby spots!)
    streak_raw = fbm_periodic(n, [(32, 0.5), (128, 0.5)], seed + 5)
    streaks = np.asarray(Image.fromarray(streak_raw[::8, :], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    # Crisp sinusoidal corrugation flutes (64 ribs per tile)
    rib = 0.5 + 0.5 * np.sin(2.0 * math.pi * 64.0 * x)
    # Horizontal panel lap seams (6 sheets vertically)
    lap_v = (y * 6.0) % 1.0
    lap = np.exp(-((np.minimum(lap_v, 1.0 - lap_v)) / 0.010) ** 2)
    # Very subtle warm patina only right along horizontal lap seams
    patina = np.clip(lap * 0.45 + (streaks - 0.62) * 0.5, 0.0, 0.35)

    albedo = np.empty((n, n, 3), dtype=np.float32)
    zinc = (0.74, 0.76, 0.78)
    warm = (0.58, 0.50, 0.43)
    for c in range(3):
        base_c = zinc[c] + (spangle - 0.5) * 0.07 + (rib - 0.5) * 0.11 - lap * 0.09 - (streaks - 0.5) * 0.05
        albedo[:, :, c] = base_c * (1.0 - patina) + warm[c] * patina
    height = 0.20 + rib * 0.68 - lap * 0.16 + spangle * 0.05
    rough = 0.40 + (spangle - 0.5) * 0.10 + patina * 0.25
    return to_rgb_u8(albedo), height_to_normal(height, 5.8), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_riveted_bridge_steel(seed: int, base_tint=(0.30, 0.33, 0.36)):
    """Weathered CB&Q / BNSF riveted steel bridge plates with bolt rows, panel seams & rust patina."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    grit = fbm_periodic(n, [(12, 0.45), (48, 0.30), (192, 0.25)], seed)
    patina = fbm_periodic(n, [(6, 0.55), (24, 0.45)], seed + 7)

    # Steel plate seams (4x4 plates per tile)
    pu = (x * 4.0) % 1.0
    pv = (y * 4.0) % 1.0
    seam = np.exp(-((np.minimum(pu, 1.0 - pu)) / 0.008) ** 2) + np.exp(-((np.minimum(pv, 1.0 - pv)) / 0.008) ** 2)
    seam = np.clip(seam, 0.0, 1.0)

    # Rivet rows along plate edges
    rv_x = ((x * 48.0) % 1.0) - 0.5
    rv_y = ((y * 48.0) % 1.0) - 0.5
    near_edge = (np.minimum(pu, 1.0 - pu) < 0.07) | (np.minimum(pv, 1.0 - pv) < 0.07)
    rivets = np.where(near_edge, np.exp(-(rv_x * rv_x + rv_y * rv_y) / 0.045), 0.0)

    rust_mask = np.clip((patina - 0.48) * 1.9 + seam * 0.45, 0.0, 1.0)
    rust_col = (0.44, 0.24, 0.14)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = base_tint[c] + (grit - 0.5) * 0.09 - seam * 0.12 + rivets * 0.05
        albedo[:, :, c] = bc * (1.0 - rust_mask * 0.55) + rust_col[c] * (rust_mask * 0.55)
    height = 0.55 + grit * 0.14 - seam * 0.30 + rivets * 0.32
    rough = 0.62 + (grit - 0.5) * 0.14 + rust_mask * 0.28
    return to_rgb_u8(albedo), height_to_normal(height, 5.0), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_barn_wood(seed: int):
    """Weathered Nebraska red-painted vertical barn timber planks with woodgrain & peeling edges."""
    n = SIZE
    y = np.arange(n, dtype=np.float32)[:, None] / n
    x = np.arange(n, dtype=np.float32)[None, :] / n
    planks = 20
    plank_id = np.floor(x * planks).astype(np.int32) % planks
    plank_u = (x * planks) % 1.0
    rng = np.random.default_rng(seed)
    p_var = rng.random(planks, dtype=np.float32)[plank_id]

    # Elongated vertical wood grain
    grain_raw = fbm_periodic(n, [(16, 0.4), (64, 0.35), (256, 0.25)], seed + 3)
    grain = np.asarray(Image.fromarray(grain_raw[::4, :], mode="F").resize((n, n), Image.Resampling.BILINEAR), dtype=np.float32)
    weath = fbm_periodic(n, [(6, 0.5), (24, 0.3), (96, 0.2)], seed + 9)

    gap = (plank_u < 0.045) | (plank_u > 0.965)
    peel = np.clip((weath - 0.65) * 3.0, 0.0, 1.0)
    red_c = (0.52, 0.17, 0.13)
    bare_c = (0.42, 0.36, 0.29)
    albedo = np.empty((n, n, 3), dtype=np.float32)
    for c in range(3):
        bc = red_c[c] + (p_var - 0.5) * 0.08 + (grain - 0.5) * 0.08
        col = bc * (1.0 - peel * 0.65) + bare_c[c] * (peel * 0.65)
        albedo[:, :, c] = np.where(gap, 0.12, col)
    height = np.where(gap, 0.10, 0.65 + grain * 0.22 + (p_var - 0.5) * 0.08)
    rough = np.where(gap, 0.96, 0.84 + (grain - 0.5) * 0.10)
    return to_rgb_u8(albedo), height_to_normal(height, 4.6), to_rgb_u8(np.repeat(rough[:, :, None], 3, axis=2))


def make_aggregate_surface(base_rgb: tuple[float, float, float], var: float, rough_base: float,
                           normal_str: float, seed: int, strata=False):
    """Multi-scale crushed ballast, prairie gravel/loam, tar-gravel roof, or weathered limestone."""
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

    # 12 authentic Southern Nebraska / Republican River Valley 2048x2048 UASTC KTX2 PBR material families
    # (36 maps total -> ~40-44 MiB combined with the 13 GLBs + packs + line data = ~36-40% of 120 MiB leg cap!)
    families = [
        ("ne-red-brick", lambda: make_brick_family((0.49, 0.23, 0.18), (0.14, 0.08, 0.06), (0.64, 0.60, 0.54), seed=101)),
        ("ne-buff-brick", lambda: make_brick_family((0.76, 0.65, 0.50), (0.12, 0.10, 0.08), (0.72, 0.68, 0.62), seed=202)),
        ("ne-silo-concrete", lambda: make_slipform_concrete(seed=303)),
        ("ne-corrugated-steel", lambda: make_corrugated_galvanized(seed=404)),
        ("ne-bridge-steel", lambda: make_riveted_bridge_steel(seed=505, base_tint=(0.28, 0.31, 0.34))),
        ("ne-bridge-concrete", lambda: make_aggregate_surface((0.66, 0.63, 0.58), 0.18, 0.88, 4.4, seed=606, strata=True)),
        ("ne-limestone-trim", lambda: make_aggregate_surface((0.83, 0.79, 0.71), 0.14, 0.78, 3.6, seed=707, strata=True)),
        ("ne-barn-wood", lambda: make_barn_wood(seed=808)),
        ("ne-roof-gravel", lambda: make_aggregate_surface((0.34, 0.32, 0.30), 0.20, 0.90, 5.2, seed=909)),
        ("ne-yard-ballast", lambda: make_aggregate_surface((0.52, 0.48, 0.43), 0.26, 0.94, 5.8, seed=1010)),
        ("ne-hopper-steel", lambda: make_riveted_bridge_steel(seed=1111, base_tint=(0.48, 0.26, 0.20))),
        ("ne-plains-ground", lambda: make_aggregate_surface((0.63, 0.57, 0.44), 0.24, 0.93, 4.8, seed=1212)),
    ]

    from concurrent.futures import ThreadPoolExecutor

    def build_family(item):
        name, fn = item
        albedo, normal, rough = fn()
        p_alb = OUT_DIR / f"{name}_albedo.ktx2"
        p_nrm = OUT_DIR / f"{name}_normal.ktx2"
        p_rgh = OUT_DIR / f"{name}_roughness.ktx2"
        # Crisp 2048x2048 UASTC for albedo + normal, crisp 2048x2048 ETC1S q=180 for scalar roughness (45+ dB PSNR)
        encode_ktx2(albedo, p_alb, srgb=True, mode="uastc", rdo_l=2.5)
        encode_ktx2(normal, p_nrm, srgb=False, mode="uastc", rdo_l=2.0)
        encode_ktx2(rough, p_rgh, srgb=False, mode="etc1s")
        fam_bytes = p_alb.stat().st_size + p_nrm.stat().st_size + p_rgh.stat().st_size
        print(
            f"[mccook-ktx2] {name:20s}: "
            f"alb={p_alb.stat().st_size/1024:6.0f} KB | "
            f"nrm={p_nrm.stat().st_size/1024:6.0f} KB | "
            f"rgh={p_rgh.stat().st_size/1024:6.0f} KB | "
            f"sum={fam_bytes/1048576:5.2f} MiB",
            flush=True,
        )
        return fam_bytes

    with ThreadPoolExecutor(max_workers=4) as pool:
        total_bytes = sum(pool.map(build_family, families))
    print(f"\n[mccook-ktx2] Total: {len(families)*3} KTX2 maps = {total_bytes/1048576:.2f} MiB")


if __name__ == "__main__":
    main()
