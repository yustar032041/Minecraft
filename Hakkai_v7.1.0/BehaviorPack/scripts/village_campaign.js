import {GameMode} from '@minecraft/server';
import {warPlan} from './village_war.js';

// Opt-in village campaign: never simulate offscreen block/entity damage. A
// continuously observed 60-second warning is required before every raid.
export function setupVillageCampaign({world,system,read,save,war,otherActive=()=>false,getFront=()=>undefined,getTerritory=()=>undefined,notice=()=>{},report=()=>{}}){
 const armed=new Map();
 function configure(t,on,options={}){
  const data=read(t);
  if(!on){armed.delete(t.key);save(t,{...data,warCampaign:{...data.warCampaign,enabled:false}});return true;}
  if(war.active()||otherActive())return false;
  const actual=campaignFaction(t,options.faction);if(!actual)return false;
  const plan=warPlan(actual,options.tier),wins=Number.isSafeInteger(data.warWins)?data.warWins:0;
  if(wins<(plan.tier===3?3:plan.tier===2?1:0))return false;
  const now=Math.max(0,world.getAbsoluteTime());armed.delete(t.key);
  save(t,{...data,warCampaign:{enabled:true,faction:['frontline','territory'].includes(options.faction)?options.faction:plan.faction,tier:plan.tier,due:now+6000}});return true;
 }
 function frontFaction(t){const f=getFront();return f?.townKey===t.key?(f.owner??f.a):undefined;}
 function campaignFaction(t,id){if(id==='frontline')return frontFaction(t);if(id==='territory'){const m=getTerritory(t);const f=m?.townKey===t.key?m.factions?.[m.owners?.[12]]:undefined;return f==='alliance'?undefined:f;}return id;}
 function tick(t){
  try{
   const data=read(t),c=data.warCampaign;if(!c?.enabled){armed.delete(t.key);return;}
   const actual=campaignFaction(t,c.faction);if(!actual){armed.delete(t.key);return;}
   const plan=warPlan(actual,c.tier),now=Math.max(0,world.getAbsoluteTime());if(!Number.isSafeInteger(c.due)||c.due<0)throw Error('invalid campaign schedule');
   const suppressed=data.warSuppressed?.faction===plan.faction&&Number.isSafeInteger(data.warSuppressed.until)?data.warSuppressed.until:0;
   if(now<Math.max(c.due,suppressed)||war.active()||otherActive()){armed.delete(t.key);return;}
   const p=t.d.getPlayers({location:t.l,maxDistance:23,closest:8}).find(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()));
   if(!p){armed.delete(t.key);return;}
   const tick=system.currentTick;let state=armed.get(t.key);
   if(!state||tick-state.last>200||tick<state.last||state.faction!==plan.faction||state.tier!==plan.tier){
    for(const [key,entry] of armed)if(tick-entry.last>200||tick<entry.last)armed.delete(key);
    if(armed.size>=96&&!armed.has(t.key))return;
    state={start:tick,last:tick,faction:plan.faction,tier:plan.tier};armed.set(t.key,state);
    for(const nearby of t.d.getPlayers({location:t.l,maxDistance:64}))if(nearby.isValid){nearby.sendMessage(`§c${plan.name}がこの村に進軍！ 60秒後に戦争開始。戦争台帳から自律戦争を停止できます。`);notice(nearby,'§c敵軍が60秒後に進軍！',100);}return;
   }
   state.last=tick;if(tick-state.start<1200)return;
   // Reserve a full-day cooldown before starting, even if the start fails.
   // This prevents a crash or ambiguous write from repeatedly launching raids.
   save(t,{...data,warCampaign:{...c,due:now+24000}});armed.delete(t.key);
   war.start(t,p,{faction:plan.faction,tier:plan.tier});
  }catch(err){armed.delete(t.key);report('自律勢力戦',err);}
 }
 return {configure,tick};
}
