// A continuous, horizontally expansive underground cavern, not enclosed
// rooms. Coordinates are global so independently generated chunks join. The
// flat, unobstructed 7-wide axes always connect the 64-block waypoints; the
// rest of each sector contains seeded, irregular stone formations. Reserved or
// ungenerated chunks can still interrupt the terrain.
export const DARK_DUNGEON_FLOOR=-36;
export const DARK_DUNGEON_CEILING=-22; // nominal, actual ceiling varies
export const DARK_LANDMARK_TYPES=Object.freeze(['minecraft:chiseled_deepslate','hakkai:moonstone','minecraft:amethyst_block']);
const GRID=64;
const mod=(n,m)=>((n%m)+m)%m;
const centred=n=>{const v=mod(n,GRID);return v>GRID/2?v-GRID:v;};
const random=(hash,x,z,salt)=>hash?Math.max(0,Math.min(.999999,hash(x,z,5,salt))):0;

export function darkDungeonColumn(x,z,hash){
 if(!Number.isSafeInteger(x)||!Number.isSafeInteger(z))return undefined;
 const dx=centred(x),dz=centred(z),ax=Math.abs(dx),az=Math.abs(dz);
 const gx=(x-dx)/GRID,gz=(z-dz)/GRID;
 const variant=Math.floor(random(hash,gx,gz,2801)*3);
 const floors=['hakkai:ruin_moonstone','minecraft:deepslate_tiles','minecraft:polished_deepslate'];
 const wall=['minecraft:deepslate_bricks','hakkai:abyssal_stone','minecraft:deepslate_tiles'][variant];
 const trim=['minecraft:polished_deepslate','hakkai:moonstone','minecraft:chiseled_deepslate'][variant];
 const marker=dx===0&&dz===0,core=ax<=8&&az<=8,route=ax<=3||az<=3;
 // Large smooth undulations are based on absolute position, never chunk ID.
 const roof=Math.round(3*Math.sin(x/37)*Math.cos(z/43)+2*Math.sin((x+z)/53));
 const ceilingY=DARK_DUNGEON_CEILING+roof;
 // Scattered small irregular formations, with different seed-driven shapes.
 // They cannot obstruct a waypoint or the guaranteed crossing routes.
 const cellX=Math.floor(x/12),cellZ=Math.floor(z/12);
 const centreX=cellX*12+3+Math.floor(random(hash,cellX,cellZ,2811)*6);
 const centreZ=cellZ*12+3+Math.floor(random(hash,cellX,cellZ,2813)*6);
 const radius=1+Math.floor(random(hash,cellX,cellZ,2819)*3);
 const near=Math.hypot(x-centreX,z-centreZ),formation=!core&&!route&&random(hash,cellX,cellZ,2821)>.52&&near<=radius;
 const pillar=formation&&random(hash,cellX,cellZ,2827)>.7;
 const height=formation?(pillar?ceilingY-DARK_DUNGEON_FLOOR-1:Math.max(1,Math.min(5,Math.ceil((radius+1-near)*2)))):0;
 const light=!marker&&((ax===4&&az===4)||(route&&(dx===0&&mod(z,12)===0||dz===0&&mod(x,12)===0))||(!formation&&!route&&random(hash,x,z,2831)>.996));
 const accent=core&&ax===az&&ax>=3&&ax<=5&&!light;
 // A compact ruin or crystal grove per sector. Its landmark is set into the
 // floor, surrounded by open space so the player can reach and inspect it.
 const lx=dx-18,lz=dz-18,landmarkArea=Math.abs(lx)<=5&&Math.abs(lz)<=5;
 const landmark=lx===0&&lz===0,ring=landmarkArea&&Math.max(Math.abs(lx),Math.abs(lz))===4;
 const column=ring&&Math.abs(lx)===4&&Math.abs(lz)===4;
 const landmarkHeight=column?(variant===0?3:variant===1?5:4):0;
 const landmarkStone=['minecraft:deepslate_bricks','hakkai:moonstone','minecraft:amethyst_block'][variant];
 const floor=marker?'minecraft:lodestone':landmark?DARK_LANDMARK_TYPES[variant]:ring?(variant===2?'minecraft:calcite':trim):light?'hakkai:glow_moss':accent?trim:floors[variant];
 return {inside:true,marker,landmark,floor,wall,ceiling:core&&(ax===6||az===6)?trim:'minecraft:deepslate',ceilingY,formationHeight:landmarkArea?landmarkHeight:height,formation:landmarkArea?landmarkStone:wall};
}
