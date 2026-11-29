#!/usr/bin/env python3
"""Recover byte-for-byte original JPEG masters from JPEG XL reconstruction.

Outputs must be outside the source directory; refuses to overwrite any file.
Requires the pinned art dependencies in requirements-art.txt.
"""
import argparse,hashlib,json
from pathlib import Path
try:from pillow_jxl import Decoder
except ImportError as exc:raise SystemExit('Install art dependencies: pip install -r requirements-art.txt') from exc
ROOT=Path(__file__).resolve().parents[1];SOURCES=ROOT/'art_sources/unique_armor';MANIFEST=SOURCES/'lossless_source_integrity.json'

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--output-dir',type=Path,required=True);args=parser.parse_args()
 dest=args.output_dir.resolve()
 if dest==SOURCES.resolve() or dest.is_relative_to(SOURCES.resolve()):raise ValueError('output must be outside the source directory')
 records=json.loads(MANIFEST.read_text());prepared=[]
 for name,record in records.items():
  if record.get('source_encoding')!='jpeg_reconstruction':continue
  source=SOURCES/name;target=dest/(Path(name).stem+'.jpg')
  if target.exists():raise ValueError(f'refusing to overwrite {target}')
  is_jpeg,_,data,_,_=Decoder(num_threads=2)(source.read_bytes())
  if not is_jpeg or hashlib.sha256(data).hexdigest()!=record['original_jpeg_sha256']:raise ValueError(f'integrity check failed: {source}')
  prepared.append((target,data))
 dest.mkdir(parents=True,exist_ok=True)
 for path,data in prepared:
  with path.open('xb') as f:f.write(data)
 print(f'Restored {len(prepared)} byte-identical JPEG source images')
if __name__=='__main__':main()
