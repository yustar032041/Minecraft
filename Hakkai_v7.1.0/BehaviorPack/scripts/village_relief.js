import {GameMode} from '@minecraft/server';
import {addVillageMemory} from './village_life.js';

// Voluntary, bounded postwar aid. This is not resurrection, a cure, an
// inventory transfer, automatic healing, or a guarantee of safety.
const modes=[GameMode.Survival,GameMode.Adventure];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const ids=new Set(['minecraft:villager','minecraft:villager_v2']);
const validBattle=b=>Number.isSafeInteger(b?.id)&&b.id>0&&['victory','defeat'].includes(b.outcome);
const limit=5,range=16,duration=160;
function threatened(d,at,radius){return d.getEntities({families:['monster'],location:at,maxDistance:radius,closest:1}).some(e=>e.isValid);}
function eligible(e,d,at){
 try{
  if(!e?.isValid||!ids.has(e.typeId)||typeof e.id!=='string'||!e.id||e.id.length>256||e.dimension?.id!==d.id||dist(e.location,at)>range||!d.isChunkLoaded(e.location))return false;
  const health=e.getComponent('minecraft:health');
  if(!health||!Number.isFinite(health.currentValue)||!Number.isFinite(health.effectiveMax)||health.currentValue<=0||health.currentValue>=health.effectiveMax)return false;
  // Do not overwrite an existing effect, even if weaker or nearly expired.
  if(e.getEffect('regeneration'))return false;
  return !threatened(d,e.location,12);
 }catch{return false;}
}
function candidates(t){
 const {d,l}=t,seen=new Set(),list=[];
 for(const e of d.getEntities({families:['villager'],location:l,maxDistance:range,closest:32})){
  if(!eligible(e,d,l)||seen.has(e.id))continue;seen.add(e.id);list.push(e);if(list.length===limit)break;
 }
 return list;
}
export async function openVillageRelief(p,t,{world,read,save,near,busy,day,form,notice=()=>{},report=()=>{}}){
 try{
  if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||!modes.includes(p.getGameMode())||!near())return notice(p,'§e鐘の近くで救護を確認してください');
  const key=t.key,d=t.d,at={...t.l},id=p.id,raw=world.getDynamicProperty('hakkai:'+key),data=read(t),snapshot=JSON.stringify(data),today=day(),food=data.warFood??0;
  const live=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&p.dimension.id===d.id&&t.key===key&&t.d===d&&dist(t.l,at)===0&&dist(p.location,at)<24&&d.isChunkLoaded(at)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(at)?.typeId)&&near()&&!busy()&&!threatened(d,at,28);}catch{return false;}};
  const unchanged=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(read(t))===snapshot&&live()&&world.getDynamicProperty('hakkai:'+key)===raw;}catch{return false;}};
  if(!Number.isSafeInteger(today)||today<0||!validBattle(data.warLast)||data.warBattle!==undefined||!Number.isSafeInteger(food)||food<0||food>9)return notice(p,'§e戦後の記録と救護物資を確認してください');
  if(!unchanged())return notice(p,'§e戦闘・魔物・村の位置や記録を確認してください');
  if(food<1)return notice(p,'§e救護物資がありません。村の備蓄6で用意できます');
  const proposed=candidates(t),selected=proposed.map(e=>e.id);if(!selected.length)return notice(p,'§e近くに救護できる負傷した村人がいません');
  const positions=proposed.map(e=>`${Math.floor(e.location.x)}, ${Math.floor(e.location.y)}, ${Math.floor(e.location.z)}`).join('\n');
  const answer=await form(p,'§b戦後の村人救護',`戦争 #${data.warLast.id} の後、救護物資を1消費し、鐘から16ブロック以内の負傷した村人最大${limit}人へ約8秒間の再生を試みます。対象候補 ${selected.length}人：\n${positions}\n\n救護物資は戦争中にも使う村の共有資源です。存命の村人だけが対象で、既に再生中の村人には上書きしません。戦闘・近くの敵・移動・未読込などで処置できない場合があります。死亡者は復活せず、毒や病気を直接治しません。回復や安全は保証されず、物資は成功前に消費され、失敗しても自動返却されません。`,[['了承して救護'],['戻る']]);
  if(answer!==0)return;if(!unchanged()||day()!==today)return notice(p,'§e村や戦況が変わりました。開き直してください');
  const present=new Map(candidates(t).map(e=>[e.id,e])),targets=selected.map(x=>present.get(x)).filter(Boolean);
  if(!targets.length||!unchanged())return notice(p,'§e対象が移動・回復したか村の状況が変わりました。物資は使っていません');
  const next=addVillageMemory({...data,warFood:food-1},today,'戦後救護に救護物資1を支出（成果未確認）',p.name),nextRaw=JSON.stringify(next);
  // Charge before effect writes. If the write or later effect is ambiguous,
  // never retry or refund automatically; report that inspection is required.
  save(t,next);
  const committed=()=>{try{return live()&&world.getDynamicProperty('hakkai:'+key)===nextRaw&&JSON.stringify(read(t))===nextRaw&&live()&&world.getDynamicProperty('hakkai:'+key)===nextRaw;}catch{return false;}};
  if(!committed())throw Error('relief reservation not confirmed');
  let tried=0;
  for(const e of targets){
   if(!committed())break;
   if(!eligible(e,d,at)||!committed()||!eligible(e,d,at))continue;
   tried++;try{e.addEffect('regeneration',duration,{amplifier:0,showParticles:false});}catch(err){report('村人の戦後救護',err);}
  }
  return notice(p,`§b救護物資1を使用し、${tried}人に再生を試みました。回復は保証されません`);
 }catch(err){report('戦後の村人救護',err);notice(p,'§e救護を確認できません。村の物資と住人の状態を確認してください');}
}
