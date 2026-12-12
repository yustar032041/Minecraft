// 終幕キャンペーンと最終決戦（§11.1・§11.2)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHAPTERS,chapterProgress,finaleStage,finaleLaw,finaleName,finaleEligible,finaleReward,FINALE_OFFERING,FINALE_STAGES,chapterScript,POST_FINALE} from '../addons/hakkai/BehaviorPack/scripts/finale.js';

test('6 章は順に進み・条件を満たさないと次へ行けない',()=>{
 assert.equal(CHAPTERS.length,6);
 assert.deepEqual(chapterProgress({}).done,[]);
 const p1=chapterProgress({shards:50});
 assert.deepEqual(p1.done,['shards']);
 assert.equal(p1.next,'truth');
 const all=chapterProgress({shards:50,mutants:3,depth:5,echoes:2,seals:1,voidTower:true});
 assert.equal(all.cleared,true);
 const blocked=chapterProgress({shards:50,mutants:3,depth:5,echoes:2});
 assert.equal(blocked.cleared,false);
 assert.equal(blocked.next,'merge');
});

test('終幕の主は 3 形態・法則が入れ替わる',()=>{
 assert.equal(FINALE_STAGES,3);
 assert.equal(finaleStage(1),0);
 assert.equal(finaleStage(.5),1);
 assert.equal(finaleStage(.1),2);
 assert.equal(finaleName(0),'終幕の主');
 assert.equal(finaleName(2),'終幕の主・終焉');
 const law=finaleLaw(5,1);
 assert.deepEqual(finaleLaw(5,1),law);
 assert.ok(['lowgrav','fog','swarm','quick','mirror'].includes(law));
});

test('挑戦条件・報酬・エンディング後',()=>{
 assert.equal(finaleEligible({armorTotal:47,shards:FINALE_OFFERING}),true);
 assert.equal(finaleEligible({armorTotal:30,shards:FINALE_OFFERING}),false);
 assert.equal(finaleEligible({armorTotal:47,shards:10}),false);
 const r=finaleReward();
 assert.equal(r.seals,1);
 assert.equal(r.unlock,'final_gear');
 assert.equal(POST_FINALE.echoMutants,true);
 assert.ok(chapterScript('shards').some(l=>l.includes('第一章')));
 assert.deepEqual(chapterScript('bogus'),[]);
});
