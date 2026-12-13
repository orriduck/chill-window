#!/usr/bin/env python3
"""
Chill Window 2.0 — Offline Botanical Foliage & Bark PBR WebP Atlas Builder.

Synthesizes crisp RGBA alpha-cutout branch/needle/leaf foliage spray atlases
(with RGB edge dilation to prevent dark mipmap fringes), tangent-space normal maps,
roughness maps, and tileable bark PBR maps in `public/textures/foliage/`.
"""

import math
import os
import shutil
import struct
import subprocess
import tempfile
import zlib
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
OUT_DIR = os.path.join(ROOT_DIR, 'public', 'textures', 'foliage')


def _write_png(path, arr_rgba, include_alpha=True):
    ch = 4 if include_alpha else 3
    img = np.clip(np.round(arr_rgba[:, :, :ch] * 255.0), 0, 255).astype(np.uint8)
    h, w, _ = img.shape
    filtered = np.empty((h, w * ch + 1), dtype=np.uint8)
    filtered[:, 0] = 1
    sub = img.copy()
    sub[:, 1:, :] = ((img[:, 1:, :].astype(np.int16) - img[:, :-1, :].astype(np.int16)) & 0xFF).astype(np.uint8)
    filtered[:, 1:] = sub.reshape(h, w * ch)
    raw = filtered.tobytes()

    def _chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    color_type = 6 if include_alpha else 2
    ihdr = struct.pack('>IIBBBBB', w, h, 8, color_type, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + _chunk(b'IHDR', ihdr) + _chunk(b'IDAT', zlib.compress(raw, 6)) + _chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def _save_webp(out_path, arr_rgba, include_alpha=False, quality=86):
    cwebp = shutil.which('cwebp') or '/opt/homebrew/bin/cwebp'
    if not os.path.exists(cwebp):
        raise RuntimeError('cwebp not found! Install webp (`brew install webp`).')
    fd, tmp_png = tempfile.mkstemp(prefix='cw_fol_', suffix='.png')
    os.close(fd)
    try:
        _write_png(tmp_png, arr_rgba, include_alpha=include_alpha)
        cmd = [cwebp, '-quiet', '-q', str(quality), '-m', '6']
        if include_alpha:
            cmd += ['-alpha_q', '92']
        cmd += [tmp_png, '-o', out_path]
        subprocess.run(cmd, check=True, capture_output=True)
        return os.path.getsize(out_path)
    finally:
        if os.path.exists(tmp_png):
            os.remove(tmp_png)


def _tileable_noise(size, freq_x, freq_y, seed=0):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)
    y = np.linspace(0, freq_y, size, endpoint=False, dtype=np.float32)
    x = np.linspace(0, freq_x, size, endpoint=False, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = y - yi
    xf = x - xi
    ys = yf * yf * (3.0 - 2.0 * yf)
    xs = xf * xf * (3.0 - 2.0 * xf)
    y0, y1 = yi % freq_y, (yi + 1) % freq_y
    x0, x1 = xi % freq_x, (xi + 1) % freq_x
    top = grid[np.ix_(y0, x0)] * (1.0 - xs[None, :]) + grid[np.ix_(y0, x1)] * xs[None, :]
    bot = grid[np.ix_(y1, x0)] * (1.0 - xs[None, :]) + grid[np.ix_(y1, x1)] * xs[None, :]
    return top * (1.0 - ys[:, None]) + bot * ys[:, None]


def _fbm(size, fx, fy, octaves=4, seed=10):
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        acc += amp * _tileable_noise(size, max(2, fx * (2 ** i)), max(2, fy * (2 ** i)), seed=seed + i * 29)
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def _height_to_normal(height, strength=3.4):
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)) * 0.5 * strength
    nx, ny, nz = -dx, -dy, np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    out = np.ones((height.shape[0], height.shape[1], 4), dtype=np.float32)
    out[:, :, 0] = np.clip(nx * inv * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 1] = np.clip(ny * inv * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 2] = np.clip(nz * inv * 0.5 + 0.5, 0.0, 1.0)
    return out


def _dilate_rgb_into_transparent(rgba, iters=16):
    rgb = rgba[:, :, :3].copy()
    mask = rgba[:, :, 3] > 0.05
    for _ in range(iters):
        if mask.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(mask.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
            sm = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            sr = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            acc += np.where(sm[:, :, None], sr, 0.0)
            cnt += sm.astype(np.float32)
        fill = (~mask) & (cnt > 0)
        if not fill.any():
            break
        rgb = np.where(fill[:, :, None], acc / np.maximum(cnt[:, :, None], 1.0), rgb)
        mask = mask | fill
    out = rgba.copy()
    out[:, :, :3] = rgb
    return out


def _draw_segment(rgba, hbuf, rbuf, x0, y0, x1, y1, width0, width1, col0, col1, rough_val, z_val):
    h, w, _ = rgba.shape
    pad = int(max(width0, width1) + 4)
    min_x, max_x = max(0, int(min(x0, x1)) - pad), min(w - 1, int(max(x0, x1)) + pad)
    min_y, max_y = max(0, int(min(y0, y1)) - pad), min(h - 1, int(max(y0, y1)) + pad)
    if max_x < min_x or max_y < min_y:
        return
    yy, xx = np.mgrid[min_y:max_y + 1, min_x:max_x + 1].astype(np.float32)
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / max(dx * dx + dy * dy, 1e-4), 0.0, 1.0)
    dist = np.hypot(xx - (x0 + dx * t), yy - (y0 + dy * t))
    rad = width0 * (1.0 - t) + width1 * t
    cov = np.clip((rad - dist) * 1.15 + 0.5, 0.0, 1.0)
    if not (cov > 0.02).any():
        return
    ridge = np.sqrt(np.clip(1.0 - (dist / np.maximum(rad, 0.5)) ** 2, 0.0, 1.0))
    seg_h = z_val + ridge * 0.22
    seg_col = (col0[None, None, :] * (1.0 - t[:, :, None]) + col1[None, None, :] * t[:, :, None]) * (0.88 + 0.16 * ridge[:, :, None])

    sub_rgba = rgba[min_y:max_y + 1, min_x:max_x + 1]
    sub_h = hbuf[min_y:max_y + 1, min_x:max_x + 1]
    sub_r = rbuf[min_y:max_y + 1, min_x:max_x + 1]
    dst_a = sub_rgba[:, :, 3]
    out_a = cov + dst_a * (1.0 - cov)
    safe_a = np.maximum(out_a, 1e-5)
    sub_rgba[:, :, :3] = (seg_col * cov[:, :, None] + sub_rgba[:, :, :3] * dst_a[:, :, None] * (1.0 - cov[:, :, None])) / safe_a[:, :, None]
    sub_rgba[:, :, 3] = out_a
    mask = cov > 0.35
    sub_h[:] = np.where(mask, np.maximum(sub_h, seg_h), sub_h)
    sub_r[:] = np.where(mask, rough_val, sub_r)


def gen_conifer_spray(size=512):
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    hbuf = np.zeros((size, size), dtype=np.float32)
    rbuf = np.full((size, size), 0.70, dtype=np.float32)
    rng = np.random.default_rng(2025)
    s = size / 512.0
    twig_d = np.array([0.34, 0.25, 0.18], dtype=np.float32)
    twig_l = np.array([0.48, 0.37, 0.27], dtype=np.float32)

    shoots = [
        (256, 496, 256, 28, 7.2, 2.0, 62, 0.42),
        (256, 444, 72, 296, 5.4, 1.8, 46, 0.34),
        (256, 444, 440, 296, 5.4, 1.8, 46, 0.34),
        (256, 370, 50, 202, 5.0, 1.6, 44, 0.40),
        (256, 370, 462, 202, 5.0, 1.6, 44, 0.40),
        (256, 290, 68, 114, 4.4, 1.5, 40, 0.48),
        (256, 290, 444, 114, 4.4, 1.5, 40, 0.48),
        (256, 206, 118, 56, 3.8, 1.3, 34, 0.56),
        (256, 206, 394, 56, 3.8, 1.3, 34, 0.56),
        (166, 350, 88, 382, 3.5, 1.3, 26, 0.32),
        (346, 350, 424, 382, 3.5, 1.3, 26, 0.32),
        (158, 244, 96, 256, 3.4, 1.2, 24, 0.44),
        (354, 244, 416, 256, 3.4, 1.2, 24, 0.44),
        (178, 152, 128, 146, 2.8, 1.1, 18, 0.54),
        (334, 152, 384, 146, 2.8, 1.1, 18, 0.54),
    ]
    for x0, y0, x1, y1, w0, w1, _, z in shoots:
        _draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig_d, twig_l, 0.88, z * 0.78)

    for x0, y0, x1, y1, _, _, n_pairs, z in shoots:
        dx, dy = (x1 - x0) * s, (y1 - y0) * s
        length = math.hypot(dx, dy)
        tx, ty = dx / length, dy / length
        nx, ny = -ty, tx
        for i in range(1, n_pairs):
            t = i / n_pairs
            bx, by = x0 * s + dx * t, y0 * s + dy * t
            for side in (-1.0, 1.0):
                for layer in (0, 1):
                    n_len = (56.0 + rng.random() * 26.0) * (1.08 - t * 0.40) * s * (0.84 if layer == 1 else 1.0)
                    splay = (0.58 + rng.random() * 0.36) * (0.70 if layer == 1 else 1.0)
                    fwd = 0.66 + rng.random() * 0.28
                    vx, vy = nx * side * splay + tx * fwd, ny * side * splay + ty * fwd
                    vlen = math.hypot(vx, vy)
                    ex, ey = bx + (vx / vlen) * n_len, by + (vy / vlen) * n_len
                    # Deep crisp Nordic pine needle gradation (emerald shadows -> luminous needle tips)
                    lum0 = 0.52 + t * 0.20 + layer * 0.14 + (rng.random() - 0.5) * 0.08
                    lum1 = min(1.0, lum0 + 0.30)
                    c0 = np.array([lum0 * 0.78, lum0 * 1.00, lum0 * 0.86], dtype=np.float32)
                    c1 = np.array([lum1 * 0.86, lum1 * 1.04, lum1 * 0.88], dtype=np.float32)
                    _draw_segment(rgba, hbuf, rbuf, bx, by, ex, ey, 4.9 * s, 1.75 * s, c0, c1, 0.58, z + layer * 0.16 + t * 0.09)

    rgba = _dilate_rgb_into_transparent(rgba, iters=18)
    normal = _height_to_normal(hbuf, strength=4.8)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


def _stamp_leaf(rgba, hbuf, rbuf, cx, cy, angle, scale, kind, tone, z_val, tint_rgb=None):
    h, w, _ = rgba.shape
    rad_px = int(90 * scale)
    min_x, max_x = max(0, int(cx) - rad_px), min(w - 1, int(cx) + rad_px)
    min_y, max_y = max(0, int(cy) - rad_px), min(h - 1, int(cy) + rad_px)
    if max_x <= min_x or max_y <= min_y:
        return
    yy, xx = np.mgrid[min_y:max_y + 1, min_x:max_x + 1].astype(np.float32)
    ca, sa = math.cos(-angle), math.sin(-angle)
    rx = ((xx - cx) * ca - (yy - cy) * sa) / (54.0 * scale)
    ry = ((xx - cx) * sa + (yy - cy) * ca) / (54.0 * scale)

    if kind == 'birch':
        v_norm = np.clip((ry + 1.0) * 0.5, 0.0, 1.0)
        half_w = np.sin(np.power(v_norm, 0.78) * math.pi) * (0.78 + 0.052 * np.sin(v_norm * 40.0))
        half_w = np.where((ry < -1.02) | (ry > 0.96), 0.0, half_w)
        cov = np.clip(-(np.abs(rx) - half_w) * (28.0 * scale) + 0.5, 0.0, 1.0)
        cov = np.where((ry < -1.04) | (ry > 0.98), 0.0, cov)
        midrib = np.exp(-((rx / 0.042) ** 2)) * np.clip(1.0 - np.abs(ry), 0.0, 1.0)
        vein_p = (ry * 6.5 - np.abs(rx) * 4.8) % 1.0
        veins = np.exp(-(((vein_p - 0.5) / 0.085) ** 2)) * 0.48 * np.clip(1.0 - np.abs(rx) / np.maximum(half_w, 0.1), 0.0, 1.0)
        dome = np.clip(1.0 - (rx / np.maximum(half_w, 0.1)) ** 2, 0.0, 1.0) * 0.28 + midrib * 0.16 + veins * 0.06
    else:
        py = ry - 0.18
        r = np.hypot(rx, py)
        ang = np.arctan2(rx, -py)
        lobe_env = (
            0.35
            + 0.74 * np.power(np.maximum(0.0, np.cos(ang * 1.15)), 5.0)
            + 0.60 * np.power(np.maximum(0.0, np.cos((np.abs(ang) - 1.02) * 1.55)), 5.0)
            + 0.36 * np.power(np.maximum(0.0, np.cos((np.abs(ang) - 1.92) * 1.75)), 5.0)
        )
        lobe_env += 0.06 * np.sin(ang * 24.0) * np.clip(1.0 - np.abs(ang) / 2.4, 0.0, 1.0)
        lobe_env = np.where(np.abs(ang) > 2.45, 0.16, lobe_env)
        cov = np.clip(-(r - lobe_env) * (24.0 * scale) + 0.5, 0.0, 1.0)
        v0 = np.exp(-((ang / 0.042) ** 2))
        v1 = np.exp(-(((np.abs(ang) - 1.02) / 0.052) ** 2))
        v2 = np.exp(-(((np.abs(ang) - 1.92) / 0.062) ** 2))
        veins = np.clip(v0 + v1 * 0.88 + v2 * 0.68, 0.0, 1.0) * np.clip(1.0 - r / np.maximum(lobe_env, 0.1), 0.0, 1.0)
        midrib = veins
        dome = np.clip(1.0 - (r / np.maximum(lobe_env, 0.12)) ** 2, 0.0, 1.0) * 0.26 + veins * 0.16

    if not (cov > 0.02).any():
        return
    grad = np.clip(0.84 + (-ry * 0.15) + dome * 0.20, 0.64, 1.10)
    lum = np.clip(tone * grad * (1.0 - (midrib * 0.18 + veins * 0.09)), 0.0, 1.0)
    tr, tg, tb = tint_rgb if tint_rgb is not None else (1.0, 0.98, 0.92)
    col = np.stack([np.clip(lum * tr, 0.0, 1.0), np.clip(lum * tg, 0.0, 1.0), np.clip(lum * tb, 0.0, 1.0)], axis=-1)

    sub_rgba = rgba[min_y:max_y + 1, min_x:max_x + 1]
    sub_h = hbuf[min_y:max_y + 1, min_x:max_x + 1]
    sub_r = rbuf[min_y:max_y + 1, min_x:max_x + 1]
    dst_a = sub_rgba[:, :, 3]
    out_a = cov + dst_a * (1.0 - cov)
    safe_a = np.maximum(out_a, 1e-5)
    sub_rgba[:, :, :3] = (col * cov[:, :, None] + sub_rgba[:, :, :3] * dst_a[:, :, None] * (1.0 - cov[:, :, None])) / safe_a[:, :, None]
    sub_rgba[:, :, 3] = out_a
    mask = cov > 0.35
    sub_h[:] = np.where(mask, z_val + dome, sub_h)
    sub_r[:] = np.where(mask, 0.58 - midrib * 0.12, sub_r)


def gen_broadleaf_spray(kind='birch', size=512):
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    hbuf = np.zeros((size, size), dtype=np.float32)
    rbuf = np.full((size, size), 0.64, dtype=np.float32)
    s = size / 512.0
    twig0 = np.array([0.42, 0.34, 0.26], dtype=np.float32)
    twig1 = np.array([0.55, 0.46, 0.35], dtype=np.float32)
    for x0, y0, x1, y1, w0, w1 in (
        (256, 496, 256, 86, 5.2, 1.9),
        (256, 400, 118, 294, 3.5, 1.4),
        (256, 395, 394, 290, 3.5, 1.4),
        (256, 274, 122, 152, 3.1, 1.3),
        (256, 270, 390, 148, 3.1, 1.3),
        (256, 178, 172, 96, 2.4, 1.1),
        (256, 176, 340, 94, 2.4, 1.1),
    ):
        _draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig0, twig1, 0.86, 0.24)

    # Rich botanical per-leaf chromatic tints so crowns have natural internal depth & jewel-like autumn harmony:
    # - Birch: warm amber-gold / honey-yellow / olive-gold variation
    # - Maple: deep crimson / rich burnt-sienna / copper-gold variation (NEVER washed-out pink/beige!)
    leaves = (
        [
            (148, 376, -1.04, 1.00, 0.70, 0.28, (0.94, 0.90, 0.62)),
            (364, 374, 1.02, 1.00, 0.72, 0.30, (0.96, 0.92, 0.64)),
            (106, 274, -1.20, 1.06, 0.78, 0.34, (1.00, 0.94, 0.66)),
            (406, 272, 1.18, 1.06, 0.80, 0.36, (0.98, 0.90, 0.60)),
            (180, 316, -0.58, 1.02, 0.82, 0.39, (1.02, 0.96, 0.68)),
            (332, 314, 0.56, 1.02, 0.84, 0.41, (0.98, 0.92, 0.62)),
            (256, 356, 0.06, 1.04, 0.84, 0.44, (0.96, 0.90, 0.60)),
            (126, 182, -0.92, 1.04, 0.86, 0.46, (1.04, 0.94, 0.62)),
            (386, 180, 0.90, 1.04, 0.88, 0.48, (1.02, 0.92, 0.58)),
            (194, 240, -0.36, 1.08, 0.92, 0.52, (1.04, 0.95, 0.64)),
            (318, 236, 0.38, 1.08, 0.94, 0.54, (1.02, 0.93, 0.60)),
            (256, 266, -0.08, 1.06, 0.90, 0.56, (1.00, 0.92, 0.62)),
            (176, 126, -0.52, 1.02, 0.95, 0.60, (1.05, 0.96, 0.66)),
            (336, 124, 0.50, 1.02, 0.96, 0.62, (1.04, 0.94, 0.60)),
            (220, 168, -0.20, 1.06, 0.97, 0.65, (1.05, 0.97, 0.68)),
            (294, 166, 0.22, 1.06, 0.98, 0.67, (1.04, 0.95, 0.64)),
            (256, 118, -0.04, 1.08, 1.00, 0.70, (1.06, 0.98, 0.70)),
            (256, 68, 0.04, 1.00, 1.00, 0.74, (1.06, 0.96, 0.64)),
        ]
        if kind == 'birch'
        else [
            (122, 356, -0.98, 1.28, 0.68, 0.28, (0.96, 0.72, 0.58)),
            (390, 354, 0.96, 1.28, 0.70, 0.30, (0.98, 0.74, 0.60)),
            (104, 252, -1.10, 1.32, 0.76, 0.34, (1.02, 0.76, 0.56)),
            (408, 250, 1.08, 1.32, 0.78, 0.36, (1.00, 0.80, 0.58)),
            (182, 316, -0.46, 1.26, 0.80, 0.40, (1.02, 0.78, 0.58)),
            (330, 314, 0.48, 1.26, 0.82, 0.42, (1.04, 0.84, 0.60)),
            (256, 346, 0.06, 1.28, 0.84, 0.45, (0.98, 0.74, 0.56)),
            (142, 162, -0.66, 1.30, 0.88, 0.49, (1.06, 0.86, 0.58)),
            (370, 160, 0.64, 1.30, 0.90, 0.51, (1.04, 0.82, 0.56)),
            (204, 232, -0.28, 1.34, 0.93, 0.56, (1.05, 0.84, 0.58)),
            (308, 230, 0.30, 1.34, 0.95, 0.58, (1.06, 0.88, 0.60)),
            (256, 254, -0.06, 1.30, 0.92, 0.60, (1.04, 0.80, 0.56)),
            (188, 114, -0.34, 1.26, 0.96, 0.64, (1.08, 0.90, 0.62)),
            (324, 112, 0.32, 1.26, 0.97, 0.66, (1.06, 0.86, 0.58)),
            (256, 168, -0.04, 1.32, 0.99, 0.69, (1.08, 0.90, 0.60)),
            (256, 92, 0.02, 1.34, 1.00, 0.74, (1.10, 0.92, 0.62)),
        ]
    )
    for lx, ly, ang, sc, tone, zv, tint in leaves:
        _stamp_leaf(rgba, hbuf, rbuf, lx * s, ly * s, ang, sc * s, kind, tone, zv, tint_rgb=tint)

    rgba = _dilate_rgb_into_transparent(rgba, iters=18)
    normal = _height_to_normal(hbuf, strength=4.2)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


def gen_bark_pbr(species='conifer', size=256):
    if species == 'birch':
        # Authentic Nordic silver birch: creamy chalk-white papery bark with crisp horizontal charcoal lenticels & subtle moss/tan peel
        base = np.array([0.90, 0.88, 0.85], dtype=np.float32)
        peel = _fbm(size, 4, 28, octaves=4, seed=911)
        lent = _fbm(size, 4, 56, octaves=3, seed=919)
        speck = _fbm(size, 18, 42, octaves=3, seed=923)
        dark_band = ((lent > 0.64) | ((lent > 0.59) & (speck > 0.62))).astype(np.float32)
        warm_band = ((lent > 0.57) & (lent <= 0.64)).astype(np.float32)
        col = base[None, None, :] * (0.90 + (peel[:, :, None] - 0.5) * 0.18)
        col = col * (1.0 - dark_band[:, :, None] * 0.78) + np.array([0.14, 0.12, 0.11])[None, None, :] * dark_band[:, :, None] * 0.78
        col = col * (1.0 - warm_band[:, :, None] * 0.34) + np.array([0.58, 0.47, 0.35])[None, None, :] * warm_band[:, :, None] * 0.34
        h = 0.65 + (peel - 0.5) * 0.22 - dark_band * 0.30
    elif species == 'conifer':
        base = np.array([0.34, 0.23, 0.17], dtype=np.float32)
        furrow = _fbm(size, 28, 5, octaves=4, seed=922)
        plate = _fbm(size, 14, 14, octaves=3, seed=927)
        col = base[None, None, :] * (0.58 + 0.68 * furrow[:, :, None] + (plate[:, :, None] - 0.5) * 0.24)
        h = np.clip(0.22 + 0.70 * furrow + (plate - 0.5) * 0.18, 0.0, 1.0)
    else:
        base = np.array([0.36, 0.30, 0.25], dtype=np.float32)
        furrow = _fbm(size, 22, 4, octaves=4, seed=933)
        moss = _fbm(size, 6, 6, octaves=3, seed=941)
        col = base[None, None, :] * (0.64 + 0.58 * furrow[:, :, None])
        lichen = np.clip((moss - 0.60) * 0.90, 0.0, 0.26)[:, :, None]
        col = col * (1.0 - lichen) + np.array([0.42, 0.50, 0.36])[None, None, :] * lichen
        h = np.clip(0.24 + 0.66 * furrow, 0.0, 1.0)

    albedo = np.ones((size, size, 4), dtype=np.float32)
    albedo[:, :, :3] = np.clip(col, 0.0, 1.0)
    normal = _height_to_normal(h.astype(np.float32), strength=4.2)
    return albedo, normal


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total = 0
    count = 0
    for name, fn in (
        ('foliage_conifer', lambda: gen_conifer_spray(512)),
        ('foliage_birch', lambda: gen_broadleaf_spray('birch', 512)),
        ('foliage_maple', lambda: gen_broadleaf_spray('maple', 512)),
    ):
        albedo, normal, rough = fn()
        for suffix, arr, has_a, q in (
            ('albedo', albedo, True, 86),
            ('normal', normal, False, 90),
            ('roughness', rough, False, 86),
        ):
            p = os.path.join(OUT_DIR, f'{name}_{suffix}.webp')
            b = _save_webp(p, arr, include_alpha=has_a, quality=q)
            total += b
            count += 1
            print(f'  [foliage] {os.path.basename(p):34s} {b / 1024:6.1f} KB')

    for sp in ('conifer', 'birch', 'maple'):
        albedo, normal = gen_bark_pbr(sp, 256)
        for suffix, arr, q in (('albedo', albedo, 84), ('normal', normal, 90)):
            p = os.path.join(OUT_DIR, f'bark_{sp}_{suffix}.webp')
            b = _save_webp(p, arr, include_alpha=False, quality=q)
            total += b
            count += 1
            print(f'  [foliage] {os.path.basename(p):34s} {b / 1024:6.1f} KB')

    print(f'\nGenerated {count} foliage/bark PBR WebP textures in public/textures/foliage/ ({total / 1024:.1f} KB)')


if __name__ == '__main__':
    main()
