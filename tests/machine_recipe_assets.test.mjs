import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {MACHINE_RECIPES} from '../addons/hakkai/BehaviorPack/scripts/machine_recipe_guide.js';
const dir='addons/hakkai/BehaviorPack/items/';
test('all guide recipe custom item IDs exist in the pack',()=>{
 const ids=new Set(fs.readdirSync(dir).filter(x=>x.endsWith('.json')).map(x=>JSON.parse(fs.readFileSync(dir+x,'utf8'))['minecraft:item'].description.identifier));
 const blocks='addons/hakkai/BehaviorPack/blocks/';for(const f of fs.readdirSync(blocks).filter(x=>x.endsWith('.json')))ids.add(JSON.parse(fs.readFileSync(blocks+f,'utf8'))['minecraft:block'].description.identifier);
 for(const r of MACHINE_RECIPES)for(const id of [r.out,...r.costs.map(c=>c.id),...(r.block?[r.block]:[])])if(id.startsWith('hakkai:'))assert.ok(ids.has(id),`${r.kind}: ${id}`);
});
