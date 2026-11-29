#!/usr/bin/env python3
"""Generate six individually staged firearm player motions. Rendering unverified."""
import argparse,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'Hakkai_v7.1.0/ResourcePack/animations/war_firearms.animation.json'
# Reload motions: right arm, left arm, torso and held-item movement. Frames are
# hand-authored poses for opening, handling ammunition, and closing/chambering.
PROFILES={
 'pistol':(30,12, [(-65,5,18),(-52,-16,-42),(2,-8,0),(-12,4,8)], [(-52,10,30),(-94,-32,-30),(4,-13,3),(-24,8,20)], [(-90,-4,8),(-74,-5,-15),(-2,5,0),(-5,0,5)], 12),
 'shotgun':(40,24,[(-75,8,20),(-62,-10,-40),(4,-10,0),(-18,3,15)], [(-62,6,30),(-118,-28,-18),(8,-18,2),(-28,6,25)], [(-100,-8,5),(-90,-8,-20),(-3,8,0),(-14,0,-5)], 23),
 'rifle':(40,6,[(-78,8,15),(-52,-12,-38),(3,-12,0),(-14,5,12)], [(-68,10,25),(-112,-24,-25),(5,-15,2),(-24,9,19)], [(-98,-5,4),(-87,-8,-18),(-3,8,0),(-11,1,-4)], 14),
 'machine_gun':(55,4,[(-72,10,18),(-60,-8,-42),(6,-16,1),(-20,6,17)], [(-58,12,28),(-124,-30,-24),(10,-20,4),(-32,9,26)], [(-102,-4,3),(-95,-10,-23),(-5,10,0),(-15,2,-6)], 18),
 'cannon':(60,38,[(-60,14,26),(-58,-12,-48),(10,-18,3),(-28,8,24)], [(-48,16,34),(-130,-35,-28),(15,-25,5),(-42,12,32)], [(-92,-8,8),(-100,-14,-30),(-8,14,-3),(-22,2,-8)], 34),
 'sniper':(50,40,[(-80,6,15),(-54,-14,-38),(2,-12,0),(-16,4,12)], [(-66,10,25),(-105,-28,-25),(6,-16,2),(-27,8,20)], [(-104,-6,4),(-96,-10,-18),(-4,8,0),(-18,2,-6)], 27),
}
BONES=('rightarm','leftarm','body','rightitem')
# Multiple distinct hand/torso/item beats per reload phase.  Each phase begins
# and ends at neutral, so skipped cues and canceled/overlapping clips cannot
# leave an intentionally held pose. These are player bones, not the gun rig.
RELOAD_CURVES={
 'reload_open':([0,.18,.4,.6,.8,1],[[0,.4,.9,1,.62,0],[0,.65,1,.72,.4,0],[0,.25,.75,1,.55,0],[0,.5,1,.83,.5,0]]),
 'reload_feed':([0,.16,.34,.52,.7,.86,1],[[0,.35,.7,.88,.65,.35,0],[0,.7,1,.58,.95,.4,0],[0,.28,.6,.9,.72,.35,0],[0,.42,.85,.7,.92,.36,0]]),
 'reload_close':([0,.2,.42,.62,.8,1],[[0,.45,1,.7,.3,0],[0,.32,.82,1,.45,0],[0,.4,.9,.67,.3,0],[0,.55,1,.55,.23,0]]),
}
def motion(duration,pose,phase=None):
 end=round(duration,3)
 if phase not in RELOAD_CURVES:
  mid=round(duration*.48,3)
  return {'loop':False,'animation_length':end,'bones':{bone:{'rotation':{'0.0':[0,0,0],f'{mid:.3f}':list(v),f'{end:.3f}':[0,0,0]}} for bone,v in zip(BONES,pose)}}
 times,curves=RELOAD_CURVES[phase];bones={}
 for bone,values,curve in zip(BONES,pose,curves):
  frames={f'{round(duration*t,3):.3f}':[round(v*f,3) for v in values] for t,f in zip(times,curve)}
  bones[bone]={'rotation':frames}
 return {'loop':False,'animation_length':end,'bones':bones}

def generate():
 out={}
 for name,(reload,delay,opening,feed,close,kick) in PROFILES.items():
  first=max(1,(reload+2)//4);last=max(first+1,(reload*7+5)//10);lengths=(first/20,(last-first)/20,(reload-last)/20)
  for phase,length,pose in zip(('reload_open','reload_feed','reload_close'),lengths,(opening,feed,close)):
   out[f'animation.hakkai.gun_{name}_{phase}']=motion(length,pose,phase)
  # Recoil finishes before even the automatic weapons' next shot.
  duration=min(.16,delay/20)
  for phase,factor in [('fire',1),('fire_aimed',.65)]:
   pose=[(-kick*factor,0,2*factor),(-kick*.5*factor,0,-2*factor),(-kick*.22*factor,0,0),(-kick*.8*factor,0,0)]
   out[f'animation.hakkai.gun_{name}_{phase}']=motion(duration,pose)
  out[f'animation.hakkai.gun_{name}_aim_enter']=motion(.25,[tuple(round(v*.42,2) for v in bone) for bone in close])
  out[f'animation.hakkai.gun_{name}_empty']=motion(.25,[(-10-kick*.3,0,8),(-8,0,-6),(0,3,0),(0,0,6+kick*.1)])
 return (json.dumps({'format_version':'1.8.0','animations':out},indent=2)+'\n').encode()
if __name__=='__main__':
 ap=argparse.ArgumentParser();g=ap.add_mutually_exclusive_group(required=True);g.add_argument('--write',action='store_true');g.add_argument('--check',action='store_true');args=ap.parse_args();data=generate()
 if args.write:OUT.write_bytes(data)
 elif not OUT.exists() or OUT.read_bytes()!=data:raise SystemExit('firearm animations out of date')
 print('42 firearm player animation clips '+('written' if args.write else 'verified')+'; in-game rendering unverified')
