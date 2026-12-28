"""Reapply local bridge and river surveys after legcrossings.py and legtowns.py.

Run python3 tools/station-refs/empireGrades.py. The frozen line files contain
the mapped paths. Change only the vertical samples, bank widths and common
abutments below. The centre keys are *survey* metres, before game stretching.
"""
import base64
import json
import re
import struct

from line import load_line, output


def grade(x, profile):
    for (a, ha), (b, hb) in zip(profile, profile[1:]):
        if x <= b:
            return ha + (hb - ha) * max(0, x - a) / (b - a)
    return profile[-1][1]


def crossings(name):
    path = output(name, 'crossings')
    text = path.read_text()
    cfg = load_line(name)['crossings']
    surveys = {m: (kind, axis, points) for centres, kind, axis, points in cfg['surveyGrades']
               for m in centres}
    spans = {m: (a, b) for centres, a, b in cfg.get('sharedAbutments', []) for m in centres}
    widths = dict(cfg.get('channelWidths', []))
    if 'alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,' not in text:
        raise ValueError(f'Check the crossing units for {name}')
    first = float(text.split('firstM: ')[1].split(',')[0])
    data = text.split("data: '")[1].split("'")[0]
    raw = bytearray(base64.b64decode(data))
    # legcrossings.encode stores an absolute first height, then signed
    # decimetre steps. Keep all plan coordinates and deck indices intact.
    i, past = 0, first
    while i < len(raw):
        n, mid = raw[i + 3:i + 5]
        delta, right = struct.unpack_from('<Hh', raw, i + 9)
        past += delta / 2
        points = [(past, right / 2)]
        for j in range(n - 1):
            dx, dy = struct.unpack_from('bb', raw, i + 15 + 3*j)
            x, y = points[-1]
            points.append((x + dx / 2, y + dy / 2))
        m = points[mid][0]
        actual = ('over', 'under', 'level', 'water')[raw[i] & 3]
        if (m in spans and actual != 'under') or (m in widths and actual != 'water'):
            raise ValueError(f'Opening changed at {m} m')
        if m in spans:
            a, b = spans.pop(m)
            struct.pack_into('bb', raw, i + 7, round(2 * (a - m)), round(2 * (b - m)))
        if m in widths:
            raw[i + 2] = round(2 * widths.pop(m))  # half width in quarter metres
        if m in surveys:
            kind, axis, profile = surveys.pop(m)
            if actual != kind:
                raise ValueError(f'Crossing changed at {m} m')
            column = ('along', 'right').index(axis)
            h = struct.unpack_from('<h', raw, i + 13)[0]
            heights = []
            for j, point in enumerate(points):
                if j:
                    h += struct.unpack_from('b', raw, i + 14 + 3*j)[0]
                x = point[column]
                heights.append(round(10 * grade(x, profile)) if profile[0][0] <= x <= profile[-1][0] else h)
            struct.pack_into('<h', raw, i + 13, heights[0])
            for j, (a, b) in enumerate(zip(heights, heights[1:])):
                struct.pack_into('b', raw, i + 17 + 3*j, b - a)
        i += 15 + 3 * (n - 1)
    if surveys or spans or widths:
        raise ValueError(f'Recheck changed map at {list(surveys)}, {list(spans)}, {list(widths)}')
    text = text.replace(data, base64.b64encode(raw).decode())
    for key in ('aprons', 'skewPierClearance', 'columnBents', 'roadGrades'):
        text = re.sub(f'^  {key}: .*\n', '', text, flags=re.M)
        if key in cfg:
            text = text.replace('  piers:', f'  {key}: {json.dumps(cfg[key])},\n  piers:')
    path.write_text(text)


def rivers(name, start, end):
    """Join consecutive OSM ways at a shared vertex to avoid overlapping end caps."""
    path = output(name, 'rivers')
    header, data = path.read_text().split(' = ')
    rows = json.loads(data)
    if name == 'syracuse-albany':
        # Mohawk arm at Rome and main river alongside Old Station Road.
        for arm in rows:
            if min(arm[1::2]) == 65620:
                arm[0] = 13
        (row,) = [r for r in rows if min(r[1::2]) == 144982]
        row[0] = 42
        # The river widens again before the bend. Split on the mapped
        # vertex, preserving every edge and the downstream width.
        if row[-2] != 146701:
            i = next(j for j in range(1, len(row), 2) if row[j:j + 2] == [146701, 121])
            rows.insert(rows.index(row) + 1, [55.0, *row[i:]])
            del row[i + 2:]
    reach = [r for r in rows if start <= min(r[1::2]) and max(r[1::2]) <= end]
    for r in reach:
        while r in rows:
            nxt = next((q for q in reach if q is not r and q in rows
                        and q[0] == r[0] and q[1:3] == r[-2:]), None)
            if nxt is None:
                break
            r.extend(nxt[3:])
            rows.remove(nxt)
    path.write_text(header + ' = ' + json.dumps(rows, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    for line, lo, hi in [('erie-buffalo', 21462, 22126), ('syracuse-albany', 65620, 65866)]:
        crossings(line)
        rivers(line, lo, hi)
