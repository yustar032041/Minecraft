import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode,Difficulty} from '@minecraft/server';
import {WAR_FACTIONS,warPlan} from '../addons/hakkai/BehaviorPack/scripts/village_war.js';
import {defensePreparationPreview,showDefensePlanning,prepareDefenseBatch,showDefenseDamageSurvey} from '../addons/hakkai/BehaviorPack/scripts/village_defense_preparation.js';
import {villageTransaction} from '../addons/hakkai/BehaviorPack/scripts/village_transaction.js';

function fixture(data={goods:50,warFort:0,warFood:0,warWins:0}){
 const props=new Map(),forms=[],notes=[],reports=[],blocks=new Map();let busy=false,loaded=true,answers=[],after=()=>{},onWrite=()=>{},saveFailure='';
 const pos={x:0,y:80,z:0},key='town:minecraft:overworld:0:80:0',dim={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:q=>blocks.get(`${q.x},${q.y},${q.z}`)??{typeId:q.x===0&&q.y===80&&q.z===0?'minecraft:bell':'minecraft:air',isAir:q.x!==0||q.y!==80||q.z!==0}};
 const town={key,d:dim,l:{...pos},data:{...data}},p={id:'a',typeId:'minecraft:player',isValid:true,dimension:dim,location:{...pos},getGameMode:()=>GameMode.Survival,getDynamicProperty:()=>undefined};
 const item=(amount)=>({typeId:'minecraft:oak_planks',amount,clone(){return item(this.amount)}});let inventory=item(64);
 const container={size:1,getItem:()=>inventory,setItem:(_i,x)=>{inventory=x;onWrite()}};
 const world={gameRules:{mobGriefing:true,doMobSpawning:true},getDifficulty:()=>Difficulty.Normal,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 const townRecord=t=>({...t.data}),townSave=(t,v)=>{if(saveFailure==='before')throw Error('before');t.data={...v};props.set('hakkai:'+key,JSON.stringify(v));if(saveFailure==='after'){saveFailure='';throw Error('after')}};
 const war={active:()=>busy,status:()=>undefined,damageCount:()=>0,damageList:()=>[]};
 const form=async(_p,title,body,rows)=>{forms.push({title,body,rows});after(title);return answers.shift()};
 const ctx={world,war,townRecord,near:()=>p.isValid,form,notice:(_p,s)=>notes.push(s),report:(...x)=>reports.push(x)};
 ctx.trade=(player,t,costs,products,next,playerUpdates,checks)=>villageTransaction({player,town:t,costs,products,next,playerUpdates,space:()=>container,ItemStack:class{},ns:'hakkai:',townRecord,townSave,verify:checks.verify,report:ctx.report})==='ok';
 return {p,town,ctx,world,war,forms,notes,reports,props,blocks,container,amount:()=>inventory?.amount??0,answers:a=>answers=a,after:f=>after=f,onWrite:f=>onWrite=f,busy:x=>busy=x,loaded:x=>loaded=x,saveFailure:x=>saveFailure=x};
}

test('all factions and tiers mirror the real war plan and bounded existing defense rules',()=>{
 for(const faction of Object.keys(WAR_FACTIONS))for(let tier=1;tier<=3;tier++)for(const fort of [0,1,2,3]){
  const d={goods:190,warFort:fort,warFood:2,warWins:3},plan=warPlan(faction,tier),x=defensePreparationPreview(d,faction,tier,45,true);
  assert.deepEqual(x.waves,plan.forces.map(a=>a.length));assert.equal(x.total,plan.forces.flat().length);assert.equal(x.direct,Math.min(48-45,Math.max(3,plan.breakBudget-fort*2)));assert.equal(x.loss,Math.max(5,plan.loss-fort*3));assert.equal(x.reward,10);assert.equal(x.aidWaves,2);
  assert.equal(defensePreparationPreview(d,faction,tier,0,false).direct,0);
 }
 assert.equal(defensePreparationPreview({goods:0},'mixed',2,0,true).unlocked,true);assert.equal(defensePreparationPreview({goods:0},'mixed',3,0,true).unlocked,true);assert.equal(defensePreparationPreview({goods:0,warWins:3},'mixed',3,0,true).unlocked,true);
 for(const data of [{goods:'5'},{goods:201},{goods:5,warFort:4},{goods:5,warFood:-1},{goods:5,warWins:1.5}])assert.throws(()=>defensePreparationPreview(data,'mixed',1,0,true));
 for(const n of [-1,49,1.5])assert.throws(()=>defensePreparationPreview({goods:5},'mixed',1,n,true));
});
test('planning shows safe bounded estimates, never starts battles or changes state',async()=>{
 const f=fixture({goods:50,warFort:2,warFood:3,warWins:0});f.answers([2,1,0]);const before=JSON.stringify(f.town.data);await showDefensePlanning(f.p,f.town,f.ctx);
 assert.equal(f.forms.length,3);const text=f.forms[2].body;assert.match(text,/亡者軍｜難度2/);assert.match(text,/最初から選べます/);assert.doesNotMatch(text,/未解放/);assert.match(text,/第1陣 6体/);assert.match(text,/最大12ブロック/);assert.match(text,/保証しません/);assert.equal(JSON.stringify(f.town.data),before);assert.equal(f.amount(),64);assert.equal(f.props.size,0);
 const g=fixture();g.answers([3,1,0]);await showDefensePlanning(g.p,g.town,g.ctx);assert.match(g.forms[2].body,/この難度の疫禍設定はありません/);
});
test('planning rejects changed records, movement, identity and invalid menu choices',async()=>{
 for(const why of ['raw','data','move','identity','unloaded','cancel','invalid']){const f=fixture();f.answers([why==='cancel'?12:why==='invalid'?99:0,0,0]);f.after(title=>{if(title!=='§6村防衛の作戦予測')return;if(why==='raw')f.props.set('hakkai:'+f.town.key,'updated');if(why==='data')f.town.data.goods++;if(why==='move')f.p.location.x=30;if(why==='identity')f.p.id='other';if(why==='unloaded')f.loaded(false)});await showDefensePlanning(f.p,f.town,f.ctx);assert.equal(f.forms.length,1,why);assert.equal(f.amount(),64);}
});
test('bulk fort and aid use exact old prices and a single transaction',async()=>{
 for(const [index,expected,cost] of [[0,{goods:55,warFort:1,warFood:0},8],[1,{goods:60,warFort:2,warFood:0},16],[2,{goods:65,warFort:3,warFood:0},24],[3,{goods:44,warFort:0,warFood:1},0],[4,{goods:38,warFort:0,warFood:2},0],[5,{goods:32,warFort:0,warFood:3},0]]){
  const f=fixture();f.answers([index,0]);await prepareDefenseBatch(f.p,f.town,f.ctx);for(const [key,value] of Object.entries(expected))assert.equal(f.town.data[key],value,`${index}/${key}`);assert.equal(f.amount(),64-cost);assert.equal(f.forms.length,2);assert.equal(f.notes.length,1);
 }
});
test('caps, shortages, cancellation and failed writes never give partial preparation',async()=>{
 const cases=[{d:{goods:196,warFort:0},choice:0},{d:{goods:10,warFort:2},choice:1},{d:{goods:5,warFood:0},choice:3},{d:{goods:50,warFood:8},choice:4}];
 for(const {d,choice} of cases){const f=fixture(d),before=JSON.stringify(f.town.data);f.answers([choice,0]);await prepareDefenseBatch(f.p,f.town,f.ctx);assert.equal(JSON.stringify(f.town.data),before);assert.equal(f.amount(),64);assert.equal(f.forms.length,1);}
 for(const why of ['cancel','short','before','after']){const f=fixture();const before=JSON.stringify(f.town.data);f.answers([2,why==='cancel'?1:0]);if(why==='short')f.container.setItem(0,{typeId:'minecraft:oak_planks',amount:1,clone(){return {...this}}});if(why==='before'||why==='after')f.saveFailure(why);await prepareDefenseBatch(f.p,f.town,f.ctx);assert.equal(JSON.stringify(f.town.data),before,why);assert.equal(f.amount(),why==='short'?1:64,why);}
});
test('batch confirmation and inventory writes revalidate player, ledger and concurrent combat',async()=>{
 for(const why of ['data','raw','move','identity','unloaded','combat','during-write','during-write-combat']){const f=fixture(),before=f.amount();f.answers([0,0]);f.after(title=>{if(title!=='§bまとめ準備の確認')return;if(why==='data')f.town.data.goods=49;if(why==='raw')f.props.set('hakkai:'+f.town.key,'other');if(why==='move')f.p.location.x=50;if(why==='identity')f.p.id='other';if(why==='unloaded')f.loaded(false);if(why==='combat')f.busy(true)});if(why==='during-write')f.onWrite(()=>{f.onWrite(()=>{});f.town.data.goods=49});if(why==='during-write-combat')f.onWrite(()=>{f.onWrite(()=>{});f.busy(true)});
  await prepareDefenseBatch(f.p,f.town,f.ctx);assert.equal(f.amount(),before,why);assert.equal(f.town.data.warFort,0,why);assert.equal(f.town.data.goods,['data','during-write'].includes(why)?49:50,why);
 }
});
test('repair survey classifies only current candidates without modifying terrain or claims of safety',async()=>{
 const f=fixture(),entries=[{x:2,y:80,z:0,type:'minecraft:oak_planks'},{x:3,y:80,z:0,type:'minecraft:oak_planks'},{x:4,y:80,z:0,type:'minecraft:stone_bricks'}];f.war.damageList=()=>entries;f.blocks.set('3,80,0',{isAir:false});const load=f.town.d.isChunkLoaded;f.town.d.isChunkLoaded=p=>p.x===4?false:load(p);await showDefenseDamageSurvey(f.p,f.town,f.ctx);assert.equal(f.forms.length,1);assert.match(f.forms[0].body,/空き 1｜埋まり 1｜未読込・不明 1/);assert.match(f.forms[0].body,/oak_planks：2/);assert.match(f.forms[0].body,/建物全体は調査しません/);assert.equal(f.props.size,0);assert.equal(f.amount(),64);
});
test('all entry points are exposed after existing stable menu choices',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');for(const text of ['if(choice===10)return showDefensePlanning','if(choice===11)return prepareDefenseBatch','if(choice===12)return showDefenseDamageSurvey'])assert.ok(src.includes(text),text);
});

test('the real village war menu routes all three new actions without changing old indexes',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));
 for(const [choice,name] of [[10,'planning'],[11,'batch'],[12,'survey'],[13,'recovery']]){
  const f=fixture(),calls=[];const c={world:f.world,townRecord:f.ctx.townRecord,villageWar:{recover:()=>true,status:()=>undefined,active:()=>false,damageCount:()=>0},form:async()=>choice,notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:()=>false,space:()=>f.container,showDefensePlanning:()=>calls.push('planning'),prepareDefenseBatch:()=>calls.push('batch'),showDefenseDamageSurvey:()=>calls.push('survey'),restoreDefenseBatch:()=>calls.push('recovery')};vm.createContext(c);vm.runInContext(code,c);await c.townWarMenu(f.p,f.town);assert.deepEqual(calls,[name]);
 }
});
test('spectators, creative players, missing bell and corrupt fields cannot spend shared resources',async()=>{
 for(const why of ['spectator','creative','bell','corrupt']){const f=fixture(why==='corrupt'?{goods:50,warFort:'bad'}:undefined);if(why==='spectator')f.p.getGameMode=()=>GameMode.Spectator;if(why==='creative')f.p.getGameMode=()=>GameMode.Creative;if(why==='bell')f.blocks.set('0,80,0',{typeId:'minecraft:air',isAir:true});const before=JSON.stringify(f.town.data);f.answers([0,0]);await prepareDefenseBatch(f.p,f.town,f.ctx);assert.equal(f.forms.length,0,why);assert.equal(f.amount(),64,why);assert.equal(JSON.stringify(f.town.data),before,why);assert.ok(f.notes.length,why);}
});
test('survey aborts on changed record during inspection and treats block API errors as unknown',async()=>{
 for(const why of ['changed','throws']){const f=fixture();f.war.damageList=()=>[{x:2,y:80,z:0,type:'minecraft:oak_planks'}];const original=f.town.d.getBlock;f.town.d.getBlock=p=>{if(p.x===2){if(why==='changed'){f.town.data.goods=49;return {isAir:true}}throw Error('unloaded');}return original(p)};await showDefenseDamageSurvey(f.p,f.town,f.ctx);if(why==='changed')assert.equal(f.forms.length,0);else{assert.equal(f.forms.length,1);assert.match(f.forms[0].body,/未読込・不明 1/);}assert.equal(f.amount(),64);}
});

test('the original one-step defense donation also rechecks state after inventory writes',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));
 for(const why of ['ok','ledger','position','combat','identity']){const f=fixture();let granted=false,accepted;const ctx={world:f.world,townRecord:f.ctx.townRecord,villageWar:{recover:()=>true,status:()=>undefined,active:()=>why==='combat'&&granted,damageCount:()=>0},form:async()=>1,notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:(_p,_t,_cost,_product,_next,_updates,{verify})=>{granted=true;if(why==='ledger')f.props.set('hakkai:'+f.town.key,'changed');if(why==='position')f.p.location.x=30;if(why==='identity')f.p.id='other';accepted=verify();return accepted}};vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.townWarMenu(f.p,f.town);assert.ok(granted);assert.equal(accepted,why==='ok',why);
 }
});
