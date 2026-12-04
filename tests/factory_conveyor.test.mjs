import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {conveyorDirection,turnConveyor,conveyorStep} from '../addons/hakkai/BehaviorPack/scripts/factory_conveyor.js';
import {kineticNetwork} from '../addons/hakkai/BehaviorPack/scripts/factory_network.js';
const key=p=>`${p.x},${p.y},${p.z}`;
function fixture(){
 const blocks=new Map(),entities=[],p={x:1,y:80,z:0},d={isChunkLoaded:()=>true,getBlock:p=>blocks.get(key(p))??{typeId:'minecraft:air'},getBlockFromRay:()=>undefined,getEntities:()=>entities};
 const place=(at,id,n=0)=>{let state=n;const b={...at,location:at,dimension:d,typeId:id,get permutation(){return {getState:()=>state,withState:(_k,v)=>({getState:()=>v})}},setPermutation(v){state=v.getState()}};blocks.set(key(at),b);return b};
 place({x:0,y:80,z:0},'hakkai:wind_rotor');const belt=place(p,'hakkai:conveyor');
 const item=(l={x:1.5,y:81,z:.5},vel={x:0,y:0,z:0})=>{const e={typeId:'minecraft:item',isValid:true,location:l,getVelocity:()=>vel,applyImpulse(v){this.last=v}};entities.push(e);return e};
 return {d,belt,place,item,entities,run:()=>conveyorStep(belt,{kineticNetwork})};
}
test('powered belt carries the dropped item in all four directions, retaining its entity',()=>{
 const f=fixture(),e=f.item();for(const [i,delta] of [[0,[1,0]],[1,[0,1]],[2,[-1,0]],[3,[0,-1]]]){assert.equal(conveyorDirection(f.belt),i);assert.equal(f.run(),1);assert.equal(Math.sign(e.last.x),delta[0]);assert.equal(Math.sign(e.last.z),delta[1]);assert.equal(turnConveyor(f.belt),(i+1)%4);assert.ok(e.isValid);}
});
test('a real gearbox reverses belt direction and charges speed-based load',()=>{
 const f=fixture();f.place({x:1,y:80,z:0},'hakkai:gear_up');const belt=f.place({x:2,y:80,z:0},'hakkai:conveyor');const e=f.item({x:2.5,y:81,z:.5});const n=kineticNetwork(f.d,{x:2,y:80,z:0});assert.equal(n.status,'running');assert.equal(n.rpm,-32);assert.equal(n.demand,16);assert.equal(conveyorStep(belt,{kineticNetwork}),1);assert.ok(e.last.x<0);
});
test('unpowered, unloaded, changed, invalid and too-fast items are never pushed',()=>{
 for(const why of ['power','unloaded','changed','invalid','fast']){const f=fixture(),e=f.item();if(why==='power')f.place({x:0,y:80,z:0},'minecraft:stone');if(why==='unloaded')f.d.isChunkLoaded=()=>false;if(why==='changed')f.d.getEntities=()=>{turnConveyor(f.belt);return [e]};if(why==='invalid')e.isValid=false;if(why==='fast')e.getVelocity=()=>({x:2,z:0});assert.equal(f.run(),0,why);assert.equal(e.last,undefined,why);}
});
test('unrelated entities, items outside the block or high above it are ignored',()=>{
 const f=fixture(),a=f.item({x:2.1,y:81,z:.5}),b=f.item({x:1.5,y:83,z:.5}),c=f.item();c.typeId='minecraft:player';assert.equal(f.run(),0);assert.equal(a.last,undefined);assert.equal(b.last,undefined);assert.equal(c.last,undefined);
});
test('production wiring and direction state are present',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),block=JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/blocks/conveyor.json','utf8'));assert.ok(main.includes('conveyorStep(b,{kineticNetwork,report})'));assert.ok(main.includes('turnConveyor(block)'));assert.deepEqual(block['minecraft:block'].description.states['hakkai:direction'],{values:{min:0,max:3}});
});
