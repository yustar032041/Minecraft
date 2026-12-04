#!/usr/bin/env python3
"""Create the remote, read-only strategic report item and crafting recipe."""
import json
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]/'addons/hakkai';bp=root/'BehaviorPack';rp=root/'ResourcePack'
def put(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
name='war_report';key='hakkai_'+name
put(bp/'items'/f'{name}.json',{'format_version':'1.26.0','minecraft:item':{'description':{'identifier':'hakkai:'+name,'menu_category':{'category':'items'}},'components':{'minecraft:display_name':{'value':f'item.hakkai:{name}.name'},'minecraft:icon':key,'minecraft:max_stack_size':1,'hakkai:use':{},'minecraft:interact_button':'action.interact.hakkai.use'}}})
put(bp/'recipes'/f'{name}.json',{'format_version':'1.21.90','minecraft:recipe_shapeless':{'unlock':[{'context':'AlwaysUnlocked'}],'description':{'identifier':'hakkai:'+name},'tags':['crafting_table'],'ingredients':[{'item':x} for x in ['minecraft:book','minecraft:compass','minecraft:copper_ingot']],'result':{'item':'hakkai:'+name,'count':1}}})
im=Image.new('RGBA',(64,64));d=ImageDraw.Draw(im);d.rounded_rectangle((6,5,57,58),radius=4,fill='#26313a',outline='#d4b773',width=3);d.rectangle((11,10,53,53),fill='#c8b88d',outline='#775b36',width=2)
for x in (20,30,40):d.line((x,12,x,51),fill='#968665',width=1)
for y in (20,30,40):d.line((13,y,51,y),fill='#968665',width=1)
d.polygon([(15,16),(27,14),(27,28),(18,29)],fill='#8a554b');d.polygon([(31,16),(47,16),(46,27),(33,27)],fill='#4c7189');d.polygon([(16,33),(29,31),(29,45),(15,47)],fill='#67845a');d.polygon([(33,31),(47,30),(48,45),(34,46)],fill='#9a7c4c');d.ellipse((26,26,38,38),fill='#293945',outline='#dfc47c',width=2);d.polygon([(32,27),(35,35),(32,33),(29,35)],fill='#ebd799')
tex=rp/'textures/items';im.save(tex/(key+'.png'));alpha=im.getchannel('A');normal=Image.new('RGBA',im.size,(128,128,255,0));normal.putalpha(alpha);normal.save(tex/(key+'_normal.png'));mer=Image.new('RGBA',im.size,(0,0,220,0));mer.putalpha(alpha);mer.save(tex/(key+'_mer.png'));put(tex/(key+'.texture_set.json'),{'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}})
a=rp/'textures/item_texture.json';atlas=json.loads(a.read_text(encoding='utf8'));atlas['texture_data'][key]={'textures':'textures/items/'+key};put(a,atlas)
for lang,value in [('ja_JP','九世界戦況表'),('en_US','Nine-World War Report')]:
 p=rp/'texts'/f'{lang}.lang';lines=[x for x in p.read_text(encoding='utf8').splitlines() if not x.startswith(f'item.hakkai:{name}.name=')];p.write_text('\n'.join(lines)+f'\nitem.hakkai:{name}.name={value}\n',encoding='utf8')
print('War report item, recipe and textures generated')
