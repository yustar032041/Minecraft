#!/usr/bin/env python3
"""main.js（CRLF/LF 混在・UTF-8 日本語あり）をバイト単位で行末を壊さず編集する道具。

使い方:
  /tmp/venv/bin/python tools/eol_edit.py <file> <mode> <anchor_file> <new_file>

- anchor_file / new_file は UTF-8 のテキスト（行末は \n で書く）。
- アンカーは \n を (\r?\n) として解釈して 1 件だけ一致することを assert する。
- 置換後の各行末は、一致した領域の「最後の行末の流儀」（既定 \r\n）に揃える。
- mode は replace（既定）または insert-after / insert-before / delete。
"""
import sys, re, pathlib


def main():
    path = sys.argv[1]
    mode = sys.argv[2] if len(sys.argv) > 2 else 'replace'
    anchor_path, new_path = sys.argv[3], sys.argv[4]
    data = pathlib.Path(path).read_bytes()
    anchor = pathlib.Path(anchor_path).read_bytes()
    parts = anchor.split(b'\n')
    rx = re.compile(b'(?:\r?\n)'.join(re.escape(p) for p in parts))
    ms = list(rx.finditer(data))
    assert len(ms) == 1, f'anchor matches {len(ms)} times'
    m = ms[0]
    matched = m.group(0)
    last = re.search(rb'(\r?\n)\Z', matched)
    style = last.group(1) if last else b'\r\n'
    new = pathlib.Path(new_path).read_bytes()
    if mode == 'replace':
        rebuilt = new.replace(b'\n', style)
        if not matched.endswith(b'\n'):
            rebuilt = rebuilt.rstrip(b'\r\n')
        out = data[:m.start()] + rebuilt + data[m.end():]
    elif mode == 'insert-after':
        out = data[:m.end()] + new.replace(b'\n', style) + data[m.end():]
    elif mode == 'insert-before':
        out = data[:m.start()] + new.replace(b'\n', style) + data[m.start():]
    elif mode == 'delete':
        out = data[:m.start()] + data[m.end():]
    else:
        raise SystemExit(f'unknown mode {mode}')
    pathlib.Path(path).write_bytes(out)
    print(f'{path}: {mode} OK (style {style!r})')


if __name__ == '__main__':
    main()
