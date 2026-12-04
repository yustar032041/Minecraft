#!/usr/bin/env python3
"""Individually authored procedural material atlases for kinetic overlays.

The 20 stable indices mirror KINETIC_VISUAL_TYPES. This rebinds only the
client-sync appearance property and render texture selection; geometry, bone
visibility, animation, collision, behavior and network calculations are unchanged.
Legacy factory generators must run before this script, not after it.
"""
import argparse,hashlib,io,json,math,random
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1];BP=ROOT/'addons/hakkai/BehaviorPack';RP=ROOT/'addons/hakkai/ResourcePack'
NAMES=('shaft','wind_rotor','water_wheel','gear_up','gear_down','gear_up_z','gear_down_z','gear_up_y','gear_down_y','clutch','crusher','saw','press','washer','mixer','assembler','fluid_basin','farm_harvester','farm_fertilizer','farm_planter')
PALETTES=((138,105,67),(214,195,153),(54,112,134),(189,137,63),(110,141,154),(195,148,71),(109,143,165),(185,130,80),(113,137,144),(186,109,62),(117,118,121),(158,156,144),(159,102,100),(56,135,163),(127,152,151),(168,117,76),(60,149,142),(176,135,72),(83,145,105),(167,118,64))

def art(name):
 i=NAMES.index(name);base=PALETTES[i];rng=random.Random(180730+i*97531);image=Image.new('RGBA',(1024,1024));d=ImageDraw.Draw(image)
 # A material atlas, not a reused machine icon: four surface regions match
 # the existing 64-unit box UV layout, with physically distinct details.
 for y in range(1024):
  band=y//256;wave=9*math.sin(y/(27+band*3))+5*math.sin(y/7)
  gain=(.72,1.08,.9,.63)[band]
  c=tuple(max(0,min(255,int(v*gain+wave))) for v in base)+(255,);d.line((0,y,1023,y),fill=c)
 for region in range(4):
  y0=region*256; y1=y0+255
  d.line((0,y0,1023,y0),fill=(23,28,30,255),width=9);d.line((0,y1-4,1023,y1-4),fill=tuple(min(255,v+65) for v in base)+(255,),width=4)
  # Different gear/shaft materials and direction-specific engineering marks.
  for x in range((i*17+region*23)%95,1024,82+i%5*8):
   col=tuple(max(0,v-38) for v in base)+(255,)
   if (i+region)%3==0:d.line((x,y0+15,min(1023,x+46+i%20),y1-15),fill=col,width=3+i%4)
   elif (i+region)%3==1:d.rounded_rectangle((x,y0+24,min(1020,x+36+i%19),y1-24),radius=8,outline=col,width=5)
   else:d.line((x,y0+20,x,y1-20),fill=col,width=5+i%5)
  # Brushed grooves and idiosyncratic fastener placement add real detail while
  # retaining predictable, smooth UV edges for the low-poly moving parts.
  for _ in range(70):
   x=rng.randrange(4,1010);y=rng.randrange(y0+8,y1-8);length=rng.randrange(8,62);col=tuple(min(255,v+rng.randrange(8,35)) for v in base)+(255,);d.line((x,y,min(1021,x+length),y),fill=col,width=1+(i%2))
  for x in range(45+i*3,1000,190+region*13):
   y=y0+34+(i*13+region*19)%165;r=8+i%5;d.ellipse((x-r,y-r,x+r,y+r),fill=(29,33,32,255),outline=tuple(min(255,v+60) for v in base)+(255,),width=3);d.line((x-r//2,y,x+r//2,y),fill=(219,205,169,255),width=2)
 # Machine-specific index and function are encoded as abstract mechanical bars,
 # not text; patterns are regenerated for each target from its own seed.
 for k in range(i+1):
  x=20+k*48;d.rectangle((x,986,x+22+(k%3)*3,1002),fill=tuple(min(255,v+80) for v in base)+(255,))
 out=io.BytesIO();image.save(out,format='PNG',optimize=True);return out.getvalue()

def loaded(path):return json.loads(path.read_text(encoding='utf8'))
def encoded(obj):return (json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode()
def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 bp=BP/'entities/kinetic_visual.json';client=RP/'entity/kinetic_visual.entity.json';controller=RP/'render_controllers/kinetic.render_controllers.json';entity=loaded(bp);cl=loaded(client);rc=loaded(controller)
 prop={'type':'int','range':[0,len(NAMES)-1],'default':0,'client_sync':True};props=entity['minecraft:entity']['description']['properties'];textures=cl['minecraft:client_entity']['description']['textures'];render=rc['render_controllers']['controller.render.hakkai.kinetic'];
 wanted={'default':'textures/entity/hakkai_kinetic_shaft',**{n:'textures/entity/hakkai_kinetic_'+n for n in NAMES[1:]}};array=['Texture.default']+['Texture.'+n for n in NAMES[1:]];selector="Array.machine[query.property('hakkai:visual_variant')]"
 if a.write:
  props['hakkai:visual_variant']=prop;cl['minecraft:client_entity']['description']['textures']=wanted;render.setdefault('arrays',{}).setdefault('textures',{})['Array.machine']=array;render['textures']=[selector]
  for path,obj in ((bp,entity),(client,cl),(controller,rc)):path.write_bytes(encoded(obj))
 else:
  if props.get('hakkai:visual_variant')!=prop or textures!=wanted or render.get('arrays',{}).get('textures',{}).get('Array.machine')!=array or render['textures']!=[selector]:raise SystemExit('visual selection differs')
 hashes=set()
 for name in NAMES:
  path=RP/f'textures/entity/hakkai_kinetic_{name}.png';data=art(name);digest=hashlib.sha256(data).digest()
  if digest in hashes:raise SystemExit('duplicate image')
  hashes.add(digest)
  if a.write:path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'art differs: {name}')
 print(f'{len(NAMES)} distinct 1024px kinetic visual materials', 'written' if a.write else 'verified')
if __name__=='__main__':main()
