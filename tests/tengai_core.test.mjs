// 天蓋戦争（M0・M1）の純粋な計算の試験。ゲームは起動しない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CEIL, MIRROR_MAX, MIRROR_MIN, flipStates, hash01, invertColorId, isGround, mirrorY, needsStates, planColumn,
  riftAt, riftThreshold, sourceRange, transformBlock,
} from '../addons/tengai/BehaviorPack/scripts/core/mirror_core.js';
import {
  emptyMask, maskCount, maskHas, maskSet, regionOfChunk, spiralChunks,
} from '../addons/tengai/BehaviorPack/scripts/core/region_mask.js';
import { DEFAULTS, normalizeSettings, settingsFromForm } from '../addons/tengai/BehaviorPack/scripts/core/settings.js';
import {
  chapterLabel, dayLabel, daysUntilStart, normalizeStory, referenceY, shouldStart,
} from '../addons/tengai/BehaviorPack/scripts/core/story_core.js';

const VANILLA = new Set(readFileSync(new URL('./schemas/bedrock/vanilla_block_ids_1.26.60.txt', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(Boolean));

test('ユーザーの回答どおりの初期設定（3日目・最大・全部壊れる・深い連動）', () => {
  assert.equal(DEFAULTS.startDay, 3);
  assert.equal(DEFAULTS.scale, 'max');
  assert.equal(DEFAULTS.protect, 'none');
  assert.equal(DEFAULTS.link, 'deep');
  assert.deepEqual(normalizeSettings(undefined), { ...DEFAULTS });
  assert.deepEqual(normalizeSettings({ startDay: 99, scale: 'x', mirror: 'yes' }).startDay, 30);
  assert.equal(normalizeSettings({ scale: 'x' }).scale, 'max');
});

test('設定画面の値を設定に戻す', () => {
  const s = settingsFromForm([5, 0, 1, 1, true], DEFAULTS);
  assert.deepEqual(s, { startDay: 5, scale: 'standard', protect: 'ward', link: 'light', fog: true });
  // v1.5.1：「空の裏界を常に出す」設定はなくなった（前の版で保存された値は捨てる）
  assert.deepEqual(Object.keys(normalizeSettings({ mirror: true, rifts: 'many' })).sort(), ['fog', 'link', 'protect', 'scale', 'startDay']);
  assert.deepEqual(settingsFromForm([], DEFAULTS), { ...DEFAULTS });
});

test('物語は3日目（getDay() が 2）に始まる', () => {
  assert.equal(shouldStart({ day: 0, startDay: 3, started: false }), false);
  assert.equal(shouldStart({ day: 1, startDay: 3, started: false }), false);
  assert.equal(shouldStart({ day: 2, startDay: 3, started: false }), true);
  assert.equal(shouldStart({ day: 9, startDay: 3, started: true }), false);
  assert.equal(daysUntilStart(0, 3), 2);
  assert.equal(dayLabel(2), '3日目');
  assert.equal(referenceY(300), 120);
  assert.equal(referenceY('x'), 64);
  assert.equal(chapterLabel({ started: true, chapter: 0, cycle: 1 }), '第1周期　序章「天が裂ける」');
  assert.equal(normalizeStory({ chapter: 99 }).chapter, 3);
});

test('すべての標準ブロックの置き換え先は、実在する標準ブロック', () => {
  const bad = [];
  for (const full of VANILLA) {
    for (const states of [undefined, { torch_facing_direction: 'top' }]) {
      const t = transformBlock(full, states);
      if (t && !VANILLA.has(`minecraft:${t.id}`)) bad.push(`${full} -> ${t.id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('重力で落ちるブロック・液体・中身のある箱は、そのまま空へ写さない', () => {
  for (const id of ['sand', 'red_sand', 'gravel', 'white_concrete_powder', 'anvil', 'scaffolding', 'dragon_egg', 'pointed_dripstone',
    'water', 'flowing_water', 'lava', 'chest', 'barrel', 'hopper', 'tnt', 'mob_spawner', 'suspicious_sand', 'fire']) {
    const t = transformBlock(`minecraft:${id}`);
    assert.ok(!t || t.id !== id, id);
    if (t) assert.ok(!/^(?:sand|red_sand|gravel|suspicious_.*)$|powder$|anvil|water|lava|^chest$|tnt/.test(t.id), `${id} -> ${t.id}`);
  }
});

test('裏の色：草→淡い苔、木→黒焦げ（玄武岩）、色は反対の色', () => {
  assert.equal(transformBlock('minecraft:grass_block').id, 'pale_moss_block');
  assert.equal(transformBlock('minecraft:oak_log', { pillar_axis: 'x' }).id, 'basalt');
  assert.deepEqual(transformBlock('minecraft:oak_log', { pillar_axis: 'x' }).states, { pillar_axis: 'x' });
  assert.deepEqual(transformBlock('minecraft:birch_leaves', {}).states, { persistent_bit: true });
  assert.equal(invertColorId('white_wool'), 'black_wool');
  assert.equal(invertColorId('light_gray_concrete'), 'gray_concrete');
  assert.equal(invertColorId('gray_glazed_terracotta'), 'silver_glazed_terracotta');
  assert.equal(invertColorId('red_concrete_powder'), 'cyan_concrete');
  assert.equal(transformBlock('minecraft:stone').id, 'deepslate');
  assert.equal(transformBlock('hakkai:something').id, 'blackstone');
  assert.equal(transformBlock('minecraft:poppy').id, 'hanging_roots');
});

test('上下を逆にすると、階段・ハーフ・扉・ランタンの向きも逆になる', () => {
  assert.deepEqual(flipStates({ upside_down_bit: false, weirdo_direction: 2 }), { upside_down_bit: true, weirdo_direction: 2 });
  assert.deepEqual(flipStates({ 'minecraft:vertical_half': 'bottom' }), { 'minecraft:vertical_half': 'top' });
  assert.deepEqual(flipStates({ upper_block_bit: true, direction: 1 }), { upper_block_bit: false, direction: 1 });
  assert.deepEqual(transformBlock('minecraft:lantern', { hanging: false }), { id: 'lantern', states: { hanging: true } });
  assert.deepEqual(transformBlock('minecraft:torch', { torch_facing_direction: 'top' }), { id: 'soul_lantern', states: { hanging: true } });
  assert.equal(transformBlock('minecraft:torch', { torch_facing_direction: 'north' }), undefined);
  assert.equal(transformBlock('minecraft:oak_stairs', { upside_down_bit: false }).id, 'pale_oak_stairs');
  assert.equal(transformBlock('minecraft:oak_stairs', { upside_down_bit: false }).states.upside_down_bit, true);
});

test('状態は必要なブロックだけ読む（地形のブロックでは読まない）', () => {
  for (const id of ['stone', 'dirt', 'grass_block', 'sand', 'water', 'deepslate', 'white_wool']) assert.equal(needsStates(`minecraft:${id}`), false, id);
  for (const id of ['oak_stairs', 'torch', 'lantern', 'oak_log', 'oak_door', 'stone_brick_stairs']) assert.equal(needsStates(`minecraft:${id}`), true, id);
  assert.equal(needsStates('hakkai:x'), false);
});

test('高さの写し方：地表は天井に、木は下向きに、地面の下は上側になる', () => {
  const ref = 64;
  assert.equal(mirrorY(64, ref), CEIL);
  assert.equal(mirrorY(70, ref), CEIL - 6);
  assert.equal(mirrorY(54, ref), CEIL + 10);
  const { lo, hi } = sourceRange(ref);
  assert.equal(mirrorY(lo, ref), MIRROR_MAX);
  assert.equal(mirrorY(hi, ref), MIRROR_MIN);
});

test('1列の写し方：木と草と土の列', () => {
  const cells = [
    { y: 70, id: 'minecraft:oak_leaves', states: {} },
    { y: 69, id: 'minecraft:oak_log', states: { pillar_axis: 'y' } },
    { y: 68, id: 'minecraft:air' },
    { y: 65, id: 'minecraft:short_grass' },
    { y: 64, id: 'minecraft:grass_block' },
    ...Array.from({ length: 9 }, (_, i) => ({ y: 63 - i, id: i < 3 ? 'minecraft:dirt' : 'minecraft:stone' })),
  ];
  const plan = planColumn(cells, { ref: 64, realTop: 70, rand: () => 0.99 });
  const at = y => plan.find(p => p.y === y);
  assert.equal(at(CEIL - 6).id, 'pale_oak_leaves');
  assert.equal(at(CEIL - 5).id, 'basalt');
  assert.equal(at(CEIL).id, 'pale_moss_block');
  assert.equal(at(CEIL + 1).id, 'soul_soil');
  assert.equal(at(CEIL + 9).id, 'soul_soil', '一番上は歩ける魂の土');
  assert.equal(at(CEIL + 4).id, 'deepslate');
  assert.equal(at(CEIL - 1), undefined, '草花は確率で根になる（rand が大きいときは置かない）');
  assert.deepEqual(plan.map(p => p.y), [...plan.map(p => p.y)].sort((a, b) => a - b));
  for (const p of plan) assert.ok(p.y >= MIRROR_MIN && p.y <= 319);
});

test('1列の写し方：元の高い山とは重ならず、範囲の外は切る', () => {
  const cells = Array.from({ length: 40 }, (_, i) => ({ y: 130 - i, id: 'minecraft:stone' }));
  const plan = planColumn(cells, { ref: 64, realTop: 250, rand: () => 0.5 });
  assert.ok(plan.every(p => p.y > 253));
  const none = planColumn(cells, { ref: 64, realTop: 400 });
  assert.deepEqual(none, []);
});

test('燃える空：上側にはときどき消えない青い炎、下側には燃えさし', () => {
  const cells = Array.from({ length: 12 }, (_, i) => ({ y: 64 - i, id: 'minecraft:stone' }));
  const fire = planColumn(cells, { ref: 64, realTop: 64, rand: (y, salt) => (salt === 2 ? 0.01 : 0.99) });
  assert.equal(fire.at(-1).id, 'soul_fire');
  assert.equal(fire.at(-2).id, 'soul_soil');
  const ember = planColumn(cells, { ref: 64, realTop: 64, rand: (y, salt) => (salt === 3 ? 0.01 : 0.99) });
  assert.equal(ember[0].id, 'magma');
});

test('裂け目の割合は設定に近い', () => {
  for (const ratio of [0.1, 0.2, 0.32]) {
    let n = 0, all = 0;
    for (let x = -300; x < 300; x += 2) for (let z = -300; z < 300; z += 3) { all++; if (riftAt(x, z, 4242, ratio)) n++; }
    assert.ok(Math.abs(n / all - ratio) < 0.06, `${ratio}: ${n / all}`);
  }
  assert.equal(riftAt(0, 0, 1, 0), false);
  assert.ok(riftThreshold(0.1) > riftThreshold(0.3));
});

test('決まった乱数は同じ入力で同じ値、0〜1', () => {
  assert.equal(hash01(1, 2, 3), hash01(1, 2, 3));
  assert.notEqual(hash01(1, 2, 3), hash01(1, 2, 4));
  for (let i = 0; i < 1000; i++) { const v = hash01(i, -i, 7); assert.ok(v >= 0 && v < 1); }
});

test('地域ごとの記録（16×16 チャンク＝256×256 ブロック）', () => {
  assert.deepEqual(regionOfChunk(0, 0), { rx: 0, rz: 0, index: 0 });
  assert.deepEqual(regionOfChunk(-1, -1), { rx: -1, rz: -1, index: 255 });
  assert.deepEqual(regionOfChunk(17, 2), { rx: 1, rz: 0, index: 18 });
  let m = emptyMask();
  for (const i of [0, 5, 255, 128]) m = maskSet(m, i);
  assert.equal(maskCount(m), 4);
  assert.ok(maskHas(m, 255) && maskHas(m, 5) && !maskHas(m, 6));
  m = maskSet(m, 5, false);
  assert.equal(maskCount(m), 3);
  assert.equal(maskHas('壊れた値', 3), false);
});

test('近い順にチャンクを並べる', () => {
  const list = spiralChunks(10, -4, 3);
  assert.deepEqual(list[0], { cx: 10, cz: -4, d: 0 });
  for (let i = 1; i < list.length; i++) assert.ok(list[i].d >= list[i - 1].d);
  assert.ok(list.length > 25 && list.length <= 49);
});

test('地面の判定', () => {
  assert.ok(isGround('minecraft:stone') && isGround('minecraft:iron_ore') && isGround('minecraft:white_terracotta'));
  assert.ok(!isGround('minecraft:oak_leaves') && !isGround('minecraft:air') && !isGround('minecraft:water'));
});
