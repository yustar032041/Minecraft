"""Final sword and axe have 3D attachables; the pickaxe uses its icon. Rendering unverified."""
import json
from pathlib import Path
pack=Path(__file__).resolve().parents[1]/'addons/hakkai';rp=pack/'ResourcePack';bp=pack/'BehaviorPack'
atlas=json.loads((rp/'textures/item_texture.json').read_text())['texture_data']
for name in ('sword','axe','pickaxe'):
 ident='ult_'+name
 if name in ('sword','axe'):
  desc=json.loads((rp/'attachables'/f'{ident}.json').read_text())['minecraft:attachable']['description']
  assert desc['identifier']=='hakkai:'+ident and desc['geometry']['default']=='geometry.hakkai.weapon_3d_'+ident
 else:assert not (rp/'attachables'/f'{ident}.json').exists()
 c=json.loads((bp/'items'/f'{ident}.json').read_text())['minecraft:item']['components'];assert c['minecraft:hand_equipped'] is True
 assert (rp/(atlas[c['minecraft:icon']]['textures']+'.png')).is_file()
print('Final sword and axe use 3D attachables; pickaxe uses its icon (static only)')
