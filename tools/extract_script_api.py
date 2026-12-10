"""Extract the Script API surface from the official npm type definitions.

    python tools/extract_script_api.py

Downloads @minecraft/server and @minecraft/server-ui at the versions the
behavior pack manifest depends on and writes tests/stubs/script_api.json:
classes (members, member kind, return class, early-execution privilege),
enums (real values) and exported constants. tests/strict_api_runner.mjs uses it
to load the scripts with the same early-execution rules as the game.
"""
import io
import json
import pathlib
import re
import tarfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'addons/hakkai/BehaviorPack/manifest.json'
OUT = ROOT / 'tests/stubs/script_api.json'


def fetch_dts(module, version):
    name = module.split('/')[1]
    url = f'https://registry.npmjs.org/{module}/-/{name}-{version}.tgz'
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read()
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        return tar.extractfile('package/index.d.ts').read().decode('utf-8').replace('\r', '')


MEMBER = re.compile(r'(/\*\*(?:(?!\*/).)*?\*/\s*)?^    (?:private |protected )?(static )?(readonly )?(\w+|\'\w+\')(\?)?(\(|:|<)', re.M | re.S)


def type_after(body, start):
    """The declared type of the member starting at body[start:]."""
    depth, i = 0, start
    while i < len(body):
        c = body[i]
        if body.startswith('=>', i):
            i += 2
            continue
        if c in '([{<':
            depth += 1
        elif c in ')]}>':
            depth -= 1
        elif c == ':' and depth == 0:
            end = body.find(';', i)
            return body[i + 1:end].strip()
        elif c == ';' and depth == 0:
            return ''
        i += 1
    return ''


def parse(dts):
    classes, enums, consts = {}, {}, {}
    for m in re.finditer(r'^export (?:declare )?(?:abstract )?class (\w+)(?:<[^>]*>)?(?: extends (\w+)(?:<[^>]*>)?)?[^{]*\{\n(.*?)^\}', dts, re.M | re.S):
        name, base, body = m.groups()
        members = {}
        for mm in MEMBER.finditer(body):
            doc, static, _ro, member, _opt, kind = mm.groups()
            member = member.strip("'")  # e.g. readonly 'type': BlockType
            if member == 'constructor':
                kind = '('
            declared = type_after(body, mm.end(4))
            members[('static ' if static else '') + member] = {
                'kind': 'method' if kind in '(<' else 'property',
                'early': bool(doc and ('early-execution-allowed' in doc or 'early-execution-readable' in doc)),
                'returns': declared,
            }
        classes[name] = {'base': base, 'members': members}
    for m in re.finditer(r'^export enum (\w+) \{\n(.*?)^\}', dts, re.M | re.S):
        values = {}
        for k, v in re.findall(r'^    (\w+) = ([^,\n]+),?$', m.group(2), re.M):
            v = v.strip()
            values[k] = json.loads(v.replace("'", '"')) if v[0] in '"\'' else (int(v) if re.fullmatch(r'-?\d+', v) else v)
        enums[m.group(1)] = values
    for m in re.finditer(r'^export const (\w+): (\w+);', dts, re.M):
        consts[m.group(1)] = m.group(2)
    for m in re.finditer(r'^export const (\w+) = (-?\d+);', dts, re.M):
        consts[m.group(1)] = int(m.group(2))
    for m in re.finditer(r'^export (?:declare )?function (\w+)\(', dts, re.M):
        consts[m.group(1)] = 'function'
    return {'classes': classes, 'enums': enums, 'consts': consts}


def main():
    deps = {d['module_name']: d['version'] for d in json.loads(MANIFEST.read_text(encoding='utf-8'))['dependencies'] if 'module_name' in d}
    out = {}
    for module in ('@minecraft/server', '@minecraft/server-ui'):
        out[module] = {'version': deps[module], **parse(fetch_dts(module, deps[module]))}
        print(module, deps[module], len(out[module]['classes']), 'classes', len(out[module]['enums']), 'enums')
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + '\n', encoding='utf-8')
    print('wrote', OUT.relative_to(ROOT), OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
