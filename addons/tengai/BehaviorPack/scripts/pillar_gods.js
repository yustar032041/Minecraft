// 二柱（M7）：世界を切り分けた刃（ウィザーの姿）と、その傷を見張る番竜（エンダードラゴンの姿）。
// ウィザーの首（頭蓋骨）を最初に3つそろえた勢力で、刃の目覚め方が変わる。
//   表の連合：楔炉に頭蓋骨を納める → 味方の「楔の刃」
//   反転軍・天喰い：夜ごとに墓所から首を奪っていく → 敵の「裏の枯れ王」「枯れ王」
// 番竜は第三章で、その時いちばん強い勢力の側に付く。
import { system, world } from '@minecraft/server';
import { enemyDamage } from './core/balance.js';
import { WITHER_FORMS, dragonSide, witherAwakening } from './core/world_state.js';
import { planTransform } from './core/destruction_core.js';
import { getStory, getWorld, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import { OVERWORLD, dim, dist2, familyOf, findSpot, soundAll, storyPlayers, tellAll, titleAll } from './common.js';
import { regionEvent, totals } from './world_change.js';
import { wakeGiant } from './giants.js';
import { chronicle } from './chronicle.js';

const SKULL = 'minecraft:wither_skeleton_skull';
const FORM_EVENT = { blade: 'tengai:form_0', ura: 'tengai:form_1', king: 'tengai:form_2' };
const brains = new Map();
let lastNight = -1;

// ---- 首を集める ------------------------------------------------------

export function addSkull(faction, n = 1, who) {
  const w = getWorld();
  if (w.witherForm) return;
  const skulls = { ...w.skulls, [faction]: Math.min(3, (w.skulls[faction] ?? 0) + n) };
  saveWorld({ ...w, skulls });
  const label = { omote: '§b表の連合', han: '§c反転軍', kui: '§7天喰い' }[faction];
  tellAll(`${label}§rがウィザーの首を手に入れた。§7（表 ${skulls.omote}／反転 ${skulls.han}／天喰い ${skulls.kui}　先に3つそろえた勢力で、刃の目覚め方が決まる）`);
  const form = witherAwakening(skulls);
  if (form) awakenWither(form, who);
}

function onForge({ block, itemStack, player }) {
  if (block?.typeId !== 'tengai:forge' || itemStack?.typeId !== SKULL) return;
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    const slot = player.selectedSlotIndex;
    const it = inv?.getItem(slot);
    if (!it || it.typeId !== SKULL) return;
    if (it.amount > 1) { it.amount -= 1; inv.setItem(slot, it); } else inv.setItem(slot, undefined);
    player.dimension.spawnParticle('minecraft:soul_particle', { x: block.x + 0.5, y: block.y + 1.2, z: block.z + 0.5 });
    player.playSound('block.end_portal_frame.fill', { volume: 1 });
  } catch {
    return;
  }
  addSkull('omote', 1, player);
}

// 反転軍と天喰いも、夜ごとにネザーの墓所から首を奪っていく（勢力の強さに応じて）
function nightlyTheft() {
  const story = getStory();
  if (!story.started || story.chapter < 1 || getWorld().witherForm) return;
  let t = 0, day = 0;
  try { t = world.getTimeOfDay(); day = world.getDay(); } catch { return; }
  if (t < 18000 || t > 18400 || lastNight === day) return;
  lastNight = day;
  const tot = totals();
  if (Math.random() < tot.han * 0.9) addSkull('han');
  else if (story.chapter >= 2 && Math.random() < tot.kui * 0.9) addSkull('kui');
}

// ウィザースケルトンを倒した者の勢力にも、まれに首が渡る
function onWitherSkeletonDie({ damageSource }) {
  const killer = damageSource?.damagingEntity;
  if (!killer || killer.typeId === 'minecraft:player') return; // プレイヤーは頭蓋骨を拾って楔炉へ
  const f = familyOf(killer);
  if ((f === 'han' || f === 'kui') && Math.random() < 0.3) addSkull(f);
}

// ---- 刃 --------------------------------------------------------------

export function awakenWither(form, who) {
  const w = getWorld();
  if (w.witherForm) return false;
  const players = storyPlayers(OVERWORLD);
  const anchor = who?.dimension?.id === OVERWORLD ? who.location : players[0]?.location;
  saveWorld({ ...w, witherForm: form });
  const info = WITHER_FORMS[form];
  titleAll(`§f${info.name}が目覚めた`, form === 'blade' ? '§b世界を切り分けた刃が、表の連合に力を貸す' : '§c刃は敵の手に落ちた');
  soundAll('mob.wither.spawn', undefined, undefined, 99999, { volume: 0.9 });
  chronicle(`ウィザーの首がそろい、「${info.name}」が目覚めた`, OVERWORLD, anchor);
  if (!anchor) return true; // 地上に誰もいない：次に誰かが来たときに現れる
  return spawnWither(form, anchor);
}

function spawnWither(form, anchor) {
  const dimension = dim(OVERWORLD);
  const spot = findSpot(dimension, anchor, 20, 40, 8) ?? anchor;
  try {
    const e = dimension.spawnEntity('tengai:wither_form', { x: spot.x, y: spot.y + 14, z: spot.z }, { initialPersistence: true });
    e.triggerEvent(FORM_EVENT[form]);
    e.nameTag = WITHER_FORMS[form].name;
    e.addTag('tengai_unit');
    return true;
  } catch {
    return false;
  }
}

function hostilesNear(e, r, ally) {
  try {
    return e.dimension.getEntities({ location: e.location, maxDistance: r }).filter(v => {
      if (v.id === e.id || v.typeId === 'tengai:falling_block') return false;
      const f = familyOf(v);
      if (ally) return f === 'han' || f === 'kui' || f === 'ura';
      return v.typeId === 'minecraft:player' || f === 'omote';
    });
  } catch {
    return [];
  }
}

function beam(e, v, dmg) {
  try {
    const a = e.location, b = v.location;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      e.dimension.spawnParticle('minecraft:wither_boss_invulnerable', { x: a.x + (b.x - a.x) * t, y: a.y + 3 + (b.y + 1 - a.y - 3) * t, z: a.z + (b.z - a.z) * t });
    }
    v.applyDamage(enemyDamage(dmg), { cause: 'magic', damagingEntity: e });
  } catch { /* 当たらない */ }
}

function hover(e, target, height, radius, t) {
  try {
    const a = t / 20;
    const x = target.x + Math.cos(a) * radius, z = target.z + Math.sin(a) * radius;
    const y = target.y + height;
    const p = e.location;
    e.teleport({ x: p.x + (x - p.x) * 0.15, y: p.y + (y - p.y) * 0.15, z: p.z + (z - p.z) * 0.15 });
  } catch { /* 読み込まれていない */ }
}

function nearestPlayer(e) {
  let best, bd = Infinity;
  for (const p of storyPlayers(e.dimension.id)) {
    const d = dist2(p.location, e.location);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function tickWither(e) {
  const form = getWorld().witherForm ?? 'blade';
  const ally = form === 'blade';
  const b = brains.get(e.id) ?? { t: 0 };
  brains.set(e.id, b);
  b.t += 5;
  const p = nearestPlayer(e);
  if (p) hover(e, p.location, ally ? 9 : 13, ally ? 8 : 16, b.t);
  if (b.t % 40 === 0) {
    const targets = hostilesNear(e, ally ? 28 : 32, ally);
    for (const v of targets.slice(0, ally ? 4 : 2)) beam(e, v, ally ? 10 : 5);
  }
  // 敵の刃が通った地域は枯れる
  if (!ally && b.t % 200 === 0) {
    const g = { x: e.location.x, y: e.location.y - 14, z: e.location.z };
    regionEvent(OVERWORLD, g, { type: 'wither_pass' });
    enqueue(OVERWORLD, planTransform(g, 10, 'wither', b.t, { depth: 2, chance: 0.6 }), { label: '枯死', source: g });
  }
}

// ---- 番竜 ------------------------------------------------------------

function summonDragon() {
  const w = getWorld();
  if (w.dragon) return;
  const side = dragonSide(totals());
  saveWorld({ ...w, dragon: side });
  if (side === 'eaten') {
    titleAll('§7番竜は天喰いに喰われた', '§8空に崩天竜の影がよぎる');
    chronicle('番竜が天喰いに喰われた', OVERWORLD);
    if (!w.giants.some(g => g.type === 'houten' && g.state !== 'dead')) wakeGiant('houten');
    return;
  }
  const p = storyPlayers(OVERWORLD)[0];
  if (!p) return;
  try {
    const e = dim(OVERWORLD).spawnEntity('tengai:dragon_form', { x: p.location.x + 30, y: p.location.y + 40, z: p.location.z }, { initialPersistence: true });
    e.triggerEvent(side === 'ally' ? 'tengai:form_0' : 'tengai:form_1');
    e.nameTag = side === 'ally' ? '天の番竜' : '裏竜';
    e.addTag('tengai_unit');
  } catch { /* 出せない */ }
  titleAll(side === 'ally' ? '§b番竜が表の連合に付いた' : '§c番竜は裏返った', '§7第三章：天地の決戦');
  chronicle(side === 'ally' ? '番竜が表の連合に付いた' : '番竜が裏返り、裏竜となった', OVERWORLD, p.location);
}

function tickDragon(e) {
  const ally = getWorld().dragon === 'ally';
  const b = brains.get(e.id) ?? { t: 0 };
  brains.set(e.id, b);
  b.t += 5;
  const p = nearestPlayer(e);
  if (!p) return;
  // v2.2.6 接近戦：敵龍は低く飛んで頻繁に降り、体当たりと予告つき火炎ブレス。
  // 味方の番竜は上空から支援の光線を撃つ（従来どおり）。
  const enemy = !ally;
  const low = enemy && (b.t % 300) > 90;      // 7 割の時間は低空（高さ 4・半径 9）
  const breathe = enemy && (b.t % 300) > 250; // 最後の 1.5 秒は火炎ブレス
  hover(e, p.location, low ? 4 : 18, low ? 9 : 22, b.t * 0.8);
  if (enemy && low) {
    // 体当たり：龍が真上や真ん前に来たら、予告（渦の粒）のあと衝撃と吹き飛ばし
    const d = dist2(e.location, p.location);
    if (d < 5 * 5 && b.t % 25 < 5) {
      try {
        p.dimension.spawnParticle('minecraft:sonic_explosion', p.location);
        p.applyDamage(enemyDamage(8), { cause: 'entityAttack', damagingEntity: e });
        const dx = p.location.x - e.location.x, dz = p.location.z - e.location.z, n = Math.hypot(dx, dz) || 1;
        p.applyKnockback({ x: dx / n * 1.4, z: dz / n * 1.4 }, .6);
        soundAll('mob.enderdragon.growl', OVERWORLD, e.location, 48, { volume: .7, pitch: 1.2 });
      } catch { /* 降りられない */ }
    }
    // 火炎ブレス：まず 1 秒、口の前で溜める粒を見せる（予告）。あと扇状に炎
    if (breathe) {
      const a = Math.atan2(p.location.z - e.location.z, p.location.x - e.location.x);
      const mouth = { x: e.location.x + Math.cos(a) * 2.5, y: e.location.y + 1, z: e.location.z + Math.sin(a) * 2.5 };
      const warn = (b.t % 300) < 260;
      try {
        if (warn) for (let k = 0; k < 3; k++) e.dimension.spawnParticle('minecraft:large_smoke', { x: mouth.x + (Math.random() - .5), y: mouth.y + (Math.random() - .5), z: mouth.z + (Math.random() - .5) });
        else for (let i = 2; i <= 9; i++) for (const spread of [-.25, 0, .25]) {
          const at = { x: e.location.x + Math.cos(a + spread) * i, y: e.location.y + .5, z: e.location.z + Math.sin(a + spread) * i };
          e.dimension.spawnParticle('minecraft:dragon_breath_fire', at);
          const hit = e.dimension.getPlayers({ location: at, maxDistance: 1.6 });
          for (const q of hit) {
            try {
              q.applyDamage(enemyDamage(6), { cause: 'magic', damagingEntity: e });
              q.setOnFire(4, true);
            } catch { /* 燃えない */ }
          }
        }
        if (!warn) soundAll('mob.enderdragon.growl', OVERWORLD, e.location, 64, { volume: .8, pitch: .8 });
      } catch { /* 出せない */ }
    }
  } else if (b.t % 30 === 0) {
    const targets = hostilesNear(e, ally ? 48 : 12, ally);
    for (const v of targets.slice(0, 3)) {
      beam(e, v, ally ? 8 : 6);
      try { v.setOnFire(4, true); } catch { /* 燃えない */ }
    }
  }
}

function tick() {
  const story = getStory();
  if (!story.started) return;
  try {
    const d = dim(OVERWORLD);
    const withers = d.getEntities({ type: 'tengai:wither_form' });
    withers.forEach(tickWither);
    d.getEntities({ type: 'tengai:dragon_form' }).forEach(tickDragon);
    const w = getWorld();
    // 目覚めたのに地上にいない（呼んだときに誰もいなかった）→ 誰かのそばに出す
    if (w.witherForm && !w.witherDead && !withers.length && system.currentTick % 1200 < 5) {
      const p = storyPlayers(OVERWORLD)[0];
      if (p) spawnWither(w.witherForm, p.location);
    }
    if (story.chapter >= 3 && !w.dragon) summonDragon();
  } catch { /* 次の回 */ }
}

function onGodDie({ deadEntity }) {
  try {
    const loc = deadEntity.location;
    brains.delete(deadEntity.id);
    if (deadEntity.typeId === 'tengai:wither_form') {
      const w = getWorld();
      saveWorld({ ...w, witherDead: true });
      chronicle(`「${WITHER_FORMS[w.witherForm ?? 'blade'].name}」が倒れた`, OVERWORLD, loc);
      tellAll('§7刃は砕け、ネザーの墓所へ還っていった。');
    } else {
      chronicle('番竜が倒れた', OVERWORLD, loc);
    }
  } catch { /* 記録できない */ }
}

export function godsSummary() {
  const w = getWorld();
  const s = w.skulls;
  const wither = w.witherForm ? `${WITHER_FORMS[w.witherForm].name}${w.witherDead ? '（倒れた）' : ''}` : `眠っている（首 表${s.omote}／反転${s.han}／天喰い${s.kui}）`;
  const dragon = w.dragon ? { ally: '表の連合の味方', enemy: '裏返った', eaten: '天喰いに喰われた' }[w.dragon] : '第三章で現れる';
  return { wither, dragon };
}

export function initPillarGods() {
  system.runInterval(tick, 5);
  system.runInterval(nightlyTheft, 100);
  world.afterEvents.playerInteractWithBlock.subscribe(ev => {
    try { onForge(ev); } catch { /* 次の回 */ }
  });
  world.afterEvents.entityDie.subscribe(onWitherSkeletonDie, { entityTypes: ['minecraft:wither_skeleton'] });
  world.afterEvents.entityDie.subscribe(onGodDie, { entityTypes: ['tengai:wither_form', 'tengai:dragon_form'] });
}
