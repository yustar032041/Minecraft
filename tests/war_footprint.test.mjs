import {test} from 'node:test';import assert from 'node:assert/strict';
import {clearWarFootprint} from '../addons/hakkai/BehaviorPack/scripts/war_footprint.js';
test('machine clearance examines each distinct intersecting block column exactly once',()=>{
 for(const [at,count] of [[{x:0,y:70,z:0},4],[{x:.5,y:70,z:0},6],[{x:.5,y:70,z:.5},9],[{x:-.5,y:70,z:-.5},9]]){const seen=[],blocks=[],d={isChunkLoaded:()=>true,getBlock:q=>{blocks.push(q);return {isAir:true}}};assert.equal(clearWarFootprint(d,at,.68,(_d,q)=>{seen.push([Math.floor(q.x),Math.floor(q.z)]);return true},true),true);assert.equal(seen.length,count);assert.equal(new Set(seen.map(JSON.stringify)).size,count);assert.equal(blocks.length,count);assert.ok(blocks.every(b=>b.y===72));}
});
test('central and edge obstructions, overhead blocks, unloaded chunks and API exceptions fail closed',()=>{
 const at={x:.5,y:70,z:.5};for(const kind of ['center','edge','unloaded','ceiling','throw']){let d={isChunkLoaded:q=>kind!=='unloaded'||q.x!==.5||q.z!==.5,getBlock:q=>({isAir:kind!=='ceiling'||q.x!==0||q.z!==0})};const safe=(_d,q)=>{if(kind==='throw')throw Error('bad');return !(kind==='center'&&q.x===.5&&q.z===.5||kind==='edge'&&q.x===1.5&&q.z===.5);};assert.equal(clearWarFootprint(d,at,.68,safe,true),false,kind);}assert.equal(clearWarFootprint({},at,2,()=>true),false);assert.equal(clearWarFootprint({}, {...at,x:NaN},.68,()=>true),false);
});
