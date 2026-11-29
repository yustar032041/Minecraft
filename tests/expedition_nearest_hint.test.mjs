import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupExpeditionRecords} from '../Hakkai_v7.1.0/BehaviorPack/scripts/expedition_records.js';
const places=Array.from({length:9},(_,i)=>({name:`界${i}`,x:100*i,z:0}));
function fixture(){
 const data=new Map(),pages=[],simple=[];let chosen;
 const p={id:'p',isValid:true,dimension:{id:'hakkai:realm_0'},location:{x:122,y:88,z:0}};
 const records=setupExpeditionRecords({ns:'hakkai:',places,num:(_p,k)=>data.get(k)??0,frontierWorlds:{siteCoords:(_r,i)=>i===3?[150,0]:i===4?undefined:[500+i*10,0],isGenerated:()=>false},notice:()=>{},claimDiscovery:()=>{throw Error('must not claim')},paged:async(_p,title,body,rows)=>{pages.push({title,body,rows});return chosen},simple:(_p,title,body)=>simple.push({title,body})});
 return {p,records,data,pages,simple,setChoice:x=>chosen=x};
}
test('nearest unrecorded target is read-only, ignores other worlds and updates after progress',async()=>{
 const f=fixture();await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/今の界で近い未発見地点.*風の道標/s);assert.match(f.pages.at(-1).body,/安全な経路|安全・道のり/);assert.equal(f.data.size,0);
 f.data.set('discoveries',1);await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/古代の境界塔/);
 f.p.dimension.id='minecraft:overworld';await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/八界に入ると/);
 f.p.dimension.id='hakkai:realm_0';f.data.set('discoveries',(1<<9)-1);await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/9地点はすべて記録済み/);
});
test('handles unavailable coordinates and invalid location without writes',async()=>{
 const f=fixture();f.data.set('discoveries',((1<<9)-1)&~(1<<4));await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/座標を確認できません/);f.p.location.x=NaN;await f.records.journal(f.p);assert.match(f.pages.at(-1).body,/現在地を確認できません/);assert.equal(f.data.size,1);
});
test('existing journal selection keeps individual detail and discovery state',async()=>{
 const f=fixture();f.setChoice(1);await f.records.journal(f.p);assert.match(f.simple[0].title,/風の道標/);assert.match(f.simple[0].body,/未発見/);assert.equal(f.records.count(f.p),0);
});
test('first journal row opens nearest actual unrecorded point without awarding progress',async()=>{
 const f=fixture();f.setChoice(0);await f.records.journal(f.p);assert.match(f.pages[0].rows[0][0],/近い未発見地点を開く/);assert.match(f.simple[0].title,/風の道標/);assert.match(f.simple[0].body,/未発見/);assert.equal(f.data.size,0);
 f.data.set('discoveries',1);await f.records.journal(f.p);assert.match(f.simple.at(-1).title,/古代の境界塔/);assert.equal(f.data.size,1);
});
test('nearest shortcut rechecks movement, world and progress after the page closes',async()=>{
 for(const why of ['progress','world','move','invalid']){
  const data=new Map(),simple=[],p={id:'p',isValid:true,dimension:{id:'hakkai:realm_0'},location:{x:122,y:88,z:0}};
  const records=setupExpeditionRecords({ns:'hakkai:',places,num:(_p,k)=>data.get(k)??0,frontierWorlds:{siteCoords:(_r,i)=>[150+i,0],isGenerated:()=>false},notice:()=>{},claimDiscovery:()=>{throw Error('no reward')},paged:async()=>{if(why==='progress')data.set('discoveries',1);if(why==='world')p.dimension.id='minecraft:overworld';if(why==='move')p.location.x=82;if(why==='invalid')p.isValid=false;return 0},simple:(_p,title,body)=>simple.push({title,body})});
  await records.journal(p);if(why==='invalid')assert.equal(simple.length,0);if(why==='world')assert.match(simple[0].body,/八界に入ると/);if(why==='progress')assert.doesNotMatch(simple[0].title,/風の道標/);if(why==='move')assert.match(simple[0].title,/忘れられた野営地/);
 }
});
