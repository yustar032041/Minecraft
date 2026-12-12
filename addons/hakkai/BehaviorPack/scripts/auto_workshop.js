// 完全自动工房（§11.8): 工房値の最上位解放。機械網を 1 つの「工房の中枢」に
// 統合し、指定レシピを自動連続加工する（戦争連動は従来どおり手動・同盟領内）。
// 純粋モジュール: 中枢の構成検証と自動加工の計画。
export const AUTO_WORKSHOP_NEED=400; // 工房値の解放閾値（工房値のみで判定）
export const AUTO_MAX_MACHINES=12;
// 中枢の構成: 機械の列（西→東）＋動力の合計。RPM/SU の既存規律をそのまま使う。
export function planHub({machines,powerSu}){
 const list=machines??[];
 if(list.length>AUTO_MAX_MACHINES)return {ok:false,why:`機械は ${AUTO_MAX_MACHINES} 台までです`};
 if(!list.every(m=>m&&typeof m.kind==='string'))return {ok:false,why:'機械の設定が不正です'};
 const need=180*(list.length||1);
 if((powerSu|0)<need)return {ok:false,why:`動力が足りません（必要 ${need} SU）`};
 return {ok:true,need,powerSu:powerSu|0};
}
// 自動加工の計画: 指定レシピを素材が続く限り回す回数。
export function autoRuns(recipe,materials){
 const costs=recipe?.costs??[];
 if(!costs.length)return 0;
 let runs=Infinity;
 for(const c of costs){const have=materials?.[c.id]??0;runs=Math.min(runs,Math.floor(have/Math.max(1,c.count)));}
 return Number.isFinite(runs)?Math.max(0,runs):0;
}
// 自動加工の成果（工房値は 1 回の加工ごとに +1・地質ボーナスは呼び出し側で掛ける）。
export function autoHarvest(recipe,runs){
 return {output:recipe.output,amount:(recipe.amount??1)*Math.max(0,runs|0),workshopPoints:Math.max(0,runs|0)};
}
export const autoUnlocked=ws=>(ws|0)>=AUTO_WORKSHOP_NEED;
