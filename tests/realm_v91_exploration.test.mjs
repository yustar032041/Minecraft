// v9.1.0 探索の大型アップデート第2弾：第二の大地形層（10種）、小拠点30種、秘境の地形帯16種、
// 探検家の位、樽の金のりんご・エンチャントされた金のりんご。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {MEGA_KINDS,REALM_MEGAFORMS,REALM_TERRAINS} from '../addons/hakkai/BehaviorPack/scripts/realm_megaforms.js';
import {OUTPOST_TYPES,OUTPOST_ARCHES,OUTPOST_REALMS,outpostBlueprint} from '../addons/hakkai/BehaviorPack/scripts/realm_outposts.js';
import {paintColumn} from '../addons/hakkai/BehaviorPack/scripts/realm_blueprint.js';
import {GRAND_BIOMES,wildBiomeAt,grandBiomeAt,grandFeature,RELIEF_KINDS} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
import {createStructureBosses,EXPLORER_RANKS,explorerRank,compassName,OUTPOST_KEY,EXPLORE_KEY,EXPLORE_RANK_KEY,STRONG_KEY} from '../addons/hakkai/BehaviorPack/scripts/structure_bosses.js';
import {LOOT_GRADES,rollLoot} from '../addons/hakkai/BehaviorPack/scripts/realm_loot.js';
import {SOURCES} from '../addons/hakkai/BehaviorPack/scripts/discovery_core.js';

const ROOT=new URL('../',import.meta.url).pathname;
const vanilla=new Set(fs.readFileSync(ROOT+'tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt','utf8').split(/\r?\n/));
const custom=new Set();
for(const f of fs.readdirSync(ROOT+'addons/hakkai/BehaviorPack/blocks',{recursive:true}))if(String(f).endsWith('.json'))custom.add(JSON.parse(fs.readFileSync(ROOT+'addons/hakkai/BehaviorPack/blocks/'+f,'utf8'))['minecraft:block']?.description?.identifier);
const validBlock=t=>{t=t.replace(/!p$/,'');return t.startsWith('minecraft:')?vanilla.has(t):custom.has(t);};

const world=seedFunctions('731',places);
const span=2400;
for(const r of [0,1,2,3,4,5,6,7])world.height(r,0,0);
const NEW_KINDS=['crater','lake','mesa','waterfall','glacier','shrooms','spires','cavern','lavafield','geode'];

test('second terrain layer: ten new kinds, six per realm, also underground (5), never in the sky (6)',()=>{
 for(const k of NEW_KINDS)assert.ok(MEGA_KINDS[k]?.name&&MEGA_KINDS[k].hint,k);
 const all=new Set();
 for(const r of [0,1,2,3,4,5,7]){
  assert.equal(REALM_TERRAINS[r].kinds.length,6);
  const list=world.shape.terrains.within(r,-span,-span,span,span);
  assert.ok(list.length>=12,`realm ${r}: ${list.length} terrains`);
  const kinds=new Set(list.map(c=>c.kind));assert.ok(kinds.size>=4,`realm ${r} variety ${[...kinds]}`);
  for(const c of list){assert.ok(REALM_TERRAINS[r].kinds.includes(c.kind));assert.ok(c.name.endsWith(MEGA_KINDS[c.kind].name));assert.ok(c.id.startsWith('t'));all.add(c.kind);}
 }
 for(const k of NEW_KINDS)assert.ok(all.has(k),`kind ${k} appears somewhere`);
 assert.equal(REALM_TERRAINS[6],null);assert.equal(world.shape.terrains.within(6,-span,-span,span,span).length,0);
 // v9.0.0 の大地形の表はそのまま（既存ワールドの配置が動かない）
 assert.deepEqual(REALM_MEGAFORMS[0].kinds,['range','arch','tree','floating','terraces']);
 assert.equal(REALM_MEGAFORMS[5],null);
});

test('new terrains never overlap megaforms, strongholds, wonders or each other',()=>{
 for(const r of [0,2,5]){
  const list=world.shape.terrains.within(r,-span,-span,span,span);
  for(const c of list){
   for(const m of world.shape.megaforms.within(r,c.x-600,c.z-600,c.x+600,c.z+600))assert.ok(Math.hypot(m.x-c.x,m.z-c.z)>=m.reach+c.reach,`${c.name} vs ${m.name}`);
   for(const s of world.shape.strongholds.within(r,c.x-400,c.z-400,c.x+400,c.z+400))assert.ok(Math.hypot(s.x-c.x,s.z-c.z)>=s.reach+c.reach,`${c.name} vs ${s.name}`);
  }
 }
});

test('each new terrain changes the ground, has its treasure barrel and writes only real blocks',()=>{
 const seen={};
 for(const r of [0,1,2,3,4,5,7])for(const c of world.shape.terrains.within(r,-span,-span,span,span)){
  if(seen[c.kind]>=2)continue;seen[c.kind]=(seen[c.kind]??0)+1;
  const p=world.shape.terrains.cachePoint(c),h=world.height(r,p.x,p.z);
  if(c.kind==='crater')assert.ok(h<=c.G-6,`crater sinks ${h} vs ${c.G}`);
  if(c.kind==='cavern'||c.kind==='waterfall'||c.kind==='glacier')assert.ok(h>=c.G+8,`${c.kind} rises over its cave ${h} vs ${c.G}`);
  let barrels=0,water=0;
  for(let dx=-c.reach;dx<=c.reach;dx+=1)for(let dz=-c.reach;dz<=c.reach;dz+=3){
   const x=c.x+dx,z=c.z+dz,col=world.shape.terrains.column(r,x,z,world.height(r,x,z));
   for(const [a,b,t] of col?.parts??[]){assert.ok(a<=b&&b<=152,`${c.kind} run ${a}..${b}`);assert.ok(validBlock(t),`${c.kind}: ${t}`);if(t==='minecraft:water')water++;}
  }
  for(let dx=-c.reach;dx<=c.reach;dx++)for(let dz=-c.reach;dz<=c.reach;dz++){const x=c.x+dx,z=c.z+dz;barrels+=world.shape.terrains.column(r,x,z,world.height(r,x,z))?.barrels?.length??0;}
  assert.ok(barrels>=1,`${c.name} keeps a barrel`);
  if(c.kind==='lake'||c.kind==='waterfall')assert.ok(water>0,`${c.kind} holds water`);
 }
 assert.ok(Object.keys(seen).length>=9,`kinds checked ${Object.keys(seen)}`);
});

test('lake water is held: every water column touches only water or ground at least as high',()=>{
 const c=[0,1,3,5,7].flatMap(r=>world.shape.terrains.within(r,-span,-span,span,span)).find(q=>q.kind==='lake');assert.ok(c,'a lake');
 const W=c.G-1,top=(x,z)=>world.height(c.r,x,z);
 for(let dx=-c.reach;dx<=c.reach;dx++)for(let dz=-c.reach;dz<=c.reach;dz++){
  const x=c.x+dx,z=c.z+dz,col=world.shape.terrains.column(c.r,x,z,top(x,z));
  if(!col?.parts.some(q=>q[2]==='minecraft:water'))continue;
  for(const [ax,az] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const n=world.shape.terrains.column(c.r,x+ax,z+az,top(x+ax,z+az));
   assert.ok(n?.parts.some(q=>q[2]==='minecraft:water')||top(x+ax,z+az)>=W,`leak at ${x+ax},${z+az}`);
  }
 }
});

test('outposts: 30 named types in 6 lines, real blocks, barrels on the pad',()=>{
 assert.equal(OUTPOST_TYPES.length,30);
 assert.equal(new Set(OUTPOST_TYPES.map(t=>t.id)).size,30);assert.equal(new Set(OUTPOST_TYPES.map(t=>t.name)).size,30);
 for(const a of Object.keys(OUTPOST_ARCHES))assert.equal(OUTPOST_TYPES.filter(t=>t.arch===a).length,5,a);
 const rand=i=>{const x=Math.sin((i+1)*12.9898)*43758.5453;return x-Math.floor(x);};
 for(const t of OUTPOST_TYPES)for(const r of OUTPOST_REALMS){
  const bp=outpostBlueprint(t,r,rand);
  assert.ok(bp.barrels.length>=1,`${t.id} has a barrel`);
  for(const b of bp.barrels)assert.ok(Math.abs(b.u)<=bp.hu&&Math.abs(b.v)<=bp.hv,`${t.id} barrel on pad`);
  for(const m of JSON.stringify(bp.ops).matchAll(/"((?:minecraft|hakkai):[a-z0-9_]+)(?:!p)?"/g))assert.ok(validBlock(m[1]),`${t.id}: ${m[1]}`);
  for(const [a,b] of paintColumn(bp.ops,0,0)??[])assert.ok(a>=-40&&b<=bp.H+4,`${t.id} height ${a}..${b} vs ${bp.H}`);
 }
});

test('outposts are common in every ground realm and stay clear of every bigger site',()=>{
 for(const r of [0,1,2,3,4,5,7]){
  const list=world.shape.outposts.within(r,-span,-span,span,span);
  assert.ok(list.length>=80,`realm ${r}: ${list.length} outposts`);
  assert.ok(new Set(list.map(c=>c.type)).size>=25,`realm ${r} types`);
  for(const c of list.slice(0,40)){
   for(const s of world.shape.strongholds.within(r,c.x-300,c.z-300,c.x+300,c.z+300))assert.ok(Math.hypot(s.x-c.x,s.z-c.z)>=s.reach+c.reach,`${c.name} vs ${s.name}`);
   for(const m of [...world.shape.megaforms.within(r,c.x-600,c.z-600,c.x+600,c.z+600),...world.shape.terrains.within(r,c.x-600,c.z-600,c.x+600,c.z+600)])assert.ok(Math.hypot(m.x-c.x,m.z-c.z)>=m.reach+c.reach,`${c.name} vs ${m.name}`);
   const col=world.shape.outposts.column(r,c.x,c.z);assert.ok(col===undefined||col.site.id===c.id);
   assert.equal(world.height(r,c.x,c.z),c.G,`${c.name} pad is level`);
  }
 }
 assert.equal(world.shape.outposts.within(6,-span,-span,span,span).length,0);
});

test('wild biomes: two per realm, new relief kinds and features with real blocks',()=>{
 for(let r=0;r<8;r++){
  assert.equal(GRAND_BIOMES[r].length,6);
  const seen=new Set();
  for(let x=-3000;x<=3000;x+=60)for(let z=-3000;z<=3000;z+=60){const w=wildBiomeAt(r,x,z,world.noise);if(w){seen.add(w.profile.id);assert.ok(w.grand&&w.wild);}}
  assert.equal(seen.size,2,`realm ${r} shows both wild biomes`);
 }
 for(const k of ['ridges','potholes','canyons','plateau'])assert.ok(RELIEF_KINDS.includes(k));
 for(const kind of ['stones','ruin','lamp','crystals']){
  const p=GRAND_BIOMES.flat().find(q=>q.feature.kind===kind);assert.ok(p,kind);
  const out=grandFeature(p.feature,i=>((i*7919)%1000)/1000);assert.ok(out.length>=3,kind);
  for(const [,,,b] of out)assert.ok(validBlock(b),`${kind}: ${b}`);
 }
 // 大地の地形帯（3つめの模様）がある所では、そちらが勝つ（古い地形帯の答えは変わらない）
 let grand=0;for(let x=-2000;x<=2000;x+=50)if(grandBiomeAt(0,x,x*.7,world.noise))grand++;assert.ok(grand>0);
});

test('explorer ranks: thresholds rise, rewards are given once, golden apples first',()=>{
 assert.deepEqual(EXPLORER_RANKS.map(r=>r[0]),[3,10,25,50,100,200,350]);
 assert.equal(explorerRank(0),-1);assert.equal(explorerRank(3),0);assert.equal(explorerRank(49),2);assert.equal(explorerRank(1000),6);
 assert.equal(EXPLORER_RANKS[0][2][0][0],'minecraft:golden_apple');
 assert.ok(EXPLORER_RANKS.slice(3).every(r=>r[2].some(([id])=>id==='minecraft:enchanted_golden_apple')));
 assert.equal(compassName(0,-10),'北');assert.equal(compassName(10,0),'東');assert.equal(compassName(0,10),'南');assert.equal(compassName(-10,-10),'北西');
 assert.ok(SOURCES.explorer&&Math.abs(SOURCES.explorer.reduce((a,b)=>a+b,0)-1)<1e-9);

 const props=new Map(),given=[],notes=[],mei=[],maps=[];
 const p={name:'tester',isValid:true,location:{x:0,y:80,z:0},dimension:{id:'hakkai:realm_2',spawnItem:()=>{}},
  getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),addExperience:()=>{},playSound:()=>{},
  getComponent:()=>({container:{addItem:s=>{given.push([s.typeId,s.amount]);return undefined;}}})};
 class ItemStack{constructor(id,n){this.typeId=id;this.amount=n;}}
 let site={x:10,z:10,reach:8,name:'赤砂の灯台',arch:'watch'};
 const keepers=createStructureBosses({world:{getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}},system:{currentTick:0},ItemStack,
  outpostNear:()=>site,sitesAround:()=>[{kind:'outpost',name:'赤砂の風車小屋',x:200,z:0},{kind:'mega',name:'灼砂の溶岩原',x:0,z:-500}],
  giveMei:(q,r,src)=>mei.push(src),giveMap:()=>maps.push(1),notice:(q,m)=>notes.push(m)});
 // 古いセーブ：大建造物を 2 つ見つけていた
 props.set(STRONG_KEY,JSON.stringify(['2:1,1','2:5,5']));
 keepers.playerTick(p);
 assert.equal(props.get(EXPLORE_KEY),3,'old finds count once, plus the new outpost');
 assert.equal(props.get(EXPLORE_RANK_KEY),0);
 assert.ok(notes.some(m=>m.includes('小拠点「赤砂の灯台」')));assert.ok(notes.some(m=>m.includes('駆け出しの旅人')));
 assert.deepEqual(given,[['minecraft:golden_apple',2],['minecraft:iron_ingot',6]]);
 keepers.playerTick(p);assert.equal(props.get(EXPLORE_KEY),3,'the same outpost is not counted twice');
 for(let i=0;i<7;i++){site={...site,x:100+i*200};p.location={x:site.x,y:80,z:site.z};keepers.playerTick(p);}
 p.location={x:0,y:80,z:0};
 assert.equal(props.get(EXPLORE_KEY),10);assert.equal(props.get(EXPLORE_RANK_KEY),1);assert.equal(maps.length,1);
 assert.equal(JSON.parse(props.get(OUTPOST_KEY)).length,8);
 const j=keepers.journal(p);
 assert.equal(j.rankName,'見習い探検家');assert.equal(j.next.left,15);
 assert.equal(j.unfound[0].name,'赤砂の風車小屋');assert.equal(j.unfound[0].dir,'東');assert.equal(j.unfound[1].dir,'北');
});

test('barrels give golden apples often and enchanted golden apples rarely',()=>{
 for(const g of Object.keys(LOOT_GRADES)){assert.ok(Array.isArray(LOOT_GRADES[g].apple),g);assert.ok(LOOT_GRADES[g].gapple>0&&LOOT_GRADES[g].gapple<=.05,g);}
 let s=12345;const rand=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};
 for(const [grade,[lo,hi],[elo,ehi]] of [['cache',[.2,.45],[0,.04]],['relic',[.75,.97],[.04,.2]]]){
  let a=0,e=0;const N=4000;
  for(let i=0;i<N;i++){const items=rollLoot(2,grade,rand);if(items.some(q=>(q.id??q[0])==='minecraft:golden_apple'))a++;if(items.some(q=>(q.id??q[0])==='minecraft:enchanted_golden_apple'))e++;}
  assert.ok(a/N>=lo&&a/N<=hi,`${grade} golden ${a/N}`);assert.ok(e/N>=elo&&e/N<=ehi,`${grade} enchanted ${e/N}`);
 }
});
