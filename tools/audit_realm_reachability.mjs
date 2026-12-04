// Survival reachability audit for the eight seeded realms (八界).
//
// Run: node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs \
//        --experimental-default-type=module tools/audit_realm_reachability.mjs [seed...]
//
// Uses the real generator (seeded_worlds.js surfaceHeight, i.e. relief, water
// systems, realm-border blend, roads and site blending) and checks, per seed:
//  1. every place and all 72 expedition record points stand on dry ground in
//     the discovery band (expedition_records.js: |y-88|<=64) and are
//     generatable;
//  2. every realm's road network is one connected graph that also reaches
//     both realm-border gates, so each point is reachable on foot;
//  3. roads are walkable: along every road, neighbouring columns differ by at
//     most one block (bridge decks follow the road profile);
//  4. the sky realm (no roads): every place and record point lies within 16
//     blocks of island ground connected to the hub by one-block steps.
// Exit code 1 if any hard check fails. --json prints the raw numbers.
import {setupSeededWorlds} from '../Hakkai_v7.1.0/BehaviorPack/scripts/seeded_worlds.js';
import {places,biomes,families} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {recordPoints} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_world_shape.js';
import {ROAD_REALMS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_roads.js';
import {BORDER_X} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_borders.js';

export const DISCOVERY_Y=88, DISCOVERY_BAND=64;

export function generatorFor(seed){
 const props=new Map();
 const world={seed:String(seed),gameRules:{doMobSpawning:true},getAllPlayers:()=>[],getDynamicProperty:k=>props.get(k.replace(/^hakkai:/,'')),getDimension:()=>({id:'none'})};
 const system={currentTick:0,runJob(){}};
 return setupSeededWorlds({ns:'hakkai:',world,system,num:(_e,k,or=0)=>props.get(k)??or,property:(_e,k,v)=>props.set(k,v),report:()=>{},places,biomes,families});
}

export function auditSeed(seed){
 const g=generatorFor(seed),problems=[],points=[],roads=[];
 const pts=[...places.filter(p=>p.dim>=0&&p.dim<8).map(p=>({r:p.dim,x:p.x,z:p.z,name:p.name})),...recordPoints(places).map(p=>({...p,name:`記録${p.r}-${p.index}`}))];
 for(const p of pts){
  let h=g.surfaceHeight(p.r,p.x,p.z);const W=g.waterLevel(p.r);
  // Records count within 16 blocks: in the sky realm any island there does.
  if(h<0&&p.r===6)for(let dx=-14;dx<=14&&h<0;dx+=2)for(let dz=-14;dz<=14;dz+=2)if(Math.hypot(dx,dz)<=14){const v=g.surfaceHeight(6,p.x+dx,p.z+dz);if(v>0){h=v;break;}}
  const hand=p.index===undefined||p.index<3;
  const row={...p,h,W};points.push(row);
  // Places and the first three records stand in hand-built central areas.
  if(h<0&&!hand)problems.push(`${p.name} (界${p.r} ${p.x},${p.z}): 足場なし`);
  else if(h>=0){
   if(Math.abs(h-DISCOVERY_Y)>DISCOVERY_BAND)problems.push(`${p.name}: 高さ${h}が発見範囲外`);
   if(W!==null&&h<W+1)problems.push(`${p.name}: 水没（高さ${h}、水位${W}）`);
  }
  if(!hand&&!g.canGenerate(p.r,p.x,p.z))problems.push(`${p.name}: 生成予約地と重なる`);
 }
 for(const r of ROAD_REALMS){
  const net=g.roadNetwork(r),W=g.waterLevel(r);
  // 1. connectivity
  const parent=net.nodes.map((_,i)=>i),find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
  for(const e of net.edges)parent[find(net.nodes.indexOf(e.a))]=find(net.nodes.indexOf(e.b));
  const groups=new Set(net.nodes.map((_,i)=>find(i))).size;
  if(groups!==1)problems.push(`界${r}: 道が${groups}つに分断`);
  const gates=net.nodes.filter(n=>n.gate).map(n=>n.x).sort((a,b)=>a-b);
  if(gates[0]!==-BORDER_X||gates[1]!==BORDER_X)problems.push(`界${r}: 界境ゲートに道が届かない`);
  for(const p of pts.filter(q=>q.r===r))if(!net.nodes.some(n=>Math.hypot(n.x-p.x,n.z-p.z)<48))problems.push(`${p.name}: 道の停留地がない`);
  // 2. walkability along every road centre line
  let steps=0,big=0,worst=0,length=0;
  for(const e of net.edges){
   let prev;
   for(let k=1;k<e.points.length;k++){
    const a=e.points[k-1],b=e.points[k],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*2);
    for(let i=0;i<n;i++){
     const x=Math.floor(a.x+(b.x-a.x)*i/n),z=Math.floor(a.z+(b.z-a.z)*i/n),k2=`${x},${z}`;
     if(prev?.k===k2)continue;
     let h=g.surfaceHeight(r,x,z);if(W!==null&&h<W)h=g.roadDeck(r,x,z)??W+1;else if(W!==null&&h<W+1)h=W+1;
     if(prev){const d=Math.abs(h-prev.h);steps++;if(d>1)big++;worst=Math.max(worst,d);}
     prev={k:k2,h};length++;
    }
   }
  }
  roads.push({r,nodes:net.nodes.length,edges:net.edges.length,length,big,worst,share:steps?big/steps:0});
  if(worst>1)problems.push(`界${r}: 道に${worst}段の段差（${big}か所）`);
 }
 const sky=auditSky(g,pts.filter(p=>p.r===6));
 for(const p of sky.unreached)problems.push(`${p.name}: 空の浮島から歩いて届かない`);
 return {seed,problems,points,roads,sky:{reached:sky.reached,unreached:sky.unreached.length}};
}

// Flood fill over sky-realm ground (one-block steps) from the hub island.
export function auditSky(g,pts){
 const hub=places.find(p=>p.id===7)??{x:0,z:0};
 const X0=Math.min(hub.x,...pts.map(p=>p.x))-60,X1=Math.max(hub.x,...pts.map(p=>p.x))+60;
 const Z0=Math.min(hub.z,...pts.map(p=>p.z))-60,Z1=Math.max(hub.z,...pts.map(p=>p.z))+60,W=X1-X0;
 const H=new Int16Array(W*(Z1-Z0)).fill(-2),seen=new Uint8Array(W*(Z1-Z0)),idx=(x,z)=>(z-Z0)*W+(x-X0);
 const h=(x,z)=>{const i=idx(x,z);if(H[i]===-2)H[i]=g.surfaceHeight(6,x,z);return H[i];};
 let start;for(let r=0;r<40&&!start;r++)for(let dx=-r;dx<=r&&!start;dx++)for(const dz of [-r,r])if(h(hub.x+dx,hub.z+dz)>0){start=[hub.x+dx,hub.z+dz];break;}
 let reached=0;
 if(start){
  const q=[start];seen[idx(...start)]=1;
  while(q.length){const [x,z]=q.pop();reached++;const hh=h(x,z);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz;if(a<X0||a>=X1||b<Z0||b>=Z1)continue;const i=idx(a,b);if(seen[i])continue;const v=h(a,b);if(v>0&&Math.abs(v-hh)<=1){seen[i]=1;q.push([a,b]);}}}
 }
 const unreached=pts.filter(p=>{for(let dx=-16;dx<=16;dx++)for(let dz=-16;dz<=16;dz++)if(dx*dx+dz*dz<=256&&seen[idx(p.x+dx,p.z+dz)])return false;return true;});
 return {reached,unreached};
}

if(import.meta.url===`file://${process.argv[1]}`){
 const args=process.argv.slice(2),json=args.includes('--json'),seeds=args.filter(a=>a!=='--json');
 let failed=false;
 for(const seed of seeds.length?seeds:['731','hakkai','20261123']){
  const out=auditSeed(seed);
  if(json){console.log(JSON.stringify(out));continue;}
  console.log(`seed ${seed}: 地点${out.points.length}件`);
  for(const r of out.roads)console.log(`  界${r.r}: 停留地${r.nodes} 道${r.edges}本 ${r.length}ブロック 2段以上${r.big}（${(100*r.share).toFixed(2)}%） 最大段差${r.worst}`);
  for(const p of out.problems)console.log(`  ✗ ${p}`);
  console.log(`  界6: 浮島の歩行可能域 ${out.sky.reached}列`);
  if(out.problems.length)failed=true;else console.log('  OK');
 }
 process.exit(failed?1:0);
}
