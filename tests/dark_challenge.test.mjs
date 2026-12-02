import {test} from 'node:test';import assert from 'node:assert/strict';
import {DARK_CHALLENGES,DARK_CHALLENGE_KEY,readDarkChallenge,darkBattleProfile} from '../Hakkai_v7.1.0/BehaviorPack/scripts/dark_challenge.js';
test('settings are player-selected, bounded and default to the old standard',()=>{
 for(const n of [undefined,null,'3',-1,4,Infinity])assert.equal(readDarkChallenge({getDynamicProperty:()=>n}),1);
 for(let n=0;n<4;n++)assert.equal(readDarkChallenge({getDynamicProperty:k=>{assert.equal(k,DARK_CHALLENGE_KEY);return n}}),n);
 assert.equal(DARK_CHALLENGES.length,4);
});
test('all difficulties remain bounded at extreme depth; beginner mode stays accessible',()=>{
 for(const depth of [1,5,20,1000,Number.MAX_SAFE_INTEGER])for(const finale of [false,true]){
  const [easy,normal,hard,extreme]=[0,1,2,3].map(n=>darkBattleProfile(n,depth,finale));
  assert.ok(easy.pending<=3&&easy.health===-1&&easy.strength===-1&&easy.attack===-1);
  assert.ok(normal.pending<=7&&normal.health<=3&&normal.attack===-1);
  assert.ok(hard.pending<=9&&extreme.pending<=10);assert.ok(extreme.eliteHealth>hard.eliteHealth);assert.ok(extreme.resistance>hard.resistance);assert.equal(hard.attack,1);assert.equal(extreme.attack,2);
 }
 for(const args of [[-1,1,false],[4,1,false],[0,0,false],[0,Infinity,false]])assert.throws(()=>darkBattleProfile(...args));
});
test('standard profile reproduces the previous scaling for every representative danger',()=>{
 for(const depth of [1,5,6,8,9,16,40,999])for(const elite of [false,true]){const p=darkBattleProfile(1,depth,false),amp=Math.min(4,Math.floor((depth-1)/8)+(elite?1:0));assert.equal(elite?p.eliteHealth:p.health,amp?amp-1:-1);assert.equal(p.strength,depth>=6?Math.min(2,Math.floor((depth-6)/12)):-1);}
});
test('in-game guide explains shared choice, equal rewards and no equipment rewriting',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/village_guide.js');const guide=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='闇世界の地下迷宮');assert.ok(guide);assert.ok(guide[1].length<500);assert.match(guide[1],/探索・標準・強敵・極限/);assert.match(guide[1],/開始者が選び、全員に適用/);assert.match(guide[1],/報酬は同じ/);assert.match(guide[1],/装備は変化しません/);
});
