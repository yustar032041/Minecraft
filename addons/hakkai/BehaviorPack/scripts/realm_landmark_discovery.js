// Discovering the large landmarks (realm_landmarks.js): a player who comes
// within sight of one gets a notice once, and the find is kept per player.
export const LANDMARK_KEY='hakkai:realm_landmarks_v1', LANDMARK_MAX=256, SIGHT=14;
export function readFound(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'[]');return Array.isArray(v)?v.filter(s=>typeof s==='string').slice(-LANDMARK_MAX):[];}catch{return [];}
}
// ctx: near(r,x,z) -> landmark|undefined, notice(p,line), report.
export function createLandmarkDiscovery({near,notice=()=>{},report=()=>{}}){
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 function playerTick(p){
  try{
   const r=realmOf(p.dimension?.id);if(r<0)return undefined;
   const l=p.location,c=near(r,l.x,l.z);if(!c)return undefined;
   if(Math.hypot(l.x-c.x,l.z-c.z)>c.reach+SIGHT)return undefined;
   const found=readFound(p.getDynamicProperty(LANDMARK_KEY)),key=`${r}:${c.x},${c.z}`;
   if(found.includes(key))return undefined;
   found.push(key);p.setDynamicProperty(LANDMARK_KEY,JSON.stringify(found.slice(-LANDMARK_MAX)));
   const kinds=new Set(found.map(k=>k.split(':')[0])).size;
   notice(p,`§6名所「${c.name}」を発見（八界の名所 ${found.length}件目・${kinds}/7界）。中心に物資の樽があります`);
   return key;
  }catch(err){report('名所の発見',err);return undefined;}
 }
 return {playerTick,count:p=>readFound(p.getDynamicProperty(LANDMARK_KEY)).length};
}
