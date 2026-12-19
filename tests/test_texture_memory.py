"""Build-time texture memory steps on a tiny synthetic pack (no game involved)."""
import json
import pathlib
import sys
import tempfile

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import optimize_textures  # noqa: E402
import texture_tiers  # noqa: E402


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data), encoding='utf-8')


def make_pack(tmp):
    rp, bp = tmp / 'ResourcePack', tmp / 'BehaviorPack'
    bp.mkdir()
    write(rp / 'manifest.json', {'format_version': 2, 'header': {'name': 'x'}, 'modules': []})
    Image.new('RGBA', (16, 16)).save(rp / 'pack_icon.png')
    tex = rp / 'textures/entity'
    rng = np.random.default_rng(1)
    colour = rng.integers(0, 256, (1024, 1024, 4), dtype=np.uint8)
    colour[..., 3] = 255
    tex.mkdir(parents=True)
    Image.fromarray(colour, 'RGBA').save(tex / 'mob.png')
    Image.new('RGB', (1024, 1024), (72, 0, 165)).save(tex / 'mob_mer.png')
    Image.new('RGB', (1024, 1024), (128, 128, 255)).save(tex / 'mob_n.png')
    write(tex / 'mob.texture_set.json', {'format_version': '1.16.100', 'minecraft:texture_set': {
        'color': 'mob', 'normal': 'mob_n', 'metalness_emissive_roughness': 'mob_mer'}})
    # UVs reach u=40, v=20 in a 64x64 geometry -> 16 texels per unit.
    write(rp / 'models/entity/mob.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [{
        'description': {'identifier': 'geometry.test.mob', 'texture_width': 64, 'texture_height': 64},
        'bones': [{'name': 'b', 'cubes': [
            {'origin': [0, 0, 0], 'size': [4, 4, 4], 'uv': [24, 4]},                       # box: to (40, 12)
            {'origin': [0, 0, 0], 'size': [1, 1, 1], 'uv': {'north': {'uv': [0, 18], 'uv_size': [2, 2]}}},
        ]}]}]})
    write(rp / 'entity/mob.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'test:mob', 'textures': {'default': 'textures/entity/mob'},
        'geometry': {'default': 'geometry.test.mob'}}}})
    return rp, colour


def test_lossless_then_tiers():
    with tempfile.TemporaryDirectory() as tmp:
        rp, colour = make_pack(pathlib.Path(tmp))
        summary = optimize_textures.optimize(rp)
        assert summary == {'uniform_layers': 2, 'cropped_groups': 1, 'cropped_pngs': 1}
        ts = json.loads((rp / 'textures/entity/mob.texture_set.json').read_text())['minecraft:texture_set']
        assert ts['metalness_emissive_roughness'] == [72, 0, 165] and 'normal' not in ts
        assert not (rp / 'textures/entity/mob_mer.png').exists() and not (rp / 'textures/entity/mob_n.png').exists()
        # u reaches 40*16=640 -> 704 (next multiple of 64 after a 2 texel margin); v 20*16=320 -> 384
        with Image.open(rp / 'textures/entity/mob.png') as im:
            assert im.size == (704, 384)
            assert np.array_equal(np.asarray(im), colour[:384, :704])      # same texels, nothing moved
        desc = json.loads((rp / 'models/entity/mob.geo.json').read_text())['minecraft:geometry'][0]['description']
        assert (desc['texture_width'], desc['texture_height']) == (44, 24)  # 704/16, 384/16
        assert optimize_textures.verify(rp) == []

        report = texture_tiers.add_subpacks(rp)
        manifest = json.loads((rp / 'manifest.json').read_text())
        assert [s['memory_tier'] for s in manifest['subpacks']] == [0, 12, 32]
        with Image.open(rp / 'subpacks/standard/textures/entity/mob.png') as im:
            assert im.size == (352, 192)                                    # 704 > 512 -> halved
        with Image.open(rp / 'subpacks/light/textures/entity/mob.png') as im:
            assert im.size == (176, 96)
        assert (rp / 'subpacks/high/pack_icon.png').exists()
        assert report['high']['colour_mib'] >= report['standard']['colour_mib'] >= report['light']['colour_mib']


def test_reduction_filters():
    # A cut-out edge must not pick up the colour of fully transparent texels.
    a = np.zeros((2, 2, 4), np.uint8)
    a[0, 0] = (200, 10, 10, 255)
    a[1, 1] = (0, 255, 0, 0)
    out = np.asarray(texture_tiers.reduce_image(Image.fromarray(a, 'RGBA'), 2, 'colour'))
    assert tuple(out[0, 0]) == (200, 10, 10, 64)
    # Normal maps stay unit length.
    n = np.full((2, 2, 3), (128, 128, 255), np.uint8)
    n[0, 0] = (255, 128, 128)
    v = np.asarray(texture_tiers.reduce_image(Image.fromarray(n, 'RGB'), 2, 'normal')).astype(float) / 127.5 - 1
    assert abs(np.linalg.norm(v[0, 0]) - 1) < 0.02


def test_flatten_to_standard():
    with tempfile.TemporaryDirectory() as tmp:
        rp, _ = make_pack(pathlib.Path(tmp))
        report = texture_tiers.flatten_to_standard(rp)
        manifest = json.loads((rp / 'manifest.json').read_text())
        assert report['files'] == 3
        assert 'subpacks' not in manifest
        assert not (rp / 'subpacks').exists()
        for name in ('mob.png', 'mob_mer.png', 'mob_n.png'):
            with Image.open(rp / 'textures/entity' / name) as im:
                assert im.size == (512, 512)
        assert json.loads((rp / 'textures/entity/mob.texture_set.json').read_text())['minecraft:texture_set']['normal'] == 'mob_n'


if __name__ == '__main__':
    test_lossless_then_tiers()
    test_reduction_filters()
    test_flatten_to_standard()
    print('texture memory steps OK')
