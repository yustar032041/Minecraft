import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {catalogStaffShieldSignature,STAFF_SHIELD_SIGNATURE_IDS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_staff_shield_signatures.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_catalog_signatures.js';
import {authoredUltimate,ultimateContains} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate_authored.js';
import {setupWeaponTrace} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupCombatUltimate} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate.js';
const byId=new Map(catalog.map(g=>[g.id,g])),origin={x:0,y:80,z:0},view={x:1,y:0,z:0};
function target(id,x,z=0,type='minecraft:zombie',d){return {id,typeId:type,isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>type==='minecraft:zombie'}),applyDamage(){return true;},getEffect:()=>undefined,addEffect(){},applyKnockback(){}};}
function player(d){return {id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{...origin},selectedSlotIndex:0,getHeadLocation:()=>({...origin,y:81}),getViewDirection:()=>view,getGameMode:()=> 'survival',getEffect:()=>undefined,playAnimation(){},playSound(){},addEffect(){}};}
test('all staff and shields have valid per-ID profiles and increasing tier range',()=>{
 const weapons=catalog.filter(g=>['杖','盾'].includes(g.kind));assert.equal(weapons.length,24);assert.deepEqual(new Set(STAFF_SHIELD_SIGNATURE_IDS),new Set(weapons.map(g=>g.id)));
 const names=new Set(),ults=new Set();
 for(const g of weapons){const p=catalogStaffShieldSignature(g),s=catalogSignatureSkill(g),u=authoredUltimate(g);assert.ok(p&&s&&u,g.id);
  assert.ok(fs.existsSync(`Hakkai_v7.1.0/ResourcePack/particles/${p.trace.particle.slice(7)}.json`),g.id);
  assert.ok(p.trace.range>=3&&p.trace.range<=16);assert.ok(s.targets>=2&&s.targets<=6);assert.ok(s.range<=10&&u.range<=15);
  if(g.kind==='盾')assert.ok(p.trace.cone>=.4&&p.trace.cone<.9);if(g.prev){assert.ok(p.trace.range>catalogStaffShieldSignature(byId.get(g.prev)).trace.range,g.id);assert.ok(u.range>authoredUltimate(byId.get(g.prev)).range,g.id);}
  assert.equal(catalogStaffShieldSignature({...g,kind:'弓'}),undefined);assert.equal(catalogStaffShieldSignature({...g,a:-1}),undefined);assert.equal(catalogStaffShieldSignature({...g,rank:99}),undefined);
  names.add(s.name);ults.add(u.name);
 }assert.equal(names.size,24);assert.equal(ults.size,24);
});
test('staff shots honor per-ID range, stop at walls and friends, and stop after equipment changes',()=>{
 for(const id of STAFF_SHIELD_SIGNATURE_IDS.filter(id=>byId.get(id).kind==='杖'))for(const mode of ['range','enemy','friend','wall','unloaded','swap']){
  const g=byId.get(id),spec=catalogStaffShieldSignature(g),jobs=[],particles=[],hits=[],d={id:'world',spawnParticle:(id,pos)=>particles.push({id,pos}),isChunkLoaded:()=>mode!=='unloaded',getBlockFromRay:()=>mode==='wall'?{block:{location:{x:1,y:81,z:0}},faceLocation:{x:0,y:0,z:0}}:undefined};
  const p=player(d),enemy=target('enemy',1,0,'minecraft:zombie',d),friend=target('friend',.5,0,'minecraft:cow',d);enemy.applyDamage=()=>(hits.push(enemy.id),true);
  d.getEntitiesFromRay=()=>mode==='enemy'?[{entity:enemy,distance:1}]:mode==='friend'?[{entity:friend,distance:.5},{entity:enemy,distance:1}]:[];
  let held=`hakkai:${id}`;const ctrl=setupWeaponTrace({system:{currentTick:10,runTimeout:f=>jobs.push(f)},gear:new Map([[held,g]]),selected:()=>({typeId:held}),state:()=>({s:30}),visibleFrom:()=>true});
  assert.equal(ctrl.swing({player:p,heldItemStack:{typeId:held},swingSource:'Attack'}),true,id);if(mode==='swap')held='minecraft:stick';let n=0;while(jobs.length&&n++<30)jobs.shift()();assert.equal(jobs.length,0);
  assert.deepEqual(hits,mode==='enemy'?['enemy']:[],`${id} ${mode}`);
  if(mode==='range'){const end=particles.filter(x=>x.id===spec.trace.particle);assert.ok(end.length,id);assert.ok(particles.filter(x=>x.id==='hakkai:wind_trace').every(x=>x.pos.x<=spec.trace.range+1e-6),id);assert.ok(particles.some(x=>x.id==='hakkai:wind_trace'&&x.pos.x>spec.trace.range-2.5),id);}
 }
});
test('shield swings use their specified range and arc without changing shield guard',()=>{
 for(const id of STAFF_SHIELD_SIGNATURE_IDS.filter(id=>byId.get(id).kind==='盾')){const g=byId.get(id),spec=catalogStaffShieldSignature(g),jobs=[],hits=[],particles=[],d={id:'world',spawnParticle:(x)=>particles.push(x),isChunkLoaded:()=>true,getEntitiesFromRay:()=>[]},p=player(d);
  const a=target('inside',spec.trace.range-.1,0,'minecraft:zombie',d),b=target('outside',spec.trace.range+.1,0,'minecraft:zombie',d),c=target('side',Math.cos(Math.acos(spec.trace.cone)+.05)*2,Math.sin(Math.acos(spec.trace.cone)+.05)*2,'minecraft:zombie',d);
  for(const e of [a,b,c])e.applyDamage=()=>(hits.push(e.id),true);d.getEntities=()=>[a,b,c];const item=`hakkai:${id}`,ctrl=setupWeaponTrace({system:{currentTick:10,runTimeout:f=>jobs.push(f)},gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>({s:30}),visibleFrom:()=>true});
  assert.equal(ctrl.swing({player:p,heldItemStack:{typeId:item},swingSource:'Attack'}),true,id);jobs.shift()();assert.deepEqual(hits,['inside'],id);assert.ok(particles.includes(spec.trace.particle),id);
 }
});
test('all paid staff and shield skills use their own geometry, safety and costs',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const id of STAFF_SHIELD_SIGNATURE_IDS){const g=byId.get(id),spec=catalogSignatureSkill(g),hits=[],notices=[],state={m:200,s:100,cd:new Map()},allyEffects=[],d={id:'world',spawnParticle(){},isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],getPlayers:()=>[{addEffect:(...a)=>allyEffects.push(a)}]},p=player(d);
  const targets=[[2,0],[2,1],[3,-1],[4,2],[-2,0],[0,3],[2,2],[4,0]].map(([x,z],i)=>target(String(i),x,z,'minecraft:zombie',d));
  const ctx={catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:{currentTick:1,runTimeout(){}},state:()=>state,notice:(_p,m)=>notices.push(m),isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>targets,visibleFrom:(_p,at)=>at.x!==4,hit:(_p,e)=>{hits.push(e.id);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(p,g);const expected=targets.filter(e=>e.location.x!==4&&signatureSkillContains(spec,origin,view,e.location)).slice(0,spec.targets).map(e=>e.id);
  assert.ok(expected.length,id);assert.deepEqual(hits,expected,id);assert.equal(state.m,200-g.cost,id);assert.equal(state.s,95,id);assert.ok(notices.some(x=>x.includes(spec.name)),id);if(g.kind==='盾')assert.equal(allyEffects[0][0],'resistance');
 }
});
test('all staff and shield ultimates execute geometry and pay their normal costs',()=>{
 for(const id of STAFF_SHIELD_SIGNATURE_IDS){const g=byId.get(id),spec=authoredUltimate(g),hits=[],d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle(){}},p=player(d);
  const targets=[[2,0],[3,1],[-2,0],[4,2],[8,0]].map(([x,z],i)=>target(String(i),x,z,'minecraft:zombie',d));for(const e of targets)e.applyDamage=()=>(hits.push(e.id),true);d.getEntities=()=>targets;
  const state={s:50,m:50},ctrl=setupCombatUltimate({system:{currentTick:10},notice(){},selected:()=>({typeId:`hakkai:${id}`}),visibleFrom:()=>true});
  const expected=targets.filter(e=>ultimateContains(spec,origin,view,e.location)).slice(0,6).map(e=>e.id);assert.ok(expected.length,id);assert.equal(ctrl.cast(p,state,g),true,id);assert.deepEqual(hits,expected,id);assert.deepEqual(state,{s:30,m:40});
 }
});
test('signature skill rays fail closed at walls, unloaded chunks and allies',()=>{
 const d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[]},p=player(d),enemy=target('enemy',4,0,'minecraft:zombie',d),friend=target('friend',2,0,'minecraft:cow',d),clear=()=>true;
 assert.equal(signatureSkillLineClear(p,enemy,clear),true);assert.equal(signatureSkillLineClear(p,enemy,()=>false),false);
 d.getEntitiesFromRay=()=>[{entity:friend,distance:2}];assert.equal(signatureSkillLineClear(p,enemy,clear),false);
 d.getEntitiesFromRay=()=>[{entity:friend,distance:6}];assert.equal(signatureSkillLineClear(p,enemy,clear),true);
 d.getEntitiesFromRay=()=>[{entity:friend}];assert.equal(signatureSkillLineClear(p,enemy,clear),false);
 d.getEntitiesFromRay=()=>[];d.isChunkLoaded=()=>false;assert.equal(signatureSkillLineClear(p,enemy,clear),false);
 d.isChunkLoaded=()=>true;d.getEntitiesFromRay=()=>{throw Error('API failure')};assert.equal(signatureSkillLineClear(p,enemy,clear),false);
});
test('real signature cast rechecks allies and target validity after each hit',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement(')),g=byId.get('gear_150');
 for(const scenario of ['ally','moved','invalid']){
  const state={m:100,s:100,cd:new Map()},hits=[],d={id:'world',spawnParticle(){},isChunkLoaded:()=>true,getPlayers:()=>[],getEntitiesFromRay:()=>[]},p=player(d),a=target('first',2,0,'minecraft:zombie',d),b=target('second',3,0,'minecraft:zombie',d),friend=target('friend',1,0,'minecraft:cow',d);
  const ctx={catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:{currentTick:1,runTimeout(){}},state:()=>state,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[a,b],visibleFrom:()=>true,hit:(_p,e)=>{hits.push(e.id);if(scenario==='ally')d.getEntitiesFromRay=()=>[{entity:friend,distance:1}];if(scenario==='moved')b.location.x=30;if(scenario==='invalid')b.isValid=false;return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(p,g);assert.deepEqual(hits,['first'],scenario);
 }
});
test('staff and shield skills cannot spend or hit with insufficient mana',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const id of STAFF_SHIELD_SIGNATURE_IDS){const g=byId.get(id),s={m:g.cost-1,s:100,cd:new Map()},hits=[],particles=[],d={id:'world',spawnParticle:x=>particles.push(x)},p=player(d);
  const ctx={catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:{currentTick:1},state:()=>s,notice(){},isCreative:()=>false,hit:(...x)=>hits.push(x)};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(p,g);assert.equal(s.m,g.cost-1,id);assert.equal(s.s,100,id);assert.equal(s.cd.size,0,id);assert.equal(hits.length,0,id);assert.equal(particles.length,0,id);
 }
});
test('signature area outlines have bounded particle counts and match the targeting shape',()=>{
 for(const id of STAFF_SHIELD_SIGNATURE_IDS){const spec=catalogSignatureSkill(byId.get(id)),out=[],p={location:origin,dimension:{spawnParticle:(type,pos)=>out.push({type,pos})}};
  showSignatureSkill(p,spec,view);assert.ok(out.length>=18&&out.length<=36,id);
  for(const {pos} of out){const at={...pos,y:origin.y},r=Math.hypot(pos.x-origin.x,pos.z-origin.z);assert.ok(signatureSkillContains(spec,origin,view,at)||Math.abs(r-(spec.inner??-1))<1e-8,id);}
 }
});
