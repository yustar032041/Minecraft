// 村・生活の深化（§10.9): 探索者の宿・新取引・工業の旗。
// 取引の内容（欠片 ↔ 弾薬・建材キット・地質の情報)の台帳。
export const EXPLORER_TRADES=Object.freeze([
 {give:{shards:10},get:{item:'hakkai:war_ammo',count:16},note:'弾薬との両替'},
 {give:{shards:15},get:{item:'hakkai:build_kit',count:1},note:'建材キット（既存の建築係の材料一式）'},
 {give:{shards:8},get:{info:true},note:'地質の情報（どこに水晶地帯・峡谷があるか）'},
 {give:{item:'hakkai:star_fruit',count:2},get:{shards:30},note:'星の果実を欠片に'},
]);
// 宿の設置: 地質の近くの村に立つ（村の選択はランタイム）。宿で休むと小バフ。
export const INN_BUFF=Object.freeze({regen:60,seconds:90,note:'休憩で再生 90 秒'});
// 工業の旗: 村の看板に同盟工業段階を示す旗（表示のみ）。
export function flagLines(tier){return `§b工業段階 ${tier} の旗`;}
// 取引の実行（検証してから払う・足りなければ false）。
export function executeTrade(trade,wallet,inventory){
 const g=trade?.give??{};
 if(g.shards&&(wallet?.shards??0)<g.shards)return false;
 if(g.item&&(inventory?.[g.item]??0)<g.count)return false;
 return trade.get;
}
