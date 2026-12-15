// 図鑑の敵を動かす（v1.3.0）。
// ・出す：種族（core/bestiary.js）を体のエンティティ tengai:b_<体> に入れ、体力・攻撃・速さ・大きさの段と、
//   皮（テクスチャ）・色をプロパティで切り替える。素性は動的プロパティ tengai:sp に保存する
// ・能力：当てたときの効果、自分から使う技（クールダウン付き）、ずっと続く性質、倒れたときの効果
// ・形態変化：体力の割合で姿（皮・色・大きさ）と能力が変わる。別の体に化けるものもある
// ・虚ろ人の盗み：プレイヤーが置いたブロックを盗み、天喰いのもとへ運ぶ（倒せば取り返せる）
// ・八界風記：将と災厄を scriptevent で知らせ、体幹（ポイズ）の大きい敵として扱ってもらう
import { ItemStack, system, world } from '@minecraft/server';
import {
  BODIES, HIT_CAP, RANKS, SPECIES, SPECIES_BY_ID, bodyEntity, bodyOfEntity, buildStats, decodeIdentity, displayName,
  encodeIdentity, formFor, pickSpecies, rollAffixes, rollRank,
 playerHitCeiling,
} from './core/bestiary.js';
import { gearPoints, pierceExtra, spawnTier, tierFromPoints } from './core/balance.js';
import { NETHER, OVERWORLD, TAG, THE_END, dist2, findSpot, isStoryDim, perm, surfaceY } from './common.js';
import { getSettings, getStory, getWorld } from './store.js';
import { hakkaiPresent } from './hakkai_link.js';
import { enqueue, forgetRecent, nearWardAt, recentPlacedNear } from './destruction.js';
import { regionEvent } from './world_change.js';

export const SP_KEY = 'tengai:sp';
const FAMILY = 'tengai_bestiary';
const RANK_COLOR = Object.freeze({ z: '§7', e: '§e', c: '§6', d: '§c§l' });
const RANK_INDEX = Object.freeze({ z: 0, e: 1, c: 2, d: 3 });
const ROLE_UNIT = Object.freeze({ inf: 'inf', archer: 'inf', sky: 'sky', siege: 'siege', caster: 'caster' });
const DIMS = [OVERWORLD, NETHER, THE_END];

const live = new Map(); // entity.id -> 状態
const bossCooldown = { c: 0, d: 0 };
let tick = 0;
let round = 0;

// ---- 小さな道具 -------------------------------------------------------------
const rnd = (a, b) => a + Math.random() * (b - a);
const valid = e => { try { return !!e && e.isValid; } catch { return false; } };
const len2 = (x, z) => Math.sqrt(x * x + z * z) || 1;
function fx(dimension, id, loc) { try { dimension.spawnParticle(id, loc); } catch { /* 演出 */ } }
function snd(dimension, id, loc, pitch = 1, volume = 1) {
  try { dimension.playSound(id, loc, { pitch, volume }); } catch { /* 音なし */ }
}
// 試験のときだけ、握りつぶした例外を集める（ゲームでは何もしない）
function dbg(err) { try { globalThis.__tengaiDebugErrors?.push(err); } catch { /* なし */ } }
function trig(e, ev) { try { e.triggerEvent(ev); return true; } catch (err) { dbg(err); return false; } }
function prop(e, k, v) { try { e.setProperty(k, v); } catch (err) { dbg(err); } }
function effect(target, id, ticks, amp = 0) {
  try { target.addEffect(id, Math.max(1, Math.round(ticks)), { amplifier: Math.max(0, amp | 0), showParticles: true }); } catch { /* 効かない相手 */ }
}
function hp(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }
function hurt(target, amount, source, cause = 'entityAttack') {
  if (!(amount > 0) || !valid(target)) return;
  // v2.2.6 プレイヤーへの一撃は体力の半分まで（満タンからの一撃死はない）
  if (isPlayer(target)) {
    try { amount = Math.min(amount, playerHitCeiling(hp(target)?.effectiveMax ?? 20)); } catch { /* 上限はなし */ }
  }
  try { target.applyDamage(amount, { cause, damagingEntity: source }); } catch {
    try { target.applyDamage(amount); } catch { /* 当たらない */ }
  }
}
function healSelf(e, amount) {
  const h = hp(e);
  if (!h) return;
  try { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + amount)); } catch { /* 回復できない */ }
}
function isPlayer(e) { try { return e?.typeId === 'minecraft:player'; } catch { return false; } }
function playable(p) {
  try { const m = p.getGameMode(); return m !== 'Creative' && m !== 'Spectator' && m !== 'creative' && m !== 'spectator'; } catch { return true; }
}
function center(e) { const l = e.location; return { x: l.x, y: l.y + 1, z: l.z }; }

// 相手：近くの遊んでいるプレイヤー（最後に殴ってきた相手を優先）
function findTarget(st, range) {
  const e = st.entity;
  if (valid(st.lastAttacker) && st.lastAttacker.dimension.id === e.dimension.id && dist2(st.lastAttacker.location, e.location) < range * range
    && (!isPlayer(st.lastAttacker) || playable(st.lastAttacker))) return st.lastAttacker;
  try {
    const list = e.dimension.getPlayers({ location: e.location, maxDistance: range }).filter(playable);
    let best, bd = Infinity;
    for (const p of list) { const d = dist2(p.location, e.location); if (d < bd) { bd = d; best = p; } }
    return best;
  } catch { return undefined; }
}
function allies(st, r) {
  try {
    return st.entity.dimension.getEntities({ location: st.entity.location, maxDistance: r, families: [FAMILY] })
      .filter(o => o.id !== st.entity.id && live.get(o.id)?.species.faction === st.species.faction);
  } catch { return []; }
}
function playersNear(e, r) {
  try { return e.dimension.getPlayers({ location: e.location, maxDistance: r }).filter(playable); } catch { return []; }
}
function say(e, text, r = 64) {
  for (const p of playersNear(e, r)) { try { p.sendMessage(text); } catch { /* 抜けた */ } }
}

// ---- 装備の段 ---------------------------------------------------------------
const tierCache = new Map();
const SLOTS = [['Mainhand', 'mainhand'], ['Offhand', 'offhand'], ['Head', 'head'], ['Chest', 'chest'], ['Legs', 'legs'], ['Feet', 'feet']];
export function playerTier(p) {
  const c = tierCache.get(p.id);
  if (c && tick - c.at < 200) return c.tier;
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
  const tier = tierFromPoints(gearPoints(items, enchant));
  tierCache.set(p.id, { at: tick, tier });
  return tier;
}
export function tierAt(dimension, loc) {
  let tiers = [];
  try { tiers = dimension.getPlayers({ location: loc, maxDistance: 72 }).map(playerTier); } catch { /* なし */ }
  return spawnTier(tiers, getStory().chapter ?? 0);
}

// ---- 出す -------------------------------------------------------------------
export function habAt(dimension, loc) {
  if (dimension.id === NETHER) return 'n';
  if (dimension.id === THE_END) return 'e';
  const cycle = getStory().cycle ?? 1;
  if (loc.y < 0 || (cycle >= 2 && Math.random() < 0.35)) return 'd';
  return 'o';
}

// 将・災厄はしばらく間を空ける（近くにもういるときも出さない）
export function bossAllowed(rank, dimension, loc) {
  if (rank !== 'c' && rank !== 'd') return true;
  if (tick < bossCooldown[rank]) return false;
  for (const st of live.values()) {
    if ((st.species.rank === 'c' || st.species.rank === 'd') && valid(st.entity)
      && st.entity.dimension.id === dimension.id && dist2(st.entity.location, loc) < 128 * 128) return false;
  }
  return true;
}

/**
 * 種族を出す。opts: { affixes, tier, cycle, form, child（分裂・召喚で出た子。分裂も召喚もしない）, hpRatio, rank }
 */
export function spawnSpecies(dimension, loc, species, opts = {}) {
  if (!species) return undefined;
  let e;
  try { e = dimension.spawnEntity(bodyEntity(species.body), loc); } catch { return undefined; }
  const story = getStory();
  const st = {
    entity: e, species,
    affixes: opts.affixes ?? rollAffixes(species, story.chapter ?? 0, story.cycle ?? 1),
    tier: opts.tier ?? tierAt(dimension, loc),
    cycle: opts.cycle ?? story.cycle ?? 1,
    form: opts.form ?? 0,
    child: !!opts.child,
    cd: {}, gcd: 0, undying: false, enraged: false, summons: new Set(), carry: [], born: tick,
  };
  try { e.addTag(TAG); } catch { /* 印なし */ }
  setup(e, st, { first: true, hpRatio: opts.hpRatio });
  if (species.rank === 'c' || species.rank === 'd') {
    bossCooldown[species.rank] = tick + (species.rank === 'd' ? 20 * 60 * 18 : 20 * 60 * 5);
    announceBoss(st);
  }
  return e;
}

// 地域の出現計画の 1 行（kind）から種族を選んで出す
const KIND_PICK = Object.freeze({
  inf: { faction: 'han', role: 'inf' }, archer: { faction: 'han', role: 'archer' }, sky: { faction: 'han', role: 'sky' },
  siege: { faction: 'han', role: 'siege' }, caster: { faction: 'han', role: 'caster' },
  minion: { faction: 'kui' }, enderman: { faction: 'kui', role: 'minion' },
});
export function spawnForKind(dimension, loc, kind, { allowBoss = true } = {}) {
  const pick = KIND_PICK[kind];
  if (!pick) return undefined;
  const story = getStory();
  const chapter = story.chapter ?? 0;
  let rank = rollRank(chapter, Math.random, { allowBoss });
  if (!bossAllowed(rank, dimension, loc)) rank = Math.random() < 0.7 ? 'z' : 'e';
  const species = pickSpecies({ ...pick, hab: habAt(dimension, loc), chapter, rank });
  return spawnSpecies(dimension, loc, species);
}

// 体力のバー（tools/tengai_bestiary_gen.py の boss_bar_group と同じ名前）
export function bossBarEvent(speciesId, form = 0) { return `tengai:bar_${speciesId}_${form}`; }

// 見た目と強さを体に入れる
function setup(e, st, { first = false, hpRatio } = {}) {
  const s = buildStats(st.species, st.affixes, { tier: st.tier, cycle: st.cycle, form: st.form });
  const old = st.stats;
  st.stats = s;
  const h = hp(e);
  const ratio = hpRatio ?? (h && h.effectiveMax > 0 ? h.currentValue / h.effectiveMax : 1);
  const boss = st.species.rank === 'c' || st.species.rank === 'd';
  if (first) {
    trig(e, `tengai:${st.species.faction === 'kui' ? 'kui' : 'han'}${boss ? '_boss' : ''}`);
    if (boss) trig(e, 'tengai:persist');
    if (s.fireproof) trig(e, 'tengai:fireproof');
    prop(e, 'tengai:rank', RANK_INDEX[st.species.rank] ?? 0);
  }
  if (!old || old.hpStep !== s.hpStep) trig(e, `tengai:hp_${s.hpStep}`);
  if (!old || old.atkStep !== s.atkStep) trig(e, `tengai:atk_${s.atkStep}`);
  if (s.spdStep >= 0 && (!old || old.spdStep !== s.spdStep)) trig(e, `tengai:spd_${s.spdStep}`);
  if (!old || old.sizeStep !== s.sizeStep) trig(e, `tengai:size_${s.sizeStep}`);
  if (old && !old.fireproof && s.fireproof) trig(e, 'tengai:fireproof');
  prop(e, 'tengai:skin', s.skinSlot);
  prop(e, 'tengai:tr', s.tint[0]); prop(e, 'tengai:tg', s.tint[1]); prop(e, 'tengai:tb', s.tint[2]);
  // v1.4.0：種族と形態の色は専用のテクスチャに描き込んである。重ねる色は部位（特性）の気配だけにする
  prop(e, 'tengai:ta', st.affixes.length ? Math.min(0.28, 0.1 * st.affixes.length) : 0);
  st.ab = new Map(s.abilities.map(a => [a.id === 'summon' || a.id === 'volley' || a.id === 'split' ? `${a.id}:${a.args[0]}` : a.id, a]));
  st.has = id => s.abilities.some(a => a.id === id);
  st.arg = (id, d = 1) => { const a = s.abilities.find(x => x.id === id); return a ? Number(a.args.at(-1) ?? d) || d : 0; };
  try { e.nameTag = `${RANK_COLOR[st.species.rank] ?? ''}${displayName(st.species, st.affixes, st.form)}`; } catch { /* 名前なし */ }
  // v1.5.0：体力のバーは種族と形態ごとの名前入り（名前なしのバーは「不明」のまま変わらなかった）
  if (boss) {
    const bar = bossBarEvent(st.species.id, st.form);
    if (st.bar !== bar && trig(e, bar)) st.bar = bar;
  }
  try { e.setDynamicProperty(SP_KEY, encodeIdentity({ id: st.species.id, affixes: st.affixes, tier: st.tier, form: st.form }) + (st.child ? '|c' : '')); } catch { /* 保存できない */ }
  live.set(e.id, st);
  // 体力の段を変えたあと、割合を保つ（同じティックでは最大値が変わっていないことがあるので、少し後で）
  system.runTimeout(() => {
    const hh = hp(e);
    if (!hh || !valid(e)) return;
    try { hh.setCurrentValue(Math.max(1, Math.round(hh.effectiveMax * Math.min(1, ratio)))); } catch { /* 変えられない */ }
  }, 2);
}

// 保存された素性から戻す（読み込み・ワールドを開き直したとき）。素性がなければ（卵・/summon）その体の種族を選ぶ
function adopt(e) {
  if (live.has(e.id)) return live.get(e.id);
  const body = bodyOfEntity(e.typeId);
  if (!body) return undefined;
  let raw;
  try { raw = e.getDynamicProperty(SP_KEY); } catch { raw = undefined; }
  const id = decodeIdentity(raw);
  if (id) {
    const st = {
      entity: e, species: SPECIES_BY_ID[id.id], affixes: id.affixes, tier: id.tier, cycle: getStory().cycle ?? 1, form: id.form,
      child: String(raw).endsWith('|c'), cd: {}, gcd: 0, undying: false, enraged: false, summons: new Set(), carry: [], born: tick,
    };
    const s = buildStats(st.species, st.affixes, { tier: st.tier, cycle: st.cycle, form: st.form });
    st.stats = s;
    st.ab = new Map(s.abilities.map(a => [a.id === 'summon' || a.id === 'volley' || a.id === 'split' ? `${a.id}:${a.args[0]}` : a.id, a]));
    st.has = k => s.abilities.some(a => a.id === k);
    st.arg = (k, d = 1) => { const a = s.abilities.find(x => x.id === k); return a ? Number(a.args.at(-1) ?? d) || d : 0; };
    live.set(e.id, st);
    if (st.species.rank === 'c' || st.species.rank === 'd') announceBoss(st);
    return st;
  }
  const pool = SPECIES.filter(s => s.body === body && s.spawn !== false);
  if (!pool.length) return undefined;
  const species = pool[Math.floor(Math.random() * pool.length)];
  const story = getStory();
  const st = {
    entity: e, species, affixes: rollAffixes(species, story.chapter ?? 0, story.cycle ?? 1), tier: tierAt(e.dimension, e.location),
    cycle: story.cycle ?? 1, form: 0, child: false, cd: {}, gcd: 0, undying: false, enraged: false, summons: new Set(), carry: [], born: tick,
  };
  try { e.addTag(TAG); } catch { /* 印なし */ }
  setup(e, st, { first: true, hpRatio: 1 });
  if (species.rank === 'c' || species.rank === 'd') announceBoss(st);
  return st;
}

// ---- 八界風記への知らせ -------------------------------------------------------
function announceBoss(st) {
  if (!hakkaiPresent()) return;
  try {
    system.sendScriptEvent('tengai:boss', JSON.stringify({
      id: st.entity.id, rank: st.species.rank, name: displayName(st.species, st.affixes, st.form),
      poise: st.species.rank === 'd' ? 240 : 150,
    }));
  } catch { /* 送れなくても遊べる */ }
}
function bossGone(id) {
  if (!hakkaiPresent()) return;
  try { system.sendScriptEvent('tengai:boss_end', JSON.stringify({ id })); } catch { /* 送れなくても遊べる */ }
}

// ---- 能力：自分から使う技 -----------------------------------------------------
// [クールダウン（ティック）, 使える距離の最小, 最大]
const ACTIVE = Object.freeze({
  leap: [100, 3, 10], dash: [140, 4, 16], blink: [160, 7, 28], behind: [200, 2, 20], burrow: [260, 3, 18], retreat: [80, 0, 4],
  volley: [130, 4, 30], lightning: [200, 0, 30], meteor: [300, 0, 30], quake: [180, 0, 7], roar: [300, 0, 10], beam: [170, 3, 26],
  fangs: [180, 2, 14], web: [240, 0, 14], icering: [200, 0, 7], flames: [180, 0, 6], pull: [180, 5, 18], gravity: [320, 0, 9],
  smoke: [280, 0, 9], summon: [420, 0, 32], heal: [240, 0, 32], shield: [300, 0, 32], rally: [300, 0, 32], clone: [500, 0, 24],
  eater: [160, 0, 40], thief: [160, 0, 48], fuse: [40, 0, 2.8],
  // 戦技（v1.4.0）
  charge: [170, 0, 6], combo: [130, 0, 5], parry: [240, 0, 8], mark: [240, 4, 32], wave: [260, 0, 12], command: [420, 0, 32],
});

function ready(st, key) { return (st.cd[key] ?? 0) <= tick; }
function cool(st, key, base) {
  const boss = st.species.rank === 'c' || st.species.rank === 'd';
  const m = (boss ? 0.75 : 1) * (st.enraged ? 0.7 : 1) * rnd(0.85, 1.15);
  st.cd[key] = tick + Math.round(base * m);
}
function dirTo(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = len2(dx, dz);
  return { x: dx / l, z: dz / l, d: l };
}
function strike(st, target, mult, cause = 'entityAttack') { hurt(target, st.stats.atk * mult, st.entity, cause); }

const PROJ = Object.freeze({
  arrow: 'minecraft:arrow', fire: 'minecraft:small_fireball', snow: 'minecraft:snowball', trident: 'minecraft:thrown_trident',
  wind: 'minecraft:wind_charge_projectile', spit: 'minecraft:llama_spit',
});
function shoot(st, target, type, speed = 1.6) {
  const e = st.entity;
  const from = { x: e.location.x, y: e.location.y + Math.max(1.2, (BODIES[st.species.body].h * st.stats.scale) * 0.8), z: e.location.z };
  const to = center(target);
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  try {
    const p = e.dimension.spawnEntity(PROJ[type] ?? PROJ.arrow, { x: from.x + dx / l, y: from.y + dy / l, z: from.z + dz / l });
    const c = p.getComponent('minecraft:projectile');
    if (c) {
      c.owner = e;
      c.shoot({ x: dx / l * speed, y: dy / l * speed + l * 0.01, z: dz / l * speed }, { uncertainty: 2 });
    }
  } catch { /* 撃てない */ }
}

function teleportNear(st, loc, r = 3) {
  const e = st.entity;
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = loc.x + Math.cos(a) * r, z = loc.z + Math.sin(a) * r;
    let y = loc.y;
    try {
      const b = e.dimension.getBlock({ x, y, z });
      const up = e.dimension.getBlock({ x, y: y + 1, z });
      if (!b || !up || !b.isAir || !up.isAir) continue;
      const below = e.dimension.getBlock({ x, y: y - 1, z });
      if (below?.isAir) y -= 1;
    } catch { continue; }
    fx(e.dimension, 'minecraft:dragon_destroy_block', center(e));
    snd(e.dimension, 'mob.endermen.portal', e.location);
    try { e.teleport({ x, y, z }, { facingLocation: loc }); } catch { continue; }
    fx(e.dimension, 'minecraft:knockback_roar_particle', { x, y: y + 1, z });
    return true;
  }
  return false;
}

function doActive(st, key, a, target) {
  const id = a.id;
  const e = st.entity;
  const dimension = e.dimension;
  const t = target ? dirTo(e.location, target.location) : { x: 0, z: 0, d: 99 };
  const [cdBase, lo, hi] = ACTIVE[id] ?? [200, 0, 99];
  if (target && (t.d < lo || t.d > hi)) return false;
  const n = Number(a.args.at(-1)) || 1;
  switch (id) {
    case 'leap':
      try { e.applyImpulse({ x: t.x * 0.9, y: 0.45, z: t.z * 0.9 }); } catch { return false; }
      break;
    case 'dash':
      try { e.applyImpulse({ x: t.x * 1.5, y: 0.12, z: t.z * 1.5 }); } catch { return false; }
      fx(dimension, 'minecraft:critical_hit_emitter', center(e));
      system.runTimeout(() => { if (valid(e) && valid(target) && dist2(e.location, target.location) < 9) { strike(st, target, 0.8); knockFrom(e, target, 1.1, 0.35); } }, 8);
      break;
    case 'blink':
      if (!teleportNear(st, target.location, rnd(2, 4))) return false;
      break;
    case 'behind': {
      let v = { x: 0, z: 1 };
      try { const vd = target.getViewDirection(); v = { x: vd.x, z: vd.z }; } catch { /* 前が分からない */ }
      const l = len2(v.x, v.z);
      if (!teleportNear(st, { x: target.location.x - v.x / l * 2, y: target.location.y, z: target.location.z - v.z / l * 2 }, 0.5)) return false;
      break;
    }
    case 'burrow':
      effect(e, 'invisibility', 40);
      fx(dimension, 'minecraft:smash_ground_particle_center', e.location);
      system.runTimeout(() => {
        if (!valid(e) || !valid(target)) return;
        try { e.teleport(target.location); } catch { return; }
        fx(dimension, 'minecraft:smash_ground_particle_center', target.location);
        strike(st, target, 0.9);
        try { target.applyKnockback({ x: 0, z: 0 }, 0.7); } catch { /* 浮かない */ }
      }, 30);
      break;
    case 'retreat':
      try { e.applyImpulse({ x: -t.x * 1.1, y: 0.35, z: -t.z * 1.1 }); } catch { return false; }
      break;
    case 'volley': {
      const type = a.args[0] ?? 'arrow';
      const count = Math.min(10, Number(a.args[1]) || 3);
      for (let i = 0; i < count; i++) system.runTimeout(() => { if (valid(e) && valid(target)) shoot(st, target, type); }, i * 4);
      snd(dimension, type === 'fire' ? 'mob.blaze.shoot' : 'random.bow', e.location);
      break;
    }
    case 'lightning':
      try { dimension.spawnEntity('minecraft:lightning_bolt', target.location); } catch { return false; }
      system.runTimeout(() => { if (valid(target) && valid(e)) strike(st, target, 0.5, 'lightning'); }, 2);
      break;
    case 'meteor': {
      const count = Math.min(10, n + 1);
      for (let i = 0; i < count; i++) {
        system.runTimeout(() => {
          if (!valid(target)) return;
          const l = target.location;
          try {
            const p = dimension.spawnEntity('minecraft:small_fireball', { x: l.x + rnd(-4, 4), y: l.y + 14, z: l.z + rnd(-4, 4) });
            const c = p.getComponent('minecraft:projectile');
            if (c) { if (valid(e)) c.owner = e; c.shoot({ x: 0, y: -1.4, z: 0 }); }
          } catch { /* 降らない */ }
        }, i * 5);
      }
      say(e, `§6${e.nameTag ?? ''}§6 が火の雨を呼んだ`, 40);
      break;
    }
    case 'quake': {
      const r = Math.min(10, 2 + n);
      fx(dimension, 'minecraft:smash_ground_particle_center', e.location);
      snd(dimension, 'random.explode', e.location, 0.5, 0.6);
      for (const p of playersNear(e, r)) { strike(st, p, 0.7); try { p.applyKnockback({ x: 0, z: 0 }, 0.6); } catch { /* 浮かない */ } }
      break;
    }
    case 'roar':
      fx(dimension, 'minecraft:knockback_roar_particle', center(e));
      snd(dimension, 'mob.ravager.roar', e.location, 0.7);
      for (const p of playersNear(e, 10)) { knockFrom(e, p, 1.4, 0.4); effect(p, 'darkness', 80); }
      break;
    case 'beam': {
      const from = center(e);
      for (let i = 0; i < 14; i++) system.runTimeout(() => {
        if (!valid(target) || !valid(e)) return;
        const to = center(target);
        for (let k = 1; k <= 8; k++) fx(dimension, 'minecraft:blue_flame_particle', { x: from.x + (to.x - from.x) * k / 8, y: from.y + (to.y - from.y) * k / 8, z: from.z + (to.z - from.z) * k / 8 });
      }, i);
      system.runTimeout(() => {
        if (!valid(target) || !valid(e) || dist2(target.location, e.location) > 30 * 30) return;
        strike(st, target, 0.9, 'magic');
        snd(dimension, 'mob.guardian.attack_loop', target.location);
      }, 16);
      break;
    }
    case 'fangs':
      for (let k = 1; k <= 7; k++) system.runTimeout(() => {
        if (!valid(e)) return;
        try { dimension.spawnEntity('minecraft:evocation_fang', { x: e.location.x + t.x * k * 1.3, y: e.location.y, z: e.location.z + t.z * k * 1.3 }); } catch { /* 出ない */ }
      }, k * 2);
      snd(dimension, 'mob.evocation_illager.cast_spell', e.location);
      break;
    case 'web': {
      const l = target.location;
      const at = { x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) };
      try {
        const b = dimension.getBlock(at);
        if (!b?.isAir) return false;
        b.setPermutation(perm('minecraft:web'));
        system.runTimeout(() => { try { const bb = dimension.getBlock(at); if (bb?.typeId === 'minecraft:web') bb.setPermutation(perm('minecraft:air')); } catch { /* 消せない */ } }, 160);
      } catch { return false; }
      break;
    }
    case 'icering':
      fx(dimension, 'minecraft:snowflake_particle', center(e));
      for (const p of playersNear(e, 7)) { effect(p, 'slowness', 80, 2); hurt(p, 2 + st.stats.atk * 0.2, e, 'freezing'); }
      break;
    case 'flames':
      for (let k = 0; k < 8; k++) fx(dimension, 'minecraft:basic_flame_particle', { x: e.location.x + Math.cos(k) * 2, y: e.location.y + 0.5, z: e.location.z + Math.sin(k) * 2 });
      for (const p of playersNear(e, 6)) { try { p.setOnFire(5, true); } catch { /* 燃えない */ } strike(st, p, 0.3, 'fire'); }
      break;
    case 'pull':
      try { target.applyKnockback({ x: -t.x * 1.6, z: -t.z * 1.6 }, 0.3); } catch { return false; }
      fx(dimension, 'minecraft:dragon_breath_trail', center(target));
      break;
    case 'gravity':
      for (const p of playersNear(e, 9)) effect(p, 'levitation', 30, 2);
      snd(dimension, 'mob.shulker.shoot', e.location, 0.6);
      say(e, '§5体が浮き上がる……', 12);
      break;
    case 'smoke':
      fx(dimension, 'minecraft:campfire_tall_smoke_particle', center(e));
      for (const p of playersNear(e, 9)) effect(p, 'blindness', 70);
      effect(e, 'invisibility', 50);
      break;
    case 'summon': {
      if (st.child) return false;
      for (const id2 of [...st.summons]) if (!live.has(id2)) st.summons.delete(id2);
      if (st.summons.size >= 6) return false;
      const sp = a.args[0] === 'self' ? st.species : SPECIES_BY_ID[a.args[0]];
      const count = Math.min(6 - st.summons.size, Number(a.args[1]) || 2);
      for (let i = 0; i < count; i++) {
        const c = spawnSpecies(dimension, { x: e.location.x + rnd(-3, 3), y: e.location.y + 0.2, z: e.location.z + rnd(-3, 3) }, sp, { affixes: [], tier: st.tier, child: true });
        if (c) st.summons.add(c.id);
      }
      fx(dimension, 'minecraft:soul_particle', center(e));
      snd(dimension, 'mob.evocation_illager.prepare_summon', e.location);
      break;
    }
    case 'heal':
      for (const o of allies(st, 12)) effect(o, 'regeneration', 100, 1);
      fx(dimension, 'minecraft:heart_particle', center(e));
      break;
    case 'shield':
      for (const o of allies(st, 12)) effect(o, 'resistance', 160, 0);
      break;
    case 'rally':
      for (const o of [e, ...allies(st, 14)]) { effect(o, 'strength', 160, 0); effect(o, 'speed', 160, 0); }
      snd(dimension, 'raid.horn', e.location, 1.2, 0.5);
      break;
    case 'clone': {
      if (st.child) return false;
      for (let i = 0; i < 2; i++) {
        const c = spawnSpecies(dimension, { x: e.location.x + rnd(-2, 2), y: e.location.y, z: e.location.z + rnd(-2, 2) }, st.species, { affixes: [], tier: 0, child: true, hpRatio: 0.15, form: st.form });
        if (c) system.runTimeout(() => { try { if (valid(c)) c.remove(); } catch { /* 消えた */ } }, 300);
      }
      fx(dimension, 'minecraft:dragon_destroy_block', center(e));
      break;
    }
    case 'eater': {
      const l = e.location;
      const ops = [];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const dy of [0, 1]) {
        ops.push({ k: 'set', x: Math.floor(l.x) + dx * 2, y: Math.floor(l.y) + dy, z: Math.floor(l.z) + dz * 2, b: 'minecraft:air' });
      }
      enqueue(dimension.id, ops, { label: '喰らう', source: l });
      fx(dimension, 'minecraft:dragon_destroy_block', l);
      break;
    }
    case 'thief':
      return thiefStep(st);
    // ---- 戦技（v1.4.0）：どれも予兆を出してから当たる ----
    case 'charge': {
      // 赤い予兆 → 1 秒後に前方を薙ぐ
      effect(e, 'slowness', 22, 4);
      snd(dimension, 'mob.ravager.stun', e.location, 1.3, 0.8);
      for (const p of playersNear(e, 10)) { try { p.onScreenDisplay.setActionBar('§c！ 薙ぎ払いが来る ― 横か後ろへ'); } catch { /* 表示できない */ } }
      for (let k = 0; k < 4; k++) system.runTimeout(() => { if (valid(e)) fx(dimension, 'minecraft:villager_angry', { x: e.location.x, y: e.location.y + BODIES[st.species.body].h * st.stats.scale + 0.3, z: e.location.z }); }, k * 5);
      system.runTimeout(() => {
        if (!valid(e)) return;
        let f = { x: t.x, z: t.z };
        try { const vd = e.getViewDirection(); const l = len2(vd.x, vd.z); f = { x: vd.x / l, z: vd.z / l }; } catch { /* 前が分からない */ }
        const reach = 4 + Math.min(3, st.stats.scale);
        fx(dimension, 'minecraft:knockback_roar_particle', { x: e.location.x + f.x * 2, y: e.location.y + 1, z: e.location.z + f.z * 2 });
        snd(dimension, 'mace.heavy_smash_ground', e.location, 0.8);
        for (const p of playersNear(e, reach)) {
          const d = dirTo(e.location, p.location);
          if (d.x * f.x + d.z * f.z < 0.35) continue; // 正面だけ
          strike(st, p, 2.0); knockFrom(e, p, 1.5, 0.45);
        }
      }, 22);
      break;
    }
    case 'combo': {
      const hits = st.species.rank === 'd' ? 5 : st.species.rank === 'c' ? 4 : 3;
      for (let k = 0; k < hits; k++) system.runTimeout(() => {
        if (!valid(e) || !valid(target)) return;
        const d = dirTo(e.location, target.location);
        if (d.d > 4) return;
        try { e.applyImpulse({ x: d.x * 0.35, y: 0, z: d.z * 0.35 }); } catch { /* 動けない */ }
        strike(st, target, 0.55);
        fx(dimension, 'minecraft:critical_hit_emitter', center(target));
      }, 6 + k * 6);
      snd(dimension, 'mob.vindicator.idle', e.location, 1.4);
      break;
    }
    case 'parry':
      st.parryUntil = tick + 50;
      fx(dimension, 'minecraft:totem_particle', center(e));
      snd(dimension, 'item.shield.block', e.location, 0.6);
      for (const p of playersNear(e, 12)) { try { p.onScreenDisplay.setActionBar(`§e${e.nameTag ?? ''}§e が構えた ― 近接は弾かれる`); } catch { /* 表示できない */ } }
      break;
    case 'mark': {
      const at = { ...target.location };
      try { target.onScreenDisplay.setActionBar('§c狙われている！ ― 今いる場所から離れろ'); } catch { /* 表示できない */ }
      snd(dimension, 'mob.guardian.attack_loop', at, 1.6, 0.6);
      for (let k = 0; k < 6; k++) system.runTimeout(() => { for (let i = 0; i < 6; i++) fx(dimension, 'minecraft:redstone_ore_dust_particle', { x: at.x + Math.cos(i) * 2, y: at.y + 0.2, z: at.z + Math.sin(i) * 2 }); }, k * 6);
      system.runTimeout(() => {
        if (!valid(e)) return;
        fx(dimension, 'minecraft:huge_explosion_emitter', at);
        snd(dimension, 'random.explode', at, 1.2, 0.7);
        for (const p of playersNear({ dimension, location: at }, 2.8)) strike(st, p, 1.8, 'magic');
      }, 38);
      break;
    }
    case 'wave': {
      fx(dimension, 'minecraft:smash_ground_particle_center', e.location);
      snd(dimension, 'mob.warden.sonic_charge', e.location, 1.2, 0.6);
      const from = { ...e.location };
      const hitOnce = new Set();
      for (let r = 1; r <= 10; r++) system.runTimeout(() => {
        for (let i = 0; i < 12; i++) fx(dimension, 'minecraft:basic_crit_particle', { x: from.x + Math.cos(i * 0.52) * r, y: from.y + 0.2, z: from.z + Math.sin(i * 0.52) * r });
        for (const p of playersNear({ dimension, location: from }, r + 0.8)) {
          if (hitOnce.has(p.id) || len2(p.location.x - from.x, p.location.z - from.z) < r - 0.8) continue;
          let grounded = true;
          try { grounded = p.isOnGround; } catch { /* 立っている */ }
          if (!grounded) continue; // 跳べば避けられる
          hitOnce.add(p.id);
          if (valid(e)) strike(st, p, 1.3);
          try { p.applyKnockback({ x: 0, z: 0 }, 0.55); } catch { /* 浮かない */ }
        }
      }, 6 + r * 2);
      break;
    }
    case 'command': {
      const list = allies(st, 20);
      if (!list.length) return false;
      for (const o of list) {
        effect(o, 'speed', 120, 1); effect(o, 'strength', 120, 0);
        const ost = live.get(o.id);
        if (ost) { ost.lastAttacker = target; ost.gcd = 0; }
      }
      snd(dimension, 'raid.horn', e.location, 1.4, 0.6);
      say(e, `§6${e.nameTag ?? ''}§6 の号令 ― 軍勢が一斉にこちらを狙う`, 32);
      break;
    }
    case 'fuse': {
      if (st.fusing) return false;
      st.fusing = true;
      snd(dimension, 'random.fuse', e.location);
      const power = Math.min(6, 1.5 + n * 0.8);
      system.runTimeout(() => {
        if (!valid(e)) return;
        const loc = e.location;
        const breaks = getSettings().protect === 'none' && !nearWardAt(dimension.id, loc);
        try { dimension.createExplosion(loc, power, { breaksBlocks: breaks, causesFire: st.has('burn'), source: e }); } catch { /* 爆ぜない */ }
        if (st.has('poison')) for (const p of playersNear(e, 5)) effect(p, 'poison', 120, 1);
        if (st.has('freeze')) for (const p of playersNear(e, 5)) effect(p, 'slowness', 120, 3);
        if (st.has('levit')) for (const p of playersNear(e, 6)) effect(p, 'levitation', 40, 2);
        if (st.has('dark') || st.has('blind')) for (const p of playersNear(e, 8)) effect(p, 'darkness', 100);
        if (st.has('gravity')) for (const p of playersNear(e, 8)) knockFrom(p, e, 1.2, 0.2);
        onDeath(st, loc, dimension);
        try { e.remove(); } catch { /* 消えた */ }
      }, 30);
      break;
    }
    default:
      return false;
  }
  cool(st, key, cdBase);
  return true;
}

function knockFrom(src, target, h, v) {
  const d = dirTo(src.location, target.location);
  try { target.applyKnockback({ x: d.x * h, z: d.z * h }, v); } catch { /* 動かない */ }
}

// ---- 虚ろ人の盗み -------------------------------------------------------------
const NO_STEAL = /(?:^hakkai:|^tengai:|bedrock|portal|_door$|_bed$|^minecraft:bed$|chest|barrel|shulker|furnace|hopper|dispenser|dropper|smoker|crafter|water|lava|fire$|command|structure|jigsaw|spawner|reinforced|obsidian|beacon|conduit|lectern|sign$|banner|frame|vault|trial)/;
function stealable(block) {
  try {
    if (!block || block.isAir || block.isLiquid) return false;
    if (NO_STEAL.test(block.typeId)) return false;
    if (block.getComponent('minecraft:inventory')) return false;
    return true;
  } catch { return false; }
}
function thiefStep(st) {
  const e = st.entity;
  if (st.carry.length >= 3) return carryHome(st);
  const dimension = e.dimension;
  const spots = recentPlacedNear(dimension.id, e.location, 28);
  if (!spots.length) return false;
  const pick = spots[Math.floor(Math.random() * spots.length)];
  if (nearWardAt(dimension.id, pick)) return false;
  let block;
  try { block = dimension.getBlock(pick); } catch { return false; }
  if (!stealable(block)) { forgetRecent(dimension.id, pick); return false; }
  let item;
  try { item = block.getItemStack(1, true); } catch { item = undefined; }
  const typeId = block.typeId;
  const permutation = block.permutation;
  if (!teleportNear(st, { x: pick.x + 0.5, y: pick.y, z: pick.z + 0.5 }, 1.5) && dist2(e.location, pick) > 9) return false;
  try { block.setPermutation(perm('minecraft:air')); } catch { return false; }
  forgetRecent(dimension.id, pick);
  st.carry.push({ typeId, permutation, item, from: { dim: dimension.id, x: pick.x, y: pick.y, z: pick.z } });
  fx(dimension, 'minecraft:dragon_destroy_block', { x: pick.x + 0.5, y: pick.y + 0.5, z: pick.z + 0.5 });
  snd(dimension, 'mob.endermen.scream', e.location, 1.1, 0.8);
  const nm = typeId.replace(/^minecraft:/, '');
  say(e, `§5${e.nameTag ?? '虚ろ人'}§5 がブロック（${nm}）を盗んだ！ §7倒せば取り返せる`, 40);
  try { e.nameTag = `${RANK_COLOR[st.species.rank] ?? ''}${displayName(st.species, st.affixes, st.form)} §8（${st.carry.length}個抱えている）`; } catch { /* 名前なし */ }
  // 盗んだらすぐ跳んで逃げる
  system.runTimeout(() => { if (valid(e)) teleportNear(st, e.location, rnd(10, 16)); }, 20);
  if (!st.carryAt) st.carryAt = tick;
  return true;
}
// 天喰い（起きている巨体）のもとへ運び、まわりに積む。巨体がいなければ虚へ持ち去る（守りの設定が「置いたブロック」のときは元へ戻す）
function carryHome(st) {
  const e = st.entity;
  const giants = (getWorld().giants ?? []).filter(g => g.state === 'awake');
  const dimension = e.dimension;
  if (giants.length && dimension.id === OVERWORLD) {
    let g = giants[0], bd = Infinity;
    for (const x of giants) { const d = dist2(x, e.location); if (d < bd) { bd = d; g = x; } }
    const spot = findSpot(dimension, { x: g.x, y: 64, z: g.z }, 4, 14, 6);
    if (spot) {
      for (const c of st.carry) {
        try {
          const y = surfaceY(dimension, Math.floor(spot.x + rnd(-2, 2)), Math.floor(spot.z + rnd(-2, 2)));
          if (y !== undefined) dimension.setBlockPermutation({ x: Math.floor(spot.x + rnd(-2, 2)), y: y + 1, z: Math.floor(spot.z + rnd(-2, 2)) }, c.permutation);
        } catch { /* 置けない */ }
      }
      say(e, '§5虚ろ人が盗んだブロックを天喰いのもとへ運び去った……', 48);
      st.carry = [];
      try { e.teleport(spot); } catch { /* 跳べない */ }
      return true;
    }
  }
  if (getSettings().protect === 'placed') return returnCarry(st);
  say(e, '§5虚ろ人が盗んだブロックごと虚へ消えた……', 48);
  st.carry = [];
  try { e.remove(); } catch { /* 消えた */ }
  return true;
}
function returnCarry(st) {
  for (const c of st.carry) {
    try {
      const d = world.getDimension(c.from.dim);
      const b = d.getBlock(c.from);
      if (b?.isAir) b.setPermutation(c.permutation);
    } catch { /* 読み込まれていない */ }
  }
  st.carry = [];
  return true;
}

// ---- 毎回の動き ---------------------------------------------------------------
const PASSIVE_PERIOD = 40;
function think(st) {
  const boss = st.species.rank === 'c' || st.species.rank === 'd';
  const target = findTarget(st, boss ? 40 : 26);
  // ずっと続く性質（2 秒ごと）
  if ((st.nextPassive ?? 0) <= tick) { st.nextPassive = tick + PASSIVE_PERIOD; passive(st, target); }
  // 抱えたまま時間が経ったら運ぶ
  if (st.carry.length && st.carryAt && tick - st.carryAt > 20 * 40) { carryHome(st); st.carryAt = 0; }
  if (st.gcd > tick) return;
  const list = [...st.ab.entries()].filter(([, a]) => ACTIVE[a.id]);
  if (!list.length) return;
  // 並びを混ぜて、使えるものを 1 つ使う
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  for (const [key, a] of list) {
    if (!ready(st, key)) continue;
    const needsTarget = !['thief', 'eater', 'heal', 'shield', 'rally'].includes(a.id);
    if (needsTarget && !target) continue;
    if (a.id === 'eater' && !target) continue;
    let ok = false;
    try { ok = doActive(st, key, a, target); } catch (err) { dbg(err); ok = false; }
    if (ok) {
      st.gcd = tick + (boss ? 20 : 40);
      return;
    }
    // 使えなかった技は少し待ってから試し直す（毎回の重い判定を減らす）
    st.cd[key] = tick + 20;
  }
}

// v1.5.0 透明化の見直し。これまでは「6 ブロック以内に誰もいなければ透明」だったので、遠くからは見えず、
// 探しても見つからなかった。今は戦っているときだけ、短く（3 秒）消えて、5 秒は姿を見せる。
// 消えている間も足もとに影のゆらぎが出て、当てると 4 秒は姿が戻る。誰も近くにいない（20 ブロック）ときは消えない
const CLOAK_ON = 60, CLOAK_OFF = 100, REVEAL_TICKS = 80, CLOAK_RANGE = 20;
function cloakTick(st, target) {
  const e = st.entity;
  const tick = system.currentTick;
  const fighting = target && valid(target) && playersNear(e, CLOAK_RANGE).length > 0;
  if (!fighting || (st.revealUntil ?? 0) > tick) { uncloak(st); return; }
  if (st.cloaked) {
    if (tick >= st.cloakUntil) { uncloak(st); st.cloakNext = tick + CLOAK_OFF; }
  } else if (tick >= (st.cloakNext ?? 0)) {
    st.cloaked = true; st.cloakUntil = tick + CLOAK_ON;
    effect(e, 'invisibility', CLOAK_ON + 5);
    fx(e.dimension, 'minecraft:campfire_tall_smoke_particle', center(e));
  }
}
function uncloak(st) {
  if (!st.cloaked && !st.cloakEver) return;
  st.cloaked = false;
  try { st.entity.removeEffect('invisibility'); } catch { /* なし */ }
}
// 消えている敵のゆらぎ（毎秒）。透明の効果がついている図鑑の敵は、どれでも居場所がわかる
function shimmer() {
  for (const st of live.values()) {
    const e = st.entity;
    if (!valid(e)) continue;
    let inv = false;
    try { inv = Boolean(e.getEffect('invisibility')); } catch { /* 分からない */ }
    if (!inv) continue;
    st.cloakEver = true;
    const l = e.location;
    fx(e.dimension, 'minecraft:sculk_soul_particle', { x: l.x, y: l.y + 0.2, z: l.z });
    fx(e.dimension, 'minecraft:basic_portal_particle', { x: l.x, y: l.y + 1, z: l.z });
    // 透明が残りすぎている（ほかの理由でついた長い透明）ときは、誰も近くにいなければ外す
    if (!playersNear(e, CLOAK_RANGE).length) try { e.removeEffect('invisibility'); } catch { /* なし */ }
  }
}

function passive(st, target) {
  const e = st.entity;
  const h = hp(e);
  const ratio = h ? h.currentValue / Math.max(1, h.effectiveMax) : 1;
  if (st.has('regen')) healSelf(e, Math.max(1, (h?.effectiveMax ?? 20) * (st.species.rank === 'd' || st.species.rank === 'c' ? 0.004 : 0.02)));
  if (st.has('enrage') && ratio < 0.35) {
    effect(e, 'strength', 60, 1); effect(e, 'speed', 60, 1);
    if (!st.enraged) { st.enraged = true; say(e, `§c${e.nameTag ?? ''}§c が怒り狂った！`, 32); fx(e.dimension, 'minecraft:villager_angry', center(e)); }
  }
  if (st.has('invis')) cloakTick(st, target);
  if (st.has('curse')) for (const p of playersNear(e, 7)) { effect(p, 'weakness', 60, 0); effect(p, 'mining_fatigue', 60, 0); }
  if (st.has('banner')) for (const o of allies(st, 9)) effect(o, 'strength', 60, 0);
  if (st.has('trail')) { fx(e.dimension, 'minecraft:basic_flame_particle', e.location); for (const p of playersNear(e, 1.8)) { try { p.setOnFire(3, true); } catch { /* 燃えない */ } } }
  if (st.has('fireproof')) effect(e, 'fire_resistance', 80, 0);
  // 戦い方を読む（v1.4.0）
  if (st.has('adapt') && target) {
    const d = len2(target.location.x - e.location.x, target.location.z - e.location.z);
    if ((st.rangedHits ?? 0) >= 3 && d > 6) { teleportNear(st, target.location, 2.5); say(e, `§c${e.nameTag ?? ''}§c が間合いを詰めてきた`, 24); }
    else if ((st.meleeHits ?? 0) >= 5) {
      const v = dirTo(target.location, e.location);
      try { e.applyImpulse({ x: v.x * 0.9, y: 0.35, z: v.z * 0.9 }); } catch { /* 動けない */ }
      effect(e, 'resistance', 60, 1);
    }
  }
  st.rangedHits = 0; st.meleeHits = 0;
  // 将・災厄は、離れすぎたら相手のもとへ戻る（引っかかって動けなくなるのを防ぐ）
  if ((st.species.rank === 'c' || st.species.rank === 'd') && target && dist2(target.location, e.location) > 30 * 30 && Math.random() < 0.3) teleportNear(st, target.location, 8);
}

// ---- 当てたとき・当たったとき --------------------------------------------------
const ON_HIT = Object.freeze({
  poison: (st, v, n) => effect(v, 'poison', 60 + n * 40, n - 1),
  wither: (st, v, n) => effect(v, 'wither', 60 + n * 40, n - 1),
  slow: (st, v, n) => effect(v, 'slowness', 60 + n * 20, n - 1),
  weak: (st, v) => effect(v, 'weakness', 100),
  blind: (st, v) => effect(v, 'blindness', 60),
  dark: (st, v) => effect(v, 'darkness', 100),
  hunger: (st, v, n) => effect(v, 'hunger', 120, n - 1),
  fatigue: (st, v, n) => effect(v, 'mining_fatigue', 120, n - 1),
  levit: (st, v) => effect(v, 'levitation', 30, 1),
  burn: (st, v, n) => { try { v.setOnFire(Math.min(8, n + 1), true); } catch { /* 燃えない */ } },
  freeze: (st, v) => { effect(v, 'slowness', 50, 2); fx(v.dimension, 'minecraft:snowflake_particle', center(v)); },
  drain: (st, v) => healSelf(st.entity, st.stats.atk * 0.35),
  bleed: (st, v) => { for (let i = 1; i <= 3; i++) system.runTimeout(() => { if (valid(v)) { trueDamage(v, 1 + st.stats.atk * 0.05); fx(v.dimension, 'minecraft:critical_hit_emitter', center(v)); } }, i * 20); },
  shatter: (st, v, n) => wearArmor(v, n * 10),
  knock: (st, v) => knockFrom(st.entity, v, 1.3, 0.45),
  stun: (st, v) => { effect(v, 'slowness', 20, 6); effect(v, 'weakness', 20, 2); },
});
function wearArmor(v, amount) {
  if (!isPlayer(v)) return;
  try {
    const eq = v.getComponent('minecraft:equippable');
    const slot = ['Head', 'Chest', 'Legs', 'Feet'][Math.floor(Math.random() * 4)];
    const it = eq.getEquipment(slot);
    const dur = it?.getComponent('minecraft:durability');
    if (!dur) return;
    dur.damage = Math.min(dur.maxDurability - 1, dur.damage + amount);
    eq.setEquipment(slot, it);
  } catch { /* 削れない */ }
}
// 防具・無敵時間を通す傷。v2.2.3: 体力を直接減らす代わりに magic で落とす——
// 防具では減らず、衝撃吸収（黄色いハート）は消費され、不死のトーテムも本物どおり働く。
// v1.5.0 の「体力 1 で止まって倒せない」問題は magic がそのまま致命傷になることで解決される。
function trueDamage(v, amount, src) {
  if (!valid(v) || !(amount > 0)) return;
  try { v.applyDamage(amount, valid(src) ? { cause: 'magic', damagingEntity: src } : { cause: 'magic' }); return; } catch { /* 通じない */ }
  const h = hp(v);
  if (h && h.currentValue > amount + 0.5) { try { h.setCurrentValue(h.currentValue - amount); } catch { /* 減らせない */ } }
}

function onHurtAfter({ hurtEntity, damageSource, damage }) {
  const src = damageSource?.damagingEntity;
  // 図鑑の敵が当てた
  if (src && live.has(src.id) && valid(hurtEntity) && hurtEntity.id !== src.id) {
    const st = live.get(src.id);
    if (!st.busy) {
      st.busy = true;
      try {
        for (const a of st.stats.abilities) {
          const f = ON_HIT[a.id];
          if (f) f(st, hurtEntity, Number(a.args.at(-1)) || 1);
        }
        if (isPlayer(hurtEntity) && (damageSource.cause === 'entityAttack' || damageSource.cause === 'projectile' || damageSource.damagingProjectile)) {
          const extraPierce = (st.arg('pierce', 0) || 0) / 100;
          const ranged = damageSource.cause === 'projectile' || !!damageSource.damagingProjectile;
          let extra = pierceExtra(st.stats.atk, st.stats.pierce + extraPierce, st.species.rank, hakkaiPresent());
          if (ranged) extra += Math.max(0, st.stats.atk * 0.5 - damage) * 0.5;
          if (extra >= 0.5) trueDamage(hurtEntity, extra, src);
        }
      } finally { st.busy = false; }
    }
  }
  // 図鑑の敵が当てられた
  const me = live.get(hurtEntity?.id);
  if (me) {
    if (src) me.lastAttacker = src;
    if (isPlayer(src)) { me.revealUntil = system.currentTick + REVEAL_TICKS; if (me.cloaked || me.cloakEver) uncloak(me); } // 当てると姿が戻る
    if (isPlayer(src)) {
      if (damageSource.cause === 'projectile' || damageSource.damagingProjectile) me.rangedHits = (me.rangedHits ?? 0) + 1;
      else if (damageSource.cause === 'entityAttack') me.meleeHits = (me.meleeHits ?? 0) + 1;
    }
    const h = hp(hurtEntity);
    if (!h) return;
    const ratio = h.currentValue / Math.max(1, h.effectiveMax);
    const f = formFor(me.species, ratio, me.form);
    if (f > me.form) changeForm(me, f, ratio);
  }
}

// 当たる前（守り・かわし・不死）。ここではゲームの状態を変えられないので、変える仕事は system.run に回す
function onHurtBefore(ev) {
  const me = live.get(ev.hurtEntity?.id);
  if (!me) return;
  const src = ev.damageSource;
  const projectile = src?.cause === 'projectile' || !!src?.damagingProjectile;
  if (me.has('dodge') && Math.random() * 100 < me.arg('dodge', 25)) {
    ev.cancel = true;
    system.run(() => {
      if (!valid(me.entity)) return;
      const a = Math.random() * Math.PI * 2;
      try { me.entity.applyImpulse({ x: Math.cos(a) * 0.8, y: 0.3, z: Math.sin(a) * 0.8 }); } catch { /* 動けない */ }
      fx(me.entity.dimension, 'minecraft:knockback_roar_particle', center(me.entity));
    });
    return;
  }
  // 構え：近接を弾き返す
  if ((me.parryUntil ?? 0) > tick && !projectile && src?.damagingEntity && isPlayer(src.damagingEntity)) {
    ev.cancel = true;
    const att = src.damagingEntity;
    system.run(() => {
      if (!valid(me.entity)) return;
      trueDamage(att, Math.max(2, me.stats.atk * 0.6));
      knockFrom(me.entity, att, 1.2, 0.3);
      effect(att, 'weakness', 40, 1);
      fx(me.entity.dimension, 'minecraft:critical_hit_emitter', center(me.entity));
      snd(me.entity.dimension, 'item.shield.block', me.entity.location, 1.4);
      try { att.onScreenDisplay.setActionBar('§e弾かれた！ ― 構えが解けるまで待つか、離れて撃て'); } catch { /* 表示できない */ }
    });
    return;
  }
  if (me.has('shell') && projectile) ev.damage *= 0.2;
  if (me.has('harden')) ev.damage *= 0.7;
  if (me.has('reflect') && !projectile && src?.damagingEntity && !live.has(src.damagingEntity.id)) {
    const back = ev.damage * 0.25;
    const att = src.damagingEntity;
    system.run(() => trueDamage(att, back));
  }
  const h = hp(me.entity);
  // 将・災厄は一撃で消し飛ばない（最大体力の 20%／10% まで）
  const cap = HIT_CAP[me.species.rank];
  if (cap && h) ev.damage = Math.min(ev.damage, Math.max(20, h.effectiveMax * cap));
  if (me.has('undying') && !me.undying && h && ev.damage >= h.currentValue) {
    me.undying = true;
    ev.cancel = true;
    system.run(() => {
      if (!valid(me.entity)) return;
      const hh = hp(me.entity);
      try { hh.setCurrentValue(Math.round(hh.effectiveMax * 0.5)); } catch { /* 戻せない */ }
      fx(me.entity.dimension, 'minecraft:totem_particle', center(me.entity));
      snd(me.entity.dimension, 'random.totem', me.entity.location);
      say(me.entity, `§e${me.entity.nameTag ?? ''}§e が倒れない……立ち上がった！`, 32);
    });
  }
}

function changeForm(st, f, ratio) {
  const e = st.entity;
  const form = st.species.forms[f - 1];
  if (!form) return;
  if (form.into) {
    const next = SPECIES_BY_ID[form.into];
    if (!next) return;
    const loc = e.location;
    const dimension = e.dimension;
    if (form.say) say(e, `§c§l${form.say}`, 96);
    fx(dimension, 'minecraft:huge_explosion_emitter', loc);
    snd(dimension, 'mob.wither.spawn', loc, 0.8, 0.8);
    live.delete(e.id);
    bossGone(e.id);
    try { e.remove(); } catch { /* 消えた */ }
    const n = spawnSpecies(dimension, loc, next, { affixes: st.affixes, tier: st.tier, cycle: st.cycle, hpRatio: Math.max(0.3, ratio * 1.6) });
    if (n) titleNear(n, `§c${next.name}`, form.say ?? '');
    return;
  }
  st.form = f;
  setup(e, st, { hpRatio: ratio });
  fx(e.dimension, 'minecraft:huge_explosion_emitter', center(e));
  snd(e.dimension, 'mob.enderdragon.growl', e.location, 0.9, 0.7);
  if (form.say) say(e, `§c${form.say}`, 72);
  if (st.species.rank === 'c' || st.species.rank === 'd') titleNear(e, `§c${form.name ?? ''}`, form.say ?? '');
  announceBoss(st);
  // 姿が変わった瞬間は少し無防備にならないよう、短い耐性
  effect(e, 'resistance', 40, 2);
}
function titleNear(e, title, sub) {
  for (const p of playersNear(e, 64)) {
    try { p.onScreenDisplay.setTitle(title, { subtitle: sub, fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 15 }); } catch { /* 表示できない */ }
  }
}

// ---- 倒れたとき ----------------------------------------------------------------
const DROPS = Object.freeze({
  z: [['tengai:ura_shard', 1, 1, 0.2]],
  e: [['tengai:ura_shard', 1, 2, 0.6], ['tengai:tenkou', 1, 1, 0.12]],
  c: [['tengai:ura_shard', 3, 6, 1], ['tengai:tenkou', 2, 4, 1], ['tengai:ura_record', 1, 1, 0.5]],
  d: [['tengai:ura_shard', 8, 14, 1], ['tengai:tenkou', 6, 10, 1], ['tengai:ura_record', 1, 1, 1], ['minecraft:nether_star', 1, 1, 0.3]],
});
function onDeath(st, loc, dimension) {
  if (st.dead) return;
  st.dead = true;
  // 抱えていたブロックを落とす
  for (const c of st.carry) {
    try { if (c.item) dimension.spawnItem(c.item, loc); else returnCarry({ carry: [c] }); } catch { /* 落とせない */ }
  }
  if (st.carry.length) say(st.entity, '§a盗まれたブロックを取り返した！', 24);
  st.carry = [];
  if (!st.child) {
    for (const [id, a, b, p] of DROPS[st.species.rank] ?? []) {
      if (Math.random() > p) continue;
      try { dimension.spawnItem(new ItemStack(id, Math.round(rnd(a, b))), loc); } catch { /* 落とせない */ }
    }
  }
  for (const a of st.stats.abilities) {
    if (a.id === 'split' && !st.child) {
      const sp = a.args[0] === 'self' ? st.species : SPECIES_BY_ID[a.args[0]];
      const n = Math.min(6, Number(a.args[1]) || 2);
      for (let i = 0; i < n; i++) spawnSpecies(dimension, { x: loc.x + rnd(-1, 1), y: loc.y + 0.3, z: loc.z + rnd(-1, 1) }, sp, { affixes: [], tier: st.tier, child: true });
    }
    if (a.id === 'burst') {
      const power = Math.min(5, 1 + (Number(a.args[0]) || 2) * 0.8);
      system.runTimeout(() => { try { dimension.createExplosion(loc, power, { breaksBlocks: false, causesFire: false }); } catch { /* 爆ぜない */ } }, 10);
    }
  }
  if (st.species.rank === 'c' || st.species.rank === 'd') {
    bossGone(st.entity.id);
    try {
      for (const p of dimension.getPlayers({ location: loc, maxDistance: 96 })) {
        p.sendMessage(`§6【${RANKS[st.species.rank].name}討伐】§r ${displayName(st.species, st.affixes, st.form)} を倒した`);
      }
    } catch { /* 知らせられない */ }
  }
}

function onDie({ deadEntity, damageSource }) {
  let id;
  try { id = deadEntity.id; } catch { return; }
  const st = live.get(id);
  if (!st) return;
  live.delete(id);
  let loc, dimension;
  try { loc = deadEntity.location; dimension = deadEntity.dimension; } catch { return; }
  onDeath(st, loc, dimension);
  if (!isStoryDim(dimension.id) || !getStory().started) return;
  const byPlayer = damageSource?.damagingEntity?.typeId === 'minecraft:player';
  const ranged = damageSource?.cause === 'projectile' || !!damageSource?.damagingProjectile;
  if (st.species.faction === 'han') regionEvent(dimension.id, loc, { type: 'kill_han', unit: ROLE_UNIT[st.species.role] ?? 'inf', ranged: byPlayer && ranged });
  else regionEvent(dimension.id, loc, { type: 'kill_kui' });
}

// ---- 毎ティックの見回り ----------------------------------------------------------
function loop() {
  tick = system.currentTick;
  round++;
  let n = 0;
  for (const [id, st] of live) {
    if (!valid(st.entity)) {
      if (st.species.rank === 'c' || st.species.rank === 'd') bossGone(id);
      if (st.carry.length && getSettings().protect === 'placed') returnCarry(st);
      live.delete(id);
      continue;
    }
    // 1 回の見回りで全部は見ない（負荷を分ける）
    if ((round + n++) % 2 !== 0 && st.species.rank !== 'c' && st.species.rank !== 'd') continue;
    try { think(st); } catch (err) { dbg(err); }
  }
}

function scanAll() {
  for (const d of DIMS) {
    try {
      for (const e of world.getDimension(d).getEntities({ families: [FAMILY] })) adopt(e);
    } catch { /* 次元が読めない */ }
  }
}

// 八界風記が後から読み込まれたときのため、将と災厄を時々知らせ直す
function reannounce() {
  for (const st of live.values()) if (st.species.rank === 'c' || st.species.rank === 'd') announceBoss(st);
}

// 図鑑の敵の位（z/e/c/d）。図鑑の敵でなければ undefined（天蓋の武具が将・災厄を見分けるのに使う）
export function rankOf(id) { return live.get(id)?.species.rank; }

export function liveStats() {
  const by = { z: 0, e: 0, c: 0, d: 0 };
  for (const st of live.values()) by[st.species.rank]++;
  return { total: live.size, ...by };
}

export function initMonsters() {
  system.runInterval(loop, 10);
  system.runInterval(reannounce, 20 * 30);
  system.runInterval(() => { try { shimmer(); } catch { /* 次の回 */ } }, 20);
  system.runTimeout(scanAll, 60);
  world.afterEvents.entityHurt.subscribe(onHurtAfter);
  world.afterEvents.entityDie.subscribe(onDie);
  try {
    const before = world.beforeEvents.entityHurt;
    if (before) before.subscribe(onHurtBefore, { entityFilter: { families: [FAMILY] } });
  } catch { /* 古い版では守り・かわしが効かない */ }
  try {
    world.afterEvents.entityLoad?.subscribe(({ entity }) => { if (bodyOfEntity(entity?.typeId)) system.run(() => { if (valid(entity)) adopt(entity); }); });
  } catch { /* 読み込みの知らせがない */ }
  try {
    world.afterEvents.entitySpawn.subscribe(({ entity }) => {
      let type;
      try { type = entity.typeId; } catch { return; }
      if (!bodyOfEntity(type)) return;
      system.runTimeout(() => { if (valid(entity) && !live.has(entity.id)) adopt(entity); }, 3);
    });
  } catch { /* 出現の知らせがない */ }
}
