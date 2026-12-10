import {Difficulty,EntityDamageCause,GameMode} from '@minecraft/server';
import {readDarkChallenge} from './dark_challenge.js';

// A tile is dangerous only to a player actively exploring this dimension who
// selected standard or harder. No terrain writes, splash or bystander hits.
// Visual warning must succeed repeatedly; skipped ticks or unknown state fail
// closed. Moving off the marked block cancels the attack.
export function setupDarkHazards({world,generated,session=()=>true,notice=()=>{},report=()=>{}}){
 const states=new Map(),mod=(n,m)=>((n%m)+m)%m;
 function locate(p){
  try{
   if(!p?.isValid||p.typeId!=='minecraft:player'||p.dimension.id!=='hakkai:realm_5'||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||world.getDifficulty()===Difficulty.Peaceful)return;
   const health=p.getComponent?.('minecraft:health');if(health&&health.currentValue<=0)return;
   const raw=p.getDynamicProperty('hakkai:dark_dungeon_session_v1');if(typeof raw!=='string'||!session(p))return;
   const level=readDarkChallenge(p),l=p.location;if(level===0||!l||Math.abs(l.y+35)>.6)return;
   const x=Math.floor(l.x),z=Math.floor(l.z),at={x,y:-36,z};
   if(mod(x,64)!==52||mod(z,64)!==12||Math.hypot(l.x-(x+.5),l.z-(z+.5))>.7||!p.dimension.isChunkLoaded(at)||generated(at)!==true||p.dimension.getBlock(at)?.typeId!=='minecraft:crying_obsidian')return;
   return {p,d:p.dimension,x,z,level,raw};
  }catch{return;}
 }
 function same(a,b){return !!a&&!!b&&a.p===b.p&&a.d===b.d&&a.raw===b.raw&&a.x===b.x&&a.z===b.z&&a.level===b.level;}
 function draw(q){try{
  for(let i=0;i<8;i++){const a=i*Math.PI/4,at={x:q.x+.5+Math.cos(a)*.75,y:-34.82,z:q.z+.5+Math.sin(a)*.75};if(!q.d.isChunkLoaded(at))return false;q.d.spawnParticle('hakkai:depths_abyss_warning',at);}
  return true;
 }catch{return false;}}
 function tick(t){
  if(!Number.isSafeInteger(t))return;
  try{
   const list=world.getAllPlayers?.()??[],seen=new Set();
   for(const p of list.slice(0,64)){
    const q=locate(p);if(!q){states.delete(p.id);continue;}seen.add(p.id);
    let s=states.get(p.id);if(!s){s={next:t};states.set(p.id,s);}
    if(s.cast){
     const c=s.cast;
     if(!same(c.q,q)||t<c.started||t>c.due+10){s.cast=undefined;s.next=t+100;continue;}
     if(t<c.due){if(t-c.last>=10){if(!draw(q)||!same(q,locate(p))){s.cast=undefined;s.next=t+100;continue;}c.last=t;c.pulses++;}continue;}
     // Clear first to prevent synchronous damage callbacks from re-entering.
     s.cast=undefined;s.next=t+100;
     if(c.pulses<2||t-c.last>10||!same(q,locate(p)))continue;
     try{p.applyDamage([0,2,3,4][q.level],{cause:EntityDamageCause.magic});}catch(err){report('闇の遺構の危険',err);}
     continue;
    }
    if(t<s.next)continue;
    if(!draw(q)||!same(q,locate(p))){s.next=t+100;continue;}
    s.cast={q,started:t,due:t+40,last:t,pulses:1};
    try{notice(p,'§c足元の危険な刻印！光の外へ移動！',45);}catch{}
   }
   for(const id of states.keys())if(!seen.has(id))states.delete(id);
  }catch(err){states.clear();report('闇の遺構の危険',err);}
 }
 return {tick};
}
