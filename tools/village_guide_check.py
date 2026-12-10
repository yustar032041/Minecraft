"""Small helper for tests: titles of the village guide chapters."""
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def village_titles(features):
    script = ("import('./addons/hakkai/BehaviorPack/scripts/village_guide.js').then(m=>"
              f"console.log(JSON.stringify(m.villageGuideChapters(f=>{json.dumps(list(features))}.includes(f)).map(x=>x[0]))))")
    out = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, check=True, capture_output=True, text=True)
    return json.loads(out.stdout)
