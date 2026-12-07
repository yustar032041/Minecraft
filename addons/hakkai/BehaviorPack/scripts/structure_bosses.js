// v9.0.0 大建造物の主（hakkai:keeper_0..9）と、大建造物・大地形の発見。
//  - 大建造物（realm_strongholds.js）の「主の場所」に近づくと、その型の主が現れる。
//    倒すと建造物ごとに再出現の待ち時間（KEEPER_RESPAWN_MS）が始まり、過ぎるとまた現れる。
//  - 主は型ごとに2つの特技を持つ（予兆のあと一撃）。体力が半分を切ると怒る。
//  - 倒した人と近くの仲間に銘品（keeper）、時々宝の地図。界の素材も落とす。
//  - 大建造物・大地形は初めて近づいたときに一度だけ知らせる（プレイヤーごとに記録）。
// 見た目と行動の定義は tools/build_keeper_art.py が作る。
import {STRONG_ARCHES} from './realm_strongholds.js';
import {MEGA_KINDS} from './realm_megaforms.js';

export const KEEPER_ARCHES=Object.freeze(['tower','fort','temple','arena','maze','colossus','gallery','town','relic','palace']);
export const KEEPER_NAMES=Object.freeze(['尖塔の魔導主','城塞の鉄将','神殿の巫女神','剣闘王','迷宮の牛鬼','目覚めた巨像','回廊の影法師','廃村の頭目','遺物の番機','亡国の王']);
export const KEEPER_SKILLS=Object.freeze([['beam','nova'],['slam','guard'],['nova','summon'],['charge','slam'],['charge','slam'],['slam','guard'],['blink','beam'],['blink','summon'],['beam','nova'],['slam','summon']]);
export const KEEPER_TYPE=/^hakkai:keeper_[0-9]$/;
export const KEEPER_RESPAWN_MS=20*60*1000;
export const KEEPER_WAKE=30, KEEPER_LEASH=48, FOUND_MAX=256;
export const STRONG_KEY='hakkai:strongholds_v1', MEGA_KEY='hakkai:megaforms_v1';
export const keeperIndex=typeId=>{const m=/^hakkai:keeper_([0-9])$/.exec(typeId??'');return m?Number(m[1]):-1;};
export const siteKey=c=>`hakkai:keeper_${c.r}_${c.gx}_${c.gz}`;
// 界ごとの強さ：体力の上乗せ（health_boost の段）と力
export function keeperProfile(arch,r){
 const i=Math.max(0,KEEPER_ARCHES.indexOf(arch)),rr=Math.max(0,Math.min(7,r|0));
 return {index:i,type:`hakkai:keeper_${i}`,name:KEEPER_NAMES[i],skills:KEEPER_SKILLS[i],boost:Math.round(rr*28),strength:Math.floor(rr/2),resistance:rr>=4?1:0};
}
export function readList(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'[]');return Array.isArray(v)?v.filter(s=>typeof s==='string').slice(-FOUND_MAX):[];}catch{return [];}
}
const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
const LONG=20000000;

// ctx: world, system, strongholdNear(r,x,z), strongholdBoss(c), megaformNear(r,x,z),
// giveMei(p,r,source,label), giveMap(p,r,label), hostiles(r)→[{id}], notice, report,
// peaceful(), now()（ミリ秒）, materials(r)→[[id,lo,hi]], ItemStack
export function createStructureBosses({world,system,strongholdNear=()=>undefined,strongholdBoss=()=>undefined,megaformNear=()=>undefined,
 giveMei=()=>undefined,giveMap=()=>false,hostiles=()=>[],notice=()=>{},report=()=>{},peaceful=()=>false,now=()=>Date.now(),materials=()=>[],ItemStack}){
 const live=new Map();// entity id → {e,r,key,home,prof,next,pending}
 const tell=(d,at,msg,dist=40)=>{try{for(const q of d.getPlayers({location:at,maxDistance:dist}))notice(q,msg);}catch{}};
 const particle=(d,id,at)=>{try{d.spawnParticle(id,at);}catch{}};
 const sound=(d,id,at,o)=>{try{for(const q of d.getPlayers({location:at,maxDistance:32}))q.playSound(id,{location:at,...o});}catch{}};
 const anim=(e,id)=>{try{e.playAnimation(id,{blendOutTime:.15,stopExpression:'query.any_animation_finished'});}catch{}};
 function remember(p,key,value){
  const list=readList(p.getDynamicProperty(key));if(list.includes(value))return 0;
  list.push(value);p.setDynamicProperty(key,JSON.stringify(list.slice(-FOUND_MAX)));return list.length;
 }
 function nextTime(key){try{const v=world.getDynamicProperty(key);return typeof v==='number'?v:0;}catch{return 0;}}
 function setNext(key,t){try{world.setDynamicProperty(key,t);}catch{}}
 function aliveFor(d,key,at){
  for(const s of live.values())if(s.key===key&&s.e.isValid)return true;
  try{for(const e of d.getEntities({location:at,maxDistance:80,families:['hakkai_keeper']}))if(e.getDynamicProperty('hakkai:keeper_site')===key){adopt(e);return true;}}catch{}
  return false;
 }
 // 読み込み直しで台本の記録が消えた主を、もう一度見守る
 function adopt(e){
  if(live.has(e.id))return live.get(e.id);
  let data;try{data=JSON.parse(e.getDynamicProperty('hakkai:keeper_data')??'{}');}catch{return undefined;}
  const i=keeperIndex(e.typeId);if(i<0||!data?.home)return undefined;
  const s={e,r:data.r|0,key:data.key,home:data.home,prof:keeperProfile(KEEPER_ARCHES[i],data.r|0),name:data.name??KEEPER_NAMES[i],next:0,pending:undefined,angry:Boolean(data.angry)};
  live.set(e.id,s);return s;
 }
 function spawnKeeper(d,r,c){
  const at=strongholdBoss(c);if(!at)return undefined;
  const prof=keeperProfile(c.arch,r),key=siteKey(c);
  const loc={x:at.x+.5,y:at.y+.05,z:at.z+.5};
  try{
   const below=d.getBlock({x:at.x,y:at.y-1,z:at.z}),here=d.getBlock(at),up=d.getBlock({x:at.x,y:at.y+1,z:at.z});
   if(!below||below.isAir||(here&&!here.isAir&&here.isSolid)||(up&&!up.isAir&&up.isSolid))return undefined;
  }catch{return undefined;}
  let e;
  try{e=d.spawnEntity(prof.type,loc,{initialPersistence:true});}catch(err){report('大建造物の主',err);return undefined;}
  const name=`§6【${c.name}】§c${prof.name}`;
  try{
   e.nameTag=name;
   e.setDynamicProperty('hakkai:keeper_site',key);
   e.setDynamicProperty('hakkai:keeper_data',JSON.stringify({r,key,home:loc,name}));
   if(prof.boost>0)e.addEffect('health_boost',LONG,{amplifier:prof.boost-1,showParticles:false});
   if(prof.strength>0)e.addEffect('strength',LONG,{amplifier:prof.strength-1,showParticles:false});
   if(prof.resistance>0)e.addEffect('resistance',LONG,{amplifier:prof.resistance-1,showParticles:false});
   e.addEffect('fire_resistance',LONG,{amplifier:0,showParticles:false});
  }catch(err){report('大建造物の主',err);}
  try{system.runTimeout(()=>{try{if(e.isValid)e.getComponent('minecraft:health')?.resetToMaxValue();}catch{}},2);}catch{}
  const s={e,r,key,home:loc,prof,name,next:(system.currentTick??0)+60,pending:undefined,angry:false};
  live.set(e.id,s);
  setNext(key,now()+KEEPER_RESPAWN_MS);// 倒されずに消えても、待ち時間のあとで戻る
  tell(d,loc,`§c${name}§c が現れた！ 倒すと銘品が手に入る`,48);
  sound(d,'mob.wither.spawn',loc,{volume:.5,pitch:1.2});
  for(let k=0;k<16;k++)particle(d,'minecraft:large_explosion',{x:loc.x+(Math.random()-.5)*3,y:loc.y+Math.random()*2.5,z:loc.z+(Math.random()-.5)*3});
  return e;
 }
 // ---- 特技 ------------------------------------------------------------------
 const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function targets(d,at,rad){try{return d.getPlayers({location:at,maxDistance:rad}).filter(p=>{try{const m=p.getGameMode?.();return m!=='creative'&&m!=='spectator'&&m!=='Creative'&&m!=='Spectator';}catch{return true;}});}catch{return [];}}
 function hurt(s,p,amount){try{p.applyDamage(amount*(1+s.r*.18),{cause:'entityAttack',damagingEntity:s.e});}catch{}}
 function ring(d,at,rad,id){for(let k=0;k<24;k++){const a=k/24*Math.PI*2;particle(d,id,{x:at.x+Math.cos(a)*rad,y:at.y+.2,z:at.z+Math.sin(a)*rad});}}
 function line(d,a,b,id){const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)*1.5);for(let k=0;k<=n;k++){const t=k/Math.max(1,n);particle(d,id,{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});}}
 const WARN={beam:'§d光線の構え',nova:'§b魔力が集まっていく',slam:'§c大きく振りかぶった',guard:'§7守りを固めた',charge:'§c突進の構え',blink:'§5影に溶けた',summon:'§e手下を呼んでいる'};
 function begin(s,skill,target){
  const e=s.e,d=e.dimension,l=e.location,t=target.location;
  s.pending={skill,at:(system.currentTick??0)+(skill==='guard'||skill==='blink'?4:20),from:{x:l.x,y:l.y+1.6,z:l.z},to:{x:t.x,y:t.y+1,z:t.z},target};
  const cast=skill==='beam'||skill==='nova'||skill==='summon';
  anim(e,cast?`animation.hakkai.keeper_${s.prof.index}_cast_windup`:`animation.hakkai.keeper_${s.prof.index}_windup`);
  if(skill==='nova')ring(d,l,6,'minecraft:endrod');
  if(skill==='slam')ring(d,l,5,'minecraft:lava_particle');
  if(skill==='beam')line(d,s.pending.from,s.pending.to,'minecraft:endrod');
  if(skill==='charge')line(d,{x:l.x,y:l.y+.3,z:l.z},{x:t.x,y:t.y+.3,z:t.z},'minecraft:lava_particle');
  tell(d,l,`${s.name}§r：${WARN[skill]}`,24);
 }
 function release(s){
  const {skill,from,to,target}=s.pending;s.pending=undefined;
  const e=s.e,d=e.dimension,l=e.location;
  const cast=skill==='beam'||skill==='nova'||skill==='summon';
  anim(e,cast?`animation.hakkai.keeper_${s.prof.index}_cast_strike`:`animation.hakkai.keeper_${s.prof.index}_strike`);
  switch(skill){
   case 'nova':
    for(const p of targets(d,l,6))if(flat(p.location,l)<=6){hurt(s,p,6);try{p.applyKnockback({x:(p.location.x-l.x)*.4,z:(p.location.z-l.z)*.4},.4);}catch{}}
    ring(d,l,3,'minecraft:large_explosion');sound(d,'mob.evocation_illager.cast_spell',l,{volume:.8});break;
   case 'slam':
    for(const p of targets(d,l,5))if(flat(p.location,l)<=5&&Math.abs(p.location.y-l.y)<2.5){hurt(s,p,8);try{p.applyKnockback({x:(p.location.x-l.x)*.25,z:(p.location.z-l.z)*.25},.7);}catch{}}
    ring(d,l,2.5,'minecraft:large_explosion');ring(d,l,4.5,'minecraft:large_explosion');sound(d,'random.explode',l,{volume:.7,pitch:.7});break;
   case 'beam':{
    // 構えたときの位置を撃つ：横へ動けば避けられる
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,len=Math.max(.01,Math.hypot(dx,dy,dz)),far={x:from.x+dx/len*22,y:from.y+dy/len*22,z:from.z+dz/len*22};
    line(d,from,far,'minecraft:endrod');
    for(const p of targets(d,from,23)){const q={x:p.location.x-from.x,y:p.location.y+1-from.y,z:p.location.z-from.z},t=(q.x*dx+q.y*dy+q.z*dz)/len;if(t<0||t>22)continue;
     const px=q.x-dx/len*t,py=q.y-dy/len*t,pz=q.z-dz/len*t;if(Math.hypot(px,py,pz)<=1.4)hurt(s,p,9);}
    sound(d,'mob.guardian.attack_loop',from,{volume:.6,pitch:1.6});break;
   }
   case 'charge':{
    const dx=to.x-l.x,dz=to.z-l.z,len=Math.max(.01,Math.hypot(dx,dz));
    try{e.applyImpulse({x:dx/len*1.6,y:.25,z:dz/len*1.6});}catch{}
    system.runTimeout(()=>{try{if(!e.isValid)return;const m=e.location;for(const p of targets(d,m,2.6)){hurt(s,p,7);try{p.applyKnockback({x:dx/len,z:dz/len},.5);}catch{}}}catch{}},6);
    sound(d,'mob.ravager.roar',l,{volume:.7});break;
   }
   case 'guard':
    try{e.addEffect('resistance',80,{amplifier:3,showParticles:true});}catch{}
    for(let k=0;k<12;k++)particle(d,'minecraft:villager_angry',{x:l.x+(Math.random()-.5)*2,y:l.y+1+Math.random()*2,z:l.z+(Math.random()-.5)*2});
    sound(d,'random.anvil_land',l,{volume:.5,pitch:.6});break;
   case 'blink':{
    try{if(!target?.isValid)break;const t=target.location,v=target.getViewDirection?.()??{x:0,z:1},len=Math.max(.01,Math.hypot(v.x,v.z));
     const at={x:t.x-v.x/len*2.2,y:t.y,z:t.z-v.z/len*2.2};
     const b=d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y),z:Math.floor(at.z)});
     if(b&&!b.isSolid){particle(d,'minecraft:large_explosion',l);e.teleport(at,{facingLocation:t});particle(d,'minecraft:large_explosion',at);}
    }catch{}
    sound(d,'mob.endermen.portal',l,{volume:.7});break;
   }
   case 'summon':{
    const list=hostiles(s.r)??[];if(!list.length)break;
    for(let k=0;k<(s.angry?3:2);k++){const a=Math.random()*Math.PI*2,at={x:l.x+Math.cos(a)*3,y:l.y+.2,z:l.z+Math.sin(a)*3};
     try{const b=d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y),z:Math.floor(at.z)});if(b&&!b.isSolid)d.spawnEntity(`hakkai:${list[Math.floor(Math.random()*list.length)].id}`,at,{spawnEvent:'hakkai:wild',initialPersistence:false});}catch{}
     particle(d,'minecraft:large_explosion',at);}
    sound(d,'mob.evocation_illager.prepare_summon',l,{volume:.7});break;
   }
  }
 }
 function keeperTick(s,tick){
  const e=s.e;if(!e.isValid){live.delete(e.id);return;}
  const d=e.dimension,l=e.location;
  // 建造物から離れすぎたら、誰もいなければ戻る
  if(flat(l,s.home)>KEEPER_LEASH&&!targets(d,l,16).length){try{e.teleport(s.home);}catch{}return;}
  if(s.pending){if(tick>=s.pending.at)release(s);return;}
  let ratio=1;try{const h=e.getComponent('minecraft:health');ratio=h.currentValue/Math.max(1,h.effectiveMax??h.defaultValue??1);}catch{}
  if(!s.angry&&ratio<.5){
   s.angry=true;
   try{e.addEffect('strength',LONG,{amplifier:s.prof.strength+1,showParticles:true});e.addEffect('speed',LONG,{amplifier:0,showParticles:true});}catch{}
   try{const data=JSON.parse(e.getDynamicProperty('hakkai:keeper_data')??'{}');data.angry=1;e.setDynamicProperty('hakkai:keeper_data',JSON.stringify(data));}catch{}
   tell(d,l,`§c${s.name}§c が怒り狂った！ 特技が速くなる`,32);
  }
  if(tick<s.next||peaceful())return;
  const near=targets(d,l,s.prof.skills.includes('beam')?18:12);if(!near.length)return;
  const target=near[Math.floor(Math.random()*near.length)];
  const skill=s.prof.skills[Math.floor(Math.random()*s.prof.skills.length)];
  s.next=tick+(s.angry?80:130)+Math.floor(Math.random()*40);
  begin(s,skill,target);
 }
 // ---- 見回り（プレイヤーごと） ------------------------------------------------
 function playerTick(p){
  try{
   const r=realmOf(p.dimension?.id);if(r<0)return undefined;
   const l=p.location;let out;
   const c=strongholdNear(r,l.x,l.z);
   if(c){
    const dist=Math.hypot(l.x-c.x,l.z-c.z);
    if(dist<=Math.max(c.hu??20,c.hv??20)+24){
     const n=remember(p,STRONG_KEY,`${r}:${c.x},${c.z}`);
     if(n){notice(p,`§6大建造物「${c.name}」を見つけた（${n}件目）。${STRONG_ARCHES[c.arch]??''}の主「${keeperProfile(c.arch,r).name}」が棲み、宝の樽がある`);out={found:c};}
    }
    const b=strongholdBoss(c);
    if(b&&!peaceful()&&Math.hypot(l.x-b.x,l.z-b.z)<=KEEPER_WAKE&&Math.abs(l.y-b.y)<=24){
     const key=siteKey(c);
     if(now()>=nextTime(key)&&!aliveFor(p.dimension,key,b)){const e=spawnKeeper(p.dimension,r,c);if(e)out={...out,keeper:e,site:c};}
    }
   }
   const m=megaformNear(r,l.x,l.z);
   if(m&&Math.hypot(l.x-m.x,l.z-m.z)<=(m.reach??60)+16){
    const n=remember(p,MEGA_KEY,`${r}:${m.x},${m.z}`);
    if(n){notice(p,`§a大地形「${m.name}」を見つけた（${n}件目）。${m.hint??MEGA_KINDS[m.kind]?.hint??''}`);out={...out,mega:m};}
   }
   return out;
  }catch(err){report('大建造物の発見',err);return undefined;}
 }
 function tick(){
  const t=system.currentTick??0;
  for(const s of [...live.values()])try{keeperTick(s,t);}catch(err){report('大建造物の主',err);}
 }
 function onDie({deadEntity:e,damageSource}){
  const i=keeperIndex(e?.typeId);if(i<0)return undefined;
  const s=live.get(e.id)??adopt(e);live.delete(e.id);
  let key,r=0,name=KEEPER_NAMES[i],home;
  if(s){key=s.key;r=s.r;name=s.name;home=s.home;}
  else{try{const data=JSON.parse(e.getDynamicProperty('hakkai:keeper_data')??'{}');key=data.key;r=data.r|0;name=data.name??name;home=data.home;}catch{}}
  if(key)setNext(key,now()+KEEPER_RESPAWN_MS);
  let killer=damageSource?.damagingEntity;
  try{if(killer?.typeId!=='minecraft:player')killer=damageSource?.damagingProjectile?.getComponent?.('minecraft:projectile')?.owner??killer;}catch{}
  const d=e.dimension;let at=home;try{at=e.location;}catch{}
  const rewarded=[];
  if(at)for(const p of targets(d,at,40)){
   rewarded.push(p);
   giveMei(p,r,'keeper',`§6${name}§6 を倒した`);
   if(Math.random()<(p===killer?.4:.2))giveMap(p,r,'§e主の宝の地図を手に入れた');
  }
  // 界の素材（界ごとに違う）
  if(at&&ItemStack)for(const [id,lo,hi] of materials(r)??[]){const n=lo+Math.floor(Math.random()*(hi-lo+1));if(n>0)try{d.spawnItem(new ItemStack(id,n),at);}catch{}}
  if(at){tell(d,at,`§a${name}§a を倒した！ ${Math.round(KEEPER_RESPAWN_MS/60000)}分ほどで、また主が戻ってくる`,48);sound(d,'random.totem',at,{volume:.5,pitch:1.2});}
  return {key,rewarded};
 }
 // 試し：/scriptevent hakkai:keeper [0-9] … その型の主を近くに呼ぶ（記録には残さない）
 function debugSpawn(p,arg){
  const r=realmOf(p.dimension?.id);if(r<0){notice(p,'§e八つの界の中で使ってね');return undefined;}
  const n=Number.parseInt(String(arg??'').trim(),10),i=Number.isInteger(n)&&n>=0&&n<10?n:Math.floor(Math.random()*10);
  const l=p.location,at={x:Math.floor(l.x)+3,y:Math.floor(l.y)+1,z:Math.floor(l.z)};
  const c={r,gx:'test',gz:i,arch:KEEPER_ARCHES[i],name:'試しの建造物'};
  try{if(p.dimension.getBlock({x:at.x,y:at.y-1,z:at.z})?.isAir)at.y-=1;}catch{}
  const keep=strongholdBoss;strongholdBoss=()=>at;
  try{return spawnKeeper(p.dimension,r,c);}finally{strongholdBoss=keep;}
 }
 function counts(p){return {strongholds:readList(p.getDynamicProperty(STRONG_KEY)).length,megaforms:readList(p.getDynamicProperty(MEGA_KEY)).length};}
 return {playerTick,tick,onDie,spawnKeeper,debugSpawn,counts,_test:{live,keeperTick,begin,release}};
}
