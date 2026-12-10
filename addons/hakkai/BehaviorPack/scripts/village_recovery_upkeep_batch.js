import {GameMode} from '@minecraft/server';

// Explicit bounded sequence using the existing durable one-cell reservation.
// It never retries, cancels, refunds or rolls back an ambiguous reservation.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const same=(a,b)=>['index','x','y','z','type'].every(k=>a?.[k]===b?.[k]);
const safeCandidate=a=>a&&Number.isSafeInteger(a.index)&&a.index>=0&&['x','y','z'].every(k=>Number.isSafeInteger(a[k])&&Math.abs(a[k])<30000000)&&typeof a.type==='string'&&/^minecraft:[a-z0-9_]+$/.test(a.type);
const modes=[GameMode.Survival,GameMode.Adventure];
function capture(p,t,{world,read,near,busy}){
 if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!modes.includes(p.getGameMode())||!near())return;
 const id=p.id,key=t.key,d=t.d,bell={...t.l},raw=world.getDynamicProperty('hakkai:'+key),snapshot=JSON.stringify(read(t)),data=JSON.parse(snapshot);
 const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,bell)===0&&dist(p.location,bell)<24&&d.isChunkLoaded(bell)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(bell)?.typeId)&&near()&&!busy()&&read(t).warBattle===undefined;}catch{return false;}};
 const valid=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(read(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
 return valid()?{data,raw,live,valid}:undefined;
}
function surveyed(t,api){
 const survey=api.repairSurvey(t);
 if(survey?.state!=='ready')return survey;
 if(!Array.isArray(survey.candidates)||survey.candidates.length>200||survey.candidates.some(x=>!safeCandidate(x))||new Set(survey.candidates.map(x=>x.index)).size!==survey.candidates.length)throw Error('invalid facility repair survey');
 return survey;
}
export async function openFacilityRepairBatch(p,t,ctx){
 const {world,read,near,busy,form,recoveryBuild,notice=()=>{},report=()=>{}}=ctx;
 let done=0,total=0,started=false;
 const stop=reason=>notice(p,`§eまとめ手入れ：${total}箇所中、完了確認${done}箇所。${reason} 成功分は残ります。備蓄・手入れ予約・現地を確認してください。`);
 try{
  let c=capture(p,t,ctx);if(!c)return notice(p,'§e鐘の近くで戦闘が終わってから確認してください');
  const originalLive=c.live;
  let survey=surveyed(t,recoveryBuild);if(!c.valid())return notice(p,'§e村の記録や戦況が変わりました。開き直してください');
  if(survey?.state==='pending')return notice(p,'§e先に「完成施設の手入れ」で支払済み予約を確認してください');
  if(survey?.state!=='ready')return notice(p,'§e完成済み施設と手入れの記録を確認してください');
  if(!survey.candidates.length)return notice(p,'§e空気になった設計位置はありません。改装中は手入れしないでください');
  const types=[...new Set(survey.candidates.map(x=>x.type))].sort();
  const kind=await form(p,'§6施設のまとめ手入れ：建材','完成施設の空気になった設計位置から、同じ建材を選びます。1箇所につき共有備蓄1を先払いし、既存の手入れ処理を順番に使用。意図的な撤去も候補なので改装中は使わないでください。',[...types.map(type=>[`${type.replace('minecraft:','')}：${survey.candidates.filter(x=>x.type===type).length}箇所`]),['戻る']]);
  if(!Number.isInteger(kind)||kind<0||kind>=types.length)return;if(!c.valid())return notice(p,'§e村の記録や戦況が変わりました。開き直してください');
  const candidates=survey.candidates.filter(x=>x.type===types[kind]);
  const number=await form(p,'§6施設のまとめ手入れ：件数',`同じ建材の候補${candidates.length}箇所から、設計順に最大数を選びます。空気でも安全とは限りません。`,[['最大1箇所'],['最大3箇所'],['最大6箇所'],['戻る']]);
  if(!Number.isInteger(number)||number<0||number>2)return;if(!c.valid())return notice(p,'§e村の記録や戦況が変わりました。開き直してください');
  const targets=candidates.slice(0,[1,3,6][number]).map(x=>({...x}));total=targets.length;
  if(!Number.isSafeInteger(c.data.goods)||c.data.goods<total||c.data.goods>200)return notice(p,`§e共有備蓄が足りないか確認できません。最大${total}必要です`);
  const locations=targets.map(x=>`${x.x}, ${x.y}, ${x.z}`).join('\n');
  const answer=await form(p,'§6この候補を順に手入れ？',`${types[kind].replace('minecraft:','')}：${total}箇所、各1・最大${total}の共有備蓄を使用。対象：\n${locations}\n\n各箇所は備蓄を先払いしてから設置を試みます。予約後に同じ建材が既にあれば設置せず完了扱いですが備蓄は戻りません。別の建材は上書きせず、危険・占有・未読込・記録の変更・失敗などで残りを停止。成功分は残り、失敗時は支払済み予約が残る場合があります。自動返却・自動再開はありません。現物材料は使いません。保護アドオン非対応、改装に注意し、全員の了承とバックアップが必要です。`,[['了承して手入れ'],['戻る']]);
  if(answer!==0)return;if(!c.valid())return notice(p,'§e村の記録や戦況が変わりました。開き直してください');
  survey=surveyed(t,recoveryBuild);if(!c.valid()||survey?.state!=='ready'||targets.some(a=>!survey.candidates.some(b=>same(a,b))))return notice(p,'§e対象や村の記録が変わりました。手入れしていません');
  for(const target of targets){
   if(!originalLive()||!c.valid()||!originalLive())return stop('村や戦況が変わったため停止。');
   const now=surveyed(t,recoveryBuild);
   if(!c.valid()||now?.state!=='ready'||!now.candidates.some(x=>same(x,target)))return stop('対象や記録が変わったため停止。');
   const previous=c.data;
   started=true;const status=recoveryBuild.startRepair(p,t,target.index,c.raw);
   if(status!=='repaired')return stop('この箇所は完了を確認できず停止。');
   done++;
   // The existing engine removes its temporary reservation after the one-cell
   // write. Refuse to advance on any other record change or ambiguous save.
   const expected=JSON.stringify({...previous,goods:previous.goods-1,lifeRecoveryBuild:{...previous.lifeRecoveryBuild,repair:undefined}});
   const before=c,next=capture(p,t,ctx);
   if(!originalLive()||!before.live()||!next||!before.live()||!originalLive()||next.raw!==expected||JSON.stringify(next.data)!==expected||!next.valid()||!originalLive()||world.getDynamicProperty('hakkai:'+t.key)!==expected)return stop('完了後に記録や位置が変わったため停止。');
   c=next;
  }
  return notice(p,`§aまとめ手入れ：${done}箇所の完了を確認しました。1箇所につき共有備蓄1を使用。現地と台帳を確認してください。`);
 }catch(err){report('復興施設のまとめ手入れ',err);return started?stop('確認または書込でエラーが発生し停止。'):notice(p,'§eまとめ手入れを確認できません。施設と村の記録を確認してください');}
}
