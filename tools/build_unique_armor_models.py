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
 'gear_026':'shadow1','gear_027':'shadow1','gear_028':'shadow1','series_leggings_01':'shadow1',
 'gear_042':'flame1','gear_043':'flame1','gear_044':'flame1','series_leggings_02':'flame1',
 'gear_058':'earth1','gear_059':'earth1','gear_060':'earth1','series_leggings_03':'earth1',
 'gear_010':'mist1','gear_011':'mist1','gear_012':'mist1','series_leggings_00':'mist1',
 'gear_074':'thunder1','gear_075':'thunder1','gear_076':'thunder1','series_leggings_04':'thunder1',
 'gear_188':'guardian_wind','gear_196':'guardian_wind_ascended','gear_204':'guard_wind_3',
 'gear_189':'guard_forest_1','gear_197':'guard_forest_2','gear_205':'guard_forest_3',
 'gear_190':'guard_desert_1','gear_198':'guard_desert_2','gear_206':'guard_desert_3',
 'gear_191':'guard_ice_1','gear_199':'guard_ice_2','gear_207':'guard_ice_3',
 'gear_192':'guard_storm_1','gear_200':'guard_storm_2','gear_208':'guard_storm_3',
 'gear_193':'guard_garden_1','gear_201':'guard_garden_2','gear_209':'guard_garden_3',
 'gear_194':'guard_sky_1','gear_202':'guard_sky_2','gear_210':'guard_sky_3','gear_195':'guard_time_1',
 'gear_203':'guard_time_2','gear_211':'guard_time_3','gear_186':'nightwalker_1','gear_187':'nightwalker_2',
 'gear_212':'united_1','gear_213':'united_2',
 'guardian_armor_0_helmet':'guardian_wind_companion','guardian_armor_0_leggings':'guardian_wind_companion','guardian_armor_0_boots':'guardian_wind_companion','guardian_armor_1_helmet':'guardian_forest_companion',
 'guardian_armor_1_leggings':'guardian_forest_companion','guardian_armor_1_boots':'guardian_forest_companion',
 'guardian_armor_2_helmet':'guardian_desert_companion','guardian_armor_2_leggings':'guardian_desert_companion','guardian_armor_2_boots':'guardian_desert_companion',
 'guardian_armor_3_helmet':'guardian_ice_companion','guardian_armor_3_leggings':'guardian_ice_companion','guardian_armor_3_boots':'guardian_ice_companion',
 'guardian_armor_4_helmet':'guardian_storm_companion','guardian_armor_4_leggings':'guardian_storm_companion','guardian_armor_4_boots':'guardian_storm_companion',
 'guardian_armor_5_helmet':'guardian_garden_companion','guardian_armor_5_leggings':'guardian_garden_companion','guardian_armor_5_boots':'guardian_garden_companion',
 'guardian_armor_6_helmet':'guardian_sky_companion','guardian_armor_6_leggings':'guardian_sky_companion','guardian_armor_6_boots':'guardian_sky_companion',
 'guardian_armor_7_helmet':'guardian_time_companion','guardian_armor_7_leggings':'guardian_time_companion','guardian_armor_7_boots':'guardian_time_companion',
 'nightwalker_armor_helmet':'nightwalker_companion','nightwalker_armor_leggings':'nightwalker_companion','nightwalker_armor_boots':'nightwalker_companion',
 'united_armor_helmet':'united_companion','united_armor_leggings':'united_companion','united_armor_boots':'united_companion',
 'ult_helmet':'ultimate','ult_chest':'ultimate','ult_leggings':'ultimate','ult_boots':'ultimate'}

def piece(origin,size,region='trim',rotation=None,pivot=None):
 c={'origin':origin,'size':size,'uv':face_uv(region)}
 if rotation is not None:c.update(rotation=rotation,pivot=pivot)
 return c

def model(name):
 part=PARTS[name];style=PROFILES[name];g=copy.deepcopy(geometry(part));g['description']['identifier']=f'geometry.hakkai.armor_unique_{name}'
 bones={b['name']:b for b in g['bones']}
 if part=='helmet':
  head=bones['head']['cubes']
  if style=='guardian_wind_companion':
   head.append(piece([-.45,33,-2],[.9,2.7,3],'detail'))
   for sign in (-1,1):
    for i in range(2):head.append(piece([sign*(4.5+i*.45)-.3,29.5+i*.6,-1],[.6,3-i*.6,2],'trim',[0,0,sign*(22+i*14)],[sign*4.5,29.5,0]))
  elif style=='guardian_forest_companion':
   head.append(piece([-.45,33,-2],[.9,2.3,3],'detail'))
   for sign in (-1,1):head.append(piece([sign*4.6-.4,29,-1.1],[.8,3.8,2.2],'trim',[0,0,sign*35],[sign*4.6,29,0]))
  elif style=='guardian_desert_companion':
   for x,h in [(-2,1.4),(-1,2.2),(0,3.2),(1,2.2),(2,1.4)]:head.append(piece([x-.32,33,-1.7],[.64,h,2.8],'trim',[0,0,x*8],[x,33,0]))
   head.append(piece([-.65,30.8,-4.8],[1.3,1.6,.45],'detail'))
  elif style=='guardian_ice_companion':
   for sign in (-1,1):
    for i in range(3):head.append(piece([sign*(4.35+i*.42)-.25,29.4+i*.55,-.7],[.5,3.7-i*.5,1.6],'trim',[0,0,sign*(18+i*14)],[sign*4.35,29.4,0]))
   head.append(piece([-.38,33,-2],[.76,3.5,2.7],'detail'))
  elif style=='guardian_storm_companion':
   head.append(piece([-.48,33,-2.3],[.96,4.5,3.2],'detail',[0,0,-12],[0,33,0]))
   for sign in (-1,1):
    head.append(piece([sign*4.5-.35,29.2,-1],[.7,3.9,2],'trim',[0,0,sign*38],[sign*4.5,29.2,0]))
    head.append(piece([sign*5.2-.25,31,-.8],[.5,2.2,1.6],'detail',[0,0,sign*18],[sign*5.2,31,0]))
  elif style=='guardian_garden_companion':
   head.append(piece([-.5,33,-1.7],[1,2.2,2.6],'detail'))
   for sign in (-1,1):
    for i in range(3):head.append(piece([sign*(4.45+i*.48)-.32,29.5+i*.75,-.8],[.64,3.1-i*.35,1.7],'trim',[0,0,sign*(36+i*12)],[sign*4.45,29.5,0]))
  elif style=='guardian_sky_companion':
   head.append(piece([-.4,33.2,-1.8],[.8,2.5,2.7],'detail'))
   for sign in (-1,1):
    for i in range(3):head.append(piece([sign*(4.4+i*.38)-.28,29.4+i*.42,-.9],[.56,3.3-i*.55,2.1],'left' if sign<0 else 'right',[0,0,sign*(47+i*9)],[sign*4.4,29.4,0]))
  elif style=='guardian_time_companion':
   head.append(piece([-2.4,33,-1.7],[4.8,.55,2.8],'trim'))
   for x in (-2.2,2.2):head.append(piece([x-.28,32.5,-1.7],[.56,2,2.8],'trim'))
   head.append(piece([-.65,31,-4.85],[1.3,1.3,.45],'detail'))
  elif style=='nightwalker_companion':
   head.append(piece([-.45,33,-2],[.9,2.8,3],'detail'))
   for sign in (-1,1):
    for i in range(3):head.append(piece([sign*(4.4+i*.5)-.3,29.8+i*.5,-1],[.6,3.5-i*.5,2],'trim',[0,0,sign*(43+i*12)],[sign*4.4,29.8,0]))
  elif style=='united_companion':
   for x,h in [(-1.6,2),(-.8,2.8),(0,3.5),(.8,2.8),(1.6,2)]:head.append(piece([x-.3,33,-1.9],[.6,h,3],'trim',[0,0,x*10],[x,33,0]))
   for sign in (-1,1):head.append(piece([sign*4.5-.35,29,-1],[.7,3.3,2],'detail',[0,0,sign*42],[sign*4.5,29,0]))
  elif style=='ultimate':
   for x,h in [(-2,2),(-1,3.4),(0,4.5),(1,3.4),(2,2)]:head.append(piece([x-.32,33,-2],[.64,h,3.2],'trim',[0,0,x*9],[x,33,0]))
   head.append(piece([-.7,30.8,-4.9],[1.4,1.8,.5],'detail'))
   for sign in (-1,1):head.append(piece([sign*4.6-.35,29.5,-1],[.7,4.1,2],'trim',[0,0,sign*50],[sign*4.6,29.5,0]))
  elif style=='mist1':
   for sign in (-1,1):head.append(piece([sign*4.5-.3,29,-1],[.6,3.1,2],'trim',[0,0,sign*24],[sign*4.5,29,0]))
  elif style=='thunder1':
   head.append(piece([-.35,33,-2],[.7,3,3],'detail',[0,0,-10],[0,33,0]))
   for sign in (-1,1):head.append(piece([sign*4.5-.3,29,-1],[.6,2.8,1.8],'trim',[0,0,sign*28],[sign*4.5,29,0]))
  elif style=='mist2':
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
  elif style=='flame1':
   for x,h in [(-1.5,1.5),(0,2.9),(1.5,1.5)]:head.append(piece([x-.38,33,-2],[.76,h,3],'trim',[0,0,x*10],[x,33,0]))
  elif style=='earth1':
   for x,h in [(-1.2,1.2),(0,2),(1.2,1.2)]:head.append(piece([x-.4,33,-1],[.8,h,2.5],'trim'))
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
  if style=='ultimate':
   body.append(piece([-1.8,18.3,-3.35],[3.6,3,.45],'detail'))
   body.append(piece([-3.3,16.5,-3.15],[6.6,.8,.4],'trim'))
  if style.startswith(('nightwalker_','united_')):
   tier=int(style[-1]);width=1.3 if style.startswith('nightwalker_') else 1.8
   body.append(piece([-width,18.5,-3.35],[2*width,1.2+tier*.6,.4],'detail'))
   if tier==2:body.append(piece([-2.8,16.8,-3.15],[5.6,.65,.4],'trim'))
  if style.startswith('guard_'):
   realm,tier=style.split('_')[1],int(style[-1]);scale={'wind':1,'forest':1.12,'desert':1.24,'ice':1.36,'storm':1.48,'garden':1.6,'sky':1.72,'time':1.84}[realm]
   body.append(piece([-scale,18.6,-3.32],[scale*2,1.4+tier*.45,.38],'detail'))
   if tier>1:body.append(piece([-2.2,16.6,-3.12],[4.4,.4+tier*.12,.35],'trim'))
  for side,x,sign in [('rightArm',-8,-1),('leftArm',4,1)]:
   arm=bones[side]['cubes'];region='left' if sign<0 else 'right'
   if style=='ultimate':
    for i in range(4):arm.append(piece([x-.55+i*.22,22+i*.5,-2.9],[5.1-i*.35,.65,5.8],region,[0,0,sign*(22+i*9)],[x+2,22,0]))
    arm.append(piece([x+1.2,21,-3.1],[1.6,2,.4],'detail'))
   elif style.startswith(('nightwalker_','united_')):
    tier=int(style[-1]);count=tier+1
    for i in range(count):
     if style.startswith('nightwalker_'):arm.append(piece([x+.3+i*.85,22+i*.1,-2.6],[.7,2.5+i*.25,5.2],region,[0,0,sign*(35+i*11)],[x+2,22,0]))
     else:arm.append(piece([x-.4+i*.25,22+i*.55,-2.8],[4.8-i*.3,.6,5.6],region,[0,0,sign*(19+i*8)],[x+2,22,0]))
   elif style.startswith('guard_'):
    realm,tier=style.split('_')[1],int(style[-1]);rise={'wind':.48,'forest':.6,'desert':.4,'ice':.72,'storm':.65,'garden':.53,'sky':.44,'time':.3}[realm]
    for i in range(tier+1):
     if realm=='desert':arm.append(piece([x-.3+i*.2,21.6+i*rise,-2.8],[4.6-i*.3,.5,5.6],region,[0,0,sign*(4+i*4)],[x+2,22,0]))
     elif realm=='forest':arm.append(piece([x+.5+i*.75,21.9+i*.1,-2.5],[.6,2.1+i*.2,5],region,[0,0,sign*(18+i*9)],[x+2,22,0]))
     elif realm=='ice':arm.append(piece([x+.35+i*.8,21.7+i*.1,-2.2],[.65,2.6+i*.25,4.4],region,[0,0,sign*(25+i*10)],[x+2,22,0]))
     elif realm=='storm':arm.append(piece([x+.25+i*.9,21.8,-2.3],[.7,3.1-i*.3,4.6],region,[0,0,sign*(30+i*12)],[x+2,22,0]))
     elif realm=='garden':arm.append(piece([x+.35+i*.72,22+i*.1,-2.9],[.75,2.5+i*.15,5.8],region,[0,0,sign*(15+i*14)],[x+2,22,0]))
     elif realm=='sky':arm.append(piece([x-.55+i*.3,22+i*rise,-2.9],[5.1-i*.3,.45,5.8],region,[0,0,sign*(20+i*6)],[x+2,22,0]))
     elif realm=='time':arm.append(piece([x+.2+i*.9,21.8,-2.7],[.85,1.7,5.4],region,[0,0,sign*(5+i*18)],[x+2,22,0]))
     else:arm.append(piece([x-.4+i*.25,22+i*rise,-2.8],[4.8-i*.3,.55,5.6],region,[0,0,sign*(15+i*7)],[x+2,22,0]))
   elif style in ('guardian_wind','guardian_wind_ascended'):
    count=2 if style=='guardian_wind' else 4
    for i in range(count):arm.append(piece([x-.4+i*.25,22+i*.5,-2.8],[4.8-i*.3,.55,5.6],region,[0,0,sign*(13+i*7)],[x+2,22,0]))
   elif style=='mist1':
    arm.append(piece([x-.4,22.2,-2.7],[4.8,.5,5.4],region,[0,0,sign*12],[x+2,22,0]))
   elif style=='thunder1':
    for i in range(2):arm.append(piece([x+.5+i*1.3,22.2,-2.2],[.7,2.2-i*.4,4.3],region,[0,0,sign*(27+i*9)],[x+2,22,0]))
   elif style=='earth':
    for i in range(2):arm.append(piece([x-.65+i*.25,21.8+i*.6,-2.9],[5.3-i*.45,.7,5.8],region,[0,0,sign*(4+i*5)],[x+2,22,0]))
   elif style=='thunder':
    for i in range(3):arm.append(piece([x+.3+i*1.1,22.2,-2.2],[.7,2.8-i*.5,4.3],region,[0,0,sign*(30+i*9)],[x+2,22,0]))
   elif style=='earth1':
    arm.append(piece([x-.4,22,-2.75],[4.8,.8,5.5],region))
   elif style=='flame1':
    for i in range(2):arm.append(piece([x+.6+i*1.6,22,-2.3],[.7,2.2,4.5],region,[0,0,sign*(20+i*10)],[x+2,22,0]))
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
   if style=='guardian_wind_companion':
    leg.append(piece([x+.4,8,-3.35],[3.2,1,.45],'trim'));leg.append(piece([x+3.4,10,-2.2],[.7,2,4.4],'detail',[0,0,sign*22],[x+2,10,0]))
   if style=='guardian_forest_companion':
    leg.append(piece([x+3.3,8.5,-2.1],[.55,2.6,4.2],'trim',[0,0,sign*28],[x+2,10,0]));leg.append(piece([x+.7,6.6,-3.3],[1,1.7,.35],'detail',[0,0,sign*20],[x+1,8,0]))
   if style=='guardian_desert_companion':
    leg.append(piece([x+.25,8.4,-3.35],[3.5,.65,.45],'trim'));leg.append(piece([x+1.3,6.4,-3.3],[1.4,1.6,.4],'detail'))
   if style=='guardian_ice_companion':
    for i in range(2):leg.append(piece([x+3.15+i*.25,8.2+i*.5,-2.15],[.5,2.5-i*.35,4.3],'trim',[0,0,sign*(20+i*13)],[x+2,10,0]))
    leg.append(piece([x+1.55,6,-3.4],[.9,2.6,.4],'detail'))
   if style=='guardian_storm_companion':
    leg.append(piece([x+1.45,5.7,-3.4],[1.05,3.5,.45],'trim',[0,0,sign*19],[x+2,9,0]));leg.append(piece([x+3.3,8.8,-2.1],[.7,2.3,4.2],'detail',[0,0,sign*32],[x+2,10,0]))
   if style=='guardian_garden_companion':
    for i in range(2):leg.append(piece([x+3.15+i*.25,9+i*.45,-2.1],[.58,2.2-i*.25,4.2],'trim',[0,0,sign*(27+i*12)],[x+2,10,0]))
    leg.append(piece([x+.75,6.8,-3.35],[.9,2,.4],'detail',[0,0,sign*25],[x+1,8,0]))
   if style=='guardian_sky_companion':
    for i in range(2):leg.append(piece([x+3.2+i*.2,8.9+i*.5,-2.25],[.48,2.1-i*.3,4.5],'left' if sign<0 else 'right',[0,0,sign*(38+i*12)],[x+2,10,0]))
    leg.append(piece([x+1.5,6.9,-3.3],[1,2.1,.4],'detail'))
   if style=='guardian_time_companion':
    leg.append(piece([x+.4,8.6,-3.35],[3.2,.55,.45],'trim'));leg.append(piece([x+.8,7,-3.4],[2.4,1.5,.45],'detail'))
    leg.append(piece([x+3.3,9,-2.2],[.55,1.7,4.4],'trim'))
   if style=='nightwalker_companion':
    for i in range(2):leg.append(piece([x+3.1+i*.25,8.8+i*.45,-2.2],[.58,2.7-i*.35,4.4],'trim',[0,0,sign*(36+i*12)],[x+2,10,0]))
    leg.append(piece([x+1.4,6.7,-3.4],[1.2,2,.45],'detail'))
   if style=='united_companion':
    leg.append(piece([x+.35,8.9,-3.35],[3.3,.7,.45],'trim'))
    for i in range(2):leg.append(piece([x+3.15+i*.2,9+i*.45,-2.2],[.5,2.1-i*.3,4.4],'detail',[0,0,sign*(35+i*10)],[x+2,10,0]))
   if style=='ultimate':
    leg.append(piece([x+.3,8.8,-3.4],[3.4,.8,.5],'trim'));leg.append(piece([x+1.2,6.7,-3.45],[1.6,2.1,.5],'detail'))
    for i in range(2):leg.append(piece([x+3.1+i*.22,9+i*.45,-2.2],[.6,2.4-i*.35,4.4],'trim',[0,0,sign*(28+i*14)],[x+2,10,0]))
   if style=='mist1':leg.append(piece([x+1.6,6,-3.25],[.8,2.2,.35],'trim'))
   if style=='thunder1':leg.append(piece([x+1.45,6.8,-3.3],[1,2.6,.4],'trim',[0,0,sign*12],[x+2,9,0]))
   if style=='shadow1':leg.append(piece([x+3.5,8,-2.1],[.55,1.7,4.2],'trim',[0,0,sign*18],[x+2,10,0]))
   if style=='flame1':leg.append(piece([x+1.5,7.5,-3.35],[1,1.5,.4],'trim'))
   if style=='earth1':leg.append(piece([x+.45,8,-3.3],[3.1,.8,.4],'trim'))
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
   if style=='guardian_wind_companion':
    leg.append(piece([x+.4,3.5,-3.35],[3.2,.9,.45],'trim'));leg.append(piece([x+3.4,4,-2.2],[.65,1.8,4.4],'detail',[0,0,sign*22],[x+2,5,0]))
   if style=='guardian_forest_companion':
    leg.append(piece([x+3.3,3.6,-2.1],[.5,1.8,4.2],'trim',[0,0,sign*26],[x+2,5,0]));leg.append(piece([x+.75,2.3,-3.35],[.9,1.4,.35],'detail',[0,0,sign*18],[x+1,4,0]))
   if style=='guardian_desert_companion':
    leg.append(piece([x+.3,3.7,-3.35],[3.4,.65,.45],'trim'));leg.append(piece([x+1.35,2,-3.3],[1.3,1.3,.4],'detail'))
   if style=='guardian_ice_companion':
    for i in range(2):leg.append(piece([x+3.15+i*.22,3.5+i*.35,-2.15],[.5,1.9-i*.3,4.3],'trim',[0,0,sign*(20+i*13)],[x+2,5,0]))
    leg.append(piece([x+1.55,2.1,-3.4],[.9,1.9,.4],'detail'))
   if style=='guardian_storm_companion':
    leg.append(piece([x+1.45,2.1,-3.42],[1.1,2.9,.45],'trim',[0,0,sign*18],[x+2,5,0]));leg.append(piece([x+3.25,3.7,-2.15],[.65,1.9,4.3],'detail',[0,0,sign*32],[x+2,5,0]))
   if style=='guardian_garden_companion':
    for i in range(2):leg.append(piece([x+3.1+i*.22,3.6+i*.35,-2.1],[.58,1.9-i*.25,4.2],'trim',[0,0,sign*(27+i*12)],[x+2,5,0]))
    leg.append(piece([x+.75,2.3,-3.35],[.9,1.5,.4],'detail',[0,0,sign*25],[x+1,4,0]))
   if style=='guardian_sky_companion':
    for i in range(2):leg.append(piece([x+3.15+i*.2,3.7+i*.35,-2.25],[.48,1.8-i*.25,4.5],'left' if sign<0 else 'right',[0,0,sign*(38+i*12)],[x+2,5,0]))
    leg.append(piece([x+1.5,2.3,-3.3],[1,1.5,.4],'detail'))
   if style=='guardian_time_companion':
    leg.append(piece([x+.4,3.9,-3.35],[3.2,.55,.45],'trim'));leg.append(piece([x+.8,2.3,-3.4],[2.4,1.3,.45],'detail'))
    leg.append(piece([x+3.3,3.7,-2.2],[.55,1.5,4.4],'trim'))
   if style=='nightwalker_companion':
    for i in range(2):leg.append(piece([x+3.1+i*.2,3.7+i*.35,-2.2],[.58,2-i*.3,4.4],'trim',[0,0,sign*(36+i*12)],[x+2,5,0]))
    leg.append(piece([x+1.4,2.2,-3.4],[1.2,1.5,.45],'detail'))
   if style=='united_companion':
    leg.append(piece([x+.35,3.9,-3.35],[3.3,.7,.45],'trim'))
    for i in range(2):leg.append(piece([x+3.15+i*.2,3.8+i*.35,-2.2],[.5,1.7-i*.25,4.4],'detail',[0,0,sign*(35+i*10)],[x+2,5,0]))
   if style=='ultimate':
    leg.append(piece([x+.3,3.8,-3.4],[3.4,.8,.5],'trim'));leg.append(piece([x+1.2,2,-3.45],[1.6,1.6,.5],'detail'))
    for i in range(2):leg.append(piece([x+3.1+i*.22,3.8+i*.35,-2.2],[.6,1.8-i*.25,4.4],'trim',[0,0,sign*(28+i*14)],[x+2,5,0]))
   if style=='mist1':leg.append(piece([x+1.6,3.5,-3.25],[.8,1.3,.35],'trim'))
   if style=='thunder1':leg.append(piece([x+1.5,2.8,-3.3],[.9,2,.4],'detail',[0,0,sign*12],[x+2,5,0]))
   if style=='shadow1':leg.append(piece([x+3.5,4,-2.2],[.5,1.9,4.4],'trim',[0,0,sign*17],[x+2,5,0]))
   if style=='flame1':leg.append(piece([x+1.6,2.8,-3.35],[.8,1.4,.4],'trim'))
   if style=='earth1':leg.append(piece([x+.5,3.5,-3.3],[3,.8,.45],'trim'))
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
 path=RP/'models/entity/hakkai_unique_wearable_armor.geo.json';data=(json.dumps({'format_version':'1.16.0','minecraft:geometry':[model(n) for n in PARTS]},ensure_ascii=False,separators=(',',':'))+'\n').encode()
 if write:path.write_bytes(data)
 elif not path.exists() or path.read_bytes()!=data:raise ValueError(f'stale {path}')
 for name in PARTS:
  ap=RP/f'attachables/{name}.json';obj=json.loads(ap.read_text(encoding='utf8'));desc=obj['minecraft:attachable']['description'];expected=f'geometry.hakkai.armor_unique_{name}'
  if write:desc['geometry']['default']=expected;ap.write_bytes(bytes_(obj))
  elif desc['geometry']['default']!=expected:raise ValueError(f'wrong binding {name}')
