import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode,EntityDamageCause} from '@minecraft/server';
import {DEPTHS_ATTACKS,tickDepthsAttack} from '../addons/hakkai/BehaviorPack/scripts/kingdom_depths_attacks.js';

function fixture(floor=0){
 const particles=[],hits=[],messages=[],reports=[];let wall,loaded=true,particleFails=false,rayFails=false,allowed=true,mode=GameMode.Survival,rayHook=()=>{};
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,spawnParticle(id,at){if(particleFails)throw Error('particles unavailable');particles.push({id,at:{...at}})},
  getBlockFromRay(o,v){if(rayFails)throw Error('ray unavailable');if(!wall)return undefined;return {block:{location:{x:o.x+v.x*wall,y:o.y+v.y*wall,z:o.z+v.z*wall}},faceLocation:{x:0,y:0,z:0}};},
  getEntitiesFromRay(o,v,options){rayHook();return people.filter(p=>p.isValid).map(entity=>{const c={x:entity.location.x,y:entity.location.y+.9,z:entity.location.z},q={x:c.x-o.x,y:c.y-o.y,z:c.z-o.z},along=q.x*v.x+q.y*v.y+q.z*v.z,away=Math.hypot(q.x-v.x*along,q.y-v.y*along,q.z-v.z*along);return {entity,distance:Math.max(0,along-.25),along,away}}).filter(h=>h.along>=0&&h.along<=options.maxDistance+.1&&h.away<.4);}};
 const enemy={id:'enemy',typeId:['hakkai:depths_entrance_warden','hakkai:depths_corridor_stalker','hakkai:depths_abyss_guardian'][floor],isValid:true,dimension:d,location:{x:0,y:0,z:0},getHeadLocation(){return {x:this.location.x,y:this.location.y+1.4,z:this.location.z}}};
 function player(id,x){return {id,typeId:'minecraft:player',isValid:true,dimension:d,location:{x,y:0,z:0},getGameMode:()=>mode,applyDamage(amount,options){hits.push({id:this.id,amount,options});return true}}}
 const p=player('p',floor===0?2:7),people=[p],f={floor,d,at:{x:0,y:0,z:0},enemies:new Map([[enemy.id,enemy]]),participants:new Set([p.id]),attack:{next:0}};
 const tick=t=>tickDepthsAttack(f,t,people,()=>allowed,{notice:(_p,s)=>messages.push(s),report:(...x)=>reports.push(x)});
 return {f,p,enemy,d,people,particles,hits,messages,reports,tick,player,setWall:x=>wall=x,setLoaded:x=>loaded=x,setParticleFails:x=>particleFails=x,setRayFails:x=>rayFails=x,setAllowed:x=>allowed=x,setMode:x=>mode=x,onRay:x=>rayHook=x};
}
function runCast(f){for(let t=0;t<=DEPTHS_ATTACKS[f.f.floor].windup;t+=10)f.tick(t)}

test('three floors show distinct bounded warnings before one targeted hit',()=>{
 for(let i=0;i<3;i++){const f=fixture(i),spec=DEPTHS_ATTACKS[i];f.tick(0);assert.equal(f.hits.length,0);assert.ok(f.f.attack.cast);assert.equal(f.particles.length,i===1?9:8);assert.ok(f.particles.every(x=>x.id===spec.particle));for(let t=10;t<spec.windup;t+=10)f.tick(t);assert.equal(f.hits.length,0);f.tick(spec.windup);assert.equal(f.hits.length,1);assert.equal(f.hits[0].id,'p');assert.equal(f.hits[0].amount,spec.damage);assert.equal(f.hits[0].options.cause,EntityDamageCause.entityAttack);assert.equal(f.hits[0].options.damagingEntity,f.enemy);assert.equal(f.f.attack.cast,undefined);assert.ok(f.particles.length<=45);f.tick(spec.windup);assert.equal(f.hits.length,1);}
});
test('stone ring surrounds caster, corridor line locks its original direction, abyss ring marks the target',()=>{
 for(let i=0;i<3;i++){const f=fixture(i);f.tick(0);const c=f.f.attack.cast;assert.ok(c);if(i===0){assert.deepEqual(c.anchor,f.enemy.location);for(const {at} of f.particles)assert.ok(Math.abs(Math.hypot(at.x-c.anchor.x,at.z-c.anchor.z)-2.4)<1e-6);}if(i===1){assert.deepEqual(f.particles[0].at,c.origin);assert.ok(Math.abs(f.particles.at(-1).at.x-f.p.location.x)<1e-6);}if(i===2){assert.deepEqual(c.anchor,f.p.location);for(const {at} of f.particles)assert.ok(Math.abs(Math.hypot(at.x-c.anchor.x,at.z-c.anchor.z)-1.5)<1e-6);}}
});
test('moving out, a changed caster, death, withdrawal, dimension or mode cancels damage',()=>{
 for(let i=0;i<3;i++)for(const why of ['move','enemyMove','death','removed','withdraw','dimension','mode','guard']){const f=fixture(i);f.tick(0);f.tick(10);if(why==='move')f.p.location.z+=3;if(why==='enemyMove')f.enemy.location.z+=20;if(why==='death')f.enemy.isValid=false;if(why==='removed')f.f.enemies.delete(f.enemy.id);if(why==='withdraw')f.f.participants.delete(f.p.id);if(why==='dimension')f.p.dimension={id:'minecraft:nether'};if(why==='mode')f.setMode(GameMode.Creative);if(why==='guard')f.setAllowed(false);for(let t=20;t<=DEPTHS_ATTACKS[i].windup;t+=10)f.tick(t);assert.equal(f.hits.length,0,`${i} ${why}`);}
});
test('bystanders and other participants are never damaged and physically block the ray',()=>{
 for(const joining of [false,true]){const f=fixture(1);f.tick(0);assert.equal(f.f.attack.cast.target,f.p);const other=f.player('other',3);f.people.push(other);if(joining)f.f.participants.add(other.id);for(let t=10;t<=40;t+=10)f.tick(t);assert.equal(f.hits.length,0);}
 for(const i of [0,1,2]){const f=fixture(i);f.tick(0);const other=f.player('other',4);other.location.z=3;f.people.push(other);f.f.participants.add(other.id);for(let t=10;t<=DEPTHS_ATTACKS[i].windup;t+=10)f.tick(t);assert.deepEqual(f.hits.map(x=>x.id),['p']);}
});
test('wall, unloaded ray, ray exceptions, and non-finite intersections fail closed',()=>{
 for(const why of ['wall','unloaded','ray','badDistance']){const f=fixture(1);f.tick(0);f.tick(10);if(why==='wall')f.setWall(2);if(why==='unloaded')f.setLoaded(false);if(why==='ray')f.setRayFails(true);if(why==='badDistance')f.d.getEntitiesFromRay=()=>[{entity:f.p,distance:NaN}];for(let t=20;t<=40;t+=10)f.tick(t);assert.equal(f.hits.length,0,why);}
});
test('failed warnings and skipped windups never produce an invisible hit',()=>{
 for(const when of ['start','middle','jump']){const f=fixture(1);if(when==='start')f.setParticleFails(true);f.tick(0);if(when==='middle'){f.tick(10);f.setParticleFails(true);f.tick(20);f.setParticleFails(false);f.tick(40);}if(when==='jump')f.tick(60);if(when==='start'){f.setParticleFails(false);f.tick(40);}assert.equal(f.hits.length,0,when);}
});
test('changes in target, caster, or encounter during a ray query fail closed',()=>{
 for(const why of ['guard','moveTarget','moveEnemy','leave']){const f=fixture(1);f.tick(0);f.tick(10);f.tick(20);f.tick(30);let once=false;f.onRay(()=>{if(once)return;once=true;if(why==='guard')f.setAllowed(false);if(why==='moveTarget')f.p.location.z+=3;if(why==='moveEnemy')f.enemy.location.z+=8;if(why==='leave')f.f.participants.delete(f.p.id)});f.tick(40);assert.equal(f.hits.length,0,why);}
});
test('a damage callback cannot reenter and repeat a special attack',()=>{
 const f=fixture(1);f.p.applyDamage=(amount,options)=>{f.hits.push({amount,options});f.tick(40);return true};runCast(f);assert.equal(f.hits.length,1);assert.equal(f.f.attack.busy,false);
});
test('new specials are only selected for an active registered participant and are throttled',()=>{
 const f=fixture(2);f.f.participants.clear();f.tick(0);assert.equal(f.f.attack.cast,undefined);assert.equal(f.particles.length,0);f.f.participants.add(f.p.id);f.tick(39);assert.equal(f.f.attack.cast,undefined);f.tick(40);assert.ok(f.f.attack.cast);for(let t=50;t<=90;t+=10)f.tick(t);assert.equal(f.hits.length,1);const old=f.particles.length;f.tick(100);assert.equal(f.particles.length,old);
});

test('circular marks allow movement inside the warned area; line permits its endpoint tolerance',()=>{
 for(const floor of [0,1,2]){const f=fixture(floor);f.tick(0);if(floor===1)f.p.location.x+=.08;else f.p.location.z+=.65;for(let t=10;t<=DEPTHS_ATTACKS[floor].windup;t+=10)f.tick(t);assert.equal(f.hits.length,1,`floor ${floor}`);}
});
test('a stale visual pulse is not enough even if two warnings were emitted',()=>{
 const f=fixture(1);f.tick(0);f.tick(10);f.tick(40);assert.equal(f.hits.length,0);
});
test('the exact fractional ray endpoint must also be in a loaded chunk',()=>{
 const f=fixture(1);const endpointX=f.p.location.x;f.d.isChunkLoaded=at=>at.x<endpointX-.01;f.tick(0);assert.equal(f.f.attack.cast,undefined);assert.equal(f.particles.length,0);
});
