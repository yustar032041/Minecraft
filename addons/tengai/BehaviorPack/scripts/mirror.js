// 空の裏界の後片付け（v1.5.1）。
// 以前は設定「空の裏界を常に出す」で、プレイヤーの周りのチャンクを上下反転して空へ写していた。
// v1.5.1 でこの設定をなくした（裏界は落ちてくるときだけ現れる）。ここに残るのは、
// 前の版で写した空の裏界を記録から数え、/scriptevent tengai:clear で消すための部分だけ。
import { BlockVolume, world } from '@minecraft/server';
import { MIRROR_MIN, WORLD_TOP } from './core/mirror_core.js';
import { maskCount, maskHas, maskSet, regionOfChunk, spiralChunks } from './core/region_mask.js';
import { readString, writeString } from './store.js';

const OVERWORLD = 'minecraft:overworld';
const MASK_PREFIX = 'tengai:mir_';

const masks = new Map();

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

export function mirrorStats() {
  let saved = 0;
  try {
    for (const id of world.getDynamicPropertyIds()) {
      if (id.startsWith(MASK_PREFIX)) saved += maskCount(readString(id));
    }
  } catch {
    // 数えられなくても表示だけの問題
  }
  return { saved };
}

// 前の版で写した空の裏界を、プレイヤーの周りだけ消す（Y230 より上をまとめて空気にする）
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
      cleared++;
    } catch {
      // 読み込まれていないチャンクはそのまま
    }
  }
  return cleared;
}
