// Ordinary monsters stay dangerous against strong armor, and the later the
// realm, the stronger they are (hostile_pressure.js, v7.2.3 balance).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHostilePressure,REALM_DAMAGE,REALM_TOUGHNESS,pierceShare,raiseFor,MAX_RAISE,FIXED_DAMAGE} from '../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js';
import {REALM_MOB_MULTIPLIERS} from '../addons/hakkai/BehaviorPack/scripts/realm_balance.js';

const player=(dim='hakkai:realm_0')=>({id:'p',typeId:'minecraft:player',dimension:{id:dim}});
const mob=(typeId='hakkai:foe_0_0',dim='hakkai:realm_0')=>({id:'m',typeId,isValid:true,dimension:{id:dim}});
function setup(){let t=0;const hp=createHostilePressure({now:()=>t,isHostile:e=>e.typeId!=='minecraft:cow'});return {hp,step:(n=1)=>{t+=n;hp.tick();},at:()=>t};}

test('the later the realm, the stronger: damage and toughness grow every realm, scripted hits use the same curve',()=>{
 for(let r=1;r<8;r++){assert.ok(REALM_DAMAGE[r]>REALM_DAMAGE[r-1]);assert.ok(REALM_TOUGHNESS[r]>REALM_TOUGHNESS[r-1]);assert.ok(pierceShare(r)>=pierceShare(r-1));}
 assert.deepEqual([...REALM_MOB_MULTIPLIERS],[...REALM_DAMAGE]);
 // Native melee already grows by realm in the entity files; on top of it the
 // last realm hits about twice as hard as the first.
 assert.ok(REALM_DAMAGE[7]>=2&&REALM_DAMAGE[7]<=2.5);
 const {hp}=setup();
 const e={hurtEntity:player('hakkai:realm_7'),damageSource:{damagingEntity:mob('hakkai:foe_7_0','hakkai:realm_7')},damage:6};
 hp.beforePlayerHurt(e);assert.equal(e.damage,6*REALM_DAMAGE[7]);
 // A scripted mob_system hit is already scaled: not twice.
 const f={hurtEntity:player('hakkai:realm_7'),damageSource:{damagingEntity:mob('hakkai:foe_7_0','hakkai:realm_7')},damage:6};
 const s=setup();s.hp.markScripted(f.hurtEntity);s.hp.beforePlayerHurt(f);assert.equal(f.damage,6);
 // Players' hits on realm monsters: more effective health in later realms.
 const g={hurtEntity:mob('hakkai:foe_5_0','hakkai:realm_5'),damageSource:{damagingEntity:{typeId:'minecraft:player'}},damage:20};
 hp.beforeMobHurt(g);assert.equal(g.damage,20/REALM_TOUGHNESS[5]);
 const h={hurtEntity:mob('hakkai:guardian_3','hakkai:realm_5'),damageSource:{damagingEntity:{typeId:'minecraft:player'}},damage:20};
 hp.beforeMobHurt(h);assert.equal(h.damage,20,'bosses and guardians keep their own balance');
});

test('armor piercing: a player who takes no damage learns it, then a share of every hit gets through',()=>{
 const {hp,step}=setup();const p=player('minecraft:overworld');
 const hit=()=>{const e={hurtEntity:p,damageSource:{damagingEntity:mob('minecraft:zombie','minecraft:overworld')},damage:3};hp.beforePlayerHurt(e);return e;};
 // First hit: armor absorbs it all (no after event at all).
 let e=hit();assert.equal(e.damage,3);step(5);assert.equal(hp.ratio('p'),0);
 e=hit();assert.equal(e.damage,3*MAX_RAISE,'raised as far as allowed');
 // The raised hit lets 20% through: the ratio follows the real armor.
 hp.afterPlayerHurt(p,e.damage*.2);assert.ok(hp.ratio('p')>0);
 for(let i=0;i<12;i++){step(20);const x=hit();hp.afterPlayerHurt(p,x.damage*.2);}
 assert.ok(Math.abs(hp.ratio('p')-.2)<.02);
 e=hit();assert.ok(Math.abs(e.damage*hp.ratio('p')-3*pierceShare(-1))<.2,'about a quarter of the hit gets through');
 // Light armor (most of a hit gets through): nothing changes.
 assert.equal(raiseFor(.8,.25),1);assert.equal(raiseFor(0,.25),MAX_RAISE);
 // Peaceful animals and players are never raised.
 const c={hurtEntity:p,damageSource:{damagingEntity:mob('minecraft:cow','minecraft:overworld')},damage:3};hp.beforePlayerHurt(c);assert.equal(c.damage,3);
});

test('wiring: guards and shields cost stamina, regeneration pauses after spending, duelists hit harder',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/hostilePressure\.beforePlayerHurt\(e\)/);assert.match(main,/hostilePressure\.afterPlayerHurt\(e,damage\)/);assert.match(main,/hostilePressure\.beforeMobHurt\(e\)/);
 assert.match(main,/if\(guarded\)guardStaminaHit\(victim,rawDamage\)/);assert.match(main,/e\.cancel=true;try\{guardStaminaHit\(victim,e\.damage\)/);assert.match(main,/shieldHasStamina\(victim\)\)&&customShield\.blocks/);
 assert.match(main,/s\.regenAt=t\+30/);assert.match(main,/if\(shieldStance&&!poiseDown\)s\.s=Math\.max\(0,s\.s-2\)/);
 assert.match(fs.readFileSync('addons/hakkai/BehaviorPack/scripts/combat_roll.js','utf8'),/COST=18/);
 assert.match(fs.readFileSync('addons/hakkai/BehaviorPack/scripts/combat_guard.js','utf8'),/COST=4, INTERVAL=10/);
 const duelist=JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/entities/war_duelist.json','utf8'))['minecraft:entity'];
 assert.equal(duelist.components['minecraft:health'].max,50);assert.equal(duelist.component_groups['hakkai:rank_2']['minecraft:health'].max,240);
});

test('v7.2.5 fixed damage: whatever the armor does, part of every monster and boss hit reaches health',async()=>{
 const {damageFloor,FIXED_DAMAGE,BOSS_FIXED,BOSS_SHARE}=await import('../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js');
 assert.equal(damageFloor(3,-1),FIXED_DAMAGE.world);           // overworld zombie: at least 1
 assert.equal(damageFloor(0.5,-1),0.5,'never more than the hit itself');
 assert.equal(damageFloor(20,7),Math.round(20*pierceShare(7)*100)/100);
 assert.equal(damageFloor(4,7),FIXED_DAMAGE.realms[7]);
 assert.equal(damageFloor(40,3,true),40*BOSS_SHARE);assert.equal(damageFloor(5,3,true),BOSS_FIXED);
 for(let r=1;r<8;r++)assert.ok(FIXED_DAMAGE.realms[r]>=FIXED_DAMAGE.realms[r-1]);
 let t=0;const taken=[];const hp=createHostilePressure({now:()=>t,isHostile:e=>e.typeId!=='minecraft:cow',trueDamage:(p,n)=>taken.push(n)});
 // Fully absorbed by armor (no after event): the floor is applied on the next ticks.
 const e={hurtEntity:{...player('hakkai:realm_7'),isValid:true},damageSource:{damagingEntity:mob('hakkai:foe_7_0','hakkai:realm_7')},damage:10};
 hp.beforePlayerHurt(e);t+=3;hp.tick();
 assert.deepEqual(taken,[Math.round(10*REALM_DAMAGE[7]*pierceShare(7))]);
 // Armor let 1 through: only the missing part is added.
 taken.length=0;const f={hurtEntity:{...player('hakkai:realm_7'),isValid:true},damageSource:{damagingEntity:mob('hakkai:foe_7_0','hakkai:realm_7')},damage:10};
 hp.beforePlayerHurt(f);hp.afterPlayerHurt(f.hurtEntity,1);assert.deepEqual(taken,[Math.round(10*REALM_DAMAGE[7]*pierceShare(7)-1)]);
 // Enough got through: nothing added. Cancelled hits are ignored.
 taken.length=0;const g={hurtEntity:{...player(),isValid:true},damageSource:{damagingEntity:mob()},damage:10};hp.beforePlayerHurt(g);hp.afterPlayerHurt(g.hurtEntity,8);assert.deepEqual(taken,[]);
 const c={hurtEntity:{...player(),isValid:true},damageSource:{damagingEntity:mob()},damage:10,cancel:true};hp.beforePlayerHurt(c);t+=3;hp.tick();assert.deepEqual(taken,[]);
 // Bosses: same floor with the boss share; their hit itself is not scaled.
 const b={hurtEntity:{...player('hakkai:realm_2'),isValid:true},damageSource:{damagingEntity:mob('hakkai:time_warden','hakkai:realm_2')},damage:30};
 hp.beforePlayerHurt(b);assert.equal(b.damage,30);hp.afterPlayerHurt(b.hurtEntity,2);assert.deepEqual(taken,[10]);
});
test('v7.2.5 武人: duelists pierce armor far more than ordinary monsters, growing with rank',async()=>{
 const {damageFloor,DUELIST_PIERCE,DUELIST_FIXED,duelistRank}=await import('../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js');
 for(let r=0;r<3;r++){assert.ok(DUELIST_PIERCE[r]>pierceShare(7));if(r)assert.ok(DUELIST_PIERCE[r]>DUELIST_PIERCE[r-1]&&DUELIST_FIXED[r]>DUELIST_FIXED[r-1]);}
 const duel=rank=>({typeId:'hakkai:war_duelist',isValid:true,dimension:{id:'minecraft:overworld'},getProperty:k=>k==='hakkai:rank'?rank:undefined});
 assert.equal(duelistRank(duel(2)),2);assert.equal(duelistRank({typeId:'minecraft:zombie'}),-1);
 assert.equal(damageFloor(20,-1,false,2),20*DUELIST_PIERCE[2]);assert.equal(damageFloor(6,-1,false,1),DUELIST_FIXED[1]);
 let t=0;const taken=[];const hp=createHostilePressure({now:()=>t,isHostile:()=>true,trueDamage:(p,n)=>taken.push(n)});
 const e={hurtEntity:{id:'p',typeId:'minecraft:player',isValid:true,dimension:{id:'minecraft:overworld'}},damageSource:{damagingEntity:duel(2)},damage:20};
 hp.beforePlayerHurt(e);t+=3;hp.tick();assert.deepEqual(taken,[Math.round(20*DUELIST_PIERCE[2])]);
 assert.match(fs.readFileSync('addons/hakkai/BehaviorPack/scripts/war_duelist.js','utf8'),/const BASE=\[9,14,19\]/);
});
test('v7.2.11 最低固定ダメージ: the real health loss decides, not the reported damage',async()=>{
 const {FLOOR_CAUSES}=await import('../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js');
 let t=0;const taken=[],queue=[];
 const hpOf=new Map();
 const mk=(id,dim='minecraft:overworld',hp=20)=>{hpOf.set(id,hp);return {id,typeId:'minecraft:player',isValid:true,dimension:{id:dim}};};
 const hp=createHostilePressure({now:()=>t,isHostile:e=>e.typeId!=='minecraft:cow',health:p=>hpOf.get(p.id),later:(fn,n)=>queue.push([t+n,fn]),
  trueDamage:(p,n)=>{taken.push(n);hpOf.set(p.id,hpOf.get(p.id)-n);}});
 const run=()=>{t+=1;for(const q of queue.splice(0))q[1]();};
 // Full 八界風記 armor: the event reports 0.6, the game drops it, health does not move.
 // The old top-up (round(1 - 0.6) = 0) added nothing: no damage at all. Now 1 always lands.
 const p=mk('p');let e={hurtEntity:p,damageSource:{damagingEntity:mob('minecraft:zombie','minecraft:overworld'),cause:'entityAttack'},damage:3};
 hp.beforePlayerHurt(e);hp.afterPlayerHurt(p,.6);assert.deepEqual(taken,[]);run();
 assert.deepEqual(taken,[1]);assert.equal(hpOf.get('p'),19);
 // Realm 7: the floor follows the realm (pierce share of the scaled hit).
 const q=mk('q','hakkai:realm_7');t+=20;e={hurtEntity:q,damageSource:{damagingEntity:mob('hakkai:foe_7_0','hakkai:realm_7'),cause:'entityAttack'},damage:10};
 hp.beforePlayerHurt(e);hpOf.set('q',19);run();assert.equal(taken.at(-1),Math.round(10*REALM_DAMAGE[7]*pierceShare(7)-1));
 // Enough really got through: nothing more.
 taken.length=0;t+=20;e={hurtEntity:p,damageSource:{damagingEntity:mob(),cause:'entityAttack'},damage:10};hp.beforePlayerHurt(e);hpOf.set('p',10);run();assert.deepEqual(taken,[]);
 // Magic, explosions, sonic boom: only the floor, the hit itself is not scaled.
 assert.ok(FLOOR_CAUSES.has('magic')&&FLOOR_CAUSES.has('entityExplosion')&&FLOOR_CAUSES.has('sonicBoom')&&!FLOOR_CAUSES.has('fall'));
 t+=20;const r=mk('r','hakkai:realm_5');e={hurtEntity:r,damageSource:{damagingEntity:mob('hakkai:foe_5_0','hakkai:realm_5'),cause:'magic'},damage:8};
 hp.beforePlayerHurt(e,{scale:false});assert.equal(e.damage,8);run();assert.deepEqual(taken,[Math.round(Math.max(FIXED_DAMAGE.realms[5],8*pierceShare(5)))]);
 // A later handler (FUSHI totem) cancelled the hit: no floor. A dead player: no floor.
 taken.length=0;t+=20;const s=mk('s');e={hurtEntity:s,damageSource:{damagingEntity:mob()},damage:6};hp.beforePlayerHurt(e);hp.forget('s');run();assert.deepEqual(taken,[]);
 t+=20;e={hurtEntity:s,damageSource:{damagingEntity:mob()},damage:6};hp.beforePlayerHurt(e);hpOf.set('s',0);run();assert.deepEqual(taken,[]);
 // Two monsters in the same tick: one floor (the larger), not two.
 t+=20;const u=mk('u');for(const d of [3,9])hp.beforePlayerHurt({hurtEntity:u,damageSource:{damagingEntity:mob()},damage:d});run();
 assert.deepEqual(taken,[Math.round(Math.max(FIXED_DAMAGE.world,9*pierceShare(-1)))]);
 // Bosses too, with their own share.
 taken.length=0;t+=20;const b=mk('b','hakkai:realm_2');hp.beforePlayerHurt({hurtEntity:b,damageSource:{damagingEntity:mob('hakkai:time_warden','hakkai:realm_2')},damage:30});run();assert.deepEqual(taken,[12]);
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/later:\(fn,ticks\)=>system\.runTimeout\(fn,ticks\)/);
 assert.match(main,/FLOOR_CAUSES\.has\(e\.damageSource\.cause\)\)\{\r?\n\s*\/\/[^\n]*\r?\n\s*try\{hostilePressure\.beforePlayerHurt\(e,\{scale:false\}\);\}catch\{\}/);
 assert.match(main,/fushiTotem\?\.before\(e\);\}catch\{\}\r?\n if\(e\.cancel&&playerVictim\)try\{hostilePressure\.forget\(victim\.id\);\}catch\{\}/);
});
