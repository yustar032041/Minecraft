// ネザー・エンドの大規模地形（§19.2・§19.3・§19.5)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NETHER_GEO,NETHER_ORDER,END_GEO,END_ORDER,netherCandidates,endCandidates,bossAt,NETHER_RESOURCE,END_RESOURCE} from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';

test('ネザー 6 地形・エンド 7 地形がそろう',()=>{
 assert.equal(NETHER_ORDER.length,6);
 assert.equal(END_ORDER.length,7);
 assert.equal(NETHER_GEO.canyon.door,'furnace');
 assert.equal(END_GEO.leviathan.resource,'hakkai:voidcore');
 assert.equal(bossAt('canyon'),'火炉の主');
 assert.equal(bossAt('leviathan'),'星獣');
 assert.equal(NETHER_RESOURCE,'flamecrystal');
});

test('候補は決定論・region 512 内・2〜3 か所・重複なし',()=>{
 for(const fn of [netherCandidates,endCandidates]){
  for(let seed=0;seed<30;seed++)for(let gx=0;gx<3;gx++){
   const a=fn(seed,gx,1),b=fn(seed,gx,1);
   assert.deepEqual(a,b);
   assert.ok(a.length>=2&&a.length<=3);
   assert.equal(new Set(a.map(x=>x.kind)).size,a.length);
   for(const s of a)assert.ok(s.x>=gx*512&&s.x<(gx+1)*512&&s.z>=512&&s.z<1024);
  }
 }
});
