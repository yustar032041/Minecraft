"""天蓋戦争 v1.0.0：異形（専用 MOB）の形・絵・動き・行動定義・落とし物・言語を作る。tools/tengai_gen.py から呼ぶ。

データの出どころは addons/tengai/BehaviorPack/scripts/core/creatures.js（node で読み込む）。
・形：体の型ごとに骨組みを組む。人型 7 種と四つ足は八界風記の tools/build_titan_art.py の figure() を借り、
  蜘蛛・大蛇・鳥・浮かぶ眼・粘体・人馬・蛇身・蟷螂は ここで組む。頭・武器・左手・飾りの組み合わせで 1 体ずつ違う形になる
・絵：材質ごとに描いた面を帳面（UV）に詰める（build_keeper_art.paint の描き方）
・動き：体の型ごとに 待機・歩き と、技の予兆（構え）・発動・崩れ などの動き（台本が playAnimation で鳴らす）
・行動定義：体力の段（周期と人数）、勢力の敵味方、将・災厄の体力のバー、落とし物
既存の 9 体（反転歩兵・弩兵・空の部隊・攻城部隊・術者・眷属・傭兵・柱の守り手・裏天王）も、ここの形に描き直す。
"""
from __future__ import annotations

import copy
import io
import json
import math
import subprocess
from pathlib import Path

from PIL import Image

import build_keeper_art as K
import build_titan_art as T
from build_forest_wild_art import bone, c
from build_guardian_appearances import face_sizes, paste_with_gutter

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / 'addons' / 'tengai' / 'BehaviorPack' / 'scripts'
SIZE = 512
TEX = 'textures/entity/tengai/c'
ANIM_FILE = 'animations/tengai_creatures.animation.json'
RC = 'controller.render.tengai.creature'

HUMANOID = ('knight', 'robe', 'giant', 'slim', 'dwarf', 'construct', 'beast')

M = T.M
P = T.pal
# 色の組：main/second/trim/skin/glow/accent（＋metal/wood/bone）
PALETTES = {
    'ura_steel': P(M((92, 34, 40), 'metal'), M((40, 22, 28), 'metal'), M((176, 60, 60), 'gold'), M((120, 96, 100), 'fur'), M((255, 60, 70), 'glow'), M((110, 20, 30), 'cloth')),
    'ura_crimson': P(M((140, 30, 40), 'cloth'), M((52, 30, 36), 'metal'), M((200, 160, 90), 'gold'), M((150, 120, 120), 'fur'), M((255, 90, 90), 'glow'), M((80, 10, 20), 'cloth')),
    'ura_leather': P(M((96, 54, 44), 'leather'), M((60, 36, 32), 'leather'), M((160, 70, 50), 'metal'), M((150, 110, 100), 'fur'), M((255, 120, 80), 'glow'), M((120, 30, 30), 'cloth')),
    'ura_violet': P(M((84, 30, 96), 'cloth'), M((40, 20, 52), 'cloth'), M((190, 150, 220), 'gold'), M((160, 130, 170), 'fur'), M((220, 120, 255), 'glow'), M((140, 40, 120), 'cloth')),
    'ura_fur': P(M((80, 46, 40), 'fur'), M((50, 30, 28), 'fur'), M((150, 60, 50), 'metal'), M((110, 70, 60), 'fur'), M((255, 80, 60), 'glow'), M((60, 20, 20), 'leather')),
    'ura_iron': P(M((70, 66, 70), 'metal'), M((40, 38, 42), 'metal'), M((150, 40, 40), 'metal'), M((100, 96, 100), 'stone'), M((255, 70, 50), 'glow'), M((90, 20, 24), 'cloth')),
    'frost': P(M((150, 190, 214), 'metal'), M((70, 96, 120), 'cloth'), M((220, 240, 255), 'gold'), M((180, 200, 220), 'fur'), M((150, 230, 255), 'glow'), M((60, 110, 160), 'cloth')),
    'ura_ember': P(M((110, 48, 30), 'leather'), M((60, 30, 24), 'metal'), M((220, 120, 40), 'gold'), M((150, 100, 80), 'fur'), M((255, 150, 40), 'glow'), M((170, 50, 20), 'cloth')),
    'ura_black': P(M((34, 30, 36), 'metal'), M((20, 18, 22), 'metal'), M((150, 30, 40), 'metal'), M((80, 70, 80), 'stone'), M((255, 40, 60), 'glow'), M((60, 10, 20), 'cloth')),
    'ura_shadow': P(M((36, 28, 48), 'dark'), M((22, 18, 30), 'dark'), M((110, 70, 150), 'metal'), M((70, 60, 90), 'dark'), M((190, 90, 255), 'glow'), M((50, 20, 70), 'cloth')),
    'ura_gold': P(M((150, 110, 50), 'gold'), M((90, 30, 34), 'metal'), M((240, 200, 110), 'gold'), M((170, 140, 120), 'fur'), M((255, 220, 120), 'glow'), M((140, 20, 30), 'cloth')),
    'ura_white': P(M((210, 200, 196), 'cloth'), M((120, 60, 70), 'metal'), M((220, 180, 100), 'gold'), M((200, 186, 180), 'fur'), M((255, 110, 120), 'glow'), M((150, 30, 50), 'cloth')),
    'ura_bronze': P(M((150, 96, 56), 'metal'), M((80, 54, 36), 'metal'), M((210, 160, 80), 'gold'), M((130, 90, 70), 'metal'), M((255, 110, 60), 'glow'), M((110, 40, 30), 'cloth')),
    'kui_ash': P(M((96, 92, 90), 'fur'), M((60, 58, 58), 'fur'), M((140, 130, 120), 'bone'), M((120, 114, 110), 'fur'), M((255, 150, 60), 'glow'), M((70, 60, 56), 'stone')),
    'kui_chitin': P(M((50, 60, 40), 'metal'), M((30, 36, 26), 'metal'), M((150, 160, 90), 'bone'), M((80, 90, 60), 'leather'), M((200, 255, 90), 'glow'), M((90, 40, 30), 'leather')),
    'kui_moss': P(M((70, 96, 56), 'fur'), M((40, 60, 36), 'leather'), M((150, 170, 100), 'bone'), M((96, 120, 70), 'leather'), M((190, 255, 120), 'glow'), M((60, 50, 30), 'wood')),
    'kui_slime': P(M((80, 150, 70), 'glow'), M((40, 90, 40), 'stone'), M((150, 220, 110), 'bone'), M((90, 170, 80), 'glow'), M((210, 255, 140), 'glow'), M((60, 110, 50), 'stone')),
    'kui_flesh': P(M((140, 70, 70), 'fur'), M((90, 40, 44), 'leather'), M((220, 200, 170), 'bone'), M((170, 100, 96), 'fur'), M((255, 200, 90), 'glow'), M((80, 30, 40), 'leather')),
    'kui_ember': P(M((130, 60, 30), 'stone'), M((60, 30, 20), 'stone'), M((240, 150, 60), 'gold'), M((160, 90, 50), 'leather'), M((255, 170, 50), 'glow'), M((90, 30, 20), 'leather')),
    'kui_stone': P(M((116, 110, 100), 'stone'), M((76, 72, 66), 'stone'), M((160, 150, 130), 'bone'), M((130, 124, 110), 'stone'), M((120, 230, 200), 'glow'), M((80, 100, 60), 'fur')),
    'kui_sea': P(M((40, 110, 140), 'leather'), M((20, 60, 90), 'leather'), M((150, 220, 230), 'bone'), M((60, 140, 160), 'fur'), M((120, 255, 240), 'glow'), M((30, 80, 110), 'cloth')),
    'kui_void': P(M((40, 20, 60), 'dark'), M((20, 10, 34), 'dark'), M((150, 90, 220), 'glow'), M((60, 40, 90), 'dark'), M((230, 140, 255), 'glow'), M((90, 40, 140), 'glow')),
    'n_fire': P(M((150, 40, 20), 'stone'), M((70, 20, 16), 'stone'), M((250, 160, 50), 'gold'), M((180, 70, 40), 'fur'), M((255, 190, 60), 'glow'), M((110, 20, 10), 'cloth')),
    'n_obsidian': P(M((36, 24, 50), 'stone'), M((20, 14, 30), 'stone'), M((200, 80, 40), 'metal'), M((60, 40, 70), 'stone'), M((255, 110, 40), 'glow'), M((90, 30, 60), 'cloth')),
    'n_gold': P(M((170, 120, 40), 'gold'), M((90, 40, 30), 'metal'), M((240, 210, 120), 'gold'), M((160, 110, 80), 'fur'), M((255, 230, 120), 'glow'), M((140, 30, 20), 'cloth')),
    'e_pale': P(M((220, 214, 180), 'cloth'), M((120, 100, 140), 'metal'), M((240, 230, 160), 'gold'), M((210, 200, 190), 'bone'), M((230, 180, 255), 'glow'), M((150, 110, 190), 'cloth')),
    'e_void': P(M((30, 24, 44), 'dark'), M((60, 40, 80), 'dark'), M((200, 190, 140), 'bone'), M((50, 40, 70), 'dark'), M((200, 120, 255), 'glow'), M((110, 60, 160), 'glow')),
    'd_earth': P(M((96, 70, 50), 'stone'), M((60, 44, 32), 'stone'), M((150, 120, 80), 'metal'), M((120, 90, 66), 'leather'), M((255, 200, 90), 'glow'), M((70, 50, 30), 'leather')),
    'd_crystal': P(M((70, 80, 110), 'stone'), M((40, 46, 70), 'stone'), M((150, 220, 255), 'glow'), M((90, 100, 130), 'stone'), M((140, 240, 255), 'glow'), M((110, 160, 220), 'glow')),
    's_cloud': P(M((210, 216, 226), 'cloth'), M((120, 140, 170), 'cloth'), M((180, 200, 230), 'gold'), M((200, 190, 180), 'fur'), M((160, 220, 255), 'glow'), M((80, 120, 180), 'cloth')),
    's_storm': P(M((60, 70, 100), 'metal'), M((34, 40, 60), 'metal'), M((220, 220, 120), 'gold'), M((90, 100, 130), 'fur'), M((180, 220, 255), 'glow'), M((60, 90, 160), 'cloth')),
    'p_black': P(M((30, 28, 32), 'stone'), M((16, 14, 18), 'stone'), M((130, 30, 40), 'metal'), M((60, 56, 60), 'stone'), M((255, 60, 60), 'glow'), M((70, 20, 30), 'cloth')),
    'p_rune': P(M((44, 40, 50), 'stone'), M((24, 20, 30), 'stone'), M((200, 60, 80), 'glow'), M((80, 70, 90), 'stone'), M((255, 80, 110), 'glow'), M((100, 30, 50), 'cloth')),
    'k_royal': P(M((60, 30, 80), 'cloth'), M((30, 16, 40), 'metal'), M((230, 200, 120), 'gold'), M((180, 170, 190), 'fur'), M((255, 230, 150), 'glow'), M((120, 30, 60), 'cloth')),
    'k_white': P(M((226, 222, 230), 'metal'), M((100, 90, 120), 'metal'), M((220, 190, 110), 'gold'), M((210, 200, 210), 'fur'), M((200, 160, 255), 'glow'), M((80, 60, 140), 'cloth')),
    'ura_mist': P(M((170, 170, 180), 'cloth'), M((110, 110, 120), 'cloth'), M((200, 200, 210), 'bone'), M((180, 180, 186), 'fur'), M((200, 230, 255), 'glow'), M((120, 130, 150), 'cloth')),
    'ura_mirror': P(M((180, 190, 200), 'metal'), M((90, 100, 116), 'metal'), M((230, 240, 250), 'gold'), M((170, 180, 190), 'metal'), M((150, 250, 255), 'glow'), M((60, 80, 110), 'glow')),
    'kui_wood': P(M((92, 70, 46), 'wood'), M((60, 46, 30), 'wood'), M((90, 140, 60), 'fur'), M((110, 86, 60), 'wood'), M((180, 255, 120), 'glow'), M((70, 110, 50), 'fur')),
    'ura_bone': P(M((214, 206, 180), 'bone'), M((120, 110, 96), 'bone'), M((140, 40, 40), 'metal'), M((200, 190, 170), 'bone'), M((255, 70, 60), 'glow'), M((70, 60, 50), 'leather')),
}


def creatures_data() -> dict:
    code = f"import('{(SCRIPTS / 'core' / 'creatures.js').as_posix()}').then(m => process.stdout.write(JSON.stringify(m.exportCreatures())))"
    out = subprocess.run(['node', '--input-type=module', '-e', code], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


# ---------------------------------------------------------------- 形
def shift(bones, dx=0.0, dy=0.0, dz=0.0):
    for b in bones:
        b['pivot'] = [b['pivot'][0] + dx, b['pivot'][1] + dy, b['pivot'][2] + dz]
        for cu in b['cubes']:
            cu['origin'] = [cu['origin'][0] + dx, cu['origin'][1] + dy, cu['origin'][2] + dz]
    return bones


def rename(bones, old, new):
    for b in bones:
        if b['name'] == old:
            b['name'] = new
        if b.get('parent') == old:
            b['parent'] = new


def find(bones, name):
    return next((b for b in bones if b['name'] == name), None)


def eyes(m, x0, y, z, w, size=1.4):
    gap = w * 0.22
    return [c([x0 + w / 2 - gap - size, y, z - 0.4], [size, size * 0.8, 0.5], m['glow']),
            c([x0 + w / 2 + gap, y, z - 0.4], [size, size * 0.8, 0.5], m['glow'])]


def head_deco(hg, b, m, box):
    """人型でない体の頭の飾り。box は頭の箱（origin, size）。前は -z。"""
    (x, y, z), (w, h, d) = box
    top, cx, cz = y + h, x + w / 2, z + d / 2
    cubes = eyes(m, x, y + h * 0.55, z, w)
    if hg == 'horned':
        cubes += [c([x - 0.5, top - 1, cz], [1.6, 1.6, 5], m['bone']), c([x + w - 1.1, top - 1, cz], [1.6, 1.6, 5], m['bone']),
                  c([x - 0.8, top, cz + 4], [1.4, 4, 1.4], m['bone']), c([x + w - 0.6, top, cz + 4], [1.4, 4, 1.4], m['bone'])]
    elif hg == 'crown':
        cubes += [c([x - 0.4, top, z - 0.4], [w + 0.8, 1.4, d + 0.8], m['trim'])] + [c([x + k * (w - 1) / 3, top + 1.4, z - 0.4], [1.2, 2.2, 1.2], m['trim']) for k in range(4)]
    elif hg == 'crystal':
        cubes += [c([cx - 1, top, cz - 1], [2.2, 6, 2.2], m['glow']), c([x + 0.5, top, z + 1], [1.6, 4, 1.6], m['glow']), c([x + w - 2, top, z + d - 3], [1.6, 4.5, 1.6], m['glow'])]
    elif hg == 'halo':
        b.append(bone('halo', [cx, top + 4, cz], [c([cx - 4, top + 3, cz - 4], [8, 0.8, 0.8], m['glow']), c([cx - 4, top + 3, cz + 3.2], [8, 0.8, 0.8], m['glow']),
                                                   c([cx - 4, top + 3, cz - 4], [0.8, 0.8, 8], m['glow']), c([cx + 3.2, top + 3, cz - 4], [0.8, 0.8, 8], m['glow'])], 'head'))
    elif hg == 'mane':
        cubes += [c([x - 2, y - 1.5, z + d * 0.45], [w + 4, h + 3.5, 4], m['accent']), c([x - 1.5, top, z + 1], [w + 3, 1.6, d], m['accent'])]
    elif hg == 'skull':
        cubes += [c([x - 0.3, y + h * 0.4, z - 0.6], [w + 0.6, h * 0.6, 0.6], m['bone']), c([x - 0.3, y, z - 0.6], [w + 0.6, 1.4, d * 0.6], m['bone'])]
    elif hg == 'mask':
        cubes += [c([x - 0.3, y + 0.5, z - 0.8], [w + 0.6, h - 1, 0.6], m['bone']), c([x + w * 0.2, y + h * 0.5, z - 1.1], [1.2, 0.8, 0.4], m['glow']),
                  c([x + w * 0.8 - 1.2, y + h * 0.5, z - 1.1], [1.2, 0.8, 0.4], m['glow'])]
    elif hg == 'antlers':
        for s in (-1, 1):
            bx = cx + s * (w / 2 - 1)
            cubes += [c([bx - 0.7, top - 0.5, cz - 0.7], [1.4, 5, 1.4], m['bone']), c([bx + (0 if s > 0 else -4), top + 3.5, cz - 0.7], [4, 1.2, 1.2], m['bone']),
                      c([bx + (3 if s > 0 else -4), top + 3.5, cz - 0.7], [1.2, 4, 1.2], m['bone'])]
    elif hg == 'cap':
        cubes += [c([x - 3, top, z - 3], [w + 6, 2.4, d + 6], m['accent']), c([x - 1.5, top + 2.4, z - 1.5], [w + 3, 1.6, d + 3], m['accent'])]
    elif hg == 'helm':
        cubes += [c([x - 0.5, y + h * 0.45, z - 0.5], [w + 1, h * 0.55 + 0.5, d + 1], m['trim']), c([cx - 0.6, top, z], [1.2, 2.4, d], m['accent'])]
    elif hg == 'plume':
        cubes += [c([cx - 0.8, top, z + 1], [1.6, 4, d], m['accent']), c([cx - 0.8, top + 2, z + d], [1.6, 3, 3], m['accent'])]
    elif hg == 'tricorne':
        cubes += [c([x - 2, top, z - 1], [w + 4, 1, d + 2], m['second']), c([x, top + 1, z + 0.5], [w, 2, d - 1], m['second'])]
    elif hg in ('hood', 'hat', 'mitre', 'nemes', 'clock', 'rod'):
        cubes += [c([x - 0.6, y + h * 0.3, z + 0.4], [w + 1.2, h * 0.7 + 1, d], m['second'])]
        if hg in ('hat', 'mitre'):
            cubes += [c([cx - 1.5, top + 1, cz - 1.5], [3, 5, 3], m['second'])]
    T.add(b, 'head', cubes)


def extras_generic(ex, b, m, anchor, span):
    """人型でない体の飾り。anchor は背の上の点、span は体の幅。"""
    ax, ay, az = anchor
    if 'wings' in ex or 'wings4' in ex:
        mat = m['glow'] if 'glowwing' in ex else m['accent']
        for side, s in (('l', -1), ('r', 1)):
            x0 = ax + s * span / 2
            cubes = [c([x0 if s > 0 else x0 - 16, ay, az - 1], [16, 1, 3], m['trim']), c([x0 if s > 0 else x0 - 14, ay - 0.2, az + 2], [14, 0.8, 9], mat)]
            if 'wings4' in ex:
                cubes.append(c([x0 if s > 0 else x0 - 11, ay - 3, az + 4], [11, 0.8, 7], mat))
            b.append(bone('wing_' + side, [x0, ay, az], cubes, 'body'))
    if 'crystals' in ex:
        T.add(b, 'body', [c([ax - 3, ay, az - 2], [2.4, 5, 2.4], m['glow']), c([ax + 1, ay, az + 1], [2.4, 7, 2.4], m['glow']), c([ax - 1, ay, az + 5], [2, 4, 2], m['glow'])])
    if 'tentacles' in ex:
        for k in range(5):
            a = k / 5 * math.pi * 2
            x, z = ax + math.cos(a) * span * 0.35, az + math.sin(a) * span * 0.35
            b.append(bone(f'tent_{k}', [x, ay, z], [c([x - 1, ay - 9, z - 1], [2, 9, 2], m['accent']), c([x - 0.6, ay - 15, z - 0.6], [1.2, 6, 1.2], m['glow'])], 'body'))
    if 'orbit' in ex or 'blades' in ex:
        mat = m['metal'] if 'blades' in ex else m['glow']
        sz = [1, 5, 0.6] if 'blades' in ex else [2.2, 2.2, 2.2]
        b.append(bone('orbit', [ax, ay + 3, az], [c([ax - span - 3, ay + 2, az], sz, mat), c([ax + span + 1, ay + 4, az], sz, mat),
                                                  c([ax, ay + 3, az - span - 3], sz, mat), c([ax, ay + 1, az + span + 1], sz, mat)], 'body'))
    if 'fins' in ex:
        T.add(b, 'body', [c([ax - 0.6, ay, az - 4], [1.2, 6, 10], m['glow'])])
    if 'gears' in ex:
        b.append(bone('orbit', [ax, ay + 2, az + 2], [c([ax - 5, ay - 3, az + 2], [10, 10, 1.2], m['trim']), c([ax - 1.5, ay + 0.5, az + 2.2], [3, 3, 1.4], m['glow'])], 'body'))
    if 'tail' in ex and not find(b, 'tail'):
        b.append(bone('tail', [ax, ay - 3, az + 6], [c([ax - 1.5, ay - 4, az + 6], [3, 3, 10], m['main']), c([ax - 1, ay - 4, az + 15], [2, 2, 6], m['accent'])], 'body'))


def spider(m):
    b = [bone('body', [0, 9, 0], [c([-6, 6, 2], [12, 9, 14], m['main']), c([-4, 6, -6], [8, 7, 8], m['second']), c([-2, 14.5, 4], [4, 1, 9], m['glow'])]),
         bone('head', [0, 9, -6], [c([-3, 6, -11], [6, 6, 5], m['skin']), c([-2.5, 4, -12], [1.4, 3, 1.4], m['bone']), c([1.1, 4, -12], [1.4, 3, 1.4], m['bone'])], 'body')]
    names = [('arm', -5), ('legm1', -2), ('legm2', 1), ('leg', 4)]
    for nm, z in names:
        for side, s in (('l', -1), ('r', 1)):
            x0 = s * 4
            up = c([x0 if s > 0 else x0 - 11, 10, z - 1], [11, 2, 2], m['second'])
            dn = c([x0 + s * 11 - 1 if s > 0 else x0 - 12, 0, z - 1], [2, 11, 2], m['trim'])
            b.append(bone(f'{nm}_{side}', [x0, 11, z], [up, dn], 'body'))
    return b, (6, 9, 0), (0, 15, 6), 12, ((-3, 6, -11), (6, 6, 5))


def serpent(m, n=6):
    b = [bone('body', [0, 4, 0], [c([-3.5, 0, -4], [7, 7, 8], m['main']), c([-3, 6.6, -4], [6, 0.8, 8], m['glow'])]),
         bone('head', [0, 7, -4], [c([-4, 3, -13], [8, 7, 9], m['skin']), c([-3, 1, -12], [6, 2, 8], m['second'])], 'body')]
    parent = 'body'
    for k in range(1, n):
        wdt = max(2.5, 7 - k * 0.8)
        z0 = 4 + (k - 1) * 8
        nm = f'seg_{k}'
        b.append(bone(nm, [0, wdt / 2, z0], [c([-wdt / 2, 0, z0], [wdt, wdt, 8], m['main'] if k % 2 else m['second'])], parent))
        parent = nm
    return b, None, (0, 7, 0), 7, ((-4, 3, -13), (8, 7, 9))


def bird(m):
    hip = 8
    b = [bone('body', [0, hip + 4, 0], [c([-4, hip, -6], [8, 8, 12], m['main']), c([-3, hip + 1, 6], [6, 1, 7], m['accent'])]),
         bone('head', [0, hip + 8, -5], [c([-3, hip + 7, -11], [6, 6, 6], m['skin']), c([-1, hip + 8, -14], [2, 2, 3], m['trim'])], 'body')]
    for side, s in (('l', -1), ('r', 1)):
        b.append(bone('leg_' + side, [s * 2, hip, 0], [c([s * 2 - 0.8, 0, -0.8], [1.6, hip, 1.6], m['trim']), c([s * 2 - 1.5, 0, -2.5], [3, 0.8, 3], m['trim'])]))
        x0 = s * 4
        b.append(bone('arm_' + side, [x0, hip + 7, -2], [c([x0 if s > 0 else x0 - 15, hip + 6.5, -4], [15, 1, 9], m['accent']),
                                                         c([x0 + (12 if s > 0 else -15), hip + 6.3, -2], [3, 0.8, 9], m['second'])], 'body'))
    return b, (0, hip + 8, 0), (0, hip + 8, 2), 8, ((-3, hip + 7, -11), (6, 6, 6))


def floater(m):
    b = [bone('body', [0, 18, 0], [c([-6, 12, -6], [12, 12, 12], m['main']), c([-4, 11, -4], [8, 1, 8], m['second']), c([-3, 15, -6.6], [6, 5, 0.6], m['glow'])]),
         bone('head', [0, 24, 0], [c([-4, 24, -4], [8, 1.5, 8], m['trim'])], 'body')]
    return b, None, (0, 12, 0), 10, ((-6, 12, -6), (12, 12, 12))


def blob(m):
    b = [bone('body', [0, 0, 0], [c([-8, 0, -8], [16, 14, 16], m['main']), c([-4, 4, -4], [8, 6, 8], m['glow'])]),
         bone('head', [0, 14, 0], [c([-6, 14, -6], [12, 2, 12], m['second'])], 'body')]
    return b, None, (0, 14, 0), 14, ((-8, 0, -8), (16, 14, 16))


def mantis(m):
    hip = 14
    b = [bone('body', [0, hip, 0], [c([-2.5, hip, -2], [5, 12, 4], m['main']), c([-2, hip - 2, 2], [4, 4, 10], m['second'])]),
         bone('head', [0, hip + 12, 0], [c([-3, hip + 12, -3], [6, 4, 4], m['skin']), c([-2.6, hip + 16, -1], [0.6, 5, 0.6], m['trim']), c([2, hip + 16, -1], [0.6, 5, 0.6], m['trim'])], 'body')]
    for side, s in (('l', -1), ('r', 1)):
        b.append(bone('leg_' + side, [s * 2, hip, 1], [c([s * 2 - 0.7 + s * 2, 0, 0.3], [1.4, hip, 1.4], m['trim'])]))
        b.append(bone('legb_' + side, [s * 2, hip - 1, 6], [c([s * 2 - 0.7 + s * 3, 0, 7.3], [1.4, hip - 1, 1.4], m['trim'])], 'body'))
        x0 = s * 3
        b.append(bone('arm_' + side, [x0, hip + 10, -1], [c([x0 - 1, hip + 3, -2], [2, 7, 2], m['second']),
                                                         c([x0 - 0.5, hip - 6, -3], [1, 10, 3], m['metal'])], 'body'))
    return b, (2.5, hip + 10, 0), (0, hip + 10, 2), 6, ((-3, hip + 12, -3), (6, 4, 4))


def humanoid_part(spec, m):
    """八界風記の figure() で人型を作り、脚を外す（人馬・蛇身の上半身）。"""
    bones, _ = T.figure(spec, m)
    return [b for b in bones if not b['name'].startswith('leg_') and b.get('parent') not in ('leg_l', 'leg_r')]


def centaur(m, spec):
    upper = humanoid_part(dict(spec, body='knight'), m)
    shift(upper, 0, 6, -10)
    rename(upper, 'body', 'torso')
    for bb in upper:
        if bb['name'] == 'torso':
            bb['parent'] = 'body'
    hip = 14
    b = [bone('body', [0, hip + 4, 0], [c([-6, hip, -12], [12, 10, 26], m['main']), c([-5, hip + 10, -8], [10, 2, 18], m['second'])])]
    for nm, z in (('fleg', -9), ('bleg', 10)):
        for side, s in (('l', -1), ('r', 1)):
            b.append(bone(f'{nm}_{side}', [s * 4, hip + 1, z], [c([s * 4 - 2, 0, z - 2], [4, hip + 1, 4], m['second']), c([s * 4 - 2.5, 0, z - 2.5], [5, 2, 5], m['trim'])]))
    b.append(bone('tail', [0, hip + 8, 14], [c([-1.5, hip + 2, 14], [3, 8, 3], m['accent'])], 'body'))
    return b + upper


def naga(m, spec):
    upper = humanoid_part(dict(spec, body='slim'), m)
    shift(upper, 0, -8, 0)
    b = upper
    parent = 'body'
    for k in range(1, 6):
        wdt = max(2.5, 7 - k)
        z0 = (k - 1) * 7
        nm = f'seg_{k}'
        b.append(bone(nm, [0, wdt / 2, z0], [c([-wdt / 2, 0, z0 - (2 if k == 1 else 0)], [wdt, wdt + (5 if k == 1 else 0), 7 + (2 if k == 1 else 0)], m['main'] if k % 2 else m['second'])], parent))
        parent = nm
    return b


def build_bones(cr, m):
    body = cr['body']
    hg, wp, off, ex = (cr['look'].split('|') + ['', '', '', ''])[:4]
    extra = tuple(x for x in ex.split(',') if x)
    spec = {'body': body, 'head': hg if hg != 'none' else None, 'weapon': wp or 'none', 'off': off or 'none', 'extra': extra}
    if body in HUMANOID:
        bones, _ = T.figure(spec, m)
        return bones
    if body == 'quad':
        bones, _ = T.figure({'body': 'quad', 'head': hg, 'extra': tuple(x for x in extra if x == 'wings')}, m)
        if hg not in ('skull', 'horned', 'mane'):
            head_deco(hg, bones, m, ((-5, 20, -26), (10, 10, 12)))
        else:
            T.add(bones, 'head', eyes(m, -5, 26, -26, 10))
        extras_generic(tuple(x for x in extra if x != 'wings'), bones, m, (0, 34, 0), 12)
        return bones
    if body == 'centaur':
        return centaur(m, spec)
    if body == 'naga':
        return naga(m, spec)
    maker = {'spider': spider, 'serpent': serpent, 'bird': bird, 'floater': floater, 'blob': blob, 'mantis': mantis}[body]
    bones, _wing, anchor, span, head_box = maker(m)
    head_deco(hg, bones, m, head_box)
    extras_generic(extra, bones, m, anchor, span)
    return bones


def model_height(bones) -> float:
    return max(cu['origin'][1] + cu['size'][1] for b in bones for cu in b['cubes']) / 16


# ---------------------------------------------------------------- 絵
def fits(model, density):
    x = y = 3
    row = 0
    for b in model['bones']:
        for cube in b['cubes']:
            for a, bb in face_sizes(cube).values():
                w = max(4, round(a * density))
                h = max(4, round(bb * density))
                if x + w + 3 > SIZE:
                    x = 3
                    y += row
                    row = 0
                if y + h + 3 > SIZE:
                    return False
                x += w + 3
                row = max(row, h + 3)
    return True


def bake(ident, bones, top=4):
    bones = copy.deepcopy(bones)
    model = {'description': {'identifier': f'geometry.tengai.{ident}', 'texture_width': SIZE, 'texture_height': SIZE,
                             'visible_bounds_width': 3, 'visible_bounds_height': 3, 'visible_bounds_offset': [0, 1, 0]}, 'bones': bones}
    density = next((d for d in (top, 3.5, 3, 2.5, 2, 1.5, 1) if fits(model, d)), None)
    if density is None:
        raise ValueError('UV atlas overflow ' + ident)
    atlas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    x = y = 3
    row = 0
    for b in bones:
        for ci, cube in enumerate(b['cubes']):
            mat = cube.pop('material')
            uv = {}
            for face, (a, bb) in face_sizes(cube).items():
                w = max(4, round(a * density))
                h = max(4, round(bb * density))
                if x + w + 3 > SIZE:
                    x = 3
                    y += row
                    row = 0
                uv[face] = {'uv': [x, y], 'uv_size': [w, h]}
                paste_with_gutter(atlas, K.paint(mat, w, h, f'{ident}/{b["name"]}/{ci}/{face}', face, b['name'], ci), x, y)
                x += w + 3
                row = max(row, h + 3)
            cube['uv'] = uv
    used = max(64, 1 << (y + row).bit_length()) if y + row < SIZE else SIZE
    model['description']['texture_height'] = used
    atlas = atlas.crop((0, 0, SIZE, used))
    buf = io.BytesIO()
    atlas.save(buf, 'PNG', optimize=True)
    return {'format_version': '1.12.0', 'minecraft:geometry': [model]}, buf.getvalue()


# ---------------------------------------------------------------- 動き
def plan_roles(plan: str, names: set) -> dict:
    """体の型ごとの骨の役目。arms：攻める手、legs：歩く脚の組（左右で逆に振る）、segs：くねる胴、wings：羽ばたき"""
    has = lambda n: n in names  # noqa: E731
    r = {'arms': [n for n in ('arm_l', 'arm_r') if has(n)], 'legs': [], 'segs': sorted(n for n in names if n.startswith('seg_')),
         'wings': [], 'torso': 'torso' if has('torso') else 'body', 'fly': False}
    if plan == 'quad':
        r['legs'] = [('arm_l', 'leg_r'), ('arm_r', 'leg_l')]
        r['arms'] = []
    elif plan == 'spider':
        r['legs'] = [('arm_l', 'legm2_l', 'legm1_r', 'leg_r'), ('arm_r', 'legm2_r', 'legm1_l', 'leg_l')]
        r['arms'] = []
    elif plan == 'centaur':
        r['legs'] = [('fleg_l', 'bleg_r'), ('fleg_r', 'bleg_l')]
    elif plan == 'mantis':
        r['legs'] = [('leg_l', 'legb_r'), ('leg_r', 'legb_l')]
    elif plan == 'bird':
        r['wings'] = r['arms'] + r['wings']
        r['arms'] = []
        r['legs'] = [('leg_l',), ('leg_r',)]
        r['fly'] = True
    elif plan == 'floater':
        r['fly'] = True
    elif plan in ('serpent', 'naga', 'blob'):
        pass
    else:
        r['legs'] = [('leg_l',), ('leg_r',)]
    return r


def kf(*pairs):
    def key(t):
        k = f'{t:g}'
        return k if '.' in k else k + '.0'
    return {key(t): v for t, v in pairs}


def plan_anims(plan: str, names: set) -> dict:
    R = plan_roles(plan, names)
    A = f'animation.tengai.cp.{plan}'
    arms, torso = R['arms'], R['torso']
    ar = 'arm_r' if 'arm_r' in arms else None
    al = 'arm_l' if 'arm_l' in arms else None
    out = {}

    def legs_walk(speed, amp):
        bones = {}
        for gi, group in enumerate(R['legs']):
            sign = '' if gi == 0 else '-'
            for n in group:
                bones[n] = {'rotation': [f'{sign}math.sin(query.anim_time*{speed})*{amp}', 0, 0]}
        return bones

    def segs(speed, amp):
        return {n: {'rotation': [0, f'math.sin(query.anim_time*{speed}-{k * 55})*{amp}', 0]} for k, n in enumerate(R['segs'])}

    def wings(speed, amp):
        out_ = {}
        for n in R['wings']:
            s = '-' if n.endswith('_l') else ''
            out_[n] = {'rotation': [0, 0, f'{s}math.sin(query.anim_time*{speed})*{amp}']}
        return out_

    idle = {'body': {'position': [0, 'math.sin(query.anim_time*120)*0.35', 0]}, 'head': {'rotation': ['math.sin(query.anim_time*60)*3', 'math.sin(query.anim_time*40)*6', 0]}}
    if R['fly']:
        idle['body'] = {'position': [0, 'math.sin(query.anim_time*90)*1.2', 0]}
    idle.update(segs(80, 8))
    idle.update(wings(300 if plan == 'bird' else 120, 24 if plan == 'bird' else 8))
    if ar:
        idle[ar] = {'rotation': ['-math.sin(query.anim_time*120)*3', 0, '3+math.sin(query.anim_time*120)*2']}
    if al:
        idle[al] = {'rotation': ['math.sin(query.anim_time*120)*3', 0, '-3-math.sin(query.anim_time*120)*2']}
    if plan == 'blob':
        idle['body'] = {'scale': [1, '1+math.sin(query.anim_time*160)*0.04', 1]}
    out[f'{A}.idle'] = {'loop': True, 'animation_length': 3, 'bones': idle}

    walk = legs_walk(360 / 0.9, 28 if plan in ('quad', 'centaur', 'spider') else 26)
    walk.update(segs(320, 18))
    walk.update(wings(420 if plan == 'bird' else 160, 30 if plan == 'bird' else 10))
    if ar and plan not in ('mantis',):
        walk[ar] = {'rotation': ['-math.sin(query.anim_time*400)*18', 0, 4]}
    if al and plan not in ('mantis',):
        walk[al] = {'rotation': ['math.sin(query.anim_time*400)*18', 0, -4]}
    walk['body'] = {'position': [0, 'math.abs(math.cos(query.anim_time*400))*0.7', 0]} if not R['fly'] else {'position': [0, 'math.sin(query.anim_time*120)*1.2', 0], 'rotation': [10, 0, 0]}
    if plan == 'blob':
        walk['body'] = {'position': [0, 'math.abs(math.sin(query.anim_time*240))*3', 0], 'scale': [1, '1+math.sin(query.anim_time*480)*0.08', 1]}
    out[f'{A}.walk'] = {'loop': True, 'animation_length': 0.9, 'bones': walk}

    def act(name, length, bones, hold=False):
        out[f'{A}.{name}'] = {'animation_length': length, 'hold_on_last_frame': hold, 'bones': bones}

    # 構え（予兆）：どれも 0.4 秒で構えきり、2 秒まで止まる（次の動きが来るまで構えたまま）
    def held(pose, at=0.4):
        return {n: {k: kf((0, [0, 0, 0] if k != 'scale' else [1, 1, 1]), (at, v), (2.0, v)) for k, v in parts.items()} for n, parts in pose.items()}

    lunge_head = {'head': {'rotation': [-22, 0, 0]}, torso: {'rotation': [-14, 0, 0]}}
    if ar:
        act('windup', 2.0, held({ar: {'rotation': [-120, 10, 8]}, torso: {'rotation': [-8, -16, 0]}}))
        act('strike', 0.5, {ar: {'rotation': kf((0, [-120, 10, 8]), (0.12, [35, 0, 0]), (0.5, [0, 0, 0]))}, torso: {'rotation': kf((0, [-8, -16, 0]), (0.12, [14, 12, 0]), (0.5, [0, 0, 0]))}})
        both = {ar: {'rotation': [-165, 10, 10]}, torso: {'rotation': [-14, 0, 0]}}
        if al:
            both[al] = {'rotation': [-165, -10, -10]}
        act('heavy_windup', 2.0, held(both))
        hs = {ar: {'rotation': kf((0, [-165, 10, 10]), (0.14, [40, 0, 0]), (0.6, [0, 0, 0]))}, torso: {'rotation': kf((0, [-14, 0, 0]), (0.14, [22, 0, 0]), (0.6, [0, 0, 0])), 'position': kf((0, [0, 0, 0]), (0.14, [0, -2, -1]), (0.6, [0, 0, 0]))}}
        if al:
            hs[al] = {'rotation': kf((0, [-165, -10, -10]), (0.14, [40, 0, 0]), (0.6, [0, 0, 0]))}
        act('heavy_strike', 0.6, hs)
        cast = {ar: {'rotation': [-160, 0, 26]}, 'head': {'rotation': [-18, 0, 0]}}
        if al:
            cast[al] = {'rotation': [-160, 0, -26]}
        act('cast_windup', 2.0, held(cast))
        cs = {ar: {'rotation': kf((0, [-160, 0, 26]), (0.15, [-85, 0, 10]), (0.5, [0, 0, 0]))}}
        if al:
            cs[al] = {'rotation': kf((0, [-160, 0, -26]), (0.15, [-85, 0, -10]), (0.5, [0, 0, 0]))}
        act('cast_strike', 0.5, cs)
        combo = {ar: {'rotation': kf((0, [-110, 10, 8]), (0.1, [30, -20, 0]), (0.2, [-100, 20, 0]), (0.3, [30, 10, 0]), (0.42, [-60, 0, 0]), (0.55, [0, 0, 0]))},
                 torso: {'rotation': kf((0, [0, -16, 0]), (0.1, [6, 16, 0]), (0.2, [0, -16, 0]), (0.3, [6, 16, 0]), (0.55, [0, 0, 0]))}}
        if al:
            combo[al] = {'rotation': kf((0, [0, 0, 0]), (0.2, [30, 0, 0]), (0.3, [-90, 0, 0]), (0.42, [20, 0, 0]), (0.55, [0, 0, 0]))}
        act('combo', 0.55, combo)
        guard = {ar: {'rotation': [-75, -30, 0]}, torso: {'position': [0, -1, 0]}}
        if al:
            guard[al] = {'rotation': [-75, 30, 0]}
        act('guard', 2.0, held(guard, 0.25))
        sw = {ar: {'rotation': [-90, 0, 0]}}
        if al:
            sw[al] = {'rotation': [-85, 20, 0]}
        act('shoot_windup', 2.0, held(sw))
        act('shoot', 0.4, {ar: {'rotation': kf((0, [-90, 0, 0]), (0.08, [-100, 0, 0]), (0.4, [0, 0, 0]))}})
    else:
        act('windup', 2.0, held({torso: {'rotation': [-14, 0, 0]}, 'head': {'rotation': [-24, 0, 0]}}))
        act('strike', 0.45, {torso: {'rotation': kf((0, [-14, 0, 0]), (0.1, [16, 0, 0]), (0.45, [0, 0, 0])), 'position': kf((0, [0, 0, 0]), (0.1, [0, 0, -3]), (0.45, [0, 0, 0]))},
                             'head': {'rotation': kf((0, [-24, 0, 0]), (0.1, [20, 0, 0]), (0.45, [0, 0, 0]))}})
        act('heavy_windup', 2.0, held({torso: {'rotation': [-32, 0, 0], 'position': [0, 3, 0]}, 'head': {'rotation': [-20, 0, 0]}}))
        act('heavy_strike', 0.6, {torso: {'rotation': kf((0, [-32, 0, 0]), (0.15, [18, 0, 0]), (0.6, [0, 0, 0])), 'position': kf((0, [0, 3, 0]), (0.15, [0, -2, 0]), (0.6, [0, 0, 0]))}})
        act('cast_windup', 2.0, held({torso: {'position': [0, 2, 0], 'scale': [1.08, 1.08, 1.08]}, 'head': {'rotation': [-26, 0, 0]}}))
        act('cast_strike', 0.5, {torso: {'scale': kf((0, [1.08, 1.08, 1.08]), (0.12, [1.2, 0.9, 1.2]), (0.5, [1, 1, 1])), 'position': kf((0, [0, 2, 0]), (0.5, [0, 0, 0]))}})
        act('combo', 0.55, {'head': {'rotation': kf((0, [-20, 0, 0]), (0.1, [20, 0, 0]), (0.2, [-20, 10, 0]), (0.3, [20, -10, 0]), (0.42, [-10, 0, 0]), (0.55, [0, 0, 0]))},
                            torso: {'position': kf((0, [0, 0, 0]), (0.1, [0, 0, -2]), (0.2, [0, 0, 0]), (0.3, [0, 0, -2]), (0.55, [0, 0, 0]))}})
        act('guard', 2.0, held({torso: {'position': [0, -1.5, 0]}, 'head': {'rotation': [12, 0, 0]}}, 0.25))
        act('shoot_windup', 2.0, held(lunge_head))
        act('shoot', 0.4, {'head': {'rotation': kf((0, [-22, 0, 0]), (0.08, [10, 0, 0]), (0.4, [0, 0, 0]))}})
    act('charge_windup', 2.0, held({torso: {'rotation': [18, 0, 0], 'position': [0, -1, 1]}, **({ar: {'rotation': [40, 0, 10]}} if ar else {}), **({al: {'rotation': [40, 0, -10]}} if al else {})}))
    act('charge', 0.7, {torso: {'rotation': kf((0, [18, 0, 0]), (0.5, [22, 0, 0]), (0.7, [0, 0, 0]))}})
    act('leap_windup', 2.0, held({torso: {'position': [0, -2.5, 0], 'rotation': [10, 0, 0]}}))
    act('leap', 0.6, {torso: {'rotation': kf((0, [10, 0, 0]), (0.15, [-25, 0, 0]), (0.45, [20, 0, 0]), (0.6, [0, 0, 0])), 'position': kf((0, [0, -2.5, 0]), (0.15, [0, 2, 0]), (0.6, [0, 0, 0]))}})
    act('spin', 0.55, {torso: {'rotation': kf((0, [0, 0, 0]), (0.45, [0, 360, 0]), (0.55, [0, 360, 0]))}})
    act('roar_windup', 2.0, held({'head': {'rotation': [-35, 0, 0]}, torso: {'rotation': [-10, 0, 0]}}))
    act('roar', 0.8, {'head': {'rotation': kf((0, [-35, 0, 0]), (0.12, [10, 0, 0]), (0.8, [0, 0, 0]))}, torso: {'position': kf((0, [0, 0, 0]), (0.1, [0.4, 0, 0]), (0.2, [-0.4, 0, 0]), (0.3, [0.4, 0, 0]), (0.4, [0, 0, 0]))},
                      **({ar: {'rotation': kf((0, [0, 0, 0]), (0.12, [-30, 0, 60]), (0.8, [0, 0, 0]))}} if ar else {}), **({al: {'rotation': kf((0, [0, 0, 0]), (0.12, [-30, 0, -60]), (0.8, [0, 0, 0]))}} if al else {})})
    st = {torso: {'rotation': kf((0, [0, 0, 0]), (0.2, [-20, 6, 8]), (1.0, [-16, 0, 6]), (1.4, [0, 0, 0])), 'position': kf((0, [0, 0, 0]), (0.2, [0, -2, 1]), (1.0, [0, -2, 1]), (1.4, [0, 0, 0]))},
          'head': {'rotation': kf((0, [0, 0, 0]), (0.2, [28, 0, 10]), (1.0, [24, 0, 8]), (1.4, [0, 0, 0]))}}
    for n in arms:
        st[n] = {'rotation': kf((0, [0, 0, 0]), (0.2, [20, 0, 18 if n == 'arm_r' else -18]), (1.0, [16, 0, 14 if n == 'arm_r' else -14]), (1.4, [0, 0, 0]))}
    act('stagger', 1.4, st)
    return out


def detail_anim(A: str, names: set) -> dict:
    d = {}
    if 'orbit' in names:
        d['orbit'] = {'rotation': [0, 'query.life_time*90', 0]}
    if 'halo' in names:
        d['halo'] = {'rotation': [0, 'query.life_time*45', 0]}
    if 'tail' in names:
        d['tail'] = {'rotation': ['math.sin(query.life_time*120)*6', 'math.sin(query.life_time*90)*14', 0]}
    if 'cape' in names:
        d['cape'] = {'rotation': ['8+math.sin(query.life_time*140)*4+query.modified_move_speed*40', 0, 0]}
    for k in range(6):
        if f'tent_{k}' in names:
            d[f'tent_{k}'] = {'rotation': [f'math.sin(query.life_time*160+{k * 70})*16', 0, f'math.cos(query.life_time*130+{k * 70})*12']}
    for s in ('l', 'r'):
        if f'wing_{s}' in names:
            sg = '-' if s == 'l' else ''
            d[f'wing_{s}'] = {'rotation': [0, 0, f"{sg}(10+math.sin(query.life_time*200)*16)"]}
    return {A: {'loop': True, 'bones': d or {'body': {'position': [0, 0, 0]}}}}


# 技の動き（skill.anim）→ 構えと発動の動きの名前（台本の creatures.js の ANIM と同じ）
ACT_NAMES = ['windup', 'strike', 'heavy_windup', 'heavy_strike', 'cast_windup', 'cast_strike', 'combo', 'guard', 'shoot_windup', 'shoot',
             'charge_windup', 'charge', 'leap_windup', 'leap', 'spin', 'roar_windup', 'roar', 'stagger']


# ---------------------------------------------------------------- 行動定義
def behavior(g, cr, plan, data):
    w, h = plan['w'] * cr['sc'], plan['h'] * cr['sc']
    w, h = round(min(4.5, w), 2), round(min(9, h), 2)
    boss = cr['rank'] in ('c', 'd')
    han = cr['faction'] == 'han'
    fam = ['tengai_creature', 'tengai_han' if han else 'tengai_kui', 'monster', 'mob']
    if not han and not boss:
        fam.append('tengai_kui_minor')
    if boss:
        fam += ['tengai_boss', 'tengai_major']
    titan = [{'test': 'is_family', 'subject': 'other', 'value': 'hakkai_titan'}, {'test': 'is_family', 'subject': 'other', 'value': 'hakkai_titan_guard'}]
    omote = g['OMOTE_TARGETS'] + [{'test': 'is_family', 'subject': 'other', 'value': 'hakkai_patrol'}]
    tg = g['targets'](omote + ([g['KUI_MINOR']] + titan if han else [g['HAN']]), 40 if boss else 28)
    hp0 = cr['hp']
    fly = plan['move'] == 'fly'
    comps = {
        'minecraft:type_family': {'family': fam},
        'minecraft:health': {'value': hp0, 'max': hp0},
        'minecraft:collision_box': {'width': w, 'height': h},
        'minecraft:nameable': {'always_show': False, 'allow_name_tag_renaming': False},
        'minecraft:breathable': {'breathes_air': True, 'breathes_water': True, 'total_supply': 15, 'suffocate_time': 0},
        'minecraft:experience_reward': {'on_death': f"query.last_hit_by_player ? {({'z': 8, 'e': 30, 'c': 140, 'd': 450})[cr['rank']]} : 0"},
        'minecraft:conditional_bandwidth_optimization': {},
        'minecraft:loot': {'table': f"loot_tables/tengai/entities/c_{cr['id']}.json"},
        'minecraft:knockback_resistance': {'value': {'z': 0.1, 'e': 0.45, 'c': 0.8, 'd': 1.0}[cr['rank']]},
        'minecraft:damage_sensor': {'triggers': [{'cause': 'fall', 'deals_damage': 'no' if (fly or boss) else 'yes'},
                                                 *([{'cause': 'suffocation', 'deals_damage': 'no'}] if boss else [])]},
        **tg,
    }
    if fly:
        comps.update({
            'minecraft:physics': {'has_gravity': False}, 'minecraft:can_fly': {}, 'minecraft:movement': {'value': cr['spd'] * 1.6},
            'minecraft:flying_speed': {'value': round(0.08 + cr['spd'] * 0.25, 3)}, 'minecraft:movement.hover': {},
            'minecraft:navigation.hover': {'can_path_over_water': True, 'can_sink': False, 'can_pass_doors': False, 'can_path_from_air': True,
                                           'avoid_water': True, 'avoid_damage_blocks': True, 'avoid_sun': False},
            'minecraft:behavior.random_hover': {'priority': 8, 'xz_dist': 8, 'y_dist': 4, 'y_offset': -1, 'interval': 1, 'hover_height': [2, 5]},
            'minecraft:behavior.float': {'priority': 0}, 'minecraft:behavior.hurt_by_target': {'priority': 1},
            'minecraft:behavior.look_at_player': {'priority': 9, 'look_distance': 12}, 'minecraft:jump.static': {},
        })
        comps.update(g['melee'](max(2, round(cr['atk'] * 0.5)), priority=3, speed=1.1))
    else:
        comps.update(g['walker'](cr['spd']))
        comps.update(g['melee'](max(2, round(cr['atk'] * 0.5)), priority=3, speed=1.15))
        if boss or cr['body'] in ('giant', 'quad', 'centaur', 'blob', 'spider'):
            comps['minecraft:pushable'] = {'is_pushable': not boss, 'is_pushable_by_piston': not boss}
    if 'fireproof' in cr['passives'] or 'fire_aura' in cr['passives']:
        comps['minecraft:fire_immune'] = {}
    if boss:
        comps['minecraft:boss'] = {'name': cr['name'], 'hud_range': 80 if cr['rank'] == 'd' else 56, 'should_darken_sky': cr['rank'] == 'd'}
    groups, events = {}, {}
    names = [f'tengai:hp_{i}' for i in range(len(data['hpSteps']))]
    for i, nm in enumerate(names):
        v = int(round(hp0 * data['hpSteps'][i]))
        groups[nm] = {'minecraft:health': {'value': v, 'max': v}}
        events[nm] = {'add': {'component_groups': [nm]}, 'remove': {'component_groups': [x for x in names if x != nm]}}
    groups['tengai:mortal'] = g['despawning']()
    events['tengai:persist'] = {'remove': {'component_groups': ['tengai:mortal']}}
    if han and cr['rank'] in ('e', 'c') and not cr.get('quiet'):
        # v1.1.0 寝返り（寝返りの白旗）：表の味方になり、反天・喰いを狙い、持ち主に付いて歩く。monster を外して村のゴーレムに襲われないように
        yf = ['tengai_creature', 'tengai_omote', 'tengai_turned', 'mob']
        groups['tengai:yielded'] = {
            'minecraft:type_family': {'family': yf},
            **g['targets']([g['HAN'], g['KUI']], 32),
            'minecraft:is_tamed': {},
            'minecraft:tameable': {'probability': 0.0, 'tame_items': 'minecraft:structure_void'},
            'minecraft:behavior.follow_owner': {'priority': 4, 'speed_multiplier': 1.2, 'start_distance': 10, 'stop_distance': 3},
            'minecraft:experience_reward': {'on_death': '0'},
        }
        events['tengai:yield'] = {'add': {'component_groups': ['tengai:yielded']}, 'remove': {'component_groups': ['tengai:mortal']}}
    events['minecraft:entity_spawned'] = {'add': {'component_groups': [] if boss else ['tengai:mortal']}}
    return g['entity'](f"tengai:c_{cr['id']}", comps, groups, events)


def client(ident, plan, scale, egg):
    A = f'animation.tengai.cp.{plan}'
    return {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': ident, 'materials': {'default': 'entity_alphatest'},
        'textures': {'default': f"{TEX}/{ident.split(':')[1]}"}, 'geometry': {'default': f"geometry.tengai.{ident.split(':')[1]}"},
        'render_controllers': [RC],
        'animations': {'idle': f'{A}.idle', 'walk': f'{A}.walk', 'detail': f"animation.tengai.cd.{ident.split(':')[1]}"},
        'scripts': {'scale': str(scale), 'animate': [{'idle': 'query.modified_move_speed <= 0.01'}, {'walk': 'query.modified_move_speed > 0.01'}, 'detail']},
        'spawn_egg': {'base_color': egg[0], 'overlay_color': egg[1]}}}}


def loot(cr, data):
    mat = data['groupMaterial'][cr['group']]
    base = 'tengai:ura_shard' if cr['faction'] == 'han' else 'tengai:tenkou'
    r = cr['rank']

    def pool(name, lo, hi, chance=None):
        p = {'rolls': 1, 'entries': [{'type': 'item', 'name': name, 'functions': [{'function': 'set_count', 'count': {'min': lo, 'max': hi}}]}]}
        if chance:
            p['conditions'] = [{'condition': 'random_chance', 'chance': chance}]
        return p
    pools = {'z': [pool(base, 1, 1, 0.3), pool('minecraft:iron_nugget', 1, 3, 0.4)],
             'e': [pool(base, 1, 3), pool(f'tengai:{mat}', 1, 1, 0.3), pool('minecraft:emerald', 1, 2, 0.4)],
             'c': [pool(base, 4, 8), pool(f'tengai:{mat}', 1, 2), pool('tengai:tenkou', 2, 4), pool('minecraft:diamond', 1, 2, 0.5)],
             'd': [pool(base, 8, 14), pool(f'tengai:{mat}', 2, 4), pool('tengai:calamity_heart', 1, 1), pool('tengai:tenkou', 4, 8),
                   pool('minecraft:netherite_scrap', 1, 2, 0.6), pool('minecraft:enchanted_golden_apple', 1, 1, 0.25)]}[r]
    return {'pools': pools}


# 既存の MOB の描き直し（BP はそのまま。見た目と動きだけ）
EXISTING = {
    'han_soldier': ('knight', 'helm|sword|shield|', 'ura_crimson', 1.0, 2.0),
    'han_archer': ('slim', 'hood|bow|none|cape', 'ura_leather', 1.0, 2.0),
    'han_sky': ('bird', 'plume|none|none|glowwing', 'ura_crimson', 0.9, 1.0),
    'han_siege': ('quad', 'horned|none|none|crystals,tail', 'ura_iron', 1.35, 2.2),
    'han_caster': ('robe', 'hood|staff|book|orbit', 'ura_violet', 1.0, 2.0),
    'kui_minion': ('floater', 'none|none|none|tentacles', 'kui_void', 1.0, 1.4),
    'pillar_guardian': ('giant', 'mask|axe|none|crystals', 'p_black', 1.0, 3.2),
    'ura_tenno': ('knight', 'crown|greatsword|none|cape,wings4,orbit', 'k_royal', 1.0, 3.0),
}


def materials_for(prefix, pal_name, glow=None):
    p = dict(PALETTES[pal_name])
    if glow:
        p['glow'] = (tuple(int(glow[i:i + 2], 16) for i in (1, 3, 5)), 'glow')
    m = {k: f'{prefix}_{k}' for k in p}
    K.MATS.update(T.mats_of(prefix, p))
    K.EYES[f'{prefix}_skin'] = p['glow'][0]
    return m, p


def make_look(ident, body, look, pal_name, prefix):
    m, p = materials_for(prefix, pal_name)
    bones = build_bones({'body': body, 'look': look}, m)
    obj, png = bake(ident, bones)
    return bones, obj, png, p


def build(g, lang: list, rcs: dict) -> dict:
    data = creatures_data()
    RP, BP = g['RP'], g['BP']
    anims = {}
    plans_done = {}
    for cr in data['creatures']:
        ident = f"c_{cr['id']}"
        bones, obj, png, p = make_look(ident, cr['body'], cr['look'], cr['pal'], 'TC' + cr['id'])
        names = {b['name'] for b in bones}
        plans_done.setdefault(cr['body'], set()).update(names)
        plan = data['bodies'][cr['body']]
        mh = model_height(bones)
        scale = round(plan['h'] * cr['sc'] / max(0.5, mh), 3)
        vb = round(max(plan['w'], plan['h']) * cr['sc'] * 1.6 / max(scale, 0.05) + 1, 1)
        obj['minecraft:geometry'][0]['description'].update(visible_bounds_width=vb, visible_bounds_height=vb, visible_bounds_offset=[0, vb / 3, 0])
        g['write'](RP / 'models' / 'entity' / 'tengai_c' / f'{ident}.geo.json', obj)
        out = RP / f'{TEX}/{ident}.png'
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(png)
        anims.update(detail_anim(f'animation.tengai.cd.{ident}', names))
        egg = (T.hexrgb(p['main'][0]), T.hexrgb(p['glow'][0]))
        g['write'](RP / 'entity' / f'{ident}.entity.json', client(f'tengai:{ident}', cr['body'], scale, egg))
        g['write'](BP / 'entities' / f'{ident}.json', behavior(g, cr, plan, data))
        g['write'](BP / 'loot_tables' / 'tengai' / 'entities' / f'{ident}.json', loot(cr, data))
        lang.append(f"entity.tengai:{ident}.name={cr['name']}")
        lang.append(f"item.spawn_egg.entity.tengai:{ident}.name={cr['name']}を呼ぶ")
    for plan, names in plans_done.items():
        anims.update(plan_anims(plan, names))
    rcs[RC] = {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']}
    # 既存の MOB の形（client entity は tengai_gen.py の書き出しの前に restyle() で差し替える）
    for short, (body, look, pal_name, sc, h) in EXISTING.items():
        ident = f'x_{short}'
        bones, obj, png, _p = make_look(ident, body, look, pal_name, 'TX' + short)
        names = {b['name'] for b in bones}
        anims.update(detail_anim(f'animation.tengai.cd.{ident}', names))
        if body not in plans_done:
            plans_done[body] = names
            anims.update(plan_anims(body, names))
        mh = model_height(bones)
        scale = round(h * sc / max(0.5, mh), 3)
        vb = round(h * sc * 1.8 / max(scale, 0.05) + 1, 1)
        obj['minecraft:geometry'][0]['description'].update(visible_bounds_width=vb, visible_bounds_height=vb, visible_bounds_offset=[0, vb / 3, 0])
        g['write'](RP / 'models' / 'entity' / 'tengai_c' / f'{ident}.geo.json', obj)
        out = RP / f'{TEX}/{ident}.png'
        out.write_bytes(png)
        RESTYLE[short] = (ident, body, scale)
    # 置き換えの対象から外れた古い形（ピグリンの傭兵など）を掃除する
    keep_x = {f'x_{short}' for short in EXISTING}
    for old in (RP / 'models/entity/tengai_c').glob('x_*.geo.json'):
        if old.name.removesuffix('.geo.json') not in keep_x:
            old.unlink()
    for old in (RP / TEX).glob('x_*.png'):
        if old.name.removesuffix('.png') not in keep_x:
            old.unlink()
    g['write'](RP / ANIM_FILE, {'format_version': '1.8.0', 'animations': dict(sorted(anims.items()))})
    return {'creatures': len(data['creatures']), 'skills': len(data['skills'])}


RESTYLE: dict = {}


def restyle(ce: dict, short: str) -> bool:
    """既存の MOB の client entity を、異形と同じ作りの専用の形に差し替える。"""
    if short not in RESTYLE:
        return False
    ident, body, scale = RESTYLE[short]
    d = ce['minecraft:client_entity']['description']
    A = f'animation.tengai.cp.{body}'
    egg = d.get('spawn_egg')
    d.clear()
    d.update({'identifier': f'tengai:{short}', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f'{TEX}/{ident}'},
              'geometry': {'default': f'geometry.tengai.{ident}'}, 'render_controllers': [RC],
              'animations': {'idle': f'{A}.idle', 'walk': f'{A}.walk', 'detail': f'animation.tengai.cd.{ident}'},
              'scripts': {'scale': str(scale), 'animate': [{'idle': 'query.modified_move_speed <= 0.01'}, {'walk': 'query.modified_move_speed > 0.01'}, 'detail']}})
    if egg:
        d['spawn_egg'] = egg
    ce['format_version'] = '1.10.0'
    return True


# ---- v1.2.0 竜の姿：バニラの竜の形・動き・死の演出をそのまま使い、絵だけ天蓋の色に塗り直す ----
VANILLA_RP = 'repos/Mojang/bedrock-samples/contents/resource_pack'
VCACHE = Path('/tmp/tengai_vanilla')


def vanilla_dragon() -> 'Image.Image':
    VCACHE.mkdir(parents=True, exist_ok=True)
    local = VCACHE / 'textures__entity__dragon__dragon.tga'
    if not local.exists():
        raw = subprocess.run(['gh', 'api', f'{VANILLA_RP}/textures/entity/dragon/dragon.tga',
                              '-H', 'Accept: application/vnd.github.raw'], check=True, capture_output=True).stdout
        local.write_bytes(raw)
    return Image.open(local).convert('RGBA')


def dragon_skin(out: Path, main, glow) -> None:
    """バニラの竜の絵を明るさで 2 色に塗り分ける。鱗・翼の膜・形は竜のまま。"""
    src = vanilla_dragon()
    gray = src.convert('L')

    def lut(i):
        return [round(main[i] + (glow[i] - main[i]) * (v / 255) ** 1.25) for v in range(256)]

    im = Image.merge('RGBA', (gray.point(lut(0)), gray.point(lut(1)), gray.point(lut(2)), src.getchannel('A')))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out)


def dragon_client(ce: dict, ident: str, scale: str, src_ce: dict, ura: bool = False) -> dict:
    """竜の client entity を、バニラの竜（geometry.dragon・羽ばたき・死の演出）に組み替える。
    ura=True のとき variant で裏の色の絵に切り替わる。作った描画コントローラの表を返す。"""
    short = ident.split(':')[1]
    d = ce['minecraft:client_entity']['description']
    egg = d.get('spawn_egg')
    d.clear()
    textures = {'default': f'textures/entity/tengai/d_{short}',
                'exploding': 'textures/entity/dragon/dragon_exploding',
                'beam': 'textures/entity/endercrystal/endercrystal_beam'}
    if ura:
        textures['ura'] = f'textures/entity/tengai/d_{short}_ura'
    rcs = [{'controller.render.ender_dragon_death_pre_pass': 'query.death_ticks > 1.0'},
           {'controller.render.ender_dragon_death_main_pass': 'query.death_ticks > 1.0'}]
    if ura:
        rcs.append({f'controller.render.tengai.d_{short}': 'query.death_ticks <= 1.0 && query.variant == 0'})
        rcs.append({f'controller.render.tengai.d_{short}_ura': 'query.death_ticks <= 1.0 && query.variant != 0'})
    else:
        rcs.append({f'controller.render.tengai.d_{short}': 'query.death_ticks <= 1.0'})
    d.update({
        'identifier': ident,
        'materials': copy.deepcopy(src_ce.get('materials', {})),
        'textures': textures,
        'geometry': copy.deepcopy(src_ce.get('geometry', {})),
        'render_controllers': rcs,
        'animations': copy.deepcopy(src_ce.get('animations', {})),
    })
    scripts = copy.deepcopy(src_ce.get('scripts', {}))
    if 'pre_animation' in scripts:
        scripts['pre_animation'] = [p.replace('query.wing_flap_position', 'math.mod(query.life_time * 0.9, 1.0)')
                                    for p in scripts['pre_animation']]
    if scale and scale != '1.0':
        scripts['scale'] = scale
    d['scripts'] = scripts
    if egg:
        d['spawn_egg'] = egg
    ce['format_version'] = '1.10.0'
    main = {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']}
    out = {f'controller.render.tengai.d_{short}': main}
    if ura:
        out[f'controller.render.tengai.d_{short}_ura'] = {**main, 'textures': ['Texture.ura']}
    return out


# ---------------------------------------------------------------- 素材のアイコン・予兆の印の粒
MATERIAL_LOOK = {
    'han_crest': ((150, 30, 40), (240, 200, 110), 'crest'), 'kui_fang': ((220, 210, 180), (120, 60, 50), 'fang'),
    'void_core': ((80, 30, 130), (220, 140, 255), 'orb'), 'gokuen_ember': ((200, 70, 20), (255, 210, 80), 'orb'),
    'star_fragment': ((200, 210, 255), (255, 250, 200), 'star'), 'deep_crystal': ((60, 110, 170), (150, 240, 255), 'gem'),
    'pillar_seal': ((40, 34, 44), (255, 80, 110), 'crest'), 'castle_relic': ((110, 60, 140), (240, 210, 130), 'gem'),
    'calamity_heart': ((140, 10, 30), (255, 120, 90), 'heart'),
}


def material_icon(key) -> Image.Image:
    from PIL import ImageDraw
    base, hi, shape = MATERIAL_LOOK[key]
    S = 32
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dark = tuple(int(v * 0.45) for v in base)
    if shape == 'orb':
        d.ellipse([5, 5, 26, 26], fill=dark + (255,))
        d.ellipse([7, 7, 24, 24], fill=base + (255,))
        d.ellipse([11, 9, 17, 15], fill=hi + (255,))
    elif shape == 'fang':
        d.polygon([(10, 4), (22, 4), (18, 28), (15, 28)], fill=dark + (255,))
        d.polygon([(12, 5), (20, 5), (17, 26)], fill=base + (255,))
        d.line([(13, 6), (16, 22)], fill=hi + (255,), width=1)
    elif shape == 'star':
        pts = [(16 + math.cos(math.pi / 2 + k * math.pi / 5) * (12 if k % 2 == 0 else 5), 16 - math.sin(math.pi / 2 + k * math.pi / 5) * (12 if k % 2 == 0 else 5)) for k in range(10)]
        d.polygon(pts, fill=base + (255,), outline=dark + (255,))
        d.point([(15, 12), (16, 12), (15, 13)], fill=hi + (255,))
    elif shape == 'heart':
        d.ellipse([5, 7, 17, 19], fill=base + (255,))
        d.ellipse([15, 7, 27, 19], fill=base + (255,))
        d.polygon([(6, 15), (26, 15), (16, 27)], fill=base + (255,))
        d.ellipse([9, 9, 13, 13], fill=hi + (255,))
        d.line([(16, 10), (16, 24)], fill=dark + (255,))
    elif shape == 'crest':
        d.polygon([(6, 5), (26, 5), (26, 17), (16, 28), (6, 17)], fill=dark + (255,))
        d.polygon([(8, 7), (24, 7), (24, 16), (16, 25), (8, 16)], fill=base + (255,))
        d.line([(16, 9), (16, 21)], fill=hi + (255,), width=2)
        d.line([(11, 13), (21, 13)], fill=hi + (255,), width=2)
    else:  # gem
        d.polygon([(16, 3), (26, 12), (16, 29), (6, 12)], fill=dark + (255,))
        d.polygon([(16, 5), (24, 12), (16, 26), (8, 12)], fill=base + (255,))
        d.polygon([(16, 5), (20, 12), (16, 12)], fill=hi + (255,))
    return im


MARK_PARTICLE = {
    'format_version': '1.10.0',
    'particle_effect': {
        'description': {'identifier': 'tengai:mark', 'basic_render_parameters': {'material': 'particles_blend', 'texture': 'textures/particle/particles'}},
        'components': {
            'minecraft:emitter_rate_instant': {'num_particles': 1},
            'minecraft:emitter_lifetime_once': {'active_time': 0.05},
            'minecraft:emitter_shape_point': {},
            'minecraft:particle_lifetime_expression': {'max_lifetime': 'variable.life ?? 0.25'},
            'minecraft:particle_initial_speed': 0,
            'minecraft:particle_motion_dynamic': {},
            'minecraft:particle_appearance_billboard': {
                'size': ['(variable.size ?? 0.2) * (1 - variable.particle_age / variable.particle_lifetime * 0.5)', '(variable.size ?? 0.2) * (1 - variable.particle_age / variable.particle_lifetime * 0.5)'],
                'facing_camera_mode': 'lookat_xyz',
                'uv': {'texture_width': 128, 'texture_height': 128, 'uv': [0, 0], 'uv_size': [8, 8]},
            },
            'minecraft:particle_appearance_tinting': {'color': ['variable.color.r ?? 1', 'variable.color.g ?? 0.2', 'variable.color.b ?? 0.1', 1]},
        },
    },
}


def build_items(g, lang: list, item_tex: dict) -> list:
    """倒すと落とす 9 つの素材（アイテム・アイコン・言語・天鉱への崩し方）"""
    data = creatures_data()
    keys = []
    for key, name in data['materials'].items():
        g['write'](g['BP'] / 'items' / f'{key}.json', g['item_json'](key, f'item.tengai:{key}.name', stack=64, glint=key == 'calamity_heart'))
        out = g['RP'] / 'textures' / 'items' / f'tengai_{key}.png'
        out.parent.mkdir(parents=True, exist_ok=True)
        material_icon(key).save(out)
        item_tex['texture_data'][f'tengai_{key}'] = {'textures': f'textures/items/tengai_{key}'}
        lang.append(f'item.tengai:{key}.name={name}')
        n = 16 if key == 'calamity_heart' else 4
        g['write'](g['BP'] / 'recipes' / f'{key}_to_tenkou.json', g['shapeless'](f'{key}_to_tenkou', [(f'tengai:{key}', 1)], 'tengai:tenkou', n))
        keys.append(key)
    g['write'](g['RP'] / 'particles' / 'tengai_mark.json', MARK_PARTICLE)
    return keys


def boss_ranks() -> dict:
    return {f"c_{c['id']}": c['rank'] for c in creatures_data()['creatures'] if c['rank'] in ('c', 'd')}
