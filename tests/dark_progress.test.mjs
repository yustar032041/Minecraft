import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DARK_BEST_KEY,readDarkBest,darkBestForTrading,claimDarkReward} from '../addons/hakkai/BehaviorPack/scripts/dark_progress.js';
class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
function fixture(){
 const props=new Map(),slots=[undefined,undefined,undefined],reports=[];let fail;
 const p={getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(v===undefined)props.delete(k);else props.set(k,v);if(fail===k){fail=undefined;throw Error('ambiguous write')}}};
 const inv={size:3,getItem:i=>slots[i]?.clone(),setItem(i,v){slots[i]=v?.clone()}};
 const claim=(key,depth)=>claimDarkReward(p,key,depth,[['hakkai:shard_6',1]],{space:()=>inv,ItemStack:Item,report:(...x)=>reports.push(x)});
 return {p,props,slots,claim,reports,fail:k=>fail=k};
}
test('room reward and personal best commit together, never decrease and cannot repeat',()=>{
 const f=fixture();assert.equal(readDarkBest(f.p),0);assert.equal(f.claim('dark_reward_64_-64_v1',8),'ok');assert.equal(readDarkBest(f.p),8);assert.equal(f.props.get('hakkai:dark_reward_64_-64_v1'),1);assert.equal(f.claim('dark_reward_64_-64_v1',8),'error');
 assert.equal(f.claim('dark_reward_0_0_v1',2),'ok');assert.equal(readDarkBest(f.p),8);assert.equal(f.slots[0].amount,2);
});
test('inventory full or property failure does not award best or room record',()=>{
 const f=fixture();for(let i=0;i<3;i++)f.slots[i]=new Item('other',64);assert.equal(f.claim('dark_reward_0_0_v1',3),'full');assert.equal(f.props.size,0);
 f.slots[0]=undefined;f.fail(DARK_BEST_KEY);assert.equal(f.claim('dark_reward_0_0_v1',3),'error');assert.equal(f.props.size,0);assert.equal(f.slots[0],undefined);
});
test('bad saved values fail closed for new trades without disabling other offers',()=>{
 const f=fixture();for(const n of ['3',-1,1.5,NaN]){f.props.set(DARK_BEST_KEY,n);assert.throws(()=>readDarkBest(f.p));assert.equal(darkBestForTrading(f.p,()=>{}),0);}
});
test('a concurrent change to personal progress during reward write is not overwritten',()=>{
 const f=fixture(),set=f.p.setDynamicProperty.bind(f.p);let once=false;f.p.setDynamicProperty=(k,v)=>{set(k,v);if(k.startsWith('hakkai:dark_reward_')&&!once){once=true;f.props.set(DARK_BEST_KEY,20)}};
 assert.equal(f.claim('dark_reward_0_0_v1',3),'error');assert.equal(f.props.get(DARK_BEST_KEY),20);assert.equal(f.props.has('hakkai:dark_reward_0_0_v1'),false);assert.equal(f.slots[0],undefined);
});
test('landmark rewards record types, reject duplicate coordinates and recover from stale eligibility',async()=>{
 const {claimDarkDiscovery,DARK_FINDS_KEY,readDarkFinds}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');const f=fixture(),inv={size:3,getItem:i=>f.slots[i]?.clone(),setItem(i,v){f.slots[i]=v?.clone()}};let eligible=true;const deps={space:()=>inv,ItemStack:Item,eligible:()=>eligible};
 assert.equal(claimDarkDiscovery(f.p,18,18,2,[['minecraft:amethyst_shard',4]],deps),'ok');assert.equal(readDarkFinds(f.p),4);assert.equal(f.slots[0].amount,4);assert.equal(claimDarkDiscovery(f.p,18,18,2,[['minecraft:amethyst_shard',4]],deps),'error');
 assert.equal(claimDarkDiscovery(f.p,19,18,0,[['minecraft:iron_ingot',1]],deps),'error');
 const original=inv.setItem;inv.setItem=(i,v)=>{original(i,v);eligible=false};assert.equal(claimDarkDiscovery(f.p,-46,18,0,[['minecraft:iron_ingot',1]],deps),'error');assert.equal(f.props.get(DARK_FINDS_KEY),4);assert.equal(f.props.has('hakkai:dark_find_-46_18_v1'),false);assert.equal(f.slots[1],undefined);
});
test('reward and discovery cannot accept records that change between eligibility checks and snapshot',async()=>{
 const {claimDarkDiscovery,DARK_FINDS_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');
 for(const which of ['reward','discovery']){
  const f=fixture(),get=f.p.getDynamicProperty.bind(f.p);let reads=0;f.p.getDynamicProperty=k=>{const out=get(k);if(which==='reward'&&k===DARK_BEST_KEY&&++reads===2)f.props.set('hakkai:dark_reward_0_0_v1',1);if(which==='discovery'&&k===DARK_FINDS_KEY&&++reads===2)f.props.set('hakkai:dark_find_18_18_v1',1);return out;};
  const result=which==='reward'?f.claim('dark_reward_0_0_v1',3):claimDarkDiscovery(f.p,18,18,0,[['minecraft:iron_ingot',1]],{space:()=>({size:3,getItem:i=>f.slots[i]?.clone(),setItem(i,v){f.slots[i]=v?.clone()}}),ItemStack:Item});
  assert.equal(result,'error',which);assert.deepEqual(f.slots,[undefined,undefined,undefined]);assert.equal(f.props.get(which==='reward'?'hakkai:dark_reward_0_0_v1':'hakkai:dark_find_18_18_v1'),1);
 }
});
test('corrupt discovery type records fail closed without awarding inventory',async()=>{
 const {claimDarkDiscovery,DARK_FINDS_KEY,readDarkFinds}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');for(const raw of [null,'1',-1,8,NaN]){const f=fixture();f.props.set(DARK_FINDS_KEY,raw);assert.throws(()=>readDarkFinds(f.p));assert.equal(claimDarkDiscovery(f.p,18,18,0,[['minecraft:iron_ingot',1]],{space:()=>({size:3,getItem:i=>f.slots[i],setItem(i,v){f.slots[i]=v}}),ItemStack:Item}),'error');assert.deepEqual(f.slots,[undefined,undefined,undefined]);assert.equal(f.props.has('hakkai:dark_find_18_18_v1'),false);}
});
