import {test} from 'node:test';import assert from 'node:assert/strict';
import {SUPPLY_STOCK_KEY,SUPPLY_OFFERS,kingdomMerchantSupplies} from '../addons/hakkai/BehaviorPack/scripts/kingdom_merchant_supplies.js';
class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
function fixture(){
 const props=new Map(),notes=[],reports=[],forms=[],slots=[new Item('minecraft:emerald',32),new Item('hakkai:chronicle_fragment',5),undefined,undefined,undefined];let time=50000,progress={discoveries:9,species:2,depths:7,defense:7,dark:8,frontier:3,landmarks:7,gates:8,relics:8},valid=true,answers=[0,0],onForm=()=>{},writeError=false;
 const world={getAbsoluteTime:()=>time,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(writeError){writeError=false;throw Error('failed')}if(v===undefined)props.delete(k);else props.set(k,v)}};
 const inventory={size:slots.length,getItem:i=>slots[i]?.clone(),setItem(i,v){slots[i]=v?.clone()}};
 const p={id:'traveler'},deps={world,charter:'nation',eligible:()=>valid,form:async(_p,title,body,rows)=>{forms.push({title,body,rows});onForm(forms.length);return answers.shift()},space:()=>inventory,ItemStack:Item,getProgress:()=>({...progress}),notice:(_p,s)=>notes.push(s),report:(...a)=>reports.push(a)};
 return {p,world,props,slots,inventory,notes,reports,forms,deps,run:()=>kingdomMerchantSupplies(p,deps),answers:a=>answers=a,progress:p=>progress=p,valid:v=>valid=v,onForm:f=>onForm=f,clock:t=>time=t,fail:()=>writeError=true};
}
const snapshot=f=>f.slots.map(x=>x&&[x.typeId,x.amount]);
test('all offers require real materials and deliver real items with distinct shared stock bits',async()=>{
 for(let i=0;i<SUPPLY_OFFERS.length;i++){const f=fixture(),o=SUPPLY_OFFERS[i];f.answers([i,0]);await f.run();assert.equal(f.slots[0].amount,32-o.emeralds);assert.equal(f.slots[1].amount,5-o.fragments);assert.deepEqual(f.slots.slice(2,2+o.products.length).map(x=>[x.typeId,x.amount]),o.products);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<i);assert.match(f.notes.at(-1),/交換しました/);}
});
test('progress is personal discoveries and registered museum species, not a claim that exhibits are alive',async()=>{
 const f=fixture();f.progress({discoveries:2,species:24});await f.run();assert.equal(f.props.size,0);assert.match(f.notes.at(-1),/足りません/);assert.match(f.forms[0].body,/生存・読込を保証しません/);
 for(const pr of [{discoveries:3,species:1},{discoveries:2,species:2}]){const g=fixture();g.progress(pr);g.answers([1,0]);await g.run();assert.equal(g.props.size,0);assert.equal(g.forms.length,1);}
 const g=fixture();g.progress({discoveries:3,species:2});g.answers([1,0]);await g.run();assert.equal(g.slots[2].typeId,'hakkai:display_lamp');
});
test('rechecks progress, merchant eligibility and stock across both asynchronous forms',async()=>{
 for(const why of ['close','move','progress','race','differentSpecies','cancel']){const f=fixture(),before=snapshot(f);if(why==='differentSpecies')f.answers([1,0]);if(why==='cancel')f.answers([0,1]);f.onForm(n=>{if(n!==2)return;if(why==='close'||why==='move')f.valid(false);if(why==='progress')f.progress({discoveries:2,species:2});if(why==='differentSpecies')f.progress({discoveries:3,species:1});if(why==='race')f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:1}));});await f.run();assert.deepEqual(snapshot(f),before,why);if(why==='race')assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1);else assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,why);}
});
test('full inventory, missing costs, bad progress and invalid stock fail closed',async()=>{
 for(const why of ['full','missing','badprogress','badstock','constructor']){const f=fixture();if(why==='full')for(let i=2;i<f.slots.length;i++)f.slots[i]=new Item('minecraft:stone',64);if(why==='missing')f.slots[1]=new Item('hakkai:chronicle_fragment',1),f.answers([2,0]);if(why==='badprogress')f.progress({discoveries:Infinity,species:2});if(why==='badstock')f.props.set(SUPPLY_STOCK_KEY,'broken');if(why==='constructor')f.deps.ItemStack=class{constructor(){throw Error('no item')}};const before=snapshot(f);await f.run();assert.deepEqual(snapshot(f),before,why);if(why!=='badstock')assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,why);}
});
test('failed stock write restores payment and every delivered stack on a best-effort basis',async()=>{
 const f=fixture(),before=snapshot(f);f.fail();await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);assert.ok(f.reports.length);
});
test('stock cannot be bypassed by repeating the UI; another item remains available; later game day refills',async()=>{
 const f=fixture();await f.run();const after=snapshot(f);f.answers([0,0]);await f.run();assert.deepEqual(snapshot(f),after);assert.match(f.notes.at(-1),/売り切れ/);f.answers([1,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,3);f.clock(3*24000);f.answers([0,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1);
});
test('clock rollback keeps prior stock locked and changing country resets only the new record',async()=>{
 const f=fixture();f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:8,sold:1}));await f.run();assert.equal(f.slots[0].amount,32);f.deps.charter='another nation';f.answers([0,0]);await f.run();assert.equal(f.slots[0].amount,24);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).charter,'another nation');
});
test('ambiguous stock write after applying is rolled back along with all product slots',async()=>{
 const f=fixture(),before=snapshot(f),old=f.world.setDynamicProperty.bind(f.world);let raised=false;f.world.setDynamicProperty=(k,v)=>{old(k,v);if(k===SUPPLY_STOCK_KEY&&!raised){raised=true;throw Error('after commit')}};await f.run();assert.equal(raised,true);assert.deepEqual(snapshot(f),before);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);
});
test('partial container write exception attempts to restore payment and product slots',async()=>{
 const f=fixture(),before=snapshot(f),set=f.inventory.setItem;let writes=0;f.inventory.setItem=(i,item)=>{set(i,item);if(++writes===3)throw Error('partial write')};await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);
});
test('guide describes both record conditions and the limits of the museum metric',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='旅商人の探索取引');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/本人の八界巡礼帳/);assert.match(page[1],/生存や読込の保証ではありません/);assert.match(page[1],/実機未検証/);
});
test('real expedition and museum records drive the museum offer, including live removal while confirming',async()=>{
 const {setupExpeditionRecords}=await import('../addons/hakkai/BehaviorPack/scripts/expedition_records.js');
 const {setupKingdomMuseum,MUSEUM_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/kingdom_museum.js');
 const {KINGDOM_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/kingdom_charter.js');
 for(const remove of [false,true]){
  const f=fixture();f.p.records={discoveries:7,frontier_discoveries:0,deep_discoveries:0};const places=Array.from({length:9},(_,i)=>({name:`界${i}`}));
  const expedition=setupExpeditionRecords({ns:'hakkai:',places,num:(p,k)=>p.records[k]??0,notice:()=>{},paged:()=>{},simple:()=>{}});
  f.props.set(KINGDOM_KEY,'nation');f.props.set(MUSEUM_KEY,JSON.stringify({v:1,charter:'nation',owner:'founder',dimension:'minecraft:overworld',bell:{x:0,y:64,z:0},desk:{x:10,y:64,z:0},min:{x:10,y:64,z:0},max:{x:18,y:68,z:8},exhibits:[{id:'cow1',type:'minecraft:cow'},{id:'cow2',type:'minecraft:cow'},{id:'pig',type:'minecraft:pig'}]}));
  const museum=setupKingdomMuseum({world:f.world,system:{},form:()=>{},menu:()=>{},state:()=>({})});f.deps.getProgress=(p,c)=>({discoveries:expedition.count(p),species:museum.registeredSpecies(c)});assert.equal(expedition.count(f.p),3);assert.equal(museum.registeredSpecies('nation'),2);
  f.answers([1,0]);if(remove)f.onForm(n=>{if(n===2)f.props.delete(MUSEUM_KEY)});await f.run();
  assert.equal(f.slots[2]?.typeId,remove?undefined:'hakkai:display_lamp');assert.equal(f.props.has(SUPPLY_STOCK_KEY),!remove);
 }
});
test('new expedition supplies preserve old stock bits, enforce threshold and replenish separately',async()=>{
 const f=fixture(),o=SUPPLY_OFFERS[3];assert.equal(o.label,'遠征の携行品');f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:7}));f.progress({discoveries:5,species:0});f.answers([3,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,7);assert.match(f.notes.at(-1),/足りません/);
 f.progress({discoveries:6,species:0});f.answers([3,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,15);assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),[['minecraft:bread',8],['minecraft:torch',16]]);const before=snapshot(f);f.answers([3,0]);await f.run();assert.deepEqual(snapshot(f),before);f.clock(3*24000);f.answers([3,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,8);
});
test('new offer rechecks the traveler and progress, and rolls back on write failure',async()=>{
 for(const why of ['progress','absent','write']){const f=fixture(),before=snapshot(f);f.answers([3,0]);if(why==='write')f.fail();else f.onForm(n=>{if(n===2){if(why==='progress')f.progress({discoveries:5,species:0});else f.valid(false)}});await f.run();assert.deepEqual(snapshot(f),before,why);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,why);}
});
test('seasonal farm seeds connect exploration to planting, with separate daily stock',async()=>{
 const f=fixture(),o=SUPPLY_OFFERS[4],before=snapshot(f);assert.equal(o.label,'季節農園の種');f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:15}));f.progress({discoveries:2,species:0});f.answers([4,0]);await f.run();assert.deepEqual(snapshot(f),before);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,15);
 f.progress({discoveries:3,species:0});f.answers([4,0]);await f.run();assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),[['hakkai:summer_corn_seed',4],['hakkai:autumn_squash_seed',4]]);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,31);
 const {farmSeed,farmCrop}=await import('../addons/hakkai/BehaviorPack/scripts/factory_farm.js');for(const [id] of o.products){const crop=farmSeed(id);assert.ok(crop);assert.ok(farmCrop(crop));}
 const after=snapshot(f);f.answers([4,0]);await f.run();assert.deepEqual(snapshot(f),after);f.clock(3*24000);f.answers([4,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,16);
});
test('seasonal seeds recheck eligibility and roll back on stock write failure',async()=>{
 for(const why of ['progress','absent','write']){const f=fixture(),before=snapshot(f);f.answers([4,0]);if(why==='write')f.fail();else f.onForm(n=>{if(n===2){if(why==='progress')f.progress({discoveries:2,species:0});else f.valid(false)}});await f.run();assert.deepEqual(snapshot(f),before,why);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,why);}
});
test('inventory callbacks cannot overwrite another sale or commit after eligibility changes',async()=>{
 for(const why of ['stock','progress','absent','day']){
  const f=fixture(),before=snapshot(f),set=f.inventory.setItem.bind(f.inventory);let changed=false;
  f.inventory.setItem=(i,v)=>{set(i,v);if(changed)return;changed=true;if(why==='stock')f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:1}));if(why==='progress')f.progress({discoveries:2,species:0});if(why==='absent')f.valid(false);if(why==='day')f.clock(3*24000);};
  f.answers([4,0]);await f.run();assert.deepEqual(snapshot(f),before,why);if(why==='stock')assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1);else assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,why);
 }
});
test('museum building and factory transfer offers require their own progress and distinct daily stock bits',async()=>{
 for(const [index,products,progress] of [[5,[['hakkai:display_column',2],['hakkai:display_frame',2]],{discoveries:6,species:2}],[6,[['hakkai:item_duct',4],['minecraft:hopper',1]],{discoveries:6,species:0}]]){
  const f=fixture();f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:31}));f.progress(progress);f.answers([index,0]);await f.run();assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),products);assert.equal(f.slots[0].amount,26);assert.equal(f.slots[1].amount,4);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,31|(1<<index));
  const snapshotAfter=snapshot(f);f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),snapshotAfter);f.clock(3*24000);f.answers([index,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<index);
 }
 for(const [index,progress] of [[5,{discoveries:5,species:2}],[5,{discoveries:6,species:1}],[6,{discoveries:5,species:24}]]){const f=fixture(),before=snapshot(f);f.progress(progress);f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);}
});
test('new trade offers recheck progress and roll back a failed stock write',async()=>{
 for(const index of [5,6])for(const why of ['progress','absent','write']){const f=fixture(),before=snapshot(f);f.answers([index,0]);if(why==='write')f.fail();else f.onForm(n=>{if(n===2){if(why==='progress')f.progress({discoveries:5,species:0});else f.valid(false)}});await f.run();assert.deepEqual(snapshot(f),before,`${index}:${why}`);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);}
});
test('new supplies correspond to actual museum and duct block IDs',async()=>{
 const fs=await import('node:fs');for(const id of ['display_column','display_frame','item_duct']){const b=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/blocks/${id}.json`,'utf8'))['minecraft:block'];assert.equal(b.description.identifier,`hakkai:${id}`);}const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js'),page=VILLAGE_GUIDE_CHAPTERS.find(([n])=>n==='展示と搬送の交換');assert.ok(page&&page[1].length<500);assert.match(page[1],/生存は保証しません/);assert.match(page[1],/実機未検証/);
});
test('stock rollback never overwrites a concurrent stock update during a failed write',async()=>{
 for(const throws of [false,true]){const f=fixture(),before=snapshot(f),set=f.world.setDynamicProperty.bind(f.world),other=JSON.stringify({v:1,charter:'nation',day:2,sold:2});let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(k===SUPPLY_STOCK_KEY&&!once){once=true;f.props.set(k,other);if(throws)throw Error('after another stock write')}};await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.get(SUPPLY_STOCK_KEY),other);assert.ok(!f.notes.some(n=>n.includes('交換しました')));}
});
test('eligibility or progress changes during stock write restore the record and payment',async()=>{
 for(const why of ['eligible','progress']){const f=fixture(),before=snapshot(f),set=f.world.setDynamicProperty.bind(f.world);let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(k===SUPPLY_STOCK_KEY&&!once){once=true;if(why==='eligible')f.valid(false);else f.progress({discoveries:2,species:0})}};await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);assert.ok(!f.notes.some(n=>n.includes('交換しました')));}
});

test('three depth research trades require the specific buyer record and preserve old stock bits',async()=>{
 for(const [index,mask] of [[7,1],[8,2],[9,4]]){
  const f=fixture(),o=SUPPLY_OFFERS[index],before=snapshot(f);f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:127}));f.progress({discoveries:0,species:0,depths:7^mask});f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),before);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,127);assert.match(f.notes.at(-1),/地下遠征/);
  f.progress({discoveries:0,species:0,depths:mask});f.answers([index,0]);await f.run();assert.equal(f.slots[0].amount,32-o.emeralds);assert.equal(f.slots[1].amount,5-o.fragments);assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),o.products);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,127|(1<<index));
  const after=snapshot(f);f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),after);f.clock(3*24000);f.answers([index,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<index);
 }
});
test('real personal depths property controls offers and invalid data never gives a trade',async()=>{
 const {readDepthsPersonal,DEPTHS_PERSONAL_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/depths_discoveries.js');const f=fixture(),personal=new Map();f.p.getDynamicProperty=k=>personal.get(k);f.deps.getProgress=p=>({discoveries:0,species:0,depths:readDepthsPersonal(p)});f.answers([7,0]);await f.run();assert.equal(f.props.has(SUPPLY_STOCK_KEY),false);personal.set(DEPTHS_PERSONAL_KEY,1);f.answers([7,0]);await f.run();assert.equal(f.slots[2].typeId,'minecraft:stone_bricks');
 for(const value of ['1',null,8,-1,NaN]){const g=fixture(),before=snapshot(g);g.progress({discoveries:0,species:0,depths:value});g.answers([7,0]);await g.run();assert.deepEqual(snapshot(g),before);assert.equal(g.props.size,0);}
});
test('depth progress and visitor eligibility are rechecked through forms and inventory writes',async()=>{
 for(const stage of ['form','inventory','stock','visitor']){
  const f=fixture(),before=snapshot(f);let progress={discoveries:0,species:0,depths:1};f.deps.getProgress=()=>({...progress});f.answers([7,0]);
  if(stage==='form')f.onForm(n=>{if(n===2)progress.depths=0});
  if(stage==='visitor')f.onForm(n=>{if(n===2)f.valid(false)});
  if(stage==='inventory'){const set=f.inventory.setItem.bind(f.inventory);let once=false;f.inventory.setItem=(i,v)=>{set(i,v);if(!once){once=true;progress.depths=0}};}
  if(stage==='stock'){const set=f.world.setDynamicProperty.bind(f.world);let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(!once){once=true;progress.depths=0}};}
  await f.run();assert.deepEqual(snapshot(f),before,stage);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,stage);assert.ok(!f.notes.some(n=>n.includes('交換しました')),stage);
 }
});
test('main wires the actual personal property into merchant progress',async()=>{
 const fs=await import('node:fs');const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(main,/depths=depthsForTrading\(p,report\)/);assert.match(main,/getProgress:travelRecords/);assert.match(main,/from '\.\/depths_discoveries\.js'/);
});
test('corrupt personal depths data blocks only depth-specific offers, not existing trades',async()=>{
 const {depthsForTrading}=await import('../addons/hakkai/BehaviorPack/scripts/depths_discoveries.js');const f=fixture();f.p.getDynamicProperty=()=>{throw Error('unavailable')};f.deps.getProgress=p=>({discoveries:9,species:2,depths:depthsForTrading(p,(...a)=>f.reports.push(a))});f.answers([7,0]);await f.run();assert.equal(f.props.size,0);assert.ok(f.reports.length);f.answers([0,0]);await f.run();assert.equal(f.slots[2].typeId,'minecraft:iron_ingot');
});

test('three defense offers use the buyer\u0027s corresponding history and preserve old stock bits',async()=>{
 for(const [index,mask] of [[10,1],[11,2],[12,4]]){const f=fixture(),o=SUPPLY_OFFERS[index],before=snapshot(f);f.props.set(SUPPLY_STOCK_KEY,JSON.stringify({v:1,charter:'nation',day:2,sold:1023}));f.progress({discoveries:0,species:0,depths:0,defense:7^mask});f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),before);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1023);assert.match(f.notes.at(-1),/防衛記録/);
 f.progress({discoveries:0,species:0,depths:0,defense:mask});f.answers([index,0]);await f.run();assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),o.products);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1023|(1<<index));}
});
test('defense trades fail closed if history, eligibility, day or stock changes during payment',async()=>{
 for(const index of [10,11,12])for(const stage of ['form','inventory','stock','write']){const f=fixture(),before=snapshot(f);let progress={discoveries:0,species:0,depths:0,defense:7};f.deps.getProgress=()=>({...progress});f.answers([index,0]);if(stage==='form')f.onForm(n=>{if(n===2)progress.defense=0});if(stage==='write')f.fail();if(stage==='inventory'){const set=f.inventory.setItem.bind(f.inventory);let once=false;f.inventory.setItem=(i,v)=>{set(i,v);if(!once){once=true;progress.defense=0}};}if(stage==='stock'){const set=f.world.setDynamicProperty.bind(f.world);let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(!once){once=true;progress.defense=0}};}await f.run();assert.deepEqual(snapshot(f),before,`${index}:${stage}`);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,`${index}:${stage}`);}
});
test('real defense record and corruption fallback do not disable existing unrelated offers',async()=>{
 const {DEFENSE_PERSONAL_KEY,defenseForTrading}=await import('../addons/hakkai/BehaviorPack/scripts/village_defense_records.js');const f=fixture(),personal=new Map();f.p.getDynamicProperty=k=>personal.get(k);f.deps.getProgress=p=>({discoveries:9,species:2,depths:0,defense:defenseForTrading(p,(...args)=>f.reports.push(args))});f.answers([10,0]);await f.run();assert.equal(f.props.size,0);personal.set(DEFENSE_PERSONAL_KEY,1);f.answers([10,0]);await f.run();assert.equal(f.slots[2].typeId,'minecraft:oak_planks');personal.set(DEFENSE_PERSONAL_KEY,'broken');f.slots.push(undefined);f.inventory.size=6;f.answers([0,0]);await f.run();assert.ok(f.reports.length);assert.ok(f.slots.some(x=>x?.typeId==='minecraft:iron_ingot'));
});
test('dark dungeon offers use their own personal reward depth and preserve earlier stock bits',async()=>{
 for(const [index,depth] of [[13,3],[14,8]]){
  const f=fixture(),offer=SUPPLY_OFFERS[index],before=snapshot(f);f.progress({discoveries:0,species:0,dark:depth-1});f.answers([index,0]);await f.run();assert.deepEqual(snapshot(f),before);assert.equal(f.props.size,0);
  f.progress({discoveries:0,species:0,dark:depth});f.answers([index,0]);await f.run();assert.deepEqual(f.slots.slice(2,4).map(x=>[x.typeId,x.amount]),offer.products);assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<index);
 }
});
test('dark dungeon trade rechecks reward depth on confirmation and during payment',async()=>{
 for(const stage of ['form','inventory','stock']){
  const f=fixture(),before=snapshot(f);let depth=8;f.deps.getProgress=()=>({discoveries:0,species:0,dark:depth});f.answers([14,0]);
  if(stage==='form')f.onForm(n=>{if(n===2)depth=0});
  if(stage==='inventory'){const set=f.inventory.setItem.bind(f.inventory);let once=false;f.inventory.setItem=(i,v)=>{set(i,v);if(!once){once=true;depth=0}};}
  if(stage==='stock'){const set=f.world.setDynamicProperty.bind(f.world);let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(!once){once=true;depth=0}};}
  await f.run();assert.deepEqual(snapshot(f),before,stage);assert.equal(f.props.has(SUPPLY_STOCK_KEY),false,stage);
 }
});
test('world exploration unlocks: overworld three-layer kinds and realm landmarks',async()=>{
 const i=SUPPLY_OFFERS.findIndex(o=>o.label==='三層踏破の工業資材');assert.ok(i>=15);
 let f=fixture();f.progress({discoveries:72,species:24,frontier:2,landmarks:9});f.answers([i,0]);await f.run();assert.equal(f.props.size,0);assert.match(f.notes.at(-1),/足りません/);
 f=fixture();f.progress({discoveries:0,species:0,frontier:3,landmarks:5});f.answers([i,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<i);
 assert.match(f.forms[0].body,/三層探検 3\/3種｜八界の名所 5件/);
 f=fixture();f.progress({discoveries:0,species:0,frontier:4});await f.run();assert.equal(f.reports.length,1);
 assert.ok(SUPPLY_OFFERS.length<31,'stock bits fit');
});
test('great gate and relic unlocks: appended offers, passages and cleared realms',async()=>{
 const labels=SUPPLY_OFFERS.map(o=>o.label);
 const prior=labels.indexOf('三層踏破の工業資材');
 const gate=labels.indexOf('大門越えの旅支度'),relic=labels.indexOf('大遺構攻略の備え'),both=labels.indexOf('遺構覇者の工業資材');
 assert.deepEqual([gate,relic,both],[prior+1,prior+2,prior+3],'append-only stock bits');
 let f=fixture();f.progress({discoveries:72,species:24,gates:1,relics:0});f.answers([gate,0]);await f.run();assert.equal(f.props.size,0);assert.match(f.notes.at(-1),/足りません/);
 f=fixture();f.progress({discoveries:0,species:0,gates:2,relics:0});f.answers([gate,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<gate);
 assert.match(f.forms[0].body,/大門の通過 2\/8｜大遺構を踏破した界 0\/8/);assert.match(f.forms[0].rows[gate][0],/大門越えの旅支度｜大門 2か所通過/);assert.match(f.forms[0].rows[both][0],/大門 7か所通過・大遺構 4界踏破/);
 f=fixture();f.progress({discoveries:0,species:0,gates:0,relics:1});f.answers([relic,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<relic);
 f=fixture();f.progress({discoveries:0,species:0,gates:7,relics:3});f.answers([both,0]);await f.run();assert.equal(f.props.size,0,'needs four realms cleared');
 f=fixture();f.progress({discoveries:0,species:0,gates:7,relics:4});f.answers([both,0]);await f.run();assert.equal(JSON.parse(f.props.get(SUPPLY_STOCK_KEY)).sold,1<<both);
 f=fixture();f.progress({discoveries:0,species:0,gates:9});await f.run();assert.equal(f.reports.length,1,'invalid gate count rejected');
 assert.ok(SUPPLY_OFFERS.length<31,'stock bits fit');
});
