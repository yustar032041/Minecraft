import {GameMode,Difficulty} from '@minecraft/server';
import {DARK_DUNGEON_FLOOR,DARK_LANDMARK_TYPES} from './dark_dungeon_plan.js';
import {DARK_FIND_TYPES} from './dark_progress.js';

// Dark-realm waypoints share cleared encounters; entry/return and reward claims
// are personal. Danger is the Manhattan distance in 64-block sectors from the
// chosen entrance, not literal physical depth. The cavern is freely explorable.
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
export function setupDarkDungeon({world,system,form,safe,safeNear,loaded,generated,prepare=()=> 'blocked',wait=async()=>{},claim,claimDiscovery=()=> 'error',notice=()=>{},report=()=>{}}){
 let battle,spawning=false;const stale=new Map();
 const read=p=>readDarkSession(p.getDynamicProperty(DARK_SESSION));
 const alive=p=>{try{const health=p?.getComponent?.('minecraft:health');return p?.isValid&&p.typeId==='minecraft:player'&&(!health||health.currentValue>0)&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode());}catch{return false;}};
 const same=(p,s)=>{try{const now=read(p);return alive(p)&&p.dimension.id===DIM&&now?.x===s.x&&now?.z===s.z&&now.depth===s.depth&&dist(p.location,centre(s.x,s.z))<=12;}catch{return false;}};
 const room=(d,x,z)=>{try{const at=centre(x,z);return validCoord(x)&&validCoord(z)&&d.id===DIM&&d.isChunkLoaded(at)&&generated(at)===true&&d.getBlock(at)?.typeId==='minecraft:lodestone'&&safe(d,{x:x+.5,y:at.y+1,z:z+.5});}catch{return false;}};
 const cleared=(x,z)=>world.getDynamicProperty(key(x,z))===1;
 const rewardClaimed=(p,x,z)=>p.getDynamicProperty('hakkai:'+claimKey(x,z))===1;
 const originOf=s=>s.origin??s.path?.[0]??[s.x,s.z];
 const dangerAt=(s,x,z)=>{const [ox,oz]=originOf(s);return 1+(Math.abs(x-ox)+Math.abs(z-oz))/64;};
 const moveRecord=(s,x,z)=>({...s,x,z,origin:originOf(s),depth:dangerAt(s,x,z),path:[...(s.path??[[s.x,s.z]]),[x,z]].slice(-32)});
 function moveWithSession(p,d,at,raw,value){
  try{
   p.setDynamicProperty(DARK_SESSION,value);
   if(p.getDynamicProperty(DARK_SESSION)!==value)throw Error('session write not confirmed');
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
 function start(p,s){
  try{
   cleanup();if(battle||stale.size||!same(p,s)||!room(p.dimension,s.x,s.z)||cleared(s.x,s.z)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return false;
   const d=p.dimension,b={x:s.x,z:s.z,d,depth:s.depth,enemies:new Map(),pending:3+Math.min(3,Math.floor((s.depth-1)/5)),next:system.currentTick+60,deadline:system.currentTick+7200,emptySince:undefined};
   battle=b;for(const q of d.getPlayers({location:centre(s.x,s.z),maxDistance:24}))notice(q,`§c危険度 ${s.depth}：3秒後に守り手が現れます。周囲の人も戦えます。`,100);return true;
  }catch(err){report('闇の迷宮開始',err);return false;}
 }
 function spawn(b){
  const candidates=[[11,0],[-11,0],[0,11],[0,-11],[5,3],[3,5],[5,5],[2,4],[4,2]];
  for(const [dx,dz] of candidates){
   const at={x:b.x+dx+.5,y:DARK_DUNGEON_FLOOR+1,z:b.z+dz+.5};
   if(!b.d.isChunkLoaded(at)||!safe(b.d,at)||b.d.getPlayers({location:at,maxDistance:2.5}).length)continue;
   let e;try{
    spawning=true;const types=['minecraft:zombie','minecraft:skeleton','minecraft:husk','minecraft:stray','minecraft:cave_spider','minecraft:drowned'];
    const elite=b.depth%5===0&&b.pending===1;
    e=b.d.spawnEntity(elite?'minecraft:vindicator':types[(b.depth+b.pending)%types.length],at);if(!e?.isValid)throw Error('spawn failed');
    e.addTag(DARK_ENEMY_TAG);e.nameTag=elite?`§4危険度${b.depth}の番人`:`§c危険度${b.depth}の守り手`;
    const amp=Math.min(4,Math.floor((b.depth-1)/8)+(elite?1:0));
    if(amp){e.addEffect('health_boost',12000,{amplifier:amp-1,showParticles:false});const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(h.effectiveMax);}
    if(b.depth>=6)e.addEffect('strength',12000,{amplifier:Math.min(2,Math.floor((b.depth-6)/12)),showParticles:false});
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
   cleanup();const b=battle;if(!b)return;
   if(!room(b.d,b.x,b.z)||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=b.deadline){stop('§e迷宮の戦闘を中断しました');return;}
   const present=b.d.getPlayers({location:centre(b.x,b.z),maxDistance:32}).filter(alive);
   if(!present.length){b.emptySince??=t;if(t-b.emptySince>=600){stop('§e誰もいないため迷宮の戦闘を中断しました');return;}}else b.emptySince=undefined;
   for(const e of b.enemies.values())if(!e.isValid){stop('§e敵を追跡できず戦闘を中断しました');return;}
   if(present.length&&b.pending&&b.enemies.size<3&&t>=b.next){if(spawn(b)){b.failures=0;b.next=t+30;}else{b.failures=(b.failures??0)+1;b.next=t+40;if(b.failures>=15){stop('§e敵の出現場所がないため中断しました');return;}}}
   if(!b.pending&&!b.enemies.size&&present.length){
    world.setDynamicProperty(key(b.x,b.z),1);if(!cleared(b.x,b.z))throw Error('clear not confirmed');
    battle=undefined;for(const p of present)notice(p,'§a守り手を撃退！ 目印の磁石から各自の報酬を受け取れます',120);
   }
  }catch(err){report('闇の迷宮進行',err);}
 }
 async function enter(p,entrance){
  if(!alive(p)||p.dimension.id!==DIM)return notice(p,'§e闇の地下庭園で使ってください');
  const origin={...p.location,id:DIM};if(!safe(p.dimension,origin))return notice(p,'§e安全な足場から入ってください');
  const found=entrance&&room(p.dimension,entrance.x,entrance.z)?{x:entrance.x,z:entrance.z}:findRoom(p.dimension,p.location);if(!found)return notice(p,'§e近くの地下の目印がまだ生成されていません。闇世界を少し歩いてから再度お試しください');
  const raw=p.getDynamicProperty(DARK_SESSION),s={v:1,x:found.x,z:found.z,depth:1,origin:[found.x,found.z],path:[[found.x,found.z]],return:origin};
  const answer=await form(p,'§5闇の地下迷宮','近くに自動生成された広い地下空間へ移動します。自由に歩き、点在する目印の磁石で守り手に挑戦できます。危険度は選んだ入口からの距離を表し、実際に階段を下りる階数ではありません。敵や周囲の危険があります。',[['入る'],['戻る']]);
  if(answer!==0||!alive(p)||p.dimension.id!==DIM||dist(p.location,origin)>2||p.getDynamicProperty(DARK_SESSION)!==raw||!room(p.dimension,s.x,s.z))return;
  const saved=JSON.stringify(s);
  if(!moveWithSession(p,p.dimension,{x:s.x+.5,y:DARK_DUNGEON_FLOOR+1,z:s.z+.5},raw,saved))return notice(p,'§e地下の目印に移動できませんでした');
  notice(p,'§5地下の探索開始：磁石を羅針盤でしゃがんで使うと挑戦できます',120);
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
 // Landmarks are real generated blocks, distinct from the battle waypoints.
 // Every player can collect each location once; the museum stores type flags.
 async function discoverAt(p,at){
  try{
   const d=p.dimension,raw=p.getDynamicProperty(DARK_SESSION),session=read(p);
   if(!session||!alive(p)||d.id!==DIM||!at||at.y!==DARK_DUNGEON_FLOOR||!Number.isSafeInteger(at.x)||!Number.isSafeInteger(at.z)||Math.abs(at.x)>LIMIT||Math.abs(at.z)>LIMIT||((at.x%64)+64)%64!==18||((at.z%64)+64)%64!==18)return;
   const key=`hakkai:dark_find_${at.x}_${at.z}_v1`,before=p.getDynamicProperty(key);if(before!==undefined)return notice(p,'§eこの遺構の発見報酬は受取済みです');
   if(!d.isChunkLoaded(at)||generated(at)!==true)return;
   const type=DARK_LANDMARK_TYPES.indexOf(d.getBlock(at)?.typeId);if(type<0)return;
   const eligible=()=>{try{return alive(p)&&p.dimension===d&&p.getDynamicProperty(DARK_SESSION)===raw&&dist(p.location,at)<=7&&d.isChunkLoaded(at)&&generated(at)===true&&d.getBlock(at)?.typeId===DARK_LANDMARK_TYPES[type];}catch{return false;}};
   if(!eligible())return;
   const answer=await form(p,`§5発見：${DARK_FIND_TYPES[type]}`,'洞窟の中に残された遺構です。調査すると発見の種類が博物館に記録され、持ち物に素材を受け取ります。同じ場所の報酬は各自1回。実際のブロックは変更しません。',[['調査する'],['戻る']]);
   if(answer!==0||!eligible()||p.getDynamicProperty(key)!==undefined)return;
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
    const a=await form(p,'§5闇の地下迷宮',`現在の目印の危険度は${s.depth}。探索中でも入る前の場所に戻れます。近くの地下の目印から始め直すと以前の帰還位置は置き換わります。`,[['入る前の場所へ戻る'],['近くの目印から始める'],['閉じる']]);
    if(!alive(p)||p.dimension!==d||dist(p.location,origin)>2||p.getDynamicProperty(DARK_SESSION)!==raw)return;
    if(a===0)return exit(p,s);if(a===1)return enter(p);return;
   }
   if(!room(p.dimension,s.x,s.z)){
    notice(p,'§e目印の磁石または足場を確認できません。入口へ戻れます');
    return exit(p,s);
   }
   const done=cleared(s.x,s.z),fighting=battle?.x===s.x&&battle?.z===s.z;
   const a=await form(p,`§5闇の地下探索 危険度 ${s.depth}`,`${done?'守り手を撃退済み':fighting?'戦闘中':'未攻略'}。戦わずに自由に歩いて他の目印を使えます。勝利後は各自が一度報酬を受け取れます。周囲の友達も戦えます。敵は参加者以外も攻撃します。`,[['守り手に挑戦'],['報酬を受け取る'],['別の目印へ移動（任意）'],['入口へ戻る'],['閉じる']]);
   if(!same(p,s))return;
   if(a===0){if(!start(p,s))notice(p,'§e開始できません。攻略済み、別の戦闘中、ピースフル、出現設定などを確認してください');}
   else if(a===1){
    if(!cleared(s.x,s.z))return notice(p,'§e先に守り手を倒してください');
    if(rewardClaimed(p,s.x,s.z))return notice(p,'§eこの目印の報酬は受取済みです');
    const count=Math.min(4,1+Math.floor((s.depth-1)/5));
    const supplies=['minecraft:iron_ingot','minecraft:copper_ingot','minecraft:redstone','minecraft:amethyst_shard'];
    const index=((Math.floor(s.x/64)*13+Math.floor(s.z/64)*7)%supplies.length+supplies.length)%supplies.length;
    const products=[['hakkai:chronicle_fragment',count],['hakkai:shard_6',count],[supplies[index],2*count]];
    const result=claim(p,claimKey(s.x,s.z),products,s.depth);
    notice(p,result==='ok'?`§6風記の断片と闇の欠片を各${count}個、工業素材${2*count}個を受け取りました`:'§e報酬を受け取れません。空きを確認してください');
   }else if(a===2)await next(p,s);else if(a===3)await exit(p,s);
  }catch(err){report('闇の地下迷宮',err);if(p?.isValid)notice(p,'§e迷宮を開けません。もう一度お試しください');}
 }
 return {open,openAt,discoverAt,tick,onDeath,onLoad,isSpawning:()=>spawning,isEnemy:e=>{try{return Boolean(e?.isValid&&e.hasTag(DARK_ENEMY_TAG));}catch{return false;}},active:()=>Boolean(battle),read,findRoom};
}
