import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {GameMode,Difficulty} from '@minecraft/server';
import {initialTerritories,territoryAt,territoryCenter,bordering,setupTerritoryWar,TERRITORY_STATS,territoryIndustry} from '../Hakkai_v7.1.0/BehaviorPack/scripts/territory_war.js';
import {setupVillageCampaign} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_campaign.js';
function fixture(){
 const props=new Map(),entities=[],players=[],errors=[],messages=[];let absolute=0,other=false,loaded=true,fail=false,seq=0;
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:bell'}),getPlayers:q=>players.filter(e=>e.isValid&&Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance),getEntities:(q={})=>entities.filter(e=>e.isValid&&(!q.tags||q.tags.every(t=>e.tags?.has(t)))&&(!q.families||q.families.every(t=>e.families?.includes(t)))&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance)),spawnEntity(type,location){let e={id:'e'+(++seq),typeId:type,location,isValid:true,tags:new Set(),events:[],families:['monster'],addTag(t){this.tags.add(t)},hasTag(t){return this.tags.has(t)},triggerEvent(t){if(fail)throw Error('fail');this.events.push(t)},remove(){this.isValid=false}};entities.push(e);return e;}};
 const p={id:'p',isValid:true,dimension:d,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,getDynamicProperty:()=>1,sendMessage:m=>messages.push(m)};players.push(p);
 const town={key:'town:minecraft:overworld:0:80:0',d,l:{x:0,y:80,z:0}};
 const world={getAllPlayers:()=>players,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),getDimension:()=>d,getAbsoluteTime:()=>absolute,getDifficulty:()=>Difficulty.Normal,gameRules:{doMobSpawning:true}};
 const system={currentTick:0},args={world,system,random:()=>.2345,safeNear:(_d,p)=>p,otherActive:()=>other,report:(...e)=>errors.push(e)},war=setupTerritoryWar(args);
 return {world,system,args,war,props,entities,players,errors,messages,d,p,town,tick:t=>{system.currentTick=t;war.tick(t)},setAbs:x=>absolute=x,setOther:x=>other=x,setLoaded:x=>loaded=x,setFail:x=>fail=x};
}
function prepare(f){assert.equal(f.war.create(f.p,f.town),true);const map=f.war.load();const i=map.owners.findIndex((_,i)=>i!==12&&bordering(map,i).length);const c=territoryCenter(map,i);f.p.location={...c,y:80};f.setAbs(6000);return i;}
function start(f){let index=prepare(f);for(let t=0;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),true,JSON.stringify({errors:f.errors.map(x=>String(x[1])),messages:f.messages,at:f.p.location,map:f.war.load()}));return index;}
function kill(f,e){f.war.onDeath({deadEntity:e});e.isValid=false;}
function win(f,index){
 let original=f.war.load(),oldOwner=original.owners[index];
 // Allow the last four soldiers to enter without ever exceeding the cap.
 for(let t=1210;t<=1600;t+=10){f.tick(t);const live=f.entities.filter(e=>e.isValid);assert.ok(live.length<=6);if(f.entities.length===10)break;if(live.length===6)for(const e of live.filter(e=>e.typeId.startsWith('hakkai:foe_'+original.factions[oldOwner].slice(-1)+'_')).slice(0,2))kill(f,e);}
 assert.equal(f.entities.length,10);
 for(const e of f.entities.filter(e=>e.isValid&&e.typeId.startsWith('hakkai:foe_'+original.factions[oldOwner].slice(-1)+'_')))kill(f,e);
 f.tick(1610);return original;
}
test('initial four distinct factions, four occupied seeds, varied layouts and exact boundaries',()=>{
 const layouts=new Set();for(let seed=1;seed<=500;seed++){const m=initialTerritories(seed);assert.equal(new Set(m.factions).size,4);assert.equal(new Set(m.owners).size,4);assert.equal(new Set(m.sites).size,4);layouts.add(JSON.stringify(m));for(let i=0;i<4;i++)assert.equal(m.owners[m.sites[i]],i);}assert.ok(layouts.size>450);
 const m={bell:{x:0,z:0},owners:initialTerritories(53).owners};assert.equal(territoryAt(m,{x:-240,z:-240}),0);assert.equal(territoryAt(m,{x:239.999,z:239.999}),24);assert.equal(territoryAt(m,{x:240,z:0}),-1);assert.equal(territoryAt(m,{x:-240.01,z:0}),-1);assert.equal(territoryAt(m,{x:0,z:0}),12);assert.deepEqual(territoryCenter(m,24),{x:192,z:192});assert.ok(bordering(m,0).every(n=>n===1||n===5));
});
test('all realm soldiers use the special high health, damage and rival targeting only when summoned',()=>{
 for(let r=0;r<8;r++)for(let i=0;i<3;i++){const e=JSON.parse(fs.readFileSync(`Hakkai_v7.1.0/BehaviorPack/entities/foe_${r}_${i}.json`))['minecraft:entity'];for(const role of ['soldier','captain']){const k=`hakkai:territory_${role}`,g=e.component_groups[k];assert.equal(g['minecraft:health'].max,TERRITORY_STATS[role].health);assert.equal(g['minecraft:attack'].damage,TERRITORY_STATS[role].attack);assert.deepEqual(e.events[k].add.component_groups,[k]);}assert.ok(e.component_groups['hakkai:frontline']['minecraft:type_family'].family.includes(`hakkai_front_${r}`));assert.deepEqual(e.components['minecraft:behavior.nearest_attackable_target'].entity_types.map(x=>x.filters.value),['player']);}
});
test('consent creation validation, cooldown, actual battle and exactly one conquest',()=>{
 const f=fixture();f.setOther(true);assert.equal(f.war.create(f.p,f.town),false);f.setOther(false);const index=start(f),original=win(f,index);f.tick(1620);let after=f.war.load();assert.equal(after.phase,'ready');assert.notEqual(after.owners[index],original.owners[index]);assert.equal(after.history.length,1);assert.equal(f.entities.filter(e=>e.events.includes('hakkai:territory_captain')).length,2);assert.ok(f.entities.every(e=>e.events.includes('hakkai:frontline')));assert.ok(f.entities.every(e=>!e.isValid));f.tick(1630);assert.equal(f.war.load().history.length,1);assert.equal(after.due,30000);
});
test('stop, restart, unloaded, absence and failed spawn never award territory',()=>{
 for(const mode of ['stop','restart','unloaded','absent','spawn']){const f=fixture(),index=start(f),original=f.war.load().owners[index];if(mode==='stop'){assert.equal(f.war.enable(false),true);assert.equal(f.war.enable(true),false);}if(mode==='unloaded')f.setLoaded(false);if(mode==='absent')f.p.isValid=false;if(mode==='spawn')f.setFail(true);
 if(mode==='restart'){f.tick(1210);const fresh=setupTerritoryWar(f.args);fresh.tick(1220);assert.equal(fresh.load().phase,'ready');assert.equal(fresh.load().owners[index],original);assert.ok(f.entities.every(e=>!e.isValid));continue;}
 for(let t=1210;t<=2300;t+=10)f.tick(t);assert.equal(f.war.active(),false,mode);assert.equal(f.war.load().owners[index],original,mode);assert.equal(f.war.load().history.length,0,mode);
 }
});
test('warning requires continuous player presence, no other conflict and no villagers',()=>{
 const f=fixture();prepare(f);f.tick(0);f.setOther(true);f.tick(600);f.setOther(false);for(let t=610;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),false);const v={isValid:true,location:{...f.p.location},families:['villager']};f.entities.push(v);for(let t=1210;t<=2500;t+=10)f.tick(t);assert.equal(f.war.active(),false);v.isValid=false;for(let t=2510;t<=3710;t+=10)f.tick(t);assert.equal(f.war.active(),true);
});
test('ambiguous result save is idempotent; stale UI cannot change replacement map',()=>{
 const f=fixture(),i=start(f);win(f,i);let fail=true;const write=f.world.setDynamicProperty;f.world.setDynamicProperty=(k,v)=>{write(k,v);if(fail&&k==='hakkai:territory_war_v1'&&JSON.parse(v).phase==='ready'){fail=false;throw Error('after save');}};f.tick(1620);assert.equal(f.war.active(),true);assert.equal(f.war.load().history.length,1);f.tick(1630);assert.equal(f.war.active(),false);const old=f.war.load().siteId;assert.equal(f.war.clear(old),false);assert.ok(f.war.enable(false,old));assert.ok(f.war.clear(old));f.p.location={...f.town.l};assert.ok(f.war.create(f.p,f.town));assert.equal(f.war.enable(false,old),false);assert.equal(f.war.clear(old),false);
});
test('village raids follow the current central territory; controller change restarts warning',()=>{
 const f=fixture();let owner=0,ledger={goods:10,warWins:0},starts=[];const c=setupVillageCampaign({world:f.world,system:f.system,read:()=>ledger,save:(_t,x)=>ledger=x,war:{active:()=>false,start:(_t,_p,x)=>starts.push(x)},getTerritory:()=>({townKey:f.town.key,factions:['realm_0','realm_1'],owners:Array(25).fill(owner)})});assert.ok(c.configure(f.town,true,{faction:'territory',tier:1}));f.setAbs(6000);for(let t=0;t<=600;t+=75){f.system.currentTick=t;c.tick(f.town);}owner=1;for(let t=675;t<=1275;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts.length,0);for(let t=1350;t<=1875;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts[0].faction,'realm_1');
});
test('territory menu asks for approval, revalidates village and rejects obsolete choices',async()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function territoryMenu('),src.indexOf('async function warStrategyMenu('));
 for(const mode of ['accept','decline','moved']){const f=fixture();let calls=0,created=0;const context={villageTerritory:{load:()=>undefined,create:()=>{created++;return true;}},territorySummary:()=>'',WAR_FACTIONS:{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,notice:()=>{},report:()=>{},form:async(_p,_title,body)=>{if(++calls===1)return 0;assert.match(body,/最大6体/);if(mode==='moved')f.p.location.x=100;return mode==='decline'?1:0;}};vm.createContext(context);vm.runInContext(code,context);await context.territoryMenu(f.p,f.town);assert.equal(created,mode==='accept'?1:0);}
});
test('defender victory retains ownership and untracked despawn does not grant a victory',()=>{
 for(const mode of ['defender','despawn']){const f=fixture(),i=start(f),before=f.war.load(),attacker=before.factions[before.owners[bordering(before,i)[0]]];
 // Progress until all entities have been spawned while killing attackers.
 for(let t=1210;t<=1600;t+=10){f.tick(t);const live=f.entities.filter(e=>e.isValid);if(f.entities.length===10)break;if(live.length===6){const target=live.filter(e=>e.typeId.startsWith('hakkai:foe_'+attacker.slice(-1)+'_')).slice(0,2);for(const e of target)kill(f,e);}}
 assert.equal(f.entities.length,10);
 const remaining=f.entities.filter(e=>e.isValid&&e.typeId.startsWith('hakkai:foe_'+attacker.slice(-1)+'_'));if(mode==='despawn')remaining[0].isValid=false;else for(const e of remaining)kill(f,e);
 f.tick(1610);f.tick(1620);const after=f.war.load();assert.equal(after.owners[i],before.owners[i]);assert.equal(after.history.length,mode==='defender'?1:0);
 }
});
test('ambiguous battle reservation is recovered without spawning or awarding a victory',()=>{
 const f=fixture(),index=prepare(f);for(let t=0;t<1200;t+=10)f.tick(t);const write=f.world.setDynamicProperty;let fail=true;f.world.setDynamicProperty=(k,v)=>{write(k,v);if(fail&&k==='hakkai:territory_war_v1'&&JSON.parse(v).phase==='battle'){fail=false;throw Error('saved then threw');}};const old=f.war.load().owners[index];f.tick(1200);assert.equal(f.war.active(),false);assert.equal(f.war.load().phase,'battle');f.tick(1210);assert.equal(f.war.load().phase,'ready');assert.equal(f.war.load().owners[index],old);assert.equal(f.war.load().history.length,0);assert.equal(f.entities.length,0);
});
test('legacy high difficulty requires a personal final boss record and stops when an uncleared player approaches',()=>{
 const f=fixture();f.p.getDynamicProperty=()=>undefined;assert.equal(f.war.create(f.p,f.town),false);f.p.getDynamicProperty=()=>1;start(f);f.tick(1210);const q={...f.p,id:'uncleared',getDynamicProperty:()=>undefined};f.players.push(q);f.tick(1220);f.tick(1230);assert.equal(f.war.active(),false);assert.equal(f.war.load().history.length,0);
});
test('armies with many sectors industrialize: battle view, tiers and deck boarding for the war fleet',()=>{
 assert.deepEqual([0,7,8,11,12,25].map(territoryIndustry),[0,0,2,2,3,3]);
 const f=fixture();const enlisted=[];
 f.args.fleet=()=>({deckSpot:(id,side)=>side==='a'?{location:{x:f.p.location.x-20,y:81,z:f.p.location.z},ship:'s-a'}:undefined,enlist:(e,ship)=>enlisted.push([e.id,ship])});
 f.war=setupTerritoryWar(f.args);f.tick=t=>{f.system.currentTick=t;f.war.tick(t);};
 assert.equal(f.war.battleInfo(),undefined);
 start(f);
 const info=f.war.battleInfo(),map=f.war.load();
 assert.ok(info.id.startsWith('tw'));
 for(const s of info.sides)assert.equal(s.tier,territoryIndustry(map.owners.filter(o=>map.factions[o]===s.faction).length));
 assert.deepEqual(info.sides.map(s=>s.facing),[0,2]);assert.deepEqual(info.hostilePlayers('realm_0'),[]);
 f.tick(1210);f.tick(1250);
 const boarded=f.entities.filter(e=>Math.abs(e.location.x-(f.p.location.x-20))<.01&&e.location.y===81);
 assert.ok(boarded.length>=1,'a soldier boarded the deck');assert.equal(enlisted[0][1],'s-a');
 const units=info.units();assert.ok(units.length>=1&&units.every(u=>[info.sides[0].faction,info.sides[1].faction].includes(u.faction)));
});
