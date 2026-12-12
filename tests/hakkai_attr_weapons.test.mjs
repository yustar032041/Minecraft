// 属性武器 48 種（§11.5・§14.1)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ATTR_ELEMENTS,ATTR_FORMS,ELEMENT_EFFECTS,ELEMENT_LAW,ATTR_RARITY,weaponId,weaponName,weaponStats,catalogWeapons,lawSynergy} from '../addons/hakkai/BehaviorPack/scripts/attr_weapons.js';

test('8 属性 × 6 形＝ 48 種・全部個別の効果を持つ',()=>{
 assert.equal(ATTR_ELEMENTS.length*ATTR_FORMS.length,48);
 assert.equal(catalogWeapons().length,48);
 assert.equal(new Set(catalogWeapons().map(w=>w.id)).size,48);
 for(const e of ATTR_ELEMENTS)assert.ok(ELEMENT_EFFECTS[e].name&&ELEMENT_EFFECTS[e].note);
 assert.equal(weaponName('frost','hammer'),'氷の大槌');
 assert.equal(weaponId('wind','spear'),'attr_wind_spear');
});

test('法則との相性: 得意な層では 1.25 倍',()=>{
 assert.equal(ELEMENT_LAW.wind,'lowgrav');
 assert.equal(lawSynergy('wind','lowgrav'),1.25);
 assert.equal(lawSynergy('wind','fog'),1);
});

test('形による威力の配分とレアリティ',()=>{
 const hammer=weaponStats('thunder','hammer',0),twin=weaponStats('thunder','twin',0);
 assert.ok(hammer.impact>twin.impact);
 const r3=weaponStats('time','staff',3),r0=weaponStats('time','staff',0);
 assert.ok(r3.impact>r0.impact);
 assert.equal(r3.rarity,'虹鍛');
 assert.ok(r3.anim.includes('aurora'));
 assert.ok(r3.cost.shards>0);
 assert.ok(weaponStats('mist','sword',0).effect.includes('霧'));
});

test('レアリティは 4 段階・アニメ指定が付く',()=>{
 assert.equal(ATTR_RARITY.length,4);
 assert.deepEqual(ATTR_RARITY.map(r=>r.name),['凡鍛','名鍛','極鍛','虹鍛']);
});
