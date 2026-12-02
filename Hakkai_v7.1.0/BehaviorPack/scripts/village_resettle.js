// Villagers rebuild their village after a raid, and newcomers move in.
//
// Rebuilding: the village-war ledger keeps up to 48 direct-strike positions
// (`warDamage`, whitelisted building blocks). Once no battle is running in
// that village, one adult villager walks to the nearest open position, works
// for two seconds and puts the recorded block back, paying 1 from the shared
// village stock per block. Occupied, unloaded or unreachable positions are
// skipped (and retried later); nothing is ever overwritten.
//
// Newcomers: every villager the raiders killed adds one to `warNewcomers`
// (max 6). After rebuilding, in daytime, a brand-new villager arrives from
// the edge of the village every minute, paying 4 from the village stock, and
// walks to the bell. Newcomers are new individuals: names, trades and items
// of the fallen are not restored.
//
// The ledger is written before the world (a crash can lose a block or a
// newcomer, never duplicate one). Not transactional.
export const REBUILD_COST=1,NEWCOMER_COST=4,NEWCOMER_INTERVAL=1200,NEWCOMER_MAX=6;
export const REBUILD_WORK=40,REBUILD_REACH=2.6,STUCK_TICKS=200,SKIP_TICKS=1200,WALK_TICKS=600,VILLAGE_CAP=32;
const key=p=>`${p.x},${p.y},${p.z}`;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adult=e=>{try{return !e.getComponent?.('minecraft:is_baby');}catch{return true;}};

export function readRebuild(data){
 const damage=Array.isArray(data?.warDamage)?data.warDamage.filter(x=>x&&typeof x.type==='string'&&['x','y','z'].every(k=>Number.isSafeInteger(x[k]))):[];
 const newcomers=Number.isSafeInteger(data?.warNewcomers)?Math.max(0,Math.min(NEWCOMER_MAX,data.warNewcomers)):0;
 const goods=Number.isFinite(data?.goods)?Math.max(0,Math.floor(data.goods)):0;
 return {damage,newcomers,goods,rebuilt:Number.isSafeInteger(data?.warRebuilt)?data.warRebuilt:0,arrived:Number.isSafeInteger(data?.warArrived)?data.warArrived:0};
}

// record(t)/save(t,data): village ledger. citizens(t): loaded villagers near
// the bell. walk(e,dx,dz): one walking push. busy(t): a battle runs there.
// spawnNewcomer(t): a new villager at the village edge, or undefined.
export function createVillageResettle({now,record,save,resolve,citizens,walk,busy=()=>false,tell=()=>{},spawnNewcomer=()=>undefined,daytime=()=>true,report=()=>{}}){
 const towns=new Map();
 function track(t){if(!t?.key||!t.d||!t.l)return;const s=towns.get(t.key);if(s){s.t=t;s.seen=now();return;}if(towns.size>=8)return;towns.set(t.key,{t,seen:now(),skip:new Map(),rebuilt:0,walkers:new Map(),lastNewcomer:-Infinity});}
 const loaded=(d,p)=>{try{return d.isChunkLoaded(p);}catch{return false;}};
 const isAir=(d,p)=>{try{const b=d.getBlock(p);return b?.typeId==='minecraft:air'||b?.isAir===true;}catch{return false;}};
 const occupied=(d,p)=>{try{const c={x:p.x+.5,y:p.y+.5,z:p.z+.5};return d.getEntities({location:c,maxDistance:1.1}).some(e=>e.isValid&&e.typeId!=='minecraft:item'&&e.typeId!=='minecraft:xp_orb');}catch{return true;}};
 function open(s,list,t){const d=s.t.d;return list.filter(x=>(s.skip.get(key(x))??0)<=t&&loaded(d,x)&&isAir(d,x));}
 function pickWorker(s,target){
  let best,bestD=Infinity;
  for(const e of citizens(s.t)??[]){if(!e?.isValid||!adult(e)||[...s.walkers.keys()].includes(e.id))continue;const n=flat(e.location,target);if(n<bestD){bestD=n;best=e;}}
  return best;
 }
 function place(s,target,t){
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
 function rebuildStep(s,list,t){
  const tt=s.t,r=readRebuild(record(tt));
  if(r.goods<REBUILD_COST){if(!s.poor){s.poor=true;tell(tt,`§e村の備蓄が足りず、村人の再建を休止中（1箇所に備蓄${REBUILD_COST}）`);}s.worker=undefined;return;}
  s.poor=false;
  let w=s.worker;
  if(w&&(!w.entity?.isValid||!list.some(x=>key(x)===key(w.target)&&x.type===w.target.type)))w=s.worker=undefined;
  if(!w){
   const anchor=w?.entity?.location??tt.l;const sorted=list.slice().sort((a,b)=>flat(a,anchor)-flat(b,anchor));
   const target=sorted[0],entity=pickWorker(s,target);if(!entity)return;
   w=s.worker={entity,target,since:t,best:flat(entity.location,{x:target.x+.5,z:target.z+.5})};
   if(!s.started){s.started=true;s.rebuilt=0;tell(tt,`§a村人が戦争で壊れた建物の再建を始めました（残り${list.length}箇所・1箇所に備蓄${REBUILD_COST}）`);}
  }
  const c={x:w.target.x+.5,y:w.target.y,z:w.target.z+.5},n=flat(w.entity.location,c);
  if(n>REBUILD_REACH||Math.abs(w.entity.location.y-w.target.y)>3){
   w.workAt=undefined;
   if(n<w.best-.5){w.best=n;w.since=t;}
   else if(t-w.since>STUCK_TICKS){s.skip.set(key(w.target),t+SKIP_TICKS);s.worker=undefined;}
   return;
  }
  if(w.workAt===undefined){w.workAt=t+REBUILD_WORK;return;}
  try{tt.d.spawnParticle('minecraft:basic_smoke_particle',{x:c.x,y:w.target.y+.6,z:c.z});}catch{}
  if(t<w.workAt)return;
  const res=place(s,w.target,t);
  if(res==='placed')s.rebuilt++;
  else if(res==='occupied'){s.skip.set(key(w.target),t+100);}
  else if(res!=='poor')s.skip.set(key(w.target),t+SKIP_TICKS);
  s.worker=undefined;
 }
 function newcomerStep(s,t){
  const tt=s.t,data=record(tt),r=readRebuild(data);
  if(!r.newcomers||t-s.lastNewcomer<NEWCOMER_INTERVAL||!daytime())return;
  if((citizens(tt)??[]).length>=VILLAGE_CAP)return;
  if(r.goods<NEWCOMER_COST){if(!s.poorNew){s.poorNew=true;tell(tt,`§e村の備蓄が足りず、新しい住民を迎えられません（1人に備蓄${NEWCOMER_COST}）`);}return;}
  s.poorNew=false;s.lastNewcomer=t;
  const next={...data,goods:r.goods-NEWCOMER_COST,warNewcomers:r.newcomers-1,warArrived:r.arrived+1};
  save(tt,next);
  let e;try{e=spawnNewcomer(tt);}catch(err){report('新しい住民',err);e=undefined;}
  if(!e?.isValid){try{if(JSON.stringify(record(tt))===JSON.stringify(next))save(tt,data);}catch{}s.lastNewcomer=t-NEWCOMER_INTERVAL+200;return;}
  s.walkers.set(e.id,{entity:e,until:t+WALK_TICKS});
  tell(tt,`§a新しい住民が村にやって来ました（${r.newcomers-1?`あと${r.newcomers-1}人・`:''}備蓄-${NEWCOMER_COST}）`);
 }
 function tick(){
  const t=now();
  for(const [k,s] of towns){
   try{
    const tt=s.t;
    if(!loaded(tt.d,tt.l)){if(t-s.seen>600)towns.delete(k);continue;}
    s.seen=t;
    if(busy(tt)){s.worker=undefined;continue;}
    // Walking pushes every other tick: the worker to its spot, newcomers to the bell.
    if(t%2===0){
     const w=s.worker;
     if(w?.entity?.isValid&&w.workAt===undefined){const dx=w.target.x+.5-w.entity.location.x,dz=w.target.z+.5-w.entity.location.z;if(Math.hypot(dx,dz)>REBUILD_REACH*.8)try{walk(w.entity,dx,dz);}catch{}}
     for(const [id,n] of s.walkers){const e=n.entity;if(!e?.isValid||t>n.until||flat(e.location,tt.l)<6){s.walkers.delete(id);continue;}try{walk(e,tt.l.x+.5-e.location.x,tt.l.z+.5-e.location.z);}catch{}}
    }
    if(t%10)continue;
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
    if(!r.damage.length&&!r.newcomers&&!s.walkers.size&&t-s.lastNewcomer>NEWCOMER_INTERVAL)towns.delete(k);
   }catch(err){report('村の再建',err);}
  }
 }
 function status(t){const s=towns.get(t?.key);if(!s)return undefined;return {working:!!s.worker,rebuilt:s.rebuilt,poor:!!s.poor,walkers:s.walkers.size};}
 return {track,tick,status,towns};
}
