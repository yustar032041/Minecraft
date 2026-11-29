#!/usr/bin/env python3
"""Generate six mechanically layered blocky firearm models and individual material atlases.

Distinct receiver, slide/bolt, magazine/feed and other mechanism bones are
prepared for future animation. They remain rigid here: this generator does not
claim a client signal for synced magazine movement or customization. Rendering
and scale must be checked in Bedrock first/third person and multiplayer.
"""
import argparse, io, json, math, random
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]/'Hakkai_v7.1.0/ResourcePack'
names=['war_pistol','war_shotgun','war_rifle','war_machine_gun','war_cannon','war_sniper']
parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group();mode.add_argument('--write',action='store_true');mode.add_argument('--check',action='store_true');args=parser.parse_args()
outputs={}
def put(path,data):outputs[path]=data

def jbytes(obj):return (json.dumps(obj,indent=2)+'\n').encode()
def material(index):
 # Eight atlas panels retain the model's 128x128 UV coordinate system while
 # providing 1024px independently drawn material for each firearm.
 im=Image.new('RGBA',(1024,1024),(0,0,0,0));d=ImageDraw.Draw(im);rng=random.Random(33221+index*617)
 schemes=[[(28,42,50),(64,79,86),(149,164,164),(109,75,50),(36,100,96),(25,34,39),(186,151,85),(79,112,111)],[(39,39,42),(78,72,63),(165,150,130),(115,70,43),(78,94,91),(30,28,29),(194,145,83),(101,98,84)],[(29,43,47),(61,80,78),(149,174,165),(90,82,55),(52,107,91),(26,33,31),(186,164,95),(83,112,98)],[(39,40,47),(72,78,90),(153,162,177),(92,77,64),(55,94,113),(27,29,36),(177,157,105),(83,103,123)],[(48,39,40),(88,70,66),(178,151,132),(112,71,54),(109,79,64),(35,29,30),(215,155,97),(122,89,75)],[(29,37,48),(61,75,92),(155,175,191),(80,77,75),(59,90,125),(24,28,37),(182,164,124),(81,105,135)]]
 for tile,c in enumerate(schemes[index]):
  x=(tile%4)*256;y=(tile//4)*256
  for yy in range(256):
   v=5*math.sin(yy/9)+7*math.sin(yy/(48+tile));col=tuple(max(0,min(255,int(k+v))) for k in c);d.line((x,y+yy,x+255,y+yy),fill=(*col,255))
  d.rectangle((x+4,y+4,x+251,y+251),outline=(17,22,25,255),width=7);d.rectangle((x+15,y+15,x+240,y+240),outline=(185,180,151,255),width=2)
  for _ in range(48):
   xx=x+rng.randrange(24,226);yy=y+rng.randrange(24,226);shade=tuple(min(255,k+20) for k in c);d.line((xx,yy,min(x+235,xx+rng.randrange(4,26)),yy),fill=(*shade,255),width=1)
  for xx in (25,230):
   for yy in (25,230):d.ellipse((x+xx-5,y+yy-5,x+xx+5,y+yy+5),fill=(193,186,162,255));d.line((x+xx-3,y+yy,x+xx+3,y+yy),fill=(34,38,38,255),width=2)
  for j in range(index+1):d.rectangle((x+68+j*16,y+117,x+75+j*16,y+136),fill=(203,176,113,255))
 out=io.BytesIO();im.save(out,format='PNG',optimize=True);return out.getvalue()
def cube(origin,size,material):
 u=(material%4)*32;v=(material//4)*32
 return {'origin':origin,'size':size,'uv':{face:{'uv':[u,v],'uv_size':[32,32]} for face in ('north','south','east','west','up','down')}}

geos=[]
for index,name in enumerate(names):
 put(root/f'textures/items/hakkai_{name}_held.png',material(index))
 # Parent transforms preserve the previous grip alignment; child groups share
 # model-space coordinates, so neutral transforms keep the assembled shape.
 body=[cube([5,29,-1.4],[11,3.5,2.8],1),cube([6,25,-.9],[2.5,4,1.8],3),cube([14,27.5,-.65],[2,1.5,1.3],5),cube([16,30,-.65],[5,1.25,1.3],0),cube([20.5,29.8,-.8],[1,1.65,1.6],2),cube([8,30,-1.45],[4,.55,.1],7),
       cube([8.8,27.5,-.55],[.4,1.4,1.1],2),cube([8,27,-.65],[2,.35,1.3],0),cube([6.4,32.7,-.4],[1,.6,.8],2),cube([14.1,32.7,-.4],[1,.6,.8],2),cube([5.4,30,-1.5],[.5,.5,.1],6),cube([13.4,30,-1.5],[.5,.5,.1],6)]
 slide=[cube([6,32,-1.15],[9,1,2.3],0),cube([11,31.6,-1.48],[2.2,.55,.12],5),cube([11.3,31.7,-1.61],[1,.35,.12],2)]
 magazine=[];mechanism=[]
 if name=='war_pistol':
  magazine += [cube([6.1,24.6,-.95],[2.4,.45,1.9],5),cube([6.5,24.45,-.75],[1.6,.18,1.5],6)]
  slide += [cube([7,33,-.6],[.5,.45,1.2],2),cube([13.8,33,-.6],[.5,.45,1.2],2)]
  mechanism += [cube([14.5,31.1,-1.58],[.6,.35,.15],6)]
 else:
  body += [cube([0,28.3,-1],[5,2.6,2],3),cube([-1,27.5,-1.25],[1.4,3.8,2.5],0),cube([.2,29.2,-1.07],[3,.45,.15],6)]
  magazine += [cube([10,26,-1],[3,3,2],0),cube([10,25.7,-1.05],[3,.35,2.1],2)]
  mechanism += [cube([16.3,31.4,-.85],[3,.3,1.7],1),cube([17.1,31.75,-.5],[.6,.5,1],2)]
 if name=='war_shotgun':
  body += [cube([16,28.8,-.7],[7,1,1.4],2),cube([17,30.2,-.7],[7,1,1.4],2)]
  mechanism += [cube([11,28.1,-1.45],[4,1,2.9],3),cube([11.4,28,-1.5],[.35,1.15,.15],6),cube([14,28,-1.5],[.35,1.15,.15],6)]
 elif name=='war_rifle':
  body += [cube([9,33,-.65],[4,1.3,1.3],0),cube([10,33.2,-.7],[2,.6,1.4],4)]
  magazine += [cube([10,24.5,-.85],[3,2,1.7],6),cube([10.4,25,-.98],[.35,1.4,.1],5),cube([12.1,25,-.98],[.35,1.4,.1],5)]
  mechanism += [cube([15,31.7,-.9],[4,.35,1.8],5),cube([15.4,31.85,-1],[.35,.35,2],2),cube([17.2,31.85,-1],[.35,.35,2],2)]
 elif name=='war_machine_gun':
  body += [cube([15,29,-1.7],[5,3,3.4],0),cube([20,25,-1.2],[.5,4,.5],2),cube([20,25,1],[.5,4,.5],2)]
  magazine += [cube([17,26.5,-1],[4,2,2],6),cube([17.1,26.4,-1.1],[.5,2.2,.2],5),cube([20.3,26.4,-1.1],[.5,2.2,.2],5)]
  mechanism += [cube([16,30,-1.82],[3,.45,.16],2),cube([16,29.1,1.72],[3,.45,.16],2)]
 elif name=='war_cannon':
  body += [cube([14,28.5,-2.2],[9,4.5,4.4],0),cube([21,28,-2.5],[2.5,5.5,5],2),cube([8,33,-1],[5,1.5,2],4)]
  magazine += [cube([10.6,25,-.75],[1.5,1,1.5],6)]
  mechanism += [cube([14,32.8,-2.25],[7,.3,4.5],1),cube([15,33.15,-.9],[1,.45,1.8],6),cube([19,33.15,-.9],[1,.45,1.8],6)]
 elif name=='war_sniper':
  body += [cube([16,30,-.45],[10,1,1],2),cube([23,26,-1.1],[.4,4,.4],2),cube([23,26,.7],[.4,4,.4],2)]
  mechanism += [cube([10,33,-.7],[6,1.5,1.4],5),cube([10,33,-.8],[1,1.6,1.6],4),cube([15,33,-.8],[1,1.6,1.6],4),cube([12,34.5,-.35],[2,.35,.7],6),cube([12,30.8,-1.9],[2,.4,.3],2),cube([13.6,30,-1.85],[.35,1.15,.35],2)]
 bones=[{'name':'prop','binding':'q.item_slot_to_bone_name(c.item_slot)','pivot':[0,24,0]},
        {'name':'weapon','parent':'prop','pivot':[0,24,0],'rotation':[0,0,45],'cubes':body},
        {'name':'slide','parent':'weapon','pivot':[10,32,0],'cubes':slide},
        {'name':'magazine','parent':'weapon','pivot':[11,29,0],'cubes':magazine},
        {'name':'mechanism','parent':'weapon','pivot':[14,30,0],'cubes':mechanism}]
 geos.append({'description':{'identifier':f'geometry.hakkai.{name}_held','texture_width':128,'texture_height':128,'visible_bounds_width':4,'visible_bounds_height':4,'visible_bounds_offset':[0,1,0]},'bones':bones})
 a=json.loads((root/'attachables/gear_001.json').read_text());desc=a['minecraft:attachable']['description'];desc['identifier']='hakkai:'+name;desc['textures']['default']=f'textures/items/hakkai_{name}_held';desc['geometry']['default']=f'geometry.hakkai.{name}_held';put(root/f'attachables/{name}.json',jbytes(a))
put(root/'models/entity/war_held.geo.json',jbytes({'format_version':'1.16.0','minecraft:geometry':geos}))
if args.check:
 stale=[str(p.relative_to(root)) for p,data in outputs.items() if not p.exists() or p.read_bytes()!=data]
 if stale:raise SystemExit('out of date: '+', '.join(stale))
else:
 for path,data in outputs.items():path.write_bytes(data)
print('6 layered firearm models and independent material atlases '+('verified' if args.check else 'generated')+'; parts are rigid, rendering unverified')
