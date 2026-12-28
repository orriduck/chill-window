# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 Connecticut / Rhode Island shoreline NEC PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal UASTC KTX2 maps
for the `new-haven-providence` leg landmarks (`src/generated/lines/new-haven-providence/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Eight authentic CT/RI shoreline material families (24 KTX2 maps, ~44-50 MiB):
  1. nhp_riveted_steel       -- dark slate-charcoal riveted railroad bridge steel plates, gussets & salt patina
  2. nhp_lift_steel          -- industrial blue-gray painted structural steel for Thames lift & Mystic bascule
  3. nhp_granite_pier        -- dressed Stony Creek/Westerly pink-gray granite ashlar with tidal algae staining
  4. nhp_weathered_concrete  -- brushed coastal concrete counterweights, abutments & salt efflorescence
  5. nhp_deck_ballast        -- crushed granite railroad ballast & creosote deck ties with iron oxide dust
  6. nhp_red_brick           -- H.H. Richardson New London red kiln brick & coastal mill masonry with lime mortar
  7. nhp_clapboard_wood      -- classic New England painted white/cream cedar clapboard siding (Kingston depot, churches)
  8. nhp_slate_shingle       -- dark blue-gray Vermont/New England architectural slate roof shingles
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/new-haven-providence/landmarks"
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
    """Save temporary PNGs and encode with UASTC + Zstd KTX2 in parallel."""
    from concurrent.futures import ThreadPoolExecutor

    specs = [
        (f"{name}_albedo", albedo, "srgb", "0.75"),
        (f"{name}_normal", normal, "linear", "0.65"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "0.90"),
    ]

    def encode_one(spec):
        stem, arr, oetf, rdo = spec
        png = tmp / f"{stem}.png"
        out = OUT_DIR / f"{stem}.ktx2"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [
                TOKTX,
                "--t2",
                "--genmipmap",
                "--encode", "uastc",
                "--uastc_quality", "1",
                "--uastc_rdo_l", rdo,
                "--zcmp", "10",
                "--assign_oetf", oetf,
                str(out),
                str(png),
            ],
            check=True,
        )
        size_mb = out.stat().st_size / (1024 * 1024)
        print(f"[nhp-tex] {out.name}: {size_mb:.2f} MiB ({oetf})", flush=True)

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(ex.map(encode_one, specs))


def make_riveted_steel():
    n = tileable_fbm(SIZE, 101)
    fine = tileable_fbm(SIZE, 102, octaves=(32, 64, 128, 256, 512), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    # 4x4 plate grid
    px = xx % (SIZE // 4)
    py = yy % (SIZE // 4)
    seam = (px < 10) | (py < 10) | (px > SIZE // 4 - 10) | (py > SIZE // 4 - 10)
    # Rivet rows near plate edges
    rv_x = ((px > 26) & (px < 46)) | ((px > SIZE // 4 - 46) & (px < SIZE // 4 - 26))
    rv_y = ((py > 26) & (py < 46)) | ((py > SIZE // 4 - 46) & (py < SIZE // 4 - 26))
    in_rx = (np.abs((px % 64) - 32) < 9) & (np.abs((py % 64) - 32) < 9)
    rivet = (rv_x | rv_y) & in_rx
    # Rust streaks
    rust_mask = np.clip((n - 0.58) * 3.0, 0.0, 1.0) * (0.4 + 0.6 * (seam.astype(np.float32) + rivet.astype(np.float32)))
    base = np.stack([0.23 + 0.07 * n + 0.03 * fine, 0.26 + 0.07 * n + 0.03 * fine, 0.29 + 0.08 * n + 0.03 * fine], axis=-1)
    rust = np.array([0.42, 0.22, 0.13], dtype=np.float32)
    alb = base * (1.0 - rust_mask[..., None]) + rust * rust_mask[..., None]
    alb[seam] *= 0.68
    alb[rivet] *= 1.12
    h = 0.5 + 0.08 * n + 0.06 * fine
    h[seam] -= 0.35
    h[rivet] += 0.42
    rough = np.clip(0.48 + 0.22 * n + 0.18 * rust_mask + 0.12 * fine, 0.25, 0.96)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.2), (rough * 255).astype(np.uint8)


def make_lift_steel():
    n = tileable_fbm(SIZE, 201)
    fine = tileable_fbm(SIZE, 202, octaves=(32, 64, 128, 256, 512), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    px = xx % (SIZE // 4)
    py = yy % (SIZE // 4)
    seam = (px < 8) | (py < 8)
    bolt = (np.abs((px % 96) - 48) < 7) & (np.abs((py % 96) - 48) < 7) & ((px < 64) | (py < 64))
    alb = np.stack([
        0.27 + 0.08 * n + 0.04 * fine,
        0.32 + 0.09 * n + 0.04 * fine,
        0.37 + 0.10 * n + 0.04 * fine,
    ], axis=-1)
    alb[seam] *= 0.72
    alb[bolt] *= 1.15
    h = 0.5 + 0.06 * n + 0.05 * fine
    h[seam] -= 0.30
    h[bolt] += 0.36
    rough = np.clip(0.42 + 0.22 * n + 0.14 * fine, 0.22, 0.92)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 3.8), (rough * 255).astype(np.uint8)


def make_granite_pier():
    n = tileable_fbm(SIZE, 301)
    speck = tileable_fbm(SIZE, 302, octaves=(16, 32, 64, 128, 256, 512), weights=(0.18, 0.18, 0.18, 0.18, 0.16, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    row = yy // 128
    ox = ((row % 2) * 192)
    mortar_y = (yy % 128) < 10
    mortar_x = ((xx + ox) % 384) < 10
    mortar = mortar_x | mortar_y
    # Slight block-to-block Stony Creek pink/gray granite variation
    block_id = ((row * 37) + ((xx + ox) // 384) * 13) % 11
    bvar = (block_id.astype(np.float32) / 10.0) - 0.5
    # Tidal green-brown algae tint variation
    algae = np.clip((n - 0.62) * 2.4, 0.0, 1.0)
    alb = np.stack([
        0.54 + 0.09 * bvar + 0.10 * speck - 0.14 * algae,
        0.50 + 0.07 * bvar + 0.10 * speck - 0.06 * algae,
        0.46 + 0.06 * bvar + 0.10 * speck - 0.16 * algae,
    ], axis=-1)
    alb[mortar] = np.array([0.34, 0.33, 0.30], dtype=np.float32)
    h = 0.55 + 0.18 * speck + 0.12 * n
    h[mortar] = 0.15
    rough = np.clip(0.76 + 0.16 * speck + 0.08 * mortar.astype(np.float32) - 0.12 * algae, 0.45, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.8), (rough * 255).astype(np.uint8)


def make_weathered_concrete():
    n = tileable_fbm(SIZE, 401)
    fine = tileable_fbm(SIZE, 402, octaves=(32, 64, 128, 256, 512), weights=(0.2, 0.2, 0.2, 0.2, 0.2))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    form_y = (yy % 256) < 6
    form_x = (xx % 512) < 6
    joint = form_y | form_x
    streak = tileable_fbm(SIZE, 403, octaves=(8, 16, 32, 64), weights=(0.4, 0.3, 0.2, 0.1))
    salt = np.clip((streak - 0.68) * 3.0, 0.0, 1.0)
    alb = np.stack([
        0.60 + 0.10 * n + 0.04 * fine + 0.10 * salt,
        0.59 + 0.10 * n + 0.04 * fine + 0.10 * salt,
        0.55 + 0.09 * n + 0.04 * fine + 0.09 * salt,
    ], axis=-1)
    alb[joint] *= 0.76
    h = 0.5 + 0.14 * n + 0.10 * fine
    h[joint] -= 0.28
    rough = np.clip(0.78 + 0.14 * n + 0.08 * fine, 0.52, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 3.2), (rough * 255).astype(np.uint8)


def make_deck_ballast():
    n = tileable_fbm(SIZE, 501)
    stones = tileable_fbm(SIZE, 502, octaves=(32, 64, 128, 256, 512), weights=(0.2, 0.25, 0.25, 0.18, 0.12))
    rust = np.clip((n - 0.55) * 2.5, 0.0, 1.0)
    alb = np.stack([
        0.30 + 0.18 * stones + 0.10 * rust,
        0.28 + 0.17 * stones + 0.04 * rust,
        0.27 + 0.16 * stones - 0.02 * rust,
    ], axis=-1)
    h = 0.25 + 0.65 * stones + 0.10 * n
    rough = np.clip(0.84 + 0.12 * stones, 0.65, 0.99)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 5.2), (rough * 255).astype(np.uint8)


def make_red_brick():
    n = tileable_fbm(SIZE, 601)
    grit = tileable_fbm(SIZE, 602, octaves=(16, 32, 64, 128, 256, 512), weights=(0.18, 0.18, 0.18, 0.18, 0.16, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    row = yy // 64
    ox = (row % 2) * 96
    mortar = ((yy % 64) < 8) | (((xx + ox) % 192) < 8)
    bid = ((row * 29) + ((xx + ox) // 192) * 17) % 13
    bvar = (bid.astype(np.float32) / 12.0) - 0.5
    alb = np.stack([
        0.52 + 0.12 * bvar + 0.08 * grit - 0.06 * n,
        0.23 + 0.06 * bvar + 0.05 * grit - 0.04 * n,
        0.18 + 0.04 * bvar + 0.04 * grit - 0.03 * n,
    ], axis=-1)
    alb[mortar] = np.array([0.66, 0.63, 0.58], dtype=np.float32)
    h = 0.60 + 0.18 * grit + 0.08 * n
    h[mortar] = 0.18
    rough = np.clip(0.80 + 0.14 * grit + 0.06 * mortar.astype(np.float32), 0.58, 0.99)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.6), (rough * 255).astype(np.uint8)


def make_clapboard_wood():
    n = tileable_fbm(SIZE, 701)
    grain = tileable_fbm(SIZE, 702, octaves=(8, 32, 128, 256), weights=(0.3, 0.3, 0.25, 0.15))
    yy, _ = np.mgrid[0:SIZE, 0:SIZE]
    band = (yy % 128).astype(np.float32) / 128.0
    lap = band < 0.08
    # Classic New England painted off-white cedar clapboard
    alb = np.stack([
        0.80 + 0.08 * band + 0.05 * grain - 0.06 * n,
        0.78 + 0.08 * band + 0.05 * grain - 0.05 * n,
        0.73 + 0.07 * band + 0.05 * grain - 0.05 * n,
    ], axis=-1)
    alb[lap] *= 0.68
    h = 0.25 + 0.60 * band + 0.10 * grain
    h[lap] = 0.08
    rough = np.clip(0.62 + 0.18 * n + 0.10 * grain, 0.40, 0.94)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.2), (rough * 255).astype(np.uint8)


def make_slate_shingle():
    n = tileable_fbm(SIZE, 801)
    fine = tileable_fbm(SIZE, 802, octaves=(16, 32, 64, 128, 256), weights=(0.2, 0.2, 0.2, 0.2, 0.2))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    row = yy // 128
    ox = (row % 2) * 64
    band = (yy % 128).astype(np.float32) / 128.0
    gap = (((xx + ox) % 128) < 6) | (band < 0.06)
    sid = ((row * 31) + ((xx + ox) // 128) * 19) % 9
    svar = (sid.astype(np.float32) / 8.0) - 0.5
    alb = np.stack([
        0.22 + 0.06 * svar + 0.05 * fine - 0.03 * n,
        0.24 + 0.06 * svar + 0.05 * fine - 0.02 * n,
        0.28 + 0.07 * svar + 0.06 * fine - 0.02 * n,
    ], axis=-1)
    alb[gap] *= 0.52
    h = 0.35 + 0.45 * band + 0.12 * fine
    h[gap] = 0.10
    rough = np.clip(0.56 + 0.20 * n + 0.14 * fine, 0.35, 0.95)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.0), (rough * 255).astype(np.uint8)


FAMILIES = [
    ("nhp_riveted_steel", make_riveted_steel),
    ("nhp_lift_steel", make_lift_steel),
    ("nhp_granite_pier", make_granite_pier),
    ("nhp_weathered_concrete", make_weathered_concrete),
    ("nhp_deck_ballast", make_deck_ballast),
    ("nhp_red_brick", make_red_brick),
    ("nhp_clapboard_wood", make_clapboard_wood),
    ("nhp_slate_shingle", make_slate_shingle),
]


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="nhp-tex-") as tmp_s:
        tmp = Path(tmp_s)
        for name, fn in FAMILIES:
            alb, nrm, rgh = fn()
            save_and_encode(name, alb, nrm, rgh, tmp)
    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.ktx2")) / (1024 * 1024)
    print(f"[nhp-tex] DONE: {len(FAMILIES) * 3} KTX2 maps totaling {total:.2f} MiB in {OUT_DIR}")


if __name__ == "__main__":
    main()
