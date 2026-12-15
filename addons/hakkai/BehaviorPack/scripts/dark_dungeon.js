import {GameMode,Difficulty,EntityDamageCause} from '@minecraft/server';
import {DARK_DUNGEON_FLOOR,DARK_LANDMARK_TYPES} from './dark_dungeon_plan.js';
import {DARK_FIND_TYPES} from './dark_progress.js';
import {readDarkRoute,routeTargets,routeScanIndex,routeBattleRole,canRouteBattle,completedRouteStage,updateDarkRoute,routePuzzle} from './dark_expedition.js';
import {DARK_CHALLENGES,DARK_CHALLENGE_KEY,readDarkChallenge,darkBattleProfile} from './dark_challenge.js';
import {tickDepthsAttack} from './kingdom_depths_attacks.js';
import {setupDarkHazards} from './dark_hazards.js';

// The broad cavern remains walkable, but each entrance also has a cooperative
// expedition: investigate and decode two branches in either order, defeat
// their guards, then defeat the convergence guardian to advance the route.
// Route checkpoints are logical goals, not indestructible physical gates.
export const DARK_SESSION='hakkai:dark_dungeon_session_v1';
export const DARK_ENEMY_TAG='hakkai_dark_dungeon_enemy';
const DIM='hakkai:realm_5', LIMIT=29998000;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const centre=(x,z)=>({x,y:DARK_DUNGEON_FLOOR,z});
const key=(x,z)=>`hakkai:dark_room_${x}_${z}_v1`;
const claimKey=(x,z)=>`dark_reward_${x}_${z}_v1`;
const validCoord=n=>Number.isSafeInteger(n)&&Math.abs(n)<=LIMIT&&n%64===0;
export function readDarkSession(raw){
 if(raw===undefined)return;
 if(typeof raw!=='string'||raw.length>2048)throw Error('invalid dungeon session');
 const s=JSON.parse(raw);
 if(!s||s.v!==1||!validCoord(s.x)||!validCoord(s.z)||!Number.isSafeInteger(s.depth)||s.depth<1||!s.return||!['x','y','z'].every(k=>Number.isFinite(s.return[k])&&Math.abs(s.return[k])<29999000)||s.return.id!==DIM||s.origin!==undefined&&(!Array.isArray(s.origin)||s.origin.length!==2||!validCoord(s.origin[0])||!validCoord(s.origin[1]))||s.path!==undefined&&(!Array.isArray(s.path)||s.path.length>32||s.path.some(v=>!Array.isArray(v)||v.length!==2||!validCoord(v[0])||!validCoord(v[1]))))throw Error('invalid dungeon session');
 return s;
}
export function setupDarkDungeon({world,system,form,safe,safeNear,loaded,generated,prepare=()=> 'blocked',wait=async()=>{},claim,claimDiscovery=()=> 'error',claimRoute=()=> 'error',onQuestWin=(players,role)=>{},notice=()=>{},report=()=>{}}){
 let battle,spawning=false;const stale=new Map();
 const read=p=>readDarkSession(p.getDynamicProperty(DARK_SESSION));
 const hazards=setupDarkHazards({world,generated,session:p=>!!read(p),notice,report});
 const alive=p=>{try{const health=p?.getComponent?.('minecraft:health');return p?.isValid&&p.typeId==='minecraft:player'&&(!health||health.currentValue>0)&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode());}catch{return false;}};
 const same=(p,s)=>{try{const now=read(p);return alive(p)&&p.dimension.id===DIM&&now!==undefined&&JSON.stringify(now)===JSON.stringify(s)&&dist(p.location,centre(s.x,s.z))<=12;}catch{return false;}};
 const room=(d,x,z)=>{try{const at=centre(x,z);return validCoord(x)&&validCoord(z)&&d.id===DIM&&d.isChunkLoaded(at)&&generated(at)===true&&d.getBlock(at)?.typeId==='minecraft:lodestone'&&safe(d,{x:x+.5,y:at.y+1,z:z+.5});}catch{return false;}};
 const cleared=(x,z)=>world.getDynamicProperty(key(x,z))===1;
 const rewardClaimed=(p,x,z)=>p.getDynamicProperty('hakkai:'+claimKey(x,z))===1;
 const originOf=s=>s.origin??s.path?.[0]??[s.x,s.z];
 const dangerAt=(s,x,z)=>{const [ox,oz]=originOf(s);return 1+(Math.abs(x-ox)+Math.abs(z-oz))/64;};
 const moveRecord=(s,x,z)=>({...s,x,z,origin:originOf(s),depth:dangerAt(s,x,z),path:[...(s.path??[[s.x,s.z]]),[x,z]].slice(-32)});
 function moveWithSession(p,d,at,raw,value,guard=()=>true){
  try{
   if(!guard())throw Error('movement no longer eligible');
   p.setDynamicProperty(DARK_SESSION,value);
   if(p.getDynamicProperty(DARK_SESSION)!==value||!guard())throw Error('session write or movement not confirmed');
   if(!p.tryTeleport(at,{dimension:d,checkForBlocks:true}))throw Error('teleport failed');
   return true;
  }catch(err){
   // Writes and teleport are not atomic. Restore only our own unchanged write.
   try{if(p.getDynamicProperty(DARK_SESSION)===value)p.setDynamicProperty(DARK_SESSION,raw);}catch(rollback){report('迷宮の記録復旧',rollback);}
   report('迷宮の移動',err);return false;
  }
 }
 function findRoom(d,l){
  const cx=Math.round(l.x/64)*64,cz=Math.round(l.z/64)*64,found=[];
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const x=cx+dx*64,z=cz+dz*64;
   if(Math.hypot(x-l.x,z-l.z)<=96&&room(d,x,z))found.push({x,z});
  }
  found.sort((a,b)=>Math.hypot(a.x-l.x,a.z-l.z)-Math.hypot(b.x-l.x,b.z-l.z));return found[0];
 }
 function remove(e){try{if(e?.isValid)e.remove();if(!e?.isValid)stale.delete(e.id);else stale.set(e.id,e);}catch(err){if(e?.id)stale.set(e.id,e);report('闇の迷宮の残敵撤去',err);}}
 function cleanup(){for(const e of stale.values())remove(e);}
 function stop(reason){
  if(!battle)return;const b=battle;battle=undefined;
  for(const e of b.enemies.values())remove(e);
  for(const p of b.d.getPlayers({location:centre(b.x,b.z),maxDistance:32}))notice(p,reason);
 }
 function start(p,s,quest){
  try{
   cleanup();if(battle||stale.size||!same(p,s)||!room(p.dimension,s.x,s.z)||(!quest&&cleared(s.x,s.z))||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return false;
   if(quest){const r=readDarkRoute(world,quest.origin);if(r.value.stage!==quest.stage||routeBattleRole(quest.origin,quest.stage,s.x,s.z)!==quest.role||!canRouteBattle(r.value,quest.role)||!same(p,s)||!room(p.dimension,s.x,s.z)||world.getDynamicProperty(r.key)!==r.raw)return false;}
   const d=p.dimension,depth=quest?Math.min(1000,2+quest.stage*2+(quest.role===2?2:0)):s.depth,level=readDarkChallenge(p),profile=darkBattleProfile(level,depth,quest?.role===2),b={x:s.x,z:s.z,d,at:centre(s.x,s.z),depth,quest,level,profile,floor:profile.attack,participants:new Set([p.id]),attack:{next:system.currentTick+140},enemies:new Map(),pending:profile.pending,next:system.currentTick+60,deadline:system.currentTick+7200,emptySince:undefined};
   const audience=d.getPlayers({location:centre(s.x,s.z),maxDistance:24});
   if(battle||stale.size||!same(p,s)||!room(d,s.x,s.z)||readDarkChallenge(p)!==level||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return false;
   if(quest){const r=readDarkRoute(world,quest.origin);if(r.value.stage!==quest.stage||!canRouteBattle(r.value,quest.role))return false;}
   else if(cleared(s.x,s.z))return false;
   battle=b;for(const q of audience)try{notice(q,`§c${quest?'遠征任務':'危険度 '+s.depth}｜挑戦度 ${DARK_CHALLENGES[level].name}：3秒後に守り手が現れます。周囲の人も戦えます。`,100);}catch(err){report('闇の迷宮戦闘の通知',err);}return true;
  }catch(err){report('闇の迷宮開始',err);return false;}
 }
 function spawn(b){
  const candidates=[[11,0],[-11,0],[0,11],[0,-11],[5,3],[3,5],[5,5],[2,4],[4,2]];
  for(const [dx,dz] of candidates){
   const at={x:b.x+dx+.5,y:DARK_DUNGEON_FLOOR+1,z:b.z+dz+.5};
   if(!b.d.isChunkLoaded(at)||!safe(b.d,at)||b.d.getPlayers({location:at,maxDistance:2.5}).length)continue;
   let e;try{
    // These existing expedition creatures have controlled health/melee stats;
    // vanilla equipment, ranged attacks and poison cannot silently invalidate
    // the challenge calculations. Each creature retains its own appearance.
    spawning=true;const types=['hakkai:depths_entrance_warden','hakkai:depths_corridor_stalker'];
    const elite=(b.quest?.role===2||b.depth%5===0)&&b.pending===1;
    e=b.d.spawnEntity(elite?'hakkai:depths_abyss_guardian':types[(b.depth+b.pending)%types.length],at);if(!e?.isValid)throw Error('spawn failed');
    e.addTag(DARK_ENEMY_TAG);e.nameTag=elite?`§4危険度${b.depth}の番人`:`§c危険度${b.depth}の守り手`;
    const hp=elite?b.profile.eliteHealth:b.profile.health;
    if(hp>=0){e.addEffect('health_boost',12000,{amplifier:hp,showParticles:false});const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(h.effectiveMax);}
    if(b.profile.strength>=0)e.addEffect('strength',12000,{amplifier:b.profile.strength,showParticles:false});
    if(elite&&b.profile.resistance>=0)e.addEffect('resistance',12000,{amplifier:b.profile.resistance,showParticles:false});
    b.enemies.set(e.id,e);b.pending--;return true;
   }catch(err){if(e)remove(e);report('闇の迷宮の敵',err);return false;}finally{spawning=false;}
  }
  return false;
 }
 function onDeath({deadEntity}){
  if(!battle?.enemies.has(deadEntity?.id))return;
  try{
   if(!battle.d.getPlayers({location:centre(battle.x,battle.z),maxDistance:32}).some(alive)){stop('§e参加者が不在のため戦闘を中断しました');return;}
   battle.enemies.delete(deadEntity.id);
  }catch(err){report('闇の迷宮の討伐判定',err);stop('§e討伐を確認できず中断しました');}
 }
 function onLoad(e){try{if(e?.isValid&&!spawning&&!battle?.enemies.has(e.id)&&e.hasTag(DARK_ENEMY_TAG))remove(e);}catch(err){report('闇の迷宮の残敵',err);}}
 function tick(t){
  try{
   cleanup();hazards.tick(t);const b=battle;if(!b)return;
   if(!room(b.d,b.x,b.z)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=b.deadline){stop('§e迷宮の戦闘を中断しました');return;}
   if(b.quest){try{const q=b.quest,r=readDarkRoute(world,q.origin);if(r.value.stage!==q.stage||!canRouteBattle(r.value,q.role)){stop('§e遠征の状態が変わったため戦闘を中断しました');return;}}catch(err){report('闇の遠征記録',err);stop('§e遠征の記録を確認できず戦闘を中断しました');return;}}
   const present=b.d.getPlayers({location:centre(b.x,b.z),maxDistance:32}).filter(alive);
   if(!present.length){b.emptySince??=t;if(t-b.emptySince>=600){stop('§e誰もいないため迷宮の戦闘を中断しました');return;}}else b.emptySince=undefined;
   for(const e of b.enemies.values())if(!e.isValid){stop('§e敵を追跡できず戦闘を中断しました');return;}
   if(present.length&&b.pending&&b.enemies.size<3&&t>=b.next){if(spawn(b)){b.failures=0;b.next=t+30;}else{b.failures=(b.failures??0)+1;b.next=t+40;if(b.failures>=15){stop('§e敵の出現場所がないため中断しました');return;}}}
   if(b.profile.attack>=0){
    const valid=()=>{try{if(battle!==b||!room(b.d,b.x,b.z)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||system.currentTick>=b.deadline)return false;
     if(b.quest){const r=readDarkRoute(world,b.quest.origin);if(r.value.stage!==b.quest.stage||!canRouteBattle(r.value,b.quest.role))return false;}return true;}catch{return false;}};
    // Only the person who chose and started this fight is a scripted-attack
    // target. Other players may still be harmed by normal mob behaviour.
    try{tickDepthsAttack(b,t,present.filter(p=>b.participants.has(p.id)),valid,{notice,report,damageCause:EntityDamageCause.magic});}catch(err){report('闇の遠征の予告攻撃',err);}
   }
   if(!b.pending&&!b.enemies.size&&present.length){
    if(b.quest){
     const q=b.quest,r=readDarkRoute(world,q.origin);
     if(r.value.stage!==q.stage||routeBattleRole(q.origin,q.stage,b.x,b.z)!==q.role||!canRouteBattle(r.value,q.role)){stop('§e遠征の状態が変わったため戦闘を中断しました');return;}
     const eligible=()=>{try{return battle===b&&!b.pending&&!b.enemies.size&&room(b.d,b.x,b.z)&&world.getDifficulty()!==Difficulty.Peaceful&&world.gameRules.doMobSpawning&&b.d.getPlayers({location:centre(b.x,b.z),maxDistance:32}).some(alive);}catch{return false;}};
     const ok=updateDarkRoute(world,q.origin,r.raw,v=>q.role===2?{v:1,stage:v.stage+1,scans:0,wins:0}:{...v,wins:v.wins|(1<<q.role)},eligible);
     if(!ok){stop('§e遠征の記録が変わったため戦闘を中断しました');return;}
     battle=undefined;for(const p of present)notice(p,q.role===2?'§6合流地点の番人を撃退！ 次の遠征へ進めます。この磁石から各自の報酬を受け取れます':'§a分岐の守り手を撃退！ もう一方の分岐も攻略しよう',120);
     try{onQuestWin(present,q.role);}catch(err){report('遠征の戦果',err);}
    }else{
     world.setDynamicProperty(key(b.x,b.z),1);if(!cleared(b.x,b.z))throw Error('clear not confirmed');
     battle=undefined;for(const p of present)notice(p,'§a守り手を撃退！ 目印の磁石から各自の報酬を受け取れます',120);
    }
   }
  }catch(err){report('闇の迷宮進行',err);}
 }
 async function enter(p,entrance,guard=()=>true){
  if(!alive(p)||p.dimension.id!==DIM)return notice(p,'§e闇の地下庭園で使ってください');
  const origin={...p.location,id:DIM};if(!safe(p.dimension,origin))return notice(p,'§e安全な足場から入ってください');
  const found=entrance&&room(p.dimension,entrance.x,entrance.z)?{x:entrance.x,z:entrance.z}:findRoom(p.dimension,p.location);if(!found)return notice(p,'§e近くの地下の目印がまだ生成されていません。闇世界を少し歩いてから再度お試しください');
  // Starting another entrance while already underground must not replace the
  // original surface return with the current cavern position.
  const raw=p.getDynamicProperty(DARK_SESSION),previous=readDarkSession(raw),s={v:1,x:found.x,z:found.z,depth:1,origin:[found.x,found.z],path:[[found.x,found.z]],return:previous?.return??origin};
  const answer=await form(p,'§5闇の地下迷宮',`広い地下を探索し、二つの分岐で遺構の謎を解き、守り手を倒して合流地点を目指す遠征です。自然の敵も現れ、周囲の人を攻撃します。黒紫の刻印は、探索以外で踏むと予告後に魔法攻撃を行います。任務は地上から歩いて入るか、磁石へ直接移動できます。歩く入口は磁石から X +2 Z -29 付近。予約・生成途中で通路が途切れることがあります。`,[['地下磁石に移動'],['戻る'],['歩いて入る（地表から）']]);
  if(![0,2].includes(answer)||!guard()||!alive(p)||p.dimension.id!==DIM||dist(p.location,origin)>2||p.getDynamicProperty(DARK_SESSION)!==raw||!room(p.dimension,s.x,s.z))return;
  const saved=JSON.stringify(s);
  if(answer===2){
   if(p.location.y<0)return notice(p,'§e徒歩入口の登録は地表から行ってください');
   try{
    p.setDynamicProperty(DARK_SESSION,saved);
    if(!guard()||!alive(p)||p.dimension.id!==DIM||dist(p.location,origin)>2||p.getDynamicProperty(DARK_SESSION)!==saved||!room(p.dimension,s.x,s.z))throw Error('walking entrance changed');
   }catch(err){try{if(p.getDynamicProperty(DARK_SESSION)===saved)p.setDynamicProperty(DARK_SESSION,raw);}catch(restore){report('徒歩入口の記録復旧',restore);}report('徒歩入口の登録',err);return notice(p,'§e徒歩入口を登録できません');}
   return notice(p,`§5徒歩入口：磁石 X ${s.x} Z ${s.z} から X ${s.x+2} Z ${s.z-29} 付近へ。地下の磁石で遠征任務を確認`,200);
  }
  if(!moveWithSession(p,p.dimension,{x:s.x+.5,y:DARK_DUNGEON_FLOOR+1,z:s.z+.5},raw,saved,guard))return notice(p,'§e地下の目印に移動できませんでした');
  notice(p,'§5地下の遠征開始：この磁石を羅針盤でしゃがんで使い「遠征任務」を確認しよう',160);
 }
 async function exit(p,s){
  const raw=p.getDynamicProperty(DARK_SESSION),origin={...p.location},d=p.dimension;
  const valid=()=>alive(p)&&p.dimension.id===DIM&&p.dimension===d&&p.getDynamicProperty(DARK_SESSION)===raw&&dist(p.location,origin)<=2;
  const a=await form(p,'地下迷宮から退出','入る前の闇世界の位置付近に戻ります。戦闘中は中断される場合があります。',[['戻る'],['やめる']]);
  if(a!==0||!valid())return;
  const r=s.return;
  await loaded(d,{x:r.x-5,y:r.y-5,z:r.z-5},{x:r.x+5,y:r.y+5,z:r.z+5},async()=>{
   if(!valid())return;const at=safeNear(d,r,4);if(!at||!p.tryTeleport(at,{dimension:d,checkForBlocks:true}))return notice(p,'§e帰る場所を確認できません。帰還石も使えます');
   p.setDynamicProperty(DARK_SESSION,undefined);notice(p,'§b地下迷宮から戻りました');
  });
 }
 async function next(p,s){
  if(!same(p,s))return;
  if(!Number.isSafeInteger(s.depth+1))return notice(p,'§e記録できる危険度の上限に到達しました');
  const d=p.dimension,path=s.path??[[s.x,s.z]],visited=(x,z)=>path.some(v=>v[0]===x&&v[1]===z);
  const options=[[s.x+64,s.z],[s.x,s.z+64],[s.x,s.z-64],[s.x-64,s.z]].filter(([x,z])=>validCoord(x)&&validCoord(z)&&!visited(x,z));
  const a=await form(p,'別の目印へ移動','近くの別の目印へ移動します。歩いて自由に探索することもできます。未生成なら準備を待ちます。',[['移動する'],['戻る']]);
  if(a!==0||!same(p,s))return;
  const raw=p.getDynamicProperty(DARK_SESSION);
  const valid=()=>same(p,s)&&p.getDynamicProperty(DARK_SESSION)===raw;
  let target=options.find(([x,z])=>room(d,x,z));
  if(!target){
   notice(p,'§b次の目印を準備しています。磁石の近くでお待ちください',200);
   for(const [x,z] of options){
    if(!valid())return;
    const at=centre(x,z);
    try{await loaded(d,{x:x-1,y:DARK_DUNGEON_FLOOR,z:z-1},{x:x+1,y:DARK_DUNGEON_FLOOR+3,z:z+1},async()=>{
     for(let i=0;i<40&&valid();i++){
      if(room(d,x,z)){target=[x,z];return;}
      const state=prepare(d,at);if(state==='blocked'||state==='ready')return;
      await wait(20);
     }
    });}catch(err){report('次の目印の準備',err);}
    if(target)break;
   }
  }
  if(!valid())return;
  if(!target)return notice(p,'§e次の目印を準備できません。生成の完了を待つか別の入口を探してください');
  const [x,z]=target,moved=moveRecord(s,x,z),updated=JSON.stringify(moved);
  // Keep the target loaded for the actual teleport, not just the preparation.
  await loaded(d,{x:x-1,y:DARK_DUNGEON_FLOOR,z:z-1},{x:x+1,y:DARK_DUNGEON_FLOOR+3,z:z+1},async()=>{
   if(!valid()||!room(d,x,z))return notice(p,'§e次の目印を確認できません');
   if(!moveWithSession(p,d,{x:x+.5,y:DARK_DUNGEON_FLOOR+1,z:z+.5},raw,updated))return notice(p,'§e次の目印に移動できませんでした');
   notice(p,`§5地下の目印に到着。入口からの危険度 ${moved.depth}`,100);
  });
 }
 async function challengeMenu(p,s){
  const d=p.dimension,session=p.getDynamicProperty(DARK_SESSION),previous=p.getDynamicProperty(DARK_CHALLENGE_KEY),position={...p.location},level=readDarkChallenge(p);
  const valid=()=>{try{return alive(p)&&p.dimension===d&&p.dimension.id===DIM&&p.getDynamicProperty(DARK_SESSION)===session&&dist(p.location,position)<=2;}catch{return false;}};
  if(!valid())return;
  const choice=await form(p,'§c地下戦闘の挑戦度',`現在：${DARK_CHALLENGES[level].name}。装備の判定や変更は行いません。戦闘の開始者が選んだ設定がその戦闘の全員に適用され、戦闘中の変更は次から有効。通常の敵は周囲の人も攻撃し、強敵・極限の予告付き魔法攻撃は開始者を狙い防具を貫通する場合があります。友達と相談して選んでください。進行と報酬は全挑戦度で同じです。`,[...DARK_CHALLENGES.map(x=>[`${x.name}｜${x.description}`]),['戻る']]);
  if(!Number.isInteger(choice)||choice<0||choice>=DARK_CHALLENGES.length||!valid()||p.getDynamicProperty(DARK_CHALLENGE_KEY)!==previous)return;
  try{
   p.setDynamicProperty(DARK_CHALLENGE_KEY,choice);
   if(!valid()||p.getDynamicProperty(DARK_CHALLENGE_KEY)!==choice)throw Error('challenge setting changed');
   notice(p,`§a次の戦闘の挑戦度：${DARK_CHALLENGES[choice].name}`);
  }catch(err){
   try{if(p.getDynamicProperty(DARK_CHALLENGE_KEY)===choice)p.setDynamicProperty(DARK_CHALLENGE_KEY,previous);}catch(restore){report('地下戦闘の挑戦度復旧',restore);}
   report('地下戦闘の挑戦度',err);notice(p,'§e挑戦度を変更できませんでした');
  }
 }
 // Optional assistance for interrupted or not-yet-generated passages. This
 // never overwrites occupied/reserved chunks and does not award or skip goals.
 async function routeTravel(p,s,route){
  const d=p.dimension,raw=p.getDynamicProperty(DARK_SESSION),at={...p.location},origin=originOf(s),targets=routeTargets(origin,route.value.stage);
  if(!targets)return;
  const valid=()=>{try{return alive(p)&&p.dimension===d&&p.getDynamicProperty(DARK_SESSION)===raw&&dist(p.location,at)<=2&&readDarkRoute(world,origin).raw===route.raw;}catch{return false;}};
  const points=[...targets.branches,targets.final];
  const choice=await form(p,'§5遠征の目印へ移動','任意の移動補助です。歩いて探索しても進めます。未生成の目印・分岐遺構と間の区画を安全確認して準備します。塞がれた目標は代替地点でも攻略できます。調査・戦闘は飛ばせません。',[['東の分岐'],['南の分岐'],['合流地点'],['戻る'],['代替地点を選ぶ']]);
  if(!valid()||!Number.isInteger(choice))return;
  let a=choice,dest=points[choice];
  if(choice===4){
   const alternatives=targets.alternatives.flatMap((group,role)=>group.map(point=>({role,point})));
   const names=['東の分岐','南の分岐','合流地点'];
   const pick=await form(p,'§5代替地点',`本来の地点が塞がれた場合も、同じ遠征の進行を続けられます。分岐は選んだ地点の遺構を解読し、対応する磁石で戦います。地点や生成状態は保証されません。`,[...alternatives.map(({role,point})=>[`${names[role]} X ${point.x} Z ${point.z}`]),['戻る']]);
   if(!valid()||!Number.isInteger(pick)||pick<0||pick>=alternatives.length)return;
   a=alternatives[pick].role;dest=alternatives[pick].point;
  }
  if(!dest||a<0||a>=points.length)return;
  const confirm=await form(p,'§5目印への移動確認',`X ${dest.x} Z ${dest.z} の地下磁石へ移動します。生成できない場所・危険な足場なら移動しません。`,[['準備して移動'],['戻る']]);
  if(confirm!==0||!valid())return;
  notice(p,'§b目印を確認・準備しています。現在地でお待ちください',200);
  let ok=false;
  try{
   const marker=centre(dest.x,dest.z),landmark={x:dest.x+18,y:DARK_DUNGEON_FLOOR,z:dest.z+18};
   // Prepare both intermediate chunks too: waypoint and landmark alone can
   // leave an empty, unwalkable diagonal gap between the two generated chunks.
   const required=a<2?[marker,centre(dest.x+18,dest.z),centre(dest.x,dest.z+18),landmark]:[marker];
   const end=a<2?landmark:marker;
   await loaded(d,{x:dest.x-1,y:DARK_DUNGEON_FLOOR,z:dest.z-1},{x:end.x+1,y:DARK_DUNGEON_FLOOR+3,z:end.z+1},async()=>{
    for(const target of required){
     for(let i=0;i<40&&valid();i++){
      if(generated(target)===true)break;
      const state=prepare(d,target);if(state==='blocked')return;
      await wait(20);
     }
     if(!valid()||generated(target)!==true)return;
    }
    const pathReady=()=>required.every(target=>d.isChunkLoaded(target)&&generated(target)===true&&safe(d,{x:target.x+.5,y:DARK_DUNGEON_FLOOR+1,z:target.z+.5}));
    if(!valid()||!pathReady()||!room(d,dest.x,dest.z))return;
    if(a<2&&(!d.isChunkLoaded(landmark)||!DARK_LANDMARK_TYPES.includes(d.getBlock(landmark)?.typeId)))return;
    const moved=moveRecord(s,dest.x,dest.z);
    const eligible=()=>{try{return alive(p)&&p.dimension===d&&dist(p.location,at)<=2&&readDarkRoute(world,origin).raw===route.raw&&pathReady()&&room(d,dest.x,dest.z)&&(a===2||d.isChunkLoaded(landmark)&&DARK_LANDMARK_TYPES.includes(d.getBlock(landmark)?.typeId));}catch{return false;}};
    if(!moveWithSession(p,d,{x:dest.x+.5,y:DARK_DUNGEON_FLOOR+1,z:dest.z+.5},raw,JSON.stringify(moved),eligible))return;
    ok=true;
   });
  }catch(err){report('遠征の目印準備',err);}
  if(ok)notice(p,'§a遠征の目印に到着。分岐は遺構の解読と戦闘が必要です',120);
  else if(valid())notice(p,'§e目印または遺構を準備できません。保護・既存地形・生成中断を確認してください');
 }
 async function restartHere(p,s){
  if(!same(p,s)||!room(p.dimension,s.x,s.z))return;
  const raw=p.getDynamicProperty(DARK_SESSION),origin=originOf(s),record=readDarkRoute(world,origin).raw;
  const a=await form(p,'§eこの目印から始め直す？','今の遠征の記録は消えませんが、この目印を新しい入口とする別の共有遠征に切り替わります。進行は自動で引き継がれません。帰還位置は維持されます。',[['新しい入口にする'],['戻る']]);
  if(a!==0||!same(p,s)||p.getDynamicProperty(DARK_SESSION)!==raw||readDarkRoute(world,origin).raw!==record||!room(p.dimension,s.x,s.z))return;
  await enter(p,undefined,()=>readDarkRoute(world,origin).raw===record);
 }
 async function interruptMenu(p,s){
  const b=battle,raw=p.getDynamicProperty(DARK_SESSION);if(!b||b.x!==s.x||b.z!==s.z||!same(p,s))return notice(p,'§eこの目印で進行中の戦闘はありません');
  const a=await form(p,'§e地下戦闘を中断？','周囲の人も参加している戦闘を中断します。進行・報酬は得られず、この戦闘の残敵を撤去します。',[['中断する'],['戻る']]);
  if(a!==0||battle!==b||p.getDynamicProperty(DARK_SESSION)!==raw||!same(p,s)||!room(p.dimension,s.x,s.z))return;
  stop('§e参加者が地下戦闘を中断しました。進行と報酬はありません');
 }
 async function routeMenu(p,s){
  if(!alive(p)||p.dimension.id!==DIM)return;const raw=p.getDynamicProperty(DARK_SESSION),origin=originOf(s),r=readDarkRoute(world,origin),targets=routeTargets(origin,r.value.stage),d=p.dimension,where={...p.location},shownLevel=readDarkChallenge(p);
  if(!targets)return notice(p,'§eこの入口の遠征は座標の上限に達しました');
  const names=['東の分岐','南の分岐'];
  const lines=targets.branches.map((v,i)=>`${names[i]}：調査 X ${v.x+18} Z ${v.z+18}、戦闘磁石 X ${v.x} Z ${v.z}｜${r.value.wins&(1<<i)?'撃退済み':r.value.scans&(1<<i)?'解読済み・戦闘へ':'遺構を探して解読'}`).join('\n');
  const body=`入口 X ${origin[0]} Z ${origin[1]}｜遠征 ${r.value.stage+1}区画｜自分が開始する戦闘：${DARK_CHALLENGES[shownLevel].name}\n${lines}\n合流地点の磁石 X ${targets.final.x} Z ${targets.final.z}｜${r.value.wins===3?'番人に挑戦可能':'両分岐の解読と戦闘が必要'}\n遺構と磁石はY -36。2つの分岐は順不同、周囲を探索できます。進行は同じ入口の人で共有。物理的な壁はなく、歩いて先へ行っても任務は飛ばせません。塞がれた場合は任意移動メニューに各2つの代替地点がありますが、すべて使える保証はありません。`;
  const a=await form(p,'§5闇の地下・遠征任務',body,[['この目印で任務の戦闘'],['この合流地点の報酬'],['戻る'],['挑戦度を変更'],['遠征の目印へ移動（任意）'],['この目印の戦闘を中断']]);
  if(!alive(p)||p.dimension!==d||dist(p.location,where)>2||p.getDynamicProperty(DARK_SESSION)!==raw)return;
  const live=readDarkRoute(world,origin);if(live.raw!==r.raw)return notice(p,'§e遠征の記録が変わりました。開き直してください');
  if(a===0){
   if(readDarkChallenge(p)!==shownLevel)return notice(p,'§e挑戦度が変わりました。開き直してください');
   if(!same(p,s)||!room(d,s.x,s.z))return notice(p,'§e指定された戦闘磁石の近くで開いてください');
   const role=routeBattleRole(origin,r.value.stage,s.x,s.z);
   if(!canRouteBattle(r.value,role))return notice(p,'§eこの地点の条件を満たしていません。分岐の遺構の解読と戦闘を確認してください');
   if(!start(p,s,{origin,stage:r.value.stage,role}))notice(p,'§e戦闘を開始できません。別の戦闘、難易度、足場を確認してください');
  }else if(a===1){
   if(!same(p,s)||!room(d,s.x,s.z))return notice(p,'§e攻略した合流地点の磁石の近くで開いてください');
   const finished=completedRouteStage(origin,s.x,s.z);if(finished<0||finished>=r.value.stage)return notice(p,'§eこの地点の合流戦はまだ攻略されていません');
   const eligible=()=>{try{return same(p,s)&&room(d,s.x,s.z)&&p.getDynamicProperty(DARK_SESSION)===raw&&readDarkRoute(world,origin).value.stage>finished;}catch{return false;}};
   const result=claimRoute(p,origin,finished,[['hakkai:chronicle_fragment',2],['hakkai:shard_6',2],['minecraft:iron_ingot',4]],eligible);
   notice(p,result==='ok'?'§6遠征の合流地点の報酬を受け取りました':'§e受取済み、持ち物が満杯、または記録を確認できません');
  }else if(a===3)await challengeMenu(p,s);else if(a===4)await routeTravel(p,s,r);else if(a===5)await interruptMenu(p,s);
 }
 async function decodeAt(p,at,type,session,eligible){
  const origin=originOf(session),r=readDarkRoute(world,origin),index=routeScanIndex(origin,r.value.stage,at.x,at.z);
  if(index<0)return notice(p,'§eこの遺構は現在の遠征目標ではありません。磁石かガイドの遠征任務で場所を確認してください');
  if(r.value.scans&(1<<index))return notice(p,'§eこの分岐は既に解読されています');
  const puzzle=routePuzzle(type,r.value.stage),answer=await form(p,'§5遺構の刻印を解く',`${puzzle.clue}\n続きに合う刻印を選んでください。間違えてもやり直せます。解読後、この分岐の磁石で守り手に挑戦します。`,[...puzzle.answers.map(x=>[x]),['戻る']]);
  if(!eligible())return;
  if(answer!==puzzle.correct){if(Number.isInteger(answer)&&answer>=0&&answer<puzzle.answers.length)notice(p,'§e刻印が合いません。もう一度考えてみよう');return;}
  const ok=updateDarkRoute(world,origin,r.raw,v=>v.stage===r.value.stage&&!(v.scans&(1<<index))?{...v,scans:v.scans|(1<<index)}:undefined,eligible);
  notice(p,ok?'§a刻印を解読しました。この分岐の磁石で守り手に挑戦できます':'§e遠征の記録が変わりました。もう一度確認してください');
 }
 // Landmarks are real generated blocks, distinct from the battle waypoints.
 // Every player can collect each location once; the museum stores type flags.
 async function discoverAt(p,at){
  try{
   const d=p.dimension,raw=p.getDynamicProperty(DARK_SESSION),session=read(p);
   if(!session||!alive(p)||d.id!==DIM||!at||at.y!==DARK_DUNGEON_FLOOR||!Number.isSafeInteger(at.x)||!Number.isSafeInteger(at.z)||Math.abs(at.x)>LIMIT||Math.abs(at.z)>LIMIT||((at.x%64)+64)%64!==18||((at.z%64)+64)%64!==18)return;
   const key=`hakkai:dark_find_${at.x}_${at.z}_v1`,before=p.getDynamicProperty(key);
   if(!d.isChunkLoaded(at)||generated(at)!==true)return;
   const type=DARK_LANDMARK_TYPES.indexOf(d.getBlock(at)?.typeId);if(type<0)return;
   const eligible=()=>{try{return alive(p)&&p.dimension===d&&p.getDynamicProperty(DARK_SESSION)===raw&&dist(p.location,at)<=7&&d.isChunkLoaded(at)&&generated(at)===true&&d.getBlock(at)?.typeId===DARK_LANDMARK_TYPES[type];}catch{return false;}};
   if(!eligible())return;
   const answer=await form(p,`§5発見：${DARK_FIND_TYPES[type]}`,`洞窟の中の遺構。調査報酬は各自1回${before!==undefined?'（受取済み）':''}。遠征目標の遺構なら刻印を解読し、分岐の戦闘を解放できます。ブロックは変更しません。`,[['調査報酬を受け取る'],['遠征の刻印を解読'],['戻る']]);
   if(!eligible())return;
   if(answer===1)return await decodeAt(p,at,type,session,eligible);
   if(answer!==0||p.getDynamicProperty(key)!==undefined)return notice(p,before!==undefined?'§eこの遺構の発見報酬は受取済みです':'§e調査を中止しました');
   const supplies=[['minecraft:iron_ingot',3],['hakkai:shard_6',2],['minecraft:amethyst_shard',4]][type];
   const result=claimDiscovery(p,at.x,at.z,type,[['hakkai:chronicle_fragment',1],supplies],eligible);
   notice(p,result==='ok'?'§a遺構を調査し、発見を記録して素材を受け取りました':'§e調査できません。持ち物の空きと記録を確認してください');
  }catch(err){report('闇の遺構の調査',err);if(p?.isValid)notice(p,'§e遺構を調査できません');}
 }
 // The surface lodestone is an in-world entrance; underground lodestones are
 // freely accessible waypoints rather than gates between enclosed rooms.
 async function openAt(p,at){
  try{
   if(!alive(p)||p.dimension.id!==DIM||!at||!validCoord(at.x)||!validCoord(at.z)||dist(p.location,at)>7||!p.dimension.isChunkLoaded(at)||p.dimension.getBlock(at)?.typeId!=='minecraft:lodestone')return;
   const s=read(p);
   if(at.y!==DARK_DUNGEON_FLOOR){
    if(at.y<0||!generated(at))return;
    if(s)return open(p);
    return enter(p,at);
   }
   if(!room(p.dimension,at.x,at.z))return notice(p,'§eこの目印はまだ準備中です');
   if(!s)return notice(p,'§eガイド本か地表の磁石から迷宮に入ってください');
   if(s.x===at.x&&s.z===at.z)return open(p);
   // A player can wander past multiple waypoints, change direction or return.
   // Danger comes from the chosen entrance, so circling cannot inflate it.
   const raw=p.getDynamicProperty(DARK_SESSION),moved=moveRecord(s,at.x,at.z),updated=JSON.stringify(moved);
   if(p.getDynamicProperty(DARK_SESSION)!==raw||!room(p.dimension,at.x,at.z))return;
   p.setDynamicProperty(DARK_SESSION,updated);notice(p,`§5地下の目印。入口からの危険度 ${moved.depth}`,100);return open(p);
  }catch(err){report('闇の迷宮の入口',err);if(p?.isValid)notice(p,'§e入口を確認できません');}
 }
 async function open(p){
  try{
   const s=read(p);if(!s)return enter(p);
   if(!same(p,s)){
    if(!alive(p)||p.dimension.id!==DIM)return notice(p,'§e闇の地下庭園で迷宮を開いてください');
    const raw=p.getDynamicProperty(DARK_SESSION),origin={...p.location},d=p.dimension;
    const a=await form(p,'§5闇の地下迷宮',`現在の目印の危険度は${s.depth}。探索中でも入る前の場所に戻れます。近くの地下の目印から始め直すと遠征の入口は変わりますが、帰還位置は維持します。`,[['入る前の場所へ戻る'],['近くの目印から始める'],['閉じる'],['遠征任務を確認'],['挑戦度を変更']]);
    if(!alive(p)||p.dimension!==d||dist(p.location,origin)>2||p.getDynamicProperty(DARK_SESSION)!==raw)return;
    if(a===0)return await exit(p,s);if(a===1)return await enter(p);if(a===3)return await routeMenu(p,s);if(a===4)return await challengeMenu(p,s);return;
   }
   if(!room(p.dimension,s.x,s.z)){
    notice(p,'§e目印の磁石または足場を確認できません。入口へ戻れます');
    return exit(p,s);
   }
   const done=cleared(s.x,s.z),fighting=battle?.x===s.x&&battle?.z===s.z,shownLevel=readDarkChallenge(p);
   const a=await form(p,`§5闇の地下探索 危険度 ${s.depth}`,`${done?'守り手を撃退済み':fighting?'戦闘中':'未攻略'}｜自分が開始する戦闘：${DARK_CHALLENGES[shownLevel].name}。通常の守り手戦のほか、広い分岐を巡り解読・戦闘を重ねる遠征任務があります。敵は参加者以外も攻撃します。`,[['守り手に挑戦'],['報酬を受け取る'],['別の目印へ移動（任意）'],['入口へ戻る'],['閉じる'],['遠征任務を確認'],['挑戦度を変更'],['この目印の戦闘を中断'],['この目印から始め直す']]);
   if(!same(p,s))return;
   if(a===0){if(readDarkChallenge(p)!==shownLevel)return notice(p,'§e挑戦度が変わりました。開き直してください');if(!start(p,s))notice(p,'§e開始できません。攻略済み、別の戦闘中、ピースフル、出現設定などを確認してください');}
   else if(a===1){
    if(!cleared(s.x,s.z))return notice(p,'§e先に守り手を倒してください');
    if(rewardClaimed(p,s.x,s.z))return notice(p,'§eこの目印の報酬は受取済みです');
    const count=Math.min(4,1+Math.floor((s.depth-1)/5));
    const supplies=['minecraft:iron_ingot','minecraft:copper_ingot','minecraft:redstone','minecraft:amethyst_shard'];
    const index=((Math.floor(s.x/64)*13+Math.floor(s.z/64)*7)%supplies.length+supplies.length)%supplies.length;
    const products=[['hakkai:chronicle_fragment',count],['hakkai:shard_6',count],[supplies[index],2*count]];
    const result=claim(p,claimKey(s.x,s.z),products,s.depth);
    notice(p,result==='ok'?`§6風記の断片と闇の欠片を各${count}個、工業素材${2*count}個を受け取りました`:'§e報酬を受け取れません。空きを確認してください');
   }else if(a===2)await next(p,s);else if(a===3)await exit(p,s);else if(a===5)await routeMenu(p,s);else if(a===6)await challengeMenu(p,s);else if(a===7)await interruptMenu(p,s);else if(a===8)await restartHere(p,s);
  }catch(err){report('闇の地下迷宮',err);if(p?.isValid)notice(p,'§e迷宮を開けません。もう一度お試しください');}
 }
 return {open,openAt,discoverAt,tick,onDeath,onLoad,isSpawning:()=>spawning,isEnemy:e=>{try{return Boolean(e?.isValid&&e.hasTag(DARK_ENEMY_TAG));}catch{return false;}},active:()=>Boolean(battle),read,findRoom};
}
