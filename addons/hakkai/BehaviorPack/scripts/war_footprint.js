// Sample every block column intersecting a machine's horizontal collision box.
// `safe` checks floor, feet and head in that column. Larger machines also
// require the next block above the head to be air. Never treat an unloaded or
// inaccessible column as safe. At most nine columns for the current machines.
export function clearWarFootprint(d,at,halfWidth,safe,extraHead=false){
 try{
  if(!d||!at||![at.x,at.y,at.z,halfWidth].every(Number.isFinite)||halfWidth<=0||halfWidth>1||typeof safe!=='function')return false;
  const y=Math.floor(at.y),minX=Math.floor(at.x-halfWidth),maxX=Math.floor(at.x+halfWidth),minZ=Math.floor(at.z-halfWidth),maxZ=Math.floor(at.z+halfWidth);
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
   const sample={x:x+.5,y:at.y,z:z+.5};
   if(!d.isChunkLoaded(sample)||!safe(d,sample))return false;
   if(extraHead&&!d.getBlock({x,y:y+2,z})?.isAir)return false;
  }
  return true;
 }catch{return false;}
}
