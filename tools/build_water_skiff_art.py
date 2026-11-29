#!/usr/bin/env python3
"""Distinct water skiff: independent 2048px procedural entity art and geometry.

This is a craftable, time-limited one-seat prototype; render and riding in
Bedrock are untested. Do not overwrite the unrelated port ferry art.
"""
import argparse,json
from PIL import ImageDraw
import build_forest_wild_art as base
import build_guardian_appearances as atlas
from build_forest_wild_art import c,bone,bake,PALETTE,surface,tint
PALETTE.update({'skiff_oak':(115,71,40),'skiff_dark':(66,41,30),'skiff_deck':(166,123,73),
 'skiff_blue':(35,91,108),'skiff_canvas':(216,205,166),'skiff_metal':(183,144,74),
 'skiff_rope':(154,129,86),'skiff_glass':(82,168,174)})

def design():
 hull=[c([-7,0,-14],[14,2,28],'skiff_dark'),c([-6,2,-13],[12,1,26],'skiff_deck'),
       c([-6,1,-16],[12,2,2],'skiff_oak'),c([-6,1,14],[12,2,2],'skiff_oak'),
       c([-4,1,-17],[8,2,1],'skiff_dark'),c([-4,1,16],[8,2,1],'skiff_dark')]
 for x in (-8,7):
  hull.extend([c([x,2,-14],[1,3,28],'skiff_oak'),c([x-.25,4.9,-13],[1.5,.7,26],'skiff_metal'),c([x-.15,2.5,-10],[1.3,1,20],'skiff_blue')])
 for z in (-14,13):hull.extend([c([-7,2,z],[14,3,1],'skiff_oak'),c([-7,4.7,z-.2],[14,.6,1.4],'skiff_metal')])
 b=[bone('hull',[0,0,0],hull),
    bone('seat',[0,3,3],[c([-5,3,3],[10,1.2,3],'skiff_deck'),c([-4.6,4.2,4],[1,2,1],'skiff_dark'),c([3.6,4.2,4],[1,2,1],'skiff_dark')],'hull'),
    bone('mast',[0,2,-7],[c([-.7,2,-7.5],[1.4,21,1.4],'skiff_dark'),c([-1,21.8,-7.8],[2,1,2],'skiff_metal'),c([-.8,22.8,-7.6],[1.6,1.5,1.6],'skiff_blue')],'hull'),
    bone('sail',[0,16,-7],[c([-6,12,-7.3],[12,9,.5],'skiff_canvas'),c([-6.5,20.7,-7.5],[13,.8,.8],'skiff_dark'),c([-6.5,11.7,-7.5],[13,.8,.8],'skiff_dark'),c([-.5,12,-7.8],[1,9,.3],'skiff_blue')],'mast'),
    bone('bow',[0,5,-14],[c([-3,4,-16],[6,1.2,2],'skiff_deck'),c([-1.3,5,-17],[2.6,2.5,1.2],'skiff_blue'),c([-.6,7.3,-16.8],[1.2,1,1],'skiff_metal')],'hull'),
    bone('stern',[0,5,14],[c([-4,4,12],[8,1,3],'skiff_deck'),c([-1,5,13],[2,3,1],'skiff_dark'),c([-3,7,13],[6,.8,.8],'skiff_metal'),c([-.6,6.3,12.7],[1.2,1.6,.4],'skiff_glass')],'hull')]
 for i,x in enumerate((-6,6)):
  b.append(bone('rope_'+str(i),[x,6,-6],[c([x-.3,5,-6.4],[.6,13,.6],'skiff_rope')],'hull'))
 return b

def paint(mat,w,h,seed,face,part,ci):
 im=surface(mat,w,h,seed,face,part,ci);d=ImageDraw.Draw(im);base=PALETTE[mat]
 if mat in ('skiff_oak','skiff_dark','skiff_deck'):
  for i in range(1,5):
   y=h*i/5;d.line((0,y,w-1,y),fill=(*tint(base,-20),255),width=max(1,h//100))
  if mat=='skiff_oak':
   for x in (.15,.85):
    r=max(1,min(w,h)//32);d.ellipse((w*x-r,h*.5-r,w*x+r,h*.5+r),fill=(216,180,110,255))
 if mat=='skiff_canvas':
  for i in range(1,7):d.line((w*i/7,0,w*i/7,h),fill=(192,180,142,255),width=max(1,w//150))
  if face in ('north','south') and part=='sail' and ci==0:
   d.polygon([(w*.5,h*.18),(w*.68,h*.63),(w*.28,h*.63)],outline=(52,113,125,255),width=max(1,w//60))
   d.line((w*.23,h*.72,w*.77,h*.72),fill=(52,113,125,255),width=max(1,w//60))
 return im

def build():
 base.SIZE=2048;atlas.SIZE=2048
 out=bake('water_skiff','',design(),paint,lambda m:(120,0,155,255) if m=='skiff_metal' else (0,0,185,255))
 path=next(p for p in out if str(p).endswith('.geo.json'));obj=json.loads(out[path]);obj['minecraft:geometry'][0]['description'].update(visible_bounds_width=4,visible_bounds_height=4,visible_bounds_offset=[0,1,0]);out[path]=(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode();return out

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 for path,data in build().items():
  if a.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit('Skiff art differs: '+str(path))
 print('Dedicated skiff geometry and 2048px textures:', 'written' if a.write else 'verified')
if __name__=='__main__':main()
