"""Add the real far mountains to the skyline of a station kit.

usage: farskyline.py STATION_ID LAT LON

The kit knows the ground out to 9 or 10 km, so every ridge beyond it is missing. This step reads the AWS Terrain Tiles
(zoom 10) out to 60 km and writes the highest angle of each 2-degree bin to `skyline.mountains` of
public/stations/<id>.json. The city ring draws the higher of the ground and the mountains.
Needs numpy and pillow.
"""
import io
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ZOOM, FROM_M, TO_M, STEP_M = 10, 8_000, 60_000, 120
EYE_M, EARTH_M, REFRACTION = 4, 6_371_000, 0.13
ROOT = Path(__file__).resolve().parents[2]
CACHE = Path.home() / ".cache/chill-window/station-refs/terrarium"
TILE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"
tiles = {}


def tile(x, y):
    if (x, y) not in tiles:
        file = CACHE / f"{ZOOM}-{x}-{y}.png"
        if not file.exists():
            CACHE.mkdir(parents=True, exist_ok=True)
            request = urllib.request.Request(TILE.format(ZOOM, x, y), headers={"User-Agent": "station-map-tool/1.0"})
            file.write_bytes(urllib.request.urlopen(request, timeout=60).read())
        rgb = np.asarray(Image.open(io.BytesIO(file.read_bytes())).convert("RGB")).astype(float)
        tiles[x, y] = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    return tiles[x, y]


def heights(lat, lon):
    n = 256 * 2 ** ZOOM
    px = ((lon + 180) / 360 * n).astype(int)
    py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n).astype(int)
    out = np.zeros(px.shape)
    for x, y in set(zip((px // 256).tolist(), (py // 256).tolist())):
        inside = (px // 256 == x) & (py // 256 == y)
        out[inside] = tile(x, y)[py[inside] % 256, px[inside] % 256]
    return out


def main(station, lat, lon):
    file = ROOT / f"public/stations/{station}.json"
    kit = json.loads(file.read_text())
    base = json.loads((ROOT / f"public/stations/{station}.terrain.json").read_text())["baseM"]
    near = kit["skyline"]["terrain"]
    dist = np.arange(FROM_M, TO_M, STEP_M)
    drop = (1 - REFRACTION) * dist ** 2 / (2 * EARTH_M)
    new = []
    for k in range(len(near)):
        far = -90.0
        for bearing in np.radians(360 / len(near) * (k + np.array([0.1, 0.3, 0.5, 0.7, 0.9]))):
            la = lat + np.degrees(dist * np.cos(bearing) / EARTH_M)
            lo = lon + np.degrees(dist * np.sin(bearing) / (EARTH_M * np.cos(np.radians(lat))))
            far = max(far, float(np.degrees(np.arctan2(heights(la, lo) - drop - base - EYE_M, dist)).max()))
        new.append(round(max(0, far), 2))
    kit["skyline"]["mountains"] = new
    file.write_text(json.dumps(kit, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("higher than the kit silhouette in", sum(b > (a or 0) for a, b in zip(near, new)), "of", len(new), "bins")


if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]), float(sys.argv[3]))
