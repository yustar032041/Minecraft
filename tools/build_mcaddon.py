#!/usr/bin/env python3
"""Build a deterministic addon archive. In-game operation is not verified."""
import argparse
import json
import pathlib
import sys
import tempfile
import zipfile

from sync_crafting_unlocks import run as check_crafting_unlocks

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK_ROOT = ROOT / 'addons/hakkai'
PACKS = ('BehaviorPack', 'ResourcePack')


def read_manifests(pack_root):
    return [json.loads((pack_root / name / 'manifest.json').read_text(encoding='utf-8-sig')) for name in PACKS]


def verify_manifests(manifests):
    """Check the BP/RP pair shares one version and the BP depends on its RP."""
    version = manifests[0]['header']['version']
    if (not isinstance(version, list) or len(version) != 3
            or any(type(number) is not int or number < 0 for number in version)):
        raise ValueError('invalid pack version')
    for manifest in manifests:
        if manifest['header']['version'] != version:
            raise ValueError('behavior/resource pack versions must match')
        if any(module.get('version') != version for module in manifest['modules']):
            raise ValueError('pack module versions must match their header')
    if not any(dep.get('uuid') == manifests[1]['header']['uuid'] and dep.get('version') == version
               for dep in manifests[0]['dependencies']):
        raise ValueError('resource pack dependency mismatch')
    return version


def legacy_controller_entities(pack_root):
    """Client entities newer than 1.8.0 that still carry the 1.8.0-only animation_controllers list.

    The game drops such a client entity entirely in an add-on: its spawn egg icon is blank and the mob
    is invisible (vanilla creeper / iron_golem / phantom keep the list, so copying them verbatim breaks).
    """
    bad = []
    for path in sorted((pathlib.Path(pack_root) / 'ResourcePack/entity').rglob('*.json')):
        text = path.read_text(encoding='utf-8-sig')
        if 'animation_controllers' not in text:
            continue
        data = json.loads(text)
        desc = data.get('minecraft:client_entity', {}).get('description', {})
        if 'animation_controllers' in desc and data.get('format_version') != '1.8.0':
            bad.append(path.name)
    return bad


def build(destination, pack_root=PACK_ROOT, *, check_unlocks=True):
    """Zip pack_root/{BehaviorPack,ResourcePack} into a deterministic .mcaddon."""
    pack_root = pathlib.Path(pack_root).resolve()
    destination = pathlib.Path(destination).resolve()
    if destination.suffix.lower() != '.mcaddon':
        raise ValueError('output must end in .mcaddon')
    if destination.is_relative_to(pack_root):
        raise ValueError('output must be outside the pack directories')
    if check_unlocks and not check_crafting_unlocks():
        raise ValueError('crafting recipes are missing unlock data; run tools/sync_crafting_unlocks.py --apply')
    legacy = legacy_controller_entities(pack_root)
    if legacy:
        raise ValueError(f'animation_controllers is only valid in 1.8.0 client entities: {", ".join(legacy)}')
    verify_manifests(read_manifests(pack_root))
    paths = []
    for pack in PACKS:
        for path in sorted((pack_root / pack).rglob('*')):
            if path.is_symlink():
                raise ValueError(f'symlinks are not supported: {path}')
            if path.is_file():
                if destination == path.resolve():
                    raise ValueError('output would overwrite an input file')
                paths.append((path, path.relative_to(pack_root).as_posix()))
    destination.parent.mkdir(parents=True, exist_ok=True)
    # A .mcaddon bundles actual .mcpack archives; each inner archive has its
    # manifest at its own root. Keep the intermediate files outside pack dirs.
    with tempfile.TemporaryDirectory(dir=destination.parent, prefix='.hakkai-') as tmp:
        tmp = pathlib.Path(tmp)
        packs = []
        for pack in PACKS:
            file = tmp / f'{pack}.mcpack'
            pack_paths = [(path, name[len(pack)+1:]) for path, name in paths if name.startswith(pack+'/')]
            with zipfile.ZipFile(file, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
                for path, name in pack_paths:
                    info = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
                    info.compress_type = zipfile.ZIP_DEFLATED
                    info.external_attr = 0o100644 << 16
                    with archive.open(info, 'w') as out, path.open('rb') as source:
                        while chunk := source.read(1024 * 1024):
                            out.write(chunk)
            with zipfile.ZipFile(file) as archive:
                if archive.testzip() is not None or set(archive.namelist()) != {name for _, name in pack_paths}:
                    raise ValueError(f'{pack} archive verification failed')
            packs.append(file)
        temporary = tmp / 'bundle.mcaddon'
        # Avoid recompressing the already-compressed inner archives.
        with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_STORED) as archive:
            for file in packs:
                info = zipfile.ZipInfo(file.name, date_time=(2020, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_STORED
                info.external_attr = 0o100644 << 16
                with archive.open(info, 'w') as out, file.open('rb') as source:
                    while chunk := source.read(1024 * 1024):
                        out.write(chunk)
        with zipfile.ZipFile(temporary) as archive:
            if archive.testzip() is not None or set(archive.namelist()) != {p.name for p in packs}:
                raise ValueError('bundle verification failed')
        temporary.replace(destination)
    return len(paths)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, help='destination ending in .mcaddon')
    parser.add_argument('--pack-root', default=str(PACK_ROOT), help='folder holding BehaviorPack/ and ResourcePack/')
    args = parser.parse_args()
    # The crafting-unlock check covers every add-on (addons/*).
    count = build(args.output, args.pack_root, check_unlocks=True)  # どのアドオンもレシピは最初から見える
    print(f'Addon built: {args.output} ({count} files); Bedrock import and gameplay have not been verified')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, zipfile.BadZipFile) as exc:
        print(f'Build failed: {exc}', file=sys.stderr)
        raise SystemExit(1)
