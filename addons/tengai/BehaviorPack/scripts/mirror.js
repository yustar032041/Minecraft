// 空の裏界をつくる（M1 の試作）。
// プレイヤーの周りのチャンクを近い順に、system.runJob で少しずつ上下反転して空へ写す。
import { BlockPermutation, BlockVolume, system, world } from '@minecraft/server';
import {
  COPY_DEPTH, MIRROR_MIN, WORLD_TOP, hash01, isGround, needsStates, planColumn, riftAt, sourceRange,
} from './core/mirror_core.js';
import { chunkKey, maskCount, maskHas, maskSet, regionOfChunk, spiralChunks } from './core/region_mask.js';
import { RIFT_RATIO, SCALE_RADIUS } from './core/settings.js';
import { getSettings, getStory, readString, writeString } from './store.js';
import { announceHeavy } from './hakkai_link.js';

const OVERWORLD = 'minecraft:overworld';
const MASK_PREFIX = 'tengai:mir_';
const MAX_QUEUE = 400;
const MAX_CELLS = 110;

const queue = [];
const queued = new Set();
const retryAt = new Map();
const masks = new Map();
const perms = new Map();
let running = false;
let paused = false;
const stats = { chunks: 0, blocks: 0, totalMs: 0, lastMs: 0 };

const maskKey = (rx, rz) => `${MASK_PREFIX}${rx}_${rz}`;

function mask(rx, rz) {
  const key = maskKey(rx, rz);
  if (!masks.has(key)) masks.set(key, readString(key));
  return masks.get(key);
}

export function isChunkMirrored(cx, cz) {
  const { rx, rz, index } = regionOfChunk(cx, cz);
  return maskHas(mask(rx, rz), index);
}

function markChunk(cx, cz, on) {
  const { rx, rz, index } = regionOfChunk(cx, cz);
  const key = maskKey(rx, rz);
  const next = maskSet(mask(rx, rz), index, on);
  masks.set(key, next);
  writeString(key, next);
}

function seed() {
  try {
    return Number(world.seed) | 0;
  } catch {
    return 0;
  }
}

function permutation(id, states) {
  const key = states ? `${id}|${JSON.stringify(states)}` : id;
  if (perms.has(key)) return perms.get(key);
  let perm;
  try {
    perm = BlockPermutation.resolve(`minecraft:${id}`, states);
  } catch {
    try {
      perm = BlockPermutation.resolve(`minecraft:${id}`);
    } catch {
      perm = undefined;
    }
  }
  perms.set(key, perm);
  return perm;
}

// プレイヤーの周りで、まだ写していないチャンクを待ち行列に入れる
function refreshQueue() {
  const story = getStory();
  const settings = getSettings();
  if (!story.started || !settings.mirror || paused) return;
  const radius = SCALE_RADIUS[settings.scale] ?? 4;
  const centers = [];
  for (const p of world.getAllPlayers()) {
    try {
      if (p.dimension.id !== OVERWORLD) continue;
      const cx = Math.floor(p.location.x / 16), cz = Math.floor(p.location.z / 16);
      centers.push({ cx, cz });
      for (const c of spiralChunks(cx, cz, radius)) {
        const key = chunkKey(c.cx, c.cz);
        if (queued.has(key) || (retryAt.get(key) ?? 0) > system.currentTick || isChunkMirrored(c.cx, c.cz)) continue;
        if (queue.length >= MAX_QUEUE) break;
        queue.push({ cx: c.cx, cz: c.cz, key });
        queued.add(key);
      }
    } catch {
      // プレイヤーが抜けた直後などは次の回に回す
    }
  }
  if (!centers.length) return;
  const far = radius + 3;
  const dist = q => Math.min(...centers.map(c => Math.max(Math.abs(c.cx - q.cx), Math.abs(c.cz - q.cz))));
  for (let i = queue.length - 1; i >= 0; i--) {
    if (dist(queue[i]) > far) { queued.delete(queue[i].key); queue.splice(i, 1); }
  }
  queue.sort((a, b) => dist(a) - dist(b));
  if (!running && queue.length) {
    running = true;
    announceHeavy(true);
    system.runJob(worker());
  }
}

function* worker() {
  try {
    while (queue.length && !paused && getSettings().mirror && getStory().started) {
      const item = queue.shift();
      queued.delete(item.key);
      if (isChunkMirrored(item.cx, item.cz)) continue;
      yield* buildChunk(item);
    }
  } finally {
    running = false;
    announceHeavy(false);
  }
}

function* buildChunk({ cx, cz, key }) {
  const dim = world.getDimension(OVERWORLD);
  const x0 = cx * 16, z0 = cz * 16;
  try {
    if (!dim.isChunkLoaded({ x: x0 + 8, y: 64, z: z0 + 8 })) {
      retryAt.set(key, system.currentTick + 100);
      return;
    }
  } catch {
    retryAt.set(key, system.currentTick + 100);
    return;
  }
  const started = Date.now();
  const { ref } = getStory();
  const { lo, hi } = sourceRange(ref);
  const ratio = RIFT_RATIO[getSettings().rifts] ?? 0.2;
  const s = seed();
  let placed = 0;
  let failed = false;
  for (let dx = 0; dx < 16; dx++) {
    for (let dz = 0; dz < 16; dz++) {
      const x = x0 + dx, z = z0 + dz;
      if (riftAt(x, z, s, ratio)) continue;
      try {
        const top = dim.getTopmostBlock({ x, z });
        if (!top) continue;
        const realTop = top.y;
        let b = realTop <= hi ? top : dim.getBlockBelow({ x, y: hi + 1, z }, {
          includeLiquidBlocks: true, includePassableBlocks: true, maxDistance: hi - lo + 2,
        });
        const cells = [];
        let ground = 0;
        while (b && b.y >= lo && cells.length < MAX_CELLS) {
          const id = b.typeId;
          cells.push({ y: b.y, id, states: needsStates(id) ? b.permutation.getAllStates() : undefined });
          if (isGround(id) && ++ground >= COPY_DEPTH) break;
          b = b.below();
        }
        const plan = planColumn(cells, { ref, realTop, rand: (y, salt) => hash01(x, y, z, salt, s) });
        for (const p of plan) {
          const perm = permutation(p.id, p.states);
          if (!perm) continue;
          dim.setBlockPermutation({ x, y: p.y, z }, perm);
          placed++;
        }
      } catch {
        failed = true; // チャンクが途中で読み込み外になったときなど
      }
      yield;
    }
  }
  if (failed && placed === 0) {
    retryAt.set(key, system.currentTick + 200);
    return;
  }
  markChunk(cx, cz, true);
  const ms = Date.now() - started;
  stats.chunks++;
  stats.blocks += placed;
  stats.totalMs += ms;
  stats.lastMs = ms;
}

export function mirrorStats() {
  let saved = 0;
  try {
    for (const id of world.getDynamicPropertyIds()) {
      if (id.startsWith(MASK_PREFIX)) saved += maskCount(readString(id));
    }
  } catch {
    // 数えられなくても表示だけの問題
  }
  return {
    saved,
    queue: queue.length,
    running,
    paused,
    session: stats.chunks,
    blocks: stats.blocks,
    avgMs: stats.chunks ? Math.round(stats.totalMs / stats.chunks) : 0,
    lastMs: stats.lastMs,
  };
}

export function setMirrorPaused(on) {
  paused = Boolean(on);
}

// 試作用：プレイヤーの周りの裏界を消す（Y230 より上をまとめて空気にする）
export function clearMirrorAround(player, radius = 8) {
  const dim = world.getDimension(OVERWORLD);
  const cx = Math.floor(player.location.x / 16), cz = Math.floor(player.location.z / 16);
  let cleared = 0;
  for (const c of spiralChunks(cx, cz, radius)) {
    if (!isChunkMirrored(c.cx, c.cz)) continue;
    try {
      const from = { x: c.cx * 16, y: MIRROR_MIN, z: c.cz * 16 };
      const to = { x: c.cx * 16 + 15, y: WORLD_TOP, z: c.cz * 16 + 15 };
      dim.fillBlocks(new BlockVolume(from, to), 'minecraft:air');
      markChunk(c.cx, c.cz, false);
      const key = chunkKey(c.cx, c.cz);
      retryAt.set(key, system.currentTick + 1200);
      cleared++;
    } catch {
      // 読み込まれていないチャンクはそのまま
    }
  }
  return cleared;
}

export function initMirror() {
  system.runInterval(refreshQueue, 40);
}
