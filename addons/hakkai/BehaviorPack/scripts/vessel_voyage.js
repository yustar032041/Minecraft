// Smooth ship and airship motion.
//
// While a ship moves, every hull block is replaced by a stand-in entity that
// draws the same block faces (vessel_visual.js). Entities are moved every tick
// with eased motion and the client interpolates between ticks, so the ship
// glides instead of jumping. People and mobs on board ride a seat on the block
// below them; items and kinetic overlays are carried by teleport. The cells
// the ship occupies hold invisible, non-colliding `hakkai:vessel_reserve`
// blocks so water, building and other ships cannot enter them, and they carry
// the ship's block light. When the ship stops, real blocks are placed back.
//
// A record of each voyage (entity ids, reserved cells) is stored in a world
// dynamic property and every stand-in stores its block and target cell, so an
// interrupted voyage (server stop, crash, unloaded chunk) is completed later.
// All writes are synchronous best effort; Bedrock cannot make them atomic.
import {HELM,collectVessel,analyzeVessel,helmFacing,helmMotion,rotatedPermutation,VESSEL_LIMIT,CRUISE_LIMIT} from './vessel.js';
import {blockVisual,cullHiddenFaces,visualProperties} from './vessel_visual.js';

export const VESSEL_ENTITY='hakkai:vessel_block',RESERVE='hakkai:vessel_reserve',VESSEL_TAG='hakkai_vessel_block',CARGO_TAG='hakkai_vessel_cargo';
export const RECORD_PREFIX='hakkai:voyage:',POCKET_LIMIT=512,RECORD_LIMIT=30000;
// Bedrock draws an entity model's north side toward world south at yaw 0, so
// stand-ins spawn at yaw 180 to keep model faces aligned with world faces.
export const MODEL_YAW=180;
const AIR='minecraft:air',WATER='minecraft:water';
const V6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const key=p=>`${p.x},${p.y},${p.z}`;
const parseKey=k=>{const [x,y,z]=k.split(',').map(Number);return {x,y,z};};
const add=(p,v)=>({x:p.x+v[0],y:p.y+v[1],z:p.z+v[2]});
function loaded(d,p){if(!d.isChunkLoaded(p))throw Error('unloaded');const b=d.getBlock(p);if(!b)throw Error('unavailable');return b;}
function statesOf(permutation){try{return {...(permutation?.getAllStates?.()??{})};}catch{return {};}}
const sameStates=(a,b)=>{const ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>a[k]===b[k]);};
const passableId=id=>id===AIR||id===WATER;
// Smooth position profiles. accel/decel take two block-durations so their
// speed joins a constant-speed segment without a jolt.
export const PROFILES=Object.freeze({
 single:t=>t*t*(3-2*t),
 accel:t=>t*t,
 linear:t=>t,
 decel:t=>1-(1-t)*(1-t)
});
export function segmentDuration(profile,interval,turn){
 const d=Number.isFinite(interval)?Math.max(5,interval|0):20;
 if(turn)return Math.max(20,d*2);
 return profile==='single'?Math.ceil(d*1.5):profile==='linear'?d:d*2;
}
// Position of a cell-centred point after a fraction of a motion.
export function transformPoint(p,motion,pivot,f){
 if(motion.kind==='shift')return {x:p.x+motion.v[0]*f,y:p.y+motion.v[1]*f,z:p.z+motion.v[2]*f};
 const a=motion.step*f*Math.PI/2,c=Math.cos(a),s=Math.sin(a),dx=p.x-pivot.x,dz=p.z-pivot.z;
 return {x:pivot.x+dx*c-dz*s,y:p.y,z:pivot.z+dx*s+dz*c};
}
const finalCell=(cell,motion,helm)=>{
 if(motion.kind==='shift')return add(cell,motion.v);
 const dx=cell.x-helm.x,dz=cell.z-helm.z;
 return motion.step===1?{x:helm.x-dz,y:cell.y,z:helm.z+dx}:{x:helm.x+dz,y:cell.y,z:helm.z-dx};
};

// Air/water cells that travel with the ship: dry spaces below the waterline
// (inside an open boat, a hold) and enclosed rooms above it. Foreign blocks
// inside the ship are not pockets and will block motion like any obstacle.
export function computePockets(d,cells,waterline){
 const hull=new Set(cells.map(key));
 const xs=cells.map(c=>c.x),ys=cells.map(c=>c.y),zs=cells.map(c=>c.z);
 const min={x:Math.min(...xs)-1,y:Math.min(...ys)-1,z:Math.min(...zs)-1},max={x:Math.max(...xs)+1,y:Math.max(...ys)+1,z:Math.max(...zs)+1};
 const inside=p=>p.x>=min.x&&p.x<=max.x&&p.y>=min.y&&p.y<=max.y&&p.z>=min.z&&p.z<=max.z;
 const boundary=p=>p.x===min.x||p.x===max.x||p.y===min.y||p.y===max.y||p.z===min.z||p.z===max.z;
 const kind=new Map();
 const cellKind=p=>{const k=key(p);if(!kind.has(k)){const id=hull.has(k)?'hull':loaded(d,p).typeId;kind.set(k,id);}return kind.get(k);};
 const wl=Number.isFinite(waterline)?waterline:-Infinity;
 const flood=(seedOk,stepOk)=>{
  const seen=new Set(),queue=[];
  for(let x=min.x;x<=max.x;x++)for(let y=min.y;y<=max.y;y++)for(let z=min.z;z<=max.z;z++){const p={x,y,z};if(boundary(p)&&seedOk(p)){seen.add(key(p));queue.push(p);}}
  for(let i=0;i<queue.length;i++)for(const v of V6){const n=add(queue[i],v),k=key(n);if(seen.has(k)||!inside(n)||!stepOk(n,v))continue;seen.add(k);queue.push(n);}
  return seen;
 };
 const open=p=>passableId(cellKind(p));
 // Water reaches only cells at or below the waterline and never flows upward.
 const wet=flood(p=>p.y<=wl&&open(p),(p,v)=>v[1]!==1&&p.y<=wl&&open(p));
 const reach=flood(p=>open(p),p=>open(p));
 const pockets=[];
 for(let x=min.x+1;x<max.x;x++)for(let y=min.y+1;y<max.y;y++)for(let z=min.z+1;z<max.z;z++){
  const p={x,y,z},k=key(p);if(hull.has(k)||!open(p))continue;
  if(p.y<=wl?!wet.has(k):!reach.has(k))pockets.push(p);
  if(pockets.length>POCKET_LIMIT)return {reason:'pockets'};
 }
 return {pockets};
}

function heightOk(d,y){try{const r=d.heightRange;return !r||(y>=r.min&&y<r.max);}catch{return true;}}

// onSettled({meta,helm,dim,recovered,voyage}) runs whenever a voyage ends with
// its blocks placed (normally, aborted before moving, or restored after a
// restart); `meta` is the caller's small JSON tag given to start().
export function createVoyageSystem({world,resolve,kineticNetwork,ItemStack,report=()=>{},notice=()=>{},now,syncVisual=()=>{},onSettled=()=>{}}){
 const voyages=new Map(),activeHelms=new Set(),recovering=new Map();let serial=0,recordsLoaded=false;
 const claimed=new Map();// dim -> Set of reserved cell keys (active + recovering)
 function claim(dim,k,on){let s=claimed.get(dim);if(!s)claimed.set(dim,s=new Set());if(on)s.add(k);else s.delete(k);}
 const reservePermutation=(light,solid)=>{let p=resolve(RESERVE);if(light)p=p.withState('hakkai:light',light);if(solid)p=p.withState('hakkai:solid',1);return p;};
 const waterPermutation=()=>resolve(WATER);

 // `cells` (recovery only): [{p,id}] blocks put back from the saved stand-ins.
 function settled(meta,helm,dim,recovered,voyage,cells){try{onSettled({meta,helm,dim,recovered,voyage,cells});}catch(err){report('航行の終了処理',err);}}
 function persist(v){
  const record={v:1,dim:v.d.id,helm:v.pendingHelm??v.helm,meta:v.meta??null,wl:v.info.mode==='water'?v.waterline:null,ents:v.parts.map(p=>p.entityId).filter(Boolean),res:[...v.reserves].map(([k,r])=>[...k.split(',').map(Number),r.light|0,r.water?1:0])};
  const text=JSON.stringify(record);if(text.length>RECORD_LIMIT)throw Error('voyage record too large');
  world.setDynamicProperty(RECORD_PREFIX+v.id,text);
 }
 const dropRecord=id=>{try{world.setDynamicProperty(RECORD_PREFIX+id,undefined);}catch(err){report('航行記録の削除',err);}};

 // ---------- planning ----------
 function passableFor(v,p,own){
  const k=key(p);if(own.has(k))return {ok:true};
  if(!heightOk(v.d,p.y))return {ok:false,reason:'height'};
  const b=loaded(v.d,p),id=b.typeId;
  if(id===AIR)return {ok:true,id};
  if(id===WATER&&(v.info.mode==='water'?p.y<=v.waterline:true))return {ok:true,id};
  return {ok:false,reason:'blocked',block:id,at:p};
 }
 function strangerIn(v,cells){
  if(!cells.size)return false;
  const ps=[...cells].map(parseKey),xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),zs=ps.map(p=>p.z);
  const c={x:(Math.min(...xs)+Math.max(...xs)+1)/2,y:(Math.min(...ys)+Math.max(...ys)+1)/2,z:(Math.min(...zs)+Math.max(...zs)+1)/2};
  const r=Math.hypot(Math.max(...xs)-Math.min(...xs)+1,Math.max(...ys)-Math.min(...ys)+1,Math.max(...zs)-Math.min(...zs)+1)/2+1;
  for(const e of v.d.getEntities({location:c,maxDistance:r})){
   if(!e?.isValid||v.carriedIds.has(e.id)||e.typeId===VESSEL_ENTITY||e.typeId==='minecraft:item'||e.typeId==='minecraft:xp_orb'||e.typeId==='hakkai:kinetic_visual')continue;
   const l=e.location;if(!l)continue;const base={x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)};
   if(cells.has(key(base))||cells.has(key({...base,y:base.y+1})))return true;
  }
  return false;
 }
 function plan(v,motion){
  try{
   if(v.info.mode==='water'&&motion.kind==='shift'&&motion.v[1]!==0)return {ok:false,reason:'water_vertical'};
   const descending=motion.kind==='shift'&&motion.v[1]<0;
   if(v.info.mode==='air'&&!v.info.airborne&&!descending)return {ok:false,reason:'lift'};
   if(!descending&&!v.info.powered)return {ok:false,reason:v.info.running?'thrust':'power'};
   const own=v.own,dest=v.parts.map(p=>finalCell(p.cell,motion,v.helm)),destPockets=v.pockets.map(p=>finalCell(p,motion,v.helm));
   const newOwn=new Set([...dest,...destPockets].map(key)),entering=new Set([...newOwn].filter(k=>!own.has(k)));
   for(const k of entering){const r=passableFor(v,parseKey(k),own);if(!r.ok)return r;}
   if(v.info.mode==='water'){
    const bottoms=new Map();for(const p of [...dest,...destPockets]){const c=`${p.x},${p.z}`;if(!bottoms.has(c)||bottoms.get(c).y>p.y)bottoms.set(c,p);}
    for(const p of bottoms.values()){const below={x:p.x,y:p.y-1,z:p.z},k=key(below);if(newOwn.has(k)||own.has(k))continue;if(loaded(v.d,below).typeId!==WATER)return {ok:false,reason:'shallow',at:below};}
   }
   const swept=new Set(entering);
   if(motion.kind==='turn'){
    // Sample the arc densely enough (about every half block at the rim) that
    // no cell the hull passes through is skipped.
    const pivot={x:v.helm.x+.5,z:v.helm.z+.5},all=[...v.parts.map(p=>p.cell),...v.pockets];
    const rim=Math.max(1,...all.map(c=>Math.hypot(c.x+.5-pivot.x,c.z+.5-pivot.z))),n=Math.min(64,Math.max(4,Math.ceil(rim*Math.PI)));
    const fractions=Array.from({length:n-1},(_,i)=>(i+1)/n);
    for(const f of fractions)for(const c of all){
     const q=transformPoint({x:c.x+.5,y:c.y,z:c.z+.5},motion,pivot,f),cell={x:Math.floor(q.x),y:c.y,z:Math.floor(q.z)},k=key(cell);
     if(own.has(k)||newOwn.has(k)||swept.has(k))continue;
     const r=passableFor(v,cell,own);if(!r.ok)return {...r,reason:r.reason==='blocked'?'sweep':r.reason};swept.add(k);
    }
   }
   if(strangerIn(v,swept))return {ok:false,reason:'entity'};
   return {ok:true,motion,dest,destPockets,newOwn};
  }catch(err){report('航行計画',err);return {ok:false,reason:'unloaded'};}
 }

 // ---------- start ----------
 // opts.autopilot: keep cruising without a seated pilot (crewed NPC ships).
 function start(helmBlock,pilot,command,count=1,opts={}){
  const d=helmBlock.dimension,helm={x:helmBlock.x,y:helmBlock.y,z:helmBlock.z},hk=`${d.id}:${key(helm)}`;
  if(activeHelms.has(hk))return {ok:false,reason:'busy'};
  const facing=helmFacing(helmBlock);if(facing===undefined)return {ok:false,reason:'anchor'};
  let selection,info,pockets;
  try{
   selection=collectVessel(d,helm,VESSEL_LIMIT);if(!selection.parts)return {ok:false,reason:selection.reason};
   info=analyzeVessel(d,selection.parts,{kineticNetwork});
   if(info.mode==='water'&&info.waterline===undefined)return {ok:false,reason:'not_afloat'};
   const pr=computePockets(d,selection.parts.map(p=>p.p),info.waterline);if(!pr.pockets)return {ok:false,reason:pr.reason};pockets=pr.pockets;
  }catch(err){report('航行の準備',err);return {ok:false,reason:'unloaded'};}
  const parts=selection.parts.map(p=>({id:p.id,permutation:p.permutation,states:statesOf(p.permutation),cell:{...p.p},visual:blockVisual(p.id,p.permutation)}));
  if(parts.some(p=>!p.visual))return {ok:false,reason:'visual'};
  cullHiddenFaces(parts);
  const v={id:`${now().toString(36)}${(serial++).toString(36)}`,d,hk,helm,facing,pilot,command,remaining:Math.max(1,Math.min(CRUISE_LIMIT,count|0)),parts,pockets,info,waterline:info.waterline,
   own:new Set([...parts.map(p=>p.cell),...pockets].map(key)),reserves:new Map(),solid:new Set(parts.map(p=>key(p.cell))),carriedIds:new Set(),carried:[],yaw:MODEL_YAW,phase:'spawning',stop:false,cruise:(count|0)>1,autopilot:!!opts.autopilot,meta:opts.meta};
  for(const e of shipEntities(v))v.carriedIds.add(e.id);
  const motion=helmMotion(facing,command);if(!motion)return {ok:false,reason:'invalid'};
  const first=plan(v,motion);if(!first.ok)return first;
  if(JSON.stringify({ents:parts.map(()=>'x'.repeat(20)),res:[...v.own].map(k=>`[${k},15,1]`)}).length>RECORD_LIMIT)return {ok:false,reason:'record'};
  try{
   for(const part of parts){
    const loc={x:part.cell.x+.5,y:part.cell.y,z:part.cell.z+.5};
    const e=d.spawnEntity(VESSEL_ENTITY,loc,{initialPersistence:true});if(!e?.isValid)throw Error('stand-in spawn failed');
    part.entity=e;part.entityId=e.id;
    try{e.setRotation({x:0,y:MODEL_YAW});}catch{}
    for(const [k,val] of Object.entries(visualProperties(part.visual)))e.setProperty(k,val);
    e.addTag(VESSEL_TAG);e.setDynamicProperty('hakkai:voyage',v.id);
    e.setDynamicProperty('hakkai:block',JSON.stringify({id:part.id,states:part.states}));e.setDynamicProperty('hakkai:cell',key(part.cell));
   }
  }catch(err){for(const p of parts)try{p.entity?.remove();}catch{}report('航行の展開',err);return {ok:false,reason:'failed'};}
  v.convertAt=now()+1;v.firstPlan=first;activeHelms.add(hk);voyages.set(v.id,v);
  return {ok:true,voyage:v,count:parts.length};
 }

 // Block -> stand-in. The stand-ins existed for a tick already, so the client
 // has their appearance before the blocks disappear (no flicker).
 function convert(v){
  const d=v.d,written=[],moved=[];
  const abort=(reason,err)=>{
   for(const w of written.reverse())try{const b=loaded(d,w.cell);if(b.typeId===RESERVE)b.setPermutation(w.before);}catch(e){report('航行開始の復旧',e);}
   for(const m of moved)try{restoreCargo(m.part,loaded(d,m.part.cell));}catch(e){report('船荷の復旧',e);}
   for(const p of v.parts)try{p.entity?.remove();}catch{}
   for(const k of v.reserves.keys())claim(d.id,k,false);v.reserves.clear();
   voyages.delete(v.id);activeHelms.delete(v.hk);if(err)report('航行開始',err);dropRecord(v.id);settled(v.meta,v.helm,d.id,false,v);
   if(v.pilot?.isValid)notice(v.pilot,`§e出航できません：${reason}`);
  };
  try{
   for(const part of v.parts){const b=loaded(d,part.cell);if(b.typeId!==part.id||!sameStates(statesOf(b.permutation),part.states))return abort('船体が変化しました');}
   for(const p of v.pockets){if(!passableId(loaded(d,p).typeId))return abort('船内に物が置かれました');}
   const again=plan(v,v.firstPlan.motion);if(!again.ok)return abort('進路が変わりました');
   // Cargo first: a barrel must be empty before its block is replaced.
   for(const part of v.parts){if(part.id!=='minecraft:barrel')continue;const from=containerOf(loaded(d,part.cell)),to=part.entity.getComponent('minecraft:inventory')?.container;
    if(!from||!to)throw Error('cargo container unavailable');moved.push({part});
    for(let i=0;i<from.size;i++){const item=from.getItem(i);if(!item)continue;to.setItem(i,item);if(!to.getItem(i))throw Error('cargo copy failed');from.setItem(i,undefined);}
   }
   for(const part of v.parts){const b=loaded(d,part.cell),before=b.permutation;written.push({cell:part.cell,before});b.setPermutation(reservePermutation(part.visual.light,true));
    if(loaded(d,part.cell).typeId!==RESERVE)throw Error('reserve write failed');v.reserves.set(key(part.cell),{light:part.visual.light|0,solid:true,water:false});claim(d.id,key(part.cell),true);}
   for(const p of v.pockets){const b=loaded(d,p),before=b.permutation,water=b.typeId===WATER;written.push({cell:p,before});b.setPermutation(reservePermutation(0));
    if(loaded(d,p).typeId!==RESERVE)throw Error('pocket write failed');v.reserves.set(key(p),{light:0,solid:false,water});claim(d.id,key(p),true);}
   persist(v);
  }catch(err){return abort('書き込みに失敗しました',err);}
  mountRiders(v);
  for(const e of v.carried)try{e.entity.addTag(CARGO_TAG);}catch{}
  v.phase='moving';beginSegment(v,v.firstPlan,v.remaining===1?'single':'accel');
 }
 function containerOf(block){try{return block.getComponent('minecraft:inventory')?.container;}catch{return undefined;}}
 function restoreCargo(part,block){
  const from=part.entity?.getComponent?.('minecraft:inventory')?.container;if(!from)return;
  const to=block?.typeId==='minecraft:barrel'?containerOf(block):undefined;
  for(let i=0;i<from.size;i++){const item=from.getItem(i);if(!item)continue;
   try{if(!to||to.getItem(i))throw Error('no free barrel slot');to.setItem(i,item);if(!to.getItem(i))throw Error('barrel write failed');from.setItem(i,undefined);}
   catch{try{const l=part.entity.location;part.entity.dimension.spawnItem(item,{x:l.x,y:l.y+.6,z:l.z});from.setItem(i,undefined);}catch(err){report('船荷の取り出し',err);}}
  }
 }

 // Everything standing on or inside the hull box (up to 3 blocks above it).
 function shipEntities(v){
  const cells=v.parts.map(p=>p.cell),xs=cells.map(c=>c.x),ys=cells.map(c=>c.y),zs=cells.map(c=>c.z);
  const min={x:Math.min(...xs),y:Math.min(...ys),z:Math.min(...zs)},max={x:Math.max(...xs)+1,y:Math.max(...ys)+3,z:Math.max(...zs)+1};
  const c={x:(min.x+max.x)/2,y:(min.y+max.y)/2,z:(min.z+max.z)/2},r=Math.hypot(max.x-min.x,max.y-min.y,max.z-min.z)/2+1;
  const ownIds=new Set(v.parts.map(p=>p.entityId).filter(Boolean));let found=[];try{found=v.d.getEntities({location:c,maxDistance:r});}catch{}
  return found.filter(e=>{if(!e?.isValid||ownIds.has(e.id)||e.typeId===VESSEL_ENTITY)return false;const l=e.location;return !!l&&l.x>=min.x&&l.x<max.x&&l.y>=min.y&&l.y<max.y&&l.z>=min.z&&l.z<max.z;});
 }
 // People/mobs sit on the hull block under them; everything else is carried.
 function mountRiders(v){
  const byCell=new Map(v.parts.map(p=>[key(p.cell),p]));
  for(const e of shipEntities(v)){
   const l=e.location;v.carriedIds.add(e.id);
   if(e.typeId!=='minecraft:item'&&e.typeId!=='minecraft:xp_orb'&&e.typeId!=='hakkai:kinetic_visual'){
    try{if(e.getComponent?.('minecraft:riding'))throw Error('already riding');
     let seat;for(let dy=1;dy<=3&&!seat;dy++){const p=byCell.get(key({x:Math.floor(l.x),y:Math.floor(l.y-.01)-dy+1,z:Math.floor(l.z)}));if(p&&!p.rider)seat=p;}
     if(!seat){let best=Infinity;for(const p of v.parts){if(p.rider||p.cell.y>=l.y)continue;const dd=Math.hypot(p.cell.x+.5-l.x,p.cell.z+.5-l.z);if(dd<=1.5&&dd<best){best=dd;seat=p;}}}
     if(seat&&seat.entity.getComponent('minecraft:rideable')?.addRider(e)){seat.rider=e;seat.riderOffset={x:l.x-seat.cell.x-.5,y:l.y-seat.cell.y,z:l.z-seat.cell.z-.5};continue;}
    }catch{}
   }
   v.carried.push({entity:e,offset:{x:l.x,y:l.y,z:l.z}});
  }
 }

 function setReserve(v,k,light,water){
  const p=parseKey(k),b=loaded(v.d,p);
  const solid=v.solid.has(k);
  if(b.typeId===RESERVE){let cur=0,curSolid=false;try{cur=b.permutation.getState('hakkai:light')??0;curSolid=!!b.permutation.getState('hakkai:solid');}catch{}if(cur!==light||curSolid!==solid)b.setPermutation(reservePermutation(light,solid));}
  else{b.setPermutation(reservePermutation(light,solid));if(loaded(v.d,p).typeId!==RESERVE)throw Error('reserve write failed');}
  const old=v.reserves.get(k);v.reserves.set(k,{light,solid,water:old?old.water:water});claim(v.d.id,k,true);
 }
 function beginSegment(v,p,profile){
  const d=v.d,lightAt=new Map();
  v.pendingHelm=p.motion.kind==='shift'?add(v.helm,p.motion.v):{...v.helm};
  v.parts.forEach((part,i)=>{const k=key(p.dest[i]);lightAt.set(k,Math.max(lightAt.get(k)??0,part.visual.light|0));});
  const newPockets=new Set(p.destPockets.map(key));
  v.solid=new Set([...v.parts.map(x=>key(x.cell)),...p.dest.map(key)]);
  try{
   for(const k of p.newOwn){
    if(v.own.has(k)){if(v.reserves.has(k))setReserve(v,k,lightAt.get(k)??0,false);continue;}
    const cell=parseKey(k),b=loaded(d,cell);
    if(b.typeId===WATER&&!newPockets.has(k)){
     // Keep outside water for the bow unless it could spill into open air.
     const risky=V6.some(n=>{if(n[1]===1)return false;const q=add(cell,n),qk=key(q);if(p.newOwn.has(qk))return false;try{return loaded(d,q).typeId===AIR&&q.y<=v.waterline;}catch{return true;}});
     if(!risky)continue;
    }
    setReserve(v,k,lightAt.get(k)??0,b.typeId===WATER);
   }
   p.dest.forEach((c,i)=>{try{v.parts[i].entity.setDynamicProperty('hakkai:cell',key(c));}catch{}});
   persist(v);
  }catch(err){report('航行区間の開始',err);}
  const turn=p.motion.kind==='turn';
  v.segment={plan:p,profile,start:now(),duration:segmentDuration(profile,v.info.interval,turn),
   from:v.parts.map(x=>({x:x.cell.x+.5,y:x.cell.y,z:x.cell.z+.5})),carriedFrom:v.carried.map(c=>({...c.offset})),pivot:{x:v.helm.x+.5,z:v.helm.z+.5},yaw0:v.yaw};
  for(const c of v.carried)try{c.yaw0=c.entity.getRotation?.().y;}catch{c.yaw0=undefined;}
 }

 // Release the stern once the hull has fully left it (so no water shows inside
 // the passing hull): refill below the waterline only where outside water can
 // reach, otherwise air. Only our own reserve is ever removed.
 function releaseWake(v,p){
  const d=v.d;
  try{
   const vacated=[...v.own].filter(k=>!p.newOwn.has(k));const wet=new Set();
   if(v.info.mode==='water'){
    let changed=true;while(changed){changed=false;for(const k of vacated){if(wet.has(k))continue;const c=parseKey(k);if(c.y>v.waterline)continue;
     if(V6.some(n=>{if(n[1]===1)return false;const q=add(c,n),qk=key(q);if(p.newOwn.has(qk))return false;if(wet.has(qk))return true;if(v.own.has(qk))return false;try{return loaded(d,q).typeId===WATER;}catch{return false;}})){wet.add(k);changed=true;}}}
   }
   for(const k of vacated){
    const cell=parseKey(k),r=v.reserves.get(k);v.reserves.delete(k);claim(d.id,k,false);
    try{const b=loaded(d,cell);if(b.typeId!==RESERVE)continue;if(wet.has(k)||(r?.water&&v.info.mode!=='water'))b.setPermutation(waterPermutation());else b.setType(AIR);}catch(err){report('航跡の解放',err);}
   }
  }catch(err){report('航跡の解放',err);}
 }
 function place(v,f){
  const s=v.segment,m=s.plan.motion,yaw=m.kind==='turn'?s.yaw0+90*m.step*f:s.yaw0;
  let ok=true;
  v.parts.forEach((part,i)=>{const e=part.entity;if(!e?.isValid){ok=false;return;}try{e.teleport(transformPoint(s.from[i],m,s.pivot,f),{rotation:{x:0,y:yaw}});}catch{ok=false;}});
  v.carried.forEach((c,i)=>{const e=c.entity;if(!e?.isValid)return;const q=transformPoint(s.carriedFrom[i],m,s.pivot,f);c.offset=q;
   try{const opt={};if(m.kind==='turn'){const r=e.getRotation?.();if(r&&Number.isFinite(c.yaw0))opt.rotation={x:r.x,y:c.yaw0+90*m.step*f};}e.teleport(q,opt);}catch{}});
  return ok;
 }
 function endSegment(v){
  const s=v.segment,p=s.plan,m=p.motion;
  v.parts.forEach((part,i)=>{part.cell=p.dest[i];if(m.kind==='turn'){part.permutation=rotatedPermutation(part,m.step,resolve);part.states=statesOf(part.permutation);try{part.entity.setDynamicProperty('hakkai:block',JSON.stringify({id:part.id,states:part.states}));}catch{}}});
  releaseWake(v,p);v.pockets=p.destPockets;v.own=p.newOwn;v.solid=new Set(p.dest.map(key));
  if(m.kind==='turn'){v.yaw=s.yaw0+90*m.step;v.helm={...v.helm};v.facing=(v.facing+m.step+4)%4;for(const c of v.carried)c.yaw0=undefined;}
  else v.helm=add(v.helm,m.v);
  v.pendingHelm=undefined;
  // The ship now fully covers its new cells: make every one of them ours.
  for(const k of v.own)if(!v.reserves.has(k))try{setReserve(v,k,0,loaded(v.d,parseKey(k)).typeId===WATER);}catch(err){report('航行区間の確定',err);}
  const light=new Map();v.parts.forEach(part=>light.set(key(part.cell),Math.max(light.get(key(part.cell))??0,part.visual.light|0)));
  for(const [k,r] of v.reserves)if((light.get(k)??0)!==r.light||v.solid.has(k)!==!!r.solid)try{setReserve(v,k,light.get(k)??0,r.water);}catch{}
  try{persist(v);}catch(err){report('航行記録',err);}
  v.remaining--;v.segment=undefined;
 }
 const pilotAboard=v=>!!v.pilot?.isValid&&v.parts.some(p=>{try{return p.entity.getComponent('minecraft:rideable')?.getRiders?.().some(r=>r.id===v.pilot.id);}catch{return false;}});
 function nextSegment(v,prevProfile){
  const continuing=prevProfile==='accel'||prevProfile==='linear';
  if(!continuing||v.remaining<=0)return startFinish(v);
  if(v.command==='forward'&&v.remaining>0&&v.cruise&&!v.autopilot&&!pilotAboard(v)){v.stop=true;if(v.pilot?.isValid)notice(v.pilot,'§e操縦者が船を離れたので減速して停止します');}
  // vNext 航行中の旋回: 予約された回頭をこの区間で実行し、そのまま巡航を続ける（360 度の進路変更）
  const turning=v.queuedTurn==='right'?'turn_right':v.queuedTurn==='left'?'turn_left':undefined;
  if(turning){v.queuedTurn=undefined;if(v.pilot?.isValid)notice(v.pilot,'§b航行のまま旋回します');}
  const motion=helmMotion(v.facing,turning??v.command),p=plan(v,motion);
  if(!p.ok){if(v.pilot?.isValid)notice(v.pilot,`§e航行停止：${p.reason==='blocked'||p.reason==='sweep'?`進路がふさがっています${p.block?`（${p.block}）`:''}`:p.reason}`);return startFinish(v);}
  const last=v.stop||v.remaining<=1;beginSegment(v,p,last?'decel':'linear');
 }
 function startFinish(v){
  const d=v.d;v.phase='placing';
  for(const part of v.parts){
   const k=key(part.cell);
   try{const b=loaded(d,part.cell);
    if(b.typeId!==RESERVE&&!passableId(b.typeId))throw Error(`target occupied by ${b.typeId}`);
    b.setPermutation(part.permutation);part.placed=true;
    if(part.id==='minecraft:barrel')restoreCargo(part,loaded(d,part.cell));
    try{syncVisual(loaded(d,part.cell));}catch{}
   }catch(err){report('船体の設置',err);part.placed=false;dropPart(part,!v.meta?.ship);}
   v.reserves.delete(k);claim(d.id,k,false);
  }
  for(const [k,r] of [...v.reserves]){try{const b=loaded(d,parseKey(k));if(b.typeId===RESERVE){if(r.water&&v.info.mode!=='water')b.setPermutation(waterPermutation());else b.setType(AIR);}}catch(err){report('船内空間の解放',err);}v.reserves.delete(k);claim(d.id,k,false);}
  for(const c of v.carried)try{if(c.entity?.isValid){c.entity.removeTag?.(CARGO_TAG);if(c.entity.typeId==='hakkai:kinetic_visual')c.entity.teleport(c.entity.location,{rotation:{x:0,y:0}});}}catch{}
  v.removeAt=now()+1;
 }
 // War-fleet ships (meta.ship) are battle constructs: they never drop materials.
 function dropPart(part,drop=true){
  try{const e=part.entity;if(!e?.isValid)return;const l=e.location;restoreCargo(part,undefined);
   if(drop&&ItemStack&&part.id)e.dimension.spawnItem(new ItemStack(part.id,1),{x:l.x,y:l.y+.5,z:l.z});}catch(err){report('船体ブロックの回収',err);}
 }
 function finish(v){
  for(const part of v.parts){
   try{const ride=part.entity?.getComponent?.('minecraft:rideable');
    for(const r of ride?.getRiders?.()??[]){try{ride.ejectRider(r);}catch{}
     const off=part.rider?.id===r.id&&part.riderOffset?part.riderOffset:{x:0,y:1,z:0};
     const rot=((v.yaw-MODEL_YAW)%360+360)%360,t=rot===90?[-off.z,off.x]:rot===180?[-off.x,-off.z]:rot===270?[off.z,-off.x]:[off.x,off.z];
     try{r.teleport({x:part.cell.x+.5+t[0],y:part.cell.y+off.y,z:part.cell.z+.5+t[1]},{dimension:v.d});}catch{}}
   }catch{}
   try{part.entity?.remove();}catch{}
  }
  dropRecord(v.id);voyages.delete(v.id);activeHelms.delete(v.hk);
  if(v.pilot?.isValid)notice(v.pilot,'§a船が停止しました');
  settled(v.meta,v.helm,v.d.id,false,v);
 }

 function tick(){
  const t=now();
  if(!recordsLoaded)loadRecords();
  for(const v of [...voyages.values()]){
   try{
    if(v.phase==='spawning'){if(t>=v.convertAt)convert(v);continue;}
    if(v.phase==='placing'){if(t>=v.removeAt)finish(v);continue;}
    const s=v.segment;if(!s)continue;
    if(v.paused){if(v.parts.every(p=>p.entity?.isValid)){s.start+=t-v.paused;v.paused=undefined;}else continue;}
    const raw=Math.min(1,(t-s.start)/s.duration),f=PROFILES[s.profile](raw);
    if(!place(v,f)){v.paused=t;continue;}
    if(raw>=1){const profile=s.profile;endSegment(v);nextSegment(v,profile);}
   }catch(err){report('航行',err);}
  }
  if(t%20===0)recoverTick();
 }

 // ---------- recovery of interrupted voyages ----------
 function loadRecords(){
  recordsLoaded=true;
  let ids=[];try{ids=world.getDynamicPropertyIds().filter(k=>k.startsWith(RECORD_PREFIX));}catch{}
  for(const k of ids){const id=k.slice(RECORD_PREFIX.length);if(voyages.has(id))continue;
   try{const r=JSON.parse(world.getDynamicProperty(k));recovering.set(id,{...r,ents:new Set(r.ents)});for(const c of r.res)claim(r.dim,`${c[0]},${c[1]},${c[2]}`,true);}catch(err){report('航行記録の読込',err);dropRecord(id);}}
 }
 function restoreEntity(e,drop=true,record){
  const d=e.dimension;let block,cell;
  try{block=JSON.parse(e.getDynamicProperty('hakkai:block'));cell=parseKey(e.getDynamicProperty('hakkai:cell'));}catch{block=undefined;}
  const part={id:block?.id,entity:e};
  if(block?.id&&cell&&[cell.x,cell.y,cell.z].every(Number.isFinite)){
   try{const b=loaded(d,cell);if(b.typeId!==RESERVE&&!passableId(b.typeId))throw Error('occupied');
    let perm=resolve(block.id);for(const [k,val] of Object.entries(block.states??{}))try{perm=perm.withState(k,val);}catch{}
    b.setPermutation(perm);if(block.id==='minecraft:barrel')restoreCargo(part,loaded(d,cell));
    if(record)(record.cells??=[]).push({p:{...cell},id:block.id});
    const r=claimed.get(d.id);r?.delete(key(cell));
   }catch(err){if(String(err?.message)==='unloaded')return false;report('中断した船の復旧',err);dropPart(part,drop);}
  }
  try{const ride=e.getComponent('minecraft:rideable');for(const r of ride?.getRiders?.()??[])ride.ejectRider(r);}catch{}
  try{e.remove();}catch{}
  return true;
 }
 function recoverTick(){
  for(const [id,r] of [...recovering]){
   for(const eid of [...r.ents]){let e;try{e=world.getEntity(eid);}catch{e=undefined;}if(e?.isValid&&restoreEntity(e,!r.meta?.ship,r))r.ents.delete(eid);}
   if(r.ents.size)continue;
   let d;try{d=world.getDimension(r.dim);}catch{continue;}
   let pending=false;
   for(const c of r.res){const cell={x:c[0],y:c[1],z:c[2]};
    try{const b=loaded(d,cell);if(b.typeId===RESERVE){
      // Below a ship's waterline the wake is refilled where outside water touches it.
      const wet=c[4]||(Number.isFinite(r.wl)&&cell.y<=r.wl&&V6.some(n=>{if(n[1]===1)return false;try{return loaded(d,add(cell,n)).typeId===WATER;}catch{return false;}}));
      wet?b.setPermutation(waterPermutation()):b.setType(AIR);}claim(r.dim,key(cell),false);}catch{pending=true;}}
   if(pending)continue;
   recovering.delete(id);dropRecord(id);settled(r.meta,r.helm,r.dim,true,undefined,r.cells??[]);
  }
 }
 // Stand-ins that belong to no running voyage (after a restart) are restored
 // as soon as their chunk is loaded.
 function onEntityLoad(e){
  try{if(e?.typeId!==VESSEL_ENTITY||!e.isValid)return;const id=e.getDynamicProperty('hakkai:voyage');if(voyages.has(id))return;
   if(!recordsLoaded)loadRecords();restoreEntity(e,!recovering.get(id)?.meta?.ship,recovering.get(id));recovering.get(id)?.ents.delete(e.id);}catch(err){report('船の復旧',err);}
 }
 // A reserve that no voyage or saved record claims is a leftover: remove it.
 function reserveTick(block){
  try{if(!recordsLoaded||block?.typeId!==RESERVE)return;const s=claimed.get(block.dimension.id);if(s?.has(key(block)))return;block.setType(AIR);}catch(err){report('船体予約の整理',err);}
 }
 function voyageOf(entity){try{return voyages.get(entity?.getDynamicProperty?.('hakkai:voyage'));}catch{return undefined;}}
 function requestStop(v){if(!v||v.phase!=='moving')return false;v.stop=true;v.remaining=Math.min(v.remaining,v.segment?.profile==='decel'||v.segment?.profile==='single'?1:2);return true;}
 // 航行中に舵輪の右／左へ旋回を予約する（次の区間で回頭して巡航を続ける）
 function requestTurn(v,dir){if(!v||v.phase!=='moving'||!v.cruise)return false;if(v.queuedTurn)return false;v.queuedTurn=dir==='right'?'right':'left';return true;}
 function stopByPilot(player){let any=false;for(const v of voyages.values())if(v.pilot?.id===player?.id&&requestStop(v))any=true;return any;}
 return {start,tick,plan,voyages,recovering,claimed,onEntityLoad,reserveTick,voyageOf,requestStop,requestTurn,stopByPilot,isMoving:hk=>activeHelms.has(hk)};
}
