"""Both fluid machines retain distinct complete texture bindings and regenerable art."""
import json,sys,hashlib
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_fluid_machine_art import NAMES,RP,build
from audit_visible_texture_reuse import report

def test_fluid_machine_art():
 bp=ROOT/'Hakkai_v7.1.0/BehaviorPack';atlas=json.loads((RP/'textures/terrain_texture.json').read_text())['texture_data'];hashes=set()
 for n in NAMES:
  key='hakkai_'+n;block=json.loads((bp/f'blocks/{n}.json').read_text())['minecraft:block']
  assert atlas[key]['textures']==f'textures/blocks/{key}'
  assert block['components']['minecraft:material_instances']['*']['texture']==key
  for permutation in block.get('permutations',[]):assert permutation['components']['minecraft:material_instances']['*']['texture']==key
  for path,expected in build(n).items():assert path.read_bytes()==expected,path
  ts=json.loads((RP/f'textures/blocks/{key}.texture_set.json').read_text())['minecraft:texture_set']
  for field in ('color','normal','metalness_emissive_roughness'):
   with Image.open(RP/f'textures/blocks/{ts[field]}.png') as im:
    assert im.size==(1024,1024)
    if field=='color':
     h=hashlib.sha256(im.tobytes()).digest();assert h not in hashes;hashes.add(h)
 data,unknown,missing=report();targets={'hakkai:'+n for n in NAMES}
 for group in data['blocks']['shared_paths']+data['blocks']['identical_pixels']:assert not targets.intersection(group['assets']),group
 assert not [v for v in unknown+missing if v[0]=='blocks']

def test_legacy_generator_reapplies_independent_materials():
 src=(ROOT/'tools/build_fluid_assets.py').read_text()
 assert 'build_fluid_machine_art.py' in src and 'build_unique_kinetic_housings.py' in src and 'check=True' in src
