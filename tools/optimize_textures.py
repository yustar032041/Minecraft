"""Lossless texture-memory reductions for the resource pack.

Every change here keeps what the game draws pixel-for-pixel identical:

* MER maps that are one solid colour become a constant value in the texture
  set JSON (``"metalness_emissive_roughness": [r, g, b]``) and the PNG is removed.
* Normal maps that are completely flat (128,128,255) are removed from the
  texture set; a flat normal map is the same as no normal map.
* Entity/attachable textures are cropped to the area the model UVs actually
  use (right and bottom only, so no UV moves) and the geometry's
  ``texture_width``/``texture_height`` shrink by the same amount, so every UV
  still points at the same texels.  The MER and normal maps of the texture set
  are cropped identically.

    python tools/optimize_textures.py            # report only
    python tools/optimize_textures.py --apply    # rewrite files
    python tools/optimize_textures.py --check    # fail if something is left to do (tests)

Requires Pillow and numpy.
"""
import argparse
import collections
import hashlib
import io
import json
import math
import pathlib
import re
import sys

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack'
BP = ROOT / 'addons/hakkai/BehaviorPack'
STEP = 64        # cropped sizes are multiples of this
MARGIN = 2       # keep at least this many unused texels after the last UV
MIN_SIDE = 256   # only bother with textures at least this large
FLAT_NORMAL = (128, 128, 255)
CACHE = ROOT / 'build/.texture_cache'
GLINT = 'textures/misc/enchanted_'


def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def png_size(path):
    with Image.open(path) as im:
        return im.size


def solid_colour(path):
    with Image.open(path) as im:
        a = np.asarray(im.convert('RGBA'))
    first = a[0, 0]
    return tuple(int(x) for x in first) if (a == first).all() else None


# ---------------------------------------------------------------- texture sets
def texture_sets(rp=RP):
    for path in sorted(rp.rglob('*.texture_set.json')):
        yield path, load(path)


def layer_path(set_path, name):
    return set_path.parent / f'{name}.png'


def uniform_layers(rp=RP, apply=False):
    """Solid MER -> constant value, flat normal -> dropped."""
    changes = []
    referenced = collections.Counter()
    for set_path, data in texture_sets(rp):
        for key in ('metalness_emissive_roughness', 'normal'):
            value = data['minecraft:texture_set'].get(key)
            if isinstance(value, str):
                referenced[layer_path(set_path, value)] += 1
    for set_path, data in texture_sets(rp):
        ts = data['minecraft:texture_set']
        changed = False
        for key in ('metalness_emissive_roughness', 'normal'):
            value = ts.get(key)
            if not isinstance(value, str):
                continue
            png = layer_path(set_path, value)
            if not png.exists():
                continue
            colour = solid_colour(png)
            if colour is None:
                continue
            if key == 'normal':
                if colour[:3] != FLAT_NORMAL:
                    continue
                del ts[key]
            else:
                ts[key] = list(colour[:3])
            changed = True
            referenced[png] -= 1
            changes.append((set_path, key, png, colour[:3]))
        if changed and apply:
            dump(set_path, data)
    if apply:
        for _, _, png, _ in changes:
            if referenced[png] <= 0 and png.exists():
                png.unlink()
    return changes


# ---------------------------------------------------------------- UV cropping
def geometries(rp=RP):
    out = {}
    for path in sorted((rp / 'models').rglob('*.json')):
        try:
            data = load(path)
        except ValueError:
            continue
        for i, g in enumerate(data.get('minecraft:geometry', [])):
            out[g['description']['identifier']] = (path, i, g)
    return out


def uv_extent(g):
    """Largest u and v any cube face reads, in geometry texture units."""
    mx = my = 0.0
    for bone in g.get('bones', []):
        if 'poly_mesh' in bone or 'texture_meshes' in bone:
            return None
        for cube in bone.get('cubes', []):
            sx, sy, sz = cube.get('size', [0, 0, 0])
            uv = cube.get('uv', [0, 0])
            if isinstance(uv, dict):
                for face in uv.values():
                    u, v = face['uv']
                    us, vs = face.get('uv_size', [0, 0])
                    mx, my = max(mx, u, u + us), max(my, v, v + vs)
            else:
                u, v = uv
                # Box UV reads 2*(depth+width) by depth+height texels; round
                # fractional sizes up so the extent is never underestimated.
                cx, cy, cz = (math.ceil(abs(x)) for x in (sx, sy, sz))
                mx, my = max(mx, u + 2 * (cz + cx)), max(my, v + cz + cy)
    return mx, my


def set_layers(base_png):
    """The texture-set PNGs that must be cropped together with base_png."""
    out = [base_png]
    set_path = base_png.with_name(base_png.stem + '.texture_set.json')
    if set_path.exists():
        ts = load(set_path)['minecraft:texture_set']
        for key in ('metalness_emissive_roughness', 'normal', 'heightmap', 'metalness_emissive_roughness_subsurface'):
            if isinstance(ts.get(key), str) and layer_path(set_path, ts[key]).exists():
                out.append(layer_path(set_path, ts[key]))
    return out


def crop_plan(rp=RP, bp=BP):
    geos = geometries(rp)
    # Union textures and geometries that appear in the same client file.
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        parent[find(a)] = find(b)

    owners = set()
    for folder, key in (('entity', 'minecraft:client_entity'), ('attachables', 'minecraft:attachable')):
        for path in sorted((rp / folder).rglob('*.json')):
            desc = load(path).get(key, {}).get('description', {})
            # The vanilla enchantment glint is a scrolling overlay shared by
            # every armour piece; it does not tie their texture sizes together.
            nodes = [('t', t) for t in desc.get('textures', {}).values() if not t.startswith(GLINT)] + \
                    [('g', g) for g in desc.get('geometry', {}).values()]
            owners.add(path)
            for n in nodes[1:]:
                union(nodes[0], n)
            for n in nodes[:1]:
                find(n)
    groups = collections.defaultdict(set)
    for node in list(parent):
        groups[find(node)].add(node)

    # Everything outside entity/attachable files that names a texture or
    # geometry makes the group ineligible (atlases, particles, UI, blocks, scripts).
    other = []
    for path in rp.rglob('*.json'):
        if path not in owners and 'models' not in path.parts:
            other.append(path.read_text(encoding='utf-8-sig', errors='ignore'))
    for path in list(bp.rglob('*.json')) + list(bp.rglob('*.js')):
        if 'structures' not in path.parts:
            other.append(path.read_text(encoding='utf-8-sig', errors='ignore'))
    other = '\n'.join(other)

    plans, skipped = [], collections.Counter()
    for nodes in groups.values():
        textures = sorted(n[1] for n in nodes if n[0] == 't')
        geo_ids = sorted(n[1] for n in nodes if n[0] == 'g')
        if not textures or not geo_ids:
            continue
        pngs = [rp / (t + '.png') for t in textures]
        if not all(p.exists() for p in pngs):
            skipped['texture is not a pack png'] += 1
            continue
        sizes = {png_size(p) for p in pngs}
        if len(sizes) != 1:
            skipped['textures of different sizes'] += 1
            continue
        W, H = sizes.pop()
        if max(W, H) < MIN_SIDE:
            continue
        if any(re.search(r'["\']' + re.escape(t) + r'(?:\.png)?["\']', other) for t in textures):
            skipped['texture used outside entities'] += 1
            continue
        if any(g not in geos or g in other for g in geo_ids):
            skipped['geometry missing, inherited or shared'] += 1
            continue
        need_x = need_y = 0
        scales, ok = [], True
        for gid in geo_ids:
            path, index, g = geos[gid]
            ext = uv_extent(g)
            tw, th = g['description'].get('texture_width'), g['description'].get('texture_height')
            if ext is None or not tw or not th or W % tw or H % th:
                ok = False
                break
            sx, sy = W // tw, H // th
            if STEP % sx or STEP % sy:
                ok = False
                break
            need_x, need_y = max(need_x, ext[0] * sx), max(need_y, ext[1] * sy)
            scales.append((gid, sx, sy))
        if not ok:
            skipped['unsupported geometry'] += 1
            continue
        nw = min(W, math.ceil((need_x + MARGIN) / STEP) * STEP)
        nh = min(H, math.ceil((need_y + MARGIN) / STEP) * STEP)
        if (nw, nh) == (W, H):
            continue
        layers = [layer for p in pngs for layer in set_layers(p)]
        if any(png_size(layer) != (W, H) for layer in layers):
            skipped['texture-set layers of different sizes'] += 1
            continue
        plans.append({'textures': textures, 'layers': layers, 'from': (W, H), 'to': (nw, nh), 'geometries': scales})
    return plans, skipped


def apply_crops(plans, rp=RP):
    geos = geometries(rp)
    edited = {}
    for plan in plans:
        nw, nh = plan['to']
        for layer in plan['layers']:
            data = layer.read_bytes()
            key = hashlib.sha1(data + f'|crop|{nw}x{nh}|v1'.encode()).hexdigest()
            cached = CACHE / key[:2] / f'{key}.png'
            if not cached.exists():
                with Image.open(io.BytesIO(data)) as im:
                    im.load()
                    buf = io.BytesIO()
                    im.crop((0, 0, nw, nh)).save(buf, 'PNG', compress_level=9)
                cached.parent.mkdir(parents=True, exist_ok=True)
                cached.write_bytes(buf.getvalue())
            layer.write_bytes(cached.read_bytes())
        for gid, sx, sy in plan['geometries']:
            path, index, _ = geos[gid]
            data = edited.setdefault(path, load(path))
            desc = data['minecraft:geometry'][index]['description']
            desc['texture_width'], desc['texture_height'] = nw // sx, nh // sy
    for path, data in edited.items():
        dump(path, data)


def optimize(rp):
    """Apply every lossless reduction to a staged resource pack; return a summary."""
    rp = pathlib.Path(rp)
    uniform = uniform_layers(rp, apply=True)
    plans, _ = crop_plan(rp, rp.parent / 'BehaviorPack')
    apply_crops(plans, rp)
    problems = verify(rp, {gid for p in plans for gid, _, _ in p['geometries']})
    if problems:
        raise ValueError('texture optimisation broke references:\n' + '\n'.join(problems[:40]))
    return {'uniform_layers': len(uniform), 'cropped_groups': len(plans),
            'cropped_pngs': sum(len(p['layers']) for p in plans)}


def verify(rp=RP, only=None):
    """Every texture-set layer exists and every (edited) UV stays inside its texture."""
    problems = []
    for set_path, data in texture_sets(rp):
        for key, value in data['minecraft:texture_set'].items():
            if isinstance(value, str) and not any((set_path.parent / (value + ext)).exists() for ext in ('.png', '.tga', '.jpg')):
                problems.append(f'{set_path.relative_to(rp)}: {key} {value} missing')
    for gid, (path, _, g) in geometries(rp).items():
        if only is not None and gid not in only:
            continue
        ext = uv_extent(g)
        tw, th = g['description'].get('texture_width'), g['description'].get('texture_height')
        if ext and tw and th and (ext[0] > tw + 1e-6 or ext[1] > th + 1e-6):
            problems.append(f'{gid}: UV {ext} outside {tw}x{th}')
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--rp', default=str(RP))
    args = parser.parse_args()
    rp = pathlib.Path(args.rp)
    uniform = uniform_layers(rp, apply=args.apply)
    saved = sum(png_size(p)[0] * png_size(p)[1] for _, _, p, _ in uniform if p.exists()) if not args.apply else 0
    print(f'solid MER / flat normal layers: {len(uniform)}' + (f' ({saved * 4 / 2**20:.0f} MiB RGBA)' if saved else ''))
    plans, skipped = crop_plan(rp, rp.parent / 'BehaviorPack')
    px = sum((p['from'][0] * p['from'][1] - p['to'][0] * p['to'][1]) * len(p['layers']) for p in plans)
    print(f'UV crops: {len(plans)} groups, {sum(len(p["layers"]) for p in plans)} PNGs, {px * 4 / 2**20:.0f} MiB RGBA')
    for reason, n in skipped.most_common():
        print(f'  skipped {n}: {reason}')
    if args.apply:
        apply_crops(plans, rp)
        print('applied')
    elif args.check and (uniform or plans):
        print('texture optimisations are pending; run tools/optimize_textures.py --apply', file=sys.stderr)
        raise SystemExit(1)


if __name__ == '__main__':
    main()
