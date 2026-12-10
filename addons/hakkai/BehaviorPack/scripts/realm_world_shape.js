// Final terrain height for the seeded realms: the generator's own relief,
// then water systems (realm_hydrology.js), the levelled ground of the great
// gates and relic sites (realm_monuments.js) and the smoothed road profile
// (realm_roads.js). Shared by seeded_worlds.js, tests and the audit.
import {createHydrology,protectList,WATER_LEVEL,shoreSurface} from './realm_hydrology.js';
import {createMonuments} from './realm_monuments.js';
import {createRoads,linkNetwork,ROAD_REACH} from './realm_roads.js';
import {createLayers} from './realm_layers.js';
import {createLandmarks} from './realm_landmarks.js';
import {createWonders} from './realm_wonders.js';
import {createRuins,RUIN_SIZE} from './realm_ruins.js';
import {createMegaforms} from './realm_megaforms.js';
import {createOutposts} from './realm_outposts.js';
import {createStrongholds} from './realm_strongholds.js';
import {createTitans} from './realm_titans.js';
import {FRONTIER_SITES,SKY_FRONTIER_SITES,siteBounds} from './natural_sites.js';
import {repeatSitePlan} from './seeded_repeat_sites.js';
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
// raw(r,x,z): the generator's relief, used to choose dry, moderate ground for
// the gates and relic sites. avoid(r,x,z,radius): ground owned by another
// system; by default the seed's repeat-site plans (seeded_repeat_sites.js),
// built or not, so every caller agrees on where the monuments stand.
export function createWorldShape({noise,hash,places=[],site,raw,avoid,fresh=()=>true}){
 const records=recordPoints(places);
 if(!avoid){
  const plans=new Map(),plan=(r,gx,gz)=>{const k=`${r}:${gx},${gz}`;if(!plans.has(k)){if(plans.size>4096)plans.clear();plans.set(k,repeatSitePlan(places,r,gx,gz,hash)??null);}return plans.get(k);};
  avoid=(r,x,z,rad)=>{
   for(let gx=Math.floor((x-rad-80)/256);gx<=Math.floor((x+rad+80)/256);gx++)for(let gz=Math.floor((z-rad-80)/256);gz<=Math.floor((z+rad+80)/256);gz++){
    const q=plan(r,gx,gz);if(!q)continue;const b=siteBounds(q);
    if(Math.hypot(Math.max(b.x0-x,0,x-b.x1),Math.max(b.z0-z,0,z-b.z1))<=rad+6)return true;
   }
   return false;
  };
 }
 let monuments;
 const hydro=createHydrology({noise,protect:protectList(places,records.map(p=>({r:p.r,x:p.x,z:p.z,inner:26,fade:60}))),extra:(r,x,z)=>monuments.maskAt(r,x,z)});
 monuments=createMonuments({hash,places,records,level:r=>WATER_LEVEL[r]??null,raw,bare:(r,x,z,h)=>hydro.shape(r,x,z,h,true),avoid});
 const stopsOf=r=>[...places.filter(s=>s.dim===r&&s.id!==0).map(s=>({x:s.x,z:s.z,name:s.name})),...records.filter(p=>p.r===r).map(p=>({x:p.x,z:p.z})),...monuments.stops(r)];
 const roads=createRoads({stopsOf,hash,level:r=>WATER_LEVEL[r]??null,obstaclesOf:r=>monuments.obstacles(r)});
 // raw(r,x,z): the generator's height before these steps (-1 = void).
 function blended(r,x,z,raw){
  const h=monuments.shape(r,x,z,hydro.shape(r,x,z,raw(r,x,z)));
  return site&&r!==6?site(r,x,z,h):h;
 }
 // Sky islets and sinkholes (realm_layers.js) keep clear of roads, water,
 // protected points (sites, records, monuments, groves) and each other's
 // anchors. Their base heights come from the latest raw height function.
 let lastRaw;
 const clear=(r,x,z,rad)=>{
  const W=WATER_LEVEL[r];
  for(let dx=-rad;dx<=rad;dx+=4)for(let dz=-rad;dz<=rad;dz+=4){
   if(dx*dx+dz*dz>rad*rad)continue;
   const xx=x+dx,zz=z+dz;
   if((r===5?hydro.protectMask(r,xx,zz):hydro.mask(r,xx,zz))<1||roads.near(r,xx,zz).length)return false;
   const h=blended(r,xx,zz,lastRaw??raw);if(h<0||(W!=null&&h<W+2))return false;
  }
  for(const [dx,dz] of [[0,ROAD_REACH*3],[0,-ROAD_REACH*3],[ROAD_REACH*3,0],[-ROAD_REACH*3,0]])if(roads.near(r,x+dx*(rad/10+1),z+dz*(rad/10+1)).length)return false;
  return true;
 };
 const base=(r,x,z)=>blended(r,x,z,lastRaw??raw),level=r=>WATER_LEVEL[r]??null;
 const landmarks=createLandmarks({hash,base,clear,level});
 // Islets and sinkholes also keep away from the large landmarks.
 const clearOfLandmarks=(r,x,z,rad)=>[[0,0],[rad,0],[-rad,0],[0,rad],[0,-rad]].every(([dx,dz])=>!landmarks.near(r,x+dx,z+dz))&&clear(r,x,z,rad);
 const layers=createLayers({hash,base,clear:clearOfLandmarks,level});
 // v8.0.0 奇景と地下遺跡：名所・浮き小島・縦穴・遺構・各地の遺跡とは重ならない。
 const busy=(r,x,z,rad)=>{
  if(avoid(r,x,z,rad))return true;
  for(let dx=-rad;dx<=rad;dx+=8)for(let dz=-rad;dz<=rad;dz+=8){const xx=x+dx,zz=z+dz;if(landmarks.near(r,xx,zz)||layers.islet(r,xx,zz)||layers.pit(r,xx,zz)||monuments.maskAt(r,xx,zz)<1)return true;}
  return false;
 };
 // 奇景と遺跡は自分で高さと水を確かめるので、ここでは道と保護区だけを見る（川辺にも置ける）。
 const clearLight=(r,x,z,rad)=>{
  for(let dx=-rad;dx<=rad;dx+=8)for(let dz=-rad;dz<=rad;dz+=8){if(dx*dx+dz*dz>rad*rad)continue;const xx=x+dx,zz=z+dz;if((r===5?hydro.protectMask(r,xx,zz):hydro.mask(r,xx,zz))<1||roads.near(r,xx,zz).length)return false;}
  return true;
 };
 // 奇景と遺跡の高さは生成器のもとの高さ raw から（どの列から先に聞かれても同じ答え）
 const fixedBase=(r,x,z)=>blended(r,x,z,raw??lastRaw);
 const ruins=createRuins({hash,base:fixedBase,clear:clearLight,level,avoid:busy});
 const wonders=createWonders({hash,base:fixedBase,clear:clearLight,level,avoid:(r,x,z,rad)=>busy(r,x,z,rad)||ruins.within(r,x-rad-RUIN_SIZE,z-rad-RUIN_SIZE,x+rad+RUIN_SIZE,z+rad+RUIN_SIZE).some(c=>Math.abs(c.x-x)<rad+RUIN_SIZE/2+c.len+8&&Math.abs(c.z-z)<rad+RUIN_SIZE/2+8)});
 // v9.0.0 大地形と大建造物：奇景・遺跡とも互いとも重ならない。どちらも fresh（まだ作られて
 // いない土地）にだけ置くので、既存ワールドの作りかけの地形と継ぎ目ができない。
 const ruinsHit=(r,x,z,rad)=>ruins.within(r,x-rad-RUIN_SIZE,z-rad-RUIN_SIZE,x+rad+RUIN_SIZE,z+rad+RUIN_SIZE).some(c=>Math.abs(c.x-x)<rad+RUIN_SIZE/2+c.len+8&&Math.abs(c.z-z)<rad+RUIN_SIZE/2+8);
 const wondersHit=(r,x,z,rad)=>wonders.within(r,x-rad-70,z-rad-70,x+rad+70,z+rad+70).some(c=>Math.hypot(c.x-x,c.z-z)<rad+c.reach+8);
 // v10.0.0 超大建造物：古い名所・遺跡・奇景を避け、まわり 300 ブロックまで一度も作られていない土地にだけ。
 // そのぶん v9 以降の大地形・大建造物・小拠点のほうがこれを避ける（それらも新しい土地でだけ動くので、
 // 作りかけのものが消えることはない）。
 const titans=createTitans({hash,base:fixedBase,clear:clearLight,level,fresh,avoid:(r,x,z,rad)=>busy(r,x,z,rad)||ruinsHit(r,x,z,rad)||wondersHit(r,x,z,rad)});
 const titanHit=(r,x,z,rad)=>titans.within(r,x-rad-100,z-rad-100,x+rad+100,z+rad+100).some(c=>Math.abs(c.x-x)<rad+c.reach+20&&Math.abs(c.z-z)<rad+c.reach+20);
 const megaforms=createMegaforms({hash,base:fixedBase,clear:clearLight,level,fresh,avoid:(r,x,z,rad)=>busy(r,x,z,rad)||ruinsHit(r,x,z,rad)||wondersHit(r,x,z,rad)||titanHit(r,x,z,rad)});
 const megaHit=(r,x,z,rad)=>megaforms.within(r,x-rad-130,z-rad-130,x+rad+130,z+rad+130).some(c=>Math.hypot(c.x-x,c.z-z)<rad+c.reach+10);
 const strongholds=createStrongholds({hash,base:fixedBase,clear:clearLight,level,fresh,avoid:(r,x,z,rad)=>titanHit(r,x,z,rad)||busy(r,x,z,rad)||ruinsHit(r,x,z,rad)||wondersHit(r,x,z,rad)||megaHit(r,x,z,rad)});
 // v9.1.0 第二の大地形層：ほかの何とも重ならない空き地にだけ置く（既存の配置は動かない）
 const strongHit=(r,x,z,rad)=>strongholds.within(r,x-rad-160,z-rad-160,x+rad+160,z+rad+160).some(c=>Math.hypot(c.x-x,c.z-z)<rad+c.reach+10);
 const terrains=createMegaforms({hash,base:fixedBase,clear:clearLight,level,fresh,layer:1,avoid:(r,x,z,rad)=>titanHit(r,x,z,rad)||busy(r,x,z,rad)||ruinsHit(r,x,z,rad)||wondersHit(r,x,z,rad)||megaHit(r,x,z,rad)||strongHit(r,x,z,rad)});
 // v9.1.0 小拠点30種：いちばん最後に、残った空き地へ
 const terrainHit=(r,x,z,rad)=>terrains.within(r,x-rad-130,z-rad-130,x+rad+130,z+rad+130).some(c=>Math.hypot(c.x-x,c.z-z)<rad+c.reach+10);
 const outposts=createOutposts({hash,base:fixedBase,clear:clearLight,level,fresh,avoid:(r,x,z,rad)=>titanHit(r,x,z,rad)||busy(r,x,z,rad)||ruinsHit(r,x,z,rad)||wondersHit(r,x,z,rad)||megaHit(r,x,z,rad)||strongHit(r,x,z,rad)||terrainHit(r,x,z,rad)});
 // 空の宝物殿は、ならした島の上に建つ
 const skyRuin=(r,x,z,h)=>{if(r!==6)return h;const c=ruins.near(r,x,z);if(!c||!c.sky)return h;const lx=x-c.x0,lz=z-c.z0;return lx>=-4&&lz>=-2&&lx<=RUIN_SIZE+2&&lz<=RUIN_SIZE+2?c.F-1:h;};
 function finish(r,x,z,raw){
  lastRaw=raw;
  // The monuments' paved ground is final: no layer, landmark or road on it.
  if(monuments.onPad(r,x,z))return blended(r,x,z,raw);
  const h=skyRuin(r,x,z,titans.shape(r,x,z,outposts.shape(r,x,z,strongholds.shape(r,x,z,wonders.shape(r,x,z,terrains.shape(r,x,z,megaforms.shape(r,x,z,landmarks.shape(r,x,z,layers.shape(r,x,z,blended(r,x,z,raw))))))))));
  return roads.smooth(r,x,z,h,(xx,zz)=>blended(r,xx,zz,raw));
 }
 // Sky realm: islands always form around its record points (discovery needs
 // ground within 16 blocks) and under the great gate and relic sites.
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
  let b=monuments.skyBias(x,z);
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
 return {finish,blended,deck,hydro,roads,layers,landmarks,wonders,ruins,megaforms,terrains,strongholds,outposts,titans,monuments,records,skyBias,skyLinks,causeway,level:r=>WATER_LEVEL[r],shore:shoreSurface};
}
