#!/usr/bin/env python3
"""Original directional gearbox/clutch housings, independent for every block.

The existing kinetic visual overlay is deliberately unchanged. The block's
motion, gear ratio, clutch state and recipes are not modified.
"""
import argparse,io,json,math,random
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1];BP=ROOT/'Hakkai_v7.1.0/BehaviorPack';RP=ROOT/'Hakkai_v7.1.0/ResourcePack';NAMES=('gear_up','gear_down','gear_up_y','gear_down_y','gear_up_z','gear_down_z','clutch','clutch_engaged')

def art(name):
 i=NAMES.index(name);up=name.startswith('gear_up');axis='y' if name.endswith('_y') else 'z' if name.endswith('_z') else 'x';clutch=name.startswith('clutch');active=name=='clutch_engaged'
 rng=random.Random(6821+i*1709);im=Image.new('RGB',(1024,1024));d=ImageDraw.Draw(im)
 for y in range(1024):
  shade=int(10*math.sin(y/83)+5*math.sin(y/21));d.line((0,y,1023,y),fill=(54+shade,48+shade,42+shade))
 for _ in range(500):
  x=rng.randrange(45,980);y=rng.randrange(45,980);l=rng.randrange(5,36);d.line((x,y,min(x+l,984),y),fill=(70,63,54),width=1)
 # Machined backing, unequal corner rivets and inset reveal.
 d.rounded_rectangle((22,22,1002,1002),radius=56,outline='#171b1d',width=20);d.rounded_rectangle((50,50,974,974),radius=40,outline='#a77d46' if up else '#788c95' if not clutch else '#b6783d',width=18)
 d.rounded_rectangle((79,79,945,945),radius=32,outline='#d0b27a' if up else '#b3bcc0',width=4)
 for x,y in [(67,67),(957,67),(67,957),(957,957),(512,58),(512,966)]:
  r=19 if x!=512 else 13;d.ellipse((x-r,y-r,x+r,y+r),fill='#272b2c',outline='#d8b47a',width=4);d.line((x-r//2,y,x+r//2,y),fill='#d8b47a',width=3)
 def gear(cx,cy,r,teeth,color):
  pts=[]
  for k in range(teeth*4):
   theta=(k/(teeth*4))*math.tau;rr=r*(1 if k%4 in (1,2) else .82);pts.append((cx+math.cos(theta)*rr,cy+math.sin(theta)*rr))
  d.polygon(pts,fill='#282929',outline='#101719',width=10);d.polygon([(cx+(x-cx)*.92,cy+(y-cy)*.92) for x,y in pts],fill=color,outline='#d3be8c',width=4)
  for frac,col in [(.65,'#3c3931'),(.54,'#b49861'),(.32,'#3b3d3b'),(.18,'#aeb5ae')]:
   rr=r*frac;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),fill=col,outline='#22282a',width=4)
  for j in range(8):
   a=j*math.tau/8;xx=cx+math.cos(a)*r*.44;yy=cy+math.sin(a)*r*.44;d.ellipse((xx-9,yy-9,xx+9,yy+9),fill='#212a2b',outline='#dbc999',width=2)
 if clutch:
  gear(385,500,185,12,'#b28c53');gear(639,500,160,11,'#93633c');d.rounded_rectangle((365,458,650,542),radius=28,fill='#90cbb5' if active else '#3a4140',outline='#ead3a4',width=9)
  # Split teeth visually show disconnected state, straight bridge engaged.
  if not active:d.rectangle((490,448,540,552),fill='#262b2a');d.line((490,438,540,562),fill='#d3945d',width=11)
  d.rounded_rectangle((315,760,709,831),radius=18,fill='#568f78' if active else '#8a473b',outline='#d1b47a',width=5)
 else:
  shift={'x':0,'y':38,'z':-38}[axis];gear(370+shift,438,213 if up else 165,13 if up else 10,'#ba8c4c' if up else '#768f99');gear(655-shift,575,142 if up else 210,10 if up else 14,'#879ca4' if up else '#b18553')
  # Axis symbol is explicitly distinct: horizontal, vertical or diagonal rail.
  lines={'x':((256,785),(770,785)),'y':((512,710),(512,903)),'z':((340,900),(684,710))};a,b=lines[axis]
  d.line((*a,*b),fill='#151d20',width=53);d.line((*a,*b),fill='#f2d58f' if up else '#a9dce5',width=28)
  # Small paired chevrons encode increasing/decreasing without text.
  for j in range(2 if up else 3):
   x=380+j*100; y=870;tip=y-30 if up else y+30;d.polygon([(x-24,y),(x+24,y),(x,tip)],fill='#f3db9a' if up else '#a7d5dd')
 out=io.BytesIO();im.save(out,format='PNG',optimize=True);return out.getvalue()

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');args=p.parse_args()
 if args.write==args.check:p.error('choose --write or --check')
 ap=RP/'textures/terrain_texture.json';atlas=json.loads(ap.read_text(encoding='utf8'))
 for name in NAMES:
  key='hakkai_'+name;path=RP/f'textures/blocks/{key}.png';data=art(name);entry={'textures':f'textures/blocks/{key}'}
  if args.write:path.write_bytes(data);atlas['texture_data'][key]=entry
  elif not path.exists() or path.read_bytes()!=data or atlas['texture_data'].get(key)!=entry:raise SystemExit(f'art or atlas differs: {name}')
 for name in NAMES[:-1]:
  path=BP/f'blocks/{name}.json';obj=json.loads(path.read_text(encoding='utf8'));b=obj['minecraft:block'];mat=b['components']['minecraft:material_instances']['*'];expected='hakkai_'+name
  if args.write:mat['texture']=expected
  elif mat['texture']!=expected:raise SystemExit(f'block binding differs: {name}')
  if name=='clutch':
   mat=b['permutations'][0]['components']['minecraft:material_instances']['*']
   if args.write:mat['texture']='hakkai_clutch_engaged'
   elif mat['texture']!='hakkai_clutch_engaged':raise SystemExit('clutch engaged binding differs')
  if args.write:path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 if args.write:ap.write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print('Distinct 1024px gearbox and clutch housings', 'written' if args.write else 'verified')
if __name__=='__main__':main()
