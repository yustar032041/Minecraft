// ネザーとエンドの世界変動（M7 の残り）。
// ・ゲート侵攻：プレイヤーが通ったネザーゲートを覚えておき、夜にそこから反転軍が出てくる
// ・ピグリンの傭兵：ネザーに現れる中立の傭兵。金で雇える。放っておくと、反転軍が強い地域では反転軍に付く
// ・凍獄：反転軍が強いネザーの地域は、溶岩が青い氷に、炎が魂の火に裏返る
// ・地上のネザー化：天喰いが強い地域では、地上のゲートのまわりからネザーラックと溶岩が広がる
// ・地上のエンド化：天喰いに荒らされきった地域には、エンドストーンと奈落の穴が広がる
import { system, world } from '@minecraft/server';
import { planTransform } from './core/destruction_core.js';
import { FLAG, dominant, hasFlag, shares } from './core/regions.js';
import { getStory, getWorld, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import { NETHER, OVERWORLD, currentDay, dim, dist2, findSpot, isNight, spawn, storyPlayers, tellAll } from './common.js';
import { regionAt, setRegionFlag } from './world_change.js';
import { spawnInvaders } from './spawner.js';
import { chronicle } from './chronicle.js';

const MAX_PORTALS = 16;
const MERC_CAP = 4;
let lastGateNight = -1;
const mercBorn = new Map(); // entity.id -> 出てきたティック

// ---- ゲート ----------------------------------------------------------

export function portals() {
  return getWorld().portals ?? [];
}

export function rememberPortal(dimId, loc) {
  const d = dimId === NETHER ? 'n' : dimId === OVERWORLD ? 'o' : undefined;
  if (!d || !loc) return;
  const p = { d, x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
  const w = getWorld();
  const list = (w.portals ?? []).filter(q => !(q.d === p.d && Math.abs(q.x - p.x) < 8 && Math.abs(q.z - p.z) < 8));
  list.push(p);
  saveWorld({ ...w, portals: list.slice(-MAX_PORTALS) });
  if (d === 'o') setRegionFlag(OVERWORLD, p, FLAG.PORTAL);
}

function gateInvasion() {
  const story = getStory();
  if (!story.started || story.chapter < 1 || !isNight()) return;
  const day = currentDay();
  if (lastGateNight === day) return;
  const players = storyPlayers(OVERWORLD);
  const gates = portals().filter(p => p.d === 'o' && players.some(pl => dist2(pl.location, p) < 96 * 96));
  if (!gates.length) return;
  lastGateNight = day;
  const g = gates[Math.floor(Math.random() * gates.length)];
  const { region } = regionAt(OVERWORLD, g.x, g.z);
  if (Math.random() > 0.35 + shares(region).han * 0.5) return;
  const out = spawnInvaders(dim(OVERWORLD), { x: g.x + 0.5, y: g.y, z: g.z + 0.5 }, region, { size: 0.8 + shares(region).han });
  if (!out.length) return;
  for (const p of players) {
    if (dist2(p.location, g) < 96 * 96) p.sendMessage(`§cネザーゲートから反転軍が出てきた。§7（${g.x}, ${g.y}, ${g.z}）ゲートを壊すか、守りを固めよう。`);
  }
  try { dim(OVERWORLD).spawnParticle('minecraft:soul_particle', { x: g.x + 0.5, y: g.y + 1, z: g.z + 0.5 }); } catch { /* 演出 */ }
}

// ---- ピグリンの傭兵 --------------------------------------------------

function mercRound() {
  const story = getStory();
  if (!story.started || story.chapter < 1) return;
  const d = dim(NETHER);
  for (const p of storyPlayers(NETHER)) {
    try {
      const near = d.getEntities({ location: p.location, maxDistance: 48, type: 'tengai:piglin_merc' });
      if (near.length < MERC_CAP && Math.random() < 0.6) {
        const spot = findSpot(d, p.location, 12, 28, 6);
        if (spot) {
          const e = spawn(d, 'tengai:piglin_merc', spot);
          if (e) {
            mercBorn.set(e.id, system.currentTick);
            p.sendMessage('§6ピグリンの傭兵が現れた。§7金インゴットを渡すと雇える。放っておくと、強い勢力に付く。');
          }
        }
      }
      // 雇われていない傭兵は、反転軍が強い地域ではしばらくすると反転軍に付く
      const { region } = regionAt(NETHER, p.location.x, p.location.z);
      if (dominant(region) !== 'han') continue;
      for (const e of near) {
        const fam = e.getComponent('minecraft:type_family');
        if (!fam?.hasTypeFamily('tengai_neutral') || fam.hasTypeFamily('tengai_omote') || fam.hasTypeFamily('tengai_han')) continue;
        const born = mercBorn.get(e.id) ?? system.currentTick;
        if (!mercBorn.has(e.id)) mercBorn.set(e.id, born);
        if (system.currentTick - born < 20 * 120) continue;
        e.triggerEvent('tengai:turn_han');
        e.nameTag = '裏に付いたピグリン';
        p.sendMessage('§cピグリンの傭兵が反転軍に付いた。§7金を渡せば、また雇い直せる。');
        break;
      }
    } catch { /* 次の回 */ }
  }
  if (mercBorn.size > 200) mercBorn.clear();
}

// ---- 地形の裏返り ----------------------------------------------------

function worldShift() {
  const story = getStory();
  if (!story.started || story.chapter < 1) return;
  // ネザー：反転軍が強いと凍獄に裏返る
  for (const p of storyPlayers(NETHER)) {
    const { region } = regionAt(NETHER, p.location.x, p.location.z);
    if (dominant(region) !== 'han' || Math.random() > 0.6) continue;
    const spot = findSpot(dim(NETHER), p.location, 8, 30, 4);
    if (!spot) continue;
    enqueue(NETHER, planTransform({ x: spot.x, y: spot.y - 12, z: spot.z }, 9, 'freeze', system.currentTick, { depth: 30, chance: 0.6 }), { label: '凍獄', source: spot });
    p.sendMessage('§b溶岩が凍りつき、炎が青く冷えていく。§7（反転軍が強いネザーは凍獄に裏返る）');
  }
  // 地上：天喰いが強い地域のゲートのまわりからネザー化が広がる
  for (const g of portals().filter(q => q.d === 'o')) {
    if (!storyPlayers(OVERWORLD).some(pl => dist2(pl.location, g) < 128 * 128)) continue;
    const { region } = regionAt(OVERWORLD, g.x, g.z);
    if (dominant(region) !== 'kui') continue;
    const grown = (g.spread ?? 0) + 1;
    const r = Math.min(24, 4 + grown * 3);
    enqueue(OVERWORLD, planTransform({ x: g.x, y: g.y, z: g.z }, r, 'nether', grown, { depth: 3, chance: 0.5 }), { label: '地上のネザー化', source: g });
    const w = getWorld();
    saveWorld({ ...w, portals: (w.portals ?? []).map(q => (q === g || (q.d === g.d && q.x === g.x && q.z === g.z) ? { ...q, spread: grown } : q)) });
    setRegionFlag(OVERWORLD, g, FLAG.NETHERIZED);
    if (grown === 1) {
      tellAll('§6地上のネザーゲートのまわりから、ネザーが噴き出し始めた。', OVERWORLD);
      chronicle('ゲートのまわりからネザーが噴き出した', OVERWORLD, g);
    }
    break;
  }
  // 地上：荒らされきった天喰いの地域はエンド化する
  for (const p of storyPlayers(OVERWORLD)) {
    const { region } = regionAt(OVERWORLD, p.location.x, p.location.z);
    if (dominant(region) !== 'kui' || region.ruin < 60 || Math.random() > 0.4) continue;
    const spot = findSpot(dim(OVERWORLD), p.location, 16, 40, 4);
    if (!spot) continue;
    enqueue(OVERWORLD, planTransform(spot, 10, 'end', system.currentTick, { depth: 4, chance: 0.55 }), { label: '地上のエンド化', source: spot });
    if (!hasFlag(region, FLAG.ENDIZED)) {
      setRegionFlag(OVERWORLD, spot, FLAG.ENDIZED);
      chronicle('大地がエンドの石に変わり始めた', OVERWORLD, spot);
    }
    break;
  }
}

export function initNether() {
  world.afterEvents.playerDimensionChange.subscribe(({ fromDimension, fromLocation, toDimension, toLocation }) => {
    try {
      const pair = [fromDimension.id, toDimension.id];
      if (!pair.includes(NETHER) || !pair.includes(OVERWORLD)) return; // ネザーゲートだけ（エンドへの出入りは除く）
      rememberPortal(fromDimension.id, fromLocation);
      rememberPortal(toDimension.id, toLocation);
    } catch { /* 覚えられなくても遊べる */ }
  });
  system.runInterval(gateInvasion, 200);
  system.runInterval(mercRound, 20 * 45);
  system.runInterval(worldShift, 20 * 180);
}
