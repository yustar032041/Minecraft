// プレイヤーの体幹（Epic Fight／隻狼 風）。
// ・敵の攻撃を受けると体幹が削れる。ガードの上からでも削れる（ガード中は1.6倍）。
// ・重撃・崩しの技はさらに削る。強靭の技の最中や、ジャスト回避・弾きでは削れにくい／回復する。
// ・尽きると「体勢崩れ」：約2秒、攻撃・ロール・ガード・弾きができず、受けるダメージが増える。
// ・しばらく攻撃を受けなければ回復する。体力が少ないほど回復が遅い。
// before-event からは状態を変えるだけ（absorb）。効果・音・表示は system.run で後から行う。
import {GameMode} from '@minecraft/server';
export const PLAYER_POISE=Object.freeze({max:100,armorBonus:5,breakTicks:40,graceTicks:60,regenDelay:50,regen:3,guardScale:1.6,brokenDamage:1.25,armoredDamage:.8,recentTicks:40});
const ARMOR_SLOTS=['Head','Chest','Legs','Feet'];
// 1回の被弾で削れる量（純関数）。
export function playerPoiseDamage(damage,{guarded=false,heavy=false,guardbreak=false,armored=false,boss=false,cause}={}){
 if(!Number.isFinite(damage)||damage<=0)return 0;
 let v=damage*5;
 if(cause==='projectile')v*=.6;
 if(guarded)v*=PLAYER_POISE.guardScale*(guardbreak?1.9:1);
 if(heavy)v*=2;
 if(boss)v*=1.3;
 if(armored)v*=.3;
 return Math.round(v);
}
// 回復量（純関数）。体力の割合が低いほど遅い。ガード中は半分。
export function playerPoiseRegen(hpRatio,guarding){
 const r=Number.isFinite(hpRatio)?Math.max(0,Math.min(1,hpRatio)):1;
 return PLAYER_POISE.regen*(.4+.6*r)*(guarding?.5:1);
}
export function setupPlayerPoise({system,notice=()=>{},report=()=>{},isGuarding=()=>false,interval=2,maxFor}){
 const states=new Map();
 function maximum(p){
  if(typeof maxFor==='function')try{const m=maxFor(p);if(Number.isFinite(m)&&m>0)return m;}catch{}
  let n=0;try{const eq=p.getComponent('minecraft:equippable');for(const s of ARMOR_SLOTS)if(eq?.getEquipment(s))n++;}catch{}
  return PLAYER_POISE.max+n*PLAYER_POISE.armorBonus;
 }
 function state(p){let s=states.get(p.id);if(!s){s={value:maximum(p),max:maximum(p),lastHit:-9999,brokenUntil:0,graceUntil:0,player:p};states.set(p.id,s);}s.player=p;return s;}
 const broken=(p,t=system.currentTick)=>{const s=states.get(p?.id);return !!s&&t<s.brokenUntil;};
 const recentlyHurt=(p,t=system.currentTick)=>{const s=states.get(p?.id);return !!s&&t-s.lastHit<=PLAYER_POISE.recentTicks;};
 // before-event 内で呼ぶ：状態だけを変え、崩れたら true を返す（演出は後で）。
 function absorb(p,damage,opts={}){
  try{
   if(p?.typeId!=='minecraft:player')return false;
   const t=system.currentTick,s=state(p);s.lastHit=t;
   if(t<s.brokenUntil)return false;
   const loss=playerPoiseDamage(damage,opts);if(!loss)return false;
   s.value=Math.max(0,s.value-loss);
   if(s.value>0||t<s.graceUntil){if(s.value<=0)s.value=1;return false;}
   s.recover=true;s.brokenUntil=t+PLAYER_POISE.breakTicks;s.graceUntil=s.brokenUntil+PLAYER_POISE.graceTicks;
   system.run(()=>onBreak(p,s));
   return true;
  }catch(err){report('体幹（被弾）',err);return false;}
 }
 function onBreak(p,s){
  try{
   if(!p?.isValid)return;
   try{p.addEffect('slowness',PLAYER_POISE.breakTicks,{amplifier:3,showParticles:false});}catch{}
   try{p.addEffect('weakness',PLAYER_POISE.breakTicks,{amplifier:1,showParticles:false});}catch{}
   try{p.onScreenDisplay?.setTitle?.('§c体勢崩れ',{subtitle:'§7攻撃・ロール・ガードができない',fadeInDuration:0,stayDuration:30,fadeOutDuration:8});}catch{}
   try{p.playSound('random.anvil_land',{volume:.8,pitch:.6});}catch{}
   try{p.dimension.spawnParticle('minecraft:critical_hit_emitter',{x:p.location.x,y:p.location.y+2.1,z:p.location.z});}catch{}
  }catch(err){report('体勢崩れ',err);}
 }
 // 弾き・ジャスト回避など、体幹を戻す行動。
 function restore(p,amount){try{const s=state(p);if(system.currentTick<s.brokenUntil)return;s.value=Math.min(s.max,s.value+Math.max(0,amount));}catch{}}
 function tick(t=system.currentTick){
  for(const [id,s] of states){
   const p=s.player;
   try{
    if(!p?.isValid){states.delete(id);continue;}
    s.max=maximum(p);
    if(t<s.brokenUntil)continue;
    if(s.recover){s.recover=false;s.value=Math.max(s.value,Math.round(s.max*.5));s.lastHit=Math.min(s.lastHit,t-PLAYER_POISE.regenDelay);}
    if(t-s.lastHit<PLAYER_POISE.regenDelay&&s.value>0)continue;
    if(s.value>=s.max){if(t-s.lastHit>400&&t>=s.graceUntil)states.delete(id);continue;}
    let hp=1;try{const h=p.getComponent('minecraft:health');hp=h.currentValue/h.effectiveMax;}catch{}
    let mode;try{mode=p.getGameMode();}catch{}
    const fast=mode===GameMode.Creative?99:1;
    s.value=Math.min(s.max,s.value+playerPoiseRegen(hp,isGuarding(p))*interval*fast);
   }catch(err){report('体幹（回復）',err);}
  }
 }
 function hud(p,t=system.currentTick){
  const s=states.get(p?.id);if(!s)return '';
  if(t<s.brokenUntil)return `§c体勢崩れ ${((s.brokenUntil-t)/20).toFixed(1)}秒`;
  if(s.value>=s.max)return '';
  const n=Math.max(0,Math.min(10,Math.round(s.value/s.max*10)));
  const color=n<=3?'§c':n<=6?'§e':'§f';
  return n>6?'':`${color}体幹 ${'|'.repeat(n)}§8${'|'.repeat(10-n)}`;
 }
 function value(p){const s=states.get(p?.id);return s?{value:s.value,max:s.max,broken:broken(p)}:{value:maximum(p),max:maximum(p),broken:false};}
 function clear(id){states.delete(id);}
 let handle;
 try{if(typeof system.runInterval==='function')handle=system.runInterval(()=>tick(system.currentTick),interval);}catch{}
 return {absorb,restore,broken,recentlyHurt,tick,hud,value,clear,stop(){try{if(handle!==undefined)system.clearRun?.(handle);}catch{}}};
}
