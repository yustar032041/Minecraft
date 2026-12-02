// War fleets: in real battles, every side that can use industry builds a
// warship (boat) or a war airship from real blocks, crews it with soldiers and
// sails it at the enemy, firing ship cannons. Ships are moved by the smooth
// voyage system and powered by real mechanics (a water wheel on the waterline
// or a wind rotor).
//
// Battle sources (normalized by the caller, see `battles`):
// - Nine-World War: the alliance and raiders by their ledger industry.
// - Village war: raiders / mixed attackers by the raid tier and raider
//   industry; the defending village (alliance) by its own industry (a
//   finished workshop plot: tier 2, an industrial village: tier 3) or the
//   alliance ledger; realm attackers by their territory-war holdings.
// - Territory war: realm armies by holdings (8+ sectors: tier 2, 12+: 3).
//
// Rules
// - Tier 2+: a boat on open water near the side's anchor. Tier 3+: when there
//   is no water, a war airship. One ship per side and battle.
// - Building places one block per tick only into air/water cells, never
//   replacing terrain; any change in the site aborts and undoes it.
// - Ships have hit points (cannon hits; players striking an enemy hull).
//   At zero the ship sinks: it is taken apart block by block.
// - Boarding: when no enemy crew is left on a ship's deck, a player who holds
//   its helm for 3 seconds captures it; it then fights for the alliance.
// - Ships are temporary battle constructs like the squads: when the battle
//   ends (or after a restart) they are dismantled, and only cells still
//   holding the block the fleet placed are cleared. Players cannot mine war
//   ship blocks (no free materials).
// All writes are best effort and not transactional.
import {HELM,CANNON,PROPELLER,BALLOON,collectVessel,helmFacing} from './vessel.js';
import {muzzle,cannonFacing,barrelAmmo,FREE_AMMO} from './vessel_cannon.js';

export const FLEET_KEY='hakkai:war_fleet_v1';
export const SHIP_TIER=Object.freeze({boat:2,airship:3});
export const SHIP_HP=Object.freeze({boat:160,airship:120});
export const ENGAGE=16,TOO_CLOSE=7,CREW_LIMIT=3,BREAK_DAMAGE=8,AIR_CLEARANCE=6,MIN_AIR_Y=63,CAPTURE_TICKS=60,CAPTURE_REACH=3;
// Block palette per builder; a captured ship keeps its builder's look.
export const SHIP_STYLES=Object.freeze({
 alliance:{hull:'minecraft:spruce_planks',sail:'minecraft:white_wool',flag:'minecraft:blue_wool',name:'同盟'},
 raiders:{hull:'minecraft:dark_oak_planks',sail:'minecraft:gray_wool',flag:'minecraft:black_wool',name:'侵略者'},
 mixed:{hull:'minecraft:dark_oak_planks',sail:'minecraft:brown_wool',flag:'minecraft:red_wool',name:'混成軍'},
 realm_0:{hull:'minecraft:oak_planks',sail:'minecraft:lime_wool',flag:'minecraft:green_wool',name:'草原の軍勢'},
 realm_1:{hull:'minecraft:mangrove_planks',sail:'minecraft:cyan_wool',flag:'minecraft:brown_wool',name:'霧の森の軍勢'},
 realm_2:{hull:'minecraft:acacia_planks',sail:'minecraft:yellow_wool',flag:'minecraft:orange_wool',name:'砂の軍勢'},
 realm_3:{hull:'minecraft:birch_planks',sail:'minecraft:white_wool',flag:'minecraft:light_blue_wool',name:'氷の軍勢'},
 realm_4:{hull:'minecraft:bamboo_planks',sail:'minecraft:yellow_wool',flag:'minecraft:purple_wool',name:'雷の軍勢'},
 realm_5:{hull:'minecraft:jungle_planks',sail:'minecraft:brown_wool',flag:'minecraft:red_wool',name:'地下の軍勢'},
 realm_6:{hull:'minecraft:cherry_planks',sail:'minecraft:light_blue_wool',flag:'minecraft:pink_wool',name:'空の軍勢'},
 realm_7:{hull:'minecraft:birch_planks',sail:'minecraft:purple_wool',flag:'minecraft:magenta_wool',name:'時の軍勢'}
});
export const shipName=(style,kind,captured=false)=>`${captured?'奪取した':''}${SHIP_STYLES[style]?.name??'謎'}の${kind==='airship'?'軍用飛行船':'軍船'}`;
const color=team=>team==='alliance'?'b':'c';
const AIR='minecraft:air',WATER='minecraft:water',KINETIC_VISUAL='hakkai:kinetic_visual';
const key=p=>`${p.x},${p.y},${p.z}`;
const parseKey=k=>{const [x,y,z]=k.split(',').map(Number);return {x,y,z};};
const H4=[[1,0],[-1,0],[0,1],[0,-1]];

// Blueprints face east (+x). Cells: [x,y,z,id,states]; deck: standing cells.
export function shipBlueprint(kind,faction){
 const s=SHIP_STYLES[faction];if(!s||!SHIP_HP[kind])throw Error('invalid ship blueprint');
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

// battles(): [{id, d, at, sides:[{side, faction, tier, anchor, facing}],
//   units():[{entity, side, faction}], hostilePlayers(faction):[player]}]
// for every running real battle. Ids must be unique across sources.
export function createWarFleet({world,resolve,voyage,cannons,battles=()=>[],announce=()=>{},syncVisual=()=>{},report=()=>{},now}){
 const ships=new Map(),index=new Map(),crew=new Map(),captures=new Map();let current=new Map(),known=new Set(),pending=[],recordsLoaded=false,serial=0;
 const loadedBlock=(d,p)=>{if(!d.isChunkLoaded(p))throw Error('unloaded');const b=d.getBlock(p);if(!b)throw Error('unavailable');return b;};
 const permutationOf=(id,states)=>{let p=resolve(id);for(const [k,v] of Object.entries(states??{}))try{p=p.withState(k,v);}catch{}return p;};
 const dimOf=id=>{try{return world.getDimension(id);}catch{return undefined;}};
 const label=s=>shipName(s.style,s.kind,s.captured);
 const unitsOf=info=>{if(!info)return [];if(!info._units)try{info._units=(info.units?.()??[]).filter(u=>u?.entity?.isValid);}catch(err){report('軍船の戦況',err);info._units=[];}return info._units;};
 const playersOf=(info,team)=>{try{return (info?.hostilePlayers?.(team)??[]).filter(p=>p?.isValid);}catch{return [];}};

 // ---------- persistence ----------
 function persist(){
  try{const list=[...ships.values()].filter(s=>s.phase!=='done').map(s=>({id:s.id,battle:s.battle,side:s.side,faction:s.faction,style:s.style,kind:s.kind,dim:s.dim,wl:s.wl??null,helm:s.helm,cells:s.cells.filter(c=>c.placed!==false).map(c=>[c.p.x,c.p.y,c.p.z,c.id])}));
   world.setDynamicProperty(FLEET_KEY,list.length?JSON.stringify(list):undefined);}catch(err){report('軍船の記録',err);}
 }
 function loadRecords(){
  recordsLoaded=true;let list=[];try{const raw=world.getDynamicProperty(FLEET_KEY);if(raw)list=JSON.parse(String(raw));}catch(err){report('軍船記録の読込',err);list=[];}
  for(const r of Array.isArray(list)?list:[]){try{
   const style=r.style??r.faction;if(ships.has(r.id)||!SHIP_STYLES[style]||!SHIP_HP[r.kind]||!Array.isArray(r.cells))continue;
   // Ships from an earlier session never belong to a running battle.
   const ship={id:r.id,battle:r.battle,side:r.side,faction:r.faction,style,kind:r.kind,dim:r.dim,d:dimOf(r.dim),wl:Number.isFinite(r.wl)?r.wl:undefined,helm:r.helm,
    cells:r.cells.map(([x,y,z,id])=>({p:{x,y,z},id,placed:true})),hp:0,maxHp:SHIP_HP[r.kind],phase:'dismantle',bp:shipBlueprint(r.kind,style),stale:true};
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
 // Cells currently covered by the ship (moving stand-ins or placed blocks).
 function bounds(ship){
  const v=moving(ship)?voyage.voyages.get(ship.voyage.id):undefined;
  const cells=v?v.parts.map(p=>p.entity?.isValid?{x:Math.floor(p.entity.location.x),y:Math.floor(p.entity.location.y),z:Math.floor(p.entity.location.z)}:p.cell):ship.cells.filter(c=>c.placed!==false).map(c=>c.p);
  if(!cells.length)return undefined;
  const xs=cells.map(c=>c.x),ys=cells.map(c=>c.y),zs=cells.map(c=>c.z);
  return {x0:Math.min(...xs),x1:Math.max(...xs)+1,y0:Math.min(...ys),y1:Math.max(...ys)+1,z0:Math.min(...zs),z1:Math.max(...zs)+1};
 }
 const within=(b,l,pad=.3)=>!!b&&l.x>=b.x0-pad&&l.x<=b.x1+pad&&l.z>=b.z0-pad&&l.z<=b.z1+pad&&l.y>=b.y0&&l.y<=b.y1+2;
 function crewAboard(ship){
  const b=bounds(ship);let n=0;
  for(const [id,s] of crew){if(s!==ship.id)continue;let e;try{e=world.getEntity?.(id);}catch{e=undefined;}if(!e?.isValid){crew.delete(id);continue;}try{if(within(b,e.location))n++;}catch{}}
  return n;
 }

 // ---------- sites ----------
 function surface(d,x,z,top,bottom){for(let y=top;y>=bottom;y--){const b=loadedBlock(d,{x,y,z});if(b.typeId!==AIR)return {y,id:b.typeId};}return undefined;}
 function siteOk(d,cells,kind){
  const own=new Set(cells.map(c=>key(c.p)));
  for(const c of cells){
   const b=loadedBlock(d,c.p);const floor=kind==='boat'&&c.p.y===cells[0].p.y;
   if(floor){if(b.typeId!==WATER)return false;const below={x:c.p.x,y:c.p.y-1,z:c.p.z};if(!own.has(key(below))&&loadedBlock(d,below).typeId!==WATER)return false;}
   else if(b.typeId!==AIR)return false;
  }
  if(index.size&&cells.some(c=>{for(const [dx,dz] of [[0,0],...H4])if(shipAt(d,{x:c.p.x+dx,y:c.p.y,z:c.p.z+dz}))return true;return false;}))return false;
  const xs=cells.map(c=>c.p.x),ys=cells.map(c=>c.p.y),zs=cells.map(c=>c.p.z);
  const c={x:(Math.min(...xs)+Math.max(...xs)+1)/2,y:(Math.min(...ys)+Math.max(...ys)+1)/2,z:(Math.min(...zs)+Math.max(...zs)+1)/2};
  for(const e of d.getEntities({location:c,maxDistance:9})){try{const l=e.location;
   if(e.typeId==='minecraft:player'&&cells.some(q=>Math.hypot(q.p.x+.5-l.x,q.p.z+.5-l.z)<2.5&&Math.abs(q.p.y-l.y)<3))return false;
   const base=key({x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)}),head=key({x:Math.floor(l.x),y:Math.floor(l.y)+1,z:Math.floor(l.z)});
   if(own.has(base)||own.has(head))return false;}catch{return false;}}
  return true;
 }
 // Search rings around the side's anchor for a boat (water) or airship (air) site.
 function findSite(d,center,facing,style,kinds){
  for(const kind of kinds){
   const bp=shipBlueprint(kind,style);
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
  const kinds=plan.tier>=SHIP_TIER.airship?['boat','airship']:plan.tier>=SHIP_TIER.boat?['boat']:[];
  if(!kinds.length)return true;
  const style=SHIP_STYLES[plan.faction]?plan.faction:'raiders';
  const site=findSite(info.d,plan.anchor,plan.facing,style,kinds);if(!site)return false;
  const id=`${info.id}${plan.side}${(serial++).toString(36)}`,hp=SHIP_HP[site.kind]+(plan.tier>=4?40:0);
  const ship={id,battle:info.id,side:plan.side,faction:plan.faction,style,kind:site.kind,dim:info.d.id,d:info.d,facing:plan.facing,wl:site.wl,bp:site.bp,
   helm:site.cells.find(c=>c.id===HELM).p,cells:site.cells.map(c=>({...c,placed:false})),built:0,hp,maxHp:hp,phase:'building',next:0,failures:0};
  ships.set(id,ship);persist();
  announce(info.d,ship.helm,`§${color(ship.faction)}${label(ship)}を建造中！`);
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
   announce(ship.d,ship.helm,`§${color(ship.faction)}${label(ship)}が出撃！`);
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
  if(!ship.cells.some(c=>c.placed!==false)){ship.phase='done';ships.delete(ship.id);reindex(ship);for(const [id,s] of crew)if(s===ship.id)crew.delete(id);for(const [id,c] of captures)if(c.ship===ship.id)captures.delete(id);}
  persist();
 }
 function retire(ship,why){
  if(ship.phase==='dismantle'||ship.phase==='done')return;
  if(ship.phase==='building'){ship.phase='dismantle';return;}
  if(moving(ship))voyage.requestStop(ship.voyage);
  ship.phase='sinking';ship.why=why;
 }

 // ---------- combat ----------
 // Teams are factions: player ships and captured ships fight for the alliance.
 function damageShip(ship,amount,byTeam){
  if(!ship||ship.phase!=='ready'&&ship.phase!=='building'||byTeam===ship.faction)return;
  ship.hp=Math.max(0,ship.hp-amount);
  try{ship.d.spawnParticle('minecraft:critical_hit_emitter',{x:ship.helm.x+.5,y:ship.helm.y+1,z:ship.helm.z+.5});}catch{}
  if(ship.hp<=0){announce(ship.d,ship.helm,`§6${label(ship)}を撃沈！`);retire(ship,'sunk');}
 }
 function opponents(ship,info){
  if(!info||info.id!==ship.battle)return [];
  const out=unitsOf(info).filter(u=>u.faction!==ship.faction).map(u=>u.entity);
  for(const p of playersOf(info,ship.faction))out.push(p);
  return out;
 }
 const shipPoint=s=>({x:s.helm.x+.5,y:s.helm.y-.5,z:s.helm.z+.5});
 // Cannon targets hostile to `team` (a faction; player ships are 'alliance').
 function targetsFor(team,d,origin){
  const out=[];
  // Only battles `team` takes part in: a realm-versus-realm territory war is
  // not the alliance's fight, so player cannons leave both armies alone.
  const joins=info=>(info.sides??[]).some(x=>x.faction===team);
  for(const info of current.values()){
   if(info.d?.id!==d.id||!joins(info))continue;
   for(const u of unitsOf(info))if(u.faction!==team)out.push({entity:u.entity});
   for(const p of playersOf(info,team))out.push({entity:p});
  }
  for(const s of ships.values())if(s.phase==='ready'&&current.has(s.battle)&&joins(current.get(s.battle))&&s.d?.id===d.id&&s.faction!==team)out.push({ship:s,point:shipPoint(s)});
  return out;
 }

 // ---------- boarding ----------
 // A player at an enemy ship's helm: after its crew is gone, hold for
 // CAPTURE_TICKS within CAPTURE_REACH to take it over for the alliance.
 function helmTouch(player,ship){
  if(!player?.isValid||!ship||ship.phase!=='ready')return {result:'unavailable'};
  if(ship.faction==='alliance')return {result:'friendly'};
  const left=crewAboard(ship);if(left)return {result:'crew',left};
  const c=captures.get(player.id);
  if(c?.ship===ship.id)return {result:'capturing',progress:Math.min(1,(now()-c.start)/CAPTURE_TICKS)};
  captures.set(player.id,{ship:ship.id,player,start:now()});
  announce(ship.d,ship.helm,`§e${label(ship)}の舵輪を奪取中！ 3秒そばを離れないで`);
  return {result:'started'};
 }
 function captureTick(t){
  for(const [id,c] of captures){
   const ship=ships.get(c.ship),p=c.player;
   if(!ship||ship.phase!=='ready'||ship.faction==='alliance'||!p?.isValid){captures.delete(id);continue;}
   let helm;try{helm=moving(ship)?voyage.voyages.get(ship.voyage.id)?.parts.find(x=>x.id===HELM)?.entity?.location:{x:ship.helm.x+.5,y:ship.helm.y,z:ship.helm.z+.5};}catch{helm=undefined;}
   let near=false;try{near=!!helm&&p.dimension.id===ship.dim&&Math.hypot(p.location.x-helm.x,p.location.y-helm.y,p.location.z-helm.z)<=CAPTURE_REACH;}catch{}
   if(!near||crewAboard(ship)){captures.delete(id);try{announce(ship.d,ship.helm,'§7舵輪の奪取が中断されました');}catch{}continue;}
   if(t-c.start<CAPTURE_TICKS){if((t-c.start)%20===0)try{ship.d.spawnParticle('minecraft:villager_happy',{x:helm.x,y:helm.y+1.2,z:helm.z});}catch{}continue;}
   captures.delete(id);capture(ship);
  }
 }
 function capture(ship){
  const before=label(ship),info=current.get(ship.battle);
  ship.faction='alliance';ship.captured=true;ship.side=info?.sides?.find(s=>s.faction==='alliance')?.side??'alliance';
  ship.hp=Math.max(ship.hp,Math.ceil(ship.maxHp/2));ship.failures=0;ship.next=now()+20;
  for(const [id,s] of crew)if(s===ship.id)crew.delete(id);
  persist();
  try{ship.d.playSound('random.levelup',ship.helm,{volume:.8});}catch{}
  announce(ship.d,ship.helm,`§b${before}を奪取！ 同盟の船として戦います`);
 }

 // ---------- AI ----------
 function goalFor(ship,info){
  const h={x:ship.helm.x+.5,y:ship.helm.y,z:ship.helm.z+.5};let best,bestD=Infinity;
  for(const e of opponents(ship,info)){try{const l=e.location,n=Math.hypot(l.x-h.x,l.z-h.z);if(n<bestD){bestD=n;best=l;}}catch{}}
  for(const s of ships.values())if(s.battle===ship.battle&&s.faction!==ship.faction&&s.phase==='ready'){const n=Math.hypot(s.helm.x-h.x,s.helm.z-h.z);if(n<bestD){bestD=n;best=shipPoint(s);}}
  return best??info.at;
 }
 function groundBelow(ship){try{const s=surface(ship.d,ship.helm.x,ship.helm.z,ship.helm.y-2,ship.helm.y-48);return s?.y;}catch{return undefined;}}
 function steer(ship,info,t){
  if(t<ship.next||moving(ship))return;
  let helmBlock;try{helmBlock=loadedBlock(ship.d,ship.helm);}catch{ship.next=t+40;return;}
  if(helmBlock.typeId!==HELM){retire(ship,'lost');return;}
  ship.facing=helmFacing(helmBlock)??ship.facing;
  // A player taking the helm holds the ship still.
  if([...captures.values()].some(c=>c.ship===ship.id)){ship.next=t+10;return;}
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
  let list=[];try{list=(battles()??[]).filter(b=>b&&b.id!==undefined&&b.d);}catch(err){report('軍船の戦況',err);}
  for(const b of list)b._units=undefined;// unit lists are cached per tick
  current=new Map(list.map(b=>[b.id,b]));
  for(const info of list)if(!known.has(info.id)){
   known.add(info.id);
   for(const side of info.sides??[])if(side.tier>=SHIP_TIER.boat&&side.anchor)pending.push({battle:info.id,...side,tries:0,next:t+60});
  }
  for(const id of [...known])if(!current.has(id))known.delete(id);
  pending=pending.filter(p=>current.has(p.battle));
  for(const plan of [...pending]){if(t<plan.next)continue;let done=false;try{done=beginBuild(current.get(plan.battle),plan);}catch(err){report('軍船の建造計画',err);}
   if(done||++plan.tries>=6)pending.splice(pending.indexOf(plan),1);else plan.next=t+40;}
  let changed=false;
  for(const ship of [...ships.values()]){
   try{
    const info=current.get(ship.battle);
    if(!info&&ship.phase!=='dismantle'&&ship.phase!=='done'){retire(ship,'ended');changed=true;}
    if(ship.phase==='building'){buildStep(ship);continue;}
    if(ship.phase==='ready'){if(t%10===0)steer(ship,info,t);continue;}
    if(ship.phase==='sinking'){if(!moving(ship)){ship.phase='dismantle';if(ship.why==='ended')announce(ship.d,ship.helm,`§7${label(ship)}は戦いの後に解体されました`);}continue;}
    if(ship.phase==='dismantle'&&!moving(ship)&&!recoveringShip(ship))dismantleStep(ship);
   }catch(err){report('軍船',err);}
  }
  if(changed)persist();
  if(captures.size)try{captureTick(t);}catch(err){report('軍船の奪取',err);}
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
  const ship=[...ships.values()].find(s=>s.battle===battleId&&s.side===side&&s.phase==='ready'&&!s.captured);if(!ship||moving(ship))return undefined;
  if(crewAboard(ship)>=CREW_LIMIT)return undefined;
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
 function strike(ship){if(!ship||ship.faction==='alliance')return false;damageShip(ship,BREAK_DAMAGE,'alliance');return true;}
 return {tick,onSettled,deckSpot,enlist,holdPosition,crewAboard,helmTouch,breakCheck,strike,damageShip,targetsFor,shipAt,shipOfEntity,sideOf:s=>s?.faction,ships,label};
}
