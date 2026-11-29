"""Independent armor art, individual 3D forms, bindings and regeneration."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_armor_art import PARTS,build,RP,EQ
from audit_visible_texture_reuse import report
from build_unique_armor_models import model

def test_new_wearable_art_is_independent_and_regenerable():
 seen=set();models=json.loads((RP/'models/entity/hakkai_unique_wearable_armor.geo.json').read_text())['minecraft:geometry'];assert len(models)==len(PARTS);shapes=set()
 for name,part in PARTS.items():
  geometry=next(g for g in models if g['description']['identifier']==f'geometry.hakkai.armor_unique_{name}');assert geometry==model(name)
  assert {b['name'] for b in geometry['bones']}=={'waist','body','head','rightArm','leftArm','rightLeg','leftLeg'}
  cubes=[c for b in geometry['bones'] for c in b.get('cubes',[])];shapes.add(json.dumps(cubes,sort_keys=True));assert all(all(v>0 for v in c['size']) for c in cubes)
  for c in cubes:
   for face in c['uv'].values():
    u,v=face['uv'];w,h=face['uv_size'];assert 0<=u<u+w<=64 and 0<=v<v+h<=64

  source=ROOT/f'art_sources/unique_armor/{name}.jpg'
  assert source.exists();assert hashlib.sha256(source.read_bytes()).digest() not in seen;seen.add(hashlib.sha256(source.read_bytes()).digest())
  for path,expected in build(name).items():assert path.read_bytes()==expected,path
  with Image.open(EQ/f'{name}.png') as image:assert image.size==(1024,1024)
  attach=json.loads((RP/f'attachables/{name}.json').read_text())['minecraft:attachable']['description']
  assert attach['textures']['default']==f'textures/hakkai/equipment/{name}' and attach['geometry']['default']==f'geometry.hakkai.armor_unique_{name}'
  sets=json.loads((EQ/f'{name}.texture_set.json').read_text())['minecraft:texture_set']
  assert sets=={'color':name,'normal':name+'_n','metalness_emissive_roughness':name+'_mer'}
  for field in sets.values():
   with Image.open(EQ/f'{field}.png') as image:assert image.size==(1024,1024)
 assert len(shapes)==len(PARTS)
 data,unknown,missing=report();targets={'hakkai:'+n for n in PARTS}
 for group in data['attachables']['shared_paths']+data['attachables']['identical_pixels']:assert not targets.intersection(group['assets']),group
 assert not [x for x in unknown+missing if x[0]=='attachables']

def test_legacy_builders_reapply_unique_art():
 for path in ('build_icon_matched_armor.py','create_series_armor.py'):
  assert 'build_unique_armor_art.py' in (ROOT/'tools'/path).read_text()
