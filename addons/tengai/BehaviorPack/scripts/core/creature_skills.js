// 異形（v1.0.0 の専用 MOB 118 体）の技の表と、戦いの決まりごと。ゲームの API を使わない純粋な関数だけを置く。
//
// どの技も「予兆 → 発動 → 隙」の 3 段でできている：
//   予兆（wind）：体が構える動きと声で知らせる。当たる範囲は地面の印に出さず、技ごとの動き・音・
//         光で読む（v1.2.0：足元の輪はやめて、読み合いを楽しくする）。狙いは発動の lock ティック前まで追い、そこで止まる。
//   隙（rec）：大技のあとは動けない。この間は受ける傷が増える（反撃の好機）。
// 盾を構えた（しゃがみ＋盾）まま正面で受けると傷が大きく減り、発動の直前に構えると「弾き」になって
// 相手の体幹を大きく削る。予兆の最中に殴ると体幹が 2 倍削れ、体幹が尽きると「崩れ」て大きな隙になる。
//
// shape：
//   cone   自分から前へ扇形（r 半径・arc 角度）        circle 自分のまわり（r）
//   ring   自分のまわりの輪（r0〜r）                    zone   狙った場所の円（r）
//   line   自分から前へ帯（len 長さ・w 幅）              cross  狙った場所で十字（len・w）
//   multi  狙った場所のまわりに n 個の円（r・spread）     under  近くの相手全員の足元に円（r）
//   proj   本物の矢・火の玉などを撃つ（n 本・spread 度）  orb    ゆっくり飛ぶ弾（台本で動かす）
//   self   自分や仲間にかける（buff / summon / heal …）
// move：dash（帯の先まで突っ込む）・leap（狙った場所へ跳ぶ）・blink（相手の背後へ）・away（離れる）
//       pull（発動の前に範囲の中へ引き寄せる）・burrow（潜って狙った場所から出る）・dive（空から突っ込む）
// pulses / gap：同じ範囲を何度も打つ（息・雨・鐘）。grow：1 回ごとに半径が増える（広がる衝撃波）
// linger：発動のあと地面に残る（ticks・毎秒の傷の倍率）
// eff：当たった相手にかける効果 [名前, ティック, 強さ]。kb：吹き飛ばし [横, 縦]

const S = (id, name, o) => Object.freeze({
  id, name, shape: 'cone', r: 3.5, arc: 110, len: 6, w: 1.6, r0: 0, n: 1, spread: 3, wind: 14, lock: 6,
  mult: 1, rec: 8, cd: 80, min: 0, max: 4, anim: 'melee', color: 'red', pulses: 1, gap: 0, grow: 0, ...o,
});

export const SKILLS = Object.freeze(Object.fromEntries([
  // ---- 近接 ----
  S('slash', '斬り払い', { r: 3.6, arc: 110, wind: 12, mult: 1.0, cd: 50, max: 3.6 }),
  S('combo3', '三連撃', { r: 3.4, arc: 90, wind: 10, mult: 0.7, pulses: 3, gap: 8, cd: 90, max: 3.4, anim: 'combo' }),
  S('twin_dance', '双刃の舞', { r: 3.4, arc: 140, wind: 8, mult: 0.5, pulses: 5, gap: 6, cd: 140, max: 3.4, anim: 'combo', rec: 18 }),
  S('cleave', '大薙ぎ', { r: 5, arc: 170, wind: 22, mult: 1.6, cd: 110, max: 5, anim: 'heavy', rec: 16, kb: [1.2, 0.3] }),
  S('thrust', '突き', { shape: 'line', len: 6, w: 1.4, wind: 13, mult: 1.2, cd: 60, max: 6 }),
  S('overhead', '兜割り', { shape: 'line', len: 7, w: 2, wind: 20, mult: 1.8, cd: 110, max: 7, anim: 'heavy', rec: 18, eff: [['slowness', 40, 2]] }),
  S('smash', '叩きつけ', { shape: 'zone', r: 2.8, wind: 20, lock: 10, mult: 1.6, cd: 100, max: 5, anim: 'heavy', rec: 16, kb: [0.4, 0.6], ahead: 2.5 }),
  S('spin', '旋風', { shape: 'circle', r: 4, wind: 18, mult: 1.2, cd: 100, max: 4, anim: 'spin', rec: 12, kb: [1, 0.2] }),
  S('shield_bash', '盾打ち', { r: 3, arc: 80, wind: 10, mult: 0.8, cd: 90, max: 3, eff: [['slowness', 40, 3], ['weakness', 60, 0]], kb: [1.4, 0.2], poise: 40 }),
  S('iaido', '居合', { shape: 'line', len: 9, w: 1.8, wind: 18, lock: 4, mult: 2.0, cd: 140, min: 3, max: 9, move: 'dash', anim: 'charge', rec: 18 }),
  S('charge', '突進', { shape: 'line', len: 12, w: 2.2, wind: 22, lock: 6, mult: 1.5, cd: 140, min: 4, max: 12, move: 'dash', anim: 'charge', rec: 20, kb: [1.6, 0.5] }),
  S('leap', '跳びかかり', { shape: 'zone', r: 3, wind: 16, lock: 6, mult: 1.4, cd: 110, min: 4, max: 12, move: 'leap', anim: 'leap', rec: 14 }),
  S('pounce', '飛びつき', { shape: 'zone', r: 2.2, wind: 10, lock: 4, mult: 1.1, cd: 70, min: 3, max: 9, move: 'leap', anim: 'leap', rec: 8 }),
  S('stomp', '踏み鳴らし', { shape: 'ring', r0: 1, r: 5, wind: 18, mult: 1.2, cd: 110, max: 5, anim: 'heavy', rec: 12, kb: [0.6, 0.7] }),
  S('tail_sweep', '尾払い', { r: 4.5, arc: 180, back: true, wind: 14, mult: 1.1, cd: 90, max: 4.5, anim: 'spin', kb: [1.4, 0.3] }),
  S('uppercut', '打ち上げ', { r: 3, arc: 70, wind: 14, mult: 1.2, cd: 100, max: 3, kb: [0.2, 1.2] }),
  S('maul', '乱れ噛み', { r: 3.2, arc: 80, wind: 10, mult: 0.6, pulses: 4, gap: 6, cd: 100, max: 3.2, anim: 'combo', eff: [['wither', 40, 0]] }),
  S('bite', '噛みつき', { r: 2.8, arc: 70, wind: 9, mult: 1.1, cd: 45, max: 2.8 }),
  S('counter', '構え返し', { shape: 'self', wind: 40, cd: 220, max: 6, anim: 'guard', stance: 'counter', mult: 2.2 }),
  S('phalanx', '密集の構え', { shape: 'self', wind: 8, cd: 260, max: 12, anim: 'guard', stance: 'phalanx', dur: 120 }),
  S('crush', '圧し潰し', { shape: 'zone', r: 4, wind: 28, lock: 12, mult: 2.4, cd: 180, max: 8, anim: 'heavy', rec: 24, ahead: 3, kb: [0.3, 0.8] }),
  S('grab', '鷲づかみ', { shape: 'line', len: 4.5, w: 1.6, wind: 14, mult: 1.3, cd: 150, max: 4.5, eff: [['slowness', 60, 6]] }),
  // ---- 遠く ----
  S('volley', '一斉射', { shape: 'proj', proj: 'arrow', n: 3, spread: 12, wind: 16, cd: 90, min: 3, max: 22, anim: 'shoot', mult: 1 }),
  S('feather', '羽刃', { shape: 'proj', proj: 'arrow', n: 5, spread: 24, wind: 14, cd: 110, min: 3, max: 18, anim: 'cast' }),
  S('fire_volley', '火矢', { shape: 'proj', proj: 'fire', n: 3, spread: 14, wind: 16, cd: 100, min: 3, max: 22, anim: 'shoot', color: 'fire' }),
  S('frost_volley', '氷礫', { shape: 'proj', proj: 'snow', n: 6, spread: 20, wind: 14, cd: 100, min: 3, max: 18, anim: 'cast', color: 'frost', eff: [['slowness', 50, 1]] }),
  S('spit', '毒吐き', { shape: 'proj', proj: 'spit', n: 2, spread: 8, wind: 12, cd: 80, min: 3, max: 16, anim: 'cast', color: 'poison', eff: [['poison', 80, 1]] }),
  S('gust_shot', '風弾', { shape: 'proj', proj: 'wind', n: 1, spread: 0, wind: 12, cd: 90, min: 3, max: 20, anim: 'cast', color: 'storm' }),
  S('snipe', '狙い撃ち', { shape: 'line', len: 28, w: 1.1, wind: 34, lock: 8, mult: 2.4, cd: 180, min: 6, max: 28, anim: 'shoot', rec: 14, unblockable: false }),
  S('orb_bolt', '追い弾', { shape: 'orb', speed: 0.45, life: 80, r: 1.4, wind: 16, mult: 1.2, cd: 90, min: 3, max: 22, anim: 'cast', color: 'void' }),
  S('throw_rock', '岩投げ', { shape: 'zone', r: 2.6, wind: 24, lock: 10, mult: 1.7, cd: 130, min: 5, max: 20, anim: 'heavy', rec: 12, kb: [0.6, 0.5] }),
  S('artillery', '砲撃', { shape: 'multi', n: 4, r: 2.4, spread: 5, wind: 30, lock: 14, mult: 1.4, cd: 160, min: 6, max: 30, anim: 'cast', color: 'fire', rec: 10 }),
  S('rain', '矢の雨', { shape: 'zone', r: 5, wind: 24, lock: 12, mult: 0.6, pulses: 3, gap: 10, cd: 170, min: 5, max: 26, anim: 'shoot', rec: 10 }),
  S('fire_rain', '火の雨', { shape: 'zone', r: 5, wind: 26, lock: 12, mult: 0.7, pulses: 3, gap: 10, cd: 180, min: 4, max: 26, anim: 'cast', color: 'fire', linger: [60, 0.3] }),
  // ---- 術 ----
  S('nova', '爆光', { shape: 'circle', r: 6, wind: 30, mult: 1.8, cd: 180, max: 6, anim: 'cast', color: 'holy', rec: 16, kb: [1.2, 0.5] }),
  S('cross', '十字裁き', { shape: 'cross', len: 14, w: 2, wind: 28, lock: 10, mult: 1.8, cd: 170, max: 22, anim: 'cast', color: 'holy', rec: 12 }),
  S('beam_line', '光線', { shape: 'line', len: 18, w: 1.6, wind: 24, lock: 6, mult: 1.6, cd: 130, min: 2, max: 18, anim: 'cast', color: 'void' }),
  S('beam_sweep', '薙ぎ光線', { shape: 'cone', r: 14, arc: 70, wind: 28, mult: 1.3, pulses: 3, gap: 8, sweep: 35, cd: 190, max: 14, anim: 'cast', color: 'void', rec: 14 }),
  S('pillar', '光柱', { shape: 'under', r: 2.2, wind: 22, lock: 8, mult: 1.5, cd: 150, max: 24, anim: 'cast', color: 'holy' }),
  S('curse_mark', '呪いの刻印', { shape: 'under', r: 3.2, wind: 50, lock: 10, mult: 2.0, cd: 220, max: 24, anim: 'cast', color: 'void', eff: [['wither', 80, 1]] }),
  S('gravity', '重力の渦', { shape: 'zone', r: 5, wind: 30, lock: 18, mult: 1.6, cd: 200, max: 20, anim: 'cast', color: 'void', move: 'pull', eff: [['slowness', 60, 2]] }),
  S('ice_field', '凍て野', { shape: 'zone', r: 4.5, wind: 22, lock: 10, mult: 0.9, cd: 170, max: 20, anim: 'cast', color: 'frost', eff: [['slowness', 100, 3]], linger: [100, 0.25] }),
  S('flame_breath', '炎の息', { r: 7, arc: 60, wind: 18, mult: 0.55, pulses: 5, gap: 5, cd: 150, max: 7, anim: 'roar', color: 'fire', fire: 4, rec: 12 }),
  S('poison_breath', '毒の息', { r: 7, arc: 60, wind: 18, mult: 0.45, pulses: 5, gap: 5, cd: 150, max: 7, anim: 'roar', color: 'poison', eff: [['poison', 80, 1]] }),
  S('frost_breath', '凍て息', { r: 7, arc: 60, wind: 18, mult: 0.45, pulses: 5, gap: 5, cd: 150, max: 7, anim: 'roar', color: 'frost', eff: [['slowness', 60, 2]] }),
  S('flame_ring', '炎の輪', { shape: 'ring', r0: 2.5, r: 7, wind: 24, mult: 1.4, cd: 160, max: 7, anim: 'cast', color: 'fire', fire: 5 }),
  S('bell', '鐘の衝撃', { shape: 'ring', r0: 0, r: 3, grow: 3, wind: 26, mult: 1.0, pulses: 4, gap: 8, cd: 200, max: 14, anim: 'cast', color: 'holy', rec: 14, ringWidth: 2 }),
  S('lightning', '落雷', { shape: 'under', r: 2, wind: 18, lock: 6, mult: 1.6, cd: 140, max: 26, anim: 'cast', color: 'storm', bolt: true }),
  S('chain_lightning', '連なる雷', { shape: 'multi', n: 5, r: 1.8, spread: 4, wind: 20, lock: 8, mult: 1.2, cd: 170, max: 24, anim: 'cast', color: 'storm', bolt: true }),
  S('wind_cutter', '風刃', { shape: 'line', len: 14, w: 1.2, fan: 3, fanArc: 30, wind: 18, lock: 6, mult: 1.2, cd: 130, max: 14, anim: 'cast', color: 'storm' }),
  S('tornado', '竜巻', { shape: 'zone', r: 4, wind: 26, lock: 12, mult: 1.2, cd: 190, max: 20, anim: 'cast', color: 'storm', move: 'pull', kb: [0, 1.4] }),
  S('web', '蜘蛛の網', { shape: 'zone', r: 3, wind: 16, lock: 8, mult: 0.4, cd: 160, max: 16, anim: 'cast', color: 'poison', eff: [['slowness', 100, 5]], linger: [80, 0] }),
  S('acid_pool', '酸の沼', { shape: 'zone', r: 3.5, wind: 18, lock: 8, mult: 0.6, cd: 150, max: 16, anim: 'cast', color: 'poison', linger: [120, 0.35] }),
  S('quake', '大地震', { shape: 'ring', r0: 2, r: 9, wind: 30, mult: 1.6, cd: 200, max: 9, anim: 'heavy', rec: 20, kb: [0.2, 1.0], eff: [['slowness', 60, 2]] }),
  S('earth_split', '地割れ', { shape: 'line', len: 16, w: 2.4, wind: 28, lock: 8, mult: 1.9, cd: 190, max: 16, anim: 'heavy', rec: 20, kb: [0.2, 1.1] }),
  S('meteor', '隕石', { shape: 'multi', n: 3, r: 3.2, spread: 6, wind: 36, lock: 16, mult: 2.0, cd: 220, max: 30, anim: 'cast', color: 'fire', rec: 16, fire: 4 }),
  S('star_rain', '星降り', { shape: 'multi', n: 7, r: 2.2, spread: 8, wind: 34, lock: 14, mult: 1.3, cd: 220, max: 30, anim: 'cast', color: 'holy', rec: 16 }),
  S('judgement', '天の裁き', { shape: 'cross', len: 22, w: 3, wind: 40, lock: 14, mult: 2.6, cd: 260, max: 30, anim: 'cast', color: 'holy', rec: 24 }),
  // 天変（v1.2.0）：姿の見えない帯電クリーパーを狙った場所のまわりに呼び、即時に爆発させる。
  // 印は出さない。呼び声（咆哮）と、現れる瞬間の音と光だけが手がかり。上級（c・d・z）だけが使う。
  S('calamity', '天変呼び', { shape: 'calamity', wind: 30, lock: 0, mult: 0, cd: 360, min: 5, max: 30, anim: 'roar', color: 'fire', rec: 24, n: 10, r: 7 }),
  // ---- 派手な技（v1.4.0）：全ての異形が、勢力ごとの得意技をひとつ持つ ----
  S('blade_rain', '刃の雨', { shape: 'multi', n: 5, r: 2, spread: 5, wind: 24, lock: 10, mult: 0.6, cd: 150, max: 24, anim: 'cast', color: 'holy', rec: 12 }),
  S('ember_crown', '火の冠', { shape: 'ring', r0: 1, r: 4.5, grow: 1, pulses: 2, gap: 10, wind: 20, mult: 0.8, cd: 160, max: 6, anim: 'cast', color: 'fire', fire: 6, rec: 10 }),
  S('storm_call', '嵐の呼び声', { shape: 'multi', n: 6, r: 2, spread: 6, bolt: true, wind: 26, lock: 10, mult: 1.0, cd: 190, max: 26, anim: 'cast', color: 'storm', rec: 14 }),
  S('frost_prison', '氷の牢', { shape: 'zone', r: 3.5, wind: 24, lock: 10, mult: 1.0, cd: 180, max: 20, anim: 'cast', color: 'frost', eff: [['slowness', 200, 4]], linger: [100, 0.1], rec: 12 }),
  S('blood_wave', '血の波動', { shape: 'ring', r0: 0, r: 7, grow: 2, pulses: 3, gap: 8, wind: 26, mult: 0.9, cd: 200, max: 12, anim: 'cast', color: 'void', rec: 14 }),
  S('hell_gate', '地獄の門', { shape: 'zone', r: 4, wind: 30, lock: 12, mult: 1.6, cd: 220, max: 24, anim: 'cast', color: 'fire', fire: 6, linger: [100, 0.4], rec: 16 }),
  S('gravity_crush', '重圧', { shape: 'zone', r: 4.5, wind: 30, lock: 14, mult: 1.8, cd: 220, max: 22, anim: 'cast', color: 'void', move: 'pull', kb: [0.1, 1.8], rec: 16 }),
  S('sky_piercer', '天杭', { shape: 'under', r: 2.5, wind: 26, lock: 8, mult: 2.2, cd: 200, max: 26, anim: 'cast', color: 'storm', bolt: true, rec: 14 }),
  S('void_rift', '虚の裂け目', { shape: 'line', len: 20, w: 2.6, wind: 28, lock: 8, mult: 1.8, cd: 200, max: 20, anim: 'cast', color: 'void', linger: [80, 0.3], rec: 14 }),
  S('mirror_charge', '鏡影の突き', { shape: 'line', len: 10, w: 2, wind: 16, lock: 4, mult: 2.2, cd: 170, max: 12, move: 'blink', anim: 'charge', color: 'void', rec: 16 }),
  S('fang_tempest', '牙の嵐', { shape: 'cone', r: 3.6, arc: 120, wind: 12, mult: 0.5, pulses: 6, gap: 5, cd: 130, max: 3.6, anim: 'combo', rec: 10 }),
  S('void_orb', '虚の珠', { shape: 'zone', r: 3.5, wind: 30, lock: 12, mult: 1.8, cd: 180, max: 22, anim: 'cast', color: 'void', move: 'pull' }),
  S('water_jet', '水の槍', { shape: 'line', len: 14, w: 1.6, wind: 18, lock: 6, mult: 1.4, cd: 120, max: 14, anim: 'roar', color: 'frost', kb: [1.6, 0.4] }),
  S('steam', '蒸気の噴き', { shape: 'circle', r: 4.5, wind: 20, mult: 1.0, cd: 150, max: 4.5, anim: 'cast', color: 'fire', eff: [['blindness', 40, 0]] }),
  // ---- 動き ----
  S('blink_behind', '背後取り', { shape: 'cone', r: 3, arc: 100, wind: 10, mult: 1.6, cd: 160, min: 3, max: 18, move: 'blink', color: 'void', rec: 10 }),
  S('blink_away', '離脱', { shape: 'self', wind: 6, cd: 160, max: 3, move: 'away', anim: 'cast', color: 'void' }),
  S('burrow', '潜り', { shape: 'zone', r: 3, wind: 30, lock: 10, mult: 1.6, cd: 200, min: 3, max: 18, move: 'burrow', anim: 'heavy', kb: [0.2, 1.0] }),
  S('dive', '急降下', { shape: 'line', len: 14, w: 2, wind: 20, lock: 6, mult: 1.6, cd: 150, min: 4, max: 14, move: 'dash', anim: 'charge', rec: 14, kb: [1, 0.5] }),
  S('retreat_shot', '退き撃ち', { shape: 'proj', proj: 'arrow', n: 2, spread: 8, wind: 8, cd: 120, max: 5, move: 'away', anim: 'shoot' }),
  // ---- 仲間・自分 ----
  S('warcry', '鬨の声', { shape: 'self', wind: 20, cd: 300, max: 24, anim: 'roar', buff: 'war' }),
  S('heal_allies', '癒やしの祈り', { shape: 'self', wind: 30, cd: 280, max: 32, anim: 'cast', color: 'holy', buff: 'heal' }),
  S('shield_allies', '守りの加護', { shape: 'self', wind: 24, cd: 300, max: 32, anim: 'cast', color: 'holy', buff: 'shield' }),
  S('barrier', '鉄壁', { shape: 'self', wind: 16, cd: 320, max: 24, anim: 'guard', buff: 'barrier', dur: 160 }),
  S('stealth', '霧隠れ', { shape: 'self', wind: 10, cd: 260, max: 24, anim: 'cast', color: 'void', buff: 'stealth', dur: 80 }),
  S('regrow', '再生', { shape: 'self', wind: 30, cd: 400, max: 40, anim: 'roar', buff: 'regrow' }),
  S('summon', '呼び寄せ', { shape: 'self', wind: 30, cd: 420, max: 32, anim: 'roar', color: 'void', summon: 2 }),
  S('howl', '遠吠え', { shape: 'self', wind: 20, cd: 360, max: 32, anim: 'roar', summon: 1 }),
  S('clone', '分け身', { shape: 'self', wind: 24, cd: 480, max: 24, anim: 'cast', color: 'void', clone: 2 }),
  S('command', '号令', { shape: 'self', wind: 16, cd: 260, max: 32, anim: 'roar', buff: 'command' }),
].map(s => [s.id, s])));

// 当たったときの見た目（予兆の印の色）
export const COLORS = Object.freeze({
  red: [1, 0.15, 0.1], fire: [1, 0.55, 0.05], frost: [0.45, 0.85, 1], void: [0.7, 0.2, 1],
  holy: [1, 0.95, 0.5], poison: [0.4, 1, 0.2], storm: [0.55, 0.75, 1],
});

// 常に働く性質
export const PASSIVES = Object.freeze({
  front_guard: '正面からの傷を半分にする（背後に回ると通る）',
  armored: '受ける傷を 2 割減らす。体幹が崩れると鎧が割れて 1.5 倍受ける',
  regen: '毎秒すこし体力が戻る（火で止まる）',
  thorns: '近くで殴った相手に傷を返す',
  fire_aura: '近くにいると燃える',
  frost_aura: '近くにいると鈍る',
  void_aura: '近くにいると弱る',
  lifesteal: '与えた傷の 3 割を体力にする',
  split: '倒れると小さな分体に分かれる',
  explode: '倒れると爆ぜる（印が出たら離れる）',
  flying: '宙を飛ぶ',
  fireproof: '火と溶岩が効かない',
  evasive: '殴られると 3 割で横へ跳んでかわす',
  berserk: '体力が減るほど攻撃が速く、強くなる',
  pack: '仲間が近くにいるほど強い',
  unstoppable: '吹き飛ばされず、構えを崩されにくい（体幹 1.5 倍）',
  reflect: '飛び道具を 3 割はね返す',
  burrower: '地中を移動する（足元の印に注意）',
});

// ---- 形の計算 -----------------------------------------------------------

const len2 = (x, z) => Math.hypot(x, z);
export function norm(x, z) {
  const l = len2(x, z);
  return l < 1e-6 ? { x: 0, z: 1 } : { x: x / l, z: z / l };
}
export function rotate(v, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: v.x * c - v.z * s, z: v.x * s + v.z * c };
}

/** 狙いのまとめ（ctx）：o 自分の位置、f 向き（単位）、aim 狙った位置、points 複数の円の中心、pulse 何回目か */
export function radiusAt(sk, pulse = 0) {
  return sk.r + (sk.grow ?? 0) * pulse;
}

function inLine(o, f, len, w, p) {
  const dx = p.x - o.x, dz = p.z - o.z;
  const t = dx * f.x + dz * f.z;
  const side = Math.abs(dx * f.z - dz * f.x);
  return t >= -0.5 && t <= len && side <= w / 2;
}

/** その点 p が技の範囲に入っているか */
export function hitTest(sk, ctx, p, pulse = 0) {
  const { o, f } = ctx;
  const r = radiusAt(sk, pulse);
  switch (sk.shape) {
    case 'cone': {
      const dx = p.x - o.x, dz = p.z - o.z, d = len2(dx, dz);
      if (d > r) return false;
      if (d < 0.8) return true;
      const dir = sk.back ? { x: -f.x, z: -f.z } : (sk.sweep ? rotate(f, sweepAngle(sk, pulse)) : f);
      const cos = (dx * dir.x + dz * dir.z) / d;
      return cos >= Math.cos(((sk.arc / 2) * Math.PI) / 180);
    }
    case 'circle': return len2(p.x - o.x, p.z - o.z) <= r;
    case 'ring': {
      const d = len2(p.x - o.x, p.z - o.z);
      if (sk.grow) return d <= r && d >= r - (sk.ringWidth ?? 2);
      return d >= sk.r0 && d <= r;
    }
    case 'zone': return len2(p.x - ctx.aim.x, p.z - ctx.aim.z) <= r;
    case 'under':
    case 'multi': return (ctx.points ?? []).some(c => len2(p.x - c.x, p.z - c.z) <= r);
    case 'line': {
      if (sk.fan) return fanDirs(sk, f).some(d => inLine(o, d, sk.len, sk.w, p));
      return inLine(o, f, sk.len, sk.w, p);
    }
    case 'cross': {
      const h = sk.len / 2;
      const a = { x: ctx.aim.x - f.x * h, z: ctx.aim.z - f.z * h };
      const pf = { x: -f.z, z: f.x };
      const b = { x: ctx.aim.x - pf.x * h, z: ctx.aim.z - pf.z * h };
      return inLine(a, f, sk.len, sk.w, p) || inLine(b, pf, sk.len, sk.w, p);
    }
    default: return false;
  }
}

export function sweepAngle(sk, pulse) {
  if (!sk.sweep) return 0;
  const n = Math.max(1, sk.pulses - 1);
  return -sk.sweep + (2 * sk.sweep * pulse) / n;
}

export function fanDirs(sk, f) {
  const n = sk.fan ?? 1;
  if (n <= 1) return [f];
  const out = [];
  for (let i = 0; i < n; i++) out.push(rotate(f, -sk.fanArc + (2 * sk.fanArc * i) / (n - 1)));
  return out;
}

/** 予兆の印を出す点（地面の高さは呼ぶ側で決める）。step は点の間隔 */
export function outline(sk, ctx, pulse = 0, step = 0.9, cap = 72) {
  const out = [];
  const { o, f } = ctx;
  const r = radiusAt(sk, pulse);
  const circle = (c, rad) => {
    const n = Math.max(8, Math.min(40, Math.round((2 * Math.PI * rad) / step)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push({ x: c.x + Math.cos(a) * rad, z: c.z + Math.sin(a) * rad });
    }
    out.push({ x: c.x, z: c.z });
  };
  const line = (a, d, len, w) => {
    const px = -d.z, pz = d.x;
    for (let t = 0; t <= len; t += step) {
      out.push({ x: a.x + d.x * t + px * w / 2, z: a.z + d.z * t + pz * w / 2 });
      out.push({ x: a.x + d.x * t - px * w / 2, z: a.z + d.z * t - pz * w / 2 });
    }
  };
  switch (sk.shape) {
    case 'cone': {
      const dir = sk.back ? { x: -f.x, z: -f.z } : (sk.sweep ? rotate(f, sweepAngle(sk, pulse)) : f);
      const half = sk.arc / 2;
      const arcLen = (Math.PI * r * sk.arc) / 180;
      const n = Math.max(5, Math.min(36, Math.round(arcLen / step)));
      for (let i = 0; i <= n; i++) {
        const d = rotate(dir, -half + (sk.arc * i) / n);
        out.push({ x: o.x + d.x * r, z: o.z + d.z * r });
      }
      for (const side of [-half, half]) {
        const d = rotate(dir, side);
        for (let t = step; t < r; t += step) out.push({ x: o.x + d.x * t, z: o.z + d.z * t });
      }
      break;
    }
    case 'circle': circle(o, r); break;
    case 'ring': circle(o, r); if (sk.grow) { if (r - (sk.ringWidth ?? 2) > 0.5) circle(o, r - (sk.ringWidth ?? 2)); } else if (sk.r0 > 0.5) circle(o, sk.r0); break;
    case 'zone': circle(ctx.aim, r); break;
    case 'under':
    case 'multi': for (const c of ctx.points ?? []) circle(c, r); break;
    case 'line': for (const d of sk.fan ? fanDirs(sk, f) : [f]) line(o, d, sk.len, sk.w); break;
    case 'cross': {
      const h = sk.len / 2, pf = { x: -f.z, z: f.x };
      line({ x: ctx.aim.x - f.x * h, z: ctx.aim.z - f.z * h }, f, sk.len, sk.w);
      line({ x: ctx.aim.x - pf.x * h, z: ctx.aim.z - pf.z * h }, pf, sk.len, sk.w);
      break;
    }
    default: break;
  }
  if (out.length <= cap) return out;
  const k = out.length / cap;
  return Array.from({ length: cap }, (_, i) => out[Math.floor(i * k)]);
}

/** multi の円の中心（狙いのまわりに散らす。1 つは必ず狙いの真上） */
export function scatter(sk, aim, rand = Math.random) {
  const pts = [{ x: aim.x, z: aim.z }];
  for (let i = 1; i < sk.n; i++) {
    const a = rand() * Math.PI * 2, d = sk.spread * (0.45 + rand() * 0.55);
    pts.push({ x: aim.x + Math.cos(a) * d, z: aim.z + Math.sin(a) * d });
  }
  return pts;
}

// ---- 技の選び方 -----------------------------------------------------------

/**
 * 使える技から 1 つ選ぶ。dist は相手までの距離、ready(id) はクールダウンが明けているか。
 * 遠い相手には近づく技・遠くの技を、近い相手には近接の技を選びやすい。
 */
export function chooseSkill(ids, { dist, ready, hpRatio = 1, allies = 0, rand = Math.random }) {
  const cands = [];
  for (const id of ids) {
    const sk = SKILLS[id];
    if (!sk || !ready(id)) continue;
    if (dist < sk.min || dist > sk.max + 0.5) continue;
    let w = 1;
    if (sk.buff === 'heal' || sk.buff === 'regrow') w = hpRatio < 0.6 ? 3 : 0.15;
    if ((sk.buff === 'war' || sk.buff === 'command' || sk.buff === 'shield') && allies < 1) w = 0.1;
    if (sk.summon || sk.clone) w = hpRatio < 0.8 ? 1.4 : 0.6;
    if (sk.move === 'away') w = dist < 3 ? 2 : 0;
    if (sk.stance) w = 0.6;
    if (sk.mult >= 1.8) w *= 1.2;
    if (w > 0) cands.push([sk, w]);
  }
  if (!cands.length) return undefined;
  let t = rand() * cands.reduce((a, [, w]) => a + w, 0);
  for (const [sk, w] of cands) {
    t -= w;
    if (t <= 0) return sk;
  }
  return cands[cands.length - 1][0];
}

// ---- 戦いの決まりごと -------------------------------------------------------

/** 予兆の長さ（激昂すると短くなるが、半分より短くはしない） */
export function windTicks(sk, { enraged = false, berserk = 0 } = {}) {
  const m = (enraged ? 0.8 : 1) * (1 - Math.min(0.25, berserk * 0.3));
  return Math.max(Math.ceil(sk.wind * 0.55), Math.round(sk.wind * m));
}

/**
 * 盾で受けたか。sneak：しゃがんでいる、shield：盾を持っている、facing：相手への向きの内積（1 で正面）、
 * since：しゃがみ始めてからのティック。弾き（parry）は発動の 8 ティック以内に構えたとき。
 */
export function guardResult({ sneak = false, shield = false, facing = 0, since = 99, unblockable = false } = {}) {
  if (unblockable || !sneak || !shield || facing < 0.25) return { mult: 1, parry: false, guard: false };
  if (since <= 8) return { mult: 0, parry: true, guard: true };
  return { mult: 0.3, parry: false, guard: true };
}

/** 体幹の削れ方。予兆の最中は 2 倍、重い武器（傷が大きい）ほど多い */
export function poiseDamage(dmg, { winding = false, heavy = false, legend = false } = {}) {
  let p = Math.max(1, dmg) * (heavy ? 1.6 : 1);
  if (winding) p *= 2;
  if (legend) p *= 1.5;
  return p;
}

/** 受ける傷の倍率（崩れ・隙・背後・正面の守り・鎧） */
export function takenMult({ staggered = false, recovering = false, behind = false, frontGuard = false, armored = false, broken = false, barrier = false, stance = null } = {}) {
  let m = 1;
  if (staggered) m *= 1.6;
  else if (recovering) m *= 1.3;
  if (armored) m *= broken ? 1.5 : 0.8;
  if (frontGuard && !behind && !staggered) m *= 0.5;
  if (behind) m *= 1.25;
  if (barrier && !staggered) m *= 0.35;
  if (stance === 'phalanx' && !behind) m *= 0.4;
  return m;
}

/** 崩れの長さ（ティック）。大物ほど短い */
export function staggerTicks(rank) {
  return rank === 'd' ? 50 : rank === 'c' ? 60 : rank === 'e' ? 70 : 80;
}

export function skillIds(list) {
  return (list ?? []).map(s => String(s).split(':')[0]);
}
