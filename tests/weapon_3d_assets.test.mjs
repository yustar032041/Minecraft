import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../Hakkai_v7.1.0/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/ultimate_weapons.js';
const rp='Hakkai_v7.1.0/ResourcePack/',bp='Hakkai_v7.1.0/BehaviorPack/';
const ordinary=[...catalog.filter(g=>['剣','斧','弓','杖','ハンマー','槍','盾','扇'].includes(g.kind)),...ULTIMATE_WEAPONS];
const geometry=JSON.parse(fs.readFileSync(rp+'models/entity/weapon_3d.geo.json','utf8'));
const models=new Map(geometry['minecraft:geometry'].map(g=>[g.description.identifier,g]));
test('all 105 weapons have separate bound 3D held geometry and preserved icons',()=>{
 assert.equal(ordinary.length,97);assert.equal(WARDEN_BLADES.length,8);assert.equal(models.size,133);assert.equal(geometry.format_version,'1.16.0');
 const seen=new Set();for(const g of [...ordinary,...WARDEN_BLADES]){
  const item=JSON.parse(fs.readFileSync(bp+`items/${g.id}.json`))['minecraft:item'];assert.ok(item.components['minecraft:icon']);
  const a=JSON.parse(fs.readFileSync(rp+`attachables/${g.id}.json`))['minecraft:attachable'].description;
  assert.equal(a.identifier,'hakkai:'+g.id);assert.ok(fs.existsSync(rp+a.textures.default+'.png'));assert.ok(!seen.has(a.geometry.default));seen.add(a.geometry.default);
  const model=models.get(a.geometry.default)??JSON.parse(fs.readFileSync(rp+`models/entity/${g.id}.geo.json`))['minecraft:geometry'][0];
  assert.equal(model.description.identifier,a.geometry.default);assert.equal(model.bones[0].binding,'q.item_slot_to_bone_name(c.item_slot)');
  const cubes=model.bones.flatMap(b=>b.cubes??[]);assert.ok(cubes.length>0);assert.ok(cubes.every(c=>c.size.every(n=>n>0)),g.id);
  assert.ok(a.scripts.animate.some(x=>x.first));assert.ok(a.scripts.animate.some(x=>x.third));
 }
});
