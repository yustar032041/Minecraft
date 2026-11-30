import {GameMode} from '@minecraft/server';
import {inspectReliefVillagers} from './village_relief.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const messages={eligible:'負傷・候補',healthy:'健康',dead:'生存を確認できない',regeneration:'既に再生中',danger:'近くに敵',unloaded:'未読込',invalid:'対象外',unknown:'状態不明'};
const num=n=>Math.round(n*10)/10;
export function reliefTriageText(data,scan,{active,enemy,mode}){
 const food=data.warFood??0,validFood=Number.isSafeInteger(food)&&food>=0&&food<=9;
 const last=data.warLast,hasBattle=Number.isSafeInteger(last?.id)&&last.id>0&&['victory','defeat'].includes(last.outcome);
 const reasons=[];
 if(!hasBattle)reasons.push('勝利または敗北の戦争記録を確認できません');
 if(!validFood)reasons.push('救護物資の記録が不明');else if(food===0)reasons.push('救護物資がありません');
 if(active||data.warBattle!==undefined)reasons.push('戦闘または戦争処理中');
 if(enemy===true)reasons.push('鐘の近くに敵対生物');else if(enemy!==false)reasons.push('敵を確認できません');
 if(![GameMode.Survival,GameMode.Adventure].includes(mode))reasons.push('救護はサバイバル／アドベンチャーで行います');
 const interesting=scan.rows.filter(x=>x.status!=='healthy'&&x.status!=='invalid');
 const detail=interesting.slice(0,10).map(x=>{
  const p=x.position?`${x.position.x}, ${x.position.y}, ${x.position.z}`:'位置不明';
  const hp=Number.isFinite(x.current)&&Number.isFinite(x.max)?`｜体力 ${num(x.current)}/${num(x.max)}`:'';
  return `${x.chosen?'§b候補':x.status==='eligible'?'§7負傷・候補外（上限・重複）':'§7'+(messages[x.status]??'状態不明')}｜${p}${hp}`;
 }).join('\n');
 return `鐘から16ブロック以内の読込中の村人を最大32体まで確認。今回の候補は最大5人、現在 ${scan.selected}人。${scan.scanned===32?'上限に達したため残りは確認していません。':''}\n救護物資：${validFood?`${food}/9`:'不明'}｜戦後記録：${hasBattle?`#${last.id}`:'なし・不明'}\n\n【処置の妨げ】\n${reasons.length?reasons.join('\n'):'台帳・鐘周辺に妨げは検出されませんでした'}\n\n【負傷・要確認の例】\n${detail||'表示する負傷者などは確認できませんでした。'}${interesting.length>10?`\nほか ${interesting.length-10}件は省略`:''}\n\n表示時点の一部の読込範囲だけで、人口や安全の保証ではありません。対象は移動・回復・変化します。実際の救護では改めて候補と確認画面を表示し、共有救護物資1を先払いして再生を試みます。死亡者の復活や毒の直接治療はなく、効果や返却は保証されません。`;
}
export async function openReliefTriage(p,t,{world,read,near,busy,form,openRelief,notice=()=>{},report=()=>{}}){
 try{
  if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!near())return notice(p,'§e鐘の近くで救護の点検を開いてください');
  const id=p.id,key=t.key,d=t.d,at={...t.l},raw=world.getDynamicProperty('hakkai:'+key),data=read(t),snapshot=JSON.stringify(data);
  const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,at)===0&&dist(p.location,at)<24&&d.isChunkLoaded(at)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(at)?.typeId)&&near();}catch{return false;}};
  const valid=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(read(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
  if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  const scan=inspectReliefVillagers(t);let active=true,enemy;
  try{active=busy();}catch(err){report('救護点検・戦闘',err);}
  try{enemy=d.getEntities({families:['monster'],location:at,maxDistance:28,closest:1}).some(e=>e.isValid);}catch(err){report('救護点検・敵',err);}
  const mode=p.getGameMode();if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  const choice=await form(p,'§b戦後救護の事前点検',reliefTriageText(data,scan,{active,enemy,mode}),[['戦後の村人救護へ'],['戻る']]);
  if(choice!==0)return;if(!valid())return notice(p,'§e村の記録や位置が変わりました。開き直してください');
  return await openRelief(p,t);
 }catch(err){report('戦後救護の事前点検',err);notice(p,'§e救護の点検を確認できません。鐘と住人の状態を確認してください');}
}
