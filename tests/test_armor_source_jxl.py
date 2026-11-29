"""Pixel-identical JXL sources and byte-identical JPEG restoration."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
from PIL.TiffImagePlugin import IFDRational
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
import compress_armor_masters_jxl as pixel_compress
import compress_armor_jpegs_jxl as jpeg_compress
import restore_armor_jpegs as restore

def setup(monkeypatch,tmp_path,mod):
 sources=tmp_path/'sources';sources.mkdir();manifest=sources/'lossless_source_integrity.json';manifest.write_text('{}')
 monkeypatch.setattr(mod,'SOURCES',sources);monkeypatch.setattr(mod,'MANIFEST',manifest);monkeypatch.setattr(sys,'argv',['convert','--write'])
 return sources,manifest

def test_pixel_source_jxl_preserves_rgb_dpi_and_original_provenance(monkeypatch,tmp_path):
 sources,manifest=setup(monkeypatch,tmp_path,pixel_compress);image=Image.new('RGB',(300,300),(16,42,61));ex=Image.Exif();ex[282]=IFDRational(72009,1000);ex[283]=IFDRational(72009,1000);ex[296]=2
 path=sources/'sample.webp';image.save(path,lossless=True,exif=ex.tobytes());pixels=image.tobytes();rec={'size':[300,300],'mode':'RGB','dpi':[72.009,72.009],'pixel_sha256':hashlib.sha256(pixels).hexdigest(),'original_png_sha256':'abc'};manifest.write_text(json.dumps({'sample.webp':rec}))
 pixel_compress.main();records=json.loads(manifest.read_text());name=next(iter(records));assert name in ('sample.webp','sample.jxl');assert records[name]==rec
 with Image.open(sources/name) as output:
  assert output.tobytes()==pixels and [float(output.getexif()[282]),float(output.getexif()[283])]==rec['dpi']

def test_jpeg_reconstruction_recovers_original_bytes_and_refuses_overwrite(monkeypatch,tmp_path):
 sources,manifest=setup(monkeypatch,tmp_path,jpeg_compress);path=sources/'sample.jpg';Image.effect_noise((300,300),48).convert('RGB').save(path,quality=90);data=path.read_bytes()
 jpeg_compress.main();records=json.loads(manifest.read_text());assert (sources/'sample.jxl').is_file();assert not path.exists();assert records['sample.jxl']['original_jpeg_sha256']==hashlib.sha256(data).hexdigest()
 monkeypatch.setattr(restore,'SOURCES',sources);monkeypatch.setattr(restore,'MANIFEST',manifest);output=tmp_path/'recovered';monkeypatch.setattr(sys,'argv',['restore','--output-dir',str(output)]);restore.main();assert (output/'sample.jpg').read_bytes()==data
 with pytest.raises(ValueError):restore.main()
