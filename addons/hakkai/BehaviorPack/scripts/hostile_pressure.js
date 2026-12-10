// Ordinary monsters stay dangerous (雑魚敵の火力と終盤の強さ).
//
// 1. Armor piercing. With strong armor (and resistance effects) ordinary
//    monsters used to deal 0 damage. Each player learns, from the hits it
//    actually takes, how much of a hit gets through its armor. A hostile hit
//    is raised before the armor so that at least PIERCE_SHARE of it gets
//    through (at most MAX_RAISE times). Guards, parries, rolls and shields are
//    applied before this, so blocking still blocks.
// 2. The later the realm, the stronger the monsters: hits of ordinary
//    hostile mobs in realm r are multiplied by REALM_DAMAGE[r] (scripted
//    mob_system hits are scaled there and marked, so never twice), and
//    players' damage to them is divided by REALM_TOUGHNESS[r] (more effective
//    health without touching the mobs' max health).
// 3. v7.2.5 fixed damage (固定ダメージ). Gear pieces reach protection 20, so
//    armor plus enchantments could still turn a hit into 0 (the game drops
//    fractions). Whatever the armor does, at least FLOOR of a hit reaches the
//    player's health: max(FIXED_DAMAGE, hit before armor × PIERCE_SHARE),
//    never more than the hit itself. The missing part is applied right after
//    the hit by lowering health directly (no armor, no hurt cooldown). Bosses
//    and guardians get the same floor with BOSS_SHARE / BOSS_FIXED (their
//    damage curve itself is unchanged).
// Bosses, guardians and the trial arena keep their own damage curve.
import {isTengaiMajor} from './tengai_link.js';
// v8.0.0「強敵が強敵にならない」：装備が強くなった分、どの界の魔物も固く・痛くした。
// 始まりの草原（0）にも効く。
export const REALM_DAMAGE=Object.freeze([1.1,1.25,1.4,1.55,1.7,2,2.15,2.3]);
export const REALM_TOUGHNESS=Object.freeze([1.25,1.45,1.6,1.8,2,2.2,2.4,2.6]);
export const PIERCE_SHARE=Object.freeze({world:.25,realms:Object.freeze([.25,.27,.3,.32,.35,.38,.4,.42])});
export const MAX_RAISE=5, LEARN=.35;
export const FIXED_DAMAGE=Object.freeze({world:1,realms:Object.freeze([1,1.5,1.5,2,2,2.5,3,3.5])});
export const BOSS_SHARE=.4, BOSS_FIXED=3;
// v7.2.5 武人（war duelists）: trained fighters cut through armor much more
// than ordinary monsters. Per rank (兵・隊長・将軍) a larger share of each hit
// gets through, with a higher fixed minimum.
export const DUELIST_PIERCE=Object.freeze([.5,.6,.7]), DUELIST_FIXED=Object.freeze([3,4.5,6]);
export function duelistRank(e){
 try{if(e?.typeId!=='hakkai:war_duelist')return -1;const r=e.getProperty?.('hakkai:rank');return Number.isInteger(r)?Math.max(0,Math.min(2,r)):0;}catch{return -1;}
}
export const fixedDamage=realm=>realm>=0&&realm<8?FIXED_DAMAGE.realms[realm]:FIXED_DAMAGE.world;
// The part of a hit (before armor) that always reaches the player's health.
export function damageFloor(hit,realm,boss=false,rank=-1){
 if(!Number.isFinite(hit)||hit<=0)return 0;
 const floor=boss?Math.max(BOSS_FIXED,hit*BOSS_SHARE):rank>=0?Math.max(DUELIST_FIXED[rank],hit*DUELIST_PIERCE[rank]):Math.max(fixedDamage(realm),hit*pierceShare(realm));
 return Math.round(Math.min(hit,floor)*100)/100;
}
export const BOSS_TYPES=/^(?:hakkai:(?:time_warden|eclipse_colossus|fushi_chief|keeper_[0-9]|titan_lord_(?:[0-9]|1[0-9]|2[0-3])|warden_.*|(?:king_)?guardian_[0-7].*)|minecraft:(?:wither|ender_dragon|warden|elder_guardian)|tengai:(?:ura_tenno|pillar_guardian|kui_(?:hai|houten|kame|uro|uzu)|dragon_form|wither_form))$/;
// v7.2.7 天蓋戦争の将・災厄（図鑑の敵）は体を雑魚と共有するので、種類ではなく知らせ（tengai_link.js）で見分ける
const isBoss=e=>BOSS_TYPES.test(e.typeId)||isTengaiMajor(e);
export const realmIndex=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
export const pierceShare=realm=>realm>=0&&realm<8?PIERCE_SHARE.realms[realm]:PIERCE_SHARE.world;
// Raise factor for a hit when `ratio` of a hit currently gets through.
export function raiseFor(ratio,share){
 if(!Number.isFinite(ratio)||ratio>=share)return 1;
 return Math.min(MAX_RAISE,share/Math.max(.01,ratio));
}

// ctx: isHostile(entity) -> bool (ordinary hostile monsters), exempt(entity)
// -> bool (rush arena enemies and the like), now() -> tick.
// v7.2.11 最低固定ダメージの確定: the damage reported by the hurt event is not what
// the player really loses. Against strong armor it reports fractions such as
// 0.6 that the game then drops, so the old top-up (floor - reported, rounded)
// added nothing and the player took no damage at all. Now the real loss is
// measured from health: health(player) before the hit and again one tick later
// (later(fn,1)); whatever is missing up to the floor is taken directly.
// Also every hostile cause counts (magic, explosions, sonic boom ...), not only
// melee and arrows; those other causes only get the floor, not the scaling.
export const FLOOR_CAUSES=new Set(['entityAttack','projectile','magic','entityExplosion','sonicBoom','lightning','freezing','fireworks','ramAttack','maceSmash','wither','charging','none','override']);
const readHealth=p=>{try{const v=p?.getComponent?.('minecraft:health')?.currentValue;return Number.isFinite(v)?v:undefined;}catch{return undefined;}};
export function createHostilePressure({isHostile=()=>false,exempt=()=>false,now=()=>0,trueDamage=()=>{},health=readHealth,later}={}){
 const through=new Map(),pending=new Map(),scripted=new Map();
 const ordinary=e=>{try{return Boolean(e?.isValid!==false&&e.typeId!=='minecraft:player'&&!isBoss(e)&&isHostile(e)&&!exempt(e));}catch{return false;}};
 // mob_system calls this right before applying an already scaled hit.
 function markScripted(target){scripted.set(target.id,now());}
 // A hit on a player, after guards and the like have scaled e.damage.
 const boss=e=>{try{return Boolean(e?.isValid!==false&&e.typeId!=='minecraft:player'&&isBoss(e)&&!exempt(e));}catch{return false;}};
 // Remember a hit. Hits in the same tick share one entry (the game's hurt
 // cooldown lets only one of them land): the larger floor, the first health.
 function remember(p,hit){
  const old=pending.get(p.id);
  if(old&&old.tick===hit.tick){old.floor=Math.max(old.floor,hit.floor);old.dealt=Math.max(old.dealt,hit.dealt);return;}
  if(old)resolve(p.id,old);
  hit.hp0=health(p);pending.set(p.id,hit);
  if(hit.hp0!==undefined&&typeof later==='function')try{later(()=>{if(pending.get(p.id)===hit)resolve(p.id,hit);},1);}catch{}
 }
 // opts.scale=false: causes other than melee and arrows get only the floor.
 function beforePlayerHurt(e,{scale=true}={}){
  const p=e.hurtEntity,src=e.damageSource?.damagingEntity;
  if(e.cancel||!(e.damage>0))return;
  const realm=realmIndex(p.dimension?.id),t=now();
  if(boss(src)){scripted.delete(p.id);remember(p,{tick:t,dealt:e.damage,floor:damageFloor(e.damage,realm,true),boss:true,entity:p});return;}
  if(!ordinary(src))return;
  const marked=scripted.get(p.id);scripted.delete(p.id);
  if(scale&&realm>=0&&marked!==t)e.damage*=REALM_DAMAGE[realm];
  const rank=duelistRank(src),floor=damageFloor(e.damage,realm,false,rank);
  if(scale){const ratio=through.get(p.id)??1;e.damage*=raiseFor(ratio,rank>=0?DUELIST_PIERCE[rank]:pierceShare(realm));}
  remember(p,{tick:t,dealt:e.damage,floor,entity:p,learn:scale});
 }
 // Apply the part of the floor the armor took away.
 function topUp(hit,taken){
  const missing=Math.round((hit.floor-Math.max(0,taken))*100)/100;
  if(!(missing>=.5)||!hit.entity)return;
  try{if(hit.entity.isValid===false)return;trueDamage(hit.entity,Math.max(1,Math.round(missing)));}catch{}
 }
 // Settle a hit: the real loss is the health difference when it can be read,
 // otherwise the damage the hurt event reported (0 when no event came).
 function resolve(id,hit){
  pending.delete(id);
  let taken=hit.reported??0;
  if(hit.hp0!==undefined){const now_=health(hit.entity);if(now_!==undefined){if(now_<=0)return;taken=hit.hp0-now_;}}
  if(!hit.boss&&hit.learn!==false)learn(id,Math.max(0,taken)/hit.dealt);
  topUp(hit,taken);
 }
 // The damage the hurt event reported. Without a readable health it settles
 // the hit at once (the old way); otherwise the health check one tick later does.
 function afterPlayerHurt(p,damage){
  const hit=pending.get(p.id);if(!hit||now()-hit.tick>2)return;
  hit.reported=Math.max(hit.reported??0,Number(damage)||0);
  if(hit.hp0===undefined||typeof later!=='function')resolve(p.id,hit);
 }
 function learn(id,sample){
  if(!Number.isFinite(sample))return;
  const old=through.get(id);
  through.set(id,old===undefined?Math.min(1,sample):old+(Math.min(1,sample)-old)*LEARN);
 }
 // A fully absorbed hit may not report an after event: settle it here.
 function tick(){
  const t=now();
  for(const [id,hit] of pending)if(t-hit.tick>2)resolve(id,hit);
  for(const [id,at] of scripted)if(t-at>2)scripted.delete(id);
 }
 // Players' damage to ordinary hostile monsters of the realms.
 function beforeMobHurt(e){
  const target=e.hurtEntity,src=e.damageSource?.damagingEntity;
  if(src?.typeId!=='minecraft:player'||!ordinary(target)||!(e.damage>0))return;
  const realm=realmIndex(target.dimension?.id);if(realm<0)return;
  e.damage/=REALM_TOUGHNESS[realm];
 }
 function clear(id){through.delete(id);pending.delete(id);scripted.delete(id);}
 // A later handler cancelled this tick's hit (FUSHI totem and the like): no floor.
 function forget(id){const hit=pending.get(id);if(hit&&hit.tick===now())pending.delete(id);}
 return {beforePlayerHurt,afterPlayerHurt,beforeMobHurt,markScripted,tick,clear,forget,ratio:id=>through.get(id)};
}
