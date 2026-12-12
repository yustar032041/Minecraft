// 進行のランタイム配線（progress.js)の試験: 台帳・実績・キャンペーン表示。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WALLET_KEY,COUNTERS_KEY,ACH_KEY,readCounters,countersOf,bumpCounter,walletOf,saveWallet,awardShards,payFor,payShards,recordMutantKill,checkAchievements,campaignLines,enemyMultiplier} from '../addons/hakkai/BehaviorPack/scripts/progress.js';
import {ACHIEVEMENTS} from '../addons/hakkai/BehaviorPack/scripts/records.js';

function fakePlayer(){
 const props=new Map();
 return {id:'p1',isValid:true,props,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v)};
}
function fakeWorld(){const props=new Map();return {props,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};}

test('台帳はプレイヤーごとに保存され・難易度の報酬倍率が乗る',()=>{
 const world=fakeWorld(),p=fakePlayer();
 assert.deepEqual(countersOf(world,p),{});
 assert.equal(bumpCounter(world,p,'mutants'),1);
 assert.equal(bumpCounter(world,p,'mutants'),2);
 assert.equal(countersOf(world,p).mutants,2);
 const g=awardShards(world,p,{shards:100,cores:1,seals:1},'finale');
 assert.deepEqual(g,{shards:200,cores:1,seals:1});
 assert.equal(walletOf(world,p).shards,200);
 const gj=awardShards(world,p,{shards:10},{}); // 未指定モード（旅路）
 assert.equal(gj.shards,10);
});

test('支出は価格表を通り・足りなければ false',()=>{
 const world=fakeWorld(),p=fakePlayer();
 awardShards(world,p,{shards:500,cores:10},'journey');
 assert.equal(payFor(world,p,'mutant_bell'),true);
 assert.equal(walletOf(world,p).shards,460);
 assert.equal(walletOf(world,p).cores,9);
 assert.equal(payFor(world,p,'final_gear'),false);
 assert.equal(payFor(world,p,'bogus'),false);
});

test('納付は欠片の定額払いで・足りなければ拒む',()=>{
 const world=fakeWorld(),p=fakePlayer();
 awardShards(world,p,{shards:250},'journey');
 assert.equal(payShards(world,p,200),true);
 assert.equal(walletOf(world,p).shards,50);
 assert.equal(payShards(world,p,200),false);
 assert.equal(walletOf(world,p).shards,50);
});

test('変異体の討伐は欠片＋核＋実績＋称号を一度に返す',()=>{
 const world=fakeWorld(),p=fakePlayer();
 const r=recordMutantKill(world,p,7,'journey');
 assert.ok(r.shards>=60);
 assert.ok(r.cores>=1);
 assert.deepEqual(r.achievements.map(a=>a.id),['first_mutant']);
 assert.equal(r.title,'旅人');
 const again=recordMutantKill(world,p,7,'journey');
 assert.equal(again.achievements.length,0); // 二重払いなし
 assert.ok(again.shards>0);
});

test('実績の確認は新規だけ払い・達成一覧を更新する',()=>{
 const world=fakeWorld(),p=fakePlayer();
 bumpCounter(world,p,'machineRuns',600);
 bumpCounter(world,p,'workshopValue',400);
 const got=checkAchievements(world,p);
 assert.deepEqual(got.map(a=>a.id).sort(),['auto_hub','first_machine','line_master']);
 assert.equal(checkAchievements(world,p).length,0);
 assert.equal(walletOf(world,p).shards,95); // 5+30+60
});

test('キャンペーンの表示は章・台帳・挑戦可否を 1 枚に',()=>{
 const world=fakeWorld(),p=fakePlayer();
 awardShards(world,p,{shards:250},'journey');
 bumpCounter(world,p,'armorTotal',47);
 const c=campaignLines(world,p);
 assert.equal(c.chapter,'shards');
 assert.equal(c.cleared,false);
 assert.equal(c.eligible,true);
 assert.ok(c.lines.some(l=>l.includes('層の名残')));
 assert.ok(c.lines.some(l=>l.includes('終幕の主')));
 const poor=campaignLines(fakeWorld(),fakePlayer());
 assert.equal(poor.eligible,false);
});

test('敵の倍率は難易度モードから取る',()=>{
 const world=fakeWorld();
 assert.equal(enemyMultiplier(world),1);
 world.setDynamicProperty('hakkai:difficulty_mode_v1','finale');
 assert.equal(enemyMultiplier(world),2);
});
