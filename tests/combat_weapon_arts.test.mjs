import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupActionCombat} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_action.js';
import {ARTS,ART_SLOTS,artCooldown,chooseArtSlot,artCooldownText,artGuideLines} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_arts.js';
import {GameMode} from '@minecraft/server';
import fs from 'node:fs';

function fixture(kind='剣',rank=1){
 const hits=[],animations=[],impulses=[],jobs=[],knocks=[],notices=[];
 const system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};
 const d={id:'d',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),getEntitiesFromRay:()=>[],spawnParticle(){}};
 let vy=0;
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSprinting:false,isSneaking:false,dimension:d,location:{x:.5,y:80,z:.5},selectedSlotIndex:0,
  getGameMode:()=>GameMode.Survival,getComponent:()=>undefined,getVelocity:()=>({x:0,y:vy,z:0}),getHeadLocation(){return {...this.location,y:this.location.y+1};},getViewDirection:()=>({x:1,y:0,z:0}),inputInfo:{getMovementVector:()=>({x:0,y:0})},playSound(){},playAnimation:id=>animations.push(id),applyImpulse:v=>impulses.push(v)};
 const front={id:'front',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:2.5,y:80,z:.5},getHeadLocation(){return {...this.location,y:this.location.y+1};},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push(n),true),applyKnockback:(h,v)=>knocks.push(v),getEffect:()=>undefined,addEffect(){}};
 d.getEntities=()=>[front];
 const g={id:'gear_008',kind,rank},s={s:100,m:100},item='hakkai:gear_008';
 const ctrl=setupActionCombat({system,gear:new Map([[item,g]]),selected:()=>({typeId:item}),state:()=>s,enabled:()=>true,visibleFrom:()=>true,notice:(pl,text)=>notices.push(text)});
 ctrl.tick(p);
 return {p,s,ctrl,hits,animations,impulses,knocks,notices,setVy:v=>vy=v,
  swing:()=>ctrl.swing({player:p,heldItemStack:{typeId:item},swingSource:'Attack'}),
  advance(t){while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;}};
}
test('every action weapon class has three input arts, each with a distinct follow-up',()=>{
 for(const kind of ['剣','斧','槍','ハンマー','扇']){
  const names=new Set();
  for(const slot of ART_SLOTS){const a=ARTS[kind][slot];assert.ok(a.name&&a.follow?.name,kind+slot);assert.ok(a.cooldown>=60&&a.cost>0);names.add(a.name);names.add(a.follow.name);
   const anim=fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/action_arts.animation.json','utf8')+fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/action_combat.animation.json','utf8');
   for(const m of [a,a.follow])assert.ok(anim.includes(`animation.hakkai.${m.handAnimation}"`),m.handAnimation);}
  assert.equal(names.size,6,kind);
 }
 assert.ok(artGuideLines().length>=20);
});
test('input state chooses dash, guard and rising arts; falling strikes stay aerial',()=>{
 assert.equal(chooseArtSlot({onGround:true,sprinting:true}),'dash');
 assert.equal(chooseArtSlot({onGround:true,sneaking:true}),'low');
 assert.equal(chooseArtSlot({onGround:false,velocityY:.3}),'rise');
 assert.equal(chooseArtSlot({onGround:false,velocityY:-.3}),undefined);
 assert.equal(chooseArtSlot({onGround:true}),undefined);
 assert.equal(chooseArtSlot({onGround:false,velocityY:.3,aerial:true}),undefined);
});
test('dash art has its own cost, animation, cooldown and a timed follow-up',()=>{
 const f=fixture();f.p.isSprinting=true;
 assert.equal(f.swing(),true);assert.equal(f.s.s,90);assert.equal(f.animations.at(-1),'animation.hakkai.art_dash_thrust');
 assert.ok(f.notices.some(x=>x.includes('疾風突き')));assert.ok(f.impulses.length===1&&f.impulses[0].x>.7,'dash step');
 f.advance(16);assert.ok(f.hits.length>=1);
 assert.match(f.ctrl.prompt(f.p,16),/派生「返し十字」/);
 f.p.isSprinting=false;assert.equal(f.swing(),true);assert.equal(f.animations.at(-1),'animation.hakkai.art_follow_x');
 f.advance(40);f.p.isSprinting=true;assert.equal(f.swing(),true);
 assert.notEqual(f.animations.at(-1),'animation.hakkai.art_dash_thrust','cooldown falls back to the normal combo');
 assert.match(artCooldownText(f.ctrl.artStatus(f.p),40),/突進技/);
 f.advance(80);f.p.isSprinting=true;assert.equal(f.swing(),true);assert.equal(f.animations.at(-1),'animation.hakkai.art_dash_thrust','ready again after 60 ticks');
});
test('guard art and rising art; rising launches the target once per jump',()=>{
 const f=fixture('ハンマー',3);f.p.isSneaking=true;
 assert.equal(f.swing(),true);assert.equal(f.animations.at(-1),'animation.hakkai.art_overhead');assert.equal(f.s.s,85);
 f.advance(60);assert.ok(f.hits.length>=1);
 const r=fixture('剣');r.p.isOnGround=false;r.setVy(.35);
 assert.equal(r.swing(),true);assert.equal(r.animations.at(-1),'animation.hakkai.art_rising');
 r.advance(20);assert.ok(r.knocks.some(v=>v>=.5),'lift');
 r.advance(40);assert.equal(r.swing(),true);assert.notEqual(r.animations.at(-1),'animation.hakkai.art_rising','no second rise before landing');
 assert.equal(artCooldown({kind:'ハンマー',rank:3},'low'),112);
});
