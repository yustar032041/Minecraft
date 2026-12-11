// 戦役銃の弾種（5 特殊弾＋通常弾）の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WAR_AMMO_KINDS,WAR_AMMO_KIND_KEY,ammoKindOf,gunAmmoKind,ammoStats,pelletOffsets,heldAmmoKind,mutantMultiplier,AMMO_ITEMS} from '../addons/hakkai/BehaviorPack/scripts/war_ammo.js';

test('弾種は 6 種そろい・アイテム ID と対応する',()=>{
 assert.equal(Object.keys(WAR_AMMO_KINDS).length,6);
 for(const k of Object.keys(WAR_AMMO_KINDS))assert.equal(ammoKindOf(WAR_AMMO_KINDS[k].item),k);
 assert.equal(ammoKindOf('hakkai:war_ammo'),'plain');
 assert.equal(ammoKindOf('hakkai:war_shell'),undefined);
 assert.equal(ammoKindOf(undefined),undefined);
 assert.equal(new Set(AMMO_ITEMS).size,6);
});

test('弾種の実効値は銃の基本値に掛かる・ランク強化も乗る',()=>{
 const gun={damage:20,pellets:1,range:24,kick:.01};
 const plain=ammoStats(gun,'plain',{rank:2});
 assert.equal(plain.damage,30); // 20×(1+2×.25)
 assert.equal(plain.pellets,1);
 const pierce=ammoStats(gun,'pierce',{rank:2});
 assert.equal(pierce.damage,27); // 20×.9×1.5
 assert.equal(pierce.range,26.4);
 assert.equal(pierce.pierce,1);
 const scatter=ammoStats(gun,'scatter',{rank:0});
 assert.equal(scatter.pellets,3);
 assert.equal(scatter.range,13.2); // 24×.55
 assert.ok(scatter.kick>gun.kick);
 const phosphor=ammoStats(gun,'phosphor',{});
 assert.equal(phosphor.burn,5);
 assert.equal(phosphor.antiMutant,1.25);
 const volt=ammoStats(gun,'volt',{});
 const frost=ammoStats(gun,'frost',{});
 assert.equal(volt.stun,10);
 assert.equal(frost.root,40);
 assert.equal(ammoStats(gun,'unknown',{}).name,'');
});

test('銘のない銃は通常弾・壊れた銘も通常弾に落ちる',()=>{
 const prop={};
 const item={getDynamicProperty:k=>prop[k]};
 assert.equal(gunAmmoKind(item),'plain');
 prop[WAR_AMMO_KIND_KEY]='pierce';
 assert.equal(gunAmmoKind(item),'pierce');
 prop[WAR_AMMO_KIND_KEY]='bogus';
 assert.equal(gunAmmoKind(item),'plain');
 assert.equal(gunAmmoKind(undefined),'plain');
});

test('散弾の発射数は 9 発まで・1 発は 0 の正確射撃',()=>{
 assert.deepEqual(pelletOffsets(1),[0]);
 assert.equal(pelletOffsets(3).length,3);
 assert.equal(pelletOffsets(99).length,9);
 const four=pelletOffsets(4);
 assert.equal(Math.min(...four),-.055);
 assert.equal(Math.max(...four),.055);
});

test('装填する弾薬は持ち物から選ばれ・通常弾を優先する',()=>{
 const slot=(typeId,amount=2)=>({typeId,amount});
 const c={size:2,getItem:i=>[slot('hakkai:war_ammo_frost'),slot('hakkai:war_ammo')][i]};
 assert.equal(heldAmmoKind(c),'plain');
 const c2={size:1,getItem:()=>slot('hakkai:war_ammo_phosphor')};
 assert.equal(heldAmmoKind(c2),'phosphor');
 const c3={size:1,getItem:()=>slot('minecraft:dirt')};
 assert.equal(heldAmmoKind(c3),undefined);
 const c4={size:1,getItem:()=>slot('hakkai:war_ammo_volt',0)};
 assert.equal(heldAmmoKind(c4),undefined);
});

test('対変異体ボーナスは燐弾だけ・他は 1 倍',()=>{
 assert.equal(mutantMultiplier('phosphor',true),1.25);
 assert.equal(mutantMultiplier('phosphor',false),1);
 assert.equal(mutantMultiplier('plain',true),1);
 assert.equal(mutantMultiplier('frost',true),1);
});
