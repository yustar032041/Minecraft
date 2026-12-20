import {GameMode,EntityDamageCause} from '@minecraft/server';
import {prepareCombatRay} from './combat_wind_ray.js';
import {isShotTarget} from './combat_resonance.js';
import {isPlayerOpponent} from './friendly_fire.js';
import {createGunEffects,GUN_ANIM,GUN_FX,GUN_ANIM_PROPERTY,GUN_MODS_PROPERTY,setGunProperty,gunModsMask} from './war_gun_effects.js';
import {WAR_AMMO_KIND_KEY,WAR_AMMO_KINDS,gunAmmoKind,heldAmmoKind,pickAmmoKind,ammoStats,pelletOffsets,mutantMultiplier} from './war_ammo.js';

// Experimental hitscan. The magazine is stored on the individual non-stackable
// item. Writes are conservative: ambiguous engine failures can lose ammo but
// must never grant a free shot or refill.
export const WAR_GUNS=Object.freeze({
 'hakkai:war_pistol':Object.freeze({name:'ピストル',tier:1,damage:22,range:22,delay:12,pellets:1,auto:false,capacity:12,reload:30,stamina:2,kick:.009}),
 'hakkai:war_shotgun':Object.freeze({name:'ショットガン',tier:2,damage:11,range:10,delay:24,pellets:4,auto:false,capacity:6,reload:40,stamina:5,kick:.025}),
 'hakkai:war_rifle':Object.freeze({name:'アサルトライフル',tier:3,damage:14,range:26,delay:6,pellets:1,auto:true,capacity:24,reload:40,stamina:2,kick:.013}),
 'hakkai:war_machine_gun':Object.freeze({name:'機関銃',tier:4,damage:11,range:23,delay:4,pellets:1,auto:true,capacity:40,reload:55,stamina:2,kick:.016}),
 'hakkai:war_cannon':Object.freeze({name:'携帯砲',tier:4,damage:68,range:28,delay:38,pellets:1,auto:false,capacity:1,reload:60,stamina:8,kick:.035,ammo:'hakkai:war_shell'}),
 'hakkai:war_sniper':Object.freeze({name:'狙撃銃',tier:4,damage:100,range:48,delay:40,pellets:1,auto:false,capacity:5,reload:50,stamina:7,kick:.035})
});
export const WAR_AMMO='hakkai:war_ammo';
export const WAR_MAGAZINE='hakkai:war_magazine_v1';
export const GUN_MOD_KEYS=Object.freeze({rank:'hakkai:war_upgrade_v1',optic:'hakkai:war_optic_v1',stabilizer:'hakkai:war_stabilizer_v1',magazine:'hakkai:war_extended_mag_v1',cycle:'hakkai:war_cycle_v1',efficiency:'hakkai:war_efficiency_v1'});
export function gunMods(item){
 const out={};for(const [key,property] of Object.entries(GUN_MOD_KEYS)){const value=item.getDynamicProperty(property)??0;if(!Number.isInteger(value)||value<0||value>(key==='rank'?5:1))throw Error('invalid gun modification');out[key]=value;}return out;
}
export function gunCapacity(gun,mods){return mods.magazine?gun.capacity+Math.ceil(gun.capacity/2):gun.capacity;}
// Faster cycling trades 25% more recoil for a 25% shorter interval.
export function gunDelay(gun,mods){return mods.cycle?Math.max(2,Math.floor(gun.delay*.75)):gun.delay;}
export function gunStamina(gun,mods){return mods.efficiency?Math.max(1,gun.stamina-1):gun.stamina;}
function magazine(item,capacity){const v=item.getDynamicProperty(WAR_MAGAZINE);if(v===undefined)return 0;if(!Number.isInteger(v)||v<0||v>capacity)throw Error('invalid magazine');return v;}

// This detects observable item-state changes, not identity: two perfectly
// identical stacks (or copies) cannot be distinguished by the Bedrock API.
export function gunSnapshot(item){
 const gun=WAR_GUNS[item?.typeId];if(!gun)throw Error('not a war gun');const mods=gunMods(item),rounds=magazine(item,gunCapacity(gun,mods));
 const ids=typeof item.getDynamicPropertyIds==='function'?item.getDynamicPropertyIds().slice().sort():[WAR_MAGAZINE,...Object.values(GUN_MOD_KEYS)].sort();
 const properties=ids.map(id=>[id,item.getDynamicProperty(id)]);const lore=typeof item.getLore==='function'?item.getLore():[];
 return JSON.stringify([item.typeId,item.amount,rounds,mods,item.nameTag??null,lore,item.keepOnDeath??null,item.lockMode??null,properties]);
}

function ammoStack(c,ammo){for(let i=0;i<c.size;i++){const x=c.getItem(i);if(x?.typeId===ammo&&Number.isInteger(x.amount)&&x.amount>0)return [i,x];}}
function hasAmmo(p,gun){const c=p.getComponent('minecraft:inventory')?.container;return !!c&&!!ammoStack(c,gun.ammo??WAR_AMMO);}
function headshot(beam){
 // Bedrock supplies bounds distance, not a bone hit. Limit the approximation to
 // humanoids with a known head position; never claim a true skeleton hitbox.
 try{const e=beam.target;if(!e||!['minecraft:player','minecraft:zombie','minecraft:husk','minecraft:skeleton','minecraft:pillager','minecraft:vindicator'].includes(e.typeId))return false;
  const h=e.getHeadLocation(),y=beam.origin.y+beam.direction.y*beam.distance;return Number.isFinite(h.y)&&y>=h.y-.22&&y<=h.y+.22;
 }catch{return false;}
}
// 貫通弾（§10.4): 命中した個体の後ろの細い通路にいる相手を 1 体まで巻き込む。
const corridorHit=(e,anchor,dir)=>{
 try{const a=anchor.location,b=e.location,v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},d=Math.hypot(v.x,v.y,v.z);if(d<.6||d>8)return false;
  const dot=(v.x*dir.x+v.y*dir.y+v.z*dir.z)/d;if(dot<.8)return false;
  const px={x:dir.y*v.z-dir.z*v.y,y:dir.z*v.x-dir.x*v.z,z:dir.x*v.y-dir.y*v.x};
  return Math.hypot(px.x,px.y,px.z)/d<.8;
 }catch{return false;}
};
export function setupWarFirearms({system,unlocked,tier,state,players=()=>[],ignore=()=>undefined,notice=()=>{},report=()=>{}}){
 const steadied=new Map(),next=new Map(),holding=new Map(),reloads=new Map(),recoil=new Map(),aiming=new Map(),visualUntil=new Map(),fallbackState=new Map(),firing=new Set();
 state??=(p)=>{if(!fallbackState.has(p.id))fallbackState.set(p.id,{s:100});return fallbackState.get(p.id);};
 // Synced rig state for the attachable (magazine, slide, bolt, flash, hand).
 const effects=createGunEffects({system}),rigReset=new Map(),shotToggle=new Map();
 function rig(p,value,hold){
  setGunProperty(p,GUN_ANIM_PROPERTY,value);
  if(value!==GUN_ANIM.idle&&hold>0)rigReset.set(p.id,{p,at:system.currentTick+hold});else rigReset.delete(p.id);
 }
 // Player-body animations are cosmetic; errors never affect ammo or damage.
 // The client stop expression also ends a pose if the main-hand gun changes.
 function motion(p,id,phase,length,aimOnly=false){
  try{p.playAnimation(`animation.hakkai.gun_${id.slice('hakkai:war_'.length)}_${phase}`,{blendOutTime:.08,stopExpression:`query.any_animation_finished || !query.is_item_name_any('slot.weapon.mainhand','${id}')${aimOnly?' || !query.is_sneaking':''}`});}catch{}
  visualUntil.set(p.id,system.currentTick+length);
 }
 function reloadSound(p,phase,id){try{effects.reload(p,id,phase);}catch{}}
 const stageTimes=gun=>{const first=Math.max(1,Math.round(gun.reload*.25)),last=Math.max(first+1,Math.round(gun.reload*.7));return [first,last];};
 const container=p=>p.getComponent('minecraft:inventory')?.container;
 function startReload(p,id,gun,t,item){
  if(reloads.has(p.id))return false;
  const slot=p.selectedSlotIndex,mode=p.getGameMode(),dimension=p.dimension.id,session=state(p),snapshot=gunSnapshot(item),mods=gunMods(item),rounds=magazine(item,gunCapacity(gun,mods));
  // 弾種は装填した弾薬で決まる（§10.4): 持ち物にある弾薬から選ぶ。専用弾（砲弾）の銃は通常弾扱い。
  const kind=gun.ammo?'plain':pickAmmoKind(container(p),item),available=gun.ammo?hasAmmo(p,gun):kind!==undefined;
  // Inventory and permission calls can change the observed state. Never start
  // a timed operation on a different slot or a replaced, observable gun.
  const current=container(p)?.getItem(slot);if(!p.isValid||p.selectedSlotIndex!==slot||p.dimension.id!==dimension||p.getGameMode()!==mode||![GameMode.Survival,GameMode.Adventure].includes(mode)||!unlocked(p)||tier()<gun.tier||state(p)!==session||session?.busy||session?.menu||current?.typeId!==id||gunSnapshot(current)!==snapshot)return false;
  if(!available){next.set(p.id,t+20);motion(p,id,'empty',5);rig(p,GUN_ANIM.empty,6);try{effects.empty(p);}catch{}notice(p,gun.ammo?'§e砲弾がありません':'§e弾薬がありません');return false;}
  const [first,last]=stageTimes(gun);reloads.set(p.id,{p,id,slot,dimension,due:t+gun.reload,started:t,first,last,stage:0,rounds,snapshot,kind});next.set(p.id,t+gun.reload);aiming.delete(p.id);
  motion(p,id,'reload_open',first);rig(p,GUN_ANIM.out,gun.reload+4);reloadSound(p,0,id);
  notice(p,`§e${gun.name}をリロード中…${kind!=='plain'?`（${WAR_AMMO_KINDS[kind].name}弾）`:''}`);return false;
 }
 function finishReload(r){
  const p=r.p,gun=WAR_GUNS[r.id];if(!p?.id||firing.has(p.id))return;firing.add(p.id);try{
   if(!p.isValid||p.selectedSlotIndex!==r.slot||p.dimension.id!==r.dimension||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!unlocked(p)||tier()<gun.tier)return notice(p,'§7リロードは中断された');
   const c=container(p),item=c?.getItem(r.slot);if(item?.typeId!==r.id)return notice(p,'§7銃が持ち物から離れた');
   const s=state(p);if(s?.busy||s?.menu)return;
   // v2.3.12: 完了時は現在の銃から作り直す。開始時の観測写像との完全一致を要求す
   // ると、実機で写像が崩れたときに黙って無かったことにされて弾が入らない。
   // 改造の読み取りや弾倉の値が不正でも、基礎値に落として回復させる。
   let mods;try{mods=gunMods(item);}catch{mods={rank:0,optic:0,stabilizer:0,magazine:0,cycle:0,efficiency:0};}
   const capacity=gunCapacity(gun,mods);let have;try{have=magazine(item,capacity);}catch{have=0;}
   if(have>=capacity){notice(p,'§b弾倉は満杯です');return;}
   const wanted=gun.ammo?'plain':pickAmmoKind(c,item)??'plain';
   const ammoItem=gun.ammo??WAR_AMMO_KINDS[wanted]?.item??WAR_AMMO;
   const source=ammoStack(c,ammoItem);if(!source){notice(p,gun.ammo?'§e砲弾がありません':'§e弾薬がありません');return;}
   const [i,stack]=source,n=Math.min(capacity-have,stack.amount),rest=stack.amount>n?stack.clone():undefined;if(rest)rest.amount-=n;
   // Debit first; if either write throws, do not retry or restore ambiguously.
   c.setItem(i,rest);
   // A native write might invoke other code. Never overwrite a replaced slot.
   // 権限・段階・UI の再確認は借貨後も続ける（安全装置）。観測写像の一致だけは
   // 実機で崩れるので要求しない（銃が同じ枠にあれば装てんする）。
   const destination=container(p),current=destination?.getItem(r.slot),session=state(p);if(!p.isValid||p.selectedSlotIndex!==r.slot||p.dimension.id!==r.dimension||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!unlocked(p)||tier()<gun.tier||session?.busy||session?.menu||current?.typeId!==r.id)return notice(p,'§7リロードは中断された');
   const loaded=current.clone();loaded.setDynamicProperty(WAR_MAGAZINE,have+n);if(!gun.ammo)loaded.setDynamicProperty(WAR_AMMO_KIND_KEY,wanted);destination.setItem(r.slot,loaded);
   notice(p,`§a${gun.name} 装填 ${have+n}/${capacity}${wanted&&wanted!=='plain'?`（${WAR_AMMO_KINDS[wanted].name}弾）`:''}`);rig(p,GUN_ANIM.rack,4);
  }catch(err){report('銃のリロード',err);try{notice(r.p,'§cリロードに失敗した。もう一度試してください');}catch{}}finally{firing.delete(p.id);}
 }
 function fire(p,id){
  if(!p?.id||firing.has(p.id))return false;firing.add(p.id);
  const gun=WAR_GUNS[id];try{
   if(!gun||!p?.isValid||p.typeId!=='minecraft:player'||![GameMode.Survival,GameMode.Adventure,GameMode.Creative].includes(p.getGameMode()))return false;
   const c=container(p),slot=p.selectedSlotIndex,item=c?.getItem(slot);if(item?.typeId!==id)return false;
   const t=system.currentTick;if((next.get(p.id)??-1)>t||reloads.has(p.id))return false;
   if(!unlocked(p)||tier()<gun.tier){next.set(p.id,t+20);notice(p,'§e同盟の工業段階が必要です');return false;}
   const mode=p.getGameMode(),creative=mode===GameMode.Creative,s=state(p),dimension=p.dimension.id;if(s?.busy||s?.menu)return false;
   const snapshot=gunSnapshot(item),mods=gunMods(item),stamina=gunStamina(gun,mods),delay=gunDelay(gun,mods),kind=gunAmmoKind(item),ammo=ammoStats(gun,kind,mods);
   if(!creative&&(!Number.isFinite(s?.s)||s.s<stamina)){next.set(p.id,t+20);notice(p,'§eスタミナが足りません');return false;}
   const capacity=gunCapacity(gun,mods),rounds=creative?capacity:magazine(item,capacity);if(!rounds)return startReload(p,id,gun,t,item);
   const previous=recoil.get(p.id),bloom=Math.max(0,(previous?.amount??0)-(t-(previous?.tick??t))*.0005),aimed=!!p.isSneaking;
   const sway=Math.min(.09,bloom)*(aimed?(mods.optic?.22:.35):1),phase=(previous?.shots??0)*2.399963,dx=Math.cos(phase)*sway,dy=Math.sin(phase)*sway;
   const offsets=pelletOffsets(ammo.pellets);
   const trace=()=>{const direction=p.getViewDirection(),ignored=ignore(p),result=[];for(const offset of offsets){const horizontal=offset*(aimed?.65:1)+dx,v={x:direction.x-direction.z*horizontal,y:direction.y+dy,z:direction.z+direction.x*horizontal};const beam=prepareCombatRay(p,ammo.range*(mods.optic&&aimed?1.15:1),e=>isShotTarget(e),undefined,v,ignored);if(!beam)return;result.push(beam);}return result;};
   let beams=trace();if(!beams){next.set(p.id,t+8);return false;}
   if(!creative){const current=c.getItem(slot);if(!p.isValid||p.selectedSlotIndex!==slot||current?.typeId!==id||gunSnapshot(current)!==snapshot)return false;const updated=current.clone();updated.setDynamicProperty(WAR_MAGAZINE,rounds-1);const expected=gunSnapshot(updated);c.setItem(slot,updated);
    // Native inventory writes can synchronously change a player or the world.
    // Fail closed after debit; recompute the rays so new cover/friendlies block.
    const fresh=container(p)?.getItem(slot);if(!p.isValid||p.selectedSlotIndex!==slot||p.dimension.id!==dimension||p.getGameMode()!==mode||!unlocked(p)||tier()<gun.tier||state(p)!==s||s?.busy||s?.menu||!Number.isFinite(s?.s)||s.s<stamina||fresh?.typeId!==id||gunSnapshot(fresh)!==expected)return false;
    beams=trace();if(!beams){next.set(p.id,t+8);return false;}
   }else{
    // Creative has no debit callback, but ray and inventory APIs can still
    // change the caller. It must not bypass permission or item validation.
    const fresh=container(p)?.getItem(slot);if(!p.isValid||p.selectedSlotIndex!==slot||p.dimension.id!==dimension||p.getGameMode()!==mode||!unlocked(p)||tier()<gun.tier||state(p)!==s||s?.busy||s?.menu||fresh?.typeId!==id||gunSnapshot(fresh)!==snapshot)return false;
    beams=trace();if(!beams){next.set(p.id,t+8);return false;}
   }
   next.set(p.id,t+delay);recoil.set(p.id,{amount:Math.min(.12,bloom+ammo.kick*(aimed?.5:1)*(mods.stabilizer?.6:1)*(mods.cycle?1.25:1)),tick:t,shots:(previous?.shots??0)+1});
   motion(p,id,aimed?'fire_aimed':'fire',Math.min(3.2,delay));
   {const flip=!shotToggle.get(p.id);shotToggle.set(p.id,flip);rig(p,flip?GUN_ANIM.fireA:GUN_ANIM.fireB,GUN_FX[id]?.hold??6);try{effects.fire(p,id,beams);}catch{}}
   const hits=new Map();for(const beam of beams){if(beam.target)hits.set(beam.target,(hits.get(beam.target)??0)+ammo.damage*(headshot(beam)?(mods.optic?1.75:1.5):1));}
   // 変異体への弾種ボーナス（§10.4): 燐弾は変異体に 1.5 倍。変異体は種族名ではなく印（タグ）で判定する。
   const mutantKind=kind;
   // 貫通弾: 命中個体の後ろの通路にいる相手を 1 体まで同じ傷で射ぬく。
   if(ammo.pierce){const direction=p.getViewDirection();for(const beam of beams){const first=beam.target;if(!first?.isValid)continue;
    try{const near=p.dimension.getEntities({location:first.location,maxDistance:9}).filter(e=>e!==first&&e!==p&&isShotTarget(e)&&corridorHit(e,first,direction));if(near.length)hits.set(near[0],(hits.get(near[0])??0)+ammo.damage);}catch{/* 貫通しないだけ */}}}
   for(const [target,damage] of hits)try{
    let dealt=damage;
    if(mutantKind&&(target.hasTag?.('tengai_mutant')||target.typeId?.startsWith('hakkai:mutant')))dealt=damage*mutantMultiplier(mutantKind,true);
    // v2.3.12: 銃は当たった相手が何であっても傷をつける（対象の選別は射線側で
    // 無生物を素通しさせるだけ）。ただし仲間同士の傷つけ合いだけは従来どおり
    // フレンドリーファイアの設定に従う。applyDamage が失敗したら形式を変えて
    // 再試行し、それでもだめなら damage コマンドで傷を入れる。黙って 0 にはしない。
    if(target.typeId==='minecraft:player'&&!isPlayerOpponent(p,target))continue;
    let hurt=false;
    try{hurt=target.applyDamage(dealt,{cause:EntityDamageCause.projectile,damagingEntity:p})!==false;}catch{}
    if(!hurt)try{hurt=target.applyDamage(dealt)!==false;}catch{}
    if(!hurt)try{target.runCommand(`damage @s ${Math.max(1,Math.round(dealt))} projectile`);hurt=true;}catch{}
    if(!hurt){report('銃の命中',Error(`${target.typeId??'unknown'} に傷を入れられなかった`));continue;}
    // 弾種の追加効果（§10.4): 燐は着火・電撃は硬直・凍結は足止め。演出の失敗は傷を壊さない。
    try{if(ammo.burn)target.setOnFire?.(ammo.burn,true);}catch{}
    try{if(ammo.stun)target.addEffect?.('slowness',ammo.stun,{amplifier:5,showParticles:false});}catch{}
    try{if(ammo.root)target.addEffect?.('slowness',ammo.root,{amplifier:3,showParticles:false});}catch{}
   }catch(err){report('銃の命中',err);}
   // Existing before-hurt stamina protection reads the session during
   // applyDamage; debit afterwards so spending the final points is not canceled.
   if(!creative)s.s=Math.max(0,s.s-stamina);
   return true;
  }catch(err){report('銃の発射',err);return false;}finally{firing.delete(p.id);}
 }
 // Crouch and look almost straight down while using a gun for a deliberate
 // tactical reload. Ordinary crouched aiming still fires, and auto-fire only
 // tests the gesture on the initial press rather than during a burst.
 function reloadGesture(p){return !!p.isSneaking&&p.getViewDirection().y<=-.92;}
 function requestReload(p,id){
  if(!p?.id||firing.has(p.id))return false;firing.add(p.id);try{
   const gun=WAR_GUNS[id],t=system.currentTick;if(!gun||!p.isValid||p.typeId!=='minecraft:player'||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!unlocked(p)||tier()<gun.tier||(next.get(p.id)??-1)>t||reloads.has(p.id))return false;
   const c=container(p),item=c?.getItem(p.selectedSlotIndex),s=state(p);if(item?.typeId!==id||s?.busy||s?.menu)return false;
   const capacity=gunCapacity(gun,gunMods(item)),rounds=magazine(item,capacity);if(rounds>=capacity){notice(p,'§b弾倉は満杯です');return false;}return startReload(p,id,gun,t,item);
  }catch(err){report('銃の手動リロード',err);return false;}finally{firing.delete(p.id);}
 }
 function use(p,id){try{if(reloadGesture(p)){holding.delete(p.id);return requestReload(p,id);}return fire(p,id);}catch(err){report('銃の操作',err);return false;}}
 // Every gun is a hold-to-use item, so vanilla's eating/drinking arm motion
 // (animation.humanoid.use_item_progress) would lift the gun to the face and
 // push it into the head in third person. Cancel it while a gun is held.
 function steady(p,id){
  try{p.playAnimation('animation.hakkai.gun_use_steady',{controller:'hakkai_gun_steady',stopExpression:`!query.is_item_name_any('slot.weapon.mainhand','${id}')`});}catch{}
 }
 function begin(p,item){const g=WAR_GUNS[item?.typeId];if(g&&p?.isValid)steady(p,item.typeId);if(!g?.auto||!p?.isValid)return;try{if(reloadGesture(p)){holding.delete(p.id);requestReload(p,item.typeId);return;}holding.set(p.id,{p,id:item.typeId,until:system.currentTick+400});fire(p,item.typeId);}catch(err){holding.delete(p.id);report('銃の連射開始',err);}}
 function stop(p){if(p?.id)holding.delete(p.id);}
 function clear(p){if(p?.id){if(reloads.has(p.id)||rigReset.has(p.id))rig(p,GUN_ANIM.idle);rigReset.delete(p.id);shotToggle.delete(p.id);holding.delete(p.id);reloads.delete(p.id);recoil.delete(p.id);next.delete(p.id);aiming.delete(p.id);visualUntil.delete(p.id);}}
 function tick(){
  const t=system.currentTick;
  for(const [id,r] of reloads){
   try{const current=container(r.p)?.getItem(r.slot);if(!r.p.isValid||r.p.selectedSlotIndex!==r.slot||r.p.dimension.id!==r.dimension||current?.typeId!==r.id||!unlocked(r.p)||![GameMode.Survival,GameMode.Adventure].includes(r.p.getGameMode())){reloads.delete(id);rig(r.p,GUN_ANIM.idle);continue;}}
   catch{reloads.delete(id);rig(r.p,GUN_ANIM.idle);continue;}
   if(t>=r.due){reloads.delete(id);finishReload(r);if(rigReset.get(id)?.at>t+4)rig(r.p,GUN_ANIM.idle);continue;}
   const stage=t>=r.started+r.last?2:t>=r.started+r.first?1:0;if(stage<=r.stage)continue;r.stage=stage;
   try{if(tier()<WAR_GUNS[r.id].tier){reloads.delete(id);continue;}const s=state(r.p);if(s?.busy||s?.menu||t>r.started+(stage===1?r.first:r.last)+2)continue;}catch{reloads.delete(id);continue;}
   const remaining=stage===1?r.last-r.first:WAR_GUNS[r.id].reload-r.last;motion(r.p,r.id,stage===1?'reload_feed':'reload_close',remaining);rig(r.p,stage===1?GUN_ANIM.in:GUN_ANIM.rack,remaining+4);reloadSound(r.p,stage,r.id);
  }
  for(const [id,r] of rigReset)if(t>=r.at||!r.p?.isValid){rigReset.delete(id);if(!reloads.has(id))setGunProperty(r.p,GUN_ANIM_PROPERTY,GUN_ANIM.idle);}
  for(const [id,h] of holding){try{if(!h.p.isValid||t>=h.until||container(h.p)?.getItem(h.p.selectedSlotIndex)?.typeId!==h.id||!unlocked(h.p)){holding.delete(id);continue;}fire(h.p,h.id);}catch{holding.delete(id);}}
  if(t%5===0){let list=[];try{const current=players();if(Array.isArray(current))list=current;}catch{}for(const p of list)try{const held=container(p)?.getItem(p.selectedSlotIndex),id=held?.typeId,g=WAR_GUNS[id],key=`${id}:${p.selectedSlotIndex}`;
   if(g){let mask=0;try{mask=gunModsMask(gunMods(held));}catch{}setGunProperty(p,GUN_MODS_PROPERTY,mask);}
   // Cancel the vanilla eat/drink arm lift as soon as a gun is in the hand, not
   // only when a use starts: the client stop expression ends it on a switch.
   if(g&&steadied.get(p.id)!==id){steadied.set(p.id,id);steady(p,id);}else if(!g)steadied.delete(p.id);
   if(!p.isValid||!p.isSneaking||!g||![GameMode.Survival,GameMode.Adventure,GameMode.Creative].includes(p.getGameMode())){aiming.delete(p.id);continue;}
   if(aiming.get(p.id)===key||reloads.has(p.id)||t<(next.get(p.id)??0)||t<(visualUntil.get(p.id)??0))continue;
   const s=state(p);if(s?.busy||s?.menu||!unlocked(p)||tier()<g.tier)continue;aiming.set(p.id,key);motion(p,id,'aim_enter',5,true);
  }catch{aiming.delete(p?.id);}}
 }
 function status(p,t){try{const item=container(p)?.getItem(p.selectedSlotIndex),gun=WAR_GUNS[item?.typeId];if(!gun)return '';const r=reloads.get(p.id);if(r&&r.id===item.typeId&&r.slot===p.selectedSlotIndex)return `§e${gun.name} 装填中 ${Math.max(0,Math.ceil((r.due-t)/20))}秒`;if(p.getGameMode()===GameMode.Creative)return `§b${gun.name} 弾倉 ∞`;const mods=gunMods(item),capacity=gunCapacity(gun,mods),n=magazine(item,capacity),kind=gunAmmoKind(item),tag=kind!=='plain'?`（${WAR_AMMO_KINDS[kind].name}弾）`:'';return `§b${gun.name}${mods.rank?' +'+mods.rank:''} 弾倉 ${n}/${capacity}${tag}${n?(n<capacity?' §7しゃがみ真下で補充':''):' §e使用で装填'}`;}catch{return '';} }
 function leave(id){steadied.delete(id);rigReset.delete(id);shotToggle.delete(id);holding.delete(id);reloads.delete(id);recoil.delete(id);next.delete(id);aiming.delete(id);visualUntil.delete(id);fallbackState.delete(id);}
 return {use,fire,begin,stop,tick,clear,leave,status};
}
