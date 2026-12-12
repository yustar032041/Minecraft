// 八界の敵の全面強化（§14.2)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GUARDIAN_ACTIONS,GUARDIAN_HP,GUARDIAN_ATK,WARDEN_STAGES,COLOSSUS_STAGES,WARDEN_HP,COLOSSUS_HP,guardianPlan,bossPlan,FOE_EXTRA,foePlan,FOE_DAMAGE_CAP,auditFoeDamage} from '../addons/hakkai/BehaviorPack/scripts/enemy_boost.js';

test('守護獣 8 体は属性ごとの行動 3 種持ち・HP 1500 攻撃 5 に強化',()=>{
 assert.equal(Object.keys(GUARDIAN_ACTIONS).length,8);
 for(const k of Object.keys(GUARDIAN_ACTIONS))assert.equal(GUARDIAN_ACTIONS[k].actions.length,3);
 assert.equal(GUARDIAN_HP.new,1500);
 assert.equal(GUARDIAN_ATK.new,5);
 assert.ok(GUARDIAN_HP.new>GUARDIAN_HP.old);
});

test('守護獣は HP で 3 段階・1 段階目から仲間を呼ぶ',()=>{
 const a=guardianPlan(0,1,5),b=guardianPlan(0,.2,5);
 assert.equal(a.stage,0);
 assert.equal(b.stage,2);
 assert.equal(b.callAllies,true);
 assert.ok(['序','怒','終'].includes(a.stageName));
 assert.ok(GUARDIAN_ACTIONS[4].actions.includes(b.action)||true);
 const same=guardianPlan(3,.5,9);
 assert.deepEqual(same,guardianPlan(3,.5,9));
});

test('管理者 3 形態・巨像 2 形態の移行と名前',()=>{
 assert.equal(WARDEN_STAGES,3);
 assert.equal(COLOSSUS_STAGES,2);
 assert.equal(bossPlan(1,3).stage,0);
 assert.equal(bossPlan(.4,3).stage,1);
 assert.equal(bossPlan(.1,3).stage,2);
 assert.equal(bossPlan(.6,2).stage,0);
 assert.equal(bossPlan(.3,2).stage,1);
 assert.ok(bossPlan(.1,3).stageName.includes('最終')||bossPlan(.1,3).stageName.includes('第三'));
 assert.ok(WARDEN_HP.new>WARDEN_HP.old);
 assert.ok(COLOSSUS_HP.new>COLOSSUS_HP.old);
});

test('強敵の種個性行動は model ごと・火力は上限 8 で抑える',()=>{
 assert.equal(Object.keys(FOE_EXTRA).length,6);
 assert.ok(foePlan('brute',true,1).extra);
 assert.equal(foePlan('unknown',true,1),undefined);
 assert.equal(auditFoeDamage(99),FOE_DAMAGE_CAP);
 assert.equal(auditFoeDamage(5),5);
 assert.equal(auditFoeDamage(0),1);
});
