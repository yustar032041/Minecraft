import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {setupWarGunners,npcGun} from '../addons/hakkai/BehaviorPack/scripts/war_gunners.js';
import {WAR_GUNS} from '../addons/hakkai/BehaviorPack/scripts/war_firearms.js';

function unit(id,typeId,x,side,faction){const d=globalThis.__d;return {entity:{id,typeId,isValid:true,dimension:d,location:{x,y:80,z:0},hurt:[],applyDamage(n,o){this.hurt.push([n,o?.damagingEntity?.id]);},lookAt(){}},side,faction};}
function setup({wall=false}={}){
 const d={id:'overworld',getBlockFromRay:()=>wall?{block:{}}:undefined};globalThis.__d=d;
 const fx=[];const raider=unit('r1','minecraft:pillager',0,'a','raiders'),villager=unit('v1','minecraft:villager_v2',10,'b','alliance'),crew=unit('c1','minecraft:vindicator',12,'b','alliance');
 const player={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:-8,y:80,z:0},hurt:[],applyDamage(n,o){this.hurt.push([n,o?.damagingEntity?.id]);}};
 const info={units:()=>[raider,villager,crew],hostilePlayers:f=>f==='raiders'?[player]:[]};
 const g=setupWarGunners({system:{},battles:()=>[info],shotFx:(...a)=>fx.push(a),random:()=>0});
 return {g,fx,raider,villager,crew,player};
}
test('every soldier gets a real gun from the arsenal, the same one each time',()=>{
 for(const [t,s,f] of [['minecraft:villager_v2','b','alliance'],['minecraft:pillager','a','raiders'],['hakkai:war_duelist','a','undead'],['minecraft:zombie','a','undead']]){const e={id:'x'+t,typeId:t};const a=npcGun(e,s,f);assert.ok(WAR_GUNS[a],a);assert.equal(npcGun(e,s,f),a);}
});
test('invaders shoot villagers or hostile players, defenders shoot invaders, nobody shoots their own side',()=>{
 const f=setup();f.g.tick(100);
 assert.ok(f.fx.length>=2,'muzzle flash and tracer effects are shown');
 assert.ok(f.player.hurt.length+f.villager.entity.hurt.length>=1,'the invader fired');
 assert.ok(f.raider.entity.hurt.length>=1,'defenders fired back');
 assert.equal(f.crew.entity.hurt.some(([,by])=>by==='v1'),false);assert.equal(f.player.hurt.some(([,by])=>by!=='r1'),false,'allies never shoot players');
 const n=f.fx.length;f.g.tick(105);assert.equal(f.fx.length,n,'a reload delay between shots');
});
test('walls block the line of fire',()=>{const f=setup({wall:true});f.g.tick(100);assert.equal(f.fx.length,0);});
test('main wires the gunners to the village and territory wars',()=>{const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.match(s,/setupWarGunners\(/);assert.match(s,/villageWar\?\.battleInfo/);});
