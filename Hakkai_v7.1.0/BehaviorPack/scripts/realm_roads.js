// Roads of the seeded realms (八界の街道・枝道・環状路).
//
// Each realm gets a road network joining its stops: realm sites, the record
// points of the 72 expedition discoveries, the old expedition grounds and
// the two walkable borders. Every stop is joined to its two nearest stops
// (at least two directions), all stops are also joined in a ring that comes
// back to where it started, and the westernmost and easternmost stops lead
// on to the borders. Roads follow the terrain with a smoothed profile,
// cross water on bridges, and carry a lantern post every POST_EVERY blocks.
import {BORDER_X} from './realm_hydrology.js';
export const ROAD_REALMS=Object.freeze([0,1,2,3,4,5,7]);
export const ROAD_HALF=1.6, ROAD_REACH=4.5, POST_EVERY=72, CELL=64;
export const ROAD_TOP=Object.freeze(['minecraft:dirt_path','minecraft:packed_mud','minecraft:smooth_sandstone','minecraft:polished_diorite','minecraft:polished_tuff','minecraft:polished_deepslate',null,'minecraft:waxed_cut_copper']);
export const ROAD_DECK=Object.freeze(['minecraft:stone_bricks','minecraft:mud_bricks','minecraft:smooth_sandstone','minecraft:spruce_planks','minecraft:polished_tuff','minecraft:polished_deepslate',null,'minecraft:waxed_cut_copper']);
export const ROAD_POST=Object.freeze(['minecraft:oak_fence','minecraft:dark_oak_fence','minecraft:acacia_fence','minecraft:spruce_fence','minecraft:mangrove_fence','minecraft:warped_fence',null,'minecraft:cherry_fence']);
export const ROAD_LIGHT=Object.freeze(['minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:soul_lantern',null,'minecraft:lantern']);

// stops: [{x,z,name?}] for this realm (borders are added here).
export function roadNetwork(r,stops,hash){
 if(!ROAD_REALMS.includes(r))return {nodes:[],edges:[]};
 return linkNetwork(r,stops,hash);
}
// The same layout for any realm (the sky realm uses it for island causeways).
export function linkNetwork(r,stops,hash){
 const nodes=[];
 for(const s of stops){if(!Number.isFinite(s?.x)||!Number.isFinite(s?.z))continue;if(nodes.some(n=>Math.hypot(n.x-s.x,n.z-s.z)<48))continue;nodes.push({x:Math.round(s.x),z:Math.round(s.z),name:s.name});}
 const pairs=new Set(),edges=[];
 const link=(i,j,kind)=>{if(i===j)return;const k=i<j?`${i}-${j}`:`${j}-${i}`;if(pairs.has(k))return;pairs.add(k);edges.push({a:nodes[i],b:nodes[j],kind});};
 nodes.forEach((n,i)=>{nodes.map((m,j)=>[j,Math.hypot(m.x-n.x,m.z-n.z)]).filter(([j])=>j!==i).sort((p,q)=>p[1]-q[1]).slice(0,2).forEach(([j])=>link(i,j,'branch'));});
 if(nodes.length>=3){
  const cx=nodes.reduce((s,n)=>s+n.x,0)/nodes.length,cz=nodes.reduce((s,n)=>s+n.z,0)/nodes.length;
  const order=nodes.map((n,i)=>[i,Math.atan2(n.z-cz,n.x-cx)]).sort((p,q)=>p[1]-q[1]).map(([i])=>i);
  order.forEach((i,k)=>link(i,order[(k+1)%order.length],'ring'));
 }
 if(nodes.length){
  const east=nodes.reduce((a,n,i)=>n.x>nodes[a].x?i:a,0),west=nodes.reduce((a,n,i)=>n.x<nodes[a].x?i:a,0);
  nodes.push({x:BORDER_X,z:0,name:'東の界境',gate:true});link(east,nodes.length-1,'trunk');
  nodes.push({x:-BORDER_X,z:0,name:'西の界境',gate:true});link(west,nodes.length-1,'trunk');
 }
 // Gentle bends: a broad arc and a small meander, sampled every 6 blocks.
 edges.forEach((e,i)=>{
  const dx=e.b.x-e.a.x,dz=e.b.z-e.a.z,L=Math.hypot(dx,dz)||1,nx=-dz/L,nz=dx/L;
  const bend=Math.max(-120,Math.min(120,(hash(e.a.x+e.b.x,e.a.z+e.b.z,r,9301)-.5)*.25*L)),phase=hash(e.a.x,e.b.z,r,9307)*6.28;
  const steps=Math.max(2,Math.ceil(L/6)),pts=[];
  for(let k=0;k<=steps;k++){const t=k/steps,end=t===0||t===1,off=end?0:Math.sin(Math.PI*t)*bend+Math.sin(t*L/70+phase)*5*Math.sin(Math.PI*t);pts.push({x:e.a.x+dx*t+nx*off,z:e.a.z+dz*t+nz*off});}
  e.id=i;e.points=pts;
 });
 return {nodes,edges};
}

// Road grade: at most GRADE blocks of rise per block along the road, so the
// surface is always walkable (one-block steps at most) without placing blocks.
export const GRADE=.4, PROFILE_STEP=3;
// Cut-and-fill profile: the mean of the lower (carve) and upper (fill)
// GRADE-Lipschitz envelopes of the sampled heights, ends pinned to the
// junction heights. Pure; exported for tests.
// pins: [{i,h}] interior indices that must take height h (road crossings),
// applied as a piecewise-linear correction between consecutive pins.
export function gradeProfile(heights,step=PROFILE_STEP,grade=GRADE,pins=[]){
 const n=heights.length;if(!n)return [];
 const g=grade*step,lo=heights.slice(),hi=heights.slice();
 for(let i=1;i<n;i++){lo[i]=Math.min(lo[i],lo[i-1]+g);hi[i]=Math.max(hi[i],hi[i-1]-g);}
 for(let i=n-2;i>=0;i--){lo[i]=Math.min(lo[i],lo[i+1]+g);hi[i]=Math.max(hi[i],hi[i+1]-g);}
 const q=lo.map((v,i)=>(v+hi[i])/2);
 if(n<2)return [heights[0]];
 const fix=[{i:0,d:heights[0]-q[0]}];
 for(const p of [...pins].sort((a,b)=>a.i-b.i))if(p.i>fix[fix.length-1].i&&p.i<n-1)fix.push({i:p.i,d:p.h-q[p.i]});
 fix.push({i:n-1,d:heights[n-1]-q[n-1]});
 let k=0;
 return q.map((v,i)=>{while(k<fix.length-2&&i>fix[k+1].i)k++;const a=fix[k],b=fix[k+1],t=(i-a.i)/((b.i-a.i)||1);return v+a.d+(b.d-a.d)*t;});
}
export function createRoads({stopsOf,hash,level=()=>null}){
 const nets=new Map(),grids=new Map(),profiles=new Map(),crossMaps=new Map();
 // Where two roads cross: edgeId -> [{s,x,z}] (away from the end nodes).
 function crossings(r){
  if(crossMaps.has(r))return crossMaps.get(r);
  const out=new Map(),seen=new Set();
  for(const list of grid(r).values())for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
   const A=list[a],B=list[b];if(A.edge===B.edge)continue;
   const rx=A.q.x-A.p.x,rz=A.q.z-A.p.z,sx=B.q.x-B.p.x,sz=B.q.z-B.p.z,den=rx*sz-rz*sx;if(Math.abs(den)<1e-9)continue;
   const t=((B.p.x-A.p.x)*sz-(B.p.z-A.p.z)*sx)/den,u=((B.p.x-A.p.x)*rz-(B.p.z-A.p.z)*rx)/den;
   if(t<0||t>1||u<0||u>1)continue;
   const x=A.p.x+rx*t,z=A.p.z+rz*t,key=`${A.edge}:${B.edge}:${Math.round(x)},${Math.round(z)}`;if(seen.has(key))continue;seen.add(key);
   for(const [g,f] of [[A,t],[B,u]]){if(!out.has(g.edge))out.set(g.edge,[]);out.get(g.edge).push({s:g.s+g.len*f,x,z});}
  }
  crossMaps.set(r,out);return out;
 }
 function net(r){
  if(!nets.has(r))nets.set(r,roadNetwork(r,stopsOf(r),hash));
  return nets.get(r);
 }
 function grid(r){
  if(grids.has(r))return grids.get(r);
  const g=new Map();
  for(const e of net(r).edges){
   let s=0;
   for(let k=1;k<e.points.length;k++){
    const p=e.points[k-1],q=e.points[k],len=Math.hypot(q.x-p.x,q.z-p.z),seg={p,q,len,s,edge:e.id,kind:e.kind};s+=len;
    const x0=Math.floor((Math.min(p.x,q.x)-ROAD_REACH)/CELL),x1=Math.floor((Math.max(p.x,q.x)+ROAD_REACH)/CELL);
    const z0=Math.floor((Math.min(p.z,q.z)-ROAD_REACH)/CELL),z1=Math.floor((Math.max(p.z,q.z)+ROAD_REACH)/CELL);
    for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++){const k2=`${gx},${gz}`;if(!g.has(k2))g.set(k2,[]);g.get(k2).push(seg);}
   }
  }
  grids.set(r,g);return g;
 }
 // Nearest road within ROAD_REACH: {d (blocks from the centre line), s
 // (distance along the road), edge, kind}.
 function at(r,x,z){return near(r,x,z)[0];}
 // Every road within ROAD_REACH, nearest point per edge, nearest first.
 function near(r,x,z){
  if(!ROAD_REALMS.includes(r))return [];
  const list=grid(r).get(`${Math.floor(x/CELL)},${Math.floor(z/CELL)}`);if(!list)return [];
  const per=new Map();
  for(const g of list){
   const vx=g.q.x-g.p.x,vz=g.q.z-g.p.z,l2=vx*vx+vz*vz||1;
   const t=Math.max(0,Math.min(1,((x+.5-g.p.x)*vx+(z+.5-g.p.z)*vz)/l2));
   const d=Math.hypot(x+.5-(g.p.x+vx*t),z+.5-(g.p.z+vz*t));
   const best=per.get(g.edge);
   if(d<=ROAD_REACH&&(!best||d<best.d))per.set(g.edge,{d,s:g.s+g.len*t,edge:g.edge,kind:g.kind,side:Math.sign(vx*(z+.5-g.p.z)-vz*(x+.5-g.p.x))});
  }
  return [...per.values()].sort((a,b)=>a.d-b.d);
 }
 // Road surface height at a column; where roads run side by side or meet,
 // their profiles blend by distance so the surface has no seams.
 function surfaceAt(r,list,sample){
  if(list.length===1)return roadHeight(r,list[0],sample);
  let sum=0,wt=0;for(const road of list){const w=(ROAD_REACH+.01-road.d)**2;sum+=roadHeight(r,road,sample)*w;wt+=w;}
  return sum/wt;
 }
 // Height of the road surface along an edge (sample: base height). Water
 // columns count as the bridge deck (level+1).
 function profile(r,edgeId,sample){
  const key=`${r}:${edgeId}`;if(profiles.has(key))return profiles.get(key);
  const e=net(r).edges[edgeId],W=level(r),cum=[0];
  for(let k=1;k<e.points.length;k++)cum.push(cum[k-1]+Math.hypot(e.points[k].x-e.points[k-1].x,e.points[k].z-e.points[k-1].z));
  const L=cum[cum.length-1],n=Math.max(2,Math.ceil(L/PROFILE_STEP)+1),hs=[];let seg=1;
  for(let i=0;i<n;i++){
   const s=Math.min(L,i*L/(n-1));while(seg<cum.length-1&&cum[seg]<s)seg++;
   const p=e.points[seg-1],q=e.points[seg],t=(s-cum[seg-1])/((cum[seg]-cum[seg-1])||1);
   let h=sample(Math.floor(p.x+(q.x-p.x)*t),Math.floor(p.z+(q.z-p.z)*t));
   if(h<0)h=hs.length?hs[hs.length-1]:88;
   if(W!==null&&h<W+1)h=W+1;
   hs.push(h);
  }
  // Crossing roads share one height there.
  const pins=[];
  for(const c of crossings(r).get(edgeId)??[]){
   if(c.s<12||c.s>L-12)continue;
   let h=sample(Math.floor(c.x),Math.floor(c.z));if(h<0)continue;if(W!==null&&h<W+1)h=W+1;
   pins.push({i:Math.round(c.s/(L/(n-1))),h});
  }
  const out={L,step:L/(n-1),q:gradeProfile(hs,L/(n-1),GRADE,pins)};
  profiles.set(key,out);if(profiles.size>512)profiles.delete(profiles.keys().next().value);
  return out;
 }
 function roadHeight(r,road,sample){
  const p=profile(r,road.edge,sample),f=Math.max(0,Math.min(p.q.length-1,road.s/p.step)),i=Math.floor(f),j=Math.min(p.q.length-1,i+1);
  return p.q[i]+(p.q[j]-p.q[i])*(f-i);
 }
 // Final height under and beside a road: the road profile on the road,
 // blending back to the terrain across the shoulders. Water stays water
 // (the generator lays a deck at level+1 over it).
 function smooth(r,x,z,h,sample){
  const list=near(r,x,z),road=list[0];if(!road||h<0)return h;
  const W=level(r);if(W!==null&&h<W)return h;
  const w=1-Math.max(0,Math.min(1,(road.d-ROAD_HALF)/(ROAD_REACH-ROAD_HALF)));
  let target=surfaceAt(r,list,sample);if(W!==null)target=Math.max(target,W);
  return Math.round(h+(target-h)*w*w*(3-2*w));
 }
 // What the generator writes for a column: road 'surface' (a deck over
 // water, with a 'pier' every 16 blocks under a tall bridge), the bridge
 // 'rail' beside it, and/or a lantern 'post' beside the road.
 function column(r,x,z){
  const road=at(r,x,z);if(!road)return undefined;
  if(road.d<=ROAD_HALF)return {surface:true,road,pier:road.d<=.75&&(road.s%16)<1.1};
  if(road.d<=ROAD_HALF+1)return {rail:true,road,post:road.side>0&&road.d>2.4&&road.s>8&&(road.s%POST_EVERY)<1};
  if(road.side>0&&road.d>2.4&&road.d<=3.4&&road.s>8&&(road.s%POST_EVERY)<1)return {post:true,road};
  return undefined;
 }
 return {net,at,near,smooth,column,roadHeight,surfaceAt};
}
