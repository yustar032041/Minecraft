#!/usr/bin/env python3
"""Hand-posed, light staff and shield series. No combat rules here.
Rows give impact tick, recovery tick, and two poses (body, right arm, left arm).
The two swing poses meet the existing four-tick staff/trace launch. Skills and
ultimates are instant in gameplay, so start in their strike pose. Shield guard
entry is cosmetic, with an isolated left-arm variant for an offhand shield.
"""
import json,sys
from pathlib import Path
DATA={
('staff','earth_prism'):[
 (4,12,'-8 -28 8 -115 -28 26 -44 16 -14','10 24 -6 -96 20 -22 -36 -12 14'),
 (4,13,'-6 28 -8 -112 28 -26 -46 -16 14','10 -26 6 -98 -22 24 -38 12 -14'),
 (1,14,'-12 -30 8 -135 -30 28 -80 24 -20','14 18 -6 -96 18 -20 -40 -12 12'),
 (1,17,'-18 -38 10 -152 -38 32 -95 30 -24','20 26 -8 -85 24 -26 -42 -16 18'),
 (1,20,'-24 -48 12 -170 -48 40 -110 38 -30','26 34 -10 -75 30 -32 -48 -22 22')],
('staff','lake_sound'):[
 (4,13,'4 34 -10 -100 36 -30 -54 -24 20','12 -32 8 -108 -30 32 -42 20 -18'),
 (4,13,'4 -32 10 -102 -34 30 -54 24 -20','12 34 -8 -108 32 -32 -42 -20 18'),
 (1,15,'-4 40 -12 -130 42 -34 -82 -32 26','14 -38 10 -100 -36 34 -44 26 -22'),
 (1,18,'-8 48 -14 -148 50 -40 -98 -40 32','20 -46 12 -90 -42 42 -50 32 -28'),
 (1,20,'-14 60 -16 -165 60 -48 -112 -48 38','26 -56 14 -78 -52 50 -54 40 -34')],
('staff','sky_light'):[
 (4,10,'-14 -14 4 -122 -14 12 -42 10 -10','14 10 -4 -92 10 -12 -34 -8 8'),
 (4,11,'-12 16 -4 -120 16 -14 -44 -10 10','12 -12 4 -94 -10 12 -36 8 -8'),
 (1,12,'-18 -16 5 -145 -18 16 -84 14 -12','18 10 -4 -90 10 -12 -38 -8 8'),
 (1,15,'-24 -22 7 -160 -24 20 -100 18 -16','24 14 -6 -78 14 -16 -40 -10 12'),
 (1,19,'-30 -30 9 -175 -32 26 -115 24 -20','30 20 -8 -68 18 -20 -44 -14 16')],
('staff','snow_forest'):[
 (4,14,'6 28 -8 -96 30 -28 -62 -22 18','-2 -26 8 -106 -26 26 -44 18 -16'),
 (4,14,'6 -30 8 -98 -32 28 -62 22 -18','-2 28 -8 -106 28 -26 -44 -18 16'),
 (1,15,'4 36 -10 -125 38 -30 -92 -28 24','-6 -34 10 -102 -32 30 -48 24 -20'),
 (1,18,'0 44 -12 -142 46 -36 -105 -36 28','-10 -42 12 -92 -40 36 -52 30 -24'),
 (1,20,'-6 56 -14 -160 56 -42 -120 -44 34','-14 -52 14 -82 -50 44 -56 36 -30')],
('staff','time_water'):[
 (4,12,'-4 -32 8 -108 -34 30 -58 26 -22','8 32 -8 -104 30 -28 -48 -24 20'),
 (4,12,'-4 32 -8 -108 34 -30 -58 -26 22','8 -32 8 -104 -30 28 -48 24 -20'),
 (1,14,'-10 -42 10 -132 -42 36 -88 34 -28','12 40 -10 -98 38 -34 -50 -30 24'),
 (1,17,'-16 -52 12 -150 -52 42 -102 42 -34','18 50 -12 -88 48 -40 -54 -38 30'),
 (1,20,'-22 -64 16 -168 -62 50 -116 50 -40','24 60 -14 -76 58 -48 -60 -44 36')],
('shield','shadow_harbor'):[
 (4,11,'-8 -20 6 -90 -28 24 -40 14 -12','12 18 -6 -112 18 -20 -44 -12 12'),
 (4,12,'-6 22 -6 -94 24 -24 -40 -14 12','10 -20 6 -110 -20 22 -44 12 -12'),
 (1,13,'-14 -24 8 -120 -28 24 -70 20 -16','16 22 -8 -100 20 -22 -42 -14 14'),
 (1,16,'-18 -30 10 -135 -34 30 -82 24 -20','20 28 -10 -92 26 -28 -46 -18 18'),
 (1,19,'-22 -40 12 -152 -42 36 -95 32 -26','26 36 -12 -80 34 -34 -50 -24 22')],
('shield','fire_shadow'):[
 (4,10,'-14 -30 10 -102 -36 34 -36 18 -16','18 28 -8 -115 26 -30 -42 -16 16'),
 (4,11,'-10 32 -10 -100 34 -32 -38 -18 16','18 -30 8 -115 -28 30 -42 16 -16'),
 (1,12,'-20 -38 12 -130 -40 36 -72 26 -22','22 32 -10 -100 30 -30 -44 -20 18'),
 (1,15,'-24 -48 14 -148 -50 44 -84 34 -28','28 42 -12 -90 40 -38 -48 -26 24'),
 (1,19,'-30 -60 16 -165 -60 52 -98 42 -34','34 54 -14 -78 50 -46 -54 -34 30')],
('shield','harbor_sea'):[
 (4,13,'2 36 -10 -90 38 -34 -50 -22 20','12 -34 10 -112 -34 36 -48 20 -18'),
 (4,13,'2 -36 10 -92 -38 34 -50 22 -20','12 34 -10 -112 34 -36 -48 -20 18'),
 (1,15,'-6 44 -12 -120 46 -40 -80 -34 28','16 -42 12 -98 -40 40 -50 28 -24'),
 (1,18,'-10 54 -14 -138 55 -46 -94 -42 34','22 -52 14 -88 -50 48 -54 36 -30'),
 (1,20,'-16 65 -16 -155 65 -54 -110 -50 40','28 -62 16 -76 -60 54 -58 42 -36')],
('shield','sea_fire'):[
 (4,11,'-4 -38 10 -96 -40 36 -54 28 -24','14 36 -10 -108 34 -34 -46 -24 22'),
 (4,12,'-4 38 -10 -98 40 -36 -54 -28 24','14 -36 10 -108 -34 34 -46 24 -22'),
 (1,14,'-10 -48 12 -125 -48 42 -84 38 -32','18 46 -12 -96 44 -42 -48 -34 28'),
 (1,17,'-16 -56 14 -142 -56 48 -98 44 -38','24 54 -14 -86 52 -48 -52 -40 34'),
 (1,20,'-22 -68 16 -160 -68 56 -112 52 -44','30 64 -16 -74 62 -56 -56 -46 40')],
('shield','mist_mist'):[
 (4,13,'8 26 -8 -88 28 -26 -50 -20 16','0 -28 8 -105 -28 28 -44 18 -16'),
 (4,13,'8 -26 8 -90 -28 26 -50 20 -16','0 28 -8 -105 28 -28 -44 -18 16'),
 (1,15,'6 34 -10 -115 36 -30 -78 -28 22','-4 -34 10 -100 -32 32 -46 24 -20'),
 (1,18,'2 44 -12 -132 44 -36 -92 -34 28','-8 -44 12 -90 -42 38 -50 30 -24'),
 (1,20,'-4 55 -14 -150 55 -42 -105 -42 34','-12 -54 14 -80 -52 46 -54 36 -30')]
}
# Guard entrance: an individually chosen arm pose per shield series; mirrored
# for offhand, with no body or right arm track to disturb a main-hand weapon.
GUARD={
 'shadow_harbor':[-90,-30,26], 'fire_shadow':[-100,-38,34],
 'harbor_sea':[-88,30,-26], 'sea_fire':[-94,-36,30], 'mist_mist':[-82,26,-22]
}
PHASES=('swing_a','swing_b','skill','charged','ultimate')
def pose(text):
 v=list(map(int,text.split()));assert len(v)==9
 b,r,l=v[:3],v[3:6],v[6:9]
 return {'body':b,'rightarm':r,'leftarm':l,'rightleg':[round(-b[0]*.4),0,round(-b[2]*.3)],'leftleg':[round(b[0]*.35),0,round(b[2]*.3)]}
def build():
 out={}
 for (kind,key),rows in DATA.items():
  assert len(rows)==5
  for phase,(tick,end,first,second) in zip(PHASES,rows):
   a,b=pose(first),pose(second);length=end/20
   bones={}
   for name in a:
    bones[name]={'rotation':{'0.0':[0,0,0] if phase.startswith('swing') else a[name],f'{tick/20:.2f}':a[name],f'{(tick+end)/40:.3f}':b[name],f'{length:.2f}':[0,0,0]}}
   out[f'animation.hakkai.{kind}_{key}_{phase}']={'loop':False,'animation_length':length,'bones':bones}
  if kind=='shield':
   r=GUARD[key];l=[r[0],-r[1],-r[2]]
   for phase,bone,p in [('guard_main','rightarm',r),('guard_off','leftarm',l)]:
    out[f'animation.hakkai.shield_{key}_{phase}']={'loop':False,'animation_length':.5,'bones':{bone:{'rotation':{'0.0':[0,0,0],'0.25':p,'0.50':[0,0,0]}}}}
 return {'format_version':'1.8.0','animations':out}
path=Path('addons/hakkai/ResourcePack/animations/staff_shield_series.animation.json');content=json.dumps(build(),ensure_ascii=False,indent=2)+'\n'
if sys.argv[1:]==['--write']:path.write_text(content,encoding='utf8')
elif sys.argv[1:]==['--check']:
 if not path.exists() or path.read_text(encoding='utf8')!=content:raise SystemExit('staff/shield animations stale')
else:raise SystemExit('pass --write or --check')
print('5 staff and 5 shield series; 60 authored pose tracks')
