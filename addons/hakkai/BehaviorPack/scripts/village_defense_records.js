// Personal, world-wide history bits: no items, actual casualties, kill counts,
// ownership or retroactive claims. A shared village victory is authoritative.
export const DEFENSE_PERSONAL_KEY='hakkai:village_defense_personal_v1';
export const DEFENSE_PARTY_MAX=8;
export const DEFENSE_RECORDS=Object.freeze([
 Object.freeze({name:'村を守る灯',icon:'textures/ui/hakkai_defense_village',description:'混成軍・略奪軍・八界の軍勢から村を守った際の記念図。実際の建物や個人の討伐数ではありません。'}),
 Object.freeze({name:'亡者を退けた門',icon:'textures/ui/hakkai_defense_undead',description:'亡者軍から村を守った際の記念図。犠牲者や建物の無事を証明するものではありません。'}),
 Object.freeze({name:'疫禍明けの灯',icon:'textures/ui/hakkai_defense_outbreak',description:'疫禍の襲撃を退けた際の記念図。毒の治療や周辺の安全を保証するものではありません。'})
]);
export function defenseBit(faction){return faction==='undead'?2:faction==='pandemic'?4:1;}
export function readDefensePersonal(p){
 const raw=p.getDynamicProperty(DEFENSE_PERSONAL_KEY),n=raw===undefined?0:raw;
 if(!Number.isInteger(n)||n<0||n>7)throw Error('invalid personal village defense record');return n;
}
export function defenseForTrading(p,report=()=>{}){
 try{return readDefensePersonal(p);}catch(err){try{report('村の防衛取引条件',err);}catch{}return 0;}
}
// Presentation is a snapshot. Recheck context and the selected bit after the
// asynchronous form; it never records progress or gives a reward.
export async function showDefenseGallery(p,{form,eligible,notice=()=>{},report=()=>{}}){
 try{if(!eligible())return;const bits=readDefensePersonal(p);
 const selected=await form(p,'§b自分の村防衛記録','本人が任意参加し、勝利時に近くにいた場合の3種類の記念図です。村の勝利保存後に個別記録を試みます。図は想像上の記念で、物品・討伐数・安全の保証ではありません。',[
  ...DEFENSE_RECORDS.map((r,i)=>bits&(1<<i)?[`§a${r.name}`,r.icon]:[`§7未記録｜${r.name}`]),['戻る']]);
 if(!Number.isInteger(selected)||selected<0||selected>=DEFENSE_RECORDS.length||!eligible())return;
 if(!(readDefensePersonal(p)&(1<<selected)))return notice(p,'§e本人の対応する防衛記録が必要です');
 if(!eligible())return;const entry=DEFENSE_RECORDS[selected];
 return await form(p,entry.name,`${entry.description}\n\nこれは記念図で、現物や報酬ではありません。`,[['戻る']]);
 }catch(err){report('村の個人防衛記録の閲覧',err);notice(p,'§e個人の防衛記録を確認できません');}
}
// Caller supplies the controller. No form response is trusted as authority.
export async function manageDefenseParty(p,t,{war,form,notice=()=>{},report=()=>{}}){
 try{const view=war.partyView(t,p);if(!view)return notice(p,'§e戦闘中の村の鐘の近くで操作してください');
 const answer=await form(p,'§b村の防衛に参加',`現在 ${view.count}/${DEFENSE_PARTY_MAX}人が任意参加。${view.joined?'あなたは参加中です。':'あなたは参加していません。'}\n勝利時に鐘から48ブロック以内の参加者には、村の勝利を保存した後で個人の記念記録を試みます。死亡・退出・再起動で参加解除。登録は討伐数の証明でも敵からの保護でもなく、参加しない人にも被害があります。`,[[view.joined?'辞退する':'参加する'],['戻る']]);
 if(answer!==0)return;const result=war.changeParty(t,p,!view.joined,view.id,view.revision);
 notice(p,({joined:'§a村の防衛に参加しました',left:'§e村の防衛を辞退しました',already:'§eすでに参加中です',not_joined:'§e参加していません',full:'§e参加枠が満員です'})[result]??'§e戦況や位置が変わったため操作できません');
 }catch(err){report('村の防衛参加',err);notice(p,'§e防衛への参加を確認できません');}
}
// Snapshot only; no chunk loading, spawning, effects or entity changes.
export async function showDefenseBrief(p,t,{war,form,notice=()=>{},report=()=>{}}){
 try{const view=war.partyView(t,p);if(!view)return notice(p,'§e戦闘中の村の鐘の近くで確認してください');
  const body=war.battleBrief(t,p,view.id);if(!body)return notice(p,'§e戦況が変わりました');
  return await form(p,'§c村の戦況と編成',body,[['戻る']]);
 }catch(err){report('村の戦況の確認',err);notice(p,'§e戦況を確認できません');}
}
