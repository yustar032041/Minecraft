#!/usr/bin/env python3
"""Landmark treasures (v2.3.4): retrofit the big "empty landmark" structures.

The 13 field shrines were rebuilt from scratch (build_field_shrines.py), but
the audit of all 196 structures surfaced one more family: the large landmark
chunks that a player can walk through without finding a single interactive
block - no barrel, no chest, no relic device. Nothing to do, nothing to find:

  site_0/2-7   natural landmarks (hub, library, maze, lake, forge, garden,
               tower) - only the chronicle record stone,
  linked_513-518  the linked-road landmarks (same six landmarks),
  atlas_327-339   atlas exhibit halls (33x46x33 dioramas),
  site_60    the storm observatory ruin - not even a chronicle.

This tool edits those .mcstructure files in place (names, sizes, feature
wiring and every existing block are untouched): around each landmark's
chronicle it plants a field cache (the wind cache - first-visit reward), a
loot barrel wired to the vanilla simple_dungeon loot table, and for the
storm observatory also the old guardian statue, a second barrel on the
observation deck and the record stone its read handler already expects.

All placement cells are verified to be air / structure void before writing,
floors are extended with the landmark's own floor material where missing,
and the full file is re-audited on --check.

  python tools/build_site_treasures.py --write | --check
"""
import argparse, io, json, re
from pathlib import Path
import nbtlib
from nbtlib import Compound, Int, List, String, Byte

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'addons/hakkai/BehaviorPack'
DIR = BP / 'structures/hakkai'
VERSION = 18168865
LOOT = 'loot_tables/chests/simple_dungeon.json'
CACHE, STATUE, CHRONICLE = 'hakkai:field_cache', 'hakkai:relic_statue', 'hakkai:chronicle'
BARREL = 'minecraft:barrel'

# Deterministic ring of candidate cells (dx, dz) around an anchor, closest first.
RING = [(0, -1), (0, 1), (-1, 0), (1, 0), (-1, -1), (1, 1), (1, -1), (-1, 1),
        (0, -2), (0, 2), (-2, 0), (2, 0), (-2, -2), (2, 2), (2, -2), (-2, 2)]

# stem -> list of (block, anchor-kind, pedestal material kind); anchor kinds:
# 'chronicle' = the record stone cell, 'deck_crystal' = the observatory deck.
# site_60 additionally gets the chronicle its read handler expects (site.x+2,
# expandedY, site.z+11 -> cell 24,16,33 for a size-45 site placed at baseY).
SPECS = {}
for i in [0, 2, 3, 4, 5, 6, 7]:
    SPECS[f'site_{i}'] = [CACHE, BARREL]
for i in range(513, 519):
    SPECS[f'linked_{i}'] = [CACHE, BARREL]
for i in [327, 328, 329, 330, 332, 334, 335, 336, 337, 338, 339]:
    SPECS[f'atlas_{i}'] = [CACHE, BARREL]
SPECS['site_60'] = [CHRONICLE, STATUE, CACHE, BARREL, (BARREL, 'deck_crystal')]


def states_for(name):
    if name == BARREL:
        return {'facing_direction': Int(1), 'open_bit': Byte(0)}
    return {}


class Struct:
    """Read/write view over one .mcstructure file (little-endian raw NBT)."""

    def __init__(self, path):
        self.path = path
        self.file = nbtlib.File.load(str(path), byteorder='little', gzipped=False)
        self.W, self.H, self.D = [int(v) for v in self.file['size']]
        pal_root = self.file['structure']['palette']['default']
        self.pal_root = pal_root
        self.palette = pal_root['block_palette']
        self.names = [str(e['name']) for e in self.palette]
        self.indices = self.file['structure']['block_indices'][0]
        if 'block_position_data' not in pal_root:
            pal_root['block_position_data'] = Compound({})
        self.data = pal_root['block_position_data']

    def linear(self, x, y, z):
        return (x * self.H + y) * self.D + z

    def at(self, x, y, z):
        if not (0 <= x < self.W and 0 <= y < self.H and 0 <= z < self.D):
            return 'OUT'
        j = int(self.indices[self.linear(x, y, z)])
        return '(v)' if j < 0 else self.names[j]

    def find(self, name):
        return [(x, y, z) for x in range(self.W) for y in range(self.H)
                for z in range(self.D) if self.at(x, y, z) == name]

    def set_block(self, x, y, z, name, loot=False):
        if name not in self.names:
            self.palette.append(Compound({
                'name': String(name),
                'states': Compound({k: v for k, v in states_for(name).items()}),
                'version': Int(VERSION)}))
            self.names.append(name)
        self.indices[self.linear(x, y, z)] = Int(self.names.index(name))
        if loot:
            self.data[str(self.linear(x, y, z))] = Compound({'block_entity_data': Compound({
                'id': String('Barrel'), 'LootTable': String(LOOT), 'LootTableSeed': Int(0),
                'Items': List[Compound]([]), 'Findable': Byte(0), 'isMovable': Byte(1),
                'x': Int(x), 'y': Int(y), 'z': Int(z)})})

    def save(self):
        buf = io.BytesIO()
        self.file.write(buf, byteorder='little')
        self.path.write_bytes(buf.getvalue())


def open_floor(s, x, y, z, pedestal):
    """True if (x,y,z) is empty with head-room; adds the pedestal if no floor."""
    if s.at(x, y, z) not in ('(v)', 'minecraft:air') or s.at(x, y + 1, z) not in ('(v)', 'minecraft:air'):
        return False
    if s.at(x, y - 1, z) in ('(v)', 'minecraft:air', 'OUT'):
        if s.at(x, y - 2, z) in ('(v)', 'minecraft:air', 'OUT'):
            return False
        s.set_block(x, y - 1, z, pedestal)
    return True


def retrofit(s, name, anchor, pedestal, placed=()):
    """Place one block on the nearest open ring cell around the anchor."""
    for dx, dz in RING:
        x, y, z = anchor[0] + dx, anchor[1], anchor[2] + dz
        if (x, y, z) in placed or not open_floor(s, x, y, z, pedestal):
            continue
        s.set_block(x, y, z, name, loot=name == BARREL)
        return (x, y, z)
    return None


def build(path):
    s = Struct(path)
    stem = path.stem
    # Refuse to retrofit twice: the placement searches only open cells, so a
    # second pass would sprinkle a second set of treasures beside the first.
    if s.find(CACHE) or s.find(STATUE) or any(
            v.get('block_entity_data', {}).get('id') == 'Barrel' for v in s.data.values()):
        raise SystemExit(f'{stem}: treasures already present (restore the file before --write)')
    if stem == 'site_60':
        # The observatory has no chronicle yet: the record stone goes on the
        # copper deck cell its read handler expects, and the guardians share
        # that anchor. The second barrel stands on the highest viewing deck.
        anchor, floor = (24, 16, 33), 'hakkai:copper_slate'
    else:
        chron = s.find(CHRONICLE)
        if len(chron) != 1:
            raise SystemExit(f'{stem}: expected 1 chronicle, found {len(chron)}')
        anchor = chron[0]
        floor = s.at(anchor[0], anchor[1] - 1, anchor[2])
        if floor in ('(v)', 'minecraft:air', 'OUT'):
            raise SystemExit(f'{stem}: chronicle has no floor to mirror')
    for item in SPECS[stem]:
        name, special = item if isinstance(item, tuple) else (item, None)
        if name == CHRONICLE:                       # the designed record-stone cell
            if s.at(*anchor) not in ('(v)', 'minecraft:air'):
                raise SystemExit(f'{stem}: record-stone cell {anchor} is not empty')
            if s.at(anchor[0], anchor[1] - 1, anchor[2]) in ('(v)', 'minecraft:air', 'OUT'):
                raise SystemExit(f'{stem}: record-stone cell {anchor} has no floor')
            s.set_block(*anchor, CHRONICLE)
        elif special == 'deck_crystal':
            # The deck crystals perch on 1-wide pillars; the lowest one stands
            # on the copper viewing deck and has standing room beside it.
            crystals = sorted(s.find('hakkai:storm_crystal'), key=lambda c: c[1])
            done = next((cell for c in crystals
                         if (cell := retrofit(s, name, c, 'hakkai:thunderstone'))), None)
            if done is None:
                raise SystemExit(f'{stem}: no open cell for {name} on any deck crystal')
        else:
            done = retrofit(s, name, anchor, floor)
            if done is None:
                raise SystemExit(f'{stem}: no open cell for {name} near {anchor}')
    return s


EXPECT = {stem: {CHRONICLE: 1, CACHE: 1, STATUE: 1 if stem == 'site_60' else 0,
                 BARREL: 2 if stem == 'site_60' else 1}
          for stem in SPECS}


def audit(path):
    s = Struct(path)
    stem = path.stem
    bad = [n for n in s.names if not (n.startswith('hakkai:') or n in VANILLA)]
    if bad:
        return f'{stem}: unknown block names {bad}'
    counts = {}
    for j in s.indices:
        j = int(j)
        if j >= 0:
            counts[s.names[j]] = counts.get(s.names[j], 0) + 1
    loot = [k for k, v in s.data.items()
            if v.get('block_entity_data', {}).get('LootTable') == LOOT]
    for name, want in EXPECT[stem].items():
        if counts.get(name, 0) != want:
            return f'{stem}: {name} count {counts.get(name, 0)} != {want}'
    if stem == 'site_60' and s.at(24, 16, 33) != CHRONICLE:
        return 'site_60: record stone is not at the cell its read handler expects'
    barrels = sum(1 for k, v in s.data.items()
                  if v.get('block_entity_data', {}).get('id') == 'Barrel')
    if barrels != EXPECT[stem][BARREL]:
        return f'{stem}: barrel loot data {barrels} != {EXPECT[stem][BARREL]}'
    if len(loot) != EXPECT[stem][BARREL]:
        return f'{stem}: loot table entries {len(loot)} != {EXPECT[stem][BARREL]}'
    return None


def vanilla_ids():
    ids = set()
    src = ROOT / 'tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt'
    for line in src.read_text(encoding='utf8').splitlines():
        line = line.strip()
        if line and not line.startswith('#'):
            ids.add(line if ':' in line else 'minecraft:' + line)
    return ids


VANILLA = vanilla_ids()


def main():
    p = argparse.ArgumentParser()
    m = p.add_mutually_exclusive_group()
    m.add_argument('--write', action='store_true')
    m.add_argument('--check', action='store_true')
    a = p.parse_args()
    paths = [DIR / f'{stem}.mcstructure' for stem in SPECS]
    missing = [p.name for p in paths if not p.exists()]
    if missing:
        raise SystemExit('missing structures: ' + ', '.join(missing))
    if a.check:
        fails = [msg for path in paths if (msg := audit(path))]
        if fails:
            raise SystemExit('\n'.join(fails))
        print(f'{len(paths)} landmark structures verified')
        return
    for path in paths:
        build(path).save()
    print(f'{len(paths)} landmark structures written')


if __name__ == '__main__':
    main()
