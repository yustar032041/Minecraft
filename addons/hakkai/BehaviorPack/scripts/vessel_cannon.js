// Ship cannons. A cannon is a directional hull block that shoots only in a
// 120-degree arc in front of its muzzle. Shots are instant traced rays (like
// the war guns), never explosions or terrain writes: they hurt war enemies and
// knock hit points off enemy war ships. A one-second telegraph (spark and
// click at the muzzle) precedes every shot. A friendly creature or block in
// the line of fire cancels the shot. Player ships load from a barrel touching
// the cannon (1 war shell or 4 war ammo per shot); war-faction ships carry
// abstract ammunition like the war squads.
import {CANNON} from './vessel.js';

export const CANNON_RANGE=28,CANNON_DAMAGE=24,CANNON_SHIP_DAMAGE=30,CANNON_INTERVAL=60,CANNON_AIM=20;
export const CANNON_AMMO=Object.freeze([['hakkai:war_shell',1],['hakkai:war_ammo',4]]);
export const CANNON_DIRS=Object.freeze([[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]]);
const ARC_COS=.5;
const V6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

export function cannonFacing(permutation){try{const n=permutation?.getState?.('hakkai:facing');return Number.isInteger(n)&&n>=0&&n<4?n:0;}catch{return 0;}}
// Muzzle point of a cannon whose block (or stand-in) spans [base, base+1].
export function muzzle(base,facing){const f=CANNON_DIRS[facing];return {x:base.x+.5+f[0]*.8,y:base.y+.55,z:base.z+.5+f[2]*.8};}
export function inArc(facing,origin,point,range=CANNON_RANGE){
 const f=CANNON_DIRS[facing],dx=point.x-origin.x,dy=point.y-origin.y,dz=point.z-origin.z,h=Math.hypot(dx,dz),n=Math.hypot(dx,dy,dz);
 if(!(n<=range)||h<1)return false;
 return (dx*f[0]+dz*f[2])/h>=ARC_COS&&Math.abs(dy)<=Math.max(4,h*1.2);
}
const aimPoint=e=>{try{const l=e.location;return {x:l.x,y:l.y+Math.min(1.2,(e.typeId==='minecraft:player'?1.2:.9)),z:l.z};}catch{return undefined;}};

// First thing hit on the way to `point`: {entity} or {block} or {} (clear).
export function cannonRay(d,origin,point,range=CANNON_RANGE,ignored=new Set()){
 const v={x:point.x-origin.x,y:point.y-origin.y,z:point.z-origin.z},n=Math.hypot(v.x,v.y,v.z);
 if(!Number.isFinite(n)||n<.05||n>range)return undefined;
 const dir={x:v.x/n,y:v.y/n,z:v.z/n};
 try{
  for(let s=0;s<=Math.ceil(n);s++)if(!d.isChunkLoaded({x:origin.x+dir.x*Math.min(s,n),y:origin.y+dir.y*Math.min(s,n),z:origin.z+dir.z*Math.min(s,n)}))return undefined;
  let blockAt=Infinity,block;
  const wall=d.getBlockFromRay(origin,dir,{maxDistance:n+.6,includeLiquidBlocks:false,includePassableBlocks:false});
  if(wall?.block){const b=wall.block,f=wall.faceLocation??{x:.5,y:.5,z:.5};blockAt=Math.hypot(b.x+f.x-origin.x,b.y+f.y-origin.y,b.z+f.z-origin.z);block=b;}
  let hits=[];try{hits=d.getEntitiesFromRay(origin,dir,{maxDistance:Math.min(range,n+1)})??[];}catch{hits=[];}
  hits=hits.filter(h=>h.entity?.isValid&&!ignored.has(h.entity.id)&&Number.isFinite(h.distance)).sort((a,b)=>a.distance-b.distance);
  const first=hits[0];
  if(first&&first.distance<=blockAt)return {entity:first.entity,distance:first.distance,dir};
  if(block&&blockAt<=n+.6)return {block,distance:blockAt,dir};
  return {distance:n,dir};
 }catch{return undefined;}
}

// Ammunition from barrels touching the cannon (6 sides) or given containers.
export function barrelAmmo(containers){
 const find=()=>{for(const [id,need] of CANNON_AMMO){let have=0;for(const c of containers){for(let i=0;i<(c?.size??0);i++){const it=c.getItem(i);if(it?.typeId===id)have+=it.amount|0;}}if(have>=need)return [id,need];}return undefined;};
 return {
  available:()=>!!find(),
  consume(){const pick=find();if(!pick)return false;let [id,left]=pick;
   for(const c of containers)for(let i=0;i<(c?.size??0)&&left>0;i++){const it=c.getItem(i);if(it?.typeId!==id)continue;const take=Math.min(left,it.amount|0);left-=take;
    if(it.amount>take){const next=it.clone();next.amount=it.amount-take;c.setItem(i,next);}else c.setItem(i,undefined);}
   return left===0;}
 };
}
export function adjacentBarrels(block){
 const out=[];for(const v of V6){try{const p={x:block.x+v[0],y:block.y+v[1],z:block.z+v[2]};if(!block.dimension.isChunkLoaded(p))continue;const b=block.dimension.getBlock(p);if(b?.typeId!=='minecraft:barrel')continue;const c=b.getComponent('minecraft:inventory')?.container;if(c)out.push(c);}catch{}}
 return out;
}
export const FREE_AMMO=Object.freeze({available:()=>true,consume:()=>true});

// targets(side,d,origin): [{entity}|{ship,point}] candidates hostile to `side`.
// shipAt(d,cell) / shipOfEntity(e): the war ship owning a block / stand-in.
// damageShip(ship,amount,side), sideOf(ship): hull damage and ownership.
export function createCannons({now,targets,shipAt=()=>undefined,shipOfEntity=()=>undefined,damageShip=()=>{},sideOf=()=>undefined,report=()=>{}}){
 const state=new Map();
 const hostileShip=(ship,side,own)=>!!ship&&ship!==own&&sideOf(ship)!==side;
 // Is this hit acceptable for a shot by `side`? Returns the effect to apply.
 function effect(hit,d,side,own,wanted){
  if(!hit)return undefined;
  if(hit.entity){
   const ship=shipOfEntity(hit.entity);if(ship)return hostileShip(ship,side,own)?{ship}:undefined;
   if(wanted.entity?.id===hit.entity.id)return {entity:hit.entity};
   if(wanted.isTarget?.(hit.entity))return {entity:hit.entity};
   return undefined;// a friendly or bystander is in the way
  }
  if(hit.block){const ship=shipAt(d,hit.block);return hostileShip(ship,side,own)?{ship}:undefined;}
  return undefined;// nothing there: a ship target must be struck on its hull
 }
 function choose(d,origin,facing,side,own,ignored){
  let best,bestDist=Infinity;const list=targets(side,d,origin)??[];const ids=new Set(list.filter(x=>x.entity).map(x=>x.entity.id));
  const isTarget=e=>ids.has(e.id);
  for(const c of list){
   const point=c.entity?aimPoint(c.entity):c.point;if(!point||!inArc(facing,origin,point))continue;
   const n=Math.hypot(point.x-origin.x,point.y-origin.y,point.z-origin.z);if(n>=bestDist)continue;
   const hit=cannonRay(d,origin,point,CANNON_RANGE,ignored);const fx=effect(hit,d,side,own,{...c,isTarget});
   if(!fx)continue;best={...c,isTarget};bestDist=n;
  }
  return best;
 }
 function trace(d,origin,dir,dist,end){
  const count=Math.min(10,Math.max(2,Math.ceil(dist/2.5)));
  for(let i=1;i<=count;i++){const n=dist*i/count;try{d.spawnParticle('hakkai:wind_trace',{x:origin.x+dir.x*n,y:origin.y+dir.y*n,z:origin.z+dir.z*n});}catch{}}
  try{d.spawnParticle('minecraft:large_explosion',end);}catch{}
  try{d.playSound('random.explode',origin,{volume:.7,pitch:1.25});}catch{}
 }
 // One cannon step. `key` identifies the cannon (cell or stand-in id).
 function step({key,d,origin,facing,side,ammo=FREE_AMMO,own,ignored=new Set()}){
  const t=now();let s=state.get(key);if(!s)state.set(key,s={next:0});s.seen=t;
  try{
   if(s.aim){
    if(t<s.aim.at)return 'aiming';
    const wanted=s.aim.target;s.aim=undefined;s.next=t+CANNON_INTERVAL;
    if(wanted.entity&&!wanted.entity.isValid)return 'lost';
    const point=wanted.entity?aimPoint(wanted.entity):wanted.point;if(!point||!inArc(facing,origin,point))return 'lost';
    const hit=cannonRay(d,origin,point,CANNON_RANGE,ignored),fx=effect(hit,d,side,own,wanted);
    if(!fx)return 'blocked';
    if(!ammo.consume())return 'no_ammo';
    const dist=hit.distance,end={x:origin.x+hit.dir.x*dist,y:origin.y+hit.dir.y*dist,z:origin.z+hit.dir.z*dist};
    trace(d,origin,hit.dir,dist,end);
    if(fx.entity)try{fx.entity.applyDamage(CANNON_DAMAGE,{cause:'projectile'});}catch(err){report('大砲の命中',err);}
    if(fx.ship)damageShip(fx.ship,CANNON_SHIP_DAMAGE,side);
    return 'fired';
   }
   if(t<s.next)return 'reloading';
   if(!ammo.available())return 'no_ammo';
   const target=choose(d,origin,facing,side,own,ignored);if(!target)return 'idle';
   s.aim={target,at:t+CANNON_AIM};
   try{d.spawnParticle('hakkai:shot_spark',origin);}catch{}try{d.playSound('random.click',origin,{volume:.5,pitch:.8});}catch{}
   return 'aim';
  }catch(err){report('船の大砲',err);s.aim=undefined;s.next=t+CANNON_INTERVAL;return 'error';}
 }
 // A placed cannon block (player ship or a parked war ship).
 function blockStep(block,ctx={}){
  if(block?.typeId!==CANNON)return undefined;
  const facing=cannonFacing(block.permutation),cell={x:block.x,y:block.y,z:block.z};
  const ship=shipAt(block.dimension,cell);
  return step({key:`${block.dimension.id}:${cell.x},${cell.y},${cell.z}`,d:block.dimension,origin:muzzle(cell,facing),facing,
   side:ship?sideOf(ship):'alliance',own:ship,ammo:ship?FREE_AMMO:barrelAmmo(ctx.containers??adjacentBarrels(block))});
 }
 // Forget cannons not seen for a while (removed blocks, finished voyages).
 function prune(){const t=now();for(const [k,s] of state)if(t-(s.seen??0)>400)state.delete(k);}
 return {step,blockStep,prune,state};
}
