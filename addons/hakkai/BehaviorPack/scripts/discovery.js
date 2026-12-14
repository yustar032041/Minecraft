// 見つける楽しさ（v7.3.0）：徘徊する強敵・銘品・宝の地図の、ゲーム中の動き。
//
// - 徘徊する強敵：八つの界を歩いていると、ときどき二つ名の付いた強い魔物が近くに現れる
//   （到着地点から96ブロック以上離れ、歩いているときだけ。1人につき3〜5分に1回まで）。
//   倒すと、攻撃した仲間それぞれに銘品が1つ、35%で宝の地図。
// - 銘品：攻撃・被弾のときに効果が働く（discovery_core.js の表）。
// - 宝の地図：使うと方角と距離が出る。近づくと地図が震え、4ブロック以内で使うと掘り当てる。
//   まわり12ブロックの仲間それぞれに銘品、物資はその場に落ちる（宝の山にも銘品が混ざることがある）。
// ブロックは一切変えない（呼び出す場所を確かめるだけ）。
import {
 MEI_KEY,TREASURE_KEY,NAMED_TAG,NAMED_KEY,TREASURE_MAP,REALM_LABELS,RARITIES,LEGENDS,
 rollMei,meiName,meiLore,meiData,readMei,namedProfile,namedRoll,NAMED_COOLDOWN,lordProfile,LORD_TAG,
 treasureTarget,readTreasure,treasureHint,NEAR_RADIUS
} from './discovery_core.js';
import {rollLoot} from './realm_loot.js';
import {BOSS_TYPES} from './hostile_pressure.js';
import {isTengaiMajor} from './tengai_link.js';

const LONG=20*60*60*6;
const HIT_MEMORY=6000;

export function createDiscovery(ctx){
 const {world,system,ItemStack,EntityDamageCause,EquipmentSlot,Difficulty,GameMode,ns,notice,report,safe,places,wildlife,selected,space,refreshArmorEffect}=ctx;
 const realmsEnabled=ctx.realms!==false;
 const realmOf=d=>{const m=/^hakkai:realm_([0-7])$/.exec(d?.id??'');return m?Number(m[1]):-1;};
 const guardianRealm=id=>{const m=/^hakkai:guardian_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 const hostiles=Array.from({length:8},(_,r)=>wildlife.filter(w=>w.dim===r&&w.temper==='hostile'));
 const hits=new Map(),states=new Map();
 const stateOf=id=>{let s=states.get(id);if(!s)states.set(id,s={});return s;};
 const valid=e=>{try{return Boolean(e?.isValid);}catch{return false;}};
 const isPlayer=e=>{try{return e?.typeId==='minecraft:player';}catch{return false;}};
 const playing=p=>{try{const m=p.getGameMode();return m!==GameMode.Spectator&&m!==GameMode.Creative;}catch{return false;}};
 const named=e=>{try{return e.hasTag(NAMED_TAG);}catch{return false;}};
 const tracked=e=>named(e)||guardianRealm(e?.typeId)>=0;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const sound=(p,id,opts)=>{try{p.playSound(id,opts);}catch{}};
 const particle=(d,id,at)=>{try{d.spawnParticle(id,at);}catch{}};

 // ---- 銘品 ----------------------------------------------------------------
 function makeMei(realm,source,rand=Math.random){
  const m=rollMei(realm,source,rand);let item;
  try{item=new ItemStack(ns+m.gear,1);item.nameTag=meiName(m);item.setLore(meiLore(m));item.setDynamicProperty(MEI_KEY,meiData(m));}
  catch(err){report('銘品',err);return undefined;}
  return {item,mei:m};
 }
 function give(p,item){
  try{const left=space(p)?.addItem(item);if(left)p.dimension.spawnItem(left,p.location);return true;}catch(err){report('銘品',err);}
  try{p.dimension.spawnItem(item,p.location);return true;}catch{return false;}
 }
 function giveMei(p,realm,source,label){
  const made=makeMei(realm,source);if(!made||!give(p,made.item))return undefined;
  const m=made.mei;
  notice(p,`${label}：${meiName(m)}`);
  try{p.sendMessage(`${label}：${meiName(m)}§r §7${RARITIES[m.rarity].name}`);}catch{}
  if(m.rarity>=2)sound(p,'random.levelup',{volume:.8,pitch:m.rarity===3?.7:1.2});
  if(m.rarity===3){
   const legend=LEGENDS[m.legend];
   for(const q of world.getAllPlayers())try{q.sendMessage(`§6★ ${p.name} が伝説の銘品「${legend.name}」（${legend.read}）を手に入れた！`);}catch{}
   sound(p,'random.totem',{volume:.6});
  }
  return m;
 }
 function makeMap(realm,at){
  const t=treasureTarget(realm,at,Math.random);
  const item=new ItemStack(TREASURE_MAP,1);
  writeMap(item,t);
  return item;
 }
 function writeMap(item,t){
  item.setDynamicProperty(TREASURE_KEY,JSON.stringify(t));
  item.setLore([`§7${REALM_LABELS[t.r]}のどこかに宝が眠っている`,'§8使うと方角と距離が分かる','§8近くで使うと掘り当てる（仲間にも分け前）']);
 }
 function giveMap(p,realm,label){
  try{give(p,makeMap(realm,p.location));notice(p,label);sound(p,'random.orb',{pitch:.8});return true;}catch(err){report('宝の地図',err);return false;}
 }

 // ---- 銘品の効果 ------------------------------------------------------------
 const magic=()=>EntityDamageCause?.magic??'magic';
 function heal(p,v){
  try{const h=p.getComponent('minecraft:health');if(!h)return;const max=h.effectiveMax??h.defaultValue??20;h.setCurrentValue(Math.min(max,h.currentValue+v));}catch{}
 }
 // v1.0.0：守護者だけでなく、建造物の主（keeper_*）・超大建造物の主（titan_lord_*）・時の番人などの
 // ボス（hostile_pressure.js の BOSS_TYPES）と、天蓋戦争の将・災厄にも「狩人」の上乗せが効く
 function bossLike(t){try{return named(t)||guardianRealm(t.typeId)>=0||/^hakkai:(king_guardian_|guardian_)/.test(t.typeId??'')||BOSS_TYPES.test(t.typeId??'')||isTengaiMajor(t);}catch{return false;}}
 function weaponEffects(p,t,damage){
  let mei;try{mei=readMei(selected(p)?.getDynamicProperty(MEI_KEY));}catch{return;}
  if(!mei?.affixes.length)return;
  const s=stateOf(p.id),now=system.currentTick;
  if(now-(s.affixAt??-99)<4)return;s.affixAt=now;
  const extra=v=>{if(v>0)try{t.applyDamage(v,{cause:magic(),damagingEntity:p});}catch{}};
  for(const [id,v] of mei.affixes){
   if(!valid(t))return;
   const roll=Math.random();
   try{
    if(id==='pursuit'&&roll<.35){extra(v);particle(t.dimension,'minecraft:endrod',t.getHeadLocation());}
    else if(id==='leech'&&roll<.3)heal(p,v);
    else if(id==='crit'&&roll<.15&&damage>0){extra(Math.max(1,Math.round(damage*v/100)));particle(t.dimension,'minecraft:endrod',t.getHeadLocation());}
    else if(id==='frost'&&roll<.25)t.addEffect('slowness',v*20,{amplifier:1,showParticles:true});
    else if(id==='blaze'&&roll<.25)t.setOnFire(v,true);
    else if(id==='gale'&&now>=(s.galeAt??0)){s.galeAt=now+120;p.addEffect('speed',v*20,{amplifier:1,showParticles:false});}
    else if(id==='thunder'&&roll<.1){
     for(const e of t.dimension.getEntities({location:t.location,maxDistance:4,families:['monster']}))
      if(e.id!==p.id)try{e.applyDamage(v,{cause:magic(),damagingEntity:p});particle(e.dimension,'minecraft:endrod',e.getHeadLocation());}catch{}
     sound(p,'ambient.weather.thunder',{volume:.25,pitch:1.6});
    }
    else if(id==='hunter'&&damage>0&&bossLike(t))extra(Math.max(1,Math.round(damage*v/100)));
   }catch{}
  }
 }
 const ARMOR_SLOTS=()=>[EquipmentSlot.Head,EquipmentSlot.Chest,EquipmentSlot.Legs,EquipmentSlot.Feet];
 function armorAffixes(p){
  const out=new Map();
  try{
   const eq=p.getComponent('minecraft:equippable');
   for(const slot of ARMOR_SLOTS()){
    const mei=readMei(eq?.getEquipment(slot)?.getDynamicProperty(MEI_KEY));
    for(const [id,v] of mei?.affixes??[])out.set(id,Math.max(out.get(id)??0,v));
   }
  }catch{}
  return out;
 }
 function armorTick(){
  for(const p of world.getAllPlayers()){
   if(!valid(p))continue;
   const a=armorAffixes(p);if(!a.size)continue;
   if(a.has('swift'))refreshArmorEffect(p,'speed',100,0);
   if(a.has('guard'))refreshArmorEffect(p,'resistance',100,0);
   if(a.has('leap'))refreshArmorEffect(p,'jump_boost',100,0);
   // 暗視は残り10秒を切ると点滅するので長めに
   if(a.has('owl'))refreshArmorEffect(p,'night_vision',400,0);
  }
 }
 function armorOnHurt(p,attacker,cause){
  const a=armorAffixes(p);if(!a.size)return;
  const s=stateOf(p.id),now=system.currentTick;
  if(now-(s.armorAt??-99)<10)return;s.armorAt=now;
  try{if(a.has('mend')&&Math.random()<.25)p.addEffect('regeneration',a.get('mend')*20,{amplifier:0,showParticles:false});}catch{}
  try{
   if(a.has('thorns')&&valid(attacker)&&cause===(EntityDamageCause?.entityAttack??'entityAttack')&&dist(attacker.location,p.location)<5)
    attacker.applyDamage(a.get('thorns'),{cause:EntityDamageCause?.thorns??magic(),damagingEntity:p});
  }catch{}
 }
 function onHurt({hurtEntity:t,damageSource:src,damage}){
  const a=src?.damagingEntity;
  if(isPlayer(a)&&valid(t)&&!isPlayer(t)){
   if(tracked(t)){let m=hits.get(t.id);if(!m)hits.set(t.id,m=new Map());m.set(a.id,system.currentTick);}
   const c=src.cause;
   if(c===(EntityDamageCause?.entityAttack??'entityAttack')||c===(EntityDamageCause?.projectile??'projectile'))weaponEffects(a,t,damage);
  }
  if(isPlayer(t)&&valid(t)&&a&&!isPlayer(a))armorOnHurt(t,a,src.cause);
 }

 // ---- 徘徊する強敵 ----------------------------------------------------------
 function arrivalDistance(r,at){
  let best=Infinity;
  for(const s of places.slice(0,9))if(s.dim===r)best=Math.min(best,Math.hypot(at.x-s.x,at.z-s.z));
  return best;
 }
 function decorate(e,prof){
  e.nameTag=prof.name;e.addTag(NAMED_TAG);
  e.setDynamicProperty(NAMED_KEY,JSON.stringify({r:prof.realm,e:prof.epithet,k:prof.abilities??[],...(prof.lord?{l:1}:{})}));
  if(prof.lord)try{e.addTag(LORD_TAG);}catch{}
  try{e.addEffect('health_boost',LONG,{amplifier:prof.boost,showParticles:false});}catch{}
  try{e.addEffect('resistance',LONG,{amplifier:prof.resistance,showParticles:false});}catch{}
  if(prof.strength>0)try{e.addEffect('strength',LONG,{amplifier:prof.strength-1,showParticles:false});}catch{}
  system.runTimeout(()=>{try{if(e.isValid)e.getComponent('minecraft:health')?.resetToMaxValue();}catch{}},2);
 }
 function compass(from,to){
  const a=Math.atan2(to.z-from.z,to.x-from.x),dirs=['東','南東','南','南西','西','北西','北','北東'];
  return dirs[((Math.round(a/(Math.PI/4))%8)+8)%8];
 }
 function spawnNamed(p,r,{radius=20}={}){
  const list=hostiles[r];if(!list?.length)return undefined;
  const species=list[Math.floor(Math.random()*list.length)],d=p.dimension;
  for(let i=0;i<12;i++){
   const angle=Math.random()*Math.PI*2,rr=radius+Math.random()*10;
   const x=Math.floor(p.location.x+Math.cos(angle)*rr),z=Math.floor(p.location.z+Math.sin(angle)*rr);
   for(const dy of [0,1,-1,2,-2,3,-3,4,-4,6,-6]){
    const at={x:x+.5,y:Math.floor(p.location.y)+dy,z:z+.5};
    try{
     if(!d.isChunkLoaded(at)||!safe(d,at)||!d.getBlock({x,y:at.y+2,z})?.isAir)continue;
     const e=d.spawnEntity(ns+species.id,at,{spawnEvent:'hakkai:wild',initialPersistence:false});
     const prof=namedProfile(r,species,Math.random);
     decorate(e,prof);
     for(const q of d.getPlayers({location:at,maxDistance:64})){
      notice(q,`§6強い気配… ${prof.name}§6 が近くにいる（${compass(q.location,at)}）`);
      sound(q,'raid.horn',{volume:.35,pitch:1.5});
     }
     return e;
    }catch{}
   }
  }
  return undefined;
 }
 // v8.0.0 地下遺跡の覇者：覇者の間の真ん中（at）に呼ぶ。
 function spawnLord(d,r,at,ruinName){
  const list=hostiles[r];if(!list?.length)return undefined;
  // 大柄な魔物（brute・golem などのモデル）を優先する
  const big=list.filter(w=>/brute|golem|giant|beast|bear|knight/.test(w.model??'')),pool=big.length?big:list;
  const species=pool[Math.floor(Math.random()*pool.length)];
  let e;
  try{e=d.spawnEntity(ns+species.id,at,{spawnEvent:'hakkai:wild',initialPersistence:true});}catch(err){report('遺跡の覇者',err);return undefined;}
  const prof=lordProfile(r,species,ruinName);
  try{decorate(e,prof);}catch(err){report('遺跡の覇者',err);}
  for(const q of d.getPlayers({location:at,maxDistance:48})){
   notice(q,`§c${prof.name}§c が目を覚ました！`);
   try{q.sendMessage(`§c${prof.name}§c が目を覚ました！ 倒せば伝説の銘品が出やすい`);}catch{}
   sound(q,'mob.wither.spawn',{volume:.45,pitch:1.3});
  }
  for(let k=0;k<20;k++)particle(d,'minecraft:large_explosion',{x:at.x+(Math.random()-.5)*3,y:at.y+Math.random()*2,z:at.z+(Math.random()-.5)*3});
  return e;
 }
 // v8.0.0 強敵の特技（auraTick から 1 秒ごと）
 const healthRatio=e=>{try{const h=e.getComponent('minecraft:health');return h.currentValue/Math.max(1,h.effectiveMax??h.defaultValue??1);}catch{return 1;}};
 function abilityTick(d,e,count){
  let data;try{data=JSON.parse(e.getDynamicProperty(NAMED_KEY)??'{}');}catch{return;}
  const k=Array.isArray(data?.k)?data.k:[];if(!k.length)return;
  const r=Number.isInteger(data.r)?data.r:0,lord=data.l===1,ratio=healthRatio(e),l=e.location;
  const once=(tag,fn)=>{try{if(e.hasTag(tag))return;e.addTag(tag);fn();}catch{}};
  if(k.includes('enrage')&&ratio<.5)once('hakkai_enraged',()=>{
   e.addEffect('strength',LONG,{amplifier:1+Math.floor(r/3),showParticles:true});e.addEffect('speed',LONG,{amplifier:lord?1:0,showParticles:true});
   for(const q of d.getPlayers({location:l,maxDistance:32}))notice(q,`§c${e.nameTag??'強敵'}§c が怒り狂った！`);
   for(let i=0;i<10;i++)particle(d,'minecraft:lava_particle',{x:l.x+(Math.random()-.5)*1.6,y:l.y+1+Math.random(),z:l.z+(Math.random()-.5)*1.6});
  });
  if(k.includes('summon')&&ratio<.6)once('hakkai_summoned',()=>{
   const list=hostiles[r];if(!list?.length)return;
   for(let i=0;i<(lord?3:2);i++){
    const a=Math.random()*Math.PI*2,at={x:l.x+Math.cos(a)*2.5,y:l.y+.2,z:l.z+Math.sin(a)*2.5};
    try{if(safe(d,at))d.spawnEntity(ns+list[Math.floor(Math.random()*list.length)].id,at,{spawnEvent:'hakkai:wild',initialPersistence:false});}catch{}
    particle(d,'minecraft:large_explosion',at);
   }
   for(const q of d.getPlayers({location:l,maxDistance:32}))notice(q,`§c${e.nameTag??'強敵'}§c が手下を呼んだ！`);
  });
  if(k.includes('mend')&&ratio<.3)once('hakkai_mended',()=>{e.addEffect('regeneration',lord?200:140,{amplifier:lord?2:1,showParticles:true});});
  // 地揺れ：近くにいるときだけ、約5秒（覇者は3秒）ごと
  const period=lord?3:5,phase=Math.abs([...String(e.id)].reduce((a,c)=>a*31+c.charCodeAt(0)|0,0))%period;
  if(k.includes('quake')&&count%period===phase){
   const near=d.getPlayers({location:l,maxDistance:lord?7:5.5}).filter(q=>playing(q));
   if(!near.length)return;
   for(let i=0;i<16;i++){const a=i/16*Math.PI*2;particle(d,'minecraft:large_explosion',{x:l.x+Math.cos(a)*3,y:l.y+.2,z:l.z+Math.sin(a)*3});}
   sound(near[0],'random.explode',{volume:.5,pitch:.7});
   for(const q of near){
    try{q.applyDamage((lord?5:3)+Math.floor(r*.6),{cause:EntityDamageCause?.entityAttack??'entityAttack',damagingEntity:e});}catch{}
    const dx=q.location.x-l.x,dz=q.location.z-l.z,n=Math.hypot(dx,dz)||1;
    try{q.applyKnockback({x:dx/n*1.1,z:dz/n*1.1},.45);}catch{try{q.applyKnockback(dx/n,dz/n,1.1,.45);}catch{}}
   }
  }
 }
 function namedTick(){
  if(!realmsEnabled)return;
  let spawning=true,peaceful=false;
  try{spawning=world.gameRules.doMobSpawning!==false;peaceful=world.getDifficulty()===Difficulty.Peaceful;}catch{}
  if(!spawning)return;
  const now=system.currentTick;
  for(const p of world.getAllPlayers()){
   if(!valid(p))continue;
   const s=stateOf(p.id),r=realmOf(p.dimension),loc=p.location,last=s.last;
   s.last={x:loc.x,z:loc.z,d:p.dimension.id};
   if(r<0||!playing(p))continue;
   s.namedAt??=now+1200;
   const moved=last&&last.d===p.dimension.id?Math.hypot(loc.x-last.x,loc.z-last.z):0;
   let nearbyNamed=false;try{nearbyNamed=p.dimension.getEntities({tags:[NAMED_TAG],location:loc,maxDistance:128,closest:1}).length>0;}catch{}
   if(!namedRoll({moved,fromArrival:arrivalDistance(r,loc),cooldownLeft:s.namedAt-now,nearbyNamed,peaceful},Math.random()))continue;
   s.namedAt=spawnNamed(p,r)?now+NAMED_COOLDOWN[0]+Math.floor(Math.random()*(NAMED_COOLDOWN[1]-NAMED_COOLDOWN[0])):now+600;
  }
 }
 // 強敵の目印（光の粒）と、誰もいなくなった強敵の片付け
 let auraCount=0;
 function auraTick(){
  auraCount++;
  const dims=new Map();
  for(const p of world.getAllPlayers())try{if(realmOf(p.dimension)>=0)dims.set(p.dimension.id,p.dimension);}catch{}
  for(const d of dims.values()){
   let list=[];try{list=d.getEntities({tags:[NAMED_TAG]});}catch{}
   for(const e of list){
    try{
     const l=e.location,near=d.getPlayers({location:l,maxDistance:96,closest:1}).length>0;
     if(!near){if(auraCount%10===0&&!e.hasTag(LORD_TAG))e.remove();continue;}
     for(let k=0;k<3;k++)particle(d,'minecraft:endrod',{x:l.x+(Math.random()-.5),y:l.y+2.2+k*.6,z:l.z+(Math.random()-.5)});
     abilityTick(d,e,auraCount);
    }catch{}
   }
  }
 }

 // ---- 倒したとき ------------------------------------------------------------
 function onDie({deadEntity:e,damageSource}){
  let id,isNamed=false,realm=-1,label='',dimId,loc;
  try{id=e.id;isNamed=e.hasTag(NAMED_TAG);dimId=e.dimension.id;loc={...e.location};label=e.nameTag??'';}catch{return;}
  const g=guardianRealm(e.typeId),m=hits.get(id);hits.delete(id);
  if(!isNamed&&g<0)return;
  let lord=false;
  if(isNamed){try{const d=JSON.parse(e.getDynamicProperty(NAMED_KEY));if(Number.isInteger(d?.r))realm=d.r;lord=d?.l===1;}catch{}}
  else realm=g;
  if(realm<0)realm=Math.max(0,realmOf(e.dimension));
  const now=system.currentTick,killer=damageSource?.damagingEntity;
  const winners=world.getAllPlayers().filter(p=>{
   try{return p.isValid&&p.dimension.id===dimId&&dist(p.location,loc)<=64&&((m?.get(p.id)??-Infinity)>=now-HIT_MEMORY||(isPlayer(killer)&&killer.id===p.id));}catch{return false;}
  });
  for(const p of winners){
   if(lord){
    giveMei(p,realm,'lord',`§6${label}§6を討ち取った！ 銘品`);
    giveMap(p,realm,'§e覇者の宝の地図');
   }else if(isNamed){
    giveMei(p,realm,'elite',`§6${label}§6を倒した！ 銘品`);
    if(Math.random()<.35)giveMap(p,realm,'§e強敵が宝の地図を持っていた');
   }else giveMei(p,realm,'guardian','§6守護獣の銘品');
  }
 }

 // ---- 宝の地図 --------------------------------------------------------------
 function sameMap(a,b){try{return a?.typeId===TREASURE_MAP&&b?.typeId===TREASURE_MAP&&a.getDynamicProperty(TREASURE_KEY)===b.getDynamicProperty(TREASURE_KEY);}catch{return false;}}
 function useMap(p){
  const item=selected(p);if(item?.typeId!==TREASURE_MAP)return false;
  const r=realmOf(p.dimension);
  let t=readTreasure(item.getDynamicProperty(TREASURE_KEY));
  if(!t){
   if(r<0){notice(p,'§e宝の地図は、八つの界の中で使ってね');return true;}
   t=treasureTarget(r,p.location,Math.random);
   try{writeMap(item,t);space(p)?.setItem(p.selectedSlotIndex,item);}catch(err){report('宝の地図',err);}
  }
  if(r!==t.r){notice(p,`§eこの地図は「${REALM_LABELS[t.r]}」のものだ`);return true;}
  const h=treasureHint(t,p.location);
  if(!h.dig){notice(p,h.text);try{p.sendMessage(h.text);}catch{}return true;}
  dig(p,t,item);
  return true;
 }
 function dig(p,t,item){
  const c=space(p),slot=p.selectedSlotIndex;
  if(!c||!sameMap(c.getItem(slot),item))return;
  try{c.setItem(slot,undefined);}catch(err){report('宝の地図',err);return;}
  const d=p.dimension,at={x:p.location.x,y:p.location.y,z:p.location.z};
  for(let k=0;k<14;k++)particle(d,'minecraft:endrod',{x:at.x+(Math.random()-.5)*2,y:at.y+.3+Math.random()*2,z:at.z+(Math.random()-.5)*2});
  for(const q of d.getPlayers({location:at,maxDistance:24})){sound(q,'random.levelup',{volume:.7,pitch:.9});try{q.sendMessage(`§6${p.name} が宝を掘り当てた！`);}catch{}}
  try{for(const [id,n] of rollLoot(t.r,'landmark',()=>Math.random(),2))d.spawnItem(new ItemStack(id,n),at);}catch(err){report('宝の中身',err);}
  // 宝の山にも銘品が混ざることがある（40%）。加えて、まわり12ブロックの仲間は必ず1つもらう。
  try{
   if(Math.random()<.4){
    const made=makeMei(t.r,'treasure');
    if(made){
     d.spawnItem(made.item,at);
     for(const q of d.getPlayers({location:at,maxDistance:24}))try{q.sendMessage(`§6宝の中から銘品が！ ${meiName(made.mei)}`);}catch{}
    }
   }
  }catch(err){report('宝の中の銘品',err);}
  for(const q of d.getPlayers({location:at,maxDistance:12}))if(playing(q)||q.id===p.id)giveMei(q,t.r,'treasure','§6宝の中の銘品');
 }
 function mapTick(){
  for(const p of world.getAllPlayers()){
   try{
    const item=selected(p);if(item?.typeId!==TREASURE_MAP)continue;
    const t=readTreasure(item.getDynamicProperty(TREASURE_KEY)),r=realmOf(p.dimension);
    if(!t||r!==t.r)continue;
    const h=treasureHint(t,p.location);
    if(h.dig){p.onScreenDisplay.setActionBar('§6ここだ！ 地図を使って掘り当てよう');}
    else if(h.near){p.onScreenDisplay.setActionBar(h.text);}
    if(h.distance<=NEAR_RADIUS/3)for(let k=0;k<4;k++)particle(p.dimension,'minecraft:endrod',{x:t.x+.5,y:p.location.y+.2+k*.5,z:t.z+.5});
   }catch{}
  }
 }

 // ---- 大遺構からの分け前（realm_relics.js の勝利から呼ぶ） ----------------------
 function relicBonus(p,r,role){
  if(role==='final'){giveMei(p,r,'relic','§6番人の宝の銘品');giveMap(p,r,'§e番人の宝に宝の地図が入っていた');}
  else if(Math.random()<.25)giveMap(p,r,'§e封印の跡に宝の地図が落ちていた');
 }

 // ---- 試し用（チートが有効なワールドで /scriptevent hakkai:discovery named|mei|map） --
 function debug(p,arg){
  const r=Math.max(0,realmOf(p.dimension));
  if(arg==='named'){if(realmOf(p.dimension)<0)return notice(p,'§e八つの界の中で使ってね');return void(spawnNamed(p,r,{radius:8})||notice(p,'§e呼び出せる場所が見つからなかった'));}
  if(arg==='map')return void giveMap(p,r,'§e試し：宝の地図');
  if(arg==='lord'){if(realmOf(p.dimension)<0)return notice(p,'§e八つの界の中で使ってね');const l=p.location;return void spawnLord(p.dimension,r,{x:l.x+3,y:l.y,z:l.z},'試しの遺跡');}
  if(arg==='legend'){const m=makeMei(r,'relic',()=>.999);if(m)give(p,m.item);return;}
  giveMei(p,r,'treasure','§e試し：銘品');
 }

 function setup(subscribe){
  subscribe('world','after','entityHurt',e=>{try{onHurt(e);}catch(err){report('銘品の効果',err);}});
  subscribe('world','after','entityDie',e=>{try{onDie(e);}catch(err){report('強敵の報酬',err);}});
  subscribe('system','after','scriptEventReceive',e=>{
   if(e.id!=='hakkai:discovery')return;
   const p=e.sourceEntity;if(!isPlayer(p)||!valid(p))return;
   try{debug(p,String(e.message??'').trim());}catch(err){report('見つける楽しさの試し',err);}
  });
  system.runInterval(()=>{try{armorTick();}catch(err){report('銘品の防具',err);}},40);
  system.runInterval(()=>{try{mapTick();}catch(err){report('宝の地図',err);}},20);
  if(realmsEnabled){
   system.runInterval(()=>{try{namedTick();}catch(err){report('徘徊する強敵',err);}},100);
   system.runInterval(()=>{try{auraTick();}catch(err){report('強敵の目印',err);}},20);
  }
  // 古い当たりの記録を捨てる
  system.runInterval(()=>{const now=system.currentTick;for(const [id,m] of hits){for(const [pid,t] of m)if(t<now-HIT_MEMORY)m.delete(pid);if(!m.size)hits.delete(id);}},1200);
 }
 return {setup,useMap,relicBonus,giveMei,giveMap,makeMei,spawnNamed,spawnLord,
  _test:{onHurt,onDie,namedTick,armorTick,mapTick,weaponEffects,states,hits,abilityTick}};
}
