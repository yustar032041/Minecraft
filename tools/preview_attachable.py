#!/usr/bin/env python3
"""Render how a held attachable sits on the player, without the game.

Reproduces the game's maths for a geometry bone bound with
``q.item_slot_to_bone_name(c.item_slot)``: the bound model is placed in the
rightItem bone's space with the extra -24 Y offset the game applies to bound
bones (see wiki.bedrock.dev/items/attachables, "Method 2"), the attachable's
first/third person animation is applied to its bones, and the player's arm is
posed like the game does (third person: holding pose -18 deg; first person:
the wiki's first-person guide pose).

  python tools/preview_attachable.py hakkai:war_rifle out.png

It also exposes ``held_points`` so tests can measure where the item ends up
(e.g. "nothing in front of the eyes", "the grip is in the hand").
"""
from __future__ import annotations

import json
import math
import re
import sys
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons' / 'hakkai' / 'ResourcePack'

# Vanilla player skeleton (Bedrock coordinates).
PLAYER = {
    'body': {'pivot': [0, 24, 0], 'cubes': [([-4, 12, -2], [8, 12, 4])]},
    'head': {'parent': 'body', 'pivot': [0, 24, 0], 'cubes': [([-4, 24, -4], [8, 8, 8])]},
    'rightArm': {'parent': 'body', 'pivot': [-5, 22, 0], 'cubes': [([-8, 12, -2], [4, 12, 4])]},
    'rightItem': {'parent': 'rightArm', 'pivot': [-6, 15, 1], 'cubes': []},
    'leftArm': {'parent': 'body', 'pivot': [5, 22, 0], 'cubes': [([4, 12, -2], [4, 12, 4])]},
    'rightLeg': {'pivot': [-1.9, 12, 0], 'cubes': [([-3.9, 0, -2], [4, 12, 4])]},
    'leftLeg': {'pivot': [1.9, 12, 0], 'cubes': [([-0.1, 0, -2], [4, 12, 4])]},
}
POSES = {
    # animation.player.holding: rightarm x = -18 while holding an item.
    'third': {'rightArm': {'rotation': [-18, 0, 0], 'position': [0, 0, 0]}},
    # wiki.bedrock.dev first-person guide for the right hand.
    'first': {'rightArm': {'rotation': [95, -45, 115], 'position': [13.5, -10, 12]}},
}
# First-person camera. With the guide arm pose the arm lies on the -X side
# at +Z, i.e. the first-person scene is seen looking towards +Z with the
# right-hand side at -X (Blockbench space).
EYE = (0.0, 24.0, 0.0)
FOV = 70.0
ASPECT = 16 / 9


def camera_space(p):
    """Blockbench-space point -> first-person camera space (x right, y up, z depth)."""
    return (-(p[0] - EYE[0]), p[1] - EYE[1], p[2] - EYE[2])


def _strip(text: str) -> str:
    return re.sub(r'(?m)^\s*//.*$', '', text)


def _load(path: Path):
    return json.loads(_strip(path.read_text(encoding='utf-8-sig')))


# ---------------------------------------------------------------- matrices
def mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def translate(v):
    return [[1, 0, 0, v[0]], [0, 1, 0, v[1]], [0, 0, 1, v[2]], [0, 0, 0, 1]]


def rotate(rx, ry, rz):
    """Bedrock euler rotation in degrees, converted the way Blockbench does
    (x mirrored -> x and y angles negated, three.js order 'ZYX')."""
    x, y, z = math.radians(-rx), math.radians(-ry), math.radians(rz)
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    mx = [[1, 0, 0, 0], [0, cx, -sx, 0], [0, sx, cx, 0], [0, 0, 0, 1]]
    my = [[cy, 0, sy, 0], [0, 1, 0, 0], [-sy, 0, cy, 0], [0, 0, 0, 1]]
    mz = [[cz, -sz, 0, 0], [sz, cz, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    return mat_mul(mz, mat_mul(my, mx))


def scale(s):
    return [[s, 0, 0, 0], [0, s, 0, 0], [0, 0, s, 0], [0, 0, 0, 1]]


def apply(m, p):
    return tuple(m[i][0] * p[0] + m[i][1] * p[1] + m[i][2] * p[2] + m[i][3] for i in range(3))


def flip(p):
    """Bedrock model coordinates -> right handed (Blockbench) coordinates."""
    return (-p[0], p[1], p[2])


def bone_matrix(pivot, rotation=(0, 0, 0), position=(0, 0, 0), size=1.0):
    p = flip(pivot)
    a = flip(position)
    return mat_mul(translate((p[0] + a[0], p[1] + a[1], p[2] + a[2])),
                   mat_mul(rotate(*rotation), mat_mul(scale(size), translate((-p[0], -p[1], -p[2])))))


# ---------------------------------------------------------------- resources
@lru_cache(maxsize=None)
def _index(rp: str):
    rp = Path(rp)
    geos, anims, atts = {}, {}, {}
    for f in (rp / 'models').rglob('*.json'):
        try:
            data = _load(f)
        except Exception:
            continue
        for g in data.get('minecraft:geometry', []) or []:
            geos[g['description']['identifier']] = g
    for f in (rp / 'animations').rglob('*.json'):
        try:
            data = _load(f)
        except Exception:
            continue
        anims.update(data.get('animations', {}))
    for f in (rp / 'attachables').rglob('*.json'):
        try:
            data = _load(f)
        except Exception:
            continue
        d = data.get('minecraft:attachable', {}).get('description', {})
        if d.get('identifier'):
            atts[d['identifier']] = d
    return geos, anims, atts


def _num(v):
    return float(v) if isinstance(v, (int, float)) else 0.0


def _vec(v, default=(0.0, 0.0, 0.0)):
    if v is None:
        return default
    if isinstance(v, (int, float)):
        return (float(v),) * 3
    if isinstance(v, dict):          # keyframes: use the first one
        first = v[sorted(v, key=float)[0]]
        if isinstance(first, dict):
            first = first.get('post', first.get('pre'))
        return _vec(first, default)
    return tuple(_num(x) for x in v)


def animation_bones(anim):
    out = {}
    for name, b in (anim or {}).get('bones', {}).items():
        sc = b.get('scale', 1)
        out[name.lower()] = {
            'rotation': _vec(b.get('rotation')),
            'position': _vec(b.get('position')),
            'scale': _num(sc) if isinstance(sc, (int, float)) else _vec(sc, (1, 1, 1))[0],
        }
    return out


def held_parts(identifier, view, rp=RP, geometry=None, animation=None):
    """World-space cubes of the player (posed) and of the held item.
    Returns (player_cubes, item_cubes); each cube is (bone, 8 corners)."""
    geos, anims, atts = _index(str(rp))
    att = atts.get(identifier, {})
    geo = geos[geometry or att.get('geometry', {}).get('default')]
    if isinstance(animation, dict) and view in animation:
        animation = animation[view]
    if animation is None:
        animation = att.get('animations', {}).get(view)
    pose = animation_bones(anims.get(animation)) if isinstance(animation, str) else animation_bones(animation)

    # player bones
    pm = {}
    def player_matrix(name):
        if name in pm:
            return pm[name]
        b = PLAYER[name]
        p = POSES[view].get(name, {})
        m = bone_matrix(b['pivot'], p.get('rotation', (0, 0, 0)), p.get('position', (0, 0, 0)))
        if b.get('parent'):
            m = mat_mul(player_matrix(b['parent']), m)
        pm[name] = m
        return m
    players = []
    for name, b in PLAYER.items():
        if view == 'first' and name not in ('rightArm',):
            continue
        for origin, size in b['cubes']:
            players.append((name, [apply(player_matrix(name), flip(c)) for c in corners(origin, size)]))

    # item bones
    bones = {b['name']: b for b in geo['bones']}
    hand = player_matrix('rightItem')
    ri = flip(PLAYER['rightItem']['pivot'])
    bound = mat_mul(hand, translate((ri[0], ri[1] - 24, ri[2])))
    im = {}
    def item_matrix(name):
        if name in im:
            return im[name]
        b = bones[name]
        a = pose.get(name.lower(), {})
        rot = tuple(r + q for r, q in zip(_vec(b.get('rotation')), a.get('rotation', (0, 0, 0))))
        m = bone_matrix(b.get('pivot', (0, 0, 0)), rot, a.get('position', (0, 0, 0)), a.get('scale', 1.0))
        if b.get('parent') in bones:
            m = mat_mul(item_matrix(b['parent']), m)
        elif b.get('binding'):
            m = mat_mul(bound, m)
        else:
            m = mat_mul(bound, m)
        im[name] = m
        return m
    items = []
    for name, b in bones.items():
        for c in b.get('cubes', []) or []:
            m = item_matrix(name)
            if c.get('rotation'):
                m = mat_mul(m, bone_matrix(c.get('pivot', (0, 0, 0)), c['rotation']))
            inf = c.get('inflate', 0)
            o = [c['origin'][i] - inf for i in range(3)]
            s = [c['size'][i] + 2 * inf for i in range(3)]
            items.append((name, [apply(m, flip(p)) for p in corners(o, s)]))
    return players, items


def corners(origin, size):
    x, y, z = origin
    w, h, d = size
    return [(x + dx, y + dy, z + dz) for dx in (0, w) for dy in (0, h) for dz in (0, d)]


def held_points(identifier, view, **kw):
    _, items = held_parts(identifier, view, **kw)
    return [p for _, cs in items for p in cs]


# ---------------------------------------------------------------- metrics
def first_person_view(points):
    """Project item points onto the first-person screen (x right, y up,
    -1..1 at the edges of a 70 deg vertical / 16:9 view)."""
    f = 1 / math.tan(math.radians(FOV / 2))
    out = []
    for p in points:
        x, y, z = camera_space(p)
        if z <= 0.5:           # behind the camera
            out.append(None)
            continue
        out.append((x * f / z / ASPECT, y * f / z))
    return out


def screen_cover(identifier, rp=RP, **kw):
    """How the item sits in first person: fraction of its projected points
    in the central 40% of the screen, and the projected centre."""
    pts = [p for p in first_person_view(held_points(identifier, 'first', rp=rp, **kw)) if p]
    if not pts:
        return {'central': 0.0, 'centre': None, 'visible': 0}
    central = sum(1 for x, y in pts if abs(x) < 0.4 and abs(y) < 0.4) / len(pts)
    cx = sum(x for x, _ in pts) / len(pts)
    cy = sum(y for _, y in pts) / len(pts)
    return {'central': central, 'centre': (cx, cy), 'visible': len(pts)}


def head_overlap(identifier, rp=RP, **kw):
    """Fraction of item points inside the (slightly grown) head box in third person."""
    pts = held_points(identifier, 'third', rp=rp, **kw)
    lo, hi = (-4.5, 23.5, -4.5), (4.5, 32.5, 4.5)
    inside = sum(1 for p in pts if all(lo[i] <= p[i] <= hi[i] for i in range(3)))
    return inside / max(1, len(pts))


# ---------------------------------------------------------------- render
def render(identifier, out, rp=RP, size=480, self_yaw=40, **kw):
    from PIL import Image, ImageDraw
    img = Image.new('RGB', (size * 2, size), (40, 44, 52))
    draw = ImageDraw.Draw(img)
    for panel, view in enumerate(('third', 'first')):
        players, items = held_parts(identifier, view, rp=rp, **kw)
        faces = []
        for kind, cubes in (('player', players), ('item', items)):
            for bone, cs in cubes:
                for idx in ((0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)):
                    faces.append((kind, bone, [cs[i] for i in idx]))
        def project(p):
            if view == 'third':      # camera in front of the player, a little to its right and above
                # orthographic camera in front of the player (it faces -Z), seen from its right
                yaw, pitch = math.radians(self_yaw), math.radians(12)
                x, y, z = -p[0], p[1] - 18, -p[2]          # turn 180 deg: look at the face
                x, z = x * math.cos(yaw) - z * math.sin(yaw), x * math.sin(yaw) + z * math.cos(yaw)
                y, z = y * math.cos(pitch) - z * math.sin(pitch), y * math.sin(pitch) + z * math.cos(pitch)
                k = size / 52
                return (panel * size + size / 2 + x * k, size / 2 - y * k), z
            x, y, z = camera_space(p)
            z = max(z, 0.3)
            f = 1 / math.tan(math.radians(FOV / 2))
            return (panel * size + size / 2 + x * f / z / ASPECT * size / 2, size / 2 - y * f / z * size / 2), -z
        drawn = []
        for kind, bone, quad in faces:
            pts = [project(p) for p in quad]
            depth = sum(d for _, d in pts) / 4
            drawn.append((depth, kind, bone, [xy for xy, _ in pts]))
        drawn.sort(key=lambda t: t[0] if view == "third" else -t[0])
        for depth, kind, bone, poly in drawn:
            if kind == 'player':
                col = (170, 140, 120) if bone in ('head', 'rightArm', 'leftArm') else (70, 110, 170)
            else:
                h = sum(map(ord, bone)) * 47 % 255
                col = (200, 90 + h % 120, 60 + (h * 3) % 150)
            draw.polygon(poly, fill=col, outline=(20, 20, 20))
        draw.text((panel * size + 8, 8), f'{identifier}  {view} person', fill=(255, 255, 255))
        if view == 'first':
            draw.rectangle([size + size * 0.3, size * 0.3, size + size * 0.7, size * 0.7], outline=(255, 255, 0))
    img.save(out)


if __name__ == '__main__':
    ident, out = sys.argv[1], sys.argv[2]
    rp = Path(sys.argv[3]) if len(sys.argv) > 3 else RP
    render(ident, out, rp=rp)
    print('first person', screen_cover(ident, rp=rp), 'head overlap', round(head_overlap(ident, rp=rp), 3))
