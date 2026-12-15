// 即死の犯人と修正の試験。攻撃は「段×特性×周期」で積まれるので、雑兵でも最悪 25 超えだった。
// 修正: ①格ごとの一撃上限 ②プレイヤーへの一撃は体力の半分まで。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SPECIES, buildStats } from '../addons/tengai/BehaviorPack/scripts/core/bestiary.js';
import { playerHitCeiling } from '../addons/tengai/BehaviorPack/scripts/core/bestiary.js';

const worst = (species, affixes, tier, cycle) => buildStats(species, affixes, { tier, cycle }).atk;

test('no species can exceed its rank hit cap even in the worst stack', () => {
  const CAP = { z: 8, e: 12, c: 18, d: 24 };
  for (const s of SPECIES) {
    const worstAtk = worst(s, ['kyoku', 'kyoran'], 5, 9);
    assert.ok(worstAtk <= CAP[s.rank], `${s.id} rank ${s.rank}: ${worstAtk.toFixed(1)} > ${CAP[s.rank]}`);
  }
});

test('the reported monster stack (tier5+巨躯+狂乱+cycle5) stays below the one-shot line', () => {
  // 一撃 25 は満タン 20 のプレイヤーを倒せていた。今は格上限で雑兵は 8 まで。
  const zPool = SPECIES.filter(s => s.rank === 'z');
  for (const s of zPool) assert.ok(worst(s, ['kyoku', 'kyoran'], 5, 5) <= 8, s.id);
});

test('playerHitCeiling: a full-HP player always survives one hit', () => {
  assert.equal(playerHitCeiling(20), 10);
  assert.equal(playerHitCeiling(40), 20);
  assert.equal(playerHitCeiling(4), 6, '低い体力でも最低 6 は通す（弱すぎる敵が無力にならない）');
  const ceiling = playerHitCeiling(20);
  assert.ok(ceiling < 20, '満タン 20 なら一撃で死なない');
});

test('both hurt helpers clamp player hits before applying damage', () => {
  for (const f of ['addons/tengai/BehaviorPack/scripts/monsters.js', 'addons/tengai/BehaviorPack/scripts/creature_ai.js']) {
    const src = fs.readFileSync(f, 'utf8');
    assert.match(src, /playerHitCeiling/, `${f}: 上限の import`);
    assert.match(src, /if \(isPlayer\(target\)\) \{\s*try \{ amount = Math\.min\(amount, playerHitCeiling/, `${f}: hurt の clamp`);
  }
});
