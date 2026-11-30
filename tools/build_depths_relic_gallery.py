#!/usr/bin/env python3
"""Extract 1024px journal pictures from three original high-resolution images.

Purely visual UI assets, not inventory items; automatic cutouts are approximate.
Requires the pinned Pillow, numpy and OpenCV art dependencies.
"""
import argparse,io
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'art_sources/depths_relics'
UI=ROOT/'Hakkai_v7.1.0/ResourcePack/textures/ui'
NAMES=('entrance_tablet','corridor_seal','abyss_core')

def create(name):
 image=Image.open(ART/(name+'.png')).convert('RGB')
 small=image.copy();small.thumbnail((768,768),Image.Resampling.LANCZOS)
 rgb=np.array(small);bg=rgb[0,0].astype(np.int16)
 delta=np.max(np.abs(rgb.astype(np.int16)-bg),axis=2)
 labels=np.full(delta.shape,cv2.GC_PR_FGD,np.uint8)
 labels[delta<32]=cv2.GC_PR_BGD;labels[delta<10]=cv2.GC_BGD;labels[delta>60]=cv2.GC_FGD
 labels[:4,:]=labels[-4:,:]=labels[:,:4]=labels[:,-4:]=cv2.GC_BGD
 cv2.setRNGSeed(32)
 cv2.grabCut(cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),labels,None,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),4,cv2.GC_INIT_WITH_MASK)
 mask=np.where((labels==cv2.GC_FGD)|(labels==cv2.GC_PR_FGD),255,0).astype(np.uint8)
 mask=cv2.GaussianBlur(mask,(3,3),.6)
 alpha=Image.fromarray(mask).resize(image.size,Image.Resampling.LANCZOS)
 image=image.convert('RGBA');image.putalpha(alpha);bounds=image.getbbox()
 if not bounds:raise ValueError('empty art '+name)
 image=image.crop(bounds);image.thumbnail((920,920),Image.Resampling.LANCZOS)
 result=Image.new('RGBA',(1024,1024),(0,0,0,0));result.alpha_composite(image,((1024-image.width)//2,(1024-image.height)//2))
 return result

def main():
 parser=argparse.ArgumentParser();g=parser.add_mutually_exclusive_group(required=True);g.add_argument('--write',action='store_true');g.add_argument('--check',action='store_true');a=parser.parse_args();UI.mkdir(parents=True,exist_ok=True)
 for name in NAMES:
  buffer=io.BytesIO();create(name).save(buffer,format='PNG',optimize=True);path=UI/f'hakkai_depths_{name}.png'
  if a.write:path.write_bytes(buffer.getvalue())
  elif not path.exists() or path.read_bytes()!=buffer.getvalue():raise SystemExit('stale '+str(path))
 print('Three independent 1024px gallery icons', 'written' if a.write else 'verified')
if __name__=='__main__':main()
