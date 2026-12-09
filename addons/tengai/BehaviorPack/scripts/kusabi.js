// 楔と天柱（M5）。
// 楔：世界を縫いとめる柱。プレイヤーが近づくと遺跡が建ち、夜ごとに反転軍が1本を狙って攻めてくる。
//     近くで夜明けまで守れば表へ傾き、誰も守らなければ削られ、砕けると天柱が生える。
// 天柱：地の底から空まで届く黒い柱。最上階の守護者を倒して柱核を壊すと崩れる。
import { system, world } from '@minecraft/server';
import { kusabiShrinePlan, pillarPlan } from './core/structures_core.js';
import { planCrater } from './core/destruction_core.js';
import { DIM_ID, FLAG, hasFlag, shares } from './core/regions.js';
import { brokenKusabi, intactKusabi, siegeDamage } from './core/world_state.js';
import { getStory, getWorld, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import {
  NETHER, OVERWORLD, dim, dist2, netherFloor, soundAll, spawn, storyPlayers, surfaceY, tellAll, titleAll,
} from './common.js';
import { regionAt, regionEvent, setRegionFlag } from './world_change.js';
import { elderEvent, spawnInvaders } from './spawner.js';
import { chronicle } from './chronicle.js';
import { spawnCreature } from './creature_ai.js';
import { CREATURE_BY_ID, pickCreature } from './core/creatures.js';

const BUILD_RANGE = 144;
const DEFEND_RANGE = 56;
const PILLARS_KEY_MAX = 6;
const building = new Set();
let lastNight = -1;
let siegePresence = 0;
let siegeChecks = 0;
let waveTimer = 0;

const dimOf = k => DIM_ID[k.dim] ?? OVERWORLD;

function updateKusabi(id, patch) {
  const w = getWorld();
  saveWorld({ ...w, kusabi: w.kusabi.map(k => (k.id === id ? { ...k, ...patch } : k)) });
}

export function kusabiList() {
  return getWorld().kusabi;
}

export function nearestKusabi(dimId, loc, filter = () => true) {
  let best, bd = Infinity;
  for (const k of getWorld().kusabi) {
    if (dimOf(k) !== dimId || !filter(k)) continue;
    const d = dist2(k, loc);
    if (d < bd) { bd = d; best = k; }
  }
  return best ? { kusabi: best, dist: Math.sqrt(bd) } : undefined;
}

// ---- 遺跡を建てる ------------------------------------------------------

function groundFor(dimension, k) {
  if (k.dim === 'n') return netherFloor(dimension, k.x, k.z, 100);
  if (k.dim === 'e') {
    try {
      const b = dimension.getTopmostBlock({ x: k.x, z: k.z });
      return b && b.y > 0 ? b.y : 60;
    } catch {
      return undefined;
    }
  }
  return surfaceY(dimension, k.x, k.z);
}

function buildNear() {
  const story = getStory();
  if (!story.started) return;
  for (const k of getWorld().kusabi) {
    if (k.built || building.has(k.id) || k.state !== 'intact') continue;
    const dimId = dimOf(k);
    const near = storyPlayers(dimId).some(p => dist2(p.location, k) < BUILD_RANGE * BUILD_RANGE);
    if (!near) continue;
    const dimension = dim(dimId);
    const g = groundFor(dimension, k);
    if (g === undefined) continue;
    building.add(k.id);
    const plan = kusabiShrinePlan(k, g, k.id * 977 + story.cycle, k.dim);
    enqueue(dimId, plan.ops, {
      label: '楔の遺跡', protectCheck: false, retry: true,
      onDone: () => {
        building.delete(k.id);
        updateKusabi(k.id, { built: true, y: plan.kusabi.y, forge: plan.forge });
        setRegionFlag(dimId, k, FLAG.KUSABI);
        for (const p of storyPlayers(dimId)) {
          if (dist2(p.location, k) < BUILD_RANGE * BUILD_RANGE) p.sendMessage(`§b楔「${k.name}」§rの遺跡が近くにある。§7（${k.x}, ${plan.kusabi.y}, ${k.z}）`);
        }
      },
    });
  }
}

// ---- 夜の攻防 ----------------------------------------------------------

function timeOfDay() {
  try { return world.getTimeOfDay(); } catch { return 0; }
}
function dayNum() {
  try { return world.getDay(); } catch { return 0; }
}

function chooseTarget() {
  const w = getWorld();
  const intact = w.kusabi.filter(k => k.state === 'intact');
  if (!intact.length) return -1;
  // プレイヤーにいちばん近い、建っている楔を優先する（守りに行ける距離に）
  let best = -1, bd = Infinity;
  for (const k of intact) {
    for (const p of storyPlayers(dimOf(k))) {
      const d = dist2(p.location, k);
      if (d < bd) { bd = d; best = k.id; }
    }
  }
  return best >= 0 ? best : intact[Math.floor(Math.random() * intact.length)].id;
}

function nightStart() {
  const story = getStory();
  if (story.chapter < 1) return;
  const target = chooseTarget();
  if (target < 0) return;
  const w = saveWorld({ ...getWorld(), siegeTarget: target });
  const k = w.kusabi.find(x => x.id === target);
  siegePresence = 0;
  siegeChecks = 0;
  waveTimer = 0;
  const where = k.dim === 'n' ? 'ネザー' : k.dim === 'e' ? 'エンド' : '地上';
  tellAll(`§c今夜、反転軍は楔「${k.name}」を狙っている。§7（${where} ${k.x}, ${k.y ?? '?'}, ${k.z}）夜明けまで近くで守り抜こう。`);
  soundAll('raid.horn', undefined, undefined, 99999, { volume: 0.8 });
}

function siegeTick() {
  const w = getWorld();
  const k = w.kusabi.find(x => x.id === w.siegeTarget);
  if (!k || k.state !== 'intact') return;
  const dimId = dimOf(k);
  siegeChecks++;
  const defenders = storyPlayers(dimId).filter(p => dist2(p.location, k) < DEFEND_RANGE * DEFEND_RANGE);
  if (defenders.length) siegePresence++;
  if (!defenders.length || !k.built) return;
  // 守っている人がいる間だけ、実際に兵が押し寄せる（だれもいなければ数字だけで削られる）
  if (++waveTimer % 3 !== 1) return;
  const dimension = dim(dimId);
  const { region } = regionAt(dimId, k.x, k.z);
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = k.x + Math.cos(a) * 26, z = k.z + Math.sin(a) * 26;
    const y = dimId === NETHER ? netherFloor(dimension, Math.floor(x), Math.floor(z), (k.y ?? 70) + 8) : surfaceY(dimension, Math.floor(x), Math.floor(z));
    if (y === undefined) continue;
    spawnInvaders(dimension, { x, y: y + 1, z }, region, { size: 0.7 + shares(region).han });
  }
}

function dawn() {
  const w = getWorld();
  const k = w.kusabi.find(x => x.id === w.siegeTarget);
  saveWorld({ ...w, siegeTarget: -1 });
  if (!k || k.state !== 'intact') return;
  const dimId = dimOf(k);
  const defended = siegeChecks > 0 && siegePresence / siegeChecks >= 0.5;
  const { region } = regionAt(dimId, k.x, k.z);
  if (defended) {
    regionEvent(dimId, k, { type: 'defend' });
    tellAll(`§b楔「${k.name}」を守り抜いた。§7この地域の勢力が表に傾いた。`);
    chronicle(`楔「${k.name}」が守り抜かれた`, dimId, k);
    return;
  }
  const dmg = siegeDamage(shares(region).han, false, w);
  const hp = Math.max(0, k.hp - dmg);
  updateKusabi(k.id, { hp });
  if (hp <= 0) breakKusabi(k.id);
  else tellAll(`§c楔「${k.name}」が削られた。§7（残りの力 ${hp}）`);
}

export function breakKusabi(id) {
  const w = getWorld();
  const k = w.kusabi.find(x => x.id === id);
  if (!k || k.state !== 'intact') return;
  updateKusabi(id, { hp: 0, state: 'broken' });
  const dimId = dimOf(k);
  regionEvent(dimId, k, { type: 'kusabi_broken' });
  titleAll(`§4楔「${k.name}」が砕けた`, `§7残りの楔 ${intactKusabi(getWorld())}本　天が低くなる`);
  soundAll('mob.wither.death', undefined, undefined, 99999, { volume: 0.7, pitch: 0.6 });
  chronicle(`楔「${k.name}」が砕けた`, dimId, k);
  if (k.built && k.y !== undefined) {
    const c = { x: k.x, y: k.y - 2, z: k.z };
    enqueue(dimId, [{ k: 'set', x: k.x, y: k.y, z: k.z, b: 'crying_obsidian' }, ...planCrater(c, 7, k.id, { clearAbove: 0, scorch: ['crying_obsidian', 'blackstone'] })], { label: '砕けた楔', protectCheck: false });
  }
  // 砕けた楔の近くに天柱が生える（地上だけ。ネザーとエンドは天井と虚空があるので生やさない）
  if (dimId === OVERWORLD) system.runTimeout(() => raisePillar({ x: k.x + 40, z: k.z + 12 }), 200);
}

// ---- 天柱 --------------------------------------------------------------

export function raisePillar(at) {
  const w = getWorld();
  const pillars = w.pillars ?? [];
  if (pillars.filter(p => !p.broken).length >= PILLARS_KEY_MAX) return false;
  const dimension = dim(OVERWORLD);
  const g = surfaceY(dimension, Math.floor(at.x), Math.floor(at.z));
  if (g === undefined) {
    // 読み込まれていない場所：予定だけ立てておき、近くに来たときに建てる
    saveWorld({ ...w, pillars: [...pillars, { x: Math.floor(at.x), z: Math.floor(at.z), built: false, broken: false }] });
    return true;
  }
  const plan = pillarPlan(at, Math.floor(at.x * 13 + at.z), { ground: g });
  const entry = { x: Math.floor(at.x), z: Math.floor(at.z), built: true, broken: false, core: plan.core, top: plan.top, entrance: plan.entrance };
  const rest = pillars.filter(p => !(p.x === entry.x && p.z === entry.z));
  saveWorld({ ...w, pillars: [...rest, entry] });
  titleAll('§4天柱が生えた', '§7地の底から空まで、黒い柱がそびえる', OVERWORLD, at, 400);
  soundAll('mob.warden.emerge', OVERWORLD, at, 300, { volume: 1, pitch: 0.6 });
  enqueue(OVERWORLD, plan.ops, {
    label: '天柱', front: false, protectCheck: false, retry: true,
    onDone: () => {
      regionEvent(OVERWORLD, at, { type: 'pillar_built' });
      chronicle('天柱が生えた', OVERWORLD, at);
      const guard = spawn(dimension, 'tengai:pillar_guardian', { x: plan.core.x + 2.5, y: plan.core.y, z: plan.core.z + 0.5 }, { event: elderEvent(getStory().cycle) });
      if (guard) guard.addTag('tengai_pillar_guard');
      for (const f of plan.floors) {
        if (Math.random() < 0.3) spawn(dimension, 'tengai:han_soldier', { x: at.x + 0.5, y: f.y0 + 1, z: at.z + 0.5 });
        // v1.0.0 天柱の中だけの異形
        if (Math.random() < 0.55) spawnCreature(dimension, { x: at.x + 1.5, y: f.y0 + 1, z: at.z - 1.5 }, pickCreature({ hab: 'p', rank: Math.random() < 0.7 ? 'z' : 'e' }));
      }
      const chapter = getStory().chapter ?? 0;
      spawnCreature(dimension, { x: plan.core.x - 2.5, y: plan.core.y, z: plan.core.z + 0.5 }, CREATURE_BY_ID[chapter >= 2 && Math.random() < 0.35 ? 'tenchuu_ou' : 'hashira_mon']);
    },
  });
  return true;
}

function onPillarCoreBroken(dimension, loc) {
  const w = getWorld();
  const pillars = (w.pillars ?? []).map(p => (p.core && p.core.x === loc.x && p.core.z === loc.z ? { ...p, broken: true } : p));
  const p = pillars.find(q => q.core && q.core.x === loc.x && q.core.z === loc.z);
  saveWorld({ ...w, pillars, pillarsBroken: (w.pillarsBroken ?? 0) + 1 });
  regionEvent(dimension.id, loc, { type: 'pillar_broken' });
  titleAll('§b天柱が崩れた', '§7この地域の反転が大きく戻った', dimension.id, loc, 400);
  soundAll('random.explode', dimension.id, loc, 300, { volume: 1, pitch: 0.4 });
  chronicle('天柱が崩された', dimension.id, loc);
  if (!p) return;
  tellAll('§b崩れた天柱の跡は聖域になった。§7まわり 40 ブロックは、もう天蓋の破壊を受けない。', dimension.id);
  // 上から順に崩していく（一度に消すと重いので、仕事の列に入れる）
  const ops = [];
  for (let y = p.top + 2; y >= -59; y -= 16) {
    ops.push({ k: 'box', from: { x: p.x - 6, y: Math.max(-59, y - 15), z: p.z - 6 }, to: { x: p.x + 6, y, z: p.z + 6 }, b: 'air' });
  }
  enqueue(dimension.id, ops, { label: '崩れる天柱', protectCheck: false });
}

function buildPlannedPillars() {
  const w = getWorld();
  for (const p of w.pillars ?? []) {
    if (p.built || p.broken) continue;
    if (storyPlayers(OVERWORLD).some(q => dist2(q.location, p) < 120 * 120)) {
      raisePillar(p);
      return;
    }
  }
}

// 反転軍が強い地域では、楔が砕けていなくても天柱が生えることがある
function maybeRegionalPillar() {
  const story = getStory();
  if (!story.started || story.chapter < 1) return;
  for (const p of storyPlayers(OVERWORLD)) {
    const { region } = regionAt(OVERWORLD, p.location.x, p.location.z);
    if (hasFlag(region, FLAG.PILLAR) || shares(region).han < 0.6) continue;
    if (Math.random() < 0.25) {
      const a = Math.random() * Math.PI * 2;
      raisePillar({ x: p.location.x + Math.cos(a) * 70, z: p.location.z + Math.sin(a) * 70 });
      return;
    }
  }
}

// ---- 修理（楔打ちの槌） ------------------------------------------------

const repairCooldown = new Map();
function onInteract({ block, itemStack, player }) {
  if (block?.typeId !== 'tengai:kusabi' || itemStack?.typeId !== 'tengai:kusabi_hammer') return;
  const now = system.currentTick;
  if ((repairCooldown.get(player.id) ?? 0) > now) return;
  repairCooldown.set(player.id, now + 100);
  const found = nearestKusabi(player.dimension.id, block.location, k => k.state === 'intact');
  if (!found || found.dist > 4) return;
  const k = found.kusabi;
  const hp = Math.min(100, k.hp + 20);
  updateKusabi(k.id, { hp });
  player.sendMessage(`§b楔「${k.name}」を打ち直した。§7（力 ${hp}/100）`);
  try {
    player.dimension.spawnParticle('minecraft:totem_particle', { x: block.x + 0.5, y: block.y + 1, z: block.z + 0.5 });
    player.playSound('random.anvil_use', { volume: 0.7 });
  } catch { /* 演出 */ }
}

function tick() {
  const story = getStory();
  if (!story.started) return;
  const t = timeOfDay();
  const day = dayNum();
  if (t >= 13000 && t < 13400 && lastNight !== day) {
    lastNight = day;
    nightStart();
  }
  const w = getWorld();
  if (w.siegeTarget >= 0) {
    if (t >= 23000 || t < 12000) dawn();
    else siegeTick();
  }
}

export function kusabiSummary() {
  const w = getWorld();
  return { intact: intactKusabi(w), broken: brokenKusabi(w), total: w.kusabi.length, pillars: (w.pillars ?? []).filter(p => !p.broken).length };
}

export function initKusabi() {
  system.runInterval(tick, 200);
  system.runInterval(buildNear, 100);
  system.runInterval(buildPlannedPillars, 400);
  system.runInterval(maybeRegionalPillar, 20 * 180);
  world.afterEvents.playerInteractWithBlock.subscribe(ev => {
    try { onInteract(ev); } catch { /* 次の回 */ }
  });
  world.afterEvents.playerBreakBlock.subscribe(({ brokenBlockPermutation, block, dimension, player }) => {
    try {
      if (brokenBlockPermutation.type.id === 'tengai:pillar_core') onPillarCoreBroken(dimension, block.location);
      if (brokenBlockPermutation.type.id === 'tengai:kusabi') {
        // 楔は守るもの。壊せないが、念のため戻す
        system.run(() => { try { block.setType('tengai:kusabi'); } catch { /* 戻せない */ } });
        player.sendMessage('§7楔は、人の手では壊せない。');
      }
    } catch { /* 次の回 */ }
  });
}
