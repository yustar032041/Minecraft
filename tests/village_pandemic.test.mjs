import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode,Difficulty,EntityDamageCause} from '@minecraft/server';
import {KINGDOM_KEY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_charter.js';
import {setupVillagePandemic} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_pandemic.js';
import {setupVillageWar,warPlan} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_war.js';

function fixture({real=false}={}){
 const props=new Map(),players=[],villagers=[],enemies=[],messages=[],reports=[],system={currentTick:0};let absolute=0,difficulty=Difficulty.Normal,loaded=true,other=false,count=0,answers=[],afterForm=()=>{},failSave=false;
 const bell={x:0,y:80,z:0},distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),townKey='town:minecraft:overworld:0:80:0';
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:bell'}),getPlayers(q={}){return players.filter(p=>p.isValid&&(!q.location||distance(p.location,q.location)<=q.maxDistance));},getEntities(q={}){return (q.families?.includes('villager')?villagers:enemies).filter(e=>e.isValid&&(!q.tags||q.tags.every(x=>e.tags.has(x)))&&(!q.location||distance(e.location,q.location)<=q.maxDistance));},spawnEntity(type,location){const effects=[];const health={effectiveMax:144,currentValue:20,setCurrentValue(v){this.currentValue=v}};const e={id:`z${++count}`,typeId:type,isValid:true,dimension:d,location:{...location},effects,tags:new Set(),addTag(x){this.tags.add(x)},hasTag(x){return this.tags.has(x)},remove(){this.isValid=false},addEffect(n,duration,options){effects.push({n,duration,options})},getComponent:()=>health};enemies.push(e);return e;}};
 const p={id:'founder',typeId:'minecraft:player',isValid:true,dimension:d,location:{...bell},getGameMode:()=>GameMode.Survival,sendMessage:m=>messages.push(m)};players.push(p);const v={id:'v',typeId:'minecraft:villager_v2',isValid:true,location:{x:2,y:80,z:0},dimension:d};villagers.push(v);
 const town={key:townKey,d,l:bell,data:{goods:50,warWins:0}},world={gameRules:{doMobSpawning:true,mobGriefing:false},getAbsoluteTime:()=>absolute,getDifficulty:()=>difficulty,getDimension:()=>d,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v)};
 props.set(KINGDOM_KEY,JSON.stringify({v:1,name:'国',owner:p.id,dimension:d.id,bell}));
 const read=t=>{const x=props.get('hakkai:'+t.key);if(x!==undefined)t.data=JSON.parse(x);return {...t.data}};
 const save=(t,data)=>{props.set('hakkai:'+t.key,JSON.stringify(data));if(failSave){failSave=false;throw Error('after mutation')}t.data=data;};
 let active=false,starts=[],stops=0;const fake={active:()=>active,start:(t,player,options)=>{starts.push({t,player,options});active=true;return true},stopPandemic:()=>{stops++;active=false;return true}};
 const report=(...args)=>reports.push(args),war=real?setupVillageWar({world,system,townRecord:read,townSave:save,safeNear:(_d,p)=>p,notice:(_p,m)=>messages.push(m),report}):fake;
 const args={world,system,read,save,war,getTown:()=>town,otherActive:()=>other,notice:(_p,m)=>messages.push(m),report,form:async(_p,title,body,rows)=>{afterForm(title);return answers.shift()}};
 const pandemic=setupVillagePandemic(args),step=t=>{system.currentTick=t;pandemic.globalTick()},arm=(start=80)=>{for(let t=start;t<=start+1200;t+=80)step(t)};
 return {props,players,villagers,enemies,p,town,d,world,system,messages,reports,war,pandemic,args,read,save,step,arm,starts,getStops:()=>stops,setActive:x=>active=x,setAbs:x=>absolute=x,setOther:x=>other=x,setLoaded:x=>loaded=x,setDifficulty:x=>difficulty=x,answer:x=>answers=x,onForm:f=>afterForm=f,failSave:()=>failSave=true};
}

test('only the registered founder at their home can enable an initially disabled outbreak',()=>{
 const f=fixture();f.arm();assert.equal(f.starts.length,0);f.p.id='visitor';assert.equal(f.pandemic.configure(f.p,f.town,true),false);f.p.id='founder';f.p.location.x=30;assert.equal(f.pandemic.configure(f.p,f.town,true),false);f.p.location.x=0;assert.equal(f.pandemic.configure(f.p,f.town,true),true);assert.deepEqual({...f.read(f.town).pandemic,charter:'x'},{enabled:true,due:24000,charter:'x'});assert.equal(f.pandemic.configure(f.p,f.town,true),false);
});
test('loaded home and a nearby survival player receive a continuous 60-second warning before the existing war begins',()=>{
 const f=fixture();assert.equal(f.pandemic.configure(f.p,f.town,true),true);f.setAbs(23999);f.arm();assert.equal(f.starts.length,0);f.setAbs(24000);f.p.isValid=false;f.step(2000);assert.equal(f.starts.length,0);f.p.isValid=true;f.arm(2080);assert.equal(f.starts.length,1);assert.deepEqual(f.starts[0].options,{faction:'pandemic',tier:1});assert.equal(f.read(f.town).pandemic.due,48000);assert.ok(f.messages.some(x=>x.includes('60秒')));
});
test('warning resets after gaps, missing residents, unloaded chunk, other battles or disabled mob spawning',()=>{
 for(const why of ['gap','resident','unloaded','battle','spawn']){const f=fixture();f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.step(80);if(why==='resident')f.villagers[0].isValid=false;if(why==='unloaded')f.setLoaded(false);if(why==='battle')f.setOther(true);if(why==='spawn')f.world.gameRules.doMobSpawning=false;if(why==='gap')f.step(400);else{f.step(160);f.villagers[0].isValid=true;f.setLoaded(true);f.setOther(false);f.world.gameRules.doMobSpawning=true;f.step(240);}f.step(1280);assert.equal(f.starts.length,0,why);}
});
test('stopping and country removal interrupt only pandemic raids and prevent later automatic starts',()=>{
 const f=fixture();f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();assert.equal(f.starts.length,1);assert.equal(f.pandemic.configure(f.p,f.town,false),true);assert.equal(f.read(f.town).pandemic.enabled,false);assert.ok(f.getStops()>0);f.setAbs(48000);f.arm(1600);assert.equal(f.starts.length,1);
 const g=fixture();g.pandemic.configure(g.p,g.town,true);g.setAbs(24000);g.arm();g.props.delete(KINGDOM_KEY);g.step(1600);assert.ok(g.getStops()>0);
});
test('an ambiguous schedule write reserves the next day and does not start twice',()=>{
 const f=fixture();f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);for(let t=80;t<1280;t+=80)f.step(t);f.failSave();f.step(1280);assert.equal(f.starts.length,0);assert.equal(f.read(f.town).pandemic.due,48000);f.arm(1360);assert.equal(f.starts.length,0);assert.ok(f.reports.length);
});
test('form rechecks founder, home and ledger after confirmation',async()=>{
 for(const change of ['none','move','ledger','charter','decline','visitor']){const f=fixture();f.answer([0,change==='decline'?1:0]);if(change==='visitor')f.p.id='visitor';f.onForm(title=>{if(!title.includes('有効化？'))return;if(change==='move')f.p.location.x=40;if(change==='ledger')f.save(f.town,{goods:51});if(change==='charter')f.props.delete(KINGDOM_KEY)});await f.pandemic.open(f.p,f.town);assert.equal(Boolean(f.read(f.town).pandemic?.enabled),change==='none',change);}
});
test('pandemic uses the real war controller: strong mobs, actual deaths, three waves and the village reward',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();assert.equal(f.war.active(),true);assert.equal(f.read(f.town).warBattle.faction,'pandemic');let max=0;
 for(let t=f.system.currentTick+10;t<10000&&f.war.active();t+=10){f.system.currentTick=t;f.war.tick(t);const active=f.enemies.filter(e=>e.isValid);max=Math.max(max,active.length);for(const e of active){f.war.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(f.war.active(),false);assert.equal(f.enemies.length,15);assert.ok(max<=5);assert.equal(f.read(f.town).goods,65);assert.equal(f.read(f.town).warLast.faction,'pandemic');assert.equal(f.read(f.town).warLast.outcome,'victory');assert.ok(f.enemies.every(e=>e.effects.some(x=>x.n==='health_boost'&&x.options.amplifier>=30)&&e.effects.some(x=>x.n==='resistance')));assert.ok(warPlan('pandemic',1).forces.flat().every(x=>['minecraft:zombie','minecraft:husk'].includes(x)));
});
test('only tracked direct pandemic hits poison players and villagers; cooldown and stronger effect are respected',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();f.system.currentTick+=600;f.war.tick(f.system.currentTick);const e=f.enemies[0],effects=[];f.p.addEffect=(n,d,o)=>effects.push({n,d,o});f.p.getEffect=()=>undefined;
 const hit={hurtEntity:f.p,damageSource:{cause:EntityDamageCause.entityAttack,damagingEntity:e}};f.war.onHurt(hit);f.war.onHurt(hit);assert.equal(effects.length,1);assert.equal(effects[0].n,'poison');assert.equal(effects[0].d,100);f.system.currentTick+=201;f.p.getEffect=()=>({amplifier:1,duration:200});f.war.onHurt(hit);assert.equal(effects.length,1);f.p.getEffect=()=>undefined;f.war.onHurt({...hit,damageSource:{...hit.damageSource,cause:'projectile'}});assert.equal(effects.length,1);f.war.onHurt({...hit,damageSource:{...hit.damageSource,damagingEntity:{id:'wild'}}});assert.equal(effects.length,1);
});
test('disabling a real outbreak during battle interrupts, cleans tracked mobs and gives no victory',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();f.system.currentTick+=600;f.war.tick(f.system.currentTick);assert.equal(f.enemies.length,1);assert.equal(f.pandemic.configure(f.p,f.town,false),true);f.war.tick(f.system.currentTick+10);assert.equal(f.war.active(),false);assert.equal(f.enemies[0].isValid,false);assert.equal(f.read(f.town).warLast.outcome,'interrupted');assert.equal(f.read(f.town).goods,50);
});
test('real runtime wires the national menu, loaded-home scheduler, and attack hook',()=>{
 const s=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');for(const x of ['setupVillagePandemic','villagePandemic.open(p,t)','villagePandemic.globalTick()','villageWar.onHurt?.'])assert.ok(s.includes(x),x);
});

test('an ambiguous disable is honored on the next loaded-home tick and interrupts the real outbreak',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();f.system.currentTick+=600;f.war.tick(f.system.currentTick);f.failSave();assert.equal(f.pandemic.configure(f.p,f.town,false),false);assert.equal(f.read(f.town).pandemic.enabled,false);f.step(f.system.currentTick+80);f.war.tick(f.system.currentTick+10);assert.equal(f.war.active(),false);assert.equal(f.read(f.town).warLast.outcome,'interrupted');
});
test('an outbreak with no player present at the last death is interrupted, not rewarded',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();for(let t=f.system.currentTick+10;t<10000&&f.war.active();t+=10){f.system.currentTick=t;f.war.tick(t);const live=f.enemies.filter(e=>e.isValid);for(const e of live){f.war.onDeath({deadEntity:e});e.isValid=false;}if(f.enemies.length===15)f.p.isValid=false;}
 assert.equal(f.read(f.town).warLast.outcome,'interrupted');assert.equal(f.read(f.town).goods,50);
});
test('guide clearly describes opt-in, limited infection and permanent danger',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='疫禍の亡者');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/人から人へは広がりません/);assert.match(page[1],/未検証/);
});

test('direct infected hits affect a villager but never unrelated mobs or creative players',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);f.setAbs(24000);f.arm();f.system.currentTick+=600;f.war.tick(f.system.currentTick);const e=f.enemies[0],effects=[];f.villagers[0].getEffect=()=>undefined;f.villagers[0].addEffect=(...a)=>effects.push(a);const source={cause:EntityDamageCause.entityAttack,damagingEntity:e};f.war.onHurt({hurtEntity:f.villagers[0],damageSource:source});assert.equal(effects.length,1);f.p.getGameMode=()=>GameMode.Creative;f.p.getEffect=()=>undefined;f.p.addEffect=(...a)=>effects.push(a);f.war.onHurt({hurtEntity:f.p,damageSource:source});f.war.onHurt({hurtEntity:{typeId:'minecraft:wolf',isValid:true,getEffect:()=>undefined,addEffect:(...a)=>effects.push(a)},damageSource:source});assert.equal(effects.length,1);
});
test('stopping a pandemic never interrupts a different active village war',()=>{
 const f=fixture({real:true});f.pandemic.configure(f.p,f.town,true);assert.equal(f.war.start(f.town,f.p,{faction:'undead',tier:1}),true);assert.equal(f.pandemic.configure(f.p,f.town,false),true);f.war.tick(10);assert.equal(f.war.active(),true);assert.equal(f.read(f.town).warBattle.faction,'undead');
});
