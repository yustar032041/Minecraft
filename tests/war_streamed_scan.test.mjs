import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWarLandScanner} from '../addons/hakkai/BehaviorPack/scripts/war_streamed_scan.js';
import {createStreamedLand,streamSectorAt} from '../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js';
const dims=Array.from({length:9},(_,i)=>`dimension_${i}`);
function fixture(){const props=new Map(),players=[],calls=[],errors=[],world={getAllPlayers:()=>players,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)},land=createStreamedLand(world),dimension={id:dims[0],isChunkLoaded:at=>{calls.push(at);return true;}},p={id:'a',isValid:true,dimension,location:{x:10000,y:70,z:-10000}},atlas={id:1,enabled:true,worlds:dims.map((d,i)=>({dimension:d,bell:{x:0,z:0},seed:i+42}))},scanner=createWarLandScanner({world,land,dimensions:dims,report:(...e)=>errors.push(e)});players.push(p);return {props,players,calls,errors,world,land,dimension,p,atlas,scanner};}
test('scanner examines only loaded chunks, within its budget, and discovers sectors beyond the fixed map',()=>{
 const f=fixture(),sector=streamSectorAt(f.atlas.worlds[0].bell,f.p.location);f.dimension.isChunkLoaded=at=>{f.calls.push(at);return false;};assert.equal(f.scanner.scan(f.atlas,8),8);assert.equal(f.props.size,0);f.dimension.isChunkLoaded=at=>{f.calls.push(at);return true;};assert.equal(f.scanner.scan(f.atlas,8),8);assert.notEqual(f.land.get(1,0,sector.x,sector.z),undefined);assert.equal(f.calls.length,16);assert.equal(f.errors.length,0);
});
test('scanner honors opt-in and shares work among players while skipping unsupported dimensions',()=>{
 const f=fixture(),q={...f.p,id:'b',location:{x:-20000,y:70,z:20000}},unsupported={...q,id:'c',dimension:{id:'other'}};f.players.push(q,unsupported);f.atlas.enabled=false;assert.equal(f.scanner.scan(f.atlas),0);assert.equal(f.calls.length,0);f.atlas.enabled=true;assert.equal(f.scanner.scan(f.atlas,2),2);for(const player of [f.p,q]){const s=streamSectorAt(f.atlas.worlds[0].bell,player.location);assert.notEqual(f.land.get(1,0,s.x,s.z),undefined);}assert.equal(f.calls.length,2);assert.throws(()=>f.scanner.scan(f.atlas,65));
});
test('scanner rechecks load state at every sample and keeps working after a storage failure',()=>{
 const f=fixture(),old=f.world.setDynamicProperty;f.world.setDynamicProperty=()=>{throw Error('disk failure');};f.scanner.scan(f.atlas,1);assert.equal(f.errors.length,1);assert.equal(f.props.size,0);f.world.setDynamicProperty=old;f.scanner.scan(f.atlas,10);assert.ok(f.props.size>0);f.players.length=0;assert.equal(f.scanner.scan(f.atlas,8),0);
});

test('moving to a distant sector prioritizes the player chunk immediately, including after a new war id',()=>{
 const f=fixture();f.scanner.scan(f.atlas,1);f.p.location={x:250000,y:70,z:-200000};f.scanner.scan(f.atlas,1);let s=streamSectorAt(f.atlas.worlds[0].bell,f.p.location);assert.notEqual(f.land.get(1,0,s.x,s.z),undefined);f.atlas.id=2;f.scanner.scan(f.atlas,1);assert.notEqual(f.land.get(2,0,s.x,s.z),undefined);
});

test('a loaded chunk straddling unaligned sector boundaries discovers all intersecting sectors',()=>{
 const f=fixture();f.atlas.worlds[0].bell={x:7,z:7};f.p.location={x:54,y:70,z:54};f.scanner.scan(f.atlas,1);for(const [x,z] of [[48,48],[63,48],[48,63],[63,63]]){const s=streamSectorAt(f.atlas.worlds[0].bell,{x,z});assert.notEqual(f.land.get(1,0,s.x,s.z),undefined);}
});

test('nearby sectors are observed promptly without exceeding the per-call chunk budget',()=>{
 const f=fixture();f.p.location={x:10008,y:70,z:-10008};let checks=0;for(let i=0;i<20;i++)checks+=f.scanner.scan(f.atlas,2);assert.equal(checks,40);const center=streamSectorAt(f.atlas.worlds[0].bell,f.p.location);for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)assert.notEqual(f.land.get(1,0,center.x+dx,center.z+dz),undefined,`${dx},${dz}`);assert.equal(f.calls.length,40);assert.equal(f.errors.length,0);
});
test('fallback scans unusual loaded chunks when the near-sector sample is unloaded',()=>{
 const f=fixture(),pcx=Math.floor(f.p.location.x/16),pcz=Math.floor(f.p.location.z/16);let checks=0;
 f.dimension.isChunkLoaded=at=>{checks++;return Math.floor(at.x/16)===pcx+5&&Math.floor(at.z/16)===pcz+6;};for(let i=0;i<20;i++)f.scanner.scan(f.atlas,64);
 const at={x:(pcx+5)*16+8,z:(pcz+6)*16+8},s=streamSectorAt(f.atlas.worlds[0].bell,at);assert.notEqual(f.land.get(1,0,s.x,s.z),undefined);assert.ok(checks<=1280);
});
test('scanner handles world limits and refuses player coordinates beyond the world border',()=>{
 const f=fixture();f.p.location={x:30000000,y:70,z:-30000000};f.scanner.scan(f.atlas,30);assert.equal(f.errors.length,0);for(const at of f.calls)assert.ok(Math.abs(at.x)<=30000000&&Math.abs(at.z)<=30000000);f.p.location.x=30000001;assert.equal(f.scanner.scan(f.atlas,5),0);
});

test('unaligned, negative and large positions discover a full nearby sector neighborhood with loaded checks',()=>{
 for(const [x,z,bx,bz] of [[54,54,7,7],[-192,-911,-11,29],[96000,-88000,47,-17],[-29998000,29998000,123,-456]]){const f=fixture();f.atlas.worlds[0].bell={x:bx,z:bz};f.p.location={x,y:70,z};for(let i=0;i<25;i++)f.scanner.scan(f.atlas,2);const s=streamSectorAt(f.atlas.worlds[0].bell,f.p.location);for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)assert.notEqual(f.land.get(1,0,s.x+dx,s.z+dz),undefined,`${x},${z} offset ${dx},${dz}`);assert.equal(f.errors.length,0);}
});
test('many players receive a fair share and moving away changes the priority immediately',()=>{
 const f=fixture();for(let i=1;i<11;i++)f.players.push({...f.p,id:'p'+i,location:{x:10000+i*2000,y:70,z:-10000}});for(let i=0;i<6;i++)f.scanner.scan(f.atlas,2);for(const p of f.players){const s=streamSectorAt(f.atlas.worlds[0].bell,p.location);assert.notEqual(f.land.get(1,0,s.x,s.z),undefined,p.id);}f.p.location={x:900000,y:70,z:700000};for(let i=0;i<6;i++)f.scanner.scan(f.atlas,2);const s=streamSectorAt(f.atlas.worlds[0].bell,f.p.location);assert.notEqual(f.land.get(1,0,s.x,s.z),undefined);
});
