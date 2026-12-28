# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 New York / Connecticut NEC PBR textures
(albedo, normal, roughness) and encode them into GPU-compressed Basis Universal UASTC KTX2 maps
for the `penn-new-haven` leg landmarks (`src/generated/lines/penn-new-haven/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Ten authentic NYC / Westchester / CT shoreline material families (30 KTX2 maps, ~48-56 MiB):
  1. pnh_hellgate_steel   -- iconic Hell Gate Red riveted structural steel plates & oxide weathering
  2. pnh_granite_viaduct  -- dressed Westchester / Stony Creek granite ashlar (Hell Gate towers, piers)
  3. pnh_rail_steel       -- dark slate-charcoal riveted bridge & coastal catenary portal steel
  4. pnh_weathered_conc   -- brushed coastal concrete abutments, counterweights & seawalls
  5. pnh_deck_ballast     -- crushed granite railroad ballast & creosote deck ties
  6. pnh_red_brick        -- historic NYNH&H / Fairfield County red kiln brick masonry
  7. pnh_brownstone       -- warm NYC / Queens / Bronx Romanesque brownstone & terracotta
  8. pnh_clapboard_wood   -- classic CT shoreline painted ivory cedar clapboard siding
  9. pnh_slate_shingle    -- dark blue-gray New England architectural slate roof shingles
 10. pnh_coastal_riprap   -- Long Island Sound granite armor stone & tidal weathering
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
        sz = out.stat().st_size
        print(f"  wrote {out.name}: {sz / (1024 * 1024):.2f} MiB", flush=True)

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(ex.map(encode_one, specs))


def plate_steel(base_rgb, rust_rgb, seed: int, strength: float = 3.6):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 17, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    # Panel seams every 512 px + rivet rows
    px = xx % 512
    py = yy % 512
    seam = ((px < 6) | (py < 6)).astype(np.float32)
    riv_x = ((px > 18) & (px < 36) | (px > 476) & (px < 494)) & ((py % 32) > 10) & ((py % 32) < 22)
    riv_y = ((py > 18) & (py < 36) | (py > 476) & (py < 494)) & ((px % 32) > 10) & ((px % 32) < 22)
    rivet = (riv_x | riv_y).astype(np.float32)
    dx = (np.minimum(px % 32, 32 - (px % 32))) / 16.0
    dy = (np.minimum(py % 32, 32 - (py % 32))) / 16.0
    rivet_h = rivet * np.clip(1.0 - (dx * dx + dy * dy) * 0.45, 0.0, 1.0) * 0.35

    h = 0.55 + 0.16 * (n1 - 0.5) + 0.12 * (n2 - 0.5) - 0.28 * seam + rivet_h
    rust = np.clip((n1 * 0.65 + n2 * 0.35 - 0.58) * 3.0 + seam * 0.35, 0.0, 1.0)
    base = np.array(base_rgb, dtype=np.float32)
    rc = np.array(rust_rgb, dtype=np.float32)
    albedo = base[None, None, :] * (0.82 + 0.32 * n1[:, :, None])
    albedo = albedo * (1.0 - 0.65 * rust[:, :, None]) + rc[None, None, :] * (0.65 * rust[:, :, None])
    albedo *= (1.0 - 0.22 * seam[:, :, None])
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(115.0 + 70.0 * rust + 35.0 * n2 + 25.0 * seam, 65, 240).astype(np.uint8)
    return albedo, height_to_normal(h, strength), rough


def ashlar_stone(base_rgb, mortar_rgb, seed: int, rows: int = 8, cols: int = 4, strength: float = 4.2):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 29, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    rh = SIZE // rows
    cw = SIZE // cols
    row_id = yy // rh
    x_shift = (xx + (row_id % 2) * (cw // 2)) % SIZE
    col_id = x_shift // cw
    ry = yy % rh
    rx = x_shift % cw
    mortar = ((ry < 10) | (ry > rh - 6) | (rx < 10) | (rx > cw - 6)).astype(np.float32)

    rng = np.random.default_rng(seed + 101)
    block_val = rng.uniform(0.84, 1.15, size=(rows, cols)).astype(np.float32)
    bvar = block_val[row_id % rows, col_id % cols]
    h = 0.62 * bvar + 0.18 * (n1 - 0.5) + 0.16 * (n2 - 0.5) - 0.42 * mortar
    base = np.array(base_rgb, dtype=np.float32)
    mc = np.array(mortar_rgb, dtype=np.float32)
    albedo = base[None, None, :] * bvar[:, :, None] * (0.84 + 0.30 * n2[:, :, None])
    albedo = albedo * (1.0 - mortar[:, :, None]) + mc[None, None, :] * mortar[:, :, None]
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(185.0 + 42.0 * n1 + 25.0 * mortar, 130, 250).astype(np.uint8)
    return albedo, height_to_normal(h, strength), rough


def brushed_concrete(seed: int):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 19, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    form_line = ((yy % 256) < 4).astype(np.float32)
    streak = tileable_fbm(SIZE, seed + 73, octaves=(4, 16, 64), weights=(0.5, 0.3, 0.2))
    streak = np.repeat(streak[:1, :], SIZE, axis=0) * 0.45 + n1 * 0.55
    h = 0.55 + 0.16 * (n1 - 0.5) + 0.18 * (n2 - 0.5) - 0.18 * form_line
    base = np.array([168, 162, 152], dtype=np.float32)
    albedo = base[None, None, :] * (0.78 + 0.34 * streak[:, :, None]) * (1.0 - 0.12 * form_line[:, :, None])
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(190.0 + 45.0 * n2, 140, 248).astype(np.uint8)
    return albedo, height_to_normal(h, 2.8), rough


def deck_ballast(seed: int):
    n1 = tileable_fbm(SIZE, seed, octaves=(16, 32, 64, 128, 256), weights=(0.25, 0.25, 0.2, 0.15, 0.15))
    n2 = tileable_fbm(SIZE, seed + 41, octaves=(64, 128, 256), weights=(0.4, 0.35, 0.25))
    yy, _ = np.mgrid[0:SIZE, 0:SIZE]
    tie = ((yy % 128) < 42).astype(np.float32)
    stone = np.array([96, 92, 86], dtype=np.float32)[None, None, :] * (0.62 + 0.72 * n2[:, :, None])
    wood = np.array([58, 44, 34], dtype=np.float32)[None, None, :] * (0.74 + 0.40 * n1[:, :, None])
    albedo = stone * (1.0 - tie[:, :, None] * 0.85) + wood * (tie[:, :, None] * 0.85)
    h = 0.45 * n2 + 0.35 * n1 + 0.24 * tie
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(212.0 + 32.0 * (n2 - 0.5) - 18.0 * tie, 165, 252).astype(np.uint8)
    return albedo, height_to_normal(h, 4.8), rough


def clapboard_siding(seed: int):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 13, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, _ = np.mgrid[0:SIZE, 0:SIZE]
    plank = (yy % 128) / 128.0
    edge = ((yy % 128) < 6).astype(np.float32)
    h = 0.42 + 0.34 * plank - 0.22 * edge + 0.08 * (n2 - 0.5)
    base = np.array([224, 218, 206], dtype=np.float32)
    albedo = base[None, None, :] * (0.86 + 0.18 * plank[:, :, None] + 0.08 * (n1[:, :, None] - 0.5))
    albedo *= (1.0 - 0.26 * edge[:, :, None])
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(162.0 + 38.0 * n1 + 20.0 * edge, 120, 235).astype(np.uint8)
    return albedo, height_to_normal(h, 3.2), rough


def slate_shingles(seed: int):
    n1 = tileable_fbm(SIZE, seed)
    n2 = tileable_fbm(SIZE, seed + 37, octaves=(16, 32, 64, 128, 256), weights=(0.3, 0.25, 0.2, 0.15, 0.1))
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    rh = 128
    cw = 128
    row = yy // rh
    xs = (xx + (row % 2) * (cw // 2)) % SIZE
    col = xs // cw
    ry = (yy % rh) / float(rh)
    gap = (((xs % cw) < 5) | ((yy % rh) < 6)).astype(np.float32)
    rng = np.random.default_rng(seed + 55)
    tvar = rng.uniform(0.82, 1.18, size=(SIZE // rh, SIZE // cw)).astype(np.float32)
    tv = tvar[row % (SIZE // rh), col % (SIZE // cw)]
    base = np.array([56, 62, 72], dtype=np.float32)
    albedo = base[None, None, :] * tv[:, :, None] * (0.84 + 0.24 * n2[:, :, None]) * (1.0 - 0.35 * gap[:, :, None])
    h = 0.38 + 0.26 * ry + 0.14 * tv - 0.30 * gap + 0.08 * (n2 - 0.5)
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(148.0 + 48.0 * n1 + 20.0 * gap, 100, 235).astype(np.uint8)
    return albedo, height_to_normal(h, 3.8), rough


def coastal_riprap(seed: int):
    n1 = tileable_fbm(SIZE, seed, octaves=(8, 16, 32, 64, 128), weights=(0.30, 0.28, 0.20, 0.14, 0.08))
    n2 = tileable_fbm(SIZE, seed + 61, octaves=(32, 64, 128, 256), weights=(0.30, 0.30, 0.22, 0.18))
    boulder = np.abs(n1 - 0.5) * 2.0
    crevice = np.clip((0.28 - boulder) * 3.5, 0.0, 1.0)
    base = np.array([124, 120, 114], dtype=np.float32)
    algae = np.array([62, 72, 54], dtype=np.float32)
    albedo = base[None, None, :] * (0.68 + 0.52 * n2[:, :, None])
    albedo = albedo * (1.0 - 0.55 * crevice[:, :, None]) + algae[None, None, :] * (0.55 * crevice[:, :, None])
    h = 0.35 + 0.52 * boulder + 0.20 * (n2 - 0.5) - 0.32 * crevice
    albedo = np.clip(albedo, 0, 255).astype(np.uint8)
    rough = np.clip(175.0 + 55.0 * n1 + 25.0 * crevice, 120, 250).astype(np.uint8)
    return albedo, height_to_normal(h, 5.2), rough


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    families = [
        ("pnh_hellgate_steel", lambda: plate_steel([126, 58, 48], [88, 44, 34], 1101, 3.8)),
        ("pnh_granite_viaduct", lambda: ashlar_stone([146, 138, 128], [92, 86, 78], 1202, rows=8, cols=4, strength=4.3)),
        ("pnh_rail_steel", lambda: plate_steel([64, 72, 80], [92, 52, 36], 1303, 3.6)),
        ("pnh_weathered_conc", lambda: brushed_concrete(1404)),
        ("pnh_deck_ballast", lambda: deck_ballast(1505)),
        ("pnh_red_brick", lambda: ashlar_stone([142, 68, 52], [176, 168, 152], 1606, rows=16, cols=8, strength=3.9)),
        ("pnh_brownstone", lambda: ashlar_stone([128, 86, 68], [88, 66, 56], 1707, rows=10, cols=5, strength=4.1)),
        ("pnh_clapboard_wood", lambda: clapboard_siding(1808)),
        ("pnh_slate_shingle", lambda: slate_shingles(1909)),
        ("pnh_coastal_riprap", lambda: coastal_riprap(2010)),
    ]
    with tempfile.TemporaryDirectory(prefix="pnh-tex-") as td:
        tmp = Path(td)
        for name, fn in families:
            print(f"Generating {name} ({SIZE}x{SIZE})...", flush=True)
            a, n, r = fn()
            save_and_encode(name, a, n, r, tmp)

    ktx_files = sorted(OUT_DIR.glob("*.ktx2"))
    total_mb = sum(f.stat().st_size for f in ktx_files) / (1024 * 1024)
    print(f"Done: {len(ktx_files)} KTX2 maps, {total_mb:.2f} MiB ({100.0 * total_mb / 120.0:.2f}% of 120 MiB)")


if __name__ == "__main__":
    main()
