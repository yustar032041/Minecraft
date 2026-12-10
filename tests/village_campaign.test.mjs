import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode,Difficulty} from '@minecraft/server';
import {setupVillageRebuild} from '../addons/hakkai/BehaviorPack/scripts/village_rebuild.js';
import {setupVillageOutpost} from '../addons/hakkai/BehaviorPack/scripts/village_outpost.js';
import {setupVillageCampaign} from '../addons/hakkai/BehaviorPack/scripts/village_campaign.js';

function fixture(){
 const props=new Map(),blocks=new Map(),players=[],entities=[],msgs=[],errors=[],system={currentTick:0};let absolute=0,counter=0,loaded=true,writes=0;
 const k=p=>`${p.x},${p.y},${p.z}`;
 function block(p,type='minecraft:air',states={}){const b={location:{...p},typeId:type,states:{...states},get isAir(){return this.typeId==='minecraft:air'},get permutation(){return {getAllStates:()=>({...this.states})}},setType(x){this.typeId=x;this.states={};writes++},setPermutation(x){this.typeId=x.id;this.states={...x.states};writes++}};blocks.set(k(p),b);return b;}
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:p=>blocks.get(k(p))??block(p,p.y===79?'minecraft:stone':'minecraft:air'),getPlayers:(q={})=>players.filter(e=>e.isValid&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance)),getEntities:(q={})=>entities.filter(e=>e.isValid&&(!q.families||q.families.every(f=>e.families?.includes(f)))&&(!q.tags||q.tags.every(x=>e.tags?.has(x)))&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance)),spawnEntity(type,at){const e={id:'e'+(++counter),isValid:true,typeId:type,location:{...at},dimension:d,tags:new Set(),families:['monster'],addTag(x){this.tags.add(x)},hasTag(x){return this.tags.has(x)},remove(){this.isValid=false}};entities.push(e);return e;}};
 const p={id:'p',isValid:true,dimension:d,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,sendMessage:m=>msgs.push(m)};players.push(p);
 const town={key:'town:minecraft:overworld:0:80:0',l:{x:0,y:80,z:0},d,data:{goods:50,warWins:3}};block(town.l,'minecraft:bell');
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),getDimension:()=>d,getAbsoluteTime:()=>absolute,getDifficulty:()=>Difficulty.Normal,gameRules:{doMobSpawning:true}};
 const read=t=>JSON.parse(props.get('hakkai:'+t.key)??JSON.stringify(t.data));const save=(t,data)=>{props.set('hakkai:'+t.key,JSON.stringify(data));t.data=data};
 return {props,world,system,town,d,p,players,entities,msgs,errors,block,read,save,setAbs:x=>absolute=x,setLoaded:x=>loaded=x,writes:()=>writes,report:(...x)=>errors.push(x)};
}
test('reconstruction snapshots only safe material and preserves block states, goods and occupancy',()=>{
 const f=fixture(),a={x:3,y:80,z:0},b={x:4,y:80,z:0};f.block(a,'minecraft:oak_planks',{axis:'x'});const wall=f.block(b,'minecraft:stone_bricks');
 const rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),report:f.report});
 assert.equal(rebuild.capture(f.town,a,b),'ok');assert.equal(rebuild.enable(f.town,true),true);wall.setType('minecraft:air');f.p.location={x:10,y:80,z:0};
 assert.equal(rebuild.tick(f.town),'repaired');assert.equal(wall.typeId,'minecraft:stone_bricks');assert.equal(f.read(f.town).goods,49);
 f.d.getBlock(a).setType('minecraft:air');f.p.location={...a};assert.equal(rebuild.tick(f.town),'occupied');f.p.location={x:10,y:80,z:0};assert.equal(rebuild.tick(f.town),'repaired');assert.deepEqual(f.d.getBlock(a).states,{axis:'x'});assert.equal(f.read(f.town).goods,48);
 wall.setType('minecraft:diamond_block');f.d.getBlock(a).setType('minecraft:air');assert.equal(rebuild.tick(f.town),'modified');assert.equal(f.read(f.town).goods,48);
 assert.equal(rebuild.enable(f.town,false),true);assert.equal(rebuild.tick(f.town),'disabled');
});
test('snapshot rejects containers, large and unloaded areas and does not start during battle',()=>{
 const f=fixture(),a={x:3,y:80,z:0};f.block(a,'minecraft:chest');let busy=false;const rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),busy:()=>busy});
 assert.equal(rebuild.capture(f.town,a,a),'unsupported');f.block(a,'minecraft:oak_planks');assert.equal(rebuild.capture(f.town,a,{x:15,y:80,z:0}),'size');f.setLoaded(false);assert.equal(rebuild.capture(f.town,a,a),'unloaded');f.setLoaded(true);busy=true;assert.equal(rebuild.capture(f.town,a,a),'invalid');assert.equal(rebuild.enable(f.town,true),false);
});
test('interrupted paid reconstruction resumes without charging again and stops when paused',()=>{
 const f=fixture(),a={x:3,y:80,z:0},wall=f.block(a,'minecraft:oak_planks'),rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),report:f.report});
 rebuild.capture(f.town,a,a);rebuild.enable(f.town,true);wall.setType('minecraft:air');f.p.location={x:10,y:80,z:0};let fail=true;const normal=wall.setPermutation;wall.setPermutation=function(x){if(fail){fail=false;throw Error('write failed')}normal.call(this,x)};
 assert.equal(rebuild.tick(f.town),'error');assert.equal(f.read(f.town).goods,49);assert.equal(f.read(f.town).warRebuild.pending,0);assert.equal(rebuild.tick(f.town),'repaired');assert.equal(f.read(f.town).goods,49);
});
test('outpost requires a clear explicitly chosen site, builds gradually, then uses two real waves and rewards once',()=>{
 const f=fixture(),camp=setupVillageOutpost({world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p,report:f.report});
 const floor={x:70,y:79,z:0};f.p.location={x:76,y:80,z:0};f.block({x:69,y:80,z:0},'minecraft:chest');assert.equal(camp.register(f.p,f.town,'realm_4',floor),'blocked');f.block({x:69,y:80,z:0},'minecraft:air');
 assert.equal(camp.register(f.p,f.town,'realm_4',floor),'ok');assert.equal(camp.register(f.p,f.town,'mixed',floor),'invalid');
 for(let i=0;i<100&&camp.load().phase==='building';i++){const n=f.writes();f.system.currentTick+=10;camp.tick(f.system.currentTick);assert.ok(f.writes()-n<=1);}
 assert.equal(camp.load().phase,'ready');assert.equal(f.d.getBlock({x:70,y:80,z:0}).typeId,'minecraft:stone_bricks');
 assert.equal(camp.start(f.p),true);assert.equal(camp.clear(),false);
 for(let t=f.system.currentTick;t<9000&&camp.active();t+=10){f.system.currentTick=t;camp.tick(t);for(const e of f.entities.filter(e=>e.isValid)){camp.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(camp.active(),false);assert.equal(camp.load().phase,'defeated');assert.equal(f.entities.length,7);assert.equal(f.read(f.town).goods,65);assert.equal(f.read(f.town).warSuppressed.faction,'realm_4');assert.equal(camp.start(f.p),false);assert.equal(camp.clear(),true);assert.equal(f.d.getBlock({x:70,y:80,z:0}).typeId,'minecraft:stone_bricks');
});
test('outpost battle restart removes surviving tagged enemies and does not award victory',()=>{
 const f=fixture(),args={world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p,report:f.report};let camp=setupVillageOutpost(args);f.p.location={x:76,y:80,z:0};camp.register(f.p,f.town,'mixed',{x:70,y:79,z:0});
 for(let i=0;i<100&&camp.load().phase==='building';i++){f.system.currentTick+=10;camp.tick(f.system.currentTick);}camp.start(f.p);f.system.currentTick+=100;camp.tick(f.system.currentTick);assert.equal(f.entities.length,1);
 camp=setupVillageOutpost(args);camp.tick(f.system.currentTick+10);assert.equal(f.entities[0].isValid,false);assert.equal(camp.load().phase,'ready');assert.equal(f.read(f.town).goods,50);
});
test('automatic war is opt-in, waits for continuous player presence and consumes a durable cooldown',()=>{
 const f=fixture();let active=false,starts=[];const war={active:()=>active,start:(t,p,o)=>{starts.push(o);active=true;return true}},campaign=setupVillageCampaign({world:f.world,system:f.system,read:f.read,save:f.save,war,report:f.report});
 f.setAbs(100);assert.equal(campaign.configure(f.town,true,{faction:'realm_2',tier:2}),true);f.setAbs(6100);campaign.tick(f.town);assert.equal(starts.length,0);assert.ok(f.msgs.some(x=>x.includes('60秒')));
 f.system.currentTick=1500;campaign.tick(f.town);assert.equal(starts.length,0,'gap must re-arm warning');
 for(let tick=1575;tick<=2700;tick+=75){f.system.currentTick=tick;campaign.tick(f.town);}assert.equal(starts.length,1);assert.equal(starts[0].faction,'realm_2');assert.equal(f.read(f.town).warCampaign.due,30100);
 active=false;f.system.currentTick=3000;campaign.tick(f.town);assert.equal(starts.length,1);assert.equal(campaign.configure(f.town,false),true);f.setAbs(50000);campaign.tick(f.town);assert.equal(starts.length,1);
});
test('outpost suppression delays automatic attacks by its faction without damaging offscreen villages',()=>{
 const f=fixture(),starts=[],war={active:()=>false,start:(_t,_p,o)=>starts.push(o)},campaign=setupVillageCampaign({world:f.world,system:f.system,read:f.read,save:f.save,war});campaign.configure(f.town,true,{faction:'undead',tier:1});
 f.save(f.town,{...f.read(f.town),warSuppressed:{faction:'undead',until:50000}});f.setAbs(6000);campaign.tick(f.town);assert.equal(f.msgs.length,0);f.setAbs(50000);f.p.isValid=false;campaign.tick(f.town);assert.equal(starts.length,0);f.p.isValid=true;campaign.tick(f.town);assert.ok(f.msgs.some(x=>x.includes('60秒')));
});
test('reconstruction tolerates a block write that mutates and throws without double spending',()=>{
 const f=fixture(),a={x:3,y:80,z:0},wall=f.block(a,'minecraft:oak_planks'),rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),report:f.report});
 rebuild.capture(f.town,a,a);rebuild.enable(f.town,true);wall.setType('minecraft:air');f.p.location={x:10,y:80,z:0};const normal=wall.setPermutation;wall.setPermutation=function(x){normal.call(this,x);throw Error('after mutation')};
 assert.equal(rebuild.tick(f.town),'error');assert.equal(wall.typeId,'minecraft:oak_planks');assert.equal(f.read(f.town).goods,49);assert.equal(rebuild.tick(f.town),'recovered');assert.equal(f.read(f.town).goods,49);
});
test('stopping automation remains possible in combat and discards a reserved rebuild charge safely',()=>{
 const f=fixture(),a={x:3,y:80,z:0};f.block(a,'minecraft:oak_planks');let busy=false;
 const rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),busy:()=>busy});rebuild.capture(f.town,a,a);rebuild.enable(f.town,true);
 f.save(f.town,{...f.read(f.town),warRebuild:{enabled:true,pending:0},goods:49});busy=true;assert.equal(rebuild.enable(f.town,false),true);assert.equal(f.read(f.town).warRebuild.pending,undefined);assert.equal(f.read(f.town).goods,49);
 const war={active:()=>busy,start:()=>{}},campaign=setupVillageCampaign({world:f.world,system:f.system,read:f.read,save:f.save,war});f.save(f.town,{...f.read(f.town),warCampaign:{enabled:true,faction:'mixed',tier:1,due:100}});assert.equal(campaign.configure(f.town,false),true);assert.equal(f.read(f.town).warCampaign.enabled,false);
});
test('restart resets the autonomous warning and outpost combat cannot be cleared before cleanup',()=>{
 const f=fixture();const war={active:()=>false,start:()=>{throw Error('should not start')}},args={world:f.world,system:f.system,read:f.read,save:f.save,war};let campaign=setupVillageCampaign(args);campaign.configure(f.town,true,{faction:'mixed',tier:1});f.setAbs(6000);campaign.tick(f.town);
 campaign=setupVillageCampaign(args);f.system.currentTick=5000;campaign.tick(f.town);assert.equal(f.msgs.filter(x=>x.includes('60秒')).length,2);
 const oargs={world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p};let camp=setupVillageOutpost(oargs);f.p.location={x:76,y:80,z:0};camp.register(f.p,f.town,'mixed',{x:70,y:79,z:0});for(let i=0;i<100&&camp.load().phase==='building';i++){f.system.currentTick+=10;camp.tick(f.system.currentTick);}camp.start(f.p);
 camp=setupVillageOutpost(oargs);assert.equal(camp.clear(),false);camp.tick(f.system.currentTick+10);assert.equal(camp.load().phase,'ready');assert.equal(camp.clear(),true);
});
test('outpost construction never overwrites an obstruction introduced after registration',()=>{
 const f=fixture(),camp=setupVillageOutpost({world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p});f.p.location={x:76,y:80,z:0};assert.equal(camp.register(f.p,f.town,'mixed',{x:70,y:79,z:0}),'ok');
 const center=f.block({x:70,y:80,z:0},'minecraft:diamond_block');camp.tick(10);assert.equal(center.typeId,'minecraft:diamond_block');assert.equal(camp.load().index,0);
});
test('construction pauses if an earlier outpost block is removed rather than claiming a complete camp',()=>{
 const f=fixture(),camp=setupVillageOutpost({world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p});f.p.location={x:76,y:80,z:0};camp.register(f.p,f.town,'mixed',{x:70,y:79,z:0});camp.tick(10);assert.equal(camp.load().index,1);
 const marker=f.d.getBlock({x:70,y:80,z:0});marker.setType('minecraft:air');for(let i=0;i<60;i++)camp.tick(20+i*10);assert.equal(camp.load().index,1);assert.equal(camp.load().phase,'building');assert.equal(marker.typeId,'minecraft:air');
});
test('campaign menu requires final informed consent and rejects stale village data',async()=>{
 const vm=(await import('node:vm')).default,fs=(await import('node:fs')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 const code=src.slice(src.indexOf('async function chooseCampaignFaction('),src.indexOf('async function townWarMenu('));
 for(const mode of ['agree','cancel','stale']){
  const town={key:'town',d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:80,z:0}},p={isValid:true,dimension:town.d,location:{...town.l}};let seq=0,ledger='old';const calls=[];
  const ctx={WAR_FACTIONS:{mixed:'混成軍'},WAR_REALMS:[],world:{getDynamicProperty:()=>ledger},villageOutpost:{load:()=>undefined},villageRebuild:{status:()=>({enabled:false,blocks:0})},villageCampaign:{configure:(_t,on,options)=>{calls.push([on,options]);return true}},freshWarTown:()=>({goods:10}),refreshTown:()=>true,dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),report:()=>{},notice:()=>{},ns:'hakkai:',form:async(_p,_title,body)=>{seq++;if(seq===4){assert.match(body,/村人の死亡/);if(mode==='stale')ledger='changed';return mode==='cancel'?1:0;}return 0;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.warStrategyMenu(p,town);assert.equal(calls.length,mode==='agree'?1:0);if(calls.length){assert.equal(calls[0][1].faction,'mixed');assert.equal(calls[0][1].tier,1);}
 }
});
test('building selection requires two corners and explicit confirmation before capture',async()=>{
 const vm=(await import('node:vm')).default,fs=(await import('node:fs')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function chooseCampaignFaction('),src.indexOf('async function townWarMenu('));
 for(const accept of [true,false]){
  const t={d:{id:'minecraft:overworld'},l:{x:0,y:80,z:0}},p={isValid:true,dimension:t.d,location:{x:4,y:80,z:0}},session={warSelection:{kind:'rebuild',town:t,expires:1000}},calls=[];let task;
  const ctx={WAR_FACTIONS:{},state:()=>session,system:{currentTick:1},dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),notice:()=>{},report:()=>{},menu:(_p,fn)=>{task=fn(p)},form:async(_p,_title,body)=>{assert.match(body,/改装前/);return accept?0:1},villageRebuild:{capture:(_t,a,b)=>{calls.push([a,b]);return 'ok'},enable:()=>true}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.warSelectionHit(p,{x:3,y:80,z:0},'minecraft:overworld');assert.equal(calls.length,0);ctx.warSelectionHit(p,{x:5,y:80,z:0},'minecraft:overworld');await task;assert.equal(calls.length,accept?1:0);
 }
});

test('three non-overlapping building snapshots restore round-robin with isolated settings and resources',()=>{
 const f=fixture(),rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states}),report:f.report}),positions=[{x:3,y:80,z:0},{x:5,y:80,z:0},{x:7,y:80,z:0}];
 for(let i=0;i<3;i++){f.block(positions[i],'minecraft:oak_planks');assert.equal(rebuild.capture(f.town,positions[i],positions[i],i),'ok');assert.equal(rebuild.enable(f.town,true,i),true);f.d.getBlock(positions[i]).setType('minecraft:air');}
 f.p.location={x:15,y:80,z:0};for(let i=0;i<3;i++)assert.equal(rebuild.tick(f.town),'repaired');assert.ok(positions.every(pos=>f.d.getBlock(pos).typeId==='minecraft:oak_planks'));assert.equal(f.read(f.town).goods,47);
 assert.equal(rebuild.enable(f.town,false,1),true);assert.equal(rebuild.status(f.town,0).enabled,true);assert.equal(rebuild.status(f.town,1).enabled,false);assert.equal(rebuild.status(f.town,2).enabled,true);
});
test('partial capture deliberately excludes containers and other unsupported blocks, retaining no inventory data',()=>{
 const f=fixture(),a={x:3,y:80,z:0},b={x:4,y:80,z:0},wall=f.block(a,'minecraft:stone_bricks'),chest=f.block(b,'minecraft:chest');
 const rebuild=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states})});
 assert.equal(rebuild.capture(f.town,a,b,1),'unsupported');assert.equal(rebuild.capture(f.town,a,b,1,{partial:true}),'ok');assert.equal(rebuild.status(f.town,1).skipped,1);
 assert.ok(!String(rebuild.version(f.town,1)).includes('chest'));rebuild.enable(f.town,true,1);wall.setType('minecraft:air');chest.setType('minecraft:air');f.p.location={x:12,y:80,z:0};assert.equal(rebuild.tick(f.town),'repaired');assert.equal(chest.typeId,'minecraft:air');assert.equal(wall.typeId,'minecraft:stone_bricks');
});
test('registered regions cannot overlap, stale forms cannot replace records and clear requires a stopped slot',()=>{
 const f=fixture(),a={x:3,y:80,z:0},b={x:5,y:80,z:0};f.block(a,'minecraft:oak_planks');f.block(b,'minecraft:oak_planks');const r=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states})});
 assert.equal(r.capture(f.town,a,a,0),'ok');assert.equal(r.capture(f.town,a,b,1),'overlap');const old=r.version(f.town,1);assert.equal(r.capture(f.town,b,b,1,{expectedSnapshot:old}),'ok');assert.equal(r.capture(f.town,b,b,1,{expectedSnapshot:old}),'changed');
 assert.equal(r.enable(f.town,true,1),true);assert.equal(r.clear(f.town,1),false);assert.equal(r.enable(f.town,false,1),true);assert.equal(r.clear(f.town,1,old),false);assert.equal(r.clear(f.town,1,r.version(f.town,1)),true);assert.equal(r.status(f.town,1).blocks,0);
});
test('larger bounded snapshots accept eleven by nine by eleven but reject over seven hundred twenty-nine blocks',()=>{
 const f=fixture(),r=setupVillageRebuild({world:f.world,read:f.read,save:f.save,resolve:(id,states)=>({id,states})});
 f.block({x:3,y:80,z:0},'minecraft:stone');f.block({x:13,y:88,z:10},'minecraft:stone');assert.equal(r.capture(f.town,{x:3,y:80,z:0},{x:13,y:88,z:10},2),'ok');
 for(let x=3;x<=13;x++)for(let y=80;y<=88;y++)for(let z=0;z<=10;z++)f.block({x,y,z},'minecraft:stone');assert.equal(r.capture(f.town,{x:3,y:80,z:0},{x:13,y:88,z:10},2),'size');
});
test('outpost recognizes an ambiguous victory-state write and never repeats its reward',()=>{
 const f=fixture(),camp=setupVillageOutpost({world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p,report:f.report});f.p.location={x:76,y:80,z:0};camp.register(f.p,f.town,'mixed',{x:70,y:79,z:0});
 for(let i=0;i<100&&camp.load().phase==='building';i++){f.system.currentTick+=10;camp.tick(f.system.currentTick);}camp.start(f.p);
 const write=f.world.setDynamicProperty;let failed=false;f.world.setDynamicProperty=(key,value)=>{write(key,value);if(!failed&&key==='hakkai:war_outpost_v1'&&JSON.parse(value).phase==='defeated'){failed=true;throw Error('saved then failed')}};
 for(let t=f.system.currentTick;t<9000&&camp.active();t+=10){f.system.currentTick=t;camp.tick(t);for(const e of f.entities.filter(e=>e.isValid)){camp.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(failed,true);assert.equal(camp.active(),false);assert.equal(camp.load().phase,'defeated');assert.equal(f.read(f.town).goods,65);
});

test('undead outpost enemies survive village-war load cleanup while tracked and are removed after restart',async()=>{
 const {setupVillageWar,PANDEMIC_ENEMY_TYPES}=await import('../addons/hakkai/BehaviorPack/scripts/village_war.js');const f=fixture();const args={world:f.world,system:f.system,getTown:()=>f.town,readTown:f.read,saveTown:f.save,safeNear:(_d,p)=>p,report:f.report};let camp=setupVillageOutpost(args);const war=setupVillageWar({world:f.world,system:f.system,townRecord:f.read,townSave:f.save,safeNear:(_d,p)=>p,notice:()=>{},report:f.report});
 f.p.location={x:76,y:80,z:0};assert.equal(camp.register(f.p,f.town,'undead',{x:70,y:79,z:0}),'ok');for(let i=0;i<100&&camp.load().phase==='building';i++){f.system.currentTick+=10;camp.tick(f.system.currentTick);}assert.equal(camp.start(f.p),true);
 const original=f.d.spawnEntity;f.d.spawnEntity=(type,at)=>{const e=original.call(f.d,type,at);war.onLoad(e,camp.isSpawning()||camp.isEnemy(e));camp.onLoad(e);return e;};
 for(let i=0;i<15&&!f.entities.some(e=>PANDEMIC_ENEMY_TYPES.includes(e.typeId));i++){f.system.currentTick+=30;camp.tick(f.system.currentTick);}
 const foe=f.entities.find(e=>PANDEMIC_ENEMY_TYPES.includes(e.typeId));assert.ok(foe);assert.equal(foe.isValid,true);war.onLoad(foe,camp.isSpawning()||camp.isEnemy(foe));camp.onLoad(foe);assert.equal(foe.isValid,true);
 camp=setupVillageOutpost(args);war.onLoad(foe,camp.isSpawning()||camp.isEnemy(foe));camp.onLoad(foe);assert.equal(foe.isValid,false);camp.tick(f.system.currentTick+10);assert.equal(camp.load().phase,'ready');
});
