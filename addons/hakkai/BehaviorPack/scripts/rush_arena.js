import {GameMode,Difficulty} from '@minecraft/server';
import {WARDEN_DIMENSION} from './warden_arena.js';
import {playerAttacker} from './friendly_fire.js';
import {rushPartyEligibility} from './rush_eligibility.js';
import {setupRushSession} from './rush_session.js';
import {readRushRecords,saveRushResult,rushScorePage} from './rush_records.js';
import {setupRushMusic} from './rush_music.js';
import {wardenSwordOwnerId} from './warden_swords.js';
import {settleMissing} from './war_missing.js';

// Experimental one-party arena controller. All entity ownership is tracked by
// ID; no broad kill command and no changes to the arena blocks are performed.
const TAG='hakkai_rush_enemy',CHECKPOINT='hakkai:rush_pending_v1',SERIAL='hakkai:rush_serial_v1';
// 闘技場の殻は |x|,|z|=16（床 y79・天井 y96）。壁ぎわ（x=15.7 など）や
// ジャンプ・空中ダッシュ中も「中にいる」と数える。外に出ても AWAY_GRACE の間は離脱にしない。
// v2.2.2: 湧き地点を内側の 8 か所＋外側の 8 か所の 16 か所に増やし、戦利品（落下物・経験値の玉）
// が湧き地点を塞いで挑戦が続けられなくなるのを防ぐ（実機の不具合報告）。
export const ARENA_HALF=17,ARENA_LOW=76,ARENA_HIGH=100,AWAY_GRACE=200;
const POINTS=[[0,-9],[9,-9],[-9,-9],[9,0],[-9,0],[9,9],[-9,9],[0,0],[13,-13],[-13,-13],[13,13],[-13,13],[13,0],[-13,0],[0,13],[0,-13]];
export function setupRushArena({world,system,safe,form,notice,report=()=>{},musicMuted=()=>false,beforeMusic=()=>{},cleanupBoss=()=>{},restoreResources=()=>{},damageEventsAvailable=()=>false}){
 let run,cleanup=new Map(),nextSpawn=0,delay=0,spawnFailures=0;
 const music=setupRushMusic({isMuted:musicMuted,beforeStart:beforeMusic});
 function inside(p){try{const q=p.location;return p?.isValid&&p.dimension.id===WARDEN_DIMENSION&&[q.x,q.y,q.z].every(Number.isFinite)&&Math.abs(q.x)<=ARENA_HALF&&Math.abs(q.z)<=ARENA_HALF&&q.y>=ARENA_LOW&&q.y<ARENA_HIGH;}catch{return false;}}
 function playing(p){try{const h=p.getComponent?.('minecraft:health');return inside(p)&&p.getGameMode()===GameMode.Survival&&(!h||!Number.isFinite(h.currentValue)||h.currentValue>0);}catch{return false;}}
 function broadcast(text){for(const p of world.getAllPlayers())try{if(run?.ids.has(p.id)&&inside(p))notice(p,text,80);}catch{}}
 function broadcastResult(text){for(const p of world.getAllPlayers())try{if(run?.ids.has(p.id)&&p.isValid){notice(p,text,120);p.sendMessage?.(text);}}catch{}}
 function checkpoint(){
  const x=run.session.snapshot();world.setDynamicProperty(CHECKPOINT,JSON.stringify({runId:run.id,wave:x.wave,participants:x.participants}));
 }
 function removeOwned(e){if(e.isValid){cleanupBoss(e);e.remove();}}
 function prune(){for(const [id,e] of cleanup)try{removeOwned(e);cleanup.delete(id);}catch(err){report('エンドレス残敵の除去',err);}}
 function cleanupStale(d){
  // The tag is exclusive to this feature and is applied before enemy use.
  for(const e of d.getEntities({tags:[TAG]}))try{removeOwned(e);}catch{throw Error('残った敵を安全に片付けられません');}
 }
 function recover(){
  if(run)return false;
  const saved=world.getDynamicProperty(CHECKPOINT);
  if(saved!==undefined){
   const x=JSON.parse(String(saved));
   if(!x||typeof x.runId!=='string'||!/^rush-[1-9][0-9]*$/.test(x.runId))throw Error('invalid rush checkpoint');
   saveRushResult(world,x.participants,x.wave,x.runId);
   world.setDynamicProperty(CHECKPOINT,undefined);
  }
  return true;
 }
 function start(p){
  try{
   if(run||cleanup.size){notice(p,'§e前の挑戦を処理中です');return false;}
   if(!inside(p)||!damageEventsAvailable()){notice(p,'§e闘技場または戦闘イベントを利用できません');return false;}
   if(world.getDifficulty()===Difficulty.Peaceful){notice(p,'§eピースフルでは挑戦できません');return false;}
   const d=p.dimension;recover();cleanupStale(d);
   if(d.getEntities({type:'hakkai:time_warden'}).length){notice(p,'§e管理者との戦闘中は挑戦できません');return false;}
   const players=d.getPlayers().filter(x=>inside(x)&&x.getGameMode()!==GameMode.Spectator);
   const allowed=rushPartyEligibility(players);if(!allowed.ok){notice(p,'§e'+allowed.reason);return false;}
   if(!players.some(x=>x.id===p.id))return false;
   const old=world.getDynamicProperty(SERIAL),serial=old===undefined?0:old;
   if(!Number.isSafeInteger(serial)||serial<0||serial>=Number.MAX_SAFE_INTEGER)throw Error('run serial invalid');
   world.setDynamicProperty(SERIAL,serial+1);
   const session=setupRushSession(players.map(x=>({id:x.id,name:x.name}))),ids=new Set(players.map(x=>x.id));
   run={id:`rush-${serial+1}`,session,ids,dead:new Set(),entities:new Map(),bosses:new Set(),dimension:d,dirty:true,final:undefined,power:0,guard:0,draft:undefined};
   try{checkpoint();run.dirty=false;}catch(err){run=undefined;throw err;}
   nextSpawn=system.currentTick+40;delay=0;spawnFailures=0;
   broadcast(`§cエンドレス開始！ W1：${session.plan().label}。挑戦印から終了・記録できます`);return true;
  }catch(err){report('エンドレス開始',err);notice(p,'§e開始できません。記録や闘技場の状態を確認してください');return false;}
 }
 function endRun(message){
  if(!run||run.final)return false;
  run.final=run.session.finish();run.dirty=true;
  for(const [id,e] of run.entities)cleanup.set(id,e);run.entities.clear();
  const total=run.final.participants.reduce((sum,p)=>sum+p.score,0);
  broadcastResult(`§e${message} 到達W${run.final.wave} / チーム${total}点。記録を保存します。`);return true;
 }
 function finish(p){
  if(!participant(p))return false;
  return endRun('挑戦終了。');
 }
 function finalize(){
  if(!run?.final)return;
  try{
   // Store the newest result before atomically adding its ID to the ranking.
   // A replay of the checkpoint after a crash is idempotent by run ID.
   checkpoint();run.dirty=false;
   saveRushResult(world,run.final.participants,run.final.wave,run.id);
   world.setDynamicProperty(CHECKPOINT,undefined);
   broadcastResult('§6エンドレス記録を保存しました。挑戦印から記録表を確認できます。');run=undefined;
  }catch(err){report('エンドレス記録の保存',err);}
 }
 function healthMultiplier(id){
  const enemy=run?.entities.get(id);if(!enemy)return 1;
  const plan=run.session.plan();
  // Major bosses already have far more native health than ordinary mobs.
  return ['hakkai:eclipse_colossus','hakkai:time_warden'].includes(enemy.typeId)?Math.min(plan.healthMultiplier,plan.majorHealthMultiplier):plan.healthMultiplier;
 }
 function onHurt(e){
  if(!run||run.final||e.cancel)return;
  try{
   const target=e.hurtEntity,source=e.damageSource;
   if(run.entities.has(target?.id)){
    const p=playerAttacker(source);
    if(p&&(!playing(p)||!run.ids.has(p.id)||!run.session.snapshot().participants.some(x=>x.id===p.id&&x.active))){e.cancel=true;return;}
    if(Number.isFinite(e.damage)&&e.damage>0)e.damage=(e.damage*(p?1+run.power*.1:1))/healthMultiplier(target.id);
   }else if(target?.typeId==='minecraft:player'){
    let id=source?.damagingEntity?.id;
    if(!run.entities.has(id))try{id=source?.damagingProjectile?.getComponent('minecraft:projectile')?.owner?.id??source?.damagingEntity?.getComponent('minecraft:projectile')?.owner?.id;}catch{}
    if(!run.entities.has(id)){
     const owner=wardenSwordOwnerId(source?.damagingEntity);
     if(run.entities.get(owner)?.typeId==='hakkai:time_warden')id=owner;
    }
    if(run.entities.has(id)){
     const participant=playing(target)&&run.session.snapshot().participants.some(x=>x.id===target.id&&x.active);
     if(!participant){e.cancel=true;return;}
     if(Number.isFinite(e.damage)&&e.damage>0){
      const plan=run.session.plan(),type=run.entities.get(id)?.typeId;
      const multiplier=!run.bosses.has(id)?plan.mobDamageMultiplier:/^hakkai:guardian_[0-7]$/.test(type)?plan.guardianDamageMultiplier:plan.bossDamageMultiplier;
      e.damage=Math.min(10000,e.damage*multiplier*(1-run.guard*.1));
     }
    }
   }
  }catch(err){e.cancel=true;report('エンドレス被害判定',err);}
 }
 function onDeath({deadEntity,damageSource}){
  if(!run||run.final)return false;
  const id=deadEntity?.id;if(run.entities.has(id)){
   try{
    // Participant presence is checked at the actual final death, not only on
    // the next ten-tick controller pass. Departed players cannot earn clears.
    const online=new Set(world.getAllPlayers().filter(playing).map(p=>p.id));
    for(const member of run.session.snapshot().participants)if(member.active&&!online.has(member.id))run.session.leave(member.id);
    const attacker=playerAttacker(damageSource);run.session.enemyDied(id,attacker?.id);run.entities.delete(id);run.bosses.delete(id);run.dirty=true;return true;
   }
   catch(err){report('エンドレス得点',err);return false;}
  }
  if(deadEntity?.typeId==='minecraft:player'&&run.ids.has(id)&&run.session.leave(id)){
   run.dead.add(id);run.dirty=true;
   if(!run.session.snapshot().participants.some(x=>x.active))endRun(run.dead.size===run.ids.size?'全滅！':'参加者全員が死亡または離脱。');
  }
  return false;
 }
 function leave(id){music.clear(id);if(!run)return;if(run.session.leave(id))run.dirty=true;}
 function tick(t){
  prune();
  const players=world.getAllPlayers();
  if(!run){for(const p of players)music.update(p,false,t);return;}
  const snap=run.session.snapshot();
  for(const p of players)music.update(p,!run.final&&snap.participants.some(x=>x.id===p.id&&x.active)&&playing(p),t);
  if(run.final){finalize();return;}
  const online=new Set(players.filter(playing).map(p=>p.id));
  run.away??=new Map();
  for(const p of snap.participants){
   if(!p.active||online.has(p.id)){run.away.delete(p.id);continue;}
   // 一瞬だけ外に出た・体力の表示が遅れた等で離脱にしない。10秒続いたら離脱。
   const since=run.away.get(p.id);if(since===undefined){run.away.set(p.id,t);continue;}
   if(t-since>=AWAY_GRACE){run.away.delete(p.id);run.session.leave(p.id);run.dirty=true;}
  }
  if(!run.session.snapshot().participants.some(x=>x.active)){endRun(run.dead.size===run.ids.size?'全滅！':'参加者全員が死亡または離脱。');return;}
  if(world.getDifficulty()===Difficulty.Peaceful||run.dimension.getEntities({type:'hakkai:time_warden'}).some(e=>!run.entities.has(e.id))){endRun('挑戦を中断しました。');return;}
  // An entity removed without a death event must not silently award points or
  // leave an unwinnable wave. End and preserve the earned score instead.
  // 倒されずに消えた敵は、参照を取り直して少し待つ。戻らなければ得点を残して終了する。
  if(settleMissing(world,{get enemies(){return run.entities;},get missing(){return run.missing;},set missing(v){run.missing=v;}},t,{grace:100})){broadcast('§e敵が消えたため挑戦を終了します');run.final=run.session.finish();for(const [id,other] of run.entities)cleanup.set(id,other);run.entities.clear();return;}
  if(run.dirty)try{checkpoint();run.dirty=false;}catch(err){report('エンドレス途中記録',err);}
  const state=run.session.snapshot();
  if(!state.pending&&!state.live){
   if(!delay){
    delay=t+60;
    if(state.wave%5===0){run.draft={wave:state.wave,deadline:t+400,selected:false};delay=run.draft.deadline;broadcast(`§6W${state.wave}突破！ 20秒間、挑戦印から全員共通の祝福を一つ選べます`);}
    else broadcast(`§aウェーブ${state.wave}突破！`);
   }
   if(t>=delay){if(run.session.nextWave()){delay=0;run.draft=undefined;nextSpawn=t+20;run.dirty=true;broadcast(`§cウェーブ${run.session.plan().wave}：${run.session.plan().label}`);}else{run.final=run.session.finish();}}
   return;
  }
  if(!state.pending||t<nextSpawn)return;
  const enemy=run.session.peek(),d=run.dimension;
  // Major encounters are isolated after the wave's regular enemies.
  if(enemy.boss&&state.live)return;
  const big=enemy.type==='hakkai:eclipse_colossus',warden=enemy.type==='hakkai:time_warden';
  function fits(at){
   const r=big?3:warden?1:0,height=big?9:warden?3:2;
   for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
    const foot={x:at.x+x,y:at.y,z:at.z+z};
    if(!d.isChunkLoaded(foot)||!safe(d,foot))return false;
    for(let y=2;y<height;y++){const q={...foot,y:foot.y+y};if(!d.isChunkLoaded(q)||!d.getBlock(q)?.isAir)return false;}
   }
   return !d.getPlayers({location:at,maxDistance:big?6:4}).length
    // 戦利品（落下物・経験値の玉）と既に倒れた実体は湧きの邪魔にならない（実機の不具合対策）
    &&!d.getEntities({location:at,maxDistance:big?4:2,excludeTypes:['minecraft:player','minecraft:item','minecraft:xp_orb']}).filter(e=>e.isValid).length;
  }
  try{
   const pos=POINTS.map(([x,z])=>({x:x+.5,y:80,z:z+.5})).find(fits);
   if(!pos)throw Error('安全な召喚場所がない');
   const e=d.spawnEntity(enemy.type,pos);
   try{e.addTag(TAG);if(!run.session.spawnNext(e.id))throw Error('spawn registration failed');}
   catch(err){try{e.remove();}catch{}throw err;}
   run.entities.set(e.id,e);if(enemy.boss)run.bosses.add(e.id);spawnFailures=0;nextSpawn=t+15;
   if(enemy.boss)broadcast(`§4ウェーブ${state.wave}：${warden?'強化された時空の管理者':big?'強化された八界王':'強化された守護獣'}が出現！`);
  }catch(err){nextSpawn=t+20;if(++spawnFailures>=15){broadcast('§e召喚できないため挑戦を終了します');run.final=run.session.finish();for(const [id,e] of run.entities)cleanup.set(id,e);run.entities.clear();}report('エンドレス敵出現',err);}
 }
 function participant(p){return !!run&&!run.final&&playing(p)&&run.session.snapshot().participants.some(x=>x.id===p.id&&x.active);}
 function hudLine(p,t){
  if(!participant(p))return '';
  const x=run.session.snapshot(),plan=run.session.plan(),left=x.pending+x.live;
  const rest=run.draft&&!run.draft.selected&&t<run.draft.deadline?` §6祝福選択 ${Math.ceil((run.draft.deadline-t)/20)}秒`:'';
  return `§cW${x.wave} ${plan.label} 残${left} §f攻+${run.power*10}% 防${run.guard*10}%${rest}`;
 }
 function blessingToken(p){const draft=run?.draft;return participant(p)&&draft&&!draft.selected&&system.currentTick<draft.deadline?draft:undefined;}
 async function chooseBlessing(p,expected){
  const current=run,draft=current?.draft;
  if(expected&&draft!==expected)return;
  if(!participant(p)||!draft||draft.selected||system.currentTick>=draft.deadline){notice(p,'§e祝福を選べる時間ではありません');return;}
  const choice=await form(p,'§6節目の祝福',`W${draft.wave}突破！ 最初に選ばれた一つが生存参加者全員に適用。選ばなくても時間切れで次へ。刃・守は出所が分かる対象のダメージのみ。固有技などは対象外の場合あり。
§c刃 +${current.power*10}%（最大30%） §b守 ${current.guard*10}%軽減（最大30%）`,[['§c刃：与ダメージ+10%'],['§b守：被ダメージ10%軽減'],['§a癒：体力6・スタミナと魔力20回復'],['§7祝福を選ばず次へ'],['§8戻る']]);
  // An old form response must never affect a new run, another participant's
  // already-selected blessing, an expired window or a departed player.
  if(run!==current||run?.draft!==draft||draft.selected||system.currentTick>=draft.deadline||!participant(p))return;
  if(!Number.isInteger(choice)||choice<0||choice>3)return;
  if(choice===0&&current.power>=3||choice===1&&current.guard>=3){notice(p,'§eその祝福は最大です。別のものを選んでください');return;}
  draft.selected=true;
  if(choice===0)current.power++;
  else if(choice===1)current.guard++;
  else if(choice===2){
   for(const member of world.getAllPlayers())if(participant(member)){
    try{const hp=member.getComponent('minecraft:health');if(hp&&Number.isFinite(hp.currentValue)&&hp.currentValue>0&&Number.isFinite(hp.effectiveMax))hp.setCurrentValue(Math.min(hp.effectiveMax,hp.currentValue+6));}catch(err){report('エンドレス体力回復',err);}
    try{restoreResources(member,20);}catch(err){report('エンドレス資源回復',err);}
   }
  }
  const text=choice===0?`刃：与ダメージ+${current.power*10}%`:choice===1?`守：被ダメージ${current.guard*10}%軽減`:choice===2?'癒：生存参加者の体力と資源の回復を試行':'祝福なし';
  delay=system.currentTick+60;broadcast(`§6祝福：${text}。3秒後に次の波`);
 }
 async function openScoreboard(p){
  if(!p?.isValid)return;
  let records;
  try{if(!run)recover();records=readRushRecords(world);}catch(err){report('エンドレス順位',err);notice(p,'§eランキングを読み取れません');return;}
  while(p.isValid){
   const kind=await form(p,'§6エンドレス記録表','§7ワールド共通・スコア順。終了して保存された結果を表示します。',[['§e個人ランキング'],['§bチームランキング'],['§8閉じる']]);
   if(!p.isValid||kind!==0&&kind!==1)return;
   let page=0;const group=kind===0?'players':'teams';
   while(p.isValid){
    const view=rushScorePage(records,group,page);page=view.page;
    const selection=await form(p,kind===0?'§e個人ランキング':'§bチームランキング',view.body,[['§7前のページ'],['§7次のページ'],['§8種目に戻る'],['§8閉じる']]);
    if(!p.isValid||selection===undefined||selection===3)return;
    if(selection===0)page=Math.max(0,page-1);else if(selection===1)page=Math.min(view.pages-1,page+1);else if(selection===2)break;else return;
   }
  }
 }
 async function open(p){
  if(!inside(p))return notice(p,'§e闘技場内で挑戦してください');
  const openedRun=run,openedDraft=blessingToken(p),current=run?.session.snapshot(),total=current?.participants.reduce((n,x)=>n+x.score,0),mine=current?.participants.find(x=>x.id===p.id);
  const status=current?`現在：ウェーブ${current.wave} ${run.session.plan().label} / 残り${current.pending+current.live}体\n個人 ${mine?.score??0}点 / チーム合計 ${total}点\n祝福：攻+${run.power*10}%・防${run.guard*10}%${run.draft&&!run.draft.selected&&system.currentTick<run.draft.deadline?' / 選択受付中':''}`:'§7時空の管理者討伐後の高難度。参加者は開始時に闘技場にいる生存者です。';
  const choice=await form(p,'§cエンドレス闘技場',`${status}\n§7最後に倒した人の個人点を合計したものがチーム点。途中終了で記録確定。各人は死亡で離脱、全員の死亡・離脱で終了します。試作・実機未検証。`,[['§c挑戦開始'],['§e挑戦を終了して記録'],['§bランキング'],['§8戻る'],['§6節目の祝福を選ぶ']]);
  if(!inside(p))return;
  if(choice===0){if(run!==openedRun)return;return start(p);}
  if(choice===1){if(!openedRun||run!==openedRun||!participant(p))return notice(p,'§e参加中ではありません');const id=run.id;const confirm=await form(p,'§e挑戦終了','この時点のスコアを確定して終了しますか？',[['終了して記録'],['戻る']]);if(confirm===0&&run?.id===id&&inside(p))finish(p);return;}
  if(choice===4){if(!openedRun||run!==openedRun||!openedDraft||blessingToken(p)!==openedDraft)return;return chooseBlessing(p,openedDraft);}
  if(choice===2)return openScoreboard(p);
 }
 return {start,finish,tick,onHurt,onDeath,leave,open,openScoreboard,blessingToken,chooseBlessing,hudLine,active:()=>Boolean(run),isEnemy:id=>Boolean(run?.entities.has(id)),healthMultiplier,recover};
}
