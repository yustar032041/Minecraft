// Static resource checks and simulated script events, not client rendering.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {setupHandcraftedTiming} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_timing.js';
import {handcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {setupCombatGuard} from '../addons/hakkai/BehaviorPack/scripts/combat_guard.js';
import {setupActionCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_action.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
import {withEditionDefaults} from './edition_ctx.mjs';
const g=catalog.find(x=>x.id==='gear_016'),hand=handcraftedCombat(g),animations=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted.animation.json','utf8')).animations;
function fixture(){
 const jobs=[],hits=[],played=[],state={s:100,m:100,cd:new Map()},system={currentTick:0,runTimeout:(f,delay)=>jobs.push({f,at:system.currentTick+delay})};let held='hakkai:gear_016';
 const d={id:'world',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),getEntitiesFromRay:()=>[],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:()=>undefined,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),inputInfo:{getMovementVector:()=>({x:0,y:0})},playAnimation:x=>played.push(x),playSound(){},applyImpulse(){},getEffect:()=>undefined,addEffect(){}};
 const enemy=(id,x,z)=>({id,typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push({id,damage:n,t:system.currentTick}),true),getEffect:()=>undefined,addEffect(){},applyKnockback(){}});
 const mid=enemy('mid',2.5,0),a=enemy('left',Math.cos(1.1)*2.5,Math.sin(1.1)*2.5),b=enemy('right',Math.cos(1.1)*2.5,-Math.sin(1.1)*2.5);d.getEntities=()=>[mid,a,b];
 const ctrl=setupActionCombat({system,gear:new Map([['hakkai:gear_016',g]]),selected:()=>({typeId:held}),state:()=>state,enabled:()=>true,visibleFrom:()=>true});
 const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.f();}system.currentTick=t;};
 const timing=setupHandcraftedTiming({system,selected:()=>({typeId:held}),state:()=>state});
 return {p,d,state,system,ctrl,advance,hits,played,mid,a,b,jobs,timing,getHeld:()=>held,setHeld:x=>held=x,swing:()=>ctrl.swing({player:p,heldItemStack:{typeId:'hakkai:gear_016'},swingSource:'Attack'})};
}
test('hand-authored weapon resource has nine distinct keyed clips and hit frames',()=>{
 assert.equal(handcraftedCombat({...g,rank:2}),undefined);assert.equal(handcraftedCombat({...g,kind:'槍'}),undefined);assert.equal(Object.keys(animations).length,9);
 for(let stage=1;stage<=3;stage++){
  const move=authoredMove(g,stage),clip=animations[`animation.hakkai.${move.handAnimation}`];assert.ok(clip);assert.equal(clip.animation_length,move.recovery/20);assert.equal(clip.loop,false);
  for(const bone of ['body','rightarm','rightitem','leftarm','rightleg','leftleg']){
   const frames=clip.bones[bone].rotation,times=Object.keys(frames).map(Number);assert.ok(times.includes(move.windup/20));for(const pulse of move.pulses)assert.ok(times.includes((move.windup+pulse)/20));assert.deepEqual(frames[`${clip.animation_length}`],[0,0,0]);
  }
 }
 for(const [id,impact] of [[hand.guardAnimation,3],[hand.parryAnimation,4],[hand.airAnimation,4],[hand.skillAnimation,hand.skillImpact],[hand.chargedAnimation,hand.chargedImpact],[hand.ultimateAnimation,hand.ultimateImpact]]){const clip=animations[`animation.hakkai.${id}`];assert.ok(clip);for(const bone of Object.values(clip.bones)){assert.ok(Object.keys(bone.rotation).map(Number).includes(impact/20));assert.deepEqual(bone.rotation[String(clip.animation_length)],[0,0,0]);}}
 assert.notDeepEqual(animations['animation.hakkai.hand_dreamstar_1'].bones,animations['animation.hakkai.hand_dreamstar_2'].bones);
});
test('dream star uses a timed thrust, returning cut and two separately swept crossings',()=>{
 const f=fixture();assert.equal(f.swing(),true);f.advance(3);assert.equal(f.hits.length,0);f.advance(4);assert.deepEqual(f.hits.map(x=>x.id),['mid']);f.advance(12);
 assert.equal(f.swing(),true);f.advance(26);assert.equal(f.swing(),true);const before=f.hits.length;f.advance(30);const first=f.hits.slice(before);assert.deepEqual(new Set(first.map(x=>x.id)),new Set(['mid','left']));f.advance(37);const second=f.hits.slice(before+first.length);assert.deepEqual(new Set(second.map(x=>x.id)),new Set(['mid','right']));
 assert.equal(second.find(x=>x.id==='mid').damage,first.find(x=>x.id==='mid').damage+3);assert.deepEqual(f.played,['animation.hakkai.hand_dreamstar_1','animation.hakkai.hand_dreamstar_2','animation.hakkai.hand_dreamstar_3']);assert.equal(f.state.s,74);assert.equal(f.state.m,94);
});
test('second crossing is canceled on item change or when a friendly blocks the line',()=>{
 for(const mode of ['swap','friend']){const f=fixture();f.swing();f.advance(12);f.swing();f.advance(26);f.swing();f.advance(30);const before=f.hits.length;
  if(mode==='swap')f.setHeld('minecraft:stick');else f.d.getEntitiesFromRay=()=>[{entity:{id:'cow',isValid:true,typeId:'minecraft:cow',getComponent:()=>({hasTypeFamily:()=>false})},distance:.5}];
  f.advance(37);assert.equal(f.hits.length,before,mode);
 }
});
test('normal and charged skill play hand-keyed clips and hit at their impact frame',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const charged of [false,true]){const f=fixture(),played=f.played;let hits=0;f.d.getBlockFromRay=()=>undefined;const ctx={handcraftedCombat,handTiming:f.timing,catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:f.system,state:()=>f.state,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[f.mid],visibleFrom:()=>true,hit:()=>{hits++;return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){},playWeaponMotion:()=>played.push('charged')};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(f.p,g,charged);assert.equal(played[0],charged?'animation.hakkai.hand_dreamstar_charged':'animation.hakkai.hand_dreamstar_skill');assert.equal(f.state.m,100-g.cost-(charged?3:0));assert.equal(hits,0);const delay=charged?hand.chargedImpact:hand.skillImpact;f.advance(delay-1);assert.equal(hits,0);f.advance(delay);assert.equal(hits,1);
 }
});
test('dream star ultimate plays its manual clip while retaining resource and target checks',()=>{
 const f=fixture(),ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:()=>({typeId:f.getHeld()}),handTiming:f.timing});
 f.state.s=19;assert.equal(ctrl.cast(f.p,f.state,g),false);assert.equal(f.played.length,0);f.state.s=20;f.state.m=10;assert.equal(ctrl.cast(f.p,f.state,g),true);assert.equal(f.state.s,0);assert.equal(f.state.m,0);assert.deepEqual(f.played,['animation.hakkai.hand_dreamstar_ultimate']);assert.equal(f.hits.length,0);f.advance(hand.ultimateImpact-1);assert.equal(f.hits.length,0);f.advance(hand.ultimateImpact);assert.ok(f.hits.length>0);
});
function skillContext(f,extra={}){
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement(')),calls=[];
 const ctx={handcraftedCombat,handTiming:f.timing,catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:f.system,state:()=>f.state,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[f.mid],visibleFrom:()=>true,hit:(_p,e)=>{calls.push(e.id);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){},...extra};
 vm.createContext(ctx);vm.runInContext(code,ctx);return {ctx,calls};
}
test('paid skill is canceled for stale equipment, death, wall or an interrupt',()=>{
 for(const mode of ['swap','death','wall','interrupt']){const f=fixture();let wall=false;const {ctx,calls}=skillContext(f,{visibleFrom:()=>!wall});ctx.cast(f.p,g);assert.equal(f.state.m,100-g.cost);assert.equal(f.state.s,95);
  if(mode==='swap')f.setHeld('minecraft:stick');if(mode==='death')f.p.isValid=false;if(mode==='wall')wall=true;if(mode==='interrupt')f.timing.clear(f.p.id);f.advance(hand.skillImpact);assert.deepEqual(calls,[],mode);assert.equal(f.timing.pending(f.p.id),false);
 }
});
test('skill scheduler failure consumes neither mana, stamina nor cooldown',()=>{
 const f=fixture();f.system.runTimeout=()=>{throw Error('unavailable')};const {ctx,calls}=skillContext(f);ctx.cast(f.p,g);assert.equal(f.state.m,100);assert.equal(f.state.s,100);assert.equal(f.state.cd.size,0);assert.deepEqual(calls,[]);assert.equal(f.timing.pending(f.p.id),false);
});
test('charged wind-ray resolves again at impact and fails closed if the path changes',()=>{
 for(const blocked of [false,true]){const f=fixture();let count=0,renders=0;const beam={target:f.mid};const resonance={level:()=>3,consume:()=>true,consumeCombo:()=>false};
  const {ctx,calls}=skillContext(f,{combatResonance:resonance,prepareWindRay:()=>++count===1?beam:blocked?undefined:beam,renderWindRay:()=>renders++});ctx.cast(f.p,g,true);assert.equal(count,1);assert.equal(renders,0);f.advance(hand.chargedImpact);assert.equal(count,2);assert.equal(renders,blocked?0:1);assert.deepEqual(calls,blocked?[]:['mid']);
 }
});
test('ultimate cancels on slot or dimension changes, invalidation, new obstacles and death',()=>{
 for(const mode of ['slot','dimension','invalidate','wall','death']){const f=fixture();let visible=true;const ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>visible,selected:()=>({typeId:f.getHeld()}),handTiming:f.timing});f.state.s=20;f.state.m=10;assert.equal(ctrl.cast(f.p,f.state,g),true);
  if(mode==='slot')f.p.selectedSlotIndex++;if(mode==='dimension')f.p.dimension={id:'elsewhere'};if(mode==='invalidate')ctrl.invalidate(f.p.id);if(mode==='wall')visible=false;if(mode==='death')f.p.isValid=false;
  f.advance(hand.ultimateImpact);assert.equal(f.hits.length,0,mode);assert.equal(f.state.s,0);assert.equal(f.state.m,0);
 }
});
test('ultimate reservation failure and absent targets do not charge resources',()=>{
 for(const mode of ['scheduler','target']){const f=fixture();const ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:()=>({typeId:f.getHeld()}),handTiming:f.timing});f.state.s=20;f.state.m=10;
  if(mode==='scheduler')f.system.runTimeout=()=>{throw Error('unavailable')};else f.d.getEntities=()=>[];
  assert.equal(ctrl.cast(f.p,f.state,g),false,mode);assert.equal(f.state.s,20);assert.equal(f.state.m,10);assert.equal(f.timing.pending(f.p.id),false);
 }
});
test('skill rechecks the actor between hits if the first target changes player state',()=>{
 const f=fixture();let count=0;const {ctx}=skillContext(f,{enemies:()=>[f.mid,{...f.mid,id:'next'}],hit:()=>{count++;f.timing.clear(f.p.id);return true;}});ctx.cast(f.p,g);f.advance(hand.skillImpact);assert.equal(count,1);
});
test('main hooks cancel pending hand attacks on swing, dimension, slot, death and disconnect',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 for(const pattern of [/playerSwingStart[^\n]*if\(e\.swingSource==='Attack'\)handTiming\?\.clear\(e\.player\.id\)/,/playerHotbarSelectedSlotChange[^\n]*handTiming\?\.clear\(player\.id\)/,/playerDimensionChange[^\n]*handTiming\?\.clear\(player\.id\)/,/entityDie[^\n]*handTiming\?\.clear\(deadEntity\.id\)/,/playerLeave[^\n]*handTiming\?\.clear\(playerId\)/])assert.match(s,pattern);
});
test('falling airstrike uses the dedicated impact animation and existing costs',()=>{
 const f=fixture();f.ctrl.tick(f.p);f.p.isOnGround=false;f.p.getVelocity=()=>({x:0,y:-.2,z:0});assert.equal(f.swing(),true);assert.equal(f.played[0],'animation.hakkai.hand_dreamstar_air');assert.equal(f.state.s,91);assert.equal(f.state.m,99);f.advance(3);assert.equal(f.hits.length,0);f.advance(4);assert.ok(f.hits.length>0);
});
test('a new friendly or unloaded path prevents delayed skill and ultimate hits',()=>{
 for(const kind of ['skill','ultimate'])for(const obstacle of ['friend','unloaded']){
  const f=fixture();f.d.getBlockFromRay=()=>undefined;let blocked=false;const cow={id:'cow',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})};
  f.d.getEntitiesFromRay=()=>blocked&&obstacle==='friend'?[{entity:cow,distance:1}]:[];f.d.isChunkLoaded=()=>!(blocked&&obstacle==='unloaded');
  const {ctx,calls}=skillContext(f);let count=()=>calls.length;
  if(kind==='skill')ctx.cast(f.p,g);else{const ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:()=>({typeId:f.getHeld()}),handTiming:f.timing});assert.equal(ctrl.cast(f.p,f.state,g),true);count=()=>f.hits.length;}
  blocked=true;f.advance(kind==='skill'?hand.skillImpact:hand.ultimateImpact);assert.equal(count(),0,`${kind}/${obstacle}`);
 }
});
test('ultimate revalidates actor between delayed hits and does not apply status after interruption',()=>{
 const f=fixture();let effects=0;f.mid.applyDamage=()=>{f.hits.push({id:'mid'});f.timing.clear(f.p.id);return true;};f.mid.addEffect=()=>effects++;
 f.a.location={x:3,y:80,z:0};f.d.getEntities=()=>[f.mid,f.a];const ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:()=>({typeId:f.getHeld()}),handTiming:f.timing});
 assert.equal(ctrl.cast(f.p,f.state,g),true);f.advance(hand.ultimateImpact);assert.deepEqual(f.hits.map(x=>x.id),['mid']);assert.equal(effects,0);
});
test('dream star guard plays its authored entry without altering guard cost or damage reduction',()=>{
 const f=fixture();f.p.isSneaking=true;f.p.isSwimming=false;const guard=setupCombatGuard({notice(){}}),attacker={isValid:true,dimension:f.d,location:{x:3,y:80,z:0}};
 assert.equal(guard.tick(f.p,g,f.state,1),true);assert.equal(f.state.s,95);assert.equal(f.played[0],'animation.hakkai.hand_dreamstar_guard');assert.equal(guard.scale(f.p,g,{cause:'entityAttack',damagingEntity:attacker},2,20),6);
});
test('parry feedback selects the held dream star animation and leaves other weapons unchanged',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),a=src.indexOf("combatParry=gate('combat',()=>setupCombatParry({guard:combatGuard,onSuccess:"),b=src.indexOf('const tryScriptParry=',a);
 for(const [weapon,expected] of [[g,'animation.hakkai.hand_dreamstar_parry'],[catalog.find(x=>x.id==='gear_002'),'animation.hakkai.parry_rebound']]){
  let fn,clears=0;const f=fixture(),ctx={handTiming:{clear:()=>clears++},combatParry:undefined,combatGuard:{},handcraftedCombat,gear:new Map([['held',weapon]]),selected:()=>({typeId:'held'}),setupCombatParry:options=>(fn=options.onSuccess,{}),ultimateParryHeal(){},notice(){},wardenBoss:undefined,mobSystem:undefined,realmEnders:undefined,fushiSystem:undefined};
  vm.createContext(withEditionDefaults(ctx));vm.runInContext(src.slice(a,b),ctx);fn({p:f.p,attacker:{addEffect(){}},near:false,at:1});assert.equal(f.played[0],expected);assert.equal(clears,1);
 }
});
test('use-item swing does not cancel its own pending attack; an attack swing does',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),a=src.indexOf('try{const signal=world.afterEvents.playerSwingStart;'),b=src.indexOf("weaponTrace=gate('combat',()=>setupWeaponTrace",a);assert.ok(a>0&&b>a);
 let handler,cleared=0,swings=0;const ctx={world:{afterEvents:{playerSwingStart:{subscribe:fn=>handler=fn}}},weaponSwingAvailable:false,staminaGate:{blocked:()=>false},handTiming:{clear:()=>cleared++},actionCombat:{controls:()=>true,swing:()=>swings++},weaponTrace:undefined,vanillaSwingMotion(){},selected(){},state(){},report(){}};
 vm.createContext(ctx);vm.runInContext(src.slice(a,b),ctx);const p={id:'p'};handler({player:p,swingSource:'UseItem'});assert.equal(cleared,0);handler({player:p,swingSource:'Attack'});assert.equal(cleared,1);assert.equal(swings,2);
});

test('guard animation is suppressed during a pending weapon action without disabling guard',()=>{
 const f=fixture();f.p.isSneaking=true;f.p.isSwimming=false;const guard=setupCombatGuard({notice(){},allowMotion:()=>false});assert.equal(guard.tick(f.p,g,f.state,1),true);assert.equal(f.state.s,95);assert.deepEqual(f.played,[]);assert.equal(guard.isActive(f.p,g,2),true);
});
