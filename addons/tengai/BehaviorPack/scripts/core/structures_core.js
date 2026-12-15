// 大きな建物の設計図（M5・M7）：天柱、楔の遺跡、楔炉、原初の楔の祠、逆さ城、大亀の山。
// ゲームの API を使わない純粋な関数だけを置く。置くのは destruction.js の仕事の列。
import { hash01 } from './mirror_core.js';

const box = (x0, y0, z0, x1, y1, z1, b, s) => ({ k: 'box', from: { x: x0, y: y0, z: z0 }, to: { x: x1, y: y1, z: z1 }, b, ...(s ? { s } : {}) });
const set = (x, y, z, b, s) => ({ k: 'set', x, y, z, b, ...(s ? { s } : {}) });

// ---- 天柱 ------------------------------------------------------------

export const PILLAR_FLOORS = Object.freeze(['hall', 'columns', 'maze', 'garden', 'library', 'forge', 'observatory', 'cistern']);
export const PILLAR_FLOOR_LABELS = Object.freeze({
  hall: '大広間', columns: '柱の間', maze: '迷いの間', garden: '逆さ庭', library: '裏の書庫', forge: '炉の間',
  observatory: '星見台', cistern: '水の間',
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
    case 'observatory': // 星見台：天井の硝子のドームと星図の机
      for (let dx = -i + 1; dx <= i - 1; dx++) for (let dz = -i + 1; dz <= i - 1; dz++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > i - 2 && d <= i - 1) ops.push(set(x + dx, y0 + 6, z + dz, 'tinted_glass'));
      }
      ops.push(set(x, y0 + 1, z, 'cartography_table'));
      ops.push(set(x + 1, y0 + 1, z, 'soul_lantern', { hanging: true }));
      break;
    case 'cistern': // 水の間：大釜と石の水場
      ops.push(box(x - 2, y0, z - 2, x + 2, y0, z + 2, 'polished_basalt'));
      ops.push(set(x, y0 + 1, z, 'cauldron'));
      for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) ops.push(set(x + dx, y0 + 1, z + dz, 'dripstone_block'));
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
    // 楔炉：炉の壁と炉心＋煙突
    for (const [dx, dz] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
      ops.push(box(x + dx - 1, g + 1, z + dz - 1, x + dx + 1, g + 3, z + dz + 1, 'blackstone'));
      ops.push(set(x + dx, g + 4, z + dz, 'magma'));
      ops.push(box(x + dx, g + 5, z + dz, x + dx, g + 7, z + dz, 'blackstone')); // 煙突
    }
    ops.push(set(x + 3, g + 1, z + 3, 'tengai:forge'));
  } else if (kind === 'e') {
    // 星の輪：祠の周りの低い星石の輪と角の虚の灯り
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, px = x + Math.round(Math.cos(a) * (R + 3)), pz = z + Math.round(Math.sin(a) * (R + 3));
      ops.push(set(px, g + 1, pz, 'end_bricks'), set(px, g + 2, pz, 'end_rod'));
    }
  }
  // v2.2.6 参道の作り込み: 祠の南の参道（玉砂利の敷石と両側の燈籠）
  const path = kind === 'n' ? 'polished_blackstone_bricks' : kind === 'e' ? 'purpur_block' : 'polished_deepslate';
  for (let dz = R + 1; dz <= R + 7; dz++) {
    for (let dx = -1; dx <= 1; dx++) ops.push(set(x + dx, g + 1, z + dz, 'air'), set(x + dx, g, z + dz, path));
    if (dz % 2 === 0) {
      ops.push(set(x - 2, g + 1, z + dz, kind === 'n' ? 'blackstone_wall' : kind === 'e' ? 'end_stone_brick_wall' : 'polished_deepslate_wall'));
      ops.push(set(x + 2, g + 1, z + dz, kind === 'n' ? 'blackstone_wall' : kind === 'e' ? 'end_stone_brick_wall' : 'polished_deepslate_wall'));
      ops.push(set(x - 2, g + 2, z + dz, kind === 'n' ? 'soul_lantern' : kind === 'e' ? 'end_rod' : 'lantern'));
      ops.push(set(x + 2, g + 2, z + dz, kind === 'n' ? 'soul_lantern' : kind === 'e' ? 'end_rod' : 'lantern'));
    }
  }
  // 玉砂利の縁（祠のまわりの輪）
  for (let dx = -R - 2; dx <= R + 2; dx++) {
    for (let dz = -R - 2; dz <= R + 2; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > R + 1 && d <= R + 2 && Math.abs(dx) <= 1 && dz < R) continue; // 参道の分は空ける
      ops.push(set(x + dx, g, z + dz, 'gravel'));
    }
  }
  return { ops, kusabi: { x, y: g + 2, z }, forge: kind === 'n' ? { x: x + 3, y: g + 1, z: z + 3 } : undefined };
}

// ---- 逆さ城（エンド） ------------------------------------------------

/**
 * 逆さ城：平らな土台が上にあり、塔は下へぶら下がる。土台の上が決戦の場。
 * 大きさは規模で変わる（半径 R）。原初の楔の祠から鎖の橋（天鎖）でつなぐ。
 * v2.2.2: 城らしさの全面改修——城壁の輪（高さ 4＋銃眼）・門と門塔・8 本の壁の塔・
 * 玉座の間（柱と屋根）・橋の手すり・落ちたときの外郭リング（受け場）。
 * 城壁で囲まれて敵が縁から落ちず、橋にも手すりがつく。
 */
function angDist(a, b) { return Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI); }

export function castlePlan(c, R, seed, bridgeFrom) {
  const x = Math.round(c.x), y = Math.round(c.y), z = Math.round(c.z);
  const ops = [];
  // 土台（3 段）と上の空間の確保（壁・塔・屋根ぶん 9 段）
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > R) continue;
      const b = d > R - 2 ? 'crying_obsidian' : (Math.abs(dx) + Math.abs(dz)) % 7 === 0 ? 'obsidian' : 'polished_blackstone_bricks';
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y - 2, y1: y, b });
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y + 1, y1: y + 9, b: 'air' });
    }
  }
  // 門の向き（天鎖の橋の側・なければ +z の方）
  const gateAngle = bridgeFrom ? Math.atan2(Math.round(bridgeFrom.z) - z, Math.round(bridgeFrom.x) - x) : Math.PI / 2;
  const gateHalf = Math.atan2(2.6, Math.max(6, R - 1));
  // 城壁の輪（高さ 4・2 ブロック分の厚み）＋銃眼（一段おきの凸）
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d <= R - 1.5 || d > R) continue;
      const a = Math.atan2(dz, dx);
      if (angDist(a, gateAngle) < gateHalf) continue; // 門の開口（橋が通る）
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y + 1, y1: y + 4, b: 'polished_blackstone_bricks' });
      if ((dx + dz & 1) === 0) ops.push(set(x + dx, y + 5, z + dz, 'blackstone_wall')); // 銃眼
    }
  }
  // 門塔（門の両脇の 3×3 の塔）と門の上のアーチ
  for (const s of [-1, 1]) {
    const ta = gateAngle + s * (gateHalf + 0.12);
    const tx = x + Math.round(Math.cos(ta) * (R - 2)), tz = z + Math.round(Math.sin(ta) * (R - 2));
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      ops.push({ k: 'col', x: tx + ox, z: tz + oz, y0: y + 1, y1: y + 6, b: 'polished_blackstone_bricks' });
      if ((Math.abs(ox) === 1) !== (Math.abs(oz) === 1)) ops.push(set(tx + ox, y + 7, tz + oz, 'blackstone_wall'));
    }
    ops.push(set(tx, y + 7, tz, 'shroomlight'));
  }
  {
    const gx = x + Math.round(Math.cos(gateAngle) * (R - 1)), gz = z + Math.round(Math.sin(gateAngle) * (R - 1));
    ops.push(box(gx - 3, y + 5, gz - 3, gx + 3, y + 6, gz + 3, 'polished_blackstone_bricks')); // 門のアーチ
  }
  // 壁の塔 8 本（3×3・y+7 まで・上は銃眼と灯り）
  const nT = 8;
  for (let k = 0; k < nT; k++) {
    const a = ((k + 0.5) / nT) * Math.PI * 2;
    if (angDist(a, gateAngle) < gateHalf * 2.5) continue; // 門のそばは門塔がある
    const tx = x + Math.round(Math.cos(a) * (R - 2)), tz = z + Math.round(Math.sin(a) * (R - 2));
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      ops.push({ k: 'col', x: tx + ox, z: tz + oz, y0: y + 1, y1: y + 7, b: 'polished_blackstone_bricks' });
      if ((Math.abs(ox) === 1) !== (Math.abs(oz) === 1)) ops.push(set(tx + ox, y + 8, tz + oz, 'blackstone_wall'));
    }
    ops.push(set(tx, y + 8, tz, 'shroomlight'));
  }
  // 回廊の柱（12 本・内側の円形に並べ、鎖を下げる）
  const nC = 12, cr = Math.round(R * 0.62);
  for (let k = 0; k < nC; k++) {
    const a = (k / nC) * Math.PI * 2;
    const px = x + Math.round(Math.cos(a) * cr), pz = z + Math.round(Math.sin(a) * cr);
    ops.push({ k: 'col', x: px, z: pz, y0: y + 1, y1: y + 4, b: 'polished_blackstone_bricks' });
    ops.push(set(px, y + 5, pz, 'iron_chain'), set(px, y + 4, pz, 'shroomlight'));
  }
  // 玉座の間（4 本の柱・屋根・屋根の銃眼・シャンデリア）＋玉座
  for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
    ops.push({ k: 'col', x: x + ox, z: z + oz, y0: y + 1, y1: y + 5, b: 'polished_blackstone_bricks' });
  }
  ops.push(box(x - 3, y + 6, z - 3, x + 3, y + 6, z + 3, 'polished_blackstone_bricks'));
  for (let ox = -3; ox <= 3; ox++) for (let oz = -3; oz <= 3; oz++) {
    if (Math.abs(ox) === 3 && Math.abs(oz) === 3 && (ox + oz & 1) === 0) ops.push(set(x + ox, y + 7, z + oz, 'blackstone_wall'));
  }
  ops.push(set(x, y + 5, z, 'iron_chain'), set(x, y + 4, z, 'shroomlight'));
  ops.push(box(x - 2, y + 1, z - 2, x + 2, y + 1, z + 2, 'obsidian'));
  ops.push(set(x, y + 2, z, 'crying_obsidian'), set(x, y + 3, z, 'soul_fire'));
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
  // 外郭リング（落ちても底なしにならない受け場・縁は 2 段の壁）
  for (let dx = -(R + 7); dx <= R + 7; dx++) {
    for (let dz = -(R + 7); dz <= R + 7; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < R + 3 || d > R + 7) continue;
      ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y - 9, y1: y - 9, b: 'blackstone' });
      if (d > R + 6) ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y - 8, y1: y - 7, b: 'polished_blackstone_bricks' });
    }
  }
  // 天鎖の橋（床＋両側の手すり＋鎖のアーチ）
  if (bridgeFrom) {
    const bx = Math.round(bridgeFrom.x), bz = Math.round(bridgeFrom.z);
    const len = Math.hypot(x - bx, z - bz);
    const steps = Math.ceil(len);
    const ux = (x - bx) / len, uz = (z - bz) / len;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.round(bx + (x - bx) * t), pz = Math.round(bz + (z - bz) * t);
      ops.push(box(px - 1, y, pz - 1, px + 1, y, pz + 1, i % 6 === 0 ? 'crying_obsidian' : 'blackstone'));
      ops.push(box(px - 1, y + 1, pz - 1, px + 1, y + 4, pz + 1, 'air'));
      const rx = Math.round(uz * 2), rz = Math.round(-ux * 2); // 進行方向の直角
      ops.push(set(px + rx, y + 1, pz + rz, 'blackstone_wall'), set(px - rx, y + 1, pz - rz, 'blackstone_wall'));
      if (i % 6 === 0) {
        for (let h = 1; h <= 3; h++) ops.push(set(px + rx, y + h, pz + rz, 'iron_chain'), set(px - rx, y + h, pz - rz, 'iron_chain'));
      }
    }
  }
  // v2.2.6 逆さ城の作り込み「最大」：床全面・二重の城壁・壁上の回廊・玉座大ホール・
  // 宝物庫・兵舎・地下牢・塔の逆さ屋根と旗・玉座の奥の隠し室。
  // ---- 床（円形の縁に沿った行単位の箱。8 行ごとに涙の黒曜石の継ぎ目） ----
  for (let dz = -R; dz <= R; dz++) {
    const w = Math.floor(Math.sqrt(R * R - dz * dz));
    if (w <= 0) continue;
    const b = dz % 8 === 0 ? 'crying_obsidian' : dz % 2 === 0 ? 'polished_blackstone_bricks' : 'blackstone';
    ops.push(box(x - w, y + 1, z + dz, x + w, y + 1, z + dz, b));
  }
  // ---- 二重の城壁（内壁 R-4・高さ 3・門の向きに開口）と壁上の回廊 ----
  for (let dx = -R; dx <= R; dx++) {
    for (let dz = -R; dz <= R; dz++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      const a = Math.atan2(dz, dx);
      if (d > R - 3.5 && d <= R - 3) {
        if (angDist(a, gateAngle) >= gateHalf * 1.6) ops.push({ k: 'col', x: x + dx, z: z + dz, y0: y + 2, y1: y + 4, b: 'polished_blackstone_bricks' });
      }
      // 回廊の床（外壁と内壁のあいだ）と内側の胸壁
      if (d > R - 3 && d <= R - 1.5) {
        ops.push(set(x + dx, y + 5, z + dz, 'polished_blackstone_bricks'));
        if ((dx + dz & 1) === 0 && angDist(a, gateAngle) >= gateHalf * 1.6) ops.push(set(x + dx, y + 6, z + dz, 'blackstone_wall'));
      }
    }
  }
  // 回廊への上り段（4 方向・内側から y+1..y+4 の段）
  for (const [sx, sz] of [[0, R - 6], [0, -(R - 6)], [R - 6, 0], [-(R - 6), 0]]) {
    const px = x + sx, pz = z + sz;
    ops.push({ k: 'col', x: px, z: pz, y0: y + 1, y1: y + 4, b: 'polished_blackstone_bricks' });
    ops.push({ k: 'col', x: px + (sx ? sx / Math.abs(sx || 1) : 0), z: pz + (sz ? sz / Math.abs(sz || 1) : 0), y0: y + 1, y1: y + 3, b: 'polished_blackstone_bricks' });
    ops.push(set(px, y + 5, pz, 'shroomlight'));
  }
  // ---- 玉座大ホール（9×9・8 本の柱・二重の屋根・尖塔と鎖のシャンデリア） ----
  for (const [ox, oz] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [-4, 0], [4, 0], [0, -4], [0, 4]]) {
    ops.push({ k: 'col', x: x + ox, z: z + oz, y0: y + 1, y1: y + 6, b: 'polished_blackstone_bricks' });
  }
  ops.push(box(x - 4, y + 7, z - 4, x + 4, y + 7, z + 4, 'polished_blackstone_bricks'));
  ops.push(box(x - 2, y + 8, z - 2, x + 2, y + 8, z + 2, 'polished_blackstone_bricks'));
  ops.push(set(x, y + 9, z, 'tengai:rift_core'));
  for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    ops.push(set(x + ox, y + 6, z + oz, 'iron_chain'), set(x + ox, y + 5, z + oz, 'shroomlight'));
  }
  // ---- 宝物庫（門の左奥。壁・中空・金の山・ rift_core の台座） ----
  {
    const a = gateAngle + Math.PI * 0.75, cr = Math.round(R * 0.55);
    const tx = x + Math.round(Math.cos(a) * cr), tz = z + Math.round(Math.sin(a) * cr);
    ops.push(box(tx - 3, y + 2, tz - 3, tx + 3, y + 5, tz + 3, 'polished_blackstone_bricks'));
    ops.push(box(tx - 2, y + 2, tz - 2, tx + 2, y + 4, tz + 2, 'air'));
    ops.push(set(tx, y + 5, tz, 'shroomlight'));
    ops.push(set(tx - 1, y + 2, tz + 1, 'gold_block'), set(tx - 1, y + 3, tz + 1, 'gold_block'), set(tx + 1, y + 2, tz - 1, 'gold_block'));
    ops.push(set(tx, y + 2, tz, 'crying_obsidian'), set(tx, y + 3, tz, 'tengai:rift_core'));
    ops.push(set(tx + 2, y + 2, tz, 'air'), set(tx + 2, y + 3, tz, 'air')); // 入口（門の側）
  }
  // ---- 兵舎（門の右奥。寝台のかわりの黒石の枠・灯り） ----
  {
    const a = gateAngle - Math.PI * 0.75, cr = Math.round(R * 0.55);
    const tx = x + Math.round(Math.cos(a) * cr), tz = z + Math.round(Math.sin(a) * cr);
    ops.push(box(tx - 3, y + 2, tz - 3, tx + 3, y + 5, tz + 3, 'polished_blackstone_bricks'));
    ops.push(box(tx - 2, y + 2, tz - 2, tx + 2, y + 4, tz + 2, 'air'));
    ops.push(set(tx, y + 5, tz, 'shroomlight'));
    for (const [ox, oz] of [[-2, -1], [-2, 1], [2, -1], [2, 1]]) {
      ops.push(set(tx + ox, y + 2, tz + oz, 'blackstone'), set(tx + ox, y + 3, tz + oz, 'blackstone_wall'));
    }
    ops.push(set(tx - 2, y + 2, tz, 'air'), set(tx - 2, y + 3, tz, 'air')); // 入口
  }
  // ---- 地下牢（土台の下。3 室の牢と鎖・入口の階段） ----
  {
    const d0 = y - 6;
    ops.push(box(x - 7, d0 - 1, z - 3, x + 7, d0 + 4, z + 3, 'polished_blackstone_bricks'));
    ops.push(box(x - 6, d0, z - 2, x + 6, d0 + 3, z + 2, 'air')); // 一本の廊下
    for (const c of [-5, 0, 5]) {
      ops.push(set(x + c, d0, z + 2, 'air'), set(x + c, d0 + 1, z + 2, 'air')); // 牢の入口
      ops.push(set(x + c - 1, d0 + 1, z - 2, 'iron_bars'), set(x + c + 1, d0 + 1, z - 2, 'iron_bars'));
      ops.push(set(x + c, d0 + 3, z, 'iron_chain'), set(x + c, d0, z, 'crying_obsidian'));
    }
    // 地表（床）からの入口：涙の黒曜石の枠と下り段
    ops.push(set(x + 7, y + 1, z, 'air'), set(x + 7, y + 2, z, 'air'));
    ops.push({ k: 'col', x: x + 7, z, y0: y - 5, y1: y - 1, b: 'polished_blackstone_bricks' });
    ops.push({ k: 'col', x: x + 7, z: z + 1, y0: y - 3, y1: y - 1, b: 'polished_blackstone_bricks' });
  }
  // ---- 塔の逆さ屋根と旗（壁の塔 8 本・門塔 2 本） ----
  const capTower = (tx, tz, topY) => {
    for (let k = 0; k <= 2; k++) {
      const rr = 1 - (k === 2 ? 1 : 0);
      for (let ox = -rr; ox <= rr; ox++) for (let oz = -rr; oz <= rr; oz++) ops.push(set(tx + ox, topY + k, tz + oz, k === 2 ? 'blackstone_wall' : 'polished_blackstone'));
    }
    ops.push(set(tx, topY + 3, tz, 'blackstone_wall'), set(tx, topY + 4, tz, 'tengai:rift_core'));
    ops.push(set(tx, topY + 3, tz + 1, 'polished_blackstone'), set(tx, topY + 3, tz - 1, 'polished_blackstone')); // 旗
  };
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    if (angDist(a, gateAngle) < gateHalf * 2.5) continue;
    capTower(x + Math.round(Math.cos(a) * (R - 2)), z + Math.round(Math.sin(a) * (R - 2)), y + 9);
  }
  for (const s of [-1, 1]) {
    const ta = gateAngle + s * (gateHalf + 0.12);
    capTower(x + Math.round(Math.cos(ta) * (R - 2)), z + Math.round(Math.sin(ta) * (R - 2)), y + 8);
  }
  // ---- 玉座の奥の隠し室（門の反対側・壁の裏。金と涙の黒曜石の祭壇） ----
  {
    const a = gateAngle + Math.PI, hr = Math.round(R * 0.62);
    const hx = x + Math.round(Math.cos(a) * hr), hz = z + Math.round(Math.sin(a) * hr);
    ops.push(box(hx - 2, y + 2, hz - 2, hx + 2, y + 5, hz + 2, 'polished_blackstone_bricks'));
    ops.push(box(hx - 1, y + 2, hz - 1, hx + 1, y + 4, hz + 1, 'air'));
    ops.push(set(hx, y + 5, hz, 'shroomlight'));
    ops.push(set(hx, y + 2, hz, 'crying_obsidian'), set(hx, y + 3, hz, 'gold_block'));
    ops.push(set(hx + Math.round(Math.cos(a)) * 2, y + 2, hz + Math.round(Math.sin(a)) * 2, 'air')); // 入口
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
