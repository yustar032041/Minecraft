import {EntityDamageCause,GameMode} from '@minecraft/server';
import {isCombatTarget} from './combat_resonance.js';
import {weaponDirection} from './combat_weapon_style.js';
import {planRollSegment} from './combat_roll.js';
import {authoredMove} from './combat_weapon_movesets.js';
import {actionEnchantmentBonus} from './combat_action_enchantments.js';
import {weaponChoreography} from './combat_weapon_choreography.js';
import {actionManaCost} from './combat_weapon_mana.js';
import {catalogSignatureParticle} from './combat_catalog_signatures.js';
import {handcraftedCombat} from './combat_handcrafted.js';
import {meleeAirStyle} from './combat_melee_air_styles.js';
import {artMove,artCooldown,chooseArtSlot,artCooldownText,ART_SLOT_NAMES} from './combat_arts.js';

// Experimental replacement combat for five add-on melee classes.
// No animation is assumed to have rendered merely because playAnimation returned.
const PROFILE=Object.freeze({
 '剣':{windup:4,recovery:11,range:3.8,cone:.50,damage:12},
 '斧':{windup:6,recovery:15,range:3.5,cone:.25,damage:16},
 '槍':{windup:5,recovery:13,range:5.2,cone:.80,damage:13},
 'ハンマー':{windup:7,recovery:17,range:3.8,cone:.35,damage:18},
 '扇':{windup:4,recovery:12,range:4.7,cone:.25,damage:10}
});
export const isActionWeapon=g=>!!g&&Object.hasOwn(PROFILE,g.kind)&&typeof g.id==='string';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function setupActionCombat({system,gear,selected,state,enabled,visibleFrom,onHit=()=>{},hasCounter=()=>false,consumeCounter=()=>false,counterScale=()=>1,notice=()=>{},report=()=>{},beforeHit=()=>{},assist=()=>undefined}){
 const actions=new Map(),airborne=new Map(),followups=new Map(),artReady=new Map();
 // Start conservatively if first seen in midair; landing re-arms one strike.
 function tick(p){try{if(p?.isValid&&p.isOnGround)airborne.set(p.id,false);else if(p?.id&&!airborne.has(p.id))airborne.set(p.id,true);}catch{}}
 function eligible(p){
  try{const health=p?.getComponent('minecraft:health');return !!p?.isValid&&(!health||health.currentValue>0)&&p.typeId==='minecraft:player'&&p.getGameMode()===GameMode.Survival&&enabled(p)===true;}catch{return false;}
 }
 // Before-event callback is read-only. Cancel native damage only for living
 // hostile targets with an opted-in player and supported weapon. If the event
 // cannot be registered, the caller never enables this prototype.
 function cancelNative(event){
  try{
   const p=event.damageSource?.damagingEntity,target=event.hurtEntity;
   if(event.damageSource?.cause!==EntityDamageCause.entityAttack||!eligible(p)||!target?.isValid||target.dimension?.id!==p.dimension.id||!isCombatTarget(target,p))return false;
   if(!isActionWeapon(gear.get(selected(p)?.typeId)))return false;
   event.cancel=true;return true;
  }catch{return false;}
 }
 function clearLine(p,target){
  try{
   const a=p.getHeadLocation(),b=target.getHeadLocation(),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.hypot(dx,dy,dz),d=p.dimension;
   if(!Number.isFinite(n)||n<.01||!visibleFrom(p,b))return false;
   const dir={x:dx/n,y:dy/n,z:dz/n};
   for(let i=0;i<=Math.ceil(n);i++){const k=Math.min(i,n);if(!d.isChunkLoaded({x:a.x+dir.x*k,y:a.y+dir.y*k,z:a.z+dir.z*k}))return false;}
   return !d.getEntitiesFromRay(a,dir,{maxDistance:n,ignoreBlockCollision:false}).some(h=>h.entity?.isValid&&h.entity.id!==p.id&&h.entity.id!==target.id&&!isCombatTarget(h.entity,p)&&(!Number.isFinite(h.distance)||h.distance<0||h.distance<=n+1e-6));
  }catch{return false;}
 }
 function swing(event){
  try{
   const p=event.player,item=event.heldItemStack,g=gear.get(item?.typeId),t=system.currentTick;
   if(event.swingSource!=='Attack'||!eligible(p)||!isActionWeapon(g)||selected(p)?.typeId!==item.typeId)return false;
   const s=state(p),old=actions.get(p.id),identity=`${p.dimension.id}|${p.selectedSlotIndex}|${item.typeId}`;
   if(s.busy||s.menu||p.isSwimming||p.isGliding||p.isFlying||p.getComponent('minecraft:riding'))return false;
   if(old&&t<old.ready){
    // Repeated attack input during recovery breaks the combo. Ignore a
    // near-simultaneous duplicate event to tolerate event delivery order.
    if(t>old.started+1)old.mashed=true;
    return false;
   }
   // A small hop that actually launched as part of a hand-authored combo
   // must not turn its next input into a falling air strike. Retain the
   // normal identity, recovery and combo-window rules; an interrupted or
   // expired chain still gets ordinary aerial attack handling.
   const hoppingChain=!!(old?.allowAirChain&&old.identity===identity&&!old.mashed&&!old.cancelled&&old.stage<3&&t>=old.ready&&t<=old.ready+10);
   let aerial=false;
   try{aerial=!hoppingChain&&!p.isOnGround&&!p.isSneaking&&airborne.get(p.id)===false&&p.getVelocity().y<-.08&&Number.isFinite(s.s)&&s.s>=9;}catch{}
   // 武器技：技の直後の派生 → 入力状態（ダッシュ・構え・上昇）の技 → 通常連撃の順。
   let art,artSlot;
   if(old?.art?.follow&&old.identity===identity&&!old.mashed&&!old.cancelled&&t>=old.ready&&t<=old.ready+10){art=old.art.follow;artSlot='follow';}
   else{
    let vy=0;try{vy=p.getVelocity?.().y??0;}catch{}
    const slot=chooseArtSlot({onGround:!!p.isOnGround,sprinting:!!p.isSprinting,sneaking:!!p.isSneaking,velocityY:vy,aerial,hoppingChain});
    const candidate=slot?artMove(g,slot):undefined;
    if(candidate&&t>=(artReady.get(p.id)?.[slot]??0)&&(slot!=='rise'||airborne.get(p.id)===false)){art=candidate;artSlot=slot;}
   }
   const stage=art?art.stage:aerial?1:old?.identity===identity&&!old.mashed&&old.stage<3&&t>=old.ready&&t<=old.ready+10?old.stage+1:1;
   const profile=PROFILE[g.kind],move=art??(aerial?(meleeAirStyle(g)??{name:'空中衝撃',shape:'spin',reach:3.5,windup:4,recovery:15,power:2}):authoredMove(g,stage)),windup=move?.windup??profile.windup;
   const recovery=Math.max(move?.recovery??(profile.recovery+(stage===3?5:0)),windup+Math.max(...(move?.pulses??[0]))+1),cost=art?art.cost:aerial?9:[0,6,8,12][stage];
   if(!Number.isFinite(s.s)||s.s<cost)return false;
   const mana=actionManaCost(g,stage);
   if(mana&&(!Number.isFinite(s.m)||s.m<mana)){try{notice(p,`§eこの武器の連撃にはマナ${mana}が必要`);}catch{}return false;}
   const view=p.getViewDirection(),n=Math.hypot(view.x,view.z);
   if(!Number.isFinite(n)||n<.01)return false;
   const facing={x:view.x/n,z:view.z/n};
   // ロックオン補正：狙っている敵がほぼ正面（約60°以内）で届くなら、振りをそちらへ向ける。
   try{const lock=assist(p);if(lock?.isValid&&lock.dimension.id===p.dimension.id){const dx=lock.location.x-p.location.x,dz=lock.location.z-p.location.z,r=Math.hypot(dx,dz);if(r>.3&&r<=PROFILE[g.kind].range+2&&(dx*facing.x+dz*facing.z)/r>=.5){facing.x=dx/r;facing.z=dz/r;}}}catch{}
   const direction=weaponDirection(p),dim=p.dimension.id,slot=p.selectedSlotIndex,origin={...p.location};
   const action={identity,stage:art?(art.chain??1):stage,aerial,started:t,ready:t+recovery,direction,mashed:aerial,allowAirChain:!!(hoppingChain&&!p.isOnGround),art:artSlot&&artSlot!=='follow'?art:undefined,artSlot};
   actions.set(p.id,action);s.s-=cost;if(mana)s.m-=mana;if(aerial||artSlot==='rise')airborne.set(p.id,true);
   if(artSlot&&artSlot!=='follow')artReady.set(p.id,{...(artReady.get(p.id)??{}),[artSlot]:t+artCooldown(g,artSlot)});
   // Directional attacks attempt a short physical step, with a small hop on
   // forward input. Require a checked, supported run-up; collision is still
   // resolved by Bedrock physics, not guaranteed against every edge/impulse.
   const choreography=!aerial&&!art?weaponChoreography(g,stage):undefined;
   const stepDirection=art?art.stepDirection:direction==='neutral'?(move?.stepDirection??choreography?.direction):direction;
   if(stepDirection&&p.isOnGround){
    const step=stepDirection==='forward'?facing:stepDirection==='back'?{x:-facing.x,z:-facing.z}:stepDirection==='left'?{x:facing.z,z:-facing.x}:{x:-facing.z,z:facing.x};
    try{
     const automatic=!!art||direction==='neutral',speed=automatic?(move?.move??choreography?.speed??.36):(move?.move??.36);
     const hop=automatic?(move?.hop??choreography?.hop??0):(stepDirection==='forward'?(move?.hop??.20):0);
     const path=planRollSegment(p.dimension,origin,step,1.8,true);
     if(path&&path.travel>=1.79&&Math.abs(path.pos.y-origin.y)<.035){p.applyImpulse({x:step.x*speed,y:hop,z:step.z*speed});if(hop>0&&handcraftedCombat(g))action.allowAirChain=true;}
    }catch{}
   }
   const anim=aerial?(handcraftedCombat(g)?.airAnimation??'air_strike'):move?.handAnimation??move?.individualAnimation??move?.familyAnimation??move?.specialAnimation??(move?.animation?`action_finisher_${move.animation}`:stage===3?(['spin','ring'].includes(move?.shape??'spin')?'action_spin':move?.shape==='thrust'?'action_lunge':'action_cut_b'):direction==='forward'?'action_lunge':direction==='back'?'action_retreat':direction==='left'?'action_sidestep_left':direction==='right'?'action_sidestep_right':stage===2?'action_cut_b':'action_cut_a');
   try{p.playAnimation(`animation.hakkai.${anim}`,{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}
   if(move?.name)try{notice(p,artSlot?`§d【${ART_SLOT_NAMES[artSlot]}】§b${move.name}`:`§b${move.name}`,22);}catch{}
   if(artSlot)try{p.dimension.spawnParticle('minecraft:critical_hit_emitter',{x:p.location.x,y:p.location.y+1.2,z:p.location.z});}catch{}
   try{p.playSound('random.orb',{volume:.30,pitch:stage===3?1.5:1.05});}catch{}
   // A quiet cue marks the end of recovery; client timing is still untested.
   system.runTimeout(()=>{
    try{if(actions.get(p.id)===action&&!action.cancelled&&eligible(p)&&p.dimension.id===dim&&p.selectedSlotIndex===slot&&selected(p)?.typeId===item.typeId)p.playSound('random.click',{volume:.25,pitch:1.5});}catch{}
   },action.ready-t);
   const pulses=move?.pulses??[0];
   // Every scheduled pulse is its own revalidated hit test; no timers or
   // damage survive a slot change, mode switch, teleport or unloaded path.
   for(let pulse=0;pulse<pulses.length;pulse++)system.runTimeout(()=>{
    try{
     if(actions.get(p.id)!==action||action.cancelled||!eligible(p)||p.dimension.id!==dim||p.selectedSlotIndex!==slot||selected(p)?.typeId!==item.typeId||state(p).menu||state(p).busy||dist(origin,p.location)>3)return;
     const center={...p.location},rank=Number.isFinite(g.rank)?Math.max(1,Math.min(3,Math.floor(g.rank))):1;
     // A few authored multi-hit techniques change their actual hit geometry
     // between impacts (for example a long thrust followed by an outer ring).
     // Each pulse still goes through the same safety and visibility checks.
     const phase=move?.pulseGeometry?.[pulse];
     const shape=phase?.shape??move?.shape??(stage===3?'spin':'class'),range=(phase?.reach??move?.reach??profile.range)+(direction==='forward'?.4:direction==='back'?-.25:0);
     const inner=phase?.inner??move?.inner??.25,cone=shape==='spin'||shape==='ring'?-1:shape==='thrust'?.86:shape==='cleave'||shape==='cross'?.35:profile.cone;
     // A two-pulse cross sweeps one side per impact. A one-pulse cross
     // covers both sides at once, but the shared target set prevents doubles.
     const turns=shape==='cross'?(pulses.length===1?[.38,-.38]:[pulse%2?-.38:.38]):[phase?.angle??move?.angle??0];
     const facings=turns.map(turn=>{const c=Math.cos(turn),sn=Math.sin(turn);return {x:facing.x*c-facing.z*sn,z:facing.z*c+facing.x*sn};});
     const spread=cone===-1?Math.PI:Math.acos(cone);
     for(const f of facings)for(let i=0;i<18;i++){
      const angle=Math.atan2(f.z,f.x)-spread+2*spread*i/17,r=inner+(range-inner)*.7;
      try{p.dimension.spawnParticle(i%4===0?'hakkai:wind_burst':catalogSignatureParticle(g)??`hakkai:${['shot_wind','shot_spore','shot_sand','shot_frost','shot_spark','shot_shadow','shot_wind','shot_time'][g.wardenBlade]??'wind_trace'}`,{x:center.x+Math.cos(angle)*r,y:center.y+.7+(i%3)*.25,z:center.z+Math.sin(angle)*r});}catch{}
     }
     const inside=target=>{
      if(!target?.isValid||target.id===p.id||target.dimension?.id!==dim||!isCombatTarget(target,p))return false;
      const health=target.getComponent('minecraft:health');if(health&&Number.isFinite(health.currentValue)&&health.currentValue<=0)return false;
      const dx=target.location.x-center.x,dz=target.location.z-center.z,r=Math.hypot(dx,dz);
      return r>=inner&&r<=range&&Math.abs(target.location.y-center.y)<=2.25&&facings.some(f=>(dx*f.x+dz*f.z)/r>=cone)&&clearLine(p,target);
     };
     const targets=p.dimension.getEntities({location:center,maxDistance:range+1,closest:48}).filter(target=>{try{return inside(target);}catch{return false;}})
      .sort((a,b)=>dist(a.location,center)-dist(b.location,center));
     const seen=new Set();
     for(const target of targets){
      if(seen.has(target.id))continue;if(seen.size>=(move?.maxTargets??(stage===3?6:3)))break;seen.add(target.id);
      if(actions.get(p.id)!==action||action.cancelled||!eligible(p)||p.dimension.id!==dim||p.selectedSlotIndex!==slot||selected(p)?.typeId!==item.typeId||state(p).menu||state(p).busy||dist(origin,p.location)>3||dist(p.location,center)>.5||!inside(target))continue;
      const dx=target.location.x-center.x,dz=target.location.z-center.z,r=Math.hypot(dx,dz);
      // Honor each weapon's listed attack stat rather than flattening all
      // weapons of one class/rank. Unknown metadata uses the older fallback.
      const listed=Number.isFinite(g.damage)&&g.damage>0?Math.min(40,g.damage):profile.damage+rank*3;
      const base=Math.max(1,listed+(stage-1)*3+(move?.power??0));
      const sweet=g.kind==='剣'?r>=1.6&&r<=3:['斧','ハンマー'].includes(g.kind)?r>=.8&&r<=2.2:g.kind==='槍'?r>=3.2&&r<=5:r>=2.5&&r<=4.3;
      // Deep Shadow rewards positioning behind an opponent, not just weapon
      // damage. If the target's orientation is unavailable there is no bonus.
      let behind=false;
      if(move?.backBonus)try{const v=target.getViewDirection(),n=Math.hypot(v.x,v.z);behind=n>.01&&(v.x*(-dx)+v.z*(-dz))/(n*r)<-.3;}catch{}
      const hitPosition=aerial?{...target.location}:undefined;
      const hitTick=system.currentTick;let counter=false,scale=1;try{counter=hasCounter(p,hitTick)===true;const k=Number(counterScale(p,hitTick));scale=counter&&k>=1&&k<=3?k:1;}catch{}
      const comboBonus=stage===2?Math.ceil(base*.25):stage===3?Math.ceil(base*.5):0;
      const damage=base+comboBonus+(pulse>0?(move?.secondPulseBonus??0):0)+(sweet?Math.ceil(base*.25):0)+(behind?move.backBonus:0)+(counter?(6+rank*2)*scale:0)+actionEnchantmentBonus(selected(p),target);
      try{beforeHit(p,target,{damage,kind:g.kind,stage,aerial,counter,source:art?'skill':'hit'});}catch{}
      try{if(target.applyDamage(damage,{cause:EntityDamageCause.magic,damagingEntity:p})){
       if(counter)try{consumeCounter(p,hitTick);}catch{}
       try{onHit(p,target,g,damage);}catch(err){report('アクション命中',err);}
       // Award once per third action, only after real hostile damage. A whiff
       // may advance the rhythm, but never creates a skill follow-up.
       if(stage===3&&!art&&handcraftedCombat(g)&&!action.followAwarded&&actions.get(p.id)===action&&!action.cancelled&&eligible(p)&&!state(p).menu&&!state(p).busy&&p.dimension.id===dim&&p.selectedSlotIndex===slot&&selected(p)?.typeId===item.typeId&&dist(origin,p.location)<=3&&dist(p.location,center)<=.5){
        action.followAwarded=true;followups.set(p.id,{identity,until:system.currentTick+40});
       }
       try{p.dimension.spawnParticle('hakkai:wind_burst',{...target.location,y:target.location.y+1});}catch{}
       // Extra crowd control and knockback do not pin major bosses. Recheck
       // identity, world, target and visibility after synchronous callbacks.
       const major=/^(?:hakkai:(?:time_warden|eclipse_colossus|fushi_chief|(?:king_)?guardian_[0-7])|minecraft:(?:wither|ender_dragon|warden))$/.test(target.typeId??'');
       const safeExtra=()=>!major&&actions.get(p.id)===action&&!action.cancelled&&eligible(p)&&!state(p).menu&&!state(p).busy&&dist(origin,p.location)<=3&&dist(p.location,center)<=.5&&p.dimension.id===dim&&p.selectedSlotIndex===slot&&selected(p)?.typeId===item.typeId&&target.isValid&&(!aerial||dist(hitPosition,target.location)<=.5)&&inside(target);
       if(safeExtra()){
        if(move?.effect)try{const old=target.getEffect(move.effect);if(!old||old.amplifier===0&&old.duration<40)target.addEffect(move.effect,40,{amplifier:0,showParticles:false});}catch{}
        // Air strikes revalidate again after effect callbacks and use the
        // current position for push, not a stale pre-damage direction.
        if(move?.lift)try{if(!aerial||safeExtra())target.applyKnockback({x:0,z:0},Math.min(1,move.lift));}catch{}
        if(move?.push)try{if(!aerial||safeExtra()){const x=aerial?target.location.x-center.x:dx,z=aerial?target.location.z-center.z:dz,n=Math.hypot(x,z);if(n>=.01)target.applyKnockback({x:x/n*move.push,z:z/n*move.push},.08);}}catch{}
       }
      }}catch(err){report('アクション攻撃',err);}
     }
    }catch(err){report('アクション攻撃の判定',err);}
   },windup+pulses[pulse]);
   return true;
  }catch(err){report('アクション攻撃',err);return false;}
 }
 function controls(p){try{return eligible(p)&&isActionWeapon(gear.get(selected(p)?.typeId));}catch{return false;}}
 // Invalidate a pending hit without erasing recovery: equipment or dimension
 // swapping must not allow a player to bypass a weapon's attack cadence.
 function invalidate(id){const e=actions.get(id);if(e){e.cancelled=true;e.mashed=true;}followups.delete(id);airborne.set(id,true);}
 function clear(id){actions.delete(id);airborne.delete(id);followups.delete(id);artReady.delete(id);}
 function followup(p,g,t,consume=false){
  try{const e=followups.get(p.id);if(!e||!eligible(p)||!isActionWeapon(g)||state(p).busy||state(p).menu||e.identity!==`${p.dimension.id}|${p.selectedSlotIndex}|hakkai:${g.id}`||selected(p)?.typeId!==`hakkai:${g.id}`||t>=e.until)return false;if(consume)followups.delete(p.id);return true;}catch{return false;}
 }
 function status(p,t){const e=actions.get(p.id);return e&&t<e.ready?'§e攻撃後の隙':'';}
 function prompt(p,t){
  const main=comboPrompt(p,t);if(main)return main;
  try{return controls(p)?artCooldownText(artReady.get(p.id),t):'';}catch{return '';}
 }
 function comboPrompt(p,t){
  try{
   if(!controls(p))return '';const s=state(p),g=gear.get(selected(p)?.typeId),e=actions.get(p.id),identity=`${p.dimension.id}|${p.selectedSlotIndex}|hakkai:${g.id}`;
   if(s.busy||s.menu||p.isSwimming||p.isGliding||p.isFlying||p.getComponent('minecraft:riding')||!e||e.identity!==identity||e.cancelled)return '';
   if(t<e.ready&&e.aerial)return '§e空中攻撃：隙が終わるまで待つ';
   if(t<e.ready)return e.mashed?'§7連打で連携終了・隙が終わるまで待つ':e.stage<3?`§e${e.stage}段目：待つ`: '§e3段目：隙が終わるまで待つ';
   if(e.art?.follow&&!e.mashed&&t<=e.ready+10)return `§a今 攻撃 → 派生「${e.art.follow.name}」`;
   if(e.mashed||e.stage>=3||t>e.ready+10)return '';
   if(!p.isOnGround&&!p.isSneaking&&!e.allowAirChain&&airborne.get(p.id)===false&&p.getVelocity().y<-.08&&s.s>=9)return '§e落下攻撃が優先';
   const stage=e.stage+1,cost=[0,6,8,12][stage],mana=actionManaCost(g,stage),need=`スタミナ${cost}${mana?`・魔力${mana}`:''}`;
   if(!Number.isFinite(s.s)||s.s<cost||mana&&(!Number.isFinite(s.m)||s.m<mana))return `§c${stage}段目：不足（${need}）`;
   return `§a今 攻撃 → ${stage}段目（${need}）`;
  }catch{return '';}
 }
 function needsHudUpdate(p,t){const e=actions.get(p?.id),f=followups.get(p?.id),r=artReady.get(p?.id);return !!(e&&t<=e.ready+12||f&&t<=f.until+2||r&&Object.values(r).some(at=>at>=t-2));}
 function artStatus(p){return {...(artReady.get(p?.id)??{})};}
 return {cancelNative,swing,controls,invalidate,clear,status,prompt,followup,needsHudUpdate,tick,artStatus};
}
