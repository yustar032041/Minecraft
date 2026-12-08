// 大建造物（v9.0.0）：八界の地上に、100種の大きな建物を建てる。
//
// 10の系統（塔・城塞・神殿・闘技場・迷宮・巨像・回廊・集落・遺物・宮殿）が
// それぞれ10種ずつ。どれも設計図（realm_blueprint.js）の部品で組み、界ごとの
// 石材（PALETTES）で建てる。288 ブロックの格子に1つまで置き、道・遺跡・奇景・
// 大地形とは重ならない。建物の前には「ぬしの立ち位置」があり、近づくと
// 系統ごとの専用ボス（structure_bosses.js）が現れる。倒しても時間がたつとまた湧く。
import {AIR,kit,mazeWalls,paintColumn,persistent} from './realm_blueprint.js';

export const STRONG_CELL=288;
// 地上のある界（空の浮島群 6 は島が小さいので置かない）
export const STRONG_REALMS=Object.freeze([0,1,2,3,4,5,7]);
export const STRONG_PREFIX=Object.freeze(['風見の','苔むす','赤砂の','氷柱の','雷鳴の','闇夜の','雲間の','刻まれた']);
const M=id=>`minecraft:${id}`;
// 界ごとの石材。wall=壁 alt=副材 trim=縁 floor=床 roof=屋根 pillar=柱 glass=窓
// light=灯り accent=飾り leaf=生垣 dark=土台 earth=砂地 metal=金物 wood=木材
export const PALETTES=Object.freeze([
 {wall:M('stone_bricks'),alt:M('mossy_stone_bricks'),trim:'hakkai:ruin_windstone',floor:M('polished_andesite'),roof:M('dark_oak_planks'),pillar:M('stripped_birch_log'),glass:M('glass'),light:M('ochre_froglight'),accent:M('green_terracotta'),leaf:persistent(M('oak_leaves')),dark:M('cobblestone'),earth:M('coarse_dirt'),metal:M('copper_block'),wood:M('spruce_planks')},
 {wall:M('mossy_cobblestone'),alt:M('mossy_stone_bricks'),trim:'hakkai:ruin_mossstone',floor:M('mud_bricks'),roof:M('mangrove_planks'),pillar:M('dark_oak_log'),glass:M('glass'),light:M('shroomlight'),accent:M('lime_terracotta'),leaf:persistent(M('azalea_leaves')),dark:M('tuff'),earth:M('podzol'),metal:M('exposed_copper'),wood:M('dark_oak_planks')},
 {wall:M('cut_sandstone'),alt:M('smooth_sandstone'),trim:'hakkai:ruin_sandstone',floor:M('smooth_sandstone'),roof:M('orange_terracotta'),pillar:M('chiseled_sandstone'),glass:M('glass'),light:M('glowstone'),accent:M('cut_red_sandstone'),leaf:persistent(M('acacia_leaves')),dark:M('red_sandstone'),earth:M('sand'),metal:M('copper_block'),wood:M('acacia_planks')},
 {wall:M('packed_ice'),alt:M('calcite'),trim:'hakkai:ruin_iceglass',floor:M('polished_diorite'),roof:M('blue_ice'),pillar:M('quartz_pillar'),glass:M('glass'),light:M('sea_lantern'),accent:M('light_blue_terracotta'),leaf:persistent(M('spruce_leaves')),dark:M('polished_deepslate'),earth:M('snow'),metal:M('weathered_copper'),wood:M('spruce_planks')},
 {wall:M('deepslate_bricks'),alt:M('tuff_bricks'),trim:'hakkai:ruin_thunderstone',floor:M('polished_deepslate'),roof:M('exposed_cut_copper'),pillar:M('polished_basalt'),glass:M('glass'),light:M('pearlescent_froglight'),accent:M('cut_copper'),leaf:persistent(M('dark_oak_leaves')),dark:M('blackstone'),earth:M('gravel'),metal:M('cut_copper'),wood:M('dark_oak_planks')},
 {wall:M('deepslate_tiles'),alt:M('cracked_deepslate_bricks'),trim:'hakkai:ruin_moonstone',floor:M('polished_blackstone'),roof:M('purpur_block'),pillar:M('purpur_pillar'),glass:M('tinted_glass'),light:M('verdant_froglight'),accent:M('amethyst_block'),leaf:M('warped_wart_block'),dark:M('cobbled_deepslate'),earth:M('moss_block'),metal:M('oxidized_copper'),wood:M('warped_planks')},
 {wall:M('quartz_bricks'),alt:M('calcite'),trim:'hakkai:ruin_cloudstone',floor:M('smooth_quartz'),roof:M('light_blue_terracotta'),pillar:M('quartz_pillar'),glass:M('glass'),light:M('sea_lantern'),accent:M('white_terracotta'),leaf:persistent(M('birch_leaves')),dark:M('stone'),earth:M('grass_block'),metal:M('copper_block'),wood:M('birch_planks')},
 {wall:M('quartz_bricks'),alt:M('smooth_quartz'),trim:'hakkai:ruin_clockstone',floor:M('cut_copper'),roof:M('oxidized_cut_copper'),pillar:M('quartz_pillar'),glass:M('glass'),light:M('sea_lantern'),accent:M('amethyst_block'),leaf:persistent(M('cherry_leaves')),dark:M('deepslate_tiles'),earth:M('gravel'),metal:M('copper_block'),wood:M('cherry_planks')}
]);
const RED=M('red_concrete'),BLACK=M('black_terracotta'),WHITE=M('white_concrete'),WOOL=M('white_wool'),BONE=M('bone_block'),GOLD=M('yellow_terracotta'),FENCE=M('oak_fence'),LOG=M('dark_oak_log');
const TAU=Math.PI*2;

// ---- 部品の組み合わせ ------------------------------------------------------
// 円塔（らせん階段・各階の床・窓・屋根）
export function roundTower(K,P,cu,cv,r,H,{roof='crenel',door=true,y0=0,wall=P.wall}={}){
 K.cyl(cu,cv,r,y0,y0,P.floor);K.cyl(cu,cv,r,y0+1,y0+H,wall,1);
 for(let y=7;y<H;y+=7){K.cyl(cu,cv,Math.max(1,r-3),y0+y,y0+y,P.floor);for(const [du,dv] of [[r,0],[-r,0],[0,r]])K.box(cu+du,cu+du,cv+dv,cv+dv,y0+y-4,y0+y-3,P.glass);}
 K.cyl(cu,cv,r-1,y0+H,y0+H,P.floor);
 if(r>=4)K.spiral(cu,cv,r-2,r-1,y0+1,y0+H,P.alt,7);
 if(door)K.box(cu-1,cu+1,cv-r-1,cv-r+1,y0+1,y0+3,AIR);
 const top=y0+H+1;
 if(roof==='crenel')K.crenelc(cu,cv,r,top,wall);
 else if(roof==='cone')K.cone(cu,cv,r+1,top,top+Math.round(r*1.7),P.roof,1);
 else if(roof==='spire')K.cone(cu,cv,r+1,top,top+r*3,P.roof,1);
 else if(roof==='dome')K.dome(cu,cv,r,top-1,P.roof,1);
 else if(roof==='light'){K.cyl(cu,cv,2,top,top+2,P.glass);K.cyl(cu,cv,1,top,top+2,P.light);K.cone(cu,cv,3,top+3,top+5,P.roof);K.crenelc(cu,cv,r,top,wall);}
 return top;
}
export function squareTower(K,P,cu,cv,a,H,{roof='crenel',y0=0}={}){
 K.box(cu-a,cu+a,cv-a,cv+a,y0,y0,P.floor);K.frame(cu-a,cu+a,cv-a,cv+a,y0+1,y0+H,P.wall);
 K.frame(cu-a,cu+a,cv-a,cv+a,y0+1,y0+H,P.trim,1);K.frame(cu-a+1,cu+a-1,cv-a+1,cv+a-1,y0+1,y0+H,P.wall,1);
 for(let y=7;y<H;y+=7){K.box(cu-a+3,cu+a-3,cv-a+3,cv+a-3,y0+y,y0+y,P.floor);K.win(cu-a,cu+a,cv-a,cv+a,y0+y-4,y0+y-3,P.glass,a);}
 K.box(cu-a+1,cu+a-1,cv-a+1,cv+a-1,y0+H,y0+H,P.floor);
 K.spiral(cu,cv,a-2,a-1,y0+1,y0+H,P.alt,7);
 K.box(cu-1,cu+1,cv-a-1,cv-a+2,y0+1,y0+3,AIR);
 const top=y0+H+1;
 if(roof==='crenel')K.crenel(cu-a,cu+a,cv-a,cv+a,top,P.wall);
 else if(roof==='pyr')K.pyr(cu,cv,a+1,a+1,top,P.roof,1);
 else if(roof==='gable')K.gable('u',cu-a-1,cu+a+1,cv-a-1,cv+a+1,top,P.roof,{end:P.wall});
 return top;
}
export function house(K,P,cu,cv,w,d,h,{axis='u',door='v-',barrel=false}={}){
 K.box(cu-w,cu+w,cv-d,cv+d,0,0,P.floor);K.frame(cu-w,cu+w,cv-d,cv+d,1,h,P.wall);
 K.frame(cu-w,cu+w,cv-d,cv+d,1,1,P.dark);
 K.win(cu-w,cu+w,cv-d,cv+d,2,2,P.glass,3);
 if(door==='v-')K.box(cu,cu,cv-d,cv-d,1,2,AIR);else if(door==='v+')K.box(cu,cu,cv+d,cv+d,1,2,AIR);else if(door==='u-')K.box(cu-w,cu-w,cv,cv,1,2,AIR);else K.box(cu+w,cu+w,cv,cv,1,2,AIR);
 K.gable(axis,cu-w-1,cu+w+1,cv-d-1,cv+d+1,h+1,P.roof,{end:P.wall,pitch:.8});
 if(barrel)K.barrel(cu,cv,1,'landmark');
}
// 立った人型の巨像（s=大きさ）。顔は -v を向く
export function statue(K,P,cu,cv,y0,s,{b=P.alt,trim=P.trim,arm='down',kneel=false}={}){
 const R=n=>Math.max(1,Math.round(n*s)),leg=kneel?R(4):R(9),hip=y0+leg;
 if(kneel){K.box(cu-R(4),cu+R(4),cv-R(1),cv+R(6),y0+1,y0+R(4),b);}
 else{K.box(cu-R(4),cu-R(1),cv-R(2),cv+R(1),y0+1,hip,b);K.box(cu+R(1),cu+R(4),cv-R(2),cv+R(1),y0+1,hip,b);}
 K.box(cu-R(4),cu+R(4),cv-R(2),cv+R(2),hip+1,hip+R(9),b);
 K.box(cu-R(4.5),cu+R(4.5),cv-R(2.5),cv+R(2.5),hip+R(3),hip+R(3),trim);
 const sh=hip+R(9);
 if(arm==='down'){K.box(cu-R(6.5),cu-R(4.5),cv-R(1.5),cv+R(1.5),sh-R(8),sh,b);K.box(cu+R(4.5),cu+R(6.5),cv-R(1.5),cv+R(1.5),sh-R(8),sh,b);}
 else if(arm==='up'){K.box(cu-R(6.5),cu-R(4.5),cv-R(1.5),cv+R(1.5),sh-R(8),sh,b);K.box(cu+R(4.5),cu+R(6.5),cv-R(1.5),cv+R(1.5),sh-R(1),sh+R(8),b);}
 else if(arm==='pray'){K.box(cu-R(6),cu-R(4.5),cv-R(1.5),cv+R(1),sh-R(4),sh,b);K.box(cu+R(4.5),cu+R(6),cv-R(1.5),cv+R(1),sh-R(4),sh,b);K.box(cu-R(4.5),cu+R(4.5),cv-R(4),cv-R(2.5),sh-R(5),sh-R(3),b);K.box(cu-R(1),cu+R(1),cv-R(5),cv-R(4),sh-R(4),sh,b);}
 K.box(cu-R(6.5),cu+R(6.5),cv-R(2.5),cv+R(2.5),sh-R(1),sh,trim);
 const head=sh+1;K.box(cu-R(2.5),cu+R(2.5),cv-R(2.5),cv+R(2.5),head,head+R(5),b);
 K.box(cu-R(1.5),cu-R(1.5)+Math.max(0,R(1)-1),cv-R(2.5),cv-R(2.5),head+R(3),head+R(3),P.light);
 K.box(cu+R(1.5)-Math.max(0,R(1)-1),cu+R(1.5),cv-R(2.5),cv-R(2.5),head+R(3),head+R(3),P.light);
 return {head,top:head+R(5),sh,R};
}
function torii(K,cu,cv,w,h,axis='u'){
 if(axis==='u'){K.box(cu-w,cu-w,cv,cv,1,h,RED);K.box(cu+w,cu+w,cv,cv,1,h,RED);K.box(cu-w-1,cu+w+1,cv,cv,h-2,h-2,RED);K.box(cu-w-2,cu+w+2,cv,cv,h,h,BLACK);}
 else{K.box(cu,cu,cv-w,cv-w,1,h,RED);K.box(cu,cu,cv+w,cv+w,1,h,RED);K.box(cu,cu,cv-w-1,cv+w+1,h-2,h-2,RED);K.box(cu,cu,cv-w-2,cv+w+2,h,h,BLACK);}
}
function tree(K,P,cu,cv,h,r){K.box(cu,cu,cv,cv,1,h,LOG);K.ell(cu,cv,h+1,r,r,Math.max(2,r-1),P.leaf);K.box(cu,cu,cv,cv,1,h,LOG);}
function pillarsRing(K,P,n,rad,y0,y1,b=P.pillar){const out=[];for(let i=0;i<n;i++){const a=i/n*TAU,u=Math.round(Math.cos(a)*rad),v=Math.round(Math.sin(a)*rad);out.push([u,v]);K.box(u,u,v,v,y0,y1,b);}return out;}
// 段々の客席（円形 / 四角）
function bowl(K,P,R0,T,{square=false,wallH=4}={}){
 for(let k=0;k<T;k++){if(square)K.frame(-R0-k,R0+k,-R0-k,R0+k,1,k+1,k%2?P.alt:P.wall,1);else K.cyl(0,0,R0+k,1,k+1,k%2?P.alt:P.wall,1);}
 const R=R0+T;
 if(square){K.frame(-R,R,-R,R,1,T+wallH,P.wall,1);K.crenel(-R,R,-R,R,T+wallH+1,P.wall);}
 else{K.cyl(0,0,R,1,T+wallH,P.wall,1);K.crenelc(0,0,R,T+wallH+1,P.wall);}
 K.box(-1,1,-R-1,-R0,1,4,AIR);K.box(-1,1,R0,R+1,1,4,AIR);
 return R;
}

// ---- 系統ごとの建て方 ------------------------------------------------------
// どれも (K,P,rand,V) を受け取り {H,boss:{u,v,y},ruin?} を返す。plaza は呼び出し側。
const BUILD={
 tower(K,P,R,V){
  let top,boss={u:0,v:-V.r-5,y:1};
  if(V.n===1){
   top=V.sq?squareTower(K,P,0,0,V.r,V.H,{roof:V.roof}):roundTower(K,P,0,0,V.r,V.H,{roof:V.roof});
   if(V.rings)for(let y=8;y<V.H;y+=8)K.cyl(0,0,V.r+3,y,y,P.accent,1);
   if(V.outer){K.spiral(0,0,V.r+1,V.r+2,1,V.H,P.trim,14);}
   if(V.clock){for(const [a,b] of [[0,-V.r-1],[0,V.r+1]])K.box(a-2,a+2,b,b,V.H-5,V.H-1,P.metal);}
   if(V.belfry)K.box(-V.r+1,V.r-1,-V.r,V.r,V.H-4,V.H-2,AIR);
   K.barrel(0,0,top,'relic');K.barrel(1,0,1,'landmark');
  }else if(V.n===2){
   for(const cu of [-9,9])top=roundTower(K,P,cu,0,V.r,V.H,{roof:V.roof});
   K.box(-9+V.r,9-V.r,-1,1,V.H-6,V.H-6,P.floor);K.box(-9+V.r,9-V.r,-2,-2,V.H-5,V.H-5,P.wall);K.box(-9+V.r,9-V.r,2,2,V.H-5,V.H-5,P.wall);
   K.box(-9+V.r-1,-9+V.r,-1,1,V.H-5,V.H-3,AIR);K.box(9-V.r,9-V.r+1,-1,1,V.H-5,V.H-3,AIR);
   K.barrel(-9,0,top,'relic');K.barrel(9,0,top,'relic');boss={u:0,v:-8,y:1};
  }else{
   const pts=[[0,-10],[-9,6],[9,6]];
   for(const [a,b] of pts)top=roundTower(K,P,a,b,V.r,V.H,{roof:V.roof});
   for(let i=0;i<3;i++){const [a,b]=pts[i],[c,d]=pts[(i+1)%3];K.line(a,b,c,d,3,1,7,P.wall);}
   K.box(-1,1,-3,-1,1,4,AIR);K.barrel(0,-10,top,'relic');K.barrel(0,1,1,'landmark');boss={u:0,v:1,y:1};
  }
  return {H:(top??V.H)+V.r*3+2,boss,ruin:V.ruin?{from:6,frac:V.ruin,span:18}:undefined};
 },
 fort(K,P,R,V){
  const h=V.h,y0=V.raise??0;
  if(V.raise){K.box(-V.hu-2,V.hu+2,-V.hv-2,V.hv+2,1,y0,P.dark);K.ramp(-2,2,-V.hv-2-y0-1,-V.hv-3,1,y0,'v+',P.dark,{base:1});K.box(-2,2,-V.hv-2,-V.hv-2,y0,y0,P.dark);}
  if(V.moat){K.frame(-V.hu-7,V.hu+7,-V.hv-7,V.hv+7,-4,0,AIR,5);K.box(-1,1,-V.hv-7,-V.hv-1,0,0,P.wood);}
  if(V.shape==='round'){
   K.cyl(0,0,V.hu,y0+1,y0+h,P.wall,2);K.crenelc(0,0,V.hu,y0+h+1,P.wall);
   K.box(-1,1,-V.hu-1,-V.hu+2,y0+1,y0+4,AIR);
   for(let i=0;i<6;i++){const a=i/6*TAU+TAU/12;K.cyl(Math.round(Math.cos(a)*V.hu),Math.round(Math.sin(a)*V.hu),3,y0+1,y0+h+4,P.alt);}
  }else if(V.shape==='oct'){
   const pts=Array.from({length:8},(_,i)=>{const a=i/8*TAU+TAU/16;return [Math.round(Math.cos(a)*V.hu),Math.round(Math.sin(a)*V.hu)];});
   for(let i=0;i<8;i++){const [a,b]=pts[i],[c,d]=pts[(i+1)%8];K.line(a,b,c,d,3,y0+1,y0+h,P.wall);}
   for(const [a,b] of pts){K.cyl(a,b,3,y0+1,y0+h+4,P.alt);K.crenelc(a,b,3,y0+h+5,P.alt);}
   K.box(-2,2,-V.hu-2,-V.hu+4,y0+1,y0+4,AIR);
  }else if(V.shape==='pass'){
   K.box(-V.hu,V.hu,-2,2,1,h,P.wall);K.crenel(-V.hu,V.hu,-2,2,h+1,P.wall);
   K.box(-2,2,-3,3,1,5,AIR);
   for(const a of [-6,6,-V.hu,V.hu]){K.box(a-2,a+2,-4,4,1,h+5,P.alt);K.crenel(a-2,a+2,-4,4,h+6,P.alt);}
   K.box(-6,-6,-4,-4,1,3,AIR);K.ramp(-4,-3,3,3+h,1,h,'v-',P.alt,{base:1});
  }else{
   K.frame(-V.hu,V.hu,-V.hv,V.hv,y0+1,y0+h,P.wall,2);K.crenel(-V.hu,V.hu,-V.hv,V.hv,y0+h+1,P.wall);
   K.ramp(-V.hu+2,-V.hu+3,-V.hv+3,-V.hv+2+h,y0+1,y0+h,'v+',P.alt,{base:y0+1});
   for(const a of [-V.hu,V.hu])for(const b of [-V.hv,V.hv]){K.cyl(a,b,3,y0+1,y0+h+4,P.alt);K.crenelc(a,b,3,y0+h+5,P.alt);}
   K.box(-1,1,-V.hv-1,-V.hv+2,y0+1,y0+4,AIR);K.box(-3,-2,-V.hv-2,-V.hv,y0+1,y0+h+2,P.alt);K.box(2,3,-V.hv-2,-V.hv,y0+1,y0+h+2,P.alt);
   if(V.inner){K.frame(-V.inner,V.inner,-V.inner,V.inner,y0+1,y0+h+3,P.alt,2);K.crenel(-V.inner,V.inner,-V.inner,V.inner,y0+h+4,P.alt);K.box(-1,1,-V.inner-1,-V.inner+2,y0+1,y0+4,AIR);}
  }
  let H=y0+h+6;
  if(V.keep){
   const k=V.keep,kh=V.kh;
   if(V.shape==='round'){roundTower(K,P,0,4,k,kh,{roof:'cone',y0});H=y0+kh+k*2+3;}
   else{K.box(-k,k,-k+4,k+4,y0,y0,P.floor);K.frame(-k,k,-k+4,k+4,y0+1,y0+kh,P.alt);K.win(-k,k,-k+4,k+4,y0+4,y0+5,P.glass,3);K.box(-k,k,-k+4,k+4,y0+kh,y0+kh,P.alt);K.crenel(-k,k,-k+4,k+4,y0+kh+1,P.alt);K.box(-1,1,-k+4,-k+4,y0+1,y0+3,AIR);H=Math.max(H,y0+kh+2);}
   K.barrel(0,4,y0+1,'relic');K.barrel(1,5,y0+1,'landmark');
  }else K.barrel(0,V.hv-4,y0+1,'relic');
  if(V.tiers){
   // 本丸：三重の天守。外の坂で屋根から屋根へ登る
   K.frame(-12,12,-12,12,1,10,P.wall);K.box(-11,11,-11,11,10,10,P.floor);K.crenel(-12,12,-12,12,11,P.wall);K.box(-1,1,-12,-12,1,3,AIR);
   K.frame(-8,8,-8,8,11,18,P.alt);K.box(-7,7,-7,7,18,18,P.floor);K.crenel(-8,8,-8,8,19,P.alt);
   K.frame(-5,5,-5,5,19,24,P.wall);K.pyr(0,0,6,6,25,P.roof,1);
   K.ramp(-2,2,-21,-13,1,9,'v+',P.alt,{base:1});K.ramp(9,11,-11,11,11,17,'v+',P.alt,{run:3,base:11});K.ramp(-7,-6,-7,7,19,23,'v+',P.alt,{run:3,base:19});
   K.box(-1,1,-8,-8,11,13,AIR);K.box(-6,-6,-5,-5,19,21,AIR);
   K.barrel(0,0,19,'relic');K.barrel(0,0,1,'landmark');H=33;
  }
  return {H,boss:{u:0,v:V.keep&&V.shape!=='round'?-3:V.tiers?-16:-2,y:y0+1},ruin:V.ruin?{from:2,frac:V.ruin,span:10}:undefined};
 },
 temple(K,P,R,V){
  switch(V.form){
   case 'columns':{
    K.pyr(0,0,16,11,1,P.alt,1,{ymax:3});
    for(let u=-13;u<=13;u+=4)for(const v of [-8,8])K.box(u,u+1,v,v+1,4,12,P.pillar);
    for(let v=-4;v<=4;v+=4)for(const u of [-14,13])K.box(u,u+1,v,v+1,4,12,P.pillar);
    K.frame(-8,8,-5,5,4,12,P.wall);K.box(-1,1,-5,-5,4,7,AIR);K.box(-7,7,-4,4,3,3,P.floor);
    K.box(-15,15,-10,10,13,13,P.trim);K.gable('u',-15,15,-10,10,14,P.roof,{pitch:.5,end:P.trim});
    K.barrel(0,3,4,'relic');K.barrel(-6,3,4,'landmark');return {H:20,boss:{u:0,v:-15,y:1}};
   }
   case 'pyramid':{
    K.pyr(0,0,20,20,1,P.alt,2,{rise:2});K.ramp(-2,2,-21,0,1,21,'v+',P.trim,{base:1});
    K.frame(-3,3,-3,3,22,26,P.wall);K.box(-3,3,-3,3,27,27,P.roof);K.box(-1,1,-3,-3,22,24,AIR);K.box(-2,2,-2,2,21,21,P.floor);
    K.box(-4,4,-4,4,1,5,AIR);K.box(5,21,-1,1,1,3,AIR);K.box(-4,4,-4,4,0,0,P.floor);
    K.barrel(0,0,22,'relic');K.barrel(-3,-3,1,'relic');K.barrel(3,3,1,'landmark');return {H:29,boss:{u:0,v:-25,y:1}};
   }
   case 'shrine':{
    for(let u=-10;u<=10;u+=4)for(let v=-7;v<=7;v+=7)K.box(u,u,v,v,1,3,P.pillar);
    K.box(-11,11,-8,8,4,4,P.wood);K.frame(-9,9,-6,6,5,9,P.wood);K.box(-2,2,-6,-6,5,7,AIR);K.win(-9,9,-6,6,7,7,P.glass,3);
    K.gable('u',-12,12,-9,9,10,P.roof,{pitch:.7,end:P.wood});K.ramp(-2,2,-12,-9,1,4,'v+',P.wood,{base:1});
    torii(K,0,-20,4,9);torii(K,0,-27,3,7);
    K.barrel(0,0,5,'relic');K.barrel(6,3,5,'landmark');return {H:18,boss:{u:0,v:-15,y:1}};
   }
   case 'tholos':{
    K.cyl(0,0,12,1,2,P.alt);pillarsRing(K,P,12,10,3,10);K.dome(0,0,11,11,P.roof,1);K.cyl(0,0,11,11,11,P.trim,1);
    K.cyl(0,0,2,3,4,P.trim);K.box(0,0,0,0,5,5,P.light);K.ramp(-2,2,-14,-13,1,2,'v+',P.alt,{base:1});
    K.barrel(2,2,3,'relic');return {H:24,boss:{u:0,v:-5,y:3}};
   }
   case 'altar':{
    K.pyr(0,0,10,10,1,P.alt,1,{ymax:5});K.box(-2,2,-2,2,6,6,P.trim);K.box(0,0,0,0,7,8,P.light);
    for(const a of [-12,12])for(const b of [-12,12]){K.box(a-1,a+1,b-1,b+1,1,12,P.wall);K.cone(a,b,2,13,15,P.trim);}
    K.barrel(1,0,6,'relic');return {H:17,boss:{u:0,v:-13,y:1}};
   }
   case 'sunken':{
    K.pyr(0,0,18,18,-10,P.alt,1);K.box(-5,5,-5,5,-8,-2,AIR);K.box(-5,5,-5,5,-9,-9,P.floor);
    K.ramp(-1,1,-24,-6,-8,0,'v-',P.floor,{base:-9,clear:3});
    K.box(-1,1,-1,1,8,9,P.light);K.cyl(0,0,5,-8,-8,P.trim,1);
    K.barrel(0,4,-8,'relic');K.barrel(-4,0,-8,'relic');K.barrel(4,0,-8,'landmark');return {H:12,boss:{u:0,v:0,y:-8}};
   }
   case 'pylon':{
    for(const cu of [-8,8]){K.pyr(cu,0,6,4,1,P.alt,1,{rise:4});}
    K.box(-2,2,-2,2,1,16,P.alt);K.box(-2,2,-3,3,1,6,AIR);K.box(-3,3,-3,3,17,17,P.trim);
    K.frame(-12,12,4,24,1,6,P.wall);K.box(-1,1,4,4,1,4,AIR);K.box(-4,4,18,22,1,5,P.trim);
    for(let v=-20;v<=-6;v+=7)for(const u of [-5,5])K.box(u-1,u+1,v-1,v+1,1,3,P.trim);
    K.barrel(0,16,1,'relic');K.barrel(0,20,6,'landmark');return {H:24,boss:{u:0,v:12,y:1}};
   }
   case 'moon':{
    K.cyl(0,0,10,1,1,P.trim,1);K.vdisc('u',0,1,9,-1,1,P.trim,{t:2,half:true});K.vdisc('u',2,2,7,-1,1,AIR,{t:2,half:true});
    K.frame(-3,3,4,9,1,5,P.wall);K.box(-3,3,4,9,6,6,P.roof);K.box(0,0,4,4,1,3,AIR);K.cyl(0,0,2,1,2,P.alt);K.box(0,0,0,0,3,3,P.light);
    K.barrel(0,7,1,'relic');return {H:13,boss:{u:0,v:-4,y:1}};
   }
   case 'observatory':{
    K.cyl(0,0,10,1,7,P.wall,1);K.box(-1,1,-11,-9,1,3,AIR);K.dome(0,0,10,7,P.roof,1);K.box(-1,1,0,11,8,20,AIR);
    K.cyl(0,0,9,4,4,P.floor);K.spiral(0,0,7,8,1,4,P.alt,8);
    K.line(0,0,0,6,2,8,9,P.metal,{ye0:13,ye1:14});K.box(-1,1,-1,1,5,7,P.metal);
    K.barrel(3,0,5,'relic');K.barrel(-3,-3,1,'landmark');return {H:20,boss:{u:0,v:-15,y:1}};
   }
   default:{ // stones
    const pts=pillarsRing(K,P,12,14,1,7,P.dark);
    for(let i=0;i<12;i+=2){const [a,b]=pts[i],[c,d]=pts[i+1];K.line(a,b,c,d,2,8,8,P.dark);}
    pillarsRing(K,P,5,6,1,5,P.alt);K.box(-2,2,-1,1,1,2,P.trim);
    K.barrel(0,0,3,'relic');return {H:10,boss:{u:0,v:-9,y:1}};
   }
  }
 },
 arena(K,P,R,V){
  if(V.floor)K.cyl(0,0,V.R0+1,0,0,V.floor);
  const Rr=bowl(K,P,V.R0,V.T,{square:V.square,wallH:V.wallH??4});
  if(V.windows)for(let i=0;i<12;i++){const a=i/12*TAU,u=Math.round(Math.cos(a)*Rr),v=Math.round(Math.sin(a)*Rr);K.box(u-1,u+1,v-1,v+1,V.T+2,V.T+4,AIR);}
  if(V.pillars)pillarsRing(K,P,V.pillars,V.R0-1,1,6,P.pillar).forEach(([u,v])=>K.box(u,u,v,v,7,7,P.light));
  if(V.royal){K.box(-5,5,Rr-2,Rr+3,1,V.T+8,P.alt);K.box(-4,4,Rr-2,Rr+1,V.T+3,V.T+6,AIR);K.box(-6,6,Rr-3,Rr+4,V.T+9,V.T+9,P.roof);K.barrel(0,Rr,V.T+3,'relic');}
  if(V.cages)for(let i=0;i<6;i++){const a=i/6*TAU,u=Math.round(Math.cos(a)*(V.R0-3)),v=Math.round(Math.sin(a)*(V.R0-3));K.frame(u-1,u+1,v-1,v+1,1,3,M('iron_bars'));K.box(u-1,u+1,v-1,v+1,4,4,P.dark);}
  if(V.stage){K.box(-6,6,-6,6,1,2,P.trim);for(const [a,b] of [[-5,-5],[5,-5],[-5,5],[5,5]]){K.box(a,a,b,b,3,12,P.metal);K.box(a-2,a+2,b,b,9,9,P.trim);}}
  if(V.ring){K.cyl(0,0,V.R0-2,0,0,P.trim,2);}
  K.barrel(0,V.R0-2,1,'relic');K.barrel(0,-V.R0+2,1,'landmark');
  return {H:V.T+(V.wallH??4)+12,boss:{u:0,v:0,y:V.stage?3:1},ruin:V.ruin?{from:1,frac:V.ruin,span:8}:undefined};
 },
 maze(K,P,R,V){
  const N=V.N,cs=V.cs??4,W=N*cs,u0=-Math.floor(W/2),walls=mazeWalls(N,R,N>=9?3:1);
  K.box(u0,u0+W,u0,u0+W,0,0,V.floor??P.floor);
  K.maze({u0,u1:u0+W,v0:u0,v1:u0+W,cs,hgt:V.h,b:V.b??P.wall,h:walls.h,v:walls.v,open:walls.open});
  if(V.roof){K.box(u0,u0+W,u0,u0+W,V.h+1,V.h+1,V.roof);for(let a=u0+2;a<u0+W;a+=cs*2)for(let b=u0+2;b<u0+W;b+=cs*2)K.box(a,a,b,b,V.h+1,V.h+1,P.light);}
  const m=Math.floor(N/2)*cs+u0+Math.floor(cs/2);
  K.box(m-1,m+1,m-1,m+1,0,0,P.trim);K.box(m,m,m,m,0,0,P.light);
  K.barrel(m+1,m+1,1,'relic');K.barrel(m-1,m+1,1,'relic');K.barrel(u0+2,u0+W-2,1,'landmark');K.barrel(u0+W-2,u0+W-2,1,'landmark');
  return {H:V.h+3,boss:{u:m,v:m,y:1}};
 },
 colossus(K,P,R,V){
  switch(V.form){
   case 'stand':case 'sword':case 'pray':case 'samurai':{
    K.box(-9,9,-7,7,1,4,P.dark);K.box(-7,7,-5,5,1,3,AIR);K.box(-1,1,-7,-5,1,3,AIR);K.crenel(-9,9,-7,7,5,P.trim);
    const st=statue(K,P,0,0,4,V.s,{arm:V.form==='sword'?'up':V.form==='pray'?'pray':'down',kneel:V.form==='pray'});
    if(V.form==='sword'){const x=st.R(5.5);K.box(x-1,x+1,-1,1,st.sh+st.R(8),st.sh+st.R(8)+1,P.trim);K.box(x,x,-1,1,st.sh+st.R(8)+2,st.sh+st.R(8)+st.R(14),P.metal);}
    if(V.form==='samurai'){K.line(-st.R(3),0,-st.R(5),0,1,st.top,st.top,P.metal,{ye0:st.top+st.R(3),ye1:st.top+st.R(3)});K.line(st.R(3),0,st.R(5),0,1,st.top,st.top,P.metal,{ye0:st.top+st.R(3),ye1:st.top+st.R(3)});K.line(st.R(6),-st.R(3),st.R(6),-st.R(9),1,st.sh-st.R(6),st.sh-st.R(6),P.metal);K.box(-st.R(7),st.R(7),-st.R(3),st.R(3),st.sh-st.R(2),st.sh-st.R(1),P.accent);}
    K.barrel(0,0,1,'relic');K.barrel(-5,3,1,'landmark');return {H:st.top+(V.form==='sword'?st.R(14)+st.R(8):6),boss:{u:0,v:-12,y:1}};
   }
   case 'seated':{
    K.box(-10,10,-2,10,1,12,P.dark);K.box(-10,10,8,10,13,24,P.dark);
    K.box(-6,-1,-8,-2,1,8,P.alt);K.box(1,6,-8,-2,1,8,P.alt);K.box(-6,6,-2,4,13,24,P.alt);K.box(-6,6,-8,4,9,12,P.alt);
    K.box(-9,-7,-6,3,13,15,P.alt);K.box(7,9,-6,3,13,15,P.alt);K.box(-3,3,-3,3,25,30,P.alt);K.box(-2,-2,-3,-3,28,28,P.light);K.box(2,2,-3,-3,28,28,P.light);
    K.box(-4,4,-2,3,1,7,AIR);K.box(-1,1,-3,-2,1,3,AIR);
    K.barrel(0,1,1,'relic');return {H:32,boss:{u:0,v:-13,y:1}};
   }
   case 'fallen':{
    K.box(-16,-6,-3,3,1,5,P.alt);K.box(-6,8,-5,5,1,7,P.alt);K.box(8,14,-4,4,1,6,P.alt);K.box(15,17,-2,2,1,3,P.trim);
    K.box(-2,8,6,8,1,3,P.alt);K.box(-12,-4,-10,-8,1,3,P.alt);K.box(-5,5,-4,4,1,5,AIR);K.box(-1,1,-5,-4,1,3,AIR);
    K.box(10,12,-1,1,7,7,P.light);
    K.barrel(0,0,1,'relic');K.barrel(3,2,1,'landmark');return {H:10,boss:{u:0,v:-11,y:1},ruin:{from:3,frac:.25,span:6}};
   }
   case 'twin':{
    for(const cu of [-10,10]){K.box(cu-6,cu+6,-6,6,1,3,P.dark);statue(K,P,cu,0,3,V.s,{arm:'down'});}
    K.box(-4,4,-2,2,1,14,P.wall);K.box(-2,2,-3,3,1,6,AIR);K.box(-5,5,-3,3,15,15,P.trim);
    K.barrel(0,4,1,'relic');return {H:3+Math.round(30*V.s),boss:{u:0,v:-10,y:1}};
   }
   case 'head':{
    K.box(-9,9,-9,9,-3,13,P.alt);K.box(-6,6,-6,6,1,9,AIR);K.box(-3,3,-10,-8,1,4,AIR);
    K.box(-6,-3,-10,-9,8,9,P.light);K.box(3,6,-10,-9,8,9,P.light);K.box(-10,10,-10,10,14,15,P.trim);K.box(-1,1,-11,-9,5,7,P.alt);
    K.barrel(0,4,1,'relic');K.barrel(-4,4,1,'relic');return {H:17,boss:{u:0,v:-15,y:1}};
   }
   case 'arms':{
    for(const s of [-1,1]){K.line(s*14,0,s*4,0,4,1,4,P.alt,{ye0:13,ye1:17});K.line(s*4,0,s*2,0,4,13,17,P.alt,{ye0:15,ye1:19});K.box(s*3-2,s*3+2,-2,2,18,21,P.trim);}
    K.cyl(0,0,3,1,1,P.trim);K.box(0,0,0,0,2,2,P.light);
    K.barrel(0,1,1,'relic');return {H:23,boss:{u:0,v:-6,y:1}};
   }
   default:{ // beast
    K.ell(2,0,5,12,6,5,P.alt);K.ell(-13,0,8,5,4,4,P.alt);K.box(-17,-15,-2,2,7,8,P.light);
    for(const [a,b] of [[-6,-5],[-6,5],[9,-5],[9,5]])K.box(a-1,a+1,b-1,b+1,1,4,P.alt);
    K.line(14,0,22,0,2,3,4,P.alt,{ye0:6,ye1:7});K.line(-15,-3,-18,-5,1,11,12,P.trim);K.line(-15,3,-18,5,1,11,12,P.trim);
    K.box(-2,6,-3,3,2,6,AIR);K.box(1,3,-6,-3,1,3,AIR);
    K.barrel(2,0,2,'relic');return {H:14,boss:{u:0,v:-11,y:1}};
   }
  }
 },
 gallery(K,P,R,V){
  switch(V.form){
   case 'aqueduct':{
    K.arch('u',-32,32,-2,2,1,14,8,P.wall,{pw:2,th:3});K.box(-32,32,-2,-2,15,15,P.trim);K.box(-32,32,2,2,15,15,P.trim);
    K.ramp(-32,-18,3,4,1,15,'u+',P.alt,{base:1});
    K.barrel(0,0,15,'relic');K.barrel(4,0,1,'landmark');return {H:17,boss:{u:4,v:-6,y:1},ruin:V.ruin?{from:4,frac:V.ruin,span:10}:undefined};
   }
   case 'hall':{
    K.box(-32,32,-4,4,0,0,P.trim);for(let u=-32;u<=32;u+=4)for(const v of [-4,4])K.box(u,u,v,v,1,8,P.pillar);
    K.box(-33,33,-5,5,9,9,P.roof);K.box(-33,33,-5,-5,10,10,P.trim);K.box(-33,33,5,5,10,10,P.trim);
    for(let u=-28;u<=28;u+=8)K.box(u,u,0,0,9,9,P.light);
    K.barrel(-30,0,1,'relic');K.barrel(30,0,1,'landmark');return {H:12,boss:{u:0,v:0,y:1}};
   }
   case 'avenue':{
    for(let u=-30;u<=30;u+=6)for(const v of [-5,5]){const h=6+Math.floor(R(u+v*3+40)*5);K.box(u,u+1,v,v+1,1,h,P.dark);}
    pillarsRing(K,P,8,6,1,8,P.dark);K.box(-1,1,-1,1,1,2,P.trim);K.box(-30,30,-1,1,0,0,P.earth);
    K.barrel(0,0,3,'relic');return {H:12,boss:{u:-14,v:0,y:1}};
   }
   case 'triumph':{
    K.box(-10,10,-4,4,1,22,P.alt);K.box(-6,6,-5,5,1,9,AIR);K.vdisc('u',0,9,6,-5,5,AIR);
    K.box(-9,-8,-5,5,1,5,AIR);K.box(8,9,-5,5,1,5,AIR);K.box(-11,11,-5,5,23,24,P.trim);
    K.box(-10,10,-5,-5,17,19,P.accent);statue(K,P,0,0,24,.45,{arm:'up'});
    K.barrel(0,0,25,'relic');K.barrel(0,3,1,'landmark');return {H:40,boss:{u:0,v:-10,y:1}};
   }
   case 'double':{
    K.arch('u',-30,30,-2,2,1,10,8,P.wall,{pw:2,th:2});K.arch('u',-30,30,-2,2,11,20,8,P.alt,{pw:2,th:2});
    K.box(-30,30,-2,-2,21,21,P.trim);K.box(-30,30,2,2,21,21,P.trim);K.ramp(-30,-11,3,4,1,20,'u+',P.alt,{base:1});
    K.barrel(2,0,21,'relic');K.barrel(-4,0,1,'landmark');return {H:23,boss:{u:0,v:-7,y:1}};
   }
   case 'skyway':{
    for(const cu of [-26,26])roundTower(K,P,cu,0,4,20,{roof:'crenel'});
    K.box(-22,22,-1,1,20,20,P.floor);K.box(-22,22,-2,-2,21,21,P.trim);K.box(-22,22,2,2,21,21,P.trim);
    for(const u of [-12,0,12])K.box(u-1,u+1,-1,1,1,19,P.alt);
    K.barrel(0,0,21,'relic');K.barrel(-26,0,1,'landmark');return {H:28,boss:{u:0,v:-6,y:1}};
   }
   case 'gates':{
    for(let u=-30;u<=30;u+=10){K.box(u-1,u,-5,-4,1,9,P.wall);K.box(u-1,u,4,5,1,9,P.wall);K.box(u-1,u,-6,6,10,11,P.trim);K.box(u-1,u,0,0,9,9,P.light);}
    K.box(-31,31,-2,2,0,0,P.floor);K.barrel(30,0,1,'relic');return {H:13,boss:{u:0,v:0,y:1}};
   }
   case 'torii':{
    for(let u=-30;u<=18;u+=8)torii(K,u,0,4,9,'v');
    K.box(-32,30,-1,1,0,0,P.floor);K.box(23,31,-5,5,0,0,P.wood);K.frame(24,30,-4,4,1,5,P.wood);K.box(24,24,-1,1,1,3,AIR);K.gable('v',23,31,-5,5,6,P.roof,{end:P.wood});
    K.barrel(28,0,1,'relic');return {H:14,boss:{u:14,v:0,y:1}};
   }
   default:{ // peristyle
    for(let a=-14;a<=14;a+=4){for(const b of [-14,14]){K.box(a,a,b,b,1,7,P.pillar);K.box(b,b,a,a,1,7,P.pillar);}}
    K.frame(-15,15,-15,15,8,8,P.roof,3);K.frame(-15,15,-15,15,9,9,P.trim,1);K.box(-3,3,-3,3,1,1,P.trim);K.box(0,0,0,0,2,3,P.light);
    K.barrel(12,12,1,'relic');K.barrel(-12,12,1,'landmark');return {H:11,boss:{u:0,v:-6,y:1}};
   }
  }
 },
 town(K,P,R,V){
  const pick=(i,a,b)=>a+Math.floor(R(i)*(b-a+1));
  switch(V.form){
   case 'ring':{for(let i=0;i<8;i++){const a=i/8*TAU,u=Math.round(Math.cos(a)*18),v=Math.round(Math.sin(a)*18);house(K,P,u,v,3,3,4,{door:Math.abs(u)>Math.abs(v)?(u>0?'u-':'u+'):(v>0?'v-':'v+'),barrel:i%3===0});}
    roundTower(K,P,0,0,4,14,{roof:'cone'});return {H:24,boss:{u:0,v:-9,y:1}};}
   case 'towers':{for(const [u,v] of [[-14,-12],[14,-12],[-14,10],[2,14],[14,10]])house(K,P,u,v,4,3,4,{barrel:true});
    for(const [u,v] of [[-20,0],[20,0]])roundTower(K,P,u,v,4,18,{roof:'cone'});K.frame(-26,26,-20,20,1,3,P.wall);K.box(-1,1,-20,-20,1,3,AIR);return {H:28,boss:{u:0,v:0,y:1}};}
   case 'square':{K.box(-18,18,-18,18,0,0,P.trim);K.box(-14,14,-14,14,0,0,P.floor);K.cyl(0,0,4,1,2,P.alt,1);K.box(0,0,0,0,1,4,P.alt);K.box(0,0,0,0,5,5,P.light);
    for(const [u,v] of [[-12,-12],[12,-12],[-12,12],[12,12]]){K.box(u-2,u-2,v-2,v-2,1,3,FENCE);K.box(u+2,u+2,v-2,v-2,1,3,FENCE);K.box(u-2,u-2,v+2,v+2,1,3,FENCE);K.box(u+2,u+2,v+2,v+2,1,3,FENCE);K.box(u-3,u+3,v-3,v+3,4,4,WOOL);K.barrel(u,v,1,'landmark');}
    return {H:8,boss:{u:0,v:-7,y:1}};}
   case 'market':{K.box(-24,24,-3,3,0,0,P.trim);const cols=[M('red_wool'),M('yellow_wool'),M('blue_wool'),WOOL];
    for(let i=0;i<8;i++){const u=-21+i*6,v=i%2?8:-8;K.box(u-2,u-2,v-2,v-2,1,3,FENCE);K.box(u+2,u+2,v-2,v-2,1,3,FENCE);K.box(u-2,u-2,v+2,v+2,1,3,FENCE);K.box(u+2,u+2,v+2,v+2,1,3,FENCE);K.box(u-3,u+3,v-3,v+3,4,4,cols[i%4]);if(i%2===0)K.barrel(u,v,1,'landmark');}
    house(K,P,0,16,6,4,6,{barrel:true});return {H:14,boss:{u:0,v:0,y:1}};}
   case 'forge':{for(const [u,v] of [[-12,-10],[12,-10],[-12,10],[12,10]]){house(K,P,u,v,5,4,5,{barrel:true});K.box(u+3,u+4,v+2,v+3,1,11,P.dark);K.box(u-3,u-3,v,v,1,1,M('blast_furnace'));}
    K.box(-3,3,-3,3,0,0,P.dark);K.box(0,0,0,0,1,1,M('smithing_table'));return {H:12,boss:{u:0,v:-5,y:1}};}
   case 'graves':{for(let u=-18;u<=18;u+=4)for(let v=-16;v<=-4;v+=4){K.box(u,u,v,v,1,2,P.alt);K.box(u,u,v-1,v-1,0,0,P.earth);}
    K.frame(-7,7,4,14,1,7,P.wall);K.box(-7,7,4,14,8,8,P.alt);K.box(-1,1,4,4,1,4,AIR);K.pyr(0,9,7,5,9,P.roof,1);K.box(-1,1,9,11,1,1,P.trim);
    K.barrel(0,12,1,'relic');K.barrel(4,10,1,'relic');return {H:16,boss:{u:0,v:0,y:1}};}
   case 'street':{K.box(-26,26,-2,2,0,0,P.trim);for(let i=0;i<5;i++){const u=-22+i*11;house(K,P,u,-8,4,4,5,{door:'v+',barrel:i%2===0});house(K,P,u,8,4,4,5,{door:'v-',barrel:i%2===1});}
    return {H:12,boss:{u:0,v:0,y:1}};}
   case 'terraces':{K.box(-20,20,0,20,1,3,P.dark);K.box(-20,20,10,20,4,6,P.dark);K.ramp(-2,2,-3,-1,1,3,'v+',P.dark,{base:1});K.ramp(-2,2,7,9,4,6,'v+',P.dark,{base:4});
    for(const u of [-12,0,12])house(K,P,u,-8,4,3,4,{barrel:u===0});for(const u of [-12,12])house(K,P,u,4,4,3,4);
    K.box(-16,16,12,18,6,6,P.floor);for(const u of [-12,12]){K.box(u-4,u+4,12,18,7,7,P.floor);}house(K,P,0,15,6,3,5,{barrel:true});
    K.barrel(12,4,4,'landmark');return {H:16,boss:{u:0,v:-15,y:1}};}
   case 'hidden':{for(const [u,v] of [[-10,-8],[10,-8],[0,10]])house(K,P,u,v,4,3,4,{barrel:true});for(const [u,v] of [[-16,6],[16,6],[0,-16],[-18,-16],[18,-16]])tree(K,P,u,v,9,5);
    return {H:16,boss:{u:0,v:0,y:1}};}
   default:{ // ruined village
    const slots=[[-14,-12],[0,-14],[14,-12],[-15,4],[15,4],[-6,14],[8,14]];
    slots.forEach(([u,v],i)=>house(K,P,u,v,pick(i*3,3,4),3,pick(i*3+1,4,5),{barrel:i%3===0}));
    K.cyl(0,0,2,1,2,P.alt,1);K.box(0,0,0,0,0,0,P.dark);
    return {H:10,boss:{u:0,v:-4,y:1},ruin:{from:2,frac:.35,span:6}};
   }
  }
 },
 relic(K,P,R,V){
  switch(V.form){
   case 'ship':{
    K.ell(0,0,3,18,6,5,P.wood);K.ell(0,0,4,16,4,4,AIR);K.box(-15,15,-4,4,8,9,AIR);K.box(-14,14,-4,4,5,5,P.wood);
    K.box(-19,-17,0,0,4,7,P.wood);for(const u of [-7,5])K.box(u,u,0,0,6,24,LOG);K.box(-7,-7,-4,4,13,20,WOOL);K.box(5,5,-4,4,11,18,WOOL);
    K.box(-2,2,-1,1,1,4,AIR);K.box(-1,1,-7,-4,1,3,AIR);
    K.barrel(0,0,1,'relic');K.barrel(-8,0,6,'relic');return {H:26,boss:{u:0,v:-12,y:1},ruin:{from:6,frac:.18,span:12}};
   }
   case 'airship':{
    K.ell(0,0,5,16,8,4,WOOL);K.ell(0,0,5,14,6,2,AIR);K.box(-6,6,-3,3,1,4,P.wood);K.box(-5,5,-2,2,2,4,AIR);K.box(-1,1,-3,-3,2,3,AIR);
    for(const u of [-10,10])K.line(u,-6,u+3,-12,1,1,1,P.metal);
    K.barrel(0,0,2,'relic');return {H:12,boss:{u:0,v:-12,y:1}};
   }
   case 'bell':{
    for(const a of [-11,10])K.box(a,a+1,-1,1,1,24,P.wood);K.box(-11,11,-1,1,24,25,P.wood);
    K.dome(0,0,7,7,P.metal,1,1.5);K.box(0,0,0,0,19,23,M('iron_bars'));K.box(0,0,0,0,6,6,P.light);
    K.barrel(0,0,1,'relic');return {H:27,boss:{u:0,v:-11,y:1}};
   }
   case 'star':{
    K.cyl(0,0,17,1,1,P.earth,3);for(let k=1;k<=6;k++)K.cyl(0,0,15-2*k,1-k,0,AIR);K.cyl(0,0,15,0,0,AIR);
    for(let k=1;k<=6;k++)K.cyl(0,0,15-2*k,-k,-k,P.dark,2);
    K.ell(0,0,-3,4,4,4,M('obsidian'));K.pts([[0,-4,-3,-1,M('crying_obsidian')],[3,1,-4,-2,M('crying_obsidian')],[-3,2,-3,-2,M('magma')],[1,3,-2,-1,M('amethyst_block')]]);
    K.barrel(5,0,-4,'relic');K.barrel(-5,0,-4,'landmark');return {H:4,boss:{u:0,v:-8,y:-3}};
   }
   case 'gear':{
    K.vdisc('u',0,10,12,-1,1,P.metal,{t:3});K.box(-2,2,-1,1,8,12,P.metal);for(let i=0;i<4;i++){const a=i/4*Math.PI;K.line(Math.round(-Math.cos(a)*9),0,Math.round(Math.cos(a)*9),0,2,10,10,P.metal,{ye0:10+Math.round(-Math.sin(a)*9),ye1:10+Math.round(Math.sin(a)*9)});}
    for(let i=0;i<10;i++){const a=i/10*TAU,u=Math.round(Math.cos(a)*14),y=10+Math.round(Math.sin(a)*14);if(y>=1)K.box(u-1,u+1,-1,1,y-1,y+1,P.metal);}
    K.vdisc('u',17,5,6,2,3,P.accent,{t:2});K.box(-1,1,-1,1,10,10,P.light);
    K.barrel(-6,-4,1,'relic');K.barrel(6,-4,1,'landmark');return {H:26,boss:{u:0,v:-8,y:1}};
   }
   case 'ribs':{
    K.box(-18,18,0,0,3,4,BONE);for(let u=-14;u<=12;u+=4)K.vdisc('v',0,1,8-Math.abs(u)/4,u,u,BONE,{t:1,half:true});
    K.ell(-21,0,4,4,3,3,BONE);K.box(-24,-22,-1,1,4,5,AIR);K.line(18,0,26,0,1,2,3,BONE);
    K.barrel(0,0,1,'relic');return {H:11,boss:{u:0,v:-10,y:1}};
   }
   case 'sword':{
    K.box(-2,2,-1,1,-6,24,P.metal);K.box(-1,1,0,0,25,27,P.metal);K.box(-7,7,-2,2,28,29,P.trim);K.box(-1,1,-1,1,30,35,LOG);K.box(-2,2,-2,2,36,37,P.trim);K.box(0,0,-2,-2,36,36,P.light);
    K.cyl(0,0,6,1,1,P.dark,2);for(let i=0;i<8;i++){const a=i/8*TAU;K.box(Math.round(Math.cos(a)*7),Math.round(Math.cos(a)*7),Math.round(Math.sin(a)*7),Math.round(Math.sin(a)*7),1,2,P.alt);}
    K.barrel(3,3,1,'relic');return {H:39,boss:{u:0,v:-9,y:1}};
   }
   case 'shield':{
    K.vdisc('u',0,10,9,0,1,P.metal);K.vdisc('u',0,10,9,-1,-1,P.trim,{t:1});K.box(-1,1,-1,-1,4,16,P.accent);K.box(-6,6,-1,-1,9,11,P.accent);
    K.box(-6,-5,1,3,1,4,P.dark);K.box(5,6,1,3,1,4,P.dark);
    K.barrel(0,4,1,'relic');return {H:21,boss:{u:0,v:-8,y:1}};
   }
   case 'crown':{
    K.cyl(0,0,9,1,6,GOLD,2);K.cyl(0,0,9,3,3,P.accent,2);for(let i=0;i<8;i++){const a=i/8*TAU,u=Math.round(Math.cos(a)*9),v=Math.round(Math.sin(a)*9);K.box(u-1,u+1,v-1,v+1,7,11,GOLD);K.box(u,u,v,v,12,12,P.light);}
    K.box(-1,1,-10,-8,1,3,AIR);K.cyl(0,0,2,1,1,P.trim);
    K.barrel(0,0,2,'relic');K.barrel(3,3,1,'landmark');return {H:14,boss:{u:0,v:-3,y:1}};
   }
   default:{ // hourglass
    K.box(-9,9,-9,9,1,2,P.wood);K.box(-9,9,-9,9,22,23,P.wood);for(const [a,b] of [[-8,-8],[8,-8],[-8,8],[8,8]])K.box(a,a,b,b,3,21,P.wood);
    K.cone(0,0,7,3,11,P.glass,1);for(let k=0;k<9;k++)K.cyl(0,0,1+Math.round(k*.75),12+k,12+k,P.glass,1);K.cone(0,0,5,3,6,P.earth);K.box(0,0,0,0,7,11,P.earth);
    K.barrel(6,-6,3,'relic');return {H:25,boss:{u:0,v:-12,y:1}};
   }
  }
 },
 palace(K,P,R,V){
  switch(V.form){
   case 'palace':{
    K.frame(-16,16,-10,10,1,10,P.wall);K.win(-16,16,-10,10,4,6,P.glass,4);K.box(-16,16,-10,10,11,11,P.trim);K.dome(0,0,7,11,P.roof,1);K.box(0,0,0,0,19,21,P.light);
    for(const s of [-1,1]){K.frame(s>0?16:-28,s>0?28:-16,-7,7,1,7,P.alt);K.box(s>0?16:-28,s>0?28:-16,-7,7,8,8,P.trim);K.crenel(s>0?16:-28,s>0?28:-16,-7,7,9,P.trim);}
    K.box(-16,16,-10,10,0,0,P.floor);K.box(-2,2,-10,-10,1,5,AIR);K.ramp(-4,4,-13,-11,1,2,'v+',P.alt,{base:1});for(let u=-12;u<=12;u+=4)K.box(u,u,-12,-12,1,9,P.pillar);
    K.box(-16,-16,0,0,1,3,AIR);K.box(16,16,0,0,1,3,AIR);
    K.barrel(0,6,1,'relic');K.barrel(-22,0,1,'relic');K.barrel(22,0,1,'landmark');return {H:22,boss:{u:0,v:0,y:1}};
   }
   case 'pavilion':{
    let y=1;for(const [a,h] of [[9,6],[7,5],[5,4]]){K.frame(-a,a,-a,a,y,y+h-1,P.wood);K.box(-a,a,-a,a,y-1,y-1,P.floor);K.box(-a-2,a+2,-a-2,a+2,y+h,y+h,P.roof);K.frame(-a-3,a+3,-a-3,a+3,y+h-1,y+h-1,P.roof,1);y+=h+1;}
    K.box(-1,1,-9,-9,1,3,AIR);K.pyr(0,0,3,3,y,P.roof,1);K.spiral(0,0,0,1,1,y-2,P.alt,6);
    K.barrel(5,5,1,'relic');K.barrel(0,0,y-1,'relic');return {H:y+5,boss:{u:0,v:-14,y:1}};
   }
   case 'pagoda':{
    let y=1;for(let i=0;i<5;i++){const a=5-Math.floor(i/2);K.frame(-a,a,-a,a,y,y+3,i%2?P.wood:P.wall);K.box(-a-3,a+3,-a-3,a+3,y+4,y+4,P.roof);K.frame(-a-3,a+3,-a-3,a+3,y+3,y+3,P.roof,1);y+=5;}
    K.box(0,0,0,0,y,y+6,P.metal);K.box(-1,1,-5,-5,1,3,AIR);K.box(-4,4,-4,4,0,0,P.floor);
    K.barrel(2,2,1,'relic');return {H:y+8,boss:{u:0,v:-11,y:1}};
   }
   case 'castle':{
    K.pyr(0,0,15,13,1,P.dark,1,{ymax:6});K.ramp(-2,2,-21,-14,1,6,'v+',P.dark,{base:1});
    let y=7;for(const [a,b,h] of [[10,8,6],[8,6,5],[5,4,5]]){K.frame(-a,a,-b,b,y,y+h-1,WHITE);K.win(-a,a,-b,b,y+2,y+2,BLACK,3);K.box(-a-2,a+2,-b-2,b+2,y+h,y+h,P.roof);K.frame(-a-2,a+2,-b-2,b+2,y+h-1,y+h-1,P.roof,1);y+=h+1;}
    K.gable('u',-6,6,-5,5,y,P.roof);K.box(-1,1,-8,-8,7,9,AIR);K.box(-9,9,-7,7,6,6,P.floor);
    K.barrel(0,0,7,'relic');K.barrel(4,3,7,'landmark');return {H:y+7,boss:{u:0,v:-19,y:1}};
   }
   case 'vault':{
    K.frame(-10,10,-8,8,1,9,P.dark,2);K.box(-10,10,-8,8,10,10,P.trim);K.dome(0,0,6,10,P.glass,1);K.box(-1,1,-8,-7,1,4,AIR);K.box(-8,8,-6,6,0,0,P.trim);
    for(const [u,v] of [[-6,-4],[-6,4],[6,-4],[6,4],[0,5],[-3,5]])K.barrel(u,v,1,u===0||Math.abs(u)===6&&v>0?'relic':'landmark');
    for(const u of [-12,12])K.box(u,u,-10,-10,1,6,P.pillar);return {H:18,boss:{u:0,v:-13,y:1}};
   }
   case 'throne':{
    K.frame(-11,11,-24,24,1,12,P.wall);K.box(-11,11,-24,24,13,13,P.roof);K.gable('v',-12,12,-25,25,14,P.roof,{pitch:.6,end:P.wall});K.win(-11,11,-24,24,5,8,P.glass,4);
    K.box(-2,2,-22,22,0,0,M('red_wool'));for(let v=-20;v<=20;v+=5)for(const u of [-7,7])K.box(u,u,v,v,1,12,P.pillar);
    K.box(-3,3,19,23,1,2,P.trim);K.box(-1,1,22,23,3,6,GOLD);K.box(-2,2,-24,-24,1,5,AIR);
    K.barrel(-4,21,1,'relic');K.barrel(4,21,1,'relic');return {H:22,boss:{u:0,v:6,y:1}};
   }
   case 'garden':{
    K.maze({u0:-22,u1:22,v0:-22,v1:22,cs:11,hgt:3,b:P.leaf,...mazeWalls(4,R,2)});
    K.cyl(0,0,6,0,0,P.trim);pillarsRing(K,P,6,5,1,5,P.pillar);K.cyl(0,0,6,6,6,P.roof);K.cone(0,0,5,7,9,P.roof);
    K.barrel(0,0,1,'relic');K.barrel(-18,-18,1,'landmark');return {H:12,boss:{u:0,v:-3,y:1}};
   }
   case 'floating':{
    for(const [a,b] of [[-9,-9],[9,-9],[-9,9],[9,9]])K.cyl(a,b,2,1,15,P.pillar);
    K.box(-12,12,-12,12,15,16,P.floor);K.frame(-8,8,-8,8,17,22,P.wall);K.box(-8,8,-8,8,23,23,P.trim);K.dome(0,0,5,23,P.roof,1);K.box(-1,1,-8,-8,17,19,AIR);K.crenel(-12,12,-12,12,17,P.trim);
    roundTower(K,P,-17,-17,4,16,{roof:'crenel'});K.box(-14,-12,-17,-15,16,16,P.floor);K.box(-13,-12,-16,-16,17,17,AIR);
    K.barrel(0,0,17,'relic');K.barrel(3,3,17,'relic');return {H:30,boss:{u:0,v:0,y:1}};
   }
   case 'guest':{
    K.frame(-16,16,-16,16,1,9,P.wall);K.frame(-16,16,-16,16,1,9,P.wall,6);K.box(-16,16,-16,16,10,10,P.roof);K.box(-10,10,-10,10,10,10,AIR);K.frame(-16,16,-16,16,5,5,P.floor,6);
    K.win(-16,16,-16,16,3,3,P.glass,4);K.win(-16,16,-16,16,7,7,P.glass,4);K.box(-1,1,-16,-11,1,3,AIR);K.cyl(0,0,3,1,1,P.trim);K.box(0,0,0,0,2,3,P.light);
    K.ramp(-10,-10,-9,-6,1,4,'v+',P.alt,{base:1});
    K.barrel(12,12,1,'relic');K.barrel(-12,12,6,'relic');return {H:12,boss:{u:0,v:0,y:1}};
   }
   default:{ // detached palace
    K.frame(-7,7,-5,5,1,6,P.wood);K.gable('u',-8,8,-6,6,7,P.roof,{end:P.wood});K.box(-1,1,-5,-5,1,3,AIR);
    for(const [a,b] of [[-17,-12],[17,-12],[-17,12],[17,12]])squareTower(K,P,a,b,3,12,{roof:'pyr'});
    K.box(-14,-8,-1,1,0,0,P.wood);K.box(8,14,-1,1,0,0,P.wood);K.cyl(-17,0,4,0,0,P.trim,1);K.cyl(17,0,4,0,0,P.trim,1);
    K.barrel(0,0,1,'relic');K.barrel(-17,-12,13,'landmark');return {H:20,boss:{u:0,v:-11,y:1}};
   }
  }
 }
};

// ---- 100種 ----------------------------------------------------------------
const T=(id,name,arch,V)=>Object.freeze({id,name,arch,V:Object.freeze(V)});
export const STRONG_TYPES=Object.freeze([
 T('watchtower','見張り塔','tower',{n:1,r:5,H:22,roof:'crenel'}),
 T('twin_towers','双子塔','tower',{n:2,r:5,H:26,roof:'cone'}),
 T('spiral_tower','螺旋塔','tower',{n:1,r:6,H:34,roof:'cone',outer:true}),
 T('belfry','鐘楼','tower',{n:1,sq:true,r:5,H:24,roof:'gable',belfry:true}),
 T('mage_tower','魔導塔','tower',{n:1,r:6,H:32,roof:'cone',rings:true}),
 T('broken_tower','崩れ塔','tower',{n:1,r:6,H:30,roof:'crenel',ruin:.5}),
 T('lighthouse','大灯台','tower',{n:1,r:6,H:36,roof:'light'}),
 T('triple_towers','三連塔','tower',{n:3,r:4,H:22,roof:'crenel'}),
 T('needle_spire','尖塔','tower',{n:1,r:4,H:28,roof:'spire'}),
 T('clock_tower','古時計塔','tower',{n:1,sq:true,r:5,H:30,roof:'pyr',clock:true}),
 T('outpost','砦','fort',{hu:13,hv:13,h:6}),
 T('square_castle','方形城','fort',{hu:22,hv:22,h:9,keep:7,kh:14}),
 T('star_fort','八角要塞','fort',{shape:'oct',hu:22,hv:22,h:8}),
 T('round_castle','円形城','fort',{shape:'round',hu:20,hv:20,h:9,keep:6,kh:16}),
 T('double_castle','双郭城','fort',{hu:26,hv:26,h:6,inner:14,keep:5,kh:13}),
 T('hill_castle','山城','fort',{hu:16,hv:16,h:6,raise:6,keep:5,kh:11}),
 T('moat_castle','空堀の城','fort',{hu:18,hv:18,h:8,moat:true,keep:6,kh:12}),
 T('ruined_castle','廃城','fort',{hu:22,hv:22,h:9,keep:7,kh:14,ruin:.45}),
 T('border_gate','関所','fort',{shape:'pass',hu:32,hv:4,h:8}),
 T('great_keep','本丸','fort',{hu:22,hv:22,h:5,tiers:true}),
 T('colonnade_temple','列柱神殿','temple',{form:'columns'}),
 T('step_pyramid','階段ピラミッド','temple',{form:'pyramid'}),
 T('grand_shrine','大社','temple',{form:'shrine'}),
 T('tholos','円形神殿','temple',{form:'tholos'}),
 T('high_altar','祭壇台','temple',{form:'altar'}),
 T('sunken_temple','沈んだ神殿','temple',{form:'sunken'}),
 T('pylon_gate','双塔門','temple',{form:'pylon'}),
 T('moon_shrine','月の祠','temple',{form:'moon'}),
 T('observatory','天文台','temple',{form:'observatory'}),
 T('stone_circle','巨石環','temple',{form:'stones'}),
 T('round_arena','円形闘技場','arena',{R0:12,T:6}),
 T('square_arena','角闘技場','arena',{R0:12,T:5,square:true}),
 T('duel_ring','決闘場','arena',{R0:7,T:3,pillars:6}),
 T('colosseum','大コロッセオ','arena',{R0:16,T:9,wallH:8,windows:true}),
 T('trial_ring','試練の輪','arena',{R0:11,T:2,pillars:12,ring:true}),
 T('ruined_arena','崩れ闘技場','arena',{R0:12,T:6,ruin:.4}),
 T('royal_arena','天覧闘技場','arena',{R0:12,T:6,royal:true}),
 T('beast_pit','獣の檻','arena',{R0:13,T:5,cages:true}),
 T('sword_stage','剣の舞台','arena',{R0:11,T:4,stage:true,square:true}),
 T('sand_arena','砂の闘技場','arena',{R0:13,T:4,floor:'minecraft:sand'}),
 T('hedge_maze','生垣迷宮','maze',{N:9,h:4,b:'leaf'}),
 T('stone_maze','石の迷路','maze',{N:11,h:5}),
 T('ice_maze','氷の迷宮','maze',{N:9,h:5,b:M('packed_ice')}),
 T('crystal_maze','水晶迷宮','maze',{N:9,h:4,b:M('amethyst_block'),roof:M('tinted_glass')}),
 T('copper_maze','銅の迷路','maze',{N:9,h:4,b:M('cut_copper')}),
 T('dark_maze','闇の迷宮','maze',{N:11,h:4,b:M('deepslate_tiles'),roof:M('deepslate_tiles')}),
 T('sandstone_maze','砂岩迷宮','maze',{N:9,cs:5,h:6,b:M('cut_sandstone')}),
 T('moss_maze','苔の迷路','maze',{N:9,h:4,b:M('mossy_cobblestone'),floor:M('moss_block')}),
 T('bone_maze','骨の迷宮','maze',{N:9,h:5,b:BONE}),
 T('mirror_maze','鏡の迷宮','maze',{N:9,h:4,b:M('glass'),roof:M('smooth_quartz')}),
 T('standing_colossus','立像','colossus',{form:'stand',s:1.3}),
 T('seated_colossus','座像','colossus',{form:'seated'}),
 T('fallen_colossus','倒れた巨像','colossus',{form:'fallen'}),
 T('twin_colossi','双巨像','colossus',{form:'twin',s:.9}),
 T('giant_head','巨大な頭','colossus',{form:'head'}),
 T('arm_gate','腕の門','colossus',{form:'arms'}),
 T('sword_colossus','剣を掲げた巨像','colossus',{form:'sword',s:1}),
 T('beast_colossus','獣の巨像','colossus',{form:'beast'}),
 T('praying_colossus','祈りの像','colossus',{form:'pray',s:1.3}),
 T('samurai_colossus','鎧武者','colossus',{form:'samurai',s:1.2}),
 T('aqueduct','水道橋','gallery',{form:'aqueduct'}),
 T('grand_hall','大回廊','gallery',{form:'hall'}),
 T('stone_avenue','列石道','gallery',{form:'avenue'}),
 T('triumph_arch','凱旋門','gallery',{form:'triumph'}),
 T('double_arches','二重アーチ','gallery',{form:'double'}),
 T('skyway','空中回廊','gallery',{form:'skyway'}),
 T('broken_aqueduct','崩れ水道','gallery',{form:'aqueduct',ruin:.45}),
 T('gate_row','門の並び','gallery',{form:'gates'}),
 T('torii_path','鳥居の道','gallery',{form:'torii'}),
 T('peristyle','柱廊','gallery',{form:'peristyle'}),
 T('ruined_village','廃村','town',{form:'ruins'}),
 T('ring_village','円形集落','town',{form:'ring'}),
 T('tower_town','塔の街','town',{form:'towers'}),
 T('stone_square','石畳の広場','town',{form:'square'}),
 T('old_market','市場跡','town',{form:'market'}),
 T('forge_town','鍛冶町','town',{form:'forge'}),
 T('graveyard','墓所','town',{form:'graves'}),
 T('craft_street','職人街','town',{form:'street'}),
 T('terrace_village','段々集落','town',{form:'terraces'}),
 T('hidden_village','隠れ里','town',{form:'hidden'}),
 T('stranded_ship','座礁船','relic',{form:'ship'}),
 T('airship_wreck','飛行船の残骸','relic',{form:'airship'}),
 T('giant_bell','巨大な鐘','relic',{form:'bell'}),
 T('fallen_star','落ちた星','relic',{form:'star'}),
 T('giant_gear','巨大な歯車','relic',{form:'gear'}),
 T('fossil_ribs','化石の肋骨','relic',{form:'ribs'}),
 T('giant_sword','大地の剣','relic',{form:'sword'}),
 T('giant_shield','巨人の盾','relic',{form:'shield'}),
 T('giant_crown','落ちた王冠','relic',{form:'crown'}),
 T('hourglass','大砂時計','relic',{form:'hourglass'}),
 T('palace','宮殿','palace',{form:'palace'}),
 T('pavilion','楼閣','palace',{form:'pavilion'}),
 T('pagoda','五重塔','palace',{form:'pagoda'}),
 T('castle_keep','天守閣','palace',{form:'castle'}),
 T('treasure_hall','宝物殿','palace',{form:'vault'}),
 T('throne_hall','王の間','palace',{form:'throne'}),
 T('garden_palace','庭園宮','palace',{form:'garden'}),
 T('floating_palace','浮遊宮','palace',{form:'floating'}),
 T('guest_house','迎賓館','palace',{form:'guest'}),
 T('detached_palace','離宮','palace',{form:'detached'})
]);
// 系統の呼び名と、そこに湧く専用ボスの系統キー
export const STRONG_ARCHES=Object.freeze({tower:'塔',fort:'城塞',temple:'神殿',arena:'闘技場',maze:'迷宮',colossus:'巨像',gallery:'回廊',town:'集落',relic:'遺物',palace:'宮殿'});

// 1種を建てる（ローカル座標の設計図）。rand(i) は 0..1
export function blueprint(type,r,rand){
 const P=PALETTES[r]??PALETTES[0],K=kit(),V={...type.V};
 if(V.b==='leaf')V.b=P.leaf;
 const out=BUILD[type.arch](K,P,rand,V);
 // 足場（広場）は部品の外枠から：一番外側の部品より 2 ブロック広く
 let hu=0,hv=0;for(const o of K.ops){hu=Math.max(hu,Math.abs(o.bb[0]),Math.abs(o.bb[1]));hv=Math.max(hv,Math.abs(o.bb[2]),Math.abs(o.bb[3]));}
 hu=Math.max(hu,Math.abs(out.boss.u)+3);hv=Math.max(hv,Math.abs(out.boss.v)+3);
 hu=Math.ceil(Math.min(hu,44))+2;hv=Math.ceil(Math.min(hv,44))+2;
 K.ops.unshift({k:'box',u0:-hu,u1:hu,v0:-hv,v1:hv,y0:0,y1:0,b:P.floor,bb:[-hu,hu,-hv,hv]});
 const ruin=out.ruin?{...out.ruin,seed:Math.floor(rand(97)*1e6)}:undefined;
 return {ops:K.ops,barrels:K.barrels,boss:standOn(K.ops,out.boss,ruin,hu,hv),H:out.H,ruin,hu,hv};
}
// 主が立てる場所（足元が固く、足と頭が空いている）を、決めた場所の近くから探す
function standOn(ops,boss,ruin,hu,hv){
 const at=(runs,y)=>{for(const [a,b,k] of runs??[])if(y>=a&&y<=b)return k;return y<=0?'ground':AIR;};
 const ok=(runs,y)=>at(runs,y-1)!==AIR&&at(runs,y)===AIR&&at(runs,y+1)===AIR&&at(runs,y+2)===AIR;
 // 同じ高さで横にずらすのを先に（柱や灯りの上に乗らないように）
 for(const dys of [[0],[1,-1],[2,-2,3,4]])for(let d=0;d<=6;d++)for(let du=-d;du<=d;du++)for(let dv=-d;dv<=d;dv++){
  if(Math.max(Math.abs(du),Math.abs(dv))!==d)continue;
  const u=boss.u+du,v=boss.v+dv;if(Math.abs(u)>hu-1||Math.abs(v)>hv-1)continue;
  const runs=paintColumn(ops,u,v,ruin);
  for(const dy of dys)if(ok(runs,boss.y+dy))return {u,v,y:boss.y+dy};
 }
 return boss;
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius),
// fresh(r,x0,z0,x1,z1)（まだ一度も作られていない土地か。既存ワールドの継ぎ目よけ）
export function createStrongholds({hash,base,clear,level,avoid=()=>false,fresh=()=>true,maxY=150}){
 const cells=new Map();
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  let v;
  // 1つの格子で3か所まで試す（水の上・ほかと重なる所は、場所を変えてもう一度）
  if(STRONG_REALMS.includes(r)&&hash(gx,gz,r,9701)<.7)for(let k=0;k<3&&!v;k++){
   const type=STRONG_TYPES[(Math.floor(hash(gx,gz,r,9703)*STRONG_TYPES.length)+k*37)%STRONG_TYPES.length];
   const x=Math.round((gx+.2+hash(gx,gz,r,9705+k*40)*.6)*STRONG_CELL),z=Math.round((gz+.2+hash(gx,gz,r,9707+k*40)*.6)*STRONG_CELL);
   const rand=i=>hash(gx*31+i,gz*17-i*3,r,9709);
   const G=base(r,x,z),W=level(r),top=r===5?118:maxY;
   if(G>0&&(W===null||G>=W+3)){
    const bp=blueprint(type,r,rand),reach=Math.max(bp.hu,bp.hv);
    if(G+bp.H<=top&&!avoid(r,x,z,reach+10)){
     // 斜面がきつすぎる所は避ける（四隅と中心の高さの差）
     let lo=G,hi=G;for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const h=base(r,x+a*bp.hu,z+b*bp.hv);lo=Math.min(lo,h);hi=Math.max(hi,h);}
     if(hi-lo<=22&&lo>0&&(W===null||lo>=W+1)&&clear(r,x,z,reach+4)&&fresh(r,x-reach-12,z-reach-12,x+reach+12,z+reach+12,`${r}_${gx}_${gz}`)){
      const rot=Math.floor(hash(gx,gz,r,9711)*4)%4;
      v={r,gx,gz,x,z,G,rot,type:type.id,arch:type.arch,typeName:type.name,name:`${STRONG_PREFIX[r]}${type.name}`,id:`${r}:${x},${z}`,...bp,reach};
     }
    }
   }
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 // ローカル↔世界。rot は 90 度ずつ
 const toLocal=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;switch(c.rot){case 1:return [dz,-dx];case 2:return [-dx,-dz];case 3:return [-dz,dx];default:return [dx,dz];}};
 const toWorld=(c,u,v)=>{switch(c.rot){case 1:return {x:c.x-v,z:c.z+u};case 2:return {x:c.x-u,z:c.z-v};case 3:return {x:c.x+v,z:c.z-u};default:return {x:c.x+u,z:c.z+v};}};
 function near(r,x,z,margin=10){
  if(!STRONG_REALMS.includes(r))return undefined;
  const gx=Math.floor(x/STRONG_CELL),gz=Math.floor(z/STRONG_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+margin&&Math.abs(c.z-z)<=c.reach+margin)return c;}
  return undefined;
 }
 // 地面：建物の足場は G で平らに、外の 8 ブロックでもとの地面へなじませる
 function shape(r,x,z,h){
  if(h<0)return h;
  const c=near(r,x,z);if(!c)return h;
  const [u,v]=toLocal(c,x,z),d=Math.max(Math.abs(u)-c.hu,Math.abs(v)-c.hv,0);
  if(d<=0)return c.G;if(d>=9)return h;
  const t=(d)/9,w=t*t*(3-2*t);return Math.round(c.G*(1-w)+h*w);
 }
 // 列：{parts:[[y0,y1,block]], barrels:[{y,grade}], site}（y は絶対値）
 function column(r,x,z){
  const c=near(r,x,z,0);if(!c)return undefined;
  const [u,v]=toLocal(c,x,z);if(Math.abs(u)>c.hu||Math.abs(v)>c.hv)return undefined;
  const runs=paintColumn(c.ops,u,v,c.ruin),barrels=[];
  for(const b of c.barrels)if(b.u===u&&b.v===v)barrels.push({y:c.G+b.y,grade:b.grade});
  if(!runs?.length&&!barrels.length)return undefined;
  return {parts:(runs??[]).map(([a,b,t])=>[c.G+a,c.G+b,t]),barrels,site:c};
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/STRONG_CELL);gx<=Math.floor(x1/STRONG_CELL);gx++)for(let gz=Math.floor(z0/STRONG_CELL);gz<=Math.floor(z1/STRONG_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 // ぬしの立ち位置（世界座標）と、宝の樽の位置
 const bossPoint=c=>{const p=toWorld(c,c.boss.u,c.boss.v);return {x:p.x,y:c.G+c.boss.y,z:p.z};};
 const barrelPoints=c=>c.barrels.map(b=>({...toWorld(c,b.u,b.v),y:c.G+b.y,grade:b.grade}));
 return {near,shape,column,within,bossPoint,barrelPoints,toLocal,toWorld};
}
