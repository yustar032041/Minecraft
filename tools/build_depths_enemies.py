#!/usr/bin/env python3
"""Generate the three exclusive depth enemies from their own 1024x1536 art.

The lossless source is decoded into the game texture. Faces other than the
front are approximate crops of that single front illustration, not authored
turnarounds. The model is deliberately a simple prototype, not a voxelization.
"""
from pathlib import Path
import json

ROOT=Path(__file__).resolve().parents[1]/'addons/hakkai'
BP=ROOT/'BehaviorPack'/'entities'
RP=ROOT/'ResourcePack'
SPECS={
 'entrance_warden': {'head':[407,67,616,388],'body':[337,432,684,698], 'left_arm':[171,532,253,908], 'right_arm':[762,532,850,908], 'left_leg':[340,827,438,1328], 'right_leg':[582,827,679,1328], 'detail':[175,305,295,475], 'width':7.8,'shoulder':True, 'speed':.19,'attack':3},
 'corridor_stalker': {'head':[454,145,570,315],'body':[407,377,617,570], 'left_arm':[290,513,338,663], 'right_arm':[720,596,753,783], 'left_leg':[403,822,454,1159], 'right_leg':[574,822,619,1175], 'detail':[303,339,413,443], 'width':6.2,'mantle':True,'speed':.23,'attack':3},
 'abyss_guardian': {'head':[423,222,602,433],'body':[371,442,651,728], 'left_arm':[144,562,252,867], 'right_arm':[770,562,879,867], 'left_leg':[300,960,440,1360], 'right_leg':[580,960,720,1360], 'detail':[172,360,297,478], 'width':8.4,'horns':True,'speed':.18,'attack':4},
}

def save(path,data):
 path.parent.mkdir(parents=True,exist_ok=True)
 path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def cube(origin,size,box):
 x1,y1,x2,y2=box
 # Crop the individual painted body part. Front and other faces are only a
 # projection of the original front art; UV bounds remain inside its image.
 face={'uv':[x1,y1],'uv_size':[x2-x1,y2-y1]}
 return {'origin':origin,'size':size,'uv':{s:face.copy() for s in ('north','south','east','west','up','down')}}

def build(name,s):
 ident='hakkai:depths_'+name; gid='geometry.hakkai.depths_'+name
 w=s['width']; arm=3 if w<7 else 3.4
 body=[cube([-w/2,12,-2],[w,12,4],s['body'])]
 head=[cube([-3.8,24,-3.8],[7.6,8,7.6],s['head'])]
 if s.get('horns'):
  # Low geometry stays inside the two-block safety check; horns are decorative.
  head.extend([cube([x,29,-3],[1.2,3,2],s['detail']) for x in (-4.8,3.6)])
 if s.get('shoulder') or s.get('horns'):
  body.extend([cube([x,21,-2.5],[2.2,2.5,5],s['detail']) for x in (-w/2-2.2,w/2)])
 if s.get('mantle'):
  body.append(cube([-w/2-1,15,1.9],[w+2,8,.5],s['detail']))
 bones=[{'name':'body','pivot':[0,18,0],'cubes':body},
        {'name':'head','parent':'body','pivot':[0,24,0],'cubes':head},
        {'name':'left_arm','parent':'body','pivot':[-w/2,23,0],'cubes':[cube([-w/2-arm,12,-2],[arm,11,4],s['left_arm'])]},
        {'name':'right_arm','parent':'body','pivot':[w/2,23,0],'cubes':[cube([w/2,12,-2],[arm,11,4],s['right_arm'])]},
        {'name':'left_leg','pivot':[-2,12,0],'cubes':[cube([-4,0,-2],[4,12,4],s['left_leg'])]},
        {'name':'right_leg','pivot':[2,12,0],'cubes':[cube([0,0,-2],[4,12,4],s['right_leg'])]}]
 geo={'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':gid,'texture_width':1024,'texture_height':1536,'visible_bounds_width':3,'visible_bounds_height':3,'visible_bounds_offset':[0,1,0]},'bones':bones}]}
 save(RP/'models'/'entity'/f'depths_{name}.geo.json',geo)
 components={
  'minecraft:type_family':{'family':['mob','monster','hakkai_depths_enemy']},
  'minecraft:health':{'value':20,'max':20},'minecraft:collision_box':{'width':.6,'height':1.95},
  'minecraft:physics':{},'minecraft:movement':{'value':s['speed']},'minecraft:movement.basic':{},'minecraft:jump.static':{},
  'minecraft:navigation.walk':{'avoid_water':True,'avoid_damage_blocks':True},'minecraft:behavior.float':{'priority':0},
  'minecraft:behavior.hurt_by_target':{'priority':1},
  'minecraft:behavior.nearest_attackable_target':{'priority':2,'must_see':True,'entity_types':[{'filters':{'test':'is_family','subject':'other','value':'player'},'max_dist':14}]},
  'minecraft:behavior.melee_attack':{'priority':3,'speed_multiplier':1.0,'track_target':True},
  'minecraft:behavior.random_stroll':{'priority':6,'speed_multiplier':.75},'minecraft:behavior.look_at_player':{'priority':7,'look_distance':8,'probability':.04},
  'minecraft:behavior.random_look_around':{'priority':8},'minecraft:nameable':{},'minecraft:attack':{'damage':s['attack']}}
 save(BP/f'depths_{name}.json',{'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':ident,'is_spawnable':False,'is_summonable':True},'components':components}})
 client={'identifier':ident,'materials':{'default':'entity_alphatest'},'textures':{'default':f'textures/entity/depths_{name}'},'geometry':{'default':gid},'render_controllers':['controller.render.hakkai.beast'],'animations':{'walk':f'animation.hakkai.depths_{name}.walk'},'scripts':{'animate':[{'walk':'query.modified_move_speed > 0.01'}]}}
 save(RP/'entity'/f'depths_{name}.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':client}})
 return f'animation.hakkai.depths_{name}.walk'

def main():
 anim={}
 for name,s in SPECS.items():
  key=build(name,s)
  anim[key]={'loop':True,'bones':{part:{'rotation':[f'math.cos(query.anim_time * 420 + {phase}) * 25',0,0]} for part,phase in [('left_arm',180),('right_arm',0),('left_leg',0),('right_leg',180)]}}
 save(RP/'animations'/'depths_enemies.animation.json',{'format_version':'1.8.0','animations':anim})
 print('Generated 3 depth enemy definitions; original art is the game texture.')
if __name__=='__main__':main()
