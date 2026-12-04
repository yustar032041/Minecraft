// Ordinary monsters stay dangerous against strong armor, and the later the
// realm, the stronger they are (hostile_pressure.js, v7.2.3 balance).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHostilePressure,REALM_DAMAGE,REALM_TOUGHNESS,pierceShare,raiseFor,MAX_RAISE} from '../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js';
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
