// Villagers rebuild their village after a raid, and newcomers move in.
//
// Rebuilding: the village-war ledger keeps up to 48 direct-strike positions
// (`warDamage`, whitelisted building blocks). Once no battle is running in
// that village, one adult villager plans a walking route over the block grid
// (village_path.js: steps up, drops, wooden doors, around walls), walks it,
// works for two seconds and puts the recorded block back, paying 1 from the
// shared village stock per block. Unreachable spots are tried by the next
// nearest villagers, then retried later. Occupied or unloaded spots wait; a
// spot someone filled with another block leaves the list. Never overwritten.
//
// Newcomers: every villager the raiders killed adds one to `warNewcomers`
// (max 6). After rebuilding, in daytime, a brand-new villager arrives from
// the edge of the village every minute, paying 4 from the village stock. It
// is given a free bed (needs more beds than villagers, like births) and a
// job: a free vanilla workstation of the village (its profession is set and
// it walks to the workstation, then to its bed) or, with none free, a village
// role (守り手/手当て係/物資係, or the kingdom policy's preference).
// Kingdom migrants (`kingdomMigrants`, kingdom_state.js) arrive the same way
// after war newcomers. Newcomers are new individuals: names, trades and items
// of the fallen are not restored.
//
// The ledger is written before the world (a crash can lose a block or a
// newcomer, never duplicate one). Not transactional.
import {createPathSearch,routeStep} from './village_path.js';
import {JOBS} from './villager_jobs.js';

export const REBUILD_COST=1,NEWCOMER_COST=4,NEWCOMER_INTERVAL=1200,NEWCOMER_MAX=6;
export const REBUILD_WORK=40,REBUILD_REACH=2.6,STUCK_TICKS=200,SKIP_TICKS=1200,WALK_TICKS=2400,VILLAGE_CAP=32;
export const SEARCH_BUDGET=250,SEARCH_NODES=1500,WORKER_TRIES=3;
// Vanilla workstation -> [become_ event suffix, variant, name].
export const WORKSTATION_JOBS={
 'minecraft:composter':['farmer',1,'農民'],'minecraft:barrel':['fisherman',2,'釣り人'],'minecraft:loom':['sheperd',3,'羊飼い'],
 'minecraft:fletching_table':['fletcher',4,'矢師'],'minecraft:lectern':['librarian',5,'司書'],'minecraft:cartography_table':['cartographer',6,'製図家'],
 'minecraft:brewing_stand':['cleric',7,'聖職者'],'minecraft:blast_furnace':['armorer',8,'防具鍛冶'],'minecraft:grindstone':['weaponsmith',9,'武器鍛冶'],
 'minecraft:smithing_table':['toolsmith',10,'道具鍛冶'],'minecraft:smoker':['butcher',11,'肉屋'],'minecraft:cauldron':['leatherworker',12,'革細工師'],
 'minecraft:stonecutter_block':['mason',13,'石工']
};
const HOME_BED='hakkai:home_bed',NEWCOMER='hakkai:newcomer',NEWCOMER_JOB='hakkai:newcomer_job';
const key=p=>`${p.x},${p.y},${p.z}`;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adult=e=>{try{return !e.getComponent?.('minecraft:is_baby');}catch{return true;}};
const variantOf=e=>{try{return e.getComponent?.('minecraft:variant')?.value;}catch{return undefined;}};

export function readRebuild(data){
 const damage=Array.isArray(data?.warDamage)?data.warDamage.filter(x=>x&&typeof x.type==='string'&&['x','y','z'].every(k=>Number.isSafeInteger(x[k]))):[];
 const newcomers=Number.isSafeInteger(data?.warNewcomers)?Math.max(0,Math.min(NEWCOMER_MAX,data.warNewcomers)):0;
 const goods=Number.isFinite(data?.goods)?Math.max(0,Math.floor(data.goods)):0;
 const migrants=Number.isSafeInteger(data?.kingdomMigrants)?Math.max(0,Math.min(2,data.kingdomMigrants)):0;
 return {damage,newcomers,migrants,goods,rebuilt:Number.isSafeInteger(data?.warRebuilt)?data.warRebuilt:0,arrived:Number.isSafeInteger(data?.warArrived)?data.warArrived:0};
}

// Choose a newcomer's bed and job from the village's scanned sites.
// beds: bed block cells (two per bed); works: [{x,y,z,id}] workstations;
// villagers: loaded citizens; reserved: bed keys already promised;
// pendingJobs: variants promised to walking newcomers.
export function planNewcomer({beds=[],works=[],villagers=[],reserved=new Set(),pendingJobs=[],bell,professionOf=variantOf,roleOf=()=>undefined,prefer}){
 const capacity=Math.ceil(beds.length/2);
 if(villagers.length>=capacity)return {reason:'beds'};
 const taken=[...reserved].map(k=>k.split(',').map(Number));
 const near=(b,[x,y,z])=>Math.abs(b.x-x)+Math.abs(b.y-y)+Math.abs(b.z-z)<=1;
 const free=beds.filter(b=>!taken.some(t=>near(b,t))).sort((a,b)=>flat(a,bell)-flat(b,bell));
 const bed=free[0];if(!bed)return {reason:'beds'};
 const holders=new Map();for(const v of villagers){const n=professionOf(v);if(Number.isInteger(n))holders.set(n,(holders.get(n)??0)+1);}
 for(const n of pendingJobs)holders.set(n,(holders.get(n)??0)+1);
 const sites=new Map();for(const w of works)if(WORKSTATION_JOBS[w.id])(sites.get(w.id)??sites.set(w.id,[]).get(w.id)).push(w);
 let job;
 for(const [id,list] of sites){
  const [event,variant,name]=WORKSTATION_JOBS[id];if(list.length<=(holders.get(variant)??0))continue;
  const at=list.slice().sort((a,b)=>flat(a,bed)-flat(b,bed))[0];
  if(!job||flat(at,bed)<flat(job.at,bed))job={event,variant,name,at:{x:at.x,y:at.y,z:at.z}};
 }
 if(!job){
  const roles=new Map();for(const v of villagers){const r=roleOf(v);if(r)roles.set(r,(roles.get(r)??0)+1);}
  const role=JOBS[prefer]&&prefer!=='builder'?prefer:(roles.get('guard')??0)<2?'guard':(roles.get('healer')??0)<1?'healer':'artisan';
  job={role,name:JOBS[role]};
 }
 return {bed:{x:bed.x,y:bed.y,z:bed.z},job};
}

// record(t)/save(t,data): village ledger. citizens(t): loaded villagers near
// the bell. walk(e,dx,dz,up): one walking push (up: hop a block). busy(t): a
// battle runs there. spawnNewcomer(t): a new villager at the village edge.
// homes(t): {beds,works} scanned sites, or undefined while unknown.
// settle(e,role): give a village role. roleOf(e): its village role.
export function createVillageResettle({now,record,save,resolve,citizens,walk,busy=()=>false,tell=()=>{},spawnNewcomer=()=>undefined,daytime=()=>true,report=()=>{},
 homes=()=>undefined,settle=()=>false,roleOf=()=>undefined,professionOf=variantOf,typeAt,preferRole=()=>undefined,claimed=()=>new Set()}){
 const towns=new Map();
 const blockType=typeAt??((d,x,y,z)=>{const p={x,y,z};if(!d.isChunkLoaded(p))return undefined;return d.getBlock(p)?.typeId;});
 function track(t){if(!t?.key||!t.d||!t.l)return;const s=towns.get(t.key);if(s){s.t=t;s.seen=now();return;}if(towns.size>=8)return;towns.set(t.key,{t,seen:now(),skip:new Map(),rebuilt:0,walkers:new Map(),lastNewcomer:-Infinity});}
 const loaded=(d,p)=>{try{return d.isChunkLoaded(p);}catch{return false;}};
 const isAir=(d,p)=>{try{const b=d.getBlock(p);return b?.typeId==='minecraft:air'||b?.isAir===true;}catch{return false;}};
 const occupied=(d,p)=>{try{const c={x:p.x+.5,y:p.y+.5,z:p.z+.5};return d.getEntities({location:c,maxDistance:1.1}).some(e=>e.isValid&&e.typeId!=='minecraft:item'&&e.typeId!=='minecraft:xp_orb');}catch{return true;}};
 function open(s,list,t){const d=s.t.d;return list.filter(x=>(s.skip.get(key(x))??0)<=t&&loaded(d,x)&&isAir(d,x));}
 const search=(d,from,goal,toward)=>createPathSearch((x,y,z)=>blockType(d,x,y,z),from,goal,{maxNodes:SEARCH_NODES,radius:48,toward});
 // Standing spots beside a damaged block, never in its own cell.
 const besideGoal=target=>n=>flat({x:n.x+.5,z:n.z+.5},{x:target.x+.5,z:target.z+.5})<=2.2&&Math.abs(n.y-target.y)<=2&&!(n.x===target.x&&n.z===target.z&&(n.y===target.y||n.y+1===target.y));
 const nearGoal=(at,r)=>n=>flat({x:n.x+.5,z:n.z+.5},{x:at.x+.5,z:at.z+.5})<=r&&Math.abs(n.y-at.y)<=2;
 // Advance a route search; returns 'searching' | 'found' | 'none'.
 function advance(m){if(!m.search)return m.route?'found':'none';const st=m.search.step(SEARCH_BUDGET);if(st==='found'){m.route={path:m.search.path,i:0};m.search=undefined;}else if(st==='none')m.search=undefined;return st;}
 function push(e,route){const dir=routeStep(route,e.location);if(!dir)return false;try{walk(e,dir.dx,dir.dz,dir.up);}catch{}return true;}

 function candidates(s,target){
  const busyIds=new Set([...s.walkers.keys(),...claimed()]);
  return (citizens(s.t)??[]).filter(e=>e?.isValid&&adult(e)&&!busyIds.has(e.id)).sort((a,b)=>flat(a.location,target)-flat(b.location,target)).slice(0,WORKER_TRIES);
 }
 function place(s,target){
  const tt=s.t,d=tt.d,data=record(tt),r=readRebuild(data);
  const i=r.damage.findIndex(x=>x.x===target.x&&x.y===target.y&&x.z===target.z&&x.type===target.type);
  if(i<0)return 'gone';if(r.goods<REBUILD_COST)return 'poor';
  if(!loaded(d,target)||!isAir(d,target))return 'changed';
  if(occupied(d,target))return 'occupied';
  const list=data.warDamage.filter(x=>!(x&&x.x===target.x&&x.y===target.y&&x.z===target.z));
  const next={...data,goods:r.goods-REBUILD_COST,warDamage:list,warRebuilt:r.rebuilt+1};
  save(tt,next);
  try{d.getBlock(target).setPermutation(resolve(target.type));if(d.getBlock(target)?.typeId!==target.type)throw Error('rebuild not confirmed');}
  catch(err){try{if(JSON.stringify(record(tt))===JSON.stringify(next))save(tt,data);}catch{}report('村人の再建',err);return 'failed';}
  try{d.spawnParticle('minecraft:villager_happy',{x:target.x+.5,y:target.y+1,z:target.z+.5});}catch{}
  try{d.playSound(/wool/.test(target.type)?'dig.cloth':/glass/.test(target.type)?'dig.glass':/plank|log|wood/.test(target.type)?'dig.wood':'dig.stone',target,{volume:.8});}catch{}
  return 'placed';
 }
 function startWorker(s,target,t,tried){
  const entity=candidates(s,target).find(e=>!tried.has(e.id));if(!entity)return undefined;
  tried.add(entity.id);
  return {entity,target,tried,since:t,repaths:0,search:search(s.t.d,entity.location,besideGoal(target),target),best:flat(entity.location,{x:target.x+.5,z:target.z+.5}),progress:0};
 }
 function rebuildStep(s,list,t){
  const tt=s.t,r=readRebuild(record(tt));
  if(r.goods<REBUILD_COST){if(!s.poor){s.poor=true;tell(tt,`§e村の備蓄が足りず、村人の再建を休止中（1箇所に備蓄${REBUILD_COST}）`);}s.worker=undefined;return;}
  s.poor=false;
  let w=s.worker;
  if(w&&(!w.entity?.isValid||!list.some(x=>key(x)===key(w.target)&&x.type===w.target.type)))w=s.worker=undefined;
  if(!w){
   const sorted=list.slice().sort((a,b)=>flat(a,tt.l)-flat(b,tt.l));
   w=s.worker=startWorker(s,sorted[0],t,new Set());if(!w)return;
   if(!s.started){s.started=true;s.rebuilt=0;tell(tt,`§a村人が戦争で壊れた建物の再建を始めました（残り${list.length}箇所・1箇所に備蓄${REBUILD_COST}）`);}
  }
  const c={x:w.target.x+.5,y:w.target.y,z:w.target.z+.5},n=flat(w.entity.location,c);
  const there=n<=REBUILD_REACH&&Math.abs(w.entity.location.y-w.target.y)<=3;
  if(!there){
   w.workAt=undefined;
   if(w.search){
    const st=advance(w);
    if(st==='none'){
     // Unreachable for this villager: the next nearest one tries.
     const next=startWorker(s,w.target,t,w.tried);
     if(next){s.worker=next;return;}
     s.skip.set(key(w.target),t+SKIP_TICKS);s.worker=undefined;
    }
    if(st!=='found'){w.since=t;return;}
   }
   if(!w.route){s.skip.set(key(w.target),t+SKIP_TICKS);s.worker=undefined;return;}
   if(w.route.i>w.progress||n<w.best-.5){w.progress=w.route.i;w.best=Math.min(w.best,n);w.since=t;}
   else if(t-w.since>STUCK_TICKS){
    // Pushed off the route (a door closed, a mob in the way): plan once more.
    if(w.repaths<1){w.repaths++;w.route=undefined;w.progress=0;w.since=t;w.search=search(tt.d,w.entity.location,besideGoal(w.target),w.target);}
    else{s.skip.set(key(w.target),t+SKIP_TICKS);s.worker=undefined;}
   }
   return;
  }
  if(w.workAt===undefined){w.workAt=t+REBUILD_WORK;return;}
  try{tt.d.spawnParticle('minecraft:basic_smoke_particle',{x:c.x,y:w.target.y+.6,z:c.z});}catch{}
  if(t<w.workAt)return;
  const res=place(s,w.target);
  if(res==='placed')s.rebuilt++;
  else if(res==='occupied'){s.skip.set(key(w.target),t+100);}
  else if(res!=='poor')s.skip.set(key(w.target),t+SKIP_TICKS);
  s.worker=undefined;
 }

 // ---------- newcomers ----------
 function reservedBeds(s,people){
  const out=new Set();for(const n of s.walkers.values())if(n.bed)out.add(key(n.bed));
  for(const e of people){try{const v=e.getDynamicProperty?.(HOME_BED);if(typeof v==='string'&&/^-?\d+,-?\d+,-?\d+$/.test(v))out.add(v);}catch{}}
  return out;
 }
 function newcomerStep(s,t){
  const tt=s.t,data=record(tt),r=readRebuild(data);
  const total=r.newcomers+r.migrants;
  if(!total||t-s.lastNewcomer<NEWCOMER_INTERVAL||!daytime())return;
  const people=citizens(tt)??[];
  if(people.length>=VILLAGE_CAP)return;
  const site=homes(tt);if(!site)return;
  const plan=planNewcomer({beds:site.beds??[],works:site.works??[],villagers:people,reserved:reservedBeds(s,people),pendingJobs:[...s.walkers.values()].map(n=>n.job?.variant).filter(Number.isInteger),bell:tt.l,professionOf,roleOf,prefer:preferRole(tt)});
  if(!plan.bed){if(!s.noBed){s.noBed=true;tell(tt,'§e空いているベッドが無いため、新しい住民は村の外で待っています（ベッドを置くと来ます）');}return;}
  s.noBed=false;
  if(r.goods<NEWCOMER_COST){if(!s.poorNew){s.poorNew=true;tell(tt,`§e村の備蓄が足りず、新しい住民を迎えられません（1人に備蓄${NEWCOMER_COST}）`);}return;}
  s.poorNew=false;s.lastNewcomer=t;
  // War newcomers first, then kingdom migrants.
  const war=r.newcomers>0;
  const next={...data,goods:r.goods-NEWCOMER_COST,...(war?{warNewcomers:r.newcomers-1,warArrived:r.arrived+1}:{kingdomMigrants:r.migrants-1,kingdomArrived:(Number.isSafeInteger(data.kingdomArrived)?data.kingdomArrived:0)+1})};
  save(tt,next);
  let e;try{e=spawnNewcomer(tt);}catch(err){report('新しい住民',err);e=undefined;}
  if(!e?.isValid){try{if(JSON.stringify(record(tt))===JSON.stringify(next))save(tt,data);}catch{}s.lastNewcomer=t-NEWCOMER_INTERVAL+200;return;}
  const job=plan.job;
  try{e.setDynamicProperty?.(NEWCOMER,1);e.setDynamicProperty?.(HOME_BED,key(plan.bed));e.setDynamicProperty?.(NEWCOMER_JOB,job.role??job.event);}catch{}
  if(job.role)try{if(!settle(e,job.role))report('新しい住民',Error('village role not assigned'));}catch(err){report('新しい住民',err);}
  const legs=[...(job.at?[{at:job.at,r:2}]:[]),{at:plan.bed,r:1.8}];
  s.walkers.set(e.id,{entity:e,bed:plan.bed,job,legs,until:t+WALK_TICKS,tries:0});
  const place=job.at?`ベッドと作業場`:`ベッド`;
  tell(tt,`§a新しい住民（${job.name}）が${war?'村にやって来ました':'国の呼びかけで移住して来ました'}。${place}を用意しました（${total-1?`あと${total-1}人・`:''}備蓄-${NEWCOMER_COST}）`);
 }
 // Every 10 ticks: set the promised profession and plan the next leg.
 function walkerStep(s,n,t){
  const e=n.entity;
  if(n.job.variant!==undefined&&n.tries<5&&professionOf(e)!==n.job.variant){n.tries++;try{e.triggerEvent('minecraft:become_'+n.job.event);}catch{}}
  const leg=n.legs[0];if(!leg)return 'done';
  if(flat(e.location,{x:leg.at.x+.5,z:leg.at.z+.5})<=leg.r+.4&&Math.abs(e.location.y-leg.at.y)<=2){n.legs.shift();n.route=undefined;n.search=undefined;n.searches=0;return n.legs.length?'walking':'done';}
  // A finished route that fell short (pushed aside) is planned again, at most 3 times a leg.
  if(n.route&&n.route.i>=n.route.path.length)n.route=undefined;
  if(!n.route&&!n.search){if((n.searches=(n.searches??0)+1)>3){n.legs.shift();n.searches=0;return n.legs.length?'walking':'done';}n.search=search(s.t.d,e.location,nearGoal(leg.at,leg.r),leg.at);}
  if(n.search&&advance(n)==='none'){n.legs.shift();n.searches=0;}
  return 'walking';
 }
 function tick(){
  const t=now();
  for(const [k,s] of towns){
   try{
    const tt=s.t;
    if(!loaded(tt.d,tt.l)){if(t-s.seen>600)towns.delete(k);continue;}
    s.seen=t;
    if(busy(tt)){s.worker=undefined;continue;}
    // Walking pushes every other tick along the planned routes.
    if(t%2===0){
     const w=s.worker;
     if(w?.entity?.isValid&&w.workAt===undefined&&w.route){const n=flat(w.entity.location,{x:w.target.x+.5,z:w.target.z+.5});if(n>REBUILD_REACH*.8)push(w.entity,w.route);}
     for(const [id,n] of s.walkers){const e=n.entity;if(!e?.isValid||t>n.until){s.walkers.delete(id);continue;}if(n.route)push(e,n.route);}
    }
    if(t%10)continue;
    for(const [id,n] of s.walkers)if(n.entity?.isValid&&walkerStep(s,n,t)==='done'&&!(n.job.variant!==undefined&&professionOf(n.entity)!==n.job.variant&&n.tries<5))s.walkers.delete(id);
    let r=readRebuild(record(tt));
    // A spot someone already filled is no longer damage (as village_war's
    // pruneDamage): drop it from the ledger instead of overwriting it.
    const filled=r.damage.filter(x=>loaded(tt.d,x)&&!isAir(tt.d,x));
    if(filled.length){const data=record(tt),gone=new Set(filled.map(key));save(tt,{...data,warDamage:(data.warDamage??[]).filter(x=>!(x&&gone.has(key(x))))});r=readRebuild(record(tt));}
    const list=open(s,r.damage,t);
    if(list.length){rebuildStep(s,list,t);continue;}
    s.worker=undefined;
    if(s.started){s.started=false;if(s.rebuilt)tell(tt,`§a村人が再建を終えました（${s.rebuilt}箇所・備蓄-${s.rebuilt*REBUILD_COST}）`);s.rebuilt=0;}
    newcomerStep(s,t);
    if(!r.damage.length&&!r.newcomers&&!r.migrants&&!s.walkers.size&&t-s.lastNewcomer>NEWCOMER_INTERVAL)towns.delete(k);
   }catch(err){report('村の再建',err);}
  }
 }
 function status(t){const s=towns.get(t?.key);if(!s)return undefined;return {working:!!s.worker,rebuilt:s.rebuilt,poor:!!s.poor,walkers:s.walkers.size,route:s.worker?.route?.path.length};}
 const claimedIds=()=>{const out=new Set();for(const s of towns.values()){if(s.worker?.entity)out.add(s.worker.entity.id);for(const id of s.walkers.keys())out.add(id);}return out;};
 return {track,tick,status,towns,claimed:claimedIds};
}
