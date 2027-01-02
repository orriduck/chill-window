#!/usr/bin/env python3
"""
Generate compact, seamlessly tileable PBR texture sets (Albedo, Metallic-Roughness, Normal)
and crisp 1024x512 Icelandic Nordic minimal enamel signage / departure / timetable / clock
atlases for `reykjavik_station_hero.glb` and `hofn_station_halt.glb`.

Usage:
  python3 tools/asset-studio/generate-iceland-textures.py <out_dir>
"""

from __future__ import annotations

import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# ── Vectorized Periodic Value Noise & Normal Map Baking ─────────────────────

def periodic_noise(size: int, freq_x: int, freq_y: int, seed: int) -> np.ndarray:
    """Seamlessly tileable smooth value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)

    ys = np.linspace(0.0, freq_y, size, endpoint=False, dtype=np.float32)
    xs = np.linspace(0.0, freq_x, size, endpoint=False, dtype=np.float32)
    x0 = np.floor(xs).astype(np.int32) % freq_x
    y0 = np.floor(ys).astype(np.int32) % freq_y
    x1 = (x0 + 1) % freq_x
    y1 = (y0 + 1) % freq_y

    tx = xs - np.floor(xs)
    ty = ys - np.floor(ys)
    sx = tx * tx * (3.0 - 2.0 * tx)
    sy = ty * ty * (3.0 - 2.0 * ty)

    c00 = grid[y0[:, None], x0[None, :]]
    c10 = grid[y0[:, None], x1[None, :]]
    c01 = grid[y1[:, None], x0[None, :]]
    c11 = grid[y1[:, None], x1[None, :]]

    top = c00 + (c10 - c00) * sx[None, :]
    bot = c01 + (c11 - c01) * sx[None, :]
    return top + (bot - top) * sy[:, None]


def fbm(size: int, octaves: list[tuple[int, int, float]], seed_base: int) -> np.ndarray:
    acc = np.zeros((size, size), dtype=np.float32)
    w_sum = 0.0
    for idx, (fx, fy, w) in enumerate(octaves):
        acc += periodic_noise(size, fx, fy, seed_base + idx * 97) * w
        w_sum += w
    return acc / max(w_sum, 1e-6)


def height_to_normal(height: np.ndarray, strength: float = 2.4) -> np.ndarray:
    """Convert periodic height field to tangent-space OpenGL normal map (RGB uint8)."""
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    dz = np.ones_like(height, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8)
    nx = dx * inv_len * 0.5 + 0.5
    ny = dy * inv_len * 0.5 + 0.5
    nz = dz * inv_len * 0.5 + 0.5
    rgb = np.stack([nx, ny, nz], axis=-1)
    return np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)


def save_pbr_set(
    out_dir: str,
    prefix: str,
    albedo: np.ndarray,
    roughness: np.ndarray,
    metallic: np.ndarray,
    height: np.ndarray,
    normal_strength: float = 2.4,
) -> None:
    """Write `<prefix>_albedo.png`, `<prefix>_mr.png` (G=rough, B=metal), `<prefix>_normal.png`."""
    alb_u8 = np.clip(albedo * 255.0 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(alb_u8).save(os.path.join(out_dir, f"{prefix}_albedo.png"), optimize=True)

    r_u8 = np.clip(roughness * 255.0 + 0.5, 0, 255).astype(np.uint8)
    m_u8 = np.clip(metallic * 255.0 + 0.5, 0, 255).astype(np.uint8)
    ao_u8 = np.full_like(r_u8, 255, dtype=np.uint8)
    mr = np.stack([ao_u8, r_u8, m_u8], axis=-1)
    Image.fromarray(mr).save(os.path.join(out_dir, f"{prefix}_mr.png"), optimize=True)

    nrm = height_to_normal(height, strength=normal_strength)
    Image.fromarray(nrm).save(os.path.join(out_dir, f"{prefix}_normal.png"), optimize=True)


def generate_pbr_library(out_dir: str) -> None:
    # ── 1. Volcanic Coursed Basalt Stone (256x256, ~2.0 m tile) ──────────────
    s = 256
    u = np.linspace(0.0, 1.0, s, endpoint=False, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, s, endpoint=False, dtype=np.float32)[:, None]

    rows = 6
    cols = 3
    row_idx = np.floor(v * rows).astype(np.int32)
    u_shift = (u + (row_idx % 2) * 0.5 / cols) % 1.0
    col_idx = np.floor(u_shift * cols).astype(np.int32)

    fu = (u_shift * cols) % 1.0
    fv = (v * rows) % 1.0
    seam_u = np.minimum(fu, 1.0 - fu)
    seam_v = np.minimum(fv, 1.0 - fv)
    mortar = np.clip(1.0 - np.minimum(seam_u * 26.0, seam_v * 18.0), 0.0, 1.0)

    rng = np.random.default_rng(101)
    block_tone = rng.uniform(0.84, 1.12, size=(rows, cols)).astype(np.float32)[row_idx, col_idx]
    block_depth = rng.uniform(0.75, 1.0, size=(rows, cols)).astype(np.float32)[row_idx, col_idx]

    macro = fbm(s, [(4, 4, 0.5), (10, 10, 0.35), (24, 24, 0.15)], 110)
    pores = periodic_noise(s, 64, 64, 140)
    streaks = fbm(s, [(32, 4, 0.65), (12, 2, 0.35)], 160)

    # Neutral bright volcanic basalt texture (multiplied by vertex color tint in shader/Cycles)
    base = (0.72 * block_tone + 0.16 * macro + 0.09 * pores - 0.14 * streaks - 0.34 * mortar)
    base = np.clip(base, 0.18, 0.98)
    # Subtle cool volcanic blue-grey mineral variation + tiny moss hint in deep mortar
    albedo = np.stack([
        base * 0.96,
        base * 0.98 + mortar * 0.025,
        base * 1.02,
    ], axis=-1)
    rough = np.clip(0.80 + 0.10 * pores - 0.14 * streaks + 0.12 * mortar, 0.56, 0.96)
    metal = np.full((s, s), 0.02, dtype=np.float32)
    height = (0.65 * block_depth + 0.22 * macro + 0.13 * pores) * (1.0 - 0.85 * mortar)
    save_pbr_set(out_dir, "basalt", albedo, rough, metal, height, normal_strength=4.2)

    # ── 2. Matte Charcoal Standing-Seam Roof Metal (256x256, ~2.0 m tile) ───
    ribs = 4.0
    phase = (u * ribs) % 1.0
    dist_rib = np.minimum(phase, 1.0 - phase)
    rib_profile = np.clip(1.0 - dist_rib * 28.0, 0.0, 1.0)
    rib_bevel = np.clip(1.0 - dist_rib * 14.0, 0.0, 1.0)
    oil_can = np.sin(phase * math.pi) * 0.08 + fbm(s, [(4, 8, 0.6), (16, 32, 0.4)], 210) * 0.07
    rain_streak = fbm(s, [(48, 3, 0.7), (16, 2, 0.3)], 240)
    grain = periodic_noise(s, 64, 64, 260)

    c = np.clip(0.84 + 0.08 * rib_profile - 0.09 * (rib_bevel - rib_profile) - 0.10 * rain_streak + 0.04 * grain, 0.55, 0.98)
    albedo = np.stack([c * 0.96, c * 0.98, c * 1.02], axis=-1)
    rough = np.clip(0.42 + 0.11 * rain_streak + 0.05 * grain - 0.06 * rib_profile, 0.28, 0.64)
    metal = np.clip(0.56 - 0.08 * rain_streak + 0.08 * rib_profile, 0.38, 0.72)
    height = 0.72 * rib_profile + 0.18 * rib_bevel + oil_can + 0.03 * grain
    save_pbr_set(out_dir, "standing_seam", albedo, rough, metal, height, normal_strength=3.6)

    # ── 3. Warm Oiled Nordic Cedar / Larch Slats (256x256, ~1.6 m tile) ─────
    slats = 8
    slat_idx = np.floor(u * slats).astype(np.int32)
    fu_s = (u * slats) % 1.0
    gap = np.clip(1.0 - np.minimum(fu_s, 1.0 - fu_s) * 24.0, 0.0, 1.0)

    rng_w = np.random.default_rng(303)
    slat_tone = rng_w.uniform(0.84, 1.10, size=(slats,)).astype(np.float32)[slat_idx]
    warp = fbm(s, [(6, 2, 0.6), (14, 4, 0.4)], 320)
    wood_grain = 0.5 + 0.5 * np.sin((u * 68.0 + warp * 4.2) * 2.0 * math.pi)
    fine_fiber = periodic_noise(s, 64, 12, 350)

    lum = np.clip((0.76 * slat_tone + 0.11 * wood_grain + 0.06 * fine_fiber) * (1.0 - 0.62 * gap), 0.16, 0.98)
    # Warm Nordic oiled larch/cedar base tint (still allows vertex color warmth modulation)
    albedo = np.stack([
        np.clip(lum * 1.04, 0.0, 1.0),
        np.clip(lum * 0.92, 0.0, 1.0),
        np.clip(lum * 0.78, 0.0, 1.0),
    ], axis=-1)
    rough = np.clip(0.50 + 0.10 * wood_grain + 0.06 * fine_fiber + 0.25 * gap, 0.38, 0.88)
    metal = np.zeros((s, s), dtype=np.float32)
    height = (0.72 + 0.12 * wood_grain + 0.05 * fine_fiber) * (1.0 - 0.82 * gap)
    save_pbr_set(out_dir, "nordic_cedar", albedo, rough, metal, height, normal_strength=3.0)

    # ── 4. Platform Basalt / Concrete Paving (256x256, ~2.4 m tile) ─────────
    grid_n = 4
    pu = (u * grid_n) % 1.0
    pv = (v * grid_n) % 1.0
    joint = np.clip(1.0 - np.minimum(np.minimum(pu, 1.0 - pu), np.minimum(pv, 1.0 - pv)) * 42.0, 0.0, 1.0)
    grit = periodic_noise(s, 64, 64, 410)
    damp = fbm(s, [(3, 3, 0.55), (7, 7, 0.30), (15, 15, 0.15)], 430)
    puddle = np.clip((damp - 0.54) * 3.2, 0.0, 1.0)

    c = np.clip(0.86 + 0.08 * grit - 0.12 * puddle - 0.28 * joint, 0.35, 0.98)
    albedo = np.stack([c, c, np.clip(c * 1.01, 0.0, 1.0)], axis=-1)
    rough = np.clip(0.80 + 0.08 * grit - 0.44 * puddle + 0.10 * joint, 0.24, 0.94)
    metal = np.zeros((s, s), dtype=np.float32)
    height = (0.5 + 0.16 * grit * (1.0 - 0.65 * puddle)) - 0.42 * joint
    save_pbr_set(out_dir, "platform_paving", albedo, rough, metal, height, normal_strength=2.6)

    # ── 5. Icelandic Corrugated Iron Accent (256x256, ~1.2 m tile) ──────────
    waves = 12.0
    sine = 0.5 + 0.5 * np.sin(u * waves * 2.0 * math.pi)
    wash = fbm(s, [(24, 4, 0.6), (8, 2, 0.4)], 510)
    grit_m = periodic_noise(s, 64, 64, 530)

    c = np.clip(0.86 + 0.09 * sine - 0.09 * wash + 0.03 * grit_m, 0.62, 0.99)
    albedo = np.stack([c, c, c], axis=-1)
    rough = np.clip(0.38 + 0.12 * wash + 0.04 * grit_m, 0.26, 0.58)
    metal = np.clip(0.46 - 0.06 * wash, 0.32, 0.58)
    height = 0.78 * sine + 0.04 * grit_m
    save_pbr_set(out_dir, "corrugated_iron", albedo, rough, metal, height, normal_strength=4.5)

    # ── 6. Dark Powder-Coated Nordic Steel (128x128) ────────────────────────
    s2 = 128
    brush = fbm(s2, [(4, 48, 0.65), (8, 16, 0.35)], 610)
    grit2 = periodic_noise(s2, 32, 32, 620)
    c2 = np.clip(0.86 + 0.08 * brush + 0.04 * grit2, 0.70, 0.98)
    albedo2 = np.stack([c2 * 0.96, c2 * 0.98, c2 * 1.02], axis=-1)
    rough2 = np.clip(0.34 + 0.09 * brush + 0.04 * grit2, 0.24, 0.48)
    metal2 = np.full((s2, s2), 0.76, dtype=np.float32)
    height2 = 0.5 + 0.12 * brush + 0.05 * grit2
    save_pbr_set(out_dir, "dark_steel", albedo2, rough2, metal2, height2, normal_strength=1.4)

    # ── 7. Wind-Sculpted Snow Drift (128x128) ───────────────────────────────
    drift = fbm(s2, [(3, 12, 0.55), (8, 24, 0.30), (24, 24, 0.15)], 710)
    sparkle = periodic_noise(s2, 64, 64, 730)
    trough = np.clip(0.45 - drift, 0.0, 0.45)
    albedo_s = np.stack([
        np.clip(0.95 - 0.16 * trough + 0.04 * sparkle, 0.72, 1.0),
        np.clip(0.97 - 0.10 * trough + 0.03 * sparkle, 0.78, 1.0),
        np.clip(1.00 - 0.02 * trough + 0.02 * sparkle, 0.86, 1.0),
    ], axis=-1)
    rough_s = np.where(sparkle > 0.86, 0.24, np.clip(0.74 + 0.12 * drift, 0.62, 0.90)).astype(np.float32)
    metal_s = np.zeros((s2, s2), dtype=np.float32)
    height_s = 0.72 * drift + 0.12 * sparkle
    save_pbr_set(out_dir, "snow_drift", albedo_s, rough_s, metal_s, height_s, normal_strength=2.2)

    # ── 8. Interior Pale Acoustic Concrete / Birch Wall (128x128) ──────────
    u2 = np.linspace(0.0, 1.0, s2, endpoint=False, dtype=np.float32)[None, :]
    flute = 0.5 + 0.5 * np.sin(u2 * 16.0 * 2.0 * math.pi)
    noise_i = fbm(s2, [(6, 6, 0.6), (24, 24, 0.4)], 810)
    ci = np.clip(0.88 + 0.05 * flute + 0.05 * noise_i, 0.74, 0.98)
    albedo_i = np.stack([ci * 1.01, ci * 0.99, ci * 0.94], axis=-1)
    rough_i = np.clip(0.68 + 0.10 * noise_i, 0.58, 0.84)
    metal_i = np.zeros((s2, s2), dtype=np.float32)
    height_i = 0.5 + 0.15 * flute + 0.08 * noise_i
    save_pbr_set(out_dir, "interior_birch", albedo_i, rough_i, metal_i, height_i, normal_strength=1.4)


# ── Crisp Minimal Nordic Signage, Departure Board & Clock Atlas (1024x512) ──

SANS_BOLD = [
    ("/System/Library/Fonts/Avenir Next.ttc", 0),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 1),
    ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 0),
]
SANS_DEMI = [
    ("/System/Library/Fonts/Avenir Next.ttc", 2),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 10),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 1),
]
SANS_REG = [
    ("/System/Library/Fonts/Avenir Next.ttc", 7),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", 0),
]
MONO_BOLD = [
    ("/System/Library/Fonts/Menlo.ttc", 1),
    ("/System/Library/Fonts/Courier.ttc", 1),
]


def load_font(candidates: list[tuple[str, int]], size: int) -> ImageFont.FreeTypeFont:
    for path, idx in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size, index=idx)
            except Exception:
                continue
    return ImageFont.load_default()


def draw_centered(draw: ImageDraw.ImageDraw, box, text: str, font, fill, y_offset=0):
    x0, y0, x1, y1 = box
    tb = draw.textbbox((0, 0), text, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tx = x0 + (x1 - x0 - tw) / 2 - tb[0]
    ty = y0 + (y1 - y0 - th) / 2 - tb[1] + y_offset
    draw.text((tx, ty), text, font=font, fill=fill)


def draw_nordic_rail_emblem(d: ImageDraw.ImageDraw, cx: int, cy: int, r: int, accent, fg):
    """Minimal geometric Icelandic rail / compass emblem."""
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=fg, width=4)
    # Minimal double-rail chevron inside circle
    d.line([(cx - int(r * 0.48), cy + int(r * 0.48)), (cx - int(r * 0.14), cy - int(r * 0.50))], fill=fg, width=5)
    d.line([(cx + int(r * 0.48), cy + int(r * 0.48)), (cx + int(r * 0.14), cy - int(r * 0.50))], fill=fg, width=5)
    for dy, hw in ((-int(r * 0.22), 0.26), (int(r * 0.06), 0.36), (int(r * 0.34), 0.46)):
        d.line([(cx - int(r * hw), cy + dy), (cx + int(r * hw), cy + dy)], fill=accent, width=4)


def draw_station_atlas(
    out_path: str,
    title: str,
    subtitle: str,
    accent: tuple[int, int, int],
    track_label: str,
    wayfinding: str,
    weather_tag: str,
    departures: list[tuple[str, str, str]],
    route_stops: list[str],
    active_stop: str,
) -> None:
    W, H = 1024, 512
    BASALT = (21, 25, 31)
    BASALT_DEEP = (14, 17, 22)
    WHITE = (246, 248, 250)
    MUTED = (166, 176, 188)
    AMBER = (255, 196, 86)
    AMBER_DIM = (212, 152, 62)
    PAPER = (242, 240, 234)
    INK = (24, 28, 34)
    CRIMSON = (204, 46, 48)

    img = Image.new("RGB", (W, H), BASALT)
    d = ImageDraw.Draw(img)

    # ── Cell A: Main Exterior & Platform Minimal Enamel Sign [0..1024, 0..150] ──
    d.rectangle([0, 0, 1024, 150], fill=BASALT)
    d.rectangle([0, 134, 1024, 150], fill=accent)
    d.rectangle([10, 10, 1014, 126], outline=(58, 66, 76), width=2)
    draw_nordic_rail_emblem(d, 76, 68, 38, accent, WHITE)

    f_title = load_font(SANS_BOLD, 78)
    f_sub = load_font(SANS_DEMI, 21)
    f_tag = load_font(SANS_BOLD, 24)

    d.text((144, 24), title, font=f_title, fill=WHITE)
    d.line([(720, 26), (720, 112)], fill=(64, 74, 86), width=2)
    d.text((746, 34), subtitle, font=f_tag, fill=WHITE)
    d.text((746, 72), f"{track_label}   ·   ÍSLAND", font=f_sub, fill=MUTED)

    # ── Cell B: Hanging / Alcove Double-Sided Enamel Sign [0..512, 150..310] ──
    d.rectangle([0, 150, 512, 310], fill=BASALT_DEEP)
    d.rectangle([0, 294, 512, 310], fill=accent)
    d.rectangle([10, 160, 502, 286], outline=(58, 66, 76), width=2)
    draw_centered(d, (16, 166, 496, 246), title, load_font(SANS_BOLD, 66), WHITE, y_offset=2)
    draw_centered(d, (16, 248, 496, 282), f"{track_label}   ·   {subtitle}", load_font(SANS_DEMI, 19), MUTED)

    # ── Cell C: Heated Waiting Hall Amber LED Departure Board [512..1024, 150..310] ──
    d.rectangle([512, 150, 1024, 310], fill=(10, 13, 17))
    d.rectangle([520, 158, 1016, 302], outline=(48, 56, 66), width=3)
    d.rectangle([520, 158, 1016, 194], fill=(24, 30, 38))
    d.rectangle([520, 194, 1016, 197], fill=accent)
    d.text((536, 165), "BROTTFÖR  ·  DEPARTURES", font=load_font(SANS_BOLD, 18), fill=WHITE)
    d.text((840, 166), weather_tag, font=load_font(MONO_BOLD, 15), fill=AMBER)

    f_led_t = load_font(MONO_BOLD, 18)
    f_led_d = load_font(SANS_DEMI, 18)
    f_led_p = load_font(MONO_BOLD, 16)
    ry = 205
    for dep_time, dep_dest, dep_plat in departures:
        d.text((536, ry), dep_time, font=f_led_t, fill=AMBER)
        d.text((612, ry - 1), dep_dest, font=f_led_d, fill=(255, 232, 172))
        d.text((920, ry + 1), dep_plat, font=f_led_p, fill=AMBER_DIM)
        d.line([(534, ry + 22), (1002, ry + 22)], fill=(26, 32, 40), width=1)
        ry += 24

    # ── Cell D: Timetable & Wayfinding Kiosk Poster [0..512, 310..512] ──
    d.rectangle([0, 310, 512, 512], fill=PAPER)
    d.rectangle([8, 318, 504, 504], outline=BASALT, width=3)
    d.rectangle([8, 318, 504, 366], fill=BASALT)
    d.rectangle([8, 366, 504, 372], fill=accent)
    d.text((24, 329), f"{title}   ·   ÁÆTLUN / TIMETABLE", font=load_font(SANS_BOLD, 21), fill=WHITE)

    # Schematic horizontal North Atlantic line diagram
    ly = 408
    x_start, x_end = 44, 468
    d.line([(x_start, ly), (x_end, ly)], fill=BASALT, width=4)
    n_stops = len(route_stops)
    f_stop = load_font(SANS_DEMI, 14)
    f_stop_b = load_font(SANS_BOLD, 15)
    for i, stop in enumerate(route_stops):
        sx = x_start + (x_end - x_start) * i / max(1, n_stops - 1)
        is_act = stop.upper() == active_stop.upper()
        rad = 8 if is_act else 5
        d.ellipse([sx - rad, ly - rad, sx + rad, ly + rad], fill=accent if is_act else PAPER, outline=BASALT, width=3)
        draw_centered(d, (sx - 44, ly + 12, sx + 44, ly + 32), stop, f_stop_b if is_act else f_stop, accent if is_act else INK)

    d.line([(24, 452), (488, 452)], fill=(196, 192, 184), width=2)
    d.text((24, 462), "UPPHITAÐUR BIÐSALUR  ·  HEATED WAITING HALL", font=load_font(SANS_BOLD, 15), fill=INK)
    # Crisp vector arrow before wayfinding text (zero missing-glyph tofu)
    ax, ay = 26, 489
    d.line([(ax, ay), (ax + 12, ay)], fill=accent, width=2)
    d.polygon([(ax + 14, ay), (ax + 9, ay - 4), (ax + 9, ay + 4)], fill=accent)
    d.text((46, 481), wayfinding, font=load_font(SANS_DEMI, 14), fill=accent)

    # ── Cell E: Minimalist Nordic Station Clock Dial [512..714, 310..512] ──
    d.rectangle([512, 310, 714, 512], fill=BASALT_DEEP)
    cx, cy, r = 613, 411, 86
    d.ellipse([cx - r - 5, cy - r - 5, cx + r + 5, cy + r + 5], fill=(42, 48, 56))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(248, 248, 246), outline=INK, width=3)
    for m in range(60):
        ang = math.radians(m * 6 - 90)
        is_hr = (m % 5 == 0)
        r0 = r - (16 if is_hr else 8)
        r1 = r - 4
        d.line(
            [(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0),
             (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1)],
            fill=INK,
            width=5 if is_hr else 2,
        )
    # Hands set to 16:40 (4:40) for classic symmetric Nordic balance
    h_ang = math.radians((4 + 40 / 60) * 30 - 90)
    m_ang = math.radians(40 * 6 - 90)
    s_ang = math.radians(12 * 6 - 90)
    d.line([(cx - math.cos(h_ang) * 14, cy - math.sin(h_ang) * 14),
            (cx + math.cos(h_ang) * 48, cy + math.sin(h_ang) * 48)], fill=INK, width=7)
    d.line([(cx - math.cos(m_ang) * 18, cy - math.sin(m_ang) * 18),
            (cx + math.cos(m_ang) * 70, cy + math.sin(m_ang) * 70)], fill=INK, width=5)
    d.line([(cx - math.cos(s_ang) * 18, cy - math.sin(s_ang) * 18),
            (cx + math.cos(s_ang) * 64, cy + math.sin(s_ang) * 64)], fill=CRIMSON, width=2)
    d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=CRIMSON)

    # ── Cell F: Minimal BRAUT 1 Platform Badge [714..1024, 310..512] ──
    d.rectangle([714, 310, 1024, 512], fill=BASALT)
    d.rectangle([724, 320, 1014, 502], outline=(62, 70, 80), width=3)
    d.rectangle([724, 320, 828, 502], fill=accent)
    draw_centered(d, (724, 330, 828, 492), "1", load_font(SANS_BOLD, 108), WHITE)
    d.text((844, 344), "BRAUT", font=load_font(SANS_BOLD, 34), fill=WHITE)
    d.text((844, 384), "PLATFORM", font=load_font(SANS_DEMI, 19), fill=MUTED)
    d.line([(844, 414), (998, 414)], fill=(68, 78, 90), width=2)
    d.text((844, 428), subtitle, font=load_font(SANS_BOLD, 16), fill=WHITE)
    # Crisp vector ramp/accessibility icon (clean geometric slope + bar)
    rx, ry = 844, 468
    d.polygon([(rx, ry), (rx + 18, ry), (rx + 18, ry - 9)], fill=accent)
    d.line([(rx, ry - 3), (rx + 18, ry - 12)], fill=WHITE, width=2)
    d.text((870, 456), "Aðgengi / Ramp", font=load_font(SANS_DEMI, 15), fill=(214, 224, 236))

    img.save(out_path, format="PNG", optimize=True)
    print(f"[iceland-textures] Wrote signage atlas {out_path} ({W}x{H})")


def main(out_dir: str) -> None:
    os.makedirs(out_dir, exist_ok=True)
    generate_pbr_library(out_dir)

    draw_station_atlas(
        out_path=os.path.join(out_dir, "reykjavik_signs.png"),
        title="REYKJAVÍK",
        subtitle="SUÐURLANDSLÍNA",
        accent=(36, 94, 170),  # Faxaflói North Atlantic Blue (#245EAA)
        track_label="BRAUT 1 / 2",
        wayfinding="MIKLABRAUT / KLAMBRATÚN   ·   BÍLASTÆÐI / BUS",
        weather_tag="3°C · 11 m/s W",
        departures=[
            ("09:15", "HÖFN Í HORNAFIRÐI", "BRAUT 1"),
            ("11:40", "TÓRSHAVN (FØROYAR)", "BRAUT 1"),
            ("14:05", "TASIILAQ (GRÆNLAND)", "BRAUT 2"),
            ("17:30", "HÖFN · EXPRESS", "BRAUT 1"),
        ],
        route_stops=["Tasiilaq", "Reykjavík", "Höfn", "Tórshavn", "Thurso"],
        active_stop="Reykjavík",
    )

    draw_station_atlas(
        out_path=os.path.join(out_dir, "hofn_signs.png"),
        title="HÖFN",
        subtitle="HORNAFJÖRÐUR",
        accent=(185, 56, 45),  # Hornafjörður Harbour Red (#B9382D)
        track_label="BRAUT 1",
        wayfinding="HAFNARVEGUR   ·   VATNAJÖKULL COAST",
        weather_tag="2°C · GLACIER",
        departures=[
            ("10:20", "TÓRSHAVN (FØROYAR)", "BRAUT 1"),
            ("13:05", "REYKJAVÍK", "BRAUT 1"),
            ("16:45", "TÓRSHAVN · LERWICK", "BRAUT 1"),
            ("19:10", "REYKJAVÍK · EXPRESS", "BRAUT 1"),
        ],
        route_stops=["Reykjavík", "Höfn", "Tórshavn", "Lerwick", "Thurso"],
        active_stop="Höfn",
    )
    print(f"[iceland-textures] Completed PBR library + atlases in {out_dir}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Usage: generate-iceland-textures.py <out_dir>")
    main(sys.argv[1])
