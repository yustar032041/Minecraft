// 天蓋戦争 v1.5.1：空から落ちたあとに火（minecraft:mobflame_emitter）が消えずに残らない。
// mobflame_emitter は「燃えている者」に付ける粒（emitter_lifetime_expression が空で、ずっと出し続ける）。
// エンティティに付けずに空や地面に出すと、チャンクを読み直すまで火の柱が残る。evoker_spell もくり返し出し続ける。
// どちらのアドオンのスクリプトにも、そういう粒を出すところがないことを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ENDLESS = ['minecraft:mobflame_emitter', 'minecraft:evoker_spell'];
const root = new URL('../addons/', import.meta.url);
function scripts(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...scripts(p)); else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

test('消えない粒をどこにも出さない（説明の文は除く）', () => {
  for (const pack of ['tengai', 'hakkai']) for (const f of scripts(new URL(`${pack}/BehaviorPack/scripts/`, root).pathname)) {
    const code = fs.readFileSync(f, 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n').replace(/\/\/.*$/gm, '');
    for (const id of ENDLESS) assert.ok(!code.includes(`'${id}'`) && !code.includes(`"${id}"`), `${path.basename(f)} が ${id} を出している`);
  }
});

test('落ちてくる裏界・隕石は火ではなく地面の見た目', () => {
  const src = fs.readFileSync(new URL('tengai/BehaviorPack/scripts/island.js', root), 'utf8');
  assert.ok(!/basic_flame_particle/.test(src), '火の尾を出さない');
  const ground = /METEOR_GROUND = Object\.freeze\(\[([^\]]+)\]/.exec(src)[1];
  for (const fire of ['netherrack', 'magma', 'obsidian']) assert.ok(!ground.includes(fire), `ふつうの隕石は ${fire} にしない`);
  assert.match(src, /function launchShard/);
  assert.match(src, /setOnFire\(3, true\)/);
  assert.match(src, /if \(m\.burn\) e\.setOnFire/, '火を付けるのは崩天竜の溶けた岩だけ');
});

test('設定から「空の裏界を常に出す」をなくした', () => {
  const menu = fs.readFileSync(new URL('tengai/BehaviorPack/scripts/menu.js', root), 'utf8');
  assert.ok(!menu.includes('常に出す'));
  assert.ok(!menu.includes('裂け目（常設'));
  const mirror = fs.readFileSync(new URL('tengai/BehaviorPack/scripts/mirror.js', root), 'utf8');
  assert.ok(!/runJob|setBlockPermutation|initMirror/.test(mirror), '空へ写す処理が残っていない');
});
