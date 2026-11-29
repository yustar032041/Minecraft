"""The retained masters bound the intentional storage reduction, not quality certification."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
from build_gallery_unique_art import NAMES as GALLERY,RP
from build_realm_gallery_art import NAMES as REALMS
from build_fluid_machine_art import NAMES as MACHINES

def test_generated_building_color_remains_close_to_1024px_master():
 for folder,names,prefix in [('gallery',GALLERY,'hakkai_'),('realms',REALMS,'hakkai_realm_gallery_'),('machines',MACHINES,'hakkai_')]:
  for name in names:
   master=ImageOps.exif_transpose(Image.open(ROOT/f'art_sources/{folder}/{name}.jpg')).convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS)
   actual=Image.open(RP/f'textures/blocks/{prefix}{name}.png').convert('RGB');assert actual.size==master.size
   a=np.asarray(actual,dtype=np.int16);b=np.asarray(master,dtype=np.int16)
   assert np.max(np.abs(a-b))<=4,(folder,name)
