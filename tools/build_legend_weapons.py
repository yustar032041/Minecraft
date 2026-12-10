#!/usr/bin/env python3
"""伝説の銘品（v8.0.0）：8本の伝説武器の見た目をまとめて作る。

v7.3.0 の伝説の銘品はふつうの装備（gear_*）に名前を付けただけで、見た目も技も
ほかの装備と同じだった。v8.0.0 では 8本それぞれを独立した武器にする：

  * 箱を1つずつ組んだ立体モデル（刃・鍔・柄・飾り）と、まわりを回る「気」の飾り
    （aura ボーン。持っている間ずっと回り、上下にゆれる）
  * 武器ごとの配色のテクスチャ（光る部分は entity_emissive_alpha で発光）
  * モデルを正面から描いたインベントリ用アイコン
  * 技・必殺のときの専用パーティクル（legend_N・legend_N_trail）
  * BehaviorPack のアイテム定義と言語ファイル

  python tools/build_legend_weapons.py --write
  python tools/build_legend_weapons.py --check

手に持ったときの向きは tools/build_held_poses.py が、モデルから自動で解きます。
動き（連撃・技・必殺）は tools/build_special_hand_animations.py にあります。
"""
from __future__ import annotations

import copy
import io
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'addons/hakkai/BehaviorPack'
RP = ROOT / 'addons/hakkai/ResourcePack'
TEX = 64      # テクスチャの一辺
CELL = 8      # 色見本1マスの一辺

# 伝説の銘品（discovery_core.js の LEGENDS と同じ順・同じ名前）
LEGENDS = [
    {'name': '颯', 'en': 'Hayate, the Gale Blade', 'kind': '剣'},
    {'name': '朧月', 'en': 'Oborozuki, the Hazy Moon Fan', 'kind': '扇'},
    {'name': '陽炎', 'en': 'Kagero, the Heat-Haze Spear', 'kind': '槍'},
    {'name': '白鏡', 'en': 'Shirokagami, the White Mirror', 'kind': '剣'},
    {'name': '鳴神', 'en': 'Narukami, the Thunder Hammer', 'kind': 'ハンマー'},
    {'name': '冥灯', 'en': 'Meito, the Netherlight Axe', 'kind': '斧'},
    {'name': '天翔', 'en': 'Amakakeru, the Sky Lance', 'kind': '槍'},
    {'name': '刻断', 'en': 'Tokitachi, the Time Cleaver', 'kind': '剣'},
]

# 色見本：名前 -> (R,G,B, 発光?)。武器ごとに上書きする。
BASE_PALETTE = {
    'steel': (196, 204, 214, False), 'dark': (58, 62, 76, False), 'edge': (240, 246, 250, False),
    'gold': (222, 178, 74, False), 'wrap': (60, 40, 52, False), 'wrap2': (150, 40, 48, False),
    'wood': (104, 70, 44, False), 'gem': (90, 220, 160, True), 'glow': (170, 255, 210, True),
    'accent': (90, 170, 130, False), 'accent2': (40, 110, 90, False), 'cloth': (230, 230, 220, False),
}
PALETTES = [
    {'steel': (205, 226, 214, False), 'gem': (96, 236, 160, True), 'glow': (180, 255, 214, True),
     'accent': (88, 190, 128, False), 'accent2': (42, 120, 82, False), 'wrap2': (40, 110, 74, False)},
    {'steel': (190, 192, 226, False), 'gem': (250, 236, 170, True), 'glow': (255, 248, 210, True),
     'accent': (112, 104, 170, False), 'accent2': (64, 56, 112, False), 'cloth': (214, 210, 240, False),
     'wrap2': (90, 70, 150, False)},
    {'steel': (236, 150, 92, False), 'gem': (255, 120, 40, True), 'glow': (255, 210, 120, True),
     'accent': (200, 70, 40, False), 'accent2': (120, 34, 24, False), 'dark': (46, 30, 34, False),
     'wrap2': (180, 60, 30, False)},
    {'steel': (214, 236, 248, False), 'gem': (130, 220, 255, True), 'glow': (210, 246, 255, True),
     'accent': (120, 180, 220, False), 'accent2': (70, 120, 170, False), 'gold': (200, 214, 230, False),
     'wrap2': (60, 110, 160, False)},
    {'steel': (196, 140, 92, False), 'gem': (255, 236, 90, True), 'glow': (255, 250, 170, True),
     'accent': (70, 150, 160, False), 'accent2': (40, 90, 110, False), 'wrap2': (200, 60, 50, False),
     'cloth': (220, 60, 50, False)},
    {'steel': (120, 112, 150, False), 'gem': (110, 220, 255, True), 'glow': (170, 240, 255, True),
     'accent': (90, 60, 130, False), 'accent2': (44, 30, 70, False), 'dark': (32, 28, 44, False),
     'wrap2': (70, 40, 100, False)},
    {'steel': (226, 236, 250, False), 'gem': (130, 200, 255, True), 'glow': (230, 246, 255, True),
     'accent': (250, 250, 255, False), 'accent2': (150, 180, 220, False), 'gold': (236, 200, 110, False),
     'wrap2': (70, 120, 200, False)},
    {'steel': (210, 196, 150, False), 'gem': (120, 255, 220, True), 'glow': (200, 255, 236, True),
     'accent': (176, 120, 70, False), 'accent2': (96, 64, 40, False), 'gold': (230, 190, 90, False),
     'wrap2': (40, 120, 110, False)},
]
SWATCHES = list(BASE_PALETTE)   # 12 マス（8x8 グリッドの先頭から）


def swatch_uv(mat):
    i = SWATCHES.index(mat)
    return [(i % (TEX // CELL)) * CELL, (i // (TEX // CELL)) * CELL]


class Model:
    def __init__(self):
        self.bones = {'blade': [], 'aura': []}
        self.rot = {}

    def box(self, bone, cx, y0, cz, sx, sy, sz, mat, rot=None, pivot=None):
        cube = {'origin': [round(cx - sx / 2, 4), round(y0, 4), round(cz - sz / 2, 4)],
                'size': [round(sx, 4), round(sy, 4), round(sz, 4)], 'mat': mat}
        if rot:
            cube['rotation'] = [round(v, 3) for v in rot]
            cube['pivot'] = [round(v, 4) for v in (pivot or (cx, y0 + sy / 2, cz))]
        self.bones[bone].append(cube)
        return cube

    def b(self, *a, **k):
        return self.box('blade', *a, **k)

    def a(self, *a, **k):
        return self.box('aura', *a, **k)


def taper(m, y0, y1, w0, w1, depth, mat, curve=0.0, edge=None, step=1.0, x0=0.0):
    """刃：y0..y1 を step ごとの箱で積み、幅を w0 から w1 へ細くする。
    curve>0 で峰の側（+x）へ反らせる（反り = curve*t^2）。"""
    n = max(1, round((y1 - y0) / step))
    for k in range(n):
        t = k / max(1, n - 1)
        w = w0 + (w1 - w0) * t
        x = x0 + curve * t * t
        y = y0 + k * (y1 - y0) / n
        h = (y1 - y0) / n + 0.02
        m.b(x, y, 0, w, h, depth, mat)
        if edge:
            m.b(x - w / 2 - 0.15, y, 0, 0.3, h, depth * 0.6, edge)


def ring(m, bone, cy, radius, count, size, mat, plane='xz', phase=0.0, cz=0.0, cx=0.0):
    for k in range(count):
        a = phase + k * 2 * math.pi / count
        if plane == 'xz':
            m.box(bone, cx + math.cos(a) * radius, cy - size[1] / 2, cz + math.sin(a) * radius, *size, mat,
                  rot=(0, -math.degrees(a), 0))
        else:  # xy 平面（刃と同じ面）
            m.box(bone, cx + math.cos(a) * radius, cy + math.sin(a) * radius - size[1] / 2, cz, *size, mat,
                  rot=(0, 0, math.degrees(a)))


def hilt(m, y_top, length, wrap='wrap', pommel='gold', w=1.2):
    """柄：握り（y=24 付近）から下へ。菱巻きの模様つき。"""
    y0 = y_top - length
    m.b(0, y0, 0, w, length, w, wrap)
    for k in range(int(length // 1.5)):
        m.b(0, y0 + 0.4 + k * 1.5, 0, w + 0.14, 0.45, w + 0.14, 'wrap2')
    m.b(0, y0 - 1.0, 0, w + 0.6, 1.0, w + 0.6, pommel)
    return y0


# ------------------------------------------------------------------ 8 本
def hayate():
    """颯：反りの強い翠の太刀。鍔は風車、まわりを風の帯が回る。"""
    m = Model()
    hilt(m, 27.0, 7.5)
    # 風車の鍔：4枚羽
    m.b(0, 27.0, 0, 1.8, 0.7, 1.8, 'gold')
    for k in range(4):
        m.b(0, 27.0, 0, 4.4, 0.6, 1.0, 'accent', rot=(0, 45 + k * 90, 0), pivot=(0, 27.3, 0))
    m.b(0, 27.7, 0, 1.4, 0.9, 1.0, 'gold')        # はばき
    taper(m, 28.6, 49.0, 1.5, 0.7, 0.45, 'steel', curve=2.6, edge='edge', step=1.2)
    m.b(2.6 + 0.0, 49.0, 0, 0.5, 1.2, 0.35, 'edge')  # 切っ先
    # 樋（光る溝）
    taper(m, 30.0, 42.0, 0.35, 0.25, 0.5, 'glow', curve=1.2, step=1.5, x0=0.25)
    # 下げ緒
    m.b(0.9, 20.0, 0, 0.3, 5.0, 0.3, 'wrap2', rot=(0, 0, 12), pivot=(0.9, 25.0, 0))
    # 気：風の帯 3本＋翠の珠
    for k in range(3):
        a = k * 2 * math.pi / 3
        m.a(math.cos(a) * 3.4, 33 + k * 4, math.sin(a) * 3.4, 0.25, 3.8, 0.9, 'glow', rot=(18, -math.degrees(a), 22))
    m.a(0, 50.6, 0, 0.8, 0.8, 0.8, 'gem')
    return m


def oborozuki():
    """朧月：月を背負う鉄扇。骨9本と月の金具、まわりを三日月が回る。"""
    m = Model()
    hilt(m, 26.0, 5.0, wrap='dark', pommel='gold', w=1.3)
    m.b(0, 26.0, 0, 1.6, 0.8, 1.6, 'gold')   # 要
    for k in range(9):
        ang = -64 + k * 16
        m.b(0, 26.4, 0, 0.45, 12.5, 0.4, 'dark', rot=(0, 0, ang), pivot=(0, 26.8, 0))
        if k < 8:
            m.b(0, 29.0, 0, 2.3, 9.6, 0.18, 'cloth' if k % 2 else 'accent', rot=(0, 0, ang + 8), pivot=(0, 26.8, 0))
    # 扇の縁の金
    for k in range(8):
        ang = math.radians(-56 + k * 16 + 90)
        m.b(math.cos(ang) * 12.2, 26.8 + math.sin(ang) * 12.2 - 0.3, 0, 1.6, 0.6, 0.5, 'gold',
            rot=(0, 0, math.degrees(ang) - 90))
    # 月の飾り（三日月）
    for k in range(7):
        ang = math.radians(200 + k * 22)
        m.b(math.cos(ang) * 2.6, 33.5 + math.sin(ang) * 2.6, -0.35, 1.0, 1.0, 0.3, 'gem')
    # 気：三日月 2つ＋霧の粒
    for k in range(2):
        a = k * math.pi
        for j in range(4):
            t = math.radians(-60 + j * 40)
            m.a(math.cos(a) * 6 + math.cos(t) * 1.4, 34 + math.sin(t) * 1.4, math.sin(a) * 6, 0.6, 0.6, 0.6, 'glow')
    ring(m, 'aura', 30, 7.5, 6, (0.4, 0.4, 0.4), 'cloth')
    return m


def kagero():
    """陽炎：炎の穂先の槍。黒鉄の柄、金の口金、穂先のまわりを火の欠片が昇る。"""
    m = Model()
    m.b(0, 12.0, 0, 1.0, 26.0, 1.0, 'dark')            # 柄
    for y in (14.0, 22.5, 25.5, 34.0):
        m.b(0, y, 0, 1.3, 0.6, 1.3, 'gold')
    m.b(0, 11.0, 0, 1.4, 1.2, 1.4, 'gold')             # 石突
    m.b(0, 38.0, 0, 1.6, 1.4, 1.6, 'gold')             # 口金
    m.b(0, 39.4, 0, 2.4, 0.6, 1.0, 'accent2')
    taper(m, 40.0, 50.5, 2.4, 0.4, 0.5, 'steel', edge=None, step=0.9)
    taper(m, 41.0, 48.0, 0.7, 0.3, 0.6, 'glow', step=1.0)
    # 炎の脇刃（左右に3枚ずつ）
    for s in (-1, 1):
        for k, (h, ang) in enumerate(((3.6, 34), (2.8, 48), (2.0, 62))):
            m.b(s * (1.0 + k * 0.2), 39.0 + k * 1.5, 0, 0.55, h, 0.4, 'accent' if k else 'steel',
                rot=(0, 0, -s * ang), pivot=(s * 0.8, 39.2 + k * 1.5, 0))
    m.b(0, 36.2, 0.7, 0.3, 2.6, 0.3, 'wrap2')          # 房
    # 気：火の欠片
    for k in range(5):
        a = k * 2 * math.pi / 5
        m.a(math.cos(a) * 2.6, 40 + k * 2.1, math.sin(a) * 2.6, 0.55, 1.1, 0.55, 'gem' if k % 2 else 'glow',
            rot=(0, -math.degrees(a), 30))
    return m


def shirokagami():
    """白鏡：幅広の両刃の大剣。刃の中央に光る鏡の溝、氷の鍔、氷の欠片が回る。"""
    m = Model()
    hilt(m, 26.5, 7.0, wrap='accent2', pommel='gem')
    # 氷の鍔：菱形の結晶
    m.b(0, 26.5, 0, 6.0, 1.0, 1.4, 'gold')
    for s in (-1, 1):
        m.b(s * 3.4, 26.0, 0, 1.4, 1.4, 1.4, 'gem', rot=(0, 0, 45))
    m.b(0, 27.5, 0, 2.8, 1.0, 1.0, 'gold')
    taper(m, 28.5, 47.0, 3.0, 2.2, 0.6, 'steel', step=1.25)
    for s in (-1, 1):
        taper(m, 28.5, 47.0, 0.35, 0.3, 0.45, 'edge', step=1.85, x0=s * 1.45)
    taper(m, 29.5, 45.0, 0.9, 0.7, 0.7, 'glow', step=1.55)
    m.b(0, 47.0, 0, 1.6, 1.2, 0.55, 'steel', rot=(0, 0, 45), pivot=(0, 47.2, 0))
    # 気：氷の欠片 6つ（刃と同じ面で回る）
    for k in range(6):
        a = k * math.pi / 3
        m.a(math.cos(a) * 4.6, 37 + math.sin(a) * 4.6, 0, 0.7, 1.6, 0.7, 'gem' if k % 2 else 'edge',
            rot=(0, 0, math.degrees(a)))
    return m


def narukami():
    """鳴神：雷神の大槌。銅の槌頭に金の帯と雷光の芯、雷太鼓の輪が回る。"""
    m = Model()
    m.b(0, 13.0, 0, 1.3, 25.0, 1.3, 'wood')
    for y in (15.0, 20.0, 25.0, 30.0):
        m.b(0, y, 0, 1.55, 0.7, 1.55, 'wrap2')
    m.b(0, 12.0, 0, 1.8, 1.2, 1.8, 'gold')
    # 槌頭
    m.b(0, 37.0, 0, 9.0, 5.4, 5.0, 'steel')
    for x in (-3.4, 3.4):
        m.b(x, 36.8, 0, 0.8, 5.8, 5.4, 'gold')
    for x in (-4.9, 4.9):
        m.b(x, 37.6, 0, 0.8, 4.2, 3.8, 'dark')
    m.b(0, 38.4, -2.55, 3.0, 2.6, 0.2, 'glow')           # 雷光の芯
    m.b(0, 38.4, 2.55, 3.0, 2.6, 0.2, 'glow')
    # 避雷の角
    for s in (-1, 1):
        m.b(s * 1.6, 42.4, 0, 0.5, 3.2, 0.5, 'gold', rot=(0, 0, -s * 14), pivot=(s * 1.6, 42.4, 0))
    m.b(0, 42.4, 0, 0.6, 4.4, 0.6, 'gem')
    # 気：雷太鼓 6つ（巴紋の小太鼓）
    for k in range(6):
        a = k * math.pi / 3
        m.a(math.cos(a) * 7.2, 38.5, math.sin(a) * 7.2, 1.4, 1.4, 0.8, 'cloth' if k % 2 else 'gold',
            rot=(0, -math.degrees(a) + 90, 0))
    ring(m, 'aura', 38.5, 7.2, 12, (0.25, 0.25, 0.9), 'gem', phase=math.pi / 12)
    return m


def meito():
    """冥灯：三日月の刃の長斧。槍先に魂の灯籠を吊るし、鬼火が回る。"""
    m = Model()
    m.b(0, 13.0, 0, 1.1, 30.0, 1.1, 'dark')
    for y in (16.0, 24.0, 33.0):
        m.b(0, y, 0, 1.35, 0.6, 1.35, 'accent')
    m.b(0, 12.0, 0, 1.5, 1.2, 1.5, 'accent')
    # 三日月の刃（右に張り出す）
    for k in range(10):
        t = k / 9
        ang = math.radians(-70 + t * 140)
        r = 5.2
        m.b(0.6 + math.cos(ang) * r * 0.75, 38.5 + math.sin(ang) * r, 0, 1.6 + 0.9 * math.sin(t * math.pi), 1.3, 0.5,
            'steel', rot=(0, 0, math.degrees(ang)))
        m.b(0.6 + math.cos(ang) * (r + 0.9) * 0.75, 38.5 + math.sin(ang) * (r + 0.9), 0, 0.5, 1.3, 0.35, 'edge',
            rot=(0, 0, math.degrees(ang)))
    m.b(0, 42.8, 0, 0.7, 3.8, 0.7, 'steel')                   # 槍先
    m.b(-1.4, 39.0, 0, 1.4, 1.0, 0.8, 'accent')
    # 吊るした灯籠（左）
    m.b(-2.4, 35.4, 0, 0.25, 3.6, 0.25, 'gold')
    m.b(-2.4, 32.2, 0, 2.0, 0.4, 2.0, 'dark')
    m.b(-2.4, 30.2, 0, 1.6, 2.0, 1.6, 'glow')
    m.b(-2.4, 29.8, 0, 2.0, 0.4, 2.0, 'dark')
    # 気：鬼火 3つ
    for k in range(3):
        a = k * 2 * math.pi / 3
        m.a(math.cos(a) * 4.2, 33 + k * 2.5, math.sin(a) * 4.2, 0.9, 1.2, 0.9, 'gem')
        m.a(math.cos(a) * 4.2, 34.2 + k * 2.5, math.sin(a) * 4.2, 0.5, 0.7, 0.5, 'glow')
    return m


def amakakeru():
    """天翔：白い翼の騎槍。細く長い穂先と、口金から広がる二枚の翼、羽が舞う。"""
    m = Model()
    m.b(0, 12.0, 0, 1.0, 27.0, 1.0, 'cloth')
    for y in (15.0, 21.5, 26.5):
        m.b(0, y, 0, 1.25, 0.6, 1.25, 'gold')
    m.b(0, 11.0, 0, 1.4, 1.2, 1.4, 'gold')
    m.b(0, 39.0, 0, 1.8, 1.6, 1.8, 'gold')
    taper(m, 40.6, 53.0, 1.6, 0.3, 0.5, 'steel', step=1.0)
    taper(m, 41.0, 49.0, 0.5, 0.25, 0.6, 'glow', step=1.2)
    # 翼：羽根を5枚ずつ
    for s in (-1, 1):
        for k in range(5):
            ln = 6.0 - k * 0.8
            m.b(s * 1.0, 39.6 - k * 0.7, 0, ln, 1.0, 0.25, 'accent' if k % 2 == 0 else 'accent2',
                rot=(0, 0, s * (24 + k * 9)), pivot=(s * 1.0, 40.1 - k * 0.7, 0))
    # 気：羽 4枚
    for k in range(4):
        a = k * math.pi / 2
        m.a(math.cos(a) * 4.4, 38 + (k % 2) * 4, math.sin(a) * 4.4, 0.3, 2.4, 1.0, 'accent', rot=(25, -math.degrees(a), 0))
    m.a(0, 54.2, 0, 0.6, 0.6, 0.6, 'gem')
    return m


def tokitachi():
    """刻断：歯車の鍔の直刀。刃に時刻の目盛り、背後で文字盤の輪が回る。"""
    m = Model()
    hilt(m, 26.5, 7.0, wrap='accent2', pommel='gold')
    # 歯車の鍔
    ring(m, 'blade', 26.9, 2.3, 10, (0.8, 0.9, 1.2), 'gold', plane='xz')
    m.b(0, 26.5, 0, 3.6, 0.8, 3.6, 'accent')
    m.b(0, 26.5, 0, 1.6, 0.9, 1.6, 'gem')
    taper(m, 27.3, 48.5, 1.9, 1.3, 0.5, 'steel', edge='edge', step=1.33)
    for k in range(12):                     # 目盛り
        m.b(0.25, 29.0 + k * 1.6, 0, 1.0 if k % 3 == 0 else 0.6, 0.3, 0.56, 'gold' if k % 3 else 'glow')
    m.b(0, 48.5, 0, 1.2, 1.2, 0.5, 'steel', rot=(0, 0, 45), pivot=(0, 48.8, 0))
    # 気：文字盤（12の目盛りの輪）と2本の針
    ring(m, 'aura', 38.0, 6.0, 12, (0.5, 0.5, 0.5), 'gold', plane='xy', cz=-1.4)
    m.a(0, 38.0, -1.4, 0.4, 4.6, 0.3, 'glow')
    m.a(1.4, 37.8, -1.4, 3.0, 0.4, 0.3, 'gem')
    return m


BUILDERS = [hayate, oborozuki, kagero, shirokagami, narukami, meito, amakakeru, tokitachi]
AURA_SPIN = [140, 70, 110, 55, 90, 120, 80, 30]   # 度/秒


# ------------------------------------------------------------------ 出力
def faces(cube):
    u, v = swatch_uv(cube['mat'])
    big = [u + 1, v + 1]
    return {side: {'uv': big, 'uv_size': [6, 6]} for side in ('north', 'south', 'east', 'west', 'up', 'down')}


def geometry(i, m):
    bones = [{'name': 'prop', 'binding': 'q.item_slot_to_bone_name(c.item_slot)', 'pivot': [0, 24, 0]},
             {'name': 'blade', 'parent': 'prop', 'pivot': [0, 24, 0], 'cubes': []},
             {'name': 'aura', 'parent': 'blade', 'pivot': [0, 36, 0], 'cubes': []}]
    for bone in bones[1:]:
        for c in m.bones[bone['name']]:
            cube = {k: v for k, v in c.items() if k != 'mat'}
            cube['uv'] = faces(c)
            bone['cubes'].append(cube)
    return {'description': {'identifier': f'geometry.hakkai.legend_{i}', 'texture_width': TEX, 'texture_height': TEX,
                            'visible_bounds_width': 5, 'visible_bounds_height': 5, 'visible_bounds_offset': [0, 1.25, 0]},
            'bones': bones}


def palette(i):
    p = dict(BASE_PALETTE)
    p.update(PALETTES[i])
    return p


def texture(i):
    from PIL import Image
    img = Image.new('RGBA', (TEX, TEX), (0, 0, 0, 0))
    rnd = random.Random(7000 + i)
    pal = palette(i)
    for name in SWATCHES:
        r, g, b, glow = pal[name]
        u, v = swatch_uv(name)
        for y in range(CELL):
            for x in range(CELL):
                # 上が明るく下が暗い面の陰影と、細かな金属のむら
                shade = 1.12 - y * 0.035 + rnd.uniform(-0.05, 0.05)
                if name in ('wrap', 'wrap2') and (x + y) % 4 == 0:
                    shade -= 0.18
                if name == 'edge':
                    shade += 0.05
                c = tuple(max(0, min(255, round(ch * shade))) for ch in (r, g, b))
                # 発光する所はアルファを下げる（entity_emissive_alpha で光る）
                img.putpixel((u + x, v + y), (*c, 110 if glow else 255))
    return img


def project(m, i):
    """アイコン：モデルを正面（-Z から）見て、斜め45度に倒して 32x32 に描く。"""
    from PIL import Image
    pal = palette(i)
    S = 32
    quads = []
    for bone in ('blade', 'aura'):
        for c in m.bones[bone]:
            (ox, oy, oz), (sx, sy, sz) = c['origin'], c['size']
            rz = math.radians(c.get('rotation', [0, 0, 0])[2])
            px, py = c.get('pivot', [ox + sx / 2, oy + sy / 2, oz + sz / 2])[:2]
            ry = math.radians(c.get('rotation', [0, 0, 0])[1])
            w = abs(sx * math.cos(ry)) + abs(sz * math.sin(ry))
            corners = []
            cxm = ox + sx / 2
            for dx, dy in ((-w / 2, 0), (w / 2, 0), (w / 2, sy), (-w / 2, sy)):
                x, y = cxm + dx, oy + dy
                x, y = px + (x - px) * math.cos(rz) - (y - py) * math.sin(rz), py + (x - px) * math.sin(rz) + (y - py) * math.cos(rz)
                corners.append((x, y))
            quads.append((oz + sz, corners, c['mat'], bone == 'aura'))
    pts = [p for _, cs, _, _ in quads for p in cs]
    # 斜め45度（右上が切っ先）
    rot = lambda p: ((p[0] - 0) * math.cos(-math.pi / 4) - (p[1] - 24) * math.sin(-math.pi / 4),
                     (p[0] - 0) * math.sin(-math.pi / 4) + (p[1] - 24) * math.cos(-math.pi / 4))
    rp = [rot(p) for p in pts]
    minx, maxx = min(p[0] for p in rp), max(p[0] for p in rp)
    miny, maxy = min(p[1] for p in rp), max(p[1] for p in rp)
    span = max(maxx - minx, maxy - miny) or 1
    k = (S - 3) / span
    big = Image.new('RGBA', (S * 4, S * 4), (0, 0, 0, 0))
    from PIL import ImageDraw
    d = ImageDraw.Draw(big)
    for depth, cs, mat, aura in sorted(quads, key=lambda q: -q[0]):
        r, g, b, glow = pal[mat]
        poly = []
        for p in cs:
            x, y = rot(p)
            poly.append((((x - minx) * k + 1.5 + (S - 3 - (maxx - minx) * k) / 2) * 4,
                         (S - 1.5 - (y - miny) * k - (S - 3 - (maxy - miny) * k) / 2) * 4))
        col = (r, g, b, 200 if aura else 255)
        d.polygon(poly, fill=col, outline=(max(0, r - 90), max(0, g - 90), max(0, b - 90), 255))
    icon = big.resize((S, S), Image.Resampling.LANCZOS)
    # 縁取り：不透明な所のまわり1マスを濃い色に
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    px = icon.load()
    for y in range(S):
        for x in range(S):
            if px[x, y][3] > 60:
                out.putpixel((x, y), (*px[x, y][:3], 255))
            elif any(0 <= x + dx < S and 0 <= y + dy < S and px[x + dx, y + dy][3] > 60 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), (28, 24, 34, 255))
    return out.resize((64, 64), Image.Resampling.NEAREST)


def png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, format='PNG', optimize=True)
    return buf.getvalue()


def dump(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + '\n').encode('utf8')


def item(i, kind):
    src = json.loads((BP / 'items/warden_blade_0.json').read_text(encoding='utf8'))
    it = copy.deepcopy(src)
    d = it['minecraft:item']
    ident = f'hakkai:legend_{i}'
    d['description']['identifier'] = ident
    if kind != '剣':
        d['description']['menu_category'] = {'category': 'equipment'}
    c = d['components']
    c['minecraft:display_name']['value'] = f'item.{ident}.name'
    c['minecraft:icon'] = f'hakkai_legend_{i}'
    c['minecraft:damage'] = 28
    c['minecraft:durability'] = {'max_durability': 6000}
    c['minecraft:enchantable'] = {'slot': 'axe' if kind in ('斧', 'ハンマー') else 'sword', 'value': 18}
    c['minecraft:tags'] = {'tags': (['minecraft:is_sword'] if kind == '剣' else ['minecraft:is_axe'] if kind == '斧' else []) + ['minecraft:is_tool', 'minecraft:netherite_tier']}
    c['minecraft:glint'] = True
    c['minecraft:rarity'] = 'epic'
    c['minecraft:repairable'] = {'repair_items': [{'items': ['minecraft:netherite_scrap'], 'repair_amount': 1500}]}
    return it


def attachable(i):
    return {'format_version': '1.10.0', 'minecraft:attachable': {'description': {
        'identifier': f'hakkai:legend_{i}',
        'materials': {'default': 'entity_emissive_alpha', 'enchanted': 'entity_alphatest_glint'},
        'textures': {'default': f'textures/entity/hakkai_legend_{i}', 'enchanted': 'textures/misc/enchanted_item_glint'},
        'geometry': {'default': f'geometry.hakkai.legend_{i}'},
        'scripts': {'animate': [{'first': 'context.is_first_person'}, {'third': '!context.is_first_person'}, 'motion']},
        'animations': {'first': f'animation.hakkai.held.legend_{i}.first', 'third': f'animation.hakkai.held.legend_{i}.third',
                       'motion': f'animation.hakkai.legend.motion_{i}'},
        'render_controllers': ['controller.render.item_default']}}}


def motion():
    anims = {}
    for i, spin in enumerate(AURA_SPIN):
        anims[f'animation.hakkai.legend.motion_{i}'] = {'loop': True, 'bones': {
            'aura': {'rotation': [0, f'query.anim_time * {spin}', 0] if i not in (3, 7) else [0, 0, f'query.anim_time * {spin}'],
                     'position': [0, f'math.sin(query.anim_time * {90 + i * 12}) * 0.45', 0]},
            'blade': {'rotation': [0, 0, f'math.sin(query.anim_time * {70 + i * 6}) * 1.5']}}}
    return {'format_version': '1.8.0', 'animations': anims}


ELEMENT_TINT = [(0.62, 1, 0.78), (0.86, 0.82, 1), (1, 0.55, 0.25), (0.7, 0.92, 1), (1, 0.95, 0.4), (0.55, 0.85, 1), (0.92, 0.97, 1), (0.6, 1, 0.88)]
TEXTURES = ['hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark', 'hakkai_wind_spark']


def particles(i):
    r, g, b = ELEMENT_TINT[i]
    burst = {'format_version': '1.10.0', 'particle_effect': {
        'description': {'identifier': f'hakkai:legend_{i}', 'basic_render_parameters': {'material': 'particles_add', 'texture': f'textures/particle/{TEXTURES[i]}'}},
        'components': {
            'minecraft:emitter_rate_instant': {'num_particles': 26},
            'minecraft:emitter_lifetime_once': {'active_time': 0.1},
            'minecraft:emitter_shape_sphere': {'radius': 0.5, 'surface_only': True, 'direction': 'outwards'},
            'minecraft:particle_lifetime_expression': {'max_lifetime': '0.45 + variable.particle_random_1 * 0.35'},
            'minecraft:particle_initial_speed': 3.2,
            'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, 1.4, 0], 'linear_drag_coefficient': 3.2},
            'minecraft:particle_appearance_billboard': {'size': ['0.22 - variable.particle_age * 0.25', '0.22 - variable.particle_age * 0.25'], 'facing_camera_mode': 'lookat_xyz',
                                                        'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
            'minecraft:particle_appearance_tinting': {'color': {'gradient': {'0.0': [1, 1, 1, 1], '0.4': [r, g, b, 1], '1.0': [r * .6, g * .6, b * .6, 0]}, 'interpolant': 'variable.particle_age / variable.particle_lifetime'}}}}}
    trail = {'format_version': '1.10.0', 'particle_effect': {
        'description': {'identifier': f'hakkai:legend_{i}_trail', 'basic_render_parameters': {'material': 'particles_add', 'texture': f'textures/particle/{TEXTURES[i]}'}},
        'components': {
            'minecraft:emitter_rate_instant': {'num_particles': 3},
            'minecraft:emitter_lifetime_once': {'active_time': 0.05},
            'minecraft:emitter_shape_sphere': {'radius': 0.18, 'direction': 'outwards'},
            'minecraft:particle_lifetime_expression': {'max_lifetime': 0.6},
            'minecraft:particle_initial_speed': 0.25,
            'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, 0.6, 0], 'linear_drag_coefficient': 1.5},
            'minecraft:particle_appearance_billboard': {'size': ['0.32 - variable.particle_age * 0.45', '0.32 - variable.particle_age * 0.45'], 'facing_camera_mode': 'lookat_xyz',
                                                        'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
            'minecraft:particle_appearance_tinting': {'color': [r, g, b, 0.9]}}}}
    return burst, trail


def lang(path, lines_new):
    text = path.read_text(encoding='utf8')
    nl = '\r\n' if '\r\n' in text else '\n'
    lines = [x for x in text.split(nl) if not x.startswith('item.hakkai:legend_')]
    while lines and lines[-1] == '':
        lines.pop()
    return (nl.join(lines + lines_new) + nl).encode('utf8')


def build():
    files = {}
    geos = []
    atlas_path = RP / 'textures/item_texture.json'
    atlas = json.loads(atlas_path.read_text(encoding='utf8'))
    for i, (L, fn) in enumerate(zip(LEGENDS, BUILDERS)):
        m = fn()
        geos.append(geometry(i, m))
        files[RP / f'textures/entity/hakkai_legend_{i}.png'] = png_bytes(texture(i))
        files[RP / f'textures/items/hakkai_legend_{i}.png'] = png_bytes(project(m, i))
        files[RP / f'attachables/legend_{i}.json'] = dump(attachable(i))
        files[BP / f'items/legend_{i}.json'] = dump(item(i, L['kind']))
        burst, trail = particles(i)
        files[RP / f'particles/legend_{i}.json'] = dump(burst)
        files[RP / f'particles/legend_{i}_trail.json'] = dump(trail)
        atlas['texture_data'][f'hakkai_legend_{i}'] = {'textures': f'textures/items/hakkai_legend_{i}'}
    files[RP / 'models/entity/legend_weapons.geo.json'] = dump({'format_version': '1.16.0', 'minecraft:geometry': geos})
    files[RP / 'animations/legend_weapons.animation.json'] = dump(motion())
    files[atlas_path] = (json.dumps(atlas, ensure_ascii=False, indent=2) + '\n').encode('utf8') if atlas_path.read_bytes().endswith(b'\n') else json.dumps(atlas, ensure_ascii=False, indent=2).encode('utf8')
    files[RP / 'texts/ja_JP.lang'] = lang(RP / 'texts/ja_JP.lang', [f'item.hakkai:legend_{i}.name=§6伝説の銘品「{L["name"]}」' for i, L in enumerate(LEGENDS)])
    files[RP / 'texts/en_US.lang'] = lang(RP / 'texts/en_US.lang', [f'item.hakkai:legend_{i}.name=§6Legendary {L["en"]}' for i, L in enumerate(LEGENDS)])
    return files


def main():
    if sys.argv[1:] not in (['--write'], ['--check']):
        raise SystemExit('Use --write or --check')
    files = build()
    if sys.argv[1] == '--write':
        for p, data in files.items():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        print(f'{len(LEGENDS)} legend weapons: {len(files)} files written')
    else:
        stale = [str(p.relative_to(ROOT)) for p, data in files.items()
                 if p.suffix != '.png' and (not p.exists() or p.read_bytes() != data)]
        if stale:
            raise SystemExit('out of date (run tools/build_legend_weapons.py --write): ' + ', '.join(stale))
        print('legend weapons are current')


if __name__ == '__main__':
    main()
