// 地形破壊の計算（M4）：クレーター・峡谷・陥没・溶岩流・奈落・地形の書き換え。
// ゲームの API を使わない純粋な関数だけを置く。実際に壊すのは destruction.js。
//
// 出力する「仕事の一手」（op）
//   { k: 'col', x, z, y0, y1, b }      ：1列（x, z）の y0〜y1 を b で埋める（b='air' なら掘る）
//   { k: 'set', x, y, z, b, s? }       ：1ブロックを置く（s は状態）
//   { k: 'tf',  x, z, mode, depth, y? }：1列の上から depth 個のブロックを書き換える（mode は tfBlock）
//   { k: 'box', from, to, b, s? }      ：直方体を埋める（大きすぎるときは destruction.js が分ける）
import { hash01, short, transformBlock } from './mirror_core.js';

export const WORLD_BOTTOM = -64;
export const WORLD_TOP = 319;
const FLOOR = WORLD_BOTTOM + 1; // 岩盤の1段は残す

const clampY = y => Math.max(FLOOR, Math.min(WORLD_TOP, Math.round(y)));

function disc(r) {
  const out = [];
  const R = Math.ceil(r);
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz) / r;
      if (d <= 1.05) out.push({ dx, dz, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

/**
 * クレーター。中心 c（地表の高さ）、半径 r。中心ほど深い。
 * 上にある木や建物も clearAbove の高さまでまとめて吹き飛ばす。底は焼けた地面にする。
 */
export function planCrater(c, r, seed = 0, opts = {}) {
  const depthRatio = opts.depthRatio ?? 0.5;
  const clearAbove = opts.clearAbove ?? Math.max(8, Math.round(r * 0.9));
  const scorch = opts.scorch ?? ['blackstone', 'magma', 'netherrack', 'coarse_dirt', 'basalt'];
  const ops = [];
  for (const { dx, dz, d } of disc(r)) {
    const x = Math.round(c.x) + dx, z = Math.round(c.z) + dz;
    const jag = 0.88 + hash01(x, z, seed, 1) * 0.24;
    if (d * jag > 1) continue;
    const depth = r * depthRatio * (1 - d * d) * (0.8 + hash01(x, z, seed, 2) * 0.4);
    const y0 = clampY(c.y - depth);
    const y1 = clampY(c.y + clearAbove * (1 - d * 0.5));
    ops.push({ k: 'col', x, z, y0, y1, b: 'air' });
    if (scorch.length && hash01(x, z, seed, 3) < 0.55 && y0 - 1 > FLOOR) {
      ops.push({ k: 'set', x, y: y0 - 1, z, b: scorch[Math.floor(hash01(x, z, seed, 4) * scorch.length)] });
    }
  }
  return ops;
}

/**
 * 峡谷（地鳴りの大亀の足あと）。a から b へ、幅 width、深さ depth。
 */
export function planCanyon(a, b, y, width, depth, seed = 0) {
  const cols = new Map();
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(len / 2));
  const half = width / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
    const wob = 1 + (hash01(Math.round(px), Math.round(pz), seed, 5) - 0.5) * 0.5;
    for (const { dx, dz, d } of disc(half * wob)) {
      const x = Math.round(px) + dx, z = Math.round(pz) + dz;
      const key = `${x},${z}`;
      const dep = depth * (1 - d * d * 0.6) * (0.85 + hash01(x, z, seed, 6) * 0.3);
      if ((cols.get(key)?.dep ?? -1) < dep) cols.set(key, { x, z, dep, order: i });
    }
  }
  return [...cols.values()]
    .sort((p, q) => p.order - q.order)
    .map(p => ({ k: 'col', x: p.x, z: p.z, y0: clampY(y - p.dep), y1: clampY(y + 30), b: 'air' }));
}

/**
 * 陥没：地面が丸く抜け落ちる。深いときは底に溶岩がたまる。
 */
export function planSinkhole(c, r, depth, seed = 0) {
  const ops = [];
  for (const { dx, dz, d } of disc(r)) {
    const x = Math.round(c.x) + dx, z = Math.round(c.z) + dz;
    if (d * (0.9 + hash01(x, z, seed, 7) * 0.2) > 1) continue;
    const y0 = clampY(c.y - depth * (1 - d * 0.3));
    ops.push({ k: 'col', x, z, y0, y1: clampY(c.y + 12), b: 'air' });
    if (depth >= 20 && d < 0.6 && hash01(x, z, seed, 8) < 0.5) ops.push({ k: 'set', x, y: y0, z, b: 'lava' });
  }
  return ops;
}

/**
 * 溶岩流（灰の巨人の噴火）：火口から、決まった乱数で曲がりながら流れる。
 */
export function planLavaFlow(c, length, seed = 0) {
  const ops = planCrater(c, 4, seed, { depthRatio: 0.6, clearAbove: 10, scorch: ['magma', 'basalt'] });
  let x = c.x, z = c.z;
  let a = hash01(seed, 9) * Math.PI * 2;
  for (let i = 0; i < length; i++) {
    a += (hash01(seed, i, 10) - 0.5) * 0.9;
    x += Math.cos(a) * 1.5;
    z += Math.sin(a) * 1.5;
    const bx = Math.round(x), bz = Math.round(z);
    ops.push({ k: 'col', x: bx, z: bz, y0: clampY(c.y), y1: clampY(c.y + 8), b: 'air' });
    ops.push({ k: 'set', x: bx, y: clampY(c.y - 1), z: bz, b: i % 4 === 0 ? 'lava' : 'magma' });
    const side = hash01(bx, bz, seed, 11) < 0.5 ? 1 : -1;
    ops.push({ k: 'tf', x: bx + side, z: bz, mode: 'ash', depth: 3 });
    ops.push({ k: 'tf', x: bx, z: bz - side, mode: 'ash', depth: 3 });
  }
  return ops;
}

/**
 * 奈落（虚の通り道）：岩盤の上まで全部消える。
 */
export function planAbyss(a, b, width, seed = 0) {
  const ops = planCanyon(a, b, 0, width, 0, seed);
  return ops.map(op => ({ ...op, y0: FLOOR, y1: WORLD_TOP }));
}

/**
 * 地形の書き換え（裏返し・枯れ・ネザー化・エンド化・凍獄・灰・天鉱・水没・底界・元に戻す）。
 * chance：その列を書き換える割合（ふちをまだらにする）
 */
export function planTransform(c, r, mode, seed = 0, { depth = 4, chance = 1 } = {}) {
  const ops = [];
  for (const { dx, dz, d } of disc(r)) {
    const x = Math.round(c.x) + dx, z = Math.round(c.z) + dz;
    const p = d < 0.6 ? chance : chance * (1 - (d - 0.6) * 2);
    if (hash01(x, z, seed, 12) >= p) continue;
    ops.push({ k: 'tf', x, z, mode, depth, y: c.y === undefined ? undefined : Math.round(c.y + 20) });
  }
  return ops;
}

const LOG = /_(?:log|wood|stem|hyphae)$/;
const LEAF = /_leaves$|^leaves2?$|azalea_leaves/;
const PLANT = /^(?:short_grass|tall_grass|fern|large_fern|.*_flower|poppy|dandelion|.*_tulip|.*_orchid|allium|azure_bluet|oxeye_daisy|cornflower|lily_of_the_valley|sweet_berry_bush|.*_sapling|deadbush|vine)$/;

/**
 * 書き換え方。戻り値：新しいブロック名（minecraft: なし）／'air'／undefined（そのまま）
 */
export function tfBlock(mode, typeId, rand = 0.5) {
  const id = short(typeId);
  if (!id || id === 'air' || id === 'bedrock' || !String(typeId).startsWith('minecraft:')) return undefined;
  switch (mode) {
    case 'invert': {
      const t = transformBlock(typeId);
      return t && t.id !== id ? t.id : undefined;
    }
    case 'wither':
      if (id === 'grass_block' || id === 'podzol' || id === 'moss_block') return 'soul_soil';
      if (id === 'dirt' || id === 'farmland' || id === 'grass_path') return 'coarse_dirt';
      if (LEAF.test(id) || PLANT.test(id)) return 'air';
      if (LOG.test(id)) return rand < 0.5 ? 'basalt' : 'air';
      if (id === 'water' || id === 'flowing_water') return 'air';
      return undefined;
    case 'nether':
      if (id === 'grass_block' || id === 'dirt' || id === 'stone' || id === 'podzol' || id === 'coarse_dirt') {
        return rand < 0.08 ? 'magma' : rand < 0.14 ? 'crimson_nylium' : 'netherrack';
      }
      if (id === 'sand' || id === 'gravel') return 'soul_sand';
      if (LEAF.test(id) || PLANT.test(id)) return rand < 0.15 ? 'fire' : 'air';
      if (LOG.test(id)) return 'crimson_stem';
      if (id === 'water' || id === 'flowing_water') return rand < 0.3 ? 'lava' : 'obsidian';
      return undefined;
    case 'end':
      if (id === 'grass_block' || id === 'dirt' || id === 'stone' || id === 'sand' || id === 'gravel' || id === 'podzol') {
        return rand < 0.06 ? 'air' : 'end_stone';
      }
      if (LEAF.test(id) || PLANT.test(id)) return 'air';
      if (LOG.test(id)) return rand < 0.3 ? 'chorus_plant' : 'air';
      return undefined;
    case 'freeze':
      if (id === 'lava' || id === 'flowing_lava') return 'blue_ice';
      if (id === 'fire') return 'soul_fire';
      if (id === 'magma') return 'packed_ice';
      if (id === 'netherrack' && rand < 0.35) return 'soul_soil';
      return undefined;
    case 'ash':
      if (id === 'grass_block' || id === 'podzol' || id === 'dirt') return rand < 0.5 ? 'coarse_dirt' : 'gravel';
      if (LEAF.test(id) || PLANT.test(id)) return 'air';
      if (LOG.test(id)) return rand < 0.6 ? 'basalt' : 'air';
      if (id === 'water' || id === 'flowing_water') return 'air';
      return undefined;
    case 'tenkou':
      if (id === 'stone' || id === 'deepslate' || id === 'tuff' || id === 'dirt' || id === 'grass_block') {
        return rand < 0.12 ? 'tengai:tenkou_ore' : rand < 0.5 ? 'blackstone' : 'deepslate';
      }
      return undefined;
    case 'flood':
      if (LEAF.test(id) || PLANT.test(id) || LOG.test(id)) return 'air';
      return 'water';
    case 'deep':
      // 底界（天地合一のあと、地の底からせり上がる深層暗域）
      if (id === 'grass_block' || id === 'podzol' || id === 'moss_block' || id === 'mycelium') return rand < 0.1 ? 'sculk_catalyst' : 'sculk';
      if (id === 'dirt' || id === 'coarse_dirt' || id === 'grass_path' || id === 'farmland') return rand < 0.5 ? 'sculk' : 'cobbled_deepslate';
      if (id === 'stone' || id === 'andesite' || id === 'diorite' || id === 'granite' || id === 'tuff') return 'deepslate';
      if (id === 'sand' || id === 'gravel') return 'tuff';
      if (LEAF.test(id) || PLANT.test(id)) return rand < 0.2 ? 'sculk_vein' : 'air';
      if (LOG.test(id)) return 'polished_deepslate';
      return undefined;
    case 'restore':
      if (id === 'soul_soil' || id === 'coarse_dirt' || id === 'netherrack' || id === 'end_stone') return 'grass_block';
      if (id === 'pale_moss_block') return 'grass_block';
      return undefined;
    default:
      return undefined;
  }
}

/**
 * 地のせり上がり（底界）：地表から上へ、丸い丘とトゲが盛り上がる。c.y は地表の高さ。
 * 中心ほど高く、ところどころに深層岩のトゲが立つ。てっぺんはスカルク。
 */
export function planUpheaval(c, r, height, seed = 0) {
  const ops = [];
  for (const { dx, dz, d } of disc(r)) {
    const x = Math.round(c.x) + dx, z = Math.round(c.z) + dz;
    let h = Math.round(height * (1 - d * d) * (0.75 + hash01(x, z, seed, 21) * 0.5));
    if (hash01(x, z, seed, 22) < 0.04 && d < 0.85) h += Math.round(height * (0.6 + hash01(x, z, seed, 23)));
    if (h <= 0) continue;
    const top = clampY(c.y + h);
    if (top - 1 > c.y) ops.push({ k: 'col', x, z, y0: clampY(c.y + 1), y1: top - 1, b: hash01(x, z, seed, 24) < 0.3 ? 'cobbled_deepslate' : 'deepslate' });
    ops.push({ k: 'set', x, y: top, z, b: hash01(x, z, seed, 25) < 0.08 ? 'sculk_catalyst' : 'sculk' });
  }
  return ops;
}

// 仕事の一手が置き換えるおおよそのブロック数（重さの見積もりに使う）
export function opCost(op) {
  if (op.k === 'col') return Math.abs(op.y1 - op.y0) + 1;
  if (op.k === 'box') {
    return (Math.abs(op.to.x - op.from.x) + 1) * (Math.abs(op.to.y - op.from.y) + 1) * (Math.abs(op.to.z - op.from.z) + 1);
  }
  if (op.k === 'tf') return op.depth * 2;
  return 1;
}

// 大きすぎる直方体を、1回 32768 ブロック以下に分ける
export function splitBox(op, limit = 32768) {
  const lo = { x: Math.min(op.from.x, op.to.x), y: Math.min(op.from.y, op.to.y), z: Math.min(op.from.z, op.to.z) };
  const hi = { x: Math.max(op.from.x, op.to.x), y: Math.max(op.from.y, op.to.y), z: Math.max(op.from.z, op.to.z) };
  const area = (hi.x - lo.x + 1) * (hi.z - lo.z + 1);
  const rows = Math.max(1, Math.floor(limit / area));
  if (area > limit) {
    // 1段でも多すぎるときは x で分ける
    const out = [];
    const width = Math.max(1, Math.floor(limit / (hi.z - lo.z + 1)));
    for (let x = lo.x; x <= hi.x; x += width) {
      for (let y = lo.y; y <= hi.y; y++) {
        out.push({ ...op, from: { x, y, z: lo.z }, to: { x: Math.min(hi.x, x + width - 1), y, z: hi.z } });
      }
    }
    return out;
  }
  const out = [];
  for (let y = lo.y; y <= hi.y; y += rows) {
    out.push({ ...op, from: { ...lo, y }, to: { ...hi, y: Math.min(hi.y, y + rows - 1) } });
  }
  return out;
}

/**
 * 守り（設定）で残す場所を除いた 'col' の分割。
 * keep(y) が true の高さは置き換えない。戻り値：[{ y0, y1 }]
 */
export function splitColumn(y0, y1, keepYs) {
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
  const keep = [...new Set(keepYs)].filter(y => y >= lo && y <= hi).sort((a, b) => a - b);
  const out = [];
  let start = lo;
  for (const y of keep) {
    if (y > start) out.push({ y0: start, y1: y - 1 });
    start = y + 1;
  }
  if (start <= hi) out.push({ y0: start, y1: hi });
  return out;
}
