#!/usr/bin/env python3
"""Replace symbols that Bedrock's Japanese font draws as empty boxes.

Players reported "スタミナ ☒☒☒☒☒" and "▯右前" (PC and Switch, Japanese
language): the font carries the JIS X 0208 symbols (★■◆→↑※…) but not the rest of the
U+2000-U+2BFF blocks (diagonal arrows ↗, ✦, ◀▶, circled digits ①).
Player-facing text must only use symbols that exist in JIS X 0208.

    python tools/safe_glyphs.py --write   # rewrite scripts, lang files, BP json
    python tools/safe_glyphs.py --check   # fail if an unsafe symbol remains
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / 'addons/hakkai'
MAP = {
    '✦': '★', '✧': '☆', '◀': '＜', '▶': '＞', '↔': '⇔', '↩': '←',
    '↗': '↑', '↘': '↓', '↙': '↓', '↖': '↑', '—': '―', '–': '-',
    '①': '(1)', '②': '(2)', '③': '(3)', '④': '(4)', '⑤': '(5)', '⑥': '(6)', '⑦': '(7)', '⑧': '(8)',
}


def targets():
    yield from sorted((PACK / 'BehaviorPack/scripts').glob('*.js'))
    yield from sorted((PACK / 'ResourcePack/texts').glob('*.lang'))
    for folder in ('items', 'blocks', 'entities', 'item_catalog', 'loot_tables', 'recipes'):
        yield from sorted((PACK / 'BehaviorPack' / folder).rglob('*.json'))


def drawable(ch):
    try:
        ch.encode('iso2022_jp')  # JIS X 0208: what Japanese fonts always carry
        return True
    except UnicodeEncodeError:
        return False


def unsafe(text):
    return sorted({ch for ch in text if 0x2000 <= ord(ch) < 0x3000 and not drawable(ch)})


def fix(text):
    for a, b in MAP.items():
        text = text.replace(a, b)
    return text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('paths', nargs='*', help='extra files (e.g. tests) to rewrite with the same table')
    a = ap.parse_args()
    bad = {}
    files = list(targets()) + [Path(p) for p in a.paths]
    for path in files:
        raw = path.read_bytes().decode('utf-8')
        new = fix(raw)
        if a.write and new != raw:
            path.write_bytes(new.encode('utf-8'))
        left = unsafe(new if a.write else raw)
        if left and path.suffix != '.py' and 'tests' not in path.parts:
            bad[str(path.relative_to(ROOT))] = ''.join(left)
    if a.check and bad:
        sys.exit('symbols the Japanese font cannot draw: ' + ', '.join(f'{k} {v}' for k, v in bad.items()))
    print('player-facing text uses only drawable symbols' if not bad else f'{len(bad)} files still contain: {bad}')


if __name__ == '__main__':
    main()
