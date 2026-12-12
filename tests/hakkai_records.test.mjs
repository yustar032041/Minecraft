// 記録の書庫・戦闘帳簿・終幕画廊（§9.2・§17・§11.10)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACHIEVEMENTS,RECORD_KINDS,newlyAchieved,titleOf,ledgerAdd,ledgerTop,ledgerLines,galleryItems} from '../addons/hakkai/BehaviorPack/scripts/records.js';

test('実績は 4 系統 12 種・新規達成だけ返す',()=>{
 assert.deepEqual(RECORD_KINDS,['industry','hunt','explore','merit']);
 assert.equal(ACHIEVEMENTS.length,12);
 const got=newlyAchieved({machineRuns:1},{});
 assert.equal(got.length,1);
 assert.equal(got[0].id,'first_machine');
 const again=newlyAchieved({machineRuns:1},['first_machine']);
 assert.equal(again.length,0);
 const multi=newlyAchieved({machineRuns:600,workshopValue:400},[]);
 assert.ok(multi.some(a=>a.id==='auto_hub'));
 assert.ok(multi.every(a=>a.reward>0));
});

test('称号は最も重いものを 1 つ',()=>{
 assert.equal(titleOf({}),'旅人');
 assert.equal(titleOf({maxDepth:10}),'深淵の歩み');
 assert.equal(titleOf({maxDepth:10,finale:1}),'終幕を閉じる者');
});

test('戦闘帳簿は上位 5 件・空でも壊れない',()=>{
 let l;
 l=ledgerAdd(l,{name:'終幕の主',damage:900,seconds:120});
 l=ledgerAdd(l,{name:'変異体',damage:300,seconds:60});
 assert.equal(ledgerTop(l).length,2);
 assert.equal(ledgerTop(l)[0].name,'終幕の主');
 const lines=ledgerLines(l);
 assert.ok(lines[0].includes('900'));
 assert.deepEqual(ledgerLines(undefined),['§7まだ記録がありません']);
 const big=Array.from({length:30},(_,i)=>({name:`x${i}`,damage:i,seconds:1}));
 assert.equal(ledgerTop(ledgerAdd({rows:big},{name:'y',damage:0,seconds:1})).length,5);
});

test('画廊は達成ごとに絵と字幕が増える',()=>{
 const g=galleryItems({finale:1,maxDepth:10},{finale:'11/23'});
 assert.equal(g.length,2);
 assert.ok(g[0].caption.includes('11/23'));
 assert.deepEqual(galleryItems({}),[]);
});
