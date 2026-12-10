import {test} from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {actionManaCost,actionManaDescription} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_mana.js';
test('selected elemental weapon attacks have explicit per-stage mana costs',()=>{
 const all=[...catalog,...WARDEN_BLADES,...ULTIMATE_WEAPONS],magical=all.filter(g=>actionManaCost(g,1)>0);assert.equal(magical.length,26);
 for(const g of magical){const costs=[1,2,3].map(s=>actionManaCost(g,s));assert.ok(costs.every(n=>n>0));assert.match(actionManaDescription(g),new RegExp(costs.join('・')));}
 for(const g of all.filter(g=>!magical.includes(g)))assert.deepEqual([1,2,3].map(s=>actionManaCost(g,s)),[0,0,0],g.id);
 assert.equal(actionManaCost(undefined,0),0);
});
