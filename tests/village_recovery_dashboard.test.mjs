import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {openRecoveryDashboard,recoveryDashboardText} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_recovery_dashboard.js';
const project={v:1,battleId:1,outcome:'victory',kind:'farm',state:'active',counts:[4,8,0]};
const drive={v:1,battleId:1,outcome:'victory',state:'active',counts:[6,4]};
const facility={state:'pending',battleId:1,index:4,total:42,residentUsed:1,residentLimit:2,nearbyVillagers:4,repairPending:4,issues:[{code:'monster'},{code:'unloaded'}]};
function fixture(data={goods:25,warFood:8,warLast:{id:2,outcome:'defeat',losses:3},lifeRecoveryProject:project,lifeReliefDrive:drive}){
 let loaded=true,bell='minecraft:bell',isNear=true,active=false,choice=5,onForm=()=>{};
 const props=new Map(),world={getDynamicProperty:k=>props.get(k)},d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:bell})};
 const t={key:'town1',d,l:{x:0,y:70,z:0},data:structuredClone(data)},p={id:'a',isValid:true,typeId:'minecraft:player',dimension:d,location:{x:10,y:70,z:0}};
 props.set('hakkai:'+t.key,JSON.stringify(t.data));const pages=[],calls=[],notices=[],reports=[];
 const ctx={world,read:t=>t.data,near:()=>isNear,inspect:()=>structuredClone(facility),damageCount:()=>3,busy:()=>active,form:async(_p,title,body,rows)=>{pages.push({title,body,rows});onForm();return choice},open:(...args)=>calls.push(args),notice:(_p,s)=>notices.push(s),report:(...args)=>reports.push(args)};
 return {p,t,world,props,ctx,pages,calls,notices,reports,choice:x=>choice=x,onForm:x=>onForm=x,loaded:x=>loaded=x,bell:x=>bell=x,near:x=>isNear=x,busy:x=>active=x,run:()=>openRecoveryDashboard(p,t,ctx)};
}
test('summary shows independent historical projects, missing amounts, facility and aid cap without conflating battles',()=>{
 const text=recoveryDashboardText({goods:25,warFood:8,warLast:{id:2,outcome:'defeat',losses:3},lifeRecoveryProject:project,lifeReliefDrive:drive},facility,3,false);
 for(const expected of ['#2 敗北','被害 3人','備蓄 25/200','救護物資 8/9','修復候補 3件','#1 畑と食卓の備え','小麦 4/8（残4）','ニンジン 8/8（残0）','骨粉 0/4（残4）','建設 4/42','住人受入 1/2','読込中の村人：4人','手入れ予約を要確認','近くに敵対生物','未読込','パン 6/6（残0）','空き2','安全の保証ではありません','小麦 残4個（復興4）','骨粉 残4個（復興4）','ニンジン 残2個（救護2）'])assert.ok(text.includes(expected),expected);
});
test('empty and invalid records are labeled unknown rather than repaired, reset or falsely available',()=>{
 const text=recoveryDashboardText({goods:-1,warFood:10,warLast:{id:-1},lifeRecoveryProject:{},lifeReliefDrive:{}},{state:'error'},-2,true);
 assert.match(text,/備蓄 不明/);assert.match(text,/救護物資 不明/);assert.match(text,/修復候補 不明/);assert.match(text,/戦闘または戦争処理中/);assert.equal((text.match(/記録を確認できません/g)||[]).length,3);assert.match(text,/点検できません/);
 const empty=recoveryDashboardText({goods:0}, {state:'missing'},0,false);assert.match(empty,/まだ記録なし/);assert.match(empty,/未開始/);assert.match(empty,/未登録/);
});
test('all project and relief states show actual numbers with no last-donation warning after completion or abandonment',()=>{
 for(const state of ['active','complete','abandoned']){
  const p={...project,state,counts:state==='complete'?[8,8,4]:[4,8,0]},r={...drive,state,counts:state==='complete'?[6,6]:[6,4]},text=recoveryDashboardText({goods:5,warFood:8,lifeRecoveryProject:p,lifeReliefDrive:r}, {state:'missing'},0,false);
  assert.ok(text.includes({active:'進行中',complete:'完了',abandoned:'中止'}[state]));assert.equal(text.includes('最後の寄付には'),state==='active');
 }
});
test('opening and closing dashboard performs no world, inventory or ledger writes',async()=>{
 const f=fixture(),before=JSON.stringify(f.t.data),raw=f.props.get('hakkai:town1');await f.run();assert.equal(f.pages.length,1);assert.equal(f.pages[0].rows.length,7);assert.equal(f.calls.length,0);assert.equal(JSON.stringify(f.t.data),before);assert.equal(f.props.get('hakkai:town1'),raw);assert.equal(f.p.inv,undefined);
});
test('five destinations receive same player and village only after a valid selection',async()=>{
 for(const i of [0,1,2,3,4,6]){const f=fixture();f.choice(i);await f.run();assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],i);assert.equal(f.calls[0][1],f.p);assert.equal(f.calls[0][2],f.t);}
 for(const i of [undefined,-1,5,7,1.5,'0']){const f=fixture();f.choice(i);await f.run();assert.equal(f.calls.length,0);}
});
test('identity, distance, dimension, bell, snapshot or raw changes after display refuse navigation',async()=>{
 for(const why of ['id','invalid','type','distance','dimension','town','key','position','raw','cache','near','bell','loaded']){
  const f=fixture();f.choice(0);f.onForm(()=>{switch(why){case'id':f.p.id='b';break;case'invalid':f.p.isValid=false;break;case'type':f.p.typeId='minecraft:cow';break;case'distance':f.p.location.x=24;break;case'dimension':f.p.dimension={id:'minecraft:the_nether'};break;case'town':f.t.d={...f.t.d};break;case'key':f.t.key='town2';break;case'position':f.t.l.x=1;break;case'raw':f.props.set('hakkai:town1','changed');break;case'cache':f.t.data.goods=2;break;case'near':f.near(false);break;case'bell':f.bell('minecraft:air');break;case'loaded':f.loaded(false);break;}});await f.run();assert.equal(f.calls.length,0,why);assert.match(f.notices.at(-1),/変わりました/,why);
 }
});
test('before display: stale or invalid context never opens the page',async()=>{
 for(const why of ['badplayer','near','loaded','bell','distance','raw']){const f=fixture();if(why==='badplayer')f.p.isValid=false;if(why==='near')f.near(false);if(why==='loaded')f.loaded(false);if(why==='bell')f.bell('minecraft:air');if(why==='distance')f.p.location.x=30;if(why==='raw'){let first=true;f.ctx.read=t=>{if(first){first=false;f.props.set('hakkai:town1','new')}return t.data}}await f.run();assert.equal(f.pages.length,0,why);assert.equal(f.calls.length,0,why);}
});
test('errors in inspection, damage count and combat status produce cautious summary',async()=>{
 const f=fixture();f.ctx.inspect=()=>{throw Error('inspect')};f.ctx.damageCount=()=>{throw Error('damage')};f.ctx.busy=()=>{throw Error('battle')};await f.run();assert.match(f.pages[0].body,/点検できません/);assert.match(f.pages[0].body,/修復候補 不明/);assert.match(f.pages[0].body,/戦闘または戦争処理中/);assert.equal(f.reports.length,3);
});
test('stale changes during inspection are rejected before rendering',async()=>{
 const f=fixture();f.ctx.inspect=()=>{f.t.data.goods=4;return {state:'missing'}};await f.run();assert.equal(f.pages.length,0);assert.match(f.notices.at(-1),/変わりました/);
});
test('destination errors are reported and no success is invented',async()=>{const f=fixture();f.choice(0);f.ctx.open=()=>{throw Error('ui')};await f.run();assert.equal(f.reports.length,1);assert.match(f.notices.at(-1),/確認できません/);});
test('the real war menu routes all dashboard shortcuts to their corresponding existing UI',async()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));
 for(let i=0;i<5;i++){
  const f=fixture(),calls=[],c={world:f.world,ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,villageWar:{recover:()=>true,status:()=>undefined,damageCount:()=>3},townRecord:f.ctx.read,freshWarTown:f.ctx.read,form:async()=>18,notice:()=>{},report:()=>{},recoveryBuild:{inspect:()=>facility},openRecoveryDashboard:async(p,t,ctx)=>{assert.equal(t,f.t);await ctx.open(i,p,t)},townSave:()=>{},space:()=>{},seasonDay:()=>0,openRecoveryProject:(p,t,ctx)=>calls.push(['project',p,t,ctx]),recoveryBuildMenu:(p,t)=>calls.push(['facility',p,t]),openVillageRelief:(p,t)=>calls.push(['relief',p,t]),openReliefDrive:(p,t)=>calls.push(['drive',p,t]),showDefenseDamageSurvey:(p,t)=>calls.push(['damage',p,t])};vm.createContext(c);vm.runInContext(code,c);await c.townWarMenu(f.p,f.t);assert.equal(calls.length,1);assert.equal(calls[0][0],['project','facility','relief','drive','damage'][i]);assert.equal(calls[0][1],f.p);assert.equal(calls[0][2],f.t);if(i===0)assert.equal(calls[0][3].townRecord,f.ctx.read);
 }
});

test('shopping summary aggregates overlapping materials only for valid active efforts',()=>{
 const p={...project,counts:[4,2,0]},r={...drive,counts:[4,2]};
 let text=recoveryDashboardText({goods:20,warFood:2,lifeRecoveryProject:p,lifeReliefDrive:r},{state:'missing'},0,false);assert.match(text,/ニンジン 残10個（復興6＋救護4）/);assert.match(text,/パン 残2個（救護2）/);
 text=recoveryDashboardText({goods:20,lifeRecoveryProject:{...p,state:'abandoned'},lifeReliefDrive:r},{state:'missing'},0,false);assert.match(text,/ニンジン 残4個（救護4）/);assert.doesNotMatch(text,/小麦 残/);
 text=recoveryDashboardText({goods:20,lifeRecoveryProject:{},lifeReliefDrive:r},{state:'missing'},0,false);assert.match(text,/一部の記録を読めないため合計できません/);assert.doesNotMatch(text,/ニンジン 残4個（救護4）/);
});

test('new completed project warns about older unfinished facility, repair and forfeited unused resident slots',()=>{
 const data={goods:20,lifeRecoveryProject:{...project,battleId:2,state:'complete',counts:[8,8,4]}};
 const old={...facility,state:'complete',repairPending:4,residentUsed:0};let text=recoveryDashboardText(data,old,0,false);assert.match(text,/手入れ予約を確認するまで/);assert.match(text,/未使用の住人受入枠は失われます/);
 text=recoveryDashboardText(data,{...old,state:'building',repairPending:undefined},0,false);assert.match(text,/前の施設が未完成/);assert.doesNotMatch(text,/未使用の住人受入枠/);
 text=recoveryDashboardText(data,{...old,battleId:2},0,false);assert.doesNotMatch(text,/施設の引継ぎ注意/);
});

test('position and bell are checked again if they change while re-reading the ledger',async()=>{
 for(const why of ['move','bell']){const f=fixture();let reads=0;f.ctx.read=t=>{if(++reads===2){if(why==='move')f.p.location.x=30;else f.bell('minecraft:air')}return t.data};await f.run();assert.equal(f.pages.length,0,why);assert.equal(f.calls.length,0,why);}
});

test('nearby villagers are bounded loaded observations, not a census or inferred allowance',()=>{
 for(const [value,want] of [[0,'0人'],[64,'64人'],[65,'65人以上'],[66,'不明'],[-1,'不明'],[undefined,'不明']]){const text=recoveryDashboardText({goods:1},{...facility,nearbyVillagers:value},0,false);assert.ok(text.includes(`読込中の村人：${want}`));assert.match(text,/住人受入 1\/2/);assert.match(text,/人口全体ではありません/);}
});
