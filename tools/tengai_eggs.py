"""天蓋戦争のスポーンエッグの絵（v1.5.0）。

以前は spawn_egg の base_color / overlay_color だけで、ゲームの版によっては無地・テクスチャなしに見えていた。
ここでは 1 体ずつ専用のアイコン（64×64）を描く：
  ・卵の形に、その敵の色でグラデーションと斑点を塗る
  ・真ん中に、その敵の専用テクスチャから切り出した「顔」（頭の正面）を額に入れて置く
  ・位（将・災厄）や勢力の色で縁取る
tools/tengai_gen.py の最後に呼ばれ、RP/entity の spawn_egg を texture 指定に書き換える。
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

import tengai_geometry as G

SIZE = 64


def _hex(h: str) -> tuple[int, int, int]:
    h = h.lstrip('#')
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def egg_mask(scale=4):
    S = SIZE * scale
    m = Image.new('L', (S, S), 0)
    px = m.load()
    cx, cy = S / 2, S * 0.54
    for y in range(S):
        for x in range(S):
            dy = (y - cy) / (S * 0.43)
            # 上が細い卵形
            w = S * (0.33 + 0.06 * max(-1.0, min(1.0, dy)))
            dx = (x - cx) / w
            if dx * dx + dy * dy <= 1:
                px[x, y] = 255
    return m.resize((SIZE, SIZE), Image.LANCZOS)


_MASK = None


def face_of(geo_id: str, tex: Image.Image) -> Image.Image | None:
    try:
        geo = G.geometry(geo_id)
    except Exception:  # noqa: BLE001 形のわからない体
        return None
    faces = [f for f in G.body_faces(geo) if not f['overlay']]
    fc = G.face_cube(faces, prefer=('head', 'body'))
    rect = None
    if fc:
        bone, ci = fc
        rect = next((f['rect'] for f in faces if f['bone'] == bone and f['cube'] == ci and f['face'] == 'north'), None)
    if not rect:
        north = [f for f in faces if f['face'] == 'north']
        if not north:
            return None
        rect = max(north, key=lambda f: f['rect'][2] * f['rect'][3])['rect']
    sx, sy = tex.width / geo['tw'], tex.height / geo['th']
    x, y, w, h = rect
    crop = tex.crop((int(x * sx), int(y * sy), int((x + w) * sx), int((y + h) * sy)))
    if crop.getbbox() is None:
        return None
    return crop


def palette_of(tex: Image.Image) -> tuple[str, str] | None:
    """その敵のテクスチャから、卵の地の色（平均）と斑点の色（いちばん鮮やかな色）を取る。"""
    small = tex.convert('RGBA').resize((48, 48), Image.NEAREST)
    px = [p for p in small.getdata() if p[3] > 200]
    if len(px) < 20:
        return None
    avg = tuple(sum(p[i] for p in px) // len(px) for i in range(3))
    def sat(p):
        mx, mn = max(p[:3]), min(p[:3])
        return (mx - mn) * (0.4 + mx / 255)
    accent = max(px, key=sat)[:3]
    if sat(accent) < 40:
        accent = _mix(avg, (255, 255, 255), 0.45)
    return '#%02x%02x%02x' % avg, '#%02x%02x%02x' % accent


def paint_egg(seed: str, base: str, spot: str, face: Image.Image | None, rank: str = '') -> Image.Image:
    global _MASK
    if _MASK is None:
        _MASK = egg_mask()
    rnd = random.Random(seed)
    b, s = _hex(base), _hex(spot)
    if sum(b) < 60:  # 黒すぎると見えない
        b = _mix(b, s, 0.25)
    body = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    px = body.load()
    for y in range(SIZE):
        for x in range(SIZE):
            # 左上から光が当たる
            lt = 1 - (0.55 * (x / SIZE) + 0.45 * (y / SIZE))
            c = _mix(_mix(b, (0, 0, 0), 0.45), _mix(b, (255, 255, 255), 0.25), lt)
            px[x, y] = c + (255,)
    d = ImageDraw.Draw(body)
    for _ in range(14):
        r = rnd.uniform(2.0, 5.5)
        cx, cy = rnd.uniform(10, 54), rnd.uniform(8, 60)
        d.ellipse([cx - r, cy - r * 0.8, cx + r, cy + r * 0.8], fill=_mix(s, (0, 0, 0), rnd.uniform(0, 0.3)) + (255,))
    # ハイライト
    hl = Image.new('L', (SIZE, SIZE), 0)
    ImageDraw.Draw(hl).ellipse([18, 9, 28, 22], fill=120)
    hl = hl.filter(ImageFilter.GaussianBlur(2.5))
    body = Image.composite(Image.new('RGBA', (SIZE, SIZE), (255, 255, 255, 255)), body, hl)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(body, (0, 0), _MASK)
    # 縁取り
    edge = _MASK.filter(ImageFilter.MaxFilter(3))
    ring = Image.new('RGBA', (SIZE, SIZE), {'c': (255, 196, 64, 255), 'd': (255, 60, 70, 255)}.get(rank, (16, 12, 20, 255)))
    framed = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    framed.paste(ring, (0, 0), edge)
    framed.alpha_composite(out)
    if face is not None:
        fw = 26
        f = face.resize((fw, max(1, round(fw * face.height / face.width))), Image.NEAREST)
        if f.height > 30:
            f = f.resize((round(30 * f.width / f.height), 30), Image.NEAREST)
        fx, fy = (SIZE - f.width) // 2, 33 - f.height // 2
        frame = Image.new('RGBA', (f.width + 4, f.height + 4), _mix(s, (255, 255, 255), 0.35) + (255,))
        ImageDraw.Draw(frame).rectangle([1, 1, f.width + 2, f.height + 2], fill=(12, 10, 16, 255))
        framed.alpha_composite(frame, (fx - 2, fy - 2))
        bg = Image.new('RGBA', f.size, _mix(b, (0, 0, 0), 0.6) + (255,))
        bg.alpha_composite(f)
        framed.alpha_composite(bg, (fx, fy))
    return framed


def build(RP: Path, rank_of: dict | None = None) -> dict:
    """RP/entity の各敵にスポーンエッグの絵を描き、spawn_egg を書き換える。戻り値は item_texture に足す表。"""
    rank_of = rank_of or {}
    out_dir = RP / 'textures' / 'items' / 'eggs'
    out_dir.mkdir(parents=True, exist_ok=True)
    keep, table = set(), {}
    for f in sorted((RP / 'entity').glob('*.entity.json')):
        data = json.loads(f.read_text(encoding='utf-8'))
        d = data['minecraft:client_entity']['description']
        egg = d.get('spawn_egg')
        if not egg:
            continue
        short = d['identifier'].split(':', 1)[1]
        colors = egg.get('tengai_colors') or [egg.get('base_color', '#404040'), egg.get('overlay_color', '#a0a0a0')]
        texs = d.get('textures', {})
        key = 'tengai_s0' if 'tengai_s0' in texs else next((k for k, v in texs.items() if 'tengai' in v), None)
        face = None
        if key:
            p = RP / (texs[key] + '.png')
            if p.exists():
                im = Image.open(p).convert('RGBA')
                face = face_of(d.get('geometry', {}).get('default', ''), im)
                pal = palette_of(im)
                if pal:  # 敵そのものの色で塗る（体ごとの決まった色より、その敵らしくなる）
                    colors = [pal[0], pal[1]]
        name = f'tengai_egg_{short}'
        paint_egg(short, colors[0], colors[1], face, rank_of.get(short, '')).save(out_dir / f'{short}.png')
        keep.add(f'{short}.png')
        table[name] = {'textures': f'textures/items/eggs/{short}'}
        d['spawn_egg'] = {'texture': name, 'texture_index': 0}
        f.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for old in out_dir.glob('*.png'):
        if old.name not in keep:
            old.unlink()
    return table
