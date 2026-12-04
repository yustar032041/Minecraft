import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode} from '@minecraft/server';
import {setupRecoveryBuild,recoveryBlueprint} from '../addons/hakkai/BehaviorPack/scripts/village_recovery_build.js';
import {openFacilityRepair} from '../addons/hakkai/BehaviorPack/scripts/village_recovery_upkeep.js';
import {openFacilityRepairBatch} from '../addons/hakkai/BehaviorPack/scripts/village_recovery_upkeep_batch.js';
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
 const fs=await import('node:fs');const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/recoveryBuild\.tick\(t\)[\s\S]{0,120}if\(!citizens\.length\)return/);assert.match(main,/if\(!villagerNear\(p,23\)\)[\s\S]{0,400}warLast/);assert.match(main,/choice===15\)return recoveryBuildMenu/);assert.match(main,/pick\.kind==='recoveryBuild'\|\|pick\.kind==='recoveryResident'/);
});
test('stale management screens and persisted interrupted wars cannot alter a build',()=>{
 const f=fixture();f.register();const stale=f.raw();f.save({...f.t.data,goods:27});assert.equal(f.api.pause(f.p,f.t,stale),false);assert.equal(f.api.resume(f.p,f.t,stale),'blocked');f.save({...f.t.data,warBattle:{id:2}});assert.equal(f.api.tick(f.t),'busy');assert.equal(f.api.pause(f.p,f.t,f.raw()),false);
});
test('monsters close to the site but outside the bell radius block construction',()=>{
 const f=fixture();f.register();f.monsters([{location:{x:34,y:80,z:2},isValid:true}]);assert.equal(f.api.tick(f.t),'blocked');assert.equal(f.api.status(f.t).index,0);
});
test('new blueprints have working light sources; previous versions stay byte-for-byte structurally distinct',()=>{
 assert.equal(recoveryBlueprint('shelter',1).filter(b=>b.type==='minecraft:glowstone').length,0);
 assert.equal(recoveryBlueprint('shelter',2).filter(b=>b.type==='minecraft:glowstone').length,1);
 assert.equal(recoveryBlueprint('farm',1).length,34);
 assert.equal(recoveryBlueprint('farm',2).filter(b=>b.type==='minecraft:glowstone').length,4);
 assert.equal(recoveryBlueprint('lighting',1).filter(b=>b.type==='minecraft:glowstone').length,0);
 assert.equal(recoveryBlueprint('lighting',2).filter(b=>b.type==='minecraft:glowstone').length,1);
 assert.throws(()=>recoveryBlueprint('farm',3));
});
test('legacy build in progress resumes with its original blueprint and no new lights',()=>{
 for(const kind of ['shelter','farm','lighting']){
  const f=fixture(kind);f.register();const old=recoveryBlueprint(kind,1),count=old.length-1;
  for(const b of old.slice(0,count))f.blocks.set(f.key({x:at.x+b.x,y:at.y+b.y,z:at.z+b.z}),b.type);
  f.save({...f.t.data,lifeRecoveryBuild:{...f.t.data.lifeRecoveryBuild,v:1,index:count}});
  assert.equal(f.api.inspect(f.t).total,old.length);assert.equal(f.api.tick(f.t),'placed');assert.equal(f.api.tick(f.t),'complete');assert.equal(f.api.status(f.t).v,1);
  assert.equal([...f.blocks.values()].filter(id=>id==='minecraft:glowstone').length,0);
 }
});
test('completed gardens permit ordinary cultivation but reject dangerous or unexpected changes',()=>{
 for(const version of [1,2]){
  const f=fixture('farm',1);f.register();if(version===1)f.save({...f.t.data,lifeRecoveryBuild:{...f.t.data.lifeRecoveryBuild,v:1}});finish(f);
  const soil=f.key({x:9,y:81,z:1}),crop=f.key({x:9,y:82,z:1});f.blocks.set(soil,'minecraft:farmland');f.blocks.set(crop,'minecraft:wheat');
  assert.equal(f.api.inspect(f.t).issues.length,0);f.p.location={x:16,y:80,z:-4};assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'ok');
  f.blocks.set(crop,'minecraft:chest');assert.equal(f.api.inspect(f.t).issues.find(x=>x.code==='occupied_block')?.at.y,82);
 }
 const f=fixture('farm');f.register();f.blocks.set(f.key({x:9,y:81,z:1}),'minecraft:farmland');assert.equal(f.api.tick(f.t),'blocked');
});
test('read-only inspection reports precise causes and pending recovery without modifying world or ledger',()=>{
 const f=fixture();assert.equal(f.api.inspect(f.t).state,'missing');f.register();let r=f.api.inspect(f.t);assert.equal(r.state,'building');assert.deepEqual(r.next,{x:8,y:80,z:0,type:'minecraft:oak_planks'});
 f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest');f.monsters([{location:bell,isValid:true}]);const before=f.raw(),blocks=JSON.stringify([...f.blocks]);r=f.api.inspect(f.t);
 assert.ok(r.issues.some(i=>i.code==='monster'));assert.deepEqual(r.issues.find(i=>i.code==='occupied_block'),{code:'occupied_block',at:{x:8,y:80,z:0},expected:'minecraft:air',actual:'minecraft:chest'});assert.equal(f.raw(),before);assert.equal(JSON.stringify([...f.blocks]),blocks);
 f.blocks.delete(f.key({x:8,y:80,z:0}));f.monsters([]);f.failBlock('after');f.api.tick(f.t);r=f.api.inspect(f.t);assert.equal(r.state,'pending');assert.equal(r.issues.length,0);assert.equal(f.api.resume(f.p,f.t,f.raw()),'ok');
});
test('inspection handles unloaded and changed floors, incomplete wars and corrupted versions safely',()=>{
 const f=fixture();f.register();f.blocks.set(f.key({x:8,y:79,z:0}),'minecraft:water');assert.equal(f.api.inspect(f.t).issues[0].code,'floor');f.blocks.delete(f.key({x:8,y:79,z:0}));f.unloaded(true);assert.ok(f.api.inspect(f.t).issues.some(i=>i.code==='unloaded'));f.unloaded(false);f.save({...f.t.data,warBattle:{id:9}});assert.ok(f.api.inspect(f.t).issues.some(i=>i.code==='battle'));f.t.data.lifeRecoveryBuild.v=999;assert.equal(f.api.inspect(f.t).state,'error');
});
test('past shared project can use consistent matching bounded war history for resident allowance',()=>{
 const f=fixture('farm',0);f.t.data.warLast={id:2,outcome:'victory',losses:9};f.t.data.warHistory=[{id:1,outcome:'victory',losses:2},{id:2,outcome:'victory',losses:9}];assert.equal(f.register(),'ok');assert.equal(f.api.status(f.t).residentLimit,2);
 for(const history of [[{id:1,outcome:'defeat',losses:2}],[{id:1,outcome:'victory',losses:2},{id:1,outcome:'victory',losses:1}],[{id:1,outcome:'victory',losses:-1}],Array.from({length:11},()=>({id:1,outcome:'victory',losses:2}))]){const g=fixture('farm');g.t.data.warLast={id:2,outcome:'victory',losses:2};g.t.data.warHistory=history;assert.equal(g.register(),'ok');assert.equal(g.api.status(g.t).residentLimit,0);}
 const no=fixture('farm');no.t.data.warLast={id:2,outcome:'victory',losses:2};assert.equal(no.register(),'ok');assert.equal(no.api.status(no.t).residentLimit,0);
});
test('inspection counts only nearby loaded valid vanilla villagers and does not change the allowance',()=>{
 const f=fixture('farm',2);f.register();f.others([{typeId:'minecraft:villager_v2',isValid:true,location:{x:1,y:80,z:0}},{typeId:'minecraft:villager',isValid:true,location:{x:2,y:80,z:0}},{typeId:'minecraft:villager_v2',isValid:false,location:{x:3,y:80,z:0}},{typeId:'minecraft:villager_v2',isValid:true,location:{x:60,y:80,z:0}},{typeId:'minecraft:cow',isValid:true,location:{x:4,y:80,z:0}}]);
 const r=f.api.inspect(f.t);assert.equal(r.nearbyVillagers,2);assert.equal(r.residentLimit,2);assert.equal(f.api.status(f.t).residentUsed,0);
});
test('legacy pending intent reconciles the original block, not the new light source',()=>{
 const f=fixture('lighting');f.register();const old=recoveryBlueprint('lighting',1),i=old.length-1;
 for(const b of old.slice(0,i))f.blocks.set(f.key({x:at.x+b.x,y:at.y+b.y,z:at.z+b.z}),b.type);
 const target=old[i],targetKey=f.key({x:at.x+target.x,y:at.y+target.y,z:at.z+target.z});f.blocks.set(targetKey,target.type);
 f.save({...f.t.data,lifeRecoveryBuild:{...f.t.data.lifeRecoveryBuild,v:1,index:i,pending:i,enabled:false}});
 assert.equal(f.api.inspect(f.t).state,'pending');assert.equal(f.api.resume(f.p,f.t,f.raw()),'ok');assert.equal(f.api.tick(f.t),'complete');assert.equal(f.blocks.get(targetKey),'minecraft:glass');
});
test('inspection screen is connected with a non-mutating read and legacy-aware progress',async()=>{
 const fs=await import('node:fs');const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(main,/choice===6\)return recoveryBuildInspection/);assert.match(main,/recoveryBuild\.inspect\(t\)/);assert.match(main,/recoveryBlueprint\(s.kind,s.v\)/);
});
function damage(f,index=0){const s=f.api.status(f.t),b=recoveryBlueprint(s.kind,s.v)[index],pos={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z};f.blocks.set(f.key(pos),'minecraft:air');return {index,pos,b};}
test('completed facility upkeep repairs exactly one missing blueprint block for one shared supply',()=>{
 const f=fixture('shelter');f.register();assert.equal(f.api.repairSurvey(f.t).state,'unfinished');finish(f);const {pos}=damage(f);const before=f.t.data.goods,survey=f.api.repairSurvey(f.t);assert.equal(survey.state,'ready');assert.deepEqual(survey.candidates[0],{index:0,...pos,type:'minecraft:oak_planks'});
 assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'repaired');assert.equal(f.blocks.get(f.key(pos)),'minecraft:oak_planks');assert.equal(f.t.data.goods,before-1);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'blocked');assert.equal(f.t.data.goods,before-1);
});
test('upkeep survey distinguishes air from renovations, unloaded blocks and cultivated farmland',()=>{
 const f=fixture('farm');f.register();finish(f);const a=damage(f),b=damage(f,1);f.blocks.set(f.key(b.pos),'minecraft:chest');const soil={x:9,y:81,z:1};f.blocks.set(f.key(soil),'minecraft:farmland');const before=f.raw();let s=f.api.repairSurvey(f.t);assert.equal(s.candidates.length,1);assert.equal(s.candidates[0].index,a.index);assert.equal(s.modified,1);assert.equal(f.raw(),before);f.unloaded(true);s=f.api.repairSurvey(f.t);assert.equal(s.candidates.length,0);assert.equal(s.unloaded,recoveryBlueprint('farm').length);
});
test('upkeep refuses stale records, no supplies, danger, actors, and invalid targets without spending',()=>{
 for(const change of [f=>f.busy(true),f=>f.unloaded(true),f=>f.monsters([{location:bell,isValid:true}]),f=>f.others([{location:{x:8.5,y:80.5,z:.5},isValid:true}]),f=>f.blocks.set(f.key({x:8,y:79,z:0}),'minecraft:water')]){const f=fixture('farm');f.register();finish(f);damage(f);const goods=f.t.data.goods;change(f);assert.notEqual(f.api.startRepair(f.p,f.t,0,f.raw()),'repaired');assert.equal(f.t.data.goods,goods);assert.equal(f.api.status(f.t).repair,undefined);}
 const f=fixture('farm');f.register();finish(f);damage(f);assert.equal(f.api.startRepair(f.p,f.t,0,'stale'),'changed');assert.equal(f.api.startRepair(f.p,f.t,-1,f.raw()),'unavailable');f.save({...f.t.data,goods:0});assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'supplies');
});
test('repair reserves durably and explicit retry resolves ambiguous block writes once',()=>{
 for(const mode of ['before','after']){const f=fixture('lighting');f.register();finish(f);const {pos}=damage(f);const prior=f.t.data.goods;f.failBlock(mode);assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'uncertain');assert.equal(f.t.data.goods,prior-1);assert.equal(f.api.status(f.t).repair.index,0);assert.equal(f.api.repairSurvey(f.t).state,'pending');assert.equal(f.api.finishRepair(f.p,f.t,'stale'),'changed');assert.equal(f.api.finishRepair(f.p,f.t,f.raw()),'repaired');assert.equal(f.blocks.get(f.key(pos)),'minecraft:cobblestone');assert.equal(f.t.data.goods,prior-1);assert.equal(f.api.finishRepair(f.p,f.t,f.raw()),'missing');}
});
test('ambiguous reservation save is not refunded or repeated; cancellation never removes blocks',()=>{
 const f=fixture('farm');f.register();finish(f);const {pos}=damage(f);const before=f.t.data.goods;f.failSave('after');assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'uncertain');assert.equal(f.t.data.goods,before-1);assert.equal(f.api.status(f.t).repair.index,0);f.blocks.set(f.key(pos),'minecraft:chest');assert.equal(f.api.finishRepair(f.p,f.t,f.raw()),'blocked');assert.equal(f.api.abandonRepair(f.p,f.t,'stale'),false);assert.equal(f.api.abandonRepair(f.p,f.t,f.raw()),true);assert.equal(f.t.data.goods,before-1);assert.equal(f.blocks.get(f.key(pos)),'minecraft:chest');
});
test('repair reservation detects world interference after charging and never overwrites',()=>{
 const f=fixture('farm');f.register();finish(f);const {pos}=damage(f);const before=f.t.data.goods;f.onSave(()=>{f.onSave(()=>{});f.blocks.set(f.key(pos),'minecraft:chest')});assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'blocked');assert.equal(f.api.status(f.t).repair.index,0);assert.equal(f.blocks.get(f.key(pos)),'minecraft:chest');assert.equal(f.t.data.goods,before-1);
});
test('garden soil repair does not disturb crops and accepts old blueprint versions',()=>{
 for(const version of [1,2]){const f=fixture('farm');f.register();if(version===1)f.save({...f.t.data,lifeRecoveryBuild:{...f.t.data.lifeRecoveryBuild,v:1}});finish(f);const blue=recoveryBlueprint('farm',version),i=blue.findIndex(b=>b.type==='minecraft:dirt');const {pos}=damage(f,i),crop={...pos,y:pos.y+1};f.blocks.set(f.key(crop),'minecraft:wheat');const goods=f.t.data.goods;assert.equal(f.api.startRepair(f.p,f.t,i,f.raw()),'blocked');assert.equal(f.blocks.get(f.key(crop)),'minecraft:wheat');assert.equal(f.t.data.goods,goods);f.blocks.set(f.key(crop),'minecraft:air');assert.equal(f.api.startRepair(f.p,f.t,i,f.raw()),'repaired');assert.equal(f.blocks.get(f.key(pos)),'minecraft:dirt');}
});
test('unfinished upkeep blocks new residents and replacing the facility until resolved',()=>{
 const f=fixture('farm',1);f.register();finish(f);damage(f);f.failBlock('before');f.api.startRepair(f.p,f.t,0,f.raw());f.p.location={x:16,y:80,z:-4};assert.equal(f.api.spawn(f.p,f.t,spawnAt,f.raw()),'limit');f.save({...f.t.data,warLast:{id:2,outcome:'victory',losses:1},lifeRecoveryProject:{...f.t.data.lifeRecoveryProject,battleId:2}});const other={x:13,y:79,z:4};f.p.location={x:13,y:80,z:-2};assert.equal(f.api.register(f.p,f.t,other,f.raw()),'project');assert.equal(f.api.abandonRepair(f.p,f.t,f.raw()),true);assert.equal(f.api.register(f.p,f.t,other,f.raw()),'ok');
});
test('invalid repair intents are never used and upkeep UI routes to confirmation',async()=>{
 const f=fixture('farm');f.register();finish(f);f.t.data.lifeRecoveryBuild.repair={index:999};assert.equal(f.api.repairSurvey(f.t).state,'error');assert.throws(()=>f.api.status(f.t));
 const fs=await import('node:fs');const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(main,/choice===7\)return openFacilityRepair/);const ui=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/village_recovery_upkeep.js','utf8');assert.match(ui,/recoveryBuild\.startRepair\(p,t,a.index,expected\)/);assert.match(ui,/recoveryBuild\.finishRepair\(p,t,expected\)/);
});
test('world placement followed by failed ledger completion is reconciled with no second charge',()=>{
 const f=fixture('shelter');f.register();finish(f);const {pos}=damage(f),goods=f.t.data.goods;
 f.onSave(()=>{f.onSave(()=>{});f.failSave('before')});assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'uncertain');assert.equal(f.blocks.get(f.key(pos)),'minecraft:oak_planks');assert.equal(f.t.data.goods,goods-1);assert.equal(f.api.status(f.t).repair.index,0);assert.equal(f.api.finishRepair(f.p,f.t,f.raw()),'repaired');assert.equal(f.t.data.goods,goods-1);
});
test('simultaneous stale participants cannot charge or place the same repair twice',()=>{
 const f=fixture('farm');f.register();finish(f);damage(f);const expected=f.raw(),goods=f.t.data.goods;assert.equal(f.api.startRepair(f.p,f.t,0,expected),'repaired');assert.equal(f.api.startRepair(f.p,f.t,0,expected),'changed');assert.equal(f.t.data.goods,goods-1);
});
test('cancelling a whole facility explicitly forfeits an outstanding repair reservation',()=>{
 const f=fixture('farm');f.register();finish(f);damage(f);f.failBlock('before');assert.equal(f.api.startRepair(f.p,f.t,0,f.raw()),'uncertain');const goods=f.t.data.goods;assert.equal(f.api.abandon(f.p,f.t,f.raw()),true);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(f.t.data.goods,goods);assert.equal(f.api.finishRepair(f.p,f.t,f.raw()),'missing');
});
function uiFixture(f,answers,hook=()=>{}){
 const pages=[],notices=[],reports=[],ctx={world:{getDynamicProperty:()=>f.raw()},near:()=>f.p.isValid,form:async(_p,title,body,rows)=>{pages.push({title,body,rows});hook(title);return answers.shift()},recoveryBuild:f.api,notice:(_p,msg)=>notices.push(msg),report:(...x)=>reports.push(x)};
 return {pages,notices,reports,run:()=>openFacilityRepair(f.p,f.t,ctx)};
}
test('upkeep UI pages through all candidates and confirms a single selected repair',async()=>{
 const f=fixture('shelter');f.register();finish(f);for(let i=0;i<15;i++)damage(f,i);const before=f.t.data.goods,u=uiFixture(f,[13,0,0]);await u.run();assert.equal(u.pages.length,3);assert.match(u.pages[1].body,/2\/2/);assert.equal(f.t.data.goods,before-1);const b=recoveryBlueprint('shelter')[12],pos={x:at.x+b.x,y:at.y+b.y,z:at.z+b.z};assert.equal(f.blocks.get(f.key(pos)),b.type);assert.equal(f.api.repairSurvey(f.t).candidates.length,14);assert.ok(u.notices.at(-1).includes('1箇所'));
});
test('upkeep UI cancellation and stale confirmations never spend supplies',async()=>{
 for(const answers of [[undefined],[0,1],[0,undefined]]){const f=fixture('farm');f.register();finish(f);damage(f);const before=f.raw(),u=uiFixture(f,answers);await u.run();assert.equal(f.raw(),before);}
 const f=fixture('farm');f.register();finish(f);damage(f);const goods=f.t.data.goods,u=uiFixture(f,[0,0],title=>{if(title.includes('この1箇所'))f.save({...f.t.data,goods:goods-1})});await u.run();assert.equal(f.t.data.goods,goods-1);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(f.api.repairSurvey(f.t).candidates.length,1);
});
test('upkeep UI explicitly confirms continuation or forfeiture of a paid reservation',async()=>{
 for(const choice of [0,1]){const f=fixture('farm');f.register();finish(f);damage(f);const goods=f.t.data.goods;f.failBlock('before');f.api.startRepair(f.p,f.t,0,f.raw());const u=uiFixture(f,[choice,0]);await u.run();assert.equal(f.t.data.goods,goods-1);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(f.api.repairSurvey(f.t).candidates.length,choice===0?0:1);assert.equal(u.pages.length,2);}
});
test('upkeep UI handles form errors without performing a repair',async()=>{
 const f=fixture('farm');f.register();finish(f);damage(f);const goods=f.t.data.goods,u=uiFixture(f,[0],()=>{throw Error('form failure')});await u.run();assert.equal(f.t.data.goods,goods);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(u.reports.length,1);
});
function batchFixture(f,answers=[0,1,0],hook=()=>{}){
 const pages=[],notices=[],reports=[];let active=false,near=true;
 const ctx={world:{getDynamicProperty:()=>f.raw()},read:t=>structuredClone(t.data),near:()=>near,busy:()=>active,form:async(_p,title,body,rows)=>{pages.push({title,body,rows});hook(title);return answers.shift()},recoveryBuild:f.api,notice:(_p,msg)=>notices.push(msg),report:(...x)=>reports.push(x)};
 return {pages,notices,reports,ctx,active:x=>active=x,near:x=>near=x,run:()=>openFacilityRepairBatch(f.p,f.t,ctx)};
}
test('batch upkeep repairs exactly the confirmed 1, 3 or 6 missing cells using shared goods',async()=>{
 for(const [choice,n] of [[0,1],[1,3],[2,6]]){const f=fixture();f.register();finish(f);for(let i=0;i<8;i++)damage(f,i);const goods=f.t.data.goods,u=batchFixture(f,[0,choice,0]);await u.run();assert.equal(f.t.data.goods,goods-n);assert.equal(f.api.repairSurvey(f.t).candidates.length,8-n);assert.equal(f.api.status(f.t).repair,undefined);assert.match(u.notices.at(-1),new RegExp(`${n}箇所の完了`));assert.match(u.pages[2].body,new RegExp(`最大${n}`));for(let i=0;i<n;i++){const b=recoveryBlueprint('shelter')[i];assert.equal(f.blocks.get(f.key({x:at.x+b.x,y:at.y+b.y,z:at.z+b.z})),b.type);}}
});
test('batch is limited to previewed target set and material type; fewer targets spend only their actual count',async()=>{
 const f=fixture('shelter');f.register();finish(f);const old=damage(f,0),later=damage(f,1),glassIndex=recoveryBlueprint('shelter').findIndex(x=>x.type==='minecraft:glass'),glass=damage(f,glassIndex),u=batchFixture(f,[1,2,0]);
 // Sort puts glass before oak; a newly removed block after confirmation must not be added.
 u.ctx.form=async(_p,title,body,rows)=>{u.pages.push({title,body,rows});if(title.includes('順に手入れ'))damage(f,2);return [1,2,0][u.pages.length-1]};await u.run();assert.equal(f.t.data.goods,28);assert.equal(f.blocks.get(f.key(old.pos)),'minecraft:oak_planks');assert.equal(f.blocks.get(f.key(later.pos)),'minecraft:oak_planks');assert.equal(f.blocks.get(f.key(glass.pos)),'minecraft:air');assert.equal(f.api.repairSurvey(f.t).candidates.length,2);assert.match(u.pages[2].body,/2箇所/);
});
test('unfinished, pending, unsafe mode, battle, missing candidates or insufficient stock never spend',async()=>{
 for(const why of ['missing','unfinished','pending','creative','war','busy','unloaded','empty','goods']){const f=fixture();if(why!=='missing')f.register();if(!['missing','unfinished'].includes(why))finish(f);if(!['missing','unfinished','empty'].includes(why))damage(f);if(why==='pending'){f.failBlock('before');f.api.startRepair(f.p,f.t,0,f.raw())}if(why==='creative')f.p.getGameMode=()=>GameMode.Creative;if(why==='war')f.save({...f.t.data,warBattle:{id:2}});if(why==='unloaded')f.unloaded(true);if(why==='goods')f.save({...f.t.data,goods:0});const before=f.raw(),u=batchFixture(f);if(why==='busy')u.active(true);await u.run();assert.equal(f.raw(),before,why);assert.ok(!u.notices.some(x=>x.includes('箇所の完了を確認しました')),why);if(why==='pending')assert.match(u.notices.at(-1),/予約/);}
});
test('cancelled forms and stale ledger, actor, mode, bell or war do not spend',async()=>{
 for(const why of ['close1','close2','cancel','goods','identity','mode','move','dimension','bell','busy','war','block']){const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);let u;const hook=title=>{if(!title.includes('順に手入れ'))return;if(why==='goods')f.save({...f.t.data,goods:29});if(why==='identity')f.p.id='other';if(why==='mode')f.p.getGameMode=()=>GameMode.Creative;if(why==='move')f.p.location.x=30;if(why==='dimension')f.p.dimension={id:'other'};if(why==='bell')f.blocks.set(f.key(bell),'minecraft:air');if(why==='busy')u.active(true);if(why==='war')f.save({...f.t.data,warBattle:{id:2}});if(why==='block')f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest');};u=batchFixture(f,why==='close1'?[undefined]:why==='close2'?[0,undefined]:why==='cancel'?[0,1,1]:[0,1,0],hook);await u.run();assert.equal(f.t.data.goods,why==='goods'?29:30,why);assert.equal(f.api.status(f.t).repair,undefined,why);assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),why==='block'?'minecraft:chest':'minecraft:air',why);}
});
test('occupancy, monsters, invalid support and crops stop a batch without overwriting',async()=>{
 for(const why of ['actor','monster','floor','crop']){const f=fixture('farm');f.register();finish(f);let i=0;if(why==='crop')i=recoveryBlueprint('farm').findIndex(x=>x.type==='minecraft:dirt');const a=damage(f,i);if(why==='actor')f.others([{location:{...a.pos},isValid:true}]);if(why==='monster')f.monsters([{location:bell,isValid:true}]);if(why==='floor')f.blocks.set(f.key({x:a.pos.x,y:at.y,z:a.pos.z}),'minecraft:water');if(why==='crop')f.blocks.set(f.key({...a.pos,y:a.pos.y+1}),'minecraft:wheat');const before=f.t.data.goods,u=batchFixture(f,[0,0,0]);await u.run();assert.equal(f.t.data.goods,before,why);assert.equal(f.blocks.get(f.key(a.pos)),'minecraft:air',why);assert.match(u.notices.at(-1),/停止/,why);if(why==='crop')assert.equal(f.blocks.get(f.key({...a.pos,y:a.pos.y+1})),'minecraft:wheat');}
});
test('after first success a changed next cell or new threat stops without later writes',async()=>{
 for(const why of ['cell','monster','ledger','identity']){const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);let writes=0;f.onSave(()=>{if(++writes!==2)return;f.onSave(()=>{});if(why==='cell')f.blocks.set(f.key({x:8,y:80,z:1}),'minecraft:chest');if(why==='monster')f.monsters([{location:bell,isValid:true}]);if(why==='ledger')f.save({...f.t.data,goods:20});if(why==='identity')f.p.id='new'});const u=batchFixture(f);await u.run();assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:oak_planks',why);assert.equal(f.blocks.get(f.key({x:8,y:80,z:1})),why==='cell'?'minecraft:chest':'minecraft:air',why);assert.equal(f.blocks.get(f.key({x:8,y:80,z:2})),'minecraft:air',why);assert.match(u.notices.at(-1),/停止/,why);}
});
test('ambiguous block or ledger failures stop and preserve paid single-cell reservation for explicit recovery',async()=>{
 for(const failure of ['block-before','block-after','save-after','save-before']){const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);if(failure.startsWith('block-'))f.failBlock(failure.slice(6));else f.failSave(failure.slice(5));const u=batchFixture(f);await u.run();assert.match(u.notices.at(-1),/停止/,failure);assert.equal(f.blocks.get(f.key({x:8,y:80,z:1})),'minecraft:air',failure);if(failure==='save-before'){assert.equal(f.t.data.goods,30);assert.equal(f.api.status(f.t).repair,undefined);}else{assert.equal(f.t.data.goods,29);assert.equal(f.api.status(f.t).repair.index,0);}assert.ok(!u.notices.at(-1).includes('完了を確認しました'));}
});
test('two simultaneous confirmations against the same snapshot cannot spend twice',async()=>{
 const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);let wait=0,release;const gate=new Promise(r=>release=r),u=batchFixture(f);u.ctx.form=async(_p,title)=>{if(title.includes('建材'))return 0;if(title.includes('件数'))return 1;wait++;await gate;return 0};const a=u.run(),b=u.run();await new Promise(r=>setImmediate(r));assert.equal(wait,2);release();await Promise.all([a,b]);assert.equal(f.t.data.goods,27);assert.equal(f.api.repairSurvey(f.t).candidates.length,0);assert.equal(u.notices.filter(x=>x.includes('箇所の完了を確認しました')).length,1);
});
test('batch entry is separate and retains the existing one-cell and reservation controls',async()=>{
 const fs=await import('node:fs'),main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(main,/choice===7\)return openFacilityRepair\(/);assert.match(main,/choice===8\)return openFacilityRepairBatch\(/);assert.match(main,/完成施設のまとめ手入れ/);
});
test('invalid survey data and thrown forms or reads fail closed before any write',async()=>{
 for(const why of ['duplicate','type','count','form','read']){const f=fixture();f.register();finish(f);damage(f);const u=batchFixture(f),old=f.raw(),repair=f.api;let calls=0;
 if(why==='form')u.ctx.form=async()=>{throw Error('form')};else if(why==='read')u.ctx.read=()=>{throw Error('read')};else u.ctx.recoveryBuild={...repair,repairSurvey:()=>{const x=repair.repairSurvey(f.t),a=x.candidates[0];if(why==='duplicate')x.candidates.push({...a});if(why==='type')a.type='hakkai:unsafe';if(why==='count')x.candidates=Array.from({length:201},(_,i)=>({...a,index:i}));return x},startRepair:()=>{calls++;return 'repaired'}};
 await u.run();assert.equal(f.raw(),old,why);assert.equal(calls,0,why);assert.equal(u.reports.length,1,why);
 }
});
test('reported success is not enough to continue if expected goods or ledger write is absent',async()=>{
 const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);const u=batchFixture(f),old=f.raw();let calls=0;u.ctx.recoveryBuild={...f.api,startRepair:()=>{calls++;return 'repaired'}};await u.run();assert.equal(calls,1);assert.equal(f.raw(),old);assert.match(u.notices.at(-1),/記録や位置が変わったため停止/);
});
test('interruption after a successful item reports partial completion and never retries',async()=>{
 const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);const u=batchFixture(f);let calls=0;u.ctx.recoveryBuild={...f.api,startRepair:(...args)=>{if(++calls===2)throw Error('unknown native failure');return f.api.startRepair(...args)}};await u.run();assert.equal(calls,2);assert.equal(f.t.data.goods,29);assert.match(u.notices.at(-1),/完了確認1箇所/);assert.match(u.notices.at(-1),/停止/);assert.equal(f.api.repairSurvey(f.t).candidates.length,2);assert.equal(u.reports.length,1);
});
test('old blueprint versions use their original repair cell types without changing project metadata',async()=>{
 for(const version of [1,2]){const f=fixture('lighting');f.register();if(version===1)f.save({...f.t.data,lifeRecoveryBuild:{...f.t.data.lifeRecoveryBuild,v:1}});finish(f);const blue=recoveryBlueprint('lighting',version),idx=blue.length-1,a=damage(f,idx),u=batchFixture(f,[0,0,0]);await u.run();assert.equal(f.blocks.get(f.key(a.pos)),version===1?'minecraft:glass':'minecraft:glowstone');assert.equal(f.api.status(f.t).v,version);assert.equal(f.t.data.goods,29);}
});
test('facility menu opens batch with the same bell, fresh ledger and repair engine',async()=>{
 const fs=await import('node:fs'),vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');const code=src.slice(src.indexOf('async function recoveryBuildMenu('),src.indexOf('async function townWarMenu('));const f=fixture(),calls=[];const c={freshWarTown:t=>t.data,recoveryBuild:f.api,world:{getDynamicProperty:()=>f.raw()},ns:'hakkai:',form:async()=>8,notice:()=>{},report:()=>{},openFacilityRepairBatch:(p,t,ctx)=>calls.push({p,t,ctx})};vm.createContext(c);vm.runInContext(code,c);const near=()=>true;await c.recoveryBuildMenu(f.p,f.t,near);assert.equal(calls.length,1);assert.equal(calls[0].p,f.p);assert.equal(calls[0].t,f.t);assert.equal(calls[0].ctx.read,c.freshWarTown);assert.equal(calls[0].ctx.recoveryBuild,f.api);assert.equal(calls[0].ctx.near,near);
});
test('conflicting edits after reservation remain untouched and leave paid reservation for single-cell management',async()=>{
 const f=fixture();f.register();finish(f);for(let i=0;i<3;i++)damage(f,i);f.onSave(()=>{f.onSave(()=>{});f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:chest')});const u=batchFixture(f);await u.run();assert.equal(f.t.data.goods,29);assert.equal(f.api.status(f.t).repair.index,0);assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:chest');assert.equal(f.blocks.get(f.key({x:8,y:80,z:1})),'minecraft:air');assert.match(u.notices.at(-1),/完了確認0箇所/);assert.equal(f.api.abandonRepair(f.p,f.t,f.raw()),true);assert.equal(f.t.data.goods,29);
});
test('matching block supplied by another player after reservation is acknowledged once, with no refund',async()=>{
 const f=fixture();f.register();finish(f);damage(f);f.onSave(()=>{f.onSave(()=>{});f.blocks.set(f.key({x:8,y:80,z:0}),'minecraft:oak_planks')});const u=batchFixture(f,[0,0,0]);await u.run();assert.equal(f.t.data.goods,29);assert.equal(f.api.status(f.t).repair,undefined);assert.equal(f.blocks.get(f.key({x:8,y:80,z:0})),'minecraft:oak_planks');assert.match(u.pages[2].body,/備蓄は戻りません/);assert.match(u.notices.at(-1),/1箇所の完了/);
});
test('even the last operation refuses success if the ledger changes during post-write validation',async()=>{
 const f=fixture();f.register();finish(f);damage(f);const u=batchFixture(f,[0,0,0]);let reads=0;u.ctx.read=t=>{if(t.data.goods===29&&++reads===6)f.save({...t.data,goods:20});return structuredClone(t.data)};await u.run();assert.equal(f.t.data.goods,20);assert.match(u.notices.at(-1),/停止/);assert.match(u.notices.at(-1),/完了確認1箇所/);assert.doesNotMatch(u.notices.at(-1),/箇所の完了を確認しました/);
});
