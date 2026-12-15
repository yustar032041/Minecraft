// 異形（v1.0.0 の専用 MOB 118 体）の戦い方（ゲームへのつなぎ）。技と決まりごとは core/creature_skills.js、
// 体ごとの数値は core/creatures.js。形・絵・動きは tools/tengai_creature_art.py が作る。
//
// 1 つの技は「予兆 → 発動 → 隙」：
//   予兆：構えの動きと声で知らせる。当たる範囲を地面の輪で示すことはしない（v1.2.0）。
//         動き・音・光から読む。相手を狙う技は、発動の少し前まで狙いが相手を追い、そこで止まる。
//   発動：範囲にいた相手に当たる。しゃがんで盾を構えて正面で受けると 3 割に減り、発動の直前に構えると「弾き」。
//   隙　：大技のあとは動けず、受ける傷が増える。予兆の最中に殴ると体幹が 2 倍削れ、尽きると「崩れ」る。
import { MolangVariableMap, system, world } from '@minecraft/server';
import {
  COLORS, SKILLS, chooseSkill, guardResult, hitTest, norm, outline, poiseDamage, scatter, skillIds, staggerTicks,
  takenMult, windTicks,
} from './core/creature_skills.js';
import { BODY_PLANS, CREATURE_BY_ID, CREATURES, attackOf, creatureEntity, creatureOfEntity, hpStep, pickCreature, poiseOf } from './core/creatures.js';
import { playerHitCeiling } from './core/bestiary.js';
import { getStory } from './store.js';
import { NETHER, TAG, THE_END, dist2, familyOf, spawn, storyPlayers, tellAll } from './common.js';
import { hakkaiPresent } from './hakkai_link.js';
import { bossAllowed } from './monsters.js';
import { quirkAttack, quirkOf, quirkPoise, quirkRankShift } from './core/merit.js';

// 周期の癖（core/merit.js の QUIRKS）
const quirkNow = () => quirkOf(getStory().cycle ?? 1);
// 寝返った異形：持ち主のプレイヤーの id を覚える（エンティティの動的プロパティ）
export const OWNER_PROP = 'tengai:owner';

const live = new Map();
const lingers = [];
const orbs = [];
const sneakSince = new Map();
let tick = 0;
const MAX_LIVE_THINK = 48;
const MARK = 'tengai:mark';

// ---- 小さな道具 -------------------------------------------------------------
function valid(e) { try { return !!e && e.isValid; } catch { return false; } }
function isPlayer(e) { try { return e?.typeId === 'minecraft:player'; } catch { return false; } }
function playable(p) { try { const m = String(p.getGameMode()).toLowerCase(); return m !== 'creative' && m !== 'spectator'; } catch { return true; } }
function hp(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }
function hpRatio(e) { const h = hp(e); return h ? h.currentValue / Math.max(1, h.effectiveMax) : 1; }
function effect(t, id, ticks, amp = 0) { try { t.addEffect(id, Math.max(1, Math.round(ticks)), { amplifier: Math.max(0, amp | 0), showParticles: true }); } catch { /* 効かない */ } }
function snd(dimension, id, loc, pitch = 1, volume = 1) { try { dimension.playSound(id, loc, { pitch, volume }); } catch { /* 鳴らない */ } }
function fx(dimension, id, loc) { try { dimension.spawnParticle(id, loc); } catch { /* 出ない */ } }
function heal(e, amount) { const h = hp(e); if (h) try { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + amount)); } catch { /* 戻せない */ } }
function hurt(target, amount, source, cause = 'entityAttack') {
  if (!(amount > 0) || !valid(target)) return;
  // v2.2.6 プレイヤーへの一撃は体力の半分まで（満タンからの一撃死はない）
  if (isPlayer(target)) {
    try { amount = Math.min(amount, playerHitCeiling(hp(target)?.effectiveMax ?? 20)); } catch { /* 上限はなし */ }
  }
  try { target.applyDamage(amount, { cause, damagingEntity: source }); } catch { try { target.applyDamage(amount); } catch { /* 当たらない */ } }
}
function anim(st, name) {
  try { st.entity.playAnimation(`animation.tengai.cp.${st.c.body}.${name}`, { blendOutTime: 0.12, stopExpression: 'query.any_animation_finished' }); } catch { /* 動きが無くても戦える */ }
}
const colorMaps = new Map();
function colorMap(color, size = 0.2, life = 0.25) {
  const key = `${color}|${size}|${life}`;
  if (!colorMaps.has(key)) {
    const m = new MolangVariableMap();
    const [r, g, b] = COLORS[color] ?? COLORS.red;
    try { m.setColorRGB('variable.color', { red: r, green: g, blue: b }); m.setFloat('variable.size', size); m.setFloat('variable.life', life); } catch { /* 古い版 */ }
    colorMaps.set(key, m);
  }
  return colorMaps.get(key);
}
function mark(dimension, x, y, z, color, size, life) {
  try { dimension.spawnParticle(MARK, { x, y, z }, colorMap(color, size, life)); } catch { /* 出ない */ }
}

// ---- 異形を出す ---------------------------------------------------------------
export function spawnCreature(dimension, loc, c, { tag = TAG, name } = {}) {
  if (!c) return undefined;
  const story = getStory();
  const e = spawn(dimension, creatureEntity(c.id), loc, { tag, name });
  if (!e) return undefined;
  const players = storyPlayers().length;
  try { e.triggerEvent(`tengai:hp_${hpStep(story.cycle ?? 1, players)}`); } catch { /* 段がない */ }
  if (c.rank === 'c' || c.rank === 'd') {
    try { e.triggerEvent('tengai:persist'); } catch { /* 残せない */ }
  }
  system.runTimeout(() => { if (valid(e)) { heal(e, 99999); adopt(e); } }, 2);
  return e;
}

/** 場所の文字（creatures.js の hab）。空の高いところは s */
export function creatureHab(dimension, loc) {
  if (dimension.id === NETHER) return 'n';
  if (dimension.id === THE_END) return 'e';
  if (loc.y > 110) return 's';
  if (loc.y < 20) return 'd';
  return 'o';
}
function rollRank(chapter, rand = Math.random) {
  const r = rand();
  let rank = 'z';
  if (chapter >= 2 && r < 0.012 + 0.006 * chapter) rank = 'd';
  else if (chapter >= 1 && r < 0.06 + 0.02 * chapter) rank = 'c';
  else if (r < 0.32 + 0.04 * chapter) rank = 'e';
  return quirkRankShift(quirkNow(), rank);
}
const KIND_ROLE = Object.freeze({ inf: 'inf', archer: 'archer', sky: 'sky', siege: 'siege', caster: 'caster' });
/** 部隊の種類（spawner.js の kind）から異形を 1 体出す */
export function spawnCreatureForKind(dimension, loc, kind, { allowBoss = true } = {}) {
  const chapter = getStory().chapter ?? 0;
  const faction = kind === 'minion' || kind === 'enderman' ? 'kui' : 'han';
  let rank = rollRank(chapter);
  if (!allowBoss && (rank === 'c' || rank === 'd')) rank = 'e';
  if (!bossAllowed(rank, dimension, loc)) rank = Math.random() < 0.6 ? 'z' : 'e';
  const hab = creatureHab(dimension, loc);
  const c = pickCreature({ faction, role: KIND_ROLE[kind], hab, rank, chapter }) ?? pickCreature({ faction, hab, rank, chapter });
  return c ? spawnCreature(dimension, { ...loc, y: loc.y + (BODY_PLANS[c.body].move === 'fly' ? 3 : 0) }, c) : undefined;
}
/** 大侵攻の将（hab に i がある異形） */
export function invasionCaptain(chapter, rand = Math.random) {
  const list = CREATURES.filter(c => c.hab.includes('i') && (c.rank !== 'd' || chapter >= 2));
  return list.length ? list[Math.floor(rand() * list.length)] : undefined;
}

// ---- 状態 -------------------------------------------------------------------
function adopt(e) {
  if (live.has(e.id)) return live.get(e.id);
  const c = creatureOfEntity(e.typeId);
  if (!c) return undefined;
  const pm = Math.round(poiseOf(c) * quirkPoise(quirkNow()));
  let owner;
  try { owner = e.getDynamicProperty(OWNER_PROP); } catch { owner = undefined; }
  let clone = false;
  try { clone = e.hasTag('tengai_clone'); } catch { clone = false; } // 分け身は天変を覚えない
  const st = {
    turned: typeof owner === 'string' ? owner : undefined,
    entity: e, c, cd: {}, act: null, poise: pm, poiseMax: pm, staggerUntil: 0, recUntil: 0, stance: null, stanceUntil: 0,
    barrierUntil: 0, enraged: false, broken: false, next: tick + 10 + Math.floor(Math.random() * 20), counterUntil: 0,
    skills: skillIds(c.skills).concat(['c', 'd', 'z'].includes(c.rank) && !owner && !clone ? ['calamity'] : []),
    summons: c.skills.map(s => String(s).split(':')).filter(([id]) => id === 'summon' || id === 'howl'),
  };
  live.set(e.id, st);
  if ((c.rank === 'c' || c.rank === 'd') && !c.quiet && !st.turned) announce(st);
  return st;
}
function announce(st) {
  const { c } = st;
  try {
    const at = st.entity.location;
    for (const p of storyPlayers(st.entity.dimension.id)) {
      if (dist2(p.location, at) > 96 * 96) continue;
      p.onScreenDisplay.setTitle(c.rank === 'd' ? `§4${c.name}` : `§6${c.name}`, { subtitle: `§7${c.say ?? c.lore ?? ''}`, fadeInDuration: 10, stayDuration: 50, fadeOutDuration: 20 });
    }
  } catch { /* 表示できない */ }
  if (!hakkaiPresent()) return;
  try { system.sendScriptEvent('tengai:boss', JSON.stringify({ id: st.entity.id, rank: c.rank, name: c.name, poise: st.poiseMax })); } catch { /* 送れない */ }
}
function allyOf(st, e) {
  if (!valid(e) || e.id === st.entity.id) return false;
  const f = familyOf(e);
  if (st.turned) return isPlayer(e) || f === 'omote';
  return st.c.faction === 'han' ? (f === 'han' || f === 'ura') : f === 'kui';
}
function foeOf(st, e) {
  if (!valid(e) || e.id === st.entity.id) return false;
  const f = familyOf(e);
  if (st.turned) return f === 'han' || f === 'kui' || f === 'ura'; // 寝返った異形はプレイヤーを狙わない
  if (isPlayer(e)) return playable(e);
  if (f === 'omote') return true; // 雇った傭兵・寝返った異形
  if (st.c.faction === 'han') return f === 'kui';
  return f === 'han' || f === 'ura';
}
function targetOf(st) {
  let t;
  try { t = st.entity.target; } catch { t = undefined; }
  if (valid(t) && foeOf(st, t)) return t;
  if (st.turned) {
    let best, bd = Infinity;
    for (const v of nearby(st, 24, e => foeOf(st, e))) {
      const d = dist2(v.location, st.entity.location);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  let best, bd = 24 * 24;
  try {
    for (const p of st.entity.dimension.getPlayers({ location: st.entity.location, maxDistance: 24 })) {
      if (!playable(p)) continue;
      const d = dist2(p.location, st.entity.location);
      if (d < bd) { bd = d; best = p; }
    }
  } catch { /* 探せない */ }
  return best;
}
function nearby(st, r, pred) {
  try { return st.entity.dimension.getEntities({ location: st.entity.location, maxDistance: r }).filter(pred); } catch { return []; }
}

// ---- 技 ---------------------------------------------------------------------
function ready(st) { return id => (st.cd[id] ?? 0) <= tick; }
function begin(st, sk, target) {
  const e = st.entity;
  const o = e.location;
  const tl = target.location;
  const f = norm(tl.x - o.x, tl.z - o.z);
  const wind = windTicks(sk, { enraged: st.enraged, berserk: st.c.passives.includes('berserk') ? 1 - hpRatio(e) : 0 });
  const act = { sk, target, start: tick, wind, ctx: { o: { ...o }, f, aim: { x: tl.x, z: tl.z } }, y: o.y, ay: tl.y, pulse: 0, done: false };
  if (sk.ahead) act.ctx.aim = { x: o.x + f.x * sk.ahead, z: o.z + f.z * sk.ahead };
  if (sk.shape === 'multi') act.ctx.points = scatter(sk, act.ctx.aim);
  st.act = act;
  st.cd[sk.id] = tick + sk.cd;
  const heavy = sk.anim === 'heavy' || sk.mult >= 1.8;
  anim(st, { melee: 'windup', combo: 'windup', heavy: 'heavy_windup', spin: 'heavy_windup', charge: 'charge_windup', leap: 'leap_windup', guard: 'guard', shoot: 'shoot_windup', cast: 'cast_windup', roar: 'roar_windup' }[sk.anim] ?? 'windup');
  try { e.addEffect('slowness', wind + 2, { amplifier: 5, showParticles: false }); } catch { /* 止められない */ }
  snd(e.dimension, heavy ? 'mob.ravager.roar' : sk.anim === 'cast' ? 'mob.evocation_illager.prepare_attack' : 'mob.zombie.unfect', o, heavy ? 0.7 : 1.3, 0.8);
  if (sk.move === 'blink' && valid(target)) {
    const b = { x: tl.x - f.x * 2, y: tl.y, z: tl.z - f.z * 2 };
    try { e.teleport(b, { facingLocation: tl }); fx(e.dimension, 'minecraft:knockback_roar_particle', b); } catch { /* 跳べない */ }
    act.ctx.o = { ...b };
  }
  if (sk.move === 'burrow') { effect(e, 'invisibility', wind + 4); act.ctx.o = { ...act.ctx.aim, y: tl.y }; }
  if (sk.stance === 'counter') st.counterUntil = tick + wind;
}
function track(st) {
  const a = st.act;
  const { sk } = a;
  const t = a.target;
  const left = a.wind - (tick - a.start);
  if (left > sk.lock && valid(t)) {
    const o = st.entity.location;
    const tl = t.location;
    if (sk.move !== 'burrow' && sk.move !== 'blink') a.ctx.o = { ...o };
    a.ctx.f = norm(tl.x - a.ctx.o.x, tl.z - a.ctx.o.z);
    if (sk.ahead) a.ctx.aim = { x: a.ctx.o.x + a.ctx.f.x * sk.ahead, z: a.ctx.o.z + a.ctx.f.z * sk.ahead };
    else a.ctx.aim = { x: tl.x, z: tl.z };
    a.ay = tl.y;
    if (sk.shape === 'multi') a.ctx.points = scatter(sk, a.ctx.aim);
    if (sk.shape === 'under') a.ctx.points = foesIn(st, 24).map(p => ({ x: p.location.x, z: p.location.z }));
  }
}
function foesIn(st, r) { return nearby(st, r, e => foeOf(st, e)); }
function strike(st) {
  const a = st.act;
  const { sk } = a;
  const e = st.entity;
  const dimension = e.dimension;
  const story = getStory();
  const atk = attackOf(st.c, story.cycle ?? 1, story.chapter ?? 0) * (st.enraged ? 1.15 : 1) * (st.warUntil > tick ? 1.2 : 1) * (st.turned ? 1 : quirkAttack(quirkOf(story.cycle ?? 1)));
  if (a.pulse === 0) {
    anim(st, { melee: 'strike', combo: 'combo', heavy: 'heavy_strike', spin: 'spin', charge: 'charge', leap: 'leap', guard: 'guard', shoot: 'shoot', cast: 'cast_strike', roar: 'roar' }[sk.anim] ?? 'strike');
    move(st, a);
  }
  if (sk.shape === 'self') return selfSkill(st, sk);
  if (sk.shape === 'proj') return shoot(st, a, atk);
  if (sk.shape === 'orb') { orbs.push({ st, sk, pos: { ...e.location, y: e.location.y + 1.4 }, target: a.target, life: sk.life ?? 80, atk }); return; }
  if (sk.shape === 'calamity') return cataclysm(st, a);
  const y = ['zone', 'multi', 'under', 'cross'].includes(sk.shape) ? a.ay : a.y;
  for (const p of outline(sk, a.ctx, a.pulse, 1.4, 40)) mark(dimension, p.x, y + 0.3, p.z, sk.color, 0.45, 0.35);
  if (sk.bolt) for (const p of a.ctx.points ?? [a.ctx.aim]) { try { dimension.spawnEntity('minecraft:lightning_bolt', { x: p.x, y, z: p.z }); } catch { /* 雷が落ちない */ } }
  fx(dimension, sk.anim === 'heavy' ? 'minecraft:smash_ground_particle_center' : 'minecraft:critical_hit_emitter', { x: a.ctx.aim?.x ?? e.location.x, y: y + 0.2, z: a.ctx.aim?.z ?? e.location.z });
  // 着弾の音は属性ごとに変える（火＝爆発・氷＝割れる・虚＝ソニック・聖＝鐘・毒＝唾・嵐＝雷）
  const boom = { fire: 'random.explode', frost: 'random.glass', void: 'mob.warden.sonic_boom', holy: 'beacon.power', poison: 'mob.spider.say', storm: 'random.thunder' }[sk.color];
  snd(dimension, boom ?? (sk.anim === 'heavy' ? 'random.explode' : 'mob.irongolem.throw'), e.location, sk.anim === 'heavy' ? 0.7 : 1.1, 0.7);
  hitArea(st, a, atk * sk.mult, a.pulse);
  if (sk.linger) lingers.push({ st, sk, ctx: JSON.parse(JSON.stringify(a.ctx)), y, until: tick + sk.linger[0], mult: sk.linger[1], atk, dim: dimension });
}
// ---- 天変（v1.2.0） ---------------------------------------------------------------
// 姿の見えない帯電クリーパーを、狙った場所のまわりに呼んで即時に爆発させる（威力 8 は通常 3・帯電 6 を大きく超える）。
// 足元の輪のような印は出さない。呼び声と、現れる瞬間の音と光だけが手がかり。守り（結界・縄張り）の中は壊れない。
function cataclysm(st, a) {
  const { sk } = a;
  const dimension = st.entity.dimension;
  const aim = a.ctx.aim;
  const n = Math.max(4, Math.min(12, sk.n ?? 8));
  const r = sk.r ?? 6;
  const pts = [];
  if ((sk.pattern ?? 'ring') === 'ring') {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      pts.push({ x: aim.x + Math.cos(ang) * r, z: aim.z + Math.sin(ang) * r });
    }
  } else {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, d = r * (0.3 + Math.random() * 0.7);
      pts.push({ x: aim.x + Math.cos(ang) * d, z: aim.z + Math.sin(ang) * d });
    }
  }
  pts.forEach((p, i) => system.runTimeout(() => callCataclysm(dimension, p, aim.y), i * 4));
}
function callCataclysm(dimension, p, y) {
  const at = { x: p.x, y: y + 0.2, z: p.z };
  try {
    fx(dimension, 'minecraft:knockback_roar_particle', at);
    snd(dimension, 'random.fuse', at, 1.2, 1);
    const c = spawn(dimension, 'tengai:cataclysm', at);
    if (c) system.runTimeout(() => { try { c.remove(); } catch { /* もう爆ぜた */ } }, 100);
    // 見えない追撃爆発：クリーパーの爆発に重ねて火力を落とす（地形は壊さない）
    system.runTimeout(() => { try { dimension.createExplosion(at, 4, { breaksBlocks: false, causesFire: false }); } catch { /* 爆ぜない */ } }, 12);
  } catch { /* 呼べない */ }
}
function hitArea(st, a, dmg, pulse) {
  const { sk } = a;
  const e = st.entity;
  const y = ['zone', 'multi', 'under', 'cross'].includes(sk.shape) ? a.ay : a.y;
  for (const v of foesIn(st, 34)) {
    const p = v.location;
    if (Math.abs(p.y - y) > 3.5 + (sk.kb?.[1] ?? 0) * 2) continue;
    if (!hitTest(sk, a.ctx, p, pulse)) continue;
    let mult = 1;
    if (isPlayer(v)) {
      const from = norm(e.location.x - p.x, e.location.z - p.z);
      let facing = 0;
      try { const d = v.getViewDirection(); facing = (d.x * from.x + d.z * from.z) / Math.max(0.01, Math.hypot(d.x, d.z)); } catch { /* 向きが分からない */ }
      const g = guardResult({ sneak: v.isSneaking, shield: holdsShield(v), facing, since: tick - (sneakSince.get(v.id) ?? -999), unblockable: !!sk.unblockable });
      if (g.parry) { parried(st, v); continue; }
      if (g.guard) { mult = g.mult; snd(v.dimension, 'item.shield.block', p, 1, 1); }
    }
    hurt(v, Math.max(1, dmg * mult), e);
    if (mult >= 1) for (const [id, t, amp] of sk.eff ?? []) effect(v, id, t, amp);
    if (sk.fire && mult >= 1) try { v.setOnFire(sk.fire, true); } catch { /* 燃えない */ }
    if (st.c.passives.includes('lifesteal')) heal(e, dmg * mult * 0.3);
    const kb = sk.kb;
    if (kb || sk.move === 'pull') {
      const d = sk.move === 'pull' ? norm(a.ctx.aim.x - p.x, a.ctx.aim.z - p.z) : norm(p.x - e.location.x, p.z - e.location.z);
      const s = sk.move === 'pull' ? 0.6 : (kb?.[0] ?? 0) * (mult < 1 ? 0.3 : 1);
      try { v.applyKnockback({ x: d.x * s, z: d.z * s }, (kb?.[1] ?? 0.1) * (mult < 1 ? 0.3 : 1)); } catch { /* 飛ばない */ }
    }
  }
}
function holdsShield(p) {
  try {
    const eq = p.getComponent('minecraft:equippable');
    return eq?.getEquipment('Offhand')?.typeId === 'minecraft:shield' || eq?.getEquipment('Mainhand')?.typeId === 'minecraft:shield';
  } catch { return false; }
}
function parried(st, p) {
  const e = st.entity;
  snd(e.dimension, 'item.shield.block', p.location, 0.6, 1.2);
  fx(e.dimension, 'minecraft:critical_hit_emitter', { x: e.location.x, y: e.location.y + 1.2, z: e.location.z });
  try { p.onScreenDisplay.setActionBar('§e弾いた！ §7― 体幹を大きく削った'); } catch { /* 表示できない */ }
  loseEPoise(st, st.poiseMax * (st.c.rank === 'd' ? 0.25 : 0.45), p);
}
function move(st, a) {
  const { sk } = a;
  const e = st.entity;
  try {
    if (sk.move === 'dash') {
      const len = Math.max(1, sk.len - 1);
      const to = { x: a.ctx.o.x + a.ctx.f.x * len, y: e.location.y, z: a.ctx.o.z + a.ctx.f.z * len };
      e.applyImpulse({ x: a.ctx.f.x * Math.min(3, len * 0.28), y: 0.15, z: a.ctx.f.z * Math.min(3, len * 0.28) });
      fx(e.dimension, 'minecraft:knockback_roar_particle', to);
    } else if (sk.move === 'leap' || sk.move === 'burrow') {
      const to = { x: a.ctx.aim.x, y: a.ay + 0.2, z: a.ctx.aim.z };
      e.teleport(to, { checkForBlocks: true, keepVelocity: false });
      fx(e.dimension, 'minecraft:smash_ground_particle_center', to);
      a.ctx.o = { ...to };
    } else if (sk.move === 'away') {
      e.applyImpulse({ x: -a.ctx.f.x * 1.4, y: 0.35, z: -a.ctx.f.z * 1.4 });
    }
  } catch { /* 動けない */ }
}
const PROJ = Object.freeze({ arrow: 'minecraft:arrow', fire: 'minecraft:small_fireball', snow: 'minecraft:snowball', spit: 'minecraft:llama_spit', wind: 'minecraft:wind_charge_projectile' });
function shoot(st, a, atk) {
  const e = st.entity;
  const t = a.target;
  if (!valid(t)) return;
  const from = { x: e.location.x + a.ctx.f.x * 0.8, y: e.location.y + Math.min(2.2, BODY_PLANS[st.c.body].h * st.c.sc * 0.75), z: e.location.z + a.ctx.f.z * 0.8 };
  const tl = t.location;
  for (let i = 0; i < a.sk.n; i++) {
    const spread = a.sk.n > 1 ? -a.sk.spread / 2 + (a.sk.spread * i) / (a.sk.n - 1) : 0;
    const rad = (spread * Math.PI) / 180;
    let dx = tl.x - from.x, dz = tl.z - from.z;
    [dx, dz] = [dx * Math.cos(rad) - dz * Math.sin(rad), dx * Math.sin(rad) + dz * Math.cos(rad)];
    const dy = tl.y + 1 - from.y;
    const l = Math.hypot(dx, dy, dz) || 1;
    const sp = a.sk.proj === 'arrow' ? 2.2 : 1.3;
    try {
      const p = e.dimension.spawnEntity(PROJ[a.sk.proj] ?? PROJ.arrow, from);
      const pc = p.getComponent('minecraft:projectile');
      if (pc) { pc.owner = e; pc.shoot({ x: (dx / l) * sp, y: (dy / l) * sp + l * 0.012, z: (dz / l) * sp }); }
      p.addTag(`tengai_cp_${Math.round(atk * a.sk.mult)}`);
    } catch { /* 撃てない */ }
  }
  snd(e.dimension, a.sk.proj === 'fire' ? 'mob.blaze.shoot' : 'random.bow', e.location, 1, 0.8);
}
function selfSkill(st, sk) {
  const e = st.entity;
  const allies = nearby(st, 16, v => allyOf(st, v));
  switch (sk.buff) {
    case 'war': for (const v of [e, ...allies]) effect(v, 'strength', 200, 1); st.warUntil = tick + 200; break;
    case 'heal': for (const v of [e, ...allies]) heal(v, (hp(v)?.effectiveMax ?? 20) * 0.2); fx(e.dimension, 'minecraft:totem_particle', e.location); break;
    case 'shield': for (const v of [e, ...allies]) effect(v, 'resistance', 200, 1); break;
    case 'barrier': st.barrierUntil = tick + (sk.dur ?? 160); fx(e.dimension, 'minecraft:totem_particle', e.location); break;
    case 'stealth': effect(e, 'invisibility', sk.dur ?? 80); effect(e, 'speed', sk.dur ?? 80, 1); break;
    case 'regrow': heal(e, (hp(e)?.effectiveMax ?? 40) * 0.25); break;
    case 'command': for (const v of allies) { effect(v, 'speed', 200, 1); effect(v, 'strength', 200, 0); } break;
    default: break;
  }
  if (sk.stance === 'phalanx') { st.stance = 'phalanx'; st.stanceUntil = tick + (sk.dur ?? 120); }
  if (sk.summon) summon(st, sk.summon);
  // 分け身（v1.5.0）：出せるのは本体だけ。まわりに 2 体まで。分け身自身は分け身も召喚もしない
  if (sk.clone) {
    let isClone = false, own = 0;
    try { isClone = e.hasTag('tengai_clone'); } catch { /* ない */ }
    if (!isClone) own = nearby(st, 32, v => { try { return v.hasTag('tengai_clone'); } catch { return false; } }).length;
    for (let i = 0; !isClone && own + i < 2 && i < sk.clone; i++) {
      const at = { x: e.location.x + (Math.random() - 0.5) * 4, y: e.location.y, z: e.location.z + (Math.random() - 0.5) * 4 };
      const cl = spawn(e.dimension, e.typeId, at, { tag: 'tengai_clone' });
      if (cl) system.runTimeout(() => { if (valid(cl)) { const h = hp(cl); try { h?.setCurrentValue(Math.max(1, (h.effectiveMax ?? 20) * 0.2)); } catch { /* なし */ } } }, 2);
      if (cl) system.runTimeout(() => { try { if (valid(cl)) cl.remove(); } catch { /* 消えた */ } }, 20 * 20);
    }
  }
}
function summon(st, n) {
  const e = st.entity;
  try { if (e.hasTag('tengai_clone')) return; } catch { /* ない */ }
  // 呼ぶのは 4 体まで（v1.5.0。まわりの味方を数えて、それ以上は呼ばない）
  const near = nearby(st, 24, v => allyOf(st, v)).length;
  if (near >= 4) return;
  const who = st.summons.find(([, w]) => w)?.[1];
  for (let i = 0; i < Math.min(n, 4 - near); i++) {
    const c = (who && CREATURE_BY_ID[who]) || pickCreature({ faction: st.c.faction, hab: st.c.hab[0], rank: 'z' });
    const at = { x: e.location.x + (Math.random() - 0.5) * 6, y: e.location.y + 0.2, z: e.location.z + (Math.random() - 0.5) * 6 };
    fx(e.dimension, 'minecraft:large_explosion', at);
    spawnCreature(e.dimension, at, c);
  }
}

// ---- 体幹と崩れ ---------------------------------------------------------------
function loseEPoise(st, amount, by) {
  st.poise -= amount;
  if (st.poise > 0) return;
  st.poise = st.poiseMax;
  st.act = null;
  st.staggerUntil = tick + staggerTicks(st.c.rank);
  if (st.c.passives.includes('armored')) st.broken = true;
  anim(st, 'stagger');
  try { st.entity.addEffect('slowness', staggerTicks(st.c.rank), { amplifier: 10, showParticles: false }); } catch { /* 止められない */ }
  snd(st.entity.dimension, 'random.anvil_land', st.entity.location, 0.6, 1);
  fx(st.entity.dimension, 'minecraft:critical_hit_emitter', { ...st.entity.location, y: st.entity.location.y + 1.5 });
  if (isPlayer(by)) try { by.onScreenDisplay.setActionBar(`§6${st.c.name}が崩れた！ §7― いまが好機`); } catch { /* 表示できない */ }
}

function onHurtBefore(ev) {
  const st = live.get(ev.hurtEntity?.id);
  if (!st) return;
  const src = ev.damageSource;
  const att = src?.damagingEntity;
  // 寝返った異形は、プレイヤーと味方からの傷を受けない（巻き込み防止）
  if (st.turned && att && (isPlayer(att) || familyOf(att) === 'omote')) { ev.cancel = true; return; }
  const projectile = src?.cause === 'projectile' || !!src?.damagingProjectile;
  const pas = st.c.passives;
  if (pas.includes('evasive') && !projectile && tick >= st.staggerUntil && Math.random() < 0.3) {
    ev.cancel = true;
    system.run(() => { if (valid(st.entity)) try { const a = Math.random() * Math.PI * 2; st.entity.applyImpulse({ x: Math.cos(a) * 0.8, y: 0.25, z: Math.sin(a) * 0.8 }); } catch { /* 跳べない */ } });
    return;
  }
  if (pas.includes('reflect') && projectile && Math.random() < 0.3) { ev.cancel = true; return; }
  if (st.counterUntil > tick && att && !projectile) {
    ev.cancel = true;
    st.counterUntil = 0;
    system.run(() => {
      if (!valid(st.entity) || !valid(att)) return;
      const story = getStory();
      hurt(att, attackOf(st.c, story.cycle ?? 1, story.chapter ?? 0) * (SKILLS.counter.mult ?? 2), st.entity);
      anim(st, 'strike');
      snd(st.entity.dimension, 'item.shield.block', st.entity.location, 0.8, 1.2);
      try { att.onScreenDisplay?.setActionBar('§c構え返された！ §7― 構えの間は手を出さず、離れて待て'); } catch { /* 表示できない */ }
    });
    return;
  }
  let behind = false;
  if (att) {
    try {
      const d = st.entity.getViewDirection();
      const to = norm(att.location.x - st.entity.location.x, att.location.z - st.entity.location.z);
      behind = d.x * to.x + d.z * to.z < -0.3;
    } catch { /* 向きが分からない */ }
  }
  const m = takenMult({
    staggered: st.staggerUntil > tick, recovering: st.recUntil > tick, behind, frontGuard: pas.includes('front_guard'),
    armored: pas.includes('armored'), broken: st.broken, barrier: st.barrierUntil > tick, stance: st.stanceUntil > tick ? st.stance : null,
  });
  ev.damage *= m;
  const winding = !!st.act && tick - st.act.start < st.act.wind;
  const heavy = ev.damage >= 10;
  let legend = false;
  try { legend = String(att?.getComponent('minecraft:equippable')?.getEquipment('Mainhand')?.typeId ?? '').startsWith('hakkai:legend_'); } catch { /* なし */ }
  const amount = poiseDamage(ev.damage, { winding, heavy, legend });
  system.run(() => { if (valid(st.entity)) loseEPoise(st, amount, att); });
  if (pas.includes('thorns') && att && !projectile) system.run(() => hurt(att, Math.max(1, ev.damage * 0.2), st.entity, 'thorns'));
}

function onHurtAfter({ hurtEntity, damageSource }) {
  const src = damageSource?.damagingProjectile;
  if (!src) return;
  let tagDamage = 0;
  try { const t = src.getTags().find(x => x.startsWith('tengai_cp_')); tagDamage = t ? Number(t.slice(10)) : 0; } catch { /* なし */ }
  if (tagDamage > 0 && valid(hurtEntity)) system.run(() => hurt(hurtEntity, Math.max(0, tagDamage * 0.5), damageSource.damagingEntity));
}

function onDie({ deadEntity }) {
  const st = live.get(deadEntity?.id);
  if (!st) return;
  live.delete(deadEntity.id);
  if (st.turned) {
    try { world.getEntity(st.turned)?.sendMessage(`§7配下の「${st.c.name}」が討たれた。`); } catch { /* いない */ }
    return;
  }
  if (hakkaiPresent() && (st.c.rank === 'c' || st.c.rank === 'd') && !st.c.quiet) try { system.sendScriptEvent('tengai:boss_end', JSON.stringify({ id: deadEntity.id })); } catch { /* 送れない */ }
  let loc, dimension;
  try { loc = deadEntity.location; dimension = deadEntity.dimension; } catch { return; }
  if (st.c.passives.includes('explode')) {
    // 死に爆発の予兆は音と光だけ（v1.2.0：足元の輪は出さない）
    snd(dimension, 'random.fuse', loc, 1.2, 1);
    fx(dimension, 'minecraft:large_explosion', loc);
    system.runTimeout(() => { try { dimension.createExplosion(loc, 2.5, { breaksBlocks: false, causesFire: false }); } catch { /* 爆ぜない */ } }, 24);
  }
  let child = false;
  try { child = deadEntity.hasTag('tengai_split'); } catch { child = false; }
  if (st.c.passives.includes('split') && !child) {
    for (let i = 0; i < 2; i++) {
      const e = spawn(dimension, deadEntity.typeId, { x: loc.x + (i ? 0.8 : -0.8), y: loc.y + 0.2, z: loc.z }, { tag: 'tengai_split' });
      if (e) system.runTimeout(() => { const h = valid(e) && hp(e); if (h) try { h.setCurrentValue(Math.max(1, h.effectiveMax * 0.3)); } catch { /* なし */ } }, 2);
    }
  }
  if (st.c.rank === 'd' && !st.c.quiet) tellAll(`§6災厄「${st.c.name}」を討った。`);
}

// ---- 毎ティック -----------------------------------------------------------------
function think(st) {
  const e = st.entity;
  if (st.act) {
    const a = st.act;
    const since = tick - a.start;
    if (since < a.wind) { track(st); return; }
    const pi = since - a.wind;
    const gap = Math.max(1, a.sk.gap || 1);
    if (pi % gap === 0 && a.pulse < a.sk.pulses) { strike(st); a.pulse++; }
    if (a.pulse >= a.sk.pulses) { st.recUntil = tick + (a.sk.rec ?? 8); st.act = null; st.next = st.recUntil + 6; }
    return;
  }
  if (tick < st.staggerUntil || tick < st.recUntil || tick < st.next) return;
  st.next = tick + 8;
    if (!st.enraged && (st.c.rank === 'c' || st.c.rank === 'd') && hpRatio(e) < 0.5) {
    st.enraged = true;
    st.skills = [...st.skills, ...skillIds(st.c.rage)];
    anim(st, 'roar');
    snd(e.dimension, 'mob.enderdragon.growl', e.location, 0.8, 1);
    fx(e.dimension, 'minecraft:large_explosion', e.location);
    effect(e, 'speed', 200, 1);
    try { for (const p of e.dimension.getPlayers({ location: e.location, maxDistance: 48 })) p.onScreenDisplay.setActionBar(`§c${st.c.name}が激昂した！ §7― 技が速く、増える`); } catch { /* 表示できない */ }
  }
  const t = targetOf(st);
  if (!t) return;
  const dist = Math.sqrt((t.location.x - e.location.x) ** 2 + (t.location.z - e.location.z) ** 2);
  const allies = nearby(st, 16, v => allyOf(st, v)).length;
  const sk = chooseSkill(st.skills, { dist, ready: ready(st), hpRatio: hpRatio(e), allies });
  if (sk && Math.random() < (st.c.rank === 'z' ? 0.45 : 0.75)) begin(st, sk, t);
}
function passives() {
  for (const st of live.values()) {
    const e = st.entity;
    if (!valid(e)) continue;
    const pas = st.c.passives;
    if (pas.includes('regen')) { let burning = false; try { burning = !!e.getComponent('minecraft:onfire'); } catch { /* なし */ } if (!burning) heal(e, Math.max(1, (hp(e)?.effectiveMax ?? 40) * 0.01)); }
    const aura = pas.find(p => p.endsWith('_aura'));
    const pack = pas.includes('pack') ? nearby(st, 10, v => allyOf(st, v)).length : 0;
    if (pack >= 2) effect(e, 'strength', 30, Math.min(2, pack >> 1) - 1);
    if (!aura) continue;
    for (const v of foesIn(st, 4)) {
      if (aura === 'fire_aura') try { v.setOnFire(2, true); } catch { /* 燃えない */ }
      if (aura === 'frost_aura') effect(v, 'slowness', 30, 1);
      if (aura === 'void_aura') effect(v, 'weakness', 30, 0);
    }
  }
}
function tickLingers() {
  for (let i = lingers.length - 1; i >= 0; i--) {
    const L = lingers[i];
    if (tick > L.until || !valid(L.st.entity)) { lingers.splice(i, 1); continue; }
    for (const p of outline(L.sk, L.ctx, 0, 1.6, 24)) mark(L.dim, p.x, L.y + 0.12, p.z, L.sk.color, 0.22, 0.6);
    if (tick % 20 !== 0) continue;
    for (const v of foesIn(L.st, 34)) {
      if (!hitTest(L.sk, L.ctx, v.location, 0)) continue;
      if (L.mult > 0) hurt(v, L.atk * L.mult, L.st.entity, 'magic');
      for (const [id, t, amp] of L.sk.eff ?? []) effect(v, id, Math.min(t, 30), amp);
    }
  }
}
function tickOrbs() {
  for (let i = orbs.length - 1; i >= 0; i--) {
    const O = orbs[i];
    O.life--;
    const e = O.st.entity;
    if (O.life <= 0 || !valid(e) || !valid(O.target)) { orbs.splice(i, 1); continue; }
    const t = O.target.location;
    const d = { x: t.x - O.pos.x, y: t.y + 1 - O.pos.y, z: t.z - O.pos.z };
    const l = Math.hypot(d.x, d.y, d.z) || 1;
    const sp = O.sk.speed ?? 0.45;
    O.pos = { x: O.pos.x + (d.x / l) * sp, y: O.pos.y + (d.y / l) * sp, z: O.pos.z + (d.z / l) * sp };
    mark(e.dimension, O.pos.x, O.pos.y, O.pos.z, O.sk.color, 0.5, 0.15);
    if (l < (O.sk.r ?? 1.4)) {
      hurt(O.target, O.atk * O.sk.mult, e, 'magic');
      fx(e.dimension, 'minecraft:large_explosion', O.pos);
      orbs.splice(i, 1);
    }
  }
}
function loop() {
  tick = system.currentTick;
  try { for (const p of world.getAllPlayers()) { const s = p.isSneaking; if (s && !sneakSince.has(p.id)) sneakSince.set(p.id, tick); else if (!s) sneakSince.delete(p.id); } } catch { /* なし */ }
  let n = 0;
  for (const [id, st] of live) {
    if (!valid(st.entity)) { live.delete(id); continue; }
    if (++n > MAX_LIVE_THINK && !st.act) continue;
    try { think(st); } catch (err) { st.act = null; try { globalThis.__tengaiDebugErrors?.push(err); } catch { /* なし */ } }
  }
  tickLingers();
  tickOrbs();
}

// ---- 寝返り（v1.1.0）---------------------------------------------------------------
/** 異形の格（creatures.js の rank）。異形でなければ undefined */
export function creatureRankOf(typeId) { return creatureOfEntity(typeId)?.rank; }
/** 異形の状態（寝返りの判定に使う） */
export function creatureState(e) {
  const st = valid(e) ? (live.get(e.id) ?? adopt(e)) : undefined;
  if (!st) return undefined;
  return { c: st.c, turned: !!st.turned, staggered: st.staggerUntil > tick, hpRatio: hpRatio(e) };
}
/** そのプレイヤーの配下（読み込まれているもの） */
export function turnedAllies(player) {
  const out = [];
  for (const st of live.values()) if (st.turned === player?.id && valid(st.entity)) out.push(st.entity);
  return out;
}
/** 寝返らせる（判定は ranks.js が core/merit.js の canYield で済ませてから呼ぶ） */
export function turnCreature(e, player) {
  const st = live.get(e.id) ?? adopt(e);
  if (!st) return false;
  try { e.setDynamicProperty(OWNER_PROP, player.id); } catch { return false; }
  st.turned = player.id;
  st.act = null;
  st.staggerUntil = 0;
  try { e.triggerEvent('tengai:yield'); } catch { /* 古い形 */ }
  try { e.triggerEvent('tengai:persist'); } catch { /* なし */ }
  try { e.addTag('tengai_turned'); } catch { /* なし */ }
  try { e.nameTag = `§a${st.c.name}§7（${player.name}の配下）`; } catch { /* 名前を付けられない */ }
  try { e.getComponent('minecraft:tameable')?.tame(player); } catch { /* 付いて歩く動きは下の follow で補う */ }
  const h = hp(e);
  if (h) try { h.setCurrentValue(Math.max(h.currentValue, h.effectiveMax * 0.6)); } catch { /* なし */ }
  return true;
}
/** 配下をはなす（異形は去っていく） */
export function releaseCreature(e) {
  const st = live.get(e.id);
  try { e.setDynamicProperty(OWNER_PROP, undefined); } catch { /* なし */ }
  if (st) st.turned = undefined;
  try { e.remove(); } catch { /* なし */ }
}
// 配下は持ち主に付いて歩く。離れすぎたら（同じ世界で 28 ブロック以上）そばへ呼ぶ
function follow() {
  for (const st of live.values()) {
    if (!st.turned || !valid(st.entity)) continue;
    const owner = world.getEntity(st.turned);
    if (!valid(owner) || owner.dimension.id !== st.entity.dimension.id) continue;
    const d = dist2(owner.location, st.entity.location);
    if (d > 28 * 28) {
      const a = Math.random() * Math.PI * 2;
      try { st.entity.teleport({ x: owner.location.x + Math.cos(a) * 2.5, y: owner.location.y + 0.5, z: owner.location.z + Math.sin(a) * 2.5 }, { checkForBlocks: true }); } catch { /* 呼べない */ }
    }
  }
}

export function creatureStats() {
  const by = { z: 0, e: 0, c: 0, d: 0 };
  for (const st of live.values()) by[st.c.rank]++;
  return { total: live.size, ...by };
}

export function initCreatures() {
  system.runInterval(loop, 1);
  system.runInterval(() => { try { passives(); } catch { /* 次の回 */ } }, 20);
  system.runInterval(() => { try { follow(); } catch { /* 次の回 */ } }, 40);
  try { world.beforeEvents.entityHurt?.subscribe(onHurtBefore); } catch { /* 古い版では体幹が削れない */ }
  world.afterEvents.entityHurt.subscribe(onHurtAfter);
  world.afterEvents.entityDie.subscribe(onDie);
  const take = entity => {
    let t;
    try { t = entity.typeId; } catch { return; }
    if (creatureOfEntity(t)) system.runTimeout(() => { if (valid(entity)) adopt(entity); }, 2);
  };
  try { world.afterEvents.entitySpawn.subscribe(({ entity }) => take(entity)); } catch { /* 知らせがない */ }
  try { world.afterEvents.entityLoad?.subscribe(({ entity }) => take(entity)); } catch { /* 知らせがない */ }
}
