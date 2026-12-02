import {test} from 'node:test';import assert from 'node:assert/strict';
import {createVillageResettle,readRebuild,REBUILD_WORK,NEWCOMER_COST,NEWCOMER_INTERVAL,NEWCOMER_MAX} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_resettle.js';

const key=p=>`${p.x},${p.y},${p.z}`;
function fixture({goods=20,damage=[],newcomers=0}={}){
 const blocks=new Map(),villagers=[],messages=[],spawned=[];let t=0,day=true,ledger={goods,warDamage:damage,warNewcomers:newcomers},busy=false,unloaded=new Set();
 const d={id:'minecraft:overworld',isChunkLoaded:p=>!unloaded.has(key({x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)})),
  getBlock:p=>{const k=key(p);return {get typeId(){return blocks.get(k)??'minecraft:air';},get isAir(){return (blocks.get(k)??'minecraft:air')==='minecraft:air';},setPermutation(v){blocks.set(k,v.id);}};},
  getEntities:({location,maxDistance})=>villagers.filter(e=>e.isValid&&Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance),
  spawnParticle(){},playSound(){}};
 const town={key:'town:x',d,l:{x:0,y:64,z:0}};
 const villager=(x,z,baby=false)=>{const e={id:'v'+villagers.length,typeId:'minecraft:villager_v2',isValid:true,location:{x,y:64,z},getComponent:n=>n==='minecraft:is_baby'&&baby?{}:undefined};villagers.push(e);return e;};
 // Walking: each push moves the villager 0.25 blocks.
 const walk=(e,dx,dz)=>{const r=Math.hypot(dx,dz);e.location={x:e.location.x+dx/r*.25,y:e.location.y,z:e.location.z+dz/r*.25};return true;};
 const sys=createVillageResettle({now:()=>t,record:()=>JSON.parse(JSON.stringify(ledger)),save:(_t,v)=>{ledger=JSON.parse(JSON.stringify(v));},resolve:id=>({id}),citizens:()=>villagers.filter(v=>v.isValid),walk,busy:()=>busy,tell:(_t,m)=>messages.push(m),
  spawnNewcomer:()=>{const e=villager(22,0);spawned.push(e);return e;},daytime:()=>day});
 const run=n=>{for(let i=0;i<n;i++){t++;sys.tick();}};
 return {sys,town,blocks,villagers,villager,messages,spawned,run,ledger:()=>ledger,setBusy:v=>busy=v,setDay:v=>day=v,unloaded,d};
}

test('a villager walks to each war-damaged spot and rebuilds it, paying 1 village stock per block',()=>{
 const damage=[{x:6,y:64,z:0,type:'minecraft:oak_planks'},{x:6,y:65,z:0,type:'minecraft:glass'},{x:-5,y:64,z:3,type:'minecraft:cobblestone'}];
 const f=fixture({goods:10,damage});const worker=f.villager(0,0),baby=f.villager(5,0,true);
 f.sys.track(f.town);f.run(10);
 assert.ok(f.messages.some(m=>m.includes('再建を始めました')&&m.includes('残り3箇所')));
 const start={...worker.location};f.run(80);
 assert.ok(Math.hypot(worker.location.x-start.x,worker.location.z-start.z)>1,'the worker walked');
 assert.deepEqual(baby.location,{x:5,y:64,z:0},'babies do not work');
 f.run(1200);
 assert.equal(f.blocks.get('6,64,0'),'minecraft:oak_planks');assert.equal(f.blocks.get('6,65,0'),'minecraft:glass');assert.equal(f.blocks.get('-5,64,3'),'minecraft:cobblestone');
 assert.equal(f.ledger().goods,7);assert.deepEqual(f.ledger().warDamage,[]);assert.equal(f.ledger().warRebuilt,3);
 assert.ok(f.messages.some(m=>m.includes('再建を終えました（3箇所・備蓄-3）')));
});

test('work takes time; filled and unloaded spots are never overwritten',()=>{
 const damage=[{x:2,y:64,z:0,type:'minecraft:oak_planks'},{x:3,y:64,z:0,type:'minecraft:oak_planks'},{x:40,y:64,z:0,type:'minecraft:oak_planks'}];
 const f=fixture({damage});f.villager(1,0);
 f.blocks.set('3,64,0','minecraft:dirt');f.unloaded.add('40,64,0');
 f.sys.track(f.town);f.run(10+REBUILD_WORK-10);assert.equal(f.blocks.get('2,64,0'),undefined,'still working');
 f.run(400);
 assert.equal(f.blocks.get('2,64,0'),'minecraft:oak_planks');assert.equal(f.blocks.get('3,64,0'),'minecraft:dirt');
 assert.deepEqual(f.ledger().warDamage.map(x=>x.x),[40],'a filled spot leaves the list, an unloaded one stays');assert.equal(f.ledger().goods,19);
});

test('no stock or a running battle pauses the rebuilding',()=>{
 const f=fixture({goods:0,damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}]});f.villager(1,0);
 f.sys.track(f.town);f.run(300);assert.equal(f.blocks.get('2,64,0'),undefined);assert.ok(f.messages.some(m=>m.includes('休止')));
 const g=fixture({damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}]});g.villager(1,0);g.setBusy(true);
 g.sys.track(g.town);g.run(300);assert.equal(g.blocks.get('2,64,0'),undefined);g.setBusy(false);g.run(300);assert.equal(g.blocks.get('2,64,0'),'minecraft:oak_planks');
});

test('newcomers replace the fallen after rebuilding, one per minute in daytime, and walk to the bell',()=>{
 const f=fixture({goods:30,damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}],newcomers:2});f.villager(1,0);
 f.sys.track(f.town);f.run(20);assert.equal(f.spawned.length,0,'rebuilding first');
 f.run(400);assert.equal(f.blocks.get('2,64,0'),'minecraft:oak_planks');
 assert.equal(f.spawned.length,1);assert.equal(f.ledger().warNewcomers,1);assert.equal(f.ledger().warArrived,1);assert.equal(f.ledger().goods,30-1-NEWCOMER_COST);
 assert.ok(f.messages.some(m=>m.includes('新しい住民が村にやって来ました（あと1人')));
 const e=f.spawned[0];f.run(200);assert.ok(Math.hypot(e.location.x,e.location.z)<10,'walked toward the bell');
 f.setDay(false);f.run(NEWCOMER_INTERVAL+20);assert.equal(f.spawned.length,1,'not at night');
 f.setDay(true);f.run(20);assert.equal(f.spawned.length,2);assert.equal(f.ledger().warNewcomers,0);
 f.run(NEWCOMER_INTERVAL*2);assert.equal(f.spawned.length,2);
 assert.equal(readRebuild({warNewcomers:99}).newcomers,NEWCOMER_MAX);
});

test('newcomers need village stock; a failed arrival refunds the ledger',()=>{
 const f=fixture({goods:NEWCOMER_COST-1,newcomers:1});f.sys.track(f.town);f.run(30);
 assert.equal(f.spawned.length,0);assert.ok(f.messages.some(m=>m.includes('迎えられません')));
 const g=fixture({goods:10,newcomers:1});
 const sys=createVillageResettle({now:(()=>{let t=0;return ()=>t+=1;})(),record:()=>JSON.parse(JSON.stringify(g.ledger())),save:(_t,v)=>{Object.assign(g.ledger(),v);},resolve:id=>({id}),citizens:()=>[],walk:()=>true,spawnNewcomer:()=>undefined});
 sys.track(g.town);for(let i=0;i<40;i++)sys.tick();
 assert.equal(g.ledger().goods,10);assert.equal(g.ledger().warNewcomers,1);
});
