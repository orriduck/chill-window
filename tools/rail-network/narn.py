"""Independent North American corridor reference from US DOT FRA/BTS."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from gzip import open as gzopen
from heapq import heappop, heappush
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from build import OUT, collection, feature, lines, read, split_dateline, write
from osm import distance, turn

LAYER = ('https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/'
         'NTAD_North_American_Rail_Network_Lines/FeatureServer/0')
FIELDS = 'OBJECTID,FRAARCID,FRFRANODE,TOFRANODE,NET,PASSNGR,TRACKS,KM'
WHERE = "NET IN ('M','S','I')"
PAGE = 2000


def fetch(url, query):
    request = Request(url + '?' + urlencode(query), headers={'User-Agent': 'Chill Window rail-data/0.1'})
    with urlopen(request, timeout=45) as response:
        result = json.load(response)
    if 'error' in result:
        raise ValueError(result['error'])
    return result


def pages(cache):
    query = LAYER + '/query'
    source = fetch(LAYER, {'f': 'json'})
    timestamp = source['editingInfo']['dataLastEditDate']
    cache = cache / str(timestamp)
    cache.mkdir(parents=True, exist_ok=True)
    total = fetch(query, {'f': 'json', 'where': WHERE, 'returnCountOnly': 'true'})['count']

    def page(offset):
        saved = cache / f'{offset:06}.json.gz'
        if saved.exists():
            with gzopen(saved, 'rt') as file:
                result = json.load(file)
        else:
            result = fetch(query, {'f': 'json', 'where': WHERE, 'outFields': FIELDS, 'outSR': 4326,
                                   'resultOffset': offset, 'resultRecordCount': PAGE,
                                   'orderByFields': 'OBJECTID', 'geometryPrecision': 7})
            write(saved, result)
        assert len(result['features']) == min(PAGE, total - offset), offset
        return result['features']

    with ThreadPoolExecutor(max_workers=3) as pool:
        data = [row for batch in pool.map(page, range(0, total, PAGE)) for row in batch]
    assert len({row['attributes']['OBJECTID'] for row in data}) == total
    assert fetch(LAYER, {'f': 'json'})['editingInfo']['dataLastEditDate'] == timestamp
    return data, datetime.fromtimestamp(timestamp / 1000, timezone.utc).isoformat(), source['copyrightText']


def graph(data):
    edges, points, adj = {}, {}, defaultdict(list)
    for feature in data:
        props = feature['attributes']
        parts = feature.get('geometry', {}).get('paths', [])
        if len(parts) != 1 or len(parts[0]) < 2:
            continue
        a, b, key = props['FRFRANODE'], props['TOFRANODE'], props['FRAARCID']
        if a == b or not a or not b or not key or key in edges:
            continue
        path = parts[0]
        if a in points and distance(points[a], path[0]) > 15:
            continue
        if b in points and distance(points[b], path[-1]) > 15:
            continue
        points.setdefault(a, path[0])
        points.setdefault(b, path[-1])
        edges[key] = {'properties': props, 'coordinates': path, 'distanceM': sum(
            distance(p, q) for p, q in zip(path, path[1:]))}
        length = edges[key]['distanceM']
        if length > 0:
            adj[a].append((b, key, length))
            adj[b].append((a, -key, length))
    return edges, points, adj


def traverse(edges, points, adj, a, b, maximum):
    begin = (a, 0)
    scores = {begin: 0.0}
    parent = {}
    queue = [(distance(points[a], points[b]), 0, begin)]
    while queue:
        f, cost, state = heappop(queue)
        if f > maximum:
            break
        if scores[state] != cost:
            continue
        node, previous = state
        if node == b and state != begin:
            route = []
            while state != begin:
                route.append(state[1])
                state = parent[state]
            return route[::-1]
        for dest, arc, length in adj[node]:
            if arc == -previous:
                continue
            geometry = edges[abs(arc)]['coordinates']
            curr_start, curr_next = geometry[:2] if arc > 0 else geometry[-1:-3:-1]
            if previous:
                old = edges[abs(previous)]['coordinates']
                old_end, old_before = old[-1:-3:-1] if previous > 0 else old[:2]
                if distance(old_end, curr_start) > 15 or turn(old_before, old_end, curr_next) > 1.13:
                    continue
            # Prefer main network and passenger-coded lines. Only lengths are exported.
            props = edges[abs(arc)]['properties']
            weight = 1 + (0.2 if props['NET'] != 'M' else 0) + (0.1 if not props['PASSNGR'] else 0)
            step = (dest, arc)
            next_cost = cost + length * weight
            if next_cost < scores.get(step, maximum):
                scores[step] = next_cost
                parent[step] = state
                heappush(queue, (next_cost + distance(points[dest], points[b]), next_cost, step))
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=Path)
    parser.add_argument('--catalog', required=True, type=Path)
    args = parser.parse_args()
    data, timestamp, license = pages(args.cache)
    edges, points, adjacent = graph(data)
    print('Official corridor arcs', len(edges), 'vertices', len(points), flush=True)
    game = read(args.catalog)
    selected = {}
    for station in game['stations']:
        if station['country'] not in ('USA', 'Canada'):
            continue
        reference = read(OUT.parents[1] / 'docs/landscape/stations/osm' / (station['id'] + '.json'))
        lonlat = reference['frame']['origin'][::-1]
        matches = sorted((distance(lonlat, p), n) for n, p in points.items()
                         if abs(p[0] - lonlat[0]) < 0.1 and abs(p[1] - lonlat[1]) < 0.07)
        if matches and matches[0][0] < 1600:
            gap, node = matches[0]
            selected[station['id']] = {'fraNode': node, 'lonLat': points[node], 'offsetFromFrameM': round(gap, 2)}

    picked, features = {}, []
    for leg in game['legs']:
        a, b = leg['from'], leg['to']
        if a not in selected or b not in selected or leg['gameLabel'] != 'real-osm' or 'boston-south' in (a, b):
            continue
        x, y = selected[a]['fraNode'], selected[b]['fraNode']
        sequence = traverse(edges, points, adjacent, x, y, leg['gameLengthM'] * 2.6 + 15000)
        if not sequence:
            continue
        sections = []
        for signed in sequence:
            edge = edges[abs(signed)]
            coords = edge['coordinates'] if signed > 0 else edge['coordinates'][::-1]
            picked[abs(signed)] = edge
            # Retain native endpoints rather than silently welding mismatched arcs.
            if sections and sections[-1][-1] == coords[0]:
                sections[-1].extend(coords[1:])
            else:
                sections.append(list(coords))
        geom = lines([part for coords in sections for part in split_dateline(coords)])
        id = f'{a}--{b}'
        features.append(feature(id, geom, {
            'from': a, 'to': b, 'fromInterface': selected[a], 'toInterface': selected[b],
            'kind': 'official-corridor-reference', 'signedFraArcs': sequence,
            'lengthM': round(sum(edges[abs(arc)]['distanceM'] for arc in sequence), 2)
        }))
        print('NARN', id, len(sequence), flush=True)
    assert features
    write(OUT / 'narn' / 'north-america.geojson.gz', {
        **collection(features), 'source': LAYER, 'sourceUpdated': timestamp, 'terms': license,
        'restriction': 'Independent US DOT corridor reference; FRA network topology, not per-track interlocking.',
        'arcCount': len(picked)
    })
    write(OUT / 'narn' / 'arcs.json.gz', {'source': LAYER, 'sourceUpdated': timestamp, 'terms': license, 'arcs': picked})


if __name__ == '__main__':
    main()
