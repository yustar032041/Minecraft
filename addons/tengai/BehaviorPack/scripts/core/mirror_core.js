// 空の裏界：プレイヤーの世界を上下さかさまにして空へ写すための計算。
// ゲームの API を使わない純粋な関数だけを置く（tests/tengai_core.test.mjs で試験する）。
//
// 写し方：元の高さ y のブロックを、高さ CEIL - (y - ref) に置く。
//   ref は物語が始まったときの地表の高さ。地表は高さ CEIL あたりの「天井」になり、
//   木や建物は下向きにぶら下がり、地面の下の土や石が裏界の上側（歩ける荒野）になる。

export const MIRROR_MIN = 230;   // 裏界の一番下
export const MIRROR_MAX = 318;   // 裏界の一番上（319 は燃える火のために空けておく）
export const WORLD_TOP = 319;
export const CEIL = 296;         // 元の地表が写る高さ
export const COPY_DEPTH = 10;    // 地表から下へ写す地面の厚さ
export const REAL_GAP = 3;       // 元の地形（高い山の頂など）と裏界のあいだに空ける距離

export const short = id => {
  const s = String(id ?? '');
  return s.startsWith('minecraft:') ? s.slice(10) : s;
};

// 元の高さ → 裏界での高さ
export const mirrorY = (y, ref, ceil = CEIL) => ceil - (y - ref);

// 裏界に写す元の高さの範囲
export function sourceRange(ref, ceil = CEIL) {
  return { lo: ceil - MIRROR_MAX + ref, hi: ceil - MIRROR_MIN + ref };
}

// ---- 裏の色 ----------------------------------------------------------

const INVERT = Object.freeze({
  white: 'black', black: 'white', light_gray: 'gray', gray: 'light_gray',
  red: 'cyan', cyan: 'red', orange: 'blue', blue: 'orange',
  yellow: 'purple', purple: 'yellow', lime: 'magenta', magenta: 'lime',
  green: 'pink', pink: 'green', light_blue: 'brown', brown: 'light_blue',
});
const COLORS = Object.keys(INVERT).sort((a, b) => b.length - a.length);
const COLOR_SUFFIX = new Set([
  'wool', 'wool_slab', 'wool_double_slab', 'wool_stairs',
  'concrete', 'concrete_slab', 'concrete_double_slab', 'concrete_stairs',
  'terracotta', 'stained_glass', 'stained_glass_pane', 'glazed_terracotta',
]);

export function invertColorId(id) {
  if (id === 'silver_glazed_terracotta') return 'gray_glazed_terracotta';
  for (const c of COLORS) {
    if (!id.startsWith(c + '_')) continue;
    const rest = id.slice(c.length + 1);
    if (rest === 'concrete_powder') return `${INVERT[c]}_concrete`;
    if (!COLOR_SUFFIX.has(rest)) return undefined;
    const out = `${INVERT[c]}_${rest}`;
    return out === 'light_gray_glazed_terracotta' ? 'silver_glazed_terracotta' : out;
  }
  return undefined;
}

const WOODS = 'oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|bamboo|crimson|warped|pale_oak';
const WOOD_PART = new RegExp(`^(?:${WOODS})_(planks|stairs|slab|double_slab|fence|fence_gate|door|trapdoor)$`);
const LOG = new RegExp(`^(?:stripped_)?(?:${WOODS})_(?:log|wood|stem|hyphae)$|^(?:stripped_)?bamboo_block$`);
const LEAVES = /_leaves(?:_flowered)?$/;

// 何も置かない（空のまま）もの：支えがないと壊れる飾り、重力で落ちるもの、危ないもの
const DROP = new RegExp('^(?:' + [
  'air', 'cave_air', 'void_air', 'light_block(?:_\\d+)?', 'structure_void', 'barrier',
  '.*_carpet', 'carpet', 'snow_layer', '.*rail', 'detector_rail', 'activator_rail', 'golden_rail',
  '.*_button', 'wooden_button', 'stone_button', '.*_pressure_plate', 'wooden_pressure_plate', 'stone_pressure_plate',
  '.*_sign', 'standing_sign', 'wall_sign', 'standing_banner', 'wall_banner', '.*_hanging_sign',
  '.*candle', '.*_candle_cake', 'candle_cake', 'cake', 'ladder', 'lever', 'redstone_wire', 'tripwire', 'tripwire_hook',
  'flower_pot', 'skull', '.*_head', '.*_skull', 'bed', 'unpowered_repeater', 'powered_repeater',
  'unpowered_comparator', 'powered_comparator', 'pointed_dripstone', '.*amethyst_bud', 'amethyst_cluster',
  'fire', 'soul_fire', 'scaffolding', 'tnt', 'underwater_tnt', 'dragon_egg', 'anvil', 'chipped_anvil', 'damaged_anvil',
  'frame', 'glow_frame', 'lightning_rod', '.*_lightning_rod', 'end_rod', 'bell', 'web', 'cobweb', 'cauldron', 'lava_cauldron',
  'campfire', 'soul_campfire', 'end_portal', 'end_portal_frame', 'portal', 'end_gateway', 'border_block', 'allow', 'deny',
  'moving_block', 'piston_arm_collision', 'sticky_piston_arm_collision', 'heavy_core', 'trial_spawner', 'vault',
  'frog_spawn', 'turtle_egg', 'sniffer_egg', 'resin_clump', 'sculk_vein', 'glow_lichen', 'vine', '.*_vines?', 'cave_vines.*',
  'tall_grass', 'tall_dry_grass', 'large_fern', 'sunflower', 'lilac', 'rose_bush', 'peony', 'pitcher_plant', 'double_plant',
  'tall_seagrass', 'big_dripleaf', 'small_dripleaf_block', 'kelp', 'seagrass', 'waterlily', 'sea_pickle',
].join('|') + ')$');

// 逆さの草花：下向きに垂れる根に変える（半分だけ）
const PLANT = new RegExp('^(?:' + [
  'short_grass', 'fern', 'deadbush', 'short_dry_grass', 'bush', 'firefly_bush', 'leaf_litter', 'wildflowers', 'pink_petals',
  'dandelion', 'poppy', 'blue_orchid', 'allium', 'azure_bluet', '.*_tulip', 'oxeye_daisy', 'cornflower', 'lily_of_the_valley',
  'wither_rose', 'torchflower', 'open_eyeblossom', 'closed_eyeblossom', 'cactus_flower', '.*_sapling', 'mangrove_propagule',
  'sweet_berry_bush', 'reeds', 'cactus', 'bamboo', 'bamboo_sapling', 'wheat', 'carrots', 'potatoes', 'beetroot',
  'melon_stem', 'pumpkin_stem', 'torchflower_crop', 'pitcher_crop', 'brown_mushroom', 'red_mushroom', 'crimson_fungus',
  'warped_fungus', 'crimson_roots', 'warped_roots', 'nether_sprouts', 'nether_wart', 'moss_carpet', 'pale_moss_carpet',
  'hanging_roots', 'pale_hanging_moss', 'spore_blossom', 'azalea', 'flowering_azalea',
  '(?:dead_)?(?:tube|brain|bubble|fire|horn)_coral(?:_fan|_wall_fan)?',
].join('|') + ')$');

// 中身のある箱や仕掛け：中身は写さず、ただの石にする
const CONTAINER = new RegExp('^(?:' + [
  'chest', 'trapped_chest', 'ender_chest', 'barrel', 'furnace', 'lit_furnace', 'blast_furnace', 'lit_blast_furnace',
  'smoker', 'lit_smoker', 'hopper', 'dropper', 'dispenser', 'brewing_stand', 'enchanting_table', 'beacon', 'mob_spawner',
  'crafter', 'lectern', 'jukebox', '.*shulker_box', 'decorated_pot', 'chiseled_bookshelf', 'beehive', 'bee_nest',
  'command_block', 'repeating_command_block', 'chain_command_block', 'structure_block', 'jigsaw', 'respawn_anchor',
  'conduit', 'sculk_shrieker', 'sculk_sensor', 'calibrated_sculk_sensor', 'creaking_heart', 'noteblock',
  'daylight_detector', 'daylight_detector_inverted', 'piston', 'sticky_piston', 'observer', 'crafting_table',
  '.*_shelf', 'brushable_.*', 'suspicious_sand', 'suspicious_gravel',
].join('|') + ')$');

const TABLE = Object.freeze({
  // 地面
  grass_block: 'pale_moss_block', podzol: 'pale_moss_block', mycelium: 'pale_moss_block', moss_block: 'pale_moss_block',
  dirt: 'soul_soil', coarse_dirt: 'soul_soil', dirt_with_roots: 'soul_soil', farmland: 'soul_soil', grass_path: 'soul_soil',
  mud: 'soul_soil', clay: 'packed_mud',
  sand: 'soul_sand', red_sand: 'soul_sand', gravel: 'tuff',
  stone: 'deepslate', granite: 'tuff', diorite: 'tuff', andesite: 'tuff', deepslate: 'tuff',
  polished_granite: 'polished_tuff', polished_diorite: 'polished_tuff', polished_andesite: 'polished_tuff',
  snow: 'black_concrete', powder_snow: 'black_concrete',
  // 水と氷は燃える空に、溶岩は冷たい色に
  water: 'orange_stained_glass', flowing_water: 'orange_stained_glass', bubble_column: 'orange_stained_glass',
  ice: 'orange_stained_glass', packed_ice: 'orange_stained_glass', blue_ice: 'orange_stained_glass', frosted_ice: 'orange_stained_glass',
  lava: 'light_blue_stained_glass', flowing_lava: 'light_blue_stained_glass',
  // 砂岩は黒い石に
  sandstone: 'blackstone', red_sandstone: 'blackstone',
  smooth_sandstone: 'polished_blackstone', smooth_red_sandstone: 'polished_blackstone',
  cut_sandstone: 'polished_blackstone_bricks', cut_red_sandstone: 'polished_blackstone_bricks',
  chiseled_sandstone: 'chiseled_polished_blackstone', chiseled_red_sandstone: 'chiseled_polished_blackstone',
  sandstone_stairs: 'blackstone_stairs', red_sandstone_stairs: 'blackstone_stairs',
  smooth_sandstone_stairs: 'blackstone_stairs', smooth_red_sandstone_stairs: 'blackstone_stairs',
  sandstone_slab: 'blackstone_slab', red_sandstone_slab: 'blackstone_slab',
  sandstone_wall: 'blackstone_wall', red_sandstone_wall: 'blackstone_wall',
  // 石の建築は深層岩に
  cobblestone: 'cobbled_deepslate', mossy_cobblestone: 'cobbled_deepslate',
  stone_bricks: 'deepslate_bricks', mossy_stone_bricks: 'cracked_deepslate_bricks', cracked_stone_bricks: 'cracked_deepslate_bricks',
  chiseled_stone_bricks: 'chiseled_deepslate', smooth_stone: 'polished_deepslate', brick_block: 'nether_brick',
  stone_stairs: 'cobbled_deepslate_stairs', mossy_cobblestone_stairs: 'cobbled_deepslate_stairs',
  stone_brick_stairs: 'deepslate_brick_stairs', mossy_stone_brick_stairs: 'deepslate_brick_stairs',
  cobblestone_slab: 'cobbled_deepslate_slab', mossy_cobblestone_slab: 'cobbled_deepslate_slab',
  stone_brick_slab: 'deepslate_brick_slab', mossy_stone_brick_slab: 'deepslate_brick_slab',
  cobblestone_wall: 'cobbled_deepslate_wall', mossy_cobblestone_wall: 'cobbled_deepslate_wall',
  stone_brick_wall: 'deepslate_brick_wall', mossy_stone_brick_wall: 'deepslate_brick_wall',
  brick_stairs: 'nether_brick_stairs', brick_slab: 'nether_brick_slab', brick_wall: 'nether_brick_wall',
  glass: 'tinted_glass', glass_pane: 'black_stained_glass_pane',
  // 古い名前の木の部品
  wooden_door: 'pale_oak_door', trapdoor: 'pale_oak_trapdoor', fence_gate: 'pale_oak_fence_gate',
});

// 上下を逆にしたときに向きを反対にする状態
export function flipStates(states) {
  if (!states || typeof states !== 'object') return undefined;
  const out = { ...states };
  for (const k of ['upside_down_bit', 'upper_block_bit', 'hanging', 'top_slot_bit']) {
    if (typeof out[k] === 'boolean') out[k] = !out[k];
  }
  if (out['minecraft:vertical_half'] === 'top') out['minecraft:vertical_half'] = 'bottom';
  else if (out['minecraft:vertical_half'] === 'bottom') out['minecraft:vertical_half'] = 'top';
  for (const k of ['minecraft:block_face', 'minecraft:facing_direction']) {
    if (out[k] === 'up') out[k] = 'down';
    else if (out[k] === 'down') out[k] = 'up';
  }
  if (out.facing_direction === 0) out.facing_direction = 1;
  else if (out.facing_direction === 1) out.facing_direction = 0;
  return out;
}

// 状態を読む必要があるか（読むと API の呼び出しが増えるので、必要なものだけ読む）
export function needsStates(typeId) {
  const id = short(typeId);
  if (!String(typeId ?? '').startsWith('minecraft:')) return false;
  if (DROP.test(id) || PLANT.test(id) || CONTAINER.test(id)) return /torch$/.test(id) || /lantern$/.test(id);
  if (TABLE[id] && !/_(stairs|slab|wall|door|trapdoor|fence_gate)$/.test(id) && !/^(?:wooden_door|trapdoor|fence_gate)$/.test(id)) return false;
  if (invertColorId(id)) return /_(stairs|slab)$/.test(id);
  return true;
}

// 1つのブロックを裏の色に置き換える。
// 戻り値：undefined＝何も置かない／{ id, states?, chance? }
export function transformBlock(typeId, states) {
  const full = String(typeId ?? '');
  if (!full) return undefined;
  if (!full.startsWith('minecraft:')) return { id: 'blackstone' }; // 他のアドオンのブロックは写さない
  const id = short(full);
  if (/(?:^|_)torch$/.test(id)) {
    // 床の松明は、天井から下がる魂のランタンにする（壁の松明は写さない）
    const face = states?.torch_facing_direction;
    return face === undefined || face === 'top' ? { id: 'soul_lantern', states: { hanging: true } } : undefined;
  }
  if (/^(?:soul_)?lantern$/.test(id)) return { id, states: flipStates(states ?? { hanging: false }) };
  if (PLANT.test(id)) return { id: 'hanging_roots', chance: 0.5 };
  if (DROP.test(id)) return undefined;
  if (CONTAINER.test(id)) return { id: 'cobbled_deepslate' };
  if (LEAVES.test(id)) return { id: 'pale_oak_leaves', states: { persistent_bit: true } };
  if (LOG.test(id)) return { id: 'basalt', states: states?.pillar_axis ? { pillar_axis: states.pillar_axis } : undefined };
  const wood = id.match(WOOD_PART);
  if (wood) return { id: `pale_oak_${wood[1]}`, states: flipStates(states) };
  const color = invertColorId(id);
  if (color) return { id: color, states: /_(stairs|slab)$/.test(id) ? flipStates(states) : undefined };
  const mapped = TABLE[id];
  if (mapped) {
    const keep = /_(stairs|slab|wall|door|trapdoor|fence_gate)$/.test(mapped);
    return { id: mapped, states: keep ? flipStates(states) : undefined };
  }
  return { id, states: flipStates(states) };
}

// ---- 1列ぶんの写し方 ------------------------------------------------

const GROUND = new RegExp('^(?:' + [
  'stone', 'deepslate', 'tuff', 'granite', 'diorite', 'andesite', 'calcite', 'dripstone_block', 'dirt', 'coarse_dirt',
  'dirt_with_roots', 'grass_block', 'podzol', 'mycelium', 'farmland', 'grass_path', 'mud', 'clay', 'moss_block', 'pale_moss_block',
  'sand', 'red_sand', 'sandstone', 'red_sandstone', 'gravel', '.*terracotta', 'snow', 'powder_snow', 'ice', 'packed_ice',
  'blue_ice', '.*_ore', 'bedrock', 'obsidian', 'magma', 'basalt', 'smooth_basalt', 'blackstone', 'netherrack',
  'soul_sand', 'soul_soil', 'end_stone', 'amethyst_block', 'budding_amethyst', 'raw_.*_block',
].join('|') + ')$');

export const isGround = typeId => GROUND.test(short(typeId));

const NOT_SOLID = /(?:glass|leaves|hanging_roots|lantern|_fence|_wall|_door|_trapdoor|_slab|_stairs|_pane)$/;

/**
 * 上から下へ読んだ1列のブロック（cells: [{ y, id, states? }]）から、裏界に置くブロックを決める。
 * realTop：その列の元の地形で一番高いブロックの高さ。裏界はそれより REAL_GAP 以上高い所にだけ置く。
 * rand(y, salt)：0〜1 の決まった乱数（同じ場所なら同じ値）。
 * 戻り値：[{ y, id, states? }]（高さの低い順）
 */
export function planColumn(cells, { ref, realTop = -64, ceil = CEIL, rand = () => 1 } = {}) {
  const out = [];
  for (const c of cells ?? []) {
    const t = transformBlock(c.id, c.states);
    if (!t) continue;
    if (t.chance !== undefined && rand(c.y, 1) >= t.chance) continue;
    const y = mirrorY(c.y, ref, ceil);
    if (y < MIRROR_MIN || y > MIRROR_MAX || y <= realTop + REAL_GAP) continue;
    out.push({ y, id: t.id, states: t.states });
  }
  out.sort((a, b) => a.y - b.y);
  if (!out.length) return out;
  // 上側（歩ける荒野）の一番上は魂の土にして、ときどき消えない青い炎を灯す
  const top = out[out.length - 1];
  if (!NOT_SOLID.test(top.id)) {
    top.id = 'soul_soil';
    top.states = undefined;
    if (top.y + 1 <= WORLD_TOP && rand(top.y, 2) < 0.06) out.push({ y: top.y + 1, id: 'soul_fire' });
  }
  // 下側（地上から見上げる面）には、ところどころ燃えさしを光らせる
  const bottom = out[0];
  if (bottom !== top && !NOT_SOLID.test(bottom.id)) {
    const r = rand(bottom.y, 3);
    if (r < 0.04) { bottom.id = 'magma'; bottom.states = undefined; }
    else if (r < 0.055) { bottom.id = 'shroomlight'; bottom.states = undefined; }
  }
  return out;
}

// ---- 決まった乱数と裂け目 --------------------------------------------

export function hash01(...nums) {
  let h = 2166136261 >>> 0;
  for (const n of nums) {
    h = Math.imul(h ^ (n | 0), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  }
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, z, seed, cell) {
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const fx = smooth(x / cell - gx), fz = smooth(z / cell - gz);
  const v00 = hash01(gx, gz, seed), v10 = hash01(gx + 1, gz, seed);
  const v01 = hash01(gx, gz + 1, seed), v11 = hash01(gx + 1, gz + 1, seed);
  const a = v00 + (v10 - v00) * fx, b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fz;
}

// 裏界の裂け目（光が差しこむ穴）。ratio はおおよその割合
export function riftAt(x, z, seed, ratio) {
  if (!(ratio > 0)) return false;
  const n = valueNoise(x, z, seed, 14) * 0.7 + valueNoise(x, z, seed + 7, 5) * 0.3;
  return n > riftThreshold(ratio);
}

// 割合 → 境目（2つのノイズを足した値の分布を実際に数えた表。間は直線で補う）
const RIFT_TABLE = [[0.01, 0.84], [0.05, 0.769], [0.1, 0.7173], [0.15, 0.6782], [0.2, 0.646], [0.25, 0.6183],
  [0.32, 0.5826], [0.4, 0.5448], [0.5, 0.4995], [0.9, 0.3]];
export function riftThreshold(ratio) {
  const r = Math.min(0.9, Math.max(0.01, Number(ratio) || 0.01));
  for (let i = 1; i < RIFT_TABLE.length; i++) {
    const [r1, t1] = RIFT_TABLE[i];
    if (r <= r1) {
      const [r0, t0] = RIFT_TABLE[i - 1];
      return t0 + (t1 - t0) * (r - r0) / (r1 - r0);
    }
  }
  return RIFT_TABLE[RIFT_TABLE.length - 1][1];
}
