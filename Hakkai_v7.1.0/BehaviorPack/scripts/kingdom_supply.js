// Contributions feed the existing village stock, not a second national wallet.
// The caller supplies a synchronous inventory + village transaction; both the
// charter and nearby bell are rechecked after the asynchronous form closes.
export const KINGDOM_SUPPLIES=Object.freeze([
 Object.freeze({name:'食糧',item:'minecraft:wheat',count:8,goods:8}),
 Object.freeze({name:'建材',item:'minecraft:oak_planks',count:16,goods:6}),
 Object.freeze({name:'工業資材',item:'minecraft:iron_ingot',count:4,goods:12})
]
);
// Additional resources give farms and copper industry an alternative to iron.
// No choice index is persisted; a single back button follows all offers.
export const KINGDOM_EXTRA_SUPPLIES=Object.freeze([
 Object.freeze({name:'畑の食糧',item:'minecraft:carrot',count:8,goods:8}),
 Object.freeze({name:'銅の工業資材',item:'minecraft:copper_ingot',count:8,goods:8}),
 Object.freeze({name:'工房の燃料',item:'minecraft:charcoal',count:8,goods:6})
]);
// Seasonal produce has a concrete link to the same national stock. These
// are food crops, not seeds or a separate wallet, and use the same cap.
export const KINGDOM_HARVEST_SUPPLIES=Object.freeze([
 Object.freeze({name:'夏陽の収穫',item:'hakkai:summer_corn_produce',display:'夏陽トウモロコシの穂',count:8,goods:8}),
 Object.freeze({name:'紅葉の収穫',item:'hakkai:autumn_squash_produce',display:'紅葉カボチャの実',count:8,goods:8}),
 Object.freeze({name:'春色の花材',item:'hakkai:spring_tulip_produce',display:'春色の花びら',count:8,goods:6}),
 Object.freeze({name:'氷花の花材',item:'hakkai:ice_blossom_produce',display:'氷花の結晶花',count:8,goods:6}),
 Object.freeze({name:'黄金の花材',item:'hakkai:summer_sunflower_produce',display:'黄金の花びら',count:8,goods:6})
]);
export async function kingdomSupply(p,t,{form,eligible,unchanged,townRecord,trade,notice=()=>{}}){
 if(!eligible()||!unchanged())return;
 const initial=townRecord(t);
 // Bulk donations are a single all-or-nothing inventory/ledger transaction,
 // not repeated calls. The back button comes after all material choices.
 const offers=[...KINGDOM_SUPPLIES.map(item=>({item,multiplier:1})),...KINGDOM_SUPPLIES.flatMap(item=>[2,4].map(multiplier=>({item,multiplier}))),...KINGDOM_EXTRA_SUPPLIES.flatMap(item=>[1,2,4].map(multiplier=>({item,multiplier}))),...KINGDOM_HARVEST_SUPPLIES.flatMap(item=>[1,2,4].map(multiplier=>({item,multiplier}))),null];
 const rows=offers.map(offer=>{if(!offer)return ['戻る'];const {item,multiplier:n}=offer;return [`${item.name}${n===1?'':` ${n}口`}：${item.display??item.item.replace('minecraft:','').replaceAll('_',' ')} ×${item.count*n} → 備蓄 +${item.goods*n}`];});
 const choice=await form(p,'§6国への物資寄付',`物資を消費し、本拠の村の備蓄を増やします。備蓄は現物ではなく村の共有値で、生活・防衛・自動再建などに使われます。対価はありません。現在 ${initial.goods}/200。200を超える寄付は受け付けません。複数口はまとめて決済し、一部だけの寄付はしません。`,rows);
 if(!Number.isInteger(choice)||choice<0||choice>=offers.length||!offers[choice]||!eligible())return;
 if(!unchanged())return notice(p,'§e国の登録が変わりました。開き直してください');
 const {item,multiplier}=offers[choice],data=townRecord(t);
 const goods=item.goods*multiplier,cost=item.count*multiplier;
 if(!Number.isSafeInteger(data.goods)||data.goods<0||data.goods+goods>200)return notice(p,'§e備蓄の空きが足りないか、村の記録を確認できません');
 if(typeof trade!=='function')return notice(p,'§e寄付を受け付けられません');
 // Recheck after inventory writes too; their native callbacks can change the
 // charter, player position, or the shared village ledger synchronously.
 const snapshot=JSON.stringify(data),verify=()=>eligible()&&unchanged()&&JSON.stringify(townRecord(t))===snapshot;
 if(trade(p,t,[[item.item,cost]],[],{...data,goods:data.goods+goods},{},{verify}))notice(p,`§a${item.name}を寄付しました。村の備蓄 +${goods}`);
}
