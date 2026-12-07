#!/usr/bin/env python3
"""v9.0.0 大建造物の主（hakkai:keeper_0..9）の見た目と定義をまとめて作る。

10体それぞれ骨組み（ボーン）と部品を手で組み、材質ごとに模様を描いた
テクスチャ、待機・歩き・溜め・一撃・接触・詠唱の動き、クライアント定義、
行動定義（BP）、ドロップ表を書き出す。--write で書き、--check で一致を確かめる。
ゲーム内の見え方・当たり判定の確認ではない（静的な生成物）。Pillow が要る。
"""
import argparse, json, math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from build_forest_wild_art import c, bone, bake

ROOT=Path(__file__).resolve().parents[1]
HK=ROOT/'addons/hakkai';RP=HK/'ResourcePack';BP=HK/'BehaviorPack'

# 材質：(基本色, 描き方)。描き方 metal/gold/cloth/stone/glow/fur/leather/bone/dark/wood
MATS={
 'k0_robe':((86,62,128),'cloth'),'k0_trim':((214,172,88),'gold'),'k0_skin':((186,170,196),'fur'),'k0_hat':((60,44,98),'cloth'),
 'k0_staff':((92,70,52),'wood'),'k0_orb':((176,128,255),'glow'),'k0_rune':((140,220,255),'glow'),
 'k1_steel':((112,118,128),'metal'),'k1_dark':((58,62,70),'metal'),'k1_red':((150,42,40),'cloth'),'k1_gold':((196,150,72),'gold'),
 'k1_shield':((96,102,112),'metal'),'k1_eye':((255,120,60),'glow'),
 'k2_robe':((232,228,214),'cloth'),'k2_gold':((222,184,96),'gold'),'k2_skin':((236,214,196),'fur'),'k2_halo':((255,236,150),'glow'),
 'k2_cyan':((90,190,200),'cloth'),'k2_fan':((120,210,220),'glow'),'k2_hair':((40,46,70),'fur'),
 'k3_bronze':((176,118,64),'metal'),'k3_skin':((176,122,92),'fur'),'k3_red':((168,46,38),'cloth'),'k3_blade':((210,214,220),'metal'),
 'k3_leather':((98,66,44),'leather'),'k3_plume':((210,60,48),'fur'),
 'k4_fur':((96,70,50),'fur'),'k4_dark':((54,40,34),'fur'),'k4_horn':((222,210,180),'bone'),'k4_axe':((120,124,130),'metal'),
 'k4_haft':((80,58,40),'wood'),'k4_eye':((255,70,50),'glow'),'k4_leather':((70,52,40),'leather'),
 'k5_stone':((128,126,120),'stone'),'k5_moss':((82,112,62),'fur'),'k5_core':((90,230,230),'glow'),'k5_dark':((86,84,82),'stone'),
 'k6_cloak':((34,30,46),'dark'),'k6_mask':((226,222,214),'bone'),'k6_purple':((120,70,170),'glow'),'k6_limb':((52,46,66),'dark'),
 'k7_leather':((112,84,58),'leather'),'k7_hood':((62,86,58),'cloth'),'k7_skin':((196,156,120),'fur'),'k7_blade':((196,200,206),'metal'),
 'k7_lantern':((255,196,90),'glow'),'k7_iron':((70,72,78),'metal'),
 'k8_copper':((190,112,72),'metal'),'k8_verd':((86,170,150),'metal'),'k8_core':((120,255,220),'glow'),'k8_dark':((54,58,62),'metal'),
 'k8_ring':((214,170,96),'gold'),
 'k9_gold':((226,182,82),'gold'),'k9_crimson':((128,24,38),'cloth'),'k9_armor':((66,58,74),'metal'),'k9_skin':((150,150,160),'fur'),
 'k9_sword':((200,206,222),'metal'),'k9_gem':((255,70,90),'glow'),'k9_fur':((236,232,224),'fur'),
}
EYES={'k0_skin':(150,230,255),'k1_dark':(255,120,60),'k2_skin':(70,150,200),'k3_bronze':(255,200,120),'k4_dark':(255,70,50),
 'k5_stone':(90,230,230),'k6_mask':(170,90,255),'k7_skin':(240,220,120),'k8_dark':(120,255,220),'k9_armor':(255,80,90)}

def tint(rgb,n):return tuple(max(0,min(255,int(a+n))) for a in rgb)

def paint(mat,w,h,seed,face,part,ci):
 base,style=MATS[mat];rnd=random.Random(seed)
 im=Image.new('RGBA',(w,h),base+(255,));px=im.load()
 # 下地のゆらぎ（縦の陰影＋粒）
 for y in range(h):
  shade=(-14 if face=='down' else 12 if face=='up' else int(10-22*y/max(1,h-1)))
  for x in range(w):
   n=rnd.randint(-7,7)
   if style=='metal':n=rnd.randint(-4,4)+int(4*math.sin(y*.9))
   elif style=='cloth':n+=int(9*math.sin(x*.55+rnd.random()*.3))
   elif style in('fur','dark'):n=rnd.randint(-12,12)
   elif style=='stone':n=rnd.randint(-16,10)
   elif style=='glow':n=int(40*(1-min(1,math.hypot(x-w/2,y-h/2)/max(1,max(w,h)/1.6))))
   px[x,y]=tint(base,shade+n)+(255,)
 d=ImageDraw.Draw(im);lw=max(1,min(w,h)//16)
 if style in('metal','gold'):
  # 面取り：上と左が明るく、下と右が暗い
  d.line([(0,0),(w-1,0)],fill=tint(base,40)+(255,),width=lw);d.line([(0,0),(0,h-1)],fill=tint(base,26)+(255,),width=lw)
  d.line([(0,h-1),(w-1,h-1)],fill=tint(base,-40)+(255,),width=lw);d.line([(w-1,0),(w-1,h-1)],fill=tint(base,-30)+(255,),width=lw)
  if style=='metal' and w>14 and h>14:
   for (x,y) in [(3,3),(w-4,3),(3,h-4),(w-4,h-4)]:d.ellipse((x-lw,y-lw,x+lw,y+lw),fill=tint(base,50)+(255,))
   if h>24:d.line([(w*.1,h*.5),(w*.9,h*.5)],fill=tint(base,-24)+(255,),width=lw)
  if style=='gold' and w>10:
   for k in range(1,4):d.line([(0,h*k/4),(w,h*k/4)],fill=tint(base,-36)+(255,),width=max(1,lw//2))
 elif style=='cloth':
  d.rectangle((0,h-max(2,h//8),w,h),fill=tint(base,-30)+(255,))
  if h>20:d.line([(0,h-max(2,h//8)-lw),(w,h-max(2,h//8)-lw)],fill=tint(base,35)+(255,),width=lw)
 elif style=='stone':
  for k in range(max(2,(w*h)//500)):
   x=rnd.uniform(0,w);y=rnd.uniform(0,h);pts=[(x,y)]
   for _ in range(4):x+=rnd.uniform(-w*.15,w*.15);y+=rnd.uniform(0,h*.2);pts.append((x,y))
   d.line(pts,fill=tint(base,-50)+(255,),width=lw)
 elif style=='leather':
  for y in range(lw*3,h,max(4,h//5)):d.line([(lw*2,y),(w-lw*2,y)],fill=tint(base,26)+(255,),width=max(1,lw//2))
 elif style=='bone':
  for k in range(max(1,h//10)):y=rnd.uniform(0,h);d.arc((-w*.2,y-h*.1,w*1.2,y+h*.1),190,350,fill=tint(base,-34)+(255,),width=lw)
 elif style=='wood':
  for x in range(0,w,max(3,w//5)):d.line([(x,0),(x+rnd.randint(-2,2),h)],fill=tint(base,-22)+(255,),width=max(1,lw//2))
 elif style=='dark':
  for k in range(max(1,w//6)):x=rnd.uniform(0,w);d.line([(x,h*.6),(x+rnd.uniform(-3,3),h)],fill=tint(base,-20)+(255,),width=lw)
 elif style=='glow':
  d.ellipse((w*.3,h*.3,w*.7,h*.7),fill=tint(base,60)+(255,))
 # 頭の正面：光る目
 if part=='head' and ci==0 and face=='north' and mat in EYES:
  e=EYES[mat];ew=max(2,w//6);eh=max(2,h//9);y=int(h*.42)
  for x in (int(w*.3),int(w*.7)):
   d.rectangle((x-ew//2-1,y-1,x+ew//2+1,y+eh+1),fill=(16,14,20,255));d.rectangle((x-ew//2,y,x+ew//2,y+eh),fill=e+(255,))
 # 主の紋（胴の正面）：建造物の形を表す印
 if part=='body' and ci==0 and face=='north' and w>16:
  m=tint(MATS[mat][0],70)+(255,);cx,cy=w/2,h*.38;r=min(w,h)*.16
  d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=m,width=lw);d.line([(cx,cy-r*1.5),(cx,cy+r*1.5)],fill=m,width=lw)
 return im

def humanoid(p,hip,tw,th,td,hs,lw,aw,al,mats,arm_y=None,leg_gap=None):
 """脚・胴・頭・腕。名前は body/head/arm_l/arm_r/leg_l/leg_r（動きの共通名）。"""
 body,legm,armm,headm=mats
 g=leg_gap if leg_gap is not None else tw/4
 top=hip+th;ay=arm_y if arm_y is not None else top-1
 out=[bone('body',[0,hip,0],[c([-tw/2,hip,-td/2],[tw,th,td],body)]),
  bone('head',[0,top,0],[c([-hs/2,top,-hs/2],[hs,hs,hs],headm)],'body')]
 for side,s in (('l',-1),('r',1)):
  out.append(bone('leg_'+side,[s*g,hip,0],[c([s*g-lw/2,0,-lw/2],[lw,hip,lw],legm)]))
  ax=s*(tw/2+aw/2)
  out.append(bone('arm_'+side,[ax,ay,0],[c([ax-aw/2,ay-al,-aw/2],[aw,al,aw],armm)],'body'))
 return out

def add(bones,name,cubes):
 for b in bones:
  if b['name']==name:b['cubes'].extend(cubes);return bones
 raise KeyError(name)

def k_tower():
 b=humanoid(None,16,10,16,6,8,4,3.5,15,('k0_robe','k0_robe','k0_robe','k0_skin'))
 add(b,'body',[c([-6,0,-4],[12,16,8],'k0_robe'),c([-5.5,24,-3.6],[11,1.5,7.2],'k0_trim'),c([-1,16,-3.7],[2,16,1],'k0_trim')])
 add(b,'head',[c([-5.5,39.5,-5.5],[11,1.2,11],'k0_hat'),c([-3.5,40.5,-3.5],[7,5,7],'k0_hat'),c([-2,45.5,-2],[4,5,4],'k0_hat'),c([-.8,50.5,-.8],[1.6,3,1.6],'k0_trim')])
 add(b,'arm_l',[c([-9.5,22,-2.2],[4.4,3,4.4],'k0_trim')]);add(b,'arm_r',[c([5.1,22,-2.2],[4.4,3,4.4],'k0_trim')])
 b.append(bone('weapon',[6.75,17,0],[c([6,-2,-.8],[1.6,40,1.6],'k0_staff'),c([5,38,-1.8],[3.6,1.2,3.6],'k0_trim'),c([4.75,39.5,-2],[4,4,4],'k0_orb')],'arm_r'))
 b.append(bone('orbit',[0,30,0],[c([-13,28,-1],[2,3,2],'k0_rune'),c([11,32,-1],[2,3,2],'k0_rune'),c([-1,26,11],[2,3,2],'k0_rune'),c([-1,34,-13],[2,3,2],'k0_rune')],'body'))
 return b

def k_fort():
 b=humanoid(None,15,16,17,9,8,6,6,16,('k1_steel','k1_dark','k1_steel','k1_dark'))
 add(b,'body',[c([-9,28,-5],[18,4,10],'k1_steel'),c([-6,15,-5],[12,8,1],'k1_red'),c([-8.5,31.5,-4.5],[17,1,9],'k1_gold')])
 add(b,'head',[c([-4.5,32,-4.8],[9,1.5,9.6],'k1_gold'),c([-1,40,-4],[2,4,8],'k1_red'),c([-4.2,35,-4.6],[8.4,1,.6],'k1_eye')])
 add(b,'arm_l',[c([-15.5,27,-4],[7,5,8],'k1_steel')]);add(b,'arm_r',[c([8.5,27,-4],[7,5,8],'k1_steel')])
 add(b,'leg_l',[c([-7.5,0,-4.5],[7,4,8],'k1_dark')]);add(b,'leg_r',[c([.5,0,-4.5],[7,4,8],'k1_dark')])
 b.append(bone('shield',[-11,18,-4],[c([-13,6,-7],[3,24,14],'k1_shield'),c([-13.6,15,-2],[1,6,4],'k1_gold')],'arm_l'))
 b.append(bone('weapon',[11,15,0],[c([10.3,10,-.7],[1.4,16,1.4],'k1_dark'),c([8.5,24,-2.5],[5,7,5],'k1_steel'),c([9.5,31,-3.5],[3,1,7],'k1_gold')],'arm_r'))
 return b

def k_temple():
 b=humanoid(None,16,9,15,5,7,3.5,3,14,('k2_robe','k2_robe','k2_robe','k2_skin'))
 add(b,'body',[c([-7,0,-4.5],[14,16,9],'k2_robe'),c([-5,22,-2.8],[10,9,.6],'k2_cyan'),c([-4.8,30,-2.8],[9.6,1,5.6],'k2_gold')])
 add(b,'head',[c([-3.8,31,1],[7.6,10,3],'k2_hair'),c([-3.7,37.8,-3.7],[7.4,1.4,7.4],'k2_hair')])
 b.append(bone('halo',[0,43,2],[c([-6,48,3],[12,1.2,1.2],'k2_halo'),c([-6,37,3],[12,1.2,1.2],'k2_halo'),c([-6.6,37,3],[1.2,12.2,1.2],'k2_halo'),c([5.4,37,3],[1.2,12.2,1.2],'k2_halo')],'head'))
 for side,s in (('l',-1),('r',1)):
  b.append(bone('fan_'+side,[s*13,26,2],[c([s*13-(4 if s>0 else 0)-(0 if s>0 else 0),20,1],[4,12,.8],'k2_fan'),c([s*13-1,18,1.2],[2,3,.6],'k2_gold')],'body'))
 return b

def k_arena():
 b=humanoid(None,14,12,14,6,7,5,4.5,14,('k3_skin','k3_leather','k3_skin','k3_bronze'))
 add(b,'body',[c([-6.5,14,-3.5],[13,4,7],'k3_leather'),c([-6,9,-3.4],[12,5,6.8],'k3_red'),c([-7.5,24,-3.8],[6,4,7.6],'k3_bronze')])
 add(b,'head',[c([-.8,35,-4.5],[1.6,6,9],'k3_plume'),c([-3.7,28,-3.7],[7.4,2,.6],'k3_bronze')])
 add(b,'arm_l',[c([-9.2,13,-2.5],[4.9,4,5],'k3_leather')]);add(b,'arm_r',[c([4.3,13,-2.5],[4.9,4,5],'k3_leather')])
 add(b,'leg_l',[c([-5.6,0,-2.8],[5.2,7,5.6],'k3_bronze')]);add(b,'leg_r',[c([.4,0,-2.8],[5.2,7,5.6],'k3_bronze')])
 b.append(bone('weapon',[8.25,12,0],[c([7.6,10,-1],[1.3,3,2],'k3_leather'),c([7.8,9,-14],[.9,2.4,13],'k3_blade')],'arm_r'))
 b.append(bone('weapon_l',[-8.25,12,0],[c([-8.9,10,-1],[1.3,3,2],'k3_leather'),c([-8.7,9,-14],[.9,2.4,13],'k3_blade')],'arm_l'))
 return b

def k_maze():
 b=humanoid(None,16,15,15,9,9,6,5.5,17,('k4_fur','k4_dark','k4_fur','k4_dark'))
 add(b,'body',[c([-8,25,-5.5],[16,7,11],'k4_fur'),c([-7,15,-4.8],[14,4,9.6],'k4_leather')])
 add(b,'head',[c([-2.5,32,-7.5],[5,4,3],'k4_dark'),c([-9.5,38,-1],[5,2,2],'k4_horn'),c([4.5,38,-1],[5,2,2],'k4_horn'),c([-10.5,40,-1],[2,4,2],'k4_horn'),c([8.5,40,-1],[2,4,2],'k4_horn'),c([-3,36,-4.8],[6,1,.6],'k4_eye')])
 add(b,'leg_l',[c([-6.8,0,-4],[6.6,3,7],'k4_dark')]);add(b,'leg_r',[c([.2,0,-4],[6.6,3,7],'k4_dark')])
 b.append(bone('weapon',[10.25,13,0],[c([9.5,-4,-1],[1.5,30,1.5],'k4_haft'),c([10,18,-1.5],[1,12,9],'k4_axe'),c([10,18,-9],[1,12,7.5],'k4_axe')],'arm_r'))
 return b

def k_colossus():
 b=humanoid(None,22,24,22,13,11,9,9,26,('k5_stone','k5_dark','k5_stone','k5_stone'),arm_y=42)
 add(b,'body',[c([-14,38,-7.5],[28,8,15],'k5_stone'),c([-4,30,-7.2],[8,8,1],'k5_core'),c([-11,44,-4],[8,3,8],'k5_moss'),c([4,44,-3],[7,3,6],'k5_moss')])
 add(b,'head',[c([-5.6,47,-5.8],[11.2,2,.6],'k5_core'),c([-3,55,-3],[6,2,6],'k5_moss')])
 add(b,'arm_l',[c([-22,12,-6],[10,8,12],'k5_dark')]);add(b,'arm_r',[c([12,12,-6],[10,8,12],'k5_dark')])
 add(b,'leg_l',[c([-11,0,-6.5],[11,5,13],'k5_dark')]);add(b,'leg_r',[c([0,0,-6.5],[11,5,13],'k5_dark')])
 b.append(bone('orbit',[0,36,0],[c([-20,52,-2],[4,4,4],'k5_dark'),c([16,50,0],[4,4,4],'k5_stone'),c([-2,48,14],[4,4,4],'k5_dark')],'body'))
 return b

def k_gallery():
 b=humanoid(None,18,8,14,5,7,3,2.6,22,('k6_cloak','k6_limb','k6_limb','k6_mask'))
 add(b,'body',[c([-6,4,-3.5],[12,14,7],'k6_cloak'),c([-7,28,-3.8],[14,4,7.6],'k6_cloak'),c([-1,22,-2.8],[2,4,.6],'k6_purple')])
 add(b,'head',[c([-4.5,32,-1],[9,9,6],'k6_cloak'),c([-1,36,-4.1],[2,4,.6],'k6_purple')])
 add(b,'arm_l',[c([-6.4,8,-1.8],[2.6,3,3.6],'k6_purple'),c([-7,6,-3],[1,2,2],'k6_mask'),c([-5.5,6,-3],[1,2,2],'k6_mask')])
 add(b,'arm_r',[c([3.8,8,-1.8],[2.6,3,3.6],'k6_purple'),c([4.2,6,-3],[1,2,2],'k6_mask'),c([5.6,6,-3],[1,2,2],'k6_mask')])
 b.append(bone('cape',[0,30,3.5],[c([-6.5,6,3.5],[13,24,1],'k6_cloak'),c([-6,4,3.6],[12,2,.8],'k6_purple')],'body'))
 b.append(bone('orbit',[0,26,0],[c([-11,24,-.5],[1.2,1.2,1.2],'k6_purple'),c([10,30,-.5],[1.2,1.2,1.2],'k6_purple'),c([-.5,20,10],[1.2,1.2,1.2],'k6_purple')],'body'))
 return b

def k_town():
 b=humanoid(None,13,9,12,5,7,4,3.5,12,('k7_leather','k7_leather','k7_leather','k7_skin'))
 add(b,'body',[c([-5,10,-3],[10,3,6],'k7_iron'),c([-5.5,20,-3],[11,5,6],'k7_hood')])
 add(b,'head',[c([-4,26,-3.4],[8,8.5,8],'k7_hood'),c([-3,31.5,-4],[6,3,1],'k7_hood'),c([-3.7,27,-3.8],[7.4,2,.6],'k7_hood')])
 b.append(bone('cape',[0,24,3],[c([-5,7,2.6],[10,17,1],'k7_hood')],'body'))
 b.append(bone('weapon',[6.25,11,0],[c([5.6,9,-1],[1.3,3,2],'k7_leather'),c([5.8,8.5,-8],[.8,2,7],'k7_blade')],'arm_r'))
 b.append(bone('lantern',[-6.25,11,0],[c([-6.75,6,-.5],[1,4,1],'k7_iron'),c([-7.75,1,-1.5],[3,5,3],'k7_lantern')],'arm_l'))
 return b

def k_relic():
 b=humanoid(None,12,10,12,8,8,3,3,15,('k8_copper','k8_dark','k8_verd','k8_dark'),leg_gap=3)
 add(b,'body',[c([-3,15,-4.6],[6,6,1],'k8_core'),c([-6,22,-4.4],[12,2,8.8],'k8_ring')])
 add(b,'head',[c([-4.8,28,-4.8],[9.6,1,9.6],'k8_ring'),c([-1,32,-4.3],[2,2,.6],'k8_core'),c([-.6,32,-.6],[1.2,6,1.2],'k8_verd')])
 add(b,'arm_l',[c([-8.4,3,-.6],[.8,6,1.2],'k8_ring'),c([-9.5,6,-1.6],[3,2,3.2],'k8_dark')]);add(b,'arm_r',[c([7.6,3,-.6],[.8,6,1.2],'k8_ring'),c([6.5,6,-1.6],[3,2,3.2],'k8_dark')])
 b.append(bone('orbit',[0,18,0],[c([-12,17.5,-12],[24,1,1],'k8_ring'),c([-12,17.5,11],[24,1,1],'k8_ring'),c([-12,17.5,-11],[1,1,22],'k8_ring'),c([11,17.5,-11],[1,1,22],'k8_ring'),c([-1,16,-14],[2,4,2],'k8_core'),c([-1,16,12],[2,4,2],'k8_core')],'body'))
 return b

def k_palace():
 b=humanoid(None,16,12,16,7,8,5,4.5,16,('k9_armor','k9_armor','k9_armor','k9_skin'))
 add(b,'body',[c([-7,28,-4],[14,4,8],'k9_fur'),c([-6.5,16,-3.8],[13,3,7.6],'k9_gold'),c([-1.5,22,-3.9],[3,3,.6],'k9_gem')])
 add(b,'head',[c([-4.5,40,-4.5],[9,2,9],'k9_gold'),c([-4.5,42,-4.5],[1.5,3,1.5],'k9_gold'),c([3,42,-4.5],[1.5,3,1.5],'k9_gold'),c([-.75,42,-4.5],[1.5,4,1.5],'k9_gold'),c([-.6,46,-4.4],[1.2,1.2,1],'k9_gem')])
 add(b,'arm_l',[c([-10.6,25,-3],[6,4,6],'k9_gold')]);add(b,'arm_r',[c([4.6,25,-3],[6,4,6],'k9_gold')])
 b.append(bone('cape',[0,31,4],[c([-7,2,4],[14,29,1],'k9_crimson'),c([-7,1,4.1],[14,2,.8],'k9_gold')],'body'))
 b.append(bone('weapon',[8.25,16,0],[c([7.6,13,-1],[1.3,4,2],'k9_gold'),c([6.25,16.5,-1],[4,1.2,2],'k9_gold'),c([7.4,17,-0.6],[1.7,24,1.2],'k9_sword')],'arm_r'))
 return b

# id, 名前, 型, デザイン, 体力, 攻撃, 速さ, 当たり(幅,高さ), 卵の色, 見える範囲, 特技
KEEPERS=[
 ('tower','尖塔の魔導主',k_tower,1000,4,.2,(.8,3.2),('#3e2c62','#d6ac58'),4,['beam','nova']),
 ('fort','城塞の鉄将',k_fort,1500,6,.17,(1.3,2.9),('#5c626c','#962a28'),4,['slam','guard']),
 ('temple','神殿の巫女神',k_temple,1100,4,.21,(.8,3.0),('#e8e4d6','#5abec8'),4,['nova','summon']),
 ('arena','剣闘王',k_arena,1200,6,.26,(.9,2.6),('#b07640','#a82e26'),4,['charge','slam']),
 ('maze','迷宮の牛鬼',k_maze,1400,7,.23,(1.3,3.0),('#604632','#ff4632'),4,['charge','slam']),
 ('colossus','目覚めた巨像',k_colossus,2000,8,.15,(2.0,4.3),('#807e78','#5ae6e6'),6,['slam','guard']),
 ('gallery','回廊の影法師',k_gallery,900,5,.27,(.8,2.6),('#221e2e','#7846aa'),4,['blink','beam']),
 ('town','廃村の頭目',k_town,1000,5,.26,(.8,2.2),('#70543a','#3e563a'),4,['blink','summon']),
 ('relic','遺物の番機',k_relic,1200,5,.2,(1.0,2.4),('#be7048','#78ffdc'),4,['beam','nova']),
 ('palace','亡国の王',k_palace,1600,6,.2,(1.0,3.0),('#802026','#e2b652'),4,['slam','summon']),
]
ARCH_ORDER=['tower','fort','temple','arena','maze','colossus','gallery','town','relic','palace']
assert [k[0] for k in KEEPERS]==ARCH_ORDER

def anim(i,design):
 """待機・歩き・溜め・一撃・接触・詠唱の溜め・詠唱の一撃（ボーン名は共通）。"""
 names={b['name'] for b in design};A=f'animation.hakkai.keeper_{i}';big=KEEPERS[i][0]=='colossus'
 sp='2.2' if big else '3.2'
 def has(n):return n in names
 idle={'body':{'position':[0,'math.sin(query.anim_time*120)*0.4',0]},'head':{'rotation':['math.sin(query.anim_time*60)*3','math.sin(query.anim_time*40)*6',0]},
  'arm_l':{'rotation':['math.sin(query.anim_time*120)*3',0,'-3-math.sin(query.anim_time*120)*2']},'arm_r':{'rotation':['-math.sin(query.anim_time*120)*3',0,'3+math.sin(query.anim_time*120)*2']}}
 detail={}
 if has('orbit'):detail['orbit']={'rotation':[0,'query.life_time*90',0],'position':[0,'math.sin(query.life_time*150)*0.8',0]}
 if has('cape'):detail['cape']={'rotation':['8+math.sin(query.life_time*140)*4+query.modified_move_speed*40',0,0]}
 if has('halo'):detail['halo']={'rotation':[0,0,'query.life_time*45']}
 for s in ('l','r'):
  if has('fan_'+s):detail['fan_'+s]={'rotation':[0,0,f"{'-' if s=='l' else ''}(10+math.sin(query.life_time*160)*12)"],'position':[0,'math.sin(query.life_time*120)*1.2',0]}
 if has('weapon') and KEEPERS[i][0]=='tower':detail['weapon']={'position':[0,'math.sin(query.life_time*100)*0.3',0]}
 walk={'leg_l':{'rotation':[f'math.sin(query.anim_time*360*{sp}/3.2)*26',0,0]},'leg_r':{'rotation':[f'-math.sin(query.anim_time*360*{sp}/3.2)*26',0,0]},
  'arm_l':{'rotation':[f'-math.sin(query.anim_time*360*{sp}/3.2)*20',0,-4]},'arm_r':{'rotation':[f'math.sin(query.anim_time*360*{sp}/3.2)*20',0,4]},
  'body':{'position':[0,f'math.abs(math.cos(query.anim_time*360*{sp}/3.2))*0.8',0],'rotation':[4,f'math.sin(query.anim_time*360*{sp}/3.2)*4',0]}}
 raise_=-165 if KEEPERS[i][0] in ('fort','maze','colossus','palace','arena') else -120
 windup={'arm_r':{'rotation':{'0.0':[0,0,0],'0.45':[raise_,10,8]}},'body':{'rotation':{'0.0':[0,0,0],'0.45':[-12,-14,0]}},'head':{'rotation':{'0.0':[0,0,0],'0.45':[-8,0,0]}}}
 if KEEPERS[i][0] in ('arena','maze','colossus'):windup['arm_l']={'rotation':{'0.0':[0,0,0],'0.45':[raise_,-10,-8]}}
 strike={'arm_r':{'rotation':{'0.0':[raise_,10,8],'0.12':[30,0,0],'0.3':[20,0,0],'0.55':[0,0,0]}},'body':{'rotation':{'0.0':[-12,-14,0],'0.12':[18,10,0],'0.55':[0,0,0]},'position':{'0.0':[0,0,0],'0.12':[0,-1.5,-1],'0.55':[0,0,0]}}}
 if 'arm_l' in windup:strike['arm_l']={'rotation':{'0.0':[raise_,-10,-8],'0.12':[30,0,0],'0.55':[0,0,0]}}
 contact={'arm_r':{'rotation':{'0.0':[0,0,0],'0.1':[-95,-20,0],'0.22':[15,10,0],'0.4':[0,0,0]}},'body':{'rotation':{'0.0':[0,0,0],'0.1':[-4,-18,0],'0.22':[6,14,0],'0.4':[0,0,0]}}}
 cw={'arm_l':{'rotation':{'0.0':[0,0,0],'0.5':[-160,0,-24]}},'arm_r':{'rotation':{'0.0':[0,0,0],'0.5':[-160,0,24]}},'body':{'rotation':{'0.0':[0,0,0],'0.5':[-8,0,0]},'position':{'0.0':[0,0,0],'0.5':[0,1.5,0]}},'head':{'rotation':{'0.0':[0,0,0],'0.5':[-18,0,0]}}}
 cs={'arm_l':{'rotation':{'0.0':[-160,0,-24],'0.15':[-80,0,-40],'0.5':[0,0,0]}},'arm_r':{'rotation':{'0.0':[-160,0,24],'0.15':[-80,0,40],'0.5':[0,0,0]}},'body':{'rotation':{'0.0':[-8,0,0],'0.15':[10,0,0],'0.5':[0,0,0]},'position':{'0.0':[0,1.5,0],'0.5':[0,0,0]}}}
 if has('orbit'):
  cw['orbit']={'scale':{'0.0':[1,1,1],'0.5':[1.5,1.5,1.5]}};cs['orbit']={'scale':{'0.0':[1.5,1.5,1.5],'0.15':[2,.6,2],'0.5':[1,1,1]}}
 out={f'{A}.idle':{'loop':True,'animation_length':3,'bones':idle},f'{A}.detail':{'loop':True,'bones':detail or {'body':{'position':[0,0,0]}}},
  f'{A}.walk':{'loop':True,'animation_length':1,'bones':walk},
  f'{A}_windup':{'animation_length':.5,'override_previous_animation':False,'hold_on_last_frame':True,'bones':windup},
  f'{A}_strike':{'animation_length':.55,'bones':strike},f'{A}_contact':{'animation_length':.4,'bones':contact},
  f'{A}_cast_windup':{'animation_length':.5,'hold_on_last_frame':True,'bones':cw},f'{A}_cast_strike':{'animation_length':.5,'bones':cs}}
 return out

def dump(o):return (json.dumps(o,ensure_ascii=False,indent=2)+'\n').encode()

def client(i,k):
 A=f'animation.hakkai.keeper_{i}'
 return {'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':f'hakkai:keeper_{i}','materials':{'default':'entity_alphatest'},
  'textures':{'default':f'textures/entity/keeper_{i}'},'geometry':{'default':f'geometry.hakkai.keeper_{i}'},'render_controllers':['controller.render.hakkai.beast'],
  'animations':{'idle':f'{A}.idle','walk':f'{A}.walk','detail':f'{A}.detail','creature_windup':f'{A}_windup','creature_strike':f'{A}_strike',
   'keeper_cast_windup':f'{A}_cast_windup','keeper_cast_strike':f'{A}_cast_strike','native_contact':f'{A}_contact'},
  'scripts':{'animate':[{'idle':'query.modified_move_speed <= 0.01'},{'walk':'query.modified_move_speed > 0.01'},'detail']},
  'spawn_egg':{'base_color':k[7][0],'overlay_color':k[7][1]}}}}

def behavior(i,k):
 arch,name,_,hp,dmg,speed,(w,h)=k[:7]
 return {'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':f'hakkai:keeper_{i}','is_spawnable':True,'is_summonable':True},
  'components':{'minecraft:type_family':{'family':['monster','mob','hakkai_boss','hakkai_keeper']},
   'minecraft:health':{'value':hp,'max':hp},'minecraft:attack':{'damage':dmg},'minecraft:collision_box':{'width':w,'height':h},
   'minecraft:physics':{},'minecraft:movement':{'value':speed},'minecraft:movement.basic':{},'minecraft:jump.static':{},
   'minecraft:navigation.walk':{'avoid_water':True,'avoid_damage_blocks':True,'can_open_doors':True},
   'minecraft:knockback_resistance':{'value':1.0},'minecraft:pushable':{'is_pushable':False,'is_pushable_by_piston':False},
   'minecraft:boss':{'name':name,'hud_range':40,'should_darken_sky':False},
   'minecraft:loot':{'table':f'loot_tables/hakkai/entities/keeper_{i}.json'},
   'minecraft:behavior.float':{'priority':0},'minecraft:behavior.hurt_by_target':{'priority':1},
   'minecraft:behavior.nearest_attackable_target':{'priority':2,'must_see':True,'entity_types':[{'filters':{'test':'is_family','subject':'other','value':'player'},'max_dist':24}]},
   'minecraft:behavior.melee_attack':{'priority':3,'speed_multiplier':1.2,'cooldown_time':.9 if arch=='colossus' else .7,'track_target':True},
   'minecraft:behavior.random_stroll':{'priority':6,'speed_multiplier':.6,'xz_dist':6},
   'minecraft:behavior.look_at_player':{'priority':7,'look_distance':16,'probability':.1},'minecraft:behavior.random_look_around':{'priority':8},
   'minecraft:persistent':{},'minecraft:nameable':{},
   'minecraft:damage_sensor':{'triggers':[{'cause':'fall','deals_damage':'no'},{'cause':'drowning','deals_damage':'no'},{'cause':'suffocation','deals_damage':'no'}]},
   'minecraft:experience_reward':{'on_death':'query.last_hit_by_player ? 40 : 0'}}}}

def loot(i):
 # 界の素材は台本が足す（界ごとに違うため）。ここは界によらない破片と、時々の結晶。
 shard=[0,3,6,9,12,15,18,1,4,7][i]
 def pool(name,lo,hi,chance=None):
  p={'rolls':1,'entries':[{'type':'item','name':name,'functions':[{'function':'set_count','count':{'min':lo,'max':hi}}]}]}
  if chance:p['conditions']=[{'condition':'random_chance','chance':chance}]
  return p
 return {'pools':[pool(f'hakkai:shard_{shard}',2,4),pool(f'hakkai:shard_{(shard+5)%20}',1,3),pool('minecraft:diamond',1,2,.5),pool('minecraft:emerald',2,5)]}

def build():
 out={};anims={}
 for i,k in enumerate(KEEPERS):
  design=k[2]()
  art=bake(f'keeper_{i}','',design,paint,lambda mat:(0,0,190,255))
  geo=RP/f'models/entity/keeper_{i}.geo.json';obj=json.loads(art[geo]);vb=k[8]
  obj['minecraft:geometry'][0]['description'].update(visible_bounds_width=vb,visible_bounds_height=vb,visible_bounds_offset=[0,vb/3,0])
  out[geo]=dump(obj);out[RP/f'textures/entity/keeper_{i}.png']=art[RP/f'textures/entity/keeper_{i}.png']
  anims.update(anim(i,k[2]()))
  out[RP/f'entity/keeper_{i}.entity.json']=dump(client(i,k))
  out[BP/f'entities/keeper_{i}.json']=dump(behavior(i,k))
  out[BP/f'loot_tables/hakkai/entities/keeper_{i}.json']=dump(loot(i))
 out[RP/'animations/keepers.animation.json']=dump({'format_version':'1.8.0','animations':anims})
 return out

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose exactly one of --write or --check')
 files=build()
 for path,data in files.items():
  if a.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit('Keeper art stale: '+str(path))
 print(f'10 structure keepers: {len(files)} files '+('written' if a.write else 'verified'))
if __name__=='__main__':main()
