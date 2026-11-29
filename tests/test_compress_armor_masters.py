"""Lossless source conversion and fail-closed preparation (not Bedrock art)."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
import compress_armor_masters as c

def setup(monkeypatch,tmp_path):
 sources=tmp_path/'sources';sources.mkdir();manifest=sources/'lossless_source_integrity.json';manifest.write_text('{}\n')
 monkeypatch.setattr(c,'SOURCES',sources);monkeypatch.setattr(c,'MANIFEST',manifest);monkeypatch.setattr(sys,'argv',['compress','--write'])
 return sources,manifest

def test_webp_conversion_keeps_rgb_pixels_and_exif_dpi(monkeypatch,tmp_path):
 sources,manifest=setup(monkeypatch,tmp_path);im=Image.new('RGB',(3,3));im.putdata([(i*20,250-i*13,i*5) for i in range(9)])
 original=sources/'sample.png';im.save(original,dpi=(72,72));raw=original.read_bytes()
 with Image.open(original) as decoded:pixels=decoded.tobytes();dpi=list(decoded.info['dpi'])
 c.main();assert not original.exists()
 with Image.open(sources/'sample.webp') as saved:
  assert saved.size==(3,3) and saved.mode=='RGB' and saved.tobytes()==pixels
  exif=saved.getexif();assert exif[296]==2 and [float(exif[282]),float(exif[283])]==dpi
 record=json.loads(manifest.read_text())['sample.webp'];assert record['original_png_sha256']==hashlib.sha256(raw).hexdigest();assert record['pixel_sha256']==hashlib.sha256(pixels).hexdigest()

def test_bad_metadata_or_existing_target_leaves_every_png_untouched(monkeypatch,tmp_path):
 sources,manifest=setup(monkeypatch,tmp_path)
 good=sources/'a.png';Image.new('RGB',(2,2),'red').save(good,dpi=(72,72));bad=sources/'b.png';Image.new('RGBA',(2,2),'blue').save(bad)
 originals=[good.read_bytes(),bad.read_bytes()]
 with pytest.raises(ValueError):c.main()
 assert [good.read_bytes(),bad.read_bytes()]==originals and not (sources/'a.webp').exists() and json.loads(manifest.read_text())=={}
 bad.unlink();(sources/'a.webp').write_bytes(b'other')
 with pytest.raises(ValueError):c.main()
 assert good.read_bytes()==originals[0] and (sources/'a.webp').read_bytes()==b'other'
