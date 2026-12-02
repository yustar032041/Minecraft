// War fleets: in a real Nine-World-War battle, the villager/player alliance
// and the raiders build a warship (boat) or a war airship from their own
// industry, crew it with soldiers and sail it at the enemy, firing ship
// cannons. Ships are real hull blocks moved by the smooth voyage system and
// powered by real mechanics (a water wheel on the waterline or a wind rotor).
//
// Rules
// - Industry tier 2+: a boat when there is open water near the side's lines.
//   Tier 3+: otherwise a war airship. One ship per participating side.
// - Building places one block per tick only into air/water cells, never
//   replacing terrain; any change in the site aborts and undoes it.
// - Ships have hit points (cannon hits; players striking an enemy hull).
//   At zero the ship sinks: it is taken apart block by block.
// - Ships are temporary battle constructs like the squads: when the battle
//   ends (or after a restart) they are dismantled, and only cells still
//   holding the block the fleet placed are cleared. Players cannot mine war
//   ship blocks (no free materials); hitting an enemy ship damages it.
// All writes are best effort and not transactional.
import {HELM,CANNON,PROPELLER,BALLOON,collectVessel,helmFacing} from './vessel.js';
import {muzzle,cannonFacing,barrelAmmo,FREE_AMMO} from './vessel_cannon.js';

export const FLEET_KEY='hakkai:war_fleet_v1';
export const FLEET_FACTIONS=Object.freeze(['alliance','raiders']);
export const SHIP_TIER=Object.freeze({boat:2,airship:3});
export const SHIP_HP=Object.freeze({boat:160,airship:120});
export const ENGAGE=16,TOO_CLOSE=7,CREW_LIMIT=3,BREAK_DAMAGE=8,AIR_CLEARANCE=6,MIN_AIR_Y=63;
const STYLE=Object.freeze({
 alliance:{hull:'minecraft:spruce_planks',sail:'minecraft:white_wool',flag:'minecraft:blue_wool',boat:'同盟の軍船',airship:'同盟の軍用飛行船'},
 raiders:{hull:'minecraft:dark_oak_planks',sail:'minecraft:gray_wool',flag:'minecraft:black_wool',boat:'侵略者の軍船',airship:'侵略者の軍用飛行船'}
});
const AIR='minecraft:air',WATER='minecraft:water',KINETIC_VISUAL='hakkai:kinetic_visual';
const key=p=>`${p.x},${p.y},${p.z}`;
const parseKey=k=>{const [x,y,z]=k.split(',').map(Number);return {x,y,z};};
const H4=[[1,0],[-1,0],[0,1],[0,-1]];

// Blueprints face east (+x). Cells: [x,y,z,id,states]; deck: standing cells.
export function shipBlueprint(kind,faction){
 const s=STYLE[faction];if(!s||!SHIP_HP[kind])throw Error('invalid ship blueprint');
 const cells=[],put=(x,y,z,id,states)=>cells.push([x,y,z,id,states]);
 if(kind==='boat'){
  // Floor on the water surface; a water wheel at the stern drives the propeller.
  for(let x=-3;x<=2;x++)for(let z=-1;z<=1;z++)put(x,0,z,s.hull);
  put(3,0,0,s.hull);put(-4,0,0,'hakkai:water_wheel');put(-4,1,0,PROPELLER);put(-3,1,0,HELM,{'hakkai:facing':0});
  for(const x of [-3,-2,-1,1,2])for(const z of [-1,1])put(x,1,z,s.hull);
  put(0,1,1,CANNON,{'hakkai:facing':1});put(0,1,-1,CANNON,{'hakkai:facing':3});put(3,1,0,CANNON,{'hakkai:facing':0});
  for(let y=1;y<=3;y++)put(1,y,0,s.hull);
  for(const y of [2,3])for(const z of [-1,1])put(1,y,z,s.sail);
  put(1,4,0,s.flag);
  return {kind,cells,helm:[-3,1,0],deck:[[-2,1,0],[-1,1,0],[0,1,0],[2,1,0]]};
 }
 // Airship: open platform, wind rotor on the stern propeller, balloons on a mast.
 for(let x=-2;x<=2;x++)for(let z=-1;z<=1;z++)put(x,0,z,s.hull);
 put(-3,0,0,PROPELLER);put(-3,1,0,'hakkai:wind_rotor');put(-2,1,0,HELM,{'hakkai:facing':0});
 for(const x of [-1,1,2])for(const z of [-1,1])put(x,1,z,s.hull);
 put(-2,1,-1,s.hull);put(-2,1,1,s.hull);
 put(0,1,1,CANNON,{'hakkai:facing':1});put(0,1,-1,CANNON,{'hakkai:facing':3});put(3,0,0,CANNON,{'hakkai:facing':0});
 put(0,1,0,s.hull);put(0,2,0,s.hull);
 for(const [x,z] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])put(x,3,z,BALLOON);
 put(0,4,0,s.flag);
 return {kind,cells,helm:[-2,1,0],deck:[[-1,1,0],[1,1,0],[2,1,0]]};
}
const rot=(x,z,f)=>{for(let i=0;i<f;i++)[x,z]=[-z,x];return [x,z];};
// Absolute cells of a blueprint at `origin` facing `facing` (0 east .. 3 north).
export function placeBlueprint(bp,origin,facing){
 return bp.cells.map(([x,y,z,id,states])=>{const [rx,rz]=rot(x,z,facing);const st=states?{...states}:undefined;if(st&&st['hakkai:facing']!==undefined)st['hakkai:facing']=(st['hakkai:facing']+facing)%4;return {p:{x:origin.x+rx,y:origin.y+y,z:origin.z+rz},id,states:st};});
}
// Deck standing cells relative to the current helm and facing.
export function deckCells(bp,helm,facing){
 const [hx,hy,hz]=bp.helm;return bp.deck.map(([x,y,z])=>{const [rx,rz]=rot(x-hx,z-hz,facing);return {x:helm.x+rx,y:helm.y+y-hy,z:helm.z+rz};});
}

// Next helm command toward `goal`, or undefined to hold and fire.
export function decideCommand({kind,facing,helm,goal,groundY,failures=0}){
 if(kind==='airship'){
  const want=Math.max(MIN_AIR_Y,(Number.isFinite(groundY)?groundY:helm.y-AIR_CLEARANCE)+AIR_CLEARANCE)+1;
  if(helm.y<want-1)return {command:'up',count:Math.min(3,want-helm.y)};
  if(helm.y>want+3)return {command:'down',count:Math.min(3,helm.y-want-1)};
 }
 if(failures%3===1)return kind==='airship'?{command:'up',count:2}:{command:'turn_right',count:1};
 if(failures%3===2)return {command:'turn_left',count:1};
 if(!goal)return undefined;
 const dx=goal.x-(helm.x+.5),dz=goal.z-(helm.z+.5),dist=Math.hypot(dx,dz);
 if(dist<TOO_CLOSE)return {command:'back',count:2};
 if(dist<=ENGAGE)return undefined;
 const want=Math.abs(dx)>=Math.abs(dz)?(dx>0?0:2):(dz>0?1:3);
 if(want!==facing)return {command:(want-facing+4)%4===3?'turn_left':'turn_right',count:1};
 return {command:'forward',count:Math.max(1,Math.min(8,Math.floor(dist-ENGAGE+1)))};
}

export function createWarFleet({world,resolve,voyage,cannons,battleInfo,hostilePlayer=()=>false,tierOf=()=>0,announce=()=>{},syncVisual=()=>{},report=()=>{},now}){
 const ships=new Map(),index=new Map(),crew=new Map();let battle,pending=[],recordsLoaded=false,serial=0;
 const loadedBlock=(d,p)=>{if(!d.isChunkLoaded(p))throw Error('unloaded');const b=d.getBlock(p);if(!b)throw Error('unavailable');return b;};
 const permutationOf=(id,states)=>{let p=resolve(id);for(const [k,v] of Object.entries(states??{}))try{p=p.withState(k,v);}catch{}return p;};
 const dimOf=id=>{try{return world.getDimension(id);}catch{return undefined;}};

 // ---------- persistence ----------
 function persist(){
  try{const list=[...ships.values()].filter(s=>s.phase!=='done').map(s=>({id:s.id,battle:s.battle,side:s.side,faction:s.faction,kind:s.kind,dim:s.dim,wl:s.wl??null,helm:s.helm,cells:s.cells.filter(c=>c.placed!==false).map(c=>[c.p.x,c.p.y,c.p.z,c.id])}));
   world.setDynamicProperty(FLEET_KEY,list.length?JSON.stringify(list):undefined);}catch(err){report('軍船の記録',err);}
 }
 function loadRecords(){
  recordsLoaded=true;let list=[];try{const raw=world.getDynamicProperty(FLEET_KEY);if(raw)list=JSON.parse(String(raw));}catch(err){report('軍船記録の読込',err);list=[];}
  for(const r of Array.isArray(list)?list:[]){try{
   if(ships.has(r.id)||!STYLE[r.faction]||!SHIP_HP[r.kind]||!Array.isArray(r.cells))continue;
   // Ships from an earlier session never belong to a running battle.
   const ship={id:r.id,battle:r.battle,side:r.side,faction:r.faction,kind:r.kind,dim:r.dim,d:dimOf(r.dim),wl:Number.isFinite(r.wl)?r.wl:undefined,helm:r.helm,
    cells:r.cells.map(([x,y,z,id])=>({p:{x,y,z},id,placed:true})),hp:0,maxHp:SHIP_HP[r.kind],phase:'dismantle',bp:shipBlueprint(r.kind,r.faction)};
   ships.set(ship.id,ship);reindex(ship);
  }catch(err){report('軍船記録の読込',err);}}
 }
 function reindex(ship){
  for(const [k,s] of index)if(s===ship)index.delete(k);
  if(ship.phase==='done')return;for(const c of ship.cells)if(c.placed!==false)index.set(`${ship.dim}|${key(c.p)}`,ship);
 }

 // ---------- lookup ----------
 const shipAt=(d,p)=>index.get(`${d?.id}|${key({x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)})}`);
 function shipOfEntity(e){try{if(e?.typeId!=='hakkai:vessel_block')return undefined;const v=voyage.voyageOf(e);return v?.meta?.ship?ships.get(v.meta.ship):undefined;}catch{return undefined;}}
 const moving=ship=>!!ship.voyage&&voyage.voyages.has(ship.voyage.id);
 const recoveringShip=ship=>[...voyage.recovering.values()].some(r=>r.meta?.ship===ship.id);

 // ---------- sites ----------
 function surface(d,x,z,top,bottom){for(let y=top;y>=bottom;y--){const b=loadedBlock(d,{x,y,z});if(b.typeId!==AIR)return {y,id:b.typeId};}return undefined;}
 function siteOk(d,cells,kind){
  const own=new Set(cells.map(c=>key(c.p)));
  for(const c of cells){
   const b=loadedBlock(d,c.p);const floor=kind==='boat'&&c.p.y===cells[0].p.y;
   if(floor){if(b.typeId!==WATER)return false;const below={x:c.p.x,y:c.p.y-1,z:c.p.z};if(!own.has(key(below))&&loadedBlock(d,below).typeId!==WATER)return false;}
   else if(b.typeId!==AIR)return false;
  }
  const xs=cells.map(c=>c.p.x),ys=cells.map(c=>c.p.y),zs=cells.map(c=>c.p.z);
  const c={x:(Math.min(...xs)+Math.max(...xs)+1)/2,y:(Math.min(...ys)+Math.max(...ys)+1)/2,z:(Math.min(...zs)+Math.max(...zs)+1)/2};
  for(const e of d.getEntities({location:c,maxDistance:9})){try{const l=e.location;
   if(e.typeId==='minecraft:player'&&cells.some(q=>Math.hypot(q.p.x+.5-l.x,q.p.z+.5-l.z)<2.5&&Math.abs(q.p.y-l.y)<3))return false;
   const base=key({x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)}),head=key({x:Math.floor(l.x),y:Math.floor(l.y)+1,z:Math.floor(l.z)});
   if(own.has(base)||own.has(head))return false;}catch{return false;}}
  return true;
 }
 // Search rings around the side's rear for a boat (water) or airship (air) site.
 function findSite(d,center,facing,faction,kinds){
  for(const kind of kinds){
   const bp=shipBlueprint(kind,faction);
   for(let r=0;r<=12;r+=2)for(let dx=-r;dx<=r;dx+=2)for(let dz=-r;dz<=r;dz+=2){
    if(Math.max(Math.abs(dx),Math.abs(dz))!==r)continue;
    const x=Math.floor(center.x)+dx,z=Math.floor(center.z)+dz;
    try{
     const top=surface(d,x,z,Math.floor(center.y)+10,Math.floor(center.y)-14);if(!top)continue;
     let origin;
     if(kind==='boat'){if(top.id!==WATER)continue;origin={x,y:top.y,z};}
     else origin={x,y:Math.max(MIN_AIR_Y,top.y+AIR_CLEARANCE),z};
     const cells=placeBlueprint(bp,origin,facing);
     if(siteOk(d,cells,kind))return {kind,bp,origin,cells,wl:kind==='boat'?top.y:undefined};
    }catch{}
   }
  }
  return undefined;
 }

 // ---------- building and dismantling ----------
 function beginBuild(info,plan){
  const facing=plan.side==='a'?0:2,sign=plan.side==='a'?-1:1;
  const center={x:info.at.x+sign*18,y:info.at.y,z:info.at.z};
  const tier=tierOf(plan.faction),kinds=tier>=SHIP_TIER.airship?['boat','airship']:tier>=SHIP_TIER.boat?['boat']:[];
  if(!kinds.length)return true;
  const site=findSite(info.d,center,facing,plan.faction,kinds);if(!site)return false;
  const id=`${info.id}${plan.side}${(serial++).toString(36)}`;
  const ship={id,battle:info.id,side:plan.side,faction:plan.faction,kind:site.kind,dim:info.d.id,d:info.d,facing,wl:site.wl,bp:site.bp,
   helm:site.cells.find(c=>c.id===HELM).p,cells:site.cells.map(c=>({...c,placed:false})),built:0,hp:SHIP_HP[site.kind]+(tier>=4?40:0),maxHp:SHIP_HP[site.kind]+(tier>=4?40:0),phase:'building',next:0,failures:0};
  ships.set(id,ship);persist();
  announce(info.d,ship.helm,`§${plan.faction==='alliance'?'b':'c'}${STYLE[plan.faction][site.kind]}を建造中！`);
  return true;
 }
 function buildStep(ship){
  const c=ship.cells[ship.built];
  try{
   const b=loadedBlock(ship.d,c.p);const expectWater=ship.kind==='boat'&&c.p.y===ship.cells[0].p.y;
   if(b.typeId!==(expectWater?WATER:AIR))throw Error('site changed');
   b.setPermutation(permutationOf(c.id,c.states));c.placed=true;ship.built++;reindex(ship);
   try{ship.d.spawnParticle('minecraft:basic_smoke_particle',{x:c.p.x+.5,y:c.p.y+.8,z:c.p.z+.5});}catch{}
   if(ship.built%4===0)try{ship.d.playSound(c.id.includes('wool')||c.id===BALLOON?'dig.cloth':'dig.wood',c.p,{volume:.6});}catch{}
  }catch(err){if(String(err?.message)!=='unloaded'){report('軍船の建造',err);ship.phase='dismantle';}return;}
  if(ship.built>=ship.cells.length){
   ship.phase='ready';ship.next=now()+20;persist();
   for(const k of ship.cells)if(/water_wheel|wind_rotor|propeller/.test(k.id))try{syncVisual(loadedBlock(ship.d,k.p));}catch{}
   try{ship.d.playSound('random.anvil_use',ship.helm,{volume:.8});}catch{}
   announce(ship.d,ship.helm,`§${ship.faction==='alliance'?'b':'c'}${STYLE[ship.faction][ship.kind]}が出撃！`);
  }else if(ship.built%8===0)persist();
 }
 function dismantleStep(ship){
  if(!ship.d)ship.d=dimOf(ship.dim);if(!ship.d)return;
  const left=ship.cells.filter(c=>c.placed!==false).sort((a,b)=>b.p.y-a.p.y);
  for(const c of left.slice(0,3)){
   try{
    const b=loadedBlock(ship.d,c.p);
    if(b.typeId===c.id){
     const wet=Number.isFinite(ship.wl)&&c.p.y<=ship.wl&&[...H4.map(([dx,dz])=>({x:c.p.x+dx,y:c.p.y,z:c.p.z+dz})),{x:c.p.x,y:c.p.y-1,z:c.p.z}].some(q=>{try{return loadedBlock(ship.d,q).typeId===WATER;}catch{return false;}});
     b.setPermutation(resolve(wet?WATER:AIR));
     try{for(const v of ship.d.getEntities({type:KINETIC_VISUAL,location:{x:c.p.x+.5,y:c.p.y+.01,z:c.p.z+.5},maxDistance:.6}))v.remove();}catch{}
     try{ship.d.spawnParticle('minecraft:basic_smoke_particle',{x:c.p.x+.5,y:c.p.y+.5,z:c.p.z+.5});}catch{}
    }
    c.placed=false;
   }catch(err){if(String(err?.message)==='unloaded')return;report('軍船の解体',err);c.placed=false;}
  }
  reindex(ship);
  if(!ship.cells.some(c=>c.placed!==false)){ship.phase='done';ships.delete(ship.id);reindex(ship);for(const [id,s] of crew)if(s===ship.id)crew.delete(id);}
  persist();
 }
 function retire(ship,why){
  if(ship.phase==='dismantle'||ship.phase==='done')return;
  if(ship.phase==='building'){ship.phase='dismantle';return;}
  if(moving(ship))voyage.requestStop(ship.voyage);
  ship.phase='sinking';ship.why=why;
 }

 // ---------- combat ----------
 // Teams are factions: player ships fight for the alliance.
 function damageShip(ship,amount,byTeam){
  if(!ship||ship.phase!=='ready'&&ship.phase!=='building'||byTeam===ship.faction)return;
  ship.hp=Math.max(0,ship.hp-amount);
  try{ship.d.spawnParticle('minecraft:critical_hit_emitter',{x:ship.helm.x+.5,y:ship.helm.y+1,z:ship.helm.z+.5});}catch{}
  if(ship.hp<=0){announce(ship.d,ship.helm,`§6${STYLE[ship.faction][ship.kind]}を撃沈！`);retire(ship,'sunk');}
 }
 function opponents(ship,info){
  const out=[];if(!info||info.id!==ship.battle)return out;
  for(const u of info.units)if(u.faction!==ship.faction&&u.entity?.isValid)out.push(u.entity);
  if(ship.faction==='raiders')try{for(const p of info.d.getPlayers({location:info.at,maxDistance:64}))if(hostilePlayer(p))out.push(p);}catch{}
  return out;
 }
 const shipPoint=s=>({x:s.helm.x+.5,y:s.helm.y-.5,z:s.helm.z+.5});
 // Cannon targets hostile to `team` (a faction; player ships are 'alliance').
 function targetsFor(team,d,origin){
  const info=battleInfo(),out=[];
  if(info&&info.d.id===d.id){
   for(const u of info.units)if(u.faction!==team&&u.entity?.isValid)out.push({entity:u.entity});
   if(team==='raiders')try{for(const p of info.d.getPlayers({location:info.at,maxDistance:64}))if(hostilePlayer(p))out.push({entity:p});}catch{}
   for(const s of ships.values())if(s.battle===info.id&&s.phase==='ready'&&s.d?.id===d.id&&s.faction!==team)out.push({ship:s,point:shipPoint(s)});
  }
  return out;
 }

 // ---------- AI ----------
 function goalFor(ship,info){
  const h={x:ship.helm.x+.5,y:ship.helm.y,z:ship.helm.z+.5};let best,bestD=Infinity;
  for(const e of opponents(ship,info)){try{const l=e.location,n=Math.hypot(l.x-h.x,l.z-h.z);if(n<bestD){bestD=n;best=l;}}catch{}}
  for(const s of ships.values())if(s.battle===ship.battle&&s.side!==ship.side&&s.phase==='ready'){const n=Math.hypot(s.helm.x-h.x,s.helm.z-h.z);if(n<bestD){bestD=n;best=shipPoint(s);}}
  return best??info.at;
 }
 function groundBelow(ship){try{const s=surface(ship.d,ship.helm.x,ship.helm.z,ship.helm.y-2,ship.helm.y-48);return s?.y;}catch{return undefined;}}
 function steer(ship,info,t){
  if(t<ship.next||moving(ship))return;
  let helmBlock;try{helmBlock=loadedBlock(ship.d,ship.helm);}catch{ship.next=t+40;return;}
  if(helmBlock.typeId!==HELM){retire(ship,'lost');return;}
  ship.facing=helmFacing(helmBlock)??ship.facing;
  const cmd=decideCommand({kind:ship.kind,facing:ship.facing,helm:ship.helm,goal:goalFor(ship,info),groundY:ship.kind==='airship'?groundBelow(ship):undefined,failures:ship.failures});
  if(!cmd){ship.failures=0;ship.next=t+20;return;}
  const res=voyage.start(helmBlock,undefined,cmd.command,cmd.count,{autopilot:true,meta:{ship:ship.id}});
  if(res.ok){ship.voyage=res.voyage;ship.failures=0;ship.next=t+10;return;}
  ship.failures++;ship.next=t+(ship.failures%3===0?100:30);
 }
 // Cannons on moving ships (stand-ins); parked cannons tick as blocks.
 function movingCannons(){
  for(const v of voyage.voyages.values()){
   if(v.phase!=='moving'||!v.segment||v.segment.plan.motion.kind==='turn')continue;
   const ship=v.meta?.ship?ships.get(v.meta.ship):undefined;if(ship&&ship.phase!=='ready')continue;
   const ignored=new Set([...v.parts.map(p=>p.entityId).filter(Boolean),...v.carriedIds]);
   for(const part of v.parts){
    if(part.id!==CANNON||!part.entity?.isValid)continue;
    const facing=cannonFacing(part.permutation),l=part.entity.location,base={x:l.x-.5,y:l.y,z:l.z-.5};
    let ammo=FREE_AMMO;
    if(!ship){const near=v.parts.filter(q=>q.id==='minecraft:barrel'&&Math.abs(q.cell.x-part.cell.x)+Math.abs(q.cell.y-part.cell.y)+Math.abs(q.cell.z-part.cell.z)===1);
     ammo=barrelAmmo(near.map(q=>{try{return q.entity.getComponent('minecraft:inventory')?.container;}catch{return undefined;}}).filter(Boolean));}
    cannons.step({key:`e:${part.entityId}`,d:v.d,origin:muzzle(base,facing),facing,side:ship?ship.faction:'alliance',own:ship,ammo,ignored});
   }
  }
 }

 function tick(){
  const t=now();if(!recordsLoaded)loadRecords();
  let info;try{info=battleInfo();}catch(err){report('軍船の戦況',err);}
  if(info&&info.id!==battle){
   battle=info.id;pending=[];
   for(const [side,faction] of [['a',info.attacker],['b',info.defender]])if(FLEET_FACTIONS.includes(faction)&&tierOf(faction)>=SHIP_TIER.boat)pending.push({side,faction,tries:0,next:t+60});
  }
  if(!info){battle=undefined;pending=[];}
  for(const plan of [...pending]){if(t<plan.next)continue;let done=false;try{done=beginBuild(info,plan);}catch(err){report('軍船の建造計画',err);}
   if(done||++plan.tries>=6)pending.splice(pending.indexOf(plan),1);else plan.next=t+40;}
  let changed=false;
  for(const ship of [...ships.values()]){
   try{
    if(ship.battle!==info?.id&&ship.phase!=='dismantle'&&ship.phase!=='done'){retire(ship,'ended');changed=true;}
    if(ship.phase==='building'){buildStep(ship);continue;}
    if(ship.phase==='ready'){if(t%10===0)steer(ship,info,t);continue;}
    if(ship.phase==='sinking'){if(!moving(ship)){ship.phase='dismantle';if(ship.why==='ended')announce(ship.d,ship.helm,`§7${STYLE[ship.faction][ship.kind]}は戦いの後に解体されました`);}continue;}
    if(ship.phase==='dismantle'&&!moving(ship)&&!recoveringShip(ship))dismantleStep(ship);
   }catch(err){report('軍船',err);}
  }
  if(changed)persist();
  if(t%5===0)try{movingCannons();}catch(err){report('航行中の大砲',err);}
  if(t%200===0)cannons.prune?.();
 }

 // Voyage finished (or restored): the ship's blocks are at new cells.
 function onSettled({meta,helm,voyage:v,cells:restored}){
  const ship=meta?.ship?ships.get(meta.ship):undefined;if(!ship)return;
  ship.helm={...helm};
  try{
   // After a restart only the restored stand-in cells are known to be ours.
   const parts=v?v.parts.filter(p=>p.placed!==false).map(p=>({p:{...p.cell},id:p.id})):Array.isArray(restored)?restored:(collectVessel(ship.d??dimOf(ship.dim),helm).parts??[]).map(p=>({p:{...p.p},id:p.id}));
   if(v||restored||parts.length)ship.cells=parts.map(c=>({...c,placed:true}));
  }catch(err){report('軍船の位置更新',err);}
  if(ship.kind==='boat'&&v?.waterline!==undefined)ship.wl=v.waterline;
  reindex(ship);persist();
 }
 // A soldier for `side` may spawn on its ship's deck.
 function deckSpot(battleId,side){
  const ship=[...ships.values()].find(s=>s.battle===battleId&&s.side===side&&s.phase==='ready');if(!ship||moving(ship))return undefined;
  const aboard=[...crew].filter(([id,s])=>s===ship.id&&world.getEntity?.(id)?.isValid).length;if(aboard>=CREW_LIMIT)return undefined;
  for(const c of deckCells(ship.bp,ship.helm,ship.facing)){
   try{if(loadedBlock(ship.d,c).typeId!==AIR||loadedBlock(ship.d,{x:c.x,y:c.y+1,z:c.z}).typeId!==AIR)continue;
    const at={x:c.x+.5,y:c.y,z:c.z+.5};if(ship.d.getEntities({location:at,maxDistance:.8}).length)continue;return {location:at,ship:ship.id};}catch{}
  }
  return undefined;
 }
 function enlist(entity,shipId){if(entity?.id&&ships.has(shipId))crew.set(entity.id,shipId);}
 const holdPosition=e=>{const s=crew.get(e?.id);return !!s&&ships.get(s)?.phase==='ready';};
 // Before a player breaks a block: war ship blocks cannot be mined. Returns
 // the ship (caller cancels, then applies `strike` outside the before event).
 function breakCheck(d,p){return shipAt(d,p);}
 function strike(ship,player){if(!ship||ship.faction==='alliance')return false;damageShip(ship,BREAK_DAMAGE,'alliance');return true;}
 return {tick,onSettled,deckSpot,enlist,holdPosition,breakCheck,strike,damageShip,targetsFor,shipAt,shipOfEntity,sideOf:s=>s?.faction,ships,label:s=>STYLE[s.faction]?.[s.kind]};
}
