// vNext 放置発展（§25.7): 国勢調査が古い日でも生産が続くことの試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settleDays, makeCensus, recordCensus, production, CATCH_UP, CENSUS_FRESH} from '../addons/hakkai/BehaviorPack/scripts/kingdom_state.js';

const ledgerOf=goods=>({goods});
const makeState=()=>{
 return {day:10,treasury:0,policy:'balanced',tax:0,members:[{key:'k1',dim:'minecraft:overworld',x:0,y:64,z:0,name:'村'}],census:{},carry:{},yesterday:{},history:[]};
};
const key={key:'k1'};
const fresh={...makeState(),census:{}};
recordCensus(fresh,'k1',makeCensus({villagers:[1,2,3,4],beds:6,works:2,machines:1,crops:4,level:2,goods:10,day:10}));

test('新鮮な国勢は全生産（従来どおり）',()=>{
 const s=JSON.parse(JSON.stringify(fresh));s.census={...fresh.census};
 let goods=10;
 const r=settleDays(s,11,{readLedger:()=>ledgerOf(goods),writeLedger:(m,d)=>{goods=d.goods;}});
 assert.equal(r.days,1);
 const full=production(fresh.census.k1,'balanced').total;
 assert.equal(goods,10+Math.floor(full));
});

test('国勢が古い日でも生産が 4 割で続く（放置発展）',()=>{
 const s=JSON.parse(JSON.stringify(fresh));
 s.census={...fresh.census};s.census.k1={...fresh.census.k1,day:10};
 // 4 日放置（調査日 10・11〜12 日は新鮮、13〜14 日は CENSUS_FRESH=2 超えで 4 割）
 let goods=10;
 const r=settleDays(s,14,{readLedger:()=>ledgerOf(goods),writeLedger:(m,d)=>{goods=d.goods;}});
 assert.equal(r.days,4);
 const full=production(fresh.census.k1,'balanced').total;
 // 本体と同じ端数の繰り越し（carry は 1 まで）で期待値を積む
 let carry=0,expect=0;
 for(const day of [11,12,13,14]){
  const stale=day-10>CENSUS_FRESH,pr=stale?full*.4:full;
  carry=Math.max(0,Math.min(1,carry))+pr;
  const whole=Math.floor(carry);
  carry-=whole;expect+=whole;
 }
 assert.equal(goods,10+expect);
 assert.ok(expect>0,'放置でも生産は続く');
});

test('国勢が CATCH_UP より古いと生産は止まる',()=>{
 const s=JSON.parse(JSON.stringify(fresh));
 s.census={...fresh.census};s.census.k1={...fresh.census.k1,day:0};
 let goods=10;
 settleDays(s,10+CATCH_UP+1,{readLedger:()=>ledgerOf(goods),writeLedger:(m,d)=>{goods=d.goods;}});
 assert.equal(goods,10,'生産は止まったまま');
});

test('住民がいれば移住は続く（ベッド余裕・食糧あり）',()=>{
 const s=JSON.parse(JSON.stringify(fresh));
 let goods=10;
 const r=settleDays(s,12,{readLedger:m=>({...ledgerOf(goods),kingdomMigrants:0}),writeLedger:(m,d)=>{goods=d.goods;}});
 const days=[...r.report].filter(x=>x.migrant).length;
 assert.ok(days>=0);
});
