#!/usr/bin/env python3
"""Generate crisp 1024x512 Faroese signage, live departures board, timetable, and clock atlas for Tórshavn."""

from __future__ import annotations

import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont

W, H = 1024, 512

# Authentic Faroese / Nordic civic railway palette
ENAMEL_SLATE = (20, 29, 38)
ENAMEL_DARK = (13, 19, 26)
MERKID_BLUE = (0, 101, 189)
MERKID_RED = (237, 41, 57)
WHITE = (246, 247, 244)
OFF_WHITE = (238, 235, 226)
PARCHMENT = (243, 239, 230)
AMBER_LED = (248, 190, 78)
GREEN_LED = (118, 214, 146)
INK = (22, 27, 33)
MUTED = (92, 102, 114)
STEEL_LINE = (68, 84, 102)


def load_font(candidates: list[tuple[str, int]], size: int) -> ImageFont.FreeTypeFont:
    for path, idx in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size, index=idx)
            except Exception:
                continue
    return ImageFont.load_default()


SANS_BOLD = [
    ("/System/Library/Fonts/HelveticaNeue.ttc", 1),
    ("/System/Library/Fonts/Supplemental/GillSans.ttc", 1),
    ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 0),
]
SANS_REG = [
    ("/System/Library/Fonts/HelveticaNeue.ttc", 0),
    ("/System/Library/Fonts/Supplemental/GillSans.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", 0),
]
MONO_BOLD = [
    ("/System/Library/Fonts/Menlo.ttc", 1),
    ("/System/Library/Fonts/SFNSMono.ttf", 0),
    ("/System/Library/Fonts/Supplemental/Courier New Bold.ttf", 0),
]


def draw_centered(draw: ImageDraw.ImageDraw, box, text: str, font, fill, y_offset=0):
    x0, y0, x1, y1 = box
    tb = draw.textbbox((0, 0), text, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tx = x0 + (x1 - x0 - tw) / 2 - tb[0]
    ty = y0 + (y1 - y0 - th) / 2 - tb[1] + y_offset
    draw.text((tx, ty), text, font=font, fill=fill)


def draw_merkid(draw: ImageDraw.ImageDraw, x: int, y: int, h: int):
    """Official Faroe Islands Merkið flag (11:8 proportions: 6:1:2:1:12 horiz, 6:1:2:1:6 vert)."""
    w = int(round(h * 11.0 / 8.0))
    u = h / 16.0
    draw.rectangle([x, y, x + w, y + h], fill=WHITE)
    # Blue fimbriation (4u wide)
    draw.rectangle([x + int(round(6 * u)), y, x + int(round(10 * u)), y + h], fill=MERKID_BLUE)
    draw.rectangle([x, y + int(round(6 * u)), x + w, y + int(round(10 * u))], fill=MERKID_BLUE)
    # Crimson inner Nordic cross (2u wide)
    draw.rectangle([x + int(round(7 * u)), y, x + int(round(9 * u)), y + h], fill=MERKID_RED)
    draw.rectangle([x, y + int(round(7 * u)), x + w, y + int(round(9 * u))], fill=MERKID_RED)
    draw.rectangle([x, y, x + w, y + h], outline=(190, 198, 206), width=1)


def main(out_path: str) -> None:
    img = Image.new("RGB", (W, H), ENAMEL_SLATE)
    d = ImageDraw.Draw(img)

    # ── Cell A: Primary Minimal Clean TÓRSHAVN Enamel Sign [0..1024, 0..160] ──
    d.rectangle([0, 0, 1024, 160], fill=ENAMEL_SLATE)
    d.rectangle([10, 10, 1014, 150], outline=WHITE, width=4)
    # Subtle Faroese Merkið thin accent bar at lower inset
    d.rectangle([14, 138, 1010, 144], fill=MERKID_BLUE)
    d.rectangle([14, 144, 1010, 148], fill=MERKID_RED)

    # Clean Merkið emblem on left
    draw_merkid(d, 42, 38, 72)

    f_hero = load_font(SANS_BOLD, 84)
    f_sub = load_font(SANS_REG, 22)
    f_badge = load_font(SANS_BOLD, 24)

    d.text((174, 16), "TÓRSHAVN", font=f_hero, fill=WHITE)
    d.text((178, 105), "FØROYAR  ·  YVIRI VIÐ STROND", font=f_sub, fill=(198, 212, 224))

    # Minimal right platform marker
    d.line([(758, 28), (758, 122)], fill=STEEL_LINE, width=2)
    d.text((786, 36), "SPOR 1", font=load_font(SANS_BOLD, 38), fill=WHITE)
    d.text((786, 86), "FAROE ISLANDS", font=load_font(SANS_REG, 20), fill=(186, 202, 216))

    # ── Cell B: Hanging Double-Sided Canopy Enamel Sign [0..512, 160..320] ──
    d.rectangle([0, 160, 512, 320], fill=ENAMEL_SLATE)
    d.rectangle([8, 168, 504, 312], outline=WHITE, width=4)
    d.rectangle([12, 298, 500, 304], fill=MERKID_BLUE)
    d.rectangle([12, 304, 500, 308], fill=MERKID_RED)
    draw_centered(d, (16, 174, 496, 256), "TÓRSHAVN", load_font(SANS_BOLD, 68), WHITE, y_offset=0)
    draw_centered(d, (16, 256, 496, 294), "FØROYAR   ·   SPOR 1", load_font(SANS_BOLD, 21), (206, 218, 230), y_offset=0)

    # ── Cell C: Live Departures Display Board [512..1024, 160..320] ──
    d.rectangle([512, 160, 1024, 320], fill=ENAMEL_DARK)
    d.rectangle([518, 166, 1018, 314], outline=(62, 74, 88), width=3)
    d.rectangle([521, 169, 1015, 203], fill=(24, 38, 54))
    d.text((534, 175), "FRÁFERÐIR  ·  DEPARTURES", font=load_font(SANS_BOLD, 20), fill=AMBER_LED)
    d.text((926, 176), "14:10", font=load_font(MONO_BOLD, 20), fill=WHITE)

    f_led = load_font(MONO_BOLD, 17)
    rows = [
        ("14:15", "HÖFN (IS)", "1", "BOARDING", GREEN_LED),
        ("15:02", "LERWICK (UK)", "2", "ON TIME", AMBER_LED),
        ("16:40", "REYKJAVÍK (IS)", "1", "14 MIN", AMBER_LED),
        ("17:25", "THURSO (UK)", "2", "ON TIME", AMBER_LED),
    ]
    ry = 212
    for t_str, dest, plat, stat, stat_col in rows:
        d.text((532, ry), t_str, font=f_led, fill=AMBER_LED)
        d.text((602, ry), dest, font=f_led, fill=WHITE)
        d.text((820, ry), f"SP {plat}", font=f_led, fill=(184, 206, 224))
        d.text((892, ry), stat, font=f_led, fill=stat_col)
        ry += 24

    # ── Cell D: Framed Timetable & Route Map Poster [0..512, 320..512] ──
    d.rectangle([0, 320, 512, 512], fill=PARCHMENT)
    d.rectangle([6, 326, 506, 506], outline=ENAMEL_SLATE, width=4)
    d.rectangle([6, 326, 506, 368], fill=ENAMEL_SLATE)
    d.text((20, 336), "TÓRSHAVN  ·  FERÐAÆTLAN / TIMETABLE", font=load_font(SANS_BOLD, 20), fill=WHITE)

    # Schematic North Atlantic corridor diagram
    line_y = 398
    d.line([(42, line_y), (470, line_y)], fill=MERKID_BLUE, width=5)
    stops = [
        (48, "Reykjavík", False),
        (150, "Höfn", False),
        (256, "Tórshavn", True),
        (362, "Lerwick", False),
        (464, "Thurso", False),
    ]
    f_map = load_font(SANS_BOLD, 13)
    for sx, label, is_here in stops:
        r = 9 if is_here else 6
        col = MERKID_RED if is_here else WHITE
        d.ellipse([sx - r, line_y - r, sx + r, line_y + r], fill=col, outline=ENAMEL_SLATE, width=2)
        draw_centered(d, (sx - 44, line_y + 11, sx + 44, line_y + 29), label, f_map, MERKID_RED if is_here else INK)

    d.line([(18, 434), (494, 434)], fill=(195, 190, 178), width=2)
    f_tt_b = load_font(SANS_BOLD, 14)
    f_tt_r = load_font(SANS_REG, 14)
    tt_rows = [
        ("Northbound · Höfn / Reykjavík", "08:15   11:15   14:15   16:40"),
        ("Southbound · Lerwick / Thurso", "09:02   12:02   15:02   17:25"),
        ("Heated Waiting Hall · Wi-Fi · WC", "Open 05:30 – 23:30 Daily"),
    ]
    ty = 442
    for left, right in tt_rows:
        d.text((20, ty), left, font=f_tt_b, fill=INK)
        d.text((266, ty), right, font=f_tt_r, fill=MUTED)
        ty += 20

    # ── Cell E: Minimalist Nordic Station Clock Dial [512..704, 320..512] ──
    cx, cy, r = 608, 416, 86
    d.rectangle([512, 320, 704, 512], fill=(24, 30, 36))
    d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=(38, 46, 54))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=OFF_WHITE, outline=INK, width=3)
    for m in range(60):
        ang = math.radians(m * 6 - 90)
        is_hr = m % 5 == 0
        r0 = r - (16 if is_hr else 7)
        r1 = r - 4
        d.line(
            [(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0), (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1)],
            fill=INK,
            width=5 if is_hr else 2,
        )
    # Hands set to 14:10 (2:10) with iconic Nordic red second baton
    h_ang = math.radians((2 + 10 / 60) * 30 - 90)
    m_ang = math.radians(10 * 6 - 90)
    s_ang = math.radians(38 * 6 - 90)
    d.line([(cx - math.cos(h_ang) * 12, cy - math.sin(h_ang) * 12), (cx + math.cos(h_ang) * 46, cy + math.sin(h_ang) * 46)], fill=INK, width=7)
    d.line([(cx - math.cos(m_ang) * 16, cy - math.sin(m_ang) * 16), (cx + math.cos(m_ang) * 68, cy + math.sin(m_ang) * 68)], fill=INK, width=5)
    d.line([(cx - math.cos(s_ang) * 16, cy - math.sin(s_ang) * 16), (cx + math.cos(s_ang) * 62, cy + math.sin(s_ang) * 62)], fill=MERKID_RED, width=2)
    d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=MERKID_RED)

    # ── Cell F: Forecourt Arrival Plaque & Platform 1 Badge [704..1024, 320..512] ──
    d.rectangle([704, 320, 1024, 512], fill=ENAMEL_SLATE)
    d.rectangle([714, 330, 1014, 502], outline=WHITE, width=4)
    d.rectangle([718, 488, 1010, 494], fill=MERKID_BLUE)
    d.rectangle([718, 494, 1010, 498], fill=MERKID_RED)
    draw_merkid(d, 732, 348, 44)
    d.text((806, 346), "TÓRSHAVN", font=load_font(SANS_BOLD, 34), fill=WHITE)
    d.text((806, 384), "JARNΒREYTSTØÐ", font=load_font(SANS_REG, 18), fill=(196, 210, 224))
    d.line([(732, 416), (996, 416)], fill=STEEL_LINE, width=2)
    draw_centered(d, (724, 424, 1004, 454), "62°00'N  06°45'W   ·   FØROYAR", load_font(SANS_BOLD, 17), OFF_WHITE)
    draw_centered(d, (724, 454, 1004, 482), "SPOR 1  ·  HEATED WAITING HALL", load_font(SANS_REG, 16), (186, 206, 224))

    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    img.save(out_path, format="PNG", optimize=True)
    print(f"[torshavn-atlas] Wrote {out_path} ({W}x{H})")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Usage: generate-torshavn-atlas.py <out.png>")
    main(sys.argv[1])
