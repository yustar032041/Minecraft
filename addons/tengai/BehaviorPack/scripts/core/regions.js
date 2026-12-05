// 世界変動の土台（M2）：256×256 ブロックの地域ごとの勢力値と、その変わり方。
// ゲームの API を使わない純粋な関数だけを置く（tests/tengai_core.test.mjs で試験する）。
//
// 地域の数値
//   o / h / k   ：表の連合・反転軍・天喰いの勢力値（0〜1000）
//   comp        ：反転軍の部隊の比率 [歩兵, 空, 攻城, 術者]（合計100）
//   inv         ：反転度（0〜100）。100 に近いほど天が低い。天の高さ = 5 - inv/20
//   ruin        ：荒廃度（0〜100）
//   wither      ：枯死度（0〜100）。枯れ王が通ると上がる
//   flags       ：楔・天柱・接触地帯などの有無（FLAG）
//   losses      ：前の計算から今までに倒された部隊の数（構成の変化に使う）
//   ranged/melee：プレイヤーの戦い方（遠距離・近接で倒した数）

export const REGION_SIZE = 256;
export const FACTIONS = Object.freeze(['omote', 'han', 'kui']);
export const FACTION_LABELS = Object.freeze({ omote: '表の連合', han: '反転軍', kui: '天喰い', balanced: '拮抗' });
export const UNITS = Object.freeze(['inf', 'sky', 'siege', 'caster']);
export const UNIT_LABELS = Object.freeze({ inf: '反転歩兵', sky: '空の部隊', siege: '攻城部隊', caster: '術者' });
export const DIM_CODE = Object.freeze({ 'minecraft:overworld': 'o', 'minecraft:nether': 'n', 'minecraft:the_end': 'e' });
export const DIM_ID = Object.freeze({ o: 'minecraft:overworld', n: 'minecraft:nether', e: 'minecraft:the_end' });
export const FLAG = Object.freeze({ KUSABI: 1, PILLAR: 2, CONTACT: 4, VISITED: 8, VILLAGE_LOST: 16, PORTAL: 32, NETHERIZED: 64, ENDIZED: 128 });
export const MAX_POWER = 1000;
const MIN_UNIT = 5;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const int = v => Math.round(Number(v) || 0);

export function regionOf(x, z) {
  return { rx: Math.floor(x / REGION_SIZE), rz: Math.floor(z / REGION_SIZE) };
}

export function regionKey(dim, rx, rz) {
  const d = DIM_CODE[dim] ?? dim;
  return `tengai:rg_${d}_${rx}_${rz}`;
}

export function parseRegionKey(key) {
  const m = /^tengai:rg_([one])_(-?\d+)_(-?\d+)$/.exec(String(key));
  return m ? { dim: m[1], rx: Number(m[2]), rz: Number(m[3]) } : undefined;
}

// 新しい地域。dim ごとに最初の偏りを変える（ネザーは天喰いが少し強い、エンドは虚が強い）
export function newRegion(dim = 'o') {
  const base = { o: [320, 90, 40], n: [160, 120, 140], e: [120, 140, 160] }[DIM_CODE[dim] ?? dim] ?? [320, 90, 40];
  return {
    o: base[0], h: base[1], k: base[2],
    comp: [40, 20, 20, 20],
    inv: 0, ruin: 0, wither: 0, flags: 0,
    losses: [0, 0, 0, 0], ranged: 0, melee: 0,
  };
}

function normComp(comp) {
  const c = UNITS.map((_, i) => Math.max(MIN_UNIT, Number(comp?.[i]) || 0));
  const sum = c.reduce((a, b) => a + b, 0);
  const out = c.map(v => Math.round(v * 100 / sum));
  // 丸めのずれを一番大きい部隊で吸収する
  const diff = 100 - out.reduce((a, b) => a + b, 0);
  out[out.indexOf(Math.max(...out))] += diff;
  return out;
}

export function normalizeRegion(raw, dim = 'o') {
  const r = raw && typeof raw === 'object' ? raw : newRegion(dim);
  return {
    o: clamp(int(r.o), 0, MAX_POWER), h: clamp(int(r.h), 0, MAX_POWER), k: clamp(int(r.k), 0, MAX_POWER),
    comp: normComp(r.comp),
    inv: clamp(int(r.inv), 0, 100), ruin: clamp(int(r.ruin), 0, 100), wither: clamp(int(r.wither), 0, 100),
    flags: int(r.flags) & 0xffff,
    losses: UNITS.map((_, i) => clamp(int(r.losses?.[i]), 0, 9999)),
    ranged: clamp(int(r.ranged), 0, 9999), melee: clamp(int(r.melee), 0, 9999),
  };
}

// 保存用の短い文字列（36進数を「.」でつなぐ）。1地域でおよそ 30〜50 文字
export function encodeRegion(r) {
  const n = normalizeRegion(r);
  const nums = [n.o, n.h, n.k, ...n.comp, n.inv, n.ruin, n.wither, n.flags, ...n.losses, n.ranged, n.melee];
  return '1.' + nums.map(v => v.toString(36)).join('.');
}

export function decodeRegion(text, dim = 'o') {
  if (typeof text !== 'string' || !text.startsWith('1.')) return newRegion(dim);
  const v = text.slice(2).split('.').map(s => parseInt(s, 36));
  if (v.length < 17 || v.some(x => !Number.isFinite(x))) return newRegion(dim);
  return normalizeRegion({
    o: v[0], h: v[1], k: v[2], comp: v.slice(3, 7), inv: v[7], ruin: v[8], wither: v[9], flags: v[10],
    losses: v.slice(11, 15), ranged: v[15], melee: v[16],
  }, dim);
}

export function shares(r) {
  const sum = r.o + r.h + r.k;
  if (sum <= 0) return { omote: 1 / 3, han: 1 / 3, kui: 1 / 3 };
  return { omote: r.o / sum, han: r.h / sum, kui: r.k / sum };
}

// 一番強い勢力。2番目との差が margin より小さければ「拮抗」
export function dominant(r, margin = 0.12) {
  const s = shares(r);
  const list = FACTIONS.map(f => [f, s[f]]).sort((a, b) => b[1] - a[1]);
  return list[0][1] - list[1][1] >= margin ? list[0][0] : 'balanced';
}

export const skyHeight = r => clamp(5 - Math.floor(r.inv / 20), 0, 5);
export const hasFlag = (r, f) => (r.flags & f) !== 0;
export const setFlag = (r, f, on = true) => ({ ...r, flags: on ? r.flags | f : r.flags & ~f });

/**
 * 1回ぶんの綱引き（1回＝ゲーム内でおよそ1分）。
 * ctx: { chapter, cycle, kuiAwake（この地域で暴れている天喰いの数）, players（いる人数）, night, rand }
 */
export function stepRegion(region, ctx = {}) {
  const r = normalizeRegion(region);
  const chapter = Number(ctx.chapter) || 0;
  const cycle = Math.max(1, Number(ctx.cycle) || 1);
  const pressure = (1 + chapter * 0.45) * (1 + (cycle - 1) * 0.25);
  // 反転軍は物語が進むほど強く押してくる。天柱があると倍近く
  r.h += 4 * pressure * (hasFlag(r, FLAG.PILLAR) ? 1.7 : 1) * (ctx.night ? 1.4 : 1);
  // 天喰いは目覚めている巨獣の数で伸びる。第二章からは何もしなくても少しずつ
  r.k += (Number(ctx.kuiAwake) || 0) * 18 + (chapter >= 2 ? 2 * pressure : 0.3);
  // 表の連合は、いるだけで少し持ち直す（村と人の営み）
  r.o += 2 + (Number(ctx.players) || 0) * 1.5;
  // 三つ巴：合計が大きすぎると、互いに削り合って減る
  const sum = r.o + r.h + r.k;
  if (sum > 1500) {
    const f = 1500 / sum;
    r.o *= f; r.h *= f; r.k *= f;
  }
  const s = shares(r);
  // 反転度：反転軍が強いと上がり、表が強いと下がる
  if (s.han > 0.42) r.inv += (s.han - 0.42) * 22;
  if (s.omote > 0.5) r.inv -= (s.omote - 0.5) * 12 + 0.5;
  // 荒廃度：天喰いが強いと上がる
  r.ruin += s.kui * 3 - (s.omote > 0.55 ? 0.6 : 0);
  r.wither -= 0.3;
  // 部隊の構成：倒された部隊は減らし、ほかを増やす（こちらの戦い方に応じる）
  const total = r.losses.reduce((a, b) => a + b, 0);
  if (total > 0) {
    r.comp = r.comp.map((c, i) => c - (r.losses[i] / total) * Math.min(12, total * 1.5) + Math.min(12, total * 1.5) / 4);
  }
  if (r.ranged > r.melee * 1.5 && r.ranged >= 4) r.comp[1] += 3;   // 遠くから撃つ人には、空から急降下する部隊
  if (r.melee > r.ranged * 1.5 && r.melee >= 4) r.comp[3] += 3;    // 近づいて斬る人には、離れて術を使う部隊
  r.losses = [0, 0, 0, 0];
  r.ranged = Math.floor(r.ranged * 0.7);
  r.melee = Math.floor(r.melee * 0.7);
  const out = normalizeRegion(r);
  return setFlag(out, FLAG.CONTACT, skyHeight(out) === 0);
}

// 隣の地域へ勢力がにじむ。map: Map<"rx,rz", region>。戻り値は新しい Map
export function diffuse(map, rate = 0.05) {
  const out = new Map([...map].map(([k, v]) => [k, normalizeRegion(v)]));
  const keys = [...map.keys()];
  for (const key of keys) {
    const [rx, rz] = key.split(',').map(Number);
    const a = map.get(key);
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const nk = `${rx + dx},${rz + dz}`;
      if (!map.has(nk)) continue;
      const b = map.get(nk);
      const oa = out.get(key), ob = out.get(nk);
      for (const f of ['o', 'h', 'k']) {
        const d = (a[f] - b[f]) * rate;
        // 強い方から弱い方へ流れる。流れた分の半分は元に残る（にじみは広がる力）
        if (d > 0) { ob[f] += d; oa[f] -= d / 2; } else { oa[f] -= d; ob[f] += d / 2; }
      }
    }
  }
  for (const [k, v] of out) out.set(k, normalizeRegion(v));
  return out;
}

// 出来事を地域に反映する
export function applyEvent(region, ev = {}) {
  const r = normalizeRegion(region);
  const unit = UNITS.indexOf(ev.unit);
  switch (ev.type) {
    case 'kill_han': {
      const worth = { inf: 6, sky: 8, siege: 12, caster: 14, ura: 70, guardian: 120 }[ev.unit] ?? 6;
      r.h -= worth;
      r.o += worth / 2;
      if (unit >= 0) r.losses[unit] += 1;
      if (ev.ranged) r.ranged += 1; else r.melee += 1;
      break;
    }
    case 'kill_kui':
      r.k -= ev.giant ? 450 : 8;
      r.o += ev.giant ? 200 : 2;
      break;
    case 'island': r.h += 70; r.ruin += 4; break;
    case 'destroy': r.ruin += Math.min(10, (Number(ev.blocks) || 0) / 1500); break;
    case 'defend': r.o += 150; r.h -= 80; break;
    case 'kusabi_broken': r.h += 220; r.inv += 10; break;
    case 'pillar_built': r.inv += 12; r.flags |= FLAG.PILLAR; break;
    case 'pillar_broken': r.h -= 260; r.inv -= 35; r.o += 120; r.flags &= ~FLAG.PILLAR; break;
    case 'villager_died': r.o -= 6; break;
    case 'giant_awake': r.k += 320; break;
    case 'wither_pass': r.wither += 25; r.k += 30; break;
    case 'ally_win': r.o += 40; break;
    case 'ritual': r.inv += 3; break;
    default: break;
  }
  return normalizeRegion(r);
}

// 霧（地域でいちばん強い勢力で決める）
export const FOGS = Object.freeze({
  omote: 'tengai:fog_omote', han: 'tengai:fog_han', kui: 'tengai:fog_kui', balanced: 'tengai:fog_balanced',
});
export function fogFor(r) {
  return FOGS[dominant(r)];
}

/**
 * プレイヤーの近くに出す敵の内わけ。
 * budget：出してよい数（規模と重さで決まる）。戻り値：[{ kind, count }]
 * kind: inf / archer / sky / siege / caster / minion / enderman / wither_skeleton
 */
export function spawnPlan(region, { budget = 8, night = false, chapter = 0, rand = Math.random } = {}) {
  const r = normalizeRegion(region);
  const s = shares(r);
  if (budget <= 0) return [];
  const scale = (night ? 1 : 0.55) * (0.5 + chapter * 0.25);
  const hanN = Math.round(budget * Math.min(1, s.han * 1.8) * scale);
  const kuiN = Math.round(budget * Math.min(1, s.kui * 1.4) * scale * 0.6);
  const out = [];
  let left = hanN;
  for (let i = 0; i < UNITS.length && left > 0; i++) {
    let n = i === UNITS.length - 1 ? left : Math.round(hanN * r.comp[i] / 100);
    n = Math.min(left, n);
    left -= n;
    if (n <= 0) continue;
    if (UNITS[i] === 'inf') {
      const archers = Math.round(n * 0.3);
      if (n - archers > 0) out.push({ kind: 'inf', count: n - archers });
      if (archers > 0) out.push({ kind: 'archer', count: archers });
    } else out.push({ kind: UNITS[i], count: n });
  }
  if (kuiN > 0) {
    const ender = Math.round(kuiN * (r.ruin > 40 ? 0.4 : 0.2));
    if (kuiN - ender > 0) out.push({ kind: 'minion', count: kuiN - ender });
    if (ender > 0) out.push({ kind: 'enderman', count: ender });
  }
  // 第一章から、ネザー要塞の墓守（ウィザースケルトン）が夜に地上へ出てくる
  if (chapter >= 1 && night && rand() < 0.25) out.push({ kind: 'wither_skeleton', count: 1 });
  return out;
}

// 世界全体の合計（章の進み方と結末に使う）
export function worldTotals(regions) {
  const t = { o: 0, h: 0, k: 0, n: 0, inv: 0 };
  for (const r of regions) {
    t.o += r.o; t.h += r.h; t.k += r.k; t.inv += r.inv; t.n++;
  }
  const sum = t.o + t.h + t.k;
  return {
    count: t.n,
    omote: sum ? t.o / sum : 1 / 3,
    han: sum ? t.h / sum : 1 / 3,
    kui: sum ? t.k / sum : 1 / 3,
    sky: t.n ? clamp(5 - t.inv / t.n / 20, 0, 5) : 5,
  };
}
