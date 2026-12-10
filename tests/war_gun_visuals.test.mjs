import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupWarFirearms,WAR_GUNS,WAR_AMMO,WAR_MAGAZINE,GUN_MOD_KEYS} from '../addons/hakkai/BehaviorPack/scripts/war_firearms.js';
import {GUN_ANIM,GUN_FX,GUN_ANIM_PROPERTY,GUN_MODS_PROPERTY,gunModsMask,createGunEffects,gunFrame} from '../addons/hakkai/BehaviorPack/scripts/war_gun_effects.js';
const RP='addons/hakkai/ResourcePack',BP='addons/hakkai/BehaviorPack';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
class Stack{
 constructor(typeId,amount=1,props={}){this.typeId=typeId;this.amount=amount;this.props={...props};}
 clone(){const x=new Stack(this.typeId,this.amount,this.props);x.nameTag=this.nameTag;return x;}
 getDynamicProperty(k){return this.props[k]}
 getDynamicPropertyIds(){return Object.keys(this.props)}
 setDynamicProperty(k,v){this.props[k]=v}
}
function fixture(id='hakkai:war_pistol',rounds=0,props={}){
 const system={currentTick:0,runTimeout:(fn,t)=>timers.push([system.currentTick+t,fn])},timers=[],particles=[],sounds=[],commands=[],writes=[],state={s:100};
 const c={slots:[new Stack(id,1,{[WAR_MAGAZINE]:rounds,...props}),new Stack(WAR_GUNS[id].ammo??WAR_AMMO,60)],size:2,getItem(i){return this.slots[i]?.clone()},setItem(i,v){this.slots[i]=v?.clone();}};
 let rayHits=[];
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,getBlockFromRay:()=>({block:{location:{x:0,y:80,z:9}},faceLocation:{x:.5,y:.5,z:0}}),getEntitiesFromRay:()=>rayHits,spawnParticle:(...a)=>particles.push(a),playSound:(...a)=>sounds.push(a)};
 const properties={};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isSneaking:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=>GameMode.Survival,getComponent:k=>k==='minecraft:inventory'?{container:c}:undefined,getHeadLocation:()=>({x:0,y:81.6,z:0}),getViewDirection:()=>({x:0,y:0,z:1}),playSound:()=>{},playAnimation:()=>{},
  getProperty:k=>properties[k],setProperty:(k,v)=>{properties[k]=v;writes.push([k,v]);},runCommand:x=>commands.push(x)};
 const guns=setupWarFirearms({system,unlocked:()=>true,tier:()=>4,state:()=>state,players:()=>[p],notice:()=>{}});
 const advance=t=>{system.currentTick=t;for(const x of timers.splice(0))if(x[0]<=t)x[1]();else timers.push(x);guns.tick();};
 return {system,c,d,p,guns,particles,sounds,commands,writes,properties,advance,setTargets:x=>rayHits=x,anim:()=>properties[GUN_ANIM_PROPERTY]};
}

test('the player entity syncs the gun rig state and modification bits to clients',()=>{
 const player=json(`${BP}/entities/player.json`)['minecraft:entity'];
 assert.equal(player.description.identifier,'minecraft:player');
 const anim=player.description.properties[GUN_ANIM_PROPERTY],mods=player.description.properties[GUN_MODS_PROPERTY];
 assert.equal(anim.client_sync,true);assert.equal(mods.client_sync,true);
 assert.ok(Object.values(GUN_ANIM).every(v=>v>=anim.range[0]&&v<=anim.range[1]));
 assert.equal(gunModsMask({optic:1,stabilizer:1,magazine:1,cycle:1,efficiency:1,rank:5}),63);assert.ok(mods.range[1]>=63);
 // Vanilla behavior is preserved from the official sample.
 for(const k of ['minecraft:player.exhaustion','minecraft:player.experience','minecraft:player.level','minecraft:player.saturation','minecraft:breathable','minecraft:physics'])assert.ok(player.components[k],k);
});

test('each attachable drives its parts from the synced state through one controller and render controller',()=>{
 const ctrl=json(`${RP}/animation_controllers/war_gun_parts.animation_controllers.json`).animation_controllers['controller.animation.hakkai.war_gun_parts'];
 const anims=json(`${RP}/animations/war_gun_parts.animation.json`).animations;
 const rc=json(`${RP}/render_controllers/war_gun.render_controllers.json`).render_controllers['controller.render.hakkai.war_gun'];
 const states={idle:0,fire_a:1,fire_b:2,reload_out:3,reload_in:4,reload_rack:5,empty:6};
 assert.deepEqual(Object.values(states),[GUN_ANIM.idle,GUN_ANIM.fireA,GUN_ANIM.fireB,GUN_ANIM.out,GUN_ANIM.in,GUN_ANIM.rack,GUN_ANIM.empty]);
 for(const [state,value] of Object.entries(states)){
  for(const [other,v] of Object.entries(states))if(other!==state)assert.ok(ctrl.states[state].transitions.some(t=>t[other]===`(q.has_property('${GUN_ANIM_PROPERTY}') ? q.property('${GUN_ANIM_PROPERTY}') : 0) == ${v}`),`${state}->${other}`);
 }
 const vis=Object.assign({},...rc.part_visibility);
 // v7.2.3: every property read is guarded, so an owner without the property
 // never raises a Molang error that could stop the held pose (銃が頭に刺さる).
 const all=JSON.stringify([ctrl,rc]);assert.equal((all.match(/q\.property\(/g)||[]).length,(all.match(/q\.has_property\('hakkai:gun_(?:anim|mods)'\) \? q\.property\(/g)||[]).length);
 assert.equal(vis.left_hand,'c.is_first_person');
 for(const [bone,bit] of [['optic',1],['brake',2],['mag_ext',4],['cycle',8],['tape',16],['rank',32]])assert.match(vis[bone],new RegExp(`/ ${bit}\\), 2\\) == 1`));
 for(const [id,g] of Object.entries(WAR_GUNS)){
  const name=id.slice('hakkai:'.length),short=name.slice(4),a=json(`${RP}/attachables/${name}.json`)['minecraft:attachable'].description;
  assert.deepEqual(a.render_controllers,['controller.render.hakkai.war_gun']);
  assert.ok(a.scripts.animate.includes('parts'));assert.equal(a.animations.parts,'controller.animation.hakkai.war_gun_parts');
  const first=Math.round(g.reload*.25),last=Math.round(g.reload*.7);
  for(const state of Object.keys(states).filter(s=>s!=='idle')){
   const clip=anims[a.animations[state]];assert.ok(clip,`${id} ${state}`);assert.equal(clip.loop,'hold_on_last_frame');
   assert.equal(a.animations[state],`animation.hakkai.gun_part.${short}.${state}`);
  }
  assert.ok(Math.abs(anims[a.animations.reload_out].animation_length-first/20)<1e-6,id);
  assert.ok(Math.abs(anims[a.animations.reload_in].animation_length-(last-first)/20)<1e-6,id);
  assert.ok(Math.abs(anims[a.animations.reload_rack].animation_length-(g.reload-last)/20)<1e-6,id);
  // The magazine (or shell) and the hand move during reload; the flash pops on a shot.
  assert.ok(anims[a.animations.reload_in].bones.magazine,id);assert.ok(anims[a.animations.reload_in].bones.left_hand,id);
  assert.ok(anims[a.animations.fire_a].bones.muzzle_flash.scale,id);
  if(GUN_FX[id].mag)assert.ok(anims[a.animations.reload_out].bones.magazine.scale,`${id} magazine leaves the gun`);
 }
});

test('shots alternate the fire state and return to idle after the part animation',()=>{
 const f=fixture('hakkai:war_rifle',5),e={id:'z',typeId:'minecraft:zombie',isValid:true,getComponent:k=>k==='minecraft:type_family'?{hasTypeFamily:()=>true}:undefined,applyDamage:()=>true};
 f.setTargets([{entity:e,distance:5}]);
 assert.ok(f.guns.fire(f.p,'hakkai:war_rifle'));assert.equal(f.anim(),GUN_ANIM.fireA);
 f.advance(6);assert.ok(f.guns.fire(f.p,'hakkai:war_rifle'));assert.equal(f.anim(),GUN_ANIM.fireB);
 f.advance(6+GUN_FX['hakkai:war_rifle'].hold);assert.equal(f.anim(),GUN_ANIM.idle);
 const ids=f.particles.map(x=>x[0]);
 for(const id of ['hakkai:gun_muzzle_flash','hakkai:gun_smoke','hakkai:gun_tracer','hakkai:gun_hit'])assert.ok(ids.includes(id),id);
 assert.ok(f.sounds.some(x=>x[0]==='hakkai.gun.rifle_fire'));assert.ok(f.commands.some(x=>x.startsWith('camerashake add @s')));
 const tracer=f.particles.find(x=>x[0]==='hakkai:gun_tracer');assert.ok(tracer[2].values['variable.life']>0);assert.ok(Math.abs(Math.hypot(...Object.values(tracer[2].values['variable.dir']))-1)<1e-9);
});

test('a reload walks through remove, insert and chamber states and an interrupted reload resets the rig',()=>{
 for(const [id,g] of Object.entries(WAR_GUNS)){
  const f=fixture(id,0),first=Math.round(g.reload*.25),last=Math.round(g.reload*.7);
  f.guns.fire(f.p,id);assert.equal(f.anim(),GUN_ANIM.out,id);
  f.advance(first);assert.equal(f.anim(),GUN_ANIM.in,id);
  f.advance(last);assert.equal(f.anim(),GUN_ANIM.rack,id);
  f.advance(g.reload);f.advance(g.reload+5);assert.equal(f.anim(),GUN_ANIM.idle,id);
  const names=f.sounds.map(x=>x[0]);for(const n of GUN_FX[id].reload)assert.ok(names.includes(`hakkai.gun.${n}`),`${id} ${n}`);
  if(GUN_FX[id].mag)assert.ok(f.particles.some(x=>x[0]==='hakkai:gun_mag_drop'),id);
  const cancelled=fixture(id,0);cancelled.guns.fire(cancelled.p,id);cancelled.p.selectedSlotIndex=1;cancelled.advance(1);assert.equal(cancelled.anim(),GUN_ANIM.idle,id);
 }
 const dry=fixture();dry.c.slots[1]=undefined;dry.guns.fire(dry.p,'hakkai:war_pistol');assert.equal(dry.anim(),GUN_ANIM.empty);assert.ok(dry.sounds.some(x=>x[0]==='hakkai.gun.empty'));
});

test('installed modifications are shown on the held gun',()=>{
 const f=fixture('hakkai:war_sniper',3,{[GUN_MOD_KEYS.optic]:1,[GUN_MOD_KEYS.magazine]:1,[GUN_MOD_KEYS.rank]:2});
 f.advance(5);assert.equal(f.properties[GUN_MODS_PROPERTY],1|4|32);
});

test('cosmetic failures never break shooting',()=>{
 const f=fixture('hakkai:war_pistol',2);f.p.setProperty=()=>{throw Error('no property')};f.d.spawnParticle=()=>{throw Error('no particle')};f.d.playSound=()=>{throw Error('no sound')};f.p.runCommand=()=>{throw Error('no command')};
 assert.equal(f.guns.fire(f.p,'hakkai:war_pistol'),true);assert.equal(f.c.slots[0].getDynamicProperty(WAR_MAGAZINE),1);
 const fx=createGunEffects({});assert.equal(fx.fire({isValid:false},'hakkai:war_pistol'),false);assert.equal(gunFrame({getHeadLocation:()=>{throw Error('x')}}),undefined);
});

test('every effect, sound and texture referenced by the guns exists',()=>{
 const defs=json(`${RP}/sounds/sound_definitions.json`).sound_definitions;
 for(const fx of Object.values(GUN_FX)){
  for(const id of [fx.fire,...fx.reload.map(n=>`hakkai.gun.${n}`),...(fx.after??[]).map(x=>`hakkai.gun.${x[1]}`),'hakkai.gun.casing','hakkai.gun.empty']){
   assert.ok(defs[id],id);for(const s of defs[id].sounds)assert.ok(fs.existsSync(`${RP}/${s.name}.ogg`),s.name);
  }
 }
 const src=fs.readFileSync(`${BP}/scripts/war_gun_effects.js`,'utf8');
 for(const id of new Set([...src.matchAll(/'hakkai:(gun_[a-z_]+)'/g)].map(m=>m[1]).filter(x=>!['gun_anim','gun_mods'].includes(x)))){
  const p=json(`${RP}/particles/${id}.json`).particle_effect;assert.equal(p.description.identifier,`hakkai:${id}`);
  assert.ok(fs.existsSync(`${RP}/${p.description.basic_render_parameters.texture}.png`),id);
 }
});
