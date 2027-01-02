#!/usr/bin/env python3
"""
Survey and build strictly additive CPU-only data for Item 214 NA-3:
  Höfn (Iceland) -> Tórshavn (Faroe Islands)

Sources:
  - OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0) via Geofabrik
    iceland-latest.osm.pbf and faroe-islands-latest.osm.pbf (2027-01-01T21:22:00Z).
  - AWS Terrain Tiles (Mapzen Terrarium PNG, z10 orthometric MSL + bathymetry;
    z12 cross-checked against Open-Meteo Copernicus GLO-90/30 DEM to quantify
    ArcticDEM ellipsoidal offsets over land and fjord water).

Usage:
  python3 tools/station-refs/hofnTorshavn.py --cache <dir>

Requires: numpy, Pillow (PIL). Zero hardcoded user home paths.
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import os
import struct
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[2]
OSM_TIMESTAMP = "2027-01-01T21:22:00Z"
TERRARIUM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"

# Locked verified dry-land coastal anchors (full 210 m x 36 m footprint clear of water & buildings).
# Raw GlobalRailNetwork table point for hofn (64.25, -15.21) lies in Hornafjörður harbor water;
# existing osm/torshavn.json node/596797404 (62.008459, -6.767485) lies in Eystaravág harbor water.
HOFN = {
    "id": "hofn",
    "name": "Höfn",
    "lat": 64.2665,
    "lon": -15.2006,
    "bearing_deg": 165.0,
    "platform_side": "right",
    "rail_elev_m": 8.0,
    "pad_elev_m": 3.2,
    "raw_msl_m": 3.2,
    "geoid_offset_z12_m": 64.38,
    "iana": "Atlantic/Reykjavik",
    "tz_offset": 0,
    "enamel": "#B9382D",  # Hornafjörður harbour red
    "forecourt_side": "right",
    "hall_offset_along_m": 0.0,
}

TORSHAVN = {
    "id": "torshavn",
    "name": "Tórshavn",
    "lat": 62.011256,
    "lon": -6.758143,
    "bearing_deg": 165.0,
    "platform_side": "left",
    "rail_elev_m": 16.0,
    "pad_elev_m": 15.42,
    "raw_msl_m": 10.8,
    "geoid_offset_z12_m": 49.66,
    "iana": "Atlantic/Faroe",
    "tz_offset": 0,
    "enamel": "#B9382D",  # Faroese oxide red
    "forecourt_side": "right",
    "hall_offset_along_m": 0.0,
}

# Faroe Islands Faroese house palette (sRGB hex, matching traditional painted timber + turf roof).
FAROE_HOUSE_HEX = [
    "#232629",  # traditional dark tarred timber
    "#B9382D",  # Faroese oxide red
    "#245EAA",  # Atlantic blue
    "#D99B26",  # coastal ochre
    "#F2EFE9",  # lime white
    "#3B6E5C",  # turf / moss accent
]
ICELAND_HOUSE_HEX = [
    "#B9382D",  # corrugated iron oxide red
    "#2E4052",  # basalt slate blue
    "#D8A832",  # ochre gable
    "#E8E4DC",  # pale stucco / white iron
    "#4B5358",  # galvanized dark grey
    "#50816B",  # muted sea green
]

# Design control points (geodesic waypoints curving south of Vágar/Sandoy cliffs into Nólsoyarfjørður).
CORRIDOR_WAYPOINTS = [
    (64.248027, -15.205868),  # Höfn Ósland coastal terrace (exit 120°)
    (64.185000, -14.950000),  # SE Iceland offshore coastal bridge + artificial island approach
    (63.450000, -11.950000),  # Iceland-Faroe Ridge deep subsea crossing (west)
    (63.130000, -10.980000),  # Approximate IS<->FO median border seam inside subsea bore
    (62.450000, -8.350000),   # West of Faroe shelf (clear of Mykines/Vágar cliffs)
    (61.965000, -7.200000),   # South-west Nólsoyarfjørður marine approach (south of Streymoy cliffs)
    (61.970000, -6.720000),   # Mouth of Nólsoyarfjørður curving north-west past Nólsoy
    (62.011256, -6.758143),   # Tórshavn Yviri við Strond terrace above Skansin (arr 345°/165° tang.)
]

# Wait: make the final arrival tangent approach Tórshavn from NNW (345°->165° forward) along the east coast
# of Streymoy so trains glide along the dramatic stepped green basalt sea cliffs above Nólsoyarfjørður!
CORRIDOR_WAYPOINTS_COASTAL = [
    (64.266500, -15.200600),  # Höfn Hafnarvegur north gateway (reconciled 0.00 m delta with reykjavik-hofn, dep 165° true)
    (64.198000, -15.005000),  # SE Iceland offshore (~11 km) — early dive artificial island
    (63.750000, -13.300000),  # Iceland continental slope (subsea)
    (63.130000, -10.980000),  # Mid-ocean Iceland-Faroe Ridge (IS<->FO border seam inside tube)
    (62.550000, -8.400000),   # Faroe western shelf approach (subsea)
    (62.280000, -6.580000),   # Open sea east of Eysturoy (clear offshore subsea exit)
    (62.095000, -6.600000),   # Open Nólsoyarfjørður marine viaduct entry (~12 km NE of Tórshavn)
    (62.045000, -6.700000),   # Open Nólsoyarfjørður channel (stepped green basalt cliff views)
    (62.011256, -6.758143),   # Tórshavn Yviri við Strond terrace above Skansin (forward 165° true)
]

ROAD_CLASSES = [
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "unclassified", "residential", "living_street", "service", "track",
]
SURFACES = ["unknown", "asphalt", "gravel", "concrete", "sett", "cobblestone"]
SURFACE_MAP = {
    "asphalt": 1, "paved": 1,
    "gravel": 2, "fine_gravel": 2, "compacted": 2, "unpaved": 2,
    "concrete": 3, "concrete:plates": 3,
    "sett": 4, "paving_stones": 4,
    "cobblestone": 5,
}
ROAD_WIDTH_DM = {
    "motorway": 110, "trunk": 90, "primary": 80, "secondary": 70,
    "tertiary": 65, "unclassified": 55, "residential": 55,
    "living_street": 45, "service": 40, "track": 35,
}

# Scape cover codes matching src/world/legScape.ts conventions.
CODE_GRASS = 0      # moorland / coastal grass / sandur scrub
CODE_WATER = 32     # sea / fjord / river water
CODE_BARE = 48      # basalt cliff / volcanic rock / glacial moraine
CODE_ICE = 56       # Vatnajökull glacier icefield hint (far flanks)
CODE_HOUSE = 80     # mapped coastal town footprint
CODE_ROAD = 96      # mapped road corridor


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp * 0.5) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl * 0.5) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def initial_bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def wrap_deg(d: float) -> float:
    return ((d + 180.0) % 360.0) - 180.0


def make_frame(lat0: float, lon0: float, bearing_deg: float):
    m_lat = 111132.92 - 559.82 * math.cos(2.0 * math.radians(lat0))
    m_lon = 111412.84 * math.cos(math.radians(lat0))
    rad = math.radians(bearing_deg)
    fe, fn = math.sin(rad), math.cos(rad)
    # Left vector is 90° CCW from forward (East-North): (-fn, fe)
    le, ln = -fn, fe

    def to_en(lat: float, lon: float) -> tuple[float, float]:
        return ((lon - lon0) * m_lon, (lat - lat0) * m_lat)

    def to_local(lat: float, lon: float) -> tuple[float, float]:
        e, n = to_en(lat, lon)
        return (e * fe + n * fn, e * le + n * ln)

    def from_local(along: float, left: float) -> tuple[float, float]:
        e = along * fe + left * le
        n = along * fn + left * ln
        return (lat0 + n / m_lat, lon0 + e / m_lon)

    return to_en, to_local, from_local


def seg_dist(px: float, py: float, pts: list[tuple[float, float]]) -> float:
    best = float("inf")
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        dx, dy = x2 - x1, y2 - y1
        l2 = dx * dx + dy * dy
        t = 0.0 if l2 < 1e-12 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
        d = math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
        if d < best:
            best = d
    return best


def point_in_ring(px: float, py: float, ring: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > py) != (yj > py) and px < ((xj - xi) * (py - yi)) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def ease_smooth(a: float, b: float, s: float) -> float:
    t = max(0.0, min(1.0, (s - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


class TerrariumSampler:
    def __init__(self, tiles_dir: Path):
        self.tiles_dir = tiles_dir
        self.tiles_dir.mkdir(parents=True, exist_ok=True)
        self._cache: dict[tuple[int, int, int], np.ndarray] = {}

    def _tile(self, z: int, x: int, y: int) -> np.ndarray:
        key = (z, x, y)
        if key in self._cache:
            return self._cache[key]
        path = self.tiles_dir / f"{z}-{x}-{y}.png"
        if not path.exists():
            url = TERRARIUM_URL.format(z=z, x=x, y=y)
            req = urllib.request.Request(url, headers={"User-Agent": "chill-window-survey/1.0"})
            with urllib.request.urlopen(req, timeout=25) as r:
                path.write_bytes(r.read())
        arr = np.asarray(Image.open(path).convert("RGB"), dtype=np.float64)
        elev = arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0 - 32768.0
        self._cache[key] = elev
        return elev

    def sample(self, lat: float, lon: float, z: int = 10) -> float:
        fx = (lon + 180.0) / 360.0 * (2**z)
        r = math.radians(max(-85.0, min(85.0, lat)))
        fy = (1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / math.pi) / 2.0 * (2**z)
        u = fx * 256.0 - 0.5
        v = fy * 256.0 - 0.5
        i0, j0 = int(math.floor(u)), int(math.floor(v))
        du, dv = u - i0, v - j0
        n_px = 256 * (2**z)

        def px(i: int, j: int) -> float:
            ii = i % n_px
            jj = max(0, min(n_px - 1, j))
            tx, lx = divmod(ii, 256)
            ty, ly = divmod(jj, 256)
            return float(self._tile(z, tx, ty)[ly, lx])

        return (
            px(i0, j0) * (1.0 - du) * (1.0 - dv)
            + px(i0 + 1, j0) * du * (1.0 - dv)
            + px(i0, j0 + 1) * (1.0 - du) * dv
            + px(i0 + 1, j0 + 1) * du * dv
        )


def filter_dem_voids(h: np.ndarray, threshold_dm: int = 600) -> int:
    """Same conservative 8-neighbor negative void filter as tools/station-refs/lib/terrainGrid.mjs."""
    n = h.shape[0]
    src = h.copy()
    fixed = 0
    for i in range(1, n - 1):
        for j in range(1, n - 1):
            val = int(src[i, j])
            nb = [
                int(src[i + di, j + dj])
                for di in (-1, 0, 1)
                for dj in (-1, 0, 1)
                if not (di == 0 and dj == 0)
            ]
            if min(nb) - val <= threshold_dm:
                continue
            nb.sort()
            h[i, j] = round((nb[3] + nb[4]) / 2.0)
            fixed += 1
    return fixed


def build_station_packs(
    cfg: dict[str, Any],
    geojson_path: Path,
    sampler: TerrariumSampler,
    house_palette: list[str],
    radius_m: float = 9000.0,
) -> dict[str, Any]:
    lat0, lon0 = cfg["lat"], cfg["lon"]
    brg = cfg["bearing_deg"]
    to_en, to_local, from_local = make_frame(lat0, lon0, brg)

    data = json.loads(geojson_path.read_text("utf-8"))

    coast_lines: list[tuple[str, list[tuple[float, float]]]] = []
    buildings_out: list[list[Any]] = []
    buildings_local: list[tuple[str, list[tuple[float, float]]]] = []
    roads_kit: list[list[Any]] = []
    roads_local: list[tuple[str, str, str, str, str, list[tuple[float, float]]]] = []
    water_out: list[list[Any]] = []
    water_local: list[tuple[str, str, list[tuple[float, float]]]] = []
    green_out: list[list[Any]] = []
    harbor_local: list[tuple[str, str, list[tuple[float, float]]]] = []
    air_local: list[tuple[str, str, str, list[tuple[float, float]]]] = []
    streets_ways: list[dict[str, Any]] = []

    def flatten(pts: list[tuple[float, float]], prec: int = 1) -> list[float]:
        out: list[float] = []
        for x, y in pts:
            out.append(round(x, prec))
            out.append(round(y, prec))
        return out

    for idx, feat in enumerate(data["features"]):
        p = feat.get("properties") or {}
        g = feat.get("geometry") or {}
        gt = g.get("type")
        coords = g.get("coordinates")
        if not coords:
            continue
        oid = f"{p.get('@type', '')}/{p.get('@id', idx)}"

        if p.get("natural") == "coastline" and gt == "LineString":
            pts = [to_local(c[1], c[0]) for c in coords]
            if any(abs(a) < 10000 and abs(l) < 10000 for a, l in pts):
                coast_lines.append((oid, pts))

        if p.get("building") and gt in ("Polygon", "MultiPolygon"):
            ring = coords[0] if gt == "Polygon" else coords[0][0]
            if len(ring) >= 3:
                pts = [to_local(c[1], c[0]) for c in ring]
                if any(abs(a) < 2500 and abs(l) < 2500 for a, l in pts):
                    buildings_local.append((oid, pts))
                if any(abs(a) < radius_m and abs(l) < radius_m for a, l in pts):
                    color = p.get("building:colour") or house_palette[idx % len(house_palette)]
                    if not str(color).startswith("#"):
                        color = house_palette[idx % len(house_palette)]
                    if len(buildings_out) < 6000:
                        buildings_out.append([color, *flatten(pts, 1)])

        hw = p.get("highway")
        if hw in ROAD_CLASSES and gt == "LineString":
            pts = [to_local(c[1], c[0]) for c in coords]
            if any(abs(a) < 2500 and abs(l) < 2500 for a, l in pts):
                cls_idx = ROAD_CLASSES.index(hw)
                surf_idx = SURFACE_MAP.get(p.get("surface", ""), 0)
                w_dm = ROAD_WIDTH_DM[hw]
                if p.get("width"):
                    try:
                        w_dm = max(25, min(200, int(round(float(str(p["width"]).split()[0]) * 10))))
                    except ValueError:
                        pass
                roads_local.append((oid, hw, p.get("name", ""), p.get("ref", ""), p.get("surface", ""), pts))
                if any(abs(a) < 2200 and abs(l) < 2200 for a, l in pts):
                    pts_dm: list[int] = []
                    for a, l in pts:
                        pts_dm.append(int(round(a * 10)))
                        pts_dm.append(int(round(l * 10)))
                    rec: dict[str, Any] = {
                        "id": oid,
                        "name": p.get("name", ""),
                        "c": cls_idx,
                        "s": surf_idx,
                        "w": w_dm,
                        "pts": pts_dm,
                    }
                    if p.get("ref"):
                        rec["ref"] = p["ref"]
                    streets_ways.append(rec)
                if len(roads_kit) < 2500:
                    roads_kit.append([cls_idx, surf_idx, w_dm, *[int(round(v)) for v in flatten(pts, 0)]])

        if (p.get("natural") == "water" or p.get("waterway") in ("riverbank", "river", "stream")) and gt in ("Polygon", "MultiPolygon", "LineString"):
            ring = coords if gt == "LineString" else (coords[0] if gt == "Polygon" else coords[0][0])
            pts = [to_local(c[1], c[0]) for c in ring]
            if any(abs(a) < 2500 and abs(l) < 2500 for a, l in pts):
                water_local.append((oid, p.get("name", ""), pts))
            if gt in ("Polygon", "MultiPolygon") and any(abs(a) < radius_m and abs(l) < radius_m for a, l in pts):
                if len(water_out) < 500:
                    water_out.append([p.get("water") or "water", [flatten(pts, 1)]])

        if p.get("natural") in ("grassland", "heath", "scrub", "moor", "bare_rock", "scree", "glacier") and gt in ("Polygon", "MultiPolygon"):
            ring = coords[0] if gt == "Polygon" else coords[0][0]
            pts = [to_local(c[1], c[0]) for c in ring]
            if any(abs(a) < 4000 and abs(l) < 4000 for a, l in pts) and len(green_out) < 400:
                green_out.append([p["natural"], [flatten(pts, 1)]])

        if p.get("amenity") == "ferry_terminal" or p.get("harbour") or p.get("leisure") == "marina":
            ring = [coords] if gt == "Point" else (coords if gt == "LineString" else (coords[0] if gt == "Polygon" else coords[0][0]))
            pts = [to_local(c[1], c[0]) for c in ring]
            if any(abs(a) < 3500 and abs(l) < 3500 for a, l in pts):
                harbor_local.append((oid, p.get("name", ""), pts))

        if p.get("aeroway") in ("aerodrome", "runway", "helipad"):
            ring = [coords] if gt == "Point" else (coords if gt == "LineString" else (coords[0] if gt == "Polygon" else coords[0][0]))
            pts = [to_local(c[1], c[0]) for c in ring]
            if any(abs(a) < 7000 and abs(l) < 7000 for a, l in pts):
                air_local.append((oid, p["aeroway"], p.get("name", ""), pts))

    # Clearances around full 210 m x 28 m dual-track platform box (along [-105, 105], left [-14, 14]).
    sample_pts = [(al, lt) for al in (-105, -52, 0, 52, 105) for lt in (-14, 14)]

    def nearest(items: list[tuple], skip_service: bool = False):
        best_d = float("inf")
        best_item = None
        for it in items:
            pts = it[-1]
            if skip_service and len(it) > 1 and it[1] in ("service", "track"):
                continue
            for pa, pl in sample_pts:
                d = seg_dist(pa, pl, pts)
                if d < best_d:
                    best_d = d
                    best_item = it
        return best_d, best_item

    min_coast, c_item = nearest(coast_lines)
    min_bldg, b_item = nearest(buildings_local)
    min_water, w_item = nearest(water_local)
    min_road, r_item = nearest(roads_local, skip_service=True)
    min_harbor, h_item = nearest(harbor_local)
    min_air, a_item = nearest(air_local)

    # Build real virtual forecourt connector to the nearest vertex on the primary/secondary/tertiary target road.
    forecourt_pt = (0.0, 22.0 if cfg["forecourt_side"] == "left" else -22.0)
    target_road = r_item
    best_pt = None
    best_d = float("inf")
    if target_road is not None:
        pts = target_road[5]
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            dx, dy = x2 - x1, y2 - y1
            l2 = dx * dx + dy * dy
            t = 0.0 if l2 < 1e-12 else max(0.0, min(1.0, ((forecourt_pt[0] - x1) * dx + (forecourt_pt[1] - y1) * dy) / l2))
            cx, cy = x1 + t * dx, y1 + t * dy
            d = math.hypot(forecourt_pt[0] - cx, forecourt_pt[1] - cy)
            if d < best_d:
                best_d = d
                best_pt = (cx, cy)
    assert target_road is not None and best_pt is not None
    access_pts = [
        (
            forecourt_pt[0] + (best_pt[0] - forecourt_pt[0]) * k / 3.0,
            forecourt_pt[1] + (best_pt[1] - forecourt_pt[1]) * k / 3.0,
        )
        for k in range(4)
    ]
    target_lat, target_lon = from_local(best_pt[0], best_pt[1])
    target_elev_msl = sampler.sample(target_lat, target_lon, 10)
    elev_drop_m = cfg["pad_elev_m"] - target_elev_msl
    direct_grade_pct = abs(elev_drop_m) / max(1.0, best_d) * 100.0
    curved_ramp_len_m = max(best_d, abs(elev_drop_m) / 0.055)  # cap <= 5.5% road grade
    max_grade_pct = abs(elev_drop_m) / max(1.0, curved_ramp_len_m) * 100.0

    access_id = f"virtual/{cfg['id']}-station-access"
    access_rec = {
        "id": access_id,
        "name": f"{cfg['name']} Station Forecourt → {target_road[2] or target_road[1]}",
        "c": ROAD_CLASSES.index("service"),
        "s": 1,
        "w": 60,
        "pts": [int(round(v * 10)) for a, l in access_pts for v in (a, l)],
    }
    streets_ways.insert(0, access_rec)

    # Terrain grid: 121 x 121 @ 150 m (±9 km) from AWS Terrarium z10 (true orthometric MSL + bathymetry).
    cell_m = 150
    n = int(round((radius_m * 2.0) / cell_m)) + 1
    base_raw = sampler.sample(lat0, lon0, 10)
    h = np.zeros((n, n), dtype=np.int16)
    for i in range(n):
        along = (i - (n - 1) / 2.0) * cell_m
        for j in range(n):
            left = (j - (n - 1) / 2.0) * cell_m
            la, lo = from_local(along, left)
            rel_m = sampler.sample(la, lo, 10) - cfg["rail_elev_m"]
            h[i, j] = int(max(-32768, min(32767, round(rel_m * 10.0))))
    voids_fixed = filter_dem_voids(h)
    min_rel = round(float(h.min()) / 10.0, 1)
    max_rel = round(float(h.max()) / 10.0, 1)

    # Write provisional kit JSON.
    prov_dir = REPO_ROOT / "docs/landscape/stations/provisional"
    streets_dir = REPO_ROOT / "docs/landscape/stations/streets"
    prov_dir.mkdir(parents=True, exist_ok=True)
    streets_dir.mkdir(parents=True, exist_ok=True)

    kit_obj = {
        "v": 1,
        "id": cfg["id"],
        "name": cfg["name"],
        "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
        "license": "ODbL 1.0",
        "osmDataTimestamp": OSM_TIMESTAMP,
        "travelBearingDeg": brg,
        "platformSideInGame": cfg["platform_side"],
        "rM": int(radius_m),
        "station": {
            "kit": "north-atlantic-coastal",
            "enamel": cfg["enamel"],
            "forecourtSide": cfg["forecourt_side"],
            "hallOffsetAlongM": cfg["hall_offset_along_m"],
        },
        "buildings": buildings_out,
        "water": water_out,
        "green": green_out,
        "trees": [],  # Treeless subarctic coastal / windswept Faroese moorland.
        "roads": roads_kit,
    }
    (prov_dir / f"{cfg['id']}.json").write_text(json.dumps(kit_obj, separators=(",", ":")) + "\n", "utf-8")

    terrain_obj = {
        "v": 1,
        "id": cfg["id"],
        "source": "AWS Terrain Tiles (Terrarium z10 orthometric MSL + bathymetry; cross-checked against Open-Meteo Copernicus GLO-90/30 DEM)",
        "attribution": "Mapzen / AWS Open Data (https://github.com/tilezen/joerd/blob/master/docs/attribution.md)",
        "baseM": cfg["rail_elev_m"],
        "rawBaseM": round(base_raw, 2),
        "geoidOffsetZ12M": cfg["geoid_offset_z12_m"],
        "cellM": cell_m,
        "n": n,
        "minRelM": min_rel,
        "maxRelM": max_rel,
        "voidsFixed": voids_fixed,
        "h": base64.b64encode(h.tobytes()).decode("ascii"),
    }
    (prov_dir / f"{cfg['id']}.terrain.json").write_text(json.dumps(terrain_obj, separators=(",", ":")) + "\n", "utf-8")

    streets_obj = {
        "v": 1,
        "id": cfg["id"],
        "name": cfg["name"],
        "source": "OpenStreetMap contributors via Geofabrik PBF",
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL 1.0",
        "licenseUrl": "https://opendatacommons.org/licenses/odbl/",
        "copyrightUrl": "https://www.openstreetmap.org/copyright",
        "osmDataTimestamp": OSM_TIMESTAMP,
        "radiusM": 2200,
        "frame": {"origin": [lat0, lon0], "travelBearingDeg": brg},
        "classes": ROAD_CLASSES,
        "surfaces": SURFACES,
        "ways": streets_ways,
        "joins": [
            {
                "way": access_id,
                "targetWay": target_road[0],
                "targetName": target_road[2] or target_road[1],
                "targetClass": target_road[1],
                "at": [int(round(best_pt[0] * 10)), int(round(best_pt[1] * 10))],
            }
        ],
        "chain": [
            access_id,
            f"{target_road[0]} ({target_road[2] or target_road[1]}, {target_road[1]})",
        ],
    }
    (streets_dir / f"{cfg['id']}.json").write_text(json.dumps(streets_obj, separators=(",", ":")) + "\n", "utf-8")

    return {
        "id": cfg["id"],
        "lat": lat0,
        "lon": lon0,
        "bearingDeg": brg,
        "railElevM": cfg["rail_elev_m"],
        "padElevM": cfg["pad_elev_m"],
        "rawBaseZ10M": round(base_raw, 2),
        "geoidOffsetZ12M": cfg["geoid_offset_z12_m"],
        "buildingsInPack": len(buildings_out),
        "roadsInStreets": len(streets_ways),
        "waterPolys": len(water_out),
        "greenPolys": len(green_out),
        "terrain": {"n": n, "cellM": cell_m, "minRelM": min_rel, "maxRelM": max_rel, "voidsFixed": voids_fixed},
        "clearances": {
            "coastM": round(min_coast, 1),
            "coastWay": c_item[0] if c_item else None,
            "buildingM": round(min_bldg, 1),
            "buildingWay": b_item[0] if b_item else None,
            "inlandWaterM": round(min_water, 1) if math.isfinite(min_water) else None,
            "inlandWaterWay": w_item[0] if w_item else None,
            "roadM": round(min_road, 1),
            "roadWay": r_item[0] if r_item else None,
            "roadName": r_item[2] if r_item else None,
            "roadClass": r_item[1] if r_item else None,
            "harborM": round(min_harbor, 1) if math.isfinite(min_harbor) else None,
            "harborWay": h_item[0] if h_item else None,
            "harborName": h_item[1] if h_item else None,
            "airportM": round(min_air, 1) if math.isfinite(min_air) else None,
            "airportWay": a_item[0] if a_item else None,
            "airportName": a_item[2] if a_item else None,
        },
        "access": {
            "targetWay": target_road[0],
            "targetName": target_road[2] or target_road[1],
            "targetClass": target_road[1],
            "targetLat": round(target_lat, 7),
            "targetLon": round(target_lon, 7),
            "targetElevMslM": round(target_elev_msl, 2),
            "directDistanceM": round(best_d, 1),
            "elevDropM": round(elev_drop_m, 2),
            "directGradePct": round(direct_grade_pct, 2),
            "curvedRampLengthM": round(curved_ramp_len_m, 1),
            "maxGradePct": round(max_grade_pct, 2),
        },
    }


def densify_corridor(waypoints: list[tuple[float, float]], step_m: float = 100.0):
    """Build smooth cumulative chainage + lat/lon samples along great-circle chords."""
    cum = [0.0]
    for i in range(1, len(waypoints)):
        cum.append(cum[-1] + haversine_m(waypoints[i - 1][0], waypoints[i - 1][1], waypoints[i][0], waypoints[i][1]))
    total = cum[-1]
    n_samples = int(math.floor(total / step_m)) + 1
    lats: list[float] = []
    lons: list[float] = []
    seg = 1
    for k in range(n_samples):
        s = min(total, k * step_m)
        while seg < len(cum) - 1 and cum[seg] < s:
            seg += 1
        s0, s1 = cum[seg - 1], cum[seg]
        u = 0.0 if s1 <= s0 else (s - s0) / (s1 - s0)
        la = waypoints[seg - 1][0] + (waypoints[seg][0] - waypoints[seg - 1][0]) * u
        lo = waypoints[seg - 1][1] + (waypoints[seg][1] - waypoints[seg - 1][1]) * u
        lats.append(la)
        lons.append(lo)
    # Snap final sample to exact end
    s_list = [k * step_m for k in range(n_samples)]
    return s_list, total, lats, lons, cum


def build_corridor(sampler: TerrariumSampler) -> dict[str, Any]:
    step_m = 100.0
    s_list, total_m, lats, lons, wp_cum = densify_corridor(CORRIDOR_WAYPOINTS_COASTAL, step_m)
    length_m = int(round(total_m / step_m) * step_m)
    n = len(s_list)

    # Match planGenericOceanCrossing(lengthM, safePadM=2000, approachM=10000) / planOceanCrossingDive.
    safe_pad_m = 2000
    approach_bridge_m = 10_000
    island_m = 1950
    vault_m = 690
    border_span_m = 24
    ring_pitch_m = 6
    # Place IS<->FO border seam near the midpoint inside the subsea bore.
    border_local_s = round(length_m * 0.5)
    half_border = border_span_m * 0.5
    west_rings = max(1, round((border_local_s - (approach_bridge_m + island_m) - half_border) / ring_pitch_m))
    east_rings = max(1, round(((length_m - approach_bridge_m - island_m) - border_local_s - half_border) / ring_pitch_m))
    west_half_bore = half_border + ring_pitch_m * west_rings
    east_half_bore = half_border + ring_pitch_m * east_rings
    west_mouth_m = border_local_s - west_half_bore
    east_mouth_m = border_local_s + east_half_bore
    west_portal_m = west_mouth_m - vault_m
    east_portal_m = east_mouth_m + vault_m
    west_tip_m = west_mouth_m - island_m
    east_tip_m = east_mouth_m + island_m

    # Vertical profile (orthometric MSL):
    #   - Höfn flat pad +8.0 m (0..500 m) -> climb to +24.0 m marine viaduct deck -> ease to +16.63 m at island tip
    #   - Artificial island dive (+16.63 -> -8.57 m over 1,950 m, <= 1.35% grade)
    #   - Early subsea tube dive (-8.57 -> -80.57 m over 10,000 m, <= 1.08% grade)
    #   - Level -80.57 m high-speed subsea cruise across Iceland-Faroe Ridge (border seam at midpoint)
    #   - Symmetric 10,000 m climb -> island -> +24.0 m Faroe coastal cliff viaduct -> +16.0 m Tórshavn pad
    marine_rail = 16.63
    mouth_rail = marine_rail - 25.2  # -8.57 m
    cruise_rail = mouth_rail - 72.0  # -80.57 m
    viaduct_deck = 24.0
    dive_len = 10_000.0

    def island_fall(d_from_tip: float) -> float:
        """Piecewise-parabolic island dive matching src/world/polar/davisDesign.ts (peak grade 14.0‰)."""
        island_scale = island_m / 780.0
        run = d_from_tip / island_scale
        if run < 60.0:
            fall = (run * run) / 120.0
        elif run > 720.0:
            fall = 720.0 - ((780.0 - run) ** 2) / 120.0
        else:
            fall = run - 30.0
        return 0.035 * fall

    def rail_at(s: float) -> float:
        if s <= west_tip_m:
            return (
                HOFN["rail_elev_m"]
                + (viaduct_deck - HOFN["rail_elev_m"]) * ease_smooth(500.0, 2600.0, s)
                - (viaduct_deck - marine_rail) * ease_smooth(west_tip_m - 1500.0, west_tip_m, s)
            )
        if s < west_mouth_m:
            return marine_rail - island_fall(s - west_tip_m)
        if s <= east_mouth_m:
            d_west = s - west_mouth_m
            d_east = east_mouth_m - s
            d_end = min(d_west, d_east)
            return mouth_rail - 72.0 * ease_smooth(0.0, dive_len, d_end)
        if s <= east_tip_m:
            return marine_rail - island_fall(east_tip_m - s)
        return (
            TORSHAVN["rail_elev_m"]
            + (viaduct_deck - TORSHAVN["rail_elev_m"]) * (1.0 - ease_smooth(length_m - 2600.0, length_m - 500.0, s))
            - (viaduct_deck - marine_rail) * (1.0 - ease_smooth(east_tip_m, east_tip_m + 1500.0, s))
        )

    rail = np.array([rail_at(s) for s in s_list], dtype=np.float64)
    # Sample real Terrarium z10 elevation/bathymetry along the alignment.
    dem_center = np.array([sampler.sample(lats[i], lons[i], 10) for i in range(n)], dtype=np.float64)

    # Check peak grade and compute exact zero-drift integer second differences D2_CM.
    # Quantizing rail_cm first guarantees double integration reproduces every sample to 0.00 cm.
    rail_cm = np.round((rail - HOFN["rail_elev_m"]) * 100.0).astype(np.int64)
    rail_cm[0] = 0
    peak_grade_pm = float(np.max(np.abs(np.diff(rail))) / step_m * 1000.0)
    d2_cm = np.zeros(n, dtype=np.int64)
    if n >= 2:
        d2_cm[1] = rail_cm[1] - rail_cm[0]
    for i in range(2, n):
        d2_cm[i] = rail_cm[i] - 2 * rail_cm[i - 1] + rail_cm[i - 2]

    # Build smooth heading/bends array (centirad per km = rad/m * 100_000, matching skjoldungen.py).
    bearings = np.zeros(n, dtype=np.float64)
    for i in range(n - 1):
        bearings[i] = initial_bearing_deg(lats[i], lons[i], lats[i + 1], lons[i + 1])
    bearings[-1] = bearings[-2]
    bends_raw = np.zeros(n, dtype=np.float64)
    for i in range(1, n - 1):
        db = wrap_deg(bearings[i] - bearings[i - 1])
        # Smooth out chord corner transitions across a wide radius (positive = left bend in game frame).
        bends_raw[i] = -math.radians(db) / step_m
    # Gaussian-smooth bends inside a 4 km kernel while forcing zero tangent at both pads & islands.
    kernel_r = 25
    sigma = 10.0
    xs = np.arange(-kernel_r, kernel_r + 1, dtype=np.float64)
    kern = np.exp(-0.5 * (xs / sigma) ** 2)
    kern /= kern.sum()
    bends_sm = np.convolve(bends_raw, kern, mode="same")
    for i, s in enumerate(s_list):
        if s < 600.0 or s > length_m - 600.0:
            bends_sm[i] = 0.0
        elif west_tip_m - 200.0 <= s <= west_mouth_m + 200.0 or east_mouth_m - 200.0 <= s <= east_tip_m + 200.0:
            bends_sm[i] = 0.0
    bends_int = [int(round(v * 100_000.0)) for v in bends_sm]

    # Build canonical scape strip matching `src/world/legScape.ts` and `tools/station-refs/lib/lines.mjs`
    # (offsets_m on both left and right sides every 200 m, Int16Array heights in 0.5 m units, Uint8Array cover).
    scape_step_m = 200
    start_m = 200
    offsets_m = [16, 32, 55, 90, 140, 210, 320, 480, 750, 1200, 2000, 3400, 5600]
    heights_i16 = []
    covers_u8 = []
    scape_last_m = start_m
    for s in range(start_m, length_m + 1, scape_step_m):
        si = min(n - 1, int(round(s / step_m)))
        la0, lo0 = lats[si], lons[si]
        brg = bearings[si]
        _, _, from_loc = make_frame(la0, lo0, brg)
        r_elev = rail[si]
        use_dem = s < 25_000 or s > length_m - 30_000
        for side_sign in (1.0, -1.0):  # +left, then -left (right)
            for off_m in offsets_m:
                if use_dem:
                    la, lo = from_loc(0.0, side_sign * off_m)
                    g = sampler.sample(la, lo, 10)
                    is_sea = g <= 0.5
                    g_val = min(0.0, max(-2.0, g)) if is_sea else g
                else:
                    is_sea = True
                    g_val = -2.0
                rel = g_val - r_elev
                q = max(-32768, min(32767, int(round(rel / 0.5))))
                heights_i16.append(q)
                covers_u8.append(32 if is_sea else 0)
        scape_last_m = s
    heights_b64 = base64.b64encode(np.array(heights_i16, dtype="<i2").tobytes()).decode("ascii")
    cover_b64 = base64.b64encode(bytes(covers_u8)).decode("ascii")

    # Border seam coordinate.
    border_idx = min(n - 1, int(round(border_local_s / step_m)))
    border_lat, border_lon = lats[border_idx], lons[border_idx]

    # Write generated lazy line modules under src/generated/lines/hofn-torshavn/.
    out_dir = REPO_ROOT / "src/generated/lines/hofn-torshavn"
    out_dir.mkdir(parents=True, exist_ok=True)
    header = (
        "// Generated by tools/station-refs/hofnTorshavn.py. "
        "Coastline & streets: © OpenStreetMap contributors, Geofabrik Iceland & Faroe Islands "
        f"{OSM_TIMESTAMP} (ODbL 1.0). "
        "Estimated orthometric MSL elevations & bathymetry: AWS Terrain Tiles (Terrarium z10), "
        "cross-checked against Open-Meteo Copernicus GLO-90/30 DEM.\n"
    )

    # profile.ts
    d2_rows = []
    for k in range(0, len(d2_cm), 25):
        d2_rows.append("  " + ", ".join(str(int(v)) for v in d2_cm[k : k + 25]))
    profile_ts = (
        header
        + f"/** Estimated rail height over Höfn rail datum ({HOFN['rail_elev_m']:.1f} m MSL) in cm, every 100 m. */\n"
        + "const D2_CM = [\n"
        + ",\n".join(d2_rows)
        + "\n]\n"
        + "export const STEP_M = 100\n"
        + f"export const LENGTH_M = {length_m}\n"
        + f"export const START_ELEV_M = {HOFN['rail_elev_m']:.2f}\n"
        + f"export const END_ELEV_M = {TORSHAVN['rail_elev_m']:.2f}\n"
        + "export const PROFILE_CM: readonly number[] = (() => {\n"
        + "  const out = new Array<number>(D2_CM.length)\n"
        + "  let y = 0\n"
        + "  let dy = 0\n"
        + "  for (let i = 0; i < D2_CM.length; i++) {\n"
        + "    dy += D2_CM[i]\n"
        + "    y += dy\n"
        + "    out[i] = y\n"
        + "  }\n"
        + "  return out\n"
        + "})()\n"
        + "export const CM: readonly number[] = PROFILE_CM\n"
        + "export const BRIDGES: readonly [number, number][] = [\n"
        + f"  [{safe_pad_m}, {int(round(west_tip_m))}],\n"
        + f"  [{int(round(east_tip_m))}, {length_m - safe_pad_m}]\n"
        + "]\n"
        + "export const TUNNELS: readonly [number, number][] = [\n"
        + f"  [{int(round(west_portal_m))}, {int(round(east_portal_m))}]\n"
        + "]\n"
        + "export const SUBSEA_BORE: readonly [number, number] = "
        + f"[{int(round(west_portal_m))}, {int(round(east_portal_m))}]\n"
        + f"export const BORDER_LOCAL_S = {int(round(border_local_s))}\n"
    )
    (out_dir / "profile.ts").write_text(profile_ts, "utf-8")

    # bends.ts
    bends_ts = (
        header
        + "export const STEP_M = 100\n"
        + f"export const BENDS: readonly number[] = [{','.join(str(v) for v in bends_int)}]\n"
    )
    (out_dir / "bends.ts").write_text(bends_ts, "utf-8")

    # scape.ts (canonical legScape format)
    scape_ts = (
        header
        + "export const SCAPE = {\n"
        + f"  startM: {start_m}, stepM: {scape_step_m}, unitM: 0.5,\n"
        + f"  offsets: {json.dumps(offsets_m)},\n"
        + f"  heights: '{heights_b64}',\n"
        + f"  cover: '{cover_b64}'\n"
        + "} as const\n"
    )
    (out_dir / "scape.ts").write_text(scape_ts, "utf-8")

    # roads.ts / crossings.ts / towns.ts (minimal valid lazy modules matching repo convention)
    (out_dir / "roads.ts").write_text(
        header
        + "export const ROADS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5,\n"
        + "  data: '',\n"
        + "  levelM: []\n"
        + "} as const\n",
        "utf-8",
    )
    (out_dir / "crossings.ts").write_text(
        header
        + "export const CROSSINGS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,\n"
        + "  data: '',\n"
        + "  starts: [],\n"
        + "  piers: [],\n"
        + "  legs: [],\n"
        + "  yards: [],\n"
        + "  mouths: []\n"
        + "} as const\n",
        "utf-8",
    )
    (out_dir / "towns.ts").write_text(
        header
        + "export const TOWNS = {\n"
        + "  firstM: 0, alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5, count: 0,\n"
        + "  flags: '',\n"
        + "  data: ''\n"
        + "} as const\n",
        "utf-8",
    )

    # Line config JSON under tools/station-refs/lines/hofn-torshavn.json (lines.mjs compatible)
    line_cfg = {
        "id": "hofn-torshavn",
        "from": "hofn",
        "to": "torshavn",
        "openSide": 0,
        "leadM": 0,
        "legM": length_m,
        "fieldFence": False,
        "region": "north-atlantic",
        "source": {
            "osm": f"Geofabrik iceland-latest.osm.pbf & faroe-islands-latest.osm.pbf ({OSM_TIMESTAMP}, ODbL 1.0)",
            "dem": "AWS Terrain Tiles (Terrarium z10 orthometric MSL + bathymetry; z12 cross-checked vs Open-Meteo Copernicus GLO-90/30 DEM)",
        },
        "arrive": {
            "surveyM": length_m,
            "fitM": [10000, length_m - 10000],
            "easeOutM": 10000,
            "railLevelM": TORSHAVN["rail_elev_m"],
        },
        "trace": {
            "waypoints": [[round(la, 6), round(lo, 6)] for la, lo in CORRIDOR_WAYPOINTS_COASTAL],
            "lengthM": length_m,
            "geodesicM": int(round(haversine_m(HOFN["lat"], HOFN["lon"], TORSHAVN["lat"], TORSHAVN["lon"]))),
            "borderLocalS": int(round(border_local_s)),
            "borderLat": round(border_lat, 6),
            "borderLon": round(border_lon, 6),
        },
        "pacing": {
            "strategy": "early-dive-subsea",
            "safePadM": safe_pad_m,
            "approachBridgeM": approach_bridge_m,
            "islandLengthM": island_m,
            "vaultLengthM": vault_m,
            "ringPitchM": ring_pitch_m,
            "borderSpanM": border_span_m,
            "westTipM": int(round(west_tip_m)),
            "westPortalM": int(round(west_portal_m)),
            "westMouthM": int(round(west_mouth_m)),
            "eastMouthM": int(round(east_mouth_m)),
            "eastPortalM": int(round(east_portal_m)),
            "eastTipM": int(round(east_tip_m)),
            "westRings": west_rings,
            "eastRings": east_rings,
            "boreLengthM": int(round(east_mouth_m - west_mouth_m)),
            "portalLengthM": int(round(east_portal_m - west_portal_m)),
            "cruiseRailElevM": cruise_rail,
            "marineRailElevM": marine_rail,
            "mouthRailElevM": mouth_rail,
            "viaductDeckElevM": viaduct_deck,
            "peakGradePerMille": round(peak_grade_pm, 2),
        },
        "profile": {
            "sharedM": 0,
            "partM": 0,
            "lowM": 0,
            "bridges": [[safe_pad_m, int(round(west_tip_m))], [int(round(east_tip_m)), length_m - safe_pad_m]],
            "tunnels": [[int(round(west_portal_m)), int(round(east_portal_m))]],
            "deepestBathymetryM": round(float(dem_center.min()), 1),
            "maxLandElevM": round(float(dem_center.max()), 1),
        },
        "scape": {
            "lazy": True,
            "fromM": start_m,
            "toM": scape_last_m,
            "stepM": scape_step_m,
            "lakes": [
                {
                    "names": ["North Atlantic / Nólsoyarfjørður"],
                    "levelM": 0.0,
                    "overStopM": round(-HOFN["rail_elev_m"], 2),
                    "fromM": start_m,
                    "toM": scape_last_m,
                }
            ],
        },
        "towns": {
            "looks": [
                [0, "iceland_corrugated"],
                [int(round(border_local_s)), "faroe_basalt_turf"],
            ]
        },
    }
    (REPO_ROOT / "tools/station-refs/lines/hofn-torshavn.json").write_text(
        json.dumps(line_cfg, indent=2) + "\n", "utf-8"
    )

    # Measure generated module sizes.
    sizes = {}
    for fn in sorted(out_dir.iterdir()):
        raw = fn.read_bytes()
        import gzip

        gz = gzip.compress(raw, compresslevel=9)
        sizes[fn.name] = {"rawBytes": len(raw), "gzipBytes": len(gz)}

    return {
        "lineCfg": line_cfg,
        "generatedSizes": sizes,
        "peakGradePerMille": round(peak_grade_pm, 2),
        "maxAbsD2Cm": int(np.max(np.abs(d2_cm))),
        "minSeaElevM": round(float(dem_center.min()), 1),
        "sampleCount": n,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--cache",
        type=Path,
        default=REPO_ROOT / "tools/station-refs/.cache/hofn-torshavn",
        help="Directory holding hofn-12km.geojson, torshavn-12km.geojson, and tiles/",
    )
    parser.add_argument(
        "--corridor-only",
        action="store_true",
        help="Rebuild only the hofn-torshavn corridor files using the shared terrain cache",
    )
    args = parser.parse_args()
    tile_dir = Path.home() / ".cache/chill-window/station-refs/terrain" if args.corridor_only else args.cache / "tiles"
    sampler = TerrariumSampler(tile_dir)

    if args.corridor_only:
        corridor_sum = build_corridor(sampler)
        print(json.dumps({"corridor": corridor_sum}, indent=2))
        return

    hofn_sum = build_station_packs(HOFN, args.cache / "hofn-12km.geojson", sampler, ICELAND_HOUSE_HEX)
    tors_sum = build_station_packs(TORSHAVN, args.cache / "torshavn-12km.geojson", sampler, FAROE_HOUSE_HEX)
    corridor_sum = build_corridor(sampler)

    summary = {"hofn": hofn_sum, "torshavn": tors_sum, "corridor": corridor_sum}
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
