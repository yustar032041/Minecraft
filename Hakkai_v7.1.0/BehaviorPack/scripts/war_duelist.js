import {EntityDamageCause,GameMode,Difficulty} from '@minecraft/server';
import {planRollSegment} from './combat_roll.js';

// 武人（hakkai:war_duelist）：プレイヤーと同じ骨格・同じ action/art の動きで
// 武器を振るう人型の敵。移動はネイティブ AI、攻撃・構え・怯み・足さばきは
// このスクリプトが担当する（ネイティブの攻撃力は 0）。
// 階級 rank：0 兵 / 1 隊長 / 2 将軍。武器 arms：0 剣 / 1 斧 / 2 槍 / 3 大槌 / 4 扇。
export const DUELIST_TYPE='hakkai:war_duelist';
export const DUELIST_ARMS=Object.freeze(['剣','斧','槍','大槌','扇']);
export const DUELIST_RANKS=Object.freeze(['兵','隊長','将軍']);
export const DUELIST_ALLY_TAG='hakkai_duelist_war'; // 村の戦争の兵（村人も狙う）
const BASE=[5,8,11],POISE=[18,45,110],GUARD=[.15,.3,.35],INTERRUPT=[7,13,22];
const F=Object.freeze;
const st=(o)=>F({shape:'arc',reach:3.2,cone:.4,damage:1,...o});
// 技：min〜max の間合いで選ぶ。windup は最初の命中までの tick（構えを見せる時間）。
// steps[].at は最初の命中からの相対 tick。dash は命中2tick前の踏み込み。
export const DUELIST_PATTERNS=F({
 0:F([
  F({id:'sword_triple',name:'三連斬',min:0,max:3.4,windup:10,pose:'duelist_windup_sweep',cooldown:50,steps:[st({anim:'action_cut_a'}),st({at:8,anim:'action_cut_b',dash:{f:.35}}),st({at:16,anim:'action_spin',shape:'ring',reach:3.4,damage:1.3,rank:1})]}),
  F({id:'sword_lunge',name:'踏み込み突き',min:3,max:7.5,windup:14,pose:'duelist_windup_thrust',cooldown:70,steps:[st({anim:'art_dash_thrust',shape:'thrust',reach:3.2,cone:.8,damage:1.3,dash:{f:1}})]}),
  F({id:'sword_iai',name:'居合',min:0,max:4.6,windup:22,pose:'duelist_windup_sweep',heavy:true,rank:1,cooldown:120,steps:[st({anim:'art_iai',reach:4.6,cone:.2,damage:2})]}),
  F({id:'sword_swallow',name:'燕返し',min:0,max:3.6,windup:8,pose:'duelist_windup_sweep',rank:2,cooldown:90,steps:[st({anim:'art_follow_x',cone:.1}),st({at:6,anim:'art_follow_x',cone:.1,damage:1.2}),st({at:14,anim:'art_spin_2',shape:'ring',reach:3.8,damage:1.4})]})
 ]),
 1:F([
  F({id:'axe_split',name:'叩き割り',min:0,max:3.2,windup:18,pose:'duelist_windup_heavy',heavy:true,cooldown:80,steps:[st({anim:'art_overhead',reach:3,cone:.5,damage:1.8}),st({at:2,anim:'art_overhead',shape:'ring',reach:2.6,damage:.6})]}),
  F({id:'axe_wheel',name:'回転斬り',min:0,max:3.4,windup:12,pose:'duelist_windup_sweep',cooldown:70,steps:[st({anim:'art_spin_2',shape:'ring',reach:3.2}),st({at:8,anim:'art_spin_2',shape:'ring',reach:3.2,rank:1})]}),
  F({id:'axe_charge',name:'突撃割り',min:3,max:8,windup:14,pose:'duelist_windup_heavy',cooldown:90,steps:[st({anim:'art_dash_cleave',reach:3.4,damage:1.5,dash:{f:1},knock:1})]})
 ]),
 2:F([
  F({id:'spear_triple',name:'三段突き',min:1.5,max:5.2,windup:12,pose:'duelist_windup_thrust',cooldown:60,steps:[0,6,12].map((at,i)=>st({at,anim:'action_lunge',shape:'thrust',reach:5,cone:.85,damage:i===2?1.3:.9,rank:i===2?1:0}))}),
  F({id:'spear_meteor',name:'流星突き',min:4,max:9.5,windup:16,pose:'duelist_windup_thrust',cooldown:80,steps:[st({anim:'art_dash_thrust',shape:'thrust',reach:4.5,cone:.8,damage:1.5,dash:{f:1.15}})]}),
  F({id:'spear_sweep',name:'足払い',min:0,max:4,windup:10,pose:'duelist_windup_sweep',cooldown:70,steps:[st({anim:'art_sweep_low',shape:'ring',reach:4,damage:.8,effect:'slowness'})]})
 ]),
 3:F([
  F({id:'hammer_quake',name:'地割れ',min:0,max:4.5,windup:20,pose:'duelist_windup_heavy',heavy:true,cooldown:110,steps:[st({anim:'art_overhead',shape:'ring',reach:2.6,damage:1.6}),st({at:4,shape:'ring',inner:2,reach:4.2,damage:1}),st({at:8,shape:'ring',inner:3.6,reach:5.8,damage:.8,rank:1})]}),
  F({id:'hammer_leap',name:'跳躍叩きつけ',min:4,max:10,windup:12,pose:'duelist_windup_heavy',heavy:true,cooldown:120,leap:true,steps:[st({at:0,anim:'art_overhead',shape:'ring',reach:3.2,damage:1.8})]}),
  F({id:'hammer_sweep',name:'薙ぎ払い',min:0,max:3.6,windup:12,pose:'duelist_windup_sweep',cooldown:60,steps:[st({anim:'art_dash_cleave',reach:3.6,cone:.2,damage:1.2,knock:1.4})]})
 ]),
 4:F([
  F({id:'fan_blade',name:'風刃',min:3,max:10,windup:14,pose:'duelist_windup_thrust',cooldown:70,steps:[st({anim:'art_fan_gale',shape:'thrust',reach:9.5,cone:.93,damage:1.1})]}),
  F({id:'fan_gale',name:'旋風',min:0,max:4.5,windup:10,pose:'duelist_windup_sweep',cooldown:80,steps:[st({anim:'art_spin_2',shape:'ring',reach:4.5,damage:.8,knock:1.6})]}),
  F({id:'fan_sickle',name:'鎌鼬',min:0,max:5,windup:10,pose:'duelist_windup_sweep',rank:1,cooldown:80,steps:[st({anim:'art_follow_x',reach:5,cone:.3}),st({at:6,anim:'art_follow_x',reach:5,cone:.3,damage:1.2})]})
 ])
});
// 将軍だけの技（武器を問わない）。
export const GENERAL_PATTERNS=F([
 F({id:'general_roar',name:'号令',min:0,max:12,windup:16,pose:'duelist_roar',cooldown:400,roar:true,steps:[]}),
 F({id:'general_five',name:'五連撃',min:0,max:3.8,windup:10,pose:'duelist_windup_sweep',cooldown:140,steps:[st({anim:'action_cut_a'}),st({at:7,anim:'action_cut_b',dash:{f:.4}}),st({at:14,anim:'action_lunge',shape:'thrust',reach:4.2,cone:.8}),st({at:22,anim:'art_spin_2',shape:'ring',reach:3.6}),st({at:32,anim:'art_overhead',shape:'ring',reach:3.8,damage:1.8})]}),
 F({id:'general_leap',name:'跳躍斬り',min:4.5,max:12,windup:12,pose:'duelist_windup_heavy',heavy:true,cooldown:160,leap:true,steps:[st({anim:'art_overhead',shape:'ring',reach:3.6,damage:2})]})
]);
export function duelistPatterns(arms,rank){
 const own=(DUELIST_PATTERNS[arms]??DUELIST_PATTERNS[0]).filter(p=>(p.rank??0)<=rank);
 return rank>=2?[...own,...GENERAL_PATTERNS]:own;
}
// 間合い・クールタイム・乱数から技を選ぶ純関数。
export function chooseDuelistPattern(arms,rank,range,ready,t,roll){
 const list=duelistPatterns(arms,rank).filter(p=>range>=p.min&&range<=p.max&&t>=(ready?.[p.id]??0));
 if(!list.length)return undefined;
 return list[Math.min(list.length-1,Math.floor(Math.max(0,Math.min(.9999,roll))*list.length))];
}
export function duelistDamage(rank,step,phase2=false){return Math.max(1,Math.round(BASE[rank]*(step.damage??1)*(phase2?1.15:1)));}
// 命中判定（純関数）。facing は正規化済みの水平向き。
export function inStrike(step,origin,facing,pos){
 const dx=pos.x-origin.x,dz=pos.z-origin.z,r=Math.hypot(dx,dz);
 if(Math.abs(pos.y-origin.y)>2.4||r>step.reach+.4||r<(step.inner??0))return false;
 if(step.shape==='ring'||r<.4)return true;
 return (dx*facing.x+dz*facing.z)/r>=(step.shape==='thrust'?Math.max(step.cone,.75):step.cone);
}

export function setupWarDuelists({world,system,report=()=>{},isEvading=()=>false,tryParry=()=>false,findFloor,random=Math.random,interval=2}){
 const tracked=new Map(),states=new Map();
 const prop=(e,k,max)=>{try{const v=e.getProperty(k);return Number.isInteger(v)?Math.max(0,Math.min(max,v)):0;}catch{return 0;}};
 const rankOf=e=>prop(e,'hakkai:rank',2),armsOf=e=>prop(e,'hakkai:arms',4);
 function state(e){let s=states.get(e.id);if(!s){s={mode:'idle',until:0,ready:{},next:system.currentTick+20,poise:POISE[rankOf(e)],lastHurt:0,token:0,stepAt:system.currentTick+30,roared:false};states.set(e.id,s);}return s;}
 function adopt(e){try{if(e?.isValid&&e.typeId===DUELIST_TYPE&&!tracked.has(e.id)&&tracked.size<48){tracked.set(e.id,e);state(e);}}catch{}}
 function forget(id){tracked.delete(id);states.delete(id);}
 const alive=e=>{try{if(!e?.isValid)return false;const h=e.getComponent('minecraft:health');return !h||h.currentValue>0;}catch{return false;}};
 function validTarget(e,x){
  try{
   if(!alive(x)||x.id===e.id||x.dimension.id!==e.dimension.id)return false;
   if(x.typeId==='minecraft:player')return [GameMode.Survival,GameMode.Adventure].includes(x.getGameMode());
   if(!e.hasTag(DUELIST_ALLY_TAG))return false;
   return ['minecraft:villager','minecraft:villager_v2','minecraft:iron_golem','hakkai:village_watch','hakkai:village_archer','hakkai:village_mage'].includes(x.typeId);
  }catch{return false;}
 }
 function findTarget(e){
  try{
   const d=e.dimension,l=e.location;let best,bd=Infinity;
   for(const p of d.getPlayers({location:l,maxDistance:18}))if(validTarget(e,p)){const r=Math.hypot(p.location.x-l.x,p.location.z-l.z);if(r<bd){bd=r;best=p;}}
   if(best&&bd<=10||!e.hasTag(DUELIST_ALLY_TAG))return best;
   for(const x of d.getEntities({location:l,maxDistance:14,closest:8}))if(x.typeId!=='minecraft:player'&&validTarget(e,x)){const r=Math.hypot(x.location.x-l.x,x.location.z-l.z);if(r<bd){bd=r;best=x;}}
   return best;
  }catch{return undefined;}
 }
 function facingOf(e,target){
  try{const v=e.getViewDirection(),n=Math.hypot(v.x,v.z);if(n>.05)return {x:v.x/n,z:v.z/n};}catch{}
  if(target){const dx=target.location.x-e.location.x,dz=target.location.z-e.location.z,n=Math.hypot(dx,dz)||1;return {x:dx/n,z:dz/n};}
  return {x:0,z:1};
 }
 const anim=(e,name)=>{try{e.playAnimation(`animation.hakkai.${name}`,{blendOutTime:.15});}catch{}};
 const fx=(e,id,dy=1)=>{try{e.dimension.spawnParticle(id,{x:e.location.x,y:e.location.y+dy,z:e.location.z});}catch{}};
 const sound=(e,id,pitch=1)=>{try{e.dimension.playSound(id,e.location,{volume:.9,pitch});}catch{}};
 const root=(e,ticks)=>{try{e.addEffect('slowness',Math.max(1,ticks),{amplifier:5,showParticles:false});}catch{}};
 const unroot=e=>{try{e.removeEffect('slowness');}catch{}};
 function clearPath(e,target){
  try{
   const a={x:e.location.x,y:e.location.y+1.5,z:e.location.z},b={x:target.location.x,y:target.location.y+1,z:target.location.z};
   const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.hypot(dx,dy,dz);if(n<.5)return true;
   const hit=e.dimension.getBlockFromRay(a,{x:dx/n,y:dy/n,z:dz/n},{maxDistance:n,includeLiquidBlocks:false,includePassableBlocks:false});
   return !hit;
  }catch{return false;}
 }
 function strike(e,s,pattern,step,token){
  if(!alive(e)||s.token!==token||s.mode!=='attack')return 0;
  const rank=rankOf(e),target=s.target,facing=facingOf(e,target);
  if(step.anim)anim(e,step.anim);
  sound(e,step.shape==='ring'?'random.explode':'game.player.attack.sweep',step.shape==='ring'?1.4:.9+random()*.2);
  // 太刀筋の粒子
  try{const sp=step.shape==='ring'?Math.PI:Math.acos(Math.max(-1,Math.min(1,step.cone)));const base=Math.atan2(facing.z,facing.x);
   for(let i=0;i<10;i++){const a=base-sp+2*sp*i/9,r=((step.inner??0)+step.reach)/2+.4;e.dimension.spawnParticle(i%3?'minecraft:critical_hit_emitter':'hakkai:wind_burst',{x:e.location.x+Math.cos(a)*r,y:e.location.y+1,z:e.location.z+Math.sin(a)*r});}}catch{}
  let hits=0;const seen=new Set();
  const candidates=[];try{for(const x of e.dimension.getEntities({location:e.location,maxDistance:step.reach+1.5,closest:12}))candidates.push(x);}catch{}
  for(const x of candidates){
   if(seen.has(x.id)||!validTarget(e,x)||!inStrike(step,e.location,facing,x.location)||!clearPath(e,x))continue;
   seen.add(x.id);if(!alive(e)||s.token!==token)break;
   try{
    if(x.typeId==='minecraft:player'&&isEvading(x))continue;
    // 弾き（パリィ）に成功すると武人の体勢が崩れる。
    if(x.typeId==='minecraft:player'&&tryParry(x,e)===true){stagger(e,s,system.currentTick,[30,24,18][rank],'弾いた！ 武人の体勢が崩れた');break;}
    if(x.applyDamage(duelistDamage(rank,step,s.phase2),{cause:EntityDamageCause.entityAttack,damagingEntity:e})){
     hits++;
     const dx=x.location.x-e.location.x,dz=x.location.z-e.location.z,n=Math.hypot(dx,dz)||1;
     if(step.knock)try{x.applyKnockback({x:dx/n*step.knock,z:dz/n*step.knock},.25);}catch{}
     if(step.effect)try{x.addEffect(step.effect,40,{amplifier:0,showParticles:false});}catch{}
    }
   }catch{}
  }
  return hits;
 }
 function begin(e,s,pattern,t){
  const rank=rankOf(e),speed=s.phase2?.75:1,windup=Math.max(4,Math.round(pattern.windup*speed)),token=++s.token;
  const last=pattern.steps.reduce((m,x)=>Math.max(m,x.at??0),0),total=windup+last+(pattern.heavy?24:16);
  s.mode='attack';s.until=t+total;s.firstHit=t+windup;s.ready[pattern.id]=t+total+pattern.cooldown;s.pattern=pattern;
  anim(e,pattern.pose);root(e,windup+last+4);
  if(pattern.heavy){fx(e,'minecraft:villager_angry',2.3);sound(e,'mob.ravager.roar',1.3);}else sound(e,'item.trident.throw',.7);
  if(pattern.roar){
   system.runTimeout(()=>{try{
    if(!alive(e)||s.token!==token)return;
    fx(e,'minecraft:knockback_roar_particle',1);sound(e,'mob.ravager.roar',.8);
    for(const x of e.dimension.getEntities({type:DUELIST_TYPE,location:e.location,maxDistance:16}))try{x.addEffect('strength',300,{amplifier:0});x.addEffect('speed',300,{amplifier:0});}catch{}
    try{e.addEffect('resistance',200,{amplifier:0});}catch{}
   }catch(err){report('武人の号令',err);}},windup);
  }
  if(pattern.leap)system.runTimeout(()=>{try{
   if(!alive(e)||s.token!==token)return;const tg=s.target;if(!tg?.isValid)return;
   const dx=tg.location.x-e.location.x,dz=tg.location.z-e.location.z,n=Math.hypot(dx,dz)||1,k=Math.min(1.4,n*.13);
   unroot(e);e.applyImpulse({x:dx/n*k,y:.62,z:dz/n*k});anim(e,'art_rising');
  }catch{}},windup-10>0?windup-10:1);
  for(const step of pattern.steps){
   if((step.rank??0)>rank)continue;
   const at=windup+(step.at??0);
   if(step.dash)system.runTimeout(()=>{try{
    if(!alive(e)||s.token!==token)return;const f=facingOf(e,s.target);
    const path=planRollSegment(e.dimension,e.location,f,Math.max(1,step.dash.f*2.2),true);
    if(path&&path.travel>=1&&Math.abs(path.pos.y-e.location.y)<.05){unroot(e);e.applyImpulse({x:f.x*step.dash.f,y:.06,z:f.z*step.dash.f});}
   }catch{}},Math.max(1,at-3));
   system.runTimeout(()=>{try{strike(e,s,pattern,step,token);}catch(err){report('武人の攻撃',err);}},at);
  }
 }
 function stagger(e,s,t,ticks,label){
  s.token++;s.mode='stagger';s.until=t+ticks;s.poise=POISE[rankOf(e)];
  anim(e,'duelist_stagger');root(e,ticks);fx(e,'minecraft:critical_hit_emitter',1.6);sound(e,'random.anvil_land',1.6);
  try{for(const p of e.dimension.getPlayers({location:e.location,maxDistance:16}))p.onScreenDisplay?.setActionBar(`§e${label}`);}catch{}
 }
 function guard(e,s,t){
  s.token++;s.mode='guard';s.until=t+30;anim(e,'duelist_guard');root(e,30);
  try{e.addEffect('resistance',30,{amplifier:2,showParticles:false});}catch{}
  sound(e,'random.anvil_land',1.9);
 }
 function footwork(e,s,target,t,range){
  if(t<s.stepAt)return;s.stepAt=t+28+Math.floor(random()*30);
  try{if(!e.isOnGround)return;}catch{return;}
  const dx=target.location.x-e.location.x,dz=target.location.z-e.location.z,n=Math.hypot(dx,dz)||1,f={x:dx/n,z:dz/n};
  let dir,name;const side=random()<.5?1:-1;
  if(range<1.8){dir={x:-f.x,z:-f.z};name='duelist_backstep';}
  else if(range<6.5&&random()<.6){dir={x:-f.z*side,z:f.x*side};name=side>0?'action_sidestep_left':'action_sidestep_right';}
  else return;
  const path=planRollSegment(e.dimension,e.location,dir,1.6,true);
  if(!path||path.travel<1.55||Math.abs(path.pos.y-e.location.y)>.05)return;
  try{e.applyImpulse({x:dir.x*.55,y:.12,z:dir.z*.55});anim(e,name);}catch{}
 }
 function think(e,t){
  const s=state(e);
  if(s.mode!=='idle'&&t<s.until)return;
  if(s.mode==='attack')unroot(e);
  const counter=s.mode==='guard';
  if(s.mode!=='idle'){s.mode='idle';s.next=t+(counter?0:8+Math.floor(random()*14));}
  if(t-s.lastHurt>80)s.poise=POISE[rankOf(e)];
  const rank=rankOf(e),target=findTarget(e);s.target=target;if(!target)return;
  const range=Math.hypot(target.location.x-e.location.x,target.location.z-e.location.z);
  try{const h=e.getComponent('minecraft:health');if(rank===2&&!s.phase2&&h&&h.currentValue<=h.effectiveMax*.5){s.phase2=true;s.ready.general_roar=0;fx(e,'minecraft:knockback_roar_particle',1);}}catch{}
  if(t>=s.next){
   const pattern=chooseDuelistPattern(armsOf(e),rank,range,s.ready,t,random());
   if(pattern&&clearPath(e,target)){begin(e,s,counter?{...pattern,windup:Math.ceil(pattern.windup/2)}:pattern,t);return;}
  }
  footwork(e,s,target,t,range);
 }
 function tick(t=system.currentTick){
  for(const [id,e] of tracked){
   if(!alive(e)){forget(id);continue;}
   try{think(e,t);}catch(err){report('武人の行動',err);}
  }
 }
 // 被弾：構え中の強打で中断、体幹が尽きると怯む、まれに防御姿勢へ。
 function onHurt({hurtEntity:e,damage}){
  try{
   if(e?.typeId!==DUELIST_TYPE||!alive(e))return;adopt(e);
   const s=state(e),t=system.currentTick,rank=rankOf(e),amount=Number.isFinite(damage)?damage:0;s.lastHurt=t;
   if(s.mode==='stagger')return;
   s.poise-=amount*(s.mode==='guard'?.5:1);
   const windingUp=s.mode==='attack'&&t<(s.firstHit??0);
   if(s.poise<=0){stagger(e,s,t,[34,28,44][rank],rank===2?'将軍の体勢が崩れた！ 今が好機':'武人が怯んだ！');return;}
   if(windingUp&&amount>=INTERRUPT[rank]){stagger(e,s,t,20,'構えを崩した！');return;}
   if(s.mode==='idle'&&random()<GUARD[rank])guard(e,s,t);
  }catch(err){report('武人の被弾',err);}
 }
 // 武芸者の辻斬り：夜の通常世界・八界で、まれに一人の武人が現れる。
 function wander(p,t){
  try{
   if(!p?.isValid||!findFloor||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))return undefined;
   const d=p.dimension;if(d.id!=='minecraft:overworld'&&!/^hakkai:realm_[0-7]$/.test(d.id))return undefined;
   if(world.getDifficulty?.()===Difficulty.Peaceful||world.gameRules?.doMobSpawning===false)return undefined;
   const time=world.getTimeOfDay?.()??0;if(d.id==='minecraft:overworld'&&(time<13000||time>23000))return undefined;
   if(random()>=.12)return undefined;
   if(d.getEntities({type:DUELIST_TYPE,location:p.location,maxDistance:48}).length>=2)return undefined;
   const a=random()*Math.PI*2,r=16+random()*8,spot=findFloor(d,{x:p.location.x+Math.cos(a)*r,y:p.location.y,z:p.location.z+Math.sin(a)*r},4);
   if(!spot)return undefined;
   const rank=random()<.15?1:0,e=spawnDuelist(d,spot,{arms:Math.floor(random()*5),rank});adopt(e);
   try{p.sendMessage(`§c武芸者が勝負を挑んできた（${DUELIST_RANKS[rank]}）。構え・怯み・弾きを見極めろ。`);}catch{}
   return e;
  }catch(err){report('武芸者の出現',err);return undefined;}
 }
 let handle;
 try{if(typeof system.runInterval==='function')handle=system.runInterval(()=>tick(system.currentTick),interval);}catch{}
 return {adopt,forget,tick,onHurt,wander,state:id=>states.get(id),tracked:()=>tracked.size,stop(){try{if(handle!==undefined)system.clearRun?.(handle);}catch{}}};
}
// 武人を出す。rank 1/2 はイベントで体力などを上げる。
export function spawnDuelist(dimension,location,{arms=0,rank=0,tags=[]}={}){
 const e=dimension.spawnEntity(DUELIST_TYPE,location);
 try{e.setProperty('hakkai:arms',Math.max(0,Math.min(4,Math.floor(arms))));}catch{}
 if(rank>=1)try{e.triggerEvent(rank>=2?'hakkai:become_general':'hakkai:become_captain');}catch{}
 for(const tag of tags)try{e.addTag(tag);}catch{}
 try{e.nameTag=`${DUELIST_RANKS[Math.max(0,Math.min(2,rank))]}・${DUELIST_ARMS[Math.max(0,Math.min(4,arms))]}`;}catch{}
 return e;
}
