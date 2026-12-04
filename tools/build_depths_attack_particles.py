#!/usr/bin/env python3
"""Bake unique 1024px attack warning sprites from original high-res art.

Black backgrounds become transparency; colors and shapes remain distinct.
The original PNGs are preserved unchanged. Static assets are not runtime proof.
"""
import argparse,io,json
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'art_sources/depths_attacks'
RP=ROOT/'addons/hakkai/ResourcePack'
NAMES=('stone','corridor','abyss')

def sprite(name):
 image=Image.open(ART/f'{name}_warning.png').convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS)
 rgb=np.asarray(image); brightness=rgb.max(axis=2).astype(np.int16)
 alpha=np.clip((brightness-12)*6,0,255).astype('uint8')
 rgba=Image.fromarray(rgb).convert('RGBA');rgba.putalpha(Image.fromarray(alpha));return rgba

def particle(name):
 return {'format_version':'1.10.0','particle_effect':{'description':{'identifier':f'hakkai:depths_{name}_warning','basic_render_parameters':{'material':'particles_alpha','texture':f'textures/particle/hakkai_depths_{name}_warning'}},'components':{
  'minecraft:emitter_rate_instant':{'num_particles':1},'minecraft:emitter_lifetime_once':{'active_time':0.05},'minecraft:emitter_shape_point':{'offset':[0,0,0],'direction':[0,1,0]},
  'minecraft:particle_lifetime_expression':{'max_lifetime':0.65},'minecraft:particle_initial_speed':0,'minecraft:particle_motion_dynamic':{'linear_acceleration':[0,0,0],'linear_drag_coefficient':0},
  'minecraft:particle_appearance_billboard':{'size':[0.42,0.42],'facing_camera_mode':'lookat_xyz','uv':{'texture_width':1024,'texture_height':1024,'uv':[0,0],'uv_size':[1024,1024]}}}}}

def main():
 ap=argparse.ArgumentParser();g=ap.add_mutually_exclusive_group(required=True);g.add_argument('--write',action='store_true');g.add_argument('--check',action='store_true');args=ap.parse_args()
 for name in NAMES:
  png=io.BytesIO();sprite(name).save(png,format='PNG',optimize=True)
  outputs={RP/f'textures/particle/hakkai_depths_{name}_warning.png':png.getvalue(),RP/f'particles/depths_{name}_warning.json':(json.dumps(particle(name),ensure_ascii=False,indent=2)+'\n').encode()}
  for path,data in outputs.items():
   if args.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
   elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'stale {path}')
 print('Three independent 1024px depth warning sprites and particle definitions', 'written' if args.write else 'verified')
if __name__=='__main__':main()
