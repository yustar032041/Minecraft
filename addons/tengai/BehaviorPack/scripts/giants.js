// 天喰い（M6）：災害級の巨獣。第二章から目覚め、歩くだけで地形を壊していく。
// 体は台本で動かす（重力も当たり判定の押し合いもない）。地形破壊は destruction.js の仕事の列に入れる。
import { system, world } from '@minecraft/server';
import { enemyDamage } from './core/balance.js';
import { GIANTS, cyclePower, giantsToWake } from './core/world_state.js';
import { planCanyon, planCrater, planLavaFlow, planSinkhole, planTransform, planUpheaval } from './core/destruction_core.js';
import { getStory, getWorld, saveWorld } from './store.js';
import { destructionStats, enqueue } from './destruction.js';
import {
  OVERWORLD, currentDay, dim, dist2, familyOf, findSpot, soundAll, storyPlayers, surfaceY, titleAll,
} from './common.js';
import { regionEvent } from './world_change.js';
import { METEOR_MOLTEN, dropMeteor } from './island.js';
import { chronicle } from './chronicle.js';

const STEP_TICKS = 10;
const SPEED = { kame: 0.8, houten: 1.6, hai: 0.9, uzu: 1.0, uro: 1.1 };
// v1.5.0 体の大きさ（ブロック）。見た目（RP の scale）と当たり判定（BP の collision_box）と、壊す範囲をそろえる。
// r：体の半径、h：高さ、hover：地面から浮く高さ（崩天竜は空を飛ぶ）。tools/tengai_gen.py の GIANT_SPECS と同じ大きさ
export const GIANT_BODY = Object.freeze({
  kame: { r: 6, h: 6, hover: 0 }, houten: { r: 5, h: 4, hover: 30 }, hai: { r: 5, h: 18, hover: 0 },
  uzu: { r: 5, h: 10, hover: 2 }, uro: { r: 2, h: 20, hover: 1 },
});
const REACH = Object.fromEntries(Object.entries(GIANT_BODY).map(([k, b]) => [k, b.r + 4]));
const brain = new Map(); // entity.id -> { type, steps, last, heading }

function giantEntities() {
  try {
    return dim(OVERWORLD).getEntities({ families: ['tengai_giant'] });
  } catch {
    return [];
  }
}

function typeOf(e) {
  const m = /^tengai:kui_(\w+)$/.exec(e.typeId);
  return m && GIANTS[m[1]] ? m[1] : undefined;
}

function hpOf(e) { try { return e.getComponent('minecraft:health'); } catch { return undefined; } }

// ---- 目覚め ------------------------------------------------------------

export function wakeGiant(type, near) {
  const players = storyPlayers(OVERWORLD);
  const anchor = near ?? players[Math.floor(Math.random() * Math.max(1, players.length))]?.location;
  if (!anchor) return false;
  const dimension = dim(OVERWORLD);
  const spot = findSpot(dimension, anchor, 70, 110, 10);
  if (!spot) return false;
  const w = getWorld();
  const old = (w.oldGiants ?? []).find(g => g.type === type);
  const elder = Math.max(old?.elder ?? 0, cyclePower(w.cycle).elder);
  const y = type === 'houten' ? spot.y + 36 : spot.y;
  let e;
  try {
    e = dimension.spawnEntity(GIANTS[type].id, { x: spot.x, y, z: spot.z }, { initialPersistence: true });
    if (elder > 0) e.triggerEvent(`tengai:elder_${elder}`);
    e.addTag('tengai_unit');
  } catch {
    return false;
  }
  const giants = [...w.giants.filter(g => g.type !== type), { type, state: 'awake', x: Math.round(spot.x), z: Math.round(spot.z), dim: 'o', elder }];
  saveWorld({ ...w, giants });
  regionEvent(OVERWORLD, spot, { type: 'giant_awake' });
  const name = `${elder ? '古き' : ''}${GIANTS[type].name}`;
  titleAll(`§7天喰い「${name}」が目覚めた`, `§8${GIANTS[type].disaster}`);
  soundAll('mob.enderdragon.growl', OVERWORLD, undefined, 99999, { volume: 0.8, pitch: 0.4 });
  chronicle(`天喰い「${name}」が目覚めた`, OVERWORLD, spot);
  // 目覚め：体のまわりの大地が割れて、岩の環がせり上がる（体の真下は掘らない）
  const r0 = GIANT_BODY[type].r + 6;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = { x: spot.x + Math.cos(a) * r0, z: spot.z + Math.sin(a) * r0 };
    const py = surfaceY(dimension, Math.floor(p.x), Math.floor(p.z)) ?? spot.y - 1;
    enqueue(OVERWORLD, planUpheaval({ x: p.x, y: py, z: p.z }, 4, 5, Math.floor(spot.x) + i), { label: '目覚め', source: p });
  }
  try { dimension.runCommand(`camerashake add @a 0.5 3 positional`); } catch { /* 揺らせない */ }
  try { e.nameTag = name; } catch { /* 名前なし */ }
  return true;
}

function checkWake() {
  const story = getStory();
  if (!story.started || story.chapter < 2 || !storyPlayers(OVERWORLD).length) return;
  const w = getWorld();
  const days = Math.max(0, currentDay() - story.startedDay);
  const list = giantsToWake(w, story.chapter, days, w.oldGiants ?? []);
  if (list.length) wakeGiant(list[0]);
}

// ---- 動き ------------------------------------------------------------

function targetFor(e) {
  let best, bd = Infinity;
  for (const p of storyPlayers(OVERWORLD)) {
    const d = dist2(p.location, e.location);
    if (d < bd) { bd = d; best = p; }
  }
  // 反転軍が近くにいれば、そちらも襲う（三つ巴）
  if (Math.random() < 0.2) {
    try {
      const han = e.dimension.getEntities({ location: e.location, maxDistance: 40, families: ['tengai_han'] });
      if (han.length) return han[0];
    } catch { /* 探せない */ }
  }
  return best;
}

// 足もとの高さ：体の下の何か所かを調べ、いちばん高いところに立つ（自分で開けた穴に落ちていかない）
function footprintGround(dimension, x, z, r) {
  let best;
  const pts = [[0, 0]];
  for (let i = 0; i < 8; i++) pts.push([Math.cos((i * Math.PI) / 4) * r * 0.9, Math.sin((i * Math.PI) / 4) * r * 0.9]);
  for (const [dx, dz] of pts) {
    const y = surfaceY(dimension, Math.floor(x + dx), Math.floor(z + dz));
    if (y !== undefined && (best === undefined || y > best)) best = y;
  }
  return best;
}
const FLOOR_Y = { uzu: 30 };
function moveGiant(e, type, b) {
  const t = targetFor(e);
  if (!t) return;
  const from = e.location;
  const dx = t.location.x - from.x, dz = t.location.z - from.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const near = len < REACH[type];
  const sp = near ? 0 : SPEED[type] * (STEP_TICKS / 20) * 2 * (b.enraged ? 1.35 : 1);
  const nx = from.x + (dx / len) * Math.min(sp, len), nz = from.z + (dz / len) * Math.min(sp, len);
  const body = GIANT_BODY[type];
  const g = footprintGround(e.dimension, nx, nz, body.r);
  // 歩く高さ：登りは 1 歩 3 ブロックまで、下りは 1 歩 1 ブロックまで。地形が壊れても急に沈まない
  if (b.level === undefined) b.level = (g ?? Math.floor(from.y) - 1 - body.hover) + 1;
  const want = g !== undefined ? g + 1 : b.level;
  if (want > b.level) b.level = Math.min(want, b.level + 3);
  else b.level = Math.max(want, b.level - 1, FLOOR_Y[type] ?? 52);
  let ny = b.level + body.hover;
  if (type === 'houten') ny += Math.sin(b.steps / 6) * 4;
  const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
  b.heading = { x: dx / len, z: dz / len };
  try {
    e.teleport({ x: nx, y: ny, z: nz }, { rotation: { x: 0, y: yaw } });
  } catch { /* 読み込まれていない */ }
  b.last = { x: from.x, y: from.y, z: from.z };
  b.target = t;
  if (near) strike(e, type, b);
}

// 近くの相手を叩く（v1.5.0：体の大きさに合った範囲で、前方の地面ごと叩き割る。防具を通す傷つき）
function strike(e, type, b) {
  if (b && (b.strikeAt ?? 0) > b.steps) return;
  if (b) b.strikeAt = b.steps + 2;
  const loc = e.location;
  const body = GIANT_BODY[type];
  const h = b?.heading ?? { x: 0, z: 1 };
  const hit = ahead(loc, h, body.r + 2);
  const y = b?.level !== undefined ? b.level - 1 : loc.y - 1;
  const at = { x: hit.x, y, z: hit.z };
  const dmg = enemyDamage((type === 'hai' ? 10 : 8) * (b?.enraged ? 1.3 : 1));
  try {
    for (const v of e.dimension.getEntities({ location: { x: at.x, y: at.y + 1, z: at.z }, maxDistance: body.r + 5 })) {
      const f = familyOf(v);
      if (f === 'kui' || v.id === e.id) continue;
      if (v.typeId === 'tengai:falling_block' || v.typeId === 'minecraft:item') continue;
      v.applyDamage(dmg, { cause: 'entityAttack', damagingEntity: e });
      // v2.2.3: 防具を通す傷も衝撃吸収（黄色いハート）を消費する（magic・防具では減らない）
      if (v.typeId === 'minecraft:player') { try { v.applyDamage(enemyDamage(3), { cause: 'magic', damagingEntity: e }); } catch { /* 通じない */ } }
      v.applyKnockback({ x: (v.location.x - loc.x) * 0.25, z: (v.location.z - loc.z) * 0.25 }, 0.7);
    }
    e.dimension.spawnParticle('minecraft:huge_explosion_emitter', { x: at.x, y: at.y + 1, z: at.z });
  } catch { /* 当たらない */ }
  shake(e, 0.45, 1, 48);
  soundAll('mace.heavy_smash_ground', OVERWORLD, at, 64, { volume: 1, pitch: 0.5 });
  if (type !== 'houten' && destructionStats().queue <= 6) {
    // v2.2.5: 深い穴はやめて、浅く・広く。歩みの先にも浅い通り道を開けて、
    // 動きながら破壊した跡が残る（深い落下用の穴は作らない）。
    const trail = groundAt(e, ahead(loc, h, body.r + 9));
    if (trail) enqueue(OVERWORLD, planCrater(trail, Math.max(4, Math.round(body.r * 1.1)), (b?.steps ?? 0) + 1, { depthRatio: 0.12, clearAbove: 8 }), { label: '天喰いの通り道', source: trail });
    enqueue(OVERWORLD, planCrater(at, Math.max(4, Math.round(body.r * 1.05)), b?.steps ?? 0, { depthRatio: 0.18, clearAbove: 10 }), { label: '天喰いの一撃', source: at });
  }
}

// ---- 災害の演出 ----------------------------------------------------------------
function shake(e, power, secs, r = 72) {
  try { e.runCommand(`camerashake add @a[r=${r}] ${power} ${secs} positional`); } catch { /* 揺らせない */ }
}
// 地面を走る衝撃の輪（数ティックかけて広がる）
function shockRing(e, center, radius, particle = 'minecraft:smash_ground_particle_center') {
  for (let k = 1; k <= 4; k++) {
    system.runTimeout(() => {
      const r = (radius * k) / 4;
      const n = Math.max(8, Math.round(r * 1.2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        try { e.dimension.spawnParticle(particle, { x: center.x + Math.cos(a) * r, y: center.y + 1, z: center.z + Math.sin(a) * r }); } catch { /* 演出だけ */ }
      }
    }, k * 3);
  }
}
const ahead = (loc, h, d, side = 0) => ({ x: loc.x + h.x * d - h.z * side, z: loc.z + h.z * d + h.x * side });
function groundAt(e, p) {
  const y = surfaceY(e.dimension, Math.floor(p.x), Math.floor(p.z));
  return y === undefined ? undefined : { x: p.x, y, z: p.z };
}
function job(ops, label, source) { if (ops?.length) enqueue(OVERWORLD, ops, { label, source }); }

// 災害（それぞれの天喰いの持ち味）。v1.5.0：足もとを掘り続けるのをやめ、
// 体の大きさに合った足あと・まわりへ走る地割れ・前方への一撃・遠くに落ちる岩や噴火で、災害らしく壊す
function disaster(e, type, b) {
  const loc = e.location;
  const s = b.steps;
  const body = GIANT_BODY[type];
  const h = b.heading ?? { x: 0, z: 1 };
  const busy = destructionStats().queue > 6; // 破壊の仕事がたまっているときは控えめにする
  const ground = { x: loc.x, y: b.level !== undefined ? b.level - 1 : loc.y - 1, z: loc.z };
  // 天変（v1.2.0）：姿の見えない帯電クリーパーの嵐。怒ったときは間隔が縮む
  const calamityAt = b.enraged ? 45 : 60;
  if (s % calamityAt === 15 && b.target && destructionStats().queue <= 8) calamity(e, type, b);
  switch (type) {
    case 'kame':
      if (s % 30 === 18) splitTheEarth(e, type, b, busy); // とっておき：大地を縦に割り、壁で閉じる
      if (s % 3 === 0) {
        // 一歩：左右の足が交互に地面を踏み抜き、衝撃の輪が走る
        const side = (s / 3) % 2 ? body.r * 0.6 : -body.r * 0.6;
        const foot = groundAt(e, ahead(loc, h, body.r * 1.0, side));
      quake(e, 16, 3);
        shake(e, 0.25, 0.6, 48);
        if (foot) {
          shockRing(e, foot, 14);
          if (!busy) job(planCrater(foot, Math.round(body.r * 0.7), s, { depthRatio: 0.12, clearAbove: 8 }), '大亀の足あと', foot);
        }
      }
      if (s % 12 === 0 && !busy) {
        // 地割れ：足もとから外へ、三方向に走る
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const from = { x: loc.x + Math.cos(a) * (body.r + 1), z: loc.z + Math.sin(a) * (body.r + 1) };
          const len = 14 + Math.random() * 10;
          const to = { x: from.x + Math.cos(a) * len, z: from.z + Math.sin(a) * len };
          const y = surfaceY(e.dimension, Math.floor(to.x), Math.floor(to.z)) ?? ground.y;
          job(planCanyon(from, to, Math.min(ground.y, y), 4, 2, s + i), '大亀の地割れ', to);
        }
        // 飛び散る岩
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 10;
          const p = groundAt(e, { x: loc.x + Math.cos(a) * d, z: loc.z + Math.sin(a) * d });
          if (p) dropMeteor(OVERWORLD, p, { size: 2, radius: 2, damage: 4 });
        }
        soundAll('random.explode', OVERWORLD, loc, 96, { volume: 0.8, pitch: 0.4 });
      }
      if (s % 36 === 0 && !busy) {
        // 大地震：前方の地面がせり上がり、岩の壁になる
        const p = groundAt(e, ahead(loc, h, body.r + 12));
        if (p) {
          job(planUpheaval(p, 7, 6, s), '大亀の隆起', p);
          shake(e, 0.6, 2.5, 96);
          titleNear(e, '§6大地が裂けた', '§7地鳴りの大亀の大地震');
        }
      }
      break;
    case 'houten':
      if (s % 45 === 20 && b.target) meteorBarrage(e, type, b, busy); // とっておき：隕石の列
      if (s % 4 === 0) {
        for (const p of storyPlayers(OVERWORLD)) {
          if (dist2(p.location, loc) > 80 * 80) continue;
          for (let i = 0; i < 2; i++) {
            const at = { x: p.location.x + (Math.random() - 0.5) * 24, z: p.location.z + (Math.random() - 0.5) * 24 };
            const y = surfaceY(e.dimension, Math.floor(at.x), Math.floor(at.z));
            if (y !== undefined) dropMeteor(OVERWORLD, { x: at.x, y, z: at.z }, { size: 2, radius: busy ? 2 : 3, damage: 5, looks: METEOR_MOLTEN, burn: true });
          }
        }
      }
      if (s % 10 === 0 && !busy && b.target) {
        // 崩天の息：地面を焼きながら一直線に走る炎
        const t = b.target.location;
        for (let i = 0; i <= 4; i++) {
          const p = groundAt(e, { x: loc.x + (t.x - loc.x) * (i / 4), z: loc.z + (t.z - loc.z) * (i / 4) });
          if (!p) continue;
          job(planTransform(p, 3, 'nether', s + i, { depth: 2, chance: 0.8 }), '崩天の息', p);
          // （mobflame_emitter は空や地面に出すと消えないので、1 回で消える炎の粒を散らす）
          system.runTimeout(() => { try { for (let k = 0; k < 6; k++) e.dimension.spawnParticle('minecraft:mobflame_single', { x: p.x + (Math.random() - 0.5) * 3, y: p.y + 1 + Math.random(), z: p.z + (Math.random() - 0.5) * 3 }); e.dimension.spawnParticle('minecraft:large_explosion', { x: p.x, y: p.y + 1, z: p.z }); } catch { /* 演出 */ } }, i * 3);
        }
        soundAll('mob.enderdragon.flap', OVERWORLD, loc, 96, { volume: 1, pitch: 0.5 });
      }
      if (s % 30 === 0 && b.target) {
        // 崩天落とし：天を割る大きな隕石
        const p = groundAt(e, { x: b.target.location.x + (Math.random() - 0.5) * 8, z: b.target.location.z + (Math.random() - 0.5) * 8 });
        if (p) {
          dropMeteor(OVERWORLD, p, { size: 4, radius: busy ? 4 : 7, damage: 6, looks: METEOR_MOLTEN, burn: true });
          titleNear(e, '§c天が崩れる', '§7崩天竜が空を割った');
          shake(e, 0.5, 2, 96);
        }
      }
      break;
    case 'hai':
      if (s % 40 === 25) ashSurge(e, type, b, busy); // とっておき：灰の雲と火口の列
      if (s % 2 === 0) {
        try { e.dimension.spawnParticle('minecraft:campfire_tall_smoke_particle', { x: loc.x, y: loc.y + body.h, z: loc.z }); } catch { /* 演出 */ }
      }
      if (s % 5 === 0 && !busy) job(planTransform(ground, 10, 'ash', s, { depth: 2, chance: 0.6 }), '灰の荒野', ground);
      if (s % 14 === 0 && !busy) {
        // 噴火：まわりの地面から火口が開く
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 10;
          const p = groundAt(e, { x: loc.x + Math.cos(a) * d, z: loc.z + Math.sin(a) * d });
          if (!p) continue;
          job(planLavaFlow(p, 10, s + i), '噴火', p);
          for (let y = 0; y < 18; y += 3) system.runTimeout(() => { try { e.dimension.spawnParticle('minecraft:lava_particle', { x: p.x, y: p.y + y, z: p.z }); } catch { /* 演出 */ } }, y);
        }
        shake(e, 0.35, 1.5, 72);
        soundAll('random.explode', OVERWORLD, loc, 96, { volume: 0.7, pitch: 0.3 });
      }
      break;
    case 'uzu':
      if (s % 36 === 28 && b.target) theSwallow(e, type, b, busy); // とっておき：一面を引きずり込み沈める
      pull(e, 22);
      if (s % 3 === 0) {
        for (let i = 0; i < 10; i++) {
          const a = s * 0.6 + (i / 10) * Math.PI * 2;
          try { e.dimension.spawnParticle('minecraft:water_splash_particle_manual', { x: loc.x + Math.cos(a) * (body.r + 4), y: ground.y + 1.5, z: loc.z + Math.sin(a) * (body.r + 4) }); } catch { /* 演出 */ }
        }
      }
      if (s % 8 === 0 && !busy && b.target) {
        // 大渦：狙った相手の足もとに渦が開き、陸が沈む
        const p = groundAt(e, { x: b.target.location.x + (Math.random() - 0.5) * 10, z: b.target.location.z + (Math.random() - 0.5) * 10 });
        if (p) {
          job(planSinkhole(p, 9, 2, s), '大渦', p);
          job(planTransform(p, 10, 'flood', s, { depth: 2, chance: 0.5 }), '水没', p);
          shockRing(e, p, 10, 'minecraft:water_splash_particle_manual');
          shake(e, 0.3, 1.2, 48);
        }
      }
      break;
    case 'uro':
      if (s % 32 === 20 && b.target) voidTide(e, type, b, busy); // とっておき：裏側へ回り込み奈落で閉じる
      if (s % 4 === 0 && !busy) {
        // 虚の爪：前方を三本の奈落で切り裂く（自分の下は掘らない）
        for (const side of [-2.5, 0, 2.5]) {
          const a = ahead(loc, h, body.r + 2, side), z = ahead(loc, h, body.r + 16, side * 1.6);
          const ya = groundAt(e, a), yb = groundAt(e, z);
          if (!ya || !yb) continue;
          job(planCanyon(a, z, Math.min(ya.y, yb.y), 3, 2, s + side), '虚の爪', a);
        }
        shockRing(e, ground, 8, 'minecraft:basic_portal_particle');
        soundAll('mob.warden.sonic_boom', OVERWORLD, loc, 80, { volume: 0.6, pitch: 0.4 });
        shake(e, 0.3, 1, 56);
      }
      if (s % 2 === 0) {
        for (let i = 0; i < 4; i++) {
          try { e.dimension.spawnParticle('minecraft:basic_portal_particle', { x: loc.x + (Math.random() - 0.5) * 8, y: loc.y + Math.random() * body.h, z: loc.z + (Math.random() - 0.5) * 8 }); } catch { /* 演出 */ }
        }
      }
      break;
    default:
      break;
  }
}

function titleNear(e, title, sub) {
  titleAll(title, sub, OVERWORLD, e.location, 96);
}

// ---- 天変（v1.2.0） ---------------------------------------------------------------
// 姿の見えない帯電クリーパー（tengai:cataclysm・威力 7＋見えない追撃爆発）を、狙った相手のまわりに呼んで即時に爆発させる。
// 足元の輪のような印は出さない。ヒューという呼びの音と、現れる瞬間の光だけが手がかり。
// 守り（結界・縄張り）の中は destruction.js がブロックを壊させない。
function calamity(e, type, b) {
  const t = b.target;
  if (!t) return;
  const p = groundAt(e, t.location);
  if (!p) return;
  const spots = [];
  const n = b.enraged ? 12 : 9;
  if (type === 'kame') { // 大崩落：まわりをぐるりと囲む輪
    const r = 7 + Math.random() * 2;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; spots.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }); }
  } else if (type === 'houten') { // 天焦がし：狙った場所を横切る二本の炎の帯
    const a = Math.random() * Math.PI;
    for (const off of [-3.5, 3.5]) for (let i = -2; i <= 2; i++) spots.push({ x: p.x + Math.cos(a) * i * 4 - Math.sin(a) * off, z: p.z + Math.sin(a) * i * 4 + Math.cos(a) * off });
  } else if (type === 'hai') { // 灰の豪雨：めった打ちのようにばらまく
    for (let i = 0; i < n + 2; i++) { const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 11; spots.push({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }); }
  } else if (type === 'uzu') { // 渦の雷：外から内へ渦を巻いて沈める
    for (let i = 0; i < n; i++) { const a = i * 0.9, d = Math.max(2, 10 - i); spots.push({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }); }
  } else { // 虚の雷鳴：狙った相手を貫く一直線
    const hd = b.heading ?? { x: 0, z: 1 };
    for (let i = -3; i <= 3; i++) spots.push({ x: p.x + hd.x * i * 3.5, z: p.z + hd.z * i * 3.5 });
  }
  titleNear(e, { kame: '§6大崩落', houten: '§c天焦がし', hai: '§7灰の豪雨', uzu: '§b渦の雷', uro: '§5虚の雷鳴' }[type] ?? '§c天変',
    '§7天喰いが空を割った ― 音がしたら走れ');
  shake(e, 0.5, 2, 96);
  soundAll('mob.enderdragon.growl', OVERWORLD, e.location, 96, { volume: 0.8, pitch: 0.6 });
  spots.forEach((s2, i) => system.runTimeout(() => cataclysmAt(e, s2.x, s2.z), i * 3));
  // 怒っているときは二波が来る。一波目が割れた地面に、さらに深く追い打ちをかける
  if (b.enraged) spots.forEach((s2, i) => system.runTimeout(() => cataclysmAt(e, s2.x + (Math.random() - 0.5) * 3, s2.z + (Math.random() - 0.5) * 3), 36 + i * 3));
}

// 天変の1発：帯電クリーパー（威力 7）を落とし、その爆発に重ねて「見えない追撃爆発」を撃つ。
// 追撃爆発は地形を壊さない（守りの中は安全）。クリーパーの爆発が地形を割る（守りの外は災害の傷が残る）。
function cataclysmAt(e, x, z) {
  try {
    const y = surfaceY(e.dimension, Math.floor(x), Math.floor(z));
    if (y === undefined) return;
    const at = { x, y: y + 0.2, z };
    e.dimension.spawnParticle('minecraft:knockback_roar_particle', at);
    e.dimension.runCommand(`playsound random.fuse @a[r=72] ${Math.round(at.x)} ${Math.round(at.y)} ${Math.round(at.z)} 1 1.1`);
    const c = e.dimension.spawnEntity('tengai:cataclysm', at);
    if (c) system.runTimeout(() => { try { c.remove(); } catch { /* もう爆ぜた */ } }, 100);
    system.runTimeout(() => { try { e.dimension.createExplosion(at, 4, { breaksBlocks: false, causesFire: false }); } catch { /* 爆ぜない */ } }, 12);
  } catch { /* 読み込まれていない */ }
}

// ---- それぞれの天喰いの、とっておきの災害（v1.3.0。どれも足元の輪は出さず、声と揺れで読む） ----

// 割れる大地（大亀）：目の前の大地を縦に割り、両脇を隆起の壁で塞いで逃げ道を絞る
function splitTheEarth(e, type, b, busy) {
  const loc = e.location;
  const h = b.heading ?? { x: 0, z: 1 };
  titleNear(e, '§6割れる大地', '§7地鳴りの大亀が身を沈めた');
  soundAll('random.explode', OVERWORLD, loc, 96, { volume: 1, pitch: 0.3 });
  shake(e, 0.7, 3, 96);
  quake(e, 18, 4);
  if (busy) return;
  const from = ahead(loc, h, GIANT_BODY[type].r + 2);
  const to = ahead(loc, h, GIANT_BODY[type].r + 26);
  const yf = surfaceY(e.dimension, Math.floor(from.x), Math.floor(from.z));
  const yt = surfaceY(e.dimension, Math.floor(to.x), Math.floor(to.z));
  if (yf === undefined || yt === undefined) return;
  job(planCanyon(from, to, Math.min(yf, yt), 4, 3, b.steps), '割れる大地', to);
  for (const side of [-5, 5]) {
    const p = groundAt(e, ahead(loc, h, GIANT_BODY[type].r + 14, side));
    if (p) job(planUpheaval(p, 5, 6, b.steps + side), '大地の壁', p);
  }
}

// 天を焼く隕石の列（崩天竜）：狙った相手へ向かって、隕石が一直線に4連で坠ちる
function meteorBarrage(e, type, b, busy) {
  const t = b.target;
  if (!t) return;
  const h = b.heading ?? { x: 0, z: 1 };
  titleNear(e, '§c天を焼く隕石の列', '§7崩天竜が空を引き裂いた');
  soundAll('mob.enderdragon.flap', OVERWORLD, e.location, 96, { volume: 1, pitch: 0.4 });
  shake(e, 0.5, 2, 96);
  for (let i = 1; i <= 4; i++) {
    system.runTimeout(() => {
      try {
        const tl = t.location;
        const p = groundAt(e, { x: tl.x + h.x * i * 5, z: tl.z + h.z * i * 5 });
        if (p) dropMeteor(OVERWORLD, p, { size: 3, radius: busy ? 3 : 4 + i, damage: 6, looks: METEOR_MOLTEN, burn: true });
      } catch { /* 落ちない */ }
    }, i * 8);
  }
}

// 灰の高潮（灰の巨人）：あたりを灰の雲が包み、視界と足を奪い、火口が三方向に開く
function ashSurge(e, type, b, busy) {
  const loc = e.location;
  titleNear(e, '§8灰の高潮', '§7灰の巨人が息を吸い込んだ');
  soundAll('random.explode', OVERWORLD, loc, 96, { volume: 0.6, pitch: 0.2 });
  shake(e, 0.4, 2, 72);
  try {
    for (const v of e.dimension.getEntities({ location: loc, maxDistance: 32 })) {
      const f = familyOf(v);
      if (f === 'kui' || v.typeId === 'minecraft:item' || v.typeId === 'tengai:falling_block') continue;
      if (v.typeId === 'minecraft:player') {
        v.addEffect('blindness', 120, { amplifier: 0 });
        v.addEffect('slowness', 160, { amplifier: 2 });
      } else {
        v.applyDamage(enemyDamage(4), { cause: 'entityAttack', damagingEntity: e });
      }
      try { v.setOnFire(3, true); } catch { /* 燃えない */ }
    }
  } catch { /* 届かない */ }
  for (let k = 0; k < 24; k++) {
    system.runTimeout(() => {
      const a = Math.random() * Math.PI * 2, d = Math.random() * 26;
      try { e.dimension.spawnParticle('minecraft:campfire_tall_smoke_particle', { x: loc.x + Math.cos(a) * d, y: loc.y + 2, z: loc.z + Math.sin(a) * d }); } catch { /* 演出 */ }
    }, k * 3);
  }
  if (busy) return;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const p = groundAt(e, { x: loc.x + Math.cos(a) * 16, z: loc.z + Math.sin(a) * 16 });
    if (p) job(planLavaFlow(p, 14, b.steps + i), '灰の高潮の火口', p);
  }
}

// 呑み込み（渦の王）：あたり一面を渦の中心へ強く引きずり込み、狙った陸ごと沈める
function theSwallow(e, type, b, busy) {
  const loc = e.location;
  const t = b.target;
  titleNear(e, '§b呑み込み', '§7渦の王が海を引き寄せた');
  soundAll('item.trident.thunder', OVERWORLD, loc, 96, { volume: 1, pitch: 0.7 });
  shake(e, 0.5, 2.5, 96);
  try {
    for (const v of e.dimension.getEntities({ location: loc, maxDistance: 30 })) {
      if (familyOf(v) === 'kui') continue;
      const dx = loc.x - v.location.x, dz = loc.z - v.location.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      v.applyKnockback({ x: (dx / len) * 0.55, z: (dz / len) * 0.55 }, 0);
    }
  } catch { /* 引き寄せられない */ }
  if (!t) return;
  const p = groundAt(e, t.location);
  if (!p) return;
  shockRing(e, p, 14, 'minecraft:water_splash_particle_manual');
  if (busy) return;
  job(planSinkhole(p, 12, 3, b.steps), '呑み込み', p);
  job(planTransform(p, 12, 'flood', b.steps, { depth: 2, chance: 0.6 }), '水没', p);
}

// 虚の満ち引き（虚）：世界の裏側へ回り込み、相手を三方向の奈落で閉じ込める
function voidTide(e, type, b, busy) {
  const t = b.target;
  if (!t) return;
  titleNear(e, '§5虚の満ち引き', '§7虚が世界の裏側へ回り込んだ');
  soundAll('mob.warden.sonic_boom', OVERWORLD, e.location, 80, { volume: 0.5, pitch: 1.4 });
  const tv = t.location;
  const h = b.heading ?? { x: 0, z: 1 };
  try { e.teleport({ x: tv.x + h.x * 2.5, y: tv.y + 8, z: tv.z + h.z * 2.5 }); } catch { /* 飛べない */ }
  try {
    for (const p of e.dimension.getPlayers({ location: tv, maxDistance: 24 })) p.addEffect('darkness', 100, { amplifier: 0 });
  } catch { /* 見えない */ }
  for (let k = 0; k < 12; k++) {
    try { e.dimension.spawnParticle('minecraft:basic_portal_particle', { x: tv.x + (Math.random() - 0.5) * 6, y: tv.y + Math.random() * 4, z: tv.z + (Math.random() - 0.5) * 6 }); } catch { /* 演出 */ }
  }
  if (busy || destructionStats().queue > 8) return;
  const p = groundAt(e, tv);
  if (!p) return;
  for (const side of [-3, 0, 3]) {
    const a = ahead(p, h, 12, side);
    const z2 = ahead(p, h, -12, side);
    const ya = groundAt(e, a), yb = groundAt(e, z2);
    if (!ya || !yb) continue;
    job(planCanyon(a, z2, Math.min(ya.y, yb.y), 3, 2, b.steps + side), '虚の満ち引き', p);
  }
}

function quake(e, r, dmg) {
  try {
    for (const v of e.dimension.getEntities({ location: e.location, maxDistance: r })) {
      if (familyOf(v) === 'kui' || v.typeId === 'tengai:falling_block') continue;
      v.applyDamage(enemyDamage(dmg), { cause: 'entityAttack', damagingEntity: e });
      v.applyKnockback({ x: 0, z: 0 }, 0.5);
    }
    e.dimension.spawnParticle('minecraft:smash_ground_particle_center', e.location);
  } catch { /* 当たらない */ }
  soundAll('random.explode', OVERWORLD, e.location, 64, { volume: 0.4, pitch: 0.3 });
}

function pull(e, r) {
  try {
    for (const v of e.dimension.getEntities({ location: e.location, maxDistance: r })) {
      if (familyOf(v) === 'kui') continue;
      const dx = e.location.x - v.location.x, dz = e.location.z - v.location.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      v.applyKnockback({ x: (dx / len) * 0.35, z: (dz / len) * 0.35 }, 0);
    }
  } catch { /* 引き寄せられない */ }
}

function tick() {
  if (!getStory().started) return;
  const list = giantEntities();
  const w = getWorld();
  let changed = false;
  const giants = w.giants.map(g => ({ ...g }));
  for (const e of list) {
    const type = typeOf(e);
    if (!type) continue;
    let b = brain.get(e.id);
    if (!b) { b = { type, steps: 0 }; brain.set(e.id, b); }
    b.steps++;
    // 怒り（v1.2.0）：体力が半分を切ると、歩みと天変が激しくなる
    if (!b.enraged) {
      const h = hpOf(e);
      if (h && h.currentValue > 0 && h.currentValue < h.effectiveMax * 0.5) {
        b.enraged = true;
        titleNear(e, '§c天喰いが怒った', '§7歩みが速くなり、天変が近づく');
        soundAll('mob.enderdragon.growl', OVERWORLD, e.location, 96, { volume: 0.8, pitch: 0.6 });
        shake(e, 0.5, 1.5, 96);
        try { e.dimension.spawnParticle('minecraft:huge_explosion_emitter', e.location); } catch { /* 演出 */ }
      }
    }
    moveGiant(e, type, b);
    disaster(e, type, b);
    const g = giants.find(x => x.type === type);
    if (g && b.steps % 6 === 0) { g.x = Math.round(e.location.x); g.z = Math.round(e.location.z); changed = true; }
  }
  if (changed) saveWorld({ ...w, giants });
}

function onDie({ deadEntity }) {
  let type, loc;
  try {
    type = typeOf(deadEntity);
    loc = deadEntity.location;
    brain.delete(deadEntity.id);
  } catch {
    return;
  }
  if (!type) return;
  const w = getWorld();
  saveWorld({ ...w, giants: w.giants.map(g => (g.type === type ? { ...g, state: 'dead' } : g)), oldGiants: (w.oldGiants ?? []).filter(g => g.type !== type) });
  regionEvent(OVERWORLD, loc, { type: 'kill_kui', giant: true });
  titleAll(`§b天喰い「${GIANTS[type].name}」を倒した`, '§7部位を拾って、印の材料にしよう');
  chronicle(`天喰い「${GIANTS[type].name}」が倒された`, OVERWORLD, loc);
  try { deadEntity.dimension.spawnParticle('minecraft:huge_explosion_emitter', loc); } catch { /* 演出 */ }
}

export function giantSummary() {
  const w = getWorld();
  return w.giants.map(g => `${GIANTS[g.type].name}：${g.state === 'dead' ? '倒した' : g.state === 'awake' ? `暴れている（${g.x}, ${g.z}）` : '眠っている'}`);
}

export function initGiants() {
  // 体は地形を通り抜ける。地面にめり込んでも窒息しない（BP の damage_sensor・breathable に加えて念のため）
  try {
    world.beforeEvents.entityHurt?.subscribe(ev => {
      const c = ev.damageSource?.cause;
      if (c === 'suffocation' || c === 'fall' || c === 'flyIntoWall' || c === 'drowning' || c === 'lava' || c === 'fire' || c === 'fireTick') { ev.cancel = true; return; }
      // 災害級：一撃で削れるのは最大体力の 4% まで（八界風記の大技でも一瞬では倒れない）
      const hp = ev.hurtEntity.getComponent('minecraft:health');
      if (hp) ev.damage = Math.min(ev.damage, Math.max(30, hp.effectiveMax * 0.04));
    }, { entityFilter: { families: ['tengai_giant'] } });
  } catch { /* 古い版 */ }
  system.runInterval(tick, STEP_TICKS);
  system.runInterval(checkWake, 20 * 60);
  world.afterEvents.entityDie.subscribe(onDie, { entityTypes: Object.values(GIANTS).map(g => g.id) });
}
