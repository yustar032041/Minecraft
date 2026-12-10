// v10.0.0 超大建造物の主（hakkai:titan_lord_0..23）と配下（hakkai:titan_guard_0..23）。
//  - 超大建造物（realm_titans.js）に近づくと、まず配下が持ち場（6〜8か所）に現れ、
//    主の場所まで来ると主が現れる。倒すと建造物ごとに待ち時間（TITAN_RESPAWN_MS）が始まる。
//  - 主は3つの特技（予兆のあと一撃）を持ち、体力 1/2 で怒り、1/4 で「最後の力」：配下を呼び、
//    特技がさらに速くなる。
//  - 倒した人と近くの仲間に銘品（titan）、宝の地図、金のりんご。時々エンチャントされた金のりんご。
//  - 超大建造物は初めて近づいたときに一度だけ知らせ、探検の数にも数える。
// 見た目と行動の定義は tools/build_titan_art.py が作る。
import {TITAN_TYPES} from './realm_titans.js';
import {biomeDenizens} from './biome_spawns.js';

export const TITAN_LORD=/^hakkai:titan_lord_(?:[0-9]|1[0-9]|2[0-3])$/;
export const TITAN_GUARD=/^hakkai:titan_guard_(?:[0-9]|1[0-9]|2[0-3])$/;
export const TITAN_RESPAWN_MS=25*60*1000;
export const TITAN_WAKE=36, TITAN_GARRISON=90, TITAN_LEASH=64;
export const TITAN_KEY='hakkai:titans_v1';
export const TITAN_SKILLS=Object.freeze(['slam','charge','summon','vortex','beam','barrage','quake','meteor','nova','blink','guard']);
export const titanIndex=typeId=>{const m=/^hakkai:titan_(?:lord|guard)_(\d+)$/.exec(typeId??'');const i=m?Number(m[1]):-1;return i>=0&&i<TITAN_TYPES.length?i:-1;};
export const titanSiteKey=c=>`hakkai:titan_${c.r}_${c.gx}_${c.gz}`;
// 界ごとの強さ（主）：体力の上乗せと力。配下は軽め
export function titanProfile(index,r){
 const t=TITAN_TYPES[index]??TITAN_TYPES[0],rr=Math.max(0,Math.min(7,r|0));
 return {index,type:`hakkai:titan_lord_${index}`,guard:`hakkai:titan_guard_${index}`,name:t.lord,guardName:t.guard,skills:t.skills,
  boost:Math.round(10+rr*30),strength:1+Math.floor(rr/2),resistance:rr>=3?1:0,guardBoost:Math.round(rr*3),guardStrength:Math.floor(rr/3)};
}
const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
const LONG=20000000;
const WARN={beam:'§d光線の構え',nova:'§b魔力が集まっていく',slam:'§c大きく振りかぶった',guard:'§7守りを固めた',charge:'§c突進の構え',blink:'§5影に溶けた',
 summon:'§e配下を呼んでいる',vortex:'§5渦が引き寄せる…離れろ！',barrage:'§6連弾の構え',quake:'§c大地が揺れはじめた',meteor:'§c空から何かが落ちてくる…足元を見ろ！'};

// ctx: world, system, titanNear(r,x,z,margin), titanBoss(c), titanGuards(c), giveMei, giveMap, notice, report,
// peaceful(), now(), materials(r), ItemStack, remember(p,key,value)→n, countFind(p,r)
export function createTitanBosses({world,system,titanNear=()=>undefined,titanBoss=()=>undefined,titanGuards=()=>[],
 giveMei=()=>undefined,giveMap=()=>false,notice=()=>{},report=()=>{},peaceful=()=>false,now=()=>Date.now(),materials=()=>[],ItemStack,
 remember=()=>0,countFind=()=>0}){
 const live=new Map();// 主の entity id → 状態
 const garrisons=new Map();// 建造物の key → 配下を出した時刻
 const tell=(d,at,msg,dist=48)=>{try{for(const q of d.getPlayers({location:at,maxDistance:dist}))notice(q,msg);}catch{}};
 const particle=(d,id,at)=>{try{d.spawnParticle(id,at);}catch{}};
 const sound=(d,id,at,o)=>{try{for(const q of d.getPlayers({location:at,maxDistance:40}))q.playSound(id,{location:at,...o});}catch{}};
 const anim=(e,id)=>{try{e.playAnimation(id,{blendOutTime:.15,stopExpression:'query.any_animation_finished'});}catch{}};
 const nextTime=key=>{try{const v=world.getDynamicProperty(key);return typeof v==='number'?v:0;}catch{return 0;}};
 const setNext=(key,t)=>{try{world.setDynamicProperty(key,t);}catch{}};
 const standable=(d,at)=>{try{const below=d.getBlock({x:at.x,y:at.y-1,z:at.z}),here=d.getBlock(at),up=d.getBlock({x:at.x,y:at.y+1,z:at.z});
  return Boolean(below&&!below.isAir&&!(here&&!here.isAir&&here.isSolid)&&!(up&&!up.isAir&&up.isSolid));}catch{return false;}};
 function buff(e,boost,strength,resistance){
  try{
   if(boost>0)e.addEffect('health_boost',LONG,{amplifier:boost-1,showParticles:false});
   if(strength>0)e.addEffect('strength',LONG,{amplifier:strength-1,showParticles:false});
   if(resistance>0)e.addEffect('resistance',LONG,{amplifier:resistance-1,showParticles:false});
   e.addEffect('fire_resistance',LONG,{amplifier:0,showParticles:false});
  }catch(err){report('超大建造物の主',err);}
  try{system.runTimeout(()=>{try{if(e.isValid)e.getComponent('minecraft:health')?.resetToMaxValue();}catch{}},2);}catch{}
 }
 function aliveFor(d,key,at){
  for(const s of live.values())if(s.key===key&&s.e.isValid)return true;
  try{for(const e of d.getEntities({location:at,maxDistance:96,families:['hakkai_titan']}))if(e.getDynamicProperty('hakkai:titan_site')===key){adopt(e);return true;}}catch{}
  return false;
 }
 function adopt(e){
  if(live.has(e.id))return live.get(e.id);
  let data;try{data=JSON.parse(e.getDynamicProperty('hakkai:titan_data')??'{}');}catch{return undefined;}
  const i=titanIndex(e.typeId);if(i<0||!data?.home||!TITAN_LORD.test(e.typeId))return undefined;
  const s={e,r:data.r|0,key:data.key,home:data.home,prof:titanProfile(i,data.r|0),name:data.name??TITAN_TYPES[i].lord,next:0,pending:undefined,angry:Boolean(data.angry),last:Boolean(data.last),site:data.site};
  live.set(e.id,s);return s;
 }
 function spawnGuard(d,r,index,at,key){
  const prof=titanProfile(index,r);let e;
  try{e=d.spawnEntity(prof.guard,{x:at.x+.5,y:at.y+.05,z:at.z+.5},{initialPersistence:false});}catch(err){report('超大建造物の配下',err);return undefined;}
  try{e.setDynamicProperty('hakkai:titan_site',key);buff(e,prof.guardBoost,prof.guardStrength,0);}catch{}
  return e;
 }
 // 持ち場の配下：建造物ごとに、主の待ち時間と同じ間隔で一度だけ出す（倒されても待ち時間まで戻らない）
 function garrison(d,r,c){
  const key=titanSiteKey(c),t=now();
  if((garrisons.get(key)??0)>t)return 0;
  const stamp=`${key}_g`;if(nextTime(stamp)>t){garrisons.set(key,nextTime(stamp));return 0;}
  let n=0;
  try{n=d.getEntities({location:{x:c.x,y:c.G,z:c.z},maxDistance:c.reach+24,families:['hakkai_titan_guard']}).length;}catch{}
  let made=0;
  for(const at of titanGuards(c)??[]){if(n+made>=8)break;if(standable(d,at)&&spawnGuard(d,r,c.index,at,key))made++;}
  garrisons.set(key,t+TITAN_RESPAWN_MS);setNext(stamp,t+TITAN_RESPAWN_MS);
  if(made)tell(d,{x:c.x,y:c.G,z:c.z},`§6【${c.name}】§7「${TITAN_TYPES[c.index].guard}」が持ち場についている`,c.reach+40);
  return made;
 }
 function spawnLord(d,r,c){
  const at=titanBoss(c);if(!at)return undefined;
  const prof=titanProfile(c.index,r),key=titanSiteKey(c);
  const loc={x:at.x+.5,y:at.y+.05,z:at.z+.5};
  if(!standable(d,at))return undefined;
  let e;try{e=d.spawnEntity(prof.type,loc,{initialPersistence:true});}catch(err){report('超大建造物の主',err);return undefined;}
  const name=`§6【${c.name}】§4§l${prof.name}`;
  try{
   e.nameTag=name;e.setDynamicProperty('hakkai:titan_site',key);
   e.setDynamicProperty('hakkai:titan_data',JSON.stringify({r,key,home:loc,name,site:{x:c.x,z:c.z,G:c.G,reach:c.reach,index:c.index}}));
  }catch(err){report('超大建造物の主',err);}
  buff(e,prof.boost,prof.strength,prof.resistance);
  const s={e,r,key,home:loc,prof,name,next:(system.currentTick??0)+60,pending:undefined,angry:false,last:false,site:{x:c.x,z:c.z,G:c.G,reach:c.reach,index:c.index}};
  live.set(e.id,s);setNext(key,now()+TITAN_RESPAWN_MS);
  tell(d,loc,`§4§l${name}§r§c が目を覚ました！ 超大建造物の主だ`,64);
  sound(d,'mob.enderdragon.growl',loc,{volume:.8,pitch:.8});
  for(let k=0;k<24;k++)particle(d,'minecraft:large_explosion',{x:loc.x+(Math.random()-.5)*5,y:loc.y+Math.random()*4,z:loc.z+(Math.random()-.5)*5});
  return e;
 }
 // ---- 特技 ------------------------------------------------------------------
 const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function targets(d,at,rad){try{return d.getPlayers({location:at,maxDistance:rad}).filter(p=>{try{const m=String(p.getGameMode?.()??'').toLowerCase();return m!=='creative'&&m!=='spectator';}catch{return true;}});}catch{return [];}}
 function hurt(s,p,amount){try{p.applyDamage(amount*(1+s.r*.2),{cause:'entityAttack',damagingEntity:s.e});}catch{}}
 function ring(d,at,rad,id,n=28){for(let k=0;k<n;k++){const a=k/n*Math.PI*2;particle(d,id,{x:at.x+Math.cos(a)*rad,y:at.y+.2,z:at.z+Math.sin(a)*rad});}}
 function line(d,a,b,id){const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)*1.5);for(let k=0;k<=n;k++){const t=k/Math.max(1,n);particle(d,id,{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});}}
 const CAST=new Set(['beam','nova','summon','vortex','meteor','barrage']);
 function begin(s,skill,target){
  const e=s.e,d=e.dimension,l=e.location,t=target.location;
  const delay=skill==='guard'||skill==='blink'?4:skill==='meteor'||skill==='quake'?30:20;
  s.pending={skill,at:(system.currentTick??0)+(s.last?Math.round(delay*.7):delay),from:{x:l.x,y:l.y+2.4,z:l.z},to:{x:t.x,y:t.y+1,z:t.z},target,
   marks:skill==='meteor'?targets(d,l,22).slice(0,4).map(p=>({x:p.location.x,y:p.location.y,z:p.location.z})):undefined};
  anim(e,CAST.has(skill)?`animation.hakkai.titan_lord_${s.prof.index}_cast_windup`:`animation.hakkai.titan_lord_${s.prof.index}_windup`);
  if(skill==='nova')ring(d,l,7,'minecraft:endrod');
  if(skill==='slam')ring(d,l,6,'minecraft:lava_particle');
  if(skill==='quake'){ring(d,l,4,'minecraft:lava_particle');ring(d,l,8,'minecraft:lava_particle');}
  if(skill==='vortex')ring(d,l,10,'minecraft:portal_reverse_particle',36);
  if(skill==='beam')line(d,s.pending.from,s.pending.to,'minecraft:endrod');
  if(skill==='charge')line(d,{x:l.x,y:l.y+.3,z:l.z},{x:t.x,y:t.y+.3,z:t.z},'minecraft:lava_particle');
  if(skill==='meteor')for(const m of s.pending.marks)ring(d,m,3,'minecraft:lava_particle',16);
  if(skill==='barrage')line(d,s.pending.from,s.pending.to,'minecraft:basic_flame_particle');
  tell(d,l,`${s.name}§r：${WARN[skill]}`,32);
 }
 function release(s){
  const {skill,from,to,target,marks}=s.pending;s.pending=undefined;
  const e=s.e,d=e.dimension,l=e.location;
  anim(e,CAST.has(skill)?`animation.hakkai.titan_lord_${s.prof.index}_cast_strike`:`animation.hakkai.titan_lord_${s.prof.index}_strike`);
  switch(skill){
   case 'nova':
    for(const p of targets(d,l,7))if(flat(p.location,l)<=7){hurt(s,p,7);try{p.applyKnockback({x:(p.location.x-l.x)*.4,z:(p.location.z-l.z)*.4},.4);}catch{}}
    ring(d,l,3.5,'minecraft:large_explosion');sound(d,'mob.evocation_illager.cast_spell',l,{volume:.9});break;
   case 'slam':
    for(const p of targets(d,l,6))if(flat(p.location,l)<=6&&Math.abs(p.location.y-l.y)<3){hurt(s,p,9);try{p.applyKnockback({x:(p.location.x-l.x)*.25,z:(p.location.z-l.z)*.25},.8);}catch{}}
    ring(d,l,3,'minecraft:large_explosion');ring(d,l,5.5,'minecraft:large_explosion');sound(d,'random.explode',l,{volume:.8,pitch:.6});break;
   case 'quake':{
    // 外へ広がる3つの波：跳べば（足が地面から離れていれば）よけられる
    for(let w=0;w<3;w++)system.runTimeout(()=>{try{if(!e.isValid)return;const rad=3+w*3.5;ring(d,l,rad,'minecraft:large_explosion',20);
     for(const p of targets(d,l,rad+1.5)){const dist=flat(p.location,l);if(Math.abs(dist-rad)<=1.8&&Math.abs(p.location.y-l.y)<2&&p.isOnGround!==false)hurt(s,p,6);}
     sound(d,'random.explode',l,{volume:.5,pitch:.5+w*.15});}catch{}},w*6);
    break;
   }
   case 'beam':{
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,len=Math.max(.01,Math.hypot(dx,dy,dz)),far={x:from.x+dx/len*26,y:from.y+dy/len*26,z:from.z+dz/len*26};
    line(d,from,far,'minecraft:endrod');
    for(const p of targets(d,from,27)){const q={x:p.location.x-from.x,y:p.location.y+1-from.y,z:p.location.z-from.z},t=(q.x*dx+q.y*dy+q.z*dz)/len;if(t<0||t>26)continue;
     const px=q.x-dx/len*t,py=q.y-dy/len*t,pz=q.z-dz/len*t;if(Math.hypot(px,py,pz)<=1.6)hurt(s,p,10);}
    sound(d,'mob.guardian.attack_loop',from,{volume:.7,pitch:1.4});break;
   }
   case 'barrage':{
    // 狙った場所へ5連弾（少しずつずれる）。動き続ければ当たらない
    for(let k=0;k<5;k++)system.runTimeout(()=>{try{if(!e.isValid)return;const at={x:to.x+(Math.random()-.5)*3,y:to.y,z:to.z+(Math.random()-.5)*3};
     line(d,from,at,'minecraft:basic_flame_particle');particle(d,'minecraft:large_explosion',at);
     for(const p of targets(d,at,2.2))hurt(s,p,4);sound(d,'mob.blaze.shoot',from,{volume:.5});}catch{}},k*4);
    break;
   }
   case 'meteor':
    for(const m of marks??[]){particle(d,'minecraft:huge_explosion_emitter',m);for(const p of targets(d,m,3.2))hurt(s,p,11);}
    sound(d,'random.explode',l,{volume:.9,pitch:.5});break;
   case 'vortex':
    // 引き寄せてから、近くにいる者を打つ
    for(const p of targets(d,l,12)){const dx=l.x-p.location.x,dz=l.z-p.location.z,len=Math.max(.01,Math.hypot(dx,dz));try{p.applyKnockback({x:dx/len*1.2,z:dz/len*1.2},.2);}catch{}}
    system.runTimeout(()=>{try{if(!e.isValid)return;const m=e.location;ring(d,m,3,'minecraft:large_explosion');for(const p of targets(d,m,4))hurt(s,p,7);}catch{}},10);
    sound(d,'mob.warden.sonic_charge',l,{volume:.8});break;
   case 'charge':{
    const dx=to.x-l.x,dz=to.z-l.z,len=Math.max(.01,Math.hypot(dx,dz));
    try{e.applyImpulse({x:dx/len*1.9,y:.3,z:dz/len*1.9});}catch{}
    system.runTimeout(()=>{try{if(!e.isValid)return;const m=e.location;for(const p of targets(d,m,3)){hurt(s,p,8);try{p.applyKnockback({x:dx/len,z:dz/len},.6);}catch{}}}catch{}},6);
    sound(d,'mob.ravager.roar',l,{volume:.8});break;
   }
   case 'guard':
    try{e.addEffect('resistance',90,{amplifier:3,showParticles:true});}catch{}
    for(let k=0;k<12;k++)particle(d,'minecraft:villager_angry',{x:l.x+(Math.random()-.5)*2,y:l.y+1+Math.random()*3,z:l.z+(Math.random()-.5)*2});
    sound(d,'random.anvil_land',l,{volume:.6,pitch:.5});break;
   case 'blink':{
    try{if(!target?.isValid)break;const t=target.location,v=target.getViewDirection?.()??{x:0,z:1},len=Math.max(.01,Math.hypot(v.x,v.z));
     const at={x:t.x-v.x/len*2.6,y:t.y,z:t.z-v.z/len*2.6};
     const b=d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y),z:Math.floor(at.z)});
     if(b&&!b.isSolid){particle(d,'minecraft:large_explosion',l);e.teleport(at,{facingLocation:t});particle(d,'minecraft:large_explosion',at);}
    }catch{}
    sound(d,'mob.endermen.portal',l,{volume:.8});break;
   }
   case 'summon':{
    for(let k=0;k<(s.last?3:2);k++){const a=Math.random()*Math.PI*2,at={x:Math.floor(l.x+Math.cos(a)*3),y:Math.floor(l.y)+0,z:Math.floor(l.z+Math.sin(a)*3)};
     if(standable(d,at)||standable(d,{...at,y:at.y+1}))spawnGuard(d,s.r,s.prof.index,standable(d,at)?at:{...at,y:at.y+1},s.key);
     particle(d,'minecraft:large_explosion',at);}
    sound(d,'mob.evocation_illager.prepare_summon',l,{volume:.8});break;
   }
  }
 }
 function lordTick(s,tick){
  const e=s.e;if(!e.isValid){live.delete(e.id);return;}
  const d=e.dimension,l=e.location;
  if(flat(l,s.home)>TITAN_LEASH&&!targets(d,l,20).length){try{e.teleport(s.home);}catch{}return;}
  if(s.pending){if(tick>=s.pending.at)release(s);return;}
  let ratio=1;try{const h=e.getComponent('minecraft:health');ratio=h.currentValue/Math.max(1,h.effectiveMax??h.defaultValue??1);}catch{}
  const save=()=>{try{const data=JSON.parse(e.getDynamicProperty('hakkai:titan_data')??'{}');data.angry=s.angry?1:0;data.last=s.last?1:0;e.setDynamicProperty('hakkai:titan_data',JSON.stringify(data));}catch{}};
  if(!s.angry&&ratio<.5){
   s.angry=true;save();
   try{e.addEffect('strength',LONG,{amplifier:s.prof.strength,showParticles:true});e.addEffect('speed',LONG,{amplifier:0,showParticles:true});}catch{}
   tell(d,l,`§c${s.name}§c が怒り狂った！ 特技が速くなる`,40);
  }
  if(!s.last&&ratio<.25){
   s.last=true;save();
   tell(d,l,`§4§l${s.name}§r§4 が最後の力を振りしぼる！ 配下が駆けつける`,40);
   for(let k=0;k<3;k++){const a=k/3*Math.PI*2,at={x:Math.floor(l.x+Math.cos(a)*4),y:Math.floor(l.y),z:Math.floor(l.z+Math.sin(a)*4)};if(standable(d,at))spawnGuard(d,s.r,s.prof.index,at,s.key);}
   sound(d,'mob.wither.spawn',l,{volume:.5,pitch:.8});
  }
  if(tick<s.next||peaceful())return;
  const near=targets(d,l,s.prof.skills.some(k=>k==='beam'||k==='barrage'||k==='meteor')?22:14);if(!near.length)return;
  const target=near[Math.floor(Math.random()*near.length)];
  const skill=s.prof.skills[Math.floor(Math.random()*s.prof.skills.length)];
  s.next=tick+(s.last?55:s.angry?75:115)+Math.floor(Math.random()*35);
  begin(s,skill,target);
 }
 // ---- 見回り（プレイヤーごと） ------------------------------------------------
 function playerTick(p){
  try{
   const r=realmOf(p.dimension?.id);if(r<0)return undefined;
   const l=p.location,c=titanNear(r,l.x,l.z,TITAN_GARRISON);if(!c)return undefined;
   let out;const dist=Math.max(Math.abs(l.x-c.x)-c.hu,Math.abs(l.z-c.z)-c.hv,0);
   if(dist<=28){
    const n=remember(p,TITAN_KEY,`${r}:${c.x},${c.z}`);
    if(n){countFind(p,r);try{p.addExperience(20);}catch{}notice(p,`§4§l超大建造物「${c.name}」を見つけた§r§6（${n}件目）。主「${c.lord}」と配下「${c.guard}」が守り、宝の樽がいくつもある`);out={found:c};}
   }
   if(peaceful())return out;
   if(dist<=40&&Math.abs(l.y-c.G)<=60){const made=garrison(p.dimension,r,c);if(made)out={...out,guards:made};}
   const b=titanBoss(c);
   if(b&&Math.hypot(l.x-b.x,l.z-b.z)<=TITAN_WAKE&&Math.abs(l.y-b.y)<=28){
    const key=titanSiteKey(c);
    if(now()>=nextTime(key)&&!aliveFor(p.dimension,key,b)){const e=spawnLord(p.dimension,r,c);if(e)out={...out,lord:e,site:c};}
   }
   return out;
  }catch(err){report('超大建造物',err);return undefined;}
 }
 function tick(){const t=system.currentTick??0;for(const s of [...live.values()])try{lordTick(s,t);}catch(err){report('超大建造物の主',err);}}
 function onDie({deadEntity:e,damageSource}){
  const id=e?.typeId;if(!TITAN_LORD.test(id??''))return undefined;
  const i=titanIndex(id),s=live.get(e.id)??adopt(e);live.delete(e.id);
  let key,r=0,name=TITAN_TYPES[i].lord,home;
  if(s){key=s.key;r=s.r;name=s.name;home=s.home;}
  else{try{const data=JSON.parse(e.getDynamicProperty('hakkai:titan_data')??'{}');key=data.key;r=data.r|0;name=data.name??name;home=data.home;}catch{}}
  if(key)setNext(key,now()+TITAN_RESPAWN_MS);
  let killer=damageSource?.damagingEntity;
  try{if(killer?.typeId!=='minecraft:player')killer=damageSource?.damagingProjectile?.getComponent?.('minecraft:projectile')?.owner??killer;}catch{}
  const d=e.dimension;let at=home;try{at=e.location;}catch{}
  const rewarded=[];
  if(at)for(const p of targets(d,at,48)){
   rewarded.push(p);
   giveMei(p,r,'titan',`§6${name}§6 を倒した`);
   if(Math.random()<(p===killer?.6:.3))giveMap(p,r,'§e超大建造物の主の宝の地図を手に入れた');
   if(ItemStack)try{const c=p.getComponent('minecraft:inventory')?.container,stack=new ItemStack(Math.random()<.12?'minecraft:enchanted_golden_apple':'minecraft:golden_apple',Math.random()<.12?1:2);const left=c?.addItem(stack);if(left)d.spawnItem(left,p.location);}catch{}
  }
  if(at&&ItemStack)for(const [mid,lo,hi] of materials(r)??[]){const n=lo+Math.floor(Math.random()*(hi-lo+1))+1;if(n>0)try{d.spawnItem(new ItemStack(mid,n),at);}catch{}}
  if(at){tell(d,at,`§a§l${name}§r§a を倒した！ ${Math.round(TITAN_RESPAWN_MS/60000)}分ほどで、また主と配下が戻ってくる`,64);sound(d,'random.totem',at,{volume:.6,pitch:1});
   for(let k=0;k<20;k++)particle(d,'minecraft:totem_particle',{x:at.x+(Math.random()-.5)*4,y:at.y+Math.random()*4,z:at.z+(Math.random()-.5)*4});}
  return {key,rewarded};
 }
 // 絶景の地形帯（v10.0.0）では、超大建造物の配下がまれに野を歩いている（その地形帯ごとに決まった1種）。
 // biomeAt(r,{x,y,z})→{profile}, surfaceHeight(r,x,z)
 function wildTick(p,{biomeAt,surfaceHeight,chance=.08}={}){
  try{
   const r=realmOf(p.dimension?.id);if(r<0||peaceful()||Math.random()>=chance)return undefined;
   const l=p.location,b=biomeAt?.(r,{x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)}),list=biomeDenizens(b?.profile,r);if(!list.length)return undefined;
   const d=p.dimension;
   try{if(d.getEntities({location:l,maxDistance:48,families:['hakkai_titan_guard']}).length>=2)return undefined;}catch{return undefined;}
   const a=Math.random()*Math.PI*2,dist=18+Math.random()*10,x=Math.floor(l.x+Math.cos(a)*dist),z=Math.floor(l.z+Math.sin(a)*dist);
   const h=surfaceHeight?.(r,x,z);if(!Number.isFinite(h)||h<0||Math.abs(h-l.y)>16)return undefined;
   const at={x,y:h+1,z};if(!standable(d,at))return undefined;
   const i=titanIndex(list[0]);if(i<0)return undefined;
   return spawnGuard(d,r,i,at,'wild');
  }catch(err){report('超大建造物の配下（野）',err);return undefined;}
 }
 // 試し：/scriptevent hakkai:titan [0-23] … その型の主を近くに呼ぶ（記録には残さない）
 function debugSpawn(p,arg){
  const r=realmOf(p.dimension?.id);if(r<0){notice(p,'§e八つの界の中で使ってね');return undefined;}
  const n=Number.parseInt(String(arg??'').trim(),10),i=Number.isInteger(n)&&n>=0&&n<TITAN_TYPES.length?n:Math.floor(Math.random()*TITAN_TYPES.length);
  const l=p.location,at={x:Math.floor(l.x)+4,y:Math.floor(l.y)+1,z:Math.floor(l.z)};
  try{if(p.dimension.getBlock({x:at.x,y:at.y-1,z:at.z})?.isAir)at.y-=1;}catch{}
  const c={r,gx:'test',gz:i,index:i,name:'試しの超大建造物',x:at.x,z:at.z,G:at.y,reach:20};
  const keep=titanBoss;titanBoss=()=>at;
  try{return spawnLord(p.dimension,r,c);}finally{titanBoss=keep;}
 }
 return {playerTick,tick,onDie,spawnLord,spawnGuard,garrison,wildTick,debugSpawn,_test:{live,lordTick,begin,release,garrisons}};
}
