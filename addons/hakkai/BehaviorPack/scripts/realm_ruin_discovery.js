// 奇景と地下遺跡の発見（v8.0.0）。
//  - 奇景（realm_wonders.js）に近づくと一度だけ知らせ、どこに樽があるかを教える。
//  - 地下遺跡（realm_ruins.js）の門に近づくと一度だけ知らせる。
//  - 遺跡の「覇者の間」に入ると、その遺跡の覇者が目覚める（遺跡ごとに1回だけ、
//    ワールドに記録）。覇者は discovery.spawnLord が呼ぶ。
// 見つけた記録はプレイヤーごと（名所と同じ形）。
export const WONDER_KEY='hakkai:realm_wonders_v1', RUIN_KEY='hakkai:realm_ruins_v1', FOUND_MAX=256;
export const RUIN_SIGHT=24, WONDER_SIGHT=20;
export const lordKey=c=>`hakkai:ruin_lord_${c.r}_${c.x}_${c.z}`;
export function readList(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'[]');return Array.isArray(v)?v.filter(s=>typeof s==='string').slice(-FOUND_MAX):[];}catch{return [];}
}
// ctx: wonderNear(r,x,z), ruinNear(r,x,z), ruinRoom(c,x,z), cachePoint(c)?,
// world (dynamic properties), spawnLord(d,r,at,name), notice(p,line), report.
export function createRuinDiscovery({wonderNear=()=>undefined,ruinNear=()=>undefined,ruinRoom=()=>undefined,world,spawnLord=()=>undefined,notice=()=>{},report=()=>{},peaceful=()=>false}){
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 function remember(p,key,value){
  const list=readList(p.getDynamicProperty(key));if(list.includes(value))return 0;
  list.push(value);p.setDynamicProperty(key,JSON.stringify(list.slice(-FOUND_MAX)));return list.length;
 }
 function wonderTick(p,r,l){
  const c=wonderNear(r,l.x,l.z);if(!c)return undefined;
  if(Math.hypot(l.x-c.x,l.z-c.z)>c.reach+WONDER_SIGHT)return undefined;
  const n=remember(p,WONDER_KEY,`${r}:${c.x},${c.z}`);if(!n)return undefined;
  notice(p,`§b奇景「${c.name}」を見つけた（${n}件目）。${c.hint}`);
  return c;
 }
 function ruinTick(p,r,l){
  const c=ruinNear(r,l.x,l.z);if(!c)return undefined;
  let found;
  if(Math.hypot(l.x-c.mouth.x,l.z-c.mouth.z)<=RUIN_SIGHT||Math.hypot(l.x-c.x,l.z-c.z)<=RUIN_SIGHT+10){
   const n=remember(p,RUIN_KEY,c.id);
   if(n){notice(p,`§d地下遺跡「${c.name}」を見つけた（${n}件目）。奥の「覇者の間」に、ぬしと宝物庫が眠っている`);found=c;}
  }
  // 覇者の間：部屋の中、床から天井までの高さにいるとき
  const room=ruinRoom(c,l.x,l.z);
  if(room?.type==='boss'&&room.inside&&l.y>=c.F-1&&l.y<=c.F+8){
   let done=false;try{done=Boolean(world.getDynamicProperty(lordKey(c)));}catch{}
   if(!done&&!peaceful()){
    try{world.setDynamicProperty(lordKey(c),1);}catch{}
    const e=spawnLord(p.dimension,r,{x:room.centre.x+.5,y:c.F+.1,z:room.centre.z+.5},c.name);
    if(!e)try{world.setDynamicProperty(lordKey(c),undefined);}catch{}
    return {lord:e,ruin:c};
   }
  }
  return found;
 }
 function playerTick(p){
  try{
   const r=realmOf(p.dimension?.id);if(r<0)return undefined;
   const l=p.location;
   return ruinTick(p,r,l)??wonderTick(p,r,l);
  }catch(err){report('奇景と遺跡の発見',err);return undefined;}
 }
 return {playerTick,counts:p=>({wonders:readList(p.getDynamicProperty(WONDER_KEY)).length,ruins:readList(p.getDynamicProperty(RUIN_KEY)).length})};
}
