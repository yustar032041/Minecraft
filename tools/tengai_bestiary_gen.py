"""天蓋戦争 v1.3.0：図鑑の敵（体 44 種）と高解像度テクスチャを作る。tools/tengai_gen.py から呼ぶ。

データの出どころは addons/tengai/BehaviorPack/scripts/core/bestiary.js（node で読み込む）。
・BP：体ごとに tengai:b_<体>。体力・攻撃・速さ・大きさの段を component_groups で持ち、台本がイベントで切り替える
・RP：バニラの体の形（geometry・animation）を借り、テクスチャは皮ごとに描き直した高解像度のものに差し替える。
  どの皮を使うかは tengai:skin プロパティ、色の寄せ方は tengai:tr/tg/tb/ta プロパティで、render controller が選ぶ
・既存の 18 体（反転歩兵・天喰いなど）のテクスチャも高解像度に描き直す
・アイテムとブロックは tools/tengai_art/ の絵を使う（印は土台＋部位の絵を合成）
・八界風記のアイテム定義から装備の点の表（core/gear_table.js）を作る
"""
from __future__ import annotations

import copy
import io
import json
import re
import subprocess
from pathlib import Path

from PIL import Image

import tengai_texture as tt

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / 'addons' / 'tengai' / 'BehaviorPack' / 'scripts'
ART = ROOT / 'tools' / 'tengai_art'
HAKKAI_ITEMS = ROOT / 'addons' / 'hakkai' / 'BehaviorPack' / 'items'
TEX_DIR = 'textures/entity/tengai'

# 体の見た目の大きさの元（バニラの BP の minecraft:scale にあたる分。CE 側の scale はそのまま残る）
BASE_SCALE = {'ghast': 0.6, 'wskeleton': 1.2}
# 体の主なテクスチャ（CE の textures のキー）
MAIN_TEX = {'fox': 'red', 'llama': 'creamy', 'eguardian': 'elder'}
# 体ごとの仲間の分類（バニラと同じ。聖なる力・虫殺しのエンチャントが効く）
EXTRA_FAMILY = {
    **{k: ['undead'] for k in ['zombie', 'husk', 'drowned', 'zvillager', 'zpigman', 'skeleton', 'stray', 'bogged', 'wskeleton', 'zoglin', 'phantom']},
    **{k: ['arthropod'] for k in ['spider', 'cspider', 'silverfish', 'endermite', 'bee']},
}
SKIN_FOR_MOB = {
    'han_soldier': 'ura', 'han_archer': 'ura', 'han_sky': 'ura', 'han_siege': 'hai', 'han_caster': 'kyo', 'ura_self': 'kyo',
    'pillar_guardian': 'kotsu', 'ura_tenno': 'kotsu', 'kui_minion': 'hai', 'kui_kame': 'fu', 'kui_houten': 'en', 'kui_hai': 'hai',
    'kui_uzu': 'shin', 'kui_uro': 'kyo', 'wither_form': 'kotsu', 'dragon_form': 'kyo', 'piglin_merc': 'kotsu',
}


def bestiary() -> dict:
    code = f"import('{(SCRIPTS / 'core' / 'bestiary.js').as_posix()}').then(m => process.stdout.write(JSON.stringify(m.exportData())))"
    out = subprocess.run(['node', '--input-type=module', '-e', code], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def vanilla_image(g, path: str) -> Image.Image:
    cache = g['CACHE']
    cache.mkdir(parents=True, exist_ok=True)
    for ext in ('.png', '.tga'):
        local = cache / (path.replace('/', '__') + ext)
        if not local.exists():
            r = subprocess.run(['gh', 'api', f"{g['SAMPLES']}/{path}{ext}", '-H', 'Accept: application/vnd.github.raw'], capture_output=True)
            if r.returncode != 0 or not r.stdout or r.stdout[:1] == b'{':
                continue
            local.write_bytes(r.stdout)
        try:
            im = Image.open(io.BytesIO(local.read_bytes())).convert('RGBA')
            im.info['tga'] = ext == '.tga'
            return im
        except Exception:  # noqa: BLE001 壊れたキャッシュ
            local.unlink(missing_ok=True)
    raise FileNotFoundError(path)


def factor_for(im: Image.Image) -> int:
    # 小さいテクスチャほど大きく描き直す（最大 4 倍。幅 256 を目安）
    return 4 if im.width <= 64 else 2


def save_png(im: Image.Image, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    # 色数を絞って容量を抑える（見た目はほぼ変わらない）
    if im.mode == 'RGBA':
        q = im.quantize(colors=255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
        q.save(path, optimize=True)
    else:
        im.save(path, optimize=True)


def skin_texture(g, src_path: str, skin: dict, seed: int, out: Path):
    im = vanilla_image(g, src_path)
    hd = tt.hd_skin(im, skin, seed, factor_for(im))
    save_png(hd, out)


# ---------------------------------------------------------------- BP
def kind_components(g, key, body, shoot):
    kind = body['kind']
    if kind == 'flyer':
        return {
            'minecraft:attack': {'damage': 4},
            'minecraft:behavior.charge_attack': {'priority': 4},
            'minecraft:behavior.float': {'priority': 0},
            'minecraft:behavior.hurt_by_target': {'priority': 1},
            'minecraft:behavior.look_at_player': {'priority': 9, 'look_distance': 8},
            'minecraft:behavior.random_hover': {'priority': 8, 'xz_dist': 10, 'y_dist': 6, 'y_offset': -1, 'interval': 1, 'hover_height': [2, 8]},
            'minecraft:physics': {'has_collision': False, 'has_gravity': False},
            'minecraft:movement': {'value': 1.0}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
            'minecraft:navigation.walk': {}, 'minecraft:can_climb': {},
        }
    if kind == 'hover':
        comps = {
            'minecraft:physics': {'has_gravity': False}, 'minecraft:can_fly': {},
            'minecraft:movement': {'value': 0.5}, 'minecraft:flying_speed': {'value': 0.12}, 'minecraft:movement.hover': {},
            'minecraft:navigation.hover': {'can_path_over_water': True, 'can_sink': False, 'can_pass_doors': False,
                                           'can_path_from_air': True, 'avoid_water': True, 'avoid_damage_blocks': True, 'avoid_sun': False},
            'minecraft:behavior.random_hover': {'priority': 8, 'xz_dist': 8, 'y_dist': 6, 'y_offset': -1, 'interval': 1, 'hover_height': [2, 6]},
            'minecraft:behavior.float': {'priority': 0}, 'minecraft:behavior.hurt_by_target': {'priority': 1},
            'minecraft:behavior.look_at_player': {'priority': 9, 'look_distance': 12}, 'minecraft:jump.static': {},
        }
        if shoot:
            comps['minecraft:shooter'] = {'def': shoot}
            comps['minecraft:behavior.ranged_attack'] = {'priority': 3, 'attack_interval_min': 2.0, 'attack_interval_max': 3.5, 'attack_radius': 20}
        else:
            comps.update(g['melee'](4, priority=3, speed=1.0))
        return comps
    comps = g['walker'](0.27)
    if kind == 'ranged':
        comps['minecraft:shooter'] = {'def': shoot}
        comps['minecraft:behavior.ranged_attack'] = {'priority': 3, 'attack_interval_min': 1.4, 'attack_interval_max': 2.6, 'attack_radius': 16}
    elif kind == 'caster':
        comps.update(g['melee'](3, priority=4, speed=1.0))
        comps['minecraft:behavior.avoid_mob_type'] = {'priority': 2, 'entity_types': [{'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'},
                                                                                       'max_dist': 4, 'walk_speed_multiplier': 1.0, 'sprint_speed_multiplier': 1.2}]}
    else:
        comps.update(g['melee'](4, speed=1.15))
    return comps


def body_bp(g, key, body, data):
    hp_steps, atk_steps, spd_steps, size_steps = data['hpSteps'], data['atkSteps'], data['spdSteps'], data['sizeSteps']
    fam_base = ['tengai_bestiary', 'monster', 'mob', *EXTRA_FAMILY.get(key, [])]
    omote = g['OMOTE_TARGETS'] + [{'test': 'is_family', 'subject': 'other', 'value': 'hakkai_patrol'}]
    comps = {
        'minecraft:type_family': {'family': ['tengai_han', *fam_base]},
        'minecraft:health': {'value': 20, 'max': 20},
        'minecraft:collision_box': {'width': body['w'], 'height': body['h']},
        'minecraft:nameable': {'always_show': False, 'allow_name_tag_renaming': False},
        'minecraft:breathable': {'breathes_air': True, 'breathes_water': True, 'total_supply': 15, 'suffocate_time': 0},
        'minecraft:experience_reward': {'on_death': "query.last_hit_by_player ? 6 + query.property('tengai:rank') * query.property('tengai:rank') * 40 : 0"},
        'minecraft:conditional_bandwidth_optimization': {},
        'minecraft:damage_sensor': {'triggers': [{'cause': 'fall', 'deals_damage': 'no' if body['kind'] in ('flyer', 'hover') else 'yes'}]},
        **kind_components(g, key, body, body.get('shoot')),
    }
    if key in ('slime', 'magma'):
        comps['minecraft:variant'] = {'value': 2}
    groups, events = {}, {}

    def series(prefix, n, make):
        names = [f'tengai:{prefix}_{i}' for i in range(n)]
        for i, nm in enumerate(names):
            groups[nm] = make(i)
            events[nm] = {'add': {'component_groups': [nm]}, 'remove': {'component_groups': [x for x in names if x != nm]}}

    series('hp', len(hp_steps), lambda i: {'minecraft:health': {'value': hp_steps[i], 'max': hp_steps[i]}})
    atk_comp = 'minecraft:attack'
    series('atk', len(atk_steps), lambda i: {atk_comp: {'damage': atk_steps[i]}})
    if body['kind'] not in ('flyer', 'hover'):
        series('spd', len(spd_steps), lambda i: {'minecraft:movement': {'value': spd_steps[i]}})
    base = BASE_SCALE.get(key, 1)
    series('size', len(size_steps), lambda i: {
        'minecraft:scale': {'value': round(base * size_steps[i], 3)},
        'minecraft:collision_box': {'width': round(min(6, body['w'] * size_steps[i]), 2), 'height': round(min(14, body['h'] * size_steps[i]), 2)},
        **({'minecraft:knockback_resistance': {'value': min(1, 0.25 * size_steps[i])}} if size_steps[i] > 1.2 else {}),
    })
    # 勢力（将・災厄は体力のバー付き）
    han_t = g['targets'](omote + [g['KUI_MINOR']], 32)
    kui_t = g['targets'](omote + [g['HAN']], 36)
    factions = {
        'han': g['merge']({'minecraft:type_family': {'family': ['tengai_han', *fam_base]}}, han_t),
        'han_boss': g['merge']({'minecraft:type_family': {'family': ['tengai_han', 'tengai_boss', 'tengai_major', *fam_base]}},
                               g['targets'](omote, 48), {'minecraft:boss': {'hud_range': 64, 'should_darken_sky': False}}),
        'kui': g['merge']({'minecraft:type_family': {'family': ['tengai_kui', 'tengai_kui_minor', *fam_base]}}, kui_t),
        'kui_boss': g['merge']({'minecraft:type_family': {'family': ['tengai_kui', 'tengai_boss', 'tengai_major', *fam_base]}},
                               g['targets'](omote + [g['HAN']], 48), {'minecraft:boss': {'hud_range': 64, 'should_darken_sky': False}}),
    }
    fnames = [f'tengai:{k}' for k in factions]
    for k, comp in factions.items():
        nm = f'tengai:{k}'
        groups[nm] = comp
        events[nm] = {'add': {'component_groups': [nm]}, 'remove': {'component_groups': [x for x in fnames if x != nm]}}
    groups['tengai:mortal'] = g['despawning']()
    groups['tengai:fireproof'] = {'minecraft:fire_immune': {}}
    events['tengai:persist'] = {'remove': {'component_groups': ['tengai:mortal']}}
    events['tengai:fireproof'] = {'add': {'component_groups': ['tengai:fireproof']}}
    events['minecraft:entity_spawned'] = {'add': {'component_groups': ['tengai:han', 'tengai:mortal']}}
    n_skin = len(data['usedSkins'][key])
    props = {
        'tengai:skin': {'type': 'int', 'range': [0, max(1, n_skin - 1)], 'default': 0, 'client_sync': True},
        'tengai:tr': {'type': 'float', 'range': [0.0, 1.0], 'default': 0.0, 'client_sync': True},
        'tengai:tg': {'type': 'float', 'range': [0.0, 1.0], 'default': 0.0, 'client_sync': True},
        'tengai:tb': {'type': 'float', 'range': [0.0, 1.0], 'default': 0.0, 'client_sync': True},
        'tengai:ta': {'type': 'float', 'range': [0.0, 1.0], 'default': 0.0, 'client_sync': True},
        'tengai:rank': {'type': 'int', 'range': [0, 3], 'default': 0},
    }
    return g['entity'](f'tengai:b_{key}', comps, groups, events, props)


# ---------------------------------------------------------------- RP
def refs(obj, name: str) -> bool:
    return f'Texture.{name}' in json.dumps(obj)


def body_client(g, key, body, data, skins_meta):
    src = g['vanilla'](f"entity/{body['ce']}.entity.json")
    ce = copy.deepcopy(src['minecraft:client_entity'])
    d = ce['description']
    d['identifier'] = f'tengai:b_{key}'
    d.pop('min_engine_version', None)
    main = MAIN_TEX.get(key, 'default')
    if main not in d['textures']:
        main = next(iter(d['textures']))
    src_tex = d['textures'][main]
    used = data['usedSkins'][key]
    for i, si in enumerate(used):
        d['textures'][f'tengai_s{i}'] = f'{TEX_DIR}/b_{key}_{skins_meta[si]["key"]}'
    skin_expr = "Array.tengai_skins[query.property('tengai:skin')]"
    rcs_out, rc_names = {}, []
    vanilla_rcs = {}
    for entry in d.get('render_controllers', []):
        name = entry if isinstance(entry, str) else next(iter(entry))
        cond = None if isinstance(entry, str) else entry[name]
        if name not in vanilla_rcs:
            file = name.replace('controller.render.', '').split('.')[0]
            for cand in (file, body['ce'], file.rsplit('_', 1)[0]):
                try:
                    vanilla_rcs.update(g['vanilla'](f'render_controllers/{cand}.render_controllers.json')['render_controllers'])
                except Exception:  # noqa: BLE001 その名前のファイルがない
                    continue
                if name in vanilla_rcs:
                    break
        rc = vanilla_rcs.get(name)
        if rc is None and not rcs_out:
            # 「.v2」など、手元のファイルに中身がない新しい描き方は、本体を描く普通の描き方に置き換える
            rc = {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}],
                  'textures': [f'Texture.{main}']}
            cond = None
        if rc is None or not refs(rc, main):
            rc_names.append(entry)  # 目・服・ひびなどの層はバニラのまま重ねる
            continue
        rc = copy.deepcopy(rc)
        arrays = rc.setdefault('arrays', {}).setdefault('textures', {})
        arrays['Array.tengai_skins'] = [f'Texture.tengai_s{i}' for i in range(len(used))]
        texs = rc.get('textures', ['Texture.default'])
        new_t = []
        for t in texs:
            arr_name = re.match(r'(Array\.\w+)', t)
            hit = t == f'Texture.{main}' or (arr_name and refs(arrays.get(arr_name.group(1), []), main))
            new_t.append(skin_expr if hit else t)
        if skin_expr not in new_t:
            new_t[0] = skin_expr
        rc['textures'] = new_t
        rc['overlay_color'] = {'r': "query.property('tengai:tr')", 'g': "query.property('tengai:tg')",
                               'b': "query.property('tengai:tb')", 'a': "query.property('tengai:ta')"}
        rc.pop('color', None)
        nm = f"controller.render.tengai.b_{key}{'' if not rcs_out else '_' + str(len(rcs_out))}"
        rcs_out[nm] = rc
        rc_names.append(nm if cond is None else {nm: cond})
    d['render_controllers'] = rc_names
    ramp = skins_meta[used[min(1, len(used) - 1)]]['ramp']
    d['spawn_egg'] = {'base_color': ramp[1], 'overlay_color': ramp[3]}
    return {'format_version': src.get('format_version', '1.10.0'), 'minecraft:client_entity': ce}, rcs_out, src_tex


# ---------------------------------------------------------------- 既存の 18 体
def upgrade_existing(g, ce: dict, short: str, skins_by_key: dict):
    skin = skins_by_key.get(SKIN_FOR_MOB.get(short, 'ura'))
    d = ce['minecraft:client_entity']['description']
    for k in ('default', 'elder'):
        p = d.get('textures', {}).get(k)
        if not p or p.startswith(TEX_DIR):
            continue
        out = g['RP'] / f'{TEX_DIR}/m_{short}_{k}.png'
        try:
            skin_texture(g, p, skin, sum(ord(ch) for ch in short) * 31 + len(k), out)
        except FileNotFoundError:
            continue
        d['textures'][k] = f'{TEX_DIR}/m_{short}_{k}'


# ---------------------------------------------------------------- アイテム・ブロックの絵
SIGIL_ART = {'kame': ('part_kame', '#8cd060'), 'houten': ('part_houten', '#ff6e28'), 'hai': ('part_hai', '#c8c8c8'),
             'uzu': ('part_uzu', '#46bef0'), 'uro': ('part_uro', '#aa50ff'), 'tenkou': ('tenkou', '#78f0ff'), 'ura': ('ura_shard', '#e63250')}


def art_overrides(out: dict) -> dict:
    """pixel_art() の 16px の絵を、tools/tengai_art/ の高解像度の絵で置き換える。"""
    items, blocks = ART / 'items', ART / 'blocks'
    for path in list(out):
        m = re.match(r'textures/(items|blocks)/tengai_(\w+)\.png$', path)
        if not m:
            continue
        kind, key = m.groups()
        src = (items if kind == 'items' else blocks) / f'{key}.png'
        if src.exists():
            out[path] = Image.open(src).convert('RGBA')
    if (items / 'book.png').exists():
        out['textures/items/tengai_book.png'] = Image.open(items / 'book.png').convert('RGBA')
    base = items / 'sigil_base.png'
    if base.exists():
        b = Image.open(base)
        for k, (part, color) in SIGIL_ART.items():
            p = items / f'{part}.png'
            if p.exists():
                out[f'textures/items/tengai_sigil_{k}.png'] = tt.sigil_icon(b, Image.open(p), color)
    return out


# ---------------------------------------------------------------- 八界風記の装備の表
def gear_table() -> str:
    rows = {}
    for f in sorted(HAKKAI_ITEMS.glob('**/*.json')):
        try:
            j = json.loads(re.sub(r'(?<![:"])//[^\n]*', '', f.read_text(encoding='utf-8')))
        except Exception:  # noqa: BLE001 コメントなどで読めないもの
            continue
        it = j.get('minecraft:item', {})
        c = it.get('components', {})
        ident = it.get('description', {}).get('identifier')
        dmg = c.get('minecraft:damage')
        if isinstance(dmg, dict):
            dmg = dmg.get('value')
        wear = c.get('minecraft:wearable')
        prot = wear.get('protection') if isinstance(wear, dict) else None
        if ident and ((dmg or 0) > 0 or (prot or 0) > 0):
            rows[ident] = [int(dmg or 0), int(prot or 0)]
    body = ',\n'.join(f"  '{k}': [{v[0]}, {v[1]}]" for k, v in sorted(rows.items()))
    return ('// tools/tengai_gen.py が八界風記のアイテム定義から作る表（手で直さない）。[攻撃力, 守り]\n'
            f'export const GEAR = Object.freeze({{\n{body},\n}});\n')


# ---------------------------------------------------------------- まとめ
def build(g, lang: list, rcs: dict) -> dict:
    data = bestiary()
    skins = data['skins']
    BP, RP = g['BP'], g['RP']
    tex_count = 0
    for i, (key, body) in enumerate(data['bodies'].items()):
        bp = body_bp(g, key, body, data)
        path = BP / 'entities' / f'b_{key}.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(bp, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        ce, rc, src_tex = body_client(g, key, body, data, skins)
        g['write'](RP / 'entity' / f'b_{key}.entity.json', ce)
        rcs.update(rc)
        for si in data['usedSkins'][key]:
            skin_texture(g, src_tex, skins[si], 1000 + i * 17 + si, RP / f"{TEX_DIR}/b_{key}_{skins[si]['key']}.png")
            tex_count += 1
        lang.append(f"entity.tengai:b_{key}.name={body['name']}")
        lang.append(f"item.spawn_egg.entity.tengai:b_{key}.name={body['name']}の体を呼ぶ（種族は無作為）")
    (SCRIPTS / 'core' / 'gear_table.js').write_text(gear_table(), encoding='utf-8')
    return {'bodies': len(data['bodies']), 'species': len(data['species']), 'textures': tex_count, 'combinations': data['combinations'],
            'skins': {s['key']: s for s in skins}}
