#!/usr/bin/env python3
"""8界風記の配布版（完成版と機能ごとの単体版）を組み立てる。

    python tools/build_editions.py                 # 全版を build/editions/ に作る
    python tools/build_editions.py --edition combat
    python tools/build_editions.py --stage-only    # .mcaddon を作らず展開フォルダだけ作る

定義は addons/hakkai/editions.json。単体版では次を行う。
  1. 無効な機能のファイル（groups の glob）を BehaviorPack から外す
  2. 外した物を参照するレシピ・地形・アイテムを、参照をたどって外す
  3. ResourcePack から、残った物が参照しないエンティティ表示・装備表示・モデル・
     テクスチャを外す
  4. scripts/edition.js を版に合わせて書き換え、レシピ一覧を作り直す
  5. manifest に版ごとの名前と UUID（版名から決まる固定値）を付ける
  6. 外した物への参照が JSON に残っていないかを検査する
  7. 偽のワールドでスクリプトを起動し、ガイド本のメニューを3階層まで開いて、
     エラー・存在しない ID・押しても何も起きないボタンがないかを確かめる
ゲーム内での動作は、このツールでは確認できない。
"""
import argparse
import copy
import fnmatch
import json
import pathlib
import re
import shutil
import subprocess
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK_ROOT = ROOT / 'addons/hakkai'
CONFIG = PACK_ROOT / 'editions.json'
OUT_ROOT = ROOT / 'build/editions'
PACKS = ('BehaviorPack', 'ResourcePack')
ID_RE = re.compile(r'hakkai:[a-z0-9_]+')
TEXTURE_RE = re.compile(r'textures/[A-Za-z0-9_./-]+')
GEOMETRY_RE = re.compile(r'geometry\.[A-Za-z0-9_.:-]+')
TEXTURE_EXTS = ('.png', '.tga', '.jpg', '.jpeg', '.texture_set.json')
# Directories whose textures may be pruned. UI, particles, fonts and misc
# textures are always kept because scripts and the engine use them by name.
PRUNABLE_TEXTURE_DIRS = ('textures/entity/', 'textures/hakkai/', 'textures/blocks/', 'textures/items/')


def load_config():
    return json.loads(CONFIG.read_text(encoding='utf-8'))


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def rel(path, base):
    return path.relative_to(base).as_posix()


def identifier_of(path):
    """The hakkai: identifier a BP definition file declares, if any."""
    if path.suffix == '.mcstructure':
        return 'hakkai:' + path.stem
    if path.suffix != '.json':
        return None
    try:
        data = read_json(path)
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    for value in data.values():
        if isinstance(value, dict):
            desc = value.get('description')
            if isinstance(desc, dict) and isinstance(desc.get('identifier'), str):
                return desc['identifier']
    return None


def edition_uuid(base, edition_id, role):
    """Fixed per edition so updates of an edition replace the same pack."""
    return str(uuid.uuid5(uuid.UUID(base), f'hakkai-edition:{edition_id}:{role}'))


def recipe_ids(data):
    """(result id, ingredient ids) of a recipe JSON."""
    recipe = next((v for k, v in data.items() if k.startswith('minecraft:recipe_')), None)
    if recipe is None:
        return None, []
    out = recipe.get('result', recipe.get('output'))
    out_id = out.get('item') if isinstance(out, dict) else out
    inputs = list(recipe.get('key', {}).values()) + list(recipe.get('ingredients', []))
    for k in ('input', 'reagent'):
        if k in recipe:
            inputs.append(recipe[k])
    ids = []
    for entry in inputs:
        item = entry.get('item') if isinstance(entry, dict) else entry
        if isinstance(item, str):
            ids.append(item)
    return out_id, ids


def strip_loot(obj, removed):
    """Drop loot entries naming removed items; returns (new object, changed)."""
    changed = False
    if isinstance(obj, dict):
        out = {}
        for key, value in obj.items():
            if key == 'entries' and isinstance(value, list):
                kept = [e for e in value if not (isinstance(e, dict) and e.get('type') == 'item' and e.get('name') in removed)]
                changed |= len(kept) != len(value)
                value = kept
            value, c = strip_loot(value, removed)
            changed |= c
            out[key] = value
        if 'pools' in out and isinstance(out['pools'], list):
            pools = [p for p in out['pools'] if not (isinstance(p, dict) and p.get('entries') == [])]
            changed |= len(pools) != len(out['pools'])
            out['pools'] = pools
        return out, changed
    if isinstance(obj, list):
        items = []
        for value in obj:
            value, c = strip_loot(value, removed)
            changed |= c
            items.append(value)
        return items, changed
    return obj, False


class Edition:
    def __init__(self, config, edition_id):
        self.config = config
        self.id = edition_id
        self.spec = config['editions'][edition_id]
        self.features = list(self.spec['features'])
        unknown = (set(self.features) | {f for g in config['groups'] for f in g.split('|')}) - set(config['features'])
        if unknown:
            raise ValueError(f'unknown features in {edition_id}: {sorted(unknown)}')
        self.full = set(self.features) == set(config['features'])
        self.stage = OUT_ROOT / edition_id
        self.bp = self.stage / 'BehaviorPack'
        self.rp = self.stage / 'ResourcePack'
        self.removed_files = []
        self.removed_ids = set()
        self.report = {}

    def group_removed(self, group):
        """'town|realms' stays while any of its features is enabled."""
        return not any(feature in self.features for feature in group.split('|'))

    # -- staging ---------------------------------------------------------
    def copy_sources(self):
        if self.stage.exists():
            shutil.rmtree(self.stage)
        self.stage.mkdir(parents=True)
        for pack in PACKS:
            shutil.copytree(PACK_ROOT / pack, self.stage / pack,
                            ignore=shutil.ignore_patterns('__pycache__', '*.pyc', '.DS_Store'))

    def remove(self, path):
        ident = identifier_of(path) if path.is_relative_to(self.bp) else None
        if ident:
            self.removed_ids.add(ident)
        self.removed_files.append(rel(path, self.stage))
        path.unlink()

    # -- behavior pack ---------------------------------------------------
    def remove_disabled_groups(self):
        patterns = [p for group, globs in self.config['groups'].items() if self.group_removed(group) for p in globs]
        files = sorted(p for p in self.bp.rglob('*') if p.is_file())
        for path in files:
            name = rel(path, self.bp)
            if any(fnmatch.fnmatch(name, pattern) for pattern in patterns):
                self.remove(path)

    def close_behavior_references(self):
        """Remove definitions that need something already removed, to a fixpoint."""
        while True:
            before = len(self.removed_files)
            for path in sorted((self.bp / 'recipes').glob('*.json')):
                out_id, ingredients = recipe_ids(read_json(path))
                if out_id in self.removed_ids or any(i in self.removed_ids for i in ingredients):
                    self.remove(path)
            for folder in ('features', 'feature_rules', 'items', 'blocks', 'entities'):
                for path in sorted((self.bp / folder).glob('*.json')):
                    text = path.read_text(encoding='utf-8-sig')
                    own = identifier_of(path)
                    refs = set(ID_RE.findall(text)) - {own}
                    # Items and blocks may name loot or events; only definition
                    # identifiers that were removed make a file unusable.
                    if refs & self.removed_ids:
                        if folder in ('features', 'feature_rules') or self._hard_reference(folder, read_json(path)):
                            self.remove(path)
            if len(self.removed_files) == before:
                break

    def _hard_reference(self, folder, data):
        """Whether an item/block/entity cannot work without a removed id."""
        text = json.dumps(data)
        if folder == 'items':
            for key in ('minecraft:block_placer', 'minecraft:entity_placer', 'minecraft:seed', 'minecraft:planter'):
                if key in text and set(ID_RE.findall(json.dumps(self._find_key(data, key)))) & self.removed_ids:
                    return True
        if folder == 'blocks':
            for key in ('minecraft:placement_filter',):
                if key in text and set(ID_RE.findall(json.dumps(self._find_key(data, key)))) & self.removed_ids:
                    return True
        return False

    @staticmethod
    def _find_key(obj, key):
        if isinstance(obj, dict):
            if key in obj:
                return obj[key]
            for value in obj.values():
                found = Edition._find_key(value, key)
                if found is not None:
                    return found
        elif isinstance(obj, list):
            for value in obj:
                found = Edition._find_key(value, key)
                if found is not None:
                    return found
        return None

    def clean_loot_and_catalog(self):
        changed = 0
        for path in sorted((self.bp / 'loot_tables').rglob('*.json')):
            data, c = strip_loot(read_json(path), self.removed_ids)
            if c:
                write_json(path, data)
                changed += 1
        catalog = self.bp / 'item_catalog/crafting_item_catalog.json'
        if catalog.exists():
            data = read_json(catalog)
            cats = data['minecraft:crafting_items_catalog']['categories']
            for cat in cats:
                groups = []
                for group in cat.get('groups', []):
                    group['items'] = [i for i in group.get('items', []) if (i if isinstance(i, str) else i.get('name')) not in self.removed_ids]
                    icon = group.get('group_identifier', {}).get('icon')
                    if group['items']:
                        if icon in self.removed_ids:
                            first = group['items'][0]
                            group['group_identifier']['icon'] = first if isinstance(first, str) else first.get('name')
                        groups.append(group)
                cat['groups'] = groups
            write_json(catalog, data)
        # Loot tables only reachable from removed definitions.
        referenced = set()
        for path in self.bp.rglob('*'):
            if path.is_file() and path.suffix in ('.json', '.js'):
                referenced |= set(re.findall(r'loot_tables/[A-Za-z0-9_/.-]+?\.json', path.read_text(encoding='utf-8-sig', errors='ignore')))
        full_refs = set()
        for path in (PACK_ROOT / 'BehaviorPack').rglob('*'):
            if path.is_file() and path.suffix in ('.json', '.js'):
                full_refs |= set(re.findall(r'loot_tables/[A-Za-z0-9_/.-]+?\.json', path.read_text(encoding='utf-8-sig', errors='ignore')))
        for path in sorted((self.bp / 'loot_tables').rglob('*.json')):
            name = rel(path, self.bp)
            if name in full_refs and name not in referenced:
                self.remove(path)
        self.report['loot_tables_cleaned'] = changed

    def add_material_recipes(self):
        spec = self.config.get('material_recipes')
        if not spec or spec['without'] in self.features:
            return
        for index, ingredient in enumerate(spec['ingredients']):
            shard = f'hakkai:shard_{index}'
            if not (self.bp / f'items/shard_{index}.json').exists():
                raise ValueError(f'material recipe needs {shard}')
            write_json(self.bp / f'recipes/edition_shard_{index}.json', {
                'format_version': '1.21.90',
                'minecraft:recipe_shapeless': {
                    'unlock': {'context': 'AlwaysUnlocked'},
                    'description': {'identifier': f'hakkai:edition_shard_{index}'},
                    'tags': ['crafting_table'],
                    'ingredients': [{'item': 'minecraft:amethyst_shard'}, {'item': ingredient}, {'item': ingredient}],
                    'result': {'item': shard, 'count': 2},
                },
            })
        self.report['material_recipes'] = len(spec['ingredients'])

    # -- resource pack ---------------------------------------------------
    def prune_resources(self):
        removed = self.removed_ids
        for folder in ('attachables', 'entity', 'biomes'):
            for path in sorted((self.rp / folder).glob('*.json')):
                if identifier_of(path) in removed:
                    self.remove(path)
        blocks_json = self.rp / 'blocks.json'
        if blocks_json.exists():
            data = read_json(blocks_json)
            write_json(blocks_json, {k: v for k, v in data.items() if k not in removed})
        kept_items = {identifier_of(p) for p in (self.bp / 'items').glob('*.json')}
        kept_blocks = {identifier_of(p) for p in (self.bp / 'blocks').glob('*.json')}
        # Atlas keys used only by removed items/blocks.
        for atlas_name, folder, kept in (('item_texture.json', 'items', kept_items), ('terrain_texture.json', 'blocks', kept_blocks)):
            atlas_path = self.rp / 'textures' / atlas_name
            if not atlas_path.exists():
                continue
            atlas = read_json(atlas_path)
            used_by_removed, used_by_kept = set(), set()
            for path in (PACK_ROOT / 'BehaviorPack' / folder).glob('*.json'):
                source = path.read_text(encoding='utf-8-sig')
                keys = set(re.findall(r'"(?:minecraft:)?(?:icon|texture|textures|default)"\s*:\s*"([^"]+)"', source))
                (used_by_kept if identifier_of(path) in kept else used_by_removed).update(keys)
            if folder == 'blocks' and blocks_json.exists():
                for value in read_json(blocks_json).values():
                    used_by_kept |= set(re.findall(r'"([^"]+)"', json.dumps(value.get('textures', ''))))
            drop = used_by_removed - used_by_kept
            atlas['texture_data'] = {k: v for k, v in atlas['texture_data'].items() if k not in drop}
            write_json(atlas_path, atlas)
        self._prune_models()
        self._prune_textures(kept_items)

    def _rp_json_text(self):
        parts = []
        for path in self.rp.rglob('*.json'):
            parts.append(path.read_text(encoding='utf-8-sig', errors='ignore'))
        for path in self.bp.rglob('*.json'):
            parts.append(path.read_text(encoding='utf-8-sig', errors='ignore'))
        return '\n'.join(parts)

    def _prune_models(self):
        text = '\n'.join(p.read_text(encoding='utf-8-sig', errors='ignore')
                         for p in list(self.rp.rglob('*.json')) + list(self.bp.rglob('*.json'))
                         if 'models' not in p.relative_to(self.stage).parts[:2])
        used = set(GEOMETRY_RE.findall(text))
        for path in sorted((self.rp / 'models').rglob('*.json')):
            defined = set()
            try:
                data = read_json(path)
            except ValueError:
                continue
            for geo in data.get('minecraft:geometry', []):
                ident = geo.get('description', {}).get('identifier')
                if ident:
                    defined.add(ident.split(':')[0])
            for key in data:
                if key.startswith('geometry.'):
                    defined.add(key.split(':')[0])
            if defined and not (defined & used):
                self.remove(path)

    def _prune_textures(self, kept_items):
        text = self._rp_json_text()
        scripts = '\n'.join(p.read_text(encoding='utf-8', errors='ignore') for p in (self.bp / 'scripts').rglob('*.js'))
        json_refs = {r.rstrip('./') for r in TEXTURE_RE.findall(text)}
        script_refs = {r.rstrip('./') for r in TEXTURE_RE.findall(scripts)}
        # Scripts name icons of every system, including disabled ones. An icon
        # named only by scripts goes with its owner (textures/*/hakkai_<id>...)
        # when that definition was removed; the longest matching id decides.
        removed_short = {i.removeprefix('hakkai:') for i in self.removed_ids}
        all_short = removed_short | {p.stem.split('.')[0] for folder in ('items', 'blocks', 'entities') for p in (self.bp / folder).glob('*.json')}
        def owner_removed(ref):
            stem = ref.rsplit('/', 1)[-1].removeprefix('hakkai_')
            best = max((sid for sid in all_short if stem == sid or stem.startswith(sid + '_')), key=len, default=None)
            return best in removed_short
        refs = json_refs | {r for r in script_refs if r in json_refs or not owner_removed(r)}
        # itemTexture(id) builds textures/items/hakkai_<id> at runtime.
        refs |= {f'textures/items/hakkai_{i.removeprefix("hakkai:")}' for i in kept_items if i}
        keep = set()
        for path in self.rp.rglob('*'):
            if not path.is_file():
                continue
            name = rel(path, self.rp)
            if not name.startswith(PRUNABLE_TEXTURE_DIRS):
                continue
            base = name
            for ext in TEXTURE_EXTS:
                if base.endswith(ext):
                    base = base[:-len(ext)]
                    break
            if base in refs:
                keep.add(name)
        # PBR texture sets name their companion maps relative to themselves.
        for name in list(keep):
            if name.endswith('.texture_set.json'):
                data = read_json(self.rp / name).get('minecraft:texture_set', {})
                folder = name.rsplit('/', 1)[0]
                for value in data.values():
                    if isinstance(value, str):
                        for ext in ('.png', '.tga', '.jpg'):
                            if (self.rp / f'{folder}/{value}{ext}').exists():
                                keep.add(f'{folder}/{value}{ext}')
        for name in list(keep):
            for ext in ('.png', '.tga', '.jpg'):
                if name.endswith(ext):
                    candidate = name[:-len(ext)] + '.texture_set.json'
                    if (self.rp / candidate).exists():
                        keep.add(candidate)
                        data = read_json(self.rp / candidate).get('minecraft:texture_set', {})
                        folder = candidate.rsplit('/', 1)[0]
                        for value in data.values():
                            if isinstance(value, str):
                                for e2 in ('.png', '.tga', '.jpg'):
                                    if (self.rp / f'{folder}/{value}{e2}').exists():
                                        keep.add(f'{folder}/{value}{e2}')
        for path in sorted(self.rp.rglob('*')):
            if path.is_file():
                name = rel(path, self.rp)
                if name.startswith(PRUNABLE_TEXTURE_DIRS) and name not in keep:
                    self.remove(path)

    # -- scripts and manifests ------------------------------------------
    def write_edition_script(self):
        path = self.bp / 'scripts/edition.js'
        source = path.read_text(encoding='utf-8')
        line = re.search(r'^export const EDITION=.*$', source, re.M)
        if not line:
            raise ValueError('edition.js has no EDITION line')
        value = {'id': self.id, 'name': self.spec['name'], 'features': self.features}
        source = source[:line.start()] + 'export const EDITION=' + json.dumps(value, ensure_ascii=False, separators=(',', ':')) + ';' + source[line.end():]
        path.write_text(source, encoding='utf-8')

    def regenerate_indexes(self):
        subprocess.run([sys.executable, str(ROOT / 'tools/generate_recipe_index.py'), '--pack', str(self.stage)],
                       check=True, capture_output=True, text=True)

    def write_manifests(self):
        version = [int(x) for x in self.config['release'].split('.')]
        bp_path, rp_path = self.bp / 'manifest.json', self.rp / 'manifest.json'
        bp, rp = read_json(bp_path), read_json(rp_path)
        if self.full:
            new_bp, new_rp = bp, rp
        else:
            new_bp, new_rp = copy.deepcopy(bp), copy.deepcopy(rp)
            new_rp['header']['uuid'] = edition_uuid(rp['header']['uuid'], self.id, 'rp')
            new_bp['header']['uuid'] = edition_uuid(bp['header']['uuid'], self.id, 'bp')
            for manifest, base, role in ((new_bp, bp, 'bp'), (new_rp, rp, 'rp')):
                for i, module in enumerate(manifest['modules']):
                    module['uuid'] = edition_uuid(base['modules'][i]['uuid'], self.id, f'{role}-module-{i}')
            for dep in new_bp['dependencies']:
                if dep.get('uuid') == rp['header']['uuid']:
                    dep['uuid'] = new_rp['header']['uuid']
            short = self.spec['short']
            new_bp['header']['name'] = f'8界風記 {short}｜ビヘイビア'
            new_rp['header']['name'] = f'8界風記 {short}｜リソース'
        for manifest in (new_bp, new_rp):
            if manifest['header']['version'] != version:
                raise ValueError(f'manifest version {manifest["header"]["version"]} differs from release {version}; update addons/hakkai manifests first')
            manifest['header']['description'] = f"{self.spec['name']} v{self.config['release']}。{self.spec['description']}"
        write_json(bp_path, new_bp)
        write_json(rp_path, new_rp)

    # -- audit -----------------------------------------------------------
    def audit(self):
        """Fail when a remaining JSON file names a removed definition."""
        problems = []
        for pack_dir in (self.bp, self.rp):
            for path in sorted(pack_dir.rglob('*.json')):
                if path.name in ('item_texture.json', 'terrain_texture.json'):
                    continue
                own = identifier_of(path)
                for ident in set(ID_RE.findall(path.read_text(encoding='utf-8-sig', errors='ignore'))) - {own}:
                    if ident in self.removed_ids:
                        problems.append(f'{rel(path, self.stage)} -> {ident}')
        # Structures keep block palettes as strings inside the NBT data.
        full_blocks = {identifier_of(p) for p in (PACK_ROOT / 'BehaviorPack/blocks').glob('*.json')}
        kept_blocks = {identifier_of(p) for p in (self.bp / 'blocks').glob('*.json')}
        for path in sorted(self.bp.rglob('*.mcstructure')):
            names = {m.decode() for m in re.findall(rb'hakkai:[a-z0-9_]+', path.read_bytes())}
            for ident in sorted((names & full_blocks) - kept_blocks):
                problems.append(f'{rel(path, self.stage)} -> block {ident}')
        # Textures that existed in the full pack must still resolve.
        full_rp = PACK_ROOT / 'ResourcePack'
        def resolves(root, ref):
            return any((root / (ref + ext)).exists() for ext in ('', *TEXTURE_EXTS))
        for path in sorted(self.rp.rglob('*.json')):
            for ref in set(TEXTURE_RE.findall(path.read_text(encoding='utf-8-sig', errors='ignore'))):
                ref = ref.rstrip('./')
                if resolves(full_rp, ref) and not resolves(self.rp, ref):
                    problems.append(f'{rel(path, self.stage)} -> missing {ref}')
        if problems:
            raise ValueError(f'{self.id}: {len(problems)} dangling references\n' + '\n'.join(problems[:60]))

    # -- texture memory --------------------------------------------------
    def optimize_textures(self):
        """Lossless cleanup, then flatten the standard-resolution texture tier."""
        sys.path.insert(0, str(ROOT / 'tools'))
        import optimize_textures
        import texture_tiers
        self.report['textures'] = optimize_textures.optimize(self.rp)
        self.report['tiers'] = {'standard': texture_tiers.flatten_to_standard(self.rp)}

    # -- driver ----------------------------------------------------------
    def stage_pack(self):
        self.copy_sources()
        if not self.full:
            self.remove_disabled_groups()
            self.close_behavior_references()
            self.clean_loot_and_catalog()
            self.add_material_recipes()
            self.prune_resources()
            self.write_edition_script()
            self.regenerate_indexes()
            self.audit()
        self.write_manifests()
        self.optimize_textures()
        size = sum(p.stat().st_size for p in self.stage.rglob('*') if p.is_file())
        count = sum(1 for p in self.stage.rglob('*') if p.is_file())
        self.report.update({'files': count, 'bytes': size, 'removed_files': len(self.removed_files), 'removed_ids': len(self.removed_ids)})
        return self.report

    def archive_name(self):
        return f"{self.spec['file']}-v{self.config['release']}.mcaddon"


def smoke_test(stage):
    """Start the edition's scripts in a fake world and walk the guide menus."""
    run = subprocess.run(['node', '--no-warnings', '--experimental-loader', './tests/edition_stub_loader.mjs',
                          '--experimental-default-type=module', 'tests/edition_smoke_runner.mjs', str(stage)],
                         cwd=ROOT, capture_output=True, text=True, timeout=900, check=True)
    result = json.loads(run.stdout.strip().splitlines()[-1])
    issues = [f'error: {e}' for e in result['errors']] + [f'missing id: {p}' for p in result['problems']]
    issues += [f'button does nothing: {s}' for s in result.get('silent', []) if '風記の設定' not in s]
    if not result.get('ok'):
        issues.append('startup listeners missing')
    if issues:
        raise ValueError(f'{stage.name}: smoke test failed\n' + '\n'.join(issues[:40]))
    return result


def build_all(edition_ids=None, stage_only=False, out_dir=OUT_ROOT, smoke=True):
    sys.path.insert(0, str(ROOT / 'tools'))
    from build_mcaddon import build
    config = load_config()
    results = {}
    for edition_id in edition_ids or list(config['editions']):
        edition = Edition(config, edition_id)
        report = edition.stage_pack()
        if smoke:
            result = smoke_test(edition.stage)
            report['smoke'] = {'menus_opened': result['walked'], 'guide': result['guide']}
        if not stage_only:
            target = pathlib.Path(out_dir) / edition.archive_name()
            build(target, edition.stage, check_unlocks=edition.full)
            report['archive'] = str(target)
            report['archive_bytes'] = target.stat().st_size
        results[edition_id] = report
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--edition', action='append', help='build only this edition (repeatable)')
    parser.add_argument('--stage-only', action='store_true', help='prepare folders without zipping')
    parser.add_argument('--out', default=str(OUT_ROOT), help='folder for the .mcaddon files')
    parser.add_argument('--skip-smoke', action='store_true', help='do not run the fake-world menu walk')
    args = parser.parse_args()
    results = build_all(args.edition, args.stage_only, args.out, smoke=not args.skip_smoke)
    for edition_id, report in results.items():
        mb = report.get('archive_bytes', report['bytes']) / 1024 / 1024
        print(f"{edition_id}: {report['files']} files, {mb:.1f} MB"
              f"{' -> ' + report['archive'] if 'archive' in report else ''}"
              f" (removed {report['removed_files']} files)"
              f"{'; smoke OK, ' + str(report['smoke']['menus_opened']) + ' menus' if 'smoke' in report else ''}")
    print('Bedrock import and gameplay are not verified by this tool.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f'Build failed: {exc}', file=sys.stderr)
        raise SystemExit(1)
