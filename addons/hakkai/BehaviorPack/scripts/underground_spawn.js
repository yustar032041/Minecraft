// Monsters in the dark underground of the realms (地下の魔物).
//
// The realm biomes carry no vanilla spawn tags, so the vanilla monsters never
// appeared there, not even in the caves. This adds a small, bounded spawner:
// about every 3 seconds, for each player in a realm, one spot in the dark
// (no sky light, block light 7 or less) 10-24 blocks away is tried, and a
// monster that suits the realm appears there. Never in peaceful, never near
// placed lights or protected places (the caller's `blocked`), and at most
// MAX_NEAR monsters within 32 blocks of the player. Monsters are not
// persistent, so the normal despawn removes them when nobody is around.
export const UNDERGROUND_INTERVAL=60, MAX_NEAR=6;
export const MONSTERS=Object.freeze([
 [['minecraft:zombie',30],['minecraft:skeleton',25],['minecraft:spider',15],['minecraft:creeper',15],['minecraft:cave_spider',5],['minecraft:witch',2]],
 [['minecraft:zombie',30],['minecraft:skeleton',22],['minecraft:spider',20],['minecraft:creeper',15],['minecraft:witch',4]],
 [['minecraft:husk',35],['minecraft:skeleton',22],['minecraft:spider',15],['minecraft:creeper',15],['minecraft:cave_spider',5]],
 [['minecraft:zombie',25],['minecraft:stray',30],['minecraft:spider',12],['minecraft:creeper',15],['minecraft:skeleton',10]],
 [['minecraft:zombie',28],['minecraft:skeleton',25],['minecraft:creeper',22],['minecraft:spider',15],['minecraft:witch',3]],
 [['minecraft:zombie',22],['minecraft:skeleton',22],['minecraft:cave_spider',18],['minecraft:spider',12],['minecraft:creeper',14],['minecraft:bogged',8]],
 [['minecraft:zombie',30],['minecraft:skeleton',30],['minecraft:spider',15],['minecraft:creeper',15]],
 [['minecraft:zombie',25],['minecraft:skeleton',25],['minecraft:stray',10],['minecraft:creeper',18],['minecraft:spider',12],['minecraft:witch',3]]
]);
export const HOSTILE_FAMILIES=['monster'];
export function pickMonster(realm,roll){
 const list=MONSTERS[realm]??MONSTERS[0];const total=list.reduce((s,[,w])=>s+w,0);let r=roll*total;
 for(const [id,w] of list){r-=w;if(r<0)return id;}
 return list[list.length-1][0];
}
// Dark, enclosed and standable: feet and head in air, solid floor.
export function darkSpot(d,at){
 try{
  const feet=d.getBlock(at),head=d.getBlock({x:at.x,y:at.y+1,z:at.z}),floor=d.getBlock({x:at.x,y:at.y-1,z:at.z});
  if(!feet?.isAir||!head?.isAir||!floor||floor.isAir||floor.isLiquid||!floor.isSolid)return false;
  if(d.getSkyLightLevel(at)>0)return false;
  return d.getLightLevel(at)<=7;
 }catch{return false;}
}

// ctx: ns, peaceful() -> bool, blocked(d,at) -> bool, random() for tests.
export function createUndergroundSpawns({ns='hakkai:',peaceful=()=>false,blocked=()=>false,random=Math.random,report=()=>{}}={}){
 const next=new Map();
 const realmOf=id=>{const m=new RegExp(`^${ns}realm_([0-7])$`).exec(id??'');return m?Number(m[1]):-1;};
 function tick(p,t){
  try{
   if(!p?.isValid||t<(next.get(p.id)??0))return undefined;
   next.set(p.id,t+UNDERGROUND_INTERVAL);
   const d=p.dimension,r=realmOf(d?.id);if(r<0||peaceful())return undefined;
   const l=p.location;
   // Only when the player is underground too: no sky light where they stand.
   try{if(d.getSkyLightLevel({x:Math.floor(l.x),y:Math.floor(l.y)+1,z:Math.floor(l.z)})>0)return undefined;}catch{return undefined;}
   if(d.getEntities({families:HOSTILE_FAMILIES,location:l,maxDistance:32}).length>=MAX_NEAR)return undefined;
   for(let i=0;i<6;i++){
    const a=random()*Math.PI*2,rad=10+random()*14;
    const x=Math.floor(l.x+Math.cos(a)*rad),z=Math.floor(l.z+Math.sin(a)*rad);
    for(const dy of [0,-1,1,-2,2,-3,3,-4,4,-6,6,-8,8]){
     const at={x,y:Math.floor(l.y)+dy,z};
     if(typeof d.isChunkLoaded==='function'&&!d.isChunkLoaded(at))continue;
     if(!darkSpot(d,at)||blocked(d,at))continue;
     if(d.getPlayers({location:at,maxDistance:8}).length)continue;
     const id=pickMonster(r,random());
     d.spawnEntity(id,{x:at.x+.5,y:at.y,z:at.z+.5},{initialPersistence:false});
     return id;
    }
   }
  }catch(err){report('地下の魔物',err);}
  return undefined;
 }
 function clear(id){next.delete(id);}
 return {tick,clear};
}
