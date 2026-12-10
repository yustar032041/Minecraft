import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_directional_art import SUFFIXES,color,pump_maps
from build_unique_ruin_art import NAMES,build,RP,BP
from audit_visible_texture_reuse import report

def test_directions_and_ruins_bind_distinct_regenerable_images():
 atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data'];targets=[];hashes=set()
 for suffix in SUFFIXES:
  for prefix in ('gantry','fluid_pump'):
   name=prefix+suffix;key='hakkai_'+name+('_3d' if prefix=='fluid_pump' else '');block=json.loads((BP/f'blocks/{name}.json').read_text())['minecraft:block']
   assert block['components']['minecraft:material_instances']['*']['texture']==key
   assert atlas[key]['textures']==f'textures/blocks/{key}'
   outputs=pump_maps(name) if prefix=='fluid_pump' else {RP/f'textures/blocks/{key}.png':color(name)}
   for path,expected in outputs.items():assert path.read_bytes()==expected,path
   with Image.open(RP/f'textures/blocks/{key}.png') as im:
    assert im.size==(1024,1024);digest=hashlib.sha256(im.convert('RGBA').tobytes()).digest();assert digest not in hashes;hashes.add(digest)
   targets.append('hakkai:'+name)
 for name in NAMES:
  key='hakkai_ruin_'+name;block=json.loads((BP/f'blocks/ruin_{name}.json').read_text())['minecraft:block']
  assert block['components']['minecraft:material_instances']['*']['texture']==key
  assert atlas[key]['textures']==f'textures/blocks/{key}'
  for path,expected in build(name).items():assert path.read_bytes()==expected,path
  with Image.open(RP/f'textures/blocks/{key}.png') as im:
   assert im.size==(1024,1024);digest=hashlib.sha256(im.convert('RGBA').tobytes()).digest();assert digest not in hashes;hashes.add(digest)
  targets.append('hakkai:ruin_'+name)
 data,unknown,missing=report()
 for group in data['blocks']['shared_paths']+data['blocks']['identical_pixels']:assert not set(targets).intersection(group['assets']),group
 assert not [v for v in unknown+missing if v[0]=='blocks']
