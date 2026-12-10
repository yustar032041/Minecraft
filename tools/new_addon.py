#!/usr/bin/env python3
"""addons/_template をコピーして新しいアドオンの雛形を作る。

    python tools/new_addon.py myaddon "わたしのアドオン"

addons/<id>/ に BehaviorPack と ResourcePack ができ、manifest の UUID は新しく発行される。
組み立ては python tools/build_mcaddon.py --pack-root addons/<id> --output build/<id>.mcaddon
"""
import json
import pathlib
import re
import shutil
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]


def main():
    if len(sys.argv) != 3 or not re.fullmatch(r'[a-z][a-z0-9_]{1,30}', sys.argv[1]):
        raise SystemExit(__doc__)
    addon_id, title = sys.argv[1], sys.argv[2]
    target = ROOT / 'addons' / addon_id
    if target.exists():
        raise SystemExit(f'{target} already exists')
    shutil.copytree(ROOT / 'addons/_template', target)
    ids = {}
    for pack in ('BehaviorPack', 'ResourcePack'):
        path = target / pack / 'manifest.json'
        text = path.read_text(encoding='utf-8')
        text = re.sub(r'REPLACE-WITH-NEW-UUID-[a-z-]+', lambda m: ids.setdefault(m.group(0), str(uuid.uuid4())), text)
        data = json.loads(text)
        data['header']['name'] = f"{title} {'BP' if pack == 'BehaviorPack' else 'RP'}"
        data['header']['description'] = title
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for lang in (target / 'ResourcePack/texts').glob('*.lang'):
        lang.write_text(f'pack.title={title}\npack.description={title}\n', encoding='utf-8')
    print(f'created {target.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
