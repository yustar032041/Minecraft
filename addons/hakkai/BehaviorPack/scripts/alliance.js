// 八界連合（§11.6): 終幕キャンペーンの進行で村のひとつに設立される拠点。
// 戦功と欠片の納付で発展し、壁・警備・工房値ボーナス・レイドの援軍が得られる。
// 純粋モジュール: 発展段階と効果の計算（寄付の台帳はワールド共有）。
export const ALLIANCE_TIERS=Object.freeze([
 {name:'前哨',donated:0,wall:0,guard:0,workshopBonus:0,raidAid:0},
 {name:'宿営',donated:200,wall:1,guard:2,workshopBonus:.1,raidAid:1},
 {name:'城塞',donated:600,wall:2,guard:4,workshopBonus:.15,raidAid:2},
 {name:'大本営',donated:1200,wall:3,guard:6,workshopBonus:.25,raidAid:3},
]);
export function allianceTier(donated){
 let t=ALLIANCE_TIERS[0];for(const x of ALLIANCE_TIERS)if((donated|0)>=x.donated)t=x;return t;
}
export const nextTierGoal=donated=>ALLIANCE_TIERS.find(x=>x.donated>(donated|0))?.donated;
// 納付: 欠片・戦功（戦功は数値のみ受け取る）。
export function donate(state,{shards=0,merit=0}){
 const add=Math.max(0,shards|0)+Math.max(0,merit|0);
 return {...state,donated:Math.max(0,(state?.donated|0))+add};
}
// 設立条件: 第五章（両系統の合流）を終えている。
export function canFound(chapterDone){return chapterDone>=5;}
// 工房値への還元（§10.3 の地質ボーナスと合算して呼び出す）。
export function workshopMultiplier(tierName){return 1+(allianceTierByName(tierName)?.workshopBonus??0);}
export function allianceTierByName(name){return ALLIANCE_TIERS.find(x=>x.name===name)??ALLIANCE_TIERS[0];}
