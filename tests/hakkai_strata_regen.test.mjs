// vNext 三層の地形構造の定期復活＋難易度連動の褒賞×銘品（§25.5・§25.6)の試験。
// 台帳（strata_regen_v1）の計算・起源の巨大施設の計画・季節倍率を純関数で検証する。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {originFacilityPlan,ORIGIN_FACILITIES,spectaclePlan} from '../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js';
import {seasonBoost} from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';

const hash=(a,b,c,d)=>{let h=(a*374761393+b*668265263+c*1274126177+d*97)>>>0;h^=h>>>13;h=Math.imul(h,1274126177)>>>0;h^=h>>>16;return (h>>>0)/4294967296;};

test('起源の巨大施設は全 8 界で計画でき・枠内・心臓と壁を持つ',()=>{
 for(let r=0;r<8;r++){
  let found=null;
  for(let cx=0;cx<400&&!found;cx++)for(let cz=0;cz<400&&!found;cz++){
   const plan=originFacilityPlan(r,cx,cz,hash);
   if(plan){plan.realm=r;plan.cx=cx;plan.cz=cz;found=plan;}
  }
  assert.ok(found,`realm ${r} の起源施設が見つからない`);
  assert.ok(found.name&&found.lore,`realm ${r} の銘と物語`);
  assert.ok(ORIGIN_FACILITIES[r].core.startsWith('hakkai:')||ORIGIN_FACILITIES[r].core.startsWith('minecraft:'));
  // 枠内（16×16 に収まる・高さは 1〜22）
  for(const op of found.ops){
   assert.ok(Math.abs(op.x-(found.cx*16+8))<=6&&Math.abs(op.z-(found.cz*16+8))<=6,`枠外 ${op.x},${op.z}`);
   assert.ok(op.y>=1&&op.y<=22,`高さ外 ${op.y}`);
  }
  // 心臓（dy=6 の中心）と入口の灯りが含まれる
  assert.ok(found.ops.some(o=>o.y===6&&o.x===found.cx*16+8&&o.z===found.cz*16+8),'心臓の位置');
  assert.ok(found.ops.filter(o=>o.type==='minecraft:shroomlight').length>=4,'入口の灯り');
  assert.ok(found.ops.some(o=>o.type==='minecraft:iron_chain'),'心臓を吊る鎖');
 }
});

test('起源の心臓は同区画で常に同じ答え（決定論）',()=>{
 for(let r=0;r<8;r++)for(let cx=0;cx<8;cx++)for(let cz=0;cz<8;cz++){
  const a=originFacilityPlan(r,cx,cz,hash),b=originFacilityPlan(r,cx,cz,hash);
  assert.deepEqual(a?.ops,b?.ops);
 }
});

test('ふつうの奇景の計画は起源施設がなければ従来どおり',()=>{
 let normal=0;
 for(let cx=0;cx<200;cx++)for(let cz=0;cz<200;cz++)if(!originFacilityPlan(0,cx,cz,hash)&&spectaclePlan(0,cx,cz,hash).length)normal++;
 assert.ok(normal>50,'ふつうの奇景はまだ多い');
});

// 台帳と褒賞の計算（content.js と同じ式の純関数版）
const regenAdd=(list,x,y,z,b,layer,dim)=>{
 const k=`${x},${y},${z}`;
 if(list.some(e=>e.k===k))return list;
 list.push({k,dim,x,y,z,b,layer,at:0});
 if(list.length>400)list.splice(0,list.length-400);
 return list;
};
const reward=(realm,layer,boost)=>{
 const weight={surface:1,hanging:2,under:3,origin:2.5}[layer]??1;
 const diff=realm+weight;
 const n=Math.min(12,2+Math.floor(diff/2)+(boost-1)+(Math.random()<.4?2:0));
 const meiOdds=Math.min(.4,.03+.02*diff);
 return {diff,n,meiOdds};
};

test('台帳は重複しない・400 件で頭を切る・層のタグを持つ',()=>{
 let list=[];
 for(let i=0;i<500;i++)regenAdd(list,i,64,0,'minecraft:budding_amethyst','under','hakkai:realm_0');
 assert.equal(list.length,400);
 assert.equal(list[0].x,100); // 古い 100 件が落ちる
 assert.equal(list[399].x,499);
 const before=list.length;
 regenAdd(list,499,64,0,'minecraft:budding_amethyst','under','hakkai:realm_0');
 assert.equal(list.length,before,'同じ位置は登録しない');
 assert.ok(list.every(e=>['under','surface','hanging','origin'].includes(e.layer)));
});

test('褒賞は難易度（界＋層）で上がり・銘品の確率も上がる',()=>{
 const lo=reward(0,'surface',1),hi=reward(7,'under',2);
 assert.equal(lo.diff,1);
 assert.equal(hi.diff,10);
 assert.ok(hi.n>=lo.n+4,'深い層ほど欠片が多い');
 assert.ok(hi.meiOdds>lo.meiOdds*3,'難易度で銘品の確率が上がる');
 assert.ok(hi.meiOdds<=.4,'銘品は 4 割まで');
 const season=reward(0,'surface',2);
 assert.ok(season.n>=lo.n||season.n>=3,'季節の盛りは欠片を増やす（乱数の +2 が運で重なっても、季節分の +1 は保つ）');
});
