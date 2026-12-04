import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STREAM_PAGE_SIDE,STREAM_SECTOR_SIZE,streamSectorAt,streamPageAddress,streamInitialOwner,createStreamedLand,createStreamedLandPurge} from '../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js';
function fixture(){const props=new Map(),world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};return {props,world,land:createStreamedLand(world)};}
test('addresses span distant coordinates and negative page boundaries without collisions',()=>{
 const seen=new Set();for(const x of [-625000,-100000,-33,-32,-31,-1,0,1,31,32,33,100000,625000])for(const z of [-625000,-33,-32,-1,0,31,32,625000]){const a=streamPageAddress(4,3,x,z),sig=`${a.key}:${a.index}`;assert.ok(a.index>=0&&a.index<STREAM_PAGE_SIDE**2);assert.ok(!seen.has(sig));seen.add(sig);assert.equal(a.px*32+a.index%32,x);assert.equal(a.pz*32+Math.floor(a.index/32),z);}
 assert.notEqual(streamPageAddress(4,3,0,0).key,streamPageAddress(5,3,0,0).key);assert.notEqual(streamPageAddress(4,3,0,0).key,streamPageAddress(4,4,0,0).key);
});
test('positions follow the existing 96 block bell-centered grid across positive and negative boundaries',()=>{
 const bell={x:-1000,z:1000};assert.deepEqual(streamSectorAt(bell,bell),{x:0,z:0});assert.deepEqual(streamSectorAt(bell,{x:-1048,z:1047}),{x:0,z:0});assert.deepEqual(streamSectorAt(bell,{x:-1048.01,z:1048}),{x:-1,z:1});assert.deepEqual(streamSectorAt({x:-30000000,z:0},{x:30000000,z:0}),{x:625000,z:0});assert.equal(STREAM_SECTOR_SIZE,96);assert.throws(()=>streamSectorAt(bell,{x:NaN,z:0}));
});
test('discovery is persistent, deterministic and does not overwrite conquest on rediscovery',()=>{
 const f=fixture(),{land}=f;assert.equal(land.get(7,2,-15000,9999),undefined);const first=land.discover(7,2,123,-15000,9999);assert.equal(first.owner,streamInitialOwner(123,-15000,9999));assert.equal(first.created,true);assert.equal(land.conquer(7,2,-15000,9999,first.owner,(first.owner+1)%11,2),'applied');assert.deepEqual(createStreamedLand(f.world).discover(7,2,123,-15000,9999),{owner:(first.owner+1)%11,created:false});assert.equal(land.get(8,2,-15000,9999),undefined);assert.ok([...f.props.values()].every(x=>x.length<1200));
});
test('page writes are atomic per property and ambiguous conquest retries are idempotent',()=>{
 const f=fixture(),{land,world}=f,old=land.discover(1,0,42,3,-2).owner,to=(old+1)%11;const set=world.setDynamicProperty;let once=true;world.setDynamicProperty=(k,v)=>{set(k,v);if(once){once=false;throw Error('written then failed');}};assert.throws(()=>land.conquer(1,0,3,-2,old,to,10));assert.equal(land.conquer(1,0,3,-2,old,to,10),'already');assert.equal(land.get(1,0,3,-2),to);assert.throws(()=>land.conquer(1,0,3,-2,old,(to+1)%11,10));assert.throws(()=>land.conquer(1,0,3,-2,to,old,9));assert.equal(land.conquer(1,0,3,-2,old,to,11),'changed');assert.equal(land.get(1,0,100,100),undefined);assert.equal(land.conquer(1,0,100,100,0,1,12),'changed');
});
test('uncommitted failures retry, corrupt pages fail closed, and discovery never turns missing cells into war',()=>{
 const f=fixture(),{land,world,props}=f,save=world.setDynamicProperty;world.setDynamicProperty=()=>{throw Error('failed before write');};assert.throws(()=>land.discover(1,0,1,0,0));assert.equal(land.get(1,0,0,0),undefined);world.setDynamicProperty=save;land.discover(1,0,1,0,0);const key=streamPageAddress(1,0,0,0).key;props.set(key,JSON.stringify({v:1,cells:'.'.repeat(1023)+'x',last:0}));assert.throws(()=>land.get(1,0,0,0));assert.throws(()=>land.discover(1,0,1,0,0));assert.throws(()=>streamPageAddress(0,0,0,0));assert.throws(()=>streamPageAddress(1,9,0,0));
});
test('initial distribution is independent of exploration order and crosses pages',()=>{
 const a=fixture(),b=fixture(),coords=Array.from({length:300},(_,i)=>[i-150,Math.floor(i/13)-11]);for(const [x,z] of coords)a.land.discover(1,8,918,x,z);for(const [x,z] of coords.toReversed())b.land.discover(1,8,918,x,z);for(const [x,z] of coords)assert.equal(a.land.get(1,8,x,z),b.land.get(1,8,x,z));assert.ok(new Set(coords.map(([x,z])=>a.land.get(1,8,x,z))).size>4);
});

test('bounded cleanup is gated, resumable after ambiguous deletion, and scoped to the exact war id',()=>{
 const f=fixture(),{world,land,props}=f;world.setDynamicProperty=(k,v)=>v===undefined?props.delete(k):props.set(k,v);world.getDynamicPropertyIds=()=>[...props.keys()];for(let i=0;i<5;i++)land.discover(1,0,99,i*32,0);land.discover(10,0,99,0,0);let permitted=false;let purge=createStreamedLandPurge(world,1,()=>permitted);assert.deepEqual(purge.step(2),{done:false,removed:0,blocked:true});assert.equal(props.size,6);permitted=true;assert.deepEqual(purge.step(2),{done:false,removed:2,blocked:false});assert.equal(props.size,4);
 const original=world.setDynamicProperty;let once=true;world.setDynamicProperty=(k,v)=>{original(k,v);if(once){once=false;throw Error('deleted then failed');}};assert.throws(()=>purge.step(1));world.setDynamicProperty=original;purge=createStreamedLandPurge(world,1,()=>permitted);assert.deepEqual(purge.step(1),{done:false,removed:1,blocked:false});assert.deepEqual(purge.step(1),{done:true,removed:1,blocked:false});assert.equal(props.size,1);assert.notEqual(land.get(10,0,0,0),undefined);
});

test('revisit catches up lazily with a strict work cap, persists atomically, and never creates neighbors',()=>{
 const f=fixture(),{land,world}=f;const neighbor=()=>3,first=land.visit(1,0,1234,2,4,0,neighbor);assert.equal(first.turns,0);const before=f.props.size;const visit=land.visit(1,0,1234,2,4,1200*1000,neighbor);assert.equal(visit.turns,8);assert.equal(f.props.size,before);assert.equal(land.visit(1,0,1234,2,4,1200*1000,neighbor).turns,0);assert.throws(()=>land.visit(1,0,1234,2,4,0,neighbor));
 const orig=world.setDynamicProperty;let once=true;world.setDynamicProperty=(k,v)=>{orig(k,v);if(once){once=false;throw Error('written then failed');}};assert.throws(()=>land.visit(1,0,1234,2,4,1200*1001,neighbor));world.setDynamicProperty=orig;assert.equal(land.visit(1,0,1234,2,4,1200*1001,neighbor).turns,0);assert.ok([...f.props.values()].every(v=>v.length<32767));
});
test('a known enemy neighbor can win an unloaded abstract territory without spawning anything',()=>{
 const f=fixture(),land=f.land;let found=false;for(let seed=1;seed<100&&!found;seed++){const x=seed*32,initial=land.visit(2,0,seed,x,0,0,()=>undefined).owner,enemy=(initial+1)%11,result=land.visit(2,0,seed,x,0,1200*8,()=>enemy);if(result.owner===enemy)found=true;}assert.equal(found,true);
});

test('sparse timestamps avoid large writes for a lone sector and a full page stays under the dynamic-string limit',()=>{
 const f=fixture();f.land.visit(1,0,15,0,0,Number.MAX_SAFE_INTEGER,()=>undefined);let page=[...f.props.values()][0];assert.ok(page.length<1300,`sparse page size ${page.length}`);for(let z=0;z<32;z++)for(let x=0;x<32;x++)if(x||z)f.land.visit(1,0,15,x,z,Number.MAX_SAFE_INTEGER,()=>undefined);page=[...f.props.values()][0];assert.ok(Buffer.byteLength(page,'utf8')<32767,`full page size ${page.length}`);
});

test('bounded map reads parse each distinct page once, preserve order, and do not discover cells',()=>{
 const f=fixture();for(const [x,z] of [[0,0],[1,1],[31,31],[32,0],[-1,-1]])f.land.discover(1,0,9,x,z);const old=f.world.getDynamicProperty;let reads=0;f.world.getDynamicProperty=k=>{reads++;return old(k)};const coords=[{x:0,z:0},{x:31,z:31},{x:1,z:1},{x:7,z:7},{x:32,z:0},{x:-1,z:-1},{x:0,z:0}],before=JSON.stringify([...f.props]);const out=f.land.getMany(1,0,coords);assert.equal(reads,3);assert.equal(out[3],undefined);assert.equal(out[0],out[6]);assert.equal(JSON.stringify([...f.props]),before);const oldValue=out[0],to=(oldValue+1)%11;f.land.conquer(1,0,0,0,oldValue,to,1);assert.equal(f.land.getMany(1,0,[{x:0,z:0}])[0],to,'no stale persistent cache');
});
test('window validation rejects invalid, oversized, or corrupt inputs without writing or partial results',()=>{
 const f=fixture();assert.throws(()=>f.land.getMany(1,0,Array(65).fill({x:0,z:0})));assert.throws(()=>f.land.getMany(1,0,[{x:0,z:0},{x:Infinity,z:0}]));assert.throws(()=>f.land.getMany(1,0,[undefined]));assert.throws(()=>f.land.getMany(0,0,[]));f.props.set(streamPageAddress(1,0,0,0).key,'broken');assert.throws(()=>f.land.getMany(1,0,[{x:0,z:0}]));assert.equal(f.props.size,1);
});
