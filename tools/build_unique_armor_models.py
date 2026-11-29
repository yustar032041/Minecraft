#!/usr/bin/env python3
"""Individually modeled 3D additions for the independently painted armor.

Every model keeps the existing player-bone hierarchy, UV atlas and armor
controller. The distinctive fins, crests, pauldrons, knee and toe plates are
static geometric detail, not physics or an animation change.
"""
import copy,json
from build_icon_matched_armor import RP,geometry,face_uv
from build_unique_armor_art import PARTS

PROFILES={'gear_090':'mist2','gear_091':'mist2','gear_092':'mist2','series_leggings_05':'mist2',
 'gear_170':'mist3','gear_171':'mist3','gear_172':'mist3','series_leggings_10':'mist3',
 'gear_106':'shadow','gear_107':'shadow','gear_108':'shadow','series_leggings_06':'shadow',
 'gear_122':'flame','gear_123':'flame','gear_124':'flame','series_leggings_07':'flame',
 'gear_138':'earth','gear_139':'earth','gear_140':'earth','series_leggings_08':'earth',
 'gear_154':'thunder','gear_155':'thunder','gear_156':'thunder','series_leggings_09':'thunder',
 'gear_026':'shadow1','gear_027':'shadow1'}

def piece(origin,size,region='trim',rotation=None,pivot=None):
 c={'origin':origin,'size':size,'uv':face_uv(region)}
 if rotation is not None:c.update(rotation=rotation,pivot=pivot)
 return c

def model(name):
 part=PARTS[name];style=PROFILES[name];g=copy.deepcopy(geometry(part));g['description']['identifier']=f'geometry.hakkai.armor_unique_{name}'
 bones={b['name']:b for b in g['bones']}
 if part=='helmet':
  head=bones['head']['cubes']
  if style=='mist2':
   for sign in (-1,1):
    head.append(piece([sign*4.8-.35,29,-1.1],[.7,4.2,2.2],'left' if sign<0 else 'right',[0,0,sign*22],[sign*4.8,29,-.1]))
    head.append(piece([sign*5.1-.25,30.6,-.6],[.5,3.2,1.2],'trim',[0,0,sign*34],[sign*5.1,30.6,0]))
   head.append(piece([-.45,33.7,-2.2],[.9,1.9,3.5]))
  elif style=='mist3':
   for x,h in [(-1.7,1.7),(-.8,2.5),(0,3.3),(.8,2.5),(1.7,1.7)]:head.append(piece([x-.28,33.3,-2.2],[.56,h,3.4]))
   for sign in (-1,1):head.append(piece([sign*4.6-.25,29,-1.3],[.5,5,2.5],'trim',[0,0,sign*14],[sign*4.6,29,0]))
  elif style=='earth':
   for x,h in [(-2,1.2),(-1,2),(0,2.8),(1,2),(2,1.2)]:head.append(piece([x-.4,33,-1.5],[.8,h,2.8],'trim'))
   head.append(piece([-1.1,31,-4.8],[2.2,2,.45],'detail'))
  elif style=='thunder':
   head.append(piece([-.45,33,-2.5],[.9,4.3,3.6],'detail',[0,0,-8],[0,33,0]))
   for sign in (-1,1):
    for i in range(2):head.append(piece([sign*(4.6+i*.55)-.3,29.2+i*.8,-.9],[.6,3.3-i*.5,1.8],'trim',[0,0,sign*(20+i*12)],[sign*4.6,29.2,0]))
  elif style=='shadow1':
   head.append(piece([-.55,33,-2.5],[1.1,2.2,3.6],'detail'))
   for sign in (-1,1):head.append(piece([sign*4.4-.4,30,-.9],[.8,3.1,1.8],'trim',[0,0,sign*48],[sign*4.4,30,0]))
  elif style=='shadow':
   for sign in (-1,1):
    head.append(piece([sign*4.2-.5,30,-.7],[1,3.6,1.4],'trim',[0,0,sign*38],[sign*4.2,30,0]))
    head.append(piece([sign*5.7-.34,32.6,-.45],[.68,3.5,.9],'detail',[0,0,-sign*20],[sign*5.7,32.6,0]))
   head.append(piece([-.7,32.5,-4.8],[1.4,1.5,.5],'detail'))
  else:
   for x,h,rot in [(-1.4,2.5,-16),(0,4,0),(1.4,2.5,16)]:head.append(piece([x-.4,33,-1.9],[.8,h,3.2],'trim',[0,0,rot],[x,33,0]))
   for sign in (-1,1):head.append(piece([sign*4.6-.45,29,-1],[.9,4,2],'detail',[0,0,sign*32],[sign*4.6,29,0]))
 elif part=='chest':
  body=bones['body']['cubes'];body.append(piece([-.85,19,-3.2],[1.7,2.1,.35],'detail'))
  body.append(piece([-3.2,23,-1.8],[6.4,.7,3.6],'trim'))
  for side,x,sign in [('rightArm',-8,-1),('leftArm',4,1)]:
   arm=bones[side]['cubes'];region='left' if sign<0 else 'right'
   if style=='earth':
    for i in range(2):arm.append(piece([x-.65+i*.25,21.8+i*.6,-2.9],[5.3-i*.45,.7,5.8],region,[0,0,sign*(4+i*5)],[x+2,22,0]))
   elif style=='thunder':
    for i in range(3):arm.append(piece([x+.3+i*1.1,22.2,-2.2],[.7,2.8-i*.5,4.3],region,[0,0,sign*(30+i*9)],[x+2,22,0]))
   elif style=='shadow1':
    for i in range(2):arm.append(piece([x+.3+i*1.3,22.4,-2.4],[.8,3-i*.5,4.6],region,[0,0,sign*(40+i*8)],[x+2,22,0]))
   elif style in ('mist2','mist3'):
    count=2 if style=='mist2' else 3
    for i in range(count):arm.append(piece([x-.55+i*.25,22.3+i*.45,-2.7],[5.1-i*.5,.45,5.4],region,[0,0,sign*(8+i*5)],[x+2,22.3,0]))
   else:
    count=3 if style=='shadow' else 2
    for i in range(count):arm.append(piece([x+.3+i*.9,22.3,-1.8],[.7,2.6-i*.45,3.4],region,[0,0,sign*(22+i*8)],[x+2,22.3,0]))
    if style=='flame':arm.append(piece([x-.5,21.5,-2.7],[5,1,5.4],'detail'))
 elif part=='leggings':
  for name_bone,x,sign in [('rightLeg',-3.9,-1),('leftLeg',-.1,1)]:
   leg=bones[name_bone]['cubes'];leg.append(piece([x+.8,7.3,-3.15],[2.4,2.6,.45],'detail'))
   leg.append(piece([x-.22,10,-2.35],[.55,2.6,4.7],'left' if sign<0 else 'right',[0,0,sign*(18 if style=='shadow' else 10)],[x+2,11,0]))
   if style=='mist3':leg.append(piece([x+1.5,4,-3.1],[1,3,.35],'trim'))
   if style=='shadow':leg.append(piece([x+3.55,8,-2.1],[.6,2,4.2],'trim',[0,0,sign*20],[x+2,10,0]))
   if style=='earth':
    leg.append(piece([x+.3,8,-3.35],[3.4,1.1,.5],'trim'))
    leg.append(piece([x+3.3,10,-2.3],[.7,2.1,4.6],'detail'))
   if style=='thunder':
    leg.append(piece([x+1.4,6,-3.4],[1.2,3.8,.5],'trim',[0,0,sign*16],[x+2,9,0]))
   if style=='flame':
    leg.append(piece([x+3.4,9,-2.5],[.8,3.2,5],'detail',[0,0,sign*23],[x+2,10,0]))
    leg.append(piece([x+1.45,7.8,-3.4],[1.1,1.6,.5],'trim'))
 elif part=='boots':
  for name_bone,x,sign in [('rightLeg',-3.9,-1),('leftLeg',-.1,1)]:
   leg=bones[name_bone]['cubes'];leg.append(piece([x-.3,5.6,-2.8],[4.6,.8,5.6],'trim'))
   leg.append(piece([x+.65,2.4,-3.18],[2.7,2.2,.4],'detail'))
   leg.append(piece([x+.5,.2,-3.8],[3,.7,.6],'toeleft' if sign<0 else 'toeright'))
   if style=='mist3':leg.append(piece([x+1.5,3.7,-3.3],[1,1.8,.4],'trim'))
   if style=='shadow':leg.append(piece([x+3.5,4,-2.2],[.65,2.4,4.4],'trim',[0,0,sign*20],[x+2,5,0]))
   if style=='earth':
    leg.append(piece([x+.3,3.4,-3.4],[3.4,1.1,.55],'trim'))
   if style=='thunder':
    leg.append(piece([x+1.5,2.5,-3.5],[1,3,.6],'detail',[0,0,sign*15],[x+2,5,0]))
   if style=='flame':
    leg.append(piece([x+3.5,4,-2.4],[.8,2.8,4.8],'detail',[0,0,sign*25],[x+2,5,0]))
    leg.append(piece([x+1.6,2.8,-3.4],[.8,1.7,.5],'trim'))
 return g

def bytes_(obj):return (json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode()
def apply_models(write=False):
 if set(PROFILES)!=set(PARTS):raise ValueError('each unique armor piece needs its own model profile')
 path=RP/'models/entity/hakkai_unique_wearable_armor.geo.json';data=bytes_({'format_version':'1.16.0','minecraft:geometry':[model(n) for n in PARTS]})
 if write:path.write_bytes(data)
 elif not path.exists() or path.read_bytes()!=data:raise ValueError(f'stale {path}')
 for name in PARTS:
  ap=RP/f'attachables/{name}.json';obj=json.loads(ap.read_text(encoding='utf8'));desc=obj['minecraft:attachable']['description'];expected=f'geometry.hakkai.armor_unique_{name}'
  if write:desc['geometry']['default']=expected;ap.write_bytes(bytes_(obj))
  elif desc['geometry']['default']!=expected:raise ValueError(f'wrong binding {name}')
