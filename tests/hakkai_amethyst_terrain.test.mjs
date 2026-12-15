// 紫晶は地形生成に組み込まれている：8 界それぞれに紫晶の絶景地形帯があり、
// 尖りの頂は amethyst_cluster（掘ると欠片 4 個）。既存の地形帯の番号は動かさない。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {VISTA_BIOMES,vistaBiomeAt} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
import {seedFunctions} from './seed_terrain_helpers.mjs';

test('every realm gained one amethyst vista biome (and the vNext myth one after it)',()=>{
 for(let r=0;r<8;r++){
  const row=VISTA_BIOMES[r];
  assert.ok(row.length>=14,`realm ${r}: ${row.length}`);
  // 紫晶は後ろから 2 番目・神話の地形帯（vNext）が最後尾に追加される
  const amethyst=row[row.length-2],myth=row[row.length-1];
  assert.ok(amethyst.name.startsWith('紫晶'),`realm ${r}: ${amethyst.name}`);
  assert.equal(amethyst.vista,true);
  assert.equal(amethyst.realm,r);
  const f=amethyst.feature;
  assert.equal(f.kind,'crystal_cluster',amethyst.name);
  assert.equal(f.block,'minecraft:amethyst_block',amethyst.name);
  assert.equal(f.alt,'minecraft:amethyst_cluster',amethyst.name);
  assert.equal(myth.vista,true,`realm ${r}: ${myth.name}`);
  assert.equal(myth.realm,r);
  assert.notEqual(myth.name,amethyst.name);
 }
});

test('the appended biomes do not move the existing vista selection',()=>{
 // 既存の地形帯は「古い本数」で選ぶ（同じ座標は今までどおり）。紫晶は別の枠
 // （1/本数）だけ差し替わる。v10 の選び方を壊すとシードごとの地形が入れ替わる。
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/extra_biomes.js','utf8');
 assert.match(src,/for\(let r=0;r<AMETHYST_VISTA\.length;r\+\+\)VISTA\[r\]\.push\(AMETHYST_VISTA\[r\]\);/);
 assert.match(src,/index:20\+i/);
 assert.match(src,/const n=row\.length-1;/);
 assert.match(src,/Math\.floor\(lat\(noise,c\.gx,c\.gz,r,1907\)\*n\)%n/);
 assert.match(src,/lat\(noise,c\.gx,c\.gz,r,1991\)<1\/row\.length\)i=n/);
});

test('a real seed shows amethyst vista cells next to the untouched old ones',()=>{
 const {noise}=seedFunctions('731');
 let amethyst=0,other=0;
 for(let x=-1500;x<=1500;x+=40)for(let z=-1500;z<=1500;z+=40){
  const v=vistaBiomeAt(0,x,z,noise);
  if(!v)continue;
  if(v.profile.name.startsWith('紫晶'))amethyst++;else other++;
 }
 assert.ok(amethyst>2,`紫晶の区画が出ない: ${amethyst}`);
 assert.ok(other>50,`従来の地形帯が消えた: ${other}`);
});

test('the cluster tip rule still puts the mineable block on top',()=>{
 // crystal_cluster は頂（dy===h）に alt を置く。alt=amethyst_cluster なので掘ると欠片。
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/extra_biomes.js','utf8');
 assert.match(src,/case 'crystal_cluster':.*dy===h\?f\.alt:f\.block/);
});

test('realm 7 keeps its amethyst patch on the clockwork ground',()=>{
 const row=VISTA_BIOMES[7],b=row[row.length-2];
 assert.equal(b.name,'紫晶の刻原');
 assert.equal(b.top,'hakkai:clockstone');
 assert.ok(VISTA_BIOMES.map(r=>r[r.length-1].name).every(n=>new Set(VISTA_BIOMES.map(r=>r[r.length-1].name)).has(n)));
});
