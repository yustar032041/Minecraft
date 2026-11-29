#!/usr/bin/env python3
"""Two independently drawn 1024px arena block surfaces. No block behavior changes."""
import argparse,io,json,math,random
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]/'Hakkai_v7.1.0';BP=ROOT/'BehaviorPack';RP=ROOT/'ResourcePack';NAMES=('warden_arena_stone','warden_arena_light')

def art(name):
 i=NAMES.index(name);rng=random.Random(29422+i*117);base=(54,63,86) if i==0 else (154,186,191);line=(147,134,153) if i==0 else (225,241,230);im=Image.new('RGB',(1024,1024));d=ImageDraw.Draw(im)
 for y in range(1024):
  v=8*math.sin(y/74)+3*math.cos(y/13);d.line((0,y,1023,y),fill=tuple(max(0,min(255,int(c+v))) for c in base))
 for _ in range(600):
  x=rng.randrange(1024);y=rng.randrange(1024);n=rng.randrange(3,24);d.line((x,y,min(x+n,1023),y),fill=tuple(min(255,c+15) for c in base),width=1)
 if i==0:
  d.rectangle((22,22,1000,1000),outline='#212838',width=15);d.rectangle((55,55,969,969),outline=line,width=7)
  for r in (340,282,206):d.ellipse((512-r,512-r,512+r,512+r),outline=line,width=12)
  for j in range(16):
   a=j*math.tau/16;x=512+310*math.cos(a);y=512+310*math.sin(a);d.polygon([(x-12,y),(x,y-24),(x+12,y),(x,y+24)],fill='#dec999')
  d.polygon([(512,265),(550,512),(512,759),(474,512)],fill='#dbb980',outline='#272e40',width=8)
 else:
  d.rectangle((19,19,1003,1003),outline='#9cb7bd',width=14);d.rectangle((43,43,979,979),outline='#f1e9ce',width=8)
  for j in range(16):
   a=j*math.tau/16;r=330 if j%2==0 else 230;d.polygon([(512+math.cos(a-.06)*80,512+math.sin(a-.06)*80),(512+math.cos(a)*r,512+math.sin(a)*r),(512+math.cos(a+.06)*80,512+math.sin(a+.06)*80)],fill=(225,241,230),outline='#b5cbd0',width=3)
  for r in (125,80):d.ellipse((512-r,512-r,512+r,512+r),outline='#f7eed4',width=12)
  d.polygon([(512,454),(570,512),(512,570),(454,512)],fill='#fef8da',outline='#acc7ca',width=5)
 out=io.BytesIO();im.save(out,format='PNG',optimize=True);return out.getvalue()

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 ap=RP/'textures/terrain_texture.json';atlas=json.loads(ap.read_text(encoding='utf8'))
 for name in NAMES:
  key='hakkai_'+name;entry={'textures':'textures/blocks/'+key};block=BP/f'blocks/{name}.json';obj=json.loads(block.read_text(encoding='utf8'));mat=obj['minecraft:block']['components']['minecraft:material_instances']['*'];image=RP/f'textures/blocks/{key}.png';data=art(name)
  if a.write:atlas['texture_data'][key]=entry;mat['texture']=key;block.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8');image.write_bytes(data)
  elif atlas['texture_data'].get(key)!=entry or mat.get('texture')!=key or not image.exists() or image.read_bytes()!=data:raise SystemExit(f'out of date: {name}')
 if a.write:ap.write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print('Two unique arena surfaces', 'written' if a.write else 'verified')
if __name__=='__main__':main()
