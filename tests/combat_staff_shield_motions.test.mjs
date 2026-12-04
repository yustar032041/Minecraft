// Mock runtime and resource wiring; this does not render in a Bedrock client.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {EquipmentSlot,EntityDamageCause} from '@minecraft/server';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {staffShieldMotionProfile,staffShieldMotionId} from '../addons/hakkai/BehaviorPack/scripts/combat_staff_shield_motions.js';
import {weaponMotionId,playWeaponMotion} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_motion.js';
import {setupWeaponTrace} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupCustomShield} from '../addons/hakkai/BehaviorPack/scripts/custom_shield.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
const all=catalog.filter(g=>['杖','盾'].includes(g.kind)),staff=all.filter(g=>g.kind==='杖'),shields=all.filter(g=>g.kind==='盾');
const clips=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/staff_shield_series.animation.json','utf8')).animations,main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const castCode=main.slice(main.indexOf('function cast(p,g,charged=false){'),main.indexOf('function castElement('));
function fixture(g){
 const anim=[],hits=[],jobs=[],particles=[],allies=[],equips={},s={s:100,m:200,cd:new Map()},system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};let held=`hakkai:${g.id}`;
 const d={id:'world',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],getBlockFromRay:()=>undefined,getPlayers:()=>[{addEffect:id=>allies.push(id)}],spawnParticle:id=>particles.push(id)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,isSwimming:false,selectedSlotIndex:0,dimension:d,location:{x:0,y:80,z:0},getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getGameMode:()=> 'survival',getComponent:()=>({getEquipment:slot=>equips[slot]}),getEffect:()=>undefined,addEffect(){},playAnimation:id=>anim.push(id),playSound(){}};
 const enemy={id:'enemy',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:1,y:80,z:0},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),getEffect:()=>undefined,addEffect(){},applyDamage:n=>(hits.push(n),true),applyKnockback(){}};d.getEntities=()=>[enemy];
 const selected=()=>({typeId:held}),gear=new Map([[held,g]]),advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
 const ctx={catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,playWeaponMotion,system,state:()=>s,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[enemy],visibleFrom:()=>true,hit:()=>{hits.push(1);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
 vm.createContext(ctx);vm.runInContext(castCode,ctx);
 return {g,anim,hits,jobs,particles,allies,equips,s,system,p,d,enemy,selected,gear,advance,ctx,swap:()=>held='minecraft:stick'};
}
test('24 weapons resolve to ten independent series with five distinct attack and technique motions',()=>{
 assert.equal(all.length,24);assert.equal(Object.keys(clips).length,60);const keys=new Set(),motionSets=new Map(),guardSets=new Map();
 for(const g of all){const p=staffShieldMotionProfile(g);assert.ok(p,g.id);const key=g.kind+':'+p.key;keys.add(key);
  assert.equal(staffShieldMotionProfile({...g,rank:4}),undefined);assert.equal(staffShieldMotionProfile({...g,modifier:-1}),undefined);assert.equal(staffShieldMotionProfile({...g,kind:'弓'}),undefined);
  const motions=[];for(const [phase,variant] of [['attack',0],['attack',1],['skill',0],['charged',0],['ultimate',0]]){const id=staffShieldMotionId(g,phase,variant),clip=clips[id];assert.ok(clip,id);assert.equal(weaponMotionId(g,phase,variant),id);motions.push(JSON.stringify(clip.bones));
   for(const b of Object.values(clip.bones)){assert.deepEqual(Object.entries(b.rotation).find(([t])=>Number(t)===clip.animation_length)?.[1],[0,0,0]);if(phase==='attack')assert.ok(Object.keys(b.rotation).some(t=>Number(t)===.2));else assert.notDeepEqual(b.rotation['0.0'],[0,0,0]);}
  }assert.equal(new Set(motions).size,5);motionSets.set(key,JSON.stringify(motions));
  if(g.prev)assert.equal(staffShieldMotionProfile(g),staffShieldMotionProfile(all.find(x=>x.id===g.prev)));
  if(g.kind==='盾'){const a=clips[staffShieldMotionId(g,'guard_main')],b=clips[staffShieldMotionId(g,'guard_off')];assert.deepEqual(Object.keys(a.bones),['rightarm']);assert.deepEqual(Object.keys(b.bones),['leftarm']);guardSets.set(key,JSON.stringify([a,b]));}else assert.equal(staffShieldMotionId(g,'guard_main'),undefined);
 }
 assert.equal(keys.size,10);assert.equal(new Set(motionSets.values()).size,10);assert.equal(new Set(guardSets.values()).size,5);
});
test('each staff and shield uses both authored swing motions and its existing checked hit path',()=>{
 for(const g of all){const f=fixture(g);if(g.kind==='杖')f.d.getEntitiesFromRay=()=>[{entity:f.enemy,distance:1}];const ctrl=setupWeaponTrace({system:f.system,gear:f.gear,selected:f.selected,state:()=>f.s,visibleFrom:()=>true});const e={player:f.p,heldItemStack:{typeId:`hakkai:${g.id}`},swingSource:'Attack'};
  f.system.currentTick=10;assert.equal(ctrl.swing(e),true,g.id);assert.equal(f.anim[0],staffShieldMotionId(g,'attack',0));f.advance(13);assert.equal(f.hits.length,0);f.advance(14);assert.equal(f.hits.length,1,g.id);
  f.system.currentTick=30;assert.equal(ctrl.swing(e),true,g.id);assert.equal(f.anim.at(-1),staffShieldMotionId(g,'attack',1));
 }
});
test('all ordinary/charged skills and ultimates use correct series poses, effects and original costs',()=>{
 for(const g of all)for(const charged of [false,true]){const f=fixture(g);f.system.currentTick=10;f.ctx.cast(f.p,g,charged);assert.equal(f.anim.at(-1),staffShieldMotionId(g,charged?'charged':'skill'),g.id);assert.equal(f.s.m,200-g.cost-(charged?3:0));assert.equal(f.s.s,charged?93:95);assert.equal(f.hits.length,1);if(g.kind==='盾')assert.deepEqual(f.allies,['resistance']);}
 for(const g of all){const f=fixture(g),ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:f.selected});f.system.currentTick=10;assert.equal(ctrl.cast(f.p,{s:19,m:200},g),false);assert.deepEqual(f.anim,[]);assert.equal(ctrl.cast(f.p,f.s,g),true,g.id);assert.deepEqual(f.anim,[staffShieldMotionId(g,'ultimate')]);assert.equal(f.s.s,80);assert.equal(f.s.m,190);assert.equal(f.hits.length,1);}
});
// Extract the real production initialization, including its hand/animation
// selection and menu/pending guard; mock only dependencies around it.
function wiredShield(f,options={}){
 const start=main.indexOf("const customShield=gate('combat',()=>setupCustomShield("),end=main.indexOf('const gear=new Map',start);
 assert.ok(start>=0&&end>start);const code=main.slice(start,end).replace('const customShield=', 'globalThis.customShield=');
 const ctx={gate:(_feature,setup)=>setup(),setupCustomShield,catalog,isHoldingWarGun:()=>false,shieldWear:{prepare:()=>options.prepare!==false},state:()=>f.s,handTiming:options.pending?{pending:()=>true}:undefined,gear:f.gear,playWeaponMotion,EquipmentSlot};vm.createContext(ctx);vm.runInContext(code,ctx);return ctx.customShield;
}
test('shield raise animation uses the real held side once, without altering 5-tick guard or cooldown',()=>{
 for(const g of shields)for(const slot of [EquipmentSlot.Mainhand,EquipmentSlot.Offhand]){const f=fixture(g);f.p.isSneaking=true;f.equips[slot]={typeId:`hakkai:${g.id}`};const ctrl=wiredShield(f),source={cause:EntityDamageCause.entityAttack,damagingEntity:f.enemy};ctrl.tick(f.p,0);assert.deepEqual(f.anim,[staffShieldMotionId(g,slot===EquipmentSlot.Offhand?'guard_off':'guard_main')],g.id);assert.equal(ctrl.blocks(f.p,source,4),false);assert.equal(ctrl.blocks(f.p,source,5),true);ctrl.tick(f.p,6);assert.equal(f.anim.length,1);f.p.isSneaking=false;ctrl.tick(f.p,7);assert.equal(ctrl.blocks(f.p,source,8),false);f.p.isSneaking=true;ctrl.tick(f.p,9);assert.equal(f.anim.length,2);
 }
});
test('offhand wins when both shields are held; menu/pending, prepare failure and animation errors cannot break blocking',()=>{
 const g=shields[0],other=shields[1];for(const scenario of ['both','busy','menu','pending','prepare','throw']){
  const f=fixture(g);f.p.isSneaking=true;f.equips[EquipmentSlot.Offhand]={typeId:`hakkai:${g.id}`};if(scenario==='both')f.equips[EquipmentSlot.Mainhand]={typeId:`hakkai:${other.id}`};if(scenario==='busy')f.s.busy=true;if(scenario==='menu')f.s.menu=true;if(scenario==='throw')f.p.playAnimation=()=>{throw Error('no API')};const ctrl=wiredShield(f,{prepare:scenario!=='prepare',pending:scenario==='pending'}),source={cause:EntityDamageCause.entityAttack,damagingEntity:f.enemy};ctrl.tick(f.p,0);assert.equal(ctrl.blocks(f.p,source,5),scenario!=='prepare',scenario);assert.equal(f.anim.length,scenario==='both'?1:0,scenario);if(scenario==='both')assert.equal(f.anim[0],staffShieldMotionId(g,'guard_off'));
 }
});
test('axe-disabled shields do not replay a raise pose on swap and cannot bypass cooldown',()=>{
 const g=shields[0],f=fixture(g);f.p.isSneaking=true;f.equips[EquipmentSlot.Offhand]={typeId:`hakkai:${g.id}`};const ctrl=wiredShield(f),axe={...f.enemy,getComponent:()=>({getEquipment:()=>({typeId:'minecraft:iron_axe'})})},source={cause:EntityDamageCause.entityAttack,damagingEntity:axe};
 ctrl.tick(f.p,0);assert.equal(ctrl.blocks(f.p,source,5),true);assert.equal(ctrl.recordBlock(f.p,source,5),true);f.p.isSneaking=false;ctrl.tick(f.p,6);f.p.isSneaking=true;ctrl.tick(f.p,7);assert.equal(f.anim.length,1);assert.equal(ctrl.blocks(f.p,source,104),false);assert.equal(ctrl.blocks(f.p,source,105),true);
});
