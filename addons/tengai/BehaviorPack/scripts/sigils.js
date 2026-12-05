// 印（スキル）の実行（M8）：印のアイテムを使うと覚え、攻撃・被弾・着地のときに効果が出る。
import { system, world } from '@minecraft/server';
import { LOADOUT_KEY, SIGILS, attackEffects, dodgeChance, learnSigil, normalizeLoadout, quakeOnLanding, toggleSigil } from './core/skills.js';
import { getStory } from './store.js';
import { familyOf, hostileTo } from './common.js';
import { dropMeteor } from './island.js';

const ITEM_TO_SIGIL = Object.freeze(Object.fromEntries(Object.entries(SIGILS).map(([id, s]) => [s.item, id])));
const cache = new Map();

export function getLoadout(player) {
  const cycle = getStory().cycle;
  if (cache.has(player.id)) return cache.get(player.id);
  let raw;
  try { raw = JSON.parse(String(player.getDynamicProperty(LOADOUT_KEY) ?? '{}')); } catch { raw = {}; }
  const l = normalizeLoadout(raw, cycle);
  cache.set(player.id, l);
  return l;
}

function saveLoadout(player, l) {
  cache.set(player.id, l);
  try { player.setDynamicProperty(LOADOUT_KEY, JSON.stringify(l)); } catch { /* 保存できない */ }
}

export function toggle(player, id) {
  const l = toggleSigil(getLoadout(player), id, getStory().cycle);
  saveLoadout(player, l);
  return l;
}

// 印のアイテムを使った（main.js の tengai:use から呼ぶ）。使ったら true
export function useSigilItem(player, itemStack) {
  const id = ITEM_TO_SIGIL[itemStack?.typeId];
  if (!id) return false;
  const res = learnSigil(getLoadout(player), id, getStory().cycle);
  if (!res.changed) {
    player.sendMessage(`§7「${SIGILS[id].name}」はもう最大の段階です。`);
    return false;
  }
  saveLoadout(player, res.loadout);
  consumeOne(player, itemStack.typeId);
  player.sendMessage(`§d「${SIGILS[id].name}」を${res.level === 1 ? '覚えた' : `第${res.level}段階にした`}。§7${SIGILS[id].text}`);
  try { player.playSound('random.levelup', { volume: 0.7, pitch: 1.2 }); } catch { /* 音なし */ }
  return true;
}

function consumeOne(player, typeId) {
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    const slot = player.selectedSlotIndex;
    const it = inv?.getItem(slot);
    if (!it || it.typeId !== typeId) return;
    if (it.amount > 1) { it.amount -= 1; inv.setItem(slot, it); } else inv.setItem(slot, undefined);
  } catch { /* 減らせない */ }
}

// ---- 攻撃・被弾 --------------------------------------------------------

const busy = new Set(); // 印の追加ダメージで、もう一度この処理が走らないように

function onHurt({ hurtEntity, damageSource, damage }) {
  const attacker = damageSource?.damagingEntity;
  if (attacker?.typeId === 'minecraft:player' && !busy.has(hurtEntity.id)) onPlayerAttack(attacker, hurtEntity, damage);
  if (hurtEntity.typeId === 'minecraft:player' && attacker && attacker.typeId !== 'minecraft:player') onPlayerHurt(hurtEntity, attacker, damage);
}

function onPlayerAttack(player, target, damage) {
  const l = getLoadout(player);
  if (!l.equipped.length) return;
  const fam = familyOf(target);
  let falling = false;
  try { falling = player.isFalling; } catch { /* 立っている */ }
  const fx = attackEffects(l, { family: fam, falling });
  try {
    const extra = fx.fixed + damage * (fx.mult - 1);
    if (extra > 0) {
      const hp = target.getComponent('minecraft:health');
      if (hp) hp.setCurrentValue(Math.max(0, hp.currentValue - extra)); // 防具を無視する固定ダメージ
      if (hp && hp.currentValue <= 0) {
        busy.add(target.id);
        try { target.applyDamage(1, { cause: 'entityAttack', damagingEntity: player }); } finally { busy.delete(target.id); }
      }
    }
    if (fx.burn) target.setOnFire(fx.burn, true);
    if (fx.pull) {
      for (const v of target.dimension.getEntities({ location: target.location, maxDistance: fx.pull })) {
        if (v.id === target.id || !hostileTo(v)) continue;
        const dx = target.location.x - v.location.x, dz = target.location.z - v.location.z;
        const len = Math.max(1, Math.hypot(dx, dz));
        v.applyKnockback({ x: (dx / len) * 0.6, z: (dz / len) * 0.6 }, 0.1);
      }
    }
    if (fx.meteor) {
      const at = target.location;
      dropMeteor(target.dimension.id, { x: at.x, y: Math.floor(at.y) - 1, z: at.z }, { size: 1, radius: 1, damage: fx.meteor });
    }
  } catch { /* 効果が出せなくても戦いは続く */ }
}

function onPlayerHurt(player, attacker, damage) {
  const chance = dodgeChance(getLoadout(player));
  if (!chance || Math.random() > chance) return;
  try {
    // 相手の背後へ跳び、受けた分を戻す
    const v = attacker.getViewDirection();
    const at = attacker.location;
    player.teleport({ x: at.x - v.x * 2, y: at.y, z: at.z - v.z * 2 }, { facingLocation: at });
    const hp = player.getComponent('minecraft:health');
    if (hp) hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + damage));
    player.dimension.spawnParticle('minecraft:dragon_destroy_block', player.location);
  } catch { /* 跳べない */ }
}

// ---- 着地の地割れ ------------------------------------------------------

const fallTop = new Map();
function watchFalls() {
  for (const p of world.getAllPlayers()) {
    try {
      if (p.isFalling) {
        const top = fallTop.get(p.id);
        if (top === undefined || p.location.y > top) fallTop.set(p.id, p.location.y);
        continue;
      }
      const top = fallTop.get(p.id);
      if (top === undefined) continue;
      fallTop.delete(p.id);
      if (!p.isOnGround) continue;
      const q = quakeOnLanding(getLoadout(p), top - p.location.y);
      if (!q) continue;
      p.dimension.spawnParticle('minecraft:smash_ground_particle_center', p.location);
      p.playSound('random.explode', { volume: 0.5, pitch: 0.6 });
      for (const v of p.dimension.getEntities({ location: p.location, maxDistance: q.radius })) {
        if (!hostileTo(v)) continue;
        v.applyDamage(q.damage, { cause: 'entityAttack', damagingEntity: p });
        v.applyKnockback({ x: 0, z: 0 }, 0.7);
      }
    } catch { /* 次の回 */ }
  }
}

export function loadoutText(player) {
  const l = getLoadout(player);
  const owned = Object.keys(l.owned);
  if (!owned.length) return '印をまだ持っていない。天喰いの部位や天鉱から、作業台で印を作ろう。';
  return owned.map(id => `${l.equipped.includes(id) ? '§a●' : '§7○'} ${SIGILS[id].name}（第${l.owned[id]}段階）§r`).join('\n');
}

export function initSigils() {
  world.afterEvents.entityHurt.subscribe(ev => {
    try { onHurt(ev); } catch { /* 次の回 */ }
  });
  system.runInterval(watchFalls, 2);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => { cache.delete(playerId); fallTop.delete(playerId); });
}
