// 進行のランタイム配線（v2.0.0 §10–§11): 欠片の授受・実績・称号・難易度と
// 終幕キャンペーンの整合を 1 か所にまとめる。すべての書き込みは検証してから
// 行い、表示の失敗が状態を壊さない。
// 純粋テストは records.js / shards.js / finale.js / difficulty.js を直接叩く。
import {readWallet,writeWallet,spend,gain,priceOf} from './shards.js';
import {newlyAchieved,titleOf,ACHIEVEMENTS} from './records.js';
import {chapterProgress,finaleEligible,FINALE_OFFERING} from './finale.js';
import {enemyScale,rewardScale,modeOf} from './difficulty.js';
import {mutantReward} from './tengai_bridge.js';

export const WALLET_KEY='hakkai:wallet_v1',COUNTERS_KEY='hakkai:record_counters_v1',ACH_KEY='hakkai:ach_done_v1';
export function readCounters(world,p){
 try{return JSON.parse(String(world.getDynamicProperty(COUNTERS_KEY)||'{}'))||{};}catch{return {};}
}
function countersKey(p){return `${p.id}`;}
// プレイヤーごとの台帳は動的プロパティに JSON で保存する（旧セーブは未設定＝初期値）。
export function countersOf(world,p){
 try{return JSON.parse(String(p.getDynamicProperty(COUNTERS_KEY)||'{}'))||{};}catch{return {};}
}
export function bumpCounter(world,p,key,n=1){
 const c=countersOf(world,p);c[key]=(c[key]|0)+Math.max(1,n);
 try{p.setDynamicProperty(COUNTERS_KEY,JSON.stringify(c));}catch{/* 表示だけ */}
 return c[key];
}
export function walletOf(world,p){return readWallet(p.getDynamicProperty(WALLET_KEY));}
export function saveWallet(world,p,w){try{p.setDynamicProperty(WALLET_KEY,writeWallet(w));}catch{/* 表示だけ */}}
// 欠片・核・印を渡す（難易度の報酬倍率を掛けてから加算）。渡した実際の数を返す。
export function awardShards(world,p,{shards=0,cores=0,seals=0},mode){
 const m=mode??modeOf(world),w=walletOf(world,p);
 const g={shards:Math.round(shards*rewardScale(m)),cores,seals};
 gain(w,g);saveWallet(world,p,w);
 return g;
}
// 欠片だけを定額払いする（終幕の納付など）。足りなければ false。
export function payShards(world,p,amount){
 const w=walletOf(world,p);
 if(w.shards<amount)return false;
 w.shards-=amount;saveWallet(world,p,w);return true;
}
// 支出（鍛冶・特殊弾・鐘・祭壇・印・最終武具の共通入口）。足りなければ false。
export function payFor(world,p,itemKey){
 const price=priceOf(itemKey);if(!price)return false;
 const w=walletOf(world,p);
 if(!spend(w,price))return false;
 saveWallet(world,p,w);return true;
}
// 変異体の討伐: 欠片＋変異の核＋実績（§10.7・§10.9)。
export function recordMutantKill(world,p,hpMul,mode){
 const r=mutantReward(hpMul,mode);
 const g=awardShards(world,p,{shards:r.shards,cores:r.cores},mode);
 bumpCounter(world,p,'mutants',1);
 const done=checkAchievements(world,p);
 return {shards:g.shards,cores:g.cores,achievements:done,title:titleOf(countersOf(world,p))};
}
// 実績の確認: 新規達成に欠片を与え、達成済み一覧を更新する。
export function checkAchievements(world,p,mode){
 const counters=countersOf(world,p);
 let done=[];try{done=JSON.parse(String(p.getDynamicProperty(ACH_KEY)||'[]'));}catch{done=[];}
 if(!Array.isArray(done))done=[];
 const fresh=newlyAchieved(counters,done);
 if(fresh.length){
  const w=walletOf(world,p);
  gain(w,{shards:fresh.reduce((n,a)=>n+a.reward,0)});
  saveWallet(world,p,w);
  try{p.setDynamicProperty(ACH_KEY,JSON.stringify(done.concat(fresh.map(a=>a.id))));}catch{/* 表示だけ */}
 }
 return fresh.map(a=>({id:a.id,name:a.name,reward:a.reward}));
}
// 終幕キャンペーンの章の進行表示と、最終決戦の挑戦可否。
export function campaignLines(world,p){
 const counters=countersOf(world,p),prog=chapterProgress(counters),w=walletOf(world,p);
 const eligible=finaleEligible({armorTotal:counters.armorTotal??0,shards:w.shards});
 return {
  chapter:prog.next,cleared:prog.cleared,doneCount:prog.done.length,
  eligible,offering:FINALE_OFFERING,shards:w.shards,title:titleOf(counters),
  lines:[
   `§5=== 層の名残 === §7${prog.done.length}/6 章`,
   prog.next?`§d次の章: ${prog.next}`:`§d全章完結——エンディング後の世界へ`,
   `§7欠片 ${w.shards}・変異の核 ${w.cores}・両界の印 ${w.seals}`,
   `§7称号: ${titleOf(counters)}`,
   eligible?'§a終幕の主に挑める':'§7終幕の主には守り 40 以上と欠片 200 の納付が必要',
  ]};
}
// 敵の強さ（難易度モード）: ランタイムがエフェクトと HP に適用するための入口。
export const enemyMultiplier=world=>enemyScale(modeOf(world));
