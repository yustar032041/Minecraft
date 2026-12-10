"""The inventory must report optional material sets without hiding missing maps."""
from pathlib import Path
import subprocess,sys
ROOT=Path(__file__).resolve().parents[1]
def test_inventory_runs_and_names_missing_optional_material_sets():
 p=subprocess.run([sys.executable,str(ROOT/'tools/texture_inventory.py')],text=True,capture_output=True,check=True)
 assert 'Without optional texture sets: 8' in p.stdout
 for i in range(8):assert f'warden_blade_{i}' in p.stdout
