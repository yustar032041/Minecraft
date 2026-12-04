// Final terrain height for the seeded realms: the generator's own relief,
// then water systems (realm_hydrology.js), the blend toward the neighbouring
// realm near a border (realm_borders.js) and the smoothed road profile
// (realm_roads.js). Shared by seeded_worlds.js, tests and the audit.
import {createHydrology,protectList,WATER_LEVEL,shoreSurface} from './realm_hydrology.js';
import {borderBlend,blendsHeight,landBias} from './realm_borders.js';
import {createRoads,linkNetwork,ROAD_REACH} from './realm_roads.js';
import {createLayers} from './realm_layers.js';
import {createLandmarks} from './realm_landmarks.js';
import {FRONTIER_SITES,SKY_FRONTIER_SITES} from './natural_sites.js';
export const DEEP_SITES=Object.freeze([[[544,-160],[704,0],[864,160]],[[544,160],[704,-32],[864,-160]],[[544,-160],[704,64],[864,160]],[[544,160],[704,-64],[864,-160]],[[544,-160],[704,0],[864,160]],[[544,160],[704,-32],[864,-160]],[[544,-160],[704,64],[864,160]],[[544,160],[704,-64],[864,-160]]]);
export const RECORD_OFFSETS=Object.freeze([[22,0],[-18,19],[-20,-21]]);
// The 72 expedition record points (9 per realm), as in expedition_records.js.
export function recordPoints(places=[]){
 const out=[];
 for(let r=0;r<8;r++){
  const base=places.find(s=>s.id===r+1);
  if(base)RECORD_OFFSETS.forEach(([dx,dz],i)=>out.push({r,index:i,x:base.x+dx,z:base.z+dz}));
  (r===6?SKY_FRONTIER_SITES:FRONTIER_SITES).forEach(([x,z],i)=>out.push({r,index:3+i,x,z}));
  DEEP_SITES[r].forEach(([x,z],i)=>out.push({r,index:6+i,x,z}));
 }
 return out;
}
// site(r,x,z,h): optional final ground blend around built sites, applied
// before the road profile so roads meet the sites' level ground.
export function createWorldShape({noise,hash,places=[],site}){
 const records=recordPoints(places);
 const hydro=createHydrology({noise,protect:protectList(places,records.map(p=>({r:p.r,x:p.x,z:p.z,inner:26,fade:60})))});
 const stopsOf=r=>[...places.filter(s=>s.dim===r&&s.id!==0).map(s=>({x:s.x,z:s.z,name:s.name})),...records.filter(p=>p.r===r).map(p=>({x:p.x,z:p.z}))];
 const roads=createRoads({stopsOf,hash,level:r=>WATER_LEVEL[r]??null});
 // raw(r,x,z): the generator's height before these steps (-1 = void).
 function blended(r,x,z,raw){
  let h=hydro.shape(r,x,z,raw(r,x,z));
  const b=borderBlend(r,x);
  if(b&&h>0&&blendsHeight(r,b.other)){const o=hydro.shape(b.other,b.mapX,z,raw(b.other,b.mapX,z));if(o>0)h=Math.round(h*(1-b.w)+o*b.w);}
  return site&&r!==6?site(r,x,z,h):h;
 }
 // Sky islets and sinkholes (realm_layers.js) keep clear of roads, water,
 // protected points (sites, records, borders, groves) and each other's
 // anchors. Their base heights come from the latest raw height function.
 let lastRaw;
 const clear=(r,x,z,rad)=>{
  const W=WATER_LEVEL[r];
  for(let dx=-rad;dx<=rad;dx+=4)for(let dz=-rad;dz<=rad;dz+=4){
   if(dx*dx+dz*dz>rad*rad)continue;
   const xx=x+dx,zz=z+dz;
   if((r===5?hydro.protectMask(r,xx,zz):hydro.mask(r,xx,zz))<1||roads.near(r,xx,zz).length)return false;
   const h=blended(r,xx,zz,lastRaw);if(h<0||(W!=null&&h<W+2))return false;
  }
  for(const [dx,dz] of [[0,ROAD_REACH*3],[0,-ROAD_REACH*3],[ROAD_REACH*3,0],[-ROAD_REACH*3,0]])if(roads.near(r,x+dx*(rad/10+1),z+dz*(rad/10+1)).length)return false;
  return true;
 };
 const base=(r,x,z)=>blended(r,x,z,lastRaw),level=r=>WATER_LEVEL[r]??null;
 const landmarks=createLandmarks({hash,base,clear,level});
 // Islets and sinkholes also keep away from the large landmarks.
 const clearOfLandmarks=(r,x,z,rad)=>[[0,0],[rad,0],[-rad,0],[0,rad],[0,-rad]].every(([dx,dz])=>!landmarks.near(r,x+dx,z+dz))&&clear(r,x,z,rad);
 const layers=createLayers({hash,base,clear:clearOfLandmarks,level});
 function finish(r,x,z,raw){
  lastRaw=raw;
  const h=landmarks.shape(r,x,z,layers.shape(r,x,z,blended(r,x,z,raw)));
  return roads.smooth(r,x,z,h,(xx,zz)=>blended(r,xx,zz,raw));
 }
 // Sky realm: islands grow denser near the borders and always form around
 // its record points (discovery needs ground within 16 blocks).
 // Cloud causeways (雲の渡り): strips of island ground along the same link
 // layout as the roads, so every sky place is reachable on foot.
 const anchors=records.filter(p=>p.r===6);
 let sky;
 function skyLinks(){
  if(sky)return sky;
  const net=linkNetwork(6,stopsOf(6),hash),g=new Map();
  for(const e of net.edges)for(let k=1;k<e.points.length;k++){
   const p=e.points[k-1],q=e.points[k];
   for(let gx=Math.floor((Math.min(p.x,q.x)-8)/64);gx<=Math.floor((Math.max(p.x,q.x)+8)/64);gx++)for(let gz=Math.floor((Math.min(p.z,q.z)-8)/64);gz<=Math.floor((Math.max(p.z,q.z)+8)/64);gz++){const key=`${gx},${gz}`;if(!g.has(key))g.set(key,[]);g.get(key).push([p,q]);}
  }
  return sky={net,g};
 }
 function causeway(x,z){
  let best=Infinity;
  for(const [p,q] of skyLinks().g.get(`${Math.floor(x/64)},${Math.floor(z/64)}`)??[]){
   const vx=q.x-p.x,vz=q.z-p.z,l2=vx*vx+vz*vz||1,t=Math.max(0,Math.min(1,((x+.5-p.x)*vx+(z+.5-p.z)*vz)/l2));
   best=Math.min(best,Math.hypot(x+.5-(p.x+vx*t),z+.5-(p.z+vz*t)));
  }
  return best;
 }
 function skyBias(x,z){
  let b=landBias(x);
  for(const p of anchors){const d=Math.hypot(x-p.x,z-p.z);if(d<34)b=Math.max(b,1.2*(1-Math.max(0,d-14)/20));}
  const c=causeway(x,z);if(c<6)b=Math.max(b,1.2*(1-Math.max(0,c-2.5)/3.5));
  return b;
 }
 // Bridge deck height over water at (x,z): the road profile, never below
 // level+1, so a river gorge gets a tall bridge rather than a drop.
 function deck(r,x,z,raw){
  const list=roads.near(r,x,z),W=WATER_LEVEL[r];if(!list.length||W==null)return undefined;
  return Math.max(W+1,Math.round(roads.surfaceAt(r,list,(xx,zz)=>blended(r,xx,zz,raw))));
 }
 return {finish,blended,deck,hydro,roads,layers,landmarks,records,skyBias,skyLinks,causeway,level:r=>WATER_LEVEL[r],shore:shoreSurface};
}
