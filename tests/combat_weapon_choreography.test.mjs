import {test} from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../Hakkai_v7.1.0/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/ultimate_weapons.js';
import {weaponChoreography} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_choreography.js';
const weapons=[...catalog.filter(g=>['剣','斧','槍','扇','ハンマー'].includes(g.kind)),...WARDEN_BLADES,...ULTIMATE_WEAPONS];
test('69 melee weapons each have three bounded choreography steps',()=>{
 assert.equal(weapons.length,69);for(const g of weapons){
  for(let stage=1;stage<=3;stage++){const x=weaponChoreography(g,stage);assert.ok(x,`${g.id}/${stage}`);assert.ok(['forward','back','left','right'].includes(x.direction));assert.ok(x.speed>0&&x.speed<=.4);assert.ok(x.hop>=0&&x.hop<=.26);}
 }
 assert.ok(new Set(weapons.map(g=>JSON.stringify([1,2,3].map(n=>weaponChoreography(g,n))))).size>15);
 assert.ok(weapons.some(g=>weaponChoreography(g,3).hop>0));
 assert.equal(weaponChoreography({id:'minecraft:diamond_sword',kind:'剣'},1),undefined);
});
