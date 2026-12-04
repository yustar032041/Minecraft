#!/usr/bin/env python3
"""Inventory icons of the six campaign guns (32px pixel art), v7.2.3.

Only the icon PNGs and their flat PBR maps are written; item JSON and lang
files are left alone (tools/build_war_gun_assets.py rewrites those, do not
re-run it for icons). Each gun is a side view built from parts; every part is
shaded (light top row, dark bottom row) and the silhouette gets a dark outline,
in the style of vanilla item icons.

  python tools/build_war_gun_icons.py --write | --check
"""
import argparse, io
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TEX = ROOT / 'addons/hakkai/ResourcePack/textures/items'
OUTLINE = (18, 21, 25, 255)
MAT = {
    'metal': (92, 100, 108), 'dark': (52, 57, 63), 'black': (34, 37, 41), 'polymer': (58, 60, 56),
    'wood': (138, 88, 50), 'olive': (96, 104, 64), 'tan': (176, 150, 104), 'brass': (214, 172, 82),
    'lens': (86, 170, 214), 'red': (170, 44, 38), 'steel': (140, 148, 154),
}
# (x0, y0, x1, y1, material) inclusive, muzzle to the right.
GUNS = {
    'war_pistol': [
        (6, 11, 25, 15, 'steel'), (7, 10, 7, 10, 'black'), (24, 10, 24, 10, 'black'), (25, 13, 26, 14, 'black'),
        (6, 16, 22, 17, 'polymer'), (8, 18, 13, 19, 'polymer'), (8, 20, 12, 21, 'polymer'), (7, 22, 11, 23, 'polymer'),
        (7, 24, 11, 26, 'polymer'), (14, 18, 14, 19, 'black'), (9, 12, 12, 12, 'black'), (17, 12, 21, 12, 'black'),
    ],
    'war_shotgun': [
        (2, 15, 9, 19, 'wood'), (2, 14, 4, 14, 'wood'), (1, 15, 1, 20, 'black'), (9, 13, 16, 17, 'metal'),
        (16, 13, 30, 14, 'steel'), (16, 15, 27, 16, 'dark'), (18, 15, 24, 17, 'wood'), (9, 18, 12, 19, 'wood'),
        (10, 20, 12, 22, 'wood'), (13, 18, 13, 19, 'black'), (11, 14, 13, 15, 'red'), (29, 12, 29, 12, 'brass'),
    ],
    'war_rifle': [
        (2, 13, 8, 18, 'polymer'), (1, 12, 1, 19, 'black'), (8, 13, 10, 15, 'dark'), (10, 12, 20, 17, 'metal'),
        (12, 10, 17, 11, 'black'), (17, 10, 17, 10, 'lens'), (20, 12, 26, 16, 'tan'), (21, 14, 25, 14, 'dark'),
        (26, 13, 30, 14, 'dark'), (25, 10, 25, 11, 'black'), (16, 18, 19, 21, 'dark'), (17, 22, 20, 24, 'dark'),
        (11, 18, 13, 20, 'polymer'), (10, 21, 12, 24, 'polymer'), (14, 18, 14, 19, 'black'), (11, 14, 15, 14, 'steel'),
    ],
    'war_machine_gun': [
        (2, 13, 7, 18, 'olive'), (1, 12, 1, 19, 'black'), (7, 11, 20, 17, 'metal'), (8, 10, 18, 10, 'dark'),
        (20, 12, 27, 15, 'dark'), (21, 13, 21, 14, 'black'), (23, 13, 23, 14, 'black'), (25, 13, 25, 14, 'black'),
        (27, 13, 30, 14, 'steel'), (12, 18, 17, 22, 'olive'), (17, 18, 19, 19, 'brass'), (18, 20, 19, 21, 'brass'),
        (8, 18, 10, 22, 'polymer'), (24, 16, 24, 18, 'black'), (23, 19, 23, 22, 'black'), (22, 23, 22, 26, 'black'),
        (25, 16, 25, 18, 'black'), (26, 19, 26, 22, 'black'), (27, 23, 27, 26, 'black'),
    ],
    'war_cannon': [
        (4, 11, 27, 17, 'olive'), (27, 10, 30, 18, 'dark'), (1, 10, 4, 18, 'dark'), (19, 11, 20, 17, 'brass'),
        (12, 8, 15, 10, 'black'), (15, 8, 15, 9, 'lens'), (12, 18, 14, 22, 'polymer'), (18, 18, 20, 22, 'polymer'),
        (6, 13, 17, 13, 'tan'), (29, 12, 29, 16, 'black'),
    ],
    'war_sniper': [
        (1, 14, 8, 19, 'wood'), (2, 13, 6, 13, 'wood'), (1, 20, 1, 20, 'black'), (8, 13, 15, 16, 'dark'),
        (9, 9, 17, 11, 'black'), (17, 9, 18, 11, 'lens'), (8, 9, 8, 11, 'dark'), (11, 12, 11, 12, 'black'),
        (15, 12, 15, 12, 'black'), (15, 13, 31, 14, 'steel'), (28, 12, 30, 15, 'dark'), (13, 17, 14, 17, 'brass'),
        (10, 17, 12, 19, 'black'), (8, 17, 9, 21, 'wood'), (10, 14, 13, 14, 'metal'),
    ],
}


def tone(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c) + (255,)


def icon(parts):
    px = {}
    for x0, y0, x1, y1, mat in parts:
        base = MAT[mat]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                k = 1.0
                if y1 > y0:
                    k = 1.28 if y == y0 else .72 if y == y1 else 1.0
                if x == x0 and x1 > x0 and y != y1:
                    k *= 1.08
                if mat == 'wood' and (x + 2 * y) % 5 == 0:
                    k *= .86
                if mat == 'lens' and y == y0:
                    k = 1.6
                px[(x, y)] = tone(base, k)
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    for (x, y), c in px.items():
        im.putpixel((x, y), c)
    for y in range(32):
        for x in range(32):
            if (x, y) in px:
                continue
            if any((x + dx, y + dy) in px for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                im.putpixel((x, y), OUTLINE)
    return im


def png(im):
    out = io.BytesIO(); im.save(out, format='PNG', optimize=True); return out.getvalue()


def generate():
    outputs = {}
    for name, parts in GUNS.items():
        im = icon(parts); alpha = im.getchannel('A')
        normal = Image.new('RGBA', im.size, (128, 128, 255, 0)); normal.putalpha(alpha)
        mer = Image.new('RGBA', im.size, (80, 0, 180, 0)); mer.putalpha(alpha)
        outputs[TEX / f'hakkai_{name}.png'] = png(im)
        outputs[TEX / f'hakkai_{name}_normal.png'] = png(normal)
        outputs[TEX / f'hakkai_{name}_mer.png'] = png(mer)
    return outputs


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--write', action='store_true'); mode.add_argument('--check', action='store_true')
    args = parser.parse_args(); outputs = generate()
    if args.check:
        stale = [p.name for p, data in outputs.items() if not p.exists() or p.read_bytes() != data]
        if stale:
            raise SystemExit('out of date: ' + ', '.join(stale))
    else:
        for p, data in outputs.items():
            p.write_bytes(data)
    print('6 gun icons ' + ('verified' if args.check else 'written'))
