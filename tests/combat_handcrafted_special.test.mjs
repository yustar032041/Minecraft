// Exercising scripts with a deterministic mock scheduler, not a Bedrock client.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {WARDEN_BLADES,wardenBladeOnCast,wardenBladeOnHit} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {LEGEND_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/legend_weapons.js';
import {handcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {authoredUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate_authored.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
import {setupHandcraftedTiming} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_timing.js';
import {setupActionCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_action.js';
import {moveTraits,traitTargetBonus} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
// 技の特徴「呼吸」は命中した技ごとにスタミナを4戻す。
const refundGain=(g,upto=3)=>[1,2,3].filter(st=>st<=upto&&tuneTraits(g,st,moveTraits(tuneStage(g,st,authoredMove(g,st)),g,st)).includes('refund')).length*4;
const stageCosts=(g,upto=3)=>[1,2,3].filter(st=>st<=upto).reduce((a,st)=>a+actionStageCost(g,st),0);
import {tuneStage,tuneTraits,actionStageCost} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';
import {setupCombatGuard} from '../addons/hakkai/BehaviorPack/scripts/combat_guard.js';
import {setupCombatParry} from '../addons/hakkai/BehaviorPack/scripts/combat_parry.js';
const weapons=[...WARDEN_BLADES,...ULTIMATE_WEAPONS,...LEGEND_WEAPONS],animations=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted_special.animation.json','utf8')).animations;
function fixture(g){
 const jobs=[],hits=[],played=[],impulses=[],effects=[],s={s:100,m:100,cd:new Map()},system={currentTick:0,runTimeout:(f,n)=>jobs.push({f,at:system.currentTick+n})};let held='hakkai:'+g.id;
 const d={id:'world',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),getEntitiesFromRay:()=>[],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:()=>undefined,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),inputInfo:{getMovementVector:()=>({x:0,y:0})},playAnimation:x=>played.push(x),playSound(){},applyImpulse:x=>impulses.push(x),getEffect:()=>undefined,addEffect:id=>effects.push('player:'+id)};
 const enemy={id:'enemy',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:2,y:80,z:0},getHeadLocation(){return {...this.location,y:81}},getViewDirection:()=>({x:1,y:0,z:0}),getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push({t:system.currentTick,n}),true),getEffect:()=>undefined,addEffect:id=>effects.push('enemy:'+id),applyKnockback(){}};d.getEntities=()=>[enemy];
 const selected=()=>({typeId:held}),timing=setupHandcraftedTiming({system,selected,state:()=>s});
 const action=setupActionCombat({system,gear:new Map([['hakkai:'+g.id,g]]),selected,state:()=>s,enabled:()=>true,visibleFrom:()=>true});
 const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.f();}system.currentTick=t;};
 return {g,jobs,hits,played,impulses,effects,s,system,p,d,enemy,selected,timing,action,advance,swap:()=>held='minecraft:stick',swing:()=>action.swing({player:p,heldItemStack:{typeId:'hakkai:'+g.id},swingSource:'Attack'})};
}
test('all eighteen special weapons (ten + eight legends) have nine different hit-synchronized animation tracks and distinct mechanics',()=>{
 assert.equal(Object.keys(animations).length,162);const all=new Set(),steps=new Set(),skills=new Set(),ults=new Set();
 for(const g of weapons){const h=handcraftedCombat(g);assert.ok(h,g.id);assert.equal(handcraftedCombat({...g,modifier:-1}),undefined);assert.equal(handcraftedCombat({...g,rank:2}),undefined);assert.ok(h.skill);const {name:skillName,particle,...skillMechanics}=h.skill;const {name:ultimateName,...ultimateMechanics}=authoredUltimate(g);skills.add(JSON.stringify(skillMechanics));ults.add(JSON.stringify(ultimateMechanics));
  const stageProfile=[];for(let n=1;n<=3;n++){const m=authoredMove(g,n),clip=animations['animation.hakkai.'+m.handAnimation];assert.ok(clip,g.id+'/'+n);assert.equal(clip.animation_length,m.recovery/20);stageProfile.push([m.shape,m.reach,m.windup,m.pulses,m.stepDirection,m.hop,m.backBonus]);
   for(const bone of Object.values(clip.bones)){for(const pulse of m.pulses)assert.ok(Object.keys(bone.rotation).map(Number).includes((m.windup+pulse)/20),g.id+'/'+n);assert.deepEqual(Object.entries(bone.rotation).find(([t])=>Number(t)===clip.animation_length)?.[1],[0,0,0]);}all.add(JSON.stringify(clip.bones));}
  steps.add(JSON.stringify(stageProfile));
  for(const [id,impact] of [[h.airAnimation,4],[h.guardAnimation,3],[h.parryAnimation,4],[h.skillAnimation,h.skillImpact],[h.chargedAnimation,h.chargedImpact],[h.ultimateAnimation,h.ultimateImpact]]){
   const clip=animations['animation.hakkai.'+id];assert.ok(clip,g.id+'/'+id);for(const bone of Object.values(clip.bones)){assert.ok(Object.keys(bone.rotation).map(Number).includes(impact/20),g.id+'/'+id);assert.deepEqual(Object.entries(bone.rotation).find(([t])=>Number(t)===clip.animation_length)?.[1],[0,0,0]);}all.add(JSON.stringify(clip.bones));
  }
 }
 assert.equal(all.size,162);assert.equal(steps.size,18);assert.equal(skills.size,18);assert.equal(ults.size,18);
});
test('all ten execute paid combo impacts and cancel on interrupted later hit',()=>{
 for(const g of weapons){const f=fixture(g);for(let stage=1;stage<=3;stage++){
  const m=authoredMove(g,stage),t=f.system.currentTick,before=f.hits.length;assert.equal(f.swing(),true,g.id+'/'+stage);assert.equal(f.played.at(-1),'animation.hakkai.'+m.handAnimation);
  f.advance(t+m.windup-1);assert.equal(f.hits.length,before);f.advance(t+m.windup);assert.equal(f.hits.length,before+1,g.id+'/'+stage);
  for(const [i,pulse] of m.pulses.slice(1).entries()){f.advance(t+m.windup+pulse);assert.equal(f.hits.length,before+i+2,g.id+'/'+stage);}f.advance(t+m.recovery);
 }assert.equal(f.s.s,100-stageCosts(g)+refundGain(g));assert.equal(f.s.m,g.id==='ult_axe'?100:90);assert.equal(f.impulses.length,3);
  const m=authoredMove(g,3);if(m.pulses.length>1){const x=fixture(g);for(let stage=1;stage<=2;stage++){x.swing();x.advance(x.system.currentTick+authoredMove(g,stage).recovery);}const t=x.system.currentTick;x.swing();x.advance(t+m.windup);const n=x.hits.length;x.swap();x.advance(t+m.windup+m.pulses[1]);assert.equal(x.hits.length,n,g.id);}
 }
});
test('all ten normal and crouched skills commit costs, play unique clips and recheck friend at impact',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const g of weapons)for(const charged of [false,true])for(const mode of ['hit','swap','friend']){
  const f=fixture(g),h=handcraftedCombat(g),hits=[];
  const ctx={handcraftedCombat,handTiming:f.timing,actionCombat:f.action,catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,wardenBladeOnCast,wardenBladeOnHit,system:f.system,state:()=>f.s,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[f.enemy],visibleFrom:()=>true,hit:()=>{hits.push(f.system.currentTick);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(f.p,g,charged);assert.equal(f.s.m,100-g.cost-(charged?3:0),g.id);assert.equal(f.s.s,100-(charged?(['剣','斧','槍'].includes(g.kind)?8:7):5));assert.equal(f.played[0],`animation.hakkai.${charged?h.chargedAnimation:h.skillAnimation}`);
  if(mode==='swap')f.swap();if(mode==='friend')f.d.getEntitiesFromRay=()=>[{entity:{id:'cow',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})},distance:.5}];const delay=charged?h.chargedImpact:h.skillImpact;f.advance(delay-1);assert.deepEqual(hits,[]);f.advance(delay);assert.deepEqual(hits,mode==='hit'?[delay]:[],g.id+'/'+mode);
 }
});
test('all ten ultimates spend once, wait for their impact and cancel on swap or wall',()=>{
 for(const g of weapons)for(const mode of ['hit','swap','wall']){const f=fixture(g),h=handcraftedCombat(g);let visible=true;const ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>visible,selected:f.selected,handTiming:f.timing});
  assert.equal(ctrl.cast(f.p,f.s,g),true,g.id);assert.equal(f.played[0],`animation.hakkai.${h.ultimateAnimation}`);assert.equal(f.s.s,80);assert.equal(f.s.m,90);if(mode==='swap')f.swap();if(mode==='wall')visible=false;
  f.advance(h.ultimateImpact-1);assert.equal(f.hits.length,0);f.advance(h.ultimateImpact);assert.equal(f.hits.length,mode==='hit'?1:0,g.id+'/'+mode);
 }
});
test('endgame guard, parry, air and checked directional steps use the weapon profile',()=>{
 for(const g of weapons){const f=fixture(g),h=handcraftedCombat(g),guard=setupCombatGuard({notice(){}});f.p.isSneaking=true;assert.equal(guard.tick(f.p,g,f.s,1),true);assert.equal(f.played[0],`animation.hakkai.${h.guardAnimation}`);let success=0;const parry=setupCombatParry({guard,onSuccess:()=>success++});parry.tick(f.p,g,f.s,1);f.p.isSneaking=false;parry.tick(f.p,g,f.s,2);assert.equal(parry.tryHit(f.p,g,f.s,{cause:'entityAttack',damagingEntity:f.enemy},3),true);parry.flush(4);assert.equal(success,1);
  const x=fixture(g);x.action.tick(x.p);x.p.isOnGround=false;x.p.getVelocity=()=>({y:-.3});assert.equal(x.swing(),true);assert.equal(x.played[0],`animation.hakkai.${h.airAnimation}`);x.swap();x.advance(4);assert.equal(x.hits.length,0);
  const y=fixture(g);y.d.isChunkLoaded=()=>false;assert.equal(y.swing(),true);assert.equal(y.impulses.length,0,g.id+' unloaded path');
 }
});

test('every special paid impact cancels for identity, state and position changes without refund',()=>{
 for(const g of weapons)for(const change of ['slot','dimension','busy','menu','death','move','explicit']){
  const f=fixture(g),h=handcraftedCombat(g),ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:f.selected,handTiming:f.timing});
  assert.equal(ctrl.cast(f.p,f.s,g),true,g.id);if(change==='slot')f.p.selectedSlotIndex=1;if(change==='dimension')f.p.dimension={id:'other'};if(change==='busy')f.s.busy=true;if(change==='menu')f.s.menu=true;if(change==='death')f.p.isValid=false;if(change==='move')f.p.location={x:2,y:80,z:0};if(change==='explicit')f.timing.clear(f.p.id);
  f.advance(h.ultimateImpact);assert.equal(f.hits.length,0,g.id+'/'+change);assert.equal(f.s.s,80);assert.equal(f.s.m,90);
 }
});
