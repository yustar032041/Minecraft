// v8.0.0 探索の大型アップデート：奇景（台地・峡谷・奇岩林・クレーター）と地下遺跡。
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WONDER_KINDS,REALM_WONDERS,createWonders} from '../addons/hakkai/BehaviorPack/scripts/realm_wonders.js';
import {RUIN_REALMS,RUIN_NAMES,RUIN_SIZE,RUIN_N,RUIN_STEP,PALETTES,ruinLayout,createRuins} from '../addons/hakkai/BehaviorPack/scripts/realm_ruins.js';
import {createRuinDiscovery,lordKey,WONDER_KEY,RUIN_KEY} from '../addons/hakkai/BehaviorPack/scripts/realm_ruin_discovery.js';
import {WATER_LEVEL} from '../addons/hakkai/BehaviorPack/scripts/realm_hydrology.js';

const world=seedFunctions('731',places);
const span=2400;
for(const r of [0,1,2,3,4,5,6,7])world.height(r,0,0);

test('wonders: every ground realm gets many, of its own kinds; none underground or in the sky',()=>{
 for(const r of [0,1,2,3,4,7]){
  const list=world.shape.wonders.within(r,-span,-span,span,span);
  assert.ok(list.length>=20,`realm ${r}: ${list.length} wonders`);
  const kinds=new Set(list.map(c=>c.kind));
  for(const k of kinds)assert.ok(REALM_WONDERS[r].kinds.includes(k),`realm ${r} kind ${k}`);
  assert.ok(kinds.size>=2,`realm ${r} has variety`);
  for(const c of list){assert.ok(c.name.endsWith(WONDER_KINDS[c.kind].name));assert.ok(c.hint);}
 }
 for(const r of [5,6])assert.equal(world.shape.wonders.within(r,-span,-span,span,span).length,0);
});

test('wonders change the ground: mesas rise, canyons and craters sink, spires stand tall',()=>{
 const seen={};
 for(const r of [0,1,2,3,4,7])for(const c of world.shape.wonders.within(r,-span,-span,span,span)){
  if(seen[c.kind]>=4)continue;seen[c.kind]=(seen[c.kind]??0)+1;
  const h=world.height(r,c.x,c.z);
  if(c.kind==='mesa'){assert.ok(h>=c.G+c.H-1,`mesa top ${h} vs ${c.G}+${c.H}`);assert.ok(c.H>=10);}
  if(c.kind==='canyon')assert.ok(h<=c.G-6,`canyon floor ${h} vs ${c.G}`);
  if(c.kind==='crater')assert.ok(h<=c.G-5,`crater bowl ${h} vs ${c.G}`);
  if(c.kind==='spires'){const t=world.height(r,c.top.x,c.top.z);assert.ok(t>=c.G+18,`spire ${t} vs ${c.G}`);}
  // 宝の樽がその列にある
  const p=c.kind==='spires'?c.top:c.kind==='crater'?{x:c.x+1,z:c.z}:{x:c.x,z:c.z};
  const col=world.shape.wonders.column(r,p.x,p.z,world.height(r,p.x,p.z));
  assert.ok(col?.barrel!==undefined,`${c.name} has its barrel`);
 }
 for(const k of Object.keys(WONDER_KINDS))assert.ok(seen[k]>=1,`kind ${k} checked`);
});

test('wonders keep dry where they dig: crater and canyon floors stay above water',()=>{
 for(const r of [0,1,2,3,4,7]){
  const W=WATER_LEVEL[r];
  for(const c of world.shape.wonders.within(r,-span,-span,span,span)){
   if(c.kind==='crater')assert.ok(c.G-c.D>=W+2,`${c.name}`);
   if(c.kind==='canyon')assert.ok(c.G-c.D>=W+3,`${c.name}`);
  }
 }
});

test('ruin layout: every room is reachable, the boss room is the farthest, at least two vaults',()=>{
 for(let s=0;s<40;s++){
  const rand=i=>{const x=Math.sin((s*977+i*131)*12.9898)*43758.5453;return x-Math.floor(x);};
  const L=ruinLayout(rand);
  assert.equal(L.rooms.length,RUIN_N*RUIN_N);
  assert.equal(L.rooms.filter(r=>r.type==='entrance').length,1);
  assert.equal(L.rooms.filter(r=>r.type==='boss').length,1);
  assert.ok(L.rooms.filter(r=>r.type==='vault').length>=2);
  // 入口からの幅優先で全部屋に届く
  const seen=new Set([`0,${L.entry}`]),q=[[0,L.entry]];
  while(q.length){const [x,z]=q.shift();for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz;if(a<0||b<0||a>=RUIN_N||b>=RUIN_N||seen.has(`${a},${b}`)||!L.open(x,z,a,b))continue;seen.add(`${a},${b}`);q.push([a,b]);}}
  assert.equal(seen.size,RUIN_N*RUIN_N);
  assert.ok(L.edges>=RUIN_N*RUIN_N-1);
 }
});

test('ruins: placed in every realm except the dark garden, with gates, rooms and treasure',()=>{
 assert.deepEqual([...RUIN_REALMS],[0,1,2,3,4,6,7]);
 assert.equal(PALETTES[5],null);assert.equal(RUIN_NAMES[5],null);
 for(const r of RUIN_REALMS){
  const list=world.shape.ruins.within(r,-span,-span,span,span);
  assert.ok(list.length>=3,`realm ${r}: ${list.length} ruins`);
  const c=list[0];assert.equal(c.name,RUIN_NAMES[r]);
  if(r!==6){
   // 地下：床は地表より下、階段の口は地上
   assert.ok(c.F+7<world.height(r,c.x,c.z),`realm ${r} ruin under ground`);
   assert.ok(c.len>=6&&c.len<=30);
  }
  // 部屋の中は空いていて、覇者の間には宝物庫の樽が2つ
  let barrels=0,relic=0,open=0;
  for(let x=c.x0;x<c.x0+RUIN_SIZE;x++)for(let z=c.z0;z<c.z0+RUIN_SIZE;z++){
   const col=world.shape.ruins.column(r,x,z,world.height(r,x,z));
   if(!col)continue;
   barrels+=col.barrels.length;relic+=col.barrels.filter(b=>b.grade==='relic').length;
   if(col.carve.some(([a,b])=>a<=c.F&&b>=c.F+2))open++;
  }
  assert.equal(relic,2,`realm ${r} boss vault`);
  assert.ok(barrels>=4,`realm ${r} barrels ${barrels}`);
  assert.ok(open>RUIN_N*RUIN_N*60,`realm ${r} open cells ${open}`);
 }
});

test('ruins: the entrance stair climbs from the floor to the gate one block per step',()=>{
 for(const r of [0,2,4]){
  const c=world.shape.ruins.within(r,-span,-span,span,span)[0];
  const z=c.z0+c.layout.entry*RUIN_STEP+6;let last=c.F;
  for(let s=1;s<=c.len;s++){
   const col=world.shape.ruins.column(r,c.x0-s,z,world.height(r,c.x0-s,z));
   assert.ok(col,`step ${s}`);
   const floor=col.parts.find(p=>p[2]===PALETTES[r].floor)[0]+1;
   assert.ok(floor-last<=1,`step ${s}: ${last}→${floor}`);last=floor;
   assert.ok(col.carve.some(([a,b])=>a===floor&&b>=floor+2),`headroom at ${s}`);
  }
 }
});

test('ruins and wonders never overlap each other, landmarks or the islets',()=>{
 for(const r of [0,1,2,3,4,7]){
  const ruins=world.shape.ruins.within(r,-span,-span,span,span);
  for(const w of world.shape.wonders.within(r,-span,-span,span,span))for(const c of ruins){
   const apart=Math.abs(w.x-c.x)>w.reach+RUIN_SIZE/2+2||Math.abs(w.z-c.z)>w.reach+RUIN_SIZE/2+2;
   assert.ok(apart||Math.abs(w.x-c.x)>w.reach+RUIN_SIZE/2+c.len,`${w.name} vs ${c.name}`);
  }
  for(const c of ruins)assert.equal(world.shape.landmarks.near(r,c.x,c.z),undefined);
 }
});

test('planners are seed-deterministic and do not depend on which chunk asks first',()=>{
 const a=seedFunctions('42',places),b=seedFunctions('42',places);
 a.height(2,0,0);b.height(2,0,0);
 const one=a.shape.ruins.within(2,-1600,-1600,1600,1600).map(c=>c.id);
 b.height(2,900,900);b.shape.ruins.near(2,1200,-800);
 assert.deepEqual(one,b.shape.ruins.within(2,-1600,-1600,1600,1600).map(c=>c.id));
 assert.deepEqual(a.shape.wonders.within(2,-1600,-1600,1600,1600).map(c=>`${c.x},${c.z}`),b.shape.wonders.within(2,-1600,-1600,1600,1600).map(c=>`${c.x},${c.z}`));
});

test('ruin discovery: notices once, the boss room wakes the lord once per ruin',()=>{
 const props=new Map(),notes=[],lords=[];
 const wp={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v)};
 const c=world.shape.ruins.within(0,-span,-span,span,span)[0];
 const bossRoom=c.layout.boss,centre={x:c.x0+bossRoom[0]*RUIN_STEP+6,z:c.z0+bossRoom[1]*RUIN_STEP+6};
 const pp=new Map();
 const player={dimension:{id:'hakkai:realm_0'},location:{x:c.mouth.x,y:c.F+12,z:c.mouth.z},getDynamicProperty:k=>pp.get(k),setDynamicProperty:(k,v)=>pp.set(k,v)};
 const finds=createRuinDiscovery({wonderNear:()=>undefined,ruinNear:(r,x,z)=>world.shape.ruins.near(r,Math.floor(x),Math.floor(z)),ruinRoom:(cc,x,z)=>world.shape.ruins.roomAt(cc,Math.floor(x),Math.floor(z)),
  world:wp,spawnLord:(d,r,at,name)=>{lords.push({r,at,name});return {id:'lord'};},notice:(p,m)=>notes.push(m)});
 finds.playerTick(player);finds.playerTick(player);
 assert.equal(notes.filter(n=>n.includes('地下遺跡')).length,1);
 assert.equal(JSON.parse(pp.get(RUIN_KEY)).length,1);
 player.location={x:centre.x+.5,y:c.F,z:centre.z+.5};
 finds.playerTick(player);finds.playerTick(player);
 assert.equal(lords.length,1);assert.equal(lords[0].name,c.name);
 assert.equal(props.get(lordKey(c)),1);
 // 平和なら目覚めない
 const quiet=createRuinDiscovery({ruinNear:(r,x,z)=>world.shape.ruins.near(r,Math.floor(x),Math.floor(z)),ruinRoom:(cc,x,z)=>world.shape.ruins.roomAt(cc,Math.floor(x),Math.floor(z)),world:{getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}},spawnLord:()=>{throw Error('no');},peaceful:()=>true});
 quiet.playerTick(player);
 assert.equal(typeof WONDER_KEY,'string');
});

test('wonder discovery tells where the barrel is',()=>{
 const w=world.shape.wonders.within(0,-span,-span,span,span)[0],pp=new Map(),notes=[];
 const finds=createRuinDiscovery({wonderNear:()=>w,world:{getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}},notice:(p,m)=>notes.push(m)});
 const p={dimension:{id:'hakkai:realm_0'},location:{x:w.x+5,y:90,z:w.z},getDynamicProperty:k=>pp.get(k),setDynamicProperty:(k,v)=>pp.set(k,v)};
 finds.playerTick(p);finds.playerTick(p);
 assert.equal(notes.length,1);assert.ok(notes[0].includes(w.name)&&notes[0].includes(w.hint));
});

test('the column writer places wonders and ruins after ores and caves',async()=>{
 const {readFileSync}=await import('node:fs');
 const src=readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/seeded_worlds.js',import.meta.url),'utf8');
 const ore=src.indexOf('const ore=site?undefined:oreColumn'),w=src.indexOf('shapeWorld.wonders.column'),u=src.indexOf('shapeWorld.ruins.column');
 assert.ok(ore>0&&w>ore&&u>w);
 assert.match(src,/fillBarrel\(rd,\{x,y:b\.y,z\},realm,b\.grade/);
 assert.ok(createWonders&&createRuins);
});
