import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupWarDuelists,chooseDuelistPattern,duelistPatterns,DUELIST_PATTERNS,GENERAL_PATTERNS,inStrike,duelistDamage,DUELIST_ALLY_TAG,spawnDuelist} from '../Hakkai_v7.1.0/BehaviorPack/scripts/war_duelist.js';

function fixture({rank=0,arms=0,evading=false,parry=false,tags=[]}={}){
 const jobs=[],anims=[],hits=[],effects=[];
 const system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};
 const players=[],others=[];
 const d={id:'minecraft:overworld',getPlayers:()=>players,getEntities:()=>[...players,...others],getBlockFromRay:()=>undefined,spawnParticle(){},playSound(){},isChunkLoaded:()=>true,getBlock:()=>({isAir:true})};
 const e={id:'e',typeId:'hakkai:war_duelist',isValid:true,isOnGround:true,dimension:d,location:{x:0,y:64,z:0},nameTag:'',
  getProperty:k=>k==='hakkai:rank'?rank:arms,getComponent:()=>({currentValue:30,effectiveMax:34}),getViewDirection:()=>({x:1,y:0,z:0}),
  playAnimation:a=>anims.push(a),addEffect:(id,n)=>effects.push([id,n]),removeEffect(){},applyImpulse(){},hasTag:t=>tags.includes(t)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:2,y:64,z:0},getGameMode:()=>GameMode.Survival,getComponent:()=>({currentValue:20}),
  applyDamage:(n,o)=>{hits.push(['p',n,o.damagingEntity?.id]);return true;},applyKnockback(){},addEffect(){},onScreenDisplay:{setActionBar(){}}};
 players.push(p);
 const ctrl=setupWarDuelists({world:{},system,isEvading:()=>evading,tryParry:()=>parry,random:()=>0});
 ctrl.adopt(e);
 return {e,p,d,others,ctrl,anims,hits,effects,system,
  run(t){while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;},
  tick(t){this.run(t);ctrl.tick(t);}};
}
test('patterns differ per weapon and rank; generals gain command, five-hit and leap arts',()=>{
 const ids=new Set();for(const arms of [0,1,2,3,4])for(const p of DUELIST_PATTERNS[arms])ids.add(p.id);
 assert.ok(ids.size>=16);
 assert.ok(duelistPatterns(0,2).some(p=>p.id==='general_roar'));assert.ok(!duelistPatterns(0,0).some(p=>p.id==='sword_iai'));
 assert.equal(chooseDuelistPattern(2,0,8,{},0,0).id,'spear_meteor');
 assert.equal(chooseDuelistPattern(2,0,8,{spear_meteor:100},0,0),undefined,'cooldown');
 const rp=['action_arts','war_duelist','action_combat'].map(n=>fs.readFileSync(`Hakkai_v7.1.0/ResourcePack/animations/${n}.animation.json`,'utf8')).join('');
 for(const arms of [0,1,2,3,4])for(const p of [...DUELIST_PATTERNS[arms],...GENERAL_PATTERNS]){
  assert.ok(rp.includes(`animation.hakkai.${p.pose}"`),p.pose);for(const s of p.steps)if(s.anim)assert.ok(rp.includes(`animation.hakkai.${s.anim}"`),s.anim);
 }
 assert.equal(duelistDamage(2,{damage:2}),22);
 assert.ok(inStrike({shape:'arc',reach:3,cone:.4},{x:0,y:0,z:0},{x:1,z:0},{x:2,y:0,z:0}));
 assert.ok(!inStrike({shape:'arc',reach:3,cone:.4},{x:0,y:0,z:0},{x:1,z:0},{x:-2,y:0,z:0}));
 assert.ok(inStrike({shape:'ring',reach:3},{x:0,y:0,z:0},{x:1,z:0},{x:-2,y:0,z:0}));
});
test('a visible windup precedes the hit; dodging avoids it',()=>{
 const f=fixture();f.tick(20);
 assert.equal(f.anims[0],'animation.hakkai.duelist_windup_sweep');assert.deepEqual(f.hits,[]);
 f.run(29);assert.deepEqual(f.hits,[]);f.run(30);assert.deepEqual(f.hits,[['p',5,'e']]);
 const g=fixture({evading:true});g.tick(20);g.run(80);assert.deepEqual(g.hits,[]);
});
test('a strong hit during the windup interrupts; parry staggers; poise breaks',()=>{
 const f=fixture();f.tick(20);f.ctrl.onHurt({hurtEntity:f.e,damage:8});
 assert.equal(f.ctrl.state('e').mode,'stagger');f.run(60);assert.deepEqual(f.hits,[],'the canceled swing never lands');
 const g=fixture({parry:true});g.tick(20);g.run(30);assert.deepEqual(g.hits,[]);assert.equal(g.ctrl.state('e').mode,'stagger');
 const h=fixture({rank:1});h.ctrl.onHurt({hurtEntity:h.e,damage:20});h.ctrl.onHurt({hurtEntity:h.e,damage:60});assert.equal(h.ctrl.state('e').mode,'stagger');
});
test('only war duelists threaten villagers; wild ones duel players',()=>{
 for(const [tags,expected] of [[[],0],[[DUELIST_ALLY_TAG],1]]){
  const f=fixture({tags});f.p.location={x:30,y:64,z:0};
  const v={id:'v',typeId:'minecraft:villager_v2',isValid:true,dimension:f.d,location:{x:2,y:64,z:0},getComponent:()=>({currentValue:20}),applyDamage:()=>{f.hits.push(['v']);return true;}};
  f.others.push(v);f.tick(20);f.run(60);assert.equal(f.hits.length>0?1:0,expected);
 }
});
test('spawned duelists carry their weapon, rank event and name',()=>{
 const calls=[];const e={setProperty:(k,v)=>calls.push([k,v]),triggerEvent:x=>calls.push(x),addTag:x=>calls.push(x)};
 spawnDuelist({spawnEntity:()=>e},{x:0,y:0,z:0},{arms:3,rank:2,tags:['a']});
 assert.deepEqual(calls,[['hakkai:arms',3],'hakkai:become_general','a']);assert.equal(e.nameTag,'将軍・大槌');
 const bp=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/entities/war_duelist.json','utf8'));
 assert.equal(bp['minecraft:entity'].components['minecraft:attack'].damage,0,'script owns every hit');
 const rc=fs.readFileSync('Hakkai_v7.1.0/ResourcePack/render_controllers/war_duelist.render_controllers.json','utf8');
 for(const w of ['w_sword','w_axe','w_spear','w_hammer','w_fan'])assert.ok(rc.includes(w));
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/setupWarDuelists\(\{world,system,report,isEvading,tryParry:tryScriptParry,findFloor:safeNear\}\)/);
 assert.match(main,/warDuelists\?\.onHurt/);assert.match(main,/warDuelists\?\.wander\(p,t\)/);
});
