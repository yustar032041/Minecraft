// v1.5.0：天蓋戦争の敵が透明のまま見つからない不具合。「近くに誰もいなければ透明」をやめ、
// 戦っているときだけ短く消える・消えている間もゆらぎが見える・当てると姿が戻る、にした
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../addons/tengai/BehaviorPack/scripts/monsters.js', import.meta.url), 'utf8');

test('誰もいないときに透明にしない', () => {
  assert.ok(!/if \(!near\) effect\(e, 'invisibility'/.test(src));
  assert.match(src, /if \(!fighting \|\| \(st\.revealUntil \?\? 0\) > tick\) \{ uncloak\(st\); return; \}/);
});
test('消えるのは短く、姿を見せる時間の方が長い', () => {
  const on = Number(src.match(/CLOAK_ON = (\d+)/)[1]), off = Number(src.match(/CLOAK_OFF = (\d+)/)[1]);
  assert.ok(on <= 60 && off > on);
});
test('消えている敵には毎秒ゆらぎを出し、当てると姿が戻る', () => {
  assert.match(src, /system\.runInterval\(\(\) => \{ try \{ shimmer\(\); \}/);
  assert.match(src, /me\.revealUntil = system\.currentTick \+ REVEAL_TICKS/);
  for (const m of src.matchAll(/effect\(e, 'invisibility', (\d+)\)/g)) assert.ok(Number(m[1]) <= 65, `透明は短く：${m[1]}`);
});
