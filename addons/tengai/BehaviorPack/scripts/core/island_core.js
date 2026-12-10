// 落ちてくる裏界（M1 のつくり直し・M3）。
// 裏界はふだんは空に出さない（日の光が地上に届くように）。落ちてくるときだけ、
// その場所の地形を上下さかさまにして「裏の色」に置き換えた塊を、見た目が同じエンティティで落とす。
// 着地したら、エンティティと同じ見た目のブロックに置き換える（＝地形になる）。
// ゲームの API を使わない純粋な関数だけを置く。
import { CEIL, planColumn, short } from './mirror_core.js';

// エンティティ tengai:falling_block の見た目（variant の番号）。
// ResourcePack/entity/falling_block.entity.json の配列と同じ並びにする（試験で確かめる）。
export const BLOCK_VARIANTS = Object.freeze([
  ['soul_soil', 'textures/blocks/soul_soil'],
  ['pale_moss_block', 'textures/blocks/pale_moss_block'],
  ['deepslate', 'textures/blocks/deepslate/deepslate'],
  ['tuff', 'textures/blocks/tuff'],
  ['cobbled_deepslate', 'textures/blocks/deepslate/cobbled_deepslate'],
  ['deepslate_bricks', 'textures/blocks/deepslate/deepslate_bricks'],
  ['basalt', 'textures/blocks/basalt_side'],
  ['pale_oak_planks', 'textures/blocks/pale_oak_planks'],
  ['pale_oak_leaves', 'textures/blocks/pale_oak_leaves'],
  ['blackstone', 'textures/blocks/blackstone'],
  ['soul_sand', 'textures/blocks/soul_sand'],
  ['polished_blackstone', 'textures/blocks/polished_blackstone'],
  ['nether_brick', 'textures/blocks/nether_brick'],
  ['tinted_glass', 'textures/blocks/tinted_glass'],
  ['orange_stained_glass', 'textures/blocks/glass_orange'],
  ['light_blue_stained_glass', 'textures/blocks/glass_light_blue'],
  ['polished_tuff', 'textures/blocks/polished_tuff'],
  ['packed_mud', 'textures/blocks/packed_mud'],
  ['black_concrete', 'textures/blocks/concrete_black'],
  ['shroomlight', 'textures/blocks/shroomlight'],
  ['polished_deepslate', 'textures/blocks/deepslate/polished_deepslate'],
  ['netherrack', 'textures/blocks/netherrack'],
  ['obsidian', 'textures/blocks/obsidian'],
  ['cracked_deepslate_bricks', 'textures/blocks/deepslate/cracked_deepslate_bricks'],
  ['polished_blackstone_bricks', 'textures/blocks/polished_blackstone_bricks'],
  ['deepslate_tiles', 'textures/blocks/deepslate/deepslate_tiles'],
  // ここから下は「かつての表の世界」（世界の裏返りのあとの周期）で使う、ふつうの色
  ['grass_block', 'textures/blocks/grass_carried'],
  ['dirt', 'textures/blocks/dirt'],
  ['stone', 'textures/blocks/stone'],
  ['oak_planks', 'textures/blocks/planks_oak'],
  ['oak_log', 'textures/blocks/log_oak'],
  ['oak_leaves', 'textures/blocks/leaves_oak_carried'],
  ['cobblestone', 'textures/blocks/cobblestone'],
  ['sand', 'textures/blocks/sand'],
  ['sandstone', 'textures/blocks/sandstone_normal'],
  ['stone_bricks', 'textures/blocks/stonebrick'],
  ['blue_stained_glass', 'textures/blocks/glass_blue'],
  ['snow', 'textures/blocks/snow'],
  ['end_stone', 'textures/blocks/end_stone'],
  ['gravel', 'textures/blocks/gravel'],
  ['coarse_dirt', 'textures/blocks/coarse_dirt'],
  ['blue_ice', 'textures/blocks/blue_ice'],
]);
const VARIANT_INDEX = new Map(BLOCK_VARIANTS.map(([id], i) => [id, i]));
export const variantIndex = id => VARIANT_INDEX.get(id);

// 透ける見た目（描き方を変える）
export const SEE_THROUGH = Object.freeze(new Set(['pale_oak_leaves', 'tinted_glass', 'orange_stained_glass', 'light_blue_stained_glass', 'oak_leaves', 'blue_stained_glass']));

/**
 * 置くブロック名 → 見た目の番号と、着地したときに実際に置くブロック。
 * 見た目の一覧にないブロックは、いちばん近い見た目に寄せる（置くブロックも見た目に合わせる）。
 */
export function lookFor(typeId) {
  const id = short(typeId);
  if (VARIANT_INDEX.has(id)) return { variant: VARIANT_INDEX.get(id), block: id };
  const near = nearest(id);
  return { variant: VARIANT_INDEX.get(near), block: near };
}

function nearest(id) {
  if (/leaves/.test(id)) return /pale|cherry|azalea/.test(id) ? 'pale_oak_leaves' : 'pale_oak_leaves';
  if (/_log$|_wood$|_stem$|basalt/.test(id)) return 'basalt';
  if (/planks|_door|_trapdoor|_fence|_stairs$|_slab$/.test(id) && /oak|spruce|birch|jungle|acacia|mangrove|cherry|bamboo|crimson|warped/.test(id)) return 'pale_oak_planks';
  if (/glass/.test(id)) return 'tinted_glass';
  if (/deepslate/.test(id)) return /brick|tile/.test(id) ? 'deepslate_bricks' : 'cobbled_deepslate';
  if (/blackstone/.test(id)) return /brick/.test(id) ? 'polished_blackstone_bricks' : 'blackstone';
  if (/nether|red_nether/.test(id)) return 'nether_brick';
  if (/tuff/.test(id)) return 'polished_tuff';
  if (/concrete|wool|terracotta/.test(id)) return 'black_concrete';
  if (/soul/.test(id)) return 'soul_soil';
  if (/moss/.test(id)) return 'pale_moss_block';
  return 'deepslate';
}

// 島の大きさ（規模で変わる）：1つのエンティティが表す立方体の一辺と、エンティティの数の上限
export const ISLAND_SIZES = Object.freeze({
  standard: { cube: 3, maxCubes: 60, radius: 4 },
  large: { cube: 3, maxCubes: 110, radius: 6 },
  max: { cube: 4, maxCubes: 170, radius: 7 },
});

/**
 * その場所の地形の列（上から下へ読んだもの）から、落ちてくる島の立方体を決める。
 * columns: [{ i, j, cells: [{ y, id, states? }] }]（i, j は立方体の単位で中心からのずれ）
 * ref：中心の地表の高さ。flip=true で裏の色に置き換える（false ならふつうの色のまま、上下だけ逆）
 * 戻り値：[{ i, j, level, block, variant }]（level は立方体の単位の高さ。0 が元の地表、負が下へぶら下がる側）
 */
export function planIsland(columns, { cube = 3, maxCubes = 120, ref = 64, flip = true, radius = 6 } = {}) {
  const cubes = [];
  const sorted = [...(columns ?? [])].sort((a, b) => (a.i * a.i + a.j * a.j) - (b.i * b.i + b.j * b.j));
  for (const col of sorted) {
    const d = Math.sqrt(col.i * col.i + col.j * col.j) / Math.max(1, radius);
    if (d > 1.05) continue;
    // 上下を逆にした高さ：元の地表 → 0、地中 → 上（正）、木や建物 → 下（負）
    const placed = flip
      ? planColumn(col.cells, { ref, realTop: -1000, rand: () => 0.9 }).map(p => ({ ly: p.y - CEIL, id: p.id }))
      : (col.cells ?? []).filter(c => short(c.id) !== 'air').map(c => ({ ly: ref - c.y, id: short(c.id) }));
    const bins = new Map();
    for (const p of placed) {
      const level = Math.floor(p.ly / cube);
      if (level < -3 || level > 1) continue;
      if (!bins.has(level)) bins.set(level, new Map());
      const m = bins.get(level);
      m.set(p.id, (m.get(p.id) ?? 0) + 1);
    }
    // 島の上側（地中だった側）は中心ほど厚くする
    const topLevels = d < 0.45 ? 1 : 0;
    if (!bins.has(0)) bins.set(0, new Map([[flip ? 'soul_soil' : 'dirt', 1]]));
    for (let lv = 1; lv <= topLevels; lv++) if (!bins.has(lv)) bins.set(lv, new Map([[flip ? 'deepslate' : 'stone', 1]]));
    for (const [level, counts] of [...bins].sort((a, b) => a[0] - b[0])) {
      if (level > topLevels) continue;
      const id = [...counts].sort((a, b) => b[1] - a[1])[0][0];
      const look = lookFor(id);
      cubes.push({ i: col.i, j: col.j, level, block: look.block, variant: look.variant });
      if (cubes.length >= maxCubes) return cubes;
    }
  }
  return cubes;
}

/**
 * 落ちる高さ。t：経過ティック、T：落ちきるまでのティック（だんだん速くなる）
 */
export function fallY(t, T, fromY, toY) {
  const p = Math.min(1, Math.max(0, t / T));
  return fromY - (fromY - toY) * p * p;
}

// 島がまるごと着地したときの、立方体の置き場所（着地点 land の地表に島の一番下を合わせる）
export function landingBoxes(cubes, land, cube) {
  if (!cubes.length) return [];
  const minLevel = Math.min(...cubes.map(c => c.level));
  return cubes.map(c => {
    const x0 = Math.round(land.x) + c.i * cube - Math.floor(cube / 2);
    const z0 = Math.round(land.z) + c.j * cube - Math.floor(cube / 2);
    const y0 = Math.round(land.y) + (c.level - minLevel) * cube - cube + 1;
    return { from: { x: x0, y: y0, z: z0 }, to: { x: x0 + cube - 1, y: y0 + cube - 1, z: z0 + cube - 1 }, block: c.block };
  });
}
