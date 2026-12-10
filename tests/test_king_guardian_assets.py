"""Static checks only: these do not test native timer or client rendering."""
import json, subprocess, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
pack=root/'addons/hakkai';bp=pack/'BehaviorPack/entities';rp=pack/'ResourcePack/entity'
subprocess.run([sys.executable,str(root/'tools/build_king_guardian_assets.py'),'--check'],check=True)
anims={}
for file in (pack/'ResourcePack/animations').glob('*.json'):
 anims.update(json.loads(file.read_text()).get('animations',{}))
textures=set()
for i in range(8):
 normal=json.loads((bp/f'guardian_{i}.json').read_text())['minecraft:entity']
 special=json.loads((bp/f'king_guardian_{i}.json').read_text())['minecraft:entity']
 nclient=json.loads((rp/f'guardian_{i}.entity.json').read_text())['minecraft:client_entity']['description']
 client=json.loads((rp/f'king_guardian_{i}.entity.json').read_text())['minecraft:client_entity']['description']
 c=special['components'];assert c['minecraft:health']['max']==40<normal['components']['minecraft:health']['max']
 assert c['minecraft:type_family']['family']==['monster','hakkai_king_guardian']
 assert not {'minecraft:loot','minecraft:experience_reward','minecraft:boss'} & c.keys()
 assert special['description']['is_spawnable'] is False
 assert c['minecraft:timer']['time']=={'min':60,'max':60}
 assert client['geometry']['default']==f'geometry.hakkai.king_guardian_{i}' and client['geometry']!=nclient['geometry']
 assert client['textures']['default']==f'textures/entity/king_guardian_{i}' and client['textures']!=nclient['textures']
 assert client['animations']==nclient['animations']
 textures.add(client['textures']['default'])
 normal_model=json.loads((pack/f'ResourcePack/models/entity/guardian_{i}.geo.json').read_text())['minecraft:geometry'][0]
 special_model=json.loads((pack/f'ResourcePack/models/entity/king_guardian_{i}.geo.json').read_text())['minecraft:geometry'][0]
 normal_bones={b['name']:b for b in normal_model['bones']};special_bones={b['name']:b for b in special_model['bones']}
 assert set(normal_bones)<set(special_bones)
 for animation in client['animations'].values():
  assert animation in anims and set(anims[animation].get('bones',{}))<=set(special_bones), (i,animation)
 width=special_model['description']['texture_width'];height=special_model['description']['texture_height'];assert width==height==1024
 for b in special_model['bones']:
  for cube in b.get('cubes',[]):
   for face in cube['uv'].values():
    x,y=face['uv'];w,h=face['uv_size'];assert 0<=x<x+w<=width and 0<=y<y+h<=height, (i,b['name'])
 for name,original in normal_bones.items():
  actual=special_bones[name];assert actual['pivot']==original['pivot'] and actual.get('parent')==original.get('parent')
  for a,b in zip(actual['cubes'],original['cubes']):assert a['origin']==b['origin'] and a['size']==b['size']
 assert (pack/f'ResourcePack/textures/entity/guardian_{i}.png').read_bytes()!=(pack/f'ResourcePack/textures/entity/king_guardian_{i}.png').read_bytes()
 assert 'spawn_egg' not in client
 for lang in ('ja_JP','en_US'):
  assert f'entity.hakkai:king_guardian_{i}.name=' in (pack/'ResourcePack/texts'/f'{lang}.lang').read_text()
assert len(textures)==8
subprocess.run([sys.executable,str(root/'tools/build_king_guardian_appearances.py'),'--check'],check=True)
print('8 king guardian assets have individual models and textures, animation-compatible joints and isolated no-reward family (static only)')
