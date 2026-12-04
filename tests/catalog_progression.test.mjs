import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
const by=new Map(catalog.map(g=>[g.id,g]));
const item=id=>JSON.parse(fs.readFileSync(`Hakkai_v7.1.0/BehaviorPack/items/${id}.json`,'utf8'))['minecraft:item'].components;

test('装備図鑑の系列は II・III で攻撃・防御・魔力が前段階より下がらない',()=>{
 for(const g of catalog){const p=by.get(g.prev);if(!p)continue;
  for(const k of ['damage','defense','power'])assert.ok(g[k]>=p[k],`${g.id}.${k} ${p[k]}→${g[k]}`);}
});
test('方針は上げるだけで、同期ツールの検査が通る',()=>{
 const pol=JSON.parse(fs.readFileSync('tools/catalog_progression_policy.json','utf8'));
 assert.equal(pol.catalog.length,56);
 for(const r of pol.catalog){assert.ok(r.new>r.old,r.id);assert.equal(by.get(r.id)[r.field],r.new,r.id);}
 const out=execFileSync('python3',['tools/sync_catalog_progression.py','--check'],{encoding:'utf8'});
 assert.match(out,/synchronized/);
});
test('夜渡り装の胴は前段階以上で、覚醒胴はさらに上。技の守りは従来値',()=>{
 const g106=item('gear_106'),g186=item('gear_186'),g187=item('gear_187');
 assert.ok(g186['minecraft:wearable'].protection>=g106['minecraft:wearable'].protection);
 assert.equal(g186['minecraft:durability'].max_durability,728,'耐久は全装備の耐久方針のまま');
 assert.ok(g187['minecraft:wearable'].protection>g186['minecraft:wearable'].protection);
 assert.equal(by.get('gear_186').defense,g186['minecraft:wearable'].protection);
 assert.equal(by.get('gear_186').skillDefense,6);
 assert.equal(by.get('gear_154').damage,31);
});
