// 敵の出現（M2〜M3）：地域の勢力と部隊の構成から、プレイヤーの近くに反転軍と天喰いの眷属を出す。
// 倒した敵は地域の綱引きに反映される（倒され方で、次に出てくる部隊の構成も変わる）。
import { system, world } from '@minecraft/server';
import { shares, spawnPlan } from './core/regions.js';
import { cyclePower } from './core/world_state.js';
import { getSettings, getStory } from './store.js';
import {
  NETHER, OVERWORLD, TAG, THE_END, findSpot, isNight, isStoryDim, loadFactor, spawn, storyPlayers,
} from './common.js';
import { regionAt, regionEvent } from './world_change.js';
import { spawnForKind, spawnSpecies } from './monsters.js';
import { SPECIES_BY_ID } from './core/bestiary.js';
import { spawnCreatureForKind } from './creature_ai.js';
import { quirkOf, quirkSpawn } from './core/merit.js';

export const UNIT_ENTITY = Object.freeze({
  inf: 'tengai:han_soldier',
  archer: 'tengai:han_archer',
  sky: 'tengai:han_sky',
  siege: 'tengai:han_siege',
  caster: 'tengai:han_caster',
  minion: 'tengai:kui_minion',
  enderman: 'minecraft:enderman',
  wither_skeleton: 'minecraft:wither_skeleton',
});
const ENTITY_UNIT = Object.freeze({
  'tengai:han_soldier': 'inf', 'tengai:han_archer': 'inf', 'tengai:han_sky': 'sky',
  'tengai:han_siege': 'siege', 'tengai:han_caster': 'caster', 'tengai:ura_self': 'ura', 'tengai:pillar_guardian': 'guardian',
});
const HAN_KINDS = new Set(['inf', 'archer', 'sky', 'siege', 'caster']);
// 図鑑の種族で出す割合（残りは初期からの 18 種。顔なじみの兵も残す）
export const BESTIARY_SHARE = 0.8;
// v1.0.0 異形（専用の形と予兆つきの技を持つ 118 体）で出す割合。図鑑の敵より先に引く
export const CREATURE_SHARE = 0.4;
function spawnUnit(dimension, kind, at, elder, { allowBoss = true } = {}) {
  if (kind !== 'wither_skeleton' && Math.random() < CREATURE_SHARE) {
    const e = spawnCreatureForKind(dimension, at, kind, { allowBoss });
    if (e) return e;
  }
  if (kind !== 'wither_skeleton' && Math.random() < BESTIARY_SHARE) {
    const e = spawnForKind(dimension, at, kind, { allowBoss });
    if (e) return e;
  }
  return spawn(dimension, UNIT_ENTITY[kind], at, { event: HAN_KINDS.has(kind) ? elder : undefined });
}
const BUDGET = Object.freeze({ standard: 6, large: 9, max: 12 });
const LOCAL_CAP = Object.freeze({ standard: 14, large: 20, max: 26 });

export function elderEvent(cycle) {
  const e = cyclePower(cycle).elder;
  return e > 0 ? `tengai:elder_${e}` : undefined;
}

function nearbyUnits(dimension, loc, r = 64) {
  try {
    return dimension.getEntities({ location: loc, maxDistance: r, tags: [TAG] }).length;
  } catch {
    return 0;
  }
}

/**
 * 一団を出す（島の着地・天柱・楔の防衛戦など）。size は 1 で 4〜5体くらい。
 */
export function spawnInvaders(dimension, loc, region, { size = 1, kinds } = {}) {
  const story = getStory();
  const budget = Math.round(5 * size * loadFactor());
  const plan = kinds ?? spawnPlan(region, { budget, night: true, chapter: Math.max(1, story.chapter) })
    .filter(p => !['minion', 'enderman', 'wither_skeleton'].includes(p.kind));
  if (!plan.length) plan.push({ kind: 'inf', count: Math.max(2, budget) });
  const out = [];
  const elder = elderEvent(story.cycle);
  const extra = cyclePower(story.cycle).extraUnits;
  for (const { kind, count } of plan) {
    const n = count + (kind === 'inf' ? Math.min(extra, 3) : 0);
    for (let i = 0; i < n; i++) {
      const at = { x: loc.x + (Math.random() - 0.5) * 8, y: loc.y + (kind === 'sky' ? 6 : 0.2), z: loc.z + (Math.random() - 0.5) * 8 };
      const e = spawnUnit(dimension, kind, at, elder);
      if (e) out.push(e);
    }
  }
  return out;
}

// 1回ぶんの出現（プレイヤーごと）
function spawnRound() {
  const story = getStory();
  if (!story.started) return;
  const scale = getSettings().scale;
  const night = isNight();
  const swarm = night ? quirkSpawn(quirkOf(story.cycle ?? 1)) : 1; // 群れの周期：夜の部隊が 1.5 倍
  for (const p of storyPlayers()) {
    try {
      const dimension = p.dimension;
      if (dimension.id === THE_END) continue;
      const cap = Math.round((LOCAL_CAP[scale] ?? 20) * loadFactor() * swarm);
      const have = nearbyUnits(dimension, p.location);
      if (have >= cap) continue;
      const { region } = regionAt(dimension.id, p.location.x, p.location.z);
      const budget = Math.min(cap - have, Math.round((BUDGET[scale] ?? 9) * loadFactor() * swarm));
      const plan = spawnPlan(region, { budget, night: night || dimension.id === NETHER, chapter: story.chapter });
      if (!plan.length) continue;
      const spot = findSpot(dimension, p.location, 24, 44, 6);
      if (!spot) continue;
      const elder = elderEvent(story.cycle);
      for (const { kind, count } of plan) {
        for (let i = 0; i < count; i++) {
          const at = { x: spot.x + (Math.random() - 0.5) * 6, y: spot.y + (kind === 'sky' ? 8 : 0), z: spot.z + (Math.random() - 0.5) * 6 };
          spawnUnit(dimension, kind, at, elder);
        }
      }
    } catch { /* 次の回 */ }
  }
}

// 倒された敵を地域に反映する
function onDie({ deadEntity, damageSource }) {
  let id, loc, dimId;
  try {
    id = deadEntity.typeId;
    loc = deadEntity.location;
    dimId = deadEntity.dimension.id;
  } catch {
    return;
  }
  if (!isStoryDim(dimId) || !getStory().started) return;
  const byPlayer = damageSource?.damagingEntity?.typeId === 'minecraft:player';
  const ranged = damageSource?.cause === 'projectile' || !!damageSource?.damagingProjectile;
  if (ENTITY_UNIT[id]) {
    regionEvent(dimId, loc, { type: 'kill_han', unit: ENTITY_UNIT[id], ranged: byPlayer && ranged });
  } else if (id === 'tengai:kui_minion') {
    regionEvent(dimId, loc, { type: 'kill_kui' });
  } else if (id === 'minecraft:villager_v2' || id === 'minecraft:villager' || id === 'minecraft:iron_golem') {
    regionEvent(dimId, loc, { type: 'villager_died' });
  }
}

// 地域ごとの反転軍の力が強いところでは、村人が少しずつ反転軍に寝返る（反転の儀式）
function ritualRound() {
  const story = getStory();
  if (!story.started || story.chapter < 1) return;
  for (const p of storyPlayers(OVERWORLD)) {
    try {
      const { region } = regionAt(OVERWORLD, p.location.x, p.location.z);
      if (shares(region).han < 0.55) continue;
      const v = p.dimension.getEntities({ location: p.location, maxDistance: 48, type: 'minecraft:villager_v2' });
      if (!v.length || Math.random() > 0.35) continue;
      const target = v[Math.floor(Math.random() * v.length)];
      const at = target.location;
      try { p.dimension.spawnParticle('minecraft:soul_particle', { x: at.x, y: at.y + 1, z: at.z }); } catch { /* 演出 */ }
      target.remove();
      const turned = Math.random() < 0.5 ? SPECIES_BY_ID[Math.random() < 0.8 ? 'uragaeri_nofu' : 'uragaeri_kodomo'] : undefined;
      if (!turned || !spawnSpecies(p.dimension, at, turned)) spawn(p.dimension, 'tengai:han_soldier', at, { event: elderEvent(story.cycle) });
      p.sendMessage('§c村人が裏返った。§7（この地域は反転軍が強い。楔と天柱を見直そう）');
      regionEvent(OVERWORLD, at, { type: 'ritual' });
    } catch { /* 次の回 */ }
  }
}

export function initSpawner() {
  system.runInterval(spawnRound, 20 * 25);
  system.runInterval(ritualRound, 20 * 90);
  world.afterEvents.entityDie.subscribe(onDie);
}
