// Real animation dispatch and combat modules with mocked Bedrock state only.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {weaponMotionId} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_motion.js';
import {bowMotionProfile} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_bow_motions.js';
import {staffShieldMotionProfile} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_staff_shield_motions.js';
import {rangedAirStyle} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ranged_air_styles.js';
import {setupAirStrike} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_air_strike.js';
import {setupWeaponTrace} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupBowTrail} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_bow_trail.js';
const weapons=catalog.filter(g=>['弓','杖','盾'].includes(g.kind)),bows=weapons.filter(g=>g.kind==='弓');
const clips=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/ranged_air_series.animation.json','utf8')).animations;
function fixture(g){
 const anim=[],hits=[],jobs=[],particles=[],s={s:50,useTick:-100},system={currentTick:0,runTimeout:(fn,n)=>jobs.push({fn,at:system.currentTick+n})};let held=`hakkai:${g.id}`,velocity=-.2,block=false,loaded=true,friend=false;
 const d={id:'world',spawnParticle:(id)=>particles.push(id),isChunkLoaded:()=>loaded,getBlockFromRay:()=>block?{block:{location:{x:1,y:81,z:0}},faceLocation:{x:0,y:0,z:0}}:undefined};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,isSwimming:false,isFlying:false,isGliding:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getVelocity:()=>({x:0,y:velocity,z:0}),getGameMode:()=> 'survival',getComponent:()=>undefined,playAnimation:id=>anim.push(id),playSound(){}};
 const target={id:'enemy',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:1,y:80,z:0},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push(n),true),applyKnockback(){},addEffect(){}};
 const cow={...target,id:'cow',typeId:'minecraft:cow',getComponent:()=>({hasTypeFamily:()=>false}),applyDamage:()=>assert.fail('friendly damaged')};
 d.getEntities=()=>[target];d.getEntitiesFromRay=()=>friend?[{entity:cow,distance:.5},{entity:target,distance:1}]:g.kind==='杖'?[{entity:target,distance:1}]:[];
 const selected=()=>({typeId:held}),gear=new Map([[held,g]]),air=setupAirStrike({notice(){},visibleFrom:()=>!block});
 const trace=setupWeaponTrace({system,gear,selected,state:()=>s,visibleFrom:()=>!block,airAttack:(p,s,g,t)=>air.beginSwing(p,s,g,t)});
 const trail=setupBowTrail({system,gear,selected,state:()=>s,airAttack:(p,s,g,t,options)=>air.beginSwing(p,s,g,t,options)});
 const arrow={typeId:'minecraft:arrow',isValid:true,dimension:d,location:{x:1,y:81,z:0},getVelocity:()=>({x:1,y:0,z:0}),getComponent:()=>({owner:p}),applyDamage:()=>assert.fail('arrow damage'),applyImpulse:()=>assert.fail('arrow steering')};
 const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
 return {anim,hits,jobs,particles,s,system,d,p,target,air,trace,trail,arrow,advance,swap:()=>held='minecraft:stick',setVelocity:v=>velocity=v,setBlock:v=>block=v,setLoaded:v=>loaded=v,setFriend:v=>friend=v};
}
test('all 36 weapons resolve to 15 distinct hand-posed airborne series, matching the four-tick trace',()=>{
 assert.equal(weapons.length,36);assert.equal(Object.keys(clips).length,15);const ids=new Set(),poses=new Set();
 for(const g of weapons){const profile=g.kind==='弓'?bowMotionProfile(g):staffShieldMotionProfile(g),id=weaponMotionId(g,'air'),a=clips[id];assert.ok(profile&&a,g.id);ids.add(id);poses.add(JSON.stringify(a.bones));
  assert.equal(a.loop,false);assert.ok(a.animation_length>.2&&a.animation_length<=1);for(const bone of Object.values(a.bones)){assert.deepEqual(bone.rotation['0.0'],[0,0,0]);assert.ok(Object.keys(bone.rotation).some(t=>Number(t)===.2));assert.deepEqual(Object.entries(bone.rotation).find(([t])=>Number(t)===a.animation_length)?.[1],[0,0,0]);}
  if(g.prev)assert.equal(id,weaponMotionId(weapons.find(x=>x.id===g.prev),'air'));
 }
 assert.equal(ids.size,15);assert.equal(poses.size,15);assert.equal(weaponMotionId({kind:'弓'},'air'),undefined);
});
test('all ranged and shield falling swings retain the air pose, cost and hit timing',()=>{
 for(const g of weapons){const f=fixture(g),id=`hakkai:${g.id}`;f.air.tick(f.p,1);f.p.isOnGround=false;f.system.currentTick=10;
  assert.equal(f.trace.swing({player:f.p,heldItemStack:{typeId:id},swingSource:'Attack'}),true,g.id);assert.deepEqual(f.anim,[weaponMotionId(g,'air')],g.id);assert.equal(f.s.s,41,g.id);f.advance(13);assert.equal(f.hits.length,0);f.advance(14);assert.deepEqual(f.hits,[g.damage+rangedAirStyle(g).bonus],g.id);
  f.system.currentTick=30;assert.equal(f.trace.swing({player:f.p,heldItemStack:{typeId:id},swingSource:'Attack'}),true);assert.equal(f.s.s,41,'only once before landing');assert.equal(f.anim.at(-1),weaponMotionId(g,'attack',1));
  f.p.isOnGround=true;f.air.tick(f.p,35);f.p.isOnGround=false;f.system.currentTick=40;assert.equal(f.trace.swing({player:f.p,heldItemStack:{typeId:id},swingSource:'Attack'}),true);assert.equal(f.s.s,32);assert.equal(f.anim.at(-1),weaponMotionId(g,'air'));
 }
});
test('falling ranged actions still stop at allies, walls, unloaded paths and equipment changes',()=>{
 for(const g of weapons)for(const mode of ['friend','wall','unloaded','swap']){const f=fixture(g),id=`hakkai:${g.id}`;f.air.tick(f.p,0);f.p.isOnGround=false;f.system.currentTick=10;assert.equal(f.trace.swing({player:f.p,heldItemStack:{typeId:id},swingSource:'Attack'}),true);if(mode==='friend')f.setFriend(true);if(mode==='wall')f.setBlock(true);if(mode==='unloaded')f.setLoaded(false);if(mode==='swap')f.swap();f.advance(20);assert.deepEqual(f.hits,[],g.id+'/'+mode);assert.equal(f.s.s,41);}
});
test('air eligibility keeps the existing falling, stamina, ground reset and mode rules',()=>{
 const g=weapons[0];for(const mode of ['jumping','low','sneak','swim','fly','glide','mounted','busy','menu','spectator','joined_air']){const f=fixture(g);if(mode!=='joined_air')f.air.tick(f.p,0);f.p.isOnGround=false;
  if(mode==='jumping')f.setVelocity(.2);if(mode==='low')f.s.s=8;if(mode==='sneak')f.p.isSneaking=true;if(mode==='swim')f.p.isSwimming=true;if(mode==='fly')f.p.isFlying=true;if(mode==='glide')f.p.isGliding=true;if(mode==='mounted')f.p.getComponent=()=>({});if(mode==='busy')f.s.busy=true;if(mode==='menu')f.s.menu=true;if(mode==='spectator')f.p.getGameMode=()=> 'spectator';
  assert.equal(f.air.beginSwing(f.p,f.s,g,10),false,mode);assert.equal(f.s.s,mode==='low'?8:50);assert.deepEqual(f.anim,[]);
 }
 const f=fixture(g);f.air.tick(f.p,0);f.p.isOnGround=false;f.s.s=0;f.p.getGameMode=()=> 'creative';assert.equal(f.air.beginSwing(f.p,f.s,g,10),true);assert.equal(f.s.s,0);assert.equal(f.anim[0],weaponMotionId(g,'air'));
});
test('bow projectile observation keeps the air pose, native arrow physics, and recent paid action priority',()=>{
 for(const g of bows)for(const mode of ['air','recent','ground','swap','low']){const f=fixture(g);f.system.currentTick=10;f.air.tick(f.p,10);if(mode!=='ground')f.p.isOnGround=false;if(mode==='recent'){f.s.useTick=10;f.anim.push(weaponMotionId(g,'ultimate'));}if(mode==='low')f.s.s=8;f.trail.spawned(f.arrow);if(mode==='swap')f.swap();f.advance(11);
  const expected=mode==='air'?weaponMotionId(g,'air'):mode==='recent'?weaponMotionId(g,'ultimate'):mode==='swap'?undefined:weaponMotionId(g,'shot');assert.equal(f.anim.at(-1),expected,g.id+'/'+mode);assert.equal(f.anim.length,mode==='swap'?0:1);assert.equal(f.s.s,mode==='air'||mode==='recent'?41:mode==='low'?8:50);assert.deepEqual(f.hits,[]);if(mode!=='swap')assert.ok(f.particles.includes('hakkai:wind_trace'));f.arrow.isValid=false;f.advance(12);
 }
});
