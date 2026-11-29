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
    if name not in PARTS:
        raise ValueError(f'unknown armor piece: {name}')
    image = Image.open(source_path(name)).convert('RGB')
    # Some older source illustrations are portrait rather than square. Preserve
    # their proportions and pad with the dark edge color for segmentation.
    image.thumbnail((512, 512), Image.Resampling.LANCZOS)
    if image.size != (512, 512):
        background = Image.new('RGB', (512, 512), image.getpixel((0, 0)))
        background.paste(image, ((512-image.width)//2, (512-image.height)//2))
        image = background
    rgb = np.asarray(image)
    high = rgb.max(axis=2).astype(np.int16)
    low = rgb.min(axis=2).astype(np.int16)
    special = name in {'gear_026', 'gear_028', 'series_leggings_01', 'series_leggings_03', 'gear_187'}
    if name in {'gear_028', 'series_leggings_01'}:
        # Black-violet metal on a lighter gray ground needs inverse seeding.
        mask = np.full((512, 512), cv2.GC_PR_BGD, np.uint8)
        for x in (95, 277):
            cv2.rectangle(mask, (x, 30), (x+140, 480), cv2.GC_PR_FGD, -1)
        for x in (165, 347):
            cv2.rectangle(mask, (x-15, 75), (x+15, 445), cv2.GC_FGD, -1)
    else:
        mask = np.full((512, 512), cv2.GC_PR_FGD, np.uint8)
        threshold = 75 if name == 'series_leggings_03' else 25 if name in {'gear_026', 'gear_187'} else 50
        chroma = 14 if name == 'series_leggings_03' else 12 if name in {'gear_026', 'gear_187'} else 13
        mask[(high < threshold) & (high - low < chroma)] = cv2.GC_PR_BGD
        mask[(high > (110 if name == 'series_leggings_03' else 100)) | (high - low > 35)] = cv2.GC_FGD
        # Hand-placed seeds preserve dark metal which otherwise resembles its background.
        if name == 'guardian_armor_5_leggings':
            for x in (180, 332):
                cv2.rectangle(mask, (x-10, 85), (x+10, 455), cv2.GC_FGD, -1)
        elif name == 'series_leggings_03':
            for x in (175, 337):
                cv2.rectangle(mask, (x-8, 100), (x+8, 440), cv2.GC_FGD, -1)
        elif name in {'gear_026', 'gear_187'}:
            cv2.rectangle(mask, (230, 150), (282, 370), cv2.GC_FGD, -1)
            for x in (155, 357):
                cv2.rectangle(mask, (x-12, 125), (x+12, 205), cv2.GC_FGD, -1)
    mask[:8, :] = mask[-8:, :] = mask[:, :8] = mask[:, -8:] = cv2.GC_BGD
    background = np.zeros((1, 65), np.float64)
    foreground = np.zeros((1, 65), np.float64)
    cv2.setRNGSeed(32)
    cv2.grabCut(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask, None,
                background, foreground, 5 if special else 4, cv2.GC_INIT_WITH_MASK)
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
