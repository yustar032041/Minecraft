// 天蓋戦争の見た目（client_entity）は、アドオンで確実に読める形式だけを使う。
// バニラの新しい形式（1.26.0 など）をそのまま写すと、ゲームがその見た目を丸ごと読み捨て、
// 創造モードの卵の絵が空になり、出てきた敵も透明になる（v1.5.1 までのゾンビ系 5 体）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const RP = 'addons/tengai/ResourcePack';
const CLASSIC = new Set(['1.8.0', '1.10.0']);
const strip = (t) => t.replace(/^\uFEFF/, '').replace(/(?<![:"])\/\/[^\n]*/g, '').replace(/,(\s*[}\]])/g, '$1');
const load = (p) => JSON.parse(strip(readFileSync(p, 'utf8')));

const entities = readdirSync(join(RP, 'entity')).filter((f) => f.endsWith('.json'))
  .map((f) => ({ file: f, json: load(join(RP, 'entity', f)) }));
const atlas = load(join(RP, 'textures/item_texture.json')).texture_data;

test('every tengai client entity uses a classic add-on format', () => {
  assert.ok(entities.length >= 60);
  for (const { file, json } of entities) {
    assert.ok(CLASSIC.has(json.format_version), `${file}: format_version ${json.format_version}`);
    assert.ok(!JSON.stringify(json).includes('kinetic_weapon'), `${file}: 新しい形式の槍の式が残っている`);
  }
});

test('every spawn egg points at a texture in the item atlas', () => {
  for (const { file, json } of entities) {
    const egg = json['minecraft:client_entity'].description.spawn_egg;
    if (!egg) continue;
    assert.ok(atlas[egg.texture], `${file}: ${egg.texture} が item_texture.json にない`);
    const tex = atlas[egg.texture].textures;
    const path = Array.isArray(tex) ? tex[egg.texture_index ?? 0] : tex;
    assert.doesNotThrow(() => readFileSync(join(RP, `${path}.png`)), `${file}: ${path}.png がない`);
  }
});

// v1.5.2 までの 5 体（鉄巨兵・灰の巨人・火薬・夜鳥・崩天竜）は 1.10.0 に古い
// animation_controllers 欄を残していて、同じように卵の絵が空で姿も見えなかった。
test('animation_controllers only appears in format 1.8.0 client entities', () => {
  for (const { file, json } of entities) {
    const d = json['minecraft:client_entity'].description;
    if (json.format_version === '1.8.0') continue;
    assert.ok(!('animation_controllers' in d), `${file}: ${json.format_version} に animation_controllers 欄がある`);
    for (const name of d.scripts?.animate ?? []) {
      const key = typeof name === 'string' ? name : Object.keys(name)[0];
      assert.ok(d.animations?.[key], `${file}: animate の ${key} が animations にない`);
    }
  }
});
