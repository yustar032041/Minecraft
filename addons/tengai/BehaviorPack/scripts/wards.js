// 守りの石の見た目と知らせ（v1.1.0）。決まりごとは core/guards.js、記録は destruction.js。
// ・結界石・大結界の柱・天守の要石を置くと、守りの広さを伝え、光の輪で縁を見せる
// ・右クリック（使う）すると、もう一度 20 秒だけ縁を光らせる（建築のときに、どこまで守られているか分かるように）
// ・大結界の柱と天守の要石は、近くにいる人にだけ、ときどき淡い光の柱を見せる
import { system, world } from '@minecraft/server';
import { WARD_BLOCKS, WARD_KINDS, wardRadius } from './core/guards.js';
import { wards } from './destruction.js';
import { dim } from './common.js';

const showing = []; // { d, x, y, z, r, until }

function fx(d, id, at) { try { d.spawnParticle(id, at); } catch { /* 読み込まれていない */ } }

function wardAt(dimId, loc) {
  return wards().find(w => w.d === dimId && w.x === loc.x && w.y === loc.y && w.z === loc.z);
}
function show(dimId, w, secs = 20) {
  const r = wardRadius(wards(), w);
  for (let i = showing.length - 1; i >= 0; i--) if (showing[i].d === dimId && showing[i].x === w.x && showing[i].z === w.z) showing.splice(i, 1);
  showing.push({ d: dimId, x: w.x, y: w.y, z: w.z, r, until: system.currentTick + secs * 20 });
  if (showing.length > 12) showing.shift();
  return r;
}
function tell(player, w, r) {
  const kind = WARD_KINDS[w.t && WARD_KINDS[w.t] ? w.t : 'ward'];
  const extra = kind.deflect ? '落ちてくる裏界もそらす。' : '近くに重ねて置くと広がる（最大 64）。';
  try { player.sendMessage(`§b${kind.name}§7：まわり §f${r}§7 ブロック（上下は無制限）の地形は、天蓋の災いにもモンスターの爆発にも壊されない（設定に関係なく、いつでも）。${extra}`); } catch { /* 表示できない */ }
}

function onPlace({ block, dimension, player }) {
  if (!WARD_BLOCKS[block.typeId]) return;
  // 記録は destruction.js が先に書く。1 ティック待ってから読む
  system.run(() => {
    const w = wardAt(dimension.id, block.location);
    if (!w) return;
    const r = show(dimension.id, w);
    if (player) tell(player, w, r);
    try { dimension.playSound('beacon.activate', block.location, { volume: 0.8, pitch: w.t ? 0.8 : 1.4 }); } catch { /* 音なし */ }
  });
}
function onInteract({ block, player }) {
  if (!block || !WARD_BLOCKS[block.typeId]) return;
  const w = wardAt(block.dimension.id, block.location);
  if (!w) return;
  const r = show(block.dimension.id, w);
  try { player.onScreenDisplay.setActionBar(`§b${WARD_KINDS[w.t && WARD_KINDS[w.t] ? w.t : 'ward'].name}§7｜守り ${r} ブロック｜縁を 20 秒光らせた`); } catch { /* 表示できない */ }
}

// 縁を光らせる（数を絞って、重くしない）
function drawRings() {
  const t = system.currentTick;
  for (let i = showing.length - 1; i >= 0; i--) {
    const s = showing[i];
    if (s.until < t) { showing.splice(i, 1); continue; }
    const d = dim(s.d);
    const n = Math.min(96, Math.max(24, Math.round(s.r * 0.75)));
    const a0 = (t / 20) % (Math.PI * 2);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2;
      const x = s.x + 0.5 + Math.cos(a) * s.r, z = s.z + 0.5 + Math.sin(a) * s.r;
      let y = s.y + 1;
      try { const top = d.getTopmostBlock({ x, z }); if (top) y = top.location.y + 1.2; } catch { /* 読み込まれていない */ }
      fx(d, 'minecraft:endrod', { x, y, z });
    }
  }
}
// 大結界の柱・天守の要石の光の柱（近くにいる人がいるときだけ）
function drawPillars() {
  const players = world.getPlayers();
  for (const w of wards()) {
    if (!w.t || w.t === 'ward') continue;
    const near = players.some(p => p.dimension.id === w.d && (p.location.x - w.x) ** 2 + (p.location.z - w.z) ** 2 < 96 * 96);
    if (!near) continue;
    const d = dim(w.d);
    for (let y = 1; y < 24; y += 3) fx(d, w.t === 'key' ? 'minecraft:totem_particle' : 'minecraft:endrod', { x: w.x + 0.5, y: w.y + y, z: w.z + 0.5 });
  }
}

export function initWards() {
  world.afterEvents.playerPlaceBlock.subscribe(ev => { try { onPlace(ev); } catch { /* 次の回 */ } });
  world.afterEvents.playerInteractWithBlock.subscribe(ev => { try { onInteract(ev); } catch { /* 次の回 */ } });
  system.runInterval(() => { try { drawRings(); } catch { /* 次の回 */ } }, 10);
  system.runInterval(() => { try { drawPillars(); } catch { /* 次の回 */ } }, 60);
}
