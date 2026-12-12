// 変異体（§10.7)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldMutate,composeMutant,nextWeakness,weaknessLine,mutantReward,WEAKNESS_TOTAL,MUTANT_HP_MUL,isMutantBase} from '../addons/tengai/BehaviorPack/scripts/mutant.js';

test('出現は条件付き 2%・終幕モードでは常在',()=>{
 const r=()=>0.01;
 assert.equal(shouldMutate({random:r,night:true}),true);
 assert.equal(shouldMutate({random:()=>0.5,night:true}),false);
 assert.equal(shouldMutate({random:r}),false);
 assert.equal(shouldMutate({random:()=>0.9,always:true}),true);
});

test('組成は serial ごとに一意・HP は 6〜8 倍',()=>{
 const seen=new Set();
 for(let s=0;s<200;s++){const m=composeMutant(9,'c_gashadokuro',s);seen.add(m.name+m.trait+m.gimmick);assert.ok(m.hpMul>=MUTANT_HP_MUL.min&&m.hpMul<=MUTANT_HP_MUL.max);}
 assert.ok(seen.size>50);
 const a=composeMutant(5,'c_kui_hai',7),b=composeMutant(5,'c_kui_hai',7);
 assert.deepEqual(a,b);
 assert.ok(a.id.startsWith('mut:c_kui_hai:7'));
});

test('弱点は 3 段階で判明し・その後は undefined',()=>{
 let st;st=nextWeakness(st);assert.equal(st.found,1);assert.equal(st.part,'頭');
 st=nextWeakness(st);assert.equal(st.found,2);
 st=nextWeakness(st);assert.equal(nextWeakness(st),undefined);
 assert.equal(weaknessLine({found:2}),'弱点 2/3');
 assert.equal(weaknessLine(undefined),'弱点 0/3');
 assert.equal(WEAKNESS_TOTAL,3);
});

test('報酬は最高級（欠片大口＋変異の核)・難易度で増える',()=>{
 const r=mutantReward(6),rf=mutantReward(6,'finale');
 assert.ok(r.shards>=60);
 assert.ok(rf.shards>r.shards);
 assert.ok(r.cores>=1);
 assert.equal(r.label,'変異の核');
});

test('八界の foe・wild も変異の母数（§15)・天蓋の c_ も対象',()=>{
 assert.equal(isMutantBase('hakkai:foe_3_4'),true);
 assert.equal(isMutantBase('hakkai:wild_1_0'),true);
 assert.equal(isMutantBase('tengai:c_gashadokuro'),true);
 assert.equal(isMutantBase('minecraft:zombie'),false);
});
