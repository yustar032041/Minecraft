import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {rushWavePlan,setupRushSession} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_session.js';
import {saveRushResult,readRushRecords} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_records.js';
test('wave difficulty grows and milestone waves include the guardian, king or warden',()=>{
 let hp=0,damage=0,guardianDamage=0,bossDamage=0;for(let i=1;i<=100;i++){
  const p=rushWavePlan(i);assert.ok(p.healthMultiplier>hp&&p.mobDamageMultiplier>=damage&&p.guardianDamageMultiplier>=guardianDamage&&p.bossDamageMultiplier>=bossDamage);hp=p.healthMultiplier;damage=p.mobDamageMultiplier;guardianDamage=p.guardianDamageMultiplier;bossDamage=p.bossDamageMultiplier;
  assert.equal(p.enemies.some(e=>e.boss),i%5===0);assert.ok(p.enemies.length<=9);
  if(i%20===0)assert.equal(p.enemies.at(-1).type,'hakkai:time_warden');
  else if(i%10===0)assert.equal(p.enemies.at(-1).type,'hakkai:eclipse_colossus');
  else if(i%5===0)assert.match(p.enemies.at(-1).type,/guardian_/);
  for(const e of p.enemies)assert.ok(fs.existsSync(`Hakkai_v7.1.0/BehaviorPack/entities/${e.type.slice(7)}.json`));
 }
});
test('separate gradual damage curves reach their explicit caps, and defense is ten percent stronger',()=>{
 const examples=[[1,1.35,1.05,1.05],[5,1.55,1.05,1.05],[10,1.8,1.125,1.075],[20,2.3,1.275,1.125],[50,3.8,1.725,1.275],[100,6.3,2.475,1.525],[134,8,2.925,1.675],[200,8,3.975,2],[205,8,4,2],[1000,8,4,2]];
 for(const [wave,mob,guardian,boss] of examples){const p=rushWavePlan(wave);assert.ok(Math.abs(p.mobDamageMultiplier-mob)<1e-9,`mob W${wave}`);assert.ok(Math.abs(p.guardianDamageMultiplier-guardian)<1e-9,`guardian W${wave}`);assert.ok(Math.abs(p.bossDamageMultiplier-boss)<1e-9,`major W${wave}`);assert.ok(Math.abs(p.healthMultiplier-(20+1.5*wave)*1.1)<1e-9);assert.ok(Math.abs(p.majorHealthMultiplier-(3+.2*wave)*1.1)<1e-9);}
});
test('wave cannot advance while there are pending or live enemies and duplicate deaths do not score',()=>{
 const s=setupRushSession([{id:'a',name:'A'},{id:'b',name:'B'}]);assert.equal(s.nextWave(),false);
 for(let i=0;i<3;i++)assert.equal(s.spawnNext(String(i)),true);assert.equal(s.nextWave(),false);
 assert.equal(s.enemyDied('0','a'),true);assert.equal(s.enemyDied('0','a'),false);assert.equal(s.enemyDied('1','b'),true);
 assert.equal(s.enemyDied('2',undefined),true,'environmental kill advances but earns no points');assert.equal(s.nextWave(),true);
 assert.deepEqual(s.snapshot().participants.map(x=>x.score),[100,100]);assert.equal(s.snapshot().wave,2);
});
test('finish at any time freezes the current total and leaderboard can save it atomically',()=>{
 const s=setupRushSession([{id:'a',name:'A'},{id:'b',name:'B'}]);s.spawnNext('x');s.enemyDied('x','a');s.spawnNext('y');s.leave('b');s.enemyDied('y','b');
 const result=s.finish();assert.equal(result.wave,1);assert.deepEqual(result.participants.map(x=>x.score),[100,0]);
 assert.equal(s.finish(),undefined);assert.equal(s.spawnNext('z'),false);assert.equal(s.nextWave(),false);assert.equal(s.enemyDied('z','a'),false);
 let data;const world={getDynamicProperty:()=>data,setDynamicProperty:(_key,v)=>data=v};saveRushResult(world,result.participants,result.wave);assert.equal(readRushRecords(world).teams[0].score,100);
});
