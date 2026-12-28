# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate 11 authentic Providence -> Boston NEC 2048x2048 PBR texture families
(33 UASTC + Zstd KTX2 maps, ~46-50 MiB) strictly inside `src/generated/lines/providence-boston/landmarks/`.
Asset class: Leg (0 bytes in Shared boot / Initial JS).
"""
import os
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/providence-boston/landmarks"
TOKTX = os.environ.get("TOKTX", "/tmp/ktx-tools/usr/local/bin/toktx")
SIZE = 2048


def tileable_fbm(size, seed, octaves=(4, 8, 16, 32, 64, 128, 256), weights=(0.35, 0.25, 0.16, 0.10, 0.07, 0.04, 0.03)):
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
        top = grid[y0[:, None], x0[None, :]] + (grid[y0[:, None], x1[None, :]] - grid[y0[:, None], x0[None, :]]) * sx[None, :]
        bot = grid[y1[:, None], x0[None, :]] + (grid[y1[:, None], x1[None, :]] - grid[y1[:, None], x0[None, :]]) * sx[None, :]
        acc += w * (top + (bot - top) * sy[:, None])
    return (acc - acc.min()) / max(1e-6, float(acc.max() - acc.min()))


def height_to_normal(h, strength=4.2):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * (0.5 * strength)
    nz = np.ones_like(h, dtype=np.float32)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    rgb = np.stack([(-dx * inv * 0.5 + 0.5), (-dy * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_and_encode(name, albedo, normal, rough, tmp):
    specs = [
        (f"{name}_albedo", albedo, "srgb", "0.65"),
        (f"{name}_normal", normal, "linear", "0.55"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "0.80"),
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
        print(f"[pb-tex] {out.name}: {out.stat().st_size / (1024 * 1024):.2f} MiB ({oetf})", flush=True)

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(ex.map(encode_one, specs))


def ashlar(seed, base_rgb, mortar_rgb, row_h=128, block_w=384, rough_base=0.78, strength=4.8):
    n = tileable_fbm(SIZE, seed)
    sp = tileable_fbm(SIZE, seed + 1, octaves=(16, 32, 64, 128, 256, 512), weights=(0.18, 0.18, 0.18, 0.18, 0.16, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    row = yy // row_h
    ox = (row % 2) * (block_w // 2)
    mortar = ((yy % row_h) < 10) | (((xx + ox) % block_w) < 10)
    bid = ((row * 31) + ((xx + ox) // block_w) * 17) % 13
    bvar = (bid.astype(np.float32) / 12.0) - 0.5
    alb = np.stack([
        base_rgb[0] + 0.09 * bvar + 0.10 * sp - 0.05 * n,
        base_rgb[1] + 0.08 * bvar + 0.10 * sp - 0.04 * n,
        base_rgb[2] + 0.07 * bvar + 0.09 * sp - 0.04 * n,
    ], axis=-1)
    alb[mortar] = np.array(mortar_rgb, dtype=np.float32)
    h = 0.56 + 0.20 * sp + 0.10 * n
    h[mortar] = 0.14
    rough = np.clip(rough_base + 0.14 * sp + 0.06 * mortar.astype(np.float32), 0.45, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, strength), (rough * 255).astype(np.uint8)


def make_canton_granite():
    return ashlar(1201, (0.58, 0.55, 0.50), (0.36, 0.34, 0.31), row_h=128, block_w=384, rough_base=0.78, strength=4.8)


def make_canton_recess():
    return ashlar(1211, (0.45, 0.42, 0.39), (0.28, 0.27, 0.25), row_h=128, block_w=384, rough_base=0.84, strength=5.0)


def make_granite_coping():
    return ashlar(1221, (0.69, 0.66, 0.61), (0.48, 0.46, 0.43), row_h=256, block_w=512, rough_base=0.72, strength=3.8)


def make_deck_ballast():
    n = tileable_fbm(SIZE, 1231)
    st = tileable_fbm(SIZE, 1232, octaves=(32, 64, 128, 256, 512), weights=(0.2, 0.25, 0.25, 0.18, 0.12))
    rust = np.clip((n - 0.56) * 2.5, 0.0, 1.0)
    alb = np.stack([0.29 + 0.18 * st + 0.10 * rust, 0.27 + 0.17 * st + 0.04 * rust, 0.26 + 0.16 * st - 0.02 * rust], axis=-1)
    h = 0.25 + 0.65 * st + 0.10 * n
    rough = np.clip(0.84 + 0.12 * st, 0.65, 0.99)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 5.2), (rough * 255).astype(np.uint8)


def make_riveted_steel():
    n = tileable_fbm(SIZE, 1241)
    fine = tileable_fbm(SIZE, 1242, octaves=(32, 64, 128, 256, 512), weights=(0.25, 0.25, 0.2, 0.18, 0.12))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    px, py = xx % (SIZE // 4), yy % (SIZE // 4)
    seam = (px < 10) | (py < 10) | (px > SIZE // 4 - 10) | (py > SIZE // 4 - 10)
    rv = (((px > 26) & (px < 46)) | ((py > 26) & (py < 46))) & (np.abs((px % 64) - 32) < 9) & (np.abs((py % 64) - 32) < 9)
    rust = np.clip((n - 0.60) * 2.8, 0.0, 1.0)
    alb = np.stack([0.22 + 0.07 * n + 0.03 * fine, 0.25 + 0.07 * n + 0.03 * fine, 0.28 + 0.08 * n + 0.03 * fine], axis=-1)
    alb = alb * (1.0 - 0.55 * rust[..., None]) + np.array([0.40, 0.21, 0.12], dtype=np.float32) * (0.55 * rust[..., None])
    alb[seam] *= 0.68
    alb[rv] *= 1.14
    h = 0.50 + 0.08 * n + 0.06 * fine
    h[seam] -= 0.35
    h[rv] += 0.42
    rough = np.clip(0.46 + 0.22 * n + 0.18 * rust + 0.10 * fine, 0.25, 0.96)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.4), (rough * 255).astype(np.uint8)


def make_red_mill_brick():
    return ashlar(1251, (0.51, 0.22, 0.17), (0.65, 0.62, 0.57), row_h=64, block_w=192, rough_base=0.80, strength=4.6)


def make_weathered_concrete():
    n = tileable_fbm(SIZE, 1261)
    fine = tileable_fbm(SIZE, 1262, octaves=(32, 64, 128, 256, 512), weights=(0.2, 0.2, 0.2, 0.2, 0.2))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    joint = ((yy % 256) < 6) | ((xx % 512) < 6)
    alb = np.stack([0.59 + 0.10 * n + 0.04 * fine, 0.58 + 0.10 * n + 0.04 * fine, 0.54 + 0.09 * n + 0.04 * fine], axis=-1)
    alb[joint] *= 0.76
    h = 0.50 + 0.14 * n + 0.10 * fine
    h[joint] -= 0.28
    rough = np.clip(0.78 + 0.14 * n + 0.08 * fine, 0.52, 0.98)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 3.2), (rough * 255).astype(np.uint8)


def make_slate_roof():
    n = tileable_fbm(SIZE, 1271)
    fine = tileable_fbm(SIZE, 1272, octaves=(16, 32, 64, 128, 256), weights=(0.2, 0.2, 0.2, 0.2, 0.2))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    row = yy // 128
    ox = (row % 2) * 64
    band = (yy % 128).astype(np.float32) / 128.0
    gap = (((xx + ox) % 128) < 6) | (band < 0.06)
    svar = (((row * 31) + ((xx + ox) // 128) * 19) % 9).astype(np.float32) / 8.0 - 0.5
    alb = np.stack([0.21 + 0.06 * svar + 0.05 * fine - 0.03 * n, 0.23 + 0.06 * svar + 0.05 * fine - 0.02 * n, 0.28 + 0.07 * svar + 0.06 * fine - 0.02 * n], axis=-1)
    alb[gap] *= 0.52
    h = 0.35 + 0.45 * band + 0.12 * fine
    h[gap] = 0.10
    rough = np.clip(0.56 + 0.20 * n + 0.14 * fine, 0.35, 0.95)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 4.0), (rough * 255).astype(np.uint8)


def make_brownstone_trim():
    return ashlar(1281, (0.43, 0.29, 0.24), (0.31, 0.25, 0.21), row_h=128, block_w=384, rough_base=0.82, strength=4.6)


def make_sw_corridor_glass():
    n = tileable_fbm(SIZE, 1291)
    ripple = tileable_fbm(SIZE, 1292, octaves=(8, 16, 32, 64, 128), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    mullion = ((xx % 128) < 10) | ((yy % 256) < 14)
    alb = np.stack([0.16 + 0.08 * n + 0.04 * ripple, 0.22 + 0.09 * n + 0.04 * ripple, 0.28 + 0.11 * n + 0.04 * ripple], axis=-1)
    alb[mullion] = np.array([0.34, 0.36, 0.39], dtype=np.float32)
    h = 0.22 + 0.14 * ripple + 0.04 * n
    h[mullion] = 0.85 + 0.08 * n[mullion]
    rough = np.clip(0.14 + 0.12 * ripple + 0.06 * n, 0.08, 0.42)
    rough[mullion] = np.clip(0.52 + 0.16 * n[mullion], 0.40, 0.76)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 2.8), (rough * 255).astype(np.uint8)


def make_copper_patina():
    n = tileable_fbm(SIZE, 1301)
    fine = tileable_fbm(SIZE, 1302, octaves=(16, 32, 64, 128, 256), weights=(0.2, 0.2, 0.2, 0.2, 0.2))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    seam = (xx % 256) < 16
    oxide = np.clip(0.35 + 0.65 * n, 0.0, 1.0)
    alb = np.array([0.36, 0.25, 0.19], dtype=np.float32) * (1.0 - oxide[..., None]) + np.array([0.30, 0.50, 0.45], dtype=np.float32) * oxide[..., None] + 0.06 * (fine[..., None] - 0.5)
    alb[seam] *= 1.12
    h = 0.45 + 0.12 * n + 0.08 * fine
    h[seam] += 0.35
    rough = np.clip(0.45 + 0.35 * oxide + 0.10 * fine, 0.28, 0.94)
    return (np.clip(alb, 0, 1) * 255).astype(np.uint8), height_to_normal(h, 3.8), (rough * 255).astype(np.uint8)


FAMILIES = [
    ("pb_canton_granite", make_canton_granite),
    ("pb_canton_recess", make_canton_recess),
    ("pb_granite_coping", make_granite_coping),
    ("pb_deck_ballast", make_deck_ballast),
    ("pb_riveted_steel", make_riveted_steel),
    ("pb_red_mill_brick", make_red_mill_brick),
    ("pb_weathered_concrete", make_weathered_concrete),
    ("pb_slate_roof", make_slate_roof),
    ("pb_brownstone_trim", make_brownstone_trim),
    ("pb_sw_corridor_glass", make_sw_corridor_glass),
    ("pb_copper_patina", make_copper_patina),
]


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="pb-tex-") as tmp_s:
        tmp = Path(tmp_s)
        for name, fn in FAMILIES:
            alb, nrm, rgh = fn()
            save_and_encode(name, alb, nrm, rgh, tmp)
    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.ktx2")) / (1024 * 1024)
    print(f"[pb-tex] DONE: {len(FAMILIES) * 3} KTX2 maps totaling {total:.2f} MiB in {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()
