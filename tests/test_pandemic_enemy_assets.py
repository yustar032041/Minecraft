"""Static checks only; do not prove Bedrock rendering, AI or balance."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from build_pandemic_enemies import SPECS
from mob_experience import NO_XP
BP=ROOT/'addons/hakkai/BehaviorPack'
RP=ROOT/'addons/hakkai/ResourcePack'
ART=ROOT/'art_sources/pandemic'

def read(path):return json.loads(path.read_text(encoding='utf8'))

def test_three_originals_models_ai_and_reproducible_outputs():
 subprocess.run([sys.executable,str(ROOT/'tools/build_pandemic_enemies.py'),'--check'],cwd=ROOT,check=True)
 hashes=set();textures=set();geometry=set();models=set();speeds=set();animations=read(RP/'animations/pandemic_enemies.animation.json')['animations']
 for name,s in SPECS.items():
  with Image.open(ART/(name+'.png')) as art,Image.open(RP/'textures/entity'/(name+'.png')) as texture:
   assert art.mode==texture.mode=='RGB' and art.size==texture.size==(1024,1536)
   assert art.tobytes()==texture.tobytes();hashes.add(hashlib.sha256(art.tobytes()).hexdigest())
  ent=read(BP/'entities'/(name+'.json'))['minecraft:entity'];client=read(RP/'entity'/(name+'.entity.json'))['minecraft:client_entity']['description'];geo=read(RP/'models/entity'/(name+'.geo.json'))['minecraft:geometry'][0]
  assert ent['description']=={'identifier':f'hakkai:{name}','is_spawnable':False,'is_summonable':True}
  components=ent['components'];assert 'monster' in components['minecraft:type_family']['family']
  assert not {'minecraft:loot','minecraft:experience_reward'} & components.keys();assert name in NO_XP
  assert components['minecraft:movement']['value']==s['speed'];speeds.add(s['speed']);assert components['minecraft:attack']['damage']==s['attack']
  targets=components['minecraft:behavior.nearest_attackable_target']['entity_types'];assert {x['filters']['value'] for x in targets}=={'player','villager'}
  assert client['identifier']==f'hakkai:{name}';assert client['textures']['default']==f'textures/entity/{name}';textures.add(client['textures']['default'])
  assert geo['description']['identifier']==client['geometry']['default'];geometry.add(client['geometry']['default']);models.add(json.dumps(geo['bones'],sort_keys=True))
  assert geo['description']['texture_width']==1024 and geo['description']['texture_height']==1536
  assert {'body','head','left_arm','right_arm','left_leg','right_leg'}<= {x['name'] for x in geo['bones']}
  for bone in geo['bones']:
   for cube in bone.get('cubes',[]):
    assert all(x>0 for x in cube['size'])
    for face in cube['uv'].values():
     x,y=face['uv'];w,h=face['uv_size'];assert 0<=x<x+w<=1024 and 0<=y<y+h<=1536
  walk=client['animations']['walk'];assert walk in animations;assert set(animations[walk]['bones'])=={'left_arm','right_arm','left_leg','right_leg'}
  assert f'entity.hakkai:{name}.name=' in (RP/'texts/ja_JP.lang').read_text(encoding='utf8')
 assert len(hashes)==len(textures)==len(geometry)==len(models)==len(speeds)==3
