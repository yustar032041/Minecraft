#!/usr/bin/env python3
"""天蓋将の大鎧（tengai:shogun_*）の 1024px の塗り・形・装着（attachable）を作る。

八界風記と同じ作り：UV と鎧の形（64 単位の立体）は tools/build_icon_matched_armor.py、
絵の切り分け方は tools/build_unique_armor_art.py と同じ。元絵は art_sources/tengai_armor/
の 4 枚。凹凸（ノーマル）と金属感（メル写し）は色から作る近似。
"""
import json
from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps

from build_icon_matched_armor import UV, geometry, texture_maps

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/tengai/ResourcePack'
PARTS = {'shogun_helmet': 'helmet', 'shogun_chest': 'chest', 'shogun_leggings': 'leggings', 'shogun_boots': 'boots'}
# 親の素体の鎧の層を消して、この鎧だけを見せる（八界風記の attachable と同じ約束ごと）
SLOT_VAR = {
    'helmet': ('helmet_layer_visible', 'animation.armor.helmet.offset'),
    'chest': ('chest_layer_visible', 'animation.armor.chestplate.offset'),
    'leggings': ('leg_layer_visible', 'animation.armor.leggings.offset'),
    'boots': ('boot_layer_visible', 'animation.armor.boots.offset'),
}
SIZE = 1024
BASE = (30, 34, 48, 255)
# crop は元絵ごとの割合（build_unique_armor_art.py と同じ値。元絵の構図が同じため流用できる）
CROPS = {
    'chest': {'main': (.27, .2, .73, .92), 'back': (.39, .53, .48, .87), 'side': (.30, .28, .39, .76), 'trim': (.42, .10, .58, .24), 'detail': (.39, .31, .61, .70), 'left': (.03, .10, .34, .50), 'right': (.66, .10, .97, .50)},
    'helmet': {'main': (.33, .10, .67, .93), 'back': (.43, .18, .49, .53), 'side': (.24, .20, .37, .71), 'trim': (.43, .08, .57, .42), 'detail': (.39, .29, .61, .76), 'left': (.15, .13, .38, .72), 'right': (.62, .13, .85, .72)},
    'leggings': {'main': (.24, .09, .76, .60), 'back': (.31, .22, .42, .54), 'side': (.30, .2, .45, .75), 'trim': (.29, .10, .71, .24), 'detail': (.27, .31, .73, .65), 'left': (.24, .20, .49, .90), 'right': (.51, .20, .76, .90)},
    'boots': {'main': (.20, .06, .48, .69), 'back': (.30, .25, .43, .70), 'side': (.28, .18, .44, .75), 'trim': (.22, .08, .48, .24), 'detail': (.20, .22, .48, .62), 'left': (.19, .10, .49, .77), 'right': (.51, .10, .81, .77), 'toeleft': (.08, .72, .50, .96), 'toeright': (.50, .72, .92, .96)},
}


def render(part: str) -> Image.Image:
    im = Image.open(ROOT / f'art_sources/tengai_armor/tengai_{part}.png').convert('RGB')
    W, H = im.size
    tex = Image.new('RGBA', (SIZE, SIZE), BASE)
    scale = SIZE // 64

    def region(key, shade=1, symmetric=False, area=None):
        x, y, w, h = area or UV[key]
        crop = im.crop(tuple(round(v * (W if i % 2 == 0 else H)) for i, v in enumerate(CROPS[part][key])))
        if symmetric:
            # 兜の正面絵は中央の顔まわりを半分だけ鏡合わせにする（ jewel が二重になるのを防ぐ）
            if part == 'helmet' and key == 'main':
                crop = crop.crop((0, 0, (crop.width + 1) // 2, crop.height))
            half = ImageOps.fit(crop, (w * scale // 2, h * scale), Image.Resampling.LANCZOS)
            patch = Image.new('RGB', (w * scale, h * scale))
            patch.paste(half, (0, 0))
            patch.paste(ImageOps.mirror(half), (w * scale // 2, 0))
        else:
            patch = ImageOps.fit(crop, (w * scale, h * scale), Image.Resampling.LANCZOS)
        if shade != 1:
            patch = ImageEnhance.Brightness(patch).enhance(shade)
        tex.paste(patch.convert('RGBA'), (x * scale, y * scale))

    region('main', symmetric=part == 'helmet')
    region('back', .8, True)
    region('side', .85)
    # top は trim の元絵を別の島に貼る
    x, y, w, h = UV['top']
    crop = im.crop(tuple(round(v * (W if i % 2 == 0 else H)) for i, v in enumerate(CROPS[part]['trim'])))
    tex.paste(ImageOps.fit(crop, (w * scale, h * scale), Image.Resampling.LANCZOS).convert('RGBA'), (x * scale, y * scale))
    for n in ('detail', 'trim'):
        region(n)
    if part == 'boots':
        for n in ('toeleft', 'toeright'):
            region(n)
    for n in ('left', 'right'):
        # 袖は下のほうを静かに（肩の絵は上だけ）
        region(n, area=(UV[n][0], UV[n][1], UV[n][2], 9) if part == 'chest' else None)
    return tex


def attachable(name: str, part: str) -> dict:
    var, anim = SLOT_VAR[part]
    return {'format_version': '1.10.0', 'minecraft:attachable': {'description': {
        'identifier': f'tengai:{name}',
        'materials': {'default': 'armor', 'enchanted': 'armor_enchanted'},
        'textures': {'default': f'textures/armor/{name}', 'enchanted': 'textures/misc/enchanted_actor_glint'},
        'geometry': {'default': f'geometry.tengai.armor_{part}'},
        'scripts': {'parent_setup': f'variable.{var} = 0.0;', 'animate': ['offset']},
        'animations': {'offset': anim},
        'render_controllers': ['controller.render.armor'],
    }}}


def build(rp: Path = RP) -> list:
    texdir = rp / 'textures' / 'armor'
    texdir.mkdir(parents=True, exist_ok=True)
    (rp / 'attachables').mkdir(parents=True, exist_ok=True)
    names = []
    for name, part in PARTS.items():
        image = render(part)
        image.save(texdir / f'{name}.png')
        normal, mer = texture_maps(image)
        # 色から作った近似の凹凸は、なめらかにしてノイズを抑える（build_unique_armor_art.py と同じ）
        normal.resize((160, 160), Image.Resampling.BOX).resize((SIZE, SIZE), Image.Resampling.BILINEAR).save(texdir / f'{name}_n.png')
        mer.save(texdir / f'{name}_mer.png')
        (texdir / f'{name}.texture_set.json').write_text(json.dumps(
            {'format_version': '1.16.100', 'minecraft:texture_set': {'color': name, 'normal': f'{name}_n', 'metalness_emissive_roughness': f'{name}_mer'}},
            ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        (rp / 'attachables' / f'{name}.json').write_text(json.dumps(attachable(name, part), ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        names.append(name)
    # 鎧の形は八界風記のものと同じ UV の形。識別子だけ tengai のものにする
    geo = {'format_version': '1.16.0', 'minecraft:geometry': [geometry(part) for part in ('helmet', 'chest', 'leggings', 'boots')]}
    text = json.dumps(geo, ensure_ascii=False, indent=2) + '\n'
    (rp / 'models' / 'entity' / 'tengai_armor.geo.json').write_text(text.replace('geometry.hakkai.icon_armor_', 'geometry.tengai.armor_'), encoding='utf8')
    return names


if __name__ == '__main__':
    print(f'{len(build())} 天蓋将の大鎧の部位を書きました')
