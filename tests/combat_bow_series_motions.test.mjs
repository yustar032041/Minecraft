// Verify the real dispatch, event ordering and data using mock Bedrock APIs.
// These tests cannot render first/third person or prove client synchronization.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {bowMotionProfile,bowMotionId} from '../addons/hakkai/BehaviorPack/scripts/combat_bow_motions.js';
import {weaponMotionId,playWeaponMotion} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_motion.js';
import {setupBowTrail} from '../addons/hakkai/BehaviorPack/scripts/combat_bow_trail.js';
import {setupWeaponTrace} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupCombatCharge} from '../addons/hakkai/BehaviorPack/scripts/combat_charge.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
const bows=catalog.filter(g=>g.kind==='弓'),clips=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/bow_series.animation.json','utf8')).animations;
const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),castCode=main.slice(main.indexOf('function cast(p,g,charged=false){'),main.indexOf('function castElement('));
function fixture(g){
 const animations=[],hits=[],particles=[],jobs=[],s={s:100,m:200,useTick:-100,cd:new Map()},system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay}),run:fn=>jobs.push({fn,at:system.currentTick+1})};let held=`hakkai:${g.id}`;
 const d={id:'d',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle:id=>particles.push(id)},p={id:'p',typeId:'minecraft:player',isValid:true,isSneaking:false,isOnGround:true,dimension:d,selectedSlotIndex:0,location:{x:0,y:0,z:0},getHeadLocation:()=>({x:0,y:1,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getGameMode:()=> 'survival',getEffect:()=>undefined,addEffect(){},playAnimation:id=>animations.push(id),playSound(){}};
 const enemy={id:'e',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:2,y:0,z:0},getHeadLocation(){return {...this.location,y:1}},getComponent:()=>({hasTypeFamily:()=>true}),getEffect:()=>undefined,addEffect(){},applyDamage:n=>(hits.push(n),true),applyKnockback(){}};d.getEntities=()=>[enemy];
 const selected=()=>({typeId:held}),gear=new Map([[held,g]]),advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
 const arrow={typeId:'minecraft:arrow',isValid:true,dimension:d,location:{x:1,y:1,z:0},getVelocity:()=>({x:1,y:0,z:0}),getComponent:()=>({owner:p}),applyImpulse:()=>assert.fail('no projectile steering'),applyDamage:()=>assert.fail('no projectile damage')};
 const trail=setupBowTrail({system,gear,selected,state:()=>s});
 const ctx={catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,playWeaponMotion,system,state:()=>s,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[enemy],visibleFrom:()=>true,hit:()=>{hits.push(1);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
 vm.createContext(ctx);vm.runInContext(castCode,ctx);const charge=setupCombatCharge({system,gear,selected,state:()=>s,cast:ctx.cast,tapMode:true});
 return {animations,hits,particles,jobs,s,system,p,d,enemy,selected,gear,advance,arrow,trail,ctx,charge,swap:()=>held='minecraft:stick'};
}
test('five bow series each have six distinct authored motions shared only within the correct tiers',()=>{
 assert.equal(bows.length,12);assert.equal(Object.keys(clips).length,30);const profiles=new Set(),all=new Set();
 for(const g of bows){const p=bowMotionProfile(g);assert.ok(p,g.id);profiles.add(p.key);assert.equal(bowMotionProfile({...g,rank:4}),undefined);assert.equal(bowMotionProfile({...g,modifier:-1}),undefined);assert.equal(bowMotionProfile({...g,kind:'剣'}),undefined);
  for(const [phase,variant] of [['attack',0],['attack',1],['shot',0],['skill',0],['charged',0],['ultimate',0]]){const id=bowMotionId(g,phase,variant);assert.equal(weaponMotionId(g,phase,variant),id);const a=clips[id];assert.ok(a,id);assert.ok(a.animation_length>0&&a.animation_length<=1);for(const bone of Object.values(a.bones)){const entries=Object.entries(bone.rotation);assert.equal(Number(entries[0][0]),0);assert.deepEqual(entries.find(([t])=>Number(t)===a.animation_length)?.[1],[0,0,0]);if(phase==='attack')assert.ok(Object.keys(bone.rotation).some(t=>Number(t)===.2),id);else assert.notDeepEqual(bone.rotation['0.0'],[0,0,0],id); }all.add(JSON.stringify(a.bones));}
  assert.equal(bowMotionId(g,'nonsense'),undefined);
 }
 assert.equal(profiles.size,5);assert.equal(all.size,30);
 for(const g of bows.filter(g=>g.rank>1))assert.equal(bowMotionProfile(g),bowMotionProfile(bows.find(x=>x.id===g.prev)));
 assert.equal(bowMotionProfile({kind:'弓',id:'gear_002',rank:1,a:2,modifier:0}),undefined);
});
test('each real native-arrow observer selects the series shot and never moves or damages the arrow',()=>{
 for(const g of bows){const f=fixture(g);f.system.currentTick=20;f.trail.spawned(f.arrow);f.advance(21);assert.deepEqual(f.animations,[bowMotionId(g,'shot')],g.id);assert.equal(f.hits.length,0);assert.ok(f.particles.includes('hakkai:wind_trace'));f.arrow.isValid=false;f.advance(22);}
});
test('normal and charged bow skills use their series motion with unchanged costs; charge needs a release',()=>{
 for(const g of bows){const f=fixture(g);f.system.currentTick=10;f.ctx.cast(f.p,g);assert.equal(f.animations.at(-1),bowMotionId(g,'skill'),g.id);assert.equal(f.s.m,200-g.cost);assert.equal(f.s.s,95);assert.equal(f.hits.length,1);
  const h=fixture(g);h.p.isSneaking=true;h.system.currentTick=10;h.charge.start(h.p,{typeId:`hakkai:${g.id}`});h.system.currentTick=17;assert.equal(h.charge.release(h.p,{typeId:`hakkai:${g.id}`}),false);assert.deepEqual(h.animations,[]);
  h.system.currentTick=20;h.charge.start(h.p,{typeId:`hakkai:${g.id}`});h.system.currentTick=28;assert.equal(h.charge.release(h.p,{typeId:`hakkai:${g.id}`}),true);assert.deepEqual(h.animations,[bowMotionId(g,'charged')]);assert.equal(h.s.m,200-g.cost-3);assert.equal(h.s.s,93);assert.equal(h.hits.length,1);assert.equal(h.charge.release(h.p,{typeId:`hakkai:${g.id}`}),false);
  h.trail.spawned(h.arrow);h.advance(29);assert.deepEqual(h.animations,[bowMotionId(g,'charged')],'shot does not overwrite the paid skill');assert.ok(h.particles.includes('hakkai:wind_trace'));
 }
});
test('each bow ultimate plays its series motion only on success and preserves resource costs',()=>{
 for(const g of bows){const f=fixture(g),ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:f.selected});f.system.currentTick=10;assert.equal(ctrl.cast(f.p,{s:19,m:100},g),false);assert.deepEqual(f.animations,[]);assert.equal(ctrl.cast(f.p,f.s,g),true,g.id);assert.deepEqual(f.animations,[bowMotionId(g,'ultimate')]);assert.equal(f.s.s,80);assert.equal(f.s.m,190);assert.equal(f.hits.length,1);}
});
test('aborted charges or unknown bow metadata cannot play an authored action',()=>{
 for(const g of bows){const f=fixture(g);f.p.isSneaking=true;f.charge.start(f.p,{typeId:`hakkai:${g.id}`});f.system.currentTick=8;f.swap();assert.equal(f.charge.release(f.p,{typeId:`hakkai:${g.id}`}),false);assert.deepEqual(f.animations,[]);assert.equal(f.s.m,200);}
 assert.equal(bowMotionId({id:'minecraft:bow',kind:'弓',rank:1,a:2,modifier:6},'shot'),undefined);
});

test('real bow swings alternate their two series-specific poses without changing trace damage',()=>{
 for(const g of bows){const f=fixture(g),ctrl=setupWeaponTrace({system:f.system,gear:f.gear,selected:f.selected,state:()=>f.s,visibleFrom:()=>true});const e={player:f.p,heldItemStack:{typeId:`hakkai:${g.id}`},swingSource:'Attack'};
  f.system.currentTick=10;assert.equal(ctrl.swing(e),true,g.id);assert.equal(f.animations.at(-1),bowMotionId(g,'attack',0));f.advance(13);assert.equal(f.hits.length,0,g.id);f.advance(14);assert.equal(f.hits.length,1,g.id);
  f.system.currentTick=30;assert.equal(ctrl.swing(e),true,g.id);assert.equal(f.animations.at(-1),bowMotionId(g,'attack',1));
 }
});
