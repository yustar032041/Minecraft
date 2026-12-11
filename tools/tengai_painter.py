"""天蓋戦争の図鑑の敵の「専用テクスチャ」を、モデルの面ごとに一から描く。

バニラのテクスチャは使わない（色を変えるだけでは同じ見た目になるため）。
借りているのはモデルの形と UV の場所だけで、面ごとに次を描き込む。

  1. 素材：漆の札鎧・金属板・着物の布（青海波・麻の葉・市松・亀甲・縞・雲）・骨・毛皮・鱗・腐肉・岩・樹皮・
     氷の結晶・溶岩・虚（星の海）・甲殻・粘体・雲・炎・羽・紙（呪符）
  2. 立体感：上の面は明るく、下の面は暗く、縁に影とつやを入れる
  3. 顔：頭の正面に、種族ごとの目（光る目・虚ろな眼窩・縦長の瞳・一つ目・三つ目・百の目・面頬・狐面・般若）
     と口（牙・縫い口・歯・裂けた口）と飾り（角・呪符・隈取・傷・涙の跡）
  4. 胴の正面：家紋（種族ごとに形を変える）・帯・胸当て・あばら・心臓の光
  5. 技の印：炎・霜・稲妻・毒のしずく・黒い血管・蜘蛛の糸・星くず・切り傷・呪の文字・地割れ・影
  6. 位：将は金の縁取り、災厄は金の縁取りと光る紋様

    im = paint(geo, design, factor=4)   # PIL.Image（RGBA）
"""
from __future__ import annotations

import colorsys
import hashlib
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import tengai_geometry as G


# ---------------------------------------------------------------- 色
def hx(c: str) -> np.ndarray:
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def shade(c, k: float):
    c = np.asarray(c, np.float32)
    return np.clip(c * k, 0, 255) if k < 1 else np.clip(c + (255 - c) * (k - 1), 0, 255)


def hue_shift(c, deg: float, sat: float = 1.0, val: float = 1.0):
    r, g, b = (np.asarray(c, np.float32) / 255).tolist()
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h = (h + deg / 360) % 1
    r, g, b = colorsys.hsv_to_rgb(h, min(1, s * sat), min(1, v * val))
    return np.array([r, g, b], np.float32) * 255


def mix(a, b, t):
    return np.asarray(a, np.float32) * (1 - t) + np.asarray(b, np.float32) * t


def seed_of(*parts) -> int:
    return int(hashlib.md5('|'.join(map(str, parts)).encode()).hexdigest()[:8], 16)


# ---------------------------------------------------------------- 雑音
def value_noise(h, w, cell, rnd: random.Random):
    gh, gw = h // max(1, cell) + 2, w // max(1, cell) + 2
    grid = np.array([[rnd.random() for _ in range(gw)] for _ in range(gh)], np.float32)
    im = Image.fromarray((grid * 255).astype(np.uint8)).resize((gw * cell, gh * cell), Image.BICUBIC)
    return np.asarray(im, np.float32)[:h, :w] / 255


def fbm(h, w, rnd, base=8, octaves=3):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    cell = base
    for _ in range(octaves):
        out += value_noise(h, w, max(1, cell), rnd) * amp
        tot += amp
        amp *= 0.5
        cell = max(1, cell // 2)
    return out / tot


def voronoi(h, w, n, rnd):
    pts = np.array([[rnd.random() * h, rnd.random() * w] for _ in range(max(2, n))], np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.stack([(yy - p[0]) ** 2 + (xx - p[1]) ** 2 for p in pts])
    d.sort(axis=0)
    d1, d2 = np.sqrt(d[0]), np.sqrt(d[1])
    return d1, d2 - d1  # 中心からの距離, 境目までの距離


# ---------------------------------------------------------------- 素材
# どれも (h, w) の面を受け取り、RGB（float32, 0..255）を返す。pal は色の組。
def m_cloth(h, w, pal, rnd, F, pattern='seigaiha'):
    base = np.zeros((h, w, 3), np.float32) + pal['base']
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=2)
    base *= (0.9 + 0.2 * n)[..., None]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    weave = ((xx.astype(int) // max(1, F // 2) + yy.astype(int) // max(1, F // 2)) % 2) * 0.05
    base *= (1 - weave)[..., None]
    pat = np.zeros((h, w), np.float32)
    s = 4 * F
    if pattern == 'seigaiha':
        for row in range(-1, h // (s // 2) + 2):
            cy = row * s / 2
            off = (row % 2) * s / 2
            for col in range(-1, w // s + 2):
                cx = col * s + off
                r = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
                ring = ((r < s * 0.62) & (yy > cy - 1)) * ((np.floor(r / max(1, F * 0.9)) % 2) == 0)
                pat = np.where((r < s * 0.62) & (yy > cy - 1), ring.astype(np.float32), pat)
    elif pattern == 'asanoha':
        u, v = (xx % s) / s, (yy % s) / s
        lines = (np.abs(u - v) < 0.06) | (np.abs(u + v - 1) < 0.06) | (np.abs(u - 0.5) < 0.04) | (np.abs(v - 0.5) < 0.04)
        pat = lines.astype(np.float32)
    elif pattern == 'ichimatsu':
        pat = (((xx // s).astype(int) + (yy // s).astype(int)) % 2).astype(np.float32)
    elif pattern == 'kikko':
        hs = s * 0.6
        q = (yy // (hs * 1.5)).astype(int)
        u = (xx + (q % 2) * hs) % (hs * 2) - hs
        v = yy % (hs * 1.5) - hs * 0.75
        hexd = np.maximum(np.abs(u) * 0.866 + np.abs(v) * 0.5, np.abs(v))
        pat = (np.abs(hexd - hs * 0.62) < max(1, F * 0.5)).astype(np.float32)
    elif pattern == 'stripe':
        pat = (((xx + yy * 0.0) // (F * 2)).astype(int) % 3 == 0).astype(np.float32)
    elif pattern == 'kumo':
        k = fbm(h, w, rnd, base=s, octaves=2)
        pat = (np.abs(k - 0.5) < 0.04).astype(np.float32)
    elif pattern == 'dots':
        pat = ((((xx % s) - s / 2) ** 2 + ((yy % s) - s / 2) ** 2) < (F * 0.8) ** 2).astype(np.float32)
    elif pattern == 'uroko':
        u, v = (xx % s) / s, (yy % s) / s
        flip = ((yy // s).astype(int) % 2) == 1
        u = np.where(flip, (u + 0.5) % 1, u)
        pat = (v > np.abs(u - 0.5) * 2).astype(np.float32)
    col = pal.get('pattern', shade(pal['base'], 1.25))
    out = base * (1 - pat[..., None] * 0.55) + np.asarray(col)[None, None] * pat[..., None] * 0.55
    return out


def m_armor(h, w, pal, rnd, F, **_):
    """札（さね）を紐で綴った漆の鎧。"""
    row = max(3, 3 * F)
    out = np.zeros((h, w, 3), np.float32) + pal['base']
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = (yy % row) / row
    out *= (1.18 - 0.38 * r)[..., None]
    out[(yy % row) < max(1, F // 2)] = shade(pal['base'], 0.35)
    lace = pal.get('lace', pal['accent'])
    step = max(4, 2 * F)
    m = ((xx % step) < max(1, F // 2 + 1)) & ((yy % row) > max(1, F // 2))
    out[m] = mix(out[m], lace, 0.85)
    gloss = fbm(h, w, rnd, base=max(2, F * 3), octaves=2)
    out *= (0.92 + 0.16 * gloss)[..., None]
    return out


def m_plate(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + pal['metal']
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=3)
    out *= (0.85 + 0.25 * n)[..., None]
    yy, xx = np.mgrid[0:h, 0:w]
    ph = max(4, int(h / max(1, round(h / (F * 6)))))
    seam = (yy % ph) < max(1, F // 2)
    out[seam] = shade(pal['metal'], 0.45)
    out[(yy % ph) == max(1, F // 2)] = shade(pal['metal'], 1.4)
    rv = ((yy % ph) == ph // 2) & ((xx % (F * 4)) < max(1, F // 2 + 1))
    out[rv] = shade(pal['metal'], 1.6)
    for _ in range(max(1, (h * w) // (F * F * 40))):
        x0, y0 = rnd.randrange(w), rnd.randrange(h)
        ln = rnd.randrange(F, F * 4)
        for i in range(ln):
            x, y = x0 + i, y0 + i // 3
            if 0 <= x < w and 0 <= y < h:
                out[y, x] = shade(out[y, x], 1.3)
    return out


def m_bone(h, w, pal, rnd, F, **_):
    c = pal.get('bone', hx('#d8cfb4'))
    out = np.zeros((h, w, 3), np.float32) + c
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=3)
    out *= (0.82 + 0.3 * n)[..., None]
    d1, edge = voronoi(h, w, max(3, (h * w) // (F * F * 30)), rnd)
    crack = edge < 0.7
    out[crack & (n > 0.5)] = shade(c, 0.45)
    pores = np.array([[rnd.random() < 0.012 for _ in range(w)] for _ in range(h)])
    out[pores] = shade(c, 0.6)
    return out


def m_fur(h, w, pal, rnd, F, marking=None, **_):
    """毛皮：束になった毛の筆致（縦に流れる短い線）、背は濃く腹は淡いぼかし、種族ごとの模様。"""
    base = pal.get('fur', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + base
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # 上（背）は濃く、下（腹）は淡い
    grad = yy / max(1, h - 1)
    out = out * (0.82 + 0.3 * grad)[..., None]
    if 'light' in pal:  # 髪（色 1 つだけ）は腹のぼかしなし
        belly = pal.get('belly', mix(base, pal['light'], 0.45))
        out = mix(out, np.zeros_like(out) + belly, np.clip((grad - 0.7) * 2.2, 0, 0.7)[..., None])
    # 大きな毛並みのうねり
    n = fbm(h, w, rnd, base=max(2, F * 3), octaves=3)
    out *= (0.85 + 0.28 * n)[..., None]
    # 毛の束：縦に流れる短い筆致（明るい線と暗い線）
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    count = max(12, (h * w) // max(6, F * F * 2))
    for _ in range(count):
        x, y = rnd.randrange(w), rnd.randrange(h)
        ln = rnd.randint(max(2, F), max(3, F * 3))
        lean = rnd.uniform(-0.35, 0.35) * ln
        k = rnd.random()
        col = shade(base, 0.55 + 0.15 * rnd.random()) if k < 0.5 else shade(base, 1.2 + 0.2 * rnd.random())
        d.line([(x, y), (x + lean, y + ln)], fill=tuple(int(v) for v in np.clip(col, 0, 255)), width=1 if F < 4 else 2)
    out = np.asarray(img, np.float32)
    # 種族ごとの模様
    m = marking or 'none'
    dark, accent = pal.get('dark', shade(base, 0.4)), pal.get('accent', pal.get('light', shade(base, 1.4)))
    if m == 'stripes':
        period = max(4, F * 4)
        wave = np.sin((xx + 2.5 * np.sin(yy / max(1, F * 2))) * 2 * np.pi / period)
        mask = (wave > 0.55) & (fbm(h, w, rnd, base=max(2, F * 2), octaves=2) > 0.35)
        out[mask] = mix(out[mask], dark, 0.75)
    elif m == 'spots':
        for _ in range(max(3, (h * w) // max(1, F * F * 40))):
            cx, cy, r = rnd.randrange(w), rnd.randrange(h), rnd.uniform(F * 0.8, F * 2.2)
            mask = (xx - cx) ** 2 + (yy - cy) ** 2 < r * r
            out[mask] = mix(out[mask], dark, 0.7)
    elif m == 'saddle':
        mask = grad < 0.38 + 0.08 * np.sin(xx / max(1, F * 3))
        out[mask] = mix(out[mask], dark, 0.6)
    elif m == 'runes':
        for _ in range(max(2, (h * w) // max(1, F * F * 90))):
            cx, cy = rnd.randrange(w), rnd.randrange(h)
            s_ = max(2, F * 2)
            mask = ((np.abs(xx - cx) < 1 + F * 0.3) & (np.abs(yy - cy) < s_)) | ((np.abs(yy - cy) < 1 + F * 0.3) & (np.abs(xx - cx) < s_ * 0.6))
            out[mask] = mix(out[mask], accent, 0.85)
    elif m == 'embers':
        mask = fbm(h, w, rnd, base=max(2, F * 2), octaves=3) > 0.7
        out[mask] = mix(out[mask], pal.get('glow', accent), 0.8)
    elif m == 'frost':
        mask = (fbm(h, w, rnd, base=max(2, F * 2), octaves=2) > 0.62) & (grad < 0.6)
        out[mask] = mix(out[mask], pal.get('ice', pal['light']), 0.7)
    return out


def m_scale(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + pal['base']
    s = max(4, 3 * F)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rowi = (yy // (s * 0.6)).astype(int)
    u = (xx + (rowi % 2) * s / 2) % s - s / 2
    v = yy % (s * 0.6)
    r = np.sqrt(u ** 2 + (v * 1.2) ** 2) / s
    out *= (1.25 - 0.7 * np.clip(r, 0, 1))[..., None]
    rim = (np.abs(r - 0.5) < 0.07)
    out[rim] = shade(pal['base'], 0.4)
    return out


def m_flesh(h, w, pal, rnd, F, **_):
    c = pal.get('skin', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + c
    n = fbm(h, w, rnd, base=max(2, F * 3), octaves=3)
    out *= (0.8 + 0.35 * n)[..., None]
    rot = fbm(h, w, rnd, base=max(2, F * 4), octaves=2) > 0.66
    out[rot] = mix(out[rot], pal.get('rot', shade(c, 0.5)), 0.6)
    return out


def m_rock(h, w, pal, rnd, F, seam=False, **_):
    c = pal.get('stone', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + c
    d1, edge = voronoi(h, w, max(3, (h * w) // (F * F * 18)), rnd)
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=3)
    out *= (0.75 + 0.35 * n)[..., None]
    out *= (1.1 - 0.25 * np.clip(d1 / (F * 4), 0, 1))[..., None]
    cracks = edge < max(0.8, F * 0.3)
    out[cracks] = shade(c, 0.35)
    if seam:
        # 灰の体：割れ目の奥に残り火が光る
        hot = cracks & (fbm(h, w, rnd, base=max(2, F * 3), octaves=2) > 0.5)
        out[hot] = pal.get('glow', pal.get('accent', c))
    if pal.get('moss') is not None:
        moss = fbm(h, w, rnd, base=max(2, F * 3), octaves=2) > 0.6
        out[moss] = mix(out[moss], pal['moss'], 0.75)
    return out


def m_bark(h, w, pal, rnd, F, **_):
    c = pal.get('wood', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + c
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    wob = fbm(h, w, rnd, base=max(2, F * 4), octaves=2) * F * 3
    g = np.sin((xx + wob) / max(1, F * 0.9)) * 0.5 + 0.5
    out *= (0.7 + 0.4 * g)[..., None]
    out[(g < 0.12)] = shade(c, 0.35)
    for _ in range(max(1, (h * w) // (F * F * 90))):
        cx, cy, r = rnd.randrange(w), rnd.randrange(h), rnd.randrange(F, F * 2 + 1)
        m = (xx - cx) ** 2 + ((yy - cy) * 0.6) ** 2 < r * r
        out[m] = shade(c, 0.5)
    return out


def m_crystal(h, w, pal, rnd, F, **_):
    c = pal.get('ice', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + c
    d1, edge = voronoi(h, w, max(3, (h * w) // (F * F * 25)), rnd)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    facet = np.sin((xx * 0.7 + yy) / max(1, F * 1.5) + d1 * 0.3) * 0.5 + 0.5
    out *= (0.8 + 0.4 * facet)[..., None]
    out[edge < max(0.8, F * 0.35)] = shade(c, 1.5)
    spark = np.array([[rnd.random() < 0.006 for _ in range(w)] for _ in range(h)])
    out[spark] = 255
    return out


def m_magma(h, w, pal, rnd, F, **_):
    crust = pal.get('crust', hx('#2a1410'))
    out = np.zeros((h, w, 3), np.float32) + crust
    d1, edge = voronoi(h, w, max(3, (h * w) // (F * F * 16)), rnd)
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=3)
    out *= (0.7 + 0.5 * n)[..., None]
    glow = np.clip(1 - edge / max(1.0, F * 0.9), 0, 1)
    hot = pal.get('glow', hx('#ff8a1a'))
    out = out * (1 - glow[..., None]) + mix(hot, hx('#fff2a0'), 0.4)[None, None] * glow[..., None]
    return out


def m_void(h, w, pal, rnd, F, **_):
    c = pal.get('void', hx('#140820'))
    out = np.zeros((h, w, 3), np.float32) + c
    neb = fbm(h, w, rnd, base=max(2, F * 4), octaves=3)
    out = mix(out, pal.get('nebula', hx('#6a2aa0')), np.clip((neb - 0.45) * 1.6, 0, 0.7)[..., None])
    stars = np.array([[rnd.random() < 0.012 for _ in range(w)] for _ in range(h)])
    out[stars] = mix(hx('#ffffff'), pal.get('glow', hx('#e080ff')), 0.4)
    return out


def m_chitin(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + pal['base']
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    seg = max(3, 2 * F)
    r = (yy % seg) / seg
    out *= (0.75 + 0.5 * np.sin(r * math.pi))[..., None]
    out[(yy % seg) == 0] = shade(pal['base'], 0.3)
    gl = np.exp(-((xx - w * 0.35) ** 2) / max(1.0, (w * 0.12) ** 2))
    out = out + (gl * 50)[..., None]
    hair = np.array([[rnd.random() < 0.02 for _ in range(w)] for _ in range(h)])
    out[hair] = shade(pal['base'], 0.4)
    return out


def m_slime(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + pal['base']
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    out *= (1.2 - 0.4 * yy / max(1, h))[..., None]
    for _ in range(max(2, (h * w) // (F * F * 12))):
        cx, cy, r = rnd.randrange(w), rnd.randrange(h), rnd.uniform(0.5, 1.6) * F
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        out[d < r] = shade(pal['base'], 1.35)
        out[(d < r * 0.4) & (d < r)] = shade(pal['base'], 1.8)
    return out


def m_cloud(h, w, pal, rnd, F, **_):
    c = pal.get('cloud', pal['base'])
    out = np.zeros((h, w, 3), np.float32) + c
    n = fbm(h, w, rnd, base=max(2, F * 4), octaves=4)
    out *= (0.75 + 0.45 * n)[..., None]
    return out


def m_flame(h, w, pal, rnd, F, **_):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=3)
    t = np.clip(yy / max(1, h) + (n - 0.5) * 0.8, 0, 1)
    hot, mid, cool = hx('#fff4b0'), pal.get('glow', hx('#ff8a1a')), pal.get('base', hx('#801808'))
    out = np.where(t[..., None] < 0.5, mix(hot, mid, (t * 2)[..., None]), mix(mid, cool, ((t - 0.5) * 2)[..., None]))
    return out


def m_feather(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + pal['base']
    s = max(4, 3 * F)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    col = (xx // s).astype(int)
    v = (yy + (col % 2) * s / 2) % (s * 1.4)
    u = xx % s - s / 2
    shape = (np.abs(u) < (s / 2) * (1 - v / (s * 1.4)))
    out *= np.where(shape, 1.1, 0.7)[..., None]
    out[np.abs(u) < max(0.6, F * 0.25)] = shade(pal['base'], 1.5)
    return out


def m_paper(h, w, pal, rnd, F, **_):
    out = np.zeros((h, w, 3), np.float32) + hx('#e8dcc0')
    n = fbm(h, w, rnd, base=max(2, F * 2), octaves=2)
    out *= (0.88 + 0.16 * n)[..., None]
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    cell = max(4, 3 * F)
    for y in range(F, h - cell, cell + F):
        glyph(d, w // 2 - cell // 2, y, cell, rnd, (170, 20, 20))
    return np.asarray(img, np.float32)


MATERIALS = {
    'cloth': m_cloth, 'armor': m_armor, 'plate': m_plate, 'bone': m_bone, 'fur': m_fur, 'scale': m_scale,
    'flesh': m_flesh, 'rock': m_rock, 'bark': m_bark, 'crystal': m_crystal, 'magma': m_magma, 'void': m_void,
    'chitin': m_chitin, 'slime': m_slime, 'cloud': m_cloud, 'flame': m_flame, 'feather': m_feather, 'paper': m_paper,
}


# ---------------------------------------------------------------- 文字・紋
def glyph(d: ImageDraw.ImageDraw, x, y, s, rnd, col, width=None):
    """漢字のような線の集まり（読めない「裏の文字」）。"""
    width = width or max(1, s // 6)
    for _ in range(rnd.randint(3, 6)):
        k = rnd.random()
        if k < 0.4:
            yy = y + rnd.randint(0, s)
            d.line([(x + rnd.randint(0, s // 3), yy), (x + s - rnd.randint(0, s // 3), yy)], fill=col, width=width)
        elif k < 0.75:
            xx = x + rnd.randint(0, s)
            d.line([(xx, y + rnd.randint(0, s // 3)), (xx, y + s - rnd.randint(0, s // 4))], fill=col, width=width)
        else:
            a, b = (x + rnd.randint(0, s), y + rnd.randint(0, s // 2)), (x + rnd.randint(0, s), y + rnd.randint(s // 2, s))
            d.line([a, b], fill=col, width=width)


def crest(size: int, seed: int, col, bg=None) -> Image.Image:
    """家紋（回転対称の図形）。種族ごとに違う形になる。"""
    rnd = random.Random(seed)
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = tuple(int(v) for v in col) + (255,)
    n = rnd.choice([3, 4, 5, 6, 8])
    kind = rnd.choice(['petal', 'blade', 'ring', 'wheel', 'diamond', 'tomoe'])
    cx = cy = S / 2
    R = S * 0.46
    if bg is not None:
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=tuple(int(v) for v in bg) + (255,))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=c, width=max(2, S // 16))
    for i in range(n):
        a = i * 2 * math.pi / n + rnd.random() * 0.0
        if kind == 'petal':
            px, py = cx + math.cos(a) * R * 0.45, cy + math.sin(a) * R * 0.45
            r = R * 0.3
            d.ellipse([px - r, py - r, px + r, py + r], fill=c)
        elif kind == 'blade':
            p = [(cx, cy), (cx + math.cos(a - 0.25) * R * 0.85, cy + math.sin(a - 0.25) * R * 0.85),
                 (cx + math.cos(a) * R * 0.95, cy + math.sin(a) * R * 0.95)]
            d.polygon(p, fill=c)
        elif kind == 'ring':
            px, py = cx + math.cos(a) * R * 0.5, cy + math.sin(a) * R * 0.5
            r = R * 0.26
            d.ellipse([px - r, py - r, px + r, py + r], outline=c, width=max(2, S // 20))
        elif kind == 'wheel':
            d.line([(cx, cy), (cx + math.cos(a) * R * 0.9, cy + math.sin(a) * R * 0.9)], fill=c, width=max(2, S // 14))
        elif kind == 'diamond':
            px, py = cx + math.cos(a) * R * 0.5, cy + math.sin(a) * R * 0.5
            r = R * 0.22
            d.polygon([(px, py - r), (px + r, py), (px, py + r), (px - r, py)], fill=c)
        elif kind == 'tomoe' and i < 3:
            px, py = cx + math.cos(a) * R * 0.35, cy + math.sin(a) * R * 0.35
            r = R * 0.28
            d.ellipse([px - r, py - r, px + r, py + r], fill=c)
            d.line([(px, py), (px + math.cos(a + 1.6) * R * 0.6, py + math.sin(a + 1.6) * R * 0.6)], fill=c, width=max(2, S // 12))
    r = R * 0.14
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
    return im.resize((size, size), Image.LANCZOS)


# ---------------------------------------------------------------- 面の立体感
LIGHT = {'up': 1.18, 'north': 1.0, 'south': 0.92, 'east': 0.86, 'west': 0.9, 'down': 0.68}


def bevel(arr, F, strength=1.0):
    h, w = arr.shape[:2]
    out = arr.copy()
    e = max(1, F // 2)
    if h > 2 * e and w > 2 * e:
        out[:e, :] = shade(out[:e, :], 1 + 0.25 * strength)
        out[:, :e] = shade(out[:, :e], 1 + 0.12 * strength)
        out[-e:, :] = shade(out[-e:, :], 1 - 0.35 * strength)
        out[:, -e:] = shade(out[:, -e:], 1 - 0.25 * strength)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.minimum(np.minimum(yy, h - 1 - yy), np.minimum(xx, w - 1 - xx))
    ao = np.clip(dist / max(1.0, F * 1.5), 0, 1)
    out *= (0.82 + 0.18 * ao)[..., None]
    return out


# ---------------------------------------------------------------- 顔
def draw_face(img: Image.Image, box, design, F, rnd):
    """頭の正面（box：ピクセルの x, y, w, h）に顔を描く。"""
    x0, y0, w, h = box
    face = design.get('face', {})
    eye = face.get('eye', 'glow')
    mouth = face.get('mouth', 'none')
    extras = face.get('extras', [])
    glow = tuple(int(v) for v in design['pal']['glow'])
    dark = (12, 6, 10)
    d = ImageDraw.Draw(img)
    ey = y0 + h * face.get('eye_y', 0.48)
    ew, eh = max(F, w * 0.22), max(F, h * 0.13)
    lx, rx = x0 + w * 0.28, x0 + w * 0.72

    def glow_eye(cx, cy, ww, hh, col=glow, pupil=None):
        halo = Image.new('RGBA', img.size, (0, 0, 0, 0))
        hd = ImageDraw.Draw(halo)
        hd.ellipse([cx - ww, cy - hh * 1.6, cx + ww, cy + hh * 1.6], fill=col + (110,))
        halo = halo.filter(ImageFilter.GaussianBlur(max(1, F * 0.8)))
        img.alpha_composite(halo)
        d.rectangle([cx - ww / 2, cy - hh / 2, cx + ww / 2, cy + hh / 2], fill=col)
        d.rectangle([cx - ww / 4, cy - hh / 4, cx + ww / 4, cy + hh / 4], fill=tuple(min(255, c + 90) for c in col))
        if pupil == 'slit':
            d.rectangle([cx - max(1, F // 3), cy - hh / 2, cx + max(1, F // 3), cy + hh / 2], fill=dark)

    if eye == 'mask_fox' or eye == 'hannya' or eye == 'noh':
        mc = (240, 236, 226) if eye != 'hannya' else (236, 220, 200)
        d.rounded_rectangle([x0 + w * 0.08, y0 + h * 0.14, x0 + w * 0.92, y0 + h * 0.94], radius=max(1, F), fill=mc)
        red = (200, 30, 40)
        if eye == 'mask_fox':
            d.polygon([(x0 + w * 0.1, y0 + h * 0.18), (x0 + w * 0.25, y0 - h * 0.02), (x0 + w * 0.36, y0 + h * 0.22)], fill=mc)
            d.polygon([(x0 + w * 0.9, y0 + h * 0.18), (x0 + w * 0.75, y0 - h * 0.02), (x0 + w * 0.64, y0 + h * 0.22)], fill=mc)
            for sx in (lx, rx):
                d.line([(sx - ew * 0.6, ey - eh * 1.4), (sx + ew * 0.6, ey - eh * 0.4)] if sx < x0 + w / 2 else
                       [(sx + ew * 0.6, ey - eh * 1.4), (sx - ew * 0.6, ey - eh * 0.4)], fill=red, width=max(1, F // 2))
            for sx in (lx, rx):
                d.polygon([(sx - ew * 0.55, ey + eh * 0.3), (sx + ew * 0.55, ey - eh * 0.3), (sx + ew * 0.4, ey + eh * 0.5)], fill=dark)
                glow_eye(sx, ey, ew * 0.35, eh * 0.4)
            d.line([(x0 + w * 0.42, y0 + h * 0.78), (x0 + w * 0.5, y0 + h * 0.84), (x0 + w * 0.58, y0 + h * 0.78)], fill=red, width=max(1, F // 2))
        elif eye == 'hannya':
            d.polygon([(x0 + w * 0.12, y0 + h * 0.2), (x0 + w * 0.04, y0 - h * 0.05), (x0 + w * 0.26, y0 + h * 0.14)], fill=(220, 190, 80))
            d.polygon([(x0 + w * 0.88, y0 + h * 0.2), (x0 + w * 0.96, y0 - h * 0.05), (x0 + w * 0.74, y0 + h * 0.14)], fill=(220, 190, 80))
            for sx in (lx, rx):
                glow_eye(sx, ey, ew * 0.7, eh * 0.7, (240, 200, 40))
                inner = sx + (ew * 0.5 if sx < x0 + w / 2 else -ew * 0.5)
                d.line([(sx - ew * 0.7, ey - eh * 1.6), (inner, ey - eh * 0.6)] if sx < x0 + w / 2 else
                       [(sx + ew * 0.7, ey - eh * 1.6), (inner, ey - eh * 0.6)], fill=(60, 20, 20), width=max(1, F // 2))
            mouth = 'maw'
        else:
            for sx in (lx, rx):
                d.ellipse([sx - ew * 0.35, ey - eh * 0.35, sx + ew * 0.35, ey + eh * 0.35], fill=dark)
            d.ellipse([x0 + w * 0.44, y0 + h * 0.74, x0 + w * 0.56, y0 + h * 0.82], fill=red)
    elif eye == 'hollow' or eye == 'skull':
        for sx in (lx, rx):
            d.rounded_rectangle([sx - ew * 0.65, ey - eh * 1.1, sx + ew * 0.65, ey + eh * 1.1], radius=max(1, F // 2), fill=dark)
            glow_eye(sx, ey + eh * 0.2, max(1, ew * 0.22), max(1, eh * 0.35))
        if eye == 'skull':
            d.polygon([(x0 + w * 0.5, y0 + h * 0.6), (x0 + w * 0.43, y0 + h * 0.7), (x0 + w * 0.57, y0 + h * 0.7)], fill=dark)
            mouth = mouth if mouth != 'none' else 'teeth'
    elif eye == 'one':
        cx, cy = x0 + w * 0.5, ey
        d.ellipse([cx - w * 0.24, cy - h * 0.2, cx + w * 0.24, cy + h * 0.2], fill=(240, 236, 220))
        glow_eye(cx, cy, w * 0.18, h * 0.22, glow, pupil='slit')
        d.arc([cx - w * 0.27, cy - h * 0.24, cx + w * 0.27, cy + h * 0.24], 200, 340, fill=dark, width=max(1, F // 2))
    elif eye == 'three':
        for sx in (lx, rx):
            glow_eye(sx, ey, ew, eh)
        glow_eye(x0 + w * 0.5, y0 + h * 0.24, ew * 0.5, eh * 1.4, pupil='slit')
    elif eye == 'many':
        for _ in range(rnd.randint(6, 11)):
            cx, cy = x0 + w * rnd.uniform(0.15, 0.85), y0 + h * rnd.uniform(0.15, 0.8)
            s = rnd.uniform(0.07, 0.16)
            d.ellipse([cx - w * s, cy - h * s * 0.7, cx + w * s, cy + h * s * 0.7], fill=(235, 230, 210))
            r = w * s * 0.45
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=glow)
            d.ellipse([cx - r * 0.4, cy - r * 0.8, cx + r * 0.4, cy + r * 0.8], fill=dark)
    elif eye == 'visor':
        d.rectangle([x0, ey - eh * 1.2, x0 + w, ey + eh * 1.2], fill=(18, 14, 16))
        d.rectangle([x0 + w * 0.12, ey - eh * 0.3, x0 + w * 0.88, ey + eh * 0.3], fill=glow)
        d.rectangle([x0 + w * 0.48, y0 + h * 0.05, x0 + w * 0.52, ey - eh * 1.2], fill=tuple(int(v) for v in design['pal']['metal']))
    elif eye == 'wrapped':
        for i in range(0, h, max(2, F * 2)):
            d.line([(x0, y0 + i), (x0 + w, y0 + i + F)], fill=(196, 186, 150), width=max(1, F))
        glow_eye(rx, ey, ew * 0.7, eh * 0.6)
    elif eye == 'slit':
        for sx in (lx, rx):
            d.polygon([(sx - ew * 0.7, ey + eh * 0.3), (sx + ew * 0.7, ey - eh * 0.5), (sx + ew * 0.5, ey + eh * 0.6)], fill=glow)
            d.rectangle([sx - max(1, F // 4), ey - eh * 0.4, sx + max(1, F // 4), ey + eh * 0.5], fill=dark)
    elif eye == 'angry':
        for sx in (lx, rx):
            glow_eye(sx, ey, ew, eh * 0.8)
            inner = sx + (ew * 0.7 if sx < x0 + w / 2 else -ew * 0.7)
            outer = sx - (ew * 0.8 if sx < x0 + w / 2 else -ew * 0.8)
            d.line([(outer, ey - eh * 1.5), (inner, ey - eh * 0.5)], fill=dark, width=max(1, F))
    else:  # glow
        for sx in (lx, rx):
            glow_eye(sx, ey, ew, eh)

    my = y0 + h * face.get('mouth_y', 0.78)
    mw = w * 0.5
    if mouth == 'fangs':
        d.rectangle([x0 + w / 2 - mw / 2, my - h * 0.04, x0 + w / 2 + mw / 2, my + h * 0.06], fill=dark)
        for fx in (x0 + w / 2 - mw * 0.36, x0 + w / 2 + mw * 0.24):
            d.polygon([(fx, my - h * 0.04), (fx + mw * 0.12, my - h * 0.04), (fx + mw * 0.06, my + h * 0.12)], fill=(240, 236, 220))
    elif mouth == 'stitch':
        d.line([(x0 + w / 2 - mw / 2, my), (x0 + w / 2 + mw / 2, my)], fill=dark, width=max(1, F // 2))
        for i in range(5):
            sx = x0 + w / 2 - mw / 2 + mw * (i + 0.5) / 5
            d.line([(sx, my - h * 0.05), (sx, my + h * 0.05)], fill=dark, width=max(1, F // 3))
    elif mouth == 'teeth':
        d.rectangle([x0 + w / 2 - mw / 2, my - h * 0.05, x0 + w / 2 + mw / 2, my + h * 0.07], fill=dark)
        for i in range(6):
            sx = x0 + w / 2 - mw / 2 + mw * i / 6
            if mw / 6 > 2:  # 小さい顔では歯を描かない
                d.rectangle([sx + 1, my - h * 0.05, sx + mw / 6 - 1, my + h * 0.01], fill=(230, 224, 200))
    elif mouth == 'maw':
        d.polygon([(x0 + w * 0.2, my - h * 0.06), (x0 + w * 0.8, my - h * 0.06), (x0 + w * 0.68, my + h * 0.12), (x0 + w * 0.32, my + h * 0.12)], fill=(60, 8, 12))
        for i in range(7):
            sx = x0 + w * 0.22 + w * 0.56 * i / 7
            d.polygon([(sx, my - h * 0.06), (sx + w * 0.07, my - h * 0.06), (sx + w * 0.035, my + h * 0.03)], fill=(236, 230, 210))
    elif mouth == 'grin':
        d.arc([x0 + w * 0.15, my - h * 0.2, x0 + w * 0.85, my + h * 0.12], 20, 160, fill=dark, width=max(1, F // 2))
    elif mouth == 'beak':
        d.polygon([(x0 + w * 0.38, my - h * 0.1), (x0 + w * 0.62, my - h * 0.1), (x0 + w * 0.5, my + h * 0.12)], fill=(210, 160, 40))

    for ex in extras:
        if ex == 'kumadori':
            red = (210, 20, 30)
            for sx, sg in ((lx, -1), (rx, 1)):
                d.line([(sx, ey + eh), (sx + sg * w * 0.18, y0 + h * 0.95)], fill=red, width=max(1, F // 2))
                d.line([(sx - sg * ew * 0.2, ey - eh), (sx + sg * w * 0.2, y0 + h * 0.12)], fill=red, width=max(1, F // 2))
        elif ex == 'ofuda':
            pw = max(F * 2, w * 0.22)
            px = x0 + w * 0.5 - pw / 2
            d.rectangle([px, y0, px + pw, y0 + h * 0.62], fill=(232, 220, 190))
            glyph(d, int(px + pw * 0.15), int(y0 + h * 0.05), int(pw * 0.7), rnd, (180, 20, 20))
            glyph(d, int(px + pw * 0.15), int(y0 + h * 0.3), int(pw * 0.7), rnd, (180, 20, 20))
        elif ex == 'scar':
            d.line([(x0 + w * 0.6, y0 + h * 0.1), (x0 + w * 0.85, y0 + h * 0.7)], fill=(120, 20, 24), width=max(1, F // 2))
        elif ex == 'tears':
            for sx in (lx, rx):
                d.line([(sx, ey + eh), (sx + rnd.uniform(-1, 1) * F, y0 + h * 0.98)], fill=(10, 4, 8), width=max(1, F // 2))
        elif ex == 'horns':
            hc = tuple(int(v) for v in design['pal'].get('horn', hx('#e8dcc0')))
            d.polygon([(x0 + w * 0.12, y0 + h * 0.22), (x0 + w * 0.2, y0), (x0 + w * 0.3, y0 + h * 0.2)], fill=hc)
            d.polygon([(x0 + w * 0.88, y0 + h * 0.22), (x0 + w * 0.8, y0), (x0 + w * 0.7, y0 + h * 0.2)], fill=hc)
        elif ex == 'crown':
            gc = tuple(int(v) for v in design['pal']['gold'])
            d.rectangle([x0, y0, x0 + w, y0 + h * 0.12], fill=gc)
            for i in range(5):
                sx = x0 + w * (i + 0.5) / 5
                d.polygon([(sx - w * 0.06, y0 + h * 0.12), (sx, y0), (sx + w * 0.06, y0 + h * 0.12)], fill=gc)
            d.ellipse([x0 + w * 0.46, y0 + h * 0.02, x0 + w * 0.54, y0 + h * 0.1], fill=glow)
        elif ex == 'third_eye':
            glow_eye(x0 + w * 0.5, y0 + h * 0.22, ew * 0.4, eh * 1.2, pupil='slit')
        elif ex == 'veil':
            veil = Image.new('RGBA', img.size, (0, 0, 0, 0))
            ImageDraw.Draw(veil).rectangle([x0, y0 + h * 0.6, x0 + w, y0 + h], fill=(20, 16, 24, 200))
            img.alpha_composite(veil)
        elif ex == 'cracks':
            for _ in range(3):
                px, py = x0 + rnd.uniform(0.1, 0.9) * w, y0 + rnd.uniform(0.05, 0.4) * h
                pts = [(px, py)]
                for _ in range(4):
                    px += rnd.uniform(-0.12, 0.12) * w
                    py += rnd.uniform(0.05, 0.15) * h
                    pts.append((px, py))
                d.line(pts, fill=glow, width=max(1, F // 3))


# ---------------------------------------------------------------- 技の印（面の上に重ねる）
def motif(img: Image.Image, box, kind, design, F, rnd, face):
    x0, y0, w, h = box
    if w < 2 or h < 2:
        return
    sub = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    _motif(sub, (0, 0, w, h), kind, design, F, rnd, face)
    img.alpha_composite(sub, (x0, y0))


def _motif(img: Image.Image, box, kind, design, F, rnd, face):
    x0, y0, w, h = box
    lay = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    glow = tuple(int(v) for v in design['pal']['glow'])
    if kind == 'flame' and face in ('north', 'south', 'east', 'west'):
        for i in range(max(2, w // (F * 2))):
            fx = x0 + (i + rnd.random()) * w / max(2, w // (F * 2))
            fh = h * rnd.uniform(0.2, 0.5)
            d.polygon([(fx - F, y0 + h), (fx, y0 + h - fh), (fx + F, y0 + h)], fill=(255, 120, 20, 200))
            d.polygon([(fx - F / 2, y0 + h), (fx, y0 + h - fh * 0.6), (fx + F / 2, y0 + h)], fill=(255, 230, 120, 230))
    elif kind == 'frost':
        for _ in range(max(2, (w * h) // (F * F * 14))):
            cx, cy, r = x0 + rnd.random() * w, y0 + rnd.random() * h * 0.6, rnd.uniform(0.6, 1.4) * F
            for a in range(3):
                ang = a * math.pi / 3
                d.line([(cx - math.cos(ang) * r, cy - math.sin(ang) * r), (cx + math.cos(ang) * r, cy + math.sin(ang) * r)],
                       fill=(220, 248, 255, 230), width=max(1, F // 3))
        d.rectangle([x0, y0, x0 + w, y0 + max(1, F // 2)], fill=(230, 250, 255, 200))
    elif kind == 'lightning':
        px, py = x0 + rnd.random() * w, y0
        pts = [(px, py)]
        while py < y0 + h:
            px = min(x0 + w, max(x0, px + rnd.uniform(-1.5, 1.5) * F))
            py += rnd.uniform(0.8, 1.6) * F
            pts.append((px, py))
        d.line(pts, fill=(255, 250, 160, 240), width=max(1, F // 2))
        d.line(pts, fill=(255, 255, 255, 255), width=max(1, F // 4))
    elif kind == 'poison':
        for _ in range(max(1, w // (F * 3))):
            dx = x0 + rnd.random() * w
            ln = rnd.uniform(0.2, 0.6) * h
            d.line([(dx, y0), (dx, y0 + ln)], fill=(120, 230, 60, 220), width=max(1, F // 2))
            d.ellipse([dx - F * 0.5, y0 + ln - F * 0.3, dx + F * 0.5, y0 + ln + F * 0.6], fill=(150, 255, 80, 230))
    elif kind == 'wither':
        for _ in range(2):
            px, py = x0 + rnd.random() * w, y0 + rnd.random() * h
            pts = [(px, py)]
            for _ in range(6):
                px += rnd.uniform(-1, 1) * F * 1.5
                py += rnd.uniform(-1, 1) * F * 1.5
                pts.append((px, py))
            d.line(pts, fill=(10, 10, 14, 230), width=max(1, F // 2))
    elif kind == 'web':
        cx, cy = x0 + rnd.random() * w, y0 + rnd.random() * h
        for a in range(6):
            ang = a * math.pi / 3 + rnd.random() * 0.3
            d.line([(cx, cy), (cx + math.cos(ang) * w, cy + math.sin(ang) * h)], fill=(235, 235, 235, 160), width=1)
        for r in range(1, 4):
            rr = r * F * 1.6
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(235, 235, 235, 120), width=1)
    elif kind == 'stars':
        for _ in range(max(2, (w * h) // (F * F * 6))):
            sx, sy = x0 + rnd.random() * w, y0 + rnd.random() * h
            d.point((sx, sy), fill=glow + (255,))
    elif kind == 'slash':
        for _ in range(rnd.randint(1, 3)):
            sx, sy = x0 + rnd.random() * w * 0.5, y0 + rnd.random() * h * 0.5
            d.line([(sx, sy), (sx + w * 0.5, sy + h * 0.4)], fill=(170, 10, 20, 230), width=max(1, F // 2))
    elif kind == 'curse':
        cell = max(4, 2 * F)
        for _ in range(max(1, (w * h) // (cell * cell * 6))):
            glyph(d, int(x0 + rnd.random() * max(1, w - cell)), int(y0 + rnd.random() * max(1, h - cell)), cell, rnd,
                  glow + (230,), width=max(1, F // 3))
    elif kind == 'cracks':
        for _ in range(2):
            px, py = x0 + rnd.random() * w, y0 + rnd.random() * h
            pts = [(px, py)]
            for _ in range(5):
                px += rnd.uniform(-1, 1) * F * 2
                py += rnd.uniform(-1, 1) * F * 2
                pts.append((px, py))
            d.line(pts, fill=glow + (240,), width=max(1, F // 3))
    elif kind == 'shadow':
        for _ in range(3):
            sx = x0 + rnd.random() * w
            d.line([(sx, y0 + h), (sx + rnd.uniform(-1, 1) * F * 2, y0 + h * rnd.uniform(0.2, 0.6))], fill=(8, 4, 12, 170), width=max(1, F))
    elif kind == 'eyes':
        for _ in range(max(1, (w * h) // (F * F * 22))):
            cx, cy = x0 + rnd.random() * w, y0 + rnd.random() * h
            r = rnd.uniform(0.6, 1.2) * F
            d.ellipse([cx - r * 1.4, cy - r, cx + r * 1.4, cy + r], fill=(235, 230, 210, 255))
            d.ellipse([cx - r * 0.6, cy - r * 0.6, cx + r * 0.6, cy + r * 0.6], fill=glow + (255,))
            d.ellipse([cx - r * 0.2, cy - r * 0.5, cx + r * 0.2, cy + r * 0.5], fill=(10, 4, 8, 255))
    elif kind == 'runes':
        cell = max(4, 2 * F)
        for yy in range(int(y0 + F), int(y0 + h - cell), cell + F):
            glyph(d, int(x0 + w / 2 - cell / 2), yy, cell, rnd, glow + (255,), width=max(1, F // 3))
    elif kind == 'gold_trim':
        g = tuple(int(v) for v in design['pal']['gold']) + (255,)
        e = max(1, F // 2)
        d.rectangle([x0, y0, x0 + w - 1, y0 + e], fill=g)
        d.rectangle([x0, y0 + h - 1 - e, x0 + w - 1, y0 + h - 1], fill=g)
    elif kind == 'moss':
        for _ in range(max(1, w // F)):
            mx = x0 + rnd.random() * w
            d.line([(mx, y0), (mx, y0 + rnd.uniform(0.1, 0.4) * h)], fill=(70, 120, 40, 220), width=max(1, F // 2))
    elif kind == 'drip':
        for _ in range(max(1, w // (F * 2))):
            mx = x0 + rnd.random() * w
            d.line([(mx, y0), (mx, y0 + rnd.uniform(0.1, 0.5) * h)], fill=tuple(int(v) for v in design['pal']['dark']) + (220,), width=max(1, F // 2))
    img.alpha_composite(lay)


ABILITY_MOTIF = {
    'burn': 'flame', 'flames': 'flame', 'fireproof': 'flame', 'meteor': 'flame', 'trail': 'flame',
    'freeze': 'frost', 'icering': 'frost', 'slow': 'frost',
    'lightning': 'lightning', 'poison': 'poison', 'wither': 'wither', 'web': 'web', 'blink': 'stars',
    'gravity': 'stars', 'levit': 'stars', 'bleed': 'slash', 'drain': 'slash', 'curse': 'curse', 'quake': 'cracks',
    'shatter': 'cracks', 'dark': 'shadow', 'invis': 'shadow', 'smoke': 'shadow', 'beam': 'eyes', 'regen': 'moss',
}


# ---------------------------------------------------------------- 全体
def paint(geo: dict, design: dict, factor: int = 4, faces: list | None = None, alpha_ok: bool = True) -> Image.Image:
    F = factor
    tw, th = geo['tw'], geo['th']
    img = Image.new('RGBA', (tw * F, th * F), (0, 0, 0, 0))
    faces = faces if faces is not None else G.body_faces(geo)
    rnd = random.Random(design['seed'])
    fc = design.get('face_cube') or G.face_cube(faces, ('head', 'body'))
    mats = design['mats']
    done = set()
    motifs = design.get('motifs', [])
    body_front = None
    best_body = -1
    for f in faces:
        if f['face'] == 'north' and f['role'] == 'body' and not f['overlay'] and f['volume'] > best_body:
            best_body, body_front = f['volume'], (f['bone'], f['cube'])
    for f in faces:
        x, y, w, h = f['rect']
        key = (int(x), int(y), int(w), int(h))
        if key in done:
            continue
        done.add(key)
        px, py, pw, ph = int(x * F), int(y * F), int(round(w * F)), int(round(h * F))
        if pw <= 0 or ph <= 0 or px >= tw * F or py >= th * F:
            continue
        pw, ph = min(pw, tw * F - px), min(ph, th * F - py)
        role = f['role']
        if f.get('outer'):
            mat = design['mats'].get('outer', 'slime')
        elif f['overlay']:
            ov = design.get('overlay', {}).get(role)
            if not ov or not alpha_ok:
                # design にその部位の上着の指定がなければ、ふつうの面として塗る（塗り飛ばすと
                # 外殻が透明になる。drowned 体・エンダーマン体などの腕や体で見えていた不具合）
                if design.get('overlay'):
                    continue
                mat = mats.get(f['bone'], mats.get(role, mats.get('body')))
            else:
                mat = ov
        else:
            mat = mats.get(f['bone'], mats.get(role, mats.get('body')))
        if isinstance(mat, dict):
            name, kw = mat['m'], {k: v for k, v in mat.items() if k not in ('m', 'pal')}
            pal = {**design['pal'], **{k: hx(v) if isinstance(v, str) else v for k, v in mat.get('pal', {}).items()}}
        else:
            name, kw, pal = mat, {}, design['pal']
        r2 = random.Random(seed_of(design['seed'], f['bone'], f['cube'], f['face']))
        arr = MATERIALS[name](ph, pw, pal, r2, F, **kw)
        arr = arr * LIGHT.get(f['face'], 1.0)
        arr = bevel(arr, F, 0.8 if role != 'head' else 0.6)
        tile = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')
        if f['overlay']:
            # 上着・兜の層は、上半分（兜）や裾（羽織）だけ描き、残りは透かす
            a = np.zeros((ph, pw), np.uint8)
            if role == 'head':
                a[: max(1, ph // 3)] = 255 if f['face'] != 'down' else 0
                if f['face'] == 'up':
                    a[:] = 255
            else:
                a[:] = 255 if f['face'] in ('east', 'west', 'south') else 0
                if f['face'] == 'north':
                    a[:, : pw // 4] = 255
                    a[:, pw - pw // 4:] = 255
            tile.putalpha(Image.fromarray(a))
        if f.get('outer'):
            tile.putalpha(int(f['outer']))
        if design.get('hair') is not None and role == 'head' and not f['overlay'] and fc and (f['bone'], f['cube']) == fc:
            hc = design['hair']
            hair = m_fur(ph, pw, {'base': hc}, r2, F) * LIGHT.get(f['face'], 1.0)
            hair_t = Image.fromarray(np.clip(hair, 0, 255).astype(np.uint8)).convert('RGBA')
            cut = {'up': ph, 'north': int(ph * 0.22), 'east': int(ph * 0.5), 'west': int(ph * 0.5), 'south': int(ph * 0.8)}.get(f['face'], 0)
            if cut:
                a = np.zeros((ph, pw), np.uint8)
                a[:cut] = 255
                rr = random.Random(seed_of(design['seed'], 'hair', f['face']))
                for xi in range(0, pw, max(1, F)):
                    a[cut:cut + rr.randint(0, max(1, F * 2)), xi:xi + F] = 255
                hair_t.putalpha(Image.fromarray(a))
                tile.alpha_composite(hair_t)
        img.paste(tile, (px, py))
        box = (px, py, pw, ph)
        here = (f['bone'], f['cube'])
        if fc and here == fc and f['face'] == 'north' and not f['overlay'] and not f.get('outer'):
            draw_face(img, box, design, F, r2)
        if body_front and here == body_front and f['face'] == 'north' and design.get('crest'):
            size = int(min(pw, ph) * 0.62)
            if size >= 6:
                cimg = crest(size, design['seed'], design['pal']['gold'] if design['rank'] in 'cd' else design['pal']['accent'],
                             bg=design['pal']['dark'] if design.get('crest_bg') else None)
                img.alpha_composite(cimg, (px + (pw - size) // 2, py + int(ph * 0.18)))
            if design.get('belt'):
                ImageDraw.Draw(img).rectangle([px, py + int(ph * 0.62), px + pw - 1, py + int(ph * 0.62) + max(1, F)],
                                              fill=tuple(int(v) for v in design['pal']['accent']) + (255,))
        if body_front and here == body_front and f['face'] == 'north' and design.get('core'):
            cx, cy, r = px + pw / 2, py + ph * 0.42, min(pw, ph) * 0.2
            lay = Image.new('RGBA', img.size, (0, 0, 0, 0))
            ld = ImageDraw.Draw(lay)
            g = tuple(int(v) for v in design['pal']['glow'])
            ld.ellipse([cx - r * 1.8, cy - r * 1.8, cx + r * 1.8, cy + r * 1.8], fill=g + (90,))
            lay = lay.filter(ImageFilter.GaussianBlur(max(1, F)))
            ld = ImageDraw.Draw(lay)
            ld.ellipse([cx - r, cy - r, cx + r, cy + r], fill=g + (255,))
            ld.ellipse([cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45], fill=(255, 255, 240, 255))
            img.alpha_composite(lay)
        if body_front and here == body_front and f['face'] == 'north' and design.get('ribs'):
            dd = ImageDraw.Draw(img)
            for i in range(4):
                yy = py + ph * (0.2 + i * 0.15)
                dd.line([(px + pw * 0.15, yy), (px + pw * 0.85, yy)], fill=tuple(int(v) for v in design['pal']['dark']) + (255,), width=max(1, F // 2))
        if not f['overlay'] and not f.get('outer'):
            for k in motifs:
                if r2.random() < 0.5 or (here == fc and f['face'] == 'north'):
                    continue
                motif(img, box, k, design, F, r2, f['face'])
            if design['rank'] in 'cd' and role in ('body', 'arm', 'leg') and pw >= F * 3 and ph >= F * 5:
                motif(img, box, 'gold_trim', design, F, r2, f['face'])
            if design['rank'] == 'd' and role == 'body' and f['face'] in ('north', 'south') and pw >= F * 4 and ph >= F * 6:
                motif(img, box, 'runes', design, F, r2, f['face'])
    strips = design.get('strip_face')
    if strips:
        rects = []
        for bone in strips:
            hit = [f for f in faces if f['bone'] == bone and f['face'] == 'north']
            if hit:
                x, y, w, h = hit[0]['rect']
                rects.append((int(x * F), int(y * F), int(w * F), int(h * F)))
        if rects:
            W = max(r[2] for r in rects)
            H = sum(r[3] for r in rects)
            canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            yy = 0
            for r in rects:
                canvas.paste(img.crop((r[0], r[1], r[0] + r[2], r[1] + r[3])), (0, yy))
                yy += r[3]
            draw_face(canvas, (0, 0, W, H), design, F, random.Random(design['seed']))
            yy = 0
            for r in rects:
                img.paste(canvas.crop((0, yy, r[2], yy + r[3])), (r[0], r[1]))
                yy += r[3]
    return img


def quantize(img: Image.Image, colors: int = 48) -> Image.Image:
    """容量を抑える（見た目はほとんど変えない）。透明は残す。"""
    a = img.getchannel('A')
    if any(0 < v < 255 for v in set(a.getdata())):
        return img.quantize(colors=max(colors, 96), method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGBA')
    q = img.convert('RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGBA')
    q.putalpha(a.point(lambda v: 255 if v >= 128 else 0))
    return q
