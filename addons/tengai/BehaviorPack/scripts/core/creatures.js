import { ENEMY_DAMAGE_SCALE } from './balance.js';

// 異形（いぎょう）：天蓋戦争 v1.0.0 の専用 MOB 118 体。ゲームの API を使わない純粋なデータだけを置く。
// 図鑑の敵（bestiary.js）はバニラの体を塗り替えたものだったが、異形は 1 体ずつ専用の形・絵・動きと、
// 予兆の見える技を 3 つ以上持つ（技の表は creature_skills.js）。
// tools/tengai_creature_art.py がこの表から形・絵・動き・行動定義・落とし物・卵を作る（exportCreatures）。
//
// 書き方：C(id, 名前, 勢力, 格, 場所, 役目, 体, 見た目, [体力, 攻撃, 速さ, 描く大きさ], 技, 性質, 言い伝え, その他)
//   勢力 han（反転軍・裏界） / kui（天喰いの眷属）
//   格   z 雑兵 / e 手練れ / c 将 / d 災厄
//   場所 o 地上 / n ネザー / e エンド / d 地の底（Y 20 より下） / s 高い空（Y 110 より上・落ちてきた島）
//        p 天柱の中だけ / k 逆さ城の中だけ / i 大侵攻の将として（ふだんは出ない）
//   見た目 '頭|武器|左手|飾り,飾り' と色の組（pal）。体と頭などの組み合わせは 118 体すべて違う（試験で確かめる）
//   技   予兆つきの技（creature_skills.js の SKILLS）。'summon:相手' のように呼ぶ相手を書く
//   rage 体力が半分を切ると増える技（将・災厄）
import { SKILLS, PASSIVES, skillIds } from './creature_skills.js';

// 体の型：当たり判定（幅・高さ）と動き方。描く形は tools/tengai_creature_art.py の同じ名前の型
export const BODY_PLANS = Object.freeze({
  knight: { w: 0.8, h: 2.3, move: 'walk' }, robe: { w: 0.7, h: 2.2, move: 'walk' }, giant: { w: 1.4, h: 3.4, move: 'walk' },
  slim: { w: 0.6, h: 2.1, move: 'walk' }, dwarf: { w: 0.8, h: 1.6, move: 'walk' }, construct: { w: 0.9, h: 2.3, move: 'walk' },
  beast: { w: 0.8, h: 2.2, move: 'walk' }, quad: { w: 1.3, h: 1.6, move: 'walk' }, spider: { w: 1.6, h: 1.0, move: 'walk' },
  serpent: { w: 1.0, h: 1.2, move: 'walk' }, bird: { w: 0.8, h: 1.8, move: 'fly' }, floater: { w: 1.0, h: 1.6, move: 'fly' },
  naga: { w: 0.9, h: 2.2, move: 'walk' }, blob: { w: 1.4, h: 1.4, move: 'walk' }, centaur: { w: 1.2, h: 2.6, move: 'walk' },
  mantis: { w: 1.0, h: 2.2, move: 'walk' },
});

export const GROUPS = Object.freeze({
  han: '反転軍', kui: '天喰い', goku: '獄', hate: '果て', deep: '底界', sky: '空', pillar: '天柱', castle: '逆さ城', ura: '裏界',
});

// 倒すと落とす素材（tools/tengai_gen.py がアイテムを作る。天蓋の武具・防具の材料）
export const MATERIALS = Object.freeze({
  han_crest: '反転の将印', kui_fang: '喰らいの大牙', void_core: '虚核', gokuen_ember: '獄炎の種火', star_fragment: '星のかけら',
  deep_crystal: '底界の結晶', pillar_seal: '天柱の封印片', castle_relic: '逆さ城の遺宝', calamity_heart: '災厄の心臓',
});
export const GROUP_MATERIAL = Object.freeze({
  han: 'han_crest', ura: 'void_core', kui: 'kui_fang', goku: 'gokuen_ember', hate: 'star_fragment', sky: 'star_fragment',
  deep: 'deep_crystal', pillar: 'pillar_seal', castle: 'castle_relic',
});

const C = (id, name, faction, rank, hab, role, body, look, [hp, atk, spd, sc], skills, passives, lore, o = {}) => Object.freeze({
  id, name, faction, rank, hab, role, body, look, hp, atk, spd, sc, skills: Object.freeze(skills), passives: Object.freeze(passives), lore,
  group: o.group ?? (faction === 'kui' ? 'kui' : 'han'), pal: o.pal, rage: Object.freeze(o.rage ?? []), poise: o.poise,
  spawn: o.spawn ?? !/^[pki]+$/.test(hab), say: o.say, glow: o.glow, quiet: !!o.quiet,
});
const H = 'han', K = 'kui';

export const CREATURES = Object.freeze([
  // ==== 反転軍：地上の兵（負けた未来から降りてきた軍勢） ====
  C('sakasa_ashigaru', '逆さ足軽', H, 'z', 'o', 'inf', 'slim', 'helm|spear|none|', [48, 6, 0.3, 1.0], ['thrust', 'slash', 'phalanx', 'blade_rain'], [], '槍を逆さに構える足軽。並ぶと槍の壁になる', { pal: 'ura_steel' }),
  C('ura_kenshi', '裏剣士', H, 'z', 'o', 'inf', 'knight', 'helm|sword|shield|', [60, 7, 0.3, 1.0], ['slash', 'combo3', 'shield_bash', 'blade_rain'], ['front_guard'], '盾を前に出して詰めてくる。背後を取れば脆い', { pal: 'ura_crimson' }),
  C('ura_yumishi', '裏弓師', H, 'z', 'o', 'archer', 'slim', 'hood|bow|none|', [40, 6, 0.3, 1.0], ['volley', 'snipe', 'retreat_shot', 'blade_rain'], [], '赤い光の線が見えたら横へ。狙い撃ちは盾でも重い', { pal: 'ura_leather' }),
  C('ura_jutsushi', '裏術師', H, 'z', 'o', 'caster', 'robe', 'hood|staff|book|', [44, 7, 0.27, 1.0], ['orb_bolt', 'curse_mark', 'blink_away', 'blade_rain'], [], '呪いの刻印は足元についてくる。止まる瞬間に離れろ', { pal: 'ura_violet' }),
  C('ura_yarikiba', '裏槍騎', H, 'e', 'o', 'inf', 'centaur', 'helm|lance|none|', [180, 11, 0.36, 1.0], ['charge', 'thrust', 'stomp', 'mirror_charge'], ['unstoppable'], '馬と一つになった騎兵。突進の線から外れれば止まれない', { pal: 'ura_steel' }),
  C('ura_onohei', '裏斧兵', H, 'z', 'o', 'inf', 'beast', 'horned|axe|none|', [70, 8, 0.31, 1.0], ['cleave', 'spin', 'leap', 'blade_rain'], [], '大薙ぎは大きく振りかぶる。振りかぶったら下がれ', { pal: 'ura_fur' }),
  C('ura_ootate', '大盾兵', H, 'z', 'o', 'siege', 'construct', 'helm|hammer|shield|', [90, 7, 0.24, 1.05], ['barrier', 'smash', 'shield_bash', 'blade_rain'], ['front_guard', 'armored'], '鉄壁を張ると傷が通りにくい。崩してから叩け', { pal: 'ura_iron' }),
  C('ura_kanpuhei', '寒風の兵', H, 'z', 'o', 'inf', 'slim', 'plume|spear|none|coat', [52, 6, 0.31, 1.0], ['thrust', 'ice_field', 'frost_breath', 'blade_rain'], ['frost_aura'], '凍て野を残して下がる。足を止められたら終わり', { pal: 'frost' }),
  C('ura_hibuse', '火伏せ崩れ', H, 'z', 'o', 'siege', 'dwarf', 'cap|axe|lantern|', [64, 7, 0.27, 1.0], ['flame_breath', 'fire_rain', 'slash', 'blade_rain'], ['fireproof'], '火を伏せる役目だった者。いまは火を撒く', { pal: 'ura_ember' }),
  C('ura_kurogane', '黒鉄兵', H, 'e', 'o', 'inf', 'knight', 'horned|greatsword|none|', [220, 12, 0.27, 1.1], ['overhead', 'cleave', 'slash', 'barrier', 'mirror_charge'], ['armored'], '黒鉄の鎧は崩れると割れる。崩しが先', { pal: 'ura_black' }),
  C('ura_shinobi', '裏忍', H, 'z', 'o', 'inf', 'slim', 'mask|cutlass|none|', [42, 7, 0.36, 0.95], ['blink_behind', 'combo3', 'stealth', 'blade_rain'], ['evasive'], '霧に消えて背後から来る。背中を壁につけよ', { pal: 'ura_shadow' }),
  C('ura_taiko', '陣太鼓', H, 'z', 'o', 'caster', 'dwarf', 'hat|club|none|', [66, 6, 0.25, 1.0], ['warcry', 'stomp', 'bell', 'blade_rain'], [], '太鼓の衝撃は輪になって広がる。輪の隙間を抜けよ', { pal: 'ura_crimson' }),
  C('ura_hatamochi', '旗持ち', H, 'z', 'o', 'caster', 'knight', 'plume|spear|none|cape', [70, 6, 0.28, 1.0], ['command', 'thrust', 'heal_allies', 'blade_rain'], [], '旗が立つと兵が強くなる。最初に倒せ', { pal: 'ura_gold' }),
  C('ura_houhei', '裏砲兵', H, 'z', 'o', 'archer', 'dwarf', 'tricorne|none|none|', [50, 7, 0.24, 1.0], ['artillery', 'throw_rock', 'blink_away', 'blade_rain'], [], '砲撃の円が四つ降る。円が赤く光ったら外へ', { pal: 'ura_leather' }),
  C('ura_kusarigama', '鎖鎌使い', H, 'z', 'o', 'inf', 'slim', 'hood|scythe|none|', [54, 7, 0.32, 1.0], ['grab', 'slash', 'gravity', 'blade_rain'], [], '鎖で足を絡め取る。重力の渦は外へ走れ', { pal: 'ura_shadow' }),
  C('ura_kensei', '裏剣聖', H, 'e', 'o', 'inf', 'slim', 'plume|sword|none|cape', [200, 13, 0.34, 1.05], ['iaido', 'combo3', 'counter', 'slash', 'mirror_charge'], ['evasive'], '構え返しの最中に斬ると返される。構えたら待て', { pal: 'ura_white' }),
  C('ura_majo', '反転の魔女', H, 'e', 'o', 'caster', 'robe', 'hat|staff|orb|orbit', [170, 12, 0.27, 1.0], ['meteor', 'cross', 'blink_away', 'orb_bolt', 'mirror_charge'], [], '十字の裁きは交わる所が最も危ない', { pal: 'ura_violet' }),
  C('ura_kishi', '裏騎士', H, 'e', 'o', 'inf', 'knight', 'helm|halberd|shield|cape', [240, 12, 0.29, 1.1], ['cleave', 'charge', 'shield_bash', 'phalanx', 'mirror_charge'], ['front_guard'], '密集の構えは正面からは通らない', { pal: 'ura_crimson' }),
  C('ura_juhei', '獣兵', H, 'e', 'o', 'beast', 'beast', 'mane|club|none|', [210, 12, 0.33, 1.1], ['leap', 'maul', 'warcry', 'smash', 'mirror_charge'], ['berserk'], '傷つくほど速くなる。早めに崩せ', { pal: 'ura_fur' }),
  C('ura_kikouhei', '裏機巧兵', H, 'e', 'o', 'siege', 'construct', 'rod|hammer|none|gears', [260, 11, 0.25, 1.1], ['spin', 'beam_line', 'nova', 'smash', 'mirror_charge'], ['armored', 'unstoppable'], '歯車が回り切ると爆光。背の歯車が光ったら離れよ', { pal: 'ura_bronze' }),
  C('ura_shisai', '裏司祭', H, 'e', 'o', 'caster', 'robe', 'mitre|scepter|book|', [160, 10, 0.26, 1.0], ['heal_allies', 'pillar', 'shield_allies', 'curse_mark', 'mirror_charge'], [], '仲間を癒やし守る。司祭から先に', { pal: 'ura_white' }),
  C('ura_ryuukihei', '竜騎兵', H, 'e', 'o', 'beast', 'quad', 'horned|none|none|wings', [260, 13, 0.34, 1.1], ['flame_breath', 'charge', 'tail_sweep', 'bite', 'mirror_charge'], ['fireproof'], '息を吐く前に首を引く。横へ回り込め', { pal: 'ura_ember' }),
  C('ura_sorahei', '空戦兵', H, 'z', 'os', 'sky', 'bird', 'plume|spear|none|', [44, 7, 0.4, 1.0], ['dive', 'feather', 'gust_shot', 'blade_rain'], ['flying'], '急降下の線は地面に出る', { pal: 'ura_crimson' }),
  C('ura_kagemusha', '影武者', H, 'e', 'o', 'inf', 'slim', 'skull|sword|none|cape', [180, 12, 0.33, 1.0], ['clone', 'blink_behind', 'slash', 'combo3', 'mirror_charge'], [], '分け身は一撃で消える。本物は傷を負っている', { pal: 'ura_shadow' }),

  // ==== 反転軍：将と災厄 ====
  C('hanten_shogun', '反転将軍', H, 'c', 'oi', 'inf', 'knight', 'crown|greatsword|shield|cape', [900, 17, 0.29, 1.4], ['cleave', 'charge', 'command', 'summon:sakasa_ashigaru', 'overhead'], ['front_guard', 'unstoppable'], '負けた未来で天下を取った将軍。体幹を削り切れば膝をつく', { pal: 'ura_gold', rage: ['earth_split', 'sky_piercer'], say: '「この世界もまた、裏返る」' }),
  C('gyakuten_kenki', '逆天の剣鬼', H, 'c', 'oi', 'inf', 'beast', 'horned|greatsword|none|cape', [820, 19, 0.35, 1.35], ['combo3', 'iaido', 'spin', 'counter', 'twin_dance'], ['berserk', 'evasive'], '斬った数を角に刻む剣の鬼', { pal: 'ura_black', rage: ['earth_split', 'sky_piercer'], say: '「斬らせろ」' }),
  C('tenkyou_madoushi', '天鏡の魔導師', H, 'c', 'oi', 'caster', 'robe', 'crystal|staff|orb|orbit', [760, 16, 0.27, 1.35], ['beam_sweep', 'cross', 'clone', 'nova', 'blink_away'], ['reflect'], '空を映す鏡で術を返す。薙ぎ光線は向きが変わる', { pal: 'ura_violet', rage: ['star_rain', 'sky_piercer'], say: '「鏡の向こうへようこそ」' }),
  C('rakuyou_gunshi', '落陽の軍師', H, 'c', 'oi', 'caster', 'robe', 'tricorne|scepter|book|coat', [700, 15, 0.27, 1.3], ['artillery', 'command', 'summon:ura_yumishi', 'stealth', 'rain'], [], '戦場を盤のように眺める軍師。弓兵を呼び、砲撃で詰める', { pal: 'ura_leather', rage: ['meteor', 'sky_piercer'], say: '「詰みだ」' }),
  C('hagane_kyojin', '鋼の巨人', H, 'c', 'oi', 'siege', 'giant', 'helm|hammer|none|', [1300, 20, 0.22, 1.25], ['crush', 'stomp', 'quake', 'throw_rock', 'smash'], ['armored', 'unstoppable'], '城門を砕くために作られた巨人。足元は死角だが踏まれる', { pal: 'ura_iron', rage: ['earth_split', 'sky_piercer'], say: '（鋼のきしむ音）' }),
  C('tenba_taishou', '天馬の大将', H, 'c', 'oi', 'inf', 'centaur', 'crown|lance|shield|cape', [980, 18, 0.38, 1.3], ['charge', 'thrust', 'stomp', 'warcry', 'iaido'], ['unstoppable', 'front_guard'], '空を駆ける馬の大将。突進は三度続けて来る', { pal: 'ura_white', rage: ['dive', 'sky_piercer'], say: '「我が蹄の下に伏せ」' }),
  C('ura_tenshou', '裏天将', H, 'd', 'oi', 'inf', 'knight', 'halo|greatsword|shield|wings4', [3200, 24, 0.3, 1.6], ['cleave', 'judgement', 'dive', 'nova', 'summon:ura_kishi', 'combo3'], ['unstoppable', 'armored', 'flying'], '反転軍の総大将。天の裁きは逃げ場が十字にしかない', { pal: 'ura_gold', rage: ['star_rain', 'earth_split', 'sky_piercer'], say: '「表の者よ、裁きの時だ」' }),
  C('kuro_tenshi', '黒天使', H, 'd', 'oe', 'caster', 'slim', 'halo|scythe|none|glowwing,wings', [2600, 23, 0.34, 1.5], ['beam_sweep', 'curse_mark', 'blink_behind', 'twin_dance', 'void_orb'], ['flying', 'lifesteal'], '翼を黒く染めた天の使い。斬るたびに命を吸う', { pal: 'ura_shadow', rage: ['judgement', 'sky_piercer'], say: '「あなたの未来は、もう刈り取った」' }),

  // ==== 天喰いの眷属：地上 ====
  C('kurai_ookami', '喰らい狼', K, 'z', 'o', 'beast', 'quad', 'mane|none|none|tail', [50, 7, 0.4, 0.75], ['pounce', 'bite', 'howl', 'fang_tempest'], ['pack'], '群れで来る。遠吠えが聞こえたら囲まれる前に', { pal: 'kui_ash' }),
  C('kurai_gumo', '喰らい蜘蛛', K, 'z', 'od', 'beast', 'spider', 'none|none|none|', [46, 6, 0.36, 0.8], ['web', 'pounce', 'spit', 'fang_tempest'], [], '網に入ると動けない。網の円を踏むな', { pal: 'kui_chitin' }),
  C('kurai_hebi', '喰らい蛇', K, 'z', 'o', 'beast', 'serpent', 'none|none|none|', [52, 7, 0.32, 0.9], ['thrust', 'grab', 'acid_pool', 'fang_tempest'], [], '鎌首をもたげたら突いてくる', { pal: 'kui_moss' }),
  C('hai_garasu', '灰鴉', K, 'z', 'os', 'sky', 'bird', 'mask|none|none|', [36, 6, 0.42, 0.8], ['dive', 'feather', 'pounce', 'fang_tempest'], ['flying'], '灰の空を群れで飛ぶ鴉', { pal: 'kui_ash' }),
  C('kurai_kamakiri', '喰らい蟷螂', K, 'z', 'o', 'beast', 'mantis', 'none|none|none|', [58, 8, 0.34, 1.0], ['combo3', 'pounce', 'slash', 'fang_tempest'], ['evasive'], '両手の鎌で三度刻む', { pal: 'kui_moss' }),
  C('nenjuu', '粘獣', K, 'z', 'od', 'minion', 'blob', 'none|none|none|', [60, 6, 0.26, 0.9], ['leap', 'acid_pool', 'stomp', 'fang_tempest'], ['split'], '叩くと分かれる。酸の沼に注意', { pal: 'kui_slime' }),
  C('kurai_manako', '喰らいの眼', K, 'z', 'od', 'caster', 'floater', 'none|none|none|tentacles', [44, 7, 0.3, 0.9], ['beam_line', 'gravity', 'blink_away', 'fang_tempest'], ['flying'], '一つ目の浮かぶ肉。光線は溜めが長い', { pal: 'kui_flesh' }),
  C('kurai_kabuto', '喰らい甲虫', K, 'e', 'o', 'beast', 'quad', 'horned|none|none|crystals', [230, 11, 0.3, 1.0], ['charge', 'uppercut', 'barrier', 'stomp', 'ember_crown'], ['armored', 'unstoppable'], '角で打ち上げてから突っ込んでくる', { pal: 'kui_chitin' }),
  C('kurai_mukade', '喰らい百足', K, 'e', 'od', 'beast', 'serpent', 'horned|none|none|crystals', [200, 11, 0.36, 1.2], ['burrow', 'thrust', 'poison_breath', 'tail_sweep', 'ember_crown'], ['burrower'], '地に潜って足元から出る。足元の円に注意', { pal: 'kui_ember' }),
  C('gan_kui', '岩喰い', K, 'e', 'od', 'siege', 'giant', 'none|club|none|crystals', [320, 13, 0.22, 0.85], ['smash', 'throw_rock', 'quake', 'barrier', 'ember_crown'], ['armored'], '岩を喰って岩になった獣', { pal: 'kui_stone' }),
  C('kurai_tokage', '喰らい蜥蜴', K, 'z', 'o', 'beast', 'quad', 'skull|none|none|tail', [62, 7, 0.33, 0.85], ['tail_sweep', 'spit', 'burrow', 'fang_tempest'], [], '尾払いは真後ろまで届く', { pal: 'kui_moss' }),
  C('kurai_oogumo', '喰らい大蜘蛛', K, 'e', 'od', 'beast', 'spider', 'crystal|none|none|crystals', [260, 12, 0.34, 1.4], ['web', 'summon:kurai_gumo', 'leap', 'poison_breath', 'ember_crown'], [], '子を呼び、網で囲む', { pal: 'kui_chitin' }),
  C('kurai_shishi', '喰らい獅子', K, 'e', 'o', 'beast', 'quad', 'mane|none|none|wings', [250, 13, 0.37, 1.15], ['warcry', 'pounce', 'maul', 'stomp', 'ember_crown'], ['berserk'], '吼えると周りの眷属が奮い立つ', { pal: 'kui_flesh' }),
  C('kurai_hebiou', '喰らいの蛇王', K, 'c', 'oi', 'caster', 'naga', 'crown|scepter|orb|', [860, 16, 0.3, 1.35], ['poison_breath', 'grab', 'summon:kurai_hebi', 'gravity', 'acid_pool'], ['regen'], '下半身が蛇の王。毒の息は首を振って広がる', { pal: 'kui_moss', rage: ['curse_mark', 'gravity_crush'], say: '（舌を鳴らす音）' }),
  C('yamata_ko', '八岐の幼体', K, 'c', 'oi', 'beast', 'serpent', 'horned|none|none|crystals,fins', [1100, 18, 0.3, 1.8], ['flame_breath', 'poison_breath', 'maul', 'regrow', 'tail_sweep'], ['regen', 'unstoppable'], '首を増やしながら育つ大蛇の子', { pal: 'kui_ember', rage: ['meteor', 'gravity_crush'], say: '（八つの首が鳴く）' }),
  C('kame_no_ko', '大亀の子', K, 'e', 'o', 'beast', 'quad', 'helm|none|none|crystals', [300, 11, 0.22, 1.1], ['stomp', 'barrier', 'quake', 'bite', 'ember_crown'], ['armored'], '地鳴りの大亀の子。甲羅は崩れるまで固い', { pal: 'kui_stone' }),
  C('houten_hina', '崩天の雛', K, 'e', 'os', 'sky', 'bird', 'horned|none|none|', [190, 12, 0.4, 1.1], ['dive', 'meteor', 'gust_shot', 'fire_volley', 'ember_crown'], ['flying', 'fireproof'], '崩天竜の雛。小さな隕石を呼ぶ', { pal: 'kui_ember' }),
  C('hai_kooni', '灰の子鬼', K, 'z', 'o', 'minion', 'dwarf', 'horned|club|none|', [44, 7, 0.32, 0.9], ['smash', 'steam', 'leap', 'fang_tempest'], ['explode', 'fireproof'], '倒れると爆ぜる。とどめは離れて', { pal: 'kui_ash' }),
  C('uzu_chigyo', '渦の稚魚', K, 'z', 'o', 'beast', 'serpent', 'none|none|none|fins', [48, 6, 0.36, 0.8], ['water_jet', 'tornado', 'bite', 'fang_tempest'], [], '渦の王の稚魚。水の槍で押し流す', { pal: 'kui_sea' }),
  C('uro_kakera', '虚の欠片', K, 'z', 'od', 'caster', 'floater', 'none|none|none|orbit', [40, 7, 0.32, 0.8], ['void_orb', 'blink_behind', 'orb_bolt', 'fang_tempest'], ['flying'], '虚からこぼれた欠片。周りを消しながら漂う', { pal: 'kui_void' }),
  C('kurai_haha', '喰らいの母', K, 'd', 'oi', 'minion', 'blob', 'crown|none|none|tentacles,crystals', [3400, 22, 0.22, 2.4], ['leap', 'acid_pool', 'summon:nenjuu', 'gravity', 'fire_rain', 'stomp'], ['split', 'regen', 'unstoppable'], '眷属を生み続ける母。跳んで潰しにくる', { pal: 'kui_slime', rage: ['quake', 'void_orb', 'gravity_crush'], say: '（ぶくぶくと膨らむ音）' }),
  C('oonamazu', '大鯰', K, 'd', 'oi', 'beast', 'serpent', 'mane|none|none|fins,crystals', [3800, 24, 0.26, 2.6], ['quake', 'water_jet', 'burrow', 'tail_sweep', 'bell'], ['burrower', 'unstoppable', 'armored'], '地の底で身じろぎするたび地震が起きる大鯰', { pal: 'kui_sea', rage: ['earth_split', 'tornado', 'gravity_crush'], say: '（大地が揺れる）' }),

  // ==== 獄（ネザー） ====
  C('gokuen_oni', '獄炎鬼', H, 'e', 'n', 'siege', 'giant', 'horned|club|none|', [300, 14, 0.25, 0.9], ['smash', 'flame_ring', 'charge', 'stomp', 'hell_gate'], ['fireproof', 'fire_aura'], '金棒に炎をまとった鬼', { group: 'goku', pal: 'n_fire' }),
  C('kaen_yumi', '火焔弓', H, 'z', 'n', 'archer', 'slim', 'hood|bow|none|', [46, 7, 0.3, 1.0], ['fire_volley', 'fire_rain', 'retreat_shot', 'ember_crown'], ['fireproof'], '燃える矢を雨のように降らせる', { group: 'goku', pal: 'n_fire' }),
  C('youkou_gumo', '溶鉱蜘蛛', K, 'z', 'n', 'beast', 'spider', 'skull|none|none|', [52, 7, 0.34, 0.9], ['web', 'flame_breath', 'pounce', 'ember_crown'], ['fireproof'], '溶けた鉄の糸を吐く蜘蛛', { group: 'goku', pal: 'n_obsidian' }),
  C('hinezumi', '火鼠', K, 'z', 'n', 'beast', 'quad', 'none|none|none|tail', [36, 6, 0.42, 0.6], ['charge', 'bite', 'flame_ring', 'ember_crown'], ['fireproof', 'fire_aura', 'pack'], '火をまとって走り回る鼠', { group: 'goku', pal: 'n_fire' }),
  C('shakunetsu_kikou', '灼熱機巧', H, 'e', 'n', 'siege', 'construct', 'clock|hammer|none|gears', [280, 13, 0.24, 1.05], ['steam', 'nova', 'smash', 'spin', 'hell_gate'], ['fireproof', 'armored'], '炉の熱で動く機巧。熱が溜まると爆ぜる', { group: 'goku', pal: 'n_gold' }),
  C('kokuen_ryuu', '黒煙竜', K, 'c', 'n', 'beast', 'quad', 'skull|none|none|wings,crystals', [1000, 18, 0.32, 1.5], ['flame_breath', 'tornado', 'meteor', 'tail_sweep', 'charge'], ['fireproof', 'flying'], '黒い煙を吐く竜。羽ばたきで竜巻を起こす', { group: 'goku', pal: 'n_obsidian', rage: ['fire_rain', 'hell_gate'], say: '（煙の咆哮）' }),
  C('enma_no_kan', '閻魔の官', H, 'c', 'n', 'caster', 'robe', 'nemes|scepter|book|coat', [880, 16, 0.26, 1.35], ['judgement', 'grab', 'summon:gokuen_oni', 'curse_mark', 'flame_ring'], ['fireproof'], '罪を読み上げる地獄の役人。裁きは十字に下る', { group: 'goku', pal: 'n_gold', rage: ['fire_rain', 'hell_gate'], say: '「罪状を読み上げる」' }),
  C('gokusotsu_ou', '獄卒の頭', H, 'e', 'n', 'inf', 'beast', 'horned|club|none|beard', [260, 13, 0.3, 1.1], ['overhead', 'stomp', 'warcry', 'grab', 'hell_gate'], ['fireproof', 'unstoppable'], '鉄の金棒で打ち据える獄卒の頭', { group: 'goku', pal: 'n_obsidian' }),

  // ==== 果て（エンド） ====
  C('hate_kishi', '果ての騎士', H, 'e', 'e', 'inf', 'knight', 'halo|sword|shield|', [240, 13, 0.3, 1.05], ['slash', 'blink_behind', 'cleave', 'shield_bash', 'storm_call'], ['front_guard'], '天の果ての守り手。背後へ跳んでくる', { group: 'hate', pal: 'e_pale' }),
  C('kuu_no_me', '空の眼', K, 'z', 'e', 'caster', 'floater', 'halo|none|none|orbit', [48, 7, 0.3, 1.0], ['beam_line', 'gravity', 'blink_away', 'blood_wave'], ['flying'], '空に開いた眼。見られると体が浮く', { group: 'hate', pal: 'e_void' }),
  C('hoshi_kui', '星喰い', K, 'e', 'e', 'beast', 'serpent', 'crystal|none|none|fins', [260, 13, 0.36, 1.3], ['thrust', 'star_rain', 'grab', 'tail_sweep', 'storm_call'], ['flying'], '星を飲みこむ蛇。星降りの円は七つ', { group: 'hate', pal: 'e_void' }),
  C('hate_tenshi', '果ての天使', H, 'e', 'e', 'sky', 'slim', 'halo|spear|none|wings,glowwing', [210, 12, 0.34, 1.05], ['dive', 'pillar', 'heal_allies', 'thrust', 'storm_call'], ['flying'], '光柱を立て、仲間を癒やす', { group: 'hate', pal: 'e_pale' }),
  C('tenkuu_kyoshin', '天空の巨神', H, 'c', 'e', 'siege', 'giant', 'halo|staff|orb|orbit', [1250, 19, 0.24, 1.35], ['star_rain', 'gravity', 'quake', 'nova', 'crush'], ['unstoppable', 'flying'], '果ての空を支えていた巨神', { group: 'hate', pal: 'e_pale', rage: ['judgement', 'sky_piercer'], say: '「天は、落ちる」' }),
  C('hate_no_ryuu', '果ての竜', K, 'd', 'e', 'beast', 'quad', 'horned|none|none|wings,crystals,tail', [4000, 25, 0.34, 2.2], ['flame_breath', 'dive', 'void_orb', 'star_rain', 'tail_sweep', 'tornado'], ['flying', 'unstoppable'], '番竜の影から生まれた果ての竜', { group: 'hate', pal: 'e_void', rage: ['meteor', 'judgement', 'sky_piercer'], say: '（空間が裂ける咆哮）' }),

  // ==== 底界（地の底） ====
  C('sokai_mogura', '底界土竜', K, 'z', 'd', 'beast', 'quad', 'none|none|none|crystals', [54, 7, 0.3, 0.8], ['burrow', 'maul', 'stomp', 'frost_prison'], ['burrower'], '足元の土が盛り上がったら離れよ', { group: 'deep', pal: 'd_earth' }),
  C('sokai_kouzan', '鉱山の亡者', H, 'z', 'd', 'inf', 'dwarf', 'cap|pick|lantern|beard', [56, 7, 0.28, 1.0], ['combo3', 'artillery', 'steam', 'frost_prison'], [], '落盤（砲撃）を呼ぶ亡者', { group: 'deep', pal: 'd_earth' }),
  C('kesshou_hei', '結晶兵', H, 'e', 'd', 'inf', 'construct', 'crystal|spear|none|crystals', [240, 12, 0.27, 1.05], ['earth_split', 'beam_line', 'barrier', 'thrust', 'frost_prison'], ['armored', 'reflect'], '結晶の体は飛び道具を返す', { group: 'deep', pal: 'd_crystal' }),
  C('sokai_shokushu', '底界の触手', K, 'z', 'd', 'caster', 'floater', 'crystal|none|none|tentacles', [46, 7, 0.28, 0.9], ['grab', 'acid_pool', 'orb_bolt', 'frost_prison'], ['flying'], '暗闇から伸びる触手の塊', { group: 'deep', pal: 'd_crystal' }),
  C('teikai_kyojuu', '底界の巨獣', K, 'd', 'di', 'beast', 'quad', 'antlers|none|none|crystals,tail', [3600, 24, 0.3, 2.3], ['quake', 'charge', 'meteor', 'stomp', 'burrow', 'warcry'], ['armored', 'unstoppable', 'burrower'], '地の底を掘り進む巨獣。結晶の角が光ると地震', { group: 'deep', pal: 'd_crystal', rage: ['earth_split', 'star_rain', 'gravity_crush'], say: '（地の底からの咆哮）' }),
  C('kurayami_kishi', '暗闇の騎士', H, 'e', 'd', 'inf', 'knight', 'skull|axe|lantern|', [230, 13, 0.29, 1.05], ['cleave', 'stealth', 'blink_behind', 'overhead', 'frost_prison'], ['void_aura'], '灯りを消して近づく騎士', { group: 'deep', pal: 'ura_black' }),

  // ==== 空（高い空・落ちてきた島） ====
  C('kumo_tengu', '雲天狗', H, 'e', 's', 'sky', 'bird', 'mask|staff|none|', [190, 12, 0.42, 1.05], ['tornado', 'dive', 'wind_cutter', 'feather', 'storm_call'], ['flying', 'evasive'], '雲の上の天狗。風の刃は三方へ飛ぶ', { group: 'sky', pal: 's_cloud' }),
  C('raijin_hei', '雷神兵', H, 'e', 'so', 'caster', 'dwarf', 'horned|hammer|none|orbit', [230, 13, 0.28, 1.05], ['lightning', 'chain_lightning', 'smash', 'warcry', 'storm_call'], [], '太鼓を背負った雷の兵', { group: 'sky', pal: 's_storm' }),
  C('fuujin_hei', '風神兵', H, 'e', 'so', 'caster', 'slim', 'hood|staff|none|cape', [200, 12, 0.32, 1.0], ['wind_cutter', 'tornado', 'gust_shot', 'blink_away', 'storm_call'], ['evasive'], '袋の風で吹き飛ばす兵', { group: 'sky', pal: 's_cloud' }),
  C('sora_kurage', '空海月', K, 'z', 's', 'caster', 'floater', 'cap|none|none|tentacles', [40, 6, 0.26, 1.0], ['lightning', 'grab', 'blink_away', 'blade_rain'], ['flying'], '雷をためて漂う海月', { group: 'sky', pal: 's_storm' }),
  C('raichou', '雷鳥', K, 'e', 's', 'sky', 'bird', 'crystal|none|none|', [180, 12, 0.44, 1.15], ['dive', 'chain_lightning', 'gust_shot', 'storm_call'], ['flying'], '翼に雷を帯びた鳥', { group: 'sky', pal: 's_storm' }),

  // ==== 天柱（柱の中だけ） ====
  C('hashira_mori', '柱守り', H, 'e', 'p', 'inf', 'construct', 'rod|halberd|none|', [260, 13, 0.27, 1.1], ['spin', 'beam_line', 'phalanx', 'thrust', 'frost_prison'], ['armored'], '天柱の階を守る機巧の兵', { group: 'pillar', pal: 'p_black' }),
  C('hashira_kanshu', '柱の看守', H, 'e', 'p', 'inf', 'knight', 'helm|club|lantern|', [250, 13, 0.27, 1.05], ['grab', 'smash', 'nova', 'shield_bash', 'frost_prison'], [], '捕らえた表の者を柱に閉じ込める看守', { group: 'pillar', pal: 'p_rune' }),
  C('hashira_onmyouji', '柱の陰陽師', H, 'e', 'p', 'caster', 'robe', 'hat|scepter|orb|', [200, 12, 0.26, 1.0], ['pillar', 'curse_mark', 'summon:uro_kakera', 'cross', 'frost_prison'], [], '柱に結界を張る術者', { group: 'pillar', pal: 'p_rune' }),
  C('hashira_kenrei', '柱の剣霊', H, 'z', 'p', 'inf', 'slim', 'skull|sword|none|blades', [60, 8, 0.36, 1.0], ['twin_dance', 'iaido', 'blink_behind', 'blade_rain'], ['flying', 'evasive'], '柱に封じられた剣が霊になったもの', { group: 'pillar', pal: 'p_black' }),
  C('hashira_mon', '柱の門番', H, 'c', 'p', 'siege', 'giant', 'mask|halberd|shield|', [1200, 18, 0.24, 1.2], ['cleave', 'phalanx', 'stomp', 'shield_bash', 'summon:hashira_mori'], ['front_guard', 'unstoppable'], '天柱の中ほどの門を守る巨人', { group: 'pillar', pal: 'p_black', rage: ['quake', 'sky_piercer'], say: '「ここより上へは通さぬ」' }),
  C('tenchuu_ou', '天柱の王', H, 'd', 'p', 'caster', 'giant', 'crown|greatsword|orb|wings4,orbit', [3500, 24, 0.26, 1.6], ['judgement', 'beam_sweep', 'crush', 'summon:hashira_kenrei', 'bell', 'nova'], ['unstoppable', 'armored'], '天柱の頂に座す王。柱の核を守っている', { group: 'pillar', pal: 'p_rune', rage: ['star_rain', 'earth_split', 'sky_piercer'], say: '「柱は空を裏返すための釘だ」' }),

  // ==== 逆さ城（城の中だけ） ====
  C('gyakujou_monban', '逆さ城の門番', H, 'c', 'k', 'siege', 'giant', 'horned|halberd|shield|cape', [1500, 20, 0.24, 1.3], ['crush', 'cleave', 'barrier', 'summon:konoe_tenpei', 'stomp'], ['front_guard', 'unstoppable', 'armored'], '天鎖の橋の先、逆さの門を守る', { group: 'castle', pal: 'k_royal', rage: ['quake', 'hell_gate'], say: '「門は開かぬ」' }),
  C('shourou_no_nushi', '鐘楼の主', H, 'c', 'k', 'caster', 'robe', 'clock|hammer|none|gears', [1300, 19, 0.25, 1.3], ['bell', 'ice_field', 'summon:hashira_kenrei', 'nova', 'gravity'], ['reflect'], '逆さの鐘を鳴らす主。鐘の輪は四重に広がる', { group: 'castle', pal: 'k_white', rage: ['judgement', 'hell_gate'], say: '（逆さの鐘が鳴る）' }),
  C('kairou_souken', '回廊の双剣士', H, 'c', 'k', 'inf', 'slim', 'mask|cutlass|none|cape,blades', [1200, 21, 0.38, 1.25], ['twin_dance', 'blink_behind', 'iaido', 'counter', 'clone'], ['evasive', 'berserk'], '回廊を舞うように斬る双剣士', { group: 'castle', pal: 'k_royal', rage: ['cross', 'hell_gate'], say: '「舞え」' }),
  C('konoe_tenpei', '近衛天兵', H, 'e', 'k', 'inf', 'knight', 'plume|halberd|shield|cape', [260, 14, 0.29, 1.1], ['phalanx', 'thrust', 'charge', 'cleave', 'void_rift'], ['front_guard'], '裏天王の近衛。槍の壁を作る', { group: 'castle', pal: 'k_white' }),
  C('sakasa_kouhi', '逆さ皇妃', H, 'd', 'k', 'caster', 'robe', 'crown|scepter|orb|wings,glowwing,orbit', [3600, 24, 0.27, 1.55], ['clone', 'beam_sweep', 'nova', 'gravity', 'star_rain', 'blink_away'], ['reflect', 'flying'], '裏天王の妃。玉座の前の広間で待つ', { group: 'castle', pal: 'k_royal', rage: ['judgement', 'void_orb', 'hell_gate'], say: '「陛下の御前を汚すな」' }),
  C('gyakujou_shisho', '逆さ城の司書', H, 'e', 'k', 'caster', 'robe', 'mitre|staff|book|coat', [220, 13, 0.26, 1.05], ['cross', 'orb_bolt', 'curse_mark', 'shield_allies', 'void_rift'], [], '負けた未来の記録を守る司書', { group: 'castle', pal: 'k_white' }),

  // ==== 裏界（どこにでも漂う） ====
  C('kiri_bito', '霧人', H, 'z', 'o', 'inf', 'slim', 'hood|cutlass|none|coat', [50, 7, 0.34, 1.0], ['stealth', 'slash', 'blink_behind', 'blood_wave'], ['evasive'], '霧の中から斬りつける', { group: 'ura', pal: 'ura_mist' }),
  C('kagami_bito', '鏡人', H, 'e', 'o', 'caster', 'slim', 'mask|none|orb|crystals', [180, 12, 0.3, 1.0], ['clone', 'beam_line', 'frost_volley', 'blink_away', 'mirror_charge'], ['reflect'], '鏡のかけらでできた人。分け身を出す', { group: 'ura', pal: 'ura_mirror' }),
  C('kusabi_kui', '楔喰い', K, 'e', 'o', 'siege', 'quad', 'antlers|none|none|', [280, 12, 0.32, 1.15], ['charge', 'bite', 'quake', 'barrier', 'ember_crown'], ['unstoppable'], '楔をかじりに来る獣。楔のそばでは真っ先に倒せ', { group: 'kui', pal: 'kui_flesh' }),
  C('sakasa_kodama', '逆さ木霊', K, 'z', 'o', 'caster', 'construct', 'antlers|none|none|', [50, 6, 0.26, 0.9], ['web', 'pillar', 'regrow', 'fang_tempest'], ['regen'], '逆さに生えた木の精', { group: 'kui', pal: 'kui_wood' }),
  C('ura_kodama_ou', '逆さ木霊の王', K, 'c', 'oi', 'caster', 'giant', 'antlers|staff|none|crystals', [1050, 17, 0.22, 1.25], ['pillar', 'web', 'summon:sakasa_kodama', 'regrow', 'quake'], ['regen', 'armored'], '森ごと逆さにする木霊の王', { group: 'kui', pal: 'kui_wood', rage: ['earth_split', 'gravity_crush'], say: '（枝のざわめき）' }),
  C('ura_ningyou', '裏人形', H, 'z', 'o', 'inf', 'construct', 'mask|sword|none|', [44, 7, 0.32, 0.85], ['combo3', 'leap', 'spin', 'blood_wave'], ['explode'], '糸の切れた人形。倒れると爆ぜる', { group: 'ura', pal: 'ura_mirror' }),
  C('ura_kugutsushi', '傀儡師', H, 'c', 'oi', 'caster', 'robe', 'mask|scepter|book|cape', [800, 16, 0.27, 1.3], ['summon:ura_ningyou', 'grab', 'clone', 'curse_mark', 'stealth'], ['evasive'], '人形を操る。本体は人形の陰に隠れる', { group: 'ura', pal: 'ura_violet', rage: ['star_rain', 'void_rift'], say: '「踊れ、踊れ」' }),
  C('hone_musha', '骨武者', H, 'z', 'o', 'inf', 'knight', 'skull|sword|shield|', [56, 7, 0.29, 1.0], ['slash', 'shield_bash', 'combo3', 'blood_wave'], ['front_guard'], '裏の戦場で果てた武者の骨', { group: 'ura', pal: 'ura_bone' }),
  C('gashadokuro', 'がしゃどくろ', H, 'c', 'oi', 'siege', 'giant', 'skull|none|none|', [1300, 20, 0.22, 1.5], ['crush', 'grab', 'summon:hone_musha', 'stomp', 'curse_mark'], ['unstoppable', 'void_aura'], '無数の骨が集まった巨大な髑髏', { group: 'ura', pal: 'ura_bone', rage: ['quake', 'void_rift'], say: '（骨の鳴る音）' }),
  C('ura_ikusabune', '裏の戦舟乗り', H, 'z', 'o', 'inf', 'dwarf', 'tricorne|cutlass|none|', [52, 7, 0.3, 1.0], ['slash', 'throw_rock', 'combo3', 'blood_wave'], [], '空を渡る戦舟から飛び降りてくる', { group: 'ura', pal: 'ura_leather' }),
  C('sakasa_miko', '逆さ巫女', H, 'e', 'o', 'caster', 'robe', 'halo|staff|lantern|', [190, 12, 0.27, 1.0], ['pillar', 'heal_allies', 'flame_ring', 'blink_away', 'mirror_charge'], [], '逆さの神楽を舞う巫女', { group: 'ura', pal: 'ura_white' }),
  C('nue', '鵺', K, 'e', 'o', 'beast', 'quad', 'mask|none|none|tail,wings', [260, 13, 0.36, 1.1], ['pounce', 'lightning', 'tail_sweep', 'stealth', 'ember_crown'], ['evasive'], '猿の顔、虎の体、蛇の尾。夜の雷とともに来る', { group: 'kui', pal: 'kui_flesh' }),
  C('tsuchigumo', '土蜘蛛', K, 'c', 'od', 'beast', 'spider', 'horned|none|none|crystals', [1150, 18, 0.32, 1.9], ['web', 'leap', 'summon:kurai_gumo', 'poison_breath', 'quake'], ['armored'], '古い土の底に棲む大蜘蛛の主', { group: 'kui', pal: 'd_earth', rage: ['acid_pool', 'gravity_crush'], say: '（八本の脚が地を打つ）' }),
  C('kurai_kamakiri_ou', '喰らい蟷螂の王', K, 'c', 'oi', 'beast', 'mantis', 'crown|none|none|wings', [950, 20, 0.36, 1.5], ['twin_dance', 'iaido', 'pounce', 'counter', 'wind_cutter'], ['evasive', 'berserk'], '鎌で風を斬る蟷螂の王', { group: 'kui', pal: 'kui_chitin', rage: ['cross', 'gravity_crush'], say: '（鎌を擦る音）' }),
  C('ura_daisou', '裏の大僧正', H, 'c', 'oi', 'caster', 'robe', 'mitre|staff|book|orbit', [820, 16, 0.25, 1.3], ['heal_allies', 'judgement', 'shield_allies', 'summon:ura_shisai', 'bell'], [], '裏の教えを説く大僧正。癒やしの祈りを止めよ', { group: 'ura', pal: 'ura_white', rage: ['star_rain', 'void_rift'], say: '「裏こそ、まことの表」' }),
  C('kurai_hachi', '喰らい蜂', K, 'z', 'os', 'sky', 'bird', 'none|none|none|wings4', [34, 6, 0.44, 0.65], ['dive', 'spit', 'pounce', 'fang_tempest'], ['flying', 'pack'], '群れで刺しにくる蜂', { group: 'kui', pal: 'kui_ember' }),
  C('kurai_joou', '喰らい蜂の女王', K, 'c', 'oi', 'sky', 'bird', 'crown|none|none|wings4,crystals', [880, 17, 0.38, 1.4], ['summon:kurai_hachi', 'dive', 'poison_breath', 'spit', 'tornado'], ['flying'], '巣ごと空を飛ぶ蜂の女王', { group: 'kui', pal: 'kui_ember', rage: ['acid_pool', 'gravity_crush'], say: '（羽音が大きくなる）' }),
  C('ura_kyuudou', '裏の弓聖', H, 'e', 'o', 'archer', 'slim', 'plume|bow|none|cape', [180, 13, 0.32, 1.0], ['snipe', 'rain', 'volley', 'retreat_shot', 'mirror_charge'], ['evasive'], '雨のように矢を降らせる弓の聖', { group: 'han', pal: 'ura_white' }),
  C('ura_kouhei', '裏工兵', H, 'z', 'o', 'siege', 'dwarf', 'cap|pick|none|', [58, 7, 0.27, 1.0], ['smash', 'artillery', 'barrier', 'blade_rain'], [], '天柱を建てる工兵。爆薬を投げる', { group: 'han', pal: 'ura_bronze' }),
  C('sakasa_inu', '逆さ犬', K, 'z', 'o', 'beast', 'quad', 'skull|none|none|', [40, 6, 0.42, 0.65], ['pounce', 'bite', 'howl', 'fang_tempest'], ['pack'], '裏返った野犬の群れ', { group: 'kui', pal: 'kui_ash' }),
  C('ura_youjutsu', '裏の妖術師', H, 'z', 'o', 'caster', 'robe', 'mask|staff|lantern|', [46, 7, 0.27, 1.0], ['flame_ring', 'orb_bolt', 'blink_away', 'blood_wave'], [], '灯籠の火で術を練る', { group: 'ura', pal: 'ura_ember' }),
  C('ura_ookami_kishi', '狼騎士', H, 'e', 'o', 'beast', 'centaur', 'mane|axe|shield|', [250, 13, 0.37, 1.1], ['charge', 'cleave', 'howl', 'pounce', 'mirror_charge'], ['pack'], '狼と一つになった騎士', { group: 'han', pal: 'ura_fur' }),
  C('tenkuu_kujira_ko', '空鯨の子', K, 'e', 's', 'sky', 'floater', 'mane|none|none|fins', [300, 11, 0.24, 1.6], ['water_jet', 'bell', 'stomp', 'storm_call'], ['flying', 'unstoppable'], '空を泳ぐ鯨の子。鳴き声が衝撃波になる', { group: 'sky', pal: 's_cloud' }),
  C('ura_kesshou_ou', '結晶の王', H, 'c', 'di', 'caster', 'construct', 'crown|spear|orb|crystals,orbit', [1150, 18, 0.25, 1.35], ['earth_split', 'beam_sweep', 'barrier', 'summon:kesshou_hei', 'star_rain'], ['armored', 'reflect'], '底界の結晶を束ねる王', { group: 'deep', pal: 'd_crystal', rage: ['judgement', 'gravity_crush'], say: '（結晶が鳴る）' }),
  C('gokuen_ou', '獄炎王', H, 'd', 'n', 'siege', 'giant', 'crown|greatsword|none|wings,crystals', [3800, 25, 0.25, 1.7], ['flame_ring', 'meteor', 'crush', 'flame_breath', 'summon:gokuen_oni', 'earth_split'], ['fireproof', 'fire_aura', 'unstoppable'], '楔炉の火を盗んだ獄の王', { group: 'goku', pal: 'n_fire', rage: ['fire_rain', 'quake', 'hell_gate'], say: '「燃えろ、表も裏も」' }),
  C('ura_seijo', '裏の聖女', H, 'e', 'o', 'caster', 'slim', 'halo|scepter|book|', [170, 11, 0.29, 1.0], ['heal_allies', 'shield_allies', 'pillar', 'nova', 'mirror_charge'], [], '敵の傷を癒やし続ける。癒やしの祈りの最中に崩せ', { group: 'ura', pal: 'ura_mist' }),
  C('ura_ninja_kashira', '裏忍の頭', H, 'c', 'oi', 'inf', 'slim', 'mask|cutlass|none|coat,blades', [780, 19, 0.38, 1.25], ['stealth', 'blink_behind', 'twin_dance', 'clone', 'curse_mark'], ['evasive'], '影から影へ渡る忍の頭', { group: 'han', pal: 'ura_shadow', rage: ['star_rain', 'sky_piercer'], say: '「……」' }),
]);

export const CREATURE_BY_ID = Object.freeze(Object.fromEntries(CREATURES.map(c => [c.id, c])));
export const creatureEntity = id => `tengai:c_${id}`;
// 既存の 8 体（v1.0.0 で形を描き直し、予兆つきの技を足した。体の型は tools/tengai_creature_art.py の EXISTING と同じ）
// 体力・攻撃は行動定義のまま。ここの数値は技の傷の目安だけに使う。quiet：八界風記への将の知らせは元の台本が受け持つ
export const LEGACY = Object.freeze({
  'tengai:han_soldier': C('x_han_soldier', '反転歩兵', H, 'z', 'o', 'inf', 'knight', '', [24, 5, 0.33, 1], ['slash', 'thrust', 'shield_bash', 'blade_rain'], [], '', { quiet: true }),
  'tengai:han_archer': C('x_han_archer', '反転弩兵', H, 'z', 'o', 'archer', 'slim', '', [20, 5, 0.32, 1], ['volley', 'retreat_shot', 'snipe', 'blade_rain'], [], '', { quiet: true }),
  'tengai:han_sky': C('x_han_sky', '空の部隊', H, 'z', 'o', 'sky', 'bird', '', [16, 5, 0.3, 1], ['dive', 'feather', 'gust_shot', 'blade_rain'], [], '', { quiet: true }),
  'tengai:han_siege': C('x_han_siege', '攻城部隊', H, 'e', 'o', 'siege', 'quad', '', [80, 9, 0.25, 1], ['charge', 'stomp', 'throw_rock', 'mirror_charge'], ['unstoppable'], '', { quiet: true }),
  'tengai:han_caster': C('x_han_caster', '反転の術者', H, 'e', 'o', 'caster', 'robe', '', [30, 6, 0.3, 1], ['orb_bolt', 'pillar', 'blink_away', 'shield_allies', 'mirror_charge'], [], '', { quiet: true }),
  'tengai:kui_minion': C('x_kui_minion', '天喰いの眷属', K, 'z', 'o', 'minion', 'floater', '', [20, 5, 0.3, 1], ['spit', 'beam_line', 'blink_behind', 'fang_tempest'], [], '', { quiet: true }),
  'tengai:pillar_guardian': C('x_pillar_guardian', '柱の守り手', H, 'c', 'p', 'siege', 'giant', '', [200, 14, 0.25, 1], ['crush', 'quake', 'cleave', 'earth_split'], ['unstoppable', 'armored'], '', { quiet: true, rage: ['meteor', 'sky_piercer'] }),
  'tengai:ura_tenno': C('x_ura_tenno', '裏天王', H, 'd', 'k', 'inf', 'knight', '', [600, 20, 0.3, 1], ['iaido', 'cross', 'twin_dance', 'judgement', 'blink_behind'], ['unstoppable'], '', { quiet: true, rage: ['star_rain', 'bell', 'sky_piercer'] }),
});
export function creatureOfEntity(typeId) {
  const m = /^tengai:c_(.+)$/.exec(typeId ?? '');
  return m ? CREATURE_BY_ID[m[1]] : LEGACY[typeId];
}

// 格ごとの強さの目安：体幹・崩れのしにくさ
export const RANK_POISE = Object.freeze({ z: 30, e: 90, c: 220, d: 420 });
export function poiseOf(c) {
  const base = c.poise ?? RANK_POISE[c.rank] ?? 40;
  return Math.round(base * (c.passives.includes('unstoppable') ? 1.5 : 1));
}

// 周期と人数で体力の段（行動定義の tengai:hp_0..4）と攻撃の倍率が上がる。難しさの設定はない（いつも厳しい）
export const HP_STEPS = Object.freeze([1, 1.25, 1.55, 1.9, 2.3]);
export function hpStep(cycle = 1, players = 1) {
  const v = (cycle - 1) * 1 + Math.max(0, players - 1) * 0.5;
  return Math.max(0, Math.min(HP_STEPS.length - 1, Math.round(v)));
}
export function attackOf(c, cycle = 1, chapter = 0) {
  // v1.7.0 格ごとに引き下げ：雑兵 ×0.32・手練れ ×0.34・将 ×0.24・災厄 ×0.20（ボスはとりわけ弱く）
  // v2.2.1: さらに全体の 1/10（ENEMY_DAMAGE_SCALE・実機調整）
  const rankMul = { z: 0.8, e: 0.85, c: 0.6, d: 0.5 }[c.rank] ?? 0.8;
  return c.atk * 0.4 * rankMul * (1 + 0.3 * (cycle - 1)) * (1 + 0.15 * chapter) * ENEMY_DAMAGE_SCALE;
}

/** 出す種族を選ぶ。hab は場所の文字（o/n/e/d/s）。rank を省くと格は章で決まる */
export function pickCreature({ faction, role, hab = 'o', rank, chapter = 0 } = {}, rand = Math.random) {
  const pool = CREATURES.filter(c => c.spawn && c.hab.includes(hab) && (!faction || c.faction === faction) && (!rank || c.rank === rank)
    && (!role || c.role === role) && (c.rank !== 'c' || chapter >= 1) && (c.rank !== 'd' || chapter >= 2));
  const list = pool.length ? pool : CREATURES.filter(c => c.spawn && c.hab.includes(hab) && (!rank || c.rank === rank) && c.rank !== 'd');
  if (!list.length) return undefined;
  return list[Math.floor(rand() * list.length)];
}

// 体の型・技・性質の食い違いがないか（試験と生成から呼ぶ）
export function validateCreatures() {
  const errors = [];
  const looks = new Set();
  for (const c of CREATURES) {
    if (!BODY_PLANS[c.body]) errors.push(`${c.id}: 体 ${c.body}`);
    const ids = skillIds(c.skills);
    if (ids.length < 3) errors.push(`${c.id}: 技が 3 つ未満`);
    for (const s of [...ids, ...skillIds(c.rage)]) if (!SKILLS[s]) errors.push(`${c.id}: 技 ${s}`);
    for (const p of c.passives) if (!PASSIVES[p]) errors.push(`${c.id}: 性質 ${p}`);
    for (const s of c.skills) {
      const [id, who] = String(s).split(':');
      if (id === 'summon' && who && !CREATURE_BY_ID[who]) errors.push(`${c.id}: 呼ぶ相手 ${who}`);
    }
    const key = `${c.body}|${c.look}|${c.pal}`;
    if (looks.has(key)) errors.push(`${c.id}: 見た目が他と同じ`);
    looks.add(key);
    if (!c.pal) errors.push(`${c.id}: 色の組がない`);
  }
  if (new Set(CREATURES.map(c => c.id)).size !== CREATURES.length) errors.push('id が重複');
  return errors;
}

export function exportCreatures() {
  return {
    bodies: BODY_PLANS, groups: GROUPS, materials: MATERIALS, groupMaterial: GROUP_MATERIAL, hpSteps: HP_STEPS,
    creatures: CREATURES.map(c => ({ ...c, poiseValue: poiseOf(c), skillNames: skillIds(c.skills).map(s => SKILLS[s].name) })),
    skills: SKILLS, passives: PASSIVES,
  };
}
