import {test} from 'node:test';import assert from 'node:assert/strict';
import {createCannons,inArc,muzzle,barrelAmmo,cannonRay,cannonFacing,FREE_AMMO,CANNON_AIM,CANNON_INTERVAL,CANNON_DAMAGE,CANNON_SHIP_DAMAGE,CANNON_RANGE} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_cannon.js';
import {CANNON} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel.js';

class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount});}clone(){return new Item(this.typeId,this.amount);}}
class Container{constructor(n=9){this.items=Array(n).fill(undefined);this.size=n;}getItem(i){return this.items[i]?.clone();}setItem(i,v){this.items[i]=v?.clone();}}
const mob=(id,l,typeId='minecraft:pillager')=>({id,typeId,isValid:true,location:l,damage:[],applyDamage(n,o){this.damage.push([n,o?.cause]);return true;}});
// Straight-line fake: entities hit when within .6 of the ray; `walls` are solid cells.
function dim({entities=[],walls=[]}={}){
 const solid=new Set(walls.map(p=>`${p.x},${p.y},${p.z}`));const fx=[];
 return {id:'minecraft:overworld',fx,isChunkLoaded:()=>true,spawnParticle:(n,l)=>fx.push(n),playSound:n=>fx.push(n),
  getBlockFromRay(o,dir,{maxDistance}){for(let n=0;n<=maxDistance;n+=.05){const p={x:Math.floor(o.x+dir.x*n),y:Math.floor(o.y+dir.y*n),z:Math.floor(o.z+dir.z*n)};if(solid.has(`${p.x},${p.y},${p.z}`))return {block:{...p,typeId:'minecraft:stone'},faceLocation:{x:.5,y:.5,z:.5}};}return undefined;},
  getEntitiesFromRay(o,dir,{maxDistance}){const out=[];for(const e of entities){const l={x:e.location.x,y:e.location.y+.9,z:e.location.z},v={x:l.x-o.x,y:l.y-o.y,z:l.z-o.z},t=v.x*dir.x+v.y*dir.y+v.z*dir.z;if(t<0||t>maxDistance)continue;const off=Math.hypot(v.x-dir.x*t,v.y-dir.y*t,v.z-dir.z*t);if(off<.6)out.push({entity:e,distance:t});}return out;}};
}

test('the cannon covers a 120 degree arc in front and its range only',()=>{
 const o=muzzle({x:0,y:64,z:0},0);
 assert.ok(inArc(0,o,{x:20,y:64,z:0}));
 assert.ok(inArc(0,o,{x:10,y:64,z:15}),'55 degrees off the bow');
 assert.ok(!inArc(0,o,{x:5,y:64,z:15}),'70 degrees off the bow');
 assert.ok(!inArc(0,o,{x:-20,y:64,z:0}));
 assert.ok(!inArc(0,o,{x:CANNON_RANGE+2,y:64,z:0}));
 assert.ok(inArc(1,muzzle({x:0,y:64,z:0},1),{x:0,y:64,z:20}));
 assert.equal(cannonFacing({getState:()=>2}),2);assert.equal(cannonFacing({getState:()=>{throw Error('x');}}),0);
});

test('a one-second telegraph precedes the shot; the enemy is hit without explosions',()=>{
 let t=100;const enemy=mob('e',{x:15.5,y:64,z:.5});const d=dim({entities:[enemy]});
 const c=createCannons({now:()=>t,targets:()=>[{entity:enemy}]});
 const args={key:'k',d,origin:muzzle({x:0,y:64,z:0},0),facing:0,side:'alliance'};
 assert.equal(c.step(args),'aim');assert.ok(d.fx.includes('random.click'));assert.equal(enemy.damage.length,0);
 t+=CANNON_AIM-1;assert.equal(c.step(args),'aiming');
 t+=1;assert.equal(c.step(args),'fired');assert.deepEqual(enemy.damage,[[CANNON_DAMAGE,'projectile']]);
 assert.ok(d.fx.includes('random.explode'));
 t+=1;assert.equal(c.step(args),'reloading');
 t+=CANNON_INTERVAL;assert.equal(c.step(args),'aim');
});

test('friends or walls in the line of fire hold the shot',()=>{
 let t=0;const enemy=mob('e',{x:15.5,y:64,z:.5}),friend=mob('f',{x:7.5,y:64,z:.5},'minecraft:villager_v2');
 const d=dim({entities:[enemy,friend]});
 const c=createCannons({now:()=>t,targets:()=>[{entity:enemy}]});
 const args={key:'k',d,origin:muzzle({x:0,y:64,z:0},0),facing:0,side:'alliance'};
 assert.equal(c.step(args),'idle','no clear target: no telegraph');
 friend.isValid=false;d.getEntitiesFromRay=dim({entities:[enemy]}).getEntitiesFromRay;
 assert.equal(c.step(args),'aim');
 // A wall raised during the telegraph cancels the shot.
 const walled=dim({entities:[enemy],walls:[{x:8,y:64,z:0}]});t+=CANNON_AIM;
 assert.equal(c.step({...args,d:walled}),'blocked');assert.equal(enemy.damage.length,0);
});

test('ship targets are struck on the hull, never through friendly ships',()=>{
 let t=0;const enemyShip={id:'s1',faction:'raiders'},ownShip={id:'s0',faction:'alliance'};const hull={x:12,y:64,z:0};
 const d=dim({walls:[hull]});const hits=[];
 const c=createCannons({now:()=>t,targets:()=>[{ship:enemyShip,point:{x:12.5,y:64.5,z:.5}}],shipAt:(dd,p)=>p.x===12&&p.y===64&&p.z===0?enemyShip:undefined,
  damageShip:(s,n,team)=>hits.push([s.id,n,team]),sideOf:s=>s.faction});
 const args={key:'k',d,origin:muzzle({x:0,y:64,z:0},0),facing:0,side:'alliance',own:ownShip};
 assert.equal(c.step(args),'aim');t+=CANNON_AIM;assert.equal(c.step(args),'fired');
 assert.deepEqual(hits,[['s1',CANNON_SHIP_DAMAGE,'alliance']]);
 // The same hull belongs to a friendly ship: hold fire.
 const c2=createCannons({now:()=>t,targets:()=>[{ship:enemyShip,point:{x:12.5,y:64.5,z:.5}}],shipAt:()=>({id:'s2',faction:'alliance'}),sideOf:s=>s.faction});
 assert.equal(c2.step(args),'idle');
});

test('player cannons spend barrel ammunition: 1 war shell or 4 war ammo per shot',()=>{
 const a=new Container(),b=new Container();a.setItem(0,new Item('hakkai:war_ammo',3));b.setItem(2,new Item('hakkai:war_ammo',2));
 const ammo=barrelAmmo([a,b]);assert.ok(ammo.available());assert.ok(ammo.consume());
 assert.equal(a.getItem(0),undefined);assert.equal(b.getItem(2).amount,1);assert.ok(!ammo.available());
 a.setItem(4,new Item('hakkai:war_shell',2));assert.ok(ammo.consume());assert.equal(a.getItem(4).amount,1);
 assert.ok(FREE_AMMO.available()&&FREE_AMMO.consume());
 let t=0;const enemy=mob('e',{x:15.5,y:64,z:.5});const d=dim({entities:[enemy]});
 const c=createCannons({now:()=>t,targets:()=>[{entity:enemy}]});
 const empty=barrelAmmo([new Container()]);
 assert.equal(c.step({key:'p',d,origin:muzzle({x:0,y:64,z:0},0),facing:0,side:'alliance',ammo:empty}),'no_ammo');
});

test('a placed cannon block reads its barrels and facing; war-ship cannons need no ammunition',()=>{
 let t=0;const enemy=mob('e',{x:.5,y:64,z:15.5});const d=dim({entities:[enemy]});const seen=[];
 const block={typeId:CANNON,x:0,y:64,z:0,dimension:d,permutation:{getState:()=>1}};
 const c=createCannons({now:()=>t,targets:(team)=>{seen.push(team);return [{entity:enemy}];}});
 const box=new Container();box.setItem(0,new Item('hakkai:war_shell',1));
 assert.equal(c.blockStep(block,{containers:[box]}),'aim');t+=CANNON_AIM;
 assert.equal(c.blockStep(block,{containers:[box]}),'fired');assert.equal(box.getItem(0),undefined);assert.deepEqual(seen,['alliance']);
 const ship={faction:'raiders'};seen.length=0;t+=CANNON_INTERVAL;
 const c2=createCannons({now:()=>t,targets:(team)=>{seen.push(team);return [{entity:enemy}];},shipAt:()=>ship,sideOf:s=>s.faction});
 assert.equal(c2.blockStep(block,{containers:[]}),'aim');assert.deepEqual(seen,['raiders']);
 assert.equal(c.blockStep({typeId:'minecraft:stone'}),undefined);
 assert.equal(cannonRay(d,{x:0,y:64,z:0},{x:0,y:64,z:CANNON_RANGE+5}),undefined,'out of range');
});
