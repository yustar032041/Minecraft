// 天蓋戦争の実行時の共通の道具：次元、プレイヤー、地表の高さ、出現、重さの自動調整。
import { BlockPermutation, system, world } from '@minecraft/server';
import { isGround } from './core/mirror_core.js';

export const OVERWORLD = 'minecraft:overworld';
export const NETHER = 'minecraft:nether';
export const THE_END = 'minecraft:the_end';
// 天蓋戦争の舞台は地上・ネザー・エンドだけ（八界風記の界には何もしない）
export const STORY_DIMS = Object.freeze([OVERWORLD, NETHER, THE_END]);
export const isStoryDim = id => STORY_DIMS.includes(id);
export const TAG = 'tengai_unit';

export function dim(id) {
  return world.getDimension(id);
}

export function seedNum() {
  try {
    return Number(world.seed) | 0;
  } catch {
    return 0;
  }
}

export function storyPlayers(dimId) {
  try {
    return world.getAllPlayers().filter(p => {
      try {
        return dimId ? p.dimension.id === dimId : isStoryDim(p.dimension.id);
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}

export function tellAll(text, dimId) {
  for (const p of storyPlayers(dimId)) {
    try { p.sendMessage(text); } catch { /* 抜けた直後など */ }
  }
}

export function titleAll(title, subtitle, dimId, near, range = 200) {
  for (const p of storyPlayers(dimId)) {
    try {
      if (near && dist2(p.location, near) > range * range) continue;
      p.onScreenDisplay.setTitle(title, { subtitle, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    } catch { /* 表示できなくても進める */ }
  }
}

export function soundAll(id, dimId, near, range = 160, opts = {}) {
  for (const p of storyPlayers(dimId)) {
    try {
      if (near && dist2(p.location, near) > range * range) continue;
      p.playSound(id, { volume: opts.volume ?? 1, pitch: opts.pitch ?? 1 });
    } catch { /* 音が出せなくても進める */ }
  }
}

export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dist3 = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);

export function isNight() {
  try {
    const t = world.getTimeOfDay();
    return t >= 13000 && t < 23000;
  } catch {
    return false;
  }
}

export function currentDay() {
  try {
    return world.getDay();
  } catch {
    return 0;
  }
}

const SOFT = /leaves|_log$|_wood$|vine|short_grass|tall_grass|fern|flower|sapling|snow_layer|mushroom|bush|cactus|bamboo|sugar|reeds|kelp|seagrass/;

// 地表の高さ（木の葉や草ではなく、地面か水の高さ）。読み込まれていなければ undefined
export function surfaceY(dimension, x, z) {
  try {
    if (!dimension.isChunkLoaded({ x, y: 64, z })) return undefined;
    if (dimension.id === NETHER) return netherFloor(dimension, x, z);
    let b = dimension.getTopmostBlock({ x, z });
    for (let i = 0; b && i < 48; i++) {
      const id = b.typeId;
      if (isGround(id) || id === 'minecraft:water' || (!SOFT.test(id) && id !== 'minecraft:air')) return b.y;
      b = b.below();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

// ネザーの床（天井の岩盤の下で、上に2マスの空きがある固いブロック）
export function netherFloor(dimension, x, z, fromY = 100) {
  try {
    let air = 0;
    for (let y = fromY; y > 8; y--) {
      const b = dimension.getBlock({ x, y, z });
      if (!b) return undefined;
      if (b.isAir) air++;
      else {
        if (air >= 2 && b.typeId !== 'minecraft:lava') return y;
        air = 0;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function spawn(dimension, id, loc, { event, tag = TAG, name } = {}) {
  try {
    const e = dimension.spawnEntity(id, loc);
    if (event) e.triggerEvent(event);
    if (tag) e.addTag(tag);
    if (name) e.nameTag = name;
    return e;
  } catch {
    return undefined;
  }
}

// 周りの、立てる場所（読み込まれている地表）を探す
export function findSpot(dimension, center, minR, maxR, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = minR + Math.random() * (maxR - minR);
    const x = Math.floor(center.x + Math.cos(a) * r), z = Math.floor(center.z + Math.sin(a) * r);
    const y = dimension.id === NETHER ? netherFloor(dimension, x, z, Math.min(118, Math.floor(center.y) + 12)) : surfaceY(dimension, x, z);
    if (y !== undefined) return { x: x + 0.5, y: y + 1, z: z + 0.5 };
  }
  return undefined;
}

const perms = new Map();
export function perm(id, states) {
  const full = id.includes(':') ? id : `minecraft:${id}`;
  const key = states ? `${full}|${JSON.stringify(states)}` : full;
  if (perms.has(key)) return perms.get(key);
  let p;
  try {
    p = BlockPermutation.resolve(full, states);
  } catch {
    try { p = BlockPermutation.resolve(full); } catch { p = undefined; }
  }
  perms.set(key, p);
  return p;
}

export function familyOf(entity) {
  try {
    const f = entity.getComponent('minecraft:type_family');
    if (!f) return 'other';
    if (f.hasTypeFamily('tengai_ura')) return 'ura';
    if (f.hasTypeFamily('tengai_han')) return 'han';
    if (f.hasTypeFamily('tengai_kui')) return 'kui';
    if (f.hasTypeFamily('tengai_omote')) return 'omote';
    return 'other';
  } catch {
    return 'other';
  }
}

export function hostileTo(entity) {
  const f = familyOf(entity);
  return f === 'han' || f === 'kui' || f === 'ura';
}

// ---- 重さの自動調整（1秒あたりのティック数を見て、出す MOB と破壊の速さを下げる。画質は変えない）
let factor = 1;
let lastMs = Date.now();
let lastTick = 0;
export function loadFactor() {
  return factor;
}
export function initThrottle() {
  system.runInterval(() => {
    const now = Date.now();
    const ticks = system.currentTick - lastTick;
    const sec = (now - lastMs) / 1000;
    lastMs = now;
    lastTick = system.currentTick;
    if (sec <= 0 || ticks <= 0) return;
    const tps = ticks / sec;
    if (tps < 14) factor = Math.max(0.3, factor * 0.85);
    else if (tps > 18.5) factor = Math.min(1, factor + 0.05);
  }, 40);
}
