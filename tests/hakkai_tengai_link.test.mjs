// v7.2.7 天蓋戦争との連携（tengai_link.js）：将・災厄の知らせを受けて、
// 体幹（combat_poise.js）と被ダメージの床（hostile_pressure.js）でボスとして扱う。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  handleTengaiEvent, isTengaiMajor, resetTengaiLink, setupTengaiLink, tengaiBoss, tengaiBossCount, tengaiPoise, tengaiPresent, tengaiVersionText,
} from '../addons/hakkai/BehaviorPack/scripts/tengai_link.js';
import { createHostilePressure, BOSS_SHARE } from '../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js';

const ent = (id, typeId = 'tengai:b_zombie') => ({ id, typeId, isValid: true, dimension: { id: 'minecraft:overworld' } });

test('hello で天蓋戦争が入っていることと版がわかる', () => {
  resetTengaiLink();
  assert.equal(tengaiPresent(), false);
  assert.ok(handleTengaiEvent('tengai:hello', '1.3.0'));
  assert.equal(tengaiPresent(), true);
  assert.equal(tengaiVersionText(), '1.3.0');
  assert.equal(handleTengaiEvent('hakkai:other', 'x'), false);
});

test('将・災厄は体を雑魚と共有するので、エンティティごとに大物になり、倒れると戻る', () => {
  resetTengaiLink();
  const boss = ent('-77'), minion = ent('-78');
  assert.equal(isTengaiMajor(boss), false);
  handleTengaiEvent('tengai:boss', JSON.stringify({ id: '-77', rank: 'd', name: '骨竜', poise: 240 }), 5);
  assert.equal(isTengaiMajor(boss), true);
  assert.equal(isTengaiMajor(minion), false);
  assert.equal(tengaiPoise(boss), 240);
  assert.equal(tengaiBoss('-77').rank, 'd');
  // 姿を変えて知らせ直しても 1 体のまま
  handleTengaiEvent('tengai:boss', JSON.stringify({ id: '-77', rank: 'd', name: '骨竜・覚醒', poise: 9999 }), 6);
  assert.equal(tengaiBossCount(), 1);
  assert.equal(tengaiPoise(boss), 400, '体幹は上限で抑える');
  handleTengaiEvent('tengai:boss_end', JSON.stringify({ id: '-77' }));
  assert.equal(isTengaiMajor(boss), false);
  // 壊れた知らせは無視
  assert.equal(handleTengaiEvent('tengai:boss', '{oops'), false);
  assert.equal(handleTengaiEvent('tengai:boss', '{}'), false);
});

test('巨体・裏天皇・柱の守り手は種類で大物。覚えておく数には上限がある', () => {
  resetTengaiLink();
  for (const t of ['tengai:ura_tenno', 'tengai:pillar_guardian', 'tengai:kui_uro', 'tengai:dragon_form']) assert.ok(isTengaiMajor(ent('1', t)), t);
  assert.equal(isTengaiMajor(ent('1', 'tengai:kui_minion')), false);
  assert.equal(tengaiPoise(ent('1', 'tengai:ura_tenno')), 260);
  for (let i = 0; i < 200; i++) handleTengaiEvent('tengai:boss', JSON.stringify({ id: i, rank: 'c', poise: 150 }), i);
  assert.ok(tengaiBossCount() <= 64);
  assert.ok(isTengaiMajor(ent('199')), '新しいものは残る');
  assert.equal(isTengaiMajor(ent('0')), false, '古いものから忘れる');
});

test('scriptevent の受け口は tengai の名前空間だけを聞く', () => {
  resetTengaiLink();
  let fn, opts;
  setupTengaiLink({ system: { currentTick: 3, afterEvents: { scriptEventReceive: { subscribe: (f, o) => { fn = f; opts = o; } } } } });
  assert.deepEqual(opts, { namespaces: ['tengai'] });
  fn({ id: 'tengai:boss', message: JSON.stringify({ id: 'x', rank: 'c', name: '将', poise: 150 }) });
  assert.ok(isTengaiMajor(ent('x')));
});

test('被ダメージの床：天蓋戦争の将はボスの床（強い防具でも 4 割は通る）', () => {
  resetTengaiLink();
  handleTengaiEvent('tengai:boss', JSON.stringify({ id: 'b1', rank: 'c', name: '将', poise: 150 }));
  let t = 0;
  const dealt = [];
  const hp = createHostilePressure({ now: () => t, isHostile: () => true, trueDamage: (e, n) => dealt.push(n) });
  const p = { id: 'p', typeId: 'minecraft:player', dimension: { id: 'minecraft:overworld' } };
  const ev = { hurtEntity: p, damageSource: { damagingEntity: ent('b1') }, damage: 20 };
  hp.beforePlayerHurt(ev);
  assert.equal(ev.damage, 20, 'ボスの傷そのものは上げない');
  hp.afterPlayerHurt(p, 0);
  assert.equal(dealt[0], Math.round(20 * BOSS_SHARE));
  // 雑魚（同じ体）は普通の扱い（防具に合わせて上げる）
  const ev2 = { hurtEntity: p, damageSource: { damagingEntity: ent('m1') }, damage: 6 };
  t += 10;
  hp.beforePlayerHurt(ev2);
  hp.afterPlayerHurt(p, 6);
  assert.equal(ev2.damage, 6);
});

test('八界風記の main.js が連携を読み込む', () => {
  const src = fs.readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/main.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ setupTengaiLink \} from '\.\/tengai_link\.js';/);
  assert.match(src, /setupTengaiLink\(\{system\}\)/);
  const poise = fs.readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/combat_poise.js', import.meta.url), 'utf8');
  assert.match(poise, /tengaiPoise\(e\)/);
});
