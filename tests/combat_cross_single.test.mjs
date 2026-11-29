import {test} from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {authoredMove} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_movesets.js';
import {setupActionCombat} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_action.js';
test('a one-pulse cross covers both mirrored sectors without double hitting their overlap',()=>{
 const g=catalog.find(x=>x.id==='gear_133'),move=authoredMove(g,2);assert.equal(move.shape,'cross');assert.equal((move.pulses??[0]).length,1);
 const jobs=[],hits=[],particles=[],sys={currentTick:0,runTimeout:(f,n)=>jobs.push({at:sys.currentTick+n,f})},d={id:'d',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle:(_id,pos)=>particles.push(pos)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:()=>undefined,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),playAnimation(){},playSound(){}};
 const enemy=(id,x,z)=>({id,typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation:()=>({x,y:81,z}),getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>(hits.push(id),true)});
 const targets=[enemy('left',.6,-2.5),enemy('right',.6,2.5),enemy('middle',2,0)];d.getEntities=()=>targets;
 const state={s:100,m:100},item='hakkai:gear_133',ctrl=setupActionCombat({system:sys,gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>state,enabled:()=>true,visibleFrom:()=>true});
 const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();sys.currentTick=j.at;j.f();}sys.currentTick=t;};
 const event={player:p,heldItemStack:{typeId:item},swingSource:'Attack'};assert.ok(ctrl.swing(event));advance(authoredMove(g,1).recovery??13);hits.length=0;particles.length=0;assert.ok(ctrl.swing(event));advance(sys.currentTick+(move.windup??5));
 assert.deepEqual(new Set(hits),new Set(['left','right','middle']));assert.equal(hits.length,3,'overlapping sectors award only one hit');
 assert.ok(particles.some(x=>x.z<0)&&particles.some(x=>x.z>0),'both sectors are drawn');
});
