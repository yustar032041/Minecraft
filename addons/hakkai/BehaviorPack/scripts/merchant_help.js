// 旅商人の取引を分かりやすくするための共通部品（持ち物の数と説明文）。
export const MERCHANT_HOWTO='§e(1) 旅商人を呼ぶ：§r国の本拠の鐘→国の台帳→珍本の旅商人→「旅商人を招く」（国を登録した人）。鐘から4ブロックほどの床を空けておくと、そこに現れます。5分たつと帰ります。「自動訪問を許可」にすると、登録した人が鐘の近くにいる日に1回、自動で来ます。\n§e(2) 取引する：§r旅商人に話しかける（タップ・右クリック）だけで取引の画面が開きます。誰でも取引できます。\n§e(3) 3つの売り場：§r\n・珍本：エメラルドと通常の本1冊でエンチャントの本。各1冊、毎日入荷。\n・探索と展示の取引：エメラルドと旅路の風記の断片で資材。八界巡礼帳の地点・博物館の展示などの記録が条件。毎日入荷。\n・豪華な品：希少品。到達した界・大遺構・名所・博物館・加盟村の記録が条件。3日ごとに入荷。\n§e(4) 旅路の風記の断片の集め方：§r八界の宝物庫の封印、遺跡の記憶、八界の余韻、隠し道、八界の闘技場などの報酬でもらえます。\n画面の「◆交換できます」は、条件と持ち物がそろっている品です。在庫はワールドで共有です。';
// 表示用に持ち物を読むだけ（取引の空き確認 space() は呼ばない）。
export function readBag(p){try{return p?.getComponent?.('minecraft:inventory')?.container;}catch{return undefined;}}
export function countItem(container,id){
 let n=0;try{if(!container)return 0;for(let i=0;i<container.size;i++){const it=container.getItem(i);if(it?.typeId===id)n+=it.amount;}}catch{}
 return n;
}
// 持ち物の数を1行で。例：「持ち物：エメラルド 12・本 1」
export function walletLine(container,items){
 return `持ち物：${items.map(([id,name])=>`${name} ${countItem(container,id)}`).join('・')}`;
}
