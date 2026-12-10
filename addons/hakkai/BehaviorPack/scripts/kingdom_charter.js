import {GameMode} from '@minecraft/server';
import {kingdomSupply} from './kingdom_supply.js';

// One shared charter per world. A charter is a name and a home bell, not land
// protection or a second ownership map. The existing war remains authoritative.
export const KINGDOM_KEY='hakkai:kingdom_charter_v1';
export function kingdomName(value){
 if(typeof value!=='string')return;
 const name=value.normalize('NFKC').trim();
 if(!name||Array.from(name).length>16||/[§\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(name))return;
 return name;
}
export function readKingdomCharter(world){
 const raw=world.getDynamicProperty(KINGDOM_KEY);if(raw===undefined)return {raw};
 if(typeof raw!=='string')throw Error('invalid charter');const value=JSON.parse(raw);
 if(!value||value.v!==1||typeof value.owner!=='string'||!value.owner||value.owner.length>256||kingdomName(value.name)!==value.name||typeof value.dimension!=='string'||!value.dimension||value.dimension.length>128||!value.bell||!['x','y','z'].every(k=>Number.isSafeInteger(value.bell[k])&&Math.abs(value.bell[k])<30000000))throw Error('invalid charter');
 return {raw,value};
}
function sameHome(charter,town){return charter.dimension===town.d.id&&['x','y','z'].every(k=>charter.bell[k]===town.l[k]);}
const finiteCount=(v,max)=>Number.isFinite(v)?Math.max(0,Math.min(max,Math.floor(v))):0;

// Scores and nearby villagers are live local observations, not a census of all
// unloaded residents; alliance territory is the existing center-war ledger.
export function kingdomOverview(charter,town,{townRecord,townScore,war}){
 const data=townRecord(town),level=finiteCount(data?.level,4),goods=finiteCount(data?.goods,200),score=finiteCount(townScore(town),12);
 let residents='不明';try{
  const entities=town.d.getEntities({type:'minecraft:villager_v2',location:town.l,maxDistance:32,closest:128});
  residents=String(entities.filter(e=>e?.isValid&&e.typeId==='minecraft:villager_v2'&&e.dimension.id===town.d.id&&Math.hypot(e.location.x-town.l.x,e.location.y-town.l.y,e.location.z-town.l.z)<=32).length);
 }catch{}
 let territory='九世界戦争なし';try{
  const a=war.load();if(a){
   if(a.originDimension!==charter.dimension||!a.originBell||!['x','y','z'].every(k=>a.originBell[k]===charter.bell[k]))territory='九世界戦争は別の鐘に登録';
   else {let count=0,total=0;for(const m of a.worlds){total+=m.owners.length;for(const n of m.owners)if(m.factions[n]==='alliance')count++;}territory=`同盟の中心戦域 ${count}/${total}区画（探索地を除く）`+`${a.enabled?'・戦争稼働':'・停止中'}`;}
  }
 }catch{territory='戦況を読み取れません';}
 return `本拠の発展 ${level}/4｜備蓄 ${goods}/200｜守り ${score}/12\n鐘から32ブロックの読込済み村人 ${residents}体（最大128体の検索）\n${territory}\n発展・再建・戦争は既存の各画面から操作します。地下遠征は時渡りの羅針盤で磁石を使い、3部屋を登録（詳細は村のガイド）。`;
}

export async function kingdomMenu(p,town,{world,form,nameInput,near,townRecord,townScore,war,openDevelopment,openRebuild,openWar,openLife,openPandemic,openMuseum,openMerchant,openManage,isMember=()=>false,trade,notice=()=>{},report=()=>{}}){
 const eligible=()=>{try{return p?.isValid&&p.typeId==='minecraft:player'&&typeof p.id==='string'&&p.id.length>0&&p.id.length<=256&&[GameMode.Survival,GameMode.Adventure,GameMode.Creative].includes(p.getGameMode())&&near();}catch{return false;}};
 const changed=raw=>world.getDynamicProperty(KINGDOM_KEY)!==raw;
 try{
  if(!eligible())return;const first=readKingdomCharter(world),charter=first.value;
  if(!charter){
   const choice=await form(p,'§6国の台帳','この鐘を本拠に、ワールド共有の国を1つ登録します。名前と本拠の記録のみで、領地保護・住民の所有・ブロック変更はありません。九世界戦争は自動開始しません。登録した人だけが解散できます。',[['国名を決める'],['戻る']]);
   if(choice!==0||!eligible())return;
   if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
   const input=await nameInput(p);if(!eligible()||input===undefined)return;const name=kingdomName(input);if(!name)return notice(p,'§e国名は1〜16文字。制御文字や色コードは使えません');
   if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
   const confirm=await form(p,'§6この国を登録？',`国名：${name}\n本拠：${town.d.id} ${town.l.x}, ${town.l.y}, ${town.l.z}\nこの記録はワールド共有です。土地の保護や、既存の同盟領土を個別の国の所有に変更する機能はありません。`,[['登録する'],['戻る']]);
   if(confirm!==0||!eligible())return;if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
   world.setDynamicProperty(KINGDOM_KEY,JSON.stringify({v:1,name,owner:p.id,dimension:town.d.id,bell:{...town.l}}));notice(p,`§a${name}の本拠を登録しました`);return;
  }
  if(!sameHome(charter,town)){
   // Other villages: kingdom management (census, economy, construction,
   // joining) is shared; the home-only screens stay at the home bell.
   const member=isMember(town);
   const choice=await form(p,`§6${charter.name}`,`国の本拠：${charter.dimension} ${charter.bell.x}, ${charter.bell.y}, ${charter.bell.z}\n${member?'この村は国の加盟村です。':'この村はまだ国に加わっていません。国を登録した人が「国の経営」→「加盟村」から加えられます。'}`,[['国の経営（住民・資源・建設・領土）'],['閉じる']]);
   if(choice!==0||!eligible())return;if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
   if(typeof openManage==='function')return openManage(p,town,charter);return;
  }
  const owner=p.id===charter.owner,body=`§6${charter.name}\n${kingdomOverview(charter,town,{townRecord,townScore,war})}\n\n領土は個人の保護ではなく九世界戦争の共有同盟です。`;
  // Existing village and war screens remain the sole authority for their
  // actions and confirmations; the charter only links to them.
  const routes=[['国の経営（住民・資源・建設・領土）',(player,t)=>openManage?.(player,t,charter)],['物資を寄付して備蓄を増やす',(player,t)=>kingdomSupply(player,t,{form,eligible,unchanged:()=>!changed(first.raw),townRecord,trade,notice})],['集落の発展計画',openDevelopment],['建物の自動再建',openRebuild],['九世界の戦況と戦争',openWar],['疫禍の定期襲撃',openPandemic],['生き物博物館',openMuseum],['珍本の旅商人',openMerchant],...(/^hakkai:realm_[0-7]$/.test(town.d.id)?[['住人の仕事と暮らし',openLife]]:[])];
  const choice=await form(p,'§6国の台帳',body,[...routes.map(([title])=>[title]),...(owner?[['国の登録を解散']]:[]),['閉じる']]);
  if(!eligible()||!Number.isInteger(choice)||choice<0)return;if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
  if(choice<routes.length){const fn=routes[choice][1];if(typeof fn==='function')return fn(p,town);return notice(p,'§eこの画面を開けません');}
  if(!owner||choice!==routes.length)return;
  const confirm=await form(p,'国の登録を解散？','国名と本拠の登録だけを消します。村の備蓄・建物・住民・九世界戦争は消去しません。',[['解散する'],['戻る']]);
  if(confirm!==0||!eligible())return;if(changed(first.raw))return notice(p,'§e国の登録が変わりました。開き直してください');
  world.setDynamicProperty(KINGDOM_KEY,undefined);notice(p,'§a国の登録を解散しました');
 }catch(err){report('国の台帳',err);notice(p,'§e国の台帳を読み書きできません。記録を確認してください');}
}
