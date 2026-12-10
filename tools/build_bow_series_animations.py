#!/usr/bin/env python3
"""Encode 5 deliberately light, hand-posed bow series (six motions each).

Each row: strike tick, finish tick, impact pose and follow-through pose.
Pose triples are body, right arm, left arm; legs counterbalance the body.
Skills and ultimates apply immediate script damage, so begin in impact pose.
Native arrows release before the shot recoil and keep their engine physics.
"""
import json, sys
from pathlib import Path

POSES={
 # Fire/dark: short snap followed by a forward-reaching recoil.
 'fire_shadow':[
  (4,10,'8 -20 6 -88 -28 28 -30 12 -14','14 25 -8 -100 30 -36 -35 -10 18'),
  (4,10,'8 22 -6 -92 26 -28 -32 -10 14','14 -28 8 -105 -32 36 -38 12 -18'),
  (1,9,'-8 -8 4 -88 -18 12 -105 20 -12','12 12 -5 -105 10 -18 -50 -8 10'),
  (1,12,'-10 -24 8 -120 -30 24 -90 28 -18','16 22 -8 -94 18 -26 -46 -12 16'),
  (1,15,'-14 -36 10 -145 -38 30 -108 34 -22','22 30 -10 -85 22 -30 -44 -18 22'),
  (1,19,'-20 -48 14 -160 -48 38 -120 42 -28','28 38 -12 -70 30 -38 -50 -24 28')],
 # Harbor/sea: broader, smooth weight shift and sweeping release.
 'harbor_sea':[
  (4,12,'5 30 -8 -82 32 -36 -40 -18 22','12 -34 10 -102 -32 38 -42 16 -20'),
  (4,12,'5 -28 8 -84 -30 32 -40 16 -20','12 36 -10 -100 34 -40 -42 -18 22'),
  (1,11,'-4 18 -6 -90 20 -18 -100 -24 18','10 -24 8 -108 -20 26 -48 14 -18'),
  (1,14,'-8 32 -10 -120 35 -30 -98 -32 24','14 -38 12 -95 -36 38 -50 22 -26'),
  (1,17,'-12 42 -12 -140 42 -38 -110 -38 30','18 -48 14 -88 -44 46 -50 28 -32'),
  (1,20,'-18 55 -16 -160 55 -48 -125 -50 38','24 -60 16 -75 -55 54 -55 36 -38')],
 # Sea/fire: crossed arms and a sharp opposite-side recovery.
 'sea_fire':[
  (4,11,'-2 -35 8 -100 -32 34 -65 28 -22','14 32 -8 -90 30 -32 -42 -22 22'),
  (4,12,'-2 35 -8 -100 32 -34 -65 -28 22','14 -32 8 -90 -30 32 -42 22 -22'),
  (1,10,'-8 -24 8 -96 -24 24 -105 28 -20','10 26 -8 -105 24 -26 -52 -20 20'),
  (1,13,'-10 -38 10 -128 -38 36 -100 36 -28','18 42 -10 -90 38 -38 -46 -28 30'),
  (1,16,'-16 -45 12 -145 -45 42 -118 42 -34','24 50 -12 -82 45 -46 -50 -32 34'),
  (1,20,'-22 -58 16 -165 -58 52 -130 52 -40','30 62 -16 -68 55 -56 -56 -40 42')],
 # Mist: restrained release, retreating posture and a soft sideways sweep.
 'mist_mist':[
  (4,12,'8 22 -6 -78 24 -24 -45 -16 16','2 -24 8 -96 -26 30 -40 16 -18'),
  (4,12,'8 -24 6 -80 -26 24 -45 16 -16','2 26 -8 -98 28 -30 -40 -16 18'),
  (1,12,'6 15 -5 -88 18 -16 -100 -22 16','-6 -18 6 -100 -18 22 -60 14 -14'),
  (1,14,'6 30 -8 -115 34 -28 -95 -32 24','-4 -36 10 -96 -32 34 -48 22 -22'),
  (1,18,'4 40 -10 -132 40 -34 -108 -38 28','-8 -44 12 -90 -40 40 -52 28 -26'),
  (1,20,'0 52 -12 -150 50 -42 -120 -46 34','-12 -58 14 -82 -50 48 -56 34 -32')],
 # Shadow/harbor: compact aim, narrow thrust and restrained recoil.
 'shadow_harbor':[
  (4,10,'-6 -16 5 -100 -18 18 -50 12 -12','8 20 -6 -110 18 -22 -48 -10 14'),
  (4,11,'-4 18 -5 -98 20 -20 -52 -12 12','10 -22 6 -108 -20 24 -48 10 -14'),
  (1,9,'-12 -8 3 -105 -12 10 -110 14 -10','4 8 -4 -112 8 -12 -66 -8 8'),
  (1,12,'-15 -20 6 -135 -22 20 -108 22 -16','12 16 -6 -106 14 -18 -58 -12 14'),
  (1,15,'-20 -28 8 -155 -30 26 -120 28 -20','16 22 -8 -98 18 -22 -60 -16 18'),
  (1,19,'-26 -35 10 -175 -38 32 -135 34 -26','22 28 -10 -88 24 -28 -65 -20 22')]
}
PHASES=('swing_a','swing_b','shot','skill','charged','ultimate')

def expand(text):
 v=list(map(int,text.split())); assert len(v)==9
 body,right,left=v[:3],v[3:6],v[6:9]
 # Mild leg counterbalance rather than a physical step or jump.
 return {'body':body,'rightarm':right,'leftarm':left,
         'rightleg':[round(-body[0]*.45),0,round(-body[2]*.3)],
         'leftleg':[round(body[0]*.4),0,round(body[2]*.3)]}

def build():
 result={}
 for key,rows in POSES.items():
  assert len(rows)==len(PHASES)
  for phase,(tick,end,first,second) in zip(PHASES,rows):
   a,b=expand(first),expand(second); length=end/20
   # Synchronous skills/ultimate and the already-fired arrow start at their
   # action pose; melee trace still has a small windup before its strike.
   immediate=phase not in ('swing_a','swing_b')
   bones={}
   for bone in a:
    track={'0.0':a[bone] if immediate else [0,0,0],f'{tick/20:.2f}':a[bone],f'{(tick+end)/40:.3f}':b[bone],f'{length:.2f}':[0,0,0]}
    bones[bone]={'rotation':track}
   result[f'animation.hakkai.bow_{key}_{phase}']={'loop':False,'animation_length':length,'bones':bones}
 return {'format_version':'1.8.0','animations':result}

path=Path('addons/hakkai/ResourcePack/animations/bow_series.animation.json')
content=json.dumps(build(),ensure_ascii=False,indent=2)+'\n'
if sys.argv[1:]==['--write']:path.write_text(content,encoding='utf8')
elif sys.argv[1:]==['--check']:
 if not path.exists() or path.read_text(encoding='utf8')!=content:raise SystemExit('bow animations out of date')
else:raise SystemExit('pass --write or --check')
print('5 bow series; 30 authored pose tracks')
