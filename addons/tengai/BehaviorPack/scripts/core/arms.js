// 天蓋の武具（v1.4.0）。ゲームの API を使わない純粋なデータと計算だけを置く。
// ・どの武具も「天蓋を斬るための武器」：天蓋の敵（反転軍・天喰い・裏の自分）への傷が大きい
// ・当てたときの性質（パッシブ）と、使う（右クリック）と出る技（クールダウン付き）を 1 つずつ持つ
// ・攻撃力は八界風記の最強装備（攻撃力 32〜33）と並ぶところまで上がる。天王の太刀は 36
// tools/tengai_gen.py がこの表からアイテム・作り方・説明を作る（exportArms）。

// dmg：アイテムの攻撃力 / skill：技の基準の威力（杖のように近接が弱いものは別に持つ）
// cd：技のクールダウン（ティック） / dur：耐久 / recipe：作り方（shaped）
export const ARMS = Object.freeze({
  tenkou_blade: {
    name: '天鉱の刀', dmg: 15, skill: 15, cd: 120, dur: 1800, enchant: 'sword', color: '#78f0ff',
    passive: { id: 'edge', name: '天鉱の刃', text: '防具を無視する傷が 3 加わり、3 回に 1 回は居合の会心（1.5 倍）になる' },
    active: { id: 'iai', name: '居合一閃', text: '前へ 6 ブロック踏み込み、通り道の敵をまとめて斬る（威力 2.2 倍）' },
    recipe: [[' T ', ' T ', ' S '], { T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  kusabi_hammer: {
    name: '楔の鎚', dmg: 13, skill: 13, cd: 160, dur: 900, enchant: 'axe', color: '#f0dc96',
    passive: { id: 'stagger', name: '楔打ち', text: '当てた敵を打ち上げ、しばらく大きく鈍らせる。天蓋の楔も打ち込める' },
    active: { id: 'slam', name: '地割り', text: '地面を叩き、周り 4 ブロックの敵を打ち上げる（威力 1.6 倍）' },
    recipe: [['TTT', ' S ', ' S '], { T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  kame_halberd: {
    name: '大亀の甲斧', dmg: 22, skill: 22, cd: 360, dur: 2600, enchant: 'axe', color: '#8cd060',
    passive: { id: 'shell', name: '甲羅の守り', text: '当てるたびに衝撃吸収の盾を得る（最大 8）' },
    active: { id: 'guard', name: '甲羅構え', text: '4 秒のあいだ傷を大きく減らし、近接の傷の半分を跳ね返す' },
    recipe: [['KTK', 'KS ', ' S '], { K: 'tengai:part_kame', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  hai_spear: {
    name: '灰燼の槍', dmg: 24, skill: 24, cd: 140, dur: 2400, enchant: 'sword', color: '#ff8a40',
    passive: { id: 'ember', name: '残り火', text: '当てた敵を燃やし、そばの敵へ火が燃え移る' },
    active: { id: 'lance', name: '灰燼突き', text: '前方 12 ブロックへ炎の槍を放ち、貫いた敵を焼く（威力 2 倍）' },
    recipe: [['  H', ' T ', 'S  '], { H: 'tengai:part_hai', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  uzu_scythe: {
    name: '渦王の大鎌', dmg: 26, skill: 26, cd: 240, dur: 2400, enchant: 'sword', color: '#46bef0',
    passive: { id: 'sweep', name: '薙ぎ払い', text: '当てた敵のまわり 3 ブロックの敵にも半分の傷' },
    active: { id: 'whirl', name: '大渦', text: '周り 8 ブロックの敵を引き寄せ、渦で斬り刻む（威力 1.8 倍）' },
    recipe: [['UUT', ' S ', 'S  '], { U: 'tengai:part_uzu', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  uro_twinblade: {
    name: '虚の双刃', dmg: 21, skill: 21, cd: 100, dur: 2000, enchant: 'sword', color: '#aa50ff',
    passive: { id: 'twin', name: '二の太刀', text: '3 回に 1 回、もう一太刀（0.6 倍）が入り、出血させる' },
    active: { id: 'shadow', name: '虚渡り', text: '見ている敵の背後へ跳び、急所を突く（威力 2.5 倍）' },
    recipe: [['U U', ' T ', 'S S'], { U: 'tengai:part_uro', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  houten_greatsword: {
    name: '崩天の大剣', dmg: 30, skill: 30, cd: 300, dur: 3000, enchant: 'sword', color: '#ff6e28',
    passive: { id: 'impact', name: '崩天の重み', text: '落下中の一撃は 1.5 倍になり、相手の足元に小さな隕石が落ちる' },
    active: { id: 'meteor', name: '崩天落とし', text: '見ている場所に隕石を 3 つ落とす（1 つにつき威力 1.6 倍・範囲）' },
    recipe: [[' H ', 'HTH', ' S '], { H: 'tengai:part_houten', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  ura_staff: {
    name: '裏鏡の杖', dmg: 7, skill: 20, cd: 30, dur: 1500, enchant: null, color: '#e63250',
    passive: { id: 'mirror', name: '鏡写し', text: '杖で殴った敵に「裏写し」の印を付け、次の裏弾が必ず会心（2 倍）になる' },
    active: { id: 'bolt', name: '裏弾', text: '近くの敵へ追いかける弾を 3 つ撃つ（1 つにつき威力 0.9 倍・遠距離）' },
    recipe: [[' R ', ' A ', ' B '], { R: 'tengai:ura_record', A: 'tengai:ura_shard', B: 'minecraft:blaze_rod' }],
  },
  tenno_tachi: {
    name: '天王の太刀', dmg: 36, skill: 36, cd: 200, dur: 6000, enchant: 'sword', color: '#fff0a0',
    passive: { id: 'judgement', name: '天断', text: '4 回に 1 回、3 倍の傷と防具を無視する傷 8 が入る。災厄・将には 25% 増し' },
    active: { id: 'heaven', name: '天蓋斬', text: '前方 14 ブロックへ三日月の斬撃を飛ばし、防具ごと断つ（威力 3 倍）' },
    recipe: [['NBN', 'RTR', ' S '], { N: 'minecraft:nether_star', B: 'tengai:tenkou_blade', R: 'tengai:ura_record', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
});
export const ARM_IDS = Object.freeze(Object.keys(ARMS));
export const ARM_BY_ITEM = Object.freeze(Object.fromEntries(ARM_IDS.map(k => [`tengai:${k}`, k])));
export const armOf = typeId => (typeof typeId === 'string' ? ARMS[ARM_BY_ITEM[typeId]] : undefined);

// 天蓋の敵への傷の倍率（天蓋の武具だけ）
export const FOE_BONUS = 1.35;
export const BOSS_BONUS = Object.freeze({ judgement: 1.25 });

/**
 * 当てたときの追加の傷と効果。戻り値：{ extra（防具を無視する傷）, splash（まわりへの傷）, burn, knockUp, slow, shield, bleed, meteor }
 * ctx：{ damage（ゲームが与えた傷）, foe（天蓋の敵か）, boss（将・災厄か）, falling, count（この武具で当てた回数、1 から）, marked（裏写しの印） }
 */
export function hitEffects(key, ctx = {}) {
  const a = ARMS[key];
  const out = { extra: 0, splash: 0, burn: 0, knockUp: 0, slow: 0, shield: 0, bleed: 0, meteor: 0, mark: false };
  if (!a) return out;
  const dmg = Math.max(0, Number(ctx.damage) || 0);
  const count = Math.max(1, Math.round(Number(ctx.count) || 1));
  // 天蓋の敵には、ゲームの傷に上乗せする
  if (ctx.foe) out.extra += dmg * (FOE_BONUS - 1);
  switch (a.passive.id) {
    case 'edge': out.extra += 3 + (count % 3 === 0 ? dmg * 0.5 : 0); break;
    case 'stagger': out.knockUp = 0.45; out.slow = 3; break;
    case 'shell': out.shield = 2; break;
    case 'ember': out.burn = 5; out.splash = 0; break;
    case 'sweep': out.splash = dmg * 0.5; break;
    case 'twin': if (count % 3 === 0) { out.extra += dmg * 0.6; out.bleed = 3; } break;
    case 'impact': if (ctx.falling) { out.extra += dmg * 0.5; out.meteor = Math.round(a.dmg * 0.4); } break;
    case 'mirror': out.mark = true; break;
    case 'judgement':
      if (count % 4 === 0) out.extra += dmg * 2 + 8;
      if (ctx.boss) out.extra += dmg * (BOSS_BONUS.judgement - 1);
      break;
    default: break;
  }
  out.extra = Math.round(out.extra * 10) / 10;
  out.splash = Math.round(out.splash * 10) / 10;
  return out;
}

// 技の倍率（基準の威力 skill に掛ける）
export const SKILL_MULT = Object.freeze({ iai: 2.2, slam: 1.6, guard: 0, lance: 2.0, whirl: 1.8, shadow: 2.5, meteor: 1.6, bolt: 0.9, heaven: 3.0 });
/** 技の 1 発の傷。foe：天蓋の敵か、crit：会心（裏写しの印など） */
export function skillDamage(key, { foe = false, crit = false } = {}) {
  const a = ARMS[key];
  if (!a) return 0;
  const m = SKILL_MULT[a.active.id] ?? 1;
  return Math.round(a.skill * m * (foe ? FOE_BONUS : 1) * (crit ? 2 : 1) * 10) / 10;
}

/** 技が使えるか。cooldowns：{ [key]: 使えるようになるティック } */
export function skillReady(cooldowns, key, tick) {
  return ARMS[key] ? (cooldowns?.[key] ?? 0) <= tick : false;
}
export function skillCooldownLeft(cooldowns, key, tick) {
  return Math.max(0, Math.ceil(((cooldowns?.[key] ?? 0) - tick) / 20));
}

// 線の上の当たり：始点 from から向き dir（正規化）に長さ len、幅 width の中にいるか
export function onLine(from, dir, len, width, p) {
  const dx = p.x - from.x, dy = p.y - from.y, dz = p.z - from.z;
  const t = dx * dir.x + dy * dir.y + dz * dir.z;
  if (t < 0 || t > len) return false;
  const cx = dx - dir.x * t, cy = dy - dir.y * t, cz = dz - dir.z * t;
  return cx * cx + cy * cy + cz * cz <= width * width;
}

// tools/tengai_gen.py と図鑑のための書き出し
export function exportArms() {
  return { arms: ARMS, foeBonus: FOE_BONUS, skillMult: SKILL_MULT };
}
