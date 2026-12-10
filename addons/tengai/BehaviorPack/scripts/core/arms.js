// 天蓋の武具（v1.4.0・v1.1.0 で 9 本と防具 1 そろいを足した）。ゲームの API を使わない純粋なデータと計算だけを置く。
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
  // ---- v1.1.0 異形の素材から作る 9 本（素材は core/creatures.js の MATERIALS。群れごとに落とす） ----
  hanki_naginata: {
    name: '反旗の薙刀', dmg: 25, skill: 25, cd: 220, dur: 2600, enchant: 'sword', color: '#e03040',
    passive: { id: 'reach', name: '長柄', text: '当てた敵の後ろ 3 ブロックまでの敵にも 0.6 倍の傷が届く' },
    active: { id: 'banner', name: '反旗翻し', text: '周り 5 ブロックを大きく薙ぎ払い（威力 1.7 倍・吹き飛ばし）、自分と寝返った味方を 10 秒鼓舞する（力・速さ）' },
    recipe: [[' TC', ' SC', 'S  '], { C: 'tengai:han_crest', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  kuiga_kusarigama: {
    name: '喰牙の鎖鎌', dmg: 22, skill: 22, cd: 140, dur: 2200, enchant: 'sword', color: '#d8c8a0',
    passive: { id: 'devour', name: '喰らい', text: '与えた傷の 15%（天蓋の敵なら 25%）だけ体力が戻る' },
    active: { id: 'chain', name: '鎖投げ', text: '見ている敵へ 16 ブロック鎖を投げ、引き寄せて出血させる（威力 1.5 倍）。将・災厄は動かず、こちらが飛びつく' },
    recipe: [['FF ', ' SI', ' S '], { F: 'tengai:kui_fang', I: 'minecraft:iron_ingot', S: 'minecraft:stick' }],
  },
  kokaku_tessen: {
    name: '虚核の鉄扇', dmg: 18, skill: 22, cd: 160, dur: 2000, enchant: 'sword', color: '#a050ff',
    passive: { id: 'gust', name: '虚風', text: '当てた敵を大きく吹き飛ばし、自分は 2 秒だけ速くなる' },
    active: { id: 'gale', name: '虚の大風', text: '前方 10 ブロックの扇形に大風を起こし、敵を宙へ巻き上げてから叩き落とす（威力 1.4 倍）' },
    recipe: [['VTV', 'PPP', ' S '], { V: 'tengai:void_core', T: 'tengai:tenkou', P: 'minecraft:paper', S: 'minecraft:stick' }],
  },
  gokuen_kote: {
    name: '獄炎の拳甲', dmg: 16, skill: 18, cd: 180, dur: 2400, enchant: 'sword', color: '#ff6020',
    passive: { id: 'combo', name: '連打', text: '2 秒以内に続けて当てるたびに傷が 12% ずつ増える（最大 72%）。6 連目で獄炎が爆ぜる' },
    active: { id: 'flurry', name: '獄炎乱打', text: '前へ踏み込んで 6 連打（1 発 0.7 倍）、最後に獄炎の爆発（2 倍・周り 3 ブロック）' },
    recipe: [['ETE', 'TIT'], { E: 'tengai:gokuen_ember', T: 'tengai:tenkou', I: 'minecraft:iron_ingot' }],
  },
  seitsui_yumi: {
    name: '星墜の大弓', dmg: 8, skill: 22, cd: 50, dur: 2000, enchant: null, color: '#c8d8ff',
    passive: { id: 'starsight', name: '星読み', text: '弓で殴った敵と、星の矢が当たった敵に「星の印」を付ける。印のある敵への星の矢は 1.5 倍' },
    active: { id: 'starshot', name: '星の矢', text: '見ている向きへ、敵を貫く星の矢を放つ（40 ブロック）。しゃがんで使うと見ている場所に星の雨（12 本・クールダウン 4 倍）' },
    recipe: [[' AS', 'T S', ' AS'], { A: 'tengai:star_fragment', T: 'tengai:tenkou', S: 'minecraft:string' }],
  },
  shoheki_tate: {
    name: '深淵晶の大盾', dmg: 14, skill: 16, cd: 240, dur: 4000, enchant: 'axe', color: '#3070ff',
    passive: { id: 'bulwark', name: '晶壁', text: '手に持っている間、正面からの傷を 40%（しゃがむと 65%）減らし、殴ってきた敵に傷の 30% を返す' },
    active: { id: 'crystal_charge', name: '晶壁突進', text: '盾を構えて 8 ブロック突進し、触れた敵を吹き飛ばして崩す（威力 1.6 倍）。そのあと 5 秒、耐性 II' },
    recipe: [['DTD', 'TDT', ' T '], { D: 'tengai:deep_crystal', T: 'tengai:tenkou' }],
  },
  jabara_ken: {
    name: '逆城の蛇腹剣', dmg: 27, skill: 27, cd: 200, dur: 2800, enchant: 'sword', color: '#d0a040',
    passive: { id: 'lash', name: '蛇腹', text: '刃が伸び、見ている向き 5 ブロックの列にいる敵にも 0.5 倍の傷' },
    active: { id: 'serpent', name: '蛇腹乱舞', text: '刃を伸ばして周り 6 ブロックを 3 度薙ぎ払い（1 度 1.2 倍）、最後に引き戻して敵を寄せる' },
    recipe: [[' IT', 'IRI', 'S  '], { R: 'tengai:castle_relic', I: 'minecraft:iron_ingot', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  hashira_oobachi: {
    name: '天柱の大撥', dmg: 24, skill: 24, cd: 300, dur: 3000, enchant: 'axe', color: '#80e0ff',
    passive: { id: 'beat', name: '響き', text: '当てるたびに周り 2.5 ブロックへ響きの輪（0.4 倍）。3 打ごとに敵を大きく鈍らせる' },
    active: { id: 'drum', name: '陣太鼓', text: '3 度打ち鳴らし、4・7・10 ブロックへ衝撃の輪を広げる（1 度 1.2 倍）。自分と寝返った味方に力 II・耐性 I（15 秒）' },
    recipe: [['PTP', ' S ', ' S '], { P: 'tengai:pillar_seal', T: 'tengai:tenkou', S: 'minecraft:stick' }],
  },
  saiyaku_maken: {
    name: '災厄心の魔剣', dmg: 38, skill: 38, cd: 400, dur: 6000, enchant: 'sword', color: '#ff2040',
    passive: { id: 'pact', name: '血の契り', text: '当てるたびに体力 1 を払い、傷が 40% 増える。敵を倒すと体力 6 が戻る' },
    active: { id: 'calamity', name: '災禍解放', text: '8 秒暴れる（力 III・速さ II、1 秒ごとに体力 1 を払う）。終わりに血の大輪（周り 7 ブロック・防具無視・2.5 倍）' },
    recipe: [[' H ', 'VBV', ' S '], { H: 'tengai:calamity_heart', V: 'tengai:void_core', B: 'tengai:tenkou_blade', S: 'minecraft:stick' }],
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
    // ---- v1.1.0 ----
    case 'reach': out.behind = dmg * 0.6; break;
    case 'devour': out.heal = dmg * (ctx.foe ? 0.25 : 0.15); break;
    case 'gust': out.push = 1.4; out.haste = 40; break;
    case 'combo': {
      const c = Math.max(1, Math.round(Number(ctx.combo) || 1));
      out.extra += dmg * Math.min(0.72, 0.12 * (c - 1));
      if (c % 6 === 0) out.burst = a.dmg;
      out.combo = c;
      break;
    }
    case 'starsight': out.starMark = true; break;
    case 'bulwark': out.push = 0.8; break;
    case 'lash': out.ahead = dmg * 0.5; break;
    case 'beat': out.ring = dmg * 0.4; if (count % 3 === 0) out.slow = 3; break;
    case 'pact': out.extra += dmg * 0.4; out.selfCost = 1; break;
    default: break;
  }
  for (const k of ['behind', 'heal', 'ring', 'ahead']) if (out[k]) out[k] = Math.round(out[k] * 10) / 10;
  out.extra = Math.round(out.extra * 10) / 10;
  out.splash = Math.round(out.splash * 10) / 10;
  return out;
}

// 技の倍率（基準の威力 skill に掛ける）
export const SKILL_MULT = Object.freeze({
  iai: 2.2, slam: 1.6, guard: 0, lance: 2.0, whirl: 1.8, shadow: 2.5, meteor: 1.6, bolt: 0.9, heaven: 3.0,
  banner: 1.7, chain: 1.5, gale: 1.4, flurry: 0.7, starshot: 1.0, crystal_charge: 1.6, serpent: 1.2, drum: 1.2, calamity: 2.5,
});
/** 連打の数（獄炎の拳甲）：前に当ててから window ティック以内なら 1 つ増やし、空いたら 1 に戻す */
export function nextCombo(prev, lastTick, tick, window = 40) {
  return tick - (Number(lastTick) || -9999) <= window ? Math.min(99, (Number(prev) || 0) + 1) : 1;
}
/** 深淵晶の大盾：持っているときに減らす割合（正面からのときだけ） */
export function bulwarkCut({ front = false, sneaking = false } = {}) {
  return front ? (sneaking ? 0.65 : 0.4) : 0;
}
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

// ---- v1.1.0 天蓋将の大鎧（防具は 1 そろいだけ。絵は八界風記と同じ作り：1024px・凹凸・金属感・立体の飾り） ----
// protection：守り / dur：耐久 / enchant：エンチャントの部位 / recipe：作り方（shaped）
export const ARMOR = Object.freeze({
  shogun_helmet: {
    name: '天蓋将の兜', part: 'helmet', slot: 'slot.armor.head', protection: 10, dur: 2200, enchant: 'armor_head',
    recipe: [['TCT', 'D D'], { T: 'tengai:tenkou', C: 'tengai:han_crest', D: 'tengai:deep_crystal' }],
  },
  shogun_chest: {
    name: '天蓋将の胴', part: 'chest', slot: 'slot.armor.chest', protection: 17, dur: 4800, enchant: 'armor_torso',
    recipe: [['D D', 'TCT', 'TDT'], { T: 'tengai:tenkou', C: 'tengai:han_crest', D: 'tengai:deep_crystal' }],
  },
  shogun_leggings: {
    name: '天蓋将の佩楯', part: 'leggings', slot: 'slot.armor.legs', protection: 12, dur: 3200, enchant: 'armor_legs',
    recipe: [['TCT', 'D D', 'T T'], { T: 'tengai:tenkou', C: 'tengai:han_crest', D: 'tengai:deep_crystal' }],
  },
  shogun_boots: {
    name: '天蓋将の脛当', part: 'boots', slot: 'slot.armor.feet', protection: 8, dur: 2600, enchant: 'armor_feet',
    recipe: [['C C', 'D D'], { C: 'tengai:han_crest', D: 'tengai:deep_crystal' }],
  },
});
export const ARMOR_IDS = Object.freeze(Object.keys(ARMOR));
export const ARMOR_SET = Object.freeze({
  name: '天蓋将の大鎧',
  two: '2 つ：天蓋の敵から受ける傷を 12% 減らす',
  four: '4 つ：天蓋の敵から受ける傷を 32% 減らし、吹き飛ばされにくい。体力が 3 割を切ると「天蓋の加護」（衝撃吸収・再生、90 秒に 1 度）。寝返った味方を 2 人多く連れて歩ける',
});
/** 身につけている大鎧の数（typeId の一覧から） */
export function armorPieces(typeIds) {
  let n = 0;
  for (const id of typeIds ?? []) if (typeof id === 'string' && ARMOR[id.replace(/^tengai:/, '')]) n++;
  return n;
}
/** 天蓋の敵から受ける傷の倍率 */
export function armorTakenMult(pieces, foe) {
  if (!foe) return 1;
  return pieces >= 4 ? 0.68 : pieces >= 2 ? 0.88 : 1;
}
export const GUARDIAN_COOLDOWN = 20 * 90;

// tools/tengai_gen.py と図鑑のための書き出し
export function exportArms() {
  return { arms: ARMS, foeBonus: FOE_BONUS, skillMult: SKILL_MULT, armor: ARMOR, armorSet: ARMOR_SET };
}
