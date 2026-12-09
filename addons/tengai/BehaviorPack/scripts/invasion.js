// 大侵攻（v1.0.0。ゲームへのつなぎ）。中身の数は core/invasion_core.js。
// 夜になると、間隔の来た日は 1 人のプレイヤーのそばへ軍勢が何波も押し寄せる。最後の波には大侵攻の将（異形）が混じる。
// 結界石・楔・天鎮めの灯の守りの中でも敵は来る（地形は壊れないが、戦いは避けられない）。
import { system, world } from '@minecraft/server';
import { invasionDue, invasionPlan } from './core/invasion_core.js';
import { getStory } from './store.js';
import { OVERWORLD, findSpot, soundAll, storyPlayers, tellAll, titleAll } from './common.js';
import { regionAt } from './world_change.js';
import { spawnInvaders } from './spawner.js';
import { invasionCaptain, spawnCreature } from './creature_ai.js';
import { chronicle } from './chronicle.js';
import { quirkCaptains, quirkInvasionStretch, quirkOf } from './core/merit.js';

const LAST_KEY = 'tengai:invasion_day';
let running = false;

function lastDay() { try { return Number(world.getDynamicProperty(LAST_KEY) ?? -99); } catch { return -99; } }
function storyDay() { try { return world.getDay(); } catch { return 0; } }

function wave(target, plan, i, captains) {
  const players = storyPlayers(OVERWORLD);
  const p = players.find(q => q.id === target) ?? players[0];
  if (!p) { running = false; return; }
  const dimension = p.dimension;
  const spot = findSpot(dimension, p.location, 20, 36, 8);
  if (spot) {
    const { region } = regionAt(OVERWORLD, spot.x, spot.z);
    spawnInvaders(dimension, spot, region, { size: plan.size });
    soundAll('raid.horn', OVERWORLD, spot, 200, { volume: 1, pitch: 0.8 });
    if (i === plan.waves - 1) {
      const chapter = getStory().chapter ?? 1;
      for (let k = 0; k < captains; k++) {
        const c = invasionCaptain(chapter);
        const e = spawnCreature(dimension, { x: spot.x + k * 3, y: spot.y + 0.5, z: spot.z }, c);
        if (e && c) tellAll(`§4大侵攻の将「${c.name}」が現れた。`, OVERWORLD);
      }
    } else {
      try { p.onScreenDisplay.setActionBar(`§c大侵攻 ― 第 ${i + 1} 波（全 ${plan.waves} 波）`); } catch { /* 表示できない */ }
    }
  }
  if (i + 1 < plan.waves) system.runTimeout(() => wave(target, plan, i + 1, captains), plan.gap);
  else running = false;
}

function check() {
  const story = getStory();
  if (!story.started || running) return;
  let t = 0;
  try { t = world.getTimeOfDay(); } catch { return; }
  if (t < 13000 || t > 14500) return;
  const day = storyDay();
  const quirk = quirkOf(story.cycle ?? 1);
  if (!invasionDue({ day, lastDay: lastDay(), chapter: story.chapter ?? 0, stretch: quirkInvasionStretch(quirk) })) return;
  const players = storyPlayers(OVERWORLD);
  if (!players.length) return;
  const p = players[Math.floor(Math.random() * players.length)];
  try { world.setDynamicProperty(LAST_KEY, day); } catch { /* 記録できない */ }
  const plan = invasionPlan({ chapter: story.chapter, cycle: story.cycle ?? 1, players: players.length });
  running = true;
  titleAll('§4大侵攻', `§7${plan.waves} 波の軍勢が、${p.name} のもとへ押し寄せる`, OVERWORLD);
  chronicle(`大侵攻が ${p.name} のもとへ来た`, OVERWORLD, p.location);
  system.runTimeout(() => wave(p.id, plan, 0, plan.captains * quirkCaptains(quirk)), 20 * 15);
}

export function initInvasion() {
  system.runInterval(() => { try { check(); } catch { running = false; } }, 20 * 10);
}
