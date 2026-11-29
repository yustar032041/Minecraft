import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {BOW_SIGNATURE_IDS,catalogBowSignature} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ranged_signatures.js';
import {catalogSignatureSkill,signatureSkillContains,showSignatureSkill} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_catalog_signatures.js';
import {authoredUltimate,ultimateContains} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate_authored.js';
import {setupWeaponTrace} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupBowTrail} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_bow_trail.js';
import {setupCombatUltimate} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate.js';
const byId=new Map(catalog.map(g=>[g.id,g])),origin={x:0,y:80,z:0},view={x:1,y:0,z:0};
test('all twelve bows have valid, bounded distinct profiles and preserve progression',()=>{
 const bows=catalog.filter(g=>g.kind==='弓');assert.equal(bows.length,12);assert.deepEqual(new Set(BOW_SIGNATURE_IDS),new Set(bows.map(g=>g.id)));
 const skills=new Set(),ultimates=new Set(),traceTrail=new Set();
 for(const g of bows){const p=catalogBowSignature(g),s=catalogSignatureSkill(g),u=authoredUltimate(g);assert.ok(p&&s&&u,g.id);
  assert.ok(p.trace.range>=3&&p.trace.range<=5&&p.trace.cone>=.5&&p.trace.cone<=.95);assert.ok(p.trail.interval>=1&&p.trail.interval<=3&&p.trail.radius>=0&&p.trail.radius<=.25);
  assert.ok(fs.existsSync(`Hakkai_v7.1.0/ResourcePack/particles/${p.trail.particle.slice(7)}.json`));
  assert.ok(s.range<=14&&s.targets<=6);assert.ok(u.range>=5&&u.range<=15);if(g.prev)assert.ok(u.range>authoredUltimate(byId.get(g.prev)).range,g.id);
  skills.add(s.name);ultimates.add(u.name);traceTrail.add(JSON.stringify([p.trace,p.trail]));
  assert.equal(catalogBowSignature({...g,rank:g.rank===3?2:3}),undefined);
 }
 assert.equal(skills.size,12);assert.equal(ultimates.size,12);assert.equal(traceTrail.size,12);
});
test('bow swings use each profile range and angle without affecting vanilla arrows',()=>{
 for(const id of BOW_SIGNATURE_IDS){const g=byId.get(id),spec=catalogBowSignature(g),jobs=[],hits=[],particles=[],d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle:id=>particles.push(id)};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,selectedSlotIndex:0,location:origin,getHeadLocation:()=>({...origin,y:81}),getViewDirection:()=>view,getGameMode:()=> 'survival',playAnimation(){}};
  const target=(name,r,a)=>({id:name,typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:r*Math.cos(a),y:80,z:r*Math.sin(a)},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>(hits.push(name),true)});
  const inside=target('inside',spec.trace.range-.1,0),outside=target('outside',spec.trace.range+.1,0),edge=target('edge',2,Math.acos(spec.trace.cone)+.05);d.getEntities=()=>[inside,outside,edge];
  const item=`hakkai:${id}`,ctrl=setupWeaponTrace({system:{currentTick:10,runTimeout:f=>jobs.push(f)},gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>({s:50}),visibleFrom:()=>true});
  assert.equal(ctrl.swing({player:p,heldItemStack:{typeId:item},swingSource:'Attack'}),true,id);jobs.shift()();assert.deepEqual(hits,['inside'],id);assert.ok(particles.includes(spec.trail.particle),id);
 }
});
test('all paid bow skills use their actual shapes, target limits, costs and line of sight',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const id of BOW_SIGNATURE_IDS){const g=byId.get(id),spec=catalogSignatureSkill(g),hits=[],notices=[],state={m:200,s:100,cd:new Map()},d={id:'world',spawnParticle(){}},p={id:'p',isValid:true,dimension:d,location:origin,getViewDirection:()=>view,playAnimation(){},playSound(){},addEffect(){}};
  const positions=[[2,0],[5,1],[8,-2],[4,5],[-3,0],[10,0],[8,2],[3,-2]],targets=positions.map(([x,z],i)=>({id:String(i),isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}}}));
  const ctx={catalogSignatureSkill,signatureSkillContains,showSignatureSkill,signatureSkillLineClear:(p,e,visible)=>visible(p,e.getHeadLocation()),system:{currentTick:1,runTimeout(){}},state:()=>state,notice:(_p,m)=>notices.push(m),isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>targets,visibleFrom:(_p,at)=>at.x!==2,hit:(_p,e)=>{hits.push(e.id);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(p,g);
  const expected=targets.filter(e=>e.location.x!==2&&signatureSkillContains(spec,origin,view,e.location)).slice(0,spec.targets).map(e=>e.id);
  assert.ok(expected.length,id);assert.deepEqual(hits,expected,id);assert.equal(state.m,200-g.cost);assert.equal(state.s,95);assert.ok(notices.some(x=>x.includes(spec.name)));
 }
});
test('all bow ultimate profiles execute target geometry and pay the actual cost',()=>{
 for(const id of BOW_SIGNATURE_IDS){const g=byId.get(id),spec=authoredUltimate(g),hits=[],d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle(){}};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:origin,selectedSlotIndex:0,getHeadLocation:()=>({...origin,y:81}),getViewDirection:()=>view,getGameMode:()=> 'survival',getEffect:()=>undefined,addEffect(){},playAnimation(){},playSound(){}};
  const targets=[[3,0],[8,1],[-2,0],[8,3],[11,0]].map(([x,z],i)=>({id:String(i),typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>(hits.push(String(i)),true),getEffect:()=>undefined,addEffect(){},applyKnockback(){}}));
  d.getEntities=()=>targets;const state={s:50,m:50},ctrl=setupCombatUltimate({system:{currentTick:10},notice(){},selected:()=>({typeId:`hakkai:${id}`}),visibleFrom:()=>true});
  const expected=targets.filter(e=>ultimateContains(spec,origin,view,e.location)).slice(0,6).map(e=>e.id);assert.ok(expected.length,id);assert.equal(ctrl.cast(p,state,g),true,id);assert.deepEqual(hits,expected,id);assert.deepEqual(state,{s:30,m:40});
 }
});
test('native arrow trail adds only bounded cosmetics, keeps arrow physics, and terminates',()=>{
 for(const id of BOW_SIGNATURE_IDS){const g=byId.get(id),spec=catalogBowSignature(g),jobs=[],particles=[],system={currentTick:0,runTimeout:f=>jobs.push(f)},d={id:'world',spawnParticle:(name,pos)=>particles.push([name,pos])};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,getGameMode:()=> 'survival',playAnimation(){}};
  const arrow={typeId:'minecraft:arrow',isValid:true,dimension:d,location:{x:1,y:81,z:0},getVelocity:()=>({x:1,y:0,z:0}),getComponent:()=>({owner:p}),applyDamage:()=>assert.fail('must not damage arrow'),applyImpulse:()=>assert.fail('must not steer arrow')};
  const item=`hakkai:${id}`,ctrl=setupBowTrail({system,gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>({s:30})});ctrl.spawned(arrow);jobs.shift()();
  for(let i=0;i<5;i++){system.currentTick++;jobs.shift()();}
  assert.equal(particles.filter(([x])=>x==='hakkai:wind_trace').length,6,id);
  const accent=particles.filter(([x])=>x===spec.trail.particle);assert.equal(accent.length,Math.ceil(6/spec.trail.interval),id);
  for(const [,v] of accent)assert.ok(Math.hypot(v.x-1,v.y-81,v.z)<=spec.trail.radius+1e-8,id);
  arrow.isValid=false;jobs.shift()();assert.equal(jobs.length,0,id);
 }
});
test('bow trails stop on explicit clear, dimension change or an invalid/stationary arrow',()=>{
 for(const mode of ['clear','dimension','invalid','stationary']){const g=byId.get('gear_082'),jobs=[],particles=[],system={runTimeout:f=>jobs.push(f)},d={id:'world',spawnParticle:id=>particles.push(id)};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,getGameMode:()=> 'survival',playAnimation(){}};let velocity={x:1,y:0,z:0};
  const arrow={typeId:'minecraft:arrow',isValid:true,dimension:d,location:{x:0,y:80,z:0},getVelocity:()=>velocity,getComponent:()=>({owner:p})},item='hakkai:gear_082';
  const ctrl=setupBowTrail({system,gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>({s:30})});ctrl.spawned(arrow);jobs.shift()();const n=particles.length;
  if(mode==='clear')ctrl.clear(p.id);if(mode==='dimension')p.dimension={id:'other'};if(mode==='invalid')arrow.isValid=false;if(mode==='stationary')velocity={x:0,y:0,z:0};
  jobs.shift()();assert.equal(jobs.length,0,mode);assert.equal(particles.length,n,mode);
 }
});
test('a bow skill with insufficient mana cannot attack, display its outline, or set cooldown',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const id of BOW_SIGNATURE_IDS){const g=byId.get(id),state={s:100,m:g.cost-1,cd:new Map()},hits=[],particles=[],d={spawnParticle:(...v)=>particles.push(v)},p={id:'p',isValid:true,dimension:d,location:origin,getViewDirection:()=>view};
  const ctx={catalogSignatureSkill,signatureSkillContains,showSignatureSkill,signatureSkillLineClear:(p,e,visible)=>visible(p,e.getHeadLocation()),system:{currentTick:1},state:()=>state,notice(){},isCreative:()=>false,hit:(...v)=>hits.push(v)};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(p,g);assert.equal(state.m,g.cost-1,id);assert.equal(state.s,100,id);assert.equal(state.cd.size,0,id);assert.equal(hits.length,0,id);assert.equal(particles.length,0,id);
 }
});
test('at most four arrows per player have trails and every trail has a finite lifetime',()=>{
 const g=byId.get('gear_082'),jobs=[],particles=[],system={runTimeout:f=>jobs.push(f)},d={id:'world',spawnParticle:id=>particles.push(id)},p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,getGameMode:()=> 'survival',playAnimation(){}};
 const arrow=()=>({typeId:'minecraft:arrow',isValid:true,dimension:d,location:{x:0,y:80,z:0},getVelocity:()=>({x:1,y:0,z:0}),getComponent:()=>({owner:p})});
 const ctrl=setupBowTrail({system,gear:new Map([['hakkai:gear_082',g]]),selected:()=>({typeId:'hakkai:gear_082'}),state:()=>({s:30})});
 for(let i=0;i<5;i++)ctrl.spawned(arrow());for(let i=0;i<5;i++)jobs.shift()();
 assert.equal(particles.filter(x=>x==='hakkai:wind_trace').length,4);assert.equal(jobs.length,4);
 let calls=0;while(jobs.length&&calls++<1000)jobs.shift()();assert.equal(jobs.length,0);assert.equal(particles.filter(x=>x==='hakkai:wind_trace').length,400);
 ctrl.spawned(arrow());jobs.shift()();assert.equal(jobs.length,1,'capacity is released');
});
