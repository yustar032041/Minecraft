#!/usr/bin/env python3
"""Smoothly moving ship blocks: a stand-in entity that renders a hull block.

While a ship sails, each hull block becomes one `hakkai:vessel_block` entity
that draws the same block textures face by face; when the ship stops they are
placed back as real blocks. Invisible `hakkai:vessel_reserve` blocks keep the
ship's cells occupied (water, building) during motion and carry block light.

Idempotent. Vanilla textures are referenced by path only (resolved in
tools/data/vanilla_vessel_textures.json); no vanilla image is copied. The
stand-in intentionally shows the SAME textures as the block it represents for
the second it is moving, so the texture-reuse audit exempts this one entity.
"""
from pathlib import Path
import json
import re
import subprocess
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
r = ROOT / 'addons/hakkai'
bp = r / 'BehaviorPack'
rp = r / 'ResourcePack'
FACES = ['up', 'down', 'north', 'south', 'east', 'west']
SHORT = {'up': 'u', 'down': 'd', 'north': 'n', 'south': 's', 'east': 'e', 'west': 'w'}
# Cube rotation axis that spins a face's texture about that face's normal.
NORMAL_AXIS = {'up': 1, 'down': 1, 'north': 2, 'south': 2, 'east': 0, 'west': 0}
STRIPS = [16, 80]  # 0: square texture, 1: five-frame flipbook (sea lantern)


def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def write(p, v):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(v, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def hull_ids():
    script = "import {HULL} from './addons/hakkai/BehaviorPack/scripts/vessel.js';console.log(JSON.stringify([...HULL].sort()));"
    out = subprocess.run(['node', '--no-warnings', '--experimental-loader', './tests/minecraft_stub_loader.mjs',
                          '--experimental-default-type=module', '--input-type=module', '-e', script],
                         cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


atlas = read(rp / 'textures/terrain_texture.json')['texture_data']
vanilla = read(ROOT / 'tools/data/vanilla_vessel_textures.json')
textures = ['textures/entity/hakkai_vessel_none']


def tex(path):
    if path not in textures:
        textures.append(path)
    return textures.index(path)


def atlas_path(key):
    t = atlas[key]['textures']
    if isinstance(t, list):
        t = t[0]
    if isinstance(t, dict):
        t = t['path']
    return t


def faces_from_material(mi):
    base = mi.get('*', {}).get('texture')
    side = mi.get('side', {}).get('texture', base)
    out = []
    for f in FACES:
        key = mi.get(f, {}).get('texture') or (side if f in ('north', 'south', 'east', 'west') else base)
        if key is None:
            raise SystemExit(f'material without texture for face {f}: {mi}')
        out.append(tex(atlas_path(key)))
    return out


def parse_condition(cond):
    states = {}
    for part in cond.split('&&'):
        m = re.fullmatch(r"\s*q(?:uery)?\.block_state\('([^']+)'\)\s*==\s*(\d+|'[^']*'|true|false)\s*", part)
        if not m:
            raise SystemExit(f'unsupported permutation condition: {cond}')
        v = m.group(2)
        states[m.group(1)] = int(v) if v.isdigit() else (v == 'true' if v in ('true', 'false') else v.strip("'"))
    return states


MATERIALS = {'opaque': 0, 'cutout': 1, 'blend': 2}
visuals = {}
for ident in hull_ids():
    if ident.startswith('minecraft:'):
        name = ident.split(':')[1]
        f = vanilla[ident]
        mat = 'cutout' if name == 'glass' else 'blend' if name.endswith('stained_glass') or name == 'tinted_glass' else 'opaque'
        entry = {'f': [tex(f[x]) for x in FACES], 'm': MATERIALS[mat], 'shape': 0,
                 'strip': 1 if name == 'sea_lantern' else 0, 'light': 15 if name == 'sea_lantern' else 0}
        if name == 'barrel':
            entry['barrel'] = {'top': tex('textures/blocks/barrel_top'), 'open': tex(vanilla['minecraft:barrel#open']['north']),
                               'side': tex('textures/blocks/barrel_side'), 'bottom': tex('textures/blocks/barrel_bottom')}
        visuals[ident] = entry
        continue
    block = read(bp / f"blocks/{ident.split(':')[1]}.json")['minecraft:block']
    c = block['components']
    geometry = c.get('minecraft:geometry')
    geometry = geometry.get('identifier') if isinstance(geometry, dict) else geometry
    shape = {'minecraft:geometry.full_block': 0, 'geometry.hakkai.kinetic_base': 1}.get(geometry)
    if shape is None:
        raise SystemExit(f'{ident}: unsupported geometry {geometry}')
    light = c.get('minecraft:light_emission', 0) or 0
    entry = {'f': faces_from_material(c['minecraft:material_instances']), 'm': 0, 'shape': shape, 'strip': 0, 'light': light}
    perms = []
    for p in block.get('permutations', []):
        pc = p.get('components', {})
        over = {}
        if 'minecraft:material_instances' in pc:
            over['f'] = faces_from_material(pc['minecraft:material_instances'])
        if 'minecraft:light_emission' in pc:
            over['light'] = pc['minecraft:light_emission']
        if over:
            perms.append([parse_condition(p['condition']), over])
    if perms:
        entry['perms'] = perms
    visuals[ident] = entry

if len(textures) > 255:
    raise SystemExit('too many vessel textures for the property range')

# ---- generated script table ----
js = ['// Generated by tools/build_vessel_motion_assets.py. Do not edit by hand.',
      '// Face order: up, down, north, south, east, west. Index 0 is "no face".',
      'export const VESSEL_TEXTURES=Object.freeze(' + json.dumps(textures) + ');',
      'export const VESSEL_VISUALS=Object.freeze(' + json.dumps(visuals, separators=(',', ':'), sort_keys=True) + ');', '']
(bp / 'scripts/vessel_visual_table.js').write_text('\n'.join(js), encoding='utf8')

# ---- behaviour entity ----
props = {f'hakkai:tex_{SHORT[f]}': {'type': 'int', 'range': [0, 255], 'default': 0, 'client_sync': True} for f in FACES}
props.update({f'hakkai:rot_{SHORT[f]}': {'type': 'int', 'range': [0, 3], 'default': 0, 'client_sync': True} for f in FACES})
props.update({'hakkai:strip': {'type': 'int', 'range': [0, 1], 'default': 0, 'client_sync': True},
              'hakkai:mat': {'type': 'int', 'range': [0, 2], 'default': 0, 'client_sync': True},
              'hakkai:shape': {'type': 'int', 'range': [0, 1], 'default': 0, 'client_sync': True}})
write(bp / 'entities/vessel_block.json', {'format_version': '1.21.90', 'minecraft:entity': {
    'description': {'identifier': 'hakkai:vessel_block', 'is_spawnable': False, 'is_summonable': True, 'properties': props},
    'components': {
        'minecraft:type_family': {'family': ['hakkai_vessel_block', 'inanimate']},
        'minecraft:health': {'value': 20, 'max': 20},
        # A block-sized hit box so a moving hull can be touched (stop menu);
        # physics collision stays off, the solid reserve blocks carry people.
        'minecraft:collision_box': {'width': 1.0, 'height': 1.0},
        'minecraft:physics': {'has_gravity': False, 'has_collision': False},
        'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
        'minecraft:damage_sensor': {'triggers': {'cause': 'all', 'deals_damage': 'no'}},
        'minecraft:fire_immune': {},
        'minecraft:inventory': {'inventory_size': 27, 'container_type': 'container', 'private': True},
        'minecraft:rideable': {'seat_count': 1, 'family_types': ['player', 'mob'], 'pull_in_entities': False,
                               'seats': [{'position': [0, 1.0, 0]}]}}}})

# ---- client entity, render controllers, geometry ----
geos = {}
model = {'format_version': '1.12.0', 'minecraft:geometry': []}
for strip_i, height in enumerate(STRIPS):
    for f in FACES:
        for rot in range(4):
            ident = f'geometry.hakkai.vessel_block.{SHORT[f]}{rot}{strip_i}'
            uv = {'uv': [16, 16], 'uv_size': [-16, -16]} if f in ('up', 'down') else {'uv': [0, 0], 'uv_size': [16, 16]}
            rotation = [0, 0, 0]
            rotation[NORMAL_AXIS[f]] = 90 * rot
            model['minecraft:geometry'].append({
                'description': {'identifier': ident, 'texture_width': 16, 'texture_height': height,
                                'visible_bounds_width': 2, 'visible_bounds_height': 2, 'visible_bounds_offset': [0, 0.5, 0]},
                'bones': [{'name': 'face', 'pivot': [0, 8, 0], 'cubes': [{'origin': [-8, 0, -8], 'size': [16, 16, 16],
                                                                          'pivot': [0, 8, 0], 'rotation': rotation, 'uv': {f: uv}}]}]})
            geos[f'{SHORT[f]}{rot}{strip_i}'] = ident
kinetic = read(rp / 'models/blocks/kinetic_base.geo.json')['minecraft:geometry'][0]
kinetic = json.loads(json.dumps(kinetic))
kinetic['description'].update({'identifier': 'geometry.hakkai.vessel_block.kinetic', 'visible_bounds_width': 2,
                               'visible_bounds_height': 2, 'visible_bounds_offset': [0, 0.5, 0]})
model['minecraft:geometry'].append(kinetic)
geos['kinetic'] = 'geometry.hakkai.vessel_block.kinetic'
write(rp / 'models/entity/vessel_block.geo.json', model)

tex_keys = {f't{i}': p for i, p in enumerate(textures)}
mat_array = ['Material.opaque', 'Material.cutout', 'Material.blend']
controllers = {}
for f in FACES:
    s = SHORT[f]
    controllers[f'controller.render.hakkai.vessel_{s}'] = {
        'arrays': {'textures': {'Array.tex': [f'Texture.t{i}' for i in range(len(textures))]},
                   'geometries': {'Array.geo': [f'Geometry.{s}{rot}{strip}' for strip in range(len(STRIPS)) for rot in range(4)]},
                   'materials': {'Array.mat': mat_array}},
        'geometry': f"Array.geo[query.property('hakkai:rot_{s}') + 4 * query.property('hakkai:strip')]",
        'materials': [{'*': "Array.mat[query.property('hakkai:mat')]"}],
        'textures': [f"Array.tex[query.property('hakkai:tex_{s}')]"]}
controllers['controller.render.hakkai.vessel_kinetic'] = {
    'arrays': {'textures': {'Array.tex': [f'Texture.t{i}' for i in range(len(textures))]}, 'materials': {'Array.mat': mat_array}},
    'geometry': 'Geometry.kinetic', 'materials': [{'*': "Array.mat[query.property('hakkai:mat')]"}],
    'textures': ["Array.tex[query.property('hakkai:tex_n')]"]}
write(rp / 'render_controllers/vessel_block.render_controllers.json', {'format_version': '1.8.0', 'render_controllers': controllers})
render = [{f'controller.render.hakkai.vessel_{SHORT[f]}': f"query.property('hakkai:shape') == 0 && query.property('hakkai:tex_{SHORT[f]}') > 0"} for f in FACES]
render.append({'controller.render.hakkai.vessel_kinetic': "query.property('hakkai:shape') == 1"})
write(rp / 'entity/vessel_block.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
    'identifier': 'hakkai:vessel_block',
    'materials': {'opaque': 'entity', 'cutout': 'entity_alphatest', 'blend': 'entity_alphablend'},
    'textures': tex_keys, 'geometry': geos, 'render_controllers': render}}})
Image.new('RGBA', (16, 16), (0, 0, 0, 0)).save(rp / 'textures/entity/hakkai_vessel_none.png', optimize=True)

# ---- invisible reservation block ----
reserve = {'format_version': '1.26.60', 'minecraft:block': {
    'description': {'identifier': 'hakkai:vessel_reserve', 'menu_category': {'category': 'none'},
                    'states': {'hakkai:light': {'values': {'min': 0, 'max': 15}}, 'hakkai:solid': {'values': {'min': 0, 'max': 1}}}},
    'components': {
        'minecraft:display_name': 'tile.hakkai:vessel_reserve.name',
        'minecraft:geometry': 'minecraft:geometry.full_block',
        'minecraft:material_instances': {'*': {'texture': 'hakkai_vessel_reserve', 'render_method': 'alpha_test'}},
        'minecraft:collision_box': False, 'minecraft:selection_box': False, 'minecraft:light_dampening': 0,
        'minecraft:destructible_by_mining': False, 'minecraft:destructible_by_explosion': False,
        'minecraft:loot': 'loot_tables/hakkai/blocks/vessel_reserve.json',
        'minecraft:tick': {'interval_range': [100, 140], 'looping': True},
        'hakkai:vessel_reserve': {}},
    # Hull cells are solid so people who step off a seat mid-voyage stand on the
    # deck instead of falling through; in-ship air pockets stay walkable.
    'permutations': [{'condition': f"q.block_state('hakkai:light') == {n}", 'components': {'minecraft:light_emission': n}} for n in range(1, 16)]
    + [{'condition': "q.block_state('hakkai:solid')", 'components': {'minecraft:collision_box': True}}]}}
write(bp / 'blocks/vessel_reserve.json', reserve)
write(bp / 'loot_tables/hakkai/blocks/vessel_reserve.json', {'pools': []})
im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
im.putpixel((0, 0), (1, 2, 3, 0))  # distinct bytes from the entity placeholder; still invisible
im.save(rp / 'textures/blocks/hakkai_vessel_reserve.png', optimize=True)
ta_path = rp / 'textures/terrain_texture.json'
ta = read(ta_path)
ta['texture_data']['hakkai_vessel_reserve'] = {'textures': 'textures/blocks/hakkai_vessel_reserve'}
write(ta_path, ta)
for code in ('ja_JP', 'en_US'):
    p = rp / f'texts/{code}.lang'
    lines = p.read_text(encoding='utf8').rstrip().split('\n')
    for key, label in [('tile.hakkai:vessel_reserve.name', '航行中の船体予約'), ('entity.hakkai:vessel_block.name', '航行中の船体')]:
        lines = [x for x in lines if not x.startswith(key + '=')] + [f'{key}={label}']
    p.write_text('\n'.join(lines) + '\n', encoding='utf8')
print(f'vessel motion assets: {len(visuals)} block visuals, {len(textures)} textures, {len(model["minecraft:geometry"])} geometries')
