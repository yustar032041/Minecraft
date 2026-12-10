import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY,readKingdomCharter} from './kingdom_charter.js';
import {kingdomMerchant} from './kingdom_merchant.js';
import {MERCHANT_HOWTO} from './merchant_help.js';
import {kingdomMerchantSupplies} from './kingdom_merchant_supplies.js';
import {kingdomMerchantLuxury,luxuryAvailable} from './kingdom_merchant_luxury.js';

// Explicit, temporary visitor; not a natural-spawning villager. Never modifies
// terrain or removes anything except our tagged merchant entity. An unloaded
// visitor is not mistaken for a dead visitor; expired leftovers are retired on
// entityLoad, even after a restart or a different visit.
export const VISIT_KEY='hakkai:merchant_visit_v1';
export const VISIT_TAG='hakkai_merchant_visit';
export const VISIT_TYPE='hakkai:kingdom_merchant';
export const VISIT_DURATION=6000;
export const VISIT_AUTO_KEY='hakkai:merchant_auto_visit_v1';
// A day whose automatic visit found no free floor is retried after this many
// ticks (of tick() calls at 20-tick spacing) instead of being given up.
export const AUTO_RETRY=1200;
const modes=[GameMode.Survival,GameMode.Adventure,GameMode.Creative];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<29999000);
export function setupMerchantVisit({world,form,space,safeNear,ItemStack,getProgress,notice=()=>{},report=()=>{}}){
 let spawning=false,inviting=false,retryAt=0,clock=0;const spaceWarned=new Set();
 function load(){
  const raw=world.getDynamicProperty(VISIT_KEY);if(raw===undefined)return;
  if(typeof raw!=='string')throw Error('invalid visit');const c=JSON.parse(raw);
  if(!c||c.v!==1||typeof c.charter!=='string'||!c.charter||c.charter.length>1024||typeof c.owner!=='string'||!c.owner||c.owner.length>256||typeof c.entity!=='string'||!c.entity||c.entity.length>256||typeof c.dimension!=='string'||!c.dimension||c.dimension.length>128||!coord(c.bell)||!Number.isSafeInteger(c.expires)||c.expires<0)throw Error('invalid visit record');
  return c;
 }
 function now(){const t=world.getAbsoluteTime();if(!Number.isSafeInteger(t)||t<0)throw Error('invalid time');return t;}
 function loadAuto(){
  const raw=world.getDynamicProperty(VISIT_AUTO_KEY);if(raw===undefined)return;
  if(typeof raw!=='string'||raw.length>1400)throw Error('invalid automatic merchant record');
  const c=JSON.parse(raw);if(!c||c.v!==1||typeof c.charter!=='string'||!c.charter||c.charter.length>1024||!Number.isSafeInteger(c.day)||c.day<0)throw Error('invalid automatic merchant record');return c;
 }
 function player(p){try{return p?.isValid&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode());}catch{return false;}}
 function home(p,t){try{return player(p)&&p.dimension.id===t.d.id&&distance(p.location,t.l)<24&&t.d.isChunkLoaded(t.l)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId);}catch{return false;}}
 function validVisit(c){return !!c&&world.getDynamicProperty(KINGDOM_KEY)===c.charter&&now()<c.expires;}
 function sameTarget(e,c){try{return e?.isValid&&e.typeId===VISIT_TYPE&&e.id===c.entity&&e.hasTag(VISIT_TAG);}catch{return false;}}
 function retire(e){if(e?.isValid&&e.typeId===VISIT_TYPE&&e.hasTag(VISIT_TAG))e.remove();}
 function find(c){const e=world.getEntity(c.entity);return sameTarget(e,c)?e:undefined;}
 function matching(t,c){return c.dimension===t.d.id&&['x','y','z'].every(k=>c.bell[k]===t.l[k]);}
 function safeSpot(d,bell){
  for(const [dx,dz] of [[4,0],[-4,0],[0,4],[0,-4],[4,4],[-4,-4],[-4,4],[4,-4]]){
   const q={x:bell.x+dx,y:bell.y,z:bell.z+dz};if(!d.isChunkLoaded(q))continue;
   const at=safeNear(d,q,0);if(!at||!d.isChunkLoaded(at)||distance(at,bell)>10)continue;
   if(d.getPlayers({location:at,maxDistance:2}).length||d.getEntities({location:at,maxDistance:2,closest:1}).length)continue;
   return {at,q};
  }
 }
 // Native queries can run callbacks. Revalidate the chosen floor without
 // loading chunks or changing any blocks, ignoring only the new merchant.
 function clearSpot(d,spot,ignore){
  try{const {at,q}=spot;if(!d.isChunkLoaded(q)||!d.isChunkLoaded(at))return false;const current=safeNear(d,q,0);
   if(!current||distance(current,at)>.001||d.getPlayers({location:at,maxDistance:2}).length)return false;
   return !d.getEntities({location:at,maxDistance:2}).some(e=>!e?.id||e.id!==ignore);
  }catch{return false;}
 }
 function invite(p,t,charter,guard=()=>true){
  if(inviting)return 'active';inviting=true;try{return inviteOnce(p,t,charter,guard);}catch(err){report('旅商人の招待',err);return 'error';}finally{inviting=false;}
 }
 function inviteOnce(p,t,charter,guard){
  if(!guard()||!home(p,t))return 'invalid';const {raw,value}=readKingdomCharter(world);
  if(raw!==charter||value?.owner!==p.id||value.dimension!==t.d.id||!coord(t.l)||!['x','y','z'].every(k=>value.bell[k]===t.l[k]))return 'invalid';
  const rawOld=world.getDynamicProperty(VISIT_KEY),old=load();if(old&&validVisit(old))return 'active';
  const started=now();if(started>Number.MAX_SAFE_INTEGER-VISIT_DURATION)return 'error';
  const spot=safeSpot(t.d,t.l);if(!spot)return 'space';const at=spot.at;
  const unchanged=()=>guard()&&home(p,t)&&p.id===value.owner&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty(VISIT_KEY)===rawOld&&now()<started+VISIT_DURATION;
  if(!unchanged()||!clearSpot(t.d,spot)||!unchanged())return 'invalid';
  let e,rawNew;try{
   if(old){const previous=find(old);if(previous)retire(previous);}
   spawning=true;e=t.d.spawnEntity(VISIT_TYPE,at);if(!e?.isValid||typeof e.id!=='string'||!e.id||e.id.length>256)throw Error('invalid visitor');
   e.addTag(VISIT_TAG);if(!e.hasTag(VISIT_TAG))throw Error('visitor tag unavailable');e.nameTag='§6珍本の旅商人';
   if(!e.isValid||e.dimension.id!==t.d.id||distance(e.location,at)>.001||!unchanged()||!clearSpot(t.d,spot,e.id)||!unchanged())throw Error('visitor surroundings changed');
   rawNew=JSON.stringify({v:1,charter,owner:p.id,entity:e.id,dimension:t.d.id,bell:{...t.l},expires:started+VISIT_DURATION});
   world.setDynamicProperty(VISIT_KEY,rawNew);
   const committed=()=>guard()&&home(p,t)&&p.id===value.owner&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty(VISIT_KEY)===rawNew&&now()<started+VISIT_DURATION&&e.isValid&&e.dimension.id===t.d.id&&distance(e.location,at)<=.001&&e.hasTag(VISIT_TAG);
   if(!committed()||!clearSpot(t.d,spot,e.id)||!committed())throw Error('visitor changed while saving');
   return 'ok';
  }catch(err){
   // A write may throw after applying. Restore only our own exact record,
   // never overwrite a different record produced by a synchronous callback.
   try{if(rawNew!==undefined&&world.getDynamicProperty(VISIT_KEY)===rawNew)world.setDynamicProperty(VISIT_KEY,rawOld);}catch(restore){report('旅商人の訪問記録復旧',restore);}
   try{if(e?.isValid)e.remove();}catch(restore){report('旅商人の撤去',restore);}report('旅商人の招待',err);return 'error';}finally{spawning=false;}
 }
 async function openAtBell(p,t){try{
  if(!home(p,t))return;const {raw:charter,value}=readKingdomCharter(world);
  if(!value||value.dimension!==t.d.id||!['x','y','z'].every(k=>value.bell[k]===t.l[k]))return;
  const raw=world.getDynamicProperty(VISIT_KEY),autoRaw=world.getDynamicProperty(VISIT_AUTO_KEY),auto=loadAuto(),autoEnabled=auto?.charter===charter,c=load(),active=validVisit(c),owner=value.owner===p.id;
  const status=active&&matching(t,c)?`訪問記録の残り約${Math.max(0,Math.ceil((c.expires-now())/20))}秒。実際の商人が読込中・生存中とは限りません。鐘の近くの商人に話しかける（タップ・右クリック）と取引できます。`:'現在は訪問していません。';
  if(!home(p,t)||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(VISIT_KEY)!==raw)return;
  const answer=await form(p,'§6珍本の旅商人',`${status}\n国の登録者が本拠に招待できます。鐘の近くの空いている床に1人現れ、5分後に帰ります。自動訪問は${autoEnabled?'有効':'無効'}。有効時は登録者が鐘の近くにいる日に1回訪問し、空き床がなければ1分後に再び試みます。商人は傷や炎を受けず、建物やブロックは変更しません。`,[active?['訪問を終了する']:['旅商人を招く'],['戻る'],[autoEnabled?'自動訪問を停止':'自動訪問を許可'],['取引のしかた']]);
  if(answer===3)return form(p,'旅商人との取引のしかた',MERCHANT_HOWTO,[['戻る']]);
  if(!owner||!home(p,t)||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(VISIT_KEY)!==raw||world.getDynamicProperty(VISIT_AUTO_KEY)!==autoRaw)return;
  if(answer===2){
   const yes=await form(p,autoEnabled?'自動訪問を停止？':'自動訪問を許可？',autoEnabled?'今後の自動訪問を停止します。現在の訪問は終了しません。':'登録者が鐘の近くにいる日に最大1回、空き床へ旅商人が現れます。他の人の建物内も候補になります。あらかじめ全員の了承を得てください。',[['実行する'],['戻る']]);
   if(yes!==0||!home(p,t)||p.id!==value.owner||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(VISIT_KEY)!==raw||world.getDynamicProperty(VISIT_AUTO_KEY)!==autoRaw)return;
   world.setDynamicProperty(VISIT_AUTO_KEY,autoEnabled?undefined:JSON.stringify({v:1,charter,day:Math.floor(now()/24000)}));
   return notice(p,autoEnabled?'§a自動訪問を停止しました':'§a自動訪問を許可しました。次の日から訪問を試みます');
  }
  if(answer!==0)return;
  const yes=await form(p,active?'旅商人を帰す？':'旅商人を招く？',active?'訪問を終了します。未読込の商人は読み込まれた際に帰ります。共有在庫は消えません。':'鐘の周りの空き床に5分間現れます。ほかの人の建物内を含む場合があるので、事前に全員の了承を得てください。',[['実行する'],['戻る']]);
  if(yes!==0||!home(p,t)||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(VISIT_KEY)!==raw||world.getDynamicProperty(VISIT_AUTO_KEY)!==autoRaw)return;
  if(active){
   // Entity lookups and removal may synchronously run callbacks. Never erase a
   // replacement visit or act on a stale charter after either native call.
   const unchanged=()=>home(p,t)&&p.id===value.owner&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty(VISIT_KEY)===raw;
   const e=find(c);if(!unchanged())return;
   if(e)retire(e);if(!unchanged())return;
   world.setDynamicProperty(VISIT_KEY,undefined);
   if(world.getDynamicProperty(VISIT_KEY)!==undefined)return;
   return notice(p,'§a旅商人の訪問を終了しました');
  }
  const result=invite(p,t,charter);notice(p,result==='ok'?`§a旅商人が本拠に到着しました${luxuryLine(p,charter)}`:result==='space'?'§e鐘の近くに空いている安全な床がありません':'§e旅商人を招けません。登録や訪問状況を確認してください');
 }catch(err){report('旅商人の訪問',err);notice(p,'§e旅商人の状態を確認できません');}}
 function canInteract(p,e){try{
  const c=load();return !!(validVisit(c)&&sameTarget(e,c)&&player(p)&&p.dimension.id===c.dimension&&e.dimension.id===c.dimension&&distance(e.location,c.bell)<24&&distance(p.location,e.location)<=6);
 }catch{return false;}}
 async function trade(p,e){
  try{const c=load();if(!canInteract(p,e))return;
   await kingdomMerchant(p,{world,charter:c.charter,eligible:()=>canInteract(p,e),form,space,notice,report,visitor:true,openSupplies:(p)=>kingdomMerchantSupplies(p,{world,charter:c.charter,eligible:()=>canInteract(p,e),form,space,ItemStack,getProgress,notice,report}),openLuxury:(p)=>kingdomMerchantLuxury(p,{world,charter:c.charter,eligible:()=>canInteract(p,e),form,space,ItemStack,getProgress,notice,report})});
  }catch(err){report('旅商人との取引',err);notice(p,'§e取引を開けません');}
 }
 function luxuryLine(p,charter){try{const n=luxuryAvailable(world,charter,getProgress(p,charter));return n?`（豪華な品 ${n}点を取引できます）`:'';}catch{return '';}}
 function onLoad(e){try{if(spawning||!e?.isValid||e.typeId!==VISIT_TYPE||!e.hasTag(VISIT_TAG))return;const c=load();if(!validVisit(c)||!sameTarget(e,c))retire(e);}catch(err){report('旅商人の読込',err);}}
 function tick(){try{
  const c=load();if(c&&!validVisit(c)){const e=find(c);if(e)retire(e);}
  const autoRaw=world.getDynamicProperty(VISIT_AUTO_KEY),auto=loadAuto();if(!auto||world.getDynamicProperty(KINGDOM_KEY)!==auto.charter)return;
  clock+=20;const day=Math.floor(now()/24000);if(day<=auto.day||c&&validVisit(c)||clock<retryAt)return;
  const {raw,value}=readKingdomCharter(world);if(raw!==auto.charter||!value)return;
  const p=world.getAllPlayers().find(x=>x.id===value.owner&&player(x)&&x.dimension.id===value.dimension&&distance(x.location,value.bell)<24);if(!p)return;
  const t={d:p.dimension,l:value.bell};if(!home(p,t))return;
  const visitRaw=world.getDynamicProperty(VISIT_KEY);
  if(world.getDynamicProperty(VISIT_AUTO_KEY)!==autoRaw||world.getDynamicProperty(KINGDOM_KEY)!==raw)return;
  // Reserve this day before spawning, so re-entrant ticks and failed attempts
  // cannot create repeated visitors. An ambiguous failure is not retried today.
  world.setDynamicProperty(VISIT_AUTO_KEY,JSON.stringify({...auto,day}));
  const reserved=JSON.stringify({...auto,day});
  if(world.getDynamicProperty(VISIT_AUTO_KEY)!==reserved||world.getDynamicProperty(VISIT_KEY)!==visitRaw||world.getDynamicProperty(KINGDOM_KEY)!==raw)return;
  const result=invite(p,t,raw,()=>world.getDynamicProperty(VISIT_AUTO_KEY)===reserved&&Math.floor(now()/24000)===day);if(result==='ok')notice(p,`§a旅商人が自動で訪問しました${luxuryLine(p,raw)}`);
  else if(result==='space'&&world.getDynamicProperty(VISIT_AUTO_KEY)===reserved){
   // Nothing was spawned: no free floor near the bell. Release today's
   // reservation and try again a minute later, instead of losing the day.
   world.setDynamicProperty(VISIT_AUTO_KEY,autoRaw);retryAt=clock+AUTO_RETRY;
   if(!spaceWarned.has(day)){spaceWarned.add(day);notice(p,'§e旅商人が来ようとしましたが、鐘の近くに空いた床がありません。鐘から4ブロックほどの床を空けてください');}
  }
 }catch(err){report('旅商人の期限・自動訪問',err);}}
 return {load,loadAuto,invite,openAtBell,canInteract,trade,onLoad,tick};
}
