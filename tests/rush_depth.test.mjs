import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {rushWavePlan,setupRushSession} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_session.js';
import {mobContent} from '../Hakkai_v7.1.0/BehaviorPack/scripts/mob_content.js';
import {readRushRecords,saveRushResult,describeRushRecords} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_records.js';
test('wave compositions reuse real hostile profiles, stay bounded, and keep boss order',()=>{
 const kinds=new Set();for(let wave=1;wave<=100;wave++){const p=rushWavePlan(wave);kinds.add(p.kind);assert.equal(p.enemies.filter(x=>x.boss).length,wave%5===0?1:0);assert.ok(p.enemies.length<=9);assert.ok(p.label);if(wave%5===0)assert.equal(p.kind,'normal');
  const mobs=p.enemies.filter(x=>!x.boss);for(const m of mobs){assert.ok(fs.existsSync(`Hakkai_v7.1.0/BehaviorPack/entities/${m.type.slice(7)}.json`));assert.equal(mobContent.get(m.type)?.temper,'hostile');if(p.kind==='charge')assert.ok(['charge','armor'].includes(mobContent.get(m.type).talent));if(p.kind==='barrage')assert.ok(['spore','time'].includes(mobContent.get(m.type).talent));}
  if(p.kind==='mixed')assert.ok(new Set(mobs.map(x=>mobContent.get(x.type).realm)).size>1);
 }
 assert.deepEqual([...kinds].sort(),['barrage','charge','mixed','normal']);
});
test('all active participants earn clears only after the last enemy, even without a killing hit',()=>{
 const s=setupRushSession([{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}]);for(let i=0;i<3;i++)s.spawnNext(String(i));s.enemyDied('0','a');s.leave('c');s.enemyDied('1','a');assert.deepEqual(s.snapshot().participants.map(p=>p.cleared),[0,0,0]);s.enemyDied('2','a');assert.deepEqual(s.snapshot().participants.map(p=>p.cleared),[1,1,0]);s.nextWave();s.spawnNext('x');s.enemyDied('x','a');assert.deepEqual(s.finish().participants.map(p=>p.cleared),[1,1,0]);
});
test('personal score and clear records improve independently and old records remain readable',()=>{
 let data;const w={getDynamicProperty:()=>data,setDynamicProperty:(_k,v)=>data=v};
 saveRushResult(w,[{id:'a',name:'A',score:300}],5,'old');assert.equal(readRushRecords(w).players[0].cleared,undefined);
 saveRushResult(w,[{id:'a',name:'A',score:0,cleared:5}],6,'new');let r=readRushRecords(w);assert.equal(r.players[0].score,300);assert.equal(r.players[0].cleared,5);assert.match(describeRushRecords(r),/突破W5/);
 saveRushResult(w,[{id:'a',name:'A',score:900,cleared:1}],2,'third');r=readRushRecords(w);assert.equal(r.players[0].score,900);assert.equal(r.players[0].cleared,5);
 assert.throws(()=>saveRushResult(w,[{id:'a',name:'A',score:0,cleared:7}],6,'invalid'));assert.throws(()=>readRushRecords({getDynamicProperty:()=>JSON.stringify({version:1,players:[{id:'a',name:'A',score:1,cleared:-1}],teams:[]})}));
});
