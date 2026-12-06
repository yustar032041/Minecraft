import {inventoryTransaction} from './inventory_exchange.js';
import {countItem,walletLine,readBag} from './merchant_help.js';

// Rare goods of the travelling merchant. Each one is gated by the buyer's own
// exploration (realms reached (v7.2.12: was gates passed), relic realms cleared, landmarks, three-layer
// sites) and by the country (registered museum species, member villages).
// Stock is world-shared and restocks every LUXURY_PERIOD game days. The bit
// order is append-only so older stock records remain meaningful.
export const LUXURY_STOCK_KEY='hakkai:merchant_luxury_v1';
export const LUXURY_PERIOD=3;
export const LUXURY_OFFERS=Object.freeze([
 Object.freeze({label:'エンチャントされた金のリンゴ',need:Object.freeze({relics:2,members:2}),emeralds:48,fragments:3,extra:Object.freeze([['minecraft:gold_block',2]]),products:Object.freeze([['minecraft:enchanted_golden_apple',1]])}),
 Object.freeze({label:'ネザライト強化テンプレート',need:Object.freeze({gates:4}),emeralds:32,fragments:2,extra:Object.freeze([['minecraft:diamond',2]]),products:Object.freeze([['minecraft:netherite_upgrade_smithing_template',1]])}),
 Object.freeze({label:'重い核',need:Object.freeze({relics:4}),emeralds:64,fragments:4,extra:Object.freeze([]),products:Object.freeze([['minecraft:heavy_core',1]])}),
 Object.freeze({label:'スニッファーの卵',need:Object.freeze({species:4}),emeralds:24,fragments:1,extra:Object.freeze([]),products:Object.freeze([['minecraft:sniffer_egg',1]])}),
 Object.freeze({label:'海洋の心',need:Object.freeze({landmarks:5}),emeralds:40,fragments:2,extra:Object.freeze([]),products:Object.freeze([['minecraft:heart_of_the_sea',1]])}),
 Object.freeze({label:'トライデント',need:Object.freeze({gates:6,relics:3}),emeralds:56,fragments:3,extra:Object.freeze([]),products:Object.freeze([['minecraft:trident',1]])}),
 Object.freeze({label:'残響の欠片',need:Object.freeze({frontier:2}),emeralds:32,fragments:2,extra:Object.freeze([]),products:Object.freeze([['minecraft:echo_shard',4]])}),
 Object.freeze({label:'静寂の装飾テンプレート',need:Object.freeze({relics:6,members:3,species:6}),emeralds:64,fragments:4,extra:Object.freeze([['minecraft:diamond',4]]),products:Object.freeze([['minecraft:silence_armor_trim_smithing_template',1]])})
]);
const NEED_TEXT=Object.freeze({gates:n=>`八界 ${n}界に到達`,relics:n=>`大遺構 ${n}界踏破`,landmarks:n=>`八界の名所 ${n}件`,frontier:n=>`三層探検 ${n}種`,species:n=>`博物館 ${n}種登録`,members:n=>`加盟村 ${n}`});
const LIMITS=Object.freeze({gates:8,relics:8,frontier:3,species:24,members:12});
const NAMES=Object.freeze({'minecraft:gold_block':'金ブロック','minecraft:diamond':'ダイヤモンド'});
export const needText=o=>Object.entries(o.need).map(([k,n])=>NEED_TEXT[k](n)).join('・');
export function readLuxuryProgress(r){
 if(!r||typeof r!=='object')throw Error('invalid luxury progress');const out={};
 for(const k of Object.keys(NEED_TEXT)){const v=r[k]===undefined?0:r[k];if(!Number.isSafeInteger(v)||v<0||(LIMITS[k]!==undefined&&v>LIMITS[k]))throw Error(`invalid luxury progress ${k}`);out[k]=v;}
 return out;
}
export const luxuryUnlocked=(o,p)=>Object.entries(o.need).every(([k,n])=>p[k]>=n);
function readStock(world,charter){
 const raw=world.getDynamicProperty(LUXURY_STOCK_KEY),time=world.getAbsoluteTime();
 if(!Number.isSafeInteger(time)||time<0)throw Error('invalid time');const period=Math.floor(time/(24000*LUXURY_PERIOD));let value;
 if(raw!==undefined){if(typeof raw!=='string')throw Error('invalid luxury stock');value=JSON.parse(raw);
  if(!value||value.v!==1||typeof value.charter!=='string'||!Number.isSafeInteger(value.period)||value.period<0||!Number.isInteger(value.sold)||value.sold<0||value.sold>=2**LUXURY_OFFERS.length)throw Error('invalid luxury stock');}
 if(!value||value.charter!==charter)return {raw,period,sold:0,time};
 return {raw,period:Math.max(period,value.period),sold:period>value.period?0:value.sold,time};
}
const restockIn=s=>Math.max(1,Math.ceil(((s.period+1)*24000*LUXURY_PERIOD-s.time)/24000));
export function luxuryAvailable(world,charter,progress){
 try{const p=readLuxuryProgress(progress),s=readStock(world,charter);return LUXURY_OFFERS.filter((o,i)=>!(s.sold&(1<<i))&&luxuryUnlocked(o,p)).length;}catch{return 0;}
}
export async function kingdomMerchantLuxury(p,{world,charter,eligible,form,space,ItemStack,getProgress,notice=()=>{},report=()=>{}}){
 try{
  if(!eligible())return;const progress=readLuxuryProgress(getProgress(p,charter)),initial=readStock(world,charter);
  const bag=readBag(p);const afford=o=>countItem(bag,'minecraft:emerald')>=o.emeralds&&countItem(bag,'hakkai:chronicle_fragment')>=o.fragments&&o.extra.every(([id,n])=>countItem(bag,id)>=n);
  const head=`本人：到達 ${progress.gates}/8界｜大遺構 ${progress.relics}/8界｜名所 ${progress.landmarks}件｜三層 ${progress.frontier}/3種\n国：博物館 ${progress.species}種｜加盟村 ${progress.members}\n希少品は各1点、ワールド共有で${LUXURY_PERIOD}ゲーム日ごとに入荷します（次の入荷まで約${restockIn(initial)}日）。\n${walletLine(bag,[['minecraft:emerald','エメラルド'],['hakkai:chronicle_fragment','旅路の風記の断片'],['minecraft:diamond','ダイヤモンド'],['minecraft:gold_block','金ブロック']])}`;
  const choice=await form(p,'§5豪華な品',head,[...LUXURY_OFFERS.map((o,i)=>[`${o.label}｜${needText(o)}${initial.sold&(1<<i)?'｜売切れ':luxuryUnlocked(o,progress)?(afford(o)?'｜取引可能 ◆交換できます':'｜取引可能（支払いが不足）'):'｜未達成'}`]),['戻る']]);
  if(!Number.isInteger(choice)||choice<0||choice>=LUXURY_OFFERS.length||!eligible())return;
  const offer=LUXURY_OFFERS[choice];
  if(!luxuryUnlocked(offer,readLuxuryProgress(getProgress(p,charter))))return notice(p,`§e条件：${needText(offer)}`);
  if(readStock(world,charter).sold&(1<<choice))return notice(p,'§e売り切れです。次の入荷を待ってください');
  const cost=[`エメラルド ${offer.emeralds}`,`旅路の風記の断片 ${offer.fragments}`,...offer.extra.map(([id,n])=>`${NAMES[id]??id} ${n}`)].join('・');
  const yes=await form(p,'§5希少品の交換',`${offer.label} ×${offer.products[0][1]}\n支払い：${cost}`,[['交換する'],['戻る']]);
  if(yes!==0||!eligible())return;
  const latest=readStock(world,charter);
  if(!luxuryUnlocked(offer,readLuxuryProgress(getProgress(p,charter))))return notice(p,'§e記録が変わりました');
  if(latest.sold&(1<<choice))return notice(p,'§e先に交換されました');
  const products=offer.products.map(([id,count])=>{const item=new ItemStack(id,count);if(item.typeId!==id||item.amount!==count)throw Error('unexpected luxury product');return item;});
  if(!eligible())return;
  let attempted=false;const ours=JSON.stringify({v:1,charter,period:latest.period,sold:latest.sold|(1<<choice)});
  const result=inventoryTransaction({container:space(p),costs:[{id:'minecraft:emerald',count:offer.emeralds},{id:'hakkai:chronicle_fragment',count:offer.fragments},...offer.extra.map(([id,count])=>({id,count}))],products,report,
   commitExternal:()=>{
    const live=readStock(world,charter);
    if(!eligible()||!luxuryUnlocked(offer,readLuxuryProgress(getProgress(p,charter)))||live.raw!==latest.raw||live.period!==latest.period||live.sold!==latest.sold)throw Error('luxury trade changed');
    attempted=true;world.setDynamicProperty(LUXURY_STOCK_KEY,ours);
    if(world.getDynamicProperty(LUXURY_STOCK_KEY)!==ours||!eligible())throw Error('luxury stock changed during write');
   },
   rollbackExternal:()=>{if(attempted&&world.getDynamicProperty(LUXURY_STOCK_KEY)===ours)world.setDynamicProperty(LUXURY_STOCK_KEY,latest.raw);}});
  if(result==='ok')notice(p,`§a${offer.label}を交換しました`);
  else if(result==='missing')notice(p,`§e支払いが足りません（${cost}）`);
  else if(result==='full')notice(p,'§e持ち物に空きがありません');
  else notice(p,'§e交換できませんでした。持ち物と在庫を確認してください');
 }catch(err){report('豪華な品の交換',err);notice(p,'§e記録または交換を確認できません。持ち物と在庫を確認してください');}
}
