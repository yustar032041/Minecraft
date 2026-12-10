#!/usr/bin/env python3
"""v10.0.0 超大建造物の主（hakkai:titan_lord_0..23）と配下（hakkai:titan_guard_0..23）。

48体それぞれに、体の型（騎士・法衣・巨人・獣人・機械・小人・細身・四つ足）、頭（冠・兜・角・
頭巾・とんがり帽子・司教冠・頭巾冠・たてがみ・枝角・茸の笠・時計・避雷針・三角帽・仮面・
骸骨・光輪・結晶）、武器・左手の持ち物・飾り（マント・翼・浮かぶ輪・尾・歯車・刃・触手・
結晶・外套・ひげ）を組み合わせ、材質ごとに描いたテクスチャ、待機・歩き・溜め・一撃・接触・
詠唱の動き、クライアント定義、行動定義（BP）、ドロップ表を書き出す。
主は描画だけ大きく（scripts.scale）、当たり判定は BP で決める。
--write で書き、--check で一致を確かめる。ゲーム内の見え方の確認ではない（静的な生成物）。
Pillow が要る。
"""
import argparse, copy, io, json
from pathlib import Path
from PIL import Image
from build_forest_wild_art import c, bone
from build_guardian_appearances import face_sizes, paste_with_gutter
import build_keeper_art as K
from build_keeper_art import humanoid, add, dump
from mob_experience import experience_reward

ROOT=Path(__file__).resolve().parents[1]
HK=ROOT/'addons/hakkai';RP=HK/'ResourcePack';BP=HK/'BehaviorPack'

# ---- 体の型（humanoid の寸法） ----------------------------------------------
# hip, 胴の幅, 胴の高さ, 胴の厚み, 頭, 脚の太さ, 腕の太さ, 腕の長さ, (腕の付け根の高さ)
BODIES={
 'knight':(16,14,16,8,8,5.5,5,16,None),'robe':(16,10,16,6,8,4,3.5,15,None),'giant':(22,22,22,12,11,9,8,24,42),
 'slim':(17,9,14,5,7,3.5,3,15,None),'dwarf':(10,16,14,10,9,6,5.5,13,None),'construct':(14,16,16,10,9,6,6,17,None),
 'beast':(15,15,15,9,9,6,5.5,17,None),
}

def quad(m):
 """四つ足（竜・獅子）：前脚を arm_l/arm_r、後脚を leg_l/leg_r にして動きを共通にする。"""
 hip=14
 b=[bone('body',[0,hip+6,0],[c([-7,hip,-14],[14,12,30],m['main']),c([-5,hip+12,-10],[10,3,22],m['second'])]),
  bone('head',[0,hip+10,-14],[c([-5,hip+6,-26],[10,10,12],m['skin']),c([-4,hip+5,-33],[8,6,8],m['skin'])],'body')]
 for side,s in (('l',-1),('r',1)):
  b.append(bone('arm_'+side,[s*5,hip+2,-10],[c([s*5-2.5,0,-12.5],[5,hip+2,5],m['second']),c([s*5-3,0,-14],[6,2,6],m['trim'])],'body'))
  b.append(bone('leg_'+side,[s*5,hip+2,12],[c([s*5-2.5,0,9.5],[5,hip+2,5],m['second']),c([s*5-3,0,8],[6,2,6],m['trim'])]))
 b.append(bone('tail',[0,hip+8,16],[c([-2,hip+5,16],[4,4,12],m['main']),c([-1.5,hip+4,27],[3,3,10],m['second'])],'body'))
 return b,hip+16,hip+12

def figure(spec,m):
 """spec の組み合わせで骨組みを作る。戻り値は (bones, 頭の上の高さ, 腕の付け根)。"""
 kind=spec['body']
 if kind=='quad':
  b,top,ay=quad(m);head_top=top;shoulder=None
 else:
  hip,tw,th,td,hs,lw,aw,al,arm_y=BODIES[kind]
  b=humanoid(None,hip,tw,th,td,hs,lw,aw,al,(m['main'],m['second'],m['main'],m['skin']),arm_y=arm_y)
  top=hip+th;head_top=top+hs;ay=arm_y if arm_y is not None else top-1;shoulder=(tw,aw,al,td,hs,hip,th,lw)
  # 胴の飾り：帯・胸当て・肩当て
  add(b,'body',[c([-tw/2-.4,hip+th*.35,-td/2-.4],[tw+.8,1.4,td+.8],m['trim']),c([-tw/2+1.5,hip+th*.5,-td/2-.6],[tw-3,th*.35,.6],m['second'])])
  add(b,'arm_l',[c([-tw/2-aw-.6,ay-3.5,-aw/2-.6],[aw+1.2,4,aw+1.2],m['trim'])]);add(b,'arm_r',[c([tw/2-.6,ay-3.5,-aw/2-.6],[aw+1.2,4,aw+1.2],m['trim'])])
  add(b,'leg_l',[c([-tw/4-lw/2-.4,0,-lw/2-.6],[lw+.8,3,lw+1.2],m['second'])]);add(b,'leg_r',[c([tw/4-lw/2-.4,0,-lw/2-.6],[lw+.8,3,lw+1.2],m['second'])])
  if kind=='robe':add(b,'body',[c([-tw/2-1,0,-td/2-1],[tw+2,hip+2,td+2],m['main']),c([-tw/2-1.2,0,-td/2-1.2],[tw+2.4,1.6,td+2.4],m['trim'])])
  if kind=='giant':add(b,'body',[c([-tw/2-3,top-6,-td/2],[tw+6,6,td],m['second'])])
  if kind=='construct':add(b,'body',[c([-3,hip+th*.45,-td/2-.8],[6,6,1],m['glow'])])
  if kind=='dwarf':add(b,'body',[c([-tw/2-.6,hip-1,-td/2-.6],[tw+1.2,3,td+1.2],m['second'])])
 hs=(head_top-top) if kind!='quad' else 10
 hx=0;hz=-4 if kind=='quad' else 0
 H=head_top
 def head(cubes):add(b,'head',cubes)
 # ---- 頭 ----
 hg=spec.get('head')
 if kind=='quad':
  hy=20;hz0=-26
  if hg=='skull':head([c([-4,hy+6,hz0-.6],[2,2,.6],m['glow']),c([2,hy+6,hz0-.6],[2,2,.6],m['glow']),c([-3.6,hy-1,-33.4],[7.2,1,.4],m['bone'])])
  if hg in('horned','skull'):head([c([-5,hy+10,hz0+6],[2,2,8],m['trim']),c([3,hy+10,hz0+6],[2,2,8],m['trim']),c([-5.5,hy+11,hz0+13],[2,2,4],m['trim']),c([3.5,hy+11,hz0+13],[2,2,4],m['trim'])])
  if hg=='mane':head([c([-7,hy-2,hz0+8],[14,14,5],m['second']),c([-4,hy+5,hz0-.6],[8,1.5,.6],m['glow'])])
 else:
  t=H;s=hs/2
  if hg=='crown':head([c([-s-.5,t,-s-.5],[hs+1,1.6,hs+1],m['trim']),*[c([x,t+1.6,-s-.5],[1.4,2.4,1.4],m['trim']) for x in (-s-.5,-.7,s-.9)],c([-.6,t+2.2,-s-.7],[1.2,1.2,.6],m['glow'])])
  elif hg=='helm':head([c([-s-.6,t-hs*.55,-s-.6],[hs+1.2,hs*.55+1,hs+1.2],m['trim']),c([-s+.5,t-hs*.45,-s-.8],[hs-1,1,.4],m['glow']),c([-.8,t+.6,-s],[1.6,3,hs],m['accent'])])
  elif hg=='horned':head([c([-s-.6,t-1,-s-.6],[hs+1.2,1.6,hs+1.2],m['trim']),c([-s-4,t-1,-1],[4,2,2],m['bone']),c([s,t-1,-1],[4,2,2],m['bone']),c([-s-5,t,-1],[2,5,2],m['bone']),c([s+3,t,-1],[2,5,2],m['bone'])])
  elif hg=='hood':head([c([-s-.8,t-hs-.4,-s+1],[hs+1.6,hs+1.6,hs],m['second']),c([-s-.8,t-.2,-s-.8],[hs+1.6,1.4,hs+1.6],m['second']),c([-s+1,t-hs*.6,-s-.8],[hs-2,1,.4],m['glow'])])
  elif hg=='hat':head([c([-s-3,t,-s-3],[hs+6,1.2,hs+6],m['second']),c([-s+.5,t+1.2,-s+.5],[hs-1,4,hs-1],m['second']),c([-s/2,t+5.2,-s/2],[s,4,s],m['second']),c([-.7,t+9,-.7],[1.4,2.4,1.4],m['glow'])])
  elif hg=='mitre':head([c([-s+.4,t,-s+.4],[hs-.8,5,hs-.8],m['main']),c([-s/2,t+5,-s/2],[s,3,s],m['main']),c([-.6,t,-s+.2],[1.2,8,.4],m['trim'])])
  elif hg=='nemes':head([c([-s-1.2,t-hs+1,-s-.6],[hs+2.4,hs+.6,hs+1.6],m['trim']),c([-s-1.2,t-hs-3,-s],[2,4,hs/2],m['trim']),c([s-.8,t-hs-3,-s],[2,4,hs/2],m['trim']),c([-.7,t+.6,-s-.8],[1.4,2.4,1.4],m['glow'])])
  elif hg=='mane':head([c([-s-2,t-hs-2,-s+1.5],[hs+4,hs+4,hs+.5],m['accent']),c([-2,t-hs+1,-s-2.5],[4,3,2.5],m['skin'])])
  elif hg=='antlers':head([c([-s-1,t-1,-1],[2,6,2],m['bone']),c([s-1,t-1,-1],[2,6,2],m['bone']),c([-s-5,t+3,-1],[5,1.6,1.6],m['bone']),c([s,t+3,-1],[5,1.6,1.6],m['bone']),c([-s-5,t+3,-1],[1.6,5,1.6],m['bone']),c([s+3.4,t+3,-1],[1.6,5,1.6],m['bone']),c([-s-2,t+5,-1],[1.4,4,1.4],m['bone']),c([s+.6,t+5,-1],[1.4,4,1.4],m['bone'])])
  elif hg=='cap':head([c([-s-5,t-.5,-s-5],[hs+10,3,hs+10],m['accent']),c([-s-3,t+2.5,-s-3],[hs+6,2,hs+6],m['accent']),c([-s-2.5,t+1,-s-5.2],[2,1.5,.4],m['glow']),c([s,t+3,-s-3.2],[2,1.5,.4],m['glow'])])
  elif hg=='clock':head([c([-s-1.5,t-hs-1.5,-s-1],[hs+3,hs+3,hs+1.5],m['trim']),c([-s-.5,t-hs-.5,-s-1.4],[hs+1,hs+1,.4],m['glow']),c([-.4,t-s,-s-1.8],[.8,s,.4],m['second']),c([-.4,t-s,-s-1.8],[s*.8,.8,.4],m['second'])])
  elif hg=='rod':head([c([-s-.4,t-hs*.4,-s-.4],[hs+.8,hs*.4+.8,hs+.8],m['trim']),c([-.6,t,-.6],[1.2,9,1.2],m['trim']),c([-1.2,t+9,-1.2],[2.4,2.4,2.4],m['glow']),c([-s,t-hs*.5,-s-.7],[hs,1,.4],m['glow'])])
  elif hg=='tricorne':head([c([-s-2.5,t,-s-1.5],[hs+5,1.2,hs+3],m['second']),c([-s,t+1.2,-s+.5],[hs,2.5,hs-1],m['second']),c([-s-2.5,t+1.2,-s-1.5],[hs+5,1,1],m['trim']),c([-.8,t+1.6,-s-1.8],[1.6,1.6,.4],m['bone'])])
  elif hg=='mask':head([c([-s-.4,t-hs+.6,-s-.8],[hs+.8,hs-1,.6],m['bone']),c([-s+1,t-hs*.5,-s-1],[1.4,1,.4],m['glow']),c([s-2.4,t-hs*.5,-s-1],[1.4,1,.4],m['glow']),c([-s-.6,t-.4,-s-.6],[hs+1.2,1.4,hs+1.2],m['second'])])
  elif hg=='skull':head([c([-s-.3,t-hs-.3,-s-.3],[hs+.6,hs+.6,hs+.6],m['bone']),c([-s+1,t-hs*.55,-s-.5],[2,2,.4],m['glow']),c([s-3,t-hs*.55,-s-.5],[2,2,.4],m['glow']),c([-s-3,t-2,-1],[3,1.6,1.6],m['bone']),c([s,t-2,-1],[3,1.6,1.6],m['bone'])])
  elif hg=='halo':
   b.append(bone('halo',[0,t+4,1],[c([-6,t+8,1.5],[12,1.2,1.2],m['glow']),c([-6,t+1,1.5],[12,1.2,1.2],m['glow']),c([-6.6,t+1,1.5],[1.2,8.2,1.2],m['glow']),c([5.4,t+1,1.5],[1.2,8.2,1.2],m['glow'])],'head'))
   head([c([-s-.3,t-1.5,-s-.3],[hs+.6,1.8,hs+.6],m['trim'])])
  elif hg=='crystal':head([c([-s,t,-s],[2,5,2],m['glow']),c([s-2.4,t,-s+1],[2.4,7,2.4],m['glow']),c([-1,t,-.5],[2.4,9,2.4],m['glow']),c([-s+1,t,s-3],[2,4,2],m['glow']),c([-s-.4,t-hs*.45,-s-.4],[hs+.8,2,hs+.8],m['trim'])])
  elif hg=='plume':head([c([-s-.6,t-hs*.5,-s-.6],[hs+1.2,hs*.5+1,hs+1.2],m['trim']),c([-1,t+.5,-s],[2,5,hs+2],m['accent']),c([-1,t+3,s],[2,4,3],m['accent'])])
 # 目は頭の正面に描く（build_keeper_art.paint の EYES）
 # ---- 武器（右手） ----
 wp=spec.get('weapon','none')
 if kind=='quad':wp='none'
 if wp!='none':
  tw,aw,al,td,_,hip,th,lw=shoulder;ax=tw/2+aw/2;hy=ay-al+2
  if wp=='sword':cs=[c([ax-.6,hy-1,-1],[1.2,3,2],m['trim']),c([ax-2,hy+1.8,-1],[4,1,2],m['trim']),c([ax-.5,hy+2.8,-.5],[1,18,1],m['metal'])]
  elif wp=='greatsword':cs=[c([ax-.7,hy-3,-1],[1.4,5,2],m['trim']),c([ax-3,hy+2,-1.2],[6,1.4,2.4],m['trim']),c([ax-1,hy+3.4,-.5],[2,28,1],m['metal']),c([ax-.4,hy+3.4,-.7],[.8,26,.4],m['glow'])]
  elif wp=='axe':cs=[c([ax-.7,hy-6,-.7],[1.4,30,1.4],m['wood']),c([ax-.5,hy+16,-1.5],[1,10,9],m['metal']),c([ax-.5,hy+16,-8],[1,10,7],m['metal'])]
  elif wp=='spear':cs=[c([ax-.6,hy-10,-.6],[1.2,40,1.2],m['wood']),c([ax-1.2,hy+30,-1.2],[2.4,1.2,2.4],m['trim']),c([ax-.8,hy+31,-.8],[1.6,7,1.6],m['metal'])]
  elif wp=='halberd':cs=[c([ax-.6,hy-10,-.6],[1.2,42,1.2],m['wood']),c([ax-.5,hy+26,-6],[1,8,6],m['metal']),c([ax-.8,hy+32,-.8],[1.6,7,1.6],m['metal']),c([ax-.6,hy+28,.5],[1.2,3,3],m['metal'])]
  elif wp=='staff':cs=[c([ax-.7,hy-12,-.7],[1.4,40,1.4],m['wood']),c([ax-1.8,hy+27,-1.8],[3.6,1.2,3.6],m['trim']),c([ax-2,hy+28.5,-2],[4,4,4],m['glow'])]
  elif wp=='hammer':cs=[c([ax-.7,hy-4,-.7],[1.4,26,1.4],m['wood']),c([ax-3,hy+20,-4.5],[6,6,9],m['metal']),c([ax-3.2,hy+21.5,-4.7],[6.4,1.2,9.4],m['trim'])]
  elif wp=='club':cs=[c([ax-1,hy-3,-1],[2,10,2],m['wood']),c([ax-2.5,hy+7,-2.5],[5,16,5],m['wood']),c([ax-3,hy+18,-3],[6,4,6],m['metal'])]
  elif wp=='pick':cs=[c([ax-.7,hy-4,-.7],[1.4,26,1.4],m['wood']),c([ax-.8,hy+19,-9],[1.6,2.4,18],m['metal']),c([ax-1,hy+18,-10],[2,2,2],m['glow']),c([ax-1,hy+18,8],[2,2,2],m['glow'])]
  elif wp=='scepter':cs=[c([ax-.6,hy-2,-.6],[1.2,18,1.2],m['trim']),c([ax-1.6,hy+16,-1.6],[3.2,3.2,3.2],m['glow']),c([ax-2.2,hy+15.4,-.4],[4.4,.8,.8],m['trim'])]
  elif wp=='scythe':cs=[c([ax-.6,hy-10,-.6],[1.2,40,1.2],m['wood']),c([ax-.5,hy+27,-14],[1,2.4,14],m['metal']),c([ax-.5,hy+24,-15],[1,4,2],m['metal'])]
  elif wp=='lance':cs=[c([ax-1.5,hy-2,-2],[3,4,3],m['trim']),c([ax-1.2,hy-1,-24],[2.4,2.4,22],m['metal']),c([ax-.6,hy-.4,-30],[1.2,1.2,6],m['metal'])]
  elif wp=='cutlass':cs=[c([ax-.6,hy-1,-1],[1.2,3,2],m['trim']),c([ax-1.5,hy+1.8,-1.5],[3,1,3],m['trim']),c([ax-.4,hy+2.8,-1],[.8,13,2],m['metal']),c([ax-.4,hy+15,-1.8],[.8,3,2],m['metal'])]
  elif wp=='bow':cs=[c([ax-.5,hy-8,-1],[1,2,1.4],m['wood']),c([ax-.5,hy-7,-2.4],[1,14,1.4],m['wood']),c([ax-.5,hy+7,-1],[1,2,1.4],m['wood']),c([ax-.2,hy-7,.4],[.4,15,.4],m['bone'])]
  else:cs=[]
  b.append(bone('weapon',[ax,hy,0],cs,'arm_r'))
 off=spec.get('off','none')
 if off!='none' and kind!='quad':
  tw,aw,al,td,_,hip,th,lw=shoulder;ax=-(tw/2+aw/2);hy=ay-al+2
  if off=='shield':cs=[c([ax-2.5,hy-4,-7],[2.4,20,14],m['metal']),c([ax-3.1,hy+3,-2],[1,6,4],m['trim'])]
  elif off=='lantern':cs=[c([ax-.5,hy-4,-.5],[1,4,1],m['trim']),c([ax-1.5,hy-9,-1.5],[3,5,3],m['glow'])]
  elif off=='orb':cs=[c([ax-2,hy-5,-2],[4,4,4],m['glow']),c([ax-2.5,hy-1.2,-.5],[5,.8,1],m['trim'])]
  elif off=='book':cs=[c([ax-1.5,hy-4,-4],[3,6,5],m['second']),c([ax-1.7,hy-3.5,-4.2],[3.4,5,.4],m['trim'])]
  else:cs=[]
  b.append(bone('offhand',[ax,hy,0],cs,'arm_l'))
 # ---- 飾り ----
 ex=set(spec.get('extra',()))
 if kind!='quad':
  tw,aw,al,td,hs_,hip,th,lw=shoulder;top=hip+th
  if 'cape' in ex:b.append(bone('cape',[0,top-1,td/2],[c([-tw/2,4,td/2],[tw,top-5,1],m['accent']),c([-tw/2,3,td/2+.1],[tw,1.6,.8],m['trim'])],'body'))
  if 'coat' in ex:add(b,'body',[c([-tw/2-.8,hip-9,-td/2-.8],[tw+1.6,10,td+1.6],m['second']),c([-tw/2-1,hip-9.6,-td/2-1],[tw+2,1,td+2],m['trim'])])
  if 'beard' in ex:add(b,'head',[c([-hs_/2+.5,top-4,-hs_/2-1.8],[hs_-1,6,2],m['bone'])])
  if 'wings' in ex or 'wings4' in ex:
   for side,s in (('l',-1),('r',1)):
    cs=[c([s*2-(14 if s<0 else 0),top-6,td/2+1],[14,4,1],m['accent']),c([s*6-(12 if s<0 else 0),top-14,td/2+1.2],[12,8,.8],m['glow' if 'glowwing' in ex else 'accent'])]
    if 'wings4' in ex:cs+=[c([s*3-(10 if s<0 else 0),top-20,td/2+1.4],[10,6,.8],m['accent'])]
    b.append(bone('wing_'+side,[s*2,top-4,td/2+1],cs,'body'))
  if 'orbit' in ex:b.append(bone('orbit',[0,top-4,0],[c([-tw/2-8,top-6,-1],[2.4,2.4,2.4],m['glow']),c([tw/2+6,top-2,-1],[2.4,2.4,2.4],m['glow']),c([-1,top-8,td/2+6],[2.4,2.4,2.4],m['glow']),c([-1,top,-td/2-8],[2.4,2.4,2.4],m['glow'])],'body'))
  if 'gears' in ex:b.append(bone('orbit',[0,top-6,td/2+2],[c([-7,top-13,td/2+2],[14,14,1.4],m['trim']),c([-2,top-8,td/2+2.2],[4,4,1.6],m['glow']),c([-9,top-7.5,td/2+2],[18,3,1.2],m['trim']),c([-1.5,top-15,td/2+2],[3,18,1.2],m['trim'])],'body'))
  if 'blades' in ex:b.append(bone('orbit',[0,top+2,td/2+3],[c([-16,top+1,td/2+3],[32,2,1],m['wood']),c([-1,top-14,td/2+3],[2,32,1],m['wood']),c([-15,top+1.2,td/2+3.2],[12,4,.6],m['bone']),c([3,top-1,td/2+3.2],[12,4,.6],m['bone'])],'body'))
  if 'tentacles' in ex:
   for k,(x,z) in enumerate(((-tw/2,-td/2),(tw/2-2,-td/2),(-tw/2,td/2-2),(tw/2-2,td/2-2))):
    b.append(bone(f'tent_{k}',[x+1,hip,z+1],[c([x,hip-8,z],[2,8,2],m['accent']),c([x+.3,hip-14,z+.3],[1.4,6,1.4],m['glow'])],'body'))
  if 'crystals' in ex:add(b,'body',[c([-tw/2-2,top-3,-1],[3,6,3],m['glow']),c([tw/2-1,top-1,-2],[3,8,3],m['glow']),c([-2,top-4,td/2],[3,5,3],m['glow'])])
  if 'tail' in ex:b.append(bone('tail',[0,hip+1,td/2],[c([-1.5,hip-1,td/2],[3,3,10],m['main']),c([-1,hip-6,td/2+9],[2,6,2],m['accent'])],'body'))
  if 'fins' in ex:add(b,'body',[c([-tw/2-3,top-10,-1],[3,10,2],m['glow']),c([tw/2,top-10,-1],[3,10,2],m['glow'])])
 else:
  if 'wings' in ex:
   for side,s in (('l',-1),('r',1)):
    b.append(bone('wing_'+side,[s*6,28,-6],[c([s*6-(18 if s<0 else 0),27,-8],[18,2,2],m['trim']),c([s*14-(14 if s<0 else 0),27,-6],[14,1,16],m['accent']),c([s*22-(2 if s<0 else 0),20,-8],[2,8,2],m['trim'])],'body'))
 return b,H

# ---- 48 体の定義 -------------------------------------------------------------
# 材質の型：metal/gold/cloth/stone/glow/fur/leather/bone/dark/wood（build_keeper_art.paint の描き方）
def pal(main,second,trim,skin,glow,accent,metal=((150,156,166),'metal'),wood=((92,68,46),'wood'),bone_=((230,222,196),'bone')):
 return {'main':main,'second':second,'trim':trim,'skin':skin,'glow':glow,'accent':accent,'metal':metal,'wood':wood,'bone':bone_}
M=lambda rgb,style:(rgb,style)
# id, 名前, 英名, 体, 頭, 武器, 左手, 飾り, 材質, 描画の大きさ, 体力, 攻撃, 速さ, 当たり(幅,高さ), 卵の色
LORDS=[
 ('天風城の覇王','Tempest Citadel Overlord',dict(body='knight',head='crown',weapon='greatsword',off='shield',extra=('cape',)),pal(M((122,128,140),'metal'),M((70,76,88),'metal'),M((214,176,90),'gold'),M((190,170,150),'fur'),M((255,214,120),'glow'),M((40,90,160),'cloth')),1.9,2600,10,.2,(1.5,4.4)),
 ('風車塔の機巧主','Windmill Artificer',dict(body='construct',head='rod',weapon='hammer',extra=('blades',)),pal(M((176,116,72),'metal'),M((92,70,52),'wood'),M((206,170,96),'gold'),M((150,104,70),'metal'),M((150,230,255),'glow'),M((236,232,220),'cloth')),1.8,2400,9,.19,(1.6,4.2)),
 ('巨人王','Giant King',dict(body='giant',head='crown',weapon='club',extra=('beard',)),pal(M((136,132,120),'stone'),M((96,92,84),'stone'),M((210,170,80),'gold'),M((150,146,132),'stone'),M((120,230,200),'glow'),M((90,120,60),'fur')),1.7,3600,12,.15,(2.6,6.0)),
 ('千年樹の森王','Millennial Tree King',dict(body='giant',head='antlers',weapon='staff',extra=('crystals',)),pal(M((96,70,46),'wood'),M((70,52,34),'wood'),M((90,150,60),'fur'),M((120,90,60),'wood'),M((190,255,120),'glow'),M((70,130,50),'fur')),1.6,3300,10,.15,(2.4,5.6)),
 ('苔衣の大司教','Moss-Robed Archbishop',dict(body='robe',head='mitre',weapon='staff',off='book',extra=('cape','orbit')),pal(M((92,118,70),'cloth'),M((60,80,48),'cloth'),M((214,190,110),'gold'),M((200,184,160),'fur'),M((170,255,140),'glow'),M((40,60,36),'cloth')),2.0,2300,8,.2,(1.2,4.4)),
 ('迷宮の霧鹿王','Mist Stag King of the Maze',dict(body='beast',head='antlers',weapon='spear',extra=('cape',)),pal(M((150,140,128),'fur'),M((96,88,80),'fur'),M((200,196,186),'bone'),M((170,160,146),'fur'),M((200,230,255),'glow'),M((110,130,140),'cloth')),1.9,2700,10,.24,(1.4,4.4)),
 ('甦りし太陽王','Risen Sun Pharaoh',dict(body='slim',head='nemes',weapon='scepter',off='orb',extra=('cape',)),pal(M((214,204,170),'cloth'),M((170,150,110),'cloth'),M((232,186,70),'gold'),M((150,130,96),'leather'),M((90,210,230),'glow'),M((40,70,150),'cloth')),2.2,2500,9,.21,(1.2,4.6)),
 ('砂海の獅子神','Lion God of the Sand Sea',dict(body='beast',head='mane',weapon='spear',off='shield'),pal(M((210,160,90),'fur'),M((150,100,50),'leather'),M((232,186,70),'gold'),M((220,170,100),'fur'),M((255,200,90),'glow'),M((150,80,40),'fur')),1.9,2800,11,.24,(1.5,4.4)),
 ('蜃気楼の双子神','Mirage Twin Gods',dict(body='slim',head='mask',weapon='scythe',extra=('fins','orbit')),pal(M((240,214,170),'cloth'),M((200,120,90),'cloth'),M((232,186,70),'gold'),M((230,200,160),'fur'),M((255,150,210),'glow'),M((255,180,120),'glow')),2.1,2300,9,.26,(1.2,4.4)),
 ('氷晶の女帝','Crystal Ice Empress',dict(body='robe',head='crystal',weapon='staff',off='orb',extra=('cape',)),pal(M((170,210,240),'cloth'),M((110,160,210),'cloth'),M((236,240,250),'metal'),M((220,230,240),'fur'),M((160,240,255),'glow'),M((60,110,170),'cloth')),2.0,2600,9,.2,(1.2,4.4)),
 ('甦りし氷骨竜','Risen Frost Bone Dragon',dict(body='quad',head='skull',extra=('wings',)),pal(M((220,226,230),'bone'),M((180,190,200),'bone'),M((140,200,230),'metal'),M((214,220,224),'bone'),M((120,220,255),'glow'),M((150,200,230),'glow')),2.0,3600,12,.22,(3.0,3.6)),
 ('霜塔の大魔導','Frost Spire Archmage',dict(body='robe',head='hat',weapon='staff',off='orb',extra=('orbit','beard')),pal(M((70,96,160),'cloth'),M((40,60,110),'cloth'),M((200,220,240),'metal'),M((210,200,190),'fur'),M((170,230,255),'glow'),M((230,240,255),'cloth')),2.0,2300,8,.2,(1.2,4.4)),
 ('雷鳴砦の将軍','Thunder Fort General',dict(body='knight',head='horned',weapon='halberd',off='shield',extra=('cape',)),pal(M((72,76,96),'metal'),M((46,48,62),'metal'),M((214,190,90),'gold'),M((150,140,140),'fur'),M((255,240,120),'glow'),M((150,40,50),'cloth')),1.9,2800,11,.2,(1.5,4.4)),
 ('避雷塔の雷神機','Lightning Tower Thunder Engine',dict(body='construct',head='rod',weapon='hammer',extra=('orbit','fins')),pal(M((190,112,72),'metal'),M((86,170,150),'metal'),M((214,170,96),'gold'),M((150,100,70),'metal'),M((255,250,140),'glow'),M((90,200,255),'glow')),1.9,2700,10,.19,(1.6,4.4)),
 ('黒鉄の鍛冶王','Black Iron Forge King',dict(body='dwarf',head='helm',weapon='hammer',extra=('beard','coat')),pal(M((60,60,66),'metal'),M((110,74,50),'leather'),M((200,120,60),'metal'),M((180,130,100),'fur'),M((255,130,50),'glow'),M((150,60,30),'leather')),2.0,3000,12,.18,(1.8,3.6)),
 ('深淵の司祭長','Abyss High Priest',dict(body='robe',head='hood',weapon='staff',extra=('tentacles','orbit')),pal(M((40,32,56),'dark'),M((24,20,34),'dark'),M((150,90,210),'glow'),M((70,60,90),'dark'),M((190,110,255),'glow'),M((90,50,130),'dark')),2.1,2400,9,.2,(1.2,4.6)),
 ('晶脈の坑夫王','Crystal Vein Miner King',dict(body='dwarf',head='crystal',weapon='pick',off='lantern',extra=('beard','crystals')),pal(M((110,90,70),'leather'),M((80,70,60),'leather'),M((170,130,210),'metal'),M((190,150,120),'fur'),M((200,150,255),'glow'),M((70,60,80),'stone')),2.0,2900,11,.19,(1.8,3.6)),
 ('茸の大王','Great Mushroom King',dict(body='giant',head='cap',weapon='scepter',extra=('cape',)),pal(M((220,214,196),'fur'),M((170,150,130),'fur'),M((232,186,70),'gold'),M((230,224,206),'fur'),M((255,230,140),'glow'),M((180,50,40),'fur')),1.6,3400,11,.15,(2.4,5.6)),
 ('浮遊城の天騎士王','Sky Knight King',dict(body='knight',head='plume',weapon='lance',off='shield',extra=('wings','glowwing')),pal(M((230,230,236),'metal'),M((170,180,200),'metal'),M((232,196,90),'gold'),M((210,200,190),'fur'),M((255,240,180),'glow'),M((90,150,230),'cloth')),1.9,2700,10,.23,(1.5,4.4)),
 ('雲海の大天使','Cloud Sea Archangel',dict(body='slim',head='halo',weapon='greatsword',extra=('wings4','glowwing')),pal(M((240,240,236),'cloth'),M((200,210,226),'cloth'),M((232,196,90),'gold'),M((236,220,206),'fur'),M((255,244,170),'glow'),M((236,240,250),'cloth')),2.1,2500,10,.24,(1.2,4.6)),
 ('天空艦の提督','Skyship Admiral',dict(body='knight',head='tricorne',weapon='cutlass',off='lantern',extra=('coat','beard')),pal(M((40,60,110),'cloth'),M((30,30,36),'leather'),M((214,176,90),'gold'),M((200,160,130),'fur'),M((255,210,120),'glow'),M((150,40,40),'cloth')),1.9,2600,10,.22,(1.5,4.4)),
 ('大時計の刻守','Great Clock Timekeeper',dict(body='slim',head='clock',weapon='scythe',extra=('cape','gears')),pal(M((60,56,70),'cloth'),M((40,36,46),'cloth'),M((214,170,96),'gold'),M((150,150,160),'metal'),M((240,236,200),'glow'),M((120,40,60),'cloth')),2.1,2500,10,.24,(1.2,4.6)),
 ('歯車殿の大機神','Gearhall Machine God',dict(body='giant',head='helm',weapon='hammer',extra=('gears','orbit')),pal(M((190,112,72),'metal'),M((120,80,56),'metal'),M((214,170,96),'gold'),M((150,100,70),'metal'),M((120,255,220),'glow'),M((86,170,150),'metal')),1.6,3600,12,.15,(2.4,5.6)),
 ('回廊の無限者','The Endless of the Corridor',dict(body='slim',head='mask',weapon='scythe',off='orb',extra=('tentacles','orbit','cape')),pal(M((30,28,40),'dark'),M((50,44,64),'dark'),M((180,160,220),'metal'),M((60,56,80),'dark'),M((210,170,255),'glow'),M((70,50,100),'dark')),2.2,2500,10,.25,(1.2,4.6)),
]
GUARDS=[
 ('城塞の重装兵','Citadel Heavy Guard',dict(body='knight',head='helm',weapon='sword',off='shield'),pal(M((122,128,140),'metal'),M((70,76,88),'metal'),M((214,176,90),'gold'),M((190,170,150),'fur'),M((255,214,120),'glow'),M((40,90,160),'cloth')),1.1,90,6,.25,(.9,2.6)),
 ('風切りの槍兵','Windcutter Spearman',dict(body='slim',head='plume',weapon='spear',extra=('cape',)),pal(M((150,140,120),'leather'),M((100,90,70),'leather'),M((206,170,96),'gold'),M((200,170,140),'fur'),M((150,230,255),'glow'),M((236,232,220),'cloth')),1.1,70,6,.29,(.8,2.4)),
 ('巨石の番人','Megalith Warden',dict(body='construct',head='helm',weapon='club'),pal(M((136,132,120),'stone'),M((96,92,84),'stone'),M((90,120,60),'fur'),M((150,146,132),'stone'),M((120,230,200),'glow'),M((90,120,60),'fur')),1.2,110,7,.22,(1.1,2.8)),
 ('樹上の守り人','Treetop Warden',dict(body='slim',head='hood',weapon='bow',extra=('cape',)),pal(M((70,110,60),'cloth'),M((96,70,46),'leather'),M((150,120,70),'leather'),M((190,150,120),'fur'),M((190,255,120),'glow'),M((50,90,40),'cloth')),1.0,65,5,.3,(.7,2.2)),
 ('苔むす聖騎士','Mossy Paladin',dict(body='knight',head='helm',weapon='sword',off='shield',extra=('cape',)),pal(M((110,124,100),'metal'),M((70,90,60),'metal'),M((214,190,110),'gold'),M((200,184,160),'fur'),M((170,255,140),'glow'),M((60,90,50),'cloth')),1.1,95,6,.25,(.9,2.6)),
 ('迷い霧の狩人','Mistlost Hunter',dict(body='beast',head='antlers',weapon='axe'),pal(M((150,140,128),'fur'),M((96,88,80),'fur'),M((200,196,186),'bone'),M((170,160,146),'fur'),M((200,230,255),'glow'),M((110,130,140),'cloth')),1.0,80,6,.3,(.9,2.4)),
 ('包帯の墓守','Bandaged Tomb Keeper',dict(body='slim',head='nemes',weapon='axe'),pal(M((214,204,170),'cloth'),M((170,150,110),'cloth'),M((232,186,70),'gold'),M((200,190,160),'cloth'),M((90,210,230),'glow'),M((40,70,150),'cloth')),1.1,75,6,.24,(.8,2.4)),
 ('神殿の砂槍兵','Temple Sand Spearman',dict(body='knight',head='helm',weapon='spear',off='shield'),pal(M((200,160,100),'leather'),M((150,100,50),'leather'),M((232,186,70),'gold'),M((190,140,100),'fur'),M((255,200,90),'glow'),M((150,80,40),'cloth')),1.1,85,6,.27,(.9,2.5)),
 ('陽炎の幻兵','Heat Haze Phantom',dict(body='slim',head='mask',weapon='cutlass',extra=('fins',)),pal(M((240,214,170),'cloth'),M((200,120,90),'cloth'),M((232,186,70),'gold'),M((230,200,160),'fur'),M((255,150,210),'glow'),M((255,180,120),'glow')),1.0,60,6,.32,(.7,2.3)),
 ('氷晶の近衛','Crystal Royal Guard',dict(body='knight',head='crystal',weapon='halberd',off='shield'),pal(M((170,210,240),'metal'),M((110,160,210),'metal'),M((236,240,250),'metal'),M((220,230,240),'fur'),M((160,240,255),'glow'),M((60,110,170),'cloth')),1.1,90,6,.25,(.9,2.6)),
 ('霜骨の徒','Frostbone Thrall',dict(body='slim',head='skull',weapon='sword'),pal(M((220,226,230),'bone'),M((180,190,200),'bone'),M((140,200,230),'metal'),M((214,220,224),'bone'),M((120,220,255),'glow'),M((150,200,230),'glow')),1.0,60,6,.3,(.7,2.3)),
 ('霜の見習い術士','Frost Apprentice',dict(body='robe',head='hat',weapon='staff'),pal(M((70,96,160),'cloth'),M((40,60,110),'cloth'),M((200,220,240),'metal'),M((210,200,190),'fur'),M((170,230,255),'glow'),M((230,240,255),'cloth')),1.0,55,5,.26,(.7,2.4)),
 ('雷槍の砦兵','Thunder Lance Soldier',dict(body='knight',head='horned',weapon='spear',off='shield'),pal(M((72,76,96),'metal'),M((46,48,62),'metal'),M((214,190,90),'gold'),M((150,140,140),'fur'),M((255,240,120),'glow'),M((150,40,50),'cloth')),1.1,90,6,.27,(.9,2.6)),
 ('雷の小機兵','Thunder Drone',dict(body='construct',head='rod',weapon='hammer'),pal(M((190,112,72),'metal'),M((86,170,150),'metal'),M((214,170,96),'gold'),M((150,100,70),'metal'),M((255,250,140),'glow'),M((90,200,255),'glow')),.9,70,6,.28,(.8,2.0)),
 ('工廠の鉄人形','Foundry Iron Doll',dict(body='construct',head='helm',weapon='club'),pal(M((60,60,66),'metal'),M((110,74,50),'leather'),M((200,120,60),'metal'),M((80,80,86),'metal'),M((255,130,50),'glow'),M((150,60,30),'leather')),1.1,110,7,.22,(1.0,2.6)),
 ('深淵の信徒','Abyss Cultist',dict(body='robe',head='hood',weapon='scythe',extra=('tentacles',)),pal(M((40,32,56),'dark'),M((24,20,34),'dark'),M((150,90,210),'glow'),M((70,60,90),'dark'),M((190,110,255),'glow'),M((90,50,130),'dark')),1.0,65,6,.28,(.7,2.4)),
 ('晶をまとう坑夫','Crystal-Clad Miner',dict(body='dwarf',head='crystal',weapon='pick',off='lantern'),pal(M((110,90,70),'leather'),M((80,70,60),'leather'),M((170,130,210),'metal'),M((190,150,120),'fur'),M((200,150,255),'glow'),M((70,60,80),'stone')),1.0,85,6,.26,(.9,1.8)),
 ('茸の兵隊','Mushroom Trooper',dict(body='dwarf',head='cap',weapon='spear'),pal(M((220,214,196),'fur'),M((170,150,130),'fur'),M((232,186,70),'gold'),M((230,224,206),'fur'),M((255,230,140),'glow'),M((180,50,40),'fur')),1.0,70,5,.27,(.9,2.0)),
 ('天空の衛兵','Sky Sentinel',dict(body='knight',head='plume',weapon='spear',off='shield',extra=('wings',)),pal(M((230,230,236),'metal'),M((170,180,200),'metal'),M((232,196,90),'gold'),M((210,200,190),'fur'),M((255,240,180),'glow'),M((90,150,230),'cloth')),1.1,85,6,.28,(.9,2.6)),
 ('雲の神官兵','Cloud Temple Acolyte',dict(body='robe',head='halo',weapon='staff',off='book'),pal(M((240,240,236),'cloth'),M((200,210,226),'cloth'),M((232,196,90),'gold'),M((236,220,206),'fur'),M((255,244,170),'glow'),M((236,240,250),'cloth')),1.0,60,5,.27,(.7,2.4)),
 ('空賊の切り込み兵','Sky Pirate Boarder',dict(body='slim',head='tricorne',weapon='cutlass',off='lantern',extra=('coat',)),pal(M((120,40,40),'cloth'),M((40,36,36),'leather'),M((214,176,90),'gold'),M((200,160,130),'fur'),M((255,210,120),'glow'),M((40,60,110),'cloth')),1.0,70,6,.31,(.7,2.3)),
 ('秒針の衛兵','Second-Hand Guard',dict(body='knight',head='clock',weapon='halberd'),pal(M((60,56,70),'metal'),M((40,36,46),'metal'),M((214,170,96),'gold'),M((150,150,160),'metal'),M((240,236,200),'glow'),M((120,40,60),'cloth')),1.1,85,6,.26,(.9,2.6)),
 ('歯車の自動兵','Gear Automaton',dict(body='construct',head='helm',weapon='sword',extra=('gears',)),pal(M((190,112,72),'metal'),M((120,80,56),'metal'),M((214,170,96),'gold'),M((150,100,70),'metal'),M((120,255,220),'glow'),M((86,170,150),'metal')),1.0,95,6,.24,(.9,2.4)),
 ('回廊の影兵','Corridor Shadow',dict(body='slim',head='mask',weapon='cutlass',extra=('cape',)),pal(M((30,28,40),'dark'),M((50,44,64),'dark'),M((180,160,220),'metal'),M((60,56,80),'dark'),M((210,170,255),'glow'),M((70,50,100),'dark')),1.0,60,6,.33,(.7,2.3)),
]
assert len(LORDS)==24 and len(GUARDS)==24
SKILLS=['slam','charge','summon','vortex','beam','barrage','quake','slam','meteor','summon','nova','vortex','beam','nova','summon','blink','charge','quake','meteor','summon','beam',
 'barrage','quake','vortex','beam','barrage','guard']  # 参照用（台本 realm_titans.js の TITAN_TYPES が正）

SIZE=1024
def fits(model,density):
 x=y=3;row=0
 for b in model['bones']:
  for cube in b['cubes']:
   for a,bb in face_sizes(cube).values():
    w=max(5,round(a*density));h=max(5,round(bb*density))
    if x+w+3>SIZE:x=3;y+=row;row=0
    if y+h+3>SIZE:return False
    x+=w+3;row=max(row,h+3)
 return True
def bake(name,design,paint,top=12):
 """帳面（UV）に詰めて描く。大きな主も入るように、密度は 12 から 3 まで下げてよい。"""
 bones=copy.deepcopy(design)
 model={'description':{'identifier':f'geometry.hakkai.{name}','texture_width':SIZE,'texture_height':SIZE,'visible_bounds_width':3,'visible_bounds_height':3,'visible_bounds_offset':[0,1,0]},'bones':bones}
 density=next((d for d in range(top,2,-1) if fits(model,d)),None)
 if density is None:raise ValueError('UV atlas overflow '+name)
 atlas=Image.new('RGBA',(SIZE,SIZE),(0,0,0,0));x=y=3;row=0
 for b in bones:
  for ci,cube in enumerate(b['cubes']):
   mat=cube.pop('material');uv={}
   for face,(a,bb) in face_sizes(cube).items():
    w=max(5,round(a*density));h=max(5,round(bb*density))
    if x+w+3>SIZE:x=3;y+=row;row=0
    uv[face]={'uv':[x,y],'uv_size':[w,h]}
    paste_with_gutter(atlas,paint(mat,w,h,f'{name}/{b["name"]}/{ci}/{face}',face,b['name'],ci),x,y)
    x+=w+3;row=max(row,h+3)
   cube['uv']=uv
 # 使っていない所まで切り詰める（ファイルを小さく）
 used=max(64,1<<(y+row).bit_length()) if y+row<SIZE else SIZE
 model['description']['texture_height']=used;atlas=atlas.crop((0,0,SIZE,used))
 buf=io.BytesIO();atlas.save(buf,'PNG',optimize=True)
 return {'format_version':'1.12.0','minecraft:geometry':[model]},buf.getvalue()

def mats_of(prefix,p):
 out={}
 for k,v in p.items():out[f'{prefix}_{k}']=v
 return out

def hexrgb(rgb):return '#%02x%02x%02x'%tuple(rgb)

def anim(A,design,big,heavy):
 """待機・歩き・溜め・一撃・接触・詠唱（ボーン名は共通）。飾りのボーンは detail で動く。"""
 names={b['name'] for b in design};has=lambda n:n in names
 sp='2.2' if big else '3.2'
 idle={'body':{'position':[0,'math.sin(query.anim_time*120)*0.4',0]},'head':{'rotation':['math.sin(query.anim_time*60)*3','math.sin(query.anim_time*40)*6',0]},
  'arm_l':{'rotation':['math.sin(query.anim_time*120)*3',0,'-3-math.sin(query.anim_time*120)*2']},'arm_r':{'rotation':['-math.sin(query.anim_time*120)*3',0,'3+math.sin(query.anim_time*120)*2']}}
 detail={}
 if has('orbit'):detail['orbit']={'rotation':[0,'query.life_time*90',0],'position':[0,'math.sin(query.life_time*150)*0.8',0]}
 if has('cape'):detail['cape']={'rotation':['8+math.sin(query.life_time*140)*4+query.modified_move_speed*40',0,0]}
 if has('halo'):detail['halo']={'rotation':[0,0,'query.life_time*45']}
 if has('tail'):detail['tail']={'rotation':['math.sin(query.life_time*120)*6','math.sin(query.life_time*90)*14',0]}
 for s in ('l','r'):
  if has('wing_'+s):detail['wing_'+s]={'rotation':[0,f"{'-' if s=='l' else ''}(20+math.sin(query.life_time*200)*18)",0]}
 for k in range(4):
  if has(f'tent_{k}'):detail[f'tent_{k}']={'rotation':[f'math.sin(query.life_time*160+{k*90})*16',0,f'math.cos(query.life_time*130+{k*90})*12']}
 if has('offhand'):detail['offhand']={'position':[0,'math.sin(query.life_time*100)*0.3',0]}
 walk={'leg_l':{'rotation':[f'math.sin(query.anim_time*360*{sp}/3.2)*26',0,0]},'leg_r':{'rotation':[f'-math.sin(query.anim_time*360*{sp}/3.2)*26',0,0]},
  'arm_l':{'rotation':[f'-math.sin(query.anim_time*360*{sp}/3.2)*20',0,-4]},'arm_r':{'rotation':[f'math.sin(query.anim_time*360*{sp}/3.2)*20',0,4]},
  'body':{'position':[0,f'math.abs(math.cos(query.anim_time*360*{sp}/3.2))*0.8',0],'rotation':[4,f'math.sin(query.anim_time*360*{sp}/3.2)*4',0]}}
 raise_=-165 if heavy else -120
 windup={'arm_r':{'rotation':{'0.0':[0,0,0],'0.45':[raise_,10,8]}},'body':{'rotation':{'0.0':[0,0,0],'0.45':[-12,-14,0]}},'head':{'rotation':{'0.0':[0,0,0],'0.45':[-8,0,0]}}}
 if heavy:windup['arm_l']={'rotation':{'0.0':[0,0,0],'0.45':[raise_,-10,-8]}}
 strike={'arm_r':{'rotation':{'0.0':[raise_,10,8],'0.12':[30,0,0],'0.3':[20,0,0],'0.55':[0,0,0]}},'body':{'rotation':{'0.0':[-12,-14,0],'0.12':[18,10,0],'0.55':[0,0,0]},'position':{'0.0':[0,0,0],'0.12':[0,-1.5,-1],'0.55':[0,0,0]}}}
 if heavy:strike['arm_l']={'rotation':{'0.0':[raise_,-10,-8],'0.12':[30,0,0],'0.55':[0,0,0]}}
 contact={'arm_r':{'rotation':{'0.0':[0,0,0],'0.1':[-95,-20,0],'0.22':[15,10,0],'0.4':[0,0,0]}},'body':{'rotation':{'0.0':[0,0,0],'0.1':[-4,-18,0],'0.22':[6,14,0],'0.4':[0,0,0]}}}
 cw={'arm_l':{'rotation':{'0.0':[0,0,0],'0.5':[-160,0,-24]}},'arm_r':{'rotation':{'0.0':[0,0,0],'0.5':[-160,0,24]}},'body':{'rotation':{'0.0':[0,0,0],'0.5':[-8,0,0]},'position':{'0.0':[0,0,0],'0.5':[0,1.5,0]}},'head':{'rotation':{'0.0':[0,0,0],'0.5':[-18,0,0]}}}
 cs={'arm_l':{'rotation':{'0.0':[-160,0,-24],'0.15':[-80,0,-40],'0.5':[0,0,0]}},'arm_r':{'rotation':{'0.0':[-160,0,24],'0.15':[-80,0,40],'0.5':[0,0,0]}},'body':{'rotation':{'0.0':[-8,0,0],'0.15':[10,0,0],'0.5':[0,0,0]},'position':{'0.0':[0,1.5,0],'0.5':[0,0,0]}}}
 for s in ('l','r'):
  if has('wing_'+s):
   sg='-' if s=='l' else ''
   cw['wing_'+s]={'rotation':{'0.0':[0,0,0],'0.5':[0,float(sg+'50'),0]}};cs['wing_'+s]={'rotation':{'0.0':[0,float(sg+'50'),0],'0.15':[0,float(sg+'5'),0],'0.5':[0,0,0]}}
 if has('orbit'):
  cw['orbit']={'scale':{'0.0':[1,1,1],'0.5':[1.5,1.5,1.5]}};cs['orbit']={'scale':{'0.0':[1.5,1.5,1.5],'0.15':[2,.6,2],'0.5':[1,1,1]}}
 return {f'{A}.idle':{'loop':True,'animation_length':3,'bones':idle},f'{A}.detail':{'loop':True,'bones':detail or {'body':{'position':[0,0,0]}}},
  f'{A}.walk':{'loop':True,'animation_length':1,'bones':walk},
  f'{A}_windup':{'animation_length':.5,'override_previous_animation':False,'hold_on_last_frame':True,'bones':windup},
  f'{A}_strike':{'animation_length':.55,'bones':strike},f'{A}_contact':{'animation_length':.4,'bones':contact},
  f'{A}_cast_windup':{'animation_length':.5,'hold_on_last_frame':True,'bones':cw},f'{A}_cast_strike':{'animation_length':.5,'bones':cs}}

def client(eid,A,scale,egg):
 return {'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':f'hakkai:{eid}','materials':{'default':'entity_alphatest'},
  'textures':{'default':f'textures/entity/{eid}'},'geometry':{'default':f'geometry.hakkai.{eid}'},'render_controllers':['controller.render.hakkai.beast'],
  'animations':{'idle':f'{A}.idle','walk':f'{A}.walk','detail':f'{A}.detail','creature_windup':f'{A}_windup','creature_strike':f'{A}_strike',
   'keeper_cast_windup':f'{A}_cast_windup','keeper_cast_strike':f'{A}_cast_strike','native_contact':f'{A}_contact'},
  'scripts':{'scale':str(scale),'animate':[{'idle':'query.modified_move_speed <= 0.01'},{'walk':'query.modified_move_speed > 0.01'},'detail']},
  'spawn_egg':{'base_color':egg[0],'overlay_color':egg[1]}}}}

def behavior(eid,name,hp,dmg,speed,wh,lord):
 w,h=wh
 comps={'minecraft:type_family':{'family':['monster','mob','hakkai_boss','hakkai_titan'] if lord else ['monster','mob','hakkai_titan_guard']},
  'minecraft:health':{'value':hp,'max':hp},'minecraft:attack':{'damage':dmg},'minecraft:collision_box':{'width':w,'height':h},
  'minecraft:physics':{},'minecraft:movement':{'value':speed},'minecraft:movement.basic':{},'minecraft:jump.static':{},
  'minecraft:navigation.walk':{'avoid_water':True,'avoid_damage_blocks':True,'can_open_doors':True},
  'minecraft:knockback_resistance':{'value':1.0 if lord else .5},'minecraft:pushable':{'is_pushable':not lord,'is_pushable_by_piston':not lord},
  'minecraft:loot':{'table':f'loot_tables/hakkai/entities/{eid}.json'},
  'minecraft:behavior.float':{'priority':0},'minecraft:behavior.hurt_by_target':{'priority':1},
  'minecraft:behavior.nearest_attackable_target':{'priority':2,'must_see':True,'entity_types':[{'filters':{'test':'is_family','subject':'other','value':'player'},'max_dist':24 if lord else 18}]},
  'minecraft:behavior.melee_attack':{'priority':3,'speed_multiplier':1.2,'cooldown_time':.8 if lord else 1.0,'track_target':True},
  'minecraft:behavior.random_stroll':{'priority':6,'speed_multiplier':.6,'xz_dist':6},
  'minecraft:behavior.look_at_player':{'priority':7,'look_distance':16,'probability':.1},'minecraft:behavior.random_look_around':{'priority':8},
  'minecraft:nameable':{},
  'minecraft:damage_sensor':{'triggers':[{'cause':'fall','deals_damage':'no'},{'cause':'drowning','deals_damage':'no'},{'cause':'suffocation','deals_damage':'no'}] if lord else [{'cause':'fall','deals_damage':'no'}]},
  'minecraft:experience_reward':experience_reward(eid)}
 if lord:comps['minecraft:boss']={'name':name,'hud_range':48,'should_darken_sky':False};comps['minecraft:persistent']={}
 else:comps['minecraft:despawn']={'despawn_from_distance':{'min_distance':48,'max_distance':96}}
 return {'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':f'hakkai:{eid}','is_spawnable':True,'is_summonable':True},'components':comps}}

def pool(name,lo,hi,chance=None):
 p={'rolls':1,'entries':[{'type':'item','name':name,'functions':[{'function':'set_count','count':{'min':lo,'max':hi}}]}]}
 if chance:p['conditions']=[{'condition':'random_chance','chance':chance}]
 return p
def loot(i,lord):
 shard=(i*7)%20
 if lord:return {'pools':[pool(f'hakkai:shard_{shard}',3,6),pool(f'hakkai:shard_{(shard+9)%20}',2,4),pool('minecraft:diamond',2,4),pool('minecraft:emerald',4,8),
  pool('minecraft:golden_apple',1,2),pool('minecraft:enchanted_golden_apple',1,1,.25),pool('minecraft:netherite_scrap',1,2,.4)]}
 return {'pools':[pool(f'hakkai:shard_{shard}',0,2),pool('minecraft:iron_ingot',1,2,.4),pool('minecraft:emerald',1,1,.15),pool('minecraft:golden_apple',1,1,.03)]}

def entries():
 for i,row in enumerate(LORDS):yield ('titan_lord',i,row,True)
 for i,row in enumerate(GUARDS):yield ('titan_guard',i,row,False)

def build():
 out={};anims={}
 for kind,i,row,lord in entries():
  name,en,spec,p,scale,hp,dmg,speed,wh=row
  eid=f'{kind}_{i}';prefix=('L' if lord else 'G')+str(i)
  m={k:f'{prefix}_{k}' for k in p};K.MATS.update(mats_of(prefix,p));K.EYES[f'{prefix}_skin']=p['glow'][0]
  design,_=figure(spec,m)
  obj,png=bake(eid,design,K.paint,12 if lord else 7)
  geo=RP/f'models/entity/{eid}.geo.json';vb=round(4*scale+(3 if spec['body'] in('giant','quad') else 1),1)
  obj['minecraft:geometry'][0]['description'].update(visible_bounds_width=vb,visible_bounds_height=vb,visible_bounds_offset=[0,vb/3,0])
  out[geo]=dump(obj);out[RP/f'textures/entity/{eid}.png']=png
  A=f'animation.hakkai.{eid}'
  anims.update(anim(A,figure(spec,m)[0],spec['body'] in('giant','quad'),spec.get('weapon') in('greatsword','axe','hammer','club','halberd','pick') or spec['body'] in('giant','quad')))
  out[RP/f'entity/{eid}.entity.json']=dump(client(eid,A,scale,(hexrgb(p['main'][0]),hexrgb(p['glow'][0]))))
  out[BP/f'entities/{eid}.json']=dump(behavior(eid,name,hp,dmg,speed,wh,lord))
  out[BP/f'loot_tables/hakkai/entities/{eid}.json']=dump(loot(i,lord))
 out[RP/'animations/titans.animation.json']=dump({'format_version':'1.8.0','animations':anims})
 return out

# 言語ファイル用（名前・卵）。build_titan_art.py --lang で表示する
def lang_lines(locale):
 out=[]
 for kind,i,row,lord in entries():
  name,en=row[0],row[1];n=name if locale=='ja_JP' else en
  out.append(f'entity.hakkai:{kind}_{i}.name={n}')
  out.append(f'item.spawn_egg.entity.hakkai:{kind}_{i}.name='+(f'{n}のスポーンエッグ' if locale=='ja_JP' else f'{n} Spawn Egg'))
 return out

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose exactly one of --write or --check')
 files=build()
 for path,data in files.items():
  if a.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit('Titan art stale: '+str(path))
 # 言語ファイル：主と配下の名前の行（まとめて差し替える）
 for loc in ('ja_JP','en_US'):
  lp=RP/f'texts/{loc}.lang';text=lp.read_text(encoding='utf8');lines=[l for l in text.split('\n') if not l.startswith(('entity.hakkai:titan_','item.spawn_egg.entity.hakkai:titan_'))]
  at=next((k for k,l in enumerate(lines) if l.startswith('item.hakkai:legend_')),len(lines))
  want='\n'.join(lines[:at]+lang_lines(loc)+lines[at:])
  if a.write:lp.write_text(want,encoding='utf8')
  elif text!=want:raise SystemExit('Titan lang stale: '+str(lp))
 print(f'24 titan lords + 24 guards: {len(files)} files + lang '+('written' if a.write else 'verified'))
if __name__=='__main__':main()
