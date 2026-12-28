# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "rasterio", "pyproj"]
# ///
"""Reusable in-memory NRCan HRDEM 1 m COG overpass / underpass height auditor.

Streams NRCan HRDEM 1 m mosaic Cloud Optimized GeoTIFFs (DSM & DTM) directly
in memory via GDAL ``/vsicurl/`` without writing raster tiles to disk. Masks
``DSM - DTM`` strictly inside each crossing's rotated road/bridge deck
footprint so roadside tree canopies cannot inflate overpass heights.

Emits the exact same JSON + Markdown delta report contract established by
``tools/station-refs/lidarBridgeAudit.py`` (``site``, ``km``, ``lidar_dataset``,
``method``, ``n_points``, ``iqr_m``, ``clusters_m``, ``real_height_m``,
``game_height_m``, ``delta_m``, ``status``).

usage:
  uv run tools/station-refs/lidarHrdemAudit.py --manifest /tmp/cw-lidar-p2-verify/sites.json \\
      --json /tmp/cw-lidar-p2-verify/audit-before.json \\
      --md /tmp/cw-lidar-p2-verify/audit-before.md
"""
from __future__ import annotations

import argparse
import json
import math
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds

DEFAULT_DATASET = "hrdem-mosaic-1m"
DEFAULT_STAC_URL = "https://datacube.services.geo.ca/stac/api/search"
DEFAULT_DSM_URL = "https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/9_3-mosaic-1m-dsm.tif"
DEFAULT_DTM_URL = "https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/9_3-mosaic-1m-dtm.tif"
DEFAULT_WINDOW_M = 45.0
TOL_OK_M = 0.5
TOL_WARN_M = 1.5
CLUSTER_GAP_M = 2.2
CLUSTER_MIN_SHARE = 0.08


def resolve_hrdem_urls(bbox_wgs84: tuple[float, float, float, float]) -> tuple[str, str, str]:
    """Query NRCan STAC API for HRDEM 1 m DSM/DTM COG hrefs covering bbox."""
    minx, miny, maxx, maxy = bbox_wgs84
    url = f"{DEFAULT_STAC_URL}?collections={DEFAULT_DATASET}&bbox={minx},{miny},{maxx},{maxy}&limit=5"
    req = urllib.request.Request(url, headers={"User-Agent": "chill-window-tools/1.0"})
    try:
        data = json.loads(urllib.request.urlopen(req, timeout=20).read())
        for feat in data.get("features", []):
            assets = feat.get("assets", {})
            dsm = assets.get("dsm", {}).get("href")
            dtm = assets.get("dtm", {}).get("href")
            if dsm and dtm:
                return dsm, dtm, feat.get("id", DEFAULT_DATASET)
    except Exception:
        pass
    return DEFAULT_DSM_URL, DEFAULT_DTM_URL, "9_3-mosaic-1m"


def cluster_heights(
    values: np.ndarray,
    gap_m: float = CLUSTER_GAP_M,
    min_share: float = CLUSTER_MIN_SHARE,
) -> list[dict[str, float]]:
    """Group elevation samples into distinct vertical clusters."""
    if values.size == 0:
        return []
    s = np.sort(values)
    lo, hi = float(s[0]), float(s[-1])
    if hi - lo < gap_m:
        return [{
            "n": int(s.size),
            "p25": round(float(np.percentile(s, 25)), 2),
            "p50": round(float(np.percentile(s, 50)), 2),
            "p75": round(float(np.percentile(s, 75)), 2),
        }]
    bin_w = 0.4
    edges = np.arange(lo, hi + bin_w * 2.0, bin_w)
    counts, _ = np.histogram(s, bins=edges)
    min_bin = max(3, int(s.size * 0.004))
    active = counts >= min_bin
    groups: list[tuple[float, float]] = []
    start: int | None = None
    last_active: int | None = None
    gap_bins = max(1, int(round(gap_m / bin_w)))
    for i, is_act in enumerate(active):
        if is_act:
            if start is None:
                start = i
            last_active = i
        elif start is not None and last_active is not None and (i - last_active) >= gap_bins:
            groups.append((float(edges[start]), float(edges[last_active + 1])))
            start = None
            last_active = None
    if start is not None and last_active is not None:
        groups.append((float(edges[start]), float(edges[last_active + 1])))

    clusters: list[dict[str, float]] = []
    for g_lo, g_hi in groups:
        sub = s[(s >= g_lo) & (s <= g_hi)]
        if sub.size < max(8, int(s.size * min_share)):
            continue
        clusters.append({
            "n": int(sub.size),
            "p25": round(float(np.percentile(sub, 25)), 2),
            "p50": round(float(np.percentile(sub, 50)), 2),
            "p75": round(float(np.percentile(sub, 75)), 2),
        })
    if not clusters:
        clusters.append({
            "n": int(s.size),
            "p25": round(float(np.percentile(s, 25)), 2),
            "p50": round(float(np.percentile(s, 50)), 2),
            "p75": round(float(np.percentile(s, 75)), 2),
        })
    return clusters


def status_for(delta_m: float | None, method: str) -> str:
    if method == "none" or delta_m is None:
        return "no_lidar"
    ad = abs(delta_m)
    if ad <= TOL_OK_M:
        return "ok"
    if ad <= TOL_WARN_M:
        return "warn"
    return "error"


def bearing_unit(bearing_deg: float) -> tuple[float, float, float, float]:
    """Return (ux, uy, rx, ry) in projected East/North metres."""
    az = math.radians(bearing_deg)
    return math.sin(az), math.cos(az), math.cos(az), -math.sin(az)


def audit_site_hrdem(
    dsm_ds: rasterio.DatasetReader,
    dtm_ds: rasterio.DatasetReader,
    transformer: Transformer,
    spec: dict[str, Any],
    dataset_label: str,
    window_m: float = DEFAULT_WINDOW_M,
) -> dict[str, Any]:
    lat = float(spec["lat"])
    lon = float(spec["lon"])
    kind = str(spec.get("kind", "over"))
    game_h = float(spec["game_height_m"])
    half_width_m = float(spec.get("half_m") or 4.0)
    road_bearing = float(spec.get("bearing_deg") if spec.get("bearing_deg") is not None else 0.0)
    rail_bearing = float(spec.get("rail_bearing_deg") if spec.get("rail_bearing_deg") is not None else (road_bearing + 90.0))

    cx, cy = transformer.transform(lon, lat)
    win = from_bounds(cx - window_m, cy - window_m, cx + window_m, cy + window_m, dsm_ds.transform)
    win = win.round_offsets().round_lengths()

    z_dsm = dsm_ds.read(1, window=win, boundless=True, fill_value=np.nan).astype(np.float32)
    z_dtm = dtm_ds.read(1, window=win, boundless=True, fill_value=np.nan).astype(np.float32)
    if dsm_ds.nodata is not None:
        z_dsm[z_dsm == dsm_ds.nodata] = np.nan
    if dtm_ds.nodata is not None:
        z_dtm[z_dtm == dtm_ds.nodata] = np.nan
    valid = np.isfinite(z_dsm) & np.isfinite(z_dtm)

    # Pixel centre coordinates in dataset CRS (EPSG:3979 metres).
    w_tf = rasterio.windows.transform(win, dsm_ds.transform)
    rows, cols = z_dsm.shape
    xs = w_tf.c + (np.arange(cols, dtype=np.float64) + 0.5) * w_tf.a
    ys = w_tf.f + (np.arange(rows, dtype=np.float64) + 0.5) * w_tf.e
    grid_x, grid_y = np.meshgrid(xs, ys)
    dx = grid_x - cx
    dy = grid_y - cy

    # Compute local rotated coordinates for the crossing road and rail line.
    rux, ruy, rrx, rry = bearing_unit(road_bearing)
    road_along = dx * rux + dy * ruy
    road_across = dx * rrx + dy * rry

    tux, tuy, trx, try_ = bearing_unit(rail_bearing)
    rail_along = dx * tux + dy * tuy
    rail_across = dx * trx + dy * try_

    w_lim = max(1.8, half_width_m - 0.5)
    diff = z_dsm - z_dtm

    if kind == "over":
        # Road bridge deck spans over the rail. Mask strictly to the road-deck
        # footprint so roadside tree canopies never inflate deck heights.
        m_deck = valid & (np.abs(road_along) <= 10.0) & (np.abs(road_across) <= w_lim)
        deck_diff = diff[m_deck]
        deck_dsm = z_dsm[m_deck]
        # Keep elevated deck returns (> 2.5 m above bare-earth DTM).
        elev = deck_diff > 2.5
        deck_pts = deck_dsm[elev]
        deck_rel_pts = deck_diff[elev]

        # Bare-earth rail datum sampled along rail flanking the bridge (outside deck).
        m_rail_gnd = (
            valid
            & (np.abs(rail_along) >= max(10.0, half_width_m + 5.0))
            & (np.abs(rail_along) <= 35.0)
            & (np.abs(rail_across) <= 4.0)
        )
        gnd_pts = z_dtm[m_rail_gnd]
        if gnd_pts.size < 20:
            gnd_pts = z_dtm[valid & (dx * dx + dy * dy <= 25.0 * 25.0)]
    else:
        # Underpass: rail bridge deck spans over the sunken road.
        # Measure rail deck strictly inside the rail corridor footprint.
        m_deck = valid & (np.abs(rail_along) <= 8.0) & (np.abs(rail_across) <= 4.0)
        deck_diff = diff[m_deck]
        deck_dsm = z_dsm[m_deck]
        elev = deck_diff > 2.5
        deck_pts = deck_dsm[elev]
        deck_rel_pts = deck_diff[elev]

        # Bare-earth road floor under the rail bridge (within road deck width).
        m_road_gnd = valid & (np.abs(road_along) <= max(6.0, w_lim)) & (np.abs(road_across) <= w_lim)
        gnd_pts = z_dtm[m_road_gnd]
        if gnd_pts.size < 15:
            gnd_pts = z_dtm[valid & (np.abs(road_along) <= 18.0) & (np.abs(road_across) <= w_lim)]

    g_p10 = round(float(np.percentile(gnd_pts, 10)), 2) if gnd_pts.size else None
    g_p50 = round(float(np.percentile(gnd_pts, 50)), 2) if gnd_pts.size else None
    g_p90 = round(float(np.percentile(gnd_pts, 90)), 2) if gnd_pts.size else None

    if deck_rel_pts.size >= 15 and g_p50 is not None:
        method = "dsm_dtm"
        d_p25 = round(float(np.percentile(deck_pts, 25)), 2)
        d_p50 = round(float(np.percentile(deck_pts, 50)), 2)
        d_p75 = round(float(np.percentile(deck_pts, 75)), 2)
        d_p90 = round(float(np.percentile(deck_pts, 90)), 2)
        rel_p25 = float(np.percentile(deck_rel_pts, 25))
        rel_p50 = round(float(np.percentile(deck_rel_pts, 50)), 2)
        rel_p75 = float(np.percentile(deck_rel_pts, 75))
        iqr_m = round(rel_p75 - rel_p25, 2) if kind == "under" else round(d_p75 - d_p25, 2)
        clusters = cluster_heights(deck_pts)
        if kind == "under":
            real_h = round(-rel_p50, 2)
            delta_m = round(game_h - real_h, 2)
        else:
            real_h = round(d_p50 - g_p50, 2)
            delta_m = round(game_h - real_h, 2)
        clusters_rel = []
        base_ref = g_p50
        for cl in clusters:
            rel = round(-(cl["p50"] - base_ref) if kind == "under" else (cl["p50"] - base_ref), 2)
            clusters_rel.append({**cl, "rel_m": rel})
    else:
        method = "none"
        d_p25 = d_p50 = d_p75 = d_p90 = iqr_m = real_h = delta_m = None
        rel_p50 = None
        clusters_rel = []

    return {
        "site": str(spec["site"]),
        "idx": spec.get("idx"),
        "state": spec.get("state", "QC"),
        "km": round(float(spec["km"]), 2),
        "data_m": spec.get("data_m"),
        "kind": kind,
        "cls": spec.get("cls"),
        "half_m": half_width_m,
        "lat": lat,
        "lon": lon,
        "lidar_dataset": dataset_label,
        "method": method,
        "n_points": int(deck_rel_pts.size),
        "n_ground": int(gnd_pts.size),
        "ground_m": {"p10": g_p10, "p50": g_p50, "p90": g_p90},
        "deck_m": {"p25": d_p25, "p50": d_p50, "p75": d_p75, "p90": d_p90},
        "dsm_dtm_p50_m": rel_p50,
        "iqr_m": iqr_m,
        "clusters_m": clusters_rel,
        "real_height_m": real_h,
        "game_height_m": round(game_h, 2),
        "delta_m": delta_m,
        "status": status_for(delta_m, method),
    }


def render_markdown(results: list[dict[str, Any]], title: str = "HRDEM LiDAR Bridge Height Audit") -> str:
    lines = [
        f"# {title}",
        "",
        "| Site | km | Dataset | Method | n (deck / gnd) | IQR (m) | Real height (m) | Game height (m) | Delta (`game - real`) | Status |",
        "| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for r in results:
        real_s = f"{r['real_height_m']:+.2f}" if r["real_height_m"] is not None else "—"
        delta_s = f"{r['delta_m']:+.2f}" if r["delta_m"] is not None else "—"
        iqr_s = f"{r['iqr_m']:.2f}" if r["iqr_m"] is not None else "—"
        lines.append(
            f"| {r['site']} | {r['km']:.2f} | `{r['lidar_dataset']}` | `{r['method']}` | "
            f"{r['n_points']} / {r['n_ground']} | {iqr_s} | {real_s} | {r['game_height_m']:+.2f} | {delta_s} | `{r['status']}` |"
        )
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Stream NRCan HRDEM 1 m COG DSM-DTM in-memory to audit bridge deck heights.")
    ap.add_argument("--manifest", type=Path, required=True, help="JSON manifest describing sites to audit.")
    ap.add_argument("--dsm-url", help="Override HRDEM DSM COG URL.")
    ap.add_argument("--dtm-url", help="Override HRDEM DTM COG URL.")
    ap.add_argument("--dataset", default=DEFAULT_DATASET, help="Dataset label for report.")
    ap.add_argument("--window-m", type=float, default=DEFAULT_WINDOW_M, help="Half-size of COG read window (m).")
    ap.add_argument("--limit", type=int, default=0, help="Limit number of sites (0 = all).")
    ap.add_argument("--json", type=Path, dest="json_out", help="Write JSON report to path.")
    ap.add_argument("--md", type=Path, dest="md_out", help="Write Markdown report to path.")
    args = ap.parse_args(argv)

    doc = json.loads(args.manifest.read_text())
    sites = doc["sites"]
    if args.limit > 0:
        sites = sites[: args.limit]
    corridor = doc.get("corridor", "corridor")
    title = f"HRDEM 1 m LiDAR Bridge Height Audit — {corridor}"

    lons = [float(s["lon"]) for s in sites]
    lats = [float(s["lat"]) for s in sites]
    if args.dsm_url and args.dtm_url:
        dsm_url, dtm_url, label = args.dsm_url, args.dtm_url, args.dataset
    else:
        dsm_url, dtm_url, _ = resolve_hrdem_urls((min(lons), min(lats), max(lons), max(lats)))
        label = args.dataset

    vsicurl_dsm = dsm_url if dsm_url.startswith("/vsicurl/") else f"/vsicurl/{dsm_url}"
    vsicurl_dtm = dtm_url if dtm_url.startswith("/vsicurl/") else f"/vsicurl/{dtm_url}"

    results: list[dict[str, Any]] = []
    with rasterio.open(vsicurl_dsm) as dsm_ds, rasterio.open(vsicurl_dtm) as dtm_ds:
        transformer = Transformer.from_crs("EPSG:4326", dsm_ds.crs, always_xy=True)
        for spec in sites:
            results.append(audit_site_hrdem(dsm_ds, dtm_ds, transformer, spec, label, window_m=args.window_m))

    payload = {"title": title, "dataset": label, "dsm_url": dsm_url, "dtm_url": dtm_url, "results": results}
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(payload, indent=2) + "\n")
    md = render_markdown(results, title=title)
    if args.md_out:
        args.md_out.parent.mkdir(parents=True, exist_ok=True)
        args.md_out.write_text(md)
    print(md)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
