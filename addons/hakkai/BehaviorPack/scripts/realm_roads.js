// Roads of the seeded realms (八界の街道・枝道・環状路).
//
// Each realm gets a road network joining its stops: realm sites, the record
// points of the 72 expedition discoveries, the old expedition grounds and
// the great gate and the central relic sites (realm_monuments.js). Every stop
// is joined to its two nearest stops (at least two directions), all stops are
// also joined in a ring that comes back to where it started, and a trunk road
// leads from the nearest stop to the great gate. Roads bend around the
// monuments' keep-out circles (obstacles), follow the terrain with a
// smoothed profile, cross water on bridges, and carry a lantern post every
// POST_EVERY blocks.
export const ROAD_REALMS=Object.freeze([0,1,2,3,4,5,7]);
export const ROAD_HALF=1.6, ROAD_REACH=4.5, POST_EVERY=72, CELL=64, NODE_CLEAR=24, PARALLEL_RUN=3, PARALLEL_FREE=40;
export const ROAD_TOP=Object.freeze(['minecraft:grass_path','minecraft:packed_mud','minecraft:smooth_sandstone','minecraft:polished_diorite','minecraft:polished_tuff','minecraft:polished_deepslate',null,'minecraft:waxed_cut_copper']);
export const ROAD_DECK=Object.freeze(['minecraft:stone_bricks','minecraft:mud_bricks','minecraft:smooth_sandstone','minecraft:spruce_planks','minecraft:polished_tuff','minecraft:polished_deepslate',null,'minecraft:waxed_cut_copper']);
export const ROAD_POST=Object.freeze(['minecraft:oak_fence','minecraft:dark_oak_fence','minecraft:acacia_fence','minecraft:spruce_fence','minecraft:mangrove_fence','minecraft:warped_fence',null,'minecraft:cherry_fence']);
export const ROAD_LIGHT=Object.freeze(['minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:lantern','minecraft:soul_lantern',null,'minecraft:lantern']);

// stops: [{x,z,name?,gate?,relic?}] for this realm; obstacles: [{x,z,R}]
// circles roads keep out of (an edge that starts or ends inside one ignores
// it).
export function roadNetwork(r,stops,hash,obstacles=[]){
 if(!ROAD_REALMS.includes(r))return {nodes:[],edges:[]};
 return linkNetwork(r,stops,hash,obstacles);
}
// Push a polyline out of circles: each point inside goes to the circle's
// edge along the chord's normal, on the side the line already passes (one
// side per circle, so the detour is one smooth arc), then gaps are filled
// again. Pure; exported for tests.
export function detour(pts,obstacles,maxGap=6){
 if(pts.length<2||!obstacles.length)return pts;
 const a=pts[0],b=pts[pts.length-1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1,tx=dx/L,tz=dz/L,nx=-tz,nz=tx;
 const use=obstacles.filter(o=>Math.hypot(a.x-o.x,a.z-o.z)>o.R&&Math.hypot(b.x-o.x,b.z-o.z)>o.R&&pts.some(p=>Math.hypot(p.x-o.x,p.z-o.z)<o.R));
 if(!use.length)return pts;
 let out=pts;
 for(let pass=0;pass<3;pass++){
  for(const o of use){
   // The side: where the line's closest point lies relative to the centre.
   let best,bd=Infinity;for(const p of out){const d=Math.hypot(p.x-o.x,p.z-o.z);if(d<bd){bd=d;best=p;}}
   if(bd>=o.R)continue;
   const side=Math.sign((best.x-o.x)*nx+(best.z-o.z)*nz)||1;
   out=out.map((p,k)=>{if(k===0||k===out.length-1)return p;const ux=p.x-o.x,uz=p.z-o.z;if(ux*ux+uz*uz>=o.R*o.R)return p;
    const al=ux*tx+uz*tz,pe=ux*nx+uz*nz,want=side*Math.sqrt(Math.max(0,o.R*o.R-al*al))*1.0001;
    return Math.sign(pe)===side&&Math.abs(pe)>=Math.abs(want)?p:{x:p.x+nx*(want-pe),z:p.z+nz*(want-pe)};});
  }
  const dense=[out[0]];
  for(let k=1;k<out.length;k++){const p=out[k-1],q=out[k],n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/maxGap);for(let i=1;i<=n;i++)dense.push(i===n?q:{x:p.x+(q.x-p.x)*i/n,z:p.z+(q.z-p.z)*i/n});}
  out=dense;
 }
 return out;
}
// The same layout for any realm (the sky realm uses it for island causeways).
export function linkNetwork(r,stops,hash,obstacles=[]){
 const nodes=[];
 for(const s of stops){if(!Number.isFinite(s?.x)||!Number.isFinite(s?.z))continue;if(nodes.some(n=>Math.hypot(n.x-s.x,n.z-s.z)<48))continue;nodes.push({x:Math.round(s.x),z:Math.round(s.z),name:s.name,...(s.gate?{gate:true}:{}),...(s.relic?{relic:true}:{})});}
 const pairs=new Set(),edges=[];
 const link=(i,j,kind)=>{if(i===j)return;const k=i<j?`${i}-${j}`:`${j}-${i}`;if(pairs.has(k))return;pairs.add(k);edges.push({a:nodes[i],b:nodes[j],kind});};
 nodes.forEach((n,i)=>{nodes.map((m,j)=>[j,Math.hypot(m.x-n.x,m.z-n.z)]).filter(([j])=>j!==i).sort((p,q)=>p[1]-q[1]).slice(0,2).forEach(([j])=>link(i,j,'branch'));});
 if(nodes.length>=3){
  const cx=nodes.reduce((s,n)=>s+n.x,0)/nodes.length,cz=nodes.reduce((s,n)=>s+n.z,0)/nodes.length;
  const order=nodes.map((n,i)=>[i,Math.atan2(n.z-cz,n.x-cx)]).sort((p,q)=>p[1]-q[1]).map(([i])=>i);
  order.forEach((i,k)=>link(i,order[(k+1)%order.length],'ring'));
 }
 // The great gate also gets a trunk road from the nearest other stop.
 nodes.forEach((n,i)=>{
  if(!n.gate)return;
  let best=-1,bd=Infinity;nodes.forEach((m,j)=>{if(j===i||m.gate)return;const d=Math.hypot(m.x-n.x,m.z-n.z);if(d<bd){bd=d;best=j;}});
  if(best>=0)link(best,i,'trunk');
 });
 // Gentle bends: a broad arc and a small meander, sampled every 6 blocks.
 edges.forEach((e,i)=>{
  const dx=e.b.x-e.a.x,dz=e.b.z-e.a.z,L=Math.hypot(dx,dz)||1,nx=-dz/L,nz=dx/L;
  const bend=Math.max(-120,Math.min(120,(hash(e.a.x+e.b.x,e.a.z+e.b.z,r,9301)-.5)*.25*L)),phase=hash(e.a.x,e.b.z,r,9307)*6.28;
  const steps=Math.max(2,Math.ceil(L/6)),pts=[];
  for(let k=0;k<=steps;k++){const t=k/steps,end=t===0||t===1,off=end?0:Math.sin(Math.PI*t)*bend+Math.sin(t*L/70+phase)*5*Math.sin(Math.PI*t);pts.push({x:e.a.x+dx*t+nx*off,z:e.a.z+dz*t+nz*off});}
  // Other junctions are kept out too: a road passing right beside a
  // junction would meet its roads where they cannot match its height.
  e.points=detour(pts,[...obstacles,...nodes.filter(n=>n!==e.a&&n!==e.b).map(n=>({x:n.x,z:n.z,R:NODE_CLEAR}))]);
 });
 // Two roads running side by side for a stretch (away from any junction) would have to share one height along it, which the terrain may
 // not allow: the later one is dropped when the network stays connected
 // without it (trunk roads always stay).
 const segDist=(p,a,b)=>{const vx=b.x-a.x,vz=b.z-a.z,l2=vx*vx+vz*vz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.z-a.z)*vz)/l2));return Math.hypot(p.x-(a.x+vx*t),p.z-(a.z+vz*t));};
 const D=ROAD_REACH*2+1,G=new Map(),cell=(x,z)=>`${Math.floor(x/16)},${Math.floor(z/16)}`;
 edges.forEach((e,ei)=>{for(let k=1;k<e.points.length;k++){const a=e.points[k-1],b=e.points[k];
  for(let gx=Math.floor((Math.min(a.x,b.x)-D)/16);gx<=Math.floor((Math.max(a.x,b.x)+D)/16);gx++)for(let gz=Math.floor((Math.min(a.z,b.z)-D)/16);gz<=Math.floor((Math.max(a.z,b.z)+D)/16);gz++){const k2=`${gx},${gz}`;if(!G.has(k2))G.set(k2,[]);G.get(k2).push([ei,a,b]);}}});
 const sideBySide=new Set();
 edges.forEach((B,bj)=>{
  const runs=new Map();
  for(const p of B.points){
   const near=new Set();for(const [ei,a,b] of G.get(cell(p.x,p.z))??[])if(ei!==bj&&!near.has(ei)&&segDist(p,a,b)<=D)near.add(ei);
   for(const ei of runs.keys())if(!near.has(ei))runs.set(ei,0);
   for(const ei of near){
    const A=edges[ei];
    if(nodes.some(n=>Math.hypot(p.x-n.x,p.z-n.z)<PARALLEL_FREE)){runs.set(ei,0);continue;}
    const c=(runs.get(ei)??0)+1;runs.set(ei,c);if(c>=PARALLEL_RUN)sideBySide.add(Math.min(ei,bj)+','+Math.max(ei,bj));
   }
  }
 });
 const connected=list=>{if(!nodes.length)return true;const adj=new Map(nodes.map(n=>[n,[]]));for(const e of list){adj.get(e.a).push(e.b);adj.get(e.b).push(e.a);}const seen=new Set([nodes[0]]),stack=[nodes[0]];while(stack.length)for(const m of adj.get(stack.pop()))if(!seen.has(m)){seen.add(m);stack.push(m);}return seen.size===nodes.length;};
 // Of each side-by-side pair the longer road goes (the shorter one plus the
 // next road from its end make the same journey).
 let kept=edges.slice();
 const len=e=>Math.hypot(e.b.x-e.a.x,e.b.z-e.a.z);
 const order=[...sideBySide].map(k=>k.split(',').map(Number)).sort((p,q)=>Math.max(len(edges[q[0]]),len(edges[q[1]]))-Math.max(len(edges[p[0]]),len(edges[p[1]]))||p[0]-q[0]||p[1]-q[1]);
 for(const [i,j] of order){
  const A=edges[i],B=edges[j];if(!kept.includes(A)||!kept.includes(B))continue;
  const cands=[A,B].filter(e=>e.kind!=='trunk').sort((p,q)=>len(q)-len(p));
  for(const e of cands){const without=kept.filter(x=>x!==e);if(connected(without)){kept=without;break;}}
 }
 kept.forEach((e,i)=>{e.id=i;});
 return {nodes,edges:kept};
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
const MEET=6;
export function createRoads({stopsOf,hash,level=()=>null,obstaclesOf=()=>[]}){
 const nets=new Map(),grids=new Map(),profiles=new Map(),crossMaps=new Map();
 // Where two roads cross: edgeId -> [{s,x,z}] (away from the end nodes).
 // Where two roads touch: they cross, or pass within two shoulder widths
 // (side by side near a junction or a shallow meeting). edgeId ->
 // [{s, other edge, os (distance along the other)}].
 function crossings(r){
  if(crossMaps.has(r))return crossMaps.get(r);
  const raw=[],seen=new Set();
  // m: how far from an edge's ends a contact may pin it (crossings 4,
  // side-by-side passes 24; nearer a junction the shared node height rules).
  const add=(A,t,B,u,pass)=>{
   const sa=A.s+A.len*t,sb=B.s+B.len*u,m=pass?24:4;
   const key=`${A.edge}:${B.edge}:${Math.round(sa/PROFILE_STEP)}`;if(seen.has(key))return;seen.add(key);
   raw.push({x:A.p.x+(A.q.x-A.p.x)*t,z:A.p.z+(A.q.z-A.p.z)*t,a:A.edge,sa,b:B.edge,sb,m});
  };
  const proj=(px,pz,S)=>{const vx=S.q.x-S.p.x,vz=S.q.z-S.p.z,l2=vx*vx+vz*vz||1,t=Math.max(0,Math.min(1,((px-S.p.x)*vx+(pz-S.p.z)*vz)/l2));return {t,d:Math.hypot(px-(S.p.x+vx*t),pz-(S.p.z+vz*t))};};
  for(const list of grid(r).values())for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
   const A=list[a],B=list[b];if(A.edge===B.edge)continue;
   const rx=A.q.x-A.p.x,rz=A.q.z-A.p.z,sx=B.q.x-B.p.x,sz=B.q.z-B.p.z,den=rx*sz-rz*sx;
   if(Math.abs(den)>1e-9){
    const t=((B.p.x-A.p.x)*sz-(B.p.z-A.p.z)*sx)/den,u=((B.p.x-A.p.x)*rz-(B.p.z-A.p.z)*rx)/den;
    if(t>=0&&t<=1&&u>=0&&u<=1){add(A,t,B,u);continue;}
   }
   // Closest approach of two non-crossing segments is at an end point.
   let best;
   for(const [P,S,fromA] of [[A.p,B,true],[A.q,B,true],[B.p,A,false],[B.q,A,false]]){const c=proj(P.x,P.z,S);if(!best||c.d<best.d)best={...c,P,fromA};}
   if(best.d>ROAD_REACH*2)continue;
   const end=best.P===A.p||best.P===B.p?0:1;
   if(best.fromA)add(A,end,B,best.t,true);else add(A,best.t,B,end,true);
  }
  // Meeting points: contacts within MEET blocks of a point's first contact
  // form one meeting (two or three roads crossing, or a stretch of a side-
  // by-side pass). Each meeting gets ONE shared height (meetHeight), used
  // by every road in it, so their surfaces agree where they blend.
  const meets=[],cells=new Map(),out=new Map();
  for(const c of raw){
   const cx=Math.floor(c.x/MEET),cz=Math.floor(c.z/MEET);let hit;
   for(let dx=-1;dx<=1&&!hit;dx++)for(let dz=-1;dz<=1&&!hit;dz++)for(const m of cells.get(`${cx+dx},${cz+dz}`)??[])if(Math.hypot(m.x-c.x,m.z-c.z)<=MEET){hit=m;break;}
   if(!hit){hit={r,x:c.x,z:c.z,list:[],h:undefined};meets.push(hit);const k=`${cx},${cz}`;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(hit);}
   hit.list.push(c);
  }
  for(const meet of meets){
   const mem=new Map();
   for(const c of meet.list)for(const [e,sv] of [[c.a,c.sa],[c.b,c.sb]]){const v=mem.get(e)??{sum:0,n:0,m:0};v.sum+=sv;v.n++;v.m=Math.max(v.m,c.m);mem.set(e,v);}
   meet.members=[...mem].map(([edge,v])=>({edge,s:v.sum/v.n,m:v.m}));delete meet.list;
   for(const x of meet.members){if(!out.has(x.edge))out.set(x.edge,[]);out.get(x.edge).push({meet,s:x.s,m:x.m});}
  }
  crossMaps.set(r,out);return out;
 }
 function net(r){
  if(!nets.has(r))nets.set(r,roadNetwork(r,stopsOf(r),hash,obstaclesOf(r)));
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
 // The edge's own cut-and-fill profile, before contacts are pinned.
 function bareProfile(r,edgeId,sample){
  const key=`bare:${r}:${edgeId}`;if(profiles.has(key))return profiles.get(key);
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
  const out={L,step:L/(n-1),q:gradeProfile(hs,L/(n-1))};
  profiles.set(key,out);if(profiles.size>1024)profiles.delete(profiles.keys().next().value);
  return out;
 }
 const along=(p,s)=>{const f=Math.max(0,Math.min(p.q.length-1,s/p.step)),i=Math.floor(f),j=Math.min(p.q.length-1,i+1);return p.q[i]+(p.q[j]-p.q[i])*(f-i);};
 // Heights a road can take at s: its own profile height, moved by at most
 // MEET_GRADE per block of the distance to its nearer end beyond the level
 // plateau (PLATEAU blocks each way). The pin's correction ramps linearly to
 // nothing at the ends, so the road stays within GRADE+MEET_GRADE (under one
 // block per block, also diagonally: no step along it).
 const PLATEAU=6,MEET_GRADE=.15,STEEP_GRADE=GRADE+MEET_GRADE;
 const reach=(o,s)=>{const h=along(o,s),span=MEET_GRADE*Math.max(0,Math.min(s,o.L-s)-PLATEAU);return [h-span,h+span];};
 // The shared height of a meeting: the mean of the roads' own heights
 // there, kept within what every one of them can reach from its two
 // (fixed) ends at the grade limit, so none fails to meet it.
 function meetHeight(meet,sample){
  if(meet.h!==undefined)return meet.h;
  let lo=-Infinity,hi=Infinity,sum=0;
  for(const x of meet.members){const o=bareProfile(meet.r,x.edge,sample);sum+=along(o,x.s);const [a,b]=reach(o,x.s);lo=Math.max(lo,a);hi=Math.min(hi,b);}
  const mean=sum/meet.members.length;
  return meet.h=lo<=hi?Math.max(lo,Math.min(hi,mean)):(lo+hi)/2;
 }
 // Touching roads share one height there: the mean of their own profiles
 // (both grade-limited, so the mean is too).
 function profile(r,edgeId,sample){
  const key=`${r}:${edgeId}`;if(profiles.has(key))return profiles.get(key);
  const own=bareProfile(r,edgeId,sample),L=own.L,pins=[];
  // Each meeting this road takes part in pins it to the meeting's shared
  // height, with a short level plateau (about PLATEAU blocks each way) so
  // the roads agree across the whole area where their surfaces blend. A
  // road near its own junction end is not pinned (the meeting's height is
  // already within what it can reach there).
  const list=(crossings(r).get(edgeId)??[]).filter(c=>c.s>=c.m&&c.s<=L-c.m).sort((a,b)=>a.s-b.s);
  for(const c of list){
   const h=meetHeight(c.meet,sample),i0=Math.round(c.s/own.step),w=Math.max(1,Math.round(PLATEAU/own.step));
   for(let i=i0-w;i<=i0+w;i++)pins.push({i,h});
  }
  // Pins close together can disagree; the envelope again keeps the grade
  // (identity where the pinned profile is already within it).
  const out={L,step:own.step,q:pins.length?gradeProfile(gradeProfile(own.q,own.step,GRADE,pins),own.step,STEEP_GRADE):own.q};
  profiles.set(key,out);if(profiles.size>1024)profiles.delete(profiles.keys().next().value);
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
