import hashlib
import subprocess
import sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
NAMES={'village_defense':'village','undead_defense':'undead','outbreak_defense':'outbreak'}

def test_distinct_originals_and_reproducible_gallery():
 subprocess.run([sys.executable,str(ROOT/'tools/build_defense_gallery.py'),'--check'],cwd=ROOT,check=True)
 originals=set();textures=set()
 for name,target in NAMES.items():
  with Image.open(ROOT/'art_sources/defense_records'/f'{name}.png') as im:
   assert im.mode=='RGB' and im.width==im.height and im.width>=1024
   originals.add(hashlib.sha256(im.tobytes()).hexdigest())
  with Image.open(ROOT/'Hakkai_v7.1.0/ResourcePack/textures/ui'/f'hakkai_defense_{target}.png') as im:
   assert im.mode=='RGB' and im.size==(1024,1024)
   textures.add(hashlib.sha256(im.tobytes()).hexdigest())
 assert len(originals)==len(textures)==3
