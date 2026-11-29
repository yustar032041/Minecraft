import {GameMode,EntityDamageCause} from '@minecraft/server';
import {prepareCombatRay} from './combat_wind_ray.js';
import {clearWarFootprint} from './war_footprint.js';
import {isCombatTarget,combatEffectAllowed} from './combat_resonance.js';

export const MECH_TYPE='hakkai:war_mech',MECH_CONTROLLER='hakkai:war_mech_controller',MECH_FRAME='hakkai:war_mech_frame';
export const MECH_SHELL='hakkai:war_shell',MECH_LIFETIME=3600,MECH_MAX_ACTIVE=6;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const modes=[GameMode.Survival,GameMode.Adventure,GameMode.Creative];
// A temporary piloted machine. No explosions or terrain writes. Frames and
// shells are debited before effects; ambiguous writes are never rolled back.
export function setupWarMech({system,unlocked,tier,warEnabled,safe,safeNear,state,notice=()=>{},report=()=>{}}){
 const pilots=new Map(),machines=new Map(),armed=new Map(),firing=new Set();let spawning=false,deploying=false;
 const inventory=p=>p.getComponent('minecraft:inventory')?.container;
 const held=p=>inventory(p)?.getItem(p.selectedSlotIndex)?.typeId;
 const riding=(m,p)=>m?.isValid&&p?.isValid&&m.dimension.id===p.dimension.id&&m.getComponent('minecraft:rideable')?.getRiders().some(r=>r.id===p.id);
 function eligible(p,requireFree=true){try{return p?.isValid&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&unlocked(p)&&tier()>=4&&warEnabled()&&(!requireFree||!state(p)?.busy&&!state(p)?.menu);}catch{return false;}}
 const clearAt=(d,loc)=>clearWarFootprint(d,loc,0.68,safe,true);
 function freeAt(d,loc,ignore){try{return !d.getEntities({location:loc,maxDistance:1.7}).some(e=>e?.isValid&&!ignore.has(e.id));}catch{return false;}}
 function debit(c,type){for(let i=0;i<c.size;i++){const item=c.getItem(i);if(item?.typeId!==type||!Number.isInteger(item.amount)||item.amount<1)continue;const next=item.amount>1?item.clone():undefined;if(next)next.amount--;c.setItem(i,next);return true;}return false;}
 function remove(entry){if(!entry)return;if(pilots.get(entry.pilot.id)===entry)pilots.delete(entry.pilot.id);entry.retiring=true;
  try{const r=entry.entity.getComponent('minecraft:rideable');for(const p of r?.getRiders()??[])r.ejectRider(p);}catch{}
  try{if(entry.entity.isValid)entry.entity.remove();}catch(e){report('機体の撤去',e);}try{if(!entry.entity.isValid)machines.delete(entry.entity.id);}catch{}
 }
 function abandon(entity,pilot){if(!entity?.isValid)return;const entry=machines.get(entity.id)??{entity,pilot,kind:'cleanup',retiring:true};machines.set(entity.id,entry);remove(entry);}
 function deploy(p){if(deploying)return false;deploying=true;let e;try{
  if(!eligible(p)||held(p)!==MECH_CONTROLLER||pilots.has(p.id)||machines.size>=MECH_MAX_ACTIVE||p.getComponent('minecraft:riding'))return false;
  const d=p.dimension,v=p.getViewDirection(),n=Math.hypot(v.x,v.z);if(!Number.isFinite(n)||n<.01)return false;
  const search={x:p.location.x+v.x/n*3,y:p.location.y,z:p.location.z+v.z/n*3},at=safeNear(d,search,2);
  if(!at||dist(at,p.location)<1.5||dist(at,p.location)>6||!clearAt(d,at)||!freeAt(d,at,new Set([p.id])))return notice(p,'§e機体を展開できる安全な空間がありません'),false;
  const mode=p.getGameMode(),creative=mode===GameMode.Creative,c=inventory(p);if(!creative&&!debit(c,MECH_FRAME))return notice(p,'§e機体フレームが必要です'),false;
  // A write can run other callbacks; do not spawn if authority or position changed.
  if(!eligible(p)||p.getGameMode()!==mode||held(p)!==MECH_CONTROLLER||p.dimension.id!==d.id||dist(at,p.location)<1.5||dist(at,p.location)>6||!clearAt(d,at)||!freeAt(d,at,new Set([p.id]))||p.getComponent('minecraft:riding'))return false;
  spawning=true;e=d.spawnEntity(MECH_TYPE,at,{initialPersistence:false});if(!e?.isValid)throw Error('invalid mech');e.addTag('hakkai_mech_player');const ride=e.getComponent('minecraft:rideable');if(!ride?.addRider(p)||!riding(e,p))throw Error('cannot mount mech');
  const entry={entity:e,pilot:p,kind:'player',until:system.currentTick+MECH_LIFETIME,next:system.currentTick+10};pilots.set(p.id,entry);machines.set(e.id,entry);notice(p,'§b試作機体に搭乗。移動入力で歩行、制御器使用で砲撃、降りると撤去。最大3分。');return true;
 }catch(err){try{abandon(e,p);}catch{}report('機体の展開',err);return false;}finally{spawning=false;deploying=false;}}
 function fire(p){if(!p?.id||firing.has(p.id))return false;firing.add(p.id);try{
  const entry=pilots.get(p.id);if(!entry||entry.kind!=='player'||!eligible(p)||held(p)!==MECH_CONTROLLER||!riding(entry.entity,p)||system.currentTick<entry.next)return false;
  const mode=p.getGameMode(),creative=mode===GameMode.Creative,s=state(p);if(!creative&&(!Number.isFinite(s?.s)||s.s<5))return notice(p,'§e機体砲のスタミナが足りません'),false;
  let beam=prepareCombatRay(p,26,e=>isCombatTarget(e,p),undefined,undefined,new Set([entry.entity.id]));if(!beam)return false;
  const c=inventory(p);if(!creative&&!debit(c,MECH_SHELL))return notice(p,'§e戦役砲弾がありません'),false;
  if(!eligible(p)||held(p)!==MECH_CONTROLLER||pilots.get(p.id)!==entry||!riding(entry.entity,p)||p.getGameMode()!==mode||(!creative&&(state(p)!==s||!Number.isFinite(s.s)||s.s<5)))return false;
  // Inventory callbacks may move entities or create cover; never use the old ray.
  beam=prepareCombatRay(p,26,e=>isCombatTarget(e,p),undefined,undefined,new Set([entry.entity.id]));if(!beam)return false;
  entry.next=system.currentTick+30;try{entry.entity.playAnimation('animation.hakkai.war_mech.fire',{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}
  try{p.playSound('random.explode',{volume:.5,pitch:1.2});}catch{}
  for(let i=1;i<=Math.min(8,Math.ceil(beam.distance/3));i++){const n=beam.distance*i/Math.min(8,Math.ceil(beam.distance/3));try{p.dimension.spawnParticle('hakkai:wind_trace',{x:beam.origin.x+beam.direction.x*n,y:beam.origin.y+beam.direction.y*n,z:beam.origin.z+beam.direction.z*n});}catch{}}
  if(beam.target&&isCombatTarget(beam.target,p)&&combatEffectAllowed(p,beam.target))try{beam.target.applyDamage(50,{cause:EntityDamageCause.projectile,damagingEntity:p});}catch(e){report('機体砲の命中',e);}
  if(!creative)s.s=Math.max(0,s.s-5);return true;
 }catch(e){report('機体砲',e);return false;}finally{firing.delete(p.id);}}
 function use(p){if(pilots.has(p?.id))return fire(p);try{if(!eligible(p)||held(p)!==MECH_CONTROLLER){armed.delete(p?.id);return false;}const previous=armed.get(p.id),t=system.currentTick;if(!previous||t>previous.until||previous.dimension!==p.dimension.id||previous.slot!==p.selectedSlotIndex){armed.set(p.id,{since:t,until:t+100,dimension:p.dimension.id,slot:p.selectedSlotIndex});notice(p,'§e機体展開：フレーム1個を消費し最大3分。降車・停止・中断で撤去、返却なし。戦闘や周囲への被害に注意。5秒以内にもう一度使用して確認。');return false;}if(t-previous.since<5)return false;armed.delete(p.id);return deploy(p);}catch(err){report('機体の確認',err);return false;}}
 function tick(){if(system.currentTick%2||(!machines.size&&!armed.size))return;let enabled=false,industry=0;try{enabled=warEnabled();industry=tier();}catch{}for(const [id,confirmation] of armed)if(!enabled||industry<4||system.currentTick>confirmation.until)armed.delete(id);for(const e of [...machines.values()])try{
  const m=e.entity,p=e.pilot;if(e.retiring){remove(e);continue;}if(!m.isValid||!p.isValid||!riding(m,p)||!enabled||system.currentTick>=e.until){remove(e);continue;}
  if(e.kind!=='player')continue;if(!modes.includes(p.getGameMode())||!unlocked(p)||industry<4){remove(e);continue;}const s=state(p);if(s?.busy||s?.menu)continue;
  const input=p.inputInfo?.getMovementVector(),v=p.getViewDirection(),len=Math.hypot(v.x,v.z);if(!input||!Number.isFinite(input.x)||!Number.isFinite(input.y)||!Number.isFinite(len)||len<.01)continue;
  const ix=Math.max(-1,Math.min(1,input.x)),iy=Math.max(-1,Math.min(1,input.y)),dx=v.x/len*iy-v.z/len*ix,dz=v.z/len*iy+v.x/len*ix,size=Math.hypot(dx,dz);if(size<.05)continue;
  const at={x:m.location.x+dx/Math.max(1,size)*.12,y:m.location.y,z:m.location.z+dz/Math.max(1,size)*.12};if(clearAt(m.dimension,at)&&freeAt(m.dimension,at,new Set([p.id,m.id]))&&m.tryTeleport(at,{checkForBlocks:true,rotation:{x:0,y:Math.atan2(-v.x,v.z)*180/Math.PI}})&&system.currentTick>=(e.nextStep??0)){e.nextStep=system.currentTick+10;try{m.playAnimation('animation.hakkai.war_mech.step',{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}}
 }catch(err){report('機体の制御',err);remove(e);}}
 function spawnNpc(pilot,faction,battleId){if(deploying)return;deploying=true;let entity;try{
  if(!pilot?.isValid||!['alliance','raiders'].includes(faction)||!Number.isSafeInteger(battleId)||battleId<1||machines.size>=MECH_MAX_ACTIVE||pilots.has(pilot.id)||pilot.getComponent('minecraft:riding'))return;
  const valid=faction==='alliance'?pilot.typeId==='minecraft:villager_v2':['minecraft:pillager','minecraft:vindicator'].includes(pilot.typeId);if(!valid||!clearAt(pilot.dimension,pilot.location)||!freeAt(pilot.dimension,pilot.location,new Set([pilot.id])))return;
  spawning=true;entity=pilot.dimension.spawnEntity(MECH_TYPE,pilot.location,{initialPersistence:false});if(!entity?.isValid)throw Error('invalid NPC mech');entity.addTag('hakkai_worldwar_enemy');entity.addTag(`hakkai_worldwar_${battleId}`);if(faction==='raiders')entity.addTag('hakkai_mech_hostile');
  const ride=entity.getComponent('minecraft:rideable');if(!ride?.addRider(pilot)||!riding(entity,pilot))throw Error('cannot mount NPC');const e={entity,pilot,kind:'npc',until:system.currentTick+MECH_LIFETIME};pilots.set(pilot.id,e);machines.set(entity.id,e);return entity;
 }catch(err){try{abandon(entity,pilot);}catch{}report('戦役兵の機体',err);return undefined;}finally{spawning=false;deploying=false;}}
 // Read-only controller HUD; this is a cooldown display, not a guarantee that
 // the next shot will pass authority, stamina, line-of-sight or inventory checks.
 function status(p,t){try{
  if(!p?.isValid||held(p)!==MECH_CONTROLLER||!Number.isFinite(t))return '';
  const e=pilots.get(p.id);if(!e||e.kind!=='player'||e.retiring||!riding(e.entity,p))return '';
  const creative=p.getGameMode()===GameMode.Creative,c=inventory(p);let shells=0;
  if(!creative)for(let i=0;i<(c?.size??0);i++){const item=c.getItem(i);if(item?.typeId===MECH_SHELL&&Number.isInteger(item.amount)&&item.amount>0)shells+=item.amount;}
  const cooldown=Math.max(0,Math.ceil((e.next-t)/20)),remaining=Math.max(0,Math.ceil((e.until-t)/20));
  return `§b搭乗機｜残り ${remaining}秒｜砲弾 ${creative?'∞':shells}｜${cooldown?`砲撃待ち ${cooldown}秒`:'砲撃間隔完了'}`;
 }catch{return '';}}
 function unmount(p){armed.delete(p?.id);remove(pilots.get(p?.id));}
 function onDeath(entity){armed.delete(entity?.id);remove(pilots.get(entity?.id)??machines.get(entity?.id));}
 function onLoad(entity){try{if(entity?.typeId!==MECH_TYPE||!entity.isValid||spawning)return;const tracked=machines.get(entity.id);if(tracked?.retiring)remove(tracked);else if(!tracked)entity.remove();}catch(e){report('機体の復旧',e);}}
 return {use,deploy,fire,tick,status,spawnNpc,unmount,onDeath,onLoad,isSpawning:()=>spawning,isMech:e=>machines.has(e?.id),pilotMachine:p=>{try{const e=pilots.get(p?.id);return e&&riding(e.entity,p)?e.entity:undefined;}catch{return undefined;}},activeCount:()=>machines.size};
}
