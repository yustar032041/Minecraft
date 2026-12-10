import {GameMode} from '@minecraft/server';

// A dedicated skiff entity is used as a temporary, one-seat vehicle. This is not a
// movable block-built ship: no inventory, world blocks or passengers are moved.
export const SKIFF_TYPE='hakkai:water_skiff',SKIFF_CONTROLLER='hakkai:water_skiff_helm';
export const SKIFF_TAG='hakkai_personal_skiff',SKIFF_LIFETIME=560,SKIFF_MAX_ACTIVE=4;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const validModes=[GameMode.Survival,GameMode.Creative];

// Strict, conservative footprint: source water in every hull column and three
// blocks of air above it. The ferry visual is longer than its collision box,
// so sample a square big enough to enclose it at any yaw. Check every block's
// chunk before reading it. We never modify water, plants or structures.
export function clearSkiffWater(d,at){
 try{
  if(!d||!at||![at.x,at.y,at.z].every(Number.isFinite))return false;
  const y=Math.floor(at.y),minX=Math.floor(at.x-1.35),maxX=Math.floor(at.x+1.35),minZ=Math.floor(at.z-1.35),maxZ=Math.floor(at.z+1.35);
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++)for(let h=0;h<=3;h++){
   const p={x,y:y+h,z};if(!d.isChunkLoaded(p))return false;const b=d.getBlock(p);if(!b)return false;
   if(h===0){if(b.typeId!=='minecraft:water'||b.permutation?.getState('liquid_depth')!==0)return false;}
   else if(b.typeId!=='minecraft:air')return false;
  }
  return true;
 }catch{return false;}
}
function emptySkiffSpace(d,at,ignore){
 try{
  const maxDistance=4.5;
  return !d.getEntities({location:at,maxDistance}).some(e=>{
   if(!e?.isValid||ignore.has(e.id))return false;const l=e.location;
   if(!l||![l.x,l.y,l.z].every(Number.isFinite))return true;
   return Math.abs(l.x-at.x)<=2.25&&Math.abs(l.z-at.z)<=2.25&&l.y>=at.y-2&&l.y<=at.y+4;
  });
 }catch{return false;}
}
function spawnPoint(p){
 const d=p.dimension,origin=p.location,ox=Math.floor(origin.x),oy=Math.floor(origin.y),oz=Math.floor(origin.z),candidates=[];
 for(let dy=-2;dy<=1;dy++)for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
  const at={x:ox+dx+.5,y:oy+dy+.82,z:oz+dz+.5},dist=distance(at,origin);if(dist>=2&&dist<=6)candidates.push({at,dist});
 }
 candidates.sort((a,b)=>a.dist-b.dist);
 return candidates.find(({at})=>clearSkiffWater(d,at)&&emptySkiffSpace(d,at,new Set([p.id])))?.at;
}
export function setupWaterSkiff({system,state,notice=()=>{},report=()=>{}}){
 const pilots=new Map(),boats=new Map(),armed=new Map();let spawning=false,deploying=false,pendingEntity;
 const held=p=>p.getComponent('minecraft:inventory')?.container?.getItem(p.selectedSlotIndex)?.typeId;
 const eligible=p=>p?.isValid&&p.typeId==='minecraft:player'&&validModes.includes(p.getGameMode())&&!state(p)?.busy&&!state(p)?.menu;
 const riding=(e,p)=>e?.isValid&&p?.isValid&&e.dimension.id===p.dimension.id&&e.getComponent('minecraft:rideable')?.getRiders().some(r=>r.id===p.id);
 function remove(entry){
  if(!entry)return;if(pilots.get(entry.pilot.id)===entry)pilots.delete(entry.pilot.id);entry.retiring=true;
  try{const ride=entry.entity.getComponent('minecraft:rideable');for(const p of ride?.getRiders()??[])ride.ejectRider(p);}catch(e){report('小舟からの降車',e);}
  try{if(entry.entity.isValid)entry.entity.remove();}catch(e){report('小舟の撤去',e);}
  try{if(!entry.entity.isValid)boats.delete(entry.entity.id);}catch{}
 }
 function deploy(p){
  if(deploying)return false;deploying=true;let entity;
  try{
   if(!eligible(p)||held(p)!==SKIFF_CONTROLLER||pilots.has(p.id)||boats.size>=SKIFF_MAX_ACTIVE||p.getComponent('minecraft:riding'))return false;
   const d=p.dimension,at=spawnPoint(p);if(!at)return notice(p,'§e近くに広く空いた水源面がありません'),false;
   // Recheck after all world queries: the player or environment may change.
   if(!eligible(p)||held(p)!==SKIFF_CONTROLLER||p.dimension.id!==d.id||distance(at,p.location)<2||distance(at,p.location)>6||p.getComponent('minecraft:riding')||!clearSkiffWater(d,at)||!emptySkiffSpace(d,at,new Set([p.id])))return false;
   if(!eligible(p)||held(p)!==SKIFF_CONTROLLER||p.dimension.id!==d.id||distance(at,p.location)<2||distance(at,p.location)>6||p.getComponent('minecraft:riding')||!clearSkiffWater(d,at))return false;
   spawning=true;entity=d.spawnEntity(SKIFF_TYPE,at,{initialPersistence:false});if(!entity?.isValid)throw Error('invalid skiff');pendingEntity=entity;entity.addTag(SKIFF_TAG);
   const ride=entity.getComponent('minecraft:rideable');if(!ride?.addRider(p)||!riding(entity,p))throw Error('cannot board skiff');
   if(!eligible(p)||held(p)!==SKIFF_CONTROLLER||entity.dimension.id!==d.id||distance(entity.location,at)>.001||!riding(entity,p)||!clearSkiffWater(d,at)||!emptySkiffSpace(d,at,new Set([p.id,entity.id])))throw Error('skiff surroundings changed');
   const entry={entity,pilot:p,until:system.currentTick+SKIFF_LIFETIME};pilots.set(p.id,entry);boats.set(entity.id,entry);
   notice(p,'§b小舟の試作に搭乗。操縦符を持ち移動入力で水面移動。降車・再使用・約28秒で撤去します。水中に降りる場合があります。');return true;
  }catch(err){if(entity?.isValid){const entry=boats.get(entity.id)??{entity,pilot:p,retiring:true};boats.set(entity.id,entry);remove(entry);}report('小舟の展開',err);return false;}
  finally{pendingEntity=undefined;spawning=false;deploying=false;}
 }
 function use(p){try{
  const entry=pilots.get(p?.id);if(entry){armed.delete(p.id);remove(entry);return true;}
  if(!eligible(p)||held(p)!==SKIFF_CONTROLLER){armed.delete(p?.id);return false;}
  const previous=armed.get(p.id),t=system.currentTick;if(!previous||t>previous.until||previous.dimension!==p.dimension.id||previous.slot!==p.selectedSlotIndex){
   armed.set(p.id,{since:t,until:t+100,dimension:p.dimension.id,slot:p.selectedSlotIndex});
   notice(p,'§e小舟の試作：1人乗り、約28秒後や降車時に撤去。水中で降りる・溺れる危険があります。自作船体・チェスト・他の生物は運べません。5秒以内にもう一度使用して確認。');return false;
  }
  if(t-previous.since<7)return false;armed.delete(p.id);return deploy(p);
 }catch(err){report('小舟の確認',err);return false;}}
 function tick(){
  if(system.currentTick%2||(!boats.size&&!armed.size))return;
  for(const [id,a] of armed)if(system.currentTick>a.until)armed.delete(id);
  for(const entry of [...boats.values()])try{
   const e=entry.entity,p=entry.pilot;if(entry.retiring){remove(entry);continue;}
   if(!e.isValid||!p.isValid||!riding(e,p)||system.currentTick>=entry.until||!validModes.includes(p.getGameMode())){remove(entry);continue;}
   if(held(p)!==SKIFF_CONTROLLER||state(p)?.busy||state(p)?.menu)continue;
   const input=p.inputInfo?.getMovementVector(),v=p.getViewDirection(),len=Math.hypot(v.x,v.z);
   if(!input||!Number.isFinite(input.x)||!Number.isFinite(input.y)||!Number.isFinite(len)||len<.01)continue;
   const ix=Math.max(-1,Math.min(1,input.x)),iy=Math.max(-1,Math.min(1,input.y)),dx=v.x/len*iy-v.z/len*ix,dz=v.z/len*iy+v.x/len*ix,size=Math.hypot(dx,dz);if(size<.05)continue;
   const old={...e.location},at={x:old.x+dx/Math.max(1,size)*.12,y:old.y,z:old.z+dz/Math.max(1,size)*.12},d=e.dimension;
   if(!clearSkiffWater(d,old)||!clearSkiffWater(d,at)){entry.blocked='水源・空間・読込を確認';entry.blockedUntil=system.currentTick+40;continue;}
   if(!emptySkiffSpace(d,at,new Set([p.id,e.id]))){entry.blocked='近くの実体・空間を確認';entry.blockedUntil=system.currentTick+40;continue;}
   // Entity-query callbacks can invalidate the rider, item, or craft position.
   if(pilots.get(p.id)!==entry||!riding(e,p)||!validModes.includes(p.getGameMode())||state(p)?.busy||state(p)?.menu||held(p)!==SKIFF_CONTROLLER||distance(e.location,old)>.001||system.currentTick>=entry.until||!clearSkiffWater(d,old)||!clearSkiffWater(d,at))continue;
   if(e.tryTeleport(at,{checkForBlocks:false,rotation:{x:0,y:Math.atan2(-v.x,v.z)*180/Math.PI}})===false){entry.blocked='移動できません';entry.blockedUntil=system.currentTick+40;}
   else {entry.blocked=undefined;entry.blockedUntil=undefined;}
  }catch(err){report('小舟の操縦',err);remove(entry);}
 }
 // Read-only expiry reminder. It cannot guarantee the craft will survive
 // until the displayed time or that a later dismount location is safe.
 function status(p,t){try{
  if(!p?.isValid||!Number.isFinite(t)||held(p)!==SKIFF_CONTROLLER)return '';
  const entry=pilots.get(p.id);if(!entry||entry.retiring||!riding(entry.entity,p))return '';
  const seconds=Math.max(0,Math.ceil((entry.until-t)/20));
  const blocked=entry.blocked&&t<=entry.blockedUntil?`｜停止：${entry.blocked}`:'';
  return `${seconds<=5||blocked?'§e':'§b'}小舟｜残り ${seconds}秒｜降車時は水中に注意${blocked}`;
 }catch{return '';}}
 function unmount(p){armed.delete(p?.id);remove(pilots.get(p?.id));}
 function onDeath(entity){armed.delete(entity?.id);remove(pilots.get(entity?.id)??boats.get(entity?.id));}
 // Only our tagged skiff is cleaned up. Port ferries are separate entities.
 function onLoad(entity){try{if(entity?.typeId!==SKIFF_TYPE||!entity.isValid||entity.id===pendingEntity?.id||!entity.hasTag(SKIFF_TAG))return;const entry=boats.get(entity.id);if(entry?.retiring)remove(entry);else if(!entry)entity.remove();}catch(err){report('小舟の復旧',err);}}
 return {use,deploy,tick,status,unmount,onDeath,onLoad,isSpawning:()=>spawning,isSkiff:e=>boats.has(e?.id),activeCount:()=>boats.size};
}
