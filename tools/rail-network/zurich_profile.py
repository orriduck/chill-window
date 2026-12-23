"""Join an official 3D control profile to the *candidate* route via Wiedikon."""
import argparse
from bisect import bisect_right
from collections import Counter, defaultdict
from gzip import decompress
from hashlib import sha256
import json
from math import cos, floor, hypot, radians
from pathlib import Path

import shapefile
from pyproj import Transformer

from build import OUT, read, write
from osm import frame_xy

NEAR_M = 3000
CELL_M = 24
MATCH_M = 1.25
BEARING_MIN = cos(radians(12))


def segments(reader, extent, sampled_cells):
    index = defaultdict(list)
    for row in reader.iterShapeRecords(bbox=extent):
        shape = row.shape
        props = row.record.as_dict()
        if props['OBJEKTART'] != 'Normalspur':
            continue
        indices = [*shape.parts, len(shape.points)]
        for start, end in zip(indices, indices[1:]):
            for i in range(start, end - 1):
                a, b = shape.points[i:i+2]
                ux, uy = b[0] - a[0], b[1] - a[1]
                length = hypot(ux, uy)
                if length < 0.001:
                    continue
                lowx, highx = floor((min(a[0], b[0]) - MATCH_M) / CELL_M), floor((max(a[0], b[0]) + MATCH_M) / CELL_M)
                lowy, highy = floor((min(a[1], b[1]) - MATCH_M) / CELL_M), floor((max(a[1], b[1]) + MATCH_M) / CELL_M)
                segment = (a, ux, uy, length, *shape.z[i:i+2], props['UUID'], props['HERKUNFT_J'])
                for ix in range(lowx, highx + 1):
                    for iy in range(lowy, highy + 1):
                        if (ix, iy) in sampled_cells:
                            index[ix, iy].append(segment)
    return index


def control_at(index, x, y, vx, vy, length):
    cell = floor(x / CELL_M), floor(y / CELL_M)
    matches = []
    for a, ux, uy, d, az, bz, uid, source_year in index.get(cell, []):
        if abs((ux * vx + uy * vy) / (d * length)) < BEARING_MIN:
            continue
        t = max(0, min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (d * d)))
        gap = hypot(x - a[0] - ux * t, y - a[1] - uy * t)
        if gap <= MATCH_M:
            matches.append((gap, az + (bz - az) * t, uid, source_year))
    if not matches:
        return None, None, None, None, 'no-close-axis'
    matches.sort()
    offset, z, uid, year = matches[0]
    if any(other < offset + 0.45 and abs(oz - z) >= 0.20 for other, oz, *_ in matches[1:]):
        return None, round(offset, 3), None, None, 'parallel-or-stacked-ambiguity'
    return round(z, 3), round(offset, 3), uid, year, 'interpolated-official-axis'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shapefile', type=Path, help='Official TLM_EISENBAHN PolyLineZ from swiss.py')
    args = parser.parse_args()
    from_geo = Transformer.from_crs(4326, 2056, always_xy=True)
    to_geo = Transformer.from_crs(2056, 4326, always_xy=True)

    graph = json.loads(decompress((OUT / 'route-graph.json.gz').read_bytes()))
    route = next(r for r in graph['legs'] if r['id'] == 'zurich-hb--sargans')
    northern = json.loads(decompress((OUT / 'stations/zurich-hb.json.gz').read_bytes()))
    start, selected = route['fromNode'], route.get('requiredControlNode')
    if selected is None:
        raise ValueError('No continuous map candidate was selected via Wiedikon')
    frame = northern['station']['stationFrame']
    origin = frame['origin'][::-1]
    first = abs(route['osmParts'][0][0])
    platform_way = next(w for w in northern['osmWays'] if w['osmWay'] == first)
    buffer_way = next(w for w in northern['osmWays'] if w['osmWay'] == 639357908)
    prefix = list(zip(buffer_way['nodeIds'], buffer_way['nodeLonLat']))
    assert prefix[0][0] == 1234117983 and prefix[-1][0] == start
    assert any(j['node'] == prefix[0][0] and j['tags'].get('railway') == 'buffer_stop' for j in northern['junctions'])
    points = [from_geo.transform(*p) for _, p in prefix]
    legs = [buffer_way['osmWay']] * (len(points) - 1)
    ids = [n for n, _ in prefix]
    for signed, part in route['osmParts']:
        ids.extend(part[1:])
        legs.extend([signed] * (len(part) - 1))
        points.extend(from_geo.transform(*graph['nodes'][str(n)]) for n in part[1:])

    chain = [0.0]
    for a, b in zip(points, points[1:]):
        length = hypot(b[0] - a[0], b[1] - a[1])
        assert length > 0
        chain.append(chain[-1] + length)
    intervals = [*range(0, NEAR_M + 1, 2), *range(NEAR_M + 25, int(chain[-1]), 25), chain[-1]]
    intervals.extend(chain[i] for i, node in enumerate(ids) if node in (start, selected))
    intervals = sorted(set(intervals))
    sample_sites = []
    for s in intervals:
        i = min(len(points) - 2, bisect_right(chain, s) - 1)
        a, b = points[i:i+2]
        vx, vy = b[0] - a[0], b[1] - a[1]
        length = chain[i+1] - chain[i]
        t = (s - chain[i]) / length
        sample_sites.append((s, i, a[0] + t * vx, a[1] + t * vy, vx, vy, length))
    extent = [min(p[0] for p in points) - 2, min(p[1] for p in points) - 2,
              max(p[0] for p in points) + 2, max(p[1] for p in points) + 2]
    reader = shapefile.Reader(str(args.shapefile), encoding='utf-8')
    assert reader.shapeType == shapefile.POLYLINEZ
    sx = {(floor(x / CELL_M), floor(y / CELL_M)) for _, _, x, y, *_ in sample_sites}
    index = segments(reader, extent, sx)
    output, stats = [], {'0-3000m': Counter(), '3000m-to-sargans': Counter()}
    for s, i, x, y, vx, vy, length in sample_sites:
        height, offset, axis, year, status = control_at(index, x, y, vx, vy, length)
        along, left = frame_xy(origin, frame['travelBearingDeg'], to_geo.transform(x, y))
        output.append([round(s, 3), round(along, 3), round(left, 3), round(x, 3), round(y, 3),
                       height, legs[i], status, offset, axis, year])
        stats['0-3000m' if s <= NEAR_M else '3000m-to-sargans'][status] += 1
    structures = []
    for i, signed in enumerate(legs):
        tags = buffer_way['tags'] if abs(signed) == buffer_way['osmWay'] else graph['ways'][str(abs(signed))]['tags']
        state = next((key for key in ('tunnel','bridge','cutting','embankment') if tags.get(key) not in (None,'no')), None)
        if state is None:
            continue
        if structures and structures[-1]['signedWayId'] == signed and structures[-1]['endM'] == round(chain[i], 3):
            structures[-1]['endM'] = round(chain[i+1], 3)
            structures[-1]['endNode'] = ids[i+1]
            continue
        structures.append({'startM': round(chain[i], 3), 'endM': round(chain[i+1], 3),
                           'startNode': ids[i], 'endNode': ids[i+1], 'structureTag': state,
                           'signedWayId': signed, 'level': tags.get('layer')})
    name = 'swiss/zurich-wiedikon-sargans-profile.json.gz'
    write(OUT / name, {
        'schemaVersion': 1, 'frame': frame, 'horizontalCrs': 'EPSG:2056', 'verticalCrs': 'EPSG:5728',
        'scope': 'Candidate OSM rail via Wiedikon. Track-axis controls from swissTLM3D, not railhead survey.',
        'source': 'swissTLM3D TLM_EISENBAHN 2026-02',
        'sourceTerms': 'https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices',
        'attribution': '© swisstopo; © OpenStreetMap contributors (ODbL 1.0)',
        'bufferNode': ids[0], 'terminalPlatform': platform_way['tags'].get('railway:track_ref'),
        'osmPlatformNode': start, 'wiedikonNode': selected, 'terminalGameStopS': northern['station']['stopS'],
        'terminalPlatformNodeOffsetFromStationFrameM': northern['station']['stationInterface']['offsetFromFrameM'],
        'bufferToOsmPlatformNodeM': round(chain[ids.index(start)], 3),
        'bufferToWiedikonNodeM': round(chain[ids.index(selected)], 3),
        'criteria': {'axisOffsetMaxM': MATCH_M, 'headingDifferenceMaxDeg': 12,
                     'competitionWithinM': 0.45, 'ambiguousHeightDifferenceM': 0.20},
        'columns': ['distanceFromBufferM', 'alongM', 'leftM', 'lv95E', 'lv95N', 'axisHeightLN02M',
                    'signedOsmWay', 'matchQuality', 'axisOffsetM', 'swisstopoAxisUuid', 'sourceYear'],
        'structures': structures, 'matchCounts': stats, 'samples': output
    })
    manifest = read(OUT / 'manifest.json')
    file = OUT / name
    manifest['files'][name] = {'size': file.stat().st_size, 'sha256': sha256(file.read_bytes()).hexdigest()}
    manifest['independentLayers']['zurichWiedikonSargansProfile'] = name
    write(OUT / 'manifest.json', manifest)
    print(json.dumps(stats, indent=2), flush=True)


if __name__ == '__main__':
    main()
