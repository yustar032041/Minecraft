// 天蓋戦争 v2.2.1: 敵の火力の全体調整（実機で強すぎたため・まず 1/4、最終的に 1/10）。
// 攻撃の源は 2 か所（bestiary の buildStats・creatures の attackOf）と
// 固定値の 3 ファイル（giants・pillar_gods・island）＋裏の鏡（ura_core）。
// 体力は変えない——倒す難しさはそのまま、受ける傷だけが軽くなる。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ENEMY_DAMAGE_SCALE, enemyDamage} from '../addons/tengai/BehaviorPack/scripts/core/balance.js';
import {attackOf} from '../addons/tengai/BehaviorPack/scripts/core/creatures.js';
import {buildStats, SPECIES, TIER_ATK} from '../addons/tengai/BehaviorPack/scripts/core/bestiary.js';
import {mirrorStats} from '../addons/tengai/BehaviorPack/scripts/core/ura_core.js';

test('敵の傷の係数は 1/10・細かい傷は 0.01 単位で残る',()=>{
 assert.equal(ENEMY_DAMAGE_SCALE,0.1);
 assert.equal(enemyDamage(10),1);
 assert.equal(enemyDamage(8),0.8);
 assert.equal(enemyDamage(4),0.4);
 assert.equal(enemyDamage(3),0.3);
 assert.equal(enemyDamage(0),0);
});

test('異形の攻撃（attackOf）は 1/10・格と周期の順番は保つ',()=>{
 const z=attackOf({atk:10,rank:'z'},1,0);
 assert.equal(z,10*0.4*0.8*0.1);
 assert.ok(attackOf({atk:10,rank:'z'},3,2)>z,'周期と章でまだ強くなる');
 assert.ok(attackOf({atk:10,rank:'d'},1,0)<z,'ボスは雑兵より弱い');
});

test('図鑑の敵（buildStats）の atk は 1/10・体力と速さはそのまま',()=>{
 const sp=SPECIES.find(s=>s.rank==='z');
 assert.ok(sp,'雑兵の種族がある');
 const st=buildStats(sp,[],{tier:0,cycle:1});
 assert.equal(st.atk,Math.round(sp.atk*TIER_ATK[0]*0.1*10)/10);
 // 体力は同じ入力なら過去の式と同じ（段 0・周期 1 は掛け算 1 のので等しい）
 const st5=buildStats(sp,[],{tier:5,cycle:1});
 assert.ok(st5.hp>st.hp,'段が上がると体力は伸びる');
 assert.ok(st5.atk>st.atk,'段が上がると攻撃も伸びる（1/4 のまま相対的に）');
});

test('裏の鏡の一撃も 1/10（武器 7 の鏡なら 0.6）',()=>{
 const st=mirrorStats({mainhand:'minecraft:diamond_sword'},0,1);
 assert.equal(st.dmg,0.6); // max(6, 7×0.6)=6 → ×0.1
});

test('固定値の敵の傷（巨神・柱の神・島の災厄）は enemyDamage を通す',()=>{
 const S='addons/tengai/BehaviorPack/scripts';
 const g=fs.readFileSync(`${S}/giants.js`,'utf8');
 assert.match(g,/const dmg = enemyDamage\(/,'巨神の一撃');
 assert.match(g,/enemyDamage\(4\)/,'巨神の周辺の一撃');
 assert.match(g,/enemyDamage\(dmg\)/,'巨神の地震');
 const p=fs.readFileSync(`${S}/pillar_gods.js`,'utf8');
 assert.match(p,/applyDamage\(enemyDamage\(dmg\)/,'柱の神の光');
 const i=fs.readFileSync(`${S}/island.js`,'utf8');
 assert.match(i,/enemyDamage\(3\)/,'島の爆発（プレイヤー）');
 assert.match(i,/enemyDamage\(8\)/,'島の大爆発（プレイヤー）');
 assert.match(i,/enemyDamage\(m\.damage\)/,'島の飛来物（プレイヤー）');
});
