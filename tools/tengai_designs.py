"""図鑑の種族ごとの「意匠」（専用テクスチャの設計図）を決める。

種族の勢力・体・皮の系統・色・技・位から、素材（どの部位を何で描くか）・色の組・顔・紋・技の印を決め、
名のある将と災厄には手で決めた意匠（OVERRIDES）を重ねる。形態変化のあとの姿も、ここで別の意匠にする。
"""
from __future__ import annotations

import copy
import random

from tengai_painter import hue_shift, hx, mix, seed_of, shade, ABILITY_MOTIF

# ---------------------------------------------------------------- 皮の系統ごとの色
SKIN_PAL = {
    'ura': dict(base='#6a1220', dark='#1c0408', light='#c83a44', accent='#e8d6b0', glow='#ff3040', metal='#3a2a2e',
                gold='#d8a830', bone='#d8ccb0', skin='#b8a4a0', rot='#5a2030', stone='#4a2a2e', wood='#4a2018',
                ice='#c0a0b0', crust='#2a0a10', void='#1a0610', nebula='#8a1030', cloud='#8a5a60', horn='#efe4cc',
                pattern='#3a0810', lace='#e0c070'),
    'hai': dict(base='#6e6c68', dark='#262422', light='#c4c0b8', accent='#ff8a3a', glow='#ffa040', metal='#5a5856',
                gold='#c8a050', bone='#c8c4b8', skin='#9a9690', rot='#4a4642', stone='#6a6662', wood='#4a4440',
                ice='#c8ccd0', crust='#2a2826', void='#1a1a1c', nebula='#5a5a60', cloud='#8a8884', horn='#e0dcd0',
                pattern='#8a8682', lace='#d06a30'),
    'shin': dict(base='#0f4a52', dark='#041a1e', light='#3ab8b8', accent='#7af0e0', glow='#40fff0', metal='#1e3a40',
                 gold='#60d0c0', bone='#a8c8c0', skin='#4a7a80', rot='#0a3036', stone='#1a3e44', wood='#103a3a',
                 ice='#80e0e8', crust='#06242a', void='#020c10', nebula='#0a6a70', cloud='#3a6a70', horn='#b0e0d8',
                 pattern='#08343a', lace='#40d0c0'),
    'en': dict(base='#7a2008', dark='#240802', light='#ff7a20', accent='#ffd040', glow='#ff9a20', metal='#3a2018',
               gold='#ffc030', bone='#d8b890', skin='#8a3a1a', rot='#4a1406', stone='#3a1a10', wood='#3a1408',
               ice='#ffb060', crust='#2a0c06', void='#200804', nebula='#c03010', cloud='#8a4a30', horn='#2a1a14',
               pattern='#a83010', lace='#ffb030'),
    'hyo': dict(base='#8cc0dc', dark='#2a4a6a', light='#eefaff', accent='#ffffff', glow='#80e8ff', metal='#7a9ab0',
                gold='#d0f0ff', bone='#e0f0f8', skin='#b0d0e4', rot='#5a80a0', stone='#8aa8c0', wood='#6a8aa0',
                ice='#a8e4f8', crust='#3a5a7a', void='#0a1a2a', nebula='#4a8ac0', cloud='#d8ecf8', horn='#f4fcff',
                pattern='#c0e4f4', lace='#e8f8ff'),
    'kyo': dict(base='#2c1046', dark='#0a0414', light='#9a5ae0', accent='#e070ff', glow='#d070ff', metal='#2a1a3a',
                gold='#c080ff', bone='#c8b8e0', skin='#5a3a7a', rot='#1a0a2a', stone='#2a1a3a', wood='#2a1438',
                ice='#b090e0', crust='#120620', void='#0c0418', nebula='#7a2ac0', cloud='#4a3a6a', horn='#e8dcff',
                pattern='#18082a', lace='#b050f0'),
    'kotsu': dict(base='#b8a478', dark='#4a3a20', light='#fff2cc', accent='#e0b040', glow='#ffd060', metal='#8a7440',
                  gold='#f0c040', bone='#e8dcb8', skin='#c8b490', rot='#7a6440', stone='#9a8a6a', wood='#7a6038',
                  ice='#f0e0b0', crust='#4a3a20', void='#1a1408', nebula='#a08030', cloud='#c8b890', horn='#fff6dc',
                  pattern='#8a7448', lace='#f0c040'),
    'fu': dict(base='#4a5a28', dark='#1a2208', light='#9aac50', accent='#d0e060', glow='#c0ff40', metal='#3a4028',
               gold='#b0b040', bone='#b8b890', skin='#6a7a3a', rot='#2a3010', stone='#4a5030', wood='#3a4020',
               ice='#a0c080', crust='#1a2008', void='#0a1004', nebula='#4a7a10', cloud='#6a7a4a', horn='#d0d0a0',
               pattern='#2a3410', lace='#90b030'),
}
SKIN_MAT = {'ura': 'armor', 'hai': 'rock', 'shin': 'scale', 'en': 'magma', 'hyo': 'crystal', 'kyo': 'void', 'kotsu': 'bone', 'fu': 'flesh'}
CLOTH_PATTERNS = ['seigaiha', 'asanoha', 'ichimatsu', 'kikko', 'stripe', 'kumo', 'dots', 'uroko']

HUMANOID = {'zombie', 'husk', 'drowned', 'zvillager', 'zpigman', 'skeleton', 'stray', 'bogged', 'wskeleton', 'vindicator',
            'pillager', 'evoker', 'witch', 'brute', 'enderman', 'vex', 'creaking', 'snowman', 'golem', 'warden'}
UNDEAD_FLESH = {'zombie', 'husk', 'drowned', 'zvillager', 'zpigman'}
SKELETAL = {'skeleton', 'stray', 'bogged', 'wskeleton'}
ILLAGER = {'vindicator', 'pillager', 'evoker', 'witch'}
FURRY = {'wolf', 'fox', 'bear', 'goat', 'llama', 'hoglin', 'zoglin', 'bat'}
INSECT = {'spider', 'cspider', 'silverfish', 'endermite', 'bee'}
FUR_BASE = {'wolf': '#8e8a86', 'fox': '#c8642a', 'bear': '#e4ded2', 'goat': '#d4ccbc', 'llama': '#c4a882', 'hoglin': '#8a5a3e',
            'zoglin': '#b07a70', 'bat': '#3a2a24'}
FUR_MARK = {'ura': ['stripes', 'saddle'], 'hai': ['saddle', 'spots', 'embers'], 'shin': ['stripes', 'spots'], 'en': ['embers', 'stripes'],
            'hyo': ['frost', 'spots'], 'kyo': ['runes', 'spots'], 'kotsu': ['runes', 'saddle'], 'fu': ['spots', 'saddle']}

EYES = {
    'skeletal': ['hollow', 'skull', 'hollow', 'visor'],
    'undead': ['glow', 'angry', 'hollow', 'wrapped', 'one', 'slit'],
    'illager': ['angry', 'glow', 'visor', 'slit', 'mask_fox', 'noh'],
    'han_boss': ['hannya', 'visor', 'mask_fox', 'noh', 'angry'],
    'beast': ['slit', 'glow', 'angry', 'three', 'one'],
    'insect': ['many', 'glow', 'three', 'many'],
    'void': ['slit', 'one', 'glow', 'three'],
    'thing': ['one', 'glow', 'many', 'three', 'slit'],
}
MOUTHS = {'skeletal': ['teeth', 'none', 'grin'], 'undead': ['stitch', 'fangs', 'teeth', 'none', 'grin'],
          'illager': ['none', 'grin', 'stitch'], 'han_boss': ['none', 'maw', 'fangs'], 'beast': ['fangs', 'maw', 'none'],
          'insect': ['fangs', 'none'], 'void': ['none', 'grin'], 'thing': ['maw', 'none', 'teeth']}


def palette(skin: str, tint: str | None, seed: int, jitter: float = 16) -> dict:
    rnd = random.Random(seed)
    p = {k: hx(v) for k, v in SKIN_PAL.get(skin, SKIN_PAL['ura']).items()}
    dh = rnd.uniform(-jitter, jitter)
    for k in ('base', 'pattern', 'light', 'skin', 'lace'):
        p[k] = hue_shift(p[k], dh, rnd.uniform(0.85, 1.2), rnd.uniform(0.9, 1.1))
    if tint and tint.lower() not in ('#000000', '#000'):
        t = hx(tint)
        p['base'] = mix(p['base'], t, 0.42)
        p['pattern'] = mix(p['pattern'], shade(t, 0.6), 0.35)
        p['glow'] = mix(p['glow'], shade(t, 1.3), 0.5)
        p['accent'] = mix(p['accent'], t, 0.25)
    p['dark'] = mix(p['dark'], shade(p['base'], 0.3), 0.4)
    return p


def eye_group(sp: dict) -> str:
    b = sp['body']
    if b in SKELETAL:
        return 'skeletal'
    if sp['faction'] == 'han' and sp['rank'] in 'cd' and b in HUMANOID:
        return 'han_boss'
    if b in UNDEAD_FLESH:
        return 'undead'
    if b in ILLAGER or b in ('brute',):
        return 'illager'
    if b in FURRY or b in ('ravager', 'creeper', 'strider'):
        return 'beast'
    if b in INSECT:
        return 'insect'
    if b in ('enderman', 'endermite') or sp.get('skin') == 'kyo':
        return 'void'
    return 'thing'


def materials(sp: dict, pal: dict, rnd: random.Random) -> tuple[dict, dict]:
    b, han, skin = sp['body'], sp['faction'] == 'han', sp.get('skin', 'ura')
    sm = SKIN_MAT.get(skin, 'armor')
    cloth = {'m': 'cloth', 'pattern': rnd.choice(CLOTH_PATTERNS)}
    organic = {'armor': 'flesh', 'rock': {'m': 'rock', 'seam': True}, 'scale': 'scale', 'magma': 'magma', 'crystal': 'crystal', 'void': 'void',
               'bone': 'bone', 'flesh': 'flesh'}[sm]
    overlay = {}
    if b in SKELETAL:
        m = {'head': 'bone', 'body': 'bone', 'arm': 'bone', 'leg': 'bone', 'feature': 'bone', 'tail': 'bone'}
        if han:
            m['body'] = 'armor' if rnd.random() < 0.6 else cloth
            overlay = {'head': 'armor' if rnd.random() < 0.5 else None}
    elif b in UNDEAD_FLESH:
        m = {'head': 'flesh', 'body': 'armor' if han and rnd.random() < 0.55 else cloth, 'arm': 'flesh', 'leg': cloth, 'feature': 'flesh'}
        if skin in ('kotsu', 'hyo', 'en', 'kyo'):
            m['arm'] = organic
        overlay = {'head': 'plate' if han and rnd.random() < 0.4 else None, 'body': cloth if rnd.random() < 0.5 else None}
    elif b in ILLAGER:
        robe = {'m': 'cloth', 'pattern': rnd.choice(CLOTH_PATTERNS)}
        m = {'head': 'flesh', 'body': robe, 'arm': robe, 'leg': robe, 'feature': 'flesh'}
        if b == 'vindicator':
            m['body'] = 'armor'
        overlay = {'body': robe, 'head': None}
    elif b == 'brute' or b == 'zpigman':
        m = {'head': 'fur' if b == 'brute' else 'flesh', 'body': 'armor', 'arm': 'flesh', 'leg': cloth, 'feature': 'bone'}
    elif b == 'enderman':
        m = {'head': 'void', 'body': 'void' if not han else 'armor', 'arm': 'void', 'leg': 'void'}
        if skin not in ('kyo', 'ura'):
            m = {k: organic for k in m}
    elif b == 'vex':
        m = {'head': 'flesh', 'body': 'flame' if skin == 'en' else 'void' if skin == 'kyo' else cloth, 'arm': 'flesh',
             'wing': 'crystal' if skin == 'hyo' else 'feather', 'leg': cloth}
    elif b == 'creaking':
        m = {'head': 'bark', 'body': 'bark', 'arm': 'bark', 'leg': 'bark', 'feature': 'bark'}
        if skin in ('en', 'kyo', 'hyo', 'kotsu'):
            m['body'] = organic
    elif b == 'snowman':
        m = {'head': 'cloud', 'body': {'m': 'cloud', 'pal': {'cloud': hx('#eef4f8')}}, 'arm': 'bark', 'feature': 'bark'}
        if skin in ('en', 'hai', 'kyo'):
            m['body'] = organic
    elif b == 'golem':
        m = {'head': 'plate', 'body': 'plate' if han else 'rock', 'arm': 'plate' if han else 'rock', 'leg': 'rock'}
        if skin in ('hyo', 'en', 'kyo', 'kotsu', 'fu'):
            m['body'] = organic
    elif b == 'warden':
        m = {'head': 'flesh', 'body': 'flesh', 'arm': 'flesh', 'leg': 'flesh', 'tail': 'flesh', 'feature': 'flesh'}
    elif b in FURRY:
        # 毛の色：体の元の動物の色に、皮の系統と種族の色を半分ほど寄せる。模様は皮の系統から
        fc = mix(hx(FUR_BASE.get(b, '#8a8078')), pal['base'], 0.45)
        fc = hue_shift(fc, rnd.uniform(-10, 10), rnd.uniform(0.9, 1.25), rnd.uniform(0.92, 1.12))
        marking = rnd.choice(FUR_MARK.get(skin, ['stripes', 'spots', 'saddle']))
        fur = {'m': 'fur', 'marking': marking, 'pal': {'fur': fc, 'belly': mix(fc, pal['light'], 0.5)}}
        m = {'head': fur, 'body': fur, 'arm': fur, 'leg': fur, 'tail': fur, 'feature': 'bone', 'wing': 'flesh'}
        if b == 'zoglin':
            m.update(body='flesh', feature='bone')
        if skin in ('kotsu',):
            m.update(body='bone', leg='bone')
        if skin in ('en', 'kyo', 'hyo'):
            m.update(tail=organic, leg=organic)
    elif b in INSECT:
        m = {'head': 'chitin', 'body': 'chitin', 'leg': 'chitin', 'arm': 'chitin', 'tail': 'chitin', 'wing': 'crystal', 'feature': 'chitin'}
        if skin in ('en', 'kyo', 'hyo', 'kotsu'):
            m['body'] = organic
    elif b == 'slime':
        m = {'head': 'slime', 'body': 'slime', 'feature': {'m': 'slime', 'pal': {'base': shade(pal['base'], 0.4)}}}
    elif b == 'magma':
        m = {'head': 'magma', 'body': 'magma', 'feature': 'magma'}
        if skin == 'hyo':
            m = {'head': 'crystal', 'body': 'crystal', 'feature': 'crystal'}
    elif b == 'blaze':
        m = {'head': 'flame' if skin == 'en' else organic, 'body': 'plate', 'feature': 'plate'}
    elif b == 'breeze':
        m = {'head': 'cloud', 'body': 'cloud', 'feature': 'crystal', 'tail': 'cloud'}
    elif b == 'ghast':
        m = {'head': 'cloud', 'body': 'cloud', 'tail': 'cloud', 'feature': 'cloud'}
        if skin in ('kyo', 'en', 'kotsu'):
            m['body'] = organic
    elif b in ('guardian', 'eguardian'):
        m = {'head': 'scale', 'body': 'scale', 'tail': 'scale', 'feature': {'m': 'crystal'}}
    elif b == 'phantom':
        m = {'head': 'scale', 'body': 'scale', 'wing': 'feather', 'tail': 'scale'}
        if skin == 'kotsu':
            m = {'head': 'bone', 'body': 'bone', 'wing': 'bone', 'tail': 'bone'}
    elif b == 'ravager':
        m = {'head': 'fur', 'body': 'armor' if han else 'fur', 'leg': 'fur', 'feature': 'bone'}
    elif b == 'strider':
        m = {'head': 'flesh', 'body': 'flesh', 'leg': 'flesh', 'feature': 'flesh'}
    elif b == 'creeper':
        m = {'head': organic if skin != 'fu' else 'scale', 'body': organic if skin != 'fu' else 'scale', 'leg': organic}
    else:
        m = {'head': organic, 'body': organic, 'arm': organic, 'leg': organic, 'tail': organic, 'feature': organic, 'wing': organic}
    return m, {k: v for k, v in overlay.items() if v}


def base_design(sp: dict) -> dict:
    seed = seed_of('tengai', sp['id'])
    rnd = random.Random(seed)
    skin = sp.get('skin', 'ura')
    pal = palette(skin, sp.get('tint'), seed)
    if sp['body'] in SKELETAL and skin not in ('kotsu',):
        pal['bone'] = mix(pal['bone'], pal['light'], 0.25)
    mats, overlay = materials(sp, pal, rnd)
    grp = eye_group(sp)
    eye = rnd.choice(EYES[grp])
    mouth = rnd.choice(MOUTHS[grp])
    ab = [a.split(':')[0] for a in str(sp.get('ab') or '').split(',') if a]
    extras = []
    if 'curse' in ab:
        extras.append('ofuda')
    if sp['faction'] == 'han' and rnd.random() < 0.3 and eye not in ('mask_fox', 'noh', 'hannya', 'visor', 'wrapped'):
        extras.append('kumadori')
    if '鬼' in sp.get('name', '') or 'oni' in sp['id']:
        extras.append('horns')
    if sp['rank'] in 'cd' and rnd.random() < 0.4:
        extras.append('scar' if sp['faction'] == 'han' else 'cracks')
    if skin == 'kyo' and rnd.random() < 0.4:
        extras.append('tears')
    motifs = []
    for a in ab:
        m = ABILITY_MOTIF.get(a)
        if m and m not in motifs:
            motifs.append(m)
    hair = None
    flesh_head = mats.get('head') in ('flesh',) or (isinstance(mats.get('head'), dict) and mats['head'].get('m') == 'flesh')
    if flesh_head and sp['body'] in HUMANOID and rnd.random() < 0.75:
        hair = rnd.choice([hx('#141010'), hx('#2a1a14'), hx('#e8e4dc'), shade(pal['base'], 0.5), shade(pal['dark'], 1.0), hx('#5a1018')])
    return {
        'hair': hair, 'seed': seed, 'rank': sp['rank'], 'skin': skin, 'pal': pal, 'mats': mats, 'overlay': overlay,
        'face': {'eye': eye, 'mouth': mouth, 'extras': extras}, 'motifs': motifs[:4],
        'crest': sp['faction'] == 'han' and sp['body'] in HUMANOID | {'ravager'},
        'crest_bg': rnd.random() < 0.5, 'belt': sp['faction'] == 'han' and sp['body'] in HUMANOID and rnd.random() < 0.6,
        'core': sp['faction'] == 'kui' and (sp['rank'] in 'cd' or skin in ('en', 'kyo', 'shin')) and sp['body'] not in SKELETAL,
        'ribs': sp['body'] in SKELETAL or skin == 'kotsu',
    }


def apply(d: dict, o: dict) -> dict:
    d = copy.deepcopy(d)
    for k, v in o.items():
        if k == 'pal':
            for pk, pv in v.items():
                d['pal'][pk] = hx(pv) if isinstance(pv, str) else pv
        elif k in ('mats', 'face', 'overlay') and isinstance(v, dict):
            d[k] = {**d.get(k, {}), **v}
        elif k == 'add_motifs':
            d['motifs'] = list(dict.fromkeys(d['motifs'] + v))
        elif k == 'add_extras':
            d['face']['extras'] = list(dict.fromkeys(d['face'].get('extras', []) + v))
        else:
            d[k] = v
    return d


def form_design(sp: dict, base: dict, i: int) -> dict:
    """形態変化 i（1 始まり）のあとの姿。色を大きく変え、目を強め、ひびや紋を足す。"""
    f = sp['forms'][i - 1]
    d = copy.deepcopy(base)
    d['seed'] = seed_of('tengai', sp['id'], 'form', i)
    rnd = random.Random(d['seed'])
    if f.get('skin') and f['skin'] != base['skin']:
        np_ = palette(f['skin'], f.get('tint'), d['seed'], jitter=8)
        for k in d['pal']:
            d['pal'][k] = mix(d['pal'][k], np_[k], 0.7) if k in np_ else d['pal'][k]
    if f.get('tint'):
        t = hx(f['tint'])
        d['pal']['glow'] = mix(d['pal']['glow'], shade(t, 1.4), 0.75)
        d['pal']['base'] = mix(d['pal']['base'], shade(t, 0.75), 0.35)
        d['pal']['pattern'] = mix(d['pal']['pattern'], t, 0.4)
    else:
        d['pal']['base'] = hue_shift(d['pal']['base'], rnd.choice([-1, 1]) * 28, 1.2, 0.85)
        d['pal']['glow'] = shade(hue_shift(d['pal']['glow'], -20, 1.3), 1.2)
    stronger = {'glow': 'angry', 'angry': 'three', 'hollow': 'skull', 'slit': 'three', 'one': 'many', 'visor': 'hannya',
                'mask_fox': 'hannya', 'noh': 'hannya', 'wrapped': 'one', 'three': 'many', 'skull': 'skull',
                'hannya': 'hannya', 'many': 'many'}
    d['face'] = {**d['face'], 'eye': stronger.get(d['face'].get('eye', 'glow'), 'angry')}
    if d['face'].get('mouth') in ('none', 'grin', 'stitch'):
        d['face']['mouth'] = 'maw' if i >= 2 or sp['rank'] in 'cd' else 'fangs'
    d['face']['extras'] = list(dict.fromkeys(d['face'].get('extras', []) + ['cracks']))
    for a in str(f.get('ab') or '').split(','):
        m = ABILITY_MOTIF.get(a.split(':')[0])
        if m and m not in d['motifs']:
            d['motifs'].append(m)
    d['motifs'] = list(dict.fromkeys(d['motifs'] + ['cracks']))[:5]
    d['core'] = True
    return d


# ---------------------------------------------------------------- 名のある敵の意匠（手で決める）
O = {
    # 災厄
    'gashadokuro': {'mats': {'head': 'bone', 'body': 'bone', 'arm': 'bone', 'leg': 'bone'}, 'face': {'eye': 'skull', 'mouth': 'teeth'},
                    'pal': {'bone': '#e8e0c8', 'glow': '#a040ff'}, 'add_extras': ['cracks'], 'ribs': True, 'core': False, 'crest': False},
    'hone_ryu': {'mats': {'head': 'bone', 'body': 'bone', 'wing': {'m': 'bone'}, 'tail': 'bone'}, 'face': {'eye': 'skull', 'mouth': 'maw'},
                 'pal': {'bone': '#e0d8c0', 'glow': '#ff3050'}, 'ribs': True},
    'yamata': {'face': {'eye': 'many'}, 'pal': {'base': '#3a1a4a', 'glow': '#ffcc30'}, 'add_motifs': ['eyes']},
    'dodomeki': {'face': {'eye': 'many', 'mouth': 'none'}, 'add_motifs': ['eyes'], 'pal': {'glow': '#ffe040'}},
    'shuten_doji': {'mats': {'head': {'m': 'flesh', 'pal': {'skin': '#c03024'}}, 'arm': {'m': 'flesh', 'pal': {'skin': '#c03024'}},
                             'body': {'m': 'cloth', 'pattern': 'ichimatsu', 'pal': {'base': '#1a1a28', 'pattern': '#d8c070'}}},
                    'face': {'eye': 'angry', 'mouth': 'fangs', 'extras': ['horns', 'kumadori']}, 'pal': {'glow': '#ffd030', 'horn': '#f0e8d0'}},
    'nue': {'mats': {'head': {'m': 'fur', 'pal': {'base': '#7a4a20'}}, 'body': {'m': 'fur', 'pal': {'base': '#c89030'}},
                     'wing': {'m': 'feather', 'pal': {'base': '#2a2a3a'}}, 'tail': {'m': 'scale', 'pal': {'base': '#3a5a2a'}}},
            'face': {'eye': 'angry', 'mouth': 'fangs'}, 'pal': {'glow': '#fff060'}, 'add_motifs': ['lightning']},
    'tsuchigumo_ou': {'face': {'eye': 'many', 'mouth': 'fangs'}, 'pal': {'base': '#3a2a1a', 'glow': '#ff4020'}, 'add_motifs': ['web']},
    'daidarabotchi': {'mats': {'head': 'rock', 'body': 'rock', 'arm': 'rock', 'leg': 'rock'}, 'pal': {'stone': '#6a6a5a', 'moss': '#4a7a2a', 'glow': '#a0ff60'},
                      'face': {'eye': 'one', 'mouth': 'none'}, 'add_motifs': ['moss']},
    'yuki_onna': {'mats': {'head': {'m': 'flesh', 'pal': {'skin': '#f0f4fa'}}, 'body': {'m': 'cloth', 'pattern': 'kumo', 'pal': {'base': '#e8f0f8', 'pattern': '#90c8e8'}},
                           'arm': {'m': 'cloth', 'pattern': 'kumo', 'pal': {'base': '#e8f0f8', 'pattern': '#90c8e8'}}},
                  'overlay': {'body': {'m': 'cloth', 'pattern': 'seigaiha', 'pal': {'base': '#d8e8f4', 'pattern': '#a0d0f0'}}},
                  'face': {'eye': 'slit', 'mouth': 'none', 'extras': ['tears']}, 'pal': {'glow': '#60d0ff'}},
    'raiju': {'mats': {'head': {'m': 'fur', 'pal': {'base': '#3a3a70'}}, 'body': {'m': 'fur', 'pal': {'base': '#4a4a90'}}}, 'pal': {'glow': '#fff060'},
              'face': {'eye': 'angry', 'mouth': 'fangs'}, 'add_motifs': ['lightning']},
    'kyuubi': {'mats': {'head': {'m': 'fur', 'pal': {'base': '#f4ead0'}}, 'body': {'m': 'fur', 'pal': {'base': '#f0e4c0'}}, 'tail': {'m': 'fur', 'pal': {'base': '#ffd890'}}},
               'face': {'eye': 'mask_fox', 'mouth': 'none', 'extras': ['kumadori']}, 'pal': {'glow': '#ff5040', 'gold': '#ffd040'}},
    'ura_tenma': {'face': {'eye': 'noh', 'extras': ['third_eye']}, 'pal': {'base': '#141018', 'pattern': '#c0a040', 'glow': '#ff4060'}},
    'kaenju': {'mats': {'body': 'bark', 'head': 'bark'}, 'pal': {'wood': '#2a140c', 'glow': '#ff7020'}, 'add_motifs': ['flame', 'cracks'], 'core': True},
    'kyokotsu': {'face': {'eye': 'skull', 'mouth': 'teeth'}, 'pal': {'glow': '#60ffb0'}, 'add_extras': ['ofuda']},
    'umibozu': {'mats': {'head': {'m': 'slime', 'pal': {'base': '#0c1a24'}}, 'body': {'m': 'slime', 'pal': {'base': '#0e2030'}}},
                'face': {'eye': 'glow', 'mouth': 'none'}, 'pal': {'glow': '#e0f8ff'}, 'add_motifs': ['drip']},
    'tesso': {'face': {'eye': 'many', 'mouth': 'fangs'}, 'pal': {'base': '#4a4a52', 'glow': '#ff3030'}},
    'ubume': {'face': {'eye': 'three'}, 'pal': {'base': '#c89020', 'pattern': '#201008', 'glow': '#ff70a0'}},
    'nurarihyon': {'mats': {'head': {'m': 'flesh', 'pal': {'skin': '#d8c8a8'}}, 'body': {'m': 'cloth', 'pattern': 'kikko', 'pal': {'base': '#2a2a40', 'pattern': '#c0a050'}}},
                   'face': {'eye': 'slit', 'mouth': 'grin'}, 'pal': {'glow': '#ffd060'}},
    'ura_raijin': {'pal': {'cloud': '#3a3a5a', 'glow': '#fff070'}, 'face': {'eye': 'angry'}, 'add_motifs': ['lightning']},
    'yamakuzushi': {'mats': {'body': 'magma', 'head': 'rock'}, 'pal': {'glow': '#ff6010'}, 'face': {'eye': 'angry', 'mouth': 'maw'}},
    'yogan_daiou': {'face': {'eye': 'angry', 'mouth': 'maw', 'extras': ['crown']}, 'pal': {'glow': '#ffa020', 'gold': '#ffc030'}},
    'kyo_no_kami': {'mats': {'head': {'m': 'cloth', 'pattern': 'asanoha', 'pal': {'base': '#f0ecf4', 'pattern': '#c0a0e0'}}},
                    'face': {'eye': 'noh', 'mouth': 'none', 'extras': ['tears']}, 'pal': {'glow': '#e080ff'}, 'add_motifs': ['stars']},
    'kyo_no_kami_shin': {'face': {'eye': 'many', 'mouth': 'maw'}, 'pal': {'glow': '#ff60ff', 'nebula': '#a020e0'}, 'add_motifs': ['stars', 'eyes']},
    'amanaki': {'pal': {'cloud': '#4a5060', 'glow': '#a0d8ff'}, 'face': {'eye': 'glow', 'mouth': 'none', 'extras': ['tears']}, 'add_motifs': ['drip', 'lightning']},
    'shinen_kanshu': {'pal': {'skin': '#0a2a30', 'glow': '#40fff0'}, 'face': {'eye': 'one', 'mouth': 'maw'}, 'core': True, 'add_motifs': ['cracks']},
    'ura_kotei': {'mats': {'head': 'flesh', 'body': {'m': 'armor', 'pal': {'base': '#141014', 'lace': '#e0b030'}}, 'arm': {'m': 'armor', 'pal': {'base': '#141014', 'lace': '#e0b030'}}},
                  'face': {'eye': 'visor', 'extras': ['crown']}, 'pal': {'glow': '#ff2030', 'gold': '#f0c030', 'metal': '#2a2420'}},
    # 将
    'kotsu_taisho': {'face': {'eye': 'skull'}, 'mats': {'body': 'armor'}, 'pal': {'glow': '#ffd040'}},
    'ura_bugyo': {'face': {'eye': 'visor'}, 'pal': {'glow': '#ff4030'}},
    'sakasa_kenkaku': {'face': {'eye': 'slit', 'extras': ['scar']}, 'mats': {'body': {'m': 'cloth', 'pattern': 'stripe'}}},
    'ura_daisojo': {'mats': {'body': {'m': 'cloth', 'pattern': 'kikko', 'pal': {'base': '#5a1a50', 'pattern': '#e0c060'}}}, 'face': {'eye': 'three'}, 'add_extras': ['ofuda']},
    'gunshi': {'mats': {'body': {'m': 'cloth', 'pattern': 'ichimatsu', 'pal': {'base': '#1a2a4a', 'pattern': '#d0c090'}}}, 'face': {'eye': 'visor'}},
    'shinku_tetsu': {'mats': {'body': {'m': 'plate', 'pal': {'metal': '#8a1a20'}}, 'head': {'m': 'plate', 'pal': {'metal': '#8a1a20'}}}, 'core': True, 'face': {'eye': 'visor'}},
    'ura_mikoshi': {'mats': {'body': {'m': 'plate', 'pal': {'metal': '#c09030'}}}, 'pal': {'glow': '#ff3040'}, 'add_motifs': ['curse']},
    'kagami_no_kishi': {'mats': {'body': {'m': 'crystal', 'pal': {'ice': '#c8e8f8'}}, 'arm': {'m': 'crystal', 'pal': {'ice': '#c8e8f8'}}}, 'face': {'eye': 'visor'}},
    'jorogumo': {'mats': {'body': {'m': 'cloth', 'pattern': 'asanoha', 'pal': {'base': '#6a1030', 'pattern': '#f0c060'}}}, 'face': {'eye': 'many', 'mouth': 'fangs'}, 'add_motifs': ['web']},
    'okami_osa': {'mats': {'body': {'m': 'fur', 'pal': {'base': '#c8c8d0'}}, 'head': {'m': 'fur', 'pal': {'base': '#d8d8e0'}}}, 'face': {'eye': 'angry', 'mouth': 'fangs'}, 'pal': {'glow': '#ffe060'}},
    'tamamo_no_kage': {'face': {'eye': 'mask_fox'}, 'mats': {'body': {'m': 'fur', 'pal': {'base': '#2a1a2a'}}}, 'pal': {'glow': '#ff50c0'}},
    'onikuma': {'face': {'eye': 'angry', 'mouth': 'maw', 'extras': ['horns', 'scar']}, 'mats': {'body': {'m': 'fur', 'pal': {'base': '#3a1a14'}}}},
    'kayaku_ou': {'face': {'eye': 'angry', 'mouth': 'maw', 'extras': ['crown']}, 'add_motifs': ['cracks', 'flame']},
    'inoshishi_gami': {'face': {'eye': 'angry', 'mouth': 'maw', 'extras': ['ofuda']}, 'add_motifs': ['curse']},
    'enrei_osa': {'mats': {'head': 'flame'}, 'face': {'eye': 'angry', 'extras': ['crown']}},
    'buta_shogun': {'face': {'eye': 'visor'}, 'mats': {'body': {'m': 'armor', 'pal': {'base': '#3a3020', 'lace': '#f0c040'}}}},
    'hakamori_ou': {'face': {'eye': 'skull', 'extras': ['crown']}, 'pal': {'glow': '#60ff90'}},
    'gozu': {'face': {'eye': 'angry', 'mouth': 'maw', 'extras': ['horns']}, 'pal': {'horn': '#2a1a14'}},
    'mezu': {'face': {'eye': 'slit', 'mouth': 'teeth'}},
    'hate_no_banjin': {'face': {'eye': 'one'}, 'mats': {'body': 'rock', 'head': 'rock'}, 'pal': {'stone': '#d8d4b0', 'glow': '#c080ff'}},
    'sora_kujira': {'face': {'eye': 'glow', 'mouth': 'none'}, 'pal': {'cloud': '#c8d8e8', 'glow': '#80c0ff'}, 'add_motifs': ['drip']},
    'sokai_kanshu': {'face': {'eye': 'one', 'mouth': 'maw'}, 'core': True},
    'sokai_kyohei': {'face': {'eye': 'visor'}, 'core': True},
    'ura_kengo': {'face': {'eye': 'hannya'}, 'mats': {'body': {'m': 'cloth', 'pattern': 'seigaiha', 'pal': {'base': '#1a1a2a', 'pattern': '#a0a0c0'}}}},
    'kodoku': {'face': {'eye': 'many'}, 'add_motifs': ['poison', 'curse']},
    'onibi_ou': {'mats': {'head': {'m': 'flame', 'pal': {'glow': '#40a0ff', 'base': '#102060'}}}, 'pal': {'glow': '#60c0ff'}},
    'kirin_modoki': {'mats': {'body': {'m': 'scale', 'pal': {'base': '#c8a030'}}, 'head': {'m': 'scale', 'pal': {'base': '#d0b040'}}}, 'face': {'extras': ['horns']}, 'add_motifs': ['lightning']},
    'kodama_ou': {'face': {'eye': 'hollow', 'mouth': 'none'}, 'add_motifs': ['moss'], 'pal': {'glow': '#a0ff80'}},
    'yasha': {'face': {'eye': 'angry', 'mouth': 'fangs', 'extras': ['horns', 'kumadori']}},
    'ura_mononofu': {'face': {'eye': 'hannya'}, 'mats': {'body': 'armor', 'arm': 'armor'}},
    'ishi_no_ou': {'mats': {'body': 'rock', 'head': 'rock'}, 'face': {'eye': 'many'}},
    'sakasa_bina': {'face': {'eye': 'noh'}, 'mats': {'body': {'m': 'cloth', 'pattern': 'asanoha', 'pal': {'base': '#c02040', 'pattern': '#f0d080'}}}},
    'tenku_kishi': {'face': {'eye': 'visor'}, 'add_motifs': ['lightning']},
    'kuchisake': {'face': {'eye': 'slit', 'mouth': 'grin', 'extras': ['veil']}},
    'hanten_seirei': {'face': {'eye': 'three'}, 'pal': {'glow': '#ffffff', 'base': '#e0e0f0'}},
    'kasha': {'face': {'eye': 'angry', 'mouth': 'maw'}, 'add_motifs': ['flame']},
    'mizuchi': {'face': {'eye': 'slit'}, 'pal': {'base': '#1a5a6a', 'glow': '#80fff0'}},
}
OVERRIDES = O


def body_tweaks(sp: dict, d: dict) -> dict:
    b = sp['body']
    if b == 'golem':
        # 鉄巨兵は暗くつぶれやすいので、金属と地の色を持ち上げる
        d['pal']['metal'] = shade(d['pal']['metal'], 1.45)
        d['pal']['base'] = shade(d['pal']['base'], 1.2)
        d['pal']['stone'] = shade(d['pal']['stone'], 1.3)
    if b == 'magma':
        d['face_cube'] = ('-', -1)
        d['strip_face'] = [f'bodyCube_{i}' for i in range(8)]
        d['face'] = {**d['face'], 'eye_y': 0.4, 'mouth_y': 0.72}
    if b == 'slime':
        d['mats']['outer'] = {'m': 'slime', 'pal': {'base': shade(d['pal']['base'], 1.25)}}
    return d


def extra_faces(body: str) -> list:
    """既定のモデル以外に、同じテクスチャを使って重ねる層（スライムの外側の膜）。"""
    import tengai_geometry as G
    if body == 'slime':
        return [dict(f, outer=150) for f in G.body_faces(G.geometry('geometry.slime.armor')) if f['bone'] == 'cube']
    return []


def design_for(sp: dict, form: int = 0) -> dict:
    d = body_tweaks(sp, base_design(sp))
    if sp['id'] in OVERRIDES:
        d = apply(d, OVERRIDES[sp['id']])
    if form:
        d = form_design(sp, d, form)
    return d


def looks_of(sp: dict) -> list[tuple[str, int]]:
    """種族の見た目（ふつうの姿と、別の体に化けない形態変化の姿）。"""
    out = [(sp['id'], 0)]
    for i, f in enumerate(sp.get('forms') or [], 1):
        if f.get('into'):
            break
        out.append((f"{sp['id']}_f{i}", i))
    return out
