// v7.2.5: standing on the glowing floor in a great gate's opening for a moment
// passes it (no exact centre-line crossing needed), with a hint nearby.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRealmGates,inOpening,DWELL,HINT_RANGE} from '../addons/hakkai/BehaviorPack/scripts/realm_gates.js';

function fixture(){
 const g={x:1000,z:0,G:80,axis:'x',name:'試しの大門'},props=new Map(),notes=[],bars=[],sounds=[],trips=[];
 const p={id:'p',dimension:{id:'hakkai:realm_2',spawnParticle(){}},location:{x:1000.5,y:80,z:30.5},getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),getComponent:()=>undefined,addEffect(){}};
 const gates=createRealmGates({gateOf:()=>g,travel:(_p,n)=>trips.push(n),notice:(_p,m)=>notes.push(m),bar:(_p,m)=>bars.push(m),sound:(_p,id)=>sounds.push(id)});
 return {g,p,gates,notes,bars,sounds,trips};
}
test('the opening is the glowing floor between the pillars',()=>{
 const {g}=fixture();
 assert.equal(inOpening(g,{x:1000.5,y:80,z:0.5}),true);
 assert.equal(inOpening(g,{x:1002.5,y:80,z:5.5}),true);
 assert.equal(inOpening(g,{x:1000.5,y:80,z:9.5}),false,'outside the pillars');
 assert.equal(inOpening(g,{x:1005.5,y:80,z:0.5}),false,'in front of the gate');
});
test('standing in the gate for a moment passes it; a hint is shown nearby first',async()=>{
 const f=fixture();let t=100;
 f.p.location={x:1010.5,y:80,z:0.5};f.gates.playerTick(f.p,t);
 assert.ok(f.notes.some(m=>/光る床/.test(m)),'hint within HINT_RANGE');assert.ok(HINT_RANGE>=10);
 f.p.location={x:1000.5,y:80,z:2.5};
 let r;for(t=104;t<=104+DWELL+4;t+=4){r=f.gates.playerTick(f.p,t);if(r==='passed')break;}
 assert.equal(r,'passed');assert.ok(f.bars.some(m=>/大門の光の中/.test(m)));
 await Promise.resolve();await Promise.resolve();
 assert.deepEqual(f.trips,[3]);assert.ok(f.sounds.includes('mob.endermen.portal'));
});
test('stepping out resets the wait, and riding is refused',()=>{
 const f=fixture();
 f.p.location={x:1000.5,y:80,z:2.5};assert.equal(f.gates.playerTick(f.p,100),'entering');
 f.p.location={x:1012.5,y:80,z:2.5};f.gates.playerTick(f.p,104);
 f.p.location={x:1000.5,y:80,z:2.5};assert.equal(f.gates.playerTick(f.p,140),'entering','the wait starts again');
 const g=fixture();g.p.getComponent=id=>id==='minecraft:riding'?{entityRidingOn:{}}:undefined;
 g.p.location={x:1000.5,y:80,z:2.5};for(let t=100;t<160;t+=4)assert.notEqual(g.gates.playerTick(g.p,t),'passed');
 assert.ok(g.notes.some(m=>/乗り物/.test(m)));
});
