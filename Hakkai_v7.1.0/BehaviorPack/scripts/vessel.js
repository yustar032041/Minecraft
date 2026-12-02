// Block-built ships and airships. A helm moves the connected hull one block at
// a time and carries entities standing on/in it. Bedrock has no smooth moving
// block assemblies, so this rewrites real blocks; writes and inventory moves are
// synchronous best effort and cannot be atomic across crashes or engine faults.
import {JOINTS,PAYLOAD,key,loaded} from './factory_motion.js';

export const HELM='hakkai:vessel_helm',PROPELLER='hakkai:vessel_propeller',BALLOON='hakkai:vessel_balloon';
export const VESSEL_LIMIT=96,BARREL_LIMIT=8,LIFT_PER_BALLOON=8,THRUST_PER_PROPELLER=48,CRUISE_LIMIT=32;
export const FACING_LABELS=Object.freeze(['東','南','西','北']);
const FACING=[[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]];
const V=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const at=(p,v,n=1)=>({x:p.x+v[0]*n,y:p.y+v[1]*n,z:p.z+v[2]*n});
// Natural terrain (stone, sandstone, deepslate, ruins and realm stones) is not
// hull material, so a ship touching a shore does not pick up the landscape.
const NATURAL=new Set(['stone','cobblestone','sandstone','red_sandstone','deepslate','cobbled_deepslate','calcite','tuff','prismarine'].map(x=>'minecraft:'+x));
const KINETIC=['shaft','clutch','gear_up','gear_down','gear_up_z','gear_down_z','gear_up_y','gear_down_y','wind_rotor','water_wheel','conveyor','gantry_frame','gantry_panel'];
export const HULL=new Set([...[...PAYLOAD].filter(id=>!NATURAL.has(id)&&!/hakkai:(ruin_|abyssal|aether|cloudstone|clockstone|copper_slate|frost_|mirror_ice|moonstone|red_dune)/.test(id)),...Object.keys(JOINTS),...KINETIC.map(x=>'hakkai:'+x),HELM,PROPELLER,BALLOON,'minecraft:barrel']);
const AIR='minecraft:air',WATER='minecraft:water';
const passable=id=>id===AIR||id===WATER;

export function helmFacing(block){try{if(block?.typeId!==HELM)return undefined;const n=block.permutation.getState('hakkai:facing');return Number.isInteger(n)&&n>=0&&n<4?n:undefined;}catch{return undefined;}}
export function turnHelmOnly(block){try{const n=helmFacing(block);if(n===undefined)return undefined;block.setPermutation(block.permutation.withState('hakkai:facing',(n+1)%4));return helmFacing(block);}catch{return undefined;}}

export function collectVessel(d,helm,max=VESSEL_LIMIT){
 const root=loaded(d,helm);if(root.typeId!==HELM)return {reason:'anchor'};
 const queue=[helm],seen=new Set([key(helm)]),parts=[];
 for(let i=0;i<queue.length;i++){
  const p=queue[i],b=loaded(d,p);parts.push({p,id:b.typeId,permutation:b.permutation});
  if(parts.length>max)return {reason:'size'};
  for(const v of V){const n=at(p,v),k=key(n);if(seen.has(k))continue;const nb=loaded(d,n);if(!HULL.has(nb.typeId))continue;seen.add(k);queue.push(n);}
 }
 const count=id=>parts.filter(x=>x.id===id).length;
 if(count(HELM)!==1)return {reason:'helms'};
 if(count('minecraft:barrel')>BARREL_LIMIT)return {reason:'cargo'};
 return {parts};
}

function heightOk(d,y){try{const r=d.heightRange;return !r||(y>=r.min&&y<r.max);}catch{return true;}}
function waterline(d,parts,own){
 let y=-Infinity;
 for(const part of parts)for(const v of V){if(v[1]===1)continue;const n=at(part.p,v);if(own.has(key(n)))continue;const b=loaded(d,n);if(b.typeId===WATER)y=Math.max(y,n.y);}
 return Number.isFinite(y)?y:undefined;
}
// Inspect thrust, lift and medium. Every propeller reports its own network:
// separate engines on one hull are allowed, but each must be running.
export function analyzeVessel(d,parts,{kineticNetwork}){
 const own=new Set(parts.map(x=>key(x.p))),mass=parts.length;
 const balloons=parts.filter(x=>x.id===BALLOON).length,propellers=parts.filter(x=>x.id===PROPELLER);
 let running=0,rpm=0;
 for(const part of propellers){let n;try{n=kineticNetwork(d,part.p);}catch{n=undefined;}if(n?.status==='running'&&Number.isFinite(n.rpm)&&n.rpm){running++;rpm=Math.max(rpm,Math.abs(n.rpm));}}
 const mode=balloons?'air':'water',lift=balloons*LIFT_PER_BALLOON,thrust=running*THRUST_PER_PROPELLER;
 const line=mode==='water'?waterline(d,parts,own):undefined;
 const interval=running?Math.max(5,Math.min(40,Math.ceil(20*16/rpm))):Infinity;
 return {mode,mass,balloons,lift,propellers:propellers.length,running,rpm,thrust,waterline:line,interval,barrels:parts.filter(x=>x.id==='minecraft:barrel').length,airborne:mode==='air'&&lift>=mass,powered:running>0&&thrust>=mass};
}

const rotate=(v,step)=>step===1?[-v[2],v[1],v[0]]:[v[2],v[1],-v[0]];
const GEAR_SWAP={'hakkai:gear_up':'hakkai:gear_up_z','hakkai:gear_up_z':'hakkai:gear_up','hakkai:gear_down':'hakkai:gear_down_z','hakkai:gear_down_z':'hakkai:gear_down'};
const BARREL_TURN={1:{5:3,3:4,4:2,2:5},[-1]:{5:2,2:4,4:3,3:5}};
function rotatedPermutation(part,step,resolve){
 let permutation=part.permutation;
 const carry=(next,names)=>{for(const name of names){try{const v=permutation.getState(name);if(v!==undefined)next=next.withState(name,v);}catch{}}return next;};
 if(JOINTS[part.id]){const r=rotate(JOINTS[part.id],step),id=Object.keys(JOINTS).find(k=>JOINTS[k].every((x,i)=>x===r[i]));permutation=carry(resolve(id),['hakkai:cluster']);}
 else if(GEAR_SWAP[part.id])permutation=carry(resolve(GEAR_SWAP[part.id]),['hakkai:spin']);
 const turn=(name,n)=>{try{const v=permutation.getState(name);if(Number.isInteger(v))permutation=permutation.withState(name,(v+n+4)%4);}catch{}};
 if(part.id==='hakkai:conveyor')turn('hakkai:direction',step);
 if(part.id===HELM)turn('hakkai:facing',step);
 if(part.id==='minecraft:barrel'){try{const v=permutation.getState('facing_direction');const n=BARREL_TURN[step][v];if(n!==undefined)permutation=permutation.withState('facing_direction',n);}catch{}}
 try{const axis=permutation.getState('pillar_axis');if(axis==='x'||axis==='z')permutation=permutation.withState('pillar_axis',axis==='x'?'z':'x');}catch{}
 return permutation;
}

function states(permutation){try{return {...permutation.getAllStates()};}catch{return {};}}
function same(block,id,expected){
 if(block.typeId!==id)return false;if(!expected)return true;
 const a=states(block.permutation),ak=Object.keys(a),bk=Object.keys(expected);
 return ak.length===bk.length&&ak.every(k=>Object.hasOwn(expected,k)&&a[k]===expected[k]);
}
const containerOf=block=>{try{return block.getComponent('minecraft:inventory')?.container;}catch{return undefined;}};

// motion: {kind:'shift',v:[dx,dy,dz]} or {kind:'turn',step:±1}
export function vesselStep(helmBlock,motion,{kineticNetwork,resolve,report=()=>{},maxBlocks=VESSEL_LIMIT}){
 const d=helmBlock.dimension,helm={x:helmBlock.x,y:helmBlock.y,z:helmBlock.z};
 let selection,info;
 try{selection=collectVessel(d,helm,maxBlocks);if(!selection.parts)return {ok:false,reason:selection.reason};info=analyzeVessel(d,selection.parts,{kineticNetwork});}
 catch(e){report('船の事前確認失敗',e);return {ok:false,reason:'unloaded'};}
 const parts=selection.parts,own=new Set(parts.map(x=>key(x.p)));
 const vertical=motion.kind==='shift'&&motion.v[1]!==0;
 if(motion.kind==='shift'&&(Math.abs(motion.v[0])+Math.abs(motion.v[1])+Math.abs(motion.v[2])!==1))return {ok:false,reason:'invalid'};
 if(motion.kind==='turn'&&motion.step!==1&&motion.step!==-1)return {ok:false,reason:'invalid'};
 if(info.mode==='water'){if(vertical)return {ok:false,reason:'water_vertical'};if(info.waterline===undefined)return {ok:false,reason:'not_afloat'};}
 if(info.mode==='air'&&!info.airborne&&!(vertical&&motion.v[1]<0))return {ok:false,reason:'lift',info};
 const descending=vertical&&motion.v[1]<0;
 if(!descending&&!info.powered)return {ok:false,reason:info.running?'thrust':'power',info};
 const map=p=>motion.kind==='shift'?at(p,motion.v):(()=>{const r=rotate([p.x-helm.x,p.y-helm.y,p.z-helm.z],motion.step);return {x:helm.x+r[0],y:helm.y+r[1],z:helm.z+r[2]};})();
 const dest=parts.map(part=>({p:map(part.p),id:part.id,permutation:motion.kind==='turn'?rotatedPermutation(part,motion.step,resolve):part.permutation,source:part}));
 const destKeys=new Set(dest.map(x=>key(x.p)));
 let riders=[];
 try{
  for(const part of dest){
   if(!heightOk(d,part.p.y))return {ok:false,reason:'height'};
   const k=key(part.p);if(own.has(k))continue;const b=loaded(d,part.p);
   if(b.typeId===AIR)continue;
   if(b.typeId===WATER&&info.mode==='water'&&part.p.y<=info.waterline)continue;
   return {ok:false,reason:'blocked',at:part.p,block:b.typeId};
  }
  if(info.mode==='water'){
   // Every hull column must still float over water or its own hull.
   const bottoms=new Map();for(const part of dest){const c=`${part.p.x},${part.p.z}`;if(!bottoms.has(c)||bottoms.get(c).y>part.p.y)bottoms.set(c,part.p);}
   for(const p of bottoms.values()){const below={x:p.x,y:p.y-1,z:p.z};if(own.has(key(below)))continue;if(loaded(d,below).typeId!==WATER)return {ok:false,reason:'shallow',at:below};}
  }
  // Riders are entities in the hull box up to three blocks above the deck.
  const xs=parts.map(x=>x.p.x),ys=parts.map(x=>x.p.y),zs=parts.map(x=>x.p.z);
  const min={x:Math.min(...xs),y:Math.min(...ys),z:Math.min(...zs)},max={x:Math.max(...xs)+1,y:Math.max(...ys)+3,z:Math.max(...zs)+1};
  const inside=(l,a,b)=>l.x>=a.x&&l.x<b.x&&l.y>=a.y&&l.y<b.y&&l.z>=a.z&&l.z<b.z;
  const dx=dest.map(x=>x.p.x),dy=dest.map(x=>x.p.y),dz=dest.map(x=>x.p.z);
  const dmin={x:Math.min(...dx),y:Math.min(...dy),z:Math.min(...dz)},dmax={x:Math.max(...dx)+1,y:Math.max(...dy)+3,z:Math.max(...dz)+1};
  const center={x:(Math.min(min.x,dmin.x)+Math.max(max.x,dmax.x))/2,y:(Math.min(min.y,dmin.y)+Math.max(max.y,dmax.y))/2,z:(Math.min(min.z,dmin.z)+Math.max(max.z,dmax.z))/2};
  const radius=Math.hypot(Math.max(max.x,dmax.x)-Math.min(min.x,dmin.x),Math.max(max.y,dmax.y)-Math.min(min.y,dmin.y),Math.max(max.z,dmax.z)-Math.min(min.z,dmin.z))/2+1;
  for(const e of d.getEntities({location:center,maxDistance:radius})){
   if(!e?.isValid)continue;const l=e.location;if(!l)continue;
   if(inside(l,min,max)){riders.push(e);continue;}
   // Outsiders only stop the hull when it would enclose them; drifting items
   // and orbs are left to the engine's own push-out behaviour.
   if(e.typeId==='minecraft:item'||e.typeId==='minecraft:xp_orb')continue;
   const cell={x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)};
   if(destKeys.has(key(cell))||destKeys.has(key({...cell,y:cell.y+1})))return {ok:false,reason:'entity'};
  }
  const pivot={x:helm.x+.5,z:helm.z+.5};
  riders=riders.map(e=>{
   const l=e.location;let next;
   if(motion.kind==='shift')next={x:l.x+motion.v[0],y:l.y+motion.v[1],z:l.z+motion.v[2]};
   else{const r=rotate([l.x-pivot.x,0,l.z-pivot.z],motion.step);next={x:pivot.x+r[0],y:l.y,z:pivot.z+r[2]};}
   return {e,next};
  });
  for(const {e,next} of riders){
   if(e.typeId==='hakkai:kinetic_visual')continue;
   for(const y of [Math.floor(next.y),Math.floor(next.y)+1]){const cell={x:Math.floor(next.x),y,z:Math.floor(next.z)},k=key(cell);if(destKeys.has(k))return {ok:false,reason:'rider_blocked'};if(own.has(k))continue;if(!passable(loaded(d,cell).typeId))return {ok:false,reason:'rider_blocked'};}
  }
 }catch(e){report('船の衝突確認失敗',e);return {ok:false,reason:'unloaded'};}

 // Snapshot every position, then perform guarded writes.
 const expected=new Map();
 try{
  for(const part of parts)expected.set(key(part.p),{id:part.id,states:states(part.permutation),permutation:part.permutation});
  for(const part of dest){const k=key(part.p);if(expected.has(k))continue;const b=loaded(d,part.p);expected.set(k,{id:b.typeId,states:states(b.permutation),permutation:b.permutation});}
  for(const [k,v] of expected){const [x,y,z]=k.split(',').map(Number);if(!same(loaded(d,{x,y,z}),v.id,v.states))return {ok:false,reason:'changed'};}
 }catch(e){report('船の状態確認失敗',e);return {ok:false,reason:'unloaded'};}
 const writes=[],cargo=[];
 const write=(p,id,permutation)=>{
  const k=key(p),before=expected.get(k),b=loaded(d,p);
  if(!same(b,before.id,before.states))throw Error('vessel changed before write');
  writes.push({p,before});
  if(permutation)b.setPermutation(permutation);else b.setType(id);
  const after=loaded(d,p);if(after.typeId!==id)throw Error('vessel write mismatch');
  expected.set(k,{id:after.typeId,states:states(after.permutation),permutation:after.permutation});
 };
 const restoreCargo=()=>{
  for(const c of cargo){
   let target;try{const sb=loaded(d,c.from);if(sb.typeId==='minecraft:barrel')target=containerOf(sb);}catch{}
   for(let i=0;i<c.items.length;i++){const item=c.items[i];if(!item)continue;
    try{if(!target)throw Error('no barrel');const now=target.getItem(i);if(now)throw Error('slot occupied');target.setItem(i,item);c.items[i]=undefined;}
    catch{try{d.spawnItem(item,{x:c.from.x+.5,y:c.from.y+1.2,z:c.from.z+.5});c.items[i]=undefined;}catch(err){report('船荷の復旧失敗',err);}}
   }
  }
 };
 try{
  // Empty barrels into memory first so replacing their block never deletes
  // contents. Items stay in exactly one place except during each native call.
  for(const part of parts){if(part.id!=='minecraft:barrel')continue;const c=containerOf(loaded(d,part.p));if(!c)throw Error('barrel inventory unavailable');
   const entry={from:part.p,to:map(part.p),items:Array.from({length:c.size},()=>undefined)};cargo.push(entry);
   for(let i=0;i<c.size;i++){const item=c.getItem(i);if(!item)continue;entry.items[i]=item;c.setItem(i,undefined);if(c.getItem(i))throw Error('barrel slot did not clear');}
  }
  for(const part of parts)write(part.p,AIR);
  for(const part of dest)write(part.p,part.id,part.permutation);
  // Re-flood vacated cells connected to outside water below the waterline.
  if(info.mode==='water'){
   const vacated=parts.map(x=>x.p).filter(p=>!destKeys.has(key(p))&&p.y<=info.waterline);let changed=true;const filled=new Set();
   while(changed){changed=false;for(const p of vacated){const k=key(p);if(filled.has(k))continue;
    if(V.some(v=>v[1]!==1&&(()=>{const n=at(p,v),nk=key(n);if(destKeys.has(nk))return false;if(filled.has(nk))return true;if(own.has(nk))return false;return loaded(d,n).typeId===WATER;})())){write(p,WATER,resolve(WATER));filled.add(k);changed=true;}}}
  }
  for(const c of cargo){const c2=containerOf(loaded(d,c.to));if(!c2)throw Error('moved barrel inventory unavailable');
   for(let i=0;i<c.items.length;i++){const item=c.items[i];if(!item)continue;c2.setItem(i,item);if(!c2.getItem(i))throw Error('cargo write failed');c.items[i]=undefined;}
  }
 }catch(err){
  let incomplete=false;
  // Move any already-written cargo from destination barrels back into memory.
  for(const c of cargo){try{const b=loaded(d,c.to);if(b.typeId!=='minecraft:barrel')continue;const c2=containerOf(b);if(!c2)continue;for(let i=0;i<c2.size;i++){if(c.items[i]!==undefined)continue;const item=c2.getItem(i);if(!item)continue;c.items[i]=item;c2.setItem(i,undefined);}}catch(e){incomplete=true;report('船荷の回収失敗',e);}}
  for(const w of writes.reverse())try{const b=loaded(d,w.p),now=expected.get(key(w.p));
   if(same(b,now.id,now.states)){b.setPermutation(w.before.permutation);expected.set(key(w.p),w.before);}else if(!same(b,w.before.id,w.before.states)){incomplete=true;report('船の変更済み位置は復旧しません',Error('position changed'));}
  }catch(e){incomplete=true;report('船の復旧失敗',e);}
  restoreCargo();
  report(incomplete?'船の移動失敗（復旧要確認）':'船の移動失敗（復旧を試行）',err);return {ok:false,reason:incomplete?'rollback':'failed'};
 }
 let carried=0;
 for(const {e,next} of riders){try{if(!e.isValid)continue;const options={dimension:d};
   if(motion.kind==='turn'){try{const r=e.getRotation();options.rotation={x:r.x,y:r.y+90*motion.step};}catch{}}
   e.teleport(next,options);carried++;}catch(err){report('乗員の移動失敗',err);}}
 const helmNow=map(helm);
 return {ok:true,count:parts.length,helm:helmNow,riders:riders.map(x=>x.e),carried,info};
}

// Relative helm commands: forward/back/port/starboard follow the helm facing.
export function helmMotion(facing,command){
 const f=FACING[facing],right=FACING[(facing+1)%4],left=FACING[(facing+3)%4];
 return {forward:{kind:'shift',v:f},back:{kind:'shift',v:f.map(x=>-x)},starboard:{kind:'shift',v:right},port:{kind:'shift',v:left},up:{kind:'shift',v:[0,1,0]},down:{kind:'shift',v:[0,-1,0]},turn_right:{kind:'turn',step:1},turn_left:{kind:'turn',step:-1}}[command];
}

export const VESSEL_ERRORS=Object.freeze({anchor:'舵輪が見つかりません',size:`船体が${VESSEL_LIMIT}ブロックを超えています（陸地・建物と船体が接していないか確認）`,helms:'1隻に舵輪は1つだけです',cargo:`樽は${BARREL_LIMIT}個までです`,water_vertical:'水上船は上下に動けません（気嚢を付けると飛行船）',not_afloat:'船体が水に接していません',lift:'気嚢の浮力が足りません（気嚢1個で8ブロック）',power:'推進器が動いていません（軸と動力源を接続）',thrust:'推進力不足（推進器1基で48ブロック）',height:'高さの限界です',blocked:'進路がふさがっています',shallow:'浅瀬・陸地で座礁します',entity:'進路に人や生物がいます',rider_blocked:'乗員の移動先がふさがっています',unloaded:'周囲が読み込まれていません',changed:'船体が変化しました。もう一度操作してください',failed:'移動に失敗しました',rollback:'移動に失敗。船体と樽の中身を確認してください',invalid:'操作が無効です'});

export function vesselReport(info){
 if(!info)return '';
 return [`種類：${info.mode==='air'?'飛行船':'水上船'}｜船体 ${info.mass}/${VESSEL_LIMIT} ブロック`,
  info.mode==='air'?`浮力 ${info.lift}/${info.mass}（${info.airborne?'浮上可':'不足：下降のみ'}）`:`喫水線 Y=${info.waterline??'なし（水に接していません）'}`,
  `推進器 稼働${info.running}/${info.propellers}基｜推進力 ${info.thrust}/${info.mass}｜${info.powered?`${info.rpm} RPM、${info.interval}tickごとに1ブロック`:'航行不可'}`,
  `樽（船荷）${info.barrels}/${BARREL_LIMIT}`].join('\n');
}

export function isAboard(parts,entity){
 try{const l=entity.location,xs=parts.map(x=>x.p.x),ys=parts.map(x=>x.p.y),zs=parts.map(x=>x.p.z);
  return l.x>=Math.min(...xs)&&l.x<Math.max(...xs)+1&&l.y>=Math.min(...ys)&&l.y<Math.max(...ys)+3&&l.z>=Math.min(...zs)&&l.z<Math.max(...zs)+1;}catch{return false;}
}
// Optional cruise: one vessel step per its interval while the pilot stays aboard.
export function createCruiseController({vesselStep:step=vesselStep,deps,notice=()=>{},now}){
 const cruises=new Map();
 return {
  cruises,
  start(helmBlock,pilot,command,blocks){
   const facing=helmFacing(helmBlock);if(facing===undefined)return false;const n=Math.max(1,Math.min(CRUISE_LIMIT,blocks|0));
   for(const [k,c] of cruises)if(c.pilot===pilot)cruises.delete(k);
   cruises.set(`${helmBlock.dimension.id}:${helmBlock.x},${helmBlock.y},${helmBlock.z}`,{d:helmBlock.dimension,p:{x:helmBlock.x,y:helmBlock.y,z:helmBlock.z},pilot,command,left:n,next:now()});return true;
  },
  stop(pilot){let any=false;for(const [k,c] of cruises)if(c.pilot===pilot){cruises.delete(k);any=true;}return any;},
  tick(){
   const t=now();
   for(const [k,c] of [...cruises]){
    if(t<c.next)continue;cruises.delete(k);
    if(!c.pilot?.isValid)continue;
    let helm;try{helm=loaded(c.d,c.p);}catch{notice(c.pilot,'§e自動航行を停止：周囲が未読込');continue;}
    const facing=helmFacing(helm);if(facing===undefined){notice(c.pilot,'§e自動航行を停止：舵輪がありません');continue;}
    let aboard=false;try{const sel=collectVessel(c.d,c.p);aboard=!!sel.parts&&isAboard(sel.parts,c.pilot);}catch{}
    if(!aboard){notice(c.pilot,'§e自動航行を停止：操縦者が船を離れました');continue;}
    const motion=helmMotion(facing,c.command),result=step(helm,motion,deps);
    if(!result.ok){notice(c.pilot,`§e自動航行を停止：${VESSEL_ERRORS[result.reason]??'移動できません'}`);continue;}
    if(!result.riders.some(e=>e===c.pilot||(e.id!==undefined&&e.id===c.pilot.id))){notice(c.pilot,'§e自動航行を停止：操縦者が船を離れました');continue;}
    const left=c.left-1;if(left<=0){notice(c.pilot,'§a自動航行が目的距離に到着しました');continue;}
    const p=result.helm;cruises.set(`${c.d.id}:${p.x},${p.y},${p.z}`,{...c,p,left,next:t+result.info.interval});
   }
  }
 };
}
