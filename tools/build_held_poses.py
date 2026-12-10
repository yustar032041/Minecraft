#!/usr/bin/env python3
"""Solve how every held 3D item sits in the hand and write its animations.

Before v7.2.2 every held model reused the vanilla trident transform
(animation.hakkai.equipment.first/third).  Our models are built differently
from the trident (icon weapons lie diagonally, guns point along +X and are two
blocks long), so swords lay across the chest and guns poked into the head and
the middle of the screen.

For each attachable this tool reads the geometry, finds its grip, its pointing
direction and its flat side, and solves the bone rotation/position (and a scale
for the oversized guns) that put the grip in the hand and point the item the
way a player holds it.  The maths follows tools/preview_attachable.py, which
reproduces the game's binding rules and can render the result.

  python tools/build_held_poses.py --write     # regenerate
  python tools/build_held_poses.py --check     # tests: generated file is current

Output: ResourcePack/animations/held_pose.animation.json with
  animation.hakkai.held.<name>.first / .third   (per attachable)
  animation.hakkai.bow.draw_first is written to bow_draw.animation.json.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preview_attachable as pa  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons' / 'hakkai' / 'ResourcePack'
OUT = RP / 'animations' / 'held_pose.animation.json'
BOW_OUT = RP / 'animations' / 'bow_draw.animation.json'

GUN_LENGTH = {   # target overall length in model pixels (16 = one block)
    'war_pistol': 9.0, 'war_rifle': 19.0, 'war_shotgun': 19.0,
    'war_machine_gun': 21.0, 'war_cannon': 20.0, 'war_sniper': 23.0,
}
# Pistol grip centres (model x, y) from tools/build_war_held_models.py designs.
GUN_GRIP = {
    'war_pistol': (6.8, 26.6), 'war_rifle': (6.6, 26.8), 'war_shotgun': (6.2, 27.1),
    'war_machine_gun': (6.7, 26.9), 'war_cannon': (6.7, 26.6), 'war_sniper': (5.75, 27.1),
}


# ---------------------------------------------------------------- vectors
def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def mul(a, k):
    return tuple(x * k for x in a)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def norm(a):
    n = math.sqrt(dot(a, a))
    return tuple(x / n for x in a)


def frame(d, hint):
    d = norm(d)
    p = norm(sub(hint, mul(d, dot(hint, d))))
    return d, p, cross(d, p)


def linear(m):
    return [row[:3] for row in m[:3]]


def lin_apply(m, v):
    return tuple(sum(m[i][k] * v[k] for k in range(3)) for i in range(3))


def invert(m):
    """Inverse of an affine 4x4 whose 3x3 part is rotation*uniform scale."""
    r = linear(m)
    s2 = sum(r[0][k] ** 2 for k in range(3))
    rt = [[r[j][i] / s2 for j in range(3)] for i in range(3)]
    t = [m[i][3] for i in range(3)]
    ti = tuple(-x for x in lin_apply(rt, t))
    return [rt[0] + [ti[0]], rt[1] + [ti[1]], rt[2] + [ti[2]], [0, 0, 0, 1]]


def euler_zyx(r):
    """three.js 'ZYX' euler (radians) of a rotation matrix."""
    m31 = max(-1.0, min(1.0, r[2][0]))
    y = math.asin(-m31)
    if abs(m31) < 0.9999999:
        x = math.atan2(r[2][1], r[2][2])
        z = math.atan2(r[1][0], r[0][0])
    else:
        x = 0.0
        z = math.atan2(-r[0][1], r[1][1])
    return x, y, z


# ---------------------------------------------------------------- geometry
def bone_chain(geo, bone):
    """Matrix from a bone's own (Blockbench) space into the prop bone's parent
    space with the prop bone left untransformed."""
    bones = {b['name']: b for b in geo['bones']}
    m = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    name = bone
    while name in bones and name != 'prop':
        b = bones[name]
        m = pa.mat_mul(pa.bone_matrix(b.get('pivot', (0, 0, 0)), pa._vec(b.get('rotation'))), m)
        name = b.get('parent')
    return m


def cube_points(geo, bones=None):
    out = []
    for b in geo['bones']:
        if bones and b['name'] not in bones:
            continue
        for c in b.get('cubes', []) or []:
            o, s = c['origin'], c['size']
            out.append(((o[0] + s[0] / 2, o[1] + s[1] / 2, o[2] + s[2] / 2), s, b['name']))
    return out


def icon_spec(geo, at=0.12):
    """Icon-extruded weapons (tools/build_weapon_3d.mjs): the icon lies in the
    XY plane, handle at the bottom-left, tip at the top-right."""
    pts = cube_points(geo, {'weapon'})
    axis = norm((1, 1, 0))
    proj = [dot(p, axis) for p, _, _ in pts]
    lo, hi = min(proj), max(proj)
    length = hi - lo
    near = [p for (p, _, _), t in zip(pts, proj) if abs(t - (lo + length * at)) <= length * 0.1]
    # grip: on the handle, 12 % of the length up from its end (bows: the middle)
    centre = mul(tuple(sum(c) for c in zip(*near)), 1 / len(near))
    off = dot(centre, axis) - (lo + length * at)
    grip = sub(centre, mul(axis, off))
    return {'bone': 'weapon', 'grip': grip, 'dir': (1, 1, 0), 'side': (-1, 1, 0), 'length': length}


def blade_spec(geo):
    """Warden blades: the blade stands along +Y with the hilt at the bottom."""
    pts = cube_points(geo, {'blade'})
    ys = [p[1] for p, _, _ in pts]
    lo = min(p[1] - s[1] / 2 for p, s, _ in pts)
    hi = max(p[1] + s[1] / 2 for p, s, _ in pts)
    return {'bone': 'blade', 'grip': (0, lo + 2.2, 0), 'dir': (0, 1, 0), 'side': (-1, 0, 0), 'length': hi - lo}


def legend_spec(geo):
    """Legend weapons (tools/build_legend_weapons.py): built along +Y with the
    grip at (0, 24, 0). Long weapons (spears, hammers) shrink to 30 px."""
    pts = cube_points(geo, {'blade'})
    lo = min(p[1] - s[1] / 2 for p, s, _ in pts)
    hi = max(p[1] + s[1] / 2 for p, s, _ in pts)
    length = hi - lo
    return {'bone': 'blade', 'grip': (0, 24.0, 0), 'dir': (0, 1, 0), 'side': (-1, 0, 0), 'length': length,
            'scale': round(min(1.0, 30.0 / length), 3)}


def gun_spec(name, geo):
    pts = cube_points(geo, {'frame'})
    lo = min(p[0] - s[0] / 2 for p, s, _ in pts)
    hi = max(p[0] + s[0] / 2 for p, s, _ in pts)
    gx, gy = GUN_GRIP[name]
    return {'bone': 'weapon', 'grip': (gx, gy, 0), 'dir': (1, 0, 0), 'side': (0, 1, 0),
            'length': hi - lo, 'scale': round(GUN_LENGTH[name] / (hi - lo), 3)}


def trinket_spec(geo):
    pts = cube_points(geo)
    lo = [min(p[i] - s[i] / 2 for p, s, _ in pts) for i in range(3)]
    hi = [max(p[i] + s[i] / 2 for p, s, _ in pts) for i in range(3)]
    centre = tuple((a + b) / 2 for a, b in zip(lo, hi))
    return {'bone': 'prop', 'grip': (centre[0], lo[1] + (hi[1] - lo[1]) * 0.35, centre[2]),
            'dir': (0, 1, 0), 'side': (-1, 0, 0), 'length': hi[1] - lo[1]}


def shield_spec(geo):
    pts = cube_points(geo, {'weapon'})
    lo = [min(p[i] - s[i] / 2 for p, s, _ in pts) for i in range(3)]
    hi = [max(p[i] + s[i] / 2 for p, s, _ in pts) for i in range(3)]
    centre = tuple((a + b) / 2 for a, b in zip(lo, hi))
    return {'bone': 'weapon', 'grip': centre, 'dir': (0, 1, 0), 'side': (0, 0, -1), 'length': hi[1] - lo[1]}


# Target poses. "dir" is where the item points, "side" where its reference
# side faces.  Third person: world space of a standing player holding an item
# (Blockbench axes: the player faces -Z, its right hand is at +X).
# First person: camera space (x right, y up, z into the screen).
POSES = {
    'blade':   {'third': {'dir': (0.0, 0.42, -0.91), 'side': (0.0, 0.91, 0.42)},
                'first': {'dir': (-0.3, 0.78, 0.55), 'side': (-0.8, -0.45, 0.3)}},
    'gun':     {'third': {'dir': (0.0, 0.0, -1.0), 'side': (0.0, 1.0, 0.0)},
                'first': {'dir': (-0.10, 0.07, 1.0), 'side': (0.0, 1.0, 0.0)}},
    'trinket': {'third': {'dir': (0.0, 1.0, -0.15), 'side': (1.0, 0.0, 0.0)},
                'first': {'dir': (-0.2, 1.0, 0.2), 'side': (1.0, 0.0, 0.3)}},
    'shield':  {'third': {'dir': (0.0, 1.0, 0.0), 'side': (0.0, 0.0, -1.0)},
                'first': {'dir': (0.0, 1.0, 0.0), 'side': (0.25, 0.0, 1.0)}},
    'bow':     {'third': {'dir': (0.0, 0.55, -0.83), 'side': (0.0, -0.4, -1.0)},
                'first': {'dir': (-0.55, 0.75, 0.35), 'side': (0.0, 0.0, 1.0)}},
    'bow_draw': {'first': {'dir': (-0.12, 0.98, 0.1), 'side': (0.0, 0.0, 1.0)}},
}
# Small corrections of the grip target in the hand's own frame (model pixels):
# into the fist, a little in front of the knuckles.
GRIP_OFFSET = {'third': (0.0, -1.2, -0.6), 'first': (0.0, -1.2, -0.6)}
FIRST_SCALE = {'gun': 0.85, 'trinket': 0.8}


def world_dir(view, v):
    if view == 'third':
        return norm(v)
    return norm((-v[0], v[1], v[2]))      # camera space -> Blockbench space


def solve(identifier, kind, spec, view, pose_kind=None):
    geos, _, atts = pa._index(str(RP))
    att = atts[identifier]
    geo = geos[att['geometry']['default']]
    target = POSES[pose_kind or kind][view]
    # Where the hand is: the bound bone's frame, posed like the game does.
    hand = _hand_matrix(view)
    ri = pa.flip(pa.PLAYER['rightItem']['pivot'])
    bound = pa.mat_mul(hand, pa.translate((ri[0], ri[1] - 24, ri[2])))
    inv_bound = invert(bound)
    # model reference frame inside the prop bone (Blockbench space)
    chain = bone_chain(geo, spec['bone'])
    grip = pa.apply(chain, pa.flip(spec['grip']))
    d_model = lin_apply(linear(chain), pa.flip(spec['dir']))
    s_model = lin_apply(linear(chain), pa.flip(spec['side']))
    f1 = frame(d_model, s_model)
    d_t = lin_apply(linear(inv_bound), world_dir(view, target['dir']))
    s_t = lin_apply(linear(inv_bound), world_dir(view, target['side']))
    f2 = frame(d_t, s_t)
    # rotation R with R*f1[i] = f2[i]
    rot = [[sum(f2[k][i] * f1[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
    scale = spec.get('scale', 1.0) * (FIRST_SCALE.get(kind, 1.0) if view == 'first' else 1.0)
    # grip target: the rightItem pivot (= bound-local [0,24,0]) plus an offset
    # in the hand frame
    off = GRIP_OFFSET[view]
    h = add((0.0, 24.0, 0.0), pa.flip(off))
    pivot = (0.0, 24.0, 0.0)
    rg = lin_apply(rot, mul(sub(grip, pivot), scale))
    a = sub(sub(h, pivot), rg)
    x, y, z = euler_zyx(rot)
    rotation = [round(-math.degrees(x), 2) + 0.0, round(-math.degrees(y), 2) + 0.0, round(math.degrees(z), 2) + 0.0]
    position = [round(-a[0], 3) + 0.0, round(a[1], 3) + 0.0, round(a[2], 3) + 0.0]
    out = {'rotation': rotation, 'position': position}
    if abs(scale - 1.0) > 1e-6:
        out['scale'] = round(scale, 3)
    return out


def _hand_matrix(view):
    """World matrix of the rightItem bone for the given view."""
    pm = {}

    def player_matrix(name):
        if name in pm:
            return pm[name]
        b = pa.PLAYER[name]
        p = pa.POSES[view].get(name, {})
        m = pa.bone_matrix(b['pivot'], p.get('rotation', (0, 0, 0)), p.get('position', (0, 0, 0)))
        if b.get('parent'):
            m = pa.mat_mul(player_matrix(b['parent']), m)
        pm[name] = m
        return m
    return player_matrix('rightItem')


# ---------------------------------------------------------------- catalogue
def classify():
    """identifier -> (kind, spec) for every hand-held attachable."""
    geos, _, atts = pa._index(str(RP))
    out = {}
    for ident, d in sorted(atts.items()):
        name = ident.split(':', 1)[1]
        geo_id = d.get('geometry', {}).get('default', '')
        geo = geos.get(geo_id)
        if not geo or not any(b.get('binding') for b in geo['bones']):
            continue
        if geo_id.startswith('geometry.hakkai.war_') and geo_id.endswith('_held'):
            out[ident] = ('gun', gun_spec(name, geo))
        elif geo_id.startswith('geometry.hakkai.warden_blade_'):
            spec = blade_spec(geo)
            spec['scale'] = round(min(1.0, 21.0 / spec['length']), 3)
            out[ident] = ('blade', spec)
        elif geo_id.startswith('geometry.hakkai.legend_'):
            out[ident] = ('blade', legend_spec(geo))
        elif geo_id.startswith('geometry.hakkai.weapon_3d_'):
            weapon = next(b for b in geo['bones'] if b['name'] == 'weapon')
            if not weapon.get('rotation') or not weapon['rotation'][2]:
                out[ident] = ('shield', shield_spec(geo))
            elif 'pull_1' in d.get('geometry', {}):
                out[ident] = ('bow', icon_spec(geo, at=0.5))
            else:
                out[ident] = ('blade', icon_spec(geo))
        elif geo_id.startswith('geometry.hakkai.held_'):
            out[ident] = ('trinket', trinket_spec(geo))
    return out


def animation_name(ident, view):
    return f"animation.hakkai.held.{ident.split(':', 1)[1]}.{view}"


def generate():
    anims = {}
    cat = classify()
    for ident, (kind, spec) in cat.items():
        for view in ('third', 'first'):
            anims[animation_name(ident, view)] = {'loop': True, 'bones': {'prop': solve(ident, kind, spec, view)}}
    held = {'format_version': '1.10.0', 'animations': anims}
    bow = next((i for i, (k, _) in cat.items() if k == 'bow'), None)
    draw = None
    if bow:
        draw = {'format_version': '1.10.0', 'animations': {'animation.hakkai.bow.draw_first': {
            'loop': True, 'bones': {'prop': solve(bow, 'bow', cat[bow][1], 'first', 'bow_draw')}}}}
    return cat, held, draw


def attachable_updates():
    """Attachables that do not reference their own hand pose yet (warden blades
    and trinkets have no --check generator; the gun and icon generators emit
    the same names themselves)."""
    cat = classify()
    out = {}
    for f in sorted((RP / 'attachables').glob('*.json')):
        data = json.loads(f.read_text(encoding='utf-8'))
        d = data['minecraft:attachable']['description']
        ident = d.get('identifier')
        if ident not in cat:
            continue
        want = {view: animation_name(ident, view) for view in ('first', 'third')}
        if all(d.get('animations', {}).get(k) == v for k, v in want.items()):
            continue
        d.setdefault('animations', {}).update(want)
        out[f] = dump(data)
    return out


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2) + '\n'


def main():
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument('--write', action='store_true')
    mode.add_argument('--check', action='store_true')
    args = ap.parse_args()
    cat, held, draw = generate()
    files = {OUT: dump(held)}
    files.update(attachable_updates())
    if draw:
        files[BOW_OUT] = dump(draw)
    if args.write:
        for p, text in files.items():
            p.write_text(text, encoding='utf-8')
        kinds = {}
        for k, _ in cat.values():
            kinds[k] = kinds.get(k, 0) + 1
        print(f'held poses for {len(cat)} attachables: {kinds}')
    else:
        stale = [str(p.relative_to(ROOT)) for p, text in files.items()
                 if not p.exists() or p.read_text(encoding='utf-8') != text]
        if stale:
            raise SystemExit('out of date (run tools/build_held_poses.py --write): ' + ', '.join(stale))
        print('held poses are current')


if __name__ == '__main__':
    main()
