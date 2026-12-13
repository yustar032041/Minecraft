// 落ちてくる裏界（M1 のつくり直し・M3）。
// 裏界はふだんは空に出さない。落ちてくるときだけ、その場所の地形を上下さかさまにして
// 「裏の色」にした塊を、見た目が同じエンティティ（tengai:falling_block）で落とす。
// 着地したら、エンティティと同じ見た目のブロックを置き（＝地形になる）、クレーターを作り、
// 中から反転軍が湧く。
import { system, world } from '@minecraft/server';
import { enemyDamage } from './core/balance.js';
import { ISLAND_SIZES, fallY, landingBoxes, planIsland, variantIndex } from './core/island_core.js';
import { planCrater, planTransform, planUpheaval } from './core/destruction_core.js';
import { needsStates } from './core/mirror_core.js';
import { getSettings, getStory, getWorld, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import {
  OVERWORLD, currentDay, dim, dist2, findSpot, hostileTo, loadFactor, soundAll, spawn, storyPlayers, surfaceY, titleAll,
} from './common.js';
import { regionAt, regionEvent } from './world_change.js';
import { elderEvent, spawnInvaders } from './spawner.js';
import { shares } from './core/regions.js';
import { islandsTonight, nightPlan } from './core/world_state.js';
import { deflectFall } from './shizume.js';
import { mirrorPlayer } from './ura_self.js';
import { spawnCreature } from './creature_ai.js';
import { pickCreature } from './core/creatures.js';

const FALL_TICKS = 90;
const OMEN_TICKS = 160;
const active = [];
let lastAmbient = 0;

export function activeIslands() {
  return active.length;
}

// その場所の地形を上から下へ読む（裏界の写し方と同じ読み方。重いので runJob で少しずつ）
function* sampleColumns(dimension, center, size, out) {
  const { cube, radius } = size;
  for (let i = -radius; i <= radius; i++) {
    for (let j = -radius; j <= radius; j++) {
      if (i * i + j * j > radius * radius + radius) continue;
      const x = Math.floor(center.x) + i * cube, z = Math.floor(center.z) + j * cube;
      const cells = [];
      try {
        let b = dimension.getTopmostBlock({ x, z });
        for (let k = 0; b && k < 26; k++) {
          const id = b.typeId;
          if (id !== 'minecraft:air') cells.push({ y: b.y, id, states: needsStates(id) ? b.permutation.getAllStates() : undefined });
          b = b.below();
        }
      } catch { /* 読み込まれていない列は空のまま */ }
      out.push({ i, j, cells });
      yield;
    }
  }
}

/**
 * 島を落とす。target を省くと、地上にいるプレイヤーの近くに落とす。
 * 戻り値：落とし始めたら true
 */
export function dropIsland(target, opts = {}) {
  const dimension = dim(OVERWORLD);
  let land = target;
  if (!land) {
    const players = storyPlayers(OVERWORLD);
    if (!players.length) return false;
    const p = players[Math.floor(Math.random() * players.length)];
    land = findSpot(dimension, p.location, 28, 64, 10);
    if (!land) return false;
  }
  const size = { ...(ISLAND_SIZES[getSettings().scale] ?? ISLAND_SIZES.large) };
  size.maxCubes = Math.max(20, Math.round(size.maxCubes * loadFactor() * (opts.small ? 0.4 : 1)));
  if (opts.small) size.radius = Math.max(2, size.radius - 3);
  // v1.5.0：天鎮めの灯の守りにかかったら、力を 1 つ使って守りの外へそらす
  const moved = deflectFall(OVERWORLD, land, Math.round(size.radius * size.cube * 0.95) + 2, { what: '落ちてくる裏界' });
  if (moved) land = { x: moved.x, y: land.y, z: moved.z };
  const ground = surfaceY(dimension, Math.floor(land.x), Math.floor(land.z));
  if (ground === undefined) return false;
  const center = { x: Math.floor(land.x) + 0.5, y: ground, z: Math.floor(land.z) + 0.5 };
  const flip = getWorld().threat !== 'inversion'; // 世界の裏返りのあとは、かつての表の世界（ふつうの色）が落ちてくる
  const isl = { center, size, cubes: [], entities: [], phase: 'omen', t: 0, flip, ref: ground };
  active.push(isl);
  // 予兆：空の赤い光と地鳴り
  titleAll('§c空が落ちてくる', '§7裏界のかけらが近づいている', OVERWORLD, center, 220);
  soundAll('ambient.weather.thunder', OVERWORLD, center, 220, { volume: 1, pitch: 0.6 });
  soundAll('mob.enderdragon.growl', OVERWORLD, center, 220, { volume: 0.5, pitch: 0.5 });
  system.runJob(prepare(dimension, isl));
  return true;
}

function* prepare(dimension, isl) {
  const columns = [];
  yield* sampleColumns(dimension, isl.center, isl.size, columns);
  isl.cubes = planIsland(columns, { ...isl.size, ref: isl.ref, flip: isl.flip });
}

// 予兆（v1.5.1）：火の柱ではなく、落ちてくる裏界の地面そのもののかけらが先に降ってくる。
// 以前の minecraft:mobflame_emitter は「燃えている者」に付ける粒で、空に出すと消えずに火の柱が残っていた。
// ここで使う粒は、すべて自分で消えるものだけ（試験 tests/tengai_island_fx.test.mjs で確かめる）。
export const SKY_FX = Object.freeze({
  smoke: 'minecraft:campfire_tall_smoke_particle', // 1 つずつ出して 9 秒で消える煙
  dust: 'minecraft:basic_smoke_particle',
  tear: 'minecraft:sculk_soul_particle',           // 空の裂け目
  burst: 'minecraft:large_explosion',
  impact: 'minecraft:huge_explosion_emitter',
  sparks: 'minecraft:lava_particle',               // 熱い岩のはぜ
});
const SHARD_TICKS = 34;
const MAX_SHARDS = 14;
const shards = [];

function omen(dimension, isl) {
  const { x, z } = isl.center;
  if (isl.t % 10 === 0) {
    try {
      const top = Math.min(300, isl.ref + 150);
      // 空の裂け目：高いところで魂の粒が散り、ときどき裂ける
      for (let k = 0; k < 4; k++) dimension.spawnParticle(SKY_FX.tear, { x: x + (Math.random() - 0.5) * 10, y: top + (Math.random() - 0.5) * 4, z: z + (Math.random() - 0.5) * 10 });
      if (isl.t % 40 === 0) dimension.spawnParticle(SKY_FX.burst, { x, y: top, z });
      // 落ちてくる場所を示す煙の柱（自分で消える）
      if (isl.t % 20 === 0) for (let y = isl.ref + 4; y < top; y += 24) dimension.spawnParticle(SKY_FX.smoke, { x, y, z });
    } catch { /* 読み込まれていない */ }
  }
  // かけらの雨：予兆の後半ほど多く降る
  const every = isl.t < OMEN_TICKS / 2 ? 24 : 12;
  if (isl.cubes.length && isl.t % every === 0) launchShard(dimension, isl);
}

// 裏界の地面のかけら（小さな隕石）。島の見た目の中から 1 つ選び、斜めに降らせる。
// 落ちたところには小さなくぼみができ、かけらの地面がそこに残る。
function launchShard(dimension, isl) {
  if (shards.length >= MAX_SHARDS) return;
  const c = isl.cubes[Math.floor(Math.random() * isl.cubes.length)];
  const span = Math.max(6, isl.size.radius * isl.size.cube * 1.4);
  const a = Math.random() * Math.PI * 2, r = span * (0.35 + Math.random() * 0.75);
  const x = Math.floor(isl.center.x + Math.cos(a) * r) + 0.5, z = Math.floor(isl.center.z + Math.sin(a) * r) + 0.5;
  const ground = surfaceY(dimension, Math.floor(x), Math.floor(z));
  if (ground === undefined) return;
  const from = { x: x + (Math.random() - 0.5) * 30, y: Math.min(300, isl.ref + 150 + Math.random() * 20), z: z + (Math.random() - 0.5) * 30 };
  try {
    const e = dimension.spawnEntity('tengai:falling_block', from);
    e.setProperty('tengai:look', c.variant ?? variantIndex('deepslate') ?? 0);
    e.setProperty('tengai:size', Math.random() < 0.6 ? 1 : 2);
    shards.push({ e, dimension, from, to: { x, y: ground + 1, z }, block: c.block, t: 0 });
  } catch { /* 出せなければ降らない */ }
}

function tickShards() {
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.t++;
    const y = fallY(s.t, SHARD_TICKS, s.from.y, s.to.y);
    const k = s.from.y === s.to.y ? 1 : (s.from.y - y) / (s.from.y - s.to.y);
    const at = { x: s.from.x + (s.to.x - s.from.x) * k, y, z: s.from.z + (s.to.z - s.from.z) * k };
    try {
      if (s.e.isValid) s.e.teleport(at);
      if (s.t % 2 === 0) s.dimension.spawnParticle(SKY_FX.dust, { x: at.x, y: at.y + 1.5, z: at.z });
      if (s.t % 5 === 0) s.dimension.spawnParticle(SKY_FX.smoke, { x: at.x, y: at.y + 2, z: at.z });
    } catch { /* 読み込みの外 */ }
    if (s.t < SHARD_TICKS) continue;
    shards.splice(i, 1);
    try { if (s.e.isValid) s.e.remove(); } catch { /* 消えていた */ }
    shardImpact(s);
  }
}

function shardImpact(s) {
  const { dimension, to } = s;
  try {
    dimension.spawnParticle(SKY_FX.burst, to);
    for (let k = 0; k < 4; k++) dimension.spawnParticle(SKY_FX.sparks, { x: to.x + (Math.random() - 0.5) * 2, y: to.y, z: to.z + (Math.random() - 0.5) * 2 });
    for (const e of dimension.getEntities({ location: to, maxDistance: 3, excludeFamilies: ['tengai_fx', 'tengai_han', 'tengai_kui'] })) {
      try { e.applyDamage(e.typeId === 'minecraft:player' ? enemyDamage(3) : 6); } catch { /* 当たらない */ }
    }
  } catch { /* 読み込まれていない */ }
  soundAll('random.explode', OVERWORLD, to, 64, { volume: 0.35, pitch: 1.2 + Math.random() * 0.4 });
  const seed = Math.floor(to.x * 13 + to.z * 7);
  enqueue(OVERWORLD, [
    ...planCrater({ x: to.x, y: to.y - 1, z: to.z }, 2, seed, { depthRatio: 0.5, clearAbove: 3 }),
    { k: 'set', x: Math.floor(to.x), y: Math.floor(to.y) - 2, z: Math.floor(to.z), b: s.block ?? 'deepslate' },
  ], { label: '裏界のかけら', source: to });
}

function spawnCubes(dimension, isl) {
  const { cube } = isl.size;
  isl.fromY = Math.min(300, isl.ref + 150);
  const minLevel = isl.cubes.length ? Math.min(...isl.cubes.map(c => c.level)) : 0;
  for (const c of isl.cubes) {
    const off = { x: c.i * cube, y: (c.level - minLevel) * cube, z: c.j * cube };
    try {
      const e = dimension.spawnEntity('tengai:falling_block', { x: isl.center.x + off.x, y: isl.fromY + off.y, z: isl.center.z + off.z });
      e.setProperty('tengai:look', c.variant ?? variantIndex('deepslate') ?? 0);
      e.setProperty('tengai:size', cube);
      isl.entities.push({ e, off });
    } catch { /* 出せなかった立方体は見た目だけ欠ける */ }
  }
}

function moveCubes(isl) {
  const y = fallY(isl.t, FALL_TICKS, isl.fromY, isl.ref - isl.size.cube);
  for (const { e, off } of isl.entities) {
    try {
      if (e.isValid) e.teleport({ x: isl.center.x + off.x, y: y + off.y, z: isl.center.z + off.z });
    } catch { /* 消えたものは放っておく */ }
  }
}

function land(dimension, isl) {
  for (const { e } of isl.entities) {
    try { if (e.isValid) e.remove(); } catch { /* 消えていた */ }
  }
  const { cube, radius } = isl.size;
  const r = Math.max(5, Math.round(radius * cube * 0.95));
  const c = isl.center;
  // 着地の衝撃：周りの者を吹き飛ばす（反転軍は巻き込まない）
  try {
    dimension.spawnParticle('minecraft:huge_explosion_emitter', { x: c.x, y: c.y + 2, z: c.z });
    for (const e of dimension.getEntities({ location: c, maxDistance: r * 1.2, excludeFamilies: ['tengai_fx', 'tengai_han'] })) {
      try {
        e.applyDamage(e.typeId === 'minecraft:player' ? enemyDamage(8) : 14);
        const dx = e.location.x - c.x, dz = e.location.z - c.z;
        const len = Math.max(1, Math.hypot(dx, dz));
        e.applyKnockback({ x: (dx / len) * 1.6, z: (dz / len) * 1.6 }, 0.7);
      } catch { /* 吹き飛ばせない者もいる */ }
    }
  } catch { /* 読み込まれていない */ }
  soundAll('random.explode', OVERWORLD, c, 200, { volume: 1, pitch: 0.5 });
  const crater = planCrater({ x: c.x, y: c.y, z: c.z }, r, Math.floor(c.x * 31 + c.z));
  const depth = Math.round(r * 0.5 * 0.8);
  const boxes = landingBoxes(isl.cubes, { x: c.x, y: c.y - depth + cube, z: c.z }, cube)
    .map(b => ({ k: 'box', from: b.from, to: b.to, b: b.block }));
  const top = boxes.length ? Math.max(...boxes.map(b => b.to.y)) : c.y;
  const coreOp = { k: 'set', x: Math.floor(c.x), y: top + 1, z: Math.floor(c.z), b: 'tengai:rift_core' };
  enqueue(OVERWORLD, [...crater, ...boxes, coreOp], {
    label: '落ちてきた島', front: true, source: c, retry: true,
    onDone: () => {
      const { region } = regionAt(OVERWORLD, c.x, c.z);
      spawnInvaders(dimension, { x: c.x, y: top + 2, z: c.z }, region, { size: 1 + shares(region).han * 2 });
      // v1.0.0 島ごとに乗ってくる空の異形（2〜4 体。章が進むと手練れが混じる）
      const ch = getStory().chapter ?? 0;
      for (let i = 0, n = 2 + Math.floor(Math.random() * (2 + Math.min(2, ch))); i < n; i++) {
        const sky = pickCreature({ hab: 's', rank: Math.random() < 0.25 + ch * 0.15 ? 'e' : 'z', chapter: ch });
        spawnCreature(dimension, { x: c.x + (Math.random() - 0.5) * 8, y: top + 3, z: c.z + (Math.random() - 0.5) * 8 }, sky);
      }
      // 第一章からは、ときどき「裏の自分」が島に乗ってくる
      const story = getStory();
      const near = storyPlayers(OVERWORLD).filter(p => dist2(p.location, c) < 96 * 96);
      // v1.5.0：写し元の装備と戦い方を写して降りてくる（scripts/ura_self.js）。序章でもまれに来る
      if (near.length && Math.random() < (story.chapter >= 1 ? 0.35 : 0.12)) {
        const who = near[Math.floor(Math.random() * near.length)];
        const e = spawn(dimension, 'tengai:ura_self', { x: c.x, y: top + 2, z: c.z }, { event: elderEvent(story.cycle), name: `裏の${who.name}` });
        if (e) {
          system.runTimeout(() => mirrorPlayer(e, who), 2);
          titleAll(`§5裏の${who.name}`, '§7あなたと同じ装備、同じ戦い方で降りてきた', OVERWORLD, c, 120);
        }
      }
    },
  });
  regionEvent(OVERWORLD, c, { type: 'island' });
  const w = getWorld();
  saveWorld({ ...w, islands: (w.islands ?? 0) + 1 });
}

function tick() {
  for (let i = active.length - 1; i >= 0; i--) {
    const isl = active[i];
    const dimension = dim(OVERWORLD);
    isl.t++;
    if (isl.phase === 'omen') {
      omen(dimension, isl);
      if (isl.t >= OMEN_TICKS && isl.cubes.length) {
        isl.phase = 'fall';
        isl.t = 0;
        spawnCubes(dimension, isl);
        soundAll('mob.wither.spawn', OVERWORLD, isl.center, 200, { volume: 0.6, pitch: 0.5 });
      } else if (isl.t > OMEN_TICKS + 400) {
        active.splice(i, 1); // 地形を読めなかった（読み込みの外に出た）
      }
    } else if (isl.phase === 'fall') {
      moveCubes(isl);
      // 落ちてくる大地の尾：煙と土ぼこり（自分で消える粒だけ）
      if (isl.t % 4 === 0) {
        const y = fallY(isl.t, FALL_TICKS, isl.fromY, isl.ref);
        const span = isl.size.radius * isl.size.cube;
        try {
          for (let k = 0; k < 3; k++) dimension.spawnParticle(SKY_FX.smoke, { x: isl.center.x + (Math.random() - 0.5) * span * 2, y: y + isl.size.cube * 2, z: isl.center.z + (Math.random() - 0.5) * span * 2 });
          if (isl.t % 12 === 0) dimension.spawnParticle(SKY_FX.burst, { x: isl.center.x + (Math.random() - 0.5) * span, y: y - isl.size.cube, z: isl.center.z + (Math.random() - 0.5) * span });
        } catch { /* 演出だけ */ }
      }
      if (isl.t >= FALL_TICKS) {
        land(dimension, isl);
        active.splice(i, 1);
      }
    }
  }
}

// ---- 底界のせり上がり（天地合一のあとの周期：裏界は空からではなく、地の底から来る） ----

const risings = [];
export function riseUnderworld(target) {
  const dimension = dim(OVERWORLD);
  let spot = target;
  if (!spot) {
    const players = storyPlayers(OVERWORLD);
    if (!players.length) return false;
    const p = players[Math.floor(Math.random() * players.length)];
    spot = findSpot(dimension, p.location, 24, 56, 10);
    if (!spot) return false;
  }
  const size = ISLAND_SIZES[getSettings().scale] ?? ISLAND_SIZES.large;
  const moved = deflectFall(OVERWORLD, spot, Math.max(8, size.radius * size.cube), { what: 'せり上がる底界' });
  if (moved) spot = { x: moved.x, y: spot.y, z: moved.z };
  const ground = surfaceY(dimension, Math.floor(spot.x), Math.floor(spot.z));
  if (ground === undefined) return false;
  const c = { x: Math.floor(spot.x) + 0.5, y: ground, z: Math.floor(spot.z) + 0.5 };
  risings.push({ c, t: 0, r: Math.max(8, size.radius * size.cube), h: Math.round(6 + size.radius * 1.5) });
  titleAll('§3地の底が割れる', '§7底界がせり上がってくる', OVERWORLD, c, 220);
  soundAll('mob.warden.emerge', OVERWORLD, c, 220, { volume: 1, pitch: 0.5 });
  return true;
}

function tickRisings() {
  for (let i = risings.length - 1; i >= 0; i--) {
    const ri = risings[i];
    ri.t++;
    const dimension = dim(OVERWORLD);
    if (ri.t % 10 === 0) {
      try {
        dimension.spawnParticle('minecraft:sculk_soul_particle', { x: ri.c.x, y: ri.c.y + 1, z: ri.c.z });
        dimension.spawnParticle('minecraft:smash_ground_particle_center', { x: ri.c.x, y: ri.c.y + 1, z: ri.c.z });
        for (const e of dimension.getEntities({ location: ri.c, maxDistance: ri.r, excludeFamilies: ['tengai_fx', 'tengai_han'] })) {
          if (e.typeId === 'minecraft:player') e.applyKnockback({ x: 0, z: 0 }, 0.25); // 地鳴りでよろめく
        }
      } catch { /* 演出 */ }
    }
    if (ri.t < 140) continue;
    risings.splice(i, 1);
    const seed = Math.floor(ri.c.x * 31 + ri.c.z);
    const hill = planUpheaval(ri.c, ri.r, ri.h, seed);
    const top = ri.c.y + ri.h;
    enqueue(OVERWORLD, [
      ...planTransform(ri.c, ri.r * 1.6, 'deep', seed, { depth: 3, chance: 0.8 }),
      ...hill,
      { k: 'set', x: Math.floor(ri.c.x), y: Math.min(318, top + 1), z: Math.floor(ri.c.z), b: 'tengai:rift_core' },
    ], {
      label: '底界のせり上がり', front: true, source: ri.c, retry: true,
      onDone: () => {
        const { region } = regionAt(OVERWORLD, ri.c.x, ri.c.z);
        const a = Math.random() * Math.PI * 2;
        const at = { x: ri.c.x + Math.cos(a) * (ri.r + 3), z: ri.c.z + Math.sin(a) * (ri.r + 3) };
        const y = surfaceY(dimension, Math.floor(at.x), Math.floor(at.z)) ?? ri.c.y;
        spawnInvaders(dimension, { x: at.x, y: y + 1, z: at.z }, region, { size: 1 + shares(region).han * 2 });
      },
    });
    soundAll('random.explode', OVERWORLD, ri.c, 200, { volume: 1, pitch: 0.4 });
    regionEvent(OVERWORLD, ri.c, { type: 'island' });
    const w = getWorld();
    saveWorld({ ...w, islands: (w.islands ?? 0) + 1 });
  }
}

// 夜の脅威：ふつうは島が落ちてくるが、天地合一のあとの周期は地の底から来る
export function nightThreat(target, opts = {}) {
  return getWorld().threat === 'union' ? riseUnderworld(target) : dropIsland(target, opts);
}

// ---- 隕石（崩天竜の災害と、ときどき落ちてくる小さなかけら） ---------------

const meteors = [];
// 隕石の見た目：裏界の地面（v1.5.1 から。前は燃える石だった）
export const METEOR_GROUND = Object.freeze(['cobbled_deepslate', 'soul_soil', 'pale_moss_block', 'deepslate', 'blackstone', 'packed_mud', 'tuff']);
export const METEOR_MOLTEN = Object.freeze(['blackstone', 'netherrack', 'obsidian', 'basalt']);
export function dropMeteor(dimId, at, { size = 2, radius = 3, damage = 10, looks = METEOR_GROUND, burn = false } = {}) {
  const dimension = dim(dimId);
  const moved = deflectFall(dimId, at, radius + 1, { cost: 0 });
  if (moved) at = { x: moved.x, y: surfaceY(dimension, Math.floor(moved.x), Math.floor(moved.z)) ?? at.y, z: moved.z };
  try {
    const fromY = Math.min(300, at.y + 60);
    const e = dimension.spawnEntity('tengai:falling_block', { x: at.x, y: fromY, z: at.z });
    const block = looks[Math.floor(Math.random() * looks.length)];
    e.setProperty('tengai:look', variantIndex(block) ?? variantIndex('deepslate') ?? 0);
    e.setProperty('tengai:size', size);
    meteors.push({ e, dimId, at, fromY, t: 0, radius, damage, block, burn, size });
    return true;
  } catch {
    return false;
  }
}

function tickMeteors() {
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.t++;
    const T = 30;
    try {
      const y = fallY(m.t, T, m.fromY, m.at.y);
      if (m.e.isValid) m.e.teleport({ x: m.at.x, y, z: m.at.z });
      if (m.t % 2 === 0) m.e.dimension.spawnParticle(SKY_FX.dust, { x: m.at.x, y: y + 1 + m.size / 2, z: m.at.z });
      if (m.t % 5 === 0) m.e.dimension.spawnParticle(SKY_FX.smoke, { x: m.at.x, y: y + 2, z: m.at.z });
    } catch { /* 消えた */ }
    if (m.t < T) continue;
    meteors.splice(i, 1);
    const dimension = dim(m.dimId);
    try { if (m.e.isValid) m.e.remove(); } catch { /* 消えていた */ }
    try {
      dimension.spawnParticle('minecraft:large_explosion', m.at);
      for (const e of dimension.getEntities({ location: m.at, maxDistance: m.radius + 2, excludeFamilies: ['tengai_fx', 'tengai_kui'] })) {
        if (hostileTo(e) && e.typeId !== 'minecraft:player') continue;
        try { e.applyDamage(e.typeId === 'minecraft:player' ? enemyDamage(m.damage) : m.damage); if (m.burn) e.setOnFire(3, true); } catch { /* 当たらない */ }
      }
    } catch { /* 読み込まれていない */ }
    soundAll('random.explode', m.dimId, m.at, 96, { volume: 0.7, pitch: 0.8 });
    const seed = Math.floor(m.at.x * 7 + m.at.z);
    // 隕石の跡には、天鉱の鉱石がまじる
    enqueue(m.dimId, [
      ...planCrater(m.at, m.radius, seed, { depthRatio: 0.6, clearAbove: 6 }),
      ...(m.radius >= 2 ? planTransform({ x: m.at.x, y: m.at.y, z: m.at.z }, m.radius, 'tenkou', seed, { depth: 2, chance: 0.5 }) : []),
      // 落ちてきた地面の塊が、くぼみの底に残る
      { k: 'box', from: { x: Math.floor(m.at.x) - 1, y: Math.floor(m.at.y) - Math.round(m.radius * 0.6), z: Math.floor(m.at.z) - 1 }, to: { x: Math.floor(m.at.x) + 1, y: Math.floor(m.at.y) - Math.round(m.radius * 0.6) + 1, z: Math.floor(m.at.z) + 1 }, b: m.block },
    ], { label: '隕石', source: m.at });
  }
}

// 夜ごとに落ちる島の予定と、ときどき落ちてくる小さなかけら
let lastNightDay = -1;
let tonight = [];
function timeOfDay() {
  try { return world.getTimeOfDay(); } catch { return 0; }
}

function schedule() {
  const story = getStory();
  const players = storyPlayers(OVERWORLD);
  if (!story.started || !players.length) return;
  const time = timeOfDay();
  const day = currentDay();
  // v1.5.0：ひと晩に何度も落ちてくる。夜に入ったら（途中から入っても）その夜の予定を立てる
  if (time >= 13000 && time < 22800 && lastNightDay !== day) {
    lastNightDay = day;
    const p = players[0];
    const { region } = regionAt(OVERWORLD, p.location.x, p.location.z);
    const n = islandsTonight(shares(region).han, story.chapter, getWorld());
    tonight = nightPlan(n).filter(e => e.at > time - 200);
    if (tonight.length) titleAll('§c今夜、裏界が落ちてくる', `§7空の裂け目が ${tonight.length} つ開いている`, OVERWORLD, undefined, 99999);
  }
  if (time < 12000 || time >= 23000) tonight = [];
  if (tonight.length && time >= tonight[0].at && active.length < 3) {
    const next = tonight.shift();
    nightThreat(undefined, { small: next.small });
  }
  // 第一章からは、昼でもときどき小さなかけらが落ちてくる
  if (story.chapter >= 1 && system.currentTick - lastAmbient > 20 * 240 && Math.random() < 0.35) {
    lastAmbient = system.currentTick;
    const p = players[Math.floor(Math.random() * players.length)];
    const spot = findSpot(dim(OVERWORLD), p.location, 20, 48, 6);
    if (spot) dropMeteor(OVERWORLD, { x: spot.x, y: spot.y - 1, z: spot.z }, { size: 2, radius: 3 });
  }
}

export function initIslands() {
  system.runInterval(tick, 1);
  system.runInterval(tickMeteors, 1);
  system.runInterval(tickShards, 1);
  system.runInterval(tickRisings, 1);
  system.runInterval(schedule, 100);
}
