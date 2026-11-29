"""Static no-reuse gate for custom item icons; other asset types are inventoried."""
import json,sys,subprocess
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from audit_visible_texture_reuse import report,markdown

def test_all_custom_item_icon_bindings_are_unique_and_resolve():
 data,unknown,missing=report()
 assert not data['items']['shared_paths'],data['items']['shared_paths']
 assert not data['items']['identical_pixels'],data['items']['identical_pixels']
 assert not [v for v in unknown+missing if v[0]=='items']
 assert not json.loads((ROOT/'texture_progress.json').read_text()).get('reused_existing',{})
 assert (ROOT/'テクスチャ重複_棚卸し.md').read_text()==markdown(data,unknown,missing)

def test_first_three_categories_remain_unique_and_attachables_are_audited():
 data,unknown,missing=report()
 assert not unknown and not missing
 for kind in ('items','blocks','entities'):
  value=data[kind]
  assert not value['shared_paths'], (kind,value['shared_paths'])
  assert not value['identical_pixels'], (kind,value['identical_pixels'])
 assert not data['attachables']['shared_paths']
 # The remaining icon-derived armor produces 8 identical sets. Keep these visible
 # as unfinished work; do not weaken the general --require-unique-visible gate.
 assert len(data['attachables']['identical_pixels'])<=8
 assert sum(len(g['assets']) for g in data['attachables']['identical_pixels'])<=28
 assert not data['cross_category']['shared_paths'] and not data['cross_category']['identical_pixels']

def test_detector_finds_shared_path_and_copied_pixels(tmp_path):
 bp=tmp_path/'BehaviorPack';rp=tmp_path/'ResourcePack'
 for p in [bp/'items',bp/'blocks',rp/'entity',rp/'attachables',rp/'textures/items']:p.mkdir(parents=True,exist_ok=True)
 def put(p,obj):p.write_text(json.dumps(obj))
 put(rp/'textures/terrain_texture.json',{'texture_data':{}})
 put(rp/'textures/item_texture.json',{'texture_data':{'a':{'textures':'textures/items/a'},'b':{'textures':'textures/items/b'}}})
 for name,key in [('one','a'),('two','a'),('three','b')]:put(bp/'items'/f'{name}.json',{'minecraft:item':{'components':{'minecraft:icon':key}}})
 Image.new('RGBA',(2,2),(5,9,20,255)).save(rp/'textures/items/a.png');Image.new('RGBA',(2,2),(5,9,20,255)).save(rp/'textures/items/b.png')
 for name,texture in [('weapon_a','a'),('weapon_b','a'),('weapon_c','b')]:
  put(rp/'attachables'/f'{name}.json',{'minecraft:attachable':{'description':{'identifier':'hakkai:'+name,'textures':{'default':'textures/items/'+texture,'enchanted':'textures/misc/enchanted_item_glint'}}}})
 data,unknown,missing=report(tmp_path);assert not unknown and not missing
 assert data['attachables']['shared_paths'][0]['assets']==['hakkai:weapon_a','hakkai:weapon_b']
 assert data['attachables']['identical_pixels'][0]['assets']==['hakkai:weapon_a','hakkai:weapon_b','hakkai:weapon_c']
 assert len(data['cross_category']['shared_paths'])==2
 assert len(data['cross_category']['identical_pixels'])==1
 assert data['items']['shared_paths'][0]['assets']==['one','two']
 assert data['items']['identical_pixels'][0]['assets']==['one','three','two']
 (rp/'textures/items/b.png').unlink();assert set(report(tmp_path)[2])=={('items','textures/items/b'),('attachables','textures/items/b')}

def test_skiff_uses_dedicated_model_texture_and_high_resolution_icon():
 bp=ROOT/'Hakkai_v7.1.0/BehaviorPack';rp=ROOT/'Hakkai_v7.1.0/ResourcePack'
 skiff=json.loads((rp/'entity/water_skiff.entity.json').read_text())['minecraft:client_entity']['description']
 ferry=json.loads((rp/'entity/shore_ferry.entity.json').read_text())['minecraft:client_entity']['description']
 assert skiff['textures']['default']!=ferry['textures']['default'];assert skiff['geometry']['default']!=ferry['geometry']['default']
 assert json.loads((bp/'entities/water_skiff.json').read_text())['minecraft:entity']['description']['identifier']=='hakkai:water_skiff'
 model=json.loads((rp/'models/entity/water_skiff.geo.json').read_text())['minecraft:geometry'][0]
 assert model['description']['texture_width']==model['description']['texture_height']==2048
 assert len(model['bones'])>=7
 with Image.open(rp/'textures/entity/water_skiff.png') as image:assert image.size==(2048,2048)
 with Image.open(rp/'textures/items/hakkai_water_skiff_helm.png') as image:
  assert image.size==(1024,1024);assert image.convert('RGBA').getpixel((0,0))[3]==0
 for b in model['bones']:
  for cube in b['cubes']:
   for face in cube['uv'].values():
    x,y=face['uv'];w,h=face['uv_size'];assert 0<=x<x+w<=2048 and 0<=y<y+h<=2048
 for script in ('build_skiff_helm_art.py','build_water_skiff_art.py'):
  subprocess.run([sys.executable,str(ROOT/'tools'/script),'--check'],check=True,capture_output=True)
