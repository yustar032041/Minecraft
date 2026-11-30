import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode,Difficulty} from '@minecraft/server';
import {KINGDOM_KEY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_charter.js';
import {DEPTHS_KEY,DEPTHS_TAG,depthLevel,setupKingdomDepths} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_depths.js';
function fixture(){
 const props=new Map(),system={currentTick:0},enemies=[],players=[],villagers=[],messages=[],reports=[],forms=[],locations=new Set();let counter=0,difficulty=Difficulty.Normal,busy=false,failTown=false;
 const key=p=>`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`,floors=[{x:80,y:70,z:0},{x:80,y:60,z:0},{x:80,y:50,z:0}],bell={x:0,y:80,z:0};floors.forEach(p=>locations.add(key(p)));
 const dim={id:'minecraft:overworld',isChunkLoaded:()=>true,getBlock:p=>({typeId:locations.has(key(p))?'minecraft:lodestone':'minecraft:air'}),getPlayers(q={}){return players.filter(e=>e.isValid&&(!q.location||distance(e.location,q.location)<=q.maxDistance));},getEntities(q={}){return (q.families?.includes('villager')?villagers:enemies).filter(e=>e.isValid&&(!q.tags||q.tags.every(x=>e.tags.has(x)))&&(!q.location||distance(e.location,q.location)<=q.maxDistance));},spawnEntity(type,at){const e={id:'enemy-'+ ++counter,typeId:type,isValid:true,location:{...at},tags:new Set(),addTag(x){this.tags.add(x)},hasTag(x){return this.tags.has(x)},remove(){this.isValid=false},addEffect(name,_duration,options){(this.effects??=[]).push({name,options})},getComponent:()=>({effectiveMax:100,setCurrentValue(){}})};enemies.push(e);return e;}};
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const p={id:'owner',typeId:'minecraft:player',isValid:true,dimension:dim,location:floors[0],personal:new Map(),getDynamicProperty(k){return this.personal.get(k)},setDynamicProperty(k,v){this.personal.set(k,v)},getGameMode:()=>GameMode.Survival,sendMessage:s=>messages.push(s)};players.push(p);
 props.set(KINGDOM_KEY,JSON.stringify({v:1,owner:p.id,name:'国',dimension:dim.id,bell}));const town={key:'town',data:{goods:50}};
 const world={gameRules:{doMobSpawning:true},getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){v===undefined?props.delete(k):props.set(k,v)},getDifficulty:()=>difficulty,getDimension:()=>dim};
 let answers=[];const args={world,system,form:async(_p,title,body,rows)=>{forms.push({title,body,rows});return answers.shift()},safeNear:(_d,pos)=>({...pos}),getTown:()=>town,readTown:t=>({...t.data}),saveTown:(t,v)=>{t.data=v;if(failTown){failTown=false;throw Error('ambiguous save')}},otherActive:()=>busy,notice:(_p,s)=>messages.push(s),report:(s,e)=>reports.push([s,e])};
 const dungeon=setupKingdomDepths({...args,form:(...values)=>args.form(...values)}),tick=t=>{system.currentTick=t;dungeon.tick(t)},move=i=>p.location={...floors[i]},registerAll=()=>{for(let i=0;i<3;i++){move(i);assert.equal(dungeon.register(p,floors[i]),'ok')}};
 return {props,system,world,dim,p,town,enemies,players,villagers,messages,reports,forms,floors,locations,args,dungeon,tick,move,registerAll,answer:x=>answers=x,setBusy:x=>busy=x,setDifficulty:x=>difficulty=x,failTown:()=>failTown=true};
}
function completeFloor(f,i){f.move(i);assert.equal(f.dungeon.start(f.p,f.floors[i]),true);let max=0;for(let t=f.system.currentTick+10;t<f.system.currentTick+10000&&f.dungeon.active();t+=10){f.tick(t);const active=f.enemies.filter(e=>e.isValid);max=Math.max(max,active.length);for(const e of active){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}assert.ok(max<=3);assert.equal(f.dungeon.active(),false);}

test('three deeper physical floors are registered by the national founder only, without changing blocks',()=>{
 const f=fixture();f.p.id='visitor';assert.equal(f.dungeon.register(f.p,f.floors[0]),'charter');f.p.id='owner';assert.equal(f.dungeon.register(f.p,f.floors[0]),'ok');const before=[...f.locations];f.move(1);f.floors[1].y=66;f.locations.add('80,66,0');assert.equal(f.dungeon.register(f.p,f.floors[1]),'floor');f.floors[1].y=60;assert.equal(f.dungeon.register(f.p,f.floors[1]),'ok');f.move(2);assert.equal(f.dungeon.register(f.p,f.floors[2]),'ok');assert.equal(f.dungeon.load().floors.length,3);assert.ok(before.every(x=>f.locations.has(x)));
});
test('real enemy deaths advance three floors and credit national village stock once per floor',()=>{
 const f=fixture();f.registerAll();for(let i=0;i<3;i++){completeFloor(f,i);assert.equal(f.dungeon.load().cleared,i+1);}assert.equal(f.dungeon.load().phase,'complete');assert.equal(f.town.data.goods,68);assert.equal(f.enemies.length,12);assert.ok(depthLevel(0).health<depthLevel(1).health&&depthLevel(1).health<depthLevel(2).health);assert.equal(f.dungeon.start(f.p,f.floors[2]),false);
});
test('wrong floor, villagers, ongoing war, peaceful and disabled spawning fail closed',()=>{
 const f=fixture();f.registerAll();assert.equal(f.dungeon.start(f.p,f.floors[2]),false);f.move(0);f.setBusy(true);assert.equal(f.dungeon.start(f.p,f.floors[0]),false);f.setBusy(false);f.villagers.push({isValid:true,location:{...f.floors[0]}});assert.equal(f.dungeon.start(f.p,f.floors[0]),false);f.villagers.length=0;f.setDifficulty(Difficulty.Peaceful);assert.equal(f.dungeon.start(f.p,f.floors[0]),false);f.setDifficulty(Difficulty.Normal);f.world.gameRules.doMobSpawning=false;assert.equal(f.dungeon.start(f.p,f.floors[0]),false);
});
test('disappearing enemies, removed lodestone and absence interrupt without rewards',()=>{
 for(const why of ['vanish','block','absence']){const f=fixture();f.registerAll();f.move(0);assert.equal(f.dungeon.start(f.p,f.floors[0]),true);f.tick(100);if(why==='vanish')f.enemies[0].isValid=false;if(why==='block')f.locations.delete('80,70,0');if(why==='absence')f.p.isValid=false;f.tick(110);if(why==='absence')f.tick(710);f.tick(720);assert.equal(f.dungeon.load().phase,'ready',why);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.town.data.goods,50);}
});
test('restart interrupts combat, cleans only exclusive tags and late loading leftovers',()=>{
 const f=fixture();f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);f.tick(100);const old=f.enemies[0],natural={isValid:true,tags:new Set(),hasTag(t){return this.tags.has(t)},remove(){this.isValid=false}};f.enemies.push(natural);const restored=setupKingdomDepths(f.args);restored.tick(110);assert.equal(old.isValid,false);assert.equal(natural.isValid,true);assert.equal(restored.load().phase,'ready');const late={isValid:true,hasTag:t=>t===DEPTHS_TAG,remove(){this.isValid=false}};restored.onLoad(late);assert.equal(late.isValid,false);
});
test('ambiguous village write retries idempotently without doubling the reward',()=>{
 const f=fixture();f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);let failed=false;
 for(let t=10;t<3000&&f.dungeon.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}if(!failed&&f.enemies.length===3){f.failTown();failed=true;}}
 assert.equal(f.town.data.goods,53);assert.equal(f.dungeon.load().cleared,1);assert.equal(f.dungeon.active(),false);
});
test('changed charter after a fight ends prevents reward and releases the active battle',()=>{
 const f=fixture();f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<=500;t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}if(f.enemies.length===3&&!f.enemies.some(e=>e.isValid)){f.tick(t+10);f.props.delete(KINGDOM_KEY);f.tick(t+20);break;}}assert.equal(f.town.data.goods,50);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.dungeon.active(),false);
});
test('real entry points wire lodestone, explicit compass, exclusivity and lifecycle',()=>{
 const s=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');for(const text of ["b.typeId==='minecraft:lodestone'","e.itemStack?.typeId===ns+'relic_key'",'kingdomDepths.open(p,at)','kingdomDepths.isSpawning()','kingdomDepths.onDeath(e)','kingdomDepths.onLoad(entity)','kingdomDepths.tick(t)','!kingdomDepths.active()'])assert.ok(s.includes(text),text);
});

test('founder can cancel a partially registered dungeon; a visitor cannot',async()=>{
 const f=fixture();assert.equal(f.dungeon.register(f.p,f.floors[0]),'ok');f.p.id='visitor';f.answer([1,0]);await f.dungeon.open(f.p,f.floors[0]);assert.ok(f.dungeon.load());f.p.id='owner';f.answer([1,0]);await f.dungeon.open(f.p,f.floors[0]);assert.equal(f.dungeon.load(),undefined);assert.equal(f.locations.size,3);
});
test('manual interruption requires confirmation and never grants progress',async()=>{
 const f=fixture();f.registerAll();f.move(0);assert.equal(f.dungeon.start(f.p,f.floors[0]),true);f.tick(100);f.answer([3,1]);await f.dungeon.open(f.p,f.floors[0]);assert.equal(f.dungeon.active(),true);f.answer([3,0]);await f.dungeon.open(f.p,f.floors[0]);f.tick(110);assert.equal(f.dungeon.active(),false);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.town.data.goods,50);assert.ok(f.enemies.every(e=>!e.isValid));
});
test('stale menu responses cannot register or start after another player changes the dungeon',async()=>{
 const f=fixture();let count=0;f.args.form=async()=>{count++;f.world.setDynamicProperty(DEPTHS_KEY,'changed');return 0};const d=setupKingdomDepths(f.args);await d.open(f.p,f.floors[0]);assert.equal(count,1);assert.equal(f.props.get(DEPTHS_KEY),'changed');
});

test('orphaned dungeon can be cleared by its founder after the kingdom is dissolved',async()=>{
 const f=fixture();f.registerAll();f.props.delete(KINGDOM_KEY);f.p.id='visitor';f.answer([0]);await f.dungeon.open(f.p,f.floors[2]);assert.ok(f.dungeon.load());f.p.id='owner';f.answer([0]);await f.dungeon.open(f.p,f.floors[2]);assert.equal(f.dungeon.load(),undefined);assert.equal(f.locations.size,3);
});
test('five-second warning uses bounded existing visual particles without blocking battle when particles fail',()=>{
 const f=fixture();let visual=0;f.dim.spawnParticle=()=>{visual++;if(visual%2)throw Error('visual unavailable')};f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<100;t+=10)f.tick(t);assert.equal(visual,32);assert.equal(f.enemies.length,0);f.tick(100);assert.equal(f.enemies.length,1);
});

test('completed expedition can be repeated with a new run id; founder alone can reset',async()=>{
 const f=fixture();f.registerAll();for(let i=0;i<3;i++)completeFloor(f,i);const old=f.dungeon.load().id;f.p.id='visitor';f.answer([2,0]);await f.dungeon.open(f.p,f.floors[2]);assert.equal(f.dungeon.load().id,old);f.p.id='owner';f.answer([2,0]);await f.dungeon.open(f.p,f.floors[2]);assert.ok(f.dungeon.load().id>old);assert.equal(f.dungeon.load().cleared,0);completeFloor(f,0);assert.equal(f.town.data.goods,71);
});
test('documentation identifies user-built rooms, ordering, safety and unfinished natural structures',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/village_guide.js'),page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='自分たちの地下遠征');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/自動生成しません/);assert.match(page[1],/未検証/);
});

test('already committed progress is recognized even if the write throws and the country disappears',()=>{
 const f=fixture(),original=f.world.setDynamicProperty.bind(f.world);let raised=false;f.world.setDynamicProperty=(key,value)=>{original(key,value);if(key===DEPTHS_KEY&&typeof value==='string'&&JSON.parse(value).cleared===1&&!raised){raised=true;f.props.delete(KINGDOM_KEY);throw Error('after write')}};
 f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<3000&&f.dungeon.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(raised,true);assert.equal(f.town.data.goods,53);assert.equal(f.dungeon.load().cleared,1);assert.equal(f.dungeon.active(),false);
});
test('a last death after all players leave cannot grant a victory during the grace period',()=>{
 const f=fixture();f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<=160;t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(f.enemies.length,3);f.p.isValid=false;f.tick(170);f.tick(180);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.town.data.goods,50);
});
test('floor report shows registered positions and current battle counts without modifying the world',async()=>{
 const f=fixture();f.registerAll();f.move(0);const raw=f.props.get(DEPTHS_KEY),before=[...f.locations];f.answer([5,0]);await f.dungeon.open(f.p,f.floors[0]);let report=f.forms.at(-1);assert.equal(report.title,'§6階層と戦況');assert.match(report.body,/第一層・朽ちた入口｜次の階｜磁石を確認/);assert.match(report.body,/第二層・亡者の回廊｜未到達｜磁石を確認/);assert.match(report.body,/通路、足場、安全/);assert.equal(f.props.get(DEPTHS_KEY),raw);assert.deepEqual([...f.locations],before);
 assert.equal(f.dungeon.start(f.p,f.floors[0]),true);f.tick(100);f.answer([5,0]);await f.dungeon.open(f.p,f.floors[0]);report=f.forms.at(-1);assert.match(report.body,/未出現 2、追跡中 1/);assert.equal(f.enemies.filter(e=>e.isValid).length,1);
});
test('floor report handles missing and unloaded lodestones without changing or recreating them',async()=>{
 const f=fixture();f.registerAll();f.move(0);f.locations.delete('80,60,0');const isLoaded=f.dim.isChunkLoaded;f.dim.isChunkLoaded=p=>p.y===50?false:isLoaded(p);f.answer([5,0]);await f.dungeon.open(f.p,f.floors[0]);const report=f.forms.at(-1);assert.match(report.body,/第二層・亡者の回廊｜未到達｜磁石なし/);assert.match(report.body,/第三層・深淵の間｜未到達｜未読込または確認不可/);assert.equal(f.locations.has('80,60,0'),false);
});
test('floor report refuses a stale asynchronous menu',async()=>{
 for(const why of ['record','charter','distance']){const f=fixture();f.registerAll();f.move(0);const orig=f.args.form;f.args.form=async(...a)=>{if(why==='record')f.props.set(DEPTHS_KEY,'changed');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='distance')f.p.location.x+=50;return orig(...a)};const d=setupKingdomDepths(f.args);f.answer([5,0]);await d.open(f.p,f.floors[0]);assert.ok(!f.forms.some(x=>x.title==='§6階層と戦況'),why);}
});
test('partially registered dungeon can show existing floor positions without changing the world',async()=>{
 for(const count of [1,2]){const f=fixture();for(let i=0;i<count;i++){f.move(i);assert.equal(f.dungeon.register(f.p,f.floors[i]),'ok')}const raw=f.props.get(DEPTHS_KEY),blocks=[...f.locations];f.answer([3,0]);await f.dungeon.open(f.p,f.floors[count-1]);const page=f.forms.at(-1);assert.equal(page.title,'登録済み階層');assert.match(page.body,/第一層・朽ちた入口｜磁石を確認/);assert.match(page.body,/X 80 Y 70 Z 0/);if(count===2)assert.match(page.body,/第二層・亡者の回廊/);assert.doesNotMatch(page.body,/第三層・深淵/);assert.match(page.body,/通路・足場・安全は保証しません/);assert.equal(f.props.get(DEPTHS_KEY),raw);assert.deepEqual([...f.locations],blocks);}
});
test('partial floor status is cancelled if authorization or record changes during menu or queries',async()=>{
 for(const why of ['record','charter','distance','query']){const f=fixture();assert.equal(f.dungeon.register(f.p,f.floors[0]),'ok');let calls=0;const orig=f.args.form;f.args.form=async(...args)=>{if(++calls===1){if(why==='record')f.props.set(DEPTHS_KEY,'other');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='distance')f.p.location.x+=50;if(why==='query'){const block=f.dim.getBlock;let n=0;f.dim.getBlock=p=>{const result=block(p);if(++n===2)f.props.set(DEPTHS_KEY,'other');return result}}}return orig(...args)};f.answer([3,0]);await setupKingdomDepths(f.args).open(f.p,f.floors[0]);assert.ok(!f.forms.some(x=>x.title==='登録済み階層'),why);}
});

function companion(f,id){const p={...f.p,id,personal:new Map(),location:{...f.floors[0]}};f.players.push(p);return p;}
test('only volunteers count for presence, bystanders cannot grant victory or keep spawning',()=>{
 const f=fixture();f.registerAll();f.move(0);const bystander=companion(f,'bystander');assert.equal(f.dungeon.start(f.p,f.floors[0]),true);
 f.tick(100);assert.equal(f.enemies.length,1);f.p.isValid=false;f.tick(130);assert.equal(f.enemies.length,1);f.dungeon.onDeath({deadEntity:f.enemies[0]});f.enemies[0].isValid=false;f.tick(140);assert.equal(f.enemies.length,1);f.tick(730);f.tick(740);assert.equal(f.dungeon.active(),false);assert.equal(f.town.data.goods,50);assert.equal(bystander.isValid,true);
});
test('volunteers join and leave explicitly, survive movement, and are removed on death or logout',()=>{
 const f=fixture();f.registerAll();f.move(0);const p=companion(f,'friend');assert.equal(f.dungeon.start(f.p,f.floors[0]),true);assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'joined');assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'already');f.p.isValid=false;f.tick(100);assert.equal(f.enemies.length,1);p.location.x+=40;f.tick(130);assert.equal(f.enemies.length,1);p.location.x-=40;f.tick(140);assert.equal(f.enemies.length,2);f.dungeon.onDeath({deadEntity:p});f.tick(170);assert.equal(f.enemies.length,2);assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'joined');f.dungeon.leave(p.id);f.tick(200);assert.equal(f.enemies.length,2);assert.equal(f.dungeon.changeParty(p,f.floors[0],false),'not_joined');
});
test('party capacity and correct floor, proximity, mode and charter are enforced',()=>{
 const f=fixture();f.registerAll();f.move(0);assert.equal(f.dungeon.start(f.p,f.floors[0]),true);for(let i=0;i<7;i++)assert.equal(f.dungeon.changeParty(companion(f,'p'+i),f.floors[0],true),'joined');const p=companion(f,'extra');assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'full');assert.equal(f.dungeon.changeParty(f.players[1],f.floors[0],false),'left');assert.equal(f.dungeon.changeParty(p,f.floors[1],true),'invalid');p.location.x+=8;assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'invalid');p.location.x-=8;p.getGameMode=()=>GameMode.Creative;assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'invalid');p.getGameMode=()=>GameMode.Survival;f.props.delete(KINGDOM_KEY);assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'invalid');
});
test('party menu requires confirmation, toggles only the caller and rejects stale responses',async()=>{
 for(const why of ['confirm','cancel','record','charter','distance','outcome']){const f=fixture();f.registerAll();f.move(0);const p=companion(f,'friend');f.dungeon.start(f.p,f.floors[0]);const record=f.props.get(DEPTHS_KEY),charter=f.props.get(KINGDOM_KEY);let calls=0;f.args.form=async(_p,title)=>{calls++;if(calls===1)return 6;assert.equal(title,'地下遠征の協力');if(why==='record')f.props.set(DEPTHS_KEY,'changed');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='distance')p.location.x+=30;if(why==='outcome'){f.world.gameRules.doMobSpawning=false;f.tick(10)}return why==='cancel'?1:0;};await f.dungeon.open(p,f.floors[0]);assert.equal(calls,2);if(why==='outcome'){assert.equal(f.dungeon.changeParty(p,f.floors[0],false),'invalid');continue;}f.props.set(DEPTHS_KEY,record);f.props.set(KINGDOM_KEY,charter);p.location={...f.floors[0]};assert.equal(f.dungeon.changeParty(p,f.floors[0],false),why==='confirm'?'left':'not_joined',why);assert.equal(f.dungeon.changeParty(f.p,f.floors[0],false),'left');}
});
test('party member can complete a floor even if starter leaves, without extra personal items',()=>{
 const f=fixture();f.registerAll();f.move(0);const p=companion(f,'friend');f.dungeon.start(f.p,f.floors[0]);assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'joined');f.dungeon.leave(f.p.id);f.p.isValid=false;
 for(let t=10;t<2000&&f.dungeon.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(f.dungeon.load().cleared,1);assert.equal(f.town.data.goods,53);
});
test('party is ephemeral after restart and real lifecycle removes players on leave',()=>{
 const f=fixture();f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);const restored=setupKingdomDepths(f.args);restored.tick(10);assert.equal(restored.changeParty(f.p,f.floors[0],true),'invalid');assert.equal(restored.load().phase,'ready');const s=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');assert.match(s,/playerLeave',\(\{playerId\}\)=>\{kingdomDepths\.leave\(playerId\)/);
});
test('bystander present at the last enemy death cannot earn a victory after all participants leave',()=>{
 const f=fixture();f.registerAll();f.move(0);companion(f,'bystander');f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<=160;t+=10){f.tick(t);if(f.enemies.length<3)for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(f.enemies.length,3);const last=f.enemies[2];f.dungeon.leave(f.p.id);f.dungeon.onDeath({deadEntity:last});last.isValid=false;f.tick(170);f.tick(180);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.town.data.goods,50);
});

test('each floor spawns its own exclusive enemy, and late untagged instances are removed',async()=>{
 const {DEPTHS_ENEMY_TYPES}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_depths.js');const f=fixture();f.registerAll();for(let i=0;i<3;i++){const before=f.enemies.length;completeFloor(f,i);assert.ok(f.enemies.slice(before).every(e=>e.typeId===DEPTHS_ENEMY_TYPES[i]));}
 for(const typeId of DEPTHS_ENEMY_TYPES){const stray={typeId,id:'orphan',isValid:true,hasTag:()=>false,remove(){this.isValid=false}};f.dungeon.onLoad(stray);assert.equal(stray.isValid,false);}
});
test('failed enemy initialization is removed or retried, with no progress or repeated spawns while cleanup fails',()=>{
 const f=fixture();f.registerAll();f.move(0);const original=f.dim.spawnEntity;let attempts=0;f.dim.spawnEntity=(type,at)=>{const e=original(type,at);e.addTag=()=>{throw Error('tag failed')};e.remove=()=>{attempts++;if(attempts<4)throw Error('remove failed');e.isValid=false};return e};f.dungeon.start(f.p,f.floors[0]);f.tick(100);assert.equal(f.enemies.length,1);f.tick(110);f.tick(120);f.tick(130);f.tick(140);assert.equal(f.enemies.length,1);assert.equal(f.enemies[0].isValid,false);assert.equal(f.dungeon.load().cleared,0);assert.equal(f.town.data.goods,50);
});
test('untagged orphan cleanup retries after load without touching unrelated entities',()=>{
 const f=fixture();let calls=0;const e={typeId:'hakkai:depths_entrance_warden',id:'orphan',isValid:true,hasTag:()=>false,remove(){if(++calls<2)throw Error('not yet');this.isValid=false;}};f.dungeon.onLoad(e);assert.equal(e.isValid,true);f.tick(10);assert.equal(e.isValid,false);assert.equal(calls,2);
});

async function recordKey(){return (await import('../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_depths.js')).DEPTHS_PERSONAL_KEY;}
function beatStartedFloor(f){const limit=f.system.currentTick+3000;for(let t=f.system.currentTick+10;t<limit&&f.dungeon.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}}
test('personal record goes only to present voluntary survivors, is additive, and grants no items',async()=>{
 const key=await recordKey(),f=fixture();f.registerAll();f.move(0);const friend=companion(f,'friend'),bystander=companion(f,'bystander'),left=companion(f,'left'),distant=companion(f,'distant');
 f.dungeon.start(f.p,f.floors[0]);for(const p of [friend,left,distant])assert.equal(f.dungeon.changeParty(p,f.floors[0],true),'joined');assert.equal(f.dungeon.changeParty(left,f.floors[0],false),'left');distant.location.x+=30;friend.personal.set(key,4);beatStartedFloor(f);
 assert.equal(f.dungeon.load().cleared,1);assert.equal(f.p.personal.get(key),1);assert.equal(friend.personal.get(key),5);for(const p of [bystander,left,distant])assert.equal(p.personal.has(key),false);
});
test('shared progress must be confirmed before recording; ambiguous writes retry without double credit',async()=>{
 const key=await recordKey();for(const kind of ['before','after']){const f=fixture(),old=f.world.setDynamicProperty.bind(f.world);let failed=false;f.world.setDynamicProperty=(k,v)=>{if(k===DEPTHS_KEY&&typeof v==='string'&&JSON.parse(v).cleared===1&&!failed){failed=true;if(kind==='after')old(k,v);throw Error('save failed')}old(k,v)};f.registerAll();f.move(0);f.dungeon.start(f.p,f.floors[0]);for(let t=10;t<1000&&!failed;t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(f.p.personal.has(key),false,kind);assert.equal(f.town.data.goods,53,kind);f.tick(f.system.currentTick+10);assert.equal(f.dungeon.load().cleared,1,kind);assert.equal(f.p.personal.get(key),1,kind);assert.equal(f.town.data.goods,53,kind);}
});
test('corrupt and failed personal writes do not change shared victory or overwrite data',async()=>{
 const key=await recordKey();for(const kind of ['bad','before','after']){const f=fixture();f.registerAll();f.move(0);const p=f.p;if(kind==='bad')p.personal.set(key,'bad');if(kind!=='bad')p.setDynamicProperty=function(k,v){if(kind==='after')this.personal.set(k,v);throw Error('personal save failed')};f.dungeon.start(p,f.floors[0]);beatStartedFloor(f);assert.equal(f.dungeon.load().cleared,1,kind);assert.equal(f.town.data.goods,53,kind);assert.equal(p.personal.get(key),kind==='bad'?'bad':kind==='after'?1:undefined,kind);assert.ok(f.reports.some(([s])=>s==='地下遠征の個人記録'),kind);}
});
test('read-only record screen describes the personal bitset and refuses stale responses',async()=>{
 const key=await recordKey();for(const stale of [false,true]){const f=fixture();f.registerAll();f.move(0);f.p.personal.set(key,5);const raw=f.props.get(DEPTHS_KEY),original=f.args.form;f.args.form=async(...args)=>{const r=await original(...args);if(stale&&f.forms.length===1)f.props.set(DEPTHS_KEY,'stale');return r;};f.answer([7,0]);await f.dungeon.open(f.p,f.floors[0]);const page=f.forms.find(x=>x.title==='§b自分の地下遠征記録');if(stale)assert.equal(page,undefined);else{assert.match(page.body,/◆ 記録済み｜第一層/);assert.match(page.body,/◇ 未記録｜第二層/);assert.match(page.body,/◆ 記録済み｜第三層/);assert.match(page.body,/アイテム報酬はありません/);assert.equal(f.props.get(DEPTHS_KEY),raw);}assert.equal(f.p.personal.get(key),5);}
});
test('reentrant finish cannot double-commit country stock or personal record',async()=>{
 const key=await recordKey(),f=fixture();f.registerAll();f.move(0);const old=f.p.setDynamicProperty;let writes=0;f.p.setDynamicProperty=function(k,v){writes++;f.dungeon.tick(f.system.currentTick);old.call(this,k,v)};f.dungeon.start(f.p,f.floors[0]);beatStartedFloor(f);assert.equal(f.dungeon.load().cleared,1);assert.equal(f.town.data.goods,53);assert.equal(f.p.personal.get(key),1);assert.equal(writes,1);
});
test('changed personal state is never overwritten by a stale award snapshot',async()=>{
 const key=await recordKey(),f=fixture();f.registerAll();f.move(0);let reads=0;f.p.getDynamicProperty=function(k){if(k===key&&++reads===2)this.personal.set(k,4);return this.personal.get(k)};f.dungeon.start(f.p,f.floors[0]);beatStartedFloor(f);assert.equal(f.p.personal.get(key),4);assert.equal(f.dungeon.load().cleared,1);assert.equal(f.town.data.goods,53);
});
test('disconnected victor cannot receive a personal write after victory or stop the country commit',async()=>{
 const key=await recordKey(),f=fixture();f.registerAll();f.move(0);const friend=companion(f,'friend');f.dungeon.start(f.p,f.floors[0]);f.dungeon.changeParty(friend,f.floors[0],true);
 for(let t=10;t<=160;t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.dungeon.onDeath({deadEntity:e});e.isValid=false;}}
 f.tick(170);friend.isValid=false;f.tick(180);assert.equal(f.p.personal.get(key),1);assert.equal(friend.personal.has(key),false);assert.equal(f.dungeon.load().cleared,1);
});
test('discovery gallery uses three distinct icons and only opens unlocked fictional research',async()=>{
 const f=fixture(),key=await recordKey();f.registerAll();f.move(0);f.p.personal.set(key,5);const raw=f.props.get(DEPTHS_KEY);f.answer([8,0,0]);await f.dungeon.open(f.p,f.floors[0]);const list=f.forms.find(x=>x.title==='§b地下遠征・発見資料');assert.equal(list.rows[0][1],'textures/ui/hakkai_depths_entrance_tablet');assert.equal(list.rows[1][1],undefined);assert.equal(list.rows[2][1],'textures/ui/hakkai_depths_abyss_core');assert.match(list.body,/想像上/);assert.ok(f.forms.some(x=>x.title==='入口の刻板'));assert.equal(f.props.get(DEPTHS_KEY),raw);assert.equal(f.p.personal.get(key),5);
 f.forms.length=0;f.answer([8,1]);await f.dungeon.open(f.p,f.floors[0]);assert.ok(!f.forms.some(x=>x.title==='回廊の鍵印'));assert.match(f.messages.at(-1),/個人記録/);
});
test('gallery refuses stale country, position, record and lost personal unlock after menu',async()=>{
 const key=await recordKey();for(const why of ['charter','distance','world','personal']){const f=fixture();f.registerAll();f.move(0);f.p.personal.set(key,1);let calls=0;const orig=f.args.form;f.args.form=async(...args)=>{const r=await orig(...args);if(++calls===2){if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='distance')f.p.location.x+=40;if(why==='world')f.props.set(DEPTHS_KEY,'changed');if(why==='personal')f.p.personal.set(key,0);}return r};f.answer([8,0,0]);await f.dungeon.open(f.p,f.floors[0]);assert.ok(!f.forms.some(x=>x.title==='入口の刻板'),why);}
});

test('special attacks are integrated into active fights and cancel when encounter state changes',()=>{
 for(const why of ['normal','withdraw','enemyDeath','playerDeath','charter','record','lodestone','peaceful','noSpawning']){
  const f=fixture(),hits=[],particles=[];f.registerAll();f.move(0);
  f.dim.spawnParticle=(id,at)=>particles.push({id,at});f.dim.getBlockFromRay=()=>undefined;
  f.dim.getEntitiesFromRay=(origin,_dir,opts)=>[{entity:f.p,distance:Math.max(0,Math.hypot(origin.x-f.p.location.x,origin.y-(f.p.location.y+.9),origin.z-f.p.location.z)-.2)}].filter(x=>x.distance<=opts.maxDistance);
  f.p.applyDamage=(amount)=>hits.push(amount);assert.equal(f.dungeon.start(f.p,f.floors[0]),true);f.tick(100);
  f.enemies[0].dimension=f.dim;f.enemies[0].location={x:82,y:70,z:0};
  for(const t of [110,120,130]){f.tick(t);for(const e of f.enemies)e.dimension=f.dim;}
  f.tick(140);assert.ok(particles.some(x=>x.id==='hakkai:depths_stone_warning'),why);
  f.tick(150);f.tick(160);for(const e of f.enemies)e.dimension=f.dim;f.tick(170);
  if(why==='withdraw')f.dungeon.leave(f.p.id);
  if(why==='enemyDeath')f.dungeon.onDeath({deadEntity:f.enemies[0]});
  if(why==='playerDeath')f.dungeon.onDeath({deadEntity:f.p});
  if(why==='charter')f.props.delete(KINGDOM_KEY);
  if(why==='record'){const c=JSON.parse(f.props.get(DEPTHS_KEY));c.owner='different';f.props.set(DEPTHS_KEY,JSON.stringify(c));}
  if(why==='lodestone')f.locations.delete('80,70,0');
  if(why==='peaceful')f.setDifficulty(Difficulty.Peaceful);
  if(why==='noSpawning')f.world.gameRules.doMobSpawning=false;
  f.tick(180);assert.equal(hits.length,why==='normal'?1:0,why);
 }
});
