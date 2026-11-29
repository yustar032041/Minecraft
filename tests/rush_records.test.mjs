import {test} from 'node:test';import assert from 'node:assert/strict';
import {readRushRecords,saveRushResult,buildRushResult,describeRushRecords} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_records.js';
const player=(id,name,score)=>({id,name,score});
function fixture(){let value;return {getDynamicProperty:()=>value,setDynamicProperty:(_k,v)=>value=v,get value(){return value;}};}
test('individual personal bests and global team results survive reading again',()=>{
 const world=fixture(),a=player('a','アリス',12),b=player('b','ボブ',18);
 saveRushResult(world,[a,b],4);saveRushResult(world,[{...a,score:8},{...b,score:30}],5);
 const r=readRushRecords(world);assert.deepEqual(r.players.map(p=>[p.id,p.score]),[['b',30],['a',12]]);
 assert.deepEqual(r.teams.map(t=>t.score),[38,30]);assert.match(describeRushRecords(r),/アリス・ボブ/);
 saveRushResult(world,[player('a','アリス',60)],6);assert.equal(readRushRecords(world).teams.length,2,'solo never becomes a team');
});
test('duplicate identities, arithmetic overflow, corrupted storage and failing writes do not silently succeed',()=>{
 const w=fixture(),p=player('a','a',1),r=readRushRecords(w);
 assert.throws(()=>buildRushResult(r,[p,p],1));assert.throws(()=>buildRushResult(r,[player('a','a',Number.MAX_SAFE_INTEGER),player('b','b',1)],1));
 assert.throws(()=>readRushRecords({getDynamicProperty:()=>'{'}));assert.throws(()=>saveRushResult({getDynamicProperty:()=>undefined,setDynamicProperty:()=>{throw Error('unavailable');}},[p],1));
});
test('leaderboards are sorted and bounded and cannot be spoofed with formatting codes',()=>{
 const w=fixture();for(let i=0;i<70;i++)saveRushResult(w,[player('p'+i,'§c'+'名'+i,i)],1);
 const r=readRushRecords(w);assert.equal(r.players.length,50);assert.equal(r.players[0].score,69);assert.ok(r.players.every(x=>!x.name.includes('§')));
});
test('finalization replay after a crash does not duplicate a team result',()=>{
 const w=fixture(),party=[player('a','A',100),player('b','B',200)];
 saveRushResult(w,party,4,'run-1');saveRushResult(w,party,4,'run-1');
 assert.equal(readRushRecords(w).teams.length,1);saveRushResult(w,party,4,'run-2');assert.equal(readRushRecords(w).teams.length,2);
});
test('corrupt wave, identities and team sizes are rejected rather than silently sorted',()=>{
 for(const value of [
  {version:1,players:[],teams:[{members:['a','b'],score:4}]},
  {version:1,players:[],teams:[{members:['a'],score:4,wave:1}]},
  {version:1,players:[{id:'a',name:'A',score:1},{id:'a',name:'A',score:2}],teams:[]},
 ])assert.throws(()=>readRushRecords({getDynamicProperty:()=>JSON.stringify(value)}));
});
test('paged records handle empty, long and legacy names while preserving ordering',async()=>{
 const {rushScorePage}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/rush_records.js');
 assert.match(rushScorePage({players:[],teams:[]},'players',20).body,/まだ記録/);
 const players=Array.from({length:8},(_,i)=>({id:String(i),name:`name${i}\n§c!`,score:100-i,cleared:i}));
 const records={players,teams:[{members:['A','B'],score:50,wave:7}]};
 let p=rushScorePage(records,'players',1);assert.equal(p.pages,3);assert.match(p.body,/4位/);assert.match(p.body,/最高突破W3/);assert.doesNotMatch(p.body,/§c/);assert.match(rushScorePage(records,'teams',0).body,/A・B/);
});
