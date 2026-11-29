import {test} from 'node:test';import assert from 'node:assert/strict';
import {GameMode} from '@minecraft/server';
import {rushEligibility,rushPartyEligibility} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_eligibility.js';
import {WARDEN_DIMENSION} from '../Hakkai_v7.1.0/BehaviorPack/scripts/warden_arena.js';
const p=(id,flag=1)=>({id,typeId:'minecraft:player',isValid:true,dimension:{id:WARDEN_DIMENSION},location:{x:0,y:80,z:0},getGameMode:()=>GameMode.Survival,getDynamicProperty:k=>k==='hakkai:time_warden_clear'?flag:undefined});
test('each party member must be alive, survival, inside the actual arena, and have a personal warden clear',()=>{
 const a=p('a'),b=p('b');assert.equal(rushPartyEligibility([a,b]).ok,true);
 assert.equal(rushPartyEligibility([a,p('c',0)]).ok,false);assert.equal(rushPartyEligibility([a,p('a')]).ok,false);
 assert.equal(rushEligibility({...a,dimension:{id:'minecraft:overworld'}}).ok,false);
 assert.equal(rushEligibility({...a,location:{x:100,y:80,z:0}}).ok,false);
 assert.equal(rushEligibility({...a,getGameMode:()=>GameMode.Creative}).ok,false);
 assert.equal(rushEligibility({...a,getComponent:()=>({currentValue:0})}).ok,false);
 assert.equal(rushEligibility({...a,getDynamicProperty:()=>{throw Error()}}).ok,false);
 assert.equal(rushPartyEligibility([]).ok,false);assert.equal(rushPartyEligibility(Array.from({length:9},(_,i)=>p(String(i)))).ok,false);
});
