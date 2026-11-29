import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {kingdomMerchant,MERCHANT_KEY,MERCHANT_OFFERS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_merchant.js';
class Item{
 constructor(typeId,amount=1,enchant){Object.assign(this,{typeId,amount,maxAmount:typeId==='minecraft:enchanted_book'?1:64,enchant})}
 clone(){return new Item(this.typeId,this.amount,this.enchant)}
 isStackableWith(other){return this.typeId===other.typeId&&this.enchant===other.enchant}
 getComponent(){return this.enchant&&{getEnchantments:()=>[{type:{id:'minecraft:'+this.enchant.id},level:this.enchant.level}]}}
}
function fixture(){
 const props=new Map(),messages=[],reports=[],slots=[new Item('minecraft:emerald',64),new Item('minecraft:book',2),undefined],offer=MERCHANT_OFFERS[0];
 let t=50000,answers=[0,0],valid=true,hook=()=>{},loot=()=>[new Item('minecraft:enchanted_book',1,{id:offer.id,level:offer.level})],fail=false;
 const world={getAbsoluteTime:()=>t,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(fail){fail=false;throw Error('failure')}if(v===undefined)props.delete(k);else props.set(k,v)},getLootTableManager:()=>({getLootTable:id=>id,generateLootFromTable:id=>loot(id)})};
 const container={size:3,getItem:i=>slots[i]?.clone(),setItem(i,item){slots[i]=item?.clone()}};
 const deps={world,charter:'charter A',eligible:()=>valid,space:()=>container,form:async()=>{hook();return answers.shift()},notice:(_p,msg)=>messages.push(msg),report:(...a)=>reports.push(a)};
 return {world,props,messages,reports,slots,container,deps,run:()=>kingdomMerchant({},deps),answers:a=>answers=a,hook:f=>hook=f,valid:v=>valid=v,loot:f=>loot=f,clock:v=>t=v,fail:()=>fail=true};
}
test('loot tables encode vanilla book loot with exactly the requested enchantment',()=>{
 for(const x of MERCHANT_OFFERS){const path=`Hakkai_v7.1.0/BehaviorPack/loot_tables/hakkai/merchant/${x.id}.json`,entry=JSON.parse(fs.readFileSync(path)).pools[0].entries[0];assert.equal(entry.name,'minecraft:book');assert.deepEqual(entry.functions,[{function:'specific_enchants',enchants:[{id:x.id,level:x.level}]}]);}
});
test('actual verified loot output is exchanged and stock shared for the day',async()=>{
 const f=fixture();await f.run();assert.equal(f.slots[0].amount,24);assert.equal(f.slots[1].amount,1);assert.equal(f.slots[2].typeId,'minecraft:enchanted_book');assert.equal(JSON.parse(f.props.get(MERCHANT_KEY)).sold,1);assert.match(f.messages.at(-1),/交換しました/);
 f.answers([0,0]);await f.run();assert.equal(f.slots[0].amount,24);assert.match(f.messages.at(-1),/売り切れ/);
});
test('missing or malformed loot fails closed before any inventory or stock changes',async()=>{
 for(const loot of [()=>[],()=>[new Item('minecraft:book')],()=>[new Item('minecraft:enchanted_book',1,{id:'swift_sneak',level:1})],()=>{throw Error('unsupported')}]){const f=fixture();f.loot(loot);await f.run();assert.equal(f.slots[0].amount,64);assert.equal(f.slots[1].amount,2);assert.equal(f.props.size,0);assert.equal(f.reports.length,1);}
});
test('moving, cancellation, another purchase or changing charter while a form is open never trades',async()=>{
 for(const change of ['move','cancel','race','charter']){const f=fixture();let n=0;f.hook(()=>{if(++n===2){if(change==='move'||change==='charter')f.valid(false);if(change==='race')f.props.set(MERCHANT_KEY,JSON.stringify({v:1,charter:'charter A',day:2,sold:1}));}});if(change==='cancel')f.answers([0,1]);await f.run();assert.equal(f.slots[0].amount,64,change);assert.equal(f.slots[1].amount,2,change);}
});
test('stock refreshes on next game day and clock rollback does not reset it',async()=>{
 const f=fixture();f.props.set(MERCHANT_KEY,JSON.stringify({v:1,charter:'charter A',day:3,sold:1}));f.clock(24000);await f.run();assert.equal(f.slots[0].amount,64);f.clock(4*24000);f.answers([0,0]);await f.run();assert.equal(f.slots[0].amount,24);assert.equal(JSON.parse(f.props.get(MERCHANT_KEY)).day,4);
});
test('full inventory, missing payment, corrupt stock and failed stock write do not deliver or spend',async()=>{
 for(const mode of ['full','missing','bad','write']){const f=fixture();if(mode==='full')f.slots[2]=new Item('minecraft:stone',64);if(mode==='missing')f.slots[0]=new Item('minecraft:emerald',1);if(mode==='bad')f.props.set(MERCHANT_KEY,'broken');if(mode==='write')f.fail();const before=f.slots.map(x=>x&&[x.typeId,x.amount]);await f.run();assert.deepEqual(f.slots.map(x=>x&&[x.typeId,x.amount]),before,mode);if(mode!=='bad')assert.equal(f.props.has(MERCHANT_KEY),false,mode);}
});
test('each offer generates the matching enchanted book and uses its own shared stock bit',async()=>{
 for(let i=0;i<MERCHANT_OFFERS.length;i++){const f=fixture(),o=MERCHANT_OFFERS[i];f.answers([i,0]);f.loot(path=>{assert.equal(path,`hakkai/merchant/${o.id}`);return [new Item('minecraft:enchanted_book',1,{id:o.id,level:o.level})]});await f.run();assert.equal(f.slots[0].amount,64-o.emeralds);assert.equal(f.slots[2].enchant.id,o.id);assert.equal(JSON.parse(f.props.get(MERCHANT_KEY)).sold,1<<i);}
});
test('different purchaser can still acquire an unsold item without erasing existing stock',async()=>{
 const f=fixture();f.props.set(MERCHANT_KEY,JSON.stringify({v:1,charter:'charter A',day:2,sold:1}));f.answers([1,0]);f.loot(()=>[new Item('minecraft:enchanted_book',1,{id:'soul_speed',level:3})]);await f.run();assert.equal(JSON.parse(f.props.get(MERCHANT_KEY)).sold,3);
});
test('a transient inventory write error rolls payment and stock back',async()=>{
 const f=fixture();const original=f.container.setItem;let count=0;f.container.setItem=(i,x)=>{original(i,x);if(++count===2)throw Error('write');};await f.run();assert.equal(f.slots[0].amount,64);assert.equal(f.slots[1].amount,2);assert.equal(f.slots[2],undefined);assert.equal(f.props.size,0);
});
const snap=f=>f.slots.map(x=>x&&[x.typeId,x.amount,x.enchant]);
test('book payment callbacks revalidate permissions, game day, and shared stock',async()=>{
 for(const why of ['distance','stock','day']){const f=fixture(),before=snap(f),set=f.container.setItem;let fired=false;f.container.setItem=(i,x)=>{set(i,x);if(!fired){fired=true;if(why==='distance')f.valid(false);if(why==='stock')f.props.set(MERCHANT_KEY,JSON.stringify({v:1,charter:'charter A',day:2,sold:2}));if(why==='day')f.clock(3*24000)}};await f.run();assert.deepEqual(snap(f),before,why);if(why==='stock')assert.equal(JSON.parse(f.props.get(MERCHANT_KEY)).sold,2);else assert.equal(f.props.has(MERCHANT_KEY),false,why);assert.ok(!f.messages.some(x=>x.includes('交換しました')),why);}
});
test('book stock rollback preserves competing records and restores our own ambiguous writes',async()=>{
 for(const why of ['competing','competing-throw','own-throw','permission']){const f=fixture(),before=snap(f),set=f.world.setDynamicProperty.bind(f.world),other=JSON.stringify({v:1,charter:'charter A',day:2,sold:2});let once=false;f.world.setDynamicProperty=(k,v)=>{set(k,v);if(k===MERCHANT_KEY&&!once){once=true;if(why.startsWith('competing'))f.props.set(k,other);if(why==='permission')f.valid(false);if(why.endsWith('throw'))throw Error('after write')}};await f.run();assert.deepEqual(snap(f),before,why);assert.equal(f.props.get(MERCHANT_KEY),why.startsWith('competing')?other:undefined,why);assert.ok(!f.messages.some(x=>x.includes('交換しました')),why);}
});
