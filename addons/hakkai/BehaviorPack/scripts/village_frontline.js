import {Difficulty,GameMode} from '@minecraft/server';
import {WAR_FACTIONS,warPlan} from './village_war.js';
import {settleMissing,isLive} from './war_missing.js';

// One consented frontline in the world. Territory is a ledger result, not a
// claim, force-loaded chunk, terrain modification or simulated offscreen fight.
const KEY='hakkai:frontline_v1',SERIAL='hakkai:frontline_serial_v1',TAG='hakkai_frontline_enemy';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<30000000);
const realm=id=>/^realm_[0-7]$/.test(id);
export function setupFrontline({world,system,safeNear,otherActive=()=>false,notice=()=>{},report=()=>{}}){
 let battle,spawning=false,warning;
 const battleTag=id=>`hakkai_frontline_${id}`;
 function load(){
  const raw=world.getDynamicProperty(KEY);if(raw===undefined)return;
  const x=JSON.parse(String(raw));
  if(x.v!==1||!Number.isSafeInteger(x.siteId)||x.siteId<1||!['minecraft:overworld',...Array.from({length:8},(_,i)=>`hakkai:realm_${i}`)].includes(x.dimension)||!coord(x.at)||!coord(x.bell)||x.townKey!==`town:${x.dimension}:${x.bell.x}:${x.bell.y}:${x.bell.z}`||dist(x.at,x.bell)<48||dist(x.at,x.bell)>160||!realm(x.a)||!realm(x.b)||x.a===x.b||typeof x.enabled!=='boolean'||!['ready','battle'].includes(x.phase)||!Number.isSafeInteger(x.due)||x.due<0||!Number.isSafeInteger(x.winsA)||x.winsA<0||!Number.isSafeInteger(x.winsB)||x.winsB<0||![null,x.a,x.b].includes(x.owner)||x.phase==='battle'&&(!Number.isSafeInteger(x.battleId)||x.battleId<1))throw Error('invalid frontline record');
  return x;
 }
 const save=x=>world.setDynamicProperty(KEY,x===undefined?undefined:JSON.stringify(x));
 function register(p,t,a,b,at){
  try{
   if(load()||battle||otherActive()||!p?.isValid||!realm(a)||!realm(b)||a===b||!coord(at)||p.dimension.id!==t.d.id||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||dist(p.location,at)>7||dist(t.l,at)<48||dist(t.l,at)>160)return false;
   const d=p.dimension;if(!d.isChunkLoaded(at)||!d.getBlock(at)||d.getPlayers({location:at,maxDistance:4}).some(q=>q.id!==p.id)||d.getEntities({families:['villager'],location:at,maxDistance:16}).length)return false;
   // A point is registered only; no world blocks are placed or changed.
   const previous=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(previous)||previous<0||previous>=Number.MAX_SAFE_INTEGER)return false;const siteId=previous+1;world.setDynamicProperty(SERIAL,siteId);
   save({v:1,siteId,dimension:d.id,bell:{...t.l},townKey:t.key,at:{...at},a,b,phase:'ready',enabled:true,due:Math.max(0,world.getAbsoluteTime())+6000,owner:null,winsA:0,winsB:0});return true;
  }catch(e){report('前線登録',e);return false;}
 }
 function cleanup(x,id){const d=world.getDimension(x.dimension);for(const e of d.getEntities({tags:[TAG,battleTag(id)]}))if(e.isValid)e.remove();}
 function recover(){const x=load();if(!x||x.phase!=='battle'||battle)return;cleanup(x,x.battleId);save({...x,phase:'ready',battleId:undefined});}
 function enable(on,expectedSite){const x=load();if(!x||expectedSite!==undefined&&x.siteId!==expectedSite||on&&battle)return false;warning=undefined;save({...x,enabled:Boolean(on)});if(!on&&battle)end('interrupted');return true;}
 function clear(expectedSite){const x=load();if(!x||expectedSite!==undefined&&x.siteId!==expectedSite||battle||x.phase==='battle')return false;warning=undefined;save(undefined);return true;}
 function announce(d,x,text){try{for(const p of d.getPlayers({location:x.at,maxDistance:48}))if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}
 function onLoad(e){try{if(e?.isValid&&e.hasTag(TAG)&&!spawning&&!battle?.enemies.has(e.id))e.remove();}catch(err){report('前線の残敵',err);}}
 function onDeath({deadEntity}){if(battle?.enemies.has(deadEntity?.id))battle.enemies.delete(deadEntity.id);}
 function spawn(f,t){
  const [type,side]=f.pending[0],offsets=side==='a'?[[-9,0],[-8,-5],[-8,5]]:[[9,0],[8,-5],[8,5]];
  for(const [x,z] of offsets){
   const point={x:f.front.at.x+x,y:f.front.at.y+1,z:f.front.at.z+z};if(!f.d.isChunkLoaded(point))continue;const at=safeNear(f.d,point,3);
   if(!at||!f.d.isChunkLoaded(at)||dist(at,f.front.at)>18||f.d.getPlayers({location:at,maxDistance:5}).length||f.d.getEntities({families:['villager'],location:at,maxDistance:8}).length)continue;
   let e;try{
    spawning=true;e=f.d.spawnEntity(type,at);if(!e?.isValid)throw Error('invalid combatant');e.addTag(TAG);e.addTag(battleTag(f.id));e.triggerEvent('hakkai:frontline');
    f.enemies.set(e.id,{entity:e,side});f.pending.shift();f.next=t+30;return true;
   }catch(err){try{if(e?.isValid)e.remove();}catch{}report('前線の兵士',err);return false;}finally{spawning=false;}
  }return false;
 }
 function start(x,d,t){
  const old=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(old)||old<0||old>=Number.MAX_SAFE_INTEGER)throw Error('invalid frontline serial');const id=old+1;
  world.setDynamicProperty(SERIAL,id);const saved={...x,phase:'battle',battleId:id,due:Math.max(0,world.getAbsoluteTime())+24000};save(saved);
  const a=warPlan(x.a,1).forces[0].slice(0,3),b=warPlan(x.b,1).forces[0].slice(0,3),pending=[];
  for(let i=0;i<3;i++)pending.push([a[i],'a'],[b[i],'b']);
  battle={front:saved,d,id,pending,enemies:new Map(),next:t,deadline:t+7200,emptySince:undefined,failures:0};
  announce(d,x,`§c${WAR_FACTIONS[x.a]}と${WAR_FACTIONS[x.b]}が交戦開始！`);
 }
 function end(outcome){if(!battle||battle.outcome)return;battle.outcome=outcome;announce(battle.d,battle.front,outcome==='interrupted'?'§e前線の戦闘は中断しました。':`§6${WAR_FACTIONS[outcome==='a'?battle.front.a:battle.front.b]}が前線を制圧！`);}
 function finish(){
  const f=battle;if(!f?.outcome)return;
  try{
   cleanup(f.front,f.id);const x=load();
   // A write may succeed and then throw. Recognize the durable result rather
   // than re-awarding control or leaving the server permanently locked.
   if(x?.siteId===f.front.siteId&&x.phase==='ready'&&x.lastBattle===f.id){battle=undefined;return;}
   if(!x||x.siteId!==f.front.siteId||x.phase!=='battle'||x.battleId!==f.id)throw Error('frontline battle changed');
   const won=f.outcome==='a'||f.outcome==='b';save({...x,phase:'ready',battleId:undefined,lastBattle:f.id,...(won?{owner:x[f.outcome],winsA:Math.min(1000000,x.winsA+(f.outcome==='a'?1:0)),winsB:Math.min(1000000,x.winsB+(f.outcome==='b'?1:0))}:{})});battle=undefined;
  }catch(err){report('前線の結果保存',err);}
 }
 function tick(t){
  try{
   if(battle){
    const f=battle;if(f.outcome){finish();return;}const x=load();
    if(!x||x.siteId!==f.front.siteId||x.phase!=='battle'||x.battleId!==f.id||!x.enabled||!f.d.isChunkLoaded(x.at)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=f.deadline){end('interrupted');return;}
    if(!f.d.getPlayers({location:x.at,maxDistance:80}).some(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))){f.emptySince??=t;if(t-f.emptySince>=600){end('interrupted');return;}}else f.emptySince=undefined;
    if(settleMissing(world,f,t,{unwrap:u=>u.entity,rewrap:(u,e)=>({...u,entity:e})})){end('interrupted');return;} // 一時的に読み込み外れの兵は30秒待つ
    if(f.pending.length&&t>=f.next){if(!spawn(f,t)){f.next=t+40;if(++f.failures>=15)end('interrupted');}else f.failures=0;}
    if(!f.pending.length){let a=0,b=0;for(const e of f.enemies.values())if(e.side==='a')a++;else b++;if(!a&&!b)end('interrupted');else if(!a)end('b');else if(!b)end('a');}return;
   }
   const x=load();if(!x){warning=undefined;return;}if(x.phase==='battle'){recover();return;}
   if(!x.enabled||otherActive()||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||world.getAbsoluteTime()<x.due){warning=undefined;return;}
   const d=world.getDimension(x.dimension);if(!d.isChunkLoaded(x.at)||!d.getPlayers({location:x.at,maxDistance:32}).some(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))){warning=undefined;return;}
   if(d.getEntities({families:['villager'],location:x.at,maxDistance:16,closest:1}).length){warning=undefined;return;}
   if(!warning||t-warning.last>200||t<warning.last){warning={start:t,last:t};announce(d,x,`§c60秒後に${WAR_FACTIONS[x.a]}と${WAR_FACTIONS[x.b]}がこの前線で交戦します。戦役画面から停止できます。`);return;}
   warning.last=t;if(t-warning.start<1200)return;warning=undefined;start(x,d,t);
  }catch(err){warning=undefined;report('前線の戦況',err);if(battle)end('interrupted');}
 }
 return {load,register,enable,clear,tick,onDeath,onLoad,isSpawning:()=>spawning,isEnemy:e=>Boolean(battle?.enemies.has(e?.id)),active:()=>Boolean(battle)};
}
