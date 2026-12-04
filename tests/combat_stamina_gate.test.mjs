import {test} from 'node:test';import assert from 'node:assert/strict';
import {GameMode,EntityDamageCause as Cause} from '@minecraft/server';
import {setupStaminaGate} from '../addons/hakkai/BehaviorPack/scripts/combat_stamina_gate.js';
const player=(mode=GameMode.Survival)=>({id:'p',typeId:'minecraft:player',isValid:true,getGameMode:()=>mode});
function fixture(){let value=0;const gear=new Map([['hakkai:gear_002',{kind:'弓'}],['hakkai:gear_016',{kind:'剣'}]]);return {gate:setupStaminaGate({gear,stamina:()=>value}),set:n=>value=n};}
test('zero stamina cancels direct and player-owned projectile damage but not self/environmental damage',()=>{
 const f=fixture(),p=player(),z={id:'z',typeId:'minecraft:zombie'},arrow={typeId:'minecraft:arrow',getComponent:()=>({owner:p})};
 for(const source of [{cause:Cause.entityAttack,damagingEntity:p},{cause:Cause.projectile,damagingProjectile:arrow},{cause:Cause.projectile,damagingEntity:arrow}]){
  const e={hurtEntity:z,damageSource:source,cancel:false};assert.equal(f.gate.cancelHurt(e),true);assert.equal(e.cancel,true);
  f.set(.1);const allowed={...e,cancel:false};assert.equal(f.gate.cancelHurt(allowed),false);assert.equal(allowed.cancel,false);f.set(0);
 }
 for(const [victim,source] of [[p,{cause:Cause.projectile,damagingEntity:p}],[p,{cause:Cause.fall}],[z,{cause:Cause.magic,damagingEntity:p}],[z,{cause:Cause.entityAttack,damagingEntity:z}]]){
  const e={hurtEntity:victim,damageSource:source,cancel:false};assert.equal(f.gate.cancelHurt(e),false);assert.equal(e.cancel,false);
 }
});
test('bow and throwing-weapon use is canceled synchronously, without blocking ordinary food or shields',()=>{
 const f=fixture(),p=player();for(const id of ['minecraft:bow','minecraft:crossbow','minecraft:trident','minecraft:wind_charge','hakkai:gear_002']){
  const e={source:p,itemStack:{typeId:id},cancel:false};assert.equal(f.gate.cancelUse(e),true,id);assert.equal(e.cancel,true);
 }
 for(const id of ['minecraft:apple','minecraft:shield','minecraft:ender_pearl','hakkai:gear_016']){const e={source:p,itemStack:{typeId:id},cancel:false};assert.equal(f.gate.cancelUse(e),false,id);}
 f.set(1);assert.equal(f.gate.cancelUse({source:p,itemStack:{typeId:'minecraft:bow'}}),false);
});
test('creative and spectators are exempt; missing or invalid stamina fails closed for players',()=>{
 const f=fixture();assert.equal(f.gate.blocked(player(GameMode.Creative)),false);assert.equal(f.gate.blocked(player(GameMode.Spectator)),false);
 for(const n of [0,-1,NaN,undefined]){f.set(n);assert.equal(f.gate.blocked(player()),true);}
 f.set(1);assert.equal(f.gate.blocked(player()),false);assert.equal(f.gate.blocked({typeId:'minecraft:zombie'}),false);
});
