#!/usr/bin/env python3
"""Create independent 1024px art for the eight realm gallery blocks.

The generated normal/roughness maps are color-derived approximations.
No behavior, light, loot, or recipes are changed.
"""
import argparse,io,json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parents[1];PACK=ROOT/'Hakkai_v7.1.0';BP=PACK/'BehaviorPack';RP=PACK/'ResourcePack'
NAMES=('meadow','mist','dune','frost','thunder','garden','cloud','time')

def build(name):
 src=ImageOps.exif_transpose(Image.open(ROOT/f'art_sources/realms/{name}.jpg')).convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS).convert('RGBA')
 rgba=np.asarray(src,dtype=np.uint8);rgb=rgba[:,:,:3].astype(np.float32);height=gaussian_filter(rgb[:,:,0]*.2126+rgb[:,:,1]*.7152+rgb[:,:,2]*.0722,1.2);gy,gx=np.gradient(gaussian_filter(height,sigma=3))
 normal=np.empty_like(rgba);normal[:,:,0]=np.clip(128-gx*1.6,0,255);normal[:,:,1]=np.clip(128+gy*1.6,0,255);normal[:,:,2]=254;normal[:,:,3]=255
 mer=np.empty_like(rgba);mer[:,:,0]=0;mer[:,:,1]=0;mer[:,:,2]=np.clip(210+(height-128)*.14,155,240);mer[:,:,3]=255
 def png(im):
  b=io.BytesIO();im.convert('RGB').save(b,format='PNG',optimize=True);return b.getvalue()
 key='hakkai_realm_gallery_'+name;folder=RP/'textures/blocks';ts={'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}}
 # Round each color channel to near-eight-step values to reduce PNG size.
 # The independent JPEG master is retained; PBR derivatives stay RGB.
 color=Image.fromarray(np.minimum(((np.asarray(src.convert('RGB'),dtype=np.uint16)+4)//8)*8,255).astype(np.uint8),'RGB')
 return {folder/(key+'.png'):png(color),folder/(key+'_normal.png'):png(Image.fromarray(normal,'RGBA')),folder/(key+'_mer.png'):png(Image.fromarray(mer,'RGBA')),folder/(key+'.texture_set.json'):(json.dumps(ts,indent=2)+'\n').encode()}

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 atlaspath=RP/'textures/terrain_texture.json';atlas=json.loads(atlaspath.read_text(encoding='utf8'))
 for name in NAMES:
  key='hakkai_realm_gallery_'+name;entry={'textures':f'textures/blocks/{key}'};path=BP/f'blocks/realm_gallery_{name}.json';obj=json.loads(path.read_text(encoding='utf8'));mat=obj['minecraft:block']['components']['minecraft:material_instances']['*']
  if a.write:
   atlas['texture_data'][key]=entry;mat['texture']=key;path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
  elif atlas['texture_data'].get(key)!=entry or mat.get('texture')!=key:raise SystemExit(f'{name}: atlas or material binding stale')
  for dest,data in build(name).items():
   if a.write:dest.write_bytes(data)
   elif not dest.exists() or dest.read_bytes()!=data:raise SystemExit(f'art differs: {dest}')
 if a.write:atlaspath.write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print(f'{len(NAMES)} independent realm gallery textures', 'written' if a.write else 'verified')
if __name__=='__main__':main()
