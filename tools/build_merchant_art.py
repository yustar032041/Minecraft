#!/usr/bin/env python3
"""Authored travelling book merchant: 1024px procedural prototype, not final art.

No copied vanilla assets; --check verifies reproducible geometry and textures.
"""
import argparse
from PIL import ImageDraw
from build_forest_wild_art import c, bone, bake, PALETTE, surface, tint

PALETTE.update({'merchant_skin':(176,132,100),'merchant_hair':(48,37,36),
 'merchant_robe':(66,44,85),'merchant_dark':(36,29,55),'merchant_lining':(139,49,69),
 'merchant_gold':(199,158,70),'merchant_leather':(111,72,42),'merchant_book':(44,107,104),
 'merchant_paper':(225,202,153),'merchant_gem':(105,191,187),'merchant_boot':(53,42,45)})

def design():
 b=[bone('body',[0,18,0],[c([-3.6,8,-2.4],[7.2,11,4.8],'merchant_robe'),
     c([-4.1,6.8,-2.8],[8.2,2.1,5.6],'merchant_dark'),c([-3.7,12,-2.65],[7.4,1,5.3],'merchant_gold'),
     c([-1.2,7,-2.85],[2.4,5,.4],'merchant_lining')]),
    bone('head',[0,19,0],[c([-2.7,19,-2.4],[5.4,5,4.8],'merchant_skin'),
     c([-2.85,23.2,-2.5],[5.7,1.2,5],'merchant_hair'),c([-2.85,20.4,1.8],[5.7,3.6,.7],'merchant_hair')],'body'),
    bone('hat',[0,24,0],[c([-4.2,24,-3.6],[8.4,.8,7.2],'merchant_dark'),
     c([-3.4,24.8,-3],[6.8,1.3,6],'merchant_gold'),c([-3.1,26,-2.8],[6.2,1.4,5.6],'merchant_robe'),
     c([-.65,26.1,-3.15],[1.3,1.1,.4],'merchant_gem')],'head'),
    bone('pack',[0,17,2],[c([-3.2,10,2.3],[6.4,8.2,2.6],'merchant_leather'),
     c([-3.5,17,2.15],[7,1.5,3],'merchant_dark'),c([-2.6,11,4.8],[5.2,5.4,.5],'merchant_gold'),
     c([-2.1,11.5,5.25],[4.2,4.3,.5],'merchant_book'),c([-1.7,12,5.7],[3.4,3.4,.3],'merchant_paper')],'body'),
    bone('collar',[0,18,0],[c([-4,17.5,-2.9],[8,1.4,5.8],'merchant_lining'),
     c([-3.4,16.9,-3],[6.8,.45,.5],'merchant_gold')],'body')]
 for side,sgn in [('l',-1),('r',1)]:
  x=-6.2 if sgn<0 else 3.6
  b.append(bone('arm_'+side,[sgn*3.6,17,0],[c([x,10,-1.8],[2.6,7.2,3.6],'merchant_robe'),
   c([x-.12,10,-1.95],[2.84,1,3.9],'merchant_gold')],'body'))
  b.append(bone('hand_'+side,[sgn*4.8,10,0],[c([x+.3,8.6,-1.4],[2,1.5,2.8],'merchant_skin')],'arm_'+side))
 for i,x in enumerate((-1.8,1.8)):
  b.append(bone('leg_'+str(i),[x,8,0],[c([x-1.15,1,-1.4],[2.3,7,2.8],'merchant_dark'),
   c([x-1.3,0,-1.9],[2.6,1.5,3.8],'merchant_boot')],'body'))
 return b

def paint(mat,w,h,seed,face,part,ci):
 im=surface(mat,w,h,seed,face,'merchant',ci);d=ImageDraw.Draw(im);base=PALETTE[mat]
 if mat in ('merchant_robe','merchant_lining'):
  for k in range(1,6):
   x=w*k/6;d.line([(x,0),(x-w*.025,h*.5),(x,h)],fill=(*tint(base,-16),255),width=max(1,w//100))
 if mat in ('merchant_gold','merchant_leather'):
  for x in (.18,.5,.82):
   for y in (.2,.8):
    r=max(1,min(w,h)//35);d.ellipse((w*x-r,h*y-r,w*x+r,h*y+r),fill=(*tint(base,27),255))
 if part=='body' and ci==0 and face=='north':
  for y in (.18,.35,.55,.74):
   d.polygon([(w*.5,h*(y-.06)),(w*.56,h*y),(w*.5,h*(y+.06)),(w*.44,h*y)],outline=(210,171,82,255),width=max(1,w//120))
 if part=='head' and ci==0 and face=='north':
  for x in (.3,.7):
   d.rectangle((w*(x-.1),h*.34,w*(x+.1),h*.46),fill=(233,216,187,255));d.rectangle((w*(x-.035),h*.35,w*(x+.035),h*.46),fill=(39,43,45,255))
  d.line((w*.38,h*.74,w*.62,h*.74),fill=(111,69,60,255),width=max(1,w//60))
 if mat=='merchant_paper' and face=='south':
  for y in (.3,.45,.6,.75):d.line((w*.15,h*y,w*.8,h*y),fill=(107,80,67,255),width=max(1,w//100))
 return im

def build():return bake('kingdom_merchant','',design(),paint,lambda m:(125,0,155,255) if m=='merchant_gold' else (0,0,185,255))
def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose one of --write or --check')
 for path,data in build().items():
  if a.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit('Merchant asset stale: '+str(path))
 print('Merchant geometry and 1024px prototype maps '+('written' if a.write else 'verified'))
if __name__=='__main__':main()
