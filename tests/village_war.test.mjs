import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {setupVillageWar,WAR_TAG,WAR_BREAKABLE,warPlan,WAR_REALMS,WAR_FACTIONS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_war.js';
import {Difficulty,GameMode} from '@minecraft/server';

function fixture(id='minecraft:overworld'){
 const properties=new Map(),system={currentTick:0},messages=[],reports=[],blocks=new Map(),enemies=[],villagers=[],players=[];let counter=0,difficulty=Difficulty.Normal,failSave=false,throwAfterSave=false;
 const key=p=>`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`,block=(pos,type)=>{const b={typeId:type,location:pos,get isAir(){return this.typeId==='minecraft:air'},setType(x){this.typeId=x;}};blocks.set(key(pos),b);return b;};
 const bell={x:0,y:80,z:0};block(bell,'minecraft:bell');
 const dim={id,isChunkLoaded:()=>true,getBlock:p=>blocks.get(key(p))??{typeId:'minecraft:air',isAir:true},spawnParticle(){},playSound(){},
  getPlayers:(q={})=>players.filter(p=>p.isValid&&p.dimension===dim&&(!q.location||Math.hypot(p.location.x-q.location.x,p.location.y-q.location.y,p.location.z-q.location.z)<=q.maxDistance)),getEntities(q={}){
   let entities=q.families?.includes('villager')?villagers:enemies;
   return entities.filter(e=>e.isValid&&(!q.tags||q.tags.every(t=>e.tags.has(t)))&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance));
  },spawnEntity(type,at){const e={id:'war-'+(++counter),isValid:true,typeId:type,dimension:dim,location:{...at},tags:new Set(),addTag(t){this.tags.add(t);},hasTag(t){return this.tags.has(t)},remove(){this.isValid=false},triggerEvent(event){(this.events??=[]).push(event)},playAnimation(){}};enemies.push(e);return e;}};
 const p={id:'player',isValid:true,dimension:dim,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,sendMessage:s=>messages.push(s)};players.push(p);
 const v={id:'villager',isValid:true,typeId:'minecraft:villager_v2',dimension:dim,location:{x:2,y:80,z:0}};villagers.push(v);
 const town={key:`town:${id}:0:80:0`,d:dim,l:bell,data:{goods:50,warFort:0}};
 const world={gameRules:{doMobSpawning:true,mobGriefing:true},getDifficulty:()=>difficulty,getDynamicProperty:k=>properties.get(k),setDynamicProperty:(k,v)=>properties.set(k,v)};
 const args={world,system,townRecord:t=>({...t.data}),townSave:(t,data)=>{if(failSave)throw Error('failure');properties.set('hakkai:'+t.key,JSON.stringify(data));if(throwAfterSave){throwAfterSave=false;throw Error('after save');}t.data=data;},safeNear:(_d,pos)=>({...pos}),notice:(_p,s)=>messages.push(s),report:(_s,e)=>reports.push(e)};
 const war=setupVillageWar(args),tick=t=>{system.currentTick=t;war.tick(t)},read=()=>JSON.parse(properties.get('hakkai:'+town.key));
 return {world,system,town,dim,p,v,villagers,players,enemies,messages,reports,properties,war,tick,read,block,args,setDifficulty:x=>difficulty=x,fail:x=>failSave=x,throwAfter:()=>throwAfterSave=true};
}

test('starts in both overworld and each realm, requires a village, safe mode and one war at a time',()=>{
 for(const id of ['minecraft:overworld',...Array.from({length:8},(_,i)=>`hakkai:realm_${i}`)]){const f=fixture(id);assert.equal(f.war.start(f.town,f.p),true,id);assert.equal(f.war.start(f.town,f.p),false);assert.equal(f.enemies.length,0);f.tick(599);assert.equal(f.enemies.length,0);f.tick(600);assert.equal(f.enemies.length,1);assert.ok(f.enemies[0].hasTag(WAR_TAG));}
 const f=fixture('minecraft:the_end');assert.equal(f.war.start(f.town,f.p),false);
 const g=fixture();g.v.isValid=false;assert.equal(g.war.start(g.town,g.p),false);g.v.isValid=true;g.setDifficulty(Difficulty.Peaceful);assert.equal(g.war.start(g.town,g.p),false);g.setDifficulty(Difficulty.Normal);g.world.gameRules.doMobSpawning=false;assert.equal(g.war.start(g.town,g.p),false);
});
test('three bounded waves finish only after actual deaths and save the shared rewards',()=>{
 const f=fixture();f.war.start(f.town,f.p);let maximum=0;
 for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);const active=f.enemies.filter(e=>e.isValid);maximum=Math.max(maximum,active.length);for(const e of active){f.war.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(f.war.active(),false);assert.equal(f.enemies.length,15);assert.ok(maximum<=5);assert.equal(f.read().warLast.outcome,'victory');assert.equal(f.read().warWins,1);assert.equal(f.read().goods,65);assert.equal(f.read().warBattle,undefined);
});
test('vanished enemies interrupt rather than granting victory',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].isValid=false;f.tick(610);f.tick(620);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
});
test('a direct enemy strike actually breaks a whitelisted adjacent block after warning',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');
 f.tick(610);assert.equal(b.typeId,'minecraft:oak_planks');assert.ok(f.messages.some(x=>x.includes('2秒後')));f.tick(640);assert.equal(b.typeId,'minecraft:oak_planks');f.tick(650);assert.equal(b.typeId,'minecraft:air');
});
test('changed blocks, chests, distant attacks and disabled mob griefing are never overwritten',()=>{
 for(const mode of ['changed','chest','griefing','moved']){const f=fixture();f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},mode==='chest'?'minecraft:chest':'minecraft:oak_planks');if(mode==='griefing')f.world.gameRules.mobGriefing=false;
  f.tick(610);if(mode==='changed')b.typeId='minecraft:diamond_block';if(mode==='moved')e.location={x:20,y:80,z:1};f.tick(650);assert.notEqual(b.typeId,'minecraft:air',mode);
 }
 assert.equal(WAR_BREAKABLE.has('minecraft:chest'),false);assert.equal(WAR_BREAKABLE.has('minecraft:barrel'),false);assert.equal(WAR_BREAKABLE.has('minecraft:bell'),false);
});
test('actual resident death is recognized and defeat consumes stock only once even after ambiguous save',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:f.enemies[0]}});f.v.isValid=false;f.tick(610);f.throwAfter();f.tick(620);assert.equal(f.war.active(),true);f.tick(630);
 assert.equal(f.war.active(),false);assert.equal(f.read().warLast.outcome,'defeat');assert.equal(f.read().warLast.losses,1);assert.equal(f.read().goods,30);assert.equal(f.town.data.goods,30,'cache is synced after ambiguous write');assert.equal(f.enemies[0].isValid,false);
});
test('empty village ends in defeat after the grace period; disconnect does not grant victory',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.p.isValid=false;f.tick(610);f.tick(1210);f.tick(1220);assert.equal(f.read().warLast.outcome,'defeat');assert.equal(f.read().goods,30);
});
test('restart recovery records interruption and cleans loaded tagged attackers, including late loads',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0],fresh=setupVillageWar(f.args);
 assert.equal(fresh.recover(f.town),true);assert.equal(e.isValid,false);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
 const late={isValid:true,hasTag:x=>x===WAR_TAG,remove(){this.isValid=false;}};fresh.onLoad(late);assert.equal(late.isValid,false);
});
test('real entry points include both types of bell and hook spawn, death, and periodic updates',()=>{
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/minecraft:bell/);assert.match(main,/town_bell/);assert.match(main,/村の戦争と復興/);assert.match(main,/villageWar\.start\(t,p,options\)/);assert.match(main,/villageWar\.onDeath\(e\)/);assert.match(main,/villageWar\.tick\(t\)/);assert.match(main,/villageWar\.isSpawning\(\)/);assert.match(main,/villageWar\.onLoad\(entity\)/);
});

test('defense preparation limits actual breach damage and reduces defeat loss',()=>{
 const f=fixture();f.town.data.warFort=3;f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};let t=610;
 for(let i=0;i<7;i++){const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(t);f.tick(t+40);assert.equal(b.typeId,i<6?'minecraft:air':'minecraft:oak_planks',`breach ${i}`);t+=160;}
 f.v.isValid=false;f.tick(t);f.tick(t+10);assert.equal(f.read().warLast.broken,6);assert.equal(f.read().warFort,2);assert.equal(f.read().goods,39);
});
test('unavailable spawn sites abort and retain no invented kills or victory',()=>{
 const f=fixture();f.args.safeNear=()=>undefined;const war=setupVillageWar(f.args);war.start(f.town,f.p);for(let t=10;t<=1250;t+=10){f.system.currentTick=t;war.tick(t);}
 assert.equal(war.active(),false);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.enemies.length,0);assert.equal(f.read().goods,50);
});
test('battle menu requires explicit confirmation and rechecks proximity after form returns',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');
 const code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));assert.ok(code.includes('了承して開始'));
 for(const mode of ['confirm','reject','left','stale']){
  const calls=[],town={d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:0,z:0}},p={isValid:true,dimension:town.d,location:{x:0,y:0,z:0}};
  let forms=0,record='old';const ctx={WAR_FACTIONS,WAR_REALMS,world:{getDynamicProperty:()=>record},villageWar:{recover:()=>true,status:()=>undefined,active:()=>false,damageCount:()=>0,start:()=>calls.push('start')},townRecord:()=>({goods:10}),notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:()=>true,
   form:async(_p,_title,body)=>{forms++;if(forms===1){assert.match(body,/プレイヤーの建築/);return 0;}if(forms<4)return 0;if(mode==='left')p.location.x=50;if(mode==='stale')record='updated';return mode==='reject'?1:0;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.townWarMenu(p,town);assert.deepEqual(calls,mode==='confirm'?['start']:[],mode);
 }
});

test('a block write that mutates then throws interrupts without further destruction',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');b.setType=x=>{b.typeId=x;throw Error('write after mutation');};
 f.tick(610);f.tick(650);assert.equal(b.typeId,'minecraft:air');f.tick(660);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().warLast.broken,1);
});
test('time limit resolves a battle with stuck enemies as defeat',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.tick(12600);f.tick(12610);assert.equal(f.read().warLast.outcome,'defeat');assert.equal(f.enemies[0].isValid,false);
});

function container(type,count){
 let item=count?{typeId:type,amount:count,clone(){return {typeId:this.typeId,amount:this.amount,clone:this.clone}}}:undefined;
 return {size:1,getItem:()=>item,setItem:(_i,x)=>{item=x},amount:()=>item?.amount??0};
}
function battleToEnd(f){for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.war.onDeath({deadEntity:e});e.isValid=false;}}}
test('enemy factions and tiers have bounded, differentiated forces and locked progression',()=>{
 assert.deepEqual(warPlan('raiders',3).forces.map(x=>x.length),[6,7,8]);assert.ok(warPlan('undead',2).forces.flat().every(x=>['minecraft:zombie','minecraft:husk'].includes(x)));
 assert.throws(()=>warPlan('invalid',1));assert.throws(()=>warPlan('mixed',4));
 const f=fixture();assert.equal(f.war.start(f.town,f.p,{faction:'raiders',tier:2}),false);f.town.data.warWins=1;
 assert.equal(f.war.start(f.town,f.p,{faction:'raiders',tier:2}),true);battleToEnd(f);
 assert.equal(f.enemies.length,18);assert.ok(f.enemies.every(e=>['minecraft:pillager','minecraft:vindicator'].includes(e.typeId)));assert.equal(f.read().goods,75);assert.equal(f.read().warHistory[0].tier,2);
 assert.ok(f.messages.some(m=>m.includes('隊長')));
});
test('supplies are consumed once per wave and attempt villager regeneration',()=>{
 const f=fixture();f.town.data.warFood=3;let applied=0;f.v.addEffect=(name)=>{assert.equal(name,'regeneration');applied++};
 f.war.start(f.town,f.p,{faction:'undead',tier:1});battleToEnd(f);
 assert.equal(applied,3);assert.equal(f.read().warFood,0);assert.equal(f.read().warHistory[0].faction,'undead');
});
test('repair candidates survive restart and repair requires actual matching item and empty safe location',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(610);f.tick(650);
 assert.equal(f.read().warDamage.length,1);const fresh=setupVillageWar(f.args);fresh.recover(f.town);
 const entry=fresh.damageList(f.town)[0],inv=container('minecraft:oak_planks',2);f.p.location={x:1,y:80,z:1};
 assert.equal(fresh.repair(f.p,f.town,inv,entry),'blocked','player too near');f.p.location={x:0,y:80,z:10};
 assert.equal(fresh.repair(f.p,f.town,container('minecraft:stone',1),entry),'failed');assert.equal(b.typeId,'minecraft:air');
 assert.equal(fresh.repair(f.p,f.town,inv,entry),'repaired');assert.equal(b.typeId,'minecraft:oak_planks');assert.equal(inv.amount(),1);assert.equal(fresh.damageCount(f.town),0);
 assert.equal(fresh.repair(f.p,f.town,inv,entry),'empty');
});
test('repair cannot overwrite an occupied block; pruning is explicit and preserves unloaded candidates',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];const b=f.block(entry,'minecraft:diamond_block');f.p.location={x:0,y:80,z:10};
 const inv=container('minecraft:oak_planks',1);assert.equal(f.war.repair(f.p,f.town,inv,entry),'blocked');assert.equal(b.typeId,'minecraft:diamond_block');assert.equal(inv.amount(),1);
 f.dim.isChunkLoaded=()=>false;assert.equal(f.war.pruneDamage(f.town),0);f.dim.isChunkLoaded=()=>true;assert.equal(f.war.pruneDamage(f.town),1);assert.equal(f.war.damageCount(f.town),0);
});
test('repair rejects corrupt entries and rollback restores material and block after a failed save',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[{...entry,type:'minecraft:diamond_block'}];assert.throws(()=>f.war.damageList(f.town));
 f.town.data.warDamage=[entry];const b=f.block(entry,'minecraft:air');f.p.location={x:0,y:80,z:10};const inv=container('minecraft:oak_planks',1);f.fail(true);
 assert.equal(f.war.repair(f.p,f.town,inv,entry),'failed');assert.equal(inv.amount(),1);assert.equal(b.typeId,'minecraft:air');
});
test('a failed pre-break ledger write interrupts without touching a block',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');
 f.tick(610);f.fail(true);f.tick(650);assert.equal(b.typeId,'minecraft:oak_planks');f.fail(false);f.tick(660);assert.equal(f.read().warLast.outcome,'interrupted');
});
test('full repair log prevents new structure damage until explicitly repaired or pruned',()=>{
 const f=fixture();f.town.data.warDamage=Array.from({length:48},(_,i)=>({x:(i%8)-4,y:80,z:Math.floor(i/8)+3,type:'minecraft:oak_planks'}));
 f.war.start(f.town,f.p);f.tick(600);f.enemies[0].location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(610);f.tick(650);assert.equal(b.typeId,'minecraft:oak_planks');
});
test('repair selection cannot apply to an altered record',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[{...entry,type:'minecraft:cobblestone'}];const b=f.block(entry,'minecraft:air');f.p.location={x:0,y:80,z:10};const inv=container('minecraft:oak_planks',1);
 assert.equal(f.war.repair(f.p,f.town,inv,entry),'blocked');assert.equal(inv.amount(),1);assert.equal(b.typeId,'minecraft:air');
});

test('all eight realm armies use distinct native creatures in both overworld and addon villages',()=>{
 for(let r=0;r<8;r++)for(const dimension of ['minecraft:overworld',`hakkai:realm_${(r+3)%8}`]){
  const plan=warPlan(`realm_${r}`,3);assert.deepEqual(plan.forces.map(x=>x.length),[6,7,8]);
  assert.ok(plan.forces.flat().every(id=>new RegExp(`^hakkai:foe_${r}_[0-2]$`).test(id)));assert.equal(plan.forces[2].at(-1),`hakkai:foe_${r}_2`);
  const f=fixture(dimension);f.town.data.warWins=3;assert.equal(f.war.start(f.town,f.p,{faction:`realm_${r}`,tier:3}),true);
  let max=0;for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);const alive=f.enemies.filter(e=>e.isValid);max=Math.max(max,alive.length);for(const e of alive){f.war.onDeath({deadEntity:e});e.isValid=false;}}
  assert.equal(f.enemies.length,21);assert.ok(max<=5);assert.ok(f.enemies.every(e=>e.events?.includes('hakkai:village_war')));assert.equal(f.read().warLast.faction,`realm_${r}`);assert.equal(f.read().warHistory[0].outcome,'victory');assert.ok(f.messages.some(x=>x.includes(WAR_REALMS[r].name)));
 }
});
test('only war-mode realm mobs receive the villager target event; wild AI stays player-only',()=>{
 for(let r=0;r<8;r++)for(let i=0;i<3;i++){
  const ent=JSON.parse(fs.readFileSync(`Hakkai_v7.1.0/BehaviorPack/entities/foe_${r}_${i}.json`))['minecraft:entity'],base=ent.components['minecraft:behavior.nearest_attackable_target'];
  assert.deepEqual(base.entity_types.map(x=>x.filters.value),['player']);assert.ok(ent.components['minecraft:behavior.melee_attack']);assert.ok(ent.components['minecraft:attack']);
  const war=ent.component_groups['hakkai:village_war']['minecraft:behavior.nearest_attackable_target'];assert.deepEqual(war.entity_types.map(x=>x.filters.value),['player','villager']);assert.equal(war.must_see,true);
  assert.deepEqual(ent.events['hakkai:village_war'].add.component_groups,['hakkai:village_war']);
 }
 const f=fixture();f.war.start(f.town,f.p,{faction:'mixed'});f.tick(600);assert.equal(f.enemies[0].events,undefined);
});
test('failed war target activation removes the failed spawn and interrupts rather than silently granting victory',()=>{
 const f=fixture();const spawn=f.dim.spawnEntity;f.dim.spawnEntity=(...args)=>{const e=spawn(...args);e.triggerEvent=()=>{throw Error('failed')};return e};
 assert.equal(f.war.start(f.town,f.p,{faction:'realm_4'}),true);for(let t=10;t<=1250;t+=10)f.tick(t);
 assert.equal(f.war.active(),false);assert.equal(f.read().warLast.outcome,'interrupted');assert.ok(f.enemies.length>=15);assert.ok(f.enemies.every(e=>!e.isValid));assert.equal(f.read().goods,50);
});
test('realm war enemies can cause recorded villager deaths and the same bounded structure damage',()=>{
 const f=fixture();f.war.start(f.town,f.p,{faction:'realm_6'});f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:cobblestone');f.tick(610);f.tick(650);assert.equal(b.typeId,'minecraft:air');
 f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:e}});f.v.isValid=false;f.tick(660);f.tick(670);assert.equal(f.read().warLast.losses,1);assert.equal(f.read().warLast.broken,1);assert.equal(f.read().warLast.outcome,'defeat');
});
test('realm selection confirms selected faction and prevents start on stale or canceled forms',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));
 for(let r=0;r<8;r++)for(const mode of ['confirm','stale','cancel','leave']){
  const calls=[],town={key:'one',d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:0,z:0}},p={isValid:true,dimension:town.d,location:{x:0,y:0,z:0}};let forms=0,record='old';
  const ctx={WAR_FACTIONS,WAR_REALMS,world:{getDynamicProperty:()=>record},villageWar:{recover:()=>true,status:()=>undefined,active:()=>false,damageCount:()=>0,start:(_t,_p,o)=>calls.push(o)},townRecord:()=>({goods:10}),notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:()=>true,
   form:async(_p,_title,body)=>{forms++;if(forms===1)return 0;if(forms===2)return 3;if(forms===3)return r;if(forms===4)return 0;assert.match(body,new RegExp(WAR_REALMS[r].name));if(mode==='stale')record='new';if(mode==='leave')p.location.x=50;return mode==='cancel'?1:0;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.townWarMenu(p,town);
  assert.equal(calls.length,mode==='confirm'?1:0);if(calls.length){assert.equal(calls[0].faction,`realm_${r}`);assert.equal(calls[0].tier,1);}
 }
});
