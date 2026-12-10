import {Difficulty,GameMode} from '@minecraft/server';
import {KINGDOM_KEY,readKingdomCharter} from './kingdom_charter.js';

// A single opt-in schedule attached to the existing home village ledger. The
// existing village-war controller owns all spawned mobs, deaths, cleanup,
// defenses and recovery. There is no offscreen or global contagion simulation.
const INTERVAL=24000,WARNING=1200;
const modes=[GameMode.Survival,GameMode.Adventure];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function setupVillagePandemic({world,system,read,save,war,form,getTown,otherActive=()=>false,notice=()=>{},report=()=>{}}){
 let armed,activeCharter;
 function authority(p,t){try{
  const {raw,value}=readKingdomCharter(world);
  return value&&value.owner===p?.id&&p.isValid&&p.typeId==='minecraft:player'&&[...modes,GameMode.Creative].includes(p.getGameMode())&&p.dimension.id===t.d.id&&t.d.id===value.dimension&&['x','y','z'].every(k=>t.l[k]===value.bell[k])&&dist(p.location,t.l)<24&&t.d.isChunkLoaded(t.l)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId)?raw:undefined;
 }catch{return;}}
 function now(){const n=world.getAbsoluteTime();if(!Number.isSafeInteger(n)||n<0||n>Number.MAX_SAFE_INTEGER-INTERVAL)throw Error('invalid clock');return n;}
 function configure(p,t,on){try{
  const charter=authority(p,t);if(!charter)return false;const data=read(t),current=data.pandemic;
  if(on){if(current?.enabled||war.active()||otherActive())return false;const due=now()+INTERVAL;save(t,{...data,pandemic:{enabled:true,due,charter}});armed=undefined;return true;}
  if(!current?.enabled)return false;
  // Disabling persists first so a restart cannot start a new outbreak. The
  // current pandemic raid is then explicitly interrupted by the war controller.
  save(t,{...data,pandemic:{...current,enabled:false}});armed=undefined;war.stopPandemic(t);return true;
 }catch(err){report('疫禍の設定',err);return false;}}
 function tick(t){try{
  const data=read(t),c=data.pandemic;
  if(!c?.enabled){if(c)war.stopPandemic(t);if(armed?.key===t.key)armed=undefined;return;}
  if(typeof c.charter!=='string'||!Number.isSafeInteger(c.due)||c.due<0)throw Error('invalid pandemic schedule');
  const charter=readKingdomCharter(world);
  if(charter.raw!==c.charter||!charter.value||charter.value.dimension!==t.d.id||!['x','y','z'].every(k=>t.l[k]===charter.value.bell[k])){armed=undefined;war.stopPandemic(t);return;}
  const n=now();
  if(n<c.due||war.active()||otherActive()||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||!t.d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId)){armed=undefined;return;}
  const p=t.d.getPlayers({location:t.l,maxDistance:23,closest:8}).find(p=>p.isValid&&modes.includes(p.getGameMode()));if(!p){armed=undefined;return;}
  const tick=system.currentTick;
  if(!armed||armed.key!==t.key||tick<armed.last||tick-armed.last>200){
   armed={key:t.key,first:tick,last:tick};
   for(const x of t.d.getPlayers({location:t.l,maxDistance:64}))try{if(x.isValid){x.sendMessage('§4疫禍の亡者が接近！ 60秒後に戦争の30秒警告が始まります。国の台帳から停止できます。');notice(x,'§c疫禍の亡者が接近！',100);}}catch{}
   return;
  }
  armed.last=tick;if(tick-armed.first<WARNING)return;
  // Reserve a full interval before starting, even after an ambiguous failure.
  // A server restart therefore cannot repeatedly start or reward an outbreak.
  save(t,{...data,pandemic:{...c,due:n+INTERVAL}});armed=undefined;
  if(war.start(t,p,{faction:'pandemic',tier:1}))activeCharter=c.charter;
 }catch(err){armed=undefined;report('疫禍の定期襲撃',err);}}
 // Do not rely on a player having previously opened a vanilla bell. Check the
 // registered home on a bounded interval, only while its chunk is loaded.
 function globalTick(){try{
  if(!war.active())activeCharter=undefined;
  const {raw,value}=readKingdomCharter(world);
  if(!value||activeCharter&&raw!==activeCharter){armed=undefined;war.stopPandemic();return;}
  const d=world.getDimension(value.dimension);if(!d.isChunkLoaded(value.bell)){armed=undefined;return;}
  const citizens=d.getEntities({families:['villager'],location:value.bell,maxDistance:32,closest:32});
  if(!citizens.some(e=>e.isValid&&['minecraft:villager','minecraft:villager_v2'].includes(e.typeId))){armed=undefined;return;}
  const t=getTown(d,value.bell);if(!t){armed=undefined;return;}tick(t);
 }catch(err){armed=undefined;try{war.stopPandemic();}catch{}report('疫禍の本拠確認',err);}}
 // Read-only, bounded snapshot; counts are not a census and the schedule is
 // not a promise of a raid while the home, villagers or players are absent.
 async function briefing(p,t,charter,raw){
  const valid=()=>{try{const home=readKingdomCharter(world);return home.raw===charter&&home.value?.dimension===t.d.id&&['x','y','z'].every(k=>home.value.bell[k]===t.l[k])&&p?.isValid&&p.typeId==='minecraft:player'&&[...modes,GameMode.Creative].includes(p.getGameMode())&&p.dimension.id===t.d.id&&dist(p.location,t.l)<24&&t.d.isChunkLoaded(t.l)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId)&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty('hakkai:'+t.key)===raw;}catch{return false;}};
  if(!valid())return;const data=read(t),c=data.pandemic,n=now();
  let schedule='停止中';if(c?.enabled){if(c.charter!==charter)schedule='元の国の記録が変わったため待機';else if(!Number.isSafeInteger(c.due)||c.due<0)schedule='予定を確認できません';else schedule=c.due>n?`次に条件を確認するまでゲーム時間 ${c.due-n} tick`:'予定時刻に到達（条件が揃うまで待機）';}
  const tick=system.currentTick,a=armed,warning=a?.key===t.key&&tick>=a.last&&tick-a.last<=200?`事前警告：残り約${Math.max(0,Math.ceil((WARNING-(tick-a.first))/20))}秒。条件が変わると最初から。`:'事前警告は現在確認できません。';
  const count=t.d.getEntities({families:['villager'],location:t.l,maxDistance:32,closest:32}).filter(e=>e.isValid&&['minecraft:villager','minecraft:villager_v2'].includes(e.typeId)).slice(0,32).length;
  const survivors=t.d.getPlayers({location:t.l,maxDistance:23,closest:8}).filter(x=>x.isValid&&modes.includes(x.getGameMode())).slice(0,8).length;
  const warStatus=war.status?.(t),busy=war.active()||otherActive(),difficulty=world.getDifficulty(),spawning=world.gameRules.doMobSpawning;
  const cap=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?String(v):'確認不可';
  const body=`予定：${schedule}\n${warning}\n戦況：${warStatus??(busy?'別の戦闘が進行中':'村の戦闘なし')}\n読込中の村人 ${count}体（最大32）｜近くの生存・冒険プレイヤー ${survivors}人（最大8）\n難易度：${difficulty===Difficulty.Peaceful?'ピースフル（開始不可）':'ピースフル以外'}｜モブ出現 ${spawning?'有効':'無効（開始不可）'}\n村の備蓄 ${cap(data.goods,200)}/200｜防衛準備 ${cap(data.warFort??0,3)}/3｜救護物資 ${cap(data.warFood??0,9)}/9\n\n表示時の確認で、村人の総数・安全・襲撃時刻を保証しません。ゲーム時間は時間操作で変動し、警告は条件が途切れるとやり直しです。準備は村の戦争台帳で行います。`;
  if(!valid())return;return form(p,'§6疫禍の備えと予定',body,[['戻る']]);
 }
 async function open(p,t){try{
  const founder=authority(p,t),charter=world.getDynamicProperty(KINGDOM_KEY),data=read(t),current=data.pandemic;
  if(!p?.isValid||p.dimension.id!==t.d.id||dist(p.location,t.l)>=24)return;
  const raw=world.getDynamicProperty('hakkai:'+t.key);
  const status=current?.enabled&&current.charter===charter?'有効':'停止中';
  const pick=await form(p,'§4疫禍の亡者',`現在：${status}。国の登録者のみ設定可能。初回は有効化から1ゲーム日以降、その後も1ゲーム日以上の間隔。村が読み込まれ、生存者が近い時だけ60秒の警告後、さらに30秒の戦争警告を経て3陣が襲来します。非常に強い専用の亡者が攻撃したプレイヤーや村人には短時間の毒が付くことがあります。周囲の住人や建物に実際の被害があり、死亡・変化や品の損失は戻せません。地形攻撃は既存の村の戦争と同じ。全員の了承とバックアップが必要です。`,[['§4定期襲撃を有効化'],['§a停止・進行中の疫禍を中断'],['戻る'],['備えと予定を確認']]);
  if(pick===3)return await briefing(p,t,charter,raw);
  if(!founder||authority(p,t)!==founder||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty('hakkai:'+t.key)!==raw)return;
  if(pick!==0&&pick!==1)return;
  const on=pick===0,confirm=await form(p,on?'§4定期襲撃を有効化？':'§a疫禍を停止？',on?'村人・プレイヤーが死亡し、mobGriefing有効時は建物も壊されます。毒は襲撃中の敵の直接攻撃からのみ発生し、人から人へ感染しません。村の近くに人がいない間は襲撃しません。':'定期襲撃を停止し、進行中の疫禍の戦争も中断します。すでに起きた被害や毒は戻りません。',[[on?'§4了承して有効化':'停止する'],['戻る']]);
  if(confirm!==0||authority(p,t)!==founder||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty('hakkai:'+t.key)!==raw)return;
  notice(p,configure(p,t,on)?on?'§c疫禍の定期襲撃を有効にしました':'§a疫禍を停止しました':'§e設定できません。権限・状態・他の戦闘を確認してください');
 }catch(err){report('疫禍の画面',err);notice(p,'§e疫禍の設定を確認できません');}}
 return {configure,tick,globalTick,open};
}
