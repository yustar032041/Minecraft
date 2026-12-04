// Survival reachability audit for the eight seeded realms (八界).
//
// Run: node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs \
//        --experimental-default-type=module tools/audit_realm_reachability.mjs [seed...]
//
// Uses the real generator (seeded_worlds.js surfaceHeight, i.e. relief, water
// systems, great gates and relic sites, roads and site blending) and checks,
// per seed:
//  1. every place and all 72 expedition record points stand on dry ground in
//     the discovery band (expedition_records.js: |y-88|<=64) and are
//     generatable;
//  2. every realm's road network is one connected graph that also reaches
//     the realm's great gate and the relic sites of the central cells, so
//     each of them is reachable on foot;
//  3. roads are walkable: along every road, neighbouring columns differ by at
//     most one block (bridge decks follow the road profile; a diagonal move
//     counts as walkable when one of the two side columns gives one-block
//     steps, as a player walks it);
//  4. the sky realm (no roads): every place and record point lies within 16
//     blocks of island ground connected to the hub by one-block steps;
//  5. great gates and relic sites stand on dry levelled ground (their centre
//     is the pad height) in the discovery band, 640-1360 blocks from the
//     realm centre for the main gate, and no road runs over a pad;
//  6. the repeated gates: within 3900 blocks every one stands on its pad, and
//     from any point of a 12000-block square the nearest gate is at most
//     GATE_FAR blocks away.
// Exit code 1 if any hard check fails. --json prints the raw numbers.
import {setupSeededWorlds} from '../addons/hakkai/BehaviorPack/scripts/seeded_worlds.js';
import {places,biomes,families} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {recordPoints} from '../addons/hakkai/BehaviorPack/scripts/realm_world_shape.js';
import {ROAD_REALMS} from '../addons/hakkai/BehaviorPack/scripts/realm_roads.js';
import {GATE_MIN,GATE_MAX,GATE_PAD,RELIC_PAD,ROAD_CLEAR,GATE_CELL} from '../addons/hakkai/BehaviorPack/scripts/realm_monuments.js';

export const DISCOVERY_Y=88, DISCOVERY_BAND=64, GATE_FAR=2800;

export function generatorFor(seed){
 const props=new Map();
 const world={seed:String(seed),gameRules:{doMobSpawning:true},getAllPlayers:()=>[],getDynamicProperty:k=>props.get(k.replace(/^hakkai:/,'')),getDimension:()=>({id:'none'})};
 const system={currentTick:0,runJob(){}};
 return setupSeededWorlds({ns:'hakkai:',world,system,num:(_e,k,or=0)=>props.get(k)??or,property:(_e,k,v)=>props.set(k,v),report:()=>{},places,biomes,families});
}

export function auditSeed(seed){
 const g=generatorFor(seed),problems=[],points=[],roads=[],gateReach=[];
 const pts=[...places.filter(p=>p.dim>=0&&p.dim<8).map(p=>({r:p.dim,x:p.x,z:p.z,name:p.name})),...recordPoints(places).map(p=>({...p,name:`記録${p.r}-${p.index}`}))];
 // Great gates and the relics of the central cells.
 const monuments=[];
 for(let r=0;r<8;r++){
  const gt=g.monuments.gate(r);monuments.push({r,x:gt.x,z:gt.z,G:gt.G,name:gt.name,gate:true,main:true});
  for(const c of g.monuments.within(r,-3900,-3900,3900,3900))if(c.kind==='gate'&&!c.main)monuments.push({r,x:c.x,z:c.z,G:c.G,name:`${c.name}(${c.x},${c.z})`,gate:true});
  let far=0;for(let x=-6000;x<=6000;x+=GATE_CELL/4)for(let z=-6000;z<=6000;z+=GATE_CELL/4){const n=g.monuments.nearestGate(r,x,z);far=Math.max(far,Math.hypot(n.x-x,n.z-z));}
  gateReach.push({r,far:Math.round(far)});if(far>GATE_FAR)problems.push(`界${r}: 最寄りの大門まで${Math.round(far)}ブロックの場所がある`);
  const d=Math.hypot(gt.x,gt.z);if(d<GATE_MIN||d>GATE_MAX)problems.push(`${gt.name}: 中心から${Math.round(d)}ブロック（範囲外）`);
  for(const c of g.monuments.within(r,-3900,-3900,3900,3900))if(c.kind==='relic'&&Math.abs(c.gx)<=2&&Math.abs(c.gz)<=2)monuments.push({r,x:c.x,z:c.z,G:c.G,name:`${c.name}(${c.x},${c.z})`,relic:true,central:Math.abs(c.gx)<=1&&Math.abs(c.gz)<=1,entry:{x:c.x,z:c.z+c.pad+ROAD_CLEAR+3}});
 }
 for(const m of monuments){
  const h=g.surfaceHeight(m.r,m.x,m.z),W=g.waterLevel(m.r);
  if(h!==m.G)problems.push(`${m.name}: 中心の高さ${h}が台座${m.G}と違う`);
  if(Math.abs(m.G-DISCOVERY_Y)>DISCOVERY_BAND)problems.push(`${m.name}: 台座${m.G}が発見範囲外`);
  if(W!==null&&m.G<W+1)problems.push(`${m.name}: 水没（台座${m.G}、水位${W}）`);
 }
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
  const gt=monuments.find(m=>m.r===r&&m.main);
  if(!net.nodes.some(n=>n.gate&&Math.hypot(n.x-gt.x,n.z-gt.z)<=GATE_PAD+ROAD_CLEAR+6))problems.push(`界${r}: 大門に道が届かない`);
  // Roads never run over a monument's pad (walls, pillars).
  for(const e of net.edges)for(const p of e.points)for(const m of monuments.filter(q=>q.r===r))if(Math.hypot(p.x-m.x,p.z-m.z)<(m.gate?GATE_PAD:RELIC_PAD)+3){problems.push(`${m.name}: 道が台座を横切る`);break;}
  for(const m of monuments.filter(q=>q.r===r&&q.central))if(!net.nodes.some(n=>Math.hypot(n.x-m.entry.x,n.z-m.entry.z)<48))problems.push(`${m.name}: 道が届かない`);
  for(const p of pts.filter(q=>q.r===r))if(!net.nodes.some(n=>Math.hypot(n.x-p.x,n.z-p.z)<48))problems.push(`${p.name}: 道の停留地がない`);
  // 2. walkability along every road centre line
  const H=(x,z)=>{let h=g.surfaceHeight(r,x,z);if(W!==null&&h<W)h=g.roadDeck(r,x,z)??W+1;else if(W!==null&&h<W+1)h=W+1;return h;};
  let steps=0,big=0,worst=0,length=0;
  for(const e of net.edges){
   let prev;
   for(let k=1;k<e.points.length;k++){
    const a=e.points[k-1],b=e.points[k],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*2);
    for(let i=0;i<n;i++){
     const x=Math.floor(a.x+(b.x-a.x)*i/n),z=Math.floor(a.z+(b.z-a.z)*i/n),k2=`${x},${z}`;
     if(prev?.k===k2)continue;
     const h=H(x,z);
     if(prev){let d=Math.abs(h-prev.h);if(d>1&&prev.x!==x&&prev.z!==z){const c1=H(prev.x,z),c2=H(x,prev.z);d=Math.min(Math.max(Math.abs(prev.h-c1),Math.abs(c1-h)),Math.max(Math.abs(prev.h-c2),Math.abs(c2-h)));}steps++;if(d>1)big++;worst=Math.max(worst,d);}
     prev={k:k2,x,z,h};length++;
    }
   }
  }
  roads.push({r,nodes:net.nodes.length,edges:net.edges.length,length,big,worst,share:steps?big/steps:0});
  if(worst>1)problems.push(`界${r}: 道に${worst}段の段差（${big}か所）`);
 }
 // Sky realm: the gate and the central relics are on the causeway network.
 const sky=auditSky(g,[...pts.filter(p=>p.r===6),...monuments.filter(m=>m.r===6&&(m.main||m.central))]);
 for(const p of sky.unreached)problems.push(`${p.name}: 空の浮島から歩いて届かない`);
 return {seed,problems,points,roads,monuments,gateReach,sky:{reached:sky.reached,unreached:sky.unreached.length}};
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
  console.log(`seed ${seed}: 地点${out.points.length}件 大門${out.monuments.filter(m=>m.gate).length}か所（中心の大門8＋各地の大門、±3900内） 大遺構${out.monuments.filter(m=>m.relic).length}か所（中央${out.monuments.filter(m=>m.central).length}）`);
  console.log(`  最寄りの大門までの最大距離（±6000の格子）：${out.gateReach.map(g=>`界${g.r} ${g.far}`).join('・')}`);
  for(const r of out.roads)console.log(`  界${r.r}: 停留地${r.nodes} 道${r.edges}本 ${r.length}ブロック 2段以上${r.big}（${(100*r.share).toFixed(2)}%） 最大段差${r.worst}`);
  for(const p of out.problems)console.log(`  ✗ ${p}`);
  console.log(`  界6: 浮島の歩行可能域 ${out.sky.reached}列`);
  if(out.problems.length)failed=true;else console.log('  OK');
 }
 process.exit(failed?1:0);
}
