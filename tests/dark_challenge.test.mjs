import {test} from 'node:test';import assert from 'node:assert/strict';
import {DARK_CHALLENGES,DARK_CHALLENGE_KEY,readDarkChallenge,darkBattleProfile} from '../addons/hakkai/BehaviorPack/scripts/dark_challenge.js';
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
test('normal threat grows within its deliberate health and damage bounds',()=>{
 for(const depth of [1,5,6,8,9,16,40,999]){const p=darkBattleProfile(1,depth,false),step=Math.min(3,Math.floor((depth-1)/8));assert.equal(p.health,step?step-1:-1);assert.equal(p.eliteHealth,4+step);assert.equal(p.strength,-1);}
});
test('in-game guide explains shared choice, equal rewards and no equipment rewriting',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const guide=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='闇世界の地下迷宮');assert.ok(guide);assert.ok(guide[1].length<500);assert.match(guide[1],/探索・標準・強敵・極限/);assert.match(guide[1],/開始者が選び、全員に適用/);assert.match(guide[1],/報酬は同じ/);assert.match(guide[1],/装備は変化しません/);
});
test('combat budget spans unarmed exploration to high-output extreme without unbounded status scaling',()=>{
 const hp=amp=>20+(amp<0?0:4*(amp+1)),hits=(health,damage,factor=1)=>Math.ceil(health/(damage*factor));
 for(const depth of [1,5,40,1000]){
  const [easy,standard,hard,extreme]=[0,1,2,3].map(x=>darkBattleProfile(x,depth,true));
  assert.equal(hp(easy.eliteHealth),20);assert.equal(hits(hp(easy.eliteHealth),1),20);assert.ok(easy.pending<=3);
  assert.ok(hp(standard.eliteHealth)<=52);assert.ok(hp(hard.eliteHealth)===160);assert.ok(hp(extreme.eliteHealth)===500);assert.equal(hits(hp(extreme.eliteHealth),33,.6),26);assert.equal(hits(hp(extreme.eliteHealth),60,.6),14);
  assert.equal(easy.strength,-1);assert.equal(standard.strength,-1);assert.equal(hard.strength,0);assert.equal(extreme.strength,1);
 }
});
test('the generated balance table exactly tracks the source entities, equipment and profiles',async()=>{
 const {execFileSync}=await import('node:child_process'),fs=await import('node:fs');const report=execFileSync(process.execPath,['--experimental-default-type=module','tools/dark_balance_report.mjs'],{encoding:'utf8'});assert.equal(report,fs.readFileSync('docs/hakkai/地下戦闘バランス計算.md','utf8'));assert.match(report,/最小 hakkai:gear_025=5/);assert.match(report,/最大 hakkai:gear_184=33/);assert.match(report,/\| 極限／40 \| 180 \| 500 \| 833.3 \| 834 \/ 167 \/ 26 \/ 14 \|/);
});
