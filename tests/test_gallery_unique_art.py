"""Distinct gallery source/atlas/material and generated texture regression checks."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from build_gallery_unique_art import NAMES, BP, RP, build

def test_unique_gallery_art():
 atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data']; hashes=set()
 for name in NAMES:
  key='hakkai_'+name
  material=json.loads((BP/f'blocks/{name}.json').read_text())['minecraft:block']['components']['minecraft:material_instances']['*']
  assert material['texture']==key
  assert atlas[key]['textures']==f'textures/blocks/{key}'
  for path,data in build(name).items():assert path.read_bytes()==data, path
  color=RP/f'textures/blocks/{key}.png';im=Image.open(color);assert im.size==(1024,1024) and im.convert('RGBA').getchannel('A').getextrema()==(255,255)
  digest=hashlib.sha256(im.tobytes()).hexdigest();assert digest not in hashes;hashes.add(digest)
  ts=json.loads((RP/f'textures/blocks/{key}.texture_set.json').read_text())['minecraft:texture_set']
  for field in ('color','normal','metalness_emissive_roughness'):
   with Image.open(RP/f'textures/blocks/{ts[field]}.png') as map_:assert map_.size==im.size

def test_gallery_art_not_shared_with_any_other_block():
 from audit_visible_texture_reuse import report
 data,unknown,missing=report();targets={'hakkai:'+n for n in NAMES}
 for group in data['blocks']['shared_paths']+data['blocks']['identical_pixels']:
  assert not targets.intersection(group['assets']),group
 assert not [v for v in unknown+missing if v[0]=='blocks']
