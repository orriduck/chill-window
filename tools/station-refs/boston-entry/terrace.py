"""Extract plan outlines only from the pinned Boston Planning F-6 OBJ archive (PDDL)."""
import hashlib
import io
import json
import math
from pathlib import Path
import sys
from zipfile import ZipFile

from pyproj import Transformer

MODEL = 'BOS-2RT2X-7LQCD-ZWCLD'
transform = Transformer.from_crs(2249, 4326, always_xy=True)
azimuth = math.radians(20.321733)


def project(x, y, z):
    lon, lat = transform.transform(x + 731100, y + 2902900)
    north = math.radians(lat - 42.3502374973) * 6371008.8
    east = math.radians(lon + 71.0559364384) * 6371008.8 * math.cos(math.radians(42.3502374973))
    return (north * math.cos(azimuth) + east * math.sin(azimuth),
            north * math.sin(azimuth) - east * math.cos(azimuth), z * 1200 / 3937 - 3.9088104)


with ZipFile(sys.argv[1]) as tile:
    raw = tile.read(f'objz/{MODEL}_OBJ.zip')
# Vertex numbers identify the five surveyed horizontal outlines in this release only.
if hashlib.sha256(raw).hexdigest() != '7cb5823bb820ea79c28823c150d5e08072e1cbc544c3af76d3e585ae9637fdf4':
    raise ValueError('Different survey. Recheck roof boundaries before extracting.')
with ZipFile(io.BytesIO(raw)) as model:
    info, = json.loads(model.read(MODEL + '.json'))
    if (info['Status'], info['StructType'], info['Tile_ID']) != ('Current', 'Building', 'BOS_F_6'):
        raise ValueError('Expected the existing Terrace Street building')
    vertices = [project(*map(float, line.split()[1:])) for line in
                model.read(MODEL + '.obj').decode().splitlines() if line.startswith('v ')]


def outline(*indices):
    height = vertices[indices[0]][2]
    if any(abs(vertices[j][2] - height) > .001 for j in indices):
        raise ValueError('Expected a horizontal roof outline')
    return [round(height, 3), [[round(v, 3) for v in vertices[j][:2]] for j in indices]]


rings = [
    outline(1, 3, 15, 13, 11, 9, 7, 5),
    outline(37, 38, 39, 43, 41, 45, 26, 24),
    outline(16, 65, 64, 51, 53, 69, 67, 18),
    outline(17, 23, 25, 30, 32, 34, 36, 19),
    outline(46, 47, 63, 61, 59, 57, 52, 50),
]
Path(__file__).with_suffix('.json').write_text('[\n' + ',\n'.join(map(json.dumps, rings)) + '\n]\n')
