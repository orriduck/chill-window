"""Project the window-side switches from the same rails.osm as providence.py."""
import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).parent
AZ = math.radians(20.321733)
LAT = 42.3502374973


def local(node):
    scale = 6371008.8 * math.pi / 180
    east = (float(node.get('lon')) + 71.0559364384) * scale * math.cos(math.radians(LAT))
    north = (float(node.get('lat')) - LAT) * scale
    return round(north * math.cos(AZ) + east * math.sin(AZ), 3), round(north * math.sin(AZ) - east * math.cos(AZ), 3)


def paths(filename):
    model = json.loads((HERE / 'track4.json').read_text())
    data = ET.parse(filename)
    nodes = {int(n.get('id')): local(n) for n in data.findall('node')}
    ways = {int(w.get('id')): [int(n.get('ref')) for n in w.findall('nd')] for w in data.findall('way')
            if w.find("tag[@k='railway'][@v='rail']") is not None}

    def path(ids, first, last):
        refs = []
        for i in ids:
            part = ways[abs(i)][::1 if i > 0 else -1]
            if refs and part[0] != refs[-1]:
                raise ValueError(f'Disconnected way {i}')
            refs += part[1:] if refs else part
        if (refs[0], refs[-1]) != (first, last):
            raise ValueError(f'Changed switch or limit in {ids}')
        return [nodes[k] for k in refs]

    for ids, switch in [([93191162], 636825737), ([-321755178], 7012717215)]:
        points = path(ids, 636825738, switch)
        # Snap only the common node to the fitted running rail.
        z, x = points[-1]
        a, b = next((a, b) for a, b in zip(model, model[1:]) if a[0] >= z >= b[0])
        t = (z - a[0]) / (b[0] - a[0])
        tip = [round(v + (w - v) * t, 3) for v, w in zip(a[:3], b[:3])]
        if abs(x - tip[1]) > .25:
            raise ValueError('Crossing no longer meets the platform fit')
        yield [[z, x, 0] for z, x in points[:-1]] + [tip]

    # Track 5 and the moves to and from it belong to the train. Continue
    # the branches on the other side of the throat only along mapped edges.
    # No continuation beyond the common 740 m cross-section.
    fan = [749953338, 749953343, 682303946, 85317999, 85318029, 479781801,
           795418957, 321773613, 749953342, 85317982, 1208612069, 85318015,
           1021592978, 749953339, 321807295, 321807293,
           321807299, 321807298, 321755177, 88956079, 321773609, 749953344]
    for way in fan:
        rows = []
        for node in ways[way]:
            z, x = nodes[node]
            # The fan follows the rise of the fitted station apron. Beyond
            # the last fitted section retain its height on both departures.
            height = min(model, key=lambda q: abs(q[0]-z))[2]
            rows.append([z, x, round(height, 3)])
        yield rows


if __name__ == '__main__':
    (HERE / 'throat.json').write_text('[\n' + ',\n'.join(json.dumps(p, separators=(',', ':')) for p in paths(sys.argv[1])) + '\n]\n')
