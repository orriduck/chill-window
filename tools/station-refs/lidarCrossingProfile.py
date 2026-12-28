# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "laspy", "lazrs"]
# ///
"""Reusable continuous LiDAR profiler for highway/ramp crossing polylines.

Reuses `EptStreamClient` from `lidarBridgeAudit.py` to stream USGS 3DEP EPT
point clouds strictly in memory and sample ASPRS class 17 (bridge deck) and
class 2 (bare-earth ground) ALONG every vertex of each crossing polyline —
not just the track-crossing midpoint.

usage:
  uv run tools/station-refs/lidarCrossingProfile.py \
      --dataset RI_Statewide_1_D22 \
      --input /tmp/cw-hero-pvd-i95/crossings-latlon.json \
      --out /tmp/cw-hero-pvd-i95/lidar-profile.json
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lidarBridgeAudit import DEFAULT_DEPTH, DEFAULT_EPT_TEMPLATE, EptStreamClient, to_mercator


def sample_point(
    pts_x: np.ndarray,
    pts_y: np.ndarray,
    pts_z: np.ndarray,
    pts_c: np.ndarray,
    mx: float,
    my: float,
    ux: float,
    uy: float,
    half_along_m: float,
    half_across_m: float,
    ground_radius_m: float,
) -> dict[str, Any]:
    """Sample c17 deck points in a rotated box around (mx, my) and c2 ground nearby."""
    dx = pts_x - mx
    dy = pts_y - my
    # Quick bounding-box prefilter
    r = max(ground_radius_m, math.hypot(half_along_m, half_across_m))
    near = (np.abs(dx) <= r) & (np.abs(dy) <= r)
    if not np.any(near):
        return {"n_c17": 0, "n_c2": 0, "c17_clusters": [], "c2_p10": None, "c2_p50": None}
    dx = dx[near]
    dy = dy[near]
    z = pts_z[near]
    c = pts_c[near]

    # Ground (class 2) within radius
    gmask = (c == 2) & ((dx * dx + dy * dy) <= ground_radius_m * ground_radius_m)
    gz = z[gmask]
    c2_p10 = round(float(np.percentile(gz, 10)), 2) if gz.size >= 5 else None
    c2_p50 = round(float(np.percentile(gz, 50)), 2) if gz.size >= 5 else None

    # Bridge deck (class 17) inside rotated road rectangle
    along = dx * ux + dy * uy
    across = -dx * uy + dy * ux
    dmask = (c == 17) & (np.abs(along) <= half_along_m) & (np.abs(across) <= half_across_m)
    dz = z[dmask]
    clusters: list[dict[str, float]] = []
    if dz.size >= 5:
        s = np.sort(dz)
        # Split into vertical tiers separated by > 2.0 m
        splits = np.where(np.diff(s) > 2.0)[0] + 1
        for tier in np.split(s, splits):
            if tier.size < max(4, int(s.size * 0.08)):
                continue
            clusters.append({
                "n": int(tier.size),
                "p25": round(float(np.percentile(tier, 25)), 2),
                "p50": round(float(np.percentile(tier, 50)), 2),
                "p75": round(float(np.percentile(tier, 75)), 2),
            })

    return {
        "n_c17": int(dz.size),
        "n_c2": int(gz.size),
        "c17_clusters": clusters,
        "c2_p10": c2_p10,
        "c2_p50": c2_p50,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Continuous LiDAR profiler for crossing polylines")
    ap.add_argument("--dataset", required=True, help="USGS 3DEP EPT dataset id (e.g. RI_Statewide_1_D22)")
    ap.add_argument("--input", required=True, help="JSON list of crossings with pts: [{run,lat,lon,h,railY}]")
    ap.add_argument("--out", required=True, help="Output JSON path")
    ap.add_argument("--depth", type=int, default=DEFAULT_DEPTH)
    ap.add_argument("--along-m", type=float, default=6.0)
    ap.add_argument("--ground-radius-m", type=float, default=16.0)
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()

    items = json.loads(Path(args.input).read_text())
    # Compute overall Mercator bbox
    all_mx, all_my = [], []
    for it in items:
        for p in it["pts"]:
            mx, my = to_mercator(p["lat"], p["lon"])
            p["mx"], p["my"] = mx, my
            all_mx.append(mx)
            all_my.append(my)

    import concurrent.futures as cf
    mid_lat = sum(p["lat"] for it in items for p in it["pts"]) / sum(len(it["pts"]) for it in items)
    merc_scale = 1.0 / max(1e-6, math.cos(math.radians(mid_lat)))
    pad = 25.0 * merc_scale
    xmin, xmax = min(all_mx) - pad, max(all_mx) + pad
    ymin, ymax = min(all_my) - pad, max(all_my) + pad

    client = EptStreamClient(DEFAULT_EPT_TEMPLATE.format(dataset=args.dataset), workers=args.workers)
    tiles = client._collect_tiles(xmin, xmax, ymin, ymax, args.depth)
    print(f"[ept] {args.dataset}: fetching {len(tiles)} tiles in memory (depth={args.depth}, merc_scale={merc_scale:.3f})...", flush=True)

    xs, ys, zs, cs = [], [], [], []
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for _key, (tx, ty, tz, tc) in ex.map(client._fetch_tile, tiles):
            keep = ((tc == 2) | (tc == 17)) & (tx >= xmin) & (tx <= xmax) & (ty >= ymin) & (ty <= ymax)
            if np.any(keep):
                xs.append(tx[keep])
                ys.append(ty[keep])
                zs.append(tz[keep])
                cs.append(tc[keep])
    if not xs:
        raise RuntimeError("No c2/c17 points found in bbox!")
    pts_x = np.concatenate(xs)
    pts_y = np.concatenate(ys)
    pts_z = np.concatenate(zs)
    pts_c = np.concatenate(cs)
    print(f"[ept] loaded {pts_x.size:,} c2+c17 points (c17={(pts_c == 17).sum():,}, c2={(pts_c == 2).sum():,})", flush=True)

    results = []
    for it in items:
        pts = it["pts"]
        half_across = max(2.0, float(it.get("halfM", 4.0)) - 0.5) * merc_scale
        prof = []
        for i, p in enumerate(pts):
            a = pts[max(0, i - 1)]
            b = pts[min(len(pts) - 1, i + 1)]
            vx, vy = b["mx"] - a["mx"], b["my"] - a["my"]
            vlen = math.hypot(vx, vy) or 1.0
            ux, uy = vx / vlen, vy / vlen
            s = sample_point(pts_x, pts_y, pts_z, pts_c, p["mx"], p["my"], ux, uy, args.along_m * merc_scale, half_across, args.ground_radius_m * merc_scale)
            prof.append({
                "i": i,
                "run": round(float(p["run"]), 1),
                "past": round(float(p["past"]), 1),
                "lat_m": round(float(p["lat_m"]), 1),
                "game_h": round(float(p["h"]), 2),
                "rail_y": round(float(p.get("railY", 0.0)), 2),
                **s,
            })
        results.append({
            "idx": it["idx"],
            "kind": it["kind"],
            "cls": it["cls"],
            "halfM": it["halfM"],
            "km": it["km"],
            "profile": prof,
        })

    Path(args.out).write_text(json.dumps({"dataset": args.dataset, "results": results}, indent=2))
    print(f"[done] wrote {args.out}", flush=True)


if __name__ == "__main__":
    main()
