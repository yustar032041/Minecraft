// v2.2.7 遮壁の盾（shoheki_tate）を八界の盾と同じ構え方に寄せる（v9.x の移植）。
// ・スニーク＋盾で 5t 後に「構え」になり、正面の近接・矢を無効化する
// ・斧を持った攻撃者の正面攻撃を防ぐと、約 5 秒（100t）構えが崩れる
// ・防いだ盾はすり減る（後書きで耐久を減らす。before の約束事は読み取りだけ）
// Script approximation, not the engine's native shield implementation.
// The before-hurt callback only reads state and sets cancel; no inventory or
// world mutations occur there. Unknown sources and stale state fail open.
import { EntityDamageCause, EquipmentSlot, GameMode, system } from '@minecraft/server';
const TOKEN = 'tengai:shield_identity';
const AXE_ID = /^minecraft:[a-z_]+_axe$/;

export function setupShieldGuard({ itemIds, axes = [], wear = () => true, onRaise = () => {}, notice = () => {} }) {
  const ids = new Set(itemIds);
  const axeIds = new Set(axes);
  const raised = new Map(), disabled = new Map();
  let serial = 0;
  const pending = new Map();

  function equipment(p) { return p.getComponent('minecraft:equippable'); }
  function current(p, slot, index) {
    if (slot === EquipmentSlot.Mainhand && p.selectedSlotIndex !== index) return;
    return equipment(p)?.getEquipment(slot);
  }
  function equipped(p) {
    try {
      const eq = equipment(p);
      for (const slot of [EquipmentSlot.Offhand, EquipmentSlot.Mainhand]) {
        const item = eq?.getEquipment(slot);
        if (item && ids.has(item.typeId)) return { slot, typeId: item.typeId, key: `${p.dimension.id}|${slot}|${slot === EquipmentSlot.Mainhand ? p.selectedSlotIndex : ''}|${item.typeId}` };
      }
    } catch { /* 読めない ticks は素通り */ }
  }
  // 構えの開始時に盾に本人確認の刻印を与える（後書きが別の盾をすり減らさない）。
  function prepare(p, shield) {
    try {
      if (p.getGameMode() === GameMode.Creative) return true;
      const eq = equipment(p), item = eq?.getEquipment(shield.slot);
      if (item?.typeId !== shield.typeId) return false;
      if (typeof item.getDynamicProperty(TOKEN) === 'string') return true;
      const value = `${p.id}:${system.currentTick}:${++serial}:${Math.random().toString(36).slice(2)}`;
      item.setDynamicProperty(TOKEN, value);
      return eq.setEquipment(shield.slot, item) === true;
    } catch { return false; }
  }
  function tick(p, t) {
    if (!p?.isValid || p.typeId !== 'minecraft:player' || !p.isSneaking || p.isSwimming || p.getGameMode() === GameMode.Spectator) { raised.delete(p?.id); return; }
    const item = equipped(p);
    if (!item || !prepare(p, item)) { raised.delete(p.id); return; }
    const old = raised.get(p.id);
    if (!old || old.key !== item.key) {
      raised.set(p.id, { key: item.key, readyAt: t + 5 });
      if (t >= (disabled.get(p.id) ?? 0)) try { onRaise(p, item, t); } catch { /* 演出は壊さない */ }
    }
  }
  function blocks(p, source, t) {
    try {
      if (!p?.isValid || p.typeId !== 'minecraft:player' || !p.isSneaking || p.isSwimming || p.getGameMode() === GameMode.Spectator) return false;
      const state = raised.get(p.id), item = equipped(p);
      if (!state || !item || item.key !== state.key || t < state.readyAt || t < (disabled.get(p.id) ?? 0)) return false;
      if (![EntityDamageCause.entityAttack, EntityDamageCause.projectile].includes(source?.cause)) return false;
      const attacker = source.cause === EntityDamageCause.projectile ? (source.damagingProjectile ?? source.damagingEntity) : source.damagingEntity;
      if (!attacker?.isValid || attacker.dimension.id !== p.dimension.id) return false;
      const d = attacker.location, l = p.location, v = p.getViewDirection(), dx = d.x - l.x, dz = d.z - l.z, n = Math.hypot(dx, dz), vn = Math.hypot(v.x, v.z);
      return n < .1 || (vn > .01 && (dx * v.x + dz * v.z) / (n * vn) > .1);
    } catch { return false; }
  }
  // Only called after a confirmed frontal shield block. Keep the cooldown on
  // the player so swapping shields or releasing sneak cannot bypass it.
  function recordBlock(p, source, t) {
    try {
      if (source?.cause !== EntityDamageCause.entityAttack) return false;
      const held = source.damagingEntity?.getComponent('minecraft:equippable')?.getEquipment(EquipmentSlot.Mainhand)?.typeId;
      if (!held || !(axeIds.has(held) || AXE_ID.test(held))) return false;
      disabled.set(p.id, t + 100);
      return true;
    } catch { return false; }
  }
  // 防いだ分のすり減りを後書きで予約する。before-event 内では書かない。
  function reserve(p, shield, damage) {
    try {
      if (p.getGameMode() === GameMode.Creative) return true;
      if (!Number.isFinite(damage) || damage <= 0) return false;
      const slot = shield.slot, index = p.selectedSlotIndex, item = current(p, slot, index);
      const token = item?.getDynamicProperty(TOKEN);
      if (!item || item.typeId !== shield.typeId || typeof token !== 'string') return false;
      const durability = item.getComponent('minecraft:durability');
      if (!durability || !Number.isFinite(durability.damage) || !Number.isFinite(durability.maxDurability)) return false;
      if (durability.unbreakable) return true;
      // v2.2.7 耐久力のエンチャントも効く（レベルごとに level/(level+1) で免れる）。
      let unbreaking = 0;
      try { unbreaking = item.getComponent('minecraft:enchantable')?.getEnchantment('unbreaking')?.level ?? 0; } catch { unbreaking = 0; }
      if (unbreaking > 0 && Math.random() * (unbreaking + 1) < unbreaking) return true;
      const key = p.id + '|' + token, already = pending.get(key) ?? 0;
      if (durability.damage + already >= durability.maxDurability) return false;
      const cost = damage < 3 ? 0 : 1 + Math.floor(damage);
      if (!cost) return true;
      pending.set(key, already + cost);
      system.run(() => {
        try {
          if (!p.isValid) return;
          const eq = equipment(p), now = current(p, slot, index);
          if (now?.getDynamicProperty(TOKEN) !== token) return;
          const d2 = now.getComponent('minecraft:durability');
          if (!d2 || d2.unbreakable || !Number.isFinite(d2.damage)) return;
          const rest = pending.get(key) ?? cost;
          pending.delete(key);
          const amount = Math.min(rest, d2.maxDurability - d2.damage);
          if (amount > 0) d2.damage += amount;
        } catch { pending.delete(key); }
      });
      return true;
    } catch { return false; }
  }
  function cooldown(p, t) { return Math.max(0, (disabled.get(p?.id) ?? 0) - t); }
  function clear(id) { raised.delete(id); disabled.delete(id); }
  return { tick, blocks, equipped, recordBlock, reserve, cooldown, clear };
}
