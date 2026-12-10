// The endless realms: the compass that points to the nearest relic site
// (realm_compass.js), step-free roads where roads meet or run close, and sane
// terrain far from the realm centre. v7.2.12: the great gates are gone (only
// their old places are still planned, so that relic sites stay put).
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {GATE_PAD,RELIC_PAD,GATES_BUILT} from '../addons/hakkai/BehaviorPack/scripts/realm_monuments.js';
import {ROAD_REACH,NODE_CLEAR} from '../addons/hakkai/BehaviorPack/scripts/realm_roads.js';
import {createRealmCompass,readOrigin,COMPASS_KEY} from '../addons/hakkai/BehaviorPack/scripts/realm_compass.js';
import {generatorFor} from '../tools/audit_realm_reachability.mjs';

const W=seedFunctions('731',places);

test('old gate places: still planned the same way (relics keep clear of them), but nothing stands there',()=>{
 assert.equal(GATES_BUILT,false);
 const M=W.shape.monuments,again=seedFunctions('731',places).shape.monuments;
 const g=generatorFor('731');
 for(let r=0;r<8;r++){
  const planned=[];
  for(let gx=-4;gx<=4;gx++)for(let gz=-4;gz<=4;gz++){const c=M.gateCell(r,gx,gz);if(!c)continue;planned.push(c);
   const o=again.gateCell(r,gx,gz);assert.deepEqual([o.x,o.z,o.G,o.axis],[c.x,c.z,c.G,c.axis],'deterministic');}
  assert.ok(planned.length>=40,`realm ${r}: ${planned.length} planned places`);
  for(const c of M.within(r,-5000,-5000,5000,5000).filter(m=>m.kind==='relic'))for(const q of planned)
   if(Math.abs(q.gx)<=3&&Math.abs(q.gz)<=3)assert.ok(Math.hypot(c.x-q.x,c.z-q.z)>=RELIC_PAD+GATE_PAD+260,`realm ${r}: relic near an old gate place`);
  assert.ok(!M.within(r,-6000,-6000,6000,6000).some(m=>m.kind==='gate'),'no gate in the world');
  for(const q of planned.slice(0,6)){assert.notEqual(g.monuments.near(r,q.x+5,q.z+5)?.kind,'gate');}
 }
});

test('compass: world spawn moves to the nearest relic site while someone is in a realm, then comes back',()=>{
 const props=new Map();let spawn={x:5,y:70,z:-3};
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),
  getDefaultSpawnLocation:()=>({...spawn}),setDefaultSpawnLocation:v=>{spawn={...v};}};
 const relic=r=>({x:1000+r,z:-200,G:80});
 const a={id:'a',isValid:true,dimension:{id:'minecraft:overworld'},location:{x:0,y:70,z:0}};
 const b={id:'b',isValid:true,dimension:{id:'minecraft:overworld'},location:{x:0,y:70,z:0}};
 const c=createRealmCompass({world,targetFor:(r)=>relic(r)});
 assert.equal(c.tick([a,b]),undefined);assert.deepEqual(spawn,{x:5,y:70,z:-3});assert.equal(c.shifted(),undefined);
 a.dimension.id='hakkai:realm_2';
 assert.deepEqual(c.tick([a,b]),{x:1002,y:81,z:-200});assert.deepEqual(spawn,{x:1002,y:81,z:-200});
 assert.deepEqual(readOrigin(props.get(COMPASS_KEY)),{x:5,y:70,z:-3});assert.deepEqual(c.origin(),{x:5,y:70,z:-3});
 // The player who entered a realm last leads; the original spawn is never overwritten.
 b.dimension.id='hakkai:realm_5';c.tick([a,b]);assert.equal(spawn.x,1005);assert.deepEqual(c.origin(),{x:5,y:70,z:-3});
 b.dimension.id='minecraft:overworld';c.tick([a,b]);assert.equal(spawn.x,1002);
 a.dimension.id='minecraft:overworld';c.tick([a,b]);
 assert.deepEqual(spawn,{x:5,y:70,z:-3});assert.equal(props.has(COMPASS_KEY),false);assert.equal(c.shifted(),undefined);
 // After a crash with the spawn still moved, the saved spawn is restored.
 props.set(COMPASS_KEY,JSON.stringify({x:1,y:2,z:3}));spawn={x:9,y:9,z:9};
 createRealmCompass({world,targetFor:relic}).tick([a]);assert.deepEqual(spawn,{x:1,y:2,z:3});
});

test('no text guidance to the gates: the guide HUD module is gone and the HUD has no direction line',async()=>{
 const fs=await import('node:fs');
 assert.equal(fs.existsSync(new URL('../addons/hakkai/BehaviorPack/scripts/realm_guide.js',import.meta.url)),false);
 const main=fs.readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/main.js',import.meta.url),'utf8');
 assert.doesNotMatch(main,/realmGuide\b|探索の導き/);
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

test('far from the centre: finite heights in range, relics keep coming',()=>{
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
  }
 }
});
