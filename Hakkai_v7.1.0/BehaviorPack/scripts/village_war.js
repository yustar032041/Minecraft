import {Difficulty,GameMode,EntityDamageCause} from '@minecraft/server';
import {depositToVillage} from './village_life.js';
import {DEFENSE_PERSONAL_KEY,DEFENSE_PARTY_MAX,defenseBit,readDefensePersonal} from './village_defense_records.js';

// Trial siege: deliberate opt-in, one active village per server. These tags
// belong exclusively to this controller; native attacker AI remains in charge
// of moving and attacking people. No explosions or inventory access here.
export const WAR_TAG='hakkai_village_war_enemy';
// These types are reserved for village raids and outpost expeditions;
// untracked loaded instances, including summons, are removed. Legacy tagged
// vanilla mobs still clean up.
export const PANDEMIC_ENEMY_TYPES=Object.freeze(['hakkai:plague_revenant','hakkai:ash_stalker','hakkai:blight_captain']);
const SERIAL='hakkai:village_war_serial_v1';
const FORCES=[['minecraft:zombie','minecraft:zombie','minecraft:pillager','minecraft:vindicator'],['minecraft:zombie','minecraft:vindicator','minecraft:pillager','minecraft:zombie','minecraft:vindicator'],['minecraft:vindicator','minecraft:zombie','minecraft:pillager','minecraft:vindicator','minecraft:zombie','minecraft:vindicator']];
export const WAR_REALMS=Object.freeze([
 Object.freeze({id:'realm_0',name:'草原の軍勢'}),Object.freeze({id:'realm_1',name:'霧の森の軍勢'}),
 Object.freeze({id:'realm_2',name:'砂の軍勢'}),Object.freeze({id:'realm_3',name:'氷の軍勢'}),
 Object.freeze({id:'realm_4',name:'雷の軍勢'}),Object.freeze({id:'realm_5',name:'地下の軍勢'}),
 Object.freeze({id:'realm_6',name:'空の軍勢'}),Object.freeze({id:'realm_7',name:'時の軍勢'})
]);
export const WAR_FACTIONS=Object.freeze({mixed:'混成軍',raiders:'略奪軍',undead:'亡者軍',pandemic:'疫禍の亡者軍',...Object.fromEntries(WAR_REALMS.map(x=>[x.id,x.name]))});
export function warPlan(faction='mixed',tier=1){
 if(!Object.hasOwn(WAR_FACTIONS,faction)||!Number.isInteger(tier)||tier<1||tier>3)throw Error('invalid war plan');
 const pools={mixed:['minecraft:zombie','minecraft:pillager','minecraft:vindicator'],raiders:['minecraft:pillager','minecraft:vindicator'],undead:['minecraft:zombie','minecraft:husk',...PANDEMIC_ENEMY_TYPES.slice(0,2)],pandemic:PANDEMIC_ENEMY_TYPES.slice(0,2)};
 const realm=/^realm_([0-7])$/.exec(faction);
 if(realm)pools[faction]=[0,1,2].map(i=>`hakkai:foe_${realm[1]}_${i}`);
 const forces=FORCES.map((original,w)=>{
  const row=faction==='mixed'?original.slice():original.map((_,i)=>pools[faction][(i+w)%pools[faction].length]);
  for(let i=1;i<tier;i++)row.push(pools[faction][(i+w)%pools[faction].length]);
  // The last soldier of the last wave is the named captain.
  if(w===2)row[row.length-1]=realm?pools[faction][2]:['undead','pandemic'].includes(faction)?PANDEMIC_ENEMY_TYPES[2]:'minecraft:vindicator';
  return row;
 });
 return {faction,tier,name:WAR_FACTIONS[faction],forces,reward:15+(tier-1)*10,loss:20+(tier-1)*8,breakBudget:12+(tier-1)*4};
}

export const WAR_BREAKABLE=new Set(['minecraft:oak_planks','minecraft:spruce_planks','minecraft:birch_planks','minecraft:dark_oak_planks','minecraft:acacia_planks','minecraft:jungle_planks','minecraft:mangrove_planks','minecraft:cherry_planks','minecraft:bamboo_planks','minecraft:cobblestone','minecraft:stone_bricks','minecraft:oak_fence','minecraft:spruce_fence','minecraft:birch_fence','minecraft:dark_oak_fence','minecraft:acacia_fence','minecraft:jungle_fence','minecraft:mangrove_fence','minecraft:cherry_fence','minecraft:cobblestone_wall','minecraft:stone_brick_wall']);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const supported=id=>id==='minecraft:overworld'||/^hakkai:realm_[0-7]$/.test(id);
const validId=id=>Number.isSafeInteger(id)&&id>0;
const tag=id=>`hakkai_war_${id}`;
// The village's own war ship is manned by village archers (風記の弓兵), who
// hold the deck (rooted by slowness) and shoot monsters from it.
export const CREW_TAG='hakkai_village_war_crew',CREW_TYPES=['hakkai:village_archer'],CREW_ABOARD=2,CREW_TOTAL=6,CREW_INTERVAL=100;
const limit=n=>Number.isSafeInteger(n)?Math.max(0,Math.min(3,n)):0;

// fleet(): optional war-fleet hooks {deckSpot(battleId,side),enlist(entity,ship)}.
// fleetTier(faction,town,planTier): industry tier (0..4) of a side for ships.
// finished(town,end): called after a battle result is saved.
// fortBonus(town): extra defences (0..) from the kingdom policy.
export function setupVillageWar({world,system,townRecord,townSave,safeNear,notice,report=()=>{},canStart=()=>true,syncRecord=(t,data)=>{t.data=data;},fleet,fleetTier=()=>0,finished=()=>{},fortBonus=()=>0}){
 const fl=()=>{try{return typeof fleet==='function'?fleet():fleet;}catch{return undefined;}};
 let battle,spawning=false;const orphans=new Map();
 function removeOrphan(e){
  try{if(e?.isValid)e.remove();}catch(err){report('疫禍の残敵撤去',err);}
  try{if(!e?.isValid)orphans.delete(e?.id);else if(PANDEMIC_ENEMY_TYPES.includes(e.typeId))orphans.set(e.id,e);}catch{}
 }
 function retryOrphans(){for(const e of orphans.values())removeOrphan(e);}
 function record(t){
  const raw=world.getDynamicProperty('hakkai:'+t.key);
  if(raw===undefined)return townRecord(t);
  const data=JSON.parse(String(raw));if(!data||typeof data!=='object'||!Number.isFinite(data.goods))throw Error('invalid village ledger');syncRecord(t,data);return data;
 }
 function save(t,data){townSave(t,data);}
 function players(t){return t.d.getPlayers({location:t.l,maxDistance:48}).filter(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()));}
 function citizens(t){return t.d.getEntities({families:['villager'],location:t.l,maxDistance:32,closest:32}).filter(e=>e.isValid&&(e.typeId==='minecraft:villager'||e.typeId==='minecraft:villager_v2'));}
 function tell(t,text){try{for(const p of t.d.getPlayers({location:t.l,maxDistance:64}))try{if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}catch(err){report('村の戦況通知',err);}}
 function cleanup(t,id){
  // This only reaches loaded entities. entityLoad cleans tagged survivors later.
  for(const e of t.d.getEntities({tags:[WAR_TAG,tag(id)]}))if(e.isValid)e.remove();
  for(const e of t.d.getEntities({tags:[CREW_TAG,tag(id)]}))if(e.isValid)e.remove();
 }
 function recover(t){
  if(battle?.town.key===t.key)return false;
  const old=record(t),saved=old.warBattle;if(saved===undefined)return true;
  if(!validId(saved.id))throw Error('invalid village battle record');
  cleanup(t,saved.id);
  const next={...old,warBattle:undefined,warLast:{id:saved.id,outcome:'interrupted',wave:0,broken:0,losses:0},warWins:old.warWins??0};
  save(t,next);return true;
 }
 function start(t,p,options={}){
  try{
   retryOrphans();if(orphans.size||battle||!canStart()){notice(p,'§e残敵の撤去中か、ほかの戦争や遠征が進行中です');return false;}
   if(!supported(t.d.id)){notice(p,'§e通常世界か八界の村で挑戦してください');return false;}
   if(!p.isValid||p.dimension.id!==t.d.id||distance(p.location,t.l)>=24||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))return false;
   if(world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning){notice(p,'§eピースフルまたはモブのスポーン無効では開始できません');return false;}
   if(!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId)||!citizens(t).length){notice(p,'§e村人と読み込み済みの鐘が必要です');return false;}
   recover(t);const old=record(t),plan=warPlan(options.faction??'mixed',options.tier??1);
   if((old.warWins??0)<(plan.tier===3?3:plan.tier===2?1:0)){notice(p,'§e勝利を重ねると次の難度が解放されます');return false;}
   const previous=world.getDynamicProperty(SERIAL),serial=previous===undefined?0:previous;
   if(!Number.isSafeInteger(serial)||serial<0||serial>=Number.MAX_SAFE_INTEGER)throw Error('invalid battle serial');
   const baseDamage=readDamage(old,t).length;
   const id=serial+1;world.setDynamicProperty(SERIAL,id);
   save(t,{...old,warBattle:{id,faction:plan.faction,tier:plan.tier}});
   battle={id,town:t,townKey:t.key,townDimension:t.d.id,townLocation:{...t.l},plan,baseDamage,phase:'warning',wave:0,pending:[],enemies:new Map(),crew:new Map(),crewSpawned:0,crewNext:0,participants:new Set(),partyRevision:0,destroyed:0,losses:0,damage:[],fort:limit((Number.isSafeInteger(old.warFort)?old.warFort:0)+(()=>{try{const n=fortBonus(t);return Number.isSafeInteger(n)?n:0;}catch{return 0;}})()),next:system.currentTick+600,deadline:system.currentTick+12600,emptySince:undefined,breaches:new Map(),cooldowns:new Map(),infectionCooldowns:new Map(),end:undefined};
   tell(t,`§c${plan.name}（難度${plan.tier}）接近！ 30秒後に襲撃。村人や建物が実際に危険です。防衛の任意参加は鐘の村戦争画面から。`);return true;
  }catch(e){report('村の戦争開始',e);notice(p,'§e戦争を開始できません。村の記録を確認してください');return false;}
 }
 function partyContext(t,p){try{
  const b=battle;if(!b||b.end||t?.key!==b.townKey||t.d.id!==b.townDimension||distance(t.l,b.townLocation)!==0||!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||p.dimension.id!==t.d.id||distance(p.location,t.l)>=24||!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))return;
  const playerId=p.id,raw=world.getDynamicProperty('hakkai:'+t.key),saved=record(t).warBattle;
  if(battle!==b||b.end||saved?.id!==b.id||saved.faction!==b.plan.faction||saved.tier!==b.plan.tier||world.getDynamicProperty('hakkai:'+t.key)!==raw||!p.isValid||p.id!==playerId||p.typeId!=='minecraft:player'||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||p.dimension.id!==t.d.id||distance(p.location,t.l)>=24||!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))return;
  if(battle!==b||b.end||!p.isValid||p.id!==playerId||world.getDynamicProperty('hakkai:'+t.key)!==raw)return;
  return b;
 }catch{return;}}
 function partyView(t,p){const b=partyContext(t,p);return b?{id:b.id,count:b.participants.size,joined:b.participants.has(p.id),revision:b.partyRevision}:undefined;}
 function battleBrief(t,p,expectedId){
  const b=partyContext(t,p);if(!b||b.id!==expectedId)return;
  const names={'minecraft:zombie':'ゾンビ','minecraft:husk':'ハスク','minecraft:pillager':'略奪者','minecraft:vindicator':'ヴィンディケーター','hakkai:plague_revenant':'苔鎧兵','hakkai:ash_stalker':'灰歩き','hakkai:blight_captain':'災冠隊長'};
  const describe=list=>{const groups=new Map();for(const id of list)groups.set(id,(groups.get(id)??0)+1);return [...groups].map(([id,n])=>`${names[id]??id}×${n}`).join('、');};
  const phase=b.phase==='warning'?`襲撃警告中：残り約${Math.max(0,Math.ceil((b.next-system.currentTick)/20))}秒`:`第${b.wave}陣｜未出現${b.pending.length}・追跡中${b.enemies.size}`;
  const waves=b.plan.forces.map((row,i)=>`第${i+1}陣：${describe(row)}`).join('\n');
  const body=`${b.plan.name}｜難度${b.plan.tier}\n${phase}\n参加${b.participants.size}/${DEFENSE_PARTY_MAX}人｜破壊${b.destroyed}｜敵の攻撃による村人被害${b.losses}\n\n【当初の編成予定】\n${waves}\n\n追跡数と予定は表示時点の記録で、生存や全敵の位置・安全を保証しません。出現失敗・中断や状況の変化があります。通常攻撃は参加者以外にも及びます。`;
  return partyContext(t,p)===b?body:undefined;
 }
 function changeParty(t,p,joining,expectedId,expectedRevision){
  if(typeof joining!=='boolean')return 'invalid';const b=partyContext(t,p);
  if(!b||b.id!==expectedId||expectedRevision!==undefined&&b.partyRevision!==expectedRevision||b.partyRevision>=Number.MAX_SAFE_INTEGER)return 'invalid';
  if(joining){if(b.participants.has(p.id))return 'already';if(b.participants.size>=DEFENSE_PARTY_MAX)return 'full';b.participants.add(p.id);b.partyRevision++;return 'joined';}
  if(!b.participants.has(p.id))return 'not_joined';b.participants.delete(p.id);b.partyRevision++;return 'left';
 }
 function leave(id){const b=battle;if(typeof id==='string'&&b?.participants.delete(id))b.partyRevision=Math.min(Number.MAX_SAFE_INTEGER,b.partyRevision+1);}
 function end(outcome){
  const b=battle;if(!b||b.end)return;
  b.ending=true;b.end={outcome,wave:b.wave,broken:b.destroyed,losses:b.losses,faction:b.plan.faction,tier:b.plan.tier};b.breaches.clear();
  try{
   if(outcome==='victory')try{b.victors=players(b.town).filter(p=>p.typeId==='minecraft:player'&&b.participants.has(p.id)).map(player=>({id:player.id,player}));}catch(err){report('村の防衛参加者',err);b.victors=[];}
   tell(b.town,`§e村の戦争 ${outcome==='victory'?'勝利':outcome==='defeat'?'敗北':'中断'}。記録を保存します。`);
  }finally{b.ending=false;}
 }
 function recordVictors(b){
  if(b.end?.outcome!=='victory')return;
  for(const {id,player:p} of b.victors??[])try{
   if(!p?.isValid||p.id!==id||p.typeId!=='minecraft:player'||!b.participants.has(id)||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))continue;
   const before=readDefensePersonal(p),after=before|defenseBit(b.plan.faction);if(before===after)continue;
   const committed=record(b.town),last=committed.warLast;if(committed.warBattle!==undefined||last?.id!==b.id||last.outcome!=='victory'||last.faction!==b.plan.faction||last.tier!==b.plan.tier||battle!==b||!p.isValid||p.id!==id||!b.participants.has(id)||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||readDefensePersonal(p)!==before)continue;
   p.setDynamicProperty(DEFENSE_PERSONAL_KEY,after);if(readDefensePersonal(p)!==after)throw Error('personal defense write not confirmed');
   notice(p,'§b村の防衛記録を追加しました');
  }catch(err){report('村の個人防衛記録',err);try{notice(p,'§e個人の防衛記録を確認できませんでした');}catch{}}
 }
 function finish(){
  const b=battle;if(!b?.end||b.settling||b.ending)return;b.settling=true;
  try{
   cleanup(b.town,b.id);
   const old=record(b.town);
   if(old.warLast?.id!==b.id){
    if(old.warBattle?.id!==b.id)throw Error('village battle record changed');
    const win=b.end.outcome==='victory',lose=b.end.outcome==='defeat',goods=Math.max(0,Math.min(200,Math.floor(old.goods)+(win?b.plan.reward:lose?-(Math.max(5,b.plan.loss-b.fort*3)):0)));
    const past=readDamage(old,b.town),merged=new Map(past.map(x=>[`${x.x},${x.y},${x.z}`,x]));
    for(const x of b.damage)merged.set(`${x.x},${x.y},${x.z}`,x);
    const history=Array.isArray(old.warHistory)?old.warHistory.filter(x=>x&&validId(x.id)).slice(-9):[];
    const last={id:b.id,...b.end};history.push(last);
    save(b.town,{...old,goods,warBattle:undefined,warLast:last,warHistory:history,warDamage:[...merged.values()].slice(-48),warWins:(Number.isSafeInteger(old.warWins)?old.warWins:0)+(win?1:0),warNewcomers:Math.min(6,(Number.isSafeInteger(old.warNewcomers)?Math.max(0,old.warNewcomers):0)+b.losses),warFort:lose?Math.max(0,limit(old.warFort)-1):limit(old.warFort)});
   }
   const committed=record(b.town),last=committed.warLast;if(committed.warBattle!==undefined||last?.id!==b.id||last.outcome!==b.end.outcome||last.faction!==b.plan.faction||last.tier!==b.plan.tier)throw Error('village battle result not confirmed');
   recordVictors(b);tell(b.town,'§6戦争の結果を村の台帳へ保存しました。');battle=undefined;
   try{finished(b.town,b.end);}catch(err){report('村の戦後処理',err);}
  }catch(e){report('村の戦争終了と保存',e);}finally{b.settling=false;}
 }
 // Recorded positions are exclusively this feature's whitelisted strikes.
 // Reject corrupt entries instead of accepting arbitrary world edits.
 function readDamage(data,t){
  const entries=data.warDamage??[];if(!Array.isArray(entries)||entries.length>48)throw Error('invalid war damage list');
  for(const x of entries)if(!x||!WAR_BREAKABLE.has(x.type)||!['x','y','z'].every(k=>Number.isSafeInteger(x[k]))||distance(x,t.l)>24)throw Error('invalid war repair position');
  return entries;
 }
 function useSupplies(b){
  const old=record(b.town),supply=Number.isSafeInteger(old.warFood)?Math.max(0,Math.min(9,old.warFood)):0;
  if(!supply)return;
  // Persist first, once per wave: a failed/ambiguous write cannot grant free
  // repeated healing. Native effect failures can still spend the supply.
  if(old.warAid?.id===b.id&&old.warAid?.wave===b.wave)return;
  save(b.town,{...old,warFood:supply-1,warAid:{id:b.id,wave:b.wave}});
  let helped=0;for(const v of citizens(b.town))try{v.addEffect('regeneration',160,{amplifier:0,showParticles:false});helped++;}catch{}
  tell(b.town,`§a救護物資を1使用。村人${helped}人に再生を試みました。`);
 }
 function repair(p,t,container,expected){
  try{
   if(battle||!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||p.dimension?.id!==t.d.id||distance(p.location,t.l)>=24||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))return 'unavailable';
   const old=record(t),entries=readDamage(old,t);if(!entries.length)return 'empty';
   const d=t.d,key=t.key,bell={...t.l},id=p.id,raw=world.getDynamicProperty('hakkai:'+key),snapshot=JSON.stringify(townRecord(t));
   const live=()=>!battle&&p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&p.dimension?.id===d.id&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())&&distance(p.location,bell)<24&&t.key===key&&t.d===d&&distance(t.l,bell)===0&&d.isChunkLoaded(bell)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(bell)?.typeId);
   const context=()=>live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(townRecord(t))===snapshot;
   for(let i=0;i<entries.length;i++){
    const target=entries[i];if(!expected||!['x','y','z','type'].every(k=>target[k]===expected[k]))continue;const at={x:target.x,y:target.y,z:target.z},center={x:at.x+.5,y:at.y+.5,z:at.z+.5};
    const empty=()=>d.isChunkLoaded(at)&&d.getBlock(at)?.isAir===true&&!d.getPlayers({location:center,maxDistance:1.5}).length&&!d.getEntities({location:center,maxDistance:1.5}).length;
    if(!context()||!empty()||!context())return 'blocked';
    const next={...old,warDamage:entries.filter((_,n)=>n!==i)},nextRaw=JSON.stringify(next);let blockAttempted=false,saveAttempted=false;
    const ok=depositToVillage(container,target.type,1,()=>{
     // Native inventory writes can trigger changes; do not overwrite a new
     // ledger, new war, changed bell, occupied block or moving player.
     if(!context()||!empty()||!context())throw Error('repair context changed');
     const destination=d.getBlock(at);if(!destination?.isAir||!context()||!destination.isAir)throw Error('repair position changed');
     blockAttempted=true;destination.setType(target.type);
     if(!context()||!d.isChunkLoaded(at)||d.getBlock(at)?.typeId!==target.type||d.getPlayers({location:center,maxDistance:1.5}).length||d.getEntities({location:center,maxDistance:1.5}).length||!context())throw Error('repair context changed after placement');
     saveAttempted=true;save(t,next);
     if(!live()||world.getDynamicProperty('hakkai:'+key)!==nextRaw||!d.isChunkLoaded(at)||d.getBlock(at)?.typeId!==target.type||d.getPlayers({location:center,maxDistance:1.5}).length||d.getEntities({location:center,maxDistance:1.5}).length||!live()||world.getDynamicProperty('hakkai:'+key)!==nextRaw)throw Error('repair save not confirmed');
    },report,()=>{
     let failure;
     try{if(blockAttempted){
      if(!d.isChunkLoaded(at))throw Error('repair location unloaded during rollback');
      const current=d.getBlock(at);if(current?.typeId===target.type)current.setType('minecraft:air');else if(!current?.isAir)throw Error('repair position changed during rollback');
     }}catch(err){failure=err;}
     // Only undo our own durable write. Never overwrite a different later
     // ledger when validation failed before writing or a callback changed it.
     // Even if block rollback failed, independently attempt ledger recovery.
     try{if(saveAttempted&&world.getDynamicProperty('hakkai:'+key)===nextRaw)save(t,old);}catch(err){failure??=err;}
     if(failure)throw failure;
    });
    return ok?'repaired':'failed';
   }
   return 'blocked';
  }catch(err){report('戦争の建材修復',err);return 'failed';}
 }
 function damageList(t){return readDamage(record(t),t).map(x=>({...x}));}
 function pruneDamage(t){
  if(battle)return 0;const old=record(t),entries=readDamage(old,t),keep=entries.filter(x=>{
   try{return !t.d.isChunkLoaded(x)||t.d.getBlock(x)?.isAir!==false;}catch{return true;}
  });
  if(entries.length!==keep.length)save(t,{...old,warDamage:keep});return entries.length-keep.length;
 }
 function onDeath({deadEntity,damageSource}){
  if(deadEntity?.typeId==='minecraft:player')leave(deadEntity.id);
  const b=battle;if(!b||b.end||!deadEntity)return;
  if(b.enemies.has(deadEntity.id)){b.enemies.delete(deadEntity.id);b.breaches.delete(deadEntity.id);return;}
  if(b.crew?.has(deadEntity.id)){b.crew.delete(deadEntity.id);return;}
  if((deadEntity.typeId==='minecraft:villager'||deadEntity.typeId==='minecraft:villager_v2')&&deadEntity.dimension?.id===b.town.d.id&&distance(deadEntity.location,b.town.l)<=32){
   let source=damageSource?.damagingEntity?.id;
   if(!b.enemies.has(source))try{source=damageSource?.damagingProjectile?.getComponent('minecraft:projectile')?.owner?.id;}catch{}
   if(b.enemies.has(source)){b.losses++;tell(b.town,'§c敵軍の攻撃で村人が倒れました！');}
  }
 }
 // Poison is not contagious and never converts mobs: only a direct hit from
 // a tracked pandemic attacker may affect a player or villager. Preserve any
 // stronger/longer existing effect and cap the per-battle cooldown map.
 function onHurt({hurtEntity:target,damageSource:source}){
  const b=battle;if(!b||b.end||b.plan.faction!=='pandemic'||source?.cause!==EntityDamageCause.entityAttack||!b.enemies.has(source.damagingEntity?.id)||!target?.isValid||!['minecraft:player','minecraft:villager','minecraft:villager_v2'].includes(target.typeId))return;
  try{
   if(target.typeId==='minecraft:player'&&![GameMode.Survival,GameMode.Adventure].includes(target.getGameMode()))return;
   const t=system.currentTick,cd=b.infectionCooldowns;if(t<(cd.get(target.id)??0))return;
   for(const [id,until] of cd)if(until<=t)cd.delete(id);if(cd.size>=64&&!cd.has(target.id))return;
   const old=target.getEffect('poison');if(old&&(old.amplifier>0||old.amplifier===0&&old.duration>=100))return;
   target.addEffect('poison',100,{amplifier:0,showParticles:true});cd.set(target.id,t+200);
  }catch(err){report('疫禍の感染効果',err);}
 }
 function stopPandemic(t){if(!battle||battle.end||(t&&battle.town.key!==t.key)||battle.plan.faction!=='pandemic')return false;end('interrupted');return true;}
 function onLoad(e,ownedByOutpost=false){try{
  if(!e?.isValid||spawning||battle?.enemies.has(e.id)||ownedByOutpost)return;
  if(PANDEMIC_ENEMY_TYPES.includes(e.typeId))removeOrphan(e);
  else if(e.hasTag(WAR_TAG))e.remove(); // old and other tagged war mobs
  else if(e.hasTag(CREW_TAG)&&!battle?.crew?.has(e.id))e.remove(); // crew of an ended battle
 }catch(err){report('村の戦争残敵の除去',err);}}
 function spawn(b,t){
  const d=b.town.d,c=b.town.l,offsets=[[16,0],[-16,0],[0,16],[0,-16],[13,13],[-13,13],[13,-13],[-13,-13]];
  // Soldiers other than the captain may board their side's warship deck.
  let deck;if(!(b.wave===3&&b.pending.length===1))try{deck=fl()?.deckSpot?.(`vw${b.id}`,'a');}catch{deck=undefined;}
  for(let i=deck?-1:0;i<offsets.length;i++){
   let at;
   if(i<0){at=deck.location;if(!d.isChunkLoaded(at)||d.getPlayers({location:at,maxDistance:3}).length)continue;}
   else{
    const [x,z]=offsets[(i+b.wave+b.pending.length)%offsets.length],candidate={x:c.x+x,y:c.y,z:c.z+z};
    if(!d.isChunkLoaded(candidate))continue;
    at=safeNear(d,candidate,2);if(!at||distance(at,c)<12||distance(at,c)>24||!d.isChunkLoaded(at))continue;
    if(d.getPlayers({location:at,maxDistance:5}).length||d.getEntities({families:['villager'],location:at,maxDistance:4}).length)continue;
   }
   const type=b.pending[0];let e;
   try{
    spawning=true;e=d.spawnEntity(type,at);if(!e?.isValid)throw Error('spawned attacker unavailable');
    e.addTag(WAR_TAG);e.addTag(tag(b.id));
    // These same raid-only mobs may also appear in the undead faction, but
    // only the pandemic receives the enhanced effects and contact poison.
    // Failed setup removes the entity instead of silently spawning a weak one.
    if(b.plan.faction==='pandemic'){
     const captain=b.wave===3&&b.pending.length===1;
     e.addEffect('health_boost',12000,{amplifier:captain?45:30,showParticles:false});
     e.addEffect('resistance',12000,{amplifier:captain?2:1,showParticles:false});
     e.addEffect('strength',12000,{amplifier:2,showParticles:false});
     e.addEffect('fire_resistance',12000,{amplifier:0,showParticles:false});
     const health=e.getComponent('minecraft:health');if(!health||!Number.isFinite(health.effectiveMax))throw Error('pandemic health unavailable');health.setCurrentValue(health.effectiveMax);
     e.nameTag=captain?'§4疫禍の亡者隊長':'§c疫禍の亡者';
    }
    // Only these opt-in raid participants get a native villager target. The
    // ordinary wild creatures keep their original player-only targeting.
    if(/^hakkai:foe_[0-7]_[0-2]$/.test(type))e.triggerEvent('hakkai:village_war');
    if(b.wave===3&&b.pending.length===1){
     try{e.nameTag=`§c${b.plan.name}の隊長`;if(b.plan.tier>1)e.addEffect('strength',12000,{amplifier:b.plan.tier-2,showParticles:false});}catch{}
     tell(b.town,`§4${b.plan.name}の隊長が出現！`);
    }
    if(i<0)try{fl()?.enlist?.(e,deck.ship);}catch{}
    b.enemies.set(e.id,e);b.pending.shift();b.next=t+30;return true;
   }catch(err){if(PANDEMIC_ENEMY_TYPES.includes(type))removeOrphan(e);else try{if(e?.isValid)e.remove();}catch{}report('敵軍の出現',err);return false;}finally{spawning=false;}
  }
  return false;
 }
 // Village patrols man the village's war ship (2 aboard, 6 per battle).
 // Patrols retire on their own timer; fresh ones replace them.
 function crewStep(b,t){
  for(const [id,e] of b.crew)if(!e?.isValid)b.crew.delete(id);
  if(t<b.crewNext||b.crew.size>=CREW_ABOARD||b.crewSpawned>=CREW_TOTAL)return;
  let deck;try{deck=fl()?.deckSpot?.(`vw${b.id}`,'b');}catch{deck=undefined;}if(!deck)return;
  const d=b.town.d;b.crewNext=t+CREW_INTERVAL;
  if(!d.isChunkLoaded(deck.location))return;
  let e;
  try{
   spawning=true;e=d.spawnEntity(CREW_TYPES[b.crewSpawned%CREW_TYPES.length],deck.location);if(!e?.isValid)throw Error('crew unavailable');
   e.addTag(CREW_TAG);e.addTag(tag(b.id));b.crew.set(e.id,e);b.crewSpawned++;
   try{e.addEffect('slowness',12000,{amplifier:6,showParticles:false});}catch{}
   try{fl()?.enlist?.(e,deck.ship);}catch{}
   if(b.crewSpawned===1)tell(b.town,'§b村の見回りが村の軍船に乗り込みました！');
  }catch(err){try{if(e?.isValid)e.remove();}catch{}b.crew.delete(e?.id);report('村の軍船の乗員',err);}finally{spawning=false;}
 }
 function strikeStructures(b,t){
  const d=b.town.d;if(world.gameRules.mobGriefing!==true||b.destroyed>=Math.max(3,b.plan.breakBudget-b.fort*2)||b.baseDamage+b.damage.length>=48)return;
  for(const [id,q] of b.breaches){
   if(t<q.at)continue;b.breaches.delete(id);const e=b.enemies.get(id);
   try{
    if(!e?.isValid||!d.isChunkLoaded(q.pos)||distance(e.location,q.pos)>2.5||distance(q.pos,b.town.l)>24)continue;
    const block=d.getBlock(q.pos);if(block?.typeId!==q.type||!WAR_BREAKABLE.has(block.typeId)||world.gameRules.mobGriefing!==true)continue;
    // Persist a repair candidate before the destructive write. An interruption
    // can leave a candidate for a block that was never destroyed; prune it only
    // on explicit request, never overwrite an occupied position.
    const old=record(b.town),entries=readDamage(old,b.town),candidate={...q.pos,type:q.type};
    if(entries.length>=48)return;
    save(b.town,{...old,warDamage:[...entries.filter(x=>x.x!==q.pos.x||x.y!==q.pos.y||x.z!==q.pos.z),candidate]});
    b.destroyed++;b.damage.push(candidate);block.setType('minecraft:air');b.cooldowns.set(id,t+120);
    try{d.spawnParticle('minecraft:basic_smoke_particle',{x:q.pos.x+.5,y:q.pos.y+.5,z:q.pos.z+.5});}catch{}
    try{d.playSound('dig.stone',q.pos,{volume:.7});}catch{}
    if(b.destroyed>=Math.max(3,b.plan.breakBudget-b.fort*2)||b.baseDamage+b.damage.length>=48)return;
   }catch(err){report('敵軍の破壊攻撃',err);end('interrupted');return;}
  }
  // One announced strike at a time; no remote or arbitrary block searches.
  if(b.breaches.size)return;
  for(const [id,e] of b.enemies){
   if(!e.isValid||t<(b.cooldowns.get(id)??0))continue;
   const pos=e.location,x=Math.floor(pos.x),y=Math.floor(pos.y),z=Math.floor(pos.z);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const dy of [0,1])try{
    const q={x:x+dx,y:y+dy,z:z+dz};if(!d.isChunkLoaded(q)||distance(q,b.town.l)>24||distance(pos,q)>2.5)continue;
    const block=d.getBlock(q);if(!WAR_BREAKABLE.has(block?.typeId))continue;
    b.breaches.set(id,{pos:q,type:block.typeId,at:t+40});
    try{e.playAnimation('animation.humanoid.attack');}catch{}
    try{d.spawnParticle('minecraft:basic_smoke_particle',{x:q.x+.5,y:q.y+.6,z:q.z+.5});}catch{}
    tell(b.town,'§c敵軍が近くの壁や建材を攻撃！ 2秒後に破壊されます。');return;
   }catch{}
  }
 }
 function tick(t){
  retryOrphans();const b=battle;if(!b)return;if(b.end){finish();return;}
  if(orphans.size){end('interrupted');return;}
  try{
   const d=b.town.d;if(t>=b.deadline){end('defeat');return;}if(world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning){end('interrupted');return;}
   if(!d.isChunkLoaded(b.town.l)){end('interrupted');return;}
   if(!['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(b.town.l)?.typeId)||!citizens(b.town).length){end('defeat');return;}
   if(!players(b.town).length){b.emptySince??=t;if(t-b.emptySince>=600){end('defeat');return;}}else b.emptySince=undefined;
   for(const e of b.enemies.values())if(!e.isValid){end('interrupted');return;}
   if(b.phase==='warning'&&t>=b.next){b.phase='wave';b.wave=1;b.pending=b.plan.forces[0].slice();b.next=t;useSupplies(b);tell(b.town,'§c敵軍の第一陣が襲来！');}
   crewStep(b,t);
   if(b.phase!=='wave')return;
   if(b.pending.length&&b.enemies.size<5&&t>=b.next){
    if(!spawn(b,t)){b.failures=(b.failures??0)+1;b.next=t+40;if(b.failures>=15){end('interrupted');return;}}else b.failures=0;
   }
   strikeStructures(b,t);if(b.end)return;
   if(!b.pending.length&&!b.enemies.size){
    if(b.wave>=b.plan.forces.length){end(b.plan.faction==='pandemic'&&!players(b.town).length?'interrupted':'victory');return;}
    b.wave++;b.pending=b.plan.forces[b.wave-1].slice();b.next=t+100;useSupplies(b);tell(b.town,`§e次は第${b.wave}陣。5秒後に出現します。`);
   }
  }catch(e){report('村の戦争進行',e);end('interrupted');}
 }
 function status(t){const b=battle;if(b?.town.key!==t.key)return undefined;return b.end?'結果の保存中':b.phase==='warning'?`敵軍接近・${Math.max(0,Math.ceil((b.next-system.currentTick)/20))}秒`:`第${b.wave}陣 残${b.pending.length+b.enemies.size}体 / 破壊${b.destroyed} / 村人被害${b.losses}`;}
 // Read-only view of the running raid for the war fleet (see war_fleet.js).
 // Attackers gather east of the bell; the village builds beside its bell.
 function battleInfo(){
  const b=battle;if(!b||b.end)return undefined;const t=b.town,l=b.townLocation,f=b.plan.faction;
  const tierOf=(faction,planTier)=>{try{const n=fleetTier(faction,t,planTier);return Number.isInteger(n)?n:0;}catch{return 0;}};
  return {id:`vw${b.id}`,d:t.d,at:{...l},
   sides:[{side:'a',faction:f,tier:tierOf(f,b.plan.tier),anchor:{x:l.x+26,y:l.y,z:l.z},facing:2},{side:'b',faction:'alliance',tier:tierOf('alliance',0),anchor:{...l},facing:0}],
   units:()=>[...[...b.enemies.values()].filter(e=>e?.isValid).map(entity=>({entity,side:'a',faction:f})),...citizens(t).map(entity=>({entity,side:'b',faction:'alliance'})),...[...b.crew.values()].filter(e=>e?.isValid).map(entity=>({entity,side:'b',faction:'alliance'}))],
   hostilePlayers:team=>team===f?players(t):[]};
 }
 return {start,tick,battleInfo,activeTown:()=>battle&&!battle.end?battle.town:undefined,onDeath,onHurt,onLoad,leave,partyView,battleBrief,changeParty,stopPandemic,recover,status,repair,damageList,pruneDamage,damageCount:t=>readDamage(record(t),t).length,isSpawning:()=>spawning,isEnemy:e=>Boolean(battle?.enemies.has(e?.id)),active:()=>Boolean(battle)};
}
