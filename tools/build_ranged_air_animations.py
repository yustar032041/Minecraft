#!/usr/bin/env python3
"""Fifteen hand-posed aerial swings, shared by tiers within each series.

These are modest visual follow-throughs, not physical flight or added damage.
Impact at tick 4 matches the traced swing launch; bow arrows remain native and
can instead start this pose on their one-tick-later spawn observation.
Each pose is body/right arm/left arm rotation; legs counterbalance the torso.
"""
import json,sys
from pathlib import Path
POSES={
 ('bow','fire_shadow'):(14,'-18 -36 12 -142 -36 34 -110 30 -22','24 24 -10 -86 20 -24 -50 -16 16'),
 ('bow','harbor_sea'):(16,'-12 46 -12 -130 46 -40 -104 -36 30','18 -38 12 -94 -34 36 -48 26 -22'),
 ('bow','sea_fire'):(15,'-14 -48 14 -138 -48 42 -112 42 -32','22 40 -12 -88 36 -38 -50 -30 26'),
 ('bow','mist_mist'):(17,'4 40 -10 -126 42 -34 -106 -32 26','-8 -36 10 -96 -32 32 -56 22 -20'),
 ('bow','shadow_harbor'):(14,'-22 -24 8 -152 -26 22 -120 22 -18','12 18 -6 -98 14 -16 -60 -12 12'),
 ('staff','earth_prism'):(16,'-20 -34 12 -155 -34 32 -80 26 -22','28 24 -10 -72 22 -24 -42 -16 14'),
 ('staff','lake_sound'):(17,'-12 52 -14 -146 52 -44 -88 -42 34','20 -44 12 -88 -40 42 -48 32 -26'),
 ('staff','sky_light'):(14,'-26 -18 8 -165 -20 18 -96 18 -14','30 12 -6 -76 10 -12 -40 -10 10'),
 ('staff','snow_forest'):(18,'2 44 -12 -138 46 -38 -98 -36 30','-10 -40 12 -90 -38 36 -50 28 -24'),
 ('staff','time_water'):(16,'-18 -56 14 -150 -56 46 -94 44 -36','20 50 -12 -86 46 -42 -52 -36 30'),
 ('shield','shadow_harbor'):(15,'-20 -28 10 -132 -32 28 -64 20 -18','22 22 -8 -96 20 -20 -44 -16 14'),
 ('shield','fire_shadow'):(14,'-28 -44 14 -150 -46 42 -74 30 -26','32 38 -12 -86 36 -34 -46 -24 20'),
 ('shield','harbor_sea'):(17,'-12 54 -14 -138 54 -48 -82 -42 34','24 -48 12 -90 -44 44 -50 34 -28'),
 ('shield','sea_fire'):(16,'-18 -60 16 -145 -60 52 -88 48 -40','26 54 -14 -86 50 -48 -52 -40 34'),
 ('shield','mist_mist'):(18,'4 42 -12 -128 42 -36 -80 -34 28','-8 -40 12 -94 -38 36 -48 28 -24')
}
def expand(text):
 a=list(map(int,text.split()));assert len(a)==9
 b,r,l=a[:3],a[3:6],a[6:9]
 return {'body':b,'rightarm':r,'leftarm':l,'rightleg':[round(-b[0]*.4),0,round(-b[2]*.3)],'leftleg':[round(b[0]*.35),0,round(b[2]*.3)]}
def build():
 out={}
 for (kind,key),(end,first,second) in POSES.items():
  a,b=expand(first),expand(second);bones={}
  for name in a:
   bones[name]={'rotation':{'0.0':[0,0,0],'0.2':a[name],f'{(4+end)/40:.3f}':b[name],f'{end/20:.2f}':[0,0,0]}}
  out[f'animation.hakkai.{kind}_{key}_air']={'loop':False,'animation_length':end/20,'bones':bones}
 return {'format_version':'1.8.0','animations':out}
path=Path('addons/hakkai/ResourcePack/animations/ranged_air_series.animation.json');content=json.dumps(build(),ensure_ascii=False,indent=2)+'\n'
if sys.argv[1:]==['--write']:path.write_text(content,encoding='utf8')
elif sys.argv[1:]==['--check']:
 if not path.exists() or path.read_text(encoding='utf8')!=content:raise SystemExit('aerial animations stale')
else:raise SystemExit('pass --write or --check')
print('15 ranged and shield series; 15 authored aerial animations')
