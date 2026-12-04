import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode,Difficulty} from '@minecraft/server';
import {setupWardenBoss} from '../Hakkai_v7.1.0/BehaviorPack/scripts/warden_boss.js';
test('rush suppresses all warden phases without stopping its AI and scales healing back',()=>{
 const sound=[],props=new Map(),health={currentValue:4500,effectiveMax:5000,setCurrentValue(v){this.currentValue=v;}};
 const d={id:'hakkai:warden_arena',getEntities:q=>q.type==='hakkai:time_warden'?[boss]:[],getPlayers:()=>[p],spawnParticle(){}};
 const boss={id:'b',typeId:'hakkai:time_warden',isValid:true,dimension:d,location:{x:0,y:80,z:0},getComponent:()=>health,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),setProperty(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:5},getGameMode:()=>GameMode.Survival,getComponent:()=>undefined,sendMessage(){},playSound(name){const s={name,stopped:false,stop(){this.stopped=true;}};sound.push(s);return s;}};
 const world={getDifficulty:()=>Difficulty.Normal,getAllPlayers:()=>[p]},system={currentTick:0};let suppressed=false;
 const ctrl=setupWardenBoss({world,system,property(){},report(){},musicSuppressed:()=>suppressed,healthMultiplier:()=>40});
 ctrl.tick(p,0);assert.equal(sound.length,1);assert.match(sound[0].name,/warden_phase/);
 suppressed=true;system.currentTick=20;ctrl.tick(p,20);assert.ok(sound[0].stopped);assert.equal(ctrl.musicActive(p.id),false);
 assert.equal(health.currentValue,4500+5/40,'healing follows effective rather than multiplied health');
 health.currentValue=900;for(let t=21;t<45;t++){system.currentTick=t;ctrl.tick(p,t);}assert.equal(sound.length,1,'no phase music even after transformation');
 assert.equal(props.get('hakkai:warden_phase'),4,'boss AI still changes phase');
 suppressed=false;system.currentTick=45;ctrl.tick(p,45);assert.equal(sound.at(-1).name,'hakkai.warden_phase_5');
});
