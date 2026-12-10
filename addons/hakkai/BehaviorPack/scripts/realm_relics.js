// Relic sites of the eight realms (八界の大遺構) runtime.
//
// Every relic (realm_monuments.js) has four seal stones in front of its seal
// pillars and an altar inside its sanctum. Touching a seal stone (sneaking)
// wakes a wave of the realm's creatures; clearing it lights the pillar.
// With all four seals broken the sanctum door opens: the vault barrels lie
// inside, and the altar calls the relic's guardian. The challenger chooses
// the difficulty for the whole party (as in the three-layer frontier). Each
// realm adds its own hazard to the battles. Seals and the open door are
// shared by the world; finds, clears and rewards are personal, and the first
// clear of each relic brings goods to the kingdom.
import {RELIC_KINDS,REALM_NAMES,SEAL_UNLIT} from './realm_monuments.js';
import {FRONTIER_CHALLENGES} from './surface_frontier_plan.js';
import {rollLoot,REALM_ATTRS} from './realm_loot.js';

export const RELIC_WORLD_KEY='hakkai:realm_relics_world_v1';
export const RELIC_PERSONAL_KEY='realm_relics_v1';
export const RELIC_TAG='hakkai_relic_enemy';
export const BATTLE_TICKS=6000,EMPTY_TICKS=600,HAZARD_EVERY=100,DISCOVER=40,RELIC_LIMIT=256,KINGDOM_RELIC_BONUS=40;
// Creatures per realm: four kinds of followers and the strongest kind as
// the guardian. HEALTH: their base health (entity files), for the balance.
export const RELIC_FOES=Object.freeze(Array.from({length:8},(_,r)=>Object.freeze({normal:Object.freeze([1,3,5,7].map(i=>`hakkai:foe_${r}_${i}`)),elite:`hakkai:foe_${r}_11`})));
export const RELIC_HEALTH=Object.freeze(Array.from({length:8},(_,r)=>Object.freeze({normal:Object.freeze([27+r,20+2*r,28+2*r,24+2*r]),elite:35+2*r})));
// A seal wave: one more follower than the frontier's setting; the guardian
// wave: two more followers and the guardian. Health Boost adds 4 per level.
export function relicWave(level,final){
 const c=FRONTIER_CHALLENGES[level];if(!c)throw Error('invalid challenge');
 return {normals:c.normals+(final?2:1),elite:Boolean(final),normalAmp:c.normalBoost,eliteAmp:c.eliteBoost,resistance:c.resistance,strength:c.strength};
}
// Effective health a party must remove in one wave.
export function relicWaveHealth(r,level,final){
 const w=relicWave(level,final),H=RELIC_HEALTH[r];if(!H)throw Error('invalid realm');
 const hp=a=>a>=0?4*(a+1):0;
 let total=0;for(let i=0;i<w.normals;i++)total+=H.normal[i%H.normal.length]+hp(w.normalAmp);
 if(w.elite)total+=(H.elite+hp(w.eliteAmp))/(w.resistance>=0?1-.2*(w.resistance+1):1);
 return Math.round(total);
}
// Milestones: relics cleared in this many different realms.
export const RELIC_MILESTONES=Object.freeze([
 Object.freeze({n:1,name:'遺構の挑戦者',products:Object.freeze([['minecraft:experience_bottle',16],['hakkai:chronicle_fragment',3]])}),
 Object.freeze({n:3,name:'遺構の探索家',products:Object.freeze([['minecraft:diamond',4],['minecraft:netherite_scrap',1]])}),
 Object.freeze({n:5,name:'遺構の踏破者',products:Object.freeze([['minecraft:netherite_scrap',3],['minecraft:golden_apple',3]])}),
 Object.freeze({n:8,name:'八界遺構の覇者',products:Object.freeze([['minecraft:netherite_ingot',2],['minecraft:totem_of_undying',1],['minecraft:enchanted_golden_apple',1]])})
]);
export const firstClearProducts=r=>[[`hakkai:crystal_${REALM_ATTRS[r][0]}`,2],['minecraft:diamond',2]];

export function readRelicWorld(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'');if(v?.v===1&&v.s&&typeof v.s==='object')return {v:1,s:v.s};}catch{}
 return {v:1,s:{}};
}
export function readRelicPersonal(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'');if(v?.v===1)return {v:1,f:Array.isArray(v.f)?v.f.filter(k=>typeof k==='string').slice(-RELIC_LIMIT):[],c:v.c&&typeof v.c==='object'?v.c:{},k:Number.isInteger(v.k)?v.k&255:0,m:Number.isInteger(v.m)?v.m&15:0,s:Number.isInteger(v.s)&&v.s>=0?v.s:0};}catch{}
 return {v:1,f:[],c:{},k:0,m:0,s:0};
}
export const realmsCleared=rec=>[0,1,2,3,4,5,6,7].filter(r=>rec.k&(1<<r)).length;
const sealCount=m=>[0,1,2,3].filter(i=>m&(1<<i)).length;
const DIRS=['東','南東','南','南西','西','北西','北','北東'];
const direction=(from,to)=>DIRS[((Math.round(Math.atan2(to.z-from.z,to.x-from.x)/(Math.PI/4))%8)+8)%8];
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// ctx: world, ns, plan: {relicPoint(r,l), relicsNear(r,x,z)}, form, notice,
// tell(dimension,location,msg), report, give(p,products,updates)->'ok'|...,
// drop(p,products), kingdomReward(relic,name)->bool, typeAt(d,pos),
// setType(d,pos,type), rand() (tests).
export function createRealmRelics(ctx){
 const {world,ns='hakkai:',plan,form=async()=>undefined,notice=()=>{},tell=()=>{},report=()=>{},give=()=> 'error',drop=()=>{},kingdomReward=()=>false,rand=Math.random,bonus:bonusHook}=ctx;
 // v7.3.0: extra finds for the winners (銘品・宝の地図, discovery.js). Never blocks the reward.
 const extraFinds=(p,r,role)=>{try{bonusHook?.(p,r,role);}catch(err){report('大遺構の分け前',err);}};
 const typeAt=ctx.typeAt??((d,p)=>{try{if(!d.isChunkLoaded(p))return undefined;return d.getBlock(p)?.typeId;}catch{return undefined;}});
 const setType=ctx.setType??((d,p,type)=>{try{if(!d.isChunkLoaded(p))return false;d.setBlockType(p,type);return true;}catch{return false;}});
 let store=readRelicWorld(world.getDynamicProperty(RELIC_WORLD_KEY));
 const battles=new Map(),died=new Set();let spawning=false;
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 const siteOf=key=>store.s[key]??{m:0,o:0,c:0};
 function save(){
  const keys=Object.keys(store.s);if(keys.length>RELIC_LIMIT)for(const k of keys.slice(0,keys.length-RELIC_LIMIT))delete store.s[k];
  try{world.setDynamicProperty(RELIC_WORLD_KEY,JSON.stringify(store));}catch(err){report('大遺構の記録',err);}
 }
 const personal=p=>{try{return readRelicPersonal(p.getDynamicProperty(ns+RELIC_PERSONAL_KEY));}catch{return readRelicPersonal();}};
 function deliver(p,products,rec,label){
  const raw=JSON.stringify(rec);let res='error';
  try{res=give(p,products,{[RELIC_PERSONAL_KEY]:raw});}catch(err){report(label,err);}
  if(res==='ok')return true;
  // The record is kept and the goods drop at the player's feet.
  try{p.setDynamicProperty(ns+RELIC_PERSONAL_KEY,raw);}catch(err){report(label,err);}
  try{drop(p,products);notice(p,'§e持ち物がいっぱいのため、報酬を足元に置きました');}catch(err){report(label,err);}
  return false;
 }
 const isPoint=(dimId,l)=>{const r=realmOf(dimId);return r>=0&&Boolean(plan.relicPoint(r,l));};
 async function chooseLevel(p,title,body){
  const pick=await form(p,title,`${body}\n\n挑戦度は挑む人がパーティー全員の分を選びます。`,[...FRONTIER_CHALLENGES.map(c=>[`${c.name}｜${c.desc}`]),['やめる']]);
  return Number.isInteger(pick)&&pick>=0&&pick<FRONTIER_CHALLENGES.length?pick:undefined;
 }
 async function interact(p,at){
  try{
   const r=realmOf(p.dimension?.id);if(r<0)return;
   const pt=plan.relicPoint(r,at);if(!pt)return;
   const c=pt.relic,kind=RELIC_KINDS[r],st=siteOf(c.key);
   if(battles.has(c.key))return notice(p,'§eこの遺構では戦いが続いています');
   if(pt.role==='seal'){
    if(st.m&(1<<pt.index))return form(p,`${c.name}｜第${pt.index+1}の封印`,`この封印はすでに解かれています（${sealCount(st.m)}/4）。\n${st.o?'聖域の扉は開いています。奥の祭壇で番人に挑めます。':'残りの封印柱を解くと聖域の扉が開きます。'}`,[['閉じる']]);
    const level=await chooseLevel(p,`${c.name}｜第${pt.index+1}の封印`,`封印石に触れると、${REALM_NAMES[r]}の魔物が封印を守りに現れます。倒すと封印柱に灯がともります（${sealCount(st.m)}/4）。\n界の試練：${kind.hazardText}`);
    if(level===undefined||!p.isValid)return;
    return start(p,c,'seal',pt.index,level);
   }
   if(!st.o&&st.m!==15)return form(p,`${c.name}｜祭壇`,`四つの封印柱をすべて解くと、祭壇の番人に挑めます（${sealCount(st.m)}/4）。`,[['閉じる']]);
   const rec=personal(p),best=rec.c[c.key]??0;
   const level=await chooseLevel(p,`${c.name}｜${kind.guardian}`,`祭壇の番人「${kind.guardian}」が手下を連れて現れます。\n界の試練：${kind.hazardText}\nこの遺構の踏破：ワールド${st.c}回｜あなたの最高挑戦度：${best?FRONTIER_CHALLENGES[best-1].name:'未踏破'}\n報酬：番人の宝物（挑戦度と界の試練で増加）。この遺構を初めて踏破すると結晶とダイヤモンド、異なる界の遺構を踏破した数で記念報酬。`);
   if(level===undefined||!p.isValid)return;
   return start(p,c,'final',-1,level);
  }catch(err){report('大遺構',err);}
 }
 function spawnPoints(c,role,index){
  const G=c.G;
  if(role==='final')return [[4,2],[-4,2],[2,4],[-2,4]].map(([dx,dz])=>({x:c.x+dx+.5,y:G+1,z:c.z+dz+.5}));
  const s=c.seals[index],sx=Math.sign(s.x-c.x),sz=Math.sign(s.z-c.z);
  return [[-3*sx,-3*sz],[-5*sx,0],[0,-5*sz],[-4*sx,-4*sz]].map(([dx,dz])=>({x:s.x+dx+.5,y:G+1,z:s.z+dz+.5}));
 }
 function start(p,c,role,index,level){
  if(battles.has(c.key)){notice(p,'§eこの遺構では戦いが続いています');return false;}
  const r=c.r,w=relicWave(level,role==='final'),foes=RELIC_FOES[r];
  const pending=[...Array.from({length:w.normals},(_,i)=>({type:foes.normal[i%foes.normal.length],elite:false})),...(w.elite?[{type:foes.elite,elite:true}]:[])];
  const centre=role==='final'?c.altar:c.seals[index];
  const b={key:c.key,relic:c,r,role,index,level,wave:w,pending,enemies:new Map(),participants:new Set([p.id]),centre:{...centre},spawns:spawnPoints(c,role,index),d:p.dimension,started:false,t:0,next:60,lastSeen:0,hazardAt:HAZARD_EVERY};
  battles.set(c.key,b);
  tell(b.d,b.centre,role==='final'?`§c${RELIC_KINDS[r].guardian}が目を覚ます！（挑戦度：${FRONTIER_CHALLENGES[level].name}）`:`§c第${index+1}の封印を守る魔物が現れる！（挑戦度：${FRONTIER_CHALLENGES[level].name}）`);
  return true;
 }
 function spawnOne(b){
  const item=b.pending[0];
  for(let i=0;i<b.spawns.length;i++){
   const at=b.spawns[(b.enemies.size+i)%b.spawns.length];
   try{if(!b.d.isChunkLoaded(at))continue;}catch{continue;}
   let e;try{
    spawning=true;e=b.d.spawnEntity(item.type,at);if(!e?.isValid)throw Error('spawn failed');
    e.addTag(RELIC_TAG);e.nameTag=item.elite?`§4${RELIC_KINDS[b.r].guardian}`:'§c遺構の守り手';
    const amp=item.elite?b.wave.eliteAmp:b.wave.normalAmp;
    if(amp>=0){e.addEffect('health_boost',BATTLE_TICKS+600,{amplifier:amp,showParticles:false});const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(h.effectiveMax);}
    if(b.wave.strength>=0)e.addEffect('strength',BATTLE_TICKS+600,{amplifier:b.wave.strength,showParticles:false});
    if(item.elite&&b.wave.resistance>=0)e.addEffect('resistance',BATTLE_TICKS+600,{amplifier:b.wave.resistance,showParticles:false});
    if(RELIC_KINDS[b.r].hazard.kind==='haste')e.addEffect('speed',BATTLE_TICKS+600,{amplifier:0,showParticles:false});
    b.enemies.set(e.id,e);b.pending.shift();return true;
   }catch(err){try{e?.remove();}catch{}report('大遺構の守り手',err);return false;}finally{spawning=false;}
  }
  return false;
 }
 function stop(b,msg){
  battles.delete(b.key);
  for(const e of b.enemies.values())try{if(e.isValid)e.remove();}catch{}
  try{tell(b.d,b.centre,msg);}catch{}
 }
 const alive=p=>{try{const h=p.getComponent?.('minecraft:health');return p.isValid&&(!h||h.currentValue>0)&&!['creative','spectator'].includes(String(p.getGameMode?.()).toLowerCase());}catch{return false;}};
 function hazard(b,near){
  const hz=RELIC_KINDS[b.r].hazard;
  for(const p of near)try{
   if(hz.kind==='effect')p.addEffect(hz.effect,hz.ticks,{amplifier:hz.amp,showParticles:true});
   else if(hz.kind==='updraft'){p.addEffect('levitation',20,{amplifier:1,showParticles:true});p.addEffect('slow_falling',100,{amplifier:0,showParticles:false});}
   else if(hz.kind==='gust'){const a=rand()*Math.PI*2;try{p.applyKnockback({x:Math.cos(a)*1.2,z:Math.sin(a)*1.2},.35);}catch{p.applyKnockback(Math.cos(a),Math.sin(a),1.2,.35);}}
  }catch{}
  if(hz.kind==='lightning'&&near.length){
   const p=near[Math.floor(rand()*near.length)],a=rand()*Math.PI*2,l=p.location;
   try{b.d.spawnEntity('minecraft:lightning_bolt',{x:l.x+Math.cos(a)*5,y:l.y,z:l.z+Math.sin(a)*5});}catch{}
  }
 }
 function battleTick(b){
  b.t++;
  if(b.t>BATTLE_TICKS)return stop(b,'§e時間切れで遺構の守り手は消えました（もう一度挑めます）');
  let near=[];try{near=b.d.getPlayers({location:b.centre,maxDistance:40}).filter(alive);}catch{}
  for(const p of near)b.participants.add(p.id);
  if(near.length)b.lastSeen=b.t;else if(b.t-b.lastSeen>EMPTY_TICKS)return stop(b,'§e挑戦者がいなくなったため戦いを中断しました');
  for(const [id,e] of b.enemies){if(died.has(id)){b.enemies.delete(id);died.delete(id);continue;}let ok=false;try{ok=e.isValid;}catch{}if(!ok)return stop(b,'§e守り手を見失ったため戦いを中断しました（もう一度挑めます）');}
  if(b.pending.length&&b.t>=b.next){if(spawnOne(b))b.next=b.t+10;else b.next=b.t+40;}
  if(b.t>=b.hazardAt){b.hazardAt=b.t+HAZARD_EVERY;hazard(b,near);}
  if(!b.pending.length&&!b.enemies.size)win(b,near);
 }
 function lightSeals(d,c,m){for(let i=0;i<4;i++)if(m&(1<<i)){const at=c.lamps[i],t=typeAt(d,at);if(t===SEAL_UNLIT)setType(d,at,c.style.light);}}
 function openDoor(d,c){let all=true;for(const at of c.door){const t=typeAt(d,at);if(t===undefined){all=false;continue;}if(t===c.style.door&&!setType(d,at,'minecraft:air'))all=false;}return all;}
 function win(b,near){
  battles.delete(b.key);
  const c=b.relic,r=b.r,kind=RELIC_KINDS[r],st={...siteOf(c.key)},winners=near.filter(p=>b.participants.has(p.id));
  if(b.role==='seal'){
   st.m|=1<<b.index;
   lightSeals(b.d,c,st.m);
   if(st.m===15&&!st.o){st.o=1;openDoor(b.d,c);tell(b.d,b.centre,`§d四つの封印が解かれ、${c.name}の聖域の扉が開いた！ 奥の宝物庫と祭壇へ進めます`);}
   else tell(b.d,b.centre,`§a第${b.index+1}の封印が解けた（${sealCount(st.m)}/4）`);
   store.s[c.key]=st;save();
   for(const p of winners){const rec=personal(p);rec.s++;deliver(p,rollLoot(r,'seal',rand),rec,'封印の報酬');extraFinds(p,r,'seal');}
   return;
  }
  const firstWorld=!st.c;st.c=(st.c??0)+1;store.s[c.key]=st;save();
  let bonus=false;if(firstWorld)try{bonus=kingdomReward(c,kind.name)===true;}catch(err){report('大遺構の国への報告',err);}
  tell(b.d,b.centre,`§a${kind.guardian}を倒し、${c.name}を踏破しました！${bonus?`初踏破の成果が国庫に届きました（+${KINGDOM_RELIC_BONUS}）`:''}`);
  for(const p of winners){
   const rec=personal(p),first=!rec.c[c.key];
   rec.c[c.key]=Math.max(rec.c[c.key]??0,b.level+1);rec.k|=1<<r;
   const products=rollLoot(r,'guardian',rand,b.level*2+kind.extra);
   if(first)products.push(...firstClearProducts(r));
   const realms=realmsCleared(rec),earned=[];
   RELIC_MILESTONES.forEach((m,i)=>{if(realms>=m.n&&!(rec.m&(1<<i))){rec.m|=1<<i;products.push(...m.products);earned.push(m.name);}});
   deliver(p,products,rec,'大遺構の報酬');
   extraFinds(p,r,'final');
   if(earned.length)notice(p,`§d★ 称号「${earned[earned.length-1]}」：${realms}つの界の大遺構を踏破しました`);
  }
 }
 // Keep the world matching the record (door open, seals lit) and announce
 // finds.
 function playerTick(p,t){
  try{
   if(t%40!==0)return;
   const r=realmOf(p.dimension?.id);if(r<0)return;
   const l=p.location;
   for(const c of plan.relicsNear(r,l.x,l.z)){
    const d=flat(l,c);if(d>c.pad+DISCOVER)continue;
    const rec=personal(p);
    if(!rec.f.includes(c.key)){
     rec.f.push(c.key);rec.f=rec.f.slice(-RELIC_LIMIT);try{p.setDynamicProperty(ns+RELIC_PERSONAL_KEY,JSON.stringify(rec));}catch{}
     notice(p,`§6大遺構「${c.name}」を発見。四つの封印石に触れ、守り手を退けて聖域を開こう`);
    }
    const st=siteOf(c.key);
    if(d<=c.pad+8&&st.m){lightSeals(p.dimension,c,st.m);if(st.o)openDoor(p.dimension,c);}
   }
  }catch(err){report('大遺構の発見',err);}
 }
 function tick(){
  for(const b of [...battles.values()])try{battleTick(b);}catch(err){report('大遺構の戦い',err);stop(b,'§e戦いを中断しました');}
 }
 async function journal(p){
  const rec=personal(p),r=realmOf(p.dimension?.id),realms=realmsCleared(rec);
  const lines=RELIC_KINDS.map((k,i)=>`${rec.k&(1<<i)?'§a◆':'§7◇'} ${REALM_NAMES[i]}｜${k.name}§r`).join('\n');
  const next=RELIC_MILESTONES.find((m,i)=>!(rec.m&(1<<i)));
  let here='';
  if(r>=0){
   const list=plan.relicsNear(r,p.location.x,p.location.z).sort((a,b)=>flat(p.location,a)-flat(p.location,b)).slice(0,3);
   here='\n\n【この界の近くの大遺構】\n'+(list.map(c=>{const st=siteOf(c.key),known=rec.f.includes(c.key);return `${c.name}｜${direction(p.location,c)} 約${Math.round(flat(p.location,c))}ブロック${known?`（X ${c.x} / Z ${c.z}）`:''}\n  封印 ${sealCount(st.m)}/4${st.o?'・聖域開放':''}・ワールド踏破${st.c??0}回${rec.c[c.key]?`・あなた：${FRONTIER_CHALLENGES[rec.c[c.key]-1].name}で踏破`:''}`;}).join('\n')||'近くに見つかりません');
  }
  return form(p,'§6八界の大遺構',`八つの界それぞれに、封印柱と聖域をもつ大遺構が1536ブロック四方ごとに眠っています（各界の中央の区画にはふつう1か所あり、道がその入口へ続きます）。\n封印石（磁石の台座）にしゃがんで触れると守り手の波が現れ、四つすべて解くと聖域の扉が開いて宝物庫と祭壇の番人へ進めます。\n\n踏破した界：${realms}/8　発見した遺構：${rec.f.length}　解いた封印：${rec.s}\n次の記念報酬：${next?`${next.n}界で「${next.name}」`:'すべて達成'}\n${lines}${here}`,[['閉じる']]);
 }
 function onDeath(e){try{for(const b of battles.values())if(b.enemies.has(e?.id))died.add(e.id);}catch{}}
 const isEnemy=e=>{try{if(!e)return false;for(const b of battles.values())if(b.enemies.has(e.id))return true;return Boolean(e.hasTag?.(RELIC_TAG));}catch{return false;}};
 function onLoad(e){try{if(e?.isValid&&!spawning&&e.hasTag(RELIC_TAG)&&![...battles.values()].some(b=>b.enemies.has(e.id)))e.remove();}catch(err){report('大遺構の残敵',err);}}
 return {interact,isPoint,tick,playerTick,journal,onDeath,onLoad,isEnemy,isSpawning:()=>spawning,battles:()=>battles,start,record:personal,sites:()=>store.s,cleared:p=>realmsCleared(personal(p))};
}
