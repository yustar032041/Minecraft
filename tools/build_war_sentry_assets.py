#!/usr/bin/env python3
"""Generate a small allied campaign robot; purely static asset validation."""
import argparse,io,json
from pathlib import Path
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];B=R/'Hakkai_v7.1.0/BehaviorPack';P=R/'Hakkai_v7.1.0/ResourcePack'
ap=argparse.ArgumentParser();g=ap.add_mutually_exclusive_group();g.add_argument('--write',action='store_true');g.add_argument('--check',action='store_true');args=ap.parse_args();out={}
def put(p,v):out[p]=(json.dumps(v,ensure_ascii=False,indent=2)+'\n').encode('utf8')
def png(p,im):buf=io.BytesIO();im.save(buf,format='PNG');out[p]=buf.getvalue()
entity={'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':'hakkai:war_sentry','is_summonable':True,'is_spawnable':False},'components':{'minecraft:type_family':{'family':['hakkai_war_sentry']},'minecraft:health':{'value':100,'max':100},'minecraft:transient':{},'minecraft:collision_box':{'width':1.25,'height':1.65},'minecraft:physics':{'has_gravity':True,'has_collision':True},'minecraft:pushable':{'is_pushable':True,'is_pushable_by_piston':False},'minecraft:timer':{'looping':False,'time':{'min':180,'max':180},'time_down_event':{'event':'hakkai:retire','target':'self'}}},'component_groups':{'hakkai:expired':{'minecraft:instant_despawn':{}}},'events':{'hakkai:retire':{'add':{'component_groups':['hakkai:expired']}}}}}
put(B/'entities/war_sentry.json',entity)
def cube(o,s,c):
 u,v=(c%4)*64,(c//4)*64;return {'origin':o,'size':s,'uv':{f:{'uv':[u,v],'uv_size':[64,64]} for f in ('north','south','east','west','up','down')}}
bones=[
 {'name':'body','pivot':[0,11,0],'cubes':[cube([-7,7,-5],[14,8,10],0),cube([-6,13,-4],[12,3,8],1),cube([-5,9,-6],[10,4,1],1),cube([-3,10,-7],[6,2,1],4),cube([-6,7,5],[12,5,1],2),cube([-5,6,-4],[10,1,8],3)]},
 {'name':'head','parent':'body','pivot':[0,15,0],'cubes':[cube([-5,15,-4],[10,5,8],1),cube([-4,17,-5],[8,1.5,1],4),cube([3,20,1],[.7,3,.7],2),cube([2.6,23,.6],[1.5,1,1.5],6)]},
 {'name':'turret','parent':'body','pivot':[-7,12,0],'cubes':[cube([-10,9,-4],[3,6,8],1),cube([-10,10,-10],[4,4,6],0),cube([-10.4,9.7,-11],[4.8,4.6,1],2),cube([-9,11,-12],[2,2,1],5)]},
 {'name':'sensor','parent':'body','pivot':[7,12,0],'cubes':[cube([7,9,-3],[3,5,6],1),cube([8,10,-4],[1.5,2,1],4)]},
 {'name':'leftleg','pivot':[4,7,0],'cubes':[cube([2,2,-4],[4,5,8],0),cube([1,0,-6],[6,2,10],2),cube([2,4,-5],[4,2,1],3)]},
 {'name':'rightleg','pivot':[-4,7,0],'cubes':[cube([-6,2,-4],[4,5,8],0),cube([-7,0,-6],[6,2,10],2),cube([-6,4,-5],[4,2,1],3)]}]
put(P/'models/entity/war_sentry.geo.json',{'format_version':'1.16.0','minecraft:geometry':[{'description':{'identifier':'geometry.hakkai.war_sentry','texture_width':256,'texture_height':256,'visible_bounds_width':3,'visible_bounds_height':3,'visible_bounds_offset':[0,.8,0]},'bones':bones}]})
put(P/'entity/war_sentry.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':'hakkai:war_sentry','materials':{'default':'entity_alphatest'},'textures':{'default':'textures/entity/war_sentry'},'geometry':{'default':'geometry.hakkai.war_sentry'},'animations':{'walk':'animation.hakkai.war_sentry.walk','fire':'animation.hakkai.war_sentry.fire','step':'animation.hakkai.war_sentry.step'},'scripts':{'animate':[{'walk':'query.modified_move_speed > 0.01'}]},'render_controllers':['controller.render.hakkai.beast']}}})
animation_data={'format_version':'1.8.0','animations':{'animation.hakkai.war_sentry.walk':{'loop':True,'bones':{'leftleg':{'rotation':['math.cos(query.anim_time * 300) * 19',0,0]},'rightleg':{'rotation':['math.cos(query.anim_time * 300 + 180) * 19',0,0]}}},'animation.hakkai.war_sentry.fire':{'loop':False,'animation_length':.35,'bones':{'turret':{'rotation':{'0.0':[0,0,0],'0.08':[-20,0,0],'0.35':[0,0,0]}},'body':{'rotation':{'0.0':[0,0,0],'0.08':[-4,0,0],'0.35':[0,0,0]}}}}}}
animation_data['animations']['animation.hakkai.war_sentry.step']={'loop': False, 'animation_length': 0.5, 'bones': {'leftleg': {'rotation': {'0.0': [0, 0, 0], '0.125': [16, 0, 0], '0.375': [-16, 0, 0], '0.5': [0, 0, 0]}}, 'rightleg': {'rotation': {'0.0': [0, 0, 0], '0.125': [-16, 0, 0], '0.375': [16, 0, 0], '0.5': [0, 0, 0]}}}}
put(P/'animations/war_sentry.animation.json',animation_data)
im=Image.new('RGBA',(256,256),(24,32,39,255));draw=ImageDraw.Draw(im)
for i,col in enumerate(['#354957','#7a909a','#2a3540','#ab8550','#5cdddd','#182b35','#e3c577']):
 x,y=(i%4)*64,(i//4)*64;draw.rectangle((x,y,x+63,y+63),fill=col)
 for j in range(6,60,11):draw.line((x+3,y+j,x+60,y+j),fill='#9aa9a8',width=1)
 for xx in (5,57):
  for yy in (5,57):draw.ellipse((x+xx-2,y+yy-2,x+xx+2,y+yy+2),fill='#d0bc86')
png(P/'textures/entity/war_sentry.png',im)
atlas=json.loads((P/'textures/item_texture.json').read_text());translations={'ja_JP':{},'en_US':{}}
for name,jp,en in [('war_sentry_frame','支援ロボットフレーム','Support Sentry Frame'),('war_sentry_controller','支援ロボット制御器','Support Sentry Controller')]:
 control=name.endswith('controller');components={'minecraft:display_name':{'value':f'item.hakkai:{name}.name'},'minecraft:icon':f'hakkai_{name}','minecraft:max_stack_size':1 if control else 64}
 if control:components.update({'minecraft:use_modifiers':{'use_duration':.1,'movement_modifier':1.0},'hakkai:use':{},'minecraft:interact_button':'action.interact.hakkai.use'})
 put(B/f'items/{name}.json',{'format_version':'1.26.0','minecraft:item':{'description':{'identifier':f'hakkai:{name}','menu_category':{'category':'equipment' if control else 'items'}},'components':components}})
 icon=Image.new('RGBA',(64,64));draw=ImageDraw.Draw(icon)
 if not control:
  draw.rounded_rectangle((7,14,57,49),radius=5,fill='#233542',outline='#b5c4c4',width=2);draw.rectangle((12,19,51,42),fill='#71868e');draw.rectangle((19,21,44,29),fill='#243d49');draw.rectangle((23,23,40,26),fill='#5ee2de');draw.rectangle((13,48,23,55),fill='#364751');draw.rectangle((41,48,51,55),fill='#364751');draw.rectangle((4,25,10,39),fill='#b49358')
 else:
  draw.rounded_rectangle((14,7,50,57),radius=5,fill='#233542',outline='#b5c4c4',width=2);draw.rectangle((19,12,45,31),fill='#71868e');draw.rectangle((22,16,42,25),fill='#5ee2de');draw.polygon([(25,35),(38,35),(44,40),(38,45),(25,45),(20,40)],fill='#c5a76b');draw.rectangle((22,50,42,52),fill='#a6b4aa')
 base=f'hakkai_{name}';tex=P/'textures/items';png(tex/(base+'.png'),icon);alpha=icon.getchannel('A');normal=Image.new('RGBA',icon.size,(128,128,255,0));normal.putalpha(alpha);png(tex/(base+'_normal.png'),normal);mer=Image.new('RGBA',icon.size,(100,0,175,0));mer.putalpha(alpha);png(tex/(base+'_mer.png'),mer);put(tex/(base+'.texture_set.json'),{'format_version':'1.16.100','minecraft:texture_set':{'color':base,'normal':base+'_normal','metalness_emissive_roughness':base+'_mer'}})
 atlas['texture_data'][base]={'textures':'textures/items/'+base};translations['ja_JP'][f'item.hakkai:{name}.name']=jp;translations['en_US'][f'item.hakkai:{name}.name']=en
put(P/'textures/item_texture.json',atlas)
translations['ja_JP']['entity.hakkai:war_sentry.name']='支援ロボット';translations['en_US']['entity.hakkai:war_sentry.name']='Support Sentry'
for lang,pairs in translations.items():
 path=P/f'texts/{lang}.lang';lines=path.read_text(encoding='utf8').splitlines();lines=[line for line in lines if not any(line.startswith(k+'=') for k in pairs)];out[path]=('\n'.join(lines)+'\n'+''.join(f'{k}={v}\n' for k,v in pairs.items())).encode('utf8')
if args.check:
 stale=[str(p.relative_to(R)) for p,data in out.items() if not p.exists() or p.read_bytes()!=data]
 if stale:raise SystemExit('out of date: '+', '.join(stale))
else:
 for path,data in out.items():path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
print('Support sentry entity, rig, animation and items '+('verified' if args.check else 'generated')+'; rendering unverified')
