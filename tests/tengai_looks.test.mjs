// 天蓋戦争 v1.4.0：種族・形態ごとの専用のテクスチャ（色違いではない）。
// ・体ごとの見た目の並び（core/bestiary.js の looks）と、生成した絵・体の定義・描き方がそろっているか
// ・どの種族・形態も自分の見た目の番号を持ち、別の種族と同じ絵を使い回さないか
// ・v1.3.0 の色違いの皮（b_<体>_<系統>.png）が残っていないか
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { BODY_KEYS, SPECIES, buildStats, looks, looksOfSpecies, lookSlot } from '../addons/tengai/BehaviorPack/scripts/core/bestiary.js';

const RP = new URL('../addons/tengai/ResourcePack/', import.meta.url);
const BP = new URL('../addons/tengai/BehaviorPack/', import.meta.url);
const TEX = 'textures/entity/tengai';

test('体ごとの見た目は、種族と形態の数だけある（合わせて 378）', () => {
  let total = 0;
  for (const key of BODY_KEYS) {
    const list = looks(key);
    assert.ok(list.length >= 1, key);
    assert.equal(new Set(list).size, list.length, `${key} の見た目の名前が重なる`);
    total += list.length;
  }
  assert.equal(total, SPECIES.reduce((n, s) => n + looksOfSpecies(s).length, 0));
  assert.equal(total, 378);
});

test('どの種族・形態も自分の見た目を使う', () => {
  for (const s of SPECIES) {
    const own = looksOfSpecies(s);
    own.forEach((look, form) => {
      assert.equal(looks(s.body)[lookSlot(s, form)], look, `${s.id} 形態 ${form}`);
      assert.equal(buildStats(s, [], { form }).skinSlot, lookSlot(s, form));
    });
  }
});

test('絵・体の定義（tengai:skin の範囲）・描き方の表がそろい、色違いの皮は残っていない', () => {
  const hashes = new Map();
  for (const key of BODY_KEYS) {
    const list = looks(key);
    const bp = JSON.parse(fs.readFileSync(new URL(`entities/b_${key}.json`, BP), 'utf8'));
    const range = bp['minecraft:entity'].description.properties['tengai:skin'].range;
    assert.equal(range[1], Math.max(1, list.length - 1), key);
    const ce = JSON.parse(fs.readFileSync(new URL(`entity/b_${key}.entity.json`, RP), 'utf8'))['minecraft:client_entity'].description;
    list.forEach((look, i) => {
      assert.equal(ce.textures[`tengai_s${i}`], `${TEX}/b_${key}/${look}`, `${key} ${look}`);
      const png = fs.readFileSync(new URL(`${TEX}/b_${key}/${look}.png`, RP));
      const h = crypto.createHash('sha1').update(png).digest('hex');
      assert.ok(!hashes.has(h), `${look} と ${hashes.get(h)} が同じ絵`);
      hashes.set(h, look);
    });
    assert.equal(fs.readdirSync(new URL(`${TEX}/b_${key}/`, RP)).length, list.length, `${key} の余分な絵`);
  }
  const leftovers = fs.readdirSync(new URL(`${TEX}/`, RP)).filter(f => /^b_.+_.+\.png$/.test(f));
  assert.deepEqual(leftovers, []);
});

test('既存の MOB も専用の絵を使い、竜は竜の絵（d_*.png）を使う', () => {
  const files = fs.readdirSync(new URL(`${TEX}/`, RP)).filter(f => f.startsWith('m_'));
  assert.ok(files.length >= 16, String(files.length));
  for (const d of ['d_dragon_form.png', 'd_dragon_form_ura.png', 'd_kui_houten.png']) {
    assert.ok(fs.existsSync(new URL(`${TEX}/${d}`, RP)), d);
  }
  // 竜の旧い塗り直し絵（m_dragon_form*・m_kui_houten*）は残っていない
  assert.deepEqual(fs.readdirSync(new URL(`${TEX}/`, RP)).filter(f => /^m_(dragon_form|kui_houten)/.test(f)), []);
});

test('ピグリンの傭兵は本物のピグリンの姿（v1.2.0。四足獣に置き換わっていたのをやめた）', () => {
  const ce = JSON.parse(fs.readFileSync(new URL('entity/piglin_merc.entity.json', RP), 'utf8'))['minecraft:client_entity'].description;
  assert.equal(ce.geometry.default, 'geometry.piglin');
  assert.equal(ce.textures.default, `${TEX}/m_piglin_merc_default`);
  const png = fs.readFileSync(new URL(`${TEX}/m_piglin_merc_default.png`, RP));
  assert.ok(png.length > 1200, 'バニラのピグリンの絵そのもの（専用の置き換え絵ではない）');
  assert.ok(!fs.existsSync(new URL('models/entity/tengai_c/x_piglin_merc.geo.json', RP)), '四足獣の形は消えている');
});
