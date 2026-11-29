import {test} from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {setupHandcraftedTiming} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_handcrafted_timing.js';
const g=catalog.find(x=>x.id==='gear_016');
function fixture(){
 const jobs=[],state={s:10,m:10},system={runTimeout:(fn,delay)=>jobs.push({fn,delay})};let held='hakkai:gear_016',mode='survival',hp=20;
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:{id:'a'},location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=>mode,getComponent:()=>({get currentValue(){return hp;}})};
 const timing=setupHandcraftedTiming({system,selected:()=>({typeId:held}),state:()=>state});
 return {p,state,system,timing,jobs,setHeld:x=>held=x,setMode:x=>mode=x,setHP:x=>hp=x,run:()=>jobs.shift().fn()};
}
test('each delayed attack is per-player and executes only once after the requested delay',()=>{
 const f=fixture(),q={...f.p,id:'q'},hits=[];assert.equal(f.timing.start(f.p,g,5,()=>hits.push('p')),true);assert.equal(f.timing.start(q,g,9,()=>hits.push('q')),true);
 assert.deepEqual(f.jobs.map(x=>x.delay),[5,9]);assert.ok(f.timing.pending('p'));f.run();assert.deepEqual(hits,['p']);assert.equal(f.timing.pending('p'),false);assert.equal(f.timing.pending('q'),true);f.run();assert.deepEqual(hits,['p','q']);
});
test('attack is canceled by changed weapon, slot, dimension, movement, state, death and explicit clear',()=>{
 const changes=[f=>f.setHeld('minecraft:stick'),f=>f.p.selectedSlotIndex++,f=>f.p.dimension={id:'b'},f=>f.p.location.x=2,f=>f.state.menu=true,f=>f.state.busy=true,f=>f.setMode('spectator'),f=>f.setHP(0),f=>f.p.isValid=false,f=>f.timing.clear('p')];
 for(const change of changes){const f=fixture();let hits=0;assert.ok(f.timing.start(f.p,g,5,()=>hits++));change(f);f.run();assert.equal(hits,0);assert.equal(f.timing.pending('p'),false);}
});
test('old callbacks cannot clear or trigger a newer attack',()=>{
 const f=fixture(),hits=[];f.timing.start(f.p,g,5,()=>hits.push('old'));f.timing.start(f.p,g,8,()=>hits.push('new'));f.run();assert.deepEqual(hits,[]);assert.equal(f.timing.pending('p'),true);f.run();assert.deepEqual(hits,['new']);
});
test('unsupported or failing scheduler fails closed',()=>{
 const f=fixture();f.system.runTimeout=()=>{throw Error('not available')};assert.equal(f.timing.start(f.p,g,5,()=>assert.fail()),false);assert.equal(f.timing.pending('p'),false);
 assert.equal(f.timing.start(f.p,g,0,()=>assert.fail()),false);assert.equal(f.timing.start(f.p,g,21,()=>assert.fail()),false);
});
test('validity can be rechecked after a damage callback invalidates the cast',()=>{
 const f=fixture(),hits=[];f.timing.start(f.p,g,5,valid=>{hits.push('first');f.timing.clear('p');if(valid())hits.push('second');});f.run();assert.deepEqual(hits,['first']);
});
