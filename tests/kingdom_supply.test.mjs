import {test} from 'node:test';
import assert from 'node:assert/strict';
import {kingdomSupply,KINGDOM_SUPPLIES} from '../addons/hakkai/BehaviorPack/scripts/kingdom_supply.js';
function fixture(){let yes=true,same=true,choice=0,hook=()=>{};const town={data:{goods:50,level:3}},player={},messages=[],trades=[];const deps={eligible:()=>yes,unchanged:()=>same,townRecord:t=>({...t.data}),form:async()=>{hook();return choice},notice:(_,s)=>messages.push(s),trade:(p,t,costs,products,next)=>{trades.push({p,t,costs,products,next});t.data=next;return true}};return{town,player,deps,messages,trades,select:n=>choice=n,near:v=>yes=v,same:v=>same=v,hook:f=>hook=f};}
test('each national contribution consumes specific real materials and adds existing stock',async()=>{
 for(let i=0;i<KINGDOM_SUPPLIES.length;i++){const f=fixture(),item=KINGDOM_SUPPLIES[i];f.select(i);await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.town.data.goods,50+item.goods);assert.equal(f.town.data.level,3);assert.deepEqual(f.trades[0].costs,[[item.item,item.count]]);assert.deepEqual(f.trades[0].products,[]);}
});
test('stock and charter are rechecked after the form; no stale contribution overfills',async()=>{
 for(const change of ['charter','near','stock']){const f=fixture();f.hook(()=>{if(change==='charter')f.same(false);if(change==='near')f.near(false);if(change==='stock')f.town.data.goods=199});await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,0,change);}
});
test('updated stock is preserved; failed transaction or cancel never reports success',async()=>{
 const f=fixture();f.hook(()=>f.town.data={goods:80,level:4});await kingdomSupply(f.player,f.town,f.deps);assert.deepEqual(f.town.data,{goods:88,level:4});
 const g=fixture();g.deps.trade=()=>false;await kingdomSupply(g.player,g.town,g.deps);assert.equal(g.town.data.goods,50);assert.equal(g.messages.length,0);
 const h=fixture();h.select(33);await kingdomSupply(h.player,h.town,h.deps);assert.equal(h.trades.length,0);
});

test('donation uses the village inventory transaction and rolls inventory back when the ledger write fails',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(other){return this.typeId===other.typeId}}
 for(const fail of [false,true]){const f=fixture(),inv={size:1,slot:new Item('minecraft:wheat',8),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};let failed=false;
 f.player=player;f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v;if(fail&&!failed){failed=true;throw Error('write failed')}}})==='ok';
 await kingdomSupply(player,f.town,f.deps);assert.equal(f.town.data.goods,fail?50:58);assert.equal(inv.slot?.amount,fail?8:undefined);assert.equal(f.messages.some(m=>m.includes('寄付しました')),!fail);
 }
});
test('bulk contributions are one transaction, with correct counts and capacity',async()=>{
 for(let i=0;i<3;i++)for(let n=0;n<2;n++){const f=fixture(),mult=n?4:2,item=KINGDOM_SUPPLIES[i];f.select(3+i*2+n);await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,1);assert.deepEqual(f.trades[0].costs,[[item.item,item.count*mult]]);assert.equal(f.town.data.goods,50+item.goods*mult);assert.match(f.messages.at(-1),new RegExp(`\\+${item.goods*mult}`));}
 const f=fixture();f.town.data.goods=159;f.select(8);await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,0);assert.equal(f.town.data.goods,159);assert.match(f.messages.at(-1),/足りない/);
});
test('bulk revalidates charter, range, and ledger once the choice returns',async()=>{
 for(const change of ['charter','near','stock']){const f=fixture();f.select(4);f.hook(()=>{if(change==='charter')f.same(false);if(change==='near')f.near(false);if(change==='stock')f.town.data.goods=199});await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,0,change);}
});
test('bulk contribution consumes no partial inventory when the player lacks materials',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(other){return this.typeId===other.typeId}}
 const f=fixture();f.select(4);const inv={size:1,slot:new Item('minecraft:wheat',31),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};
 f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>t.data=v})==='ok';await kingdomSupply(player,f.town,f.deps);assert.equal(inv.slot.amount,31);assert.equal(f.town.data.goods,50);
});
test('guide explains bulk sizes and capacity without implying partial contributions',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='国の台帳');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/2口・4口/);assert.match(page[1],/一括で中止/);
});
test('bulk ledger failure restores the entire stack and never announces success',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const f=fixture();f.select(4);const inv={size:1,slot:new Item('minecraft:wheat',32),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};let failed=false;
 f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v;if(!failed){failed=true;throw Error('write after apply')}}})==='ok';await kingdomSupply(player,f.town,f.deps);assert.equal(inv.slot.amount,32);assert.equal(f.town.data.goods,50);assert.ok(!f.messages.some(s=>s.includes('寄付しました')));
});

test('farm, copper industry and fuel contributions have independent single and bulk transactions',async()=>{
 const {KINGDOM_EXTRA_SUPPLIES}=await import('../addons/hakkai/BehaviorPack/scripts/kingdom_supply.js');
 assert.deepEqual(KINGDOM_EXTRA_SUPPLIES.map(x=>[x.item,x.count,x.goods]),[['minecraft:carrot',8,8],['minecraft:copper_ingot',8,8],['minecraft:charcoal',8,6]]);
 for(let i=0;i<3;i++)for(let n=0;n<3;n++){
  const f=fixture(),offer=KINGDOM_EXTRA_SUPPLIES[i],mult=[1,2,4][n];f.select(9+i*3+n);await kingdomSupply(f.player,f.town,f.deps);
  assert.equal(f.trades.length,1);assert.deepEqual(f.trades[0].costs,[[offer.item,offer.count*mult]]);assert.deepEqual(f.trades[0].products,[]);assert.equal(f.town.data.goods,50+offer.goods*mult);assert.equal(f.town.data.level,3);
 }
});
test('additional contributions recheck ledger, charter and distance and cannot exceed capacity',async()=>{
 for(const why of ['charter','range','full']){
  const f=fixture();f.select(17);f.hook(()=>{if(why==='charter')f.same(false);else if(why==='range')f.near(false);else f.town.data.goods=177});await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,0,why);
 }
});
test('new copper bulk donation rolls back all materials and stock when the ledger write fails',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 for(const fail of [false,true]){
  const f=fixture();f.select(14);const inv={size:1,slot:new Item('minecraft:copper_ingot',32),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};let once=false;
  f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v;if(fail&&!once){once=true;throw Error('write after apply')}}})==='ok';
  await kingdomSupply(player,f.town,f.deps);assert.equal(f.town.data.goods,fail?50:82);assert.equal(inv.slot?.amount,fail?32:undefined);assert.equal(f.messages.some(s=>s.includes('寄付しました')),!fail);
 }
});
test('seasonal harvest can supply the nation, one atomic batch per selected size',async()=>{
 const {KINGDOM_HARVEST_SUPPLIES}=await import('../addons/hakkai/BehaviorPack/scripts/kingdom_supply.js'),{farmCrop,farmSeed}=await import('../addons/hakkai/BehaviorPack/scripts/factory_farm.js');
 assert.deepEqual(KINGDOM_HARVEST_SUPPLIES.map(x=>x.item),['hakkai:summer_corn_produce','hakkai:autumn_squash_produce','hakkai:spring_tulip_produce','hakkai:ice_blossom_produce','hakkai:summer_sunflower_produce']);
 for(let i=0;i<2;i++)for(let n=0;n<3;n++){
  const f=fixture(),o=KINGDOM_HARVEST_SUPPLIES[i],mult=[1,2,4][n];const seed=['hakkai:summer_corn_seed','hakkai:autumn_squash_seed'][i];assert.equal(farmCrop(farmSeed(seed)).item,o.item);f.select(18+i*3+n);await kingdomSupply(f.player,f.town,f.deps);assert.deepEqual(f.trades[0].costs,[[o.item,8*mult]]);assert.equal(f.town.data.goods,50+8*mult);
 }
});
test('seasonal batch checks distance, country and stock before donating',async()=>{
 for(const why of ['charter','range','full']){const f=fixture();f.select(23);f.hook(()=>{if(why==='charter')f.same(false);if(why==='range')f.near(false);if(why==='full')f.town.data.goods=169});await kingdomSupply(f.player,f.town,f.deps);assert.equal(f.trades.length,0,why);}
});
test('seasonal contribution uses real inventory and restores both inventory and stock on a failed write',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 for(const fail of [false,true]){const f=fixture(),inv={size:1,slot:new Item('hakkai:summer_corn_produce',16),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};let once=false;f.select(19);
  f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v;if(fail&&!once){once=true;throw Error('after write')}}})==='ok';await kingdomSupply(player,f.town,f.deps);assert.equal(f.town.data.goods,fail?50:66);assert.equal(inv.slot?.amount,fail?16:undefined);
 }
});
test('inventory callbacks cannot overwrite another stock update or donate after charter/range changes',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 for(const why of ['stock','charter','range']){const f=fixture();f.select(19);const player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}},inv={size:1,slot:new Item('hakkai:summer_corn_produce',16),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone();if(!this.changed){this.changed=true;if(why==='stock')f.town.data={goods:63,level:4};if(why==='charter')f.same(false);if(why==='range')f.near(false)}}};
  f.deps.trade=(p,t,costs,products,next,playerUpdates,checks)=>villageTransaction({player:p,town:t,next,costs,products,playerUpdates,verify:checks.verify,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v}})==='ok';
  await kingdomSupply(player,f.town,f.deps);assert.equal(inv.slot.amount,16,why);assert.deepEqual(f.town.data,why==='stock'?{goods:63,level:4}:{goods:50,level:3},why);assert.ok(!f.messages.some(m=>m.includes('寄付しました')),why);
 }
});
test('three seasonal flower harvests can be donated as materials in atomic batches',async()=>{
 const {KINGDOM_HARVEST_SUPPLIES}=await import('../addons/hakkai/BehaviorPack/scripts/kingdom_supply.js'),{farmCrop,farmSeed}=await import('../addons/hakkai/BehaviorPack/scripts/factory_farm.js');
 const names=['spring_tulip','ice_blossom','summer_sunflower'];
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){const f=fixture(),n=[1,2,4][j],offer=KINGDOM_HARVEST_SUPPLIES[i+2];assert.equal(farmCrop(farmSeed(`hakkai:${names[i]}_seed`)).item,offer.item);f.select(24+i*3+j);await kingdomSupply(f.player,f.town,f.deps);assert.deepEqual(f.trades[0].costs,[[offer.item,n*8]]);assert.equal(f.town.data.goods,50+n*6);}
});
test('flower batches never partially donate on failed capacity, permission, or stock write',async()=>{
 const {villageTransaction}=await import('../addons/hakkai/BehaviorPack/scripts/village_transaction.js');class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 for(const why of ['full','range','write']){const f=fixture();f.select(26);const initial=why==='full'?180:50;f.town.data.goods=initial;const inv={size:1,slot:new Item('hakkai:spring_tulip_produce',32),getItem(){return this.slot?.clone()},setItem(_i,v){this.slot=v?.clone()}},p={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};f.player=p;if(why==='range')f.hook(()=>f.near(false));let once=false;f.deps.trade=(p,t,costs,products,next)=>villageTransaction({player:p,town:t,next,costs,products,space:()=>inv,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>{t.data=v;if(why==='write'&&!once){once=true;throw Error('write after apply')}}})==='ok';await kingdomSupply(p,f.town,f.deps);assert.equal(inv.slot.amount,32,why);assert.equal(f.town.data.goods,initial,why);assert.ok(!f.messages.some(m=>m.includes('寄付しました')),why);}
});
test('flower donation guide distinguishes symbolic stock from food and promises no recovery of materials',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='季節の花材と国備蓄');assert.ok(page&&page[1].length<500);assert.match(page[1],/食糧ではなく/);assert.match(page[1],/現物に戻せません/);assert.match(page[1],/実機未検証/);
});
