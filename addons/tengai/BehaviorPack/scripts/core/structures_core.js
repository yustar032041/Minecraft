// 大きな建物の設計図（M5・M7）：天柱、楔の遺跡、楔炉、原初の楔の祠、逆さ城、大亀の山。
// ゲームの API を使わない純粋な関数だけを置く。置くのは destruction.js の仕事の列。
import { hash01 } from './mirror_core.js';

const box = (x0, y0, z0, x1, y1, z1, b, s) => ({ k: 'box', from: { x: x0, y: y0, z: z0 }, to: { x: x1, y: y1, z: z1 }, b, ...(s ? { s } : {}) });
const set = (x, y, z, b, s) => ({ k: 'set', x, y, z, b, ...(s ? { s } : {}) });

// ---- 天柱 ------------------------------------------------------------

export const PILLAR_FLOORS = Object.freeze(['hall', 'columns', 'maze', 'garden', 'library', 'forge']);
export const PILLAR_FLOOR_LABELS = Object.freeze({
  hall: '大広間', columns: '柱の間', maze: '迷いの間', garden: '逆さ庭', library: '裏の書庫', forge: '炉の間',
});

/**
 * 天柱：地の底（Y-60）から空（Y300）まで届く柱。中は階ごとに違う部屋になる。
 * ground：その場所の地表の高さ（入口を開ける）。戻り値：{ ops, floors, core, top, ladder }
 */
export function pillarPlan(c, seed, { ground = 64, bottom = -60, top = 300, radius = 6, floorH = 8 } = {}) {
  const x = Math.round(c.x), z = Math.round(c.z), r = radius;
  const ops = [];
  const floors = [];
  const n = Math.floor((top - bottom) / floorH);
  for (let i = 0; i < n; i++) {
    const y0 = bottom + i * floorH, y1 = y0 + floorH - 1;
    const wall = i % 5 === 4 ? 'polished_blackstone_bricks' : i % 11 === 7 ? 'crying_obsidian' : 'deepslate_bricks';
    ops.push(box(x - r, y0, z - r, x + r, y1, z + r, wall));
    ops.push(box(x - r + 1, y0 + 1, z - r + 1, x + r - 1, y1, z + r - 1, 'air'));
    // 細い窓（4方向）
    for (const [wx, wz] of [[x + r, z], [x - r, z + 2], [x, z + r], [x + 2, z - r]]) {
      ops.push(box(wx, y0 + 3, wz, wx, y0 + 4, wz, 'tinted_glass'));
    }
    const type = PILLAR_FLOORS[Math.floor(hash01(seed, x, z, i) * PILLAR_FLOORS.length)];
    floors.push({ y0, y1, type });
    ops.push(...pillarRoom(type, x, y0, z, r, seed + i));
  }
  const topY = bottom + n * floorH;
  // 屋上：ふちに凸凹の壁、真ん中に柱核
  ops.push(box(x - r, topY, z - r, x + r, topY, z + r, 'polished_blackstone_bricks'));
  for (let dx = -r; dx <= r; dx += 2) {
    ops.push(set(x + dx, topY + 1, z - r, 'blackstone_wall'), set(x + dx, topY + 1, z + r, 'blackstone_wall'));
  }
  for (let dz = -r; dz <= r; dz += 2) {
    ops.push(set(x - r, topY + 1, z + dz, 'blackstone_wall'), set(x + r, topY + 1, z + dz, 'blackstone_wall'));
  }
  const core = { x, y: topY + 1, z };
  ops.push(set(x, topY + 1, z, 'tengai:pillar_core'));
  ops.push(set(x, Math.min(319, topY + 2), z, 'soul_fire'));
  // はしご（西の壁ぞい。床を貫いて上まで）
  const ladder = { x: x - r + 1, z };
  ops.push(box(ladder.x, bottom + 1, z, ladder.x, topY, z, 'ladder', { facing_direction: 5 }));
  // 地表の入口（東）
  const g = Math.max(bottom + 1, Math.min(topY - 4, Math.round(ground)));
  ops.push(box(x + r, g + 1, z - 1, x + r, g + 3, z + 1, 'air'));
  // 入口の高さの床は必ず作る（地下が深い場所でも入ってすぐ落ちないように）
  ops.push(box(x - r + 1, g, z - r + 1, x + r - 1, g, z + r - 1, 'deepslate_tiles'));
  ops.push(set(ladder.x, g, z, 'ladder', { facing_direction: 5 }));
  return { ops, floors, core, top: topY, ladder, entrance: { x: x + r + 1, y: g + 1, z } };
}

function pillarRoom(type, x, y0, z, r, seed) {
  const ops = [];
  const i = r - 1;
  switch (type) {
    case 'columns':
      for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) ops.push(box(x + dx, y0 + 1, z + dz, x + dx, y0 + 7, z + dz, 'basalt'));
      break;
    case 'maze':
      ops.push(box(x - i + 2, y0 + 1, z - 1, x + i, y0 + 3, z - 1, 'cobbled_deepslate'));
      ops.push(box(x - i, y0 + 1, z + 2, x + i - 2, y0 + 3, z + 2, 'cobbled_deepslate'));
      ops.push(box(x + 1, y0 + 1, z - i, x + 1, y0 + 3, z - 3, 'cobbled_deepslate'));
      break;
    case 'garden':
      ops.push(box(x - i + 1, y0, z - i, x + i, y0, z + i, 'pale_moss_block'));
      for (let k = 0; k < 6; k++) {
        const dx = Math.floor(hash01(seed, k, 1) * (2 * i - 2)) - i + 2, dz = Math.floor(hash01(seed, k, 2) * (2 * i)) - i + 1;
        ops.push(set(x + dx, y0 + 7, z + dz, 'hanging_roots'));
        ops.push(set(x + dx, y0 + 1, z + dz, 'pale_hanging_moss'));
      }
      break;
    case 'library':
      ops.push(box(x - i + 1, y0 + 1, z - i, x + i, y0 + 3, z - i, 'bookshelf'));
      ops.push(box(x - i + 1, y0 + 1, z + i, x + i, y0 + 3, z + i, 'bookshelf'));
      ops.push(box(x + i, y0 + 1, z - i + 1, x + i, y0 + 3, z + i - 1, 'bookshelf'));
      ops.push(set(x, y0 + 7, z, 'soul_lantern', { hanging: true }));
      break;
    case 'forge':
      ops.push(box(x - 1, y0, z - 1, x + 1, y0, z + 1, 'magma'));
      ops.push(box(x - i + 1, y0 + 1, z - i, x - i + 1, y0 + 2, z - i, 'blackstone'));
      ops.push(set(x + i - 1, y0 + 1, z + i - 1, 'blast_furnace'));
      ops.push(set(x, y0 + 7, z, 'soul_lantern', { hanging: true }));
      break;
    default:
      ops.push(set(x, y0 + 7, z, 'soul_lantern', { hanging: true }));
      break;
  }
  return ops;
}

// ---- 楔の遺跡・楔炉・原初の楔の祠 ----------------------------------

/**
 * 地上の楔の遺跡：輪になった石の柱と、真ん中の台座に立つ楔。
 */
export function kusabiShrinePlan(c, ground, seed, kind = 'o') {
  const x = Math.round(c.x), z = Math.round(c.z), g = Math.round(ground);
  const ops = [];
  const stone = kind === 'n' ? 'polished_blackstone_bricks' : kind === 'e' ? 'purpur_block' : 'deepslate_bricks';
  const pillar = kind === 'n' ? 'basalt' : kind === 'e' ? 'end_bricks' : 'polished_deepslate';
  const R = kind === 'n' ? 11 : 9;
  // 平らな土台（上の空間は空ける）
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      if (dx * dx + dz * dz > R * R + R) continue;
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: g + 1, y1: g + 14, b: 'air' });
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: g - 2, y1: g, b: (dx + dz) % 3 === 0 ? pillar : stone });
    }
  }
  // 柱の輪
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const px = x + Math.round(Math.cos(a) * (R - 1)), pz = z + Math.round(Math.sin(a) * (R - 1));
    const h = 4 + Math.floor(hash01(seed, k, 31) * 5);
    ops.push(box(px, g + 1, pz, px, g + h, pz, pillar));
    if (hash01(seed, k, 32) < 0.6) ops.push(set(px, g + h + 1, pz, kind === 'n' ? 'soul_lantern' : 'lantern'));
  }
  // 台座と楔
  ops.push(box(x - 1, g + 1, z - 1, x + 1, g + 1, z + 1, kind === 'n' ? 'gilded_blackstone' : 'chiseled_deepslate'));
  ops.push(set(x, g + 2, z, 'tengai:kusabi'));
  if (kind === 'n') {
    // 楔炉：炉の壁と炉心
    for (const [dx, dz] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
      ops.push(box(x + dx - 1, g + 1, z + dz - 1, x + dx + 1, g + 3, z + dz + 1, 'blackstone'));
      ops.push(set(x + dx, g + 4, z + dz, 'magma'));
    }
    ops.push(set(x + 3, g + 1, z + 3, 'tengai:forge'));
  }
  return { ops, kusabi: { x, y: g + 2, z }, forge: kind === 'n' ? { x: x + 3, y: g + 1, z: z + 3 } : undefined };
}

// ---- 逆さ城（エンド） ------------------------------------------------

/**
 * 逆さ城：平らな土台が上にあり、塔は下へぶら下がる。土台の上が決戦の場。
 * 大きさは規模で変わる（半径 R）。原初の楔の祠から鎖の橋（天鎖）でつなぐ。
 */
export function castlePlan(c, R, seed, bridgeFrom) {
  const x = Math.round(c.x), y = Math.round(c.y), z = Math.round(c.z);
  const ops = [];
  // 土台（3段）
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > R) continue;
      const b = d > R - 2 ? 'crying_obsidian' : (Math.abs(dx) + Math.abs(dz)) % 7 === 0 ? 'obsidian' : 'polished_blackstone_bricks';
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y - 2, y1: y, b });
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y + 1, y1: y + 6, b: 'air' });
    }
  }
  // ふちの低い壁
  for (let k = 0; k < Math.round(R * 6); k++) {
    const a = (k / (R * 6)) * Math.PI * 2;
    ops.push(set(x + Math.round(Math.cos(a) * R), y + 1, z + Math.round(Math.sin(a) * R), 'blackstone_wall'));
  }
  // ぶら下がる塔（周りに n 本、真ん中に1本の大きな塔）
  const n = Math.max(6, Math.round(R / 5));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash01(seed, k, 41) * 0.3;
    const tx = x + Math.round(Math.cos(a) * R * 0.7), tz = z + Math.round(Math.sin(a) * R * 0.7);
    const tr = 3 + Math.floor(hash01(seed, k, 42) * 3);
    const len = 16 + Math.floor(hash01(seed, k, 43) * 24);
    ops.push(...hangingTower(tx, y - 3, tz, tr, len));
  }
  ops.push(...hangingTower(x, y - 3, z, Math.max(6, Math.round(R / 4)), Math.round(R * 1.1)));
  // 玉座（決戦の場の目印）
  ops.push(box(x - 2, y + 1, z - 2, x + 2, y + 1, z + 2, 'obsidian'));
  ops.push(set(x, y + 2, z, 'crying_obsidian'), set(x, y + 3, z, 'soul_fire'));
  // 天鎖の橋
  if (bridgeFrom) {
    const bx = Math.round(bridgeFrom.x), bz = Math.round(bridgeFrom.z);
    const len = Math.hypot(x - bx, z - bz);
    const steps = Math.ceil(len);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.round(bx + (x - bx) * t), pz = Math.round(bz + (z - bz) * t);
      ops.push(box(px - 1, y, pz - 1, px + 1, y, pz + 1, i % 6 === 0 ? 'crying_obsidian' : 'blackstone'));
      ops.push(box(px - 1, y + 1, pz - 1, px + 1, y + 4, pz + 1, 'air'));
      if (i % 6 === 0) ops.push(set(px + 2, y + 1, pz, 'iron_chain'), set(px - 2, y + 1, pz, 'iron_chain'));
    }
  }
  return { ops, throne: { x, y: y + 2, z }, top: y };
}

function hangingTower(x, y, z, r, len) {
  const ops = [];
  ops.push(box(x - r, y - len, z - r, x + r, y, z + r, 'deepslate_bricks'));
  ops.push(box(x - r + 1, y - len + 1, z - r + 1, x + r - 1, y - 1, z + r - 1, 'air'));
  // 逆さの屋根（下へとがる）
  for (let k = 0; k <= r; k++) {
    const rr = r - k;
    ops.push(box(x - rr, y - len - 1 - k, z - rr, x + rr, y - len - 1 - k, z + rr, k % 2 ? 'nether_brick' : 'red_nether_brick'));
  }
  // 窓に光る石
  ops.push(set(x + r, y - Math.floor(len / 2), z, 'shroomlight'), set(x - r, y - Math.floor(len / 3), z, 'shroomlight'));
  return ops;
}

// ---- 地鳴りの大亀が眠る山 --------------------------------------------

export function turtleMountPlan(c, ground, R, seed) {
  const x = Math.round(c.x), z = Math.round(c.z), g = Math.round(ground);
  const ops = [];
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz) / R;
      if (d > 1) continue;
      const h = Math.round(R * 0.75 * Math.sqrt(1 - d * d) * (0.9 + hash01(x + dx, z + dz, seed, 51) * 0.2));
      if (h <= 0) continue;
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: g + 1, y1: g + h - 1, b: d < 0.5 && hash01(dx, dz, seed, 52) < 0.15 ? 'mossy_cobblestone' : 'stone' });
      ops.push({ k: 'set', x: x + dx, y: g + h, z: z + dz, b: hash01(dx, dz, seed, 53) < 0.2 ? 'moss_block' : 'grass_block' });
    }
  }
  return ops;
}
