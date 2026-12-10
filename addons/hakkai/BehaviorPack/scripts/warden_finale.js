import { EntityDamageCause } from '@minecraft/server';
import { launchPlayer } from './boss_impact.js';
import { findKingShadowSpawn } from './king_summon_positions.js';

// 時空の管理者の大技（設計書 §8-1 の代表技）。
// Every technique is announced in chat/title and drawn on the floor before
// it can hurt anyone; only players who received that warning are affected.
// No arena block is placed, broken or replaced (terrain uplift and the fire
// rain are particles + scripted hits). Movement locks use timed effects only,
// so a crash or reload can never leave a player frozen.
export const FINALE=Object.freeze([
 Object.freeze({id:'uplift',name:'地殻隆起',phase:2,warn:30,hint:'地面から岩柱が三方向に走る。光る道から横へ逃げよう'}),
 Object.freeze({id:'summon',name:'守護影召喚',phase:2,warn:40,hint:'八界の守護影が2体現れる（40秒で消える）'}),
 Object.freeze({id:'lightning',name:'天雷',phase:3,warn:40,hint:'本物の雷が落ちる。光の輪から離れよう'}),
 Object.freeze({id:'fixed_laser',name:'裁きの光線',phase:3,warn:40,hint:'防具を無視する固定ダメージの光線。光の線から外れるか、直前のパリィで防ぐ'}),
 Object.freeze({id:'clones',name:'雷影分身',phase:3,warn:40,hint:'4体の分身が光の線に沿って斬りかかる。線の外へ'}),
 Object.freeze({id:'gravity',name:'重力反転',phase:3,warn:40,hint:'10秒間 体が浮く。空中で狙われる弾の輪から動いて避けよう（落下ダメージなし）'}),
 Object.freeze({id:'fire_rain',name:'劫火百雨',phase:4,warn:40,hint:'炎の雨が100発降る。床の光る印の上から離れ続けよう'}),
 Object.freeze({id:'time_stop',name:'時間停止',phase:4,warn:50,hint:'3秒間 時が止まり動けない。止まっている間に刃が並ぶ。解除後すぐにその場を離れよう'}),
 Object.freeze({id:'omni_laser',name:'全方位光線',phase:4,warn:40,hint:'12本の光線が時計回りに回る。光線の間に入り、回る方向へ歩こう'}),
 Object.freeze({id:'parry_ult',name:'終刻・絶対審判',phase:4,warn:60,hint:'回避もガードも効かない。合図の直前にしゃがみを離してパリィ！ 成功で管理者が10秒止まる'}),
 Object.freeze({id:'share_star',name:'分かち星',phase:1,coop:true,warn:60,hint:'2人以上専用。光の輪に入った全員でダメージを分け合う。仲間と集まろう'})
]);
export const FINALE_ANIMATION=Object.freeze({uplift:'warden_slam',summon:'warden_transform',lightning:'warden_thunder_cast',fixed_laser:'warden_thunder_cast',clones:'warden_thunder_cast',gravity:'warden_sky_cast',fire_rain:'warden_moon_cast',time_stop:'warden_warning',omni_laser:'warden_sky_cast',parry_ult:'warden_slash',share_star:'warden_moon_cast'});
export const FINALE_DAMAGE=Object.freeze({uplift:24,lightning:18,fixed_laser:12,clones:24,gravity:16,fire_rain:10,time_stop:30,omni_laser:18,parry_ult:40,share_star:60});
export const FINALE_FIRST=400,FINALE_GAP=360,FIRE_DROPS=100,TIME_STOP_TICKS=60,GRAVITY_TICKS=200,PARRY_STOP=200;
// Pool for a form; the co-op technique needs at least two fighters.
export function finalePool(phase,players=1){return FINALE.filter(f=>phase>=f.phase&&(!f.coop||players>=2));}
// Least recently used first, ties broken by table order.
export function pickFinale(pool,used=new Map()){
 let best;for(const f of pool){const u=used.get(f.id)??-1;if(!best||u<(used.get(best.id)??-1))best=f;}return best;
}
// Distance from point p to the segment a→a+dir*len, horizontally.
export function segmentDistance(p,a,dir,len){
 const dx=p.x-a.x,dz=p.z-a.z,along=dx*dir.x+dz*dir.z;
 if(along<0||along>len)return Infinity;
 return Math.abs(-dx*dir.z+dz*dir.x);
}
const unit=(dx,dz)=>{const n=Math.hypot(dx,dz);return n>.001?{x:dx/n,z:dz/n}:{x:1,z:0};};
export function setupWardenFinale({world,system,dimensionId,valid,isEvading=()=>false,tryParry=()=>false,isGuarding=()=>false,gate,allowSummon=()=>true,onParried=()=>{},report=()=>{},random=Math.random}){
 const runs=new Map(),memory=new Map();
 const particle=(d,id,l)=>{try{d.spawnParticle(id,l);}catch{}};
 const people=run=>{try{return world.getAllPlayers().filter(p=>run.warned.includes(p.id)&&valid(p)&&p.dimension.id===dimensionId);}catch{return [];}};
 function ring(d,c,r,id='hakkai:warning_marker',n=Math.max(8,Math.min(40,Math.ceil(r*5)))){for(let i=0;i<n;i++){const a=i*2*Math.PI/n;particle(d,id,{x:c.x+Math.cos(a)*r,y:c.y+.15,z:c.z+Math.sin(a)*r});}}
 function line(d,a,dir,len,id='hakkai:warning_marker',step=1.2,y=.15){for(let k=0;k<=len;k+=step)particle(d,id,{x:a.x+dir.x*k,y:a.y+y,z:a.z+dir.z*k});}
 function strike(run,e,p,amount,t,{tier,effect,fixed=false,parry=true,evade=true,from}={}){
  try{
   if(!valid(p)||!e.isValid)return false;
   if(evade&&isEvading(p))return false;
   if(parry&&tryParry(p,e))return 'parry';
   if(gate&&!gate.allows(e,p,run.phase,t))return false;
   let ok=false;
   if(fixed){
    const h=p.getComponent('minecraft:health');
    if(h&&Number.isFinite(h.currentValue)&&h.currentValue>amount+.5){h.setCurrentValue(h.currentValue-amount);ok=true;try{p.playSound('game.player.hurt',{volume:.6});}catch{}}
    else ok=Boolean(p.applyDamage(amount,{cause:EntityDamageCause.magic,damagingEntity:e}));
   }else ok=Boolean(p.applyDamage(amount,{cause:evade?EntityDamageCause.entityAttack:EntityDamageCause.magic,damagingEntity:e}));
   if(!ok)return false;
   gate?.record(e,p,run.phase,t);
   if(effect)try{p.addEffect(effect,60,{amplifier:0,showParticles:false});}catch{}
   if(tier)launchPlayer(p,from??e.location,tier,{guarding:isGuarding(p)});
   return true;
  }catch(err){report('管理者の大技',err);return false;}
 }
 function announce(e,f,players){
  const warned=[];
  for(const p of players)try{
   p.sendMessage(`§6§l${f.name}§r §e${f.hint}（約${Math.round(f.warn/20*10)/10}秒）`);
   try{p.onScreenDisplay.setTitle(`§6${f.name}`,{fadeInDuration:2,stayDuration:Math.max(20,f.warn-10),fadeOutDuration:6,subtitle:'§e予告を見て備えよう'});}catch{}
   try{p.playSound('mob.wither.spawn',{volume:.25,pitch:1.6});}catch{}
   warned.push(p.id);
  }catch{}
  return warned;
 }
 // ---- techniques: each has prepare (at start), and step(t) returning done.
 const TECH={
  uplift:{prepare(run,e,players){run.lanes=players.slice(0,3).map(p=>({o:{...e.location},dir:unit(p.location.x-e.location.x,p.location.z-e.location.z),hit:new Set()}));
    while(run.lanes.length<3){const a=random()*Math.PI*2;run.lanes.push({o:{...e.location},dir:{x:Math.cos(a),z:Math.sin(a)},hit:new Set()});}},
   step(run,e,t){const d=e.dimension,k=t-run.fire;
    if(k<0){if((t-run.start)%10===0)for(const l of run.lanes)line(d,l.o,l.dir,18);return false;}
    const r=Math.min(18,k*.9);
    for(const l of run.lanes){const at={x:l.o.x+l.dir.x*r,y:l.o.y,z:l.o.z+l.dir.z*r};for(let h=0;h<3;h++)particle(d,h?'hakkai:warden_earth':'hakkai:warden_front_earth',{x:at.x,y:at.y+h*.7,z:at.z});
     for(const p of people(run))if(!l.hit.has(p.id)&&Math.abs(p.location.y-at.y)<2.5&&segmentDistance(p.location,l.o,l.dir,r)<1.1&&Math.hypot(p.location.x-at.x,p.location.z-at.z)<1.6){
      l.hit.add(p.id);if(strike(run,e,p,FINALE_DAMAGE.uplift,t,{effect:'slowness'})===true)try{p.applyKnockback({x:0,z:0},.9);}catch{}}}
    return r>=18;}},
  summon:{prepare(run,e){run.at={...e.location};},
   step(run,e,t){const d=e.dimension;if(t<run.fire){if((t-run.start)%10===0){ring(d,run.at,5,'hakkai:warden_time');}return false;}
    if(!allowSummon()){return true;}
    let nearby=0;try{nearby=d.getEntities({families:['hakkai_king_guardian'],location:run.at,maxDistance:40}).length;}catch{return true;}
    const reserved=[];for(let i=0;i<2&&nearby+i<3;i++){const realm=Math.floor(random()*8);
     const at=findKingShadowSpawn(d,run.at,random()*Math.PI*2+i*Math.PI,{width:1.2,height:1.6},reserved);if(!at)continue;reserved.push(at);
     try{const m=d.spawnEntity(`hakkai:king_guardian_${realm}`,at,{initialPersistence:false});try{m.setDynamicProperty('hakkai:warden_owner',e.id);}catch{}ring(d,at,1.5,'hakkai:warden_time');}catch(err){report('守護影召喚',err);}}
    return true;}},
  lightning:{prepare(run,e,players){run.points=[];for(const p of players)run.points.push({...p.location});
    while(run.points.length<6){const a=random()*Math.PI*2,r=3+random()*9;run.points.push({x:e.location.x+Math.cos(a)*r,y:e.location.y,z:e.location.z+Math.sin(a)*r});}},
   step(run,e,t){const d=e.dimension;
    if(t<run.fire){if((t-run.start)%8===0)for(const c of run.points)ring(d,c,3,'hakkai:warden_thunder',14);return false;}
    for(const c of run.points){try{d.spawnEntity('minecraft:lightning_bolt',c);}catch{}particle(d,'hakkai:warden_front_thunder',{x:c.x,y:c.y+1,z:c.z});}
    for(const p of people(run))if(run.points.some(c=>Math.hypot(p.location.x-c.x,p.location.z-c.z)<=3&&Math.abs(p.location.y-c.y)<4))strike(run,e,p,FINALE_DAMAGE.lightning,t,{effect:'weakness'});
    return true;}},
  fixed_laser:{prepare(run,e,players){const p=players[0];run.o={...e.location};run.dir=unit(p.location.x-e.location.x,p.location.z-e.location.z);},
   step(run,e,t){const d=e.dimension;
    if(t<run.fire){if((t-run.start)%6===0)line(d,run.o,run.dir,26,'hakkai:warden_moon',.9,1);return false;}
    line(d,run.o,run.dir,26,'hakkai:warden_front_moon',.6,1);
    for(const p of people(run))if(Math.abs(p.location.y-run.o.y)<3&&segmentDistance(p.location,run.o,run.dir,26)<1)strike(run,e,p,FINALE_DAMAGE.fixed_laser,t,{fixed:true,evade:false});
    return true;}},
  clones:{prepare(run,e,players){const target=players[0].location,base=random()*Math.PI*2;run.target={...target};
    run.points=[0,1,2,3].map(i=>({x:target.x+Math.cos(base+i*Math.PI/2)*9,y:target.y,z:target.z+Math.sin(base+i*Math.PI/2)*9}));
    run.real=Math.floor(random()*4);try{e.teleport(run.points[run.real],{facingLocation:target});}catch{}},
   step(run,e,t){const d=e.dimension;
    if(t<run.fire){if((t-run.start)%6===0)for(const c of run.points){for(let h=0;h<5;h++)particle(d,'hakkai:warden_thunder',{x:c.x,y:c.y+h*.55,z:c.z});line(d,c,unit(run.target.x-c.x,run.target.z-c.z),18);}return false;}
    const hit=new Set();
    for(const c of run.points){const dir=unit(run.target.x-c.x,run.target.z-c.z);line(d,c,dir,18,'hakkai:warden_front_thunder',.7,1);
     for(const p of people(run))if(!hit.has(p.id)&&Math.abs(p.location.y-c.y)<3&&segmentDistance(p.location,c,dir,18)<1.1){hit.add(p.id);strike(run,e,p,FINALE_DAMAGE.clones,t,{effect:'weakness',tier:'heavy',from:c});}}
    return true;}},
  gravity:{prepare(run,e,players){run.next=run.fire;run.shots=[];},
   step(run,e,t){const d=e.dimension,k=t-run.fire;
    if(k<0){if((t-run.start)%10===0)for(const p of people(run))ring(d,p.location,1.4,'hakkai:warden_sky',10);return false;}
    if(k===0||k===70||k===140)for(const p of people(run)){try{p.addEffect('levitation',40,{amplifier:1,showParticles:true});}catch{}}
    if(k===40||k===110||k===180)for(const p of people(run)){try{p.addEffect('slow_falling',k===180?160:40,{amplifier:0,showParticles:false});}catch{}}
    if(k<GRAVITY_TICKS-30&&k%30===10)for(const p of people(run)){const c={...p.location};run.shots.push({c,at:t+20});ring(d,c,1.6,'hakkai:warden_front_sky',12);}
    for(const s of run.shots)if(s.at===t){particle(d,'hakkai:wind_burst',s.c);for(const p of people(run))if(Math.hypot(p.location.x-s.c.x,p.location.y-s.c.y,p.location.z-s.c.z)<=1.6)strike(run,e,p,FINALE_DAMAGE.gravity,t);}
    run.shots=run.shots.filter(s=>s.at>t);
    return k>=GRAVITY_TICKS&&!run.shots.length;},
   cancel(run){for(const p of people(run)){try{p.removeEffect?.('levitation');}catch{}try{p.addEffect('slow_falling',160,{amplifier:0,showParticles:false});}catch{}}}},
  fire_rain:{prepare(run,e,players){run.drops=[];const c=e.location;
    for(let i=0;i<FIRE_DROPS;i++){const p=players[i%players.length];const near=i%5<3&&p,a=random()*Math.PI*2,r=near?random()*6:2+random()*14,o=near?p.location:c;
     run.drops.push({x:o.x+Math.cos(a)*r,y:o.y,z:o.z+Math.sin(a)*r,land:run.fire+Math.floor(i*100/FIRE_DROPS)});}
    run.lastHit=new Map();},
   step(run,e,t){const d=e.dimension;
    for(const f of run.drops){
     if(t===f.land-20||t===f.land-10)ring(d,f,1.5,'hakkai:warden_hellfire',8);
     else if(t>f.land-10&&t<f.land)particle(d,'hakkai:warden_hellfire',{x:f.x,y:f.y+(f.land-t)*1.2,z:f.z});
     else if(t===f.land){particle(d,'hakkai:warden_front_time',{x:f.x,y:f.y+.2,z:f.z});
      for(const p of people(run))if(Math.hypot(p.location.x-f.x,p.location.z-f.z)<=1.6&&Math.abs(p.location.y-f.y)<3&&t-(run.lastHit.get(p.id)??-99)>=10){
       run.lastHit.set(p.id,t);if(strike(run,e,p,FINALE_DAMAGE.fire_rain,t,{parry:false})===true)try{p.setOnFire(2,true);}catch{}}}
    }
    return t>run.drops[run.drops.length-1].land;}},
  time_stop:{prepare(run,e){run.knives=new Map();},
   step(run,e,t){const d=e.dimension,k=t-run.fire;
    if(k<0){if((t-run.start)%10===0)ring(d,e.location,16,'hakkai:warden_time',48);return false;}
    if(k===0)for(const p of people(run)){
     try{p.addEffect('slowness',TIME_STOP_TICKS,{amplifier:10,showParticles:false});p.addEffect('mining_fatigue',TIME_STOP_TICKS,{amplifier:2,showParticles:false});}catch{}
     try{p.onScreenDisplay.setTitle('§7時よ、止まれ',{fadeInDuration:0,stayDuration:TIME_STOP_TICKS,fadeOutDuration:4,subtitle:'§e解除と同時に刃が飛ぶ。すぐ動け'});}catch{}
     run.knives.set(p.id,{...p.location});}
    if(k>=0&&k<TIME_STOP_TICKS&&k%6===0)for(const c of run.knives.values())for(let i=0;i<6;i++){const a=i*Math.PI/3;particle(d,'hakkai:warden_time',{x:c.x+Math.cos(a)*4,y:c.y+1.2,z:c.z+Math.sin(a)*4});if(k%12===0)line(d,{x:c.x+Math.cos(a)*4,y:c.y,z:c.z+Math.sin(a)*4},{x:-Math.cos(a),z:-Math.sin(a)},4,'hakkai:warning_marker',1,1.2);}
    if(k===TIME_STOP_TICKS)for(const p of people(run)){try{p.removeEffect?.('slowness');p.removeEffect?.('mining_fatigue');}catch{}try{p.playSound('random.glass',{volume:.6,pitch:.6});}catch{}}
    if(k===TIME_STOP_TICKS+15){
     for(const [id,c] of run.knives){ring(d,c,1.3,'hakkai:warden_front_time',12);
      for(const p of people(run))if(p.id===id&&Math.hypot(p.location.x-c.x,p.location.z-c.z)<1.3&&Math.abs(p.location.y-c.y)<2.5)strike(run,e,p,FINALE_DAMAGE.time_stop,t,{tier:'heavy',from:c});}
     return true;}
    return false;},
   cancel(run){for(const p of people(run))try{p.removeEffect?.('slowness');p.removeEffect?.('mining_fatigue');}catch{}}},
  omni_laser:{prepare(run,e){run.o={...e.location};run.base=random()*Math.PI*2;run.lastHit=new Map();},
   step(run,e,t){const d=e.dimension,k=t-run.fire,beams=12,len=22;
    const angle=run.base+(k>0?k*Math.PI/180*.8:0);
    if(k<0){if((t-run.start)%8===0)for(let i=0;i<beams;i++){const a=run.base+i*2*Math.PI/beams;line(d,run.o,{x:Math.cos(a),z:Math.sin(a)},len,'hakkai:warden_sky',1.5,1);}return false;}
    for(let i=0;i<beams;i++){const a=angle+i*2*Math.PI/beams,dir={x:Math.cos(a),z:Math.sin(a)};if(k%2===0)line(d,run.o,dir,len,'hakkai:warden_front_sky',1.4,1);
     for(const p of people(run))if(Math.abs(p.location.y-run.o.y)<2.5&&segmentDistance(p.location,run.o,dir,len)<.9&&Math.hypot(p.location.x-run.o.x,p.location.z-run.o.z)>1&&t-(run.lastHit.get(p.id)??-99)>=10){run.lastHit.set(p.id,t);strike(run,e,p,FINALE_DAMAGE.omni_laser,t,{parry:false});}}
    return k>=50;}},
  parry_ult:{prepare(run,e){run.o={...e.location};},
   step(run,e,t){const d=e.dimension,k=t-run.fire;
    if(k<0){if((t-run.start)%10===0){ring(d,run.o,8,'hakkai:warden_front_time',40);ring(d,run.o,16,'hakkai:warden_moon',48);}
     if(k===-10)for(const p of people(run))try{p.onScreenDisplay.setTitle('§c§l今だ！ パリィ',{fadeInDuration:0,stayDuration:10,fadeOutDuration:4});p.playSound('note.pling',{volume:.8,pitch:2});}catch{}
     return false;}
    let parried=false;
    for(const p of people(run)){const r=strike(run,e,p,FINALE_DAMAGE.parry_ult,t,{tier:'finisher',evade:false,effect:'blindness'});if(r==='parry')parried=true;}
    for(let i=0;i<3;i++)ring(d,run.o,4+i*5,'hakkai:warden_front_time',40);
    if(parried){try{onParried(e,t);}catch(err){report('絶対審判のパリィ',err);}for(const p of people(run))try{p.sendMessage('§b§lパリィ成功！ 時空の管理者は10秒間 動けない');}catch{}}
    return true;}},
  share_star:{prepare(run,e,players){run.c={...players[0].location};},
   step(run,e,t){const d=e.dimension;
    if(t<run.fire){if((t-run.start)%8===0){ring(d,run.c,3,'hakkai:warden_moon',24);for(let h=0;h<4;h++)particle(d,'hakkai:warden_moon',{x:run.c.x,y:run.c.y+6-h*1.4,z:run.c.z});}return false;}
    const inside=people(run).filter(p=>Math.hypot(p.location.x-run.c.x,p.location.z-run.c.z)<=3&&Math.abs(p.location.y-run.c.y)<3);
    particle(d,'hakkai:warden_front_moon',{x:run.c.x,y:run.c.y+.5,z:run.c.z});
    if(inside.length){const each=FINALE_DAMAGE.share_star/inside.length;for(const p of inside){strike(run,e,p,each,t,{parry:false});try{p.sendMessage(`§d分かち星：${inside.length}人で受けた（1人 ${Math.round(each)}）`);}catch{}}}
    return true;}}
 };
 function begin(e,s,phase,t,participants,forced){
  const pool=finalePool(phase,participants.length);if(!pool.length)return false;
  let used=memory.get(e.id);if(!used){used=new Map();memory.set(e.id,used);}
  const f=forced?pool.find(x=>x.id===forced):pickFinale(pool,used);if(!f)return false;
  if(f.id==='summon'&&!allowSummon()){used.set(f.id,t);return false;}
  const warned=announce(e,f,participants);if(!warned.length)return false;
  const players=participants.filter(p=>warned.includes(p.id));
  const run={id:f.id,f,phase,start:t,fire:t+f.warn,warned};
  try{TECH[f.id].prepare(run,e,players);}catch(err){report('管理者の大技の準備',err);return false;}
  used.set(f.id,t);runs.set(e.id,run);
  try{e.playAnimation(`animation.hakkai.${FINALE_ANIMATION[f.id]??'warden_warning'}`,{blendOutTime:.12,stopExpression:'query.any_animation_finished'});}catch{}
  return true;
 }
 // Returns true while a technique owns the boss (normal attacks wait).
 function tick(e,s,phase,t,participants,{idle=true}={}){
  const run=runs.get(e.id);
  if(run){
   let done=true;try{done=TECH[run.id].step(run,e,t);}catch(err){report('管理者の大技',err);}
   if(done||t-run.start>400){runs.delete(e.id);s.nextFinaleAt=t+FINALE_GAP;s.nextAt=Math.max(s.nextAt??0,t+30);return false;}
   return true;
  }
  if(s.finaleFrom===undefined)s.finaleFrom=t;
  if(!idle||!participants.length||t-s.finaleFrom<FINALE_FIRST||t<(s.nextFinaleAt??0))return false;
  if(!begin(e,s,phase,t,participants)){s.nextFinaleAt=t+60;return false;}
  return true;
 }
 // Start a named technique now (tests and scripted moments).
 function force(e,s,id,phase,t,participants){if(runs.has(e?.id))return false;return begin(e,s,phase,t,participants,id);}
 function cancel(e){const run=runs.get(e?.id);if(!run)return;runs.delete(e.id);try{TECH[run.id].cancel?.(run);}catch{}}
 function active(e){return runs.get(e?.id)?.id;}
 function onDeath(e){cancel(e);memory.delete(e?.id);
  try{for(const m of e.dimension.getEntities({families:['hakkai_king_guardian'],location:e.location,maxDistance:96}))try{if(m.getDynamicProperty('hakkai:warden_owner')===e.id)m.remove();}catch{}}catch{}}
 function forget(id){runs.delete(id);memory.delete(id);}
 return {tick,force,cancel,active,onDeath,forget};
}
