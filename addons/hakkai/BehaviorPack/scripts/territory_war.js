import {Difficulty,GameMode} from '@minecraft/server';
import {WAR_FACTIONS} from './village_war.js';
import {settleMissing,isLive} from './war_missing.js';

// A single, opt-in, persisted strategic map. Ownership is game data, never a
// protection claim or a terrain edit. Battles only happen near a real player.
const KEY='hakkai:territory_war_v1',SERIAL='hakkai:territory_war_serial_v1',TAG='hakkai_territory_enemy';
export const TERRITORY_SIDE=5,TERRITORY_SIZE=96,TERRITORY_COUNT=25;
// Armies holding many sectors industrialize and build war ships (war_fleet.js).
export const territoryIndustry=sectors=>sectors>=12?3:sectors>=8?2:0;
export const TERRITORY_STATS=Object.freeze({soldier:Object.freeze({health:380,attack:16}),captain:Object.freeze({health:650,attack:22})});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<29999750);
const cleared=p=>{try{return !!p?.isValid&&Number(p.getDynamicProperty('hakkai:time_warden_clear'))>=1;}catch{return false;}};
const realm=id=>/^realm_[0-7]$/.test(id);
const supported=id=>id==='minecraft:overworld'||/^hakkai:realm_[0-7]$/.test(id);
function hash(text){let h=2166136261;for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function prng(seed){let x=seed>>>0||0x6d2b79f5;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function shuffle(values,rand){const a=values.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function initialTerritories(seed){
 const rand=prng(seed),factions=shuffle(Array.from({length:8},(_,i)=>`realm_${i}`),rand).slice(0,4),sites=shuffle(Array.from({length:25},(_,i)=>i),rand).slice(0,4);
 const owners=Array.from({length:25},(_,i)=>{const x=i%5,z=Math.floor(i/5);let best=Infinity,owner=0;for(let k=0;k<4;k++){const dx=x-sites[k]%5,dz=z-Math.floor(sites[k]/5),d=dx*dx+dz*dz;if(d<best){best=d;owner=k;}}return owner;});
 return {factions,owners,sites};
}
export function territoryAt(map,at){
 if(!map||!at||![at.x,at.z].every(Number.isFinite))return -1;
 const side=map.side??TERRITORY_SIDE;if(![5,21].includes(side))return -1;
 const x=Math.floor((at.x-map.bell.x+TERRITORY_SIZE*side/2)/TERRITORY_SIZE),z=Math.floor((at.z-map.bell.z+TERRITORY_SIZE*side/2)/TERRITORY_SIZE);
 return x>=0&&x<side&&z>=0&&z<side?z*side+x:-1;
}
export function territoryCenter(map,i){const side=map.side??TERRITORY_SIDE;if(![5,21].includes(side)||!Number.isInteger(i)||i<0||i>=side*side)throw Error('invalid sector');const mid=(side-1)/2;return {x:map.bell.x+(i%side-mid)*TERRITORY_SIZE,z:map.bell.z+(Math.floor(i/side)-mid)*TERRITORY_SIZE};}
export function bordering(map,index){
 const side=map.side??TERRITORY_SIDE;if(![5,21].includes(side)||!Number.isInteger(index)||index<0||index>=side*side)return [];const x=index%side,z=Math.floor(index/side),out=[];
 for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){const xx=x+dx,zz=z+dz;if(xx>=0&&xx<side&&zz>=0&&zz<side){const n=zz*side+xx;if(map.owners[n]!==map.owners[index])out.push(n);}}
 return out;
}
export function territorySummary(m){
 const counts=m.factions.map((f,i)=>`${i+1}:${WAR_FACTIONS[f]} ${m.owners.filter(x=>x===i).length}区画`),rows=[];
 for(let z=0;z<5;z++)rows.push(m.owners.slice(z*5,z*5+5).map((n,x)=>z===2&&x===2?`[${n+1}]`:` ${n+1} `).join(''));
 return `${counts.join('\n')}\n\n北 ↑\n${rows.join('\n')}\n[ ] は村の鐘のある区画。1区画は96×96ブロック。`;
}
// fleet(): optional war-fleet hooks {deckSpot(battleId,side),enlist(entity,ship)}.
export function setupTerritoryWar({world,system,safeNear,otherActive=()=>false,notice=()=>{},report=()=>{},random=Math.random,fleet}){
 let battle,spawning=false,warning;
 const fl=()=>{try{return typeof fleet==='function'?fleet():fleet;}catch{return undefined;}};
 const tag=id=>`hakkai_territory_${id}`;
 function load(){
  const raw=world.getDynamicProperty(KEY);if(raw===undefined)return;const m=JSON.parse(String(raw));
  if(!m||m.v!==1||!Number.isSafeInteger(m.siteId)||m.siteId<1||!supported(m.dimension)||!coord(m.bell)||m.townKey!==`town:${m.dimension}:${m.bell.x}:${m.bell.y}:${m.bell.z}`||!Array.isArray(m.factions)||m.factions.length!==4||new Set(m.factions).size!==4||!m.factions.every(realm)||!Array.isArray(m.owners)||m.owners.length!==25||!m.owners.every(i=>Number.isInteger(i)&&i>=0&&i<4)||typeof m.enabled!=='boolean'||!['ready','battle'].includes(m.phase)||!Number.isSafeInteger(m.due)||m.due<0||m.phase==='battle'&&(!Number.isSafeInteger(m.battleId)||m.battleId<1))throw Error('invalid territory map');
  return m;
 }
 const save=m=>world.setDynamicProperty(KEY,m===undefined?undefined:JSON.stringify(m));
 function create(p,t){
  try{
   if(load()||battle||otherActive()||!cleared(p)||!coord(t.l)||p.dimension.id!==t.d.id||!supported(t.d.id)||dist(p.location,t.l)>=24||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))return false;
   const old=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(old)||old<0||old>=Number.MAX_SAFE_INTEGER)return false;
   const n=random();if(!Number.isFinite(n)||n<0||n>=1)return false;const siteId=old+1;world.setDynamicProperty(SERIAL,siteId);
   let seed;try{seed=String(world.seed??'');}catch{seed='';}
   const h=hash(`${seed}:${t.key}:${Math.floor(n*4294967296)}`),plan=initialTerritories(h);
   save({v:1,siteId,dimension:t.d.id,bell:{...t.l},townKey:t.key,factions:plan.factions,owners:plan.owners,seed:h,phase:'ready',enabled:true,due:Math.max(0,world.getAbsoluteTime())+6000,history:[]});return true;
  }catch(err){report('領土戦の作成',err);return false;}
 }
 function cleanup(m,id){const d=world.getDimension(m.dimension);for(const e of d.getEntities({tags:[TAG,tag(id)]}))if(e.isValid)e.remove();}
 function recover(){const m=load();if(!m||m.phase!=='battle'||battle)return;cleanup(m,m.battleId);save({...m,phase:'ready',battleId:undefined});}
 function enable(on,id,p){const m=load();if(!m||id!==undefined&&m.siteId!==id||on&&(battle||!cleared(p)))return false;warning=undefined;save({...m,enabled:Boolean(on)});if(!on&&battle)end('interrupted');return true;}
 function clear(id){const m=load();if(!m||id!==undefined&&m.siteId!==id||battle||m.phase==='battle'||m.enabled)return false;warning=undefined;save(undefined);return true;}
 function announce(d,at,text){try{for(const p of d.getPlayers({location:at,maxDistance:64}))if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}
 function onLoad(e){try{if(e?.isValid&&e.hasTag(TAG)&&!spawning&&!battle?.enemies.has(e.id))e.remove();}catch(err){report('領土戦の残敵',err);}}
 function onDeath({deadEntity}){if(battle?.enemies.has(deadEntity?.id))battle.enemies.delete(deadEntity.id);}
 function spawn(f,t){
  const [type,side,captain]=f.pending[0],offsets=side==='a'?[[-10,0],[-9,-5],[-9,5]]:[[10,0],[9,-5],[9,5]];
  // Soldiers (not captains) may board their army's warship deck.
  let deck;if(!captain)try{deck=fl()?.deckSpot?.(`tw${f.id}`,side);}catch{deck=undefined;}
  for(const [x,z,ship] of [...(deck?[[deck.location.x-f.at.x,deck.location.z-f.at.z,deck]]:[]),...offsets]){const q={x:f.at.x+x,y:f.at.y,z:f.at.z+z};if(!f.d.isChunkLoaded(q))continue;const at=ship?ship.location:safeNear(f.d,q,3);
   if(!at||!f.d.isChunkLoaded(at)||!ship&&dist(at,f.at)>20||f.d.getPlayers({location:at,maxDistance:5}).length||f.d.getEntities({families:['villager'],location:at,maxDistance:8}).length)continue;
   let e;try{spawning=true;e=f.d.spawnEntity(type,at);if(!e?.isValid)throw Error('invalid territory soldier');e.addTag(TAG);e.addTag(tag(f.id));e.triggerEvent('hakkai:frontline');e.triggerEvent(captain?'hakkai:territory_captain':'hakkai:territory_soldier');if(captain)e.nameTag=`§4${WAR_FACTIONS[side==='a'?f.attacker:f.defender]}・隊長`;if(ship)try{fl()?.enlist?.(e,ship.ship);}catch{}f.enemies.set(e.id,{entity:e,side});f.pending.shift();f.next=t+30;return true;}catch(err){try{if(e?.isValid)e.remove();}catch{}report('領土戦の兵士',err);return false;}finally{spawning=false;}
  }return false;
 }
 function start(m,d,index,neighbour,at,t){
  const old=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(old)||old<0||old>=Number.MAX_SAFE_INTEGER)throw Error('invalid territory serial');const id=old+1;world.setDynamicProperty(SERIAL,id);
  const attacker=m.factions[m.owners[neighbour]],defender=m.factions[m.owners[index]],saved={...m,phase:'battle',battleId:id,due:Math.max(0,world.getAbsoluteTime())+24000};save(saved);
  const a=Number(attacker.slice(-1)),b=Number(defender.slice(-1)),pending=[];for(let i=0;i<5;i++){const n=[0,1,2,0,2][i];pending.push([`hakkai:foe_${a}_${n}`,'a',i===4],[`hakkai:foe_${b}_${n}`,'b',i===4]);}
  battle={map:saved,d,id,index,neighbour,attacker,defender,at:{...at},pending,enemies:new Map(),next:t,deadline:t+12000,emptySince:undefined,failures:0};
  announce(d,at,`§4領土戦開始！ ${WAR_FACTIONS[attacker]}が${WAR_FACTIONS[defender]}の区画へ侵攻！`);
 }
 function end(outcome){if(!battle||battle.outcome)return;battle.outcome=outcome;announce(battle.d,battle.at,outcome==='interrupted'?'§e領土戦は中断。領土の変更はありません。':`§6${WAR_FACTIONS[outcome==='a'?battle.attacker:battle.defender]}が領土戦に勝利！`);}
 function finish(){
  const f=battle;if(!f?.outcome)return;
  try{cleanup(f.map,f.id);const m=load();if(m?.siteId===f.map.siteId&&m.phase==='ready'&&m.lastBattle===f.id){battle=undefined;return;}
   if(!m||m.siteId!==f.map.siteId||m.phase!=='battle'||m.battleId!==f.id)throw Error('territory battle record changed');
   const owners=m.owners.slice();if(f.outcome==='a')owners[f.index]=owners[f.neighbour];
   const history=Array.isArray(m.history)?m.history.filter(x=>x&&Number.isSafeInteger(x.id)).slice(-9):[];
   if(f.outcome!=='interrupted')history.push({id:f.id,index:f.index,attacker:f.attacker,defender:f.defender,winner:f.outcome==='a'?f.attacker:f.defender});
   save({...m,phase:'ready',battleId:undefined,lastBattle:f.id,owners,history});battle=undefined;
  }catch(err){report('領土戦結果の保存',err);}
 }
 function candidates(m){
  const d=world.getDimension(m.dimension),out=[];
  for(const p of world.getAllPlayers())try{
   if(!cleared(p)||p.dimension.id!==m.dimension||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))continue;
   const index=territoryAt(m,p.location);if(index<0)continue;const borders=bordering(m,index);if(!borders.length)continue;
   const at={x:Math.floor(p.location.x),y:Math.floor(p.location.y),z:Math.floor(p.location.z)};
   if(world.getAllPlayers().some(q=>q.isValid&&q.dimension.id===m.dimension&&!cleared(q)&&dist(q.location,at)<80)||!d.isChunkLoaded(at)||dist(at,m.bell)<32||d.getEntities({families:['villager'],location:at,maxDistance:24,closest:1}).length)continue;
   out.push({p,index,borders,at});
  }catch{}
  return out.sort((a,b)=>String(a.p.id).localeCompare(String(b.p.id)));
 }
 function tick(t){
  try{
   if(battle){const f=battle;if(f.outcome){finish();return;}const m=load();
    if(settleMissing(world,f,t,{unwrap:u=>u.entity,rewrap:(u,e)=>({...u,entity:e})})){end('interrupted');return;} // 一時的に読み込み外れの兵は30秒待つ
    if(!m||m.siteId!==f.map.siteId||m.phase!=='battle'||m.battleId!==f.id||!m.enabled||!f.d.isChunkLoaded(f.at)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=f.deadline||world.getAllPlayers().some(p=>p.isValid&&p.dimension.id===f.map.dimension&&!cleared(p)&&[f.at,...Array.from(f.enemies.values()).filter(v=>isLive(v.entity)).map(v=>v.entity.location)].some(at=>dist(p.location,at)<80))){end('interrupted');return;}
    if(!f.d.getPlayers({location:f.at,maxDistance:80}).some(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))){f.emptySince??=t;if(t-f.emptySince>=600){end('interrupted');return;}}else f.emptySince=undefined;
    if(f.pending.length&&f.enemies.size<6&&t>=f.next){if(!spawn(f,t)){f.next=t+40;if(++f.failures>=15)end('interrupted');}else f.failures=0;}
    if(!f.pending.length){let a=0,b=0;for(const e of f.enemies.values())if(e.side==='a')a++;else b++;if(!a&&!b)end('interrupted');else if(!a)end('b');else if(!b)end('a');}return;
   }
   const m=load();if(!m){warning=undefined;return;}if(m.phase==='battle'){recover();return;}
   if(!m.enabled||otherActive()||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||world.getAbsoluteTime()<m.due){warning=undefined;return;}
   const eligible=candidates(m),p=warning?eligible.find(x=>x.p.id===warning.playerId&&x.index===warning.index&&dist(x.at,warning.at)<=24):eligible[0];
   if(!p){warning=undefined;return;}
   const d=world.getDimension(m.dimension);
   if(!warning||warning.siteId!==m.siteId||t-warning.last>200||t<warning.last){const neighbour=p.borders[hash(`${m.seed}:${m.due}:${p.index}`)%p.borders.length];warning={siteId:m.siteId,playerId:p.p.id,index:p.index,neighbour,at:p.at,start:t,last:t};announce(d,p.at,`§4領土戦予告！ 60秒後に${WAR_FACTIONS[m.factions[m.owners[neighbour]]]}が${WAR_FACTIONS[m.factions[m.owners[p.index]]]}の区画へ侵攻します。高難度、戦役画面から停止可能。`);return;}
   warning.last=t;if(t-warning.start<1200)return;
   const w=warning;warning=undefined;if(world.getAllPlayers().some(q=>q.isValid&&q.dimension.id===m.dimension&&!cleared(q)&&dist(q.location,w.at)<80)||!d.isChunkLoaded(w.at)||d.getEntities({families:['villager'],location:w.at,maxDistance:24,closest:1}).length||!bordering(m,w.index).includes(w.neighbour))return;start(m,d,w.index,w.neighbour,w.at,t);
  }catch(err){warning=undefined;report('領土戦進行',err);if(battle)end('interrupted');}
 }
 // Read-only view of the running battle for the war fleet.
 function battleInfo(){
  const f=battle;if(!f||f.outcome)return undefined;const owners=f.map.owners,held=faction=>owners.filter(o=>f.map.factions[o]===faction).length;
  return {id:`tw${f.id}`,d:f.d,at:{...f.at},
   sides:[{side:'a',faction:f.attacker,tier:territoryIndustry(held(f.attacker)),anchor:{x:f.at.x-18,y:f.at.y,z:f.at.z},facing:0},{side:'b',faction:f.defender,tier:territoryIndustry(held(f.defender)),anchor:{x:f.at.x+18,y:f.at.y,z:f.at.z},facing:2}],
   units:()=>[...f.enemies.values()].filter(u=>u.entity?.isValid).map(u=>({entity:u.entity,side:u.side,faction:u.side==='a'?f.attacker:f.defender})),hostilePlayers:()=>[]};
 }
 return {load,create,enable,clear,tick,battleInfo,onDeath,onLoad,isSpawning:()=>spawning,isEnemy:e=>Boolean(battle?.enemies.has(e?.id)),active:()=>Boolean(battle)};
}
