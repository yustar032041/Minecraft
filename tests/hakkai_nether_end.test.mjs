// ネザー・エンドの大規模地形（§19.2・§19.3・§19.5・vNext 大拡張)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {NETHER_GEO,NETHER_ORDER,END_GEO,END_ORDER,netherCandidates,endCandidates,bossAt,NETHER_RESOURCE,END_RESOURCE,seasonBoost,seasonNote,seasonGift,seasonPrey,festivalBigGame,meteorGiftOdds} from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';
import {netherSeason,endSeason,NETHER_SEASONS,END_SEASONS} from '../addons/hakkai/BehaviorPack/scripts/stargazing.js';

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

test('v2.3.4 季節の特徴: 全 8 季節に加護があり、盛んの界の魔物は季節の素材を落とす',()=>{
 const VALID=new Set(['regeneration','fire_resistance','resistance','strength','night_vision','slow_falling','haste']);
 for(let day=0;day<8;day++){
  const gn=seasonGift('minecraft:the_nether',day),ge=seasonGift('minecraft:the_end',day);
  assert.ok(gn&&VALID.has(gn),`nether ${netherSeason(day)} の加護 ${gn}`);
  assert.ok(ge&&VALID.has(ge),`end ${endSeason(day)} の加護 ${ge}`);
  assert.equal(seasonGift('minecraft:overworld',day),undefined,'表層の季節はネザーとエンドだけ');
 }
 // 燃炉のネザー: 炎の一族は焔の原石を落とす（露出 2 倍なので確率も 2 倍）
 const burn=NETHER_SEASONS.indexOf('燃炉')*2,calm=NETHER_SEASONS.indexOf('静炉')*2;
 for(const t of ['minecraft:magma_cube','minecraft:ghast','minecraft:blaze']){
  const g=seasonPrey('minecraft:the_nether',t,burn);
  assert.ok(g&&g.id==='flamecrystal_raw'&&g.odds>.5,`${t} 燃炉 ${g?.odds}`);
 }
 assert.equal(seasonPrey('minecraft:the_nether','minecraft:zombie_pigman',burn),undefined,'炎の一族以外は対象外');
 assert.equal(seasonPrey('minecraft:the_nether','minecraft:ghast',calm),undefined,'凪の季節の獲物はなし');
 // 星雨のエンド: 虚の一族は虚の核を落とす
 const star=END_SEASONS.indexOf('星雨')*2;
 const pe=seasonPrey('minecraft:the_end','minecraft:enderman',star);
 assert.ok(pe&&pe.id==='voidcore_raw'&&pe.odds>.45,`星雨 ${pe?.odds}`);
 assert.equal(seasonPrey('minecraft:the_end','minecraft:ghast',star),undefined);
 // 焔祭の大物: ガストとマグマキューブは討伐祭 2 体分
 assert.equal(festivalBigGame('minecraft:ghast'),2);
 assert.equal(festivalBigGame('minecraft:magma_cube'),2);
 assert.equal(festivalBigGame('minecraft:blaze'),1);
 assert.equal(festivalBigGame('minecraft:zombie'),1);
 // 流星群の贈り物: 流星祭（必ず流星群の夜・星が盛ん）だけ 6%
 assert.equal(meteorGiftOdds(END_SEASONS.indexOf('流星祭')*2),.06);
 assert.equal(meteorGiftOdds(END_SEASONS.indexOf('星空')*2),0,'星が凪の夜は贈り物なし');
 // 配線: 到着の案内（seasonNote がついに使われる）・加護・獲物・大物・贈り物
 const content=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/content.js','utf8');
 for(const k of ['seasonGift(dim,day)','seasonPrey(dim,e.deadEntity.typeId,day)','seasonNote(dim,day)','festivalBigGame(e.deadEntity?.typeId)','meteorGiftOdds(day)','star_shard','flamecrystal_raw','voidcore_raw'])
  assert.ok(content.includes(k),`content.js ${k}`);
});
