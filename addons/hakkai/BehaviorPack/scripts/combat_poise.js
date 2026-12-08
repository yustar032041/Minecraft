import {EntityDamageCause} from '@minecraft/server';
import {mobContent} from './mob_content.js';
import {isCombatTarget} from './combat_resonance.js';
import {isTengaiMajor,tengaiPoise} from './tengai_link.js';

// 体幹（ポイズ）: every hostile target has a hidden poise gauge. Player hits
// wear it down (heavier weapons, third combo hits, plunges, counters, parries
// and ultimates count more). When it breaks the target is staggered through
// the shared stagger path (scripted bosses cancel their attack, ordinary AI
// melee is suppressed) and the next player hit is a 致命の一撃 for bonus
// damage. Bosses have large gauges and a recovery period after each break.
// Runtime-only state; nothing is written to the world.
export const MAJOR_POISE=Object.freeze({
 'hakkai:time_warden':260,'hakkai:eclipse_colossus':220,'hakkai:fushi_chief':140,
 'minecraft:wither':200,'minecraft:ender_dragon':200,'minecraft:warden':200
});
export const KIND_POISE=Object.freeze({'ハンマー':1.6,'斧':1.35,'槍':1,'剣':1,'扇':.8,'弓':.6,'杖':.7,'盾':1.2});
export const REGEN_DELAY=60,BREAK_TICKS=60,BOSS_BREAK_TICKS=40,BOSS_RECOVER=400,HUD_TICKS=120;
export const isMajor=typeId=>Object.hasOwn(MAJOR_POISE,typeId)||/^hakkai:(?:(?:king_)?guardian_[0-7]|keeper_[0-9]|titan_lord_(?:[0-9]|1[0-9]|2[0-3]))$/.test(typeId??'');
export function poiseMax(typeId,maxHealth){
 if(Object.hasOwn(MAJOR_POISE,typeId))return MAJOR_POISE[typeId];
 if(/^hakkai:king_guardian_[0-7]$/.test(typeId))return 200;
 if(/^hakkai:keeper_[0-9]$/.test(typeId))return 180;
 if(/^hakkai:titan_lord_(?:[0-9]|1[0-9]|2[0-3])$/.test(typeId))return 240;
 if(/^hakkai:guardian_[0-7]$/.test(typeId))return 160;
 if(/^hakkai:ender_[0-7]$/.test(typeId))return 60;
 const hp=Number.isFinite(maxHealth)&&maxHealth>0?maxHealth:20;
 return Math.round(Math.max(12,Math.min(80,hp*.8)));
}
// Poise damage of one accepted hit. `source` refines the multiplier.
export function poiseDamage({damage=0,kind,stage=1,aerial=false,counter=false,source='hit',poiseScale=1}={},max=60,major=false){
 if(source==='parry')return Math.ceil(max*(major?.25:.4));
 let v=Math.max(0,Math.min(60,damage))*.6*(KIND_POISE[kind]??1);
 if(stage===3)v*=1.5;if(aerial)v*=1.4;if(counter)v*=1.5;if(source==='ultimate')v*=2;if(source==='skill')v*=1.25;
 // 技の特徴（重撃・崩し・昏倒）による倍率。異常値は無視して最大2.5倍。
 if(Number.isFinite(poiseScale)&&poiseScale>0)v*=Math.min(2.5,poiseScale);
 return Math.round(v*10)/10;
}
// Bonus damage of a 致命の一撃 (critical hit on a broken guard).
export const fatalBonus=(damage,major)=>Math.max(2,Math.min(major?60:40,Math.round(Math.max(0,damage)*(major?.6:1))));
const NAMES=Object.freeze({'hakkai:time_warden':'時空の管理者','hakkai:eclipse_colossus':'終焉の八界王','hakkai:fushi_chief':'FUSHIのチーフ','minecraft:wither':'ウィザー','minecraft:ender_dragon':'エンダードラゴン','minecraft:warden':'ウォーデン'});
export function poiseLabel(e){
 try{if(e?.nameTag)return e.nameTag;}catch{}
 const id=e?.typeId??'';
 if(NAMES[id])return NAMES[id];
 const m=mobContent.get(id);if(m?.name)return m.name;
 if(/^hakkai:king_guardian_/.test(id))return '守護影';
 if(/^hakkai:guardian_/.test(id))return '守護獣';
 if(/^hakkai:ender_/.test(id))return '界渡り';
 return '敵';
}
// ASCII only: the Switch/Japanese font draws ■□ as empty boxes.
const bar=(v,max,n=10)=>{const k=Math.max(0,Math.min(n,Math.round(v/max*n)));return '|'.repeat(k)+'§8'+'|'.repeat(n-k);};
export function setupCombatPoise({system,stagger=()=>{},label=poiseLabel,report=()=>{}}){
 const gauges=new Map(),pending=new Map(),focus=new Map(),fatalHits=new Map();
 const now=()=>system.currentTick;
 function healthMax(e){try{const h=e.getComponent('minecraft:health');return h?.effectiveMax;}catch{return undefined;}}
 function gauge(e,t){
  let g=gauges.get(e.id);
  if(!g){if(gauges.size>=1024)for(const [id,x] of gauges)if(t-x.last>600)gauges.delete(id);
   const tp=tengaiPoise(e),max=tp??poiseMax(e.typeId,healthMax(e));g={max,value:max,last:t,brokenUntil:0,recoverUntil:0,fatalUsed:false,major:tp!==undefined||isMajor(e.typeId),entity:e};gauges.set(e.id,g);}
  // 天蓋戦争の将・災厄は、後から知らせが届く（姿を変えたときも）。届いたら大物の体幹に切り替える
  else if(!g.major&&isTengaiMajor(e)){const tp=tengaiPoise(e);if(tp!==undefined){g.max=tp;g.value=tp;g.major=true;}}
  g.entity=e;
  return g;
 }
 // Richer details for an action hit, consumed by the matching hurt event.
 function note(p,target,info){try{pending.set(`${p.id}|${target.id}`,{...info,at:now()});}catch{}}
 function broken(e,t=now()){const g=gauges.get(e?.id);return !!g&&t<g.brokenUntil;}
 function apply(p,target,info){
  const t=now();if(!target?.isValid)return {};
  const g=gauge(target,t);focus.set(p.id,{id:target.id,until:t+HUD_TICKS});
  // A 致命の一撃 is the first player hit landing on a broken guard.
  if(t<g.brokenUntil&&!g.fatalUsed&&info.source!=='fatal'){
   g.fatalUsed=true;const bonus=fatalBonus(info.damage,g.major);
   fatalHits.set(target.id,(fatalHits.get(target.id)??0)+1);
   try{target.applyDamage(bonus,{cause:EntityDamageCause.magic,damagingEntity:p});}catch(err){report('致命の一撃',err);fatalHits.delete(target.id);}
   try{const l=target.location;for(let i=0;i<6;i++)target.dimension.spawnParticle('hakkai:wind_burst',{x:l.x+Math.cos(i)*.6,y:l.y+1.2,z:l.z+Math.sin(i)*.6});}catch{}
   try{p.playSound('random.anvil_land',{volume:.5,pitch:.6});}catch{}
   try{p.onScreenDisplay.setTitle('§6致命の一撃',{fadeInDuration:0,stayDuration:14,fadeOutDuration:6,subtitle:`§e+${bonus}`});}catch{}
   return {fatal:bonus};
  }
  if(t<g.brokenUntil||t<g.recoverUntil)return {};
  g.value=Math.max(0,g.value-poiseDamage(info,g.max,g.major));g.last=t;
  if(g.value>0)return {};
  const duration=g.major?BOSS_BREAK_TICKS:BREAK_TICKS;
  g.brokenUntil=t+duration;g.fatalUsed=false;g.value=g.max;g.recoverUntil=g.major?t+duration+BOSS_RECOVER:t+duration;
  try{stagger(target,duration);}catch(err){report('体幹崩し',err);}
  try{const l=target.location;for(let i=0;i<10;i++){const a=i*Math.PI/5;target.dimension.spawnParticle('hakkai:warning_marker',{x:l.x+Math.cos(a)*.9,y:l.y+2.1,z:l.z+Math.sin(a)*.9});}}catch{}
  try{p.playSound('random.break',{volume:.6,pitch:.7});}catch{}
  // v7.2.5: the big on-screen line is for bosses only; ordinary enemies show
  // the break with the stars, the sound and the small HUD line.
  if(g.major)for(const q of target.dimension.getPlayers?.({location:target.location,maxDistance:24})??[])try{q.onScreenDisplay.setTitle(' ',{fadeInDuration:0,stayDuration:16,fadeOutDuration:6,subtitle:`§6${label(target)}の体幹が崩れた！ 致命の一撃を狙え`});}catch{}
  return {broken:duration};
 }
 // After-event of any damage. Only a player (or a player's projectile) hitting
 // a living non-player counts; our own bonus damage is skipped.
 function onHurt(e){try{
  const target=e.hurtEntity;if(!target?.isValid||target.typeId==='minecraft:player')return;
  let p=e.damageSource?.damagingEntity;
  if(p?.typeId!=='minecraft:player')try{p=e.damageSource?.damagingProjectile?.getComponent('minecraft:projectile')?.owner;}catch{p=undefined;}
  if(p?.typeId!=='minecraft:player'||!p.isValid)return;
  // Only real opponents (monsters, bosses, hostile machines) have poise.
  if(!isMajor(target.typeId)&&!isCombatTarget(target,p))return;
  const skip=fatalHits.get(target.id);if(skip&&e.damageSource?.cause===EntityDamageCause.magic){if(skip<=1)fatalHits.delete(target.id);else fatalHits.set(target.id,skip-1);return;}
  const key=`${p.id}|${target.id}`,info=pending.get(key);pending.delete(key);
  const fresh=info&&now()-info.at<=2?info:{};
  return apply(p,target,{...fresh,damage:Number.isFinite(e.damage)?e.damage:(fresh.damage??0)});
 }catch(err){report('体幹',err);}}
 function onParry(p,attacker){try{if(!attacker?.isValid||attacker.typeId==='minecraft:player'||!isMajor(attacker.typeId)&&!isCombatTarget(attacker,p))return;return apply(p,attacker,{source:'parry',damage:0});}catch(err){report('パリィの体幹',err);}}
 function tick(t){
  for(const [id,g] of gauges){
   if(t-g.last>2400&&t>=g.brokenUntil||g.entity&&g.entity.isValid===false){gauges.delete(id);continue;}
   // Broken guard: dizzy stars above the head for everyone to read.
   if(t<g.brokenUntil&&t%5===0)try{const l=g.entity.location;for(let i=0;i<4;i++){const a=t*.3+i*Math.PI/2;g.entity.dimension.spawnParticle('hakkai:wind_burst',{x:l.x+Math.cos(a)*.7,y:l.y+2.3,z:l.z+Math.sin(a)*.7});}}catch{}
   if(t>=g.brokenUntil&&t-g.last>=REGEN_DELAY&&g.value<g.max)g.value=Math.min(g.max,g.value+g.max/80);
  }
  for(const [k,v] of pending)if(t-v.at>4)pending.delete(k);
  for(const [id,f] of focus){
   if(t>f.until){focus.delete(id);continue;}
   // ロックオン表示：狙っている相手の頭上に目印。
   if(t%10===0)try{const e=gauges.get(f.id)?.entity;if(e?.isValid){const h=e.getHeadLocation?.()??e.location;e.dimension.spawnParticle('hakkai:warning_marker',{x:h.x,y:h.y+.9,z:h.z});}}catch{}
  }
 }
 function hud(p,t){try{
  const f=focus.get(p.id);if(!f||t>f.until)return '';const g=gauges.get(f.id);if(!g)return '';
  const e=g.entity;if(!e?.isValid||e.dimension.id!==p.dimension.id)return '';
  let hp='';try{const h=e.getComponent('minecraft:health');if(h?.effectiveMax>0)hp=` §cHP${Math.max(0,Math.ceil(h.currentValue/h.effectiveMax*100))}%`;}catch{}
  const name=`§f${label(e)}${hp}`;
  if(t<g.brokenUntil)return g.fatalUsed?`${name} §6体幹崩し中`:`${name} §6§l体幹崩し！`;
  if(t<g.recoverUntil)return '';
  return `${name} §7体幹 ${g.value/g.max<=.3?'§c':'§e'}${bar(g.value,g.max)}`;
 }catch{return '';}}
 function forget(id){gauges.delete(id);fatalHits.delete(id);for(const [pid,f] of focus)if(f.id===id)focus.delete(pid);}
 // Soft lock-on: the last enemy a player hit stays targeted for 6 s. Action
 // swings bend toward it when it is roughly in front (see combat_action).
 function locked(p,t=now()){
  const f=focus.get(p?.id);if(!f||t>f.until)return undefined;
  const e=gauges.get(f.id)?.entity;
  try{if(!e?.isValid||e.dimension.id!==p.dimension.id)return undefined;const h=e.getComponent?.('minecraft:health');if(h&&h.currentValue<=0)return undefined;}catch{return undefined;}
  return e;
 }
 return {note,onHurt,onParry,tick,hud,broken,forget,locked,gauge:id=>gauges.get(id)};
}
