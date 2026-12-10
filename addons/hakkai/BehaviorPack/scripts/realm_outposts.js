// 小拠点（v9.1.0）：大建造物よりずっと小さな、旅の途中で見つかる建物を30種。
//
// 灯台・風車・野営地・古井戸・鉱山跡・難破船・天文台・骨の巨獣……と、6つの系統
// （見張り・暮らし・祈り・なりわい・遺物・自然）に5種ずつ。界ごとの石材（PALETTES）で
// 建て、どれにも宝の樽がある。176 ブロックの格子に1つまで置き、道・遺跡・奇景・
// 大地形・大建造物のどれとも重ならない。まだ作られていない土地にだけ置くので、
// 既存ワールドの作りかけの地形と継ぎ目ができない。
import {AIR,kit,paintColumn,persistent} from './realm_blueprint.js';
import {PALETTES} from './realm_strongholds.js';

export const OUTPOST_CELL=176;
export const OUTPOST_REALMS=Object.freeze([0,1,2,3,4,5,7]);
export const OUTPOST_PREFIX=Object.freeze(['風見の','苔むす','赤砂の','氷柱の','雷鳴の','闇夜の','雲間の','刻まれた']);
export const OUTPOST_ARCHES=Object.freeze({watch:'見張り',life:'暮らし',pray:'祈り',work:'なりわい',relic:'遺物',wild:'自然'});
const M=id=>`minecraft:${id}`;
const TAU=Math.PI*2;
const WOOL=['white_wool','red_wool','blue_wool','yellow_wool','green_wool','orange_wool'].map(M);
const LOG=M('spruce_log'),PLANK=M('spruce_planks'),FENCE=M('spruce_fence'),HAY=M('hay_block'),BONE=M('bone_block');

// 小さな家（床・壁・窓・切妻屋根・戸口）
function hut(K,P,cu,cv,w,d,h,{door='v-',roof=P.roof}={}){
 K.box(cu-w,cu+w,cv-d,cv+d,0,0,P.floor);K.frame(cu-w,cu+w,cv-d,cv+d,1,h,P.wall);
 K.box(cu-w,cu-w,cv-d,cv-d,1,h,P.pillar);K.box(cu+w,cu+w,cv-d,cv-d,1,h,P.pillar);K.box(cu-w,cu-w,cv+d,cv+d,1,h,P.pillar);K.box(cu+w,cu+w,cv+d,cv+d,1,h,P.pillar);
 K.win(cu-w,cu+w,cv-d,cv+d,2,2,P.glass,3);
 K.gable('u',cu-w-1,cu+w+1,cv-d-1,cv+d+1,h+1,roof,{end:P.wall});
 if(door==='v-')K.box(cu,cu,cv-d,cv-d,1,2,AIR);else if(door==='v+')K.box(cu,cu,cv+d,cv+d,1,2,AIR);else if(door==='u-')K.box(cu-w,cu-w,cv,cv,1,2,AIR);else K.box(cu+w,cu+w,cv,cv,1,2,AIR);
}
// 天幕（羊毛の切妻）
function tent(K,cu,cv,w,d,wool){K.gable('v',cu-w,cu+w,cv-d,cv+d,1,wool,{end:wool});K.box(cu,cu,cv-d,cv-d,1,2,AIR);}
// 立石
function stone(K,u,v,h,b,cap){K.box(u,u,v,v,1,h,b);if(cap)K.box(u,u,v,v,h+1,h+1,cap);}

// 30種：id・名前・系統・設計図。設計図は K（部品）, P（石材）, r（界）, rand を受け、{hu,hv,H} を返す。
const T=(id,name,arch,build)=>Object.freeze({id,name,arch,build});
export const OUTPOST_TYPES=Object.freeze([
 // ---- 見張り ----
 T('lighthouse','灯台','watch',(K,P)=>{
  K.cyl(0,0,6,0,0,P.floor);K.cyl(0,0,4,1,18,P.wall,1);for(let y=4;y<18;y+=4)K.cyl(0,0,4,y,y,P.alt,1);
  K.spiral(0,0,2,3,1,18,P.alt,8);K.cyl(0,0,1,1,18,P.pillar);K.box(-1,1,-5,-3,1,3,AIR);
  K.cyl(0,0,5,19,19,P.floor);K.crenelc(0,0,5,20,P.trim);K.cyl(0,0,1,20,22,P.glass);K.box(0,0,0,0,20,22,P.light);K.cone(0,0,3,23,26,P.roof);
  K.barrel(2,0,20,'seal');K.barrel(0,-2,1,'cache');return {hu:6,hv:6,H:27};}),
 T('watchtower','見張り櫓','watch',(K,P)=>{
  for(const [u,v] of [[-3,-3],[3,-3],[-3,3],[3,3]])K.box(u,u,v,v,0,12,LOG);
  for(const y of [4,8])K.frame(-3,3,-3,3,y,y,PLANK);K.box(-3,3,-3,3,12,12,PLANK);K.crenel(-3,3,-3,3,13,FENCE);
  K.spiral(0,0,1,2,1,11,PLANK,8);
  K.gable('u',-4,4,-4,4,15,P.roof,{end:P.roof});
  K.barrel(2,2,13,'seal');return {hu:4,hv:4,H:19};}),
 T('signal','狼煙台','watch',(K,P)=>{
  K.pyr(0,0,7,7,0,P.wall,1);K.box(-1,1,-1,1,8,8,P.trim);K.box(0,0,0,0,9,9,M('campfire'));
  K.barrel(1,0,8,'cache');K.barrel(-6,-6,1,'cache');return {hu:7,hv:7,H:10};}),
 T('gatehouse','砦の門','watch',(K,P)=>{
  for(const s of [-1,1]){K.cyl(s*8,0,3,0,0,P.floor);K.cyl(s*8,0,3,1,12,P.wall,1);K.cyl(s*8,0,2,12,12,P.floor);K.crenelc(s*8,0,3,13,P.wall);K.box(s*8,s*8,-3,-3,1,2,AIR);}
  K.spiral(8,0,1,2,1,11,P.alt,7);
  K.box(-6,6,-2,2,0,9,P.wall);K.arch('u',-4,4,-2,2,1,9,9,P.wall,{pw:0,th:3});K.box(-3,3,-2,2,1,5,AIR);K.crenel(-6,6,-2,2,10,P.trim);
  K.frame(-14,14,-12,-3,1,3,P.alt);K.box(-3,3,-12,-3,1,3,AIR);K.box(-13,13,-11,-4,0,0,P.floor);
  K.barrel(8,0,13,'seal');K.barrel(-8,0,1,'cache');return {hu:14,hv:12,H:14};}),
 T('outwall','国境の長城','watch',(K,P)=>{
  K.box(-15,15,-2,2,0,6,P.wall);K.box(-15,15,-1,1,7,7,P.floor);K.crenel(-15,15,-2,2,8,P.trim);
  for(const u of [-15,0,15]){K.box(u-3,u+3,-3,3,0,10,P.alt);K.box(u-2,u+2,-2,2,1,9,AIR);K.box(u-2,u+2,-2,2,10,10,P.floor);K.crenel(u-3,u+3,-3,3,11,P.trim);K.box(u,u,-3,-3,1,2,AIR);K.spiral(u,0,1,2,1,9,P.floor,7);}
  K.barrel(15,2,11,'seal');K.barrel(-15,1,1,'cache');return {hu:18,hv:4,H:12};}),
 // ---- 暮らし ----
 T('camp','野営地','life',(K,P,r,rand)=>{
  K.box(-1,1,-1,1,0,0,M('cobblestone'));K.box(0,0,0,0,1,1,M('campfire'));
  for(let i=0;i<4;i++){const a=i/4*TAU+.4,u=Math.round(Math.cos(a)*7),v=Math.round(Math.sin(a)*7);tent(K,u,v,2,3,WOOL[Math.floor(rand(i)*WOOL.length)]);}
  for(const [u,v] of [[3,0],[-3,0],[0,3]])K.box(u,u,v,v,1,1,LOG);K.box(-4,-3,3,4,1,2,HAY);
  K.barrel(0,-3,1,'cache');K.barrel(6,6,1,'cache');return {hu:10,hv:10,H:6};}),
 T('caravanserai','隊商宿','life',(K,P)=>{
  K.box(-12,12,-12,12,0,0,P.floor);K.frame(-12,12,-12,12,1,6,P.wall);K.frame(-12,12,-12,12,7,7,P.trim);K.box(-1,1,-12,-12,1,4,AIR);
  for(const s of [-1,1]){K.box(s*8-3,s*8+3,-11,11,1,5,P.alt);K.box(s*8-2,s*8+2,-10,10,1,4,AIR);K.box(s*8-3,s*8+3,-11,11,6,6,P.roof);for(const v of [-6,0,6])K.box(s*5,s*5,v,v,1,2,AIR);}
  K.cyl(0,0,2,0,1,P.trim);K.cyl(0,0,1,1,1,M('water'));
  K.barrel(8,8,1,'cache');K.barrel(-8,-8,1,'seal');return {hu:12,hv:12,H:8};}),
 T('well','古井戸の広場','life',(K,P)=>{
  K.cyl(0,0,8,0,0,P.floor);K.cyl(0,0,2,-8,1,P.wall);K.cyl(0,0,1,-7,0,M('water'));K.box(0,0,0,0,1,1,AIR);
  for(const [u,v] of [[-2,0],[2,0]])K.box(u,u,v,v,2,4,P.pillar);K.gable('u',-3,3,-2,2,5,P.roof,{end:P.roof});
  for(let i=0;i<6;i++){const a=i/6*TAU,u=Math.round(Math.cos(a)*6),v=Math.round(Math.sin(a)*6);K.box(u,u,v,v,1,1,M('flower_pot'));}
  K.barrel(0,0,-8,'seal');K.barrel(5,3,1,'cache');return {hu:8,hv:8,H:6};}),
 T('hamlet','開拓の村','life',(K,P)=>{
  hut(K,P,-7,-5,3,3,4);hut(K,P,7,-5,3,3,4);hut(K,P,0,7,4,3,4,{door:'v-'});
  K.box(-1,1,-12,12,0,0,M('gravel'));K.frame(-12,12,-11,12,1,1,FENCE);K.box(-1,1,-11,-11,1,1,AIR);
  K.box(9,11,5,10,0,0,M('farmland'));K.box(-11,-9,5,10,1,1,HAY);
  K.barrel(-7,-5,1,'cache');K.barrel(0,8,1,'seal');return {hu:12,hv:12,H:9};}),
 T('treehouse','樹上の家','life',(K,P,r)=>{
  const leaf=P.leaf;K.cyl(0,0,2,0,12,LOG);K.cyl(0,0,7,12,12,PLANK);K.crenelc(0,0,7,13,FENCE);
  K.frame(-3,3,-3,3,13,16,PLANK);for(const [u,v] of [[-3,-3],[3,-3],[-3,3],[3,3]])K.box(u,u,v,v,13,16,LOG);
  K.win(-3,3,-3,3,14,14,P.glass,3);K.box(0,0,-3,-3,13,14,AIR);K.gable('u',-4,4,-4,4,17,P.roof,{end:PLANK});
  K.spiral(0,0,3,4,1,11,PLANK,10);K.ell(0,0,22,8,8,3,leaf);
  K.barrel(1,1,13,'seal');return {hu:9,hv:9,H:24};}),
 // ---- 祈り ----
 T('shrine','路傍の祠','pray',(K,P)=>{
  K.pyr(0,0,5,5,0,P.floor,1,{ymax:2});K.box(-1,1,-1,1,3,5,P.wall);K.box(0,0,-1,-1,3,4,AIR);K.pyr(0,0,2,2,6,P.roof);
  for(const [u,v] of [[-4,-4],[4,-4]]){K.box(u,u,v,v,1,4,P.pillar);K.box(u,u,v,v,5,5,P.light);}
  K.barrel(0,0,3,'seal');return {hu:5,hv:5,H:9};}),
 T('henge','石の環','pray',(K,P,r,rand)=>{
  for(let i=0;i<12;i++){const a=i/12*TAU,u=Math.round(Math.cos(a)*9),v=Math.round(Math.sin(a)*9);stone(K,u,v,4+Math.round(rand(i)*3),P.alt,i%3===0?P.trim:undefined);}
  for(let i=0;i<12;i+=2){const a=i/12*TAU,b=(i+1)/12*TAU;K.line(Math.round(Math.cos(a)*9),Math.round(Math.sin(a)*9),Math.round(Math.cos(b)*9),Math.round(Math.sin(b)*9),1,6,6,P.alt);}
  K.cyl(0,0,2,0,0,P.floor);K.box(-1,1,-1,1,1,1,P.trim);K.barrel(0,0,2,'seal');return {hu:10,hv:10,H:8};}),
 T('graveyard','古い墓所','pray',(K,P)=>{
  K.frame(-10,10,-9,9,1,1,P.alt);K.box(-1,1,-9,-9,1,1,AIR);
  for(let u=-7;u<=7;u+=3)for(const v of [-5,-1,3])if(Math.abs(u)>1||v>0){K.box(u,u,v,v,1,2,P.wall);K.box(u,u,v-1,v-1,0,0,M('podzol'));}
  K.box(-2,2,5,8,0,5,P.wall);K.box(-1,1,5,7,1,4,AIR);K.gable('u',-3,3,4,9,6,P.roof,{end:P.wall});K.box(0,0,5,5,1,3,AIR);
  // 地下の納骨堂へ降りる石段
  K.ramp(-1,1,5,9,-5,-1,'v-',P.floor,{base:-6,clear:3});K.box(-3,3,10,12,-5,-5,P.floor);K.box(-3,3,10,12,-4,-1,AIR);K.frame(-4,4,9,13,-6,0,P.wall);K.box(-1,1,9,9,-4,-2,AIR);
  K.barrel(0,12,-4,'seal');K.barrel(2,11,-4,'cache');return {hu:10,hv:13,H:10,deep:-6};}),
 T('obelisk','大オベリスク','pray',(K,P)=>{
  K.pyr(0,0,6,6,0,P.floor,2,{ymax:2});K.box(-2,2,-2,2,3,24,P.wall);K.box(-2,2,-2,2,8,8,P.trim);K.box(-2,2,-2,2,16,16,P.trim);K.pyr(0,0,2,2,25,P.trim);
  for(const [u,v] of [[-5,-5],[5,-5],[-5,5],[5,5]]){K.box(u,u,v,v,3,5,P.pillar);K.box(u,u,v,v,6,6,P.light);}
  K.box(0,0,-2,-2,3,4,AIR);K.box(-1,1,-1,1,3,5,AIR);K.barrel(0,0,3,'seal');return {hu:6,hv:6,H:28};}),
 T('altar','結晶の祭壇','pray',(K,P,r,rand)=>{
  K.cyl(0,0,6,0,0,P.floor);K.cyl(0,0,4,1,1,P.trim);K.cyl(0,0,2,2,2,P.accent);
  for(let i=0;i<7;i++){const a=i/7*TAU+rand(i),d=4+rand(i+9)*3,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),h=3+Math.round(rand(i+20)*5);K.box(u,u,v,v,1,h,P.accent);K.box(u,u,v,v,h+1,h+1,P.light);}
  K.barrel(0,0,3,'seal');return {hu:7,hv:7,H:10};}),
 // ---- なりわい ----
 T('windmill','風車小屋','work',(K,P)=>{
  K.cyl(0,0,4,0,0,P.floor);K.cyl(0,0,4,1,13,P.wall,1);K.cone(0,0,5,14,18,P.roof);K.box(0,0,-4,-4,1,2,AIR);
  K.spiral(0,0,2,3,1,12,PLANK,8);K.box(0,0,-6,-5,11,11,LOG);
  K.box(0,0,-6,-6,3,19,PLANK);K.box(-8,8,-6,-6,11,11,PLANK);K.box(-8,-8,-6,-6,9,11,WOOL[0]);K.box(8,8,-6,-6,11,13,WOOL[0]);K.box(0,2,-6,-6,19,19,WOOL[0]);K.box(-2,0,-6,-6,3,3,WOOL[0]);
  K.barrel(1,1,1,'cache');K.barrel(0,2,12,'seal');return {hu:9,hv:7,H:20};}),
 T('mine','鉱山跡','work',(K,P,r)=>{
  const ore=[M('iron_ore'),M('coal_ore'),M('gold_ore'),M('copper_ore'),M('redstone_ore'),M('deepslate_diamond_ore'),M('lapis_ore'),M('emerald_ore')][r];
  K.box(-2,2,-6,-6,0,4,LOG);K.box(-1,1,-6,-6,1,3,AIR);K.box(-2,2,-6,-2,5,5,PLANK);
  K.box(-1,1,-6,10,-12,3,AIR);K.ramp(-1,1,-5,10,-12,0,'v-',PLANK,{base:-13,run:1.2});
  K.box(-5,5,8,16,-12,-7,AIR);K.box(-5,5,8,16,-13,-13,P.floor);
  for(const [u,v] of [[-5,9],[5,12],[-3,16],[4,16],[5,9]])K.box(u,u,v,v,-11,-9,ore);
  K.box(0,0,12,12,-6,-6,P.light);K.box(-4,-4,15,15,-12,-12,M('rail'));
  K.barrel(3,15,-12,'seal');K.barrel(-4,10,-12,'cache');K.barrel(2,-5,1,'cache');return {hu:6,hv:16,H:6,deep:-13};}),
 T('forge','山の鍛冶場','work',(K,P)=>{
  hut(K,P,0,0,6,4,5,{door:'v-'});K.box(-5,-3,2,3,1,1,M('blast_furnace'));K.box(5,5,2,3,1,1,M('smithing_table'));K.box(3,3,-2,-2,1,1,M('anvil'));
  K.box(-4,-3,-3,-2,0,0,M('magma'));K.box(-6,-4,2,4,1,9,P.alt);K.box(-5,-5,3,3,1,9,AIR);K.box(-5,-5,3,3,0,0,M('campfire'));
  K.box(8,11,-3,3,1,2,M('coal_block'));K.barrel(4,3,1,'seal');K.barrel(10,-3,3,'cache');return {hu:11,hv:6,H:11};}),
 T('orchard','果樹園','work',(K,P,r)=>{
  const leaf=P.leaf;K.frame(-12,12,-10,10,1,1,FENCE);K.box(-1,1,-10,-10,1,1,AIR);
  for(let u=-8;u<=8;u+=8)for(const v of [-5,5]){K.box(u,u,v,v,1,4,LOG);K.ell(u,v,5,2,2,2,leaf);}
  K.box(-11,-9,-8,-7,1,1,M('melon_block'));K.box(9,11,-8,-7,1,1,M('pumpkin'));hut(K,P,0,0,2,2,3);
  K.barrel(0,0,1,'cache');return {hu:12,hv:10,H:8};}),
 T('bazaar','市場跡','work',(K,P,r,rand)=>{
  K.box(-12,12,-7,7,0,0,P.floor);
  for(let i=0;i<6;i++){const u=-9+(i%3)*9,v=i<3?-4:4,w=WOOL[(i+Math.floor(rand(1)*6))%WOOL.length];
   for(const [a,b] of [[-2,-1],[2,-1],[-2,1],[2,1]])K.box(u+a,u+a,v+b,v+b,1,3,FENCE);K.box(u-2,u+2,v-1,v+1,4,4,w);K.box(u-1,u+1,v,v,1,1,i%2?HAY:M('crafting_table'));}
  K.barrel(0,4,2,'cache');K.barrel(-9,-4,2,'cache');K.barrel(9,4,2,'seal');return {hu:12,hv:7,H:5};}),
 // ---- 遺物 ----
 T('shipwreck','陸に打ち上げられた船','relic',(K,P)=>{
  K.ell(0,0,1,11,4,3,PLANK);K.ell(0,0,2,10,3,2,AIR);K.box(-10,10,-4,4,4,6,AIR);
  K.box(-9,9,-2,2,1,1,PLANK);K.box(0,0,0,0,1,14,LOG);K.box(0,0,-4,4,11,11,LOG);K.box(0,0,-4,4,7,10,WOOL[0]);K.box(0,0,-2,1,7,8,AIR);
  K.box(6,6,0,0,1,10,LOG);K.box(6,6,-2,2,7,7,LOG);K.box(-11,-12,0,0,2,3,PLANK);
  K.barrel(-6,0,2,'seal');K.barrel(4,1,2,'cache');return {hu:13,hv:5,H:15};}),
 T('fossil','骨の巨獣','relic',(K)=>{
  // 背骨・あばら（縦の半円の輪）・頭の骨
  K.line(-11,0,-2,0,1,4,4,BONE,{ye0:7,ye1:7});K.line(-2,0,12,0,1,7,7,BONE,{ye0:2,ye1:2});
  for(let u=-8;u<=6;u+=2)K.vdisc('v',0,1,Math.round(6-Math.abs(u+1)*.25),u,u,BONE,{t:1,half:true});
  K.ell(-13,0,3,2,2,2,BONE);K.box(-15,-14,0,0,3,3,AIR);
  K.barrel(0,0,1,'seal');K.barrel(-13,3,1,'cache');return {hu:15,hv:6,H:9};}),
 T('colossus_head','倒れた巨像の頭','relic',(K,P)=>{
  K.ell(0,0,4,7,6,6,P.wall);K.ell(0,0,4,5,4,4,AIR);
  for(const v of [-2,2])K.box(-7,-5,v,v,6,7,AIR);K.box(-7,-5,-1,1,1,3,AIR);K.box(-8,-7,-1,1,4,5,P.alt);
  K.box(-1,1,-7,7,10,11,P.trim);K.cone(0,0,3,10,14,P.trim);
  K.barrel(0,0,1,'seal');return {hu:9,hv:8,H:16};}),
 T('aqueduct','崩れた水道橋','relic',(K,P)=>{
  K.arch('u',-18,18,-1,1,0,12,6,P.wall,{pw:2,th:3});K.box(-18,18,-1,1,12,12,P.trim);K.box(-18,18,0,0,12,12,P.floor);
  K.box(-18,-13,-1,1,10,13,AIR);K.box(10,18,-1,1,11,13,AIR);K.box(4,6,-1,1,7,13,AIR);K.box(4,6,-1,1,0,2,P.alt);
  K.barrel(-1,0,13,'seal');K.barrel(14,2,1,'cache');return {hu:18,hv:3,H:14};}),
 T('mini_pyramid','小さな墳墓','relic',(K,P)=>{
  K.pyr(0,0,9,9,0,P.wall,1);K.box(-3,3,-3,3,1,4,AIR);K.box(-1,1,-9,-3,1,3,AIR);K.box(-3,3,-3,3,0,0,P.floor);
  for(const [u,v] of [[-3,-3],[3,-3],[-3,3],[3,3]])K.box(u,u,v,v,1,4,P.pillar);K.box(0,0,3,3,3,3,P.light);
  K.barrel(0,2,1,'seal');K.barrel(-2,2,1,'cache');return {hu:9,hv:9,H:10};}),
 // ---- 自然 ----
 T('igloo','雪洞の宿','wild',(K,P)=>{
  K.dome(0,0,6,0,P.alt,1);K.box(-1,1,-9,-6,1,3,P.alt);K.box(0,0,-9,-5,1,2,AIR);K.cyl(0,0,5,0,0,P.floor);K.box(0,0,0,0,1,1,M('campfire'));
  K.barrel(3,2,1,'seal');K.barrel(-3,2,1,'cache');return {hu:7,hv:9,H:7};}),
 T('mound','古い塚','wild',(K,P)=>{
  K.dome(0,0,9,-2,M('moss_block'),0,.7);K.box(-1,1,-12,-2,1,3,AIR);K.box(-1,1,-12,-9,0,0,P.floor);K.box(-3,3,-3,3,0,3,AIR);K.box(-3,3,-3,3,-1,-1,P.floor);
  K.frame(-2,2,-12,-10,1,4,P.alt);K.box(-1,1,-12,-10,1,3,AIR);for(const s of [-3,3])K.box(s,s,-3,3,0,2,P.alt);
  K.barrel(0,2,0,'seal');K.barrel(2,-2,0,'cache');return {hu:10,hv:12,H:8,deep:-2};}),
 T('garden','忘れられた庭園','wild',(K,P,r)=>{
  const leaf=P.leaf;K.box(-11,11,-11,11,0,0,M('moss_block'));K.frame(-11,11,-11,11,1,2,leaf);K.frame(-7,7,-7,7,1,2,leaf);
  for(const [u0,u1,v0,v1] of [[-1,1,-11,-11],[-1,1,7,7],[-7,-7,-1,1],[11,11,-1,1]])K.box(u0,u1,v0,v1,1,2,AIR);
  K.cyl(0,0,3,0,1,P.trim);K.cyl(0,0,2,1,1,M('water'));K.box(0,0,0,0,1,3,P.pillar);K.box(0,0,0,0,4,4,P.light);
  for(const [u,v] of [[-9,-9],[9,-9],[-9,9],[9,9]]){K.box(u,u,v,v,1,1,M('rose_bush'));}
  K.barrel(9,0,1,'cache');K.barrel(-5,5,1,'seal');return {hu:11,hv:11,H:5};}),
 T('stump','巨木の切り株','wild',(K,P)=>{
  K.cyl(0,0,6,-2,5,LOG);K.cyl(0,0,4,1,5,AIR);K.box(-1,1,-6,-4,1,3,AIR);K.cyl(0,0,4,0,0,PLANK);
  for(let i=0;i<5;i++){const a=i/5*TAU;K.line(0,0,Math.round(Math.cos(a)*10),Math.round(Math.sin(a)*10),2,-1,1,LOG,{ye0:1,ye1:-1});}
  K.box(2,2,2,2,1,1,M('crafting_table'));K.box(-2,-2,2,2,1,1,M('flower_pot'));
  K.barrel(0,2,1,'seal');return {hu:11,hv:11,H:7}; }),
 T('hotspring','秘湯','wild',(K,P)=>{
  K.cyl(0,0,7,-3,0,P.alt);K.cyl(0,0,5,-2,0,M('water'));K.cyl(0,0,5,-3,-3,M('magma'));
  hut(K,P,10,0,3,3,3,{door:'u-'});K.frame(-8,8,-8,8,1,1,FENCE);K.box(-1,1,-8,-8,1,1,AIR);K.box(8,8,-1,1,1,1,AIR);
  K.barrel(11,1,1,'seal');K.barrel(-6,6,1,'cache');return {hu:14,hv:9,H:8,deep:-3};})
]);

// 設計図を組む（界ごとの石材で）
export function outpostBlueprint(type,r,rand){
 const K=kit(),P=PALETTES[r]??PALETTES[0];
 const spec=type.build(K,P,r,rand);
 return {ops:K.ops,barrels:K.barrels,hu:spec.hu,hv:spec.hv,H:spec.H,deep:spec.deep??0};
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius), fresh(...)
export function createOutposts({hash,base,clear,level,avoid=()=>false,fresh=()=>true,maxY=150}){
 const cells=new Map();
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  let v;
  if(OUTPOST_REALMS.includes(r)&&hash(gx,gz,r,9901)<.62)for(let k=0;k<3&&!v;k++){
   const type=OUTPOST_TYPES[(Math.floor(hash(gx,gz,r,9903)*OUTPOST_TYPES.length)+k*11)%OUTPOST_TYPES.length];
   const x=Math.round((gx+.2+hash(gx,gz,r,9905+k*40)*.6)*OUTPOST_CELL),z=Math.round((gz+.2+hash(gx,gz,r,9907+k*40)*.6)*OUTPOST_CELL);
   const rand=i=>hash(gx*29+i,gz*19-i*5,r,9909);
   const G=base(r,x,z),W=level(r),top=r===5?112:maxY;
   if(!(G>0&&(W===null||G>=W+3)))continue;
   const bp=outpostBlueprint(type,r,rand),reach=Math.max(bp.hu,bp.hv);
   if(G+bp.H>top||G+bp.deep<(W??0)-40||avoid(r,x,z,reach+10))continue;
   let lo=G,hi=G;for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const h=base(r,x+a*bp.hu,z+b*bp.hv);lo=Math.min(lo,h);hi=Math.max(hi,h);}
   if(hi-lo>14||lo<=0||(W!==null&&lo<W+1)||!clear(r,x,z,reach+3))continue;
   if(!fresh(r,x-reach-12,z-reach-12,x+reach+12,z+reach+12,`o${r}_${gx}_${gz}`))continue;
   const rot=Math.floor(hash(gx,gz,r,9911)*4)%4;
   v={r,gx,gz,x,z,G,rot,type:type.id,arch:type.arch,typeName:type.name,name:`${OUTPOST_PREFIX[r]}${type.name}`,id:`o${r}:${x},${z}`,...bp,reach};
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 const toLocal=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;switch(c.rot){case 1:return [dz,-dx];case 2:return [-dx,-dz];case 3:return [-dz,dx];default:return [dx,dz];}};
 const toWorld=(c,u,v)=>{switch(c.rot){case 1:return {x:c.x-v,z:c.z+u};case 2:return {x:c.x-u,z:c.z-v};case 3:return {x:c.x+v,z:c.z-u};default:return {x:c.x+u,z:c.z+v};}};
 function near(r,x,z,margin=10){
  if(!OUTPOST_REALMS.includes(r))return undefined;
  const gx=Math.floor(x/OUTPOST_CELL),gz=Math.floor(z/OUTPOST_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+margin&&Math.abs(c.z-z)<=c.reach+margin)return c;}
  return undefined;
 }
 // 足場は G で平らに、外の 8 ブロックでもとの地面へなじませる
 function shape(r,x,z,h){
  if(h<0)return h;
  const c=near(r,x,z);if(!c)return h;
  const [u,v]=toLocal(c,x,z),d=Math.max(Math.abs(u)-c.hu,Math.abs(v)-c.hv,0);
  if(d<=0)return c.G;if(d>=8)return h;
  const t=d/8,w=t*t*(3-2*t);return Math.round(c.G*(1-w)+h*w);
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
  const out=[];if(!OUTPOST_REALMS.includes(r))return out;
  for(let gx=Math.floor(x0/OUTPOST_CELL);gx<=Math.floor(x1/OUTPOST_CELL);gx++)for(let gz=Math.floor(z0/OUTPOST_CELL);gz<=Math.floor(z1/OUTPOST_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 const barrelPoints=c=>c.barrels.map(b=>({...toWorld(c,b.u,b.v),y:c.G+b.y,grade:b.grade}));
 return {near,shape,column,within,barrelPoints,toLocal,toWorld};
}
