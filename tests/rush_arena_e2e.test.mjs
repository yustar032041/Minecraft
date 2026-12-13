// エンドレス闘技場の通し試験。実機で「管理者を倒したのに機能しない」の報告を受け、
// 記録→資格→開始→湧き→突破→次の波→終了保存の鎖をスタブで通しで走らせる。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameMode,Difficulty} from '@minecraft/server';
import {createGuardianMultiplayer} from '../addons/hakkai/BehaviorPack/scripts/guardian_multiplayer.js';
import {awardCoopBoss} from '../addons/hakkai/BehaviorPack/scripts/boss_rewards.js';
import {rushEligibility,rushPartyEligibility} from '../addons/hakkai/BehaviorPack/scripts/rush_eligibility.js';
import {setupRushArena,ARENA_HALF,ARENA_LOW,ARENA_HIGH} from '../addons/hakkai/BehaviorPack/scripts/rush_arena.js';
import {playerAttacker} from '../addons/hakkai/BehaviorPack/scripts/friendly_fire.js';

function makePlayer(id,x=0.5,z=0.5){
 const p={id,name:id,typeId:'minecraft:player',isValid:true,location:{x,y:80,z},dimension:{id:'hakkai:warden_arena'},
  _dp:{},messages:[],
  getGameMode(){return GameMode.Survival;},
  getDynamicProperty(k){return this._dp[k];},
  setDynamicProperty(k,v){if(v===undefined)delete this._dp[k];else this._dp[k]=v;},
  getComponent(c){return c==='minecraft:health'?{currentValue:20,effectiveMax:20,setCurrentValue(){}}:undefined;},
  sendMessage(t){this.messages.push(String(t));},
  playMusic(){},stopMusic(){}};
 return p;
}
let serial=0;
function makeEntity(typeId,loc){
 const e={id:`ent${++serial}`,typeId,isValid:true,location:loc,dimension:loc.dimension??{id:'hakkai:warden_arena'},_tags:[],_dp:{},
  addTag(t){this._tags.push(t);},hasTag(t){return this._tags.includes(t);},
  getDynamicProperty(k){return this._dp[k];},setDynamicProperty(k,v){if(v===undefined)delete this._dp[k];else this._dp[k]=v;},
  getComponent(){return undefined;},remove(){this.isValid=false;}};
 return e;
}
function makeWorld(players){
 const dp=new Map();
 return {dp,
  getDynamicProperty:k=>dp.get(k),
  setDynamicProperty:(k,v)=>{if(v===undefined)dp.delete(k);else dp.set(k,v);},
  getDifficulty:()=>Difficulty.Hard,
  getAllPlayers:()=>players};
}
function makeDim(players){
 const entities=[];
 const d={id:'hakkai:warden_arena',entities,
  isChunkLoaded:()=>true,
  getBlock(q){return {isAir:q.y>79,typeId:'hakkai:warden_arena_stone',isLiquid:false,isLiquidBlocking:()=>true};},
  getEntities(f){if(!f)return[...entities];return entities.filter(e=>e.isValid&&(!f.type||e.typeId===f.type)&&!(f.excludeTypes||[]).includes(e.typeId)&&(!f.location||Math.hypot(e.location.x-f.location.x,e.location.y-f.location.y,e.location.z-f.location.z)<=f.maxDistance));},
  getPlayers(f){if(!f||!f.location)return[...players];return players.filter(p=>Math.hypot(p.location.x-f.location.x,p.location.z-f.location.z)<=f.maxDistance);},
  spawnEntity(type,pos){const e=makeEntity(type,pos);entities.push(e);return e;}};
 return d;
}
function makeRush({world,dim,players,forms}){
 const logs={notice:[],report:[],broadcast:[]};
 const rush=setupRushArena({world,system:{currentTick:0},safe:(d,l)=>l.y>=79&&l.y<=81,form:async()=>forms.shift()??0,
  notice:(p,t)=>logs.notice.push(t),report:(w,e)=>logs.report.push(w+':'+e),musicMuted:()=>true,beforeMusic:()=>{},
  cleanupBoss:()=>{},restoreResources:()=>{},damageEventsAvailable:()=>true});
 return {rush,logs};
}

test('討伐の記録は entityHurt の参加記録→死亡→付与で付く',()=>{
 const p=makePlayer('hero');
 const dim=makeDim([p]);p.dimension=dim;
 const warden=makeEntity('hakkai:time_warden',{x:0.5,y:80,z:-6.5});
 const bossMultiplayer=createGuardianMultiplayer({spectator:GameMode.Spectator,tracked:e=>e.typeId==='hakkai:time_warden'});
 bossMultiplayer.record(warden,{damagingEntity:p},10,100);
 const players=bossMultiplayer.participants(warden,{damagingEntity:p},300);
 assert.deepEqual(players.map(x=>x.id),['hero']);
 awardCoopBoss(warden,players,{property:(e,k,v)=>e.setDynamicProperty('hakkai:'+k,v),giveStatus:()=>'ok',ItemStack:class{},report:()=>{}});
 assert.equal(p.getDynamicProperty('hakkai:time_warden_clear'),1);
});


test('剣技の刃実体での攻撃も所有者に帰属し討伐記録が立つ',()=>{
 const p=makePlayer('blademaster');
 const dim=makeDim([p]);p.dimension=dim;
 const warden=makeEntity('hakkai:time_warden',{x:0.5,y:80,z:-6.5,dimension:dim});
 const blade=makeEntity('hakkai:warden_sword_3',{x:3.5,y:81,z:-6.5,dimension:dim});
 blade.setDynamicProperty('hakkai:warden_blade_owner',p.id);
 const a=playerAttacker({damagingEntity:blade});
 assert.equal(a?.id,p.id,'刃実体の攻撃は所有者に帰属する');
 const bossMultiplayer=createGuardianMultiplayer({spectator:GameMode.Spectator,tracked:e=>e.typeId==='hakkai:time_warden',resolveAttacker:playerAttacker});
 bossMultiplayer.record(warden,{damagingEntity:blade},15,100);
 const players=bossMultiplayer.participants(warden,{damagingEntity:p},300);
 assert.deepEqual(players.map(x=>x.id),['blademaster']);
 awardCoopBoss(warden,players,{property:(e,k,v)=>e.setDynamicProperty('hakkai:'+k,v),giveStatus:()=>'ok',ItemStack:class{},report:()=>{}});
 assert.equal(p.getDynamicProperty('hakkai:time_warden_clear'),1);
});


test('管理者の帳簿は進行処理と報酬処理の二重呼び出しでも同じ参加者を返す',()=>{
 const p1=makePlayer('alpha'),p2=makePlayer('beta',3.5);
 const warden=makeEntity('hakkai:time_warden',{x:0.5,y:80,z:-6.5});
 const mp=createGuardianMultiplayer({spectator:GameMode.Spectator,tracked:e=>e.typeId==='hakkai:time_warden'});
 mp.record(warden,{damagingEntity:p1},30,100);
 mp.record(warden,{damagingEntity:p2},20,120);
 const first=mp.participants(warden,{damagingEntity:p1},300);
 assert.deepEqual(first.map(x=>x.id),['alpha','beta']);
 // 実機の entityDie の順: 進行の討判定が先に帳簿を清算し、報酬処理がもう一度 participants を呼ぶ。
 // v2.2.2 以前は二度目が空を返し、管理者・八界王・終焉の主の討伐記録と報酬が誰にも付かなかった。
 const second=mp.participants(warden,{damagingEntity:p1},301);
 assert.deepEqual(second.map(x=>x.id),['alpha','beta'],'二度目の呼び出しでも参加者が消えない');
 awardCoopBoss(warden,second,{property:(e,k,v)=>e.setDynamicProperty('hakkai:'+k,v),giveStatus:()=>'ok',ItemStack:class{},report:()=>{}});
 assert.equal(p1.getDynamicProperty('hakkai:time_warden_clear'),1);
 assert.equal(p2.getDynamicProperty('hakkai:time_warden_clear'),1);
});

test('討伐記録があれば資格を満たし・開始から第2ウェーブまで進む',async()=>{
 const p=makePlayer('hero');
 const dim=makeDim([p]);p.dimension=dim;
 const world=makeWorld([p]);
 const {rush,logs}=makeRush({world,dim,players:[p],forms:[0]}); // open→挑戦開始
 p.setDynamicProperty('hakkai:time_warden_clear',1);
 assert.ok(rushEligibility(p).ok);
 assert.ok(rushPartyEligibility([p]).ok);
 assert.equal(rush.start(p),true);
 assert.ok(rush.active(),'開始できている');
 // 戦利品（落下物・経験値の玉）と倒れた実体が湧き地点に散らばっても挑戦は続く（実機の不具合対策）
 for(const [x,z] of [[0,-9],[9,-9],[-9,0],[9,9],[13,-13],[-13,0],[0,13],[-13,13]]){
  dim.entities.push(makeEntity('minecraft:item',{x:x+.5,y:80,z:z+.5,dimension:dim}));
  dim.entities.push(makeEntity('minecraft:xp_orb',{x:x+.5,y:81,z:z+.5,dimension:dim}));
  const corpse=makeEntity('minecraft:zombie',{x:x+.5,y:80,z:z+.5,dimension:dim});corpse.isValid=false;
  dim.entities.push(corpse);
 }
 // 敵を倒し切って次のウェーブへ（システム刻は自分で進める）
 const killed=new Set();
 const killAll=()=>{
  for(const e of [...dim.entities]){
   if(!e.isValid||killed.has(e.id))continue;
   if(e.typeId==='minecraft:item'||e.typeId==='minecraft:xp_orb')continue; // 戦利品は対象外
   killed.add(e.id);
   const ok=rush.onDeath({deadEntity:e,damageSource:{damagingEntity:p}});
   assert.equal(ok,true,'ウェーブの敵の死亡が処理される');
  }
 };
 let t=0,guard=0,waveSeen=[1];
 while(guard++<600){
  t+=10;
  rush.tick(t);
  if(dim.entities.some(e=>e.isValid))killAll();
  const m=logs.notice.join('|').match(/ウェーブ(\d+)：/g);
  if(m){const w=Number(m.at(-1).match(/(\d+)/)[1]);if(!waveSeen.includes(w))waveSeen.push(w);if(w>=2)break;}
 }
 assert.ok(waveSeen.includes(2),`第2ウェーブに進んだ（記録:${logs.notice.filter(s=>s.includes('ウェーブ')).join(' / ')}）[全notice:${logs.notice.join(' / ')}][report:${logs.report.join(';')}][entities:${dim.entities.length}]`);
 assert.equal(logs.report.length,0,`report は空（${logs.report.join(';')}）`);
 assert.equal(logs.notice.filter(s=>/召喚できないため|中断/.test(s)).length,0,'途中終了していない');
 // 終了して保存
 const {rush:r2,logs:l2}=makeRush({world,dim,players:[p],forms:[1,0]}); // open→挑戦終了→確認
 // 再開して終了フローを通す
 assert.equal(r2.start(p),true);
 r2.open(p);
 await new Promise(r=>setImmediate(r)); // フォーム応答（挑戦終了→確認）の解決を待つ
 r2.tick(t+=10); // 次の刻で finalize（記録保存＋チェックポイント消去）
 assert.equal(world.dp.get('hakkai:rush_pending_v1'),undefined,'チェックポイントは保存完了後に消える');
});

test('管理者の核があれば旧版の討伐でも記録を立て直して開始できる',()=>{
 const p=makePlayer('veteran');
 const dim=makeDim([p]);p.dimension=dim;
 const world=makeWorld([p]);
 const {rush,logs}=makeRush({world,dim,players:[p],forms:[0]});
 // インベントリに管理者の核（討伐の対価）を持っている
 p.getComponent=c=>c==='minecraft:inventory'?{container:{size:3,getItem(i){return i===0?{typeId:'hakkai:warden_core'}:undefined;}}}:c==='minecraft:health'?{currentValue:20,effectiveMax:20,setCurrentValue(){}}:undefined;
 assert.equal(rushEligibility(p).ok,true,'核を証拠に資格を満たす');
 assert.equal(rush.start(p),true,'核を証拠に開始できる');
 assert.equal(p.getDynamicProperty('hakkai:time_warden_clear'),1,'この世界に討伐記録が立つ');
 assert.ok(rush.active());
});

test('討伐記録がなければ開始を拒み・理由を表示する',()=>{
 const p=makePlayer('noob');
 const dim=makeDim([p]);p.dimension=dim;const world=makeWorld([p]);
 const {rush,logs}=makeRush({world,dim,players:[p],forms:[0]});
 assert.equal(rushEligibility(p).ok,false);
 assert.match(rushEligibility(p).reason,/討伐した記録/);
 assert.match(rushEligibility(p).reason,/管理者の核/,'修理道（管理者の核）の案内が理由に含まれる');
 assert.equal(rush.start(p),false);
 assert.ok(logs.notice.some(s=>s.includes('記録が必要')),`理由が表示される（${logs.notice.join(';')}）`);
});
