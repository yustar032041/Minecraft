// 天蓋の武具の実行（v1.4.0）。数値と説明は core/arms.js。
// ・当てたとき（entityHurt）：天蓋の敵への上乗せ、武具ごとの性質
// ・使う（tengai:arm の onUse）：武具ごとの技。クールダウンはアイテムの上にも出る（minecraft:cooldown）
// 技の傷は cause 'magic' で与え、近接の性質がもう一度走らないようにする。
import { MolangVariableMap, system, world } from '@minecraft/server';
import {
  ARMOR, ARMOR_SET, ARMS, ARM_BY_ITEM, GUARDIAN_COOLDOWN, armorPieces, armorTakenMult, bulwarkCut, hitEffects, nextCombo, onLine, skillCooldownLeft, skillDamage, skillReady,
} from './core/arms.js';
import { ARM_HAKKAI_BONUS, MEI_FOE_BONUS, isHakkaiBoss, meiRankOfItem } from './core/merit.js';
import { hostileTo } from './common.js';
import { HIT_CAP } from './core/bestiary.js';
import { rankOf as speciesRankOf } from './monsters.js';
import { creatureRankOf, turnedAllies } from './creature_ai.js';
import { setupShieldGuard } from './shield_guard.js';

// 将・災厄か（図鑑の敵と、v1.0.0 の異形の両方）
const rankOf = e => speciesRankOf(e.id) ?? creatureRankOf(e.typeId);

const cooldowns = new Map(); // player.id -> { key: tick }
const counts = new Map(); // player.id -> 当てた回数
const marks = new Map(); // entity.id -> 裏写しの印の期限（ティック）
const guards = new Map(); // player.id -> 甲羅構えの期限
const shellAt = new Map(); // player.id -> 甲羅の守りを最後に得たティック
// v1.1.0
const combos = new Map(); // player.id -> { n, t }（獄炎の拳甲の連打）
const stars = new Map(); // entity.id -> 星の印の期限
const rampage = new Map(); // player.id -> 災禍解放の終わるティック
const guardianAt = new Map(); // player.id -> 天蓋の加護を最後に使ったティック
const pactHits = new Map(); // entity.id -> { player, until }（魔剣で斬った相手。倒すと体力が戻る）

// v2.2.7 遮壁の盾の構え（八界の盾と同じ方式）。スニークで 5t 後に構え、
// 正面の近接・矢を無効化。斧での正面攻撃を防ぐと約 5 秒構えが崩れる。
const shieldGuard = setupShieldGuard({
  itemIds: ['tengai:shoheki_tate'],
  axes: ['tengai:hashira_oobachi', 'tengai:kame_halberd', 'tengai:kusabi_hammer'],
  onRaise: p => { try { p.onScreenDisplay.setActionBar('§b遮壁の盾を構えた §7（正面の攻撃を防ぐ）'); } catch { /* 表示できない */ } },
});

const valid = e => { try { return !!e && e.isValid; } catch { return false; } };
function fx(dimension, id, loc) { try { dimension.spawnParticle(id, loc); } catch { /* 演出 */ } }
function snd(dimension, id, loc, pitch = 1, volume = 1) { try { dimension.playSound(id, loc, { pitch, volume }); } catch { /* 音なし */ } }
function effect(t, id, ticks, amp = 0) { try { t.addEffect(id, ticks, { amplifier: amp, showParticles: true }); } catch { /* 効かない */ } }
function hp(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }
function tickNow() { return system.currentTick; }
function heal(e, v) { const h = hp(e); if (h && v > 0) try { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + v)); } catch { /* 戻せない */ } }
function pay(player, v) { const h = hp(player); if (h) try { h.setCurrentValue(Math.max(1, h.currentValue - v)); } catch { /* 払えない */ } }
// 武具の色の粒子（異形の予兆と同じ tengai:mark を、武具の色で描く）
const paints = new Map();
function paint(dimension, at, hex, size = 0.3, life = 0.4) {
  const key = `${hex}|${size}|${life}`;
  let m = paints.get(key);
  if (!m) {
    m = new MolangVariableMap();
    const n = parseInt(String(hex).replace('#', ''), 16) || 0xffffff;
    try { m.setColorRGB('variable.color', { red: ((n >> 16) & 255) / 255, green: ((n >> 8) & 255) / 255, blue: (n & 255) / 255 }); m.setFloat('variable.size', size); m.setFloat('variable.life', life); } catch { /* 古い版 */ }
    paints.set(key, m);
  }
  try { dimension.spawnParticle('tengai:mark', at, m); } catch { /* 出ない */ }
}
function ring(dimension, at, r, hex, n = 24, y = 0.3, size = 0.35) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    paint(dimension, { x: at.x + Math.cos(a) * r, y: at.y + y, z: at.z + Math.sin(a) * r }, hex, size, 0.6);
  }
}
function line(dimension, from, to, hex, step = 0.5, size = 0.3) {
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const n = Math.max(1, Math.ceil(d / step));
  for (let i = 0; i <= n; i++) paint(dimension, { x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n, z: from.z + (to.z - from.z) * i / n }, hex, size, 0.5);
}
function mainhandItem(player) {
  try { return player.getComponent('minecraft:inventory')?.container?.getItem(player.selectedSlotIndex); } catch { return undefined; }
}
function wornIds(player) {
  try {
    const eq = player.getComponent('minecraft:equippable');
    return ['Head', 'Chest', 'Legs', 'Feet'].map(s => eq?.getEquipment(s)?.typeId).filter(Boolean);
  } catch { return []; }
}
export function armorCount(player) { return armorPieces(wornIds(player)); }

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
  try { const r = rankOf(e); return r === 'c' || r === 'd'; } catch { return false; }
}
function foesNear(dimension, loc, r) {
  try { return dimension.getEntities({ location: loc, maxDistance: r, excludeTypes: ['minecraft:player', 'minecraft:item', 'minecraft:xp_orb'] }).filter(isFoe); } catch { return []; }
}

// 防具・無敵時間を通さない傷。倒しきる分は少し後に本当の傷として入れ、倒した手柄をプレイヤーに残す
export function trueHit(target, amount, player) {
  const h = hp(target);
  if (!h || !(amount > 0)) return;
  const cap = HIT_CAP[rankOf(target)];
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
// v1.1.0 相互利用：八界風記の銘品は天蓋の敵に、天蓋の武具は八界風記のボスに、傷が上乗せされる
function crossBonus(player, target, damage, arm) {
  if (!(damage > 0)) return;
  if (arm) {
    if (isHakkaiBoss(target.typeId)) trueHit(target, damage * ARM_HAKKAI_BONUS, player);
    return;
  }
  if (!hostileTo(target)) return;
  const it = mainhandItem(player);
  if (!it) return;
  let lore = [];
  try { lore = it.getLore(); } catch { lore = []; }
  const r = meiRankOfItem(it.typeId, lore);
  if (r < 0) return;
  trueHit(target, damage * MEI_FOE_BONUS[r], player);
  if (r >= 2) fx(target.dimension, 'minecraft:endrod', { x: target.location.x, y: target.location.y + 1.6, z: target.location.z });
}

function onPlayerMelee(player, target, damage) {
  const arm = heldArm(player);
  crossBonus(player, target, damage, arm);
  if (!arm) return;
  const n = (counts.get(player.id) ?? 0) + 1;
  counts.set(player.id, n);
  let falling = false;
  try { falling = player.isFalling; } catch { /* 立っている */ }
  const foe = hostileTo(target);
  const cs = combos.get(player.id);
  const combo = nextCombo(cs?.n, cs?.t, tickNow());
  combos.set(player.id, { n: combo, t: tickNow() });
  const res = hitEffects(arm.key, { damage, foe, boss: isBoss(target), falling, count: n, combo });
  const dimension = target.dimension;
  newPassives(player, target, arm, res, damage);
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
    if (st.paint) paintArc(player, ARMS[arm.key].color, { radius: 2.0, span: st.heavy ? 80 : 130, height: st.heavy ? 1.7 : 1.15, tilt: st.heavy ? -1.1 : (n % 2 ? 0.5 : -0.5) });
    if (n % 3 === 0 || st.swing === 'punch_r') motion(player, st.swing === 'punch_r' && n % 2 ? 'punch_l' : (st.swing ?? (st.heavy ? 'swing_heavy' : 'swing_light')), 0.1);
  }
}

// ---- v1.1.0 新しい 9 本の当てたときの性質 -------------------------------------
function newPassives(player, target, arm, res, damage) {
  const dimension = target.dimension;
  const color = ARMS[arm.key].color;
  const pl = player.location, tl = target.location;
  if (res.behind) {
    // 長柄：プレイヤー → 敵の向きに、敵の後ろ 3.5 ブロック
    const dx = tl.x - pl.x, dz = tl.z - pl.z, l = Math.hypot(dx, dz) || 1;
    const dir = { x: dx / l, y: 0, z: dz / l };
    const from = { x: tl.x, y: tl.y + 0.9, z: tl.z };
    for (const o of foesNear(dimension, tl, 5)) {
      if (o.id === target.id) continue;
      if (onLine(from, dir, 3.5, 1.4, { x: o.location.x, y: o.location.y + 0.9, z: o.location.z })) skillHit(o, res.behind, player);
    }
    line(dimension, from, { x: from.x + dir.x * 3.5, y: from.y, z: from.z + dir.z * 3.5 }, color, 0.5, 0.25);
  }
  if (res.heal) { heal(player, res.heal); fx(dimension, 'minecraft:villager_happy', { x: pl.x, y: pl.y + 1, z: pl.z }); }
  if (res.push) {
    const dx = tl.x - pl.x, dz = tl.z - pl.z, l = Math.hypot(dx, dz) || 1;
    try { target.applyKnockback({ x: dx / l * res.push, z: dz / l * res.push }, 0.32); } catch { /* 動かない */ }
  }
  if (res.haste) effect(player, 'speed', res.haste, 1);
  if (res.combo && res.combo >= 2) { try { player.onScreenDisplay.setActionBar(`§6連打 ${res.combo}${res.combo % 6 === 0 ? ' §c獄炎！' : ''}`); } catch { /* 表示できない */ } }
  if (res.burst) {
    fx(dimension, 'minecraft:large_explosion', tl);
    snd(dimension, 'random.explode', tl, 1.3, 0.6);
    for (const o of foesNear(dimension, tl, 2.8)) { skillHit(o, res.burst, player); try { o.setOnFire(4, true); } catch { /* 燃えない */ } }
    ring(dimension, tl, 2.8, color, 20);
  }
  if (res.starMark) { stars.set(target.id, tickNow() + 300); paint(dimension, { x: tl.x, y: tl.y + 2.4, z: tl.z }, '#c8d8ff', 0.6, 1.5); }
  if (res.ahead) {
    // 蛇腹：見ている向き 5 ブロックの列
    const { flat } = look(player);
    const from = { x: pl.x, y: pl.y + 1.1, z: pl.z };
    for (const o of foesNear(dimension, pl, 7)) {
      if (o.id === target.id) continue;
      if (onLine(from, flat, 5, 1.3, { x: o.location.x, y: o.location.y + 0.9, z: o.location.z })) skillHit(o, res.ahead, player);
    }
    line(dimension, from, { x: from.x + flat.x * 5, y: from.y, z: from.z + flat.z * 5 }, color, 0.45, 0.3);
  }
  if (res.ring) {
    for (const o of foesNear(dimension, tl, 2.5)) if (o.id !== target.id) skillHit(o, res.ring, player);
    ring(dimension, tl, 2.5, color, 18, 0.2, 0.3);
    snd(dimension, 'note.bd', tl, 0.6, 1);
  }
  if (res.selfCost) {
    pay(player, res.selfCost);
    pactHits.set(target.id, { player, until: tickNow() + 100 });
    paint(dimension, { x: pl.x, y: pl.y + 1.2, z: pl.z }, '#ff2040', 0.4, 0.6);
  }
}

// 受ける傷（傷が入る前）：深淵晶の大盾の晶壁・天蓋将の大鎧
function onPlayerHurtBefore(ev) {
  const p = ev.hurtEntity;
  if (ev.cancel || p?.typeId !== 'minecraft:player') return;
  const src = ev.damageSource?.damagingEntity;
  let mult = 1;
  const pieces = armorCount(p);
  if (pieces >= 2 && src && hostileTo(src)) mult *= armorTakenMult(pieces, true);
  if (src) {
    const it = heldArm(p);
    if (it?.key === 'shoheki_tate') {
      // v2.2.7 まず八界式の「構え」を試す。構え中は正面の近接・矢を無効化し、
      // 斧での正面攻撃を防ぐと構えが崩れる（約 5 秒）。防いだ盾はすり減る。
      const gt = tickNow();
      if (shieldGuard.blocks(p, ev.damageSource, gt)) {
        ev.cancel = true;
        shieldGuard.reserve(p, shieldGuard.equipped(p), ev.damage);
        const broken = shieldGuard.recordBlock(p, ev.damageSource, gt);
        const back = ev.damage * 0.3;
        system.run(() => {
          if (valid(src) && ev.damageSource.cause === 'entityAttack') trueHit(src, back, p);
          if (valid(p)) {
            paint(p.dimension, { x: p.location.x, y: p.location.y + 1.1, z: p.location.z }, '#3070ff', 0.7, 0.4);
            snd(p.dimension, broken ? 'item.shield.break' : 'item.shield.block', p.location, 0.6);
            try { if (broken) p.onScreenDisplay.setActionBar('§e盾の構えが崩れた（約5秒）'); } catch { /* 表示できない */ }
          }
        });
        return;
      }
      let front = false;
      try {
        const v = p.getViewDirection();
        const dx = src.location.x - p.location.x, dz = src.location.z - p.location.z, l = Math.hypot(dx, dz) || 1;
        front = (v.x * dx + v.z * dz) / (Math.hypot(v.x, v.z) || 1) / l > 0.35;
      } catch { front = false; }
      let sneaking = false;
      try { sneaking = p.isSneaking; } catch { sneaking = false; }
      const cut = bulwarkCut({ front, sneaking });
      if (cut > 0) {
        mult *= 1 - cut;
        const back = ev.damage * 0.3;
        system.run(() => {
          if (valid(src) && ev.damageSource.cause === 'entityAttack') trueHit(src, back, p);
          if (valid(p)) { paint(p.dimension, { x: p.location.x, y: p.location.y + 1.1, z: p.location.z }, '#3070ff', 0.7, 0.4); snd(p.dimension, 'item.shield.block', p.location, 0.6); }
        });
      }
    }
  }
  if (mult < 1) ev.damage = Math.max(0, ev.damage * mult);
}

// 天蓋の加護：大鎧が 4 つそろっていて体力が 3 割を切ったら（2 分に 1 度）
function checkGuardian(p) {
  const h = hp(p);
  if (!h || h.currentValue > h.effectiveMax * 0.3) return;
  if (armorCount(p) < 4) return;
  const t = tickNow();
  if (t - (guardianAt.get(p.id) ?? -GUARDIAN_COOLDOWN) < GUARDIAN_COOLDOWN) return;
  guardianAt.set(p.id, t);
  effect(p, 'absorption', 200, 3);
  effect(p, 'regeneration', 100, 1);
  ring(p.dimension, p.location, 1.6, '#78f0ff', 20, 0.2);
  ring(p.dimension, p.location, 1.6, '#78f0ff', 20, 1.4);
  snd(p.dimension, 'random.totem', p.location, 1.4, 0.6);
  try { p.onScreenDisplay.setActionBar('§b天蓋の加護 §7― 大鎧が身を守った（2 分に 1 度）'); } catch { /* 表示できない */ }
}

function onDie({ deadEntity, damageSource }) {
  const id = deadEntity?.id;
  const pact = pactHits.get(id);
  if (pact) {
    pactHits.delete(id);
    if (pact.until >= tickNow() && valid(pact.player) && damageSource?.damagingEntity?.id === pact.player.id) {
      heal(pact.player, 6);
      try { paint(pact.player.dimension, { x: pact.player.location.x, y: pact.player.location.y + 1.2, z: pact.player.location.z }, '#ff2040', 0.8, 0.8); } catch { /* 見えない */ }
    }
  }
  stars.delete(id);
}

function onHurt({ hurtEntity, damageSource, damage }) {
  const src = damageSource?.damagingEntity;
  if (hurtEntity?.typeId === 'minecraft:player') system.run(() => { if (valid(hurtEntity)) checkGuardian(hurtEntity); });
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

// ---- v1.1.0 新しい 9 本の技 -------------------------------------------------
function buffSquad(player, list) {
  for (const [id, ticks, amp] of list) effect(player, id, ticks, amp);
  for (const a of turnedAllies(player)) {
    for (const [id, ticks, amp] of list) effect(a, id, ticks, amp);
    try { paint(a.dimension, { x: a.location.x, y: a.location.y + 2.2, z: a.location.z }, '#ffd040', 0.6, 1); } catch { /* 見えない */ }
  }
}
function lookedFoe(player, r) {
  try { return player.getEntitiesFromViewDirection({ maxDistance: r }).map(h => h.entity).find(isFoe); } catch { return undefined; }
}
const SKILLS2 = Object.freeze({
  // 反旗の薙刀：前の 270 度を大きく薙ぎ払い、味方を鼓舞する
  banner(player, key) {
    const dimension = player.dimension;
    const { flat } = look(player);
    const at = player.location;
    for (const o of foesNear(dimension, at, 5.5)) {
      const dx = o.location.x - at.x, dz = o.location.z - at.z, l = Math.hypot(dx, dz) || 1;
      if ((dx * flat.x + dz * flat.z) / l < -0.7) continue;
      skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
      try { o.applyKnockback({ x: dx / l * 1.1, z: dz / l * 1.1 }, 0.35); } catch { /* 動かない */ }
    }
    buffSquad(player, [['strength', 200, 0], ['speed', 200, 0]]);
    snd(dimension, 'raid.horn', at, 1.3, 0.5);
    return true;
  },
  // 喰牙の鎖鎌：鎖を投げて引き寄せる（大物には自分が飛びつく）
  chain(player, key) {
    const target = lookedFoe(player, 16);
    if (!target) { try { player.onScreenDisplay.setActionBar('§7鎖投げ：敵を見て使う'); } catch { /* 表示できない */ } return false; }
    const dimension = player.dimension;
    const from = player.getHeadLocation();
    const to = { x: target.location.x, y: target.location.y + 1, z: target.location.z };
    line(dimension, from, to, '#d8c8a0', 0.4, 0.22);
    snd(dimension, 'random.bow', from, 0.5);
    const big = isBoss(target);
    system.runTimeout(() => {
      if (!valid(target) || !valid(player)) return;
      const p = player.location, t = target.location;
      const dx = p.x - t.x, dz = p.z - t.z, l = Math.hypot(dx, dz) || 1;
      if (big) {
        try { player.applyKnockback({ x: -dx / l * 2.2, z: -dz / l * 2.2 }, 0.45); } catch { /* 飛べない */ }
      } else {
        try { target.applyKnockback({ x: dx / l * Math.min(3, l * 0.35), z: dz / l * Math.min(3, l * 0.35) }, 0.4); } catch { /* 動かない */ }
      }
      skillHit(target, skillDamage(key, { foe: hostileTo(target) }), player);
      for (let i = 1; i <= 4; i++) system.runTimeout(() => { if (valid(target)) { trueHit(target, 2, player); fx(target.dimension, 'minecraft:critical_hit_emitter', target.location); } }, i * 20);
      snd(dimension, 'random.anvil_land', t, 1.6, 0.4);
    }, 4);
    return true;
  },
  // 虚核の鉄扇：前方の扇形に大風。巻き上げてから叩き落とす
  gale(player, key) {
    const dimension = player.dimension;
    const { flat } = look(player);
    const at = player.location;
    const hits = [];
    for (const o of foesNear(dimension, at, 10)) {
      const dx = o.location.x - at.x, dz = o.location.z - at.z, l = Math.hypot(dx, dz) || 1;
      if ((dx * flat.x + dz * flat.z) / l < 0.55) continue;
      hits.push(o);
      try { o.applyKnockback({ x: dx / l * 0.8, z: dz / l * 0.8 }, 0.9); } catch { /* 浮かない */ }
      effect(o, 'levitation', 30, 1);
    }
    for (let d = 1; d <= 10; d++) {
      system.runTimeout(() => {
        for (let w = -3; w <= 3; w++) {
          const sx = -flat.z, sz = flat.x;
          paint(dimension, { x: at.x + flat.x * d + sx * w * d * 0.12, y: at.y + 0.6 + (d % 3) * 0.4, z: at.z + flat.z * d + sz * w * d * 0.12 }, '#a050ff', 0.35, 0.5);
        }
      }, Math.floor(d / 2));
    }
    system.runTimeout(() => {
      for (const o of hits) {
        if (!valid(o)) continue;
        try { o.removeEffect('levitation'); o.applyKnockback({ x: 0, z: 0 }, -1.2); } catch { /* 落ちない */ }
        skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
        fx(o.dimension, 'minecraft:knockback_roar_particle', o.location);
      }
    }, 34);
    snd(dimension, 'mob.breeze.wind_burst', at, 0.8);
    return true;
  },
  // 獄炎の拳甲：踏み込んで 6 連打、最後に爆ぜる
  flurry(player, key) {
    const dimension = player.dimension;
    const { flat } = look(player);
    try { player.applyKnockback({ x: flat.x * 1.4, z: flat.z * 1.4 }, 0.1); } catch { /* 進めない */ }
    for (let i = 0; i < 6; i++) {
      system.runTimeout(() => {
        if (!valid(player)) return;
        const c = player.location;
        const at = { x: c.x + flat.x * 1.6, y: c.y, z: c.z + flat.z * 1.6 };
        for (const o of foesNear(dimension, at, 2.4)) skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
        paint(dimension, { x: at.x + (i % 2 ? 0.4 : -0.4), y: at.y + 1.2, z: at.z }, '#ff6020', 0.6, 0.3);
        fx(dimension, 'minecraft:critical_hit_emitter', { x: at.x, y: at.y + 1, z: at.z });
        snd(dimension, 'random.explode', at, 2, 0.15);
        motion(player, i % 2 ? 'punch_l' : 'punch_r', 0.05);
      }, 3 + i * 3);
    }
    system.runTimeout(() => {
      if (!valid(player)) return;
      const c = player.location;
      const at = { x: c.x + flat.x * 2, y: c.y, z: c.z + flat.z * 2 };
      fx(dimension, 'minecraft:large_explosion', at);
      snd(dimension, 'random.explode', at, 0.8, 0.9);
      for (const o of foesNear(dimension, at, 3)) {
        skillHit(o, skillDamage(key, { foe: hostileTo(o) }) / 0.7 * 2, player);
        try { o.setOnFire(5, true); } catch { /* 燃えない */ }
      }
      ring(dimension, at, 3, '#ff6020', 24);
      shakeCam(player, 0.4, 0.4);
    }, 24);
    return true;
  },
  // 星墜の大弓：星の矢（しゃがむと星の雨）
  starshot(player, key) {
    const dimension = player.dimension;
    let sneaking = false;
    try { sneaking = player.isSneaking; } catch { sneaking = false; }
    if (sneaking) {
      let at;
      try { at = player.getBlockFromViewDirection({ maxDistance: 40 })?.block?.location; } catch { /* 見えない */ }
      if (!at) { const { v } = look(player); const h = player.location; at = { x: h.x + v.x * 16, y: h.y, z: h.z + v.z * 16 }; }
      const c = { x: at.x + 0.5, y: at.y + 1, z: at.z + 0.5 };
      ring(dimension, c, 4, '#c8d8ff', 28, 0.1);
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 4;
        const p = { x: c.x + Math.cos(a) * r, y: c.y, z: c.z + Math.sin(a) * r };
        for (let k = 0; k < 6; k++) system.runTimeout(() => paint(dimension, { x: p.x, y: p.y + 14 - k * 2.3, z: p.z }, '#e0e8ff', 0.4, 0.3), 10 + i * 2 + k);
        system.runTimeout(() => {
          fx(dimension, 'minecraft:endrod', p);
          for (const o of foesNear(dimension, p, 1.8)) {
            const marked = (stars.get(o.id) ?? 0) > tickNow();
            skillHit(o, skillDamage(key, { foe: hostileTo(o) }) * 0.8 * (marked ? 1.5 : 1), player);
            stars.set(o.id, tickNow() + 300);
          }
        }, 16 + i * 2);
      }
      snd(dimension, 'mob.evocation_illager.cast_spell', player.location, 1.8, 0.6);
      return 'rain';
    }
    const { v } = look(player);
    const from = player.getHeadLocation();
    const hit = new Set();
    for (let d = 1; d <= 40; d++) {
      system.runTimeout(() => {
        const at = { x: from.x + v.x * d, y: from.y + v.y * d, z: from.z + v.z * d };
        paint(dimension, at, '#c8d8ff', 0.35, 0.4);
        for (const o of foesNear(dimension, at, 1.9)) {
          if (hit.has(o.id)) continue;
          hit.add(o.id);
          const marked = (stars.get(o.id) ?? 0) > tickNow();
          skillHit(o, skillDamage(key, { foe: hostileTo(o) }) * (marked ? 1.5 : 1), player);
          stars.set(o.id, tickNow() + 300);
          fx(dimension, marked ? 'minecraft:totem_particle' : 'minecraft:critical_hit_emitter', o.location);
        }
      }, Math.floor(d / 4));
    }
    snd(dimension, 'random.bow', from, 1.6, 0.9);
    return true;
  },
  // 深淵晶の大盾：突進して崩す
  crystal_charge(player, key) {
    const dimension = player.dimension;
    const { flat } = look(player);
    const start = player.location;
    let dist0 = 0;
    for (let d = 1; d <= 8; d++) {
      if (!passable(dimension, { x: start.x + flat.x * d, y: start.y, z: start.z + flat.z * d })) break;
      dist0 = d;
    }
    const from = { x: start.x, y: start.y + 0.9, z: start.z };
    lineHits(player, from, flat, dist0 + 1.5, 1.8, o => skillDamage(key, { foe: hostileTo(o) }), o => {
      try { o.applyKnockback({ x: flat.x * 1.8, z: flat.z * 1.8 }, 0.5); } catch { /* 動かない */ }
      effect(o, 'slowness', 80, 3);
      effect(o, 'weakness', 80, 1);
    });
    for (let d = 0; d <= dist0; d += 0.5) paint(dimension, { x: start.x + flat.x * d, y: start.y + 1, z: start.z + flat.z * d }, '#3070ff', 0.5, 0.5);
    if (dist0) try { player.teleport({ x: start.x + flat.x * dist0, y: start.y, z: start.z + flat.z * dist0 }, { keepVelocity: false, checkForBlocks: true }); } catch { /* 進めない */ }
    effect(player, 'resistance', 100, 1);
    snd(dimension, 'item.shield.block', start, 0.5, 1);
    shakeCam(player, 0.3, 0.3);
    return true;
  },
  // 逆城の蛇腹剣：周りを 3 度薙ぎ払い、最後に引き戻す
  serpent(player, key) {
    const dimension = player.dimension;
    for (let k = 0; k < 3; k++) {
      system.runTimeout(() => {
        if (!valid(player)) return;
        const c = player.location;
        for (const o of foesNear(dimension, c, 6)) skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
        slashArc(player, 'minecraft:endrod', { radius: 5.2, span: 360, height: 1.0 + k * 0.3, steps: 24, ticks: 5 });
        ring(dimension, c, 5.2, '#d0a040', 28, 1.0 + k * 0.3, 0.3);
        snd(dimension, 'item.trident.riptide_1', c, 1.2 + k * 0.2, 0.6);
      }, k * 8);
    }
    system.runTimeout(() => {
      if (!valid(player)) return;
      const c = player.location;
      for (const o of foesNear(dimension, c, 7)) {
        const dx = c.x - o.location.x, dz = c.z - o.location.z, l = Math.hypot(dx, dz) || 1;
        try { o.applyKnockback({ x: dx / l * 1.0, z: dz / l * 1.0 }, 0.2); } catch { /* 動かない */ }
      }
      snd(dimension, 'random.anvil_land', c, 1.8, 0.3);
    }, 26);
    return true;
  },
  // 天柱の大撥：3 度打ち鳴らし、衝撃の輪を広げる。味方を強くする
  drum(player, key) {
    const dimension = player.dimension;
    [4, 7, 10].forEach((r, k) => {
      system.runTimeout(() => {
        if (!valid(player)) return;
        const c = player.location;
        snd(dimension, 'note.bd', c, 0.5, 1.6);
        snd(dimension, 'mace.heavy_smash_ground', c, 0.7, 0.5);
        fx(dimension, 'minecraft:smash_ground_particle_center', c);
        for (let i = 0; i <= 4; i++) system.runTimeout(() => ring(dimension, c, r * (i + 1) / 5, '#80e0ff', 16 + i * 6, 0.2, 0.4), i);
        for (const o of foesNear(dimension, c, r)) {
          skillHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
          effect(o, 'weakness', 160, 1);
          try { o.applyKnockback({ x: 0, z: 0 }, 0.35); } catch { /* 浮かない */ }
        }
        motion(player, 'drum_beat', 0.05);
        shakeCam(player, 0.25, 0.25);
      }, k * 12);
    });
    buffSquad(player, [['strength', 300, 1], ['resistance', 300, 0]]);
    return true;
  },
  // 災厄心の魔剣：暴走のあと、血の大輪
  calamity(player, key) {
    const dimension = player.dimension;
    const until = tickNow() + 160;
    rampage.set(player.id, until);
    effect(player, 'strength', 160, 2);
    effect(player, 'speed', 160, 1);
    snd(dimension, 'mob.wither.spawn', player.location, 1.4, 0.5);
    for (let s = 1; s <= 8; s++) {
      system.runTimeout(() => {
        if (!valid(player)) return;
        pay(player, 1);
        ring(dimension, player.location, 1.2, '#ff2040', 14, 0.2 + (s % 4) * 0.5, 0.35);
      }, s * 20);
    }
    system.runTimeout(() => {
      rampage.delete(player.id);
      if (!valid(player)) return;
      const c = player.location;
      for (let i = 0; i <= 6; i++) system.runTimeout(() => ring(dimension, c, 1 + i, '#ff2040', 18 + i * 6, 0.3, 0.5), i);
      for (const o of foesNear(dimension, c, 7)) trueHit(o, skillDamage(key, { foe: hostileTo(o) }), player);
      snd(dimension, 'mob.enderdragon.growl', c, 1.2, 0.8);
      motion(player, 'calamity_end', 0.1);
      shakeCam(player, 0.6, 0.6);
    }, 162);
    return true;
  },
});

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
  // v1.1.0（paint：武具の色で描く軌跡も足す）
  hanki_naginata: { trail: 'minecraft:critical_hit_emitter', aura: 'minecraft:villager_angry', heavy: false, swing: 'swing_pole', paint: true },
  kuiga_kusarigama: { trail: 'minecraft:critical_hit_emitter', aura: 'minecraft:sculk_charge_pop_particle', heavy: false, swing: 'swing_light', paint: true },
  kokaku_tessen: { trail: 'minecraft:basic_portal_particle', aura: 'minecraft:basic_portal_particle', heavy: false, swing: 'swing_fan', paint: true },
  gokuen_kote: { trail: 'minecraft:mobflame_single', aura: 'minecraft:lava_particle', heavy: false, swing: 'punch_r', paint: true },
  seitsui_yumi: { trail: 'minecraft:endrod', aura: 'minecraft:endrod', heavy: false, swing: 'swing_light', paint: true },
  shoheki_tate: { trail: 'minecraft:conduit_attack_emitter', aura: 'minecraft:conduit_attack_emitter', heavy: true, swing: 'shield_bash', paint: true },
  jabara_ken: { trail: 'minecraft:endrod', aura: 'minecraft:totem_particle', heavy: false, swing: 'swing_whip', paint: true },
  hashira_oobachi: { trail: 'minecraft:electric_spark_particle', aura: 'minecraft:smash_ground_particle_center', heavy: true, swing: 'swing_heavy', paint: true },
  saiyaku_maken: { trail: 'minecraft:redstone_ore_dust_particle', aura: 'minecraft:soul_particle', heavy: true, swing: 'swing_heavy', paint: true },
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
// 武具の色で描く斬撃の弧（v1.1.0）
function paintArc(player, hex, { radius = 2, span = 120, height = 1.1, tilt = 0, steps = 9, ticks = 3 } = {}) {
  let yaw = 0;
  try { yaw = (player.getRotation().y * Math.PI) / 180; } catch { /* 前を向いている */ }
  const dimension = player.dimension;
  const base = player.location;
  const sp = (span * Math.PI) / 180;
  for (let i = 0; i < steps; i++) {
    const a = yaw - sp / 2 + (sp * i) / (steps - 1);
    const at = { x: base.x - Math.sin(a) * radius, y: base.y + height + Math.sin((i / (steps - 1) - 0.5) * Math.PI) * tilt, z: base.z + Math.cos(a) * radius };
    system.runTimeout(() => paint(dimension, at, hex, 0.32, 0.35), Math.floor((i * ticks) / steps));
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
  banner: st => [{ radius: 4.6, span: 270, height: 1.1, tilt: 0.6, steps: 22, ticks: 5 }, st],
  chain: st => [null, st],
  gale: st => [{ radius: 2.2, span: 110, height: 1.3, tilt: 0.8, steps: 11, ticks: 3 }, st],
  flurry: st => [null, st],
  starshot: st => [null, st],
  crystal_charge: st => [null, st],
  serpent: st => [null, st],
  drum: st => [null, st],
  calamity: st => [{ radius: 2.4, span: 360, height: 1.0, steps: 20, ticks: 8 }, st],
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
    if (st.paint) system.runTimeout(() => { if (valid(player)) paintArc(player, ARMS[key].color, plan[0]); }, delay);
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
  try { ok = (SKILLS[a.active.id] ?? SKILLS2[a.active.id])?.(player, key) ?? false; } catch { ok = false; }
  if (!ok) return false;
  flourish(player, key, ok === 'rain' ? 'starrain' : a.active.id);
  cd[key] = t + a.cd * (ok === 'rain' ? 4 : 1);
  cooldowns.set(player.id, cd);
  try { itemStack.getComponent('minecraft:cooldown')?.startCooldown(player); } catch { /* 見た目だけ */ }
  try { player.onScreenDisplay.setActionBar(`§b${a.active.name}`); } catch { /* 表示できない */ }
  return true;
}

export function armsText() {
  return Object.values(ARMS).map(a => `§l${a.name}§r（攻撃力 ${a.dmg}）\n §a${a.passive.name}§r：${a.passive.text}\n §b${a.active.name}§r（使う・${Math.round(a.cd / 20)}秒）：${a.active.text}`).join('\n');
}
export function armorText() {
  const rows = Object.values(ARMOR).map(a => `§l${a.name}§r（守り ${a.protection}）`).join('\n');
  return `${rows}\n\n§b${ARMOR_SET.name}§r（そろいの効果）\n ${ARMOR_SET.two}\n ${ARMOR_SET.four}`;
}

export function initArms() {
  world.afterEvents.entityHurt.subscribe(ev => { try { onHurt(ev); } catch { /* 次の回 */ } });
  try { world.beforeEvents.entityHurt?.subscribe(ev => { try { onPlayerHurtBefore(ev); } catch { /* 次の回 */ } }, { entityFilter: { families: ['player'] } }); } catch { /* 古い版では盾・鎧の軽減がない */ }
  world.afterEvents.entityDie.subscribe(ev => { try { onDie(ev); } catch { /* 次の回 */ } });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    cooldowns.delete(playerId); counts.delete(playerId); guards.delete(playerId); shellAt.delete(playerId);
    combos.delete(playerId); rampage.delete(playerId); guardianAt.delete(playerId);
    shieldGuard.clear(playerId);
  });
  // 盾の構えは毎ティック更新（八界の盾と同じ 5t の準備）。
  system.runInterval(() => {
    const t = tickNow();
    for (const p of world.getAllPlayers()) { try { shieldGuard.tick(p, t); } catch { /* 次の回 */ } }
  }, 1);
  system.runInterval(() => {
    const t = tickNow();
    for (const [id, until] of marks) if (until < t) marks.delete(id);
    for (const [id, until] of stars) if (until < t) stars.delete(id);
    for (const [id, v] of pactHits) if (v.until < t) pactHits.delete(id);
  }, 200);
}
