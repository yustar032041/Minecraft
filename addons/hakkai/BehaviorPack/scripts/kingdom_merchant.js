import {inventoryTransaction} from './inventory_exchange.js';
import {MERCHANT_HOWTO,countItem,walletLine,readBag} from './merchant_help.js';

// A shared per-day stock prevents players racing each other through forms.
// The saved day never moves backwards. The visitor controller supplies eligibility.
export const MERCHANT_KEY='hakkai:kingdom_merchant_v1';
export const MERCHANT_OFFERS=Object.freeze([
 Object.freeze({id:'swift_sneak',label:'スニーク速度上昇 III',level:3,emeralds:40}),
 Object.freeze({id:'soul_speed',label:'ソウルスピード III',level:3,emeralds:36}),
 Object.freeze({id:'wind_burst',label:'ウィンドバースト I',level:1,emeralds:48}),
 // Appended: earlier daily stock bits stay assigned to the first three books.
 Object.freeze({id:'mending',label:'修繕',level:1,emeralds:44}),
 Object.freeze({id:'breach',label:'防具貫通 IV',level:4,emeralds:52}),
 Object.freeze({id:'density',label:'高密度 V',level:5,emeralds:52})
]);
function stock(world,charter){
 const raw=world.getDynamicProperty(MERCHANT_KEY),time=world.getAbsoluteTime();
 if(!Number.isSafeInteger(time)||time<0)throw Error('invalid world time');
 let value;
 if(raw!==undefined){
  if(typeof raw!=='string')throw Error('invalid merchant record');value=JSON.parse(raw);
  if(!value||value.v!==1||typeof value.charter!=='string'||!Number.isSafeInteger(value.day)||value.day<0||!Number.isInteger(value.sold)||value.sold<0||value.sold>=2**MERCHANT_OFFERS.length)throw Error('invalid merchant stock');
 }
 const day=Math.floor(time/24000);
 if(!value||value.charter!==charter)return {raw,day,sold:0};
 return {raw,day:Math.max(day,value.day),sold:day>value.day?0:value.sold};
}
function bookFromLoot(world,offer){
 // The same vanilla loot function used by ancient-city books. Never deliver
 // a plain or wrongly enchanted book if the runtime/table is unsupported.
 const manager=world.getLootTableManager(),table=manager.getLootTable(`hakkai/merchant/${offer.id}`);
 if(!table)throw Error('merchant loot table unavailable');
 const drops=manager.generateLootFromTable(table);
 if(!Array.isArray(drops)||drops.length!==1)throw Error('unexpected merchant loot');
 const item=drops[0];if(item?.typeId!=='minecraft:enchanted_book'||item.amount!==1)throw Error('not an enchanted book');
 const enchantable=item.getComponent('minecraft:enchantable'),enchants=enchantable?.getEnchantments();
 if(!Array.isArray(enchants)||enchants.length!==1||enchants[0]?.type?.id?.replace(/^minecraft:/,'')!==offer.id||enchants[0].level!==offer.level)throw Error('unexpected book enchantment');
 return item;
}
export async function kingdomMerchant(p,{world,charter,eligible,form,space,notice=()=>{},report=()=>{},visitor=false,openSupplies,openLuxury}){
 try{
  if(!eligible())return;
  const first=stock(world,charter);
  const bag=readBag(p);
  const emeralds=countItem(bag,'minecraft:emerald'),books=countItem(bag,'minecraft:book');
  const helpIndex=MERCHANT_OFFERS.length+(typeof openSupplies==='function'?1:0)+(typeof openLuxury==='function'?1:0);
  const choice=await form(p,visitor?'§6旅商人の珍本':'§6珍本の仮取引窓口',`${visitor?'旅商人との取引です。':'国台帳から利用する仮窓口です。'}各品はワールド共有でゲーム日ごとに1冊。エメラルドと通常の本を支払います。対応しない環境では交換しません。\n${walletLine(bag,[['minecraft:emerald','エメラルド'],['minecraft:book','本']])}\n◆は今すぐ交換できる品です。`,[
   ...MERCHANT_OFFERS.map((x,i)=>[`${first.sold&(1<<i)?'':emeralds>=x.emeralds&&books>=1?'§2◆ ':''}${x.label}｜エメラルド ${x.emeralds} + 本 1${first.sold&(1<<i)?'｜本日売切れ':''}`]),...(typeof openSupplies==='function'?[['探索と展示の取引']]:[]),...(typeof openLuxury==='function'?[['§5豪華な品（希少品）']]:[]),['取引のしかた'],['戻る']]);
  if(!Number.isInteger(choice)||choice<0||!eligible())return;
  if(choice===helpIndex)return form(p,'旅商人との取引のしかた',MERCHANT_HOWTO,[['戻る']]);
  if(choice===MERCHANT_OFFERS.length&&typeof openSupplies==='function')return openSupplies(p);
  if(typeof openLuxury==='function'&&choice===MERCHANT_OFFERS.length+(typeof openSupplies==='function'?1:0))return openLuxury(p);
  if(choice>=MERCHANT_OFFERS.length)return;
  const current=stock(world,charter);if(current.sold&(1<<choice))return notice(p,'§e本日は売り切れです');
  const offer=MERCHANT_OFFERS[choice];
  const yes=await form(p,'§6交換の確認',`${offer.label}を1冊。エメラルド ${offer.emeralds}個と通常の本1冊を消費します。共有在庫はゲーム日ごとに補充されます。`,[['交換する'],['戻る']]);
  if(yes!==0||!eligible())return;
  const latest=stock(world,charter);if(latest.sold&(1<<choice))return notice(p,'§e先に交換されました');
  const item=bookFromLoot(world,offer);
  // No asynchronous work between the final condition checks and writes.
  if(!eligible())return;
  let attempted=false;const ours=JSON.stringify({v:1,charter,day:latest.day,sold:latest.sold|(1<<choice)});
  const result=inventoryTransaction({container:space(p),costs:[{id:'minecraft:emerald',count:offer.emeralds},{id:'minecraft:book',count:1}],products:[item],report,
   commitExternal:()=>{
    // Native inventory writes can run callbacks that change permissions,
    // stock, or the game day. Preserve another player's completed trade.
    const live=stock(world,charter);
    if(!eligible()||live.raw!==latest.raw||live.day!==latest.day||live.sold!==latest.sold)throw Error('merchant trade changed');
    attempted=true;world.setDynamicProperty(MERCHANT_KEY,ours);
    if(world.getDynamicProperty(MERCHANT_KEY)!==ours||!eligible())throw Error('merchant trade changed during stock write');
   },
   rollbackExternal:()=>{if(attempted&&world.getDynamicProperty(MERCHANT_KEY)===ours)world.setDynamicProperty(MERCHANT_KEY,latest.raw);}});
  if(result==='ok')notice(p,`§a${offer.label}を交換しました`);
  else if(result==='missing')notice(p,'§e材料が足りません');
  else if(result==='full')notice(p,'§e持ち物に空きがありません');
  else notice(p,'§e交換できませんでした。持ち物と在庫を確認してください');
 }catch(err){report('珍本の交換',err);notice(p,'§e交換を確認できません。持ち物と在庫を確認してください');}
}
