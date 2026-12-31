"""Rebuild Sargans terrain after legscape.py and legcrossings.py.
Input is an osmium export of OSM railway ways. See ALPINE_LEG_REPAIR.md.
Usage: python3 tools/station-packs/alpineTerrain.py rail.geojson
"""

import base64
import json
import math
import re
import struct
import sys
from functools import cache
from io import BytesIO
from itertools import pairwise
from pathlib import Path
from urllib.request import urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
LINE = ROOT / "src/generated/lines/sargans-innsbruck"
PROFILE_STEP_M = 100  # src/world/railProfile.ts
# West and east portals in the survey, and western portal in OSM lon/lat.
BORE = (108138, 109782)
WEST = (10.4658808, 47.1221607)
METRE = math.pi * 6371008.8 / 180
SX = METRE * math.cos(math.radians(WEST[1]))


@cache
def tile(x, y):
    path = Path.home() / f".cache/chill-window/station-refs/terrarium/14-{x}-{y}.png"
    if not path.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/{x}/{y}.png"
        with urlopen(url, timeout=30) as response:
            data = response.read()
        Image.open(BytesIO(data)).verify()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return Image.open(path).convert("RGB")


def elevation(lon, lat):
    size = 256 * 2**14
    x = int((lon + 180) / 360 * size)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size)
    r, g, b = tile(x // 256, y // 256).getpixel((x % 256, y % 256))
    return 256 * r + g + b / 256 - 32768


def bore_axis(features):
    ways = [
        f["geometry"]["coordinates"]
        for f in features
        if f["properties"].get("railway") == "rail" and f["properties"].get("tunnel") == "yes"
    ]
    (way,) = [
        w if w[0][0] < w[-1][0] else w[::-1]
        for w in ways
        if any(math.dist(p, WEST) < 0.00002 for p in (w[0], w[-1]))
    ]
    points = [((x - WEST[0]) * SX, (y - WEST[1]) * METRE) for x, y in way]
    lengths = [0.0]
    for a, b in pairwise(points):
        lengths.append(lengths[-1] + math.dist(a, b))
    start, end = BORE
    if abs(lengths[-1] - (end - start)) > 10:
        raise ValueError("Recheck tunnel alignment against the rail survey")

    def point(m):
        s = (m - start) / (end - start) * lengths[-1]
        i = next(k for k in range(1, len(points)) if lengths[k] >= s)
        t = (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1])
        return tuple(a + t * (b - a) for a, b in zip(points[i - 1], points[i]))

    return point


def rebuild_bore(geojson):
    point = bore_axis(json.loads(geojson.read_text())["features"])
    path = LINE / "scape.ts"
    source = path.read_text()
    profile = (LINE / "profile.ts").read_text()
    values = re.search(r"export const CM: [^=]+=[^\[]*\[([^\]]+)\]", profile)[1]
    cm = [int(value) for value in values.split(",") if value.strip()]
    offsets = json.loads(re.search(r"offsets: (\[.*?\])", source)[1])
    first, step, unit = map(float, re.search(r"startM: (\d+), stepM: (\d+), unitM: ([\d.]+)", source).groups())
    encoded = re.search(r"heights: '([^']+)'", source)[1]
    heights = bytearray(base64.b64decode(encoded, validate=True))
    if (
        len(heights) % (4 * len(offsets))
        or step != 320
        or offsets[:9] != [16, 32, 55, 90, 140, 210, 320, 480, 750]
    ):
        raise ValueError("Recheck scape sample spacing and encoding")
    # Same vertical datum at both ends. The survey stores centimetres relative to Sargans.
    origin = json.loads((ROOT / "tools/station-refs/rideWays.json").read_text())["sargans-innsbruck"][0]
    zero = elevation(*origin[::-1])
    for row in range(len(heights) // (4 * len(offsets))):
        m = first + row * step
        if not BORE[0] + step / 2 <= m <= BORE[1] - step / 2:
            continue
        i, rem = divmod(int(m), PROFILE_STEP_M)
        rail = zero + (cm[i] + (cm[i + 1] - cm[i]) * rem / PROFILE_STEP_M) / 100
        # Only inner bands subtract the surface over the centreline in legscape.py.
        # Here it is the roof of the mountain. Reference the rail inside it instead.
        for side in (-1, 1):
            for k, offset in enumerate(offsets):
                if offset >= 500:
                    break
                lo = (offsets[k - 1] + offset) / 2 if k else 8
                hi = (offset + offsets[k + 1]) / 2
                samples = []
                for a in range(9):
                    t = m + step * (a / 8 - 0.5)
                    x, y = point(t)
                    u, v = point(t - 10), point(t + 10)
                    dx, dy = (v[0] - u[0]) / math.dist(u, v), (v[1] - u[1]) / math.dist(u, v)
                    for j in range(7):
                        off = side * (lo + j * (hi - lo) / 6)
                        samples.append(elevation(WEST[0] + (x + dy * off) / SX, WEST[1] + (y - dx * off) / METRE))
                if min(samples) <= 0:
                    raise ValueError("Invalid Alpine DEM sample")
                index = (row * 2 + int(side > 0)) * len(offsets) + k
                value = round((sum(samples) / len(samples) - rail) / unit)
                struct.pack_into("<h", heights, index * 2, value)
                print(int(m), side * offset, round(rail, 1), value * unit)
    return path, source.replace(encoded, base64.b64encode(heights).decode())


def rebuild_approaches():
    # OSM Staatsstrasse bridge crossing the two tracks at 4.9735 km. Negative right is left.
    lat, lon, bearing = 47.075722, 9.485694, 0.606
    metres_lon = 111195 * math.cos(math.radians(lat))

    def ground(m, right):
        east = (m - 4973.5) * math.sin(bearing) + right * math.cos(bearing)
        north = (m - 4973.5) * math.cos(bearing) - right * math.sin(bearing)
        height = elevation(lon + east / metres_lon, lat + north / 111195)
        if height <= 0:
            raise ValueError("Invalid Alpine DEM sample")
        return round(height, 1)

    rows = []
    for right in range(-760, -59, 100):
        # Overlap the 100 m bands to avoid a step between the sampled sections.
        row = [35, 95]
        for m in range(4510, 5190, 60):
            row.extend((m, right, round(ground(m, right) - ground(m, 0), 1)))
        rows.append(row)
    # Restore the west fill along the decoded crossing at 4973.5 m.
    rows.append([6, 19, 4975, -8.5, 6.7, 4981.5, -50.5, 3.3, 4990, -105.5, -1.2, 4997, -137.5, -2.4])
    # Rheinaustrasse ends on a fill at the western junction. Interpolate the
    # approach to the nearest street node at the decoded abutment grade.
    rows.append([5, 14, 15027.5, -158, 5.7, 15028.5, -137.5, 6.8, 15029, -131, 7.4])
    path = LINE / "crossings.ts"
    source = path.read_text()
    grades = "  roadGrades: [\n" + ",\n".join("    " + json.dumps(row) for row in rows) + "\n  ],\n"
    if grades in source:
        return path, source
    if "roadGrades:" in source or source.count("  piers:") != 1:
        raise ValueError("Review existing grades before applying the Trübbach survey")
    return path, source.replace("  piers:", grades + "  piers:")


if __name__ == "__main__":
    for output, text in (rebuild_bore(Path(sys.argv[1])), rebuild_approaches()):
        if output.read_text() != text:
            output.write_text(text)
