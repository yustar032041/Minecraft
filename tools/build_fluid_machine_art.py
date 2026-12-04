#!/usr/bin/env python3
"""Build two independent machine textures and approximate color-derived PBR maps.

Does not touch machine components, animations, loot, recipes, or networking.
"""
import argparse,io,json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parents[1];RP=ROOT/'addons/hakkai/ResourcePack';NAMES=('fluid_basin','fluid_loader')

def build(name):
 if name not in NAMES:raise ValueError(name)
 src=ImageOps.exif_transpose(Image.open(ROOT/f'art_sources/machines/{name}.jpg')).convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS).convert('RGBA')
 rgba=np.asarray(src,dtype=np.uint8);rgb=rgba[:,:,:3].astype(np.float32);height=gaussian_filter(rgb[:,:,0]*.2126+rgb[:,:,1]*.7152+rgb[:,:,2]*.0722,1.2);gy,gx=np.gradient(gaussian_filter(height,sigma=3))
 normal=np.empty_like(rgba);normal[:,:,0]=np.clip(128-gx*1.6,0,255);normal[:,:,1]=np.clip(128+gy*1.6,0,255);normal[:,:,2]=254;normal[:,:,3]=255
 mer=np.empty_like(rgba);mer[:,:,0]=0;mer[:,:,1]=0;mer[:,:,2]=np.clip(210+(height-128)*.14,155,240);mer[:,:,3]=255
 def png(im):
  b=io.BytesIO();im.convert('RGB').save(b,format='PNG',optimize=True);return b.getvalue()
 key='hakkai_'+name;d=RP/'textures/blocks';ts={'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}}
 # Round each color channel to near-eight-step values to reduce PNG size.
 # The independent JPEG master is retained; PBR derivatives stay RGB.
 color=Image.fromarray(np.minimum(((np.asarray(src.convert('RGB'),dtype=np.uint16)+4)//8)*8,255).astype(np.uint8),'RGB')
 return {d/(key+'.png'):png(color),d/(key+'_normal.png'):png(Image.fromarray(normal,'RGBA')),d/(key+'_mer.png'):png(Image.fromarray(mer,'RGBA')),d/(key+'.texture_set.json'):(json.dumps(ts,indent=2)+'\n').encode()}

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 for n in NAMES:
  for path,data in build(n).items():
   if a.write:path.write_bytes(data)
   elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'art differs: {path}')
 print('Independent basin and loader textures', 'written' if a.write else 'verified')
if __name__=='__main__':main()
