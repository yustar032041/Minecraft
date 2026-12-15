import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode,Difficulty,EntityDamageCause} from '@minecraft/server';
import {setupDarkDungeon,DARK_SESSION,DARK_ENEMY_TAG,readDarkSession} from '../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function fixture(){
 const props=new Map(),players=[],enemies=[],notices=[],reports=[];let answers=[],serial=0,peaceful=false,blocked=false,claimCount=0;
 const dimension={id:'hakkai:realm_5',isChunkLoaded:()=>!blocked,getBlock:at=>({typeId:at.y===-36&&at.x%64===0&&at.z%64===0?'minecraft:lodestone':'minecraft:air'}),
  getPlayers(q={}){return players.filter(p=>p.isValid&&(!q.location||distance(p.location,q.location)<=q.maxDistance));},
  spawnEntity(type,at){const e={id:'enemy'+ ++serial,typeId:type,isValid:true,location:{...at},dimension,tags:new Set(),effects:[],addTag(t){this.tags.add(t)},hasTag(t){return this.tags.has(t)},remove(){this.isValid=false},addEffect(id,duration,options){this.effects.push({id,duration,options})},getComponent(){return {effectiveMax:20,setCurrentValue(){}}}};enemies.push(e);return e;}};
 const world={gameRules:{doMobSpawning:true},getDifficulty:()=>peaceful?Difficulty.Peaceful:Difficulty.Normal,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){props.set(k,v)}};
 const system={currentTick:0};
 function player(id,loc={x:3.5,y:76,z:3.5}){const data=new Map();const p={id,typeId:'minecraft:player',isValid:true,dimension,location:{...loc},getGameMode:()=>GameMode.Survival,getDynamicProperty:k=>data.get(k),setDynamicProperty(k,v){if(v===undefined)data.delete(k);else data.set(k,v)},tryTeleport(at){this.location={...at};return true},data};players.push(p);return p;}
 const p=player('p'),args={world,system,generated:()=>true,form:async()=>answers.shift(),safe:()=>true,safeNear:(_d,r)=>({...r}),loaded:async(_d,_a,_b,fn)=>fn(),claim:(p,k,products)=>{claimCount++;p.setDynamicProperty('hakkai:'+k,1);p.products=products;return 'ok';},notice:(_p,s)=>notices.push(s),report:(s,e)=>reports.push([s,e])};
 const dungeon=setupDarkDungeon(args),tick=t=>{system.currentTick=t;dungeon.tick(t)},answer=(...a)=>{answers=a;};
 async function enter(q=p){answer(0);await dungeon.open(q);}
 async function challenge(q=p){answer(0);await dungeon.open(q);}
 function win(){for(let t=system.currentTick+10;t<system.currentTick+6000&&dungeon.active();t+=10){tick(t);for(const e of enemies.filter(x=>x.isValid)){dungeon.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(dungeon.active(),false);}
 return {props,players,enemies,notices,reports,p,player,args,dimension,world,system,dungeon,tick,answer,enter,challenge,win,setPeaceful:v=>peaceful=v,setBlocked:v=>blocked=v,claimCount:()=>claimCount};
}
test('automatically generated entrance, battle, personal rewards, next room and exit',async()=>{
 const f=fixture();await f.enter();assert.equal(f.p.location.y,-35);assert.equal(f.dungeon.read(f.p).depth,1);
 await f.challenge();assert.equal(f.dungeon.active(),true);f.win();assert.equal(f.props.get('hakkai:dark_room_0_0_v1'),1);assert.equal(f.enemies.length,3);
 f.answer(1);await f.dungeon.open(f.p);assert.equal(f.claimCount(),1);assert.deepEqual(f.p.products,[['hakkai:chronicle_fragment',1],['hakkai:shard_6',1],['minecraft:iron_ingot',2]]);
 f.answer(1);await f.dungeon.open(f.p);assert.equal(f.claimCount(),1);
 f.answer(2,0);await f.dungeon.open(f.p);assert.equal(f.p.location.x,64.5);assert.equal(f.dungeon.read(f.p).depth,2);
 await f.challenge();f.win();assert.equal(f.props.get('hakkai:dark_room_64_0_v1'),1);
 f.answer(3,0);await f.dungeon.open(f.p);assert.deepEqual(f.p.location,{x:3.5,y:76,z:3.5,id:'hakkai:realm_5'});assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);assert.equal(f.reports.length,0);
});
test('friends can enter the same generated room, fight together and claim individually',async()=>{
 const f=fixture(),q=f.player('friend');await f.enter();await f.enter(q);await f.challenge();f.win();
 f.answer(1);await f.dungeon.open(f.p);f.answer(1);await f.dungeon.open(q);assert.equal(f.claimCount(),2);
 f.answer(2,0);await f.dungeon.open(q);assert.equal(f.dungeon.read(q).depth,2);assert.equal(f.dungeon.read(f.p).depth,1);
});
test('no clear or rewards for interrupted fights, missing enemies, or unloaded rooms',async()=>{
 const f=fixture();await f.enter();await f.challenge();f.tick(60);assert.equal(f.enemies.length,1);f.enemies[0].isValid=false;f.tick(70);assert.equal(f.dungeon.active(),false);assert.equal(f.props.size,0);
 f.answer(1);await f.dungeon.open(f.p);assert.equal(f.claimCount(),0);
 f.setPeaceful(true);await f.challenge();assert.equal(f.dungeon.active(),false);f.setPeaceful(false);
 f.setBlocked(true);f.answer(0);await f.dungeon.open(f.p);assert.equal(f.dungeon.active(),false);
});
test('leave during the fight or orphan load cannot create a free victory',async()=>{
 const f=fixture();await f.enter();await f.challenge();f.tick(60);const e=f.enemies[0];f.p.location.x=500;f.dungeon.onDeath({deadEntity:e});assert.equal(f.dungeon.active(),false);assert.equal(f.props.size,0);
 const orphan={id:'orphan',isValid:true,hasTag:t=>t===DARK_ENEMY_TAG,remove(){this.isValid=false}};f.dungeon.onLoad(orphan);assert.equal(orphan.isValid,false);
});
test('stale confirmation and invalid session never move the player',async()=>{
 const f=fixture();f.args.form=async()=>{f.p.location.x+=20;return 0};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);
 for(const raw of ['{}','null','not json',JSON.stringify({v:1,x:1,z:0,depth:1,return:{id:'hakkai:realm_5',x:0,y:70,z:0}})])assert.throws(()=>readDarkSession(raw));
});
test('main entry, enemy tracking and ticking are wired into real game events',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');for(const t of ['darkDungeon.open(p)','darkDungeon.tick(t)','darkDungeon.onDeath(e)','darkDungeon.onLoad(entity)','darkDungeon.isSpawning()','darkDungeon.isEnemy(e.entity)'])assert.ok(s.includes(t),t);
});
test('return remains available from a corridor away from the current room',async()=>{
 const f=fixture();await f.enter();f.p.location.x=25;f.answer(0,0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);
});
test('a blocked forward room selects a different unvisited generated room',async()=>{
 const f=fixture();await f.enter();await f.challenge();f.win();const old=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===64?{typeId:'minecraft:air'}:old(at);
 f.answer(2,0);await f.dungeon.open(f.p);assert.equal(f.p.location.z,64.5);assert.equal(f.dungeon.read(f.p).depth,2);
});
test('cannot start a second simultaneous fight or give a reward before a real clear',async()=>{
 const f=fixture(),q=f.player('second');await f.enter();await f.enter(q);await f.challenge();
 f.answer(1);await f.dungeon.open(q);assert.equal(f.claimCount(),0);await f.challenge(q);assert.equal(f.dungeon.active(),true);
 f.win();assert.equal(f.enemies.length,3);
});
test('a marker written during an incomplete terrain job is not an entrance',async()=>{
 const f=fixture();f.args.generated=()=>false;const d=setupDarkDungeon(f.args);f.answer(0);await d.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);
});
test('surface marker is an entry and a neighbouring room can be reached on foot',async()=>{
 const f=fixture();const original=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===0&&at.y===76&&at.z===0?{typeId:'minecraft:lodestone'}:original(at);
 f.p.location={x:.5,y:77,z:.5};f.answer(0);await f.dungeon.openAt(f.p,{x:0,y:76,z:0});assert.equal(f.dungeon.read(f.p).depth,1);
 await f.challenge();f.win();f.p.location={x:64.5,y:-35,z:.5};f.answer(4);await f.dungeon.openAt(f.p,{x:64,y:-36,z:0});assert.equal(f.dungeon.read(f.p).depth,2);
});
test('surface entry requires a real generated room and a nearby valid marker',async()=>{
 const f=fixture();f.args.generated=()=>false;const d=setupDarkDungeon(f.args);f.p.location={x:.5,y:77,z:.5};f.dimension.getBlock=()=>({typeId:'minecraft:lodestone'});f.answer(0);await d.openAt(f.p,{x:0,y:76,z:0});assert.equal(f.p.location.y,77);assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);
});
test('missing next room is loaded and prepared on demand before teleport',async()=>{
 const f=fixture();let ready=false,calls=0,loads=0;const old=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===64&&!ready?{typeId:'minecraft:air'}:old(at);
 f.args.generated=at=>(at.x===0&&at.z===0)||(at.x===64&&at.z===0&&ready);f.args.prepare=()=>{calls++;return 'waiting'};f.args.wait=async()=>{ready=true};f.args.loaded=async(_d,_a,_b,fn)=>{loads++;await fn()};const d=setupDarkDungeon(f.args);
 f.answer(0);await d.open(f.p);f.answer(0);await d.open(f.p);for(let t=10;t<1000&&d.active();t+=10){f.system.currentTick=t;d.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){d.onDeath({deadEntity:e});e.isValid=false;}}
 f.answer(2,0);await d.open(f.p);assert.equal(d.read(f.p).depth,2);assert.ok(calls>=1);assert.ok(loads>=2);assert.equal(f.p.location.x,64.5);
});
test('leaving the room while the target generates prevents stale teleport',async()=>{
 const f=fixture();let calls=0,restrict=false;f.args.generated=at=>!restrict||(at.x===0&&at.z===0);f.args.prepare=()=>{calls++;return 'waiting'};f.args.wait=async()=>{f.p.location.x+=40};const d=setupDarkDungeon(f.args);
 f.answer(0);await d.open(f.p);f.answer(0);await d.open(f.p);for(let t=10;t<1000&&d.active();t+=10){f.system.currentTick=t;d.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){d.onDeath({deadEntity:e});e.isValid=false;}}
 // Make all alternatives unavailable, so the first must be prepared.
 restrict=true;
 f.answer(2,0);await d.open(f.p);assert.equal(calls,1);assert.equal(d.read(f.p).depth,1);assert.equal(f.p.location.x,40.5);
});
test('broken room marker still allows exit through the guide',async()=>{
 const f=fixture();await f.enter();f.dimension.getBlock=()=>({typeId:'minecraft:air'});f.answer(0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);
});
test('fifth floor adds an elite and rewards varied industrial materials',async()=>{
 const f=fixture();await f.enter();const data=JSON.parse(f.p.getDynamicProperty(DARK_SESSION));data.depth=5;f.p.setDynamicProperty(DARK_SESSION,JSON.stringify(data));
 await f.challenge();f.win();assert.ok(f.enemies.some(e=>e.typeId==='hakkai:depths_abyss_guardian'&&e.nameTag.includes('番人')));
 f.answer(1);await f.dungeon.open(f.p);assert.deepEqual(f.p.products,[['hakkai:chronicle_fragment',1],['hakkai:shard_6',1],['minecraft:iron_ingot',2]]);
});
test('reward for a deeper room rises and is not claimable twice',async()=>{
 const f=fixture();await f.enter();const s=JSON.parse(f.p.getDynamicProperty(DARK_SESSION));s.depth=11;s.x=64;s.path=[[0,0],[64,0]];f.p.setDynamicProperty(DARK_SESSION,JSON.stringify(s));f.p.location={x:64.5,y:-35,z:.5};
 await f.challenge();f.win();f.answer(1);await f.dungeon.open(f.p);assert.deepEqual(f.p.products,[['hakkai:chronicle_fragment',3],['hakkai:shard_6',3],['minecraft:copper_ingot',6]]);
 f.answer(1);await f.dungeon.open(f.p);assert.equal(f.claimCount(),1);
});
test('failed or throwing teleports restore only the unchanged session write',async()=>{
 for(const throws of [false,true]){
  const f=fixture();f.p.tryTeleport=()=>{if(throws)throw Error('unloaded');return false};f.answer(0);await f.dungeon.open(f.p);
  assert.equal(f.p.getDynamicProperty(DARK_SESSION),undefined);assert.equal(f.p.location.y,76);
 }
 const f=fixture();await f.enter();await f.challenge();f.win();const before=f.p.getDynamicProperty(DARK_SESSION);f.p.tryTeleport=()=>{throw Error('unloaded')};f.answer(2,0);await f.dungeon.open(f.p);assert.equal(f.p.getDynamicProperty(DARK_SESSION),before);assert.equal(f.dungeon.read(f.p).depth,1);
});
test('actual dungeon rewards update the personal dark record only after successful claim',async()=>{
 const {claimDarkReward,readDarkBest}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const f=fixture(),slots=[undefined,undefined,undefined],inv={size:3,getItem:i=>slots[i]?.clone(),setItem(i,v){slots[i]=v?.clone()}};
 f.args.claim=(p,key,products,depth)=>claimDarkReward(p,key,depth,products,{space:()=>inv,ItemStack:Item,report:()=>{}});const dungeon=setupDarkDungeon(f.args);
 f.answer(0);await dungeon.open(f.p);f.answer(0);await dungeon.open(f.p);for(let t=10;t<1000&&dungeon.active();t+=10){f.system.currentTick=t;dungeon.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){dungeon.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(readDarkBest(f.p),0);f.answer(1);await dungeon.open(f.p);assert.equal(readDarkBest(f.p),1);assert.equal(f.p.getDynamicProperty('hakkai:dark_reward_0_0_v1'),1);assert.deepEqual(slots.map(x=>x.typeId),['hakkai:chronicle_fragment','hakkai:shard_6','minecraft:iron_ingot']);f.answer(1);await dungeon.open(f.p);assert.equal(slots[0].amount,1);
});
test('walking to any generated waypoint is free even before combat, and backtracking cannot raise danger',async()=>{
 const f=fixture();await f.enter();
 for(const [x,z,expected] of [[64,0,2],[128,64,4],[0,0,1],[-64,-64,3],[64,0,2]]){
  f.p.location={x:x+.5,y:-35,z:z+.5};f.answer(4);await f.dungeon.openAt(f.p,{x,y:-36,z});assert.equal(f.dungeon.read(f.p).depth,expected);assert.deepEqual(f.dungeon.read(f.p).origin,[0,0]);assert.equal(f.props.size,0);assert.equal(f.dungeon.active(),false);
 }
});
test('quick travel is optional and works without clearing the current waypoint',async()=>{
 const f=fixture();await f.enter();f.answer(2,0);await f.dungeon.open(f.p);assert.equal(f.dungeon.read(f.p).depth,2);assert.equal(f.p.location.x,64.5);assert.equal(f.props.size,0);
});
test('invalid exploration origins are rejected and session origin survives longer routes',async()=>{
 const f=fixture();await f.enter();const raw=JSON.parse(f.p.data.get(DARK_SESSION));for(const value of [[1,0],[0],['0',0]])assert.throws(()=>readDarkSession(JSON.stringify({...raw,origin:value})));
 for(let i=1;i<=40;i++){const x=i*64;f.p.location={x:x+.5,y:-35,z:.5};f.answer(4);await f.dungeon.openAt(f.p,{x,y:-36,z:0});}
 assert.equal(f.dungeon.read(f.p).path.length,32);assert.deepEqual(f.dungeon.read(f.p).origin,[0,0]);assert.equal(f.dungeon.read(f.p).depth,41);
 f.p.location={x:.5,y:-35,z:.5};f.answer(4);await f.dungeon.openAt(f.p,{x:0,y:-36,z:0});assert.equal(f.dungeon.read(f.p).depth,1);
});
test('generated landmarks can be investigated once per player and record actual type',async()=>{
 const {claimDarkDiscovery,readDarkFinds}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');const {DARK_LANDMARK_TYPES}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const f=fixture(),slots=new Map(),inventory=p=>{if(!slots.has(p.id))slots.set(p.id,Array(4));const a=slots.get(p.id);return {size:a.length,getItem:i=>a[i]?.clone(),setItem(i,v){a[i]=v?.clone()}}};
 const original=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===18&&at.z===18&&at.y===-36?{typeId:DARK_LANDMARK_TYPES[1]}:original(at);
 f.args.claimDiscovery=(p,x,z,type,products,eligible)=>claimDarkDiscovery(p,x,z,type,products,{space:inventory,ItemStack:Item,eligible});const d=setupDarkDungeon(f.args),q=f.player('friend');
 f.answer(0);await d.open(f.p);f.answer(0);await d.open(q);for(const player of [f.p,q]){player.location={x:18.5,y:-35,z:18.5};f.answer(0);await d.discoverAt(player,{x:18,y:-36,z:18});assert.equal(readDarkFinds(player),2);assert.equal(player.data.get('hakkai:dark_find_18_18_v1'),1);assert.deepEqual(slots.get(player.id).slice(0,2).map(i=>[i.typeId,i.amount]),[['hakkai:chronicle_fragment',1],['hakkai:shard_6',2]]);f.answer(0);await d.discoverAt(player,{x:18,y:-36,z:18});assert.equal(slots.get(player.id)[0].amount,1);}
});
test('landmark investigation rejects ungenerated, changed, distant and stale targets',async()=>{
 for(const why of ['missing','distance','session','type','changed','cancel']){
  const f=fixture(),old=f.dimension.getBlock;let block='minecraft:chiseled_deepslate',claims=0;f.dimension.getBlock=at=>at.x===18&&at.z===18&&at.y===-36?{typeId:block}:old(at);f.args.claimDiscovery=()=>{claims++;return 'ok'};
  const d=setupDarkDungeon(f.args);f.answer(0);await d.open(f.p);f.p.location={x:18.5,y:-35,z:18.5};if(why==='missing')f.args.generated=()=>false;if(why==='type')block='minecraft:stone';if(why==='distance')f.p.location.x=50;
  f.args.form=async()=>{if(why==='session')f.p.data.delete(DARK_SESSION);if(why==='changed')block='minecraft:amethyst_block';return why==='cancel'?1:0};
  // Build the controller again after changing injected callbacks.
  const current=setupDarkDungeon(f.args);await current.discoverAt(f.p,{x:18,y:-36,z:18});assert.equal(claims,0,why);
 }
});
test('actual block event routes generated landmark types to exploration interaction before general handlers',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');const i=s.indexOf('menu(p,p=>darkDungeon.discoverAt(p,at))');assert.ok(i>0);const text=s.slice(i-600,i);for(const x of ["p.isSneaking","b.y===-36","((b.x%64)+64)%64===18","((b.z%64)+64)%64===18","e.itemStack?.typeId===ns+'relic_key'"])assert.ok(text.includes(x),x);assert.ok(i<s.indexOf('menu(p,p=>darkDungeon.openAt(p,at))'));assert.ok(s.includes('claimDiscovery:(p,x,z,type,products,eligible)=>claimDarkDiscovery'));
});
test('friends investigate both branches in either order, defeat guards and unlock the next expedition and personal rewards',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');const {claimDarkRouteReward}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const f=fixture(),q=f.player('friend'),items=new Map(),space=p=>{if(!items.has(p.id))items.set(p.id,Array(4));const a=items.get(p.id);return {size:4,getItem:i=>a[i]?.clone(),setItem(i,v){a[i]=v?.clone()}}};
 const get=f.dimension.getBlock;f.dimension.getBlock=at=>at.y===-36&&((at.x%64)+64)%64===18&&((at.z%64)+64)%64===18?{typeId:'hakkai:moonstone'}:get(at);
 f.args.claimRoute=(p,o,stage,products,eligible)=>claimDarkRouteReward(p,o,stage,products,{space,ItemStack:Item,eligible});const dungeon=setupDarkDungeon(f.args);
 const enter=async p=>{f.answer(0);await dungeon.open(p)},marker=async(p,x,z,...answers)=>{p.location={x:x+.5,y:-35,z:z+.5};f.answer(...answers);await dungeon.openAt(p,{x,y:-36,z})},scan=async(p,x,z,...answers)=>{p.location={x:x+.5,y:-35,z:z+.5};f.answer(...answers);await dungeon.discoverAt(p,{x,y:-36,z})};
 const win=()=>{const end=f.system.currentTick+1000;for(let t=f.system.currentTick+10;t<end&&dungeon.active();t+=10){f.system.currentTick=t;dungeon.tick(t);for(const e of f.enemies.filter(x=>x.isValid)){dungeon.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(dungeon.active(),false);};
 await enter(f.p);await enter(q);
 // No branch can fight before investigation, and the convergence is locked.
 await marker(f.p,64,64,5,0);assert.equal(dungeon.active(),false);await marker(f.p,64,0,5,0);assert.equal(dungeon.active(),false);
 await scan(q,18,82,1,0);assert.equal(readDarkRoute(f.world,[0,0]).value.scans,0); // wrong answer
 await scan(q,18,82,1,1);assert.equal(readDarkRoute(f.world,[0,0]).value.scans,2);
 await marker(f.p,0,64,5,0);assert.equal(dungeon.active(),true);win();assert.equal(readDarkRoute(f.world,[0,0]).value.wins,2);
 await scan(f.p,82,18,1,1);await marker(q,64,0,5,0);assert.equal(dungeon.active(),true);win();assert.equal(readDarkRoute(f.world,[0,0]).value.wins,3);
 await marker(f.p,64,64,5,0);assert.equal(dungeon.active(),true);win();assert.equal(readDarkRoute(f.world,[0,0]).value.stage,1);assert.ok(f.enemies.some(e=>e.typeId==='hakkai:depths_abyss_guardian'));
 await marker(f.p,64,64,5,1);await marker(q,64,64,5,1);assert.equal(items.get(f.p.id)[0].amount,2);assert.equal(items.get(q.id)[0].amount,2);await marker(q,64,64,5,1);assert.equal(items.get(q.id)[0].amount,2);
 // Next cycle uses a new large two-branch route rather than ending at a room.
 await scan(f.p,146,82,1,1);await marker(f.p,128,64,5,0);win();await scan(q,82,146,1,1);await marker(q,64,128,5,0);win();await marker(f.p,128,128,5,0);win();assert.equal(readDarkRoute(f.world,[0,0]).value.stage,2);
 await marker(f.p,128,128,5,1);assert.equal(items.get(f.p.id)[0].amount,4);await marker(q,64,64,5,1);assert.equal(items.get(q.id)[0].amount,2);
});
test('route decoding cancels when session, marker or shared progress changes during the question',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');
 for(const why of ['moved','block','record','session']){
  const f=fixture();const get=f.dimension.getBlock;let marker='minecraft:chiseled_deepslate',n=0;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:marker}:get(at);const dungeon=setupDarkDungeon(f.args);f.answer(0);await dungeon.open(f.p);f.p.location={x:82.5,y:-35,z:18.5};
  f.args.form=async()=>{n++;if(n===1)return 1;if(why==='moved')f.p.location.x=200;if(why==='block')marker='minecraft:stone';if(why==='session')f.p.data.delete(DARK_SESSION);if(why==='record')f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:0,scans:2,wins:0}));return 0};
  // The controller captured the old form at setup, so rebuild with the hook.
  const hooked=setupDarkDungeon(f.args);await hooked.discoverAt(f.p,{x:82,y:-36,z:18});assert.equal(readDarkRoute(f.world,[0,0]).value.scans,why==='record'?2:0,why);
 }
});
test('interrupted or stale expedition fights cannot complete a branch and leave no tracked enemy',async()=>{
 for(const why of ['missing-enemy','record-changed','corrupt']){
  const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.p.location={x:82.5,y:-35,z:18.5};f.answer(1,1);await f.dungeon.discoverAt(f.p,{x:82,y:-36,z:18});
  f.p.location={x:64.5,y:-35,z:.5};f.answer(5,0);await f.dungeon.openAt(f.p,{x:64,y:-36,z:0});assert.equal(f.dungeon.active(),true);f.tick(60);assert.equal(f.enemies.length,1);
  if(why==='missing-enemy')f.enemies[0].isValid=false;if(why==='record-changed')f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:1,scans:0,wins:0}));if(why==='corrupt')f.props.set('hakkai:dark_route_0_0_v1','bad');f.tick(70);assert.equal(f.dungeon.active(),false,why);assert.equal(f.enemies[0].isValid,false);if(why==='missing-enemy')assert.equal(JSON.parse(f.props.get('hakkai:dark_route_0_0_v1')).wins,0);
 }
});
test('expedition victories report the winners and role so the kingdom records spoils and fame',async()=>{
 const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);
 const wins=[];f.args.onQuestWin=(players,role)=>wins.push([players.map(x=>x.id),role]);
 const d=setupDarkDungeon(f.args),tick=t=>{f.system.currentTick=t;d.tick(t)};
 await f.enter();f.p.location={x:82.5,y:-35,z:18.5};f.answer(1,1);await d.discoverAt(f.p,{x:82,y:-36,z:18});
 f.p.location={x:64.5,y:-35,z:.5};f.answer(5,0);await d.openAt(f.p,{x:64,y:-36,z:0});
 assert.equal(d.active(),true,'quest battle running');
 for(let t=f.system.currentTick+10;t<f.system.currentTick+6000&&d.active();t+=10){tick(t);for(const e of f.enemies.filter(x=>x.isValid)){d.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(d.active(),false);
 assert.equal(wins.length,1,'onQuestWin is called once on a quest victory');assert.deepEqual(wins[0][0],['p']);assert.equal(wins[0][1],0,'分岐の守り手は role 0');
 assert.equal(JSON.parse(f.props.get('hakkai:dark_route_0_0_v1')).wins,1);
});
test('onQuestWin failure never breaks the expedition progression',async()=>{
 const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);
 f.args.onQuestWin=()=>{throw Error('ledger down')};
 const d=setupDarkDungeon(f.args),tick=t=>{f.system.currentTick=t;d.tick(t)};
 await f.enter();f.p.location={x:82.5,y:-35,z:18.5};f.answer(1,1);await d.discoverAt(f.p,{x:82,y:-36,z:18});
 f.p.location={x:64.5,y:-35,z:.5};f.answer(5,0);await d.openAt(f.p,{x:64,y:-36,z:0});
 for(let t=f.system.currentTick+10;t<f.system.currentTick+6000&&d.active();t+=10){tick(t);for(const e of f.enemies.filter(x=>x.isValid)){d.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(JSON.parse(f.props.get('hakkai:dark_route_0_0_v1')).wins,1,'route still advances');assert.ok(f.reports.length,'failure is reported');
});
test('quest victory does not persist if the only participant leaves while progress is written',async()=>{
 const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.p.location={x:82.5,y:-35,z:18.5};f.answer(1,1);await f.dungeon.discoverAt(f.p,{x:82,y:-36,z:18});
 f.p.location={x:64.5,y:-35,z:.5};f.answer(5,0);await f.dungeon.openAt(f.p,{x:64,y:-36,z:0});const original=f.world.setDynamicProperty.bind(f.world);f.world.setDynamicProperty=(k,v)=>{original(k,v);if(k==='hakkai:dark_route_0_0_v1'&&v&&JSON.parse(v).wins===1)f.p.isValid=false};
 f.win();assert.equal(JSON.parse(f.props.get('hakkai:dark_route_0_0_v1')).wins,0);assert.equal(f.enemies.filter(e=>e.isValid).length,0);
});
test('waypoint menu rejects a changed entry origin even when position and danger remain the same',async()=>{
 const f=fixture();await f.enter();f.args.form=async()=>{const changed=JSON.parse(f.p.data.get(DARK_SESSION));changed.origin=[64,0];f.p.data.set(DARK_SESSION,JSON.stringify(changed));return 0};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(d.active(),false);assert.equal(f.enemies.length,0);
});
test('native audience lookup failure or changed battle conditions never leave a phantom battle',async()=>{
 for(const why of ['throw','difficulty','session']){const f=fixture();await f.enter();const original=f.dimension.getPlayers;let triggered=false;f.dimension.getPlayers=q=>{if(!triggered&&q?.maxDistance===24){triggered=true;if(why==='throw')throw Error('query');if(why==='difficulty')f.setPeaceful(true);if(why==='session')f.p.data.delete(DARK_SESSION);}return original(q)};await f.challenge();assert.equal(triggered,true);assert.equal(f.dungeon.active(),false,why);assert.equal(f.enemies.length,0);}
});
test('malformed route records during landmark decoding are caught and reported',async()=>{
 const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.props.set('hakkai:dark_route_0_0_v1','invalid');f.p.location={x:82.5,y:-35,z:18.5};f.answer(1);await f.dungeon.discoverAt(f.p,{x:82,y:-36,z:18});assert.ok(f.reports.length);assert.equal(f.dungeon.active(),false);
});
test('each player chooses challenge for their own next fight without changing equipment or rewards',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');
 for(const mode of [0,1,2,3]){
  const f=fixture();await f.enter();const before=f.p.location;f.answer(6,mode);await f.dungeon.open(f.p);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),mode);assert.deepEqual(f.p.location,before);
  await f.challenge();f.tick(60);const first=f.enemies[0];assert.ok(first);
  const hp=first.effects.find(x=>x.id==='health_boost'),str=first.effects.find(x=>x.id==='strength');if(mode<2){assert.equal(hp,undefined);assert.equal(str,undefined);}else{assert.equal(hp.options.amplifier,mode===2?14:39);assert.equal(str.options.amplifier,mode===2?0:1);}
  f.win();assert.equal(f.props.get('hakkai:dark_room_0_0_v1'),1);assert.equal(f.enemies.length,[2,3,4,5][mode]);f.answer(1);await f.dungeon.open(f.p);assert.deepEqual(f.p.products,[['hakkai:chronicle_fragment',1],['hakkai:shard_6',1],['minecraft:iron_ingot',2]]);
 }
});
test('the initiating player chooses one challenge for friends, and changes during combat affect only future fights',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');const f=fixture(),q=f.player('friend');await f.enter();await f.enter(q);f.answer(6,3);await f.dungeon.open(f.p);f.answer(6,0);await f.dungeon.open(q);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),3);assert.equal(q.data.get(DARK_CHALLENGE_KEY),0);
 await f.challenge();f.tick(60);assert.equal(f.enemies[0].effects.find(x=>x.id==='health_boost').options.amplifier,39);f.answer(6,0);await f.dungeon.open(f.p);f.win();assert.equal(f.enemies.length,5);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),0);
});
test('difficulty selection aborts on movement, session changes or competing settings',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');
 for(const why of ['move','session','race','cancel']){const f=fixture();await f.enter();let n=0;f.args.form=async()=>{if(++n===1)return 6;if(why==='move')f.p.location.x+=10;if(why==='session')f.p.data.delete(DARK_SESSION);if(why==='race')f.p.data.set(DARK_CHALLENGE_KEY,2);return why==='cancel'?4:3};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),why==='race'?2:undefined,why);}
});
test('difficulty cannot change under the initiator during the start query',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');const f=fixture();await f.enter();const original=f.dimension.getPlayers;let once=false;f.dimension.getPlayers=q=>{if(!once&&q?.maxDistance===24){once=true;f.p.data.set(DARK_CHALLENGE_KEY,3);}return original(q)};await f.challenge();assert.equal(f.dungeon.active(),false);assert.equal(f.enemies.length,0);
});
test('hard-mode encounter issues visible, avoidable specials against only the initiator',async()=>{
 for(const scenario of ['stationary','dodge','no-visual']){
  const f=fixture(),q=f.player('friend');await f.enter();await f.enter(q);f.answer(6,2);await f.dungeon.open(f.p);await f.challenge();f.tick(60);
  const particles=[],hits=[];f.dimension.spawnParticle=(id,at)=>{if(scenario==='no-visual')throw Error('visual unavailable');particles.push({id,at})};f.dimension.getBlockFromRay=()=>undefined;
  f.dimension.getEntitiesFromRay=(o,v,options)=>f.players.filter(p=>p.isValid).map(entity=>{const c={x:entity.location.x,y:entity.location.y+.9,z:entity.location.z},delta={x:c.x-o.x,y:c.y-o.y,z:c.z-o.z},along=delta.x*v.x+delta.y*v.y+delta.z*v.z,away=Math.hypot(delta.x-v.x*along,delta.y-v.y*along,delta.z-v.z*along);return {entity,distance:Math.max(0,along-.25),along,away};}).filter(x=>x.along>=0&&x.along<=options.maxDistance+.1&&x.away<.4);
  f.p.applyDamage=(amount,options)=>{hits.push({id:'p',amount,options});return true};q.applyDamage=(amount,options)=>{hits.push({id:'friend',amount,options});return true};f.p.location={x:9.5,y:-35,z:.5};q.location={x:0.5,y:-35,z:5.5};
  for(let t=70;t<=190;t+=10){f.tick(t);if(scenario==='dodge'&&t===150)f.p.location.z+=5;}
  if(scenario==='stationary'){assert.ok(particles.some(p=>p.id==='hakkai:depths_corridor_warning'));assert.equal(hits.length,1);assert.equal(hits[0].id,'p');assert.equal(hits[0].amount,6);assert.equal(hits[0].options.cause,EntityDamageCause.magic);}else assert.equal(hits.length,0,scenario);
 }
});
test('extreme guardian has bounded extra health and resistance, with the same encounter rewards',async()=>{
 const f=fixture();await f.enter();const s=JSON.parse(f.p.data.get(DARK_SESSION));s.depth=5;f.p.data.set(DARK_SESSION,JSON.stringify(s));f.answer(6,3);await f.dungeon.open(f.p);await f.challenge();f.win();const elite=f.enemies.find(e=>e.typeId==='hakkai:depths_abyss_guardian');assert.ok(elite);assert.equal(elite.effects.find(e=>e.id==='health_boost').options.amplifier,119);assert.equal(elite.effects.find(e=>e.id==='resistance').options.amplifier,1);assert.equal(f.enemies.length,5);
 f.answer(1);await f.dungeon.open(f.p);assert.deepEqual(f.p.products,[['hakkai:chronicle_fragment',1],['hakkai:shard_6',1],['minecraft:iron_ingot',2]]);
});
test('challenge setting restores only its own write if the player becomes invalid or the write throws',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');for(const why of ['move','throw','other']){const f=fixture();await f.enter();const set=f.p.setDynamicProperty.bind(f.p);let triggered=false;f.p.setDynamicProperty=(k,v)=>{set(k,v);if(k===DARK_CHALLENGE_KEY&&!triggered){triggered=true;if(why==='move')f.p.location.x+=10;if(why==='throw')throw Error('after write');if(why==='other')f.p.data.set(k,2)}};f.answer(6,3);await f.dungeon.open(f.p);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),why==='other'?2:undefined,why);}
});
test('exploration setting remains low pressure at deep danger and is reachable from the route menu',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');const f=fixture();await f.enter();const s=JSON.parse(f.p.data.get(DARK_SESSION));s.depth=100;f.p.data.set(DARK_SESSION,JSON.stringify(s));f.answer(5,3,0);await f.dungeon.open(f.p);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),0);await f.challenge();f.win();assert.equal(f.enemies.length,2);for(const e of f.enemies)assert.equal(e.effects.length,0);
});
test('guide can change future difficulty away from a waypoint without changing return location',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');const f=fixture();await f.enter();const before=JSON.parse(f.p.data.get(DARK_SESSION));f.p.location.x+=25;f.answer(4,2);await f.dungeon.open(f.p);assert.equal(f.p.data.get(DARK_CHALLENGE_KEY),2);assert.deepEqual(JSON.parse(f.p.data.get(DARK_SESSION)).return,before.return);
});
test('shared branch battles use the same selected challenge and still advance the expedition',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.p.location={x:82.5,y:-35,z:18.5};f.answer(1,1);await f.dungeon.discoverAt(f.p,{x:82,y:-36,z:18});
 f.p.location={x:64.5,y:-35,z:.5};f.answer(5,3,3);await f.dungeon.openAt(f.p,{x:64,y:-36,z:0});f.answer(5,0);await f.dungeon.open(f.p);f.tick(60);assert.equal(f.enemies[0].effects.find(x=>x.id==='health_boost').options.amplifier,39);f.win();assert.equal(readDarkRoute(f.world,[0,0]).value.wins,1);assert.equal(f.enemies.length,5);
});
test('a difficulty changed while a battle menu is open cannot start a surprise fight',async()=>{
 const {DARK_CHALLENGE_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_challenge.js');for(const route of [false,true]){const f=fixture();await f.enter();let n=0;f.args.form=async()=>{if(route&&++n===1)return 5;f.p.data.set(DARK_CHALLENGE_KEY,3);return 0};const dungeon=setupDarkDungeon(f.args);await dungeon.open(f.p);assert.equal(dungeon.active(),false);assert.ok(f.notices.some(s=>s.includes('挑戦度が変わりました')));}
});
test('optional route travel prepares waypoint and landmark without awarding or bypassing objectives',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');for(const [choice,x,z] of [[0,64,0],[1,0,64],[2,64,64]]){const f=fixture();await f.enter();const get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===x+18&&at.z===z+18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);f.answer(5,4,choice,0);await f.dungeon.open(f.p);assert.deepEqual(f.p.location,{x:x+.5,y:-35,z:z+.5});assert.equal(f.dungeon.read(f.p).depth,1+(x+z)/64);assert.deepEqual(readDarkRoute(f.world,[0,0]).value,{v:1,stage:0,scans:0,wins:0});assert.equal(f.claimCount(),0);}
});
test('optional route travel asks generation for both destination chunks and fails closed',async()=>{
 for(const reason of ['blocked','missingLandmark','movement','route','teleport']){
  const f=fixture();await f.enter();const initial=f.p.data.get(DARK_SESSION),seen=[],get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?(reason==='missingLandmark'?{typeId:'minecraft:air'}:{typeId:'hakkai:moonstone'}):get(at);
  const ready=new Set();f.args.generated=at=>(at.x===0&&at.z===0)||ready.has(`${at.x},${at.z}`);f.args.prepare=(_d,at)=>{seen.push([at.x,at.z]);if(reason==='blocked')return 'blocked';if(reason==='movement')f.p.location.x+=10;if(reason==='route')f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:0,scans:1,wins:0}));ready.add(`${at.x},${at.z}`);return 'waiting'};
  if(reason==='teleport')f.p.tryTeleport=()=>false;const d=setupDarkDungeon(f.args);f.answer(5,4,0,0);await d.open(f.p);assert.equal(f.p.data.get(DARK_SESSION),initial,reason);assert.equal(f.p.location.y,-35);assert.ok(seen.length,reason);if(reason==='missingLandmark'||reason==='teleport')assert.deepEqual(seen,[[64,0],[82,0],[64,18],[82,18]]);
 }
});
test('existing shared enemy models are protected from other expedition cleanup while active',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.ok(s.includes('if(!darkDungeon.isSpawning()&&!darkDungeon.isEnemy(entity)&&!surfaceFrontierCache?.isEnemy(entity))kingdomDepths.onLoad(entity);darkDungeon.onLoad(entity);'));
});
test('route travel revalidates target and shared progress after writing its session',async()=>{
 for(const why of ['route','landmark','movement']){const f=fixture();await f.enter();const original=f.p.data.get(DARK_SESSION),get=f.dimension.getBlock;let block='hakkai:moonstone';f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:block}:get(at);const set=f.p.setDynamicProperty.bind(f.p);let once=false;f.p.setDynamicProperty=(k,v)=>{set(k,v);if(k===DARK_SESSION&&!once){once=true;if(why==='route')f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:0,scans:1,wins:0}));if(why==='landmark')block='minecraft:air';if(why==='movement')f.p.location.x+=10;}};f.answer(5,4,0,0);await f.dungeon.open(f.p);assert.equal(f.p.data.get(DARK_SESSION),original,why);assert.notEqual(f.p.location.x,64.5,why);}
});
test('two full expeditions can be completed with optional waypoint assistance and then safely exited',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.y===-36&&((at.x%64)+64)%64===18&&((at.z%64)+64)%64===18?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.answer(6,2);await f.dungeon.open(f.p);
 for(let stage=0;stage<2;stage++){
  const base=stage*64;
  for(const choice of [0,1]){
   f.answer(5,4,choice,0);await f.dungeon.open(f.p);const x=base+(choice===0?64:0),z=base+(choice===1?64:0);assert.equal(f.p.location.x,x+.5);assert.equal(f.p.location.z,z+.5);
   f.p.location={x:x+18.5,y:-35,z:z+18.5};f.answer(1,1);await f.dungeon.discoverAt(f.p,{x:x+18,y:-36,z:z+18});f.p.location={x:x+.5,y:-35,z:z+.5};f.answer(5,0);await f.dungeon.open(f.p);assert.equal(f.dungeon.active(),true);f.win();
  }
  f.answer(5,4,2,0);await f.dungeon.open(f.p);assert.equal(f.p.location.x,base+64.5);assert.equal(f.p.location.z,base+64.5);f.answer(5,0);await f.dungeon.open(f.p);assert.equal(f.dungeon.active(),true);f.win();assert.equal(readDarkRoute(f.world,[0,0]).value.stage,stage+1);
 }
 f.answer(3,0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.data.get(DARK_SESSION),undefined);assert.equal(f.reports.length,0);
});
test('restarting at a new underground origin preserves the original surface return',async()=>{
 const f=fixture();await f.enter();const previous=JSON.parse(f.p.data.get(DARK_SESSION));f.p.location={x:90.5,y:-35,z:.5};f.answer(1,0);await f.dungeon.open(f.p);const restarted=JSON.parse(f.p.data.get(DARK_SESSION));assert.deepEqual(restarted.origin,[64,0]);assert.deepEqual(restarted.return,previous.return);f.answer(3,0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.data.get(DARK_SESSION),undefined);
});
test('a protected intermediate chunk prevents travel instead of leaving a diagonal gap',async()=>{
 const f=fixture();await f.enter();const original=f.p.data.get(DARK_SESSION),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);const ready=new Set(['0,0']);f.args.generated=at=>ready.has(`${at.x},${at.z}`);const calls=[];f.args.prepare=(_d,at)=>{calls.push([at.x,at.z]);if(at.x===64&&at.z===18)return 'blocked';ready.add(`${at.x},${at.z}`);return 'waiting'};const d=setupDarkDungeon(f.args);f.answer(5,4,0,0);await d.open(f.p);assert.deepEqual(calls,[[64,0],[82,0],[64,18]]);assert.equal(f.p.data.get(DARK_SESSION),original);assert.equal(f.p.location.x,.5);assert.equal(d.active(),false);
});
test('a surface visitor can register the same shared route and return position without teleporting',async()=>{
 const f=fixture(),surface={...f.p.location};f.answer(2);await f.dungeon.open(f.p);const s=f.dungeon.read(f.p);assert.ok(s);assert.deepEqual(f.p.location,surface);assert.deepEqual(s.origin,[0,0]);assert.equal(s.return.y,76);assert.ok(f.notices.some(x=>x.includes('X 2 Z -29')));
 f.p.location={x:.5,y:-35,z:.5};f.answer(4);await f.dungeon.openAt(f.p,{x:0,y:-36,z:0});assert.deepEqual(f.dungeon.read(f.p).origin,[0,0]);f.answer(3,0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);assert.equal(f.p.data.get(DARK_SESSION),undefined);
});
test('walking entry rejects a moved or stale player and cannot overwrite concurrent changes',async()=>{
 for(const why of ['moved','record','writeRace']){const f=fixture();if(why==='writeRace'){const set=f.p.setDynamicProperty.bind(f.p);f.p.setDynamicProperty=(k,v)=>{set(k,v);if(k===DARK_SESSION&&v){f.p.location.x+=20}};f.answer(2);}else f.args.form=async()=>{if(why==='moved')f.p.location.x+=20;else f.p.data.set(DARK_SESSION,'other');return 2};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(f.p.data.get(DARK_SESSION),why==='record'?'other':undefined);assert.equal(f.p.location.y,76);}
});
test('any nearby participant can explicitly stop the shared fight, without progress or rewards',async()=>{
 const f=fixture(),friend=f.player('friend');await f.enter();await f.enter(friend);await f.challenge();f.tick(60);assert.equal(f.enemies.length,1);f.answer(7,0);await f.dungeon.open(friend);assert.equal(f.dungeon.active(),false);assert.equal(f.enemies[0].isValid,false);assert.equal(f.props.size,0);assert.equal(f.claimCount(),0);
});
test('stale or cancelled stop confirmation leaves the original fight active',async()=>{
 for(const why of ['move','cancel','session']){const f=fixture();await f.enter();let handler=async()=>0;f.args.form=(...args)=>handler(...args);const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(d.active(),true);f.system.currentTick=60;d.tick(60);let calls=0;handler=async()=>{if(++calls===1)return 7;if(why==='move')f.p.location.x+=30;if(why==='session')f.p.data.delete(DARK_SESSION);return why==='cancel'?1:0};await d.open(f.p);assert.equal(d.active(),true,why);assert.ok(f.enemies[0].isValid);}
});
test('actual dungeon tick wires generated marks into a voluntary warning hazard while exploring',async()=>{
 const f=fixture();await f.enter();const old=f.dimension.getBlock,particles=[],hits=[];f.world.getAllPlayers=()=>f.players;f.dimension.getBlock=at=>at.x===-12&&at.y===-36&&at.z===12?{typeId:'minecraft:crying_obsidian'}:old(at);f.dimension.spawnParticle=(id,at)=>particles.push({id,at});f.p.location={x:-11.5,y:-35,z:12.5};f.p.applyDamage=(damage,options)=>hits.push({damage,options});for(let t=0;t<=40;t+=10)f.tick(t);assert.ok(particles.length>=16);assert.equal(hits.length,1);assert.equal(hits[0].damage,2);assert.equal(hits[0].options.cause,EntityDamageCause.magic);assert.equal(f.props.size,0);
});
test('travel refuses an intermediate generated chunk without a safe crossing floor',async()=>{
 const f=fixture();await f.enter();const before=f.p.data.get(DARK_SESSION),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.x===82&&at.z===18&&at.y===-36?{typeId:'hakkai:moonstone'}:get(at);f.args.safe=(_d,at)=>!(Math.floor(at.x)===82&&Math.floor(at.z)===0&&at.y===-35);const d=setupDarkDungeon(f.args);f.answer(5,4,0,0);await d.open(f.p);assert.equal(f.p.data.get(DARK_SESSION),before);assert.equal(f.p.location.x,.5);
});
test('blocked routes can start a new entrance at a reached waypoint while preserving the original return and shared record',async()=>{
 const f=fixture();await f.enter();const prev=f.dungeon.read(f.p).return,old='hakkai:dark_route_0_0_v1',value=JSON.stringify({v:1,stage:0,scans:1,wins:0});f.props.set(old,value);f.answer(2,0);await f.dungeon.open(f.p);assert.equal(f.p.location.x,64.5);f.answer(8,0,0);await f.dungeon.open(f.p);assert.deepEqual(f.dungeon.read(f.p).origin,[64,0]);assert.deepEqual(f.dungeon.read(f.p).return,prev);assert.equal(f.props.get(old),value);f.answer(3,0);await f.dungeon.open(f.p);assert.equal(f.p.location.y,76);
});
test('stale restart confirmation does not change the entrance or shared progress',async()=>{
 const f=fixture();await f.enter();const before=f.p.data.get(DARK_SESSION);let i=0;f.args.form=async()=>{if(i++===0)return 8;f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:0,scans:1,wins:0}));return 0};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(f.p.data.get(DARK_SESSION),before);
});
test('restart rechecks old route after its final entrance confirmation',async()=>{
 const f=fixture();await f.enter();const before=f.p.data.get(DARK_SESSION);let i=0;f.args.form=async()=>{i++;if(i===1)return 8;if(i===2)return 0;f.props.set('hakkai:dark_route_0_0_v1',JSON.stringify({v:1,stage:0,scans:1,wins:0}));return 0};const d=setupDarkDungeon(f.args);await d.open(f.p);assert.equal(i,3);assert.equal(f.p.data.get(DARK_SESSION),before);
});
test('same shared expedition continues through three alternative objectives and grants convergence reward',async()=>{
 const {readDarkRoute}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');const f=fixture(),get=f.dimension.getBlock,claims=[];f.dimension.getBlock=at=>at.y===-36&&((at.x%64)+64)%64===18&&((at.z%64)+64)%64===18?{typeId:'hakkai:moonstone'}:get(at);await f.enter();f.args.claimRoute=(p,origin,stage,products,eligible)=>{assert.ok(eligible());claims.push({id:p.id,origin,stage,products});return 'ok'};const d=setupDarkDungeon(f.args);
 const win=()=>{for(let t=f.system.currentTick+10;t<f.system.currentTick+2000&&d.active();t+=10){f.system.currentTick=t;d.tick(t);for(const e of f.enemies.filter(x=>x.isValid)){d.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(d.active(),false)};
 for(const [pick,x,z] of [[0,128,0],[2,0,128]]){
  f.answer(5,4,4,pick,0);await d.open(f.p);assert.equal(f.p.location.x,x+.5);assert.equal(f.p.location.z,z+.5);
  f.p.location={x:x+18.5,y:-35,z:z+18.5};f.answer(1,1);await d.discoverAt(f.p,{x:x+18,y:-36,z:z+18});f.p.location={x:x+.5,y:-35,z:z+.5};f.answer(5,0);await d.open(f.p);assert.equal(d.active(),true);win();
 }
 assert.equal(readDarkRoute(f.world,[0,0]).value.wins,3);
 f.answer(5,4,4,4,0);await d.open(f.p);assert.equal(f.p.location.x,128.5);assert.equal(f.p.location.z,64.5);f.answer(5,0);await d.open(f.p);assert.equal(d.active(),true);win();assert.equal(readDarkRoute(f.world,[0,0]).value.stage,1);
 f.answer(5,1);await d.open(f.p);assert.equal(claims.length,1);assert.deepEqual(claims[0].origin,[0,0]);assert.equal(claims[0].stage,0);
});
test('a blocked primary branch leaves progress intact and a usable alternate remains reachable',async()=>{
 const f=fixture(),get=f.dimension.getBlock;f.dimension.getBlock=at=>at.y===-36&&at.x===146&&at.z===18?{typeId:'hakkai:moonstone'}:get(at);f.args.generated=at=>!(at.x===64&&at.z===0);f.args.prepare=()=> 'blocked';const d=setupDarkDungeon(f.args);f.answer(0);await d.open(f.p);const before=f.p.getDynamicProperty(DARK_SESSION);
 f.answer(5,4,0,0);await d.open(f.p);assert.equal(f.p.getDynamicProperty(DARK_SESSION),before);assert.equal(f.props.size,0);
 f.answer(5,4,4,0,0);await d.open(f.p);assert.equal(f.p.location.x,128.5);assert.equal(f.p.location.z,.5);assert.deepEqual(d.read(f.p).origin,[0,0]);assert.equal(f.props.size,0);
});
