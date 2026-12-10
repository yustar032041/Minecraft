"""Static source/UI checks; these do not prove Bedrock rendering."""
import hashlib,subprocess,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'art_sources/depths_relics'
UI=ROOT/'addons/hakkai/ResourcePack/textures/ui'
NAMES=('entrance_tablet','corridor_seal','abyss_core')

def test_original_sources_and_gallery_icons_are_independent_high_resolution():
 source_hashes=set();icons=set()
 for name in NAMES:
  with Image.open(SOURCE/f'{name}.png') as image:
   assert image.mode=='RGB' and min(image.size)>=1024
   source_hashes.add(hashlib.sha256(image.tobytes()).hexdigest())
  with Image.open(UI/f'hakkai_depths_{name}.png') as image:
   assert image.mode=='RGBA' and image.size==(1024,1024)
   assert image.getpixel((0,0))[3]==0
   alpha=image.getchannel('A');assert alpha.getbbox() is not None
   assert sum(alpha.histogram()[128:])>15000
   icons.add(hashlib.sha256(image.tobytes()).hexdigest())
 assert len(source_hashes)==len(icons)==3
 # All other UI PNGs of the same dimensions must not be a pixel-identical copy.
 for path in UI.glob('*.png'):
  if path.name in {f'hakkai_depths_{n}.png' for n in NAMES}:continue
  with Image.open(path) as im:
   if im.size==(1024,1024):assert hashlib.sha256(im.convert('RGBA').tobytes()).hexdigest() not in icons, path

def test_ui_generation_is_reproducible():
 subprocess.run([sys.executable,str(ROOT/'tools/build_depths_relic_gallery.py'),'--check'],check=True,capture_output=True)
