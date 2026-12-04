#!/usr/bin/env python3
"""Independent carved stone surfaces for eight distinct ruin blocks.

Procedural 1024px art, generated separately per block; no geometry, behavior,
loot or world-generation changes. Normals are approximate color relief.
"""
import argparse,io,json,math,random
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1];PACK=ROOT/'addons/hakkai';BP=PACK/'BehaviorPack';RP=PACK/'ResourcePack'
NAMES=('windstone','mossstone','sandstone','iceglass','thunderstone','moonstone','cloudstone','clockstone')
BASE=((153,154,111),(76,102,76),(170,126,92),(116,161,175),(83,102,124),(121,104,132),(177,183,174),(107,92,115))
ACCENT=((201,205,144),(133,173,114),(231,177,106),(169,228,238),(145,194,209),(199,164,199),(228,228,209),(207,174,137))

def render(name):
 idx=NAMES.index(name);rng=random.Random(50631+idx*8941);base=BASE[idx];accent=ACCENT[idx];im=Image.new('RGB',(1024,1024));d=ImageDraw.Draw(im)
 for y in range(1024):
  v=6*math.sin(y/47)+3*math.sin(y/9)+8*math.cos(y/176);d.line((0,y,1023,y),fill=tuple(max(0,min(255,int(c+v))) for c in base))
 # Weathering and incised cracks: every sample and path is seed-specific.
 for _ in range(1100):
  x=rng.randrange(0,1024);y=rng.randrange(0,1024);length=rng.randrange(2,25);bright=rng.randrange(-22,23);col=tuple(max(0,min(255,c+bright)) for c in base);d.line((x,y,min(1023,x+length),y+rng.randrange(-2,3)),fill=col,width=rng.randrange(1,3))
 for _ in range(18):
  x=rng.randrange(60,964);y=rng.randrange(60,964);pts=[(x,y)]
  for _ in range(rng.randrange(3,7)):x+=rng.randrange(-28,29);y+=rng.randrange(12,37);pts.append((x,y))
  d.line(pts,fill=tuple(max(0,c-42) for c in base),width=3);d.line([(x+3,y) for x,y in pts],fill=tuple(min(255,c+23) for c in base),width=1)
 dark=tuple(max(0,c-57) for c in base);light=tuple(min(255,c+38) for c in accent)
 d.rectangle((25,25,998,998),outline=dark,width=13);d.rectangle((44,44,979,979),outline=light,width=4)
 for x,y in ((56,56),(968,56),(56,968),(968,968)):
  d.ellipse((x-15,y-15,x+15,y+15),fill=dark,outline=light,width=3)
 # Unique silhouette per realm: spiral, fern, step pyramid, frost star,
 # lightning, crescent, wings, astrolabe respectively.
 c=(512,512)
 if idx==0:
  pts=[]
  for k in range(350):
   a=k*.045;r=12+k*.9;pts.append((512+math.cos(a)*r,512+math.sin(a)*r))
  d.line(pts,fill=dark,width=28,joint='curve');d.line(pts,fill=accent,width=13,joint='curve')
 elif idx==1:
  d.line((512,250,512,770),fill=dark,width=30);d.line((512,250,512,770),fill=accent,width=13)
  for j in range(6):
   y=310+j*70;reach=215-j*22
   for sign in (-1,1):d.arc((512-(reach if sign<0 else 0),y-65,512+(reach if sign>0 else 0),y+55),180 if sign<0 else 270,300 if sign<0 else 360,fill=accent,width=17)
 elif idx==2:
  for j in range(4):
   r=320-j*65;d.polygon([(512,170+j*64),(512-r,790-j*30),(512+r,790-j*30)],outline=accent,width=14)
 elif idx==3:
  for j in range(8):
   a=j*math.tau/8;x=512+300*math.cos(a);y=512+300*math.sin(a);d.line((512,512,x,y),fill=accent,width=22);px=512+210*math.cos(a);py=512+210*math.sin(a);d.line((px-35*math.sin(a),py+35*math.cos(a),x,y,px+35*math.sin(a),py-35*math.cos(a)),fill=light,width=9)
 elif idx==4:
  pts=[(550,170),(335,510),(480,510),(390,850),(700,440),(548,440),(695,170)];d.polygon(pts,fill=dark,outline=accent,width=15);d.line(pts[:4],fill=light,width=5)
 elif idx==5:
  d.ellipse((240,240,785,785),fill=accent,outline=dark,width=12);d.ellipse((347,203,817,680),fill=base,outline=dark,width=9)
  for x,y in ((260,280),(735,680),(748,300)):d.polygon([(x,y-32),(x+8,y-8),(x+32,y),(x+8,y+8),(x,y+32),(x-8,y+8),(x-32,y),(x-8,y-8)],fill=light)
 elif idx==6:
  for sign in (-1,1):
   for j in range(4):
    x=512+sign*(100+j*65);d.arc((min(512,x)-100,240+j*65,max(512,x)+100,700+j*30),210 if sign<0 else 300,320 if sign<0 else 410,fill=accent,width=18)
  d.ellipse((475,470,549,544),fill=light,outline=dark,width=8)
 else:
  for r in (330,255,182):d.ellipse((512-r,512-r,512+r,512+r),outline=accent,width=17)
  for a in [j*math.tau/12 for j in range(12)]:d.line((512+math.cos(a)*205,512+math.sin(a)*205,512+math.cos(a)*315,512+math.sin(a)*315),fill=light,width=9)
  d.polygon([(512,250),(553,512),(512,685),(471,512)],fill=accent,outline=dark,width=8)
 b=io.BytesIO();im.convert('RGBA').save(b,format='PNG',optimize=True);return b.getvalue()

def build(name):
 data=render(name);src=Image.open(io.BytesIO(data));rgba=np.asarray(src,dtype=np.uint8);rgb=rgba[:,:,:3].astype(np.float32);h=gaussian_filter(rgb[:,:,0]*.2126+rgb[:,:,1]*.7152+rgb[:,:,2]*.0722,1.2);gy,gx=np.gradient(h)
 n=np.empty_like(rgba);n[:,:,0]=np.clip(128-gx*1.3,0,255);n[:,:,1]=np.clip(128+gy*1.3,0,255);n[:,:,2]=254;n[:,:,3]=255
 m=np.empty_like(rgba);m[:,:,0]=0;m[:,:,1]=0;m[:,:,2]=np.clip(215+(h-128)*.1,160,240);m[:,:,3]=255
 def png(a):
  f=io.BytesIO();Image.fromarray(a,'RGBA').save(f,format='PNG',optimize=True);return f.getvalue()
 key='hakkai_ruin_'+name;d=RP/'textures/blocks';ts={'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}}
 return {d/(key+'.png'):data,d/(key+'_normal.png'):png(n),d/(key+'_mer.png'):png(m),d/(key+'.texture_set.json'):(json.dumps(ts,indent=2)+'\n').encode()}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--write',action='store_true');parser.add_argument('--check',action='store_true');args=parser.parse_args()
 if args.write==args.check:parser.error('choose --write or --check')
 ap=RP/'textures/terrain_texture.json';atlas=json.loads(ap.read_text(encoding='utf8'))
 for name in NAMES:
  key='hakkai_ruin_'+name;entry={'textures':'textures/blocks/'+key};path=BP/f'blocks/ruin_{name}.json';obj=json.loads(path.read_text(encoding='utf8'));mat=obj['minecraft:block']['components']['minecraft:material_instances']['*']
  if args.write:atlas['texture_data'][key]=entry;mat['texture']=key;path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
  elif atlas['texture_data'].get(key)!=entry or mat.get('texture')!=key:raise SystemExit(f'atlas/block binding differs: {name}')
  for p,data in build(name).items():
   if args.write:p.write_bytes(data)
   elif not p.exists() or p.read_bytes()!=data:raise SystemExit(f'art differs: {p}')
 if args.write:ap.write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print('8 independent ruin surfaces', 'written' if args.write else 'verified')
if __name__=='__main__':main()
