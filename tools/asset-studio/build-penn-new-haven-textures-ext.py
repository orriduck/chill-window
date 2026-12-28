# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate 3 additional 2048x2048 UASTC KTX2 PBR material families for `penn-new-haven`
(9 maps, ~11-13 MiB) to place the leg asset pack squarely in 40%-50% of the 120 MiB cap:
  1. pnh_copper_patina  -- verdigris oxidized architectural copper roof & cupola cladding
  2. pnh_marina_timber  -- weathered gray-brown coastal piling timber & dock planking
  3. pnh_galv_catenary  -- galvanized spangle steel for NEC catenary portals & signals
"""
from concurrent.futures import ThreadPoolExecutor
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/penn-new-haven/landmarks"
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
    acc = (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))
    return acc


def height_to_normal(h: np.ndarray, strength: float = 3.6) -> np.ndarray:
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
        (f"{name}_albedo", albedo, "srgb", "0.55"),
        (f"{name}_normal", normal, "linear", "0.45"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "0.65"),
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
                "--uastc_quality", "2",
                "--uastc_rdo_l", rdo,
                "--zcmp", "15",
                "--assign_oetf", oetf,
                str(out),
                str(png),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        png.unlink(missing_ok=True)
        print(f"  wrote {out.name}: {out.stat().st_size / (1024 * 1024):.2f} MiB", flush=True)

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(ex.map(encode_one, specs))


def copper_patina(seed: int):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 23, octaves=(16, 32, 64, 128, 256), weights=(0.30, 0.25, 0.20, 0.15, 0.10))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    seam = ((xx % 256) < 8).astype(np.float32)
    patina = np.clip((n1 * 0.6 + n2 * 0.4 - 0.30) * 1.9, 0.0, 1.0)
    bronze = np.array([104, 78, 58], dtype=np.float32)
    verdigris = np.array([98, 152, 134], dtype=np.float32)
    albedo = bronze[None, None, :] * (1.0 - patina[:, :, None]) + verdigris[None, None, :] * patina[:, :, None]
    albedo *= (0.82 + 0.32 * n2[:, :, None]) * (1.0 - 0.24 * seam[:, :, None])
    h = 0.50 + 0.18 * (n1 - 0.5) + 0.16 * (n2 - 0.5) + 0.28 * seam
    rough = np.clip(115.0 + 75.0 * patina + 28.0 * n2, 70, 238).astype(np.uint8)
    return np.clip(albedo, 0, 255).astype(np.uint8), height_to_normal(h, 3.8), rough


def marina_timber(seed: int):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 31, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.22, 0.16, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    plank = ((yy % 128) < 8).astype(np.float32)
    grain = tileable_fbm(SIZE, seed + 47, octaves=(8, 32, 128, 256), weights=(0.2, 0.3, 0.3, 0.2))
    grain = np.roll(grain, 0, axis=1) * 0.65 + n2 * 0.35
    base = np.array([122, 108, 92], dtype=np.float32)
    albedo = base[None, None, :] * (0.72 + 0.46 * grain[:, :, None]) * (1.0 - 0.38 * plank[:, :, None])
    h = 0.48 + 0.26 * (grain - 0.5) + 0.14 * (n1 - 0.5) - 0.34 * plank
    rough = np.clip(178.0 + 48.0 * grain + 25.0 * plank, 130, 248).astype(np.uint8)
    return np.clip(albedo, 0, 255).astype(np.uint8), height_to_normal(h, 4.4), rough


def galv_catenary(seed: int):
    n1 = tileable_fbm(SIZE, seed, octaves=(16, 32, 64, 128, 256), weights=(0.28, 0.26, 0.20, 0.14, 0.12))
    n2 = tileable_fbm(SIZE, seed + 59, octaves=(32, 64, 128, 256), weights=(0.30, 0.28, 0.24, 0.18))
    spangle = np.abs(n1 - n2) * 2.0
    base = np.array([154, 160, 166], dtype=np.float32)
    albedo = base[None, None, :] * (0.78 + 0.38 * spangle[:, :, None])
    h = 0.50 + 0.22 * (spangle - 0.5) + 0.14 * (n2 - 0.5)
    rough = np.clip(102.0 + 62.0 * (1.0 - spangle) + 34.0 * n2, 58, 220).astype(np.uint8)
    return np.clip(albedo, 0, 255).astype(np.uint8), height_to_normal(h, 3.2), rough


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    families = [
        ("pnh_copper_patina", lambda: copper_patina(2101)),
        ("pnh_marina_timber", lambda: marina_timber(2202)),
        ("pnh_galv_catenary", lambda: galv_catenary(2303)),
    ]
    with tempfile.TemporaryDirectory(prefix="pnh-ext-") as td:
        tmp = Path(td)
        for name, fn in families:
            print(f"Generating {name} ({SIZE}x{SIZE})...", flush=True)
            a, n, r = fn()
            save_and_encode(name, a, n, r, tmp)
    ktx_files = sorted(OUT_DIR.glob("*.ktx2"))
    total_mb = sum(f.stat().st_size for f in ktx_files) / (1024 * 1024)
    print(f"Total now: {len(ktx_files)} KTX2 maps, {total_mb:.2f} MiB ({100.0 * total_mb / 120.0:.2f}% of 120 MiB)")


if __name__ == "__main__":
    main()
