import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PAYLOAD} from '../addons/hakkai/BehaviorPack/scripts/factory_motion.js';
import {gantryStep} from '../addons/hakkai/BehaviorPack/scripts/factory_gantry.js';
import {bearingStep} from '../addons/hakkai/BehaviorPack/scripts/factory_bearing.js';
const names=['gallery_floor','gallery_wall','gallery_ceiling','display_column','display_frame','display_tile','display_lamp',...['meadow','mist','dune','frost','thunder','garden','cloud','time'].map(x=>'realm_gallery_'+x),...['windstone','mossstone','sandstone','iceglass','thunderstone','moonstone','cloudstone','clockstone'].map(x=>'ruin_'+x)];
const P=(x,y,z)=>({x,y,z}),key=p=>`${p.x},${p.y},${p.z}`,perm=(id,s={})=>({typeId:id,type:{id},getAllStates:()=>({...s}),getState:k=>s[k],withState:(k,v)=>perm(id,{...s,[k]:v})});
function fixture(type){
 const cells=new Map(),d={id:'d',isChunkLoaded:()=>true,getEntities:()=>[],getBlock(p){let k=key(p);return {...p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId},get permutation(){return cells.get(k)??perm('minecraft:air')},setPermutation(v){cells.set(k,v)},setType(id){cells.set(k,perm(id))}}}};
 const put=(p,id,s={})=>cells.set(key(p),perm(id,s));const ctrl=P(0,20,0);put(ctrl,'hakkai:'+type,type==='gantry'?{'hakkai:offset':0,'hakkai:motion':0}:{'hakkai:angle':0,'hakkai:motion':0});return {d,put,ctrl,get:p=>d.getBlock(p),net:()=>({status:'running',rpm:16})};
}
test('newly movable blocks have no block states, inventory, ticking or custom component',()=>{
 for(const n of names){assert.ok(PAYLOAD.has('hakkai:'+n));const b=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/blocks/${n}.json`))['minecraft:block'];assert.deepEqual(b.description.states??{},{});assert.ok(!b.components['minecraft:tick']);assert.ok(!Object.keys(b.components).some(k=>k.startsWith('hakkai:')));}
 for(const id of ['hakkai:memory_pedestal','hakkai:gallery_monument','minecraft:chest'])assert.ok(!PAYLOAD.has(id));
});
test('each inert gallery decoration can move one step and return, without changing type or leaving copies',()=>{
 for(const n of names){const f=fixture('gantry');f.put(P(1,20,0),'hakkai:gantry_joint');f.put(P(2,20,0),'hakkai:'+n);let a=gantryStep(f.get(f.ctrl),1,{kineticNetwork:f.net});assert.equal(a.ok,true,n);assert.equal(f.get(P(3,20,0)).typeId,'hakkai:'+n);assert.equal(f.get(P(1,20,0)).typeId,'minecraft:air');a=gantryStep(f.get(f.ctrl),-1,{kineticNetwork:f.net});assert.equal(a.ok,true,n);assert.equal(f.get(P(2,20,0)).typeId,'hakkai:'+n);assert.equal(f.get(P(3,20,0)).typeId,'minecraft:air');}
});
test('each inert decoration rotates on the existing bearing and joint direction rotates with it',()=>{
 for(const n of names){const f=fixture('bearing');f.put(P(0,21,0),'hakkai:gantry_joint');f.put(P(1,21,0),'hakkai:'+n);const opts={kineticNetwork:f.net,resolve:id=>perm(id)};assert.equal(bearingStep(f.get(f.ctrl),1,opts).ok,true,n);assert.equal(f.get(P(0,21,1)).typeId,'hakkai:'+n);assert.equal(f.get(P(0,21,0)).typeId,'hakkai:gantry_joint_south');assert.equal(bearingStep(f.get(f.ctrl),-1,opts).ok,true,n);assert.equal(f.get(P(1,21,0)).typeId,'hakkai:'+n);}
});
test('interactive pedestal and monument still cannot be collected as movable payloads',()=>{
 for(const n of ['memory_pedestal','gallery_monument']){const f=fixture('gantry');f.put(P(1,20,0),'hakkai:gantry_joint');f.put(P(2,20,0),'hakkai:'+n);assert.equal(gantryStep(f.get(f.ctrl),1,{kineticNetwork:f.net}).reason,'unsupported');assert.equal(f.get(P(2,20,0)).typeId,'hakkai:'+n);}
});
test('a failed decoration write rolls back without duplicating or losing the gallery block',()=>{
 for(const n of names){const f=fixture('gantry');f.put(P(1,20,0),'hakkai:gantry_joint');f.put(P(2,20,0),'hakkai:'+n);const get=f.d.getBlock.bind(f.d);let failed=false;
  f.d.getBlock=p=>{const b=get(p),set=b.setPermutation;b.setPermutation=v=>{set(v);if(!failed&&key(p)==='3,20,0'&&v.typeId==='hakkai:'+n){failed=true;throw Error('after write')}};return b;};
  assert.equal(gantryStep(f.get(f.ctrl),1,{kineticNetwork:f.net}).ok,false,n);assert.equal(f.get(P(1,20,0)).typeId,'hakkai:gantry_joint');assert.equal(f.get(P(2,20,0)).typeId,'hakkai:'+n);assert.equal(f.get(P(3,20,0)).typeId,'minecraft:air');assert.equal(f.get(f.ctrl).permutation.getState('hakkai:offset'),0);
 }
});
