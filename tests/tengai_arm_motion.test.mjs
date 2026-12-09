// v1.5.0：天蓋の武具はすべて、技の体の動き（RP の animation）と、色のついた斬撃・気配を持つ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARMS, ARM_IDS } from '../addons/tengai/BehaviorPack/scripts/core/arms.js';

const anim = JSON.parse(readFileSync(new URL('../addons/tengai/ResourcePack/animations/tengai_arms.animation.json', import.meta.url), 'utf8')).animations;
const src = readFileSync(new URL('../addons/tengai/BehaviorPack/scripts/arms.js', import.meta.url), 'utf8');

test('どの武具の技にも体の動きがある', () => {
  for (const k of ARM_IDS) {
    const id = ARMS[k].active.id;
    const a = anim[`animation.tengai.arm.${id}`];
    assert.ok(a, `${k}: ${id}`);
    assert.equal(a.loop, false);
    for (const [bone, b] of Object.entries(a.bones)) {
      assert.ok(['body', 'rightarm', 'leftarm'].includes(bone), bone);
      const keys = Object.keys(b.rotation).map(Number).sort((x, y) => x - y);
      assert.deepEqual(b.rotation[String(keys.at(-1))], [0, 0, 0], `${id}/${bone} は元の姿勢に戻る`);
      assert.ok(keys.at(-1) <= a.animation_length + 1e-9);
    }
  }
});

test('どの武具にも色（斬撃の粒子・気配）がある', () => {
  for (const k of ARM_IDS) assert.match(src, new RegExp(`\\n  ${k}: \\{ trail: 'minecraft:[a-z_]+', aura: 'minecraft:[a-z_]+'`), k);
  assert.match(src, /flourish\(player, key, ok === 'rain' \? 'starrain' : a\.active\.id\)/);
});
