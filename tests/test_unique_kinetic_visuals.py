import hashlib,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_unique_kinetic_visuals import NAMES,RP,art

def test_materials_are_regenerable_distinct_and_present_at_high_resolution():
 hashes=set();shaft_uv=set();gear_uv=set()
 for name in NAMES:
  path=RP/f'textures/entity/hakkai_kinetic_{name}.png';assert path.read_bytes()==art(name)
  with Image.open(path) as im:
   assert im.size==(1024,1024);assert im.getextrema()[3]==(255,255)
   for crop,seen in [(im,hashes),(im.crop((0,0,256,128)),shaft_uv),(im.crop((0,512,256,768)),gear_uv)]:
    h=hashlib.sha256(crop.tobytes()).digest();assert h not in seen,name;seen.add(h)
