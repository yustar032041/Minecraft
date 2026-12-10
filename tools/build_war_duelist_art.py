#!/usr/bin/env python3
"""武人（hakkai:war_duelist）の3階級：兵・隊長・将軍。

プレイヤーと同じ骨の名前（body/head/rightarm/leftarm/rightleg/leftleg）なので
action_* や art_* の動きをそのまま使える。右腕の子として5種の武器
（w_sword・w_axe・w_spear・w_hammer・w_fan）を持ち、描画側で1つだけ表示する。
持ち替え用に弓（w_bow）・盾（o_shield）・薬瓶（o_flask）も持ち、hakkai:tool と
hakkai:shield で切り替える。腰の root はロールの回転軸。
"""
import argparse, json
from PIL import ImageDraw
from build_forest_wild_art import c, bone, bake, PALETTE, surface, tint, RP

RANKS = [
    # 兵：赤茶の札鎧、鉢金
    dict(skin=(196,160,124), cloth=(92,64,52), plate=(140,58,46), trim=(176,140,84), belt=(58,44,36), boot=(60,50,42), helm=(96,96,104), steel=(196,202,210), wood=(110,76,46), red=(170,40,36), gold=(196,160,72), flag=(170,40,36), cape=(120,30,30)),
    # 隊長：鉄黒の具足に金の縁、背旗
    dict(skin=(190,154,120), cloth=(52,56,66), plate=(64,68,80), trim=(212,176,92), belt=(40,40,46), boot=(44,44,50), helm=(58,60,70), steel=(212,218,226), wood=(84,56,36), red=(150,34,40), gold=(222,186,90), flag=(26,60,120), cape=(30,40,80)),
    # 将軍：黒漆と深紅、鍬形の兜と陣羽織
    dict(skin=(186,150,116), cloth=(34,30,34), plate=(28,26,30), trim=(176,32,40), belt=(70,20,24), boot=(30,28,30), helm=(24,22,26), steel=(228,232,240), wood=(60,36,26), red=(186,30,36), gold=(232,196,88), flag=(186,30,36), cape=(150,22,30)),
]
HAIR = [(46,34,26), (30,26,24), (58,40,30)]
SHIRT = [(70,96,128), (60,72,58), (112,40,40)]
for r, pal in enumerate(RANKS):
    pal['hair'] = HAIR[r]; pal['shirt'] = SHIRT[r]
MATS = ['skin','cloth','plate','trim','belt','boot','helm','steel','wood','red','gold','flag','cape','hair','shirt']
for r, pal in enumerate(RANKS):
    for m in MATS:
        PALETTE[f'd{r}_{m}'] = pal[m]

def weapons(m):
    rot = lambda a: {'pivot': [-6, 13, -1], 'rotation': [a, 0, 0]}
    fan = [dict(c([-6.15, 12.4, -9], [.3, 1.6, 8], m('wood' if i % 2 else 'red')), **rot(a)) for i, a in enumerate((-50, -25, 0, 25, 50))]
    return [
        bone('w_sword', [-6, 13, 0], [c([-6.5, 12.5, -3], [1, 1, 4], m('belt')), c([-7.5, 12, -4], [3, 2, 1], m('gold')),
                                       c([-6.3, 12.3, -17], [.6, 1.4, 13], m('steel')), c([-6.2, 12.5, -18.5], [.4, 1, 1.5], m('steel'))], 'rightarm'),
        bone('w_axe', [-6, 13, 0], [c([-6.4, 12.6, -14], [.8, .8, 16], m('wood')), c([-6.6, 12.2, -15], [1.2, 5.5, 3.6], m('steel')),
                                     c([-6.5, 11, -14.4], [1, 1.4, 2.4], m('steel'))], 'rightarm'),
        bone('w_spear', [-6, 13, 0], [c([-6.35, 12.65, -26], [.7, .7, 32], m('wood')), c([-6.6, 12.4, -31], [1.2, 1.2, 5], m('steel')),
                                       c([-6.5, 11.4, -25.6], [1, 1.6, 1], m('red'))], 'rightarm'),
        bone('w_hammer', [-6, 13, 0], [c([-6.4, 12.6, -12], [.8, .8, 14], m('wood')), c([-8, 11, -15.5], [4, 4, 4.5], m('steel')),
                                        c([-8.3, 10.7, -14], [4.6, 4.6, 1.2], m('gold'))], 'rightarm'),
        bone('w_fan', [-6, 13, 0], fan + [c([-6.5, 12.4, -2], [1, 1.2, 2], m('gold'))], 'rightarm'),
        # 持ち替え用の道具：弓（左手）・盾（左腕）・回復の薬瓶（右手）
        bone('w_bow', [6, 13, 0], [c([6.2, 12.6, -1.2], [.8, 1.6, 2.4], m('belt')), c([6.3, 13.8, -2.6], [.6, 6, .8], m('wood')),
                                    c([6.3, 6.2, -2.6], [.6, 6, .8], m('wood')), c([6.3, 18.6, -2.2], [.6, 1.6, .8], m('gold')),
                                    c([6.3, 5.2, -2.2], [.6, 1.6, .8], m('gold')), c([6.55, 6.4, -1.4], [.1, 13.4, .1], m('steel'))], 'leftarm'),
        bone('o_shield', [7.5, 16, 0], [c([8, 9.5, -5], [1, 10, 9], m('wood')), c([8.6, 10.5, -4], [.6, 8, 7], m('plate')),
                                         c([8.7, 13.5, -1.5], [.6, 2, 2], m('gold')), c([8.05, 9.4, -5.1], [1.1, .6, 9.2], m('steel')),
                                         c([8.05, 19.1, -5.1], [1.1, .6, 9.2], m('steel'))], 'leftarm'),
        bone('o_flask', [-6, 13, 0], [c([-7, 11.4, -3.6], [2, 2.6, 2], m('red')), c([-6.6, 14, -3.2], [1.2, 1, 1.2], m('steel')),
                                       c([-6.5, 15, -3.1], [1, .8, 1], m('wood'))], 'rightarm'),
    ]

def design(r):
    """Player proportions (head 8, body 8x12x4, arms and legs 4x12x4).

    v7.2.3: the person underneath looks like a player (face, hair, shirt and
    trousers); the armor is a set of separate bones (a_*) that the render
    controller shows per individual (hakkai:look), so some duelists fight
    unarmored, some in light armor and some in full armor. Captains and
    generals are always fully armored.
    """
    m = lambda k: f'd{r}_{k}'
    b = [
        # 腰の root（ロール用）。胴と脚はその子なので、既存の action_* もそのまま動く。
        bone('root', [0, 12, 0], []),
        bone('body', [0, 24, 0], [c([-4, 12, -2], [8, 12, 4], m('shirt')), c([-4.25, 12, -2.25], [8.5, 1.5, 4.5], m('belt'))], 'root'),
        bone('head', [0, 24, 0], [c([-4, 24, -4], [8, 8, 8], m('skin'))], 'body'),
        bone('hair', [0, 24, 0], [c([-4.25, 31, -4.25], [8.5, 1.5, 8.5], m('hair')), c([-4.25, 25, 2.75], [8.5, 6, 1.5], m('hair')),
                                   c([-4.25, 28.5, -4.25], [1, 2.5, 7], m('hair')), c([3.25, 28.5, -4.25], [1, 2.5, 7], m('hair'))], 'head'),
        bone('rightarm', [-5, 22, 0], [c([-8, 12, -2], [4, 12, 4], m('shirt')), c([-8, 12, -2], [4, 3, 4], m('skin'))], 'body'),
        bone('leftarm', [5, 22, 0], [c([4, 12, -2], [4, 12, 4], m('shirt')), c([4, 12, -2], [4, 3, 4], m('skin'))], 'body'),
        bone('rightleg', [-1.9, 12, 0], [c([-3.9, 0, -2], [4, 12, 4], m('cloth')), c([-4.1, 0, -2.2], [4.4, 3, 4.4], m('boot'))], 'root'),
        bone('leftleg', [1.9, 12, 0], [c([-.1, 0, -2], [4, 12, 4], m('cloth')), c([-.3, 0, -2.2], [4.4, 3, 4.4], m('boot'))], 'root'),
        # 防具（個体ごとに表示）
        bone('a_helmet', [0, 28, 0], [c([-4.6, 29, -4.6], [9.2, 3.6, 9.2], m('helm')), c([-5, 28.6, -5], [10, .8, 10], m('trim')),
                                       c([-4.8, 25, 2.5], [9.6, 4, 2.4], m('helm')), c([-4.7, 24.2, -4.75], [9.4, 2, .5], m('helm'))], 'head'),
        bone('a_chest', [0, 24, 0], [c([-4.5, 16.5, -2.6], [9, 7, 5.2], m('plate')), c([-4.6, 9, -2.7], [9.2, 3.4, 5.4], m('plate')),
                                      c([-4.55, 12.6, -2.65], [9.1, 1.2, 5.3], m('trim'))], 'body'),
        bone('a_rarm', [-5, 22, 0], [c([-8.8, 19.5, -2.6], [5, 3.4, 5.2], m('plate')), c([-8.3, 12.2, -2.3], [4.6, 3, 4.6], m('trim'))], 'rightarm'),
        bone('a_larm', [5, 22, 0], [c([3.8, 19.5, -2.6], [5, 3.4, 5.2], m('plate')), c([3.7, 12.2, -2.3], [4.6, 3, 4.6], m('trim'))], 'leftarm'),
        bone('a_rleg', [-1.9, 12, 0], [c([-4.2, 6.5, -2.4], [4.6, 3.5, 4.8], m('plate')), c([-4.2, 0, -2.4], [4.6, 5, 4.8], m('boot'))], 'rightleg'),
        bone('a_lleg', [1.9, 12, 0], [c([-.4, 6.5, -2.4], [4.6, 3.5, 4.8], m('plate')), c([-.4, 0, -2.4], [4.6, 5, 4.8], m('boot'))], 'leftleg'),
    ]
    if r >= 1:
        # 隊長以上：背旗（指物）
        b.append(bone('banner', [0, 22, 2.5], [c([-.5, 18, 2.5], [1, 18, 1], m('wood')), c([.5, 27, 2.6], [6, 8, .4], m('flag'))], 'body'))
    if r == 2:
        # 将軍：鍬形と陣羽織
        b.append(bone('crest', [0, 32, -4], [c([-3.5, 32, -4.9], [7, 3.5, .6], m('gold')), c([-.8, 30.5, -5.2], [1.6, 1.8, .6], m('red'))], 'a_helmet'))
        b.append(bone('cape', [0, 23, 2.2], [c([-4.5, 6, 2.2], [9, 17, .6], m('cape')), c([-4.7, 21, 2.1], [9.4, 2, .8], m('trim'))], 'body'))
    return b + weapons(m)

def paint(mat, w, h, seed, face, part, ci):
    im = surface(mat, w, h, seed, face, 'no_generic_eye', ci); d = ImageDraw.Draw(im); base = PALETTE[mat]
    kind = mat.split('_', 1)[1]
    if kind in ('plate', 'helm'):
        # 札（さね）の段
        for k in range(1, 5):
            y = h * k / 5; d.line([(0, y), (w, y)], fill=(*tint(base, 30), 255), width=max(1, h // 40))
        for x in range(0, w, max(4, w // 8)):
            d.line([(x, 0), (x, h)], fill=(*tint(base, -25), 255), width=1)
    if kind in ('trim', 'gold'):
        for x in (.2, .5, .8):
            r = max(1, min(w, h) // 10); d.ellipse((w * x - r, h * .5 - r, w * x + r, h * .5 + r), fill=(*tint(base, 35), 255))
    if kind == 'steel':
        d.line([(0, h * .5), (w, h * .5)], fill=(*tint(base, 40), 255), width=max(1, h // 6))
    if part == 'head' and ci == 0 and kind == 'skin' and face == 'north':
        for x in (.3, .7):
            d.rectangle((w * (x - .1), h * .42, w * (x + .1), h * .54), fill=(232, 220, 196, 255)); d.rectangle((w * (x - .04), h * .44, w * (x + .04), h * .54), fill=(30, 26, 24, 255))
        d.line((w * .2, h * .36, w * .42, h * .4), fill=(40, 30, 26, 255), width=max(1, w // 30)); d.line((w * .58, h * .4, w * .8, h * .36), fill=(40, 30, 26, 255), width=max(1, w // 30))
        d.rectangle((w * .38, h * .74, w * .62, h * .8), fill=(*tint(base, -45), 255))  # 口
    return im

def material(mat):
    kind = mat.split('_', 1)[1]
    return (170, 0, 120, 255) if kind in ('steel', 'gold') else (60, 0, 170, 255) if kind in ('plate', 'helm', 'trim') else (0, 0, 200, 255)

NAMES = [f'war_duelist_{r}' for r in range(3)]

def texture_set(name):
    obj = {'format_version': '1.16.100', 'minecraft:texture_set': {'color': name, 'metalness_emissive_roughness': f'{name}_mer', 'normal': f'{name}_n'}}
    return {RP / f'textures/entity/{name}.texture_set.json': (json.dumps(obj, indent=2) + '\n').encode()}

def build(r):
    out = bake(NAMES[r], '', design(r), paint, material); out.update(texture_set(NAMES[r])); return out

def main():
    p = argparse.ArgumentParser(); p.add_argument('--write', action='store_true'); p.add_argument('--check', action='store_true'); a = p.parse_args()
    if a.write == a.check: p.error('choose exactly one of --write or --check')
    for r in range(3):
        for path, data in build(r).items():
            if a.write: path.write_bytes(data)
            elif not path.exists() or path.read_bytes() != data: raise SystemExit('duelist art stale: ' + str(path))
    print('war duelist art: 15 files ' + ('written' if a.write else 'verified'))

if __name__ == '__main__':
    main()
