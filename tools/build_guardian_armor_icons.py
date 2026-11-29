#!/usr/bin/env python3
"""Derive inventory icons from each guardian piece's own armor artwork.

The source backgrounds are automatically segmented; these are approximations,
not hand-finished cutouts. Worn textures and item stats are not modified.
OpenCV's RNG seed and dependency versions are fixed for reproducibility.
"""
import argparse
import tempfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from build_unique_armor_art import PARTS, RP, source_path
from import_item_art import save_with_maps

ICONS = RP / 'textures/items'
NAMES = [f'guardian_armor_{realm}_{part}' for realm in range(8)
         for part in ('helmet', 'leggings', 'boots')]


def make_icon(name):
    if name not in NAMES or name not in PARTS:
        raise ValueError(f'unknown guardian companion piece: {name}')
    rgb = np.asarray(Image.open(source_path(name)).convert('RGB').resize((512, 512), Image.Resampling.LANCZOS))
    high = rgb.max(axis=2).astype(np.int16)
    low = rgb.min(axis=2).astype(np.int16)
    mask = np.full((512, 512), cv2.GC_PR_FGD, np.uint8)
    mask[(high < 50) & (high - low < 13)] = cv2.GC_PR_BGD
    mask[(high > 100) | (high - low > 35)] = cv2.GC_FGD
    # The particularly dark Deep Jade leg plates need foreground seeds to
    # prevent the nearly-black metal being mistaken for the background.
    if name == 'guardian_armor_5_leggings':
        for x in (180, 332):
            cv2.rectangle(mask, (x-10, 85), (x+10, 455), cv2.GC_FGD, -1)
    mask[:8, :] = mask[-8:, :] = mask[:, :8] = mask[:, -8:] = cv2.GC_BGD
    background = np.zeros((1, 65), np.float64)
    foreground = np.zeros((1, 65), np.float64)
    cv2.setRNGSeed(32)
    cv2.grabCut(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask, None,
                background, foreground, 4, cv2.GC_INIT_WITH_MASK)
    alpha = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    alpha = cv2.GaussianBlur(alpha, (3, 3), .5)
    image = Image.fromarray(rgb).convert('RGBA')
    image.putalpha(Image.fromarray(alpha))
    bounds = image.getbbox()
    if not bounds:
        raise ValueError(f'empty foreground: {name}')
    image = image.crop(bounds)
    image.thumbnail((116, 116), Image.Resampling.LANCZOS)
    result = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
    result.alpha_composite(image, ((128-image.width)//2, (128-image.height)//2))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--write', action='store_true')
    group.add_argument('--check', action='store_true')
    args = parser.parse_args()
    for name in NAMES:
        # Generate all four outputs before publishing this icon. A write error
        # can still interrupt publication; --check detects incomplete output.
        with tempfile.TemporaryDirectory() as directory:
            stem = 'hakkai_' + name
            save_with_maps(make_icon(name), Path(directory) / (stem + '.png'))
            for suffix in ('.png', '_normal.png', '_mer.png', '.texture_set.json'):
                source = Path(directory) / (stem + suffix)
                target = ICONS / source.name
                data = source.read_bytes()
                if args.write:
                    target.write_bytes(data)
                elif not target.exists() or target.read_bytes() != data:
                    raise SystemExit(f'stale {target}')
    print(f'{len(NAMES)} independently derived guardian inventory icons',
          'written' if args.write else 'verified', '(automatic cutouts; rendering unverified)')


if __name__ == '__main__':
    main()
