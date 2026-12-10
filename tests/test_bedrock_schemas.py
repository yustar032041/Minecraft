"""Blocks and items must match Mojang's JSON schema for their format_version.

v7.2.2 shipped blocks whose ``minecraft:collision_box`` / ``menu_category`` were
no longer valid for format_version 1.26.60; the game loaded them as "Unknown"
cubes (the field cache in the overworld waystones, relics, seasonal plots...).
"""
import json
import urllib.parse
from pathlib import Path

from jsonschema import Draft7Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
SCHEMAS = ROOT / 'tests/schemas/bedrock'
BP = ROOT / 'addons/hakkai/BehaviorPack'


def validator(path):
    def retrieve(uri):
        rel = urllib.parse.unquote(uri.split('#')[0]).lstrip('/')
        return Resource.from_contents(json.loads((SCHEMAS / rel).read_text(encoding='utf-8')))
    return Draft7Validator(json.loads((SCHEMAS / path).read_text(encoding='utf-8')), registry=Registry(retrieve=retrieve))


def errors(v, docs, key, ignore=lambda e: False):
    out = []
    for path in docs:
        doc = json.loads(path.read_text(encoding='utf-8'))
        for e in v.iter_errors(doc[key]):
            if not ignore(e):
                out.append(f'{path.name}: {list(e.absolute_path)} {e.message[:160]}')
    return out


def test_blocks_match_1_26_60_schema():
    docs = sorted(BP.glob('blocks/*.json'))
    for path in docs:
        assert json.loads(path.read_text(encoding='utf-8'))['format_version'] == '1.26.60', path.name
    assert not errors(validator('server/block/1.26.60/Blocks.json'), docs, 'minecraft:block')


def test_items_match_1_26_50_schema():
    # The schema's digger "block" oneOf is ambiguous for a {"tags": ...} query
    # (valid under both branches); the game accepts that form.
    ambiguous = lambda e: e.validator == 'oneOf' and 'is valid under each of' in e.message and 'destroy_speeds' in e.absolute_path
    docs = sorted(BP.glob('items/*.json'))
    assert not errors(validator('server/item/1.26.50/ItemDocument.json'), docs, 'minecraft:item', ambiguous)


def test_normalizer_is_current():
    import subprocess, sys
    r = subprocess.run([sys.executable, str(ROOT / 'tools/normalize_blocks.py'), '--check'], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
