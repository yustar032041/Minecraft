"""天喰い（v1.5.0）の災害級の姿。

バニラの体を大きくしただけで「ださい」と言われたので、体の形に部位を足す：
  地鳴りの大亀：甲羅の上の火山（火口が光る）と岩の尖塔
  崩天竜　　　：後ろへ伸びる角・背びれ・翼の前縁の棘
  灰の巨人　　：灰の冠・両肩の噴煙の煙突・岩の拳
  渦の王　　　：背の大きなひれ（水晶）と横びれ
  虚　　　　　：背負った虚の輪・肩の欠片・長い爪
部位は元の体の骨の子にするので、元の動き（歩き・羽ばたき）にそのままついていく。
テクスチャは下に同じ高さを足し、そこへ部位の絵（岩・黒曜・灰・水晶・虚）を描く。
tools/tengai_gen.py が、天喰いの client entity を書く前に apply() を呼ぶ。
"""
from __future__ import annotations

import copy
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

import tengai_geometry as G

# (骨の名前, 親, pivot, rotation, [(origin, size, 光る面)])  ※座標は Blockbench の画素
def _ring(cx, cy, z, r, n, size):
    out = []
    for i in range(n):
        a = i / n * math.pi * 2
        out.append(([round(cx + math.cos(a) * r - size / 2, 2), round(cy + math.sin(a) * r - size / 2, 2), z], [size, size, 1], i % 3 == 0))
    return out


PARTS = {
    # 大亀：body は bind_pose_rotation [90,0,0]。body の中では z が上（-14 が甲羅の上面）
    'kame': [
        ('volcano', 'body', [0, 0, -14], None, [([-4, -4, -15], [8, 8, 4], False), ([-3, -3, -11], [6, 6, 3], False),
                                               ([-2, -2, -8], [4, 4, 2], True)]),
        ('spires', 'body', [0, 0, -14], None, [([-8, -7, -15], [2, 2, 8], True), ([6, -6, -15], [2, 2, 6], False),
                                              ([-7, 5, -15], [2, 2, 6], False), ([6, 6, -15], [2, 2, 9], True),
                                              ([-1, 7, -15], [2, 2, 5], False), ([-1, -9, -15], [2, 2, 7], True),
                                              ([-9, -1, -15], [1, 2, 4], False), ([8, 0, -15], [1, 2, 5], False)]),
    ],
    'houten': [
        ('horn_l', 'head', [-2.5, 25, -9], [28, 0, -12], [([-3, 24.5, -9], [1, 1, 8], True)]),
        ('horn_r', 'head', [1.5, 25, -9], [28, 0, 12], [([1, 24.5, -9], [1, 1, 8], True)]),
        ('ridge', 'body', [0, 26, -4], None, [([-1, 26, -7], [1, 3, 2], True), ([-1, 26, -4], [1, 4, 2], True), ([-1, 26, -1], [1, 3, 2], True)]),
        ('wing_edge_l', 'wing0', [2, 26, -8], None, [([2, 25, -9], [6, 1, 1], True), ([4, 24, -10], [1, 2, 1], False), ([7, 24, -10], [1, 2, 1], False)]),
        ('wing_edge_r', 'wing1', [-3, 26, -8], None, [([-9, 25, -9], [6, 1, 1], True), ([-5, 24, -10], [1, 2, 1], False), ([-8, 24, -10], [1, 2, 1], False)]),
    ],
    'hai': [
        ('crown', 'head', [0, 43, -3], None, [([-4, 43, -7], [1, 4, 1], True), ([-1, 43, -8], [2, 6, 1], True), ([3, 43, -7], [1, 4, 1], True),
                                             ([-4, 43, -1], [1, 3, 1], False), ([3, 43, -1], [1, 3, 1], False)]),
        ('chimney_l', 'body', [-6, 33, -1], [0, 0, 8], [([-8, 33, -3], [4, 6, 4], False), ([-7, 39, -2], [2, 3, 2], True)]),
        ('chimney_r', 'body', [6, 33, -1], [0, 0, -8], [([4, 33, -3], [4, 6, 4], False), ([5, 39, -2], [2, 3, 2], True)]),
        ('fist_l', 'arm0', [-11, 3, 0], None, [([-14, -2, -4], [6, 6, 8], False), ([-14, 1, -5], [6, 2, 1], True)]),
        ('fist_r', 'arm1', [11, 3, 0], None, [([8, -2, -4], [6, 6, 8], False), ([8, 1, -5], [6, 2, 1], True)]),
    ],
    'uzu': [
        ('crest', 'head', [0, 14, 0], None, [([-0.5, 14, -6], [1, 7, 4], True), ([-0.5, 14, -1], [1, 10, 5], True), ([-0.5, 14, 5], [1, 6, 3], False)]),
        ('fin_l', 'head', [-8, 8, 0], [0, 0, 25], [([-12, 6, -3], [4, 1, 7], True)]),
        ('fin_r', 'head', [8, 8, 0], [0, 0, -25], [([8, 6, -3], [4, 1, 7], True)]),
    ],
    'uro': [
        ('halo', 'body', [0, 43, 3], None, _ring(0, 43, 3, 7, 12, 2)),
        ('shards', 'body', [0, 38, 0], None, [([-7, 37, -1], [2, 5, 2], True), ([5, 37, -1], [2, 5, 2], True), ([-1, 40, 2], [2, 3, 1], False)]),
        ('claws_r', 'rightArm', [-3, 8, 0], None, [([-4.5, 1, -1.5], [1, 7, 1], True), ([-3, 1, -1.5], [1, 6, 1], False), ([-4.5, 1, 0.5], [1, 6, 1], False)]),
        ('claws_l', 'leftArm', [5, 8, 0], None, [([4.5, 1, -1.5], [1, 7, 1], True), ([3, 1, -1.5], [1, 6, 1], False), ([4.5, 1, 0.5], [1, 6, 1], False)]),
    ],
}

# 部位の材質：(暗い地, 明るい地, ひび・縁の色, 光る色)
MATERIAL = {
    'kame': ((52, 40, 32), (110, 92, 70), (255, 110, 30), (255, 210, 80)),
    'houten': ((20, 10, 12), (70, 30, 26), (255, 90, 20), (255, 200, 90)),
    'hai': ((58, 58, 62), (130, 128, 124), (255, 120, 40), (255, 190, 90)),
    'uzu': ((14, 70, 96), (70, 190, 210), (200, 255, 255), (150, 255, 250)),
    'uro': ((16, 6, 28), (80, 30, 120), (230, 120, 255), (255, 230, 255)),
}


def _pack(parts, tw, v0):
    """箱の UV を下の領域に並べる。戻り値：[(bone_index, cube_index, u, v)]"""
    u, v, row = 0, v0, 0
    out = []
    for bi, (_n, _p, _pv, _r, cubes) in enumerate(parts):
        for ci, (_o, s, _g) in enumerate(cubes):
            w, h, d = (max(1, math.ceil(x)) for x in s)
            fw, fh = 2 * d + 2 * w, d + h
            if u + fw > tw:
                u, v, row = 0, v + row, 0
            out.append((bi, ci, u, v))
            u += fw
            row = max(row, fh)
    return out


def _paint(im: Image.Image, F: int, key: str, parts, uvs):
    dark, light, crack, glow = MATERIAL[key]
    rnd = random.Random(key)
    d = ImageDraw.Draw(im)
    for bi, ci, u, v in uvs:
        o, s, glowing = parts[bi][4][ci]
        w, h, dd = (max(1, math.ceil(x)) for x in s)
        rects = G._box_rects(u, v, w, h, dd)
        for face, (x, y, rw, rh) in rects.items():
            if rw <= 0 or rh <= 0:
                continue
            X0, Y0, X1, Y1 = x * F, y * F, (x + rw) * F, (y + rh) * F
            for py in range(Y0, Y1):
                t = (py - Y0) / max(1, Y1 - Y0)  # 上ほど明るい
                for px in range(X0, X1):
                    n = rnd.random() * 0.35
                    k = max(0.0, min(1.0, 0.75 - t * 0.6 + n))
                    c = tuple(int(dark[i] + (light[i] - dark[i]) * k) for i in range(3))
                    im.putpixel((px, py), c + (255,))
            # ひび（光る筋）
            for _ in range(max(1, (rw * rh) // 6)):
                cx, cy = rnd.uniform(X0, X1 - 1), rnd.uniform(Y0, Y1 - 1)
                pts = [(cx, cy)]
                for _s in range(3):
                    cx += rnd.uniform(-F, F)
                    cy += rnd.uniform(0, F * 1.5)
                    pts.append((max(X0, min(X1 - 1, cx)), max(Y0, min(Y1 - 1, cy))))
                d.line(pts, fill=crack + (255,), width=max(1, F // 3))
            # 縁取り
            d.rectangle([X0, Y0, X1 - 1, Y1 - 1], outline=tuple(int(c * 0.6) for c in dark) + (255,))
            if glowing and face in ('up', 'north', 'south'):
                gy1 = Y0 + max(F, (Y1 - Y0) // (1 if face == 'up' else 3))
                for py in range(Y0, min(Y1, gy1)):
                    for px in range(X0, X1):
                        a = 0.55 + 0.45 * rnd.random()
                        base = im.getpixel((px, py))
                        im.putpixel((px, py), tuple(int(base[i] * (1 - a) + glow[i] * a) for i in range(3)) + (255,))


def apply(g: dict, ce: dict, key: str) -> None:
    RP: Path = g['RP']
    d = ce['minecraft:client_entity']['description']
    src_id = d['geometry']['default']
    geo = G.geometry(src_id)
    tw, th = geo['tw'], geo['th']
    parts = PARTS[key]
    bones = copy.deepcopy(geo['bones'])
    names = {b['name'] for b in bones}
    uvs = _pack(parts, tw, th)
    new_bones = []
    for bi, (name, parent, pivot, rot, cubes) in enumerate(parts):
        assert parent in names, (key, parent)
        b = {'name': f'tengai_{name}', 'parent': parent, 'pivot': pivot, 'cubes': []}
        if rot:
            b['rotation'] = rot
        for ci, (o, s, _glow) in enumerate(cubes):
            u, v = next((uu, vv) for (bb, cc, uu, vv) in uvs if bb == bi and cc == ci)
            b['cubes'].append({'origin': o, 'size': [max(1, math.ceil(x)) for x in s], 'uv': [u, v]})
        new_bones.append(b)
    ident = f'geometry.tengai.giant_{key}'
    out = {'format_version': '1.12.0', 'minecraft:geometry': [{
        'description': {'identifier': ident, 'texture_width': tw, 'texture_height': th * 2,
                        'visible_bounds_width': 16, 'visible_bounds_height': 16, 'visible_bounds_offset': [0, 6, 0]},
        'bones': bones + new_bones}]}
    path = RP / 'models' / 'entity' / f'tengai_giant_{key}.geo.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    d['geometry']['default'] = ident
    for tk in ('default', 'elder'):
        tp = d.get('textures', {}).get(tk)
        if not tp or 'tengai' not in tp:
            continue
        p = RP / f'{tp}.png'
        im = Image.open(p).convert('RGBA')
        F = im.width // tw
        H0 = th * F
        top = im.crop((0, 0, im.width, H0))
        big = Image.new('RGBA', (im.width, H0 * 2), (0, 0, 0, 0))
        big.paste(top, (0, 0))
        _paint(big, F, key, parts, uvs)
        big.save(p)
