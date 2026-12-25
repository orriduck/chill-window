# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0"]
# ///
"""Where the ride goes, for the Itinerary map: uv run tools/station-refs/rideways.py LINE PROFILE.json.gz

PROFILE is the surveyed or traced line that lib/railProfile.mjs turns into the rail of the game. Its way goes to rideWays.json as lat/lon.
tools/world-map/build.mjs draws the leg from there, so the map cannot take another railway than the ride.
"""
import gzip
import json
import sys

import numpy as np

from line import ROOT, load_line, map_coordinates

FILE, OFF_M = ROOT / "tools/station-refs/rideWays.json", 40


def simplify(p, off):
    keep, work = {0, len(p) - 1}, [(0, len(p) - 1)]
    while work:
        a, b = work.pop()
        if b - a < 2:
            continue
        way, rel = p[b] - p[a], p[a + 1:b] - p[a]
        t = np.clip(rel @ way / max(way @ way, 1e-9), 0, 1)
        away = np.hypot(*(rel - t[:, None] * way).T)
        k = a + 1 + int(away.argmax())
        if away.max() > off:
            keep.add(k)
            work += [(a, k), (k, b)]
    return p[sorted(keep)]


def main(name, profile):
    line = load_line(name)
    samples = json.load(gzip.open(profile))["samples"]
    p = np.array([[r[3], r[4]] for r in samples if r[3] is not None])
    lon, lat = map_coordinates(line["epsg"])[0](*simplify(p, OFF_M).T)
    ways = json.loads(FILE.read_text()) if FILE.exists() else {}
    ways[name] = [[round(float(a), 5), round(float(o), 5)] for a, o in zip(lat, lon)]
    FILE.write_text("{\n" + ",\n".join(f"{json.dumps(k)}:{json.dumps(v, separators=(',', ':'))}" for k, v in sorted(ways.items())) + "\n}\n")
    print(f"{name}: {len(lat)} points")


if __name__ == "__main__":
    main(*sys.argv[1:])
