// Distinctive seed-driven landscapes and silhouettes, confined to freshly
// generated chunks. These are plans only; callers must validate loaded blocks,
// terrain, player proximity and protected areas before placing anything.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const REALM_LANDSCAPES=['風花の丘','霧樹の根丘','風紋の砂丘','蒼氷の波丘','雷雲の稜線','光菌の地底丘','雲上の浮丘','刻の段丘'];
export function realmPanorama(r,x,z,noise){
 if(!Number.isInteger(r)||r<0||r>7)return 0;
 const n=(scale,salt)=>noise(x,z,scale,r,salt);
 // All terms are continuous world-coordinate fields, not chunk randomness.
 const ridge=Math.pow(Math.max(0,1-Math.abs(n(180,1801))*2.2),2);
 const broad=n(130,1807), detail=n(54,1811), mask=smooth((n(310,1817)+.3)/.8);
 switch(r){
  case 0:return mask*(ridge*10+broad*3); // sweeping flower terraces
  case 1:return mask*(ridge*13+detail*4); // root mounds
  case 2:return mask*(9*Math.sin((x+n(210,1823)*30)/26)+ridge*8); // long dunes
  case 3:return mask*(ridge*17+broad*4); // glacial shoulders
  case 4:return mask*(ridge*23+detail*5); // sharp but smooth storm ridge
  case 5:return mask*(ridge*11+detail*4); // illuminated cavern floor
  case 6:return mask*(ridge*11+broad*2); // relief only on existing islands
  case 7:return mask*(ridge*13+broad*4); // worn clockwork plateaus
 }
}

// Three differently shaped landmarks per realm. Rotation and placement are
// seeded per chunk; all columns remain at least one block inside the chunk.
export function spectaclePlan(r,cx,cz,hash){
 if(!Number.isInteger(r)||r<0||r>7||hash(cx,cz,r,1901)>=.98)return [];
 const variant=Math.min(3,Math.floor(hash(cx,cz,r,1907)*4));
 const rotation=Math.min(3,Math.floor(hash(cx,cz,r,1913)*4));
 const x=cx*16+8,z=cz*16+8,out=[],occupied=new Set();
 const add=(dx,dy,dz,type)=>{
  for(let i=0;i<rotation;i++)[dx,dz]=[-dz,dx];
  if(Math.abs(dx)>6||Math.abs(dz)>6||dy<1||dy>23)throw Error('spectacle plan out of bounds');
  const k=`${dx},${dy},${dz}`;if(occupied.has(k))return;
  occupied.add(k);out.push({x:x+dx,y:dy,z:z+dz,type});
 };
 const col=(x,z,h,type,start=1)=>{for(let y=start;y<=h;y++)add(x,y,z,type);};
 const lineX=(a,b,y,z,type)=>{for(let x=a;x<=b;x++)add(x,y,z,type);};
 const ring=(y,rad,type)=>{for(let x=-rad;x<=rad;x++)for(let z=-rad;z<=rad;z++)if(Math.abs(Math.hypot(x,z)-rad)<.55)add(x,y,z,type);};
 switch(r){
  case 0:{ // Wind monuments / open stone arches / tall wind vanes.
   const stone='hakkai:windworn_sandstone',a='hakkai:sky_crystal';
   if(variant===0){
    col(0,0,13,stone);for(let k=-5;k<=5;k++){add(k,12,0,k===0?a:'minecraft:birch_planks');if(k!==0)add(0,12+k,0,Math.abs(k)===5?a:'minecraft:birch_planks');}
    for(const dx of [-2,2])col(dx,0,3,stone);
   }else if(variant===3){ // 灯台の並木: 高さ違いの 3 本の塔に風の結晶
    for(const [dx,h] of [[-5,15],[0,19],[5,12]]){col(dx,0,h,stone);for(let k=1;k<=2;k++)add(dx,h+k,0,a);col(dx,-4,Math.floor(h*.5),'minecraft:birch_planks');add(dx,Math.floor(h*.5)+1,-4,'minecraft:birch_planks');}
    lineX(-4,4,6,0,stone);
   }else if(variant===1){
    for(const dx of [-5,5]){col(dx,0,8,stone);col(dx,0,9,a,9);}lineX(-4,4,8,0,stone);lineX(-2,2,10,0,a);
    for(const dz of [-3,3])col(0,dz,3,stone);
   }else{
    for(const [dx,dz,h] of [[-4,-4,5],[4,-4,7],[4,4,5],[-4,4,7]]){col(dx,dz,h,stone);add(dx,h+1,dz,a);}
    ring(1,4,stone);col(0,0,10,stone);add(0,11,0,a);
   }break;
  }
  case 1:{ // Giant trees: persistent leaves are handled by the placer.
   const log=variant===2?'minecraft:birch_log':'minecraft:oak_log',leaf=variant===2?'minecraft:birch_leaves':'minecraft:oak_leaves';
   const a2='hakkai:sky_crystal';
   const h=variant===3?15:variant===0?14:variant===1?17:13;
   for(const dx of [-1,0,1])for(const dz of [-1,0,1])if(Math.abs(dx)+Math.abs(dz)<2)col(dx,dz,h,log);
   for(let k=1;k<=5;k++){add(k,h-3,0,log);add(-k,h-2,0,log);add(0,h-2,k,log);add(0,h-3,-k,log);}
   for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++){
    const d=Math.hypot(dx,dz);if(d>5.1)continue;
    for(let dy=h-1;dy<=h+2;dy++)if(d<=(dy===h+2?3.2:dy===h-1?4.1:5.1))add(dx,dy,dz,leaf);
   }
   if(variant===3){ // 巨木の枝橋: 2 本の巨木と梢をつなぐ吊り橋
    for(const dx of [-4,4])for(let k=-1;k<=1;k++)col(dx+k,0,h+2,log);
    for(const dx of [-4,4])for(let kx=-2;kx<=2;kx++)for(let kz=-2;kz<=2;kz++){const dd=Math.hypot(kx,kz);if(dd<=2.9&&dd>1.4)add(dx+kx,h+3,kz,leaf);}
    for(let i=-3;i<=3;i++){add(i,h+2,0,log);add(i,h+4,0,leaf);}
    add(0,h+5,0,a2);
   }
   if(variant===1){for(let dx=-4;dx<=4;dx++)add(dx,5,-4,'hakkai:glow_moss');}
   if(variant===2){for(const dx of [-3,3])col(dx,2,5,'hakkai:glow_moss');}
   break;
  }
  case 2:{ // Sandstone gates, giant ribs and weathered pillars.
   const rock='hakkai:windworn_sandstone',red='hakkai:red_dune_stone',bone='minecraft:bone_block';
   if(variant===3){ // 埋もれた巨像の顔: 砂に眠る石の顔と骨の冠
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)if(Math.abs(Math.hypot(dx,dz)-4.2)<.7)add(dx,6+Math.round(Math.hypot(dx,dz)/3),dz,rock);
    add(-2,7,-2,red);add(2,7,-2,red);add(-2,7,2,red);add(2,7,2,red);
    for(const dx of [-3,3])col(dx,1,9,bone);
    lineX(-2,2,10,0,bone);col(0,0,4,rock);
   }
   if(variant===0){for(const dx of [-5,5]){col(dx,0,9,red);col(dx,0,12,rock,10);}lineX(-4,4,10,0,rock);lineX(-3,3,12,0,red);}
   else if(variant===1){for(const dx of [-5,-2,1,4]){col(dx,-2,5,bone);col(dx,2,5,bone);for(let z=-1;z<=1;z++)add(dx,6,z,bone);}lineX(-5,4,3,0,bone);}
   else{for(const [dx,dz,h] of [[-4,-3,13],[0,0,18],[4,3,10],[-2,4,7]]){col(dx,dz,h,red);add(dx,h+1,dz,rock);}ring(1,5,rock);}
   break;
  }
  case 3:{ // Jagged glaciers and crystalline arches.
   const ice='minecraft:packed_ice',blue='minecraft:blue_ice',crystal='hakkai:frost_crystal';
   if(variant===0){for(const [dx,dz,h] of [[0,0,20],[-3,-2,13],[3,2,15],[-2,4,9],[4,-3,8]]){col(dx,dz,h,ice);add(dx,h+1,dz,crystal);for(const [ax,az] of [[1,0],[-1,0],[0,1],[0,-1]])col(dx+ax,dz+az,Math.floor(h*.55),blue);}}
   else if(variant===3){ // 氷の大階段: 段々の青氷のピラミッド
    for(let k=0;k<5;k++){const r2=5-k;for(let dx=-r2;dx<=r2;dx++)for(let dz=-r2;dz<=r2;dz++)if(Math.abs(Math.hypot(dx,dz)-r2)<.6)add(dx,2+k*2,dz,k%2?ice:blue);}
    col(0,0,13,ice);add(0,14,0,crystal);add(-2,5,-2,crystal);add(2,5,2,crystal);
   }
   else if(variant===1){for(const dx of [-5,5]){col(dx,0,10,ice);add(dx,11,0,crystal);}lineX(-4,4,10,0,blue);lineX(-3,3,11,0,ice);}
   else{ring(1,5,blue);for(const [dx,dz,h] of [[-4,0,11],[4,0,15],[0,-4,9],[0,4,13]]){col(dx,dz,h,ice);add(dx,h+1,dz,crystal);}col(0,0,5,blue);}
   break;
  }
  case 4:{ // Lightning rods and split stormstone spires.
   const rock='hakkai:thunderstone',copper='minecraft:cut_copper',spark='hakkai:storm_crystal';
   if(variant===0){col(0,0,19,rock);for(let i=0;i<5;i++){add(i,14+i,0,copper);add(-i,12+i,0,rock);}add(0,20,0,spark);add(4,19,0,spark);}
   else if(variant===3){ // 分かれた雷の木: Y 字の二又の尖塔
    col(0,0,10,rock);
    for(const [dx,dz] of [[-3,-3],[3,3],[3,-3]]){for(let k=0;k<=6;k++){const fx=Math.round(dx*k/6),fz=Math.round(dz*k/6);add(fx,10+k,fz,rock);}add(dx,17,dz,spark);}
    add(0,11,0,copper);ring(1,3,rock);
   }
   else if(variant===1){for(const dx of [-4,4]){col(dx,0,14,rock);col(dx,0,16,copper,15);add(dx,17,0,spark);}lineX(-3,3,11,0,copper);lineX(-2,2,14,0,rock);}
   else{ring(1,5,rock);for(const [dx,dz,h] of [[-4,-4,7],[4,-4,10],[4,4,7],[-4,4,10],[0,0,16]]){col(dx,dz,h,rock);add(dx,h+1,dz,spark);}}
   break;
  }
  case 5:{ // Glowing mushroom-like groves, mineral clusters and pillars.
   const stone='hakkai:abyssal_stone',light='hakkai:glow_moss',gem='hakkai:moonstone';
   if(variant===0){col(0,0,10,stone);for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)if(x*x+z*z<=17){add(x,10,z,light);if(x*x+z*z<=8)add(x,11,z,gem);}col(-4,3,4,light);col(4,-3,5,light);}
   else if(variant===3){ // 胞子の大傘: 幹の太い大キノコ
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)col(dx,dz,12,stone);
    for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++){const dd=Math.hypot(dx,dz);if(dd<=5.2&&dd>3.4)add(dx,13,dz,light);if(dd<=2.4)add(dx,13,dz,gem);}
    for(const [dx,dz] of [[-5,-5],[5,5]]){col(dx,dz,5,light);add(dx,6,dz,gem);}
   }
   else if(variant===1){for(const [dx,dz,h] of [[0,0,15],[-3,-3,9],[3,3,10],[3,-3,7],[-3,3,8]]){col(dx,dz,h,stone);add(dx,h+1,dz,gem);for(const [ax,az] of [[1,0],[-1,0],[0,1],[0,-1]])col(dx+ax,dz+az,Math.floor(h/2),light);}}
   else{for(const dx of [-5,5]){col(dx,0,10,stone);add(dx,11,0,gem);}lineX(-4,4,10,0,light);ring(1,4,light);col(0,0,5,gem);}
   break;
  }
  case 6:{ // Cloud arches and aerial beacon towers, on existing islands only.
   const cloud='hakkai:cloudstone',white='hakkai:aether_stone',light='hakkai:sky_crystal';
   if(variant===0){for(const dx of [-5,5]){col(dx,0,10,cloud);add(dx,11,0,light);}lineX(-4,4,10,0,white);lineX(-3,3,12,0,cloud);}
   else if(variant===3){ // 浮き環の星座: 床から離れた高さの輪（浮いて見える）
    ring(14,4,cloud);ring(15,4,white);
    for(const [dx,dz] of [[-4,0],[4,0],[0,-4],[0,4]])add(dx,16,dz,light);
    for(let y=17;y<=19;y++)add(0,y,0,white);add(0,20,0,light);
   }
   else if(variant===1){for(const [dx,dz] of [[-3,-3],[-3,3],[3,-3],[3,3]])col(dx,dz,14,cloud);for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)if(Math.abs(x)===3||Math.abs(z)===3)add(x,14,z,white);col(0,0,19,white);add(0,20,0,light);}
   else{ring(1,5,cloud);for(const [dx,dz,h] of [[-4,0,9],[4,0,9],[0,-4,9],[0,4,9]]){col(dx,dz,h,white);add(dx,h+1,dz,light);}lineX(-3,3,9,0,cloud);}
   break;
  }
  case 7:{ // Station clocks, brass arcs and timeglass beacons.
   const stone='hakkai:clockstone',brass='hakkai:brasswork',glass='hakkai:timeglass';
   if(variant===0){
    for(const dx of [-5,5])col(dx,0,14,stone);lineX(-4,4,14,0,brass);
    // Vertical, visible clock face; decorative, not a working clock.
    for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++)if(Math.abs(Math.hypot(dx,dy)-4)<.6)add(dx,9+dy,0,brass);
    col(0,0,10,glass,6);for(let dx=1;dx<=3;dx++)add(dx,9,0,glass);add(0,15,0,glass);
   }else if(variant===3){ // 止んだ大歯車: 縦の歯車の半分
    for(let k=0;k<8;k++){const a2=k*Math.PI/4;add(Math.round(Math.cos(a2)*4),9+Math.round(Math.sin(a2)*4),0,brass);}
    col(0,0,9,stone);col(0,0,14,glass,10);add(0,15,0,glass);
    for(const dx of [-4,4])col(dx,0,7,stone);lineX(-4,4,7,0,brass);
   }else if(variant===1){for(const dx of [-5,5]){col(dx,0,12,stone);add(dx,13,0,glass);}lineX(-4,4,12,0,brass);lineX(-4,4,9,0,stone);col(0,0,16,stone);add(0,17,0,glass);}
   else{ring(1,5,brass);for(const [dx,dz,h] of [[-4,0,12],[4,0,12],[0,-4,9],[0,4,9]]){col(dx,dz,h,stone);add(dx,h+1,dz,glass);}col(0,0,17,brass);add(0,18,0,glass);}
   break;
  }
 }
 return out;
}

// A 48x48 open ruin, split into independently protected 16x16 tiles.
// A missing, unsafe or previously-generated tile is never forced or rebuilt.
export function grandStructureTile(r,cx,cz,hash){
 if(!Number.isInteger(r)||r<0||r>7)return [];
 const gx=Math.floor(cx/4),gz=Math.floor(cz/4),tx=cx-gx*4,tz=cz-gz*4;
 if(tx>=3||tz>=3||hash(gx,gz,r,2201)>=.95)return [];
 const stones=['hakkai:windworn_sandstone','minecraft:birch_log','hakkai:red_dune_stone','hakkai:mirror_ice','hakkai:thunderstone','hakkai:abyssal_stone','hakkai:cloudstone','hakkai:clockstone'];
 const lights=['hakkai:sky_crystal','hakkai:glow_moss','minecraft:bone_block','hakkai:frost_crystal','hakkai:storm_crystal','hakkai:moonstone','hakkai:sky_crystal','hakkai:timeglass'];
 const stone=stones[r],light=lights[r],out=[];
 for(let lx=0;lx<16;lx++)for(let lz=0;lz<16;lz++){
  const x=tx*16+lx,z=tz*16+lz,edge=(x===4||x===43)&&z>=4&&z<=43||(z===4||z===43)&&x>=4&&x<=43;
  const gate=(Math.abs(x-24)<=2&&(z===4||z===43))||(Math.abs(z-24)<=2&&(x===4||x===43));
  const tower=[4,24,43].includes(x)&&[4,24,43].includes(z)&&(x!==24||z!==24);
  const center=x===24&&z===24;
  const walk=(Math.abs(x-24)<=1&&z>=4&&z<=43)||(Math.abs(z-24)<=1&&x>=4&&x<=43);
  let h=0;
  if(tower)h=17;else if(center)h=21;else if(edge&&!gate)h=3;else if(walk)h=1;
  for(let y=1;y<=h;y++)out.push({x:cx*16+lx,y,z:cz*16+lz,type:y===h&&(tower||center)?light:stone});
 }
 return out;
}

// Roof formations never cross a chunk or the ceiling; the placer checks the
// actual roof is still solid and every target is air before writing.
export function cavernHangingPlan(cx,cz,hash){
 const out=[];
 for(let i=0;i<6;i++){
  const a=cx*31+i*73,b=cz*29+i*97;
  if(hash(a,b,5,1951)>.65)continue;
  const x=cx*16+2+Math.floor(hash(a,b,5,1957)*12),z=cz*16+2+Math.floor(hash(a,b,5,1961)*12);
  const length=3+Math.floor(hash(a,b,5,1967)*7);
  out.push({x,z,length});
 }
 return out;
}

// vNext 起源の巨大施設（§25.5）: 各界に 1 つ、「この世界ができた理由」を語る巨構。
// めったに出ない（1 区画の 3%）。16×16 の枠に収まる骨組みで、全部の界が
// 「壁・心臓・入口の灯り」の共通の形＋界ごとの意味の飾りを持つ。
export const ORIGIN_FACILITIES=Object.freeze([
 {name:'風を結んだ大弓',core:'hakkai:sky_crystal',wall:'hakkai:windworn_sandstone',lore:'最初の風がこの弓で結ばれ、風渡りの谷が生まれた。'},
 {name:'霧を紡ぐ巨機',core:'hakkai:glow_moss',wall:'hakkai:mist_loam',lore:'霧は機械の呼吸だった。機械が止まり、霧だけが残った。'},
 {name:'砂を焼いた炉腕',core:'hakkai:red_dune_stone',wall:'minecraft:cut_sandstone',lore:'炉の腕が砂を焼き、回廊の国の地面が固まった。'},
 {name:'氷を映す鏡台',core:'hakkai:mirror_ice',wall:'minecraft:packed_ice',lore:'鏡台が湖を映し、鏡湖は二つの世界になった。'},
 {name:'雷を蓄えた籠',core:'hakkai:storm_crystal',wall:'hakkai:copper_slate',lore:'籠は雷を飼っていた。檻が錆び、雷が野に還った。'},
 {name:'闇を編んだ大織機',core:'hakkai:moonstone',wall:'hakkai:abyssal_stone',lore:'織機は闇を布に編んだ。織り終わり、地底の庭が明けた。'},
 {name:'雲を繋ぐ浮き枷',core:'hakkai:cloudstone',wall:'hakkai:cloud_loam',lore:'枷は雲を繋ぎ止めた。鎖が切れ、島たちは今も宙に浮く。'},
 {name:'時を止めた遊輪',core:'hakkai:timeglass',wall:'hakkai:brasswork',lore:'遊輪が時の歯車を止めた。終着駅から先、時間はない。'},
]);

// v2.3.3 界の不思議（§29 幻想の本格化）: 各界に 1 種の「Minecraft から離れた」巨観の名所。
// 起源の巨構よりよく出る（1 区画の 4%）。配置は名所と同じ契約——チャンク内・決定論・
// 回転つき・既存のブロックは置き換えない（呼び出し側の placeSpectacle が検査する）。
export const REALM_WONDERS=Object.freeze([
 {name:'風を結ぶ大回廊',lore:'風渡りの谷の参道。両側の灯柱が風の向きを示す。'},
 {name:'霧樹の巨木祠',lore:'中が灯る空洞の巨木。霧の時代の祈り場。'},
 {name:'砂に眠る巨腕',lore:'砂丘から突き出す巨大な腕。焼いた砂の国の造形主。'},
 {name:'鏡湖の氷聖堂',lore:'氷の聖堂。鏡湖はこの建物を映すためにある。'},
 {name:'雷を飼う籠塔',lore:'銅の籠の中に雷の核。今も低く鳴っている。'},
 {name:'光菌の大社',lore:'胞子の灯が絶えない地底の社。月石の祭壇。'},
 {name:'雲海の浮き環',lore:'床から離れた高さに浮く石の環。雲はここを回る。'},
 {name:'終着駅の大時計',lore:'止んだ時を刻み続ける塔。針は二時のまま。'},
]);
export function wonderPlan(r,cx,cz,hash){
 if(!Number.isInteger(r)||r<0||r>7||!REALM_WONDERS[r])return undefined;
 // 1 区画あたり 4%。同じ区画はいつも同じ答え。
 if(hash(cx,cz,r,7301)>=.04)return undefined;
 const rotation=Math.min(3,Math.floor(hash(cx,cz,r,7307)*4));
 const x=cx*16+8,z=cz*16+8,out=[],occupied=new Set();
 const add=(dx,dy,dz,type)=>{
  for(let i=0;i<rotation;i++)[dx,dz]=[-dz,dx];
  if(Math.abs(dx)>6||Math.abs(dz)>6||dy<1||dy>23)throw Error('wonder plan out of bounds');
  const k=`${dx},${dy},${dz}`;if(occupied.has(k))return;
  occupied.add(k);out.push({x:x+dx,y:dy,z:z+dz,type});
 };
 const col=(dx,dz,h,type,start=1)=>{for(let y=start;y<=h;y++)add(dx,y,dz,type);};
 const lineX=(a,b,y,z,type)=>{for(let px=a;px<=b;px++)add(px,y,z,type);};
 const ring=(y,rad,type)=>{for(let px=-rad;px<=rad;px++)for(let pz=-rad;pz<=rad;pz++)if(Math.abs(Math.hypot(px,pz)-rad)<.55)add(px,y,pz,type);};
 switch(r){
  case 0:{ // 風を結ぶ大回廊: 灯柱の並木と上の風のアーチ
   const post='minecraft:birch_log',light='hakkai:sky_crystal',roof='minecraft:birch_planks';
   for(const dz of [-3,3])for(const dx of [-6,-4,-2,0,2,4,6]){col(dx,dz,7,post);add(dx,8,dz,light);}
   lineX(-6,6,8,-3,roof);lineX(-6,6,8,3,roof);
   for(const dx of [-6,-2,2,6]){add(dx,9,-3,roof);add(dx,9,3,roof);}
   col(0,0,5,'hakkai:windworn_sandstone');add(0,6,0,light);
   break;
  }
  case 1:{ // 霧樹の巨木祠: 中が灯る空洞の巨木
   const log='minecraft:oak_log',leaf='minecraft:oak_leaves',light='hakkai:glow_moss';
   for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.abs(dx)+Math.abs(dz)<2.2||Math.abs(dx)===2&&Math.abs(dz)===2)col(dx,dz,16,log);
   for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.abs(dx)+Math.abs(dz)<2.2)for(let y=2;y<=14;y++)if(y%4===2)add(dx,y,dz,light);
   add(0,1,2,'minecraft:air');add(0,2,2,'minecraft:air');
   for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){const dd=Math.hypot(dx,dz);if(dd<=4.4&&dd>2.6)add(dx,17,dz,leaf);}
   for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)if(Math.hypot(dx,dz)<=2.4)add(dx,18,dz,leaf);
   break;
  }
  case 2:{ // 砂に眠る巨腕: 砂丘から突き出す 2 本の巨腕
   const arm='hakkai:red_dune_stone',skin='hakkai:windworn_sandstone';
   for(const side of [-1,1]){
    for(let k=0;k<=6;k++){const y=2+k*2;add(side*3,1+k*2,2-k,skin);add(side*3,2+k*2,2-k,skin);add(side*2,1+k*2,2-k,arm);}
    for(let f=0;f<3;f++){const fx=side*(3+((f+side)%2?1:-1));add(side*3,16-f,1-f,skin);add(fx,15,0-f,arm);}
   }
   col(0,0,6,skin);add(0,7,0,arm);add(0,8,0,skin);
   ring(1,4,skin);add(-4,2,4,arm);add(4,2,-4,arm);
   break;
  }
  case 3:{ // 鏡湖の氷聖堂: 壁と尖塔の聖堂
   const wall='minecraft:packed_ice',win='minecraft:blue_ice',tip='hakkai:frost_crystal',floor='hakkai:mirror_ice';
   ring(1,5,floor);
   for(const a2 of [[-5,-2],[5,-2],[-5,2],[5,2],[-3,-5],[3,-5],[-3,5],[3,5]])col(a2[0],a2[1],9,wall);
   for(const a2 of [[-5,-2],[5,-2],[-5,2],[5,2]])col(a2[0],a2[1],8,win,6);
   lineX(-5,5,10,-2,wall);lineX(-5,5,10,2,wall);
   for(const a2 of [[-5,-2],[5,-2],[-5,2],[5,2]])add(a2[0],11,a2[1],tip);
   col(0,0,12,win,4);add(0,13,0,tip);
   break;
  }
  case 4:{ // 雷を飼う籠塔: 銅の籠と雷の核
   const bar='minecraft:cut_copper',cage='minecraft:iron_bars',core='hakkai:storm_crystal',rock='hakkai:thunderstone';
   col(0,0,4,rock);col(0,5,12,bar);
   for(let y=5;y<=11;y++)for(let a2=0;a2<6;a2++){const px=Math.round(Math.cos(a2*Math.PI/3)*3),pz=Math.round(Math.sin(a2*Math.PI/3)*3);add(px,y,pz,cage);}
   add(0,13,0,core);add(0,14,0,bar);add(0,15,0,core);
   for(const [dx,dz] of [[-3,-3],[3,-3],[-3,3],[3,3]]){col(dx,dz,3,rock);add(dx,4,dz,core);}
   break;
  }
  case 5:{ // 光菌の大社: 鳥居の門と月石の祭壇
   const wood='hakkai:abyssal_stone',light='hakkai:glow_moss',altar='hakkai:moonstone';
   for(const dz of [-3,3]){col(-4,dz,9,wood);col(4,dz,9,wood);}
   lineX(-5,5,10,-3,wood);lineX(-5,5,10,3,wood);
   lineX(-5,5,8,-3,light);lineX(-5,5,8,3,light);
   col(0,0,2,wood);add(0,3,0,altar);add(0,4,0,light);
   ring(1,5,light);add(-5,2,5,altar);add(5,2,-5,altar);
   break;
  }
  case 6:{ // 雲海の浮き環: 床から離れて浮く二重の環
   const cloud='hakkai:cloudstone',white='hakkai:aether_stone',light='hakkai:sky_crystal';
   ring(12,5,cloud);ring(13,5,white);
   for(const [dx,dz] of [[-5,0],[5,0],[0,-5],[0,5]]){add(dx,14,dz,cloud);add(dx,15,dz,light);}
   for(let y=14;y<=16;y++)add(0,y,0,white);add(0,17,0,light);
   for(const [dx,dz] of [[-2,-2],[2,-2],[-2,2],[2,2]]){for(let y=1;y<=11;y++)if(y%4===1)add(dx,y,dz,cloud);}
   break;
  }
  case 7:{ // 終着駅の大時計: 止んだ針の時計塔
   const stone='hakkai:clockstone',brass='hakkai:brasswork',glass='hakkai:timeglass';
   for(const [dx,dz] of [[-3,-3],[3,-3],[-3,3],[3,3]])col(dx,dz,15,stone);
   for(let dx=-3;dx<=3;dx++){col(dx,-3,15,stone);col(dx,3,15,stone);col(-3,dx,15,stone);}
   col(0,0,17,stone);
   for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++)if(Math.abs(Math.hypot(dx,dy)-3)<.6)add(dx,11+dy,3,brass);
   add(0,11,3,glass);add(1,12,3,glass);add(2,13,3,glass);
   add(0,18,0,glass);add(0,19,0,brass);
   ring(1,4,brass);
   break;
  }
 }
 return {ops:out,name:REALM_WONDERS[r].name,lore:REALM_WONDERS[r].lore};
}

export function originFacilityPlan(r,cx,cz,hash){
 if(!Number.isInteger(r)||r<0||r>7||!ORIGIN_FACILITIES[r])return undefined;
 // 極めてまれ: 1 区画あたり 3%。同じ区画はいつも同じ答え。
 if(hash(cx,cz,r,7101)>=.03)return undefined;
 const spec=ORIGIN_FACILITIES[r];
 const x=cx*16+8,z=cz*16+8,out=[],occupied=new Map();
 const add=(dx,dy,dz,type)=>{
  if(Math.abs(dx)>6||Math.abs(dz)>6||dy<1||dy>22)throw Error('origin plan out of bounds');
  const k=dx+','+dy+','+dz;if(occupied.has(k))return;
  occupied.set(k,out.length);out.push({x:x+dx,y:dy,z:z+dz,type});
 };
 // 壁や鎖の上書き（入口の灯りは壁の一部を置き換える）
 const carve=(dx,dy,dz,type)=>{
  if(Math.abs(dx)>6||Math.abs(dz)>6||dy<1||dy>22)throw Error('origin plan out of bounds');
  const k=dx+','+dy+','+dz,i=occupied.get(k);
  if(i!==undefined)out[i]={x:x+dx,y:dy,z:z+dz,type};
  else{occupied.set(k,out.length);out.push({x:x+dx,y:dy,z:z+dz,type});}
 };
 const col=(dx,dz,h,type,start=1)=>{for(let y=start;y<=h;y++)add(dx,y,dz,type);};
 const W=spec.wall;
 // 六角形の大室（半径 6・高さ 12）と、心臓を吊る鎖
 for(let dx=-6;dx<=6;dx++)for(let dz=-6;dz<=6;dz++){
  const q=Math.hypot(dx,dz);
  if(q<=6&&q>5.4)col(dx,dz,12,W);
 }
 // 心臓（界の核）と床の台座を先に置き、鎖は残りの隙間に吊る
 add(0,6,0,spec.core);
 for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.hypot(dx,dz)<=2.2)add(dx,1,dz,W);
 add(0,2,0,spec.core);
 for(let y=1;y<=12;y++)if(y!==2&&y!==6)add(0,y,0,'minecraft:iron_chain');
 // 4 方向の入口（灯りの門。壁の一部を灯りに置き換えて開ける）
 for(const [dx,dz] of [[0,6],[0,-6],[6,0],[-6,0]]){
  carve(dx,2,dz,'minecraft:air');carve(dx,3,dz,'minecraft:air');carve(dx,4,dz,'minecraft:shroomlight');
 }
 // 壁の紋章（心臓の石を 4 つ）と上の尖塔
 for(const [dx,dz] of [[-5,-2],[5,-2],[-5,2],[5,2]])add(dx,7,dz,spec.core);
 col(0,0,17,'minecraft:iron_chain',13);
 add(0,18,0,spec.core);
 return {ops:out,name:spec.name,lore:spec.lore};
}

// Large mottled ground patches amplify each realm's palette. They are not new
// engine biomes: valley beds and the moon grove take precedence in the caller.
export const REALM_SURFACES=[
 ['minecraft:grass_block','hakkai:wind_soil'],
 ['minecraft:moss_block','minecraft:dirt_with_roots'],
 ['minecraft:red_sand','hakkai:red_dune_stone'],
 ['minecraft:packed_ice','hakkai:mirror_ice'],
 ['hakkai:thunderstone','hakkai:copper_slate'],
 ['hakkai:glow_moss','hakkai:moonstone'],
 ['hakkai:cloudstone','hakkai:cloud_loam'],
 ['hakkai:clockstone','hakkai:brasswork']
];
export function realmSurface(r,x,z,noise,hash){
 if(!REALM_SURFACES[r])return undefined;
 const field=noise(x+137,z-113,190,r,1973),grain=hash(Math.floor(x/4),Math.floor(z/4),r,1979);
 // Mottling fades at the edge instead of replacing a whole square chunk.
 if(field<-.06+(grain-.5)*.22)return undefined;
 return REALM_SURFACES[r][noise(x-31,z+71,68,r,1987)>.04?1:0];
}
