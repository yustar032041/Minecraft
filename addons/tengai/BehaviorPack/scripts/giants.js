// 天喰い（M6）：災害級の巨獣。第二章から目覚め、歩くだけで地形を壊していく。
// 体は台本で動かす（重力も当たり判定の押し合いもない）。地形破壊は destruction.js の仕事の列に入れる。
import { system, world } from '@minecraft/server';
import { GIANTS, cyclePower, giantsToWake } from './core/world_state.js';
import { planAbyss, planCanyon, planCrater, planLavaFlow, planSinkhole, planTransform } from './core/destruction_core.js';
import { getStory, getWorld, saveWorld } from './store.js';
import { destructionStats, enqueue } from './destruction.js';
import {
  OVERWORLD, currentDay, dim, dist2, familyOf, findSpot, soundAll, storyPlayers, surfaceY, titleAll,
} from './common.js';
import { regionEvent } from './world_change.js';
import { dropMeteor } from './island.js';
import { chronicle } from './chronicle.js';

const STEP_TICKS = 10;
const SPEED = { kame: 0.8, houten: 1.6, hai: 0.9, uzu: 1.0, uro: 1.1 };
const REACH = { kame: 9, houten: 7, hai: 8, uzu: 9, uro: 6 };
const brain = new Map(); // entity.id -> { type, steps, last, heading }

function giantEntities() {
  try {
    return dim(OVERWORLD).getEntities({ families: ['tengai_giant'] });
  } catch {
    return [];
  }
}

function typeOf(e) {
  const m = /^tengai:kui_(\w+)$/.exec(e.typeId);
  return m && GIANTS[m[1]] ? m[1] : undefined;
}

// ---- 目覚め ------------------------------------------------------------

export function wakeGiant(type, near) {
  const players = storyPlayers(OVERWORLD);
  const anchor = near ?? players[Math.floor(Math.random() * Math.max(1, players.length))]?.location;
  if (!anchor) return false;
  const dimension = dim(OVERWORLD);
  const spot = findSpot(dimension, anchor, 70, 110, 10);
  if (!spot) return false;
  const w = getWorld();
  const old = (w.oldGiants ?? []).find(g => g.type === type);
  const elder = Math.max(old?.elder ?? 0, cyclePower(w.cycle).elder);
  const y = type === 'houten' ? spot.y + 36 : spot.y;
  let e;
  try {
    e = dimension.spawnEntity(GIANTS[type].id, { x: spot.x, y, z: spot.z }, { initialPersistence: true });
    if (elder > 0) e.triggerEvent(`tengai:elder_${elder}`);
    e.addTag('tengai_unit');
  } catch {
    return false;
  }
  const giants = [...w.giants.filter(g => g.type !== type), { type, state: 'awake', x: Math.round(spot.x), z: Math.round(spot.z), dim: 'o', elder }];
  saveWorld({ ...w, giants });
  regionEvent(OVERWORLD, spot, { type: 'giant_awake' });
  const name = `${elder ? '古き' : ''}${GIANTS[type].name}`;
  titleAll(`§7天喰い「${name}」が目覚めた`, `§8${GIANTS[type].disaster}`);
  soundAll('mob.enderdragon.growl', OVERWORLD, undefined, 99999, { volume: 0.8, pitch: 0.4 });
  chronicle(`天喰い「${name}」が目覚めた`, OVERWORLD, spot);
  // 目覚めの地割れ
  enqueue(OVERWORLD, planCrater({ x: spot.x, y: spot.y - 1, z: spot.z }, 9, Math.floor(spot.x)), { label: '目覚め', source: spot });
  try { e.nameTag = name; } catch { /* 名前なし */ }
  return true;
}

function checkWake() {
  const story = getStory();
  if (!story.started || story.chapter < 2 || !storyPlayers(OVERWORLD).length) return;
  const w = getWorld();
  const days = Math.max(0, currentDay() - story.startedDay);
  const list = giantsToWake(w, story.chapter, days, w.oldGiants ?? []);
  if (list.length) wakeGiant(list[0]);
}

// ---- 動き ------------------------------------------------------------

function targetFor(e) {
  let best, bd = Infinity;
  for (const p of storyPlayers(OVERWORLD)) {
    const d = dist2(p.location, e.location);
    if (d < bd) { bd = d; best = p; }
  }
  // 反転軍が近くにいれば、そちらも襲う（三つ巴）
  if (Math.random() < 0.2) {
    try {
      const han = e.dimension.getEntities({ location: e.location, maxDistance: 40, families: ['tengai_han'] });
      if (han.length) return han[0];
    } catch { /* 探せない */ }
  }
  return best;
}

function moveGiant(e, type, b) {
  const t = targetFor(e);
  if (!t) return;
  const from = e.location;
  const dx = t.location.x - from.x, dz = t.location.z - from.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const near = len < REACH[type];
  const sp = near ? 0 : SPEED[type] * (STEP_TICKS / 20) * 2;
  const nx = from.x + (dx / len) * Math.min(sp, len), nz = from.z + (dz / len) * Math.min(sp, len);
  const g = surfaceY(e.dimension, Math.floor(nx), Math.floor(nz));
  let ny = from.y;
  if (type === 'houten') ny = (g ?? from.y - 36) + 34 + Math.sin(b.steps / 6) * 4;
  else if (g !== undefined) ny = g + 1;
  const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
  try {
    e.teleport({ x: nx, y: ny, z: nz }, { rotation: { x: 0, y: yaw } });
  } catch { /* 読み込まれていない */ }
  b.last = { x: from.x, y: from.y, z: from.z };
  if (near) strike(e, type);
}

function strike(e, type) {
  const loc = e.location;
  try {
    for (const v of e.dimension.getEntities({ location: loc, maxDistance: REACH[type] + 3 })) {
      const f = familyOf(v);
      if (f === 'kui' || v.id === e.id) continue;
      if (v.typeId === 'tengai:falling_block' || v.typeId === 'minecraft:item') continue;
      v.applyDamage(type === 'hai' ? 14 : 11, { cause: 'entityAttack', damagingEntity: e });
      v.applyKnockback({ x: (v.location.x - loc.x) * 0.3, z: (v.location.z - loc.z) * 0.3 }, 0.6);
    }
  } catch { /* 当たらない */ }
}

// 災害（それぞれの天喰いの持ち味）
function disaster(e, type, b) {
  const loc = e.location;
  const s = b.steps;
  const busy = destructionStats().queue > 6; // 破壊の仕事がたまっているときは控えめにする
  const ground = { x: loc.x, y: (surfaceY(e.dimension, Math.floor(loc.x), Math.floor(loc.z)) ?? loc.y - 1), z: loc.z };
  switch (type) {
    case 'kame':
      if (s % 3 === 0) {
        // 地震：周りの者がよろめき、足あとがへこむ
        quake(e, 14, 3);
        if (!busy) enqueue(OVERWORLD, planCrater(ground, 4, s, { depthRatio: 0.35, clearAbove: 6 }), { label: '大亀の足あと', source: ground });
      }
      if (s % 18 === 0 && b.mark && !busy) {
        enqueue(OVERWORLD, planCanyon(b.mark, ground, ground.y, 4, 10, s), { label: '大亀の峡谷', source: ground });
        b.mark = { ...ground };
      }
      b.mark ??= { ...ground };
      break;
    case 'houten':
      if (s % 4 === 0) {
        for (const p of storyPlayers(OVERWORLD)) {
          if (dist2(p.location, loc) > 80 * 80) continue;
          for (let i = 0; i < 2; i++) {
            const at = { x: p.location.x + (Math.random() - 0.5) * 24, z: p.location.z + (Math.random() - 0.5) * 24 };
            const y = surfaceY(e.dimension, Math.floor(at.x), Math.floor(at.z));
            if (y !== undefined) dropMeteor(OVERWORLD, { x: at.x, y, z: at.z }, { size: 2, radius: busy ? 2 : 4, damage: 9 });
          }
        }
      }
      break;
    case 'hai':
      if (s % 4 === 0 && !busy) enqueue(OVERWORLD, planTransform(ground, 12, 'ash', s, { depth: 3, chance: 0.75 }), { label: '灰の荒野', source: ground });
      if (s % 30 === 0 && !busy) enqueue(OVERWORLD, planLavaFlow(ground, 20, s), { label: '噴火', source: ground });
      if (s % 2 === 0) {
        try { e.dimension.spawnParticle('minecraft:campfire_tall_smoke_particle', { x: loc.x, y: loc.y + 16, z: loc.z }); } catch { /* 演出 */ }
      }
      break;
    case 'uzu':
      if (s % 6 === 0 && !busy) {
        enqueue(OVERWORLD, planSinkhole(ground, 6, 7, s), { label: '大渦', source: ground });
        enqueue(OVERWORLD, planTransform(ground, 10, 'flood', s, { depth: 2, chance: 0.5 }), { label: '水没' });
      }
      pull(e, 22);
      break;
    case 'uro':
      if (s % 2 === 0 && b.last && !busy) enqueue(OVERWORLD, planAbyss(b.last, ground, 2, s), { label: '虚の通り道', source: ground });
      break;
    default:
      break;
  }
}

function quake(e, r, dmg) {
  try {
    for (const v of e.dimension.getEntities({ location: e.location, maxDistance: r })) {
      if (familyOf(v) === 'kui' || v.typeId === 'tengai:falling_block') continue;
      v.applyDamage(dmg, { cause: 'entityAttack', damagingEntity: e });
      v.applyKnockback({ x: 0, z: 0 }, 0.5);
    }
    e.dimension.spawnParticle('minecraft:smash_ground_particle_center', e.location);
  } catch { /* 当たらない */ }
  soundAll('random.explode', OVERWORLD, e.location, 64, { volume: 0.4, pitch: 0.3 });
}

function pull(e, r) {
  try {
    for (const v of e.dimension.getEntities({ location: e.location, maxDistance: r })) {
      if (familyOf(v) === 'kui') continue;
      const dx = e.location.x - v.location.x, dz = e.location.z - v.location.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      v.applyKnockback({ x: (dx / len) * 0.35, z: (dz / len) * 0.35 }, 0);
    }
  } catch { /* 引き寄せられない */ }
}

function tick() {
  if (!getStory().started) return;
  const list = giantEntities();
  const w = getWorld();
  let changed = false;
  const giants = w.giants.map(g => ({ ...g }));
  for (const e of list) {
    const type = typeOf(e);
    if (!type) continue;
    let b = brain.get(e.id);
    if (!b) { b = { type, steps: 0 }; brain.set(e.id, b); }
    b.steps++;
    moveGiant(e, type, b);
    disaster(e, type, b);
    const g = giants.find(x => x.type === type);
    if (g && b.steps % 6 === 0) { g.x = Math.round(e.location.x); g.z = Math.round(e.location.z); changed = true; }
  }
  if (changed) saveWorld({ ...w, giants });
}

function onDie({ deadEntity }) {
  let type, loc;
  try {
    type = typeOf(deadEntity);
    loc = deadEntity.location;
    brain.delete(deadEntity.id);
  } catch {
    return;
  }
  if (!type) return;
  const w = getWorld();
  saveWorld({ ...w, giants: w.giants.map(g => (g.type === type ? { ...g, state: 'dead' } : g)), oldGiants: (w.oldGiants ?? []).filter(g => g.type !== type) });
  regionEvent(OVERWORLD, loc, { type: 'kill_kui', giant: true });
  titleAll(`§b天喰い「${GIANTS[type].name}」を倒した`, '§7部位を拾って、印の材料にしよう');
  chronicle(`天喰い「${GIANTS[type].name}」が倒された`, OVERWORLD, loc);
  try { deadEntity.dimension.spawnParticle('minecraft:huge_explosion_emitter', loc); } catch { /* 演出 */ }
}

export function giantSummary() {
  const w = getWorld();
  return w.giants.map(g => `${GIANTS[g.type].name}：${g.state === 'dead' ? '倒した' : g.state === 'awake' ? `暴れている（${g.x}, ${g.z}）` : '眠っている'}`);
}

export function initGiants() {
  system.runInterval(tick, STEP_TICKS);
  system.runInterval(checkWake, 20 * 60);
  world.afterEvents.entityDie.subscribe(onDie, { entityTypes: Object.values(GIANTS).map(g => g.id) });
}
