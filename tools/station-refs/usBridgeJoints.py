"""Reapply the Chicago and New London bridge joints after a window bake.

These are local edits to the frozen OSM lines, like empireGrades.py. Coordinates
below are survey metres. Reject a changed source instead of moving a nearby way.
"""
import base64
import re
import struct

from line import output


def payload(text):
    if 'alongM: 0.5, sideM: 0.5' not in text:
        raise ValueError("Check road encoding units")
    raw = base64.b64decode(text.split("data: '")[1].split("'")[0])
    return float(text.split('firstM: ')[1].split(',')[0]), bytearray(raw)


def replace(text, raw):
    return re.sub("data: '[^']+'", "data: '" + base64.b64encode(raw).decode() + "'", text)


def chicago_decks(text):
    if 'heightM: 0.1, halfM: 0.25' not in text:
        raise ValueError("Check deck encoding units")
    past, raw = payload(text)
    required = {3609.5, 3626, 11226.5}
    i = 0
    while i < len(raw):
        count, mid = raw[i + 3:i + 5]
        dp, side = struct.unpack_from('<Hh', raw, i + 9)
        past += dp / 2
        points = [(past, side / 2)]
        end = i + 15 + 3 * (count - 1)
        for j in range(i + 15, end, 3):
            dx, dy = struct.unpack_from('bb', raw, j)
            x, y = points[-1]
            points.append((x + dx / 2, y + dy / 2))
        centre = points[mid][0]
        if centre in required:
            required.remove(centre)
            if raw[i] & 3:
                raise ValueError(f"Expected overpass at {centre}")
            if centre == 11226.5:
                # Join the next mapped elevated path segment over 63rd Street.
                if raw[i + 1] != 11 or points[:3] != [(11233, 13), (11226.5, 0), (11220, -13)]:
                    raise ValueError("Check 63rd Street path")
                if count == 3:
                    raw[end:end] = struct.pack('bbb', -13, -25, 0)
                    raw[i + 3] = 4
                    raw[i + 6] = 3
                    end += 3
                elif points[3:] != [(11213.5, -25.5)]:
                    raise ValueError("Check 63rd Street joint")
            else:
                # The skew pair has 15.65 m perpendicular centre spacing.
                if raw[i + 1] != 0 or raw[i + 2] not in (36, 31):
                    raise ValueError("Check Dan Ryan deck widths")
                raw[i + 2] = 31  # 7.75 m each side
        i = end
    if required:
        raise ValueError(f"Missing Chicago decks {required}")
    return replace(text, raw)


def roads(text, chicago):
    first, raw = payload(text)
    past, i, rows = first, 0, []
    expected = {'north', 'deck', 'south'} if chicago else {'joint'}
    while i < len(raw):
        flags = raw[i]
        w = int(bool(flags & 64))
        head = raw[i:i + 1 + w]
        count, dp, side = struct.unpack_from('<BHh', raw, i + 1 + w)
        past += dp / 2
        p = [(past, side / 2)]
        i += 6 + w
        for _ in range(count - 1):
            dx, dy = struct.unpack_from('bb', raw, i)
            x, y = p[-1]
            p.append((x + dx / 2, y + dy / 2))
            i += 2
        if chicago:
            # This whole path segment now belongs to the crossing deck.
            if flags == 0xcb and p == [(11220.5, -11.5), (11213.5, -25.5)]:
                continue
            # Stewart Avenue stays on deck over the edges of the I-55 cut.
            a, b = (3433.5, -10), (3489, -10)
            left, right = (3415.5, -10), (3507, -10)
            if flags == 0x46 and p[-1] in (a, left):
                p[-1] = left
                expected.remove('north')
            if flags == 0xc6 and p in ([a, b], [left, a, b, right]):
                p = [left, a, b, right]
                expected.remove('deck')
            if flags == 0x46 and p[0] in (b, right):
                p[0] = right
                expected.remove('south')
        elif flags == 0xd0 and p[-1] == (84010.5, -73):
            # Start the last I-95 span at its mapped bend. The two pieces
            # share the node and the pier pair clears the track below.
            joint = p.index((83991, -67.5))
            if joint:
                rows.append((head, p[:joint + 1]))
                p = p[joint:]
            expected.remove('joint')
        rows.append((head, p))
    if expected:
        raise ValueError(f"Missing bridge joints {expected}")
    out, past = bytearray(), first
    for head, p in sorted(rows, key=lambda row: row[1][0][0]):
        x, y = p[0]
        out += head + struct.pack('<BHh', len(p), round(2 * (x - past)), round(2 * y))
        past = x
        for (x, y), (u, v) in zip(p, p[1:]):
            out += struct.pack('bb', round(2 * (u - x)), round(2 * (v - y)))
    return replace(text, out)


if __name__ == '__main__':
    decks = output('chicago-south-bend', 'crossings')
    stewart = output('chicago-south-bend', 'roads')
    thames = output('new-haven-providence', 'roads')
    edits = {decks: chicago_decks(decks.read_text()), stewart: roads(stewart.read_text(), True),
             thames: roads(thames.read_text(), False)}
    for path, updated in edits.items():
        if updated != path.read_text():
            path.write_text(updated)
