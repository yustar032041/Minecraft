import {inventoryTransaction} from './inventory_exchange.js';
import {countItem,walletLine,readBag} from './merchant_help.js';

// Separate property preserves the three-book v1 stock bit assignments. These
// are actual existing items, not a new wallet or bypass of weapon tier checks.
export const SUPPLY_STOCK_KEY='hakkai:merchant_supplies_v1';
export const SUPPLY_OFFERS=Object.freeze([
 Object.freeze({label:'工業資材',discoveries:3,species:0,emeralds:8,fragments:1,products:Object.freeze([['minecraft:iron_ingot',8],['minecraft:copper_ingot',8]])}),
 Object.freeze({label:'博物館の照明',discoveries:3,species:2,emeralds:4,fragments:1,products:Object.freeze([['hakkai:display_lamp',2]])}),
 Object.freeze({label:'動力資材',discoveries:9,species:0,emeralds:8,fragments:2,products:Object.freeze([['minecraft:redstone',16],['minecraft:copper_ingot',4]])}),
 Object.freeze({label:'遠征の携行品',discoveries:6,species:0,emeralds:3,fragments:1,products:Object.freeze([['minecraft:bread',8],['minecraft:torch',16]])}),
 Object.freeze({label:'季節農園の種',discoveries:3,species:0,emeralds:4,fragments:1,products:Object.freeze([['hakkai:summer_corn_seed',4],['hakkai:autumn_squash_seed',4]])}),
 Object.freeze({label:'博物館の展示建材',discoveries:6,species:2,emeralds:6,fragments:1,products:Object.freeze([['hakkai:display_column',2],['hakkai:display_frame',2]])}),
 Object.freeze({label:'工業搬送の部品',discoveries:6,species:0,emeralds:6,fragments:1,products:Object.freeze([['hakkai:item_duct',4],['minecraft:hopper',1]])}),
 // The masks are the buyer's personal floor history, not physical relics.
 // Appended to preserve all earlier daily stock bit assignments.
 Object.freeze({label:'入口の建築資材',discoveries:0,species:0,depthMask:1,emeralds:4,fragments:1,products:Object.freeze([['minecraft:stone_bricks',16],['minecraft:lantern',4]])}),
 Object.freeze({label:'回廊の調査資材',discoveries:0,species:0,depthMask:2,emeralds:6,fragments:1,products:Object.freeze([['minecraft:amethyst_shard',4],['minecraft:glass',8]])}),
 Object.freeze({label:'深淵の工業資材',discoveries:0,species:0,depthMask:4,emeralds:8,fragments:2,products:Object.freeze([['hakkai:item_duct',4],['minecraft:redstone',12]])}),
 // Appended bits preserve all earlier sales; individual history unlocks only.
 Object.freeze({label:'村の再建資材',discoveries:0,species:0,defenseMask:1,emeralds:4,fragments:1,products:Object.freeze([['minecraft:oak_planks',16],['minecraft:cobblestone',16]])}),
 Object.freeze({label:'亡者対策の物資',discoveries:0,species:0,defenseMask:2,emeralds:5,fragments:1,products:Object.freeze([['minecraft:iron_ingot',4],['minecraft:torch',16]])}),
 Object.freeze({label:'疫禍後の携行品',discoveries:0,species:0,defenseMask:4,emeralds:5,fragments:1,products:Object.freeze([['hakkai:bandage',2],['minecraft:bread',8]])}),
 // Append-only stock bits: the new automatically generated dark dungeon has
 // its own personal record, independent from the old three-room expedition.
 Object.freeze({label:'闇迷宮の調査用品',discoveries:0,species:0,darkDepth:3,emeralds:5,fragments:1,products:Object.freeze([['minecraft:torch',24],['minecraft:bread',8]])}),
 Object.freeze({label:'闇迷宮の工業資材',discoveries:0,species:0,darkDepth:8,emeralds:8,fragments:2,products:Object.freeze([['minecraft:iron_ingot',12],['minecraft:redstone',16]])}),
 // Append-only: exploration of the world itself. frontier = kinds of the
 // overworld three-layer sites (sky/sea/deep) the buyer has cleared;
 // landmarks = large realm landmarks the buyer has found.
 Object.freeze({label:'上空探査の足場資材',discoveries:0,species:0,frontier:1,emeralds:4,fragments:1,products:Object.freeze([['minecraft:scaffolding',16],['minecraft:ladder',16]])}),
 Object.freeze({label:'名所巡りの携行品',discoveries:0,species:0,landmarks:3,emeralds:4,fragments:1,products:Object.freeze([['minecraft:cooked_beef',8],['minecraft:lantern',4]])}),
 Object.freeze({label:'三層踏破の工業資材',discoveries:0,species:0,frontier:3,landmarks:5,emeralds:8,fragments:2,products:Object.freeze([['minecraft:gold_ingot',8],['minecraft:copper_ingot',16]])}),
 // Append-only: gates = realms the buyer has reached (v7.2.12; it counted
 // the great gates passed before they were removed); relics = realms in
 // which the buyer has cleared a relic site (main.js, realm_relics.js).
 Object.freeze({label:'界渡りの旅支度',discoveries:0,species:0,gates:2,emeralds:4,fragments:1,products:Object.freeze([['minecraft:golden_carrot',8],['minecraft:torch',24]])}),
 Object.freeze({label:'大遺構攻略の備え',discoveries:0,species:0,relics:1,emeralds:8,fragments:2,products:Object.freeze([['minecraft:golden_apple',2],['minecraft:arrow',32]])}),
 Object.freeze({label:'遺構覇者の工業資材',discoveries:0,species:0,gates:7,relics:4,emeralds:12,fragments:3,products:Object.freeze([['minecraft:diamond',2],['minecraft:redstone',32]])})
]);
function readStock(world,charter){
 const raw=world.getDynamicProperty(SUPPLY_STOCK_KEY),time=world.getAbsoluteTime();
 if(!Number.isSafeInteger(time)||time<0)throw Error('invalid time');const day=Math.floor(time/24000);let value;
 if(raw!==undefined){if(typeof raw!=='string')throw Error('invalid supply stock');value=JSON.parse(raw);
  if(!value||value.v!==1||typeof value.charter!=='string'||!Number.isSafeInteger(value.day)||value.day<0||!Number.isInteger(value.sold)||value.sold<0||value.sold>=2**SUPPLY_OFFERS.length)throw Error('invalid supply stock');}
 if(!value||value.charter!==charter)return {raw,day,sold:0};
 return {raw,day:Math.max(day,value.day),sold:day>value.day?0:value.sold};
}
function readProgress(getProgress,p,charter){
 const r=getProgress(p,charter);if(!r||!Number.isInteger(r.discoveries)||r.discoveries<0||r.discoveries>72||!Number.isInteger(r.species)||r.species<0||r.species>24)throw Error('invalid expedition or museum record');
 const depths=r.depths===undefined?0:r.depths;if(!Number.isInteger(depths)||depths<0||depths>7)throw Error('invalid depths record');
 const defense=r.defense===undefined?0:r.defense;if(!Number.isInteger(defense)||defense<0||defense>7)throw Error('invalid defense record');
 const dark=r.dark===undefined?0:r.dark;if(!Number.isSafeInteger(dark)||dark<0)throw Error('invalid dark dungeon record');
 const frontier=r.frontier===undefined?0:r.frontier;if(!Number.isInteger(frontier)||frontier<0||frontier>3)throw Error('invalid frontier record');
 const landmarks=r.landmarks===undefined?0:r.landmarks;if(!Number.isSafeInteger(landmarks)||landmarks<0)throw Error('invalid landmark record');
 const gates=r.gates===undefined?0:r.gates;if(!Number.isInteger(gates)||gates<0||gates>8)throw Error('invalid gate record');
 const relics=r.relics===undefined?0:r.relics;if(!Number.isInteger(relics)||relics<0||relics>8)throw Error('invalid relic record');
 return {...r,depths,defense,dark,frontier,landmarks,gates,relics};
}
const unlocked=(o,p)=>p.discoveries>=o.discoveries&&p.species>=o.species&&(!o.depthMask||(p.depths&o.depthMask)===o.depthMask)&&(!o.defenseMask||(p.defense&o.defenseMask)===o.defenseMask)&&(!o.darkDepth||p.dark>=o.darkDepth)&&(!o.frontier||p.frontier>=o.frontier)&&(!o.landmarks||p.landmarks>=o.landmarks)&&(!o.gates||p.gates>=o.gates)&&(!o.relics||p.relics>=o.relics);
const NAMES={'minecraft:scaffolding':'足場','minecraft:ladder':'はしご','minecraft:cooked_beef':'ステーキ','minecraft:gold_ingot':'金インゴット','minecraft:oak_planks':'オークの板材','minecraft:cobblestone':'丸石','hakkai:bandage':'包帯','minecraft:stone_bricks':'石レンガ','minecraft:lantern':'ランタン','minecraft:amethyst_shard':'アメジストの欠片','minecraft:glass':'ガラス','minecraft:iron_ingot':'鉄インゴット','minecraft:copper_ingot':'銅インゴット','minecraft:redstone':'レッドストーン','hakkai:display_lamp':'八界の光彩ランプ','minecraft:bread':'パン','minecraft:torch':'たいまつ','hakkai:summer_corn_seed':'夏陽トウモロコシの種','hakkai:autumn_squash_seed':'紅葉カボチャの種','hakkai:display_column':'八界の展示柱','hakkai:display_frame':'八界の展示フレーム','hakkai:item_duct':'アイテム搬送ダクト','minecraft:hopper':'ホッパー','minecraft:golden_carrot':'金のニンジン','minecraft:golden_apple':'金のリンゴ','minecraft:arrow':'矢','minecraft:diamond':'ダイヤモンド'};
const items=o=>o.products.map(([id,n])=>`${NAMES[id]??id} ×${n}`).join(' + ');
export async function kingdomMerchantSupplies(p,{world,charter,eligible,form,space,ItemStack,getProgress,notice=()=>{},report=()=>{}}){
 try{
  if(!eligible())return;const progress=readProgress(getProgress,p,charter),initial=readStock(world,charter);
  const bag=readBag(p);const haveE=countItem(bag,'minecraft:emerald'),haveF=countItem(bag,'hakkai:chronicle_fragment');
  const choice=await form(p,'§6探索と展示の取引',`本人の八界巡礼帳 ${progress.discoveries}/72地点｜国の博物館 ${progress.species}登録種｜本人の地下遠征 ${[0,1,2].filter(i=>progress.depths&(1<<i)).length}/3階｜本人の村防衛 ${[0,1,2].filter(i=>progress.defense&(1<<i)).length}/3種｜闇の地下の報酬 最高危険度${progress.dark}｜本人の三層探検 ${progress.frontier}/3種｜八界の名所 ${progress.landmarks}件｜到達した界 ${progress.gates}/8｜大遺構を踏破した界 ${progress.relics}/8。展示は記録の種数で、現在の生存・読込を保証しません。商品ごとにワールド共有で1ゲーム日1回。\n${walletLine(bag,[['minecraft:emerald','エメラルド'],['hakkai:chronicle_fragment','旅路の風記の断片']])}　◆は今すぐ交換できる品。`,[
   ...SUPPLY_OFFERS.map((o,i)=>[`${o.label}｜${o.gates||o.relics?[o.gates?`八界 ${o.gates}界に到達`:'',o.relics?`大遺構 ${o.relics}界踏破`:''].filter(Boolean).join('・'):o.frontier||o.landmarks?[o.frontier?`三層探検 ${o.frontier}種踏破`:'',o.landmarks?`八界の名所 ${o.landmarks}件`:''].filter(Boolean).join('・'):o.darkDepth?`闇の地下の報酬 危険度${o.darkDepth}`:o.depthMask?`地下遠征 第${Math.log2(o.depthMask)+1}層の個人記録`:o.defenseMask?`本人の${({1:'村防衛',2:'亡者軍防衛',4:'疫禍防衛'})[o.defenseMask]}記録`:`探索 ${o.discoveries}地点${o.species?`・展示 ${o.species}種`:''}`}${initial.sold&(1<<i)?'｜売切れ':unlocked(o,progress)?(haveE>=o.emeralds&&haveF>=o.fragments?'｜取引可能 ◆交換できます':'｜取引可能（エメラルドか断片が不足）'):'｜未達成'}`]),['戻る']]);
  if(!Number.isInteger(choice)||choice<0||choice>=SUPPLY_OFFERS.length||!eligible())return;
  const offer=SUPPLY_OFFERS[choice],current=readProgress(getProgress,p,charter),state=readStock(world,charter);
  if(!unlocked(offer,current))return notice(p,'§e本人の探索・地下遠征・防衛記録・闇迷宮記録または国の展示登録が足りません');
  if(state.sold&(1<<choice))return notice(p,'§e本日は売り切れです');
  const yes=await form(p,'§6素材の交換',`${offer.label}：${items(offer)}。エメラルド ${offer.emeralds}個と旅路の風記の断片 ${offer.fragments}個を支払います。共有在庫は1ゲーム日ごとに補充されます。`,[['交換する'],['戻る']]);
  if(yes!==0||!eligible())return;
  const fresh=readProgress(getProgress,p,charter),latest=readStock(world,charter);
  if(!unlocked(offer,fresh))return notice(p,'§e探索・展示・地下遠征・防衛・闇迷宮の記録が変わりました');
  if(latest.sold&(1<<choice))return notice(p,'§e先に交換されました');
  const products=offer.products.map(([id,count])=>{const item=new ItemStack(id,count);if(item.typeId!==id||item.amount!==count)throw Error('unexpected product');return item;});
  if(!eligible()||!unlocked(offer,readProgress(getProgress,p,charter)))return;
  let stockWriteAttempted=false;const ourStock=JSON.stringify({v:1,charter,day:latest.day,sold:latest.sold|(1<<choice)});
  const result=inventoryTransaction({container:space(p),costs:[{id:'minecraft:emerald',count:offer.emeralds},{id:'hakkai:chronicle_fragment',count:offer.fragments}],products,report,
   commitExternal:()=>{
    // Inventory writes can trigger world updates. Do not overwrite another
    // buyer's stock or honor conditions that changed during those writes.
    const live=readStock(world,charter);
    if(!eligible()||!unlocked(offer,readProgress(getProgress,p,charter))||live.raw!==latest.raw||live.day!==latest.day||live.sold!==latest.sold)throw Error('merchant transaction changed');
    stockWriteAttempted=true;world.setDynamicProperty(SUPPLY_STOCK_KEY,ourStock);
    if(world.getDynamicProperty(SUPPLY_STOCK_KEY)!==ourStock||!eligible()||!unlocked(offer,readProgress(getProgress,p,charter)))throw Error('merchant stock or eligibility changed during write');
   },
   // Another synchronous callback may have made its own stock update before
   // a native write throws. Only restore the exact record we attempted to set.
   rollbackExternal:()=>{if(stockWriteAttempted&&world.getDynamicProperty(SUPPLY_STOCK_KEY)===ourStock)world.setDynamicProperty(SUPPLY_STOCK_KEY,latest.raw);}});
  if(result==='ok')notice(p,`§a${offer.label}を交換しました`);
  else if(result==='missing')notice(p,'§eエメラルドか旅路の風記の断片が足りません');
  else if(result==='full')notice(p,'§e持ち物に空きがありません');
  else notice(p,'§e交換できませんでした。持ち物と在庫を確認してください');
 }catch(err){report('探索と展示の取引',err);notice(p,'§e記録または交換を確認できません。持ち物と在庫を確認してください');}
}
