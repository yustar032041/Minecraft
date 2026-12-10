import {GameMode} from '@minecraft/server';
import {addVillageMemory} from './village_life.js';
import {donateRecoveryMaterials} from './village_recovery_project.js';

// One optional village-local relief drive per completed village war. Donated
// items are consumed; the result is shared abstract warFood, not physical aid.
export const RELIEF_DRIVE_ITEMS=Object.freeze([
 Object.freeze({id:'minecraft:bread',name:'パン',goal:6}),
 Object.freeze({id:'minecraft:carrot',name:'ニンジン',goal:6})
]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const modes=[GameMode.Survival,GameMode.Adventure];
const validId=n=>Number.isSafeInteger(n)&&n>0;
const lastBattle=data=>validId(data.warLast?.id)&&['victory','defeat'].includes(data.warLast.outcome)?data.warLast:undefined;
export function readReliefDrive(data){
 const x=data?.lifeReliefDrive;if(x===undefined)return;
 if(!x||x.v!==1||!validId(x.battleId)||!['victory','defeat'].includes(x.outcome)||!['active','complete','abandoned'].includes(x.state)||!Array.isArray(x.counts)||x.counts.length!==2||x.counts.some((n,i)=>!Number.isSafeInteger(n)||n<0||n>RELIEF_DRIVE_ITEMS[i].goal||n%2))throw Error('invalid relief drive');
 const complete=x.counts.every((n,i)=>n===RELIEF_DRIVE_ITEMS[i].goal);if((x.state==='complete')!==complete)throw Error('invalid relief drive progress');
 return {v:1,battleId:x.battleId,outcome:x.outcome,state:x.state,counts:x.counts.slice()};
}
function capture(p,t,{world,near,read,busy}){
 if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!modes.includes(p.getGameMode())||!near())return;
 const id=p.id,key=t.key,d=t.d,bell={...t.l},raw=world.getDynamicProperty('hakkai:'+key),data=read(t),snapshot=JSON.stringify(data);
 const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,bell)===0&&dist(p.location,bell)<24&&d.isChunkLoaded(bell)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(bell)?.typeId)&&near()&&!busy();}catch{return false;}};
 const valid=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(read(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
 return valid()?{id,key,raw,data,live,valid}:undefined;
}
const foodOf=data=>{const n=data.warFood??0;if(!Number.isSafeInteger(n)||n<0||n>9)throw Error('invalid aid stock');return n;};
export async function openReliefDrive(p,t,ctx){
 const {world,read,save,near,busy,form,space,day,notice=()=>{},report=()=>{}}=ctx;
 try{
  const c=capture(p,t,ctx);if(!c)return notice(p,'§e鐘の近くで戦闘が終わってから確認してください');
  const data=c.data,drive=readReliefDrive(data),food=foodOf(data),today=day();
  if(data.warBattle!==undefined||!Number.isSafeInteger(today)||today<0)return notice(p,'§e戦争または村の日付を確認してください');
  const summary=drive?`戦争 #${drive.battleId}｜${drive.state==='active'?'進行中':drive.state==='complete'?'完了':'中止'}｜${RELIEF_DRIVE_ITEMS.map((m,i)=>`${m.name} ${drive.counts[i]}/${m.goal}`).join('・')}`:'まだ支援募集はありません。';
  const choice=await form(p,'§b戦後の救護物資持ち寄り',`${summary}\n村の救護物資 ${food}/9\n\n村戦争の勝利・敗北ごとに1回、パン6個とニンジン6個を皆で持ち寄ると、共有の救護物資が2増えます。実際の食料を消費し、現物報酬はありません。物資は戦争時の救護や戦後の村人救護で共有。完成には物資が7以下である必要があります。別の村とは共有せず、戦闘中は操作できません。`,[['支援募集を始める'],['食料を持ち寄る'],['§c進行中の募集を中止'],['戻る'],['必要な食料を2個ずつ持ち寄る']]);
  if(![0,1,2,4].includes(choice))return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
  if(choice===0){
   const b=lastBattle(data);if(drive?.state==='active')return notice(p,'§e進行中の募集を完成するか中止してください');
   if(!b||drive&&b.id<=drive.battleId)return notice(p,'§e新しい勝利または敗北の戦争記録が必要です');
   const ok=await form(p,'§b救護物資の募集を開始？','パン6個とニンジン6個を共同で寄付し、完了で村の救護物資を2増やします。途中の寄付は返せず、中止しても同じ戦争では再開できません。後の戦争の後も途中の募集は続けられます。村の皆に確認してください。',[['開始する'],['戻る']]);
   if(ok!==0)return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
   const next={...data,lifeReliefDrive:{v:1,battleId:b.id,outcome:b.outcome,state:'active',counts:[0,0]}},nextRaw=JSON.stringify(next);
   save(t,next);if(!c.live()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw||JSON.stringify(read(t))!==nextRaw||!c.live()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw)throw Error('relief drive start not confirmed');
   return notice(p,'§a救護物資の募集を開始しました');
  }
  if(choice===2){
   if(!drive||drive.state!=='active')return notice(p,'§e進行中の募集はありません');
   const answer=await form(p,'§c救護物資の募集を中止？',`寄付済みのパン${drive.counts[0]}個・ニンジン${drive.counts[1]}個は返りません。救護物資は増えず、同じ戦争で募集を再開できません。村の皆に確認してください。`,[['中止する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
   const next=addVillageMemory({...data,lifeReliefDrive:{...drive,state:'abandoned'}},today,'救護物資の持ち寄りを中止（寄付は返却なし）',p.name),nextRaw=JSON.stringify(next);
   save(t,next);if(!c.live()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw||JSON.stringify(read(t))!==nextRaw||!c.live()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw)throw Error('relief drive abandonment not confirmed');
   return notice(p,'§e募集を中止しました。寄付した食料は戻りません');
  }
  if(!drive||drive.state!=='active')return notice(p,'§e進行中の募集はありません');
  let contributions,counts,complete;
  if(choice===4){
   contributions=RELIEF_DRIVE_ITEMS.map((m,i)=>({m,i,count:drive.counts[i]<m.goal?2:0})).filter(x=>x.count);
   if(!contributions.length)return notice(p,'§e寄付できる食料がありません');
   counts=drive.counts.slice();for(const x of contributions)counts[x.i]+=x.count;
   complete=counts.every((n,i)=>n===RELIEF_DRIVE_ITEMS[i].goal);
   if(complete&&food>7)return notice(p,'§e救護物資を2受け取る空きがありません。7以下にしてから最後に寄付してください');
   const lines=contributions.map(x=>`${x.m.name}：2個（${drive.counts[x.i]}/${x.m.goal} → ${counts[x.i]}/${x.m.goal}）`).join('\n');
   const answer=await form(p,'§b必要な食料を2個ずつ寄付？',`${lines}\n\n本人の持ち物から表示した全種類を2個ずつ消費します。集まり済みの種類には寄付しません。1種類でも不足すれば寄付しません。${complete?'最後の寄付となり共有救護物資が2増えます。':''}取り消しや返却はできません。持ち物と台帳の書込は非原子的で、失敗時の結果が不明なら自動返却しない場合があります。`,[['寄付する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
  }else{
   const pick=await form(p,'§b持ち寄る食料',`各自の持ち物から2個か4個ずつ寄付します。寄付は取り消せません。最後の寄付には救護物資の空き2が必要です。`,[...RELIEF_DRIVE_ITEMS.map((m,i)=>[`${m.name} ${drive.counts[i]}/${m.goal}`]),['戻る']]);
   if(!Number.isInteger(pick)||pick<0||pick>=RELIEF_DRIVE_ITEMS.length)return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
   const material=RELIEF_DRIVE_ITEMS[pick],remaining=material.goal-drive.counts[pick];if(!remaining)return notice(p,'§eこの食料は集まりました');
   const amount=await form(p,'§b持ち寄る数',`${material.name}は残り${remaining}個。必要数を超えて寄付できません。`,[['2個'],['4個'],['戻る']]);
   if(![0,1].includes(amount))return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
   const count=amount===0?2:4;if(count>remaining)return notice(p,'§e必要な残り数を超えています');
   counts=drive.counts.slice();counts[pick]+=count;complete=counts.every((n,i)=>n===RELIEF_DRIVE_ITEMS[i].goal);
   if(complete&&food>7)return notice(p,'§e救護物資を2受け取る空きがありません。7以下にしてから最後に寄付してください');
   const answer=await form(p,'§b食料寄付の確認',`${material.name}${count}個を消費します。${complete?'最後の寄付となり共有救護物資が2増えます。':'共同の進捗に加わります。'}取り消しや返却はできません。持ち物と台帳の書込は非原子的で、失敗時の結果が不明なら自動返却しない場合があります。`,[['寄付する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
   contributions=[{m:material,i:pick,count}];
  }
  let next={...data,lifeReliefDrive:{...drive,counts,state:complete?'complete':'active'}};
  if(complete)next=addVillageMemory({...next,warFood:food+2},today,'皆で救護物資を持ち寄った（救護物資+2）',p.name);
  const result=donateRecoveryMaterials({container:space(p),items:contributions.map(x=>({id:x.m.id,count:x.count})),c,world,t,townRecord:read,townSave:save,next,verify:()=>c.valid()&&day()===today,afterSave:()=>c.live()&&day()===today,report,label:'救護物資の持ち寄り'});
  if(result!=='ok')return notice(p,result==='missing'?'§e必要な食料が足りません':'§e寄付を確認できません。持ち物と村の記録を確認してください');
  return notice(p,complete?'§a持ち寄りが完了！ 村の救護物資 +2':`§a${contributions.map(x=>`${x.m.name}を${x.count}個`).join('・')}持ち寄りました`);
 }catch(err){report('救護物資の持ち寄り',err);notice(p,'§e持ち寄りを確認できません。持ち物と村の記録を確認してください');}
}
