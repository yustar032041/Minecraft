#!/usr/bin/env python3
"""Generate the small static geothermal generator block and its visual assets."""
import json
from pathlib import Path
from PIL import Image,ImageDraw
r=Path(__file__).resolve().parents[1]/'Hakkai_v7.1.0';bp=r/'BehaviorPack';rp=r/'ResourcePack'
def write(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
name='geothermal_engine';key='hakkai_'+name
j=json.loads((bp/'blocks/factory_pipe.json').read_text());b=j['minecraft:block'];b['description']['identifier']='hakkai:'+name;b['components']['minecraft:display_name']='tile.hakkai:'+name+'.name';b['components']['minecraft:geometry']='geometry.hakkai.geothermal_engine';b['components']['minecraft:material_instances']={'*':{'texture':key,'render_method':'opaque'}};b['components']['minecraft:loot']='loot_tables/hakkai/blocks/'+name+'.json';b['components'].pop('minecraft:tick');write(bp/'blocks'/f'{name}.json',j)
write(bp/'loot_tables/hakkai/blocks'/f'{name}.json',{'pools':[{'rolls':1,'entries':[{'type':'item','name':'hakkai:'+name}]}]})
write(bp/'recipes'/f'{name}.json',{'format_version':'1.21.90','minecraft:recipe_shapeless':{'unlock':[{'context':'AlwaysUnlocked'}],'description':{'identifier':'hakkai:'+name},'tags':['crafting_table'],'ingredients':[{'item':x} for x in ['minecraft:furnace','minecraft:copper_block','minecraft:piston','hakkai:shaft']],'result':{'item':'hakkai:'+name,'count':1}}})
cubes=[{'origin':[-7,0,-7],'size':[14,2,14],'uv':[0,0]},{'origin':[-6,2,-6],'size':[12,9,12],'uv':[0,0]},{'origin':[-7,11,-7],'size':[14,2,14],'uv':[0,0]},{'origin':[-3,13,-3],'size':[6,3,6],'uv':[0,0]},{'origin':[-8,5,-2],'size':[16,3,4],'uv':[0,0]}]
write(rp/'models/blocks/geothermal_engine.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.hakkai.geothermal_engine','texture_width':128,'texture_height':128},'bones':[{'name':'engine','pivot':[0,0,0],'cubes':cubes}]}]})
im=Image.new('RGBA',(128,128),'#454743');d=ImageDraw.Draw(im)
for y in range(0,128,16):
 d.rectangle((0,y,127,y+13),fill='#565956');d.line((0,y+14,127,y+14),fill='#242927',width=2)
for x,y in ((8,8),(120,8),(8,120),(120,120),(34,34),(94,94)):d.ellipse((x-3,y-3,x+3,y+3),fill='#d7b878',outline='#2b2924')
d.rectangle((46,46,82,82),fill='#553425',outline='#bb8c52',width=3);d.polygon([(50,76),(58,59),(61,69),(69,51),(78,76)],fill='#eb7b32')
tex=rp/'textures/blocks';im.save(tex/(key+'.png'));alpha=im.getchannel('A');normal=Image.new('RGBA',im.size,(128,128,255,0));normal.putalpha(alpha);normal.save(tex/(key+'_normal.png'));mer=Image.new('RGBA',im.size,(80,0,190,0));mer.putalpha(alpha);mer.save(tex/(key+'_mer.png'));write(tex/(key+'.texture_set.json'),{'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}})
a=rp/'textures/terrain_texture.json';atlas=json.loads(a.read_text());atlas['texture_data'][key]={'textures':'textures/blocks/'+key};write(a,atlas)
for lang,value in [('ja_JP','地熱動力機関'),('en_US','Geothermal Engine')]:
 p=rp/'texts'/f'{lang}.lang';lines=[x for x in p.read_text(encoding='utf8').splitlines() if not x.startswith(f'tile.hakkai:{name}.name=')];p.write_text('\n'.join(lines)+f'\ntile.hakkai:{name}.name={value}\n',encoding='utf8')
print('Geothermal generator block and assets generated')
