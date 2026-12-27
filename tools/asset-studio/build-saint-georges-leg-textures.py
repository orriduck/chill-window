# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 Maine-Quebec border & Beauce / Chaudiere Valley PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal UASTC KTX2 maps
for the `jackman-me-saint-georges-qc` leg landmarks (`src/generated/lines/jackman-me-saint-georges-qc/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Eight authentic Maine-Quebec / Beauce material families (24 KTX2 maps, ~42-46 MiB):
  1. quebec_greystone_ashlar  -- Laurentian/Beauce dressed gray-blue limestone & granite ashlar with light snow dust
  2. chaudiere_riveted_steel  -- heavy riveted dark slate-charcoal bridge steel plates, gussets & winter patina
  3. beauce_cedar_clapboard   -- weathered Quebec/Maine white-cedar horizontal clapboard & frost-bleached timber
  4. quebec_red_kiln_brick    -- historic Beauce/Quebec clay kiln brick with pale lime mortar & frost efflorescence
  5. standing_seam_tin_roof   -- traditional Quebec tole a baguettes standing-seam metal roof with ribs & frost dust
  6. snow_dusted_spruce_logs  -- stacked boreal spruce & balsam fir pulpwood logs with end-grain rings & snow crevices
  7. border_granite_outcrop   -- glaciated Boundary Mountains granite cliff strata with quartz veins, lichen & snow dust
  8. customs_concrete_panel   -- brushed architectural precast concrete panels & salt-weathered customs plinths
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/jackman-me-saint-georges-qc/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(size: int, seed: int, octaves=(4, 8, 16, 32, 64, 128, 256), weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03)) -> np.ndarray:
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


def height_to_normal(h: np.ndarray, strength: float = 3.4) -> np.ndarray:
    """Convert tileable float heightfield [0, 1] to uint8 tangent-space normal map (RGB)."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    nx = -dx
    ny = -dy
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([(nx * inv * 0.5 + 0.5), (ny * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name: str, albedo: np.ndarray, normal: np.ndarray, rough: np.ndarray, tmp: Path):
    """Save temporary PNGs and encode with UASTC + Zstd KTX2."""
    specs = [
        (f"{name}_albedo", albedo, "srgb", "1.35"),
        (f"{name}_normal", normal, "linear", "1.55"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.75"),
    ]
    for stem, arr, oetf, rdo in specs:
        png = tmp / f"{stem}.png"
        out = OUT_DIR / f"{stem}.ktx2"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [
                TOKTX,
                "--t2",
                "--genmipmap",
                "--encode", "uastc",
                "--uastc_quality", "2",
                "--uastc_rdo_l", rdo,
                "--zcmp", "19",
                "--assign_oetf", oetf,
                str(out),
                str(png),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        kb = out.stat().st_size / 1024.0
        print(f"  [ktx2] {out.name:<40s} {kb:7.1f} KB ({kb/1024:.2f} MiB)")


def gen_quebec_greystone_ashlar(size: int):
    """Dressed Laurentian/Beauce gray-blue limestone & granite ashlar courses with mortar & frost dust."""
    n1 = tileable_fbm(size, 1101)
    n2 = tileable_fbm(size, 1102, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 12, 6
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    fx_off = ((row_id % 2) * 0.5 + (row_id * 0.19)) % 1.0
    cx = (x * cols + fx_off) % cols
    col_id = np.floor(cx).astype(np.int32)
    fy = ry - np.floor(ry)
    fx = cx - np.floor(cx)

    jy = np.minimum(fy, 1.0 - fy)
    jx = np.minimum(fx, 1.0 - fx)
    mortar = np.clip(np.minimum(jy / 0.055, jx / 0.032), 0.0, 1.0)
    block_var = ((row_id * 37 + col_id * 83) % 23) / 23.0
    chisel = 0.5 + 0.5 * np.sin((x * 160.0 + n2 * 6.0) * np.pi)

    h = mortar * (0.58 + 0.24 * n2 + 0.12 * n1 + 0.06 * chisel) + (1.0 - mortar) * (0.14 + 0.08 * n2)
    # Cool Quebec greystone (St-Marc / Beauce limestone) with subtle frost dusting along top course ledges
    snow_ledge = np.clip((0.12 - fy) / 0.12, 0.0, 1.0) * np.clip((n1 - 0.44) * 2.5, 0.0, 1.0) * mortar
    base = 0.42 + 0.15 * block_var + 0.11 * n2 - 0.06 * (1.0 - n1)
    r = (base * 0.96) * mortar + 0.34 * (1.0 - mortar)
    g = (base * 0.98) * mortar + 0.35 * (1.0 - mortar)
    b = (base * 1.04) * mortar + 0.37 * (1.0 - mortar)
    r = r * (1.0 - 0.55 * snow_ledge) + 0.84 * (0.55 * snow_ledge)
    g = g * (1.0 - 0.55 * snow_ledge) + 0.87 * (0.55 * snow_ledge)
    b = b * (1.0 - 0.55 * snow_ledge) + 0.91 * (0.55 * snow_ledge)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.8)
    rough = np.clip((0.82 + 0.12 * n2 - 0.08 * block_var + 0.06 * (1.0 - mortar)) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_chaudiere_riveted_steel(size: int):
    """Heavy riveted dark slate-charcoal railway bridge steel plates, gussets, bolts & rust patina."""
    n1 = tileable_fbm(size, 1201)
    n2 = tileable_fbm(size, 1202, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    px = (x * 4.0) % 1.0
    py = (y * 4.0) % 1.0
    seam = np.clip(np.minimum(np.minimum(px, 1.0 - px), np.minimum(py, 1.0 - py)) / 0.022, 0.0, 1.0)

    # Rivet bands along plate edges
    rx = ((x * 32.0) % 1.0) - 0.5
    ry = ((y * 32.0) % 1.0) - 0.5
    on_band = ((px < 0.09) | (px > 0.91) | (py < 0.09) | (py > 0.91)).astype(np.float32)
    rivet = np.clip(1.0 - np.sqrt(rx * rx + ry * ry) / 0.24, 0.0, 1.0) * on_band

    h = 0.45 * seam + 0.38 * rivet + 0.17 * n2
    oxide = np.clip((n1 - 0.56) * 2.8, 0.0, 1.0)
    frost = np.clip((n2 - 0.72) * 3.0, 0.0, 1.0) * (1.0 - oxide)
    r = 0.21 + 0.08 * n2 + 0.22 * oxide + 0.14 * frost
    g = 0.24 + 0.08 * n2 + 0.08 * oxide + 0.16 * frost
    b = 0.27 + 0.09 * n2 + 0.02 * oxide + 0.19 * frost
    r *= (0.78 + 0.22 * seam)
    g *= (0.78 + 0.22 * seam)
    b *= (0.78 + 0.22 * seam)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.2)
    rough = np.clip((0.52 + 0.22 * oxide + 0.16 * n2 - 0.10 * rivet) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_beauce_cedar_clapboard(size: int):
    """Weathered Maine-Quebec white-cedar horizontal clapboard siding with frost-bleached wood grain."""
    n1 = tileable_fbm(size, 1301)
    n2 = tileable_fbm(size, 1302, octaves=(8, 16, 32, 64, 128, 256), weights=(0.18, 0.20, 0.20, 0.18, 0.14, 0.10))
    grain = tileable_fbm(size, 1303, octaves=(4, 8, 32, 128, 256), weights=(0.15, 0.15, 0.25, 0.25, 0.20))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    boards = 20
    by = y * boards
    b_id = np.floor(by).astype(np.int32)
    fy = by - np.floor(by)
    shadow_lip = np.clip(fy / 0.11, 0.0, 1.0)
    board_var = ((b_id * 43 + 7) % 19) / 19.0
    streak = 0.5 + 0.5 * np.sin((y * 140.0 + grain * 12.0 + x * 4.0) * np.pi)

    h = (0.28 + 0.54 * fy + 0.12 * streak + 0.06 * n2) * (0.45 + 0.55 * shadow_lip)
    # Warm honey-gray weathered Quebec cedar with frost silvering
    silver = np.clip((n1 - 0.52) * 2.1, 0.0, 1.0)
    tone = (0.76 + 0.24 * shadow_lip) * (0.86 + 0.18 * board_var)
    r = (0.46 + 0.09 * streak - 0.06 * silver) * tone + 0.10 * silver
    g = (0.38 + 0.07 * streak - 0.02 * silver) * tone + 0.11 * silver
    b = (0.29 + 0.05 * streak + 0.03 * silver) * tone + 0.13 * silver

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.0)
    rough = np.clip((0.80 + 0.12 * n2 - 0.08 * streak) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_quebec_red_kiln_brick(size: int):
    """Historic Quebec/Beauce clay kiln brick with pale lime mortar and light frost efflorescence."""
    n1 = tileable_fbm(size, 1401)
    n2 = tileable_fbm(size, 1402, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 28, 12
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    cx = (x * cols + (row_id % 2) * 0.5) % cols
    col_id = np.floor(cx).astype(np.int32)
    fy = ry - np.floor(ry)
    fx = cx - np.floor(cx)

    jy = np.minimum(fy, 1.0 - fy)
    jx = np.minimum(fx, 1.0 - fx)
    mortar = np.clip(np.minimum(jy / 0.085, jx / 0.042), 0.0, 1.0)
    brick_var = ((row_id * 61 + col_id * 109) % 31) / 31.0

    h = mortar * (0.58 + 0.24 * n2 + 0.12 * n1 + 0.06 * brick_var) + (1.0 - mortar) * (0.14 + 0.08 * n2)
    efflor = np.clip((n1 - 0.68) * 3.0, 0.0, 1.0) * mortar
    br_r = 0.45 + 0.15 * brick_var + 0.09 * n1 - 0.05 * n2
    br_g = 0.21 + 0.07 * brick_var + 0.05 * n1 - 0.03 * n2
    br_b = 0.17 + 0.05 * brick_var + 0.04 * n1 - 0.03 * n2
    r = (br_r * (1.0 - 0.35 * efflor) + 0.72 * 0.35 * efflor) * mortar + (0.64 + 0.08 * n2) * (1.0 - mortar)
    g = (br_g * (1.0 - 0.35 * efflor) + 0.72 * 0.35 * efflor) * mortar + (0.62 + 0.08 * n2) * (1.0 - mortar)
    b = (br_b * (1.0 - 0.35 * efflor) + 0.74 * 0.35 * efflor) * mortar + (0.59 + 0.07 * n2) * (1.0 - mortar)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.8)
    rough = np.clip((0.84 + 0.10 * n2 + 0.06 * (1.0 - mortar)) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_standing_seam_tin_roof(size: int):
    """Traditional Quebec tole a baguettes standing-seam metal roof with snow-dusted seam ribs."""
    n1 = tileable_fbm(size, 1501)
    n2 = tileable_fbm(size, 1502, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    panels = 16
    px = (x * panels) % 1.0
    p_id = np.floor(x * panels).astype(np.int32)
    rib = np.clip(1.0 - np.minimum(px, 1.0 - px) / 0.065, 0.0, 1.0)
    cross_lap = np.clip(((y * 6.0) % 1.0) / 0.04, 0.0, 1.0)
    p_var = ((p_id * 29 + 11) % 13) / 13.0

    h = 0.25 + 0.58 * rib + 0.10 * n2 + 0.07 * cross_lap
    # Classic Quebec heritage galvanized forest-slate tin with subtle frost dusting near ribs
    snow = np.clip((n1 - 0.56) * 2.5, 0.0, 1.0) * (0.45 + 0.55 * rib)
    tone = 0.88 + 0.16 * p_var
    r = (0.24 + 0.08 * n2) * tone * (1.0 - 0.55 * snow) + 0.85 * (0.55 * snow)
    g = (0.31 + 0.08 * n2) * tone * (1.0 - 0.55 * snow) + 0.88 * (0.55 * snow)
    b = (0.30 + 0.08 * n2) * tone * (1.0 - 0.55 * snow) + 0.91 * (0.55 * snow)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.6)
    rough = np.clip((0.46 + 0.22 * n2 + 0.28 * snow - 0.08 * rib) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_snow_dusted_spruce_logs(size: int):
    """Stacked Maine-Quebec boreal spruce & fir pulpwood logs with end-grain rings & snow crevices."""
    n1 = tileable_fbm(size, 1601)
    n2 = tileable_fbm(size, 1602, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows, cols = 10, 10
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    cx = (x * cols + (row_id % 2) * 0.5) % cols
    col_id = np.floor(cx).astype(np.int32)
    fy = (ry - np.floor(ry)) - 0.5
    fx = (cx - np.floor(cx)) - 0.5

    dist = np.sqrt(fx * fx + fy * fy)
    in_log = np.clip((0.46 - dist) / 0.05, 0.0, 1.0)
    bark_ring = np.clip((0.47 - dist) / 0.06, 0.0, 1.0) * (1.0 - np.clip((0.39 - dist) / 0.04, 0.0, 1.0))
    rings = 0.5 + 0.5 * np.sin((dist * 46.0 + n2 * 4.5) * np.pi)
    log_var = ((row_id * 53 + col_id * 97) % 23) / 23.0

    # Snow tucked into the upper interstitial crevices between stacked logs
    crev = 1.0 - np.clip((0.48 - dist) / 0.05, 0.0, 1.0)
    snow_crev = crev * np.clip((n1 - 0.34) * 2.4, 0.0, 1.0)

    h = in_log * (0.58 + 0.18 * rings + 0.14 * n2) + bark_ring * 0.25 + snow_crev * 0.35
    wood_r = (0.58 + 0.14 * rings + 0.10 * log_var) * (1.0 - bark_ring) + 0.24 * bark_ring
    wood_g = (0.43 + 0.11 * rings + 0.08 * log_var) * (1.0 - bark_ring) + 0.18 * bark_ring
    wood_b = (0.28 + 0.07 * rings + 0.05 * log_var) * (1.0 - bark_ring) + 0.14 * bark_ring

    r = wood_r * in_log + 0.10 * (1.0 - in_log) * (1.0 - snow_crev) + 0.84 * snow_crev
    g = wood_g * in_log + 0.09 * (1.0 - in_log) * (1.0 - snow_crev) + 0.87 * snow_crev
    b = wood_b * in_log + 0.09 * (1.0 - in_log) * (1.0 - snow_crev) + 0.91 * snow_crev

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.4)
    rough = np.clip((0.84 + 0.12 * n2 - 0.08 * rings) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_border_granite_outcrop(size: int):
    """Glaciated Boundary Mountains granite cliff strata with quartz veins, boreal lichen & snow dust."""
    n1 = tileable_fbm(size, 1701)
    n2 = tileable_fbm(size, 1702, octaves=(8, 16, 32, 64, 128, 256, 512), weights=(0.26, 0.22, 0.18, 0.13, 0.10, 0.07, 0.04))
    n3 = tileable_fbm(size, 1703, octaves=(4, 8, 16, 32), weights=(0.40, 0.30, 0.20, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    strata = np.abs(np.sin((y * 11.0 + x * 2.2 + n1 * 2.3) * np.pi))
    crack = np.clip(np.abs(np.sin((x * 6.5 - y * 1.9 + n3 * 2.4) * np.pi)) / 0.14, 0.0, 1.0)
    h = (0.44 * strata + 0.36 * n2 + 0.20 * n1) * (0.35 + 0.65 * crack)

    lichen = np.clip((n3 - 0.60) * 3.0, 0.0, 1.0) * crack
    snow = np.clip((strata - 0.72) * 3.5, 0.0, 1.0) * np.clip((n1 - 0.48) * 2.4, 0.0, 1.0)
    crev = 0.44 + 0.56 * crack
    r = (0.33 + 0.15 * n2 + 0.08 * strata) * crev * (1.0 - 0.30 * lichen) + 0.26 * lichen
    g = (0.34 + 0.15 * n2 + 0.08 * strata) * crev * (1.0 - 0.18 * lichen) + 0.34 * lichen
    b = (0.35 + 0.14 * n2 + 0.08 * strata) * crev * (1.0 - 0.40 * lichen) + 0.24 * lichen
    r = r * (1.0 - 0.65 * snow) + 0.86 * (0.65 * snow)
    g = g * (1.0 - 0.65 * snow) + 0.89 * (0.65 * snow)
    b = b * (1.0 - 0.65 * snow) + 0.93 * (0.65 * snow)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=7.0)
    rough = np.clip((0.88 - 0.10 * strata + 0.08 * lichen) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_customs_concrete_panel(size: int):
    """Architectural precast concrete panels & winter salt-weathered customs station plinths."""
    n1 = tileable_fbm(size, 1801)
    n2 = tileable_fbm(size, 1802, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    n3 = tileable_fbm(size, 1803, octaves=(4, 8, 16, 32), weights=(0.40, 0.30, 0.20, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    px = (x * 4.0) % 1.0
    py = (y * 8.0) % 1.0
    seam = np.clip(np.minimum(np.minimum(px, 1.0 - px) / 0.018, np.minimum(py, 1.0 - py) / 0.025), 0.0, 1.0)
    hx = ((x * 8.0) % 1.0) - 0.5
    hy = ((y * 16.0) % 1.0) - 0.5
    tie = np.clip(np.sqrt(hx * hx + hy * hy) / 0.036, 0.0, 1.0)

    streak = np.clip((n3 * 0.6 + n1 * 0.4 - 0.50) * 2.5, 0.0, 1.0)
    h = (0.56 + 0.26 * n2 + 0.14 * n1) * (0.62 + 0.38 * seam) * (0.50 + 0.50 * tie)

    base = 0.57 + 0.12 * n2 - 0.10 * streak
    r = base + 0.01 * n1 - 0.02 * streak
    g = base + 0.01 * n1 - 0.01 * streak
    b = base + 0.02 * n1 - 0.02 * streak

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=4.8)
    rough = np.clip((0.84 + 0.10 * n2 - 0.08 * streak) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def main():
    import sys
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    generators = [
        ("quebec_greystone_ashlar", gen_quebec_greystone_ashlar),
        ("chaudiere_riveted_steel", gen_chaudiere_riveted_steel),
        ("beauce_cedar_clapboard", gen_beauce_cedar_clapboard),
        ("quebec_red_kiln_brick", gen_quebec_red_kiln_brick),
        ("standing_seam_tin_roof", gen_standing_seam_tin_roof),
        ("snow_dusted_spruce_logs", gen_snow_dusted_spruce_logs),
        ("border_granite_outcrop", gen_border_granite_outcrop),
        ("customs_concrete_panel", gen_customs_concrete_panel),
    ]
    total = 0
    with tempfile.TemporaryDirectory(prefix="cw-saint-georges-pbr-") as td:
        tmp = Path(td)
        for name, fn in generators:
            if only and name not in only:
                continue
            print(f"Generating 2048x2048 PBR set: {name}...")
            albedo, normal, rough = fn(SIZE)
            save_and_encode(name, albedo, normal, rough, tmp)
    for f in sorted(OUT_DIR.glob("*.ktx2")):
        total += f.stat().st_size
    print(f"\nTotal Saint-Georges leg KTX2 PBR library: {total / (1024 * 1024):.2f} MiB across {len(list(OUT_DIR.glob('*.ktx2')))} files.")


if __name__ == "__main__":
    main()
