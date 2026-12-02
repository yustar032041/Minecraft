import {test} from 'node:test';import assert from 'node:assert/strict';
import {createVoyageSystem,VESSEL_ENTITY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_voyage.js';
import {HELM,CANNON,PROPELLER,BALLOON,collectVessel,analyzeVessel} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel.js';
import {kineticNetwork} from '../Hakkai_v7.1.0/BehaviorPack/scripts/factory_network.js';
import {createCannons} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_cannon.js';
import {createWarFleet,shipBlueprint,placeBlueprint,deckCells,decideCommand,FLEET_KEY,SHIP_HP,ENGAGE,SHIP_STYLES,CAPTURE_TICKS,shipName} from '../Hakkai_v7.1.0/BehaviorPack/scripts/war_fleet.js';

const key=p=>`${p.x},${p.y},${p.z}`,P=(x,y,z)=>({x,y,z});
const perm=(typeId,states={})=>({typeId,type:{id:typeId},states,getAllStates:()=>({...states}),getState:k=>states[k],withState:(k,v)=>perm(typeId,{...states,[k]:v})});
const resolve=(id,states)=>perm(id,{...(id==='minecraft:water'?{liquid_depth:0}:{}),...(states??{})});
class Item{constructor(typeId,amount=1,nameTag=''){Object.assign(this,{typeId,amount,nameTag});}clone(){return new Item(this.typeId,this.amount,this.nameTag);}}
class Container{constructor(n=27){this.items=Array(n).fill(undefined);this.size=n;}getItem(i){return this.items[i]?.clone();}setItem(i,v){this.items[i]=v?.clone();}}

function makeWorld(){
 const cells=new Map(),inv=new Map(),entities=new Map(),props=new Map(),spawnedItems=[];let nextId=1;const unloaded=new Set();
 const d={id:'minecraft:overworld',heightRange:{min:-64,max:320},unloaded,
  isChunkLoaded:p=>!unloaded.has(key({x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)})),getBlockFromRay:()=>undefined,getEntitiesFromRay:()=>[],getPlayers:()=>[],spawnParticle:()=>{},playSound:()=>{},
  getBlock:p=>{const k=key(p);return {...p,location:p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId;},get permutation(){return cells.get(k)??perm('minecraft:air');},
   getComponent:n=>n==='minecraft:inventory'&&cells.get(k)?.typeId==='minecraft:barrel'?{container:inv.get(k)??(inv.set(k,new Container()),inv.get(k))}:undefined,
   setPermutation(v){if(cells.get(k)?.typeId==='minecraft:barrel'&&v.typeId!=='minecraft:barrel')inv.delete(k);cells.set(k,v);},
   setType(id){inv.delete(k);cells.set(k,perm(id));}};},
  getEntities:({location,maxDistance}={})=>[...entities.values()].filter(e=>e.isValid&&(!location||Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance)),
  spawnItem:(item,l)=>spawnedItems.push({item,l}),
  spawnEntity:(typeId,loc)=>makeEntity(typeId,loc)};
 function makeEntity(typeId,loc,extra={}){
  const id=String(nextId++),tags=new Set(),dyn=new Map(),eprops=new Map();let riders=[];const container=new Container();
  const e={id,typeId,isValid:true,location:{...loc},rot:{x:0,y:0},dimension:d,path:[],...extra,
   teleport(l,o){this.location={...l};if(o?.rotation)this.rot={...o.rotation};this.path.push({...l,yaw:this.rot.y});for(const r of riders)r.location={x:l.x,y:l.y+1,z:l.z};},
   setRotation(r){this.rot={...r};},getRotation(){return this.rot;},
   setProperty(k,v){eprops.set(k,v);},getProperty(k){return eprops.get(k);},
   addTag(t){tags.add(t);},removeTag(t){tags.delete(t);},hasTag(t){return tags.has(t);},
   setDynamicProperty(k,v){if(v===undefined)dyn.delete(k);else dyn.set(k,v);},getDynamicProperty(k){return dyn.get(k);},
   getComponent(n){
    if(n==='minecraft:rideable'&&typeId===VESSEL_ENTITY)return {addRider:r=>{if(riders.length||r.typeId==='minecraft:item')return false;riders.push(r);r.vehicle=e;return true;},getRiders:()=>riders.filter(r=>r.isValid),ejectRider:r=>{riders=riders.filter(x=>x!==r);r.vehicle=undefined;}};
    if(n==='minecraft:inventory'&&typeId===VESSEL_ENTITY)return {container};
    if(n==='minecraft:riding')return this.vehicle?{entityRidingOn:this.vehicle}:undefined;
    return undefined;},
   remove(){this.isValid=false;entities.delete(id);for(const r of riders)r.vehicle=undefined;riders=[];}};
  entities.set(id,e);return e;
 }
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>{if(v===undefined)props.delete(k);else props.set(k,v);},getDynamicPropertyIds:()=>[...props.keys()],
  getEntity:id=>{const e=entities.get(id);return e?.isValid?e:undefined;},getDimension:()=>d};
 const put=(p,id,states={})=>{cells.set(key(p),perm(id,states));return d.getBlock(p);};
 const get=p=>d.getBlock(p);
 const mob=(typeId,l)=>makeEntity(typeId,l);
 return {d,world,cells,inv,entities,props,put,get,mob,spawnedItems};
}

// Ocean x -40..40 at y 55..62 (surface 62), stone floor below; battle at origin.
function battleWorld({tiers={alliance:3,raiders:3},ocean=true}={}){
 const w=makeWorld();
 for(let x=-44;x<=44;x++)for(let z=-16;z<=16;z++){w.put(P(x,54,z),'minecraft:stone');if(ocean)for(let y=55;y<=62;y++)w.put(P(x,y,z),'minecraft:water',{liquid_depth:0});}
 let t=1000;const notes=[],reports=[];
 // Marching ray: first solid (non-air, non-water, non-reserve) block.
 w.d.getBlockFromRay=(o,dir,{maxDistance})=>{for(let n=0;n<=maxDistance;n+=.05){const p={x:Math.floor(o.x+dir.x*n),y:Math.floor(o.y+dir.y*n),z:Math.floor(o.z+dir.z*n)};const id=w.get(p).typeId;if(!['minecraft:air','minecraft:water','hakkai:vessel_reserve'].includes(id))return {block:w.get(p),faceLocation:{x:o.x+dir.x*n-p.x,y:o.y+dir.y*n-p.y,z:o.z+dir.z*n-p.z}};}return undefined;};
 const units=[];let info;
 const voyage=createVoyageSystem({world:w.world,resolve,kineticNetwork,ItemStack:Item,now:()=>t,report:(a,e)=>reports.push([a,String(e?.message??e)]),onSettled:e=>fleet.onSettled(e)});
 const cannons=createCannons({now:()=>t,targets:(team,d,o)=>fleet.targetsFor(team,d,o),shipAt:(d,p)=>fleet.shipAt(d,p),shipOfEntity:e=>fleet.shipOfEntity(e),damageShip:(s,n,team)=>fleet.damageShip(s,n,team),sideOf:s=>s?.faction});
 const fleet=createWarFleet({world:w.world,resolve,voyage,cannons,battles:()=>info?(Array.isArray(info)?info:[info]):[],announce:(d,at,m)=>notes.push(m),report:(a,e)=>reports.push([a,String(e?.message??e)]),now:()=>t});
 const players=[];
 const make=(id,attacker,defender)=>({id,d:w.d,at:{x:0,y:63,z:0},
  sides:[{side:'a',faction:attacker,tier:tiers[attacker]??0,anchor:{x:-18,y:63,z:0},facing:0},{side:'b',faction:defender,tier:tiers[defender]??0,anchor:{x:18,y:63,z:0},facing:2}],
  units:()=>units,hostilePlayers:team=>team==='raiders'?players:[]});
 const start=(id=7)=>{info=make(id,'alliance','raiders');};
 // Placed cannon blocks tick like the real block component (every 20 ticks).
 const tick=(n=1)=>{for(let i=0;i<n;i++){t++;voyage.tick();fleet.tick();if(t%20===0)for(const [k,v] of [...w.cells])if(v.typeId===CANNON){const [x,y,z]=k.split(',').map(Number);cannons.blockStep(w.get(P(x,y,z)));}}};
 return {...w,voyage,cannons,fleet,notes,reports,units,start,stop:()=>{info=undefined;},tick,time:()=>t,
  players,setInfo:v=>{info=v;},make};
}
const shipBlocks=w=>[...w.cells.entries()].filter(([,v])=>!['minecraft:air','minecraft:water','minecraft:stone'].includes(v.typeId));

test('ship blueprints are valid, powered vessels in every facing',()=>{
 for(const kind of ['boat','airship'])for(const faction of Object.keys(SHIP_STYLES))for(let f=0;f<4;f++){
  const w=makeWorld();const bp=shipBlueprint(kind,faction);
  const origin=P(0,kind==='boat'?62:80,0);
  if(kind==='boat')for(let x=-9;x<=9;x++)for(let z=-9;z<=9;z++)for(let y=56;y<=62;y++)w.put(P(x,y,z),'minecraft:water',{liquid_depth:0});
  const cells=placeBlueprint(bp,origin,f);
  assert.equal(new Set(cells.map(c=>key(c.p))).size,cells.length,'no overlapping cells');
  for(const c of cells)w.put(c.p,c.id,c.states);
  const helm=cells.find(c=>c.id===HELM);assert.equal(helm.states['hakkai:facing'],f);
  const sel=collectVessel(w.d,helm.p);assert.ok(sel.parts,`${kind} ${f} ${sel.reason}`);assert.equal(sel.parts.length,cells.length,'every block is part of the ship');
  const info=analyzeVessel(w.d,sel.parts,{kineticNetwork});
  assert.ok(info.powered,`${kind} ${faction} ${f}: ${JSON.stringify(info)}`);
  if(kind==='airship')assert.ok(info.airborne);else assert.equal(info.waterline,62);
  assert.equal(info.mode,kind==='boat'?'water':'air');
  for(const p of deckCells(bp,helm.p,f)){assert.equal(w.get(p).typeId,'minecraft:air');assert.notEqual(w.get(P(p.x,p.y-1,p.z)).typeId,'minecraft:air','deck has a floor');}
 }
});

test('helm commands close in, hold at cannon range and back off',()=>{
 const h=P(0,63,0);
 assert.deepEqual(decideCommand({kind:'boat',facing:0,helm:h,goal:P(40,63,0)}),{command:'forward',count:8});
 assert.deepEqual(decideCommand({kind:'boat',facing:0,helm:h,goal:P(-30,63,0)}),{command:'turn_right',count:1});
 assert.deepEqual(decideCommand({kind:'boat',facing:0,helm:h,goal:P(0,63,-30)}),{command:'turn_left',count:1});
 assert.equal(decideCommand({kind:'boat',facing:0,helm:h,goal:P(ENGAGE-2,63,0)}),undefined);
 assert.deepEqual(decideCommand({kind:'boat',facing:0,helm:h,goal:P(3,63,0)}),{command:'back',count:2});
 assert.deepEqual(decideCommand({kind:'airship',facing:0,helm:P(0,64,0),goal:P(40,63,0),groundY:62}),{command:'up',count:3});
 assert.deepEqual(decideCommand({kind:'airship',facing:0,helm:P(0,90,0),goal:P(40,63,0),groundY:62}),{command:'down',count:3});
 assert.deepEqual(decideCommand({kind:'boat',facing:0,helm:h,goal:P(40,63,0),failures:1}),{command:'turn_right',count:1});
});

test('both sides build warships block by block, sail at each other, fight and are dismantled',()=>{
 const w=battleWorld();
 w.start();w.tick(62);
 const ships=[...w.fleet.ships.values()];
 assert.equal(ships.length,2,JSON.stringify(w.reports));
 assert.deepEqual(ships.map(s=>s.kind),['boat','boat']);
 assert.ok(ships.every(s=>s.phase==='building'));
 const n=ships[0].cells.length;w.tick(2);
 assert.ok(ships.every(s=>s.built>=2&&s.built<n),'one block per tick');
 w.tick(n+2);
 assert.ok(ships.every(s=>s.phase==='ready'),ships.map(s=>s.phase).join());
 assert.ok(w.notes.some(m=>m.includes('同盟の軍船が出撃')));assert.ok(w.notes.some(m=>m.includes('侵略者の軍船が出撃')));
 assert.ok(JSON.parse(w.props.get(FLEET_KEY)).length===2);
 const a=ships.find(s=>s.side==='a'),b=ships.find(s=>s.side==='b');
 const gap0=Math.abs(a.helm.x-b.helm.x);
 // Both ships must move under their own power toward the other.
 let sawVoyage=false;for(let i=0;i<1200&&Math.abs(a.helm.x-b.helm.x)>ENGAGE+6;i++){w.tick();if(w.voyage.voyages.size)sawVoyage=true;}
 assert.ok(sawVoyage,'ships sailed with the voyage system');
 assert.ok(Math.abs(a.helm.x-b.helm.x)<gap0-8,`${gap0} -> ${Math.abs(a.helm.x-b.helm.x)} ${JSON.stringify(w.reports.slice(0,5))}`);
 for(const s of ships)assert.equal(w.get(s.helm).typeId===HELM||w.voyage.voyages.size>0,true);
 // In range the bow cannons trade fire: hulls lose hit points.
 const hp0=a.hp+b.hp;for(let i=0;i<400&&a.hp+b.hp===hp0;i++)w.tick();
 assert.ok(a.hp+b.hp<hp0,'ship cannons hit the enemy hull');
 assert.ok(w.reports.every(([what])=>what!=='船の大砲'),JSON.stringify(w.reports));
 // Hull damage sinks a ship; the battle end dismantles the other.
 w.fleet.damageShip(b,SHIP_HP.boat+100,'alliance');
 assert.equal(b.phase,'sinking');
 assert.ok(w.notes.some(m=>m.includes('撃沈')));
 w.stop();w.tick(400);
 assert.equal(w.fleet.ships.size,0);
 assert.equal(w.voyage.voyages.size,0);
 assert.deepEqual(shipBlocks(w).map(([k,v])=>`${k} ${v.typeId}`),[]);
 assert.equal(w.props.get(FLEET_KEY),undefined);
 assert.equal(w.spawnedItems.length,0,'war ships never drop materials');
 // The sea is whole again: no holes at the surface.
 for(let x=-40;x<=40;x++)assert.equal(w.get(P(x,62,0)).typeId,'minecraft:water',`surface ${x}`);
});

test('no water: tier 3 builds an airship that climbs and flies; tier 1 builds nothing',()=>{
 const w=battleWorld({ocean:false,tiers:{alliance:3,raiders:1}});
 for(let x=-44;x<=44;x++)for(let z=-16;z<=16;z++)w.put(P(x,62,z),'minecraft:grass_block');
 w.start();w.tick(62+60);
 const ships=[...w.fleet.ships.values()];
 assert.equal(ships.length,1,JSON.stringify(w.reports));
 const s=ships[0];assert.equal(s.kind,'airship');assert.equal(s.faction,'alliance');
 assert.equal(s.phase,'ready');
 w.units.push({entity:w.mob('minecraft:pillager',P(30,63,0)),side:'b',faction:'raiders'});
 const x0=s.helm.x;w.tick(900);
 assert.ok(s.helm.x>x0+4,`${x0}->${s.helm.x} ${JSON.stringify(w.reports.slice(0,4))}`);
 assert.ok(s.helm.y>=62+6,'keeps clear of the ground');
 w.stop();w.tick(300);
 assert.equal(shipBlocks(w).filter(([,v])=>v.typeId!=='minecraft:grass_block').length,0);
});

test('a site with players, terrain or creatures in the way is never used; changed sites abort and undo',()=>{
 const w=battleWorld({tiers:{alliance:2,raiders:0}});
 w.start();w.tick(62);
 const s=[...w.fleet.ships.values()][0];assert.ok(s);
 w.tick(5);
 const later=s.cells[s.cells.length-1].p;w.put(later,'minecraft:cobblestone');
 w.tick(s.cells.length+60);
 assert.equal(w.get(later).typeId,'minecraft:cobblestone','terrain placed by others stays');
 assert.equal(shipBlocks(w).filter(([,v])=>v.typeId!=='minecraft:cobblestone').length,0,'the half-built ship is removed');
});

test('war ship blocks cannot be mined; hitting an enemy hull damages it',()=>{
 const w=battleWorld({tiers:{alliance:0,raiders:2}});
 w.setInfo(w.make(3,'raiders','alliance'));
 w.tick(62);const s=[...w.fleet.ships.values()][0];w.tick(s.cells.length+2);
 const hull=s.cells.find(c=>c.id==='minecraft:dark_oak_planks').p;
 assert.equal(w.fleet.breakCheck(w.d,hull),s);
 const hp=s.hp;assert.equal(w.fleet.strike(s),true);assert.ok(s.hp<hp);
 assert.equal(w.fleet.breakCheck(w.d,P(100,0,100)),undefined);
});

test('restart: saved war ships are dismantled; cells changed since are kept',()=>{
 const w=battleWorld({tiers:{alliance:2,raiders:2}});
 w.start();w.tick(62+80);
 const raw=w.props.get(FLEET_KEY);assert.ok(raw);
 assert.equal(w.voyage.voyages.size,2,'saved while both ships were under way');
 const s=[...w.fleet.ships.values()][0];const kept=s.cells.find(c=>c.id===HELM).p;w.put(kept,'minecraft:gold_block');
 // New session.
 let t=5000;
 let fleet;
 const voyage=createVoyageSystem({world:w.world,resolve,kineticNetwork,ItemStack:Item,now:()=>t,onSettled:e=>fleet.onSettled(e)});
 const cannons=createCannons({now:()=>t,targets:()=>[]});
 fleet=createWarFleet({world:w.world,resolve,voyage,cannons,battleInfo:()=>undefined,now:()=>t});
 for(let i=0;i<200;i++){t++;voyage.tick();fleet.tick();}
 assert.equal(fleet.ships.size,0);assert.equal(w.props.get(FLEET_KEY),undefined);
 assert.deepEqual(shipBlocks(w).map(([,v])=>v.typeId),['minecraft:gold_block']);
 assert.equal(w.spawnedItems.length,0);
 assert.equal([...w.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY).length,0);
});

test('soldiers board the deck, up to the crew limit, and hold position',()=>{
 const w=battleWorld({tiers:{alliance:2,raiders:0}});
 w.start();w.tick(62);const s=[...w.fleet.ships.values()][0];
 assert.equal(w.fleet.deckSpot(7,'a'),undefined,'not before the ship is ready');
 w.tick(s.cells.length+2);
 const spots=[];for(let i=0;i<4;i++){const spot=w.fleet.deckSpot(7,'a');if(!spot)break;const e=w.mob('minecraft:vindicator',spot.location);w.fleet.enlist(e,spot.ship);spots.push(e);}
 assert.equal(spots.length,3);
 assert.ok(spots.every(e=>w.fleet.holdPosition(e)));
 assert.equal(w.fleet.deckSpot(7,'b'),undefined);
});

test('boarding: with the crew down, holding the helm for 3 seconds captures the ship for the alliance',()=>{
 const w=battleWorld({tiers:{alliance:0,raiders:2}});
 w.setInfo(w.make(3,'raiders','alliance'));
 w.tick(62);const s=[...w.fleet.ships.values()][0];w.tick(s.cells.length+2);assert.equal(s.phase,'ready');
 assert.equal(w.fleet.label(s),'侵略者の軍船');
 const spot=w.fleet.deckSpot(3,'a');const guard=w.mob('minecraft:vindicator',spot.location);w.fleet.enlist(guard,spot.ship);
 const helm={x:s.helm.x+.5,y:s.helm.y,z:s.helm.z+.5};
 const player={id:'p1',typeId:'minecraft:player',isValid:true,dimension:w.d,location:{...helm,x:helm.x+1}};
 assert.deepEqual(w.fleet.helmTouch(player,s),{result:'crew',left:1});
 // A crew member who fell overboard no longer defends the deck.
 guard.location={x:guard.location.x,y:guard.location.y-6,z:guard.location.z};
 assert.equal(w.fleet.crewAboard(s),0);
 assert.equal(w.fleet.helmTouch(player,s).result,'started');
 const x0=s.helm.x;
 // Walking away interrupts.
 w.tick(10);player.location={x:helm.x+8,y:helm.y,z:helm.z};w.tick(2);
 assert.equal(s.faction,'raiders');assert.ok(w.notes.some(m=>m.includes('中断')));
 player.location={...helm,x:helm.x+1};w.fleet.helmTouch(player,s);
 w.tick(CAPTURE_TICKS+2);
 assert.equal(s.faction,'alliance');assert.equal(s.captured,true);assert.equal(s.helm.x,x0,'held still while capturing');
 assert.equal(w.fleet.label(s),'奪取した侵略者の軍船');assert.ok(w.notes.some(m=>m.includes('奪取！')));
 assert.equal(w.fleet.helmTouch(player,s).result,'friendly');
 assert.equal(w.fleet.strike(s),false,'own ship');
 assert.equal(w.fleet.deckSpot(3,'a'),undefined,'raiders no longer board it');
 // It now turns its cannons on its builders.
 const raider=w.mob('minecraft:pillager',{x:s.helm.x-30,y:63,z:s.helm.z});w.units.push({entity:raider,side:'a',faction:'raiders'});
 assert.ok(w.fleet.targetsFor('alliance',w.d,helm).some(t=>t.entity===raider));
 assert.ok(w.fleet.targetsFor('raiders',w.d,helm).some(t=>t.ship===s),'raider cannons now aim at it');
 w.stop();w.tick(300);assert.equal(w.fleet.ships.size,0);
});

test('several battles at once keep their own ships; ending one dismantles only its ships',()=>{
 const w=battleWorld({tiers:{alliance:2,raiders:2,realm_4:3}});
 const near=w.make('vw1','raiders','alliance');
 const far={...w.make('tw2','realm_4','realm_6'),at:{x:0,y:63,z:12}};far.sides=far.sides.map(s=>({...s,anchor:{...s.anchor,z:12}}));
 w.setInfo([near,far]);const fleet=w.fleet;
 w.tick(200);
 const byBattle=b=>[...fleet.ships.values()].filter(s=>s.battle===b);
 assert.equal(byBattle('vw1').length,2);assert.equal(byBattle('tw2').length,1,'only the industrial army builds');
 assert.equal(byBattle('tw2')[0].style,'realm_4');
 assert.ok(placeBlueprint(shipBlueprint('boat','realm_4'),{x:0,y:0,z:0},0).some(c=>c.id==='minecraft:bamboo_planks'));
 const realmShip=byBattle('tw2')[0],at={x:realmShip.helm.x,y:63,z:realmShip.helm.z};
 assert.ok(!fleet.targetsFor('alliance',w.d,at).some(t=>t.ship===realmShip),'not the alliance\'s fight');
 assert.ok(fleet.targetsFor('realm_6',w.d,at).some(t=>t.ship===realmShip));
 w.setInfo([far]);w.tick(300);
 assert.equal(byBattle('vw1').length,0);assert.equal(byBattle('tw2').length,1);
 assert.equal(shipName('realm_6','airship'),'空の軍勢の軍用飛行船');
});
