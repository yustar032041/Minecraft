import {GameMode} from '@minecraft/server';

// A batch is only a bounded sequence of existing single-block repairs. It is
// not atomic, background automation or protection; each block can fail/skip.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const same=(a,b)=>['x','y','z','type'].every(k=>a?.[k]===b?.[k]);
function capture(p,t,{world,near,townRecord}){
 if(!p?.isValid||p.typeId!=='minecraft:player'||typeof p.id!=='string'||!p.id||p.id.length>256||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!near())return;
 const id=p.id,key=t.key,d=t.d,bell={...t.l},raw=world.getDynamicProperty('hakkai:'+key),data=townRecord(t),snapshot=JSON.stringify(data);
 const valid=()=>{try{return p.isValid&&p.id===id&&p.typeId==='minecraft:player'&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())&&p.dimension.id===d.id&&dist(p.location,bell)<24&&t.key===key&&t.d===d&&dist(t.l,bell)===0&&d.isChunkLoaded(bell)&&['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(bell)?.typeId)&&near()&&world.getDynamicProperty('hakkai:'+key)===raw&&JSON.stringify(townRecord(t))===snapshot;}catch{return false;}};
 return valid()?{data,valid}:undefined;
}
export async function restoreDefenseBatch(p,t,ctx){
 const {war,form,space,notice=()=>{},report=()=>{}}=ctx;let repaired=0,skipped=0,attempted=0,total=0;
 const result=(reason)=>notice(p,`§eまとめ修復：${total}箇所中${attempted}箇所を試行、成功${repaired}、空間・人などで見送り${skipped}。${reason} 持ち物・建材・記録を確認してください。`);
 try{
  let current=capture(p,t,ctx);if(!current)return notice(p,'§e鐘の近くで村の記録を確認してください');if(war.active())return notice(p,'§e戦争中は修復できません');
  const entries=war.damageList(t);if(!Array.isArray(entries)||entries.length>48)throw Error('invalid repair candidates');
  if(!entries.length)return notice(p,'§e修復候補はありません');
  const types=[...new Set(entries.map(x=>x.type))].sort();
  const selected=await form(p,'§6まとめ修復：建材を選ぶ','村戦争の直接破壊候補だけを対象に、同じ種類を最大6箇所まで順番に修復します。1箇所につき本人の同じ建材を1個消費。自動実行や他の人の持ち物の使用はありません。',[...types.map(type=>[`${type.replace('minecraft:','')}：候補 ${entries.filter(e=>e.type===type).length}`]),['戻る']]);
  if(!Number.isInteger(selected)||selected<0||selected>=types.length)return;if(!current.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  const type=types[selected],candidates=entries.filter(e=>e.type===type);
  const count=await form(p,'§6まとめ修復：件数',`候補 ${candidates.length}箇所。村の記録に並んだ順に最大数を選びます。実際に置けない場所は見送り、失敗時は残りを中止。後から登録された別の場所は勝手に追加しません。`,[['最大1箇所'],['最大3箇所'],['最大6箇所'],['戻る']]);
  if(!Number.isInteger(count)||count<0||count>2)return;if(!current.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  const targets=candidates.slice(0,[1,3,6][count]);total=targets.length;
  const coordinates=targets.map(x=>`${x.x}, ${x.y}, ${x.z}`).join('\n');
  const answer=await form(p,'§6この候補を順番に修復？',`${type.replace('minecraft:','')}：最大${total}個消費。対象座標：\n${coordinates}\n\n空気で人・生物が近くにいない読込済み地点だけ、既存の修復処理で1箇所ずつ実施。埋まりや未読込は見送り、材料不足や書込失敗なら途中で停止し、成功分は残ります。元の向き・状態や中身、村人は戻りません。所有地や保護機能は未対応。書込と復旧は非原子的で失敗する場合があります。全員の了承とバックアップが必要です。`,[['了承して修復'],['戻る']]);
  if(answer!==0)return;if(!current.valid()||war.active())return notice(p,'§e村や戦況が変わりました。開き直してください');
  for(const target of targets){
   if(!current.valid()||war.active())return result('村や戦況が変わったため停止。');
   const previous=current.data,prior=previous.warDamage??[],index=Array.isArray(prior)?prior.findIndex(x=>same(x,target)):-1;
   if(index<0)return result('修復候補が変わったため停止。');
   attempted++;const status=war.repair(p,t,space(p),target);
   if(status==='blocked'){skipped++;if(!current.valid()||war.active())return result('村や戦況が変わったため停止。');continue;}
   if(status!=='repaired')return result('材料不足・状態変化・書込失敗などのため停止。');
   repaired++;
   // Accept only the one expected ledger change. If another operation has
   // intervened, keep completed work but never proceed using its new state.
   const expected={...previous,warDamage:prior.filter((_,i)=>i!==index)};
   current=capture(p,t,ctx);
   if(!current||JSON.stringify(current.data)!==JSON.stringify(expected)||war.active())return result('記録や位置が変わったため停止。');
  }
  return notice(p,`§aまとめ修復：成功${repaired}、空間・人などで見送り${skipped}。各成功箇所で建材を1個消費しました。記録・建物を確認してください。`);
 }catch(err){report('村のまとめ修復',err);return result('確認または書込でエラーが発生し停止。');}
}
