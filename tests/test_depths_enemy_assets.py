"""Static checks, not a Bedrock renderer or AI simulation."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
import pillow_jxl
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from build_depths_enemies import SPECS

BP=ROOT/'Hakkai_v7.1.0/BehaviorPack'
RP=ROOT/'Hakkai_v7.1.0/ResourcePack'
ART=ROOT/'art_sources/depths'
def read(path):return json.loads(path.read_text(encoding='utf8'))

def test_unique_sources_and_bound_models():
 records=read(ART/'integrity.json');hashes=set();textures=set();geos=set();models=set()
 animations=read(RP/'animations/depths_enemies.animation.json')['animations']
 for name,s in SPECS.items():
  filename=f'depths_{name}';source=ART/(filename+'.jxl');texture=RP/'textures/entity'/(filename+'.png')
  with Image.open(source) as original,Image.open(texture) as png:
   assert original.mode==png.mode=='RGB' and original.size==png.size==(1024,1536)
   digest=hashlib.sha256(original.tobytes()).hexdigest();assert digest==records[source.name]['pixel_sha256'];assert original.tobytes()==png.tobytes();hashes.add(digest)
  bp=read(BP/'entities'/(filename+'.json'))['minecraft:entity'];client=read(RP/'entity'/(filename+'.entity.json'))['minecraft:client_entity']['description'];geo=read(RP/'models/entity'/(filename+'.geo.json'))['minecraft:geometry'][0]
  assert bp['description']['identifier']==client['identifier']==f'hakkai:{filename}'
  assert not bp['description']['is_spawnable'] and bp['description']['is_summonable']
  components=bp['components'];assert 'monster' in components['minecraft:type_family']['family'];assert components['minecraft:collision_box']=={'width':.6,'height':1.95}
  assert 'minecraft:loot' not in components and 'minecraft:experience_reward' not in components
  assert client['geometry']['default']==geo['description']['identifier'];geos.add(client['geometry']['default']);textures.add(client['textures']['default']);assert client['textures']['default']==f'textures/entity/{filename}'
  assert geo['description']['texture_width']==1024 and geo['description']['texture_height']==1536
  names={b['name'] for b in geo['bones']};assert {'body','head','left_arm','right_arm','left_leg','right_leg'}<=names
  for bone in geo['bones']:
   for cube in bone.get('cubes',[]):
    assert all(x>0 for x in cube['size'])
    for face in cube['uv'].values():
     x,y=face['uv'];w,h=face['uv_size'];assert 0<=x<x+w<=1024 and 0<=y<y+h<=1536
  models.add(json.dumps(geo['bones'],sort_keys=True));walk=client['animations']['walk'];assert walk in animations;assert set(animations[walk]['bones'])=={'left_arm','right_arm','left_leg','right_leg'}
 assert len(hashes)==len(textures)==len(geos)==len(models)==3
