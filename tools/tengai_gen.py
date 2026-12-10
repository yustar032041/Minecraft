#!/usr/bin/env python3
"""天蓋戦争の MOB・ブロック・アイテム・作り方・落とし物・霧・言語・絵をまとめて作る。

  python tools/tengai_gen.py

MOB の見た目は、統合版にもともとある MOB の形と絵を流用し、描き方（render controller）で
色だけ変える。新しい絵をほとんど増やさないので、八界風記と一緒に入れても
テクスチャのメモリが増えにくい（八界風記のクラッシュ対策の方針）。

統合版の見本（Mojang/bedrock-samples）の client entity と render controller は、
/tmp/tengai_vanilla に無ければ gh api で取ってくる。出力はリポジトリに入れる。
"""
from __future__ import annotations

import copy
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADDON = ROOT / 'addons' / 'tengai'
BP = ADDON / 'BehaviorPack'
RP = ADDON / 'ResourcePack'
CACHE = Path('/tmp/tengai_vanilla')
SAMPLES = 'repos/Mojang/bedrock-samples/contents/resource_pack'


# アドオンの client_entity で確実に読める形式。バニラ側は 1.26.0 などの新しい形式へ移っているが、
# それをそのまま写すと、ゲームがその見た目を丸ごと読み捨てる（卵の絵が出ず、敵が透明になる）。
# 新しい形式のものは、古い形式だった最後の版（v1.21.120）から写す。
CLASSIC_CE_FORMATS = ('1.8.0', '1.10.0')
CLASSIC_REF = 'v1.21.120.4'


def vanilla(path: str, ref: str | None = None) -> dict:
    CACHE.mkdir(parents=True, exist_ok=True)
    local = CACHE / (path.replace('/', '__') + (f'@{ref}' if ref else ''))
    if not local.exists():
        url = f'{SAMPLES}/{path}' + (f'?ref={ref}' if ref else '')
        raw = subprocess.run(['gh', 'api', url, '-H', 'Accept: application/vnd.github.raw'],
                             check=True, capture_output=True, text=True).stdout
        local.write_text(raw, encoding='utf-8')
    text = re.sub(r'(?<![:"])//[^\n]*', '', local.read_text(encoding='utf-8'))
    text = re.sub(r',(\s*[}\]])', r'\1', text)
    return json.loads(text)


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, (dict, list)):
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    else:
        path.write_text(data, encoding='utf-8')


# ---------------------------------------------------------------- 敵味方のくくり
OMOTE_TARGETS = [
    {'test': 'is_family', 'subject': 'other', 'value': 'player'},
    {'test': 'is_family', 'subject': 'other', 'value': 'villager'},
    {'test': 'is_family', 'subject': 'other', 'value': 'irongolem'},
    {'test': 'is_family', 'subject': 'other', 'value': 'wandering_trader'},
    {'test': 'is_family', 'subject': 'other', 'value': 'tengai_omote'},
]
HAN = {'test': 'is_family', 'subject': 'other', 'value': 'tengai_han'}
KUI_MINOR = {'test': 'is_family', 'subject': 'other', 'value': 'tengai_kui_minor'}
KUI = {'test': 'is_family', 'subject': 'other', 'value': 'tengai_kui'}


def targets(filters, dist=24, must_see=False, priority=2):
    return {'minecraft:behavior.nearest_attackable_target': {
        'priority': priority, 'must_see': must_see, 'reselect_targets': True, 'within_radius': dist,
        'entity_types': [{'filters': {'any_of': filters}, 'max_dist': dist}]}}


def walker(speed, nav_extra=None):
    nav = {'can_path_over_water': True, 'avoid_damage_blocks': True, 'can_open_doors': True, 'can_break_doors': True}
    nav.update(nav_extra or {})
    return {
        'minecraft:physics': {}, 'minecraft:pushable': {'is_pushable': True, 'is_pushable_by_piston': True},
        'minecraft:movement': {'value': speed}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
        'minecraft:navigation.walk': nav, 'minecraft:behavior.float': {'priority': 0},
        'minecraft:behavior.random_stroll': {'priority': 7, 'speed_multiplier': 0.8},
        'minecraft:behavior.look_at_player': {'priority': 8, 'look_distance': 8},
        'minecraft:behavior.hurt_by_target': {'priority': 1},
        'minecraft:can_climb': {},
    }


def scripted_body():
    """台本で動かす巨体（天喰い・二柱）。地形にぶつからず、重力もない。"""
    return {
        'minecraft:physics': {'has_gravity': False, 'has_collision': False},
        'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
        'minecraft:movement': {'value': 0}, 'minecraft:knockback_resistance': {'value': 1},
        'minecraft:fire_immune': {},
        'minecraft:damage_sensor': {'triggers': [
            {'cause': c, 'deals_damage': 'no'} for c in ['fall', 'suffocation', 'lava', 'fire', 'fire_tick', 'drowning', 'block_explosion', 'entity_explosion', 'fly_into_wall', 'magma', 'contact', 'freezing']
        ]},
    }


def melee(damage, priority=3, speed=1.1):
    return {'minecraft:attack': {'damage': damage},
            'minecraft:behavior.melee_box_attack': {'priority': priority, 'speed_multiplier': speed, 'track_target': True}}


def despawning():
    return {'minecraft:despawn': {'despawn_from_distance': {'min_distance': 96, 'max_distance': 128}}}


def boss(name, rng=72):
    return {'minecraft:boss': {'name': name, 'hud_range': rng, 'should_darken_sky': False}}


def health(v):
    return {'minecraft:health': {'value': v, 'max': v}}


def family(*f):
    return {'minecraft:type_family': {'family': list(f)}}


def loot(name):
    return {'minecraft:loot': {'table': f'loot_tables/tengai/entities/{name}.json'}}


def equip(name):
    return {'minecraft:equipment': {'table': f'loot_tables/tengai/equipment/{name}.json'}}


def entity(ident, components, groups=None, events=None, props=None, spawnable=True):
    desc = {'identifier': ident, 'is_spawnable': spawnable, 'is_summonable': True}
    if props:
        desc['properties'] = props
    out = {'format_version': '1.21.90', 'minecraft:entity': {'description': desc, 'components': components}}
    if groups:
        out['minecraft:entity']['component_groups'] = groups
    if events:
        out['minecraft:entity']['events'] = events
    return out


def merge(*parts):
    out = {}
    for p in parts:
        out.update(p)
    return out


def evoker_summons():
    bp = vanilla_bp('entities/evocation_illager.json')
    summon = copy.deepcopy(bp['minecraft:entity']['components']['minecraft:behavior.summon_entity'])
    for choice in summon['summon_choices']:
        for step in choice.get('sequence', []):
            if step.get('entity_type') == 'minecraft:vex':
                step['entity_type'] = 'tengai:han_sky'
                step['num_entities_spawned'] = min(2, step.get('num_entities_spawned', 2))
                step['entity_lifespan'] = 40
    return summon


def vanilla_bp(path):
    CACHE.mkdir(parents=True, exist_ok=True)
    local = CACHE / ('bp__' + path.replace('/', '__'))
    if not local.exists():
        raw = subprocess.run(['gh', 'api', f'repos/Mojang/bedrock-samples/contents/behavior_pack/{path}', '-H',
                              'Accept: application/vnd.github.raw'], check=True, capture_output=True, text=True).stdout
        local.write_text(raw, encoding='utf-8')
    text = re.sub(r'(?<![:"])//[^\n]*', '', local.read_text(encoding='utf-8'))
    text = re.sub(r',(\s*[}\]])', r'\1', text)
    return json.loads(text)


# ---------------------------------------------------------------- MOB の一覧
# look: 見た目（流用する client entity / render controller / 色 / 大きさ）
TINT = {
    'han': (0.45, 0.04, 0.10, 0.38), 'han_sky': (0.60, 0.00, 0.15, 0.42), 'siege': (0.30, 0.00, 0.05, 0.42),
    'caster': (0.35, 0.00, 0.42, 0.40), 'ura': (0.04, 0.00, 0.10, 0.62), 'guardian': (0.08, 0.08, 0.10, 0.55),
    'tenno': (0.95, 0.95, 1.00, 0.45), 'minion': (0.50, 0.50, 0.50, 0.38), 'kame': (0.30, 0.22, 0.14, 0.35),
    'houten': (0.75, 0.15, 0.00, 0.42), 'hai': (0.32, 0.32, 0.32, 0.52), 'uzu': (0.00, 0.30, 0.55, 0.35),
    'uro': (0.15, 0.00, 0.32, 0.48), 'merc': (0.95, 0.75, 0.15, 0.22),
}

MOBS = []


def mob(ident, name, egg, look, components, groups=None, events=None, props=None):
    MOBS.append({'id': ident, 'name': name, 'egg': egg, 'look': look,
                 'bp': entity(ident, components, groups, events, props)})


han_family = ('tengai_han', 'monster', 'mob')
han_targets = targets(OMOTE_TARGETS + [KUI_MINOR], 28)
kui_targets = targets(OMOTE_TARGETS + [HAN], 36)
ally_targets = targets([HAN, KUI], 40)

# 攻城部隊が踏みつぶすブロック（1.26.60 の正しい名前。tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt で確かめる）
SIEGE_BREAKS = ['bamboo', 'bamboo_sapling', 'beetroot', 'brown_mushroom', 'carrots', 'carved_pumpkin', 'chorus_flower', 'chorus_plant',
                'deadbush', 'sunflower', 'tall_grass', 'large_fern', 'oak_leaves', 'birch_leaves', 'spruce_leaves', 'jungle_leaves',
                'acacia_leaves', 'dark_oak_leaves', 'lit_pumpkin', 'melon_block', 'melon_stem', 'potatoes', 'pumpkin', 'pumpkin_stem',
                'poppy', 'cornflower', 'dandelion', 'red_mushroom', 'reeds', 'oak_sapling', 'snow_layer', 'sweet_berry_bush',
                'short_grass', 'fern', 'turtle_egg', 'vine', 'waterlily', 'wheat', 'azalea', 'flowering_azalea', 'azalea_leaves',
                'azalea_leaves_flowered', 'glass', 'glass_pane', 'oak_fence', 'wooden_door']

mob('tengai:han_soldier', '反転歩兵', ('#3a0f14', '#9b2a35'),
    {'ce': 'vindicator', 'rc': 'vindicator', 'tint': 'han', 'arms': True},
    merge(family(*han_family, 'tengai_inf'), health(24), walker(0.33), melee(5), han_targets, despawning(),
          equip('soldier'), loot('soldier'), {'minecraft:collision_box': {'width': 0.6, 'height': 1.9},
                                               'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 6 : 0'},
                                               'minecraft:nameable': {}}))
mob('tengai:han_archer', '反転弩兵', ('#3a0f14', '#c26b33'),
    {'ce': 'pillager', 'rc': 'pillager', 'tint': 'han'},
    merge(family(*han_family, 'tengai_inf'), health(20), walker(0.32), han_targets, despawning(),
          equip('archer'), loot('soldier'),
          {'minecraft:shooter': {'def': 'minecraft:arrow'},
           'minecraft:behavior.ranged_attack': {'priority': 3, 'attack_interval_min': 1.4, 'attack_interval_max': 2.6, 'attack_radius': 16},
           'minecraft:collision_box': {'width': 0.6, 'height': 1.9},
           'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 6 : 0'}, 'minecraft:nameable': {}}))
mob('tengai:han_sky', '空の部隊', ('#5a0018', '#e04060'),
    {'ce': 'vex', 'rc': 'vex', 'tint': 'han_sky', 'scale': '1.3'},
    merge(family(*han_family, 'tengai_sky'), health(16), han_targets, despawning(), equip('sky'), loot('sky'),
          {'minecraft:attack': {'damage': 5},
           'minecraft:behavior.charge_attack': {'priority': 4},
           'minecraft:behavior.float': {'priority': 0},
           'minecraft:behavior.hurt_by_target': {'priority': 1},
           'minecraft:behavior.look_at_player': {'priority': 9, 'look_distance': 6},
           'minecraft:collision_box': {'width': 0.5, 'height': 0.9},
           'minecraft:physics': {'has_collision': False, 'has_gravity': False},
           'minecraft:movement': {'value': 1.0}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
           'minecraft:navigation.walk': {}, 'minecraft:can_climb': {}, 'minecraft:fire_immune': {},
           'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 5 : 0'}, 'minecraft:nameable': {}}))
mob('tengai:han_siege', '攻城部隊', ('#2a0008', '#6e5040'),
    {'ce': 'ravager', 'rc': 'ravager', 'tint': 'siege', 'scale': '1.15'},
    merge(family(*han_family, 'tengai_siege'), health(80), walker(0.3), melee(9, speed=1.2), han_targets, despawning(), loot('siege'),
          {'minecraft:knockback_resistance': {'value': 0.75},
           'minecraft:collision_box': {'width': 1.95, 'height': 2.2},
           'minecraft:break_blocks': {'breakable_blocks': SIEGE_BREAKS},
           'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 14 : 0'}, 'minecraft:nameable': {}}))
mob('tengai:han_caster', '反転術者', ('#2a0030', '#8a40b0'),
    {'ce': 'evocation_illager', 'rc': 'evoker', 'tint': 'caster'},
    merge(family(*han_family, 'tengai_caster'), health(30), walker(0.3), han_targets, despawning(), loot('caster'),
          {'minecraft:behavior.summon_entity': evoker_summons(),
           'minecraft:behavior.avoid_mob_type': {'priority': 2, 'entity_types': [{'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'}, 'max_dist': 5, 'walk_speed_multiplier': 1.0, 'sprint_speed_multiplier': 1.2}]},
           'minecraft:collision_box': {'width': 0.6, 'height': 1.9},
           'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 12 : 0'}, 'minecraft:nameable': {}}))

def elder(base):
    return {f'tengai:elder_{i}': health(int(base * (1 + 0.35 * i))) for i in (1, 2, 3)}


def elder_events():
    return {f'tengai:elder_{i}': {'add': {'component_groups': [f'tengai:elder_{i}']}} for i in (1, 2, 3)}


# v1.5.0 裏の自分：近づいたプレイヤーの装備を写し、その戦い方（近接・射撃・天蓋の武具の技・盾）をまねる。
# 強さ・技・持ち替えは scripts/ura_self.js。ここでは体と、戦い方ごとの動き（近接／間合いを取る）だけを用意する。
URA_SLOTS = ['slot.weapon.mainhand', 'slot.weapon.offhand', 'slot.armor.head', 'slot.armor.chest', 'slot.armor.legs', 'slot.armor.feet']
mob('tengai:ura_self', '裏の自分', ('#000000', '#5a3a8a'),
    {'ce': 'zombie10', 'rc': 'zombie', 'tint': 'ura', 'humanoid': True},
    merge(family('tengai_han', 'tengai_ura', 'tengai_major', 'monster', 'mob'), health(400), walker(0.36),
          targets([{'test': 'is_family', 'subject': 'other', 'value': 'player'}, {'test': 'is_family', 'subject': 'other', 'value': 'tengai_omote'}], 48),
          boss('裏の自分', 48), loot('ura_self'),
          # 写した装備は落とさない（八界風記の最強装備が増えないように）
          {'minecraft:equipment': {'table': 'loot_tables/tengai/equipment/none.json',
                                   'slot_drop_chance': [{'slot': sl, 'drop_chance': 0} for sl in URA_SLOTS]},
           'minecraft:collision_box': {'width': 0.6, 'height': 1.9}, 'minecraft:knockback_resistance': {'value': 0.6},
           'minecraft:fire_immune': {}, 'minecraft:breathable': {'breathes_air': True, 'breathes_water': True, 'total_supply': 15, 'suffocate_time': 0},
           'minecraft:persistent': {},
           'minecraft:experience_reward': {'on_death': '80'}, 'minecraft:nameable': {'always_show': True, 'allow_name_tag_renaming': False}}),
    {**elder(400),
     'tengai:style_melee': melee(4, speed=1.3),
     'tengai:style_ranged': {'minecraft:shooter': {'def': 'minecraft:arrow'},
                             'minecraft:behavior.ranged_attack': {'priority': 3, 'attack_interval_min': 2.5, 'attack_interval_max': 4,
                                                                  'attack_radius': 16, 'speed_multiplier': 1.2}}},
    {**elder_events(),
     'tengai:style_melee': {'add': {'component_groups': ['tengai:style_melee']}, 'remove': {'component_groups': ['tengai:style_ranged']}},
     'tengai:style_ranged': {'add': {'component_groups': ['tengai:style_ranged']}, 'remove': {'component_groups': ['tengai:style_melee']}},
     'minecraft:entity_spawned': {'add': {'component_groups': ['tengai:style_melee']}}})
mob('tengai:pillar_guardian', '天柱の守護者', ('#000000', '#d0d0d0'),
    {'ce': 'vindicator', 'rc': 'vindicator', 'tint': 'guardian', 'arms': True, 'scale': '1.9'},
    merge(family('tengai_han', 'tengai_boss', 'monster', 'mob'), health(260), walker(0.3), melee(12),
          targets([{'test': 'is_family', 'subject': 'other', 'value': 'player'}], 32), boss('天柱の守護者', 48), equip('guardian'), loot('guardian'),
          {'minecraft:collision_box': {'width': 1.1, 'height': 3.4}, 'minecraft:knockback_resistance': {'value': 0.9},
           'minecraft:experience_reward': {'on_death': '60'}, 'minecraft:nameable': {}}),
    elder(260), elder_events())
mob('tengai:ura_tenno', '逆さ城の主・裏天王', ('#ffffff', '#202020'),
    {'ce': 'zombie10', 'rc': 'zombie', 'tint': 'tenno', 'humanoid': True, 'scale': '4.0'},
    merge(family('tengai_han', 'tengai_boss', 'monster', 'mob'), health(3200), walker(0.32), melee(22, speed=1.3),
          targets([{'test': 'is_family', 'subject': 'other', 'value': 'player'}, {'test': 'is_family', 'subject': 'other', 'value': 'tengai_omote'}], 64),
          boss('逆さ城の主・裏天王', 128), equip('tenno'), loot('tenno'),
          {'minecraft:collision_box': {'width': 2.2, 'height': 7.6}, 'minecraft:knockback_resistance': {'value': 1},
           'minecraft:fire_immune': {}, 'minecraft:experience_reward': {'on_death': '500'}, 'minecraft:nameable': {}}),
    elder(3200), elder_events())
mob('tengai:kui_minion', '灰の眷属', ('#404040', '#909090'),
    {'ce': 'enderman', 'rc': 'enderman', 'tint': 'minion', 'scale': '0.85'},
    merge(family('tengai_kui', 'tengai_kui_minor', 'monster', 'mob'), health(32), walker(0.32), melee(6), kui_targets, despawning(), loot('minion'),
          {'minecraft:collision_box': {'width': 0.6, 'height': 2.5},
           'minecraft:experience_reward': {'on_death': 'query.last_hit_by_player ? 7 : 0'}, 'minecraft:nameable': {}}))

# v1.5.0：見た目の大きさ（scale）・当たり判定（w, h）を合わせた（scripts/giants.js の GIANT_BODY と同じ大きさ）。
# 体力も倍にした（1 撃で減る量は giants.js で最大体力の 4% まで）
GIANT_SPECS = [
    ('kame', '地鳴りの大亀', 'turtle', 'turtle', '5.5', 3400, ('#3a2a18', '#7a9a50'), (12, 6)),
    ('houten', '崩天竜', 'phantom', 'phantom', '6.5', 3000, ('#3a0800', '#e05010'), (10, 4)),
    ('hai', '灰の巨人', 'iron_golem', 'iron_golem', '6.7', 4000, ('#303030', '#a0a0a0'), (10, 18)),
    ('uzu', '渦の王', 'elder_guardian', 'guardian', '4.3', 3200, ('#002838', '#40a0c0'), (10, 10)),
    ('uro', '虚', 'enderman', 'enderman', '7', 3600, ('#0a0010', '#6020a0'), (4, 20)),
]
for key, name, ce, rc, scale, hp, egg, (w, h) in GIANT_SPECS:
    mob(f'tengai:kui_{key}', name, egg, {'ce': ce, 'rc': rc, 'tint': key, 'scale': scale, 'elder_tex': ce == 'elder_guardian', 'giant': key},
        merge(family('tengai_kui', 'tengai_giant', 'tengai_boss', 'monster', 'mob'), health(hp), scripted_body(),
              {'minecraft:boss': {'name': name, 'hud_range': 160, 'should_darken_sky': True}}, loot(f'giant_{key}'),
              {'minecraft:collision_box': {'width': w, 'height': h}, 'minecraft:attack': {'damage': 16},
               'minecraft:breathable': {'breathes_air': True, 'breathes_water': True, 'breathes_solids': True, 'total_supply': 15, 'suffocate_time': 0},
               'minecraft:experience_reward': {'on_death': '300'}, 'minecraft:nameable': {}}),
        elder(hp), elder_events())

HAN_HP = {'tengai:han_soldier': 24, 'tengai:han_archer': 20, 'tengai:han_sky': 16, 'tengai:han_siege': 80, 'tengai:han_caster': 30,
          'tengai:kui_minion': 32}

# v1.2.0 竜は竜の姿：バニラの竜の形・動き・死の演出を使い、絵だけ塗り直す
# （本体色・光る色・大きさ。ura は裏の形の色。kui_houten＝崩天竜も幻影から本物の竜へ）
DRAGON_LOOKS = {
    'tengai:dragon_form': {'main': (16, 16, 24), 'glow': (216, 178, 74), 'scale': '1.0', 'ura': ((26, 8, 12), (230, 66, 74))},
    'tengai:kui_houten': {'main': (28, 10, 6), 'glow': (228, 94, 24), 'scale': '0.85', 'ura': None},
}
for m in MOBS:
    if m['id'] in HAN_HP:
        ent = m['bp']['minecraft:entity']
        ent.setdefault('component_groups', {}).update(elder(HAN_HP[m['id']]))
        ent.setdefault('events', {}).update(elder_events())

# 二柱（見た目をそろえた天蓋戦争の独自の MOB。本物のウィザーとエンダードラゴンは変えない）
form_groups = {}
form_events = {}
for i, (fam, nm) in enumerate([('tengai_omote', '楔の刃'), ('tengai_han', '裏の枯れ王'), ('tengai_kui', '枯れ王')]):
    form_groups[f'tengai:form_{i}'] = merge({'minecraft:variant': {'value': i}}, family(fam, 'tengai_pillar_god', 'mob'), boss(nm, 160))
    form_events[f'tengai:form_{i}'] = {'add': {'component_groups': [f'tengai:form_{i}']}}
mob('tengai:wither_form', '天地分けの刃', ('#101010', '#e0e0e0'),
    {'ce': 'wither', 'rc': 'wither_boss', 'tint': 'variant3', 'base_scale': '6'},
    merge(health(1500), scripted_body(), loot('wither_form'),
          {'minecraft:collision_box': {'width': 3, 'height': 7}, 'minecraft:nameable': {}, 'minecraft:experience_reward': {'on_death': '200'}}),
    form_groups, form_events)
dragon_groups = {}
dragon_events = {}
for i, (fam, nm) in enumerate([('tengai_omote', '番竜'), ('tengai_han', '裏竜')]):
    dragon_groups[f'tengai:form_{i}'] = merge({'minecraft:variant': {'value': i}}, family(fam, 'tengai_pillar_god', 'mob'), boss(nm, 200))
    dragon_events[f'tengai:form_{i}'] = {'add': {'component_groups': [f'tengai:form_{i}']}}
mob('tengai:dragon_form', '天の番竜', ('#101018', '#c0a040'),
    {'ce': 'ender_dragon', 'rc': 'ender_dragon', 'tint': 'variant2'},
    merge(health(2000), scripted_body(), loot('dragon_form'),
          {'minecraft:collision_box': {'width': 6, 'height': 4}, 'minecraft:nameable': {}, 'minecraft:experience_reward': {'on_death': '300'}}),
    dragon_groups, dragon_events)

mob('tengai:piglin_merc', 'ピグリンの傭兵', ('#a06040', '#f0c020'),
    {'ce': 'piglin_brute', 'rc': 'piglin', 'tint': 'merc'},
    merge(family('tengai_neutral', 'piglin_merc', 'mob'), health(40), walker(0.35), melee(8), equip('merc'),
          {'minecraft:collision_box': {'width': 0.6, 'height': 1.9}, 'minecraft:fire_immune': {}, 'minecraft:nameable': {},
           'minecraft:tameable': {'probability': 1.0, 'tame_items': 'gold_ingot', 'tame_event': {'event': 'tengai:hired', 'target': 'self'}},
           'minecraft:despawn': {'despawn_from_distance': {'min_distance': 96, 'max_distance': 128}}}),
    {'tengai:hired': merge(family('tengai_omote', 'piglin_merc', 'mob'), ally_targets,
                           {'minecraft:is_tamed': {}, 'minecraft:behavior.follow_owner': {'priority': 4, 'speed_multiplier': 1.2, 'start_distance': 10, 'stop_distance': 3},
                            'minecraft:despawn': {'despawn_from_distance': {'min_distance': 512, 'max_distance': 1024}}}),
     # 放っておくと、その地域で強い反転軍に付く（金を渡せば、また雇い直せる）
     'tengai:turned': merge(family('tengai_han', 'piglin_merc', 'monster', 'mob'), han_targets)},
    {'tengai:hired': {'add': {'component_groups': ['tengai:hired']}, 'remove': {'component_groups': ['tengai:turned']}},
     'tengai:turn_han': {'add': {'component_groups': ['tengai:turned']}}})

# 落ちてくる裏界の立方体（見た目だけ。当たり判定も重力もなく、台本で動かす）
FALLING = entity('tengai:falling_block', {
    'minecraft:type_family': {'family': ['tengai_fx', 'inanimate']},
    'minecraft:health': {'value': 1, 'max': 1},
    'minecraft:collision_box': {'width': 0.1, 'height': 0.1},
    'minecraft:physics': {'has_gravity': False, 'has_collision': False},
    'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
    'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
    'minecraft:fire_immune': {},
    'minecraft:timer': {'looping': False, 'time': [40, 40], 'time_down_event': {'event': 'tengai:expire', 'target': 'self'}},
    'minecraft:conditional_bandwidth_optimization': {},
}, {'tengai:expired': {'minecraft:instant_despawn': {}}}, {'tengai:expire': {'add': {'component_groups': ['tengai:expired']}}},
    props={'tengai:look': {'type': 'int', 'range': [0, 63], 'default': 0, 'client_sync': True},
           'tengai:size': {'type': 'int', 'range': [1, 8], 'default': 3, 'client_sync': True}},
    spawnable=False)


# ---------------------------------------------------------------- client entity
def client_entity(m) -> tuple[dict, dict]:
    look = m['look']
    ident = m['id']
    short = ident.split(':')[1]
    if look['ce'] == 'zombie10':
        src = vanilla_old('zombie10')
    else:
        src = vanilla(f"entity/{look['ce']}.entity.json")
        if src.get('format_version') not in CLASSIC_CE_FORMATS:
            src = vanilla(f"entity/{look['ce']}.entity.json", CLASSIC_REF)
    assert src.get('format_version') in CLASSIC_CE_FORMATS, (ident, src.get('format_version'))
    ce = copy.deepcopy(src['minecraft:client_entity'])
    d = ce['description']
    d['identifier'] = ident
    d.pop('min_engine_version', None)
    if look.get('humanoid'):
        d['geometry'] = {'default': 'geometry.humanoid.custom'}
        d['textures'] = {'default': 'textures/entity/steve'}
        d['materials'] = {'default': 'entity_alphatest'}
        d['enable_attachables'] = True
        d.pop('animation_controllers', None)
        d['scripts'] = {
            'pre_animation': ["variable.tcos0 = (Math.cos(query.modified_distance_moved * 38.17) * query.modified_move_speed / variable.gliding_speed_value) * 57.3;"],
            'animate': ['humanoid_base_pose', {'look_at_target_default': '1.0'}, 'move', 'attack.rotations', 'bob', 'holding'],
        }
    if look['ce'] == 'ender_dragon':
        pre = d['scripts']['pre_animation']
        d['scripts']['pre_animation'] = [p.replace('query.wing_flap_position', 'math.mod(query.life_time * 0.9, 1.0)') for p in pre]
    if look.get('base_scale'):
        pre = d['scripts']['pre_animation']
        d['scripts']['pre_animation'] = [re.sub(r'variable\.base_scale = [0-9.]+;', f"variable.base_scale = {look['base_scale']};", p) for p in pre]
    if look.get('scale'):
        d.setdefault('scripts', {})
        old = d['scripts'].get('scale')
        d['scripts']['scale'] = f"({old}) * {look['scale']}" if old and old not in ('1.0', '1') else look['scale']
    d['render_controllers'] = [f'controller.render.tengai.{short}']
    d['spawn_egg'] = {'base_color': m['egg'][0], 'overlay_color': m['egg'][1]}
    rc = render_controller(look, short)
    fmt = '1.10.0' if look.get('humanoid') else src['format_version']
    if fmt != '1.8.0':
        # 1.10.0 以降の書式に古い animation_controllers 欄があると、アドオンでは
        # クライアント定義ごと読み込まれず、卵の絵も姿も消える（バニラの creeper /
        # iron_golem / phantom は残しているが、そのまま写すと壊れる）。
        # コントローラは animations と scripts.animate にも書かれているので消してよい。
        d.pop('animation_controllers', None)
    return {'format_version': fmt, 'minecraft:client_entity': ce}, rc


def vanilla_old(name):
    # 古い形式（v1.0）の zombie。人型の動きの定義だけを使う
    CACHE.mkdir(parents=True, exist_ok=True)
    local = CACHE / f'{name}.json'
    if not local.exists():
        raw = subprocess.run(['gh', 'api', 'repos/Mojang/bedrock-samples/contents/resource_pack/entity/zombie.entity.json?ref=v1.20.0.1',
                              '-H', 'Accept: application/vnd.github.raw'], capture_output=True, text=True).stdout
        if not raw.strip().startswith('{') or 'humanoid' not in raw:
            raw = (Path('/tmp/bs') / 'zombie10.json').read_text(encoding='utf-8')
        local.write_text(raw, encoding='utf-8')
    return json.loads(local.read_text(encoding='utf-8'))


RC_SOURCE = {
    'vindicator': ('vindicator', 'controller.render.vindicator'), 'pillager': ('pillager', 'controller.render.pillager'),
    'vex': ('vex', 'controller.render.vex'), 'ravager': ('ravager', 'controller.render.ravager'),
    'evoker': ('evoker', 'controller.render.evoker'), 'zombie': ('zombie', 'controller.render.zombie'),
    'enderman': ('enderman', 'controller.render.enderman'), 'turtle': ('turtle', 'controller.render.turtle'),
    'phantom': ('phantom', 'controller.render.phantom'), 'iron_golem': ('iron_golem', 'controller.render.iron_golem'),
    'guardian': ('guardian', 'controller.render.guardian'), 'wither_boss': ('wither_boss', 'controller.render.wither_boss'),
    'ender_dragon': ('ender_dragon', 'controller.render.ender_dragon_default'), 'piglin': ('piglin', 'controller.render.piglin'),
}


def render_controller(look, short):
    file, name = RC_SOURCE[look['rc']]
    src = vanilla(f'render_controllers/{file}.render_controllers.json')['render_controllers']
    rc = copy.deepcopy(src.get(name) or next(iter(src.values())))
    if look['rc'] == 'iron_golem':
        rc = {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']}
    if look['rc'] in ('wither_boss', 'ender_dragon', 'turtle', 'piglin'):
        rc.pop('arrays', None)
        rc['textures'] = ['Texture.default']
        rc['geometry'] = 'Geometry.default'
    if look.get('elder_tex'):
        rc['textures'] = ['Texture.elder']
        rc['materials'] = [{'*': 'Material.default'}]
    if look.get('arms'):
        rc['part_visibility'] = [{'*': True}, {'arms': False}]
    if look.get('humanoid'):
        rc['part_visibility'] = [{'*': True}]
    t = look['tint']
    if t == 'variant3':
        rc['overlay_color'] = {'r': 'query.variant == 0 ? 0.95 : (query.variant == 1 ? 0.35 : 0.30)',
                               'g': 'query.variant == 0 ? 0.92 : (query.variant == 1 ? 0.00 : 0.30)',
                               'b': 'query.variant == 0 ? 0.80 : (query.variant == 1 ? 0.10 : 0.28)',
                               'a': 'query.variant == 0 ? 0.40 : 0.45'}
    elif t == 'variant2':
        rc['overlay_color'] = {'r': 'query.variant == 0 ? 0.95 : 0.60', 'g': 'query.variant == 0 ? 0.80 : 0.00',
                               'b': 'query.variant == 0 ? 0.35 : 0.10', 'a': 'query.variant == 0 ? 0.28 : 0.45'}
    else:
        r, g, b, a = TINT[t]
        rc['overlay_color'] = {'r': str(r), 'g': str(g), 'b': str(b), 'a': str(a)}
    if look.get('giant'):  # 天喰いは専用の絵なので色を重ねない（ひびや火口の光が濁らないように）。傷つくと赤く光る
        rc['overlay_color'] = {'r': '1.0', 'g': '0.25', 'b': '0.05',
                               'a': "math.clamp(1 - query.health / math.max(1, query.max_health), 0, 1) * 0.35"}
    return {f'controller.render.tengai.{short}': rc}


# ---------------------------------------------------------------- 天変の帯電クリーパー（v1.2.0）
# 災害級や上位の異形が呼ぶ「天変」。姿の見えない帯電クリーパーが周囲にいっせいに現れ、そのまま即時に爆発する。
# 威力はふつうのクリーパー（3）・帯電（6）の 2 倍以上の 14。守り（結界・縄張り）の中は destruction.js が壊れなくする。
def cataclysm_entity():
    write(BP / 'entities' / 'cataclysm.json', {'format_version': '1.26.0', 'minecraft:entity': {
        'description': {'identifier': 'tengai:cataclysm', 'is_spawnable': False, 'is_summonable': True, 'is_experimental': False},
        'components': {
            'minecraft:type_family': {'family': ['creeper', 'monster', 'mob']},
            'minecraft:collision_box': {'width': 0.6, 'height': 1.7},
            'minecraft:health': {'value': 20, 'max': 20},
            'minecraft:physics': {},
            'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': True},
            'minecraft:movement': {'value': 0.24},
            'minecraft:navigation.walk': {'avoid_water': True, 'avoid_damage_blocks': True},
            'minecraft:jump.static': {},
            'minecraft:breathable': {'total_supply': 15, 'suffocate_time': 0},
            'minecraft:is_charged': {},
            'minecraft:explode': {'causes_fire': False, 'fuse_lit': True, 'power': 14, 'destroy_affected_by_griefing': True,
                                  'fuse_length': 0.5},
            'minecraft:loot': {'table': 'loot_tables/entities/empty.json'},
            'minecraft:behavior.float': {'priority': 0},
        }}})
    write(RP / 'entity' / 'cataclysm.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'tengai:cataclysm', 'materials': {'default': 'entity_alphatest'},
        'textures': {'default': 'textures/entity/tengai/cataclysm'},
        'geometry': {'default': 'geometry.tengai.cataclysm'},
        'render_controllers': ['controller.render.tengai.creature']}}})
    write(RP / 'models' / 'entity' / 'tengai_cataclysm.geo.json', {'format_version': '1.10.0', 'minecraft:geometry': [{
        'description': {'identifier': 'geometry.tengai.cataclysm', 'texture_width': 4, 'texture_height': 4,
                        'visible_bounds_width': 1, 'visible_bounds_height': 1, 'visible_bounds_offset': [0, 0.5, 0]},
        'bones': [{'name': 'root', 'pivot': [0, 0, 0]}]}]})
    from PIL import Image
    p = RP / 'textures/entity/tengai/cataclysm.png'
    p.parent.mkdir(parents=True, exist_ok=True)
    Image.new('RGBA', (4, 4), (0, 0, 0, 0)).save(p)


def falling_client():
    from_variants = load_variants()
    textures = {f't{i}': path for i, (_, path) in enumerate(from_variants)}
    see = set(load_see_through())
    mats = ['Material.clear' if bid in see else 'Material.default' for bid, _ in from_variants]
    ce = {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'tengai:falling_block',
        'materials': {'default': 'entity_alphatest', 'clear': 'entity_alphablend'},
        'textures': textures,
        'geometry': {'default': 'geometry.tengai.cube'},
        'scripts': {'scale': "query.property('tengai:size')"},
        'render_controllers': ['controller.render.tengai.falling_block'],
    }}}
    rc = {'controller.render.tengai.falling_block': {
        'arrays': {'textures': {'Array.looks': [f'Texture.t{i}' for i in range(len(from_variants))]},
                   'materials': {'Array.mats': mats}},
        'geometry': 'Geometry.default',
        'materials': [{'*': "Array.mats[query.property('tengai:look')]"}],
        'textures': ["Array.looks[query.property('tengai:look')]"],
    }}
    face = {'uv': [0, 0], 'uv_size': [16, 16]}
    geo = {'format_version': '1.12.0', 'minecraft:geometry': [{
        'description': {'identifier': 'geometry.tengai.cube', 'texture_width': 16, 'texture_height': 16,
                        'visible_bounds_width': 10, 'visible_bounds_height': 10, 'visible_bounds_offset': [0, 2, 0]},
        'bones': [{'name': 'root', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-8, 0, -8], 'size': [16, 16, 16],
                   'uv': {k: dict(face) for k in ['north', 'south', 'east', 'west', 'up', 'down']}}]}]}]}
    return ce, rc, geo


def load_variants():
    src = (BP / 'scripts' / 'core' / 'island_core.js').read_text(encoding='utf-8')
    block = src.split('export const BLOCK_VARIANTS = Object.freeze([', 1)[1].split(']);', 1)[0]
    return re.findall(r"\['([a-z_]+)', '([a-z_/]+)'\]", block)


def load_see_through():
    src = (BP / 'scripts' / 'core' / 'island_core.js').read_text(encoding='utf-8')
    line = src.split('export const SEE_THROUGH', 1)[1].split('\n', 1)[0]
    return re.findall(r"'([a-z_]+)'", line)


# ---------------------------------------------------------------- ブロック
BLOCKS = {
    'kusabi': {'name': '楔', 'light': 15, 'mine': False, 'resist': 3600000, 'color': '#f0e6c0', 'sound': 'amethyst_block'},
    'pillar_core': {'name': '柱核', 'light': 12, 'mine': 4.0, 'resist': 1200, 'color': '#a01020', 'sound': 'amethyst_block', 'loot': True},
    'rift_core': {'name': '裂け目の核', 'light': 10, 'mine': 2.5, 'resist': 30, 'color': '#5020a0', 'sound': 'glass', 'loot': True},
    'tenkou_ore': {'name': '天鉱', 'light': 4, 'mine': 4.5, 'resist': 9, 'color': '#2a3a48', 'sound': 'deepslate', 'loot': True},
    'ward': {'name': '結界石', 'light': 6, 'mine': 3.0, 'resist': 1200, 'color': '#d8e8f0', 'sound': 'stone'},
    'forge': {'name': '楔炉の炉心', 'light': 14, 'mine': False, 'resist': 3600000, 'color': '#ff8020', 'sound': 'stone'},
    # v1.5.0 落ちてくる裏界への対処法（scripts/shizume.js）。力（tengai:charge 0〜4）が尽きると光が消える
    'shizume': {'name': '天鎮めの灯', 'light': 15, 'mine': 2.5, 'resist': 3600000, 'color': '#a0e8ff', 'sound': 'amethyst_block',
                'states': {'tengai:charge': [0, 1, 2, 3, 4]}, 'off_texture': 'tengai_shizume_off'},
    # v1.1.0 広い守り。守りはみな高さ無制限（真上・真下のどこで壊されようとも効く）
    'great_ward': {'name': '大結界の柱', 'light': 14, 'mine': 3.5, 'resist': 3600, 'color': '#cfe4ff', 'sound': 'stone'},
    'keystone': {'name': '天守の要石', 'light': 15, 'mine': 4.0, 'resist': 3600, 'color': '#1e2a50', 'sound': 'stone'},
}


def block_json(key, spec):
    comps = {
        'minecraft:display_name': f'tile.tengai:{key}.name',
        'minecraft:geometry': 'minecraft:geometry.full_block',
        'minecraft:material_instances': {'*': {'texture': f'tengai_{key}', 'render_method': 'opaque'}},
        'minecraft:map_color': spec['color'],
        'minecraft:light_emission': spec['light'],
        'minecraft:light_dampening': 15,
        'minecraft:destructible_by_explosion': {'explosion_resistance': spec['resist']},
    }
    if spec['mine'] is False:
        comps['minecraft:destructible_by_mining'] = False
    else:
        comps['minecraft:destructible_by_mining'] = {'seconds_to_destroy': spec['mine']}
    if spec.get('loot'):
        comps['minecraft:loot'] = f'loot_tables/tengai/blocks/{key}.json'
    desc = {'identifier': f'tengai:{key}', 'menu_category': {'category': 'construction'}}
    block = {'description': desc, 'components': comps}
    if spec.get('states'):
        desc['states'] = spec['states']
        state = next(iter(spec['states']))
        block['permutations'] = [
            {'condition': f"q.block_state('{state}') == 0", 'components': {
                'minecraft:light_emission': 2,
                'minecraft:material_instances': {'*': {'texture': spec['off_texture'], 'render_method': 'opaque'}}}},
            {'condition': f"q.block_state('{state}') == 1", 'components': {'minecraft:light_emission': 9}},
            {'condition': f"q.block_state('{state}') == 2", 'components': {'minecraft:light_emission': 12}},
        ]
    return {'format_version': '1.26.60', 'minecraft:block': block}


# ---------------------------------------------------------------- アイテム
PARTS = {
    'part_kame': '大亀の甲羅', 'part_houten': '崩天竜の角', 'part_hai': '灰の巨人の核', 'part_uzu': '渦の王の鱗',
    'part_uro': '虚のかけら', 'tenkou': '天鉱のかけら', 'ura_shard': '裏の欠片',
}
SIGIL_ITEMS = {
    'sigil_kame': ('大亀の甲羅の印', 'part_kame'), 'sigil_houten': ('崩天竜の角の印', 'part_houten'),
    'sigil_hai': ('灰の巨人の核の印', 'part_hai'), 'sigil_uzu': ('渦の王の鱗の印', 'part_uzu'),
    'sigil_uro': ('虚のかけらの印', 'part_uro'), 'sigil_tenkou': ('天鉱の印', 'tenkou'), 'sigil_ura': ('裏写しの印', 'ura_shard'),
}


def item_json(key, name_key, *, stack=64, use=False, glint=False, extra=None):
    comps = {'minecraft:display_name': {'value': name_key}, 'minecraft:icon': f'tengai_{key}', 'minecraft:max_stack_size': stack}
    if glint:
        comps['minecraft:glint'] = True
    if use:
        comps['tengai:use'] = {}
        comps['minecraft:interact_button'] = 'action.interact.tengai.use'
    comps.update(extra or {})
    return {'format_version': '1.26.0', 'minecraft:item': {
        'description': {'identifier': f'tengai:{key}', 'menu_category': {'category': 'items' if not extra else 'equipment'}},
        'components': comps}}


# レシピは最初からレシピ本に見える（材料を拾うまで隠さない。うちのアドオン共通の決まり：tools/sync_crafting_unlocks.py）
ALWAYS_UNLOCKED = {'context': 'AlwaysUnlocked'}


def shapeless(key, ingredients, result, count=1):
    return {'format_version': '1.21.90', 'minecraft:recipe_shapeless': {
        'description': {'identifier': f'tengai:{key}'}, 'tags': ['crafting_table'],
        'unlock': ALWAYS_UNLOCKED,
        'ingredients': [{'item': i, 'count': c} for i, c in ingredients],
        'result': {'item': result, 'count': count}}}


def shaped(key, pattern, keymap, result, count=1):
    return {'format_version': '1.21.90', 'minecraft:recipe_shaped': {
        'description': {'identifier': f'tengai:{key}'}, 'tags': ['crafting_table'],
        'unlock': ALWAYS_UNLOCKED,
        'pattern': pattern, 'key': {k: {'item': v} for k, v in keymap.items()},
        'result': {'item': result, 'count': count}}}


def loot_table(entries):
    pools = []
    for e in entries:
        item, lo, hi, chance = (list(e) + [1.0])[:4]
        entry = {'type': 'item', 'name': item, 'weight': 1,
                 'functions': [{'function': 'set_count', 'count': {'min': lo, 'max': hi}}]}
        pool = {'rolls': 1, 'entries': [entry]}
        if chance < 1:
            pool['conditions'] = [{'condition': 'random_chance', 'chance': chance}]
        pools.append(pool)
    return {'pools': pools}


def equipment(mainhand, armor=()):
    slots = [{'slot': 'slot.weapon.mainhand', 'item': mainhand}] + [{'slot': s, 'item': i} for s, i in armor]
    return {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': s['item'], 'weight': 1}]} for s in slots]}, slots


# ---------------------------------------------------------------- 絵（16×16 の小さい絵だけ）
def pixel_art():
    import random
    from PIL import Image, ImageDraw
    out = {}

    def img(seed, base, accent, kind):
        rnd = random.Random(seed)
        im = Image.new('RGBA', (16, 16), base)
        d = ImageDraw.Draw(im)
        for _ in range(40):
            x, y = rnd.randrange(16), rnd.randrange(16)
            c = tuple(max(0, min(255, v + rnd.randint(-18, 18))) for v in base[:3]) + (255,)
            d.point((x, y), c)
        if kind == 'crystal':
            d.polygon([(8, 1), (12, 8), (8, 15), (4, 8)], fill=accent)
            d.line([(8, 2), (8, 14)], fill=(255, 255, 255, 255))
        elif kind == 'ore':
            for _ in range(7):
                x, y = rnd.randrange(1, 14), rnd.randrange(1, 14)
                d.rectangle([x, y, x + 1, y + 1], fill=accent)
        elif kind == 'swirl':
            for r in range(7, 0, -2):
                d.ellipse([8 - r, 8 - r, 8 + r, 8 + r], outline=accent)
        elif kind == 'rune':
            d.rectangle([2, 2, 13, 13], outline=accent)
            d.line([(4, 8), (11, 8)], fill=accent)
            d.line([(8, 4), (8, 11)], fill=accent)
        elif kind == 'fire':
            d.rectangle([4, 4, 11, 11], fill=(30, 20, 20, 255))
            d.ellipse([5, 5, 10, 10], fill=accent)
        return im

    blocks = {
        'kusabi': ((70, 70, 80, 255), (255, 240, 170, 255), 'crystal'),
        'pillar_core': ((30, 10, 14, 255), (220, 30, 50, 255), 'crystal'),
        'rift_core': ((20, 10, 30, 255), (160, 80, 255, 255), 'swirl'),
        'tenkou_ore': ((48, 50, 56, 255), (90, 230, 255, 255), 'ore'),
        'ward': ((200, 210, 216, 255), (60, 140, 200, 255), 'rune'),
        'forge': ((40, 34, 36, 255), (255, 140, 40, 255), 'fire'),
        'shizume': ((40, 60, 80, 255), (160, 232, 255, 255), 'crystal'),
        'shizume_off': ((40, 44, 52, 255), (70, 90, 110, 255), 'crystal'),
        'great_ward': ((208, 224, 240, 255), (70, 160, 225, 255), 'rune'),
        'keystone': ((30, 34, 56, 255), (244, 204, 96, 255), 'rune'),
    }
    for i, (k, (base, acc, kind)) in enumerate(blocks.items()):
        out[f'textures/blocks/tengai_{k}.png'] = img(100 + i, base, acc, kind)

    def item(seed, color, shape):
        rnd = random.Random(seed)
        im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        dark = tuple(max(0, v - 70) for v in color[:3]) + (255,)
        if shape == 'shard':
            d.polygon([(8, 1), (13, 7), (9, 15), (3, 9)], fill=color, outline=dark)
        elif shape == 'horn':
            d.polygon([(3, 14), (6, 6), (12, 1), (9, 9), (7, 15)], fill=color, outline=dark)
        elif shape == 'shell':
            d.ellipse([1, 4, 14, 13], fill=color, outline=dark)
            d.line([(4, 8), (11, 8)], fill=dark)
            d.line([(7, 5), (7, 12)], fill=dark)
        elif shape == 'orb':
            d.ellipse([3, 3, 12, 12], fill=color, outline=dark)
            d.point((6, 6), (255, 255, 255, 255))
        elif shape == 'scale':
            for k in range(3):
                d.ellipse([2 + k * 3, 3 + k * 3, 9 + k * 3, 10 + k * 3], fill=color, outline=dark)
        elif shape == 'sigil':
            d.ellipse([1, 1, 14, 14], fill=(30, 26, 40, 255), outline=color)
            d.polygon([(8, 3), (12, 8), (8, 13), (4, 8)], outline=color)
            d.point((8, 8), color)
        elif shape == 'record':
            d.rectangle([3, 2, 12, 13], fill=(200, 190, 170, 255), outline=(90, 60, 40, 255))
            for y in (5, 7, 9, 11):
                d.line([(5, y), (10, y)], fill=(80, 60, 60, 255))
            d.point((11, 3), color)
        elif shape == 'blade':
            d.line([(3, 13), (13, 3)], fill=color, width=2)
            d.line([(2, 14), (5, 11)], fill=(90, 60, 40, 255), width=2)
            d.line([(4, 10), (6, 12)], fill=dark)
        elif shape == 'hammer':
            d.line([(4, 13), (10, 7)], fill=(110, 80, 50, 255), width=2)
            d.rectangle([8, 2, 14, 7], fill=color, outline=dark)
        for _ in range(4):
            x, y = rnd.randrange(16), rnd.randrange(16)
            if im.getpixel((x, y))[3]:
                d.point((x, y), tuple(min(255, v + 40) for v in color[:3]) + (255,))
        return im

    items = {
        'part_kame': ((120, 150, 80, 255), 'shell'), 'part_houten': ((230, 90, 30, 255), 'horn'),
        'part_hai': ((150, 150, 150, 255), 'orb'), 'part_uzu': ((60, 170, 210, 255), 'scale'),
        'part_uro': ((120, 40, 200, 255), 'shard'), 'tenkou': ((90, 230, 255, 255), 'shard'),
        'ura_shard': ((180, 30, 60, 255), 'shard'), 'ura_record': ((180, 30, 60, 255), 'record'),
        'tenkou_blade': ((150, 240, 255, 255), 'blade'), 'kusabi_hammer': ((240, 220, 150, 255), 'hammer'),
        # 天蓋の武具 v1.1.0 の 9 挺と、まもりの道具・大鎧。tools/tengai_art/items/ の絵で置き換わる
        'hanki_naginata': ((220, 226, 238, 255), 'blade'), 'kuiga_kusarigama': ((130, 138, 148, 255), 'blade'),
        'kokaku_tessen': ((96, 84, 128, 255), 'blade'), 'gokuen_kote': ((252, 122, 48, 255), 'hammer'),
        'seitsui_yumi': ((232, 230, 210, 255), 'blade'), 'shoheki_tate': ((186, 198, 220, 255), 'hammer'),
        'jabara_ken': ((146, 42, 44, 255), 'blade'), 'hashira_oobachi': ((240, 218, 140, 255), 'hammer'),
        'saiyaku_maken': ((124, 22, 32, 255), 'blade'),
        'white_flag': ((244, 244, 240, 255), 'record'), 'territory_map': ((198, 178, 128, 255), 'record'),
        'shogun_helmet': ((40, 46, 72, 255), 'orb'), 'shogun_chest': ((40, 46, 72, 255), 'orb'),
        'shogun_leggings': ((40, 46, 72, 255), 'orb'), 'shogun_boots': ((40, 46, 72, 255), 'orb'),
        # 天蓋の武具（v1.4.0）。tools/tengai_art/items/ の絵で置き換わる
        'kame_halberd': ((140, 200, 90, 255), 'hammer'), 'hai_spear': ((255, 140, 60, 255), 'blade'),
        'uzu_scythe': ((70, 190, 240, 255), 'blade'), 'uro_twinblade': ((170, 80, 255, 255), 'blade'),
        'houten_greatsword': ((255, 110, 40, 255), 'blade'), 'ura_staff': ((230, 50, 80, 255), 'blade'),
        'tenno_tachi': ((255, 240, 160, 255), 'blade'),
    }
    sig_colors = {'kame': (140, 200, 90, 255), 'houten': (255, 110, 40, 255), 'hai': (190, 190, 190, 255),
                  'uzu': (70, 190, 240, 255), 'uro': (170, 80, 255, 255), 'tenkou': (120, 240, 255, 255), 'ura': (230, 50, 80, 255)}
    for k, c in sig_colors.items():
        items[f'sigil_{k}'] = (c, 'sigil')
    for i, (k, (c, shape)) in enumerate(items.items()):
        out[f'textures/items/tengai_{k}.png'] = item(200 + i, c, shape)
    return out


# ---------------------------------------------------------------- 霧
FOGS = {
    'fog_omote': ('#b8d4f0', '#9ab0c8', 0.75, 1.0),
    'fog_han': ('#5a1f22', '#3a1416', 0.30, 0.85),
    'fog_kui': ('#6b6b70', '#4a4a50', 0.35, 0.9),
    'fog_balanced': ('#8a7a80', '#6a5a60', 0.6, 1.0),
    'fog_contact': ('#2a0a14', '#1a060c', 0.12, 0.6),
    'fog_freeze': ('#a0c8e0', '#80a8c0', 0.2, 0.8),
}


def fog_json(key, air, weather, start, end):
    return {'format_version': '1.16.100', 'minecraft:fog_settings': {
        'description': {'identifier': f'tengai:{key}'},
        'distance': {
            'air': {'fog_start': start, 'fog_end': end, 'fog_color': air, 'render_distance_type': 'render'},
            'weather': {'fog_start': max(0.1, start - 0.2), 'fog_end': max(0.5, end - 0.1), 'fog_color': weather, 'render_distance_type': 'render'},
        }}}


# ---------------------------------------------------------------- まとめて書く
def main():
    lang = [
        'pack.title=天蓋戦争',
        'pack.description=空が裂け、負けた未来の世界が落ちてくる',
        'item.tengai:tengai_book.name=天蓋の書',
        'action.interact.tengai.use=使う',
    ]
    rcs = {}
    import tengai_bestiary_gen as tbg
    # テクスチャを高解像度に描き直したので、既存の 18 体の色の寄せ方は控えめにする
    for k, (r, g_, b_, a) in list(TINT.items()):
        TINT[k] = (r, g_, b_, round(a * 0.55, 3))
    best = tbg.build(globals(), lang, rcs)
    import tengai_creature_art as tca  # v1.0.0 異形（専用 MOB）と、既存の 9 体の描き直し
    cre = tca.build(globals(), lang, rcs)
    for m in MOBS:
        short = m['id'].split(':')[1]
        write(BP / 'entities' / f'{short}.json', m['bp'])
        ce, rc = client_entity(m)
        if m['id'] in DRAGON_LOOKS:  # v1.2.0 竜は竜の姿（崩天竜も幻影から本物の竜へ）
            lk = DRAGON_LOOKS[m['id']]
            tca.dragon_skin(RP / f'textures/entity/tengai/d_{short}.png', lk['main'], lk['glow'])
            if lk['ura']:
                tca.dragon_skin(RP / f'textures/entity/tengai/d_{short}_ura.png', *lk['ura'])
            drc = tca.dragon_client(ce, m['id'], lk['scale'],
                                    vanilla('entity/ender_dragon.entity.json')['minecraft:client_entity']['description'],
                                    ura=bool(lk['ura']))
            rcs.update(drc)
            for old in (RP / 'textures/entity/tengai').glob(f'm_{short}_*.png'):
                old.unlink()
            if m['look'].get('giant'):  # 幻影の姿の絵と形はもう使わない
                for old in (RP / 'models/entity').glob(f'tengai_giant_{m["look"]["giant"]}.geo.json'):
                    old.unlink()
        else:
            tbg.upgrade_existing(globals(), ce, short, best['skins'])
            if m['look'].get('giant'):  # v1.5.0 天喰いの災害級の姿（部位を足した形と、その絵）
                import tengai_giant_art
                tengai_giant_art.apply(globals(), ce, m['look']['giant'])
            tca.restyle(ce, short)
        write(RP / 'entity' / f'{short}.entity.json', ce)
        if m['id'] not in DRAGON_LOOKS:
            rcs.update(rc)
        lang.append(f"entity.{m['id']}.name={m['name']}")
        lang.append(f"item.spawn_egg.entity.{m['id']}.name={m['name']}を呼ぶ")
    write(BP / 'entities' / 'falling_block.json', FALLING)
    cataclysm_entity()  # v1.2.0 天変の帯電クリーパー（見えない。技から呼ばれて即時に爆発する）
    ce, rc, geo = falling_client()
    write(RP / 'entity' / 'falling_block.entity.json', ce)
    write(RP / 'models' / 'entity' / 'tengai_cube.geo.json', geo)
    rcs.update(rc)
    lang.append('entity.tengai:falling_block.name=落ちてくる裏界')
    import tengai_arm_motion  # v1.5.0 武具の技の体の動き
    tengai_arm_motion.build(RP)
    import tengai_armor_gen  # v1.1.0 天蓋将の大鎧：絵・形・装着の設定
    tengai_armor_gen.build(RP)
    write(RP / 'render_controllers' / 'tengai.render_controllers.json', {'format_version': '1.8.0', 'render_controllers': rcs})

    terrain = {'resource_pack_name': 'tengai', 'texture_name': 'atlas.terrain', 'padding': 8, 'num_mip_levels': 4, 'texture_data': {}}
    for key, spec in BLOCKS.items():
        write(BP / 'blocks' / f'{key}.json', block_json(key, spec))
        terrain['texture_data'][f'tengai_{key}'] = {'textures': f'textures/blocks/tengai_{key}'}
        if spec.get('off_texture'):
            terrain['texture_data'][spec['off_texture']] = {'textures': f"textures/blocks/{spec['off_texture']}"}
        lang.append(f'tile.tengai:{key}.name={spec["name"]}')
    write(RP / 'textures' / 'terrain_texture.json', terrain)

    item_tex = {'resource_pack_name': 'tengai', 'texture_name': 'atlas.items', 'texture_data': {
        'tengai_book': {'textures': 'textures/items/tengai_book'}}}
    for key, name in PARTS.items():
        write(BP / 'items' / f'{key}.json', item_json(key, f'item.tengai:{key}.name'))
        lang.append(f'item.tengai:{key}.name={name}')
    for key, (name, _part) in SIGIL_ITEMS.items():
        write(BP / 'items' / f'{key}.json', item_json(key, f'item.tengai:{key}.name', stack=16, use=True, glint=True))
        lang.append(f'item.tengai:{key}.name={name}')
    write(BP / 'items' / 'ura_record.json', item_json('ura_record', 'item.tengai:ura_record.name', stack=16, use=True))
    lang.append('item.tengai:ura_record.name=裏の記録')
    # 天蓋の武具（core/arms.js の表から作る。v1.4.0）
    armdata = tbg.arms()
    arms = armdata['arms']
    for key, a in arms.items():
        extra = {
            'minecraft:damage': a['dmg'], 'minecraft:hand_equipped': True, 'minecraft:durability': {'max_durability': a['dur']},
            'minecraft:repairable': {'repair_items': [{'items': ['tengai:tenkou'], 'repair_amount': a['dur'] // 4}]},
            'minecraft:cooldown': {'category': f'tengai_{key}', 'duration': round(a['cd'] / 20, 2)},
            'minecraft:interact_button': 'action.interact.tengai.use', 'tengai:arm': {},
            'minecraft:can_destroy_in_creative': False,
        }
        if a.get('enchant'):
            extra['minecraft:enchantable'] = {'slot': a['enchant'], 'value': 14}
        if key == 'tenno_tachi':
            extra['minecraft:glint'] = True
        write(BP / 'items' / f'{key}.json', item_json(key, f'item.tengai:{key}.name', stack=1, extra=extra))
        lang.append(f"item.tengai:{key}.name={a['name']}")
    # 天蓋将の大鎧（v1.1.0。防具は 1 そろいだけ。身につける部位と守りは core/arms.js の表）
    for key, a in armdata['armor'].items():
        extra = {
            'minecraft:wearable': {'slot': a['slot'], 'protection': a['protection']},
            'minecraft:durability': {'max_durability': a['dur']},
            'minecraft:repairable': {'repair_items': [{'items': ['tengai:tenkou'], 'repair_amount': a['dur'] // 4}]},
            'minecraft:enchantable': {'slot': a['enchant'], 'value': 14},
        }
        write(BP / 'items' / f'{key}.json', item_json(key, f'item.tengai:{key}.name', stack=1, extra=extra))
        lang.append(f"item.tengai:{key}.name={a['name']}")
    # まもりの道具：白旗（手のひらを返させる）と結界の縄張り図（好きな場所を長方形で守る）
    write(BP / 'items' / 'white_flag.json', item_json('white_flag', 'item.tengai:white_flag.name'))
    lang.append('item.tengai:white_flag.name=白旗')
    write(BP / 'items' / 'territory_map.json', item_json('territory_map', 'item.tengai:territory_map.name', stack=16, use=True))
    lang.append('item.tengai:territory_map.name=結界の縄張り図')
    for key in [*PARTS, *SIGIL_ITEMS, 'ura_record', *arms, *armdata['armor'], 'white_flag', 'territory_map']:
        item_tex['texture_data'][f'tengai_{key}'] = {'textures': f'textures/items/tengai_{key}'}
    # v1.5.0 スポーンエッグ：1 体ずつ専用の絵（顔入りの卵）。spawn_egg を texture 指定に書き換える
    import tengai_eggs
    boss_rank = {'kui_kame': 'd', 'kui_houten': 'd', 'kui_hai': 'd', 'kui_uzu': 'd', 'kui_uro': 'd', 'ura_tenno': 'd',
                 'wither_form': 'd', 'dragon_form': 'd', 'pillar_guardian': 'c', 'ura_self': 'c', 'han_siege': 'c'}
    boss_rank.update(tca.boss_ranks())
    materials = tca.build_items(globals(), lang, item_tex)
    item_tex['texture_data'].update(tengai_eggs.build(RP, boss_rank))
    write(RP / 'textures' / 'item_texture.json', item_tex)

    # 作り方
    rec = BP / 'recipes'
    for key, (_name, part) in SIGIL_ITEMS.items():
        if part == 'tenkou':
            write(rec / f'{key}.json', shapeless(key, [('tengai:tenkou', 6), ('minecraft:amethyst_shard', 2)], f'tengai:{key}'))
        elif part == 'ura_shard':
            write(rec / f'{key}.json', shapeless(key, [('tengai:ura_shard', 6), ('tengai:tenkou', 1)], f'tengai:{key}'))
        else:
            write(rec / f'{key}.json', shapeless(key, [(f'tengai:{part}', 2), ('tengai:tenkou', 2)], f'tengai:{key}'))
    for key, a in arms.items():
        pattern, keys = a['recipe']
        write(rec / f'{key}.json', shaped(key, pattern, keys, f'tengai:{key}'))
    for key, a in armdata['armor'].items():
        pattern, keys = a['recipe']
        write(rec / f'{key}.json', shaped(key, pattern, keys, f'tengai:{key}'))
    write(rec / 'white_flag.json', shaped('white_flag', ['W', 'W', 'S'], {'W': 'minecraft:white_wool', 'S': 'minecraft:stick'}, 'tengai:white_flag'))
    write(rec / 'territory_map.json', shaped('territory_map', ['PPP', 'PTP', 'PPP'], {'P': 'minecraft:paper', 'T': 'tengai:tenkou'}, 'tengai:territory_map'))
    write(rec / 'shizume.json', shaped('shizume', ['TAT', 'SLS', 'TAT'], {'T': 'tengai:tenkou', 'A': 'minecraft:amethyst_shard',
                                                                       'S': 'tengai:ura_shard', 'L': 'minecraft:lantern'}, 'tengai:shizume'))
    write(rec / 'ward.json', shaped('ward', ['BBB', 'BTB', 'BBB'], {'B': 'minecraft:stone_bricks', 'T': 'tengai:tenkou'}, 'tengai:ward', 4))
    write(rec / 'great_ward.json', shaped('great_ward', ['WWW', 'WTW', 'WWW'], {'W': 'tengai:ward', 'T': 'tengai:tenkou'}, 'tengai:great_ward'))
    write(rec / 'keystone.json', shaped('keystone', ['GWG', 'WTW', 'GWG'], {'G': 'minecraft:gold_ingot', 'W': 'tengai:great_ward', 'T': 'tengai:tenkou'}, 'tengai:keystone'))

    # 落とし物
    lt = BP / 'loot_tables' / 'tengai'
    write(lt / 'blocks' / 'tenkou_ore.json', loot_table([('tengai:tenkou', 1, 2)]))
    write(lt / 'blocks' / 'rift_core.json', loot_table([('tengai:ura_shard', 2, 4), ('tengai:ura_record', 1, 1, 0.6), ('tengai:tenkou', 1, 2, 0.5)]))
    write(lt / 'blocks' / 'pillar_core.json', loot_table([('tengai:ura_record', 1, 1), ('tengai:ura_shard', 4, 8), ('tengai:tenkou', 3, 6)]))
    write(lt / 'entities' / 'soldier.json', loot_table([('tengai:ura_shard', 1, 1, 0.25), ('minecraft:iron_nugget', 1, 3, 0.5)]))
    write(lt / 'entities' / 'sky.json', loot_table([('tengai:ura_shard', 1, 1, 0.3)]))
    write(lt / 'entities' / 'siege.json', loot_table([('tengai:ura_shard', 1, 3), ('minecraft:iron_ingot', 1, 2, 0.5)]))
    write(lt / 'entities' / 'caster.json', loot_table([('tengai:ura_shard', 1, 2), ('minecraft:emerald', 1, 2, 0.5)]))
    write(lt / 'entities' / 'minion.json', loot_table([('tengai:tenkou', 1, 1, 0.15), ('minecraft:ender_pearl', 1, 1, 0.25)]))
    write(lt / 'entities' / 'ura_self.json', loot_table([('tengai:ura_shard', 4, 7), ('tengai:ura_record', 1, 1), ('tengai:tenkou', 1, 3)]))
    write(lt / 'entities' / 'guardian.json', loot_table([('tengai:ura_shard', 4, 8), ('tengai:tenkou', 2, 4)]))
    write(lt / 'entities' / 'tenno.json', loot_table([('tengai:ura_shard', 12, 20), ('tengai:tenkou', 8, 14), ('minecraft:nether_star', 1, 1)]))
    for key, *_ in GIANT_SPECS:
        write(lt / 'entities' / f'giant_{key}.json', loot_table([(f'tengai:part_{key}', 2, 4), ('tengai:tenkou', 3, 6)]))
    write(lt / 'entities' / 'wither_form.json', loot_table([('minecraft:nether_star', 1, 1), ('tengai:tenkou', 4, 8)]))
    write(lt / 'entities' / 'dragon_form.json', loot_table([('minecraft:dragon_breath', 2, 4), ('tengai:tenkou', 6, 10)]))
    eq = lt / 'equipment'
    write(eq / 'soldier.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:iron_sword', 'weight': 3}, {'type': 'item', 'name': 'minecraft:iron_axe', 'weight': 1}]}]})
    write(eq / 'archer.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:crossbow', 'weight': 1}]}]})
    write(eq / 'sky.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:iron_sword', 'weight': 1}]}]})
    write(eq / 'guardian.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:netherite_axe', 'weight': 1}]}]})
    write(eq / 'tenno.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:netherite_sword', 'weight': 1}]}]})
    write(eq / 'none.json', {'pools': []})
    write(eq / 'merc.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:golden_sword', 'weight': 1}]}]})

    for key, (a, w, s, e) in FOGS.items():
        write(RP / 'fogs' / f'{key}.json', fog_json(key, a, w, s, e))

    for path, im in tbg.art_overrides(pixel_art()).items():
        p = RP / path
        p.parent.mkdir(parents=True, exist_ok=True)
        im.save(p)

    text = '\n'.join(lang) + '\n'
    write(RP / 'texts' / 'ja_JP.lang', text)
    write(RP / 'texts' / 'en_US.lang', text)
    print(f"MOB {len(MOBS) + 1} / ブロック {len(BLOCKS)} / アイテム {len(PARTS) + len(SIGIL_ITEMS) + 4 + len(arms) + len(armdata['armor']) + 2}")
    print(f"異形：{cre['creatures']} 体 / 技 {cre['skills']} / 素材 {len(materials)}")
    print(f"図鑑：体 {best['bodies']} / 種族 {best['species']} / 皮のテクスチャ {best['textures']} / 組み合わせ {best['combinations']:,}")


if __name__ == '__main__':
    main()
