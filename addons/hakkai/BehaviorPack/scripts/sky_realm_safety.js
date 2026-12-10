// Safe travel between the floating islands of the sky realm (空の浮島群,
// hakkai:realm_6). Its terrain has open gaps down to the void. A player who
// falls below the lowest island layer is carried back by the wind to the
// last place they stood, with Slow Falling, instead of dying in the void.
// Falls from island to island above that layer are left alone.
export const SKY_REALM='hakkai:realm_6',CATCH_Y=30,SAFE_MIN_Y=40,RESCUE_COOLDOWN=40;
export function createSkySafety({notice=()=>{},report=()=>{}}={}){
 const last=new Map(),cooldown=new Map();
 function tick(p,t){
  try{
   if(p.dimension?.id!==SKY_REALM){last.delete(p.id);return;}
   const l=p.location;
   let ground=false;try{ground=p.isOnGround===true;}catch{}
   if(ground&&l.y>=SAFE_MIN_Y){if(t%10===0||!last.has(p.id))last.set(p.id,{x:l.x,y:l.y,z:l.z});return;}
   if(l.y>=CATCH_Y||(cooldown.get(p.id)??-1e9)>t)return;
   const to=last.get(p.id);if(!to)return;
   p.teleport({x:to.x,y:to.y+.2,z:to.z},{dimension:p.dimension});
   try{p.addEffect('slow_falling',80,{amplifier:0,showParticles:false});}catch{}
   cooldown.set(p.id,t+RESCUE_COOLDOWN);
   notice(p,'§b風があなたを受け止め、最後に立っていた島へ運びました');
  }catch(err){report('浮島の落下救助',err);}
 }
 function clear(id){last.delete(id);cooldown.delete(id);}
 return {tick,clear,last};
}
