#!/usr/bin/env python3
"""Losslessly convert armor source PNGs to WebP, preserving RGB and DPI.

Explicit --write only. Verify every conversion before removing any source.
The integrity manifest stores decoded-pixel hashes and the original PNG hash;
this changes file bytes/format, never intended pixel values. Requires Pillow
with libwebp and EXIF support. These are source assets, not Bedrock textures.
"""
import argparse,hashlib,io,json,os,tempfile
from pathlib import Path
from PIL import Image,features
from PIL.TiffImagePlugin import IFDRational
ROOT=Path(__file__).resolve().parents[1]
SOURCES=ROOT/'art_sources/unique_armor';MANIFEST=SOURCES/'lossless_source_integrity.json'

def sha(data):return hashlib.sha256(data).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true',required=True);p.parse_args()
 if not features.check('webp'):raise RuntimeError('Pillow requires lossless WebP support')
 records=json.loads(MANIFEST.read_text());pending=[];before=after=0
 # All outputs are prepared first; original PNGs remain if a validation fails.
 with tempfile.TemporaryDirectory(dir=SOURCES,prefix='.armor-lossless-') as temp:
  for path in sorted(SOURCES.glob('*.png')):
   raw=path.read_bytes();before+=len(raw);name=path.with_suffix('.webp').name;dest=SOURCES/name
   if dest.exists():raise ValueError(f'duplicate target: {dest}')
   with Image.open(io.BytesIO(raw)) as image:
    if image.mode!='RGB' or set(image.info)!={'dpi'}:raise ValueError(f'unsupported source metadata: {path}')
    pixels=image.tobytes();dpi=list(image.info['dpi']);size=list(image.size);record=records.get(path.name)
    if record and (record['pixel_sha256']!=sha(pixels) or record['size']!=size or record['mode']!='RGB' or record['dpi']!=dpi):raise ValueError(f'original integrity failure: {path}')
    exif=Image.Exif();exif[282]=IFDRational(round(dpi[0]*1000),1000);exif[283]=IFDRational(round(dpi[1]*1000),1000);exif[296]=2
    output=io.BytesIO();image.save(output,format='WEBP',lossless=True,method=4,exact=True,exif=exif.tobytes());data=output.getvalue()
   with Image.open(io.BytesIO(data)) as restored:
    e=restored.getexif()
    if restored.mode!='RGB' or list(restored.size)!=size or restored.tobytes()!=pixels or e.get(296)!=2 or [float(e.get(282)),float(e.get(283))]!=dpi:raise ValueError(f'conversion not lossless: {path}')
   target=Path(temp)/name;target.write_bytes(data);after+=len(data)
   records.pop(path.name,None);records[name]={'size':size,'mode':'RGB','dpi':dpi,'pixel_sha256':sha(pixels),'original_png_sha256':sha(raw)}
   pending.append((path,target,dest))
  if not pending:print('No PNG sources to convert');return
  # After complete validation publish destinations and manifest, then remove
  # originals. A crash can leave duplicate sources; source_path rejects that
  # ambiguity instead of silently choosing the wrong image.
  for _,temp_path,dest in pending:os.replace(temp_path,dest)
  MANIFEST.write_text(json.dumps(dict(sorted(records.items())),indent=2)+'\n')
  for original,_,_ in pending:original.unlink()
 print(f'{len(pending)} source PNGs converted losslessly: {before} -> {after} bytes')
if __name__=='__main__':main()
