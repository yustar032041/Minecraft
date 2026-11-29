"""Independent realm decorations and deterministic source-to-atlas bindings."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_realm_gallery_art import NAMES,BP,RP,build
from audit_visible_texture_reuse import report

def test_realm_art_bindings_and_regeneration():
 atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data'];hashes=set()
 for name in NAMES:
  key='hakkai_realm_gallery_'+name
  comp=json.loads((BP/f'blocks/realm_gallery_{name}.json').read_text())['minecraft:block']['components']
  assert comp['minecraft:material_instances']['*']['texture']==key
  assert atlas[key]['textures']==f'textures/blocks/{key}'
  assert comp['minecraft:loot']==f'loot_tables/hakkai/blocks/realm_gallery_{name}.json'
  for path,expected in build(name).items():assert path.read_bytes()==expected,path
  with Image.open(RP/f'textures/blocks/{key}.png') as im:
   assert im.size==(1024,1024) and im.convert('RGBA').getchannel('A').getextrema()==(255,255)
   digest=hashlib.sha256(im.tobytes()).digest();assert digest not in hashes;hashes.add(digest)
  ts=json.loads((RP/f'textures/blocks/{key}.texture_set.json').read_text())['minecraft:texture_set']
  for field in ('color','normal','metalness_emissive_roughness'):
   with Image.open(RP/f'textures/blocks/{ts[field]}.png') as im:assert im.size==(1024,1024)

def test_realm_blocks_do_not_share_art_with_other_blocks():
 data,unknown,missing=report();targets={'hakkai:realm_gallery_'+n for n in NAMES}
 for group in data['blocks']['shared_paths']+data['blocks']['identical_pixels']:assert not targets.intersection(group['assets']),group
 assert not [v for v in unknown+missing if v[0]=='blocks']
