import { EntityDamageCause, GameMode, Difficulty, EquipmentSlot } from '@minecraft/server';
import { createWardenDamageGate } from './warden_damage_gate.js';
import { WARDEN_DIMENSION } from './warden_arena.js';
import { rescueWarden,isOutsideWardenArena } from './warden_rescue.js';
import { updateWardenAppearance,cancelWardenFlight } from './warden_appearance.js';
import { steerWarden } from './warden_movement.js';
import { setupWardenSwords } from './warden_swords.js';
import { setupWardenModes } from './warden_modes.js';
import {createWardenBrain,observeWarden,wardenSituation,recordWardenHurt,recordWardenParry,chooseWardenTarget,chooseWardenAttack,rememberWardenAttack} from './warden_ai.js';
import { WARDEN_EXTRA_PATTERNS } from './warden_extra_patterns.js';
import { WARDEN_ADVANCED } from './warden_advanced_attacks.js';
import { WARDEN_MOVING,startMoving,advanceMoving } from './warden_moving_attacks.js';
import { setupWardenFinale,PARRY_STOP,FINALE_GAP } from './warden_finale.js';
import { wardenLaunchTier,launchPlayer } from './boss_impact.js';
import { wardenTransition,wardenCharge,wardenImpact,wardenParried,wardenStrikePose,wardenFlightAura } from './warden_visuals.js';

export const WARDEN_PHASES=[
 {name:'§b第一形態・時の番人',attack:'時の斬撃',radius:3,damage:9,effect:'slowness'},
 {name:'§c第二形態・空の支配者',attack:'空の弾幕',radius:4,damage:10,effect:'weakness'},
 {name:'§a第三形態・地の崩壊者',attack:'大地の震撃',radius:5,damage:12,effect:'slowness'},
 {name:'§d第四形態・雷の裁き手',attack:'雷の裁き',radius:3.5,damage:14,effect:'weakness'},
 {name:'§6第五形態・真',attack:'終刻の光',radius:5,damage:16,effect:'blindness'}
];
// A second, differently shaped attack per phase. The marker is fixed at
// cast time; no environmental blocks are changed in the arena.
export const WARDEN_ALTERNATES=[
 {name:'§b第一形態・時の番人',attack:'時の十字斬り',shape:'cross',radius:5,width:1.25,damage:8,effect:'slowness'},
 {name:'§c第二形態・空の支配者',attack:'空の波紋',shape:'annulus',radius:6,inner:2,damage:9,effect:'slow_falling'},
 {name:'§a第三形態・地の崩壊者',attack:'地割れの十字',shape:'cross',radius:6,width:1.5,damage:11,effect:'slowness'},
 {name:'§d第四形態・雷の裁き手',attack:'雷の波紋',shape:'annulus',radius:6,inner:2,damage:13,effect:'weakness'},
 {name:'§6第五形態・真',attack:'終刻の十字光',shape:'cross',radius:7,width:1.5,damage:15,effect:'blindness'}
];
// Three extra patterns for each phase. The shapes have explicit, matching
// warning outlines; none alter terrain or summon uncontrolled entities.
export const WARDEN_EXTRA=[
 [
  {attack:'時の三連撃',shape:'circle',radius:2.7,damage:6,effect:'slowness',strikes:3},
  {attack:'時環の双撃',shape:'twin',radius:2.1,offset:3,damage:9,effect:'weakness'},
  {attack:'時計盤の封鎖',shape:'square',radius:3.2,damage:10,effect:'slowness'}
 ],[
  {attack:'空の狙撃路',shape:'line',radius:7,width:1.2,damage:11,effect:'slow_falling'},
  {attack:'双翼の弾幕',shape:'twin',radius:2.6,offset:3.5,damage:10,effect:'weakness'},
  {attack:'落雷前の気流',shape:'square',radius:3.5,damage:12,effect:'slowness'}
 ],[
  {attack:'大地の圧壊',shape:'square',radius:4,damage:13,effect:'slowness'},
  {attack:'岩脈の双撃',shape:'twin',radius:3,offset:4,damage:12,effect:'weakness'},
  {attack:'地震の三連波',shape:'circle',radius:3,damage:8,effect:'slowness',strikes:3}
 ],[
  {attack:'雷の直線裁き',shape:'line',radius:8,width:1,damage:15,effect:'weakness'},
  {attack:'雷雲の双閃',shape:'twin',radius:3,offset:4,damage:14,effect:'blindness'},
  {attack:'閃光の三連撃',shape:'circle',radius:3,damage:9,effect:'weakness',strikes:3}
 ],[
  {attack:'月光の審判',shape:'circle',radius:6,damage:20,effect:'blindness',totemWard:true},
  {attack:'終刻の裂線',shape:'line',radius:9,width:1.4,damage:18,effect:'weakness'},
  {attack:'真・時間の三連撃',shape:'circle',radius:3.5,damage:11,effect:'slowness',strikes:3}
 ]
];
// Two deliberately distinct, telegraphed additions per form: a delayed
// triple strike and a moving, reverse inward cross. Uses existing safe engines.
export const WARDEN_NEW=WARDEN_PHASES.map((phase,i)=>[
 {attack:`${['時刻','蒼空','地殻','雷鳴','終刻'][i]}・連鎖衝撃`,shape:'circle',radius:4+i*.35,damage:8+i*2,effect:phase.effect,strikes:3},
 {attack:`${['時刻','蒼空','地殻','雷鳴','終刻'][i]}・収束十字`,motion:'cross',shape:'cross',radius:6+i*.5,width:.85+i*.1,damage:9+i*2,effect:phase.effect,reverse:true}
]);
export function inWardenWarning(player,aim,attack){
 const x=player.x-aim.x,z=player.z-aim.z;
 if(Math.abs(player.y-aim.y)>3)return false;
 if(attack.shape==='cross')return (Math.abs(x)<=attack.radius&&Math.abs(z)<=attack.width)||(Math.abs(z)<=attack.radius&&Math.abs(x)<=attack.width);
 if(attack.shape==='line')return attack.axis==='x'?Math.abs(z)<=attack.width&&Math.abs(x)<=attack.radius:Math.abs(x)<=attack.width&&Math.abs(z)<=attack.radius;
 if(attack.shape==='lanes'){const along=attack.axis==='x'?x:z,side=attack.axis==='x'?z:x;return Math.abs(along)<=attack.radius&&[-attack.offset,0,attack.offset].some(lane=>Math.abs(side-lane)<=attack.width);}
 if(attack.shape==='zones')return [-attack.offset,0,attack.offset].some(lane=>Math.hypot(x-lane,z)<=attack.radius);
 if(attack.shape==='square')return Math.abs(x)<=attack.radius&&Math.abs(z)<=attack.radius;
 if(attack.shape==='twin')return Math.hypot(x-attack.offset,z)<=attack.radius||Math.hypot(x+attack.offset,z)<=attack.radius;
 const d=Math.hypot(x,z);
 return d<=attack.radius&&(attack.shape!=='annulus'||d>=attack.inner);
}
export function wardenPhase(hp,max=5000){
 const ratio=max>0?Math.max(0,Math.min(1,hp/max)):1;
 if(ratio<=.2)return 4;
 if(ratio<=.4)return 3;
 if(ratio<=.6)return 2;
 if(ratio<=.8)return 1;
 return 0;
}
// 設計書 §8-1: 秒間5。パリィ成功時は10秒停止。
export const WARDEN_HEAL_PER_SECOND=5;
// Endgame design values: weaker gear can be lethal. Separate attacks and
// strikes may overlap; Bedrock mitigation and real TTK remain unmeasured.
export const WARDEN_DAMAGE_MULTIPLIER=3;
// Three separately warned strikes use half the single-strike multiplier.
export const WARDEN_COMBO_MULTIPLIER=1.5;
// Later forms compress the previous extreme damage spike; floorTotal is
// assigned by wardenPatterns against the corresponding earlier-form attack.
export function wardenAttackDamage(attack,warded=false,phase=0){
 const strikes=attack.strikes>1?attack.strikes:1;
 const base=attack.damage*(strikes>1?WARDEN_COMBO_MULTIPLIER:WARDEN_DAMAGE_MULTIPLIER);
 let total=base*strikes;
 if(phase>=3){
  total=Math.max(total*(2.6/3),attack.floorTotal??0);
  if(phase>=4)total=Math.min(56,total);
 }
 return total/strikes*(warded?.5:1);
}
export const WARDEN_RECOVERY_TICKS=20;
// Every fifth selection belongs to the same source form. Final starts with its
// own attack, then alternates through forms 1–4 before repeating that order.
export function wardenPatterns(phase){
 const form=i=>[WARDEN_PHASES[i],WARDEN_ALTERNATES[i],...WARDEN_EXTRA[i],...WARDEN_MOVING[i],...WARDEN_NEW[i],...WARDEN_ADVANCED[i],...WARDEN_EXTRA_PATTERNS[i]];
 if(phase<3)return form(phase);
 const third=form(2),fourth=form(3).map((attack,i)=>({...attack,floorTotal:wardenAttackDamage(third[i])*(third[i].strikes??1)}));
 if(phase===3)return fourth;
 const fourthTotals=fourth.map(a=>wardenAttackDamage(a,false,3)*(a.strikes??1));
 const groups=[4,0,1,2,3].map(i=>form(i)),all=[];
 for(let i=0;i<groups[0].length;i++)for(const group of groups)all.push({...group[i],floorTotal:fourthTotals[i]});
 return all;
}
const MUSIC_TICKS=[937,1372,613,1325,747];
export function setupWardenBoss({world,system,property,report,isEvading=()=>false,tryParry=()=>false,spendParry=()=>false,musicMuted=()=>false,musicSuppressed=()=>false,healthMultiplier=()=>1,decision,isGuarding=()=>false,allowSummon=()=>true}){
 const states=new Map(),music=new Map(),damageGate=createWardenDamageGate();
 function clearMusic(id){const m=music.get(id);if(!m)return;try{m.sound?.stop();}catch{}music.delete(id);}
 function musicActive(id){return music.has(id);}
 function updateMusic(p,e,t){
  let muted=true;try{muted=musicMuted(p);}catch{}
  let alive=true;try{const h=p.getComponent('minecraft:health');if(h&&h.currentValue<=0)alive=false;}catch{}
  if(!e||!valid(p)||!alive||muted||musicSuppressed(p,e)||world.getDifficulty()===Difficulty.Peaceful){clearMusic(p.id);return;}
  const phase=states.get(e.id)?.phase;
  if(!(phase>=0&&phase<5)){clearMusic(p.id);return;}
  let m=music.get(p.id);
  if(!m||m.boss!==e.id||m.phase!==phase){clearMusic(p.id);m={boss:e.id,phase,nextAt:t};music.set(p.id,m);}
  if(t>=m.nextAt){
   try{m.sound?.stop();}catch{}
   m.sound=undefined;
   try{m.sound=p.playSound(`hakkai.warden_phase_${phase+1}`,{volume:.8,pitch:1});m.nextAt=t+MUSIC_TICKS[phase];}
   catch{m.nextAt=t+100;}
  }
 }
 const valid=p=>p?.isValid&&p.typeId==='minecraft:player'&&p.getGameMode()!==GameMode.Creative&&p.getGameMode()!==GameMode.Spectator;
 const swords=setupWardenSwords({world,validPlayer:valid,isEvading,damageCause:EntityDamageCause.entityAttack,damageGate});
 const modes=setupWardenModes({validPlayer:valid,isEvading,damageCause:EntityDamageCause.entityAttack,swords,decision,damageGate});
 // 大技：停止・反転・炎の雨・光線・分身・雷・隆起・パリィ必須・連携・召喚。
 const finale=setupWardenFinale({world,system,dimensionId:WARDEN_DIMENSION,valid,isEvading,tryParry,isGuarding,gate:damageGate,allowSummon,report,
  onParried:(e,t)=>{const s=states.get(e.id);if(!s)return;clearAttacks(s);s.hadAttack=false;s.nextAt=t+PARRY_STOP;s.stopHealUntil=t+PARRY_STOP;s.lastHeal=t;s.nextFinaleAt=t+PARRY_STOP+FINALE_GAP;s.frozenUntil=t+PARRY_STOP;modes.reset(e,t);cancelWardenFlight(e,s,t);
   try{e.addEffect('slowness',PARRY_STOP,{amplifier:10,showParticles:true});}catch{}wardenParried(e,s.phase);}});
 function telegraph(d,aim,attack){
  let ok=true;const dot=(x,z)=>{try{d.spawnParticle('hakkai:warning_marker',{x:aim.x+x,y:aim.y+.15,z:aim.z+z});}catch{ok=false;}};
  const circle=radius=>{for(let i=0;i<20;i++){const a=i*Math.PI/10;dot(Math.cos(a)*radius,Math.sin(a)*radius);}};
  if(attack.shape==='cross'){
   const w=attack.width,r=attack.radius;
   // Outline all 12 edges of the cross, including the ends.
   const corners=[[-w,-r],[w,-r],[w,-w],[r,-w],[r,w],[w,w],[w,r],[-w,r],[-w,w],[-r,w],[-r,-w],[-w,-w]];
   for(let i=0;i<corners.length;i++){
    const a=corners[i],b=corners[(i+1)%corners.length];
    const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])));
    for(let j=0;j<steps;j++)dot(a[0]+(b[0]-a[0])*j/steps,a[1]+(b[1]-a[1])*j/steps);
   }
  }else if(attack.shape==='line'||attack.shape==='square'||attack.shape==='lanes'){
   const x=attack.shape==='square'?attack.radius:attack.width,z=attack.radius;
   const nx=Math.max(1,Math.ceil(2*x/.75)),nz=Math.max(1,Math.ceil(2*z/.75));
   const mark=(side,along)=>attack.axis==='x'?dot(along,side):dot(side,along);
   for(const lane of attack.shape==='lanes'?[-attack.offset,0,attack.offset]:[0]){
    for(let i=0;i<=nx;i++){const v=lane-x+2*x*i/nx;mark(v,-z);mark(v,z);}
    for(let i=0;i<=nz;i++){const v=-z+2*z*i/nz;mark(lane-x,v);mark(lane+x,v);}
   }
  }else if(attack.shape==='twin'||attack.shape==='zones'){
   for(const x of attack.shape==='zones'?[-attack.offset,0,attack.offset]:[-attack.offset,attack.offset])for(let i=0;i<20;i++){const a=i*Math.PI/10;dot(x+Math.cos(a)*attack.radius,Math.sin(a)*attack.radius);}
  }else{circle(attack.radius);if(attack.shape==='annulus')circle(attack.inner);}
  return ok;
 }
 function hasFushiTotem(p){
  try{
   if(p.getComponent('minecraft:equippable')?.getEquipment(EquipmentSlot.Offhand)?.typeId==='hakkai:fushi_totem')return true;
   const c=p.getComponent('minecraft:inventory')?.container;
   if(c)for(let i=0;i<c.size;i++)if(c.getItem(i)?.typeId==='hakkai:fushi_totem')return true;
  }catch{}return false;
 }
 function followUp(e,slot,pending,t){
  if(!(pending.remaining>1))return false;
  const warned=[];
  for(const p of world.getAllPlayers())if(pending.warned.includes(p.id)&&valid(p)&&p.dimension.id===WARDEN_DIMENSION)try{
   p.sendMessage(`§c${pending.attack.attack}：次の一撃！ 光の範囲から離れよう（約1秒）`);warned.push(p.id);
   try{p.playSound('random.orb',{volume:.35,pitch:1.4});}catch{}
  }catch{}
  if(!warned.length||!telegraph(e.dimension,pending.aim,pending.attack))return false;
  slot.pending={...pending,warned,at:t+20,remaining:pending.remaining-1};return true;
 }
 function clearAttacks(s){s.attackSerial=(s.attackSerial??0)+1;s.pending=undefined;s.active=undefined;s.extra=undefined;s.hadAttack=false;}
 function busy(s){return !!(s.pending||s.active||s.extra?.pending||s.extra?.active);}
 function tickEntity(e,t){
  let s=states.get(e.id);
  if(!s){
   let saved=-1;
   for(const read of [()=>e.getDynamicProperty('hakkai:warden_phase'),()=>e.getProperty('hakkai:form')])try{const v=read();if(Number.isInteger(v)&&v>=0&&v<5)saved=Math.max(saved,v);}catch{}
   const seed=String(e.id).split('').reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,5381);
   s={lastTick:-1,lastHeal:t,nextAt:t+80,phase:saved,phaseDirty:saved>=0,index:0,stopHealUntil:0,brain:createWardenBrain(seed)};states.set(e.id,s);
  }
  if(s.lastTick===t)return;s.lastTick=t;
  if(isOutsideWardenArena(e)){
   // Never resolve or begin a damaging attack while the boss is out of bounds,
   // even when safe relocation fails. No catch-up healing on eventual return.
   clearAttacks(s);finale.cancel(e);s.nextAt=t+100;s.lastHeal=t;
   modes.reset(e,t);swords.tick(e,s.phase,t,{paused:true});
   cancelWardenFlight(e,s,t);rescueWarden(e);return;
  }
  if(world.getDifficulty()===Difficulty.Peaceful){clearAttacks(s);finale.cancel(e);s.lastHeal=t;modes.reset(e,t);swords.tick(e,s.phase,t,{peaceful:true});cancelWardenFlight(e,s,t);updateWardenAppearance(e,s,Math.max(0,s.phase),t,{peaceful:true});return;}
  const h=e.getComponent('minecraft:health');if(!h)return;
  const phase=Math.max(s.phase,wardenPhase(h.currentValue,h.effectiveMax));
  if(phase!==s.phase){
   const previous=s.phase;s.phase=phase;s.index=0;s.phaseDirty=true;
   if(previous>=0){clearAttacks(s);finale.cancel(e);s.nextAt=t+40;if(phase>=2)s.nextFinaleAt=Math.min(s.nextFinaleAt??Infinity,t+160);}
   if(previous>=0)wardenTransition(e,phase);
   for(const p of e.dimension.getPlayers({location:e.location,maxDistance:45}))try{p.sendMessage(`§d時空の管理者：${WARDEN_PHASES[phase].name}`);}catch{}
  }
  let participants=[];try{participants=e.dimension.getPlayers({location:e.location,maxDistance:45}).filter(valid);}catch{}
  observeWarden(s.brain,e,participants,t,{isEvading});
  const situation=wardenSituation(s.brain,e,participants,t);
  s.situation=situation;
  const mode=modes.tick(e,s,phase,t,{busy:busy(s),paused:t<(s.stopHealUntil??0)});
  swords.tick(e,phase,t,{paused:t<(s.stopHealUntil??0),brain:s.brain,situation});
  // Retry a failed write rather than losing an irreversible transition on reload.
  if(s.phaseDirty&&t>=(s.phaseSaveRetry??0)){try{e.setDynamicProperty('hakkai:warden_phase',phase);s.phaseDirty=false;}catch{s.phaseSaveRetry=t+20;}}
  const flightBusy=updateWardenAppearance(e,s,phase,t,{idle:!busy(s)&&!mode.enabled,controlledFlight:mode.flying});
  if(s.takeoffAt===t&&(phase===1||phase===4))s.nextAt=Math.min(s.nextAt,t+20);
  try{if(s.takeoffAt!==undefined&&e.isOnGround===false&&(t-s.takeoffAt)%12===0)wardenFlightAura(e,phase);}catch{}
  // If a flight begun attack goes too high for a close counter, stop it rather
  // than resolving a warning that the player could not reasonably parry.
  if(s.flightUnsafe&&[s,s.extra].some(slot=>slot?.pending?.airborne||slot?.active?.airborne)){
   clearAttacks(s);s.nextAt=t+100;
  }
  steerWarden(e,s,phase,t,{idle:!busy(s)&&!mode.active,brain:s.brain,situation});
  // Tick-driven healing stops when no player is loading the boss; never grant
  // a large burst when a chunk reloads after a long absence.
  const seconds=Math.min(2,Math.floor((t-Math.max(s.lastHeal,s.stopHealUntil))/20));
  if(t<s.stopHealUntil)s.lastHeal=t;
  else if(seconds>0){try{h.setCurrentValue(Math.min(h.effectiveMax,h.currentValue+seconds*WARDEN_HEAL_PER_SECOND/Math.max(1,healthMultiplier(e))));}catch{}s.lastHeal=t;}
  // Two independently telegraphed slots; a player takes at most one hit
  // per tick even when both fronts overlap. Parry/stagger clears both.
  const hitThisTick=new Set();
  const attackSerial=s.attackSerial??0;
  for(const slot of [s,s.extra].filter(Boolean)){
   if(slot.active){
    const m=slot.active;
    const people=world.getAllPlayers().filter(p=>m.warned.includes(p.id)&&valid(p)&&p.dimension.id===WARDEN_DIMENSION&&!isEvading(p));
    const result=advanceMoving(e.dimension,m,t,people);
    for(const p of result.targets){
     m.hit.add(p.id);
     if(hitThisTick.has(p.id))continue;
     hitThisTick.add(p.id);
     if(tryParry(p,e)){if((s.attackSerial??0)!==attackSerial)break;continue;}
     if(!damageGate.allows(e,p,m.phase,t))continue;
     let hit=false;try{hit=Boolean(p.applyDamage(wardenAttackDamage(m.attack,false,m.phase),{cause:EntityDamageCause.entityAttack,damagingEntity:e}));}catch{}
     if(hit)damageGate.record(e,p,m.phase,t);
     if(hit)try{p.addEffect(m.attack.effect,60,{amplifier:0,showParticles:false});}catch{}
    }
    if(result.done)slot.active=undefined;
   }else if(slot.pending&&t>=slot.pending.at){
    const pending=slot.pending,{warned,aim,attack,at}=pending;slot.pending=undefined;
    if(t===at){
     if(attack.motion){
      if(telegraph(e.dimension,aim,attack)){
       slot.active=startMoving(aim,attack,pending.phase,warned,t);slot.active.airborne=pending.airborne;
       wardenStrikePose(e,pending.phase);
       for(const p of world.getAllPlayers())if(warned.includes(p.id)&&valid(p)&&p.dimension.id===WARDEN_DIMENSION)try{p.playSound('random.explode',{volume:.35,pitch:1.15});}catch{}
      }
     }else{
      wardenImpact(e,aim,attack,pending.phase,inWardenWarning);
      for(const p of world.getAllPlayers())if(warned.includes(p.id)&&valid(p)&&p.dimension.id===WARDEN_DIMENSION)try{p.playSound('random.explode',{volume:.4,pitch:.9+pending.phase*.1});}catch{}
      for(const p of world.getAllPlayers())if(warned.includes(p.id)&&valid(p)&&p.dimension.id===WARDEN_DIMENSION&&inWardenWarning(p.location,aim,attack)&&!isEvading(p)&&!hitThisTick.has(p.id)){
       hitThisTick.add(p.id);
       if(tryParry(p,e)){if((s.attackSerial??0)!==attackSerial)break;continue;}
       if(!damageGate.allows(e,p,pending.phase,t))continue;
       const warded=attack.totemWard&&hasFushiTotem(p);
       let hit=false;try{hit=Boolean(p.applyDamage(wardenAttackDamage(attack,warded,pending.phase),{cause:EntityDamageCause.entityAttack,damagingEntity:e}));}catch{}
       if(hit)damageGate.record(e,p,pending.phase,t);
       if(hit){const tier=wardenLaunchTier(attack);if(tier)launchPlayer(p,e.location,tier,{guarding:isGuarding(p)});}
       if(hit&&warded)try{p.sendMessage('§dFUSHIのトーテムが月光の審判を和らげた！');}catch{}
       if(hit)try{p.addEffect(attack.effect,60,{amplifier:0,showParticles:false});}catch{}
      }
      if((s.attackSerial??0)===attackSerial)followUp(e,slot,pending,t);
     }
    }
   }else if(slot.pending&&(t===slot.pending.at-20||t===slot.pending.at-10))wardenCharge(e,slot.pending.phase,t===slot.pending.at-20?1:2);
   // A successful scripted parry calls stagger synchronously, so never run
   // another detached slot or resurrect a follow-up after it.
   if((s.attackSerial??0)!==attackSerial)break;
  }
  if(!busy(s)&&s.hadAttack){s.hadAttack=false;s.extra=undefined;s.nextAt=t+WARDEN_RECOVERY_TICKS;}
  const finaleBusy=decision?.finale!==false&&finale.tick(e,s,phase,t,participants,{idle:!busy(s)&&!flightBusy&&!mode.active&&t>=(s.frozenUntil??0)});
  if(!busy(s)&&!finaleBusy&&!flightBusy&&!mode.active&&t>=s.nextAt){
   const targets=e.dimension.getPlayers({location:e.location,maxDistance:45}).filter(valid);
   targets.sort((a,b)=>Math.hypot(a.location.x-e.location.x,a.location.z-e.location.z)-Math.hypot(b.location.x-e.location.x,b.location.z-e.location.z));
   if(!targets.length){s.nextAt=t+40;return;}
   const patterns=wardenPatterns(phase);
   let firstTarget;
   for(let n=0;n<2;n++){
   const p=decision?.target?.(s.brain,situation,targets,n)??chooseWardenTarget(s.brain,situation,{avoidId:n?firstTarget:undefined});
   if(!p||!targets.some(x=>x.id===p.id))continue;
   if(n===0)firstTarget=p.id;
   const attack=decision?.attack?.(s.brain,patterns,situation,p)??chooseWardenAttack(s.brain,patterns,situation,p);
   if(!attack||!patterns.includes(attack))continue;
   const aim={...p.location};
   const instruction=attack.motion==='wave'?(attack.reverse?'光の輪が外から中心へ収束する':'光の輪が中心から外へ広がる'):
    attack.motion==='twinwave'?(attack.reverse?'二つの輪が外から中心へ収束する':'二つの輪から光が広がる'):
    attack.motion==='cross'?(attack.reverse?'十字の光が外から中心へ収束する':'十字の光が中心から広がる'):
    attack.motion==='sweep'?(attack.reverse?'光の刃が反時計回りに回転する':'光の刃が時計回りに回転する'):
    attack.motion==='zones'?(attack.reverse?'三つの輪が東から西へ順に光る':'三つの輪が西から東へ順に光る'):
    attack.motion==='barrage'?`三本の道を弾が${attack.axis==='x'?(attack.reverse?'西':'東'):(attack.reverse?'北':'南')}へ流れる`:
    attack.motion==='bolt'?`光の道を弾が${attack.axis==='x'?(attack.reverse?'西':'東'):(attack.reverse?'北':'南')}へ流れる`:
    attack.shape==='cross'?'十字の光から離れよう':attack.shape==='annulus'?'二重の輪の間から離れよう（中央も安全）':attack.shape==='line'?'光の直線から離れよう':attack.shape==='square'?'光の四角から離れよう':attack.shape==='twin'?'二つの輪から離れよう':'光の輪から離れよう';
   const warned=[];
   for(const player of targets)try{
    player.sendMessage(`§c${attack.attack}：${instruction}（約2秒）。直前にしゃがみ近接攻撃でパリィ（スタミナ15）`);warned.push(player.id);
    try{player.playSound('random.orb',{volume:.35,pitch:1});}catch{}
   }catch{}
   if(!warned.includes(p.id))continue;
   if(!telegraph(e.dimension,aim,attack))continue;
   rememberWardenAttack(s.brain,attack);
   wardenCharge(e,phase,0);
   const slot=n===0?s:(s.extra={});
   slot.pending={warned,aim,attack,phase,airborne:(phase===1||phase===4)&&s.takeoffAt!==undefined,at:t+40,remaining:attack.strikes??1};s.hadAttack=true;
   }
   if(!busy(s))s.nextAt=t+100;
  }
 }
 function tick(p,t){
  if(p.dimension.id!==WARDEN_DIMENSION){clearMusic(p.id);return;}
  try{
   if(t%40===0)swords.sweep(p.dimension);
   const bosses=p.dimension.getEntities({type:'hakkai:time_warden',location:p.location,maxDistance:60,closest:1});
   const e=bosses[0];if(e)tickEntity(e,t);
   const near=e&&e.isValid&&Math.hypot(e.location.x-p.location.x,e.location.y-p.location.y,e.location.z-p.location.z)<=45?e:undefined;
   updateMusic(p,near,t);
  }catch(err){clearMusic(p.id);if(t%200===0)report('時空の管理者',err);}
  for(const [id,s] of states)if(t-s.lastTick>2400){states.delete(id);swords.forget(id);modes.forget(id);finale.forget(id);damageGate.clear(id);}
 }
 // A close-range counter, not a generic damage cancel: only the warned,
 // endangered player can parry the scripted attack during its last 8 ticks.
 function onMeleeParry({damagingEntity:p,hitEntity:e}){
  if(!valid(p)||!p.isSneaking||!e?.isValid||e.typeId!=='hakkai:time_warden'||p.dimension.id!==WARDEN_DIMENSION||e.dimension.id!==WARDEN_DIMENSION)return false;
  if(world.getDifficulty()===Difficulty.Peaceful)return false;
  const s=states.get(e.id),t=system.currentTick;
  if(!s||Math.hypot(p.location.x-e.location.x,p.location.z-e.location.z)>5||Math.abs(p.location.y-e.location.y)>3)return false;
  const pending=[s.pending,s.extra?.pending].find(q=>q&&t>=q.at-8&&t<q.at&&q.warned.includes(p.id)&&inWardenWarning(p.location,q.aim,q.attack));
  if(!pending)return false;
  try{if(!spendParry(p,15))return false;}catch{return false;}
  recordWardenParry(s.brain,p,t);
  clearAttacks(s);finale.cancel(e);s.hadAttack=false;s.nextAt=t+40;s.stopHealUntil=t+200;s.lastHeal=t;modes.reset(e,t);cancelWardenFlight(e,s,t);
  for(const player of e.dimension.getPlayers({location:e.location,maxDistance:45}))try{player.sendMessage('§bパリィ成功！ 攻撃を中断し、回復を10秒止めた。');}catch{}
  wardenParried(e,s.phase);
  return true;
 }
 function stagger(e,t){
  const s=states.get(e?.id);if(!s||e.typeId!=='hakkai:time_warden')return;
  clearAttacks(s);finale.cancel(e);s.hadAttack=false;s.nextAt=Math.max(s.nextAt,t+40);s.stopHealUntil=Math.max(s.stopHealUntil,t+200);s.lastHeal=t;modes.reset(e,t);cancelWardenFlight(e,s,t);
 }
 function onHurt({hurtEntity:e,damageSource,damage}){
  if(e?.typeId!=='hakkai:time_warden'||!e.isValid)return;
  const s=states.get(e.id);let p=damageSource?.damagingEntity;
  try{if(p?.typeId!=='minecraft:player')p=damageSource?.damagingProjectile?.getComponent('minecraft:projectile')?.owner;}catch{return;}
  if(!s||!valid(p)||p.dimension?.id!==e.dimension?.id)return;
  recordWardenHurt(s.brain,p,damage,system.currentTick,damageSource?.cause);
 }
 function onDeath({deadEntity,damageSource}){
  if(deadEntity?.typeId!=='hakkai:time_warden')return;
  modes.onDeath(deadEntity);swords.onDeath(deadEntity);finale.onDeath(deadEntity);
  states.delete(deadEntity.id);damageGate.clear(deadEntity.id);for(const [id,m] of music)if(m.boss===deadEntity.id)clearMusic(id);
 }
 function finaleName(e){return finale.active(e);}
 return {tick,onDeath,onHurt,onMeleeParry,stagger,clearMusic,musicActive,finaleName};
}
