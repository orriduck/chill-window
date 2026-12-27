# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0"]
# ///
"""
Generate high-resolution 2048x2048 northern Maine PBR textures (albedo, normal, roughness)
and encode them into GPU-compressed Basis Universal UASTC KTX2 maps for the
`waterville-me-jackman-me` leg landmarks (`src/generated/lines/waterville-me-jackman-me/landmarks/`).

Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
Six real northern Maine material families (18 KTX2 maps):
  1. maine_granite_ashlar    -- quarried gray-pink Maine granite ashlar courses, chisel micro-relief & mossy mortar
  2. weathered_bridge_steel  -- riveted dark slate-blue / oxide weathered bridge steel plates & rain patina
  3. cedar_lumber_clapboard  -- weathered northern Maine white-cedar clapboard & sawn mill timber
  4. stacked_spruce_logs     -- cut spruce/fir log ends with annual rings & rough conifer bark stacks
  5. slate_shingle_roof      -- Monson blue-gray split slate roof courses with weathered mineral patina
  6. granite_cliff_lichen    -- glaciated Appalachian granite rock face with fissures, quartz & sage lichen
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src/generated/lines/waterville-me-jackman-me/landmarks"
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
        # Quintic smoothstep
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


def height_to_normal(h: np.ndarray, strength: float = 3.2) -> np.ndarray:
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
    """Save temporary PNGs and encode with UASTC + Zstd KTX2 (high fidelity, fast GPU decode)."""
    specs = [
        (f"{name}_albedo", albedo, "srgb", "1.4"),
        (f"{name}_normal", normal, "linear", "1.6"),
        (f"{name}_roughness", np.stack([rough, rough, rough], axis=-1), "linear", "1.8"),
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
        print(f"  [ktx2] {out.name:<38s} {kb:7.1f} KB ({kb/1024:.2f} MiB)")


def gen_maine_granite_ashlar(size: int):
    rng = np.random.default_rng(101)
    n1 = tileable_fbm(size, 101)
    n2 = tileable_fbm(size, 102, octaves=(16, 32, 64, 128, 256, 512), weights=(0.28, 0.24, 0.18, 0.14, 0.10, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows = 12
    cols = 6
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    fx_off = ((row_id % 2) * 0.5 + (row_id * 0.17)) % 1.0
    cx = (x * cols + fx_off) % cols
    col_id = np.floor(cx).astype(np.int32)
    fy = ry - np.floor(ry)
    fx = cx - np.floor(cx)

    # Irregular mortar lines perturbed by noise
    jitter = (n1 - 0.5) * 0.045
    jy = np.minimum(fy, 1.0 - fy) + jitter * 0.4
    jx = np.minimum(fx, 1.0 - fx) + jitter * 0.25
    mortar = np.clip(np.minimum(jy / 0.048, jx / 0.026), 0.0, 1.0)

    block_hash = ((row_id * 73 + col_id * 197) % 31) / 31.0
    chisel = 0.5 + 0.5 * np.sin((x * 160.0 + n2 * 6.0) * 2.0 * np.pi)
    h = mortar * (0.55 + 0.25 * n2 + 0.12 * n1 + 0.05 * chisel) + (1.0 - mortar) * (0.14 + 0.08 * n2)

    # Warm gray-pink Maine granite with quartz speckle & subtle mossy joints
    speck = (n2 > 0.72).astype(np.float32) * 0.09 - (n2 < 0.24).astype(np.float32) * 0.08
    base_r = 0.44 + 0.12 * block_hash + 0.14 * n1 + speck
    base_g = 0.42 + 0.10 * block_hash + 0.13 * n1 + speck
    base_b = 0.41 + 0.09 * block_hash + 0.12 * n1 + speck
    moss = (1.0 - mortar) * np.clip((n1 - 0.42) * 2.2, 0.0, 1.0)
    r = base_r * mortar + (0.24 + 0.05 * n2) * (1.0 - mortar) - 0.08 * moss
    g = base_g * mortar + (0.25 + 0.06 * n2) * (1.0 - mortar) + 0.04 * moss
    b = base_b * mortar + (0.23 + 0.05 * n2) * (1.0 - mortar) - 0.09 * moss

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.5)
    rough = np.clip((0.86 - 0.12 * n2 + 0.10 * (1.0 - mortar)) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_weathered_bridge_steel(size: int):
    n1 = tileable_fbm(size, 201)
    n2 = tileable_fbm(size, 202, octaves=(8, 16, 32, 64, 128, 256, 512), weights=(0.24, 0.20, 0.18, 0.14, 0.10, 0.08, 0.06))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    # Steel plate seams (4x4 plates) + double rivet rows along seams
    px = (x * 4.0) % 1.0
    py = (y * 4.0) % 1.0
    seam = np.minimum(np.minimum(px, 1.0 - px), np.minimum(py, 1.0 - py))
    seam_groove = np.clip(seam / 0.012, 0.0, 1.0)

    # Rivets along edges
    rx = ((x * 48.0) % 1.0) - 0.5
    ry = ((y * 48.0) % 1.0) - 0.5
    r_dist = np.sqrt(rx * rx + ry * ry)
    near_edge = ((px < 0.055) | (px > 0.945) | (py < 0.055) | (py > 0.945)) & (seam > 0.012)
    rivet = np.where(near_edge, np.clip(1.0 - (r_dist / 0.24) ** 2, 0.0, 1.0), 0.0)

    # Vertical rain-streaked rust patina
    streak = tileable_fbm(size, 203, octaves=(4, 8, 16, 32, 64), weights=(0.35, 0.25, 0.20, 0.12, 0.08))
    rust = np.clip((n1 * 0.6 + streak * 0.4 - 0.54) * 3.4 + rivet * 0.35, 0.0, 1.0)

    h = 0.5 * seam_groove + 0.12 * n2 + 0.38 * rivet
    # Dark slate-charcoal bridge paint blending into weathered iron oxide
    paint_r = 0.16 + 0.06 * n2
    paint_g = 0.19 + 0.06 * n2
    paint_b = 0.22 + 0.07 * n2
    rust_r = 0.38 + 0.12 * n2
    rust_g = 0.21 + 0.07 * n2
    rust_b = 0.14 + 0.05 * n2
    r = paint_r * (1.0 - rust) + rust_r * rust
    g = paint_g * (1.0 - rust) + rust_g * rust
    b = paint_b * (1.0 - rust) + rust_b * rust

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.2)
    rough = np.clip((0.52 + 0.34 * rust + 0.10 * n2 - 0.12 * rivet) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_cedar_lumber_clapboard(size: int):
    n1 = tileable_fbm(size, 301)
    n2 = tileable_fbm(size, 302, octaves=(16, 32, 64, 128, 256, 512), weights=(0.22, 0.20, 0.18, 0.16, 0.14, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    boards = 20
    by = y * boards
    board_id = np.floor(by).astype(np.int32)
    fy = by - np.floor(by)
    # Overlapping bevel clapboard profile + fine horizontal grain
    bevel = 0.25 + 0.65 * fy
    shadow_lip = np.clip(fy / 0.09, 0.0, 1.0)
    grain = 0.5 + 0.5 * np.sin((y * 280.0 + n1 * 18.0 + np.sin(x * 12.0 * np.pi) * 2.0) * np.pi)
    board_var = ((board_id * 37) % 13) / 13.0

    # Vertical butt joints staggered per course
    bx = (x * 4.0 + board_var) % 1.0
    joint = np.clip(np.minimum(bx, 1.0 - bx) / 0.008, 0.0, 1.0)

    h = (bevel * 0.65 + 0.20 * grain + 0.15 * n2) * shadow_lip * (0.4 + 0.6 * joint)

    # Warm weathered northern Maine cedar / spruce clapboard
    shade = (0.72 + 0.28 * shadow_lip) * (0.86 + 0.14 * grain) * (0.88 + 0.14 * board_var)
    r = (0.46 + 0.10 * n1) * shade
    g = (0.37 + 0.08 * n1) * shade
    b = (0.29 + 0.07 * n1) * shade

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.0)
    rough = np.clip((0.84 - 0.12 * grain + 0.10 * n2) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_stacked_spruce_logs(size: int):
    n1 = tileable_fbm(size, 401)
    n2 = tileable_fbm(size, 402, octaves=(16, 32, 64, 128, 256, 512), weights=(0.22, 0.20, 0.18, 0.16, 0.14, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    # Tightly stacked round spruce/fir log ends in hex packing
    rows = 10
    cols = 10
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    cx = (x * cols + (row_id % 2) * 0.5) % cols
    col_id = np.floor(cx).astype(np.int32)
    dy = (ry - np.floor(ry)) - 0.5
    dx = (cx - np.floor(cx)) - 0.5
    rad = np.sqrt(dx * dx + dy * dy) * 2.0  # 0 at center, 1 at rim
    log_var = ((row_id * 53 + col_id * 97) % 19) / 19.0
    log_r = 0.86 + 0.12 * log_var + (n1 - 0.5) * 0.06

    inside = rad < log_r
    bark_ring = (rad >= log_r - 0.11) & inside
    wood_core = rad < (log_r - 0.11)
    rings = 0.5 + 0.5 * np.sin((rad * 26.0 + n1 * 4.5 + log_var * 6.0) * np.pi)
    heart = np.clip(1.0 - rad / 0.45, 0.0, 1.0)

    h = np.where(inside, 0.55 + 0.25 * np.sqrt(np.clip(1.0 - (rad / np.maximum(log_r, 0.1)) ** 2, 0.0, 1.0)) + 0.14 * n2 + 0.06 * rings, 0.08 + 0.05 * n2)

    # Fresh sawn pale spruce heartwood + dark brown rough bark + deep gap shadow
    r = np.where(wood_core, 0.66 - 0.12 * heart - 0.10 * rings + 0.08 * n2, np.where(bark_ring, 0.23 + 0.08 * n2, 0.08 + 0.04 * n2))
    g = np.where(wood_core, 0.52 - 0.11 * heart - 0.09 * rings + 0.07 * n2, np.where(bark_ring, 0.17 + 0.06 * n2, 0.06 + 0.03 * n2))
    b = np.where(wood_core, 0.35 - 0.09 * heart - 0.07 * rings + 0.05 * n2, np.where(bark_ring, 0.12 + 0.05 * n2, 0.05 + 0.02 * n2))

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=6.5)
    rough = np.clip((np.where(wood_core, 0.78, 0.92) + 0.08 * (n2 - 0.5)) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_slate_shingle_roof(size: int):
    n1 = tileable_fbm(size, 501)
    n2 = tileable_fbm(size, 502, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.15, 0.12, 0.09))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    rows = 18
    cols = 14
    ry = y * rows
    row_id = np.floor(ry).astype(np.int32)
    cx = (x * cols + (row_id % 2) * 0.5) % cols
    col_id = np.floor(cx).astype(np.int32)
    fy = ry - np.floor(ry)
    fx = cx - np.floor(cx)

    tile_var = ((row_id * 41 + col_id * 83) % 23) / 23.0
    lap = np.clip(fy / 0.10, 0.0, 1.0)
    gap = np.clip(np.minimum(fx, 1.0 - fx) / 0.03, 0.0, 1.0)
    cleave = 0.5 + 0.5 * np.sin((y * 90.0 + n2 * 8.0) * np.pi)
    h = (0.30 + 0.50 * fy + 0.14 * n2 + 0.06 * cleave) * lap * (0.45 + 0.55 * gap)

    # Monson Maine blue-gray split slate with faint mineral & moss patina
    moss = np.clip((n1 - 0.62) * 2.4, 0.0, 1.0) * (1.0 - fy * 0.5)
    tone = (0.78 + 0.22 * lap) * (0.85 + 0.20 * tile_var)
    r = (0.20 + 0.06 * n2) * tone - 0.03 * moss
    g = (0.23 + 0.06 * n2) * tone + 0.05 * moss
    b = (0.27 + 0.07 * n2) * tone - 0.04 * moss

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.4)
    rough = np.clip((0.68 + 0.18 * n2 + 0.14 * moss - 0.08 * tile_var) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_granite_cliff_lichen(size: int):
    n1 = tileable_fbm(size, 601)
    n2 = tileable_fbm(size, 602, octaves=(8, 16, 32, 64, 128, 256, 512), weights=(0.26, 0.22, 0.18, 0.13, 0.10, 0.07, 0.04))
    n3 = tileable_fbm(size, 603, octaves=(4, 8, 16, 32), weights=(0.40, 0.30, 0.20, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    # Fractured diagonal granite strata & vertical frost cracks
    strata = np.abs(np.sin((y * 10.0 + x * 2.5 + n1 * 2.2) * np.pi))
    crack = np.clip(np.abs(np.sin((x * 7.0 - y * 1.8 + n3 * 2.4) * np.pi)) / 0.14, 0.0, 1.0)
    h = (0.45 * strata + 0.35 * n2 + 0.20 * n1) * (0.35 + 0.65 * crack)

    # Appalachian pale-gray granite + sage-green rock lichen + dark crevices
    lichen = np.clip((n3 - 0.58) * 3.0, 0.0, 1.0) * np.clip(crack, 0.0, 1.0)
    crev = 0.45 + 0.55 * crack
    r = (0.34 + 0.16 * n2 + 0.08 * strata) * crev * (1.0 - 0.35 * lichen) + 0.28 * lichen
    g = (0.35 + 0.15 * n2 + 0.08 * strata) * crev * (1.0 - 0.20 * lichen) + 0.35 * lichen
    b = (0.34 + 0.14 * n2 + 0.07 * strata) * crev * (1.0 - 0.45 * lichen) + 0.24 * lichen

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=7.0)
    rough = np.clip((0.88 - 0.10 * strata + 0.08 * lichen) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_kineo_red_mill_brick(size: int):
    """Historic Maine Central red kiln brick for Kennebec Valley mills & chimneys."""
    n1 = tileable_fbm(size, 701)
    n2 = tileable_fbm(size, 702, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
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
    brick_var = ((row_id * 59 + col_id * 113) % 29) / 29.0

    h = mortar * (0.58 + 0.24 * n2 + 0.12 * n1 + 0.06 * brick_var) + (1.0 - mortar) * (0.14 + 0.08 * n2)
    # Warm kiln-fired New England red-terracotta brick with lime mortar joints
    br_r = 0.48 + 0.16 * brick_var + 0.10 * n1 - 0.06 * n2
    br_g = 0.22 + 0.08 * brick_var + 0.06 * n1 - 0.03 * n2
    br_b = 0.17 + 0.06 * brick_var + 0.05 * n1 - 0.03 * n2
    r = br_r * mortar + (0.64 + 0.08 * n2) * (1.0 - mortar)
    g = br_g * mortar + (0.61 + 0.08 * n2) * (1.0 - mortar)
    b = br_b * mortar + (0.56 + 0.07 * n2) * (1.0 - mortar)

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.8)
    rough = np.clip((0.84 + 0.10 * n2 + 0.06 * (1.0 - mortar)) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def gen_hydro_weathered_concrete(size: int):
    """Board-formed weathered Maine hydroelectric dam concrete & masonry spillways."""
    n1 = tileable_fbm(size, 801)
    n2 = tileable_fbm(size, 802, octaves=(16, 32, 64, 128, 256, 512), weights=(0.24, 0.22, 0.18, 0.14, 0.12, 0.10))
    n3 = tileable_fbm(size, 803, octaves=(4, 8, 16, 32), weights=(0.40, 0.30, 0.20, 0.10))
    y = np.arange(size, dtype=np.float32)[:, None] / size
    x = np.arange(size, dtype=np.float32)[None, :] / size

    # Horizontal formwork board seams + tie-rod holes + vertical water seepage streaks
    by = (y * 16.0) % 1.0
    seam = np.clip(np.minimum(by, 1.0 - by) / 0.025, 0.0, 1.0)
    hx = ((x * 8.0) % 1.0) - 0.5
    hy = ((y * 8.0) % 1.0) - 0.5
    tie_hole = np.clip(np.sqrt(hx * hx + hy * hy) / 0.042, 0.0, 1.0)

    streak = np.clip((n3 * 0.65 + n1 * 0.35 - 0.48) * 2.6, 0.0, 1.0)
    h = (0.55 + 0.26 * n2 + 0.14 * n1) * (0.65 + 0.35 * seam) * (0.45 + 0.55 * tie_hole)

    base = 0.52 + 0.14 * n2 - 0.12 * streak
    r = base + 0.01 * n1 - 0.03 * streak
    g = base + 0.01 * n1 - 0.01 * streak
    b = base - 0.02 * n1 - 0.04 * streak

    albedo = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    normal = height_to_normal(h, strength=5.0)
    rough = np.clip((0.86 + 0.10 * n2 - 0.08 * streak) * 255.0, 0, 255).astype(np.uint8)
    return albedo, normal, rough


def main():
    import sys
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    generators = [
        ("maine_granite_ashlar", gen_maine_granite_ashlar),
        ("weathered_bridge_steel", gen_weathered_bridge_steel),
        ("cedar_lumber_clapboard", gen_cedar_lumber_clapboard),
        ("stacked_spruce_logs", gen_stacked_spruce_logs),
        ("slate_shingle_roof", gen_slate_shingle_roof),
        ("granite_cliff_lichen", gen_granite_cliff_lichen),
        ("kineo_red_mill_brick", gen_kineo_red_mill_brick),
        ("hydro_weathered_concrete", gen_hydro_weathered_concrete),
    ]
    total = 0
    with tempfile.TemporaryDirectory(prefix="cw-jackman-pbr-") as td:
        tmp = Path(td)
        for name, fn in generators:
            if only and name not in only:
                continue
            print(f"Generating 2048x2048 PBR set: {name}...")
            albedo, normal, rough = fn(SIZE)
            save_and_encode(name, albedo, normal, rough, tmp)
    for f in sorted(OUT_DIR.glob("*.ktx2")):
        total += f.stat().st_size
    print(f"\nTotal Jackman leg KTX2 PBR library: {total / (1024 * 1024):.2f} MiB across {len(list(OUT_DIR.glob('*.ktx2')))} files.")


if __name__ == "__main__":
    main()
