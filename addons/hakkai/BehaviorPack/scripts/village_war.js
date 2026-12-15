import {Difficulty,GameMode,EntityDamageCause,ItemStack} from '@minecraft/server';
import {spawnDuelist,DUELIST_ALLY_TAG,DUELIST_ARMS} from './war_duelist.js';
import {depositToVillage} from './village_life.js';
import {DEFENSE_PERSONAL_KEY,DEFENSE_PARTY_MAX,defenseBit,readDefensePersonal} from './village_defense_records.js';
import {settleMissing,isLive} from './war_missing.js';
import {fameLevelOf,fameCooldown} from './fame.js';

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
// 作戦：開始前に選ぶ。報酬倍率・敵の陣数・防衛・指揮点が変わる。
export const WAR_TACTICS=Object.freeze({
 standard:Object.freeze({name:'迎撃',detail:'標準の防衛。指揮点2から開始。',reward:1}),
 fortify:Object.freeze({name:'籠城',detail:'防衛準備+1（破壊上限が減る）。報酬は8割。',reward:.8}),
 ambush:Object.freeze({name:'奇襲',detail:'警告は15秒。第一陣は鈍足・弱体化で現れる。報酬1.1倍。',reward:1.1}),
 allout:Object.freeze({name:'総力戦',detail:'敵が1陣増える。指揮点+3。報酬1.5倍。',reward:1.5})
});
// 号令：戦闘中に指揮点を使う（敵を倒すと1、侍大将3、将軍6、武人2）。
export const WAR_COMMANDS=Object.freeze([
 Object.freeze({id:'volley',name:'一斉射撃',cost:2,cooldown:400,detail:'鐘から28ブロック以内の敵最大8体に矢の雨。'}),
 Object.freeze({id:'rally',name:'鬨の声',cost:2,cooldown:600,detail:'防衛中のプレイヤーに攻撃力・移動速度上昇（20秒）、村人に再生。'}),
 Object.freeze({id:'ward',name:'防衛線',cost:2,cooldown:600,detail:'鐘から12ブロック以内の敵を押し返し、鈍足と弱体化（10秒）。'}),
 Object.freeze({id:'reinforce',name:'援軍',cost:3,cooldown:900,detail:'村の見張り2人が鐘の近くに駆けつける。'}),
 Object.freeze({id:'artillery',name:'砲撃',cost:4,cooldown:1200,detail:'最も手強い敵（敵将・侍大将を優先）へ大砲の援護射撃。'})
]);
// 村の名声（戦勝で加算）と格。
export const RENOWN_STEPS=Object.freeze([0,3,8,15,25,40]);
export const RENOWN_NAMES=Object.freeze(['無名の村','守りの村','武勇の村','堅城の村','英雄の里','天下の砦']);
export function renownLevel(n){const v=Number.isSafeInteger(n)?n:0;let l=0;for(let i=0;i<RENOWN_STEPS.length;i++)if(v>=RENOWN_STEPS[i])l=i;return l;}
// 武人の札：'duelist:<武器0-4>:<階級0-2>[:siege]'。
export const duelistToken=(arms,rank,siege=false)=>`duelist:${((arms%5)+5)%5}:${rank}${siege?':siege':''}`;
export function parseDuelistToken(type){
 const m=/^duelist:([0-4]):([0-2])(:siege)?$/.exec(String(type));
 return m?{arms:Number(m[1]),rank:Number(m[2]),siege:!!m[3]}:undefined;
}
export function duelistName(type){const x=parseDuelistToken(type);return x?`${x.siege?'攻城兵':['武人','侍大将','将軍'][x.rank]}（${DUELIST_ARMS[x.arms]}）`:undefined;}
export function warPlan(faction='mixed',tier=1,{tactic='standard'}={}){
 if(!Object.hasOwn(WAR_FACTIONS,faction)||!Number.isInteger(tier)||tier<1||tier>3||!Object.hasOwn(WAR_TACTICS,tactic))throw Error('invalid war plan');
 const pools={mixed:['minecraft:zombie','minecraft:pillager','minecraft:vindicator'],raiders:['minecraft:pillager','minecraft:vindicator'],undead:['minecraft:zombie','minecraft:husk',...PANDEMIC_ENEMY_TYPES.slice(0,2)],pandemic:PANDEMIC_ENEMY_TYPES.slice(0,2)};
 const realm=/^realm_([0-7])$/.exec(faction);
 if(realm)pools[faction]=[0,1,2].map(i=>`hakkai:foe_${realm[1]}_${i}`);
 // 疫禍の亡者軍は物語用の特殊編成のまま（武人なし・3陣）。
 const general=faction!=='pandemic',waves=general?2+tier+(tactic==='allout'?1:0):3;
 const seed=realm?Number(realm[1]):Object.keys(WAR_FACTIONS).indexOf(faction);
 const forces=Array.from({length:waves},(_,w)=>{
  const original=FORCES[Math.min(w,2)],last=w===waves-1;
  const row=faction==='mixed'?original.slice():original.map((_,i)=>pools[faction][(i+w)%pools[faction].length]);
  for(let i=1;i<tier;i++)row.push(pools[faction][(i+w)%pools[faction].length]);
  // The last native soldier of the last wave is the named captain.
  if(last)row[row.length-1]=realm?pools[faction][2]:['undead','pandemic'].includes(faction)?PANDEMIC_ENEMY_TYPES[2]:'minecraft:vindicator';
  if(general){
   const soldiers=w===0?(tier>=3?2:1):w<3?2:3,mid=[];
   for(let i=0;i<soldiers;i++)mid.push(duelistToken(seed+w+i,0));
   if(tier>=2&&w>=1)mid.push(duelistToken(3,0,true)); // 攻城兵（大槌）
   if(w>=2&&!last)mid.push(duelistToken(seed+w,1));   // 侍大将
   row.splice(last?row.length-1:row.length,0,...mid);
   // 最終陣の最後は敵将（難度1は侍大将、難度2以上は将軍）。
   if(last)row.push(duelistToken(seed,tier>=2?2:1));
  }
  return row;
 });
 const t=WAR_TACTICS[tactic],base=15+(tier-1)*10+(waves-3)*5;
 return {faction,tier,tactic,name:WAR_FACTIONS[faction],forces,general,reward:Math.round(base*t.reward),loss:20+(tier-1)*8,breakBudget:12+(tier-1)*4,maxAlive:general?5+tier*2:5,deadline:general?6000+waves*2400:12600,command:tactic==='allout'?5:2};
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
export function setupVillageWar({world,system,townRecord,townSave,safeNear,notice,report=()=>{},canStart=()=>true,syncRecord=(t,data)=>{t.data=data;},fleet,fleetTier=()=>0,finished=()=>{},fortBonus=()=>0,commandBonus=()=>0,fame=()=>{}}){
 const fl=()=>{try{return typeof fleet==='function'?fleet():fleet;}catch{return undefined;}};
 // 戦場の広さ（v7.2.3 で拡大）。鐘からこの距離に人がいれば「村にいる」。
 // 敵が LEASH_RANGE より遠くへ行き、近くに人がいなければ村の近くへ連れ戻す。
 const PRESENCE_RANGE=80,LEASH_RANGE=40;
 // 戦争中に村人を数える範囲（v7.2.3で32→128）。村人が見つからなくても、すぐには敗北にしない。
 const FOLK_RANGE=128,FOLK_GRACE=200;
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
 function players(t){return t.d.getPlayers({location:t.l,maxDistance:PRESENCE_RANGE}).filter(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()));}
 function citizens(t,range=32){return t.d.getEntities({families:['villager'],location:t.l,maxDistance:range,closest:64}).filter(e=>e.isValid&&(e.typeId==='minecraft:villager'||e.typeId==='minecraft:villager_v2'));}
 function tell(t,text){try{for(const p of t.d.getPlayers({location:t.l,maxDistance:PRESENCE_RANGE}))try{if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}catch(err){report('村の戦況通知',err);}}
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
   recover(t);const old=record(t),plan=warPlan(options.faction??'mixed',options.tier??1,{tactic:options.tactic??'standard'});
   const previous=world.getDynamicProperty(SERIAL),serial=previous===undefined?0:previous;
   if(!Number.isSafeInteger(serial)||serial<0||serial>=Number.MAX_SAFE_INTEGER)throw Error('invalid battle serial');
   const baseDamage=readDamage(old,t).length;
   const id=serial+1;world.setDynamicProperty(SERIAL,id);
   save(t,{...old,warBattle:{id,faction:plan.faction,tier:plan.tier,tactic:plan.tactic}});
   battle={id,town:t,townKey:t.key,townDimension:t.d.id,townLocation:{...t.l},plan,baseDamage,phase:'warning',wave:0,pending:[],enemies:new Map(),crew:new Map(),crewSpawned:0,crewNext:0,participants:new Set(),partyRevision:0,destroyed:0,losses:0,damage:[],fort:limit((Number.isSafeInteger(old.warFort)?old.warFort:0)+(()=>{try{const n=fortBonus(t);return Number.isSafeInteger(n)?n:0;}catch{return 0;}})())+(plan.tactic==='fortify'?1:0),next:system.currentTick+(plan.tactic==='ambush'?300:600),deadline:system.currentTick+plan.deadline,command:(plan.command??0)+(()=>{try{const n=commandBonus(t);return Number.isSafeInteger(n)?Math.max(0,Math.min(4,n)):0;}catch{return 0;}})(),commandReady:{},guards:new Map(),siege:new Set(),generalId:undefined,generalSlain:false,kills:0,commandHinted:false,emptySince:undefined,breaches:new Map(),cooldowns:new Map(),infectionCooldowns:new Map(),end:undefined};
   tell(t,`§c${plan.name}（難度${plan.tier}・作戦「${WAR_TACTICS[plan.tactic].name}」）接近！ ${plan.tactic==='ambush'?15:30}秒後に襲撃・全${plan.forces.length}陣。村人や建物が実際に危険です。防衛の任意参加と号令は鐘の村戦争画面から。`);return true;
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
  const describe=list=>{const groups=new Map();for(const id of list)groups.set(id,(groups.get(id)??0)+1);return [...groups].map(([id,n])=>`${names[id]??duelistName(id)??id}×${n}`).join('、');};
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
  b.ending=true;b.end={outcome,wave:b.wave,broken:b.destroyed,losses:b.losses,faction:b.plan.faction,tier:b.plan.tier,tactic:b.plan.tactic,kills:b.kills??0,general:!!b.generalSlain};b.breaches.clear();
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
   try{fame(p,'war');}catch(err){report('名声',err);}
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
    save(b.town,{...old,goods,warBattle:undefined,warLast:last,warHistory:history,warDamage:[...merged.values()].slice(-48),warWins:(Number.isSafeInteger(old.warWins)?old.warWins:0)+(win?1:0),warNewcomers:Math.min(6,(Number.isSafeInteger(old.warNewcomers)?Math.max(0,old.warNewcomers):0)+b.losses),warFort:lose?Math.max(0,limit(old.warFort)-1):limit(old.warFort),warRenown:Math.min(999,(Number.isSafeInteger(old.warRenown)?Math.max(0,old.warRenown):0)+(win?b.plan.tier+(b.generalSlain?1:0):0))});
   }
   const committed=record(b.town),last=committed.warLast;if(committed.warBattle!==undefined||last?.id!==b.id||last.outcome!==b.end.outcome||last.faction!==b.plan.faction||last.tier!==b.plan.tier)throw Error('village battle result not confirmed');
   recordVictors(b);tell(b.town,'§6戦争の結果を村の台帳へ保存しました。');
   if(b.end.outcome==='victory')try{celebrate(b,old,committed);}catch(err){report('戦勝と復興',err);}
   battle=undefined;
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
  let helped=0;for(const v of citizens(b.town,FOLK_RANGE))try{v.addEffect('regeneration',160,{amplifier:0,showParticles:false});helped++;}catch{}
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
  if(b.enemies.has(deadEntity.id)){b.enemies.delete(deadEntity.id);b.breaches.delete(deadEntity.id);b.siege?.delete(deadEntity.id);scoreKill(b,deadEntity);return;}
  if(b.guards?.has(deadEntity.id)){b.guards.delete(deadEntity.id);return;}
  if(b.crew?.has(deadEntity.id)){b.crew.delete(deadEntity.id);return;}
  if((deadEntity.typeId==='minecraft:villager'||deadEntity.typeId==='minecraft:villager_v2')&&deadEntity.dimension?.id===b.town.d.id&&distance(deadEntity.location,b.town.l)<=FOLK_RANGE){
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
  const final=b.wave===b.plan.forces.length,captainNow=final&&b.pending.length===(b.plan.general?2:1),generalNow=final&&b.plan.general&&b.pending.length===1,duel=parseDuelistToken(b.pending[0]);
  let deck;if(!captainNow&&!generalNow&&!duel)try{deck=fl()?.deckSpot?.(`vw${b.id}`,'a');}catch{deck=undefined;}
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
    spawning=true;e=duel?spawnDuelist(d,at,{arms:duel.arms,rank:duel.rank,tags:[DUELIST_ALLY_TAG]}):d.spawnEntity(type,at);if(!e?.isValid)throw Error('spawned attacker unavailable');
    e.addTag(WAR_TAG);e.addTag(tag(b.id));
    // These same raid-only mobs may also appear in the undead faction, but
    // only the pandemic receives the enhanced effects and contact poison.
    // Failed setup removes the entity instead of silently spawning a weak one.
    if(b.plan.faction==='pandemic'){
     const captain=captainNow;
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
    if(duel?.siege){b.siege.add(e.id);try{e.nameTag='§6攻城兵・大槌';}catch{}}
    if(b.plan.tactic==='ambush'&&b.wave===1)try{e.addEffect('slowness',300,{amplifier:1,showParticles:true});e.addEffect('weakness',300,{amplifier:0,showParticles:false});}catch{}
    if(generalNow&&duel){
     b.generalId=e.id;const title=duel.rank>=2?'将軍':'侍大将';
     try{e.nameTag=`§4${b.plan.name}の${title}（${DUELIST_ARMS[duel.arms]}）`;}catch{}
     tell(b.town,`§4敵将「${b.plan.name}の${title}」が出陣！ 討ち取れば敵軍の士気が崩れます。`);
     try{d.playSound('raid.horn',at,{volume:2});}catch{}
    }
    if(captainNow){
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
  const order=[...b.enemies].sort((x,y)=>(b.siege?.has(y[0])?1:0)-(b.siege?.has(x[0])?1:0));
  for(const [id,e] of order){
   if(!e.isValid||t<(b.cooldowns.get(id)??0))continue;
   const pos=e.location,x=Math.floor(pos.x),y=Math.floor(pos.y),z=Math.floor(pos.z);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const dy of [0,1])try{
    const q={x:x+dx,y:y+dy,z:z+dz};if(!d.isChunkLoaded(q)||distance(q,b.town.l)>24||distance(pos,q)>2.5)continue;
    const block=d.getBlock(q);if(!WAR_BREAKABLE.has(block?.typeId))continue;
    const siege=b.siege?.has(id);b.breaches.set(id,{pos:q,type:block.typeId,at:t+(siege?20:40)});
    try{e.playAnimation('animation.humanoid.attack');}catch{}
    try{d.spawnParticle('minecraft:basic_smoke_particle',{x:q.x+.5,y:q.y+.6,z:q.z+.5});}catch{}
    tell(b.town,siege?'§c攻城兵が大槌で壁を打ち崩そうとしている！ 1秒後に破壊されます。':'§c敵軍が近くの壁や建材を攻撃！ 2秒後に破壊されます。');return;
   }catch{}
  }
 }
 function leash(b){
  const d=b.town.d,c=b.town.l,ring=[[16,0],[-16,0],[0,16],[0,-16],[12,12],[-12,12],[12,-12],[-12,-12]];
  for(const e of b.enemies.values()){try{
   if(!e.isValid||e.dimension.id!==d.id)continue;const l=e.location;if(Math.hypot(l.x-c.x,l.z-c.z)<=LEASH_RANGE)continue;
   if(d.getPlayers({location:l,maxDistance:16}).length)continue; // 人が追いかけて戦っている間はそのまま
   for(const [x,z] of ring){const q={x:c.x+x,y:c.y,z:c.z+z};if(!d.isChunkLoaded(q))continue;const at=safeNear(d,q,2);if(!at||!d.isChunkLoaded(at))continue;e.teleport(at);break;}
  }catch{}}
 }
 function tick(t){
  retryOrphans();const b=battle;if(!b)return;if(b.end){finish();return;}
  if(orphans.size){end('interrupted');return;}
  try{
   const d=b.town.d;if(world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning){end('interrupted');return;}
   // 鐘のチャンクが読み込まれていない間（遠くで戦っている等）は、30秒まで待つ。
   const loaded=d.isChunkLoaded(b.town.l);
   if(!loaded){b.unloadedSince??=t;if(t-b.unloadedSince>=600){end('interrupted');return;}}else b.unloadedSince=undefined;
   if(loaded&&!['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(b.town.l)?.typeId)){end('defeat');return;}
   // 村人は鐘から128ブロックまで数える。見つからない状態が10秒続いたときだけ判定し、
   // 敵に倒された村人がいれば敗北、そうでなければ（遠くへ行った・読み込み外れ）中断にする。
   const folk=loaded?citizens(b.town,FOLK_RANGE).length:1;
   if(folk>0){b.folkSeen=t;b.noFolkSince=undefined;}
   else{b.noFolkSince??=t;if(t-b.noFolkSince>=FOLK_GRACE){end(b.losses>0?'defeat':'interrupted');return;}}
   // 時間切れ：村人が残っていれば守りきったので勝利。
   if(t>=b.deadline){end(folk>0?'victory':'defeat');return;}
   // 参加者が全員いなくなっても、村人が残っているので敗北にはしない（中断）。
   if(!players(b.town).length){b.emptySince??=t;if(t-b.emptySince>=600){end('interrupted');return;}}else b.emptySince=undefined;
   // 読み込み外れで一時的に消えた敵は、参照を取り直しながら30秒待つ（すぐには中断しない）。
   if(settleMissing(world,b,t)){end('interrupted');return;}
   if(t%40===0)leash(b);
   if(b.phase==='warning'&&t>=b.next){b.phase='wave';b.wave=1;b.pending=b.plan.forces[0].slice();b.next=t;useSupplies(b);tell(b.town,'§c敵軍の第一陣が襲来！');}
   crewStep(b,t);
   if(b.phase!=='wave')return;
   if(b.pending.length&&b.enemies.size<(b.plan.maxAlive??5)&&t>=b.next){
    if(!spawn(b,t)){b.failures=(b.failures??0)+1;b.next=t+40;if(b.failures>=15){end('interrupted');return;}}else b.failures=0;
   }
   strikeStructures(b,t);if(b.end)return;
   if(!b.pending.length&&!b.enemies.size){
    if(b.wave>=b.plan.forces.length){end(b.plan.faction==='pandemic'&&!players(b.town).length?'interrupted':'victory');return;}
    b.wave++;b.pending=b.plan.forces[b.wave-1].slice();b.next=t+100;useSupplies(b);tell(b.town,`§e次は第${b.wave}陣。5秒後に出現します。`);
   }
  }catch(e){report('村の戦争進行',e);end('interrupted');}
 }
 // ── 号令（指揮点を使う戦闘中の指揮） ──
 function scoreKill(b,e){
  b.kills=(b.kills??0)+1;let gain=1;
  try{if(e.typeId==='hakkai:war_duelist'){const r=e.getProperty?.('hakkai:rank');gain=r===2?6:r===1?3:2;}}catch{}
  b.command=Math.min(12,(b.command??0)+gain);
  if(!b.commandHinted&&b.command>=2){b.commandHinted=true;tell(b.town,'§b指揮点が貯まりました。鐘の村戦争画面から号令を出せます。');}
  if(b.generalId&&e.id===b.generalId&&!b.generalSlain){
   b.generalSlain=true;tell(b.town,'§6敵将を討ち取った！ 敵軍の士気が崩れていく！');
   for(const x of b.enemies.values())try{if(x.isValid){x.addEffect('weakness',400,{amplifier:1,showParticles:true});x.addEffect('slowness',400,{amplifier:0,showParticles:false});}}catch{}
  }
 }
 function warTargets(b,radius){
  return [...b.enemies.values()].filter(e=>{try{return e.isValid&&distance(e.location,b.town.l)<=radius;}catch{return false;}});
 }
 function runCommand(b,c,p){
  const d=b.town.d,c0=b.town.l,tier=b.plan.tier;
  if(c.id==='volley'){
   const list=warTargets(b,28).slice(0,8);let n=0;
   for(const e of list)try{if(e.applyDamage(6+tier*2,{cause:EntityDamageCause.projectile,damagingEntity:p}))n++;try{d.spawnParticle('minecraft:critical_hit_emitter',{x:e.location.x,y:e.location.y+2.2,z:e.location.z});}catch{}}catch{}
   try{d.playSound('random.bow',c0,{volume:1.5,pitch:.7});}catch{}
   return list.length>0;
  }
  if(c.id==='rally'){
   for(const x of players(b.town))try{x.addEffect('strength',400,{amplifier:0});x.addEffect('speed',400,{amplifier:0});}catch{}
   for(const v of citizens(b.town,FOLK_RANGE))try{v.addEffect('regeneration',200,{amplifier:0,showParticles:false});}catch{}
   try{d.playSound('raid.horn',c0,{volume:2,pitch:1.2});}catch{}
   return true;
  }
  if(c.id==='ward'){
   const list=warTargets(b,12);
   for(const e of list)try{const dx=e.location.x-c0.x,dz=e.location.z-c0.z,n=Math.hypot(dx,dz)||1;e.applyKnockback({x:dx/n*1.4,z:dz/n*1.4},.35);e.addEffect('slowness',200,{amplifier:1});e.addEffect('weakness',200,{amplifier:0});}catch{}
   try{d.spawnParticle('minecraft:knockback_roar_particle',{x:c0.x+.5,y:c0.y+1,z:c0.z+.5});}catch{}
   return list.length>0;
  }
  if(c.id==='reinforce'){
   let n=0;
   for(const [x,z] of [[3,0],[-3,0],[0,3],[0,-3]]){
    if(n>=2)break;let e;
    try{const at=safeNear(d,{x:c0.x+x,y:c0.y,z:c0.z+z},3);if(!at||!d.isChunkLoaded(at))continue;
     spawning=true;e=d.spawnEntity('hakkai:village_watch',at);if(!e?.isValid)continue;e.addTag(CREW_TAG);e.addTag(tag(b.id));b.guards.set(e.id,e);n++;
    }catch(err){try{if(e?.isValid)e.remove();}catch{}report('援軍',err);}finally{spawning=false;}
   }
   return n>0;
  }
  if(c.id==='artillery'){
   const list=warTargets(b,40);if(!list.length)return false;
   const weight=e=>{try{if(e.id===b.generalId)return 1000;const r=e.getProperty?.('hakkai:rank');if(Number.isInteger(r))return 100+r*100;return e.getComponent?.('minecraft:health')?.currentValue??0;}catch{return 0;}};
   const target=list.sort((x,y)=>weight(y)-weight(x))[0];
   try{target.applyDamage(20+tier*6,{cause:EntityDamageCause.projectile,damagingEntity:p});}catch{}
   try{d.spawnParticle('minecraft:huge_explosion_emitter',{x:target.location.x,y:target.location.y+1,z:target.location.z});d.playSound('random.explode',target.location,{volume:2});}catch{}
   return true;
  }
  return false;
 }
 function commandView(t,p){
  const b=partyContext(t,p);if(!b)return undefined;const now=system.currentTick;
  return {id:b.id,points:b.command??0,phase:b.phase,commands:WAR_COMMANDS.map(c=>({...c,wait:Math.max(0,(b.commandReady?.[c.id]??0)-now)}))};
 }
 function command(t,p,id,expectedId){
  const b=partyContext(t,p);if(!b||b.id!==expectedId)return 'invalid';
  const c=WAR_COMMANDS.find(x=>x.id===id);if(!c)return 'invalid';if(b.phase!=='wave')return 'waiting';
  const now=system.currentTick;if(now<(b.commandReady[c.id]??0))return 'cooldown';if((b.command??0)<c.cost)return 'points';
  let ok=false;try{ok=runCommand(b,c,p);}catch(err){report('号令',err);}
  if(!ok)return 'none';
  b.command-=c.cost;b.commandReady[c.id]=now+fameCooldown(c.cooldown,fameLevelOf(p,'hakkai:'));tell(b.town,`§b号令「${c.name}」！`);return 'done';
 }
 // ── 戦勝と復興：戦利品・名声・村の成長 ──
 function celebrate(b,before,after){
  const d=b.town.d,c0=b.town.l,at={x:c0.x+.5,y:c0.y+1.2,z:c0.z+.5},tier=b.plan.tier;
  const spoils=[['minecraft:emerald',Math.min(24,3*tier+Math.floor((b.kills??0)/4))],['minecraft:iron_ingot',tier*2]];
  if(b.generalSlain)spoils.push(['minecraft:golden_apple',tier>=3?2:1]);
  let dropped=0;for(const [id,n] of spoils)try{if(n>0&&d.isChunkLoaded(c0)){d.spawnItem(new ItemStack(id,n),at);dropped++;}}catch{}
  if(dropped)tell(b.town,'§6戦利品を鐘の前に置きました（エメラルド・鉄・敵将を討てば金のリンゴ）。');
  for(let i=0;i<Math.min(4,tier+1);i++)try{d.spawnEntity('minecraft:fireworks_rocket',{x:c0.x+.5+(i-1.5)*2,y:c0.y+1,z:c0.z+.5});}catch{}
  const was=renownLevel(before?.warRenown),now=renownLevel(after?.warRenown);
  if(now>was){
   tell(b.town,`§a村の名声が上がった！ 格${now}「${RENOWN_NAMES[now]}」。新しい住民が移り住みました。`);
   const newcomers=Math.min(3,now-was+1);
   for(let i=0;i<newcomers;i++)try{const spot=safeNear(d,{x:c0.x+(i%2?4:-4),y:c0.y,z:c0.z+(i>1?4:-4)},3);if(spot&&d.isChunkLoaded(spot))d.spawnEntity('minecraft:villager_v2',spot);}catch{}
   if(now>=2&&was<2)try{const spot=safeNear(d,{x:c0.x+5,y:c0.y,z:c0.z},3);if(spot)d.spawnEntity('minecraft:iron_golem',spot);tell(b.town,'§a村を守る鉄のゴーレムが加わりました。');}catch{}
  }
 }
 function status(t){const b=battle;if(b?.town.key!==t.key)return undefined;return b.end?'結果の保存中':b.phase==='warning'?`敵軍接近・${Math.max(0,Math.ceil((b.next-system.currentTick)/20))}秒`:`第${b.wave}/${b.plan.forces.length}陣 残${b.pending.length+b.enemies.size}体 / 破壊${b.destroyed} / 村人被害${b.losses} / 指揮点${b.command??0}`;}
 // Compact HUD line for players near the defended village (read-only).
 function hud(p){try{const b=battle;if(!b||b.end||!p?.isValid||p.dimension.id!==b.town.d.id)return '';const l=p.location,c=b.town.l;if(Math.hypot(l.x-c.x,l.z-c.z)>PRESENCE_RANGE)return '';if(b.phase==='warning')return `§c戦争 敵軍接近 ${Math.max(0,Math.ceil((b.next-system.currentTick)/20))}秒§r`;const ready=WAR_COMMANDS.filter(x=>(b.command??0)>=x.cost&&!((b.commandReady?.[x.id]??0)>system.currentTick)).length;return `§c戦争 第${b.wave}/${b.plan.forces.length}陣 残${b.pending.length+b.enemies.size}§r §b指揮点${b.command??0}${ready?` §a号令可${ready}`:''}§r`;}catch{return '';}}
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
 return {start,tick,hud,commandView,command,battleInfo,activeTown:()=>battle&&!battle.end?battle.town:undefined,onDeath,onHurt,onLoad,leave,partyView,battleBrief,changeParty,stopPandemic,recover,status,repair,damageList,pruneDamage,damageCount:t=>readDamage(record(t),t).length,isSpawning:()=>spawning,isEnemy:e=>Boolean(battle?.enemies.has(e?.id)),active:()=>Boolean(battle)};
}
