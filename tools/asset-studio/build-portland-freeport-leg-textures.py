# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 Downeaster Coastal Maine PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal UASTC KTX2 maps
for the `portland-freeport` leg landmarks (`src/generated/lines/portland-freeport/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Nine authentic Casco Bay / Downeaster Maine material families (27 KTX2 maps, ~48-52 MiB):
  1. casco_granite_ashlar     -- dressed coastal Maine salt-weathered gray granite bridge & abutment ashlar
  2. downeaster_riveted_steel -- dark slate-charcoal riveted plate-girder steel with sea-air patina
  3. maine_cedar_shingle      -- weathered silver-gray coastal eastern white cedar shingles (lobster shacks)
  4. portland_kiln_brick      -- historic Thompson's Point / Old Port kiln-fired red-brown brick with lime mortar
  5. coastal_slate_roof       -- dark blue-gray Maine overlapping roofing slate tiles with salt lichen
  6. tidal_timber_piling      -- dark creosote/salt-bleached oak timber dock pilings & trestle bents
  7. saltmarsh_granite_ledge  -- glaciated Casco Bay granite outcrop strata with lichen & damp tidal bands
  8. llbean_forest_timber     -- warm stained dark-pine / western red cedar flagship retail siding & trim
  9. freeport_street_cobble   -- New England granite curbstone & dressed street cobble/brick paving
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/portland-freeport/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(size: int, seed: int, octaves=(4, 8, 16, 32, 64, 128, 256), weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03)) -> np.ndarray:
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
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    nx = -dx
    ny = -dy
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([(nx * inv * 0.5 + 0.5), (ny * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name: str, albedo: np.ndarray, normal: np.ndarray, rough: np.ndarray, tmp: Path):
    specs = [
        (f"{name}_albedo", albedo, "srgb", "1.35"),
        (f"{name}_normal", normal, "linear", "1.55"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.75"),
    ]
    for stem, arr, oetf, rdo in specs:
        out = OUT_DIR / f"{stem}.ktx2"
        if out.exists() and out.stat().st_size > 100_000:
            continue
        png = tmp / f"{stem}.png"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [
                TOKTX, "--t2", "--genmipmap",
                "--encode", "uastc", "--uastc_quality", "0",
                "--uastc_rdo_l", "1.1", "--zcmp", "6",
                "--assign_oetf", oetf,
                str(out), str(png),
            ],
            check=True,
        )
    sizes = [f"{(OUT_DIR / f'{name}_{s}.ktx2').stat().st_size / 1048576:.2f}" for s in ("albedo", "normal", "roughness")]
    print(f"[pf-pbr] {name:26s} A/N/R = {' / '.join(sizes)} MiB")


def to_u8(arr: np.ndarray) -> np.ndarray:
    return np.clip(arr * 255.0, 0, 255).astype(np.uint8)


def make_ashlar(seed: int, base_rgb, mortar_rgb, rows=10, cols=5, strength=4.2):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 17, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    rh = SIZE // rows
    cw = SIZE // cols
    row_id = yy // rh
    off = (row_id % 2) * (cw // 2)
    col_id = (xx + off) // cw
    ly = (yy % rh).astype(np.float32) / rh
    lx = ((xx + off) % cw).astype(np.float32) / cw
    mortar = (ly < 0.045) | (ly > 0.955) | (lx < 0.025) | (lx > 0.975)
    rng = np.random.default_rng(seed + 5)
    block_var = rng.uniform(-0.08, 0.08, size=(rows + 1, cols + 2)).astype(np.float32)
    bv = block_var[row_id % rows, col_id % cols]
    h = np.where(mortar, 0.12 + 0.12 * n2, 0.52 + 0.28 * n1 + 0.20 * n2 + bv * 0.4)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        stone_c = base_rgb[c] + bv * 0.85 + (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.08
        alb[:, :, c] = np.where(mortar, mortar_rgb[c] + (n2 - 0.5) * 0.06, stone_c)
    # Subtle lichen speckles
    lichen = (n1 > 0.72) & (n2 > 0.62) & (~mortar)
    alb[lichen] = alb[lichen] * 0.7 + np.array([0.46, 0.49, 0.42]) * 0.3
    rough = np.where(mortar, 0.90, np.clip(0.68 + 0.22 * (n2 - 0.5), 0.45, 0.96))
    return to_u8(alb), height_to_normal(h, strength), to_u8(rough)


def make_riveted_steel(seed: int, base_rgb):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 23, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.15, 0.15))
    plate_h, plate_w = 512, 1024
    py, px = yy % plate_h, xx % plate_w
    seam = (py < 8) | (py > plate_h - 8) | (px < 8) | (px > plate_w - 8)
    # Rivet rows along edges
    ry = np.minimum(py, plate_h - py)
    rx = np.minimum(px, plate_w - px)
    r_horiz = ((ry > 24) & (ry < 44)) & (((px % 64) - 32) ** 2 + (ry - 34) ** 2 < 9 ** 2)
    r_vert = ((rx > 24) & (rx < 44)) & (((py % 64) - 32) ** 2 + (rx - 34) ** 2 < 9 ** 2)
    rivet = r_horiz | r_vert
    h = np.where(seam, 0.15, np.where(rivet, 0.95, 0.5 + 0.14 * n1 + 0.16 * n2))
    rust = np.clip((n1 - 0.58) * 2.4, 0.0, 0.55)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    rust_rgb = (0.36, 0.20, 0.12)
    for c in range(3):
        val = base_rgb[c] * (1.0 - rust) + rust_rgb[c] * rust + (n2 - 0.5) * 0.07
        alb[:, :, c] = np.where(seam, val * 0.65, np.where(rivet, val * 1.12, val))
    rough = np.clip(0.46 + 0.34 * rust + 0.18 * (n2 - 0.5), 0.28, 0.92)
    return to_u8(alb), height_to_normal(h, 4.5), to_u8(rough)


def make_shingle(seed: int, base_rgb, courses=16, cols=12):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    grain = tileable_fbm(SIZE, seed + 11, octaves=(4, 16, 64, 128), weights=(0.25, 0.25, 0.25, 0.25))
    grain = np.roll(grain, 0, axis=0)
    ch = SIZE // courses
    cw = SIZE // cols
    row_id = yy // ch
    off = ((row_id * 37) % cols) * (cw // 3)
    col_id = (xx + off) // cw
    ly = (yy % ch).astype(np.float32) / ch
    lx = ((xx + off) % cw).astype(np.float32) / cw
    gap = (lx < 0.03) | (lx > 0.97) | (ly > 0.93)
    rng = np.random.default_rng(seed + 9)
    tint = rng.uniform(-0.09, 0.09, size=(courses + 1, cols + 2)).astype(np.float32)
    tv = tint[row_id % courses, col_id % cols]
    h = np.where(gap, 0.08, 0.35 + 0.38 * ly + 0.18 * grain + 0.08 * n1)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        val = base_rgb[c] + tv + (grain - 0.5) * 0.12 + (ly - 0.5) * 0.06
        alb[:, :, c] = np.where(gap, val * 0.45, val)
    rough = np.clip(0.76 + 0.18 * (n1 - 0.5), 0.55, 0.96)
    return to_u8(alb), height_to_normal(h, 4.0), to_u8(rough)


def make_brick(seed: int, base_rgb, mortar_rgb, rows=24, cols=8):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 31, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    rh = SIZE // rows
    cw = SIZE // cols
    row_id = yy // rh
    off = (row_id % 2) * (cw // 2)
    col_id = (xx + off) // cw
    ly = (yy % rh).astype(np.float32) / rh
    lx = ((xx + off) % cw).astype(np.float32) / cw
    mortar = (ly < 0.11) | (ly > 0.90) | (lx < 0.03) | (lx > 0.97)
    rng = np.random.default_rng(seed + 13)
    bv = rng.uniform(-0.08, 0.08, size=(rows + 1, cols + 2)).astype(np.float32)[row_id % rows, col_id % cols]
    h = np.where(mortar, 0.18, 0.62 + 0.22 * n2 + 0.10 * n1 + bv * 0.3)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        bc = base_rgb[c] + bv * (1.0 if c == 0 else 0.55) + (n1 - 0.5) * 0.10
        alb[:, :, c] = np.where(mortar, mortar_rgb[c] + (n2 - 0.5) * 0.06, bc)
    rough = np.where(mortar, 0.92, np.clip(0.72 + 0.20 * (n2 - 0.5), 0.52, 0.95))
    return to_u8(alb), height_to_normal(h, 4.4), to_u8(rough)


def make_timber_piling(seed: int, base_rgb):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n_long = tileable_fbm(SIZE, seed, octaves=(4, 8, 16, 32, 64), weights=(0.35, 0.25, 0.18, 0.12, 0.10))
    n_fine = tileable_fbm(SIZE, seed + 19, octaves=(32, 64, 128, 256), weights=(0.3, 0.3, 0.2, 0.2))
    stripes = 0.5 + 0.5 * np.sin((xx / SIZE) * 2.0 * np.pi * 16 + n_long * 5.0)
    h = 0.35 + 0.32 * stripes + 0.22 * n_fine + 0.11 * n_long
    tidal = np.clip((yy / SIZE - 0.65) * 2.5, 0.0, 1.0)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        v = base_rgb[c] * (0.78 + 0.35 * stripes) + (n_fine - 0.5) * 0.09
        alb[:, :, c] = v * (1.0 - 0.42 * tidal) + 0.05 * tidal
    rough = np.clip(0.80 - 0.30 * tidal + 0.15 * (n_fine - 0.5), 0.35, 0.96)
    return to_u8(alb), height_to_normal(h, 4.2), to_u8(rough)


def make_granite_ledge(seed: int, base_rgb):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 29, octaves=(16, 32, 64, 128, 256), weights=(0.28, 0.24, 0.20, 0.16, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    strata = 0.5 + 0.5 * np.sin((yy / SIZE) * 2.0 * np.pi * 6 + n1 * 4.2)
    h = 0.45 * strata + 0.35 * n1 + 0.20 * n2
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        alb[:, :, c] = base_rgb[c] + (strata - 0.5) * 0.14 + (n2 - 0.5) * 0.12
    lichen = (n1 > 0.70) & (n2 > 0.58)
    alb[lichen] = alb[lichen] * 0.65 + np.array([0.44, 0.48, 0.38]) * 0.35
    rough = np.clip(0.70 + 0.24 * (n2 - 0.5), 0.45, 0.96)
    return to_u8(alb), height_to_normal(h, 4.8), to_u8(rough)


def make_cobble(seed: int, base_rgb, mortar_rgb, rows=16, cols=16):
    return make_ashlar(seed, base_rgb, mortar_rgb, rows=rows, cols=cols, strength=4.6)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cw-pf-pbr-") as td:
        tmp = Path(td)
        save_and_encode("casco_granite_ashlar", *make_ashlar(101, (0.50, 0.51, 0.49), (0.34, 0.35, 0.33), 10, 5), tmp)
        save_and_encode("downeaster_riveted_steel", *make_riveted_steel(202, (0.20, 0.23, 0.26)), tmp)
        save_and_encode("maine_cedar_shingle", *make_shingle(303, (0.48, 0.46, 0.43), 16, 12), tmp)
        save_and_encode("portland_kiln_brick", *make_brick(404, (0.50, 0.25, 0.19), (0.64, 0.61, 0.56), 24, 8), tmp)
        save_and_encode("coastal_slate_roof", *make_shingle(505, (0.22, 0.24, 0.28), 20, 14), tmp)
        save_and_encode("tidal_timber_piling", *make_timber_piling(606, (0.27, 0.21, 0.16)), tmp)
        save_and_encode("saltmarsh_granite_ledge", *make_granite_ledge(707, (0.44, 0.45, 0.43)), tmp)
        save_and_encode("llbean_forest_timber", *make_shingle(808, (0.26, 0.20, 0.15), 24, 4), tmp)
        save_and_encode("freeport_street_cobble", *make_cobble(909, (0.42, 0.42, 0.40), (0.28, 0.28, 0.27), 16, 16), tmp)
    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.ktx2")) / 1048576
    print(f"[pf-pbr] TOTAL KTX2 = {total:.2f} MiB ({len(list(OUT_DIR.glob('*.ktx2')))} files)")


if __name__ == "__main__":
    main()
