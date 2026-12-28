# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "laspy", "lazrs"]
# ///
"""Reusable in-memory LiDAR highway/ramp centerline profiler.

Streams USGS 3DEP EPT tiles purely in memory for a hero interchange bounding
box, resamples every motorway / ramp / bridge OSM way centerline at regular
intervals, and measures continuous real deck (`c17`) and bare-earth (`c2`)
elevations along the entire way — NOT just track crossing midpoints.

Designed for hero-interchange refinement (Boston I-93, Providence I-95, etc.).

usage:
  uv run tools/station-refs/lidarCenterlineAudit.py \
    --osm /tmp/cw-hero-bos-i93/osm_i93.json \
    --dataset MA_CentralEastern_1_2021 \
    --out /tmp/cw-hero-bos-i93/lidar-centerlines.json
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import io
import json
import math
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import laspy
import numpy as np

EARTH_R_MERCATOR = 6378137.0
EPT_BASE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{dataset}/"


def fetch_bytes(url: str, timeout: int = 60, retries: int = 4) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "chill-window-tools/1.0"})
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except (OSError, urllib.error.URLError) as err:
            last_err = err
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
    assert last_err is not None
    raise last_err


def to_merc(lat_deg: float, lon_deg: float) -> tuple[float, float]:
    x = math.radians(lon_deg) * EARTH_R_MERCATOR
    y = math.log(math.tan(math.pi / 4.0 + math.radians(lat_deg) / 2.0)) * EARTH_R_MERCATOR
    return x, y


def from_merc(x: float, y: float) -> tuple[float, float]:
    lon = math.degrees(x / EARTH_R_MERCATOR)
    lat = math.degrees(2.0 * math.atan(math.exp(y / EARTH_R_MERCATOR)) - math.pi / 2.0)
    return lat, lon


def collect_tiles(base: str, bbox: tuple[float, float, float, float], max_depth: int, min_depth: int = 9) -> list[str]:
    """Walk EPT hierarchy JSONs in memory and collect all tile keys overlapping bbox."""
    x0, y0, x1, y1 = bbox
    meta = json.loads(fetch_bytes(base + "ept.json"))
    root_bounds = meta["bounds"]  # [minx, miny, minz, maxx, maxy, maxz]
    root_hier = json.loads(fetch_bytes(base + "ept-hierarchy/0-0-0-0.json"))

    keys: list[str] = []

    def walk(d: int, ix: int, iy: int, iz: int, hier: dict[str, int], b: list[float]) -> None:
        bx0, by0, bz0, bx1, by1, bz1 = b
        if bx1 < x0 or bx0 > x1 or by1 < y0 or by0 > y1 or bz1 < -50.0 or bz0 > 150.0:
            return
        k = f"{d}-{ix}-{iy}-{iz}"
        cnt = hier.get(k, 0)
        if cnt == 0:
            return
        if cnt == -1:
            sub = json.loads(fetch_bytes(base + f"ept-hierarchy/{k}.json"))
            walk(d, ix, iy, iz, sub, b)
            return
        if d >= min_depth:
            keys.append(k)
        if d >= max_depth:
            return
        mx, my, mz = (bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2
        for cx in (0, 1):
            for cy in (0, 1):
                for cz in (0, 1):
                    nb = [
                        bx0 if cx == 0 else mx,
                        by0 if cy == 0 else my,
                        bz0 if cz == 0 else mz,
                        mx if cx == 0 else bx1,
                        my if cy == 0 else by1,
                        mz if cz == 0 else bz1,
                    ]
                    walk(d + 1, ix * 2 + cx, iy * 2 + cy, iz * 2 + cz, hier, nb)

    walk(0, 0, 0, 0, root_hier, root_bounds)
    return keys


def load_tile_points(base: str, key: str, bbox: tuple[float, float, float, float]) -> tuple[np.ndarray, np.ndarray]:
    """Download one LAZ tile in memory and return (c17_xyz, c2_xyz) clipped to bbox."""
    x0, y0, x1, y1 = bbox
    try:
        raw = fetch_bytes(base + f"ept-data/{key}.laz")
    except (OSError, urllib.error.URLError):
        empty = np.empty((0, 3), dtype=np.float64)
        return empty, empty
    las = laspy.read(io.BytesIO(raw))
    x = np.asarray(las.x, dtype=np.float64)
    y = np.asarray(las.y, dtype=np.float64)
    z = np.asarray(las.z, dtype=np.float64)
    cls = np.asarray(las.classification)
    in_box = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
    m17 = in_box & (cls == 17)
    m2 = in_box & (cls == 2)
    c17 = np.column_stack((x[m17], y[m17], z[m17])) if np.any(m17) else np.empty((0, 3), dtype=np.float64)
    c2 = np.column_stack((x[m2], y[m2], z[m2])) if np.any(m2) else np.empty((0, 3), dtype=np.float64)
    return c17, c2


def resample_polyline(coords: list[tuple[float, float]], step_m: float) -> list[tuple[float, float, float, float]]:
    """Return [(x, y, dist_m, heading_rad), ...] sampled every step_m."""
    if len(coords) < 2:
        return []
    seg_lens = [math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]) for i in range(len(coords) - 1)]
    total = sum(seg_lens)
    if total < 1.0:
        return []
    n = max(2, int(math.ceil(total / step_m)) + 1)
    targets = [total * i / (n - 1) for i in range(n)]
    out: list[tuple[float, float, float, float]] = []
    acc = 0.0
    si = 0
    for td in targets:
        while si < len(seg_lens) - 1 and acc + seg_lens[si] < td:
            acc += seg_lens[si]
            si += 1
        sl = seg_lens[si] or 1e-6
        t = max(0.0, min(1.0, (td - acc) / sl))
        ax, ay = coords[si]
        bx, by = coords[si + 1]
        out.append((ax + (bx - ax) * t, ay + (by - ay) * t, td, math.atan2(by - ay, bx - ax)))
    return out


def cluster_p50(vals: np.ndarray, gap: float = 2.2) -> list[dict[str, float]]:
    if vals.size == 0:
        return []
    s = np.sort(vals)
    groups: list[list[float]] = [[float(s[0])]]
    for v in s[1:]:
        fv = float(v)
        if fv - groups[-1][-1] > gap:
            groups.append([fv])
        else:
            groups[-1].append(fv)
    res = []
    for g in groups:
        if len(g) < max(3, int(s.size * 0.12)):
            continue
        arr = np.asarray(g)
        res.append({
            "n": int(arr.size),
            "p50": round(float(np.percentile(arr, 50)), 2),
            "iqr": round(float(np.percentile(arr, 75) - np.percentile(arr, 25)), 2),
        })
    res.sort(key=lambda d: d["n"], reverse=True)
    return res


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--osm", required=True, type=Path)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--depth", type=int, default=12)
    ap.add_argument("--step", type=float, default=12.0)
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--lat-min", type=float, default=None)
    ap.add_argument("--lat-max", type=float, default=None)
    ap.add_argument("--lon-min", type=float, default=None)
    ap.add_argument("--lon-max", type=float, default=None)
    args = ap.parse_args()

    osm = json.loads(args.osm.read_text())
    nodes: dict[int, tuple[float, float]] = {}
    for el in osm["elements"]:
        if el["type"] == "node":
            nodes[el["id"]] = (el["lat"], el["lon"])

    ways = []
    for el in osm["elements"]:
        if el["type"] != "way":
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "")
        is_br = tags.get("bridge") in ("yes", "viaduct")
        if hw in ("motorway", "motorway_link", "trunk", "trunk_link") or (is_br and hw in ("primary", "secondary", "tertiary")):
            pts = [nodes[nid] for nid in el["nodes"] if nid in nodes]
            if len(pts) < 2:
                continue
            ways.append((el["id"], tags, pts))

    lats = [p[0] for _, _, pts in ways for p in pts]
    lons = [p[1] for _, _, pts in ways for p in pts]
    lat0 = args.lat_min if args.lat_min is not None else min(lats)
    lat1 = args.lat_max if args.lat_max is not None else max(lats)
    lon0 = args.lon_min if args.lon_min is not None else min(lons)
    lon1 = args.lon_max if args.lon_max is not None else max(lons)

    # Note: Web Mercator scales distance by sec(lat); add ~30 m margin.
    x0, y0 = to_merc(lat0, lon0)
    x1, y1 = to_merc(lat1, lon1)
    bbox = (min(x0, x1) - 40.0, min(y0, y1) - 40.0, max(x0, x1) + 40.0, max(y0, y1) + 40.0)
    cos_lat = math.cos(math.radians((lat0 + lat1) / 2.0))

    base = EPT_BASE.format(dataset=args.dataset)
    print(f"Collecting tiles for {args.dataset} depth<={args.depth} ...", file=sys.stderr)
    keys = collect_tiles(base, bbox, args.depth)
    print(f"Found {len(keys)} overlapping tiles; streaming in memory...", file=sys.stderr)

    c17_list: list[np.ndarray] = []
    c2_list: list[np.ndarray] = []
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(load_tile_points, base, k, bbox) for k in keys]
        for fut in cf.as_completed(futs):
            a17, a2 = fut.result()
            if a17.size:
                c17_list.append(a17)
            if a2.size:
                c2_list.append(a2)

    c17 = np.vstack(c17_list) if c17_list else np.empty((0, 3), dtype=np.float64)
    c2 = np.vstack(c2_list) if c2_list else np.empty((0, 3), dtype=np.float64)
    print(f"Loaded {c17.shape[0]:,} c17 bridge pts, {c2.shape[0]:,} c2 ground pts", file=sys.stderr)

    results: list[dict[str, Any]] = []
    for wid, tags, pts in ways:
        mpts = [to_merc(la, lo) for la, lo in pts]
        samples = resample_polyline(mpts, args.step / cos_lat)
        if not samples:
            continue
        lanes = float(tags.get("lanes", 2)) if str(tags.get("lanes", "")).replace(".", "").isdigit() else 2.0
        half_w_merc = max(4.0, lanes * 1.8) / cos_lat
        along_m = 6.0 / cos_lat
        prof = []
        for sx, sy, sd_merc, heading in samples:
            ux, uy = math.cos(heading), math.sin(heading)
            vx, vy = -uy, ux
            # c17 rotated box
            d17 = c17[:, :2] - np.array([sx, sy]) if c17.size else np.empty((0, 2))
            if d17.size:
                box = (np.abs(d17[:, 0]) <= half_w_merc + along_m) & (np.abs(d17[:, 1]) <= half_w_merc + along_m)
                if np.any(box):
                    sub = d17[box]
                    zs = c17[box, 2]
                    al = sub[:, 0] * ux + sub[:, 1] * uy
                    ac = sub[:, 0] * vx + sub[:, 1] * vy
                    in_strip = (np.abs(al) <= along_m) & (np.abs(ac) <= half_w_merc)
                    cl = cluster_p50(zs[in_strip]) if np.any(in_strip) else []
                else:
                    cl = []
            else:
                cl = []
            # c2 radius
            gz = None
            if c2.size:
                d2 = np.hypot(c2[:, 0] - sx, c2[:, 1] - sy)
                m2 = d2 <= 18.0 / cos_lat
                if np.any(m2):
                    gz = round(float(np.percentile(c2[m2, 2], 50)), 2)
            la, lo = from_merc(sx, sy)
            prof.append({
                "d_m": round(sd_merc * cos_lat, 1),
                "lat": round(la, 6),
                "lon": round(lo, 6),
                "ground_z": gz,
                "deck_clusters": cl,
            })
        results.append({
            "way_id": wid,
            "highway": tags.get("highway"),
            "name": tags.get("name", tags.get("ref", "")),
            "layer": tags.get("layer", ""),
            "bridge": tags.get("bridge", ""),
            "lanes": tags.get("lanes", ""),
            "width": tags.get("width", ""),
            "oneway": tags.get("oneway", ""),
            "profile": prof,
        })

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({
        "dataset": args.dataset,
        "c17_points": int(c17.shape[0]),
        "c2_points": int(c2.shape[0]),
        "ways": results,
    }, indent=1))
    print(f"Wrote {len(results)} way profiles to {args.out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
