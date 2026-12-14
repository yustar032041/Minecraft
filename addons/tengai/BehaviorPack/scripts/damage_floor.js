// 最低固定ダメージ（ゲームへのつなぎ）。中身は core/damage_floor.js。
// 天蓋の敵（tengai:* の monster）の当たりは、防具がどれだけ強くても少しは体力に届く。
// 八界風記が入っているときは、八界風記の側（hostile_pressure.js）が天蓋の敵も含めて受け持つ。
import { system, world } from '@minecraft/server';
import { createDamageFloor } from './core/damage_floor.js';
import { hakkaiPresent } from './hakkai_link.js';

const BOSS_FAMILIES = ['tengai_boss', 'tengai_giant', 'tengai_major'];
const BOSS_TYPES = new Set(['tengai:dragon_form', 'tengai:wither_form']);
const TOTEM = 'minecraft:totem_of_undying';

function health(e) {
  try { const v = e?.getComponent('minecraft:health')?.currentValue; return Number.isFinite(v) ? v : undefined; } catch { return undefined; }
}
function playable(p) {
  try { const m = String(p.getGameMode()).toLowerCase(); return m !== 'creative' && m !== 'spectator'; } catch { return true; }
}
function holdsTotem(p) {
  try {
    const eq = p.getComponent('minecraft:equippable');
    return eq?.getEquipment('Mainhand')?.typeId === TOTEM || eq?.getEquipment('Offhand')?.typeId === TOTEM;
  } catch { return false; }
}
function has(e, fam) { try { return e.getComponent('minecraft:type_family')?.hasTypeFamily(fam) === true; } catch { return false; } }
// 天蓋の敵か（雇ったピグリンなど味方は外す）。将・災厄なら 'boss'
export function tengaiFoe(e) {
  let id;
  try { id = e?.typeId; } catch { return undefined; }
  if (typeof id !== 'string' || !id.startsWith('tengai:')) return undefined;
  if (BOSS_TYPES.has(id) || BOSS_FAMILIES.some(f => has(e, f))) return 'boss';
  return has(e, 'monster') ? 'foe' : undefined;
}
// 体力を直接減らす。尽きるなら、ふつうの攻撃として倒す（倒したのが誰か残す）
// 防具を通す傷。v2.2.3: magic で落とす——防具では減らず、衝撃吸収（黄色いハート）は消費される。
function trueDamage(p, amount, src) {
  if (!(amount > 0)) return;
  let srcOk = false;
  try { srcOk = !!src && src.isValid; } catch { srcOk = false; }
  try { p.applyDamage(amount, srcOk ? { cause: 'magic', damagingEntity: src } : { cause: 'magic' }); return; } catch { /* 減らせない */ }
  const h = p.getComponent('minecraft:health');
  if (h && h.currentValue - amount > 0.5) { h.setCurrentValue(h.currentValue - amount); return; }
  h.setCurrentValue(1);
  p.applyDamage(1000, srcOk ? { cause: 'entityAttack', damagingEntity: src } : { cause: 'magic' });
}

export const damageFloor = createDamageFloor({
  now: () => system.currentTick,
  health,
  later: (fn, ticks) => system.runTimeout(fn, ticks),
  trueDamage,
  active: () => !hakkaiPresent(),
});

export function onPlayerHurtBefore(ev) {
  const p = ev.hurtEntity;
  if (ev.cancel || p?.typeId !== 'minecraft:player' || !playable(p)) return;
  const src = ev.damageSource?.damagingEntity;
  const kind = tengaiFoe(src);
  if (!kind) return;
  // 不死のトーテムを持っていて、この一撃で倒れうるなら、トーテムに任せる（床で突き抜けない）
  const hp = health(p);
  if (hp !== undefined && ev.damage >= hp && holdsTotem(p)) return;
  damageFloor.before(p, ev.damage, src, kind === 'boss');
}

export function initDamageFloor() {
  try {
    world.beforeEvents.entityHurt?.subscribe(ev => { try { onPlayerHurtBefore(ev); } catch { /* 次の回 */ } },
      { entityFilter: { families: ['player'] } });
  } catch { /* 古い版では床がない（敵の貫きだけ） */ }
  try { world.afterEvents.playerLeave.subscribe(({ playerId }) => damageFloor.clear(playerId)); } catch { /* なし */ }
}
