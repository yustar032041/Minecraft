import {GameMode,Difficulty} from '@minecraft/server';
import {WAR_FACTIONS,WAR_REALMS,warPlan} from './village_war.js';

// Everything here refers to the existing shared village ledger. There is no
// new wallet, persistent setting, automatic raid, healing or block editing.
const modes=[GameMode.Survival,GameMode.Adventure];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const validCount=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const state=data=>{
 if(!data||!validCount(data.goods,200)||!validCount(data.warFort??0,3)||!validCount(data.warFood??0,9)||!validCount(data.warWins??0,Number.MAX_SAFE_INTEGER))throw Error('invalid defense preparation ledger');
 return {goods:data.goods,fort:data.warFort??0,food:data.warFood??0,wins:data.warWins??0};
};
// A captured context prevents a delayed menu from affecting a different player,
// town, bell or revision. The caller's near() additionally refreshes its cache.
function capture(p,t,{world,near,townRecord,war}){
 if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!modes.includes(p.getGameMode())||!near()||!t.d.isChunkLoaded(t.l))return;
 const key=t.key,dimension=t.d.id,at={...t.l},id=p.id,raw=world.getDynamicProperty('hakkai:'+key),data=townRecord(t),snapshot=JSON.stringify(data);
 const valid=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&t.key===key&&t.d.id===dimension&&['x','y','z'].every(k=>t.l[k]===at[k])&&p.dimension.id===dimension&&dist(p.location,at)<24&&t.d.isChunkLoaded(at)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(at)?.typeId)&&near()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(townRecord(t))===snapshot;}catch{return false;}};
 if(!valid())return;return {data,valid,war};
}
export function defensePreparationPreview(data,faction,tier,damageCount,mobGriefing){
 const s=state(data),plan=warPlan(faction,tier);
 if(!validCount(damageCount,48)||typeof mobGriefing!=='boolean')throw Error('invalid defense preview');
 const needed=tier===3?3:tier===2?1:0,loss=Math.max(5,plan.loss-s.fort*3),direct=mobGriefing?Math.min(Math.max(3,plan.breakBudget-s.fort*2),48-damageCount):0;
 return {name:plan.name,tier,waves:plan.forces.map(row=>row.length),total:plan.forces.reduce((n,row)=>n+row.length,0),unlocked:s.wins>=needed,needed,wins:s.wins,fort:s.fort,food:s.food,goods:s.goods,aidWaves:Math.min(plan.forces.length,s.food),maxAlive:plan.maxAlive??5,general:!!plan.general,damageCount,direct,loss,reward:Math.min(200,s.goods+plan.reward)-s.goods};
}
export async function showDefensePlanning(p,t,ctx){
 const {world,war,form,notice=()=>{},report=()=>{}}=ctx;
 try{
  const c=capture(p,t,ctx);if(!c)return notice(p,'§e鐘の近くで村の記録を確認してください');
  const factions=['mixed','raiders','undead','pandemic',...WAR_REALMS.map(r=>r.id)];
  const first=await form(p,'§6村防衛の作戦予測','閲覧専用。敵軍と難度を選び、予定数・備蓄・準備を確認します。戦争や疫禍の設定は開始・変更しません。疫禍は国の定期襲撃からのみ開始します。',[...factions.map(id=>[WAR_FACTIONS[id]]),['戻る']]);
  if(!Number.isInteger(first)||first<0||first>=factions.length)return;if(!c.valid())return notice(p,'§e村や位置が変わりました。開き直してください');
  const second=await form(p,'§6予測する難度','難度2は村の1勝、難度3は3勝で解放。疫禍の定期襲撃は現在難度1のみです。',[['難度1'],['難度2'],['難度3'],['戻る']]);
  if(!Number.isInteger(second)||second<0||second>2)return;if(!c.valid())return notice(p,'§e村や位置が変わりました。開き直してください');
  const faction=factions[first],tier=second+1,grief=world.gameRules.mobGriefing;
  if(typeof grief!=='boolean')return notice(p,'§eゲームルールを確認できません');
  const count=war.damageCount(t),view=defensePreparationPreview(c.data,faction,tier,count,grief),active=war.status(t),difficulty=world.getDifficulty(),spawning=world.gameRules.doMobSpawning;
  if(!c.valid())return notice(p,'§e村や位置が変わりました。開き直してください');
  const access=faction==='pandemic'?(tier===1?'国の定期襲撃専用':'現在この難度の疫禍設定はありません'):(view.unlocked?'村の勝利数による難度条件を満たしています':`未解放：村の勝利${view.needed}回が必要`);
  const body=`${view.name}｜難度${tier}｜${access}\n当初の予定：${view.waves.map((n,i)=>`第${i+1}陣 ${n}体`).join(' / ')}（計${view.total}体、同時最大${view.maxAlive??5}体${view.general?'・最終陣に敵将':''}）\n現在：${active??(war.active()?'別の村で戦争中':'村の戦争なし')}｜${difficulty===Difficulty.Peaceful?'ピースフル':'ピースフル以外'}｜モブ出現 ${spawning?'有効':'無効'}\n防衛準備 ${view.fort}/3｜救護 ${view.food}/9（各陣1使用、最大${view.aidWaves}陣）｜修復候補 ${count}/48\n追加破壊攻撃の上限：この条件では最大${view.direct}ブロック（mobGriefing ${grief?'有効':'無効'}）\n備蓄 ${view.goods}/200｜勝利時の増加予定 +${view.reward}｜敗北時の減少予定 最大${Math.min(view.goods,view.loss)}\n\n数値は現在の記録からの試算で、開始・勝利・安全・建物や村人の無事を保証しません。敵の通常行動や他の仕組みによる被害は上限外。救護は再生を試みるだけで、失敗しても物資が減る場合があります。準備は別画面から。`;
  return await form(p,'§6防衛の試算',body,[['戻る']]);
 }catch(err){report('防衛の作戦予測',err);notice(p,'§e防衛の予測を確認できません');}
}

// One explicit, all-or-nothing batch. Costs exactly match the existing single
// preparation buttons. The shared transaction can only roll back best-effort.
export async function prepareDefenseBatch(p,t,ctx){
 const {world,war,form,trade,notice=()=>{},report=()=>{}}=ctx;
 try{
  const c=capture(p,t,ctx);if(!c)return notice(p,'§e鐘の近くで村の記録を確認してください');
  if(war.active())return notice(p,'§e戦争中は準備できません');const s=state(c.data);
  const offers=[...[1,2,3].map(n=>({kind:'fort',n})),...[1,2,3].map(n=>({kind:'aid',n}))];
  const rows=offers.map(({kind,n})=>[kind==='fort'?`防衛準備 ${n}段階：板材${8*n} → 準備+${n}・備蓄+${5*n}`:`救護物資 ${n}個：備蓄${6*n} → 救護+${n}`]);
  const choice=await form(p,'§b共同防衛のまとめ準備',`現在：防衛準備 ${s.fort}/3｜救護 ${s.food}/9｜備蓄 ${s.goods}/200\n板材はオークの板材を消費。まとめて1回の取引で、一部だけの実施はしません。抽象備蓄は現物ではありません。救護は各陣で再生を試みるもので、住人や建物を保護しません。`,[...rows,['戻る']]);
  if(!Number.isInteger(choice)||choice<0||choice>=offers.length)return;
  if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  const {kind,n}=offers[choice];if(kind==='fort'&&(s.fort+n>3||s.goods+5*n>200)||kind==='aid'&&(s.food+n>9||s.goods<6*n))return notice(p,'§e上限または備蓄不足のため全量を実施できません');
  const action=kind==='fort'?`オークの板材${n*8}個を消費し、防衛準備を${n}段階、村の備蓄を${n*5}増やします。`:`村の備蓄${n*6}を消費し、救護物資を${n}個用意します。`;
  const answer=await form(p,'§bまとめ準備の確認',`${action}\n共有の村の記録を変更します。決済と復旧は非原子的で、失敗時に確認が必要な場合があります。`,[['実施する'],['戻る']]);
  if(answer!==0)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  const next=kind==='fort'?{...c.data,warFort:s.fort+n,goods:s.goods+5*n}:{...c.data,warFood:s.food+n,goods:s.goods-6*n};
  const costs=kind==='fort'?[['minecraft:oak_planks',8*n]]:[];
  const verify=()=>c.valid()&&!war.active();
  if(trade(p,t,costs,[],next,{}, {verify}))notice(p,kind==='fort'?`§a防衛準備 +${n}、村の備蓄 +${5*n}`:`§a救護物資を${n}個用意しました`);
 }catch(err){report('共同防衛のまとめ準備',err);notice(p,'§e準備を確認できません。村の記録と持ち物を確認してください');}
}

// Classify only bounded existing repair candidates; never force-load or edit.
export async function showDefenseDamageSurvey(p,t,ctx){
 const {war,form,notice=()=>{},report=()=>{}}=ctx;
 try{
  const c=capture(p,t,ctx);if(!c)return notice(p,'§e鐘の近くで村の記録を確認してください');
  const entries=war.damageList(t);if(!Array.isArray(entries)||entries.length>48)throw Error('invalid damage candidates');
  const types=new Map();let empty=0,occupied=0,unknown=0;
  for(const e of entries){types.set(e.type,(types.get(e.type)??0)+1);try{if(!t.d.isChunkLoaded(e)){unknown++;continue;}const b=t.d.getBlock(e);if(!b||typeof b.isAir!=='boolean')unknown++;else if(b.isAir)empty++;else occupied++;}catch{unknown++;}}
  if(!c.valid())return notice(p,'§e村や位置が変わりました。開き直してください');
  const lines=[...types].sort(([a],[b])=>a.localeCompare(b)).map(([id,n])=>`${id.replace('minecraft:','')}：${n}`).join('、')||'なし';
  return await form(p,'§6修復候補の内訳',`記録 ${entries.length}/48｜空き ${empty}｜埋まり ${occupied}｜未読込・不明 ${unknown}\n建材の種類（候補数）：${lines}\n\n村戦争の直接破壊の候補だけで、ほかの被害や建物全体は調査しません。空きでも周囲に人・生物がいると修復できません。記録が残っていても実際に壊れた証明ではなく、状態・中身・村人は復元できません。修復や整理は別の画面で行います。`,[['戻る']]);
 }catch(err){report('修復候補の内訳',err);notice(p,'§e修復候補を確認できません');}
}
