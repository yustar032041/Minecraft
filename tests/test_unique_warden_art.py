import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_warden_blade_materials import art,RP
from build_warden_arena_surfaces import NAMES,art as arena_art
from audit_visible_texture_reuse import report

def test_held_blades_player_blades_and_summoned_swords_use_independent_images():
 boss=json.loads((RP/'entity/time_warden.entity.json').read_text())['minecraft:client_entity']['description']['textures'];seen=set()
 for i in range(8):
  attach=json.loads((RP/f'attachables/warden_blade_{i}.json').read_text())['minecraft:attachable']['description']
  sword=json.loads((RP/f'entity/warden_sword_{i}.entity.json').read_text())['minecraft:client_entity']['description']
  for path,expected,size in [(boss[f'blade{i}'],art(i,'held'),(1024,1024)),(attach['textures']['default'],art(i,'player'),(1024,256)),(sword['textures']['default'],None,(256,64))]:
   image=RP/(path+'.png');assert image.exists()
   if expected is not None:assert image.read_bytes()==expected
   with Image.open(image) as im:
    assert im.size==size;h=hashlib.sha256(im.convert('RGBA').tobytes()).digest();assert h not in seen;seen.add(h)
  assert boss[f'blade{i}']==f'textures/entity/hakkai_warden_held_blade_{i}'
  assert attach['textures']['default']==f'textures/entity/hakkai_player_warden_blade_{i}'
  assert sword['textures']['default']==f'textures/entity/hakkai_warden_sword_{i}'

def test_arena_materials_are_unique_and_protection_is_untouched():
 root=RP.parent;atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data']
 for n in NAMES:
  key='hakkai_'+n;b=json.loads((root/f'BehaviorPack/blocks/{n}.json').read_text())['minecraft:block'];c=b['components'];assert c['minecraft:material_instances']['*']['texture']==key
  assert c['minecraft:destructible_by_mining'] is False and c['minecraft:destructible_by_explosion'] is False and c['minecraft:movable']['movement_type']=='immovable'
  assert atlas[key]['textures']==f'textures/blocks/{key}';assert (RP/f'textures/blocks/{key}.png').read_bytes()==arena_art(n)
  with Image.open(RP/f'textures/blocks/{key}.png') as im:assert im.size==(1024,1024)
 data,unknown,missing=report();assert not unknown and not missing
 assert not data['blocks']['shared_paths'] and not data['blocks']['identical_pixels']
