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
import tengai_designs as D
import tengai_geometry as G
import tengai_painter as P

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


def boss_bar_group(species_id: str, form: int) -> str:
    """monsters.js の bossBarEvent() と同じ名前。"""
    return f'tengai:bar_{species_id}_{form}'


def bestiary() -> dict:
    code = f"import('{(SCRIPTS / 'core' / 'bestiary.js').as_posix()}').then(m => process.stdout.write(JSON.stringify(m.exportData())))"
    out = subprocess.run(['node', '--input-type=module', '-e', code], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def arms() -> dict:
    code = f"import('{(SCRIPTS / 'core' / 'arms.js').as_posix()}').then(m => process.stdout.write(JSON.stringify(m.exportArms())))"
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
                               g['targets'](omote, 48)),
        'kui': g['merge']({'minecraft:type_family': {'family': ['tengai_kui', 'tengai_kui_minor', *fam_base]}}, kui_t),
        'kui_boss': g['merge']({'minecraft:type_family': {'family': ['tengai_kui', 'tengai_boss', 'tengai_major', *fam_base]}},
                               g['targets'](omote + [g['HAN']], 48)),
    }
    fnames = [f'tengai:{k}' for k in factions]
    for k, comp in factions.items():
        nm = f'tengai:{k}'
        groups[nm] = comp
        events[nm] = {'add': {'component_groups': [nm]}, 'remove': {'component_groups': [x for x in fnames if x != nm]}}
    # v1.5.0 体力のバー：将・災厄の種族と形態ごとに名前入りのバーを用意する。
    # 以前は勢力のグループに名前なしの minecraft:boss を入れていたため、バーが「不明」のまま変わらなかった
    # （バーの名前は付けたときに決まり、あとから nameTag を変えても追いかけない）。
    bars = []
    for sp in data['species']:
        if sp['body'] != key or sp['rank'] not in ('c', 'd'):
            continue
        for fi, nm_ in enumerate([sp['name']] + [f.get('name', sp['name']) for f in sp.get('forms') or []]):
            bars.append((boss_bar_group(sp['id'], fi), nm_, sp['rank']))
    bar_names = [b[0] for b in bars]
    for nm, label, rank in bars:
        groups[nm] = {'minecraft:boss': {'name': label, 'hud_range': 96 if rank == 'd' else 64, 'should_darken_sky': rank == 'd'}}
        events[nm] = {'add': {'component_groups': [nm]}, 'remove': {'component_groups': [x for x in bar_names if x != nm]}}
    if bar_names:
        events['tengai:bar_off'] = {'remove': {'component_groups': bar_names}}
    groups['tengai:mortal'] = g['despawning']()
    groups['tengai:fireproof'] = {'minecraft:fire_immune': {}}
    events['tengai:persist'] = {'remove': {'component_groups': ['tengai:mortal']}}
    events['tengai:fireproof'] = {'add': {'component_groups': ['tengai:fireproof']}}
    events['minecraft:entity_spawned'] = {'add': {'component_groups': ['tengai:han', 'tengai:mortal']}}
    n_skin = len(data['looks'][key])  # v1.4.0：種族・形態ごとの専用の見た目の数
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
    if src.get('format_version') not in g['CLASSIC_CE_FORMATS']:
        # 新しい形式（1.26.0 など）を写すと、見た目が丸ごと読み捨てられて卵も敵も透明になる
        src = g['vanilla'](f"entity/{body['ce']}.entity.json", g['CLASSIC_REF'])
    assert src.get('format_version') in g['CLASSIC_CE_FORMATS'], (key, src.get('format_version'))
    ce = copy.deepcopy(src['minecraft:client_entity'])
    d = ce['description']
    d['identifier'] = f'tengai:b_{key}'
    d.pop('min_engine_version', None)
    main = MAIN_TEX.get(key, 'default')
    if main not in d['textures']:
        main = next(iter(d['textures']))
    src_tex = d['textures'][main]
    used = data['looks'][key]
    for i, look in enumerate(used):
        d['textures'][f'tengai_s{i}'] = f'{TEX_DIR}/b_{key}/{look}'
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
    first = next(sp for sp in data['species'] if sp['body'] == key)
    pal = D.design_for(first)['pal']
    hexc = lambda c: '#%02x%02x%02x' % tuple(int(max(0, min(255, v))) for v in c)  # noqa: E731
    d['spawn_egg'] = {'base_color': hexc(pal['base']), 'overlay_color': hexc(pal['glow'])}
    if src['format_version'] != '1.8.0':
        # 1.10.0 に古い animation_controllers 欄が残ると、アドオンではクライアント定義ごと
        # 読み捨てられて卵の絵も姿も消える（バニラの creeper / iron_golem / phantom）。
        # コントローラは animations と scripts.animate にもあるので消してよい
        d.pop('animation_controllers', None)
    return {'format_version': src['format_version'], 'minecraft:client_entity': ce}, rcs_out, src_tex


# ---------------------------------------------------------------- 既存の 18 体
# 既存の 18 体を図鑑と同じ意匠の仕組みで描くための「仮の種族」。体（意匠の素材の選び方）・勢力・位・能力の印
BASE_MOB_DESIGN = {
    'han_soldier': ('vindicator', 'han', 'e', '反転兵', 'shatter'), 'han_archer': ('pillager', 'han', 'e', '反転弓兵', 'volley'),
    'han_sky': ('vex', 'han', 'e', '反転の翼兵', 'leap'), 'han_siege': ('ravager', 'han', 'c', '反転の攻城獣', 'quake'),
    'han_caster': ('evoker', 'han', 'c', '反転の術師', 'fangs,curse'), 'ura_self': ('zombie', 'han', 'c', '裏の自分', 'clone'),
    'pillar_guardian': ('vindicator', 'han', 'd', '柱の守り手', 'shield'), 'ura_tenno': ('zombie', 'han', 'd', '裏天王', 'lightning,meteor'),
    'kui_minion': ('enderman', 'kui', 'z', '天喰いの子', 'eater'), 'kui_kame': ('turtle', 'kui', 'd', '大亀', 'quake'),
    'kui_houten': ('phantom', 'kui', 'd', '崩天竜', 'meteor'), 'kui_hai': ('golem', 'kui', 'd', '灰の巨人', 'burn,flames'),
    'kui_uzu': ('guardian', 'kui', 'd', '渦の王', 'pull'), 'kui_uro': ('enderman', 'kui', 'd', '虚', 'blink,invis'),
    'wither_form': ('wither', 'kui', 'd', '凋落の姿', 'wither'), 'dragon_form': ('dragon', 'kui', 'd', '竜の姿', 'meteor'),
    'piglin_merc': ('brute', 'han', 'e', '豚の傭兵', 'dash'),
}


def upgrade_existing(g, ce: dict, short: str, skins_by_key: dict):
    """既存の 18 体にも専用の意匠のテクスチャを描く（v1.4.0。色違いはやめた）。"""
    d = ce['minecraft:client_entity']['description']
    if short == 'piglin_merc':
        # v1.2.0 傭兵は本物のピグリンの姿：バニラの絵（piglin_brute）をそのまま使い、金の色をうすく重ねる
        p = g['RP'] / f'{TEX_DIR}/m_piglin_merc_default.png'
        p.parent.mkdir(parents=True, exist_ok=True)
        vanilla_image(g, 'textures/entity/piglin/piglin_brute').save(p)
        d['textures'] = {'default': f'{TEX_DIR}/m_piglin_merc_default'}
        return
    body, faction, rank, name, ab = BASE_MOB_DESIGN.get(short, ('zombie', 'han', 'e', short, ''))
    sp = {'id': f'mob_{short}', 'body': body, 'skin': SKIN_FOR_MOB.get(short, 'ura'), 'faction': faction, 'rank': rank,
          'name': name, 'ab': ab, 'forms': [], 'role': 'inf'}
    geo_id = d.get('geometry', {}).get('default')
    for k in ('default', 'elder'):
        p = d.get('textures', {}).get(k)
        if not p or not geo_id:
            continue
        out = g['RP'] / f'{TEX_DIR}/m_{short}_{k}.png'
        design = D.design_for(sp)
        if k == 'elder':
            design = D.form_design({**sp, 'forms': [{'skin': 'kotsu', 'at': 0.5}]}, design, 1)  # 大きい姿は骨金の色
        try:
            paint_one(geo_id, design, body, out)
        except Exception as err:  # noqa: BLE001 形の読めないものは色違いのまま
            print(f'  {short}: 専用の絵を描けない（{err}）。色違いで代える')
            if not p.startswith(TEX_DIR):
                skin_texture(g, p, skins_by_key.get(SKIN_FOR_MOB.get(short, 'ura')), sum(ord(ch) for ch in short) * 31 + len(k), out)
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
# ---------------------------------------------------------------- 専用の見た目（v1.4.0）
def paint_one(geo_id: str, design: dict, body: str, out: Path):
    geo = G.geometry(geo_id)
    F = max(2, min(8, 256 // max(geo['tw'], geo['th'])))
    im = P.paint(geo, design, F, faces=G.body_faces(geo) + D.extra_faces(body))
    out.parent.mkdir(parents=True, exist_ok=True)
    P.quantize(im, 64).save(out, optimize=True)


def paint_looks(key: str, data: dict, ce: dict, RP: Path) -> int:
    """体 key の見た目を 1 枚ずつ描く。種族の意匠（tools/tengai_designs.py）から、その体の UV に合わせて塗る。"""
    geo_id = ce['minecraft:client_entity']['description']['geometry']['default']
    by_look = {}
    for sp in data['species']:
        if sp['body'] != key:
            continue
        for look, form in D.looks_of(sp):
            by_look[look] = (sp, form)
    folder = RP / TEX_DIR / f'b_{key}'
    keep = set()
    for look in data['looks'][key]:
        sp, form = by_look[look]
        out = folder / f'{look}.png'
        paint_one(geo_id, D.design_for(sp, form), key, out)
        keep.add(out.name)
    for old in folder.glob('*.png'):
        if old.name not in keep:
            old.unlink()
    return len(keep)


def build(g, lang: list, rcs: dict) -> dict:
    data = bestiary()
    # v1.3.0 の色違いの皮（b_<体>_<系統>.png）は使わない
    for old in (g['RP'] / TEX_DIR).glob('b_*_*.png'):
        old.unlink()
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
        tex_count += paint_looks(key, data, ce, RP)
        lang.append(f"entity.tengai:b_{key}.name={body['name']}")
        lang.append(f"item.spawn_egg.entity.tengai:b_{key}.name={body['name']}の体を呼ぶ（種族は無作為）")
    (SCRIPTS / 'core' / 'gear_table.js').write_text(gear_table(), encoding='utf-8')
    return {'bodies': len(data['bodies']), 'species': len(data['species']), 'textures': tex_count, 'combinations': data['combinations'],
            'skins': {s['key']: s for s in skins}}
