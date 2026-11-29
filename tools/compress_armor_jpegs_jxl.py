#!/usr/bin/env python3
"""Store original JPEG armor masters as byte-reconstructible lossless JXL.

JPEG XL's JPEG reconstruction retains the exact original JPEG bytes, including
metadata. Validate the reconstruction for every file before removing any JPEG.
Bedrock textures remain PNG. Requires requirements-art.txt.
"""
import argparse,hashlib,io,json,os,tempfile
from pathlib import Path
try:
 import pillow_jxl
 from pillow_jxl import Decoder
except ImportError as exc:raise SystemExit('Install art dependencies: pip install -r requirements-art.txt') from exc
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];SOURCES=ROOT/'art_sources/unique_armor';MANIFEST=SOURCES/'lossless_source_integrity.json'
def sha(data):return hashlib.sha256(data).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true',required=True);p.parse_args()
 records=json.loads(MANIFEST.read_text());pending=[];before=after=0
 with tempfile.TemporaryDirectory(dir=SOURCES,prefix='.armor-jpeg-jxl-') as temp:
  for path in sorted(SOURCES.glob('*.jpg')):
   raw=path.read_bytes();before+=len(raw);dest=path.with_suffix('.jxl')
   if dest.exists() or dest.name in records:raise ValueError(f'duplicate target: {dest}')
   with Image.open(path) as original:
    if original.mode!='RGB':raise ValueError(f'unsupported image: {path}')
    size=list(original.size);pixels=original.tobytes();buf=io.BytesIO();original.save(buf,format='JXL',lossless_jpeg=True,effort=7,num_threads=2);data=buf.getvalue()
   is_jpeg,_,restored,_,_=Decoder(num_threads=2)(data)
   if not is_jpeg or restored!=raw:raise ValueError(f'JPEG bytes cannot be restored: {path}')
   with Image.open(io.BytesIO(data)) as image:
    if image.mode!='RGB' or list(image.size)!=size or image.tobytes()!=pixels:raise ValueError(f'pixel mismatch: {path}')
   if len(data)>=len(raw):after+=len(raw);continue
   tmp=Path(temp)/dest.name;tmp.write_bytes(data);after+=len(data)
   records[dest.name]={'size':size,'mode':'RGB','pixel_sha256':sha(pixels),'original_jpeg_sha256':sha(raw),'source_encoding':'jpeg_reconstruction'};pending.append((path,tmp,dest))
  if not pending:print('No smaller JPEG reconstruction sources');return
  for _,tmp,dest in pending:os.replace(tmp,dest)
  MANIFEST.write_text(json.dumps(dict(sorted(records.items())),indent=2)+'\n')
  for path,_,_ in pending:path.unlink()
 print(f'{len(pending)} JPEGs stored with exact-byte reconstruction: {before} -> {after} bytes')
if __name__=='__main__':main()
