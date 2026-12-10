// The vanilla compass points to the nearest relic site (大遺構) while someone is in a realm.
// (Up to v7.2.11 it pointed to the great gate, which v7.2.12 removed.)
//
// Bedrock has no script hook for the compass needle: a plain compass always
// points to the world's default spawn. While a player is in realm r, the
// default spawn is therefore moved to the nearest relic site of that realm, and
// it is put back as soon as nobody is in a realm any more. The original
// spawn is saved in a world dynamic property first, so a crash or a save in
// between still restores it on the next tick after loading.
//
// Multiplayer: the spawn is shared, so the needle follows the target of the
// player who most recently entered a realm (then any other player still in
// a realm). Players who respawn near the moved spawn are sent back to the
// original spawn by main.js (see `shifted`/`origin`).
export const COMPASS_KEY='hakkai:compass_origin_v1';
const vec=v=>v&&[v.x,v.y,v.z].every(Number.isFinite)?{x:Math.floor(v.x),y:Math.floor(v.y),z:Math.floor(v.z)}:undefined;
export function readOrigin(raw){try{return typeof raw==='string'?vec(JSON.parse(raw)):undefined;}catch{return undefined;}}
const same=(a,b)=>Boolean(a&&b&&a.x===b.x&&a.y===b.y&&a.z===b.z);

// ctx: world, targetFor(r,x,z) -> {x,z,G} (nearest relic site of realm r), report.
export function createRealmCompass({world,ns='hakkai:',targetFor,report=()=>{}}){
 const realmOf=id=>{const m=new RegExp(`^${ns}realm_([0-7])$`).exec(id??'');return m?Number(m[1]):-1;};
 const lastDim=new Map();
 let leader,current;
 const stored=()=>{try{return readOrigin(world.getDynamicProperty(COMPASS_KEY));}catch{return undefined;}};
 function origin(){const o=stored();if(o)return o;try{return world.getDefaultSpawnLocation();}catch{return undefined;}}
 function restore(){
  const o=stored();current=undefined;if(!o)return false;
  try{world.setDefaultSpawnLocation(o);world.setDynamicProperty(COMPASS_KEY,undefined);return true;}catch(err){report('コンパスの復元',err);return false;}
 }
 function point(at){
  if(!stored()){
   const o=vec(world.getDefaultSpawnLocation());if(!o)return false;
   world.setDynamicProperty(COMPASS_KEY,JSON.stringify(o));
  }
  if(same(current,at))return true;
  world.setDefaultSpawnLocation(at);current=at;return true;
 }
 // Call about every 2 seconds with all players.
 function tick(players){
  try{
   const inRealm=[];
   for(const p of players){
    if(!p?.isValid)continue;
    const dim=p.dimension?.id,r=realmOf(dim);
    if(r>=0){inRealm.push([p,r]);if(lastDim.get(p.id)!==dim)leader=p.id;}
    lastDim.set(p.id,dim);
   }
   if(!inRealm.length){leader=undefined;if(stored()||current)restore();return undefined;}
   const [p,r]=inRealm.find(([q])=>q.id===leader)??inRealm[0];leader=p.id;
   const l=p.location,g=targetFor(r,l.x,l.z);if(!g)return undefined;
   const at={x:Math.floor(g.x),y:Math.floor((g.G??l.y)+1),z:Math.floor(g.z)};
   point(at);return at;
  }catch(err){report('大遺構のコンパス',err);return undefined;}
 }
 function clear(id){lastDim.delete(id);if(leader===id)leader=undefined;}
 return {tick,clear,origin,restore,shifted:()=>current??(stored()?(()=>{try{return world.getDefaultSpawnLocation();}catch{return undefined;}})():undefined)};
}
