import json
from pathlib import Path
r=Path(__file__).resolve().parents[1]/'addons/hakkai/BehaviorPack'
source=(r/'scripts/factory_line_recipes.js').read_text(encoding='utf8').splitlines()
lines=json.loads(source[1].removeprefix('export const LINE_RECIPES=').removesuffix(';'))
recycle=json.loads(source[2].removeprefix('export const RECYCLE_DROPS=').removesuffix(';'))
war=json.loads((r.parents[2]/'tools/war_machine_recipes.json').read_text(encoding='utf8'))
assert [x for x in lines['assembler'] if x.get('industryTier')]==war
craft_outputs=[]
for p in (r/'recipes').glob('*.json'):
 data=json.loads(p.read_text(encoding='utf8'))
 for key,value in data.items():
  if key.startswith('minecraft:recipe_') and isinstance(value,dict):
   result=value.get('result',{})
   if isinstance(result,dict):craft_outputs.append(result.get('item'))
   elif isinstance(result,list):craft_outputs.extend(x.get('item') for x in result if isinstance(x,dict))
for recipe in war:assert recipe['output'] not in craft_outputs, recipe['name']
for kind,recipes in lines.items():
 for recipe in recipes:
  if recipe.get('industryTier'):continue
  craft=json.loads((r/'recipes'/f"{recipe['name']}.json").read_text())['minecraft:recipe_shapeless']
  ingredients={}
  for part in craft['ingredients']:ingredients[part['item']]=ingredients.get(part['item'],0)+1
  assert ingredients=={c['id']:c['count'] for c in recipe['costs']}
  assert recipe['output']==craft['result']['item'] and recipe['amount']==craft['result'].get('count',1)
paths=list((r/'recipes').glob('recycle_drop_*.json'));assert len(paths)==len(recycle)==20
for p in paths:
 recipe=json.loads(p.read_text())['minecraft:recipe_shapeless'];assert recycle[recipe['ingredients'][0]['item']]==recipe['result']['item'];assert recipe['result']['count']==2
print(f'Ordinary processing recipes match crafting recipes; {len(war)} war recipes remain machine-only; 20 material mappings OK (static)')
