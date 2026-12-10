// Integrated simulated path: exploration trade -> real seed -> farm crop ->
// output -> explicitly moved produce -> national stock. Natural growth and
// player transfer are simulated, not a guarantee of Bedrock engine behavior.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {kingdomMerchantSupplies} from '../addons/hakkai/BehaviorPack/scripts/kingdom_merchant_supplies.js';
import {farmStep} from '../addons/hakkai/BehaviorPack/scripts/factory_farm.js';
import {factoryTransaction} from '../addons/hakkai/BehaviorPack/scripts/factory_transaction.js';
import {kingdomSupply} from '../addons/hakkai/BehaviorPack/scripts/kingdom_supply.js';
import {villageTransaction} from '../addons/hakkai/BehaviorPack/scripts/village_transaction.js';
class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
class Container{constructor(items){this.items=items;this.size=items.length}getItem(i){return this.items[i]?.clone()}setItem(i,v){this.items[i]=v?.clone()}}
const P=(x,y,z)=>({x,y,z}),key=p=>`${p.x},${p.y},${p.z}`,perm=(id,states={})=>({id,getState:k=>states[k],withState:(k,v)=>perm(id,{...states,[k]:v})});
test('exploration -> merchant seed -> planting and harvest -> voluntary national donation',async()=>{
 const inventory=new Container([new Item('minecraft:emerald',20),new Item('hakkai:chronicle_fragment',3),undefined,undefined,undefined,undefined]);const props=new Map(),notices=[];let choices=[4,0];const player={getDynamicProperty:()=>undefined,setDynamicProperty:()=>{}};
 const world={getAbsoluteTime:()=>24000,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){v===undefined?props.delete(k):props.set(k,v)}};
 await kingdomMerchantSupplies(player,{world,charter:'country',eligible:()=>true,form:async()=>choices.shift(),space:()=>inventory,ItemStack:Item,getProgress:()=>({discoveries:3,species:0}),notice:(_p,s)=>notices.push(s)});
 assert.equal(inventory.getItem(2).typeId,'hakkai:summer_corn_seed');assert.equal(inventory.getItem(3).typeId,'hakkai:autumn_squash_seed');
 const map=new Map(),d={id:'overworld',isChunkLoaded:()=>true,getBlock:p=>map.get(key(p))??{typeId:'minecraft:air'}};
 const put=(p,id)=>{const b={...p,location:p,dimension:d,typeId:id,permutation:perm(id),setPermutation(v){this.permutation=v;this.typeId=v.id}};map.set(key(p),b);return b};
 const farm=put(P(0,80,0),'hakkai:farm_harvester'),crop=put(P(1,80,0),'minecraft:air');put(P(1,79,0),'minecraft:farmland');const cursors=new Map(),output=new Container([undefined]);
 const step=(mode,input,out)=>farmStep({block:farm,mode,input,output:out,ItemStack:Item,factoryTransaction,cursors,resolve:id=>perm(id)});
 for(let i=0;i<2;i++){
  const seed=['hakkai:summer_corn_seed','hakkai:autumn_squash_seed'][i],produce=['hakkai:summer_corn_produce','hakkai:autumn_squash_produce'][i],seedBarrel=new Container([inventory.getItem(2+i)]);inventory.setItem(2+i,undefined);
  crop.typeId='minecraft:air';crop.permutation=perm('minecraft:air');assert.ok(step('plant',seedBarrel));assert.equal(seedBarrel.getItem(0).typeId,seed);assert.equal(seedBarrel.getItem(0).amount,3);
  for(let n=0;n<4;n++){crop.setPermutation(crop.permutation.withState('hakkai:age',3));assert.ok(step('harvest',undefined,output));}assert.equal(output.getItem(0).typeId,produce);assert.equal(output.getItem(0).amount,8);
  // A player transfers this output; the machine and donation do not do so.
  inventory.setItem(2+i,output.getItem(0));output.setItem(0,undefined);
 }
 const town={data:{goods:50,level:1}};for(const index of [18,21]){
  await kingdomSupply(player,town,{form:async()=>index,eligible:()=>true,unchanged:()=>true,townRecord:t=>({...t.data}),notice:(_p,s)=>notices.push(s),trade:(p,t,costs,products,next,updates,checks)=>villageTransaction({player:p,town:t,costs,products,next,playerUpdates:updates,verify:checks.verify,space:()=>inventory,ItemStack:Item,ns:'hakkai:',townRecord:t=>({...t.data}),townSave:(t,v)=>t.data=v})==='ok'});
 }
 assert.equal(town.data.goods,66);assert.equal(inventory.getItem(2),undefined);assert.equal(inventory.getItem(3),undefined);assert.equal(notices.filter(x=>x.includes('寄付しました')).length,2);
});
