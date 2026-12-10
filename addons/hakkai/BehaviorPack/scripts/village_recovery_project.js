import {GameMode} from '@minecraft/server';
import {addVillageMemory} from './village_life.js';

// A village-local shared project. Optional physical construction is managed
// separately, at a selected bell, and is not a cure, protection or a census.
export const RECOVERY_PROJECTS=Object.freeze([
 Object.freeze({id:'shelter',name:'住まいの備え',items:Object.freeze([Object.freeze({id:'minecraft:oak_planks',name:'オークの板材',goal:8}),Object.freeze({id:'minecraft:cobblestone',name:'丸石',goal:8}),Object.freeze({id:'minecraft:bread',name:'パン',goal:4})])}),
 Object.freeze({id:'farm',name:'畑と食卓の備え',items:Object.freeze([Object.freeze({id:'minecraft:wheat',name:'小麦',goal:8}),Object.freeze({id:'minecraft:carrot',name:'ニンジン',goal:8}),Object.freeze({id:'minecraft:bone_meal',name:'骨粉',goal:4})])}),
 Object.freeze({id:'lighting',name:'帰り道の備え',items:Object.freeze([Object.freeze({id:'minecraft:torch',name:'たいまつ',goal:8}),Object.freeze({id:'minecraft:cobblestone',name:'丸石',goal:8}),Object.freeze({id:'minecraft:glass',name:'ガラス',goal:4})])})
]);
const modes=[GameMode.Survival,GameMode.Adventure];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const validId=n=>Number.isSafeInteger(n)&&n>0;
const projectFor=id=>RECOVERY_PROJECTS.find(x=>x.id===id);
export function readRecoveryProject(data){
 const x=data?.lifeRecoveryProject;if(x===undefined)return;
 const plan=projectFor(x?.kind);
 if(!x||x.v!==1||!validId(x.battleId)||!['victory','defeat'].includes(x.outcome)||!plan||!['active','complete','abandoned'].includes(x.state)||!Array.isArray(x.counts)||x.counts.length!==plan.items.length||x.counts.some((n,i)=>!Number.isSafeInteger(n)||n<0||n>plan.items[i].goal||n%2))throw Error('invalid recovery project');
 const done=x.counts.every((n,i)=>n===plan.items[i].goal);if((x.state==='complete')!==done)throw Error('invalid recovery project progress');
 return {v:1,battleId:x.battleId,outcome:x.outcome,kind:x.kind,state:x.state,counts:x.counts.slice()};
}
function lastBattle(data){const b=data?.warLast;return validId(b?.id)&&['victory','defeat'].includes(b.outcome)?b:undefined;}
function canStart(data,project){const b=lastBattle(data);return data.warBattle===undefined&&b&&(!project||project.state!=='active'&&b.id>project.battleId)?b:undefined;}
function capture(p,t,{world,near,townRecord}){
 if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!modes.includes(p.getGameMode())||!near())return;
 const id=p.id,key=t.key,d=t.d,at={...t.l},raw=world.getDynamicProperty('hakkai:'+key),data=townRecord(t),snapshot=JSON.stringify(data);
 const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,at)===0&&d.isChunkLoaded(at)&&near();}catch{return false;}};
 const valid=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(townRecord(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
 return valid()?{data,valid,live,raw,key}:undefined;
}
function itemRows(project,plan){return plan.items.map((x,i)=>[`${x.name} ${project.counts[i]}/${x.goal}`]);}
function sameStack(a,b){if(!a||!b)return !a&&!b;return a.typeId===b.typeId&&a.amount===b.amount&&typeof a.isStackableWith==='function'&&a.isStackableWith(b);}
// Prefer a reported uncertainty over returning items when a contribution may
// already have committed. Slot and record recovery are conditional, not blind.
export function donateRecoveryMaterials({container,item,count,items,c,world,t,townRecord,townSave,next,verify,afterSave,report=()=>{},label='復興事業'}){
 const changes=[],nextRaw=JSON.stringify(next),beforeRaw=JSON.stringify(c.data);let attemptedSave=false;
 try{
  if(!container||!Number.isInteger(container.size)||container.size<0||container.size>256||!verify())throw Error('invalid contribution context');
  const costs=items??[{id:item,count}];
  if(!Array.isArray(costs)||!costs.length||costs.length>3||costs.some(x=>!x||typeof x.id!=='string'||!x.id||!Number.isSafeInteger(x.count)||x.count<1||x.count>64)||new Set(costs.map(x=>x.id)).size!==costs.length)throw Error('invalid contribution materials');
  const remaining=new Map(costs.map(x=>[x.id,x.count]));
  for(let i=0;i<container.size&&[...remaining.values()].some(n=>n>0);i++){
   const source=container.getItem(i),left=remaining.get(source?.typeId)??0;if(!left)continue;
   const old=source.clone();if(!sameStack(source,old)||!Number.isSafeInteger(old.amount)||old.amount<1)throw Error('unsupported item stack');
   const n=Math.min(left,old.amount),nextItem=old.amount===n?undefined:old.clone();if(nextItem)nextItem.amount-=n;
   changes.push({i,old,next:nextItem,written:false});remaining.set(source.typeId,left-n);
  }
  if([...remaining.values()].some(n=>n>0))return 'missing';
  for(const x of changes){
   if(!verify()||!sameStack(container.getItem(x.i),x.old))throw Error('inventory or project changed');
   x.written=true;container.setItem(x.i,x.next);
   if(!verify()||!sameStack(container.getItem(x.i),x.next))throw Error('inventory or project changed after write');
  }
  if(!verify()||changes.some(x=>!sameStack(container.getItem(x.i),x.next)))throw Error('inventory or project changed before save');
  attemptedSave=true;townSave(t,next);
  if(!afterSave()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw||JSON.stringify(townRecord(t))!==nextRaw||changes.some(x=>!sameStack(container.getItem(x.i),x.next))||!afterSave()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw)throw Error('recovery project save not confirmed');
  return 'ok';
 }catch(err){
  let refund=!attemptedSave,uncertain=false;
  if(attemptedSave)try{
   const raw=world.getDynamicProperty('hakkai:'+c.key),cache=JSON.stringify(townRecord(t));
   if(raw===c.raw&&cache===beforeRaw)refund=true;
   else if(raw===nextRaw&&cache===nextRaw){
    townSave(t,c.data);
    refund=world.getDynamicProperty('hakkai:'+c.key)===beforeRaw&&JSON.stringify(townRecord(t))===beforeRaw;
   }
   if(!refund)uncertain=true;
  }catch(e){uncertain=true;report(`${label}の記録復旧失敗`,e);}
  const stableRecord=()=>{const raw=world.getDynamicProperty('hakkai:'+c.key);return (raw===c.raw||raw===beforeRaw)&&JSON.stringify(townRecord(t))===beforeRaw&&world.getDynamicProperty('hakkai:'+c.key)===raw;};
  if(refund)for(const x of changes.reverse())if(x.written)try{
   if(attemptedSave&&!stableRecord())throw Error('record changed during item recovery');
   const value=container.getItem(x.i);if(sameStack(value,x.old))continue;
   if(!sameStack(value,x.next))throw Error('item stack changed');
   container.setItem(x.i,x.old);if(!sameStack(container.getItem(x.i),x.old)||attemptedSave&&!stableRecord())throw Error('item restore not confirmed');
  }catch(e){uncertain=true;report(`${label}の持ち物復旧失敗`,e);}
  report(uncertain?`${label}失敗（復旧要確認）`:`${label}失敗（復旧を試行）`,err);
  return 'error';
 }
}
// Used by both village-life and war menus. A project started after an older
// battle stays completable after later battles; starting a new one requires a
// newer completed battle. Explicit abandonment forfeits donated materials;
// incomplete contributions never expire or auto-refund.
export async function openRecoveryProject(p,t,ctx){
 const {world,war,form,near,townRecord,townSave,space,seasonDay,notice=()=>{},report=()=>{}}=ctx;
 try{
  const c=capture(p,t,ctx);if(!c)return notice(p,'§e村の記録を開ける場所で確認してください');
  const data=c.data,project=readRecoveryProject(data),busy=war.active()||data.warBattle!==undefined,b=canStart(data,project);
  const plan=project&&projectFor(project.kind),summary=project?`${plan.name}｜戦争 #${project.battleId}｜${project.state==='complete'?'完了':project.state==='abandoned'?'中止':plan.items.map((x,i)=>`${x.name} ${project.counts[i]}/${x.goal}`).join('・')}`:'事業はまだありません。';
  const select=await form(p,'§6村の復興持ち寄り',`${summary}\n\n同じ村の台帳にある村戦争の勝利・敗北後、共同事業を1つ選びます。別の鐘や文化名所の台帳とは共有しません。みんなで現物を持ち寄り、完了時に共有備蓄を最大8増やし、村の復興実績と思い出を記録。元の建物・住人・荷物は戻りません。鐘の戦争画面から完成後に別途、場所を指定した施設建設と新しい住人の受入を選べます。物品報酬や保護はありません。戦争中は操作できません。`,[['事業を始める'],['材料を持ち寄る'],['戻る'],['進行中の事業を中止'],['必要な各材料を2個ずつ持ち寄る']]);
  if(select!==0&&select!==1&&select!==3&&select!==4)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  if(busy)return notice(p,'§e戦争中は復興事業を操作できません');
  if(select===3){
   if(!project||project.state!=='active')return notice(p,'§e中止できる事業はありません');
   const answer=await form(p,'§c復興事業を中止？',`${plan.name}の進捗を中止します。すでに寄付された ${plan.items.map((x,i)=>`${x.name}${project.counts[i]}個`).join('・')} は返却されず、報酬・復興実績も得られません。同じ戦争から別の事業は始められません。ほかの参加者にも確認してください。`,[['中止する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
   const day=seasonDay();if(!Number.isSafeInteger(day)||day<0)throw Error('invalid recovery day');
   const next=addVillageMemory({...data,lifeRecoveryProject:{...project,state:'abandoned'}},day,`${plan.name}の持ち寄りを中止`,p.name),nextRaw=JSON.stringify(next);
   townSave(t,next);if(!c.live()||war.active()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw||JSON.stringify(townRecord(t))!==nextRaw||!c.live()||war.active()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw)throw Error('recovery project abandonment not confirmed');
   notice(p,'§e事業を中止しました。寄付された材料は返却されません');return;
  }
  if(select===0){
   if(project?.state==='active')return notice(p,'§e進行中の事業を完成するか、中止してください。納めた材料は返却されません');
   if(!b)return notice(p,'§e新しい勝利または敗北の戦争記録が必要です');
   const choice=await form(p,'§6復興事業を選ぶ','今回の戦争につき1種類。開始後の変更はできず、中止しても材料は返却されません。後の戦争後も残りを続けられます。',[...RECOVERY_PROJECTS.map(x=>[`${x.name}：${x.items.map(i=>`${i.name}${i.goal}`).join('・')}`]),['戻る']]);
   if(!Number.isInteger(choice)||choice<0||choice>=RECOVERY_PROJECTS.length)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
   const selected=RECOVERY_PROJECTS[choice],answer=await form(p,'§6この復興事業を開始？',`${selected.name}：${selected.items.map(x=>`${x.name}${x.goal}個`).join('、')}を参加者が消費して共同で集めます。完了で村の抽象備蓄を最大8増やし、復興実績を1記録。完成後は鐘の戦争画面で確認と場所指定を行うと別途、施設を建設できます。元の建物や村人は復元しません。次の事業を開始すると前の完成特典を使えなくなる場合があります。種類の変更や材料の返却はできず、中止しても同じ戦争でやり直せません。村のみんなに確認してください。`,[['開始する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||war.active()||!canStart(c.data,readRecoveryProject(c.data)))return notice(p,'§e村や戦況が変わりました。開き直してください');
   const next={...data,lifeRecoveryProject:{v:1,battleId:b.id,outcome:b.outcome,kind:selected.id,state:'active',counts:[0,0,0]}};
   townSave(t,next);const nextRaw=JSON.stringify(next);if(!c.live()||war.active()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw||JSON.stringify(townRecord(t))!==nextRaw||!c.live()||war.active()||world.getDynamicProperty('hakkai:'+c.key)!==nextRaw)throw Error('recovery project start not confirmed');notice(p,'§a復興事業を開始しました。材料は各自の持ち物から寄付します');return;
  }
  if(!project||project.state!=='active')return notice(p,'§e進行中の復興事業はありません');
  let contributions;
  if(select===4){
   // Each unfinished requirement receives exactly two, no substitutes or
   // partial sets. All types are planned before any slot is written.
   contributions=plan.items.map((m,i)=>({m,i,count:project.counts[i]<m.goal?2:0})).filter(x=>x.count);
   if(!contributions.length)return notice(p,'§e寄付できる材料がありません');
   const lines=contributions.map(x=>`${x.m.name}：2個（${project.counts[x.i]}/${x.m.goal} → ${project.counts[x.i]+2}/${x.m.goal}）`).join('\n');
   const complete=project.counts.every((n,i)=>n+(contributions.some(x=>x.i===i)?2:0)===plan.items[i].goal);
   const answer=await form(p,'§6各材料を2個ずつ寄付？',`${lines}\n\n本人の持ち物から表示した全種類を2個ずつ消費します。集まり済みの種類には寄付しません。1種類でも不足すれば寄付しません。${complete?'この寄付で事業が完了します。':''}寄付は取り消せず、持ち物と台帳の書込は非原子的です。失敗時に結果が不明なら重複を避けるため自動返却しない場合があります。`,[['了承して寄付'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||war.active()||c.data.warBattle!==undefined)return notice(p,'§e村や戦況が変わりました。開き直してください');
  }else{
   const selected=await form(p,`§6${plan.name}`,`各材料を本人の持ち物から2個か4個ずつ寄付します。進捗は村で共有され、寄付した現物は戻りません。完了で備蓄を最大8増やします。`,[...itemRows(project,plan),['戻る']]);
   if(!Number.isInteger(selected)||selected<0||selected>=plan.items.length)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
   const material=plan.items[selected],remaining=material.goal-project.counts[selected];if(!remaining)return notice(p,'§eこの材料は集まりました');
   const choice=await form(p,'§6持ち寄る数',`${material.name}：残り${remaining}個。必要数を超える寄付や一部分だけの寄付はしません。`,[['2個'],['4個'],['戻る']]);
   if(!Number.isInteger(choice)||choice<0||choice>1)return;if(!c.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
   const count=choice===0?2:4;if(count>remaining)return notice(p,'§e必要な残り数を超えています');
   const answer=await form(p,'§6寄付の確認',`${material.name}${count}個を消費し、村の共有事業に寄付します。取消や材料の返却はできません。持ち物と村の記録の書込は非原子的で、結果が不明な時は重複を避けるため自動返却しない場合があります。`,[['寄付する'],['戻る']]);
   if(answer!==0)return;if(!c.valid()||war.active()||c.data.warBattle!==undefined)return notice(p,'§e村や戦況が変わりました。開き直してください');
   contributions=[{m:material,i:selected,count}];
  }
  if(!Number.isSafeInteger(data.goods)||data.goods<0||data.goods>200||!Number.isSafeInteger(data.lifeRecoveries??0)||(data.lifeRecoveries??0)<0||(data.lifeRecoveries??0)>100000)throw Error('invalid village recovery ledger');
  const day=seasonDay();if(!Number.isSafeInteger(day)||day<0)throw Error('invalid recovery day');
  const counts=project.counts.slice();for(const x of contributions)counts[x.i]+=x.count;
  const complete=counts.every((n,i)=>n===plan.items[i].goal),gain=complete?Math.min(8,200-data.goods):0;
  let next={...data,lifeRecoveryProject:{...project,counts,state:complete?'complete':'active'}};
  if(complete)next=addVillageMemory({...next,goods:data.goods+gain,lifeRecoveries:Math.min(100000,(data.lifeRecoveries??0)+1)},day,`${plan.name}を皆で完了（備蓄+${gain}）`,p.name);
  const verify=()=>c.valid()&&!war.active()&&seasonDay()===day;
  const afterSave=()=>c.live()&&!war.active()&&seasonDay()===day;
  const result=donateRecoveryMaterials({container:space(p),items:contributions.map(x=>({id:x.m.id,count:x.count})),c,world,t,townRecord,townSave,next,verify,afterSave,report});
  if(result!=='ok')return notice(p,result==='missing'?'§e必要な材料が足りません':'§e寄付に失敗しました。持ち物と村の記録を確認してください');
  notice(p,complete?`§a${plan.name}が完了！ 村の備蓄 +${gain}、復興を記録しました`:`§a${contributions.map(x=>`${x.m.name}を${x.count}個`).join('・')}持ち寄りました`);
 }catch(err){report('村の復興持ち寄り',err);notice(p,'§e復興事業を確認できません。持ち物と村の記録を確認してください');}
}
