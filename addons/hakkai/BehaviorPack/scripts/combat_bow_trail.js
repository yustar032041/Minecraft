import {playWeaponMotion,playVanillaWeaponMotion} from './combat_weapon_motion.js';
import {GameMode} from '@minecraft/server';
import {catalogBowSignature} from './combat_ranged_signatures.js';
// Native arrows remain responsible for their own collision and damage. This
// observer never applies damage, so the trail cannot double-hit the arrow.
export function setupBowTrail({system,gear,selected,state,airAttack=()=>false}){
 const active=new Map();
 function clear(id){const set=active.get(id);if(set)for(const token of set)token.cancelled=true;active.delete(id);}
 function spawned(arrow){
  if(arrow?.typeId!=='minecraft:arrow')return;
  try{system.runTimeout(()=>{
   try{
    if(!arrow.isValid)return;
    const p=arrow.getComponent('minecraft:projectile')?.owner;
    if(!p?.isValid||p.typeId!=='minecraft:player'||![GameMode.Survival,GameMode.Creative].includes(p.getGameMode())||p.dimension.id!==arrow.dimension.id)return;
    const id=selected(p)?.typeId,g=gear.get(id);
    if(g?.kind!=='弓'){if(id==='minecraft:bow'||id==='minecraft:crossbow')playVanillaWeaponMotion(p,id);return;}
    let set=active.get(p.id);if(!set){set=new Set();active.set(p.id,set);}if(set.size>=4)return;
    const token={cancelled:false};set.add(token);const dim=p.dimension.id;
    let s;try{s=state(p);}catch{}
    // Preserve an immediately preceding paid cast or ultimate. Air eligibility
    // still runs exactly as before, but its pose must not cover that action.
    const age=system.currentTick-s?.useTick,recentCast=Number.isFinite(age)&&age>=0&&age<=3;
    let aerial=false;try{aerial=airAttack(p,s,g,system.currentTick,{suppressMotion:recentCast})===true;}catch{}
    // A successful aerial action already played its pose. Never overwrite it
    // with the one-tick-later cosmetic shot recoil or change arrow physics.
    if(!recentCast&&!aerial)playWeaponMotion(p,g,'shot');
    try{arrow.dimension.spawnParticle(`hakkai:${g.visualId??g.id}`,arrow.location);}catch{}
    const trail=catalogBowSignature(g)?.trail;let elapsed=0,remaining=100;
    const tick=()=>{
     try{
      if(token.cancelled||!p.isValid||!arrow.isValid||p.dimension.id!==dim||arrow.dimension.id!==dim||remaining--<=0){set.delete(token);if(!set.size&&active.get(p.id)===set)active.delete(p.id);return;}
      const v=arrow.getVelocity();if(!Number.isFinite(v.x+v.y+v.z)||Math.hypot(v.x,v.y,v.z)<.05){set.delete(token);if(!set.size&&active.get(p.id)===set)active.delete(p.id);return;}
      arrow.dimension.spawnParticle('hakkai:wind_trace',arrow.location);
      if(trail&&elapsed%trail.interval===0){
       // A tiny cosmetic spiral around the one real arrow; no extra projectiles
       // or hitboxes. Preserve native velocity, ammunition and damage.
       const h=Math.hypot(v.x,v.z),side=h>.01?{x:-v.z/h,z:v.x/h}:{x:1,z:0},a=elapsed*.8,r=trail.radius,at=arrow.location;
       arrow.dimension.spawnParticle(trail.particle,{x:at.x+side.x*Math.cos(a)*r,y:at.y+Math.sin(a)*r,z:at.z+side.z*Math.cos(a)*r});
      }
      elapsed++;system.runTimeout(tick,1);
     }catch{set.delete(token);if(!set.size&&active.get(p.id)===set)active.delete(p.id);}
    };
    tick();
   }catch{}
  },1);}catch{}
 }
 return {spawned,clear};
}
