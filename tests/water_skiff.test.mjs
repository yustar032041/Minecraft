import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {GameMode} from '@minecraft/server';
import {setupWaterSkiff,clearSkiffWater,SKIFF_CONTROLLER,SKIFF_TAG,SKIFF_TYPE,SKIFF_LIFETIME} from '../addons/hakkai/BehaviorPack/scripts/water_skiff.js';
const key=p=>`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`,P=(x,y,z)=>({x,y,z});
function fixture(){
 const cells=new Map(),objects=[],messages=[],errors=[],system={currentTick:0},state={busy:false,menu:false};let seq=0,loaded=true,spawnFail=false,mountFail=false,mode=GameMode.Survival,queryHook,spawnHook;
 const block=(id,depth=0)=>({typeId:id,permutation:{getState:k=>k==='liquid_depth'?depth:undefined}}),c={slots:[{typeId:SKIFF_CONTROLLER}],getItem(i){return this.slots[i]}};
 const d={id:'minecraft:overworld',isChunkLoaded:p=>loaded&&!d.unloaded?.has(key(p)),getBlock:p=>cells.get(key(p))??block(Math.floor(p.y)===64?'minecraft:water':'minecraft:air'),getEntities({location,maxDistance}){const values=objects.filter(x=>x.isValid&&Math.hypot(x.location.x-location.x,x.location.y-location.y,x.location.z-location.z)<=maxDistance);queryHook?.();return values},spawnEntity(type,at){if(spawnFail)throw Error('spawn');let riders=[];const tags=new Set();const e={id:'skiff'+ ++seq,typeId:type,isValid:true,dimension:d,location:{...at},tryCount:0,addTag:t=>tags.add(t),hasTag:t=>tags.has(t),getComponent:k=>k==='minecraft:rideable'?{addRider(p){if(mountFail)return false;riders.push(p);p.riding=e;return true},getRiders:()=>[...riders],ejectRider(p){riders=riders.filter(q=>q.id!==p.id);p.riding=undefined}}:undefined,tryTeleport(pos){this.tryCount++;this.location={...pos};return true},remove(){this.isValid=false;for(const p of riders)p.riding=undefined;riders=[]}};objects.push(e);spawnHook?.(e);return e;}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:P(.5,65,.5),selectedSlotIndex:0,inputInfo:{getMovementVector:()=>({x:0,y:1})},getGameMode:()=>mode,getViewDirection:()=>P(0,0,1),getComponent(id){if(id==='minecraft:inventory')return {container:c};if(id==='minecraft:riding'&&this.riding)return {entityRidingOn:this.riding}}};objects.push(p);
 const skiff=setupWaterSkiff({system,state:()=>state,notice:(_p,m)=>messages.push(m),report:(...x)=>errors.push(x)});
 const active=()=>objects.find(x=>x.typeId===SKIFF_TYPE&&x.isValid);return {cells,objects,messages,errors,system,state,p,c,d,skiff,block,active,setLoaded:x=>loaded=x,setMode:x=>mode=x,setSpawnFail:x=>spawnFail=x,setMountFail:x=>mountFail=x,queryHook:x=>queryHook=x,spawnHook:x=>spawnHook=x};
}
test('strict hull footprint rejects flowing water, plants, solid blocks, lava, unknown and unloaded cells',()=>{
 const f=fixture(),at=P(.5,64.82,.5);assert.equal(clearSkiffWater(f.d,at),true);
 for(const [pos,id,depth] of [[P(1,64,1),'minecraft:water',1],[P(-1,64,-1),'minecraft:lava',0],[P(0,65,0),'minecraft:water',0],[P(1,66,-1),'minecraft:stone',0],[P(-1,67,1),'minecraft:seagrass',0]]){
  f.cells.set(key(pos),f.block(id,depth));assert.equal(clearSkiffWater(f.d,at),false,`${key(pos)} ${id}`);f.cells.delete(key(pos));
 }
 f.setLoaded(false);assert.equal(clearSkiffWater(f.d,at),false);assert.equal(clearSkiffWater(f.d,P(NaN,1,1)),false);
});
test('confirmation deploys a temporary one-seat skiff and only the owner pilots on water',()=>{
 const f=fixture();assert.equal(f.skiff.use(f.p),false);assert.match(f.messages.at(-1),/溺れる/);f.system.currentTick=6;assert.equal(f.skiff.use(f.p),false);f.system.currentTick=7;assert.equal(f.skiff.use(f.p),true);
 const e=f.active();assert.equal(e.typeId,SKIFF_TYPE);assert.ok(e.hasTag(SKIFF_TAG));assert.equal(f.p.riding,e);assert.equal(f.skiff.activeCount(),1);assert.match(f.messages.at(-1),/水中/);
 const z=e.location.z;f.system.currentTick=8;f.skiff.tick();assert.ok(e.location.z>z);const moved=e.location.z;f.c.slots[0]={typeId:'minecraft:stick'};f.system.currentTick=10;f.skiff.tick();assert.equal(e.location.z,moved);
 f.c.slots[0]={typeId:SKIFF_CONTROLLER};f.system.currentTick=8+SKIFF_LIFETIME;f.skiff.tick();assert.equal(e.isValid,false);assert.equal(f.p.riding,undefined);assert.equal(f.skiff.activeCount(),0);assert.equal(f.cells.size,0,'never edits water or terrain');
});
test('confirmation expires and wrong held item, distance, spectator and another mount prevent launch',()=>{
 for(const fault of ['wrong','spectator','adventure','riding','busy','unloaded','spawn','mount']){const f=fixture();if(fault==='wrong')f.c.slots[0]={typeId:'minecraft:stick'};if(fault==='spectator')f.setMode(GameMode.Spectator);if(fault==='adventure')f.setMode(GameMode.Adventure);if(fault==='riding')f.p.riding={};if(fault==='busy')f.state.busy=true;if(fault==='unloaded')f.setLoaded(false);if(fault==='spawn')f.setSpawnFail(true);if(fault==='mount')f.setMountFail(true);
  assert.equal(f.skiff.deploy(f.p),false,fault);assert.equal(f.skiff.activeCount(),0,fault);assert.equal(f.objects.filter(x=>x.typeId===SKIFF_TYPE&&x.isValid).length,0,fault);
 }
 const f=fixture();f.skiff.use(f.p);f.system.currentTick=101;assert.equal(f.skiff.use(f.p),false);assert.equal(f.skiff.activeCount(),0);assert.match(f.messages.at(-1),/もう一度/);
});
test('water, air, entity and loaded checks stop movement without altering the world',()=>{
 for(const fault of ['water','air','entity','unloaded']){
  const f=fixture();assert.ok(f.skiff.deploy(f.p));const e=f.active(),before={...e.location},x=Math.floor(before.x),y=Math.floor(before.y),z=Math.floor(before.z);
  if(fault==='water')f.cells.set(key(P(x,y,z)),f.block('minecraft:water',3));if(fault==='air')f.cells.set(key(P(x,y+2,z)),f.block('minecraft:stone'));if(fault==='entity')f.objects.push({id:'mob',typeId:'minecraft:cow',isValid:true,location:{...before},dimension:f.d});if(fault==='unloaded')f.setLoaded(false);
  f.system.currentTick=2;f.skiff.tick();assert.deepEqual(e.location,before,fault);assert.equal(e.tryCount,0,fault);assert.equal(f.skiff.activeCount(),1);
 }
});
test('dismount, explicit reuse, death, leave and invalid mode remove only the tracked craft',()=>{
 for(const reason of ['dismount','reuse','death','leave','mode']){
  const f=fixture();assert.ok(f.skiff.deploy(f.p));const e=f.active();if(reason==='dismount')e.getComponent('minecraft:rideable').ejectRider(f.p);if(reason==='reuse')f.skiff.use(f.p);if(reason==='death')f.skiff.onDeath(f.p);if(reason==='leave')f.skiff.unmount({id:f.p.id});if(reason==='mode')f.setMode(GameMode.Spectator);f.system.currentTick=2;f.skiff.tick();assert.equal(e.isValid,false,reason);assert.equal(f.skiff.activeCount(),0,reason);
 }
});
test('restart cleanup only removes tagged skiffs, never ordinary scheduled port ferries',()=>{
 const f=fixture();let removed=0;const foreign={typeId:'hakkai:shore_ferry',id:'port',isValid:true,hasTag:()=>true,remove:()=>removed++};const stale={...foreign,id:'stale',typeId:SKIFF_TYPE,hasTag:t=>t===SKIFF_TAG};f.skiff.onLoad(foreign);assert.equal(removed,0);f.skiff.onLoad(stale);assert.equal(removed,1);assert.ok(f.skiff.deploy(f.p));const e=f.active();f.skiff.onLoad(e);assert.equal(e.isValid,true);
});
test('callbacks that change a pilot, held item or water prevent stale movement and deployment',()=>{
 for(const change of ['held','rider','water','mode']){
  const f=fixture();assert.ok(f.skiff.deploy(f.p));const e=f.active(),before={...e.location};f.queryHook(()=>{f.queryHook(undefined);if(change==='held')f.c.slots[0]={typeId:'minecraft:stick'};if(change==='rider')e.getComponent('minecraft:rideable').ejectRider(f.p);if(change==='water')f.cells.set(key(e.location),f.block('minecraft:stone'));if(change==='mode')f.setMode(GameMode.Spectator)});
  f.system.currentTick=2;f.skiff.tick();assert.deepEqual(e.location,before,change);assert.equal(e.tryCount,0,change);
 }
 const f=fixture();f.spawnHook(()=>{f.c.slots[0]={typeId:'minecraft:stick'}});assert.equal(f.skiff.deploy(f.p),false);assert.equal(f.skiff.activeCount(),0);assert.equal(f.p.riding,undefined);
});
test('failed removal is retried and pilot loses control immediately',()=>{
 const f=fixture();assert.ok(f.skiff.deploy(f.p));const e=f.active(),remove=e.remove;let attempts=0;e.remove=function(){if(++attempts===1)throw Error('temporary');remove.call(this)};f.skiff.unmount(f.p);assert.equal(f.skiff.activeCount(),1);assert.equal(f.p.riding,undefined);f.system.currentTick=2;f.skiff.tick();assert.equal(e.isValid,false);assert.equal(f.skiff.activeCount(),0);
});
test('controller item, recipe and main integration are wired without altering ferry entity assets',()=>{
 const bp='addons/hakkai/BehaviorPack/',rp='addons/hakkai/ResourcePack/';const item=JSON.parse(fs.readFileSync(bp+'items/water_skiff_helm.json'))['minecraft:item'];assert.equal(item.description.identifier,SKIFF_CONTROLLER);assert.equal(item.components['minecraft:icon'],'hakkai_water_skiff_helm');const recipe=JSON.parse(fs.readFileSync(bp+'recipes/water_skiff_helm.json'))['minecraft:recipe_shapeless'];assert.equal(recipe.result.item,SKIFF_CONTROLLER);assert.equal(recipe.ingredients.length,4);
 const ferry=JSON.parse(fs.readFileSync(bp+'entities/water_skiff.json'))['minecraft:entity'];assert.equal(ferry.components['minecraft:rideable'].seat_count,1);assert.equal(ferry.components['minecraft:timer'].time.min,30);const main=fs.readFileSync(bp+'scripts/main.js','utf8');for(const hook of ['waterSkiff.use(p)','waterSkiff.tick()','waterSkiff.onDeath(e.deadEntity)','waterSkiff.onLoad(entity)','waterSkiff.unmount({id:playerId})'])assert.ok(main.includes(hook),hook);assert.ok(fs.readFileSync(rp+'texts/ja_JP.lang','utf8').includes('item.hakkai:water_skiff_helm.name='));
});
test('world limit is four independent craft and one owner cannot start two',()=>{
 const f=fixture();assert.ok(f.skiff.deploy(f.p));assert.equal(f.skiff.deploy(f.p),false);
 const players=[f.p];for(let i=1;i<=4;i++){const p={...f.p,id:'p'+i,riding:undefined,location:P(i*30+.5,65,.5)};players.push(p);f.objects.push(p);const ok=f.skiff.deploy(p);assert.equal(ok,i<4);}
 assert.equal(f.skiff.activeCount(),4);assert.equal(f.objects.filter(x=>x.typeId===SKIFF_TYPE&&x.isValid).length,4);
 f.skiff.unmount(players[2]);assert.equal(f.skiff.activeCount(),3);assert.ok(f.skiff.deploy(players[4]));assert.equal(f.skiff.activeCount(),4);
});
test('a craft moved, obstructed, or remounted during spawn cannot become a tracked pilot craft',()=>{
 for(const change of ['teleport','block','mode']){const f=fixture();f.spawnHook(e=>{if(change==='teleport')e.location.x+=1;if(change==='block')f.cells.set(key(e.location),f.block('minecraft:stone'));if(change==='mode')f.setMode(GameMode.Spectator)});assert.equal(f.skiff.deploy(f.p),false,change);assert.equal(f.skiff.activeCount(),0);assert.equal(f.p.riding,undefined);assert.ok(f.objects.filter(e=>e.typeId===SKIFF_TYPE).every(e=>!e.isValid));}
});
test('guide describes limited temporary watercraft, remaining dangers, and the untested status',async()=>{
 const {INDUSTRY_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/industry_guide.js');const page=INDUSTRY_CHAPTERS.find(x=>x[0]==='小舟の操縦試作');assert.ok(page);assert.ok(page[1].length<500);for(const s of ['オーク板材2','約28秒','溺れる','チェスト','飛行','実機未検証'])assert.ok(page[1].includes(s),s);
});
test('last clearance query must not permit launch after losing authorization or changing the water',()=>{
 for(const change of ['held','mode','move','water']){
  const f=fixture();let count=0;f.queryHook(()=>{if(++count!==2)return;f.queryHook(undefined);if(change==='held')f.c.slots[0]={typeId:'minecraft:stick'};if(change==='mode')f.setMode(GameMode.Spectator);if(change==='move')f.p.location.x+=50;if(change==='water')for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)f.cells.set(key(P(x,64,z)),f.block('minecraft:stone'));});
  assert.equal(f.skiff.deploy(f.p),false,change);assert.equal(f.skiff.activeCount(),0);assert.equal(f.objects.filter(x=>x.typeId===SKIFF_TYPE).length,0,change);
 }
});
test('another stale tagged skiff loading during spawn is cleaned without removing the pending craft',()=>{
 const f=fixture();let removed=0;f.spawnHook(()=>{const stale={id:'stale',typeId:SKIFF_TYPE,isValid:true,hasTag:t=>t===SKIFF_TAG,remove:()=>removed++};f.skiff.onLoad(stale)});assert.equal(f.skiff.deploy(f.p),true);assert.equal(removed,1);assert.equal(f.skiff.activeCount(),1);
});
test('skiff status warns the current rider of remaining time without changing state',()=>{
 const f=fixture();assert.equal(f.skiff.status(f.p,0),'');assert.ok(f.skiff.deploy(f.p));const e=f.active(),pos={...e.location},before=f.cells.size;
 assert.match(f.skiff.status(f.p,0),/残り 28秒/);assert.match(f.skiff.status(f.p,0),/降車時は水中に注意/);assert.match(f.skiff.status(f.p,SKIFF_LIFETIME-80),/^§e.*残り 4秒/);assert.match(f.skiff.status(f.p,SKIFF_LIFETIME+4),/残り 0秒/);assert.equal(f.skiff.status(f.p,NaN),'');
 assert.deepEqual(e.location,pos);assert.equal(f.cells.size,before);assert.equal(f.skiff.activeCount(),1);f.c.slots[0]={typeId:'minecraft:stick'};assert.equal(f.skiff.status(f.p,10),'');f.c.slots[0]={typeId:SKIFF_CONTROLLER};e.getComponent('minecraft:rideable').ejectRider(f.p);assert.equal(f.skiff.status(f.p,10),'');
});
test('HUD includes skiff status in the existing normalized extra-text pipeline',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(s,/typeof waterSkiff!==[\x27]undefined[\x27]\?waterSkiff\?\.status\?\.\(p,t\)/);
});
test('blocked movement reports an approximate cause to the rider and clears after recovery or time',()=>{
 for(const why of ['water','entity','teleport']){
  const f=fixture();assert.ok(f.skiff.deploy(f.p));const e=f.active(),pos={...e.location},blockPos=key(e.location),teleport=e.tryTeleport;
  if(why==='water')f.cells.set(blockPos,f.block('minecraft:stone'));if(why==='entity')f.objects.push({id:'mob',typeId:'minecraft:cow',isValid:true,location:{...pos},dimension:f.d});if(why==='teleport')e.tryTeleport=()=>false;
  f.system.currentTick=2;f.skiff.tick();assert.deepEqual(e.location,pos);const status=f.skiff.status(f.p,2);assert.match(status,/停止/);assert.match(status,why==='water'?/水源・空間・読込/:why==='entity'?/近くの実体・空間/:/移動できません/);
  if(why==='water')f.cells.delete(blockPos);if(why==='entity')f.objects.find(x=>x.id==='mob').isValid=false;if(why==='teleport')e.tryTeleport=teleport;
  f.system.currentTick=4;f.skiff.tick();assert.ok(e.location.z>pos.z);assert.doesNotMatch(f.skiff.status(f.p,4),/停止/);
 }
 const f=fixture();assert.ok(f.skiff.deploy(f.p));f.cells.set(key(f.active().location),f.block('minecraft:stone'));f.system.currentTick=2;f.skiff.tick();assert.doesNotMatch(f.skiff.status(f.p,43),/停止/);
});
