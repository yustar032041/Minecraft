#!/usr/bin/env python3
"""Ship/airship parts and the optional block-cluster mode of motion joints.

Idempotent: rerunning rewrites the same JSON and procedurally drawn textures.
Each visible block/state gets its own texture (no reuse between blocks).
"""
from pathlib import Path
import json
from PIL import Image, ImageDraw

r = Path(__file__).resolve().parents[1] / 'addons/hakkai'
bp = r / 'BehaviorPack'
rp = r / 'ResourcePack'


def read(p):
    return json.loads(p.read_text(encoding='utf8'))


def write(p, v):
    p.write_text(json.dumps(v, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


atlas_path = rp / 'textures/terrain_texture.json'
atlas = read(atlas_path)


def texture(name, draw):
    im = Image.new('RGBA', (32, 32), '#000000')
    draw(im, ImageDraw.Draw(im))
    im.save(rp / f'textures/blocks/{name}.png', optimize=True)
    atlas['texture_data'][name] = {'textures': f'textures/blocks/{name}'}


def lang(name, label):
    for code in ('ja_JP', 'en_US'):
        p = rp / f'texts/{code}.lang'
        lines = p.read_text(encoding='utf8').rstrip().split('\n')
        prefix = f'tile.hakkai:{name}.name='
        lines = [x for x in lines if not x.startswith(prefix)] + [prefix + label]
        p.write_text('\n'.join(lines) + '\n', encoding='utf8')


def block(name, label, recipe, components, states=None, sound='wood', permutations=None):
    desc = {'identifier': 'hakkai:' + name, 'menu_category': {'category': 'construction'}}
    if states:
        desc['states'] = states
    comps = {
        'minecraft:display_name': f'tile.hakkai:{name}.name',
        'minecraft:geometry': 'minecraft:geometry.full_block',
        'minecraft:material_instances': {'*': {'texture': 'hakkai_' + name, 'render_method': 'opaque'}},
        'minecraft:map_color': '#8a6a45',
        'minecraft:sound': {'sound': sound},
        'minecraft:destructible_by_mining': {'seconds_to_destroy': 1},
        'minecraft:destructible_by_explosion': {'explosion_resistance': 3},
        'minecraft:loot': f'loot_tables/hakkai/blocks/{name}.json',
        **components,
    }
    body = {'description': desc, 'components': comps}
    if permutations:
        body['permutations'] = permutations
    write(bp / f'blocks/{name}.json', {'format_version': '1.26.60', 'minecraft:block': body})
    write(bp / f'loot_tables/hakkai/blocks/{name}.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'hakkai:' + name}]}]})
    write(bp / f'recipes/{name}.json', {'format_version': '1.21.90', 'minecraft:recipe_shapeless': {
        'unlock': [{'context': 'AlwaysUnlocked'}], 'description': {'identifier': 'hakkai:' + name}, 'tags': ['crafting_table'],
        'ingredients': [{'item': x} for x in recipe], 'result': {'item': 'hakkai:' + name, 'count': 1}}})
    lang(name, label)


def helm(facing):
    def draw(im, d):
        d.rectangle((0, 0, 31, 31), fill='#5a3d24')
        d.rectangle((1, 1, 30, 30), outline='#c79a5b', width=2)
        d.ellipse((6, 6, 25, 25), outline='#e2c17f', width=3)
        d.ellipse((13, 13, 18, 18), fill='#e2c17f')
        for a, b in [((16, 3), (16, 28)), ((3, 16), (28, 16)), ((7, 7), (24, 24)), ((24, 7), (7, 24))]:
            d.line((a, b), fill='#a77a45', width=2)
        tip = [((29, 16), (24, 12), (24, 20)), ((16, 29), (12, 24), (20, 24)), ((2, 16), (7, 12), (7, 20)), ((16, 2), (12, 7), (20, 7))][facing]
        d.polygon(tip, fill='#f2e6c4')
    return draw


for f in range(4):
    texture(f'hakkai_vessel_helm_{f}' if f else 'hakkai_vessel_helm', helm(f))
block('vessel_helm', '船の舵輪', ['minecraft:spruce_planks', 'minecraft:stick', 'minecraft:compass', 'hakkai:shaft'],
      {'hakkai:vessel_helm': {}}, states={'hakkai:facing': [0, 1, 2, 3]},
      permutations=[{'condition': f"q.block_state('hakkai:facing') == {f}", 'components': {'minecraft:material_instances': {'*': {'texture': f'hakkai_vessel_helm_{f}', 'render_method': 'opaque'}}}} for f in (1, 2, 3)])


def propeller(im, d):
    d.rectangle((0, 0, 31, 31), fill='#3c4549')
    d.rectangle((1, 1, 30, 30), outline='#b9c2c4', width=2)
    for poly in [[(16, 16), (9, 4), (19, 6)], [(16, 16), (28, 9), (26, 19)], [(16, 16), (23, 28), (13, 26)], [(16, 16), (4, 23), (6, 13)]]:
        d.polygon(poly, fill='#c9933f', outline='#f0cf8b')
    d.ellipse((12, 12, 20, 20), fill='#7d8b8f', outline='#e8eeee')


texture('hakkai_vessel_propeller', propeller)
block('vessel_propeller', '船の推進器', ['hakkai:shaft', 'minecraft:copper_ingot', 'minecraft:copper_ingot', 'minecraft:iron_ingot'], {'hakkai:factory': {}}, sound='metal')


def balloon(im, d):
    d.rectangle((0, 0, 31, 31), fill='#c9b78f')
    for y in range(0, 32, 8):
        d.line((0, y, 31, y), fill='#a8946b', width=1)
    for x in (4, 12, 20, 28):
        d.line((x, 0, x, 31), fill='#e3d6b5', width=2)
    d.rectangle((0, 0, 31, 31), outline='#6c5a3a', width=2)
    d.line((2, 29, 29, 2), fill='#8d7a52', width=1)


texture('hakkai_vessel_balloon', balloon)
block('vessel_balloon', '飛行船の気嚢', ['minecraft:white_wool', 'minecraft:white_wool', 'minecraft:phantom_membrane', 'minecraft:string'], {}, sound='cloth')

# Ship cannon: a directional hull block. Faces follow hakkai:facing (0 east,
# 1 south, 2 west, 3 north) like the helm.
def cannon_front(im, d):
    d.rectangle((0, 0, 31, 31), fill='#4a3524')
    d.rectangle((1, 1, 30, 30), outline='#8c6a43', width=2)
    d.ellipse((5, 5, 26, 26), fill='#2f3437', outline='#9aa4a8', width=2)
    d.ellipse((10, 10, 21, 21), fill='#0d0f10')
    d.arc((7, 7, 24, 24), 200, 290, fill='#cfd6d8', width=1)


def cannon_back(im, d):
    d.rectangle((0, 0, 31, 31), fill='#4a3524')
    d.rectangle((1, 1, 30, 30), outline='#8c6a43', width=2)
    d.ellipse((8, 8, 23, 23), fill='#3d4448', outline='#9aa4a8', width=2)
    d.ellipse((13, 13, 18, 18), fill='#b08a3c')
    for x in (4, 27):
        d.rectangle((x - 1, 4, x + 1, 27), fill='#6e5236')


def cannon_side(im, d):
    d.rectangle((0, 0, 31, 31), fill='#5b4129')
    for y in (8, 16, 24):
        d.line((0, y, 31, y), fill='#47321f', width=1)
    d.rectangle((3, 9, 28, 19), fill='#3a4145', outline='#a3adb1')
    for x in (8, 16, 24):
        d.line((x, 9, x, 19), fill='#7d878b', width=2)
    d.ellipse((10, 19, 21, 30), fill='#6b4d2f', outline='#2a1d12', width=2)
    d.ellipse((14, 23, 17, 26), fill='#c49a52')


def cannon_top(axis):
    def draw(im, d):
        d.rectangle((0, 0, 31, 31), fill='#5b4129')
        d.rectangle((1, 1, 30, 30), outline='#8c6a43', width=2)
        box = (3, 10, 28, 21) if axis == 'x' else (10, 3, 21, 28)
        d.rectangle(box, fill='#3a4145', outline='#a3adb1')
        for n in (8, 16, 24):
            d.line((n, box[1], n, box[3]) if axis == 'x' else (box[0], n, box[2], n), fill='#7d878b', width=2)
    return draw


def cannon_bottom(im, d):
    d.rectangle((0, 0, 31, 31), fill='#3f2d1c')
    for x in range(0, 32, 8):
        d.line((x, 0, x, 31), fill='#5b4129', width=2)
    d.rectangle((0, 0, 31, 31), outline='#2a1d12', width=2)


for name, art in [('front', cannon_front), ('back', cannon_back), ('side', cannon_side), ('top_x', cannon_top('x')),
                  ('top_z', cannon_top('z')), ('bottom', cannon_bottom)]:
    texture(f'hakkai_vessel_cannon_{name}', art)
CANNON_FACES = {0: ('east', 'west'), 1: ('south', 'north'), 2: ('west', 'east'), 3: ('north', 'south')}


def cannon_material(f):
    front, back = CANNON_FACES[f]
    tex = lambda n: {'texture': f'hakkai_vessel_cannon_{n}', 'render_method': 'opaque'}
    return {'*': tex('side'), 'up': tex('top_x' if f % 2 == 0 else 'top_z'), 'down': tex('bottom'), front: tex('front'), back: tex('back')}


block('vessel_cannon', '船の大砲', ['minecraft:iron_ingot', 'minecraft:iron_ingot', 'minecraft:iron_ingot', 'minecraft:gunpowder', 'hakkai:shaft'],
      {'minecraft:material_instances': cannon_material(0), 'minecraft:tick': {'interval_range': [20, 20], 'looping': True},
       'hakkai:vessel_cannon': {}}, states={'hakkai:facing': [0, 1, 2, 3]}, sound='metal',
      permutations=[{'condition': f"q.block_state('hakkai:facing') == {f}", 'components': {'minecraft:material_instances': cannon_material(f)}} for f in (1, 2, 3)])

# Joints: add an opt-in cluster state with its own visible texture per joint.
for suffix in ['', '_west', '_north', '_south', '_up', '_down']:
    name = 'gantry_joint' + suffix
    p = bp / f'blocks/{name}.json'
    j = read(p)
    b = j['minecraft:block']
    b['description']['states'] = {'hakkai:cluster': [0, 1]}
    b['components']['hakkai:motion_joint'] = {}
    glued = f'hakkai_{name}_cluster'
    b['permutations'] = [{'condition': "q.block_state('hakkai:cluster') == 1", 'components': {'minecraft:material_instances': {'*': {'texture': glued, 'render_method': 'opaque'}}}}]
    write(p, j)
    base = Image.open(rp / f'textures/blocks/hakkai_{name}.png').convert('RGBA')
    d = ImageDraw.Draw(base)
    d.rectangle((0, 0, 31, 31), outline='#7fd36b', width=2)
    for x, y in [(4, 4), (27, 4), (4, 27), (27, 27)]:
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill='#a6ef8a', outline='#3f7f35')
    base.save(rp / f'textures/blocks/{glued}.png', optimize=True)
    atlas['texture_data'][glued] = {'textures': f'textures/blocks/{glued}'}

write(atlas_path, atlas)
print('vessel assets written')
