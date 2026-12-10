#!/usr/bin/env python3
"""Draw small original 32px industrial-war icons and their flat PBR maps."""
import argparse,json
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]; bp=root/'addons/hakkai/BehaviorPack/items';rp=root/'addons/hakkai/ResourcePack';tex=rp/'textures/items'
names={'war_pistol':('戦役ピストル','Campaign Pistol'),'war_shotgun':('戦役ショットガン','Campaign Shotgun'),'war_rifle':('戦役アサルトライフル','Campaign Assault Rifle'),'war_machine_gun':('戦役機関銃','Campaign Machine Gun'),'war_ammo':('戦役弾薬','Campaign Ammunition'),'war_receiver':('戦役用機関部','Campaign Receiver'),'war_cannon':('戦役携帯砲','Campaign Heavy Cannon'),'war_shell':('戦役砲弾','Campaign Cannon Shell'),'war_sniper':('戦役狙撃銃','Campaign Sniper Rifle'),'war_upgrade_core':('戦役強化核','Campaign Upgrade Core'),'war_optic_module':('精密照準部品','Precision Optic Module'),'war_stabilizer_module':('反動制御部品','Recoil Stabilizer Module'),'war_magazine_module':('拡張弾倉部品','Extended Magazine Module'),'war_cycle_module':('高速機構部品','Rapid Cycling Module'),'war_efficiency_module':('省力機構部品','Efficiency Module')}
parser=argparse.ArgumentParser();parser.add_argument('--only',action='append',choices=list(names));args=parser.parse_args()
if args.only:names={k:v for k,v in names.items() if k in set(args.only)}
atlas=json.loads((rp/'textures/item_texture.json').read_text())
for name,(jp,en) in names.items():
 gun=name not in ('war_ammo','war_receiver','war_shell','war_upgrade_core','war_optic_module','war_stabilizer_module','war_magazine_module','war_cycle_module','war_efficiency_module');components={'minecraft:display_name':{'value':f'item.hakkai:{name}.name'},'minecraft:icon':f'hakkai_{name}','minecraft:max_stack_size':1 if gun else 64}
 if gun:components.update({'minecraft:hand_equipped':True,'minecraft:use_modifiers':{'use_duration':20.0,'movement_modifier':0.8},'hakkai:use':{},'minecraft:interact_button':'action.interact.hakkai.use'})
 item={'format_version':'1.26.0','minecraft:item':{'description':{'identifier':f'hakkai:{name}','menu_category':{'category':'equipment' if gun else 'items'}},'components':components}}
 (bp/f'{name}.json').write_text(json.dumps(item,ensure_ascii=False,indent=2)+'\n')
 im=Image.new('RGBA',(32,32));d=ImageDraw.Draw(im);dark='#17232d';mid='#435769';light='#a8c2c6';gold='#d2ad61';accent='#65c9cf'
 if gun:
  if name=='war_pistol':
   d.polygon([(4,12),(21,12),(24,14),(27,14),(27,18),(17,19),(15,24),(13,28),(8,27),(10,19),(4,19)],fill=dark);d.rectangle((5,13,21,16),fill=mid);d.rectangle((6,13,18,13),fill=light);d.rectangle((11,20,13,25),fill=gold);d.rectangle((22,15,26,16),fill=mid)
  else:
   d.polygon([(2,14),(8,14),(10,11),(23,11),(23,13),(30,13),(30,17),(21,18),(19,21),(18,25),(14,25),(14,20),(10,20),(7,24),(3,24),(6,18),(2,18)],fill=dark);d.rectangle((10,12,22,16),fill=mid);d.rectangle((11,12,21,12),fill=light);d.rectangle((23,14,29,15),fill=mid);d.rectangle((15,20,17,23),fill=gold)
   if name=='war_shotgun':d.rectangle((21,10,28,11),fill=gold);d.rectangle((23,16,30,17),fill=light);d.rectangle((7,15,11,17),fill=gold)
   if name=='war_rifle':d.rectangle((14,9,19,10),fill=accent);d.polygon([(18,18),(21,18),(22,24),(20,25),(18,23)],fill=gold);d.rectangle((6,12,9,13),fill=light)
   if name=='war_sniper':d.rectangle((12,8,21,10),fill=dark);d.rectangle((13,8,20,8),fill=accent);d.rectangle((23,12,31,14),fill=light);d.rectangle((6,13,9,13),fill=gold)
   if name=='war_cannon':d.rectangle((21,9,30,13),fill=mid);d.rectangle((27,8,30,15),fill=gold);d.rectangle((12,9,19,10),fill=accent);d.line((22,18,27,26),fill=light,width=2)
   if name=='war_machine_gun':d.rectangle((22,10,30,11),fill=mid);d.rectangle((11,9,21,10),fill=gold);d.rectangle((20,18,25,23),fill=gold);d.line((24,17,28,26),fill=light,width=2);d.line((23,17,20,26),fill=light,width=2)
 elif name=='war_upgrade_core':
  d.polygon([(16,4),(27,10),(27,22),(16,28),(5,22),(5,10)],fill=dark);d.polygon([(16,7),(24,12),(24,20),(16,25),(8,20),(8,12)],fill=gold);d.ellipse((12,12,20,20),fill=accent)
 elif name=='war_optic_module':
  d.rounded_rectangle((3,11,28,20),radius=3,fill=dark);d.rectangle((7,12,23,18),fill=mid);d.ellipse((21,11,29,20),fill=accent);d.rectangle((10,21,20,24),fill=gold)
 elif name=='war_stabilizer_module':
  d.rounded_rectangle((5,10,27,22),radius=3,fill=dark);d.rectangle((7,12,25,20),fill=mid);d.rectangle((10,13,12,19),fill=accent);d.rectangle((15,13,17,19),fill=accent);d.rectangle((20,13,22,19),fill=accent)
 elif name=='war_magazine_module':
  d.polygon([(8,7),(21,7),(23,22),(19,27),(10,25)],fill=dark);d.polygon([(10,9),(19,9),(21,22),(18,24),(11,23)],fill=mid);d.rectangle((12,12,18,13),fill=gold);d.rectangle((12,17,18,18),fill=gold)
 elif name=='war_cycle_module':
  d.rounded_rectangle((4,8,28,24),radius=4,fill=dark);d.rectangle((7,11,25,21),fill=mid);d.polygon([(9,13),(16,16),(9,19)],fill=accent);d.polygon([(17,13),(24,16),(17,19)],fill=gold)
 elif name=='war_efficiency_module':
  d.rounded_rectangle((5,7,27,25),radius=4,fill=dark);d.rectangle((8,10,24,22),fill=mid);d.polygon([(18,10),(12,17),(16,17),(13,22),(22,14),(18,14)],fill=accent);d.line((7,25,25,25),fill=gold,width=2)
 elif name=='war_shell':
  d.polygon([(10,13),(13,6),(18,6),(21,13),(21,25),(10,25)],fill=dark);d.rectangle((12,13,19,23),fill=gold);d.rectangle((13,8,18,12),fill=light);d.rectangle((12,19,19,20),fill=accent)
 elif name=='war_ammo':
  for x in (5,12,19):d.polygon([(x,12),(x+2,8),(x+4,12),(x+4,23),(x,23)],fill=dark);d.rectangle((x+1,13,x+3,21),fill=gold);d.rectangle((x+1,10,x+3,12),fill=light)
 else:
  d.rounded_rectangle((4,8,27,24),radius=2,fill=dark);d.rectangle((6,10,25,21),fill=mid);d.rectangle((8,11,23,12),fill=light);d.rectangle((10,15,21,18),fill=accent);d.rectangle((11,22,19,26),fill=gold)
 im.save(tex/f'hakkai_{name}.png')
 alpha=im.getchannel('A');normal=Image.new('RGBA',im.size,(128,128,255,0));normal.putalpha(alpha);normal.save(tex/f'hakkai_{name}_normal.png');mer=Image.new('RGBA',im.size,(80,0,180,0));mer.putalpha(alpha);mer.save(tex/f'hakkai_{name}_mer.png')
 (tex/f'hakkai_{name}.texture_set.json').write_text(json.dumps({'format_version':'1.16.100','minecraft:texture_set':{'color':f'hakkai_{name}','normal':f'hakkai_{name}_normal','metalness_emissive_roughness':f'hakkai_{name}_mer'}},indent=2)+'\n')
 atlas['texture_data'][f'hakkai_{name}']={'textures':f'textures/items/hakkai_{name}'}
 for lang,value in [('ja_JP',jp),('en_US',en)]:
  path=rp/f'texts/{lang}.lang';text=path.read_text();key=f'item.hakkai:{name}.name=';lines=[x for x in text.splitlines() if not x.startswith(key)];path.write_text('\n'.join(lines)+f'\n{key}{value}\n')
(rp/'textures/item_texture.json').write_text(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n')
