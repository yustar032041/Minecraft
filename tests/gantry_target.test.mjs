import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {gantryAutoTick,gantryState,setGantryMode,startGantryTarget,armGantry,disarmGantry} from '../addons/hakkai/BehaviorPack/scripts/factory_gantry.js';
const P=(x,y,z)=>({x,y,z}),key=p=>`${p.x},${p.y},${p.z}`;
const perm=(id,s={})=>({typeId:id,type:{id},getAllStates:()=>({...s}),getState:k=>s[k],withState:(k,v)=>perm(id,{...s,[k]:v})});
function fixture(name='gantry',offset=0){
 const cells=new Map(),entities=[];let calls=0,failAt=0;
 const d={id:'d',isChunkLoaded:p=>!d.unloaded?.has(key(p)),getEntities:()=>entities,getBlock:p=>{const k=key(p);return {...p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId},get permutation(){return cells.get(k)??perm('minecraft:air')},setPermutation(v){calls++;cells.set(k,v);d.onWrite?.(p,v);if(calls===failAt)throw Error('after write')},setType(v){calls++;cells.set(k,perm(v));d.onWrite?.(p,perm(v));if(calls===failAt)throw Error('after write')}}}};
 const put=(p,id,s={})=>cells.set(key(p),perm(id,s)),ctrl=P(0,64,0),cycles=new Map();put(ctrl,'hakkai:'+name,{'hakkai:offset':offset,'hakkai:motion':0});
 const b=()=>d.getBlock(ctrl),net=()=>({status:'running',rpm:16}),start=(target,n=net)=>startGantryTarget(b(),target,{kineticNetwork:n,cycleAt:cycles,tick:0}),tick=(t,n=net)=>gantryAutoTick(b(),{kineticNetwork:n,cycleAt:cycles,tick:t,report:()=>{}});
 return {d,put,b,ctrl,cycles,start,tick,net,entities,fail:n=>{calls=0;failAt=n},calls:()=>calls};
}
test('target runs arrive at requested positions in all six orientations and then remain stopped',()=>{
 const axes={gantry:[1,0,0],gantry_west:[-1,0,0],gantry_north:[0,0,-1],gantry_south:[0,0,1],gantry_up:[0,1,0],gantry_down:[0,-1,0]};
 for(const [id,v] of Object.entries(axes))for(const [from,to] of [[0,3],[6,2],[4,8],[8,0]]){
  const f=fixture(id,from),pos=n=>P(v[0]*n,64+v[1]*n,v[2]*n);f.put(pos(from+1),'hakkai:gantry_frame');assert.equal(f.start(to).ok,true);assert.equal(gantryState(f.b()).mode,to>from?1:2);f.tick(79);assert.equal(gantryState(f.b()).offset,from);
  const distance=Math.abs(to-from);for(let i=0;i<distance;i++)f.tick(80+i*40);
  assert.deepEqual(gantryState(f.b()),{offset:to,mode:0},`${id} ${from}=>${to}`);assert.equal(f.d.getBlock(pos(to+1)).typeId,'hakkai:gantry_frame');f.tick(3000);assert.equal(gantryState(f.b()).offset,to);
 }
});
test('reject invalid target or active controller and revalidate after power scan',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');for(const n of [-1,9,0,1.2,NaN,'2'])assert.equal(f.start(n).reason,'invalid');assert.equal(f.calls(),0);
 assert.equal(f.start(2,()=>({status:'no_source'})).reason,'power');assert.equal(f.calls(),0);
 const change=()=>{f.put(f.ctrl,'hakkai:gantry',{'hakkai:offset':0,'hakkai:motion':3});return {status:'running',rpm:16}};assert.equal(f.start(2,change).reason,'changed');assert.equal(gantryState(f.b()).mode,3);assert.equal(f.start(2).reason,'invalid');assert.equal(f.calls(),0);
});
test('stops before destination on obstacle, entity, no power, unloaded position or lost arming',()=>{
 for(const reason of ['obstacle','entity','power','unloaded','restart']){
  const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');assert.ok(f.start(4).ok);f.tick(80);assert.equal(gantryState(f.b()).offset,1);
  if(reason==='obstacle')f.put(P(3,64,0),'minecraft:water');if(reason==='entity')f.entities.push({typeId:'minecraft:player',location:P(2,64,0)});if(reason==='unloaded')f.d.unloaded=new Set([key(P(3,64,0))]);if(reason==='restart')f.cycles.clear();
  f.tick(120,reason==='power'?()=>({status:'no_source'}):f.net);assert.deepEqual(gantryState(f.b()),{offset:1,mode:0},reason);f.tick(1000);assert.equal(gantryState(f.b()).offset,1,reason);
 }
});
test('stop and ordinary continuous arming cancel an earlier target instead of reusing it',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(2);f.tick(80);disarmGantry(f.b(),f.cycles);setGantryMode(f.b(),0);setGantryMode(f.b(),1);f.tick(200);assert.equal(gantryState(f.b()).offset,1,'stopped schedule cannot revive through a later state change');
 armGantry(f.b(),f.cycles,200);f.tick(280);f.tick(320);assert.equal(gantryState(f.b()).offset,3,'ordinary continuous run does not inherit the target');
});
test('different or externally changed controllers are not overwritten and cannot inherit schedule',()=>{
 for(const which of ['mode','offset','id']){
  const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(4);f.put(f.ctrl,which==='id'?'hakkai:gantry_west':'hakkai:gantry',{'hakkai:offset':which==='offset'?2:0,'hakkai:motion':which==='mode'?2:1});f.tick(80);assert.equal(gantryState(f.b()).offset,which==='offset'?2:0);assert.equal(gantryState(f.b()).mode,which==='mode'?2:1);f.tick(200);assert.equal(gantryState(f.b()).offset,which==='offset'?2:0);
 }
});
test('a setter that throws after starting or stopping is disarmed and never continues',()=>{
 const start=fixture();start.put(P(1,64,0),'hakkai:gantry_frame');start.fail(1);assert.equal(start.start(2).reason,'failed');assert.equal(gantryState(start.b()).mode,1);start.tick(500);assert.equal(gantryState(start.b()).offset,0);
 const finish=fixture();finish.put(P(1,64,0),'hakkai:gantry_frame');finish.start(1);finish.fail(4);finish.tick(80);assert.deepEqual(gantryState(finish.b()),{offset:1,mode:0});finish.tick(500);assert.equal(gantryState(finish.b()).offset,1);
});
test('eviction of arming map stops targeted motion rather than converting to continuous motion',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(3);f.cycles.clear();f.tick(500);assert.deepEqual(gantryState(f.b()),{offset:0,mode:0});
});
test('a long missing-tick gap or clock reversal stops a targeted run, but a steady slow run remains armed',()=>{
 for(const gap of [181,-1]){const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(2);f.tick(80);f.tick(gap);assert.deepEqual(gantryState(f.b()),{offset:1,mode:0});f.tick(500);assert.equal(gantryState(f.b()).offset,1);}
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(2);const slow=()=>({status:'running',rpm:4});for(let t=10;t<=240;t+=10)f.tick(t,slow);assert.deepEqual(gantryState(f.b()),{offset:1,mode:1});for(let t=250;t<=400;t+=10)f.tick(t,slow);assert.deepEqual(gantryState(f.b()),{offset:2,mode:0});
});
test('a newer stop or re-arm during a native write is not replaced by the older target schedule',()=>{
 for(const change of ['stop','rearm']){
  const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(4);let once=false;
  f.d.onWrite=(p,v)=>{if(!once&&key(p)===key(P(1,64,0))&&v.typeId==='minecraft:air'){once=true;if(change==='stop')disarmGantry(f.b(),f.cycles);else armGantry(f.b(),f.cycles,80);}};
  f.tick(80);assert.equal(gantryState(f.b()).offset,1);assert.equal(f.cycles.get('gantry:d:0,64,0'),change==='stop'?Infinity:120);
 }
});
test('target menu reconfirms reach, mode, block identity and state after both forms',async()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),a=src.indexOf('async function gantryMenu('),z=src.indexOf('function factoryMeter(',a);
 for(const mutation of ['none','offset','mode','block','far','dimension','adventure','cancel','same','unloaded']){
  let state={offset:2,mode:0},calls=0,started=[],disarmed=0,notices=[];const player={isValid:true,dimension:{id:'d'},location:P(-2,64,0),getGameMode:()=> 'survival'};
  const block={typeId:'hakkai:gantry',x:0,y:64,z:0};const d={id:'d',isChunkLoaded:()=>mutation!=='unloaded'||calls<2,getBlock:()=>block};block.dimension=d;
  const ctx={form:async()=>{calls++;if(calls===1)return 7;
   if(mutation==='offset')state.offset=3;if(mutation==='mode')state.mode=1;if(mutation==='block')block.typeId='hakkai:gantry_west';if(mutation==='far')player.location=P(100,64,0);if(mutation==='dimension')player.dimension={id:'other'};if(mutation==='adventure')player.getGameMode=()=> 'adventure';return mutation==='cancel'?undefined:mutation==='same'?2:5;
  },gantryState:()=>({...state}),startGantryTarget:(...x)=>{started.push(x);return {ok:true}},kineticNetwork:()=>({status:'running'}),factoryCycleAt:new Map(),system:{currentTick:123},GameMode:{Spectator:'spectator',Adventure:'adventure'},notice:(_,m)=>notices.push(m),disarmGantry:()=>disarmed++};
  vm.createContext(ctx);vm.runInContext(src.slice(a,z),ctx);await ctx.gantryMenu(player,block);assert.equal(started.length,mutation==='none'?1:0,mutation);assert.equal(disarmed,0);if(mutation==='none'){assert.equal(started[0][1],5);assert.equal(started[0][2].tick,123);assert.match(notices.at(-1),/予約/);}
 }
});
test('an externally stopped or replaced controller is not stopped or restarted by an obsolete target',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(3);setGantryMode(f.b(),0);f.tick(8);setGantryMode(f.b(),1);f.tick(80);assert.equal(gantryState(f.b()).offset,0,'target was invalidated during stopped tick');
 const g=fixture();g.put(P(1,64,0),'hakkai:gantry_frame');g.start(3);g.put(g.ctrl,'hakkai:gantry_west',{'hakkai:offset':0,'hakkai:motion':1});g.tick(80,()=>({status:'no_source'}));assert.deepEqual(gantryState(g.b()),{offset:0,mode:1},'power loss must not stop the replacement');
});
test('a new schedule installed during power discovery is never overwritten by the old target',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.start(3);f.tick(80,()=>{armGantry(f.b(),f.cycles,80);return {status:'no_source'}});assert.equal(f.cycles.get('gantry:d:0,64,0'),120);assert.deepEqual(gantryState(f.b()),{offset:0,mode:1});
});
test('a newer stop or run installed during the initial mode write is not overwritten',()=>{
 for(const change of ['stop','run']){const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.d.onWrite=(p)=>{if(key(p)===key(f.ctrl)){f.d.onWrite=undefined;if(change==='stop')disarmGantry(f.b(),f.cycles);else armGantry(f.b(),f.cycles,0)}};
 const result=f.start(3);assert.equal(result.reason,'changed');assert.equal(f.cycles.get('gantry:d:0,64,0'),change==='stop'?Infinity:40);}
});
