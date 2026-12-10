// Boss hits launch the player (設計書 §8-2): a heavy attack throws about
// 8 blocks, a finisher about 15 blocks plus 3 s slowness. Guarding keeps 30 %
// of the distance (70 % cut), parry/evade give 0. Walls stop the player by
// ordinary Bedrock collision; this never teleports, so it cannot push a
// player through the arena wall. Called only after damage was accepted.
export const LAUNCH=Object.freeze({
 heavy:Object.freeze({blocks:8,horizontal:1.3,vertical:.42,slow:0}),
 finisher:Object.freeze({blocks:15,horizontal:2.3,vertical:.55,slow:60})
});
export const GUARD_KEEP=.3;
// Classify a warden pattern: one-shot hits of 16+ base (or the totem-warded
// judgement) are finishers; single strikes of 12+ base are heavy. Moving
// fronts and multi-strike combos never launch, so they cannot juggle.
export function wardenLaunchTier(attack){
 if(!attack||attack.motion||attack.strikes>1)return undefined;
 if(attack.totemWard||attack.damage>=16)return 'finisher';
 if(attack.damage>=12)return 'heavy';
 return undefined;
}
export function launchVector(from,to,tier,guarding=false){
 const spec=LAUNCH[tier];if(!spec||!from||!to)return undefined;
 let dx=to.x-from.x,dz=to.z-from.z,n=Math.hypot(dx,dz);
 if(!Number.isFinite(n))return undefined;
 if(n<.05){dx=1;dz=0;n=1;}
 const k=guarding?GUARD_KEEP:1;
 return {x:dx/n*spec.horizontal*k,z:dz/n*spec.horizontal*k,vertical:spec.vertical*(guarding?.5:1),slow:guarding?0:spec.slow};
}
export function launchPlayer(player,from,tier,{guarding=false,evading=false}={}){
 try{
  if(!player?.isValid||evading)return false;
  const v=launchVector(from,player.location,tier,guarding);if(!v)return false;
  try{player.applyKnockback({x:v.x,z:v.z},v.vertical);}
  catch{player.applyKnockback(v.x,v.z,Math.hypot(v.x,v.z),v.vertical);}
  if(v.slow)try{player.addEffect('slowness',v.slow,{amplifier:1,showParticles:false});}catch{}
  try{player.dimension.spawnParticle('hakkai:mob_impact',{x:player.location.x,y:player.location.y+1,z:player.location.z});}catch{}
  return true;
 }catch{return false;}
}
