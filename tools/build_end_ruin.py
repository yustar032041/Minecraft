#!/usr/bin/env python3
"""End star observatory (v2.3.4): rebuilds the old survey_end shrine.

The old structure was a 5x5x5 cube whose whole interior was filler blocks
(hakkai:field_cache x91 with an EMPTY loot table - it drops nothing) plus a
single hakkai:ore_7 and one lantern. It generated rarely on the End surface
(1/100 per chunk in `the_end`) and was meaningless. It is rebuilt here as a
17x14x17 broken star observatory: end-brick walls with a real ore pocket of
hakkai:ore_7, a purpur telescope, a loot barrel and lights. The feature and
feature-rule files are unchanged (same structure name, same 1/100 End scatter).

Every block name is proven in this pack (vanilla ids or hakkai blocks), so
nothing loads as an unknown block.

  python tools/build_end_ruin.py --write | --check
"""
import argparse, io, json, math, random
from pathlib import Path
import nbtlib
from nbtlib import Compound, Int, List, String, Byte

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'addons/hakkai/BehaviorPack'
TARGET = BP / 'structures/hakkai/survey_end.mcstructure'
W, H, D = 17, 14, 17
VERSION = 18168865
LOOT = 'loot_tables/chests/simple_dungeon.json'
ORE = 'hakkai:ore_7'


def states_for(name):
    if name == 'minecraft:barrel':
        return {'facing_direction': 1, 'open_bit': 0}
    return {}


class Grid:
    def __init__(self):
        self.cells = {}

    def put(self, x, y, z, name):
        if 0 <= x < W and 0 <= y < H and 0 <= z < D:
            self.cells[(x, y, z)] = 'minecraft:air' if name == 'air' else (name if ':' in name else 'minecraft:' + name)

    def get(self, x, y, z):
        return self.cells.get((x, y, z))

    def column(self, x, z, y0, y1, name):
        for y in range(y0, y1 + 1):
            self.put(x, y, z, name)


def build():
    rng = random.Random(sum(ord(c) * (i + 1) for i, c in enumerate('survey_end_observatory')))
    g = Grid()
    pick = lambda mix: mix[rng.randrange(len(mix))]
    c = W // 2
    # Foundation (two layers) and the star-charted floor.
    for x in range(W):
        for z in range(D):
            edge = min(x, z, W - 1 - x, D - 1 - z)
            if edge == 0 and rng.random() < .35:
                continue
            g.put(x, 0, z, 'end_stone'); g.put(x, 1, z, 'end_stone')
            if edge >= 1 and not (edge == 1 and rng.random() < .18):
                g.put(x, 2, z, pick(['end_bricks', 'end_stone', 'end_bricks']))
            if edge >= 2:
                for y in range(3, 6):
                    g.put(x, y, z, 'air')
    # Broken walls with doorway gaps on every side and purpur accents.
    for i in range(1, W - 1):
        for x, z in ((i, 1), (i, D - 2), (1, i), (W - 2, i)):
            corner = x in (1, W - 2) and z in (1, D - 2)
            along = x if z in (1, D - 2) else z
            if not corner and any(abs(along - p) <= 1 for p in (c,)):
                continue                                   # doorway
            if not corner and rng.random() < .3:
                continue                               # ruined gap
            g.column(x, z, 3, 2 + rng.randint(3, 7), pick(['end_bricks', 'end_bricks', 'purpur_block']))
    # Corner observatory pillars; the intact ones carry lights.
    for k, (x, z) in enumerate(((2, 2), (W - 3, 2), (2, D - 3), (W - 3, D - 3))):
        h = 9 if k % 2 == 0 else rng.randint(5, 8)
        g.column(x, z, 3, 2 + h, 'purpur_pillar')
        if k < 2:
            g.put(x, 3 + h, z, 'sea_lantern')
    # Central dais with the telescope: purpur ring, ore socket and a spyglass.
    for x in range(c - 2, c + 3):
        for z in range(c - 2, c + 3):
            g.put(x, 3, z, 'purpur_block')
    for x, z in ((c - 2, c - 2), (c + 2, c - 2), (c - 2, c + 2), (c + 2, c + 2)):
        g.column(x, z, 4, 5, 'purpur_pillar')
    g.column(c, c, 4, 8, 'purpur_pillar')                  # the telescope
    g.put(c, 9, c, 'sea_lantern')
    g.put(c, 10, c, 'end_rod')
    # A real ore pocket (the old shrine had exactly one ore): embedded in the
    # floor around the dais and two socketed into the dais itself.
    pocket = [(c - 4, c - 3), (c - 4, c + 1), (c - 3, c + 4), (c + 1, c - 4),
              (c + 3, c + 3), (c + 4, c - 1), (c - 1, c - 4), (c + 1, c + 4)]
    for x, z in pocket:
        g.put(x, 2, z, ORE)
    g.put(c - 3, 3, c - 3, ORE); g.put(c + 3, 3, c + 3, ORE)
    # Loot barrel beside the dais, star shards (crying obsidian) and rubble.
    g.put(c, 4, c - 3, 'barrel'); g.put(c, 5, c - 3, 'air')
    for x, z, h in ((3, 6, 3), (13, 7, 4), (5, 13, 2)):
        g.column(x, z, 3, 2 + h, 'crying_obsidian')
        g.put(x, 3 + h + 1, z, 'end_rod')
    for _ in range(12):
        x, z = rng.randrange(2, W - 2), rng.randrange(2, D - 2)
        if g.get(x, 3, z) in (None, 'minecraft:air') and (abs(x - c) > 2 or abs(z - c) > 2):
            g.put(x, 3, z, pick(['end_bricks', 'end_stone', 'purpur_block']))
    # Clear the interior above the floor so it is enterable.
    for x in range(c - 3, c + 4):
        for z in range(c - 3, c + 4):
            for y in range(6, H):
                if (x, y, z) not in g.cells:
                    g.put(x, y, z, 'air')
    return g


def mcstructure(g):
    palette, index = [], {}

    def key(name):
        if name not in index:
            palette.append(Compound({'name': String(name), 'states': Compound({k: (Byte(v) if k in ('hanging', 'open_bit') else Int(v)) for k, v in states_for(name).items()}), 'version': Int(VERSION)}))
            index[name] = len(palette) - 1
        return index[name]

    blocks, water, data = [], [], {}
    for x in range(W):
        for y in range(H):
            for z in range(D):
                n = g.get(x, y, z); i = len(blocks)
                blocks.append(Int(-1 if n is None else key(n))); water.append(Int(-1))
                if n == 'minecraft:barrel':
                    data[str(i)] = Compound({'block_entity_data': Compound({
                        'id': String('Barrel'), 'LootTable': String(LOOT), 'LootTableSeed': Int(0), 'Items': List[Compound]([]),
                        'Findable': Byte(0), 'isMovable': Byte(1), 'x': Int(x), 'y': Int(y), 'z': Int(z)})})
    root = Compound({
        'format_version': Int(1), 'size': List[Int]([Int(W), Int(H), Int(D)]),
        'structure': Compound({'block_indices': List[List[Int]]([List[Int](blocks), List[Int](water)]), 'entities': List[Compound]([]),
                               'palette': Compound({'default': Compound({'block_palette': List[Compound](palette), 'block_position_data': Compound(data)})})}),
        'structure_world_origin': List[Int]([Int(0), Int(0), Int(0)])})
    out = io.BytesIO(); nbtlib.File(root).write(out, byteorder='little'); return out.getvalue()


if __name__ == '__main__':
    p = argparse.ArgumentParser(); m = p.add_mutually_exclusive_group()
    m.add_argument('--write', action='store_true'); m.add_argument('--check', action='store_true')
    a = p.parse_args(); payload = mcstructure(build())
    if a.check:
        if not TARGET.exists() or TARGET.read_bytes() != payload:
            raise SystemExit('out of date: structures/hakkai/survey_end.mcstructure')
        print('end star observatory verified')
    else:
        TARGET.write_bytes(payload)
        print('end star observatory written (17x14x17)')
