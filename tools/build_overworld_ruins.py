#!/usr/bin/env python3
"""Big overworld ruins (v7.2.3): 13 biome themes, 3 layouts, 17x14x17.

The old survey structures were 5x5x5 shrines. They are rebuilt here as large
ruins whose materials, layout and details depend on the biome (temple with
walls and towers / broken round tower / courtyard of arches). Every block
uses names and states already proven in this pack's structures, so nothing
loads as an unknown block. The feature rules make them rarer and sink the
two foundation layers into the ground; see RULE_* below.

  python tools/build_overworld_ruins.py --write | --check
"""
import argparse, io, json, math, random
from pathlib import Path
import nbtlib
from nbtlib import Compound, Int, List, String, Byte

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'addons/hakkai/BehaviorPack'
W, H, D = 17, 14, 17
VERSION = 18168865
CHANCE = 700                      # one try per this many chunks in a matching biome
LOOT = 'loot_tables/chests/simple_dungeon.json'
GROUND = ['minecraft:air', 'minecraft:grass_block', 'minecraft:dirt', 'minecraft:coarse_dirt', 'minecraft:podzol',
          'minecraft:sand', 'minecraft:red_sand', 'minecraft:gravel', 'minecraft:stone', 'minecraft:snow_layer',
          'minecraft:snow', 'minecraft:short_grass', 'minecraft:tall_grass', 'minecraft:fern', 'minecraft:large_fern',
          'minecraft:mud', 'minecraft:moss_block', 'minecraft:mycelium', 'minecraft:sandstone', 'minecraft:red_sandstone',
          'minecraft:hardened_clay', 'minecraft:clay', 'minecraft:packed_ice', 'minecraft:ice', 'minecraft:dirt_with_roots',
          'minecraft:andesite', 'minecraft:diorite', 'minecraft:granite', 'minecraft:tuff', 'minecraft:deadbush']

LOG = {'pillar_axis': 'y'}
THEMES = {
    # name: layout, foundation, floor mix, wall mix, pillar, accent, light, special, ore, extra
    'survey_plains': ('temple', 'cobblestone', ['stone_bricks', 'cracked_stone_bricks', 'mossy_stone_bricks'],
                      ['mossy_stone_bricks', 'stone_bricks', 'mossy_cobblestone'], 'stone_bricks', 'polished_andesite',
                      'sea_lantern', 'hakkai:field_cache', 'hakkai:ore_0', 'oak_log'),
    'survey_woodland': ('court', 'cobblestone', ['mossy_cobblestone', 'cobblestone', 'mossy_stone_bricks'],
                        ['mossy_stone_bricks', 'cobblestone', 'mossy_cobblestone'], 'spruce_log', 'spruce_planks',
                        'lantern', 'hakkai:field_cache', 'hakkai:ore_13', 'stripped_spruce_log'),
    'survey_alpine': ('tower', 'stone', ['polished_andesite', 'packed_ice', 'snow'],
                      ['polished_andesite', 'stone_bricks', 'packed_ice'], 'polished_andesite', 'packed_ice',
                      'sea_lantern', 'hakkai:field_cache', 'hakkai:ore_11', 'snow'),
    'survey_frost_shelter': ('temple', 'tuff', ['tuff', 'polished_tuff', 'snow'], ['tuff_bricks', 'tuff', 'polished_tuff'],
                             'spruce_log', 'packed_ice', 'sea_lantern', 'hakkai:field_cache', 'hakkai:ore_11', 'spruce_planks'),
    'survey_dune': ('temple', 'sandstone', ['smooth_sandstone', 'cut_sandstone', 'sandstone'],
                    ['cut_sandstone', 'sandstone', 'smooth_sandstone'], 'chiseled_sandstone', 'smooth_red_sandstone',
                    'ochre_froglight', 'hakkai:field_cache', 'hakkai:ore_12', 'orange_terracotta'),
    'survey_badland_pillar': ('tower', 'red_sandstone', ['cut_red_sandstone', 'hardened_clay', 'red_sandstone'],
                              ['cut_red_sandstone', 'hardened_clay', 'orange_terracotta'], 'smooth_red_sandstone',
                              'orange_terracotta', 'soul_lantern', 'hakkai:relic_statue', 'hakkai:ore_12', 'acacia_log'),
    'survey_flower_garden': ('court', 'mossy_cobblestone', ['moss_block', 'mossy_stone_bricks', 'stone_bricks'],
                             ['mossy_stone_bricks', 'stone_bricks', 'pink_terracotta'], 'cherry_log', 'pink_terracotta',
                             'pearlescent_froglight', 'hakkai:field_cache', 'hakkai:ore_5', 'hakkai:season_plot'),
    'survey_fungal_shrine': ('court', 'mossy_cobblestone', ['mossy_cobblestone', 'moss_block', 'cobblestone'],
                             ['mossy_cobblestone', 'mossy_stone_bricks', 'cobblestone'], 'dark_oak_log', 'dark_oak_planks',
                             'shroomlight', 'hakkai:field_cache', 'hakkai:ore_16', 'hakkai:season_plot'),
    'survey_jungle_guardian': ('temple', 'mossy_cobblestone', ['mossy_cobblestone', 'mossy_stone_bricks', 'cracked_stone_bricks'],
                               ['mossy_stone_bricks', 'mossy_cobblestone', 'chiseled_stone_bricks'], 'jungle_log',
                               'chiseled_stone_bricks', 'soul_lantern', 'hakkai:relic_statue', 'hakkai:ore_3', 'jungle_log'),
    'survey_ridge_obelisk': ('tower', 'andesite', ['polished_andesite', 'polished_tuff', 'andesite'],
                             ['polished_andesite', 'polished_tuff', 'stone_bricks'], 'polished_tuff', 'tuff_bricks',
                             'soul_lantern', 'hakkai:relic_statue', 'hakkai:ore_4', 'cobblestone'),
    'survey_river_waypoint': ('court', 'cobblestone', ['stone_bricks', 'cobblestone', 'mossy_cobblestone'],
                              ['cobblestone', 'stone_bricks', 'spruce_planks'], 'spruce_log', 'spruce_planks',
                              'sea_lantern', 'hakkai:field_cache', 'hakkai:ore_19', 'stripped_spruce_log'),
    'survey_shore': ('court', 'cobblestone', ['prismarine', 'prismarine_bricks', 'sandstone'],
                     ['prismarine_bricks', 'prismarine', 'dark_prismarine'], 'stripped_oak_log', 'dark_prismarine',
                     'sea_lantern', 'hakkai:field_cache', 'hakkai:ore_18', 'stripped_oak_log'),
    'survey_wetland_stand': ('tower', 'packed_mud', ['mud_bricks', 'packed_mud', 'mangrove_planks'],
                             ['mud_bricks', 'packed_mud', 'mangrove_planks'], 'mangrove_log', 'mangrove_planks',
                             'verdant_froglight', 'hakkai:field_cache', 'hakkai:ore_1', 'mangrove_log'),
}


def full(name):
    return name if ':' in name else 'minecraft:' + name


def states_for(name):
    if name.endswith('_log') or name.endswith('_froglight'):
        return LOG
    if name in ('minecraft:lantern', 'minecraft:soul_lantern'):
        return {'hanging': 0}
    if name == 'minecraft:barrel':
        return {'facing_direction': 1, 'open_bit': 0}
    return {}


class Grid:
    def __init__(self):
        self.cells = {}

    def put(self, x, y, z, name):
        if 0 <= x < W and 0 <= y < H and 0 <= z < D:
            self.cells[(x, y, z)] = full(name) if name != 'air' else 'minecraft:air'

    def get(self, x, y, z):
        return self.cells.get((x, y, z))

    def column(self, x, z, y0, y1, name):
        for y in range(y0, y1 + 1):
            self.put(x, y, z, name)


def build(name, theme):
    layout, found, floor, wall, pillar, accent, light, special, ore, extra = theme
    rng = random.Random(sum(ord(c) * (i + 1) for i, c in enumerate(name)))
    g = Grid(); pick = lambda mix: mix[rng.randrange(len(mix))]
    c = W // 2
    # Two foundation layers (sunk into the ground by the rule) and the floor.
    for x in range(W):
        for z in range(D):
            edge = min(x, z, W - 1 - x, D - 1 - z)
            if edge == 0 and rng.random() < .35:
                continue
            g.put(x, 0, z, found); g.put(x, 1, z, found)
            if edge >= 1 and not (edge == 1 and rng.random() < .18):
                g.put(x, 2, z, pick(floor))
            # Clear grass and flowers above the floor inside the ruin.
            if edge >= 2:
                for y in range(3, 6):
                    g.put(x, y, z, 'air')
    if layout == 'temple':
        temple(g, rng, pick, wall, pillar, accent, light, extra)
    elif layout == 'tower':
        tower(g, rng, pick, wall, pillar, accent, light, extra)
    else:
        court(g, rng, pick, wall, pillar, accent, light, extra)
    # Central dais with the realm's relic, ore and a supply barrel.
    for x in range(c - 2, c + 3):
        for z in range(c - 2, c + 3):
            g.put(x, 3, z, accent)
    for x in range(c - 1, c + 2):
        for z in range(c - 1, c + 2):
            g.put(x, 4, z, pick(wall))
    g.put(c, 5, c, special)
    for dx, dz in ((-1, -1), (1, 1)):
        g.put(c + dx, 5, c + dz, ore)
    for dx, dz in ((-1, 1), (1, -1)):
        g.put(c + dx, 5, c + dz, light)
    g.put(c, 4, c + 2, 'barrel'); g.put(c, 5, c + 2, 'air')
    return g


def walls(g, rng, pick, wall, gaps, lo=1, hi=W - 2, top=(1, 5)):
    for i in range(lo, hi + 1):
        for x, z in ((i, lo), (i, hi), (lo, i), (hi, i)):
            corner = x in (lo, hi) and z in (lo, hi)
            along = x if z in (lo, hi) else z
            if not corner and any(abs(along - p) <= 1 for p in gaps):
                continue                                   # doorway
            g.column(x, z, 3, 2 + rng.randint(*top), pick(wall))


def arch(g, pick, wall, pillar, light, x0, x1, z, top, axis='x'):
    put = (lambda a, y, n: g.put(a, y, z, n)) if axis == 'x' else (lambda a, y, n: g.put(z, y, a, n))
    for y in range(3, top + 1):
        put(x0, y, pillar); put(x1, y, pillar)
    for a in range(x0, x1 + 1):
        put(a, top + 1, pick(wall))
    for a in range(x0 + 1, x1):
        if abs(a - (x0 + x1) / 2) > 1:
            put(a, top, pick(wall))
    put((x0 + x1) // 2, top + 2, light)


def temple(g, rng, pick, wall, pillar, accent, light, extra):
    c = W // 2
    walls(g, rng, pick, wall, gaps=(c,))
    # Corner towers: 3x3, one intact with a light, others broken.
    for k, (x, z) in enumerate(((1, 1), (W - 4, 1), (1, D - 4), (W - 4, D - 4))):
        h = 10 if k == 0 else rng.randint(5, 8)
        for dx in range(3):
            for dz in range(3):
                g.column(x + dx, z + dz, 3, 2 + h - (rng.random() < .3), pick(wall))
        if k == 0:
            g.put(x + 1, 3 + h, z + 1, light)
    # Entrance arch (like the old shrine, much bigger) and inner columns.
    arch(g, pick, wall, pillar, light, c - 3, c + 3, 1, 8)
    for x, z in ((4, 5), (4, 11), (12, 5), (12, 11), (4, 8), (12, 8)):
        h = rng.randint(3, 7)
        g.column(x, z, 3, 2 + h, pillar)
        if h >= 6:
            g.put(x, 3 + h, z, accent)
    # A fallen column lying on the floor.
    for x in range(5, 9):
        g.put(x, 3, 13, extra)


def tower(g, rng, pick, wall, pillar, accent, light, extra):
    c = W // 2
    # Broken round tower, radius 5, jagged top up to y 13, door and windows.
    for x in range(W):
        for z in range(D):
            r = math.hypot(x - c, z - c)
            if 4.5 <= r < 5.6:
                top = 13 - int(abs(math.sin(math.atan2(z - c, x - c) * 2.5)) * 7) - rng.randint(0, 1)
                for y in range(3, top + 1):
                    door = abs(x - c) <= 1 and z < c and y <= 5
                    window = y in (8, 9) and (abs(x - c) == 0 or abs(z - c) == 0) and not door
                    if not door and not window:
                        g.put(x, y, z, pick(wall))
            elif r < 4.5:
                for y in range(3, 9):
                    g.put(x, y, z, 'air')
    # Inner ring floor at y 8 (half collapsed) with a light.
    for x in range(c - 4, c + 5):
        for z in range(c - 4, c + 5):
            if math.hypot(x - c, z - c) < 4.5 and z > c and rng.random() < .8:
                g.put(x, 9, z, accent)
    g.put(c, 10, c + 2, light)
    # Outer standing stones with lights and rubble.
    for x, z in ((1, 1), (W - 2, 1), (1, D - 2), (W - 2, D - 2)):
        h = rng.randint(3, 6); g.column(x, z, 3, 2 + h, pillar); g.put(x, 3 + h, z, light)
    for _ in range(14):
        x, z = rng.randrange(1, W - 1), rng.randrange(1, D - 1)
        if math.hypot(x - c, z - c) > 6:
            g.put(x, 3, z, rng.choice([extra, pick(wall)]))


def court(g, rng, pick, wall, pillar, accent, light, extra):
    c = W // 2
    walls(g, rng, pick, wall, gaps=(c, ), top=(1, 3))
    # Four arch gates, one on each side, and a ring of columns.
    arch(g, pick, wall, pillar, light, c - 3, c + 3, 1, 7)
    arch(g, pick, wall, pillar, light, c - 3, c + 3, D - 2, 6)
    arch(g, pick, wall, pillar, light, c - 3, c + 3, 1, 6, axis='z')
    arch(g, pick, wall, pillar, light, c - 3, c + 3, W - 2, 7, axis='z')
    for k in range(8):
        a = k * math.pi / 4
        x, z = round(c + 5 * math.cos(a)), round(c + 5 * math.sin(a))
        h = rng.randint(2, 6); g.column(x, z, 3, 2 + h, pillar)
        if h >= 5:
            g.put(x, 3 + h, z, light if k % 2 else accent)
    for _ in range(10):
        x, z = rng.randrange(2, W - 2), rng.randrange(2, D - 2)
        if math.hypot(x - c, z - c) > 3.5 and g.get(x, 3, z) in (None, 'minecraft:air'):
            g.put(x, 3, z, extra)


def mcstructure(g):
    palette, index = [], {}
    def key(name):
        if name not in index:
            st = states_for(name)
            palette.append(Compound({'name': String(name), 'states': Compound({k: (String(v) if isinstance(v, str) else Byte(v) if k in ('hanging', 'open_bit') else Int(v)) for k, v in st.items()}), 'version': Int(VERSION)}))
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


def feature(name):
    return {'format_version': '1.21.60', 'minecraft:structure_template_feature': {
        'description': {'identifier': f'hakkai:{name}_feature'}, 'structure_name': f'hakkai:{name}',
        'adjustment_radius': 4, 'facing_direction': 'random',
        'constraints': {'grounded': {}, 'block_intersection': {'block_allowlist': GROUND}}}}


def rule(name, old):
    old['minecraft:feature_rules']['distribution'].update({
        'scatter_chance': {'numerator': 1, 'denominator': CHANCE},
        'x': {'distribution': 'uniform', 'extent': [0, 15]}, 'z': {'distribution': 'uniform', 'extent': [0, 15]},
        # The two foundation layers go into the ground.
        'y': 'query.heightmap(variable.worldx, variable.worldz) - 2'})
    return old


def jbytes(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False) + '\n').encode()


def generate():
    out = {}
    for name, theme in THEMES.items():
        out[BP / f'structures/hakkai/{name}.mcstructure'] = mcstructure(build(name, theme))
        out[BP / f'features/{name}_feature.json'] = jbytes(feature(name))
        rp = BP / f'feature_rules/{name}_rule.json'
        out[rp] = jbytes(rule(name, json.loads(rp.read_text())))
    return out


if __name__ == '__main__':
    p = argparse.ArgumentParser(); m = p.add_mutually_exclusive_group()
    m.add_argument('--write', action='store_true'); m.add_argument('--check', action='store_true')
    a = p.parse_args(); out = generate()
    if a.check:
        stale = [str(k.relative_to(BP)) for k, v in out.items() if not k.exists() or k.read_bytes() != v]
        if stale:
            raise SystemExit('out of date: ' + ', '.join(stale))
    else:
        for k, v in out.items():
            k.write_bytes(v)
    print(f'{len(THEMES)} overworld ruins ' + ('verified' if a.check else 'written'))
