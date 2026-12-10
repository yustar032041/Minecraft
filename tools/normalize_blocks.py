#!/usr/bin/env python3
"""Keep block JSON valid for its format_version (Mojang's 1.26.60 block schema).

With format_version 1.26.60 the game rejects some older spellings and turns the
block into "Unknown" (a placeholder cube) in the world:

* ``minecraft:collision_box`` must be ``true``/``false`` or an *array* of boxes
  using ``min``/``max`` in block space (0..16, height up to 24). The single
  ``{"origin": [-8..8], "size": [...]}`` object is no longer accepted.
* ``description.menu_category.category`` is one of construction, nature,
  equipment, items, none ("decorations" is gone).
* Integer (and boolean -> 0/1) states are written as a
  ``{"values": {"min": a, "max": b}}`` range (the schema allows string arrays
  or ranges).

    python tools/normalize_blocks.py --write   # rewrite the pack's block files
    python tools/normalize_blocks.py --check   # fail if a file still needs it
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BLOCKS = ROOT / 'addons/hakkai/BehaviorPack/blocks'
CATEGORIES = {'construction', 'nature', 'equipment', 'items', 'none'}
CATEGORY_FIX = {'decorations': 'construction'}


def collision(value):
    """Old single-box object -> list of min/max boxes in 0..16 block space."""
    if isinstance(value, dict) and 'origin' in value and 'size' in value:
        (ox, oy, oz), (sx, sy, sz) = value['origin'], value['size']
        lo = [ox + 8, oy, oz + 8]
        hi = [lo[0] + sx, lo[1] + sy, lo[2] + sz]
        lo = [max(0, min(16, lo[0])), max(0, min(24, lo[1])), max(0, min(16, lo[2]))]
        hi = [max(0, min(16, hi[0])), max(0, min(24, hi[1])), max(0, min(16, hi[2]))]
        return [{'min': lo, 'max': hi}]
    if isinstance(value, dict) and ('min' in value or 'max' in value):
        return [value]
    return value


def state_values(values):
    if isinstance(values, list) and values and all(type(v) is int for v in values):
        lo, hi = min(values), max(values)
        if sorted(values) == list(range(lo, hi + 1)):
            return {'values': {'min': lo, 'max': hi}}
    if values == [False, True]:
        # Booleans are not in the 1.26.60 schema either; 0/1 keeps
        # q.block_state(...) truthiness and getState() checks working.
        return {'values': {'min': 0, 'max': 1}}
    return values


def normalize(doc):
    block = doc['minecraft:block']
    desc = block['description']
    cat = desc.get('menu_category', {}).get('category')
    if cat is not None and cat not in CATEGORIES:
        desc['menu_category']['category'] = CATEGORY_FIX.get(cat, 'construction')
    for name, values in list(desc.get('states', {}).items()):
        desc['states'][name] = state_values(values)
    for comps in [block.get('components', {})] + [p.get('components', {}) for p in block.get('permutations', [])]:
        if 'minecraft:collision_box' in comps:
            comps['minecraft:collision_box'] = collision(comps['minecraft:collision_box'])
    return doc


def dump(doc):
    return json.dumps(doc, indent=2, ensure_ascii=False) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    stale = []
    for path in sorted(BLOCKS.glob('*.json')):
        text = path.read_text(encoding='utf-8')
        before = json.loads(text)
        after = normalize(json.loads(text))
        if after != before:
            stale.append(path.name)
            if a.write:
                path.write_text(dump(after), encoding='utf-8', newline='\n')
    if a.check and stale:
        sys.exit('blocks need tools/normalize_blocks.py --write: ' + ', '.join(stale))
    print(f'{len(stale)} block files {"rewritten" if a.write else "need changes"}' if stale else 'block files are valid for 1.26.60')


if __name__ == '__main__':
    main()
