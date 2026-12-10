"""Verify icon coverage and vector regeneration. Requires Pillow."""
import json
from pathlib import Path
import sys
from PIL import Image
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tools'))
from render_misc_icons import mapping, icon
from render_refined_misc import render_all
progress=json.loads((root/'texture_progress.json').read_text(encoding='utf8'))
misc=set(progress['provisional_misc_existing'])
refined=render_all()
assert set(refined)==set(progress['refined_misc_existing'])
assert set(mapping()) - set(refined) == misc
for name,expected in refined.items():
 actual=Image.open(root/'addons/hakkai/ResourcePack/textures/items'/f'hakkai_{name}.png').convert('RGBA')
 assert expected.tobytes()==actual.tobytes(),name
for name,(kind,attr) in mapping().items():
 if name not in misc: continue
 expected=icon(name,kind,attr)
 actual=Image.open(root/'addons/hakkai/ResourcePack/textures/items'/f'hakkai_{name}.png').convert('RGBA')
 assert expected.tobytes()==actual.tobytes(),name
all_changed=progress['redrawn_existing']+progress['derived_existing']+progress['derived_extra_existing']+progress['refined_misc_existing']+progress['provisional_misc_existing']+progress['industry_generated_existing']+progress['war_generated_existing']+progress.get('discovery_generated_existing',[])+list(progress.get('reused_existing',{}))
items={f.stem for f in (root/'addons/hakkai/BehaviorPack/items').glob('*.json')}
assert len(all_changed)==len(set(all_changed)) and set(all_changed)==items
for name,atlas_key in progress.get('reused_existing',{}).items():
 data=json.loads((root/'addons/hakkai/BehaviorPack/items'/f'{name}.json').read_text())['minecraft:item']
 assert data['components']['minecraft:icon']==atlas_key
 assert atlas_key in json.loads((root/'addons/hakkai/ResourcePack/textures/item_texture.json').read_text())['texture_data']
print(f'{len(items)} items have tracked icon sources; {len(misc)} provisional and {len(progress.get("reused_existing",{}))} reused icons (visual quality unverified)')
