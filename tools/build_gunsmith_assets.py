#!/usr/bin/env python3
"""Generate a small three-dimensional, manually operated gunsmith bench."""
import json
from pathlib import Path
from PIL import Image,ImageDraw
r=Path(__file__).resolve().parents[1]/'addons/hakkai';bp=r/'BehaviorPack';rp=r/'ResourcePack'
def write(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
name='gun_workbench';key='hakkai_'+name
j=json.loads((bp/'blocks/factory_pipe.json').read_text());b=j['minecraft:block'];b['description']['identifier']='hakkai:'+name;b['components']['minecraft:display_name']='tile.hakkai:'+name+'.name';b['components']['minecraft:geometry']='geometry.hakkai.gun_workbench';b['components']['minecraft:material_instances']={'*':{'texture':key,'render_method':'opaque'}};b['components']['minecraft:loot']='loot_tables/hakkai/blocks/'+name+'.json';b['components'].pop('minecraft:tick');b['components'].pop('hakkai:factory');b['components']['hakkai:gun_workbench']={};write(bp/'blocks'/f'{name}.json',j)
write(bp/'loot_tables/hakkai/blocks'/f'{name}.json',{'pools':[{'rolls':1,'entries':[{'type':'item','name':'hakkai:'+name}]}]})
write(bp/'recipes'/f'{name}.json',{'format_version':'1.21.90','minecraft:recipe_shapeless':{'unlock':[{'context':'AlwaysUnlocked'}],'description':{'identifier':'hakkai:'+name},'tags':['crafting_table'],'ingredients':[{'item':x} for x in ['minecraft:crafting_table','minecraft:iron_ingot','hakkai:war_receiver']],'result':{'item':'hakkai:'+name,'count':1}}})
cubes=[{'origin':[-8,11,-8],'size':[16,3,16],'uv':[0,0]},{'origin':[-7,0,-7],'size':[3,11,3],'uv':[0,0]},{'origin':[4,0,-7],'size':[3,11,3],'uv':[0,0]},{'origin':[-7,0,4],'size':[3,11,3],'uv':[0,0]},{'origin':[4,0,4],'size':[3,11,3],'uv':[0,0]},{'origin':[-3,14,-2],'size':[6,1,4],'uv':[0,0]},{'origin':[-2,15,-1],'size':[4,1,2],'uv':[0,0]}]
write(rp/'models/blocks/gun_workbench.geo.json',{'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':'geometry.hakkai.gun_workbench','texture_width':64,'texture_height':64},'bones':[{'name':'bench','pivot':[0,0,0],'cubes':cubes}]}]})
im=Image.new('RGBA',(64,64),'#51483d');d=ImageDraw.Draw(im)
for y in range(0,64,8):d.rectangle((0,y,63,y+6),fill=('#615444' if (y//8)%2 else '#756246'));d.line((0,y+7,63,y+7),fill='#302d29',width=1)
for x,y in ((4,3),(59,3),(4,59),(59,59),(25,28),(37,28)):d.ellipse((x-1,y-1,x+1,y+1),fill='#d0b979')
im.save(rp/f'textures/blocks/{key}.png');alpha=im.getchannel('A');normal=Image.new('RGBA',im.size,(128,128,255,0));normal.putalpha(alpha);normal.save(rp/f'textures/blocks/{key}_normal.png');mer=Image.new('RGBA',im.size,(48,0,205,0));mer.putalpha(alpha);mer.save(rp/f'textures/blocks/{key}_mer.png');write(rp/f'textures/blocks/{key}.texture_set.json',{'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}})
a=rp/'textures/terrain_texture.json';atlas=json.loads(a.read_text());atlas['texture_data'][key]={'textures':'textures/blocks/'+key};write(a,atlas)
for lang,value in [('ja_JP','銃カスタム台'),('en_US','Gunsmith Workbench')]:
 p=rp/'texts'/f'{lang}.lang';lines=[x for x in p.read_text(encoding='utf8').splitlines() if not x.startswith(f'tile.hakkai:{name}.name=')];p.write_text('\n'.join(lines)+f'\ntile.hakkai:{name}.name={value}\n',encoding='utf8')
print('Gunsmith workbench block, geometry, recipe and texture generated')
