import {EntityDamageCause,GameMode} from '@minecraft/server';
import {playerAttacker} from './friendly_fire.js';
// Read-only checks for before-events. This stops cancellable direct/projectile
// hurt events, not every possible indirect environmental or entity effect.
const vanillaWeapons=new Set(['minecraft:bow','minecraft:crossbow','minecraft:trident','minecraft:snowball','minecraft:egg','minecraft:wind_charge']);
export function setupStaminaGate({stamina,gear}){
 function blocked(p){
  if(p?.typeId!=='minecraft:player')return false;
  try{
   const mode=p.getGameMode();if(mode===GameMode.Creative||mode===GameMode.Spectator)return false;
   const value=stamina(p);return !Number.isFinite(value)||value<=0;
  }catch{return true;}
 }
 function cancelHurt(e){
  try{
   const source=e.damageSource,cause=source?.cause;
   if(cause!==EntityDamageCause.entityAttack&&cause!==EntityDamageCause.projectile&&!(EntityDamageCause.maceSmash!==undefined&&cause===EntityDamageCause.maceSmash))return false;
   const p=playerAttacker(source);
   if(!p||p.id===e.hurtEntity?.id||!blocked(p))return false;
   e.cancel=true;return true;
  }catch{return false;}
 }
 function cancelUse(e){
  try{
   const id=e.itemStack?.typeId,p=e.source;
   if(!(vanillaWeapons.has(id)||gear.get(id)?.kind==='弓')||!blocked(p))return false;
   e.cancel=true;return true;
  }catch{return false;}
 }
 return {blocked,cancelHurt,cancelUse};
}
