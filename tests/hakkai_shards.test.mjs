// 欠片（共通通貨)・変異の核・両界の印・銘の刻印（§10.8・§16)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readWallet,writeWallet,spend,gain,PRICES,priceOf,BRAND_GRADES,brandGrade,refineRoll,brandLines} from '../addons/hakkai/BehaviorPack/scripts/shards.js';

test('台帳の読み書きは壊れた値に耐える',()=>{
 assert.deepEqual(readWallet(undefined),{shards:0,cores:0,seals:0});
 assert.deepEqual(readWallet('{"shards":5,"cores":2,"seals":1,"junk":9}'),{shards:5,cores:2,seals:1});
 assert.deepEqual(readWallet('bad'),{shards:0,cores:0,seals:0});
 assert.equal(JSON.parse(writeWallet({shards:-4,cores:2})).shards,0);
});

test('支出は先に検証し・足りなければ動かさない',()=>{
 const w={shards:100,cores:2,seals:0};
 assert.equal(spend(w,{shards:40,cores:1}),true);
 assert.deepEqual(w,{shards:60,cores:1,seals:0});
 assert.equal(spend(w,{shards:999}),false);
 assert.equal(w.shards,60);
 assert.equal(spend(w,{shards:-1}),false);
 gain(w,{shards:5,cores:1});
 assert.deepEqual(w,{shards:65,cores:2,seals:0});
});

test('価格表は鍛冶・特殊弾・鐘・祭壇・印・最終武具を覆盖する',()=>{
 for(const k of ['attr_weapon','ammo_special','mutant_bell','shard_altar','seal_craft','final_gear'])assert.ok(priceOf(k));
 assert.equal(priceOf('bogus'),undefined);
 assert.ok(PRICES.final_gear.seals>=1);
});

test('銘の等級は 青→朱→金→虹',()=>{
 assert.equal(brandGrade(1),'青');
 assert.equal(brandGrade(2),'朱');
 assert.equal(brandGrade(3),'金');
 assert.equal(brandGrade(9),'虹');
 assert.equal(brandGrade(0),'青');
 assert.equal(BRAND_GRADES.length,4);
 const roll=refineRoll(3,1,['a','b','c']);
 assert.ok(['a','b','c'].includes(roll));
 assert.deepEqual(refineRoll(3,1,['a','b','c']),refineRoll(3,1,['a','b','c']));
 assert.equal(refineRoll(1,1,[]),undefined);
 const lines=brandLines({'鳴神':3,'氷牙':1});
 assert.ok(lines[0].includes('金'));
 assert.deepEqual(brandLines(undefined),['§7まだ銘がありません']);
});
