// 天蓋の武具の実行（v1.4.0）。数値と説明は core/arms.js。
// ・当てたとき（entityHurt）：天蓋の敵への上乗せ、武具ごとの性質
// ・使う（tengai:arm の onUse）：武具ごとの技。クールダウンはアイテムの上にも出る（minecraft:cooldown）
// 技の傷は cause 'magic' で与え、近接の性質がもう一度走らないようにする。
import { system, world } from '@minecraft/server';
import { ARMS, ARM_BY_ITEM, hitEffects, onLine, skillCooldownLeft, skillDamage, skillReady } from './core/arms.js';
import { hostileTo } from './common.js';
import { HIT_CAP } from './core/bestiary.js';
import { rankOf } from './monsters.js';

const cooldowns = new Map(); // player.id -> { key: tick }
const counts = new Map(); // player.id -> 当てた回数
const marks = new Map(); // entity.id -> 裏写しの印の期限（ティック）
const guards = new Map(); // player.id -> 甲羅構えの期限
const shellAt = new Map(); // player.id -> 甲羅の守りを最後に得たティック

const valid = e => { try { return !!e && e.isValid; } catch { return false; } };
function fx(dimension, id, loc) { try { dimension.spawnParticle(id, loc); } catch { /* 演出 */ } }
function snd(dimension, id, loc, pitch = 1, volume = 1) { try { dimension.playSound(id, loc, { pitch, volume }); } catch { /* 音なし */ } }
function effect(t, id, ticks, amp = 0) { try { t.addEffect(id, ticks, { amplifier: amp, showParticles: true }); } catch { /* 効かない */ } }
function hp(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }
function tickNow() { return system.currentTick; }

function heldArm(player) {
  try {
    const it = player.getComponent('minecraft:inventory')?.container?.getItem(player.selectedSlotIndex);
    const key = ARM_BY_ITEM[it?.typeId];
    return key ? { key, item: it } : undefined;
  } catch { return undefined; }
}

// 敵とみなすもの：天蓋の敵と、バニラ・八界風記の敵（monster の仲間）
export function isFoe(e) {
  try {
    if (!valid(e) || e.typeId === 'minecraft:player' || e.typeId === 'minecraft:item') return false;
    if (hostileTo(e)) return true;
    const f = e.getComponent('minecraft:type_family');
    return !!f && f.hasTypeFamily('monster');
  } catch { return false; }
}
function isBoss(e) {
  try { const r = rankOf(e.id); return r === 'c' || r === 'd'; } catch { return false; }
}
function foesNear(dimension, loc, r) {
  try { return dimension.getEntities({ location: loc, maxDistance: r, excludeTypes: ['minecraft:player', 'minecraft:item', 'minecraft:xp_orb'] }).filter(isFoe); } catch { return []; }
}

// 防具・無敵時間を通さない傷。倒しきる分は少し後に本当の傷として入れ、倒した手柄をプレイヤーに残す
export function trueHit(target, amount, player) {
  const h = hp(target);
  if (!h || !(amount > 0)) return;
  const cap = HIT_CAP[rankOf(target.id)];
  if (cap) amount = Math.min(amount, Math.max(20, h.effectiveMax * cap) * 0.5); // 将・災厄は一撃で消し飛ばない
  try {
    if (h.currentValue - amount > 1) { h.setCurrentValue(h.currentValue - amount); return; }
    h.setCurrentValue(1);
    system.runTimeout(() => {
      if (!valid(target)) return;
      try { target.applyDamage(Math.max(4, amount), { cause: 'magic', damagingEntity: player }); } catch { /* 当たらない */ }
    }, 10);
  } catch { /* 減らせない */ }
}
function skillHit(target, amount, player) {
  if (!valid(target) || !(amount > 0)) return;
  try {
    if (!target.applyDamage(amount, { cause: 'magic', damagingEntity: player })) trueHit(target, amount * 0.6, player);
  } catch { trueHit(target, amount, player); }
}

// ---- 当てたとき -------------------------------------------------------------
function onPlayerMelee(player, target, damage) {
  const arm = heldArm(player);
  if (!arm) return;
  const n = (counts.get(player.id) ?? 0) + 1;
  counts.set(player.id, n);
  let falling = false;
  try { falling = player.isFalling; } catch { /* 立っている */ }
  const foe = hostileTo(target);
  const res = hitEffects(arm.key, { damage, foe, boss: isBoss(target), falling, count: n });
  const dimension = target.dimension;
  if (res.extra >= 0.5) trueHit(target, res.extra, player);
  if (res.burn) { try { target.setOnFire(res.burn, true); } catch { /* 燃えない */ } }
  if (res.burn) for (const o of foesNear(dimension, target.location, 2.5)) { if (o.id !== target.id) try { o.setOnFire(3, true); } catch { /* 燃えない */ } }
  if (res.knockUp) { try { target.applyKnockback({ x: 0, z: 0 }, res.knockUp); } catch { /* 浮かない */ } }
  if (res.slow) effect(target, 'slowness', 60, res.slow);
  if (res.splash) {
    fx(dimension, 'minecraft:water_splash_particle_manual', target.location);
    for (const o of foesNear(dimension, target.location, 3)) if (o.id !== target.id) skillHit(o, res.splash, player);
  }
  if (res.bleed) for (let i = 1; i <= res.bleed; i++) system.runTimeout(() => { if (valid(target)) { trueHit(target, 2, player); fx(target.dimension, 'minecraft:critical_hit_emitter', target.location); } }, i * 20);
  if (res.shield && tickNow() - (shellAt.get(player.id) ?? -999) > 60) { shellAt.set(player.id, tickNow()); effect(player, 'absorption', 200, 1); }
  if (res.meteor) meteorAt(player, target.location, res.meteor, 2);
  if (res.mark) { marks.set(target.id, tickNow() + 200); fx(dimension, 'minecraft:villager_angry', { x: target.location.x, y: target.location.y + 2, z: target.location.z }); }
  if (n % 3 === 0 || n % 4 === 0) fx(dimension, 'minecraft:critical_hit_emitter', target.location);
  // v1.5.0 ふつうの一撃にも武具の色の斬撃の弧と、重さに合った振りをつける
  const st = ARM_STYLE[arm.key];
  if (st) {
    slashArc(player, st.trail, { radius: 1.9, span: st.heavy ? 70 : 120, height: st.heavy ? 1.8 : 1.1, tilt: st.heavy ? -1.2 : (n % 2 ? 0.5 : -0.5), steps: 7, ticks: 2 });
    if (n % 3 === 0) motion(player, st.heavy ? 'swing_heavy' : 'swing_light', 0.1);
  }
}

function onHurt({ hurtEntity, damageSource, damage }) {
  const src = damageSource?.damagingEntity;
  if (src?.typeId === 'minecraft:player' && damageSource.cause === 'entityAttack' && hurtEntity?.typeId !== 'minecraft:player') onPlayerMelee(src, hurtEntity, damage);
  // 甲羅構え：近接の傷の半分を跳ね返す
  if (hurtEntity?.typeId === 'minecraft:player' && src && src.typeId !== 'minecraft:player' && (guards.get(hurtEntity.id) ?? 0) > tickNow()
    && damageSource.cause === 'entityAttack') trueHit(src, Math.max(2, damage * 0.5), hurtEntity);
}

// ---- 技 ---------------------------------------------------------------------
function look(player) {
  const v = player.getViewDirection();
  const flat = Math.hypot(v.x, v.z) || 1;
  return { v, flat: { x: v.x / flat, y: 0, z: v.z / flat } };
}
function passable(dimension, loc) {
  try {
    const a = dimension.getBlock(loc), b = dimension.getBlock({ x: loc.x, y: loc.y + 1, z: loc.z });
    return !!a && !!b && (a.isAir || a.isLiquid) && (b.isAir || b.isLiquid);
  } catch { return false; }
}
function meteorAt(player, at, damage, radius = 3) {
  const dimension = player.dimension;
  for (let i = 0; i < 12; i++) system.runTimeout(() => fx(dimension, 'minecraft:basic_flame_particle', { x: at.x, y: at.y + 12 - i, z: at.z }), i);
  system.runTimeout(() => {
    fx(dimension, 'minecraft:large_explosion', at);
    snd(dimension, 'random.explode', at, 0.8, 0.8);
    for (const o of foesNear(dimension, at, radius)) { skillHit(o, damage, player); try { o.setOnFire(4, true); } catch { /* 燃えない */ } }
  }, 12);
}
function lineHits(player, from, dir, len, width, damage, each) {
  for (const o of foesNear(player.dimension, from, len + 2)) {
    const c = { x: o.location.x, y: o.location.y + 0.9, z: o.location.z };
    if (!onLine(from, dir, len, width, c)) continue;
    skillHit(o, damage(o), player);
    each?.(o);
  }
}

const SKILLS = Object.freeze({
  iai(player, key) {
    const { flat } = look(player);
    const dimension = player.dimension;
    const start = player.location;
    let dist = 0;
    for (let d = 1; d <= 6; d++) {
      if (!passable(dimension, { x: start.x + flat.x * d, y: start.y, z: start.z + flat.z * d })) break;
      dist = d;
    }
    const from = { x: start.x, y: start.y + 0.9, z: start.z };
    lineHits(player, from, flat, dist + 1.5, 1.6, o => skillDamage(key, { foe: hostileTo(o) }), o => fx(dimension, 'minecraft:critical_hit_emitter', o.location));
    for (let d = 0; d <= dist; d += 0.5) fx(dimension, 'minecraft:endrod', { x: start.x + flat.x * d, y: start.y + 1, z: start.z + flat.z * d });
    if (dist) try { player.teleport({ x: start.x + flat.x * dist, y: start.y, z: start.z + flat.z * dist }, { keepVelocity: false, checkForBlocks: true }); } catch { /* 進めない */ }
    snd(dimension, 'item.trident.riptide_1', start, 1.6);
    return true;
  },
  slam(player, key) {
    const dimension = player.dimension;
    fx(dimension, 'minecraft:smash_ground_particle_center', player.location);
    snd(dimension, 'mace.heavy_smash_ground', player.location, 0.9);
    for (const o of foesNear(dimension, player.location, 4)) {
      skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
      try { o.applyKnockback({ x: 0, z: 0 }, 0.75); } catch { /* 浮かない */ }
      effect(o, 'slowness', 60, 3);
    }
    return true;
  },
  guard(player) {
    guards.set(player.id, tickNow() + 80);
    effect(player, 'resistance', 80, 2);
    effect(player, 'absorption', 200, 2);
    fx(player.dimension, 'minecraft:totem_particle', player.location);
    snd(player.dimension, 'item.shield.block', player.location, 0.7);
    return true;
  },
  lance(player, key) {
    const { v } = look(player);
    const dimension = player.dimension;
    const from = player.getHeadLocation();
    for (let d = 1; d <= 12; d++) system.runTimeout(() => fx(dimension, 'minecraft:mobflame_single', { x: from.x + v.x * d, y: from.y + v.y * d, z: from.z + v.z * d }), Math.floor(d / 3));
    lineHits(player, from, v, 12, 1.4, o => skillDamage(key, { foe: hostileTo(o) }), o => { try { o.setOnFire(6, true); } catch { /* 燃えない */ } });
    snd(dimension, 'mob.blaze.shoot', from, 0.8);
    return true;
  },
  whirl(player, key) {
    const dimension = player.dimension;
    const at = player.location;
    const list = foesNear(dimension, at, 8);
    for (const o of list) {
      const dx = at.x - o.location.x, dz = at.z - o.location.z, l = Math.hypot(dx, dz) || 1;
      try { o.applyKnockback({ x: dx / l * 1.2, z: dz / l * 1.2 }, 0.2); } catch { /* 動かない */ }
    }
    for (let k = 0; k < 16; k++) fx(dimension, 'minecraft:water_evaporation_bucket_emitter', { x: at.x + Math.cos(k * 0.4) * 3, y: at.y + 0.5, z: at.z + Math.sin(k * 0.4) * 3 });
    snd(dimension, 'random.splash', at, 0.6);
    system.runTimeout(() => {
      if (!valid(player)) return;
      for (const o of foesNear(dimension, player.location, 4.5)) skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
      fx(dimension, 'minecraft:knockback_roar_particle', player.location);
    }, 20);
    return true;
  },
  shadow(player, key) {
    let target;
    try { target = player.getEntitiesFromViewDirection({ maxDistance: 16 }).map(h => h.entity).find(isFoe); } catch { /* 見えない */ }
    if (!target) { try { player.onScreenDisplay.setActionBar('§7虚渡り：敵を見て使う'); } catch { /* 表示できない */ } return false; }
    const dimension = player.dimension;
    let f = { x: 0, z: 1 };
    try { const vd = target.getViewDirection(); const l = Math.hypot(vd.x, vd.z) || 1; f = { x: vd.x / l, z: vd.z / l }; } catch { /* 前が分からない */ }
    const to = { x: target.location.x - f.x * 1.6, y: target.location.y, z: target.location.z - f.z * 1.6 };
    fx(dimension, 'minecraft:dragon_destroy_block', player.location);
    try { player.teleport(passable(dimension, to) ? to : target.location, { facingLocation: target.location, checkForBlocks: true }); } catch { return false; }
    skillHit(target, skillDamage(key, { foe: hostileTo(target) }), player);
    fx(dimension, 'minecraft:critical_hit_emitter', target.location);
    snd(dimension, 'mob.endermen.portal', to, 1.4);
    return true;
  },
  meteor(player, key) {
    let at;
    try { at = player.getBlockFromViewDirection({ maxDistance: 30 })?.block?.location; } catch { /* 見えない */ }
    if (!at) { const { v } = look(player); const h = player.location; at = { x: h.x + v.x * 12, y: h.y, z: h.z + v.z * 12 }; }
    const c = { x: at.x + 0.5, y: at.y + 1, z: at.z + 0.5 };
    for (let i = 0; i < 3; i++) system.runTimeout(() => {
      if (!valid(player)) return;
      meteorAt(player, { x: c.x + (i - 1) * 2.2, y: c.y, z: c.z + (i % 2 ? 1.6 : -1.2) }, skillDamage(key, { foe: true }), 3);
    }, i * 6);
    try { player.sendMessage('§6崩天落とし！'); } catch { /* 表示できない */ }
    return true;
  },
  bolt(player, key) {
    const dimension = player.dimension;
    const near = foesNear(dimension, player.location, 24)
      .sort((a, b) => dist(a.location, player.location) - dist(b.location, player.location)).slice(0, 3);
    if (!near.length) { try { player.onScreenDisplay.setActionBar('§7裏弾：近くに敵がいない'); } catch { /* 表示できない */ } return false; }
    const from = player.getHeadLocation();
    for (let i = 0; i < 3; i++) {
      const target = near[i % near.length];
      for (let s = 1; s <= 6; s++) system.runTimeout(() => {
        if (!valid(target)) return;
        const t = target.location;
        fx(dimension, 'minecraft:redstone_ore_dust_particle', { x: from.x + (t.x - from.x) * s / 6, y: from.y + (t.y + 1 - from.y) * s / 6, z: from.z + (t.z - from.z) * s / 6 });
      }, i * 3 + s);
      system.runTimeout(() => {
        if (!valid(target)) return;
        const crit = (marks.get(target.id) ?? 0) > tickNow();
        if (crit) marks.delete(target.id);
        skillHit(target, skillDamage(key, { foe: hostileTo(target), crit }), player);
        fx(dimension, crit ? 'minecraft:totem_particle' : 'minecraft:critical_hit_emitter', target.location);
      }, i * 3 + 7);
    }
    snd(dimension, 'mob.evocation_illager.cast_spell', from, 1.5, 0.6);
    return true;
  },
  heaven(player, key) {
    const { flat } = look(player);
    const dimension = player.dimension;
    const s = player.location;
    const from = { x: s.x, y: s.y + 1, z: s.z };
    const side = { x: -flat.z, z: flat.x };
    for (let d = 1; d <= 14; d++) system.runTimeout(() => {
      for (let w = -2; w <= 2; w++) fx(dimension, 'minecraft:endrod', { x: from.x + flat.x * d + side.x * w * 0.8, y: from.y + Math.abs(w) * 0.2, z: from.z + flat.z * d + side.z * w * 0.8 });
    }, Math.floor(d / 2));
    for (const o of foesNear(dimension, from, 16)) {
      const c = { x: o.location.x, y: o.location.y + 0.9, z: o.location.z };
      if (!onLine(from, flat, 14, 2.6, c)) continue;
      trueHit(o, skillDamage(key, { foe: hostileTo(o) }), player); // 防具ごと断つ
      fx(dimension, 'minecraft:critical_hit_emitter', o.location);
    }
    snd(dimension, 'item.trident.thunder', from, 1.3, 0.8);
    return true;
  },
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ---- v1.5.0 武具の見た目：技の体の動き・斬撃の弧・力の気配・画面の揺れ ----------------------
// 武具ごとの色（粒子）と重さ。heavy：振りが重く、画面が揺れる
export const ARM_STYLE = Object.freeze({
  tenkou_blade: { trail: 'minecraft:endrod', aura: 'minecraft:electric_spark_particle', heavy: false },
  tenno_tachi: { trail: 'minecraft:endrod', aura: 'minecraft:totem_particle', heavy: true },
  kusabi_hammer: { trail: 'minecraft:electric_spark_particle', aura: 'minecraft:smash_ground_particle_center', heavy: true },
  kame_halberd: { trail: 'minecraft:villager_happy', aura: 'minecraft:totem_particle', heavy: true },
  hai_spear: { trail: 'minecraft:mobflame_single', aura: 'minecraft:lava_particle', heavy: false },
  uzu_scythe: { trail: 'minecraft:water_splash_particle_manual', aura: 'minecraft:conduit_attack_emitter', heavy: false },
  uro_twinblade: { trail: 'minecraft:basic_portal_particle', aura: 'minecraft:sculk_charge_pop_particle', heavy: false },
  houten_greatsword: { trail: 'minecraft:mobflame_single', aura: 'minecraft:colored_flame_particle', heavy: true },
  ura_staff: { trail: 'minecraft:soul_particle', aura: 'minecraft:basic_portal_particle', heavy: false },
});
function motion(player, name, len = 0.15) {
  try { player.playAnimation(`animation.tengai.arm.${name}`, { blendOutTime: len, stopExpression: 'query.any_animation_finished' }); } catch { /* 動かない */ }
}
// 体の前に斬撃の弧を描く（数ティックかけて流れる）
export function slashArc(player, particle, { radius = 2.4, span = 150, height = 1.1, tilt = 0, steps = 9, ticks = 4 } = {}) {
  let yaw = 0;
  try { yaw = (player.getRotation().y * Math.PI) / 180; } catch { /* 前を向いている */ }
  const dimension = player.dimension;
  const base = player.location;
  const s = (span * Math.PI) / 180;
  for (let i = 0; i < steps; i++) {
    const a = yaw - s / 2 + (s * i) / (steps - 1);
    const at = { x: base.x - Math.sin(a) * radius, y: base.y + height + Math.sin((i / (steps - 1) - 0.5) * Math.PI) * tilt, z: base.z + Math.cos(a) * radius };
    system.runTimeout(() => fx(dimension, particle, at), Math.floor((i * ticks) / steps));
  }
}
// 足もとから立ちのぼる力の輪
function auraRing(player, particle, r = 1.4) {
  const dimension = player.dimension;
  const at = player.location;
  for (let k = 0; k < 3; k++) {
    system.runTimeout(() => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        fx(dimension, particle, { x: at.x + Math.cos(a) * r, y: at.y + 0.2 + k * 0.6, z: at.z + Math.sin(a) * r });
      }
    }, k * 2);
  }
}
function shakeCam(player, power, secs) {
  try { player.runCommand(`camerashake add @s ${power} ${secs} rotational`); } catch { /* 揺れない */ }
}
// 技ごとの見た目の味つけ（体の動き＋弧＋輪＋揺れ）
const FLOURISH = Object.freeze({
  iai: st => [{ radius: 2.6, span: 170, height: 1.0, steps: 13, ticks: 3 }, st],
  heaven: st => [{ radius: 3.4, span: 200, height: 1.3, tilt: 1.2, steps: 17, ticks: 5 }, st],
  slam: st => [{ radius: 1.6, span: 60, height: 2.2, tilt: -1.8, steps: 7, ticks: 4 }, st],
  guard: st => [null, st],
  lance: st => [{ radius: 2.0, span: 30, height: 1.4, steps: 5, ticks: 2 }, st],
  whirl: st => [{ radius: 2.8, span: 360, height: 0.9, steps: 20, ticks: 10 }, st],
  shadow: st => [{ radius: 2.2, span: 120, height: 1.2, tilt: 0.9, steps: 11, ticks: 3 }, st],
  meteor: st => [{ radius: 2.0, span: 80, height: 3.0, tilt: -2.5, steps: 9, ticks: 6 }, st],
  bolt: st => [null, st],
});
function flourish(player, key, skill) {
  const st = ARM_STYLE[key];
  if (!st) return;
  motion(player, skill);
  auraRing(player, st.aura);
  const plan = FLOURISH[skill]?.(st);
  if (plan?.[0]) {
    const delay = skill === 'meteor' ? 12 : skill === 'slam' ? 5 : skill === 'heaven' ? 4 : 1;
    system.runTimeout(() => { if (valid(player)) slashArc(player, st.trail, plan[0]); }, delay);
  }
  if (skill === 'heaven' || skill === 'whirl') system.runTimeout(() => { if (valid(player)) slashArc(player, st.aura, { ...(plan?.[0] ?? {}), radius: (plan?.[0]?.radius ?? 2) + 0.8 }); }, 6);
  if (st.heavy) system.runTimeout(() => { if (valid(player)) shakeCam(player, 0.35, 0.4); }, skill === 'meteor' ? 13 : 6);
}

export function useArm(player, itemStack) {
  const key = ARM_BY_ITEM[itemStack?.typeId];
  if (!key) return false;
  const a = ARMS[key];
  const cd = cooldowns.get(player.id) ?? {};
  const t = tickNow();
  if (!skillReady(cd, key, t)) {
    try { player.onScreenDisplay.setActionBar(`§7${a.active.name} あと ${skillCooldownLeft(cd, key, t)} 秒`); } catch { /* 表示できない */ }
    return false;
  }
  let ok = false;
  try { ok = SKILLS[a.active.id]?.(player, key) ?? false; } catch { ok = false; }
  if (!ok) return false;
  flourish(player, key, a.active.id);
  cd[key] = t + a.cd;
  cooldowns.set(player.id, cd);
  try { itemStack.getComponent('minecraft:cooldown')?.startCooldown(player); } catch { /* 見た目だけ */ }
  try { player.onScreenDisplay.setActionBar(`§b${a.active.name}`); } catch { /* 表示できない */ }
  return true;
}

export function armsText() {
  return Object.values(ARMS).map(a => `§l${a.name}§r（攻撃力 ${a.dmg}）\n §a${a.passive.name}§r：${a.passive.text}\n §b${a.active.name}§r（使う・${Math.round(a.cd / 20)}秒）：${a.active.text}`).join('\n');
}

export function initArms() {
  world.afterEvents.entityHurt.subscribe(ev => { try { onHurt(ev); } catch { /* 次の回 */ } });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => { cooldowns.delete(playerId); counts.delete(playerId); guards.delete(playerId); shellAt.delete(playerId); });
  system.runInterval(() => { const t = tickNow(); for (const [id, until] of marks) if (until < t) marks.delete(id); }, 200);
}
