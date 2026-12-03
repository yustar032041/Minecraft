// Overworld three-layer exploration (地上の三層探検) runtime.
//
// Candidates come from surface_frontier_plan.js. A site is prepared (height,
// seabed, lift pad), surveyed cell by cell, and only then built in small
// batches while its chunks are loaded. Anything not natural terrain in the
// plan stops the site and tries another position; nothing placed by players
// or by generated structures is replaced. Records and rewards are personal;
// clearing a site is shared and the first clear brings goods to the kingdom.
import {REGION,SKY_MIN,SKY_MAX,DEEP_Y,SEA_LEVEL,FRONTIER_KINDS,KIND_ORDER,RECORDS,SHIFTS,regionOf,regionCandidates,siteCode,cellAction,isWater,isNatural,sitePlan,FRONTIER_CHALLENGES,FRONTIER_FOES,boostAmp} from './surface_frontier_plan.js';

export const SITES_KEY='hakkai:surface_frontier_sites_v1';
export const PERSONAL_KEY='surface_frontier_v1';
export const FRONTIER_TAG='hakkai_frontier_enemy';
export const DISCOVER=144,SITE_LIMIT=160,BATTLE_TICKS=12000,EMPTY_TICKS=600;
export const REWARDS=Object.freeze({
 sky:Object.freeze([['hakkai:crystal_0',3],['minecraft:feather',8],['minecraft:phantom_membrane',2],['minecraft:emerald',6],['minecraft:iron_ingot',8]]),
 sea:Object.freeze([['hakkai:crystal_1',3],['minecraft:prismarine_crystals',8],['minecraft:nautilus_shell',1],['minecraft:emerald',6],['minecraft:copper_ingot',8]]),
 deep:Object.freeze([['hakkai:crystal_3',3],['minecraft:amethyst_shard',8],['minecraft:diamond',1],['minecraft:redstone',16],['minecraft:copper_ingot',12]])
});
export const MILESTONE=Object.freeze([['hakkai:crystal_7',1],['minecraft:diamond',2]]);
export const KINGDOM_BONUS=30;
const DIM='minecraft:overworld';
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const bkey=p=>`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
const DIRS=['東','南東','南','南西','西','北西','北','北東'];
export const direction=(from,to)=>DIRS[((Math.round(Math.atan2(to.z-from.z,to.x-from.x)/(Math.PI/4))%8)+8)%8];

export function readSites(raw){
 if(raw===undefined)return {v:1,sites:{},sea:{}};
 try{const s=JSON.parse(String(raw));if(s?.v===1&&s.sites&&typeof s.sites==='object')return {v:1,sites:s.sites,sea:s.sea&&typeof s.sea==='object'?s.sea:{}};}catch{}
 return {v:1,sites:{},sea:{}};
}
export function readPersonal(raw){
 if(raw===undefined)return {v:1,sites:{},m:0};
 try{const s=JSON.parse(String(raw));if(s?.v===1&&s.sites&&typeof s.sites==='object')return {v:1,sites:s.sites,m:s.m?1:0};}catch{}
 return {v:1,sites:{},m:0};
}
export const recordCount=e=>[0,1,2].filter(i=>(e?.r??0)&(1<<i)).length;
export function clearedKinds(personal){const out=new Set();for(const [id,e] of Object.entries(personal.sites))if(e.c)out.add(id.split(':')[0]);return out;}

// ctx: world, system, seed(hash), resolve(id)->permutation, form, notice,
// tell(dimension,location,msg), report, give(p,products,updates)->'ok'|...,
// kingdomReward(site,name)->bool, blockedNear(dimension,{x,z},r)->bool,
// challengeOf(p)->level, typeAt?(d,x,y,z) for tests.
export function createSurfaceFrontier(ctx){
 const {world,system,seed,resolve,form=async()=>undefined,notice=()=>{},tell=()=>{},report=()=>{},give=()=> 'error',kingdomReward=()=>false,blockedNear=()=>false,budget=900}=ctx;
 let store=readSites(world.getDynamicProperty(SITES_KEY)),dirty=false,battle,spawning=false;
 const plans=new Map(),anchors=new Map(),carry=new Map(),entered=new Map(),died=new Set();
 const save=()=>{if(!dirty)return;try{world.setDynamicProperty(SITES_KEY,JSON.stringify(store));dirty=false;}catch(err){report('三層探検の記録',err);}};
 const dim=()=>{try{return world.getDimension(DIM);}catch{return undefined;}};
 const typeAt=ctx.typeAt??((d,x,y,z)=>{const p={x,y,z};try{if(!d.isChunkLoaded(p))return undefined;return d.getBlock(p)?.typeId;}catch{return undefined;}});
 const loadedBox=(d,b)=>{try{for(let x=b.min.x;x<=b.max.x+15;x+=16)for(let z=b.min.z;z<=b.max.z+15;z+=16)if(!d.isChunkLoaded({x:Math.min(x,b.max.x),y:0,z:Math.min(z,b.max.z)}))return false;return true;}catch{return false;}};
 function planOf(site){
  if(!plans.has(site.id)){if(plans.size>48)plans.clear();plans.set(site.id,sitePlan(seed,site));}
  return plans.get(site.id);
 }
 function index(site){
  if(site.s!=='ready')return;const plan=planOf(site);
  plan.records.forEach((r,i)=>anchors.set(bkey(r),{id:site.id,role:'record',i}));
  anchors.set(bkey(plan.altar),{id:site.id,role:'altar'});
  if(plan.lift?.surface){anchors.set(bkey(plan.lift.surface),{id:site.id,role:'down'});anchors.set(bkey(plan.lift.down),{id:site.id,role:'up'});}
 }
 for(const s of Object.values(store.sites))try{index(s);}catch(err){report('三層探検の索引',err);}
 const ready=()=>Object.values(store.sites).filter(s=>s.s==='ready');

 // ---------- discovery ----------
 function addSite(c,d){
  if(store.sites[c.id]||Object.keys(store.sites).length>=SITE_LIMIT)return;
  store.sites[c.id]={id:c.id,k:c.kind,bx:c.x,bz:c.z,x:c.x,y:0,z:c.z,a:0,s:'prepare',i:0,cl:0};dirty=true;
 }
 function discover(p){
  const d=p.dimension;if(d.id!==DIM)return;const {gx,gz}=regionOf(p.location.x,p.location.z);
  for(let ix=gx-1;ix<=gx+1;ix++)for(let iz=gz-1;iz<=gz+1;iz++){
   const c=regionCandidates(seed,ix,iz);
   for(const k of ['sky','deep'])if(flat(p.location,c[k])<=DISCOVER)addSite(c[k],d);
   const rk=`${ix}:${iz}`;if(store.sites[c.sea[0].id])continue;
   let checked=store.sea[rk]??0;if(checked>=31)continue;
   for(const probe of c.sea){
    if(checked&(1<<probe.probe)||flat(p.location,probe)>DISCOVER)continue;
    let biome;try{if(!d.isChunkLoaded({x:probe.x,y:SEA_LEVEL,z:probe.z}))continue;biome=d.getBiome({x:probe.x,y:SEA_LEVEL,z:probe.z})?.id??'';}catch{continue;}
    if(/ocean/.test(biome)&&!/frozen/.test(biome)){addSite(probe,d);break;}
    checked|=1<<probe.probe;store.sea[rk]=checked;dirty=true;
   }
  }
 }

 // ---------- preparing, surveying and building ----------
 function relocate(site,reason){
  site.a++;plans.delete(site.id);delete site.f;delete site.lift;site.i=0;
  if(site.a>=SHIFTS.length){site.s='skip';site.why=reason;}
  else{site.x=site.bx+SHIFTS[site.a][0];site.z=site.bz+SHIFTS[site.a][1];site.s='prepare';}
  dirty=true;
 }
 function top(d,x,z){try{const b=d.getTopmostBlock({x,z});return b?{y:b.y,type:b.typeId}:undefined;}catch{return undefined;}}
 function prepare(site,d){
  const c={x:site.x,z:site.z};
  try{if(!d.isChunkLoaded({x:c.x,y:64,z:c.z}))return;}catch{return;}
  if(blockedNear(d,c,site.k==='sky'?64:96))return relocate(site,'village');
  if(site.k==='sky'){
   let high=-64;for(const [dx,dz] of [[0,0],[24,0],[-24,0],[0,24],[0,-24],[18,18],[-18,-18],[18,-18],[-18,18],[12,0]]){const t=top(d,c.x+dx,c.z+dz);if(!t)return;high=Math.max(high,t.y);}
   const y=Math.max(SKY_MIN,Math.min(SKY_MAX,high+60));if(y-high<40)return relocate(site,'height');
   site.y=y;
  }else if(site.k==='sea'){
   let biome='';try{biome=d.getBiome({x:c.x,y:SEA_LEVEL,z:c.z})?.id??'';}catch{return;}
   if(!/ocean/.test(biome)||/frozen/.test(biome))return relocate(site,'ocean');
   const bed=(x,z)=>{for(let y=SEA_LEVEL;y>SEA_LEVEL-50;y--){const t=typeAt(d,x,y,z);if(t===undefined)return undefined;if(!isWater(t))return y;}return SEA_LEVEL-50;};
   const probes=[];for(const [dx,dz] of [[0,0],[8,8],[-8,-8],[8,-8],[-8,8],[0,8],[0,-8],[8,0],[-8,0]]){const b=bed(c.x+dx,c.z+dz);if(b===undefined)return;probes.push(b);}
   if(!isWater(typeAt(d,c.x,SEA_LEVEL,c.z)))return relocate(site,'ocean');
   probes.sort((a,b)=>a-b);const floor=probes[4]+1;
   if(floor+8>SEA_LEVEL-2||Math.max(...probes)-Math.min(...probes)>8)return relocate(site,'seabed');
   const f={};for(let dx=-8;dx<=8;dx++)for(let dz=-8;dz<=8;dz++){let n=0;while(n<6&&isWater(typeAt(d,c.x+dx,floor-1-n,c.z+dz)??''))n++;if(n)f[`${dx},${dz}`]=n;}
   site.y=floor;site.f=f;
  }else{
   let biome='';try{biome=d.getBiome({x:c.x,y:DEEP_Y,z:c.z})?.id??'';}catch{return;}
   if(/deep_dark/.test(biome))return relocate(site,'deep_dark');
   site.y=DEEP_Y;
   for(const [dx,dz] of [[11,0],[-11,0],[0,11],[0,-11],[13,9],[-13,-9],[9,-13],[-9,13]]){
    const x=c.x+dx,z=c.z+dz,t=top(d,x,z);if(!t)return;
    if(!isNatural(t.type)||/leaves|log|water|ice|snow_layer|short_grass|tall_grass|fern|flower|seagrass|kelp/.test(t.type))continue;
    let ok=true;for(const [ox,oz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],[0,0]]){
     const g=typeAt(d,x+ox,t.y,z+oz),a1=typeAt(d,x+ox,t.y+1,z+oz),a2=typeAt(d,x+ox,t.y+2,z+oz);
     if(!g||!isNatural(g)||!['minecraft:air','minecraft:short_grass','minecraft:tall_grass'].includes(a1)||a2!=='minecraft:air'){ok=false;break;}
    }
    if(ok){site.lift={x,y:t.y,z};break;}
   }
   if(!site.lift)return relocate(site,'lift');
  }
  plans.delete(site.id);site.s='survey';site.i=0;dirty=true;
 }
 function survey(site,d,budgetLeft){
  const plan=planOf(site);if(!loadedBox(d,plan.bounds))return 0;
  let used=0;
  while(site.i<plan.cells.length&&used<budgetLeft){
   const c=plan.cells[site.i],act=cellAction(c.mode,typeAt(d,c.x,c.y,c.z));used++;
   if(act==='unloaded')return used;
   if(act==='protected'){relocate(site,'protected');return used;}
   site.i++;
  }
  if(site.i>=plan.cells.length){site.s='build';site.i=0;}
  dirty=true;return used;
 }
 function build(site,d,budgetLeft){
  const plan=planOf(site);if(!loadedBox(d,plan.bounds))return 0;
  let used=0;
  while(site.i<plan.cells.length&&used<budgetLeft){
   const c=plan.cells[site.i],p={x:c.x,y:c.y,z:c.z},act=cellAction(c.mode,typeAt(d,c.x,c.y,c.z));used++;
   if(act==='unloaded')break;
   // Something placed after the survey is kept, never overwritten.
   if(act==='place')try{d.getBlock(p).setPermutation(resolve(c.type));}catch(err){report('三層探検の生成',err);break;}
   site.i++;
  }
  if(site.i>=plan.cells.length){
   if(site.k==='sea')try{const b=plan.buoy;if(isWater(typeAt(d,b.x,b.y,b.z)))d.getBlock(b).setPermutation(resolve('minecraft:sea_lantern'));}catch{}
   site.s='ready';site.i=0;index(site);
   const at=site.k==='deep'?plan.lift.surface:plan.altar;
   tell(d,at,`§b${FRONTIER_KINDS[site.k].name}が見つかりました（${site.k==='sky'?`上空 Y${site.y}`:site.k==='sea'?'海面の灯りの真下':'地表の坑口から'}）。ガイド本の「地上の三層探検」で確認できます`);
  }
  dirty=true;return used;
 }
 function generate(){
  const d=dim();if(!d)return;let left=budget;
  for(const site of Object.values(store.sites)){
   if(left<=0)break;
   if(site.s==='prepare'){prepare(site,d);left-=200;}
   else if(site.s==='survey')left-=survey(site,d,left);
   else if(site.s==='build')left-=build(site,d,Math.min(left,400));
  }
  save();
 }

 // ---------- player movement aids ----------
 function effect(p,id,ticks,amp=0){try{p.addEffect(id,ticks,{amplifier:amp,showParticles:false});}catch{}}
 function aid(p,t){
  if(p.dimension.id!==DIM)return;const l=p.location;
  for(const site of ready()){
   if(Math.abs(l.x-site.x)>48||Math.abs(l.z-site.z)>48)continue;
   const plan=planOf(site);
   if(site.k==='sky'){
    const col=plan.column,axis={x:col.x+.5,z:col.z+.5},near=flat(l,axis);
    if(near<1.8&&l.y<col.top){
     effect(p,'levitation',12,14);if(near>.7)try{p.applyKnockback({x:(axis.x-l.x)*.25,z:(axis.z-l.z)*.25},0);}catch{}
    }
    // A visible column of sparkles marks the wind from the ground.
    if(t%10===0&&near<48&&l.y<col.top)for(let y=Math.floor(l.y)-4;y<=Math.min(col.top,l.y+14);y+=3)try{p.dimension.spawnParticle('minecraft:villager_happy',{x:axis.x,y,z:axis.z});}catch{}else if(near<3&&l.y>=col.top&&l.y<col.top+4){
     try{p.removeEffect('levitation');}catch{}effect(p,'slow_falling',60);
     carry.set(p.id,{to:col.land,until:t+30});
    }
    const c=carry.get(p.id);
    if(!c){
     const below=bkey({x:l.x,y:l.y-.5,z:l.z});
     const pad=plan.pads.find(q=>bkey(q.at)===below);
     if(pad&&typeAt(p.dimension,pad.at.x,pad.at.y,pad.at.z)==='minecraft:light_blue_stained_glass'){carry.set(p.id,{to:pad.to,until:t+50});effect(p,'slow_falling',80);try{p.playSound('mob.phantom.flap',{volume:.6,pitch:1.4});}catch{}}
    }else if(t>c.until||flat(l,c.to)<1.2){carry.delete(p.id);}
    else{const dx=c.to.x-l.x,dz=c.to.z-l.z,n=Math.hypot(dx,dz)||1,s=Math.min(1.1,.25+n*.08);try{p.applyKnockback({x:dx/n*s,z:dz/n*s},c.to.y+1>l.y?.42:.06);}catch{}}
    // Safety: anyone falling under the islands is caught by the wind.
    let v={y:0};try{v=p.getVelocity();}catch{}
    if(l.y<site.y-2&&v.y<-.5)effect(p,'slow_falling',100);
   }else if(site.k==='sea'){
    const b=plan.bounds;let inWater=false;try{inWater=p.isInWater;}catch{}
    if(inWater&&l.x>=b.min.x-2&&l.x<=b.max.x+2&&l.z>=b.min.z-2&&l.z<=b.max.z+2&&l.y>=b.min.y-2&&t%20===0){effect(p,'water_breathing',320);effect(p,'night_vision',320);}
   }
   if(t%40===0){
    const k=`${p.id}:${site.id}`;
    if(!entered.has(k)&&flat(l,site)<30){entered.set(k,t);const e=readPersonal(p.getDynamicProperty('hakkai:'+PERSONAL_KEY)).sites[site.id];notice(p,`§b${FRONTIER_KINDS[site.k].name}｜記録 ${recordCount(e)}/${RECORDS}${e?.c?'｜踏破済み':''}`);}
    if(entered.size>256)entered.clear();
   }
  }
 }

 // ---------- personal records, altar and rewards ----------
 const personalOf=p=>readPersonal(p.getDynamicProperty('hakkai:'+PERSONAL_KEY));
 const writePersonal=(p,v)=>p.setDynamicProperty('hakkai:'+PERSONAL_KEY,JSON.stringify(v));
 function trimPersonal(v){const ids=Object.keys(v.sites);if(ids.length<=96)return v;for(const id of ids)if(Object.keys(v.sites).length>96&&v.sites[id].w)delete v.sites[id];return v;}
 const anchorAt=(dimension,loc)=>dimension===DIM?anchors.get(bkey(loc)):undefined;
 function isAnchor(dimension,loc){return Boolean(anchorAt(dimension,loc));}
 async function interact(p,loc){
  const a=anchorAt(p.dimension.id,loc),site=a&&store.sites[a.id];if(!site||site.s!=='ready')return;
  const kind=FRONTIER_KINDS[site.k],plan=planOf(site),code=siteCode(seed,site.id);
  if(a.role==='record'){
   const v=personalOf(p),e=v.sites[site.id]??{r:0},had=(e.r&(1<<a.i))!==0;
   e.r|=1<<a.i;v.sites[site.id]=e;try{writePersonal(p,trimPersonal(v));}catch(err){report('三層探検の記録',err);return notice(p,'§e記録を保存できません');}
   await form(p,`${kind.name}・記録碑${a.i+1}`,`${had?'':'§a新しい記録！§r\n'}古い文字で「第${a.i+1}の刻印は《${kind.symbols[code[a.i]]}》」と刻まれている。\n\n記録 ${recordCount(e)}/${RECORDS}。3つ集めたら中央の祭壇（ロードストーン）をしゃがんで使い、刻印を順に合わせると番人が現れます。`,[['閉じる']]);
   return;
  }
  if(a.role==='down'||a.role==='up'){
   const to=a.role==='down'?plan.lift.arrival:plan.lift.top;
   try{p.teleport(to,{dimension:p.dimension});p.playSound('random.orb',{volume:.6,pitch:a.role==='down'?.7:1.3});}catch(err){report('坑口の昇降',err);return notice(p,'§e移動できません');}
   return notice(p,a.role==='down'?'§b地底の大空洞へ降りました。帰りは着いた場所の坑口をしゃがんで使います':'§b地表の坑口へ戻りました');
  }
  return altar(p,site,plan,code);
 }
 async function altar(p,site,plan,code){
  const kind=FRONTIER_KINDS[site.k],v=personalOf(p),e=v.sites[site.id]??{r:0},n=recordCount(e);
  const rows=[],acts=[];
  if(n>=RECORDS&&!battle){rows.push(['刻印を合わせて番人を呼ぶ']);acts.push('fight');}
  if(e.c&&!e.w){rows.push(['§a宝物を受け取る']);acts.push('reward');}
  rows.push(['地上の三層探検（手帳）']);acts.push('journal');rows.push(['閉じる']);acts.push('close');
  const body=`${kind.desc}\n\n記録 ${n}/${RECORDS}｜この場所の踏破 ${site.cl}回｜あなた：${e.c?(e.w?'踏破・受取済み':'踏破（宝物未受取）'):'未踏破'}\n${battle?`§c戦闘中：${store.sites[battle.id]?FRONTIER_KINDS[store.sites[battle.id].k].name:''}§r\n`:''}挑戦度は番人を呼んだ人が選び、参加者全員に適用されます。どの挑戦度でも宝物は同じで、各自1回です。`;
  const ix=await form(p,`§b${kind.name}・祭壇`,body,rows);
  const act=acts[ix];if(!act||act==='close')return;
  if(!p.isValid||flat(p.location,plan.altar)>8)return;
  if(act==='journal')return journal(p);
  if(act==='reward')return claim(p,site);
  // The code: choose the three marks in order.
  const picks=[];
  for(let k=0;k<RECORDS;k++){const s=await form(p,`第${k+1}の刻印`,`記録碑に刻まれていた第${k+1}の刻印を選んでください。`,kind.symbols.map(x=>[x]));if(!Number.isInteger(s)||s<0||s>=kind.symbols.length)return;picks.push(s);}
  if(picks.some((x,i)=>x!==code[i]))return notice(p,'§e刻印が合いません。記録碑の文字を確かめてください');
  const lv=await form(p,'挑戦度',FRONTIER_CHALLENGES.map(c=>`${c.name}：${c.desc}`).join('\n'),FRONTIER_CHALLENGES.map(c=>[c.name]));
  if(!Number.isInteger(lv)||lv<0||lv>=FRONTIER_CHALLENGES.length)return;
  if(!p.isValid||flat(p.location,plan.altar)>8)return notice(p,'§e祭壇から離れました');
  start(p,site,plan,lv);
 }
 function start(p,site,plan,level){
  if(battle)return notice(p,'§e別の番人戦が進行中です');
  const foes=FRONTIER_FOES[site.k],c=FRONTIER_CHALLENGES[level];
  const pending=[...Array.from({length:c.normals},(_,i)=>({type:foes.normal[i%foes.normal.length],elite:false})),{type:foes.elite,elite:true}];
  battle={id:site.id,kind:site.k,level,starter:p.id,pending,enemies:new Map(),participants:new Set([p.id]),deadline:system.currentTick+BATTLE_TICKS,lastSeen:system.currentTick,next:system.currentTick+60,altar:{...plan.altar},spawns:plan.spawns,d:p.dimension};
  tell(p.dimension,plan.altar,`§c${foes.eliteName}が目を覚ます！（挑戦度：${c.name}）3秒後に現れます`);
  return true;
 }
 function spawnOne(b){
  const item=b.pending[0];
  for(let i=0;i<b.spawns.length;i++){
   const at=b.spawns[(b.enemies.size+i)%b.spawns.length];
   try{if(!b.d.isChunkLoaded(at))continue;if(b.d.getPlayers({location:at,maxDistance:1.5}).length)continue;}catch{continue;}
   let e;try{
    spawning=true;e=b.d.spawnEntity(item.type,at);if(!e?.isValid)throw Error('spawn failed');
    e.addTag(FRONTIER_TAG);e.nameTag=item.elite?`§4${FRONTIER_FOES[b.kind].eliteName}`:'§c番人の手下';
    const amp=boostAmp(b.kind,b.level,item.elite),c=FRONTIER_CHALLENGES[b.level];
    if(amp>=0){e.addEffect('health_boost',BATTLE_TICKS+600,{amplifier:amp,showParticles:false});const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(h.effectiveMax);}
    if(c.strength>=0)e.addEffect('strength',BATTLE_TICKS+600,{amplifier:c.strength,showParticles:false});
    if(item.elite&&c.resistance>=0)e.addEffect('resistance',BATTLE_TICKS+600,{amplifier:c.resistance,showParticles:false});
    b.enemies.set(e.id,e);b.pending.shift();return true;
   }catch(err){try{e?.remove();}catch{}report('三層探検の番人',err);return false;}finally{spawning=false;}
  }
  return false;
 }
 function stop(msg){
  const b=battle;battle=undefined;if(!b)return;
  for(const e of b.enemies.values())try{if(e.isValid)e.remove();}catch{}
  try{tell(b.d,b.altar,msg);}catch{}
 }
 const alive=p=>{try{const h=p.getComponent?.('minecraft:health');return p.isValid&&(!h||h.currentValue>0)&&!['creative','spectator'].includes(String(p.getGameMode?.()).toLowerCase());}catch{return false;}};
 function battleTick(t){
  const b=battle;if(!b)return;
  if(t>b.deadline)return stop('§e時間切れで番人は眠りにつきました');
  let near=[];try{near=b.d.getPlayers({location:b.altar,maxDistance:40}).filter(alive);}catch{}
  for(const p of near)b.participants.add(p.id);
  if(near.length)b.lastSeen=t;else if(t-b.lastSeen>EMPTY_TICKS)return stop('§e挑戦者がいなくなったため番人戦を中断しました');
  for(const [id,e] of b.enemies){if(died.has(id)){b.enemies.delete(id);died.delete(id);continue;}let ok=false;try{ok=e.isValid;}catch{}if(!ok)return stop('§e番人を見失ったため戦闘を中断しました（もう一度挑めます）');}
  if(b.pending.length&&t>=b.next){if(spawnOne(b))b.next=t+10;else b.next=t+40;}
  if(!b.pending.length&&!b.enemies.size)win(b,near);
 }
 function win(b,near){
  battle=undefined;const site=store.sites[b.id];if(!site)return;
  const first=site.cl===0;site.cl++;dirty=true;
  const kind=FRONTIER_KINDS[site.k];let bonus=false;
  if(first)try{bonus=kingdomReward(site,kind.name)===true;}catch(err){report('三層探検の国への報告',err);}
  for(const p of near)if(b.participants.has(p.id))try{const v=personalOf(p),e=v.sites[site.id]??{r:0};e.c=1;v.sites[site.id]=e;writePersonal(p,trimPersonal(v));}catch(err){report('三層探検の踏破記録',err);}
  try{tell(b.d,b.altar,`§a${kind.name}の番人を倒しました！ 祭壇で各自1回、宝物を受け取れます${bonus?`。初踏破の成果が国庫に届きました（+${KINGDOM_BONUS}）`:''}`);}catch{}
  save();
 }
 function claim(p,site){
  const v=personalOf(p),e=v.sites[site.id];if(!e?.c||e.w)return notice(p,'§e受け取れる宝物はありません');
  const next={...v,sites:{...v.sites,[site.id]:{...e,w:1}}};
  const kinds=clearedKinds(next),milestone=!v.m&&KIND_ORDER.every(k=>kinds.has(k));if(milestone)next.m=1;
  const products=[...REWARDS[site.k],...(milestone?MILESTONE:[])];
  const r=give(p,products,{[PERSONAL_KEY]:JSON.stringify(trimPersonal(next))});
  if(r==='ok')return notice(p,`§a${FRONTIER_KINDS[site.k].name}の宝物を受け取りました${milestone?'。三層すべてを踏破し「三層の探検家」になりました！':''}`);
  return notice(p,r==='full'?'§e持ち物に空きを作ってね':'§e宝物を受け取れませんでした');
 }

 // ---------- journal ----------
 function nearby(p){
  const out=new Map(),l=p.location,{gx,gz}=regionOf(l.x,l.z);
  for(const s of Object.values(store.sites))if(s.s!=='skip'&&flat(l,s)<3000)out.set(s.id,{...s,known:true});
  for(let ix=gx-1;ix<=gx+1;ix++)for(let iz=gz-1;iz<=gz+1;iz++){const c=regionCandidates(seed,ix,iz);for(const k of ['sky','deep'])if(!out.has(c[k].id)&&!store.sites[c[k].id])out.set(c[k].id,{id:c[k].id,k,x:c[k].x,z:c[k].z,s:'planned'});}
  return [...out.values()].sort((a,b)=>flat(l,a)-flat(l,b)).slice(0,10);
 }
 const STATE={planned:'予定地（近づくと調査）',prepare:'調査中',survey:'調査中',build:'出現中',ready:'探索できます'};
 async function journal(p){
  if(p.dimension.id!==DIM)return form(p,'地上の三層探検','空島・海底・地底の探検地はオーバーワールドにあります。オーバーワールドで開くと近くの探検地が表示されます。',[['閉じる']]);
  const v=personalOf(p),kinds=clearedKinds(v),list=nearby(p);
  const rows=list.map(s=>{const e=v.sites[s.id];return [`${FRONTIER_KINDS[s.k].name}｜${direction(p.location,s)} ${Math.round(flat(p.location,s))}m\n§7${STATE[s.s]}${s.s==='ready'?`・記録${recordCount(e)}/3${e?.c?'・踏破':''}`:''}`];});
  const body=`踏破した層：${KIND_ORDER.filter(k=>kinds.has(k)).map(k=>FRONTIER_KINDS[k].layer).join('・')||'なし'}（3層すべてで「三層の探検家」）\n空の浮島と地底の大空洞は512ブロック四方ごとに1か所ずつ、海底神殿は深い海にあります。近くの予定地に近づくと、周りの地形を調べてから現れます（村や建物、珊瑚礁、古代都市の近くには作りません）。`;
  const ix=await form(p,'§b地上の三層探検',body,[...rows,['閉じる']]);
  if(!Number.isInteger(ix)||ix>=list.length)return;
  const s=list[ix],kind=FRONTIER_KINDS[s.k],e=v.sites[s.id];
  const where=s.k==='sky'?`X ${s.x} / Z ${s.z}${s.y?`、上空 Y${s.y}`:''}。風の柱は X ${s.x+12} / Z ${s.z} の地面（光の粒）で、立つと昇れます。飛行船でも行けます。`:s.k==='sea'?`X ${s.x} / Z ${s.z} の海底${s.y?`（Y${s.y}）`:''}。海面の灯りが目印です。船で向かいましょう。`:`X ${s.x} / Z ${s.z} の地下 Y${DEEP_Y-7}付近${s.lift?`。坑口：X ${s.lift.x} / Y ${s.lift.y} / Z ${s.lift.z}`:''}。`;
  return form(p,kind.name,`${kind.desc}\n\n場所：${where}\n状態：${STATE[s.s]??'—'}\nあなた：記録${recordCount(e)}/3${e?.c?'・踏破':''}${e?.w?'・宝物受取済み':''}\n\n宝物：${REWARDS[s.k].map(([id,n])=>`${id.replace(/^\w+:/,'')}×${n}`).join('、')}\n初めて踏破されると、国があれば国庫に${KINGDOM_BONUS}届きます。`,[['戻る']]);
 }

 // ---------- events ----------
 function onDeath(e){try{if(battle?.enemies.has(e?.id))died.add(e.id);}catch{}}
 function onLoad(e){try{if(e?.isValid&&!spawning&&!battle?.enemies.has(e.id)&&e.hasTag(FRONTIER_TAG))e.remove();}catch(err){report('三層探検の残敵',err);}}
 function tick(t){
  try{if(t%4===0)generate();}catch(err){report('三層探検の生成',err);}
  try{battleTick(t);}catch(err){report('三層探検の番人戦',err);stop('§e番人戦を中断しました');}
 }
 function playerTick(p,t){
  try{if(t%40===0)discover(p);}catch(err){report('三層探検の発見',err);}
  try{aid(p,t);}catch(err){report('三層探検の移動',err);}
 }
 const isEnemy=e=>{try{return Boolean(battle?.enemies.has(e?.id)||e?.hasTag?.(FRONTIER_TAG));}catch{return false;}};
 return {tick,playerTick,interact,isAnchor,journal,onDeath,onLoad,isEnemy,isSpawning:()=>spawning,sites:()=>store.sites,battle:()=>battle,start,claim,planOf,save:()=>{dirty=true;save();}};
}
