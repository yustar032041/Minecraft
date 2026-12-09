// 戦功と位・寝返り・周期の癖（v1.1.0）。決まりごとは core/merit.js。
//   戦功 … 天蓋の敵（異形・図鑑の敵）を倒すと入る。配下が倒した分は持ち主に半分
//   位   … 戦功で上がる。上がると褒美（寝返りの白旗・大結界の柱・天守の要石など）と、八界風記にも見える印（タグ tengai_rank_<n>）
//   年代記 … 大きな出来事（楔を守り抜いた・天柱を崩した…）の近く（128 ブロック）にいた人に、戦功と品
//   寝返りの白旗 … 弱った（体力 3 割以下か崩れている）反天の手練れ・将に使うと、配下になる。連れて歩ける数は総位で決まる
//   周期の癖 … 第 2 周期から、周期ごとに 1 つ（紅い月・群れ・将・凪・星降り・鉄）
import { ItemStack, system, world } from '@minecraft/server';
import {
  HAKKAI_TAG, MERIT_KEY, MERIT_RANKS, QUIRKS, RANK_TAG, allyCap, canYield, chronicleReward, combinedRank, killMerit, meritRank,
  meritToNext, quirkOf, rankName, tagRank,
} from './core/merit.js';
import { rankOf as speciesRankOf } from './monsters.js';
import { OWNER_PROP, creatureRankOf, creatureState, releaseCreature, turnCreature, turnedAllies } from './creature_ai.js';
import { armorCount } from './arms.js';
import { chronicle, onChronicle } from './chronicle.js';
import { getStory } from './store.js';
import { dim, tellAll } from './common.js';
import { creatureOfEntity, GROUP_MATERIAL } from './core/creatures.js';
import { quirkDropBonus } from './core/merit.js';

export const FLAG_ITEM = 'tengai:white_flag';
const QUIRK_TOLD = 'tengai:quirk_told';
const lastHit = new Map(); // entity.id -> { pid, rank, t }

function valid(e) { try { return !!e && e.isValid; } catch { return false; } }
const isPlayer = e => { try { return e?.typeId === 'minecraft:player'; } catch { return false; } };

// ---- 戦功 ------------------------------------------------------------------------
export function meritOf(p) { try { return Number(p.getDynamicProperty(MERIT_KEY)) || 0; } catch { return 0; } }
export function rankOfPlayer(p) { return meritRank(meritOf(p)); }
export function hakkaiRankOf(p) { try { return tagRank(p.getTags(), HAKKAI_TAG); } catch { return -1; } }
export function combinedOf(p) { return combinedRank(rankOfPlayer(p), hakkaiRankOf(p)); }
export function allyCapOf(p) { return allyCap(combinedOf(p), armorCount(p) >= 4); }

function give(p, id, n) {
  try {
    const inv = p.getComponent('minecraft:inventory')?.container;
    let left = n;
    while (left > 0) {
      const it = new ItemStack(id, Math.min(64, left));
      left -= it.amount;
      const rest = inv?.addItem(it);
      if (rest) p.dimension.spawnItem(rest, p.location);
    }
  } catch { /* そのアイテムがない */ }
}

function setRankTag(p, r) {
  try {
    for (const t of p.getTags()) if (t.startsWith(RANK_TAG) && t !== `${RANK_TAG}${r}`) p.removeTag(t);
    if (r >= 0) p.addTag(`${RANK_TAG}${r}`);
  } catch { /* 付けられない */ }
}

export function addMerit(p, amount, why) {
  if (!valid(p) || !(amount > 0)) return;
  const before = meritOf(p);
  const after = before + Math.round(amount);
  try { p.setDynamicProperty(MERIT_KEY, after); } catch { return; }
  const r0 = meritRank(before), r1 = meritRank(after);
  if (why) try { p.onScreenDisplay.setActionBar(`§6戦功 +${Math.round(amount)}§7（${why}）　計 ${after}${meritToNext(after) ? `・次の位まで ${meritToNext(after)}` : ''}`); } catch { /* 表示できない */ }
  if (r1 <= r0) return;
  setRankTag(p, r1);
  for (let r = r0 + 1; r <= r1; r++) {
    const [, name, rewards] = MERIT_RANKS[r];
    for (const [id, n] of rewards) give(p, id, n);
    try {
      p.onScreenDisplay.setTitle(`§6${name}`, { subtitle: '§7位が上がった ― 褒美を受け取った', fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
      p.dimension.playSound('random.levelup', p.location, { pitch: 0.7 });
      p.dimension.playSound('raid.horn', p.location, { volume: 0.4, pitch: 1.4 });
    } catch { /* 表示できない */ }
    tellAll(`§6${p.name} が「${name}」になった。`);
  }
}

// 倒した相手の格。図鑑の敵は monsters.js の記録が死ぬと消えるので、当てたときに覚えておく
function rankFor(e) {
  try { return speciesRankOf(e.id) ?? creatureRankOf(e.typeId); } catch { return undefined; }
}
function onHurt({ hurtEntity, damageSource }) {
  let src = damageSource?.damagingEntity;
  if (!src || !valid(hurtEntity) || isPlayer(hurtEntity)) return;
  let pid;
  if (isPlayer(src)) pid = src.id;
  else { try { const o = src.getDynamicProperty(OWNER_PROP); if (typeof o === 'string') pid = `ally:${o}`; } catch { /* 配下でない */ } }
  if (!pid) return;
  let turned = false;
  try { turned = hurtEntity.hasTag('tengai_turned'); } catch { turned = false; }
  if (turned) return;
  const rank = rankFor(hurtEntity);
  if (!rank) return;
  lastHit.set(hurtEntity.id, { pid, rank, t: system.currentTick });
}
function onDie({ deadEntity }) {
  const h = lastHit.get(deadEntity?.id);
  if (!h) return;
  lastHit.delete(deadEntity.id);
  if (system.currentTick - h.t > 200) return;
  const ally = h.pid.startsWith('ally:');
  const p = world.getEntity(ally ? h.pid.slice(5) : h.pid);
  if (!valid(p)) return;
  const quirk = quirkOf(getStory().cycle ?? 1);
  // 紅い月：手練れ以上の異形は、素材を落としやすい
  const c = creatureOfEntity(deadEntity.typeId);
  if (c && h.rank !== 'z' && Math.random() < quirkDropBonus(quirk)) {
    const mat = GROUP_MATERIAL[c.group];
    if (mat) try { deadEntity.dimension.spawnItem(new ItemStack(`tengai:${mat}`, 1), deadEntity.location); } catch { /* 落とせない */ }
  }
  const m = killMerit(h.rank, quirk) * (ally ? 0.5 : 1);
  if (m >= 1) addMerit(p, m, ally ? '配下の手柄' : ({ z: '雑兵', e: '手練れ', c: '将', d: '災厄' })[h.rank]);
}

// ---- 年代記の褒美 ------------------------------------------------------------------
function onEvent(what, dimId, loc) {
  const r = chronicleReward(what);
  if (!r) return;
  system.run(() => {
    for (const p of world.getAllPlayers()) {
      if (dimId && loc) {
        if (p.dimension.id !== dimId) continue;
        if ((p.location.x - loc.x) ** 2 + (p.location.z - loc.z) ** 2 > 128 * 128) continue;
      }
      for (const [id, n] of r.items) give(p, id, n);
      addMerit(p, r.merit, `年代記：${r.label}`);
      try { p.sendMessage(`§6年代記の褒美§7：${r.label}（戦功 +${r.merit}${r.items.length ? '・品を受け取った' : ''}）`); } catch { /* なし */ }
    }
  });
}

// ---- 寝返りの白旗 ------------------------------------------------------------------
const WHY = Object.freeze({
  none: 'もう寝返っている',
  never: '雑兵・災厄・喰いの異形は寝返らない（反天の手練れと将だけ）',
  strong: 'まだ弱っていない（体力を 3 割まで削るか、崩してから）',
  full: '配下がいっぱい（位を上げるか、大鎧を 4 つそろえると増える。天蓋の書の「戦功と位」で手放せる）',
});
function useFlag(player, target) {
  const s = creatureState(target);
  if (!s) { try { player.onScreenDisplay.setActionBar('§7寝返りの白旗：異形にだけ使える'); } catch { /* なし */ } return; }
  const quirk = quirkOf(getStory().cycle ?? 1);
  const res = canYield({
    c: s.c, hpRatio: s.hpRatio, staggered: s.staggered, turned: s.turned,
    combined: combinedOf(player), allies: turnedAllies(player).length, cap: allyCapOf(player), quirk,
  });
  if (!res.ok) {
    const why = res.why === 'rank' ? `位が足りない（総位 ${res.need} が要る。いま ${combinedOf(player)}）` : WHY[res.why];
    try { player.onScreenDisplay.setActionBar(`§c寝返らない§7：${why}`); player.dimension.playSound('note.bass', player.location); } catch { /* なし */ }
    return;
  }
  if (!turnCreature(target, player)) return;
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    const it = inv?.getItem(player.selectedSlotIndex);
    if (it?.typeId === FLAG_ITEM) { if (it.amount > 1) { it.amount -= 1; inv.setItem(player.selectedSlotIndex, it); } else inv.setItem(player.selectedSlotIndex, undefined); }
  } catch { /* 減らせない */ }
  try {
    const at = target.location;
    target.dimension.spawnParticle('minecraft:totem_particle', { x: at.x, y: at.y + 1, z: at.z });
    target.dimension.playSound('random.totem', at, { volume: 0.7, pitch: 1.3 });
    player.onScreenDisplay.setTitle('§a寝返った', { subtitle: `§7${s.c.name}が配下になった（${turnedAllies(player).length}／${allyCapOf(player)}）`, fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 15 });
  } catch { /* なし */ }
  if (s.c.rank === 'c') chronicle(`将「${s.c.name}」が ${player.name} に寝返った`, target.dimension.id, target.location);
}

// ---- 周期の癖 ----------------------------------------------------------------------
export function quirkText() {
  const q = quirkOf(getStory().cycle ?? 1);
  return q ? `§d周期の癖：${QUIRKS[q].name}§r ― ${QUIRKS[q].text}` : '§7周期の癖：なし（第 2 周期から）';
}
function tellQuirk() {
  const story = getStory();
  if (!story.started) return;
  const cyc = story.cycle ?? 1;
  let told;
  try { told = world.getDynamicProperty(QUIRK_TOLD); } catch { told = undefined; }
  if (told === cyc) return;
  try { world.setDynamicProperty(QUIRK_TOLD, cyc); } catch { return; }
  const q = quirkOf(cyc);
  if (q) tellAll(`§d第 ${cyc} 周期の癖「${QUIRKS[q].name}」§7 ― ${QUIRKS[q].text}`);
}
// 星降り：夜、ときどき星のかけらが近くに降ってくる
function starfall() {
  if (quirkOf(getStory().cycle ?? 1) !== 'starfall') return;
  let t = 0;
  try { t = world.getTimeOfDay(); } catch { return; }
  if (t < 13000 || t > 23000) return;
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== 'minecraft:overworld' || Math.random() > 0.3) continue;
    const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 16;
    const x = p.location.x + Math.cos(a) * r, z = p.location.z + Math.sin(a) * r;
    const d = dim(p.dimension.id);
    let y = p.location.y;
    try { y = (d.getTopmostBlock({ x, z })?.location.y ?? y) + 1; } catch { /* なし */ }
    for (let k = 0; k < 10; k++) system.runTimeout(() => { try { d.spawnParticle('minecraft:endrod', { x, y: y + 20 - k * 2, z }); } catch { /* なし */ } }, k);
    system.runTimeout(() => {
      try { d.spawnItem(new ItemStack('tengai:star_fragment', 1), { x, y, z }); d.playSound('random.explode', { x, y, z }, { volume: 0.4, pitch: 1.8 }); } catch { /* なし */ }
    }, 11);
  }
}

// ---- 天蓋の書に出す ----------------------------------------------------------------
export function meritText(p) {
  const m = meritOf(p), r = rankOfPlayer(p), hr = hakkaiRankOf(p);
  const allies = turnedAllies(p);
  const rows = MERIT_RANKS.map(([need, name], i) => `${i <= r ? '§a' : '§7'}${need} ${name}`).join('\n');
  return [
    `戦功 §6${m}§r ／ 位 §6${rankName(r)}§r${meritToNext(m) ? `（次まで ${meritToNext(m)}）` : ''}`,
    `八界風記の探検家の位：${hr >= 0 ? `${hr + 1} 段` : 'なし（八界風記が入っていれば数える）'}`,
    `総位 ${combinedOf(p)} ／ 配下 ${allies.length}／${allyCapOf(p)}`,
    quirkText(),
    '',
    '倒すと戦功：雑兵 1・手練れ 3・将 15・災厄 50。年代記に残る出来事の近くにいると褒美。',
    '寝返りの白旗：体力 3 割以下か崩れた反天の手練れ（総位 1）・将（総位 3）に使う。',
    '',
    rows,
  ].join('\n');
}
export { releaseCreature };

export function initRanks() {
  world.afterEvents.entityHurt.subscribe(ev => { try { onHurt(ev); } catch { /* 次の回 */ } });
  world.afterEvents.entityDie.subscribe(ev => { try { onDie(ev); } catch { /* 次の回 */ } });
  onChronicle(onEvent);
  try {
    world.beforeEvents.playerInteractWithEntity.subscribe(ev => {
      if (ev.itemStack?.typeId !== FLAG_ITEM) return;
      ev.cancel = true;
      const { player, target } = ev;
      system.run(() => { try { useFlag(player, target); } catch { /* 次の回 */ } });
    });
  } catch { /* 古い版 */ }
  world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => { if (initialSpawn) setRankTag(player, rankOfPlayer(player)); });
  system.runInterval(() => {
    const t = system.currentTick;
    for (const [id, h] of lastHit) if (t - h.t > 400) lastHit.delete(id);
    try { tellQuirk(); } catch { /* 次の回 */ }
  }, 200);
  system.runInterval(() => { try { starfall(); } catch { /* 次の回 */ } }, 2400);
}
