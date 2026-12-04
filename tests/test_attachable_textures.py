"""Every attachable's texture exists and its geometry samples visible pixels.

Covers the final-boss weapons (ult_*, warden_blade_*) that were reported as
untextured, in the source pack and in each built edition (after the lossless
texture crop of tools/optimize_textures.py rewrote UVs).
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import preview_attachable as pa  # noqa: E402

PACKS = [ROOT / 'addons/hakkai/ResourcePack'] + sorted((ROOT / 'build/editions').glob('*/ResourcePack'))


def faces(cube):
    uv = cube.get('uv')
    if isinstance(uv, dict):
        return [(v['uv'], v.get('uv_size', [1, 1])) for v in uv.values()]
    if isinstance(uv, list):
        w, h, d = cube['size']
        return [([uv[0] + d, uv[1] + d], [w, h])]
    return []


def problems(rp):
    geos, _, atts = pa._index(str(rp))
    out = {}
    for ident, d in sorted(atts.items()):
        geo = geos.get(d.get('geometry', {}).get('default'))
        tex = d.get('textures', {}).get('default')
        assert geo, f'{rp}: {ident} geometry missing'
        path = next((rp / (tex + e) for e in ('.png', '.tga') if (rp / (tex + e)).exists()), None)
        if path is None:
            out[ident] = 'texture file missing: ' + tex
            continue
        alpha = Image.open(path).convert('RGBA').getchannel('A')
        W, H = alpha.size
        sx = W / geo['description'].get('texture_width', 16)
        sy = H / geo['description'].get('texture_height', 16)
        total = empty = outside = 0
        for b in geo['bones']:
            for c in b.get('cubes', []) or []:
                for (u, v), (w, h) in faces(c):
                    total += 1
                    x0, x1 = sorted([u * sx, (u + w) * sx])
                    y0, y1 = sorted([v * sy, (v + h) * sy])
                    if x0 < -0.01 or y0 < -0.01 or x1 > W + 0.01 or y1 > H + 0.01:
                        outside += 1
                        continue
                    box = (int(x0), int(y0), max(int(x0) + 1, round(x1)), max(int(y0) + 1, round(y1)))
                    if alpha.crop(box).getextrema()[1] == 0:
                        empty += 1
        if outside or (total and empty / total > 0.3):
            out[ident] = f'{total} faces, {empty} transparent, {outside} outside the texture'
    return out


def test_attachable_textures_render():
    for rp in PACKS:
        bad = problems(rp)
        assert not bad, f'{rp}: {bad}'
        _, _, atts = pa._index(str(rp))
        if (rp / 'attachables/ult_sword.json').exists():
            for ident in ['hakkai:ult_sword', 'hakkai:ult_axe'] + [f'hakkai:warden_blade_{i}' for i in range(8)]:
                assert ident in atts, (rp, ident)
