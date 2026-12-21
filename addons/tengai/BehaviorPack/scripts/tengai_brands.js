// 天蓋の銘品のランタイム（§23 追記・天蓋戦争 v2.2.0)。
// 討伐で銘トークンを得て、天蓋の書「銘の刻印」で武具・防具に刻む。
// 単体・両入れのどちらでも動く（八界の銘は八界の武具専用なので二重にならない）。
// 純粋式は brands.js。表示の失敗は状態を壊さない（すべて検査してから書く）。
import { EntityDamageCause, EquipmentSlot, ItemStack, system, world } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { ARM_IDS, ARMOR_IDS, MEI_KEY, MEI_RARITIES, brandDamageBonus, brandGradeName, brandGuardBonus, brandNameFor, hash32, readTengaiMei, rollTengaiMei, tengaiMeiData, tengaiMeiLore, tengaiMeiName } from './brands.js';
import { BOSS_SPECIES } from './core/bestiary_boss.js';

const KEY = 'tengai:brands_v1';
const ITEM_KEY = 'tengai:brand_v1';

function say(player, line) { try { player.onScreenDisplay.setActionBar(line); } catch { try { player.sendMessage(line); } catch { /* 静かに落とす */ } } }
function readBrands(p) { try { const v = JSON.parse(String(p.getDynamicProperty(KEY) ?? '{}')); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
function readItemBrand(item) {
  try {
    const raw = item?.getDynamicProperty?.(ITEM_KEY);
    if (!raw) return undefined;
    const v = JSON.parse(String(raw));
    return { name: String(v.name), count: Math.max(1, v.count | 0) };
  } catch { return undefined; }
}
const isTarget = x => x?.isValid && (/^tengai:b_/.test(x.typeId) || x.hasTag?.('tengai_mutant') || /^tengai:(ura_tenno|pillar_guardian|kui_|dragon_form|wither_form)/.test(x.typeId));
const isEngravable = id => ARM_IDS.includes(String(id)) || ARMOR_IDS.includes(String(id));
const dimSeed = p => hash32(p.dimension?.id ?? 'w');
const itemLoreWith = (item, brand) => {
  const old = (item.getLore?.() ?? []).filter(l => !l.startsWith('§d銘:'));
  if (brand) old.push(`§d銘: §r${brand.name}［${brandGradeName(brand.count)}］`);
  item.setLore?.(old);
};

// ── 討伐で銘トークンを得る（銘の供給源）──
function grantFromKill(player, dead) {
  const name = brandNameFor(dead.typeId, dimSeed(player));
  const b = readBrands(player), before = b[name] ?? 0;
  b[name] = before + 1;
  try { player.setDynamicProperty(KEY, JSON.stringify(b)); } catch { /* 記録できなくても遊べる */ }
  if (before === 0) say(player, `§d銘「${name}」を得た——天蓋の書で武具に刻める`);
  else if (before + 1 <= 4) say(player, `§d銘「${name}」×${before + 1}——刻めば${brandGradeName(before + 1)}になる`);
}

// ── 効果: 武具=同銘の敵への実ダメージ・防具=同銘の敵からの被ダメージを軽減 ──
function applyEffects(e) {
  const atk = e.damageSource?.damagingEntity, vic = e.hurtEntity;
  // 武器の銘（攻撃側）
  if (atk?.typeId === 'minecraft:player' && vic?.isValid && e.cause === EntityDamageCause.entityAttack) {
    try {
      const inv = atk.getComponent('minecraft:inventory')?.container;
      const held = inv?.getItem(atk.selectedSlotIndex);
      const b = readItemBrand(held);
      if (b && isTarget(vic) && brandNameFor(vic.typeId, dimSeed(atk)) === b.name) {
        const bonus = brandDamageBonus(e.damage ?? 0, b.count);
        if (bonus >= .5) try { vic.applyDamage?.(Math.max(1, Math.round(bonus)), { cause: EntityDamageCause.entityAttack, damagingEntity: atk }); } catch { /* 上乗せだけ */ }
      }
    } catch { /* 武器の銘だけ */ }
  }
  // 防具の銘（被弾側）: 最良の 1 枚が効く——実際の被ダメージ分だけ立ち上がる
  if (vic?.typeId === 'minecraft:player' && atk?.isValid && isTarget(atk) && e.cause === EntityDamageCause.entityAttack) {
    try {
      const eq = vic.getComponent('minecraft:equippable');
      let best = 0;
      if (eq) for (const s of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]) {
        const it = eq.getEquipment?.(s);
        const b = readItemBrand(it);
        if (b && brandNameFor(atk.typeId, dimSeed(vic)) === b.name) best = Math.max(best, brandGuardBonus(e.damage ?? 0, b.count));
      }
      if (best >= .5) {
        const hc = vic.getComponent?.('minecraft:health');
        hc.setCurrentValue?.(Math.min(hc.effectiveMax ?? hc.defaultValue ?? 20, (hc.currentValue ?? 20) + Math.min(e.damage ?? 0, best)));
      }
    } catch { /* 防具の銘だけ */ }
  }
}

// ── 天蓋の書の「銘の刻印」ページ ──
export async function openBrandMenu(player) {
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    const held = inv?.getItem(player.selectedSlotIndex);
    if (!held || !isEngravable(held.typeId)) return say(player, '§c天蓋の武具か防具を手に持って（将の装備など）');
    const brands = readBrands(player);
    const entries = Object.entries(brands).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const ib = readItemBrand(held);
    const rows = entries.map(([name, n]) => {
      const cnt = (ib?.name === name ? ib.count : 0) + 1;
      return `§d銘「${name}」×${n} §7— 刻むと ${brandGradeName(cnt)}`;
    });
    const info = `§7手持ち: ${String(held.typeId).split(':').pop()}${ib ? `｜銘 ${ib.name}［${brandGradeName(ib.count)}］` : ''}\n§7刻んだ銘の武具は同銘の敵への攻撃が強くなり、防具は同銘の敵からの攻撃を軽減する（+8%／-6% × 等級）。錬磨と継承は八界の銘の仕組み。`;
    const form = new ActionFormData().title('§d銘の刻印').body(`${info}`);
    rows.forEach(r => form.button(r));
    form.button('§7閉じる');
    const res = await form.show(player);
    if (res.canceled || res.selection === undefined || res.selection >= entries.length) return;
    const [name] = entries[res.selection];
    const brand = { name, count: (ib?.name === name ? ib.count : 0) + 1 };
    try { held.setDynamicProperty(ITEM_KEY, JSON.stringify(brand)); } catch { /* 刻めない武具は静かに落とす */ }
    itemLoreWith(held, brand);
    try { inv.setItem(player.selectedSlotIndex, held); } catch { /* 戻せないときはそのまま */ }
    say(player, `§d刻印した——${name}［${brandGradeName(brand.count)}］`);
  } catch { /* 刻印だけ */ }
}

// ── v2.3.13 天蓋の銘品（効果付きの一点もの）──
// 討伐でまれに落ちる（大敵=災厄 rank d・将 rank c の戦利品は等級と上位武具の門が上）。
// 効果は八界の銘品と同じ流儀: 武具は攻撃の上乗せ・防具は身につけているあいだの長所。
const MAJOR_EXTRA = /^tengai:(?:ura_tenno|pillar_guardian|dragon_form|wither_form)/;
function isMajorFoe(x) {
  try {
    const t = x?.typeId;
    if (typeof t !== 'string') return false;
    if (MAJOR_EXTRA.test(t)) return true;
    const m = /^tengai:b_(.+)$/.exec(t);
    if (!m) return false;
    const s = BOSS_SPECIES.find(s => s.id === m[1]);
    return s?.rank === 'c' || s?.rank === 'd';
  } catch { return false; }
}
const MEI_CD = new Map();
function healPlayer(p, v) {
  try { const h = p.getComponent('minecraft:health'); if (h) h.setCurrentValue(Math.min(h.effectiveMax ?? h.defaultValue ?? 20, (h.currentValue ?? 20) + v)); } catch { /* 上乗せだけ */ }
}
const magicCause = () => EntityDamageCause?.magic ?? 'magic';
function applyMeiWeapon(p, t, damage) {
  try {
    const inv = p.getComponent('minecraft:inventory')?.container;
    const held = inv?.getItem(p.selectedSlotIndex);
    const mei = readTengaiMei(held?.getDynamicProperty?.(MEI_KEY));
    if (!mei?.affixes.length) return;
    const s = MEI_CD.get(p.id) ?? {};
    const now = system.currentTick;
    if (now - (s.atk ?? -99) < 4) return;
    s.atk = now; MEI_CD.set(p.id, s);
    const extra = v => { if (v > 0) try { t.applyDamage?.(v, { cause: magicCause(), damagingEntity: p }); } catch { /* 上乗せだけ */ } };
    for (const [id, v] of mei.affixes) {
      if (!t?.isValid) return;
      const roll = Math.random();
      try {
        if (id === 'pursuit' && roll < .35) extra(v);
        else if (id === 'leech' && roll < .3) healPlayer(p, v);
        else if (id === 'crit' && roll < .15 && damage > 0) extra(Math.max(1, Math.round(damage * v / 100)));
        else if (id === 'frost' && roll < .25) t.addEffect?.('slowness', v * 20, { amplifier: 1, showParticles: true });
        else if (id === 'blaze' && roll < .25) t.setOnFire?.(v, true);
        else if (id === 'thunder' && roll < .1) {
          for (const e of t.dimension.getEntities({ location: t.location, maxDistance: 4 }))
            if (e.id !== p.id && isTarget(e)) try { e.applyDamage?.(v, { cause: magicCause(), damagingEntity: p }); } catch { /* 雷だけ */ }
        } else if (id === 'hunter' && damage > 0 && isMajorFoe(t)) extra(Math.max(1, Math.round(damage * v / 100)));
      } catch { /* 効果だけ */ }
    }
  } catch { /* 銘品だけ */ }
}
function applyMeiArmorHurt(p, attacker) {
  try {
    const eq = p.getComponent('minecraft:equippable');
    let mei;
    if (eq) for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]) {
      const m = readTengaiMei(eq.getEquipment?.(slot)?.getDynamicProperty?.(MEI_KEY));
      if (m?.affixes.length) { mei = m; break; }
    }
    if (!mei?.affixes.length) return;
    const s = MEI_CD.get(p.id) ?? {};
    const now = system.currentTick;
    if (now - (s.hurt ?? -99) < 10) return;
    s.hurt = now; MEI_CD.set(p.id, s);
    for (const [id, v] of mei.affixes) {
      try {
        if (id === 'mend' && Math.random() < .25) p.addEffect?.('regeneration', v * 20, { amplifier: 0, showParticles: false });
        else if (id === 'thorns' && attacker?.isValid && (attacker.location.x - p.location.x) ** 2 + (attacker.location.z - p.location.z) ** 2 < 25)
          attacker.applyDamage?.(v, { cause: EntityDamageCause?.thorns ?? magicCause(), damagingEntity: p });
      } catch { /* 効果だけ */ }
    }
  } catch { /* 銘品だけ */ }
}
function applyMeiHurt(e) {
  const atk = e.damageSource?.damagingEntity, vic = e.hurtEntity;
  if (atk?.typeId === 'minecraft:player' && vic?.isValid && (e.cause === EntityDamageCause.entityAttack || e.cause === EntityDamageCause.projectile) && atk !== vic) applyMeiWeapon(atk, vic, e.damage ?? 0);
  if (vic?.typeId === 'minecraft:player' && atk?.isValid && vic !== atk) applyMeiArmorHurt(vic, atk);
}
function dropTengaiMei(p, dead, major) {
  const m = rollTengaiMei(Math.random, { major });
  const item = new ItemStack(m.item, 1);
  item.nameTag = tengaiMeiName(m);
  item.setLore?.(tengaiMeiLore(m));
  item.setDynamicProperty?.(MEI_KEY, tengaiMeiData(m));
  p.dimension.spawnItem(item, { ...dead.location, y: dead.location.y + 1 });
  say(p, `§d${tengaiMeiName(m)}§r §7（${MEI_RARITIES[m.rarity].name}）が落ちた！`);
  if (m.rarity >= 2) {
    for (const q of world.getAllPlayers()) try { q.sendMessage(`§d★ ${p.name} が天蓋の銘品「${m.name}」（${MEI_RARITIES[m.rarity].name}）を手に入れた！`); } catch { /* 告知だけ */ }
  }
}
function meiPassiveTick() {
  for (const p of world.getAllPlayers()) {
    if (!p?.isValid) continue;
    const eq = p.getComponent('minecraft:equippable');
    if (!eq) continue;
    const got = new Map();
    for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]) {
      const m = readTengaiMei(eq.getEquipment?.(slot)?.getDynamicProperty?.(MEI_KEY));
      for (const [id, v] of m?.affixes ?? []) got.set(id, Math.max(got.get(id) ?? 0, v));
    }
    if (!got.size) continue;
    try {
      if (got.has('swift')) p.addEffect?.('speed', 100, { amplifier: 0, showParticles: false });
      if (got.has('guard')) p.addEffect?.('resistance', 100, { amplifier: 0, showParticles: false });
      if (got.has('leap')) p.addEffect?.('jump_boost', 100, { amplifier: 0, showParticles: false });
      if (got.has('owl')) p.addEffect?.('night_vision', 400, { amplifier: 0, showParticles: false });
    } catch { /* 長所だけ */ }
  }
}

export function initTengaiBrands() {
  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    try {
      const p = damageSource?.damagingEntity, dead = deadEntity;
      if (!p?.isValid || p.typeId !== 'minecraft:player' || !dead?.isValid) return;
      if (!isTarget(dead)) return;
      grantFromKill(p, dead);
      // v2.3.13: 天蓋の銘品がまれに落ちる（大敵は等級も上位武具も門が上）。
      if (Math.random() < (isMajorFoe(dead) ? .3 : .05)) dropTengaiMei(p, dead, isMajorFoe(dead));
    } catch { /* 銘トークンだけ */ }
  });
  world.afterEvents.entityHurt.subscribe(e => { try { applyEffects(e); applyMeiHurt(e); } catch { /* 効果だけ */ } });
  system.runInterval(() => { try { meiPassiveTick(); } catch { /* 長所だけ */ } }, 40);
}
