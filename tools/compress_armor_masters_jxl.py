#!/usr/bin/env python3
"""Re-encode lossless WebP sources to pixel-identical JPEG XL when smaller.

The originals are validated and retained until every candidate succeeds.
Pillow's JPEG XL plugin is required; Bedrock textures remain PNG. Original
PNG byte hashes remain in the integrity manifest as provenance.
"""
import argparse,hashlib,io,json,os,tempfile
from pathlib import Path
try:import pillow_jxl  # registers the Pillow format
except ImportError as exc:raise SystemExit('Install art dependencies: pip install -r requirements-art.txt') from exc
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];SOURCES=ROOT/'art_sources/unique_armor';MANIFEST=SOURCES/'lossless_source_integrity.json'

def sha(data):return hashlib.sha256(data).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--write',action='store_true',required=True);p.parse_args()
 records=json.loads(MANIFEST.read_text());pending=[];before=after=0
 with tempfile.TemporaryDirectory(dir=SOURCES,prefix='.armor-jxl-') as temp:
  for path in sorted(SOURCES.glob('*.webp')):
   raw=path.read_bytes();before+=len(raw);record=records.get(path.name)
   if not record:raise ValueError(f'missing integrity record: {path}')
   dest=path.with_suffix('.jxl')
   if dest.exists():raise ValueError(f'duplicate target: {dest}')
   with Image.open(io.BytesIO(raw)) as image:
    pixels=image.tobytes();ex=image.getexif();dpi=[float(ex.get(282)),float(ex.get(283))]
    if image.mode!=record['mode'] or list(image.size)!=record['size'] or sha(pixels)!=record['pixel_sha256'] or ex.get(296)!=2 or dpi!=record['dpi']:raise ValueError(f'source integrity failure: {path}')
    output=io.BytesIO();image.save(output,format='JXL',lossless=True,effort=7,num_threads=2,exif=image.info['exif']);data=output.getvalue()
   with Image.open(io.BytesIO(data)) as restored:
    e=restored.getexif()
    if restored.mode!=record['mode'] or list(restored.size)!=record['size'] or restored.tobytes()!=pixels or e.get(296)!=2 or [float(e.get(282)),float(e.get(283))]!=dpi:raise ValueError(f'conversion not lossless: {path}')
   if len(data)>=len(raw):after+=len(raw);continue
   tmp=Path(temp)/dest.name;tmp.write_bytes(data);after+=len(data)
   records.pop(path.name);records[dest.name]=record;pending.append((path,tmp,dest))
  if not pending:print('No smaller JPEG XL sources');return
  for _,temp_path,dest in pending:os.replace(temp_path,dest)
  MANIFEST.write_text(json.dumps(dict(sorted(records.items())),indent=2)+'\n')
  for original,_,_ in pending:original.unlink()
 print(f'{len(pending)} lossless sources converted: {before} -> {after} bytes')
if __name__=='__main__':main()
