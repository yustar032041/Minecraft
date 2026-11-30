import {readRecoveryProject,RECOVERY_PROJECTS} from './village_recovery_project.js';
import {readReliefDrive,RELIEF_DRIVE_ITEMS} from './village_relief_drive.js';

// A snapshot and navigation hub only. Each destination remains responsible
// for its own confirmation, authorization, concurrency and write checks.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max?`${n}/${max}`:'不明';
const outcome={victory:'勝利',defeat:'敗北',interrupted:'中断'};
const labels={active:'進行中',complete:'完了',abandoned:'中止'};
const buildLabels={building:'建設中',paused:'停止中',pending:'途中の設置を要確認',complete:'完成',abandoned:'中止',missing:'未登録',error:'点検できません'};
const issueLabels={battle:'戦闘または処理待ち',bell_unloaded:'鐘が未読込',bell_missing:'鐘がない',unattended:'近くに人がいない',monster:'近くに敵対生物',entities:'施設付近に人・生物等',unloaded:'未読込',floor:'床が不適切',modified:'設置済み部分の変更',occupied_block:'空間が塞がっている',error:'点検エラー'};
function lastText(b){
 if(b===undefined)return 'まだ記録なし';
 if(!b||!Number.isSafeInteger(b.id)||b.id<1||!Object.hasOwn(outcome,b.outcome)||!Number.isSafeInteger(b.losses)||b.losses<0)return '記録を確認できません';
 return `#${b.id} ${outcome[b.outcome]}｜敵による直接の村人被害 ${b.losses}人`;
}
function projectText(data){
 try{
  const p=readRecoveryProject(data);if(!p)return '未開始';const plan=RECOVERY_PROJECTS.find(x=>x.id===p.kind);
  return `#${p.battleId} ${plan.name}｜${labels[p.state]}\n  ${plan.items.map((x,i)=>`${x.name} ${p.counts[i]}/${x.goal}（残${x.goal-p.counts[i]}）`).join('・')}`;
 }catch{return '記録を確認できません。事業画面で確認してください';}
}
function driveText(data){
 try{
  const p=readReliefDrive(data);if(!p)return '未開始';
  const progress=RELIEF_DRIVE_ITEMS.map((x,i)=>`${x.name} ${p.counts[i]}/${x.goal}（残${x.goal-p.counts[i]}）`).join('・');
  const food=data.warFood??0,warning=p.state==='active'&&Number.isSafeInteger(food)&&food>7&&food<=9?'\n  最後の寄付には救護物資の空き2が必要':'';
  return `#${p.battleId} ${labels[p.state]}\n  ${progress}${warning}`;
 }catch{return '記録を確認できません。持ち寄り画面で確認してください';}
}
// Aggregate only valid, active efforts. This is a shared remaining amount, not
// a player's inventory check or a promise that a donation can be accepted.
function shortages(data){
 let project,drive;try{project=readRecoveryProject(data);drive=readReliefDrive(data);}catch{return '一部の記録を読めないため合計できません';}
 const totals=new Map(),add=(item,n,source)=>{if(!n)return;const previous=totals.get(item.id)??{name:item.name,count:0,parts:[]};previous.count+=n;previous.parts.push(`${source}${n}`);totals.set(item.id,previous);};
 if(project?.state==='active')RECOVERY_PROJECTS.find(x=>x.id===project.kind).items.forEach((x,i)=>add(x,x.goal-project.counts[i],'復興'));
 if(drive?.state==='active')RELIEF_DRIVE_ITEMS.forEach((x,i)=>add(x,x.goal-drive.counts[i],'救護'));
 return totals.size?[...totals.values()].map(x=>`${x.name} 残${x.count}個（${x.parts.join('＋')}）`).join('・'):'進行中の持ち寄りはありません';
}
function facilityText(x){
 if(!x||!Object.hasOwn(buildLabels,x.state))return '点検できません';
 if(x.state==='missing'||x.state==='error')return buildLabels[x.state];
 if(!Number.isSafeInteger(x.battleId)||!Number.isInteger(x.index)||!Number.isInteger(x.total)||!Number.isInteger(x.residentUsed)||!Number.isInteger(x.residentLimit)||!Array.isArray(x.issues))return '点検できません';
 const problems=x.issues.map(i=>issueLabels[i.code]??'その他の問題');
 const villagers=Number.isInteger(x.nearbyVillagers)&&x.nearbyVillagers>=0&&x.nearbyVillagers<=65?(x.nearbyVillagers===65?'65人以上':`${x.nearbyVillagers}人`):'不明';
 return `#${x.battleId} ${buildLabels[x.state]}｜建設 ${x.index}/${x.total}｜住人受入 ${x.residentUsed}/${x.residentLimit}${x.repairPending!==undefined?'｜手入れ予約を要確認':''}\n  鐘の23ブロック以内の読込中の村人：${villagers}\n  ${problems.length?'現在の点検：'+problems.join('・'):'現在の点検：妨げは検出されませんでした'}`;
}
function reminders(data,facility){
 let project;try{project=readRecoveryProject(data);}catch{return '';}
 if(project?.state!=='complete'||!facility||facility.battleId===project.battleId)return '';
 const lines=[];
 if(facility.repairPending!==undefined)lines.push('前の施設の手入れ予約を確認するまで、新しい施設は登録できません。');
 if(['building','paused','pending'].includes(facility.state))lines.push('前の施設が未完成です。新しい施設には完成か中止が必要です。');
 if(facility.state==='complete'&&Number.isInteger(facility.residentUsed)&&Number.isInteger(facility.residentLimit)&&facility.residentUsed<facility.residentLimit)lines.push('新しい施設を登録すると、前の施設の未使用の住人受入枠は失われます。');
 return lines.length?`\n\n【施設の引継ぎ注意】\n${lines.join('\n')}`:'';
}
export function recoveryDashboardText(data,facility,damage,busy){
 const goods=count(data.goods,200),food=count(data.warFood??0,9),candidate=Number.isSafeInteger(damage)&&damage>=0?`${damage}件`:'不明';
 return `【前回の村戦争】${lastText(data.warLast)}\n【状況】${busy||data.warBattle!==undefined?'戦闘または戦争処理中':'戦闘の停止を確認（安全の保証ではありません）'}\n【共有】村の備蓄 ${goods}｜救護物資 ${food}｜直接破壊の修復候補 ${candidate}\n\n【復興の持ち寄り】\n${projectText(data)}\n\n【施設・住人】\n${facilityText(facility)}\n\n【救護物資の持ち寄り】\n${driveText(data)}\n\n【共同でまだ必要な材料】\n${shortages(data)}${reminders(data,facility)}\n\n表示はこの鐘の台帳と読込中の施設の一時点です。候補は実被害や安全の証明ではなく、村人の人数は人口全体ではありません。復興は元の住人・荷物を復元しません。必要数は個人の持ち物の数ではなく、進行中の2つの事業の残数合計です。寄付や施設の登録前に、各画面で最新の状況と費用を確認してください。`;
}
export async function openRecoveryDashboard(p,t,{world,read,near,inspect,damageCount,busy,form,open,notice=()=>{},report=()=>{}}){
 try{
  if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!near())return notice(p,'§e鐘の近くで復興の状況を確認してください');
  const id=p.id,key=t.key,d=t.d,at={...t.l},raw=world.getDynamicProperty('hakkai:'+key),data=read(t),snapshot=JSON.stringify(data);
  const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,at)===0&&dist(p.location,at)<24&&d.isChunkLoaded(at)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(at)?.typeId)&&near();}catch{return false;}};
  const valid=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(read(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
  if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  let facility,damage,active;try{facility=inspect(t);}catch(err){report('復興の状況・施設',err);facility={state:'error'};}
  try{damage=damageCount(t);}catch(err){report('復興の状況・修復候補',err);}
  try{active=busy();}catch(err){report('復興の状況・戦闘',err);active=true;}
  if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  const choice=await form(p,'§6戦後の復興状況',recoveryDashboardText(data,facility,damage,active),[['復興の持ち寄り'],['施設・住人・手入れ'],['戦後の村人救護'],['救護物資の持ち寄り'],['修復候補の内訳'],['戻る']]);
  if(!Number.isInteger(choice)||choice<0||choice>=5)return;
  if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  return await open(choice,p,t);
 }catch(err){report('復興の状況画面',err);notice(p,'§e復興の状況を確認できません。村の台帳を開き直してください');}
}
