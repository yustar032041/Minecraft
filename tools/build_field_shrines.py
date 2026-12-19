#!/usr/bin/env python3
"""Field shrines (v2.3.4): rebuild 13 tiny shrine boxes as real ruins.

The old structures were 5x5x5 boxes with a single ore, one interactive relic
block and filler - meaningless finds. Each one is rebuilt here as a themed
ruin that keeps its original interactive centerpiece (relic statue / relic
gate / field cache) and its realm ore, and adds a real ore pocket, a loot
barrel and lights. Names, features and feature rules are unchanged.

Sizes follow the placement constraints: the surface waystones get the same
17x14x17 court as the big overworld ruins, nether and deep structures fit
their caverns (11-13 wide), the lush/dripstone caves stay slim (9 wide).

Every block name is proven in this pack (vanilla ids or hakkai blocks), so
nothing loads as an unknown block.

  python tools/build_field_shrines.py --write | --check
"""
import argparse, io, json, math, random
from pathlib import Path
import nbtlib
from nbtlib import Compound, Int, List, String, Byte

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'addons/hakkai/BehaviorPack'
VERSION = 18168865
LOOT = 'loot_tables/chests/simple_dungeon.json'


def states_for(name):
    if name == 'minecraft:barrel':
        return {'facing_direction': 1, 'open_bit': 0}
    return {}


class Grid:
    def __init__(self, w, h, d):
        self.w, self.h, self.d = w, h, d
        self.cells = {}

    def put(self, x, y, z, name):
        if 0 <= x < self.w and 0 <= y < self.h and 0 <= z < self.d:
            self.cells[(x, y, z)] = 'minecraft:air' if name == 'air' else (name if ':' in name else 'minecraft:' + name)

    def get(self, x, y, z):
        return self.cells.get((x, y, z))

    def column(self, x, z, y0, y1, name):
        for y in range(y0, y1 + 1):
            self.put(x, y, z, name)


def base(g, rng, found, floor, keep_top=5):
    """Foundation layers and the floor; clears the interior above."""
    for x in range(g.w):
        for z in range(g.d):
            edge = min(x, z, g.w - 1 - x, g.d - 1 - z)
            if edge == 0 and rng.random() < .35:
                continue
            g.put(x, 0, z, found); g.put(x, 1, z, found)
            if edge >= 1 and not (edge == 1 and rng.random() < .18):
                g.put(x, 2, z, floor)
            if edge >= 2:
                for y in range(3, keep_top):
                    g.put(x, y, z, 'air')


def walls(g, rng, pick, mix, gaps, lo=1, top=(3, 7), skip=()):
    for i in range(lo, g.w - lo):
        for x, z in ((i, lo), (i, g.d - 1 - lo), (lo, i), (g.w - 1 - lo, i)):
            corner = x in (lo, g.w - 1 - lo) and z in (lo, g.d - 1 - lo)
            along = x if z in (lo, g.d - 1 - lo) else z
            if not corner and any(abs(along - p) <= 1 for p in gaps):
                continue                                   # doorway
            if not corner and (x, z) in skip:
                continue                                   # ruined gap
            g.column(x, z, 3, 2 + rng.randint(*top), pick(mix))


def ore_pocket(g, rng, ore, cx, cz, n, band=(2, 3)):
    """A scatter of the realm ore around the centre, sunk into the floor."""
    spots = [(cx - 4, cz - 3), (cx - 4, cz + 1), (cx - 3, cz + 4), (cx + 1, cz - 4),
             (cx + 3, cz + 3), (cx + 4, cz - 1), (cx - 1, cz - 4), (cx + 1, cz + 4),
             (cx - 3, cz - 3), (cx + 3, cz - 3)]
    rng.shuffle(spots)
    for x, z in spots[:n]:
        g.put(x, rng.randint(*band), z, ore)


def rubble(g, rng, pick, mix, cx, cz, n):
    for _ in range(n):
        x, z = rng.randrange(2, g.w - 2), rng.randrange(2, g.d - 2)
        if g.get(x, 3, z) in (None, 'minecraft:air') and (abs(x - cx) > 1 or abs(z - cz) > 1):
            g.put(x, 3, z, pick(mix))


def mcstructure(g):
    palette, index = [], {}

    def key(name):
        if name not in index:
            palette.append(Compound({'name': String(name), 'states': Compound({k: (Byte(v) if k in ('hanging', 'open_bit') else Int(v)) for k, v in states_for(name).items()}), 'version': Int(VERSION)}))
            index[name] = len(palette) - 1
        return index[name]

    blocks, water, data = [], [], {}
    for x in range(g.w):
        for y in range(g.h):
            for z in range(g.d):
                n = g.get(x, y, z); i = len(blocks)
                blocks.append(Int(-1 if n is None else key(n))); water.append(Int(-1))
                if n == 'minecraft:barrel':
                    data[str(i)] = Compound({'block_entity_data': Compound({
                        'id': String('Barrel'), 'LootTable': String(LOOT), 'LootTableSeed': Int(0), 'Items': List[Compound]([]),
                        'Findable': Byte(0), 'isMovable': Byte(1), 'x': Int(x), 'y': Int(y), 'z': Int(z)})})
    root = Compound({
        'format_version': Int(1), 'size': List[Int]([Int(g.w), Int(g.h), Int(g.d)]),
        'structure': Compound({'block_indices': List[List[Int]]([List[Int](blocks), List[Int](water)]), 'entities': List[Compound]([]),
                               'palette': Compound({'default': Compound({'block_palette': List[Compound](palette), 'block_position_data': Compound(data)})})}),
        'structure_world_origin': List[Int]([Int(0), Int(0), Int(0)])})
    out = io.BytesIO(); nbtlib.File(root).write(out, byteorder='little'); return out.getvalue()


def build(name):
    rng = random.Random(sum(ord(c) * (i + 1) for i, c in enumerate(name + '_shrine')))
    pick = lambda mix: mix[rng.randrange(len(mix))]

    # ---- Overworld surface waystones (17x14x17 courts, like the big ruins) ----
    if name == 'forest_waystone':
        g = Grid(17, 14, 17); c = 8
        base(g, rng, 'cobblestone', pick(['mossy_cobblestone', 'mossy_stone_bricks']))
        walls(g, rng, pick, ['mossy_stone_bricks', 'cobblestone', 'mossy_cobblestone'], gaps=(c,), skip={(3, 4), (12, 11), (6, 1), (9, 14)})
        for x, z, h in ((3, 3, 6), (12, 3, 4), (3, 12, 4), (12, 12, 6)):
            g.column(x, z, 3, 2 + h, 'spruce_log')
            if h >= 6: g.put(x, 3 + h, z, 'sea_lantern')
        for x in range(c - 2, c + 3):
            for z in range(c - 2, c + 3):
                g.put(x, 3, z, 'mossy_stone_bricks')
        g.column(c, c, 4, 7, 'mossy_stone_bricks')          # the waystone
        g.put(c, 8, c, 'sea_lantern')
        g.put(c, 4, c - 3, 'hakkai:field_cache')            # the wind cache
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_13', c, c, 6)
        for x in range(5, 9): g.put(x, 3, 13, 'spruce_log')  # a fallen log
        rubble(g, rng, pick, ['mossy_cobblestone', 'cobblestone'], c, c, 10)
        return g

    if name == 'grass_waystone':
        g = Grid(17, 14, 17); c = 8
        base(g, rng, 'stone', pick(['stone_bricks', 'cobblestone']))
        walls(g, rng, pick, ['stone_bricks', 'cobblestone', 'cracked_stone_bricks'], gaps=(c,), skip={(5, 1), (10, 14), (1, 7)})
        for x, z, h in ((4, 4, 5), (11, 4, 5), (4, 11, 5), (11, 11, 5)):
            g.column(x, z, 3, 2 + h, 'stone_bricks')
            g.put(x, 3 + h, z, 'lantern')
        for x in range(c - 2, c + 3):
            for z in range(c - 2, c + 3):
                g.put(x, 3, z, 'stone_bricks')
        g.column(c, c, 4, 6, 'chiseled_stone_bricks')       # the waystone
        g.put(c, 7, c, 'bell')                              # the old way bell
        g.put(c, 4, c - 3, 'hakkai:field_cache')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_0', c, c, 6)
        rubble(g, rng, pick, ['cobblestone', 'stone_bricks'], c, c, 9)
        return g

    if name == 'sand_waystone':
        g = Grid(17, 14, 17); c = 8
        base(g, rng, 'sandstone', pick(['cut_sandstone', 'smooth_sandstone']))
        walls(g, rng, pick, ['cut_sandstone', 'sandstone', 'chiseled_sandstone'], gaps=(c,), skip={(2, 6), (13, 9), (1, 12)})
        for x, z, h in ((4, 4, 7), (11, 4, 5), (4, 11, 5), (11, 11, 7)):
            g.column(x, z, 3, 2 + h, 'chiseled_sandstone')
            g.put(x, 3 + h, z, 'ochre_froglight')
        for x in range(c - 2, c + 3):
            for z in range(c - 2, c + 3):
                g.put(x, 3, z, 'smooth_sandstone')
        g.column(c, c, 4, 8, 'cut_sandstone')               # the obelisk
        g.put(c, 9, c, 'chiseled_sandstone')
        for x, y in ((c, 6), (c, 8)): g.put(c - 1, y, c, 'orange_terracotta'); g.put(c + 1, y, c, 'orange_terracotta')
        g.put(c, 4, c - 3, 'hakkai:field_cache')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_12', c, c, 6)
        rubble(g, rng, pick, ['sandstone', 'cut_sandstone'], c, c, 9)
        return g

    # ---- Nether altar (13x11x13 hall) ----
    if name == 'survey_underworld_altar':
        g = Grid(13, 11, 13); c = 6
        base(g, rng, 'blackstone', pick(['blackstone', 'polished_blackstone']))
        walls(g, rng, pick, ['blackstone', 'polished_blackstone_bricks'], gaps=(c,), top=(3, 5), skip={(4, 1), (8, 11)})
        for x, z, h in ((3, 3, 4), (9, 3, 4), (3, 9, 4), (9, 9, 4)):
            g.column(x, z, 3, 2 + h, 'polished_blackstone_bricks')
            g.put(x, 3 + h, z, 'soul_lantern')
        for x in range(c - 2, c + 3):
            for z in range(c - 2, c + 3):
                g.put(x, 3, z, 'polished_blackstone_bricks')
        g.put(c, 4, c, 'hakkai:relic_statue')               # the old guardian
        g.put(c - 2, 4, c, 'soul_fire'); g.put(c + 2, 4, c, 'soul_fire')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_2', c, c, 5)
        rubble(g, rng, pick, ['blackstone', 'basalt'], c, c, 8)
        return g

    # ---- Nether / deep field shrines (11x11x11) ----
    if name == 'field_hell_crossing':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'nether_brick', pick(['nether_brick', 'chiseled_nether_bricks']))
        walls(g, rng, pick, ['nether_brick', 'chiseled_nether_bricks', 'cracked_nether_bricks'], gaps=(c,), top=(3, 5))
        # A crossing: two raised footways meeting at the centre gate.
        for i in range(2, g.w - 2):
            g.put(i, 4, c, 'nether_brick'); g.put(i, 5, c, 'air')
            g.put(c, 4, i, 'nether_brick'); g.put(c, 5, i, 'air')
        for x, z in ((2, 2), (8, 2), (2, 8), (8, 8)):
            g.column(x, z, 3, 6, 'chiseled_nether_bricks'); g.put(x, 7, z, 'shroomlight')
        g.put(c, 5, c, 'hakkai:relic_gate_fire')            # the fire gate
        g.put(c, 4, c - 3, 'barrel'); g.put(c, 5, c - 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_2', c, c, 5)
        rubble(g, rng, pick, ['nether_brick', 'blackstone'], c, c, 6)
        return g

    if name == 'field_ember_library':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'crimson_nylium', pick(['red_nether_brick', 'nether_brick']))
        walls(g, rng, pick, ['red_nether_brick', 'cracked_nether_bricks'], gaps=(c,), top=(3, 5))
        for x, z in ((3, 3), (7, 3), (3, 7), (7, 7)):
            g.column(x, z, 3, 6, 'crimson_stem'); g.put(x, 7, z, 'shroomlight')
        for z in (3, 7):                                     # the shelves
            for y in (4, 5):
                g.put(2, y, z, 'bookshelf'); g.put(8, y, z, 'bookshelf')
        for i in range(3, 8): g.put(i, 4, 5, 'bookshelf')
        g.put(c, 4, c, 'hakkai:relic_statue')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_2', c, c, 5)
        return g

    if name == 'field_soul_beacon':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'soul_soil', pick(['polished_blackstone', 'blackstone']))
        walls(g, rng, pick, ['polished_blackstone', 'polished_blackstone_bricks'], gaps=(c,), top=(3, 5))
        for x, z in ((3, 3), (7, 3), (3, 7), (7, 7)):
            g.column(x, z, 3, 6, 'polished_blackstone'); g.put(x, 7, z, 'soul_lantern')
        for x, z in ((c - 3, c), (c + 3, c), (c, c - 3), (c, c + 3)):
            g.put(x, 3, z, 'soul_sand'); g.put(x, 4, z, 'soul_fire')
        g.put(c, 4, c, 'hakkai:relic_statue')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_6', c, c, 5)
        return g

    if name == 'field_warp_lantern':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'blackstone', pick(['blackstone', 'polished_blackstone']))
        walls(g, rng, pick, ['blackstone', 'warped_wart_block'], gaps=(c,), top=(3, 5), skip={(5, 1), (3, 10)})
        for x, z in ((3, 3), (7, 7), (7, 3)):
            h = 5 + rng.randint(0, 2)
            g.column(x, z, 3, 2 + h, 'warped_stem')          # the grove
            g.put(x - 1, 3 + h, z, 'warped_wart_block'); g.put(x + 1, 3 + h, z, 'warped_wart_block')
            g.put(x, 3 + h + 1, z, 'shroomlight')
        g.put(c, 4, c, 'hakkai:relic_statue')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_10', c, c, 5)
        return g

    if name == 'field_basalt_anvil':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'basalt', pick(['polished_basalt', 'basalt']))
        walls(g, rng, pick, ['polished_basalt', 'basalt', 'polished_blackstone_bricks'], gaps=(c,), top=(3, 5))
        for x, z in ((3, 3), (7, 3), (3, 7), (7, 7)):
            g.column(x, z, 3, 6, 'polished_basalt'); g.put(x, 7, z, 'shroomlight')
        for x in range(c - 2, c + 3):                        # the forge bench
            g.put(x, 3, c, 'polished_blackstone_bricks')
        g.put(c - 1, 4, c, 'minecraft:anvil')                # the old anvil
        g.put(c, 4, c, 'hakkai:relic_statue')                # the forge guardian
        g.put(c - 2, 3, c - 2, 'magma'); g.put(c + 2, 3, c + 2, 'magma')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_4', c, c, 5)
        return g

    if name == 'field_deep_echo':
        g = Grid(11, 11, 11); c = 5
        base(g, rng, 'deepslate', pick(['deepslate_bricks', 'deepslate']))
        walls(g, rng, pick, ['deepslate_bricks', 'polished_deepslate'], gaps=(c,), top=(3, 5))
        for x, z in ((3, 3), (7, 3), (3, 7), (7, 7)):
            g.column(x, z, 3, 6, 'deepslate_bricks'); g.put(x, 7, z, 'soul_lantern')
        for x, z in ((c - 2, c - 2), (c + 2, c + 2), (c - 2, c + 2), (c + 2, c - 2)):
            g.put(x, 3, z, 'sculk'); g.put(x, 3, z, 'sculk')
        g.put(c, 4, c, 'hakkai:relic_gate_time')            # the time gate
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_6', c, c, 5)
        return g

    # ---- Slim cave shrines (9 wide) ----
    if name == 'field_moss_library':
        g = Grid(9, 10, 9); c = 4
        base(g, rng, 'moss_block', pick(['mossy_stone_bricks', 'moss_block']), keep_top=4)
        walls(g, rng, pick, ['mossy_stone_bricks', 'mossy_cobblestone'], gaps=(c,), lo=1, top=(2, 4), skip={(2, 1), (6, 7)})
        for x, z in ((2, 2), (6, 2), (2, 6), (6, 6)):
            g.column(x, z, 3, 5, 'mossy_stone_bricks'); g.put(x, 6, z, 'glow_lichen')
        for z in (2, 6):
            g.put(2, 4, z, 'bookshelf'); g.put(6, 4, z, 'bookshelf')
        g.put(c, 4, c, 'hakkai:relic_statue')
        g.put(c, 4, c - 2, 'barrel'); g.put(c, 5, c - 2, 'air')
        ore_pocket(g, rng, 'hakkai:ore_13', c, c, 4)
        return g

    if name == 'field_dripstone_watch':
        g = Grid(9, 12, 9); c = 4
        base(g, rng, 'tuff', pick(['tuff_bricks', 'tuff']), keep_top=4)
        # A hollow watch tower with a ladder of dripstone ledges.
        for i in range(1, 8):
            for x, z in ((i, 1), (i, 7), (1, i), (7, i)):
                if i == c and (x == c or z == c):
                    continue                                 # doorway
                g.column(x, z, 3, 10, pick(['tuff_bricks', 'tuff']))
        for x, z in ((2, 2), (6, 2), (2, 6), (6, 6)):
            g.column(x, z, 3, 11, 'dripstone_block')
        g.put(c, 11, c, 'sea_lantern')
        for i in range(3, 8):
            g.put(c, i, c + 2, 'pointed_dripstone')          # stalactite row
        g.put(c, 4, c, 'hakkai:relic_statue')
        g.put(c, 4, c - 2, 'barrel'); g.put(c, 5, c - 2, 'air')
        ore_pocket(g, rng, 'hakkai:ore_17', c, c, 4)
        return g

    if name == 'field_sea_guardian':
        g = Grid(13, 11, 13); c = 6
        base(g, rng, 'stone', pick(['prismarine_bricks', 'prismarine']))
        walls(g, rng, pick, ['prismarine_bricks', 'prismarine', 'dark_prismarine'], gaps=(c,), top=(3, 5), skip={(4, 1), (9, 11)})
        for x, z, h in ((3, 3, 5), (9, 3, 5), (3, 9, 5), (9, 9, 5)):
            g.column(x, z, 3, 2 + h, 'dark_prismarine')
            g.put(x, 3 + h, z, 'sea_lantern')
        for x in range(c - 2, c + 3):
            for z in range(c - 2, c + 3):
                g.put(x, 3, z, 'dark_prismarine')
        g.column(c, c, 4, 6, 'prismarine')                   # the guardian pillar
        g.put(c, 7, c, 'sea_lantern')
        g.put(c, 4, c - 3, 'hakkai:relic_statue')
        g.put(c, 4, c + 3, 'barrel'); g.put(c, 5, c + 3, 'air')
        ore_pocket(g, rng, 'hakkai:ore_14', c, c, 5)
        rubble(g, rng, pick, ['prismarine', 'sand'], c, c, 8)
        return g

    raise KeyError(name)


NAMES = ['forest_waystone', 'grass_waystone', 'sand_waystone', 'survey_underworld_altar',
         'field_hell_crossing', 'field_ember_library', 'field_soul_beacon', 'field_warp_lantern',
         'field_basalt_anvil', 'field_deep_echo', 'field_moss_library', 'field_dripstone_watch',
         'field_sea_guardian']


def generate():
    out = {}
    for name in NAMES:
        out[BP / f'structures/hakkai/{name}.mcstructure'] = mcstructure(build(name))
    return out


if __name__ == '__main__':
    p = argparse.ArgumentParser(); m = p.add_mutually_exclusive_group()
    m.add_argument('--write', action='store_true'); m.add_argument('--check', action='store_true')
    a = p.parse_args(); out = generate()
    if a.check:
        stale = [k.name for k, v in out.items() if not k.exists() or k.read_bytes() != v]
        if stale:
            raise SystemExit('out of date: ' + ', '.join(stale))
        print(f'{len(NAMES)} field shrines verified')
    else:
        for k, v in out.items():
            k.write_bytes(v)
        print(f'{len(NAMES)} field shrines written')
