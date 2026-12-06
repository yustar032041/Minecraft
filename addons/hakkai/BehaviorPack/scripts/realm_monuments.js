// Great gates and relic sites of the eight realms (八界の大門と大遺構).
//
// The realms are endless: there is no edge. Each realm instead holds one
// great gate at a seed-chosen place 640-1360 blocks from its centre; walking
// through it leads to the next realm (時の終着駅's gate returns to 風見台).
// Relic sites (大遺構) are walled compounds, one per 1536-block cell (the
// central cell always has one): four seal pillars guarded by the realm's
// creatures, a sealed sanctum with a vault and the guardian's altar.
//
// v7.2.12: the great gates are no longer built (every realm is open from the
// start, see main.js). Their places are still planned, only so that the relic
// sites, which keep clear of them, stay where they always were in old worlds;
// near/within/stops/obstacles/column no longer return them, so the terrain,
// the roads and the blocks ignore them.
//
// Pure planning, shared by the generator, the runtime, tests and the audit.
// Both kinds stand on levelled, protected ground (kept dry by the water
// systems), keep clear of the realm sites, record points and each other, and
// are written column by column like the landmarks, so every chunk writes only
// its own part.
export const REALM_NAMES=Object.freeze(['始まりの草原','霧の森','砂の回廊','氷の鏡湖','雷の断崖','闇の地下庭園','空の浮島群','時の終着駅']);
export const GATE_MIN=640,GATE_MAX=1360,GATE_PAD=17,GATE_BLEND=14,GATE_HALF=6,GATE_OPEN=24,GATE_DEPTH=4,GATE_TOP=36;
// ROAD_CLEAR: road shoulder (realm_roads ROAD_REACH 4.5) plus a margin.
export const ROAD_CLEAR=7;
export const GATES_BUILT=false;
// More gates of the same kind repeat over the endless realm, one in each
// GATE_CELL square (seed position, at least GATE_EDGE inside the square), so
// a gate is never far away. The cell around the realm centre holds the main
// gate (the one the trunk road leads to); the others keep GATE_SPACING away
// from it.
export const GATE_CELL=1280,GATE_EDGE=320,GATE_SPACING=800;
export const RELIC_CELL=1536,RELIC_PAD=33,RELIC_BLEND=16,RELIC_MIN=420,RELIC_WALL=30,RELIC_TOP=11;
// Gate i leads to realm i+1; the last gate returns to the hub (-1).
export const gateNext=r=>r>=0&&r<7?r+1:-1;
export const GATE_STYLE=Object.freeze([
 {name:'風渡りの大門',body:'minecraft:stone_bricks',accent:'minecraft:mossy_cobblestone',cap:'minecraft:polished_andesite',glow:'minecraft:sea_lantern',floor:'minecraft:stone_bricks',base:'minecraft:polished_andesite'},
 {name:'霧籠りの大門',body:'minecraft:mud_bricks',accent:'minecraft:dark_oak_log',cap:'minecraft:packed_mud',glow:'minecraft:shroomlight',floor:'minecraft:mud_bricks',base:'minecraft:mossy_cobblestone'},
 {name:'砂王の大門',body:'minecraft:cut_sandstone',accent:'hakkai:windworn_sandstone',cap:'minecraft:chiseled_sandstone',glow:'minecraft:glowstone',floor:'minecraft:smooth_sandstone',base:'minecraft:red_sandstone'},
 {name:'氷鏡の大門',body:'minecraft:packed_ice',accent:'minecraft:blue_ice',cap:'minecraft:polished_diorite',glow:'minecraft:sea_lantern',floor:'minecraft:polished_diorite',base:'minecraft:snow'},
 {name:'雷鳴の大門',body:'hakkai:thunderstone',accent:'minecraft:polished_blackstone_bricks',cap:'minecraft:polished_blackstone',glow:'minecraft:ochre_froglight',floor:'minecraft:polished_blackstone_bricks',base:'minecraft:polished_blackstone'},
 {name:'光苔の大門',body:'minecraft:polished_deepslate',accent:'minecraft:deepslate_tiles',cap:'minecraft:chiseled_deepslate',glow:'minecraft:verdant_froglight',floor:'minecraft:deepslate_bricks',base:'minecraft:cobbled_deepslate'},
 {name:'天空の大門',body:'minecraft:quartz_block',accent:'minecraft:calcite',cap:'minecraft:calcite',glow:'minecraft:pearlescent_froglight',floor:'minecraft:quartz_block',base:'hakkai:cloudstone'},
 {name:'刻還りの大門',body:'hakkai:clockstone',accent:'minecraft:waxed_cut_copper',cap:'minecraft:amethyst_block',glow:'minecraft:ochre_froglight',floor:'minecraft:polished_tuff',base:'minecraft:polished_deepslate'}
].map(s=>Object.freeze(s)));
export const GATE_MAX_G=Object.freeze([110,110,110,110,110,84,108,110]);
export const RELIC_MAX_G=Object.freeze([120,120,120,120,120,86,112,120]);
// hazard: what the realm does to the challengers during a relic battle
// (effect pulses every HAZARD_EVERY ticks, or a special event). extra: loot
// draws added for the trouble.
export const RELIC_KINDS=Object.freeze([
 {realm:0,name:'風の古環',guardian:'古環の番人',wall:'minecraft:stone_bricks',floor:'minecraft:polished_andesite',accent:'minecraft:mossy_cobblestone',ring:'minecraft:stone_bricks',pillar:'minecraft:mossy_cobblestone',cap:'minecraft:polished_andesite',roof:'minecraft:stone_bricks',light:'minecraft:sea_lantern',door:'minecraft:iron_bars',hazard:{kind:'gust'},hazardText:'突風が挑戦者を押し流す',extra:0},
 {realm:1,name:'霧籠りの古書院',guardian:'書院の守り手',wall:'minecraft:mud_bricks',floor:'minecraft:packed_mud',accent:'minecraft:dark_oak_log',ring:'minecraft:mossy_cobblestone',pillar:'minecraft:dark_oak_log',cap:'minecraft:mud_bricks',roof:'minecraft:packed_mud',light:'minecraft:shroomlight',door:'minecraft:iron_bars',hazard:{kind:'effect',effect:'slowness',amp:0,ticks:60},hazardText:'濃霧で足取りが重くなる（移動低下I）',extra:1},
 {realm:2,name:'砂王の地下墓所',guardian:'砂王の墓守',wall:'minecraft:cut_sandstone',floor:'minecraft:smooth_sandstone',accent:'hakkai:windworn_sandstone',ring:'minecraft:chiseled_sandstone',pillar:'minecraft:chiseled_sandstone',cap:'minecraft:cut_sandstone',roof:'minecraft:smooth_sandstone',light:'minecraft:glowstone',door:'minecraft:iron_bars',hazard:{kind:'effect',effect:'hunger',amp:1,ticks:80},hazardText:'灼熱の砂が体力を奪う（空腹II）',extra:1},
 {realm:3,name:'氷鏡の聖堂',guardian:'聖堂の氷守',wall:'minecraft:packed_ice',floor:'minecraft:polished_diorite',accent:'minecraft:blue_ice',ring:'minecraft:snow',pillar:'minecraft:blue_ice',cap:'minecraft:polished_diorite',roof:'minecraft:packed_ice',light:'minecraft:sea_lantern',door:'minecraft:iron_bars',hazard:{kind:'effect',effect:'mining_fatigue',amp:0,ticks:80},hazardText:'冷気で腕がかじかむ（採掘速度低下）',extra:1},
 {realm:4,name:'雷鳴の祭殿',guardian:'祭殿の雷将',wall:'hakkai:thunderstone',floor:'minecraft:polished_blackstone_bricks',accent:'minecraft:polished_blackstone',ring:'minecraft:polished_blackstone',pillar:'hakkai:thunderstone',cap:'minecraft:polished_blackstone',roof:'minecraft:polished_blackstone_bricks',light:'minecraft:ochre_froglight',door:'minecraft:iron_bars',hazard:{kind:'lightning'},hazardText:'落雷が祭殿に降り注ぐ',extra:2},
 {realm:5,name:'光苔の地底宮',guardian:'地底宮の主',wall:'minecraft:deepslate_bricks',floor:'minecraft:polished_deepslate',accent:'minecraft:deepslate_tiles',ring:'minecraft:cobbled_deepslate',pillar:'minecraft:chiseled_deepslate',cap:'minecraft:polished_deepslate',roof:'minecraft:deepslate_tiles',light:'minecraft:verdant_froglight',door:'minecraft:iron_bars',hazard:{kind:'effect',effect:'darkness',amp:0,ticks:80},hazardText:'闇が視界を覆う（暗闇）',extra:2},
 {realm:6,name:'天空の神殿',guardian:'神殿の天翼',wall:'minecraft:quartz_block',floor:'minecraft:calcite',accent:'minecraft:quartz_block',ring:'hakkai:cloudstone',pillar:'minecraft:quartz_block',cap:'minecraft:calcite',roof:'minecraft:quartz_block',light:'minecraft:pearlescent_froglight',door:'minecraft:iron_bars',hazard:{kind:'updraft'},hazardText:'上昇気流が体を浮かせる（短い浮遊と低速落下）',extra:2},
 {realm:7,name:'刻の大時計塔',guardian:'時計塔の刻守',wall:'hakkai:clockstone',floor:'minecraft:polished_tuff',accent:'minecraft:waxed_cut_copper',ring:'minecraft:amethyst_block',pillar:'minecraft:waxed_cut_copper',cap:'hakkai:clockstone',roof:'minecraft:polished_tuff',light:'minecraft:ochre_froglight',door:'minecraft:iron_bars',hazard:{kind:'haste'},hazardText:'時が速まり、番人たちが素早くなる（敵に移動速度上昇）',extra:3}
].map(k=>Object.freeze(k)));
export const SEAL_UNLIT='minecraft:obsidian';
// Relative positions (x, z) around a relic centre.
export const SEAL_PILLARS=Object.freeze([[13,13],[-13,13],[-13,-13],[13,-13]]);
export const SEAL_STONES=Object.freeze(SEAL_PILLARS.map(([x,z])=>Object.freeze([x-2*Math.sign(x),z])));
export const TOWERS=Object.freeze([[21,21],[-21,21],[-21,-21],[21,-21]]);
export const VAULT_BARRELS=Object.freeze([[-4,-5],[4,-5]]);
export const DOOR_CELLS=Object.freeze([-1,0,1].flatMap(dx=>[7,8].flatMap(dz=>[1,2,3].map(dy=>Object.freeze([dx,dy,dz])))));
const TAU=Math.PI*2;
const sm=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// Local gate coordinates: v runs through the gate, u across it.
export function gateLocal(g,x,z){const dx=x-g.x,dz=z-g.z;return g.axis==='x'?{u:dz,v:dx}:{u:dx,v:dz};}
// Did a player walk through the opening between two positions?
export function gateCrossed(g,prev,cur){
 if(!g||!prev||!cur)return false;
 const a=gateLocal(g,prev.x-.5,prev.z-.5),b=gateLocal(g,cur.x-.5,cur.z-.5);
 if(Math.sign(a.v)===Math.sign(b.v)||Math.abs(a.v-b.v)>6)return false;
 const t=a.v===b.v?0:a.v/(a.v-b.v),u=a.u+(b.u-a.u)*t,y=prev.y+(cur.y-prev.y)*t;
 return Math.abs(u)<=GATE_HALF+.3&&y>=g.G-.5&&y<=g.G+GATE_OPEN;
}
export function insideGate(g,l){
 if(!g||!l)return false;const {u,v}=gateLocal(g,l.x-.5,l.z-.5);
 return Math.abs(u)<=GATE_HALF+.3&&Math.abs(v)<=GATE_DEPTH&&l.y>=g.G-.5&&l.y<=g.G+GATE_OPEN;
}

// ctx: hash(x,z,r,salt), places, records [{r,x,z}], level(r) -> water level
// or null, raw(r,x,z) -> generator relief (optional; enables the ground
// test), bare(r,x,z,h) -> water-shaped height without the monuments' own
// protection, avoid(r,x,z,radius) -> true where another system owns the
// ground (built repeat sites).
export function createMonuments({hash,places=[],records=[],level=()=>null,raw,bare=(r,x,z,h)=>h,avoid=()=>false}){
 const gates=new Map(),cells=new Map(),gateCells=new Map();
 const placeList=r=>places.filter(s=>s.dim===r&&Number.isFinite(s.x)&&Number.isFinite(s.z));
 function farFrom(r,x,z,site,record){
  for(const s of placeList(r))if(Math.hypot(s.x-x,s.z-z)<site+(Number(s.size)||45)/2)return false;
  for(const p of records)if(p.r===r&&Math.hypot(p.x-x,p.z-z)<record)return false;
  return true;
 }
 // Ground test (needs raw): dry, not too high, not too broken.
 function ground(r,x,z,rad,maxG,slope=18){
  if(r===6||!raw)return {ok:true};
  const W=level(r),floor=(W??60)+3,hs=[];
  for(let i=0;i<=8;i++){const a=i*TAU/8,px=Math.round(x+(i?Math.cos(a)*rad:0)),pz=Math.round(z+(i?Math.sin(a)*rad:0));const h=bare(r,px,pz,raw(r,px,pz));if(!(h>=floor&&h<=maxG))return {ok:false};hs.push(h);}
  const spread=Math.max(...hs)-Math.min(...hs),G=Math.round(hs.reduce((a,b)=>a+b,0)/hs.length);
  return spread>slope?{ok:false,spread,G}:{ok:true,spread,G};
 }
 const levelG=(r,G,maxG,salt)=>r===6?98+Math.floor(hash(salt,r,r,9611)*8):Math.max((level(r)??60)+3,Math.min(maxG,Number.isFinite(G)?G:(level(r)??84)+6));
 function gate(r){
  if(!Number.isInteger(r)||r<0||r>7)return undefined;
  if(gates.has(r))return gates.get(r);
  let best;
  for(let i=0;i<48&&!best;i++){
   const a=hash(i,r,r,9601)*TAU,d=GATE_MIN+hash(i,r,r,9603)*(GATE_MAX-GATE_MIN);
   const x=Math.round(Math.cos(a)*d),z=Math.round(Math.sin(a)*d);
   if(!farFrom(r,x,z,240,150)||avoid(r,x,z,GATE_PAD+GATE_BLEND))continue;
   const g=ground(r,x,z,22,GATE_MAX_G[r]-2);if(!g.ok)continue;
   best={x,z,G:g.G};
  }
  if(!best){const a=hash(0,r,r,9601)*TAU,d=GATE_MIN+hash(0,r,r,9603)*(GATE_MAX-GATE_MIN);best={x:Math.round(Math.cos(a)*d),z:Math.round(Math.sin(a)*d)};
   if(raw&&r!==6)best.G=bare(r,best.x,best.z,raw(r,best.x,best.z));}
  const v=Object.freeze({kind:'gate',r,x:best.x,z:best.z,G:levelG(r,best.G,GATE_MAX_G[r],7),axis:hash(r,7,r,9605)<.5?'x':'z',pad:GATE_PAD,blend:GATE_BLEND,next:gateNext(r),key:`gate:${r}`,main:true,gx:0,gz:0,name:GATE_STYLE[r].name,style:GATE_STYLE[r]});
  gates.set(r,v);return v;
 }
 const gateCellOf=v=>Math.floor(v/GATE_CELL+.5);
 // The gate of a GATE_CELL square (the main gate for the centre square;
 // undefined when the square has no dry, moderate ground for one).
 function gateCell(r,gx,gz){
  if(!Number.isInteger(r)||r<0||r>7)return undefined;
  if(gx===0&&gz===0)return gate(r);
  const key=`${r}:${gx},${gz}`;if(gateCells.has(key))return gateCells.get(key);
  const main=gate(r),span=1-2*GATE_EDGE/GATE_CELL;let best,flat;
  for(let i=0;i<40&&!best;i++){
   const x=Math.round((gx+(hash(gx*32+i,gz,r,9641)-.5)*span)*GATE_CELL),z=Math.round((gz+(hash(gx,gz*32+i,r,9643)-.5)*span)*GATE_CELL);
   if(Math.hypot(x-main.x,z-main.z)<GATE_SPACING)continue;
   if(!farFrom(r,x,z,240,150)||avoid(r,x,z,GATE_PAD+GATE_BLEND))continue;
   const g=ground(r,x,z,22,GATE_MAX_G[r]-2);
   if(!g.ok){if(g.spread!==undefined&&g.spread<=30&&(!flat||g.spread<flat.spread))flat={x,z,G:g.G,spread:g.spread};continue;}
   best={x,z,G:g.G};
  }
  best??=flat;
  const v=best?Object.freeze({kind:'gate',r,x:best.x,z:best.z,G:levelG(r,best.G,GATE_MAX_G[r],gx*37+gz*11+7),axis:hash(gx,gz,r,9645)<.5?'x':'z',pad:GATE_PAD,blend:GATE_BLEND,next:gateNext(r),key:`gate:${r}:${gx},${gz}`,main:false,gx,gz,name:GATE_STYLE[r].name,style:GATE_STYLE[r]}):undefined;
  gateCells.set(key,v);if(gateCells.size>4096)gateCells.clear();return v;
 }
 // Gates that may lie within ~GATE_EDGE of (x,z): the main gate and the
 // gate of the square holding (x,z).
 function gatesAt(r,x,z){const g=gate(r),c=gateCell(r,gateCellOf(x),gateCellOf(z));return c&&c!==g?[g,c]:[g];}
 // The nearest gate to (x,z): the squares around it (wider when empty).
 // budget: at most this many squares not planned yet are planned in this
 // call (each costs some terrain samples); the others are skipped this time,
 // so a per-tick caller spreads the work and gets the exact answer within a
 // few calls (the square holding (x,z) comes first).
 function nearestGate(r,x,z,budget=Infinity){
  if(!Number.isInteger(r)||r<0||r>7||!Number.isFinite(x)||!Number.isFinite(z))return undefined;
  const gx=gateCellOf(x),gz=gateCellOf(z);let best=gate(r),bd=Math.hypot(best.x-x,best.z-z),missing=false;
  const look=(cx,cz)=>{if(cx===0&&cz===0)return best;if(!gateCells.has(`${r}:${cx},${cz}`)){if(budget<=0){missing=true;return undefined;}budget--;}return gateCell(r,cx,cz);};
  const consider=c=>{if(!c)return;const d=Math.hypot(c.x-x,c.z-z);if(d<bd){bd=d;best=c;}};
  consider(look(gx,gz));
  for(let R=1;R<=3;R++){
   for(let dx=-R;dx<=R;dx++)for(let dz=-R;dz<=R;dz++)if(Math.max(Math.abs(dx),Math.abs(dz))===R)consider(look(gx+dx,gz+dz));
   // A gate in a farther ring is at least R*CELL+EDGE away.
   if(missing||bd<=R*GATE_CELL+GATE_EDGE)break;
  }
  return best;
 }
 function relicCell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  let v;
  const centre=gx===0&&gz===0;
  if(centre||hash(gx,gz,r,9621)<.6){
   // The centre cell is guaranteed one relic near the start when any dry
   // free ground exists: 48 tries, then the flattest dry candidate (the
   // levelling pad absorbs the slope).
   const tries=centre?48:16;let best;
   const make=(x,z,G)=>Object.freeze({kind:'relic',r,x,z,G,gx,gz,key:`${r}:${x},${z}`,pad:RELIC_PAD,blend:RELIC_BLEND,name:RELIC_KINDS[r].name,style:RELIC_KINDS[r],
     seals:Object.freeze(SEAL_STONES.map(([dx,dz])=>Object.freeze({x:x+dx,y:G+1,z:z+dz}))),
     lamps:Object.freeze(SEAL_PILLARS.map(([dx,dz])=>Object.freeze({x:x+dx,y:G+10,z:z+dz}))),
     altar:Object.freeze({x,y:G+1,z}),door:Object.freeze(DOOR_CELLS.map(([dx,dy,dz])=>Object.freeze({x:x+dx,y:G+dy,z:z+dz}))),
     barrels:Object.freeze(VAULT_BARRELS.map(([dx,dz])=>Object.freeze({x:x+dx,y:G+1,z:z+dz})))});
   for(let i=0;i<tries&&!v;i++){
    const x=Math.round((gx-.5+.12+hash(gx*32+i,gz,r,9623)*.76)*RELIC_CELL),z=Math.round((gz-.5+.12+hash(gx,gz*32+i,r,9625)*.76)*RELIC_CELL);
    if(Math.hypot(x,z)<RELIC_MIN||gatesAt(r,x,z).some(g=>Math.hypot(x-g.x,z-g.z)<RELIC_PAD+GATE_PAD+260))continue;
    if(!farFrom(r,x,z,230,150)||avoid(r,x,z,RELIC_PAD+RELIC_BLEND))continue;
    const gr=ground(r,x,z,30,RELIC_MAX_G[r]-2);
    if(!gr.ok){if(centre&&gr.spread!==undefined&&(!best||gr.spread<best.spread))best={x,z,G:gr.G,spread:gr.spread};continue;}
    v=make(x,z,levelG(r,gr.G,RELIC_MAX_G[r],gx*31+gz));
   }
   if(!v&&best)v=make(best.x,best.z,levelG(r,best.G,RELIC_MAX_G[r],gx*31+gz));
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 const cellOf=v=>Math.floor(v/RELIC_CELL+.5);
 function relicsNear(r,x,z){const gx=cellOf(x),gz=cellOf(z),out=[];for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=relicCell(r,gx+dx,gz+dz);if(c)out.push(c);}return out;}
 function within(r,x0,z0,x1,z1){
  const out=[],seen=new Set(),inBox=m=>m&&m.x>=x0&&m.x<=x1&&m.z>=z0&&m.z<=z1;
  if(GATES_BUILT){
   const g=gate(r);if(inBox(g)){out.push(g);seen.add(g);}
   for(let gx=gateCellOf(x0)-1;gx<=gateCellOf(x1)+1;gx++)for(let gz=gateCellOf(z0)-1;gz<=gateCellOf(z1)+1;gz++){const c=gateCell(r,gx,gz);if(inBox(c)&&!seen.has(c)){out.push(c);seen.add(c);}}
  }
  for(let gx=cellOf(x0)-1;gx<=cellOf(x1)+1;gx++)for(let gz=cellOf(z0)-1;gz<=cellOf(z1)+1;gz++){const c=relicCell(r,gx,gz);if(c&&c.x>=x0&&c.x<=x1&&c.z>=z0&&c.z<=z1)out.push(c);}
  return out;
 }
 // The monument whose levelled ground covers (x,z) (pad plus blend).
 function near(r,x,z,extra=0){
  if(!Number.isInteger(r)||r<0||r>7)return undefined;
  if(GATES_BUILT)for(const g of gatesAt(r,x,z))if(Math.abs(g.x-x)<=g.pad+g.blend+extra&&Math.abs(g.z-z)<=g.pad+g.blend+extra&&Math.hypot(g.x-x,g.z-z)<=g.pad+g.blend+extra)return g;
  // Relics sit at least 184 blocks inside their cell, beyond any reach.
  const c=relicCell(r,cellOf(x),cellOf(z));
  return c&&Math.hypot(c.x-x,c.z-z)<=c.pad+c.blend+extra?c:undefined;
 }
 // Water protection for the hydrology (1 = free, 0 = no water shaping).
 function maskAt(r,x,z){
  const m=near(r,x,z,50);if(!m)return 1;
  return sm((Math.hypot(m.x-x,m.z-z)-(m.pad+m.blend+6))/44);
 }
 // Level ground: the pad at G, blending back to the terrain.
 function shape(r,x,z,h){
  const m=near(r,x,z);if(!m)return h;
  const d=Math.hypot(m.x-x,m.z-z);
  if(h<0)return d<=m.pad+4?m.G:h;
  if(d<=m.pad)return m.G;
  const w=sm((d-m.pad)/m.blend);
  return Math.round(m.G*(1-w)+h*w);
 }
 // Sky realm: islands always form under and around the monuments.
 function skyBias(x,z){const m=near(6,x,z,8);if(!m)return 0;const d=Math.hypot(m.x-x,m.z-z);return 1.2*(1-sm((d-(m.pad+m.blend*.6))/10));}
 // Road stops: in front of the gate's opening (on the side facing the realm
 // centre) and in front of the south entrance of the relics of the central
 // cells, so the road network leads to them without crossing their walls.
 function gateEntry(g){const s=(g.axis==='x'?Math.sign(-g.x):Math.sign(-g.z))||1,o=g.pad+ROAD_CLEAR+4;return g.axis==='x'?{x:g.x+s*o,z:g.z}:{x:g.x,z:g.z+s*o};}
 const relicEntry=c=>({x:c.x,z:c.z+c.pad+ROAD_CLEAR+3});
 function stops(r){
  const out=[];
  if(GATES_BUILT){const g=gate(r);out.push({...gateEntry(g),name:g.name,gate:true});}
  for(let gx=-1;gx<=1;gx++)for(let gz=-1;gz<=1;gz++){const c=relicCell(r,gx,gz);if(c)out.push({...relicEntry(c),name:c.name,relic:true});}
  return out;
 }
 // Keep-out circles for roads: pad plus the road's shoulder, so neither
 // the road surface nor its smoothing reaches the paved ground.
 function obstacles(r){
  const out=[];
  if(GATES_BUILT)for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){const g=gateCell(r,gx,gz);if(g)out.push({x:g.x,z:g.z,R:g.pad+ROAD_CLEAR});}
  for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){const c=relicCell(r,gx,gz);if(c)out.push({x:c.x,z:c.z,R:c.pad+ROAD_CLEAR});}
  return out;
 }
 // Roads and decorations stay off the pads; the dark realm's roof opens
 // above a gate (the beacon light reaches the sky).
 const onPad=(r,x,z)=>{const m=near(r,x,z);return Boolean(m&&Math.hypot(m.x-x,m.z-z)<=m.pad+1);};
 // No cave roof over a gate or relic (the underground garden's roof).
 const openSky=(r,x,z)=>{const m=near(r,x,z,8);return Boolean(m&&Math.hypot(m.x-x,m.z-z)<=m.pad+8);};
 function touches(r,x0,z0,x1,z1){
  for(const m of within(r,x0-RELIC_PAD-RELIC_BLEND,z0-RELIC_PAD-RELIC_BLEND,x1+RELIC_PAD+RELIC_BLEND,z1+RELIC_PAD+RELIC_BLEND)){
   const R=m.pad+m.blend,dx=Math.max(x0-m.x,0,m.x-x1),dz=Math.max(z0-m.z,0,m.z-z1);if(Math.hypot(dx,dz)<=R)return true;
  }
  return false;
 }
 // Column: {parts:[[y0,y1,block]], barrels:[{y,grade}], monument}.
 function column(r,x,z){
  const m=near(r,x,z);if(!m)return undefined;
  return m.kind==='gate'?gateColumn(m,x,z):relicColumn(m,x,z);
 }
 function gateColumn(g,x,z){
  const s=g.style,G=g.G,{u,v}=gateLocal(g,x,z),au=Math.abs(u),av=Math.abs(v),d=Math.hypot(x-g.x,z-g.z),out=[];
  if(d>g.pad)return undefined;
  // Pavement: a glowing threshold through the opening, an edge ring.
  out.push([G,G,au<=GATE_HALF&&av<=1?s.glow:d>=g.pad-1.5?s.cap:(au+av)%6===0?s.accent:s.floor]);
  // Plinth and steps, then the two pillars with accent bands and a
  // glowing inner face.
  if(au>GATE_HALF&&au<=14&&av<=5)out.push([G+1,G+2,s.base]);
  if(au>GATE_HALF&&au<=12&&av<=4){
   for(const [a,b] of [[3,7],[9,14],[16,21],[23,29]])out.push([G+a,G+b,s.body]);
   for(const y of [8,15,22])out.push([G+y,G+y,s.accent]);
   if(au<=GATE_HALF+1&&av<=1)out.push([G+3,G+18,s.glow]);
  }
  // The arch over the opening and the lintel.
  if(au<=GATE_HALF&&av<=3){const inner=G+18+Math.round(Math.sqrt(Math.max(0,36-u*u)));out.push([inner+1,G+29,s.body]);if(au<=1&&av<=1)out.push([inner+1,inner+1,s.glow]);}
  if(au<=13&&av<=4)out.push([G+30,G+30,s.cap]);
  if(au<=9&&av<=3)out.push([G+31,G+32,s.body]);
  if(au>=10&&au<=12&&av<=1.5)out.push([G+31,G+35,s.accent]);
  if(au<=5&&av<=2)out.push([G+33,G+33,s.cap]);
  // A beacon on an iron base: its light column marks the gate from afar.
  const bx=x-g.x,bz=z-g.z;
  if(Math.abs(bx)<=1&&Math.abs(bz)<=1)out.push([G+34,G+34,'minecraft:iron_block']);
  else if(au<=5&&av<=2)out.push([G+34,G+34,s.cap]);
  if(bx===0&&bz===0)out.push([G+35,G+35,'minecraft:beacon']);
  return {parts:out,barrels:[],monument:g};
 }
 function relicColumn(c,x,z){
  const k=c.style,G=c.G,dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz),cheb=Math.max(Math.abs(dx),Math.abs(dz)),out=[],barrels=[];
  if(d>RELIC_WALL+1.5)return d<=c.pad?{parts:[[G,G,k.floor]],barrels,monument:c}:undefined;
  // Pavement: cross paths and two rings.
  out.push([G,G,Math.abs(dx)<=1||Math.abs(dz)<=1?k.accent:(d>=11.5&&d<12.5)||(d>=23.5&&d<24.5)?k.ring:k.floor]);
  // Outer wall with crenels and four entrances.
  const gap=Math.abs(dx)<=2||Math.abs(dz)<=2;
  if(d>=29&&d<=31.2&&!gap){out.push([G+1,G+4,k.wall]);if((Math.round(Math.atan2(dz,dx)*16/Math.PI)&1)===0)out.push([G+5,G+5,k.wall]);}
  for(const [tx,tz] of TOWERS){const td=Math.hypot(dx-tx,dz-tz);if(td<=3){out.push([G+1,G+9,k.wall],[G+10,G+10,k.cap]);if(dx===tx&&dz===tz)out.push([G+11,G+11,k.light]);}}
  // Seal pillars (an unlit stone on top until the seal is broken) and the
  // seal stones in front of them.
  for(const [px,pz] of SEAL_PILLARS)if(Math.abs(dx-px)<=1&&Math.abs(dz-pz)<=1){out.push([G+1,G+8,k.pillar],[G+9,G+9,k.cap]);if(dx===px&&dz===pz)out.push([G+10,G+10,SEAL_UNLIT]);}
  for(const [sx,sz] of SEAL_STONES)if(dx===sx&&dz===sz)out.push([G+1,G+1,'minecraft:lodestone']);
  // The sanctum: sealed door on the south side, the altar, two vault
  // barrels and lights inside.
  if(cheb<=8){
   if(cheb>=7){
    if(dz>=7&&Math.abs(dx)<=1)out.push([G+1,G+3,k.door],[G+4,G+9,k.wall]);
    else out.push([G+1,G+9,k.wall]);
   }
   out.push([G+10,G+10,k.roof]);
   if(cheb===8)out.push([G+11,G+11,k.cap]);
   if(Math.abs(dx)===5&&Math.abs(dz)===5)out.push([G+1,G+1,k.light]);
   if(dx===0&&dz===0)out.push([G+1,G+1,'minecraft:lodestone']);
   for(const [bx,bz] of VAULT_BARRELS)if(dx===bx&&dz===bz)barrels.push({y:G+1,grade:'relic'});
  }
  return {parts:out,barrels,monument:c};
 }
 // Which interactive point of a relic is at this block, if any.
 function relicPoint(r,l){
  const x=Math.floor(l.x),y=Math.floor(l.y),z=Math.floor(l.z),c=relicCell(r,cellOf(x),cellOf(z));if(!c||Math.hypot(c.x-x,c.z-z)>c.pad)return undefined;
  if(x===c.altar.x&&y===c.altar.y&&z===c.altar.z)return {relic:c,role:'altar'};
  const i=c.seals.findIndex(s=>s.x===x&&s.y===y&&s.z===z);
  return i>=0?{relic:c,role:'seal',index:i}:undefined;
 }
 return {gate,gateCell,nearestGate,relicCell,relicsNear,within,near,maskAt,shape,skyBias,stops,obstacles,gateEntry,relicEntry,onPad,openSky,touches,column,relicPoint};
}
