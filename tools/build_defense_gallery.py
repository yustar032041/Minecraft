#!/usr/bin/env python3
"""Bake independent journal thumbnails from original illustrations."""
import argparse, io
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'art_sources/defense_records'
RP=ROOT/'addons/hakkai/ResourcePack/textures/ui'
NAMES={'village_defense':'village','undead_defense':'undead','outbreak_defense':'outbreak'}
def main():
 ap=argparse.ArgumentParser();group=ap.add_mutually_exclusive_group(required=True);group.add_argument('--write',action='store_true');group.add_argument('--check',action='store_true');args=ap.parse_args()
 for source,target in NAMES.items():
  with Image.open(ART/(source+'.png')) as image:
   if image.mode!='RGB' or image.width!=image.height:raise ValueError('invalid journal original')
   result=image.resize((1024,1024),Image.Resampling.LANCZOS);buf=io.BytesIO();result.save(buf,format='PNG',optimize=True);data=buf.getvalue()
  path=RP/f'hakkai_defense_{target}.png'
  if args.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
  elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'stale {path}')
 print('Three independent defense journal pictures', 'written' if args.write else 'verified')
if __name__=='__main__':main()
