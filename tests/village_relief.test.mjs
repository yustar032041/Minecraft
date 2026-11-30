import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {openVillageRelief,assessReliefVillager,inspectReliefVillagers,reliefCandidates} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_relief.js';
import {openReliefTriage,reliefTriageText} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_relief_triage.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function fixture(){
 const props=new Map(),pages=[],notices=[],reports=[];let entities=[],busy=false,loaded=true,near=true,answers=[],formHook=()=>{},saveHook=()=>{},fail='',day=5;
 const bell={x:0,y:80,z:0},d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:p=>dist(p,bell)===0?{typeId:'minecraft:bell'}:undefined,
  getEntities({families,location,maxDistance,closest}){return entities.filter(e=>e.isValid&&(!families||families.some(f=>(e.families??[]).includes(f)))&&dist(e.location,location)<=maxDistance).sort((a,b)=>dist(a.location,location)-dist(b.location,location)).slice(0,closest??Infinity)}};
 const p={id:'player',name:'旅人',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:1},getGameMode:()=>GameMode.Survival};
 const t={key:'town:1',d,l:bell,data:{goods:12,warFood:2,warLast:{id:4,outcome:'victory'},lifeHistory:[]}};
 props.set('hakkai:'+t.key,JSON.stringify(t.data));
 const world={getDynamicProperty:k=>props.get(k)},read=t=>structuredClone(t.data),save=(t,data)=>{if(fail==='before'){fail='';throw Error('before')}props.set('hakkai:'+t.key,JSON.stringify(data));t.data=structuredClone(data);saveHook();if(fail==='after'){fail='';throw Error('after')}};
 const add=(id,{hp=8,max=20,x=2,z=0,type='minecraft:villager_v2',regen=false,family='villager'}={})=>{const e={id,isValid:true,typeId:type,dimension:d,location:{x,y:80,z},families:[family],hp,max,regen,applied:[],getComponent:k=>k==='minecraft:health'?{currentValue:e.hp,effectiveMax:e.max}:undefined,getEffect:()=>e.regen?{amplifier:0,duration:1}:undefined,addEffect:(name,dur,opt)=>{e.applied.push({name,dur,opt})}};entities.push(e);return e};
 const form=async(_p,title,body,rows)=>{pages.push({title,body,rows});formHook(title);return answers.shift()};
 const ctx={world,read,save,near:()=>near,busy:()=>busy,day:()=>day,form,notice:(_p,s)=>notices.push(s),report:(...x)=>reports.push(x)};
 return {p,t,d,ctx,pages,notices,reports,add,props,raw:()=>props.get('hakkai:'+t.key),save:x=>save(t,x),run:()=>openVillageRelief(p,t,ctx),answers:a=>answers=a,formHook:f=>formHook=f,saveHook:f=>saveHook=f,fail:x=>fail=x,busy:x=>busy=x,loaded:x=>loaded=x,near:x=>near=x,day:x=>day=x};
}
test('postwar relief applies at most five effects to selected injured villagers, costing one supply',async()=>{
 const f=fixture(),v=Array.from({length:7},(_,i)=>f.add('v'+i,{x:i+2}));f.answers([0]);await f.run();assert.equal(f.t.data.warFood,1);assert.equal(v.filter(e=>e.applied.length).length,5);for(const e of v.slice(0,5))assert.deepEqual(e.applied[0],{name:'regeneration',dur:160,opt:{amplifier:0,showParticles:false}});assert.match(f.t.data.lifeHistory.at(-1).text,/救護物資1/);assert.match(f.notices.at(-1),/5人/);assert.match(f.pages[0].body,/物資は成功前に消費/);
});
test('healthy, dead, regenerated, non-villager and out-of-range entities are excluded',async()=>{
 const f=fixture();const excluded=[f.add('full',{hp:20}),f.add('dead',{hp:0}),f.add('regen',{regen:true}),f.add('cow',{type:'minecraft:cow'}),f.add('far',{x:30}),f.add('notfinite',{hp:NaN})];const good=f.add('good');f.answers([0]);await f.run();assert.equal(good.applied.length,1);assert.ok(excluded.every(v=>v.applied.length===0));assert.equal(f.t.data.warFood,1);
});
test('nothing spent with no injured villagers, supply, previous victory/defeat, valid mode or safe area',async()=>{
 for(const change of [f=>{},f=>{f.add('v');f.save({...f.t.data,warFood:0})},f=>{f.add('v');f.save({...f.t.data,warLast:{id:4,outcome:'interrupted'}})},f=>{f.add('v');f.p.getGameMode=()=>GameMode.Creative},f=>{f.add('v');f.busy(true)},f=>{f.add('v');f.loaded(false)},f=>{f.add('v');f.add('z',{type:'minecraft:zombie',family:'monster'})},f=>{f.add('v');f.save({...f.t.data,warBattle:{id:5}})}]){const f=fixture();change(f);const before=f.raw();f.answers([0]);await f.run();assert.equal(f.raw(),before);assert.equal(f.pages.length,0);}
});
test('cancellation and stale ledger, identity, mode, day, player location or combat do not consume supplies',async()=>{
 for(const change of [f=>f.save({...f.t.data,goods:99}),f=>f.p.id='other',f=>f.p.getGameMode=()=>GameMode.Creative,f=>f.day(6),f=>f.p.location.x=50,f=>f.busy(true),f=>f.near(false),f=>f.add('z',{type:'minecraft:zombie',family:'monster'})]){const f=fixture();const v=f.add('v');f.answers([0]);f.formHook(()=>change(f));await f.run();assert.equal(f.t.data.warFood,2);assert.equal(v.applied.length,0);}
 const f=fixture(),v=f.add('v');f.answers([1]);await f.run();assert.equal(f.t.data.warFood,2);assert.equal(v.applied.length,0);
});
test('does not replace the consented targets with newly injured villagers',async()=>{
 const f=fixture(),a=f.add('a'),b=f.add('b',{hp:20});f.answers([0]);f.formHook(()=>{a.hp=20;b.hp=4});await f.run();assert.equal(f.t.data.warFood,2);assert.equal(a.applied.length,0);assert.equal(b.applied.length,0);
});
test('moving or losing one target during confirmation only treats remaining consented targets',async()=>{
 const f=fixture(),a=f.add('a'),b=f.add('b');f.answers([0]);f.formHook(()=>{a.location.x=40});await f.run();assert.equal(f.t.data.warFood,1);assert.equal(a.applied.length,0);assert.equal(b.applied.length,1);
});
test('save failure before or after charging never applies effects or auto-refunds',async()=>{
 for(const mode of ['before','after']){const f=fixture(),v=f.add('v');f.answers([0]);f.fail(mode);await f.run();assert.equal(v.applied.length,0);assert.equal(f.t.data.warFood,mode==='before'?2:1);assert.ok(f.reports.length);}
});
test('danger or ledger changes after saving stop the effect, without refunding',async()=>{
 for(const why of ['danger','ledger','player']){const f=fixture(),v=f.add('v');f.answers([0]);f.saveHook(()=>{f.saveHook(()=>{});if(why==='danger')f.add('z',{type:'minecraft:zombie',family:'monster'});if(why==='ledger')f.save({...f.t.data,goods:11});if(why==='player')f.p.isValid=false});await f.run();assert.equal(f.t.data.warFood,1);assert.equal(v.applied.length,0);assert.ok(f.reports.length);}
});
test('existing or newly applied regeneration is never overwritten',async()=>{
 const f=fixture(),a=f.add('a'),b=f.add('b');f.answers([0]);f.formHook(()=>{a.regen=true});await f.run();assert.equal(a.applied.length,0);assert.equal(b.applied.length,1);assert.equal(f.t.data.warFood,1);
});
test('effect exceptions are counted as attempts; another target can still receive aid',async()=>{
 const f=fixture(),a=f.add('a'),b=f.add('b');a.addEffect=()=>{throw Error('effect')};f.answers([0]);await f.run();assert.match(f.notices.at(-1),/2人に再生を試み/);assert.equal(b.applied.length,1);assert.equal(f.t.data.warFood,1);assert.ok(f.reports.length);
});
test('ledger changes during effects stop subsequent targets',async()=>{
 const f=fixture(),a=f.add('a'),b=f.add('b');a.addEffect=()=>f.save({...f.t.data,goods:11});f.answers([0]);await f.run();assert.equal(f.t.data.warFood,1);assert.equal(b.applied.length,0);assert.match(f.notices.at(-1),/1人/);
});
test('pending uncaptured and newly generated villagers do not receive the paid effect',async()=>{
 const f=fixture(),a=f.add('a');f.answers([0]);f.saveHook(()=>{f.saveHook(()=>{});f.add('new')});await f.run();assert.equal(a.applied.length,1);assert.equal(f.t.data.warFood,1);assert.match(f.notices.at(-1),/1人/);
});
test('incomplete or corrupted food and battle records fail closed without writes',async()=>{
 for(const food of [undefined,-1,10,1.5,NaN]){const f=fixture(),v=f.add('v');f.save({...f.t.data,warFood:food});const before=f.raw();f.answers([0]);await f.run();assert.equal(f.raw(),before);assert.equal(v.applied.length,0);}
});
test('entry point exposes relief through the war menu',()=>{const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');assert.match(main,/choice===16\)return openVillageRelief/);assert.match(main,/戦後の村人救護/);});
test('concurrent confirmations from the same ledger charge only once',async()=>{
 const f=fixture(),v=f.add('v');let release;const gate=new Promise(resolve=>{release=resolve});let shown=0;
 f.ctx.form=async()=>{shown++;await gate;return 0};const a=f.run(),b=f.run();assert.equal(shown,2);release();await Promise.all([a,b]);assert.equal(f.t.data.warFood,1);assert.equal(v.applied.length,1);
});
test('changes immediately before effect application are checked again',async()=>{
 const f=fixture(),v=f.add('v');f.answers([0]);let calls=0;const get=v.getEffect;v.getEffect=()=>{calls++;return calls>=4?{amplifier:1,duration:100}:get()};await f.run();assert.equal(f.t.data.warFood,1);assert.equal(v.applied.length,0);assert.match(f.notices.at(-1),/0人/);
});
test('relief skips invalid identities and does not duplicate target IDs',async()=>{
 const f=fixture(),a=f.add('same'),b=f.add('same'),c=f.add('');f.answers([0]);await f.run();assert.equal(a.applied.length+b.applied.length,1);assert.equal(c.applied.length,0);assert.equal(f.t.data.warFood,1);
});
test('missing legacy aid supply is treated as zero without changing the village',async()=>{
 const f=fixture();f.add('v');f.save({...f.t.data,warFood:undefined});const before=f.raw();await f.run();assert.equal(f.raw(),before);assert.match(f.notices.at(-1),/救護物資がありません/);
});
test('relief records a bounded memory without changing village recovery achievements',async()=>{
 const f=fixture();f.add('v');const history=Array.from({length:20},(_,day)=>({day,text:'記録',who:''}));f.save({...f.t.data,lifeHistory:history,lifeRecoveries:9});f.answers([0]);await f.run();assert.equal(f.t.data.lifeHistory.length,20);assert.equal(f.t.data.lifeHistory[0].day,1);assert.match(f.t.data.lifeHistory.at(-1).text,/成果未確認/);assert.equal(f.t.data.lifeRecoveries,9);assert.equal(f.t.data.goods,12);
});
test('villagers who die, heal or acquire regeneration after saving are not modified',async()=>{
 for(const reason of ['dead','healed','effect','unloaded']){const f=fixture(),v=f.add('v');f.answers([0]);f.saveHook(()=>{f.saveHook(()=>{});if(reason==='dead')v.hp=0;if(reason==='healed')v.hp=v.max;if(reason==='effect')v.regen=true;if(reason==='unloaded')v.isValid=false});await f.run();assert.equal(f.t.data.warFood,1);assert.equal(v.applied.length,0);assert.match(f.notices.at(-1),/0人/);}
});
test('safely stops when the candidate scan or form fails before payment',async()=>{
 for(const where of ['scan','form']){const f=fixture(),v=f.add('v'),before=f.raw();if(where==='scan')f.d.getEntities=()=>{throw Error('unavailable')};else f.ctx.form=async()=>{throw Error('unavailable')};f.answers([0]);await f.run();assert.equal(f.raw(),before);assert.equal(v.applied.length,0);assert.ok(f.notices.length);}
});
test('may use defeat history but not a different dimension or missing health component',async()=>{
 const f=fixture();f.save({...f.t.data,warLast:{id:4,outcome:'defeat'}});const a=f.add('a'),b=f.add('b');b.dimension={id:'minecraft:the_nether'};const c=f.add('c');c.getComponent=()=>undefined;f.answers([0]);await f.run();assert.equal(f.t.data.warFood,1);assert.equal(a.applied.length,1);assert.equal(b.applied.length+c.applied.length,0);
});
function triage(f,openRelief=()=>{}){return openReliefTriage(f.p,f.t,{...f.ctx,openRelief})}
test('triage and actual candidate scan share eligibility, order, duplicate and maximum-five rules',()=>{
 const f=fixture(),patients=Array.from({length:7},(_,i)=>f.add('v'+i,{x:i+1}));f.add('healthy',{hp:20,x:8});f.add('effect',{regen:true,x:9});const invalid=f.add('nan',{hp:NaN,x:10});
 const result=inspectReliefVillagers(f.t),chosen=result.rows.filter(x=>x.chosen).map(x=>x.position.x);assert.deepEqual(chosen,[1,2,3,4,5]);assert.deepEqual(reliefCandidates(f.t).map(x=>x.id),patients.slice(0,5).map(x=>x.id));assert.equal(result.scanned,10);assert.equal(result.selected,5);assert.equal(result.rows.filter(x=>x.status==='regeneration').length,1);assert.equal(assessReliefVillager(invalid,f.d,f.t.l).status,'unknown');
});
test('triage distinguishes health, existing effects, enemies, unloaded and unreadable properties',()=>{
 const f=fixture(),good=f.add('good',{x:2}),full=f.add('full',{x:3,hp:20}),dead=f.add('dead',{x:4,hp:0}),regen=f.add('regen',{x:5,regen:true});assert.equal(assessReliefVillager(good,f.d,f.t.l).status,'eligible');assert.equal(assessReliefVillager(full,f.d,f.t.l).status,'healthy');assert.equal(assessReliefVillager(dead,f.d,f.t.l).status,'dead');assert.equal(assessReliefVillager(regen,f.d,f.t.l).status,'regeneration');
 f.add('z',{type:'minecraft:zombie',family:'monster',x:10});assert.equal(assessReliefVillager(good,f.d,f.t.l).status,'danger');f.loaded(false);assert.equal(assessReliefVillager(good,f.d,f.t.l).status,'unloaded');f.loaded(true);good.getComponent=()=>{throw Error('native')};assert.equal(assessReliefVillager(good,f.d,f.t.l).status,'unknown');good.location.x=NaN;assert.equal(assessReliefVillager(good,f.d,f.t.l).status,'invalid');
});
test('triage is read-only and shows only snapshot guidance; reopening actual aid rechecks everyone',async()=>{
 const f=fixture(),a=f.add('a',{x:2}),b=f.add('b',{x:3,regen:true}),before=f.raw();f.answers([1]);await triage(f);assert.equal(f.raw(),before);assert.equal(a.applied.length+b.applied.length,0);assert.equal(f.pages.length,1);assert.match(f.pages[0].body,/現在 1人/);assert.match(f.pages[0].body,/既に再生中/);assert.match(f.pages[0].body,/体力 8\/20/);assert.match(f.pages[0].body,/一部の読込範囲/);assert.match(f.pages[0].body,/共有救護物資1を先払い/);
 f.answers([0,1]);await triage(f,async()=>{a.hp=20;b.regen=false;await f.run()});assert.match(f.pages.at(-1).body,/対象候補 1人/);assert.match(f.pages.at(-1).body,/3, 80, 0/);assert.equal(f.raw(),before);assert.equal(b.applied.length,0);
});
test('triage shows blockers and uncertainty rather than promising treatment or safety',async()=>{
 const f=fixture();f.add('v');f.save({...f.t.data,warLast:{id:2,outcome:'interrupted'},warFood:0,warBattle:{id:9}});f.busy(true);f.add('z',{family:'monster',type:'minecraft:zombie',x:5});f.p.getGameMode=()=>GameMode.Creative;f.answers([1]);await triage(f);const text=f.pages.at(-1).body;for(const x of ['戦争記録を確認できません','救護物資がありません','戦闘または戦争処理中','鐘の近くに敵対生物','サバイバル','近くに敵','保証ではありません'])assert.ok(text.includes(x),x);
});
test('triage scans at most 32 and limits details to 10 without revealing it as total population',async()=>{
 const f=fixture();for(let i=0;i<40;i++)f.add(`v${i}`,{x:2});f.answers([1]);await triage(f);const text=f.pages.at(-1).body;assert.match(text,/最大32体/);assert.match(text,/上限に達した/);assert.match(text,/ほか 22件は省略/);assert.match(text,/人口や安全の保証ではありません/);assert.match(text,/候補外（上限・重複）/);assert.equal(f.t.data.warFood,2);
});
test('triage handles bad IDs, duplicate entities and finite coordinates without affecting rescue',()=>{
 const f=fixture(),a=f.add('same',{x:1}),b=f.add('same',{x:2}),c=f.add('',{x:3});const scan=inspectReliefVillagers(f.t);assert.equal(scan.selected,1);assert.equal(scan.rows.filter(x=>x.chosen).length,1);assert.equal(scan.rows[1].chosen,false);assert.equal(scan.rows[2].status,'invalid');assert.deepEqual(reliefCandidates(f.t),[a]);assert.equal(b.applied.length+c.applied.length,0);
});
test('stale triage form cannot navigate on player, position, bell, dimension or ledger change',async()=>{
 for(const why of ['player','move','dimension','bell','unloaded','near','raw','record']){const f=fixture();f.add('v');let opened=0;f.answers([0]);f.formHook(()=>{if(why==='player')f.p.id='other';if(why==='move')f.p.location.x=50;if(why==='dimension')f.p.dimension={id:'other'};if(why==='bell')f.d.getBlock=()=>({typeId:'minecraft:air'});if(why==='unloaded')f.loaded(false);if(why==='near')f.near(false);if(why==='raw')f.props.set('hakkai:'+f.t.key,'other');if(why==='record')f.save({...f.t.data,goods:9})});await triage(f,()=>opened++);assert.equal(opened,0,why);assert.match(f.notices.at(-1),/変わりました/,why);assert.equal(f.t.data.warFood,2,why);}
});
test('changed ledger during scan, throwing native getters and invalid player fail safely',async()=>{
 for(const why of ['scan','changed','mode','invalid']){const f=fixture(),v=f.add('v');if(why==='scan')f.d.getEntities=()=>{throw Error('native')};if(why==='mode')f.p.getGameMode=()=>{throw Error('native')};if(why==='invalid')f.p.isValid=false;if(why==='changed'){const get=f.d.getEntities;let once=true;f.d.getEntities=o=>{if(once){once=false;f.save({...f.t.data,goods:9})}return get(o)}}const before=f.t.data.warFood;f.answers([0]);await triage(f,()=>assert.fail('no navigation'));assert.equal(f.pages.length,0,why);assert.equal(v.applied.length,0,why);assert.equal(f.t.data.warFood,before,why);}
});
test('triage failure to assess combat or nearby monsters is explicitly uncertain',async()=>{
 const f=fixture();f.add('v');const base=f.d.getEntities;f.d.getEntities=o=>{if(o.families?.includes('monster')&&o.maxDistance===28)throw Error('threat');return base(o)};f.ctx.busy=()=>{throw Error('busy')};f.answers([1]);await triage(f);assert.match(f.pages.at(-1).body,/戦闘または戦争処理中/);assert.match(f.pages.at(-1).body,/敵を確認できません/);assert.equal(f.reports.length,2);
});
test('triage button uses original town and delegates only to existing consent-based relief',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),f=fixture(),calls=[];const code=src.slice(src.indexOf('function reliefTriageMenu('),src.indexOf('async function townMenu('));const c={world:f.ctx.world,villageWar:{recover:()=>true,status:()=>undefined,damageCount:()=>0},townRecord:f.ctx.read,freshWarTown:f.ctx.read,townSave:f.ctx.save,seasonDay:f.ctx.day,notice:()=>{},report:()=>{},ns:'hakkai:',dist,refreshTown:()=>true,form:async()=>19,openReliefTriage:async(p,t,ctx)=>{assert.equal(t,f.t);await ctx.openRelief(p,t)},openVillageRelief:(p,t,ctx)=>calls.push({p,t,ctx})};vm.createContext(c);vm.runInContext(code,c);await c.townWarMenu(f.p,f.t);assert.equal(calls.length,1);assert.equal(calls[0].p,f.p);assert.equal(calls[0].t,f.t);assert.equal(calls[0].ctx.read,f.ctx.read);
});
test('enemy appearing after triage cannot bypass actual relief safety checks',async()=>{
 const f=fixture(),v=f.add('v');f.answers([0]);f.formHook(()=>f.add('z',{family:'monster',type:'minecraft:zombie',x:5}));await triage(f,()=>f.run());assert.equal(f.t.data.warFood,2);assert.equal(v.applied.length,0);assert.match(f.notices.at(-1),/魔物/);
});
test('dashboard shortcut opens triage with the same player and bell',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),f=fixture(),calls=[];const code=src.slice(src.indexOf('function reliefTriageMenu('),src.indexOf('async function townMenu('));const c={world:f.ctx.world,villageWar:{recover:()=>true,status:()=>undefined,damageCount:()=>0},townRecord:f.ctx.read,freshWarTown:f.ctx.read,townSave:f.ctx.save,seasonDay:f.ctx.day,notice:()=>{},report:()=>{},ns:'hakkai:',dist,refreshTown:()=>true,form:async()=>18,recoveryBuild:{inspect:()=>({state:'missing'})},openRecoveryDashboard:async(p,t,ctx)=>ctx.open(6,p,t),openReliefTriage:(p,t,ctx)=>calls.push({p,t,ctx})};vm.createContext(c);vm.runInContext(code,c);await c.townWarMenu(f.p,f.t);assert.equal(calls.length,1);assert.equal(calls[0].p,f.p);assert.equal(calls[0].t,f.t);assert.equal(calls[0].ctx.read,f.ctx.read);
});
