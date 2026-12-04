#!/usr/bin/env python3
"""Create a distinct helm icon from its original AI-generated material study.

The source contains a drawn light checkerboard rather than true transparency.
Remove large neutral checkerboard components (including enclosed wheel holes),
keep the central emblem, then create unique color/normal/material maps. This is
an inventory-art prototype; in-game texture loading is not proven by this tool.
"""
import argparse, io, json
from pathlib import Path
import numpy as np
from scipy import ndimage
from PIL import Image,ImageFilter
ROOT=Path(__file__).resolve().parents[1]
RP=ROOT/'addons/hakkai/ResourcePack'
KEY='hakkai_water_skiff_helm'

def build():
 src=Image.open(ROOT/'art_sources/skiff/helm_source.png').convert('RGB')
 arr=np.asarray(src,dtype=np.int16);h,w=arr.shape[:2]
 neutral=(arr.min(axis=2)>=217)&((arr.max(axis=2)-arr.min(axis=2))<=7)
 labels,count=ndimage.label(neutral);sizes=np.bincount(labels.ravel())
 yy,xx=np.indices((h,w));center=(w/2,h/2)
 centers=ndimage.center_of_mass(neutral,labels,range(1,count+1))
 bg=np.zeros(count+1,dtype=bool)
 for i,(cy,cx) in enumerate(centers,1):
  # Emblem and highlights belong to the center, never erase them.
  if sizes[i]>=30000 or sizes[i]>=450 and np.hypot(cx-center[0],cy-center[1])>150:bg[i]=True
 mask=np.where(bg[labels],0,255).astype('uint8')
 # Closing tiny anti-aliased checkerboard gaps avoids floating speckles.
 background=ndimage.binary_closing(mask==0,iterations=2,border_value=1)
 alpha=Image.fromarray(np.where(background,0,255).astype('uint8'),'L').filter(ImageFilter.GaussianBlur(.55))
 src.putalpha(alpha);src=src.resize((1024,1024),Image.Resampling.LANCZOS)
 a=np.asarray(src,dtype=np.uint8);l=np.asarray(src.convert('L'),dtype=np.float32);gy,gx=np.gradient(l)
 n=np.empty_like(a);n[:,:,0]=np.clip(128-gx*1.2,0,255);n[:,:,1]=np.clip(128+gy*1.2,0,255);n[:,:,2]=255;n[:,:,3]=a[:,:,3]
 mer=np.empty_like(a);mer[:,:,0]=0;mer[:,:,1]=0;mer[:,:,2]=220;mer[:,:,3]=a[:,:,3]
 out={}
 def png(im):
  b=io.BytesIO();im.save(b,format='PNG',optimize=True);return b.getvalue()
 folder=RP/'textures/items'
 out[folder/(KEY+'.png')]=png(src)
 out[folder/(KEY+'_normal.png')]=png(Image.fromarray(n,'RGBA'))
 out[folder/(KEY+'_mer.png')]=png(Image.fromarray(mer,'RGBA'))
 obj={'format_version':'1.16.100','minecraft:texture_set':{'color':KEY,'normal':KEY+'_normal','metalness_emissive_roughness':KEY+'_mer'}}
 out[folder/(KEY+'.texture_set.json')]=(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode()
 return out

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 for path,data in build().items():
  if a.write:path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'art differs: {path}')
 print('Skiff helm original icon and matching texture set:', 'written' if a.write else 'verified')
if __name__=='__main__':main()
