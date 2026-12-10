import {EntityDamageCause,GameMode} from '@minecraft/server';
import {prepareCombatRay} from './combat_wind_ray.js';

// One pending scripted special per expedition, always against one explicitly
// participating player. No terrain writes, summons, status effects or splash.
// Native mob attacks are separate and can still harm nonparticipants.
export const DEPTHS_ATTACKS=Object.freeze([
 Object.freeze({name:'石の衝撃',kind:'stone',particle:'hakkai:depths_stone_warning',range:3.2,radius:2.4,windup:40,damage:4,move:1.5}),
 Object.freeze({name:'回廊の閃光',kind:'line',particle:'hakkai:depths_corridor_warning',range:12,windup:40,damage:6,move:4}),
 Object.freeze({name:'深淵の刻印',kind:'mark',particle:'hakkai:depths_abyss_warning',range:10,radius:1.5,windup:50,damage:8,move:6})
]);
const modes=[GameMode.Survival,GameMode.Adventure];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=p=>p&&['x','y','z'].every(k=>Number.isFinite(p[k]));
const copy=p=>({x:p.x,y:p.y,z:p.z});
const center=p=>({x:p.location.x,y:p.location.y+.9,z:p.location.z});
const head=e=>typeof e.getHeadLocation==='function'?e.getHeadLocation():{x:e.location.x,y:e.location.y+1.4,z:e.location.z};
const vector=(a,b)=>({x:b.x-a.x,y:b.y-a.y,z:b.z-a.z});

function eligible(f,e,p,guard){
 try{return guard()&&e?.isValid&&p?.isValid&&f.enemies.get(e.id)===e&&f.participants.has(p.id)&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&e.dimension.id===f.d.id&&p.dimension.id===f.d.id&&point(e.location)&&point(p.location)&&dist(p.location,f.at)<=24;}
 catch{return false;}
}
function trace(e,p,from,aim,range){
 const beam=prepareCombatRay(e,range,target=>target.id===p.id,from,aim);
 return beam?.target?.id===p.id;
}
function points(c){
 if(c.spec.kind==='line')return Array.from({length:9},(_,i)=>({x:c.origin.x+c.direction.x*c.length*i/8,y:c.origin.y+c.direction.y*c.length*i/8,z:c.origin.z+c.direction.z*c.length*i/8}));
 return Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return {x:c.anchor.x+Math.cos(a)*c.spec.radius,y:c.anchor.y+.18,z:c.anchor.z+Math.sin(a)*c.spec.radius};});
}
function draw(f,c){try{for(const at of points(c)){if(!f.d.isChunkLoaded(at))return false;f.d.spawnParticle(c.spec.particle,at);}return true;}catch{return false;}}
function onLine(c,p){
 const delta=vector(c.origin,center(p)),along=delta.x*c.direction.x+delta.y*c.direction.y+delta.z*c.direction.z;
 const across=Math.hypot(delta.x-c.direction.x*along,delta.y-c.direction.y*along,delta.z-c.direction.z*along);
 return along>=0&&along<=c.length+.1&&across<=.45;
}
function within(c,p){
 return c.spec.kind==='line'?onLine(c,p):horizontal(p.location,c.anchor)<=c.spec.radius&&Math.abs(p.location.y-c.anchor.y)<=1.4;
}
function ready(f,c,guard){
 try{return eligible(f,c.enemy,c.target,guard)&&point(c.enemy.location)&&dist(c.enemy.location,c.enemyAt)<=c.spec.move&&dist(c.enemy.location,c.target.location)<=c.spec.range&&within(c,c.target);}
 catch{return false;}
}
function cancel(state,t){state.cast=undefined;state.next=t+100;}
export function tickDepthsAttack(f,t,party,guard,{notice=()=>{},report=()=>{},damageCause=EntityDamageCause.entityAttack}={}){
 const state=f.attack;if(!state||state.busy||!Number.isSafeInteger(t))return;state.busy=true;
 try{
  if(!guard()){cancel(state,t);return;}
  const c=state.cast;
  if(c){
   if(!eligible(f,c.enemy,c.target,guard)||t<c.started||t>c.due+10||dist(c.enemy.location,c.enemyAt)>c.spec.move){cancel(state,t);return;}
   if(t<c.due){if(t-c.last>=10){if(!draw(f,c)){cancel(state,t);return;}c.last=t;c.pulses++;}return;}
   // Clear first to prevent a synchronous damage callback from firing twice.
   cancel(state,t);if(c.pulses<2||t-c.last>10||!ready(f,c,guard))return;
   const targetAt=copy(c.target.location),enemyAt=copy(c.enemy.location),nowHead=head(c.enemy),aim=vector(nowHead,center(c.target)),range=dist(nowHead,center(c.target));
   if(!point(nowHead)||!point(aim)||!Number.isFinite(range)||range<.01||range>c.spec.range+2)return;
   // The line remains locked to its original path; circular warnings instead
   // follow their marked area. All attacks also require a clear live path.
   // Bystanders and walls block; unloaded or ambiguous rays cancel.
   if(c.spec.kind==='line'&&!trace(c.enemy,c.target,c.origin,c.direction,c.length+.5))return;
   if(!trace(c.enemy,c.target,nowHead,aim,range)||!ready(f,c,guard)||dist(c.target.location,targetAt)>.001||dist(c.enemy.location,enemyAt)>.001)return;
   c.target.applyDamage(c.spec.damage,{cause:damageCause,damagingEntity:c.enemy});return;
  }
  if(t<state.next||!Array.isArray(party)||!party.length)return;
  const spec=DEPTHS_ATTACKS[f.floor];if(!spec)return;
  const candidates=[];
  for(const enemy of f.enemies.values())for(const target of party)try{
   if(!eligible(f,enemy,target,guard)||dist(enemy.location,target.location)>spec.range)continue;
   candidates.push({enemy,target,distance:dist(enemy.location,target.location)});
  }catch{}
  candidates.sort((a,b)=>a.distance-b.distance||String(a.enemy.id).localeCompare(String(b.enemy.id))||String(a.target.id).localeCompare(String(b.target.id)));
  for(const {enemy,target} of candidates){
   const enemyAt=copy(enemy.location),targetAt=copy(target.location),origin=head(enemy),to=center(target);if(!point(origin)||!point(to))continue;const v=vector(origin,to),length=dist(origin,to);if(length<.01||length>spec.range+2)continue;
   const direction={x:v.x/length,y:v.y/length,z:v.z/length};
   if(!trace(enemy,target,origin,direction,length)||!eligible(f,enemy,target,guard)||dist(enemy.location,enemyAt)>.001||dist(target.location,targetAt)>.001)continue;
   const c={spec,enemy,target,origin:copy(origin),direction,length,enemyAt,anchor:copy(spec.kind==='stone'?enemyAt:targetAt),started:t,due:t+spec.windup,last:t,pulses:1};
   if(!within(c,target)||!draw(f,c)||!eligible(f,enemy,target,guard)||dist(enemy.location,enemyAt)>.001||dist(target.location,targetAt)>.001){state.next=t+100;return;}
   state.cast=c;try{notice(target,`§c${spec.name}：予告を見て移動！`,45);}catch{}return;
  }
  state.next=t+40;
 }catch(err){cancel(state,t);report('地下遠征の特殊攻撃',err);}finally{state.busy=false;}
}
