# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 Freeport -> Brunswick Midcoast Maine PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal UASTC KTX2 maps
for the `freeport-brunswick` leg landmarks (`src/generated/lines/freeport-brunswick/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Nine authentic Bowdoin / Fort Andross / Maine St material families (27 KTX2 maps, ~48-52 MiB):
  1. bowdoin_granite_ashlar     -- warm gray-buff dressed granite of Bowdoin College Chapel (Upjohn Romanesque)
  2. cabot_mill_brick           -- deep weathered red industrial brick of Fort Andross / Cabot Mill complex
  3. brunswick_mainst_clapboard -- crisp painted cream/sage New England horizontal wood clapboard siding
  4. federal_slate_mansard      -- dark blue-black slate mansard roof tiles with copper-edge weathering
  5. downeaster_rail_steel      -- weathered riveted slate-blue-charcoal structural bridge steel
  6. maine_barn_timber          -- sun-weathered red/russet Midcoast Maine post-and-beam barn board siding
  7. midcoast_fieldstone        -- dry-laid granite fieldstone retaining walls & glaciated ledge outcrops
  8. station_granite_paver      -- dressed Maine granite curbstone & textured Brunswick Station plaza pavers
  9. brunswick_copper_patina    -- aged verdigris patinated standing-seam copper roof & cupola trim
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/freeport-brunswick/landmarks"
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
    print(f"[fb-pbr] {name:26s} A/N/R = {' / '.join(sizes)} MiB")


def to_u8(arr: np.ndarray) -> np.ndarray:
    return np.clip(arr * 255.0, 0, 255).astype(np.uint8)


def make_ashlar(seed: int, base_rgb, mortar_rgb, rows=12, cols=6, strength=4.2):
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
    bv = rng.uniform(-0.08, 0.08, size=(rows + 1, cols + 2)).astype(np.float32)[row_id % rows, col_id % cols]
    h = np.where(mortar, 0.14 + 0.10 * n2, 0.55 + 0.26 * n1 + 0.19 * n2 + bv * 0.4)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        sc = base_rgb[c] + bv * 0.8 + (n1 - 0.5) * 0.13 + (n2 - 0.5) * 0.08
        alb[:, :, c] = np.where(mortar, mortar_rgb[c] + (n2 - 0.5) * 0.05, sc)
    rough = np.where(mortar, 0.91, np.clip(0.67 + 0.22 * (n2 - 0.5), 0.44, 0.95))
    return to_u8(alb), height_to_normal(h, strength), to_u8(rough)


def make_brick(seed: int, base_rgb, mortar_rgb, rows=26, cols=8):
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
    rough = np.where(mortar, 0.92, np.clip(0.71 + 0.20 * (n2 - 0.5), 0.50, 0.95))
    return to_u8(alb), height_to_normal(h, 4.4), to_u8(rough)


def make_clapboard(seed: int, base_rgb, courses=24):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    grain = tileable_fbm(SIZE, seed + 7, octaves=(4, 16, 64, 128, 256), weights=(0.25, 0.22, 0.2, 0.18, 0.15))
    ch = SIZE // courses
    ly = (yy % ch).astype(np.float32) / ch
    shadow = ly < 0.08
    h = np.where(shadow, 0.10, 0.30 + 0.55 * ly + 0.12 * grain)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        v = base_rgb[c] + (grain - 0.5) * 0.08 + (n1 - 0.5) * 0.06
        alb[:, :, c] = np.where(shadow, v * 0.58, v * (0.94 + 0.09 * ly))
    rough = np.clip(0.66 + 0.22 * (n1 - 0.5), 0.45, 0.92)
    return to_u8(alb), height_to_normal(h, 3.8), to_u8(rough)


def make_copper_seam(seed: int, base_rgb, patina_rgb):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 41, octaves=(16, 32, 64, 128, 256), weights=(0.28, 0.24, 0.2, 0.16, 0.12))
    rib = (xx % 128) < 10
    pat = np.clip((n1 - 0.36) * 1.8, 0.0, 1.0)
    h = np.where(rib, 0.92, 0.42 + 0.18 * n2 + 0.08 * n1)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        v = base_rgb[c] * (1.0 - pat) + patina_rgb[c] * pat + (n2 - 0.5) * 0.07
        alb[:, :, c] = np.where(rib, v * 1.12, v)
    rough = np.clip(0.38 + 0.42 * pat + 0.12 * (n2 - 0.5), 0.25, 0.88)
    return to_u8(alb), height_to_normal(h, 4.4), to_u8(rough)


def make_riveted_steel(seed: int, base_rgb):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 23, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.15, 0.15))
    plate_h, plate_w = 512, 1024
    py, px = yy % plate_h, xx % plate_w
    seam = (py < 8) | (py > plate_h - 8) | (px < 8) | (px > plate_w - 8)
    ry = np.minimum(py, plate_h - py)
    rx = np.minimum(px, plate_w - px)
    r_horiz = ((ry > 24) & (ry < 44)) & (((px % 64) - 32) ** 2 + (ry - 34) ** 2 < 9 ** 2)
    r_vert = ((rx > 24) & (rx < 44)) & (((py % 64) - 32) ** 2 + (rx - 34) ** 2 < 9 ** 2)
    rivet = r_horiz | r_vert
    h = np.where(seam, 0.15, np.where(rivet, 0.95, 0.5 + 0.14 * n1 + 0.16 * n2))
    rust = np.clip((n1 - 0.60) * 2.3, 0.0, 0.50)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    rust_rgb = (0.35, 0.19, 0.12)
    for c in range(3):
        val = base_rgb[c] * (1.0 - rust) + rust_rgb[c] * rust + (n2 - 0.5) * 0.07
        alb[:, :, c] = np.where(seam, val * 0.65, np.where(rivet, val * 1.12, val))
    rough = np.clip(0.45 + 0.35 * rust + 0.16 * (n2 - 0.5), 0.28, 0.92)
    return to_u8(alb), height_to_normal(h, 4.5), to_u8(rough)


def make_barn_timber(seed: int, base_rgb):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 19, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    board = (xx % 128) < 6
    b_id = xx // 128
    rng = np.random.default_rng(seed + 11)
    bv = rng.uniform(-0.07, 0.07, size=18).astype(np.float32)[b_id % 16]
    h = np.where(board, 0.12, 0.55 + 0.22 * n1 + 0.18 * n2 + bv * 0.3)
    alb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    for c in range(3):
        v = base_rgb[c] + bv + (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.08
        alb[:, :, c] = np.where(board, v * 0.45, v)
    rough = np.clip(0.78 + 0.18 * (n2 - 0.5), 0.56, 0.96)
    return to_u8(alb), height_to_normal(h, 4.2), to_u8(rough)


def make_fieldstone(seed: int, base_rgb):
    return make_ashlar(seed, base_rgb, (0.30, 0.31, 0.29), rows=14, cols=8, strength=4.8)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cw-fb-pbr-") as td:
        tmp = Path(td)
        save_and_encode("bowdoin_granite_ashlar", *make_ashlar(111, (0.58, 0.56, 0.51), (0.40, 0.39, 0.36), 12, 6), tmp)
        save_and_encode("cabot_mill_brick", *make_brick(212, (0.47, 0.22, 0.17), (0.62, 0.59, 0.54), 26, 8), tmp)
        save_and_encode("brunswick_mainst_clapboard", *make_clapboard(313, (0.76, 0.74, 0.67), 24), tmp)
        save_and_encode("federal_slate_mansard", *make_ashlar(414, (0.20, 0.22, 0.26), (0.12, 0.13, 0.15), 18, 12, 4.2), tmp)
        save_and_encode("downeaster_rail_steel", *make_riveted_steel(515, (0.19, 0.22, 0.25)), tmp)
        save_and_encode("maine_barn_timber", *make_barn_timber(616, (0.44, 0.19, 0.15)), tmp)
        save_and_encode("midcoast_fieldstone", *make_fieldstone(717, (0.45, 0.45, 0.42)), tmp)
        save_and_encode("station_granite_paver", *make_ashlar(818, (0.53, 0.52, 0.49), (0.36, 0.36, 0.34), 16, 10, 4.0), tmp)
        save_and_encode("brunswick_copper_patina", *make_copper_seam(919, (0.36, 0.25, 0.18), (0.34, 0.56, 0.48)), tmp)
    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.ktx2")) / 1048576
    print(f"[fb-pbr] TOTAL KTX2 = {total:.2f} MiB ({len(list(OUT_DIR.glob('*.ktx2')))} files)")


if __name__ == "__main__":
    main()
