import {test} from 'node:test';import assert from 'node:assert/strict';
import {readDarkRoute,routeKey,routeTargets,routeBattleRole,routeScanIndex,canRouteBattle,completedRouteStage,updateDarkRoute} from '../addons/hakkai/BehaviorPack/scripts/dark_expedition.js';
const world=()=>{const p=new Map();return {p,getDynamicProperty:k=>p.get(k),setDynamicProperty(k,v){if(v===undefined)p.delete(k);else p.set(k,v)}}};
test('route cycles provide two ordered-independent branches and one further convergence',()=>{
 for(const origin of [[0,0],[-640,128]])for(const stage of [0,1,20]){const t=routeTargets(origin,stage),w=world(),r=readDarkRoute(w,origin);assert.equal(routeScanIndex(origin,stage,t.branches[0].x+18,t.branches[0].z+18),0);assert.equal(routeScanIndex(origin,stage,t.branches[1].x+18,t.branches[1].z+18),1);assert.equal(routeBattleRole(origin,stage,t.final.x,t.final.z),2);assert.equal(completedRouteStage(origin,t.final.x,t.final.z),stage);assert.equal(canRouteBattle(r.value,2),false);assert.equal(canRouteBattle({scans:3,wins:3},2),true);}
 assert.equal(routeTargets([29998000-29998000%64,0],1),undefined);assert.throws(()=>routeKey([1,0]));
});
test('strict records reject corrupt state and impossible branch victory',()=>{
 const w=world(),key=routeKey([0,0]);for(const raw of ['bad','{}',JSON.stringify({v:1,stage:0,scans:0,wins:1}),JSON.stringify({v:1,stage:-1,scans:0,wins:0})]){w.p.set(key,raw);assert.throws(()=>readDarkRoute(w,[0,0]));}
});
test('updates check snapshots, guards, concurrent replacement and ambiguous native writes',()=>{
 const o=[0,0],key=routeKey(o);for(const why of ['stale','guard','overwrite','throws-after','guard-after']){const w=world();let valid=true;const previous=undefined,original=w.setDynamicProperty.bind(w);if(why==='stale')w.p.set(key,JSON.stringify({v:1,stage:0,scans:2,wins:0}));if(why==='guard')valid=false;
  if(why==='overwrite')w.setDynamicProperty=(k,v)=>{original(k,v);w.p.set(k,'replacement')};
  if(why==='throws-after')w.setDynamicProperty=(k,v)=>{original(k,v);throw Error('ambiguous')};
  if(why==='guard-after')w.setDynamicProperty=(k,v)=>{original(k,v);valid=false};
  const result=updateDarkRoute(w,o,previous,v=>({...v,scans:1}),()=>valid);assert.equal(result,why==='throws-after',why);
  if(why==='overwrite')assert.equal(w.p.get(key),'replacement');else if(why==='stale')assert.equal(readDarkRoute(w,o).value.scans,2);else if(why==='throws-after')assert.equal(readDarkRoute(w,o).value.scans,1);else assert.equal(w.p.has(key),false,why);
 }
});
test('riddles vary by landmark and expedition cycle and remain valid bounded choices',async()=>{
 const {routePuzzle}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');for(let type=0;type<3;type++){const variants=new Set();for(let stage=0;stage<18;stage++){const p=routePuzzle(type,stage);assert.equal(p.answers.length,3);assert.ok(p.correct>=0&&p.correct<3);variants.add(p.clue);}assert.equal(variants.size,9);}
 assert.throws(()=>routePuzzle(3,0));assert.throws(()=>routePuzzle(0,-1));
});
test('each stage has deterministic alternate objectives without colliding with the other roles',()=>{
 for(const origin of [[0,0],[-640,128]])for(const stage of [0,1,100]){
  const targets=routeTargets(origin,stage);for(let role=0;role<3;role++)for(const p of targets.alternatives[role]){
   assert.equal(routeBattleRole(origin,stage,p.x,p.z),role);
   if(role<2)assert.equal(routeScanIndex(origin,stage,p.x+18,p.z+18),role);
   else assert.equal(completedRouteStage(origin,p.x,p.z),stage);
  }
 }
});
test('alternate targets outside the safe world limit are excluded',()=>{
 const max=29997952,targets=routeTargets([max-64,max-64],0);assert.ok(targets);assert.ok(targets.alternatives.flat().every(p=>Math.abs(p.x)<=29998000&&Math.abs(p.z)<=29998000));
});
