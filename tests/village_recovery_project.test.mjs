import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {openRecoveryProject,readRecoveryProject,RECOVERY_PROJECTS} from '../addons/hakkai/BehaviorPack/scripts/village_recovery_project.js';
import {villageTier} from '../addons/hakkai/BehaviorPack/scripts/village_life.js';
import {withEditionDefaults} from './edition_ctx.mjs';

class Item{constructor(typeId,amount){this.typeId=typeId;this.amount=amount}clone(){return new Item(this.typeId,this.amount)}isStackableWith(other){return this.typeId===other.typeId}}
function fixture(initial={goods:50,warLast:{id:1,outcome:'victory'}}){
 const props=new Map(),pages=[],notices=[],reports=[],key='town:minecraft:overworld:0:80:0';let answers=[],after=()=>{},duringWrite=()=>{},duringSave=()=>{},busy=false,loaded=true,day=2,failSave='';
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded},t={key,d,l:{x:0,y:80,z:0},data:structuredClone(initial)},world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 const makePlayer=id=>({id,name:id,typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,inv:{items:[new Item('minecraft:oak_planks',16),new Item('minecraft:cobblestone',16),new Item('minecraft:bread',8),new Item('minecraft:wheat',16),new Item('minecraft:carrot',16),new Item('minecraft:bone_meal',8),new Item('minecraft:torch',16),new Item('minecraft:glass',8)],get size(){return this.items.length},getItem(i){return this.items[i]?.clone()},setItem(i,v){this.items[i]=v?.clone();duringWrite()}}});
 const p=makePlayer('A'),friend=makePlayer('B');const war={active:()=>busy},townRecord=x=>({...x.data}),townSave=(x,v)=>{if(failSave==='before'){failSave='';throw Error('before write')}props.set('hakkai:'+x.key,JSON.stringify(v));x.data=structuredClone(v);duringSave();if(failSave==='after'){failSave='';throw Error('after write')}};
 const form=async(_p,title,body,rows)=>{pages.push({title,body,rows});after(title);return answers.shift()};
 const ctx={world,war,townRecord,townSave,space:x=>x.inv,seasonDay:()=>day,near:()=>true,form,notice:(_p,s)=>notices.push(s),report:(...x)=>reports.push(x)};
 return {world,props,t,d,p,friend,war,ctx,pages,notices,reports,makePlayer,answers:x=>answers=x,after:x=>after=x,onWrite:x=>duringWrite=x,onSave:x=>duringSave=x,busy:x=>busy=x,loaded:x=>loaded=x,day:x=>day=x,fail:x=>failSave=x,run:(who=p)=>openRecoveryProject(who,t,ctx),save:x=>townSave(t,x)};
}
async function start(f,kind=0){f.answers([0,kind,0]);await f.run();}
async function contribute(f,who,kind,count=4){f.answers([1,kind,count===2?0:1,0]);await f.run(who);}
function progress(f){return readRecoveryProject(f.t.data);}
test('each project defines distinct bounded goals and rejects corrupted or inconsistent records',()=>{
 assert.equal(RECOVERY_PROJECTS.length,3);assert.equal(new Set(RECOVERY_PROJECTS.map(x=>x.id)).size,3);for(const p of RECOVERY_PROJECTS)assert.deepEqual(p.items.map(i=>i.goal),[8,8,4]);
 const good={v:1,battleId:5,outcome:'defeat',kind:'farm',state:'active',counts:[2,0,4]};assert.deepEqual(readRecoveryProject({lifeRecoveryProject:good}),good);
 for(const bad of [null,{...good,battleId:0},{...good,v:2},{...good,kind:'fake'},{...good,outcome:'interrupted'},{...good,counts:[1,0,0]},{...good,counts:[10,0,0]},{...good,state:'complete'},{...good,counts:[8,8,4]}])assert.throws(()=>readRecoveryProject({lifeRecoveryProject:bad}));
 assert.equal(readRecoveryProject({}),undefined);
});
test('friends complete a shared project using actual resources and receive one village result, not items',async()=>{
 const f=fixture();await start(f);assert.deepEqual(progress(f).counts,[0,0,0]);assert.equal(f.t.data.goods,50);
 await contribute(f,f.p,0);await contribute(f,f.friend,0);await contribute(f,f.p,1);await contribute(f,f.friend,1);await contribute(f,f.p,2);
 assert.equal(progress(f).state,'complete');assert.deepEqual(progress(f).counts,[8,8,4]);assert.equal(f.t.data.goods,58);assert.equal(f.t.data.lifeRecoveries,1);assert.equal(f.t.data.lifeHistory.length,1);assert.match(f.t.data.lifeHistory[0].text,/住まいの備え/);assert.equal(f.p.inv.items[0].amount,12);assert.equal(f.friend.inv.items[0].amount,12);assert.equal(f.p.inv.items[2].amount,4);assert.equal(villageTier(f.t.data,0).points,1);
 const before=JSON.stringify(f.t.data),items=f.p.inv.items.map(x=>x?.amount);await contribute(f,f.p,2);assert.equal(JSON.stringify(f.t.data),before);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),items);
 f.answers([0]);await f.run();assert.equal(JSON.stringify(f.t.data),before,'same battle cannot be rewarded twice');
});
test('every project requires its own actual materials, supports two-item donations and caps stock gain',async()=>{
 for(let type=0;type<3;type++){const f=fixture({goods:197,warLast:{id:9,outcome:'defeat'}});await start(f,type);for(const [slot,qty] of [[0,4],[0,4],[1,4],[1,4],[2,2],[2,2]])await contribute(f,f.p,slot,qty);assert.equal(progress(f).state,'complete');assert.equal(f.t.data.goods,200);assert.equal(f.t.data.lifeRecoveries,1);assert.match(f.notices.at(-1),/備蓄 \+3/);}
});
test('project is once per battle, survives later wars and newer completed wars unlock another',async()=>{
 const f=fixture();await start(f);await contribute(f,f.p,0);f.save({...f.t.data,warLast:{id:2,outcome:'defeat'}});f.answers([0]);await f.run();assert.match(f.notices.at(-1),/進行中/);
 for(const [slot,n] of [[0,4],[1,4],[1,4],[2,4]])await contribute(f,f.p,slot,n);assert.equal(progress(f).battleId,1);assert.equal(progress(f).state,'complete');await start(f,1);assert.equal(progress(f).battleId,2);assert.equal(progress(f).kind,'farm');
});
test('starting requires victory or defeat and refuses active battles and old IDs',async()=>{
 for(const data of [{goods:0},{goods:0,warLast:{id:1,outcome:'interrupted'}},{goods:0,warLast:{id:0,outcome:'victory'}},{goods:0,warLast:{id:1,outcome:'victory'},warBattle:{id:2}}]){const f=fixture(data);const before=JSON.stringify(data);f.answers([0,0,0]);await f.run();assert.equal(JSON.stringify(f.t.data),before);}
 const f=fixture();f.busy(true);f.answers([0,0,0]);await f.run();assert.equal(progress(f),undefined);
});
test('cancel, closed forms, over-contribution and missing items leave records and inventory unchanged',async()=>{
 for(const why of ['cancel','item','tooMuch','closed']){const f=fixture();await start(f);if(why==='tooMuch'){await contribute(f,f.p,2,2)}const before=JSON.stringify(f.t.data),items=f.p.inv.items.map(x=>x?.amount);if(why==='item')f.p.inv.items[0]=undefined;if(why==='cancel')f.answers([1,0,1,1]);else if(why==='closed')f.answers([1,0,2]);else if(why==='tooMuch')f.answers([1,2,1,0]);else f.answers([1,0,1,0]);await f.run();assert.equal(JSON.stringify(f.t.data),before,why);if(why!=='item')assert.deepEqual(f.p.inv.items.map(x=>x?.amount),items,why);}
});
test('form time changes to ledger, identity, location, day or battle cannot spend',async()=>{
 for(const why of ['raw','cache','identity','move','battle','day','unloaded']){const f=fixture();await start(f);const before=f.p.inv.items[0].amount;f.answers([1,0,1,0]);f.after(title=>{if(title!=='§6寄付の確認')return;if(why==='raw')f.props.set('hakkai:'+f.t.key,'changed');if(why==='cache')f.t.data.goods=49;if(why==='identity')f.p.id='other';if(why==='move')f.p.dimension={id:'other'};if(why==='battle')f.busy(true);if(why==='unloaded')f.loaded(false);if(why==='day')f.day(3)});await f.run();
  assert.equal(f.p.inv.items[0].amount,why==='day'?before-4:before,why);if(why!=='day')assert.deepEqual(f.t.data.lifeRecoveryProject.counts,[0,0,0],why);
 }
});
test('inventory callbacks recheck ledger, player, war and day before saving, never clobbering newer state',async()=>{
 for(const why of ['raw','cache','identity','battle','day']){const f=fixture();await start(f);let once=true;f.onWrite(()=>{if(!once)return;once=false;if(why==='raw')f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:42}));if(why==='cache')f.t.data.goods=42;if(why==='identity')f.p.id='other';if(why==='battle')f.busy(true);if(why==='day')f.day(3)});await contribute(f,f.p,0);assert.equal(f.p.inv.items[0].amount,16,why);assert.deepEqual(f.t.data.lifeRecoveryProject.counts,[0,0,0],why);if(why==='raw')assert.equal(JSON.parse(f.props.get('hakkai:'+f.t.key)).goods,42);if(why==='cache')assert.equal(f.t.data.goods,42);}
});
test('writes that fail after mutation are restored, while conflicting later village data is not overwritten',async()=>{
 for(const why of ['before','after','later','move']){const f=fixture();await start(f);const before=structuredClone(f.t.data);if(why==='before'||why==='after')f.fail(why);if(why==='later')f.onSave(()=>{f.onSave(()=>{});f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:41}));});if(why==='move')f.onSave(()=>{f.onSave(()=>{});f.p.dimension={id:'other'};});await contribute(f,f.p,0);assert.equal(f.p.inv.items[0].amount,why==='later'?12:16,why);if(why==='later')assert.equal(JSON.parse(f.props.get('hakkai:'+f.t.key)).goods,41);else assert.deepEqual(f.t.data,before,why);assert.ok(f.reports.length,why);}
});
test('new UI routes exist without shifting previous village-life or war indexes',()=>{const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(src,/if\(ix===7\)return openRecoveryProject/);assert.match(src,/if\(choice===14\)return openRecoveryProject/);assert.match(src,/if\(choice===13\)return restoreDefenseBatch/);});

test('donations may draw from multiple stacks, and altered slots are not blindly overwritten',async()=>{
 const f=fixture();await start(f);f.p.inv.items[0]=new Item('minecraft:oak_planks',2);f.p.inv.items.push(new Item('minecraft:oak_planks',2));await contribute(f,f.p,0);assert.equal(f.p.inv.items[0],undefined);assert.equal(f.p.inv.items.at(-1),undefined);assert.equal(progress(f).counts[0],4);
 const g=fixture();await start(g);let once=true;g.onWrite(()=>{if(once){once=false;g.p.inv.items[0]=new Item('minecraft:diamond',1);}});await contribute(g,g.p,0);assert.equal(g.p.inv.items[0].typeId,'minecraft:diamond');assert.equal(g.p.inv.items[0].amount,1);assert.equal(progress(g).counts[0],0);assert.ok(g.reports.some(([s])=>s.includes('復旧')));
});
test('an unconfirmed ledger rollback never refunds materials and reports the uncertain state',async()=>{
 const f=fixture();await start(f);let writes=0;f.onSave(()=>{writes++;if(writes===1)f.p.dimension={id:'other'};if(writes===2)throw Error('after attempted recovery')});await contribute(f,f.p,0);
 assert.equal(f.p.inv.items[0].amount,12);assert.deepEqual(progress(f).counts,[0,0,0]);assert.ok(f.reports.some(([s])=>s.includes('復旧要確認')));assert.match(f.notices.at(-1),/確認/);
});
test('starting failures and invalid or creative players do not spend materials or invent success',async()=>{
 for(const why of ['before','after','creative','spectator','bad']){const f=fixture(why==='bad'?{goods:10,warLast:{id:1,outcome:'victory'},lifeRecoveryProject:'bad'}:undefined);if(why==='before'||why==='after')f.fail(why);if(why==='creative')f.p.getGameMode=()=>GameMode.Creative;if(why==='spectator')f.p.getGameMode=()=>GameMode.Spectator;const before=f.p.inv.items.map(x=>x?.amount);await start(f);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before,why);if(why==='after')assert.equal(progress(f).state,'active','ambiguous start is not automatically undone');else if(why!=='bad')assert.equal(progress(f),undefined);assert.ok(!f.notices.some(x=>x.includes('開始しました')),why);}
});
test('actual village-life and war menu handlers open the same shared project',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 {const f=fixture(),calls=[];const code=src.slice(src.indexOf('async function villageLifeMenu('),src.indexOf('async function villageRepairMenu('));const c={world:f.world,villageWar:f.war,townRecord:f.ctx.townRecord,townSave:f.ctx.townSave,space:f.ctx.space,seasonDay:f.ctx.seasonDay,notice:()=>{},report:()=>{},lifeNear:()=>true,lifeRealm:()=>0,lifeBuildings:()=>0,villageTier:()=>({name:'村',structures:0,points:0}),seasonAt:()=>({year:1,name:'春',dayInSeason:1}),festivalAt:()=>({title:'祭り',open:false}),requestStatus:()=>({}),form:async()=>7,openRecoveryProject:(_p,t)=>calls.push(t)};vm.createContext(withEditionDefaults(c));vm.runInContext(code,c);await c.villageLifeMenu(f.p,f.t);assert.equal(calls[0],f.t);}
 {const f=fixture(),calls=[];f.d.getBlock=()=>({typeId:'minecraft:bell'});const code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));const c={world:f.world,villageWar:{recover:()=>true,status:()=>undefined,damageCount:()=>0},townRecord:f.ctx.townRecord,townSave:f.ctx.townSave,space:f.ctx.space,seasonDay:f.ctx.seasonDay,notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,form:async()=>14,openRecoveryProject:(_p,t)=>calls.push(t)};vm.createContext(withEditionDefaults(c));vm.runInContext(code,c);await c.townWarMenu(f.p,f.t);assert.equal(calls[0],f.t);}
});

test('a multi-slot inventory failure restores already-consumed slots without recording progress',async()=>{
 const f=fixture();await start(f);f.p.inv.items[0]=new Item('minecraft:oak_planks',2);f.p.inv.items.push(new Item('minecraft:oak_planks',2));let writes=0;f.onWrite(()=>{writes++;if(writes===2)throw Error('after second write')});await contribute(f,f.p,0);assert.equal(f.p.inv.items[0].amount,2);assert.equal(f.p.inv.items.at(-1).amount,2);assert.deepEqual(progress(f).counts,[0,0,0]);assert.ok(f.reports.length);
});
test('another volunteer completing a stage invalidates an older open confirmation',async()=>{
 const f=fixture();await start(f);let nested=false;f.answers([1,0,1,0]);f.after(title=>{if(title==='§6寄付の確認'&&!nested){nested=true;const data=f.t.data,pr=readRecoveryProject(data);f.save({...data,lifeRecoveryProject:{...pr,counts:[4,0,0]}});}});await f.run();assert.equal(f.p.inv.items[0].amount,16);assert.deepEqual(progress(f).counts,[4,0,0]);assert.match(f.notices.at(-1),/変わり/);
});

test('abandonment requires confirmation, forfeits contributed items and cannot reuse the same battle',async()=>{
 const f=fixture();await start(f);await contribute(f,f.p,0);const amounts=f.p.inv.items.map(x=>x?.amount);f.answers([3,1]);await f.run();assert.equal(progress(f).state,'active');assert.deepEqual(f.p.inv.items.map(x=>x?.amount),amounts);
 f.answers([3,0]);await f.run();assert.equal(progress(f).state,'abandoned');assert.deepEqual(progress(f).counts,[4,0,0]);assert.equal(f.t.data.goods,50);assert.equal(f.t.data.lifeRecoveries,undefined);assert.match(f.t.data.lifeHistory.at(-1).text,/中止/);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),amounts);
 f.answers([0]);await f.run();assert.equal(progress(f).state,'abandoned');f.save({...f.t.data,warLast:{id:2,outcome:'defeat'}});await start(f,2);assert.equal(progress(f).state,'active');assert.equal(progress(f).battleId,2);assert.equal(progress(f).kind,'lighting');
});
test('abandonment rejects stale confirmations and never overwrites newer contributions',async()=>{
 for(const why of ['ledger','battle','player']){const f=fixture();await start(f);f.answers([3,0]);f.after(title=>{if(title!=='§c復興事業を中止？')return;if(why==='ledger'){const pr=progress(f);f.save({...f.t.data,lifeRecoveryProject:{...pr,counts:[4,0,0]}})}if(why==='battle')f.busy(true);if(why==='player')f.p.id='other'});await f.run();assert.equal(progress(f).state,'active',why);if(why==='ledger')assert.deepEqual(progress(f).counts,[4,0,0]);}
});

test('ambiguous cache changes after saving avoid an automatic material refund',async()=>{
 const f=fixture();await start(f);f.onSave(()=>{f.onSave(()=>{});f.t.data.goods=33});await contribute(f,f.p,0);assert.equal(f.p.inv.items[0].amount,12);assert.equal(f.t.data.goods,33);assert.equal(JSON.parse(f.props.get('hakkai:'+f.t.key)).lifeRecoveryProject.counts[0],4);assert.ok(f.reports.some(([s])=>s.includes('復旧要確認')));
});
test('completion preserves the existing bounded memory history rather than making unbounded records',async()=>{
 const history=Array.from({length:20},(_,i)=>({day:i,text:'記録',who:''})),f=fixture({goods:10,warLast:{id:1,outcome:'victory'},lifeHistory:history});await start(f);for(const slot of [0,0,1,1,2])await contribute(f,f.p,slot);assert.equal(f.t.data.lifeHistory.length,20);assert.equal(f.t.data.lifeHistory[0].day,1);assert.match(f.t.data.lifeHistory.at(-1).text,/完了/);
});
async function giveSet(f,who=f.p){f.answers([4,0]);await f.run(who)}
test('mixed set donates two per unfinished material for all three project types',async()=>{
 for(let type=0;type<3;type++){const f=fixture();await start(f,type);const before=f.p.inv.items.map(x=>x?.amount),p=RECOVERY_PROJECTS[type];await giveSet(f);assert.deepEqual(progress(f).counts,[2,2,2],p.id);assert.equal(f.t.data.goods,50);assert.equal(f.t.data.lifeRecoveries,undefined);for(const item of p.items){const i=f.p.inv.items.findIndex(x=>x?.typeId===item.id);assert.equal(f.p.inv.items[i].amount,before[i]-2)}const confirm=f.pages.at(-1);assert.match(confirm.title,/各材料を2個ずつ/);for(const item of p.items)assert.ok(confirm.body.includes(item.name));assert.match(confirm.body,/非原子的/);}
});
test('mixed set skips completed items and can complete once with the normal capped shared bonus',async()=>{
 const f=fixture({goods:197,warLast:{id:1,outcome:'victory'}});await start(f);f.save({...f.t.data,lifeRecoveryProject:{...progress(f),counts:[8,6,2]}});const items=f.p.inv.items.map(x=>x?.amount);await giveSet(f);assert.deepEqual(progress(f).counts,[8,8,4]);assert.equal(progress(f).state,'complete');assert.equal(f.t.data.goods,200);assert.equal(f.t.data.lifeRecoveries,1);assert.equal(f.p.inv.items[0].amount,items[0]);assert.equal(f.p.inv.items[1].amount,items[1]-2);assert.equal(f.p.inv.items[2].amount,items[2]-2);assert.doesNotMatch(f.pages.at(-1).body,/オークの板材/);assert.match(f.pages.at(-1).body,/完了/);assert.match(f.notices.at(-1),/備蓄 \+3/);const raw=JSON.stringify(f.t.data);await giveSet(f);assert.equal(JSON.stringify(f.t.data),raw);assert.equal(f.t.data.lifeRecoveries,1);
});
test('mixed set accepts multiple stacks and never donates a partial set on missing materials',async()=>{
 const f=fixture();await start(f);f.p.inv.items[0]=new Item('minecraft:oak_planks',1);f.p.inv.items.push(new Item('minecraft:oak_planks',1));await giveSet(f);assert.equal(f.p.inv.items[0],undefined);assert.equal(f.p.inv.items.at(-1),undefined);assert.deepEqual(progress(f).counts,[2,2,2]);
 for(const i of [0,1,2]){const g=fixture();await start(g);g.p.inv.items[i]=new Item(RECOVERY_PROJECTS[0].items[i].id,1);const data=JSON.stringify(g.t.data),items=g.p.inv.items.map(x=>[x?.typeId,x?.amount]);await giveSet(g);assert.equal(JSON.stringify(g.t.data),data);assert.deepEqual(g.p.inv.items.map(x=>[x?.typeId,x?.amount]),items);assert.match(g.notices.at(-1),/足りません/);}
});
test('mixed set cancellation, invalid project and stale forms never spend',async()=>{
 for(const why of ['close','cancel','raw','cache','identity','mode','move','battle','unloaded','progress']){const f=fixture();await start(f);if(why==='move')f.ctx.near=()=>f.p.location.x<24;const before=f.p.inv.items.map(x=>x?.amount);f.answers(why==='close'?[4,undefined]:why==='cancel'?[4,1]:[4,0]);f.after(title=>{if(!title.includes('各材料を2個ずつ寄付'))return;if(why==='raw')f.props.set('hakkai:'+f.t.key,'stale');if(why==='cache')f.t.data.goods=44;if(why==='identity')f.p.id='new';if(why==='mode')f.p.getGameMode=()=>GameMode.Creative;if(why==='move')f.p.location={x:100,y:80,z:0};if(why==='battle')f.busy(true);if(why==='unloaded')f.loaded(false);if(why==='progress')f.save({...f.t.data,lifeRecoveryProject:{...progress(f),counts:[2,0,0]}})});await f.run();assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before,why);if(why==='progress')assert.deepEqual(progress(f).counts,[2,0,0]);else assert.deepEqual(progress(f).counts,[0,0,0]);}
 for(const state of ['missing','complete','abandoned']){const f=fixture();if(state!=='missing'){await start(f);f.save({...f.t.data,lifeRecoveryProject:{...progress(f),state,counts:state==='complete'?[8,8,4]:[0,0,0]}})}const before=f.p.inv.items.map(x=>x?.amount),old=JSON.stringify(f.t.data);await giveSet(f);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before);assert.equal(JSON.stringify(f.t.data),old);}
});
test('mixed set rolls back all already touched material types after native slot failure',async()=>{
 for(const failAt of [1,2,3]){const f=fixture();await start(f);const before=f.p.inv.items.map(x=>x?.amount),data=JSON.stringify(f.t.data);let writes=0;f.onWrite(()=>{if(++writes===failAt)throw Error('after slot mutation')});await giveSet(f);assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before,`slot ${failAt}`);assert.equal(JSON.stringify(f.t.data),data);assert.ok(f.reports.length);}
});
test('mixed set rechecks context and every changed slot while handling interference',async()=>{
 for(const why of ['ledger','identity','battle','day','slot']){const f=fixture();await start(f);let writes=0;f.onWrite(()=>{if(++writes!==1)return;if(why==='ledger')f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:42}));if(why==='identity')f.p.id='other';if(why==='battle')f.busy(true);if(why==='day')f.day(3);if(why==='slot')f.p.inv.items[0]=new Item('minecraft:diamond',1)});await giveSet(f);assert.deepEqual(progress(f).counts,[0,0,0]);assert.equal(f.p.inv.items[0].typeId,why==='slot'?'minecraft:diamond':'minecraft:oak_planks');if(why!=='slot')assert.equal(f.p.inv.items[0].amount,16);assert.equal(f.p.inv.items[1].amount,16);assert.equal(f.p.inv.items[2].amount,8);assert.ok(f.reports.length,why);}
});
test('mixed set save failure, uncertain competing ledger, and failed rollback use conditional recovery',async()=>{
 for(const why of ['before','after','competing','rollback']){const f=fixture();await start(f);const before=f.p.inv.items.map(x=>x?.amount);if(why==='before'||why==='after')f.fail(why);if(why==='competing')f.onSave(()=>{f.onSave(()=>{});f.props.set('hakkai:'+f.t.key,JSON.stringify({...f.t.data,goods:44}))});if(why==='rollback'){let n=0;f.onSave(()=>{if(++n===1)f.p.dimension={id:'other'};if(n===2)throw Error('rollback uncertain')})}await giveSet(f);if(why==='before'||why==='after'){assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before,why);assert.deepEqual(progress(f).counts,[0,0,0]);}else{for(let i=0;i<3;i++)assert.equal(f.p.inv.items[i].amount,before[i]-2,why);assert.ok(f.reports.some(([s])=>s.includes('復旧要確認')),why);}assert.ok(!f.notices.some(x=>x.includes('持ち寄りました')),why);}
});
test('simultaneous mixed set confirmations spend exactly one contributor against the same progress',async()=>{
 const f=fixture();await start(f);let waiting=0,release;const gate=new Promise(r=>release=r);f.ctx.form=async(_p,title)=>{if(title==='§6村の復興持ち寄り')return 4;if(title.includes('各材料を2個ずつ寄付')){waiting++;await gate;return 0}throw Error('unexpected form')};const a=f.run(f.p),b=f.run(f.friend);await new Promise(r=>setImmediate(r));assert.equal(waiting,2);release();await Promise.all([a,b]);assert.deepEqual(progress(f).counts,[2,2,2]);for(let i=0;i<3;i++)assert.equal(f.p.inv.items[i].amount+f.friend.inv.items[i].amount,[30,30,14][i]);assert.equal(f.notices.filter(x=>x.includes('持ち寄りました')).length,1);
});
test('malformed multi-item helper requests fail closed before writing slots or ledger',async()=>{
 // Direct malformed requests must not write any slot or ledger.
 const {donateRecoveryMaterials}=await import('../addons/hakkai/BehaviorPack/scripts/village_recovery_project.js');
 for(const items of [[],[{id:'a',count:0}],[{id:'a',count:2},{id:'a',count:2}],Array.from({length:4},(_,i)=>({id:`a${i}`,count:1}))]){const f=fixture(),data=structuredClone(f.t.data),c={data,key:f.t.key,raw:undefined},before=f.p.inv.items.map(x=>x?.amount),r=donateRecoveryMaterials({container:f.p.inv,items,c,world:f.world,t:f.t,townRecord:f.ctx.townRecord,townSave:f.ctx.townSave,next:data,verify:()=>true,afterSave:()=>true});assert.equal(r,'error');assert.deepEqual(f.p.inv.items.map(x=>x?.amount),before);assert.deepEqual(f.t.data,data);}
});
test('the original item/count transaction entry remains compatible',async()=>{
 const {donateRecoveryMaterials}=await import('../addons/hakkai/BehaviorPack/scripts/village_recovery_project.js'),f=fixture(),c={data:structuredClone(f.t.data),key:f.t.key,raw:undefined},next={...f.t.data,goods:51};
 const r=donateRecoveryMaterials({container:f.p.inv,item:'minecraft:bread',count:2,c,world:f.world,t:f.t,townRecord:f.ctx.townRecord,townSave:f.ctx.townSave,next,verify:()=>true,afterSave:()=>true});assert.equal(r,'ok');assert.equal(f.p.inv.items[2].amount,6);assert.equal(f.t.data.goods,51);
});
