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
// Bosses, guardians and the trial arena keep their own balance.
export const REALM_DAMAGE=Object.freeze([1,1.15,1.3,1.45,1.55,1.8,1.95,2.1]);
export const REALM_TOUGHNESS=Object.freeze([1,1.1,1.2,1.32,1.45,1.6,1.75,1.9]);
export const PIERCE_SHARE=Object.freeze({world:.25,realms:Object.freeze([.25,.27,.3,.32,.35,.38,.4,.42])});
export const MAX_RAISE=5, LEARN=.35;
export const BOSS_TYPES=/^(?:hakkai:(?:time_warden|eclipse_colossus|fushi_chief|warden_.*|(?:king_)?guardian_[0-7].*)|minecraft:(?:wither|ender_dragon|warden|elder_guardian))$/;
export const realmIndex=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
export const pierceShare=realm=>realm>=0&&realm<8?PIERCE_SHARE.realms[realm]:PIERCE_SHARE.world;
// Raise factor for a hit when `ratio` of a hit currently gets through.
export function raiseFor(ratio,share){
 if(!Number.isFinite(ratio)||ratio>=share)return 1;
 return Math.min(MAX_RAISE,share/Math.max(.01,ratio));
}

// ctx: isHostile(entity) -> bool (ordinary hostile monsters), exempt(entity)
// -> bool (rush arena enemies and the like), now() -> tick.
export function createHostilePressure({isHostile=()=>false,exempt=()=>false,now=()=>0}={}){
 const through=new Map(),pending=new Map(),scripted=new Map();
 const ordinary=e=>{try{return Boolean(e?.isValid!==false&&e.typeId!=='minecraft:player'&&!BOSS_TYPES.test(e.typeId)&&isHostile(e)&&!exempt(e));}catch{return false;}};
 // mob_system calls this right before applying an already scaled hit.
 function markScripted(target){scripted.set(target.id,now());}
 // A hit on a player, after guards and the like have scaled e.damage.
 function beforePlayerHurt(e){
  const p=e.hurtEntity,src=e.damageSource?.damagingEntity;
  if(!ordinary(src)||!(e.damage>0))return;
  const realm=realmIndex(p.dimension?.id),t=now();
  const marked=scripted.get(p.id);scripted.delete(p.id);
  if(realm>=0&&marked!==t)e.damage*=REALM_DAMAGE[realm];
  const ratio=through.get(p.id)??1;
  e.damage*=raiseFor(ratio,pierceShare(realm));
  pending.set(p.id,{tick:t,dealt:e.damage});
 }
 // The damage the player really took (after armor and effects).
 function afterPlayerHurt(p,damage){
  const hit=pending.get(p.id);if(!hit||now()-hit.tick>2)return;
  pending.delete(p.id);learn(p.id,Math.max(0,damage)/hit.dealt);
 }
 function learn(id,sample){
  if(!Number.isFinite(sample))return;
  const old=through.get(id);
  through.set(id,old===undefined?Math.min(1,sample):old+(Math.min(1,sample)-old)*LEARN);
 }
 // A fully absorbed hit may not report an after event: count it as 0.
 function tick(){
  const t=now();
  for(const [id,hit] of pending)if(t-hit.tick>2){pending.delete(id);learn(id,0);}
  for(const [id,at] of scripted)if(t-at>2)scripted.delete(id);
 }
 // Players' damage to ordinary hostile monsters of the realms.
 function beforeMobHurt(e){
  const target=e.hurtEntity,src=e.damageSource?.damagingEntity;
  if(src?.typeId!=='minecraft:player'||!ordinary(target)||!(e.damage>0))return;
  const realm=realmIndex(target.dimension?.id);if(realm<=0)return;
  e.damage/=REALM_TOUGHNESS[realm];
 }
 function clear(id){through.delete(id);pending.delete(id);scripted.delete(id);}
 return {beforePlayerHurt,afterPlayerHurt,beforeMobHurt,markScripted,tick,clear,ratio:id=>through.get(id)};
}
