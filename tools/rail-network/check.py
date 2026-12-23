"""Check payloads, station identities, and each mapped path against its signed ways."""
from collections import Counter
from gzip import decompress
from hashlib import sha256
import json
from pathlib import Path
import sys

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'data/rail-network'


def read(name):
    file = OUT / name
    content = file.read_bytes()
    return json.loads(decompress(content) if file.suffix == '.gz' else content)


def ll(point):
    assert len(point) == 2 and -180 <= point[0] <= 180 and -90 <= point[1] <= 90


manifest = read('manifest.json')
entries = manifest['files']
assert set(entries) == {str(p.relative_to(OUT)) for p in OUT.rglob('*.gz')}
for name, metadata in entries.items():
    data = (OUT / name).read_bytes()
    assert len(data) == metadata['size'] and sha256(data).hexdigest() == metadata['sha256'], name

stations = {s['id']: s for s in manifest['stations']}
map_features = {f['id']: f for f in read('map.geojson.gz')['features']}
route_features = {f['id']: f for f in read('routes.geojson.gz')['features']}
assert len(stations) == len(map_features) == manifest['stationCount']
assert set(stations) == set(map_features)

yard_sources = Counter()
for id, station in stations.items():
    ll(station['gameAnchor'])
    ll(map_features[id]['geometry']['coordinates'])
    yard = read(station['path'])
    assert yard['station']['id'] == id
    assert yard['station']['stopS'] == station['stopS']
    assert yard['station']['stationFrame'] == station['stationFrame']
    assert yard['station']['topologyWays'] == len(yard['osmWays'])
    assert len(yard['junctions']) == station['topologyJunctionCandidates']
    if yard['osmWays']:
        yard_sources['osm-node-ways'] += 1
    if yard['localLinePlan']:
        yard_sources['existing-local-trace'] += 1
    way_nodes = {}
    for way in yard['osmWays']:
        assert way['startNode'] == way['nodeIds'][0] and way['endNode'] == way['nodeIds'][-1]
        assert len(way['rawAlongLeftM']) == len(way['nodeIds']) == len(way['nodeLonLat'])
        for point in way['nodeLonLat']:
            ll(point)
        way_nodes[way['osmWay']] = set(way['nodeIds'])
    for junction in yard['junctions']:
        ll(junction['lonLat'])
        for way, neighbor in junction['arms']:
            assert junction['node'] in way_nodes[way] and neighbor in way_nodes[way], (id, junction)
    if station['countQuality'] != 'unknown':
        yard_sources['one-or-more-sourced-counts'] += 1

audit_name = manifest['independentLayers'].get('stationAerialCountAudit')
if audit_name:
    audit = read(audit_name)
    rows = audit['counts']
    assert set(rows) <= set(stations)
    assert len(rows) == manifest['aerialStationAudit']['reviewed']
    observed = 0
    for id, row in rows.items():
        brief = stations[id]['aerialCounts']
        assert brief['path'] == audit_name and brief['status'] == row['reviewStatus']
        assert brief['platforms'] == row['platformsObserved']
        assert brief['platformAdjacentTracks'] == row['platformAdjacentTracksObserved']
        assert row['facilityTrackCount'] is None
        ll(row['imageReview']['anchorLonLat'])
        assert row['imageReview']['nativeResolutionM'] > 0
        if row['reviewStatus'] == 'observed-passenger-layout':
            observed += 1
            assert row['platformsObserved'] > 0 and row['platformAdjacentTracksObserved'] > 0
            card = read(stations[id]['path'])['map']
            rail_ids = {int(r['id'].split('/')[-1]) for r in card['rails'] if r['kind'] == 'rail'}
            platform_ids = {int(p['id'].split('/')[-1]) for p in card['station']['platforms']}
            assert set(row['adjacentOsmWaysConfirmed']) <= rail_ids, id
            assert set(row['platformOsmFeatures']) <= platform_ids, id
            section = row['openCrossSection']
            if section:
                assert section['tracksObserved'] == len(set(section['correspondingOsmWays']))
                assert set(section['correspondingOsmWays']) <= rail_ids, id
        else:
            assert row['reviewStatus'] == 'unresolved'
            assert row['platformsObserved'] is None and row['platformAdjacentTracksObserved'] is None
    assert manifest['aerialStationAudit']['observed'] == observed
    assert manifest['aerialStationAudit']['unresolved'] == len(rows) - observed

graph = read('route-graph.json.gz')
routes = graph['legs']
assert len(routes) == len(route_features) == manifest['legCount']
assert Counter(route['kind'] for route in routes) == manifest['coverageByLeg']
assert {route['from'] for route in routes} == set(stations)
for i, route in enumerate(routes):
    id = route['id']
    assert route['to'] == routes[(i + 1) % len(routes)]['from']
    assert route['routeIndex'] == i
    assert [stations[route['from']]['number'], stations[route['to']]['number']] == [i + 1, (i + 1) % len(routes) + 1]
    feature = route_features[id]
    a, b = route['from'], route['to']
    assert route['fromPoint'] == map_features[a]['geometry']['coordinates'], id
    assert route['toPoint'] == map_features[b]['geometry']['coordinates'], id
    if route['kind'] == 'explicit-transfer':
        assert feature['geometry'] is None and (a, b) == ('providence', 'boston-south')
        continue
    geom = feature['geometry']
    segments = [geom['coordinates']] if geom['type'] == 'LineString' else geom['coordinates']
    assert segments[0][0] == route['fromPoint'] and segments[-1][-1] == route['toPoint'], id
    for segment in segments:
        assert len(segment) >= 2
        for p in segment:
            ll(p)
        for p, q in zip(segment, segment[1:]):
            assert abs(p[0] - q[0]) <= 180, id
    if route['kind'] != 'mapped-rail-candidate':
        assert route['osmParts'] is None
        continue
    endpoint = route['fromNode']
    expected_points = []
    for signed, nodes in route['osmParts']:
        way = graph['ways'][str(abs(signed))]['nodes']
        ordered = way if signed > 0 else way[::-1]
        size = len(nodes)
        assert nodes[0] == endpoint and size >= 2, id
        assert any(ordered[j:j + size] == nodes for j, node in enumerate(ordered) if node == nodes[0]), (id, signed)
        endpoint = nodes[-1]
        expected_points.extend(graph['nodes'][str(n)] for n in nodes[bool(expected_points):])
    assert endpoint == route['toNode'], id
    assert len(segments) == 1 and segments[0] == expected_points, id

boston = read('boston-portland.json.gz')
assert boston['bostonForkPlanResidualM'] < 0.1
assert boston['westStopNoseNode'] == 1014141476 and boston['arrivalNode'] == 2702922008
assert [boston['changeEnds'], boston['leaveWestOnSharedRailToNode']] == [True, 1014142285]
assert stations['boston-south']['stationInterface']['status'] == 'existing-track-4-frame'
assert stations['portland-me']['stationInterface']['node'] == 2702922008
r2 = read('boston-portland-stations.json.gz')
assert len(r2['stations']) == 32
assert all(a['journey'] <= b['journey'] for a, b in zip(r2['stations'], r2['stations'][1:]))
assert all(t['arrivalNode'] == t['departureNode'] for t in graph['stationTransitions'])
assert Counter(t['action'] for t in graph['stationTransitions']) == manifest['transitionCoverage']
narn_name = manifest['independentLayers'].get('northAmerica')
if narn_name:
    narn = read(narn_name)
    arcs = read('narn/arcs.json.gz')['arcs']
    assert len(narn['features']) == manifest['officialCorridorCount']
    assert len(narn['features']) == sum(bool(route['officialCorridorPath']) for route in routes)
    assert narn['arcCount'] == len(arcs)
    for feature in narn['features']:
        props = feature['properties']
        prev = props['fromInterface']['fraNode']
        for signed in props['signedFraArcs']:
            edge = arcs[str(abs(signed))]
            details = edge['properties']
            start, end = details['FRFRANODE'], details['TOFRANODE']
            if signed < 0:
                start, end = end, start
            assert prev == start, feature['id']
            prev = end
        assert prev == props['toInterface']['fraNode'], feature['id']
swiss = read('swiss/zurich-hb-axis.json.gz')
assert swiss['verticalCrs'] == 'EPSG:5728' and swiss['horizontalCrs'] == 'EPSG:2056'
assert len(swiss['axes']) > 100
profile_name = manifest['independentLayers'].get('zurichWiedikonSargansProfile')
if profile_name:
    profile = read(profile_name)
    assert profile['bufferNode'] == 1234117983 and profile['wiedikonNode'] == 1270323051
    assert profile['terminalGameStopS'] == stations['zurich-hb']['stopS']
    assert profile['frame'] == stations['zurich-hb']['stationFrame']
    assert profile['verticalCrs'] == 'EPSG:5728'
    last = -1
    for row in profile['samples']:
        chainage, *_, height, way, quality, offset, axis, year = row
        assert chainage > last
        if quality == 'interpolated-official-axis':
            assert axis and height is not None and 0 <= offset <= profile['criteria']['axisOffsetMaxM']
        else:
            assert height is None and axis is None
        last = chainage
    assert profile['matchCounts']['0-3000m']['interpolated-official-axis'] > 500
print(json.dumps({'stations': len(stations), 'legs': len(routes), 'legCoverage': manifest['coverageByLeg'],
                  'yardCoverage': yard_sources, 'checksummedFiles': len(entries)}, indent=2))
