import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_kinetic_housings import NAMES,BP,RP,art
from audit_visible_texture_reuse import report

def test_each_kinetic_housing_is_separate_and_regenerable():
 atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data'];hashes=set()
 for name in NAMES:
  key='hakkai_'+name;path=RP/f'textures/blocks/{key}.png';assert path.read_bytes()==art(name);assert atlas[key]['textures']==f'textures/blocks/{key}'
  with Image.open(path) as im:
   assert im.size==(1024,1024);h=hashlib.sha256(im.tobytes()).digest();assert h not in hashes;hashes.add(h)
 for name in NAMES[:-1]:
  b=json.loads((BP/f'blocks/{name}.json').read_text())['minecraft:block'];assert b['components']['minecraft:material_instances']['*']['texture']=='hakkai_'+name
  assert b['components']['minecraft:loot']==f'loot_tables/hakkai/blocks/{name}.json'
  if name=='clutch':
   assert b['permutations'][0]['condition']=="q.block_state('hakkai:engaged') == 1"
   assert b['permutations'][0]['components']['minecraft:material_instances']['*']['texture']=='hakkai_clutch_engaged'
 data,unknown,missing=report();targets={'hakkai:'+n for n in NAMES[:-1]}
 for group in data['blocks']['shared_paths']+data['blocks']['identical_pixels']:assert not targets.intersection(group['assets']),group
 assert not [v for v in unknown+missing if v[0]=='blocks']
