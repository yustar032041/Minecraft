import {planRollSegment} from './combat_roll.js';

// 敵の足さばき（Epic Fight 風）。構えや飛行中でない近接の敵が、
// 間合いに応じて 後退（近すぎる）・横移動（中間）・踏み込み（遠い）を行う。
// 実際の移動はネイティブの物理（applyImpulse）で、着地先が平らで支えのある
// 道のりだけを選ぶ。崖・壁・水には飛ばない。
export const FOOTWORK=Object.freeze({
 back:Object.freeze({distance:1.6,speed:.55,hop:.14,chance:.45}),
 side:Object.freeze({distance:1.6,speed:.5,hop:.1,chance:.55}),
 dash:Object.freeze({distance:2.4,speed:.78,hop:.12,chance:.3})
});
// 間合いと乱数から足さばきを選ぶ純関数。
export function footworkChoice(range,roll){
 if(!Number.isFinite(range)||!Number.isFinite(roll))return undefined;
 const kind=range<2.3?'back':range<=6?'side':range<=11?'dash':undefined;
 return kind&&roll<FOOTWORK[kind].chance?kind:undefined;
}
export function setupMobFootwork({random=Math.random}={}){
 const next=new Map();
 // entity・target は有効な敵と相手。busy は構え中など足を止めるべき状態。
 function step(entity,target,t,busy=false){
  try{
   if(!entity?.isValid||!target?.isValid||busy||entity.dimension?.id!==target.dimension?.id)return undefined;
   const at=next.get(entity.id);if(at===undefined){next.set(entity.id,t+30+Math.floor(random()*40));return undefined;}
   if(t<at)return undefined;
   next.set(entity.id,t+50+Math.floor(random()*40));
   if(!entity.isOnGround||entity.isInWater)return undefined;
   const dx=target.location.x-entity.location.x,dz=target.location.z-entity.location.z,range=Math.hypot(dx,dz);
   if(range<.3||Math.abs(target.location.y-entity.location.y)>3)return undefined;
   const kind=footworkChoice(range,random());if(!kind)return undefined;
   const f={x:dx/range,z:dz/range},side=random()<.5?1:-1;
   const dir=kind==='back'?{x:-f.x,z:-f.z}:kind==='dash'?f:{x:-f.z*side,z:f.x*side};
   const m=FOOTWORK[kind],path=planRollSegment(entity.dimension,entity.location,dir,m.distance,true);
   if(!path||path.travel<m.distance-.05||Math.abs(path.pos.y-entity.location.y)>.05)return undefined;
   entity.applyImpulse({x:dir.x*m.speed,y:m.hop,z:dir.z*m.speed});
   try{entity.dimension.spawnParticle('minecraft:basic_smoke_particle',{x:entity.location.x,y:entity.location.y+.1,z:entity.location.z});}catch{}
   return kind;
  }catch{return undefined;}
 }
 function clear(id){next.delete(id);}
 function prune(alive){if(next.size>256)for(const id of next.keys())if(!alive(id))next.delete(id);}
 return {step,clear,prune};
}
