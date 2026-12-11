// 工房値（平和ルートの工業）の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readWorkshop,workshopContribution,combinedIndustry,writeWorkshop,addWorkshopPoint,workshopOf,WORKSHOP_CAP} from '../addons/hakkai/BehaviorPack/scripts/workshop.js';

test('工房値は 1.5 の重さで段階に効き、戦争値と合算しても上限を守る',()=>{
 assert.equal(workshopContribution(0),0);
 assert.equal(workshopContribution(12),8);
 assert.equal(workshopContribution(11),7);
 assert.equal(combinedIndustry(0,12),8);
 assert.equal(combinedIndustry(8,12),16);
 assert.equal(combinedIndustry(4999,WORKSHOP_CAP),WORKSHOP_CAP);
 assert.equal(combinedIndustry(-3,12),8);
 assert.equal(combinedIndustry(0,999999),workshopContribution(WORKSHOP_CAP));
});

test('工房値の読み書きは旧セーブ・壊れた値にも耐える',()=>{
 assert.deepEqual(readWorkshop(undefined),{v:1,ws:0});
 assert.deepEqual(readWorkshop('not json'),{v:1,ws:0});
 assert.deepEqual(readWorkshop(JSON.stringify({v:1,ws:37})),{v:1,ws:37});
 assert.deepEqual(readWorkshop(JSON.stringify({v:1,ws:999999})),{v:1,ws:0});
 assert.equal(JSON.parse(writeWorkshop({ws:5})).ws,5);
 assert.equal(JSON.parse(writeWorkshop({ws:-9})).ws,0);
});

test('実行時: 戦争なしでも加工 1 回ごとに工房値が積まれる',()=>{
 const props=new Map(),errors=[];
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 assert.equal(workshopOf(world),0);
 assert.equal(addWorkshopPoint(world,e=>errors.push(e)),1);
 assert.equal(addWorkshopPoint(world,e=>errors.push(e)),2);
 assert.equal(workshopOf(world),2);
 assert.equal(errors.length,0);
 // 上限に達したら増やさない。
 props.set('hakkai:workshop_v1',writeWorkshop({ws:WORKSHOP_CAP}));
 assert.equal(addWorkshopPoint(world,e=>errors.push(e)),WORKSHOP_CAP);
 assert.equal(workshopOf(world),WORKSHOP_CAP);
});
