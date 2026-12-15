// ネザー・エンドの大規模地形（§19.2・§19.3・§19.5・vNext 大拡張)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NETHER_GEO,NETHER_ORDER,END_GEO,END_ORDER,netherCandidates,endCandidates,bossAt,NETHER_RESOURCE,END_RESOURCE,seasonBoost,seasonNote} from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';
import {netherSeason,endSeason} from '../addons/hakkai/BehaviorPack/scripts/stargazing.js';

test('ネザー 12 地形・エンド 13 地形がそろう（vNext 大拡張）',()=>{
 assert.equal(NETHER_ORDER.length,14);
 assert.equal(END_ORDER.length,15);
 assert.equal(new Set(NETHER_ORDER).size,14);
 assert.equal(new Set(END_ORDER).size,15);
 for(const k of NETHER_ORDER)assert.ok(NETHER_GEO[k]?.name&&NETHER_GEO[k]?.resource,`nether ${k}`);
 for(const k of END_ORDER)assert.ok(END_GEO[k]?.name&&END_GEO[k]?.resource,`end ${k}`);
 assert.equal(NETHER_GEO.canyon.door,'furnace');
 assert.equal(END_GEO.leviathan.resource,'hakkai:voidcore');
 assert.equal(bossAt('canyon'),'火炉の主');
 assert.equal(bossAt('leviathan'),'星獣');
 assert.equal(NETHER_RESOURCE,'flamecrystal');
 assert.equal(END_RESOURCE,'voidcore');
});

test('候補は決定論・region 512 内・3〜4 か所・重複なし（ふつうの場所も残す）',()=>{
 for(const fn of [netherCandidates,endCandidates]){
  for(let seed=0;seed<30;seed++)for(let gx=0;gx<3;gx++){
   const a=fn(seed,gx,1),b=fn(seed,gx,1);
   assert.deepEqual(a,b);
   assert.ok(a.length>=3&&a.length<=4);
   assert.equal(new Set(a.map(x=>x.kind)).size,a.length);
   for(const s of a)assert.ok(s.x>=gx*512&&s.x<(gx+1)*512&&s.z>=512&&s.z<1024);
  }
 }
});

test('季節が採掘率を実効で動かす（燃炉・焔祭＝ネザー 2 倍／星雨・流星祭＝エンド 2 倍）',()=>{
 let n2=false,e2=false,both=false;
 for(let day=0;day<16;day++){
  const bn=seasonBoost('minecraft:the_nether',day),be=seasonBoost('minecraft:the_end',day);
  assert.ok([1,2].includes(bn)&&[1,2].includes(be));
  if(bn===2)n2=true;
  if(be===2)e2=true;
  if(bn===2&&be===2)both=true; // 焔祭と流星祭が重なる祝日
  const n=netherSeason(day),e=endSeason(day);
  assert.equal(seasonBoost('minecraft:the_nether',day),(n==='燃炉'||n==='焔祭')?2:1);
  assert.equal(seasonBoost('minecraft:the_end',day),(e==='星雨'||e==='流星祭')?2:1);
  assert.ok(seasonNote('minecraft:the_nether',day).length>0);
  assert.ok(seasonNote('minecraft:the_end',day).length>0);
  assert.equal(seasonBoost('minecraft:overworld',day),1);
 }
 assert.ok(n2&&e2&&both);
});
