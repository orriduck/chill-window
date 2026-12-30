"""Rebake verified crossing windows without changing unreviewed crossings."""
import base64
import json
import re
import struct


def merge_windows(before, after, windows):
    ranges = [tuple(map(float, part.split(":"))) for part in windows.split(",")]
    selected = lambda m: any(a <= m <= b for a, b in ranges)

    def records(text):
        first, unit = (float(re.search(rf"\b{key}: ([\d.]+)", text)[1]) for key in ("firstM", "alongM"))
        raw = base64.b64decode(re.search(r"data: '([^']+)'", text)[1])
        out, i, start = [], 0, first
        while i < len(raw):
            count, mid = raw[i + 3], raw[i + 4]
            start += struct.unpack_from("<H", raw, i + 9)[0] * unit
            row = raw[i:i + 15 + (count - 1) * 3]
            centre = start + sum(struct.unpack_from("b", row, 15 + k * 3)[0] for k in range(mid)) * unit
            out.append((start, centre, row))
            i += len(row)
        return unit, out

    unit, old = records(before)
    new_unit, new = records(after)
    if unit != new_unit:
        raise ValueError("A window rebake cannot change the encoding scale")
    rows = sorted([r for r in old if not selected(r[1])] + [r for r in new if selected(r[1])], key=lambda r: r[0])
    first = last = rows[0][0]
    raw = bytearray()
    for start, _, data in rows:
        row = bytearray(data)
        struct.pack_into("<H", row, 9, round((start - last) / unit))
        raw += row
        last = start
    result = re.sub(r"\bfirstM: [\d.]+", f"firstM: {first:.1f}", before)
    result = re.sub(r"data: '[^']+'", f"data: '{base64.b64encode(raw).decode()}'", result)
    for key in ("wideSpans", "piers", "legs", "yards", "mouths", "aprons", "entrances", "skewPierClearance", "bridgeApproaches", "columnBents", "approachGrades"):
        pattern = rf"  {key}: (\[[^\n]*\]),?\n"
        a, b = re.search(pattern, before), re.search(pattern, after)
        old_rows, new_rows = json.loads(a[1]) if a else [], json.loads(b[1]) if b else []
        merged = sorted([r for r in old_rows if not selected(r[0])] + [r for r in new_rows if selected(r[0])])
        if merged == old_rows:
            continue
        line = f"  {key}: {json.dumps(merged, separators=(',', ':'))},\n"
        if a:
            result = re.sub(pattern, lambda _: line, result)
        elif merged:
            result = result.replace("  data: ", line + "  data: ")
    # This metadata is indexed by a scalar crossing centre, not row[0].
    pattern = r"  boundedApproaches: (\[[^\n]*\]),?\n"
    a, b = re.search(pattern, before), re.search(pattern, after)
    old_bounds, new_bounds = json.loads(a[1]) if a else [], json.loads(b[1]) if b else []
    bounds = sorted([m for m in old_bounds if not selected(m)] + [m for m in new_bounds if selected(m)])
    if bounds != old_bounds:
        line = f"  boundedApproaches: {json.dumps(bounds)},\n"
        result = re.sub(pattern, lambda _: line, result) if a else result.replace("  data: ", line + "  data: ")
    return result


def merge_road_windows(before, after, windows):
    service_only = windows == "service" or windows.startswith("service:")
    windows = windows.removeprefix("service:")
    ranges = [] if windows == "service" else [tuple(map(float, part.split(":"))) for part in windows.split(",")]
    selected = lambda a, b: any(a <= hi and b >= lo for lo, hi in ranges)

    def records(text):
        first, unit = (float(re.search(rf"\b{key}: ([\d.]+)", text)[1]) for key in ("firstM", "alongM"))
        raw = base64.b64decode(re.search(r"data: '([^']+)'", text)[1])
        out, i, start = [], 0, first
        while i < len(raw):
            width = int(bool(raw[i] & 64))
            count, head = raw[i + 1 + width], 6 + width
            start += struct.unpack_from("<H", raw, i + 2 + width)[0] * unit
            row = raw[i:i + head + (count - 1) * 2]
            past, along = start, [start]
            for k in range(count - 1):
                past += struct.unpack_from("b", row, head + k * 2)[0] * unit
                along.append(past)
            out.append((start, min(along), max(along), width, row))
            i += len(row)
        return unit, out

    unit, old = records(before)
    new_unit, new = records(after)
    if unit != new_unit:
        raise ValueError("A window rebake cannot change the road encoding scale")
    chosen = lambda r: (not service_only or r[4][0] & 15 == 9) and (not ranges or selected(r[1], r[2]))
    rows = sorted([r for r in old if not chosen(r)] + [r for r in new if chosen(r)], key=lambda r: r[0])
    first = last = rows[0][0]
    raw = bytearray()
    for start, _, _, width, data in rows:
        row = bytearray(data)
        struct.pack_into("<H", row, 2 + width, round((start - last) / unit))
        raw += row
        last = start
    result = re.sub(r"\bfirstM: [\d.]+", f"firstM: {first:.1f}", before)
    result = re.sub(r"data: '[^']+'", f"data: '{base64.b64encode(raw).decode()}'", result)
    pattern = r"levelM: (\[[^\n]*\])"
    old_levels, new_levels = (json.loads(re.search(pattern, text)[1]) for text in (before, after))
    levels = old_levels if service_only else sorted([m for m in old_levels if not selected(m, m)] + [m for m in new_levels if selected(m, m)])
    if levels != old_levels:
        result = re.sub(pattern, lambda _: f"levelM: {json.dumps(levels)}", result)
    pattern = r"  direct: (\[[^\n]*\]),?\n"
    old_match, new_match = (re.search(pattern, text) for text in (before, after))
    old_direct, new_direct = (json.loads(m[1]) if m else [] for m in (old_match, new_match))
    def chosen_direct(row):
        return (not service_only or row[0] & 15 == 9) and (not ranges or selected(min(row[2::2]), max(row[2::2])))
    direct = [r for r in old_direct if not chosen_direct(r)] + [r for r in new_direct if chosen_direct(r)]
    if direct != old_direct:
        line = f"  direct: {json.dumps(direct, separators=(',', ':'))},\n"
        result = re.sub(pattern, lambda _: line, result) if old_match else result.replace("  data: ", line + "  data: ")
    return result
