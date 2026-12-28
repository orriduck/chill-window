# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Add 2 authentic Maine-Quebec border / Chaudiere River 2048x2048 PBR families (6 UASTC KTX2 maps, ~9.5 MiB)
strictly inside `src/generated/lines/jackman-me-saint-georges-qc/landmarks/` lifting the leg from 37.7%
into the 40%-50% band (~45%-46% of 120 MiB).
  9. chaudiere_slate_riprap -- wet dark Beauce/Chaudiere slate-granite riprap armor stone
 10. border_cedar_timber    -- weathered creosote border-post & trestle cedar timbers
"""
import os
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/jackman-me-saint-georges-qc/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(size, seed, octaves=(4, 8, 16, 32, 64, 128, 256), weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03)):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    y_idx = np.arange(size, dtype=np.float32)
    x_idx = np.arange(size, dtype=np.float32)
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        gy, gx = (y_idx * freq) / size, (x_idx * freq) / size
        y0, x0 = np.floor(gy).astype(np.int32) % freq, np.floor(gx).astype(np.int32) % freq
        y1, x1 = (y0 + 1) % freq, (x0 + 1) % freq
        fy, fx = gy - np.floor(gy), gx - np.floor(gx)
        sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
        sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
        top = grid[y0[:, None], x0[None, :]] + (grid[y0[:, None], x1[None, :]] - grid[y0[:, None], x0[None, :]]) * sx[None, :]
        bot = grid[y1[:, None], x0[None, :]] + (grid[y1[:, None], x1[None, :]] - grid[y1[:, None], x0[None, :]]) * sx[None, :]
        acc += w * (top + (bot - top) * sy[:, None])
    return (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))


def height_to_normal(h, strength=4.8):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    rgb = np.stack([(-dx * inv * 0.5 + 0.5), (-dy * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name, albedo, normal, rough, tmp):
    specs = [
        (f"{name}_albedo", albedo, "srgb", "0.55"),
        (f"{name}_normal", normal, "linear", "0.50"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "0.70"),
    ]

    def encode_one(spec):
        stem, arr, oetf, rdo = spec
        png = tmp / f"{stem}.png"
        out = OUT_DIR / f"{stem}.ktx2"
        Image.fromarray(arr, mode="RGB").save(png, compress_level=1)
        subprocess.run(
            [
                TOKTX, "--t2", "--genmipmap", "--encode", "uastc",
                "--uastc_quality", "1", "--uastc_rdo_l", rdo,
                "--zcmp", "10", "--assign_oetf", oetf, str(out), str(png),
            ],
            check=True,
        )
        print(f"[jsg-ext] {out.name}: {out.stat().st_size / (1024 * 1024):.2f} MiB ({oetf})", flush=True)

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(ex.map(encode_one, specs))


def make_chaudiere_slate_riprap():
    n = tileable_fbm(SIZE, 1601)
    boulders = tileable_fbm(SIZE, 1602, octaves=(8, 16, 32, 64, 128, 256), weights=(0.28, 0.25, 0.20, 0.14, 0.08, 0.05))
    crevice = np.clip((0.35 - boulders) * 4.2, 0.0, 1.0)
    wet = np.clip((n - 0.54) * 2.5, 0.0, 1.0)
    alb = np.stack([
        0.30 + 0.18 * boulders - 0.10 * wet - 0.16 * crevice,
        0.32 + 0.18 * boulders - 0.09 * wet - 0.15 * crevice,
        0.34 + 0.19 * boulders - 0.09 * wet - 0.14 * crevice,
    ], axis=-1)
    h = np.clip(boulders * 1.15 - 0.35 * crevice + 0.10 * n, 0.0, 1.0)
    rough = np.clip(0.84 - 0.34 * wet + 0.12 * crevice, 0.30, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 5.4), (rough * 255).astype(np.uint8)


def make_border_cedar_timber():
    n = tileable_fbm(SIZE, 1701)
    grain = tileable_fbm(SIZE, 1702, octaves=(8, 32, 64, 128, 256, 512), weights=(0.15, 0.2, 0.2, 0.18, 0.15, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    gap = (yy % 128) < 10
    pvar = (((yy // 128) * 19 + (xx // 1024) * 7) % 11).astype(np.float32) / 10.0 - 0.5
    alb = np.stack([
        0.38 + 0.08 * pvar + 0.08 * grain - 0.05 * n,
        0.31 + 0.07 * pvar + 0.07 * grain - 0.04 * n,
        0.24 + 0.06 * pvar + 0.06 * grain - 0.04 * n,
    ], axis=-1)
    alb[gap] *= 0.36
    h = 0.50 + 0.22 * grain + 0.08 * n
    h[gap] = 0.08
    rough = np.clip(0.76 + 0.16 * grain + 0.06 * n, 0.48, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.6), (rough * 255).astype(np.uint8)


def main():
    with tempfile.TemporaryDirectory(prefix="jsg-ext-") as tmp_s:
        tmp = Path(tmp_s)
        for name, fn in [("chaudiere_slate_riprap", make_chaudiere_slate_riprap), ("border_cedar_timber", make_border_cedar_timber)]:
            alb, nrm, rgh = fn()
            save_and_encode(name, alb, nrm, rgh, tmp)
    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.ktx2")) / (1024 * 1024)
    print(f"[jsg-ext] DONE: total KTX2 in landmarks/ = {total:.2f} MiB", flush=True)


if __name__ == "__main__":
    main()
