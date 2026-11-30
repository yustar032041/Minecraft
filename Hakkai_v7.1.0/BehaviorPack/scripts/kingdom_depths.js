import {Difficulty,GameMode} from '@minecraft/server';
import {KINGDOM_KEY,readKingdomCharter} from './kingdom_charter.js';
import {DEPTHS_PERSONAL_KEY,readDepthsPersonal,showDepthsGallery} from './depths_discoveries.js';
import {tickDepthsAttack} from './kingdom_depths_attacks.js';
export {DEPTHS_PERSONAL_KEY} from './depths_discoveries.js';

// Player-built, opt-in three-floor expedition. Lodestones identify actual
// rooms in the existing Overworld; no terrain or dimension is created. The
// exclusive tags never belong to natural mobs. A durable combat marker means a
// restart interrupts instead of awarding a win for enemies that disappeared.
export const DEPTHS_KEY='hakkai:kingdom_depths_v1';
export const DEPTHS_TAG='hakkai_depths_enemy';
const SERIAL='hakkai:kingdom_depths_serial_v1';
export const DEPTHS_ENEMY_TYPES=Object.freeze(['hakkai:depths_entrance_warden','hakkai:depths_corridor_stalker','hakkai:depths_abyss_guardian']);
const LEVELS=Object.freeze([
 Object.freeze({name:'第一層・朽ちた入口',enemyName:'入口の石衛兵',enemies:Object.freeze(Array(3).fill(DEPTHS_ENEMY_TYPES[0])),health:1,strength:0,reward:3}),
 Object.freeze({name:'第二層・亡者の回廊',enemyName:'回廊の徘徊者',enemies:Object.freeze(Array(4).fill(DEPTHS_ENEMY_TYPES[1])),health:3,strength:1,reward:5}),
 Object.freeze({name:'第三層・深淵の間',enemyName:'深淵の守護者',enemies:Object.freeze(Array(5).fill(DEPTHS_ENEMY_TYPES[2])),health:6,strength:2,reward:10})
]);
export const depthLevel=i=>LEVELS[i];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<29999000);
const tag=id=>`hakkai_depths_${id}`;
const modes=[GameMode.Survival,GameMode.Adventure];
// Voluntary in-memory party for the current floor only. The set is not an
// access-control or damage-protection mechanism and is discarded on restart.
export const DEPTHS_PARTY_MAX=8;
export function setupKingdomDepths({world,system,form,safeNear,getTown,readTown,saveTown,otherActive=()=>false,notice=()=>{},report=()=>{}}){
 let fight,spawning=false;const orphans=new Map();
 function removeOrphan(e){try{if(e?.isValid)e.remove();}catch(err){report('地下遠征の残敵撤去',err);}try{if(!e?.isValid)orphans.delete(e?.id);else if(DEPTHS_ENEMY_TYPES.includes(e.typeId))orphans.set(e.id,e);}catch{}}
 function retryOrphans(){for(const e of orphans.values())removeOrphan(e);}
 function load(){
  const raw=world.getDynamicProperty(DEPTHS_KEY);if(raw===undefined)return;
  if(typeof raw!=='string')throw Error('invalid depths record');const c=JSON.parse(raw);
  if(!c||c.v!==1||!Number.isSafeInteger(c.id)||c.id<1||typeof c.charter!=='string'||c.charter.length>1024||typeof c.owner!=='string'||!c.owner||c.dimension!=='minecraft:overworld'||!coord(c.bell)||!Array.isArray(c.floors)||c.floors.length<1||c.floors.length>3||!c.floors.every(coord)||!Number.isInteger(c.cleared)||c.cleared<0||c.cleared>3||!['ready','combat','complete'].includes(c.phase)||c.cleared>0&&c.floors.length!==3||c.phase==='complete'&&c.cleared!==3||c.phase==='ready'&&c.cleared===3||c.phase==='combat'&&(c.cleared>=3||c.floors.length!==3))throw Error('invalid depths record');
  for(let i=0;i<c.floors.length;i++)if(dist(c.floors[i],c.bell)>512||i>0&&(c.floors[i].y>c.floors[i-1].y-5||dist(c.floors[i],c.floors[i-1])>256))throw Error('invalid floor positions');
  return c;
 }
 const save=c=>world.setDynamicProperty(DEPTHS_KEY,c===undefined?undefined:JSON.stringify(c));
 function serial(){const n=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(n)||n<0||n>=Number.MAX_SAFE_INTEGER)throw Error('invalid depths serial');world.setDynamicProperty(SERIAL,n+1);return n+1;}
 const charterSame=c=>world.getDynamicProperty(KINGDOM_KEY)===c.charter;
 function validPlayer(p,at){try{return p?.isValid&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode())&&p.dimension.id==='minecraft:overworld'&&coord(at)&&dist(p.location,at)<=7&&p.dimension.isChunkLoaded(at)&&p.dimension.getBlock(at)?.typeId==='minecraft:lodestone';}catch{return false;}}
 function cleanup(c){const d=world.getDimension(c.dimension);for(const e of d.getEntities({tags:[DEPTHS_TAG,tag(c.id)]}))if(e.isValid)e.remove();}
 function recover(){const c=load();if(!c||c.phase!=='combat'||fight)return;cleanup(c);save({...c,phase:'ready'});}
 function tell(f,text){for(const p of f.d.getPlayers({location:f.at,maxDistance:32}))try{if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}
 function register(p,at){
  try{
   if(!validPlayer(p,at)||fight)return 'invalid';const existing=load();
   if(!existing){const {raw,value}=readKingdomCharter(world);if(!value||value.dimension!==p.dimension.id||value.owner!==p.id||dist(value.bell,at)>512)return 'charter';
    save({v:1,id:serial(),charter:raw,owner:p.id,dimension:p.dimension.id,bell:{...value.bell},floors:[{...at}],cleared:0,phase:'ready'});return 'ok';}
   if(!charterSame(existing)||existing.owner!==p.id||existing.phase!=='ready'||existing.cleared||existing.floors.length>=3||dist(existing.bell,at)>512)return 'invalid';
   const prior=existing.floors.at(-1);if(at.y>prior.y-5||dist(prior,at)>256)return 'floor';
   save({...existing,floors:[...existing.floors,{...at}]});return 'ok';
  }catch(err){report('地下遠征の登録',err);return 'error';}
 }
 function start(p,at){
  try{
   retryOrphans();recover();const c=load();if(orphans.size||!c||fight||otherActive()||!charterSame(c)||c.phase!=='ready'||c.floors.length!==3||!validPlayer(p,at)||dist(at,c.floors[c.cleared])!==0||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return false;
   const d=p.dimension;if(d.getEntities({families:['villager'],location:at,maxDistance:24,closest:1}).length)return false;
   if(typeof p.id!=='string'||!p.id||p.id.length>256)return false;
   save({...c,phase:'combat'});fight={c,d,at:{...at},floor:c.cleared,participants:new Set([p.id]),pending:LEVELS[c.cleared].enemies.slice(),enemies:new Map(),attack:{next:system.currentTick+140},next:system.currentTick+100,warningUntil:system.currentTick+100,deadline:system.currentTick+7200,emptySince:undefined,failures:0,outcome:undefined};
   tell(fight,`§c${LEVELS[fight.floor].name}：5秒後に階層の守り手が現れます。協力する人は磁石で参加。参加しない人も被害を受けます。`);return true;
  }catch(err){report('地下遠征開始',err);return false;}
 }
 // Participation is voluntary and only changes this floor's in-memory set.
 // It does not protect bystanders, record damage, or guarantee a reward.
 function changeParty(p,at,joining,expected=fight){
  try{
   const f=fight;if(!f||f!==expected||f.outcome||typeof joining!=='boolean'||typeof p?.id!=='string'||!p.id||p.id.length>256||dist(at,f.at)!==0)return 'invalid';
   const raw=world.getDynamicProperty(DEPTHS_KEY),c=load();
   if(!c||c.id!==f.c.id||c.phase!=='combat'||c.cleared!==f.floor||!charterSame(c)||!validPlayer(p,at))return 'invalid';
   if(fight!==f||f.outcome||world.getDynamicProperty(DEPTHS_KEY)!==raw||!charterSame(c)||!validPlayer(p,at))return 'invalid';
   if(joining){if(f.participants.has(p.id))return 'already';if(f.participants.size>=DEPTHS_PARTY_MAX)return 'full';f.participants.add(p.id);return 'joined';}
   if(!f.participants.has(p.id))return 'not_joined';f.participants.delete(p.id);return 'left';
  }catch(err){report('地下遠征の参加',err);return 'error';}
 }
 function presentParty(f){
  return f.d.getPlayers({location:f.at,maxDistance:24}).filter(p=>{
   try{return p?.isValid&&p.typeId==='minecraft:player'&&f.participants.has(p.id)&&p.dimension.id===f.d.id&&modes.includes(p.getGameMode())&&dist(p.location,f.at)<=24;}catch{return false;}
  });
 }
 function spawn(f,t){
  for(const [x,z] of [[5,0],[-5,0],[0,5],[0,-5],[5,5],[-5,-5]]){
   const q={x:f.at.x+x,y:f.at.y,z:f.at.z+z};if(!f.d.isChunkLoaded(q))continue;const at=safeNear(f.d,q,2);
   if(!at||!f.d.isChunkLoaded(at)||dist(at,f.at)>12||f.d.getPlayers({location:at,maxDistance:4}).length||f.d.getEntities({families:['villager'],location:at,maxDistance:12}).length)continue;
   let e;try{
    spawning=true;e=f.d.spawnEntity(f.pending[0],at);if(!e?.isValid)throw Error('invalid spawned entity');e.addTag(DEPTHS_TAG);e.addTag(tag(f.c.id));
    e.nameTag=`§c${LEVELS[f.floor].enemyName}`;e.addEffect('health_boost',12000,{amplifier:LEVELS[f.floor].health,showParticles:false});e.addEffect('strength',12000,{amplifier:LEVELS[f.floor].strength,showParticles:false});e.addEffect('fire_resistance',12000,{showParticles:false});
    const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(h.effectiveMax);
    f.enemies.set(e.id,e);f.pending.shift();f.next=t+30;return true;
   }catch(err){if(e)removeOrphan(e);report('地下遠征の召喚',err);return false;}finally{spawning=false;}
  }return false;
 }
 const personalBits=readDepthsPersonal;
 function recordVictors(f){
  // Called only after the shared floor is verifiably committed. Best effort:
  // player properties and the world record cannot be committed atomically.
  for(const {id,player} of f.victors??[])try{
   const p=player;if(!p?.isValid||p.id!==id||p.typeId!=='minecraft:player'||!modes.includes(p.getGameMode()))continue;
   const before=personalBits(p),after=before|(1<<f.floor);if(before===after)continue;
   const c=load();if(!c||c.id!==f.c.id||c.charter!==f.c.charter||c.cleared!==f.floor+1||!['ready','complete'].includes(c.phase)||!p.isValid||p.id!==id||!modes.includes(p.getGameMode())||personalBits(p)!==before)continue;
   p.setDynamicProperty(DEPTHS_PERSONAL_KEY,after);
   if(personalBits(p)!==after)throw Error('personal record write not confirmed');
   notice(p,`§b個人の地下遠征記録：${LEVELS[f.floor].name}を記録しました`);
  }catch(err){report('地下遠征の個人記録',err);try{notice(player,'§e個人の地下遠征記録を確認できませんでした');}catch{}}
 }
 function end(outcome,victors=[]){if(!fight||fight.outcome)return;fight.outcome=outcome;if(outcome==='victory')fight.victors=victors.map(player=>({id:player.id,player}));tell(fight,outcome==='victory'?'§aこの階層の守り手を撃退！ 結果を保存します。':'§e遠征を中断。階層はクリアになりません。');}
 function finish(){const f=fight;if(!f?.outcome||f.settling)return;f.settling=true;try{
  cleanup(f.c);const c=load();if(!c||c.id!==f.c.id)throw Error('depths record changed');
  // A write may have applied despite throwing; recognize already committed
  // progress before checking a charter that may have since been dissolved.
  if(f.outcome==='victory'&&c.cleared===f.floor+1&&['ready','complete'].includes(c.phase)){recordVictors(f);fight=undefined;return;}
  if(f.outcome==='victory'&&!charterSame(c))f.outcome='interrupted';
  if(f.outcome==='interrupted'&&c.phase==='ready'&&c.cleared===f.floor){fight=undefined;return;}
  if(c.phase!=='combat'||c.cleared!==f.floor)throw Error('depths state changed');
  if(f.outcome==='victory'){
   if(!charterSame(c))throw Error('charter changed');const town=getTown(f.d,c.bell);if(!town)throw Error('home unavailable');const old=readTown(town),token=`${c.id}:${f.floor}`;
   if(old.depthsReward!==token){if(!Number.isSafeInteger(old.goods)||old.goods<0||old.goods>200)throw Error('invalid stock');saveTown(town,{...old,goods:Math.min(200,old.goods+LEVELS[f.floor].reward),depthsReward:token});}
   const cleared=f.floor+1;save({...c,cleared,phase:cleared===3?'complete':'ready'});
   const committed=load();if(!committed||committed.id!==f.c.id||committed.cleared!==cleared||!['ready','complete'].includes(committed.phase))throw Error('floor progress not confirmed');
   recordVictors(f);tell(f,`§6本拠の備蓄に最大${LEVELS[f.floor].reward}を補充しました（上限200）。`);
  }else save({...c,phase:'ready'});
  fight=undefined;
 }catch(err){report('地下遠征の結果',err);}finally{f.settling=false;}}
 function leave(id){if(typeof id==='string')fight?.participants.delete(id);}
 function onDeath({deadEntity}){if(fight?.enemies.has(deadEntity?.id))fight.enemies.delete(deadEntity.id);if(deadEntity?.typeId==='minecraft:player')leave(deadEntity.id);}
 // Exclusive types may have failed before their tags were written. A loaded
 // untracked instance is never adopted into a fight, even if manually summoned.
 // Tagged legacy vanilla enemies are still cleaned up after an upgrade.
 function onLoad(e){try{if(e?.isValid&&!spawning&&!fight?.enemies.has(e.id)&&(DEPTHS_ENEMY_TYPES.includes(e.typeId)||e.hasTag(DEPTHS_TAG)))removeOrphan(e);}catch(err){report('地下遠征の残敵',err);}}
 function attackAllowed(f){try{
  const c=load();return fight===f&&!f.outcome&&!!c&&world.getDynamicProperty(DEPTHS_KEY)===JSON.stringify({...f.c,phase:'combat'})&&charterSame(c)&&f.d.isChunkLoaded(f.at)&&f.d.getBlock(f.at)?.typeId==='minecraft:lodestone'&&world.getDifficulty()!==Difficulty.Peaceful&&world.gameRules.doMobSpawning&&system.currentTick<f.deadline;
 }catch{return false;}}
 function tick(t){try{
  retryOrphans();if(!fight){recover();return;}const f=fight;if(f.outcome){finish();return;}
  if(orphans.size){end('interrupted');return;}
  const c=load();if(!c||c.id!==f.c.id||c.phase!=='combat'||!charterSame(c)||!f.d.isChunkLoaded(f.at)||f.d.getBlock(f.at)?.typeId!=='minecraft:lodestone'||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=f.deadline){end('interrupted');return;}
  const party=presentParty(f),present=party.length>0;
  if(!present){f.emptySince??=t;if(t-f.emptySince>=600){end('interrupted');return;}}else f.emptySince=undefined;
  for(const e of f.enemies.values())if(!e.isValid){end('interrupted');return;}
  // Reuse existing particles: a bounded ring makes the pre-fight warning
  // visible without touching terrain, adding entities or changing combat.
  if(t<f.warningUntil&&t%20===0)for(let i=0;i<8;i++)try{const a=i*Math.PI/4;f.d.spawnParticle('hakkai:wind_burst',{x:f.at.x+.5+Math.cos(a)*3,y:f.at.y+1,z:f.at.z+.5+Math.sin(a)*3});}catch{}
  if(present&&f.pending.length&&f.enemies.size<3&&t>=f.next){if(!spawn(f,t)){f.next=t+40;if(++f.failures>=15)end('interrupted');}else f.failures=0;}
  // Isolated special controller: a failed visual/raycast must not end or win
  // the expedition. Its own guard rechecks fight, charter and game rules.
  if(!f.outcome)try{tickDepthsAttack(f,t,party,()=>attackAllowed(f),{notice,report});}catch(err){report('地下遠征の特殊攻撃',err);}
  if(!f.pending.length&&!f.enemies.size){const victors=presentParty(f);end(victors.length?'victory':'interrupted',victors);}
 }catch(err){report('地下遠征進行',err);if(fight)end('interrupted');}}
 async function open(p,at){try{
  if(!validPlayer(p,at))return;recover();const first=load(),raw=world.getDynamicProperty(DEPTHS_KEY);
  if(!first){const answer=await form(p,'§6地下遠征の入口','国の登録者が、オーバーワールドの3つの自分たちの部屋に磁石を置き、時渡りの羅針盤を持ってしゃがんで使います。各階は前の階より5ブロック以上低くしてください。部屋や通路は自動生成しません。ここを第一層に登録しますか？',[['登録する'],['戻る']]);
   if(answer===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw)notice(p,register(p,at)==='ok'?'§a第一層を登録。次は5ブロック以上低い部屋の磁石を使ってください':'§e国の登録者・距離・位置を確認してください');return;}
  if(!charterSame(first)){
   if(first.owner!==p.id||fight)return notice(p,'§e元の国の登録が見つかりません。登録者は戦闘終了後に記録を解除できます');
   const answer=await form(p,'元の国が見つかりません','元の国の登録が変わったため、この遠征は使えません。登録者は階層の記録を解除できます。部屋や磁石は残ります。',[['記録を解除'],['戻る']]);
   if(answer===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&!fight){save(undefined);notice(p,'§a遠征の登録を解除しました');}return;
  }
  if(first.floors.length<3){const next=first.floors.length+1,answer=await form(p,'§6地下遠征の階層登録',`現在 ${first.floors.length}/3層。ここを第${next}層に登録します。前の階から256ブロック以内・5ブロック以上低く、本拠から512ブロック以内。既存のブロックは変更しません。`,[['この磁石を登録'],['登録を解除'],['戻る'],['登録済み階層を確認']]);
   if(answer===3){
    if(!validPlayer(p,at)||world.getDynamicProperty(DEPTHS_KEY)!==raw||!charterSame(first))return;
    const loc=p.location,rows=first.floors.map((q,i)=>{let state='未読込または確認不可';try{if(p.dimension.isChunkLoaded(q))state=p.dimension.getBlock(q)?.typeId==='minecraft:lodestone'?'磁石を確認':'磁石なし';}catch{}
     const dx=q.x+.5-loc.x,dz=q.z+.5-loc.z,d=Math.round(Math.hypot(dx,dz));let direction='足元付近';if(d>=2)direction=['東','南東','南','南西','西','北西','北','北東'][(Math.round(Math.atan2(dz,dx)/(Math.PI/4))+8)%8];return `${LEVELS[i].name}｜${state}\nX ${q.x} Y ${q.y} Z ${q.z}、${direction}へ水平約${d}ブロック`;});
    if(!validPlayer(p,at)||world.getDynamicProperty(DEPTHS_KEY)!==raw||!charterSame(first))return;
    return form(p,'登録済み階層',`${rows.join('\n\n')}\n表示時の情報です。未読込と不在は区別できず、通路・足場・安全は保証しません。`,[['戻る']]);
   }
   if(answer===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw)notice(p,register(p,at)==='ok'?`§a第${next}層を登録しました`:'§e登録者・距離・高さ・場所を確認してください');
   if(answer===1&&first.owner===p.id&&!fight&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw){const confirm=await form(p,'登録を解除？','階層登録だけを消します。部屋と磁石は残ります。',[['解除'],['戻る']]);if(confirm===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&!fight){save(undefined);notice(p,'§a遠征の登録を解除しました');}}return;}
  const floor=first.cleared,where=first.floors[floor],status=first.phase==='complete'?'全3層突破':`${LEVELS[floor].name}：${where.x}, ${where.y}, ${where.z}`;
  const displayedFight=fight;
  const answer=await form(p,'§c地下遠征',`${status}\nクリア ${floor}/3。各階の磁石まで歩き、順番に挑戦します。階層固有の守り手が最大3体ずつ実際に出現し、周囲の人・建物や村人に被害が起こり得ます。読込済みの村人が近いと開始できません。敵が出現できる床と空間が必要です。戦闘中はこの階の磁石で協力参加・辞退できます。全員の了承とバックアップが必要です。`,[['§cこの階層に挑戦'],['登録を解除'],['新しい遠征を始める'],['§e戦闘を中断'],['戻る'],['階層と戦況を確認'],['協力参加・辞退'],['自分の遠征記録'],['発見資料の図鑑']]);
  if(!validPlayer(p,at)||world.getDynamicProperty(DEPTHS_KEY)!==raw||!charterSame(first))return;
  if(answer===8)return await showDepthsGallery(p,{form,notice,eligible:()=>validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&charterSame(first)});
  if(answer===7){
   const bits=personalBits(p),rows=LEVELS.map((level,i)=>`${bits&(1<<i)?'§a◆ 記録済み':'§7◇ 未記録'}｜${level.name}`).join('\n');
   if(!validPlayer(p,at)||world.getDynamicProperty(DEPTHS_KEY)!==raw||!charterSame(first))return;
   return form(p,'§b自分の地下遠征記録',`${rows}\n\nこのワールドで各階の勝利時に近くにいた参加者の記録です。国ごとの履歴や討伐数ではありません。国の勝利が保存された後に個別保存を試みるため、退出や保存失敗・再起動で記録されない場合があります。アイテム報酬はありません。`,[['戻る']]);
  }
  if(answer===6){
   const f=displayedFight;if(!f||fight!==f||f.outcome||dist(at,f.at)!==0)return notice(p,'§e戦闘中の階層の磁石で操作してください');
   const joined=f.participants.has(p.id);
   const confirm=await form(p,'地下遠征の協力',`現在 ${f.participants.size}/${DEPTHS_PARTY_MAX}人が参加中。開始者は自動参加。参加者が24ブロック以内にいない間は敵の追加出現が止まり、30秒で中断。参加者が近くにいる状態で倒し切ると本拠の備蓄が増えます。参加しない人も敵の被害を受けます。参加は階層ごと、死亡・退出・再起動で解除。個人報酬や保護はありません。`,[[joined?'辞退する':'参加する'],['戻る']]);
   if(confirm===0&&world.getDynamicProperty(DEPTHS_KEY)===raw){const result=changeParty(p,at,!joined,f);notice(p,({joined:'§a協力参加しました',left:'§e協力を辞退しました',full:'§e参加枠が満員です',already:'§eすでに参加中です',not_joined:'§e参加していません'})[result]??'§e戦況が変わったため操作できません');}return;
  }
  if(answer===5){
   // A read-only snapshot of registered positions and the running fight.
   // No chunks are loaded, and an absent/unloaded lodestone is not repaired.
   const loc=p.location;const rows=first.floors.map((q,i)=>{
    let block='未読込または確認不可';try{if(p.dimension.isChunkLoaded(q))block=p.dimension.getBlock(q)?.typeId==='minecraft:lodestone'?'磁石を確認':'磁石なし';}catch{}
    const x=q.x+.5-loc.x,z=q.z+.5-loc.z,d=Math.round(Math.hypot(x,z));let dir='足元付近';if(d>=2)dir=['東','南東','南','南西','西','北西','北','北東'][(Math.round(Math.atan2(z,x)/(Math.PI/4))+8)%8];
    const phase=i<first.cleared?'突破済み':i===first.cleared&&first.phase!=='complete'?'次の階':'未到達';
    return `${LEVELS[i].name}｜${phase}｜${block}\nX ${q.x} Y ${q.y} Z ${q.z}、${dir}へ水平約${d}ブロック`;
   });
   const f=fight?.c.id===first.id?fight:undefined;
   const battle=f?`\n戦闘中：未出現 ${f.pending.length}、追跡中 ${f.enemies.size}、参加 ${f.participants.size}/${DEPTHS_PARTY_MAX}人${f.outcome?'、結果処理中':''}。`:(first.phase==='combat'?'\n戦況を確認できません。':'');
   return form(p,'§6階層と戦況',`${rows.join('\n\n')}${battle}\nこれは表示時の登録座標・確認結果で、通路、足場、安全、敵の位置を保証しません。未読込と不在は区別できません。`,[['戻る']]);
  }
  if(answer===0){if(first.phase!=='ready'||dist(at,where)!==0)return notice(p,'§e次の階層の磁石で挑戦してください');
   const confirm=await form(p,'§4階層に挑戦？',`${LEVELS[floor].name}。5秒後に階層固有の守り手が出現。倒すと本拠の備蓄が最大${LEVELS[floor].reward}増えます。実際に戦い、周囲にも危険があります。`,[['§4了承して挑戦'],['戻る']]);
   if(confirm===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw)notice(p,start(p,at)?'§c遠征開始':'§e開始できません。村人・難易度・戦争・位置を確認してください');return;}
  if(answer===1&&first.owner===p.id&&!fight&&first.phase!=='combat'){const confirm=await form(p,'遠征の登録を解除？','階層と進捗の登録のみ消します。部屋や磁石は残り、備蓄も消えません。',[['解除'],['戻る']]);if(confirm===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&!fight){save(undefined);notice(p,'§a遠征の登録を解除しました');}return;}
  if(answer===2&&first.owner===p.id&&!fight&&first.phase==='complete'){const confirm=await form(p,'新しい遠征？','同じ3つの階層を最初から再挑戦します。',[['再挑戦'],['戻る']]);if(confirm===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&!fight){save({...first,id:serial(),cleared:0,phase:'ready'});notice(p,'§a第一層から再挑戦できます');}return;}
  if(answer===3&&fight&&dist(at,fight.at)===0){const current=fight,confirm=await form(p,'戦闘を中断？','この階層はクリアになりません。遠征の敵は読み込まれた時に撤去されます。',[['中断する'],['戻る']]);if(confirm===0&&validPlayer(p,at)&&world.getDynamicProperty(DEPTHS_KEY)===raw&&fight===current)end('interrupted');}
 }catch(err){report('地下遠征の画面',err);notice(p,'§e地下遠征を開けません。記録を確認してください');}}
 return {load,register,start,changeParty,leave,tick,onDeath,onLoad,open,active:()=>Boolean(fight),isSpawning:()=>spawning,isEnemy:e=>Boolean(fight?.enemies.has(e?.id))};
}
