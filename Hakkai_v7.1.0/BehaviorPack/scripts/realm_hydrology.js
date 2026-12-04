// Water systems for the seeded eight realms (八界の水系).
//
// Pure terrain shaping and water planning, shared by seeded_worlds.js, the
// tests and the reachability audit. Every realm with water has one water
// level, so rivers, lakes and seas are one connected surface: rivers run in
// valleys carved down to it, join each other, fill basins as lakes and open
// into the western inland sea and the south-eastern open sea. Springs are
// where a river fades out. Nothing here touches blocks: the generator places
// water only behind verified solid banks (see waterPass).
export const WATER_LEVEL=Object.freeze([74,70,56,76,72,66,null,69]);
const PROFILE=Object.freeze([
 Object.freeze({river:1,trib:1,lake:.5,macro:true,name:'草原'}),
 Object.freeze({river:1,trib:1.15,lake:.45,macro:true,name:'霧の森'}),
 Object.freeze({river:.42,trib:.3,lake:.6,macro:true,name:'砂の回廊'}),
 Object.freeze({river:.9,trib:.8,lake:.4,macro:true,name:'氷の鏡湖'}),
 Object.freeze({river:.9,trib:.55,lake:.62,macro:true,name:'雷の断崖'}),
 Object.freeze({river:.7,trib:.45,lake:.47,macro:false,name:'闇の地下庭園'}),
 null,
 Object.freeze({river:.8,trib:.6,lake:.55,macro:true,name:'時の終着駅'})
]);
export const FROZEN_REALM=3,FROZEN_TOP='hakkai:mirror_ice';
export const hasWater=r=>Number.isInteger(r)&&WATER_LEVEL[r]!=null;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const sm=t=>{t=clamp(t);return t*t*(3-2*t);};
export const smoothstep=sm;

// Points that must stay dry: realm sites, the 72 record points, the old
// expedition areas and the starting area. inner: no water shaping at all;
// fade: distance over which the shaping returns.
export function protectList(places=[],extra=[]){
 const out=Array.from({length:8},()=>[]);
 const add=(r,x,z,inner,fade=72)=>{if(Number.isInteger(r)&&r>=0&&r<8&&Number.isFinite(x)&&Number.isFinite(z))out[r].push({x,z,inner,fade});};
 for(const s of places)if(Number.isInteger(s?.dim)&&s.dim<8)add(s.dim,s.x,s.z,(Number(s.size)||45)/2+28);
 for(const p of extra)add(p.r,p.x,p.z,p.inner??24,p.fade??64);
 for(let r=0;r<8;r++){add(r,48,0,90,80);add(r,352,0,110,60);}
 return out;
}

// extra(r,x,z): further protection computed on demand (the great gates and
// relic sites of realm_monuments.js); bare calls leave it out.
export function createHydrology({noise,protect=protectList(),extra}){
 // Protected points only (sites, records, the starting areas, monuments).
 const protectMask=(r,x,z,bare=false)=>{
  let m=extra&&!bare?extra(r,x,z):1;if(m<=0)return 0;
  for(const p of protect[r]??[]){
   const reach=p.inner+p.fade;if(Math.abs(x-p.x)>reach||Math.abs(z-p.z)>reach)continue;
   const d=Math.hypot(x-p.x,z-p.z);if(d>=reach)continue;
   m=Math.min(m,sm((d-p.inner)/p.fade));if(m<=0)return 0;
  }
  return m;
 };
 const mask=(r,x,z,bare=false)=>{
  let m=protectMask(r,x,z,bare);if(m<=0)return 0;
  // The dark realm's dungeon markers and switchback entrances (64-block
  // sectors, dark_dungeon_plan.js) stay dry.
  if(r===5){
   const c=v=>{const q=((v%64)+64)%64;return q>32?q-64:q;},dx=c(x),dz=c(z);
   m=Math.min(m,sm((Math.max(Math.abs(dx),Math.abs(dz))-12)/8));
   const out=Math.hypot(Math.max(-4-dx,dx-35,0),Math.max(-35-dz,dz-5,0));m=Math.min(m,sm(out/8));
   if(m<=0)return 0;
  }
  // The time realm's moon-bamboo groves (FUSHI shrines) stay dry.
  if(r===7)m=Math.min(m,1-sm((noise(x,z,190,7,1181)-.1)/.12));
  return m;
 };
 // Macro regions: northern highlands, southern wetlands, the western inland
 // sea and the south-eastern open sea. Returns the adjusted height.
 function macro(r,x,z,h,W){
  let g=h;
  const north=sm((-650-z)/500);if(north>0)g+=north*(14+8*noise(x,z,160,r,8201));
  const wet=r<=1?sm((z-1650)/450):0;
  if(wet>0){if(g>W+1)g-=wet*(g-W-1)*.85;if(wet>.5)g-=wet*Math.max(0,noise(x,z,38,r,8203))*7;}
  const coast=-760+noise(z,r*97,260,r,8207)*170;
  const west=sm((coast-x)/520)*(1-sm((-2350-x)/380));
  if(west>0){const floor=W-14+noise(x,z,70,r,8209)*5;g+=(floor-g)*west;}
  const open=sm((Math.min(x,z)-1950)/520)*(1-sm((x-2650)/350));
  if(open>0){const floor=W-19+noise(x,z,80,r,8211)*4;g+=(floor-g)*open;}
  return g;
 }
 // River field: two warped noise contours (main rivers and tributaries).
 function river(r,x,z){
  const P=PROFILE[r];if(!P)return undefined;
  const wx=noise(x,z,190,r,8151)*55,wz=noise(x,z,190,r,8153)*55;
  const a=noise(x+wx,z+wz,300,r,8101),b=noise(x-wz*.8,z+wx*.8,160,r,8111);
  const fa=clamp((noise(x,z,800,r,8131)+(P.river-.5)*1.4)*2.2),fb=clamp((noise(x,z,420,r,8121)+(P.trib-.6)*1.4)*2.2);
  const wa=.032*fa,wb=.026*fb;
  const da=wa>.004?Math.abs(a)/wa:Infinity,db=wb>.004?Math.abs(b)/wb:Infinity;
  return da<=db?{d:da,depth:3,main:true}:{d:db,depth:2,main:false};
 }
 function lake(r,x,z){
  const P=PROFILE[r];if(!P)return undefined;
  const L=noise(x,z,240,r,8141)*.7+noise(x,z,95,r,8147)*.3;
  return {L,edge:P.lake};
 }
 function shape(r,x,z,h,bare=false){
  const W=WATER_LEVEL[r];if(W==null||h<0)return h;
  const m=mask(r,x,z,bare);
  // Protected ground is lifted clear of the water level instead.
  const dry=v=>v<W+1?Math.round(v+(W+1-v)*(1-m)):v;
  if(m<=0)return dry(h);
  const P=PROFILE[r];let g=P.macro?macro(r,x,z,h,W):h;
  const lk=lake(r,x,z),shore=lk.edge-.14;
  if(lk.L>shore){
   if(lk.L<lk.edge){if(g>W+1)g=W+1+(g-W-1)*(1-sm((lk.L-shore)/.14));}
   else g=Math.min(g,W-1-Math.round((lk.L-lk.edge)*40));
  }
  const rv=river(r,x,z);
  if(rv&&rv.d<1)g=Math.min(g,W-1-Math.round(rv.depth*(1-rv.d*rv.d)));
  else if(rv&&rv.d<7&&g>W+1)g=W+1+(g-W-1)*sm((rv.d-1)/6);
  return dry(Math.round(Math.max(46,Math.min(145,h+(g-h)*m))));
 }
 // What a place is, for guides and the audit.
 function feature(r,x,z,top){
  const W=WATER_LEVEL[r];if(W==null||!(top<W))return undefined;
  const rv=river(r,x,z);if(rv&&rv.d<1)return rv.main?'川':'支流';
  const lk=lake(r,x,z);if(lk&&lk.L>=lk.edge)return '湖';
  if(PROFILE[r].macro&&(x< -900||Math.min(x,z)>1900))return '海';
  return z>1650&&r<=1?'湿地':'池';
 }
 return {shape,mask,protectMask,river,lake,feature};
}

// Bed, beach and marsh materials. Returns {top,sub} or undefined (keep the
// realm's own surface).
const BED=[['minecraft:sand','minecraft:gravel','minecraft:clay'],['minecraft:mud','minecraft:clay','minecraft:gravel'],['minecraft:sand','minecraft:sand','minecraft:red_sand'],['minecraft:gravel','minecraft:sand','minecraft:clay'],['minecraft:gravel','minecraft:tuff','minecraft:gravel'],['minecraft:clay','minecraft:gravel','minecraft:moss_block'],null,['minecraft:sand','minecraft:clay','minecraft:gravel']];
const BEACH=['minecraft:sand','minecraft:mud','minecraft:sand','minecraft:snow_block','minecraft:gravel','minecraft:clay',null,'minecraft:sand'];
export function shoreSurface(r,x,z,top,pick){
 const W=WATER_LEVEL[r];if(W==null||top>W+1)return undefined;
 if(top<W){const list=BED[r],t=list[Math.min(2,Math.floor(pick*3))];return {top:t,sub:t==='minecraft:sand'||t==='minecraft:red_sand'?'minecraft:sandstone':t==='minecraft:gravel'?'minecraft:stone':t};}
 if((r===0||r===1)&&z>1650)return {top:'minecraft:mud',sub:'minecraft:mud'};
 const t=BEACH[r];return {top:t,sub:t==='minecraft:sand'?'minecraft:sandstone':t==='minecraft:snow_block'?'minecraft:packed_ice':t};
}

// Decide which columns may hold water this pass.
// own: candidate water columns in the chunk being finished, {x,z,bed},
//   already verified empty (air/water) between bed+1 and the level.
// foreign: dam columns in neighbouring generated chunks touching this one.
// kind(x,y,z): 'solid' | 'water' | 'other' for real blocks.
// A column holds water only if every side is water planned now, solid, or
// existing water at every height it fills. Unsafe own columns become dams
// (solid), so they never make another column unsafe; a dam is opened later
// when the chunk beside it is generated and checked.
export function waterPass({own=[],foreign=[],level,kind}){
 const all=new Map();for(const c of [...own,...foreign])all.set(`${c.x},${c.z}`,c);
 const safe=c=>{
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const x=c.x+dx,z=c.z+dz;if(all.has(`${x},${z}`))continue;
   for(let y=c.bed+1;y<=level;y++){const k=kind(x,y,z);if(k!=='solid'&&k!=='water')return false;}
  }
  return true;
 };
 const water=[],dam=[],open=[];
 for(const c of own)(safe(c)?water:dam).push(c);
 for(const c of foreign)if(safe(c))open.push(c);
 return {water,dam,open};
}
