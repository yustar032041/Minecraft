// 逆さ城（M7）：第三章でエンドに現れる裏界の中心。原初の楔の祠から天鎖の橋でつながる。
// 玉座に近づくと城の主「裏天王」が現れ、倒すと結末へ進む。
import { system, world } from '@minecraft/server';
import { castlePlan } from './core/structures_core.js';
import { getSettings, getStory, getWorld, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import { THE_END, dim, dist2, soundAll, spawn, storyPlayers, tellAll, titleAll } from './common.js';
import { elderEvent } from './spawner.js';
import { chronicle } from './chronicle.js';

const CENTER = Object.freeze({ x: 0, y: 92, z: 170 });
const RADIUS = Object.freeze({ standard: 26, large: 34, max: 42 });
let building = false;
let onFinal;

export function setFinalHandler(fn) {
  onFinal = fn;
}

export function castleInfo() {
  const c = getWorld().castle;
  if (!c) return getStory().chapter >= 3 ? 'エンドに現れている（まだ誰も見ていない）' : '第三章でエンドに現れる';
  return c.built ? `エンドの (${c.x}, ${c.y}, ${c.z})${getWorld().finalDone ? '　主は倒れた' : ''}` : '形になりつつある';
}

function buildCastle() {
  const story = getStory();
  const w = getWorld();
  if (story.chapter < 3 || building || w.castle?.built) return;
  const players = storyPlayers(THE_END);
  if (!players.length) return;
  const R = RADIUS[getSettings().scale] ?? 34;
  const endKusabi = w.kusabi.find(k => k.dim === 'e');
  const bridgeFrom = endKusabi ? { x: endKusabi.x, z: endKusabi.z + 6 } : { x: 0, z: 40 };
  const plan = castlePlan(CENTER, R, story.cycle * 31, bridgeFrom);
  building = true;
  saveWorld({ ...w, castle: { ...CENTER, built: false, throne: plan.throne } });
  titleAll('§5逆さ城が現れた', '§7天鎖の橋を渡り、玉座へ', THE_END);
  soundAll('mob.enderdragon.growl', THE_END, undefined, 99999, { volume: 1, pitch: 0.4 });
  enqueue(THE_END, plan.ops, {
    label: '逆さ城', protectCheck: false, retry: true, front: true,
    onDone: () => {
      building = false;
      const cur = getWorld();
      saveWorld({ ...cur, castle: { ...CENTER, built: true, throne: plan.throne } });
      chronicle('逆さ城がエンドに現れた', THE_END, CENTER);
      // 城の守り
      const d = dim(THE_END);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        spawn(d, i % 2 ? 'tengai:han_caster' : 'tengai:han_soldier', { x: CENTER.x + Math.cos(a) * R * 0.6, y: CENTER.y + 1, z: CENTER.z + Math.sin(a) * R * 0.6 }, { event: elderEvent(getStory().cycle) });
      }
    },
  });
}

function bossCheck() {
  const w = getWorld();
  if (!w.castle?.built || w.finalDone) return;
  const t = w.castle.throne;
  const near = storyPlayers(THE_END).some(p => dist2(p.location, t) < 36 * 36 && Math.abs(p.location.y - t.y) < 20);
  if (!near) return;
  const d = dim(THE_END);
  try {
    if (d.getEntities({ type: 'tengai:ura_tenno' }).length) return;
  } catch {
    return;
  }
  const boss = spawn(d, 'tengai:ura_tenno', { x: t.x + 0.5, y: t.y + 1, z: t.z + 0.5 }, { event: elderEvent(getStory().cycle) });
  if (boss) {
    titleAll('§4裏天王', '§7逆さ城の主が、玉座から立ち上がる', THE_END);
    tellAll('§8「よく来た。ここは、おまえたちが負けた未来だ」');
  }
}

function onBossDie({ deadEntity }) {
  let loc;
  try { loc = deadEntity.location; } catch { return; }
  const w = getWorld();
  if (w.finalDone) return;
  saveWorld({ ...w, finalDone: true });
  chronicle('逆さ城の主「裏天王」が倒された', THE_END, loc);
  system.runTimeout(() => onFinal?.('castle'), 60);
}

export function initCastle() {
  system.runInterval(buildCastle, 100);
  system.runInterval(bossCheck, 40);
  world.afterEvents.entityDie.subscribe(onBossDie, { entityTypes: ['tengai:ura_tenno'] });
}
