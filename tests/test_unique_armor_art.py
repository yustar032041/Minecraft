"""Independent armor art, individual 3D forms, bindings and regeneration."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_armor_art import PARTS,build,RP,EQ,source_path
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

  source=source_path(name)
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

def test_helmet_center_emblem_is_not_duplicated(monkeypatch,tmp_path):
 from PIL import ImageDraw
 import build_unique_armor_art as art
 source=Image.new('RGB',(200,200),(0,0,0))
 ImageDraw.Draw(source).rectangle((98,0,101,199),fill=(255,255,255))
 path=tmp_path/'helmet.png';source.save(path)
 monkeypatch.setattr(art,'source_path',lambda name:path)
 rendered=art.render('ult_helmet')
 # Main face is a 16x24 island at 16 pixels per UV unit. A centered
 # stripe must remain centered rather than being mirrored into two crests.
 front=rendered.crop((0,0,256,384)).convert('RGB')
 xs={x for x in range(256) if front.getpixel((x,180))[0]>200}
 assert xs and min(xs)>100 and max(xs)<156,sorted(xs)

def test_registry_covers_every_wearable_piece():
 from build_icon_matched_armor import wearable_items
 assert len(PARTS)==106
 assert {name:part for name,part,_ in wearable_items()}==PARTS

def test_all_guardian_companion_parts_have_independent_bindings():
 # This must not silently become a partial set if a registry entry is removed.
 expected={f'guardian_armor_{realm}_{part}':part for realm in range(8) for part in ('helmet','leggings','boots')}
 assert all(PARTS.get(name)==part for name,part in expected.items())
 from build_icon_matched_armor import geometry
 signatures=set()
 for name,part in expected.items():
  g=model(name);bones={b['name']:b for b in g['bones']};base={b['name']:b for b in geometry(part)['bones']}
  active={'head'} if part=='helmet' else {'body','rightLeg','leftLeg'} if part=='leggings' else {'rightLeg','leftLeg'}
  assert {name for name,b in bones.items() if b.get('cubes')}==active
  assert any(len(bones[bone].get('cubes',[]))>len(base[bone].get('cubes',[])) for bone in active)
  signature=json.dumps([b.get('cubes',[]) for b in g['bones']],sort_keys=True)
  assert signature not in signatures,name
  signatures.add(signature)

def test_legacy_builders_reapply_unique_art():
 for path in ('build_icon_matched_armor.py','create_series_armor.py'):
  assert 'build_unique_armor_art.py' in (ROOT/'tools'/path).read_text()

def test_lossless_new_sources_preserve_the_generated_pixels_and_dpi():
 manifest=json.loads((ROOT/'art_sources/unique_armor/lossless_source_integrity.json').read_text())
 assert set(manifest)=={source_path(name).name for name in PARTS if source_path(name).suffix in ('.png','.webp','.jxl')}
 for name,record in manifest.items():
  with Image.open(ROOT/'art_sources/unique_armor'/name) as image:
   assert image.mode==record['mode'] and list(image.size)==record['size']
   if record.get('source_encoding')=='jpeg_reconstruction':
    from pillow_jxl import Decoder
    is_jpeg,_,data,_,_=Decoder(num_threads=2)((ROOT/'art_sources/unique_armor'/name).read_bytes())
    assert is_jpeg and hashlib.sha256(data).hexdigest()==record['original_jpeg_sha256']
   elif image.format in ('WEBP','JXL'):
    exif=image.getexif();assert exif.get(296)==2
    assert [float(exif.get(282)),float(exif.get(283))]==record['dpi']
   else:assert list(image.info['dpi'])==record['dpi']
   assert hashlib.sha256(image.tobytes()).hexdigest()==record['pixel_sha256']
