import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {REALM_WONDERS,wonderPlan,spectaclePlan} from '../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js';
import {NETHER_GEO,NETHER_ORDER,END_GEO,END_ORDER} from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';
import {PILLAR_FLOORS,PILLAR_FLOOR_LABELS,pillarPlan,kusabiShrinePlan} from '../addons/tengai/BehaviorPack/scripts/core/structures_core.js';

const read=p=>fs.readFileSync(p,'utf8');
const seeded=read('addons/hakkai/BehaviorPack/scripts/seeded_worlds.js');
const main=read('addons/hakkai/BehaviorPack/scripts/main.js');

test('界の不思議: 8 界それぞれに 1 種の幻想的な名所があり、決定論で出る',()=>{
 assert.equal(REALM_WONDERS.length,8);
 for(const w of REALM_WONDERS)assert.ok(w.name&&w.lore,w.name);
 const gate=(_x,_z,_r,salt)=>salt===7301?.02:salt===7307?.3:.5;
 for(let r=0;r<8;r++){
  const w=wonderPlan(r,-3,4,gate);assert.ok(w,`realm ${r}`);
  assert.ok(w.ops.length>=40&&w.ops.length<=700,`${r}: ${w.ops.length}`);
  assert.equal(new Set(w.ops.map(q=>`${q.x},${q.y},${q.z}`)).size,w.ops.length,'重複なし');
  assert.ok(w.ops.every(q=>q.x>=-48&&q.x<-32&&q.z>=64&&q.z<80&&q.y>=1&&q.y<=23),'チャンク内');
  assert.deepEqual(w,wonderPlan(r,-3,4,gate),'決定論');
  for(const q of w.ops)if(q.type.startsWith('hakkai:'))assert.ok(fs.existsSync(`addons/hakkai/BehaviorPack/blocks/${q.type.slice(7)}.json`),q.type);
 }
 // 回転 4 通りと、出ない判定
 for(let r=0;r<8;r++)for(let rot=0;rot<4;rot++){
  const h=(_x,_z,_r,salt)=>salt===7301?.02:salt===7307?(rot+.1)/4:.5;
  assert.ok(wonderPlan(r,-3,4,h).ops.length>=40,`${r}/${rot}`);
 }
 assert.equal(wonderPlan(0,5,5,(_x,_z,_r)=>.5),undefined,'4% の門で出ない');
 assert.equal(wonderPlan(-1,0,0,(_x,_z,_r)=>0),undefined);assert.equal(wonderPlan(8,0,0,(_x,_z,_r)=>0),undefined);
 // まれさの確認: 200×200 の区画で 4% 前後
 const rnd=(x,z,r,salt)=>{let h=2166136261;for(const v of [salt,r+9,x,z]){const sv=String(v);for(let i=0;i<sv.length;i++)h=Math.imul(h^sv.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;};
 let n=0;for(let cx=0;cx<200;cx++)for(let cz=0;cz<200;cz++)if(wonderPlan(0,cx,cz,rnd))n++;
 assert.ok(n>800&&n<1800,`出現率 ${(n/40000*100).toFixed(1)}%`);
});

test('名所の 4 種目: 各界に新しいシルエットが加わる（32 種になる）',()=>{
 for(let r=0;r<8;r++)for(let variant=0;variant<4;variant++)for(let rotation=0;rotation<4;rotation++){
  const h=(_x,_z,_r,salt)=>salt===1901?0:salt===1907?(variant+.1)/4:salt===1913?(rotation+.1)/4:.5;
  const p=spectaclePlan(r,-3,4,h);
  assert.ok(p.length>=25&&p.length<=600,`${r}/${variant}/${rotation}: ${p.length}`);
  assert.equal(new Set(p.map(q=>`${q.x},${q.y},${q.z}`)).size,p.length);
  assert.ok(p.every(q=>q.x>=-48&&q.x<-32&&q.z>=64&&q.z<80&&q.y>=1&&q.y<=23));
 }
});

test('追加世界は界の不思議を起源の巨構の次に置き、ふだんの名所はそのまま',()=>{
 assert.ok(seeded.includes("wonderPlan } from './realm_spectacles.js';"));
 const first='if(!plan){const origin=originFacilityPlan(realm,cx,cz,hash);if(origin){plan=origin.ops;originOps=origin.ops;}else{const wonder=wonderPlan(realm,cx,cz,hash);if(wonder){plan=wonder.ops;originOps=wonder.ops;}else plan=spectaclePlan(realm,cx,cz,hash);}}';
 const second='decoration===\'grand\'?grandStructureTile(realm,cx,cz,hash):(originFacilityPlan(realm,cx,cz,hash)?.ops??wonderPlan(realm,cx,cz,hash)?.ops??spectaclePlan(realm,cx,cz,hash))';
 assert.ok(seeded.includes(first),'到着時の名所の選び方');assert.ok(seeded.includes(second),'装飾タスクの名所の選び方');
});

test('ネザー 14 地形・エンド 15 地形: 新しい 4 帯がそろい、内容を持つ',()=>{
 assert.deepEqual(NETHER_ORDER,['canyon','marsh','fault','bones','ashcap','forgecity','glassgrove','basaltgrove','soulsprings','goldmine','lavaplate','fungaldepth','embermarket','obsidianspire']);
 assert.ok(END_ORDER.includes('starharbor')&&END_ORDER.includes('moongate')&&END_ORDER.length===15);
 for(const k of ['embermarket','obsidianspire'])assert.ok(NETHER_GEO[k].name&&NETHER_GEO[k].note,`nether ${k}`);
 for(const k of ['starharbor','moongate'])assert.ok(END_GEO[k].name&&END_GEO[k].note,`end ${k}`);
 // v2.3.4 で地形の実体は nether_end_build.js に分離した
 const content=read('addons/hakkai/BehaviorPack/scripts/nether_end_build.js');
 for(const k of ['embermarket','obsidianspire','starharbor','moongate'])assert.ok(content.includes(`k==='${k}'`),`builder ${k}`);
 // 既存帯の作り込み: 参照の小屋・回廊・灯篭が増えている
 for(const text of ['間欠泉の大沼','支柱のある坑道','柱の回廊','吊り橋','胞子の巨塔','星座の桟橋','棚田の果樹園','環状の柱回廊','展望砦','修理の転送門'])assert.ok(content.includes(text),text);
});

test('天蓋の既存構造の作り込み: 楔の祠に参道と燈籠、天柱に新しい部屋 2 種',()=>{
 assert.ok(PILLAR_FLOORS.includes('observatory')&&PILLAR_FLOORS.includes('cistern'));
 assert.equal(PILLAR_FLOORS.length,8);assert.equal(new Set(PILLAR_FLOORS).size,8);
 assert.ok(PILLAR_FLOOR_LABELS.observatory&&PILLAR_FLOOR_LABELS.cistern);
 // 新しい部屋が実際の回りに載る（星見台＝星図の机、水の間＝大釜）
 let sawDesk=false,sawCauldron=false;
 for(let seed=0;seed<40;seed++){
  const p=pillarPlan({x:0,z:0},seed,{ground:70});
  assert.ok(p.ops.some(op=>op.b==='tengai:pillar_core'));
  sawDesk||=p.ops.some(op=>op.b==='cartography_table');
  sawCauldron||=p.ops.some(op=>op.b==='cauldron');
 }
 assert.ok(sawDesk,'星見台の星図の机');assert.ok(sawCauldron,'水の間の大釜');
 // 楔の祠 3 種: 玉砂利の縁と参道の燈籠
 for(const kind of ['o','n','e']){
  const s=kusabiShrinePlan({x:5,z:5},64,1,kind);
  assert.ok(s.ops.some(op=>op.b==='gravel'),'玉砂利の縁');
  assert.ok(s.ops.some(op=>op.b==='lantern'||op.b==='soul_lantern'||op.b==='end_rod'),'参道の燈籠');
  assert.ok(s.ops.some(op=>op.b==='tengai:kusabi'));
  if(kind==='n')assert.ok(s.ops.filter(op=>op.b==='blackstone').length>=8,'楔炉の壁と煙突');
  if(kind==='e')assert.ok(s.ops.some(op=>op.b==='end_stone_bricks'||op.b==='end_bricks'),'星の輪');
 }
});
