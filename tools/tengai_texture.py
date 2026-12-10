"""天蓋戦争の高解像度テクスチャ（MOB の皮）を作る。

バニラのテクスチャを下敷きにして、UV の配置はそのまま（体の形に合ったまま）で、
  1. 輪郭をなめらかにしながら 2 倍に拡大（EPX / Scale2x）
  2. 明るさを「皮」ごとの色の階調（ramp）に置き換える（元の色も少し残す）
  3. 皮ごとの模様（ひび・灰・脈・溶岩・霜・星・紋様・かび）を高解像度で描き込む
  4. 輪郭の陰影と、明るい部分（目など）の発光色
  5. 細かい粒子感
をのせる。乱数は種で固定するので、何度作っても同じ絵になる。
"""
from __future__ import annotations

import random

import numpy as np
from PIL import Image


def hex_rgb(h: str) -> np.ndarray:
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def epx(a: np.ndarray) -> np.ndarray:
    """Scale2x：ドット絵の輪郭を保ったまま 2 倍にする。"""
    h, w = a.shape[:2]
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    P = p[1:-1, 1:-1]
    A = p[:-2, 1:-1]   # 上
    B = p[1:-1, 2:]    # 右
    C = p[1:-1, :-2]   # 左
    D = p[2:, 1:-1]    # 下
    eq = lambda x, y: np.all(x == y, axis=2)
    out = np.zeros((h * 2, w * 2, a.shape[2]), dtype=a.dtype)
    c_ab = eq(C, A) & ~eq(C, D) & ~eq(A, B)
    a_bd = eq(A, B) & ~eq(A, C) & ~eq(B, D)
    d_cd = eq(D, C) & ~eq(D, B) & ~eq(C, A)
    b_bd = eq(B, D) & ~eq(B, A) & ~eq(D, C)
    out[0::2, 0::2] = np.where(c_ab[..., None], A, P)
    out[0::2, 1::2] = np.where(a_bd[..., None], B, P)
    out[1::2, 0::2] = np.where(d_cd[..., None], C, P)
    out[1::2, 1::2] = np.where(b_bd[..., None], D, P)
    return out


def ramp_map(lum: np.ndarray, stops: list[str]) -> np.ndarray:
    cols = np.stack([hex_rgb(s) for s in stops])
    x = np.clip(lum, 0, 1) * (len(stops) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(stops) - 2)
    t = (x - i)[..., None]
    return cols[i] * (1 - t) + cols[i + 1] * t


def _walk(rnd, h, w, length, step=1.0):
    x, y = rnd.uniform(0, w), rnd.uniform(0, h)
    ang = rnd.uniform(0, 6.283)
    pts = []
    for _ in range(length):
        ang += rnd.uniform(-0.6, 0.6)
        x += np.cos(ang) * step
        y += np.sin(ang) * step
        pts.append((int(y) % h, int(x) % w))
    return pts


def pattern(kind: str, h: int, w: int, seed: int):
    """模様。戻り値：(暗くする量 0..1, 光らせる量 0..1, 明るくする量 0..1)"""
    rnd = random.Random(seed)
    dark = np.zeros((h, w), np.float32)
    glow = np.zeros((h, w), np.float32)
    light = np.zeros((h, w), np.float32)
    area = h * w
    if kind in ('cracks', 'magma', 'veins'):
        n = max(3, area // (900 if kind != 'veins' else 1100))
        for _ in range(n):
            pts = _walk(rnd, h, w, rnd.randint(10, 34))
            for j, (y, x) in enumerate(pts):
                dark[y, x] = max(dark[y, x], 0.55)
                for dy, dx in ((0, 1), (1, 0)):
                    dark[(y + dy) % h, (x + dx) % w] = max(dark[(y + dy) % h, (x + dx) % w], 0.3)
                if kind != 'cracks' or j % 3 == 0:
                    glow[y, x] = max(glow[y, x], 0.85 if kind == 'magma' else 0.6)
                if kind == 'veins' and rnd.random() < 0.08:  # 枝分かれ
                    for (yy, xx) in _walk(random.Random(rnd.random()), h, w, 6):
                        glow[(y + yy) % h if False else yy, xx] = max(glow[yy, xx], 0.35)
    if kind in ('ash', 'mold'):
        for _ in range(area // 60):
            y, x = rnd.randrange(h), rnd.randrange(w)
            (light if rnd.random() < 0.5 else dark)[y, x] = rnd.uniform(0.15, 0.4)
        for _ in range(max(2, area // 2500)):
            cy, cx, r = rnd.randrange(h), rnd.randrange(w), rnd.randint(3, 8)
            yy, xx = np.ogrid[:h, :w]
            m = ((yy - cy) ** 2 + (xx - cx) ** 2) < r * r
            if kind == 'mold':
                glow[m] = np.maximum(glow[m], 0.25)
            else:
                dark[m] = np.maximum(dark[m], 0.18)
    if kind == 'frost':
        for _ in range(area // 120):
            y, x = rnd.randrange(h), rnd.randrange(w)
            light[y, x] = 0.7
            if rnd.random() < 0.3:
                for d in (-1, 1):
                    light[y, (x + d) % w] = max(light[y, (x + d) % w], 0.35)
                    light[(y + d) % h, x] = max(light[(y + d) % h, x], 0.35)
        for _ in range(max(2, area // 1500)):
            y, x = rnd.randrange(h), rnd.randrange(w)
            for k in range(rnd.randint(4, 10)):
                light[(y + k) % h, (x + k) % w] = max(light[(y + k) % h, (x + k) % w], 0.4)
    if kind == 'stars':
        for _ in range(area // 90):
            y, x = rnd.randrange(h), rnd.randrange(w)
            glow[y, x] = rnd.uniform(0.5, 1.0)
        for _ in range(max(2, area // 3000)):
            cy, cx, r = rnd.randrange(h), rnd.randrange(w), rnd.randint(4, 10)
            yy, xx = np.ogrid[:h, :w]
            d = np.sqrt((yy - cy) ** 2 + (xx - cx) ** 2)
            glow = np.maximum(glow, np.clip(1 - d / r, 0, 1) * 0.25)
    if kind == 'runes':
        glyphs = [[(0, 0), (1, 0), (2, 0), (1, 1), (1, 2)], [(0, 0), (0, 1), (0, 2), (1, 2), (2, 2)],
                  [(0, 1), (1, 0), (1, 1), (1, 2), (2, 1)], [(0, 0), (1, 1), (2, 2), (2, 0), (0, 2)],
                  [(0, 0), (0, 1), (1, 1), (2, 1), (2, 2)]]
        for _ in range(max(2, area // 700)):
            g = rnd.choice(glyphs)
            y, x = rnd.randrange(h - 3), rnd.randrange(w - 3)
            for dy, dx in g:
                glow[y + dy, x + dx] = 0.7
        for _ in range(area // 200):
            y, x = rnd.randrange(h), rnd.randrange(w)
            dark[y, x] = max(dark[y, x], 0.2)
    return dark, glow, light


def hd_skin(src: Image.Image, skin: dict, seed: int, factor: int = 2, keep: float = 0.2) -> Image.Image:
    """src（RGBA）を、skin（bestiary.js の SKINS の 1 つ）で高解像度に描き直す。"""
    a = np.asarray(src.convert('RGBA')).astype(np.uint8)
    up = a
    for _ in range(max(0, factor.bit_length() - 1)):
        up = epx(up)
    rgb = up[..., :3].astype(np.float32)
    alpha = up[..., 3]
    opaque = alpha > 8
    if src.format == 'TGA' or src.info.get('tga'):
        # TGA のバニラのテクスチャは、使っていない部分が真っ白で埋まっている
        opaque &= ~np.all(up[..., :3] >= 254, axis=2)
    h, w = alpha.shape
    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255
    if opaque.any():
        lo, hi = np.percentile(lum[opaque], [3, 97])
        # 暗い一色に近いテクスチャ（エンダーマンなど）は、引き伸ばしすぎない
        span = max(0.35, hi - lo)
        mid = float(np.mean(lum[opaque]))
        lo = min(lo, mid - span * 0.5) if hi - lo < 0.35 else lo
        lum_n = np.clip((lum - lo) / span, 0, 1)
        bright_cut = np.percentile(lum[opaque], 98.5)
    else:
        lum_n, bright_cut = lum, 1.1
    # 1) 色の階調に置き換え、元の色を少し残す
    base = ramp_map(lum_n ** 0.95, skin['ramp'])
    out = base * (1 - keep) + rgb * keep
    # 2) 輪郭の陰影（明るさの差が大きいところを暗く、上側を少し明るく）
    gy = np.zeros_like(lum_n); gx = np.zeros_like(lum_n)
    gy[1:-1] = lum_n[2:] - lum_n[:-2]
    gx[:, 1:-1] = lum_n[:, 2:] - lum_n[:, :-2]
    edge = np.clip(np.sqrt(gx ** 2 + gy ** 2) * 1.6, 0, 1)
    out *= (1 - 0.28 * edge)[..., None]
    out += (np.clip(-gy, 0, 1) * 30)[..., None]
    # 3) 模様
    dark, glow, light = pattern(skin['pattern'], h, w, seed)
    gcol = hex_rgb(skin['glow'])
    out *= (1 - dark)[..., None]
    out += light[..., None] * (255 - out) * 0.6
    out = out * (1 - glow[..., None]) + gcol * glow[..., None]
    # 4) 元の絵でいちばん明るい部分（目など）を発光色に
    # （まわりより目立って明るい小さな部分だけ。広い明るい面は目ではない）
    from PIL import ImageFilter
    local = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3 * factor))).astype(np.float32) / 255
    eye = (lum >= bright_cut) & opaque & (lum - local > 0.12)
    if eye.mean() < 0.02:
        out[eye] = out[eye] * 0.25 + gcol * 0.75 + 30
    # 5) 粒子感
    rng = np.random.default_rng(seed)
    out += rng.normal(0, 4.5, out.shape[:2])[..., None]
    res = np.dstack([np.clip(out, 0, 255).astype(np.uint8), alpha])
    res[~opaque] = up[~opaque]  # 透明な部分は元のまま（切り抜きを壊さない）
    return Image.fromarray(res, 'RGBA')


def sigil_icon(base: Image.Image, part: Image.Image, color: str, size: int = 128) -> Image.Image:
    """印のアイコン：銀の輪（土台）の中央の窓に、色の光る円盤と部位の絵をはめ込む。"""
    from PIL import ImageDraw, ImageFilter
    base = base.convert('RGBA').resize((size, size), Image.LANCZOS)
    c = hex_rgb(color)
    disc = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(disc)
    r = int(size * 0.235)
    cx, cy = size // 2, int(size * 0.405)
    for i in range(r, 0, -1):  # 縁は暗く、中心ほど明るい
        t = i / r
        col = tuple(int(min(255, c[k] * (0.25 + 0.75 * (1 - t) ** 0.6) + 200 * (1 - t) ** 4)) for k in range(3)) + (255,)
        d.ellipse([cx - i, cy - i, cx + i, cy + i], fill=col)
    out = base.copy()
    halo = disc.filter(ImageFilter.GaussianBlur(2))
    out.alpha_composite(halo)
    out.alpha_composite(disc)
    p = part.convert('RGBA').resize((int(r * 1.5), int(r * 1.5)), Image.LANCZOS)
    shadow = Image.new('RGBA', p.size, (0, 0, 0, 0))
    shadow.putalpha(p.getchannel('A').point(lambda v: v * 0.6))
    out.alpha_composite(shadow, (cx - p.size[0] // 2 + 2, cy - p.size[1] // 2 + 2))
    out.alpha_composite(p, (cx - p.size[0] // 2, cy - p.size[1] // 2))
    arr = np.asarray(out).copy()
    arr[..., 3] = np.where(arr[..., 3] > 100, 255, 0)
    return Image.fromarray(arr, 'RGBA')
