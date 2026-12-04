#!/usr/bin/env python3
"""Eight independent appearances for the king's short-lived guardian summons.

Each design retains the corresponding guardian's animated bone names so that
existing walk/attack tracks still target the same joints. A separately baked
UV atlas, ornate armor, crest and face details make the summons distinguishable
from the normal guardians; gameplay, hitboxes and existing assets are untouched.
These are authored prototypes, not a claim of Bedrock rendering or final art.
"""
import argparse,hashlib,io,json,random
from pathlib import Path
from PIL import Image,ImageDraw,ImageEnhance
from build_forest_wild_art import c,bone,bake,PALETTE,surface,tint
from build_guardian_appearances import MATERIAL,DESIGNS

ROOT=Path(__file__).resolve().parents[1]
RP=ROOT/'addons/hakkai/ResourcePack'
# Eight distinct heraldic colors and names follow the existing eight realms.
REALMS=[('wind',(114,168,96)),('grove',(65,135,99)),('dune',(206,158,83)),('ice',(101,183,209)),('storm',(181,137,58)),('abyss',(142,95,180)),('sky',(119,182,202)),('clock',(190,126,76))]
PALETTE.update({'king_summon_hide':(66,63,75),'king_summon_plate':(53,45,65),'king_summon_rim':(198,157,78),'king_summon_jewel':(103,158,180)})

def design(index):
 model=json.loads((RP/f'models/entity/guardian_{index}.geo.json').read_text())['minecraft:geometry'][0]
 bones=model['bones'];body=f'g{index}_body';head=f'g{index}_head'
 assert body in {b['name'] for b in bones} and head in {b['name'] for b in bones}
 # Preserve each original animated pivot and all body-part positions. Re-bake
 # each surface into a different UV layout instead of reusing the old atlas.
 for b in bones:
  for cube in b.get('cubes',[]):
   cube.pop('uv',None);name=b['name']
   cube['material']='king_summon_rim' if '_detail_' in name else 'king_summon_hide'
 # Regal bridles and a crown are child bones, so the ordinary per-realm head
 # and torso animation moves the decorations with them.
 crown=[c([-3.8,16.1,-6.8],[7.6,.8,2.1],'king_summon_rim'),
        c([-3.8,16.8,-6.7],[1,2,1.6],'king_summon_plate'),
        c([2.8,16.8,-6.7],[1,2,1.6],'king_summon_plate'),
        c([-.8,17,-7.05],[1.6,2.7,1.7],'king_summon_jewel'),
        c([-2.8,15.3,-9.3],[5.6,.65,.5],'king_summon_rim')]
 # Unique ornaments add silhouette variation without modifying the attack rig.
 extras=[
  [c([-5.8,18.3,-6.7],[2.2,.7,1.2],'king_summon_rim'),c([3.6,18.3,-6.7],[2.2,.7,1.2],'king_summon_rim')],
  [c([-4.5,18.4,-6.1],[2,1.2,1.2],'king_summon_jewel'),c([2.5,18.4,-6.1],[2,1.2,1.2],'king_summon_jewel')],
  [c([-3,18.4,-6.4],[6,.6,1],'king_summon_rim'),c([-.55,19,-6.5],[1.1,1.4,1.1],'king_summon_jewel')],
  [c([-3.1,18.4,-6.5],[1,3,1],'king_summon_jewel'),c([2.1,18.4,-6.5],[1,3,1],'king_summon_jewel')],
  [c([-5,18,-6.4],[2.5,.8,1.2],'king_summon_jewel'),c([2.5,19,-6.4],[2.5,.8,1.2],'king_summon_jewel')],
  [c([-3.5,18.2,-6.3],[1.8,1.8,1.5],'king_summon_jewel'),c([1.7,18.2,-6.3],[1.8,1.8,1.5],'king_summon_jewel')],
  [c([-5,18,-6.2],[2.6,.7,1],'king_summon_rim'),c([2.4,18,-6.2],[2.6,.7,1],'king_summon_rim')],
  [c([-2,18.3,-6.5],[4,1,1.4],'king_summon_rim'),c([-.65,19.3,-6.7],[1.3,1.4,1.7],'king_summon_jewel')],
 ]
 crown.extend(extras[index]);bones.append(bone(f'kg{index}_crown',[0,16,-6],crown,head))
 # The dark saddle, golden rails and central badge create an immediately
 # readable silhouette even at typical game distance.
 armor=[c([-3.1,13.5,-3.8],[6.2,.8,6.8],'king_summon_plate'),
        c([-3.4,14.2,-3.9],[.65,.55,7],'king_summon_rim'),
        c([2.75,14.2,-3.9],[.65,.55,7],'king_summon_rim'),
        c([-.8,14.3,-1.5],[1.6,.7,2],'king_summon_jewel'),
        c([-3.4,11.2,-4.65],[.5,2.3,1.2],'king_summon_rim'),
        c([2.9,11.2,-4.65],[.5,2.3,1.2],'king_summon_rim')]
 bones.append(bone(f'kg{index}_regalia',[0,13,0],armor,body))
 return bones

def painter(index):
 realm,color=REALMS[index];source=Image.open(MATERIAL/f"{DESIGNS[index]['material']}.png").convert('RGB');sw,sh=source.size
 def paint(mat,w,h,seed,face,part,ci):
  rng=random.Random('king-unique/'+seed)
  if mat=='king_summon_hide':
   cw=min(sw,max(48,int(w*3)));ch=min(sh,max(48,int(h*3)))
   x=rng.randrange(sw-cw+1);y=rng.randrange(sh-ch+1)
   im=source.crop((x,y,x+cw,y+ch)).resize((w,h),Image.Resampling.LANCZOS)
   im=ImageEnhance.Contrast(im).enhance(1.16);im=Image.blend(im,Image.new('RGB',(w,h),(33,29,48)),.27).convert('RGBA')
  else:
   im=surface(mat,w,h,seed,face,'king_guardian',ci)
   if mat=='king_summon_jewel':im=Image.blend(im,Image.new('RGBA',(w,h),(*color,255)),.68)
  d=ImageDraw.Draw(im)
  if mat=='king_summon_plate' and w>8 and h>8:
   d.rectangle((1,1,w-2,h-2),outline=(191,150,80,255),width=max(1,min(w,h)//24))
   for frac in (.2,.8):
    x,y=w*frac,h*.5;r=max(1,min(w,h)//18);d.ellipse((x-r,y-r,x+r,y+r),fill=(233,197,116,255))
  if mat=='king_summon_jewel' and w>8 and h>8:
   d.polygon([(w*.5,h*.12),(w*.82,h*.5),(w*.5,h*.88),(w*.18,h*.5)],outline=(244,226,171,255),width=max(1,min(w,h)//18))
  # Flank royal seal: unique per realm, distinct from ordinary guardians' marks.
  if part==f'g{index}_body' and ci==0 and face in ('west','east') and min(w,h)>=20:
   cx,cy=w*.53,h*.48;r=min(w,h)*.27;stroke=max(2,int(min(w,h)*.035))
   d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=(30,28,42,230),outline=(226,182,99,255),width=stroke)
   d.ellipse((cx-r*.78,cy-r*.78,cx+r*.78,cy+r*.78),outline=(*color,255),width=stroke)
   for j in range(index+1):
    x=cx-r*.65+(j+.5)*r*1.3/(index+1);d.line((x,cy-r*.4,x,cy+r*.4),fill=(238,224,178,255),width=max(1,stroke//2))
  # Sharper armored eyes and nose, painted only on the respective head faces.
  if part==f'g{index}_head' and ci==0 and face in ('west','east') and min(w,h)>=16:
   x,y=w*.36,h*.39;rx=max(2,w*.09);ry=max(2,h*.08)
   d.polygon([(x-rx,y),(x,y-ry),(x+rx,y),(x,y+ry)],fill=(21,24,33,255),outline=(236,193,100,255))
   d.line((x-rx*.6,y,x+rx*.6,y),fill=(*color,255),width=max(1,int(ry*.5)))
  if part==f'g{index}_head' and ci==1 and face=='north' and min(w,h)>=12:
   for x in (.3,.7):d.ellipse((w*x-w*.025,h*.55,w*x+w*.025,h*.68),fill=(24,23,30,255))
  return im
 return paint

def build(index):
 out=bake(f'king_guardian_{index}','',design(index),painter(index),lambda mat:(125,0,155,255) if mat in ('king_summon_rim','king_summon_plate') else (0,0,185,255))
 path=RP/f'models/entity/king_guardian_{index}.geo.json';o=json.loads(out[path]);o['minecraft:geometry'][0]['description'].update(visible_bounds_width=4,visible_bounds_height=4,visible_bounds_offset=[0,1,0]);out[path]=(json.dumps(o,ensure_ascii=False,indent=2)+'\n').encode()
 key=f'king_guardian_{index}';ts={'format_version':'1.16.100','minecraft:texture_set':{'color':key,'metalness_emissive_roughness':key+'_mer','normal':key+'_n'}}
 out[RP/f'textures/entity/{key}.texture_set.json']=(json.dumps(ts,indent=2)+'\n').encode()
 return out

def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true');a=p.parse_args()
 if a.write==a.check:p.error('choose --write or --check')
 for i in range(8):
  for path,data in build(i).items():
   if a.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
   elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'King guardian appearance stale: {path}')
 print('Eight independent king guardian appearance prototypes:', 'written' if a.write else 'verified')
if __name__=='__main__':main()
