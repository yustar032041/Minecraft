"""Reproducibility of art-only travel assets (not game functionality)."""
import json
from pathlib import Path
import sys
from PIL import Image
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tools'))
from render_planned_extras import render_all as extra_art
from build_guardian_armor_icons import make_icon as armor_icon
from build_unique_armor_art import PARTS as UNIQUE_ARMOR
progress=json.loads((root/'texture_progress.json').read_text(encoding='utf8'))
images=extra_art()
assert len(images)==7
superseded=set(images)&set(UNIQUE_ARMOR)
assert superseded=={'ult_helmet','ult_chest','ult_boots'}
assert superseded <= set(progress['redrawn_existing'])
assert set(images)-superseded <= set(progress['planned_art_only']) | set(progress['derived_extra_existing'])
for name,expected in images.items():
 actual=Image.open(root/'addons/hakkai/ResourcePack/textures/items'/f'hakkai_{name}.png').convert('RGBA')
 assert (armor_icon(name) if name in superseded else expected).tobytes()==actual.tobytes(),name
 assert (root/'addons/hakkai/BehaviorPack/items'/f'{name}.json').exists() == (name in {'warden_core','ult_helmet','ult_chest','ult_boots','ult_sword','ult_axe'})
print('7 extra icons: four match templates and three armor icons match their independent art (static only)')
