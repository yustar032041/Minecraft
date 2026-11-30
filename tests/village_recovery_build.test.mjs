import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode} from '@minecraft/server';
import {setupRecoveryBuild,recoveryBlueprint} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_recovery_build.js';
const at={x:8,y:79,z:0},spawnAt={x:16,y:79,z:0},bell={x:0,y:80,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function fixture(kind='shelter',losses=4){
 const project={v:1,battleId:1,outcome:'victory',kind,state:'complete',counts:[8,8,4]},props=new Map(),blocks=new Map(),reports=[];
 let busy=false,unloaded=false,monsters=[],others=[],failSave='',failBlock='',failSpawn=false,saveHook=()=>{};
 const key=p=>`${p.x},${p.y},${p.z}`,world={getDynamicProperty:k=>props.get(k)};
 const d={id:'minecraft:overworld',isChunkLoaded:()=>!unloaded,getBlock(p){
  const id=key(p);return {get typeId(){return blocks.get(id)??(p.y===79?'minecraft:grass_block':'minecraft:air')},get isAir(){return this.typeId==='minecraft:air'},setType(type){if(failBlock==='before'){failBlock='';throw Error('before')}blocks.set(id,type);if(failBlock==='after'){failBlock='';throw Error('after')}}};
 },getPlayers({location,maxDistance}){return [p].filter(e=>distance(e.location,location)<=maxDistance)},getEntities({location,maxDistance,families}){return (families?.includes('monster')?monsters:others).filter(e=>distance(e.location,location)<=maxDistance)},spawnEntity(type,loc){if(failSpawn)throw Error('spawn');others.push({typeId:type,location:loc,isValid:true})}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:8,y:80,z:-6},getGameMode:()=>GameMode.Survival};
 const t={key:'test',d,l:bell,data:{goods:30,warLast:{id:1,outcome:'victory',losses},lifeRecoveryProject:project}};blocks.set(key(bell),'minecraft:bell');
 const read=t=>structuredClone(t.data),save=(t,data)=>{if(failSave==='before'){failSave='';throw Error('before')};props.set('hakkai:'+t.key,JSON.stringify(data));t.data=structuredClone(data);saveHook();if(failSave==='after'){failSave='';throw Error('after')}};
 const api=setupRecoveryBuild({world,read,save,busy:()=>busy,report:(...a)=>reports.push(a)});
 return {p,t,d,api,props,blocks,reports,key,raw:()=>props.get('hakkai:test'),busy:v=>busy=v,unloaded:v=>unloaded=v,monsters:v=>monsters=v,others:v=>others=v,failSave:v=>failSave=v,failBlock:v=>failBlock=v,failSpawn:v=>failSpawn=v,onSave:v=>saveHook=v,save:data=>save(t,data),register:()=>api.register(p,t,at,props.get('hakkai:test'))};
}
function finish(f){for(let i=0;i<200;i++){const r=f.api.tick(f.t);if(r==='complete')return;assert.equal(r,'placed');}throw Error('unfinished')}
test('three unique bounded blueprints never include dangerous blocks',()=>{let lengths=[];for(const k of ['shelter','farm','lighting']){const b=recoveryBlueprint(k);lengths.push(b.length);assert.equal(new Set(b.map(a=>`${a.x},${a.y},${a.z}`)).size,b.length);assert.ok(b.every(a=>a.x>=0&&a.x<5&&a.z>=0&&a.z<5&&a.y>=1&&a.y<=4));}assert.equal(new Set(lengths).size,3);assert.throws(()=>recoveryBlueprint('bad'));});
test('registered completed project builds once gradually without spending shared goods',()=>{for(const kind of ['shelter','farm','lighting']){const f=fixture(kind);assert.equal(f.register(),'ok');finish(f);assert.equal(f.t.data.goods,30);assert.equal(f.api.status(f.t).index,recoveryBlueprint(kind).length);assert.equal(f.register(),'project');}});
test('requires completed project, valid context, clear space, support and no actors',()=>{
 for(const change of [f=>f.t.data.lifeRecoveryProject.state='active',f=>f.busy(true),f=>f.unloaded(true),f=>f.blocks.set(f.key({x:9,y:80,z:1}),'minecraft:chest'),f=>f.blocks.set(f.key({x:9,y:79,z:1}),'minecraft:water'),f=>f.others([{location:{x:10,y:80,z:2},isValid:true}]),f=>f.monsters([{location:bell,isValid:true}])]){const f=fixture();change(f);assert.notEqual(f.register(),'ok');assert.equal(f.t.data.lifeRecoveryBuild,undefined);}
 const f=fixture();assert.equal(f.api.register(f.p,f.t,at,'stale'),'changed');
});
test('building pauses for changes, actors, battles, unloaded chunks; never overwrites',()=>{
 const f=fixture();assert.equal(f.register(),'ok');f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest');assert.equal(f.api.tick(f.t),'blocked');assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:chest');f.blocks.delete(f.key({x:8,y:80,z:0}));
 f.others([{location:{x:10,y:80,z:2},isValid:true}]);assert.equal(f.api.tick(f.t),'blocked');f.others([]);f.busy(true);assert.equal(f.api.tick(f.t),'busy');f.busy(false);f.unloaded(true);assert.equal(f.api.tick(f.t),'busy');f.unloaded(false);assert.equal(f.api.tick(f.t),'placed');assert.equal(f.api.pause(f.p,f.t,f.raw()),true);assert.equal(f.api.tick(f.t),'disabled');assert.equal(f.api.resume(f.p,f.t,f.raw()),'ok');
});
test('ambiguous block and record writes require explicit resume without duplication',()=>{
 for(const mode of ['before','after']){const f=fixture();assert.equal(f.register(),'ok');f.failBlock(mode);assert.equal(f.api.tick(f.t),'error');assert.equal(f.api.status(f.t).pending,0);assert.equal(f.api.tick(f.t),'disabled');assert.equal(f.api.resume(f.p,f.t,f.raw()),'ok');finish(f);assert.equal(f.api.status(f.t).index,recoveryBlueprint('shelter').length);}
 const f=fixture();f.register();f.failSave('after');assert.equal(f.api.tick(f.t),'error');assert.equal(f.api.status(f.t).pending,0);assert.equal(f.api.resume(f.p,f.t,f.raw()),'ok');finish(f);
});
test('pending conflicting block cannot be overwritten or resumed',()=>{const f=fixture();f.register();f.failBlock('before');f.api.tick(f.t);f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest');assert.equal(f.api.resume(f.p,f.t,f.raw()),'blocked');assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:chest');});
test('new residents are bounded by actual matching loss record, only after completion, and are distinct entities',()=>{
 const f=fixture();f.register();f.p.location={x:16,y:80,z:-4};assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'limit');f.p.location={x:8,y:80,z:-6};finish(f);f.p.location={x:16,y:80,z:-4};assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'ok');assert.equal(f.t.data.lifeRecoveryBuild.residentUsed,1);f.others([]);assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'ok');assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'limit');
 const g=fixture('farm',0);g.register();assert.equal(g.api.status(g.t).residentLimit,0);
 const h=fixture();h.t.data.warLast.id=2;h.register();assert.equal(h.api.status(h.t).residentLimit,0);
});
test('spawn failures consume allowance at most once and dangerous or stale contexts do not spawn',()=>{
 const f=fixture('farm',1);f.register();finish(f);f.p.location={x:16,y:80,z:-4};assert.equal(f.api.spawn(f.p,f.t,spawnAt,'stale'),'changed');f.monsters([{location:bell,isValid:true}]);assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'blocked');f.monsters([]);f.failSpawn(true);assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'uncertain');assert.equal(f.api.status(f.t).residentUsed,1);assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'limit');
});
test('failure after allowance save cannot duplicate and modified structure stops new residents',()=>{
 const f=fixture('farm',2);f.register();finish(f);f.p.location={x:16,y:80,z:-4};f.failSave('after');assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'uncertain');assert.equal(f.api.status(f.t).residentUsed,1);f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:air');assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'blocked');assert.equal(f.api.status(f.t).residentUsed,1);
});
test('explicit abandonment keeps placed blocks and forbids retry for the same battle',()=>{
 const f=fixture();f.register();assert.equal(f.api.tick(f.t),'placed');const cell=f.key({x:8,y:80,z:0});assert.equal(f.api.abandon(f.p,f.t,'stale'),false);assert.equal(f.api.abandon(f.p,f.t,f.raw()),true);assert.equal(f.blocks.get(cell),'minecraft:oak_planks');assert.equal(f.api.resume(f.p,f.t,f.raw()),'blocked');assert.equal(f.register(),'project');
 f.save({...f.t.data,warLast:{id:2,outcome:'victory',losses:1},lifeRecoveryProject:{...f.t.data.lifeRecoveryProject,battleId:2}});const other={x:13,y:79,z:4};f.p.location={x:13,y:80,z:-2};assert.equal(f.api.register(f.p,f.t,other,f.raw()),'ok');
});
test('interference during reservation stops placement or spawning without overwriting',()=>{
 const f=fixture();f.register();f.onSave(()=>{f.onSave(()=>{});f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest')});assert.equal(f.api.tick(f.t),'pending');assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:chest');assert.equal(f.api.resume(f.p,f.t,f.raw()),'blocked');
 const g=fixture('farm',1);g.register();finish(g);g.p.location={x:16,y:80,z:-4};g.onSave(()=>{g.onSave(()=>{});g.others([{location:{x:16.5,y:80,z:.5},isValid:true}])});assert.equal(g.api.spawn(g.p,g.t,spawnAt,g.raw()),'spent');assert.equal(g.api.status(g.t).residentUsed,1);
});
test('integration keeps construction ticking without citizens and exposes recovery through recorded vanilla bell',async()=>{
 const fs=await import('node:fs');const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/recoveryBuild\.tick\(t\)[\s\S]{0,120}if\(!citizens\.length\)return/);assert.match(main,/if\(!villagerNear\(p,23\)\)[\s\S]{0,400}warLast/);assert.match(main,/choice===15\)return recoveryBuildMenu/);assert.match(main,/pick\.kind==='recoveryBuild'\|\|pick\.kind==='recoveryResident'/);
});
test('stale management screens and persisted interrupted wars cannot alter a build',()=>{
 const f=fixture();f.register();const stale=f.raw();f.save({...f.t.data,goods:27});assert.equal(f.api.pause(f.p,f.t,stale),false);assert.equal(f.api.resume(f.p,f.t,stale),'blocked');f.save({...f.t.data,warBattle:{id:2}});assert.equal(f.api.tick(f.t),'busy');assert.equal(f.api.pause(f.p,f.t,f.raw()),false);
});
test('monsters close to the site but outside the bell radius block construction',()=>{
 const f=fixture();f.register();f.monsters([{location:{x:34,y:80,z:2},isValid:true}]);assert.equal(f.api.tick(f.t),'blocked');assert.equal(f.api.status(f.t).index,0);
});
