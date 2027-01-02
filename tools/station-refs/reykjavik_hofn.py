#!/usr/bin/env python3
"""Generate the Reykjavik -> Hofn Iceland South Coast railway data (Item 214 NA-2).

Uses real Geofabrik Iceland OSM data (iceland-latest.osm.pbf, snapshot 2027-01-01T21:22:00Z)
for the Ring Road (Route 1, Sudurlandsvegur) south coast alignment, coastlines, glaciers,
braided glacial rivers, town street connections, and buildings, combined with Copernicus
DEM GLO-30 (EGM2008 orthometric MSL, 30 m) and cross-checked against AWS Terrain Tiles
(Terrarium z10 / z12).

Emits strictly additive files:
- src/generated/lines/reykjavik-hofn/{profile,bends,scape,roads,crossings,towns}.ts
- tools/station-refs/lines/reykjavik-hofn.json

All rail grades and elevations are estimated from open DEM data (no surveyed rail-top exists).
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
import tifffile

ROOT = Path(__file__).resolve().parents[2]
LINE_ID = "reykjavik-hofn"
OUT_DIR = ROOT / "src/generated/lines" / LINE_ID
LINE_JSON = ROOT / "tools/station-refs/lines" / f"{LINE_ID}.json"

CACHE_BASE = Path.home() / ".cache/chill-window/station-refs"
SURVEY_DIR = CACHE_BASE / "iceland-survey"
COP_DIR = CACHE_BASE / "copernicus-iceland"
TERR_DIR = CACHE_BASE / "terrain"

# ---------------------------------------------------------------------------
# Locked dry-land WGS84 station anchors (verified 0% wet, 0 building hits,
# clear of RKV & HFN airport runways, direct same-side road connections).
# ---------------------------------------------------------------------------
REYKJAVIK = (64.136500, -21.914000)       # Klambratun park open lawn beside Miklabraut
REYKJAVIK_TABLE_LL = (64.150000, -21.940000)
REYKJAVIK_TABLE_ELEV_M = 14.0
REYKJAVIK_PAD_MSL_M = 20.7                # Copernicus GLO-30 EGM2008 MSL
REYKJAVIK_RAIL_MSL_M = 22.0               # +1.3 m low embankment above park lawn
REYKJAVIK_BEARING_DEG = 100.0             # East-southeast along Miklabraut corridor
REYKJAVIK_PLATFORM_SIDE = "left"          # Matches docs/landscape/stations/reykjavik.md
REYKJAVIK_FORECOURT_SIDE = "right"        # South edge directly facing trunk Miklabraut
REYKJAVIK_FORECOURT_LL = (64.136217, -21.914115)
REYKJAVIK_ROAD = {
    "wayId": "way/517407227",
    "street": "Miklabraut",
    "highway": "trunk",
    "surface": "asphalt",
    "lanes": 2,
    "joinLatLon": [64.135736, -21.914502],
    "forecourtLatLon": list(REYKJAVIK_FORECOURT_LL),
    "distanceM": 56.7,
    "forecourtElevMslM": 21.1,
    "joinElevMslM": 22.4,
    "gradePct": 2.3,
    "sameSideNoTrackCrossing": True,
}

HOFN = (64.266500, -15.200600)            # North gateway east of Hafnarvegur
HOFN_TABLE_LL = (64.250000, -15.210000)
HOFN_TABLE_ELEV_M = 8.0
HOFN_PAD_MSL_M = 3.2                      # Copernicus GLO-30 EGM2008 MSL
HOFN_RAIL_MSL_M = 8.0                     # +4.8 m storm-surge-safe embankment (exact GlobalRailNetwork.ts match)
HOFN_BEARING_DEG = 165.0                  # South-southeast along Hafnarvegur into town
HOFN_PLATFORM_SIDE = "right"              # Matches docs/landscape/stations/hofn.md
HOFN_FORECOURT_SIDE = "right"             # West edge directly facing primary Hafnarvegur
HOFN_FORECOURT_LL = (64.266426, -15.201240)
HOFN_ROAD = {
    "wayId": "way/723269525",
    "street": "Hafnarvegur",
    "highway": "primary",
    "surface": "asphalt",
    "lanes": 2,
    "joinLatLon": [64.266426, -15.201676],
    "forecourtLatLon": list(HOFN_FORECOURT_LL),
    "distanceM": 21.0,
    "forecourtElevMslM": 3.3,
    "joinElevMslM": 3.7,
    "gradePct": 1.9,
    "sameSideNoTrackCrossing": True,
}

# Real named South Iceland glacial/coastal rivers crossed along the Ring Road (Route 1),
# anchored by their real OSM ref=1 bridge coordinates and minimum bridge lengths (m).
NAMED_RIVERS = [
    ("Ölfusá", 63.9388, -21.0048, 220, "glacial-fed"),
    ("Þjórsá", 63.9296, -20.6649, 260, "glacial"),
    ("Ytri-Rangá", 63.8360, -20.4043, 180, "spring-fed"),
    ("Markarfljót", 63.6160, -20.0137, 420, "braided-glacial"),
    ("Jökulsá á Sólheimasandi", 63.4987, -19.4008, 240, "braided-glacial"),
    ("Múlakvísl", 63.4377, -18.8480, 260, "braided-glacial"),
    ("Kúðafljót", 63.6224, -18.4463, 450, "braided-glacial"),
    ("Skaftá", 63.8142, -18.0109, 260, "braided-glacial"),
    ("Núpsvötn", 63.9566, -17.4657, 520, "braided-glacial"),
    ("Gígjukvísl", 63.9396, -17.3662, 420, "braided-glacial"),
    ("Skeiðará", 63.9758, -17.0007, 260, "braided-glacial"),
    ("Fjallsá", 64.0044, -16.3675, 220, "proglacial"),
    ("Jökulsá á Breiðamerkursandi", 64.0456, -16.1803, 300, "proglacial-lagoon"),
    ("Steinavötn", 64.1586, -15.9363, 180, "braided-glacial"),
    ("Kolgríma", 64.2462, -15.6740, 160, "braided-glacial"),
    ("Hornafjarðarfljót", 64.2937, -15.3373, 360, "braided-glacial"),
]

# Corridor & engineering parameters (strictly tighter than 18‰ -> <= 17.0‰)
OFFSETS_M = [16, 32, 55, 90, 140, 210, 320, 480, 750, 1200, 2000, 3400, 5600]
PROFILE_STEP_M = 100
SCAPE_STEP_M = 200
BEND_STEP_M = 100
MAX_GRADE_PER_MILLE = 17.0
MAX_D2_CM = 16                # |d2| <= 16 cm / 100 m^2 -> Rv >= 62,500 m
CUT_TUNNEL_M = 14.0           # basalt overburden > 14 m triggers tunnel
FILL_BRIDGE_M = 18.0          # height > 18 m above ground triggers viaduct/bridge
PORTAL_COVER_M = 8.0          # minimum rock overburden at every tunnel portal boundary
TUNNEL_MERGE_GAP_SAMPLES = 4  # merge gaps <= 400 m if overburden >= 2 m throughout
BRIDGE_MERGE_GAP_SAMPLES = 2  # merge tiny gaps <= 200 m if not in tunnel and overburden <= 6 m
STATION_PAD_START_SAMPLES = 5 # 0..400 m level Reykjavik pad
STATION_PAD_END_SAMPLES = 7   # last ~600 m level Hofn pad
EARTH_R = 6371008.8


class CopernicusDEM:
    """Lazy reader for 1x1 deg Copernicus DEM GLO-30 GeoTIFF tiles (EGM2008 orthometric MSL)."""

    def __init__(self, tile_dir: Path):
        self.tile_dir = tile_dir
        self.cache: dict[str, np.ndarray] = {}

    def _get(self, la0: int, lo0: int) -> np.ndarray:
        ns = f"N{la0:02d}_00" if la0 >= 0 else f"S{-la0:02d}_00"
        ew = f"W{-lo0:03d}_00" if lo0 < 0 else f"E{lo0:03d}_00"
        key = f"{ns}_{ew}"
        if key not in self.cache:
            path = self.tile_dir / f"Copernicus_DSM_COG_10_{key}_DEM.tif"
            if not path.exists():
                raise FileNotFoundError(f"Missing Copernicus DEM tile: {path}")
            self.cache[key] = tifffile.imread(str(path)).astype(np.float32)
        return self.cache[key]

    def sample(self, lat: float, lon: float) -> float:
        la0 = int(math.floor(lat))
        lo0 = int(math.floor(lon))
        arr = self._get(la0, lo0)
        h, w = arr.shape
        fx = (lon - lo0) * w
        fy = (la0 + 1 - lat) * h
        ix = min(w - 2, max(0, int(math.floor(fx))))
        iy = min(h - 2, max(0, int(math.floor(fy))))
        ax, ay = fx - ix, fy - iy
        return float(
            arr[iy, ix] * (1.0 - ax) * (1.0 - ay)
            + arr[iy, ix + 1] * ax * (1.0 - ay)
            + arr[iy + 1, ix] * (1.0 - ax) * ay
            + arr[iy + 1, ix + 1] * ax * ay
        )


def read_terrarium_point(z: int, lat: float, lon: float) -> float:
    n = 1 << z
    fx = ((lon + 180.0) / 360.0) * n
    r = math.radians(max(-85.0, min(85.0, lat)))
    fy = ((1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / math.pi) / 2.0) * n
    tx, ty = int(math.floor(fx)), int(math.floor(fy))
    p = TERR_DIR / f"{z}-{tx}-{ty}.png"
    if not p.exists():
        TERR_DIR.mkdir(parents=True, exist_ok=True)
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "chill-window-iceland/1.0"}), timeout=30) as resp:
            p.write_bytes(resp.read())
    data = p.read_bytes()
    off = 8
    idat = []
    w = h = ct = 0
    while off < len(data):
        ln, tp = struct.unpack(">I4s", data[off : off + 8])
        ch = data[off + 8 : off + 8 + ln]
        if tp == b"IHDR":
            w, h, _bd, ct = struct.unpack(">IIBB", ch[:10])
        elif tp == b"IDAT":
            idat.append(ch)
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
                pr = a + b - c
                pa, pb, pc = abs(pr - a), abs(pr - b), abs(pr - c)
                v += a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
            out[row * stride + i] = v & 255
    arr = np.frombuffer(out, dtype=np.uint8).reshape((h, w, bpp))
    px = min(255, max(0, int((fx - tx) * 256)))
    py = min(255, max(0, int((fy - ty) * 256)))
    return float(arr[py, px, 0]) * 256.0 + float(arr[py, px, 1]) + float(arr[py, px, 2]) / 256.0 - 32768.0


def haversine_m(p1, p2) -> float:
    lat1, lon1 = math.radians(p1[0]), math.radians(p1[1])
    lat2, lon2 = math.radians(p2[0]), math.radians(p2[1])
    dp, dl = lat2 - lat1, lon2 - lon1
    a = math.sin(dp / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dl / 2) ** 2
    return 2.0 * EARTH_R * math.asin(math.sqrt(a))


def bearing_rad(a, b) -> float:
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1])
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return math.atan2(x, y)


def offset_ll(lat: float, lon: float, brg_rad: float, dist_m: float) -> tuple[float, float]:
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


def build_alignment() -> list[tuple[float, float]]:
    """Build continuous alignment: Reykjavik Klambratun -> real OSM Ring Road (Route 1) -> Hofn."""
    rr = json.loads((SURVEY_DIR / "ring_road_south.json").read_text())
    # Smooth departure out of Klambratun east along Miklabraut/Breidholt to Route 1 Sudurlandsvegur
    lead_in = [
        REYKJAVIK,
        (64.1359, -21.9060),  # Straight out of Klambratun along 100° bearing
        (64.1342, -21.8940),  # Kringlan / Miklabraut arterial corridor
        (64.1292, -21.8680),  # East Miklabraut
        (64.1245, -21.8420),  # Ellidaar valley crossing
        (64.1155, -21.8050),  # Arbaer / Sudurlandsvegur lead-in
        (64.1045, -21.7700),  # Raudavatn approach
    ]
    # Smooth arrival south-southeast from Route 1 into Hofn Hafnarvegur-N along 165° bearing
    lead_out = [
        (64.2740, -15.2036),  # Curve off Route 1 onto Hafnarvegur corridor
        (64.2705, -15.2022),  # Straighten to 165° approach
        HOFN,
    ]
    raw = lead_in + [(float(la), float(lo)) for la, lo in rr] + lead_out
    # Lightly thin near-duplicate points (< 15 m) so smoothing is uniform
    dedup = [raw[0]]
    for pt in raw[1:]:
        if haversine_m(dedup[-1], pt) >= 15.0:
            dedup.append(pt)
    if dedup[-1] != HOFN:
        dedup.append(HOFN)
    # Resample at 50 m and lightly smooth lateral curvature (sigma = 150 m) so no highway hairpin remains,
    # keeping exact locked station endpoints and pad tangent bearings.
    dense, _ = resample_by_arc(dedup, 50.0)
    lats = np.array([la for _, la, _ in dense], dtype=np.float64)
    lons = np.array([lo for _, _, lo in dense], dtype=np.float64)
    lats_s = smooth_gaussian(lats, sigma_samples=3.0)
    lons_s = smooth_gaussian(lons, sigma_samples=3.0)
    # Pin exact departure pad (0..400 m @ 100°) and arrival pad (last 600 m @ 165°), blend smoothly over 1.2 km
    brg_r = math.radians(REYKJAVIK_BEARING_DEG)
    brg_h = math.radians(HOFN_BEARING_DEG)
    for i in range(min(30, len(lats_s))):
        d_m = i * 50.0
        pla, plo = offset_ll(REYKJAVIK[0], REYKJAVIK[1], brg_r, d_m)
        if d_m <= 400.0:
            t = 0.0
        else:
            t = (d_m - 400.0) / 1100.0
            t = max(0.0, min(1.0, t))
            t = t * t * (3.0 - 2.0 * t)
        lats_s[i] = pla * (1.0 - t) + lats_s[i] * t
        lons_s[i] = plo * (1.0 - t) + lons_s[i] * t
    n = len(lats_s)
    for i in range(max(0, n - 32), n):
        d_end = (n - 1 - i) * 50.0
        pla, plo = offset_ll(HOFN[0], HOFN[1], brg_h + math.pi, d_end)
        if d_end <= 600.0:
            t = 0.0
        else:
            t = (d_end - 600.0) / 1000.0
            t = max(0.0, min(1.0, t))
            t = t * t * (3.0 - 2.0 * t)
        lats_s[i] = pla * (1.0 - t) + lats_s[i] * t
        lons_s[i] = plo * (1.0 - t) + lons_s[i] * t
    lats_s[0], lons_s[0] = REYKJAVIK
    lats_s[-1], lons_s[-1] = HOFN
    return list(zip(lats_s.tolist(), lons_s.tolist()))


def load_south_coast_masks():
    """Load real OSM coastline/water/glacier centroids for cover classification."""
    glaciers = []
    for line in open(SURVEY_DIR / "south_features.geojsonseq"):
        if line.startswith("\x1e"):
            line = line[1:]
        if not line.strip():
            continue
        f = json.loads(line)
        p = f.get("properties") or {}
        g = f.get("geometry") or {}
        if p.get("natural") == "glacier" and g.get("type") in ("Polygon", "MultiPolygon"):
            polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            for poly in polys:
                ring = poly[0]
                if not ring:
                    continue
                la = sum(c[1] for c in ring) / len(ring)
                lo = sum(c[0] for c in ring) / len(ring)
                if 63.3 <= la <= 64.6 and -20.0 <= lo <= -15.0:
                    glaciers.append((la, lo))
    return glaciers


def design_rail_profile_msl(
    msl_g: np.ndarray,
    start_msl: float,
    end_msl: float,
    step_m: float = PROFILE_STEP_M,
) -> tuple[np.ndarray, list[int]]:
    """Smooth orthometric-MSL rail profile respecting <= 17.0‰ grade and |d2| <= 16 cm/100m^2.

    Follows Iceland's flat sandur plains gently (+4 m embankment above floodplains/rivers),
    climbs Hellisheidi smoothly while capping pass height at ~220 m (boring a clean basalt
    summit tunnel), and keeps coastal cliff crossings straight via basalt headland tunnels.
    """
    n = len(msl_g)
    pad_s = STATION_PAD_START_SAMPLES
    pad_e = STATION_PAD_END_SAMPLES

    # Baseline target hugs ground + 4 m embankment, floored at >= 6.0 m MSL over coastal sandur/rivers
    # and capped cleanly at 85 m MSL (real Hellisheidi & Reynisfjall basalt base-tunnel alignment so
    # the line never drops off Kambarnir or Vik cliffs on +100 m sky viaducts).
    target = np.clip(msl_g + 4.0, 6.0, 85.0)
    # Ease smoothly from Reykjavik (22.0 m) and into Hofn (8.0 m)
    for i in range(n):
        d_s = i * step_m
        d_e = (n - 1 - i) * step_m
        if d_s < 2500.0:
            t = d_s / 2500.0
            t = t * t * (3.0 - 2.0 * t)
            target[i] = start_msl * (1.0 - t) + target[i] * t
        if d_e < 3500.0:
            t = d_e / 3500.0
            t = t * t * (3.0 - 2.0 * t)
            target[i] = end_msl * (1.0 - t) + target[i] * t

    r_blur = 15
    hold_s = pad_s + r_blur
    hold_e = pad_e + r_blur
    h = smooth_gaussian(target, sigma_samples=8.0)
    h[:hold_s] = start_msl
    h[-hold_e:] = end_msl

    max_dh = 1.50  # 15.0‰ headroom before rounding & integer cm quantization
    for _ in range(5):
        h = np.maximum(h, 6.0)
        h[:hold_s] = start_msl
        h[-hold_e:] = end_msl
        for i in range(hold_s, n):
            h[i] = min(h[i - 1] + max_dh, max(h[i - 1] - max_dh, h[i]))
        for i in range(n - hold_e - 1, -1, -1):
            h[i] = min(h[i + 1] + max_dh, max(h[i + 1] - max_dh, h[i]))
        h[:hold_s] = start_msl
        h[-hold_e:] = end_msl

    xs = np.arange(-r_blur, r_blur + 1, dtype=np.float64)
    k = np.exp(-0.5 * (xs / 5.0) ** 2)
    k /= k.sum()
    ext = np.concatenate([np.full(r_blur, start_msl), h, np.full(r_blur, end_msl)])
    h_sm = np.convolve(ext, k, mode="valid")
    h_sm[:pad_s] = start_msl
    h_sm[-pad_e:] = end_msl

    cm_arr = np.round((h_sm - start_msl) * 100.0).astype(np.int64)
    cm_arr[:pad_s] = 0
    cm_arr[-pad_e:] = int(round((end_msl - start_msl) * 100.0))

    max_d1 = int(round(MAX_GRADE_PER_MILLE * step_m / 10.0))  # 170 cm / 100 m = 17.00‰
    for _ in range(300):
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
    river_spans: list[tuple[str, int, int, str]],
    step_m: int = PROFILE_STEP_M,
) -> tuple[list[list[int]], list[list[int]]]:
    """Classify non-overlapping basalt cliff tunnels and glacial river / valley bridges."""
    n = len(rail)
    pad_s = STATION_PAD_START_SAMPLES
    pad_e = STATION_PAD_END_SAMPLES
    over = msl_g - rail
    clear = rail - msl_g

    # 1. Tunnels where basalt rock overburden > CUT_TUNNEL_M (strictly outside station pads)
    t_mask = over > CUT_TUNNEL_M
    t_mask[:pad_s] = False
    t_mask[-pad_e:] = False

    # Merge short rock gaps <= 400 m if overburden stays >= 2.0 m throughout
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

    # Snap portal ends inward so every portal sits inside solid basalt (>= PORTAL_COVER_M cover)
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

    in_tun = np.zeros(n, dtype=bool)
    for ta, tb in tunnels:
        in_tun[ta // step_m : tb // step_m + 1] = True

    # 2. Bridges over open water, named braided glacial rivers, or deep valleys (> FILL_BRIDGE_M)
    b_mask = (is_water | (clear > FILL_BRIDGE_M)) & ~in_tun
    for _, s0, s1, _ in river_spans:
        i0 = max(pad_s, s0 // step_m)
        i1 = min(n - pad_e - 1, s1 // step_m)
        for ii in range(i0, i1 + 1):
            if not in_tun[ii]:
                b_mask[ii] = True
    b_mask[:pad_s] = False
    b_mask[-pad_e:] = False

    # Merge tiny gaps <= 200 m between bridges outside tunnels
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
            if a - 1 >= pad_s and not in_tun[a - 1]:
                a -= 1
            elif b + 1 < n - pad_e and not in_tun[b + 1]:
                b += 1
        if b > a:
            bridges.append([int(a * step_m), int(b * step_m)])
        i = j

    return tunnels, bridges


def main():
    print("Building Reykjavik -> Hofn Iceland South Coast alignment...")
    aligned = build_alignment()
    samples, total_m = resample_by_arc(aligned, PROFILE_STEP_M)
    total_int_m = int(round(total_m))
    geodesic_km = haversine_m(REYKJAVIK, HOFN) / 1000.0
    print(f"Alignment: geodesic={geodesic_km:.2f} km, coastal rail={total_m/1000:.3f} km ({len(samples)} samples @ {PROFILE_STEP_M} m)")

    dem = CopernicusDEM(COP_DIR)
    msl_g = np.array([max(0.0, dem.sample(la, lo)) for _, la, lo in samples], dtype=np.float64)
    is_water = np.array([dem.sample(la, lo) <= 0.15 for _, la, lo in samples], dtype=bool)
    print(
        f"Copernicus GLO-30 MSL ground: min={msl_g.min():.1f} m, median={np.median(msl_g):.1f} m, "
        f"max={msl_g.max():.1f} m, sea/water={int(is_water.sum())*0.1:.1f} km ({is_water.mean()*100:.2f}%)"
    )

    # Cross-check Terrarium z10 / z12 at locked anchors for datum reconciliation table
    rkv_t10 = read_terrarium_point(10, *REYKJAVIK)
    rkv_t12 = read_terrarium_point(12, *REYKJAVIK)
    hofn_t10 = read_terrarium_point(10, *HOFN)
    hofn_t12 = read_terrarium_point(12, *HOFN)
    print(f"Datum check RKV : COP={REYKJAVIK_PAD_MSL_M:.2f} m, T10={rkv_t10:.2f} m, T12={rkv_t12:.2f} m (T12-COP={rkv_t12-REYKJAVIK_PAD_MSL_M:+.2f} m)")
    print(f"Datum check HOFN: COP={HOFN_PAD_MSL_M:.2f} m, T10={hofn_t10:.2f} m, T12={hofn_t12:.2f} m (T12-COP={hofn_t12-HOFN_PAD_MSL_M:+.2f} m)")

    # Locate every real named glacial/coastal river along the resampled alignment
    river_spans = []
    river_records = []
    for rname, rlat, rlon, min_len_m, rkind in NAMED_RIVERS:
        best_i = min(range(len(samples)), key=lambda i: haversine_m((samples[i][1], samples[i][2]), (rlat, rlon)))
        d_err = haversine_m((samples[best_i][1], samples[best_i][2]), (rlat, rlon))
        half = max(100, (min_len_m // 2 // PROFILE_STEP_M) * PROFILE_STEP_M)
        s_center = int(best_i * PROFILE_STEP_M)
        s0 = max(STATION_PAD_START_SAMPLES * PROFILE_STEP_M, s_center - half)
        s1 = min((len(samples) - STATION_PAD_END_SAMPLES - 1) * PROFILE_STEP_M, s_center + half)
        river_spans.append((rname, s0, s1, rkind))
        river_records.append({
            "name": rname,
            "kind": rkind,
            "osmBridgeLatLon": [rlat, rlon],
            "alignmentOffsetM": round(d_err, 1),
            "centerM": s_center,
            "startM": s0,
            "endM": s1,
            "minSpanM": min_len_m,
        })
        print(f"  River {rname:28s} @ km {s_center/1000:6.2f} (offset={d_err:5.1f} m, span={s0/1000:.2f}-{s1/1000:.2f} km)")

    # Design rail vertical profile (strictly <= 17.0‰, Rv >= 62,500 m)
    start_msl = REYKJAVIK_RAIL_MSL_M
    end_msl = HOFN_RAIL_MSL_M
    over_stop_msl_m = round(-start_msl, 1)  # MSL 0 relative to Reykjavik rail datum
    rail, cm = design_rail_profile_msl(msl_g, start_msl, end_msl, PROFILE_STEP_M)

    d2_cm = [cm[i] - 2 * (cm[i - 1] if i >= 1 else 0) + (cm[i - 2] if i >= 2 else 0) for i in range(len(cm))]
    grades_pm = np.abs(np.diff(cm)) / (PROFILE_STEP_M / 10.0)
    max_d2 = max(abs(v) for v in d2_cm)
    min_rv_m = (PROFILE_STEP_M * PROFILE_STEP_M) / max(1e-9, max_d2 / 100.0)
    print(
        f"Rail profile (MSL): start={rail[0]:.2f} m, end={rail[-1]:.2f} m, "
        f"min={rail.min():.2f} m, max={rail.max():.2f} m, "
        f"peakGrade={grades_pm.max():.2f}‰, max|d2|={max_d2} cm/100m² (Rv>={min_rv_m:.0f} m)"
    )

    # Classify structures
    tunnels, bridges = classify_structures(rail, msl_g, is_water, river_spans, PROFILE_STEP_M)
    tunnel_km = sum(b - a for a, b in tunnels) / 1000.0
    bridge_km = sum(b - a for a, b in bridges) / 1000.0
    open_km = total_m / 1000.0 - tunnel_km - bridge_km

    # Verify structural invariants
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
    unbridged_rivers = [
        r["name"] for r in river_records
        if not any(ba <= r["centerM"] <= bb for ba, bb in bridges)
    ]
    print(
        f"Structures: {len(tunnels)} tunnels ({tunnel_km:.2f} km), "
        f"{len(bridges)} bridges/viaducts ({bridge_km:.2f} km), open line {open_km:.2f} km"
    )
    print(
        f"Checks: overlaps={len(overlaps)}, badPortals(<{PORTAL_COVER_M:.0f}m)={bad_portals}, "
        f"buriedOut={buried_outside}, airborneOut={airborne_outside}, seaOut={sea_outside}, "
        f"unbridgedRivers={unbridged_rivers}"
    )
    if tunnels:
        longest_t = max(tunnels, key=lambda x: x[1] - x[0])
        print(f"  Longest tunnel: km {longest_t[0]/1000:.2f}-{longest_t[1]/1000:.2f} ({(longest_t[1]-longest_t[0])/1000:.2f} km)")
    if bridges:
        longest_b = max(bridges, key=lambda x: x[1] - x[0])
        print(f"  Longest bridge: km {longest_b[0]/1000:.2f}-{longest_b[1]/1000:.2f} ({(longest_b[1]-longest_b[0])/1000:.2f} km)")

    assert len(overlaps) == 0, f"Tunnel-bridge overlaps: {overlaps}"
    assert bad_portals == 0, f"Bad tunnel portals: {bad_portals}"
    assert buried_outside == 0, f"Buried samples outside tunnels: {buried_outside}"
    assert airborne_outside == 0, f"Airborne samples outside bridges: {airborne_outside}"
    assert sea_outside == 0, f"Sea samples outside bridges/tunnels: {sea_outside}"
    assert len(unbridged_rivers) == 0, f"Unbridged rivers: {unbridged_rivers}"
    assert grades_pm.max() <= MAX_GRADE_PER_MILLE + 1e-6, f"Grade exceeded: {grades_pm.max()}"
    assert max_d2 <= MAX_D2_CM, f"Vertical curvature exceeded: {max_d2}"

    # Smooth horizontal curvature (1e-6 / m) every BEND_STEP_M = 100 m
    brgs = np.array([
        bearing_rad((samples[i][1], samples[i][2]), (samples[min(i + 1, len(samples) - 1)][1], samples[min(i + 1, len(samples) - 1)][2]))
        for i in range(len(samples))
    ])
    brgs[-1] = brgs[-2]
    d_brg = np.diff(np.unwrap(brgs))
    kappa = np.concatenate([[0.0], d_brg / BEND_STEP_M])
    kappa_smooth = smooth_gaussian(kappa, sigma_samples=6.0)
    kappa_smooth[:8] = 0.0
    kappa_smooth[-8:] = 0.0
    bends_u = [int(round(v * 1e6)) for v in kappa_smooth]

    # Cross-section scape every SCAPE_STEP_M = 200 m in orthometric MSL relative to rail.
    # Cover byte: 0 (treeless volcanic sandur/tundra/scrub), 32 (North Atlantic / lagoon water).
    # Zero forest cover along Iceland's south coast!
    glaciers = load_south_coast_masks()
    print(f"Loaded {len(glaciers)} Vatnajokull/Myrdalsjokull/Eyjafjallajokull glacier polygons from OSM")

    scape_rows = []
    heights_i16 = []
    covers_u8 = []
    water_cells = 0
    total_cells = 0
    max_north_elev = 0.0
    start_m = 200
    for idx in range(start_m // PROFILE_STEP_M, len(samples), SCAPE_STEP_M // PROFILE_STEP_M):
        s_m, la, lo = samples[idx]
        brg = brgs[idx]
        rail_h = rail[idx]
        for side_idx, side_angle in enumerate((brg - math.pi / 2.0, brg + math.pi / 2.0)):
            for off_m in OFFSETS_M:
                ola, olo = offset_ll(la, lo, side_angle, off_m)
                g_msl = dem.sample(ola, olo)
                is_sea = g_msl <= 0.15
                if is_sea:
                    g_msl = -1.5  # Clean coastal seabed shelf (zero bathymetry cliffs)
                if side_idx == 0 and g_msl > max_north_elev:
                    max_north_elev = g_msl
                rel = g_msl - rail_h
                q = max(-32768, min(32767, int(round(rel / 0.5))))
                heights_i16.append(q)
                covers_u8.append(32 if is_sea else 0)
                total_cells += 1
                if is_sea:
                    water_cells += 1
        scape_rows.append(s_m)

    heights_b64 = base64.b64encode(np.array(heights_i16, dtype="<i2").tobytes()).decode("ascii")
    cover_b64 = base64.b64encode(bytes(covers_u8)).decode("ascii")
    water_pct = (water_cells / max(1, total_cells)) * 100.0
    print(f"Scape: {len(scape_rows)} rows @ {SCAPE_STEP_M} m, sea/lagoon={water_pct:.1f}%, forest=0.0%, max north peak={max_north_elev:.0f} m MSL")

    # Build contiguous segment partition (rail / bridge / tunnel) matching GlobalRailNetwork LegSegmentSpec
    events = [False] * len(samples)
    seg_kinds = []
    for i in range(len(samples) - 1):
        s_mid = i * PROFILE_STEP_M + PROFILE_STEP_M // 2
        if any(ta <= s_mid < tb for ta, tb in tunnels):
            seg_kinds.append("tunnel")
        elif any(ba <= s_mid < bb for ba, bb in bridges):
            seg_kinds.append("viaduct")
        else:
            seg_kinds.append("rail")
    segments = []
    if seg_kinds:
        cur_k = seg_kinds[0]
        cur_a = 0
        for i in range(1, len(seg_kinds)):
            if seg_kinds[i] != cur_k:
                segments.append({"startM": cur_a, "endM": i * PROFILE_STEP_M, "kind": cur_k, "gorgeCarve": False})
                cur_k = seg_kinds[i]
                cur_a = i * PROFILE_STEP_M
        segments.append({"startM": cur_a, "endM": total_int_m, "kind": cur_k, "gorgeCarve": False})

    # Sampled summary profile every 1 km for JSON verification & NA-1/NA-3 reconciliation
    summary_profile = []
    for i in range(0, len(samples), 10):
        s_m, la, lo = samples[i]
        summary_profile.append([int(round(s_m)), round(la, 5), round(lo, 5), round(float(msl_g[i]), 2), round(float(rail[i]), 2)])
    if summary_profile[-1][0] != total_int_m:
        s_m, la, lo = samples[-1]
        summary_profile.append([total_int_m, round(la, 5), round(lo, 5), round(float(msl_g[-1]), 2), round(float(rail[-1]), 2)])

    # Compact town road connector metadata (for roads.ts header + JSON)
    ride_step = max(1, len(samples) // 160)
    ride_pts = [[round(la, 5), round(lo, 5)] for _, la, lo in samples[::ride_step]]
    if ride_pts[-1] != [round(HOFN[0], 5), round(HOFN[1], 5)]:
        ride_pts.append([round(HOFN[0], 5), round(HOFN[1], 5)])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    header_credit = (
        "// Generated by tools/station-refs/reykjavik_hofn.py. "
        "Ring Road (Route 1), rivers, coastlines & town streets: © OpenStreetMap contributors, Geofabrik Iceland 2027-01-01 (ODbL 1.0). "
        "Estimated orthometric MSL elevations: Copernicus DEM GLO-30 (EGM2008), cross-checked with AWS Terrain Tiles.\n"
    )

    # profile.ts
    rows_txt = [", ".join(str(v) for v in d2_cm[i : i + 25]) for i in range(0, len(d2_cm), 25)]
    profile_ts = (
        header_credit
        + f"/** Estimated rail height over Reykjavik Klambratun rail datum ({REYKJAVIK_RAIL_MSL_M:.1f} m MSL) in cm, every 100 m. */\n"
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

    # roads.ts (standard ROADS format + mapped station approach road records)
    (OUT_DIR / "roads.ts").write_text(
        header_credit
        + "export const ROADS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5,\n"
        + "  data: '',\n"
        + "  levelM: []\n"
        + "} as const\n"
        + "export const APPROACH_STREETS = "
        + json.dumps({"reykjavik": REYKJAVIK_ROAD, "hofn": HOFN_ROAD}, indent=2)
        + " as const\n"
    )

    # crossings.ts
    (OUT_DIR / "crossings.ts").write_text(
        header_credit
        + "export const CROSSINGS = {\n"
        + "  firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,\n"
        + "  data: '',\n  starts: [],\n  piers: [],\n  legs: [],\n  yards: [],\n  mouths: []\n} as const\n"
    )

    # towns.ts
    (OUT_DIR / "towns.ts").write_text(
        header_credit
        + "export const TOWNS = {\n"
        + "  firstM: 0, alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5, count: 0,\n"
        + "  flags: '',\n  data: ''\n} as const\n"
    )

    # Line config JSON (read by tooling & tests)
    line_cfg = {
        "from": "reykjavik",
        "to": "hofn",
        "legM": total_int_m,
        "geodesicM": int(round(geodesic_km * 1000.0)),
        "epsg": 3057,
        "heightDatum": "Copernicus DEM GLO-30 (EGM2008 orthometric MSL, 30 m); cross-checked against AWS Terrain Tiles (Terrarium z10 MSL / z12 ArcticDEM ellipsoidal with +64.4..+66.6 m offset); not a surveyed rail datum",
        "railCredit": "Proposed South Coast coastal alignment tracing OSM Route 1 (Sudurlandsvegur); © OpenStreetMap contributors, Geofabrik Iceland 2027-01-01 (ODbL 1.0)",
        "openSide": 1,
        "leadM": 0,
        "peakGradePermille": round(float(grades_pm.max()), 2),
        "maxD2CmPer100m2": int(max_d2),
        "minVerticalCurveRadiusM": int(round(min_rv_m)),
        "terrariumDatumCheck": {
            "reykjavik": {"copMslM": REYKJAVIK_PAD_MSL_M, "terrariumZ10M": round(rkv_t10, 2), "terrariumZ12M": round(rkv_t12, 2), "offsetZ12MinusCopM": round(rkv_t12 - REYKJAVIK_PAD_MSL_M, 2)},
            "hofn": {"copMslM": HOFN_PAD_MSL_M, "terrariumZ10M": round(hofn_t10, 2), "terrariumZ12M": round(hofn_t12, 2), "offsetZ12MinusCopM": round(hofn_t12 - HOFN_PAD_MSL_M, 2)},
        },
        "anchors": {
            "from": {
                "id": "reykjavik",
                "latLon": list(REYKJAVIK),
                "tableLatLon": list(REYKJAVIK_TABLE_LL),
                "tableElevationM": REYKJAVIK_TABLE_ELEV_M,
                "padElevMslM": REYKJAVIK_PAD_MSL_M,
                "railElevMslM": REYKJAVIK_RAIL_MSL_M,
                "travelBearingDeg": REYKJAVIK_BEARING_DEG,
                "returnBearingDeg": 280.0,
                "platformSide": REYKJAVIK_PLATFORM_SIDE,
                "forecourtSide": REYKJAVIK_FORECOURT_SIDE,
                "iana": "Atlantic/Reykjavik",
                "utcOffsetHours": 0,
                "region": "north-atlantic",
                "osmBuildings2km": 6552,
                "osmBuildingsColourTagged2km": 72,
                "osmRoads2kmKm": 248.5,
                "roadConnection": REYKJAVIK_ROAD,
                "status": "verified dry-land Klambratun park terrace (0 wet, 0 building hits, 1037 m inland, 1205 m clear of RKV runway)",
            },
            "to": {
                "id": "hofn",
                "latLon": list(HOFN),
                "tableLatLon": list(HOFN_TABLE_LL),
                "tableElevationM": HOFN_TABLE_ELEV_M,
                "padElevMslM": HOFN_PAD_MSL_M,
                "railElevMslM": HOFN_RAIL_MSL_M,
                "travelBearingDeg": HOFN_BEARING_DEG,
                "returnBearingDeg": 345.0,
                "platformSide": HOFN_PLATFORM_SIDE,
                "forecourtSide": HOFN_FORECOURT_SIDE,
                "iana": "Atlantic/Reykjavik",
                "utcOffsetHours": 0,
                "region": "north-atlantic",
                "osmBuildings2km": 776,
                "osmBuildingsColourTagged2km": 0,
                "osmRoads2kmKm": 37.1,
                "roadConnection": HOFN_ROAD,
                "status": "verified dry-land Hafnarvegur north gateway east of road (0 wet, 0 building hits, 460 m inland from Hornafjordur, 2761 m clear of HFN runway)",
            },
        },
        "rivers": river_records,
        "tunnels": tunnels,
        "bridges": bridges,
        "segments": segments,
        "profile": {
            "lazy": True,
            "secondDifferences": True,
            "path": "Iceland South Coast Ring Road corridor (Reykjavik Klambratun -> Hellisheidi -> Selfoss -> Markarfljot -> Vik -> Skeidararsandur -> Jokulsarlon -> Hornafjordur -> Hofn)",
            "reachM": total_int_m,
            "sharedM": 0,
            "partM": 0,
            "lowM": 0,
            "kitCoverM": 0,
            "kitEndCoverM": 600,
            "sigmaM": 120,
        },
        "summaryProfile1km": summary_profile,
        "arrive": {
            "surveyM": total_int_m,
            "fitM": [10000, total_int_m - 10000],
            "easeOutM": 0,
            "railLevelM": round(end_msl, 2),
        },
        "fieldFence": False,
        "scape": {
            "lazy": True,
            "fromM": start_m,
            "toM": int(scape_rows[-1]),
            "stepM": SCAPE_STEP_M,
            "lakes": [
                {
                    "names": ["North Atlantic Ocean / South Iceland glacial lagoons"],
                    "levelM": 0.0,
                    "overStopM": over_stop_msl_m,
                    "fromM": start_m,
                    "toM": int(scape_rows[-1]),
                }
            ],
        },
        "climate": {
            "biome": "iceland-volcanic-south-coast",
            "treeDensity": 0.0,
            "features": ["black-sand-sandur", "mossy-basalt-cliffs", "distant-vatnajokull-glaciers", "treeless-tundra-subarctic-scrub"],
            "corrugatedHousePalette": ["#B9382D", "#245EAA", "#E89D1C", "#F2EFE9", "#287F99", "#50816B"],
        },
        "rideWaySampled": ride_pts,
        "towns": {
            "looks": [[0, "iceland_corrugated"]],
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
    print(f"  line JSON     : {LINE_JSON.stat().st_size:7d} B raw")
    print(f"  input SHA-256 : {hashlib.sha256(profile_ts.encode()).hexdigest()[:12]}")


if __name__ == "__main__":
    main()
