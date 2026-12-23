"""Assemble a data-only network without modifying game routes or station cards."""
import argparse
from collections import Counter, defaultdict
from gzip import compress
from hashlib import sha256
import json
from math import cos, hypot, radians, sin
from pathlib import Path

from osm import DEG_M, directions, distance, frame_xy, gauges, load, neighbors, path, tangent_sample, turn

ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / 'docs/landscape/stations'
OUT = ROOT / 'data/rail-network'
WGS84 = 'OGC:CRS84'
CREDIT = '© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright'
BASELINE = '785177db29f53a527cdb56bbd71e6de5878e7a68'
# Both legs have a directed node chain at this adjacent platform node.
# The closer node 14457762876 only worked for the outbound leg.
JOINT_ROUTE_NODES = {'suzhou-north': 14457762875, 'zurich-hb': 1236383260}
WIEDIKON_STOP = 1270323051
BOS_WAYS_SHA = '54a4dac2063ced76e8e05041a5cfe3cfd2ccdacc1844f4945263caba9ae33ba1'


def read(file):
    return json.loads(file.read_bytes())


def write(file, data):
    file.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n').encode()
    file.write_bytes(compress(payload, mtime=0) if file.suffix == '.gz' else payload)


def feature(key, geometry, properties):
    return {'type': 'Feature', 'id': key, 'geometry': geometry, 'properties': properties}


def collection(features):
    return {'type': 'FeatureCollection', 'features': features}


def lines(segments):
    return {'type': 'LineString', 'coordinates': segments[0]} if len(segments) == 1 else {
        'type': 'MultiLineString', 'coordinates': segments
    }


def split_dateline(points):
    parts = [[points[0]]]
    for a, b in zip(points, points[1:]):
        if abs(b[0] - a[0]) <= 180:
            parts[-1].append(b)
            continue
        edge = 180 if a[0] > 0 else -180
        t = (edge - a[0]) / (b[0] + 2 * edge - a[0])
        y = a[1] + t * (b[1] - a[1])
        parts[-1].append([edge, y])
        parts.append([[-edge, y], b])
    return parts


def station_candidates(station, card, graph, nodes, markers, way_ids):
    center = tuple(reversed(card['frame']['origin']))
    jointly_routed = JOINT_ROUTE_NODES.get(station['id'])
    if jointly_routed in way_ids and jointly_routed in graph:
        return [(0, distance(center, nodes[jointly_routed]), jointly_routed)]
    resolved_way = card['resolved'].get('snap', {}).get('track', '')
    referenced = int(resolved_way[4:]) if resolved_way.startswith('way/') else None
    ranks = []
    for ident in way_ids:
        if ident not in graph:
            continue
        separation = distance(center, nodes[ident])
        if separation > 400:
            continue
        incidents = graph[ident]
        is_platform_stop = markers.get(ident, (None, {}))[1].get('public_transport') == 'stop_position'
        # One station interface for both ends of the circuit. Names, levels and
        # platform attachments still require review before operational use.
        score = separation - (30 if is_platform_stop else 0)
        if referenced and any(abs(k) == referenced for _, k, _ in incidents):
            score -= 55
        ranks.append((score, separation, ident))
    return sorted(ranks)[:1]


def archive_ways(way_ids, ways, nodes, markers, origin, bearing):
    record, shared = [], defaultdict(set)
    for ident in sorted(way_ids):
        w = ways[ident]
        if not all(p in nodes for p in w.nodes):
            continue
        raw = [nodes[p][:2] for p in w.nodes]
        xy = [frame_xy(origin, bearing, p) for p in raw]
        layer = w.tags.get('layer')
        category = next((key for key in ('tunnel', 'bridge', 'cutting', 'embankment')
                         if w.tags.get(key) not in (None, 'no')), None)
        use = w.tags.get('service') or w.tags.get('usage')
        if w.tags.get('railway') in ('rail', 'narrow_gauge'):
            for idx, node in enumerate(w.nodes):
                if idx:
                    shared[node].add((ident, w.nodes[idx - 1]))
                if idx + 1 < len(w.nodes):
                    shared[node].add((ident, w.nodes[idx + 1]))
        record.append({
            'osmWay': ident, 'version': w.version, 'source': w.source, 'updated': w.timestamp,
            'startNode': w.nodes[0], 'endNode': w.nodes[-1], 'nodeIds': w.nodes,
            'nodeLonLat': raw, 'rawAlongLeftM': [[round(v, 3) for v in p] for p in xy],
            'directionsInWayOrder': directions(w.tags), 'use': use, 'gauge': w.tags.get('gauge'),
            'electrified': w.tags.get('electrified'),
            'speed': {key: val for key, val in w.tags.items() if key.startswith('maxspeed')},
            'structure': category, 'layer': layer, 'tags': w.tags,
            'railHeightDatum': None, 'railHeightSource': None, 'cant': None, 'gradient': None
        })
    junctions = []
    for node, incidences in sorted(shared.items()):
        marker = markers.get(node, (None, {}))[1]
        arms = {p for _, p in incidences}
        if len(arms) >= 3 or marker.get('railway') in ('switch', 'buffer_stop', 'railway_crossing'):
            movements = []
            if marker.get('railway') != 'railway_crossing':
                for incoming, previous in sorted(incidences):
                    for outgoing, next_node in sorted(incidences):
                        if previous == next_node:
                            continue
                        g1, g2 = gauges(ways[incoming].tags), gauges(ways[outgoing].tags)
                        angle = turn(nodes[previous], nodes[node], nodes[next_node])
                        if angle <= radians(65) and (not g1 or not g2 or g1 & g2):
                            movements.append([incoming, previous, outgoing, next_node,
                                              round(angle * 180 / 3.141592653589793, 2)])
            junctions.append({
                'node': node, 'lonLat': nodes[node][:2],
                'status': 'osm-tagged' if marker.get('railway') else 'shared-node-candidate',
                'type': marker.get('railway:switch'),
                'tags': marker, 'arms': sorted(incidences),
                'geometryMovements': movements, 'mainWay': None, 'allowedMovements': None
            })
    return record, junctions


def source_record(source, cache):
    extract = cache / (source + '.timestamp')
    from_boston = source.startswith('boston-osm-')
    return {'region': source, 'provider': 'Frozen Boston R2 OSM snapshots' if from_boston else 'Geofabrik',
            'datetime': extract.read_text().strip() or None,
            'catalog': 'https://www.openstreetmap.org/relation/4743492/history' if source == 'boston-osm-deapi'
            else 'https://www.openstreetmap.org' if from_boston else 'https://download.geofabrik.de/',
            'license': 'ODbL-1.0',
            'filteredOplGzipSha256': sha256((cache / (source + '.opl.gz')).read_bytes()).hexdigest()}


def boston_route(file):
    raw = file.read_bytes()
    if sha256(raw).hexdigest() != BOS_WAYS_SHA:
        raise ValueError('Boston–Portland snapshot differs from tested input')
    parts = json.loads(raw)
    controls = {}
    for name, section in parts.items():
        result = []
        for signed, rows in section:
            directed = rows if signed > 0 else rows[::-1]
            if result and result[-1] != directed[0]:
                raise ValueError(f'Boston: discontinuity {name} at {signed}')
            result.extend(directed if not result else directed[1:])
        controls[name] = result
    assert controls['common'][-1] == controls['west'][0]
    assert controls['north'][0] in controls['west'] and controls['north'][0][0] == 1014142285
    assert controls['west'][-1][0] == 1014141476
    assert any(row[0] == 2702922008 for row in controls['north'])
    track4 = read(ROOT / 'tools/station-refs/boston-entry/track4.json')
    nec = read(ROOT / 'src/world/boston/nec.json')
    event = {
        'origin': 'Boston South Station Track 4', 'startNodeOfExactWayChain': 2933594208,
        'distanceToForkFromLounge0M': 1194.343,
        'westStopNoseNode': 1014141476, 'changeEnds': True, 'leaveWestOnSharedRailToNode': 1014142285,
        'arrivalNode': 2702922008, 'sameSeatGameDistanceM': 311051.717,
        'sourceSha256': BOS_WAYS_SHA, 'sourceDate': '2026-12-23',
        'track4Columns': ['localAlongM', 'localLeftM', 'localUpM', 'leftAxisAlong', 'leftAxisLeft', 'leftAxisVertical'],
        'verifiedScope': 'Local game prototype, exact OSM node joins from fork onward. Temporary profile, no operating claim.',
        'osmPartsRow': '[nodeId, latitude, longitude], in unsigned-way order',
        'osmParts': parts, 'track4ExistingFrameRows': track4, 'existingNecSection': nec,
        'validationLimits': ['Lowell Junction weak aerial line match', 'North Berwick curvature varies by sampling',
                             'temporary track heights beyond 466 m', 'no signal route or boarding validation']
    }
    return event, controls


def model_departure(origin, bearing, event, controls):
    theta = radians(bearing)
    def project(row):
        _, a, l, *_ = row
        return [origin[0] + (sin(theta) * a - cos(theta) * l) / (DEG_M * cos(radians(origin[1]))),
                origin[1] + (cos(theta) * a + sin(theta) * l) / DEG_M]
    end_d = event['distanceToForkFromLounge0M'] + 34
    rows = event['existingNecSection']['points']
    launch = [project(row) for row in rows if 34 <= row[0] < end_d and not 466 < row[0] <= 468]
    lo, hi = next((lo, hi) for lo, hi in zip(rows, rows[1:]) if lo[0] <= end_d <= hi[0])
    t = (end_d - lo[0]) / (hi[0] - lo[0])
    join = project([end_d, *[lo[k] + (hi[k] - lo[k]) * t for k in (1, 2)]])
    return launch, round(distance(join, controls['common'][0][1:][::-1]), 4)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--boston-ways', type=Path, required=True)
    parser.add_argument('--boston-stations', type=Path, required=True)
    args = parser.parse_args()
    cache = args.cache
    catalog_source = read(cache / 'catalog.json')
    stations, legs = catalog_source['stations'], catalog_source['legs']
    cards = {s['id']: read(REFS / 'osm' / (s['id'] + '.json')) for s in stations}
    nodes, markers, ways = load(cache)
    graph = neighbors(nodes, ways)
    print(f'Routing graph: {len(graph):,} vertices', flush=True)
    bounds = defaultdict(list)
    for station in stations:
        id = station['id']
        lon, lat = reversed(cards[id]['frame']['origin'])
        half_y = 10500 / DEG_M
        half_x = 10500 / (DEG_M * cos(radians(lat)))
        for cell in range(int((lat - half_y + 90) * 4), int((lat + half_y + 90) * 4) + 1):
            bounds[cell].append((id, lon, lat, half_x, half_y))

    nearby, anchor_pool = defaultdict(set), defaultdict(set)
    for id, way in ways.items():
        for node in way.nodes:
            point = nodes.get(node)
            if not point:
                continue
            lon, lat = point[:2]
            for station_id, x, y, dx, dy in bounds.get(int((lat + 90) * 4), ()):
                if abs(lat - y) <= dy and abs((lon - x + 180) % 360 - 180) <= dx:
                    if distance((x, y), point) <= 10500:
                        nearby[station_id].add(id)
                        if abs(lat - y) <= 0.004 and abs((lon - x + 180) % 360 - 180) <= 0.004 / cos(radians(y)):
                            anchor_pool[station_id].add(node)

    event, boston_nodes = boston_route(args.boston_ways)
    stop_index = next(i for i, row in enumerate(boston_nodes['north']) if row[0] == 2702922008)
    route_stop = boston_nodes['north'][stop_index]
    portland_point = route_stop[1:][::-1]
    anchors, station_points = {}, {}
    features, catalog = [], []
    for station in stations:
        id = station['id']
        card = cards[id]
        frame = card['frame']
        origin = list(reversed(frame['origin']))
        is_fictional = card['resolved']['method'] == 'table-fallback' and not card['rails']
        select = station_candidates(station, card, graph, nodes, markers, anchor_pool[id])
        physical = None
        if select:
            _, offset, ident = select[0]
            physical = {'node': ident, 'lonLat': nodes[ident][:2], 'offsetFromFrameM': round(offset, 2),
                        'status': 'osm-anchor-candidate', 'platformVerified': False}
            anchors[id] = ident
        if id == 'boston-south':
            # This is the existing in-game track-4 frame and is separate from
            # the rounded global atlas label. Never import the retired rail.
            arch = read(REFS / 'arch/boston-south.arch.json')
            origin = list(reversed(arch['origin']))
            frame = {**frame, 'origin': arch['origin'], 'travelBearingDeg': arch['travelBearingDeg']}
            launch, fork_fit = model_departure(origin, frame['travelBearingDeg'], event, boston_nodes)
            physical = {'node': None, 'lonLat': launch[0], 'status': 'existing-track-4-frame', 'platformVerified': True}
            event['bostonForkPlanResidualM'] = fork_fit
            anchors.pop(id, None)
        if id == 'portland-me':
            physical = {'node': route_stop[0], 'lonLat': portland_point, 'status': 'r2-real-terminal',
                        'platformVerified': False, 'offsetFromFrameM': round(distance(origin, portland_point), 2)}
            anchors.pop(id, None)
            if route_stop[0] in graph and distance(portland_point, nodes[route_stop[0]]) < 0.05:
                anchors[id] = route_stop[0]
        station_points[id] = physical['lonLat'] if physical else origin
        rail, junctions = archive_ways(nearby[id], ways, nodes, markers, origin, frame['travelBearingDeg'])
        entity = {**station, 'stationFrame': frame, 'referenceResolved': card['resolved'],
                  'stationInterface': physical, 'mappedRadiusM': card['radiusM'],
                  'topologySearchRadiusM': 10500, 'counts': {'tracks': None, 'platforms': None, 'faces': None},
                  'countQuality': 'unknown', 'mappedWayCount': len(card['rails']),
                  'mappedPlatformFeatureCount': len(card['station']['platforms']), 'topologyWays': len(rail),
                  'topologyJunctionCandidates': len(junctions)}
        arch_file = REFS / 'arch' / (id + '.arch.json')
        if arch_file.exists():
            arch = read(arch_file)
            entity['counts'] = {'tracks': arch.get('realTrackCount'), 'platforms': arch.get('realPlatformCount'), 'faces': None}
            if any(v is not None for v in entity['counts'].values()):
                entity['countQuality'] = 'repository-station-card'
                entity['countSource'] = str(arch_file.relative_to(ROOT))
        if is_fictional:
            entity['siteStatus'] = 'game-anchor-no-track-in-card'
        else:
            entity['siteStatus'] = 'mapped-reference'
        if id == 'zurich-hb' and entity['countQuality'] != 'unknown':
            entity['countScope'] = 'Surface hall tracks 3–18 only; underground groups are outside this count.'
        if id == 'boston-south':
            entity['template'] = None
            entity['counts'] = {'tracks': 13, 'platforms': 8, 'faces': None}
            entity['countQuality'] = 'official-document'
            entity['countScope'] = 'Existing South Station Terminal in MassDOT 2016 Appendix E.'
            entity['countSource'] = 'https://www.mass.gov/doc/appendix-e-rail-operations-analysis-technical-report/download'
        if id == 'shanghai-hongqiao':
            entity['counts'] = {'tracks': 30, 'platforms': 16, 'faces': None}
            entity['countQuality'] = 'official-document'
            entity['countScope'] = 'Railway station area, excluding metro. Published 2024-12-23.'
            entity['countSource'] = 'https://hznews.hangzhou.com.cn/chengshi/content/2024-12/23/content_8829948.htm'
        local_line = REFS / 'osm' / (id + '.line.json')
        yard = {'schemaVersion': 1, 'station': entity, 'attribute': CREDIT,
                'map': {key: card.get(key) for key in ('station', 'rails', 'roads', 'buildings', 'water', 'green')},
                'mapFrame': card['frame'], 'mapSource': {k: card[k] for k in ('osmDataTimestamp', 'endpoint', 'fetched')},
                'osmWays': rail, 'junctions': junctions, 'localLinePlan': read(local_line) if local_line.exists() else None}
        if id in ('zurich-hb', 'shanghai-hongqiao'):
            # Candidate running lines are separate from the original unmodified ways.
            yard['runningLineSampleColumns'] = ['alongM', 'leftM', 'railHeightM', 'leftVectorAlong', 'leftVectorLeft']
            yard['runningLineSamples'] = [
                {'way': r['osmWay'], 'samples': tangent_sample(r['rawAlongLeftM'])}
                for r in rail
                if r['tags'].get('railway') == 'rail' and not r['tags'].get('service')
                and any(hypot(*p) <= 1200 for p in r['rawAlongLeftM'])
            ]
        location = f'stations/{id}.json.gz'
        write(OUT / location, yard)
        entity['path'] = location
        catalog.append(entity)
        features.append(feature(id, {'type': 'Point', 'coordinates': list(station_points[id])},
                                {'name': station['name'], 'stationNumber': station['number'], 'stationData': location,
                                 'gameAnchor': station['gameAnchor'], 'stopS': station['stopS']}))
    write(OUT / 'map.geojson.gz', collection(features))
    print(f'Station union: {len(catalog)} items', flush=True)

    write(OUT / 'boston-portland.json.gz', event)
    station_snapshot = args.boston_stations.read_bytes()
    assert sha256(station_snapshot).hexdigest() == '84bffa5bf7e08512f0d3e99ab723ef24ece2a5b26e0787ae1c20dcfebd68b2ce'
    write(OUT / 'boston-portland-stations.json.gz', {
        'scope': '32 route-local mapped station places, separate from the 190 global stop IDs',
        'date': '2026-12-23',
        'sources': ['https://cdn.mbta.com/MBTA_GTFS.zip', 'https://www.openstreetmap.org/relation/4743492/history'],
        'osmAttribution': CREDIT, 'inputSha256': sha256(station_snapshot).hexdigest(),
        'chainage': 'journey is global for R2 from lounge 0; d tracks the current oriented leg',
        'stations': json.loads(station_snapshot)
    })
    # Link the existing South Station departure to the mapped fork only as a
    # separate model-backed candidate. R2 itself has exact way identities.
    outline = [*launch, *[p[1:][::-1] for p in boston_nodes['common']],
               *[p[1:][::-1] for p in boston_nodes['west'][1:]],
               *[p[1:][::-1] for p in reversed(boston_nodes['west'][
                   next(i for i, row in enumerate(boston_nodes['west']) if row[0] == 1014142285):-1])],
               *[p[1:][::-1] for p in boston_nodes['north'][1:stop_index + 1]]]
    regional_available = {p.name.removesuffix('.opl.gz') for p in cache.glob('*.opl.gz')}
    used_ways = set()
    narn_path = OUT / 'narn/north-america.geojson.gz'
    narn_ids = set()
    if narn_path.exists():
        from gzip import decompress
        narn_ids = {f['id'] for f in json.loads(decompress(narn_path.read_bytes()))['features']}
    route, route_features = [], []
    for leg in legs:
        a, b = leg['from'], leg['to']
        id = a + '--' + b
        kind, parts, event_ref, control = 'unverified-design-link', None, None, None
        if (a, b) == ('providence', 'boston-south'):
            kind, geometry = 'explicit-transfer', None
            event_ref = 'Providence stop; manually board Boston South Track 4. No retired through-running rail.'
        elif (a, b) == ('boston-south', 'portland-me'):
            kind, geometry, event_ref = 'prototype-mixed', lines(split_dateline(outline)), 'boston-portland.json.gz'
        elif a in anchors and b in anchors and (
            leg['gameLabel'] == 'real-osm' or leg['gameSpecialLink'] == 'Eurostar Channel Tunnel'
        ):
            max_length = max(leg['gameLengthM'] * 2, distance(station_points[a], station_points[b]) * 2 + 15000)
            if (a, b) == ('zurich-hb', 'sargans') and WIEDIKON_STOP in graph:
                toward_wiedikon = path(nodes, markers, ways, graph, anchors[a], WIEDIKON_STOP, 5000)
                toward_sargans = path(nodes, markers, ways, graph, WIEDIKON_STOP, anchors[b], max_length)
                if toward_wiedikon and toward_sargans:
                    behind = toward_wiedikon[-1][1][-2]
                    ahead = toward_sargans[0][1][1]
                    assert turn(nodes[behind], nodes[WIEDIKON_STOP], nodes[ahead]) <= radians(65)
                    parts, control = toward_wiedikon + toward_sargans, WIEDIKON_STOP
                    event_ref = 'Surface Track 9 mapped candidate via Wiedikon Track 2; existing game stop untouched.'
            else:
                parts = path(nodes, markers, ways, graph, anchors[a], anchors[b], max_length)
            geometry = None
            if parts:
                kind = 'mapped-rail-candidate'
                used_ways.update(abs(signed) for signed, _ in parts)
                coordinates = [nodes[n][:2] for i, (_, ns) in enumerate(parts) for n in ns[int(i > 0):]]
                geometry = lines(split_dateline(coordinates))
        else:
            geometry = None
        if geometry is None and kind != 'explicit-transfer':
            if leg['gameLabel'] == 'wilderness-overland' or (
                leg['gameLabel'] == 'subsea-tunnel' and leg['gameSpecialLink'] != 'Eurostar Channel Tunnel'
            ):
                kind = 'fictional-game-link'
            interior = [p for segment in leg['gameAtlas'] for p in segment[1:-1]]
            geometry = lines(split_dateline([station_points[a], *interior, station_points[b]]))
        record = {'id': id, 'from': a, 'to': b, 'kind': kind, 'routeIndex': leg['index'],
                  'gameLengthM': leg['gameLengthM'], 'gameLabel': leg['gameLabel'],
                  'gameSpecialLink': leg['gameSpecialLink'], 'fromPoint': station_points[a],
                  'toPoint': station_points[b], 'fromNode': anchors.get(a) if parts else None,
                  'toNode': anchors.get(b) if parts else None, 'osmParts': parts, 'detail': event_ref,
                  'requiredControlNode': control,
                  'officialCorridorPath': 'narn/north-america.geojson.gz' if id in narn_ids else None}
        route.append(record)
        route_features.append(feature(id, geometry, {k: record[k] for k in ('from','to','kind','routeIndex')}))
        if parts:
            print('Mapped', id, len(parts), flush=True)
    transitions = []
    for i, entering in enumerate(route):
        departing = route[(i + 1) % len(route)]
        if entering['osmParts'] and departing['osmParts']:
            incoming = entering['osmParts'][-1][1]
            outgoing = departing['osmParts'][0][1]
            same_node = incoming[-1] == outgoing[0]
            angle = turn(nodes[incoming[-2]], nodes[incoming[-1]], nodes[outgoing[1]]) if same_node else None
            action = 'review-platform-connection'
            if same_node:
                if incoming[-2] == outgoing[1]:
                    action = 'change-ends-on-shared-track'
                elif angle <= radians(65):
                    action = 'mapped-continuation'
            transitions.append({'station': entering['to'], 'fromLeg': entering['id'], 'toLeg': departing['id'],
                                'arrivalNode': incoming[-1], 'departureNode': outgoing[0], 'action': action,
                                'turnAngleDeg': round(angle * 180 / 3.141592653589793, 2) if angle is not None else None})
    write(OUT / 'routes.geojson.gz', collection(route_features))
    write(OUT / 'route-graph.json.gz', {
        'legs': route, 'stationTransitions': transitions, 'ways': {k: {'nodes': ways[k].nodes, 'version': ways[k].version,
                                   'tags': ways[k].tags, 'source': ways[k].source} for k in sorted(used_ways)},
        'nodes': {k: nodes[k][:2] for k in sorted({n for k in used_ways for n in ways[k].nodes if n in nodes})}
    })

    payloads = {str(p.relative_to(OUT)): {'size': p.stat().st_size, 'sha256': sha256(p.read_bytes()).hexdigest()}
                for p in sorted(OUT.rglob('*.gz'))}
    manifest = {
        'schemaVersion': 1, 'baseline': BASELINE, 'crs': WGS84, 'attribution': CREDIT,
        'stationCount': len(catalog), 'legCount': len(route), 'coverageByLeg': Counter(r['kind'] for r in route),
        'independentLayers': {'zurich-hb': 'swiss/zurich-hb-axis.json.gz',
                              **({'northAmerica': 'narn/north-america.geojson.gz'} if narn_ids else {})},
        'officialCorridorCount': len(narn_ids),
        'officialOnlyCorridorCount': sum(r['kind'] == 'unverified-design-link' and r['id'] in narn_ids for r in route),
        'transitionCoverage': Counter(t['action'] for t in transitions),
        'sources': [source_record(s, cache) for s in sorted(regional_available)],
        'stations': [{k: v for k, v in s.items() if k != 'template'} for s in catalog],
        'files': payloads
    }
    write(OUT / 'manifest.json', manifest)
    print('Done:', manifest['coverageByLeg'], 'payload bytes', sum(x['size'] for x in payloads.values()), flush=True)


if __name__ == '__main__':
    main()
