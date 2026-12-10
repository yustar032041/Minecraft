import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {setupCombatRoll,JUST_DODGE} from '../addons/hakkai/BehaviorPack/scripts/combat_roll.js';
import {EntityDamageCause as Cause,GameMode} from '@minecraft/server';
function fixture(){
 let input=0;const notices=[],deferred=[],effects=[],sounds=[];
 const dim={id:'realm',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),spawnParticle:()=>{}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isSneaking:true,isOnGround:true,dimension:dim,location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,getComponent:()=>undefined,inputPermissions:{isPermissionCategoryEnabled:()=>true},inputInfo:{getMovementVector:()=>({x:0,y:input})},getVelocity:()=>({x:0,z:0}),getViewDirection:()=>({x:1,z:0}),clearVelocity:()=>{},tryTeleport:()=>true,playSound:(...a)=>sounds.push(a),playAnimation:()=>{}};
 const s={s:50};
 const roll=setupCombatRoll({notice:(_p,m)=>notices.push(m),safe:()=>true,defer:fn=>deferred.push(fn),state:()=>s});
 const start=t=>{input=1;roll.tick(p,s,t);input=0;roll.tick(p,s,t+1);input=1;roll.tick(p,s,t+2);input=0;roll.tick(p,s,t+3);};
 const enemy={id:'z',isValid:true,addEffect:(...a)=>effects.push(a)};
 const hit=(t,source={cause:Cause.entityAttack,damagingEntity:enemy})=>roll.blocks(p,source,t);
 return {p,s,roll,start,hit,notices,deferred,effects,sounds,enemy,flush:()=>deferred.splice(0).forEach(fn=>fn())};
}
test('a hit absorbed at the start of a roll is a just dodge with deferred rewards',()=>{
 const f=fixture();f.start(0);assert.equal(f.s.s,32);
 assert.equal(f.hit(2+JUST_DODGE.window),true);
 assert.equal(f.effects.length,0,'no world effects inside the before-event');assert.equal(f.deferred.length,1);
 f.flush();assert.equal(f.s.s,50,'stamina refunded');assert.equal(f.effects[0][0],'slowness');assert.ok(f.notices.some(m=>m.includes('ジャスト回避')));
 assert.equal(f.roll.counterScale(f.p,10),JUST_DODGE.scale);assert.equal(f.roll.hasCounter(f.p,2+JUST_DODGE.counter),true,'extended counter window');
 assert.equal(f.hit(8),true);assert.equal(f.deferred.length,0,'one just dodge per roll');
 assert.equal(f.roll.consumeCounter(f.p,12),true);assert.equal(f.roll.counterScale(f.p,13),1,'the doubled counter is spent with the counter');
});
test('late, environmental or attacker-less hits are ordinary dodges',()=>{
 const late=fixture();late.start(0);assert.equal(late.hit(2+JUST_DODGE.window+1),true);assert.equal(late.deferred.length,0);assert.equal(late.roll.counterScale(late.p,9),1);
 const fall=fixture();fall.start(0);assert.equal(fall.hit(3,{cause:Cause.fall}),false);assert.equal(fall.deferred.length,0);
 const none=fixture();none.start(0);assert.equal(none.hit(3,{cause:Cause.magic}),true);assert.equal(none.deferred.length,0);
 const idle=fixture();assert.equal(idle.hit(3),false);
});
test('a failing reward never changes the dodge and wiring scales both counter paths',()=>{
 const f=fixture();f.start(0);f.p.playSound=()=>{throw Error('x')};f.enemy.addEffect=()=>{throw Error('y')};
 assert.equal(f.hit(3),true);assert.doesNotThrow(()=>f.flush());
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.ok(main.includes('onStart:p=>handTiming?.clear(p.id),defer:fn=>system.run(fn),state}));'));
 assert.equal((main.match(/counterScale:\(p,t\)=>combatRoll\?\.counterScale\?\.\(p,t\)\?\?1/g)??[]).length,2);
 for(const file of ['combat_weapon_trace.js','combat_action.js'])assert.match(fs.readFileSync(`addons/hakkai/BehaviorPack/scripts/${file}`,'utf8'),/\(6\+rank\*2\)\*scale/);
});
