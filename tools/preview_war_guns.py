#!/usr/bin/env python3
"""Offline diagnostic preview of the firearm rigs (side view, gun-local frame).

Renders the rest pose and sampled frames of every part animation into one PNG
per gun so proportions and part travel can be reviewed.  This is NOT the
Bedrock renderer: Euler order, sign conventions and lighting are approximate.
Usage: preview_war_guns.py OUTDIR
"""
import json, math, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack'


def rot(angles):
    x, y, z = [math.radians(a) for a in angles]
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]
    ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]
    rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]
    def mm(a, b): return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
    return mm(rz, mm(ry, rx))


def apply(m, v): return [sum(m[i][k] * v[k] for k in range(3)) for i in range(3)]


def sample(track, t):
    if not track: return None
    keys = sorted((float(k), v) for k, v in track.items())
    if t <= keys[0][0]: return keys[0][1]
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t0 <= t <= t1:
            f = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            return [a + (b - a) * f for a, b in zip(v0, v1)]
    return keys[-1][1]


def render(geo, texture, anim, t, size=(420, 220), scale=9, hidden=()):
    bones = {b['name']: b for b in geo['bones']}
    tex = texture.convert('RGBA')
    def color(cube):
        f = cube['uv']['north']; u, v = f['uv']; w, h = f['uv_size']; px = tex.getpixel((min(1023, int((u + w / 2) * 8)), min(1023, int((v + h / 2) * 8))))
        return px
    def transform(name, p):
        # Apply bone chain up to (and including) 'kick', skipping prop/weapon.
        while name and name not in ('weapon', 'prop'):
            b = bones[name]; pv = b.get('pivot', [0, 0, 0]); tr = (anim or {}).get('bones', {}).get(name, {})
            pos = sample(tr.get('position'), t) or [0, 0, 0]; r = sample(tr.get('rotation'), t) or [0, 0, 0]
            sc = sample(tr.get('scale'), t) or [1, 1, 1]
            q = [(p[i] - pv[i]) * sc[i] for i in range(3)]
            rest = b.get('rotation') or [0, 0, 0]
            q = apply(rot([r[i] + rest[i] for i in range(3)]), q)
            p = [q[i] + pv[i] + pos[i] for i in range(3)]
            name = b.get('parent')
        return p
    im = Image.new('RGBA', size, (232, 236, 240, 255)); d = ImageDraw.Draw(im)
    faces = []
    for name, b in bones.items():
        if name in hidden: continue
        for c in b.get('cubes', []):
            o, s = c['origin'], c['size']
            corners = [[o[0] + s[0] * i, o[1] + s[1] * j, o[2] + s[2] * k] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
            if c.get('rotation'):
                pv = c['pivot']; m = rot(c['rotation'])
                corners = [[a + b for a, b in zip(apply(m, [p[i] - pv[i] for i in range(3)]), pv)] for p in corners]
            w = [transform(name, p) for p in corners]
            col = color(c)
            for idx, shade in [((0, 2, 6, 4), 1.0), ((1, 3, 7, 5), .7), ((2, 3, 7, 6), 1.15), ((0, 1, 5, 4), .6), ((0, 1, 3, 2), .8), ((4, 5, 7, 6), .8)]:
                pts = [w[i] for i in idx]
                depth = sum(p[2] for p in pts) / 4
                faces.append((depth, [(size[0] / 2 + (p[0] - 12) * scale, size[1] * .72 - (p[1] - 28) * scale) for p in pts],
                              tuple(max(0, min(255, int(ch * shade))) for ch in col[:3]) + (col[3],)))
    for depth, pts, col in sorted(faces, key=lambda f: -f[0]):
        if col[3] < 30: continue
        d.polygon(pts, fill=col, outline=(20, 20, 20, 255))
    return im


def main(out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    geos = {g['description']['identifier']: g for g in json.loads((RP / 'models/entity/war_held.geo.json').read_text())['minecraft:geometry']}
    anims = json.loads((RP / 'animations/war_gun_parts.animation.json').read_text())['animations']
    for name in ['war_pistol', 'war_shotgun', 'war_rifle', 'war_machine_gun', 'war_cannon', 'war_sniper']:
        geo = geos[f'geometry.hakkai.{name}_held']; tex = Image.open(RP / f'textures/items/hakkai_{name}_held.png')
        frames = [('rest', None, 0, ('muzzle_flash', 'backblast', 'casing', 'spare', 'optic', 'brake', 'mag_ext', 'cycle', 'tape', 'rank')),
                  ('mods', None, 0, ('muzzle_flash', 'backblast', 'casing', 'spare'))]
        for phase in ['fire_a', 'reload_out', 'reload_in', 'reload_rack']:
            a = anims[f'animation.hakkai.gun_part.{name[4:]}.{phase}']; L = a['animation_length']
            for f in (.02, .5, .97) if phase == 'fire_a' else (.3, .6, .95):
                frames.append((f'{phase} {f:.2f}', a, L * f if phase != 'fire_a' else (.02 if f == .02 else L * f), ('optic', 'brake', 'mag_ext', 'cycle', 'tape', 'rank') + (() if phase.startswith('fire') else ('muzzle_flash', 'backblast', 'casing'))))
        cols = 3; rows = math.ceil(len(frames) / cols); sheet = Image.new('RGBA', (420 * cols, 240 * rows), (255, 255, 255, 255))
        for i, (label, a, t, hidden) in enumerate(frames):
            im = render(geo, tex, a, t, hidden=hidden); ImageDraw.Draw(im).text((6, 4), f'{name} {label}', fill=(0, 0, 0, 255))
            sheet.paste(im, ((i % cols) * 420, (i // cols) * 240))
        sheet.save(out / f'{name}.png'); print('wrote', out / f'{name}.png')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/gun_preview')
