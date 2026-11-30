import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {openVillageRelief} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_relief.js';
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
