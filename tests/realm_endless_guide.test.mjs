// The endless realms: repeated great gates (a gate is never far away), the
// exploration guide HUD (探索の導き), step-free roads where roads meet or run
// close, and sane terrain far from the realm centre.
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {GATE_CELL,GATE_EDGE,GATE_SPACING,GATE_PAD,RELIC_PAD,gateNext} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_monuments.js';
import {ROAD_REACH,NODE_CLEAR} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_roads.js';
import {createRealmGates} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_gates.js';
import {createRealmGuide,relativeDirection,compassDirection,guideText,readGuideMode,GUIDE_KEY,GUIDE_MODES} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_guide.js';
import {generatorFor,GATE_FAR} from '../tools/audit_realm_reachability.mjs';

const W=seedFunctions('731',places);

test('repeated gates: one per square at most, apart from the main gate and each other, deterministic',()=>{
 const M=W.shape.monuments,again=seedFunctions('731',places).shape.monuments;
 for(let r=0;r<8;r++){
  const main=M.gate(r);assert.equal(M.gateCell(r,0,0),main);assert.equal(main.main,true);
  const gates=M.within(r,-6000,-6000,6000,6000).filter(m=>m.kind==='gate');
  assert.ok(gates.length>=60,`realm ${r}: ${gates.length} gates`);assert.ok(gates.includes(main));
  for(const g of gates){
   assert.equal(g.next,gateNext(r));assert.equal(g.name,main.name);
   if(!g.main){
    assert.ok(Math.hypot(g.x-main.x,g.z-main.z)>=GATE_SPACING,`realm ${r} gate near the main one`);
    // Inside its square, at least GATE_EDGE from the square's sides.
    for(const [v,c] of [[g.x,g.gx],[g.z,g.gz]])assert.ok(Math.abs(v-c*GATE_CELL)<=GATE_CELL/2-GATE_EDGE+1);
    const o=again.gateCell(r,g.gx,g.gz);assert.deepEqual([o.x,o.z,o.G,o.axis],[g.x,g.z,g.G,g.axis]);
   }
  }
  for(const a of gates)for(const b of gates)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=2*GATE_EDGE-2,`realm ${r} gates too close`);
  // No relic site crowds a gate.
  for(const c of M.within(r,-6000,-6000,6000,6000).filter(m=>m.kind==='relic'))for(const g of gates)assert.ok(Math.hypot(c.x-g.x,c.z-g.z)>=RELIC_PAD+GATE_PAD+260);
 }
});

test('nearest gate: the true nearest one, never further than GATE_FAR, also far out',()=>{
 const M=W.shape.monuments;
 for(const r of [0,3,6,7]){
  const gates=M.within(r,-9000,-9000,9000,9000).filter(m=>m.kind==='gate');
  for(let i=0;i<120;i++){
   const x=Math.round(Math.sin(i*12.9898+r)*5000),z=Math.round(Math.cos(i*78.233+r)*5000);
   const g=M.nearestGate(r,x,z),d=Math.hypot(g.x-x,g.z-z);
   let best=Infinity;for(const q of gates)best=Math.min(best,Math.hypot(q.x-x,q.z-z));
   assert.ok(Math.abs(d-best)<1e-6,`realm ${r} at ${x},${z}: ${d} vs ${best}`);
   assert.ok(d<=GATE_FAR);
  }
  for(const [x,z] of [[250000,-250000],[-1000000,40000],[29000000,29000000]]){const g=M.nearestGate(r,x,z);assert.ok(Math.hypot(g.x-x,g.z-z)<=GATE_FAR,`realm ${r} far out`);}
 }
 assert.equal(M.nearestGate(9,0,0),undefined);assert.equal(M.nearestGate(0,NaN,0),undefined);
});

test('repeated gates stand on level, dry pads with the beacon, and roads never cross them',()=>{
 const g=generatorFor('731');
 for(const r of [0,1,2,3,4,5,7]){
  const W0=g.waterLevel(r),gates=g.monuments.within(r,-3000,-3000,3000,3000).filter(m=>m.kind==='gate'&&!m.main).slice(0,6);
  assert.ok(gates.length>=3);
  for(const m of gates){
   assert.equal(g.surfaceHeight(r,m.x,m.z),m.G);assert.equal(g.surfaceHeight(r,m.x+9,m.z-7),m.G);
   assert.ok(m.G>=W0+1,'dry');assert.equal(g.monuments.near(r,m.x+5,m.z+5),m);
  }
  const all=g.monuments.within(r,-4000,-4000,4000,4000);
  for(const e of g.roadNetwork(r).edges)for(const p of e.points)for(const m of all)assert.ok(Math.hypot(p.x-m.x,p.z-m.z)>=m.pad+2,`realm ${r}: road over ${m.key}`);
 }
});

test('gates: passing any of a realm\'s gates unlocks the next realm (nearest gate per player)',async()=>{
 const M=W.shape.monuments,r=2,far=M.within(r,-6000,-6000,6000,6000).find(m=>m.kind==='gate'&&!m.main);
 const asked=[],trips=[];
 const gates=createRealmGates({gateOf:(rr,x,z)=>{asked.push([rr,x,z]);return M.nearestGate(rr,x,z);},travel:(_p,n)=>trips.push(n),give:()=>'ok'});
 const props=new Map(),p={id:'p',dimension:{id:'hakkai:realm_2',spawnParticle(){}},getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),getComponent:()=>undefined,addEffect(){}};
 const along=far.axis==='x'?(v)=>({x:far.x+v,y:far.G+1,z:far.z+.5}):(v)=>({x:far.x+.5,y:far.G+1,z:far.z+v});
 p.location=along(-3);gates.playerTick(p,0);p.location=along(3);
 assert.equal(gates.playerTick(p,4),'passed');await Promise.resolve();await Promise.resolve();
 assert.deepEqual(trips,[3]);assert.ok(asked.every(([rr])=>rr===r));
});

test('guide directions: compass words and arrows relative to the facing',()=>{
 assert.equal(compassDirection(10,0),'東');assert.equal(compassDirection(0,10),'南');assert.equal(compassDirection(-10,-10),'北西');
 // yaw 0 faces south (+Z): south is ahead, west on the right, east on the left.
 assert.deepEqual(relativeDirection(0,0,50),['↑','前']);
 assert.deepEqual(relativeDirection(0,-50,0),['→','右']);
 assert.deepEqual(relativeDirection(0,50,0),['←','左']);
 assert.deepEqual(relativeDirection(0,0,-50),['↓','後ろ']);
 // Facing north (180) and east (-90).
 assert.deepEqual(relativeDirection(180,50,0),['→','右']);
 assert.deepEqual(relativeDirection(-90,0,50),['→','右']);
 assert.deepEqual(relativeDirection(-90,50,50),['↗','右前']);
 assert.equal(readGuideMode(2),2);assert.equal(readGuideMode('x'),0);assert.equal(readGuideMode(9),0);assert.equal(GUIDE_MODES.length,4);
 assert.match(guideText('gate',{name:'風の大門',x:100,z:0},{x:.5,z:.5},-90),/§6大門「風の大門」｜↑ 前・東 約100ブロック/);
 assert.match(guideText('gate',{name:'風の大門',x:3,z:2},{x:0,z:0},0),/すぐそば/);
 assert.match(guideText('relic',{name:'風の古環',x:0,z:-300},{x:.5,z:.5},0),/§d大遺構「風の古環」｜↓ 後ろ・北 約300/);
});

test('guide HUD: automatic until the gate is passed, modes, compass, relic target, one notice per realm entry',async()=>{
 const gate={name:'霧の大門',x:400,z:0},relics=[{key:'a',name:'霧籠りの古書院',x:-200,z:0},{key:'b',name:'霧籠りの古書院',x:900,z:0}];
 let passed=false,held,done=new Set(['a']);const notes=[],props=new Map();
 const guide=createRealmGuide({nearestGate:()=>gate,relicsNear:()=>relics,relicDone:(_p,c)=>done.has(c.key),gatePassed:()=>passed,held:()=>held,
  form:async()=>2,notice:(_p,m)=>notes.push(m)});
 const p={id:'p',isValid:true,dimension:{id:'hakkai:realm_1'},location:{x:.5,y:80,z:.5},getRotation:()=>({x:0,y:-90}),getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 assert.match(guide.hud(p,0),/霧の大門」｜↑ 前・東 約400/);
 passed=true;assert.match(guide.hud(p,5),/霧の大門/,'cached for a moment');assert.equal(guide.hud(p,20),'','passed: nothing in auto mode');
 held='minecraft:compass';assert.match(guide.hud(p,21),/霧の大門/,'a compass always shows the gate');held=undefined;
 await guide.menu(p);assert.equal(props.get(GUIDE_KEY),2);
 assert.match(guide.hud(p,40),/大遺構「霧籠りの古書院」｜↑ 前・東 約900/,'nearest unconquered relic');
 done.add('b');assert.match(guide.hud(p,60),/すべて踏破済み/);
 props.set(GUIDE_KEY,3);assert.equal(guide.hud(p,80),'');held='minecraft:recovery_compass';assert.match(guide.hud(p,81),/霧の大門/);
 assert.equal(guide.hud({...p,dimension:{id:'minecraft:overworld'}},100),'','no guide outside the realms');
 // Entry notice: once per realm entry, only while the gate is unpassed.
 passed=false;const q={...p,id:'q'};guide.playerTick(q);guide.playerTick(q);
 assert.equal(notes.filter(m=>m.includes('この界の大門は東へ約400')).length,1);
 q.dimension={id:'minecraft:overworld'};guide.playerTick(q);q.dimension={id:'hakkai:realm_1'};guide.playerTick(q);
 assert.equal(notes.filter(m=>m.includes('この界の大門は')).length,2,'again after coming back');
 passed=true;q.dimension={id:'hakkai:realm_2'};guide.playerTick(q);assert.equal(notes.filter(m=>m.includes('この界の大門は')).length,2,'no notice once passed');
});

test('roads: no road passes right beside another junction, no long side-by-side pairs, still connected',()=>{
 for(const seed of ['731','99999','seed']){
  const {shape}=seedFunctions(seed,places);
  for(const r of [0,1,2,3,4,5,7]){
   const net=shape.roads.net(r);
   const parent=net.nodes.map((_,i)=>i),find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
   for(const e of net.edges)parent[find(net.nodes.indexOf(e.a))]=find(net.nodes.indexOf(e.b));
   assert.equal(new Set(net.nodes.map((_,i)=>find(i))).size,1,`${seed} realm ${r} connected`);
   for(const e of net.edges)for(const p of e.points.slice(1,-1))for(const n of net.nodes)if(n!==e.a&&n!==e.b)assert.ok(Math.hypot(p.x-n.x,p.z-n.z)>=NODE_CLEAR-1.5,`${seed} realm ${r}: edge ${e.id} beside a junction`);
  }
 }
});

test('roads stay step-free where roads meet steeply or run close (former trouble spots)',()=>{
 for(const [seed,r] of [['99999',3],['seed',2],['31415',1]]){
  const g=generatorFor(seed),net=g.roadNetwork(r),Wl=g.waterLevel(r);
  const H=(x,z)=>{let h=g.surfaceHeight(r,x,z);if(Wl!==null&&h<Wl)h=g.roadDeck(r,x,z)??Wl+1;else if(Wl!==null&&h<Wl+1)h=Wl+1;return h;};
  for(const e of net.edges){let prev;for(let k=1;k<e.points.length;k++){const a=e.points[k-1],b=e.points[k],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*2);
   for(let i=0;i<n;i++){const x=Math.floor(a.x+(b.x-a.x)*i/n),z=Math.floor(a.z+(b.z-a.z)*i/n);if(prev&&prev.x===x&&prev.z===z)continue;const h=H(x,z);
    if(prev){let d=Math.abs(h-prev.h);if(d>1&&prev.x!==x&&prev.z!==z){const c1=H(prev.x,z),c2=H(x,prev.z);d=Math.min(Math.max(Math.abs(prev.h-c1),Math.abs(c1-h)),Math.max(Math.abs(prev.h-c2),Math.abs(c2-h)));}
     assert.ok(d<=1,`${seed} realm ${r} edge ${e.id} at ${x},${z}: ${prev.h}->${h}`);}
    prev={x,z,h};}}}
 }
 void ROAD_REACH;
});

test('far from the centre: finite heights in range, gates and relics keep coming',()=>{
 const g=generatorFor('731');
 for(const base of [20000,-150000,1000000,29000000]){
  for(let r=0;r<8;r++){
   let relics=0;
   for(let i=0;i<60;i++){
    const x=base+((i*7919)%2000)-1000,z=-base+((i*104729)%2000)-1000,h=g.surfaceHeight(r,x,z);
    assert.ok(Number.isInteger(h),`realm ${r} at ${x},${z}`);
    if(r===6)assert.ok(h===-1||(h>=40&&h<=152));else assert.ok(h>=40&&h<=152,`realm ${r} at ${x},${z}: ${h}`);
   }
   for(let k=0;k<4;k++)relics+=g.monuments.relicsNear(r,base+k*4000,-base).length;
   assert.ok(relics>=4,`realm ${r} relics far out`);
   const ng=g.monuments.nearestGate(r,base,-base);assert.ok(Math.hypot(ng.x-base,ng.z+base)<=GATE_FAR);
  }
 }
});
