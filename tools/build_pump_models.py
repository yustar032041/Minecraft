#!/usr/bin/env python3
"""Replace flat directional pump cubes with distinct pipe-shaped block models.
These are static visual meshes; the existing pump simulation is unchanged.
"""
import json
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]/'addons/hakkai';bp=root/'BehaviorPack';rp=root/'ResourcePack'
def put(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
colors=['#405761','#aa7d44','#263740','#9fbbb9'];im=Image.new('RGBA',(128,128),'#00000000');d=ImageDraw.Draw(im)
for i,color in enumerate(colors):
 x=(i%2)*64;y=(i//2)*64;d.rectangle((x,y,x+63,y+63),fill=color)
 for a in range(8,64,16):d.line((x,y+a,x+63,y+a),fill='#6b7870' if i in (0,2) else '#ccad78',width=1)
 for x1,y1 in ((5,5),(57,5),(5,57),(57,57)):d.ellipse((x+x1-2,y+y1-2,x+x1+2,y+y1+2),fill='#d5c590',outline='#263035')
tex=rp/'textures/blocks';key='hakkai_fluid_pump_3d';im.save(tex/(key+'.png'));alpha=im.getchannel('A');normal=Image.new('RGBA',im.size,(128,128,255,0));normal.putalpha(alpha);normal.save(tex/(key+'_normal.png'));mer=Image.new('RGBA',im.size,(80,0,180,0));mer.putalpha(alpha);mer.save(tex/(key+'_mer.png'));put(tex/(key+'.texture_set.json'),{'format_version':'1.16.100','minecraft:texture_set':{'color':key,'normal':key+'_normal','metalness_emissive_roughness':key+'_mer'}})
atlasp=rp/'textures/terrain_texture.json';atlas=json.loads(atlasp.read_text());atlas['texture_data'][key]={'textures':'textures/blocks/'+key};put(atlasp,atlas)
# Coordinates below are relative to the centre of a block, output to +X.
boxes=[((-5,-5,-5),(10,10,10),0),((-8,-3,-3),(3,6,6),2),((5,-3,-3),(3,6,6),1),((-8,-4,-4),(1,8,8),0),((7,-4,-4),(1,8,8),1),((-3,5,-3),(6,2,6),3),((-2,7,-2),(4,1,4),2)]
transforms={'':lambda x,y,z:(x,y,z),'_west':lambda x,y,z:(-x,y,-z),'_north':lambda x,y,z:(z,y,-x),'_south':lambda x,y,z:(-z,y,x),'_up':lambda x,y,z:(-y,x,z),'_down':lambda x,y,z:(y,-x,z)}
geos=[]
for suffix,rotate in transforms.items():
 cubes=[]
 for origin,size,material in boxes:
  a=rotate(*origin);b=rotate(*(origin[i]+size[i] for i in range(3)));lo=[min(a[i],b[i]) for i in range(3)];hi=[max(a[i],b[i]) for i in range(3)];lo[1]+=8
  uv=[(material%2)*64,(material//2)*64];faces={side:{'uv':uv,'uv_size':[64,64]} for side in ('north','south','east','west','up','down')}
  cubes.append({'origin':lo,'size':[hi[i]-min(a[i],b[i]) for i in range(3)],'uv':faces})
 name='fluid_pump'+suffix;geometry='geometry.hakkai.'+name+'_3d';geos.append({'description':{'identifier':geometry,'texture_width':128,'texture_height':128},'bones':[{'name':'pump','pivot':[0,0,0],'cubes':cubes}]})
 path=bp/'blocks'/f'{name}.json';block=json.loads(path.read_text());block['minecraft:block']['components']['minecraft:geometry']=geometry;block['minecraft:block']['components']['minecraft:material_instances']={'*':{'texture':key,'render_method':'opaque'}};put(path,block)
put(rp/'models/blocks/fluid_pumps.geo.json',{'format_version':'1.12.0','minecraft:geometry':geos})
print('six directional 3D pump models; client rendering unverified')

# Reapply distinct artwork after this legacy generator.
import subprocess,sys
subprocess.run([sys.executable,str(Path(__file__).with_name('build_unique_directional_art.py')),'--write'],check=True)
