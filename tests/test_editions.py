"""Single-feature editions: staging, cross-references and a fake-world menu walk.

This builds the folders only (no .mcaddon) and cannot prove Bedrock accepts them.
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_editions  # noqa: E402
from village_guide_check import village_titles  # noqa: E402

config = build_editions.load_config()
assert set(config['editions']) == {'full', 'combat', 'adventure', 'town'}
assert config['editions']['full']['features'] == list(config['features'])
manifest = json.loads((ROOT / 'addons/hakkai/BehaviorPack/manifest.json').read_text(encoding='utf-8-sig'))
assert manifest['header']['version'] == [int(x) for x in config['release'].split('.')]

reports = build_editions.build_all(['combat', 'adventure', 'town'], stage_only=True)
uuids = set()
for edition_id, report in reports.items():
    stage = build_editions.OUT_ROOT / edition_id
    for pack in ('BehaviorPack', 'ResourcePack'):
        data = json.loads((stage / pack / 'manifest.json').read_text(encoding='utf-8-sig'))
        # Every edition is its own add-on: fresh, stable UUIDs, never the full pack's.
        assert data['header']['uuid'] not in uuids
        uuids.add(data['header']['uuid'])
    edition_js = (stage / 'BehaviorPack/scripts/edition.js').read_text(encoding='utf-8')
    assert f"id:'{edition_id}'" in edition_js or f'"id":"{edition_id}"' in edition_js, edition_js[:200]
    assert report['smoke']['menus_opened'] > 50, report['smoke']

combat = build_editions.smoke_test(build_editions.OUT_ROOT / 'combat')
assert not any('村' in label and 'ガイド' in label for label in combat['guide'])
assert combat['starterItems'] == ['hakkai:guide']
town = build_editions.smoke_test(build_editions.OUT_ROOT / 'town')
assert '村の暮らしと掲示板' in town['village']['ledger']
assert '建築係の自動修理' not in town['village']['life']
assert not any('戦争' in label or '国の台帳' in label for label in town['village']['ledger'])
assert all(title for title in town['village']['lifePages'].values() if title is not None)
adventure = build_editions.smoke_test(build_editions.OUT_ROOT / 'adventure')
assert 'hakkai:return_stone' in adventure['starterItems']
town_titles = village_titles(['town'])
assert 'まずは村の画面を開こう' in town_titles and '村の戦争と復興' not in town_titles and '自動修理の始め方' not in town_titles
assert len(village_titles(list(config['features']))) > len(town_titles)
print('combat / adventure / town editions staged, audited and walked in a fake world (Bedrock not verified)')
