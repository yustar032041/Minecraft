import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupWarMech,MECH_FRAME,MECH_CONTROLLER,MECH_SHELL,MECH_TYPE} from '../Hakkai_v7.1.0/BehaviorPack/scripts/war_mech.js';
import {configureFriendlyFire,setFriendlyFire} from '../Hakkai_v7.1.0/BehaviorPack/scripts/friendly_fire.js';
class Stack{constructor(typeId,amount=1){this.typeId=typeId;this.amount=amount;}clone(){return new Stack(this.typeId,this.amount)}}
function fixture(){
 const errors=[],notices=[],objects=[],hits=[],system={currentTick:0},state={s:100};let unlocked=true,tier=4,enabled=true,loaded=true,open=true,failSpawn=false,failMount=false,throwSlot=-1,seq=0,ray=[],failNotice=false,mode=GameMode.Survival,safeRule=()=>true,placement=(_d,a)=>a;
 const c={slots:[new Stack(MECH_CONTROLLER),new Stack(MECH_FRAME,2),new Stack(MECH_SHELL,8)],size:3,getItem(i){return this.slots[i]?.clone()},setItem(i,v){this.slots[i]=v?.clone();if(i===throwSlot)throw Error('written then failed')}};
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({isAir:open}),getBlockFromRay:()=>undefined,getEntitiesFromRay:()=>ray,spawnParticle(){},getEntities({location,maxDistance}){return objects.filter(e=>e.isValid&&Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance)},spawnEntity(type,at){if(failSpawn)throw Error('spawn failed');let riders=[];const e={id:'m'+ ++seq,typeId:type,isValid:true,dimension:d,location:{...at},tags:new Set(),animations:[],addTag(tag){this.tags.add(tag)},getComponent(id){if(id==='minecraft:rideable')return {addRider(p){if(failMount)return false;riders.push(p);p.riding=e;return true},getRiders(){return riders.slice()},ejectRider(p){riders=riders.filter(x=>x.id!==p.id);p.riding=undefined}}},tryTeleport(at){this.location={...at};return true},playAnimation:id=>e.animations.push(id),remove(){this.isValid=false;for(const p of riders)p.riding=undefined;riders=[]}};objects.push(e);return e;}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:70,z:0},selectedSlotIndex:0,isSneaking:false,inputInfo:{getMovementVector:()=>({x:0,y:1})},getGameMode:()=>mode,getViewDirection:()=>({x:0,y:0,z:1}),getHeadLocation:()=>({x:0,y:71,z:0}),getComponent(id){if(id==='minecraft:inventory')return {container:c};if(id==='minecraft:riding'&&this.riding)return {entityRidingOn:this.riding}},playSound(){}};objects.push(p);
 const world={props:new Map(),getDynamicProperty(k){return this.props.get(k)},setDynamicProperty(k,v){this.props.set(k,v)}};configureFriendlyFire(world);
 const mech=setupWarMech({system,unlocked:()=>unlocked,tier:()=>tier,warEnabled:()=>enabled,safe:(_d,at)=>open&&safeRule(at),safeNear:(d,a)=>placement(d,a),state:()=>state,notice:(_p,m)=>{if(failNotice)throw Error('notice failure');notices.push(m)},report:(...x)=>errors.push(x)});
 function enemy(id='e',type='minecraft:zombie'){const e={id,typeId:type,isValid:true,dimension:d,location:{x:0,y:71,z:8},getComponent:k=>k==='minecraft:type_family'?{hasTypeFamily:f=>f==='monster'&&type==='minecraft:zombie'}:undefined,applyDamage(n,o){hits.push({id,n,o});return true}};objects.push(e);return e;}
 return {system,state,c,d,p,mech,objects,errors,notices,hits,enemy,world,setRay:x=>ray=x,setUnlocked:x=>unlocked=x,setTier:x=>tier=x,setEnabled:x=>enabled=x,setLoaded:x=>loaded=x,setOpen:x=>open=x,setSafeRule:x=>safeRule=x,setPlacement:x=>placement=x,setMode:x=>mode=x,setSpawnFail:x=>failSpawn=x,setMountFail:x=>failMount=x,setThrow:x=>throwSlot=x,setNoticeFail:x=>failNotice=x};
}
test('deployment consumes exactly one frame, mounts the pilot, moves only on verified ground and expires',()=>{
 const f=fixture();assert.equal(f.mech.use(f.p),false);assert.equal(f.c.slots[1].amount,2);f.system.currentTick=10;assert.equal(f.mech.use(f.p),true);assert.equal(f.c.slots[1].amount,1);const m=f.mech.pilotMachine(f.p);assert.equal(m.typeId,MECH_TYPE);assert.equal(m.getComponent('minecraft:rideable').getRiders()[0],f.p);const z=m.location.z;f.system.currentTick=12;f.mech.tick();assert.ok(m.location.z>z);f.setOpen(false);const now=m.location.z;f.system.currentTick=14;f.mech.tick();assert.equal(m.location.z,now);f.setOpen(true);f.system.currentTick=3610;f.mech.tick();assert.equal(m.isValid,false);assert.equal(f.p.riding,undefined);assert.equal(f.mech.activeCount(),0);
});
test('no frame or failed spawn/mount cannot create free persistent machines or refund ambiguously',()=>{
 for(const mode of ['no_frame','unsafe','spawn','mount','write']){const f=fixture();if(mode==='no_frame')f.c.slots[1]=undefined;if(mode==='unsafe')f.setOpen(false);if(mode==='spawn')f.setSpawnFail(true);if(mode==='mount')f.setMountFail(true);if(mode==='write')f.setThrow(1);assert.equal(f.mech.deploy(f.p),false,mode);assert.equal(f.mech.activeCount(),0,mode);assert.ok(f.objects.filter(x=>x.typeId===MECH_TYPE).every(x=>!x.isValid));if(['spawn','mount','write'].includes(mode))assert.equal(f.c.slots[1].amount,1);if(mode==='unsafe')assert.equal(f.c.slots[1].amount,2);}
});
test('war, tier, owner and control item are rechecked, and stop or dismount removes the mech',()=>{
 for(const which of ['war','tier','unlock','wrong_item','already_riding','bystander']){const f=fixture();if(which==='war')f.setEnabled(false);if(which==='tier')f.setTier(3);if(which==='unlock')f.setUnlocked(false);if(which==='wrong_item')f.c.slots[0]=new Stack('minecraft:stick');if(which==='already_riding')f.p.riding={};if(which==='bystander'){const e=f.enemy();e.location={x:0,y:70,z:3};}assert.equal(f.mech.deploy(f.p),false,which);assert.equal(f.c.slots[1].amount,2);}
 for(const which of ['stop','dismount','unlock']){const f=fixture();assert.ok(f.mech.deploy(f.p));const m=f.mech.pilotMachine(f.p);if(which==='stop')f.setEnabled(false);if(which==='dismount')m.getComponent('minecraft:rideable').ejectRider(f.p);if(which==='unlock')f.setUnlocked(false);f.system.currentTick=2;f.mech.tick();assert.equal(m.isValid,false,which);}
});
test('gun only fires after shell debit, ignores its own mount, and honors intervening allies and PvP',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));const m=f.mech.pilotMachine(f.p),target=f.enemy(),friend=f.enemy('friend','minecraft:villager_v2');f.system.currentTick=10;f.setRay([{entity:m,distance:1},{entity:target,distance:8}]);assert.ok(f.mech.fire(f.p));assert.equal(f.c.slots[2].amount,7);assert.equal(f.state.s,95);assert.equal(f.hits[0].n,50);assert.equal(f.hits[0].o.damagingEntity,f.p);assert.equal(f.mech.fire(f.p),false);
 f.system.currentTick=40;f.setRay([{entity:m,distance:1},{entity:friend,distance:4},{entity:target,distance:8}]);assert.ok(f.mech.fire(f.p));assert.equal(f.hits.length,1);f.system.currentTick=70;f.setThrow(2);assert.equal(f.mech.fire(f.p),false);assert.equal(f.hits.length,1);assert.equal(f.c.slots[2].amount,5);assert.equal(f.state.s,90);
 const player=f.enemy('other','minecraft:player');player.getGameMode=()=>GameMode.Survival;f.setThrow(-1);f.system.currentTick=71;f.setRay([{entity:player,distance:3}]);f.mech.fire(f.p);assert.equal(f.hits.length,1);setFriendlyFire(true);f.system.currentTick=101;f.mech.fire(f.p);assert.equal(f.hits.at(-1).id,'other');
});
test('unloaded rays, incorrect riders and depleted stamina cause no ammunition loss or damage',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));f.system.currentTick=10;f.setLoaded(false);assert.equal(f.mech.fire(f.p),false);assert.equal(f.c.slots[2].amount,8);f.setLoaded(true);f.state.s=0;assert.equal(f.mech.fire(f.p),false);assert.equal(f.c.slots[2].amount,8);f.state.s=100;f.mech.pilotMachine(f.p).getComponent('minecraft:rideable').ejectRider(f.p);assert.equal(f.mech.fire(f.p),false);assert.equal(f.hits.length,0);
});
test('villager and illager battle pilots can board only their own temporary machines',()=>{
 for(const [faction,type] of [['alliance','minecraft:villager_v2'],['raiders','minecraft:vindicator']]){const f=fixture(),pilot={id:'npc',typeId:type,isValid:true,dimension:f.d,location:{x:10,y:70,z:0},getComponent(){return undefined}};f.objects.push(pilot);const m=f.mech.spawnNpc(pilot,faction,42);assert.ok(m);assert.equal(m.getComponent('minecraft:rideable').getRiders()[0],pilot);assert.ok(m.tags.has('hakkai_worldwar_42'));f.mech.onDeath(pilot);assert.equal(m.isValid,false);assert.equal(f.mech.activeCount(),0);}
});
test('stale loaded machines are removed and a live tracked machine is not',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));const live=f.mech.pilotMachine(f.p);f.mech.onLoad(live);assert.equal(live.isValid,true);const stale=f.d.spawnEntity(MECH_TYPE,{x:20,y:70,z:0});f.mech.onLoad(stale);assert.equal(stale.isValid,false);f.mech.unmount(f.p);assert.equal(live.isValid,false);
});
test('entity, materials, 3D geometry and machine-only tier-four recipes resolve',async()=>{
 const bp='Hakkai_v7.1.0/BehaviorPack',rp='Hakkai_v7.1.0/ResourcePack',def=JSON.parse(fs.readFileSync(`${bp}/entities/war_mech.json`))['minecraft:entity'];assert.equal(def.description.identifier,MECH_TYPE);assert.deepEqual(def.components['minecraft:rideable'].family_types,['player','villager','illager']);assert.equal(def.components['minecraft:rideable'].seat_count,1);
 const client=JSON.parse(fs.readFileSync(`${rp}/entity/war_mech.entity.json`))['minecraft:client_entity'].description,models=JSON.parse(fs.readFileSync(`${rp}/models/entity/war_mech.geo.json`))['minecraft:geometry'];assert.equal(models[0].description.identifier,client.geometry.default);assert.ok(models[0].bones.length>=6);assert.ok(fs.existsSync(`${rp}/${client.textures.default}.png`));
 const {LINE_RECIPES}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/factory_line_recipes.js'),{findLineRecipe}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/factory_lines.js');for(const id of [MECH_FRAME,MECH_CONTROLLER]){const r=LINE_RECIPES.assembler.find(x=>x.output===id);assert.equal(r.industryTier,4);const c={items:r.costs.map(x=>({typeId:x.id,amount:x.count}))},total=(c,id)=>c.items.filter(i=>i.typeId===id).reduce((s,i)=>s+i.amount,0);assert.equal(findLineRecipe('assembler',c,total)?.output,id);assert.ok(fs.existsSync(`${bp}/items/${id.slice(7)}.json`));}
});

test('failed machine removal is retried while its pilot immediately loses access',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));const m=f.mech.pilotMachine(f.p),remove=m.remove;let tries=0;m.remove=function(){if(++tries===1)throw Error('temporarily unavailable');remove.call(this)};f.mech.unmount(f.p);assert.equal(f.mech.pilotMachine(f.p),undefined);assert.equal(f.mech.activeCount(),1);f.system.currentTick=2;f.mech.tick();assert.equal(m.isValid,false);assert.equal(f.mech.activeCount(),0);
});
test('only hostile campaign mechs are valid player targets',async()=>{
 const {isCombatTarget}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/combat_resonance.js');const f=fixture();assert.ok(f.mech.deploy(f.p));const friendly=f.mech.pilotMachine(f.p);friendly.hasTag=t=>friendly.tags.has(t);assert.equal(isCombatTarget(friendly,f.p),false);const pilot={id:'raider',typeId:'minecraft:pillager',isValid:true,dimension:f.d,location:{x:20,y:70,z:0},getComponent(){}};f.objects.push(pilot);const hostile=f.mech.spawnNpc(pilot,'raiders',1);hostile.hasTag=t=>hostile.tags.has(t);assert.equal(isCombatTarget(hostile,f.p),true);
});

test('deployment requires a second deliberate use within five seconds, and revalidates after warning',()=>{
 const f=fixture();assert.equal(f.mech.use(f.p),false);assert.ok(f.notices.at(-1).includes('もう一度'));f.system.currentTick=101;assert.equal(f.mech.use(f.p),false);assert.equal(f.c.slots[1].amount,2);f.setEnabled(false);f.system.currentTick=102;assert.equal(f.mech.use(f.p),false);assert.equal(f.c.slots[1].amount,2);f.setEnabled(true);f.system.currentTick=103;assert.equal(f.mech.use(f.p),false);f.system.currentTick=110;assert.equal(f.mech.use(f.p),true);assert.equal(f.c.slots[1].amount,1);
});

test('a changed controller, permission, or location during inventory debit never yields free spawn or damage',()=>{
 for(const mode of ['deploy','shoot']){const f=fixture();if(mode==='shoot'){assert.ok(f.mech.deploy(f.p));f.system.currentTick=10;const target=f.enemy();f.setRay([{entity:target,distance:8}]);}
  const set=f.c.setItem;f.c.setItem=function(i,v){set.call(this,i,v);if(i===(mode==='deploy'?1:2))f.p.selectedSlotIndex=2;};if(mode==='deploy'){assert.equal(f.mech.deploy(f.p),false);assert.equal(f.c.slots[1].amount,1);assert.equal(f.mech.activeCount(),0);}else{assert.equal(f.mech.fire(f.p),false);assert.equal(f.c.slots[2].amount,7);assert.equal(f.hits.length,0);assert.equal(f.state.s,100);}
 }
});

test('duplicate same-action events cannot confirm deployment, and pending warnings expire while no mechs exist',()=>{
 const f=fixture();assert.equal(f.mech.use(f.p),false);assert.equal(f.mech.use(f.p),false);f.system.currentTick=4;assert.equal(f.mech.use(f.p),false);assert.equal(f.c.slots[1].amount,2);f.system.currentTick=5;assert.equal(f.mech.use(f.p),true);
 const g=fixture();g.mech.use(g.p);g.setEnabled(false);g.system.currentTick=2;g.mech.tick();g.setEnabled(true);g.system.currentTick=10;assert.equal(g.mech.use(g.p),false);g.system.currentTick=112;g.mech.tick();assert.equal(g.mech.use(g.p),false);assert.equal(g.c.slots[1].amount,2);
});

test('a failed post-mount notification cleans both pilot and machine tracking',()=>{
 const f=fixture();f.setNoticeFail(true);assert.equal(f.mech.deploy(f.p),false);assert.equal(f.mech.activeCount(),0);assert.equal(f.mech.pilotMachine(f.p),undefined);assert.equal(f.p.riding,undefined);f.setNoticeFail(false);assert.equal(f.mech.deploy(f.p),true);
});

test('cover, unloaded rays, or stamina changes during shell debit prevent a stale or free hit',()=>{
 for(const mode of ['friend','unloaded','stamina','gamemode']){const f=fixture();assert.ok(f.mech.deploy(f.p));f.system.currentTick=10;const target=f.enemy(),friend=f.enemy('friend','minecraft:villager_v2');f.setRay([{entity:target,distance:8}]);const set=f.c.setItem;f.c.setItem=function(i,v){set.call(this,i,v);if(i===2){if(mode==='friend')f.setRay([{entity:friend,distance:2},{entity:target,distance:8}]);if(mode==='unloaded')f.setLoaded(false);if(mode==='stamina')f.state.s=0;if(mode==='gamemode')f.p.getGameMode=()=>GameMode.Creative;}};f.mech.fire(f.p);assert.equal(f.hits.length,0,mode);assert.equal(f.c.slots[2].amount,7,mode);}
});

test('deployment fails safely if the pilot moves into its footprint during material debit',()=>{
 const f=fixture(),set=f.c.setItem;f.c.setItem=function(i,v){set.call(this,i,v);if(i===1)f.p.location.z=3;};assert.equal(f.mech.deploy(f.p),false);assert.equal(f.c.slots[1].amount,1);assert.equal(f.mech.activeCount(),0);assert.ok(f.objects.every(e=>e.typeId!==MECH_TYPE));
});

test('deployment and movement check central and edge footprint blocks too',()=>{
 for(const [x,z] of [[0,0],[0,-1],[1,0]]){const f=fixture();f.setPlacement((_d,a)=>({...a,x:.5,z:3.5}));f.setSafeRule(at=>!(Math.floor(at.x)===x&&Math.floor(at.z)===3+z));assert.equal(f.mech.deploy(f.p),false,`${x},${z}`);assert.equal(f.c.slots[1].amount,2);}
 const f=fixture();assert.ok(f.mech.deploy(f.p));const m=f.mech.pilotMachine(f.p),z=m.location.z;f.setSafeRule(at=>!(Math.floor(at.x)===0&&Math.floor(at.z)===Math.floor(z+.12)));f.system.currentTick=2;f.mech.tick();assert.equal(m.location.z,z);
});
test('reentrant deployment is denied and mode change during payment prevents mounting',()=>{
 const f=fixture(),base=f.c.setItem;let nested;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1)nested=f.mech.deploy(f.p);};assert.equal(f.mech.deploy(f.p),true);assert.equal(nested,false);assert.equal(f.c.slots[1].amount,1);assert.equal(f.mech.activeCount(),1);
 const g=fixture(),set=g.c.setItem;g.c.setItem=function(i,v){set.call(this,i,v);if(i===1)g.setMode(GameMode.Creative);};assert.equal(g.mech.deploy(g.p),false);assert.equal(g.c.slots[1].amount,1);assert.equal(g.mech.activeCount(),0);
});
test('reentrant cannon fire during shell payment cannot bypass firing interval',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));const e=f.enemy();f.setRay([{entity:e,distance:8}]);f.system.currentTick=10;const base=f.c.setItem;let nested;f.c.setItem=function(i,v){base.call(this,i,v);if(i===2)nested=f.mech.fire(f.p);};assert.equal(f.mech.fire(f.p),true);assert.equal(nested,false);assert.equal(f.hits.length,1);assert.equal(f.c.slots[2].amount,7);assert.equal(f.state.s,95);
});

test('piloted step animation runs after successful movement at a bounded rate and failures do not stop movement',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));const m=f.mech.pilotMachine(f.p);for(const t of [2,4,6,8,10,12]){f.system.currentTick=t;f.mech.tick();}assert.equal(m.animations.filter(x=>x==='animation.hakkai.war_mech.step').length,2);f.setOpen(false);f.system.currentTick=22;f.mech.tick();assert.equal(m.animations.filter(x=>x==='animation.hakkai.war_mech.step').length,2);f.setOpen(true);m.tryTeleport=()=>false;f.system.currentTick=24;f.mech.tick();assert.equal(m.animations.filter(x=>x==='animation.hakkai.war_mech.step').length,2);m.tryTeleport=at=>{m.location={...at};return true};m.playAnimation=()=>{throw Error('client unavailable')};const z=m.location.z;f.system.currentTick=26;f.mech.tick();assert.ok(m.location.z>z);assert.equal(f.mech.activeCount(),1);
});
test('both machine step animations are finite, return to neutral, and reference existing bones',()=>{
 const rp='Hakkai_v7.1.0/ResourcePack/';for(const name of ['war_mech','war_sentry']){const client=JSON.parse(fs.readFileSync(`${rp}entity/${name}.entity.json`))['minecraft:client_entity'].description,model=JSON.parse(fs.readFileSync(`${rp}models/entity/${name}.geo.json`))['minecraft:geometry'][0],anims=JSON.parse(fs.readFileSync(`${rp}animations/${name}.animation.json`)).animations,step=anims[client.animations.step];assert.ok(step);assert.equal(step.loop,false);assert.equal(step.animation_length,.5);for(const [bone,track] of Object.entries(step.bones)){assert.ok(model.bones.some(b=>b.name===bone));assert.deepEqual(track.rotation['0.0'],[0,0,0]);assert.deepEqual(track.rotation['0.5'],[0,0,0]);assert.ok(Object.values(track.rotation).some(rot=>rot.some(v=>v!==0)));}}
});

test('mech controller HUD shows only the current riding owner, ammunition, lifetime and cooldown without mutations',()=>{
 const f=fixture();assert.equal(f.mech.status(f.p,0),'');assert.ok(f.mech.deploy(f.p));const snapshot=JSON.stringify(f.c.slots);assert.match(f.mech.status(f.p,0),/残り 180秒.*砲弾 8.*砲撃待ち 1秒/);assert.equal(JSON.stringify(f.c.slots),snapshot);f.system.currentTick=10;assert.match(f.mech.status(f.p,10),/砲撃間隔完了/);assert.ok(f.mech.fire(f.p));assert.match(f.mech.status(f.p,10),/砲弾 7.*砲撃待ち 2秒/);f.setMode(GameMode.Creative);assert.match(f.mech.status(f.p,11),/砲弾 ∞/);f.c.slots[0]=new Stack('minecraft:stick');assert.equal(f.mech.status(f.p,11),'');f.c.slots[0]=new Stack(MECH_CONTROLLER);const m=f.mech.pilotMachine(f.p);m.getComponent('minecraft:rideable').ejectRider(f.p);assert.equal(f.mech.status(f.p,11),'');
});
test('mech HUD is defensive around invalid players and unavailable inventory',()=>{
 const f=fixture();assert.ok(f.mech.deploy(f.p));assert.equal(f.mech.status({id:'other',isValid:false},0),'');assert.equal(f.mech.status(f.p,NaN),'');f.p.getComponent=()=>{throw Error('unavailable')};assert.equal(f.mech.status(f.p,0),'');
});
