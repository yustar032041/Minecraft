// レイド・連合・自動工房（§11.6–11.8)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {raidPlan,raidReward,raidOpen,canStartRaid,RAID_MAX_PLAYERS,RAID_PERIOD_DAYS} from '../addons/hakkai/BehaviorPack/scripts/raid.js';
import {ALLIANCE_TIERS,allianceTier,nextTierGoal,donate,canFound,workshopMultiplier,allianceTierByName} from '../addons/hakkai/BehaviorPack/scripts/alliance.js';
import {planHub,autoRuns,autoHarvest,autoUnlocked,AUTO_WORKSHOP_NEED,AUTO_MAX_MACHINES} from '../addons/hakkai/BehaviorPack/scripts/auto_workshop.js';

test('レイドは 3 日周期・4 人まで・異変ごとに構成が変わる',()=>{
 assert.equal(raidOpen(0),0);
 assert.equal(raidOpen(6),2);
 const a=raidPlan(7,2),b=raidPlan(7,2);
 assert.deepEqual(a,b);
 assert.ok(a.waves>=3&&a.waves<=5);
 assert.ok(a.foesPerWave>=4);
 assert.ok(a.bossMul>=2);
 const r=raidReward(a,'finale');
 assert.ok(r.shards>=95);
 assert.ok(r.cores>=2);
 assert.ok(r.title);
 assert.equal(canStartRaid([1,2,3,4].map(i=>({id:i}))),true);
 assert.equal(canStartRaid(Array(5).fill(0).map((_,i)=>({id:i}))),false);
 assert.equal(RAID_MAX_PLAYERS,4);
});

test('連合は 4 段階・納付で発展し・第五章で設立できる',()=>{
 assert.equal(allianceTier(0).name,'前哨');
 assert.equal(allianceTier(600).name,'城塞');
 assert.equal(allianceTier(9999).name,'大本営');
 assert.equal(nextTierGoal(100),200);
 assert.equal(nextTierGoal(1200),undefined);
 let st={donated:0};
 st=donate(st,{shards:150,merit:50});
 assert.equal(st.donated,200);
 assert.equal(allianceTier(st.donated).name,'宿営');
 assert.equal(canFound(5),true);
 assert.equal(canFound(4),false);
 assert.ok(workshopMultiplier('大本営')>1);
 assert.equal(allianceTierByName('bogus').name,'前哨');
 assert.equal(ALLIANCE_TIERS.length,4);
});

test('自動工房は工房値 400 で解放・動力不足では組めない',()=>{
 assert.equal(autoUnlocked(399),false);
 assert.equal(autoUnlocked(AUTO_WORKSHOP_NEED),true);
 const ok=planHub({machines:[{kind:'mill'}],powerSu:180});
 assert.equal(ok.ok,true);
 assert.equal(planHub({machines:[{kind:'mill'}],powerSu:100}).ok,false);
 assert.equal(planHub({machines:Array(13).fill({kind:'mill'}),powerSu:9999}).ok,false);
 assert.ok(planHub({machines:[{kind:'mill'}],powerSu:100}).why.includes('動力'));
 assert.equal(AUTO_MAX_MACHINES,12);
 const recipe={costs:[{id:'a',count:2},{id:'b',count:3}],output:'x',amount:2};
 assert.equal(autoRuns(recipe,{a:6,b:9}),3);
 assert.equal(autoRuns(recipe,{a:1,b:9}),0);
 const h=autoHarvest(recipe,3);
 assert.deepEqual(h,{output:'x',amount:6,workshopPoints:3});
});
