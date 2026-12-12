import {Difficulty,GameMode,EntityDamageCause} from '@minecraft/server';
import {WAR_FACTIONS} from './village_war.js';
import {territoryAt,bordering} from './territory_war.js';
import {prepareCombatRay} from './combat_wind_ray.js';
import {worldShotFx} from './war_gun_effects.js';
import {createStreamedLand,createStreamedLandPurge,streamSectorAt,STREAM_SECTOR_SIZE} from './war_streamed_land.js';
import {createWarLandScanner} from './war_streamed_scan.js';
import {settleMissing,isLive} from './war_missing.js';
import {addWorkshopPoint,workshopOf,workshopContribution,combinedIndustry,WORKSHOP_WEIGHT} from './workshop.js';

// Core theaters plus lazily simulated explored sectors. Simulation changes ledger ownership only;
// real entities are spawned only for an explicitly enabled, witnessed battle.
export const WORLD_WAR_DIMENSIONS=Object.freeze(['minecraft:overworld',...Array.from({length:8},(_,i)=>`hakkai:realm_${i}`)]);
export const WORLD_WAR_NAMES=Object.freeze(['オーバーワールド','草原界','霧の森界','砂界','氷界','雷界','地下界','空界','時界']);
export const WORLD_WAR_FACTIONS=Object.freeze([...Array.from({length:8},(_,i)=>`realm_${i}`),'undead','raiders','alliance']);
export const WORLD_WAR_FACTION_NAMES=Object.freeze({...WAR_FACTIONS,undead:'アンデッド軍',raiders:'侵略者軍',alliance:'村人・プレイヤー同盟'});
const KEY='hakkai:nine_world_war_v1',SERIAL='hakkai:nine_world_war_serial_v1',TAG='hakkai_worldwar_enemy';
export const INDUSTRY_THRESHOLDS=Object.freeze([0,8,25,50,80]);
export const industryTier=n=>INDUSTRY_THRESHOLDS.reduce((tier,v,i)=>Number.isSafeInteger(n)&&n>=v?i:tier,0);
const industryOf=a=>a.industry??{alliance:0,raiders:0};
export const WORLD_WAR_SIDE=21;
const SIDE=m=>m.side??5;
const MAX_MAP_COORD=29998900;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const hash=text=>{let h=2166136261;for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const rng=seed=>{let x=seed>>>0||0x6d2b79f5;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};};
function shuffle(a,r){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function bossCleared(p){try{return !!p?.isValid&&Number(p.getDynamicProperty('hakkai:time_warden_clear'))>=1;}catch{return false;}}
// v7.2.5: the world war is open from the start; any valid player takes part.
export function warReady(p){try{return !!p?.isValid;}catch{return false;}}
function planOwners(side,capitals){return Array.from({length:side*side},(_,i)=>{let best=Infinity,winner=0;for(let j=0;j<11;j++){const d=(i%side-capitals[j]%side)**2+(Math.floor(i/side)-Math.floor(capitals[j]/side))**2;if(d<best){best=d;winner=j;}}return winner;});}
export function initialWorldTheater(seed,dimension,bell,side=WORLD_WAR_SIDE){
 if(![5,WORLD_WAR_SIDE].includes(side))throw Error('invalid theater size');
 const r=rng(seed),factions=shuffle(WORLD_WAR_FACTIONS,r),capitals=shuffle(Array.from({length:side*side},(_,i)=>i),r).slice(0,11),owners=planOwners(side,capitals);
 return {dimension,bell,seed,side,capitals,factions,owners,round:0,due:0,realDue:0,history:[]};
}
export function expandWorldTheater(m){
 const side=SIDE(m);if(side===WORLD_WAR_SIDE)return m;if(side!==5)throw Error('invalid old theater size');
 if(Math.abs(m.bell.x)>=MAX_MAP_COORD||Math.abs(m.bell.z)>=MAX_MAP_COORD)throw Error('expanded theater too close to world limit');
 const offset=(WORLD_WAR_SIDE-5)/2,translate=i=>{if(!Number.isInteger(i)||i<0||i>=25)throw Error('invalid old sector');return (Math.floor(i/5)+offset)*WORLD_WAR_SIDE+i%5+offset;};
 const capitals=m.capitals.map(translate),owners=planOwners(WORLD_WAR_SIDE,capitals);for(let i=0;i<25;i++)owners[translate(i)]=m.owners[i];
 return {...m,side:WORLD_WAR_SIDE,capitals,owners,history:m.history.map(h=>({...h,index:translate(h.index)}))};
}
export function worldWarSummary(m){
 const side=SIDE(m),rows=[];for(let z=0;z<side;z++)rows.push(m.owners.slice(z*side,z*side+side).map((n,x)=>m.capitals.includes(z*side+x)?`[${n+1}]`:` ${n+1} `).join(''));
 return `${m.factions.map((f,i)=>`${i+1}:${WORLD_WAR_FACTION_NAMES[f]} ${m.owners.filter(o=>o===i).length}区画`).join('\n')}\n北 ↑（${side}×${side}）\n${rows.join('\n')}\n[ ] は初期本拠（奪取可能）。0区画の軍も再起します。1区画96×96。`;
}
export function simulateTheater(m,industry={alliance:0,raiders:0}){
 // Every faction gets a turn, including a defeated faction. Its next turn
 // represents a counter-invasion from outside this theater, not a real mob.
 const army=m.round%WORLD_WAR_FACTIONS.length,choices=[],owners=m.owners.slice(),history=m.history.slice(-19);
 const count=owners.filter(x=>x===army).length;
 if(!count){const index=hash(`${m.seed}:return:${m.round}`)%owners.length,defender=owners[index];owners[index]=army;history.push({mode:'return',index,attacker:m.factions[army],defender:m.factions[defender],winner:m.factions[army]});}
 else{
  for(let target=0;target<owners.length;target++)if(owners[target]!==army)for(const from of bordering(m,target))if(owners[from]===army)choices.push({target,from});
  const h=hash(`${m.seed}:${m.round}`),pick=choices[h%Math.max(1,choices.length)];
  if(pick){const defender=owners[pick.target],atk=industryTier(industry[m.factions[army]]??0),def=industryTier(industry[m.factions[defender]]??0),chance=Math.max(40,Math.min(80,60+5*(atk-def))),won=(hash(`${m.seed}:win:${m.round}`)%100)<chance;if(won)owners[pick.target]=army;history.push({mode:'sim',index:pick.target,attacker:m.factions[army],defender:m.factions[defender],winner:m.factions[won?army:defender]});}
 }
 return {...m,owners,history,round:m.round+1};
}
function clearShot(d,a,b){try{const from={x:a.x,y:a.y+1,z:a.z},v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},n=Math.hypot(v.x,v.y,v.z);if(n<.1)return true;return !d.getBlockFromRay(from,{x:v.x/n,y:v.y/n,z:v.z/n},{maxDistance:Math.max(.01,n-.3)});}catch{return false;}}
const NPC_GUNS=Object.freeze([{id:'war_pistol',name:'ピストル',range:18,damage:16,delay:60},{id:'war_shotgun',name:'ショットガン',range:11,damage:25,delay:75},{id:'war_rifle',name:'アサルトライフル',range:24,damage:13,delay:35},{id:'war_machine_gun',name:'機関銃',range:24,damage:14,delay:22}]);
const NPC_SNIPER=Object.freeze({id:'war_sniper',name:'狙撃銃',range:36,damage:38,delay:95,aim:40});
const NPC_CANNON=Object.freeze({id:'war_cannon',name:'携帯砲',range:25,damage:30,delay:85,aim:40});
function forceFor(id,i){if(id==='alliance')return i<3?'minecraft:villager_v2':'minecraft:iron_golem';if(id==='undead')return ['minecraft:zombie','minecraft:husk','minecraft:skeleton','minecraft:zombie','minecraft:husk'][i];if(id==='raiders')return ['minecraft:vindicator','minecraft:pillager','minecraft:vindicator','minecraft:pillager','minecraft:vindicator'][i];return `hakkai:foe_${id.slice(-1)}_${[0,1,2,0,2][i]}`;}
// fleet(): optional war-fleet hooks {deckSpot(battleId,side),enlist(entity,ship),holdPosition(entity)}.
export function setupNineWorldWar({world,safeNear,mech,fleet,otherActive=()=>false,notice=()=>{},report=()=>{},random=Math.random}){
 const fl=()=>{try{return typeof fleet==='function'?fleet():fleet;}catch{return undefined;}};
 let fight,warning,spawning=false,lastFactoryTick=-Infinity,purge;
 const land=createStreamedLand(world);
 const clock=(a,now)=>{if(!a.streamClock)return 0;const c=a.streamClock;return c.elapsed+(a.enabled?Math.max(0,now-c.at):0);};
 // The fixed core is authoritative there. Streamed pages only hold outside cells.
 function cellOwner(a,m,d,x,z){const half=((m.side??5)-1)/2;if(x>=-half&&x<=half&&z>=-half&&z<=half)return m.owners[(z+half)*(m.side??5)+x+half];if(Math.abs(x)>625001||Math.abs(z)>625001)return;return land.get(a.id,d,x,z);}
 let scanAtlas,scanNow=0;
 const scanner=createWarLandScanner({world,dimensions:WORLD_WAR_DIMENSIONS,report,land:{discover(id,d,seed,x,z){const a=scanAtlas,m=a?.worlds[d];if(!a||a.id!==id||!m||fight?.dimension===m.dimension||warning?.dimension===m.dimension)return;const half=((m.side??5)-1)/2;if(Math.abs(x)<=half&&Math.abs(z)<=half)return;land.visit(id,d,seed,x,z,clock(a,scanNow),(nx,nz)=>cellOwner(a,m,d,nx,nz));}}});
 const tag=id=>`hakkai_worldwar_${id}`;
 const serial=()=>{const v=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER)throw Error('invalid world war serial');world.setDynamicProperty(SERIAL,v+1);return v+1;};
 function load(){
  const raw=world.getDynamicProperty(KEY);if(raw===undefined)return;const a=JSON.parse(String(raw));
  if(!a||a.v!==1||a.industry!==undefined&&(!a.industry||!['alliance','raiders'].every(k=>Number.isSafeInteger(a.industry[k])&&a.industry[k]>=0&&a.industry[k]<=5000))||!Number.isSafeInteger(a.id)||a.id<1||typeof a.enabled!=='boolean'||!Array.isArray(a.worlds)||a.worlds.length!==9||!['ready','battle'].includes(a.phase)||!WORLD_WAR_DIMENSIONS.includes(a.originDimension)||!a.originBell||!['x','y','z'].every(k=>Number.isSafeInteger(a.originBell[k])&&Math.abs(a.originBell[k])<29999750)||a.phase==='battle'&&(!Number.isSafeInteger(a.battleId)||a.battleId<1||!WORLD_WAR_DIMENSIONS.includes(a.battleDimension)))throw Error('invalid nine-world war');
  if(a.streamClock!==undefined&&(!a.streamClock||!Number.isSafeInteger(a.streamClock.elapsed)||a.streamClock.elapsed<0||!Number.isSafeInteger(a.streamClock.at)||a.streamClock.at<0)||a.deleting!==undefined&&typeof a.deleting!=='boolean'||a.deleting&&a.enabled)throw Error('invalid streamed clock');
  for(let j=0;j<9;j++){const m=a.worlds[j],side=m?SIDE(m):0;if(!m||![5,WORLD_WAR_SIDE].includes(side)||m.dimension!==WORLD_WAR_DIMENSIONS[j]||!m.bell||!['x','y','z'].every(k=>Number.isSafeInteger(m.bell[k])&&Math.abs(m.bell[k])<29999750)||!Number.isSafeInteger(m.seed)||m.seed<0||!Array.isArray(m.factions)||m.factions.length!==11||new Set(m.factions).size!==11||!m.factions.every(x=>WORLD_WAR_FACTIONS.includes(x))||!Array.isArray(m.capitals)||m.capitals.length!==11||new Set(m.capitals).size!==11||!m.capitals.every(x=>Number.isInteger(x)&&x>=0&&x<side*side)||!Array.isArray(m.owners)||m.owners.length!==side*side||!m.owners.every(x=>Number.isInteger(x)&&x>=0&&x<11)||!Number.isSafeInteger(m.round)||m.round<0||!Number.isSafeInteger(m.due)||m.due<0||!Number.isSafeInteger(m.realDue)||m.realDue<0||!Array.isArray(m.history)||m.history.length>20)throw Error('invalid theater');}
  return a;
 }
 const save=a=>world.setDynamicProperty(KEY,a===undefined?undefined:JSON.stringify(a));
 function create(p,t){try{
  if(load()||fight||otherActive()||!warReady(p)||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!p.dimension||p.dimension.id!==t.d.id||!WORLD_WAR_DIMENSIONS.includes(t.d.id)||distance(p.location,t.l)>=24||!['x','y','z'].every(k=>Number.isSafeInteger(t.l[k])&&Math.abs(t.l[k])<(k==='y'?29999750:MAX_MAP_COORD))||!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))return false;
  const n=random();if(!Number.isFinite(n)||n<0||n>=1)return false;const id=serial(),seed=hash(`${t.key}:${n}:${id}`),now=Math.max(0,world.getAbsoluteTime());
  const worlds=WORLD_WAR_DIMENSIONS.map((d,i)=>{const bell=d===t.d.id?{...t.l}:{x:0,y:80,z:0};return {...initialWorldTheater(hash(`${seed}:${i}`),d,bell),due:now+6000,realDue:now+6000};});
  save({v:1,id,enabled:true,phase:'ready',originDimension:t.d.id,originBell:{...t.l},industry:{alliance:0,raiders:0},streamClock:{elapsed:0,at:now},worlds});return true;
 }catch(e){report('九世界戦争作成',e);return false;}}
 // 開始できない理由を、プレイヤーにそのまま見せられる短い文で返す（空なら開始できる）。
 // create() と同じ条件を、読むだけで調べる。
 function startIssues(p,t){
  const out=[];
  try{if(load())out.push('九世界戦争はすでに作成済みです（停止・再開・消去は同じ画面から）');}catch{out.push('九世界戦争の記録を読めません');}
  if(fight)out.push('九世界戦争の実戦が進行中です');
  try{if(otherActive())out.push('ほかの村の戦争・遠征・前線・領土戦が進行中です。終わってから始めてください');}catch{}
  try{if(![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))out.push('サバイバルかアドベンチャーで操作してください');}catch{out.push('ゲームモードを確認できません');}
  try{
   if(!WORLD_WAR_DIMENSIONS.includes(t.d.id))out.push('オーバーワールドか八界の村の鐘で始めてください');
   if(!p.dimension||p.dimension.id!==t.d.id||distance(p.location,t.l)>=24)out.push('鐘から24ブロック以内に立ってください');
   if(!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))out.push('鐘（バニラの鐘か風記の集落鐘）が見つかりません');
  }catch{out.push('鐘の場所を確認できません');}
  return out;
 }
 // 実戦が起きない設定（始めることはできる）。
 function battleBlockers(){
  const out=[];
  try{if(world.getDifficulty()===Difficulty.Peaceful)out.push('難易度がピースフルのため、実戦は起きません（台帳の戦況だけ進みます）');}catch{}
  try{if(!world.gameRules.doMobSpawning)out.push('MOBのスポーンがオフのため、実戦は起きません');}catch{}
  return out;
 }
 function enable(on,id,p){const a=load();if(!a||a.id!==id||a.deleting||on&&(!warReady(p)||fight||a.phase==='battle'))return false;warning=undefined;const now=Math.max(0,world.getAbsoluteTime()),streamClock=a.streamClock?{elapsed:clock(a,now),at:now}:undefined;save({...a,enabled:!!on,streamClock});if(!on&&fight)end('interrupted');return true;}
 function expand(id,p){try{const a=load();if(!a||a.id!==id||a.enabled||fight||a.phase!=='ready'||!warReady(p)||a.worlds.every(m=>SIDE(m)===WORLD_WAR_SIDE))return false;save({...a,worlds:a.worlds.map(expandWorldTheater)});return true;}catch(err){report('九世界戦域の拡張',err);return false;}}
 function purgeStep(a){
  if(!a?.deleting)return;purge??=createStreamedLandPurge(world,a.id,()=>{const current=load();return !!current&&current.id===a.id&&current.deleting&&!current.enabled&&!fight&&current.phase==='ready';});
  const r=purge.step(16);if(r.done){save(undefined);purge=undefined;}
 }
 function clear(id){const a=load();if(!a||a.id!==id||a.enabled||fight||a.phase!=='ready'||a.deleting)return false;warning=undefined;if(!a.streamClock){save(undefined);return true;}save({...a,deleting:true});purgeStep(load());return true;}
 // 工房値（v2.0.0): 戦争を動かさなくても機械の加工で積まり、同盟工業段階に届く。
 // 段階の判定は「戦争値＋工房値÷1.5」。戦争派の速さは変わらない。
 function allIndustry(){const a=load();return combinedIndustry(a?industryOf(a).alliance:0,workshopOf(world));}
 function factoryCanProduce(recipe){if(!recipe.industryTier)return true;const a=load();return (!!a||workshopOf(world)>0)&&industryTier(allIndustry())>=recipe.industryTier;}
 function gunTier(){return industryTier(allIndustry());}
 function factoryProduced(block,t){try{if(t-lastFactoryTick<40)return;lastFactoryTick=t;
  // 工房値は戦争の有無・場所を問わず 1 成功ごとに +1（上限 5000）。
  addWorkshopPoint(world,report);
  const a=load();if(!a?.enabled)return;const d=WORLD_WAR_DIMENSIONS.indexOf(block.dimension.id),m=a.worlds[d],loc=block.location??{x:block.x,y:block.y,z:block.z};if(!m)return;const i=territoryAt(m,loc),s=i<0&&a.streamClock?streamSectorAt(m.bell,loc):undefined,owner=i>=0?m.owners[i]:s?cellOwner(a,m,d,s.x,s.z):undefined;if(owner===undefined||m.factions[owner]!=='alliance')return;const old=industryOf(a);save({...a,industry:{...old,alliance:Math.min(5000,old.alliance+1)}});}catch(e){report('同盟の工業発展',e);}}
 function viewTown(t){const a=load(),d=WORLD_WAR_DIMENSIONS.indexOf(t.d.id),m=a?.worlds[d];if(!m)return;const i=territoryAt(m,t.l),s=i<0&&a.streamClock?streamSectorAt(m.bell,t.l):undefined,owner=i>=0?m.owners[i]:s?cellOwner(a,m,d,s.x,s.z):undefined;if(owner===undefined)return;const owners=m.owners.slice();owners[12]=owner;return {townKey:t.key,factions:m.factions,owners};}
 function localSector(p){const a=load(),d=WORLD_WAR_DIMENSIONS.indexOf(p.dimension.id),m=a?.worlds[d];if(!m||!a.streamClock)return;const s=streamSectorAt(m.bell,p.location),owner=cellOwner(a,m,d,s.x,s.z);if(owner===undefined)return;return {x:s.x,z:s.z,owner:m.factions[owner],core:territoryAt(m,p.location)>=0};}
 // Read only: a bounded local view is not an enumeration of discovered pages.
 function localMap(p,expectedId,offset={x:0,z:0}){
  if(!p?.isValid||!Number.isSafeInteger(offset?.x)||!Number.isSafeInteger(offset?.z)||Math.abs(offset.x)>256||Math.abs(offset.z)>256)return;
  const a=load(),d=WORLD_WAR_DIMENSIONS.indexOf(p.dimension.id),m=a?.worlds[d];if(!m||a.id!==expectedId)return;
  const anchor=streamSectorAt(m.bell,p.location),x0=anchor.x+offset.x,z0=anchor.z+offset.z,half=(SIDE(m)-1)/2,cells=Array.from({length:5},()=>Array(5).fill(undefined)),outside=[],slots=[];
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
   const x=x0+dx,z=z0+dz,row=dz+2,col=dx+2,core=Math.abs(x)<=half&&Math.abs(z)<=half;
   // A sector whose footprint is entirely beyond the world border is never a viewable place.
   if(Math.abs(m.bell.x+x*STREAM_SECTOR_SIZE)>30000000+STREAM_SECTOR_SIZE/2||Math.abs(m.bell.z+z*STREAM_SECTOR_SIZE)>30000000+STREAM_SECTOR_SIZE/2)continue;
   if(core)cells[row][col]=m.factions[m.owners[(z+half)*SIDE(m)+x+half]];
   else if(a.streamClock&&Math.abs(x)<=625001&&Math.abs(z)<=625001){outside.push({x,z});slots.push([row,col]);}
  }
  const owners=land.getMany(a.id,d,outside);for(let i=0;i<owners.length;i++)if(owners[i]!==undefined){const [row,col]=slots[i];cells[row][col]=m.factions[owners[i]];}
  return {id:a.id,dimension:m.dimension,x:x0,z:z0,anchorX:anchor.x,anchorZ:anchor.z,factions:m.factions.slice(),cells};
 }
 // A player-owned sentry may assist only an ongoing opted-in real battle.
 // Never include alliance soldiers, ordinary mobs, players or untracked entities.
 function sentryTargets(p,at){try{const f=fight;if(!f||f.result||!p?.isValid||!warReady(p)||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||p.dimension.id!==f.dimension||distance(p.location,f.at)>45||!at||distance(at,f.at)>55||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return [];
  const positions=[at];for(const unit of f.enemies.values()){if(!unit.entity.isValid)return [];positions.push(unit.entity.location);}if(unsafe(f.dimension,f.at,positions))return [];
  const out=[];for(const unit of f.enemies.values()){if(unit.faction==='alliance')continue;out.push(unit.entity);const machine=mech?.pilotMachine(unit.entity);if(machine?.isValid)out.push(machine);}return out;
 }catch(err){report('机器人戦役対象',err);return [];}}
 function cleanup(dim,id){for(const e of world.getDimension(dim).getEntities({tags:[TAG,tag(id)]}))if(e.isValid)e.remove();}
 function onLoad(e){try{if(e?.isValid&&e.hasTag(TAG)&&!spawning&&!fight?.enemies.has(e.id)&&!mech?.isMech(e))e.remove();}catch(err){report('九世界戦争の残敵',err);}}
 function onDeath(e){if(fight?.enemies.has(e.deadEntity?.id))fight.enemies.delete(e.deadEntity.id);}
 function announce(d,at,msg){try{for(const p of d.getPlayers({location:at,maxDistance:64}))if(p.isValid){p.sendMessage(msg);notice(p,msg,100);}}catch{}}
 function unsafe(dim,at,more=[]){return world.getAllPlayers().some(p=>{try{return p.isValid&&p.dimension.id===dim&&!warReady(p)&&[at,...more].some(x=>distance(p.location,x)<80);}catch{return true;}});}
 function candidates(a,now){const result=[];
  for(const p of world.getAllPlayers())try{if(!warReady(p)||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))continue;const dim=WORLD_WAR_DIMENSIONS.indexOf(p.dimension.id),base=a.worlds[dim];if(!base||base.realDue>now)continue;let m=base,index=territoryAt(base,p.location),borders,stream;
   let edgeSources;
   if(index>=0){borders=bordering(m,index);if(a.streamClock){const s=streamSectorAt(base.bell,p.location),half=((base.side??5)-1)/2,extra=[];edgeSources={};for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){const x=s.x+dx,z=s.z+dz;if(Math.abs(x)<=half&&Math.abs(z)<=half)continue;const owner=cellOwner(a,base,dim,x,z);if(owner===undefined||owner===base.owners[index])continue;const slot=base.owners.length+extra.length;extra.push(owner);borders.push(slot);edgeSources[slot]={x,z,dimension:dim};}if(extra.length)m={...base,owners:[...base.owners,...extra]};}}
   else if(a.streamClock){const s=streamSectorAt(base.bell,p.location),owner=cellOwner(a,base,dim,s.x,s.z);if(owner===undefined)continue;const coords=[[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dz])=>({x:s.x+dx,z:s.z+dz})),owners=[owner,...coords.map(q=>cellOwner(a,base,dim,q.x,q.z))];m={...base,owners};index=0;borders=coords.map((_,i)=>i+1).filter(i=>owners[i]!==undefined&&owners[i]!==owner);stream={...s,dimension:dim,coords};}else continue;
   if(!borders.length)continue;const at={x:Math.floor(p.location.x),y:Math.floor(p.location.y),z:Math.floor(p.location.z)},d=p.dimension;
   // No unwarned access to endgame combat for players without a personal clear.
   if(unsafe(d.id,at)||!d.isChunkLoaded(at)||d.id===a.originDimension&&distance(at,a.originBell)<32||d.getEntities({families:['villager'],location:at,maxDistance:24,closest:1}).length)continue;
   result.push({p,m,index,borders,at,stream,edgeSources});
  }catch{}return result.sort((a,b)=>String(a.p.id).localeCompare(String(b.p.id)));
 }
 function start(a,c,n,t,now){const id=serial(),m=c.m,attacker=m.factions[m.owners[n]],defender=m.factions[m.owners[c.index]],worlds=a.worlds.map(x=>x.dimension===m.dimension?{...x,realDue:now+6000}:x);
  save({...a,worlds,phase:'battle',battleId:id,battleDimension:m.dimension});const pending=[];for(let i=0;i<5;i++)for(const [side,f] of [['a',attacker],['b',defender]])pending.push([forceFor(f,i),side,i===4,f,i]);
  fight={industry:industryOf(a),atlasId:a.id,dimension:m.dimension,d:c.p.dimension,id,index:c.index,neighbour:n,stream:c.stream?{...c.stream,source:c.stream.coords[n-1]}:undefined,edgeSource:c.edgeSources?.[n],attacker,defender,at:c.at,pending,enemies:new Map(),next:t,deadline:t+12000,failures:0};announce(fight.d,fight.at,`§4九世界戦争！ ${WORLD_WAR_FACTION_NAMES[attacker]}が${WORLD_WAR_FACTION_NAMES[defender]}に侵攻！`);
 }
 function spawn(f,t){const [type,side,captain,faction,index]=f.pending[0];
  // Gunners (not mech pilots) may be sent straight onto their side's warship deck.
  let deck;if(index>0&&type!=='minecraft:iron_golem'&&(faction==='raiders'||faction==='alliance'))try{deck=fl()?.deckSpot?.(`nw${f.id}`,side);}catch{deck=undefined;}
  for(const [dx,dz,ship] of [...(deck?[[deck.location.x-f.at.x,deck.location.z-f.at.z,deck]]:[]),...(side==='a'?[[-10,0],[-9,-5],[-9,5]]:[[10,0],[9,-5],[9,5]])]){const q={x:f.at.x+dx,y:f.at.y,z:f.at.z+dz};if(!f.d.isChunkLoaded(q))continue;const at=ship?ship.location:safeNear(f.d,q,3);if(!at||!f.d.isChunkLoaded(at)||!ship&&distance(at,f.at)>20||f.d.getPlayers({location:at,maxDistance:5}).length||f.d.getEntities({families:['villager'],location:at,maxDistance:8}).some(e=>!e.hasTag(TAG)))continue;let e;try{spawning=true;e=f.d.spawnEntity(type,at);if(!e?.isValid)throw Error('invalid soldier');e.addTag(TAG);e.addTag(tag(f.id));if(faction.startsWith('realm_')){e.triggerEvent('hakkai:frontline');e.triggerEvent(captain?'hakkai:territory_captain':'hakkai:territory_soldier');}else if(faction==='alliance'){e.addEffect('resistance',12000,{amplifier:1,showParticles:false});}else{e.addEffect('health_boost',12000,{amplifier:captain?45:29,showParticles:false});e.addEffect('resistance',12000,{amplifier:2,showParticles:false});e.addEffect('strength',12000,{amplifier:1+Math.floor(industryTier(f.industry[faction]??0)/2),showParticles:false});if(faction==='undead')e.addEffect('fire_resistance',12000,{amplifier:0,showParticles:false});try{const h=e.getComponent('minecraft:health');h?.setCurrentValue(h.effectiveMax);}catch{}}const tier=industryTier(f.industry[faction]??0),gun=(faction==='raiders'||faction==='alliance'&&type==='minecraft:villager_v2')&&tier?(tier===4&&(faction==='raiders'&&captain||faction==='alliance'&&index===2)?NPC_CANNON:tier===4&&index===0?NPC_SNIPER:NPC_GUNS[(tier-1+index)%tier]):undefined;
   if(gun)e.nameTag=`${faction==='alliance'?'§b':'§c'}${WORLD_WAR_FACTION_NAMES[faction]}・${gun.name}${captain?'隊長':''}`;else if(captain)e.nameTag=`§4${WORLD_WAR_FACTION_NAMES[faction]}・隊長`;
   const unit={entity:e,side,faction,gun,nextAttack:t+30};if(tier>=4&&index===0&&(faction==='raiders'||faction==='alliance'&&type==='minecraft:villager_v2'))try{unit.mech=mech?.spawnNpc(e,faction,f.id);}catch(err){report('戦役兵の機体',err);}
   if(ship)try{fl()?.enlist?.(e,ship.ship);}catch{}
   f.enemies.set(e.id,unit);f.pending.shift();f.next=t+30;return true;}catch(err){try{if(e?.isValid)e.remove();}catch{}report('九世界戦争の兵士',err);return false;}finally{spawning=false;}}return false;}
 function end(result){if(!fight||fight.result)return;fight.result=result;announce(fight.d,fight.at,result==='interrupted'?'§e九世界戦争の実戦を中断。領土変更なし。':`§6${WORLD_WAR_FACTION_NAMES[result==='a'?fight.attacker:fight.defender]}が実戦に勝利！`);}
 function finish(){const f=fight;if(!f?.result)return;try{cleanup(f.dimension,f.id);const a=load();if(a?.id===f.atlasId&&a.phase==='ready'&&a.lastBattle===f.id){fight=undefined;return;}if(!a||a.id!==f.atlasId||a.phase!=='battle'||a.battleId!==f.id)throw Error('world war battle changed');
  const worlds=a.worlds.map(m=>{if(m.dimension!==f.dimension)return m;const owners=m.owners.slice(),history=m.history.slice(-19);
   if(f.stream){if(f.result==='a'){const src=f.stream.source,attacker=m.factions.indexOf(f.attacker),defender=m.factions.indexOf(f.defender);if(cellOwner(a,m,f.stream.dimension,src.x,src.z)===attacker)land.conquer(a.id,f.stream.dimension,f.stream.x,f.stream.z,defender,attacker,f.id);}}
   else if(f.result==='a'&&owners[f.index]===m.factions.indexOf(f.defender)){const attacker=m.factions.indexOf(f.attacker),source=f.edgeSource?cellOwner(a,m,f.edgeSource.dimension,f.edgeSource.x,f.edgeSource.z):owners[f.neighbour];if(source===attacker)owners[f.index]=attacker;}
   if(f.result!=='interrupted')history.push({mode:'real',...(f.stream?{sx:f.stream.x,sz:f.stream.z}:{index:f.index}),attacker:f.attacker,defender:f.defender,winner:f.result==='a'?f.attacker:f.defender});return {...m,owners,history};});
  save({...a,worlds,phase:'ready',battleId:undefined,battleDimension:undefined,lastBattle:f.id});fight=undefined;
 }catch(err){report('九世界戦争の結果',err);}}
 function tick(t){try{
  let a=load();if(!a){warning=undefined;purge=undefined;return;}if(a.phase==='battle'&&!fight){cleanup(a.battleDimension,a.battleId);save({...a,phase:'ready',battleId:undefined,battleDimension:undefined});return;}
  if(a.deleting){purgeStep(a);return;}
  if(!a.enabled){warning=undefined;if(fight)end('interrupted');if(fight?.result)finish();return;}
  const now=Math.max(0,world.getAbsoluteTime());if(a.streamClock){scanAtlas=a;scanNow=now;scanner.scan(a,2);scanAtlas=undefined;}let changed=false;
  const worlds=a.worlds.map(m=>{if(now<m.due||m.dimension===fight?.dimension||m.dimension===warning?.dimension)return m;changed=true;return {...simulateTheater(m,industryOf(a)),due:now+1200};});if(changed){const old=industryOf(a),divisor=Math.max(7,Math.ceil(worlds.reduce((n,m)=>n+m.owners.length,0)/225*7)),count=army=>worlds.reduce((n,m)=>n+m.owners.filter(o=>m.factions[o]===army).length,0),grow=army=>Math.min(5000,old[army]+Math.max(1,Math.floor(count(army)/divisor)));a={...a,worlds,industry:{alliance:grow('alliance'),raiders:grow('raiders')}};save(a);}
  if(fight){const f=fight;if(f.result){finish();return;}if(settleMissing(world,f,t,{unwrap:u=>u.entity,rewrap:(u,e)=>({...u,entity:e})})){end('interrupted');return;}const positions=[];for(const u of f.enemies.values())if(isLive(u.entity))positions.push(u.entity.location);
   if(a.id!==f.atlasId||a.phase!=='battle'||a.battleId!==f.id||!f.d.isChunkLoaded(f.at)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=f.deadline||unsafe(f.dimension,f.at,positions)){end('interrupted');return;}
   if(!f.d.getPlayers({location:f.at,maxDistance:80}).some(p=>warReady(p)&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))){f.emptySince??=t;if(t-f.emptySince>=600){end('interrupted');return;}}else f.emptySince=undefined;
   // NPC guns use an actual bounded line-of-sight ray with a one-second
   // telegraph. A friendly/bystander in front blocks the shot. Ammunition for
   // these temporary squads is abstract; no inventory is generated or dropped.
   for(const unit of f.enemies.values()){
    if(!isLive(unit.entity))continue; // 読み込み外れ中の兵は動かさない
    let target,best=Infinity;
    for(const other of f.enemies.values())if(other.side!==unit.side&&isLive(other.entity)){const n=distance(unit.entity.location,other.entity.location);if(n<best){best=n;target=other.entity;}}
    if(unit.faction==='raiders'&&unit.gun)for(const p of f.d.getPlayers({location:unit.entity.location,maxDistance:unit.gun?.range??0}))if(warReady(p)&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())){const n=distance(unit.entity.location,p.location);if(n<best){best=n;target=p;}}
    if(!target)continue;
    if(unit.gun&&best<=unit.gun.range){
     if(!unit.aim&&t>=unit.nextAttack){unit.aim={target,at:t+(unit.gun.aim??20)};try{unit.entity.dimension.spawnParticle('hakkai:shot_spark',{x:unit.entity.location.x,y:unit.entity.location.y+1,z:unit.entity.location.z});}catch{}try{f.d.playSound(unit.gun.aim?'hakkai.gun.bolt_close':'hakkai.gun.charge',unit.entity.location,{volume:.5,pitch:1.1});}catch{}}
     if(unit.aim&&t>=unit.aim.at){const victim=unit.aim.target;unit.aim=undefined;unit.nextAttack=t+unit.gun.delay;try{
      const valid=victim.isValid&&victim.dimension.id===f.dimension&&(victim.typeId==='minecraft:player'?unit.faction==='raiders'&&warReady(victim)&&[GameMode.Survival,GameMode.Adventure].includes(victim.getGameMode()):f.enemies.has(victim.id)&&f.enemies.get(victim.id).side!==unit.side);
      if(!valid)continue;const a=unit.entity.getHeadLocation?.()??{x:unit.entity.location.x,y:unit.entity.location.y+1,z:unit.entity.location.z},b=victim.getHeadLocation?.()??{x:victim.location.x,y:victim.location.y+1,z:victim.location.z},aim={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};
      if(Math.hypot(aim.x,aim.y,aim.z)>unit.gun.range)continue;const ownMachine=mech?.pilotMachine(unit.entity),targetMachine=mech?.pilotMachine(victim);const ray=prepareCombatRay(unit.entity,unit.gun.range,e=>e.id===victim.id||e.id===targetMachine?.id,a,aim,ownMachine?new Set([ownMachine.id]):undefined);if(!ray||!ray.target||ray.target.id!==victim.id&&ray.target.id!==targetMachine?.id)continue;
      if(!worldShotFx(f.d,`hakkai:${unit.gun.id}`,ray))for(let i=1;i<=Math.min(6,Math.ceil(ray.distance/3));i++){const n=ray.distance*i/Math.min(6,Math.ceil(ray.distance/3));try{f.d.spawnParticle('hakkai:wind_trace',{x:ray.origin.x+ray.direction.x*n,y:ray.origin.y+ray.direction.y*n,z:ray.origin.z+ray.direction.z*n});}catch{}}
      try{ownMachine?.playAnimation('animation.hakkai.war_mech.fire',{blendOutTime:.1,stopExpression:'query.any_animation_finished'});}catch{}ray.target.applyDamage(unit.gun.damage,{cause:EntityDamageCause.projectile,damagingEntity:unit.entity});
     }catch(err){report('九世界銃兵の射撃',err);}}
     continue;
    }
    unit.aim=undefined;const villager=unit.faction==='alliance'&&unit.entity.typeId==='minecraft:villager_v2',range=villager?7:2.5;
    if(best<=range&&t>=unit.nextAttack&&clearShot(f.d,unit.entity.location,target.location)){try{target.applyDamage(villager?5:unit.faction==='alliance'?12:10);unit.nextAttack=t+40;}catch(err){report('九世界戦争の交戦',err);unit.nextAttack=t+40;}}
    else if(best>range&&best<40&&t%20===0&&!fl()?.holdPosition?.(unit.entity)){try{const u=unit.entity.location,v=target.location,scale=.14/Math.max(.01,Math.hypot(v.x-u.x,v.z-u.z));(mech?.pilotMachine(unit.entity)??unit.entity).applyImpulse({x:(v.x-u.x)*scale,y:0,z:(v.z-u.z)*scale});}catch{}}
   }
   if(f.pending.length&&f.enemies.size<6&&t>=f.next){if(!spawn(f,t)){f.next=t+40;if(++f.failures>=15)end('interrupted');}else f.failures=0;}
   if(!f.pending.length){let x=0,y=0;for(const e of f.enemies.values())if(e.side==='a')x++;else y++;if(!x&&!y)end('interrupted');else if(!x)end('b');else if(!y)end('a');}return;
  }
  if(otherActive()||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning){warning=undefined;return;}
  const eligible=candidates(a,now),c=warning?eligible.find(x=>x.p.id===warning.playerId&&x.m.dimension===warning.dimension&&x.index===warning.index&&(!warning.stream&&!x.stream||warning.stream&&x.stream&&warning.stream.x===x.stream.x&&warning.stream.z===x.stream.z)&&distance(x.at,warning.at)<=24):eligible[0];if(!c){warning=undefined;return;}
  if(!warning||warning.atlasId!==a.id||t-warning.last>200||t<warning.last){const ally=c.borders.find(n=>c.m.factions[c.m.owners[n]]==='alliance');const n=ally??c.borders[hash(`${c.m.seed}:${c.m.realDue}:${c.index}`)%c.borders.length];warning={atlasId:a.id,dimension:c.m.dimension,playerId:c.p.id,index:c.index,neighbour:n,stream:c.stream,edgeSource:c.edgeSources?.[n],attacker:c.m.owners[n],defender:c.m.owners[c.index],at:c.at,start:t,last:t};announce(c.p.dimension,c.at,`§4九世界戦争予告！ 60秒後に${WORLD_WAR_FACTION_NAMES[c.m.factions[c.m.owners[n]]]}と${WORLD_WAR_FACTION_NAMES[c.m.factions[c.m.owners[c.index]]]}が交戦。高難度。`);return;}
  warning.last=t;if(t-warning.start<1200)return;const w=warning;warning=undefined;if(!c.p.dimension.isChunkLoaded(w.at)||unsafe(w.dimension,w.at)||c.p.dimension.getEntities({families:['villager'],location:w.at,maxDistance:24,closest:1}).length||!c.borders.includes(w.neighbour)||Boolean(w.edgeSource)!==Boolean(c.edgeSources?.[w.neighbour])||w.edgeSource&&(w.edgeSource.x!==c.edgeSources[w.neighbour].x||w.edgeSource.z!==c.edgeSources[w.neighbour].z)||c.m.owners[w.neighbour]!==w.attacker||c.m.owners[w.index]!==w.defender)return;start(a,{...c,at:w.at},w.neighbour,t,now);
 }catch(err){warning=undefined;report('九世界戦争進行',err);if(fight)end('interrupted');}}
 // Read-only view of the running real battle for the war fleet (see war_fleet.js).
 function battleInfo(){
  const f=fight;if(!f||f.result)return undefined;
  const tier=faction=>faction==='alliance'||faction==='raiders'?industryTier(f.industry?.[faction]??0):0;
  return {id:`nw${f.id}`,d:f.d,at:f.at,
   sides:[{side:'a',faction:f.attacker,tier:tier(f.attacker),anchor:{x:f.at.x-18,y:f.at.y,z:f.at.z},facing:0},{side:'b',faction:f.defender,tier:tier(f.defender),anchor:{x:f.at.x+18,y:f.at.y,z:f.at.z},facing:2}],
   units:()=>[...f.enemies.values()].map(u=>({entity:u.entity,side:u.side,faction:u.faction})),
   hostilePlayers:team=>team!=='raiders'?[]:f.d.getPlayers({location:f.at,maxDistance:64}).filter(p=>p.isValid&&warReady(p)&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))};
 }
 function factionTier(faction){try{const ind=fight?.industry??industryOf(load()??{});return industryTier(ind[faction]??0);}catch{return 0;}}
 // 工房値を含めた戦況の間（§10.1-3)の表示。開いている世界の内訳・次の解放・戦歴を 1 枚に。
 function situationBoard(dimensionId=0){
  const out=[];let a;
  try{a=load();}catch{a=undefined;}
  const war=a?industryOf(a).alliance:0,raiders=a?industryOf(a).raiders:0,ws=workshopOf(world),total=combinedIndustry(war,ws),tier=industryTier(total);
  out.push(`§6=== 戦況の間 ===`);
  out.push(`§b同盟戦争値 ${war} ＋ 工房値 ${ws}（段階には ${workshopContribution(ws)} ぶん）＝ ▲${total}`);
  out.push(`§b同盟工業段階 ${tier}／${INDUSTRY_THRESHOLDS.length-1}`);
  const next=INDUSTRY_THRESHOLDS.find(v=>v>total);
  out.push(next!==undefined?`§7次の解放まで ${next-total}（工房値なら ${Math.ceil((next-war)*WORKSHOP_WEIGHT)} 加工成功）`:`§d全段階解放済み`);
  out.push(`§7侵略者の工業値 ${raiders}`);
  if(a?.enabled){const m=a.worlds[Math.max(0,Math.min(WORLD_WAR_DIMENSIONS.length-1,dimensionId))];if(m){
   const owned=f=>m.owners.filter(o=>m.factions[o]===f).length;
   out.push(`§7${WORLD_WAR_NAMES[Math.max(0,Math.min(WORLD_WAR_NAMES.length-1,dimensionId))]}: ${m.factions.map((f,i)=>owned(f)?`${WORLD_WAR_FACTION_NAMES[f]}${owned(f)}`:undefined).filter(Boolean).slice(0,4).join('・')}…`);
   if(m.history.length)out.push(`§7直近の戦歴: ${m.history.slice(-3).map(h=>h.mode==='sim'||h.mode==='return'?`${WORLD_WAR_FACTION_NAMES[h.winner]}が奪取`:h.mode).join('／')}`);
  }}
  else out.push(`§7戦争は停止中。工房の加工は戦争なしでも段階を進めます`);
  return out;
 }
 return {load,create,startIssues,battleBlockers,enable,clear,expand,viewTown,localSector,localMap,sentryTargets,battleInfo,factionTier,situationBoard,tick,onLoad,onDeath,factoryCanProduce,factoryProduced,gunTier,isSpawning:()=>spawning,isEnemy:e=>!!fight?.enemies.has(e?.id),active:()=>!!fight};
}
