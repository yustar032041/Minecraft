// v10.0.0 超大建造物（全8界で24種・界ごとに3種）。
//  - どれも差し渡し 100〜150 ブロック・高さ 20〜55 ブロックの、ひとつの「場所」になる大きさ。
//  - それぞれに専用の主（hakkai:titan_lord_N）と配下（hakkai:titan_guard_N）がいる
//    （呼び出しと特技は structure_bosses.js、見た目は tools/build_titan_art.py）。
//  - まだ1チャンクも作られていない広い土地（建物の外へ 300 ブロック）にだけ置くので、
//    既存ワールドの作りかけの地形・建物とは決して重ならない。ほかの大建造物・大地形・小拠点は
//    こちらを避けて置かれる（どれも新しい土地でだけ動く）。
//  - 地下の界は地面の下へ掘り込み、空の界は自分の浮き島（または船体）ごと浮かぶ。
// 設計図は realm_blueprint.js の部品で書く（列ごとに塗るので、チャンクの順番に左右されない）。
import {AIR,kit,mazeWalls,paintColumn} from './realm_blueprint.js';
import {PALETTES,roundTower,squareTower,house,statue} from './realm_strongholds.js';

export const TITAN_CELL=640;
export const TITAN_MARGIN=300;
const M=id=>`minecraft:${id}`;
const BONE=M('bone_block'),WOOL=M('white_wool'),BLACK=M('black_terracotta'),FENCE=M('oak_fence');
const TAU=Math.PI*2;

// ---- 部品 ------------------------------------------------------------------
// 四角い本丸：厚さ2の壁・各階の床・窓・らせん階段（角）・入口・屋上
function keep(K,P,u0,u1,v0,v1,H,{step=7,roof='crenel',y0=0,door='v-'}={}){
 K.box(u0,u1,v0,v1,y0,y0,P.floor);
 K.frame(u0,u1,v0,v1,y0+1,y0+H,P.wall,2);K.frame(u0,u1,v0,v1,y0+1,y0+1,P.dark,2);
 for(let y=step;y<H;y+=step){K.box(u0+2,u1-2,v0+2,v1-2,y0+y,y0+y,P.floor);K.win(u0,u1,v0,v1,y0+y-4,y0+y-2,P.glass,4);K.frame(u0,u1,v0,v1,y0+y,y0+y,P.trim,1);}
 K.box(u0+2,u1-2,v0+2,v1-2,y0+H,y0+H,P.floor);
 const cu=Math.round((u0+u1)/2),cv=Math.round((v0+v1)/2),su=u0+5,sv=v1-5;
 if(door==='v-')K.box(cu-2,cu+2,v0-1,v0+2,y0+1,y0+5,AIR);else if(door==='v+')K.box(cu-2,cu+2,v1-2,v1+1,y0+1,y0+5,AIR);
 const top=y0+H+1;
 if(roof==='crenel')K.crenel(u0,u1,v0,v1,top,P.wall);
 else if(roof==='pyr')K.pyr(cu,cv,Math.ceil((u1-u0)/2)+1,Math.ceil((v1-v0)/2)+1,top,P.roof,1);
 K.box(su,su,sv,sv,y0+1,y0+H,P.pillar);K.spiral(su,sv,1,3,y0+1,y0+H,P.alt,7);
 return top;
}
// 台の上の小屋（y0 から）
function hut(K,P,cu,cv,w,d,h,y0){
 K.box(cu-w,cu+w,cv-d,cv+d,y0,y0,P.floor);K.frame(cu-w,cu+w,cv-d,cv+d,y0+1,y0+h,P.wood);
 K.win(cu-w,cu+w,cv-d,cv+d,y0+2,y0+2,P.glass,3);K.box(cu,cu,cv-d,cv-d,y0+1,y0+2,AIR);
 K.gable('u',cu-w-1,cu+w+1,cv-d-1,cv+d+1,y0+h+1,P.roof,{end:P.wood,pitch:.8});
}
// 空の界の浮き島（上が草の円盤、下へ細くなる岩）
function island(K,P,R,depth){
 for(let k=depth;k>=1;k--){const rr=Math.max(1,Math.round(R*Math.pow(1-k/(depth+1),.7)));K.cyl(0,0,rr,-k,-k,k<3?M('dirt'):k%5===0?P.alt:M('stone'));}
 K.cyl(0,0,R,0,0,M('grass_block'));
}
function ringPts(n,rad,phase=0){const out=[];for(let i=0;i<n;i++){const a=phase+i/n*TAU;out.push([Math.round(Math.cos(a)*rad),Math.round(Math.sin(a)*rad)]);}return out;}
// 縦の歯車：輪・こしき・十字の腕・歯（axis='u' は (u,y) 面で厚みは v の w0..w1）
function gear(K,axis,c,cy,R,w0,w1,b,hub){
 K.vdisc(axis,c,cy,R,w0,w1,b,{t:2});K.vdisc(axis,c,cy,2,w0,w1,hub);
 if(axis==='u'){K.box(c,c,w0,w1,cy-R+1,cy+R-1,b);K.box(c-R+1,c+R-1,w0,w1,cy,cy,b);}
 else{K.box(w0,w1,c,c,cy-R+1,cy+R-1,b);K.box(w0,w1,c-R+1,c+R-1,cy,cy,b);}
 for(const [a,y] of ringPts(Math.max(8,Math.round(R*1.1)),R+1)){if(cy+y<1)continue;if(axis==='u')K.box(c+a,c+a,w0,w1,cy+y,cy+y,b);else K.box(w0,w1,c+a,c+a,cy+y,cy+y,b);}
}
const G=(u,v,y)=>({u,v,y});

// ---- 24 の設計図。どれも (K,P,rand) → {H,deep?,boss,guards} ---------------------
const BUILD={
 // 草原 ----------------------------------------------------------------------
 castle(K,P){
  const R=50;K.box(-R,R,-R,R,0,0,P.floor);
  K.frame(-R,R,-R,R,1,13,P.wall,3);K.frame(-R,R,-R,R,1,2,P.dark,3);K.crenel(-R,R,-R,R,14,P.wall);K.crenel(-R+2,R-2,-R+2,R-2,14,P.wall);
  for(const [u,v] of [[-R,-R],[R,-R],[-R,R],[R,R],[0,R],[-R,0],[R,0]])roundTower(K,P,u,v,7,22,{roof:'cone',door:false});
  roundTower(K,P,-9,-R,5,20,{door:false});roundTower(K,P,9,-R,5,20,{door:false});K.box(-3,3,-R-1,-R+3,1,8,AIR);
  for(const [u,v] of [[-32,-26],[32,-26],[-32,28],[32,28]])house(K,P,u,v,6,4,6);
  K.line(0,-R+3,0,-15,5,0,0,P.alt);
  const top=keep(K,P,-16,16,-14,18,32);
  K.cyl(0,2,6,top,top+8,P.wall,1);K.cone(0,2,7,top+9,top+19,P.roof,1);
  K.barrel(10,-10,8,'guardian');K.barrel(10,12,15,'landmark');K.barrel(-8,-10,22,'guardian');K.barrel(0,14,29,'relic');K.barrel(-36,-36,1,'landmark');
  return {H:top+20,boss:G(-9,-8,top),guards:[G(-20,-30,1),G(20,-30,1),G(0,-36,1),G(-36,0,1),G(36,0,1),G(0,-6,8),G(6,6,15),G(-6,6,22)]};
 },
 windmill(K,P){
  K.cyl(0,0,44,0,0,P.floor);K.cyl(0,0,44,1,5,P.wall,2);
  for(const [a,b] of [[-3,3]])for(const s of [-1,1]){K.box(a,b,s*40,s*46,1,5,AIR);K.box(s*40,s*46,a,b,1,5,AIR);}
  const top=roundTower(K,P,0,0,11,44);
  for(const [u,v] of [[-30,-30],[30,-30],[-30,30],[30,30]]){
   roundTower(K,P,u,v,6,24,{roof:'cone'});
   K.line(Math.sign(u)*25,Math.sign(v)*25,Math.sign(u)*8,Math.sign(v)*8,3,21,21,P.wood);
   K.box(Math.sign(u)*8-1,Math.sign(u)*8+1,Math.sign(v)*8-1,Math.sign(v)*8+1,22,24,AIR);K.box(Math.sign(u)*26-1,Math.sign(u)*26+1,Math.sign(v)*26-1,Math.sign(v)*26+1,22,24,AIR);
  }
  const hy=34;K.vdisc('u',0,hy,3,-14,-12,P.wood);K.box(0,0,-13,-11,hy,hy,P.dark);
  for(const s of [1,-1]){K.line(-20,-15,20,-15,2,hy-20*s,hy-20*s+2,P.wood,{ye0:hy+20*s,ye1:hy+20*s+2});K.line(-19,-16,19,-16,1,hy-19*s+3,hy-19*s+6,WOOL,{ye0:hy+19*s-6,ye1:hy+19*s-3});}
  K.barrel(0,0,8,'landmark');K.barrel(3,0,15,'guardian');K.barrel(0,3,22,'landmark');K.barrel(-3,0,29,'guardian');K.barrel(0,-3,36,'relic');K.barrel(-30,-28,8,'landmark');K.barrel(30,32,8,'landmark');
  return {H:hy+23,boss:G(0,4,top),guards:[G(0,-20,1),G(20,0,1),G(-20,0,1),G(0,20,1),G(-30,-30,22),G(30,30,22),G(0,5,22)]};
 },
 henge(K,P){
  K.cyl(0,0,52,0,0,M('grass_block'));K.cyl(0,0,20,1,5,P.floor);K.cyl(0,0,20,5,5,P.alt,1);
  K.ramp(-3,3,-27,-20,1,5,'v+',P.alt);K.ramp(-3,3,20,27,1,5,'v-',P.alt);K.ramp(-27,-20,-3,3,1,5,'u+',P.alt);K.ramp(20,27,-3,3,1,5,'u-',P.alt);
  const inner=ringPts(12,30);for(const [u,v] of inner)K.box(u-1,u+1,v-1,v+1,1,20,P.alt);
  for(let i=0;i<inner.length;i++){const [a,b]=inner[i],[c,d]=inner[(i+1)%inner.length];K.line(a,b,c,d,3,21,22,P.wall);}
  const outer=ringPts(20,46,.1);for(const [u,v] of outer)K.box(u,u+1,v,v+1,1,12,P.wall);
  for(let i=0;i<outer.length;i+=2){const [a,b]=outer[i],[c,d]=outer[(i+1)%outer.length];K.line(a,b,c,d,2,13,13,P.wall);}
  K.box(-4,4,10,13,6,14,P.wall);K.box(-4,4,7,13,6,7,P.wall);K.box(-5,-4,7,13,6,9,P.trim);K.box(4,5,7,13,6,9,P.trim);
  statue(K,P,0,19,5,1.5,{arm:'up'});
  for(const s of [-1,1])for(const v of [-36,-46])statue(K,P,s*9,v,0,.6,{arm:'pray'});
  for(const [u,v] of ringPts(8,17,.2))K.box(u,u,v,v,6,6,P.light);
  K.barrel(0,9,6,'relic');K.barrel(-14,-14,1,'guardian');K.barrel(14,14,1,'guardian');K.barrel(-40,20,1,'landmark');
  return {H:48,boss:G(0,0,6),guards:[G(0,-24,1),G(24,0,1),G(-24,0,1),G(0,24,1),G(-36,-24,1),G(36,24,1),G(10,-10,6)]};
 },
 // 森 ------------------------------------------------------------------------
 worldtree(K,P){
  const LOG=M('dark_oak_log');K.cyl(0,0,40,0,0,P.earth);
  for(const [u,v] of ringPts(8,22,.3)){K.line(Math.round(u*.36),Math.round(v*.36),u,v,4,1,9,LOG,{ye0:1,ye1:2});}
  K.cyl(0,0,9,1,40,LOG);
  K.ell(0,0,46,30,30,9,P.leaf);K.cyl(0,0,16,41,47,AIR);
  K.cyl(0,0,6,1,39,AIR);K.cyl(0,0,6,0,0,P.floor);K.box(-1,1,-10,-6,1,4,AIR);
  K.cyl(0,0,22,18,18,P.wood,13);K.cyl(0,0,22,19,19,FENCE,1);K.box(-1,1,-10,-7,19,21,AIR);K.box(-1,1,7,10,19,21,AIR);K.box(-1,1,-23,-21,19,19,AIR);
  K.cyl(0,0,28,30,30,P.wood,19);K.cyl(0,0,28,31,31,FENCE,1);K.box(-10,-7,-1,1,31,33,AIR);K.box(7,10,-1,1,31,33,AIR);
  K.cyl(0,0,16,40,40,P.wood);K.cyl(0,0,16,41,41,FENCE,1);
  hut(K,P,0,-16,3,2,4,18);hut(K,P,0,16,3,2,4,18);hut(K,P,-20,0,2,3,4,30);hut(K,P,20,0,2,3,4,30);
  for(const [u,v] of ringPts(6,12))K.box(u,u,v,v,45,45,P.light);
  for(const [u,v] of [[-32,-30],[32,-30],[-32,30],[32,30]]){K.cyl(u,v,2,1,18,LOG);K.ell(u,v,20,8,8,5,P.leaf);}
  K.box(0,0,0,0,1,40,LOG);K.spiral(0,0,2,5,1,40,P.wood,8);
  K.barrel(-14,-4,19,'landmark');K.barrel(4,-24,31,'guardian');K.barrel(-10,8,41,'relic');K.barrel(-32,-26,1,'landmark');K.barrel(32,26,1,'landmark');
  return {H:56,boss:G(0,8,41),guards:[G(0,-26,1),G(26,0,1),G(-26,0,1),G(14,0,19),G(-14,6,19),G(0,22,31),G(-22,-6,31)]};
 },
 cathedral(K,P){
  K.box(-24,24,-56,54,0,0,P.floor);
  K.frame(-14,14,-40,30,1,24,P.wall,2);K.win(-14,14,-40,30,6,18,P.glass,6);K.frame(-14,14,-40,30,1,1,P.dark,2);
  K.gable('v',-15,15,-41,31,25,P.roof,{end:P.wall});
  for(let v=-32;v<=24;v+=8){K.box(-8,-7,v,v+1,1,24,P.pillar);K.box(7,8,v,v+1,1,24,P.pillar);}
  squareTower(K,P,-14,-44,6,40,{roof:'pyr'});squareTower(K,P,14,-44,6,40,{roof:'pyr'});
  K.box(-3,3,-42,-38,1,10,AIR);K.vdisc('u',0,17,5,-40,-40,P.glass);
  K.cyl(0,40,12,0,0,P.floor);K.cyl(0,40,12,1,20,P.wall,2);K.dome(0,40,12,20,P.roof,2);K.box(-8,8,28,32,1,16,AIR);
  K.box(-3,3,46,48,1,2,P.trim);K.box(0,0,47,47,3,3,P.light);
  for(let v=-32;v<=24;v+=8)for(const s of [-1,1]){K.line(s*14,v,s*22,v,1,18,20,P.alt,{ye0:1,ye1:3});K.box(s*22,s*23,v,v,1,4,P.alt);}
  for(let v=-36;v<=28;v+=8)K.box(0,0,v,v,1,1,P.light);
  K.barrel(-14,-44,8,'landmark');K.barrel(14,-44,15,'guardian');K.barrel(0,45,1,'relic');K.barrel(-11,0,1,'guardian');K.barrel(11,-20,1,'landmark');
  return {H:49,boss:G(0,38,1),guards:[G(0,-30,1),G(0,-10,1),G(0,10,1),G(-4,24,1),G(4,24,1),G(0,-50,1),G(-18,-50,1)]};
 },
 maze(K,P,rand){
  const N=9,cs=8,W=N*cs/2,walls=mazeWalls(N,rand,3);
  K.box(-W-6,W+6,-W-6,W+6,0,0,P.earth);
  K.maze({u0:-W,u1:W,v0:-W,v1:W,cs,hgt:9,b:P.leaf,...walls});K.maze({u0:-W,u1:W,v0:-W,v1:W,cs,hgt:2,b:P.alt,...walls});
  roundTower(K,P,0,0,5,26,{roof:'spire'});
  for(const [u,v] of ringPts(8,9,.4))K.box(u,u,v,v,1,3,P.pillar);
  for(const [u,v] of [[-W-3,-W-3],[W+3,-W-3],[-W-3,W+3],[W+3,W+3]])roundTower(K,P,u,v,4,16,{roof:'cone',door:false});
  const cells=[];for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(i<3||i>5||j<3||j>5)cells.push([-W+i*cs+4,-W+j*cs+4]);
  for(let k=0;k<12;k++){const [u,v]=cells[Math.floor(rand(40+k)*cells.length)%cells.length];K.box(u,u,v,v,1,1,P.light);}
  for(let k=0;k<5;k++){const [u,v]=cells[Math.floor(rand(70+k)*cells.length)%cells.length];K.barrel(u+1,v,1,k===0?'relic':k<3?'guardian':'landmark');}
  const gs=[];for(let k=0;k<7;k++){const [u,v]=cells[Math.floor(rand(90+k)*cells.length)%cells.length];gs.push(G(u,v,1));}
  return {H:42,boss:G(0,-8,1),guards:gs};
 },
 // 砂 ------------------------------------------------------------------------
 pyramid(K,P){
  K.box(-70,70,-64,52,0,0,P.earth);
  K.pyr(0,0,46,46,1,P.wall,1);
  for(const y of [10,20,30,40])K.pyr(0,0,47-y,47-y,y,P.alt,1,{ymax:y});
  K.box(-1,1,-1,1,46,48,P.light);
  K.box(-2,2,-47,-8,1,6,AIR);K.box(-4,4,-49,-46,1,9,P.pillar);K.box(-2,2,-49,-46,1,6,AIR);
  K.box(-12,12,-12,12,1,14,AIR);for(const s of [-1,1])for(const t of [-1,1])K.box(s*6,s*6,t*6,t*6,1,14,P.pillar);
  K.box(-1,1,-1,1,0,0,P.light);for(const s of [-1,1])for(const t of [-1,1])K.box(s*11,s*11,t*11,t*11,13,13,P.light);
  K.box(-2,2,6,10,1,2,P.accent);
  for(const s of [-1,1]){K.pyr(s*60,-20,10,10,1,P.alt,1);for(const v of [-52,-60])K.box(s*6,s*6+1,v,v+1,1,14,P.pillar),K.box(s*6,s*6+1,v,v+1,15,15,P.light);}
  K.barrel(-10,-10,1,'relic');K.barrel(10,10,1,'relic');K.barrel(10,-10,1,'guardian');K.barrel(-10,10,1,'guardian');K.barrel(-60,-32,1,'landmark');
  return {H:49,boss:G(0,-2,1),guards:[G(0,-30,1),G(0,-20,1),G(-8,-4,1),G(8,-4,1),G(-12,-56,1),G(12,-56,1),G(0,-62,1)]};
 },
 suntemple(K,P){
  K.box(-36,36,-60,46,0,0,P.floor);
  for(const s of [-1,1])K.pyr(s*14,-50,9,5,1,P.wall,1,{rise:4,ymax:26});
  K.box(-5,5,-52,-48,18,22,P.wall);K.box(-5,5,-52,-48,20,20,P.accent);
  for(let v=-42;v<=-2;v+=6)for(const u of [-30,-26,26,30])K.cyl(u,v,1,1,14,P.pillar);
  for(let u=-24;u<=24;u+=6)K.cyl(u,-42,1,1,14,P.pillar);
  K.frame(-31,31,-43,-1,15,15,P.alt,6);
  K.box(-28,28,2,40,1,22,P.wall);K.box(-26,26,4,38,1,20,AIR);K.win(-28,28,2,40,16,18,P.glass,5);
  for(let u=-20;u<=20;u+=8)for(let v=8;v<=32;v+=6)K.cyl(u,v,1,1,20,P.pillar);
  K.box(-4,4,1,4,1,12,AIR);K.box(-6,6,35,38,1,3,P.trim);K.box(0,0,36,36,4,5,P.light);
  for(const s of [-1,1])for(const v of [-30,-14]){K.ell(s*14,v,3,3,7,3,P.alt);K.box(s*14-2,s*14+2,v-10,v-6,4,9,P.alt);K.box(s*14-3,s*14+3,v-8,v-5,8,10,P.accent);}
  for(const s of [-1,1]){K.box(s*8,s*8+1,-58,-57,1,20,P.pillar);K.pyr(s*8,-58,1,1,21,P.light,1);}
  K.barrel(-24,6,1,'guardian');K.barrel(24,36,1,'guardian');K.barrel(0,37,1,'relic');K.barrel(-28,-40,1,'landmark');K.barrel(28,-4,1,'landmark');
  return {H:27,boss:G(0,24,1),guards:[G(0,-36,1),G(-14,-22,1),G(14,-22,1),G(-12,10,1),G(12,10,1),G(0,30,1),G(0,-56,1)]};
 },
 colossi(K,P){
  K.box(-38,38,-44,46,0,0,P.floor);
  K.box(-34,34,6,44,1,34,P.alt);K.box(-34,34,6,44,34,34,P.earth);K.frame(-34,34,6,44,12,12,P.dark,1);K.frame(-34,34,6,44,24,24,P.dark,1);
  K.box(-12,12,6,7,1,26,P.wall);K.box(-12,12,6,7,20,20,P.accent);
  K.box(-4,4,5,18,1,12,AIR);K.box(-16,16,16,38,1,18,AIR);
  for(const u of [-10,10])for(let v=20;v<=34;v+=7)K.cyl(u,v,1,1,18,P.pillar);
  K.box(-5,5,38,41,1,8,AIR);K.box(-2,2,40,41,1,2,P.trim);K.box(0,0,40,40,3,3,P.light);
  for(const s of [-1,1])statue(K,P,s*21,-3,0,1.5,{kneel:true,arm:'pray'});
  for(const [u,v] of [[-14,24],[14,24],[-14,34],[14,34]])K.box(u,u,v,v,17,17,P.light);
  for(const s of [-1,1])for(const v of [-38,-26,-14]){K.box(s*8,s*8+1,v,v+1,1,12,P.pillar);K.box(s*8,s*8+1,v,v+1,13,13,P.light);}
  K.barrel(-14,18,1,'guardian');K.barrel(14,36,1,'guardian');K.barrel(0,40,1,'relic');K.barrel(-30,-30,1,'landmark');
  return {H:35,boss:G(0,28,1),guards:[G(0,-20,1),G(-10,-34,1),G(10,-34,1),G(0,10,1),G(-12,26,1),G(12,26,1)]};
 },
 // 氷 ------------------------------------------------------------------------
 icepalace(K,P){
  K.cyl(0,0,56,0,0,P.floor);K.cyl(0,0,8,0,0,M('blue_ice'));
  K.cyl(0,0,22,1,12,P.wall,2);K.dome(0,0,22,12,P.roof,2);K.cyl(0,0,3,34,40,P.glass);K.cone(0,0,4,41,46,P.roof);
  for(const [a,b,c,d] of [[-3,3,-24,-19],[-3,3,19,24],[-24,-19,-3,3],[19,24,-3,3]])K.box(a,b,c,d,1,8,AIR);
  for(const [u,v] of ringPts(12,15,.26))K.box(u,u,v,v,1,12,P.pillar);
  for(const [u,v] of [[-34,-34],[34,-34],[-34,34],[34,34]]){roundTower(K,P,u,v,6,28,{roof:'spire'});K.line(Math.sign(u)*16,Math.sign(v)*16,Math.sign(u)*29,Math.sign(v)*29,7,1,8,P.wall);K.line(Math.sign(u)*16,Math.sign(v)*16,Math.sign(u)*29,Math.sign(v)*29,4,1,6,AIR);}
  for(const [u,v] of ringPts(12,46,.13))K.cone(u,v,3,1,14,M('packed_ice'));
  for(const [u,v] of ringPts(6,10))K.box(u,u,v,v,1,1,P.light);
  K.barrel(-34,-30,8,'guardian');K.barrel(34,38,15,'landmark');K.barrel(0,6,1,'relic');K.barrel(30,-34,22,'guardian');
  return {H:52,boss:G(0,-8,1),guards:[G(0,-30,1),G(0,30,1),G(-30,0,1),G(30,0,1),G(-10,8,1),G(10,8,1)]};
 },
 dragonbones(K,P){
  K.cyl(0,0,56,0,0,M('packed_ice'));K.cyl(0,0,30,0,0,M('ice'));
  K.line(0,-36,0,46,3,11,13,BONE,{ye0:4,ye1:5});
  for(let v=-26;v<=14;v+=4){const R=Math.round(14-Math.abs(v+6)/3);K.vdisc('u',0,1,R,v,v,BONE,{t:1,half:true});}
  K.line(0,-40,0,-28,3,10,12,BONE,{ye0:9,ye1:11});
  K.box(-5,5,-52,-40,8,15,BONE);K.box(-4,-2,-53,-51,12,13,AIR);K.box(2,4,-53,-51,12,13,AIR);K.box(-4,4,-58,-44,4,6,BONE);K.crenel(-4,4,-58,-52,7,BONE);
  for(const s of [-1,1]){K.line(s*4,-44,s*8,-36,1,15,16,BONE,{ye0:20,ye1:21});
   K.line(s*10,-18,s*46,-30,2,10,11,BONE,{ye0:3,ye1:4});K.line(s*46,-30,s*40,8,1,3,4,BONE,{ye0:1,ye1:2});K.line(s*30,-26,s*28,6,1,6,6,BONE,{ye0:1,ye1:1});
   K.line(s*10,-18,s*40,8,6,1,1,M('ice'));
   for(const v of [-16,20]){K.line(s*4,v,s*12,v+2,2,6,7,BONE,{ye0:1,ye1:2});}}
  for(const [u,v] of ringPts(14,50,.2))K.cone(u,v,2,1,10+((u*v)&3),M('blue_ice'));
  K.barrel(0,-6,1,'relic');K.barrel(-20,-12,1,'guardian');K.barrel(20,-12,1,'guardian');K.barrel(0,-56,1,'landmark');K.barrel(0,40,1,'landmark');
  return {H:22,boss:G(0,-6,1),guards:[G(0,-30,1),G(-8,0,1),G(8,0,1),G(-30,-20,1),G(30,-20,1),G(0,24,1)]};
 },
 frosttower(K,P){
  K.cyl(0,0,34,0,0,P.floor);K.cyl(0,0,32,1,4,P.wall,1);for(const s of [-1,1]){K.box(-2,2,s*30,s*34,1,4,AIR);K.box(s*30,s*34,-2,2,1,4,AIR);}
  K.cyl(0,0,12,1,46,P.wall,2);for(let y=9;y<46;y+=9)K.cyl(0,0,10,y,y,P.floor);K.cyl(0,0,11,46,46,P.floor);
  K.crenelc(0,0,12,47,P.wall);for(const [u,v] of ringPts(8,11))K.cone(u,v,2,47,54,M('blue_ice'));
  K.spiral(0,0,13,15,1,46,P.roof,18);
  for(let y=6;y<46;y+=9)for(const [u,v] of ringPts(4,12,.78))K.box(u,u,v,v,y,y+1,P.glass);
  K.box(-1,1,-13,-10,1,4,AIR);
  for(const [u,v] of [[-22,-22],[22,-22],[-22,22],[22,22]])K.cone(u,v,3,1,18,M('packed_ice'));
  K.box(0,0,0,0,1,46,P.pillar);K.spiral(0,0,1,3,1,46,P.alt,9);
  K.barrel(5,0,10,'landmark');K.barrel(0,5,19,'guardian');K.barrel(-5,0,28,'landmark');K.barrel(0,-5,37,'guardian');K.barrel(0,-6,47,'relic');
  return {H:55,boss:G(0,6,47),guards:[G(0,-20,1),G(20,0,1),G(-20,0,1),G(5,5,10),G(-5,5,19),G(5,-5,28),G(-5,-5,37)]};
 },
 // 雷 ------------------------------------------------------------------------
 skyfort(K,P){
  K.box(-40,40,-40,40,0,17,P.dark);K.frame(-40,40,-40,40,6,6,P.alt,1);K.frame(-40,40,-40,40,12,12,P.alt,1);
  K.ramp(-4,4,-62,-41,1,18,'v+',P.floor,{base:0,clear:4});K.box(-5,5,-62,-41,0,0,P.floor);
  K.box(31,41,-2,2,1,5,AIR);K.box(10,30,-8,8,1,8,AIR);K.box(20,20,0,0,8,8,P.light);
  K.frame(-36,36,-36,36,18,27,P.wall,2);K.crenel(-36,36,-36,36,28,P.wall);K.box(-3,3,-37,-34,18,23,AIR);
  for(const [u,v] of [[-36,-36],[36,-36],[-36,36],[36,36]]){roundTower(K,P,u,v,6,24,{roof:'cone',y0:17,door:false});K.box(u,u,v,v,53,56,M('lightning_rod'));}
  const top=keep(K,P,-14,14,-14,14,26,{y0:17});K.box(0,0,0,0,top,top+5,M('lightning_rod'));
  K.barrel(24,-6,1,'guardian');K.barrel(24,6,1,'guardian');K.barrel(10,10,25,'landmark');K.barrel(-10,-10,32,'guardian');K.barrel(0,10,39,'relic');
  return {H:57,boss:G(-6,-6,top),guards:[G(0,-50,1),G(0,-30,18),G(-24,-24,18),G(24,24,18),G(-24,24,18),G(20,0,1),G(0,-6,25)]};
 },
 lattice(K,P){
  K.box(-34,34,-34,34,0,0,P.floor);
  for(const su of [-1,1])for(const sv of [-1,1])K.line(su*16,sv*16,su*3,sv*3,3,1,4,P.metal,{ye0:46,ye1:49});
  for(const [y,a] of [[12,12],[24,9],[36,6]])K.frame(-a,a,-a,a,y,y,P.metal,1);
  K.box(-11,11,-11,11,18,18,P.floor);K.crenel(-11,11,-11,11,19,FENCE);K.box(-7,7,-7,7,34,34,P.floor);K.box(-3,3,-3,3,48,48,P.floor);
  K.box(0,0,0,0,49,54,M('lightning_rod'));
  for(const [u,v] of [[24,0],[-24,0],[0,24]]){const a=Math.abs(u)>0;keep(K,P,a?u-6:-6,a?u+6:6,a?-6:v-6,a?6:v+6,8,{step:9});}
  for(const [u,v] of [[-27,-27],[27,-27],[-27,27],[27,27]]){K.cyl(u,v,2,1,10,P.metal,1);K.box(u,u,v,v,11,13,M('lightning_rod'));}
  K.box(0,0,0,0,1,48,P.pillar);K.spiral(0,0,1,3,1,48,P.alt,8);
  K.barrel(8,8,19,'guardian');K.barrel(-5,5,35,'guardian');K.barrel(0,2,49,'relic');K.barrel(24,0,1,'landmark');K.barrel(-24,2,1,'landmark');
  return {H:55,boss:G(6,-6,19),guards:[G(0,-24,1),G(-16,0,1),G(16,0,1),G(-8,8,19),G(8,-8,19),G(4,4,35),G(0,30,1)]};
 },
 foundry(K,P){
  K.box(-42,42,-36,36,0,0,P.floor);
  K.box(-30,30,-16,16,1,20,P.wall);K.box(-28,28,-14,14,1,19,AIR);K.gable('u',-31,31,-17,17,21,P.roof,{end:P.wall,pitch:.6});
  K.win(-30,30,-16,16,8,14,P.glass,5);K.box(-4,4,-17,-14,1,8,AIR);
  for(let u=-24;u<=24;u+=12){K.cyl(u,24,4,1,40,P.dark,1);K.cyl(u,24,5,40,42,P.alt,1);K.box(u-1,u+1,16,20,1,6,P.dark);}
  for(let u=-20;u<=20;u+=10){K.box(u-3,u+3,8,13,1,6,P.dark);K.box(u-1,u+1,8,8,2,3,M('magma'));}
  K.box(-28,28,-2,2,13,13,P.metal);K.box(-24,-24,-10,-10,1,13,P.pillar);K.spiral(-24,-10,1,3,1,13,P.alt,6);
  for(const s of [-1,1]){K.box(s*33,s*41,-30,-8,1,10,P.wall);K.box(s*34,s*40,-29,-9,1,9,AIR);K.box(s*33,s*33,-20,-18,1,3,AIR);K.line(s*30,0,s*37,-8,2,12,12,P.metal);}
  K.ell(-36,24,0,5,5,4,M('blackstone'));K.ell(36,24,0,5,5,4,M('blackstone'));
  for(let u=-24;u<=24;u+=8)K.box(u,u,-13,-13,18,18,P.light);
  K.barrel(-22,10,1,'guardian');K.barrel(22,10,1,'guardian');K.barrel(0,0,14,'relic');K.barrel(37,-20,1,'landmark');K.barrel(-37,-20,1,'landmark');
  return {H:43,boss:G(0,-6,1),guards:[G(-14,-6,1),G(14,-6,1),G(0,6,1),G(-20,0,14),G(20,0,14),G(0,-26,1),G(37,-14,1)]};
 },
 // 地下（地面の下へ掘り込む） ----------------------------------------------------
 abyss(K,P){
  K.cyl(0,0,38,0,0,P.floor);
  K.cyl(0,0,36,-31,0,P.wall,2);K.cyl(0,0,34,-30,0,AIR);K.cyl(0,0,34,-31,-31,P.floor);
  K.box(-9,9,-20,20,-30,-10,P.wall);K.box(-7,7,-18,18,-30,-12,AIR);K.gable('v',-10,10,-21,21,-9,P.roof,{end:P.wall});
  K.box(-2,2,-21,-17,-30,-25,AIR);K.win(-9,9,-20,20,-24,-16,P.glass,4);K.box(-3,3,14,17,-30,-29,P.trim);K.box(0,0,15,15,-28,-28,P.light);
  for(const s of [-1,1]){K.cyl(s*6,-24,4,-30,10,P.wall,1);K.cone(s*6,-24,5,11,20,P.roof,1);}
  for(const [u,v] of ringPts(16,35))K.box(u,u,v,v,-16,-16,P.light);
  for(const [u,v] of ringPts(8,26,.3))K.cone(u,v,2,-30,-22,M('amethyst_block'));
  K.spiral(0,0,31,34,-30,0,P.floor,12);
  K.barrel(-5,6,-30,'guardian');K.barrel(5,-6,-30,'guardian');K.barrel(0,13,-30,'relic');K.barrel(-20,-14,-30,'landmark');K.barrel(20,14,-30,'landmark');
  return {H:21,deep:-31,boss:G(0,8,-30),guards:[G(0,-26,-30),G(-20,0,-30),G(20,0,-30),G(0,24,-30),G(-4,-8,-30),G(4,0,-30)]};
 },
 minecity(K,P){
  K.cyl(0,0,44,0,0,P.floor);
  const RR=[40,33,26,19,12];
  for(let k=0;k<5;k++){K.cyl(0,0,RR[k],-(k+1)*5,-(k+1)*5,P.floor);K.cyl(0,0,RR[k],-(k+1)*5+1,0,AIR);}
  K.ramp(-2,2,-41,-12,-25,0,'v-',P.floor,{clear:3});
  for(let k=0;k<4;k++){const mid=(RR[k]+RR[k+1])/2,y=-(k+1)*5;for(const [u,v] of ringPts(3,mid,.9+k)){if(Math.abs(u)<5&&v<0)continue;hut(K,P,u,v,2,2,3,y);}
   for(const [u,v] of ringPts(5,mid,.3+k*.5))K.cone(u,v,1,y+1,y+4,M('amethyst_block'));}
  K.cyl(0,0,3,-24,8,M('amethyst_block'));K.cone(0,0,4,9,16,M('amethyst_block'));K.cyl(0,0,1,-24,8,P.light);
  for(const s of [-1,1]){K.frame(s*40-2,s*40+2,-2,2,1,14,P.wood,1);K.vdisc('u',s*40,15,3,0,0,P.metal,{t:1});}
  K.barrel(-6,8,-24,'relic');K.barrel(8,-6,-24,'guardian');K.barrel(0,22,-15,'guardian');K.barrel(-30,0,-5,'landmark');K.barrel(30,4,-5,'landmark');
  return {H:17,deep:-25,boss:G(0,-8,-24),guards:[G(0,-36,-4),G(0,30,-9),G(-24,0,-14),G(16,0,-19),G(-8,0,-24),G(8,6,-24)]};
 },
 mushcastle(K,P){
  const STEM=M('mushroom_stem');K.cyl(0,0,42,0,0,M('mycelium'));
  K.cyl(0,0,38,1,7,STEM,2);K.box(-3,3,-40,-36,1,5,AIR);
  K.cyl(0,0,6,1,16,STEM,2);K.cyl(0,0,4,0,0,P.floor);K.box(-1,1,-7,-4,1,3,AIR);
  K.cyl(0,0,16,16,16,P.wood);K.dome(0,0,17,16,M('red_mushroom_block'),2,.55);
  for(const [u,v] of ringPts(6,11))K.box(u,u,v,v,17,17,M('shroomlight'));
  ringPts(6,26,.5).forEach(([u,v],i)=>{const h=9+(i%3)*2;K.cyl(u,v,2,1,h,STEM);K.dome(u,v,6,h,i%2?M('brown_mushroom_block'):M('red_mushroom_block'),0,.6);K.box(u,u,v,v,h,h,M('shroomlight'));});
  K.box(0,0,0,0,1,16,STEM);K.spiral(0,0,1,3,1,16,P.alt,7);
  K.barrel(-8,8,17,'relic');K.barrel(8,-8,17,'guardian');K.barrel(-30,0,1,'landmark');K.barrel(30,4,1,'guardian');
  return {H:26,boss:G(0,-9,17),guards:[G(0,-30,1),G(-20,-14,1),G(20,-14,1),G(0,30,1),G(-9,0,17),G(9,4,17)]};
 },
 // 空（浮き島ごと） --------------------------------------------------------------
 skycastle(K,P){
  island(K,P,46,22);
  K.cyl(0,0,40,1,10,P.wall,2);K.crenelc(0,0,40,11,P.wall);K.box(-3,3,-42,-37,1,7,AIR);
  for(const [u,v] of ringPts(6,40,Math.PI/6))roundTower(K,P,u,v,5,18,{roof:'cone',door:false});
  for(const [u,v] of [[-18,-18],[18,-18],[-18,18],[18,18]])roundTower(K,P,u,v,5,26,{roof:'cone'});
  const top=roundTower(K,P,0,0,9,32);K.cyl(0,0,4,top,top+8,P.wall,1);K.cone(0,0,5,top+9,top+17,P.roof,1);
  for(const [u,v] of ringPts(5,30,.4))K.ell(u,v,4,3,3,2,P.leaf);
  K.barrel(-18,-15,8,'guardian');K.barrel(18,21,15,'landmark');K.barrel(0,4,8,'landmark');K.barrel(3,0,22,'guardian');K.barrel(0,-5,top,'relic');
  return {H:top+18,deep:-22,boss:G(0,-6,top),guards:[G(0,-30,1),G(-28,0,1),G(28,0,1),G(0,28,1),G(-10,-10,1),G(10,10,1)]};
 },
 cloudtemple(K,P){
  island(K,P,42,18);
  K.box(-32,32,-22,22,1,1,P.floor);K.box(-31,31,-21,21,2,2,P.floor);K.box(-30,30,-20,20,3,3,P.floor);
  for(let u=-28;u<=28;u+=4)for(const v of [-18,18])K.box(u,u,v,v,4,20,P.pillar);
  for(let v=-14;v<=14;v+=4)for(const u of [-28,28])K.box(u,u,v,v,4,20,P.pillar);
  K.frame(-29,29,-19,19,21,22,P.wall,3);K.gable('u',-30,30,-20,20,23,P.roof,{end:P.wall,pitch:.6});
  K.box(-18,18,-10,10,4,20,P.wall);K.box(-16,16,-8,8,4,19,AIR);K.box(-3,3,-11,-9,4,12,AIR);
  statue(K,P,0,5,3,.7,{arm:'up'});
  for(const [u,v,y] of [[-46,0,-4],[46,6,-6],[0,-46,-3],[8,46,-7],[-30,-36,-10],[32,-34,-12]])K.ell(u,v,y,7,5,2,WOOL);
  K.barrel(-12,-5,4,'guardian');K.barrel(12,5,4,'guardian');K.barrel(-6,6,4,'relic');K.barrel(-26,-16,4,'landmark');
  return {H:36,deep:-18,boss:G(0,-4,4),guards:[G(0,-26,1),G(-24,0,4),G(24,0,4),G(-12,0,4),G(12,-2,4),G(0,26,1)]};
 },
 skyship(K,P){
  K.ell(0,0,0,12,46,10,P.wood);K.box(-13,13,-47,47,1,12,AIR);K.ell(0,0,0,10,44,8,AIR);
  K.ell(0,0,0,12,46,0,P.wood);K.line(0,-46,0,46,1,-11,-10,P.dark);
  K.ell(0,0,1,12,46,0,FENCE);K.ell(0,0,1,11,45,0,AIR);
  for(const v of [-24,0,22]){K.box(0,0,v,v,1,34,P.pillar);K.box(-9,9,v,v,30,30,P.wood);K.box(-11,11,v,v,18,18,P.wood);K.box(-9,9,v+1,v+1,19,29,WOOL);K.box(-8,8,v+1,v+1,8,17,WOOL);}
  K.box(-9,9,30,42,1,8,P.wall);K.box(-7,7,32,40,1,7,AIR);K.box(-1,1,29,32,1,3,AIR);K.box(-9,9,30,42,9,9,P.floor);K.crenel(-9,9,30,42,10,P.wood);
  K.line(0,-46,0,-54,2,2,4,P.accent,{ye0:6,ye1:8});K.vdisc('u',0,-4,5,47,48,P.metal,{t:1});
  for(const v of [-36,-12,12,28])for(const s of [-1,1])K.box(s*9,s*9,v,v,2,2,P.light);
  K.ramp(-1,1,-34,-27,-7,0,'v-',P.wood,{clear:2});K.box(-1,1,-33,-27,0,0,AIR);
  K.barrel(-4,36,1,'relic');K.barrel(4,38,1,'guardian');K.barrel(0,-20,-6,'guardian');K.barrel(-6,10,1,'landmark');
  return {H:35,deep:-11,boss:G(0,8,1),guards:[G(0,-34,1),G(-5,-12,1),G(5,12,1),G(0,26,1),G(0,36,10),G(-4,-2,1)]};
 },
 // 時 ------------------------------------------------------------------------
 clocktower(K,P){
  K.box(-36,36,-36,36,0,0,P.floor);
  const top=keep(K,P,-11,11,-11,11,40,{step:8,roof:'none'});
  for(const s of [-1,1]){K.vdisc('u',0,32,7,s*12,s*12,P.alt);K.vdisc('u',0,32,8,s*13,s*13,P.metal,{t:1});K.box(0,0,s*13,s*13,32,38,BLACK);K.line(0,s*13,5,s*13,1,32,32,BLACK,{ye0:34,ye1:34});
   K.vdisc('v',0,32,7,s*12,s*12,P.alt);K.vdisc('v',0,32,8,s*13,s*13,P.metal,{t:1});K.box(s*13,s*13,0,0,32,38,BLACK);K.line(s*13,0,s*13,-5,1,32,32,BLACK,{ye0:30,ye1:30});}
  K.pyr(0,0,12,12,top,P.roof,1);K.box(0,0,0,0,top+13,top+16,P.metal);
  for(const [u,v] of [[-26,-26],[26,-26],[-26,26],[26,26]]){gear(K,'u',u,8,6,v,v+1,P.metal,P.dark);}
  for(const [u,v] of ringPts(12,32,.26)){K.box(u,u,v,v,1,8,P.pillar);K.box(u,u,v,v,9,9,P.light);}
  K.barrel(6,-6,9,'landmark');K.barrel(-6,6,17,'guardian');K.barrel(6,6,25,'guardian');K.barrel(-4,-6,33,'relic');K.barrel(-26,-22,1,'landmark');
  return {H:top+17,boss:G(4,0,33),guards:[G(0,-24,1),G(24,0,1),G(-24,0,1),G(0,24,1),G(4,-4,9),G(-4,4,17),G(4,4,25)]};
 },
 gearhall(K,P){
  K.box(-40,40,-46,40,0,0,P.floor);
  K.box(-26,26,-30,30,1,24,P.wall);K.box(-24,24,-28,28,1,23,AIR);K.box(-20,20,-24,24,24,24,P.glass);K.crenel(-26,26,-30,30,25,P.wall);
  K.win(-26,26,-30,30,8,16,P.glass,6);K.box(-4,4,-31,-28,1,10,AIR);
  for(const s of [-1,1])for(const c of [-12,12])gear(K,'v',c,12,9,s*23,s*22,P.metal,P.dark);
  gear(K,'u',0,20,18,-39,-37,P.metal,P.dark);K.box(-1,1,-36,-30,19,21,P.dark);
  K.box(0,0,0,0,10,23,M('iron_chain'));K.box(-2,2,-1,1,6,9,P.metal);
  for(const [u,v] of [[-18,-20],[18,-20],[-18,20],[18,20]])K.box(u,u,v,v,1,1,P.light);
  K.barrel(-20,24,1,'guardian');K.barrel(20,24,1,'guardian');K.barrel(0,26,1,'relic');K.barrel(-34,-40,1,'landmark');
  return {H:41,boss:G(0,10,1),guards:[G(0,-20,1),G(-14,-8,1),G(14,-8,1),G(-14,14,1),G(14,14,1),G(0,-42,1)]};
 },
 arcade(K,P){
  K.box(-54,54,-54,54,0,0,P.floor);K.cyl(0,0,12,0,0,M('chiseled_tuff'),1);K.cyl(0,0,26,0,0,P.accent,1);K.cyl(0,0,40,0,0,P.accent,1);
  for(const [R,h] of [[18,10],[32,13],[46,16]]){
   for(const s of [-1,1]){K.arch('u',-R,R,s*R-1,s*R+1,1,h,8,P.wall,{pw:2,th:2});K.arch('v',s*R-1,s*R+1,-R,R,1,h,8,P.wall,{pw:2,th:2});}
   K.crenel(-R-1,R+1,-R-1,R+1,h+1,P.trim);
  }
  K.box(-3,3,-3,3,1,30,P.alt);K.pyr(0,0,3,3,31,P.metal,1);K.box(0,0,0,0,35,38,P.light);
  for(const [u,v] of ringPts(12,9))K.line(0,0,u,v,1,0,0,P.metal);
  K.barrel(-17,-17,1,'guardian');K.barrel(31,31,1,'guardian');K.barrel(0,-6,1,'relic');K.barrel(-45,45,1,'landmark');K.barrel(45,-45,1,'landmark');
  return {H:39,boss:G(0,-8,1),guards:[G(0,-25,1),G(25,0,1),G(-25,0,1),G(0,39,1),G(-39,-39,1),G(39,10,1)]};
 }
};

// id, 名前, 界, 設計図, 主の名前, 配下の名前, 主の特技（3つ）
const T=(id,name,r,build,lord,guard,skills)=>Object.freeze({id,name,r,build,lord,guard,skills:Object.freeze(skills)});
export const TITAN_TYPES=Object.freeze([
 T('castle','天風の大城塞',0,'castle','天風城の覇王','城塞の重装兵',['slam','charge','summon']),
 T('windmill','風車の巨塔群',0,'windmill','風車塔の機巧主','風切りの槍兵',['vortex','beam','barrage']),
 T('henge','巨人王の円卓',0,'henge','巨人王','巨石の番人',['quake','slam','meteor']),
 T('worldtree','千年樹の空中都市',1,'worldtree','千年樹の森王','樹上の守り人',['summon','nova','vortex']),
 T('cathedral','苔むす大伽藍',1,'cathedral','苔衣の大司教','苔むす聖騎士',['beam','nova','summon']),
 T('maze','霧の古代樹迷宮',1,'maze','迷宮の霧鹿王','迷い霧の狩人',['blink','charge','quake']),
 T('pyramid','太陽王の大ピラミッド',2,'pyramid','甦りし太陽王','包帯の墓守',['meteor','summon','beam']),
 T('suntemple','砂海の巨大神殿',2,'suntemple','砂海の獅子神','神殿の砂槍兵',['charge','quake','vortex']),
 T('colossi','蜃気楼の双巨像殿',2,'colossi','蜃気楼の双子神','陽炎の幻兵',['blink','barrage','nova']),
 T('icepalace','氷晶の大宮殿',3,'icepalace','氷晶の女帝','氷晶の近衛',['barrage','nova','guard']),
 T('dragonbones','凍てつく巨竜の骸',3,'dragonbones','甦りし氷骨竜','霜骨の徒',['charge','meteor','quake']),
 T('frosttower','霜の螺旋大塔',3,'frosttower','霜塔の大魔導','霜の見習い術士',['beam','meteor','blink']),
 T('skyfort','雷鳴の天空砦',4,'skyfort','雷鳴砦の将軍','雷槍の砦兵',['charge','slam','barrage']),
 T('lattice','避雷の巨大塔',4,'lattice','避雷塔の雷神機','雷の小機兵',['meteor','beam','vortex']),
 T('foundry','黒鉄の大工廠',4,'foundry','黒鉄の鍛冶王','工廠の鉄人形',['slam','quake','guard']),
 T('abyss','深淵の地下大聖堂',5,'abyss','深淵の司祭長','深淵の信徒',['vortex','beam','summon']),
 T('minecity','晶の大坑道都市',5,'minecity','晶脈の坑夫王','晶をまとう坑夫',['quake','barrage','slam']),
 T('mushcastle','茸の大王城',5,'mushcastle','茸の大王','茸の兵隊',['nova','summon','slam']),
 T('skycastle','天空の浮遊城',6,'skycastle','浮遊城の天騎士王','天空の衛兵',['charge','blink','barrage']),
 T('cloudtemple','雲海の大神殿',6,'cloudtemple','雲海の大天使','雲の神官兵',['beam','meteor','nova']),
 T('skyship','天翔ける巨艦',6,'skyship','天空艦の提督','空賊の切り込み兵',['barrage','charge','summon']),
 T('clocktower','大時計塔',7,'clocktower','大時計の刻守','秒針の衛兵',['blink','vortex','beam']),
 T('gearhall','時の大歯車殿',7,'gearhall','歯車殿の大機神','歯車の自動兵',['slam','barrage','quake']),
 T('arcade','終わりなき回廊',7,'arcade','回廊の無限者','回廊の影兵',['blink','meteor','nova'])
]);
export const TITAN_COUNT=TITAN_TYPES.length;
export const titanTypesOf=r=>TITAN_TYPES.map((t,i)=>({...t,index:i})).filter(t=>t.r===r);

// 主が立てる場所（足元が固く、足と頭が空いている）を、決めた場所の近くから探す
function standOn(ops,p,hu,hv){
 const at=(runs,y)=>{for(const [a,b,k] of runs??[])if(y>=a&&y<=b)return k;return y<=0?'ground':AIR;};
 const ok=(runs,y)=>at(runs,y-1)!==AIR&&at(runs,y)===AIR&&at(runs,y+1)===AIR&&at(runs,y+2)===AIR;
 for(const dys of [[0],[1,-1],[2,-2,3,4]])for(let d=0;d<=6;d++)for(let du=-d;du<=d;du++)for(let dv=-d;dv<=d;dv++){
  if(Math.max(Math.abs(du),Math.abs(dv))!==d)continue;
  const u=p.u+du,v=p.v+dv;if(Math.abs(u)>hu-1||Math.abs(v)>hv-1)continue;
  const runs=paintColumn(ops,u,v);
  for(const dy of dys)if(ok(runs,p.y+dy))return {u,v,y:p.y+dy};
 }
 return p;
}
// 設計図を組む（界ごとの石材で）
export function titanBlueprint(index,rand=()=>.5){
 const type=TITAN_TYPES[index],P=PALETTES[type.r]??PALETTES[0],K=kit();
 const out=BUILD[type.build](K,P,rand);
 let hu=0,hv=0;for(const o of K.ops){if(!Number.isFinite(o.bb[0]))continue;hu=Math.max(hu,Math.abs(o.bb[0]),Math.abs(o.bb[1]));hv=Math.max(hv,Math.abs(o.bb[2]),Math.abs(o.bb[3]));}
 hu=Math.ceil(Math.min(hu,80))+1;hv=Math.ceil(Math.min(hv,80))+1;
 return {ops:K.ops,barrels:K.barrels,boss:standOn(K.ops,out.boss,hu,hv),guards:out.guards.map(g=>standOn(K.ops,g,hu,hv)),H:out.H,deep:out.deep??0,hu,hv};
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius), fresh(r,x0,z0,x1,z1,id)
export function createTitans({hash,base,clear,level,avoid=()=>false,fresh=()=>true,maxY=150}){
 const cells=new Map(),plans=new Map();
 const plan=i=>{if(!plans.has(i))plans.set(i,titanBlueprint(i,k=>((Math.sin(i*97.13+k*12.9898)*43758.5453)%1+1)%1));return plans.get(i);};
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  let v;const types=titanTypesOf(r);
  if(types.length&&hash(gx,gz,r,9801)<.85)for(let k=0;k<6&&!v;k++){
   const type=types[(Math.floor(hash(gx,gz,r,9803)*types.length)+k)%types.length],bp=plan(type.index);
   const x=Math.round((gx+.22+hash(gx,gz,r,9805+k*40)*.56)*TITAN_CELL),z=Math.round((gz+.22+hash(gx,gz,r,9807+k*40)*.56)*TITAN_CELL);
   const G0=base(r,x,z),W=level(r),top=r===5?118:maxY,reach=Math.max(bp.hu,bp.hv);
   // 足場の高さ F：もとの地面 G0 から上下 14 ブロックまでなら、水辺より上・天井より下へずらしてよい
   const F=Math.min(Math.max(G0,W===null?50:W+3,46-bp.deep),top-bp.H);
   if(!(G0>0&&Math.abs(F-G0)<=14&&F>0))continue;
   const G=F;
   if(avoid(r,x,z,reach+12))continue;
   // 地面のでこぼこ：四隅と辺の中ほど（空の界の空中は数えない）
   let lo=G0,hi=G0,bad=false;
   for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1],[-1,0],[1,0]]){const h=base(r,x+a*bp.hu,z+b*bp.hv);if(h<0){if(r!==6)bad=true;continue;}lo=Math.min(lo,h);hi=Math.max(hi,h);}
   if(bad||hi-lo>42||Math.max(hi-G,G-lo)>34||(W!==null&&lo<W+1))continue;
   if(!clear(r,x,z,reach+8))continue;
   if(!fresh(r,x-reach-TITAN_MARGIN,z-reach-TITAN_MARGIN,x+reach+TITAN_MARGIN,z+reach+TITAN_MARGIN,`t${r}_${gx}_${gz}`))continue;
   const rot=Math.floor(hash(gx,gz,r,9811)*4)%4;
   v={r,gx,gz,x,z,G,rot,index:type.index,type:type.id,name:type.name,lord:type.lord,guard:type.guard,skills:type.skills,id:`${r}:${x},${z}`,...bp,reach};
  }
  cells.set(key,v);if(cells.size>2048)cells.clear();return v;
 }
 const toLocal=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;switch(c.rot){case 1:return [dz,-dx];case 2:return [-dx,-dz];case 3:return [-dz,dx];default:return [dx,dz];}};
 const toWorld=(c,u,v)=>{switch(c.rot){case 1:return {x:c.x-v,z:c.z+u};case 2:return {x:c.x-u,z:c.z-v};case 3:return {x:c.x+v,z:c.z-u};default:return {x:c.x+u,z:c.z+v};}};
 function near(r,x,z,margin=16){
  const gx=Math.floor(x/TITAN_CELL),gz=Math.floor(z/TITAN_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+margin&&Math.abs(c.z-z)<=c.reach+margin)return c;}
  return undefined;
 }
 // 地面：建物の足場は G で平らに、外の 16 ブロックでもとの地面へなじませる（空の界の空中はそのまま）
 function shape(r,x,z,h){
  if(h<0)return h;
  const c=near(r,x,z);if(!c)return h;
  const [u,v]=toLocal(c,x,z),d=Math.max(Math.abs(u)-c.hu,Math.abs(v)-c.hv,0);
  if(d<=0)return c.G;if(d>=17)return h;
  const t=d/17,w=t*t*(3-2*t);return Math.round(c.G*(1-w)+h*w);
 }
 function column(r,x,z){
  const c=near(r,x,z,0);if(!c)return undefined;
  const [u,v]=toLocal(c,x,z);if(Math.abs(u)>c.hu||Math.abs(v)>c.hv)return undefined;
  const runs=paintColumn(c.ops,u,v),barrels=[];
  for(const b of c.barrels)if(b.u===u&&b.v===v)barrels.push({y:c.G+b.y,grade:b.grade});
  if(!runs?.length&&!barrels.length)return undefined;
  return {parts:(runs??[]).map(([a,b,t])=>[c.G+a,c.G+b,t]),barrels,site:c};
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/TITAN_CELL);gx<=Math.floor(x1/TITAN_CELL);gx++)for(let gz=Math.floor(z0/TITAN_CELL);gz<=Math.floor(z1/TITAN_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 const point=(c,p)=>{const w=toWorld(c,p.u,p.v);return {x:w.x,y:c.G+p.y,z:w.z};};
 const bossPoint=c=>point(c,c.boss);
 const guardPoints=c=>c.guards.map(g=>point(c,g));
 const barrelPoints=c=>c.barrels.map(b=>({...toWorld(c,b.u,b.v),y:c.G+b.y,grade:b.grade}));
 return {near,shape,column,within,bossPoint,guardPoints,barrelPoints,toLocal,toWorld};
}
