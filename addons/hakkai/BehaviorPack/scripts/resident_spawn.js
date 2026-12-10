// Independent identity for unique sites and seed-generated copies. Copies must
// never write the original site's discovery, resident, or construction keys.
export const villageIdentity=site=>site?.repeatKey??site?.id;
export const villageBuilt=(site,world,num)=>!!site&&(site.vanilla===true||num(world,site.repeatKey??`built_${site.id}`)===1);
// v7.2.6: ordinary (vanilla) overworld villages. The bell position is the
// village identity, so no record is needed to rebuild the site object.
export const VANILLA_SIZE=61;
export const vanillaHomeId=l=>`vtown_${Math.floor(l.x)}_${Math.floor(l.y)}_${Math.floor(l.z)}_v1`;
export function vanillaSiteByHome(id){
 const m=/^vtown_(-?\d+)_(-?\d+)_(-?\d+)_v1$/.exec(typeof id==='string'?id:'');if(!m)return undefined;
 const [x,y,z]=m.slice(1).map(Number);return Object.freeze({repeatKey:id,vanilla:true,x,y,z,size:VANILLA_SIZE,dim:-1});
}
export const siteDimension=site=>site?.vanilla?'minecraft:overworld':`hakkai:realm_${site?.dim}`;
export function residentSpot(d,point,findFloor){
 // The first candidate can be blocked by a person, a bed, or a machine.
 // Try bounded alternatives rather than permanently stalling the first slot.
 for(const [x,z] of [[0,0],[5,0],[-5,0],[0,5],[0,-5],[7,7],[-7,7],[7,-7],[-7,-7]]){
  const at=findFloor(d,{x:point.x+x,y:point.y,z:point.z+z},3);if(!at)continue;
  if(d.getPlayers({location:at,maxDistance:2,closest:1}).length)continue;
  if(d.getEntities({location:at,maxDistance:1.5,closest:1}).length)continue;
  return at;
 }
}
