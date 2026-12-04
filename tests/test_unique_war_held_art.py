import hashlib,json,subprocess,sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];RP=ROOT/'addons/hakkai/ResourcePack'
NAMES=('war_pistol','war_shotgun','war_rifle','war_machine_gun','war_cannon','war_sniper')
def test_gun_models_use_distinct_high_resolution_materials():
 seen=set()
 for name in NAMES:
  desc=json.loads((RP/f'attachables/{name}.json').read_text())['minecraft:attachable']['description'];path=f'textures/items/hakkai_{name}_held';assert desc['textures']['default']==path
  with Image.open(RP/(path+'.png')) as im:
   assert im.size==(1024,1024);digest=hashlib.sha256(im.convert('RGBA').tobytes()).digest();assert digest not in seen;seen.add(digest)
 subprocess.run([sys.executable,str(ROOT/'tools/build_war_held_models.py'),'--check'],check=True)
def test_gun_icons_are_generated_pixel_art():
 subprocess.run([sys.executable,str(ROOT/'tools/build_war_gun_icons.py'),'--check'],check=True)
 for name in NAMES:
  with Image.open(RP/f'textures/items/hakkai_{name}.png') as im:
   assert im.size==(32,32);assert im.convert('RGBA').getchannel('A').getbbox()
