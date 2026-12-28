# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "laspy", "lazrs"]
# ///
"""Reusable in-memory LiDAR overpass / underpass height auditor.

Streams USGS 3DEP EPT point clouds directly in memory (class 17 = bridge deck,
class 2 = bare-earth ground, class 1 = unclassified masked strictly inside the
crossing's rotated road-deck rectangle when class 17 is absent) without writing
LAZ tiles to disk. Compares real relative deck/clearance heights against
current in-game CrossingData heights, and emits a structured JSON + Markdown
delta report.

The same JSON report contract (`site`, `km`, `lidar_dataset`, `n_points`,
`method`, `real_height_m`, `game_height_m`, `delta_m`, `iqr_m`, `status`) is
shared by future provider adapters such as Québec NRCan HRDEM 1 m COG.

usage:
  uv run tools/station-refs/lidarBridgeAudit.py --manifest sites.json \\
      --json /tmp/audit.json --md /tmp/audit.md

  uv run tools/station-refs/lidarBridgeAudit.py \\
      --site "Malden Center" --km 16.16 --lat 42.427317 --lon -71.073972 \\
      --kind under --game-height -5.00 --dataset MA_CentralEastern_1_2021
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
from collections import OrderedDict
from pathlib import Path
from typing import Any

import laspy
import numpy as np

DEFAULT_EPT_TEMPLATE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{dataset}/"
DEFAULT_DEPTH = 12
DEFAULT_RADIUS_M = 18.0
DEFAULT_WORKERS = 8
DEFAULT_TILE_CACHE = 48
EARTH_R_MERCATOR = 6378137.0
TOL_OK_M = 0.5
TOL_WARN_M = 1.5
CLUSTER_GAP_M = 2.2
CLUSTER_MIN_SHARE = 0.08


def fetch_bytes(url: str, timeout: int = 60, retries: int = 4) -> bytes:
    """Fetch a URL purely in memory with retry/backoff."""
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


def to_mercator(lat_deg: float, lon_deg: float) -> tuple[float, float]:
    x = math.radians(lon_deg) * EARTH_R_MERCATOR
    y = math.log(math.tan(math.pi / 4.0 + math.radians(lat_deg) / 2.0)) * EARTH_R_MERCATOR
    return x, y


def cluster_heights(
    values: np.ndarray,
    gap_m: float = CLUSTER_GAP_M,
    min_share: float = CLUSTER_MIN_SHARE,
) -> list[dict[str, float]]:
    """Group bridge-deck Z elevations into distinct vertical deck tiers."""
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


class EptStreamClient:
    """Streams USGS 3DEP EPT metadata & LAZ tiles strictly in memory with LRU eviction."""

    def __init__(self, base_url: str, workers: int = DEFAULT_WORKERS, max_cached: int = DEFAULT_TILE_CACHE) -> None:
        self.base_url = base_url.rstrip("/") + "/"
        self.workers = workers
        self.max_cached = max_cached
        self.ept = json.loads(fetch_bytes(self.base_url + "ept.json"))
        self.bounds = self.ept["bounds"]
        self.span = self.bounds[3] - self.bounds[0]
        self._hier_cache: dict[str, dict[str, int]] = {}
        self._tile_cache: OrderedDict[str, tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]] = OrderedDict()

    def _hier(self, key: str) -> dict[str, int]:
        if key not in self._hier_cache:
            self._hier_cache[key] = json.loads(fetch_bytes(f"{self.base_url}ept-hierarchy/{key}.json"))
        return self._hier_cache[key]

    def _hit(self, key: str, xmin: float, xmax: float, ymin: float, ymax: float) -> bool:
        d, x, y, _ = map(int, key.split("-"))
        s = self.span / (2 ** d)
        bx0 = self.bounds[0] + x * s
        by0 = self.bounds[1] + y * s
        return bx0 < xmax and bx0 + s > xmin and by0 < ymax and by0 + s > ymin

    def _collect_tiles(self, xmin: float, xmax: float, ymin: float, ymax: float, max_depth: int) -> list[str]:
        tiles: list[str] = []
        stack = ["0-0-0-0"]
        visited: set[str] = set()
        while stack:
            key = stack.pop()
            if key in visited:
                continue
            visited.add(key)
            for child, n in self._hier(key).items():
                if not self._hit(child, xmin, xmax, ymin, ymax):
                    continue
                depth = int(child.split("-")[0])
                if n == -1 and child != key:
                    if depth <= max_depth:
                        stack.append(child)
                elif n > 0 and depth <= max_depth:
                    tiles.append(child)
        return tiles

    def _fetch_tile(self, key: str) -> tuple[str, tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]]:
        raw = fetch_bytes(f"{self.base_url}ept-data/{key}.laz")
        las = laspy.read(io.BytesIO(raw))
        c = np.asarray(las.classification, dtype=np.uint8)
        # Keep bare-earth (2), bridge deck (17), and unclassified (1) for polygon-masked fallback.
        keep = (c == 1) | (c == 2) | (c == 17)
        return key, (
            np.asarray(las.x[keep], dtype=np.float64),
            np.asarray(las.y[keep], dtype=np.float64),
            np.asarray(las.z[keep], dtype=np.float32),
            c[keep],
        )

    def _ensure_tiles(self, tiles: list[str]) -> None:
        missing = [t for t in tiles if t not in self._tile_cache]
        if missing:
            with cf.ThreadPoolExecutor(max_workers=self.workers) as ex:
                for key, payload in ex.map(self._fetch_tile, missing):
                    self._tile_cache[key] = payload
                    self._tile_cache.move_to_end(key)
        for t in tiles:
            if t in self._tile_cache:
                self._tile_cache.move_to_end(t)
        while len(self._tile_cache) > self.max_cached:
            self._tile_cache.popitem(last=False)

    def query_deck_and_ground(
        self,
        lat: float,
        lon: float,
        radius_m: float,
        max_depth: int,
        bearing_deg: float | None = None,
        half_width_m: float | None = None,
        along_half_m: float = 8.0,
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Return (c2_z, c17_z, c1_masked_z) near (lat, lon).

        c2 is sampled within radius_m.
        c17 and c1 are masked strictly inside the rotated road-deck rectangle
        when bearing_deg and half_width_m are provided (otherwise within radius_m).
        """
        cx, cy = to_mercator(lat, lon)
        scale = 1.0 / max(1e-6, math.cos(math.radians(lat)))
        r_merc = radius_m * scale
        tiles = self._collect_tiles(cx - r_merc, cx + r_merc, cy - r_merc, cy + r_merc, max_depth)
        if not tiles:
            empty = np.empty(0, dtype=np.float32)
            return empty, empty, empty

        self._ensure_tiles(tiles)

        use_rect = bearing_deg is not None and half_width_m is not None and half_width_m > 0
        if use_rect:
            az = math.radians(float(bearing_deg))
            ux, uy = math.sin(az), math.cos(az)     # along road (east, north)
            rx, ry = math.cos(az), -math.sin(az)    # right of road
            a_lim = along_half_m * scale
            w_lim = max(2.0, float(half_width_m) - 0.5) * scale

        c2_parts: list[np.ndarray] = []
        c17_parts: list[np.ndarray] = []
        c1_parts: list[np.ndarray] = []
        r2 = r_merc * r_merc

        for t in tiles:
            x, y, z, c = self._tile_cache[t]
            if x.size == 0:
                continue
            dx = x - cx
            dy = y - cy
            m_rad = (dx * dx + dy * dy) <= r2
            if not np.any(m_rad):
                continue
            m2 = m_rad & (c == 2)
            if np.any(m2):
                c2_parts.append(z[m2])

            if use_rect:
                along = dx * ux + dy * uy
                across = dx * rx + dy * ry
                m_deck = (np.abs(along) <= a_lim) & (np.abs(across) <= w_lim)
            else:
                m_deck = m_rad
            if not np.any(m_deck):
                continue
            m17 = m_deck & (c == 17)
            if np.any(m17):
                c17_parts.append(z[m17])
            m1 = m_deck & (c == 1)
            if np.any(m1):
                c1_parts.append(z[m1])

        empty = np.empty(0, dtype=np.float32)
        c2 = np.concatenate(c2_parts) if c2_parts else empty
        c17 = np.concatenate(c17_parts) if c17_parts else empty
        c1 = np.concatenate(c1_parts) if c1_parts else empty
        return c2, c17, c1


def status_for(delta_m: float | None, method: str) -> str:
    if method == "none" or delta_m is None:
        return "no_lidar"
    ad = abs(delta_m)
    if ad <= TOL_OK_M:
        return "ok"
    if ad <= TOL_WARN_M:
        return "warn"
    return "error"


def audit_site(client: EptStreamClient, spec: dict[str, Any]) -> dict[str, Any]:
    lat = float(spec["lat"])
    lon = float(spec["lon"])
    radius_m = float(spec.get("radius_m", DEFAULT_RADIUS_M))
    depth = int(spec.get("depth", DEFAULT_DEPTH))
    kind = str(spec.get("kind", "over"))
    game_h = float(spec["game_height_m"])
    dataset = str(spec.get("dataset", ""))
    bearing_deg = float(spec["bearing_deg"]) if spec.get("bearing_deg") is not None else None
    half_width_m = float(spec["half_m"]) if spec.get("half_m") is not None else None
    rail_m = float(spec["rail_m"]) if spec.get("rail_m") is not None else None

    c2, c17, c1 = client.query_deck_and_ground(
        lat, lon, radius_m, depth,
        bearing_deg=bearing_deg,
        half_width_m=half_width_m,
    )
    g_p10 = round(float(np.percentile(c2, 10)), 2) if c2.size else None
    g_p50 = round(float(np.percentile(c2, 50)), 2) if c2.size else None
    g_p90 = round(float(np.percentile(c2, 90)), 2) if c2.size else None

    # Prefer ASPRS c17 (bridge deck). Fall back to road-deck-masked c1 only when
    # c17 has fewer than 15 points and we have ground/rail reference.
    if c17.size >= 15:
        deck_pts = c17
        method = "c17"
    elif c1.size >= 25 and (g_p50 is not None or rail_m is not None):
        # Drop ground-level / road-paint clutter below 2.5 m above ground for overpasses.
        if kind == "over":
            ref = rail_m if rail_m is not None else (g_p50 or 0.0)
            deck_pts = c1[c1 > ref + 3.0]
        else:
            deck_pts = c1
        method = "c1_masked" if deck_pts.size >= 20 else "none"
    else:
        deck_pts = np.empty(0, dtype=np.float32)
        method = "none"

    d_p25 = round(float(np.percentile(deck_pts, 25)), 2) if deck_pts.size else None
    d_p50 = round(float(np.percentile(deck_pts, 50)), 2) if deck_pts.size else None
    d_p75 = round(float(np.percentile(deck_pts, 75)), 2) if deck_pts.size else None
    d_p90 = round(float(np.percentile(deck_pts, 90)), 2) if deck_pts.size else None
    iqr_m = round(d_p75 - d_p25, 2) if (d_p75 is not None and d_p25 is not None) else None
    clusters = cluster_heights(deck_pts)

    real_h: float | None = None
    delta_m: float | None = None
    ref_over = rail_m if rail_m is not None else g_p50
    if method != "none" and d_p50 is not None:
        if kind == "under" and g_p10 is not None:
            real_h = round(-(d_p50 - g_p10), 2)
            delta_m = round(game_h - real_h, 2)
        elif kind == "over" and ref_over is not None:
            real_h = round(d_p50 - ref_over, 2)
            delta_m = round(game_h - real_h, 2)

    clusters_rel = []
    base_ref = g_p10 if (kind == "under" and g_p10 is not None) else ref_over
    if base_ref is not None:
        for cl in clusters:
            rel = round((base_ref - cl["p50"]) if kind == "under" else (cl["p50"] - base_ref), 2)
            clusters_rel.append({**cl, "rel_m": rel})

    return {
        "site": str(spec["site"]),
        "idx": spec.get("idx"),
        "state": spec.get("state"),
        "km": round(float(spec["km"]), 2),
        "data_m": spec.get("data_m"),
        "kind": kind,
        "cls": spec.get("cls"),
        "half_m": half_width_m,
        "lat": lat,
        "lon": lon,
        "rail_m": rail_m,
        "lidar_dataset": dataset,
        "method": method,
        "n_points": int(deck_pts.size),
        "n_c17": int(c17.size),
        "n_c1_masked": int(c1.size),
        "n_ground": int(c2.size),
        "ground_m": {"p10": g_p10, "p50": g_p50, "p90": g_p90},
        "deck_m": {"p25": d_p25, "p50": d_p50, "p75": d_p75, "p90": d_p90},
        "iqr_m": iqr_m,
        "clusters_m": clusters_rel,
        "real_height_m": real_h,
        "game_height_m": round(game_h, 2),
        "delta_m": delta_m,
        "status": status_for(delta_m, method),
    }


def render_markdown(results: list[dict[str, Any]], title: str = "LiDAR Bridge Height Audit") -> str:
    lines = [
        f"# {title}",
        "",
        "| Site | km | Dataset | Method | n (deck / c2) | IQR (m) | Real height (m) | Game height (m) | Delta (`game - real`) | Status |",
        "| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for r in results:
        real_s = f"{r['real_height_m']:+.2f}" if r["real_height_m"] is not None else "—"
        delta_s = f"{r['delta_m']:+.2f}" if r["delta_m"] is not None else "—"
        iqr_s = f"{r['iqr_m']:.2f}" if r["iqr_m"] is not None else "—"
        clusters = r.get("clusters_m") or []
        if len(clusters) > 1:
            tiers = ", ".join(f"{c['rel_m']:+.2f}m (n={c['n']})" for c in clusters)
            real_s = f"{real_s} [{tiers}]"
        lines.append(
            f"| {r['site']} | {r['km']:.2f} | `{r['lidar_dataset']}` | `{r['method']}` | "
            f"{r['n_points']} / {r['n_ground']} | {iqr_s} | {real_s} | {r['game_height_m']:+.2f} | {delta_s} | `{r['status']}` |"
        )
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Stream USGS 3DEP EPT c17/c1/c2 in-memory to audit bridge deck heights.")
    ap.add_argument("--manifest", type=Path, help="JSON manifest describing sites to audit.")
    ap.add_argument("--site", help="Single-site label (when not using --manifest).")
    ap.add_argument("--km", type=float, default=0.0, help="Single-site route km.")
    ap.add_argument("--lat", type=float, help="Single-site latitude.")
    ap.add_argument("--lon", type=float, help="Single-site longitude.")
    ap.add_argument("--radius-m", type=float, default=DEFAULT_RADIUS_M, help="Ground search radius in metres.")
    ap.add_argument("--kind", choices=["over", "under"], default="over", help="Crossing kind.")
    ap.add_argument("--game-height", type=float, help="Current in-game height (m relative to rail).")
    ap.add_argument("--dataset", default="MA_CentralEastern_1_2021", help="USGS EPT dataset name.")
    ap.add_argument("--ept", help="Explicit EPT base URL override.")
    ap.add_argument("--depth", type=int, default=DEFAULT_DEPTH, help="Max EPT hierarchy depth to read.")
    ap.add_argument("--workers", type=int, default=DEFAULT_WORKERS, help="Parallel tile fetch threads.")
    ap.add_argument("--limit", type=int, default=0, help="Limit number of sites (0 = all).")
    ap.add_argument("--json", type=Path, dest="json_out", help="Write JSON report to path.")
    ap.add_argument("--md", type=Path, dest="md_out", help="Write Markdown report to path.")
    args = ap.parse_args(argv)

    title = "LiDAR Bridge Height Audit"
    if args.manifest:
        doc = json.loads(args.manifest.read_text())
        sites = doc["sites"]
        if args.limit > 0:
            sites = sites[: args.limit]
        corridor = doc.get("corridor")
        if corridor:
            title = f"LiDAR Bridge Height Audit — {corridor}"
    else:
        if args.lat is None or args.lon is None or args.game_height is None:
            ap.error("Provide --manifest or all of --lat, --lon, --game-height")
        sites = [{
            "site": args.site or f"{args.lat:.5f},{args.lon:.5f}",
            "km": args.km,
            "lat": args.lat,
            "lon": args.lon,
            "radius_m": args.radius_m,
            "kind": args.kind,
            "game_height_m": args.game_height,
            "dataset": args.dataset,
            "ept": args.ept or DEFAULT_EPT_TEMPLATE.format(dataset=args.dataset),
            "depth": args.depth,
        }]

    clients: dict[str, EptStreamClient] = {}
    results: list[dict[str, Any]] = []
    for i, spec in enumerate(sites, 1):
        ept_url = spec.get("ept") or DEFAULT_EPT_TEMPLATE.format(dataset=spec["dataset"])
        if ept_url not in clients:
            print(f"[lidarBridgeAudit] connecting {ept_url}", file=sys.stderr)
            clients[ept_url] = EptStreamClient(ept_url, workers=args.workers)
        res = audit_site(clients[ept_url], spec)
        results.append(res)
        if i % 10 == 0 or res["status"] == "error" or len(sites) <= 20:
            print(
                f"[lidarBridgeAudit] [{i}/{len(sites)}] {res['site']} km={res['km']:.2f}: "
                f"{res['method']} n={res['n_points']} iqr={res['iqr_m']} "
                f"real={res['real_height_m']} game={res['game_height_m']} delta={res['delta_m']} [{res['status']}]",
                file=sys.stderr,
            )

    md = render_markdown(results, title=title)
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps({"title": title, "results": results}, indent=2) + "\n")
    if args.md_out:
        args.md_out.parent.mkdir(parents=True, exist_ok=True)
        args.md_out.write_text(md)
    sys.stdout.write(md)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
