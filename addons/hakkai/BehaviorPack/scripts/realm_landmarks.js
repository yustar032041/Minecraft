// Large landmarks of the ground realms (八界の大規模名所).
//
// One landmark kind per realm, tens of blocks across, seen from far away and
// placed by seed in a 640-block cell grid. Every landmark is defined column
// by column (solid intervals), so each chunk writes exactly its own part and
// a landmark spanning several chunks needs no cross-chunk writes. Base
// levelling (maze, tower) is a height field applied in the shape pipeline.
// Each landmark holds one supply barrel. They avoid roads, sites, record
// points, water and the borders (same `clear` test as the sky islets).
export const LANDMARK_CELL=640;
export const LANDMARKS=Object.freeze([
 {realm:0,id:'wind_arch',name:'風食の大アーチ',reach:24,maxG:126},
 {realm:1,id:'mist_giant',name:'霧の巨樹',reach:18,maxG:108},
 {realm:2,id:'sand_maze',name:'砂岩迷宮',reach:30,maxG:140},
 {realm:3,id:'ice_spires',name:'氷の尖塔群',reach:26,maxG:112},
 {realm:4,id:'storm_tower',name:'雷の観測塔',reach:12,maxG:104},
 {realm:5,id:'glow_grove',name:'光菌の巨大茸林',reach:26,maxG:86},
 null,
 {realm:7,id:'time_ring',name:'刻の大環',reach:24,maxG:112},
]);
const TAU=Math.PI*2;
const rot=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;return {u:dx*c.cos+dz*c.sin,v:-dx*c.sin+dz*c.cos};};
// The maze: 11x11 cells (3 blocks + 1 wall), carved by a seeded depth-first
// search, open to the north and south, with a central court.
export const MAZE_N=11, MAZE_STEP=4, MAZE_HALF=(MAZE_N*MAZE_STEP)/2;
export function mazeWalls(rand){
 const N=MAZE_N,open=new Set(),seen=new Set(['5,5']),stack=[[5,5]],k=(a,b,c,d)=>a<c||a===c&&b<d?`${a},${b}|${c},${d}`:`${c},${d}|${a},${b}`;
 let i=0;
 while(stack.length){
  const [x,z]=stack[stack.length-1],next=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>[x+dx,z+dz]).filter(([a,b])=>a>=0&&b>=0&&a<N&&b<N&&!seen.has(`${a},${b}`));
  if(!next.length){stack.pop();continue;}
  const [a,b]=next[Math.floor(rand(i++)*next.length)];open.add(k(x,z,a,b));seen.add(`${a},${b}`);stack.push([a,b]);
 }
 // Wall test in maze-local block coordinates (0..N*STEP).
 return (lx,lz)=>{
  if(lx<0||lz<0||lx>N*MAZE_STEP||lz>N*MAZE_STEP)return false;
  const onX=lx%MAZE_STEP===0,onZ=lz%MAZE_STEP===0;
  if(!onX&&!onZ)return false;
  const cx=Math.floor(lx/MAZE_STEP),cz=Math.floor(lz/MAZE_STEP);
  if(Math.abs(lx-MAZE_HALF)<=5.5&&Math.abs(lz-MAZE_HALF)<=5.5)return false; // central court
  if(onX&&onZ)return true;
  if(onX){if(lx===0||lx===N*MAZE_STEP)return true;return !open.has(k(cx-1,cz,cx,cz));}
  if(lz===0)return cx!==Math.floor(N/2);if(lz===N*MAZE_STEP)return cx!==Math.floor(N/2);
  return !open.has(k(cx,cz-1,cx,cz));
 };
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r).
export function createLandmarks({hash,base,clear,level}){
 const cells=new Map();
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  const L=LANDMARKS[r];let v;
  if(L&&hash(gx,gz,r,9501)<.55){
   const x=Math.round((gx+.25+hash(gx,gz,r,9503)*.5)*LANDMARK_CELL),z=Math.round((gz+.25+hash(gx,gz,r,9505)*.5)*LANDMARK_CELL);
   const G=base(r,x,z),W=level(r),a=hash(gx,gz,r,9507)*TAU;
   if(G>0&&(W===null||G>=W+3)&&G<=L.maxG&&clear(r,x,z,L.reach+10)){
    v={...L,x,z,G,cos:Math.cos(a),sin:Math.sin(a),seed:Math.floor(hash(gx,gz,r,9509)*1e9)};
    const rand=i=>hash(v.seed%100000,i,r,9511);
    if(L.id==='sand_maze')v.wall=mazeWalls(rand);
    if(L.id==='ice_spires'||L.id==='glow_grove')v.parts=Array.from({length:7},(_,i)=>{const t=i===0?0:rand(i*3)*TAU,d=i===0?0:8+rand(i*3+1)*14;return {x:Math.round(x+Math.cos(t)*d),z:Math.round(z+Math.sin(t)*d),s:rand(i*3+2)};});
    // Underground realm: stems keep off the dungeon markers and switchback
    // entrances (dark_dungeon_plan.js, 64-block sectors); caps may overhang.
    if(L.id==='glow_grove'){
     const c64=n=>{const q=((n%64)+64)%64;return q>32?q-64:q;};
     v.parts=v.parts.filter(p=>{const dx=c64(p.x),dz=c64(p.z);return !(Math.abs(dx)<=16&&Math.abs(dz)<=16)&&!(dx>=-8&&dx<=39&&dz>=-39&&dz<=9);});
     if(v.parts.length<3)v=undefined;
    }
   }
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 function near(r,x,z){
  const L=LANDMARKS[r];if(!L)return undefined;
  const gx=Math.floor(x/LANDMARK_CELL),gz=Math.floor(z/LANDMARK_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+2&&Math.abs(c.z-z)<=c.reach+2)return c;}
  return undefined;
 }
 // Level ground under the maze and the tower (blend over 10 blocks).
 function shape(r,x,z,h){
  const c=near(r,x,z);if(!c||h<0)return h;
  let d;
  if(c.id==='sand_maze'){const p=rot(c,x,z);d=Math.max(Math.abs(p.u),Math.abs(p.v))-(MAZE_HALF+2);}
  else if(c.id==='storm_tower')d=Math.hypot(x-c.x,z-c.z)-7;
  else return h;
  if(d>=10)return h;
  const t=Math.max(0,d)/10,w=t*t*(3-2*t);
  return Math.round(c.G*(1-w)+h*w);
 }
 // Column: [[y0,y1,block],...] (absolute y), barrel/light spots, or undefined.
 function column(r,x,z){
  const c=near(r,x,z);if(!c)return undefined;
  const out=[],G=c.G,d=Math.hypot(x-c.x,z-c.z),ang=Math.atan2(z-c.z,x-c.x);
  let barrel;
  switch(c.id){
   case 'wind_arch':{
    const {u,v}=rot(c,x,z);if(Math.abs(v)>3.2||Math.abs(u)>20)break;
    const outer=Math.sqrt(400-u*u),inner=Math.abs(u)<15?Math.sqrt(225-u*u):-40;
    out.push([G+Math.round(inner)+1,G+Math.round(outer)-1,'hakkai:windworn_sandstone'],[G+Math.round(outer),G+Math.round(outer),'minecraft:moss_block']);
    if(Math.round(u)===0&&Math.round(v)===0)barrel=G+1;
    break;
   }
   case 'mist_giant':{
    if(d<=4)out.push([G-2,G+38,'minecraft:dark_oak_log']);
    else if(d<=7.5&&Math.cos(ang*4+c.seed)>.55)out.push([G-1,G+Math.round((7.5-d)*2.4),'minecraft:dark_oak_log']);
    // Shelf fungus spiral up the trunk (rise 10 per turn) to the canopy.
    if(d>4&&d<=6.4){const turn=(((ang-c.cos)%TAU)+TAU)%TAU/TAU;for(let k=0;k<4;k++){const y=G+1+Math.round((turn+k)*10);if(y<=G+36)out.push([y,y,'minecraft:brown_mushroom_block']);}}
    if(d<=16){const f=(d/16)**2;out.push([G+34-Math.round(f*4),G+39-Math.round(f*6),'minecraft:dark_oak_leaves']);}
    if(x===c.x&&z===c.z)barrel=G+40;
    break;
   }
   case 'sand_maze':{
    const {u,v}=rot(c,x,z),lx=Math.round(u+MAZE_HALF),lz=Math.round(v+MAZE_HALF);
    if(lx<0||lz<0||lx>MAZE_N*MAZE_STEP||lz>MAZE_N*MAZE_STEP)break;
    out.push([G,G,'minecraft:smooth_sandstone']);
    if(c.wall(lx,lz))out.push([G+1,G+3,(lx+lz)%8===0?'minecraft:chiseled_sandstone':'minecraft:cut_sandstone'],[G+4,G+4,'minecraft:smooth_sandstone_slab']);
    if(lx===MAZE_HALF&&lz===MAZE_HALF)barrel=G+1;
    break;
   }
   case 'ice_spires':case 'glow_grove':{
    const ice=c.id==='ice_spires';
    for(const p of c.parts){
     const pd=Math.hypot(x-p.x,z-p.z);
     if(ice){const rad=3+p.s*2.5,H=20+Math.round(p.s*18);if(pd<=rad)out.push([G-2,G+Math.round(H*(1-pd/rad)**1.3),pd<rad*.4?'minecraft:blue_ice':'minecraft:packed_ice']);}
     else{
      const H=14+Math.round(p.s*12),cap=5+p.s*3;
      if(pd<=1.6)out.push([G-1,G+H-1,'minecraft:mushroom_stem']);
      if(pd<=cap){const e=pd/cap;out.push([G+H+Math.round(e*-2),G+H+Math.round(e*-2),'minecraft:shroomlight'],[G+H+1+Math.round(e*-2),G+H+2-Math.round(e*2),e>.8?'minecraft:warped_wart_block':'minecraft:red_mushroom_block']);}
     }
    }
    if(x===c.x&&z===c.z&&ice)barrel=G+1;
    if(!ice){const p=c.parts[0];if(x===p.x+3&&z===p.z)barrel=G+1;}
    break;
   }
   case 'storm_tower':{
    if(d<=5){
     const wall=d>=3.6,door=Math.abs(((ang-Math.atan2(c.sin,c.cos))+TAU+Math.PI)%TAU-Math.PI)<.45;
     if(wall){
      for(let y=G+1;y<=G+44;y+=8){const win=y>G+4&&Math.abs(Math.sin(ang*2))<.25;if(door&&y===G+1)out.push([G+4,G+8,'hakkai:thunderstone']);else if(win)out.push([y,y+4,'hakkai:thunderstone'],[y+6,Math.min(G+44,y+7),'hakkai:thunderstone']);else out.push([y,Math.min(G+44,y+7),'hakkai:thunderstone']);}
     }
     // Spiral stair (rise 7.4 per turn, headroom 7) and a hatch in the top
     // floor where the stair arrives.
     const turn=(((ang)%TAU)+TAU)%TAU/TAU,stair=d>=1.2&&d<3.6;
     if(stair)for(let k=0;k<6;k++){const y=G+Math.round((turn+k)*7.4);if(y>G&&y<=G+44)out.push([y,y,'minecraft:polished_blackstone']);}
     if(!(stair&&turn>.72))out.push([G+45,G+45,'minecraft:polished_blackstone_bricks']);
     if(Math.round(x)===c.x&&Math.round(z)===c.z)out.push([G+46,G+46,'minecraft:lightning_rod']);
     if(d>=3.6&&d<=5)out.push([G+46,G+46,'minecraft:polished_blackstone_wall']);
     if(x===c.x+2&&z===c.z)barrel=G+46;
    }
    break;
   }
   case 'time_ring':{
    const {u,v}=rot(c,x,z);if(Math.abs(v)>1.2||Math.abs(u)>22)break;
    const C=G+16,o=Math.sqrt(Math.max(0,484-u*u)),i=Math.abs(u)<19?Math.sqrt(361-u*u):0;
    const mat=Math.abs(v)<.6?'hakkai:clockstone':'minecraft:waxed_cut_copper';
    out.push([Math.round(C+i)+(i?1:0),Math.round(C+o),mat]);
    if(i)out.push([Math.round(C-o),Math.round(C-i)-1,mat]);
    if(Math.round(u)===0&&Math.round(v)===0)barrel=G+1;
    break;
   }
  }
  return out.length||barrel!==undefined?{parts:out,barrel,landmark:c}:undefined;
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/LANDMARK_CELL);gx<=Math.floor(x1/LANDMARK_CELL);gx++)for(let gz=Math.floor(z0/LANDMARK_CELL);gz<=Math.floor(z1/LANDMARK_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 return {near,shape,column,within};
}
