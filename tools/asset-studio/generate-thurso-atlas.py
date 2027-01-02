#!/usr/bin/env python3
"""Generate crisp 1024x512 signage, heritage plaque, timetable, and Victorian clock atlas for Thurso."""

from __future__ import annotations

import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont

W, H = 1024, 512

# Authentic Scottish railway palette (deep ScotRail/Highland navy, cream enamel, Caithness brass).
NAVY = (11, 42, 74)
NAVY_DARK = (7, 26, 48)
HIGHLAND_BLUE = (45, 119, 179)
WHITE = (246, 248, 250)
CREAM = (246, 241, 228)
SLATE = (24, 34, 44)
BRASS = (204, 170, 92)
BRASS_DIM = (158, 128, 66)
CRIMSON = (182, 42, 44)
INK = (20, 26, 34)
MUTED = (82, 92, 104)


def load_font(candidates: list[tuple[str, int]], size: int) -> ImageFont.FreeTypeFont:
    for path, idx in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size, index=idx)
            except Exception:
                continue
    return ImageFont.load_default()


SANS_BOLD = [
    ("/System/Library/Fonts/Supplemental/GillSans.ttc", 1),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 1),
    ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 0),
]
SANS_REG = [
    ("/System/Library/Fonts/Supplemental/GillSans.ttc", 0),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", 0),
]
SANS_ITALIC = [
    ("/System/Library/Fonts/Supplemental/GillSans.ttc", 2),
    ("/System/Library/Fonts/HelveticaNeue.ttc", 2),
    ("/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf", 0),
]
SERIF_BOLD = [
    ("/System/Library/Fonts/Supplemental/Georgia Bold.ttf", 0),
    ("/System/Library/Fonts/Supplemental/Baskerville.ttc", 1),
]
SERIF_REG = [
    ("/System/Library/Fonts/Supplemental/Georgia.ttf", 0),
    ("/System/Library/Fonts/Supplemental/Baskerville.ttc", 0),
]


def draw_centered(draw: ImageDraw.ImageDraw, box, text: str, font, fill, y_offset=0):
    x0, y0, x1, y1 = box
    tb = draw.textbbox((0, 0), text, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tx = x0 + (x1 - x0 - tw) / 2 - tb[0]
    ty = y0 + (y1 - y0 - th) / 2 - tb[1] + y_offset
    draw.text((tx, ty), text, font=font, fill=fill)


def draw_br_double_arrow(draw: ImageDraw.ImageDraw, cx, cy, size, color):
    """Crisp geometric British Rail / National Rail double-arrow symbol."""
    w = size * 1.45
    h = size * 0.85
    t = max(4, size * 0.14)
    # Two horizontal bars
    draw.rectangle([cx - w * 0.5, cy - h * 0.24 - t * 0.5, cx + w * 0.5, cy - h * 0.24 + t * 0.5], fill=color)
    draw.rectangle([cx - w * 0.5, cy + h * 0.24 - t * 0.5, cx + w * 0.5, cy + h * 0.24 + t * 0.5], fill=color)
    # Top-pointing-right diagonal chevron
    dx = w * 0.24
    pts1 = [
        (cx - dx * 0.9, cy - h * 0.52),
        (cx - dx * 0.9 + t * 1.1, cy - h * 0.52),
        (cx + dx * 0.95, cy - h * 0.24),
        (cx - dx * 0.35, cy + h * 0.24),
        (cx - dx * 0.35 - t * 1.1, cy + h * 0.24),
        (cx + dx * 0.95 - t * 1.1, cy - h * 0.24),
    ]
    draw.polygon(pts1, fill=color)
    # Bottom-pointing-left diagonal chevron
    pts2 = [
        (cx + dx * 0.9, cy + h * 0.52),
        (cx + dx * 0.9 - t * 1.1, cy + h * 0.52),
        (cx - dx * 0.95, cy + h * 0.24),
        (cx + dx * 0.35, cy - h * 0.24),
        (cx + dx * 0.35 + t * 1.1, cy - h * 0.24),
        (cx - dx * 0.95 + t * 1.1, cy + h * 0.24),
    ]
    draw.polygon(pts2, fill=color)


def main(out_path: str) -> None:
    img = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(img)

    # ── Cell A: Main Fascia & Running-In Board [0..1024, 0..160] ──
    d.rectangle([0, 0, 1024, 160], fill=NAVY)
    d.rectangle([0, 134, 1024, 160], fill=HIGHLAND_BLUE)
    d.rectangle([10, 10, 1014, 150], outline=WHITE, width=4)

    # Subtle Scottish Saltire emblem on the left side
    sx, sy, sw, sh = 38, 36, 98, 66
    d.rectangle([sx, sy, sx + sw, sy + sh], fill=(0, 94, 184))
    d.line([(sx, sy), (sx + sw, sy + sh)], fill=WHITE, width=13)
    d.line([(sx, sy + sh), (sx + sw, sy)], fill=WHITE, width=13)
    d.rectangle([sx, sy, sx + sw, sy + sh], outline=WHITE, width=2)

    f_main = load_font(SANS_BOLD, 88)
    f_gaelic = load_font(SANS_ITALIC, 26)
    f_tag = load_font(SANS_BOLD, 24)
    f_sub = load_font(SANS_REG, 19)

    d.text((166, 18), "THURSO", font=f_main, fill=WHITE)
    d.text((170, 103), "Inbhir Theòrsa", font=f_gaelic, fill=(224, 236, 248))

    # Right rail-line badge
    d.line([(720, 26), (720, 118)], fill=(120, 160, 200), width=2)
    draw_br_double_arrow(d, 772, 68, 34, WHITE)
    d.text((818, 38), "Far North Line", font=f_tag, fill=WHITE)
    d.text((818, 72), "SCOTRAIL  ·  CRS THS", font=f_sub, fill=(214, 228, 242))

    # ── Cell B: Hanging Double-Sided Canopy Sign [0..512, 160..320] ──
    d.rectangle([0, 160, 512, 320], fill=NAVY_DARK)
    d.rectangle([0, 286, 512, 320], fill=HIGHLAND_BLUE)
    d.rectangle([8, 168, 504, 312], outline=WHITE, width=4)
    draw_centered(d, (16, 174, 496, 256), "THURSO", load_font(SANS_BOLD, 70), WHITE, y_offset=2)
    draw_centered(d, (16, 248, 496, 286), "Inbhir Theòrsa", load_font(SANS_ITALIC, 20), (222, 236, 248), y_offset=0)
    draw_centered(d, (16, 288, 496, 312), "Platform 1   •   Far North Line", load_font(SANS_BOLD, 17), WHITE, y_offset=-1)

    # ── Cell C: Heritage Stone Forecourt Plaque [512..1024, 160..320] ──
    d.rectangle([512, 160, 1024, 320], fill=SLATE)
    d.rectangle([522, 170, 1014, 310], outline=BRASS, width=4)
    d.rectangle([530, 178, 1006, 302], outline=BRASS_DIM, width=2)
    draw_centered(d, (540, 184, 996, 238), "THURSO STATION", load_font(SERIF_BOLD, 44), BRASS, y_offset=0)
    d.line([(610, 244), (926, 244)], fill=BRASS_DIM, width=2)
    draw_centered(d, (540, 248, 996, 276), "EST. 1874   ·   FAR NORTH LINE", load_font(SANS_BOLD, 20), CREAM, y_offset=0)
    draw_centered(d, (540, 274, 996, 299), "CAITHNESS  ·  HIGHLAND TERMINUS", load_font(SERIF_REG, 15), (200, 196, 182), y_offset=0)

    # ── Cell D: Timetable & Wayfinding Poster [0..512, 320..512] ──
    d.rectangle([0, 320, 512, 512], fill=CREAM)
    d.rectangle([6, 326, 506, 506], outline=NAVY, width=4)
    d.rectangle([6, 326, 506, 376], fill=NAVY)
    d.text((22, 336), "FAR NORTH LINE  ·  SCOTRAIL", font=load_font(SANS_BOLD, 24), fill=WHITE)
    d.text((22, 386), "Platform 1 Departures", font=load_font(SANS_BOLD, 22), fill=NAVY)
    d.line([(20, 416), (492, 416)], fill=HIGHLAND_BLUE, width=2)
    rows = [
        ("Georgemas Junction", "08:42   12:18   16:54"),
        ("Wick  (via Branch)", "09:08   12:44   17:20"),
        ("Inverness  (Mainline)", "12:12   15:46   20:22"),
    ]
    ry = 424
    f_row_l = load_font(SANS_BOLD, 16)
    f_row_r = load_font(SANS_REG, 15)
    for dest, times in rows:
        d.text((24, ry), dest, font=f_row_l, fill=INK)
        d.text((262, ry + 1), times, font=f_row_r, fill=MUTED)
        ry += 25
    d.rectangle([6, 494, 506, 506], fill=HIGHLAND_BLUE)

    # ── Cell E: Victorian Station Clock Dial [512..704, 320..512] ──
    cx, cy, r = 608, 416, 86
    d.rectangle([512, 320, 704, 512], fill=(24, 30, 38))
    d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=BRASS_DIM)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CREAM, outline=INK, width=3)
    d.ellipse([cx - r + 10, cy - r + 10, cx + r - 10, cy + r - 10], outline=(80, 76, 68), width=1)
    # Minute ticks
    for m in range(60):
        ang = math.radians(m * 6 - 90)
        r0 = r - (11 if m % 5 == 0 else 6)
        r1 = r - 2
        w_tick = 3 if m % 5 == 0 else 1
        d.line(
            [(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0), (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1)],
            fill=INK,
            width=w_tick,
        )
    # Roman numerals
    numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"]
    f_num = load_font(SERIF_BOLD, 16)
    for i, num in enumerate(numerals):
        ang = math.radians(i * 30 - 90)
        nr = r - 25
        nx, ny = cx + math.cos(ang) * nr, cy + math.sin(ang) * nr
        draw_centered(d, (nx - 18, ny - 12, nx + 18, ny + 12), num, f_num, INK)
    d.text((cx - 14, cy + 20), "1874", font=load_font(SERIF_REG, 12), fill=MUTED)
    # Hands set to 18:36 (6:36)
    h_ang = math.radians((6 + 36 / 60) * 30 - 90)
    m_ang = math.radians(36 * 6 - 90)
    d.line([(cx - math.cos(h_ang) * 10, cy - math.sin(h_ang) * 10), (cx + math.cos(h_ang) * 44, cy + math.sin(h_ang) * 44)], fill=INK, width=6)
    d.line([(cx - math.cos(m_ang) * 14, cy - math.sin(m_ang) * 14), (cx + math.cos(m_ang) * 68, cy + math.sin(m_ang) * 68)], fill=INK, width=4)
    d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=BRASS)

    # ── Cell F: Platform 1 Badge [704..1024, 320..512] ──
    d.rectangle([704, 320, 1024, 512], fill=NAVY)
    d.rectangle([714, 330, 1014, 502], outline=WHITE, width=4)
    d.rectangle([714, 330, 818, 502], fill=HIGHLAND_BLUE)
    draw_centered(d, (714, 342, 818, 490), "1", load_font(SANS_BOLD, 108), WHITE)
    d.text((836, 354), "PLATFORM", font=load_font(SANS_BOLD, 28), fill=WHITE)
    d.line([(836, 392), (998, 392)], fill=(130, 170, 210), width=2)
    draw_br_double_arrow(d, 878, 434, 32, CRIMSON if False else WHITE)
    d.text((918, 412), "WICK", font=load_font(SANS_BOLD, 18), fill=CREAM)
    d.text((918, 436), "INVERNESS", font=load_font(SANS_BOLD, 15), fill=(214, 228, 242))
    d.text((836, 466), "←  Exit to Station Sq", font=load_font(SANS_REG, 15), fill=BRASS)

    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    img.save(out_path, format="PNG", optimize=True)
    print(f"[thurso-atlas] Wrote {out_path} ({W}x{H})")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Usage: generate-thurso-atlas.py <out.png>")
    main(sys.argv[1])
