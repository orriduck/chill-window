"""Read tagged ways and their exact node identities from osmium OPL snapshots."""
from collections import defaultdict
from dataclasses import dataclass
from gzip import open as gzopen
from heapq import heappop, heappush
from math import asin, atan2, cos, hypot, radians, sin, sqrt
import re

RADIUS = 6_371_000
DEG_M = RADIUS * radians(1)
ESCAPE = re.compile(r'%([0-9a-fA-F]+)%')
WAY_FIELDS = set('railway usage service gauge tracks electrified frequency voltage maxspeed maxspeed:forward maxspeed:backward bridge tunnel cutting embankment layer level one-way oneway railway:direction railway:bidirectional access railway:preferred_direction railway:track_ref ref name construction'.split())
NODE_FIELDS = set('railway railway:switch public_transport train railway:ref ref local_ref uic_ref name name:en name:zh layer level'.split())


def undelimit(value):
    return ESCAPE.sub(lambda match: chr(int(match[1], 16)), value)


def tags(field, whitelist):
    result = {}
    for item in field[1:].split(','):
        key, _, value = item.partition('=')
        if key in whitelist:
            result[key] = undelimit(value)
    return result


def longitude_delta(a, b):
    return (b - a + 180) % 360 - 180


def distance(a, b):
    lng = radians(longitude_delta(a[0], b[0]))
    lat = radians(b[1] - a[1])
    v = sin(lat / 2) ** 2 + cos(radians(a[1])) * cos(radians(b[1])) * sin(lng / 2) ** 2
    return 2 * RADIUS * asin(min(1, sqrt(v)))


def plane(a, b):
    return longitude_delta(a[0], b[0]) * DEG_M * cos(radians(a[1])), (b[1] - a[1]) * DEG_M


def turn(a, b, c):
    ax, ay = plane(b, a)
    cx, cy = plane(b, c)
    return abs(atan2(ay * cx - ax * cy, -ax * cx - ay * cy))


@dataclass
class Way:
    version: int
    timestamp: str
    source: str
    nodes: list
    tags: dict


def load(cache):
    nodes, markers, ways = {}, {}, {}
    for source in sorted(cache.glob('*.opl.gz')):
        region = source.name.removesuffix('.opl.gz')
        if not (cache / (region + '.timestamp')).is_file():
            continue
        with gzopen(source, 'rt') as lines:
            for line in lines:
                ent = line.split()
                object_id = int(ent[0][1:])
                version = int(ent[1][1:])
                if ent[0][0] == 'n':
                    point = float(ent[-2][1:]), float(ent[-1][1:])
                    old = nodes.get(object_id)
                    if old is None or version > old[2]:
                        nodes[object_id] = (*point, version)
                    elif version == old[2] and old[:2] != point:
                        raise ValueError(f'OSM node {object_id} differs at the same version')
                    if len(ent[7]) > 1:
                        data = tags(ent[7], NODE_FIELDS)
                        if data:
                            markers[object_id] = (version, data)
                elif ent[0][0] == 'w':
                    old = ways.get(object_id)
                    if old and old.version >= version:
                        continue
                    data = tags(ent[7], WAY_FIELDS)
                    ids = [int(n[1:]) for n in ent[8][1:].split(',') if n]
                    if len(ids) >= 2:
                        ways[object_id] = Way(version, ent[4][1:], region, ids, data)
        print(f'OSM {region}: {len(nodes):,} nodes, {len(ways):,} ways', flush=True)
    return nodes, markers, ways


def gauges(t):
    return set(t.get('gauge', '').split(';')) - {''}


def directions(t):
    direct = t.get('railway:direction', t.get('oneway', ''))
    return direct not in ('backward', '-1'), direct not in ('forward', 'yes', '1')


def neighbors(nodes, ways):
    graph = defaultdict(list)
    for ident, way in ways.items():
        t = way.tags
        if t.get('railway') != 'rail' or t.get('service') in ('yard', 'spur') or t.get('access') == 'no':
            continue
        forward, backward = directions(t)
        for a, b in zip(way.nodes, way.nodes[1:]):
            if a == b or a not in nodes or b not in nodes:
                continue
            length = distance(nodes[a], nodes[b])
            if length < 0.01:
                continue
            if forward:
                graph[a].append((b, ident, length))
            if backward:
                graph[b].append((a, -ident, length))
    return graph


def path(nodes, markers, ways, graph, start, finish, maximum):
    """A* with direction-bearing states. A point coincidence never joins ways."""
    if start == finish:
        return None
    initial = (start, 0, 0)
    costs, parents = {initial: 0.0}, {}
    queue = [(distance(nodes[start], nodes[finish]), 0.0, initial)]
    end = None
    while queue:
        score, cost, state = heappop(queue)
        if score > maximum:
            return None
        a, previous, inbound = state
        if cost != costs[state]:
            continue
        if a == finish:
            end = state
            break
        for b, signed, length in graph.get(a, ()):
            if b == previous:
                continue
            if inbound and abs(inbound) != abs(signed):
                old, new = ways[abs(inbound)].tags, ways[abs(signed)].tags
                if markers.get(a, (None, {}))[1].get('railway') == 'railway_crossing':
                    if turn(nodes[previous], nodes[a], nodes[b]) > radians(12):
                        continue
                if gauges(old) and gauges(new) and not gauges(old) & gauges(new):
                    continue
            if inbound and turn(nodes[previous], nodes[a], nodes[b]) > radians(65):
                continue
            nxt = (b, a, signed)
            alt = cost + length
            if alt < costs.get(nxt, maximum):
                costs[nxt], parents[nxt] = alt, state
                heappush(queue, (alt + distance(nodes[b], nodes[finish]), alt, nxt))
    if end is None:
        return None
    steps = []
    while end != initial:
        steps.append((end[2], end[1], end[0]))
        end = parents[end]
    parts = []
    for signed, a, b in reversed(steps):
        if parts and signed == parts[-1][0]:
            parts[-1][1].append(b)
        else:
            parts.append([signed, [a, b]])
    return parts


def frame_xy(origin, bearing, point):
    east, north = plane(origin, point)
    b = radians(bearing)
    return east * sin(b) + north * cos(b), -east * cos(b) + north * sin(b)


def tangent_sample(geometry, step=2):
    samples = []
    for i, ((a, l), (b, r)) in enumerate(zip(geometry, geometry[1:])):
        length = hypot(b - a, r - l)
        if length < 0.001:
            continue
        n = max(1, int(-(-length // step)))
        # [along,left,height,leftAxisAlong,leftAxisLeft], surveyed height is
        # supplied by a separate source layer. Keep horizontal normals here.
        normal = ((l - r) / length, (b - a) / length)
        for j in range(n):
            samples.append([round(a + (b - a) * j / n, 3), round(l + (r - l) * j / n, 3),
                            None, round(normal[0], 6), round(normal[1], 6)])
        if i == len(geometry) - 2:
            samples.append([round(b, 3), round(r, 3), None, round(normal[0], 6), round(normal[1], 6)])
    return samples
