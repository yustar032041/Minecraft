// 天蓋戦争 M2〜M9 の純粋な計算（地域・物語の状態・地形破壊・建物・落ちる島・印・文章）の試験。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FLAG, applyEvent, decodeRegion, diffuse, dominant, encodeRegion, fogFor, hasFlag, newRegion, parseRegionKey, regionKey,
  regionOf, shares, skyHeight, spawnPlan, stepRegion, worldTotals,
} from '../addons/tengai/BehaviorPack/scripts/core/regions.js';
import {
  brokenKusabi, dragonSide, endingFor, giantsToWake, intactKusabi, islandsTonight, nightPlan, kusabiCount, kusabiLayout, newWorld,
  nextChapter, nextCycleWorld, normalizeWorld, siegeDamage, witherAwakening,
} from '../addons/tengai/BehaviorPack/scripts/core/world_state.js';
import {
  opCost, planAbyss, planCanyon, planCrater, planLavaFlow, planSinkhole, planTransform, planUpheaval, splitBox, splitColumn, tfBlock,
} from '../addons/tengai/BehaviorPack/scripts/core/destruction_core.js';
import { castlePlan, kusabiShrinePlan, pillarPlan, turtleMountPlan } from '../addons/tengai/BehaviorPack/scripts/core/structures_core.js';
import { BLOCK_VARIANTS, ISLAND_SIZES, fallY, landingBoxes, lookFor, planIsland } from '../addons/tengai/BehaviorPack/scripts/core/island_core.js';
import { SIGIL_IDS, attackEffects, dodgeChance, learnSigil, normalizeLoadout, quakeOnLanding, slotsFor, toggleSigil } from '../addons/tengai/BehaviorPack/scripts/core/skills.js';
import { HOW_TO_PLAY, RECORDS, appendChronicle, chronicleLine, kanjiNumber, placeName } from '../addons/tengai/BehaviorPack/scripts/core/texts.js';

const VANILLA = new Set(fs.readFileSync(new URL('./schemas/bedrock/vanilla_block_ids_1.26.60.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean));
const CUSTOM = new Set(fs.readdirSync(new URL('../addons/tengai/BehaviorPack/blocks/', import.meta.url)).map(f => `tengai:${f.replace('.json', '')}`));
const valid = b => (b.includes(':') ? CUSTOM.has(b) || VANILLA.has(b) : VANILLA.has(`minecraft:${b}`));
function assertOpsValid(ops, label) {
  const bad = new Set();
  for (const op of ops) {
    if (op.b && !valid(op.b)) bad.add(op.b);
    if (op.k === 'box') assert.ok(opCost(op) > 0);
  }
  assert.deepEqual([...bad], [], `${label} の正しくないブロック名`);
}

test('地域：鍵・保存・割合', () => {
  assert.deepEqual(regionOf(-1, 300), { rx: -1, rz: 1 });
  const k = regionKey('minecraft:nether', 2, -3);
  assert.deepEqual(parseRegionKey(k), { dim: 'n', rx: 2, rz: -3 });
  const r = newRegion('o');
  const back = decodeRegion(encodeRegion(r), 'o');
  assert.deepEqual(back, r);
  const s = shares(r);
  assert.ok(Math.abs(s.omote + s.han + s.kui - 1) < 1e-9);
  assert.equal(dominant(r), 'omote');
  assert.equal(fogFor(r), 'tengai:fog_omote');
  assert.equal(skyHeight(r), 5);
});

test('地域：反転軍が押し続けると天が下がり、接触地帯になる', () => {
  let r = newRegion('o');
  for (let i = 0; i < 400; i++) r = stepRegion(r, { chapter: 3, cycle: 3, night: true, players: 0 });
  assert.equal(dominant(r), 'han');
  assert.ok(r.inv > 90, `反転度 ${r.inv}`);
  assert.equal(skyHeight(r), 0);
  assert.ok(hasFlag(r, FLAG.CONTACT));
  // 天柱を崩すと大きく戻る
  const after = applyEvent({ ...r, flags: r.flags | FLAG.PILLAR }, { type: 'pillar_broken' });
  assert.ok(after.inv < r.inv && after.h < r.h && !hasFlag(after, FLAG.PILLAR));
});

test('地域：倒され方で部隊の構成が変わる（遠くから撃つ人には空の部隊）', () => {
  let r = newRegion('o');
  for (let i = 0; i < 6; i++) r = applyEvent(r, { type: 'kill_han', unit: 'inf', ranged: true });
  const sky0 = r.comp[1];
  r = stepRegion(r, {});
  assert.ok(r.comp[1] > sky0);
  assert.equal(r.comp.reduce((a, b) => a + b, 0), 100);
});

test('地域：にじみと合計、出現の内わけ', () => {
  const a = { ...newRegion('o'), h: 900 };
  const b = newRegion('o');
  const out = diffuse(new Map([['0,0', a], ['1,0', b]]));
  assert.ok(out.get('1,0').h > b.h);
  const t = worldTotals([...out.values()]);
  assert.ok(Math.abs(t.omote + t.han + t.kui - 1) < 1e-9);
  const plan = spawnPlan({ ...newRegion('o'), h: 800 }, { budget: 10, night: true, chapter: 2, rand: () => 0 });
  const kinds = plan.map(p => p.kind);
  assert.ok(kinds.includes('inf'));
  assert.ok(kinds.includes('wither_skeleton'));
  assert.deepEqual(spawnPlan(newRegion('o'), { budget: 0 }), []);
});

test('物語の状態：楔の数と配置', () => {
  assert.deepEqual([1, 2, 3, 5].map(kusabiCount), [7, 9, 12, 12]);
  const l = kusabiLayout(1, 42, { x: 100, z: -50 });
  assert.equal(l.length, 7);
  assert.equal(new Set(l.map(k => k.name)).size, 7);
  assert.deepEqual(l.map(k => k.dim).join(''), 'oooonne');
  const w = newWorld(1, 42);
  assert.equal(intactKusabi(w), 7);
  assert.equal(brokenKusabi(w), 0);
  assert.equal(JSON.stringify(normalizeWorld(JSON.parse(JSON.stringify(w)), 42).kusabi), JSON.stringify(w.kusabi));
  assert.equal(normalizeWorld(null, 1).cycle, 1);
});

test('物語の状態：章・結末・二柱', () => {
  const w = newWorld(1, 1);
  assert.equal(nextChapter(0, w, { days: 0 }), 0);
  assert.equal(nextChapter(0, w, { days: 2 }), 1);
  assert.equal(nextChapter(1, w, { days: 3, totals: { omote: 0.5, han: 0.3, kui: 0.4 } }), 2);
  const broken = { ...w, kusabi: w.kusabi.map((k, i) => (i < 5 ? { ...k, state: 'broken' } : k)) };
  assert.equal(nextChapter(2, broken, { days: 10 }), 3);
  assert.equal(endingFor({ omote: 0.6, han: 0.2, kui: 0.2 }, w), 'reseal');
  assert.equal(endingFor({ omote: 0.2, han: 0.6, kui: 0.2 }, w), 'inversion');
  assert.equal(endingFor({ omote: 0.35, han: 0.33, kui: 0.32 }, w), 'union');
  assert.equal(endingFor({ omote: 0.9, han: 0, kui: 0.1 }, { ...w, kusabi: w.kusabi.map(k => ({ ...k, state: 'broken' })) }), 'inversion');
  assert.equal(dragonSide({ omote: 0.5, han: 0.3, kui: 0.2 }), 'ally');
  assert.equal(dragonSide({ omote: 0.2, han: 0.3, kui: 0.5 }), 'eaten');
  assert.equal(witherAwakening({ omote: 2, han: 3, kui: 0 }), 'ura');
  assert.equal(witherAwakening({ omote: 2, han: 2, kui: 2 }), null);
});

test('物語の状態：天喰いの目覚め・周期・島の数・楔の削られ方', () => {
  const w = newWorld(1, 1);
  assert.deepEqual(giantsToWake(w, 1, 20), []);
  assert.deepEqual(giantsToWake(w, 2, 9), ['kame']);
  const w2 = { ...w, giants: [{ type: 'kame', state: 'awake' }] };
  const next = nextCycleWorld(w2, 'reseal', 5, { x: 0, z: 0 });
  assert.equal(next.cycle, 2);
  assert.equal(next.kusabi.length, 9);
  assert.equal(next.threat, 'reseal');
  assert.deepEqual(next.oldGiants, [{ type: 'kame', elder: 1 }]);
  assert.equal(giantsToWake(next, 2, 9, next.oldGiants)[0], 'kame');
  // v1.5.0：ひと晩に何度も落ちてくる（序盤でも 2 回以上、終盤は最大 8 回）
  assert.ok(islandsTonight(0.1, 0, w) >= 2);
  assert.ok(islandsTonight(0.1, 1, w) >= 3);
  assert.ok(islandsTonight(0.6, 2, next) > islandsTonight(0.1, 1, w));
  assert.equal(islandsTonight(0.9, 3, { ...next, cycle: 5 }), 8);
  for (const n of [2, 5, 8]) {
    const plan = nightPlan(n, () => 0.5);
    assert.equal(plan.length, n);
    assert.equal(plan[0].small, false);
    for (let i = 0; i < n; i++) {
      assert.ok(plan[i].at >= 13000 && plan[i].at < 23000, String(plan[i].at));
      if (i) assert.ok(plan[i].at - plan[i - 1].at >= 600, 'spaced');
    }
  }
  assert.equal(siegeDamage(0.5, true, w), 0);
  assert.ok(siegeDamage(0.5, false, next) > siegeDamage(0.5, false, w));
});

test('地形破壊：クレーター・峡谷・陥没・溶岩・奈落・書き換え', () => {
  const c = { x: 10, y: 64, z: -5 };
  const crater = planCrater(c, 8, 1);
  assert.ok(crater.length > 100);
  assert.ok(crater.every(op => op.k === 'col' ? op.y0 <= op.y1 : true));
  assertOpsValid(crater, 'クレーター');
  assertOpsValid(planCanyon({ x: 0, z: 0 }, { x: 30, z: 10 }, 64, 4, 10, 2), '峡谷');
  assertOpsValid(planSinkhole(c, 6, 20, 3), '陥没');
  assertOpsValid(planLavaFlow(c, 20, 4), '溶岩');
  const abyss = planAbyss({ x: 0, z: 0 }, { x: 10, z: 0 }, 2, 5);
  assert.ok(abyss.every(op => op.k !== 'col' || op.y0 > -64), '岩盤は残す');
  assertOpsValid(abyss, '奈落');
  for (const mode of ['invert', 'wither', 'nether', 'end', 'freeze', 'ash', 'tenkou', 'flood', 'restore']) {
    const ops = planTransform(c, 5, mode, 1);
    assert.ok(ops.length > 0);
    for (const id of ['minecraft:grass_block', 'minecraft:stone', 'minecraft:oak_log', 'minecraft:sand', 'minecraft:water', 'minecraft:dirt', 'minecraft:deepslate']) {
      const out = tfBlock(mode, id, 0.3);
      if (out) assert.ok(valid(out), `${mode} ${id} → ${out}`);
    }
  }
});

test('地形破壊：大きな箱は 32768 ブロック以下に分ける・置いたブロックを避ける', () => {
  const op = { k: 'box', from: { x: 0, y: 0, z: 0 }, to: { x: 63, y: 63, z: 63 }, b: 'air' };
  const parts = splitBox(op);
  assert.ok(parts.every(p => opCost(p) <= 32768));
  assert.equal(parts.reduce((a, p) => a + opCost(p), 0), 64 ** 3);
  assert.deepEqual(splitColumn(0, 10, [3, 7]), [{ y0: 0, y1: 2 }, { y0: 4, y1: 6 }, { y0: 8, y1: 10 }]);
});

test('建物：天柱・楔の遺跡・楔炉・逆さ城・大亀の山のブロック名が正しい', () => {
  const p = pillarPlan({ x: 0, z: 0 }, 1, { ground: 70 });
  assert.ok(p.top <= 300 && p.top > 250);
  assert.ok(p.ops.some(op => op.b === 'tengai:pillar_core'));
  assertOpsValid(p.ops, '天柱');
  for (const kind of ['o', 'n', 'e']) {
    const s = kusabiShrinePlan({ x: 5, z: 5 }, 64, 1, kind);
    assert.ok(s.ops.some(op => op.b === 'tengai:kusabi'));
    assert.equal(Boolean(s.forge), kind === 'n');
    assertOpsValid(s.ops, `楔の遺跡 ${kind}`);
  }
  const c = castlePlan({ x: 0, y: 90, z: 170 }, 30, 1, { x: 0, z: 40 });
  assert.equal(c.throne.y, 92);
  assertOpsValid(c.ops, '逆さ城');
  for (const op of c.ops) if (op.k === 'box') assert.ok(op.from.y >= -64 && op.to.y <= 319);
  assertOpsValid(turtleMountPlan({ x: 0, z: 0 }, 64, 12, 1), '大亀の山');
});

test('落ちる島：上下さかさまの裏の色になり、着地の箱がそろう', () => {
  assert.ok(BLOCK_VARIANTS.length <= 64, '見た目の数は tengai:look の範囲内');
  for (const v of BLOCK_VARIANTS) assert.ok(valid(v.block ?? v.id ?? v[0] ?? ''), JSON.stringify(v));
  const cells = [{ y: 64, id: 'minecraft:grass_block' }, { y: 63, id: 'minecraft:dirt' }, { y: 62, id: 'minecraft:dirt' }, { y: 61, id: 'minecraft:stone' }];
  const columns = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) columns.push({ i, j, cells });
  const size = ISLAND_SIZES.standard;
  const cubes = planIsland(columns, { ...size, ref: 64 });
  assert.ok(cubes.length > 10 && cubes.length <= size.maxCubes);
  assert.ok(cubes.every(c => valid(c.block)));
  assert.ok(cubes.every(c => Number.isInteger(c.variant) && c.variant >= 0 && c.variant < 64));
  assert.ok(!cubes.some(c => c.block === 'grass_block'), '裏の色');
  const plain = planIsland(columns, { ...size, ref: 64, flip: false });
  assert.ok(plain.some(c => c.block === 'grass_block' || c.block === 'dirt'), '裏返りのあとはふつうの色');
  const boxes = landingBoxes(cubes, { x: 0, y: 60, z: 0 }, size.cube);
  assert.equal(boxes.length, cubes.length);
  assert.equal(Math.min(...boxes.map(b => b.from.y)), 60 - size.cube + 1);
  assert.equal(fallY(0, 90, 200, 64), 200);
  assert.equal(fallY(90, 90, 200, 64), 64);
  assert.ok(fallY(45, 90, 200, 64) > 132, 'だんだん速く落ちる');
  assert.equal(lookFor('minecraft:oak_log').block !== undefined, true);
});

test('印：覚える・段階・付け外し・効果', () => {
  let l = normalizeLoadout(null, 1);
  assert.equal(slotsFor(1), 2);
  assert.equal(slotsFor(9), 5);
  ({ loadout: l } = learnSigil(l, 'hai', 1));
  ({ loadout: l } = learnSigil(l, 'hai', 1));
  ({ loadout: l } = learnSigil(l, 'tenkou', 1));
  ({ loadout: l } = learnSigil(l, 'uro', 1));
  assert.equal(l.owned.hai, 2);
  assert.deepEqual(l.equipped, ['hai', 'tenkou'], '付けられる数は2つまで');
  l = toggleSigil(l, 'tenkou', 1);
  l = toggleSigil(l, 'uro', 1);
  assert.deepEqual(l.equipped, ['hai', 'uro']);
  const fx = attackEffects(l, { family: 'han' });
  assert.equal(fx.burn, 6);
  assert.equal(fx.fixed, 0);
  assert.equal(dodgeChance(l), 0.12);
  assert.equal(quakeOnLanding(l, 10), undefined);
  assert.equal(learnSigil(l, 'nothing', 1).changed, false);
  assert.equal(SIGIL_IDS.length, 7);
});

test('文章：地名・数字・年代記・遊び方・記録', () => {
  assert.equal(placeName(1, 'o', 2, 3), placeName(1, 'o', 2, 3));
  assert.ok(placeName(1, 'n', 0, 0).startsWith('炉の'));
  assert.deepEqual([0, 7, 10, 13, 20, 42].map(kanjiNumber), ['〇', '七', '十', '十三', '二十', '四十二']);
  assert.equal(chronicleLine(3, '灰原', '灰の巨人が目覚めた'), '第三周期、灰原で灰の巨人が目覚めた');
  let list = [];
  for (let i = 0; i < 100; i++) list = appendChronicle(list, `出来事${i}`);
  assert.equal(list.length, 80);
  assert.equal(appendChronicle(['a'], 'a').length, 1);
  for (const [t, body] of HOW_TO_PLAY) assert.ok(t.length < 20 && body.length < 500);
  assert.equal(RECORDS.length, 8);
});

test('底界：地のせり上がりは中心ほど高い丘で、てっぺんはスカルク。書き換えも正しい名前', () => {
  const c = { x: 100, y: 64, z: -40 };
  const ops = planUpheaval(c, 12, 14, 7);
  assert.ok(ops.length > 200);
  assert.deepEqual(ops, planUpheaval(c, 12, 14, 7), '同じ種なら同じ形');
  const tops = new Map(ops.filter(o => o.k === 'set').map(o => [`${o.x},${o.z}`, o.y]));
  const center = tops.get('100,-40');
  const edge = Math.min(...[...tops].filter(([k]) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - 100, z + 40) > 10; }).map(([, y]) => y));
  assert.ok(center > edge, `中心 ${center} > 端 ${edge}`);
  for (const o of ops) {
    assert.ok(valid(o.b), o.b);
    if (o.k === 'set') assert.match(o.b, /sculk/);
    if (o.k === 'col') assert.ok(o.y0 === 65 && o.y1 >= o.y0 && o.y1 <= 318);
  }
  for (const id of ['grass_block', 'dirt', 'stone', 'sand', 'oak_leaves', 'oak_log', 'short_grass', 'podzol']) {
    for (const r of [0.05, 0.5, 0.95]) {
      const out = tfBlock('deep', `minecraft:${id}`, r);
      assert.ok(out === undefined || out === 'air' || valid(out), `${id} → ${out}`);
    }
  }
  assert.equal(tfBlock('deep', 'minecraft:stone'), 'deepslate');
  assert.equal(tfBlock('deep', 'minecraft:bedrock'), undefined);
});
