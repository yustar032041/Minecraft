// The deep underground of the realms (深層).
//
// The realm terrain used to stop about 30 blocks under the surface (y約40):
// digging further fell into the void, and there were hardly any ores. Every
// ground realm (all but the sky islands, 6) now continues down to a bedrock
// floor at the bottom of the world:
//  - stone (the realm's rock) down to y=0, deepslate below, bedrock at -64/-63;
//  - two levels of winding caves with wider rooms where the bands cross
//    (upper level around y約16, lower level around y約-34), dark enough for
//    monsters (underground_spawn.js);
//  - many ore veins (small blobs, not single blocks), chosen by depth like
//    vanilla plus the realm's own ores.
// Everything is a pure, seed-deterministic function of the column, so
// neighbouring chunks agree; seeded_worlds.js writes the result.
import { realmOres } from './ore_distribution.js';

export const DEEP_FLOOR=-64, SLATE_Y=0;
const ROCK=['minecraft:stone','minecraft:stone','minecraft:sandstone','minecraft:stone','minecraft:andesite','minecraft:deepslate','minecraft:stone','minecraft:tuff'];
// [block in stone, block in deepslate, lowest y, highest y, weight]
export const DEEP_ORES=Object.freeze([
 ['minecraft:coal_ore','minecraft:deepslate_coal_ore',0,160,10],
 ['minecraft:copper_ore','minecraft:deepslate_copper_ore',-16,96,8],
 ['minecraft:iron_ore','minecraft:deepslate_iron_ore',-64,72,11],
 ['minecraft:gold_ore','minecraft:deepslate_gold_ore',-64,32,5],
 ['minecraft:lapis_ore','minecraft:deepslate_lapis_ore',-64,32,4],
 ['minecraft:redstone_ore','minecraft:deepslate_redstone_ore',-64,16,6],
 ['minecraft:diamond_ore','minecraft:deepslate_diamond_ore',-64,-8,3],
 ['minecraft:emerald_ore','minecraft:deepslate_emerald_ore',-64,40,1],
 ['realm','realm',-64,160,6]
]);
// Vein cells: 4×4 columns × 5 blocks; about 18% of the cells hold a vein.
export const VEIN_W=4, VEIN_H=5, VEIN_CHANCE=.18;
const CAVE_LEVELS=Object.freeze([{centre:16,salt:931,swing:9},{centre:-34,salt:947,swing:14}]);

export const deepRock=(realm,y)=>y<SLATE_Y?'minecraft:deepslate':ROCK[realm]??'minecraft:stone';

// Caves of one level in column (x,z): {lower,upper} or undefined.
function caveLevel(realm,x,z,hash,{centre,salt,swing}){
 const phase=hash(0,0,realm,salt)*Math.PI*2;
 const xw=x+Math.sin(z/53+phase)*24,zw=z+Math.sin(x/61-phase)*22;
 const a=Math.abs(Math.sin(xw/47+phase)+.3*Math.sin(zw/71));
 const b=Math.abs(Math.sin(zw/43-phase)+.3*Math.sin(xw/67));
 const width=.17,dist=Math.hypot(a,b),room=Math.max(0,1-dist/.46);
 if(a>width&&b>width&&room===0)return undefined;
 const floor=Math.round(centre+swing*Math.sin(x/97+phase)+swing*.6*Math.sin(z/83-phase));
 const core=Math.min(a,b)<width*.5?1:0;
 return {lower:floor,upper:floor+3+core+Math.round(room*7)};
}
export function deepCaves(realm,x,z,deepTop,hash){
 if(realm===6)return [];
 const out=[];
 for(const level of CAVE_LEVELS){
  const c=caveLevel(realm,x,z,hash,level);if(!c)continue;
  // Keep a solid roof under the realm's own terrain and above the bedrock.
  const lower=Math.max(DEEP_FLOOR+3,c.lower),upper=Math.min(deepTop-3,c.upper);
  if(lower<=upper)out.push({lower,upper});
 }
 return out;
}
// [lower,upper] minus every gap.
export function minusGaps(lower,upper,gaps){
 let parts=lower<=upper?[[lower,upper]]:[];
 for(const g of gaps)parts=parts.flatMap(([l,u])=>g.upper<l||g.lower>u?[[l,u]]:[...(l<g.lower?[[l,g.lower-1]]:[]),...(u>g.upper?[[g.upper+1,u]]:[])]);
 return parts;
}
function pickOre(realm,y,roll){
 const fits=DEEP_ORES.filter(o=>y>=o[2]&&y<=o[3]);
 const total=fits.reduce((s,o)=>s+o[4],0);let r=roll*total;
 for(const o of fits){r-=o[4];if(r<0)return o;}
 return fits[fits.length-1];
}
// Ore runs of column (x,z) between lower and upper: [[lowerY,upperY,blockId]].
// A vein is a small octahedron around a point of its cell, so one column
// holds at most one contiguous run per vein (one fillBlocks call).
export function oreVeins(realm,x,z,lower,upper,hash){
 const out=[];
 const gx=Math.floor(x/VEIN_W),gz=Math.floor(z/VEIN_W);
 for(let gy=Math.floor(lower/VEIN_H);gy<=Math.floor(upper/VEIN_H);gy++){
  const salt=gy*7+1009;
  if(hash(gx,gz,realm,salt)>=VEIN_CHANCE)continue;
  const cx=gx*VEIN_W+1+Math.floor(hash(gx,gz,realm,salt+1)*2),cz=gz*VEIN_W+1+Math.floor(hash(gx,gz,realm,salt+2)*2);
  const cy=gy*VEIN_H+1+Math.floor(hash(gx,gz,realm,salt+3)*3);
  const size=1+Math.floor(hash(gx,gz,realm,salt+4)*2.2); // 1-3: about 5 to 25 blocks
  const flat=Math.abs(x-cx)+Math.abs(z-cz);if(flat>size)continue;
  const ore=pickOre(realm,cy,hash(gx,gz,realm,salt+5));if(!ore)continue;
  const l=Math.max(lower,cy-(size-flat)),u=Math.min(upper,cy+(size-flat));if(l>u)continue;
  if(ore[0]==='realm'){
   const own=realmOres[realm]??[];if(!own.length)continue;
   out.push([l,u,`hakkai:ore_${own[Math.floor(hash(gx,gz,realm,salt+6)*own.length)%own.length]}`]);
  }else{
   if(l<SLATE_Y)out.push([l,Math.min(u,SLATE_Y-1),ore[1]]);
   if(u>=SLATE_Y)out.push([Math.max(l,SLATE_Y),u,ore[0]]);
  }
 }
 return out;
}
// Ore runs with the gaps (caves) left out.
export const oresOutside=(runs,gaps)=>runs.flatMap(([l,u,id])=>minusGaps(l,u,gaps).map(([a,b])=>[a,b,id]));
// Everything seeded_worlds.js writes under the realm terrain of one column.
// deepTop: the highest y to fill (just under the existing terrain).
export function deepColumn(realm,x,z,deepTop,hash){
 if(realm===6||!Number.isInteger(deepTop)||deepTop<DEEP_FLOOR+2)return undefined;
 const caves=deepCaves(realm,x,z,deepTop,hash);
 const fills=[[DEEP_FLOOR,DEEP_FLOOR+1,'minecraft:bedrock']];
 for(const [l,u] of minusGaps(DEEP_FLOOR+2,deepTop,caves)){
  if(l<SLATE_Y)fills.push([l,Math.min(u,SLATE_Y-1),deepRock(realm,l)]);
  if(u>=SLATE_Y)fills.push([Math.max(l,SLATE_Y),u,deepRock(realm,u)]);
 }
 const ores=oresOutside(oreVeins(realm,x,z,DEEP_FLOOR+2,deepTop,hash),caves);
 return {fills,ores,caves};
}
