import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const start=source.indexOf('     if(isCreative(p)){s.s=max;s.m=max;}else{',source.indexOf('const guarding=shieldStance'));
const end=source.indexOf('\n     // The trial arena',start);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
function run(p={},guarding=false,creative=false,campResting=false,extra={}){
 const ctx={t:0,shieldStance:false,poiseDown:false,...extra,p:{isSprinting:false,isSwimming:false,...p},s:{s:50,m:50,campResting,...extra.s},max:100,guarding,isCreative:()=>creative,hasUltimateArmor:()=>false,ultimateRegen:n=>n,bounds:(n,min,max)=>Math.max(min,Math.min(max,n))};
 vm.runInNewContext(code,ctx);return ctx.s;
}
assert.equal(run({isSprinting:true}).s,61.25,'normal sprint regenerates instead of spending');
assert.equal(run().s,61.25);
assert.equal(run().m,52.2,'normal mana recovery doubles');
assert.equal(run({},false,false,true).m,54.4,'camp mana recovery doubles');
assert.equal(run({},true).m,52.2,'guard does not stop mana recovery');
assert.equal(run({isSprinting:true,isSwimming:true}).s,48.6,'swimming still spends stamina');
assert.equal(run({},true).s,50,'guarding suppresses regeneration');
assert.equal(run({},false,false,true).s,70.25,'camp recovery is 4.5 times faster');
assert.equal(run({},false,true).s,100,'creative retains maximum');
// v7.2.3: a raised shield costs 2 per half second, and any spend pauses
// regeneration for 30 ticks.
assert.equal(run({},true,false,false,{shieldStance:true}).s,48,'raised shield drains');
assert.equal(run({},true,false,false,{shieldStance:true,poiseDown:true}).s,50,'broken poise does not drain the shield');
{const s=run({},false,false,false,{t:100,s:{s:40,lastStamina:58}});assert.equal(s.s,40,'regen pauses right after a spend');assert.equal(s.regenAt,130);}
assert.equal(run({},false,false,false,{t:130,s:{s:40,lastStamina:40,regenAt:130}}).s,51.25,'and resumes after 30 ticks');
console.log('Actual recovery loop: sprint, swimming, guard and camp (mocked)');
