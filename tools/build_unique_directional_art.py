#!/usr/bin/env python3
"""Original directional drive and pump textures; no simulation or model changes.

The six gantry block surfaces and six 3-D pump material atlases are created
independently. Existing pump UVs and geometry remain unchanged.
"""
import argparse,io,json,math,random
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1];PACK=ROOT/'addons/hakkai';BP=PACK/'BehaviorPack';RP=PACK/'ResourcePack';SUFFIXES=('','_west','_north','_south','_up','_down')
TONES=((62,133,149),(116,104,143),(89,143,129),(159,111,80),(100,151,170),(151,109,121))

def color(name):
 is_pump=name.startswith('fluid_pump');prefix='fluid_pump' if is_pump else 'gantry';suffix=name[len(prefix):];idx=SUFFIXES.index(suffix);base=TONES[idx];rng=random.Random(8163+idx*7141+(21001 if is_pump else 0));im=Image.new('RGB',(1024,1024));d=ImageDraw.Draw(im)
 # Pumps use four separate 64x64 material quadrants from the original model;
 # gantry panels fill the whole block. Each direction is drawn from scratch.
 regions=[(0,0,512,512),(512,0,1024,512),(0,512,512,1024),(512,512,1024,1024)] if is_pump else [(0,0,1024,1024)]
 for ri,(x0,y0,x1,y1) in enumerate(regions):
  w=x1-x0;h=y1-y0;gain=(.77,1,.57,1.09)[ri] if is_pump else .85
  for y in range(y0,y1):
   v=9*math.sin((y-y0)/(38+ri*4))+4*math.cos(y/11);c=tuple(max(0,min(255,int(q*gain+v))) for q in base);d.line((x0,y,x1-1,y),fill=c)
  border=max(10,w//45);d.rectangle((x0+border,y0+border,x1-border-1,y1-border-1),outline='#17292e',width=border);d.rectangle((x0+2*border,y0+2*border,x1-2*border-1,y1-2*border-1),outline='#d0ab6c',width=max(4,border//3))
  for _ in range(90):
   x=rng.randrange(x0+2*border,x1-2*border);y=rng.randrange(y0+2*border,y1-2*border);length=rng.randrange(6,max(10,w//20));d.line((x,y,min(x1-2*border,x+length),y),fill=tuple(min(255,q+25) for q in base),width=1)
  for x,y in [(x0+border*3,y0+border*3),(x1-border*3,y0+border*3),(x0+border*3,y1-border*3),(x1-border*3,y1-border*3)]:
   r=max(9,w//45);d.ellipse((x-r,y-r,x+r,y+r),fill='#282b29',outline='#d4bf88',width=max(3,w//180));d.line((x-r//2,y,x+r//2,y),fill='#ecd9a5',width=3)
  cx=x0+w//2;cy=y0+h//2;r=w*(.26 if is_pump else .31)
  d.ellipse((cx-r,cy-r,cx+r,cy+r),fill='#26383b',outline='#d0a46a',width=max(8,w//50));r*=.82
  d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=tuple(min(255,int(q*1.17)) for q in base),outline='#203136',width=max(5,w//90))
  # Distinct directional inlay and number of engraved spokes, not a rotated copy.
  for j in range(5+idx):
   a=j*math.tau/(5+idx)+ri*.15;xa=cx+math.cos(a)*r*.60;ya=cy+math.sin(a)*r*.60;xb=cx+math.cos(a)*r*.91;yb=cy+math.sin(a)*r*.91;d.line((xa,ya,xb,yb),fill='#e1c68e',width=max(5,w//80))
  d.ellipse((cx-r*.32,cy-r*.32,cx+r*.32,cy+r*.32),fill='#243c40',outline='#b8ddd6',width=max(5,w//80))
  for j in range(idx+1):
   x=x0+border*4+j*(w-border*8)//7;y=y1-border*4;d.rectangle((x,y,x+max(4,w//65),y+max(5,w//45)),fill='#dcd2a0')
 out=io.BytesIO();im.save(out,format='PNG',optimize=True);return out.getvalue()

def pump_maps(name):
 src=Image.open(io.BytesIO(color(name))).convert('RGBA');rgba=np.asarray(src,dtype=np.uint8);rgb=rgba[:,:,:3].astype(np.float32);h=gaussian_filter(rgb[:,:,0]*.2126+rgb[:,:,1]*.7152+rgb[:,:,2]*.0722,1.2);gy,gx=np.gradient(h)
 n=np.empty_like(rgba);n[:,:,0]=np.clip(128-gx*1.6,0,255);n[:,:,1]=np.clip(128+gy*1.6,0,255);n[:,:,2]=254;n[:,:,3]=255
 mer=np.empty_like(rgba);mer[:,:,0]=80;mer[:,:,1]=0;mer[:,:,2]=np.clip(190+(h-128)*.12,150,235);mer[:,:,3]=255
 def png(a):
  b=io.BytesIO();Image.fromarray(a,'RGBA').save(b,format='PNG',optimize=True);return b.getvalue()
 key='hakkai_'+name+'_3d';d=RP/'textures/blocks';ts={'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}}
 return {d/(key+'.png'):color(name),d/(key+'_normal.png'):png(n),d/(key+'_mer.png'):png(mer),d/(key+'.texture_set.json'):(json.dumps(ts,indent=2)+'\n').encode()}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--write',action='store_true');parser.add_argument('--check',action='store_true');args=parser.parse_args()
 if args.write==args.check:parser.error('choose --write or --check')
 ap=RP/'textures/terrain_texture.json';atlas=json.loads(ap.read_text(encoding='utf8'))
 for suffix in SUFFIXES:
  for prefix in ('gantry','fluid_pump'):
   name=prefix+suffix;key='hakkai_'+name+('_3d' if prefix=='fluid_pump' else '');entry={'textures':'textures/blocks/'+key};blockpath=BP/f'blocks/{name}.json';obj=json.loads(blockpath.read_text(encoding='utf8'));material=obj['minecraft:block']['components']['minecraft:material_instances']['*']
   outputs=pump_maps(name) if prefix=='fluid_pump' else {RP/f'textures/blocks/{key}.png':color(name)}
   if args.write:atlas['texture_data'][key]=entry;material['texture']=key;blockpath.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
   elif atlas['texture_data'].get(key)!=entry or material['texture']!=key:raise SystemExit(f'block/atlas differs: {name}')
   for path,data in outputs.items():
    if args.write:path.write_bytes(data)
    elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'art differs: {path}')
 if args.write:ap.write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print('12 independent direction-specific 1024px surfaces', 'written' if args.write else 'verified')
if __name__=='__main__':main()
