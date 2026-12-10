import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode,Difficulty} from '@minecraft/server';
import {setupFrontline} from '../addons/hakkai/BehaviorPack/scripts/village_frontline.js';
import {setupVillageCampaign} from '../addons/hakkai/BehaviorPack/scripts/village_campaign.js';

function fixture(){
 const props=new Map(),entities=[],players=[],messages=[],errors=[],system={currentTick:0};let abs=0,seq=0,loaded=true,other=false,spawnFails=false;
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:stone'}),getPlayers:q=>players.filter(e=>e.isValid&&Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance),getEntities:(q={})=>entities.filter(e=>e.isValid&&(!q.families||q.families.every(f=>e.families?.includes(f)))&&(!q.tags||q.tags.every(x=>e.tags?.has(x)))&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance)),spawnEntity(type,at){const e={id:'e'+(++seq),isValid:true,typeId:type,location:at,dimension:d,tags:new Set(),families:['monster'],addTag(x){this.tags.add(x)},hasTag(x){return this.tags.has(x)},remove(){this.isValid=false},triggerEvent(x){if(spawnFails)throw Error('failure');this.event=x}};entities.push(e);return e;}};
 const p={id:'p',isValid:true,dimension:d,location:{x:76,y:80,z:0},getGameMode:()=>GameMode.Survival,sendMessage:m=>messages.push(m)};players.push(p);
 const town={key:'town:minecraft:overworld:0:80:0',l:{x:0,y:80,z:0},d};
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),getDimension:()=>d,getAbsoluteTime:()=>abs,getDifficulty:()=>Difficulty.Normal,gameRules:{doMobSpawning:true}};
 const args={world,system,safeNear:(_d,p)=>p,otherActive:()=>other,notice:()=>{},report:(...e)=>errors.push(e)},front=setupFrontline(args);
 const tick=t=>{system.currentTick=t;front.tick(t)};
 return {props,entities,players,messages,errors,p,d,town,world,system,args,front,tick,setAbs:x=>abs=x,setLoaded:x=>loaded=x,setOther:x=>other=x,setFail:x=>spawnFails=x};
}
function startFight(f){assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',{x:70,y:80,z:0}),true);f.setAbs(6000);for(let t=0;t<=1200;t+=10)f.tick(t);}
test('eight realm squads have opt-in rival targeting without changing their normal or siege AI',()=>{
 for(let r=0;r<8;r++)for(let i=0;i<3;i++){
  const e=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/entities/foe_${r}_${i}.json`))['minecraft:entity'];
  assert.ok(!e.components['minecraft:type_family'].family.includes(`hakkai_front_${r}`));assert.deepEqual(e.components['minecraft:behavior.nearest_attackable_target'].entity_types.map(x=>x.filters.value),['player']);
  const g=e.component_groups['hakkai:frontline'];assert.ok(g['minecraft:type_family'].family.includes(`hakkai_front_${r}`));const target=g['minecraft:behavior.nearest_attackable_target'].entity_types.map(x=>x.filters.value);assert.equal(target.length,8);assert.ok(target.includes('player'));assert.ok(!target.includes(`hakkai_front_${r}`));for(let j=0;j<8;j++)if(j!==r)assert.ok(target.includes(`hakkai_front_${j}`));
  assert.deepEqual(e.events['hakkai:frontline'].add.component_groups,['hakkai:frontline']);assert.ok(e.events['hakkai:village_war']);
 }
});
test('frontline requires distinct realm armies, explicit valid location, no villagers and no existing front',()=>{
 const f=fixture();assert.equal(f.front.register(f.p,f.town,'mixed','realm_1',{x:70,y:80,z:0}),false);assert.equal(f.front.register(f.p,f.town,'realm_0','realm_0',{x:70,y:80,z:0}),false);assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',{x:20,y:80,z:0}),false);
 const v={id:'v',isValid:true,location:{x:70,y:80,z:0},families:['villager']};f.entities.push(v);assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',{x:70,y:80,z:0}),false);v.isValid=false;
 assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',{x:70,y:80,z:0}),true);assert.equal(f.front.register(f.p,f.town,'realm_2','realm_3',{x:70,y:80,z:0}),false);
});
test('two opposing armies spawn gradually and actual deaths determine territory and shared score',()=>{
 const f=fixture();startFight(f);for(let t=1210;t<=1400;t+=10)f.tick(t);assert.equal(f.entities.length,6);assert.ok(f.entities.every(e=>e.event==='hakkai:frontline'));assert.equal(f.front.load().phase,'battle');
 for(const e of f.entities.filter(e=>e.typeId.startsWith('hakkai:foe_1_'))){f.front.onDeath({deadEntity:e});e.isValid=false;}
 f.tick(1410);f.tick(1420);const x=f.front.load();assert.equal(x.phase,'ready');assert.equal(x.owner,'realm_0');assert.equal(x.winsA,1);assert.equal(x.winsB,0);assert.equal(f.entities.every(e=>!e.isValid),true);assert.equal(x.due,30000);
 f.tick(1430);assert.equal(f.front.load().winsA,1);
});
test('unloaded areas, long absence, restart, disabled front and spawn failures do not fabricate victories',()=>{
 for(const mode of ['unloaded','absent','restart','disabled','failed']){
  const f=fixture();if(mode==='failed')f.setFail(true);startFight(f);if(mode==='unloaded')f.setLoaded(false);if(mode==='absent')f.p.isValid=false;
  if(mode==='restart'){f.front.tick(1210);const fresh=setupFrontline(f.args);fresh.tick(1220);assert.equal(fresh.load().phase,'ready');assert.equal(fresh.load().owner,null);continue;}
  if(mode==='disabled'){f.front.enable(false);assert.equal(f.front.enable(true),false);}
  for(let t=1210;t<=2200;t+=10)f.tick(t);
  assert.equal(f.front.active(),false,mode);assert.equal(f.front.load().owner,null,mode);assert.equal(f.front.load().winsA+f.front.load().winsB,0,mode);
 }
});
test('warning resets after lost player presence; other battles never overlap',()=>{
 const f=fixture();f.front.register(f.p,f.town,'realm_0','realm_1',{x:70,y:80,z:0});f.setAbs(6000);f.tick(0);f.setOther(true);f.tick(600);f.setOther(false);f.tick(1210);assert.equal(f.front.active(),false);f.tick(2420);assert.equal(f.front.active(),false,'gap resets warning');for(let t=2430;t<=3620;t+=10)f.tick(t);assert.equal(f.front.active(),true);
});
test('village campaign can follow the current front controller and stops if the front is removed',()=>{
 const f=fixture(),data={goods:10,warWins:3};let ledger=data,starts=[];const war={active:()=>false,start:(_t,_p,opt)=>starts.push(opt)},frontState={townKey:f.town.key,a:'realm_0',b:'realm_1',owner:'realm_1'};
 f.p.location={...f.town.l};let selected=frontState;const c=setupVillageCampaign({world:f.world,system:f.system,read:()=>ledger,save:(_t,x)=>ledger=x,war,getFront:()=>selected});
 c.configure(f.town,true,{faction:'frontline',tier:1});assert.equal(ledger.warCampaign.faction,'frontline');f.setAbs(6000);
 for(let t=0;t<=1200;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts.length,1);assert.equal(starts[0].faction,'realm_1');
 ledger.warCampaign.due=0;selected=undefined;for(let t=1300;t<3000;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts.length,1);
});
test('changing the controller during a village warning restarts the warning for the new army',()=>{
 const f=fixture();f.p.location={...f.town.l};let ledger={goods:10,warWins:0},starts=[],owner='realm_0';const war={active:()=>false,start:(_t,_p,opt)=>starts.push(opt)};
 const c=setupVillageCampaign({world:f.world,system:f.system,read:()=>ledger,save:(_t,x)=>ledger=x,war,getFront:()=>({townKey:f.town.key,a:'realm_0',b:'realm_1',owner})});
 c.configure(f.town,true,{faction:'frontline',tier:1});f.setAbs(6000);for(let t=0;t<=600;t+=75){f.system.currentTick=t;c.tick(f.town);}owner='realm_1';
 for(let t=675;t<=1275;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts.length,0);for(let t=1350;t<=1875;t+=75){f.system.currentTick=t;c.tick(f.town);}assert.equal(starts.length,1);assert.equal(starts[0].faction,'realm_1');
});
test('frontline menu records explicit user approval and selected distinct armies',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function chooseCampaignFaction('),src.indexOf('async function townWarMenu('));
 for(const accepted of [true,false]){
  const t={key:'town',d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:80,z:0}},p={isValid:true,dimension:t.d,location:{...t.l}},session={};let forms=0;
  const ctx={WAR_REALMS:[{id:'realm_0',name:'草原'},{id:'realm_1',name:'霧'}],WAR_FACTIONS:{},villageFront:{load:()=>undefined},state:()=>session,system:{currentTick:20},refreshTown:()=>true,ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),notice:()=>{},report:()=>{},form:async(_p,_title,body)=>{forms++;if(forms===1)return 0;if(forms===2)return 0;if(forms===3)return 1;assert.match(body,/最大6体/);return accepted?0:1;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.frontlineMenu(p,t);assert.equal(session.warSelection?.kind,accepted?'frontline':undefined);if(accepted){assert.equal(session.warSelection.a,'realm_0');assert.equal(session.warSelection.b,'realm_1');}
 }
});
test('direct frontline stop terminates a running fight and refuses premature re-enable',()=>{
 const f=fixture();startFight(f);f.front.enable(false);assert.equal(f.front.enable(true),false);f.tick(1210);assert.equal(f.front.active(),false);assert.equal(f.front.load().enabled,false);assert.equal(f.front.load().owner,null);
});
test('ambiguous victory save is recognized once without repeating a score or keeping the lock',()=>{
 const f=fixture();startFight(f);for(let t=1210;t<=1400;t+=10)f.tick(t);for(const e of f.entities.filter(e=>e.typeId.startsWith('hakkai:foe_1_'))){f.front.onDeath({deadEntity:e});e.isValid=false;}f.tick(1410);
 const write=f.world.setDynamicProperty;let failed=false;f.world.setDynamicProperty=(key,value)=>{write(key,value);if(!failed&&key==='hakkai:frontline_v1'&&JSON.parse(value).phase==='ready'){failed=true;throw Error('saved then failed')}};
 f.tick(1420);assert.equal(f.front.active(),true);assert.equal(f.front.load().winsA,1);f.tick(1430);assert.equal(f.front.active(),false);assert.equal(f.front.load().winsA,1);
});
test('old UI decisions cannot modify a newly registered frontline at the same location',()=>{
 const f=fixture(),at={x:70,y:80,z:0};assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',at),true);const old=f.front.load().siteId;assert.equal(f.front.clear(old),true);
 assert.equal(f.front.register(f.p,f.town,'realm_0','realm_1',at),true);const fresh=f.front.load().siteId;assert.notEqual(fresh,old);assert.equal(f.front.enable(false,old),false);assert.equal(f.front.clear(old),false);assert.equal(f.front.load().enabled,true);
});
