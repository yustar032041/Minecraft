"""Static checks; these do not replace importing and playing in Bedrock."""
import json
import pathlib
import struct
import uuid
import zlib

root = pathlib.Path(__file__).resolve().parents[1] / 'addons/hakkai'
bp, rp = root / 'BehaviorPack', root / 'ResourcePack'
RELEASE_VERSION = [int(x) for x in json.loads((root / 'editions.json').read_text(encoding='utf-8'))['release'].split('.')]
errors = []

def load(path):
    try:
        return json.loads(path.read_text(encoding='utf-8-sig'))
    except (ValueError, OSError) as exc:
        errors.append(f'{path}: {exc}')
        return {}

for pack in (bp, rp):
    for path in pack.rglob('*.json'):
        load(path)

manifests = [load(bp / 'manifest.json'), load(rp / 'manifest.json')]
seen = set()
for manifest in manifests:
    parts = [manifest.get('header', {}), *manifest.get('modules', [])]
    for part in parts:
        value = part.get('uuid', '')
        try:
            uuid.UUID(value)
        except ValueError:
            errors.append(f'invalid UUID: {value}')
        if value in seen:
            errors.append(f'duplicate manifest UUID: {value}')
        seen.add(value)
        if part.get('version') != RELEASE_VERSION:
            errors.append(f'incorrect pack version: {part}')
if not any(d.get('uuid') == manifests[1].get('header', {}).get('uuid') and d.get('version') == RELEASE_VERSION
           for d in manifests[0].get('dependencies', [])):
    errors.append(f'BP does not reference RP at {RELEASE_VERSION}')

# v2.3.4 修正の再発防止: manifest の最上位キーは公式ドキュメントのものだけ。
# ルートに古い "version" が残ると、実機が header.version の代わりにそれを読んだ場合
# BP→RP の依存バージョン照合が壊れ、ワールドに入らなくなる（v2.2.2〜v2.3.7 で実際に
# ルート version [2,2,1] が凍結し、依存 [2,2,2]〜[2,3,4] と乖離していた）。
ALLOWED_MANIFEST_KEYS = {'format_version', 'header', 'modules', 'dependencies',
                         'capabilities', 'subpacks', 'settings', 'base_game_version'}
tengai_root = root.parents[0] / 'tengai'
tengai_manifests = [load(tengai_root / 'BehaviorPack' / 'manifest.json'),
                    load(tengai_root / 'ResourcePack' / 'manifest.json')]
for name, manifest in (('hakkai BP', manifests[0]), ('hakkai RP', manifests[1]),
                       ('tengai BP', tengai_manifests[0]), ('tengai RP', tengai_manifests[1])):
    unknown = set(manifest) - ALLOWED_MANIFEST_KEYS
    if unknown:
        errors.append(f'{name} manifest: undocumented root keys {sorted(unknown)}')
if tengai_manifests[0].get('dependencies') and tengai_manifests[1].get('header'):
    tengai_rp_version = tengai_manifests[1]['header'].get('version')
    if not any(d.get('uuid') == tengai_manifests[1].get('header', {}).get('uuid')
               and d.get('version') == tengai_rp_version
               for d in tengai_manifests[0].get('dependencies', [])):
        errors.append(f'tengai BP does not reference tengai RP at {tengai_rp_version}')

declared_content = set()
for directory in ('items', 'blocks', 'entities', 'recipes', 'features', 'feature_rules'):
    ids = {}
    for path in (bp / directory).glob('*.json'):
        for value in load(path).values():
            if not isinstance(value, dict):
                continue
            desc = value.get('description', {})
            ident = desc.get('identifier') if isinstance(desc, dict) else None
            if ident in ids:
                errors.append(f'duplicate identifier {ident}: {ids[ident]} / {path}')
            if ident:
                ids[ident] = path
                if directory in ('items', 'blocks', 'entities'):
                    declared_content.add(ident)

def custom_item_refs(value):
    if isinstance(value, dict):
        for key, item in value.items():
            if key in ('item', 'name') and isinstance(item, str) and item.startswith('hakkai:'):
                yield item
            else:
                yield from custom_item_refs(item)
    elif isinstance(value, list):
        for item in value:
            yield from custom_item_refs(item)

for folder in ('recipes', 'loot_tables'):
    for path in (bp / folder).rglob('*.json'):
        for ref in custom_item_refs(load(path)):
            if ref not in declared_content:
                errors.append(f'{path}: undefined custom content {ref}')

# 実機のハードリミット: クラフトは 3x3（成分は最大 9・成形は 3x3・成果は 64 まで）。
# これを超えるレシピは実機で不正になる（v2.3.11 修正の再発防止）。
for path in (bp / 'recipes').rglob('*.json'):
    doc = load(path)
    for kind, recipe in doc.items():
        if not kind.startswith('minecraft:recipe_') or not isinstance(recipe, dict):
            continue
        if kind == 'minecraft:recipe_furnace':
            if not isinstance(recipe.get('input'), str) or not isinstance(recipe.get('output'), str):
                errors.append(f'{path}: furnace recipe needs string input/output')
            continue
        ingredients = recipe.get('ingredients', [])
        if isinstance(ingredients, dict):
            ingredients = [ingredients]
        if len(ingredients) > 9:
            errors.append(f'{path}: {len(ingredients)} ingredients (device limit 9)')
        if recipe.get('result', {}).get('count', 1) > 64:
            errors.append(f'{path}: result count over 64')
        if kind == 'minecraft:recipe_shaped':
            pattern = recipe.get('pattern', [])
            if len(pattern) > 3 or any(len(row) > 3 for row in pattern):
                errors.append(f'{path}: pattern larger than 3x3')
            missing = {c for row in pattern for c in row} - {' '} - set(recipe.get('key', {}))
            if missing:
                errors.append(f'{path}: pattern keys missing {sorted(missing)}')

atlas = load(rp / 'textures/item_texture.json').get('texture_data', {})
for path in (bp / 'items').glob('*.json'):
    item = load(path).get('minecraft:item', {})
    icon = item.get('components', {}).get('minecraft:icon')
    if isinstance(icon, dict):
        icon = icon.get('textures', {}).get('default')
    entry = atlas.get(icon)
    if not entry:
        errors.append(f'{path}: missing item icon {icon}')
        continue
    texture = entry.get('textures')
    if isinstance(texture, str) and not any((rp / (texture + ext)).is_file() for ext in ('.png', '.tga')):
        errors.append(f'{path}: missing texture {texture}')
# Validate every PNG, including CRCs and the IEND marker. A .png extension
# alone is not enough (older assets were accidentally stored as base64 text).
for path in rp.rglob('*.png'):
    try:
        data = path.read_bytes()
        if data[:8] != b'\x89PNG\r\n\x1a\n':
            raise ValueError('invalid PNG signature')
        offset, ended = 8, False
        while offset < len(data):
            if offset + 12 > len(data):
                raise ValueError('truncated PNG chunk')
            length = struct.unpack_from('>I', data, offset)[0]
            end = offset + 12 + length
            if end > len(data):
                raise ValueError('truncated PNG data')
            kind = data[offset+4:offset+8]
            crc = struct.unpack_from('>I', data, offset+8+length)[0]
            if zlib.crc32(data[offset+4:offset+8+length]) & 0xffffffff != crc:
                raise ValueError('PNG CRC mismatch')
            offset = end
            if kind == b'IEND':
                ended = True
                break
        if not ended or offset != len(data):
            raise ValueError('missing IEND or trailing PNG data')
    except (OSError, ValueError, struct.error) as exc:
        errors.append(f'{path}: {exc}')

# The newly redrawn icons and their PBR companions must stay the same size.
progress = load(root.parents[1] / 'texture_progress.json')
for icon in sum((progress.get(group, []) for group in ('redrawn_existing', 'derived_existing', 'derived_extra_existing', 'refined_misc_existing', 'provisional_misc_existing', 'planned_art_only')), []):
    name = 'hakkai_' + icon
    directory = rp / 'textures/items'
    # These eight hand-painted blades intentionally have only a color icon.
    # Texture sets are optional in Bedrock; no exception applies to armor.
    optional_blades = {f'warden_blade_{i}' for i in range(8)}
    set_path = directory / (name + '.texture_set.json')
    color_only = icon in optional_blades and not set_path.exists()
    texture_set = {} if color_only else load(set_path).get('minecraft:texture_set', {})
    channels = (('color', name),) if color_only else (('color', name), ('normal', name + '_normal'),
                              ('metalness_emissive_roughness', name + '_mer'))
    for channel, expected in channels:
        if not color_only and texture_set.get(channel) != expected:
            errors.append(f'{name}: wrong {channel} texture reference')
        path = directory / (expected + '.png')
        try:
            header = path.read_bytes()[:24]
            source = root.parents[1] / 'art_sources/mob_drop_elements' / (icon.removeprefix('drop_element_') + '.png')
            bespoke_drop = icon.startswith('drop_element_') and source.is_file()
            size = (1024, 1024) if icon in {'guide', 'industrial_guide', 'return_stone', 'water_skiff_helm'} else (512, 512) if bespoke_drop else (128, 128)
            if header[:8] != b'\x89PNG\r\n\x1a\n' or struct.unpack('>II', header[16:24]) != size:
                errors.append(f'{path}: expected {size} PNG')
        except (OSError, struct.error) as exc:
            errors.append(f'{path}: {exc}')
if errors:
    print('\n'.join(errors))
    raise SystemExit(1)
print("JSON, manifests (root keys only), identifiers, recipe/loot references, PNGs and item icons OK (static only)")
