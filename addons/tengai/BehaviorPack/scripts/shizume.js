// 天鎮めの灯（v1.5.0）：落ちてくる裏界から拠点を守る、ふつうのゲームの要素（設定ではない）。
// 決まりごとは core/shizume_core.js。ここでは置く・壊す・天鉱を入れる・島をそらす演出を受け持つ。
import { system, world } from '@minecraft/server';
import { SHIZUME, addCharge, deflect, guardingLamp, lampAt } from './core/shizume_core.js';
import { readJson, writeJson } from './store.js';
import { WARD_KINDS, deflectByWards, kindOf } from './core/guards.js';

// 大結界の柱・天守の要石の一覧（destruction.js と同じ記録を読む。循環を避けるためここで直接読む）
function bigWards() {
  const list = readJson('tengai:wards', []);
  return Array.isArray(list) ? list.filter(w => w && (w.t === 'great' || w.t === 'key')) : [];
}
import { dim, soundAll } from './common.js';

export const LAMP = 'tengai:shizume';
const KEY = 'tengai:shizume';
const MAX_LAMPS = 96;
let cache;

export function lamps() {
  if (!cache) {
    const raw = readJson(KEY, []);
    cache = Array.isArray(raw) ? raw.filter(l => l && typeof l.d === 'string' && Number.isFinite(l.x)) : [];
  }
  return cache;
}
function save(list) {
  cache = list.slice(-MAX_LAMPS);
  writeJson(KEY, cache);
}
function setLamp(dimId, loc, c) {
  const list = lamps().filter(l => !(l.d === dimId && l.x === loc.x && l.y === loc.y && l.z === loc.z));
  list.push({ d: dimId, x: loc.x, y: loc.y, z: loc.z, c });
  save(list);
  showCharge(dimId, loc, c);
}
function dropLamp(dimId, loc) {
  save(lamps().filter(l => !(l.d === dimId && l.x === loc.x && l.y === loc.y && l.z === loc.z)));
}
// ブロックの見た目（明るさ・模様）を力の数に合わせる
function showCharge(dimId, loc, c) {
  try {
    const b = dim(dimId).getBlock(loc);
    if (b?.typeId === LAMP) b.setPermutation(b.permutation.withState('tengai:charge', c));
  } catch { /* 読み込まれていない：次に読んだときに合う */ }
}
// 読み込まれている場所で、灯がなくなっていたら（爆発・コマンドなど）記録から外す
function stillThere(l) {
  try {
    const b = dim(l.d).getBlock({ x: l.x, y: l.y, z: l.z });
    if (b && b.typeId !== LAMP) { dropLamp(l.d, l); return false; }
  } catch { /* 読み込まれていない：記録を信じる */ }
  return true;
}

/** この場所の地形は灯に守られているか（destruction.js・monsters.js から） */
export function lampGuards(dimId, x, z) {
  const l = guardingLamp(lamps(), dimId, x, z);
  return Boolean(l && stillThere(l));
}

function beam(dimId, from, to) {
  const d = dim(dimId);
  try {
    for (let y = 1; y < 48; y += 2) d.spawnParticle('minecraft:endrod', { x: from.x + 0.5, y: from.y + y, z: from.z + 0.5 });
    const top = { x: from.x + 0.5, y: from.y + 48, z: from.z + 0.5 };
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      d.spawnParticle('minecraft:sonic_explosion', { x: top.x + (to.x - top.x) * t, y: top.y + 30 * t, z: top.z + (to.z - top.z) * t });
    }
    d.spawnParticle('minecraft:totem_particle', { x: from.x + 0.5, y: from.y + 1.5, z: from.z + 0.5 });
  } catch { /* 演出だけ */ }
}

/**
 * 落ちてくる島・せり上がり・隕石の落ちる場所を、灯の守りの外へそらす。
 * cost：使う力の数（島は 1、隕石は 0）。戻り値：そらした場所（そらさなかったら undefined）
 */
export function deflectFall(dimId, at, islandR, { cost = 1, what = '裏界' } = {}) {
  // v1.1.0 大結界の柱・天守の要石は、力を使わずに何度でもそらす
  const big = deflectByWards(bigWards(), dimId, at, islandR, SHIZUME.margin);
  if (big) {
    beam(dimId, big.ward, big);
    if (cost > 0) {
      soundAll('beacon.activate', dimId, big.ward, 128, { volume: 1, pitch: 1.1 });
      const name = WARD_KINDS[kindOf(big.ward)].name;
      for (const p of world.getPlayers()) {
        if (p.dimension.id !== dimId) continue;
        const dx = p.location.x - big.ward.x, dz = p.location.z - big.ward.z;
        if (dx * dx + dz * dz <= 192 * 192) p.sendMessage(`§b${name}が${what}をそらした§7（守りの外へ落ちる）`);
      }
    }
    return { x: big.x, z: big.z };
  }
  for (let tries = 0; tries < 3; tries++) {
    const r = deflect(lamps(), dimId, at, islandR);
    if (!r) return undefined;
    if (!stillThere(r.lamp)) continue;
    if (cost > 0) setLamp(dimId, r.lamp, addCharge(r.lamp.c, -cost));
    beam(dimId, r.lamp, r);
    if (cost > 0) {
      soundAll('beacon.activate', dimId, r.lamp, 96, { volume: 1, pitch: 1.4 });
      soundAll('random.totem', dimId, r.lamp, 96, { volume: 0.5, pitch: 1.6 });
      const left = r.lamp.c;
      for (const p of world.getPlayers()) {
        if (p.dimension.id !== dimId) continue;
        const dx = p.location.x - r.lamp.x, dz = p.location.z - r.lamp.z;
        if (dx * dx + dz * dz > 96 * 96) continue;
        p.sendMessage(`§b天鎮めの灯が${what}をそらした§7（残りの力 ${left}/${SHIZUME.max}${left ? '' : '：§c天鉱のかけらで力を戻さないと、次は守れない§7'}）`);
      }
    }
    return { x: r.x, z: r.z };
  }
  return undefined;
}

function onPlace({ block, dimension, player }) {
  if (block.typeId !== LAMP) return;
  setLamp(dimension.id, block.location, SHIZUME.start);
  player?.sendMessage(`§b天鎮めの灯を置いた§7：まわり ${SHIZUME.radius} ブロックの地形を、落ちてくる裏界や天喰いから守る。` +
    `力（いま ${SHIZUME.start}/${SHIZUME.max}）は裏界をそらすたびに 1 つ減る。天鉱のかけらを持って使うと 2 つ戻る。`);
}

function onInteract({ block, player, itemStack }) {
  if (block?.typeId !== LAMP) return;
  const dimId = block.dimension.id;
  const loc = block.location;
  const l = lampAt(lamps(), dimId, loc) ?? { c: 0 };
  if (itemStack?.typeId === 'tengai:tenkou') {
    if (l.c >= SHIZUME.max) { player.onScreenDisplay.setActionBar(`§b天鎮めの灯：力はいっぱい（${l.c}/${SHIZUME.max}）`); return; }
    const inv = player.getComponent('minecraft:inventory')?.container;
    const slot = player.selectedSlotIndex;
    const it = inv?.getItem(slot);
    if (!it || it.typeId !== 'tengai:tenkou') return;
    if (player.getGameMode?.() !== 'Creative') {
      if (it.amount <= 1) inv.setItem(slot, undefined); else { it.amount -= 1; inv.setItem(slot, it); }
    }
    const c = addCharge(l.c, SHIZUME.refill);
    setLamp(dimId, loc, c);
    try {
      block.dimension.spawnParticle('minecraft:totem_particle', { x: loc.x + 0.5, y: loc.y + 1.2, z: loc.z + 0.5 });
      block.dimension.playSound('beacon.power', loc, { volume: 0.8, pitch: 1.2 });
    } catch { /* 演出だけ */ }
    player.onScreenDisplay.setActionBar(`§b天鎮めの灯に力が戻った（${c}/${SHIZUME.max}）`);
    return;
  }
  if (!lampAt(lamps(), dimId, loc)) setLamp(dimId, loc, 0); // 記録から消えていた灯
  player.onScreenDisplay.setActionBar(`§b天鎮めの灯§7 力 ${l.c}/${SHIZUME.max}｜守り ${SHIZUME.radius} ブロック｜天鉱のかけらで力を戻す`);
}

export function initShizume() {
  world.afterEvents.playerPlaceBlock.subscribe(ev => { try { onPlace(ev); } catch { /* 次の回 */ } });
  world.afterEvents.playerInteractWithBlock.subscribe(ev => { try { onInteract(ev); } catch { /* 次の回 */ } });
  world.afterEvents.playerBreakBlock.subscribe(({ brokenBlockPermutation, block, dimension }) => {
    try { if (brokenBlockPermutation.type.id === LAMP) dropLamp(dimension.id, block.location); } catch { /* 次の回 */ }
  });
  // 守られている場所のまわりに、ときどき淡い光の輪を見せる（守りの広さがわかるように）
  system.runInterval(() => {
    for (const l of lamps()) {
      if (!(l.c > 0)) continue;
      try {
        const d = dim(l.d);
        const a = (system.currentTick / 40) % (Math.PI * 2);
        for (let k = 0; k < 6; k++) {
          const t = a + (k * Math.PI) / 3;
          d.spawnParticle('minecraft:endrod', { x: l.x + 0.5 + Math.cos(t) * SHIZUME.radius, y: l.y + 1, z: l.z + 0.5 + Math.sin(t) * SHIZUME.radius });
        }
      } catch { /* 読み込まれていない */ }
    }
  }, 40);
}
