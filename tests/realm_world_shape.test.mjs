// Realm water systems, walkable realm borders, roads/bridges, sky causeways
// and the survival reachability audit (八界の水系・界境・道).
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {WATER_LEVEL,BORDER_X,BORDER_BAND,createHydrology,protectList,waterPass,shoreSurface} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_hydrology.js';
import {borderBlend,crossing,eastOf,westOf,createRealmBorders,borderTheme,ARRIVAL_INSET,HOVER_TICKS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_borders.js';
import {roadNetwork,gradeProfile,GRADE,ROAD_REALMS,createRoads} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_roads.js';
import {recordPoints} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_world_shape.js';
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
 // Borders are dry within the band.
 for(const r of [0,3,7])for(let z=-900;z<=900;z+=60)assert.equal(hydro.mask(r,BORDER_X-200,z),0);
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
 assert.equal(shoreSurface(3,0,0,WATER_LEVEL[3],.5).top,'minecraft:snow_block');
 assert.equal(shoreSurface(0,0,1800,WATER_LEVEL[0]+1,.5).top,'minecraft:mud');
});

test('realm borders: ring order, crossing points and matching ground on both sides',()=>{
 assert.equal(eastOf(7),0);assert.equal(westOf(0),7);
 assert.equal(borderBlend(0,0),undefined);
 assert.equal(borderBlend(0,BORDER_X).w,.5);assert.equal(borderBlend(0,BORDER_X).other,1);
 assert.deepEqual(crossing(0,BORDER_X+1),{realm:1,x:-BORDER_X+ARRIVAL_INSET,east:true});
 assert.deepEqual(crossing(0,-BORDER_X-1),{realm:7,x:BORDER_X-ARRIVAL_INSET,east:false});
 assert.equal(crossing(3,100),undefined);
 const g=generatorFor('731');
 for(const r of [0,1,2,3,4,7]){
  const o=eastOf(r);
  let worst=0;for(let z=-600;z<=600;z+=40){const a=g.surfaceHeight(r,BORDER_X,z),b=g.surfaceHeight(o,-BORDER_X,z);if(a>0&&b>0)worst=Math.max(worst,Math.abs(a-b));}
  assert.ok(worst<=2,`realm ${r}→${o} seam ${worst}`);
 }
 // Inland the realms keep their own character; fog changes in the outer band.
 assert.deepEqual(borderTheme(2,0),{fog:2,particle:2});
 assert.equal(borderTheme(2,BORDER_X-BORDER_BAND*.6).fog,2);assert.equal(borderTheme(2,BORDER_X-BORDER_BAND*.4).fog,3);
 assert.equal(borderTheme(2,-BORDER_X+10).fog,1);assert.equal(borderTheme(2,BORDER_X-BORDER_BAND*.6,.99).particle,2);assert.equal(borderTheme(2,BORDER_X-10,.1).particle,3);
 assert.ok(BORDER_BAND<BORDER_X/4);
});

test('createRealmBorders: walk across, hover until ground exists, refuse riders, return on timeout',()=>{
 const dims=new Map(),notices=[];
 const dimOf=id=>{if(!dims.has(id))dims.set(id,{id,spawnParticle(){}});return dims.get(id);};
 const world={getDimension:id=>dimOf(id)};let ready=false;
 const b=createRealmBorders({world,ns:'hakkai:',heightAt:()=>90,ready:()=>ready,canGenerate:()=>true,notice:(_p,m)=>notices.push(m),report:(...a)=>{throw a[1];}});
 const mk=(x,riding=false)=>{const p={id:'p'+Math.random(),dimension:dimOf('hakkai:realm_0'),location:{x,y:95,z:40},effects:[],
  teleport(at,o){p.location={...at};if(o?.dimension)p.dimension=o.dimension;},addEffect(e){p.effects.push(e);},
  getComponent:k=>k==='minecraft:riding'&&riding?{entityRidingOn:{}}:undefined};return p;};
 const p=mk(BORDER_X+.5);b.playerTick(p,100);
 assert.equal(p.dimension.id,'hakkai:realm_1');assert.ok(p.location.x<-BORDER_X+20);assert.equal(p.location.y,93);
 assert.ok(b.hovering(p.id));assert.ok(p.effects.includes('slow_falling'));
 p.location.y=60;b.playerTick(p,104);assert.equal(p.location.y,93,'held up while the ground is generated');
 ready=true;b.playerTick(p,108);assert.equal(b.hovering(p.id),false);
 const q=mk(BORDER_X+.5,true);b.playerTick(q,100);assert.equal(q.dimension.id,'hakkai:realm_0');assert.ok(q.location.x<BORDER_X);
 ready=false;const s=mk(-BORDER_X-.5);b.playerTick(s,200);assert.equal(s.dimension.id,'hakkai:realm_7');
 b.playerTick(s,200+HOVER_TICKS+1);assert.equal(s.dimension.id,'hakkai:realm_0','returned when the far side never generated');
 const t=mk(BORDER_X+.5);b.playerTick(t,300);b.clear(t.id);assert.equal(b.hovering(t.id),false);
 assert.ok(notices.some(m=>m.includes('乗り物')));
});

test('grade profile: limited slope, ends and crossings pinned',()=>{
 const hs=[80,80,95,60,60,100,100,70];
 const q=gradeProfile(hs,3,GRADE,[{i:4,h:62}]);
 assert.equal(q[0],80);assert.equal(q[7],70);assert.ok(Math.abs(q[4]-62)<1e-9);
 for(let i=1;i<q.length;i++)assert.ok(Math.abs(q[i]-q[i-1])<=3*GRADE+4,`segment ${i}`);
 const flat=gradeProfile([70,70,70,70],3);assert.deepEqual(flat,[70,70,70,70]);
});

test('road networks: connected, loops, reach both border gates, none in the sky realm',()=>{
 const {hash}=seedFunctions('731');
 assert.deepEqual(roadNetwork(6,[{x:0,z:0},{x:100,z:0}],hash),{nodes:[],edges:[]});
 for(const r of ROAD_REALMS){
  const stops=places.filter(p=>p.dim===r&&p.id!==0);
  const net=roadNetwork(r,stops,hash);
  assert.ok(net.edges.some(e=>e.kind==='ring'));assert.equal(net.edges.filter(e=>e.kind==='trunk').length,2);
  assert.ok(net.nodes.some(n=>n.gate&&n.x===BORDER_X));assert.ok(net.nodes.some(n=>n.gate&&n.x===-BORDER_X));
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
 for(const r of out.roads){assert.ok(r.worst<=1,`realm ${r.r}`);assert.ok(r.length>10000);}
 assert.ok(out.sky.reached>300000);assert.equal(out.sky.unreached,0);
});

// Minimal block world for real terrain jobs (one loaded chunk).
import {setupSeededWorlds} from '../Hakkai_v7.1.0/BehaviorPack/scripts/seeded_worlds.js';
import {LAYER_LIGHT,LAYER_REALMS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_layers.js';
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
 const items=[...job.inv.values()][0];assert.ok(items.get(0).typeId.startsWith('hakkai:shard_'));assert.equal(items.get(1).typeId,'minecraft:experience_bottle');
 const ground=job.g.surfaceHeight(0,il.x,il.z);assert.equal(job.at(il.x,ground+3,il.z),'minecraft:air','open air under the islet');
 job=chunkJob(0,Math.floor(il.vine.x/16),Math.floor(il.vine.z/16));
 const vg=job.g.surfaceHeight(0,il.vine.x,il.vine.z);
 for(let y=vg+1;y<=il.top;y++)assert.equal(job.at(il.vine.x,y,il.vine.z),'minecraft:twisting_vines',`vine at ${y}`);
 job=chunkJob(0,Math.floor(pit.x/16),Math.floor(pit.z/16));
 assert.equal(job.g.surfaceHeight(0,pit.x,pit.z),pit.floor);
 assert.equal(job.at(pit.x,pit.floor,pit.z),LAYER_LIGHT[0]);
 for(let y=pit.floor+1;y<=pit.top;y++)assert.equal(job.at(pit.x,y,pit.z),'minecraft:air','open shaft');
});

import {LANDMARKS,MAZE_N,MAZE_STEP,MAZE_HALF} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_landmarks.js';
import {createLandmarkDiscovery,LANDMARK_KEY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_landmark_discovery.js';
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
 const loot=[...job.inv.values()][0];assert.ok([...loot.values()].some(i=>i.typeId==='minecraft:diamond'));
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
