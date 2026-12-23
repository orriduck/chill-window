"""Cross-sections of the land beside an open line: height over the rail, lakes, forest and houses.

usage: legscape.py PROFILE.json.gz COVER.geojsonl OUT.ts

PROFILE holds the surveyed rail (swissTLM3D, LV95). COVER holds the OSM forest, water and building-land areas:
  osmium extract -b 8.42,46.98,9.62,47.46 -s smart switzerland.osm.pbf -o leg.osm.pbf
  osmium tags-filter leg.osm.pbf a/natural=water,wood,scrub,bare_rock,scree \
    a/landuse=forest,residential,industrial,commercial,retail,farmyard a/waterway=riverbank -o cov.osm.pbf
  osmium export cov.osm.pbf --geometry-types=polygon -f geojsonseq -o COVER.geojsonl
Heights come from the AWS Terrain Tiles (zoom 12) that the station kits also use. Needs numpy and pillow.
"""
import base64
import gzip
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FIRST_M, LAST_M, STEP_M = 8000, 88000, 320
LEAD_M = 47  # buffer stop to the fold of the game line
OFFSETS = [16, 32, 55, 90, 140, 210, 320, 480, 750, 1200, 2000, 3400, 5600]
UNIT_M = 0.5
# The height tiles are metres off on the lakes, so the levels come from the map.
LAKES_M = {"Zürichsee": 406.0, "Obersee": 406.0, "Walensee": 419.0}
LAKE_FLOOR_M, SHORE_M = 4.0, 0.8
PLAIN_FROM_M, PLAIN_FLOOR_M = 54500, 419.6
E0, N0, E1, N1, CELL = 2674000, 1200000, 2762000, 1260000, 40
ZOOM = 12
CACHE = Path.home() / ".cache/chill-window/station-refs/terrarium"
TILE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"
AGENT = {"User-Agent": "station-map-tool/1.0"}


def to_wgs(e, n):
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x ** 3
    return lon * 100 / 36, lat * 100 / 36


def to_lv95(lon, lat):
    p, l = (lat * 3600 - 169028.66) / 1e4, (lon * 3600 - 26782.5) / 1e4
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    n = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3
    return e, n


def tile(key):
    path = CACHE / "{}-{}-{}.png".format(*key)
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(TILE.format(*key), headers=AGENT), timeout=60) as r:
            path.write_bytes(r.read())
    a = np.asarray(Image.open(io.BytesIO(path.read_bytes())).convert("RGB")).astype(float)
    return key, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def height_grid(near):
    e, n = np.meshgrid(np.arange(E0, E1, CELL) + CELL / 2, np.arange(N0, N1, CELL) + CELL / 2)
    lon, lat = to_wgs(e, n)
    size = 256 * 2 ** ZOOM
    px = (lon + 180) / 360 * size - 0.5
    r = np.radians(lat)
    py = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * size - 0.5
    keys = sorted({(ZOOM, int(x), int(y)) for dx in (0, 1) for dy in (0, 1)
                   for x, y in zip(((px[near] + dx) // 256), ((py[near] + dy) // 256))})
    x0, y0 = min(k[1] for k in keys), min(k[2] for k in keys)
    mosaic = np.zeros(((max(k[2] for k in keys) - y0 + 1) * 256, (max(k[1] for k in keys) - x0 + 1) * 256))
    with ThreadPoolExecutor(12) as pool:
        for (_, x, y), a in pool.map(tile, keys):
            mosaic[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    px, py = px - x0 * 256, py - y0 * 256
    ix = np.clip(np.floor(px).astype(int), 0, mosaic.shape[1] - 2)
    iy = np.clip(np.floor(py).astype(int), 0, mosaic.shape[0] - 2)
    u, v = px - ix, py - iy
    return (mosaic[iy, ix] * (1 - u) + mosaic[iy, ix + 1] * u) * (1 - v) + (mosaic[iy + 1, ix] * (1 - u) + mosaic[iy + 1, ix + 1] * u) * v


def cover_grids(path):
    size = ((E1 - E0) // CELL, (N1 - N0) // CELL)
    shapes = {"forest": [], "built": [], **{v: [] for v in LAKES_M.values()}}
    for line in open(path):
        f = json.loads(line.lstrip("\x1e"))
        t, g = f["properties"], f["geometry"]
        kind = (LAKES_M.get(t.get("name")) if t.get("natural") == "water" else
                "forest" if t.get("natural") in ("wood", "scrub") or t.get("landuse") == "forest" else
                "built" if t.get("landuse") else None)
        if not kind:
            continue
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            rings = []
            for ring in poly:
                a = np.array(ring)
                e, n = to_lv95(a[:, 0], a[:, 1])
                rings.append(np.column_stack([(e - E0) / CELL, (n - N0) / CELL]))
            shapes[kind].append((np.ptp(rings[0][:, 0]) * np.ptp(rings[0][:, 1]), rings))
    out = {}
    for kind, polys in shapes.items():
        img = Image.new("L", size)
        d = ImageDraw.Draw(img)
        for _, rings in sorted(polys, key=lambda p: -p[0]):
            d.polygon([tuple(p) for p in rings[0]], fill=1)
            for hole in rings[1:]:
                d.polygon([tuple(p) for p in hole], fill=0)
        out[kind] = np.asarray(img).astype(float)
    return out


def main(profile, cover, out):
    p = json.load(gzip.open(profile))
    s = [r for r in p["samples"] if r[5] is not None]
    dist, e, n, rail = (np.array([r[k] for r in s], float) for k in (0, 3, 4, 5))
    at = np.arange(FIRST_M, LAST_M + 1, STEP_M)
    pe, pn, ph = np.interp(at, dist, e), np.interp(at, dist, n), np.interp(at, dist, rail)
    te = np.interp(at + 250, dist, e) - np.interp(at - 250, dist, e)
    tn = np.interp(at + 250, dist, n) - np.interp(at - 250, dist, n)
    te, tn = te / np.hypot(te, tn), tn / np.hypot(te, tn)

    ge, gn = np.arange(E0, E1, CELL) + CELL / 2, np.arange(N0, N1, CELL) + CELL / 2
    near = np.zeros((len(gn), len(ge)), bool)
    for x, y in zip(pe, pn):
        near[np.abs(gn - y) < 7000] |= np.abs(ge - x) < 7000
    dem = height_grid(near)
    grids = cover_grids(cover)

    def cell(a, x, y):
        return a[np.clip(((y - N0) / CELL).astype(int), 0, a.shape[0] - 1), np.clip(((x - E0) / CELL).astype(int), 0, a.shape[1] - 1)]

    along = np.linspace(-STEP_M / 2, STEP_M / 2, 9)
    line = np.array([np.mean(cell(dem, x + a * along, y + b * along)) for x, y, a, b in zip(pe, pn, te, tn)])
    heights, codes = [], []
    for i in range(len(at)):
        row_h, row_c = [], []
        for side in (-1, 1):
            for k, off in enumerate(OFFSETS):
                lo = (OFFSETS[k - 1] + off) / 2 if k else 8
                hi = (off + OFFSETS[k + 1]) / 2 if k + 1 < len(OFFSETS) else off * 1.15
                lat, al = np.meshgrid(np.linspace(lo, hi, 7) * side, along)
                x, y = pe[i] + te[i] * al + tn[i] * lat, pn[i] + tn[i] * al - te[i] * lat
                h = cell(dem, x, y)
                lake = next((v for v in LAKES_M.values() if cell(grids[v], x, y).any()), None)
                wet = cell(grids[lake], x, y) > 0 if lake else np.zeros(h.shape, bool)
                # The 27 m grid does not resolve the bed: near the line only the shape counts, further out the level.
                own = min(1.0, max(0.0, (off - 150) / 350))
                g = np.mean(h[~wet] if (~wet).any() else h) - ph[i] - (line[i] - ph[i]) * (1 - own)
                water = wet.mean() > 0.5
                if lake:
                    g = lake - LAKE_FLOOR_M - ph[i] if water else max(g, lake + SHORE_M - ph[i])
                # The level of Walensee may not flood the lower plain that is still in view behind the train.
                if at[i] > PLAIN_FROM_M and ph[i] > PLAIN_FLOOR_M:
                    g = g if water else max(g, PLAIN_FLOOR_M - ph[i])
                row_h.append(round(g / UNIT_M))
                share = lambda name, steps: round(float(cell(grids[name], x, y).mean()) * steps)
                row_c.append(0 if water else share("forest", 7) | share("built", 3) << 3)
                row_c[-1] |= 32 if water else 0
        heights += row_h
        codes += row_c
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    ts = f"""// Generated by tools/station-refs/legscape.py. Rail: © swisstopo (swissTLM3D). Heights: AWS Terrain Tiles. Land cover: © OpenStreetMap contributors, ODbL 1.0.
export const ZURICH_SARGANS_SCAPE = {{
  startM: {FIRST_M + LEAD_M}, stepM: {STEP_M}, unitM: {UNIT_M},
  offsets: {json.dumps(OFFSETS)},
  heights: '{b64(np.array(heights, "<i2"))}',
  cover: '{b64(np.array(codes, "u1"))}'
}} as const
"""
    Path(out).write_text(ts)
    H = np.array(heights).reshape(len(at), -1) * UNIT_M
    C = np.array(codes).reshape(len(at), -1)
    m = len(OFFSETS)
    for i in range(0, len(at), 10):
        fmt = lambda h, c: " ".join(f"{int(a):5d}{'~' if b & 32 else 'f' if b & 7 > 3 else 'b' if b >> 3 & 3 > 1 else ' '}" for a, b in zip(h, c))
        print(f"{at[i] / 1000:5.1f} {ph[i]:5.0f}", fmt(H[i][m - 1::-1], C[i][m - 1::-1]), "|", fmt(H[i][m:], C[i][m:]))
    print(len(at), "rows", len(ts), "bytes", len(gzip.compress(ts.encode())), "gzip")


if __name__ == "__main__":
    main(*sys.argv[1:])
