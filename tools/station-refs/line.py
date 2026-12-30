"""Settings and map coordinates of one open line (tools/station-refs/lines/<line>.json)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SWISS = 2056


def load_line(name):
    return json.loads((ROOT / f"tools/station-refs/lines/{name}.json").read_text())


def river_width(towns, name, along):
    """Mapped full width in metres for a reach, shared by rail openings and river beds."""
    for start, end, width in towns.get("riverReaches", {}).get(name, []):
        if start <= along < end:
            return width
    return towns["rivers"].get(name)


def output(name, part):
    folder = ROOT / f"src/generated/lines/{name}"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / f"{part}.ts"


def with_scenery_registration(text, line):
    """Keep a reviewed source/native frame attached after whole or window bakes."""
    if not line.get('sceneryRegistration'):
        return text
    if "import { SCENERY_REGISTRATION }" not in text:
        text = "import { SCENERY_REGISTRATION } from './registration'\n" + text
    if 'registration: SCENERY_REGISTRATION' not in text:
        text = text.replace(' = {\n', ' = {\n  registration: SCENERY_REGISTRATION,\n', 1)
    return text


def swiss_to_wgs(e, n):
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x ** 3
    return lon * 100 / 36, lat * 100 / 36


def wgs_to_swiss(lon, lat):
    p, l = (lat * 3600 - 169028.66) / 1e4, (lon * 3600 - 26782.5) / 1e4
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    n = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3
    return e, n


def map_coordinates(epsg):
    """(to_wgs, to_map) of a metric grid. Both take and return (east or lon, north or lat). Grids other than the Swiss one need pyproj."""
    if epsg == SWISS:
        return swiss_to_wgs, wgs_to_swiss
    from pyproj import Transformer
    return (Transformer.from_crs(epsg, 4326, always_xy=True).transform,
            Transformer.from_crs(4326, epsg, always_xy=True).transform)
