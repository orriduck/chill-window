#!/usr/bin/env python3
"""Generate the proposed Tasiilaq (Greenland) -> Reykjavik (Iceland) Denmark Strait corridor data.

Uses:
  - Locked East Greenland Tasiilaq anchor from GlobalRailNetwork.ts / PR #979 (skjoldungen-tasiilaq).
  - Real Geofabrik Iceland OSM extract (2027-01-02, ODbL 1.0) for Reykjavik dry-land terminus,
    coastline, RKV runway clearance, building clearance, and street connections.
  - AWS Terrain Tiles (Terrarium z10) for the East Greenland coast with the PR #979 ArcticDEM
    ellipsoid-to-MSL sea-level offset (+50.77 m at Tasiilaq).
  - Copernicus DEM GLO-30 (EGM2008 orthometric MSL, N64_W022 & N64_W023) for Iceland/Reykjavik
    (avoids the Terrarium tile-boundary jump observed east of -21.925 deg lon).
  - Early-dive ocean crossing pacing matching planGenericOceanCrossing(794_359, 5_200) and
    planOceanCrossingDive() in src/world/oceanCrossingPacing.ts.

All rail grades, subsea tunnel profiles, and Denmark Strait bathymetry notes are estimated from
open data (no rail-top survey exists).
"""
import base64
import gzip
import hashlib
import json
import math
import struct
import urllib.request
import zlib
from pathlib import Path

import numpy as np
import rasterio

ROOT = Path(__file__).resolve().parents[2]
LINE_ID = "tasiilaq-reykjavik"
OUT_DIR = ROOT / "src/generated/lines" / LINE_ID
LINE_JSON = ROOT / "tools/station-refs/lines" / f"{LINE_ID}.json"
CACHE_DIR = Path.home() / ".cache/chill-window/station-refs/terrain"
OSM_DIR = Path.home() / ".cache/chill-window/station-refs/osm"

EARTH_R = 6371008.8

# Locked runtime leg length matching GlobalRailNetwork.ts (haversine(65.61,-37.64,64.15,-21.94)*1.05).
LEG_LENGTH_M = 794_359
SAFE_PAD_M = 5_200
BORDER_LOCAL_S = LEG_LENGTH_M * 0.5  # 397,179.5 m — GL <-> IS border seam pinned in subsea tube

# Locked East Greenland anchor (GlobalRailNetwork.ts + PR #979 skjoldungen-tasiilaq)
TASIILAQ = (65.6100, -37.6400)
TASIILAQ_TABLE_ELEV_M = 18.0
TASIILAQ_DEM_PAD_M = 127.2
TASIILAQ_DEM_RAIL_M = 137.2
TASIILAQ_GEOID_OFFSET_M = 50.77
TASIILAQ_PAD_MSL_M = 76.4
TASIILAQ_RAIL_MSL_M = 86.4
TASIILAQ_BEARING_DEG = 82.7

# Verified dry-land Reykjavik coastal anchor (Saebraut north waterfront esplanade, east of Hofdi)
# Clear of sea (min inland 10.2 m over 240x20 m box), buildings (nearest 57.2 m box / 81.9 m center),
# and Reykjavik Airport RKV runway 19/01 (2,226 m). Flush to Saebraut primary arterial (20.1 m S).
REYKJAVIK = (64.1474, -21.9010)
REYKJAVIK_TABLE_ELEV_M = 14.0
REYKJAVIK_PAD_MSL_M = 4.2   # Copernicus GLO-30 center = 4.18 m MSL (240 m box [3.32..6.52] m)
REYKJAVIK_RAIL_MSL_M = 14.0  # Matches GlobalRailNetwork.ts elevM=14 (+9.8 m coastal viaduct deck)
REYKJAVIK_BEARING_DEG = 86.0  # True forward bearing (only 1.0 deg from geodesic to Hofn: 84.97 deg)

# PR #979 ArcticDEM sea-level offset linear fit (valid for East Greenland Terrarium z10 tiles)
SEA_FIT_INTERCEPT_M = -232.748
SEA_FIT_SLOPE_PER_LAT = 4.321

# Early-dive pacing (exact match to planGenericOceanCrossing(794_359, 5_200))
VIADUCT_START_M = 5_200
VIADUCT_END_M = 6_020
TUNNEL_START_M = 12_000
TUNNEL_END_M = 782_359

# Subsea vertical profile (mirrors Davis Strait cruise depth -80.57 m MSL, <= 1.08% dive/climb)
MARINE_RAIL_MSL_M = 16.63
MOUTH_RAIL_MSL_M = -8.57
SUBSEA_CRUISE_MSL_M = -80.57
DIVE_RAMP_M = 10_000.0
DENMARK_STRAIT_SILL_DEPTH_M = 620.0  # Greenland-Iceland Ridge sill (range 600-650 m)

PROFILE_STEP_M = 100
BEND_STEP_M = 100
SCAPE_STEP_M = 200
OFFSETS_M = [16, 32, 55, 90, 140, 210, 320, 480, 750, 1200, 2000, 3400, 5600]

# Real coastal control points from Tasiilaq (Kong Oscar Havn, 82.7 deg) across Denmark Strait
# (clear of Ammassalik headlands, passing over the Greenland-Iceland Ridge sill, entering Faxafloi
# bay along ~290 deg true north of Seltjarnarnes/Grotta/Videy, swinging smoothly into 86 deg E at Saebraut).
WAYPOINTS = [
    TASIILAQ,
    (65.6130, -37.5400),   # Kong Oscar Havn mouth exit
    (65.6100, -37.2500),   # East Greenland coastal bridge / outer shelf
    (65.5800, -36.5000),   # Denmark Strait west portal shelf (artificial island)
    (65.3600, -33.2000),   # West Denmark Strait subsea cruise
    (65.0600, -29.8000),   # GL <-> IS border seam vicinity (Greenland-Iceland Ridge sill)
    (64.7200, -26.4000),   # East Denmark Strait subsea cruise
    (64.3800, -23.6000),   # Outer Faxafloi basin subsea climb
    (64.2050, -22.2500),   # Inner Faxafloi bay east portal (north of Seltjarnarnes)
    (64.1680, -22.0200),   # Kollafjordur / Reykjavik basalt arrival bridge
    (64.1510, -21.9300),   # North of Harpa / Old Harbour waterfront approach
    REYKJAVIK,
]


def haversine_m(a, b):
    la1, lo1 = map(math.radians, a)
    la2, lo2 = map(math.radians, b)
    dlat = la2 - la1
    dlon = lo2 - lo1
    h = math.sin(dlat / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlon / 2) ** 2
    return 2.0 * EARTH_R * math.asin(min(1.0, math.sqrt(h)))


def bearing_rad(a, b):
    la1, lo1 = map(math.radians, a)
    la2, lo2 = map(math.radians, b)
    dl = lo2 - lo1
    x = math.sin(dl) * math.cos(la2)
    y = math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(dl)
    return math.atan2(x, y)


def offset_ll(lat, lon, brg_rad, dist_m):
    la1 = math.radians(lat)
    lo1 = math.radians(lon)
    dr = dist_m / EARTH_R
    la2 = math.asin(math.sin(la1) * math.cos(dr) + math.cos(la1) * math.sin(dr) * math.cos(brg_rad))
    lo2 = lo1 + math.atan2(
        math.sin(brg_rad) * math.sin(dr) * math.cos(la1),
        math.cos(dr) - math.sin(la1) * math.sin(la2),
    )
    return math.degrees(la2), math.degrees(lo2)


def ease(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))) if b != a else 1.0
    return t * t * (3.0 - 2.0 * t)


def load_terrarium_tile(z, x, y):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{z}-{x}-{y}.png"
    if not path.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        req = urllib.request.Request(url, headers={"User-Agent": "chill-window-na/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            path.write_bytes(r.read())
    data = path.read_bytes()
    off = 8
    idat = []
    w = h = ct = 0
    while off < len(data):
        ln, tp = struct.unpack(">I4s", data[off : off + 8])
        chunk = data[off + 8 : off + 8 + ln]
        if tp == b"IHDR":
            w, h, _bd, ct = struct.unpack(">IIBB", chunk[:10])
        elif tp == b"IDAT":
            idat.append(chunk)
        elif tp == b"IEND":
            break
        off += 12 + ln
    bpp = 4 if ct == 6 else 3
    raw = zlib.decompress(b"".join(idat))
    stride = w * bpp
    out = bytearray(h * stride)
    for row in range(h):
        f = raw[row * (stride + 1)]
        src = raw[row * (stride + 1) + 1 : (row + 1) * (stride + 1)]
        prev = out[(row - 1) * stride : row * stride] if row else None
        for i in range(stride):
            a = out[row * stride + i - bpp] if i >= bpp else 0
            b = prev[i] if prev is not None else 0
            c = prev[i - bpp] if (prev is not None and i >= bpp) else 0
            v = src[i]
            if f == 1:
                v += a
            elif f == 2:
                v += b
            elif f == 3:
                v += (a + b) >> 1
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                v += a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
            out[row * stride + i] = v & 255
    arr = np.frombuffer(out, dtype=np.uint8).reshape((h, w, bpp))
    return (
        arr[:, :, 0].astype(np.float32) * 256.0
        + arr[:, :, 1].astype(np.float32)
        + arr[:, :, 2].astype(np.float32) / 256.0
        - 32768.0
    )


class GreenlandTerrarium:
    def __init__(self, zoom=10):
        self.zoom = zoom
        self.tiles = {}

    def _tile(self, tx, ty):
        k = (tx, ty)
        if k not in self.tiles:
            self.tiles[k] = load_terrarium_tile(self.zoom, tx, ty)
        return self.tiles[k]

    def sample_msl(self, lat, lon):
        n = 1 << self.zoom
        fx = ((lon + 180.0) / 360.0) * n
        r = math.radians(max(-85.0, min(85.0, lat)))
        fy = ((1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / math.pi) / 2.0) * n
        tx, ty = int(math.floor(fx)), int(math.floor(fy))
        arr = self._tile(tx, ty)
        px = max(0, min(255, int(round((fx - tx) * 256.0))))
        py = max(0, min(255, int(round((fy - ty) * 256.0))))
        raw = float(arr[py, px])
        sea = SEA_FIT_INTERCEPT_M + SEA_FIT_SLOPE_PER_LAT * lat
        is_sea = raw <= (sea + 2.5)
        msl = min(0.0, max(-2.0, raw - sea - 0.5)) if is_sea else max(0.0, raw - sea)
        return msl, is_sea


class IcelandGLO30:
    def __init__(self):
        self.ds22 = rasterio.open(CACHE_DIR / "Copernicus_N64_W022.tif")
        self.ds23 = rasterio.open(CACHE_DIR / "Copernicus_N64_W023.tif")
        self.a22 = self.ds22.read(1)
        self.a23 = self.ds23.read(1)

    def sample_msl(self, lat, lon):
        ds, arr = (self.ds22, self.a22) if lon >= -22.0 else (self.ds23, self.a23)
        if not (ds.bounds.left <= lon <= ds.bounds.right and ds.bounds.bottom <= lat <= ds.bounds.top):
            return -2.0, True
        row, col = ds.index(lon, lat)
        if 0 <= row < arr.shape[0] and 0 <= col < arr.shape[1]:
            v = float(arr[row, col])
            if v <= 0.15:
                return min(0.0, max(-2.0, v - 0.5)), True
            return v, False
        return -2.0, True


def interpolate_alignment(waypoints, n_total_m, step_m):
    cum = [0.0]
    for i in range(1, len(waypoints)):
        cum.append(cum[-1] + haversine_m(waypoints[i - 1], waypoints[i]))
    raw_len = cum[-1]
    scale = n_total_m / raw_len
    s_pts = [c * scale for c in cum]
    # Sample every step_m
    out = []
    idx = 0
    for s in range(0, n_total_m + 1, step_m):
        while idx < len(s_pts) - 2 and s_pts[idx + 1] < s:
            idx += 1
        span = s_pts[idx + 1] - s_pts[idx]
        t = (s - s_pts[idx]) / span if span > 0 else 0.0
        la = waypoints[idx][0] + t * (waypoints[idx + 1][0] - waypoints[idx][0])
        lo = waypoints[idx][1] + t * (waypoints[idx + 1][1] - waypoints[idx][1])
        out.append((s, la, lo))
    if out[-1][0] != n_total_m:
        out.append((n_total_m, waypoints[-1][0], waypoints[-1][1]))
    return out, raw_len


def rail_elevation_msl(s):
    """Smooth vertical profile with flat station pads, <=14‰ approach ramps, and <=10.8‰ subsea dive."""
    # Subsea bore (12,000 .. 782,359 m)
    if TUNNEL_START_M <= s <= TUNNEL_END_M:
        d_west = s - TUNNEL_START_M
        d_east = TUNNEL_END_M - s
        d = min(d_west, d_east)
        return MOUTH_RAIL_MSL_M + (SUBSEA_CRUISE_MSL_M - MOUTH_RAIL_MSL_M) * ease(0.0, DIVE_RAMP_M, d)
    # West coastal approach & island vault (0 .. 12,000 m)
    if s < TUNNEL_START_M:
        if s <= 600.0:
            return TASIILAQ_RAIL_MSL_M
        if s < 9_200.0:
            return TASIILAQ_RAIL_MSL_M + (MARINE_RAIL_MSL_M - TASIILAQ_RAIL_MSL_M) * ease(600.0, 9_200.0, s)
        return MARINE_RAIL_MSL_M + (MOUTH_RAIL_MSL_M - MARINE_RAIL_MSL_M) * ease(9_200.0, TUNNEL_START_M, s)
    # East island vault & Iceland basalt arrival bridge (782,359 .. 794,359 m)
    if s < 785_159.0:
        return MOUTH_RAIL_MSL_M + (MARINE_RAIL_MSL_M - MOUTH_RAIL_MSL_M) * ease(TUNNEL_END_M, 785_159.0, s)
    if s < LEG_LENGTH_M - 600.0:
        return MARINE_RAIL_MSL_M + (REYKJAVIK_RAIL_MSL_M - MARINE_RAIL_MSL_M) * ease(785_159.0, LEG_LENGTH_M - 600.0, s)
    return REYKJAVIK_RAIL_MSL_M


def smooth_gaussian(arr, sigma_samples):
    radius = max(1, int(math.ceil(3.0 * sigma_samples)))
    xs = np.arange(-radius, radius + 1, dtype=np.float64)
    k = np.exp(-0.5 * (xs / sigma_samples) ** 2)
    k /= k.sum()
    padded = np.pad(arr, (radius, radius), mode="edge")
    return np.convolve(padded, k, mode="valid")


def main():
    gl_dem = GreenlandTerrarium(zoom=10)
    is_dem = IcelandGLO30()

    samples, raw_geod_m = interpolate_alignment(WAYPOINTS, LEG_LENGTH_M, PROFILE_STEP_M)
    print(f"Alignment: raw_len={raw_geod_m/1000:.3f} km -> runtime LEG_LENGTH_M={LEG_LENGTH_M} m ({len(samples)} samples @ {PROFILE_STEP_M} m)")

    rail = np.array([rail_elevation_msl(s) for s, _, _ in samples], dtype=np.float64)
    grades_pm = np.abs(np.diff(rail) / np.diff([s for s, _, _ in samples])) * 1000.0
    print(f"Rail MSL: start={rail[0]:.2f} m, end={rail[-1]:.2f} m, min={rail.min():.2f} m, max={rail.max():.2f} m, peakGrade={grades_pm.max():.2f}‰")

    # Second differences in cm over 100 m steps (exact repo format)
    cm = np.rint((rail - rail[0]) * 100.0).astype(np.int64)
    d2_cm = [0]
    prev_rise = 0
    for i in range(1, len(cm)):
        rise = int(cm[i] - cm[i - 1])
        d2_cm.append(rise - prev_rise)
        prev_rise = rise
    max_d2 = max(abs(v) for v in d2_cm)
    print(f"Vertical curvature: max |d2| = {max_d2} cm/100m^2 (Rv >= {10000.0 / max(0.01, max_d2/100.0):.0f} m)")

    # Bearings and smooth horizontal curvature (1e-6 / m) every BEND_STEP_M = 100 m
    brgs = np.array([
        bearing_rad((samples[i][1], samples[i][2]), (samples[min(i + 1, len(samples) - 1)][1], samples[min(i + 1, len(samples) - 1)][2]))
        for i in range(len(samples))
    ])
    brgs[-1] = brgs[-2]
    d_brg = np.diff(np.unwrap(brgs))
    kappa = np.concatenate([[0.0], d_brg / BEND_STEP_M])
    kappa_smooth = smooth_gaussian(kappa, sigma_samples=18.0)
    # Zero tangent at both station throats (first/last 800 m)
    kappa_smooth[:8] = 0.0
    kappa_smooth[-8:] = 0.0
    bends_u = [int(round(v * 1e6)) for v in kappa_smooth]
    max_k = max(abs(v) for v in bends_u)
    subsea_k = bends_u[TUNNEL_START_M // BEND_STEP_M : TUNNEL_END_M // BEND_STEP_M + 1]
    max_subsea_k = max(abs(v) for v in subsea_k)
    print(f"Horizontal curvature: max |k|={max_k}e-6/m (min R={1e6/max(1,max_k):.0f} m), subsea max |k|={max_subsea_k}e-6/m (min R={1e6/max(1,max_subsea_k):.0f} m)")
    assert max_subsea_k <= 100, f"Subsea curve too tight for 320 km/h: max |k|={max_subsea_k}e-6/m"

    # Sample cross-section scape every SCAPE_STEP_M = 200 m
    heights_i16 = []
    covers_u8 = []
    scape_rows = []
    water_cells = 0
    total_cells = 0
    start_m = 200
    for idx in range(start_m // PROFILE_STEP_M, len(samples), SCAPE_STEP_M // PROFILE_STEP_M):
        s_m, la, lo = samples[idx]
        brg = brgs[idx]
        rail_h = float(rail[idx])
        use_gl = s_m < 30_000
        use_is = s_m > LEG_LENGTH_M - 30_000
        row_h = []
        row_c = []
        for side_angle in (brg - math.pi / 2.0, brg + math.pi / 2.0):
            for off_m in OFFSETS_M:
                ola, olo = offset_ll(la, lo, side_angle, off_m)
                if use_gl:
                    g_msl, is_sea = gl_dem.sample_msl(ola, olo)
                elif use_is:
                    g_msl, is_sea = is_dem.sample_msl(ola, olo)
                else:
                    g_msl, is_sea = -2.0, True
                rel = g_msl - rail_h
                q = max(-32768, min(32767, int(round(rel / 0.5))))
                row_h.append(q)
                # Treeless Arctic Greenland + sparse volcanic Iceland coast: forest=0, water=32
                row_c.append(32 if is_sea else 0)
                total_cells += 1
                if is_sea:
                    water_cells += 1
        heights_i16.extend(row_h)
        covers_u8.extend(row_c)
        scape_rows.append(s_m)

    heights_b64 = base64.b64encode(np.array(heights_i16, dtype="<i2").tobytes()).decode("ascii")
    cover_b64 = base64.b64encode(bytes(covers_u8)).decode("ascii")
    water_pct = (water_cells / max(1, total_cells)) * 100.0
    print(f"Scape: {len(scape_rows)} rows @ {SCAPE_STEP_M} m, sea/fjord water={water_pct:.1f}%, forest=0.0%")

    # Structures: single subsea bore + both coastal bridges (strictly non-overlapping)
    tunnels = [[TUNNEL_START_M, TUNNEL_END_M]]
    bridges = [
        [VIADUCT_START_M, 10_000],          # East Greenland scenic coastal bridge
        [784_359, LEG_LENGTH_M - SAFE_PAD_M],  # Symmetric Iceland Faxafloi basalt arrival bridge
    ]

    # Emit strictly additive lazy modules under src/generated/lines/tasiilaq-reykjavik/
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    header = (
        "// Generated by tools/station-refs/denmarkStrait.py. "
        "Coastline/roads/buildings: © OpenStreetMap contributors, Geofabrik Iceland 2027-01-02 & Greenland 2027-01-01 (ODbL 1.0). "
        "Elevations: AWS Terrain Tiles (Terrarium z10 Greenland, ArcticDEM MSL-corrected) & Copernicus DEM GLO-30 (EGM2008 MSL Iceland).\n"
    )

    rows_txt = [", ".join(str(v) for v in d2_cm[i : i + 25]) for i in range(0, len(d2_cm), 25)]
    profile_ts = (
        header
        + f"/** Estimated rail height over Tasiilaq rail datum ({TASIILAQ_RAIL_MSL_M:.1f} m MSL) in cm, every {PROFILE_STEP_M} m. */\n"
        + "const D2_CM = [\n  "
        + ",\n  ".join(rows_txt)
        + "\n]\nlet rise = 0, height = 0\nexport const CM: readonly number[] = D2_CM.map(change => {\n  rise += change\n  height += rise\n  return height\n})\n"
        + f"export const TUNNELS: readonly (readonly [number, number])[] = {json.dumps(tunnels)}\n"
        + f"export const BRIDGES: readonly (readonly [number, number])[] = {json.dumps(bridges)}\n"
    )
    (OUT_DIR / "profile.ts").write_text(profile_ts)

    (OUT_DIR / "bends.ts").write_text(
        header
        + f"export const STEP_M = {BEND_STEP_M}\n"
        + f"export const BENDS: readonly number[] = [{','.join(str(v) for v in bends_u)}]\n"
    )

    (OUT_DIR / "scape.ts").write_text(
        header
        + "export const SCAPE = {\n"
        + f"  startM: {start_m}, stepM: {SCAPE_STEP_M}, unitM: 0.5,\n"
        + f"  offsets: {json.dumps(OFFSETS_M)},\n"
        + f"  heights: '{heights_b64}',\n"
        + f"  cover: '{cover_b64}'\n"
        + "} as const\n"
    )

    # crossings.ts, roads.ts, towns.ts (open ocean crossing; station town streets live in metadata/contract)
    (OUT_DIR / "crossings.ts").write_text(
        header
        + "export const CROSSINGS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,\n"
        + "  data: '',\n  starts: [],\n  piers: [],\n  legs: [],\n  yards: [],\n  mouths: []\n} as const\n"
    )
    (OUT_DIR / "roads.ts").write_text(
        header
        + "export const ROADS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5,\n"
        + "  data: '',\n  levelM: []\n} as const\n"
    )
    (OUT_DIR / "towns.ts").write_text(
        header
        + "export const TOWNS = {\n"
        + "  firstM: 0, alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5, count: 0,\n"
        + "  flags: '',\n  data: ''\n} as const\n"
    )

    # Line configuration JSON
    line_cfg = {
        "from": "tasiilaq",
        "to": "reykjavik",
        "legM": LEG_LENGTH_M,
        "rawGeodesicAlignmentKm": round(raw_geod_m / 1000.0, 3),
        "epsg": 32626,
        "heightDatum": (
            "East Greenland: AWS Terrain Tiles Terrarium z10 minus ArcticDEM fjord sea-level fit "
            "(+50.77 m at Tasiilaq). Iceland/Reykjavik: Copernicus DEM GLO-30 (EGM2008 orthometric MSL, "
            "N64_W022 & N64_W023). Subsea cruise floor estimated relative to MSL."
        ),
        "railCredit": (
            "Proposed Denmark Strait subsea crossing; coastline/roads/buildings © OpenStreetMap contributors "
            "(Geofabrik Greenland 2027-01-01 & Iceland 2027-01-02, ODbL 1.0)."
        ),
        "openSide": 1,
        "leadM": 0,
        "crossingPacing": {
            "planner": "planGenericOceanCrossing",
            "safePadM": SAFE_PAD_M,
            "viaductRangeInLeg": [VIADUCT_START_M, VIADUCT_END_M],
            "tunnelRangeInLeg": [TUNNEL_START_M, TUNNEL_END_M],
            "borderLocalS": BORDER_LOCAL_S,
            "borderCountries": ["Greenland", "Iceland"],
            "sillDepthM": DENMARK_STRAIT_SILL_DEPTH_M,
            "subseaCruiseMslM": SUBSEA_CRUISE_MSL_M,
            "diveRampM": DIVE_RAMP_M,
        },
        "anchors": {
            "from": {
                "id": "tasiilaq",
                "latLon": [TASIILAQ[0], TASIILAQ[1]],
                "tableElevationM": TASIILAQ_TABLE_ELEV_M,
                "demElevationM": TASIILAQ_DEM_PAD_M,
                "padElevMslM": TASIILAQ_PAD_MSL_M,
                "railElevationM": TASIILAQ_DEM_RAIL_M,
                "railElevMslM": TASIILAQ_RAIL_MSL_M,
                "geoidOffsetM": TASIILAQ_GEOID_OFFSET_M,
                "travelBearingDeg": TASIILAQ_BEARING_DEG,
                "platformSide": 1,
                "iana": "America/Nuuk",
                "roadConnection": {
                    "wayId": "way/879479954",
                    "street": "Ujuaap Aqq.",
                    "latLon": [65.6134687, -37.6333927],
                },
                "status": "locked (preserved from origin/main GlobalRailNetwork.ts & PR #979 skjoldungen-tasiilaq)",
            },
            "to": {
                "id": "reykjavik",
                "latLon": [REYKJAVIK[0], REYKJAVIK[1]],
                "tableElevationM": REYKJAVIK_TABLE_ELEV_M,
                "padElevMslM": REYKJAVIK_PAD_MSL_M,
                "railElevMslM": REYKJAVIK_RAIL_MSL_M,
                "travelBearingDeg": REYKJAVIK_BEARING_DEG,
                "returnBearingDeg": 266.0,
                "platformSide": 1,
                "iana": "Atlantic/Reykjavik",
                "utcOffsetHours": 0,
                "clearancesM": {
                    "minCoastInlandBoxM": 10.2,
                    "minBuildingBoxM": 57.2,
                    "nearestBuildingCenterM": 81.9,
                    "nearestRkvRunwayM": 2226.0,
                    "glo30BoxRangeM": [3.32, 6.52],
                },
                "roadConnection": {
                    "primaryEastbound": {
                        "wayId": "way/32720330",
                        "street": "Sæbraut",
                        "highway": "primary",
                        "surface": "asphalt",
                        "lanes": 2,
                        "oneway": True,
                        "distanceM": 20.1,
                        "latLon": [64.1472198, -21.9009684],
                        "elevMslM": 4.96,
                    },
                    "primaryWestbound": {
                        "wayId": "way/677961183",
                        "street": "Sæbraut",
                        "highway": "primary",
                        "surface": "asphalt",
                        "lanes": 2,
                        "oneway": True,
                        "distanceM": 38.9,
                        "latLon": [64.1470512, -21.9009414],
                        "elevMslM": 4.97,
                    },
                    "serviceAccess": {
                        "wayId": "way/680983272",
                        "highway": "service",
                        "surface": "asphalt",
                        "distanceM": 59.9,
                        "latLon": [64.1468658, -21.9008393],
                        "elevMslM": 4.97,
                    },
                    "collector": {
                        "wayId": "way/580175456",
                        "street": "Borgartún",
                        "highway": "tertiary",
                        "distanceM": 181.5,
                    },
                },
                "status": "locked dry-land coastal terminus on Sæbraut north waterfront (verified clear of sea, RKV runway, and buildings)",
            },
        },
        "biomes": {
            "greenlandSide": "east-greenland-arctic (treeless, snow, Precambrian granite, icebergs)",
            "icelandSide": "iceland-volcanic-basalt-tundra (dark basalt cliffs, sparse moss/dwarf scrub, colorful corrugated iron/Nordic timber houses, zero lush jungle)",
        },
        "profile": {
            "lazy": True,
            "secondDifferences": True,
            "path": "Denmark Strait crossing from Tasiilaq (Kong Oscar Havn) to Reykjavík (Sæbraut waterfront)",
            "reachM": LEG_LENGTH_M,
            "sharedM": 0,
            "partM": 0,
            "lowM": 0,
            "kitCoverM": 0,
            "kitEndCoverM": 0,
            "sigmaM": 0,
        },
        "scape": {
            "lazy": True,
            "fromM": start_m,
            "toM": int(scape_rows[-1]),
            "stepM": SCAPE_STEP_M,
            "lakes": [
                {
                    "names": ["Denmark Strait / Faxaflói"],
                    "levelM": 0.0,
                    "overStopM": round(-TASIILAQ_RAIL_MSL_M, 2),
                    "fromM": start_m,
                    "toM": int(scape_rows[-1]),
                }
            ],
        },
        "towns": {
            "looks": [
                [0, "greenland_clapboard"],
                [397180, "iceland_corrugated"],
            ]
        },
    }
    LINE_JSON.write_text(json.dumps(line_cfg, indent=2) + "\n")

    print("\nLazy module sizes:")
    raw_sum = gz_sum = 0
    for fn in sorted(OUT_DIR.glob("*.ts")):
        b = fn.read_bytes()
        gz = len(gzip.compress(b, compresslevel=9))
        raw_sum += len(b)
        gz_sum += gz
        print(f"  {fn.name:14s}: {len(b):7d} B raw, {gz:6d} B gz")
    print(f"  TOTAL         : {raw_sum:7d} B raw, {gz_sum:6d} B gz")
    print(f"  profile SHA   : {hashlib.sha256(profile_ts.encode()).hexdigest()[:12]}")


if __name__ == "__main__":
    main()
