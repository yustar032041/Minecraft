// ネザー・エンドの地形の実体（v2.3.4 で content.js から分離）。
// 生成は fill/setblock のコマンドで行う。cmd を差し替えれば試験でも同じ
// 経路を検証できる（v2.3.4 の生成証明テストはこの差し替えで全地形を走らせる）。
// ブロック名は tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt の準拠
// （magma・end_bricks・oak_fence など。v2.3.3 までの canyon の熔床
// magma_block は実機で失敗していたのを v2.3.4 で修正）。
import { NETHER_GEO, END_GEO } from './nether_end_geology.js';
export const runCommand=(dimension,c)=>{try{dimension.runCommand?.(c);}catch{/* 地形の一手だけ */}};
export function buildGeo(dimension,g,tag,cmd=runCommand){
  const {x,z}=g,k=g.kind,tpl=tag==='nether'?NETHER_GEO[k]:END_GEO[k];
  const put=(y,block,r=8)=>cmd(dimension,`fill ${x-r} ${y} ${z-r} ${x+r} ${y} ${z+r} ${block}`);
  const box=(x0,y0,z0,x1,y1,z1,block)=>cmd(dimension,`fill ${x+Math.min(x0,x1)} ${Math.min(y0,y1)} ${z+Math.min(z0,z1)} ${x+Math.max(x0,x1)} ${Math.max(y0,y1)} ${z+Math.max(z0,z1)} ${block}`);
  const col=(dx,dz,y0,y1,block)=>box(dx,y0,dz,dx,y1,dz,block);
  const at=(dx,y,dz,block)=>cmd(dimension,`setblock ${x+dx} ${y} ${z+dz} ${block}`);
  const chest=(dx,y,dz)=>at(dx,y,dz,'minecraft:chest');
  if(tag==='nether'){
   if(k==='canyon'){ // 巨大: 熔ける峡谷＋黒曜の壁＋二つの渡り橋＋火炉の門塔
    box(-14,32,-14,14,44,14,'air');put(31,'minecraft:magma',14);box(-6,31,-6,6,31,6,'minecraft:lava');
    for(const sx of [-1,1]){box(sx*16,30,-20,sx*16,56,20,'minecraft:blackstone');for(let i=-20;i<=20;i+=4)col(sx*16,i,57,58,'minecraft:nether_brick_fence');}
    box(-16,46,-3,16,46,3,'minecraft:basalt');box(-16,47,-3,16,47,3,'air');
    box(-3,44,-3,3,54,3,'minecraft:blackstone');box(-2,44,-2,2,54,2,'air');chest(0,45,0);
    for(let i=-2;i<=2;i++)col(i,0,55,56,'minecraft:nether_brick_fence');
   }
   else if(k==='marsh'){ // 巨大: 間欠泉の大沼と散策路の灯篭小屋
    put(32,'minecraft:soul_sand',9);
    for(let i=0;i<10;i++){const dx=((i*5)%14)-7,dz=((i*9)%14)-7;at(dx,33,dz,'minecraft:soul_fire');box(dx-1,32,dz-1,dx+1,32,dz+1,'minecraft:soul_soil');}
    box(-12,33,-1,12,33,1,'minecraft:polished_blackstone_bricks');box(-1,33,-12,1,33,12,'minecraft:polished_blackstone_bricks');
    for(const [dx,dz] of [[-10,2],[-5,-3],[5,3],[10,-2]])at(dx,34,dz,'minecraft:soul_lantern');
    box(4,34,4,8,37,8,'minecraft:dark_oak_planks');box(5,34,5,7,36,7,'air');
    at(6,37,6,'minecraft:soul_lantern');
    chest(3,34,3);chest(5,34,5);
   }
   else if(k==='fault'){ // 巨大: 熔岩の滝と二重の遺跡の橋
    for(let i=-3;i<=3;i++){box(i*6,30,-12,i*6,56,-9,'minecraft:obsidian');box(i*6,30,9,i*6,56,12,'minecraft:obsidian');}
    box(0,40,-12,0,62,12,'minecraft:lava');box(3,40,-12,3,62,12,'minecraft:lava');
    box(-14,46,-6,14,46,-3,'minecraft:basalt');box(-14,46,3,14,46,6,'minecraft:basalt');
    box(-14,47,-6,14,47,-6,'minecraft:chiseled_polished_blackstone');box(-14,47,6,14,47,6,'minecraft:chiseled_polished_blackstone');
    for(const dx of [-12,-4,4,12]){col(dx,-5,47,50,'minecraft:basalt');col(dx,5,47,50,'minecraft:basalt');at(dx,51,-5,'minecraft:shroomlight');at(dx,51,5,'minecraft:shroomlight');}
    chest(0,47,-4);chest(0,47,4);
   }
   else if(k==='bones'){ // 巨大な骨架: 肋骨のアーチと頭骨
    for(let i=-12;i<=12;i+=3){const h=6+Math.round(8*Math.sqrt(Math.max(0,1-(i/14)**2)));col(i,-6,32,32+h,'minecraft:bone_block');col(i,6,32,32+h,'minecraft:bone_block');}
    box(-3,32,-3,3,38,3,'minecraft:bone_block');box(-2,33,-2,2,37,2,'air');at(-2,36,-2,'minecraft:soul_lantern');at(2,36,2,'minecraft:soul_lantern');chest(0,33,0);
   }
   else if(k==='ashcap'){ // 巨大: 上層の灰雲海と浮遊灰島
    put(92,'minecraft:blackstone',14);box(-2,70,-2,2,91,2,'minecraft:blackstone');
    box(6,98,6,14,98,14,'minecraft:blackstone');box(-14,100,-14,-6,100,-6,'minecraft:blackstone');
    box(-2,99,-2,2,99,2,'minecraft:gray_concrete_powder');at(0,93,0,'minecraft:chest');for(let i=0;i<4;i++)at(((i*7)%14)-7,100,((i*11)%14)-7,'minecraft:fire');
   }
   else if(k==='forgecity'){ // 巨大: 鋳物の都の外壁と高炉の塔
    box(-14,33,-14,14,38,14,'minecraft:cut_copper');box(-12,33,-12,12,46,12,'air');
    for(const [dx,dz,h] of [[-10,-10,10],[10,-10,12],[-10,10,12],[10,10,10]])box(dx-2,33,dz-2,dx+2,33+h,dz+2,'minecraft:oxidized_copper');
    box(-2,33,-2,2,40,2,'minecraft:iron_block');box(-14,44,-2,14,44,2,'minecraft:iron_block');chest(0,41,0);
    at(-4,39,-4,'minecraft:blast_furnace');at(4,39,4,'minecraft:blast_furnace');
   }
   else if(k==='glassgrove'){ // 巨大: 巨木の梢と吊り橋
    put(33,'minecraft:warped_wart_block',4);
    for(let i=0;i<7;i++){const dx=((i*7)%18)-9,dz=((i*11)%18)-9,h=10+((i*3)%6);col(dx,dz,33,33+h,'minecraft:warped_stem');box(dx-1,33+h,dz-1,dx+1,33+h+1,dz+1,'minecraft:glass');if(i%3===0)at(dx,33+h+2,dz,'minecraft:shroomlight');}
    box(-9,41,0,9,41,0,'minecraft:warped_slab');box(-9,42,0,9,44,0,'air');
    for(let dx=-8;dx<=8;dx+=4){col(dx,-1,42,43,'minecraft:warped_stem');col(dx,1,42,43,'minecraft:warped_stem');}
    chest(3,34,0);chest(-9,42,0);
   }
   else if(k==='basaltgrove'){ // 巨大: 幾何学的な柱の回廊と頂上の灯り
    put(33,'minecraft:netherrack',10);
    for(let i=0;i<14;i++){const dx=((i*7)%22)-11,dz=((i*13)%22)-11,h=8+((i*5)%9);col(dx,dz,33,33+h,'minecraft:basalt');if(i%3===0)at(dx,34+h,dz,'minecraft:shroomlight');if(i%4===0)chest(dx,34+h,dz);}
    for(const [dx,dz] of [[-6,0],[6,0],[0,-6],[0,6]])col(dx,dz,33,44,'minecraft:polished_basalt');
    box(-6,44,-6,6,44,6,'minecraft:polished_basalt');box(-5,44,-5,5,46,5,'air');
    for(const dx of [-5,5])for(let dz2=-5;dz2<=5;dz2+=2)at(dx,46,dz2,'minecraft:shroomlight');
    at(0,45,0,'minecraft:shroomlight');chest(0,45,-5);
   }
   else if(k==='soulsprings'){ // 巨大: 魂の泉の回廊
    for(const [dx,dz] of [[-8,-6],[7,-8],[0,9],[-9,7]]){box(dx-3,31,dz-3,dx+3,31,dz+3,'minecraft:soul_sand');for(let i=0;i<4;i++)at(dx+((i*2)%3)-1,32,dz+((i*3)%3)-1,'minecraft:soul_fire');col(dx,dz,32,36,'minecraft:polished_blackstone_bricks');at(dx,37,dz,'minecraft:soul_lantern');}
    box(-10,33,0,-10,33,7,'minecraft:dark_oak_planks');box(-10,34,0,-10,36,7,'air');
    for(let dz2=0;dz2<=7;dz2+=2)at(-9,34,dz2,'minecraft:soul_lantern');
    chest(-8,34,7);chest(-9,34,0);
   }
   else if(k==='goldmine'){ // 巨大: 発掘の現場と支柱のある坑道
    put(33,'minecraft:netherrack',11);
    for(let i=0;i<6;i++){const dx=((i*9)%18)-9,dz=((i*11)%18)-9;box(dx,32,dz,dx+2,34,dz+2,'minecraft:gilded_blackstone');}
    box(-14,33,-1,14,33,1,'minecraft:netherrack');box(-14,33,-1,14,34,1,'air');
    for(const dx of [-12,-8,-4,0,4,8,12]){col(dx,-1,33,35,'minecraft:dark_oak_fence');col(dx,1,33,35,'minecraft:dark_oak_fence');at(dx,35,0,'minecraft:glowstone');}
    for(let dx=-14;dx<=14;dx++)at(dx,33,0,'minecraft:rail');
    box(-3,33,6,3,35,8,'minecraft:polished_blackstone_bricks');box(-2,33,6,2,35,8,'air');chest(0,34,7);
    chest(6,33,-4);chest(-6,33,4);
   }
   else if(k==='lavaplate'){ // 巨大: 熔岩の河が台地を割り、大橋が渡る
    box(-16,40,-16,16,44,16,'air');box(-16,39,-16,16,39,16,'minecraft:basalt');
    box(-2,39,-16,2,44,16,'air');box(-2,39,-16,2,39,16,'minecraft:lava');
    box(-16,44,-3,16,44,3,'minecraft:blackstone');for(const sx of [-1,1])box(sx*14,40,-8,sx*14,48,8,'minecraft:blackstone');chest(0,45,0);
   }
   else if(k==='fungaldepth'){ // 巨大: 胞子の巨塔と天井の花
    put(33,'minecraft:crimson_nylium',9);
    for(let i=0;i<8;i++){const dx=((i*9)%20)-10,dz=((i*15)%20)-10,h=8+((i*7)%8);col(dx,dz,32,32+h,'minecraft:mushroom_stem');box(dx-3,33+h,dz-3,dx+3,33+h,dz+3,'minecraft:red_mushroom_block');if(i%2===0)at(dx,34+h,dz,'minecraft:shroomlight');}
    box(-2,32,0,2,45,0,'minecraft:mushroom_stem');box(-5,46,-5,5,46,5,'minecraft:red_mushroom_block');box(-3,46,-3,3,46,3,'minecraft:shroomlight');
    for(let i=0;i<3;i++)at(((i*6)%8)-4,47,((i*7)%8)-4,'minecraft:orange_carpet');
    chest(0,33,6);chest(2,33,2);
   }
   else if(k==='embermarket'){ // 巨大: 焔晶の市場——屋根のある店並みと中央の炉
    put(32,'minecraft:netherrack',10);
    for(const [dx,dz] of [[-8,-4],[-8,4],[0,-8],[0,8],[8,-4],[8,4]]){
     box(dx-2,33,dz-2,dx+2,36,dz+2,'minecraft:nether_brick');box(dx-1,33,dz-1,dx+1,35,dz+1,'air');
     box(dx-2,37,dz-2,dx+2,37,dz+2,'minecraft:dark_oak_planks');at(dx,36,dz,'minecraft:shroomlight');
    }
    box(-3,33,-3,3,36,3,'minecraft:polished_blackstone_bricks');box(-2,33,-2,2,35,2,'air');
    at(0,36,0,'minecraft:magma');chest(0,34,0);
    box(-10,33,0,10,33,0,'minecraft:polished_blackstone');box(-10,34,0,10,35,0,'air');
    chest(4,34,0);chest(-6,34,0);
   }
   else if(k==='obsidianspire'){ // 巨大: 黒曜の尖塔——らせん段で登る巨塔
    put(32,'minecraft:netherrack',11);
    for(let y=33;y<=62;y++){const r2=y<45?6:y<55?4:2;box(-r2,y,-r2,r2,y,r2,'minecraft:obsidian');box(-r2+1,y,-r2+1,r2-1,y,r2-1,'minecraft:air');}
    box(-1,63,-1,1,66,1,'minecraft:obsidian');at(0,67,0,'minecraft:shroomlight');
    for(let y=33;y<=60;y+=2){const a2=y*.9;at(Math.round(Math.cos(a2)*7),y,Math.round(Math.sin(a2)*7),'minecraft:nether_brick_fence');at(Math.round(Math.cos(a2)*7),y+1,Math.round(Math.sin(a2)*7),'minecraft:nether_brick_fence');}
    for(let i=0;i<4;i++)box(-6+i*4,33,-6+i*4,-4+i*4,34,-4+i*4,'minecraft:gilded_blackstone');
    chest(4,33,0);chest(0,33,4);
   }
   else chest(0,33,0);
  }else{
   if(k==='stardesert'){ // 巨大: 星降りの砂漠の尖塔群と星屑の柱
    put(60,'minecraft:sand',9);
    for(let i=0;i<8;i++){const dx=((i*7)%18)-9,dz=((i*11)%18)-9,h=3+((i*3)%6);col(dx,dz,61,61+h,'minecraft:end_stone');at(dx,62+h,dz,'minecraft:amethyst_cluster');if(i%3===0)at(dx,62+h+1,dz,'minecraft:end_rod');}
    for(const [dx,dz] of [[-6,-6],[6,6]]){col(dx,dz,61,70,'minecraft:end_stone');box(dx-1,71,dz-1,dx+1,71,dz+1,'minecraft:purpur_block');at(dx,72,dz,'minecraft:sea_lantern');}
    box(-2,61,0,2,68,0,'minecraft:end_stone');at(0,69,0,'minecraft:sea_lantern');
    chest(4,61,-4);chest(-4,61,4);
   }
   else if(k==='starlake'){ // 巨大: 星座の桟橋と湖心の塔
    box(-12,58,-12,12,58,12,'minecraft:obsidian');box(-11,58,-11,11,58,11,'minecraft:water');
    for(const [dx,dz] of [[-11,-11],[11,-11],[-11,11],[11,11]])col(dx,dz,59,62,'minecraft:end_bricks');
    box(0,59,0,8,59,8,'minecraft:purpur_slab');box(0,60,0,8,62,8,'air');
    box(1,60,1,7,62,7,'minecraft:end_bricks');box(2,60,2,6,62,6,'air');at(4,63,4,'minecraft:sea_lantern');
    box(0,59,-1,0,59,8,'minecraft:purpur_slab');for(let dz2=0;dz2<=8;dz2+=3){at(1,60,dz2,'minecraft:end_rod');at(-1,60,dz2,'minecraft:end_rod');}
    chest(4,60,4);chest(-4,59,-4);
   }
   else if(k==='leviathan'){ // 巨大: 虚のリヴァイアサンの骸骨
    for(let i=0;i<7;i++)col(-18+i*6,62,62,64+((i%3)+2),'minecraft:bone_block');
    for(let i=1;i<=4;i++){const rx=-14+i*6,h=10+i;for(const dz of [-7,-4,4,7])col(rx,dz,62,62+h-(Math.abs(dz)>4?3:0),'minecraft:bone_block');}
    box(16,62,-4,22,68,4,'minecraft:bone_block');box(17,63,-3,21,67,3,'air');at(21,66,-2,'minecraft:purpur_block');at(21,66,2,'minecraft:purpur_block');chest(0,63,0);
   }
   else if(k==='portalgrave'){ // 巨大: 修理の転送門と隠し室
    put(60,'minecraft:purpur_block',6);
    for(let i=0;i<6;i++){const a=i*Math.PI/3,dx=Math.round(Math.cos(a)*11),dz=Math.round(Math.sin(a)*11);col(dx,dz,61,63+((i*3)%3),'minecraft:obsidian');at(dx,64+((i*3)%3),dz,'minecraft:end_rod');}
    box(-2,61,-2,2,68,2,'minecraft:obsidian');box(-1,61,-1,1,67,1,'air');
    for(const [dx,dz] of [[-1,-1],[1,-1],[-1,1],[1,1]])at(dx,69,dz,'minecraft:end_rod');
    box(-4,61,4,4,64,8,'minecraft:purpur_block');box(-3,61,5,3,63,7,'air');at(0,64,6,'minecraft:shroomlight');
    chest(0,61,4);chest(0,62,7);
   }
   else if(k==='starTemple'){put(60,'minecraft:purpur_block',10);for(let i=0;i<8;i++){const a=i*.785,dx=Math.round(Math.cos(a)*9),dz=Math.round(Math.sin(a)*9);col(dx,dz,61,70,'minecraft:purpur_pillar');at(dx,71,dz,'minecraft:end_rod');}at(0,61,0,'hakkai:star_altar');for(const [dx,dz] of [[-5,-5],[5,-5],[-5,5],[5,5]])at(dx,61,dz,'minecraft:gold_block');}
   else if(k==='isles'){for(const [dy,r] of [[75,10],[83,8],[91,6],[99,4],[107,2]])box(-r,dy,-r,r,dy,r,'minecraft:end_stone');at(0,108,0,'minecraft:chorus_flower');chest(1,100,0);}
   else if(k==='orchard'){ // 巨大: 棚田の果樹園と収穫小屋
    put(60,'minecraft:end_stone',7);
    for(let ring2=0;ring2<3;ring2++){const r2=3+ring2*3;for(let a2=0;a2<8;a2++){const dx=Math.round(Math.cos(a2*Math.PI/4)*r2),dz=Math.round(Math.sin(a2*Math.PI/4)*r2);col(dx,dz,61,61+4+ring2,'minecraft:chorus_plant');at(dx,62+4+ring2,dz,'minecraft:chorus_flower');}}
    for(let a2=0;a2<8;a2++){const dx=Math.round(Math.cos(a2*Math.PI/4)*6),dz=Math.round(Math.sin(a2*Math.PI/4)*6);at(dx+1,61,dz,'minecraft:amethyst_block');}
    box(4,61,4,8,64,8,'minecraft:spruce_planks');box(5,61,5,7,63,7,'air');box(4,65,4,8,65,8,'minecraft:spruce_slab');at(6,64,6,'minecraft:lantern');
    chest(5,62,5);
   }
   else if(k==='voidwells'){ // 巨大: 深さの分だけ虚核が濃い大穴
    box(-8,60,-8,8,60,8,'minecraft:obsidian');box(-6,20,-6,6,59,6,'minecraft:obsidian');box(-5,20,-5,5,59,5,'air');
    box(-3,40,-3,3,40,3,'minecraft:purpur_block');box(-3,30,-3,3,30,3,'minecraft:purpur_block');chest(0,41,0);
    for(const [dx,dz] of [[-8,0],[8,0],[0,-8],[0,8]])at(dx,61,dz,'minecraft:end_rod');
   }
   else if(k==='starpillars'){ // 巨大: 環状の柱回廊
    for(let i=0;i<9;i++){const dx=((i*7)%24)-12,dz=((i*11)%24)-12,h=7+((i*5)%8);col(dx,dz,60,60+h,'minecraft:end_stone');at(dx,61+h,dz,'minecraft:sea_lantern');}
    for(let a2=0;a2<12;a2++){const dx=Math.round(Math.cos(a2*Math.PI/6)*7),dz=Math.round(Math.sin(a2*Math.PI/6)*7);col(dx,dz,60,64,'minecraft:purpur_pillar');at(dx,65,dz,'minecraft:end_rod');}
    box(-7,64,-7,7,64,7,'minecraft:purpur_block');box(-6,64,-6,6,66,6,'air');
    at(0,67,0,'minecraft:sea_lantern');chest(0,65,0);chest(6,61,0);
   }
   else if(k==='dragongrave'){put(60,'minecraft:end_stone',10);for(let i=0;i<8;i++){const dx=((i*9)%22)-11,dz=((i*13)%22)-11,h=6+((i*7)%8);col(dx,dz,61,61+h,'minecraft:bone_block');}
    for(const [dx,dz] of [[-6,0],[6,4],[0,-7]]){box(dx-2,60,dz-2,dx+2,60,dz+2,'minecraft:obsidian');chest(dx,61,dz);}}
   else if(k==='choruswood'){for(let i=0;i<10;i++){const dx=((i*8)%26)-13,dz=((i*13)%26)-13,h=8+((i*5)%9);col(dx,dz,61,61+h,'minecraft:chorus_plant');at(dx,62+h,dz,'minecraft:chorus_flower');if(i%3===0)at(dx,63+h,dz,'minecraft:amethyst_cluster');}chest(0,61,0);}
   else if(k==='frostend'){ // 巨大: 氷の橋と展望砦
    put(60,'minecraft:packed_ice',10);
    for(let i=0;i<8;i++){const dx=((i*9)%20)-10,dz=((i*11)%20)-10,h=4+((i*3)%5);col(dx,dz,61,61+h,'minecraft:blue_ice');if(i%3===0)at(dx,62+h,dz,'minecraft:sea_lantern');}
    box(-10,63,0,10,63,0,'minecraft:packed_ice');box(-10,64,0,10,66,0,'air');
    for(let dx=-9;dx<=9;dx+=3){at(dx,64,1,'minecraft:packed_ice');at(dx,64,-1,'minecraft:packed_ice');at(dx,64,0,'minecraft:blue_ice');}
    box(8,61,8,14,66,14,'minecraft:packed_ice');box(9,61,9,13,65,13,'air');at(11,66,11,'minecraft:sea_lantern');
    chest(11,62,11);chest(3,62,0);
   }
   else if(k==='purpurmaze'){ // 巨大: 壁の迷宮と中央の隠し部屋
    put(60,'minecraft:end_stone',14);
    for(let i=-14;i<=14;i+=4){box(i,61,-14,i,64,14,'minecraft:purpur_block');box(-14,61,i,14,64,i,'minecraft:purpur_block');}
    box(-14,61,0,14,64,0,'air');box(0,61,-14,0,64,14,'air');
    box(-3,61,-3,3,66,3,'minecraft:purpur_block');box(-2,61,-2,2,66,2,'air');chest(0,62,0);
   }
   else if(k==='starharbor'){ // 巨大: 星の港——埠頭と灯台と船の残骸
    put(60,'minecraft:end_stone',8);
    box(0,60,-2,14,60,2,'minecraft:smooth_stone');box(0,61,-2,14,62,2,'air');
    for(let dx=2;dx<=14;dx+=4){at(dx,61,-2,'minecraft:oak_fence');at(dx,61,2,'minecraft:oak_fence');}
    col(-14,-14,60,70,'minecraft:purpur_block');box(-15,71,-15,-13,71,-13,'minecraft:purpur_block');at(-14,72,-14,'minecraft:sea_lantern');
    for(let i=0;i<5;i++)col(-6+i*3,10-i,60,62,'minecraft:dark_oak_planks');
    box(-6,61,8,6,62,14,'air');box(-6,60,8,6,60,14,'minecraft:dark_oak_planks');
    at(-2,61,10,'minecraft:chest');at(2,61,10,'minecraft:barrel');
    chest(6,61,0);chest(-4,61,4);
   }
   else if(k==='moongate'){ // 巨大: 月の門——虚の海に立つ巨大な門
    put(60,'minecraft:end_stone',9);
    box(-2,60,-12,2,78,-8,'minecraft:obsidian');box(-1,60,-11,1,77,-9,'air');
    box(-6,76,-12,6,78,-8,'minecraft:obsidian');
    for(let dx=-5;dx<=5;dx++)at(dx,75,-10,'minecraft:end_rod');
    box(-3,60,-2,3,63,2,'minecraft:end_stone');box(-2,60,-1,2,62,1,'air');at(0,63,0,'minecraft:shroomlight');
    for(let i=0;i<8;i++){const a2=i*Math.PI/4;at(Math.round(Math.cos(a2)*8),61,Math.round(Math.sin(a2)*8),'minecraft:amethyst_cluster');}
    chest(0,61,4);chest(3,61,-3);
   }
   else chest(0,61,0);
  }
  return tpl;
}
