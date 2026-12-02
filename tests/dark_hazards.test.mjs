import {test} from 'node:test';import assert from 'node:assert/strict';
import {Difficulty,EntityDamageCause} from '@minecraft/server';
import {setupDarkHazards} from '../Hakkai_v7.1.0/BehaviorPack/scripts/dark_hazards.js';
function fixture(level=1){
 const hits=[],particles=[],notices=[],players=[];let enabled=true,loaded=true,block='minecraft:crying_obsidian',particleFailure=false;
 const world={getAllPlayers:()=>players,getDifficulty:()=>enabled?Difficulty.Normal:Difficulty.Peaceful};
 const d={id:'hakkai:realm_5',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:block}),spawnParticle(id,at){if(particleFailure)throw Error('unavailable');particles.push({id,at})}};
 function player(id){const data=new Map([['hakkai:dark_dungeon_session_v1','active'],['hakkai:dark_challenge_v1',level]]);const p={id,typeId:'minecraft:player',isValid:true,dimension:d,location:{x:-11.5,y:-35,z:12.5},getGameMode:()=> 'survival',getDynamicProperty:k=>data.get(k),applyDamage(damage,options){hits.push({id,damage,options})},data};players.push(p);return p;}
 const p=player('one'),hazards=setupDarkHazards({world,generated:()=>true,notice:(_p,s)=>notices.push(s)});return {p,player,players,hits,particles,notices,hazards,d,world,setEnabled:v=>enabled=v,setLoaded:v=>loaded=v,setBlock:v=>block=v,setParticleFailure:v=>particleFailure=v};
}
for(const [level,damage] of [[1,2],[2,3],[3,4]])test(`marked trap level ${level} warns for two seconds then hits only the stationary explorer`,()=>{
 const f=fixture(level);for(let t=0;t<40;t+=10)f.hazards.tick(t);assert.equal(f.hits.length,0);assert.ok(f.particles.length>=16);f.hazards.tick(40);assert.deepEqual(f.hits.map(x=>[x.id,x.damage,x.options.cause]),[['one',damage,EntityDamageCause.magic]]);f.hazards.tick(40);assert.equal(f.hits.length,1);
});
test('moving out of the tile, death, block removal, unloaded area, mode, challenge change and peaceful all cancel a pending hazard',()=>{
 for(const why of ['move','dead','block','unloaded','mode','difficulty','peaceful','session']){const f=fixture();f.hazards.tick(0);f.hazards.tick(10);if(why==='move')f.p.location.x+=2;if(why==='dead')f.p.isValid=false;if(why==='block')f.setBlock('minecraft:air');if(why==='unloaded')f.setLoaded(false);if(why==='mode')f.p.getGameMode=()=> 'creative';if(why==='difficulty')f.p.data.set('hakkai:dark_challenge_v1',0);if(why==='peaceful')f.setEnabled(false);if(why==='session')f.p.data.delete('hakkai:dark_dungeon_session_v1');for(let t=20;t<=50;t+=10)f.hazards.tick(t);assert.equal(f.hits.length,0,why);}
});
test('exploration setting, absent session, failed particles and skipped warnings never deal hidden damage',()=>{
 for(const why of ['explore','session','initialVisual','laterVisual','skipped']){const f=fixture(why==='explore'?0:1);if(why==='session')f.p.data.delete('hakkai:dark_dungeon_session_v1');if(why==='initialVisual')f.setParticleFailure(true);f.hazards.tick(0);if(why==='laterVisual'){f.hazards.tick(10);f.setParticleFailure(true);f.hazards.tick(20);f.setParticleFailure(false);}if(why==='skipped')f.hazards.tick(40);else for(let t=10;t<=50;t+=10)f.hazards.tick(t);assert.equal(f.hits.length,0,why);}
});
test('simultaneous explorers are targeted independently; a bystander off the tile is never hit',()=>{
 const f=fixture(),other=f.player('other'),bystander=f.player('bystander');other.data.set('hakkai:dark_challenge_v1',3);bystander.location.x+=2;for(let t=0;t<=40;t+=10)f.hazards.tick(t);assert.deepEqual(f.hits.map(x=>[x.id,x.damage]),[['one',2],['other',4]]);
});
test('damage reentrancy cannot repeat the same strike',()=>{
 const f=fixture();f.p.applyDamage=()=>{f.hits.push(1);f.hazards.tick(40)};for(let t=0;t<=40;t+=10)f.hazards.tick(t);assert.equal(f.hits.length,1);
});
test('changing the expedition session cancels an already warned strike',()=>{
 const f=fixture();f.hazards.tick(0);f.hazards.tick(10);f.p.data.set('hakkai:dark_dungeon_session_v1','other');for(let t=20;t<=40;t+=10)f.hazards.tick(t);assert.equal(f.hits.length,0);
});
test('the caller can reject malformed expedition records before warning or damage',()=>{
 const f=fixture();const h=setupDarkHazards({world:f.world,generated:()=>true,session:()=>false});for(let t=0;t<=50;t+=10)h.tick(t);assert.equal(f.hits.length,0);assert.equal(f.particles.length,0);
});
