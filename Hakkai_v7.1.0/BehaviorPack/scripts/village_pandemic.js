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
 async function open(p,t){try{
  const founder=authority(p,t),charter=world.getDynamicProperty(KINGDOM_KEY),data=read(t),current=data.pandemic;
  if(!p?.isValid||p.dimension.id!==t.d.id||dist(p.location,t.l)>=24)return;
  const raw=world.getDynamicProperty('hakkai:'+t.key);
  const status=current?.enabled&&current.charter===charter?'有効':'停止中';
  const pick=await form(p,'§4疫禍の亡者',`現在：${status}。国の登録者のみ設定可能。初回は有効化から1ゲーム日以降、その後も1ゲーム日以上の間隔。村が読み込まれ、生存者が近い時だけ60秒の警告後、さらに30秒の戦争警告を経て3陣が襲来します。非常に強いゾンビが攻撃したプレイヤーや村人には短時間の毒が付くことがあります。周囲の住人や建物に実際の被害があり、死亡・変化や品の損失は戻せません。地形攻撃は既存の村の戦争と同じ。全員の了承とバックアップが必要です。`,[['§4定期襲撃を有効化'],['§a停止・進行中の疫禍を中断'],['戻る']]);
  if(!founder||authority(p,t)!==founder||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty('hakkai:'+t.key)!==raw)return;
  if(pick!==0&&pick!==1)return;
  const on=pick===0,confirm=await form(p,on?'§4定期襲撃を有効化？':'§a疫禍を停止？',on?'村人・プレイヤーが死亡し、mobGriefing有効時は建物も壊されます。毒は襲撃中の敵の直接攻撃からのみ発生し、人から人へ感染しません。村の近くに人がいない間は襲撃しません。':'定期襲撃を停止し、進行中の疫禍の戦争も中断します。すでに起きた被害や毒は戻りません。',[[on?'§4了承して有効化':'停止する'],['戻る']]);
  if(confirm!==0||authority(p,t)!==founder||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty('hakkai:'+t.key)!==raw)return;
  notice(p,configure(p,t,on)?on?'§c疫禍の定期襲撃を有効にしました':'§a疫禍を停止しました':'§e設定できません。権限・状態・他の戦闘を確認してください');
 }catch(err){report('疫禍の画面',err);notice(p,'§e疫禍の設定を確認できません');}}
 return {configure,tick,globalTick,open};
}
