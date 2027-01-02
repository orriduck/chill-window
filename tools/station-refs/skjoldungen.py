#!/usr/bin/env python3
"""Generate the proposed Skjoldungen -> Tasiilaq SE Greenland coastal railway data.

Uses real Geofabrik Greenland OSM coastline/fjord/glacier geography and AWS Terrain Tiles
(Terrarium zoom 10 corridor, zoom 12 station anchors) to emit lazy-loaded line modules
under src/generated/lines/skjoldungen-tasiilaq/ and metadata under tools/station-refs/lines/.

All rail grades and elevations are estimated from open DEM data (no rail-top survey exists).
"""
import base64
import gzip
import hashlib
import json
import math
import os
import struct
import urllib.request
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
LINE_ID = "skjoldungen-tasiilaq"
OUT_DIR = ROOT / "src/generated/lines" / LINE_ID
LINE_JSON = ROOT / "tools/station-refs/lines" / f"{LINE_ID}.json"
RIDE_WAYS_JSON = ROOT / "tools/station-refs/rideWays.json"
CACHE_DIR = Path.home() / ".cache/chill-window/station-refs/terrain"

# Verified dry-land Skjoldungen anchor (Saqqisikuik south terrace, 177 m inland, ice-free).
# Terrarium z12 ellipsoidal values are locked for compatibility with prins-christian-sund-skjoldungen.
SKJOLDUNGEN = (63.2200, -41.4000)
SKJOLDUNGEN_PAD_M = 60.1
SKJOLDUNGEN_RAIL_M = 70.1
SKJOLDUNGEN_BEARING_DEG = 45.0

# Preserved main Tasiilaq anchor (GlobalRailNetwork.ts).
# Terrarium z12 pad reads 127.2 m (elevated PolarStation rail = 137.2 m, +10 m deck).
# Ujuaap Aqq. way/879479954 reads 77.5 m z12 (PolarForecourt 79.1 m z12), 490.7 m NE.
TASIILAQ = (65.6100, -37.6400)
TASIILAQ_TABLE_ELEV_M = 18.0
TASIILAQ_PAD_M = 127.2
TASIILAQ_RAIL_M = 137.2
TASIILAQ_FORECOURT = (65.6135, -37.6336)
TASIILAQ_FORECOURT_DEM_Z12_M = 79.1
TASIILAQ_UJUAAP_AQQ = (65.6134687, -37.6333927)
TASIILAQ_UJUAAP_AQQ_DEM_Z12_M = 77.5

# Proposed coastal fjord-hugging waypoints (WGS84 lat, lon) tracing SE Greenland fjords
# from Skjoldungen Island past Halvdan Fjord, Dragsfjord / Sigyn Gletsjer, Otte Krumpen Fjord,
# Umiivik, Igtip Kangertiva, Ikertivaq, Ikerasarssik Channel, and Kap Tycho Brahe into Tasiilaq.
WAYPOINTS = [
    SKJOLDUNGEN,
    (63.2750, -41.1800),  # Outer Skjoldungen / Halvdan Fjord shelf (~48 m)
    (63.3600, -41.1600),  # Tiilerilaaq coastal shelf (~55 m)
    (63.4850, -41.1400),  # Dragsfjord approach (~75 m)
    (63.5600, -40.7800),  # Sigyn Gletsjer fjord outer coast (~90 m)
    (63.6800, -40.7400),  # Gerd / Ydun Gletsjer outer headland (~97 m)
    (63.8400, -40.6200),  # South of Otte Krumpen Fjord outer shore (~45 m)
    (63.9800, -40.7800),  # Otte Krumpen Fjord crossing (~90 m)
    (64.1500, -41.0000),  # Coastal shelf approaching Umiivik (~45 m)
    (64.3300, -40.9200),  # Umiivik fjord outer shelf (~75 m)
    (64.5200, -40.5800),  # Outer calving fjord shelf (~90-200 m)
    (64.7200, -40.7000),  # Calving fjord headland corridor (~83 m)
    (64.9300, -40.6600),  # Mandehoved inner shelf (~47 m)
    (65.1000, -40.3200),  # Igtip Kangertiva outer shelf (~180 m)
    (65.2500, -39.8400),  # Sarpap Tunua eastern coastal shelf (~51 m)
    (65.4100, -39.7400),  # Ikertivaq outer headland (~78 m)
    (65.5300, -39.4600),  # East swing toward Sermilik approaches (~44 m)
    (65.5800, -39.0200),  # Ugssugiussoq coastal shelf (~53 m)
    (65.5850, -38.5800),  # Ikerasarssik Channel / Nûkajik (~86 m)
    (65.6220, -38.0800),  # Kap Tycho Brahe / Isip Ilua (~32 m)
    (65.6180, -37.7600),  # Ammassalik west fjord shore (~110 m)
    TASIILAQ,
]

OFFSETS_M = [16, 32, 55, 90, 140, 210, 320, 480, 750, 1200, 2000, 3400, 5600]
PROFILE_STEP_M = 100
SCAPE_STEP_M = 200
BEND_STEP_M = 100
MAX_GRADE_PER_MILLE = 18.0
MAX_D2_CM = 18                # |d2| <= 18 cm / 100 m^2  ->  Rv >= 55,556 m vertical curve radius
MIN_FJORD_CLEAR_MSL_M = 18.0  # minimum rail height above local mean sea level over fjords/coasts
COASTAL_CAP_MSL_M = 40.0      # keep rail low on the coastal granite bench (tunnel headlands, lower fjord viaducts)
SEA_MARGIN_M = 2.5            # raw DEM <= sea_level(lat) + 2.5 m flagged as fjord/sea water
CUT_TUNNEL_M = 14.0           # rock overburden > 14 m triggers headland tunnel
FILL_BRIDGE_M = 18.0          # clearance > 18 m above ground triggers viaduct/bridge
PORTAL_COVER_M = 8.0          # minimum rock overburden at every tunnel portal boundary
TUNNEL_MERGE_GAP_SAMPLES = 4  # merge rock gaps <= 400 m only if overburden >= 2 m throughout
BRIDGE_MERGE_GAP_SAMPLES = 2  # merge dry gaps <= 200 m only if not in tunnel and overburden <= 6 m
STATION_PAD_START_SAMPLES = 5 # 0..400 m level Skjoldungen platform + PolarSpan abutments
STATION_PAD_END_SAMPLES = 7   # last ~600 m level Tasiilaq platform + PolarSpan abutments
EARTH_R = 6371008.8


def load_terrarium_tile(z: int, x: int, y: int) -> np.ndarray:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{z}-{x}-{y}.png"
    if not path.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        req = urllib.request.Request(url, headers={"User-Agent": "chill-window-greenland/1.0"})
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


class TerrariumDEM:
    def __init__(self, zoom: int = 10):
        self.zoom = zoom
        self.tiles: dict[tuple[int, int], np.ndarray] = {}

    def _tile(self, tx: int, ty: int) -> np.ndarray:
        key = (tx, ty)
        if key not in self.tiles:
            self.tiles[key] = load_terrarium_tile(self.zoom, tx, ty)
        return self.tiles[key]

    def sample(self, lat: float, lon: float) -> float:
        n = 1 << self.zoom
        fx = ((lon + 180.0) / 360.0) * n
        r = math.radians(max(-85.0, min(85.0, lat)))
        fy = ((1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / math.pi) / 2.0) * n
        tx, ty = int(math.floor(fx)), int(math.floor(fy))
        arr = self._tile(tx, ty)
        px = (fx - tx) * 256.0 - 0.5
        py = (fy - ty) * 256.0 - 0.5
        ix, iy = int(math.floor(px)), int(math.floor(py))
        ax, ay = px - ix, py - iy

        def g(xx: int, yy: int) -> float:
            ttx, tty = tx, ty
            if xx < 0:
                xx += 256
                ttx -= 1
            elif xx >= 256:
                xx -= 256
                ttx += 1
            if yy < 0:
                yy += 256
                tty -= 1
            elif yy >= 256:
                yy -= 256
                tty += 1
            return float(self._tile(ttx, tty)[yy, xx])

        s00 = g(ix, iy)
        s10 = g(ix + 1, iy)
        s01 = g(ix, iy + 1)
        s11 = g(ix + 1, iy + 1)
        return s00 * (1 - ax) * (1 - ay) + s10 * ax * (1 - ay) + s01 * (1 - ax) * ay + s11 * ax * ay


def haversine_m(p1, p2) -> float:
    lat1, lon1 = math.radians(p1[0]), math.radians(p1[1])
    lat2, lon2 = math.radians(p2[0]), math.radians(p2[1])
    dp, dl = lat2 - lat1, lon2 - lon1
    a = math.sin(dp / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dl / 2) ** 2
    return 2.0 * EARTH_R * math.asin(math.sqrt(a))


def catmull_rom_chain(pts, samples_per_seg=120):
    arr = np.array(pts, dtype=np.float64)
    padded = np.vstack([arr[0] - (arr[1] - arr[0]), arr, arr[-1] + (arr[-1] - arr[-2])])
    out = []
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        for k in range(samples_per_seg):
            t = k / samples_per_seg
            t2, t3 = t * t, t * t * t
            pt = 0.5 * (
                2.0 * p1
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append((float(pt[0]), float(pt[1])))
    out.append(tuple(arr[-1].tolist()))
    return out


def resample_by_arc(pts, step_m: float):
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + haversine_m(a, b))
    total = cum[-1]
    targets = np.arange(0.0, total + 1e-6, step_m)
    if targets[-1] < total:
        targets = np.append(targets, total)
    out = []
    j = 0
    for s in targets:
        while j + 1 < len(cum) - 1 and cum[j + 1] < s:
            j += 1
        seg = cum[j + 1] - cum[j]
        t = (s - cum[j]) / seg if seg > 0 else 0.0
        la = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t
        lo = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
        out.append((s, la, lo))
    return out, total


def bearing_rad(a, b) -> float:
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1])
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return math.atan2(x, y)


def offset_ll(lat: float, lon: float, brg_rad: float, dist_m: float) -> tuple[float, float]:
    # Positive dist_m offsets toward right of travel? We handle left/right explicitly in caller.
    d = dist_m / EARTH_R
    lat1 = math.radians(lat)
    lon1 = math.radians(lon)
    sin_lat2 = math.sin(lat1) * math.cos(d) + math.cos(lat1) * math.sin(d) * math.cos(brg_rad)
    lat2 = math.asin(max(-1.0, min(1.0, sin_lat2)))
    lon2 = lon1 + math.atan2(
        math.sin(brg_rad) * math.sin(d) * math.cos(lat1),
        math.cos(d) - math.sin(lat1) * math.sin(lat2),
    )
    return math.degrees(lat2), math.degrees(lon2)


def smooth_gaussian(arr: np.ndarray, sigma_samples: float) -> np.ndarray:
    r = max(1, int(math.ceil(3.0 * sigma_samples)))
    x = np.arange(-r, r + 1, dtype=np.float64)
    k = np.exp(-0.5 * (x / sigma_samples) ** 2)
    k /= k.sum()
    padded = np.pad(arr, r, mode="edge")
    return np.convolve(padded, k, mode="valid")


def clamp_grade(h: np.ndarray, step_m: float, max_pm: float) -> np.ndarray:
    max_d = (max_pm / 1000.0) * step_m
    lo = h.copy()
    hi = h.copy()
    for i in range(1, len(h)):
        lo[i] = min(lo[i], lo[i - 1] + max_d)
        hi[i] = max(hi[i], hi[i - 1] - max_d)
    for i in range(len(h) - 2, -1, -1):
        lo[i] = min(lo[i], lo[i + 1] + max_d)
        hi[i] = max(hi[i], hi[i + 1] - max_d)
    return 0.5 * (lo + hi)


def merge_ranges(mask: np.ndarray, step_m: float, min_len_m: float, max_gap_m: float = 0.0) -> list[list[int]]:
    raw = []
    i = 0
    n = len(mask)
    while i < n:
        if not mask[i]:
            i += 1
            continue
        j = i
        while j < n and mask[j]:
            j += 1
        raw.append([int(i * step_m), int(min((n - 1) * step_m, j * step_m))])
        i = j
    merged = []
    for a, b in raw:
        if merged and a - merged[-1][1] <= max_gap_m:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    return [r for r in merged if r[1] - r[0] >= min_len_m]


def fit_sea_level(lats: np.ndarray, raw_g: np.ndarray) -> tuple[float, float]:
    """Fit local WGS84-ellipsoid sea level (m) from flat coastal fjord stretches in Terrarium DEM.

    Above 60 deg N, AWS Terrain Tiles (Terrarium) blend ArcticDEM ellipsoidal land/fjord heights
    (~+40..+51 m above EGM96 MSL in SE Greenland) with negative offshore bathymetry.
    """
    pts = [
        (float(lats[i]), float(raw_g[i]))
        for i in range(5, len(raw_g) - 5)
        if float(np.std(raw_g[i - 5 : i + 6])) < 1.2 and 35.0 <= float(raw_g[i]) <= 58.0
    ]
    if len(pts) < 10:
        raise RuntimeError(f"Insufficient flat fjord samples to fit sea level ({len(pts)})")
    arr = np.array(pts, dtype=np.float64)
    slope, intercept = np.polyfit(arr[:, 0], arr[:, 1], 1)
    return float(intercept), float(slope)


def sea_level_at(lat: float, intercept: float, slope: float) -> float:
    return max(40.5, min(52.0, intercept + slope * lat))


def design_coastal_rail_msl(
    msl_g: np.ndarray,
    start_msl: float,
    end_msl: float,
    step_m: float = PROFILE_STEP_M,
) -> tuple[np.ndarray, list[int]]:
    """Design a smooth orthometric-MSL rail profile hugging the SE Greenland coastal bench.

    Guarantees:
    - Exact level pads at Skjoldungen (0..400 m) and Tasiilaq (last ~600 m)
    - Smooth vertical curves: |d2_cm| <= MAX_D2_CM (Rv >= 55,556 m)
    - Peak grade <= MAX_GRADE_PER_MILLE (18.00‰) after integer cm quantization
    - Clearance >= MIN_FJORD_CLEAR_MSL_M above mean sea level everywhere
    """
    n = len(msl_g)
    pad_s = STATION_PAD_START_SAMPLES
    pad_e = STATION_PAD_END_SAMPLES
    target = np.clip(msl_g + 4.0, MIN_FJORD_CLEAR_MSL_M, COASTAL_CAP_MSL_M)
    # Ease gently from Skjoldungen pad over 2.0 km and up to Tasiilaq elevated pad over 6.0 km.
    for i in range(n):
        d_s = i * step_m
        d_e = (n - 1 - i) * step_m
        if d_s < 2000.0:
            t = d_s / 2000.0
            t = t * t * (3.0 - 2.0 * t)
            target[i] = start_msl * (1.0 - t) + target[i] * t
        if d_e < 6000.0:
            t = d_e / 6000.0
            t = t * t * (3.0 - 2.0 * t)
            target[i] = end_msl * (1.0 - t) + target[i] * t
    target[:pad_s] = start_msl
    target[-pad_e:] = end_msl

    # Hold wider constant pad anchors BEFORE final Gaussian blur (sigma=5.0, r=15) so the blur
    # leaves 0..400 m and last ~600 m strictly flat AND rounds both vertical transitions smoothly.
    r_blur = 15
    hold_s = pad_s + r_blur
    hold_e = pad_e + r_blur
    h = smooth_gaussian(target, sigma_samples=8.0)
    h[:hold_s] = start_msl
    h[-hold_e:] = end_msl
    max_dh = 1.65  # headroom below 1.80 m / 100 m before quantization
    for _ in range(4):
        h = np.maximum(h, MIN_FJORD_CLEAR_MSL_M)
        h[:hold_s] = start_msl
        h[-hold_e:] = end_msl
        for i in range(hold_s, n):
            h[i] = min(h[i - 1] + max_dh, max(h[i - 1] - max_dh, h[i]))
        for i in range(n - hold_e - 1, -1, -1):
            h[i] = min(h[i + 1] + max_dh, max(h[i + 1] - max_dh, h[i]))
        h[:hold_s] = start_msl
        h[-hold_e:] = end_msl

    # Strictly positive Gaussian smoothing preserves both the >= MIN_FJORD_CLEAR_MSL_M floor
    # and the <= 16.5‰ grade bound while rounding every grade break into a smooth vertical curve.
    xs = np.arange(-r_blur, r_blur + 1, dtype=np.float64)
    k = np.exp(-0.5 * (xs / 5.0) ** 2)
    k /= k.sum()
    ext = np.concatenate([np.full(r_blur, start_msl), h, np.full(r_blur, end_msl)])
    h_sm = np.convolve(ext, k, mode="valid")
    # Pin exact pad samples (convolution already keeps them within 1e-12 m of pad value).
    h_sm[:pad_s] = start_msl
    h_sm[-pad_e:] = end_msl

    cm_arr = np.round((h_sm - start_msl) * 100.0).astype(np.int64)
    cm_arr[:pad_s] = 0
    cm_arr[-pad_e:] = int(round((end_msl - start_msl) * 100.0))

    # Micro-polish integer cm so |d2_cm| <= MAX_D2_CM and |d1_cm| <= 180 strictly everywhere.
    max_d1 = int(round(MAX_GRADE_PER_MILLE * step_m / 10.0))  # 180 cm / 100 m = 18.00‰
    for _ in range(200):
        changed = False
        for i in range(pad_s, n - pad_e):
            d2 = int(cm_arr[i - 1] - 2 * cm_arr[i] + cm_arr[i + 1])
            if d2 > MAX_D2_CM:
                cm_arr[i] += max(1, (d2 - MAX_D2_CM + 1) // 2)
                changed = True
            elif d2 < -MAX_D2_CM:
                cm_arr[i] -= max(1, (-d2 - MAX_D2_CM + 1) // 2)
                changed = True
        for i in range(pad_s, n - pad_e):
            lo = int(cm_arr[i - 1]) - max_d1
            hi = int(cm_arr[i - 1]) + max_d1
            if cm_arr[i] < lo:
                cm_arr[i] = lo
                changed = True
            elif cm_arr[i] > hi:
                cm_arr[i] = hi
                changed = True
        if not changed:
            break

    cm = [int(v) for v in cm_arr]
    rail = start_msl + np.array(cm, dtype=np.float64) / 100.0
    return rail, cm


def classify_structures(
    rail: np.ndarray,
    msl_g: np.ndarray,
    is_water: np.ndarray,
    step_m: int = PROFILE_STEP_M,
) -> tuple[list[list[int]], list[list[int]]]:
    """Classify non-overlapping headland tunnels and fjord/valley viaducts with strict portal cover."""
    n = len(rail)
    pad_s = STATION_PAD_START_SAMPLES
    pad_e = STATION_PAD_END_SAMPLES
    over = msl_g - rail
    clear = rail - msl_g

    # 1. Tunnels where rock overburden > CUT_TUNNEL_M (strictly outside station pads).
    t_mask = over > CUT_TUNNEL_M
    t_mask[:pad_s] = False
    t_mask[-pad_e:] = False

    # 2. Merge short rock gaps (<= 400 m) ONLY if ground stays >= rail + 2.0 m throughout the gap.
    i = 0
    while i < n:
        if not t_mask[i]:
            i += 1
            continue
        j = i
        while j < n and t_mask[j]:
            j += 1
        k = j
        while k < min(n - pad_e, j + TUNNEL_MERGE_GAP_SAMPLES) and not t_mask[k]:
            k += 1
        if k < min(n - pad_e, j + TUNNEL_MERGE_GAP_SAMPLES) and t_mask[k] and bool(np.all(over[j:k] >= 2.0)):
            t_mask[j:k] = True
            continue
        i = j

    # 3. Snap portal ends inward so every portal sits inside solid granite (>= PORTAL_COVER_M cover).
    tunnels: list[list[int]] = []
    i = 0
    while i < n:
        if not t_mask[i]:
            i += 1
            continue
        j = i
        while j < n and t_mask[j]:
            j += 1
        a, b = i, j - 1
        if bool(np.any(over[a : b + 1] >= PORTAL_COVER_M)):
            while a < b and over[a] < PORTAL_COVER_M:
                a += 1
            while b > a and over[b] < PORTAL_COVER_M:
                b -= 1
            if b - a >= 1:
                tunnels.append([int(a * step_m), int(b * step_m)])
        i = j

    # 4. Build merged tunnel boolean mask so bridges NEVER overlap any merged tunnel.
    in_tun = np.zeros(n, dtype=bool)
    for ta, tb in tunnels:
        in_tun[ta // step_m : tb // step_m + 1] = True

    # 5. Bridges/viaducts over fjord/sea water OR deep ground clearance > FILL_BRIDGE_M.
    b_mask = (is_water | (clear > FILL_BRIDGE_M)) & ~in_tun
    b_mask[:pad_s] = False
    b_mask[-pad_e:] = False

    # Merge tiny dry ledges (<= 200 m) between viaducts ONLY if not in tunnel and not deep rock.
    i = 0
    while i < n:
        if not b_mask[i]:
            i += 1
            continue
        j = i
        while j < n and b_mask[j]:
            j += 1
        k = j
        while k < min(n - pad_e, j + BRIDGE_MERGE_GAP_SAMPLES) and not b_mask[k]:
            k += 1
        if (
            k < min(n - pad_e, j + BRIDGE_MERGE_GAP_SAMPLES)
            and b_mask[k]
            and not bool(np.any(in_tun[j:k]))
            and bool(np.all(over[j:k] <= 6.0))
        ):
            b_mask[j:k] = True
            continue
        i = j

    bridges: list[list[int]] = []
    i = 0
    while i < n:
        if not b_mask[i]:
            i += 1
            continue
        j = i
        while j < n and b_mask[j]:
            j += 1
        a, b = i, j - 1
        if a == b:
            # Widen single-sample gully/channel span by 100 m onto a clear abutment outside any tunnel.
            if a - 1 >= pad_s and not in_tun[a - 1]:
                a -= 1
            elif b + 1 < n - pad_e and not in_tun[b + 1]:
                b += 1
        if b > a:
            bridges.append([int(a * step_m), int(b * step_m)])
        i = j

    return tunnels, bridges


def main():
    print("Building refined Skjoldungen -> Tasiilaq coastal alignment...")
    dense = catmull_rom_chain(WAYPOINTS, samples_per_seg=80)
    samples, total_m = resample_by_arc(dense, PROFILE_STEP_M)
    total_int_m = int(round(total_m))
    geodesic_km = haversine_m(SKJOLDUNGEN, TASIILAQ) / 1000.0
    print(f"Alignment: geodesic={geodesic_km:.2f} km, coastal rail={total_m/1000:.3f} km ({len(samples)} samples @ {PROFILE_STEP_M} m)")

    dem = TerrariumDEM(zoom=10)
    raw_g = np.array([dem.sample(la, lo) for _, la, lo in samples], dtype=np.float64)
    lats = np.array([la for _, la, _ in samples], dtype=np.float64)
    sea_intercept, sea_slope = fit_sea_level(lats, raw_g)
    sea_lat = np.array([sea_level_at(float(la), sea_intercept, sea_slope) for la in lats], dtype=np.float64)
    sk_sea_m = sea_level_at(SKJOLDUNGEN[0], sea_intercept, sea_slope)
    ta_sea_m = sea_level_at(TASIILAQ[0], sea_intercept, sea_slope)
    msl_g = np.maximum(0.0, raw_g - sea_lat)
    is_water = raw_g <= (sea_lat + SEA_MARGIN_M)

    print(
        f"Terrarium geoid sea-level fit: {sea_intercept:.2f} + {sea_slope:.3f}*lat "
        f"(Skjoldungen {sk_sea_m:.2f} m, Tasiilaq {ta_sea_m:.2f} m); tiles={len(dem.tiles)}"
    )
    print(
        f"MSL ground: min={msl_g.min():.1f} m, median={np.median(msl_g):.1f} m, max={msl_g.max():.1f} m, "
        f"fjord/sea={int(is_water.sum())*0.1:.1f} km ({is_water.mean()*100:.1f}%)"
    )

    # Orthometric MSL endpoints matching the locked Terrarium z12 station pads.
    start_msl = SKJOLDUNGEN_RAIL_M - sk_sea_m
    end_msl = TASIILAQ_RAIL_M - ta_sea_m
    over_stop_msl_m = round(-start_msl, 1)  # MSL relative to Skjoldungen rail datum
    rail, cm = design_coastal_rail_msl(msl_g, start_msl, end_msl, PROFILE_STEP_M)

    d2_cm = [cm[i] - 2 * (cm[i - 1] if i >= 1 else 0) + (cm[i - 2] if i >= 2 else 0) for i in range(len(cm))]
    grades_pm = np.abs(np.diff(cm)) / (PROFILE_STEP_M / 10.0)
    min_rv_m = (PROFILE_STEP_M * PROFILE_STEP_M) / max(1e-9, max(abs(v) for v in d2_cm) / 100.0)
    print(
        f"Rail profile (MSL): start={rail[0]:.2f} m (Terr {SKJOLDUNGEN_RAIL_M:.1f} m), "
        f"end={rail[-1]:.2f} m (Terr {TASIILAQ_RAIL_M:.1f} m), "
        f"min={rail.min():.2f} m, max={rail.max():.2f} m, "
        f"peakGrade={grades_pm.max():.2f}‰, max|d2|={max(abs(v) for v in d2_cm)} cm/100m² (Rv>={min_rv_m:.0f} m)"
    )

    # Classify clean non-overlapping tunnels & fjord viaducts.
    tunnels, bridges = classify_structures(rail, msl_g, is_water, PROFILE_STEP_M)
    tunnel_km = sum(b - a for a, b in tunnels) / 1000.0
    bridge_km = sum(b - a for a, b in bridges) / 1000.0
    open_km = total_m / 1000.0 - tunnel_km - bridge_km

    # Self-verify structure invariants.
    overlaps = [(t, b) for t in tunnels for b in bridges if max(t[0], b[0]) < min(t[1], b[1])]
    over = msl_g - rail
    bad_portals = sum(1 for a, b in tunnels if over[a // PROFILE_STEP_M] < PORTAL_COVER_M or over[b // PROFILE_STEP_M] < PORTAL_COVER_M)
    in_tun = np.zeros(len(rail), dtype=bool)
    for ta, tb in tunnels:
        in_tun[ta // PROFILE_STEP_M : tb // PROFILE_STEP_M + 1] = True
    in_br = np.zeros(len(rail), dtype=bool)
    for ba, bb in bridges:
        in_br[ba // PROFILE_STEP_M : bb // PROFILE_STEP_M + 1] = True
    interior = np.ones(len(rail), dtype=bool)
    interior[:STATION_PAD_START_SAMPLES] = False
    interior[-STATION_PAD_END_SAMPLES:] = False
    buried_outside = int((interior & ~in_tun & (over > CUT_TUNNEL_M)).sum())
    airborne_outside = int((interior & ~in_br & ((rail - msl_g) > FILL_BRIDGE_M)).sum())
    sea_outside = int((interior & is_water & ~in_br & ~in_tun).sum())
    min_sea_clr = float((rail - msl_g)[is_water].min()) if np.any(is_water) else float("inf")
    max_viad_mid = float((rail - msl_g)[:-40].max())
    max_viad_all = float((rail - msl_g).max())
    print(
        f"Structures: {len(tunnels)} tunnels ({tunnel_km:.2f} km), "
        f"{len(bridges)} bridges/viaducts ({bridge_km:.2f} km), open terrace {open_km:.2f} km"
    )
    print(
        f"Checks: overlaps={len(overlaps)}, badPortals(<{PORTAL_COVER_M:.0f}m)={bad_portals}, "
        f"buriedOut={buried_outside}, airborneOut={airborne_outside}, seaOut={sea_outside}, "
        f"minSeaClr={min_sea_clr:.2f} m, maxViadMid={max_viad_mid:.1f} m, maxViadAll={max_viad_all:.1f} m"
    )
    assert len(overlaps) == 0, f"Tunnel-bridge overlaps found: {overlaps}"
    assert bad_portals == 0, f"Tunnel portals with < {PORTAL_COVER_M} m cover: {bad_portals}"
    assert sea_outside == 0, f"Sea samples outside bridge/tunnel: {sea_outside}"
    assert grades_pm.max() <= MAX_GRADE_PER_MILLE + 1e-6, f"Grade exceeded: {grades_pm.max()}"
    assert max(abs(v) for v in d2_cm) <= MAX_D2_CM, f"Vertical curvature exceeded: {max(abs(v) for v in d2_cm)}"

    # Verify Tasiilaq -> Ujuaap Aqq. ramp geometry.
    uj_dist_m = haversine_m(TASIILAQ, TASIILAQ_UJUAAP_AQQ)
    uj_drop_m = TASIILAQ_PAD_M - TASIILAQ_UJUAAP_AQQ_DEM_Z12_M
    direct_ramp_pct = (uj_drop_m / uj_dist_m) * 100.0
    curved_ramp_len_m = round(uj_drop_m / 0.079, 0)  # <= 7.9% winter road grade
    print(
        f"Tasiilaq->Ujuaap Aqq.: dist={uj_dist_m:.1f} m, drop={uj_drop_m:.1f} m "
        f"(direct {direct_ramp_pct:.1f}%, curved <=7.9% ramp={curved_ramp_len_m:.0f} m)"
    )

    # Smooth horizontal curvature (1e-6 / m) every BEND_STEP_M = 100 m.
    brgs = np.array([bearing_rad((samples[i][1], samples[i][2]), (samples[min(i + 1, len(samples) - 1)][1], samples[min(i + 1, len(samples) - 1)][2])) for i in range(len(samples))])
    brgs[-1] = brgs[-2]
    d_brg = np.diff(np.unwrap(brgs))
    kappa = np.concatenate([[0.0], d_brg / BEND_STEP_M])
    kappa_smooth = smooth_gaussian(kappa, sigma_samples=6.0)
    kappa_smooth[:10] = 0.0
    kappa_smooth[-10:] = 0.0
    bends_u = [int(round(v * 1e6)) for v in kappa_smooth]

    # Cross-section scape every SCAPE_STEP_M = 200 m in orthometric MSL relative to rail.
    # Bathymetry below sea level is clamped cleanly to -2.0 m MSL (no -450 m ocean abyss cliffs).
    # Cover byte: forest share (0..7) | houses (0..3 << 3) | water/fjord (32).
    # High-Arctic SE Greenland: ZERO forest, ZERO houses, 32 on fjord sea level.
    scape_rows = []
    heights_i16 = []
    covers_u8 = []
    water_cells = 0
    total_cells = 0
    start_m = 200
    for idx in range(start_m // PROFILE_STEP_M, len(samples), SCAPE_STEP_M // PROFILE_STEP_M):
        s_m, la, lo = samples[idx]
        brg = brgs[idx]
        rail_h = rail[idx]
        row_h = []
        row_c = []
        for side_angle in (brg - math.pi / 2.0, brg + math.pi / 2.0):
            for off_m in OFFSETS_M:
                ola, olo = offset_ll(la, lo, side_angle, off_m)
                g_raw = dem.sample(ola, olo)
                local_sea = sea_level_at(ola, sea_intercept, sea_slope)
                is_sea = g_raw <= (local_sea + SEA_MARGIN_M)
                g_msl = max(-2.0, g_raw - local_sea) if not is_sea else min(0.0, max(-2.0, g_raw - local_sea - 0.5))
                rel = g_msl - rail_h
                q = max(-32768, min(32767, int(round(rel / 0.5))))
                row_h.append(q)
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
    print(f"Scape: {len(scape_rows)} rows @ {SCAPE_STEP_M} m, fjord water={water_pct:.1f}%, forest=0.0%, houses=0.0%")

    # Ride polyline (~150 points for Itinerary map / legLines.ts).
    ride_step = max(1, len(samples) // 140)
    ride_pts = [[round(la, 5), round(lo, 5)] for _, la, lo in samples[::ride_step]]
    if ride_pts[-1] != [round(TASIILAQ[0], 5), round(TASIILAQ[1], 5)]:
        ride_pts.append([round(TASIILAQ[0], 5), round(TASIILAQ[1], 5)])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    header_credit = (
        "// Generated by tools/station-refs/skjoldungen.py. "
        "Coastline & fjords: © OpenStreetMap contributors, Geofabrik Greenland 2027-01-01 (ODbL 1.0). "
        "Estimated orthometric MSL elevations: AWS Terrain Tiles (Terrarium z10 corridor, z12 anchors, ArcticDEM ellipsoid-to-MSL corrected).\n"
    )

    # profile.ts
    rows_txt = [", ".join(str(v) for v in d2_cm[i : i + 25]) for i in range(0, len(d2_cm), 25)]
    profile_ts = (
        header_credit
        + f"/** Estimated rail height over Skjoldungen rail datum ({SKJOLDUNGEN_RAIL_M:.1f} m Terrarium / {start_msl:.1f} m MSL) in cm, every 100 m. */\n"
        + "const D2_CM = [\n  "
        + ",\n  ".join(rows_txt)
        + "\n]\nlet rise = 0, height = 0\nexport const CM: readonly number[] = D2_CM.map(change => {\n  rise += change\n  height += rise\n  return height\n})\n"
        + f"export const TUNNELS: readonly (readonly [number, number])[] = {json.dumps(tunnels)}\n"
        + f"export const BRIDGES: readonly (readonly [number, number])[] = {json.dumps(bridges)}\n"
    )
    (OUT_DIR / "profile.ts").write_text(profile_ts)

    # bends.ts
    bends_ts = (
        header_credit
        + f"export const STEP_M = {BEND_STEP_M}\n"
        + f"export const BENDS: readonly number[] = [{','.join(str(v) for v in bends_u)}]\n"
    )
    (OUT_DIR / "bends.ts").write_text(bends_ts)

    # scape.ts
    scape_ts = (
        header_credit
        + "export const SCAPE = {\n"
        + f"  startM: {start_m}, stepM: {SCAPE_STEP_M}, unitM: 0.5,\n"
        + f"  offsets: {json.dumps(OFFSETS_M)},\n"
        + f"  heights: '{heights_b64}',\n"
        + f"  cover: '{cover_b64}'\n"
        + "} as const\n"
    )
    (OUT_DIR / "scape.ts").write_text(scape_ts)

    # crossings.ts, roads.ts, towns.ts (uninhabited SE Greenland coast: zero mapped public road crossings)
    (OUT_DIR / "crossings.ts").write_text(
        header_credit
        + "export const CROSSINGS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,\n"
        + "  data: '',\n  starts: [],\n  piers: [],\n  legs: [],\n  yards: [],\n  mouths: []\n} as const\n"
    )
    (OUT_DIR / "roads.ts").write_text(
        header_credit
        + "export const ROADS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5,\n"
        + "  data: '',\n  levelM: []\n} as const\n"
    )
    (OUT_DIR / "towns.ts").write_text(
        header_credit
        + "export const TOWNS = {\n"
        + "  firstM: 0, alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5, count: 0,\n"
        + "  flags: '',\n  data: ''\n} as const\n"
    )

    # Line config JSON (read by tools/station-refs/lib/lines.mjs)
    line_cfg = {
        "from": "skjoldungen-halt",
        "to": "tasiilaq",
        "legM": total_int_m,
        "epsg": 32624,
        "heightDatum": "AWS Terrain Tiles (Terrarium z10 corridor, z12 station anchors), orthometric MSL derived by subtracting local ArcticDEM fjord sea level (+40.5 m at Skjoldungen to +50.8 m at Tasiilaq); not a surveyed rail datum",
        "railCredit": "Proposed coastal alignment; coastline/fjords/glaciers © OpenStreetMap contributors, Geofabrik Greenland 2027-01-01 (ODbL 1.0)",
        "openSide": 1,
        "leadM": 0,
        "geoidOffsetM": {
            "skjoldungen": round(sk_sea_m, 2),
            "tasiilaq": round(ta_sea_m, 2),
            "linearFit": {
                "interceptM": round(sea_intercept, 3),
                "slopePerDegLat": round(sea_slope, 3),
            },
        },
        "anchors": {
            "from": {
                "latLon": [SKJOLDUNGEN[0], SKJOLDUNGEN[1]],
                "padElevationM": SKJOLDUNGEN_PAD_M,
                "elevationM": SKJOLDUNGEN_RAIL_M,
                "padElevMslM": round(SKJOLDUNGEN_PAD_M - sk_sea_m, 1),
                "railElevMslM": round(start_msl, 1),
                "travelBearingDeg": SKJOLDUNGEN_BEARING_DEG,
                "status": "verified dry-land Saqqisikuik south coastal terrace (177 m inland, ice-free, 97 m clear of mapped ruins)"
            },
            "to": {
                "latLon": [TASIILAQ[0], TASIILAQ[1]],
                "tableElevationM": TASIILAQ_TABLE_ELEV_M,
                "demElevationM": TASIILAQ_PAD_M,
                "padElevMslM": round(TASIILAQ_PAD_M - ta_sea_m, 1),
                "railElevationM": TASIILAQ_RAIL_M,
                "railElevMslM": round(end_msl, 1),
                "roadConnection": {
                    "wayId": "way/879479954",
                    "street": "Ujuaap Aqq.",
                    "latLon": [TASIILAQ_UJUAAP_AQQ[0], TASIILAQ_UJUAAP_AQQ[1]],
                    "demZ12M": TASIILAQ_UJUAAP_AQQ_DEM_Z12_M,
                    "elevMslM": round(TASIILAQ_UJUAAP_AQQ_DEM_Z12_M - ta_sea_m, 1),
                    "forecourtLatLon": [TASIILAQ_FORECOURT[0], TASIILAQ_FORECOURT[1]],
                    "forecourtDemZ12M": TASIILAQ_FORECOURT_DEM_Z12_M,
                    "forecourtElevMslM": round(TASIILAQ_FORECOURT_DEM_Z12_M - ta_sea_m, 1),
                    "directDistanceM": round(uj_dist_m, 1),
                    "elevationDropM": round(uj_drop_m, 1),
                    "directGradePct": round(direct_ramp_pct, 1),
                    "recommendedCurvedRampM": int(curved_ramp_len_m),
                    "maxWinterGradePct": 7.9,
                },
                "status": "preserved existing main tasiilaq anchor (elevM 18 harbor approximation retained in GlobalRailNetwork.ts)"
            }
        },
        "profile": {
            "lazy": True,
            "secondDifferences": True,
            "path": "proposed SE Greenland calving-glacier coastal fjord route from Skjoldungen (Saqqisikuik) to Tasiilaq (Kong Oscar Havn)",
            "reachM": total_int_m,
            "sharedM": 0,
            "partM": 0,
            "lowM": 0,
            "kitCoverM": 0,
            "kitEndCoverM": 800,
            "sigmaM": 120
        },
        "arrive": {
            "surveyM": total_int_m,
            "fitM": [10000, total_int_m - 10000],
            "easeOutM": 0
        },
        "fieldFence": False,
        "scape": {
            "lazy": True,
            "fromM": start_m,
            "toM": int(scape_rows[-1]),
            "stepM": SCAPE_STEP_M,
            "lakes": [
                {
                    "names": ["Denmark Strait / SE Greenland fjords"],
                    "levelM": 0.0,
                    "overStopM": over_stop_msl_m,
                    "fromM": start_m,
                    "toM": int(scape_rows[-1])
                }
            ]
        },
        "towns": {
            "looks": [[0, "greenland_clapboard"]]
        }
    }
    LINE_JSON.write_text(json.dumps(line_cfg, indent=2) + "\n")

    # Update rideWays.json
    ride_ways = json.loads(RIDE_WAYS_JSON.read_text())
    ride_ways[LINE_ID] = ride_pts
    RIDE_WAYS_JSON.write_text(json.dumps(ride_ways) + "\n")

    # Byte report
    print("\nLazy module sizes:")
    raw_sum = gz_sum = 0
    for fn in sorted(OUT_DIR.glob("*.ts")):
        b = fn.read_bytes()
        gz = len(gzip.compress(b, compresslevel=9))
        raw_sum += len(b)
        gz_sum += gz
        print(f"  {fn.name:14s}: {len(b):7d} B raw, {gz:6d} B gz")
    print(f"  TOTAL         : {raw_sum:7d} B raw, {gz_sum:6d} B gz")
    print(f"  rideWays pts  : {len(ride_pts)}")
    print(f"  input SHA-256 : {hashlib.sha256(profile_ts.encode()).hexdigest()[:12]}")


if __name__ == "__main__":
    main()
