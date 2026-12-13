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
    rbuf = np.full((size, size), 0.72, dtype=np.float32)
    rng = np.random.default_rng(2025)
    s = size / 512.0
    twig_d = np.array([0.45, 0.35, 0.26], dtype=np.float32)
    twig_l = np.array([0.58, 0.47, 0.35], dtype=np.float32)

    shoots = [
        (256, 492, 256, 36, 7.0, 2.2, 54, 0.42),
        (256, 438, 86, 286, 5.2, 1.8, 40, 0.34),
        (256, 438, 426, 286, 5.2, 1.8, 40, 0.34),
        (256, 364, 62, 198, 4.8, 1.6, 38, 0.40),
        (256, 364, 450, 198, 4.8, 1.6, 38, 0.40),
        (256, 284, 78, 118, 4.2, 1.5, 34, 0.48),
        (256, 284, 434, 118, 4.2, 1.5, 34, 0.48),
        (256, 200, 128, 62, 3.6, 1.3, 28, 0.56),
        (256, 200, 384, 62, 3.6, 1.3, 28, 0.56),
        (168, 344, 98, 370, 3.4, 1.3, 22, 0.32),
        (344, 344, 414, 370, 3.4, 1.3, 22, 0.32),
        (164, 240, 108, 250, 3.2, 1.2, 20, 0.44),
        (348, 240, 404, 250, 3.2, 1.2, 20, 0.44),
    ]
    for x0, y0, x1, y1, w0, w1, _, z in shoots:
        _draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig_d, twig_l, 0.88, z * 0.8)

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
                    n_len = (52.0 + rng.random() * 24.0) * (1.06 - t * 0.42) * s * (0.85 if layer == 1 else 1.0)
                    splay = (0.62 + rng.random() * 0.34) * (0.72 if layer == 1 else 1.0)
                    fwd = 0.64 + rng.random() * 0.28
                    vx, vy = nx * side * splay + tx * fwd, ny * side * splay + ty * fwd
                    vlen = math.hypot(vx, vy)
                    ex, ey = bx + (vx / vlen) * n_len, by + (vy / vlen) * n_len
                    lum0 = 0.60 + t * 0.18 + layer * 0.10 + (rng.random() - 0.5) * 0.08
                    lum1 = min(1.0, lum0 + 0.25)
                    c0 = np.array([lum0 * 0.90, lum0 * 1.0, lum0 * 0.88], dtype=np.float32)
                    c1 = np.array([lum1 * 0.96, lum1 * 1.02, lum1 * 0.87], dtype=np.float32)
                    _draw_segment(rgba, hbuf, rbuf, bx, by, ex, ey, 5.4 * s, 2.1 * s, c0, c1, 0.62, z + layer * 0.14 + t * 0.08)

    rgba = _dilate_rgb_into_transparent(rgba, iters=16)
    normal = _height_to_normal(hbuf, strength=4.2)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


def _stamp_leaf(rgba, hbuf, rbuf, cx, cy, angle, scale, kind, tone, z_val):
    h, w, _ = rgba.shape
    rad_px = int(86 * scale)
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
        half_w = np.sin(np.power(v_norm, 0.78) * math.pi) * (0.76 + 0.045 * np.sin(v_norm * 36.0))
        half_w = np.where((ry < -1.02) | (ry > 0.96), 0.0, half_w)
        cov = np.clip(-(np.abs(rx) - half_w) * (26.0 * scale) + 0.5, 0.0, 1.0)
        cov = np.where((ry < -1.04) | (ry > 0.98), 0.0, cov)
        midrib = np.exp(-((rx / 0.045) ** 2)) * np.clip(1.0 - np.abs(ry), 0.0, 1.0)
        vein_p = (ry * 6.0 - np.abs(rx) * 4.5) % 1.0
        veins = np.exp(-(((vein_p - 0.5) / 0.09) ** 2)) * 0.45 * np.clip(1.0 - np.abs(rx) / np.maximum(half_w, 0.1), 0.0, 1.0)
        dome = np.clip(1.0 - (rx / np.maximum(half_w, 0.1)) ** 2, 0.0, 1.0) * 0.24 + midrib * 0.14 + veins * 0.05
    else:
        py = ry - 0.18
        r = np.hypot(rx, py)
        ang = np.arctan2(rx, -py)
        lobe_env = (
            0.34
            + 0.72 * np.power(np.maximum(0.0, np.cos(ang * 1.15)), 5.0)
            + 0.58 * np.power(np.maximum(0.0, np.cos((np.abs(ang) - 1.02) * 1.55)), 5.0)
            + 0.34 * np.power(np.maximum(0.0, np.cos((np.abs(ang) - 1.92) * 1.75)), 5.0)
        )
        lobe_env += 0.055 * np.sin(ang * 22.0) * np.clip(1.0 - np.abs(ang) / 2.4, 0.0, 1.0)
        lobe_env = np.where(np.abs(ang) > 2.45, 0.16, lobe_env)
        cov = np.clip(-(r - lobe_env) * (22.0 * scale) + 0.5, 0.0, 1.0)
        v0 = np.exp(-((ang / 0.045) ** 2))
        v1 = np.exp(-(((np.abs(ang) - 1.02) / 0.055) ** 2))
        v2 = np.exp(-(((np.abs(ang) - 1.92) / 0.065) ** 2))
        veins = np.clip(v0 + v1 * 0.85 + v2 * 0.65, 0.0, 1.0) * np.clip(1.0 - r / np.maximum(lobe_env, 0.1), 0.0, 1.0)
        midrib = veins
        dome = np.clip(1.0 - (r / np.maximum(lobe_env, 0.12)) ** 2, 0.0, 1.0) * 0.22 + veins * 0.14

    if not (cov > 0.02).any():
        return
    grad = np.clip(0.86 + (-ry * 0.12) + dome * 0.18, 0.68, 1.08)
    lum = np.clip(tone * grad * (1.0 - (midrib * 0.16 + veins * 0.08)), 0.0, 1.0)
    col = np.stack([lum, lum * 0.985, lum * 0.93], axis=-1)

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
    sub_r[:] = np.where(mask, 0.64 - midrib * 0.10, sub_r)


def gen_broadleaf_spray(kind='birch', size=512):
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    hbuf = np.zeros((size, size), dtype=np.float32)
    rbuf = np.full((size, size), 0.68, dtype=np.float32)
    s = size / 512.0
    twig0 = np.array([0.48, 0.42, 0.34], dtype=np.float32)
    twig1 = np.array([0.60, 0.54, 0.44], dtype=np.float32)
    for x0, y0, x1, y1, w0, w1 in (
        (256, 496, 256, 98, 5.2, 2.0),
        (256, 390, 128, 290, 3.4, 1.5),
        (256, 385, 386, 285, 3.4, 1.5),
        (256, 260, 134, 152, 3.0, 1.4),
        (256, 255, 378, 150, 3.0, 1.4),
    ):
        _draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig0, twig1, 0.86, 0.25)

    leaves = (
        [
            (156, 366, -1.02, 0.95, 0.72, 0.30), (356, 364, 1.00, 0.95, 0.74, 0.32),
            (116, 260, -1.18, 1.02, 0.78, 0.35), (396, 258, 1.15, 1.02, 0.80, 0.37),
            (184, 302, -0.58, 0.96, 0.82, 0.40), (328, 300, 0.56, 0.96, 0.84, 0.42),
            (142, 168, -0.82, 1.00, 0.86, 0.46), (370, 166, 0.80, 1.00, 0.88, 0.48),
            (210, 224, -0.34, 1.04, 0.92, 0.54), (304, 220, 0.36, 1.04, 0.94, 0.56),
            (256, 336, 0.08, 0.98, 0.86, 0.58), (196, 126, -0.45, 0.96, 0.95, 0.62),
            (318, 124, 0.44, 0.96, 0.96, 0.64), (256, 174, -0.05, 1.06, 0.98, 0.68),
            (256, 86, 0.03, 1.02, 1.00, 0.72),
        ]
        if kind == 'birch'
        else [
            (132, 344, -0.96, 1.24, 0.72, 0.30), (380, 342, 0.94, 1.24, 0.74, 0.32),
            (114, 246, -1.08, 1.28, 0.78, 0.36), (398, 244, 1.06, 1.28, 0.80, 0.38),
            (184, 304, -0.44, 1.20, 0.82, 0.42), (328, 302, 0.46, 1.20, 0.84, 0.44),
            (256, 336, 0.06, 1.24, 0.85, 0.46), (158, 154, -0.62, 1.26, 0.90, 0.52),
            (354, 152, 0.60, 1.26, 0.92, 0.54), (208, 224, -0.28, 1.30, 0.94, 0.60),
            (304, 222, 0.30, 1.30, 0.96, 0.62), (256, 168, -0.04, 1.28, 0.98, 0.66),
            (256, 108, 0.02, 1.32, 1.00, 0.72),
        ]
    )
    for lx, ly, ang, sc, tone, zv in leaves:
        _stamp_leaf(rgba, hbuf, rbuf, lx * s, ly * s, ang, sc * s, kind, tone, zv)

    rgba = _dilate_rgb_into_transparent(rgba, iters=18)
    normal = _height_to_normal(hbuf, strength=3.6)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


def gen_bark_pbr(species='conifer', size=256):
    if species == 'birch':
        base = np.array([0.89, 0.87, 0.83], dtype=np.float32)
        peel = _fbm(size, 4, 24, octaves=4, seed=911)
        lent = _fbm(size, 6, 46, octaves=3, seed=919)
        dark_band = (lent > 0.67).astype(np.float32)
        warm_band = ((lent > 0.60) & (lent <= 0.67)).astype(np.float32)
        col = base[None, None, :] * (0.93 + (peel[:, :, None] - 0.5) * 0.14)
        col = col * (1.0 - dark_band[:, :, None] * 0.68) + np.array([0.20, 0.17, 0.15])[None, None, :] * dark_band[:, :, None] * 0.68
        col = col * (1.0 - warm_band[:, :, None] * 0.30) + np.array([0.64, 0.52, 0.39])[None, None, :] * warm_band[:, :, None] * 0.30
        h = 0.62 + (peel - 0.5) * 0.20 - dark_band * 0.24
    elif species == 'conifer':
        base = np.array([0.36, 0.26, 0.20], dtype=np.float32)
        furrow = _fbm(size, 26, 5, octaves=4, seed=922)
        plate = _fbm(size, 14, 14, octaves=3, seed=927)
        col = base[None, None, :] * (0.64 + 0.62 * furrow[:, :, None] + (plate[:, :, None] - 0.5) * 0.22)
        h = np.clip(0.25 + 0.65 * furrow + (plate - 0.5) * 0.18, 0.0, 1.0)
    else:
        base = np.array([0.38, 0.33, 0.29], dtype=np.float32)
        furrow = _fbm(size, 20, 4, octaves=4, seed=933)
        moss = _fbm(size, 6, 6, octaves=3, seed=941)
        col = base[None, None, :] * (0.68 + 0.54 * furrow[:, :, None])
        lichen = np.clip((moss - 0.62) * 0.85, 0.0, 0.22)[:, :, None]
        col = col * (1.0 - lichen) + np.array([0.46, 0.52, 0.42])[None, None, :] * lichen
        h = np.clip(0.28 + 0.62 * furrow, 0.0, 1.0)

    albedo = np.ones((size, size, 4), dtype=np.float32)
    albedo[:, :, :3] = np.clip(col, 0.0, 1.0)
    normal = _height_to_normal(h.astype(np.float32), strength=3.8)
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
