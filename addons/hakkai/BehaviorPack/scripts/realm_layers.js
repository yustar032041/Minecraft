// The three layers of the ground realms (地上・地下・上空).
//
// Design §4: the surface, the underground and the sky must be visual
// targets for each other. The ground realms (0-4, 7) get:
//  - sky islets (浮き小島): small floating islands with a real underside,
//    a lantern and a supply barrel on top, high enough to be seen from far
//    away, reachable by a twisting-vine strand (風の蔓) rising from the ground;
//  - spiral sinkholes (螺旋の縦穴): a pit with a one-turn walkable ramp down
//    to a glowing floor in the cave layer; its light is seen from the islets
//    and its shaft from the caves.
// The underground realm (5) already opens its roof toward the sky and the
// sky realm (6) has no ground, so neither gets these. Placement is pure and
// seed-deterministic; every chunk computes the same answer for its columns.
// Both avoid roads, sites, record points, water and the realm borders.
export const LAYER_REALMS=Object.freeze([0,1,2,3,4,7]);
export const ISLET_CELL=352, PIT_CELL=288, ISLET_LIFT=34, PIT_DEPTH=22, PIT_RING=[4.5,9];
export const LAYER_LIGHT=Object.freeze(['minecraft:shroomlight','minecraft:ochre_froglight','minecraft:shroomlight','minecraft:pearlescent_froglight','minecraft:verdant_froglight',null,null,'minecraft:ochre_froglight']);

const TAU=Math.PI*2;
// ctx: hash(x,z,r,salt), base(r,x,z) height before layers, clear(r,x,z,radius)
// -> true when nothing (road, site, record, water, border) is in the way,
// level(r) water level or null, maxY.
export function createLayers({hash,base,clear,level,maxY=152}){
 const islets=new Map(),pits=new Map();
 function cellIslet(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(islets.has(key))return islets.get(key);
  let v;
  if(LAYER_REALMS.includes(r)&&hash(gx,gz,r,9401)<.6){
   const x=Math.round((gx+.2+hash(gx,gz,r,9403)*.6)*ISLET_CELL),z=Math.round((gz+.2+hash(gx,gz,r,9405)*.6)*ISLET_CELL);
   const R=6+Math.floor(hash(gx,gz,r,9407)*4),g=base(r,x,z),top=Math.min(maxY-4,g+ISLET_LIFT+Math.floor(hash(gx,gz,r,9409)*10));
   // The vine strand stands on an axis, one block outside the wavy edge,
   // so its top is right beside an islet column.
   const dir=[[1,0],[0,1],[-1,0],[0,-1]][Math.floor(hash(gx,gz,r,9411)*4)],k=Math.floor(R+.5*Math.sin(Math.atan2(dir[1],dir[0])*3+top));
   const vx=x+dir[0]*(k+1),vz=z+dir[1]*(k+1);
   const W=level(r),vg=base(r,vx,vz);
   if(g>0&&top-g>=24&&clear(r,x,z,R+14)&&vg>0&&(W===null||vg>=W+1)&&clear(r,vx,vz,4))v={x,z,R,top,vine:{x:vx,z:vz},ground:g};
  }
  islets.set(key,v);if(islets.size>4096)islets.clear();return v;
 }
 function cellPit(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(pits.has(key))return pits.get(key);
  let v;
  if(LAYER_REALMS.includes(r)&&hash(gx,gz,r,9421)<.5){
   const x=Math.round((gx+.25+hash(gx,gz,r,9423)*.5)*PIT_CELL),z=Math.round((gz+.25+hash(gx,gz,r,9425)*.5)*PIT_CELL);
   const top=base(r,x,z),W=level(r),depth=Math.min(PIT_DEPTH,top-(W===null?50:W+2));
   if(top>0&&depth>=12&&clear(r,x,z,PIT_RING[1]+16))v={x,z,top,floor:top-depth,start:hash(gx,gz,r,9427)*TAU};
  }
  pits.set(key,v);if(pits.size>4096)pits.clear();return v;
 }
 function near(cell,size,r,x,z,reach){
  const gx=Math.floor(x/size),gz=Math.floor(z/size);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=reach&&Math.abs(c.z-z)<=reach)return c;}
  return undefined;
 }
 // Islet blocks at a column: {bottom,top,edge,centre} or the vine strand.
 function islet(r,x,z){
  if(!LAYER_REALMS.includes(r))return undefined;
  const c=near(cellIslet,ISLET_CELL,r,x,z,16);if(!c)return undefined;
  if(x===c.vine.x&&z===c.vine.z)return {vine:true,top:c.top,islet:c};
  const d=Math.hypot(x-c.x,z-c.z),edge=c.R+.5*Math.sin(Math.atan2(z-c.z,x-c.x)*3+c.top);
  if(d>edge)return undefined;
  const t=c.top-(d>edge-1.2?1:0),under=Math.round(2+(edge-d)*1.6+hash(x,z,r,9431)*2);
  return {top:t,bottom:t-under,centre:x===c.x&&z===c.z,islet:c};
 }
 // Sinkhole height at a column (undefined outside): a one-turn ramp from the
 // rim to the floor around a flat core.
 function pit(r,x,z){
  if(!LAYER_REALMS.includes(r))return undefined;
  const c=near(cellPit,PIT_CELL,r,x,z,PIT_RING[1]+1);if(!c)return undefined;
  const d=Math.hypot(x+.5-c.x,z+.5-c.z);if(d>PIT_RING[1])return undefined;
  if(d<=PIT_RING[0])return {h:c.floor,core:true,centre:x===c.x&&z===c.z,pit:c};
  const turn=(((Math.atan2(z+.5-c.z,x+.5-c.x)-c.start)%TAU)+TAU)%TAU/TAU;
  return {h:Math.round(c.top-(c.top-c.floor)*turn),core:false,pit:c};
 }
 // Lower the ground into a sinkhole (never raise it).
 function shape(r,x,z,h){const p=pit(r,x,z);return p&&h>0?Math.min(h,p.h):h;}
 // Every islet and pit in a square, for guides, tests and the audit.
 function within(r,x0,z0,x1,z1){
  const out={islets:[],pits:[]};
  for(let gx=Math.floor(x0/ISLET_CELL);gx<=Math.floor(x1/ISLET_CELL);gx++)for(let gz=Math.floor(z0/ISLET_CELL);gz<=Math.floor(z1/ISLET_CELL);gz++){const c=cellIslet(r,gx,gz);if(c)out.islets.push(c);}
  for(let gx=Math.floor(x0/PIT_CELL);gx<=Math.floor(x1/PIT_CELL);gx++)for(let gz=Math.floor(z0/PIT_CELL);gz<=Math.floor(z1/PIT_CELL);gz++){const c=cellPit(r,gx,gz);if(c)out.pits.push(c);}
  return out;
 }
 return {islet,pit,shape,within};
}
