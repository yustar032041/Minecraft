// Global room and corridor plans match across independently generated chunks.
// Floors beyond the first use other rooms at this height, since Y is bounded.
export const DARK_DUNGEON_FLOOR=-36;
export const DARK_DUNGEON_CEILING=-30;
const GRID=64;
const mod=(n,m)=>((n%m)+m)%m;
const centred=n=>{const v=mod(n,GRID);return v>GRID/2?v-GRID:v;};

export function darkDungeonColumn(x,z,hash){
 if(!Number.isSafeInteger(x)||!Number.isSafeInteger(z))return undefined;
 const dx=centred(x),dz=centred(z),ax=Math.abs(dx),az=Math.abs(dz);
 const room=ax<=7&&az<=7,passage=ax<=3||az<=3;
 if(!room&&!passage)return undefined;
 const inside=(ax<=6&&az<=6)||ax<=2||az<=2;
 const gx=Math.round((x-dx)/GRID),gz=Math.round((z-dz)/GRID);
 const variant=hash?Math.min(2,Math.floor(hash(gx,gz,5,2801)*3)):0;
 const floors=['hakkai:ruin_moonstone','minecraft:deepslate_tiles','minecraft:polished_deepslate'];
 const wall=['minecraft:deepslate_bricks','hakkai:abyssal_stone','minecraft:deepslate_tiles'][variant];
 // Lights sit in the floor, never blocking the 5-wide passages.
 const light=inside&&(room?ax===4&&az===4:(ax<=2&&mod(z,12)===0&&dx===0)||(az<=2&&mod(x,12)===0&&dz===0));
 const marker=dx===0&&dz===0;
 // Three seeded visual styles retain the same open crossings and approach.
 const accent=room&&inside&&ax===az&&ax>=3&&ax<=5&&!light;
 const trim=['minecraft:polished_deepslate','hakkai:moonstone','minecraft:chiseled_deepslate'][variant];
 const ceiling=room&&inside&&(ax===6||az===6)?trim:'minecraft:deepslate_bricks';
 return {inside,marker,floor:marker?'minecraft:lodestone':light?'hakkai:glow_moss':accent?trim:floors[variant],wall,ceiling};
}
