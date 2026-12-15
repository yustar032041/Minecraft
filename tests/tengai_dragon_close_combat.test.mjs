// エンドラ（番竜・裏竜）の接近戦化と、周期替わりの増殖根絶の試験。
// 実機報告: 高い所を飛び続けて倒せない・周期が進むごとに体が増える。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SRC = 'addons/tengai/BehaviorPack/scripts/pillar_gods.js';
const STORY = 'addons/tengai/BehaviorPack/scripts/story.js';

test('the enemy dragon fights low and closes in: body slam and telegraphed fire breath', () => {
  const src = fs.readFileSync(SRC, 'utf8');
  const i = src.indexOf('function tickDragon');
  const body = src.slice(i, src.indexOf('\nfunction ', i + 10));
  // 低空（高さ 4）で飛ぶ時間が従来より長い（7 割）
  assert.match(body, /low = enemy && \(b\.t % 300\) > 90/);
  assert.match(body, /hover\(e, p\.location, low \? 4 : 18/, '低空の高さは 4（従来の 28 から下げた）');
  // 体当たり: 近距離で衝撃＋吹き飛ばし＋予告の粒
  assert.match(body, /applyDamage\(enemyDamage\(8\)/);
  assert.match(body, /applyKnockback/);
  assert.match(body, /sonic_explosion/, '体当たりの予告');
  // 火炎ブレス: 先に 1 秒溜める（予告）→ dragon_breath_fire の扇
  assert.match(body, /large_smoke/, 'ブレスの予告');
  assert.match(body, /dragon_breath_fire/);
  assert.match(body, /applyDamage\(enemyDamage\(6\)/);
  // 味方の番竜は従来どおり上空から支援
  assert.match(body, /hostilesNear\(e, ally \? 48 : 12/);
});

test('the cycle end removes every dragon and wither form so they never stack', () => {
  const src = fs.readFileSync(STORY, 'utf8');
  // nextCycleWorld の前で消す（あとからだと次周期の召喚と重なる）
  const clean = src.indexOf("for (const type of ['tengai:dragon_form', 'tengai:wither_form'])");
  assert.ok(clean >= 0, '掃除のループ');
  const summonPoint = src.indexOf('const next = nextCycleWorld');
  assert.ok(clean < summonPoint, '次の周期の世界を作る前に掃除する');
  assert.match(src, /e\.remove\(\)/);
  for (const d of ['dim(OVERWORLD)', 'dim(THE_END)', 'dim(NETHER)']) assert.ok(src.includes(d), d);
});

test('the dragon body keeps its persistence flag so cleaning catches even stored ones', () => {
  const src = fs.readFileSync(SRC, 'utf8');
  assert.match(src, /spawnEntity\('tengai:dragon_form'[\s\S]{0,120}initialPersistence: true/);
});
