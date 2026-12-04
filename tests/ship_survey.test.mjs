import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {surveyGantry,surveyText} from '../addons/hakkai/BehaviorPack/scripts/ship_survey.js';
import {gantryStep} from '../addons/hakkai/BehaviorPack/scripts/factory_gantry.js';
const key=p=>`${p.x},${p.y},${p.z}`,P=(x,y,z)=>({x,y,z});
const perm=(typeId,states={})=>({typeId,type:{id:typeId},getAllStates:()=>({...states}),getState:k=>states[k],withState:(k,v)=>perm(typeId,{...states,[k]:v})});
function fixture(id='gantry'){
 const cells=new Map(),entities=[],unloaded=new Set();let writes=0,queries=0;
 const d={id:'d',isChunkLoaded:p=>!unloaded.has(key(p)),getEntities:()=>{queries++;return entities},getBlock:p=>{const k=key(p);return {...p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId},get permutation(){return cells.get(k)??perm('minecraft:air')},setType(id){writes++;cells.set(k,perm(id))},setPermutation(x){writes++;cells.set(k,x)}}}};
 const put=(p,id,states={})=>cells.set(key(p),perm(id,states)),ctrl=P(0,64,0);put(ctrl,'hakkai:'+id,{'hakkai:offset':0,'hakkai:motion':0});const net=()=>({status:'running'});
 const run=()=>surveyGantry(d.getBlock(ctrl),{kineticNetwork:net});return {d,put,ctrl,cells,entities,unloaded,run,net,writes:()=>writes,queries:()=>queries};
}
test('survey reports only connected frames and explicitly jointed payloads, without writing',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.put(P(1,65,0),'hakkai:gantry_joint');f.put(P(2,65,0),'minecraft:oak_planks');f.put(P(1,66,0),'hakkai:gantry_panel');f.put(P(0,66,0),'minecraft:stone');
 const before=[...f.cells];const a=f.run();assert.equal(a.ok,true);assert.equal(a.count,4);assert.equal(a.frames,2);assert.equal(a.joints,1);assert.equal(a.payloads,1);assert.deepEqual(a.min,P(1,64,0));assert.deepEqual(a.max,P(2,66,0));assert.deepEqual(a.axis,[1,0,0]);assert.equal(a.directions[0].ok,true);assert.equal(a.directions[1].reason,'limit');assert.equal(f.writes(),0);assert.deepEqual([...f.cells],before);
 assert.match(surveyText(a),/仮調査/);assert.match(surveyText(a),/自由航行/);assert.match(surveyText(a),/未実装/);assert.match(surveyText(a),/収穫処理/);
});
test('for all six axes the survey and actual gantry use the same immediate collision result',()=>{
 for(const [id,v] of Object.entries({gantry:[1,0,0],gantry_west:[-1,0,0],gantry_north:[0,0,-1],gantry_south:[0,0,1],gantry_up:[0,1,0],gantry_down:[0,-1,0]})){
  const f=fixture(id),at=n=>P(v[0]*n,64+v[1]*n,v[2]*n);f.put(at(1),'hakkai:gantry_frame');f.put(at(2),'minecraft:water');const a=f.run();assert.equal(a.directions[0].reason,'blocked',id);assert.equal(a.directions[0].block,'minecraft:water');assert.match(surveyText(a),/minecraft:water/);assert.equal(gantryStep(f.d.getBlock(f.ctrl),1,{kineticNetwork:f.net}).reason,'blocked');assert.equal(f.writes(),0);
 }
});
test('a player or mob in the shared safety envelope prevents movement and appears in the survey',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.entities.push({typeId:'minecraft:player',location:{x:2,y:65,z:0}});const a=f.run();assert.equal(a.directions[0].reason,'entity');assert.match(surveyText(a),/操作者自身/);assert.equal(gantryStep(f.d.getBlock(f.ctrl),1,{kineticNetwork:f.net}).reason,'entity');assert.equal(f.writes(),0);
});
test('blocked or excluded joints and size and unloaded boundaries fail closed',()=>{
 for(const why of ['anchor','unsupported','size','unloaded']){
  const f=fixture();if(why!=='anchor')f.put(P(1,64,0),'hakkai:gantry_frame');if(why==='unsupported'){f.put(P(1,65,0),'hakkai:gantry_joint');f.put(P(2,65,0),'minecraft:chest')}
  if(why==='size')for(let z=1;z<=32;z++)f.put(P(1,64,z),'hakkai:gantry_panel');if(why==='unloaded')f.unloaded.add(key(P(1,65,0)));
  const a=f.run();assert.equal(a.reason,why);assert.equal(f.writes(),0,why);assert.ok(surveyText(a).length>5);
 }
});
test('unpowered networks, unavailable destinations and excluded visual entities are reported without changes',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.entities.push({typeId:'hakkai:kinetic_visual',location:{x:2,y:65,z:0}});const a=surveyGantry(f.d.getBlock(f.ctrl),{kineticNetwork:()=>({status:'no_source'})});assert.equal(a.power,'no_source');assert.equal(a.directions[0].ok,true);assert.match(surveyText(a),/動力源なし/);
 f.unloaded.add(key(P(2,64,0)));const b=f.run();assert.equal(b.ok,false);assert.equal(b.reason,'unloaded');assert.equal(f.writes(),0);
});
test('survey cannot promise that an earlier clear path still remains clear',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');const a=f.run();assert.equal(a.directions[0].ok,true);f.put(P(2,64,0),'minecraft:stone');assert.equal(gantryStep(f.d.getBlock(f.ctrl),1,{kineticNetwork:f.net}).reason,'blocked');assert.equal(f.writes(),0);
});
test('main UI exposes a read-only survey separately from every movement action',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.ok(s.includes("['接続構造を調査']"));assert.ok(s.includes("if(choice===6)return simple(player,'§6接続構造の調査',surveyText(surveyGantry(now,{kineticNetwork,report})))"));
});
test('changing a source block or controller during survey invalidates the result without overwriting changes',()=>{
 for(const which of ['source','controller']){const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');const changed=which==='source'?P(1,64,0):f.ctrl;
  const a=surveyGantry(f.d.getBlock(f.ctrl),{kineticNetwork:()=>{f.put(changed,which==='source'?'minecraft:stone':'hakkai:gantry',which==='source'?{}:{'hakkai:offset':0,'hakkai:motion':2});return {status:'running'}}});
  assert.equal(a.reason,'changed',which);assert.match(surveyText(a),/変わりました/);assert.equal(f.writes(),0);assert.equal(f.d.getBlock(changed).typeId,which==='source'?'minecraft:stone':'hakkai:gantry');
 }
});
test('industrial guide explains the distinction between an inspection and an actual ship',async()=>{
 const {INDUSTRY_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/industry_guide.js');const page=INDUSTRY_CHAPTERS.find(([title])=>title==='船体への準備：接続調査');assert.ok(page);assert.match(page[1],/水も移動先を塞ぎます/);assert.match(page[1],/自由航行は未実装/);assert.match(page[1],/実機未検証/);
});
test('route survey finds first blocker up to the range limit without moving or skipping intermediate steps',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.put(P(5,64,0),'minecraft:water');f.put(P(7,64,0),'minecraft:stone');const a=f.run(),forward=a.directions[0];
 assert.equal(a.ok,true);assert.equal(forward.ok,true,'first step stays clear');assert.equal(forward.clear,3);assert.equal(forward.limit,8);assert.equal(forward.stop.atStep,4);assert.equal(forward.stop.offset,4);assert.equal(forward.stop.block,'minecraft:water');assert.deepEqual(forward.stop.at,P(5,64,0));assert.match(surveyText(a),/3\/8マス仮確認/);assert.match(surveyText(a),/4マス先/);assert.equal(f.writes(),0);
});
test('both directions survey remaining travel from a nonzero offset; unloaded part of path is unknown',()=>{
 const f=fixture();f.put(f.ctrl,'hakkai:gantry',{'hakkai:offset':4,'hakkai:motion':0});f.put(P(5,64,0),'hakkai:gantry_frame');f.put(P(2,64,0),'minecraft:stone');f.unloaded.add(key(P(8,64,0)));
 const a=f.run();assert.equal(a.ok,true);assert.equal(a.directions[0].clear,2);assert.equal(a.directions[0].stop.atStep,3);assert.equal(a.directions[0].stop.reason,'unloaded');assert.equal(a.directions[1].clear,2);assert.equal(a.directions[1].stop.atStep,3);assert.equal(a.directions[1].stop.block,'minecraft:stone');assert.equal(a.directions[1].limit,4);assert.equal(f.writes(),0);
});
test('only the original structure is forecast: later connections may invalidate a clear route',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.put(P(2,65,0),'hakkai:gantry_joint');f.put(P(3,65,0),'minecraft:chest');const a=f.run();assert.equal(a.ok,true);assert.equal(a.count,1);assert.equal(a.directions[0].clear,8);
 assert.match(surveyText(a),/新たにつながる部品/);assert.match(surveyText(a),/移動可能の保証ではありません/);
 const step=gantryStep(f.d.getBlock(f.ctrl),1,{kineticNetwork:f.net});assert.equal(step.ok,true);const next=gantryStep(f.d.getBlock(f.ctrl),1,{kineticNetwork:f.net});assert.equal(next.reason,'unsupported');
});
test('survey handles source overlap and controller obstruction along the path',()=>{
 const f=fixture();f.put(f.ctrl,'hakkai:gantry',{'hakkai:offset':2,'hakkai:motion':0});f.put(P(3,64,0),'hakkai:gantry_frame');f.put(P(2,64,0),'hakkai:gantry_panel');
 const a=f.run();assert.equal(a.ok,true);assert.equal(a.directions[0].clear,6);assert.equal(a.directions[1].clear,1);assert.equal(a.directions[1].stop.reason,'blocked');assert.deepEqual(a.directions[1].stop.at,f.ctrl);assert.equal(f.writes(),0);
});
test('swept entity envelope may conservatively stop the path beyond the first step',()=>{
 const f=fixture();f.put(P(1,64,0),'hakkai:gantry_frame');f.entities.push({typeId:'minecraft:cow',location:{x:6.5,y:64,z:0}});const a=f.run();assert.equal(a.directions[0].clear,2);assert.equal(a.directions[0].stop.atStep,3);assert.equal(a.directions[0].stop.reason,'entity');assert.match(surveyText(a),/実体は広め/);assert.equal(f.writes(),0);
});
test('all six axes and offsets agree with successive ordinary moves in a static one-block world',()=>{
 const axes={gantry:[1,0,0],gantry_west:[-1,0,0],gantry_north:[0,0,-1],gantry_south:[0,0,1],gantry_up:[0,1,0],gantry_down:[0,-1,0]};
 for(const [id,v] of Object.entries(axes))for(let offset=0;offset<=8;offset++)for(const sign of [1,-1]){
  const f=fixture(id),pos=n=>P(v[0]*n,64+v[1]*n,v[2]*n);f.put(f.ctrl,'hakkai:'+id,{'hakkai:offset':offset,'hakkai:motion':0});f.put(pos(offset+1),'hakkai:gantry_frame');
  const limit=sign===1?8-offset:offset,blockStep=limit>1?Math.ceil(limit/2):limit;
  if(blockStep)f.put(pos(offset+1+sign*blockStep),'minecraft:water');
  const probe=f.run();assert.equal(probe.ok,true,`${id}/${offset}/${sign}`);const route=probe.directions[sign===1?0:1];assert.equal(route.limit,limit);assert.equal(route.clear,blockStep?blockStep-1:0);
  assert.equal(f.writes(),0);for(let n=0;n<route.clear;n++)assert.equal(gantryStep(f.d.getBlock(f.ctrl),sign,{kineticNetwork:f.net}).ok,true,`${id}/${offset}/${sign}/${n}`);
  const next=gantryStep(f.d.getBlock(f.ctrl),sign,{kineticNetwork:f.net});assert.equal(next.reason,limit?'blocked':'limit',`${id}/${offset}/${sign}`);
 }
});
test('one complete scan performs at most eight spatial entity queries and no writes',()=>{
 for(let offset=0;offset<=8;offset++){const f=fixture();f.put(f.ctrl,'hakkai:gantry',{'hakkai:offset':offset,'hakkai:motion':0});f.put(P(offset+1,64,0),'hakkai:gantry_frame');const a=f.run();assert.equal(a.ok,true);assert.equal(f.queries(),8);assert.equal(f.writes(),0);}
});
