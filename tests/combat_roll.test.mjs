import assert from 'node:assert/strict';
import {setupCombatRoll} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_roll.js';
import {EntityDamageCause as Cause,GameMode} from '@minecraft/server';
function fixture(onStart=()=>{}){
 const moves=[],animations=[],particles=[],notes=[],checks=[];let input={x:0,y:0};
 const d={id:'realm',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),spawnParticle:(...v)=>particles.push(v)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isSneaking:true,isSwimming:false,isGliding:false,isFlying:false,isOnGround:true,
  dimension:d,location:{x:.5,y:80,z:.5},getGameMode:()=>GameMode.Survival,getComponent:()=>undefined,
  inputPermissions:{isPermissionCategoryEnabled:()=>true},inputInfo:{getMovementVector:()=>input},getViewDirection:()=>({x:1,y:.9,z:0}),
  clearVelocity:()=>{},tryTeleport(pos,opts){assert.equal(opts.checkForBlocks,true);moves.push({...pos});this.location={...pos};return true;},
  playAnimation:(...v)=>animations.push(v),playSound:()=>{}};
 const s={s:50,busy:false,menu:false},ctrl=setupCombatRoll({onStart,notice:(...v)=>notes.push(v),safe:(dim,pos)=>{checks.push(pos);return true;}});
 return {p,s,d,ctrl,moves,animations,particles,notes,checks,set:(x,y)=>input={x,y}};
}
function tap(f,t){f.set(0,1);f.ctrl.tick(f.p,f.s,t);f.set(0,0);f.ctrl.tick(f.p,f.s,t+1);f.set(0,1);f.ctrl.tick(f.p,f.s,t+2);}
{
 const f=fixture();tap(f,10);assert.equal(f.s.s,40);assert.ok(Math.abs(f.p.location.x-1.25)<1e-8);
 assert.equal(f.animations[0][0],'animation.hakkai.dodge_roll');assert.equal(f.particles.length,8);
 for(const cause of [Cause.entityAttack,Cause.projectile,Cause.entityExplosion,Cause.magic,Cause.sonicBoom])assert.equal(f.ctrl.blocks(f.p,{cause},12),true);
 assert.equal(f.ctrl.blocks(f.p,{cause:Cause.fall},12),false);assert.equal(f.ctrl.blocks(f.p,{cause:Cause.entityAttack},22),false);
 for(let t=13;t<=21;t++)f.ctrl.tick(f.p,f.s,t);
 assert.ok(Math.abs(f.p.location.x-3.5)<1e-8,'3 checked blocks on clear ground');
 f.ctrl.tick(f.p,f.s,22);assert.equal(f.moves.length,4,'held input never repeats');
}
{
 const f=fixture();tap(f,0);f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);assert.equal(f.s.s,40,'retry during cooldown is free');assert.equal(f.animations.length,1);assert.equal(f.ctrl.evading(f.p,12),false,'blocked retry did not extend immunity');
 f.set(0,0);f.ctrl.tick(f.p,f.s,7);tap(f,10);assert.equal(f.s.s,30,'at exactly ten ticks a new roll can start');assert.equal(f.animations.length,2);
}
{
 const f=fixture();f.set(0,1);f.ctrl.tick(f.p,f.s,0);f.set(0,0);f.ctrl.tick(f.p,f.s,1);f.set(0,1);f.ctrl.tick(f.p,f.s,15);
 assert.equal(f.moves.length,0,'double tap window expires');
}
for(const prepare of [f=>f.s.s=9,f=>f.p.getViewDirection=()=>({x:0,z:0})]){
 const f=fixture();prepare(f);const before=f.s.s;tap(f,0);assert.equal(f.s.s,before);assert.equal(f.ctrl.evading(f.p,2),false,'failed roll grants no immunity');
}
for(const prepare of [f=>f.d.isChunkLoaded=()=>false,f=>f.p.tryTeleport=()=>false,f=>f.p.clearVelocity=()=>{throw Error()}]){
 const f=fixture();prepare(f);tap(f,0);assert.equal(f.s.s,40);assert.equal(f.ctrl.evading(f.p,2),true,'blocked movement still activates in place');
}
for(const prepare of [f=>f.p.isSneaking=false,f=>f.p.isSwimming=true,f=>f.p.isGliding=true,f=>f.p.isFlying=true,f=>f.p.getComponent=()=>({}),f=>f.p.getGameMode=()=>GameMode.Spectator,f=>f.s.menu=true,f=>f.s.busy=true,f=>f.p.inputInfo.getMovementVector=()=>{throw Error()},f=>f.p.inputPermissions.isPermissionCategoryEnabled=()=>false]){
 const f=fixture();prepare(f);tap(f,0);assert.equal(f.moves.length,0);assert.equal(f.s.s,50);
}
{
 const f=fixture();tap(f,0);const other={...f.p,id:'other'};assert.equal(f.ctrl.evading(other,2),false);f.p.dimension={...f.d,id:'another'};assert.equal(f.ctrl.evading(f.p,3),false);f.ctrl.clear(f.p.id);
}
{
 const f=fixture();f.p.getGameMode=()=>GameMode.Creative;f.s.s=0;tap(f,0);assert.equal(f.moves.length,1);assert.equal(f.s.s,0);assert.equal(f.ctrl.evading(f.p,2),true);
}
{
 const f=fixture();f.p.isOnGround=false;tap(f,0);assert.equal(f.s.s,50);assert.equal(f.moves.length,0);assert.equal(f.ctrl.evading(f.p,2),false,'air cannot start a roll');
 f.p.isOnGround=true;f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);assert.equal(f.s.s,40);assert.equal(f.ctrl.evading(f.p,6),true,'fresh grounded double tap works after landing');
}
{
 const f=fixture();f.set(0,1);f.ctrl.tick(f.p,f.s,0);f.set(0,0);f.ctrl.tick(f.p,f.s,1);f.p.isOnGround=false;f.set(0,1);f.ctrl.tick(f.p,f.s,2);assert.equal(f.s.s,50,'leaving ground before second tap cancels activation');
}
{
 const f=fixture();tap(f,0);const before=f.p.location.x;f.p.isOnGround=false;f.ctrl.tick(f.p,f.s,3);assert.ok(f.p.location.x>before,'already-started movement is not cancelled by a transient ground flag');
}
{
 const a=fixture(),b=fixture();b.p.id='b';b.ctrl=a.ctrl;tap(a,0);tap(b,3);
 assert.equal(a.s.s,40);assert.equal(b.s.s,40);assert.equal(b.ctrl.evading(b.p,5),true,'cooldown is per-player');
 b.set(0,0);b.ctrl.tick(b.p,b.s,6);tap(b,7);assert.equal(b.s.s,40,'second player has their own cooldown');
}
{
 const f=fixture();f.s.s=9;tap(f,0);f.s.s=20;f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);
 assert.equal(f.s.s,10,'failed insufficient-stamina attempt starts no cooldown');
}
{
 const f=fixture();f.p.getGameMode=()=>GameMode.Creative;tap(f,0);f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);
 assert.equal(f.animations.length,1,'creative also observes cooldown');assert.equal(f.s.s,50);
}
{
 const f=fixture();f.p.tryTeleport=()=>false;tap(f,0);f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);
 assert.equal(f.s.s,40);assert.equal(f.animations.length,1,'stationary roll starts cooldown too');
 f.set(0,0);f.ctrl.tick(f.p,f.s,7);tap(f,10);assert.equal(f.s.s,30);assert.equal(f.animations.length,2);
}
{
 const f=fixture();tap(f,0);f.ctrl.clear(f.p.id);f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);
 assert.equal(f.s.s,30,'explicit session cleanup clears local cooldown');
}
// Ground dodges can now be deliberately aimed in every horizontal direction.
for(const [x,y,expectedX,expectedZ] of [[0,-1,-1,0],[-1,0,0,-1],[1,0,0,1],[0,1,1,0]]){
 const f=fixture();f.set(x,y);f.ctrl.tick(f.p,f.s,0);f.set(0,0);f.ctrl.tick(f.p,f.s,1);f.set(x,y);f.ctrl.tick(f.p,f.s,2);
 assert.equal(f.s.s,40);assert.ok(Math.abs(f.p.location.x-(.5+expectedX*.75))<1e-8);assert.ok(Math.abs(f.p.location.z-(.5+expectedZ*.75))<1e-8);
}
{
 const f=fixture();f.set(0,1);f.ctrl.tick(f.p,f.s,0);f.set(0,0);f.ctrl.tick(f.p,f.s,1);f.set(0,-1);f.ctrl.tick(f.p,f.s,2);
 assert.equal(f.s.s,50,'reversing between taps must not trigger a dodge');
 f.set(0,0);f.ctrl.tick(f.p,f.s,3);f.set(0,-1);f.ctrl.tick(f.p,f.s,4);assert.equal(f.s.s,40,'new matching double tap works');
}
{
 const f=fixture();tap(f,0);
 assert.equal(f.ctrl.consumeCounter(f.p,1),false,'an earlier swing cannot use a later roll');
 assert.equal(f.ctrl.consumeCounter(f.p,3),true);assert.equal(f.ctrl.consumeCounter(f.p,4),false,'only one counter per roll');
}
{
 const f=fixture();tap(f,0);assert.equal(f.ctrl.consumeCounter(f.p,32),false,'counter expires at 30 ticks after activation');
}
{
 const f=fixture();tap(f,0);f.p.dimension={...f.d,id:'other'};assert.equal(f.ctrl.consumeCounter(f.p,3),false,'dimension change cannot spend a counter');
}
console.log('Roll: four directions, checked 3-block target, stamina, attack immunity and one counter opportunity (mocked)');
{
 const f=fixture();tap(f,0);f.p.isSneaking=false;
 for(let t=3;t<=11;t++)f.ctrl.tick(f.p,f.s,t);
 assert.ok(Math.abs(f.p.location.x-3.5)<1e-8,'releasing sneak after activation does not truncate movement');
}
{
 const f=fixture();tap(f,0);f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,5);
 assert.equal(f.s.s,30,'a new roll is permitted five ticks after activation');
}

{
 const f=fixture();f.set(.45,.5);f.ctrl.tick(f.p,f.s,0);f.set(0,0);f.ctrl.tick(f.p,f.s,1);f.set(.45,.5);f.ctrl.tick(f.p,f.s,14);
 assert.equal(f.s.s,40,'diagonal moderate input and 14-tick tap accepted');
}
{
 const f=fixture();f.p.getViewDirection=()=>({x:0,y:1,z:0});f.p.getRotation=()=>({x:-90,y:0});tap(f,0);
 assert.equal(f.s.s,40);assert.ok(f.p.location.z>.5,'vertical view falls back to yaw');
}

{let starts=0;const f=fixture(()=>starts++);f.s.s=9;tap(f,0);assert.equal(starts,0);f.s.s=20;f.set(0,0);f.ctrl.tick(f.p,f.s,3);tap(f,4);assert.equal(starts,1);}
