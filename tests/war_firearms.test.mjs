import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupWarFirearms,WAR_GUNS,WAR_AMMO,WAR_MAGAZINE} from '../addons/hakkai/BehaviorPack/scripts/war_firearms.js';
class Stack{
 constructor(typeId,amount=1,props={}){this.typeId=typeId;this.amount=amount;this.props={...props};}
 clone(){const x=new Stack(this.typeId,this.amount,this.props);x.nameTag=this.nameTag;return x;}
 getDynamicProperty(k){return this.props[k]}
 getDynamicPropertyIds(){return Object.keys(this.props)}
 setDynamicProperty(k,v){this.props[k]=v}
}
function fixture(id='hakkai:war_pistol',rounds=0){
 const system={currentTick:0},messages=[],errors=[],hits=[],animations=[],steadies=[],sounds=[],state={s:100};let unlocked=true,tier=4,wall=false,loaded=true,rayHits=[],ignored,throwsSlot=-1,mode=GameMode.Survival;
 const c={slots:[new Stack(id,1,{[WAR_MAGAZINE]:rounds}),new Stack(WAR_AMMO,60)],size:2,getItem(i){return this.slots[i]?.clone()},setItem(i,v){this.slots[i]=v?.clone();if(throwsSlot===i)throw Error('after mutation')}};
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlockFromRay:()=>wall?{block:{location:{x:0,y:80,z:3}},faceLocation:{x:0,y:1,z:0}}:undefined,getEntitiesFromRay:()=>rayHits,spawnParticle:()=>{}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isSneaking:false,dimension:d,selectedSlotIndex:0,getGameMode:()=>mode,getComponent:id=>id==='minecraft:inventory'?{container:c}:undefined,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:0,y:0,z:1}),playSound:(...a)=>sounds.push(a),playAnimation:(...a)=>(a[0]==='animation.hakkai.gun_use_steady'?steadies:animations).push(a)};
 function entity(id,type='minecraft:zombie',head=80){return {id,typeId:type,isValid:true,dimension:d,getHeadLocation:()=>({x:0,y:head,z:5}),getComponent:id=>id==='minecraft:type_family'?{hasTypeFamily:()=>type==='minecraft:zombie'||type.startsWith('hakkai:foe_')}:undefined,applyDamage:(n,source)=>{hits.push({id,n,source});return true;}};}
 const guns=setupWarFirearms({system,unlocked:()=>unlocked,tier:()=>tier,state:()=>state,players:()=>[p],ignore:()=>ignored,notice:(_p,m)=>messages.push(m),report:(...x)=>errors.push(x)});
 const mag=()=>c.slots[0]?.getDynamicProperty(WAR_MAGAZINE),advance=t=>{system.currentTick=t;guns.tick()};
 return {system,c,d,p,guns,hits,messages,errors,animations,steadies,sounds,state,entity,mag,advance,setTargets:x=>rayHits=x,setIgnored:x=>ignored=x,setWall:x=>wall=x,setLoaded:x=>loaded=x,setUnlocked:x=>unlocked=x,setTier:x=>tier=x,setThrow:x=>throwsSlot=x,setMode:x=>mode=x};
}
test('tier, personal boss record and stamina gate shots without consuming ammunition',()=>{
 assert.equal(Object.keys(WAR_GUNS).length,6);const f=fixture(undefined,3);f.setUnlocked(false);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);f.setUnlocked(true);f.system.currentTick=20;f.setTier(0);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);f.setTier(1);f.system.currentTick=40;f.state.s=1;assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),3);f.state.s=10;f.system.currentTick=60;assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.mag(),2);assert.equal(f.state.s,8);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);
});
test('reload waits, moves reserve rounds to the same gun and survives release; magazines persist with item',()=>{
 const f=fixture();assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.c.slots[1].amount,60);f.guns.stop(f.p);f.advance(29);assert.equal(f.mag(),0);f.advance(30);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.mag(),11);assert.equal(f.c.slots[1].amount,48);
 const another=new Stack('hakkai:war_pistol');f.c.slots.push(another);f.c.size=3;f.p.selectedSlotIndex=2;assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(another.getDynamicProperty(WAR_MAGAZINE),undefined);
});
test('reload cancels when swapped, dead, locked or an input write has ambiguous failure',()=>{
 for(const mode of ['swap','death','locked','write']){const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');if(mode==='swap')f.c.slots[0]=new Stack('minecraft:stick');if(mode==='death')f.guns.clear(f.p);if(mode==='locked')f.setUnlocked(false);if(mode==='write')f.setThrow(1);f.advance(30);if(mode!=='write')assert.equal(f.c.slots[1].amount,60,mode);else{assert.equal(f.c.slots[1].amount,48);assert.equal(f.mag(),0);assert.ok(f.errors.length);}}
});
test('shot writes magazine before damage; ambiguous mutation never inflicts free damage',()=>{
 const f=fixture(undefined,2),enemy=f.entity('enemy');f.setTargets([{entity:enemy,distance:5}]);f.setThrow(0);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),1);assert.equal(f.state.s,100);assert.equal(f.hits.length,0);assert.ok(f.errors.length);
});
test('enemy hit, wall and unloaded paths; a non-hostile body in front takes the hit',()=>{
 const f=fixture(undefined,4),enemy=f.entity('enemy');f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits[0].n,22);assert.equal(f.hits[0].source.damagingEntity,f.p);
 f.system.currentTick=12;f.setWall(true);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits.length,1);f.system.currentTick=24;f.setWall(false);f.setLoaded(false);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),2);
 f.setLoaded(true);f.system.currentTick=32;const friend=f.entity('friend','minecraft:villager_v2');f.setTargets([{entity:enemy,distance:5},{entity:friend,distance:2}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits.length,2);assert.equal(f.hits[1].id,'friend');assert.equal(f.hits[1].n,22);
});
test('devices that fail component reads still damage whatever the shot touches',()=>{
 const f=fixture(undefined,6);const ghost=f.entity('ghost','hakkai:beast_x');ghost.getComponent=()=>{throw Error('device');};f.setTargets([{entity:ghost,distance:4}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits[0].id,'ghost');assert.equal(f.hits[0].n,22);assert.equal(f.hits[0].source.damagingEntity,f.p);
 f.system.currentTick=12;const wild=f.entity('wild','minecraft:cow');wild.getComponent=()=>{throw Error('device');};f.setTargets([{entity:wild,distance:4}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits[1].id,'wild');assert.equal(f.hits[1].n,22);
 f.system.currentTick=24;const mate=f.entity('mate','minecraft:player');mate.getComponent=()=>{throw Error('device');};f.setTargets([{entity:mate,distance:4}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits.length,2);
});
test('head hits are approximated for supported humanoids only',()=>{
 const f=fixture('hakkai:war_sniper',2),enemy=f.entity('enemy','minecraft:zombie',81);f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_sniper'));assert.equal(f.hits[0].n,150);assert.equal(f.state.s,93);
 const other=f.entity('other','hakkai:foe_0_0',81);f.setTargets([{entity:other,distance:5}]);f.system.currentTick=40;assert.ok(f.guns.fire(f.p,'hakkai:war_sniper'));assert.equal(f.hits[1].n,100);
});
test('shotgun combines pellets, automatic guns stop on release, invalidity and item swap',()=>{
 const f=fixture('hakkai:war_shotgun',2),enemy=f.entity('enemy');f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_shotgun'));assert.deepEqual(f.hits.map(x=>x.n),[44]);
 for(const id of ['hakkai:war_rifle','hakkai:war_machine_gun']){const g=fixture(id,10);g.guns.begin(g.p,new Stack(id));for(let t=1;t<=12;t++)g.advance(t);assert.ok(g.mag()<9);g.guns.stop(g.p);const n=g.mag();g.advance(30);assert.equal(g.mag(),n);g.guns.begin(g.p,new Stack(id));g.c.slots[0]=new Stack('minecraft:stick');g.advance(50);g.p.isValid=false;g.guns.tick();g.guns.leave(g.p.id);}
});
test('cannon needs shells; creative bypasses stamina and magazines',()=>{
 const f=fixture('hakkai:war_cannon');assert.equal(f.guns.fire(f.p,'hakkai:war_cannon'),false);f.c.slots[1]=new Stack('hakkai:war_shell',3);f.system.currentTick=20;f.guns.fire(f.p,'hakkai:war_cannon');f.advance(80);assert.equal(f.mag(),1);assert.equal(f.c.slots[1].amount,2);assert.ok(f.guns.fire(f.p,'hakkai:war_cannon'));assert.equal(f.mag(),0);
 const c=fixture('hakkai:war_cannon');c.setMode(GameMode.Creative);c.c.slots[1]=undefined;c.state.s=0;assert.ok(c.guns.fire(c.p,'hakkai:war_cannon'));assert.equal(c.state.s,0);
});
test('every firearm and ammunition has item definition, localized name and atlas texture',()=>{
 const atlas=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/textures/item_texture.json')).texture_data;
 for(const id of [...Object.keys(WAR_GUNS),'hakkai:war_receiver','hakkai:war_ammo','hakkai:war_shell']){const name=id.slice(7),item=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/items/${name}.json`))['minecraft:item'];assert.equal(item.description.identifier,id);assert.ok(atlas[`hakkai_${name}`]);assert.ok(fs.existsSync(`addons/hakkai/ResourcePack/${atlas[`hakkai_${name}`].textures}.png`));for(const lang of ['ja_JP','en_US'])assert.ok(fs.readFileSync(`addons/hakkai/ResourcePack/texts/${lang}.lang`,'utf8').includes(`item.${id}.name=`));if(WAR_GUNS[id])assert.ok(item.components['hakkai:use']);}
});
test('last stamina points remain available to before-hurt gate until damage is applied',()=>{
 const f=fixture(undefined,1),enemy=f.entity('enemy');let during;enemy.applyDamage=(n)=>{during=f.state.s;return true};f.state.s=2;f.setTargets([{entity:enemy,distance:4}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(during,2);assert.equal(f.state.s,0);
});
test('held models exist for each firearm with actual depth and independent silhouettes',()=>{
 const models=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/models/entity/war_held.geo.json'))['minecraft:geometry'];assert.equal(models.length,6);const shapes=new Set();
 for(const id of Object.keys(WAR_GUNS)){const name=id.slice(7),a=JSON.parse(fs.readFileSync(`addons/hakkai/ResourcePack/attachables/${name}.json`))['minecraft:attachable'].description,m=models.find(m=>m.description.identifier===a.geometry.default);assert.equal(a.identifier,id);assert.ok(fs.existsSync(`addons/hakkai/ResourcePack/${a.textures.default}.png`));const cubes=m.bones.find(b=>b.name==='frame').cubes;assert.ok(cubes.every(c=>c.size[2]>0));shapes.add(JSON.stringify(cubes));}assert.equal(shapes.size,6);
});
test('reload never overwrites a gun slot replaced while reserve ammo is debited',()=>{
 const f=fixture(),base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1)this.slots[0]=new Stack('minecraft:stick')};f.guns.fire(f.p,'hakkai:war_pistol');f.advance(30);assert.equal(f.c.slots[0].typeId,'minecraft:stick');assert.equal(f.c.slots[1].amount,48);assert.equal(f.messages.filter(x=>x.includes('装填')).length,0);
});
test('rapid fire causes ballistic recoil and crouching reduces the deviation',()=>{
 function path(sneak){const f=fixture('hakkai:war_rifle',5),rays=[];f.p.isSneaking=sneak;f.d.getEntitiesFromRay=(_o,dir)=>{rays.push(dir);return []};f.guns.fire(f.p,'hakkai:war_rifle');f.system.currentTick=6;f.guns.fire(f.p,'hakkai:war_rifle');return Math.hypot(rays[2].x,rays[2].y)}
 // Cooldown allows partial recovery, while repeated fire accumulates recoil.
 function burst(sneak){const f=fixture('hakkai:war_machine_gun',8),rays=[];f.p.isSneaking=sneak;f.d.getEntitiesFromRay=(_o,dir)=>{rays.push(dir);return []};for(let t=0;t<=20;t+=4){f.system.currentTick=t;f.guns.fire(f.p,'hakkai:war_machine_gun')}return Math.hypot(rays.at(-1).x,rays.at(-1).y)}
 assert.ok(path(false)>0);assert.ok(path(true)<path(false));assert.ok(burst(false)>0);assert.ok(burst(true)<burst(false));
});
test('status reports magazine and reload progress without changing inventory',()=>{
 const f=fixture();assert.match(f.guns.status(f.p,0),/弾倉 0\/12/);f.guns.fire(f.p,'hakkai:war_pistol');assert.match(f.guns.status(f.p,0),/装填中/);f.advance(30);assert.match(f.guns.status(f.p,30),/12\/12/);f.guns.fire(f.p,'hakkai:war_pistol');assert.match(f.guns.status(f.p,30),/11\/12/);
});
test('upgrade rank, optic and expanded magazine affect the actual shot and reload',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');const f=fixture('hakkai:war_sniper',2);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.rank,2);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.optic,1);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.magazine,1);f.p.isSneaking=true;const enemy=f.entity('head','minecraft:zombie',81);f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_sniper'));assert.equal(f.hits[0].n,262.5);assert.match(f.guns.status(f.p,0),/1\/8/);
 const g=fixture('hakkai:war_rifle');g.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.magazine,1);g.guns.fire(g.p,'hakkai:war_rifle');g.advance(40);assert.equal(g.mag(),36);assert.equal(g.c.slots[1].amount,24);
});
test('stabilizer reduces accumulated recoil and malformed mods cannot fire',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');function burst(stabilizer){const f=fixture('hakkai:war_machine_gun',8),rays=[];if(stabilizer)f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.stabilizer,1);f.d.getEntitiesFromRay=(_o,dir)=>{rays.push(dir);return []};for(let t=0;t<=20;t+=4){f.system.currentTick=t;f.guns.fire(f.p,'hakkai:war_machine_gun')}return Math.hypot(rays.at(-1).x,rays.at(-1).y)}assert.ok(burst(true)<burst(false));
 const f=fixture(undefined,2);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.rank,999);assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),2);assert.equal(f.state.s,100);assert.equal(f.errors.length,1);
});

test('each gun has seven synchronized distinct player motion clips with return-to-neutral frames',()=>{
 const clips=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/war_firearms.animation.json','utf8')).animations;assert.equal(Object.keys(clips).length,42);const poses=new Set();
 for(const [id,g] of Object.entries(WAR_GUNS)){const name=id.slice('hakkai:war_'.length),first=Math.round(g.reload*.25),last=Math.round(g.reload*.7);for(const [phase,length] of [['reload_open',first/20],['reload_feed',(last-first)/20],['reload_close',(g.reload-last)/20],['fire',Math.min(.16,g.delay/20)],['fire_aimed',Math.min(.16,g.delay/20)],['aim_enter',.25],['empty',.25]]){const clip=clips[`animation.hakkai.gun_${name}_${phase}`];assert.ok(clip,`${id}/${phase}`);assert.equal(clip.loop,false);assert.equal(clip.animation_length,length);assert.deepEqual(Object.keys(clip.bones).sort(),['body','leftarm','rightarm','rightitem']);for(const bone of Object.values(clip.bones)){const keys=Object.keys(bone.rotation).map(Number).sort((a,b)=>a-b);assert.equal(keys[0],0);assert.equal(keys.at(-1),length);assert.deepEqual(Object.entries(bone.rotation).find(([key])=>Number(key)===length)[1],[0,0,0]);}poses.add(JSON.stringify(clip.bones));}}
 assert.equal(poses.size,42);
});
test('all six guns play the three reload phases at the real magazine timings and stop on a hand change',()=>{
 for(const [id,g] of Object.entries(WAR_GUNS)){const f=fixture(id);if(g.ammo)f.c.slots[1]=new Stack(g.ammo,60);const name=id.slice('hakkai:war_'.length),a=Math.round(g.reload*.25),b=Math.round(g.reload*.7);f.guns.fire(f.p,id);assert.deepEqual(f.animations.map(x=>x[0]),[`animation.hakkai.gun_${name}_reload_open`]);f.advance(a);f.advance(b);assert.deepEqual(f.animations.map(x=>x[0]),['reload_open','reload_feed','reload_close'].map(x=>`animation.hakkai.gun_${name}_${x}`));assert.ok(f.animations.every(x=>x[1].stopExpression.includes(`'${id}'`)));assert.equal(f.sounds.filter(x=>String(x[0]).startsWith('hakkai.gun.')).length,3);f.advance(g.reload);assert.equal(f.mag(),g.capacity);assert.equal(f.c.slots[1].amount,60-g.capacity);
  const cancelled=fixture(id);if(g.ammo)cancelled.c.slots[1]=new Stack(g.ammo,60);cancelled.guns.fire(cancelled.p,id);cancelled.p.selectedSlotIndex=1;cancelled.advance(1);cancelled.p.selectedSlotIndex=0;cancelled.advance(a);cancelled.advance(b);cancelled.advance(g.reload);assert.equal(cancelled.mag(),0,id);assert.equal(cancelled.c.slots[1].amount,60,id);assert.equal(cancelled.animations.length,1,id);
 }
});
test('shots, aiming and dry fire show the appropriate motion without extra stamina or phantom shots',()=>{
 const f=fixture('hakkai:war_rifle',3);f.p.isSneaking=true;f.advance(0);assert.equal(f.animations.at(-1)[0],'animation.hakkai.gun_rifle_aim_enter');assert.match(f.animations.at(-1)[1].stopExpression,/query.is_sneaking/);f.advance(5);assert.equal(f.animations.length,1);assert.equal(f.state.s,100);assert.ok(f.guns.fire(f.p,'hakkai:war_rifle'));assert.equal(f.animations.at(-1)[0],'animation.hakkai.gun_rifle_fire_aimed');assert.equal(f.state.s,98);f.p.isSneaking=false;f.advance(10);f.p.isSneaking=true;f.advance(15);assert.equal(f.animations.at(-1)[0],'animation.hakkai.gun_rifle_aim_enter');
 const empty=fixture();empty.c.slots[1]=undefined;assert.equal(empty.guns.fire(empty.p,'hakkai:war_pistol'),false);assert.equal(empty.animations[0][0],'animation.hakkai.gun_pistol_empty');assert.equal(empty.state.s,100);assert.equal(empty.mag(),0);
 const blocked=fixture(undefined,1);blocked.setUnlocked(false);assert.equal(blocked.guns.fire(blocked.p,'hakkai:war_pistol'),false);assert.equal(blocked.animations.length,0);assert.equal(blocked.mag(),1);
});
test('missing or failing animation APIs and sounds never alter damage, ammunition or reload transactions',()=>{
 const f=fixture(undefined,1),enemy=f.entity('enemy');f.p.playAnimation=()=>{throw Error('client unavailable')};f.p.playSound=()=>{throw Error('sound unavailable')};f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.mag(),0);assert.equal(f.hits[0].n,22);f.system.currentTick=12;f.guns.fire(f.p,'hakkai:war_pistol');f.advance(20);f.advance(33);f.advance(42);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);
});

test('aim entry waits until menu or busy state clears, without stamina drain',()=>{
 const f=fixture(undefined,1);f.p.isSneaking=true;f.state.menu=true;f.advance(0);assert.equal(f.animations.length,0);f.state.menu=false;f.state.busy=true;f.advance(5);assert.equal(f.animations.length,0);f.state.busy=false;f.advance(10);assert.equal(f.animations[0][0],'animation.hakkai.gun_pistol_aim_enter');assert.equal(f.state.s,100);
});
test('missed reload cues are skipped rather than playing long out-of-sync animations',()=>{
 const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');f.advance(19);assert.equal(f.animations.length,1);f.advance(25);assert.equal(f.animations.length,1);f.advance(30);assert.equal(f.mag(),12);
});

test('a pilot can fire past their own piloted mech; a non-hostile body takes the hit',()=>{
 const f=fixture(undefined,2),own=f.entity('own','hakkai:war_mech'),enemy=f.entity('enemy'),friend=f.entity('friend','minecraft:villager_v2');f.setTargets([{entity:own,distance:1},{entity:enemy,distance:5}]);f.setIgnored(new Set([own.id]));assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits[0].id,'enemy');f.system.currentTick=12;f.setTargets([{entity:own,distance:1},{entity:friend,distance:3},{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));assert.equal(f.hits.length,2);assert.equal(f.hits[1].id,'friend');assert.equal(f.hits[1].n,22);
});

test('shot rechecks authority, stamina and the actual path after magazine debit',()=>{
 for(const kind of ['friend','wall','unloaded','unlock','tier','stamina','mode','swap']){const f=fixture(undefined,2),target=f.entity('target'),friend=f.entity('friend','minecraft:villager_v2');f.setTargets([{entity:target,distance:5}]);const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i!==0)return;if(kind==='friend')f.setTargets([{entity:friend,distance:2},{entity:target,distance:5}]);if(kind==='wall')f.setWall(true);if(kind==='unloaded')f.setLoaded(false);if(kind==='unlock')f.setUnlocked(false);if(kind==='tier')f.setTier(0);if(kind==='stamina')f.state.s=0;if(kind==='mode')f.setMode(GameMode.Creative);if(kind==='swap')f.c.slots[0]=new Stack('minecraft:stick');};f.guns.fire(f.p,'hakkai:war_pistol');if(kind==='friend'){assert.equal(f.hits.length,1,kind);assert.equal(f.hits[0].id,'friend',kind);}else assert.equal(f.hits.length,0,kind);if(kind!=='swap')assert.equal(f.mag(),1,kind);}
});
test('reload revalidates permission and UI state after reserve debit; mod changes no longer void it',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');for(const kind of ['unlock','tier','menu','mode','mods']){const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i!==1)return;if(kind==='unlock')f.setUnlocked(false);if(kind==='tier')f.setTier(0);if(kind==='menu')f.state.menu=true;if(kind==='mode')f.setMode(GameMode.Creative);if(kind==='mods')f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.optic,1);};f.advance(30);if(kind==='mods'){assert.equal(f.mag(),12,kind);assert.equal(f.c.slots[1].amount,48,kind);}else{assert.equal(f.mag(),0,kind);assert.equal(f.c.slots[1].amount,48,kind);}}
});
test('reload is interrupted if another action or menu is active when it finishes',()=>{const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');f.state.menu=true;f.advance(30);assert.equal(f.mag(),0);assert.equal(f.c.slots[1].amount,60);});

test('reload lands on the same-slot gun even if its label changes mid-cycle',()=>{
 for(const when of ['before','during']){const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');if(when==='before')f.c.slots[0].nameTag='別の銃';else{const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1)this.slots[0].nameTag='別の銃';};}f.advance(30);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);}
});

test('reload preserves extra dynamic properties and no longer voids on them',()=>{
 const f=fixture();f.c.slots[0].setDynamicProperty('custom:label','one');f.guns.fire(f.p,'hakkai:war_pistol');f.c.slots[0].setDynamicProperty('custom:label','two');f.advance(30);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);assert.equal(f.c.slots[0].getDynamicProperty('custom:label'),'two');
});

test('six held guns expose detailed, independently rigged parts in neutral position',()=>{
 const models=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/models/entity/war_held.geo.json'))['minecraft:geometry'];const distinct=new Set();for(const m of models){const bones=new Map(m.bones.map(b=>[b.name,b]));assert.deepEqual([...bones.keys()].slice(0,3),['prop','weapon','kick']);for(const name of ['frame','slide','magazine','mechanism','casing','muzzle_flash','optic','brake','mag_ext','cycle','tape','rank','left_hand','spare'])assert.ok(bones.has(name),name);assert.equal(bones.get('prop').binding,'q.item_slot_to_bone_name(c.item_slot)');assert.equal(bones.get('weapon').parent,'prop');assert.equal(bones.get('kick').parent,'weapon');for(const name of ['frame','magazine','mechanism','left_hand','muzzle_flash']){const b=bones.get(name);assert.equal(b.parent,'kick');assert.ok(b.cubes.length>0,name);assert.equal(b.rotation,undefined);assert.equal(b.position,undefined);}const cubes=m.bones.flatMap(b=>b.cubes??[]);assert.ok(cubes.length>=30);for(const c of cubes){assert.ok(c.size.every(n=>n>=0)&&c.size.filter(n=>n>0).length>=2);for(const face of Object.values(c.uv))assert.ok(face.uv[0]>=0&&face.uv[1]>=0&&face.uv[0]+face.uv_size[0]<=128&&face.uv[1]+face.uv_size[1]<=128);}distinct.add(JSON.stringify(m.bones.find(b=>b.name==='frame').cubes));}assert.equal(distinct.size,6);
});

test('the optional fallback session is stable enough to fire and is released on leave',()=>{
 const f=fixture(undefined,2),target=f.entity('target');f.setTargets([{entity:target,distance:5}]);const guns=setupWarFirearms({system:f.system,unlocked:()=>true,tier:()=>4});assert.equal(guns.fire(f.p,'hakkai:war_pistol'),true);assert.equal(f.hits.length,1);guns.leave(f.p.id);
});

test('reentrant firing during magazine write cannot bypass fire interval',()=>{
 const f=fixture(undefined,3),e=f.entity('target');f.setTargets([{entity:e,distance:5}]);const base=f.c.setItem;let nested;f.c.setItem=function(i,v){base.call(this,i,v);if(i===0)nested=f.guns.fire(f.p,'hakkai:war_pistol');};assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),true);assert.equal(nested,false);assert.equal(f.mag(),2);assert.equal(f.hits.length,1);assert.equal(f.state.s,98);
});
test('shot fails closed after same-type gun metadata is altered during debit',()=>{
 for(const kind of ['name','property']){const f=fixture(undefined,2),e=f.entity('target');f.setTargets([{entity:e,distance:5}]);const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i===0){if(kind==='name')this.slots[0].nameTag='different';else this.slots[0].setDynamicProperty('other:state','changed');}};assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.hits.length,0);assert.equal(f.mag(),1);assert.equal(f.state.s,100);}
});
test('reload tolerates transient gun state changes mid-cycle',()=>{
 const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');f.c.slots[0].nameTag='changed';f.advance(8);f.c.slots[0].nameTag=undefined;f.advance(30);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);
});

test('reload payment does not permit reentrant firing or a second reload session',()=>{
 const f=fixture();f.guns.fire(f.p,'hakkai:war_pistol');const base=f.c.setItem;let nested;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1)nested=f.guns.fire(f.p,'hakkai:war_pistol');};f.advance(30);assert.equal(nested,false);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);assert.equal(f.animations.length,1);f.advance(60);assert.equal(f.mag(),12);assert.equal(f.c.slots[1].amount,48);
});

test('creative shots still recheck permission, player state, held gun and line of sight',()=>{
 for(const kind of ['unlock','tier','mode','menu','item','cover']){const f=fixture(undefined,2),target=f.entity('target'),friend=f.entity('friend','minecraft:villager_v2');f.setMode(GameMode.Creative);let calls=0;f.d.getEntitiesFromRay=()=>{calls++;if(calls===1){if(kind==='unlock')f.setUnlocked(false);if(kind==='tier')f.setTier(0);if(kind==='mode')f.setMode(GameMode.Spectator);if(kind==='menu')f.state.menu=true;if(kind==='item')f.c.slots[0].nameTag='changed';}return kind==='cover'&&calls>1?[{entity:friend,distance:2},{entity:target,distance:5}]:[{entity:target,distance:5}];};f.guns.fire(f.p,'hakkai:war_pistol');if(kind==='cover'){assert.equal(f.hits.length,1,kind);assert.equal(f.hits[0].id,'friend',kind);}else assert.equal(f.hits.length,0,kind);assert.equal(f.mag(),2,kind);}
});

test('all six guns can tactically top up without losing rounds and play full reload stages',()=>{
 for(const [id,g] of Object.entries(WAR_GUNS)){const starting=g.capacity===1?0:Math.floor(g.capacity/2),f=fixture(id,starting);f.c.slots[1]=new Stack(g.ammo??WAR_AMMO,60);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-1,z:0});f.state.s=0;f.guns.use(f.p,id);assert.equal(f.mag(),starting,id);assert.match(f.guns.status(f.p,0),/装填中/);const a=Math.round(g.reload*.25),b=Math.round(g.reload*.7);f.advance(a);f.advance(b);assert.deepEqual(f.animations.map(([n])=>n.split('_').at(-1)),['open','feed','close'],id);f.advance(g.reload);assert.equal(f.mag(),g.capacity,id);assert.equal(f.c.slots[1].amount,60-(g.capacity-starting),id);assert.equal(f.hits.length,0);assert.equal(f.state.s,0);}
});
test('partial reload respects ammo supply and modified capacity',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');const f=fixture('hakkai:war_pistol',7);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.magazine,1);f.c.slots[1]=new Stack(WAR_AMMO,3);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-1,z:0});f.guns.use(f.p,'hakkai:war_pistol');f.advance(30);assert.equal(f.mag(),10);assert.equal(f.c.slots[1],undefined);assert.match(f.guns.status(f.p,30),/10\/18/);
});
test('reload gesture never shoots when full, empty of reserve, unauthorized, creative or busy',()=>{
 for(const kind of ['full','no_ammo','locked','tier','creative','busy']){const f=fixture(undefined,kind==='full'?12:3),e=f.entity('enemy');f.setTargets([{entity:e,distance:5}]);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-1,z:0});if(kind==='no_ammo')f.c.slots[1]=undefined;if(kind==='locked')f.setUnlocked(false);if(kind==='tier')f.setTier(0);if(kind==='creative')f.setMode(GameMode.Creative);if(kind==='busy')f.state.busy=true;assert.equal(f.guns.use(f.p,'hakkai:war_pistol'),false,kind);f.advance(30);assert.equal(f.hits.length,0,kind);assert.equal(f.mag(),kind==='full'?12:3,kind);if(f.c.slots[1])assert.equal(f.c.slots[1].amount,60,kind);}
});
test('ordinary sneaking still fires; auto reload gesture does not leave a burst active',()=>{
 const f=fixture('hakkai:war_rifle',4),e=f.entity('enemy');f.setTargets([{entity:e,distance:5}]);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-.8,z:.6});f.guns.use(f.p,'hakkai:war_rifle');assert.equal(f.hits.length,1);assert.equal(f.mag(),3);
 const g=fixture('hakkai:war_rifle',4),target=g.entity('target');g.setTargets([{entity:target,distance:5}]);g.p.isSneaking=true;g.p.getViewDirection=()=>({x:0,y:-1,z:0});g.guns.begin(g.p,new Stack('hakkai:war_rifle'));g.p.isSneaking=false;g.p.getViewDirection=()=>({x:0,y:0,z:1});g.advance(40);g.advance(46);assert.equal(g.hits.length,0);assert.equal(g.mag(),24);
});
test('partial reload cancels on dimension change; label changes no longer void it; unsafe dimension writes fail closed',()=>{
 for(const kind of ['dimension','item','debit_dimension','debit_item']){const f=fixture(undefined,5);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-1,z:0});f.guns.use(f.p,'hakkai:war_pistol');if(kind==='dimension')f.p.dimension={...f.d,id:'other'};if(kind==='item')f.c.slots[0].nameTag='changed';const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1){if(kind==='debit_dimension')f.p.dimension={...f.d,id:'other'};if(kind==='debit_item')this.slots[0].nameTag='changed';}};f.advance(30);if(kind==='item'){assert.equal(f.mag(),12,kind);assert.equal(f.c.slots[1].amount,53,kind);}else if(kind==='debit_item'){assert.equal(f.mag(),12,kind);assert.equal(f.c.slots[1].amount,53,kind);}else{assert.equal(f.mag(),5,kind);assert.equal(f.c.slots[1].amount,kind.startsWith('debit_')?53:60,kind);}}
});
test('manual reload rejects a selected slot changed while checking for ammo',()=>{
 const f=fixture(undefined,5);f.p.isSneaking=true;f.p.getViewDirection=()=>({x:0,y:-1,z:0});const get=f.c.getItem;f.c.getItem=function(i){const v=get.call(this,i);if(i===1)f.p.selectedSlotIndex=1;return v;};f.guns.use(f.p,'hakkai:war_pistol');f.p.selectedSlotIndex=0;f.c.getItem=get;assert.equal(f.animations.length,0);f.p.isSneaking=false;f.advance(30);assert.equal(f.mag(),5);assert.equal(f.c.slots[1].amount,60);
});

 test('real custom-item route dispatches the gun use wrapper and never fires on the gunsmith bench',async()=>{
 const vm=await import('node:vm');const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),start=src.indexOf('function use(e){'),end=src.indexOf(' const s=state(p), t=system.currentTick;',start);assert.ok(start>=0&&end>start);let calls=0;const ctx={GameMode,WAR_GUNS,ns:'hakkai:',isRecoveryFood:()=>false,warFirearms:{use:()=>{calls++;return true}}};vm.createContext(ctx);vm.runInContext(src.slice(start,end)+'\n}',ctx);const p={isValid:true,typeId:'minecraft:player',getGameMode:()=>GameMode.Survival};assert.equal(ctx.use({source:p,itemStack:{typeId:'hakkai:war_pistol'}}),true);assert.equal(calls,1);ctx.use({source:p,itemStack:{typeId:'hakkai:war_pistol'},block:{typeId:'hakkai:gun_workbench'}});assert.equal(calls,1);
});

test('all reload phases have multiple distinct intermediate beats for arms, body and held position',()=>{
 const clips=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/war_firearms.animation.json','utf8')).animations;for(const id of Object.keys(WAR_GUNS)){const name=id.slice('hakkai:war_'.length);for(const phase of ['reload_open','reload_feed','reload_close']){const clip=clips[`animation.hakkai.gun_${name}_${phase}`];for(const [bone,motion] of Object.entries(clip.bones)){const keys=Object.keys(motion.rotation).map(Number).sort((a,b)=>a-b);assert.ok(keys.length>=6,`${id} ${phase} ${bone}`);assert.equal(new Set(keys).size,keys.length);assert.equal(keys.at(-1),clip.animation_length);assert.ok(new Set(Object.values(motion.rotation).map(JSON.stringify)).size>=4);}}}
});

test('independent players can reload and fire concurrently without sharing magazines or locks',()=>{
 const a=fixture('hakkai:war_rifle',4),b=fixture('hakkai:war_pistol',2);b.p.id='other';const state=new Map([[a.p.id,a.state],[b.p.id,b.state]]),guns=setupWarFirearms({system:a.system,unlocked:()=>true,tier:()=>4,state:p=>state.get(p.id)});const target=b.entity('target');b.setTargets([{entity:target,distance:5}]);a.p.isSneaking=true;a.p.getViewDirection=()=>({x:0,y:-1,z:0});guns.use(a.p,'hakkai:war_rifle');assert.ok(guns.fire(b.p,'hakkai:war_pistol'));assert.equal(b.mag(),1);assert.equal(b.hits.length,1);a.system.currentTick=40;guns.tick();assert.equal(a.mag(),24);assert.equal(a.c.slots[1].amount,40);assert.equal(b.mag(),1);assert.equal(b.state.s,98);assert.equal(a.state.s,100);
});
test('paired auto-use events do not double fire or reload after a gesture',()=>{
 const f=fixture('hakkai:war_rifle',3),e=f.entity('enemy');f.setTargets([{entity:e,distance:5}]);f.guns.begin(f.p,new Stack('hakkai:war_rifle'));f.guns.use(f.p,'hakkai:war_rifle');assert.equal(f.mag(),2);assert.equal(f.hits.length,1);
 const g=fixture('hakkai:war_rifle',4);g.p.isSneaking=true;g.p.getViewDirection=()=>({x:0,y:-1,z:0});g.guns.begin(g.p,new Stack('hakkai:war_rifle'));g.guns.use(g.p,'hakkai:war_rifle');g.advance(40);assert.equal(g.mag(),24);assert.equal(g.c.slots[1].amount,40);assert.equal(g.hits.length,0);
});

test('rapid mechanism changes the real cooldown for all guns while preserving damage and ammunition',async()=>{
 const {GUN_MOD_KEYS,gunDelay}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');for(const [id,g] of Object.entries(WAR_GUNS)){
  const f=fixture(id,2);if(g.capacity===1)f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.magazine,1);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.cycle,1);const target=f.entity('target');f.setTargets([{entity:target,distance:5}]);const delay=gunDelay(g,{cycle:1});assert.equal(delay,Math.max(2,Math.floor(g.delay*.75)));assert.ok(f.guns.fire(f.p,id),id);assert.equal(f.mag(),1);assert.equal(f.hits[0].n,g.damage*g.pellets);f.system.currentTick=delay-1;assert.equal(f.guns.fire(f.p,id),false);assert.equal(f.mag(),1);f.system.currentTick=delay;assert.ok(f.guns.fire(f.p,id));assert.equal(f.mag(),0);assert.equal(f.hits.length,2);
 }
});
test('efficiency mechanism lowers stamina cost by one, with exact-cost and no-cost creative behavior',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');for(const [id,g] of Object.entries(WAR_GUNS)){
  const f=fixture(id,1);f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.efficiency,1);f.state.s=g.stamina-1;const enemy=f.entity('enemy');f.setTargets([{entity:enemy,distance:5}]);assert.ok(f.guns.fire(f.p,id),id);assert.equal(f.state.s,0);assert.equal(f.mag(),0);assert.equal(f.hits[0].n,g.damage*g.pellets);
  const denied=fixture(id,1);denied.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.efficiency,1);denied.state.s=g.stamina-2;assert.equal(denied.guns.fire(denied.p,id),false,id);assert.equal(denied.mag(),1);
  const creative=fixture(id,0);creative.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.efficiency,1);creative.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.cycle,1);creative.setMode(GameMode.Creative);creative.state.s=0;assert.ok(creative.guns.fire(creative.p,id));assert.equal(creative.mag(),0);assert.equal(creative.state.s,0);
 }
});
test('rapid-cycle recoil penalty combines with existing stabilizer and remains deterministic',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');function recoil(cycle,stabilizer){const f=fixture(undefined,2),directions=[];if(cycle)f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.cycle,1);if(stabilizer)f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.stabilizer,1);f.d.getEntitiesFromRay=(_o,v)=>{directions.push(v);return []};assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));f.system.currentTick=12;assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));return Math.hypot(directions.at(-1).x,directions.at(-1).y);}
 const normal=recoil(false,false),rapid=recoil(true,false),stable=recoil(true,true);assert.ok(rapid>normal);assert.ok(stable<normal);assert.equal(recoil(true,true),stable);
});
test('new module metadata changes and invalid values cannot bypass shot safety; reload tolerates transient mod toggles',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');for(const key of ['cycle','efficiency']){
  const invalid=fixture(undefined,1);invalid.c.slots[0].setDynamicProperty(GUN_MOD_KEYS[key],2);assert.equal(invalid.guns.fire(invalid.p,'hakkai:war_pistol'),false);assert.equal(invalid.mag(),1);assert.equal(invalid.state.s,100);
  const f=fixture(undefined,1),target=f.entity('enemy');f.setTargets([{entity:target,distance:5}]);const set=f.c.setItem;f.c.setItem=function(i,v){set.call(this,i,v);if(i===0)this.slots[0].setDynamicProperty(GUN_MOD_KEYS[key],1);};assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),0);assert.equal(f.hits.length,0);assert.equal(f.state.s,100);
  const r=fixture();r.guns.fire(r.p,'hakkai:war_pistol');r.c.slots[0].setDynamicProperty(GUN_MOD_KEYS[key],1);r.advance(1);r.c.slots[0].setDynamicProperty(GUN_MOD_KEYS[key],0);r.advance(30);assert.equal(r.mag(),12);assert.equal(r.c.slots[1].amount,48);
 }
});

test('new mechanism cannot bypass an existing cooldown by swapping modules or changing guns',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');const f=fixture(undefined,3);assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.cycle,1);f.system.currentTick=9;assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),false);assert.equal(f.mag(),2);f.system.currentTick=12;assert.ok(f.guns.fire(f.p,'hakkai:war_pistol'));f.c.slots[0]=new Stack('hakkai:war_machine_gun',1,{[WAR_MAGAZINE]:2,[GUN_MOD_KEYS.cycle]:1});f.system.currentTick=20;assert.equal(f.guns.fire(f.p,'hakkai:war_machine_gun'),false);f.system.currentTick=21;assert.ok(f.guns.fire(f.p,'hakkai:war_machine_gun'));
});
test('efficiency shot rechecks the modified stamina cost after ammunition debit',async()=>{
 const {GUN_MOD_KEYS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js');const f=fixture('hakkai:war_cannon',1),e=f.entity('enemy');f.c.slots[0].setDynamicProperty(GUN_MOD_KEYS.efficiency,1);f.state.s=7;f.setTargets([{entity:e,distance:5}]);const set=f.c.setItem;f.c.setItem=function(i,v){set.call(this,i,v);if(i===0)f.state.s=6};assert.equal(f.guns.fire(f.p,'hakkai:war_cannon'),false);assert.equal(f.mag(),0);assert.equal(f.hits.length,0);assert.equal(f.state.s,6);
});
test('holding the use button on any gun cancels the vanilla eating arm lift (gun no longer goes into the head)',()=>{
 const anim=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/war_gun_steady.animation.json','utf8')).animations['animation.hakkai.gun_use_steady'];
 assert.equal(anim.loop,true);const rot=anim.bones.rightarm.rotation;
 // vanilla animation.humanoid.use_item_progress: startup * [-60,-22.5,-5.625] + interval * 11.25
 for(const [i,k] of ['60.0','22.5','5.625'].entries()){assert.match(rot[i],new RegExp(`use_item_startup_progress \\* ${k.replace('.','\\.')} - variable\\.use_item_interval_progress \\* 11\\.25`));assert.match(rot[i],/is_first_person/);}
 for(const id of Object.keys(WAR_GUNS)){const f=fixture(id);f.guns.begin(f.p,new Stack(id));const a=f.steadies.find(x=>x[0]==='animation.hakkai.gun_use_steady');assert.ok(a,id);assert.equal(a[1].controller,'hakkai_gun_steady');assert.match(a[1].stopExpression,new RegExp(id));}
});

test('holding a gun cancels the vanilla arm lift before any use, once per held gun, and again after switching back',()=>{
 const f=fixture('hakkai:war_rifle');f.advance(0);assert.equal(f.steadies.length,1);assert.match(f.steadies[0][1].stopExpression,/hakkai:war_rifle/);
 f.advance(5);f.advance(10);assert.equal(f.steadies.length,1);
 const gun=f.c.slots[0];f.c.slots[0]=undefined;f.advance(15);f.c.slots[0]=gun;f.advance(20);assert.equal(f.steadies.length,2);
});

test('firearm player motions never swing the gun across the first-person view and keep third-person poses off the head',()=>{
 const clips=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/war_firearms.animation.json','utf8')).animations;
 for(const [name,clip] of Object.entries(clips))for(const [bone,m] of Object.entries(clip.bones)){
  for(const v of Object.values(m.rotation).flat())if(typeof v==='string')assert.match(v,/^variable\.is_first_person \? 0\.0 : -?[\d.]+$/,`${name} ${bone}`);else assert.equal(v,0,`${name} ${bone} must be first-person guarded`);
  for(const v of Object.values(m.position??{}).flat())if(typeof v==='string'){const fp=Number(v.split('?')[1].split(':')[0]);assert.ok(fp<=0&&fp>=-10,`${name} dips down only`);}
 }
});

// v7.2.9 根本原因：アタッチャブルの骨の名前がプレイヤーの骨（body など）と同じだと、ゲームはその骨を
// プレイヤーの同じ名前の骨に合わせて動かす（防具と同じ仕組み）。銃の本体の骨が "body" だったため、
// 銃の本体だけが手を離れてプレイヤーの胴（頭の高さ・横向き）に付き、一人称では目の前をふさいでいた。
test('held item rigs never reuse a player skeleton bone name (the gun frame used to follow the torso)',()=>{
 const PLAYER=new Set(['root','waist','body','head','hat','cape','rightarm','leftarm','rightitem','leftitem','rightleg','leftleg','rightsleeve','leftsleeve','jacket','rightpants','leftpants','helmet','chestplate','leggings','boots','belt','bodyarmor']);
 const strip=t=>t.replace(/^\s*\/\/.*$/gm,'');const geos=new Map();
 for(const f of fs.readdirSync('addons/hakkai/ResourcePack/models/entity')){if(!f.endsWith('.json'))continue;let d;try{d=JSON.parse(strip(fs.readFileSync(`addons/hakkai/ResourcePack/models/entity/${f}`,'utf8')));}catch{continue;}for(const g of d['minecraft:geometry']??[])geos.set(g.description.identifier,g.bones??[]);}
 let held=0;
 for(const f of fs.readdirSync('addons/hakkai/ResourcePack/attachables')){const a=JSON.parse(strip(fs.readFileSync(`addons/hakkai/ResourcePack/attachables/${f}`,'utf8')))['minecraft:attachable'].description;
  for(const id of Object.values(a.geometry??{})){const bones=geos.get(id);if(!bones||!bones.some(b=>b.binding))continue;held++;
   for(const b of bones)assert.ok(!PLAYER.has(b.name.toLowerCase()),`${a.identifier}: bone "${b.name}" would follow the player's ${b.name}`);}}
 assert.ok(held>=157,String(held));
});
