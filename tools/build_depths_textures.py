#!/usr/bin/env python3
"""Decode original high-resolution enemy art to Bedrock PNG without pixel loss.

Geometry uses interior crops that avoid the flat illustration background.
The front illustration is not a turnaround: other faces are approximations.
Requires Pillow and pillow-jxl-plugin from requirements-art.txt.
"""
from pathlib import Path
import hashlib,json
from PIL import Image
import pillow_jxl  # registers JXL with Pillow
from build_depths_enemies import SPECS, RP

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'art_sources/depths'

def build(name):
 filename='depths_'+name+'.jxl';meta=json.loads((SRC/'integrity.json').read_text())[filename]
 with Image.open(SRC/filename) as im:
  if im.mode!=meta['mode'] or list(im.size)!=meta['size'] or hashlib.sha256(im.tobytes()).hexdigest()!=meta['pixel_sha256']:raise ValueError('Original image integrity failure: '+filename)
  out=RP/'textures/entity'/('depths_'+name+'.png');out.parent.mkdir(parents=True,exist_ok=True);im.save(out,optimize=True)
  with Image.open(out) as result:
   if result.mode!=im.mode or result.size!=im.size or result.tobytes()!=im.tobytes():raise ValueError('PNG output differs from source')
 print(name,'losslessly decoded')

def main():
 for name in SPECS:build(name)
if __name__=='__main__':main()
