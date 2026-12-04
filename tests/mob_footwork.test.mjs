import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {footworkChoice,setupMobFootwork,FOOTWORK} from '../Hakkai_v7.1.0/BehaviorPack/scripts/mob_footwork.js';

test('footwork picks back, side and dash steps from range',()=>{
 assert.equal(footworkChoice(1.5,0),'back');assert.equal(footworkChoice(4,0),'side');assert.equal(footworkChoice(9,0),'dash');
 assert.equal(footworkChoice(15,0),undefined);assert.equal(footworkChoice(4,.99),undefined);assert.equal(footworkChoice(NaN,0),undefined);
});
function world(solid=false){
 return {id:'d',isChunkLoaded:()=>true,getBlock:()=>({isAir:!solid}),getBlockFromRay:({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}}),spawnParticle(){}};
}
test('footwork waits, respects busy windups and only steps on level supported ground',()=>{
 const impulses=[];const d=world();
 const e={id:'e',isValid:true,isOnGround:true,dimension:d,location:{x:.5,y:80,z:.5},applyImpulse:v=>impulses.push(v)};
 const p={isValid:true,dimension:d,location:{x:4.5,y:80,z:.5}};
 const f=setupMobFootwork({random:()=>0});
 assert.equal(f.step(e,p,0),undefined,'first sighting only schedules');
 assert.equal(f.step(e,p,10),undefined);
 assert.equal(f.step(e,p,40,true),undefined,'busy');
 const kind=f.step(e,p,200);
 assert.equal(kind,'side');assert.equal(impulses.length,1);assert.ok(Math.abs(impulses[0].z)>.4&&Math.abs(impulses[0].x)<.01);
 assert.equal(f.step(e,p,201),undefined,'cooldown');
 e.isOnGround=false;assert.equal(f.step(e,p,400),undefined,'airborne');
 const blocked=setupMobFootwork({random:()=>0}),w={...e,id:'w',isOnGround:true,dimension:world(true)};blocked.step(w,{...p,dimension:w.dimension},0);
 assert.equal(blocked.step(w,{...p,dimension:w.dimension},200),undefined,'walls stop the step');
});
test('mob system wires footwork outside windups',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/mob_system.js','utf8');
 assert.match(src,/footwork\.step\(entity,player,t,!!\(ms\?\.pending\|\|ms\?\.flight\|\|ms\?\.second\)\)/);
 assert.ok(FOOTWORK.dash.distance>FOOTWORK.side.distance);
});
