// 工房値（workshop value): 平和ルートの工業進行。
// 九世界戦争を一切動かさなくても、機械の加工成功で工房値が積まり、
// 戦争値と合わせて同盟工業段階に届く。戦争派は戦争値の分だけ速いまま:
// 段階の計算は「戦争値 ＋ 工房値÷1.5」で行い、戦争派の速さは変えない。
// 保存は九世界戦争の記録とは別の動的プロパティ（旧セーブに触れない）。
export const WORKSHOP_KEY='hakkai:workshop_v1';
export const WORKSHOP_CAP=5000;
// 工房値が段階に効く割合: 1.5 の重さで数える（tier1=8 には工房値 12 で届く）。
export const WORKSHOP_WEIGHT=1.5;
export function readWorkshop(raw){
 if(raw===undefined)return {v:1,ws:0};
 try{const s=JSON.parse(String(raw));if(s?.v===1&&Number.isSafeInteger(s.ws)&&s.ws>=0&&s.ws<=WORKSHOP_CAP)return {v:1,ws:s.ws};}catch{}
 return {v:1,ws:0};
}
// 段階に効くぶん（切り捨て）: 12 → 8。
export const workshopContribution=ws=>Math.floor(Math.max(0,Math.min(WORKSHOP_CAP,ws|0))/WORKSHOP_WEIGHT);
// 戦争値と工房値を合わせた、段階判定に使う値。合算上限 5000 を維持する。
export function combinedIndustry(war,ws){
 const w=Math.max(0,Math.min(WORKSHOP_CAP,war|0)),c=workshopContribution(ws);
 return Math.min(WORKSHOP_CAP,w+Math.max(0,Math.min(WORKSHOP_CAP-w,c)));
}
export function writeWorkshop(state){return JSON.stringify({v:1,ws:Math.max(0,Math.min(WORKSHOP_CAP,state?.ws|0))});}
// 実行時ヘルパー: 1 回の加工成功で工房値 +1（旧セーブ・戦争未作成でも積める）。
export function addWorkshopPoint(world,report=()=>{}){
 try{
  const state=readWorkshop(world.getDynamicProperty(WORKSHOP_KEY));
  if(state.ws>=WORKSHOP_CAP)return state.ws;
  const next=writeWorkshop({ws:state.ws+1});
  world.setDynamicProperty(WORKSHOP_KEY,next);
  return state.ws+1;
 }catch(err){report('工房値の記録',err);return undefined;}
}
export function workshopOf(world){return readWorkshop(world.getDynamicProperty(WORKSHOP_KEY)).ws;}
