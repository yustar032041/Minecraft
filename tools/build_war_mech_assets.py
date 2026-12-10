#!/usr/bin/env python3
"""Generate a compact prototype piloted mech and two machine-only items."""
import json
from pathlib import Path
from PIL import Image, ImageDraw
R=Path(__file__).resolve().parents[1];B=R/'addons/hakkai/BehaviorPack';P=R/'addons/hakkai/ResourcePack'
def write(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
entity={'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':'hakkai:war_mech','is_summonable':True,'is_spawnable':False},'components':{
 'minecraft:type_family':{'family':['hakkai_war_mech']},'minecraft:health':{'value':240,'max':240},'minecraft:transient':{},'minecraft:collision_box':{'width':1.35,'height':2.5},'minecraft:physics':{'has_gravity':True,'has_collision':True},'minecraft:pushable':{'is_pushable':True,'is_pushable_by_piston':False},
 'minecraft:rideable':{'seat_count':1,'family_types':['player','villager','illager'],'interact_text':'action.interact.ride.hakkai_mech','seats':[{'position':[0,1.3,0]}]},
 'minecraft:timer':{'looping':False,'time':{'min':180,'max':180},'time_down_event':{'event':'hakkai:retire','target':'self'}}},
 'component_groups':{'hakkai:expired':{'minecraft:instant_despawn':{}}},'events':{'hakkai:retire':{'add':{'component_groups':['hakkai:expired']}}}}}
write(B/'entities/war_mech.json',entity)
def cube(origin,size,material):
 u,v=(material%4)*64,(material//4)*64
 return {'origin':origin,'size':size,'uv':{face:{'uv':[u,v],'uv_size':[64,64]} for face in ('north','south','east','west','up','down')}}
bones=[
 {'name':'body','pivot':[0,19,0],'cubes':[cube([-10,13,-7],[20,13,14],0),cube([-8,22,-5],[16,4,10],1),cube([-7,17,-8],[14,5,1],3),cube([-4,18,-9],[8,3,1],4)]},
 {'name':'head','parent':'body','pivot':[0,25,0],'cubes':[cube([-6,25,-5],[12,7,10],1),cube([-5,28,-6],[10,2,1],4),cube([-7,26,-2],[1,4,5],2),cube([6,26,-2],[1,4,5],2)]},
 {'name':'leftarm','parent':'body','pivot':[10,22,0],'cubes':[cube([10,13,-5],[5,12,10],1),cube([10,21,-6],[6,4,12],2),cube([11,12,-7],[4,4,2],3)]},
 {'name':'rightarm','parent':'body','pivot':[-10,22,0],'cubes':[cube([-15,13,-5],[5,12,10],1),cube([-16,21,-6],[6,4,12],2),cube([-15,12,-13],[5,5,10],0),cube([-14,13,-15],[3,3,2],4)]},
 {'name':'leftleg','pivot':[5,13,0],'cubes':[cube([2,4,-5],[7,9,10],0),cube([1,0,-8],[9,4,14],1),cube([3,9,-6],[5,3,1],3)]},
 {'name':'rightleg','pivot':[-5,13,0],'cubes':[cube([-9,4,-5],[7,9,10],0),cube([-10,0,-8],[9,4,14],1),cube([-8,9,-6],[5,3,1],3)]}]
geo={'format_version':'1.16.0','minecraft:geometry':[{'description':{'identifier':'geometry.hakkai.war_mech','texture_width':256,'texture_height':256,'visible_bounds_width':4,'visible_bounds_height':5,'visible_bounds_offset':[0,1.5,0]},'bones':bones}]};write(P/'models/entity/war_mech.geo.json',geo)
client={'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'hakkai:war_mech','materials':{'default':'entity_alphatest'},'textures':{'default':'textures/entity/war_mech'},'geometry':{'default':'geometry.hakkai.war_mech'},'animations':{'walk':'animation.hakkai.war_mech.walk','fire':'animation.hakkai.war_mech.fire','step':'animation.hakkai.war_mech.step'},'scripts':{'animate':[{'walk':'query.modified_move_speed > 0.01'}]},'render_controllers':['controller.render.hakkai.beast']}}};write(P/'entity/war_mech.entity.json',client)
animation_data={'format_version':'1.8.0','animations':{'animation.hakkai.war_mech.walk':{'loop':True,'bones':{'leftleg':{'rotation':['math.cos(query.anim_time * 300) * 22',0,0]},'rightleg':{'rotation':['math.cos(query.anim_time * 300 + 180) * 22',0,0]},'leftarm':{'rotation':['math.cos(query.anim_time * 300 + 180) * 9',0,0]},'rightarm':{'rotation':['math.cos(query.anim_time * 300) * 9',0,0]}}},'animation.hakkai.war_mech.fire':{'loop':False,'animation_length':0.35,'bones':{'rightarm':{'rotation':{'0.0':[0,0,0],'0.08':[-24,0,0],'0.35':[0,0,0]}},'body':{'rotation':{'0.0':[0,0,0],'0.08':[-7,0,0],'0.35':[0,0,0]}}}}}}
animation_data['animations']['animation.hakkai.war_mech.step']={'loop': False, 'animation_length': 0.5, 'bones': {'leftleg': {'rotation': {'0.0': [0, 0, 0], '0.125': [18, 0, 0], '0.375': [-18, 0, 0], '0.5': [0, 0, 0]}}, 'rightleg': {'rotation': {'0.0': [0, 0, 0], '0.125': [-18, 0, 0], '0.375': [18, 0, 0], '0.5': [0, 0, 0]}}, 'leftarm': {'rotation': {'0.0': [0, 0, 0], '0.125': [-6, 0, 0], '0.375': [6, 0, 0], '0.5': [0, 0, 0]}}, 'rightarm': {'rotation': {'0.0': [0, 0, 0], '0.125': [6, 0, 0], '0.375': [-6, 0, 0], '0.5': [0, 0, 0]}}}}
write(P/'animations/war_mech.animation.json',animation_data)
im=Image.new('RGBA',(256,256),(24,32,39,255));d=ImageDraw.Draw(im);colors=['#30414e','#627581','#27323d','#b08a4d','#57d7d9']
for i,col in enumerate(colors):
 x,y=(i%4)*64,(i//4)*64;d.rectangle((x,y,x+63,y+63),fill=col)
 for j in range(4,64,12):d.line((x+2,y+j,x+61,y+j),fill='#82949a',width=1)
 for xx in (5,58):
  for yy in (5,58):d.ellipse((x+xx-2,y+yy-2,x+xx+2,y+yy+2),fill='#d4c8a0')
im.save(P/'textures/entity/war_mech.png')
atlas=json.loads((P/'textures/item_texture.json').read_text())
for name,jp,en in [('war_mech_frame','戦役機体フレーム','Campaign Mech Frame'),('war_mech_controller','戦役機体制御器','Campaign Mech Controller')]:
 components={'minecraft:display_name':{'value':f'item.hakkai:{name}.name'},'minecraft:icon':f'hakkai_{name}','minecraft:max_stack_size':1 if name.endswith('controller') else 64}
 if name.endswith('controller'):components.update({'minecraft:use_modifiers':{'use_duration':0.1,'movement_modifier':1.0},'hakkai:use':{},'minecraft:interact_button':'action.interact.hakkai.use'})
 write(B/f'items/{name}.json',{'format_version':'1.26.0','minecraft:item':{'description':{'identifier':f'hakkai:{name}','menu_category':{'category':'equipment' if name.endswith('controller') else 'items'}},'components':components}})
 icon=Image.new('RGBA',(64,64));g=ImageDraw.Draw(icon)
 if name.endswith('frame'):
  g.rounded_rectangle((8,13,56,52),radius=5,fill='#17232d',outline='#abc1c4',width=2);g.rectangle((13,17,50,44),fill='#607582');g.rectangle((21,20,43,31),fill='#263946');g.rectangle((25,22,39,26),fill='#57d7d9');g.rectangle((13,46,22,56),fill='#ad8950');g.rectangle((42,46,51,56),fill='#ad8950')
 else:
  g.rounded_rectangle((13,6,51,57),radius=6,fill='#182832',outline='#b4c5c0',width=2);g.rectangle((18,12,46,32),fill='#507383');g.rectangle((21,15,43,27),fill='#57d7d9');g.ellipse((22,37,30,45),fill='#d6b76c');g.ellipse((34,37,42,45),fill='#d6b76c');g.rectangle((23,50,41,53),fill='#84989b')
 tex=P/'textures/items';icon.save(tex/f'hakkai_{name}.png');alpha=icon.getchannel('A');n=Image.new('RGBA',icon.size,(128,128,255,0));n.putalpha(alpha);n.save(tex/f'hakkai_{name}_normal.png');mer=Image.new('RGBA',icon.size,(100,0,175,0));mer.putalpha(alpha);mer.save(tex/f'hakkai_{name}_mer.png');write(tex/f'hakkai_{name}.texture_set.json',{'format_version':'1.16.100','minecraft:texture_set':{'color':f'hakkai_{name}','normal':f'hakkai_{name}_normal','metalness_emissive_roughness':f'hakkai_{name}_mer'}})
 atlas['texture_data'][f'hakkai_{name}']={'textures':f'textures/items/hakkai_{name}'}
 for lang,value in [('ja_JP',jp),('en_US',en)]:
  path=P/f'texts/{lang}.lang';lines=path.read_text().splitlines();key=f'item.hakkai:{name}.name=';path.write_text('\n'.join(x for x in lines if not x.startswith(key))+f'\n{key}{value}\n')
write(P/'textures/item_texture.json',atlas)
for lang,value in [('ja_JP','試作機体に乗る'),('en_US','Ride Prototype Mech')]:
 path=P/f'texts/{lang}.lang';lines=path.read_text().splitlines();key='action.interact.ride.hakkai_mech=';path.write_text('\n'.join(x for x in lines if not x.startswith(key))+f'\n{key}{value}\n')
print('Generated prototype mech, geometry, walking motion, item and textures; real rendering unverified')
