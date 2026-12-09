// 地形破壊の実行（M4）。destruction_core.js が作った「仕事の一手」を、
// system.runJob で少しずつ実行し、数秒かけて崩れていく演出にして重さを分散する。
// 守りの設定（結界石の周り・プレイヤーが置いたブロック）と、八界風記の構造物よけもここで行う。
import { BlockVolume, system, world } from '@minecraft/server';
import { opCost, splitBox, splitColumn, tfBlock } from './core/destruction_core.js';
import { hash01 } from './core/mirror_core.js';
import { getSettings, getWorld, readJson, readString, writeJson, writeString } from './store.js';
import { TERRITORY_KEY, WARD_BLOCKS, addWardTo, guardAt } from './core/guards.js';
import { DIM_ID } from './core/regions.js';
import { announceHeavy, hakkaiPresent } from './hakkai_link.js';
import { dim, isStoryDim, loadFactor, perm } from './common.js';
import { regionEvent } from './world_change.js';
import { lampGuards } from './shizume.js';

// 壊さないブロック（物語に必要なもの・エンドの出口など）
export const NEVER = Object.freeze([
  'minecraft:bedrock', 'minecraft:end_portal', 'minecraft:end_portal_frame', 'minecraft:end_gateway',
  'tengai:kusabi', 'tengai:forge', 'tengai:ward', 'tengai:shizume', 'tengai:great_ward', 'tengai:keystone',
]);
const NEVER_SET = new Set(NEVER);
const WARD_KEY = 'tengai:wards';
const MAX_RETRY = 30;

const queue = [];
let running = false;
const stats = { jobs: 0, blocks: 0, skipped: 0, deferred: 0 };

/**
 * 破壊の仕事を入れる。
 * opts: { label, front（先に回す）, onDone(result), retry（読み込まれていない部分を後でやり直す）, source（地域に記録する場所） }
 */
export function enqueue(dimId, ops, opts = {}) {
  if (!isStoryDim(dimId) || !ops?.length) return false;
  const job = { dimId, ops, label: opts.label ?? '破壊', onDone: opts.onDone, retry: opts.retry ?? false, tries: 0, source: opts.source, protectCheck: opts.protectCheck ?? true };
  if (opts.front) queue.unshift(job); else queue.push(job);
  kick();
  return true;
}

export function destructionStats() {
  return { ...stats, queue: queue.length, running };
}

function kick() {
  if (running || !queue.length) return;
  running = true;
  announceHeavy(true);
  system.runJob(worker());
}

function* worker() {
  try {
    while (queue.length) {
      const job = queue.shift();
      yield* runJob(job);
    }
  } finally {
    running = false;
    announceHeavy(false);
  }
}

// ---- 守り ------------------------------------------------------------

// 結界石・大結界の柱・天守の要石の記録（t：'great' / 'key'。無いものは結界石）
let wardCache;
export function wards() {
  if (!wardCache) {
    const list = readJson(WARD_KEY, []);
    wardCache = Array.isArray(list) ? list.filter(w => w && typeof w.d === 'string' && Number.isFinite(w.x)) : [];
  }
  return wardCache;
}
function saveWards(list) {
  wardCache = list;
  writeJson(WARD_KEY, list);
}
export function addWard(dimId, loc, kind = 'ward') {
  saveWards(addWardTo(wards(), { d: dimId, x: loc.x, y: loc.y, z: loc.z, t: kind }));
}
export function removeWard(dimId, loc) {
  saveWards(wards().filter(w => !(w.d === dimId && w.x === loc.x && w.y === loc.y && w.z === loc.z)));
}
// v1.0.0 広い守り：結界石・楔・崩した天柱の跡は、守りの設定に関係なくいつでも効く（core/guards.js）
function guardLists() {
  let kusabi = [], sanctuaries = [];
  try {
    const w = getWorld();
    kusabi = (w.kusabi ?? []).map(k => ({ state: k.state, dimId: DIM_ID[k.dim] ?? 'minecraft:overworld', x: k.x, z: k.z }));
    sanctuaries = (w.pillars ?? []).filter(p => p.broken).map(p => ({ d: p.dimId ?? DIM_ID[p.dim] ?? 'minecraft:overworld', x: p.x, z: p.z }));
  } catch { /* 世界の記録が読めない */ }
  return { wards: wards(), kusabi, sanctuaries, territories: territories() };
}

// 結界の縄張り図で決めた四角（core/guards.js の makeTerritory）
let terrCache;
export function territories() {
  if (!terrCache) {
    const list = readJson(TERRITORY_KEY, []);
    terrCache = Array.isArray(list) ? list.filter(t => t && typeof t.d === 'string' && [t.x1, t.z1, t.x2, t.z2].every(Number.isFinite)) : [];
  }
  return terrCache;
}
export function saveTerritories(list) {
  terrCache = list;
  writeJson(TERRITORY_KEY, list);
}

// モンスターが起こす爆発（クリーパー・ウィザー・異形など）は、守りの中のブロックを壊さない。
// プレイヤーの TNT などは今までどおり（source が monster の家族のときだけ）。
function onExplosion(ev) {
  let monster = false;
  try { monster = !!ev.source?.getComponent('minecraft:type_family')?.hasTypeFamily('monster'); } catch { monster = false; }
  if (!monster) return;
  const dimId = ev.dimension.id;
  const blocks = ev.getImpactedBlocks();
  if (!blocks.length) return;
  const lists = guardLists();
  const memo = new Map();
  const guarded = (x, z) => {
    const k = `${x},${z}`;
    if (!memo.has(k)) memo.set(k, lampGuards(dimId, x, z) || nearWard(dimId, x, z, lists));
    return memo.get(k);
  };
  const keep = blocks.filter(b => !guarded(b.location.x, b.location.z));
  if (keep.length !== blocks.length) ev.setImpactedBlocks(keep);
}
function nearWard(dimId, x, z, lists) {
  return guardAt(dimId, x, z, lists) !== undefined;
}

// プレイヤーが置いたブロック（守りの設定が「置いたブロックは壊れない」のときだけ記録する）
const placedCache = new Map();
const placedKey = (dimId, cx, cz) => `tengai:pl_${dimId === 'minecraft:overworld' ? 'o' : dimId === 'minecraft:nether' ? 'n' : 'e'}_${cx}_${cz}`;
function placedSet(dimId, cx, cz) {
  const key = placedKey(dimId, cx, cz);
  if (!placedCache.has(key)) {
    const raw = readString(key);
    placedCache.set(key, new Set(raw ? raw.split(',').filter(Boolean) : []));
  }
  return placedCache.get(key);
}
const pack = (x, y, z) => ((x & 15) | ((z & 15) << 4) | ((y + 64) << 8)).toString(36);
export function recordPlaced(dimId, loc, on = true) {
  if (getSettings().protect !== 'placed' || !isStoryDim(dimId)) return;
  const cx = Math.floor(loc.x / 16), cz = Math.floor(loc.z / 16);
  const set = placedSet(dimId, cx, cz);
  const k = pack(loc.x, loc.y, loc.z);
  if (on) { if (set.size >= 3000) return; set.add(k); } else set.delete(k);
  writeString(placedKey(dimId, cx, cz), [...set].join(','));
}
function placedYs(dimId, x, z) {
  const set = placedSet(dimId, Math.floor(x / 16), Math.floor(z / 16));
  if (!set.size) return [];
  const ys = [];
  for (const k of set) {
    const v = parseInt(k, 36);
    if ((v & 15) === (x & 15) && ((v >> 4) & 15) === (z & 15)) ys.push((v >> 8) - 64);
  }
  return ys;
}

// 最近置かれたブロック（守りの設定に関係なく覚える。虚ろ人が盗む先）。次元ごとに全部で新しい順に 900 個まで
const RECENT_KEY = 'tengai:recent_pl';
const RECENT_MAX = 900;
let recent;
let recentDirty = false;
const dimCode = dimId => (dimId === 'minecraft:overworld' ? 'o' : dimId === 'minecraft:nether' ? 'n' : 'e');
function recentList() {
  if (!recent) {
    const raw = readJson(RECENT_KEY, []);
    recent = Array.isArray(raw) ? raw.filter(r => Array.isArray(r) && r.length === 4) : [];
  }
  return recent;
}
export function recordRecent(dimId, loc, on = true) {
  if (!isStoryDim(dimId)) return;
  const d = dimCode(dimId);
  const list = recentList().filter(r => !(r[0] === d && r[1] === loc.x && r[2] === loc.y && r[3] === loc.z));
  if (on) list.push([d, loc.x, loc.y, loc.z]);
  recent = list.slice(-RECENT_MAX);
  recentDirty = true;
}
export function forgetRecent(dimId, loc) {
  recordRecent(dimId, { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) }, false);
}
export function recentPlacedNear(dimId, loc, r) {
  const d = dimCode(dimId);
  const out = [];
  for (const [dd, x, y, z] of recentList()) {
    if (dd !== d) continue;
    if ((x - loc.x) ** 2 + (z - loc.z) ** 2 <= r * r && Math.abs(y - loc.y) < 24) out.push({ x, y, z });
  }
  return out;
}
// 守られている場所か（天鎮めの灯・結界石・楔・崩した天柱の跡は、どれもいつでも効く）
export function guardNameAt(dimId, loc) {
  if (lampGuards(dimId, loc.x, loc.z)) return 'lamp';
  return guardAt(dimId, loc.x, loc.z, guardLists());
}
export function nearWardAt(dimId, loc) {
  if (lampGuards(dimId, loc.x, loc.z)) return true; // 天鎮めの灯の守りは、いつでも効く
  return nearWard(dimId, loc.x, loc.z, guardLists()); // 結界石・楔・聖域も、いつでも効く
}

// 八界風記の構造物（大門・博物館・巡礼地点など）は hakkai: のブロックでできている。
// 一緒に入っているときは、その周りを壊さない（八界風記が進められなくならないように）。
function hakkaiZones(dimension, ops) {
  if (!hakkaiPresent()) return [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const op of ops) {
    const x = op.x ?? op.from?.x, z = op.z ?? op.from?.z;
    if (x === undefined) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, op.to?.x ?? x);
    z0 = Math.min(z0, z); z1 = Math.max(z1, op.to?.z ?? z);
  }
  if (!Number.isFinite(x0)) return [];
  const zones = [];
  for (let x = x0; x <= x1; x += 6) {
    for (let z = z0; z <= z1; z += 6) {
      try {
        let b = dimension.getTopmostBlock({ x, z });
        // 高い構造物でも見つけられるよう、てっぺんから 32 ブロック下まで見る（v1.1.0 は 8 までしか見ていなかった）
        for (let i = 0; b && i < 32; i++) {
          if (b.typeId.startsWith('hakkai:')) { zones.push({ x, z }); break; }
          b = b.below();
        }
      } catch { /* 読み込まれていない */ }
    }
  }
  return zones;
}
const inZone = (zones, x, z) => zones.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 <= 100);

// ---- 実行 ------------------------------------------------------------

const FILL_OPTS = { blockFilter: { excludeTypes: [...NEVER] } };

function fillColumn(dimension, x, z, y0, y1, p) {
  const v = new BlockVolume({ x, y: y0, z }, { x, y: y1, z });
  dimension.fillBlocks(v, p, FILL_OPTS);
}

function* runJob(job) {
  const dimension = dim(job.dimId);
  const protect = getSettings().protect;
  const guards = job.protectCheck ? guardLists() : undefined;
  const zones = job.protectCheck ? hakkaiZones(dimension, job.ops) : [];
  if (zones.length) yield;
  const deferred = [];
  let budget = 0;
  let changed = 0;
  const seed = job.ops.length;
  for (let i = 0; i < job.ops.length; i++) {
    const op = job.ops[i];
    const x = op.x ?? op.from?.x, z = op.z ?? op.from?.z;
    if (job.protectCheck && x !== undefined) {
      if (nearWard(job.dimId, x, z, guards)) { stats.skipped++; continue; }
      if (lampGuards(job.dimId, x, z)) { stats.skipped++; continue; } // 天鎮めの灯（設定に関係なく効く）
      if (zones.length && inZone(zones, x, z)) { stats.skipped++; continue; }
    }
    try {
      changed += doOp(dimension, op, protect, seed + i, job.protectCheck);
    } catch {
      deferred.push(op); // 読み込まれていない場所など
    }
    budget += opCost(op);
    if (budget >= 4000 * loadFactor()) {
      budget = 0;
      yield;
    }
  }
  stats.jobs++;
  stats.blocks += changed;
  if (job.source && changed > 0) regionEvent(job.dimId, job.source, { type: 'destroy', blocks: changed });
  if (deferred.length && job.retry && job.tries < MAX_RETRY) {
    stats.deferred += deferred.length;
    const again = { ...job, ops: deferred, tries: job.tries + 1 };
    system.runTimeout(() => { queue.push(again); kick(); }, 200);
    return;
  }
  try { job.onDone?.({ changed, deferred: deferred.length }); } catch (err) { console.warn(`[天蓋戦争] ${job.label}の後始末: ${String(err)}`); }
}

function doOp(dimension, op, protect, salt, protectCheck) {
  if (op.k === 'col') {
    const p = perm(op.b);
    if (!p) return 0;
    const lo = Math.min(op.y0, op.y1), hi = Math.max(op.y0, op.y1);
    const keep = protectCheck && protect === 'placed' ? placedYs(dimension.id, op.x, op.z) : [];
    for (const part of keep.length ? splitColumn(lo, hi, keep) : [{ y0: lo, y1: hi }]) {
      fillColumn(dimension, op.x, op.z, part.y0, part.y1, p);
    }
    return hi - lo + 1;
  }
  if (op.k === 'box') {
    const p = perm(op.b, op.s);
    if (!p) return 0;
    let n = 0;
    for (const part of splitBox(op)) {
      dimension.fillBlocks(new BlockVolume(part.from, part.to), p, FILL_OPTS);
      n += opCost(part);
    }
    return n;
  }
  if (op.k === 'set') {
    const p = perm(op.b, op.s);
    if (!p) return 0;
    if (protectCheck) {
      const b = dimension.getBlock({ x: op.x, y: op.y, z: op.z });
      if (!b || NEVER_SET.has(b.typeId)) return 0;
      if (protect === 'placed' && placedYs(dimension.id, op.x, op.z).includes(op.y)) return 0;
    }
    dimension.setBlockPermutation({ x: op.x, y: op.y, z: op.z }, p);
    return 1;
  }
  if (op.k === 'tf') {
    let b = op.y !== undefined
      ? dimension.getBlockBelow({ x: op.x, y: op.y, z: op.z }, { includeLiquidBlocks: true, includePassableBlocks: true, maxDistance: 64 })
      : dimension.getTopmostBlock({ x: op.x, z: op.z });
    const keep = protect === 'placed' ? placedYs(dimension.id, op.x, op.z) : [];
    let n = 0;
    for (let i = 0; b && i < op.depth; i++) {
      const id = b.typeId;
      if (!NEVER_SET.has(id) && !keep.includes(b.y)) {
        const next = tfBlock(op.mode, id, hash01(op.x, b.y, op.z, salt));
        if (next) {
          const p = perm(next);
          if (p) { dimension.setBlockPermutation({ x: op.x, y: b.y, z: op.z }, p); n++; }
        }
      }
      b = b.below();
    }
    return n;
  }
  return 0;
}

export function initDestruction() {
  try { world.beforeEvents.explosion.subscribe(ev => { try { onExplosion(ev); } catch { /* そのまま */ } }); } catch { /* 古い版 */ }
  system.runInterval(() => {
    if (!recentDirty) return;
    recentDirty = false;
    writeJson(RECENT_KEY, recentList());
  }, 20 * 30);
  world.afterEvents.playerPlaceBlock.subscribe(({ block, dimension }) => {
    try {
      const kind = WARD_BLOCKS[block.typeId];
      if (kind) addWard(dimension.id, block.location, kind);
      recordPlaced(dimension.id, block.location, true);
      recordRecent(dimension.id, block.location, true);
    } catch { /* 記録できなくても遊べる */ }
  });
  world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation, dimension }) => {
    try {
      if (WARD_BLOCKS[brokenBlockPermutation.type.id]) removeWard(dimension.id, block.location);
      recordPlaced(dimension.id, block.location, false);
      recordRecent(dimension.id, block.location, false);
    } catch { /* 記録できなくても遊べる */ }
  });
}
