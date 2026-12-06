"""バニラのモデル（geometry）を読み、テクスチャのどこに体のどの面が描かれるかを求める。

天蓋戦争の図鑑の敵は、バニラの MOB の形（モデル）を借りている。専用のテクスチャを一から描くには、
モデルの立方体ごとの UV（テクスチャの上の場所）と、その面が「頭の正面」なのか「脚の側面」なのかが要る。

    faces = body_faces(geo)  # [{bone, role, cube, face, rect:(x, y, w, h), overlay, size}]

face は north（正面）/ south（背中）/ east / west / up / down。rect はモデルの UV 単位（ピクセルではない）。
"""
from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path

GEO_CACHE = Path('/tmp/tengai_geo')
TREE = 'repos/Mojang/bedrock-samples/git/trees/main?recursive=1'
RAW = 'repos/Mojang/bedrock-samples/contents/{path}'


def _load(path: Path) -> dict:
    text = path.read_text(encoding='utf-8')
    text = re.sub(r'(?<![:"])//[^\n]*', '', text)
    text = re.sub(r',(\s*[}\]])', r'\1', text)
    return json.loads(text)


def fetch_all() -> None:
    """bedrock-samples の resource_pack/models/entity/*.json を全部手元に置く（一度だけ）。"""
    GEO_CACHE.mkdir(parents=True, exist_ok=True)
    if len(list(GEO_CACHE.glob('*.json'))) >= 150:
        return
    tree = subprocess.run(['gh', 'api', TREE, '--jq', '.tree[].path'], check=True, capture_output=True, text=True).stdout
    for p in tree.splitlines():
        if not re.match(r'resource_pack/models/entity/[^/]+\.json$', p):
            continue
        local = GEO_CACHE / Path(p).name
        if local.exists() and local.stat().st_size:
            continue
        raw = subprocess.run(['gh', 'api', RAW.format(path=p), '-H', 'Accept: application/vnd.github.raw'],
                             check=True, capture_output=True, text=True).stdout
        local.write_text(raw, encoding='utf-8')


_INDEX: dict | None = None


def index() -> dict:
    global _INDEX
    if _INDEX is not None:
        return _INDEX
    fetch_all()
    idx = {}
    for f in sorted(GEO_CACHE.glob('*.json')):
        try:
            d = _load(f)
        except Exception:  # noqa: BLE001 壊れたファイルは使わない
            continue
        for g in d.get('minecraft:geometry', []):
            desc = g.get('description', {})
            idx[desc.get('identifier')] = {'tw': desc.get('texture_width', 64), 'th': desc.get('texture_height', 64),
                                           'bones': g.get('bones', []), 'parent': None}
        for k, v in d.items():
            if not k.startswith('geometry.'):
                continue
            name, _, parent = k.partition(':')
            idx[name] = {'tw': v.get('texturewidth'), 'th': v.get('textureheight'), 'bones': v.get('bones', []),
                         'parent': parent or None}
    _INDEX = idx
    return idx


def geometry(identifier: str) -> dict:
    """継承（geometry.a:geometry.b）をたどって、骨とテクスチャの大きさをまとめる。"""
    idx = index()
    if identifier not in idx:
        raise KeyError(identifier)
    g = idx[identifier]
    if g['parent']:
        base = geometry(g['parent'])
        bones = {b['name']: b for b in base['bones']}
        for b in g['bones']:
            bones[b['name']] = {**bones.get(b['name'], {}), **b}
        return {'tw': g['tw'] or base['tw'], 'th': g['th'] or base['th'], 'bones': list(bones.values())}
    return {'tw': g['tw'] or 64, 'th': g['th'] or 64, 'bones': g['bones']}


OVERLAY_BONES = re.compile(r'^(hat\d*|headwear|jacket|sleeve|pants|.*_?layer|helmet|brim)$', re.I)


def role_of(name: str) -> str:
    n = name.lower()
    if re.search(r'head|skull|face|cube$|^eye', n) and 'item' not in n:
        return 'head'
    if re.search(r'arm|hand|claw', n):
        return 'arm'
    if re.search(r'leg|foot|feet', n):
        return 'leg'
    if re.search(r'wing', n):
        return 'wing'
    if re.search(r'tail|tentacle|stinger|tendril', n):
        return 'tail'
    if re.search(r'ear|horn|nose|jaw|mouth|snout|tusk|beak|spike|rod|eye', n):
        return 'feature'
    if re.search(r'body|torso|chest|waist|rib|piece|upper|shell|neck|robe|skirt|mane', n):
        return 'body'
    return 'body'


def _box_rects(u, v, w, h, d, mirror=False):
    w, h, d = (max(0, math.floor(x + 1e-6)) if x >= 1 else (1 if x > 0 else 0) for x in (w, h, d))
    east, west = (u, v + d, d, h), (u + d + w, v + d, d, h)
    if mirror:
        east, west = west, east
    return {
        'up': (u + d, v, w, d), 'down': (u + d + w, v, w, d),
        'east': east, 'north': (u + d, v + d, w, h), 'west': west, 'south': (u + 2 * d + w, v + d, w, h),
    }


def body_faces(geo: dict) -> list[dict]:
    out = []
    for b in geo['bones']:
        if b.get('neverRender'):
            continue
        name = b.get('name', '')
        role = role_of(name)
        for ci, c in enumerate(b.get('cubes', []) or []):
            size = c.get('size', [0, 0, 0])
            if not any(size):
                continue
            overlay = bool(OVERLAY_BONES.match(name)) or (c.get('inflate', 0) or 0) >= 0.3
            uv = c.get('uv', [0, 0])
            if isinstance(uv, dict):
                rects = {}
                for f, spec in uv.items():
                    us = spec.get('uv_size', [0, 0])
                    x, y = spec.get('uv', [0, 0])
                    rects[f] = (min(x, x + us[0]), min(y, y + us[1]), abs(us[0]), abs(us[1]))
            else:
                rects = _box_rects(uv[0], uv[1], size[0], size[1], size[2], bool(c.get('mirror', b.get('mirror'))))
            for f, r in rects.items():
                if r[2] <= 0 or r[3] <= 0:
                    continue
                out.append({'bone': name, 'role': role, 'cube': ci, 'face': f, 'rect': r, 'overlay': overlay,
                            'size': size, 'volume': size[0] * size[1] * size[2]})
    return out


def face_cube(faces: list[dict], prefer=('head',)) -> tuple[str, int] | None:
    """顔を描く立方体（頭の骨のいちばん大きい立方体）。"""
    for role in prefer:
        cands = [f for f in faces if f['role'] == role and f['face'] == 'north' and not f['overlay']]
        if cands:
            best = max(cands, key=lambda f: f['volume'])
            return best['bone'], best['cube']
    return None


def preview(geo: dict, tex, scale: int = 6):
    """正面から見た大まかな姿（骨の回転は無視）。テクスチャの確認用。"""
    from PIL import Image
    F = tex.width // geo['tw']
    items = []
    for b in geo['bones']:
        if b.get('neverRender'):
            continue
        for ci, c in enumerate(b.get('cubes', []) or []):
            size, org = c.get('size', [0, 0, 0]), c.get('origin', [0, 0, 0])
            if not size[0] or not size[1]:
                continue
            uv = c.get('uv', [0, 0])
            if isinstance(uv, dict):
                spec = uv.get('north')
                if not spec:
                    continue
                x, y = spec['uv']
                us = spec.get('uv_size', [size[0], size[1]])
                r = (min(x, x + us[0]), min(y, y + us[1]), abs(us[0]), abs(us[1]))
            else:
                r = _box_rects(uv[0], uv[1], size[0], size[1], size[2])['north']
            items.append((org[2], org, size, r, c.get('inflate', 0) or 0))
    if not items:
        return None
    minx = min(o[0] for _, o, s, _, _ in items); maxx = max(o[0] + s[0] for _, o, s, _, _ in items)
    miny = min(o[1] for _, o, s, _, _ in items); maxy = max(o[1] + s[1] for _, o, s, _, _ in items)
    W, H = int((maxx - minx + 2) * scale), int((maxy - miny + 2) * scale)
    out = Image.new('RGBA', (W, H), (40, 44, 52, 255))
    for z, org, size, r, inf in sorted(items, key=lambda t: (-t[0], t[4])):
        x, y, w, h = r
        if w <= 0 or h <= 0:
            continue
        crop = tex.crop((int(x * F), int(y * F), int((x + w) * F), int((y + h) * F)))
        sw, sh = max(1, int((size[0] + 2 * inf) * scale)), max(1, int((size[1] + 2 * inf) * scale))
        crop = crop.resize((sw, sh), Image.NEAREST)
        px = int((maxx - (org[0] + size[0]) - inf + 1) * scale)
        py = int((maxy - (org[1] + size[1]) - inf + 1) * scale)
        out.alpha_composite(crop, (max(0, px), max(0, py)))
    return out
