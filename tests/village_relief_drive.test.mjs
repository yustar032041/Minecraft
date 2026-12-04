import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {openReliefDrive,readReliefDrive,RELIEF_DRIVE_ITEMS} from '../addons/hakkai/BehaviorPack/scripts/village_relief_drive.js';
class Item{constructor(typeId,amount){this.typeId=typeId;this.amount=amount}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return o.typeId===this.typeId}}
function fixture(initial={goods:20,warFood:2,warLast:{id:1,outcome:'victory'}}){
 const props=new Map(),pages=[],notices=[],reports=[];let answers=[],formHook=()=>{},writeHook=()=>{},saveHook=()=>{},fail='',busy=false,loaded=true,near=true,now=3;
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:bell'})},key='town:overworld:0:80:0',t={key,d,l:{x:0,y:80,z:0},data:structuredClone(initial)},world={getDynamicProperty:k=>props.get(k)};
 const makePlayer=id=>({id,name:id,isValid:true,typeId:'minecraft:player',dimension:d,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,inv:{items:[new Item('minecraft:bread',12),new Item('minecraft:carrot',12)],get size(){return this.items.length},getItem(i){return this.items[i]?.clone()},setItem(i,item){this.items[i]=item?.clone();writeHook()}}});
 const p=makePlayer('a'),friend=makePlayer('b'),read=t=>structuredClone(t.data),save=(t,v)=>{if(fail==='before'){fail='';throw Error('before')}props.set('hakkai:'+t.key,JSON.stringify(v));t.data=structuredClone(v);saveHook();if(fail==='after'){fail='';throw Error('after')}};
 const form=async(_p,title,body,rows)=>{pages.push({title,body,rows});formHook(title);return answers.shift()};
 const ctx={world,read,save,near:()=>near,busy:()=>busy,form,space:p=>p.inv,day:()=>now,notice:(_p,m)=>notices.push(m),report:(...x)=>reports.push(x)};
 return {d,t,p,friend,ctx,world,props,pages,notices,reports,makePlayer,save:v=>save(t,v),run:(who=p)=>openReliefDrive(who,t,ctx),answers:a=>answers=a,onForm:f=>formHook=f,onWrite:f=>writeHook=f,onSave:f=>saveHook=f,fail:v=>fail=v,busy:v=>busy=v,loaded:v=>loaded=v,near:v=>near=v,day:v=>now=v};
}
async function start(f){f.answers([0,0]);await f.run()}
async function give(f,p,i,n=2){f.answers([1,i,n===2?0:1,0]);await f.run(p)}
const state=f=>readReliefDrive(f.t.data);
test('bounded shared relief drive validates versions, progress, outcome and completion',()=>{
 assert.deepEqual(RELIEF_DRIVE_ITEMS.map(x=>x.goal),[6,6]);assert.equal(readReliefDrive({}),undefined);const v={v:1,battleId:2,outcome:'victory',state:'active',counts:[2,4]};assert.deepEqual(readReliefDrive({lifeReliefDrive:v}),v);
 for(const x of [null,{...v,v:2},{...v,battleId:0},{...v,outcome:'interrupted'},{...v,state:'complete'},{...v,counts:[6,6]},{...v,counts:[7,0]},{...v,counts:[1,0]},{...v,counts:[]},{...v,state:'bad'}])assert.throws(()=>readReliefDrive({lifeReliefDrive:x}));
});
test('two players donate actual food for two shared relief supplies exactly once',async()=>{
 const f=fixture();await start(f);await give(f,f.p,0,4);await give(f,f.friend,0,2);await give(f,f.friend,1,4);await give(f,f.p,1,2);
 assert.deepEqual(state(f).counts,[6,6]);assert.equal(state(f).state,'complete');assert.equal(f.t.data.warFood,4);assert.equal(f.t.data.goods,20);assert.equal(f.t.data.lifeRecoveries,undefined);assert.equal(f.p.inv.items[0].amount,8);assert.equal(f.friend.inv.items[1].amount,8);assert.match(f.t.data.lifeHistory.at(-1).text,/救護物資\+2/);
 const old=JSON.stringify(f.t.data);await start(f);assert.equal(JSON.stringify(f.t.data),old);await give(f,f.p,1,2);assert.equal(JSON.stringify(f.t.data),old);
});
test('no start without a new completed war, during any battle or for non-survival players',async()=>{
 for(const change of [f=>f.save({goods:20}),f=>f.save({goods:20,warLast:{id:1,outcome:'interrupted'}}),f=>f.save({...f.t.data,warBattle:{id:2}}),f=>f.busy(true),f=>f.loaded(false),f=>f.p.getGameMode=()=>GameMode.Creative,f=>f.p.dimension={id:'other'},f=>f.near(false)]){const f=fixture();change(f);await start(f);assert.equal(state(f),undefined);}
});
test('drive survives a newer war; next drive needs a newer victory or defeat',async()=>{
 const f=fixture();await start(f);await give(f,f.p,0,4);f.save({...f.t.data,warLast:{id:2,outcome:'defeat'}});await start(f);assert.equal(state(f).battleId,1);await give(f,f.friend,0,2);await give(f,f.p,1,4);await give(f,f.friend,1,2);assert.equal(state(f).state,'complete');await start(f);assert.equal(state(f).state,'active');assert.equal(state(f).battleId,2);assert.deepEqual(state(f).counts,[0,0]);
});
test('final donation refuses capped aid without losing food or partial progress',async()=>{
 const f=fixture({goods:20,warFood:8,warLast:{id:1,outcome:'defeat'}});await start(f);await give(f,f.p,0,4);await give(f,f.p,0,2);await give(f,f.p,1,4);const old=JSON.stringify(f.t.data),items=f.p.inv.items[1].amount;await give(f,f.p,1,2);assert.equal(JSON.stringify(f.t.data),old);assert.equal(f.p.inv.items[1].amount,items);assert.match(f.notices.at(-1),/空き/);
 f.save({...f.t.data,warFood:7});await give(f,f.p,1,2);assert.equal(state(f).state,'complete');assert.equal(f.t.data.warFood,9);
});
test('partial donations can be abandoned only after confirmation, with no refund or repeat',async()=>{
 const f=fixture();await start(f);await give(f,f.p,0,4);const stock=f.p.inv.items[0].amount;f.answers([2,1]);await f.run();assert.equal(state(f).state,'active');f.answers([2,0]);await f.run();assert.equal(state(f).state,'abandoned');assert.equal(f.p.inv.items[0].amount,stock);assert.equal(f.t.data.warFood,2);assert.match(f.t.data.lifeHistory.at(-1).text,/中止/);await start(f);assert.equal(state(f).state,'abandoned');f.save({...f.t.data,warLast:{id:2,outcome:'victory'}});await start(f);assert.equal(state(f).state,'active');assert.equal(state(f).battleId,2);
});
test('closing a form, choosing too many or lacking food never changes ledger or inventory',async()=>{
 for(const why of ['cancel','close','excess','missing']){const f=fixture();await start(f);if(why==='excess')await give(f,f.p,0,4);if(why==='missing')f.p.inv.items[0]=undefined;const before=JSON.stringify(f.t.data),items=f.p.inv.items.map(x=>x?.amount);f.answers(why==='cancel'?[1,0,0,1]:why==='close'?[1,0,2]:why==='excess'?[1,0,1,0]:[1,0,0,0]);await f.run();assert.equal(JSON.stringify(f.t.data),before,why);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),items,why);}
});
test('ledger, identity, battle, bell, day or location changes while confirming forbid contribution',async()=>{
 for(const why of ['raw','cache','player','busy','bell','day','mode','move']){const f=fixture();await start(f);f.answers([1,0,1,0]);f.onForm(title=>{if(!title.includes('食料寄付の確認'))return;if(why==='raw')f.props.set('hakkai:'+f.t.key,'different');if(why==='cache')f.t.data.goods=4;if(why==='player')f.p.id='other';if(why==='busy')f.busy(true);if(why==='bell')f.loaded(false);if(why==='day')f.day(4);if(why==='mode')f.p.getGameMode=()=>GameMode.Creative;if(why==='move')f.p.location.x=50});await f.run();assert.equal(f.p.inv.items[0].amount,12,why);assert.deepEqual(state(f).counts,[0,0],why);}
});
test('concurrent or changing inventory callback rolls back safely without clobbering newer record',async()=>{
 for(const why of ['raw','cache','identity','busy','day']){const f=fixture();await start(f);let once=true;f.onWrite(()=>{if(!once)return;once=false;if(why==='raw')f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:13}));if(why==='cache')f.t.data.goods=13;if(why==='identity')f.p.id='other';if(why==='busy')f.busy(true);if(why==='day')f.day(4)});await give(f,f.p,0,4);assert.equal(f.p.inv.items[0].amount,12,why);assert.deepEqual(state(f).counts,[0,0],why);if(why==='raw')assert.equal(JSON.parse(f.props.get('hakkai:'+f.t.key)).goods,13);}
});
test('save failures and ambiguous competing writes avoid duplicate rewards or unsafe refunds',async()=>{
 for(const why of ['before','after','competing']){const f=fixture();await start(f);if(why==='competing')f.onSave(()=>{f.onSave(()=>{});f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:13}))});else f.fail(why);await give(f,f.p,0,4);assert.equal(f.p.inv.items[0].amount,why==='competing'?8:12,why);assert.ok(f.reports.length);if(why==='competing'){assert.equal(JSON.parse(f.props.get('hakkai:'+f.t.key)).goods,13);assert.ok(f.reports.some(x=>x[0].includes('復旧要確認')))}else assert.deepEqual(state(f).counts,[0,0]);}
});
test('altered inventory slots are never blindly overwritten during a failed contribution',async()=>{
 const f=fixture();await start(f);let once=true;f.onWrite(()=>{if(once){once=false;f.p.inv.items[0]=new Item('minecraft:diamond',1)}});await give(f,f.p,0,4);assert.equal(f.p.inv.items[0].typeId,'minecraft:diamond');assert.deepEqual(state(f).counts,[0,0]);assert.ok(f.reports.length);
});
test('start and abandon ambiguous saves do not invent success or issue refunds',async()=>{
 const f=fixture();f.fail('after');await start(f);assert.equal(state(f).state,'active');assert.ok(!f.notices.some(x=>x.includes('開始しました')));await give(f,f.p,0,2);const before=f.p.inv.items[0].amount;f.fail('after');f.answers([2,0]);await f.run();assert.equal(state(f).state,'abandoned');assert.equal(f.p.inv.items[0].amount,before);assert.ok(!f.notices.some(x=>x.includes('募集を中止しました')));
});
test('bounded memories, independent village stock and no mutation of older recovery project',async()=>{
 const history=Array.from({length:20},(_,day)=>({day,text:'記録',who:''})),project={v:1,battleId:1,outcome:'victory',kind:'farm',state:'active',counts:[2,0,0]},f=fixture({goods:20,warFood:0,warLast:{id:1,outcome:'victory'},lifeHistory:history,lifeRecoveryProject:project}),other=fixture();
 await start(f);for(const [i,n] of [[0,4],[0,2],[1,4],[1,2]])await give(f,f.p,i,n);assert.equal(f.t.data.lifeHistory.length,20);assert.equal(f.t.data.lifeHistory[0].day,1);assert.deepEqual(f.t.data.lifeRecoveryProject,project);assert.equal(other.t.data.warFood,2);assert.equal(state(other),undefined);
});
test('UI exposes a separate relief drive without changing the existing relief and project buttons',()=>{const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(src,/choice===17\)return openReliefDrive/);assert.match(src,/choice===16\)return openVillageRelief/);assert.match(src,/choice===14\)return openRecoveryProject/);});
test('simultaneous volunteers cannot spend twice against the same progress snapshot',async()=>{
 const f=fixture();await start(f);let entered=0,release;const gate=new Promise(r=>release=r);
 f.ctx.form=async(_p,title)=>{if(title==='§b戦後の救護物資持ち寄り')return 1;if(title==='§b持ち寄る食料')return 0;if(title==='§b持ち寄る数')return 1;if(title==='§b食料寄付の確認'){entered++;await gate;return 0}throw Error('unexpected')};
 const a=f.run(f.p),b=f.run(f.friend);await new Promise(resolve=>setImmediate(resolve));assert.equal(entered,2);release();await Promise.all([a,b]);assert.equal(state(f).counts[0],4);assert.equal(f.p.inv.items[0].amount+f.friend.inv.items[0].amount,20);assert.equal(f.t.data.warFood,2);
});
test('final capacity or progress changing during confirmation does not charge the player',async()=>{
 for(const why of ['capacity','progress','war']){const f=fixture();await start(f);await give(f,f.p,0,4);await give(f,f.p,0,2);await give(f,f.p,1,4);const before=f.p.inv.items[1].amount;f.answers([1,1,0,0]);f.onForm(title=>{if(!title.includes('食料寄付の確認'))return;if(why==='capacity')f.save({...f.t.data,warFood:8});if(why==='progress')f.save({...f.t.data,lifeReliefDrive:{...state(f),counts:[6,6],state:'complete'},warFood:4});if(why==='war')f.busy(true)});await f.run();assert.equal(f.p.inv.items[1].amount,before);if(why!=='progress')assert.equal(state(f).state,'active');}
});
test('multiple stacks are consumed exactly and partial native failure rolls back',async()=>{
 for(const fail of [false,true]){const f=fixture();await start(f);f.p.inv.items[0]=new Item('minecraft:bread',2);f.p.inv.items.push(new Item('minecraft:bread',2));let writes=0;if(fail)f.onWrite(()=>{if(++writes===2)throw Error('after second slot')});await give(f,f.p,0,4);if(fail){assert.equal(f.p.inv.items[0].amount,2);assert.equal(f.p.inv.items.at(-1).amount,2);assert.deepEqual(state(f).counts,[0,0]);}else{assert.equal(f.p.inv.items[0],undefined);assert.equal(f.p.inv.items.at(-1),undefined);assert.deepEqual(state(f).counts,[4,0]);}}
});
test('actual war menu routes the drive to the same shared town',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),f=fixture(),calls=[];
 const code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));const c={world:f.world,villageWar:{recover:()=>true,status:()=>undefined,damageCount:()=>0},townRecord:f.ctx.read,freshWarTown:f.ctx.read,townSave:f.ctx.save,space:f.ctx.space,seasonDay:f.ctx.day,notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,form:async()=>17,openReliefDrive:(_p,t,ctx)=>calls.push({t,ctx})};vm.createContext(c);vm.runInContext(code,c);await c.townWarMenu(f.p,f.t);assert.equal(calls.length,1);assert.equal(calls[0].t,f.t);assert.equal(calls[0].ctx.read,f.ctx.read);
});
async function giveBoth(f,p=f.p){f.answers([4,0]);await f.run(p)}
test('mixed relief donation uses both actual foods and skips a completed ingredient',async()=>{
 const f=fixture();await start(f);await giveBoth(f);assert.deepEqual(state(f).counts,[2,2]);assert.equal(f.p.inv.items[0].amount,10);assert.equal(f.p.inv.items[1].amount,10);assert.match(f.pages.at(-1).body,/非原子的/);await give(f,f.friend,0,4);const before=f.p.inv.items.map(x=>x.amount);await giveBoth(f);assert.deepEqual(state(f).counts,[6,4]);assert.equal(f.p.inv.items[0].amount,before[0]);assert.equal(f.p.inv.items[1].amount,before[1]-2);assert.doesNotMatch(f.pages.at(-1).body,/パン：2個/);
});
test('mixed relief set completes once, checks food capacity, and does not spend partial amounts',async()=>{
 const f=fixture({goods:20,warFood:8,warLast:{id:1,outcome:'victory'}});await start(f);await giveBoth(f);await giveBoth(f);const old=JSON.stringify(f.t.data),items=f.p.inv.items.map(x=>x.amount);await giveBoth(f);assert.equal(JSON.stringify(f.t.data),old);assert.deepEqual(f.p.inv.items.map(x=>x.amount),items);assert.match(f.notices.at(-1),/空き/);f.save({...f.t.data,warFood:7});await giveBoth(f);assert.deepEqual(state(f).counts,[6,6]);assert.equal(state(f).state,'complete');assert.equal(f.t.data.warFood,9);assert.match(f.t.data.lifeHistory.at(-1).text,/救護物資\+2/);await giveBoth(f);assert.equal(f.t.data.warFood,9);
 for(const i of [0,1]){const g=fixture();await start(g);g.p.inv.items[i]=new Item(RELIEF_DRIVE_ITEMS[i].id,1);const before=g.p.inv.items.map(x=>x.amount),raw=JSON.stringify(g.t.data);await giveBoth(g);assert.deepEqual(g.p.inv.items.map(x=>x.amount),before);assert.equal(JSON.stringify(g.t.data),raw);assert.match(g.notices.at(-1),/足りません/);}
});
test('mixed relief set refuses stale ledger, day, identity, location, battle or inventory changes',async()=>{
 for(const why of ['cancel','raw','cache','identity','move','dimension','busy','loaded','day','mode','progress','capacity']){const f=fixture();await start(f);if(why==='capacity')f.save({...f.t.data,lifeReliefDrive:{...state(f),counts:[4,4]}});const before=f.p.inv.items.map(x=>x.amount);f.answers(why==='cancel'?[4,1]:[4,0]);f.onForm(title=>{if(!title.includes('必要な食料を2個ずつ寄付'))return;if(why==='raw')f.props.set('hakkai:'+f.t.key,'other');if(why==='cache')f.t.data.goods=3;if(why==='identity')f.p.id='new';if(why==='move')f.p.location.x=50;if(why==='dimension')f.p.dimension={id:'other'};if(why==='busy')f.busy(true);if(why==='loaded')f.loaded(false);if(why==='day')f.day(4);if(why==='mode')f.p.getGameMode=()=>GameMode.Creative;if(why==='progress')f.save({...f.t.data,lifeReliefDrive:{...state(f),counts:[2,0]}});if(why==='capacity')f.save({...f.t.data,warFood:9})});await f.run();assert.deepEqual(f.p.inv.items.map(x=>x.amount),before,why);assert.equal(state(f).state,'active',why);}
});
test('mixed relief set restores individual slots on write failures, but never clobbers changed slots',async()=>{
 for(const why of ['first','second','changed','record','day']){const f=fixture();await start(f);let writes=0;f.onWrite(()=>{if(++writes!==1&&why!=='second')return;if(why==='first'&&writes===1)throw Error('first');if(why==='second'&&writes===2)throw Error('second');if(why==='changed'&&writes===1)f.p.inv.items[0]=new Item('minecraft:diamond',1);if(why==='record'&&writes===1)f.props.set('hakkai:'+f.t.key,'other');if(why==='day'&&writes===1)f.day(4)});await giveBoth(f);assert.deepEqual(state(f).counts,[0,0],why);assert.equal(f.p.inv.items[0].typeId,why==='changed'?'minecraft:diamond':'minecraft:bread',why);if(why!=='changed')assert.equal(f.p.inv.items[0].amount,12,why);assert.equal(f.p.inv.items[1].amount,12,why);assert.ok(f.reports.length,why);}
});
test('mixed relief set reports uncertain saves without unsafe automatic food refunds',async()=>{
 for(const why of ['before','after','competing']){const f=fixture();await start(f);if(why==='competing')f.onSave(()=>{f.onSave(()=>{});f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:13}))});else f.fail(why);await giveBoth(f);assert.equal(f.p.inv.items[0].amount,why==='competing'?10:12);assert.equal(f.p.inv.items[1].amount,why==='competing'?10:12);if(why==='competing')assert.ok(f.reports.some(x=>x[0].includes('復旧要確認')));else assert.deepEqual(state(f).counts,[0,0]);assert.ok(!f.notices.some(x=>x.includes('持ち寄りました')));}
});
test('two simultaneous mixed relief confirmations can commit only once',async()=>{
 const f=fixture();await start(f);let waiting=0,release;const gate=new Promise(r=>release=r);f.ctx.form=async(_p,title)=>{if(title==='§b戦後の救護物資持ち寄り')return 4;if(title.includes('必要な食料を2個ずつ寄付')){waiting++;await gate;return 0}throw Error('unexpected form')};const a=f.run(f.p),b=f.run(f.friend);await new Promise(r=>setImmediate(r));assert.equal(waiting,2);release();await Promise.all([a,b]);assert.deepEqual(state(f).counts,[2,2]);assert.equal(f.p.inv.items[0].amount+f.friend.inv.items[0].amount,22);assert.equal(f.p.inv.items[1].amount+f.friend.inv.items[1].amount,22);assert.equal(f.t.data.warFood,2);
});
test('simultaneous recovery and relief sets share the ledger and do not double-spend overlapping bread',async()=>{
 const {openRecoveryProject}=await import('../addons/hakkai/BehaviorPack/scripts/village_recovery_project.js');const f=fixture();await start(f);f.save({...f.t.data,lifeRecoveryProject:{v:1,battleId:1,outcome:'victory',kind:'shelter',state:'active',counts:[8,8,2]}});
 let waiting=0,release;const gate=new Promise(r=>release=r);const form=async(_p,title)=>{if(title==='§6村の復興持ち寄り'||title==='§b戦後の救護物資持ち寄り')return 4;if(title.includes('2個ずつ寄付')){waiting++;await gate;return 0}throw Error('unexpected form '+title)};
 const recovery={world:f.world,war:{active:()=>false},form,near:f.ctx.near,townRecord:f.ctx.read,townSave:f.ctx.save,space:f.ctx.space,seasonDay:f.ctx.day,notice:f.ctx.notice,report:f.ctx.report},relief={...f.ctx,form};
 const a=openRecoveryProject(f.p,f.t,recovery),b=openReliefDrive(f.friend,f.t,relief);await new Promise(r=>setImmediate(r));assert.equal(waiting,2);release();await Promise.all([a,b]);
 const complete=f.t.data.lifeRecoveryProject.state==='complete';assert.deepEqual(state(f).counts,complete?[0,0]:[2,2]);assert.equal(f.p.inv.items[0].amount,complete?10:12);assert.equal(f.friend.inv.items[0].amount,complete?12:10);assert.equal(f.friend.inv.items[1].amount,complete?12:10);assert.equal(f.t.data.goods,complete?28:20);assert.equal(f.t.data.warFood,2);
});
