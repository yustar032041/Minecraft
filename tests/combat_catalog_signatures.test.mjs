import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {handcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted.js';
import {setupHandcraftedTiming} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_timing.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';
import {setupActionCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_action.js';
import {moveTraits,traitTargetBonus} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
// 技の特徴「呼吸」は命中した技ごとにスタミナを4戻す。
const refundGain=(g,upto=3)=>[1,2,3].filter(st=>st<=upto&&tuneTraits(g,st,moveTraits(tuneStage(g,st,authoredMove(g,st)),g,st)).includes('refund')).length*4;
const stageCosts=(g,upto=3)=>[1,2,3].filter(st=>st<=upto).reduce((a,st)=>a+actionStageCost(g,st),0);
import {tuneStage,tuneTraits,actionStageCost} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js';
import {actionManaCost} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_mana.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {weaponChoreography} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_choreography.js';
import {authoredUltimate,ultimateContains} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate_authored.js';
import {CATALOG_SIGNATURE_IDS,catalogSignatureSkill,signatureSkillContains,showSignatureSkill} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
const byId=new Map(catalog.map(g=>[g.id,g])),origin={x:0,y:80,z:0},view={x:1,y:0,z:0};
test('59 explicit weapons have individual named combos, skills, ultimates and movement',()=>{
 assert.equal(CATALOG_SIGNATURE_IDS.length,59);
 const upgraded=catalog.filter(g=>['剣','斧','槍','ハンマー','扇'].includes(g.kind));
 assert.deepEqual(new Set(CATALOG_SIGNATURE_IDS),new Set(upgraded.map(g=>g.id)),'all melee catalog weapons have an authored profile');
 for(const id of CATALOG_SIGNATURE_IDS){const g=byId.get(id),base=byId.get(g.prev),skill=catalogSignatureSkill(g),ultimate=authoredUltimate(g);
  assert.ok(skill&&ultimate);if(base)assert.notEqual(ultimate.name,authoredUltimate(base).name);
  for(let n=1;n<=3;n++){const x=authoredMove(g,n);if(base&&(!handcraftedCombat(g)||handcraftedCombat(g)!==handcraftedCombat(base)))assert.notEqual(x.name,authoredMove(base,n).name);assert.ok(x.individualAnimation&&weaponChoreography(g,n));}
  assert.equal(catalogSignatureSkill({...g,rank:g.rank===3?2:3}),undefined);
 }
 assert.equal(authoredMove(byId.get('gear_176'),3).shape,'cross');assert.equal(authoredMove(byId.get('gear_165'),2).shape,'cleave');
 assert.equal(ultimateContains(authoredUltimate(byId.get('gear_167')),origin,view,{x:-3,y:80,z:0}),true);
 assert.equal(ultimateContains(authoredUltimate(byId.get('gear_165')),origin,view,{x:-3,y:80,z:0}),false);
});
test('real skill cast uses each signature geometry, line of sight, costs and target cap',()=>{
 const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=source.slice(source.indexOf('function cast(p,g,charged=false){'),source.indexOf('function castElement('));
 for(const id of CATALOG_SIGNATURE_IDS){
  const g=byId.get(id),hits=[],notices=[],particles=[],state={m:200,s:100,cd:new Map()},d={id:'world',spawnParticle:(...v)=>particles.push(v)};
  const p={id:'p',isValid:true,dimension:d,location:origin,getViewDirection:()=>view,playAnimation(){},playSound(){},addEffect(){}};
  const positions=[[2,0],[2,1],[3,-1],[4,2],[-2,0],[-3,0],[0,3],[0,-3],[2,2],[4,0]];
  const targets=positions.map(([x,z],i)=>({id:String(i),isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}}}));
  const blocked=targets[0],skill=catalogSignatureSkill(g);
  const context={catalogSignatureSkill,signatureSkillContains,showSignatureSkill,signatureSkillLineClear:(p,e,visible)=>visible(p,e.getHeadLocation()),system:{currentTick:1,runTimeout(){}},state:()=>state,notice:(_p,m)=>notices.push(m),isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>targets,visibleFrom:(_p,at)=>!(at.x===blocked.location.x&&at.z===blocked.location.z),hit:(_p,e)=>{hits.push(e.id);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(context);vm.runInContext(code,context);context.cast(p,g);
  const expected=targets.filter(e=>e!==blocked&&signatureSkillContains(skill,origin,view,e.location)).slice(0,skill.targets).map(e=>e.id);
  assert.deepEqual(hits,expected,id);assert.ok(expected.length,id);assert.equal(state.m,200-g.cost);assert.equal(state.s,95);assert.ok(notices.some(m=>m.includes(skill.name)),id);assert.ok(particles.length>=18,id+' outline');
 }
});
test('signature particle outlines follow each bounded skill area',async()=>{
 const {showSignatureSkill}=await import('../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js');
 for(const id of CATALOG_SIGNATURE_IDS){
  const g=byId.get(id),spec=catalogSignatureSkill(g),particles=[],p={location:origin,dimension:{spawnParticle:(type,pos)=>particles.push({type,pos})}};
  showSignatureSkill(p,spec,view);assert.ok(particles.length>=18&&particles.length<=36,id);
  for(const {type,pos} of particles){
   assert.ok(['hakkai:wind_burst',spec.particle].includes(type));assert.ok(fs.existsSync(`addons/hakkai/ResourcePack/particles/${type.slice(7)}.json`));
   const r=Math.hypot(pos.x-origin.x,pos.z-origin.z);assert.ok(r<=spec.range+1e-8,id);
   assert.ok(signatureSkillContains(spec,origin,view,pos)||Math.abs(r-(spec.inner??-1))<1e-8,`${id}: outline outside targeting area`);
  }
  particles.length=0;showSignatureSkill(p,spec,{x:0,z:0});assert.equal(particles.length,0);
 }
});
test('all 59 signature combos execute three paid stages with their generated animation and real hit geometry',()=>{
 const windups={'剣':4,'斧':6,'槍':5,'ハンマー':7,'扇':4},recoveries={'剣':11,'斧':15,'槍':13,'ハンマー':17,'扇':12};
 for(const id of CATALOG_SIGNATURE_IDS){
  const g=byId.get(id),item=`hakkai:${id}`,jobs=[],hits=[],animations=[],impulses=[],particles=[];
  const system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};
  const d={id:'world',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),getEntitiesFromRay:()=>[],spawnParticle:id=>particles.push(id)};
  const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,dimension:d,location:{x:.5,y:80,z:.5},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:()=>undefined,getHeadLocation:()=>({x:.5,y:81,z:.5}),getViewDirection:()=>view,inputInfo:{getMovementVector:()=>({x:0,y:0})},playAnimation:x=>animations.push(x),playSound(){},applyImpulse:x=>impulses.push(x)};
  const enemy=(eid,x)=>({id:eid,typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z:.5},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push([system.currentTick,eid,n]),true),getEffect:()=>undefined,addEffect(){},applyKnockback(){}});
  d.getEntities=()=>[enemy('front',2.5),enemy('back',-1.5)];
  const state={s:100,m:100},ctrl=setupActionCombat({system,gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>state,enabled:()=>true,visibleFrom:()=>true,report:(_,err)=>{throw err;}});
  const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
  let expectedMana=100;
  for(let stage=1;stage<=3;stage++){
   const m=tuneStage(g,stage,authoredMove(g,stage)),start=system.currentTick,first=m.windup??windups[g.kind],pulses=m.pulses??[0],recovery=Math.max(m.recovery??(recoveries[g.kind]+(stage===3?5:0)),first+Math.max(...pulses)+1),oldHits=hits.length;
   assert.equal(ctrl.swing({player:p,heldItemStack:{typeId:item},swingSource:'Attack'}),true,`${id}/${stage}`);
   expectedMana-=actionManaCost(g,stage);assert.equal(state.m,expectedMana);assert.equal(animations.at(-1),`animation.hakkai.${m.handAnimation??m.individualAnimation}`);
   advance(start+recovery);const stageHits=hits.slice(oldHits);assert.ok(stageHits.some(x=>x[1]==='front'),`${id}/${stage} hits front`);
   assert.equal(stageHits.some(x=>x[1]==='back'),[m.shape,...(m.pulseGeometry??[]).map(x=>x.shape)].some(shape=>['ring','spin'].includes(shape)),`${id}/${stage} real target shape`);
  }
  assert.ok(particles.includes(catalogSignatureSkill(g).particle),`${id} uses its attribute visual`);assert.equal(state.s,100-stageCosts(g)+refundGain(g));assert.equal(impulses.length,3,`${id} performs its three supported steps`);
 }
});
test('signature mana weapons refuse the first combo stage without mana',()=>{
 for(const id of CATALOG_SIGNATURE_IDS){const g=byId.get(id);if(!actionManaCost(g,1))continue;
  const item=`hakkai:${id}`,state={s:100,m:0},p={id:'p',typeId:'minecraft:player',isValid:true,getGameMode:()=> 'survival',getComponent:()=>undefined};
  const ctrl=setupActionCombat({system:{currentTick:0},gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>state,enabled:()=>true});
  assert.equal(ctrl.swing({player:p,heldItemStack:{typeId:item},swingSource:'Attack'}),false,id);assert.deepEqual(state,{s:100,m:0});
 }
});
test('all signature ultimates execute their selected hit geometry and resource payment',()=>{
 for(const id of CATALOG_SIGNATURE_IDS){
  const g=byId.get(id),spec=authoredUltimate(g),hits=[],animations=[],d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle(){}};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:origin,selectedSlotIndex:0,getHeadLocation:()=>({...origin,y:81}),getViewDirection:()=>view,getGameMode:()=> 'survival',getEffect:()=>undefined,addEffect(){},playAnimation:id=>animations.push(id),playSound(){}};
  const positions=[[2,0],[3,1],[-2,0],[0,3],[4,-2],[5,0],[0,-3]],targets=positions.map(([x,z],i)=>({id:String(i),typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>(hits.push(String(i)),true),getEffect:()=>undefined,addEffect(){},applyKnockback(){}}));
  d.getEntities=()=>targets;const state={s:50,m:50},jobs=[],system={currentTick:10,runTimeout:(f,delay)=>jobs.push({f,delay})},selected=()=>({typeId:`hakkai:${id}`});p.getComponent=()=>undefined;const handTiming=setupHandcraftedTiming({system,selected,state:()=>state}),ctrl=setupCombatUltimate({system,notice(){},selected,handTiming,visibleFrom:()=>true});
  const expected=targets.filter(e=>ultimateContains(spec,origin,view,e.location)).slice(0,6).map(e=>e.id);
  assert.ok(expected.length,id);assert.equal(ctrl.cast(p,state,g),true,id);if(jobs.length){assert.equal(hits.length,0,id);const impact=handcraftedCombat(g).ultimateImpact;assert.equal(jobs[0].delay,impact,id);system.currentTick+=impact;jobs.shift().f();}assert.deepEqual(hits,expected,id);
  assert.deepEqual(state,{s:30,m:40},id);assert.equal(animations.length,1,id);
 }
});
test('all 59 melee profiles differ in real combo mechanics as well as names',()=>{
 const skills=new Set(),ultimates=new Set(),combos=new Map();
 for(const id of CATALOG_SIGNATURE_IDS){const g=byId.get(id),skill=catalogSignatureSkill(g),ult=authoredUltimate(g);
  skills.add(skill.name);ultimates.add(ult.name);
  const key=JSON.stringify([1,2,3].map(stage=>{const m=authoredMove(g,stage);return [m.shape,m.reach,m.effect,m.push,m.pulses,m.backBonus];}));
  if(combos.has(key))assert.ok(handcraftedCombat(g)&&handcraftedCombat(g)===handcraftedCombat(combos.get(key)),`${id}: only tiers of the same series may share a combo`);else combos.set(key,g);
 }
 assert.equal(skills.size,59);assert.equal(ultimates.size,59);assert.ok(combos.size>=new Set(CATALOG_SIGNATURE_IDS.map(id=>handcraftedCombat(byId.get(id)))).size,'distinct combos across series');
});
