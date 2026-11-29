import {GameMode,EntityDamageCause} from '@minecraft/server';
import {prepareCombatRay} from './combat_wind_ray.js';
import {clearWarFootprint} from './war_footprint.js';

export const SENTRY_TYPE='hakkai:war_sentry',SENTRY_FRAME='hakkai:war_sentry_frame',SENTRY_CONTROLLER='hakkai:war_sentry_controller';
export const SENTRY_AMMO='hakkai:war_ammo',SENTRY_LIFETIME=3600,SENTRY_LIMIT=4;
const RANGE=18,DAMAGE=10,TELEGRAPH=20,INTERVAL=40;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const modes=[GameMode.Survival,GameMode.Adventure,GameMode.Creative];
// Bounded, temporary, player-owned allied robot. Only a provider backed by
// the current real battle can nominate targets; never nominate players or
// ambient mobs. All world/engine writes are best effort, not transactional.
export function setupWarSentry({system,unlocked,tier,warEnabled,targets,safe,safeNear,state,notice=()=>{},report=()=>{}}){
 const owners=new Map(),robots=new Map(),armed=new Map();let spawning=false,deploying=false;
 const container=p=>p.getComponent('minecraft:inventory')?.container;
 const held=p=>container(p)?.getItem(p.selectedSlotIndex)?.typeId;
 function eligible(p,free=false){try{const s=free?state(p):undefined;return p?.isValid&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&unlocked(p)&&tier()>=3&&warEnabled()&&(!free||!s?.busy&&!s?.menu);}catch{return false;}}
 function debit(c,id){if(!c)return false;for(let i=0;i<c.size;i++){const item=c.getItem(i);if(item?.typeId!==id||!Number.isInteger(item.amount)||item.amount<1)continue;const next=item.amount>1?item.clone():undefined;if(next)next.amount--;c.setItem(i,next);return true;}return false;}
 function hasAmmo(c){for(let i=0;i<(c?.size??0);i++){const x=c.getItem(i);if(x?.typeId===SENTRY_AMMO&&Number.isInteger(x.amount)&&x.amount>0)return true;}return false;}
 const clearAt=(d,loc)=>clearWarFootprint(d,loc,0.65,safe,false);
 function freeAt(d,loc,ignore){try{return !d.getEntities({location:loc,maxDistance:1.5}).some(e=>e?.isValid&&!ignore.has(e.id));}catch{return false;}}
 function remove(entry){if(!entry)return;if(entry.owner&&owners.get(entry.owner.id)===entry)owners.delete(entry.owner.id);entry.retiring=true;entry.aim=undefined;
  try{if(entry.entity.isValid)entry.entity.remove();}catch(err){report('支援ロボットの撤去',err);}try{if(!entry.entity.isValid)robots.delete(entry.entity.id);}catch{}
 }
 function abandon(entity,owner){if(!entity?.isValid)return;const entry=robots.get(entity.id)??{entity,owner,retiring:true};robots.set(entity.id,entry);remove(entry);}
 function deploy(p){if(deploying)return false;deploying=true;let entity;try{
  if(!eligible(p,true)||held(p)!==SENTRY_CONTROLLER||owners.has(p.id)||robots.size>=SENTRY_LIMIT)return false;
  const d=p.dimension,v=p.getViewDirection(),n=Math.hypot(v.x,v.z);if(!Number.isFinite(n)||n<.01)return false;
  const q={x:p.location.x+v.x/n*3,y:p.location.y,z:p.location.z+v.z/n*3},at=safeNear(d,q,2);
  if(!at||distance(at,p.location)<1.5||distance(at,p.location)>6||!clearAt(d,at)||!freeAt(d,at,new Set([p.id])))return notice(p,'§e支援ロボットを展開できる空間がありません'),false;
  const mode=p.getGameMode();if(mode!==GameMode.Creative&&!debit(container(p),SENTRY_FRAME))return notice(p,'§e支援ロボットフレームが必要です'),false;
  if(!eligible(p,true)||p.getGameMode()!==mode||held(p)!==SENTRY_CONTROLLER||p.dimension.id!==d.id||distance(at,p.location)<1.5||distance(at,p.location)>6||!clearAt(d,at)||!freeAt(d,at,new Set([p.id])))return false;
  spawning=true;entity=d.spawnEntity(SENTRY_TYPE,at,{initialPersistence:false});if(!entity?.isValid)throw Error('invalid sentry');entity.addTag('hakkai_war_sentry');
  const entry={entity,owner:p,created:system.currentTick,until:system.currentTick+SENTRY_LIFETIME,next:system.currentTick+20};owners.set(p.id,entry);robots.set(entity.id,entry);
  notice(p,'§b支援ロボットを展開。しゃがみ制御で待機／追従、通常使用で撤去。');return true;
 }catch(err){try{abandon(entity,p);}catch{}report('支援ロボットの展開',err);return false;}finally{spawning=false;deploying=false;}}
 function use(p){try{const entry=owners.get(p?.id);if(entry){if(held(p)!==SENTRY_CONTROLLER||system.currentTick-entry.created<5||system.currentTick<(entry.nextControl??0))return false;if(p.isSneaking){if(!eligible(p,true)||!entry.entity.isValid)return false;entry.hold=!entry.hold;entry.nextControl=system.currentTick+7;notice(p,entry.hold?'§b支援ロボット：その場で待機':'§b支援ロボット：追従');return true;}remove(entry);notice(p,'§e支援ロボットを撤去。フレームは戻りません。');return true;}
  if(!eligible(p,true)||held(p)!==SENTRY_CONTROLLER){armed.delete(p?.id);return false;}const t=system.currentTick,prev=armed.get(p.id);
  if(!prev||t>prev.until||prev.dimension!==p.dimension.id||prev.slot!==p.selectedSlotIndex){armed.set(p.id,{since:t,until:t+100,dimension:p.dimension.id,slot:p.selectedSlotIndex});notice(p,'§e支援ロボット：フレームを1個消費し最大3分、返却なし。九世界の実戦で弾薬を使い敵兵へ自動射撃。周囲の被害に注意。5秒以内に再使用して確認。');return false;}
  if(t-prev.since<5)return false;armed.delete(p.id);return deploy(p);
 }catch(err){report('支援ロボットの操作',err);return false;}}
 function eligibleTargets(p,e){try{const list=targets(p,e.location);return Array.isArray(list)?list.filter(x=>x?.isValid&&x.typeId!=='minecraft:player'&&x.dimension.id===e.dimension.id):[];}catch(err){report('支援ロボットの対象確認',err);return [];}}
 function aimAt(e,target){try{const a=e.getHeadLocation(),b=target.getHeadLocation?.()??{...target.location,y:target.location.y+1},v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};if(![a.x,a.y,a.z,v.x,v.y,v.z].every(Number.isFinite)||Math.hypot(v.x,v.y,v.z)>RANGE)return;return prepareCombatRay(e,RANGE,x=>x.id===target.id,a,v);}catch{return undefined;}}
 // A brief dotted warning is refreshed during the one-second lock-on. It is
 // cosmetic only; the actual shot always performs its own full recheck.
 function telegraph(e,ray){
  try{e.setRotation({x:0,y:Math.atan2(-ray.direction.x,ray.direction.z)*180/Math.PI});}catch{}
  let shown=false;for(const fraction of [.25,.5,.75])try{e.dimension.spawnParticle('hakkai:shot_spark',{x:ray.origin.x+ray.direction.x*ray.distance*fraction,y:ray.origin.y+ray.direction.y*ray.distance*fraction,z:ray.origin.z+ray.direction.z*ray.distance*fraction});shown=true;}catch{}
  return shown;
 }
 function shoot(entry,target,t){const e=entry.entity,p=entry.owner;try{
  if(!eligible(p)||p.getGameMode()===GameMode.Creative||!eligibleTargets(p,e).some(x=>x.id===target.id))return;
  let ray=aimAt(e,target);if(!ray?.target||ray.target.id!==target.id)return;const c=container(p);if(!debit(c,SENTRY_AMMO))return;
  // Callback-sensitive writes may change access, target, cover, or owners.
  if(!eligible(p)||p.getGameMode()===GameMode.Creative||owners.get(p.id)!==entry||!e.isValid||e.dimension.id!==p.dimension.id||distance(e.location,p.location)>32||!eligibleTargets(p,e).some(x=>x.id===target.id))return;
  ray=aimAt(e,target);if(!ray?.target||ray.target.id!==target.id)return;
  try{e.playAnimation('animation.hakkai.war_sentry.fire',{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}
  try{e.dimension.playSound('random.bow',e.location,{volume:.35,pitch:1.3});}catch{}
  for(let i=1;i<=Math.min(6,Math.ceil(ray.distance/3));i++){const n=ray.distance*i/Math.min(6,Math.ceil(ray.distance/3));try{e.dimension.spawnParticle('hakkai:wind_trace',{x:ray.origin.x+ray.direction.x*n,y:ray.origin.y+ray.direction.y*n,z:ray.origin.z+ray.direction.z*n});}catch{}}
  if(target.isValid&&target.typeId!=='minecraft:player'&&target.dimension.id===e.dimension.id)target.applyDamage(DAMAGE,{cause:EntityDamageCause.projectile,damagingEntity:e});
 }catch(err){report('支援ロボットの射撃',err);}}
 function tick(){const t=system.currentTick;if(t%5||(!robots.size&&!armed.size))return;let enabled=false,industry=0;try{enabled=warEnabled();industry=tier();}catch{}
  for(const [id,v] of armed)if(!enabled||industry<3||t>v.until)armed.delete(id);
  for(const entry of [...robots.values()])try{const e=entry.entity,p=entry.owner;if(entry.retiring){remove(entry);continue;}
   if(!e.isValid||!p?.isValid||!enabled||industry<3||!unlocked(p)||!modes.includes(p.getGameMode())||e.dimension.id!==p.dimension.id||distance(e.location,p.location)>32||t>=entry.until){remove(entry);continue;}
   // Follow slowly on loaded, verified flat ground without touching blocks.
   if(!entry.hold&&t%10===0&&distance(e.location,p.location)>5){const dx=p.location.x-e.location.x,dz=p.location.z-e.location.z,len=Math.hypot(dx,dz);if(len>.01){const at={x:e.location.x+dx/len*.16,y:e.location.y,z:e.location.z+dz/len*.16};if(clearAt(e.dimension,at)&&freeAt(e.dimension,at,new Set([e.id,p.id])))try{if(e.tryTeleport(at,{checkForBlocks:true,rotation:{x:0,y:Math.atan2(-dx,dz)*180/Math.PI}}))try{e.playAnimation('animation.hakkai.war_sentry.step',{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}}catch{}}}
   if(entry.aim){const target=entry.aim.target;if(t>=entry.aim.at){entry.aim=undefined;entry.next=t+INTERVAL;shoot(entry,target,t);}else{const still=eligible(p)&&p.getGameMode()!==GameMode.Creative&&eligibleTargets(p,e).some(x=>x.id===target.id),ray=still&&aimAt(e,target);if(!ray?.target||ray.target.id!==target.id){entry.aim=undefined;entry.next=t+10;}else telegraph(e,ray);}continue;}
   if(t<entry.next||p.getGameMode()===GameMode.Creative||!hasAmmo(container(p)))continue;
   const list=eligibleTargets(p,e).filter(x=>distance(e.location,x.location)<=RANGE).sort((a,b)=>distance(e.location,a.location)-distance(e.location,b.location)||String(a.id).localeCompare(String(b.id)));
   for(const target of list){const ray=aimAt(e,target);if(!ray?.target||ray.target.id!==target.id)continue;entry.aim={target,at:t+TELEGRAPH};let warned=telegraph(e,ray);try{e.dimension.playSound('random.click',e.location,{volume:.3,pitch:1.2});warned=true;}catch{}if(!warned){entry.aim=undefined;entry.next=t+INTERVAL;}break;}
  }catch(err){report('支援ロボットの進行',err);remove(entry);}
 }
 function status(p,t){try{if(!p?.isValid||held(p)!==SENTRY_CONTROLLER)return '';const e=owners.get(p.id);if(!e||!e.entity.isValid)return '';let ammo=0;const c=container(p);for(let i=0;i<(c?.size??0);i++){const item=c.getItem(i);if(item?.typeId===SENTRY_AMMO&&Number.isInteger(item.amount)&&item.amount>0)ammo+=item.amount;}return `§b支援機 ${e.hold?'待機':'追従'}｜残り ${Math.max(0,Math.ceil((e.until-t)/20))}秒｜弾薬 ${ammo}${e.aim?' §e照準中':''}`;}catch{return '';}}
 function clear(p){armed.delete(p?.id);remove(owners.get(p?.id));}
 function onDeath(e){armed.delete(e?.id);remove(owners.get(e?.id)??robots.get(e?.id));}
 function onLoad(e){try{if(e?.typeId!==SENTRY_TYPE||!e.isValid||spawning)return;const entry=robots.get(e.id);if(entry?.retiring)remove(entry);else if(!entry)abandon(e,undefined);}catch(err){report('支援ロボットの復旧',err);}}
 return {use,deploy,tick,status,clear,onDeath,onLoad,isSpawning:()=>spawning,isSentry:e=>robots.has(e?.id),activeCount:()=>robots.size,ownerSentry:p=>owners.get(p?.id)?.entity};
}
