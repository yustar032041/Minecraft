import {bowMotionProfile} from './combat_bow_motions.js';
import {staffShieldMotionProfile} from './combat_staff_shield_motions.js';
import {combatEffectAllowed,isCombatTarget} from './combat_resonance.js';
// Air styles change only a paid falling swing's scripted trace, never a
// native arrow or native direct hit. All values are bounded in this table.
// Tiers share these increments; their base weapon/rank statistics still differ.
const STYLES=Object.freeze({
 '弓:fire_shadow':{name:'火闇・空裂',range:.65,widen:.04,bonus:2},
 '弓:harbor_sea':{name:'港海・波渡り',range:.45,widen:.12,bonus:1,effect:'slowness',duration:20},
 '弓:sea_fire':{name:'海火・空交',range:.65,widen:.08,bonus:1},
 '弓:mist_mist':{name:'霧霧・霞散',range:.25,widen:.20,bonus:0,effect:'weakness',duration:20},
 '弓:shadow_harbor':{name:'闇港・影落とし',range:.65,widen:.02,bonus:2,effect:'weakness',duration:15},
 '杖:earth_prism':{name:'土虹・落石光',range:1.5,widen:0,bonus:2,effect:'slowness',duration:20},
 '杖:lake_sound':{name:'湖音・落響',range:2,widen:0,bonus:1,effect:'slowness',duration:20},
 '杖:sky_light':{name:'空光・天降',range:2.5,widen:0,bonus:2},
 '杖:snow_forest':{name:'雪森・霜落とし',range:1,widen:0,bonus:1,effect:'slowness',duration:30},
 '杖:time_water':{name:'時水・落刻',range:1.5,widen:0,bonus:1,effect:'slowness',duration:25},
 '盾:shadow_harbor':{name:'闇港・影受け',range:.35,widen:.12,bonus:1,effect:'weakness',duration:25},
 '盾:fire_shadow':{name:'火闇・落炎押し',range:.50,widen:.07,bonus:3},
 '盾:harbor_sea':{name:'港海・波押し',range:.65,widen:.16,bonus:1,effect:'slowness',duration:20},
 '盾:sea_fire':{name:'海火・空波',range:.55,widen:.10,bonus:2},
 '盾:mist_mist':{name:'霧霧・霞払い',range:.25,widen:.22,bonus:0,effect:'weakness',duration:30}
});
export function rangedAirStyle(g){
 const p=g?.kind==='弓'?bowMotionProfile(g):staffShieldMotionProfile(g);
 return p?STYLES[`${g.kind}:${p.key}`]:undefined;
}
const BOSS=/^(?:hakkai:(?:time_warden|eclipse_colossus|fushi_chief|keeper_[0-9]|titan_lord_(?:[0-9]|1[0-9]|2[0-3])|(?:king_)?guardian_[0-7])|minecraft:(?:wither|ender_dragon|warden))$/;
// Called only after accepted trace damage and a fresh caller-side identity,
// distance and path check. Never replace a stronger/longer existing effect.
export function applyRangedAirEffect(p,target,style,landed){
 if(!landed||!style?.effect||BOSS.test(target?.typeId??''))return false;
 try{
  if(!combatEffectAllowed(p,target)||!isCombatTarget(target,p))return false;
  const current=target.getEffect(style.effect);
  if(current&&(current.amplifier>0||current.amplifier===0&&current.duration>=style.duration))return false;
  target.addEffect(style.effect,style.duration,{amplifier:0,showParticles:false});return true;
 }catch{return false;}
}
