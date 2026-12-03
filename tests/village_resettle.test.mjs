import {test} from 'node:test';import assert from 'node:assert/strict';
import {createVillageResettle,readRebuild,planNewcomer,REBUILD_WORK,NEWCOMER_COST,NEWCOMER_INTERVAL,NEWCOMER_MAX,WORKSTATION_JOBS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_resettle.js';
import {findPath,createPathSearch,routeStep,passable,standable} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_path.js';

const key=p=>`${p.x},${p.y},${p.z}`;
const VARIANTS=Object.fromEntries(Object.values(WORKSTATION_JOBS).map(([e,v])=>[e,v]));
// Flat grass at y=63 (feet at y=64) unless a block is set.
function fixture({goods=20,damage=[],newcomers=0,homes}={}){
 const blocks=new Map(),villagers=[],messages=[],spawned=[],roles=new Map();let t=0,day=true,ledger={goods,warDamage:damage,warNewcomers:newcomers},busy=false;const unloaded=new Set();
 const typeOf=p=>blocks.get(key(p))??(p.y<64?'minecraft:grass_block':'minecraft:air');
 const d={id:'minecraft:overworld',isChunkLoaded:p=>!unloaded.has(key({x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)})),
  getBlock:p=>{const k=key(p);return {get typeId(){return typeOf(p);},get isAir(){return typeOf(p)==='minecraft:air';},setPermutation(v){blocks.set(k,v.id);}};},
  getEntities:({location,maxDistance})=>villagers.filter(e=>e.isValid&&Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance),
  spawnParticle(){},playSound(){}};
 const town={key:'town:x',d,l:{x:0,y:64,z:0}};
 const villager=(x,z,{baby=false,variant=0}={})=>{const props=new Map();const e={id:'v'+villagers.length,typeId:'minecraft:villager_v2',isValid:true,location:{x,y:64,z},variant,events:[],
  getComponent:n=>n==='minecraft:is_baby'&&baby?{}:n==='minecraft:variant'?{value:e.variant}:undefined,
  triggerEvent(ev){e.events.push(ev);const name=ev.replace('minecraft:become_','');if(VARIANTS[name]!==undefined)e.variant=VARIANTS[name];},
  setDynamicProperty:(k,v)=>props.set(k,v),getDynamicProperty:k=>props.get(k)};villagers.push(e);return e;};
 // Each push moves 0.25 blocks; a hop climbs onto the next block. A push
 // into a solid block is refused, as physics would.
 const walk=(e,dx,dz,up)=>{const r=Math.hypot(dx,dz),n={x:e.location.x+dx/r*.25,y:e.location.y+(up?1:0),z:e.location.z+dz/r*.25};
  const cell={x:Math.floor(n.x),y:Math.floor(n.y),z:Math.floor(n.z)};if(!passable(typeOf(cell))||!passable(typeOf({...cell,y:cell.y+1})))return false;
  // fall onto the ground
  while(passable(typeOf({...cell,y:cell.y-1}))&&cell.y>40){cell.y--;n.y=cell.y;}
  e.location=n;return true;};
 const sys=createVillageResettle({now:()=>t,record:()=>JSON.parse(JSON.stringify(ledger)),save:(_t,v)=>{ledger=JSON.parse(JSON.stringify(v));},resolve:id=>({id}),citizens:()=>villagers.filter(v=>v.isValid),walk,busy:()=>busy,tell:(_t,m)=>messages.push(m),
  spawnNewcomer:()=>{const e=villager(22,0);spawned.push(e);return e;},daytime:()=>day,homes:()=>homes,settle:(e,role)=>{roles.set(e.id,role);return true;},roleOf:e=>roles.get(e.id)});
 const run=n=>{for(let i=0;i<n;i++){t++;sys.tick();}};
 return {sys,town,blocks,villagers,villager,messages,spawned,roles,run,ledger:()=>ledger,setBusy:v=>busy=v,setDay:v=>day=v,unloaded,d,typeOf};
}
const wallX=(f,x,z0,z1,h=2)=>{for(let z=z0;z<=z1;z++)for(let y=64;y<64+h;y++)f.blocks.set(`${x},${y},${z}`,'minecraft:cobblestone');};

test('route finding: walls are walked around, one-block steps climbed, doors used, deep drops and lava avoided',()=>{
 const blocks=new Map(),typeAt=(x,y,z)=>blocks.get(`${x},${y},${z}`)??(y<64?'minecraft:stone':'minecraft:air');
 for(let z=-5;z<=5;z++)for(let y=64;y<66;y++)blocks.set(`3,${y},${z}`,'minecraft:stone_bricks');
 let path=findPath(typeAt,{x:0.5,y:64,z:0.5},n=>n.x===6&&n.z===0,{toward:{x:6,y:64,z:0}});
 assert.ok(path&&path.some(n=>Math.abs(n.z)>=6),'around the end of the wall');
 assert.ok(path.every(n=>!(n.x===3&&Math.abs(n.z)<=5)));
 blocks.set('3,64,0','minecraft:oak_door');blocks.set('3,65,0','minecraft:oak_door');
 path=findPath(typeAt,{x:0.5,y:64,z:0.5},n=>n.x===6&&n.z===0,{toward:{x:6,y:64,z:0}});
 assert.ok(path.some(n=>n.x===3&&n.z===0),'through the wooden door');assert.equal(path.length,7);
 blocks.set('3,64,0','minecraft:iron_door');blocks.set('3,65,0','minecraft:iron_door');
 assert.ok(!findPath(typeAt,{x:0.5,y:64,z:0.5},n=>n.x===6&&n.z===0).some(n=>n.x===3&&n.z===0));
 // A one-block step up and back down.
 const b2=new Map(),t2=(x,y,z)=>b2.get(`${x},${y},${z}`)??(y<64?'minecraft:stone':'minecraft:air');
 for(let z=-20;z<=20;z++)b2.set(`2,64,${z}`,'minecraft:dirt');
 path=findPath(t2,{x:0.5,y:64,z:0.5},n=>n.x===4&&n.z===0);assert.ok(path.some(n=>n.x===2&&n.y===65));
 // A two-block wall cannot be climbed: no route within the area.
 for(let z=-20;z<=20;z++)b2.set(`2,65,${z}`,'minecraft:dirt');
 assert.equal(findPath(t2,{x:0.5,y:64,z:0.5},n=>n.x===4&&n.z===0,{radius:8}),undefined);
 // Lava floors are never stepped on.
 const b3=new Map(),t3=(x,y,z)=>b3.get(`${x},${y},${z}`)??(y<64?'minecraft:stone':'minecraft:air');
 for(let z=-1;z<=1;z++)b3.set(`1,63,${z}`,'minecraft:lava');
 path=findPath(t3,{x:0.5,y:64,z:0.5},n=>n.x===2&&n.z===0);assert.ok(path.every(n=>!(n.x===1&&Math.abs(n.z)<=1)));
 assert.equal(passable('minecraft:short_grass'),true);assert.equal(standable('minecraft:oak_fence'),false);assert.equal(standable('minecraft:water'),false);
 // Incremental: a budget of 1 node per step still finishes.
 const s=createPathSearch(typeAt,{x:0.5,y:64,z:0.5},n=>n.x===0&&n.z===4);let steps=0;while(s.step(1)==='searching')steps++;assert.equal(s.state,'found');assert.ok(steps>=4);
 const route={path:[{x:0,y:64,z:0},{x:1,y:64,z:0},{x:2,y:65,z:0}],i:0};
 assert.deepEqual(routeStep(route,{x:.5,y:64,z:.5}),{dx:1,dz:0,up:false});
 assert.equal(routeStep(route,{x:1.5,y:64,z:.5}).up,true);
});

test('a villager plans a route around the house walls, walks it and rebuilds, paying 1 village stock per block',()=>{
 const damage=[{x:6,y:64,z:0,type:'minecraft:oak_planks'},{x:6,y:65,z:0,type:'minecraft:glass'},{x:-5,y:64,z:3,type:'minecraft:cobblestone'}];
 const f=fixture({goods:10,damage});
 // A long wall between the worker and the eastern damage.
 wallX(f,3,-6,6);
 const worker=f.villager(0,0),baby=f.villager(1,1,{baby:true});
 f.sys.track(f.town);f.run(10);
 assert.ok(f.messages.some(m=>m.includes('再建を始めました')&&m.includes('残り3箇所')));
 f.run(2400);
 assert.deepEqual(baby.location,{x:1,y:64,z:1},'babies do not work');
 assert.equal(f.blocks.get('6,64,0'),'minecraft:oak_planks');assert.equal(f.blocks.get('6,65,0'),'minecraft:glass');assert.equal(f.blocks.get('-5,64,3'),'minecraft:cobblestone');
 assert.equal(f.ledger().goods,7);assert.deepEqual(f.ledger().warDamage,[]);assert.equal(f.ledger().warRebuilt,3);
 assert.ok(f.messages.some(m=>m.includes('再建を終えました（3箇所・備蓄-3）')));
 assert.ok(worker.location.x>3,'went around to the east side');
});

test('an enclosed spot is tried by the next villagers, then left for later; filled and unloaded spots are not overwritten',()=>{
 const damage=[{x:10,y:64,z:10,type:'minecraft:oak_planks'},{x:3,y:64,z:0,type:'minecraft:oak_planks'},{x:2,y:64,z:0,type:'minecraft:oak_planks'},{x:40,y:64,z:0,type:'minecraft:oak_planks'}];
 const f=fixture({damage});const a=f.villager(1,0),b=f.villager(-1,0);
 // A sealed 2-high box around (10,10) — no way in.
 for(let x=7;x<=13;x++)for(let z=7;z<=13;z++)if(x===7||x===13||z===7||z===13)for(let y=64;y<67;y++)f.blocks.set(`${x},${y},${z}`,'minecraft:stone_bricks');
 f.blocks.set('3,64,0','minecraft:dirt');f.unloaded.add('40,64,0');
 f.sys.track(f.town);f.run(10+REBUILD_WORK-10);assert.equal(f.blocks.get('2,64,0'),undefined,'still working');
 f.run(1200);
 assert.equal(f.blocks.get('2,64,0'),'minecraft:oak_planks');assert.equal(f.blocks.get('3,64,0'),'minecraft:dirt');
 assert.equal(f.blocks.get('10,64,10'),undefined,'unreachable');
 assert.deepEqual(f.ledger().warDamage.map(x=>x.x).sort((p,q)=>p-q),[10,40],'filled spot leaves the list; enclosed and unloaded stay');
 assert.equal(f.ledger().goods,19);
 assert.ok(a.location.x<7&&b.location.x<7,'nobody got inside the box');
});

test('no stock or a running battle pauses the rebuilding',()=>{
 const f=fixture({goods:0,damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}]});f.villager(1,0);
 f.sys.track(f.town);f.run(300);assert.equal(f.blocks.get('2,64,0'),undefined);assert.ok(f.messages.some(m=>m.includes('休止')));
 const g=fixture({damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}]});g.villager(1,0);g.setBusy(true);
 g.sys.track(g.town);g.run(300);assert.equal(g.blocks.get('2,64,0'),undefined);g.setBusy(false);g.run(300);assert.equal(g.blocks.get('2,64,0'),'minecraft:oak_planks');
});

test('planning a newcomer: a free bed and a free workstation, else a village role; no free bed means waiting',()=>{
 const beds=[{x:4,y:64,z:4},{x:5,y:64,z:4},{x:-8,y:64,z:2},{x:-8,y:64,z:3}];
 const works=[{x:3,y:64,z:5,id:'minecraft:composter'},{x:-6,y:64,z:2,id:'minecraft:lectern'},{x:9,y:64,z:9,id:'minecraft:dirt'}];
 const v=n=>({getComponent:c=>c==='minecraft:variant'?{value:n}:undefined});
 let p=planNewcomer({beds,works,villagers:[v(1)],bell:{x:0,y:64,z:0}});
 assert.deepEqual(p.bed,{x:4,y:64,z:4});assert.equal(p.job.event,'librarian');assert.equal(p.job.variant,5);assert.deepEqual(p.job.at,{x:-6,y:64,z:2});
 p=planNewcomer({beds,works,villagers:[v(1)],reserved:new Set(['5,64,4']),pendingJobs:[5],bell:{x:0,y:64,z:0}});
 assert.deepEqual(p.bed,{x:-8,y:64,z:2},'the other bed (both halves of the first are taken)');assert.equal(p.job.role,'guard');assert.equal(p.job.name,'守り手');
 p=planNewcomer({beds,works:[],villagers:[v(0)],roleOf:()=>'guard',bell:{x:0,y:64,z:0}});
 assert.equal(p.job.role,'guard','one guard so far');
 p=planNewcomer({beds,works:[],villagers:[v(0)],roleOf:()=>undefined,bell:{x:0,y:64,z:0}});assert.equal(p.job.role,'guard');
 const guards=[{r:'guard'},{r:'guard'}];p=planNewcomer({beds:[...beds,{x:20,y:64,z:0},{x:21,y:64,z:0}],works:[],villagers:guards,roleOf:x=>x.r,bell:{x:0,y:64,z:0}});assert.equal(p.job.role,'healer');
 assert.equal(planNewcomer({beds,works,villagers:[v(0),v(0)],bell:{x:0,y:64,z:0}}).reason,'beds');
 assert.equal(planNewcomer({beds:[],works,villagers:[],bell:{x:0,y:64,z:0}}).reason,'beds');
});

test('newcomers replace the fallen after rebuilding, get a profession at a free workstation, then walk to their own bed',()=>{
 const homes={beds:[{x:-6,y:64,z:6},{x:-6,y:64,z:7},{x:8,y:64,z:-8},{x:9,y:64,z:-8},{x:12,y:64,z:12},{x:12,y:64,z:13}],works:[{x:-4,y:64,z:-6,id:'minecraft:composter'}]};
 const f=fixture({goods:30,damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}],newcomers:2,homes});f.villager(1,0,{variant:7});
 f.sys.track(f.town);f.run(20);assert.equal(f.spawned.length,0,'rebuilding first');
 for(let i=0;i<600&&!f.spawned.length;i++)f.run(1);assert.equal(f.blocks.get('2,64,0'),'minecraft:oak_planks');
 assert.equal(f.spawned.length,1);assert.equal(f.ledger().warNewcomers,1);assert.equal(f.ledger().warArrived,1);assert.equal(f.ledger().goods,30-1-NEWCOMER_COST);
 assert.ok(f.messages.some(m=>m.includes('新しい住民（農民）が村にやって来ました。ベッドと作業場を用意しました（あと1人')));
 const e=f.spawned[0];
 f.run(12);assert.equal(e.variant,1,'became a farmer');assert.ok(e.events.includes('minecraft:become_farmer'));
 const bed=e.getDynamicProperty('hakkai:home_bed');assert.ok(['-6,64,6','8,64,-8','12,64,12'].includes(bed));
 let nearWork=false;for(let i=0;i<800;i++){f.run(1);if(Math.hypot(e.location.x+3.5,e.location.z+5.5)<3)nearWork=true;}
 assert.ok(nearWork,'visited the composter');
 const [bx,,bz]=bed.split(',').map(Number);assert.ok(Math.hypot(e.location.x-bx-.5,e.location.z-bz-.5)<2.5,'arrived at its bed');
 f.setDay(false);f.run(NEWCOMER_INTERVAL+20);assert.equal(f.spawned.length,1,'not at night');
 f.setDay(true);f.run(20);assert.equal(f.spawned.length,2);assert.equal(f.ledger().warNewcomers,0);
 const second=f.spawned[1];assert.notEqual(second.getDynamicProperty('hakkai:home_bed'),bed,'a different bed');
 assert.equal(f.roles.get(second.id),'guard','no free workstation: a village role');
 assert.ok(f.messages.some(m=>m.includes('新しい住民（守り手）')&&m.includes('ベッドを用意')));
 f.run(NEWCOMER_INTERVAL*2);assert.equal(f.spawned.length,2);
 assert.equal(readRebuild({warNewcomers:99}).newcomers,NEWCOMER_MAX);
});

test('newcomers need a free bed and village stock; unknown sites wait; a failed arrival refunds the ledger',()=>{
 const f=fixture({goods:20,newcomers:1,homes:{beds:[{x:3,y:64,z:3},{x:4,y:64,z:3}],works:[]}});f.villager(0,0);
 f.sys.track(f.town);f.run(30);assert.equal(f.spawned.length,0);assert.ok(f.messages.some(m=>m.includes('空いているベッドが無い')));assert.equal(f.ledger().goods,20);
 const u=fixture({goods:20,newcomers:1});u.sys.track(u.town);u.run(30);assert.equal(u.spawned.length,0,'sites not scanned yet');assert.equal(u.messages.length,0);
 const p=fixture({goods:NEWCOMER_COST-1,newcomers:1,homes:{beds:[{x:3,y:64,z:3},{x:4,y:64,z:3}],works:[]}});p.sys.track(p.town);p.run(30);
 assert.equal(p.spawned.length,0);assert.ok(p.messages.some(m=>m.includes('迎えられません')));
 const g=fixture({goods:10,newcomers:1});let ledger=g.ledger();
 const sys=createVillageResettle({now:(()=>{let t=0;return ()=>t+=1;})(),record:()=>JSON.parse(JSON.stringify(ledger)),save:(_t,v)=>{ledger=JSON.parse(JSON.stringify(v));},resolve:id=>({id}),citizens:()=>[],walk:()=>true,spawnNewcomer:()=>undefined,homes:()=>({beds:[{x:1,y:64,z:1},{x:2,y:64,z:1}],works:[]})});
 sys.track(g.town);for(let i=0;i<40;i++)sys.tick();
 assert.equal(ledger.goods,10);assert.equal(ledger.warNewcomers,1);
});

test('kingdom migrants arrive after war newcomers, as new villagers, and follow the kingdom policy role',()=>{
 const homes={beds:[{x:3,y:64,z:3},{x:4,y:64,z:3},{x:6,y:64,z:3},{x:7,y:64,z:3}],works:[]};
 const f=fixture({goods:30,homes});f.villager(0,0);
 const raw=f.ledger();raw.kingdomMigrants=1;
 f.sys.track(f.town);f.run(30);
 assert.equal(f.spawned.length,1);assert.equal(f.ledger().kingdomMigrants,0);assert.equal(f.ledger().kingdomArrived,1);assert.equal(f.ledger().goods,30-NEWCOMER_COST);
 assert.ok(f.messages.some(m=>m.includes('国の呼びかけで移住して来ました')));
 assert.equal(readRebuild({kingdomMigrants:9}).migrants,2);assert.equal(readRebuild({kingdomMigrants:'x'}).migrants,0);
 // Policy preference overrides the default guard-first order; builder is never forced.
 const beds=[{x:1,y:64,z:1},{x:2,y:64,z:1}];
 assert.equal(planNewcomer({beds,works:[],villagers:[],bell:{x:0,y:64,z:0},prefer:'artisan'}).job.role,'artisan');
 assert.equal(planNewcomer({beds,works:[],villagers:[],bell:{x:0,y:64,z:0},prefer:'builder'}).job.role,'guard');
 assert.equal(planNewcomer({beds,works:[{x:5,y:64,z:5,id:'minecraft:lectern'}],villagers:[],bell:{x:0,y:64,z:0},prefer:'guard'}).job.variant,5,'a free workstation still comes first');
});

test('villagers working on kingdom construction are not taken for rebuilding, and rebuild workers are reported as claimed',()=>{
 const f=fixture({goods:20,damage:[{x:2,y:64,z:0,type:'minecraft:oak_planks'}]});
 const a=f.villager(1,0),b=f.villager(1,1);
 const sys=createVillageResettle({now:(()=>{let t=0;return ()=>++t;})(),record:()=>JSON.parse(JSON.stringify(f.ledger())),save:()=>{},resolve:id=>({id}),citizens:()=>[a,b],walk:()=>true,claimed:()=>new Set([a.id])});
 sys.track(f.town);for(let i=0;i<30;i++)sys.tick();
 const claimed=sys.claimed();assert.ok(!claimed.has(a.id));assert.ok(claimed.has(b.id));
});
