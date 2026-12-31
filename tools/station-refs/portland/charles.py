# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely"]
# ///
"""The Charles River west of the Boston kit, from OSM -> src/world/boston/portland/charlesRiver.json.

  uv run tools/station-refs/portland/charles.py <ground.geojsonl>

ground.geojsonl: see cityGround.py. One ring in the frame of the survey, metres. It starts at the edge of north-163, the last sheet of features.py.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.geometry import shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
# The end of north-163 with 8 m of overlap, and as far up the river as the train can look.
EDGE, TIP = sh.LineString([(4671.6, -1391), (4636.1, -1241)]), (5600, 260)


def local(q):
    e, n = (q[:, 0] - LON0) * METRE * math.cos(math.radians(LAT0)), (q[:, 1] - LAT0) * METRE
    return np.c_[n * math.sin(AZ) - e * math.cos(AZ), n * math.cos(AZ) + e * math.sin(AZ)]


water = []
for line in Path(sys.argv[1]).open():
    f = json.loads(line.lstrip('\x1e'))
    if f['properties'].get('water') == 'river': water.append(sh.transform(shape(f['geometry']), local).buffer(.05))
(x0, z0), (x1, z1) = EDGE.coords
beyond = sh.Polygon([(x0, z0), (x0 + 60, z0 - 200), (TIP[0], z0 - 200), TIP, (x1, TIP[1]), (x1, z1)])
river = sh.intersection(sh.union_all(water), beyond)
river = max(getattr(river, 'geoms', [river]), key=lambda g: g.area)
ring = np.array(sh.Polygon(river.exterior).simplify(1.5).exterior.coords)[:-1]
path = Path('src/world/boston/portland/charlesRiver.json')
path.write_text(json.dumps([[round(float(v), 1) for v in p] for p in ring], separators=(',', ':')) + '\n')
print(len(ring), 'points', round(river.area / 1e4, 1), 'ha', path.stat().st_size, 'bytes')
