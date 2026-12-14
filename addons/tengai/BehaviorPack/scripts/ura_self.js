// 裏の自分（v1.5.0）：落ちてきた島から降りてくる「もう一人のあなた」。
// ・近くのプレイヤー（写し元）の装備をそのまま写して持つ（武器・盾・防具。倒しても落とさない）。
// ・写し元の武器で戦い方を変える：近接は詰めて斬る、銃は八界風記の銃のように連射とリロード、
//   弓や杖は間合いを取って撃つ、天蓋の武具は同じ技（居合・叩きつけ・影渡り……）を使う。
// ・写し元の装備が強いほど固く、痛い。防具が固い相手には、そのぶん防具を通す傷で返す。
// ・プレイヤーの攻め方を学ぶ：撃ってくれば詰め、斬ってくれば構えて弾き、技を使えば横へかわす。
// 決まりごとは core/ura_core.js。
import { system, world } from '@minecraft/server';
import { GUN_STYLE, URA_BODY_HP, counterPlan, mirrorStats, styleOf } from './core/ura_core.js';
import { getStory } from './store.js';
import { dim } from './common.js';

export const URA = 'tengai:ura_self';
const MIRROR_KEY = 'tengai:mirror_of';
const SLOTS = [
  ['Mainhand', 'mainhand', 'slot.weapon.mainhand'], ['Offhand', 'offhand', 'slot.weapon.offhand'],
  ['Head', 'head', 'slot.armor.head'], ['Chest', 'chest', 'slot.armor.chest'], ['Legs', 'legs', 'slot.armor.legs'], ['Feet', 'feet', 'slot.armor.feet'],
];
const DIMS = ['minecraft:overworld', 'minecraft:nether', 'minecraft:the_end'];
const mirrors = new Map(); // entity.id -> 状態
let tick = 0;

const valid = e => { try { return !!e && e.isValid; } catch { return false; } };
const fx = (d, id, loc) => { try { d.spawnParticle(id, loc); } catch { /* 演出だけ */ } };
const snd = (d, id, loc, pitch = 1, volume = 1) => { try { d.playSound(id, loc, { pitch, volume }); } catch { /* 音だけ */ } };
const mid = e => ({ x: e.location.x, y: e.location.y + 1, z: e.location.z });
function hp(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }
function say(st, text) {
  try {
    for (const p of st.entity.dimension.getPlayers({ location: st.entity.location, maxDistance: 48 })) p.sendMessage(`§5${st.entity.nameTag ?? '裏の自分'}§r ${text}`);
  } catch { /* 言えない */ }
}
function bar(p, text) { try { p.onScreenDisplay.setActionBar(text); } catch { /* 表示できない */ } }

// 防具を通す傷。v2.2.3: 体力を直接減らす代わりに magic で落とす——
// 防具では減らず、衝撃吸収（黄色いハート）は消費され、不死のトーテムも本物どおり働く。
function pierceHit(v, amount, src) {
  if (!valid(v) || !(amount > 0)) return;
  try { v.applyDamage(amount, valid(src) ? { cause: 'magic', damagingEntity: src } : { cause: 'magic' }); return; } catch { /* 通じない */ }
  const h = hp(v);
  if (h && h.currentValue > amount + 0.5) { try { h.setCurrentValue(h.currentValue - amount); } catch { /* 減らせない */ } }
}
// 鏡の一撃：ふつうの傷（防具で減る）＋防具を通す傷
function strike(st, v, mult = 1) {
  if (!valid(v)) return;
  const dmg = st.stats.dmg * mult;
  try { v.applyDamage(dmg, { cause: 'entityAttack', damagingEntity: st.entity }); } catch { /* 当たらない */ }
  if (v.typeId === 'minecraft:player') system.run(() => { if (valid(v) && valid(st.entity)) pierceHit(v, dmg * st.stats.pierce, st.entity); });
}

// ---- 写す --------------------------------------------------------------------
function readGear(p) {
  const items = {};
  let enchant = 0;
  try {
    const eq = p.getComponent('minecraft:equippable');
    for (const [slot, key] of SLOTS) {
      const it = eq?.getEquipment(slot);
      if (!it) continue;
      items[key] = it.typeId;
      try { for (const en of it.getComponent('minecraft:enchantable')?.getEnchantments() ?? []) enchant += en.level ?? 0; } catch { /* なし */ }
    }
  } catch { /* 読めない */ }
  return { items, enchant };
}

function wear(e, items) {
  for (const [, key, slot] of SLOTS) {
    const id = items[key];
    try { e.runCommand(id ? `replaceitem entity @s ${slot} 0 ${id}` : `replaceitem entity @s ${slot} 0 air`); } catch { /* 持てないもの */ }
  }
}

function copyFrom(st, p, { quiet = false } = {}) {
  const { items, enchant } = readGear(p);
  const sig = JSON.stringify(items);
  if (sig === st.sig) return;
  const first = !st.sig;
  st.sig = sig;
  st.items = items;
  const h = hp(st.entity);
  const ratio = h ? h.currentValue / Math.max(1, h.effectiveMax) : 1;
  st.stats = mirrorStats(items, enchant, getStory().cycle ?? 1);
  st.form = styleOf(items.mainhand);
  st.shield = /shield/.test(items.offhand ?? '');
  st.ammo = GUN_STYLE[st.form.gun]?.mag ?? 0;
  wear(st.entity, items);
  try { st.entity.triggerEvent(st.form.style === 'gun' || st.form.style === 'ranged' ? 'tengai:style_ranged' : 'tengai:style_melee'); } catch { /* 変えられない */ }
  if (h) try { h.setCurrentValue(Math.max(1, Math.round(h.effectiveMax * ratio))); } catch { /* 戻せない */ }
  if (quiet) return;
  const how = { gun: '同じ銃を構えた', ranged: '同じ得物で狙いを定めた', arm: '同じ天蓋の武具を抜いた', melee: '同じ武器を握った' }[st.form.style];
  say(st, first ? `§7「その装備、その癖――全部知っている」§8（${how}）` : `§7が持ち替えた。§8（${how}）`);
}

export function mirrorPlayer(e, p) {
  if (!valid(e)) return;
  const st = { entity: e, who: p?.id, whoName: p?.name, cd: {}, hits: { rangedHits: 0, meleeHits: 0, skillUses: 0 }, burst: 0, reloadUntil: 0, healed: false };
  mirrors.set(e.id, st);
  try { if (p) e.setDynamicProperty(MIRROR_KEY, p.name); } catch { /* 覚えられない */ }
  const src = p ?? nearestPlayer(e, 64);
  if (src) copyFrom(st, src);
  else st.stats = mirrorStats({}, 0, getStory().cycle ?? 1), st.form = styleOf(undefined);
  return st;
}

function nearestPlayer(e, r) {
  try { return e.dimension.getPlayers({ location: e.location, maxDistance: r, closest: 1 })[0]; } catch { return undefined; }
}
function source(st) {
  const e = st.entity;
  try {
    const p = world.getAllPlayers().find(x => x.id === st.who || x.name === st.whoName);
    if (p && p.dimension.id === e.dimension.id) {
      const dx = p.location.x - e.location.x, dz = p.location.z - e.location.z;
      if (dx * dx + dz * dz < 80 * 80) return p;
    }
  } catch { /* 探せない */ }
  return nearestPlayer(e, 48);
}

// ---- 技 ----------------------------------------------------------------------
const ready = (st, k) => (st.cd[k] ?? 0) <= tick;
const cool = (st, k, t) => { st.cd[k] = tick + t; };
function dirTo(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / l, y: dy / l, z: dz / l, len: l };
}
function blinkTo(st, at, r = 2) {
  const e = st.entity;
  const a = Math.random() * Math.PI * 2;
  const to = { x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r };
  fx(e.dimension, 'minecraft:basic_portal_particle', mid(e));
  try { e.teleport(to, { facingLocation: at, checkForBlocks: true }); } catch { try { e.teleport(at); } catch { /* 動けない */ } }
  fx(e.dimension, 'minecraft:basic_portal_particle', mid(e));
  snd(e.dimension, 'mob.endermen.portal', e.location, 0.7);
}
function around(st, r) {
  try {
    return st.entity.dimension.getEntities({ location: st.entity.location, maxDistance: r, families: ['player'] })
      .concat(st.entity.dimension.getEntities({ location: st.entity.location, maxDistance: r, families: ['tengai_omote'] }));
  } catch { return []; }
}

// 天蓋の武具の技を写す
const SKILLS = {
  iai(st, t) { // 居合：駆け抜けて背後から斬る
    const d = dirTo(st.entity.location, t.location);
    blinkTo(st, { x: t.location.x + d.x * 2, y: t.location.y, z: t.location.z + d.z * 2 }, 0.5);
    strike(st, t, 2.0);
    fx(st.entity.dimension, 'minecraft:critical_hit_emitter', mid(t));
    snd(st.entity.dimension, 'item.trident.riptide_1', st.entity.location, 1.4);
    return 140;
  },
  heaven(st, t) { // 三日月：前方へ長い斬撃
    const e = st.entity, d = dirTo(e.location, t.location);
    for (let i = 1; i <= 14; i += 1.5) fx(e.dimension, 'minecraft:sonic_explosion', { x: e.location.x + d.x * i, y: e.location.y + 1.2, z: e.location.z + d.z * i });
    for (const v of around(st, 15)) {
      const w = dirTo(e.location, v.location);
      if (w.x * d.x + w.z * d.z > 0.85) strike(st, v, 2.4);
    }
    snd(e.dimension, 'mob.warden.sonic_boom', e.location, 1.3);
    return 200;
  },
  slam(st) { // 跳んで叩きつける
    const e = st.entity;
    try { e.applyImpulse({ x: 0, y: 0.9, z: 0 }); } catch { /* 跳べない */ }
    system.runTimeout(() => {
      if (!valid(e)) return;
      fx(e.dimension, 'minecraft:smash_ground_particle_center', e.location);
      snd(e.dimension, 'mace.heavy_smash_ground', e.location, 0.8);
      for (const v of around(st, 4.5)) { strike(st, v, 1.6); try { v.applyKnockback({ x: 0, z: 0 }, 0.8); } catch { /* 浮かない */ } }
    }, 14);
    return 160;
  },
  meteor(st, t) { // 星落とし：相手のまわりへ 3 つ
    const e = st.entity;
    for (let i = 0; i < 3; i++) {
      const at = { x: t.location.x + (Math.random() - 0.5) * 6, y: t.location.y, z: t.location.z + (Math.random() - 0.5) * 6 };
      for (let y = 12; y > 0; y -= 3) system.runTimeout(() => fx(e.dimension, 'minecraft:basic_flame_particle', { x: at.x, y: at.y + y, z: at.z }), 12 - y + i * 6);
      system.runTimeout(() => {
        if (!valid(e)) return;
        fx(e.dimension, 'minecraft:huge_explosion_emitter', at);
        snd(e.dimension, 'random.explode', at, 0.8);
        for (const v of e.dimension.getEntities({ location: at, maxDistance: 3.5, families: ['player'] })) { strike(st, v, 1.3); try { v.setOnFire(4, true); } catch { /* 燃えない */ } }
      }, 16 + i * 6);
    }
    return 260;
  },
  guard(st) { // 甲羅の構え：4 秒、傷を大きく減らして半分返す
    st.guardUntil = tick + 80;
    fx(st.entity.dimension, 'minecraft:totem_particle', mid(st.entity));
    snd(st.entity.dimension, 'item.shield.block', st.entity.location, 0.6);
    say(st, '§7が甲羅の構えをとった。§8（いま斬っても返される）');
    return 300;
  },
  lance(st, t) { // 灰燼の突き：一直線
    const e = st.entity, d = dirTo(e.location, t.location);
    for (let i = 1; i <= 12; i++) fx(e.dimension, 'minecraft:basic_flame_particle', { x: e.location.x + d.x * i, y: e.location.y + 1.1, z: e.location.z + d.z * i });
    try { e.applyImpulse({ x: d.x * 1.4, y: 0.1, z: d.z * 1.4 }); } catch { /* 動けない */ }
    for (const v of around(st, 12)) {
      const w = dirTo(e.location, v.location);
      if (w.x * d.x + w.z * d.z > 0.9) { strike(st, v, 1.8); try { v.setOnFire(5, true); } catch { /* 燃えない */ } }
    }
    snd(e.dimension, 'item.trident.throw', e.location, 0.7);
    return 140;
  },
  whirl(st) { // 渦：引き寄せて刈る
    const e = st.entity;
    for (const v of around(st, 8)) {
      const d = dirTo(v.location, e.location);
      try { v.applyKnockback({ x: d.x * 1.2, z: d.z * 1.2 }, 0.2); } catch { /* 動かない */ }
    }
    system.runTimeout(() => {
      if (!valid(e)) return;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) fx(e.dimension, 'minecraft:water_splash_particle_manual', { x: e.location.x + Math.cos(a) * 3, y: e.location.y + 1, z: e.location.z + Math.sin(a) * 3 });
      for (const v of around(st, 4)) strike(st, v, 1.6);
      snd(e.dimension, 'item.trident.riptide_3', e.location, 0.8);
    }, 10);
    return 240;
  },
  shadow(st, t) { // 影渡り：背後に回って二連
    const look = t.getViewDirection?.() ?? { x: 0, z: 1 };
    blinkTo(st, { x: t.location.x - look.x * 1.6, y: t.location.y, z: t.location.z - look.z * 1.6 }, 0.2);
    strike(st, t, 1.3);
    system.runTimeout(() => { if (valid(st.entity) && valid(t)) strike(st, t, 1.3); }, 6);
    return 100;
  },
  bolt(st, t) { // 裏鏡の矢：3 本
    for (let i = 0; i < 3; i++) system.runTimeout(() => { if (valid(st.entity) && valid(t)) beamShot(st, t, 0.9, 'minecraft:end_chest', 0.04); }, i * 6);
    return 60;
  },
  mirror(st, t) { // 近接の写し：踏み込んで薙ぎ払う
    const e = st.entity, d = dirTo(e.location, t.location);
    try { e.applyImpulse({ x: d.x * 1.1, y: 0.15, z: d.z * 1.1 }); } catch { /* 動けない */ }
    system.runTimeout(() => {
      if (!valid(e)) return;
      fx(e.dimension, 'minecraft:critical_hit_emitter', mid(e));
      snd(e.dimension, 'game.player.attack.strong', e.location, 0.8);
      for (const v of around(st, 3.6)) strike(st, v, 1.5);
    }, 6);
    return 120;
  },
  volley(st, t) { // 弓の写し：3 連射
    for (let i = 0; i < 3; i++) system.runTimeout(() => { if (valid(st.entity) && valid(t)) beamShot(st, t, 0.8, 'minecraft:basic_crit_particle', 0.05); }, i * 5);
    snd(st.entity.dimension, 'random.bow', st.entity.location, 0.8);
    return 80;
  },
};

// 撃つ（弾道は目に見える線。ブロックに当たれば止まる）
function beamShot(st, t, mult, particle, spread = 0.05, blast = 0) {
  const e = st.entity;
  let from;
  try { from = e.getHeadLocation(); } catch { from = mid(e); }
  const to = { x: t.location.x, y: t.location.y + 1.1, z: t.location.z };
  const d = dirTo(from, to);
  const dir = { x: d.x + (Math.random() - 0.5) * spread * 2, y: d.y + (Math.random() - 0.5) * spread, z: d.z + (Math.random() - 0.5) * spread * 2 };
  let reach = d.len;
  try {
    const hit = e.dimension.getBlockFromRay(from, dir, { maxDistance: d.len, includeLiquidBlocks: false, includePassableBlocks: false });
    if (hit) reach = Math.hypot(hit.block.x + 0.5 - from.x, hit.block.y + 0.5 - from.y, hit.block.z + 0.5 - from.z);
  } catch { /* 調べられない */ }
  for (let i = 1; i < reach; i += 1.2) fx(e.dimension, particle, { x: from.x + dir.x * i, y: from.y + dir.y * i, z: from.z + dir.z * i });
  if (reach + 0.8 < d.len) return false;
  const miss = Math.hypot(dir.x - d.x, dir.z - d.z) * d.len;
  if (miss > 1.1) return false;
  if (blast) {
    fx(e.dimension, 'minecraft:large_explosion', to);
    snd(e.dimension, 'random.explode', to, 1.2, 0.7);
    for (const v of e.dimension.getEntities({ location: to, maxDistance: blast, families: ['player'] })) strike(st, v, mult);
  } else strike(st, t, mult);
  return true;
}

function fireGun(st, t) {
  const g = GUN_STYLE[st.form.gun];
  if (!g) return;
  if (st.reloadUntil > tick) return;
  if (st.ammo <= 0) {
    st.reloadUntil = tick + g.reload;
    st.ammo = g.mag;
    snd(st.entity.dimension, 'crossbow.loading.middle', st.entity.location, 0.8);
    for (const p of st.entity.dimension.getPlayers({ location: st.entity.location, maxDistance: 32 })) bar(p, `§d${st.entity.nameTag ?? '裏の自分'}§7 がリロードしている――§e今が好機`);
    return;
  }
  if (!ready(st, 'shot')) return;
  const shots = Math.min(g.burst, st.ammo);
  for (let i = 0; i < shots; i++) {
    system.runTimeout(() => {
      if (!valid(st.entity) || !valid(t)) return;
      for (let k = 0; k < (g.pellets ?? 1); k++) beamShot(st, t, g.mult, 'minecraft:basic_crit_particle', g.spread, g.blast ?? 0);
      fx(st.entity.dimension, 'minecraft:critical_hit_emitter', st.entity.getHeadLocation?.() ?? mid(st.entity));
      snd(st.entity.dimension, g.mult >= 2 ? 'firework.large_blast' : 'firework.blast', st.entity.location, g.mult >= 2 ? 0.6 : 1.4, 0.8);
    }, i * g.gap);
  }
  st.ammo -= shots;
  cool(st, 'shot', Math.max(g.gap * shots + 10, 18));
}

// ---- 考える --------------------------------------------------------------------
function think(st) {
  const e = st.entity;
  const p = source(st);
  if (p && tick % 200 === 0) copyFrom(st, p);
  const t = p;
  if (!t || !st.stats) return;
  const d = dirTo(e.location, t.location);
  const plan = counterPlan(st.hits);
  // 学んだ手
  if (plan === 'close_in' && d.len > 6 && ready(st, 'close')) {
    blinkTo(st, t.location, 2.5);
    say(st, '§7「撃ち合いで勝てると思ったか」');
    cool(st, 'close', 140);
  } else if (plan === 'parry' && d.len < 5 && ready(st, 'parry')) {
    st.parryUntil = tick + 24;
    fx(e.dimension, 'minecraft:critical_hit_emitter', mid(e));
    snd(e.dimension, 'item.shield.block', e.location, 1.6);
    bar(t, '§e裏の自分が構えた！ §7― 斬れば弾かれる');
    cool(st, 'parry', 120);
  } else if (plan === 'sidestep' && d.len < 8 && ready(st, 'side')) {
    const s = Math.random() < 0.5 ? 1 : -1;
    try { e.applyImpulse({ x: -d.z * s * 1.1, y: 0.25, z: d.x * s * 1.1 }); } catch { /* 動けない */ }
    cool(st, 'side', 80);
  }
  // 体力が減ったら一度だけ回復する（写し元と同じように、薬を飲む）
  const h = hp(e);
  if (h && !st.healed && h.currentValue / h.effectiveMax < 0.35) {
    st.healed = true;
    try { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + h.effectiveMax * 0.25)); } catch { /* 戻せない */ }
    fx(e.dimension, 'minecraft:heart_particle', mid(e));
    snd(e.dimension, 'random.drink', e.location);
    say(st, '§7が薬を飲んだ。§8（あなたがそうするように）');
  }
  // 戦い方
  if (st.form.style === 'gun') {
    if (d.len < 5 && ready(st, 'back')) { try { e.applyImpulse({ x: -d.x * 0.9, y: 0.2, z: -d.z * 0.9 }); } catch { /* 動けない */ } cool(st, 'back', 30); }
    if (d.len < 40) fireGun(st, t);
    return;
  }
  const skill = SKILLS[st.form.skill] ?? SKILLS.mirror;
  const reach = st.form.style === 'ranged' ? 24 : ['iai', 'shadow', 'heaven', 'lance', 'meteor'].includes(st.form.skill) ? 14 : 5;
  if (d.len <= reach && ready(st, 'skill')) {
    cool(st, 'skill', skill(st, t) ?? 120);
    st.hits.skillUses = Math.max(0, st.hits.skillUses - 1);
    return;
  }
  // ふだんの一撃（写し元の武器と同じ痛さ）
  if (st.form.style !== 'ranged' && d.len <= 3.3 && ready(st, 'hit')) {
    strike(st, t, 1);
    fx(e.dimension, 'minecraft:critical_hit_emitter', mid(t));
    snd(e.dimension, 'game.player.attack.strong', e.location, 0.9, 0.8);
    cool(st, 'hit', 12);
  } else if (st.form.style !== 'ranged' && d.len > 7 && ready(st, 'dash')) {
    try { e.applyImpulse({ x: d.x * 1.2, y: 0.25, z: d.z * 1.2 }); } catch { /* 動けない */ }
    cool(st, 'dash', 50);
  }
}

// ---- 当たる・当てられる ------------------------------------------------------------
function onHurtBefore(ev) {
  const st = mirrors.get(ev.hurtEntity?.id);
  if (!st?.stats) return;
  const src = ev.damageSource;
  const att = src?.damagingEntity;
  const projectile = src?.cause === 'projectile' || !!src?.damagingProjectile;
  if (!projectile && att && (st.parryUntil ?? 0) > tick) {
    ev.cancel = true;
    system.run(() => {
      if (!valid(st.entity) || !valid(att)) return;
      strike(st, att, 1.2);
      try { att.applyKnockback({ x: att.location.x - st.entity.location.x, z: att.location.z - st.entity.location.z }, 0.3); } catch { /* 飛ばない */ }
      fx(st.entity.dimension, 'minecraft:critical_hit_emitter', mid(st.entity));
      snd(st.entity.dimension, 'item.shield.block', st.entity.location, 1.4);
    });
    return;
  }
  // 写した盾：正面からの近接を 35% で防ぐ
  if (st.shield && !projectile && att && Math.random() < 0.35) {
    const v = st.entity.getViewDirection?.();
    const w = dirTo(st.entity.location, att.location);
    if (v && v.x * w.x + v.z * w.z > 0.3) {
      ev.cancel = true;
      system.run(() => snd(st.entity.dimension, 'item.shield.block', st.entity.location));
      return;
    }
  }
  let dmg = ev.damage * st.stats.scale;
  if ((st.guardUntil ?? 0) > tick) {
    dmg *= 0.2;
    if (att && !projectile) { const back = ev.damage * 0.3 * st.stats.scale; system.run(() => { if (valid(att)) pierceHit(att, Math.min(8, back * 4), st.entity); }); }
  }
  ev.damage = Math.min(dmg, URA_BODY_HP * st.stats.hitCap);
}

function onHurtAfter({ hurtEntity, damageSource }) {
  const st = mirrors.get(hurtEntity?.id);
  if (!st) return;
  const src = damageSource?.damagingEntity;
  if (src?.typeId !== 'minecraft:player') return;
  if (damageSource.cause === 'projectile' || damageSource.damagingProjectile) st.hits.rangedHits++;
  else if (damageSource.cause === 'entityAttack') st.hits.meleeHits++;
  else st.hits.skillUses++;
  // 少しずつ忘れる（最近の攻め方に合わせる）
  if ((st.hits.rangedHits + st.hits.meleeHits) > 12) { st.hits.rangedHits *= 0.6; st.hits.meleeHits *= 0.6; }
}

function adopt(e) {
  if (mirrors.has(e.id)) return;
  let name;
  try { name = e.getDynamicProperty(MIRROR_KEY); } catch { /* なし */ }
  const p = name ? world.getAllPlayers().find(x => x.name === name) : undefined;
  const st = mirrorPlayer(e, p);
  if (st && name) st.whoName = name;
}

function loop() {
  tick = system.currentTick;
  for (const [id, st] of mirrors) {
    if (!valid(st.entity)) { mirrors.delete(id); continue; }
    try { think(st); } catch { /* 次の回 */ }
  }
}
function scan() {
  for (const d of DIMS) {
    try { for (const e of dim(d).getEntities({ type: URA })) adopt(e); } catch { /* 読み込まれていない */ }
  }
}

export function uraStats(id) { return mirrors.get(id); }

export function initUraSelf() {
  system.runInterval(loop, 5);
  system.runInterval(scan, 100);
  world.afterEvents.entityHurt.subscribe(ev => { try { onHurtAfter(ev); } catch { /* 次の回 */ } });
  try {
    world.beforeEvents.entityHurt?.subscribe(ev => { try { onHurtBefore(ev); } catch { /* 次の回 */ } }, { entityFilter: { families: ['tengai_ura'] } });
  } catch { /* 古い版では強さの写しが効かない */ }
}
