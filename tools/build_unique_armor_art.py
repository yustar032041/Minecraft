#!/usr/bin/env python3
"""Independently painted wearable armor UV atlases.

Front-oriented artwork is fitted to existing armor geometry; backs and sides
are approximations from quiet source regions, not hand-painted rear views.
Normal/MER maps are color-derived approximations. Item icons, stats and recipes
are not changed. This is not a replacement for the rest of the armor catalogue.
"""
import argparse,io,json
from pathlib import Path
from PIL import Image,ImageOps,ImageEnhance
try:import pillow_jxl  # register lossless JPEG XL source decoder
except ImportError as exc:raise ImportError('Install art dependencies: pip install -r requirements-art.txt') from exc
from build_icon_matched_armor import UV,texture_maps,RP,EQ,ROOT
PARTS={'gear_090':'chest','gear_091':'helmet','gear_092':'boots','series_leggings_05':'leggings',
 'gear_170':'chest','gear_171':'helmet','gear_172':'boots','series_leggings_10':'leggings',
 'gear_106':'chest','gear_107':'helmet','gear_108':'boots','series_leggings_06':'leggings',
 'gear_122':'chest','gear_123':'helmet','gear_124':'boots','series_leggings_07':'leggings',
 'gear_138':'chest','gear_139':'helmet','gear_140':'boots','series_leggings_08':'leggings',
 'gear_154':'chest','gear_155':'helmet','gear_156':'boots','series_leggings_09':'leggings',
 'gear_026':'chest','gear_027':'helmet','gear_028':'boots','series_leggings_01':'leggings',
 'gear_042':'chest','gear_043':'helmet','gear_044':'boots','series_leggings_02':'leggings',
 'gear_058':'chest','gear_059':'helmet','gear_060':'boots','series_leggings_03':'leggings',
 'gear_010':'chest','gear_011':'helmet','gear_012':'boots','series_leggings_00':'leggings',
 'gear_074':'chest','gear_075':'helmet','gear_076':'boots','series_leggings_04':'leggings',
 'gear_188':'chest','gear_196':'chest','gear_204':'chest',
 'gear_189':'chest','gear_197':'chest','gear_205':'chest',
 'gear_190':'chest','gear_198':'chest','gear_206':'chest',
 'gear_191':'chest','gear_199':'chest','gear_207':'chest',
 'gear_192':'chest','gear_200':'chest','gear_208':'chest',
 'gear_193':'chest','gear_201':'chest','gear_209':'chest',
 'gear_194':'chest','gear_202':'chest','gear_210':'chest','gear_195':'chest',
 'gear_203':'chest','gear_211':'chest','gear_186':'chest','gear_187':'chest','gear_212':'chest','gear_213':'chest',
 'guardian_armor_0_helmet':'helmet','guardian_armor_0_leggings':'leggings','guardian_armor_0_boots':'boots','guardian_armor_1_helmet':'helmet',
 'guardian_armor_1_leggings':'leggings','guardian_armor_1_boots':'boots',
 'guardian_armor_2_helmet':'helmet','guardian_armor_2_leggings':'leggings','guardian_armor_2_boots':'boots',
 'guardian_armor_3_helmet':'helmet','guardian_armor_3_leggings':'leggings','guardian_armor_3_boots':'boots',
 'guardian_armor_4_helmet':'helmet','guardian_armor_4_leggings':'leggings','guardian_armor_4_boots':'boots',
 'guardian_armor_5_helmet':'helmet','guardian_armor_5_leggings':'leggings','guardian_armor_5_boots':'boots',
 'guardian_armor_6_helmet':'helmet','guardian_armor_6_leggings':'leggings','guardian_armor_6_boots':'boots',
 'guardian_armor_7_helmet':'helmet','guardian_armor_7_leggings':'leggings','guardian_armor_7_boots':'boots',
 'nightwalker_armor_helmet':'helmet','nightwalker_armor_leggings':'leggings','nightwalker_armor_boots':'boots',
 'united_armor_helmet':'helmet','united_armor_leggings':'leggings','united_armor_boots':'boots',
 'ult_helmet':'helmet','ult_chest':'chest','ult_leggings':'leggings','ult_boots':'boots'}
SIZE=1024
# crop coordinates are normalized to each individually created source image
CROPS={
'chest':{'main':(.27,.2,.73,.92),'back':(.39,.53,.48,.87),'side':(.30,.28,.39,.76),'trim':(.42,.10,.58,.24),'detail':(.39,.31,.61,.70),'left':(.03,.10,.34,.50),'right':(.66,.10,.97,.50)},
'helmet':{'main':(.33,.10,.67,.93),'back':(.43,.18,.49,.53),'side':(.24,.20,.37,.71),'trim':(.43,.08,.57,.42),'detail':(.39,.29,.61,.76),'left':(.15,.13,.38,.72),'right':(.62,.13,.85,.72)},
'leggings':{'main':(.24,.09,.76,.60),'back':(.31,.22,.42,.54),'side':(.30,.2,.45,.75),'trim':(.29,.10,.71,.24),'detail':(.27,.31,.73,.65),'left':(.24,.20,.49,.90),'right':(.51,.20,.76,.90)},
'boots':{'main':(.20,.06,.48,.69),'back':(.30,.25,.43,.70),'side':(.28,.18,.44,.75),'trim':(.22,.08,.48,.24),'detail':(.20,.22,.48,.62),'left':(.19,.10,.49,.77),'right':(.51,.10,.81,.77),'toeleft':(.08,.72,.50,.96),'toeright':(.50,.72,.92,.96)} }

def source_path(name):
 paths=[ROOT/f'art_sources/unique_armor/{name}.{ext}' for ext in ('jpg','png','webp','jxl')]
 found=[p for p in paths if p.is_file()]
 if len(found)!=1:raise ValueError(f'expected exactly one armor source for {name}: {found}')
 return found[0]

def render(name):
 if name not in PARTS:raise ValueError(name)
 part=PARTS[name];im=Image.open(source_path(name)).convert('RGB');W,H=im.size;tex=Image.new('RGBA',(SIZE,SIZE),(44,52,60,255));scale=SIZE//64
 def region(key,shade=1,symmetric=False,area=None):
  x,y,w,h=area or UV[key];xy=(x*scale,y*scale);wh=(w*scale,h*scale);crop=im.crop(tuple(round(v*(W if i%2==0 else H)) for i,v in enumerate(CROPS[part][key])))
  if symmetric:
   # Helmet artwork is already a centered face. Mirroring the full source
   # into each half duplicated its central jewel and visor. Mirror only the
   # left half around the original center instead. Rear material remains the
   # separately sampled quiet strip and is still just an approximation.
   if part=='helmet' and key=='main':crop=crop.crop((0,0,(crop.width+1)//2,crop.height))
   half=ImageOps.fit(crop,(wh[0]//2,wh[1]),Image.Resampling.LANCZOS);patch=Image.new('RGB',wh);patch.paste(half,(0,0));patch.paste(ImageOps.mirror(half),(wh[0]//2,0))
  else:patch=ImageOps.fit(crop,wh,Image.Resampling.LANCZOS)
  if shade!=1:patch=ImageEnhance.Brightness(patch).enhance(shade)
  tex.paste(patch.convert('RGBA'),xy)
 region('main',symmetric=part=='helmet');region('back',.8,True);region('side',.85)
 # top uses the trim source but occupies its own UV island
 x,y,w,h=UV['top'];crop=im.crop(tuple(round(v*(W if i%2==0 else H)) for i,v in enumerate(CROPS[part]['trim'])));tex.paste(ImageOps.fit(crop,(w*scale,h*scale),Image.Resampling.LANCZOS).convert('RGBA'),(x*scale,y*scale))
 for n in ('detail','trim'):region(n)
 if part=='boots':
  for n in ('toeleft','toeright'):region(n)
 for n in ('left','right'):
  x,y,w,h=UV[n];region(n,area=(x,y,w,9) if part=='chest' else None)
 return tex

def png(im):
 out=io.BytesIO();im.convert('RGB').save(out,format='PNG',optimize=True);return out.getvalue()
def normal_png(im):
 # These are approximate color-derived normals, smoothed to suppress noise.
 # Color art remains full-resolution; explicit RGB channels are preserved.
 smooth=im.resize((160,160),Image.Resampling.BOX).resize((SIZE,SIZE),Image.Resampling.BILINEAR)
 return png(smooth)

def build(name):
 image=render(name);normal,mer=texture_maps(image)
 return {EQ/f'{name}.png':png(image),EQ/f'{name}_n.png':normal_png(normal),EQ/f'{name}_mer.png':png(mer)}
def main():
 parser=argparse.ArgumentParser();group=parser.add_mutually_exclusive_group(required=True);group.add_argument('--write',action='store_true');group.add_argument('--check',action='store_true');args=parser.parse_args()
 for name,part in PARTS.items():
  ap=RP/f'attachables/{name}.json';obj=json.loads(ap.read_text(encoding='utf8'));desc=obj['minecraft:attachable']['description'];expected=f'geometry.hakkai.armor_unique_{name}'
  if args.write:
   desc['geometry']['default']=expected;ap.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
  elif desc['geometry']['default']!=expected or desc['textures']['default']!=f'textures/hakkai/equipment/{name}':raise SystemExit(f'wrong armor binding: {name}')
  for path,data in build(name).items():
   if args.write:path.write_bytes(data)
   elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'stale {path}')
 from build_unique_armor_models import apply_models
 apply_models(write=args.write)
 print(f'{len(PARTS)} independent 1024px wearable armor atlases and 3D forms', 'written' if args.write else 'verified')
if __name__=='__main__':main()
