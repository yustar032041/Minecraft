#!/usr/bin/env python3
"""Create separate held-boss and player-blade materials; no shared pixel sources.

Eight independently drawn materials per representation. Existing sword entity
art, held geometry, behavior, boss mechanics and item icons are not touched.
"""
import argparse,io,json,math,random
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]/'addons/hakkai';RP=ROOT/'ResourcePack'
PALETTES=[((27,75,77),(94,190,162),(213,248,225)),((51,42,79),(121,111,167),(218,204,239)),((95,56,35),(192,137,70),(248,218,157)),((41,76,102),(104,176,209),(222,248,250)),((62,54,98),(133,127,192),(253,228,157)),((46,29,70),(119,74,142),(216,170,225)),((59,99,125),(150,204,218),(235,250,244)),((74,54,62),(180,136,84),(251,226,170))]

def art(i,style):
 dark,mid,light=PALETTES[i];rng=random.Random(16323+i*971+(50000 if style=='player' else 0));w,h=(1024,256) if style=='player' else (1024,1024);im=Image.new('RGBA',(w,h));d=ImageDraw.Draw(im)
 # Four individually designed material panels for attachable UV; held model's
 # 512x512 UV uses the top-left quadrant, so that area gets its own swordwork.
 size=256;rects=[(n*size,0) for n in range(4)] if style=='player' else [(x*size,y*size) for y in range(4) for x in range(4)]
 for tile,(x0,y0) in enumerate(rects):
  material=(mid,dark,light,mid)[tile%4]
  for y in range(size):
   v=8*math.sin(y/(23+tile%4))+4*math.cos(y/8);d.line((x0,y0+y,x0+size-1,y0+y),fill=tuple(max(0,min(255,int(c+v))) for c in material)+(255,))
  d.rectangle((x0+7,y0+7,x0+248,y0+248),outline=(*dark,255),width=7);d.rectangle((x0+16,y0+16,x0+239,y0+239),outline=(*light,255),width=2)
  for _ in range(44):
   x=x0+rng.randrange(22,234);y=y0+rng.randrange(22,234);ln=rng.randrange(3,24);d.line((x,y,min(x0+235,x+ln),y),fill=(*light,255),width=1)
  if style=='held':
   # The boss's held blade is marked by a unique runic spine and medallions.
   d.polygon([(x0+127,y0+26),(x0+145,y0+127),(x0+127,y0+229),(x0+109,y0+127)],fill=(*dark,255),outline=(*light,255),width=4)
   for j in range(i+2):
    y=y0+35+j*24;d.line((x0+75,y,x0+100,y+8),fill=(*light,255),width=3);d.line((x0+154,y+8,x0+179,y),fill=(*light,255),width=3)
  else:
   # Separate player-material forging, with an off-centre channel and stepped inlay.
   d.line((x0+44,y0+28,x0+44,y0+227),fill=(*light,255),width=5);d.line((x0+213,y0+28,x0+213,y0+227),fill=(*dark,255),width=6)
   for j in range(i+2):
    yy=y0+35+j*24;d.polygon([(x0+73,yy),(x0+160,yy+7),(x0+152,yy+13),(x0+73,yy+6)],fill=(*light,255))
   d.ellipse((x0+114,y0+110,x0+145,y0+141),fill=(*dark,255),outline=(*light,255),width=3)
 out=io.BytesIO();im.save(out,format='PNG',optimize=True);return out.getvalue()

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--write',action='store_true');parser.add_argument('--check',action='store_true');args=parser.parse_args()
 if args.write==args.check:parser.error('choose --write or --check')
 cp=RP/'entity/time_warden.entity.json';client=json.loads(cp.read_text(encoding='utf8'));textures=client['minecraft:client_entity']['description']['textures']
 for i in range(8):
  path=RP/f'attachables/warden_blade_{i}.json';obj=json.loads(path.read_text(encoding='utf8'));a=obj['minecraft:attachable']['description'];boss=f'textures/entity/hakkai_warden_held_blade_{i}';player=f'textures/entity/hakkai_player_warden_blade_{i}'
  if args.write:textures[f'blade{i}']=boss;a['textures']['default']=player;path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
  elif textures[f'blade{i}']!=boss or a['textures']['default']!=player:raise SystemExit(f'blade {i}: binding differs')
  for style,key in (('held',boss),('player',player)):
   out=RP/(key+'.png');data=art(i,style)
   if args.write:out.write_bytes(data)
   elif not out.exists() or out.read_bytes()!=data:raise SystemExit(f'art differs: {out}')
 if args.write:cp.write_text(json.dumps(client,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 print('16 distinct held/player blade materials', 'written' if args.write else 'verified')
if __name__=='__main__':main()
