#!/usr/bin/env python3
"""Derive each wearable's inventory icon from its own independent source art.

Automatic segmentation is deterministic with the pinned art dependencies, but
is not hand-finished or a substitute for in-game visual review. These icons do
not alter armor stats, recipes, the source art, or wearable textures.
"""
import argparse
import tempfile
from pathlib import Path

from build_guardian_armor_icons import ICONS, make_icon
from build_unique_armor_art import PARTS
from import_item_art import save_with_maps


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--write', action='store_true')
    group.add_argument('--check', action='store_true')
    args = parser.parse_args()
    for name in PARTS:
        with tempfile.TemporaryDirectory() as directory:
            stem = 'hakkai_' + name
            save_with_maps(make_icon(name), Path(directory) / (stem + '.png'))
            for suffix in ('.png', '_normal.png', '_mer.png', '.texture_set.json'):
                generated = Path(directory) / (stem + suffix)
                target = ICONS / generated.name
                data = generated.read_bytes()
                if args.write:
                    target.write_bytes(data)
                elif not target.exists() or target.read_bytes() != data:
                    raise SystemExit(f'stale {target}')
    print(f'{len(PARTS)} armor inventory icons', 'written' if args.write else 'verified',
          '(automatic cutouts; rendering unverified)')


if __name__ == '__main__':
    main()
