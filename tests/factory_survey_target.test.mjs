import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {planSurveyedTarget,startSurveyedTarget} from '../addons/hakkai/BehaviorPack/scripts/factory_survey_target.js';
import {gantryAutoTick} from '../addons/hakkai/BehaviorPack/scripts/factory_gantry.js';
const P=(x,y,z)=>({x,y,z}),key=p=>`${p.x},${p.y},${p.z}`,perm=(typeId,s={})=>({typeId,type:{id:typeId},getAllStates:()=>({...s}),getState:k=>s[k],withState:(k,v)=>perm(typeId,{...s,[k]:v})});
function fixture(offset=0){
 const cells=new Map(),entities=[],unloaded=new Set(),cycleAt=new Map();let writes=0,power='running';
 const d={id:'d',isChunkLoaded:p=>!unloaded.has(key(p)),getEntities:()=>entities,getBlock(p){const k=key(p);return {...p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId},get permutation(){return cells.get(k)??perm('minecraft:air')},setType(id){writes++;cells.set(k,perm(id))},setPermutation(v){writes++;cells.set(k,v)}}}};
 const ctrl=P(0,64,0),put=(p,id,s={})=>cells.set(key(p),perm(id,s));put(ctrl,'hakkai:gantry',{'hakkai:offset':offset,'hakkai:motion':0});put(P(offset+1,64,0),'hakkai:gantry_frame');
 const kineticNetwork=()=>({status:power,rpm:16}),deps={kineticNetwork,cycleAt,tick:0},block=()=>d.getBlock(ctrl);
 return {d,block,put,cells,entities,unloaded,cycleAt,deps,writes:()=>writes,setPower:v=>power=v};
}
test('plans are read-only and use the first blocked position as the target boundary',()=>{
 const f=fixture();f.put(P(5,64,0),'minecraft:water');const plan=planSurveyedTarget(f.block(),1,f.deps);assert.equal(plan.ok,true);assert.equal(plan.offset,0);assert.equal(plan.target,3);assert.equal(plan.steps,3);assert.equal(f.writes(),0);assert.equal(f.cycleAt.size,0);
 const back=planSurveyedTarget(f.block(),-1,f.deps);assert.equal(back.ok,false);assert.equal(back.reason,'limit');
});
test('confirmed target uses existing motor and stops at the previously surveyed boundary',()=>{
 const f=fixture();f.put(P(5,64,0),'minecraft:stone');const plan=planSurveyedTarget(f.block(),1,f.deps);assert.equal(startSurveyedTarget(f.block(),plan,f.deps).ok,true);assert.equal(f.block().permutation.getState('hakkai:motion'),1);
 for(let tick=10;tick<=180;tick+=10)gantryAutoTick(f.block(),{...f.deps,tick});
 assert.equal(f.block().permutation.getState('hakkai:offset'),3);assert.equal(f.block().permutation.getState('hakkai:motion'),0);assert.equal(f.d.getBlock(P(4,64,0)).typeId,'hakkai:gantry_frame');assert.equal(f.d.getBlock(P(5,64,0)).typeId,'minecraft:stone');
});
test('reverse targets work from nonzero offsets and never cross the controller',()=>{
 const f=fixture(5);f.put(P(2,64,0),'minecraft:water');const p=planSurveyedTarget(f.block(),-1,f.deps);assert.equal(p.ok,true);assert.equal(p.target,2);assert.equal(p.steps,3);assert.equal(startSurveyedTarget(f.block(),p,f.deps).ok,true);assert.equal(f.block().permutation.getState('hakkai:motion'),2);
});
test('state, entity, obstacle, chunk and power changes after planning fail closed without writes',()=>{
 for(const why of ['state','entity','obstacle','unloaded','power','source','identity']){
  const f=fixture();f.put(P(5,64,0),'minecraft:stone');const p=planSurveyedTarget(f.block(),1,f.deps);assert.equal(p.ok,true);
  if(why==='state')f.put(P(0,64,0),'hakkai:gantry',{'hakkai:offset':0,'hakkai:motion':1});
  if(why==='identity')f.put(P(0,64,0),'hakkai:gantry_west',{'hakkai:offset':0,'hakkai:motion':0});
  if(why==='entity')f.entities.push({typeId:'minecraft:player',location:P(2,64,0)});
  if(why==='obstacle')f.put(P(3,64,0),'minecraft:stone');
  if(why==='unloaded')f.unloaded.add(key(P(3,64,0)));
  if(why==='power')f.setPower('no_source');if(why==='source')f.put(P(1,64,0),'minecraft:stone');
  assert.equal(startSurveyedTarget(f.block(),p,f.deps).ok,false,why);assert.equal(f.writes(),0,why);assert.equal(f.cycleAt.size,0,why);
 }
});
test('target does not grow when a previous obstacle is removed, and inconsistent plans cannot arm the motor',()=>{
 const f=fixture();f.put(P(5,64,0),'minecraft:water');const p=planSurveyedTarget(f.block(),1,f.deps);f.put(P(5,64,0),'minecraft:air');
 for(const invalid of [{...p,target:8},{...p,steps:9,target:9},{...p,step:0},{...p,p:P(1,64,0)},{...p,dimension:'other'}]){
  assert.equal(startSurveyedTarget(f.block(),invalid,f.deps).ok,false);
 }
 assert.equal(startSurveyedTarget(f.block(),p,f.deps).target,3);
});
test('selection UI confirms separately and reconnects to ordinary target safety',()=>{
 const text=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(text,/前進の仮終点まで予約/);assert.match(text,/後退の仮終点まで予約/);assert.match(text,/planSurveyedTarget\(now/);assert.match(text,/startSurveyedTarget\(now,plan/);assert.match(text,/新しくつながる部品・収穫・権限は未確認/);assert.match(text,/const yes=await form\(player,'§6仮終点まで移動？'/);
});
test('industry guide explains resurvey, conservative player collision and no free navigation',async()=>{
 const {INDUSTRY_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/industry_guide.js');const page=INDUSTRY_CHAPTERS.find(([t])=>t==='船体への準備：接続調査');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/再調査/);assert.match(page[1],/操作者自身/);assert.match(page[1],/自由航行は未実装/);
});
test('a new hazard or loss of power after booking still stops the ordinary motor without moving',()=>{
 for(const why of ['entity','blocked','power']){
  const f=fixture();const plan=planSurveyedTarget(f.block(),1,f.deps);assert.equal(plan.ok,true);assert.equal(startSurveyedTarget(f.block(),plan,f.deps).ok,true);
  if(why==='entity')f.entities.push({typeId:'minecraft:player',location:P(2,64,0)});
  if(why==='blocked')f.put(P(2,64,0),'minecraft:stone');if(why==='power')f.setPower('no_source');
  for(let tick=10;tick<=100;tick+=10)gantryAutoTick(f.block(),{...f.deps,tick});
  assert.equal(f.block().permutation.getState('hakkai:offset'),0,why);assert.equal(f.block().permutation.getState('hakkai:motion'),0,why);assert.equal(f.d.getBlock(P(1,64,0)).typeId,'hakkai:gantry_frame',why);
 }
});
test('a shorter surveyed destination works in either direction and cannot exceed the surveyed clearance',async()=>{
 const {shortenSurveyedTarget}=await import('../addons/hakkai/BehaviorPack/scripts/factory_survey_target.js');
 for(const [offset,direction,steps,target] of [[0,1,2,2],[5,-1,2,3]]){const f=fixture(offset),p=planSurveyedTarget(f.block(),direction,f.deps),short=shortenSurveyedTarget(p,steps);assert.equal(short.target,target);assert.equal(short.steps,steps);assert.equal(startSurveyedTarget(f.block(),short,f.deps).ok,true);for(let tick=10;tick<=180;tick+=10)gantryAutoTick(f.block(),{...f.deps,tick});assert.equal(f.block().permutation.getState('hakkai:offset'),target);assert.equal(f.block().permutation.getState('hakkai:motion'),0);}
 const f=fixture(),p=planSurveyedTarget(f.block(),1,f.deps);for(const n of [0,-1,9,1.5,NaN])assert.equal(shortenSurveyedTarget(p,n).ok,false);for(const bad of [{...p,target:99},{...p,step:0},{...p,offset:-3},null])assert.equal(shortenSurveyedTarget(bad,1).ok,false);
});
test('a shorter proposal is rechecked and rejects a hazard within the selected segment',async()=>{
 const {shortenSurveyedTarget}=await import('../addons/hakkai/BehaviorPack/scripts/factory_survey_target.js');for(const why of ['blocked','entity','unloaded','power']){const f=fixture(),p=shortenSurveyedTarget(planSurveyedTarget(f.block(),1,f.deps),2);if(why==='blocked')f.put(P(3,64,0),'minecraft:stone');if(why==='entity')f.entities.push({typeId:'minecraft:player',location:P(3,64,0)});if(why==='unloaded')f.unloaded.add(key(P(3,64,0)));if(why==='power')f.setPower('no_source');assert.equal(startSurveyedTarget(f.block(),p,f.deps).ok,false,why);assert.equal(f.writes(),0,why);}
});
test('distance menu is wired to a fresh survey and the common confirmation and motor',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(s,/仮調査して距離を選ぶ/);assert.match(s,/shortenSurveyedTarget\(plan,steps\)/);assert.match(s,/choice===8\|\|choice===9\|\|choice===11/);assert.match(s,/仮調査する距離/);
});
