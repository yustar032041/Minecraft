// A dimension view that only writes into air and never into a player's body.
//
// The realm generator used to give up on a whole 16×16 chunk when it found a
// block it did not place (a tree leaning in from the neighbouring chunk, a
// player's block) or a player standing in a column: that chunk then stayed
// void for ever (意図しない空白・大門の空洞). Now such columns are still
// generated, through this view: existing blocks are never replaced and the
// cells of a player's body stay free.
export function playerCells(players,x,z){
 const boxes=[];
 for(const l of players)if(Math.abs(l.x-(x+.5))<.8&&Math.abs(l.z-(z+.5))<.8)boxes.push([Math.floor(l.y)-1,Math.floor(l.y+1.8)]);
 return y=>boxes.some(([a,b])=>y>=a&&y<=b);
}
export function guardedDimension(D,{blocked=()=>false,Volume}={}){
 const free=at=>{try{return !blocked(Math.floor(at.y))&&D.getBlock(at)?.isAir===true;}catch{return false;}};
 const onlyAir={blockFilter:{includeTypes:['minecraft:air']}};
 function fillBlocks(volume,type){
  const a=volume.from,b=volume.to,make=Volume??volume.constructor;
  if(a.x===b.x&&a.z===b.z){
   // One column: leave the player's cells out.
   const lo=Math.min(a.y,b.y),hi=Math.max(a.y,b.y);let start;
   for(let y=lo;y<=hi+1;y++){
    const ok=y<=hi&&!blocked(y);
    if(ok&&start===undefined)start=y;
    if(!ok&&start!==undefined){D.fillBlocks(new make({x:a.x,y:start,z:a.z},{x:a.x,y:y-1,z:a.z}),type,onlyAir);start=undefined;}
   }
   return;
  }
  return D.fillBlocks(volume,type,onlyAir);
 }
 return new Proxy(D,{get(target,key){
  if(key==='setBlockType')return (at,type)=>{if(free(at))target.setBlockType(at,type);};
  if(key==='setBlockPermutation')return (at,permutation)=>{if(free(at))target.setBlockPermutation(at,permutation);};
  if(key==='fillBlocks')return fillBlocks;
  if(key==='guarded')return true;
  const value=Reflect.get(target,key);
  return typeof value==='function'?value.bind(target):value;
 }});
}
