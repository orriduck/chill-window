"""Author the existing 2048x512 Zurich cutout, removing its photographed sky/hills.

Input PNGs are RGBA decodes of the supplied albedo/emissive KTX2 pair. The warm
foreground roofline and traced church/spire silhouettes retain the existing city;
world-space hills come from the measured panorama, never this photograph.
Original KTX2 inputs are preserved in Git at 87408ad1:public/textures/horizons/.
Decode that source pair before authoring; do not feed the already-cleaned pair back in.
Encode the outputs with toktx --t2 --genmipmap --encode etc1s --clevel 3 --qlevel 180
--upper_left_maps_to_s0t0 --assign_oetf srgb. This does not fetch source imagery.
"""
import argparse
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw


def clean(albedo, emissive):
    if albedo.size != (2048, 512) or emissive.size != albedo.size:
        raise ValueError('Expected the supplied 2048x512 Zurich pair')
    pixels = albedo.load()
    width, height = albedo.size
    roof = []
    for x in range(width):
        edge = height - 1
        for y in range(260, height - 6):
            warm = 0
            for k in range(6):
                r, g, b, a = pixels[x, y + k]
                warm += a > 8 and r >= g and r >= b + 2
            if warm >= 5:
                edge = y
                break
        roof.append(edge)
    # Windows do not punch vertical slots through their own buildings: close short
    # colour-class gaps before tracing the foreground roof contour.
    roof = [sorted(roof[max(0, x - 15):min(width, x + 16)])[len(roof[max(0, x - 15):min(width, x + 16)]) // 2] for x in range(width)]
    roof = [min(roof[max(0, x - 4):min(width, x + 5)]) for x in range(width)]
    matte = Image.new('L', albedo.size)
    mask = matte.load()
    for x in range(width):
        for y in range(max(0, roof[x] - 1), height):
            mask[x, y] = round(255 * min(1, max(0, (y - roof[x] + 1) / 2)))
    # Pixel contours traced from this supplied photograph, not new world geometry.
    landmarks = [
        [(257, 207), (262, 207), (267, 302), (289, 341), (229, 341), (253, 302)],
        [(620, 221), (628, 221), (631, 303), (647, 346), (607, 346), (619, 300)],
        [(716, 330), (716, 214), (732, 205), (740, 141), (748, 141), (758, 204), (779, 215), (779, 330)],
        [(803, 330), (803, 216), (815, 205), (823, 148), (832, 148), (842, 207), (862, 219), (862, 330)],
        [(1264, 142), (1271, 142), (1275, 278), (1294, 343), (1242, 343), (1258, 282)],
        [(1493, 169), (1500, 169), (1506, 247), (1533, 308), (1533, 366), (1469, 366), (1469, 308), (1488, 247)],
        [(1794, 252), (1866, 252), (1866, 512), (1794, 512)],
    ]
    draw = ImageDraw.Draw(matte)
    for polygon in landmarks:
        draw.polygon(polygon, fill=255)
    original_alpha = albedo.getchannel('A')
    alpha = Image.frombytes('L', albedo.size, bytes(round(a * m / 255) for a, m in zip(original_alpha.tobytes(), matte.tobytes())))
    albedo.putalpha(alpha)
    emissive.putalpha(alpha)

    # Straight-alpha linear filtering must see neighbouring surface colour, not a dark sky halo.
    raw = bytearray(albedo.tobytes())
    filled = bytearray(a > 8 for a in alpha.tobytes())
    queue = deque()
    for i, on in enumerate(filled):
        if not on:
            continue
        x, y = i % width, i // width
        if (x and not filled[i - 1]) or (x + 1 < width and not filled[i + 1]) or (y and not filled[i - width]) or (y + 1 < height and not filled[i + width]):
            queue.append(i)
    while queue:
        i = queue.popleft()
        x, y = i % width, i // width
        for j in ([i - 1] if x else []) + ([i + 1] if x + 1 < width else []) + ([i - width] if y else []) + ([i + width] if y + 1 < height else []):
            if not filled[j]:
                filled[j] = 1
                raw[j * 4:j * 4 + 3] = raw[i * 4:i * 4 + 3]
                queue.append(j)
    albedo = Image.frombytes('RGBA', albedo.size, raw)
    return albedo, emissive


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('albedo', type=Path)
    parser.add_argument('emissive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    albedo, emissive = clean(Image.open(args.albedo).convert('RGBA'), Image.open(args.emissive).convert('RGBA'))
    albedo.save(args.output / 'skyline-zurich_albedo.png')
    emissive.save(args.output / 'skyline-zurich_emissive.png')
