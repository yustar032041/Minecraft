// Realm water systems, great gates and relic sites, roads/bridges, sky
// causeways and the survival reachability audit (八界の水系・大門・大遺構・道).
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WATER_LEVEL,createHydrology,protectList,waterPass,shoreSurface} from '../addons/hakkai/BehaviorPack/scripts/realm_hydrology.js';
import {roadNetwork,gradeProfile,GRADE,ROAD_REALMS,createRoads,detour} from '../addons/hakkai/BehaviorPack/scripts/realm_roads.js';
import {GATE_MIN,GATE_MAX,GATE_HALF,RELIC_KINDS,SEAL_UNLIT,ROAD_CLEAR,gateCrossed,gateNext,REALM_NAMES} from '../addons/hakkai/BehaviorPack/scripts/realm_monuments.js';
import {createRealmGates,readGates,realmOpen,passedCount,GATE_KEY,GATE_REWARD,ROUND_REWARD} from '../addons/hakkai/BehaviorPack/scripts/realm_gates.js';
import {createRealmRelics,relicWave,relicWaveHealth,RELIC_WORLD_KEY,RELIC_PERSONAL_KEY,RELIC_MILESTONES,readRelicPersonal,realmsCleared} from '../addons/hakkai/BehaviorPack/scripts/realm_relics.js';
import {rollLoot,barrelSlots,lootIds,LOOT_GRADES,REALM_ATTRS} from '../addons/hakkai/BehaviorPack/scripts/realm_loot.js';
import {FRONTIER_CHALLENGES} from '../addons/hakkai/BehaviorPack/scripts/surface_frontier_plan.js';
import {readdirSync,readFileSync} from 'node:fs';
import {recordPoints} from '../addons/hakkai/BehaviorPack/scripts/realm_world_shape.js';
import {auditSeed,generatorFor} from '../tools/audit_realm_reachability.mjs';

test('water levels: one per realm, none in the sky realm; protected points stay dry',()=>{
 assert.equal(WATER_LEVEL.length,8);assert.equal(WATER_LEVEL[6],null);
 for(const [r,W] of WATER_LEVEL.entries())if(r!==6)assert.ok(W>=50&&W<=80,`realm ${r}`);
 const {noise}=seedFunctions('731'),protect=protectList(places,recordPoints(places).map(p=>({r:p.r,x:p.x,z:p.z,inner:26,fade:60})));
 const hydro=createHydrology({noise,protect});
 for(const p of places.filter(s=>s.dim<6||s.dim===7)){
  assert.equal(hydro.mask(p.dim,p.x,p.z),0,p.name);
  // Low ground at a site is lifted clear of the water, never flooded.
  assert.ok(hydro.shape(p.dim,p.x,p.z,40)>=WATER_LEVEL[p.dim]+1,p.name);
 }
 for(const r of [0,1,2,3,4,5,7])for(let x=-3000;x<=3000;x+=97)for(let z=-1500;z<=2500;z+=131)assert.ok(hydro.shape(r,x,z,120)>=46);
});

test('rivers and lakes form connected water bodies, not isolated puddles',()=>{
 const {height}=seedFunctions('731',places);
 for(const r of [0,1,4]){
  const W=WATER_LEVEL[r],X0=600,Z0=-200,N=520,wet=new Uint8Array(N*N);
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const h=height(r,X0+i,Z0+j);wet[i*N+j]=h>=0&&h<W?1:0;}
  const seen=new Uint8Array(N*N),sizes=[];
  for(let s=0;s<N*N;s++){if(!wet[s]||seen[s])continue;let n=0;const q=[s];seen[s]=1;while(q.length){const c=q.pop();n++;const i=Math.floor(c/N),j=c%N;for(const [a,b] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]){if(a<0||b<0||a>=N||b>=N)continue;const k=a*N+b;if(wet[k]&&!seen[k]){seen[k]=1;q.push(k);}}}sizes.push(n);}
  const total=sizes.reduce((a,b)=>a+b,0),tiny=sizes.filter(n=>n<12).reduce((a,b)=>a+b,0);
  assert.ok(total>2000,`realm ${r} has water (${total})`);
  assert.ok(Math.max(...sizes)>800,`realm ${r} has a long river or lake`);
  assert.ok(tiny/total<.05,`realm ${r} puddles ${tiny}/${total}`);
 }
});

test('waterPass dams unsafe columns and opens neighbours later; shore materials',()=>{
 const solid=new Set(['0,0','2,0','1,1','1,-1']);
 const kind=(x,y,z)=>solid.has(`${x},${z}`)?'solid':'other';
 const res=waterPass({own:[{x:1,z:0,bed:60},{x:5,z:5,bed:60}],level:62,kind});
 assert.deepEqual(res.water.map(c=>c.x),[1]);assert.deepEqual(res.dam.map(c=>c.x),[5]);
 assert.equal(shoreSurface(0,0,0,90,.5),undefined);
 assert.equal(shoreSurface(3,0,0,WATER_LEVEL[3],.5).top,'minecraft:snow');
 assert.equal(shoreSurface(0,0,1800,WATER_LEVEL[0]+1,.5).top,'minecraft:mud');
});

test('main great gates: one per realm 640-1360 blocks out, crossed only through the opening',()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 const M=shape.monuments,seen=new Set();
 for(let r=0;r<8;r++){
  const g=M.gate(r),d=Math.hypot(g.x,g.z);
  assert.ok(d>=GATE_MIN&&d<=GATE_MAX,`realm ${r} gate at ${Math.round(d)}`);assert.equal(g.next,gateNext(r));assert.equal(M.gate(r),g,'cached');
  seen.add(`${g.x},${g.z}`);
  // Levelled pad, the beacon on its iron base at the top, the opening clear.
  assert.equal(height(r,g.x,g.z),g.G);
  const top=M.column(r,g.x,g.z).parts;assert.ok(top.some(p=>p[2]==='minecraft:beacon'&&p[0]===g.G+35));
  for(let u=-GATE_HALF+1;u<=GATE_HALF-1;u++){const x=g.axis==='x'?g.x:g.x+u,z=g.axis==='x'?g.z+u:g.z;const parts=M.column(r,x,z).parts;assert.ok(!parts.some(p=>p[0]<=g.G+6&&p[1]>=g.G+1),`opening clear at u=${u}`);}
  // Walking through the opening counts, walking past the pillars does not.
  const at=(u,v)=>g.axis==='x'?{x:g.x+v+.5,y:g.G+1,z:g.z+u+.5}:{x:g.x+u+.5,y:g.G+1,z:g.z+v+.5};
  assert.ok(gateCrossed(g,at(0,-2),at(0,2)));assert.ok(gateCrossed(g,at(3,2),at(3,-2)));
  assert.ok(!gateCrossed(g,at(12,-2),at(12,2)),'outside the opening');assert.ok(!gateCrossed(g,at(0,-3),at(0,-1)),'not through');
 }
 assert.equal(seen.size,8);assert.equal(gateNext(7),-1);assert.equal(REALM_NAMES.length,8);
 // Another seed puts the gates elsewhere.
 const other=seedFunctions('hakkai',places);other.height(0,0,0);
 assert.ok([0,1,2,3,4,5,6,7].some(r=>other.shape.monuments.gate(r).x!==M.gate(r).x));
});

test('relic sites: per cell, levelled, four seals and a sealed sanctum, interactive points',()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 const M=shape.monuments;let n=0;
 for(let r=0;r<8;r++){
  const list=M.within(r,-2400,-2400,2400,2400).filter(m=>m.kind==='relic');n+=list.length;
  for(const c of list){
   assert.equal(c.name,RELIC_KINDS[r].name);assert.equal(height(r,c.x,c.z),c.G);assert.equal(c.seals.length,4);assert.equal(c.lamps.length,4);
   assert.ok(Math.hypot(c.x,c.z)>=420);assert.ok(Math.hypot(c.x-M.gate(r).x,c.z-M.gate(r).z)>300);
   assert.deepEqual(M.relicPoint(r,c.altar),{relic:c,role:'altar'});
   c.seals.forEach((s,i)=>{assert.equal(M.relicPoint(r,s).index,i);assert.ok(M.column(r,s.x,s.z).parts.some(p=>p[2]==='minecraft:lodestone'&&p[0]===s.y));});
   assert.equal(M.relicPoint(r,{x:c.x+3,y:c.G+1,z:c.z+3}),undefined);
   c.lamps.forEach(l=>assert.ok(M.column(r,l.x,l.z).parts.some(p=>p[2]===SEAL_UNLIT&&p[0]===l.y)));
   c.door.forEach(d=>assert.ok(M.column(r,d.x,d.z).parts.some(p=>p[2]===c.style.door&&p[0]<=d.y&&p[1]>=d.y),'sealed door'));
   assert.equal(c.barrels.length,2);for(const b of c.barrels)assert.deepEqual(M.column(r,b.x,b.z).barrels,[{y:b.y,grade:'relic'}]);
   assert.ok(M.relicsNear(r,c.x,c.z).includes(c));
  }
  // The centre cell nearly always holds a relic close to the start.
  assert.ok(list.some(c=>Math.hypot(c.x,c.z)<1700),`realm ${r} relic near the start`);
 }
 assert.ok(n>=24,`${n} relics`);
});

test('roads detour around monuments and end in front of them',()=>{
 const pts=[];for(let x=0;x<=200;x+=6)pts.push({x,z:0});
 const out=detour(pts,[{x:100,z:2,R:30}]);
 for(const p of out)assert.ok(Math.hypot(p.x-100,p.z-2)>=29.9);
 for(let k=1;k<out.length;k++)assert.ok(Math.hypot(out[k].x-out[k-1].x,out[k].z-out[k-1].z)<=6.01);assert.deepEqual(detour(pts,[{x:100,z:80,R:30}]),pts,"untouched");
 assert.ok(out.every(p=>p.z<=0),'one side (away from the centre)');
 assert.deepEqual(detour(pts,[{x:0,z:0,R:10}]),pts,'an end inside: ignored');
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 for(const r of ROAD_REALMS){
  const net=shape.roads.net(r),obs=shape.monuments.obstacles(r),g=shape.monuments.gate(r);
  for(const e of net.edges)for(const p of e.points)for(const o of obs)assert.ok(Math.hypot(p.x-o.x,p.z-o.z)>=o.R-.6,`realm ${r} road clear of ${o.x},${o.z}`);
  const entry=shape.monuments.gateEntry(g);assert.ok(net.nodes.some(n=>n.gate&&n.x===entry.x&&n.z===entry.z));
  assert.ok(net.edges.some(e=>e.a.gate||e.b.gate),'the gate is on the network');assert.ok(net.edges.filter(e=>e.kind==='trunk').length<=1);
  assert.ok(Math.hypot(entry.x-g.x,entry.z-g.z)===g.pad+ROAD_CLEAR+4);
 }
});

test('realm loot: grades, realm attributes, valid item ids, barrel slots',()=>{
 let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const items=new Set();for(const f of readdirSync(new URL('../addons/hakkai/BehaviorPack/items/',import.meta.url),{recursive:true}))if(String(f).endsWith('.json')){const j=JSON.parse(readFileSync(new URL(`../addons/hakkai/BehaviorPack/items/${f}`,import.meta.url),'utf8'));const id=j['minecraft:item']?.description?.identifier;if(id)items.add(id);}
 for(const id of lootIds())if(id.startsWith('hakkai:'))assert.ok(items.has(id),id);
 for(let r=0;r<8;r++)for(const grade of Object.keys(LOOT_GRADES)){
  const l=rollLoot(r,grade,rand);assert.ok(l.length>=3);
  for(const [id,n] of l){assert.ok(Number.isInteger(n)&&n>=1&&n<=64,`${id} ${n}`);const a=/^hakkai:(?:shard|crystal|drop_element)_(\d+)$/.exec(id);if(a)assert.ok(REALM_ATTRS[r].includes(Number(a[1])),`realm ${r} ${id}`);}
  const slots=barrelSlots(l,rand);assert.equal(new Set(slots.map(s=>s[0])).size,slots.length);assert.ok(slots.every(s=>s[0]>=0&&s[0]<27));
 }
 // Richer grades give more on average.
 const avg=g=>{let t=0;for(let i=0;i<200;i++)t+=rollLoot(3,g,rand).length;return t/200;};
 assert.ok(avg('guardian')>avg('cache'));
});

test('createRealmGates: discover, walk through, unlock the next realm once, refuse riders',async()=>{
 const g={kind:'gate',r:2,x:100,z:200,G:80,axis:'x',name:'砂王の大門',next:3,pad:17};
 const notes=[],gifts=[],trips=[];
 const gates=createRealmGates({gateOf:r=>r===2?g:undefined,travel:(p,next)=>trips.push(next),give:(p,products)=>{gifts.push(products);return 'ok';},notice:(_p,m)=>notes.push(m),report:(...a)=>{throw a[1];}});
 const mk=(riding=false)=>{const props=new Map(),p={id:'p'+Math.random(),dimension:{id:'hakkai:realm_2',spawnParticle(){}},location:{x:g.x-2.5,y:81,z:g.z+.5},getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),addEffect(){},getComponent:k=>k==='minecraft:riding'&&riding?{entityRidingOn:{}}:undefined};return p;};
 const p=mk();
 assert.equal(gates.playerTick(p,8),undefined);assert.match(notes[0],/大門「砂王の大門」を見つけた/);assert.doesNotMatch(notes[0],/X \d/);
 p.location={x:g.x+2.5,y:81,z:g.z+.5};assert.equal(gates.playerTick(p,12),'passed');await Promise.resolve();await Promise.resolve();
 assert.deepEqual(trips,[3]);assert.deepEqual(gifts,[GATE_REWARD]);
 const rec=readGates(p.getDynamicProperty(GATE_KEY));assert.ok(realmOpen(rec,3));assert.ok(!realmOpen(rec,4));assert.ok(realmOpen(rec,0));assert.equal(passedCount(rec),1);
 // Cooldown, then a second passage: no second gift.
 p.location={x:g.x-2.5,y:81,z:g.z+.5};assert.equal(gates.playerTick(p,20),undefined);
 p.location={x:g.x+2.5,y:81,z:g.z+.5};assert.equal(gates.playerTick(p,24),undefined,'cooldown');
 p.location={x:g.x-2.5,y:81,z:g.z+.5};gates.playerTick(p,200);p.location={x:g.x+2.5,y:81,z:g.z+.5};assert.equal(gates.playerTick(p,204),'passed');assert.equal(gifts.length,1);
 // Past the pillars: nothing.
 const q=mk();q.location={x:g.x-2.5,y:81,z:g.z+12.5};gates.playerTick(q,8);q.location={x:g.x+2.5,y:81,z:g.z+12.5};assert.equal(gates.playerTick(q,12),undefined);
 const rider=mk(true);gates.playerTick(rider,8);rider.location={x:g.x+2.5,y:81,z:g.z+.5};assert.equal(gates.playerTick(rider,12),undefined);assert.ok(notes.some(m=>m.includes('乗り物')));
 // The last gate: back to the hub with the round reward.
 const g7={...g,r:7,next:-1,name:'刻還りの大門'},gifts7=[],trips7=[];
 const last=createRealmGates({gateOf:r=>r===7?g7:undefined,travel:(_p,n)=>trips7.push(n),give:(_p,pr)=>{gifts7.push(pr);return 'ok';}});
 const s=mk();s.dimension.id='hakkai:realm_7';last.playerTick(s,8);s.location={x:g.x+2.5,y:81,z:g.z+.5};last.playerTick(s,12);await Promise.resolve();await Promise.resolve();
 assert.deepEqual(trips7,[-1]);assert.deepEqual(gifts7,[[...GATE_REWARD,...ROUND_REWARD]]);
});

test('relic waves: one or two more followers than the frontier, the guardian last',()=>{
 FRONTIER_CHALLENGES.forEach((c,i)=>{assert.equal(relicWave(i,false).normals,c.normals+1);assert.equal(relicWave(i,true).normals,c.normals+2);assert.ok(relicWave(i,true).elite&&!relicWave(i,false).elite);});
 for(let r=0;r<8;r++)for(let i=1;i<FRONTIER_CHALLENGES.length;i++)assert.ok(relicWaveHealth(r,i,true)>relicWaveHealth(r,i-1,true));
 assert.ok(relicWaveHealth(7,0,true)>relicWaveHealth(0,0,true));
 assert.equal(RELIC_MILESTONES.map(m=>m.n).join(),'1,3,5,8');
});

test('createRealmRelics: four seals open the sanctum, the guardian rewards, the world remembers',async()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 const c=shape.monuments.relicCell(1,0,0)??shape.monuments.within(1,-2400,-2400,2400,2400).find(m=>m.kind==='relic');
 const blocks=new Map(),k=p=>`${p.x},${p.y},${p.z}`;
 for(const l of c.lamps)blocks.set(k(l),SEAL_UNLIT);for(const d of c.door)blocks.set(k(d),c.style.door);
 const wprops=new Map(),world={getDynamicProperty:key=>wprops.get(key),setDynamicProperty:(key,v)=>wprops.set(key,v)};
 const spawned=[];let nextId=0;
 const d={id:'hakkai:realm_1',isChunkLoaded:()=>true,getPlayers:()=>[player],spawnEntity(type,at){const e={id:`e${nextId++}`,typeId:type,isValid:true,tags:[],addTag(t){this.tags.push(t);},hasTag(t){return this.tags.includes(t);},addEffect(){},getComponent:()=>undefined,remove(){this.isValid=false;}};spawned.push(e);return e;}};
 const pprops=new Map(),player={id:'P',isValid:true,dimension:d,location:{x:c.x,y:c.G+1,z:c.z+20},getDynamicProperty:key=>pprops.get(key),setDynamicProperty:(key,v)=>pprops.set(key,v),getComponent:()=>({currentValue:20}),getGameMode:()=>'survival',addEffect(){},applyKnockback(){}};
 const gifts=[],kingdom=[],picks=[1];
 const relics=createRealmRelics({world,ns:'hakkai:',plan:{relicPoint:(r,l)=>shape.monuments.relicPoint(r,l),relicsNear:(r,x,z)=>shape.monuments.relicsNear(r,x,z)},
  form:async()=>picks.length?picks.shift():undefined,report:(...a)=>{throw a[1];},rand:()=>.5,
  give:(p,products,updates)=>{gifts.push(products);for(const [key,v] of Object.entries(updates))p.setDynamicProperty('hakkai:'+key,v);return 'ok';},
  kingdomReward:(site,name)=>{kingdom.push(name);return true;},typeAt:(_d,p)=>blocks.get(k(p))??'minecraft:air',setType:(_d,p,t)=>{blocks.set(k(p),t);return true;}});
 assert.ok(relics.isPoint('hakkai:realm_1',c.seals[0]));assert.ok(!relics.isPoint('hakkai:realm_1',{x:c.x+3,y:c.G+1,z:c.z}));assert.ok(!relics.isPoint('minecraft:overworld',c.seals[0]));
 relics.playerTick(player,40);assert.deepEqual(readRelicPersonal(pprops.get('hakkai:'+RELIC_PERSONAL_KEY)).f,[c.key]);
 // Altar refuses while sealed.
 await relics.interact(player,c.altar);assert.equal(relics.battles().size,0);
 const fight=()=>{for(let t=0;t<400&&relics.battles().size;t++){relics.tick();for(const e of spawned)if(e.isValid&&!e.dead){e.dead=true;relics.onDeath(e);}}};
 for(let i=0;i<4;i++){
  picks.push(0);await relics.interact(player,c.seals[i]);assert.equal(relics.battles().size,1,`seal ${i} battle`);
  assert.ok(spawned.length===0||spawned.every(e=>!e.isValid||e.dead||e.hasTag('hakkai_relic_enemy')));
  fight();assert.equal(relics.battles().size,0);
  assert.equal(blocks.get(k(c.lamps[i])),c.style.light,`lamp ${i} lit`);
 }
 assert.ok(c.door.every(p=>blocks.get(k(p))==='minecraft:air'),'door open');
 const site=JSON.parse(wprops.get(RELIC_WORLD_KEY)).s[c.key];assert.equal(site.m,15);assert.equal(site.o,1);
 assert.equal(gifts.length,4);
 // A sealed seal cannot be fought again.
 await relics.interact(player,c.seals[0]);assert.equal(relics.battles().size,0);
 // The guardian.
 picks.push(2);const before=spawned.length;await relics.interact(player,c.altar);assert.equal(relics.battles().size,1);
 fight();assert.ok(spawned.slice(before).some(e=>e.typeId==='hakkai:foe_1_11'),'guardian spawned');
 const rec=readRelicPersonal(pprops.get('hakkai:'+RELIC_PERSONAL_KEY));assert.equal(rec.c[c.key],3);assert.equal(realmsCleared(rec),1);assert.equal(rec.m,1);
 assert.deepEqual(kingdom,[RELIC_KINDS[1].name]);
 const last=gifts[gifts.length-1];assert.ok(last.some(([id])=>id==='hakkai:chronicle_fragment'),'first milestone');assert.ok(last.some(([id])=>id===`hakkai:crystal_${REALM_ATTRS[1][0]}`),'first clear');
 // A second clear: no kingdom bonus or first-clear goods, the world counts it.
 picks.push(0);await relics.interact(player,c.altar);fight();
 assert.equal(kingdom.length,1);assert.equal(JSON.parse(wprops.get(RELIC_WORLD_KEY)).s[c.key].c,2);
 // Leftover enemies from an unloaded battle are removed on load.
 const stray={isValid:true,hasTag:t=>t==='hakkai_relic_enemy',remove(){this.isValid=false;}};relics.onLoad(stray);assert.equal(stray.isValid,false);
 assert.ok(relics.isEnemy(stray));
});

test('grade profile: limited slope, ends and crossings pinned',()=>{
 const hs=[80,80,95,60,60,100,100,70];
 const q=gradeProfile(hs,3,GRADE,[{i:4,h:62}]);
 assert.equal(q[0],80);assert.equal(q[7],70);assert.ok(Math.abs(q[4]-62)<1e-9);
 for(let i=1;i<q.length;i++)assert.ok(Math.abs(q[i]-q[i-1])<=3*GRADE+4,`segment ${i}`);
 const flat=gradeProfile([70,70,70,70],3);assert.deepEqual(flat,[70,70,70,70]);
});

test('road networks: connected, loops, a trunk to the great gate, none in the sky realm',()=>{
 const {hash}=seedFunctions('731');
 assert.deepEqual(roadNetwork(6,[{x:0,z:0},{x:100,z:0}],hash),{nodes:[],edges:[]});
 for(const r of ROAD_REALMS){
  const stops=places.filter(p=>p.dim===r&&p.id!==0);
  const net=roadNetwork(r,stops,hash);
  // Side-by-side duplicates are dropped, but loops remain (more roads than a tree).
  assert.ok(net.edges.length>=net.nodes.length,`realm ${r} has a loop`);assert.equal(net.edges.filter(e=>e.kind==='trunk').length,0,'no gate stop given');
  const withGate=roadNetwork(r,[...stops,{x:900,z:400,gate:true}],hash);
  assert.ok(withGate.edges.some(e=>e.a.gate||e.b.gate));assert.ok(withGate.edges.filter(e=>e.kind==='trunk').length<=1);
  for(const e of net.edges)for(let k=1;k<e.points.length;k++)assert.ok(Math.hypot(e.points[k].x-e.points[k-1].x,e.points[k].z-e.points[k-1].z)<12);
 }
 const roads=createRoads({stopsOf:()=>[{x:0,z:0},{x:400,z:0},{x:200,z:300}],hash});
 const c=roads.column(0,200,0)??roads.column(0,200,1);
 assert.ok(roads.net(0).edges.length>=3);
 let surface=0,posts=0;for(let x=-50;x<450;x++)for(let z=-200;z<400;z++){const col=roads.column(0,x,z);if(col?.surface)surface++;if(col?.post)posts++;}
 assert.ok(surface>1000);assert.ok(posts>=3&&posts<surface/50);void c;
});

test('survival audit: 72 records and all places on dry reachable ground; roads max one-block steps; sky causeways',()=>{
 const out=auditSeed('731');
 assert.deepEqual(out.problems,[]);
 assert.equal(out.points.filter(p=>p.index!==undefined).length,72);
 for(const r of out.roads){assert.ok(r.worst<=1,`realm ${r.r}`);assert.ok(r.length>5000);}
 assert.ok(out.sky.reached>300000);assert.equal(out.sky.unreached,0);
});

// Minimal block world for real terrain jobs (one loaded chunk).
import {setupSeededWorlds} from '../addons/hakkai/BehaviorPack/scripts/seeded_worlds.js';
import {LAYER_LIGHT,LAYER_REALMS} from '../addons/hakkai/BehaviorPack/scripts/realm_layers.js';
function chunkJob(realm,cx,cz){
 const blocks=new Map(),cols=new Map(),inv=new Map(),perms=[],k=(x,y,z)=>`${x},${y},${z}`;
 const d={id:`hakkai:realm_${realm}`,getEntities:()=>[],getPlayers:()=>[],spawnEntity(){},
  isChunkLoaded:p=>Math.floor(p.x/16)===cx&&Math.floor(p.z/16)===cz,
  getBlock(p){const key=k(p.x,p.y,p.z),type=blocks.get(key)??'minecraft:air';return {typeId:type,isAir:type==='minecraft:air',isSolid:type!=='minecraft:air'&&type!=='minecraft:water',isLiquid:type==='minecraft:water',isWaterlogged:false,isLiquidBlocking:()=>type!=='minecraft:air'&&type!=='minecraft:water',
   getComponent:n=>type==='minecraft:barrel'&&n==='minecraft:inventory'?{container:{setItem:(i,it)=>{if(!inv.has(key))inv.set(key,new Map());inv.get(key).set(i,it);}}}:undefined};},
  containsBlock(v){for(let x=v.from.x;x<=v.to.x;x++)for(let z=v.from.z;z<=v.to.z;z++){const ys=cols.get(`${x},${z}`);if(ys)for(const y of ys)if(y>=v.from.y&&y<=v.to.y&&blocks.get(k(x,y,z))!=='minecraft:air')return true;}return false;},
  setBlockType(p,type){assert.ok(Math.floor(p.x/16)===cx&&Math.floor(p.z/16)===cz,'inside the chunk');assert.ok(p.y<=152);blocks.set(k(p.x,p.y,p.z),type);const c=`${p.x},${p.z}`;if(!cols.has(c))cols.set(c,new Set());cols.get(c).add(p.y);},
  setBlockPermutation(p,perm){assert.equal(perm.states?.persistent_bit,true,'leaves never decay');perms.push(p);this.setBlockType(p,perm.type);},
  fillBlocks(v,type){for(let x=v.from.x;x<=v.to.x;x++)for(let y=v.from.y;y<=v.to.y;y++)for(let z=v.from.z;z<=v.to.z;z++)this.setBlockType({x,y,z},type);}};
 const props=new Map(),player={id:'p',dimension:d,location:{x:cx*16+8,y:210,z:cz*16+8},sendMessage(){}};
 const world={seed:'731',gameRules:{doMobSpawning:true},getAllPlayers:()=>[player],getDynamicProperty:key=>props.get(key.replace(/^hakkai:/,''))};let job;
 const g=setupSeededWorlds({ns:'hakkai:',world,system:{currentTick:20,runJob(j){job=j;}},num:(_e,key,or=0)=>props.get(key)??or,property:(_e,key,v)=>props.set(key,v),report:(...a)=>{throw a[1]??Error(a[0]);},places,biomes:{},families:{}});
 g.tick(player,20);assert.ok(job,'job queued');while(!job.next().done){}
 assert.equal(props.get(`seed_land_${realm}_${cx}_${cz}_v1`),1,'chunk finished');
 return {at:(x,y,z)=>blocks.get(k(x,y,z))??'minecraft:air',inv,g,perms};
}

test('three layers: sky islets with vine strands and supply barrels, spiral sinkholes with walkable ramps',()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 for(const r of LAYER_REALMS){
  const w=shape.layers.within(r,-2400,-1400,2400,2200);
  assert.ok(w.islets.length>=10&&w.pits.length>=10,`realm ${r}: ${w.islets.length} islets, ${w.pits.length} pits`);
  for(const c of w.islets){assert.ok(c.top<=148&&c.top-c.ground>=24);assert.equal(shape.roads.near(r,c.vine.x,c.vine.z).length,0);}
  for(const p of w.pits){
   // One turn of ramp: neighbouring ring columns differ by at most one block
   // except at the seam where the ramp starts (the pit wall).
   let bad=0;const W=WATER_LEVEL[r];assert.ok(W===null||p.floor>=W+2);
   for(let a=0;a<360;a+=2){const t=a*Math.PI/180,x=Math.floor(p.x+6.5*Math.cos(t)),z=Math.floor(p.z+6.5*Math.sin(t)),x2=Math.floor(p.x+6.5*Math.cos(t+.035)),z2=Math.floor(p.z+6.5*Math.sin(t+.035));
    const A=shape.layers.pit(r,x,z),B=shape.layers.pit(r,x2,z2);if(A&&B&&Math.abs(A.h-B.h)>1)bad++;}
   assert.ok(bad<=2,`pit ramp seam only (${bad})`);
  }
 }
 // A real terrain job writes an islet centre, the vine strand and a pit floor.
 const g=generatorFor('731'),gen=shape.layers.within(0,-2400,-1400,2400,2200);
 const il=gen.islets.find(c=>g.canGenerate(0,c.x,c.z)&&g.canGenerate(0,c.vine.x,c.vine.z)),pit=gen.pits.find(p=>g.canGenerate(0,p.x,p.z));
 assert.ok(il&&pit);
 let job=chunkJob(0,Math.floor(il.x/16),Math.floor(il.z/16));
 assert.equal(job.at(il.x,il.top+1,il.z),'minecraft:barrel');assert.equal(job.at(il.x,il.top+2,il.z),'minecraft:lantern');
 assert.notEqual(job.at(il.x,il.top,il.z),'minecraft:air');assert.equal(job.at(il.x,il.top+3,il.z),'minecraft:air');
 // Supply barrels: the realm's shards and a seeded roll (realm_loot.js 'cache').
 const items=[...[...job.inv.values()][0].values()];assert.ok(items.length>=3);assert.ok(items.some(i=>i.typeId.startsWith('hakkai:shard_')));
 const ground=job.g.surfaceHeight(0,il.x,il.z);assert.equal(job.at(il.x,ground+3,il.z),'minecraft:air','open air under the islet');
 job=chunkJob(0,Math.floor(il.vine.x/16),Math.floor(il.vine.z/16));
 const vg=job.g.surfaceHeight(0,il.vine.x,il.vine.z);
 for(let y=vg+1;y<=il.top;y++)assert.equal(job.at(il.vine.x,y,il.vine.z),'minecraft:twisting_vines',`vine at ${y}`);
 job=chunkJob(0,Math.floor(pit.x/16),Math.floor(pit.z/16));
 assert.equal(job.g.surfaceHeight(0,pit.x,pit.z),pit.floor);
 assert.equal(job.at(pit.x,pit.floor,pit.z),LAYER_LIGHT[0]);
 for(let y=pit.floor+1;y<=pit.top;y++)assert.equal(job.at(pit.x,y,pit.z),'minecraft:air','open shaft');
});

import {LANDMARKS,MAZE_N,MAZE_STEP,MAZE_HALF} from '../addons/hakkai/BehaviorPack/scripts/realm_landmarks.js';
import {createLandmarkDiscovery,LANDMARK_KEY} from '../addons/hakkai/BehaviorPack/scripts/realm_landmark_discovery.js';
test('large landmarks: one kind per ground realm, solvable maze, climbable tower and tree, real chunk writes',()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 const all={};
 for(const r of [0,1,2,3,4,5,7]){
  const list=shape.landmarks.within(r,-2800,-1600,2800,2400);all[r]=list;
  assert.ok(list.length>=3,`realm ${r}: ${list.length}`);
  for(const c of list){assert.equal(c.id,LANDMARKS[r].id);assert.ok(c.G<=LANDMARKS[r].maxG);
   for(let dx=-c.reach;dx<=c.reach;dx+=3)for(let dz=-c.reach;dz<=c.reach;dz+=3){const col=shape.landmarks.column(r,c.x+dx,c.z+dz);if(col)for(const [a,b] of col.parts){assert.ok(a<=b);assert.ok(b<=150,`under the build limit (${c.id})`);}}
  }
 }
 // Maze: from the south gate to the central court through open cells.
 for(const c of all[2]){
  const seen=new Set(),q=[[MAZE_HALF,1]];let ok=false;
  while(q.length){const [x,z]=q.shift(),k=`${x},${z}`;if(seen.has(k))continue;seen.add(k);if(Math.abs(x-MAZE_HALF)<=2&&Math.abs(z-MAZE_HALF)<=2){ok=true;break;}
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz;if(a>0&&b>0&&a<MAZE_N*MAZE_STEP&&b<MAZE_N*MAZE_STEP&&!c.wall(a,b))q.push([a,b]);}}
  assert.ok(ok,'maze solvable');assert.ok(c.wall(0,7)&&c.wall(MAZE_N*MAZE_STEP,9),'outer wall');
 }
 // Tower stair and tree shelves rise at most one block between neighbouring columns.
 for(const [r,d,top] of [[4,2.4,44],[1,5.4,36]])for(const c of all[r].slice(0,3)){
  let prev;const steps=[];
  for(let a=0;a<360*6;a+=4){const t=a*Math.PI/180,x=Math.floor(c.x+.5+d*Math.cos(t)),z=Math.floor(c.z+.5+d*Math.sin(t));const col=shape.landmarks.column(r,x,z);if(!col)continue;
   const ys=col.parts.filter(p=>p[0]===p[1]&&/blackstone$|mushroom_block/.test(p[2])).map(p=>p[0]);if(ys.length)steps.push(ys);}
  let hi=c.G;for(const ys of steps){const next=ys.filter(y=>y>hi&&y<=hi+2);if(next.length)hi=Math.max(...next);}
  assert.ok(hi>=c.G+top-6,`${LANDMARKS[r].id} climbable to ${hi-c.G}`);void prev;
 }
 // Real chunk jobs.
 const g=generatorFor('731');
 const maze=all[2].find(c=>g.canGenerate(2,c.x,c.z));let job=chunkJob(2,Math.floor(maze.x/16),Math.floor(maze.z/16));
 assert.equal(job.g.surfaceHeight(2,maze.x,maze.z),maze.G);assert.equal(job.at(maze.x,maze.G+1,maze.z),'minecraft:barrel');assert.equal(job.at(maze.x,maze.G,maze.z),'minecraft:smooth_sandstone');
 const loot=[...[...job.inv.values()][0].values()];assert.ok(loot.length>=5,'landmark roll');assert.ok(loot.some(i=>i.typeId.startsWith('hakkai:shard_')));
 const tree=all[1].find(c=>g.canGenerate(1,c.x,c.z));job=chunkJob(1,Math.floor(tree.x/16),Math.floor(tree.z/16));
 assert.equal(job.at(tree.x,tree.G+20,tree.z),'minecraft:dark_oak_log');assert.equal(job.at(tree.x,tree.G+40,tree.z),'minecraft:barrel');assert.ok(job.perms.length>50,'canopy leaves');
});
test('landmark discovery: once per player, counted across realms',()=>{
 const notes=[],props=new Map(),c={x:100,z:100,reach:20,name:'砂岩迷宮'};
 const d=createLandmarkDiscovery({near:(r)=>r===2?c:undefined,notice:(_p,m)=>notes.push(m)});
 const p={dimension:{id:'hakkai:realm_2'},location:{x:120,y:90,z:110},getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 assert.equal(d.playerTick(p),'2:100,100');assert.equal(d.playerTick(p),undefined);assert.equal(notes.length,1);assert.match(notes[0],/砂岩迷宮.*1件目・1\/7界/);
 p.location={x:400,y:90,z:400};assert.equal(d.playerTick(p),undefined);
 p.dimension={id:'hakkai:realm_1'};p.location={x:100,y:90,z:100};assert.equal(d.playerTick(p),undefined);
 assert.equal(d.count(p),1);assert.deepEqual(JSON.parse(props.get(LANDMARK_KEY)),['2:100,100']);
});
test('islet vine strands end right beside an islet column',()=>{
 const {height,shape}=seedFunctions('731',places);height(0,0,0);
 let n=0;
 for(const r of LAYER_REALMS)for(const c of shape.layers.within(r,-2400,-1400,2400,2200).islets){
  const v=shape.layers.islet(r,c.vine.x,c.vine.z);assert.ok(v?.vine);
  const beside=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>shape.layers.islet(r,c.vine.x+dx,c.vine.z+dz)).filter(i=>i&&!i.vine);
  assert.ok(beside.some(i=>i.top>=c.top-1),'step from the vine onto the islet');n++;
 }
 assert.ok(n>100);
});
test('great gate and relic site: real chunk writes (beacon, seals, sealed door, vault barrels)',()=>{
 const g=generatorFor('731');
 let gate,r;for(r=0;r<8;r++){gate=g.monuments.gate(r);if(r!==6&&g.canGenerate(r,gate.x,gate.z))break;}
 assert.ok(r<8,'a generatable gate');
 let job=chunkJob(r,Math.floor(gate.x/16),Math.floor(gate.z/16));
 assert.equal(job.at(gate.x,gate.G+35,gate.z),'minecraft:beacon');assert.equal(job.at(gate.x,gate.G+34,gate.z),'minecraft:iron_block');
 assert.equal(job.at(gate.x,gate.G,gate.z),gate.style.glow,'glowing threshold');
 for(let y=gate.G+1;y<=gate.G+6;y++)assert.equal(job.at(gate.x,y,gate.z),'minecraft:air','open passage');
 assert.equal(job.g.surfaceHeight(r,gate.x,gate.z),gate.G);
 // A relic whose sanctum chunk is generatable.
 let c;for(r=0;r<8&&!c;r++)c=g.monuments.within(r,-2400,-2400,2400,2400).find(m=>m.kind==='relic'&&r!==6&&g.canGenerate(r,m.x,m.z));
 r--;assert.ok(c);
 job=chunkJob(r,Math.floor(c.x/16),Math.floor(c.z/16));
 assert.equal(job.at(c.altar.x,c.altar.y,c.altar.z),'minecraft:lodestone');
 const inChunk=p=>Math.floor(p.x/16)===Math.floor(c.x/16)&&Math.floor(p.z/16)===Math.floor(c.z/16);
 for(const d of c.door.filter(inChunk))assert.equal(job.at(d.x,d.y,d.z),c.style.door);
 const barrels=c.barrels.filter(inChunk);
 for(const b of barrels){assert.equal(job.at(b.x,b.y,b.z),'minecraft:barrel');const items=job.inv.get(`${b.x},${b.y},${b.z}`);assert.ok(items&&items.size>=3,'vault filled');}
 assert.equal(job.at(c.altar.x,c.G+10,c.altar.z),c.style.roof,'sanctum roof');
});
