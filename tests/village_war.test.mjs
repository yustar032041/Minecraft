import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {setupVillageWar,WAR_TAG,WAR_BREAKABLE,warPlan,WAR_REALMS,WAR_FACTIONS,WAR_TACTICS,PANDEMIC_ENEMY_TYPES,CREW_TAG,CREW_ABOARD,CREW_TOTAL,CREW_INTERVAL} from '../addons/hakkai/BehaviorPack/scripts/village_war.js';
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
 const p={id:'player',typeId:'minecraft:player',isValid:true,dimension:dim,location:{x:0,y:80,z:0},personal:new Map(),getDynamicProperty(k){return this.personal.get(k)},setDynamicProperty(k,v){this.personal.set(k,v)},getGameMode:()=>GameMode.Survival,sendMessage:s=>messages.push(s)};players.push(p);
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
 assert.equal(f.war.active(),false);assert.equal(f.enemies.filter(e=>e.tags.has(WAR_TAG)).length,warPlan('mixed',1).forces.flat().length);assert.ok(maximum<=7);assert.equal(f.read().warLast.outcome,'victory');assert.equal(f.read().warWins,1);assert.equal(f.read().goods,65);assert.equal(f.read().warBattle,undefined);
});
test('vanished enemies interrupt rather than granting victory',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].isValid=false;f.tick(610);f.tick(620);assert.equal(f.read().warLast?.outcome,undefined);f.tick(1220);f.tick(1230);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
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
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:f.enemies[0]}});f.v.isValid=false;f.tick(610);f.tick(700);assert.equal(f.war.active(),true,'村人がいない状態は10秒待つ');f.tick(810);f.throwAfter();f.tick(820);assert.equal(f.war.active(),true);f.tick(830);
 assert.equal(f.war.active(),false);assert.equal(f.read().warLast.outcome,'defeat');assert.equal(f.read().warLast.losses,1);assert.equal(f.read().goods,30);assert.equal(f.town.data.goods,30,'cache is synced after ambiguous write');assert.equal(f.enemies[0].isValid,false);
});
test('all defenders leaving interrupts (villagers remain, so never a defeat); disconnect does not grant victory',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.p.isValid=false;f.tick(610);f.tick(1210);f.tick(1220);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
});
test('restart recovery records interruption and cleans loaded tagged attackers, including late loads',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0],fresh=setupVillageWar(f.args);
 assert.equal(fresh.recover(f.town),true);assert.equal(e.isValid,false);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
 const late={isValid:true,hasTag:x=>x===WAR_TAG,remove(){this.isValid=false;}};fresh.onLoad(late);assert.equal(late.isValid,false);
});
test('the war headquarters grants command points and victory grants war fame',()=>{
 const f=fixture();f.args.commandBonus=t=>t.sites?.hq?.length?2:0;const fameCalls=[];f.args.fame=(p,kind)=>fameCalls.push([p.id,kind]);
 f.town.sites={hq:[{x:0,y:80,z:0}]};const war=setupVillageWar(f.args);assert.equal(war.start(f.town,f.p),true);
 for(let t=10;t<=600;t+=10){f.system.currentTick=t;war.tick(t);}
 assert.match(war.status(f.town),/指揮点4/,'plan.command 2 + 司令部 2');
 assert.equal(war.changeParty(f.town,f.p,true,war.partyView(f.town,f.p)?.id),'joined','防衛参加の表明');
 while(war.active()){f.system.currentTick+=10;war.tick(f.system.currentTick);for(const e of f.enemies.filter(x=>x.isValid)){war.onDeath({deadEntity:e});e.isValid=false;}}
 assert.deepEqual(fameCalls,[['player','war']],'戦勝の名声');
 const plain=fixture();const war2=setupVillageWar(plain.args);assert.equal(war2.start(plain.town,plain.p),true);
 for(let t=10;t<=600;t+=10){plain.system.currentTick=t;war2.tick(t);}
 assert.match(war2.status(plain.town),/指揮点2/,'司令部がなければ基本の指揮点');
});
test('real entry points include both types of bell and hook spawn, death, and periodic updates',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/minecraft:bell/);assert.match(main,/town_bell/);assert.match(main,/村の戦争と復興/);assert.match(main,/villageWar\.start\(t,p,options\)/);assert.match(main,/villageWar\.onDeath\(e\)/);assert.match(main,/villageWar\.tick\(t\)/);assert.match(main,/villageWar\.isSpawning\(\)/);assert.match(main,/villageWar\.onLoad\(entity,villageOutpost\.isSpawning\(\)\|\|villageOutpost\.isEnemy\(entity\)\)/);
});

test('defense preparation limits actual breach damage and reduces defeat loss',()=>{
 const f=fixture();f.town.data.warFort=3;f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};let t=610;
 for(let i=0;i<7;i++){const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(t);f.tick(t+40);assert.equal(b.typeId,i<6?'minecraft:air':'minecraft:oak_planks',`breach ${i}`);t+=160;}
 f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:e}});f.v.isValid=false;f.tick(t);f.tick(t+200);f.tick(t+210);assert.equal(f.read().warLast.broken,6);assert.equal(f.read().warFort,2);assert.equal(f.read().goods,39);
});
test('unavailable spawn sites abort and retain no invented kills or victory',()=>{
 const f=fixture();f.args.safeNear=()=>undefined;const war=setupVillageWar(f.args);war.start(f.town,f.p);for(let t=10;t<=1250;t+=10){f.system.currentTick=t;war.tick(t);}
 assert.equal(war.active(),false);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.enemies.length,0);assert.equal(f.read().goods,50);
});
test('battle menu requires explicit confirmation and rechecks proximity after form returns',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 const code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));assert.ok(code.includes('了承して開始'));
 for(const mode of ['confirm','reject','left','stale']){
  const calls=[],town={d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:0,z:0}},p={isValid:true,dimension:town.d,location:{x:0,y:0,z:0}};
  let forms=0,record='old';const ctx={WAR_FACTIONS,WAR_REALMS,WAR_TACTICS,warPlan,world:{getDynamicProperty:()=>record},villageWar:{recover:()=>true,status:()=>undefined,active:()=>false,damageCount:()=>0,start:()=>calls.push('start')},townRecord:()=>({goods:10}),notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:()=>true,
   form:async(_p,_title,body)=>{forms++;if(forms===1){assert.match(body,/プレイヤーの建築/);return 0;}if(forms<5)return 0;if(mode==='left')p.location.x=50;if(mode==='stale')record='updated';return mode==='reject'?1:0;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.townWarMenu(p,town);assert.deepEqual(calls,mode==='confirm'?['start']:[],mode);
 }
});

test('a block write that mutates then throws interrupts without further destruction',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.enemies[0].location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');b.setType=x=>{b.typeId=x;throw Error('write after mutation');};
 f.tick(610);f.tick(650);assert.equal(b.typeId,'minecraft:air');f.tick(660);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().warLast.broken,1);
});
test('time limit with surviving villagers counts as holding out; stuck enemies are removed',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.tick(13200);f.tick(13210);assert.equal(f.read().warLast.outcome,'victory');assert.equal(f.enemies[0].isValid,false);
});

function container(type,count){
 let item=count?{typeId:type,amount:count,clone(){return {typeId:this.typeId,amount:this.amount,clone:this.clone}}}:undefined;
 return {size:1,getItem:()=>item,setItem:(_i,x)=>{item=x},amount:()=>item?.amount??0};
}
function battleToEnd(f){for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.war.onDeath({deadEntity:e});e.isValid=false;}}}
test('enemy factions and tiers have bounded, differentiated forces and every tier open from the start (v7.2.5)',()=>{
 assert.deepEqual(warPlan('raiders',3).forces.map(x=>x.length),[8,10,12,13,13]);assert.ok(warPlan('undead',2).forces.flat().every(x=>['minecraft:zombie','minecraft:husk',...PANDEMIC_ENEMY_TYPES].includes(x)||/^duelist:[0-4]:[0-2](:siege)?$/.test(x)));
 assert.equal(warPlan('raiders',3,{tactic:'allout'}).forces.length,6);assert.equal(warPlan('raiders',3).forces.at(-1).at(-1),'duelist:1:2','general closes the final wave');assert.throws(()=>warPlan('mixed',1,{tactic:'bad'}));
 assert.throws(()=>warPlan('invalid',1));assert.throws(()=>warPlan('mixed',4));
 const f=fixture();assert.equal(f.town.data.warWins??0,0);
 assert.equal(f.war.start(f.town,f.p,{faction:'raiders',tier:2}),true);battleToEnd(f);
 const tagged=f.enemies.filter(e=>e.tags.has(WAR_TAG));assert.equal(tagged.length,warPlan('raiders',2).forces.flat().length);assert.ok(tagged.every(e=>['minecraft:pillager','minecraft:vindicator','hakkai:war_duelist'].includes(e.typeId)));assert.equal(f.read().goods,50+warPlan('raiders',2).reward);assert.equal(f.read().warHistory[0].tier,2);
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
  const plan=warPlan(`realm_${r}`,3);assert.deepEqual(plan.forces.map(x=>x.length),[8,10,12,13,13]);
  assert.ok(plan.forces.flat().every(id=>new RegExp(`^hakkai:foe_${r}_[0-2]$`).test(id)||/^duelist:/.test(id)));assert.equal(plan.forces.at(-1).at(-2),`hakkai:foe_${r}_2`);assert.match(plan.forces.at(-1).at(-1),/^duelist:[0-4]:2$/);
  const f=fixture(dimension);f.town.data.warWins=3;assert.equal(f.war.start(f.town,f.p,{faction:`realm_${r}`,tier:3}),true);
  let max=0;for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);const alive=f.enemies.filter(e=>e.isValid);max=Math.max(max,alive.length);for(const e of alive){f.war.onDeath({deadEntity:e});e.isValid=false;}}
  const tagged=f.enemies.filter(e=>e.tags.has(WAR_TAG));assert.equal(tagged.length,plan.forces.flat().length);assert.ok(max<=11);assert.ok(tagged.filter(e=>e.typeId!=='hakkai:war_duelist').every(e=>e.events?.includes('hakkai:village_war')));assert.ok(tagged.some(e=>e.events?.includes('hakkai:become_general')));assert.equal(f.read().warLast.faction,`realm_${r}`);assert.equal(f.read().warHistory[0].outcome,'victory');assert.ok(f.messages.some(x=>x.includes(WAR_REALMS[r].name)));
 }
});
test('only war-mode realm mobs receive the villager target event; wild AI stays player-only',()=>{
 for(let r=0;r<8;r++)for(let i=0;i<3;i++){
  const ent=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/entities/foe_${r}_${i}.json`))['minecraft:entity'],base=ent.components['minecraft:behavior.nearest_attackable_target'];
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
 f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:e}});f.v.isValid=false;f.tick(660);f.tick(860);f.tick(870);assert.equal(f.read().warLast.losses,1);assert.equal(f.read().warLast.broken,1);assert.equal(f.read().warLast.outcome,'defeat');
});
test('realm selection confirms selected faction and prevents start on stale or canceled forms',async()=>{
 const vm=(await import('node:vm')).default,src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function townWarMenu('),src.indexOf('async function townMenu('));
 for(let r=0;r<8;r++)for(const mode of ['confirm','stale','cancel','leave']){
  const calls=[],town={key:'one',d:{id:'minecraft:overworld',getBlock:()=>({typeId:'minecraft:bell'})},l:{x:0,y:0,z:0}},p={isValid:true,dimension:town.d,location:{x:0,y:0,z:0}};let forms=0,record='old';
  const ctx={WAR_FACTIONS,WAR_REALMS,WAR_TACTICS,warPlan,world:{getDynamicProperty:()=>record},villageWar:{recover:()=>true,status:()=>undefined,active:()=>false,damageCount:()=>0,start:(_t,_p,o)=>calls.push(o)},townRecord:()=>({goods:10}),notice:()=>{},report:()=>{},ns:'hakkai:',dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),refreshTown:()=>true,townTrade:()=>true,
   form:async(_p,_title,body)=>{forms++;if(forms===1)return 0;if(forms===2)return 3;if(forms===3)return r;if(forms===4||forms===5)return 0;assert.match(body,new RegExp(WAR_REALMS[r].name));if(mode==='stale')record='new';if(mode==='leave')p.location.x=50;return mode==='cancel'?1:0;}};
  vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.townWarMenu(p,town);
  assert.equal(calls.length,mode==='confirm'?1:0);if(calls.length){assert.equal(calls[0].faction,`realm_${r}`);assert.equal(calls[0].tier,1);}
 }
});

function warFriend(f,id){const p={...f.p,id,location:{...f.p.location},personal:new Map()};f.players.push(p);return p;}
function finishWarThroughVictory(f){for(let t=f.system.currentTick+10;t<20000&&f.war.active()&&f.war.status(f.town)!=='結果の保存中';t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.war.onDeath({deadEntity:e});e.isValid=false;}}assert.equal(f.war.status(f.town),'結果の保存中');}
async function defenseKey(){return (await import('../addons/hakkai/BehaviorPack/scripts/village_defense_records.js')).DEFENSE_PERSONAL_KEY;}
test('undead raids mix the new exclusive soldiers with vanilla and never apply pandemic poison or buffs',()=>{
 const f=fixture();f.world.gameRules.mobGriefing=false;assert.equal(f.war.start(f.town,f.p,{faction:'undead',tier:1}),true);let poison=0;f.p.getEffect=()=>undefined;f.p.addEffect=()=>poison++;
 for(let t=10;t<10000&&f.war.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid)){f.war.onHurt({hurtEntity:f.p,damageSource:{cause:'entityAttack',damagingEntity:e}});f.war.onDeath({deadEntity:e});e.isValid=false;}}
 const tagged=f.enemies.filter(e=>e.tags.has(WAR_TAG));assert.equal(f.read().warLast.outcome,'victory');assert.deepEqual(new Set(tagged.map(e=>e.typeId)),new Set(['minecraft:zombie','minecraft:husk',...PANDEMIC_ENEMY_TYPES,'hakkai:war_duelist']));assert.equal(tagged.at(-2).typeId,PANDEMIC_ENEMY_TYPES[2]);assert.equal(tagged.at(-1).typeId,'hakkai:war_duelist');assert.equal(poison,0);
});
test('voluntary defense has eight slots, proximity and identity checks, and clears on death or leave',()=>{
 const f=fixture();assert.equal(f.war.start(f.town,f.p),true);const id=f.war.partyView(f.town,f.p).id;assert.equal(f.war.changeParty(f.town,f.p,true,id),'joined');assert.equal(f.war.changeParty(f.town,f.p,true,id),'already');
 for(let i=0;i<7;i++)assert.equal(f.war.changeParty(f.town,warFriend(f,'friend'+i),true,id),'joined');const extra=warFriend(f,'extra');assert.equal(f.war.changeParty(f.town,extra,true,id),'full');f.war.onDeath({deadEntity:f.players[1]});assert.equal(f.war.changeParty(f.town,extra,true,id),'joined');f.war.leave(extra.id);assert.equal(f.war.changeParty(f.town,extra,false,id),'not_joined');
 extra.location.x=24;assert.equal(f.war.changeParty(f.town,extra,true,id),'invalid');extra.location.x=0;extra.getGameMode=()=>GameMode.Creative;assert.equal(f.war.changeParty(f.town,extra,true,id),'invalid');extra.getGameMode=()=>GameMode.Survival;assert.equal(f.war.changeParty(f.town,extra,true,id+1),'invalid');
});
test('each victory records only nearby voluntary surviving participants, without affecting the shared reward',async()=>{
 const key=await defenseKey();for(const [faction,bit] of [['mixed',1],['undead',2],['pandemic',4]]){
  const f=fixture();if(faction==='pandemic')continue;const friend=warFriend(f,'friend'),bystander=warFriend(f,'bystander'),left=warFriend(f,'left'),far=warFriend(f,'far');assert.equal(f.war.start(f.town,f.p,{faction,tier:1}),true);const id=f.war.partyView(f.town,f.p).id;
  for(const p of [f.p,friend,left,far])assert.equal(f.war.changeParty(f.town,p,true,id),'joined');f.war.changeParty(f.town,left,false,id);far.location.x=100;friend.personal.set(key,4);finishWarThroughVictory(f);assert.equal(f.p.personal.has(key),false);f.tick(f.system.currentTick+10);
  assert.equal(f.p.personal.get(key),bit);assert.equal(friend.personal.get(key),4|bit);for(const p of [bystander,left,far])assert.equal(p.personal.has(key),false,p.id);assert.equal(f.read().goods,65);assert.equal(f.read().warLast.outcome,'victory');
 }
});
test('victory record waits for durable shared victory and tolerates ambiguous save without duplicating reward',async()=>{
 const key=await defenseKey();const f=fixture();f.war.start(f.town,f.p);const id=f.war.partyView(f.town,f.p).id;f.war.changeParty(f.town,f.p,true,id);finishWarThroughVictory(f);f.throwAfter();f.tick(f.system.currentTick+10);assert.equal(f.p.personal.has(key),false);assert.equal(f.read().goods,65);f.tick(f.system.currentTick+10);assert.equal(f.read().goods,65);assert.equal(f.p.personal.get(key),1);assert.equal(f.war.active(),false);
});
test('death or logout after victory prevents later personal write, but shared victory still commits',async()=>{
 const key=await defenseKey();for(const why of ['death','leave']){const f=fixture();f.war.start(f.town,f.p);const id=f.war.partyView(f.town,f.p).id;f.war.changeParty(f.town,f.p,true,id);finishWarThroughVictory(f);if(why==='death')f.war.onDeath({deadEntity:f.p});else f.war.leave(f.p.id);f.tick(f.system.currentTick+10);assert.equal(f.p.personal.has(key),false);assert.equal(f.read().goods,65);}
});
test('corrupt records, ambiguous personal writes and reentrancy cannot duplicate shared victory',async()=>{
 const key=await defenseKey();for(const why of ['bad','before','after','reenter']){const f=fixture();f.war.start(f.town,f.p);const id=f.war.partyView(f.town,f.p).id;f.war.changeParty(f.town,f.p,true,id);if(why==='bad')f.p.personal.set(key,'bad');if(why==='before')f.p.setDynamicProperty=()=>{throw Error('write failed')};if(why==='after')f.p.setDynamicProperty=(k,v)=>{f.p.personal.set(k,v);throw Error('after write')};let writes=0;if(why==='reenter')f.p.setDynamicProperty=(k,v)=>{writes++;f.war.tick(f.system.currentTick);f.p.personal.set(k,v)};finishWarThroughVictory(f);f.tick(f.system.currentTick+10);assert.equal(f.war.active(),false,why);assert.equal(f.read().goods,65,why);assert.equal(f.read().warWins,1,why);assert.equal(f.p.personal.get(key),why==='bad'?'bad':why==='before'?undefined:1,why);if(why==='reenter')assert.equal(writes,1);}
});
test('party controls reject stale records and combat state without rewriting the town',()=>{
 for(const why of ['record','differentTown','unloaded','bell','player']){const f=fixture();f.war.start(f.town,f.p);const id=f.war.partyView(f.town,f.p).id;if(why==='record'){const data=f.read();data.warBattle.id++;f.properties.set('hakkai:'+f.town.key,JSON.stringify(data));}if(why==='differentTown')f.town.key='different';if(why==='unloaded')f.dim.isChunkLoaded=()=>false;if(why==='bell')f.block(f.town.l,'minecraft:air');if(why==='player')f.p.isValid=false;const before=new Map(f.properties);assert.equal(f.war.changeParty(f.town,f.p,true,id),'invalid',why);assert.deepEqual(f.properties,before);}
});

test('live battle briefing reports bounded initial waves, damage and participation without edits',()=>{
 const f=fixture();assert.equal(f.war.start(f.town,f.p,{faction:'undead',tier:1}),true);const view=f.war.partyView(f.town,f.p);f.war.changeParty(f.town,f.p,true,view.id);const props=new Map(f.properties),text=f.war.battleBrief(f.town,f.p,view.id);assert.match(text,/亡者軍｜難度1/);assert.match(text,/襲撃警告中/);assert.match(text,/ゾンビ/);assert.match(text,/ハスク/);assert.match(text,/苔鎧兵/);assert.match(text,/灰歩き/);assert.match(text,/災冠隊長/);assert.match(text,/参加1\/8/);assert.match(text,/生存や全敵の位置・安全を保証しません/);assert.deepEqual(f.properties,props);assert.equal(f.war.battleBrief(f.town,f.p,view.id+1),undefined);f.tick(600);assert.match(f.war.battleBrief(f.town,f.p,view.id),/第1陣｜未出現4・追跡中1/);
});

test('interrupted and recovered wars never issue voluntary personal records',async()=>{
 const key=await defenseKey();for(const why of ['interrupted','restart']){const f=fixture();f.war.start(f.town,f.p);const view=f.war.partyView(f.town,f.p);f.war.changeParty(f.town,f.p,true,view.id);f.tick(600);if(why==='interrupted'){f.enemies[0].isValid=false;f.tick(610);f.tick(620);assert.equal(f.read().warLast?.outcome,undefined);f.tick(1220);f.tick(1230);}else setupVillageWar(f.args).recover(f.town);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.p.personal.has(key),false);assert.equal(f.read().goods,50);}
});
test('a concurrent personal history change is never overwritten by a stale snapshot',async()=>{
 const key=await defenseKey(),f=fixture();f.war.start(f.town,f.p);const view=f.war.partyView(f.town,f.p);f.war.changeParty(f.town,f.p,true,view.id);let reads=0;f.p.getDynamicProperty=function(k){if(k===key&&++reads===2)this.personal.set(k,4);return this.personal.get(k)};finishWarThroughVictory(f);f.tick(f.system.currentTick+10);assert.equal(f.p.personal.get(key),4);assert.equal(f.read().goods,65);
});
test('village result cannot double settle if the victory callback reenters the tick',async()=>{
 const key=await defenseKey(),f=fixture();f.war.start(f.town,f.p);const view=f.war.partyView(f.town,f.p);f.war.changeParty(f.town,f.p,true,view.id);let nested=false;const original=f.dim.getPlayers;f.dim.getPlayers=q=>{if(!nested&&f.war.status(f.town)==='結果の保存中'){nested=true;f.war.tick(f.system.currentTick)}return original(q)};finishWarThroughVictory(f);f.tick(f.system.currentTick+10);assert.equal(f.read().goods,65);assert.equal(f.read().warWins,1);assert.equal(f.p.personal.get(key),1);assert.equal(nested,true);
});

test('party entry rejects identity or ledger changes during the final bell query',()=>{
 for(const why of ['record','identity']){const f=fixture();f.war.start(f.town,f.p);const view=f.war.partyView(f.town,f.p),old=f.dim.getBlock;let count=0;f.dim.getBlock=pos=>{const result=old(pos);if(++count===2){if(why==='identity')f.p.id='other';else f.properties.set('hakkai:'+f.town.key,'changed');}return result};assert.equal(f.war.changeParty(f.town,f.p,true,view.id),'invalid',why);}
});

test('stale confirmation is rejected even when another volunteer joins and leaves before it returns',async()=>{
 const {manageDefenseParty}=await import('../addons/hakkai/BehaviorPack/scripts/village_defense_records.js');const f=fixture();f.war.start(f.town,f.p);const friend=warFriend(f,'friend'),id=f.war.partyView(f.town,f.p).id,notes=[];
 await manageDefenseParty(f.p,f.town,{war:f.war,form:async()=>{assert.equal(f.war.changeParty(f.town,friend,true,id),'joined');assert.equal(f.war.changeParty(f.town,friend,false,id),'left');return 0},notice:(_p,s)=>notes.push(s)});assert.equal(f.war.partyView(f.town,f.p).joined,false);assert.match(notes.at(-1),/変わった/);
});

test('repair rechecks player, bell, battle, occupancy and ledger after inventory writes without overwriting concurrent changes',()=>{
 for(const why of ['ledger','cache','move','identity','bell','occupant','battle']){
  const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];f.p.location={x:0,y:80,z:10};const b=f.block(entry,'minecraft:air');let hook=true;
  const inv=container('minecraft:oak_planks',2),write=inv.setItem;inv.setItem=(slot,value)=>{write(slot,value);if(!hook)return;hook=false;
   if(why==='ledger')f.properties.set('hakkai:'+f.town.key,JSON.stringify({...f.town.data,goods:42}));
   if(why==='cache')f.town.data.goods=42;
   if(why==='move')f.p.location.x=100;
   if(why==='identity')f.p.id='different';
   if(why==='bell')f.block(f.town.l,'minecraft:air');
   if(why==='occupant')f.p.location={...entry};
   if(why==='battle')assert.equal(f.war.start(f.town,f.p),true);
  };
  assert.equal(f.war.repair(f.p,f.town,inv,entry),'failed',why);assert.equal(b.typeId,'minecraft:air',why);assert.equal(inv.amount(),2,why);
  if(why==='ledger')assert.equal(JSON.parse(f.properties.get('hakkai:'+f.town.key)).goods,42);if(why==='cache')assert.equal(f.town.data.goods,42);if(why==='battle')assert.equal(f.war.active(),true);
 }
});
test('repair rolls back a placed block on post-placement interference, preserving a different shared ledger',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];f.p.location={x:0,y:80,z:10};const b=f.block(entry,'minecraft:air'),set=b.setType;b.setType=function(x){set.call(this,x);if(x==='minecraft:oak_planks')f.properties.set('hakkai:'+f.town.key,JSON.stringify({...f.town.data,goods:13}));};const inv=container('minecraft:oak_planks',1);
 assert.equal(f.war.repair(f.p,f.town,inv,entry),'failed');assert.equal(b.typeId,'minecraft:air');assert.equal(inv.amount(),1);assert.equal(JSON.parse(f.properties.get('hakkai:'+f.town.key)).goods,13);
});
test('a write that commits the repair ledger then throws is rolled back without losing the candidate',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];f.p.location={x:0,y:80,z:10};const b=f.block(entry,'minecraft:air'),inv=container('minecraft:oak_planks',1);f.throwAfter();
 assert.equal(f.war.repair(f.p,f.town,inv,entry),'failed');assert.equal(b.typeId,'minecraft:air');assert.equal(inv.amount(),1);assert.deepEqual(f.read().warDamage,[entry]);
});

async function batchFixture({amount=6,entries}={}){
 const {restoreDefenseBatch}=await import('../addons/hakkai/BehaviorPack/scripts/village_recovery_batch.js');const f=fixture(),list=entries??[2,3,4].map(x=>({x,y:80,z:0,type:'minecraft:oak_planks'}));f.town.data.warDamage=list.map(x=>({...x}));f.p.location={x:0,y:80,z:10};for(const e of list)f.block(e,'minecraft:air');const inv=container('minecraft:oak_planks',amount),pages=[],notes=[];let choices=[0,1,0],after=()=>{};
 const ctx={world:f.world,war:f.war,townRecord:f.args.townRecord,near:()=>true,space:()=>inv,form:async(_p,title,body,rows)=>{pages.push({title,body,rows});after(title);return choices.shift()},notice:(_p,s)=>notes.push(s),report:f.args.report};
 return {...f,ctx,inv,pages,notes,run:()=>restoreDefenseBatch(f.p,f.town,ctx),answers:x=>choices=x,after:x=>after=x};
}
test('confirmed batch repairs exact selected positions through the real controller and consumes matching material',async()=>{
 const f=await batchFixture();await f.run();assert.equal(f.pages.length,3);assert.match(f.pages[2].body,/2, 80, 0/);assert.match(f.pages[2].body,/成功分は残ります/);assert.equal(f.inv.amount(),3);for(const x of [2,3,4])assert.equal(f.dim.getBlock({x,y:80,z:0}).typeId,'minecraft:oak_planks');assert.deepEqual(f.read().warDamage,[]);assert.match(f.notes.at(-1),/成功3/);
});
test('batch skips occupied candidates and stops on missing materials with prior repairs intact',async()=>{
 const f=await batchFixture({amount:1});f.block({x:2,y:80,z:0},'minecraft:diamond_block');await f.run();assert.equal(f.dim.getBlock({x:2,y:80,z:0}).typeId,'minecraft:diamond_block');assert.equal(f.dim.getBlock({x:3,y:80,z:0}).typeId,'minecraft:oak_planks');assert.equal(f.dim.getBlock({x:4,y:80,z:0}).typeId,'minecraft:air');assert.equal(f.inv.amount(),0);assert.deepEqual(f.read().warDamage.map(e=>e.x),[2,4]);assert.match(f.notes.at(-1),/成功1.*見送り1/);assert.match(f.notes.at(-1),/材料不足/);
});
test('batch stops after a later placement failure and attempts rollback only for that repair',async()=>{
 const f=await batchFixture();const b=f.dim.getBlock({x:3,y:80,z:0}),write=b.setType;let fail=true;b.setType=function(x){write.call(this,x);if(fail&&x==='minecraft:oak_planks'){fail=false;throw Error('after block write')}};await f.run();assert.equal(f.inv.amount(),5);assert.equal(f.dim.getBlock({x:2,y:80,z:0}).typeId,'minecraft:oak_planks');assert.equal(b.typeId,'minecraft:air');assert.equal(f.dim.getBlock({x:4,y:80,z:0}).typeId,'minecraft:air');assert.deepEqual(f.read().warDamage.map(e=>e.x),[3,4]);assert.match(f.notes.at(-1),/成功1/);
});
test('batch confirmation rejects stale ledger, changed player, missing bell, combat and cancellation',async()=>{
 for(const why of ['ledger','identity','move','bell','combat','cancel']){const f=await batchFixture();f.after(title=>{if(title!=='§6この候補を順番に修復？')return;if(why==='ledger')f.properties.set('hakkai:'+f.town.key,JSON.stringify({...f.town.data,goods:42}));if(why==='identity')f.p.id='other';if(why==='move')f.p.location.x=50;if(why==='bell')f.block(f.town.l,'minecraft:air');if(why==='combat')assert.equal(f.war.start(f.town,f.p),true)});if(why==='cancel')f.answers([0,1,1]);await f.run();assert.equal(f.inv.amount(),6,why);for(const x of [2,3,4])assert.equal(f.dim.getBlock({x,y:80,z:0}).typeId,'minecraft:air',why);}
});
test('batch stops when an inventory callback changes the ledger and never restores stale village data',async()=>{
 const f=await batchFixture(),write=f.inv.setItem;let once=true;f.inv.setItem=(i,x)=>{write(i,x);if(once){once=false;f.properties.set('hakkai:'+f.town.key,JSON.stringify({...f.town.data,goods:42}));}};await f.run();assert.equal(f.inv.amount(),6);assert.equal(JSON.parse(f.properties.get('hakkai:'+f.town.key)).goods,42);for(const x of [2,3,4])assert.equal(f.dim.getBlock({x,y:80,z:0}).typeId,'minecraft:air');assert.match(f.notes.at(-1),/停止/);
});
test('batch selects one material, caps targets to six, and never adds later candidates',async()=>{
 const entries=[...Array.from({length:8},(_,i)=>({x:i+2,y:80,z:0,type:'minecraft:oak_planks'})),{x:1,y:80,z:3,type:'minecraft:cobblestone'}],f=await batchFixture({amount:12,entries});f.answers([1,2,0]);await f.run();assert.equal(f.inv.amount(),6);assert.equal(f.read().warDamage.length,3);assert.equal(f.read().warDamage.filter(e=>e.type==='minecraft:cobblestone').length,1);assert.equal(f.read().warDamage.filter(e=>e.type==='minecraft:oak_planks').length,2);
});

test('repair accepts older village ledgers that use default town fields without overwriting unrelated fields',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'},old={goods:50,warDamage:[entry]};f.properties.set('hakkai:'+f.town.key,JSON.stringify(old));f.args.townRecord=t=>({level:0,...t.data});const war=setupVillageWar(f.args),inv=container('minecraft:oak_planks',1);f.block(entry,'minecraft:air');f.p.location={x:0,y:80,z:10};assert.equal(war.repair(f.p,f.town,inv,entry),'repaired');assert.deepEqual(f.read(),{goods:50,warDamage:[]});
});
test('batch abandons stale or invalid intermediary menus and does not use creativity as free materials',async()=>{
 for(const why of ['between','invalid','creative','spectator','unloaded']){const f=await batchFixture();if(why==='invalid')f.answers([99]);if(why==='creative')f.p.getGameMode=()=>GameMode.Creative;if(why==='spectator')f.p.getGameMode=()=>GameMode.Spectator;if(why==='unloaded')f.dim.isChunkLoaded=()=>false;f.after(title=>{if(why==='between'&&title==='§6まとめ修復：件数')f.town.data.goods=49});await f.run();assert.equal(f.inv.amount(),6,why);for(const x of [2,3,4])assert.equal(f.dim.getBlock({x,y:80,z:0}).typeId,'minecraft:air',why);}
});

test('repair verifies the saved result and does not replace later conflicting records',()=>{
 for(const why of ['player','record']){const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];f.p.location={x:0,y:80,z:10};const b=f.block(entry,'minecraft:air'),inv=container('minecraft:oak_planks',1),save=f.args.townSave;let once=true;f.args.townSave=(t,v)=>{save(t,v);if(!once)return;once=false;if(why==='player')f.p.location.x=50;else f.properties.set('hakkai:'+t.key,JSON.stringify({...v,goods:17}));};const war=setupVillageWar(f.args);assert.equal(war.repair(f.p,f.town,inv,entry),'failed',why);assert.equal(b.typeId,'minecraft:air',why);assert.equal(inv.amount(),1,why);if(why==='player')assert.deepEqual(f.read().warDamage,[entry]);else assert.equal(f.read().goods,17);}
});

test('a failed block rollback does not prevent independent best-effort ledger recovery',()=>{
 const f=fixture(),entry={x:3,y:80,z:0,type:'minecraft:oak_planks'};f.town.data.warDamage=[entry];f.p.location={x:0,y:80,z:10};const b=f.block(entry,'minecraft:air'),inv=container('minecraft:oak_planks',1),save=f.args.townSave;let loaded=true,once=true;f.dim.isChunkLoaded=q=>q.x===entry.x?loaded:true;f.args.townSave=(t,v)=>{save(t,v);if(once){once=false;loaded=false;}};const war=setupVillageWar(f.args);
 assert.equal(war.repair(f.p,f.town,inv,entry),'failed');assert.equal(inv.amount(),1);assert.deepEqual(f.read().warDamage,[entry]);assert.equal(b.typeId,'minecraft:oak_planks','unloaded block could not be rolled back');assert.ok(f.reports.length);
});

test('starting and finishing a later village war preserves a shared unfinished recovery project',()=>{
 const f=fixture(),project={v:1,battleId:1,outcome:'victory',kind:'shelter',state:'active',counts:[4,0,0]};f.town.data.lifeRecoveryProject=structuredClone(project);assert.equal(f.war.start(f.town,f.p),true);assert.deepEqual(f.read().lifeRecoveryProject,project);battleToEnd(f);assert.equal(f.read().warLast.outcome,'victory');assert.deepEqual(f.read().lifeRecoveryProject,project);
});
test('war fleet hooks: battle view with industry tiers, deck boarding and newcomer debt from losses',()=>{
 const f=fixture();const decks=[],enlisted=[],finished=[];
 f.args.fleet=()=>({deckSpot:(id,side)=>{decks.push([id,side]);return {location:{x:30,y:81,z:0},ship:'ship-1'};},enlist:(e,ship)=>enlisted.push([e.id,ship])});
 f.args.fleetTier=(faction,town,planTier)=>faction==='alliance'?(town===f.town?2:0):planTier+1;
 f.args.finished=(t,end)=>finished.push([t.key,end.outcome]);
 const war=setupVillageWar(f.args);
 assert.equal(war.battleInfo(),undefined);
 assert.equal(war.start(f.town,f.p,{faction:'raiders',tier:1}),true);
 const info=war.battleInfo();
 assert.equal(info.id.startsWith('vw'),true);
 assert.deepEqual(info.sides.map(s=>[s.side,s.faction,s.tier]),[['a','raiders',2],['b','alliance',2]]);
 assert.deepEqual(info.sides[0].anchor,{x:26,y:80,z:0});assert.equal(info.sides[0].facing,2);
 assert.deepEqual(info.hostilePlayers('raiders').map(p=>p.id),['player']);assert.deepEqual(info.hostilePlayers('alliance'),[]);
 assert.equal(war.activeTown(),f.town);
 {
  f.system.currentTick=600;war.tick(600);
  const first=f.enemies.find(e=>e.hasTag(WAR_TAG));assert.ok(first,'first soldier spawned');
  assert.deepEqual(first.location,{x:30,y:81,z:0},'boarded the deck');
  assert.ok(enlisted.some(x=>x[0]===first.id&&x[1]==='ship-1'));assert.equal(decks[0][0],info.id);
  // The village's own ship is manned by village archers.
  const crew=f.enemies.filter(e=>e.hasTag(CREW_TAG));assert.equal(crew.length,1);assert.equal(crew[0].typeId,'hakkai:village_archer');
  assert.ok(decks.some(x=>x[1]==='b'));assert.ok(enlisted.some(x=>x[0]===crew[0].id));
  const units=war.battleInfo().units();
  assert.ok(units.some(u=>u.entity===first&&u.faction==='raiders'));assert.ok(units.some(u=>u.entity.hasTag?.(CREW_TAG)&&u.faction==='alliance'&&u.side==='b'));assert.ok(units.some(u=>u.entity===f.v&&u.faction==='alliance'));
 }
 // A villager killed by the raiders becomes a newcomer slot after the battle.
 war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:f.enemies.find(e=>e.hasTag(WAR_TAG))}});f.v.isValid=false;
 for(let t=610;t<900&&war.active();t+=10){f.system.currentTick=t;war.tick(t);}
 assert.equal(war.active(),false);assert.equal(f.read().warNewcomers,1);
 assert.deepEqual(finished,[[f.town.key,'defeat']]);
 assert.equal(war.battleInfo(),undefined);assert.equal(war.activeTown(),undefined);
 assert.ok(f.enemies.filter(e=>e.hasTag(CREW_TAG)).every(e=>!e.isValid),'crew dismissed with the battle');
});

test('village war ship crew: two archers aboard, replaced when lost, at most six, orphans removed on load',()=>{
 const f=fixture();
 f.args.fleet=()=>({deckSpot:(id,side)=>side==='b'?{location:{x:-4,y:81,z:0},ship:'own'}:undefined,enlist(){}});
 const war=setupVillageWar(f.args);assert.equal(war.start(f.town,f.p,{faction:'raiders',tier:1}),true);
 const crew=()=>f.enemies.filter(e=>e.hasTag(CREW_TAG));
 for(let t=10;t<=590;t+=10){f.system.currentTick=t;war.tick(t);}
 assert.equal(crew().filter(e=>e.isValid).length,CREW_ABOARD,'boards during the warning');
 for(let t=600;t<=1200;t+=10){f.system.currentTick=t;war.tick(t);for(const e of f.enemies.filter(e=>e.isValid&&e.hasTag(WAR_TAG)))e.location={x:0,y:80,z:9};}
 assert.equal(crew().length,CREW_ABOARD,'no more while two are aboard');
 for(let round=0;round<5&&war.active();round++){
  for(const e of crew().filter(e=>e.isValid)){war.onDeath({deadEntity:e});e.isValid=false;}
  for(let t=1210+round*300;t<1210+round*300+300;t+=10){f.system.currentTick=t;war.tick(t);}
 }
 assert.equal(crew().length,CREW_TOTAL);
 const stray={id:'old-crew',isValid:true,typeId:'hakkai:village_archer',tags:new Set([CREW_TAG]),hasTag(t){return this.tags.has(t);},remove(){this.isValid=false;}};
 war.onLoad(stray);assert.equal(stray.isValid,false);
 assert.ok(CREW_INTERVAL>=20);
});
test('the kingdom defence policy adds one fort level during the battle without being saved as village forts',()=>{
 const f=fixture();f.war=setupVillageWar({...f.args,fortBonus:t=>t===f.town||t.key===f.town.key?1:0});f.tick=t=>{f.system.currentTick=t;f.war.tick(t)};
 f.town.data.warFort=2;f.war.start(f.town,f.p);f.tick(600);const e=f.enemies[0];e.location={x:0,y:80,z:1};let t=610;
 for(let i=0;i<7;i++){const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(t);f.tick(t+40);assert.equal(b.typeId,i<6?'minecraft:air':'minecraft:oak_planks',`breach ${i}`);t+=160;}
 f.war.onDeath({deadEntity:f.v,damageSource:{damagingEntity:e}});f.v.isValid=false;f.tick(t);f.tick(t+200);f.tick(t+210);assert.equal(f.read().warLast.broken,6,'same as fort 3');assert.equal(f.read().warFort,1);assert.equal(f.read().goods,39);
 const g=fixture();g.war=setupVillageWar({...g.args,fortBonus:()=>{throw Error('broken')}});assert.equal(g.war.start(g.town,g.p),true,'a failing bonus never blocks the war');
});

test('tactics change waves, warning time, defenses and rewards',()=>{
 assert.equal(warPlan('mixed',2,{tactic:'allout'}).forces.length,warPlan('mixed',2).forces.length+1);
 assert.ok(warPlan('mixed',2,{tactic:'allout'}).reward>warPlan('mixed',2).reward);assert.ok(warPlan('mixed',2,{tactic:'fortify'}).reward<warPlan('mixed',2).reward);
 const f=fixture();assert.equal(f.war.start(f.town,f.p,{tactic:'ambush'}),true);f.tick(299);assert.equal(f.enemies.length,0);f.tick(300);assert.equal(f.enemies.length,1);
 assert.ok(f.messages.some(m=>m.includes('作戦「奇襲」')&&m.includes('15秒後')));
});
test('kills earn command points; commands spend them, respect cooldowns and need targets',()=>{
 const f=fixture();f.war.start(f.town,f.p);const id=f.war.partyView(f.town,f.p).id;
 assert.equal(f.war.command(f.town,f.p,'volley',id),'waiting');
 f.tick(600);const e=f.enemies[0];let damaged=0;e.applyDamage=(n,o)=>{damaged=n;assert.equal(o.damagingEntity,f.p);return true;};
 assert.equal(f.war.commandView(f.town,f.p).points,2);
 assert.equal(f.war.command(f.town,f.p,'volley',id),'done');assert.equal(damaged,8);assert.equal(f.war.commandView(f.town,f.p).points,0);
 assert.equal(f.war.command(f.town,f.p,'volley',id),'cooldown');assert.equal(f.war.command(f.town,f.p,'rally',id),'points');
 f.war.onDeath({deadEntity:e});e.isValid=false;assert.equal(f.war.commandView(f.town,f.p).points,1);
 assert.equal(f.war.command(f.town,f.p,'bogus',id),'invalid');assert.equal(f.war.command(f.town,f.p,'rally',id+1),'invalid');
 assert.match(f.war.status(f.town),/指揮点1/);
});

test('the war HUD shows wave, foes and command points only to nearby players',()=>{
 const f=fixture();assert.equal(f.war.hud(f.p),'');f.war.start(f.town,f.p);
 assert.match(f.war.hud(f.p),/敵軍接近/);
 f.tick(600);assert.match(f.war.hud(f.p),/第1\/3陣 残\d+.*指揮点2.*号令可/);
 const far={...f.p,isValid:true,dimension:f.p.dimension,location:{x:f.town.l.x+200,y:f.town.l.y,z:f.town.l.z}};assert.equal(f.war.hud(far),'');
});
test('the enemy general appears last, its fall breaks morale, and victory grows the village',()=>{
 const f=fixture();f.town.data.warWins=1;f.town.data.warRenown=2;const items=[];f.dim.spawnItem=(stack,at)=>items.push(stack.typeId+':'+stack.amount);
 assert.equal(f.war.start(f.town,f.p,{faction:'mixed',tier:2}),true);let morale=0;
 for(let t=10;t<30000&&f.war.active();t+=10){f.tick(t);for(const e of f.enemies.filter(e=>e.isValid&&e.tags.has(WAR_TAG))){if(e.typeId==='hakkai:war_duelist'&&e.events?.includes('hakkai:become_general')){e.getProperty=()=>2;for(const x of f.enemies.filter(x=>x.isValid&&x!==e))x.addEffect=(n)=>{if(n==='weakness')morale++;};}f.war.onDeath({deadEntity:e});e.isValid=false;}}
 assert.equal(f.read().warLast.outcome,'victory');assert.equal(f.read().warLast.general,true);assert.ok(f.messages.some(m=>m.includes('敵将を討ち取った')));
 assert.equal(f.read().warRenown,5);assert.ok(f.messages.some(m=>m.includes('村の名声が上がった')));
 assert.ok(f.enemies.some(e=>e.typeId==='minecraft:villager_v2'),'newcomers move in');assert.ok(items.some(x=>x.startsWith('minecraft:golden_apple')));assert.ok(items.some(x=>x.startsWith('minecraft:emerald')));
});
test('siege units break walls faster than ordinary soldiers',()=>{
 const f=fixture();f.town.data.warWins=1;f.war.start(f.town,f.p,{tier:2});
 for(let t=600;t<3000;t+=10){f.tick(t);const siege=f.enemies.find(e=>e.isValid&&e.nameTag?.includes('攻城兵'));if(siege){for(const e of f.enemies)if(e!==siege&&e.isValid){f.war.onDeath({deadEntity:e});e.isValid=false;}siege.location={x:0,y:80,z:1};const b=f.block({x:1,y:80,z:1},'minecraft:oak_planks');f.tick(t+10);assert.ok(f.messages.some(m=>m.includes('1秒後')));f.tick(t+30);assert.equal(b.typeId,'minecraft:air');return;}for(const e of f.enemies.filter(e=>e.isValid)){f.war.onDeath({deadEntity:e});e.isValid=false;}}
 assert.fail('no siege unit appeared');
});

test('villagers up to 128 blocks away keep the war going; vanished (not killed) villagers interrupt instead of defeat',()=>{
 const f=fixture();f.war.start(f.town,f.p);f.tick(600);f.v.location={x:100,y:80,z:0};f.tick(610);f.tick(900);assert.equal(f.war.active(),true);
 f.v.isValid=false;f.tick(910);f.tick(1110);f.tick(1120);assert.equal(f.read().warLast.outcome,'interrupted');assert.equal(f.read().goods,50);
});
