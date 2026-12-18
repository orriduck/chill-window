#!/usr/bin/env python3
"""
Chill Window — photo foliage and bark atlases from CC0 scans.

Keeps the card layout of build-foliage-textures.py (same twigs, same leaf and shoot placements, so the
baked tree GLBs and their UVs stay valid) and stamps real leaves and fir twigs cut from CC0 scans in place
of the drawn shapes. Leaf colour stays with the runtime tint: each photo atlas is scaled to the mean colour
of the drawn atlas it replaces, so only the photo's shape, veins and texture change.

Sources (CC0 1.0, see REFERENCES.md):
  ambientCG LeafSet024 (birch-type leaves), LeafSet027 (maple leaves)
  Poly Haven fir_tree_01 twig atlas, pine_bark, trident_maple_bark

  uv run --with numpy --with pillow python tools/asset-studio/build-foliage-photo.py
"""

import importlib.util
import io
import math
import os
import urllib.request
import zipfile
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
OUT_DIR = os.path.join(ROOT_DIR, 'public', 'textures', 'foliage')
CACHE_DIR = os.path.join(ROOT_DIR, '.cache', 'foliage-sources')

_spec = importlib.util.spec_from_file_location('drawn', os.path.join(SCRIPT_DIR, 'build-foliage-textures.py'))
drawn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(drawn)

PH = 'https://dl.polyhaven.org/file/ph-assets'
SOURCES = {
    'fir_twig_diff': f'{PH}/Models/jpg/1k/fir_tree_01/fir_tree_01_twig_diff_1k.jpg',
    'fir_twig_alpha': f'{PH}/Models/jpg/1k/fir_tree_01/fir_tree_01_twig_alpha_1k.jpg',
    'pine_bark_diff': f'{PH}/Textures/jpg/1k/pine_bark/pine_bark_diff_1k.jpg',
    'pine_bark_nor': f'{PH}/Textures/jpg/1k/pine_bark/pine_bark_nor_gl_1k.jpg',
    'maple_bark_diff': f'{PH}/Textures/jpg/1k/trident_maple_bark/trident_maple_bark_diff_1k.jpg',
    'maple_bark_nor': f'{PH}/Textures/jpg/1k/trident_maple_bark/trident_maple_bark_nor_gl_1k.jpg',
}
LEAF_SETS = {'birch': 'LeafSet024', 'maple': 'LeafSet027'}

# Mean sRGB colour (alpha > 0.5) of the drawn atlases these replace; the runtime tint is tuned against it.
TARGET_MEAN = {
    'conifer': (0.644, 0.798, 0.681),
    'birch': (0.782, 0.722, 0.487),
    'maple': (0.785, 0.627, 0.443),
}


def fetch(url, name):
    os.makedirs(CACHE_DIR, exist_ok=True)
    path = os.path.join(CACHE_DIR, name)
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (asset-build)'})
        with urllib.request.urlopen(req) as r, open(path, 'wb') as f:
            f.write(r.read())
    return path


def load_rgb(path, size=None):
    im = Image.open(path).convert('RGB')
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def leaf_sprites(kind):
    set_id = LEAF_SETS[kind]
    zpath = fetch(f'https://ambientcg.com/get?file={set_id}_1K-PNG.zip', f'{set_id}.zip')
    with zipfile.ZipFile(zpath) as z:
        col = Image.open(io.BytesIO(z.read(f'{set_id}_1K-PNG_Color.png'))).convert('RGB')
        opa = Image.open(io.BytesIO(z.read(f'{set_id}_1K-PNG_Opacity.png'))).convert('L')
        rough = Image.open(io.BytesIO(z.read(f'{set_id}_1K-PNG_Roughness.png'))).convert('L')
    rgba = np.dstack([np.asarray(col), np.asarray(opa), np.asarray(rough)]).astype(np.float32) / 255.0
    h, w = opa.size[1], opa.size[0]
    out = []
    for gy in range(3):
        for gx in range(3):
            cell = rgba[gy * h // 3:(gy + 1) * h // 3, gx * w // 3:(gx + 1) * w // 3]
            ys, xs = np.where(cell[:, :, 3] > 0.5)
            if len(ys) < 200:
                continue
            out.append(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return out


def fir_twig_sprites():
    diff = Image.open(fetch(SOURCES['fir_twig_diff'], 'fir_twig_diff.jpg')).convert('RGB')
    alpha = Image.open(fetch(SOURCES['fir_twig_alpha'], 'fir_twig_alpha.jpg')).convert('L')
    full = np.dstack([np.asarray(diff), np.asarray(alpha)]).astype(np.float32) / 255.0
    full = np.dstack([full, np.full(full.shape[:2], 0.62, dtype=np.float32)])
    n = 256
    small = np.asarray(alpha.resize((n, n), Image.BILINEAR)) > 100
    seen = np.zeros_like(small)
    comps = []
    for y in range(int(n * 0.78)):
        for x in range(n):
            if small[y, x] and not seen[y, x]:
                q, pts = deque([(y, x)]), []
                seen[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < n and 0 <= nx < n and small[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            q.append((ny, nx))
                comps.append(pts)
    def sparse(pts):
        ys, xs = zip(*pts)
        return len(pts) / ((max(ys) - min(ys) + 1) * (max(xs) - min(xs) + 1)) < 0.42
    comps = sorted((c for c in comps if len(c) > 150 and sparse(c)), key=len, reverse=True)[:5]
    scale = full.shape[0] / n
    out = []
    for pts in comps:
        ys, xs = zip(*pts)
        if (max(xs) - min(xs) + 1) > 1.4 * (max(ys) - min(ys) + 1):
            continue
        own = np.zeros((n, n), dtype=np.uint8)
        own[ys, xs] = 255
        own = np.asarray(Image.fromarray(own).filter(ImageFilter.MaxFilter(5)).resize(full.shape[1::-1], Image.BILINEAR)).astype(np.float32) / 255.0
        y0, y1, x0, x1 = (int(min(ys) * scale), int((max(ys) + 1) * scale), int(min(xs) * scale), int((max(xs) + 1) * scale))
        sp = full[y0:y1, x0:x1].copy()
        sp[:, :, 3] *= own[y0:y1, x0:x1]
        out.append(sp)
    return out


def orient_upright(sprite):
    """Rotate a sprite so its long axis is vertical with the stem (narrow end) at the bottom."""
    a = sprite[:, :, 3]
    if a.shape[1] > a.shape[0]:
        sprite = np.rot90(sprite, 1)
        a = sprite[:, :, 3]
    rows = (a > 0.5).sum(axis=1)
    q = max(1, len(rows) // 4)
    if rows[:q].sum() < rows[-q:].sum():
        sprite = sprite[::-1]
    return np.ascontiguousarray(sprite)


def stamp(rgba, hbuf, rbuf, sprite, cx, cy, length, angle, z_val, relief=0.35):
    """Paste an upright sprite (stem at bottom) centred at (cx, cy), scaled to `length` px, rotated so +up points along `angle`."""
    sh, sw = sprite.shape[:2]
    k = length / sh
    tw, th = max(2, int(sw * k)), max(2, int(sh * k))
    layers = [Image.fromarray(np.clip(sprite[:, :, i] * 255, 0, 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS) for i in range(5)]
    deg = -math.degrees(angle)
    layers = [l.rotate(deg, resample=Image.BICUBIC, expand=True) for l in layers]
    arr = np.dstack([np.asarray(l) for l in layers]).astype(np.float32) / 255.0
    ph, pw = arr.shape[:2]
    x0, y0 = int(round(cx - pw / 2)), int(round(cy - ph / 2))
    H, W = rgba.shape[:2]
    sx0, sy0, sx1, sy1 = max(0, -x0), max(0, -y0), min(pw, W - x0), min(ph, H - y0)
    if sx1 <= sx0 or sy1 <= sy0:
        return
    src = arr[sy0:sy1, sx0:sx1]
    dst = rgba[y0 + sy0:y0 + sy1, x0 + sx0:x0 + sx1]
    cov = src[:, :, 3]
    dst_a = dst[:, :, 3]
    out_a = cov + dst_a * (1.0 - cov)
    safe = np.maximum(out_a, 1e-5)
    dst[:, :, :3] = (src[:, :, :3] * cov[:, :, None] + dst[:, :, :3] * dst_a[:, :, None] * (1.0 - cov[:, :, None])) / safe[:, :, None]
    dst[:, :, 3] = out_a
    luma = src[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    m = cov > 0.35
    hb = hbuf[y0 + sy0:y0 + sy1, x0 + sx0:x0 + sx1]
    rb = rbuf[y0 + sy0:y0 + sy1, x0 + sx0:x0 + sx1]
    hb[:] = np.where(m, z_val + luma * relief, hb)
    rb[:] = np.where(m, src[:, :, 4], rb)


LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def normalise_sprites(sprites, target, hue_keep=0.35):
    """Scale photo leaves to the drawn atlas mean: luminance detail kept, a share of the photo's hue variation kept."""
    px = np.concatenate([sp[:, :, :3][sp[:, :, 3] > 0.5] for sp in sprites])
    mean = px.mean(axis=0)
    mean_l = float(mean @ LUMA)
    tgt = np.array(target, dtype=np.float32)
    out = []
    for sp in sprites:
        sp = sp.copy()
        rgb = sp[:, :, :3]
        l = np.maximum(rgb @ LUMA, 1e-3)[:, :, None]
        chroma = np.clip((rgb / l) / (mean / mean_l), 0.5, 2.0)
        sp[:, :, :3] = np.clip(tgt * (l / mean_l) * (1.0 + hue_keep * (chroma - 1.0)), 0.0, 1.0)
        out.append(sp)
    return out


def nearest_on_segments(px, py, segs):
    best = None
    for x0, y0, x1, y1 in segs:
        dx, dy = x1 - x0, y1 - y0
        t = max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / max(dx * dx + dy * dy, 1e-6)))
        qx, qy = x0 + dx * t, y0 + dy * t
        d = math.hypot(px - qx, py - qy)
        if best is None or d < best[0]:
            best = (d, qx, qy)
    return best[1], best[2]


BROADLEAF_TWIGS = (
    (256, 496, 256, 86, 5.2, 1.9),
    (256, 400, 118, 294, 3.5, 1.4),
    (256, 395, 394, 290, 3.5, 1.4),
    (256, 274, 122, 152, 3.1, 1.3),
    (256, 270, 390, 148, 3.1, 1.3),
    (256, 178, 172, 96, 2.4, 1.1),
    (256, 176, 340, 94, 2.4, 1.1),
)


def leaf_table(kind):
    """Leaf (x, y, scale, z) placements of the drawn atlas (build-foliage-textures.py)."""
    birch = [(148, 376, 1.00, 0.28), (364, 374, 1.00, 0.30), (106, 274, 1.06, 0.34), (406, 272, 1.06, 0.36),
             (180, 316, 1.02, 0.39), (332, 314, 1.02, 0.41), (256, 356, 1.04, 0.44), (126, 182, 1.04, 0.46),
             (386, 180, 1.04, 0.48), (194, 240, 1.08, 0.52), (318, 236, 1.08, 0.54), (256, 266, 1.06, 0.56),
             (176, 126, 1.02, 0.60), (336, 124, 1.02, 0.62), (220, 168, 1.06, 0.65), (294, 166, 1.06, 0.67),
             (256, 118, 1.08, 0.70), (256, 68, 1.00, 0.74)]
    maple = [(122, 356, 1.28, 0.28), (390, 354, 1.28, 0.30), (104, 252, 1.32, 0.34), (408, 250, 1.32, 0.36),
             (182, 316, 1.26, 0.40), (330, 314, 1.26, 0.42), (256, 346, 1.28, 0.45), (142, 162, 1.30, 0.49),
             (370, 160, 1.30, 0.51), (204, 232, 1.34, 0.56), (308, 230, 1.34, 0.58), (256, 254, 1.30, 0.60),
             (188, 114, 1.26, 0.64), (324, 112, 1.26, 0.66), (256, 168, 1.32, 0.69), (256, 92, 1.34, 0.74)]
    return birch if kind == 'birch' else maple


def gen_broadleaf(kind, size=512):
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    hbuf = np.zeros((size, size), dtype=np.float32)
    rbuf = np.full((size, size), 0.64, dtype=np.float32)
    s = size / 512.0
    twig0 = np.array([0.42, 0.34, 0.26], dtype=np.float32)
    twig1 = np.array([0.55, 0.46, 0.35], dtype=np.float32)
    segs = []
    for x0, y0, x1, y1, w0, w1 in BROADLEAF_TWIGS:
        drawn._draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig0, twig1, 0.86, 0.24)
        segs.append((x0 * s, y0 * s, x1 * s, y1 * s))
    sprites = normalise_sprites([orient_upright(sp) for sp in leaf_sprites(kind)], TARGET_MEAN[kind])
    length_px = 112.0 if kind == 'birch' else 128.0
    for i, (lx, ly, sc, zv) in enumerate(leaf_table(kind)):
        cx, cy = lx * s, ly * s
        qx, qy = nearest_on_segments(cx, cy, segs)
        out_x, out_y = cx - qx, cy - qy
        if math.hypot(out_x, out_y) < 1e-3:
            out_x, out_y = 0.0, -1.0
        angle = math.atan2(out_x, -out_y)
        stamp(rgba, hbuf, rbuf, sprites[i % len(sprites)], cx, cy, length_px * sc * s, angle, zv)
    rgba = drawn._dilate_rgb_into_transparent(rgba, iters=18)
    normal = drawn._height_to_normal(hbuf, strength=4.2)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


CONIFER_SHOOTS = (
    (256, 496, 256, 28, 7.2, 2.0, 0.42),
    (256, 444, 72, 296, 5.4, 1.8, 0.34),
    (256, 444, 440, 296, 5.4, 1.8, 0.34),
    (256, 370, 50, 202, 5.0, 1.6, 0.40),
    (256, 370, 462, 202, 5.0, 1.6, 0.40),
    (256, 290, 68, 114, 4.4, 1.5, 0.48),
    (256, 290, 444, 114, 4.4, 1.5, 0.48),
    (256, 206, 118, 56, 3.8, 1.3, 0.56),
    (256, 206, 394, 56, 3.8, 1.3, 0.56),
    (166, 350, 88, 382, 3.5, 1.3, 0.32),
    (346, 350, 424, 382, 3.5, 1.3, 0.32),
    (158, 244, 96, 256, 3.4, 1.2, 0.44),
    (354, 244, 416, 256, 3.4, 1.2, 0.44),
    (178, 152, 128, 146, 2.8, 1.1, 0.54),
    (334, 152, 384, 146, 2.8, 1.1, 0.54),
)


def gen_conifer(size=512):
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    hbuf = np.zeros((size, size), dtype=np.float32)
    rbuf = np.full((size, size), 0.70, dtype=np.float32)
    s = size / 512.0
    twig_d = np.array([0.34, 0.25, 0.18], dtype=np.float32)
    twig_l = np.array([0.48, 0.37, 0.27], dtype=np.float32)
    for x0, y0, x1, y1, w0, w1, z in CONIFER_SHOOTS:
        drawn._draw_segment(rgba, hbuf, rbuf, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, w1 * s, twig_d, twig_l, 0.88, z * 0.78)
    sprites = normalise_sprites([orient_upright(sp) for sp in fir_twig_sprites()], TARGET_MEAN['conifer'], hue_keep=0.5)
    rng = np.random.default_rng(2025)
    i = 0
    for x0, y0, x1, y1, _, _, z in CONIFER_SHOOTS:
        dx, dy = (x1 - x0) * s, (y1 - y0) * s
        length = math.hypot(dx, dy)
        base_angle = math.atan2(dx, -dy)
        for layer, (t, spread, k) in enumerate(((0.55, -0.12, 1.08), (0.62, 0.12, 0.94), (0.45, 0.0, 0.8))):
            cx, cy = x0 * s + dx * t, y0 * s + dy * t
            ang = base_angle + spread + (rng.random() - 0.5) * 0.12
            stamp(rgba, hbuf, rbuf, sprites[i % len(sprites)], cx, cy, length * k, ang, z + layer * 0.12, relief=0.42)
            i += 1
    rgba = drawn._dilate_rgb_into_transparent(rgba, iters=18)
    normal = drawn._height_to_normal(hbuf, strength=4.8)
    rough = np.ones((size, size, 4), dtype=np.float32)
    rough[:, :, :3] = rbuf[:, :, None]
    return rgba, normal, rough


def gen_bark(diff_key, nor_key, size=256):
    albedo = np.ones((size, size, 4), dtype=np.float32)
    albedo[:, :, :3] = load_rgb(fetch(SOURCES[diff_key], diff_key + '.jpg'), size)
    normal = np.ones((size, size, 4), dtype=np.float32)
    normal[:, :, :3] = load_rgb(fetch(SOURCES[nor_key], nor_key + '.jpg'), size)
    return albedo, normal


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total = 0
    for name, fn in (
        ('foliage_conifer', gen_conifer),
        ('foliage_birch', lambda: gen_broadleaf('birch')),
        ('foliage_maple', lambda: gen_broadleaf('maple')),
    ):
        albedo, normal, rough = fn()
        for suffix, arr, has_a, q in (('albedo', albedo, True, 72), ('normal', normal, False, 68), ('roughness', rough, False, 60)):
            p = os.path.join(OUT_DIR, f'{name}_{suffix}.webp')
            b = drawn._save_webp(p, arr, include_alpha=has_a, quality=q)
            total += b
            print(f'  [foliage] {os.path.basename(p):34s} {b / 1024:6.1f} KB')
    for sp, dk, nk in (('conifer', 'pine_bark_diff', 'pine_bark_nor'), ('maple', 'maple_bark_diff', 'maple_bark_nor')):
        albedo, normal = gen_bark(dk, nk)
        for suffix, arr, q in (('albedo', albedo, 78), ('normal', normal, 80)):
            p = os.path.join(OUT_DIR, f'bark_{sp}_{suffix}.webp')
            b = drawn._save_webp(p, arr, include_alpha=False, quality=q)
            total += b
            print(f'  [foliage] {os.path.basename(p):34s} {b / 1024:6.1f} KB')
    print(f'\nWrote photo foliage and bark atlases ({total / 1024:.1f} KB); birch bark stays drawn (no CC0 birch scan).')


if __name__ == '__main__':
    main()
