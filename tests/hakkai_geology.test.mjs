// 地質 5 種（§10.6)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GEOLOGY_KINDS,GEO_ORDER,geologyCandidates,geologySummary,GEO_BONUS,inGeologyBonus} from '../addons/hakkai/BehaviorPack/scripts/geology.js';

test('地質は 5 種そろい・扉と亀裂の割り当てが決定に合う',()=>{
 assert.equal(GEO_ORDER.length,5);
 assert.equal(GEOLOGY_KINDS.crystal.door,true);
 assert.equal(GEOLOGY_KINDS.canyon.crack,true);
 assert.equal(GEOLOGY_KINDS.cavern.door,true);
 assert.equal(GEOLOGY_KINDS.skyisle.crack,true);
 assert.equal(GEOLOGY_KINDS.trench.crack,true);
 assert.ok(geologySummary('canyon').includes('亀裂'));
 assert.equal(geologySummary('bogus'),'');
});

test('region 512 あたり 2〜3 か所・決定論・峡谷と水晶は離れる',()=>{
 for(let seed=1;seed<50;seed++)for(let gx=0;gx<3;gx++)for(let gz=0;gz<3;gz++){
  const a=geologyCandidates(seed,gx,gz),b=geologyCandidates(seed,gx,gz);
  assert.deepEqual(a,b);
  assert.ok(a.length>=2&&a.length<=3);
  assert.equal(new Set(a.map(x=>x.kind)).size,a.length);
  const canyon=a.find(x=>x.kind==='canyon'),crystal=a.find(x=>x.kind==='crystal');
  if(canyon&&crystal)assert.ok(Math.hypot(canyon.x-crystal.x,canyon.z-crystal.z)>=96);
  for(const s of a)assert.ok(s.x>=gx*512&&s.x<(gx+1)*512&&s.z>=gz*512&&s.z<(gz+1)*512);
 }
});

test('地質内ボーナスは 1.25 倍・範囲外は 1',()=>{
 const site={x:0,z:0};
 assert.equal(inGeologyBonus(site,{x:10,z:10}),GEO_BONUS);
 assert.equal(inGeologyBonus(site,{x:200,z:200}),1);
 assert.equal(inGeologyBonus(undefined,{x:0,z:0}),1);
});
