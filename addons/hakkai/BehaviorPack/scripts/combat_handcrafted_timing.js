import {GameMode} from '@minecraft/server';
// Paid hand-authored casts are committed for a few ticks. They are canceled
// on identity changes, invalidation, death, teleport, menu or an attack swing.
// Revalidate between hits: damage callbacks can invalidate the actor or path.
export function setupHandcraftedTiming({system,selected,state,report=()=>{}}){
 const pending=new Map();
 function canStart(p,g){
  try{
   const mode=p.getGameMode(),health=p.getComponent('minecraft:health'),s=state(p),pos=p.location;
   return !!p.isValid&&p.typeId==='minecraft:player'&&[GameMode.Survival,GameMode.Creative].includes(mode)&&(!health||!Number.isFinite(health.currentValue)||health.currentValue>0)&&!s.busy&&!s.menu&&selected(p)?.typeId===`hakkai:${g.id}`&&[pos.x,pos.y,pos.z].every(Number.isFinite)&&typeof system.runTimeout==='function';
  }catch{return false;}
 }
 function clear(id){pending.delete(id);}
 function start(p,g,delay,impact){
  if(!Number.isInteger(delay)||delay<1||delay>20||!canStart(p,g)||typeof impact!=='function')return false;
  const entry={dim:p.dimension.id,slot:p.selectedSlotIndex,id:g.id,origin:{...p.location},s:state(p)};
  const valid=()=>{
   try{return pending.get(p.id)===entry&&canStart(p,g)&&p.dimension.id===entry.dim&&p.selectedSlotIndex===entry.slot&&state(p)===entry.s&&Math.hypot(p.location.x-entry.origin.x,p.location.y-entry.origin.y,p.location.z-entry.origin.z)<=1.5;}catch{return false;}
  };
  pending.set(p.id,entry);
  try{system.runTimeout(()=>{
   try{if(valid())impact(valid);}catch(err){report('手付け武器の命中',err);}
   finally{if(pending.get(p.id)===entry)pending.delete(p.id);}
  },delay);return true;}catch(err){if(pending.get(p.id)===entry)pending.delete(p.id);report('手付け武器の予約',err);return false;}
 }
 return {canStart,start,clear,pending:id=>pending.has(id)};
}
