// 巡礼地点の建物の設計（v7.2.3）。地点の名前ごとに別の建物にする。
// 座標は中心(0,0)・床の高さ0からの相対で、横は ±12（25×25）の中に収める。
// 石材は界ごと（P = PILGRIM_PALETTES の1つ）。同じ名前の地点も界ごとに石材が変わる。
//
// ops の形：{a:[x,y,z],b:[x,y,z],block,only?}
//  only がなければ空気・水・草花の所にだけ置く（床の段 y=0 だけは自然の地形も置き換える）。
//  only があれば、その種類のブロックだけを置き換える（窓・出入口・模様）。

export const PILGRIM_BASE_NAMES=Object.freeze(['風の道標','忘れられた野営地','見晴らしの岩棚']);
export const PILGRIM_FRONTIER_NAMES=Object.freeze(['古代の境界塔','風脈の渡り場','封印された見張り台']);
export const PILGRIM_DEEP_NAMES=Object.freeze([
 ['風鳴りの環状遺跡','草海の巡礼塔','最果ての風見砦'],
 ['苔霧の根脈聖堂','胞子湿原の鐘楼','深森の眠り門'],
 ['赤砂の断層神殿','流砂の刃塔','砂海の王墓'],
 ['白嶺の氷鏡宮','凍湖の観測楼','極北の晶壁砦'],
 ['雷稜の導電祭壇','銅嶺の嵐見塔','轟雷の落星門'],
 ['紫晶の地底聖域','菌庭の逆さ鐘楼','深淵の晶核殿'],
 ['雲海の浮遊回廊','天輪の風読塔','蒼穹の果ての門'],
 ['時止まりの分岐駅','残響の時計聖堂','終端の零時門']
]);
export function pilgrimName(realm,index){return index<3?PILGRIM_BASE_NAMES[index]:index<6?PILGRIM_FRONTIER_NAMES[index-3]:PILGRIM_DEEP_NAMES[realm]?.[index-6];}

const AIR='minecraft:air';
function kit(){
 const ops=[];
 const B=(x0,y0,z0,x1,y1,z1,block,only)=>{ops.push({a:[Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1)],b:[Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1)],block,...(only?{only}:{})});};
 const cut=(x0,y0,z0,x1,y1,z1,block)=>B(x0,y0,z0,x1,y1,z1,AIR,[block]);
 // 円（中心 cx,cz、半径 r0 より外・r1 以内）を、列ごとの箱で置く。
 const ring=(cx,cz,r0,r1,y0,y1,block,only)=>{const R=Math.floor(r1);for(let dx=-R;dx<=R;dx++){const zs=[];for(let dz=-R;dz<=R;dz++){const d=Math.hypot(dx,dz);if(d<=r1+.01&&d>r0)zs.push(dz);}let s;for(let i=0;i<zs.length;i++){if(s===undefined)s=zs[i];if(i===zs.length-1||zs[i+1]!==zs[i]+1){B(cx+dx,y0,cz+s,cx+dx,y1,cz+zs[i],block,only);s=undefined;}}}};
 const disc=(cx,cz,r,y0,y1,block,only)=>ring(cx,cz,-1,r,y0,y1,block,only);
 const walls=(x0,z0,x1,z1,y0,y1,block,only)=>{B(x0,y0,z0,x1,y1,z0,block,only);B(x0,y0,z1,x1,y1,z1,block,only);B(x0,y0,z0+1,x0,y1,z1-1,block,only);B(x1,y0,z0+1,x1,y1,z1-1,block,only);};
 const crenel=(x0,z0,x1,z1,y,block)=>{for(let x=x0;x<=x1;x+=2){B(x,y,z0,x,y,z0,block);B(x,y,z1,x,y,z1,block);}for(let z=z0+2;z<z1;z+=2){B(x0,y,z,x0,y,z,block);B(x1,y,z,x1,y,z,block);}};
 // 四角い塔（中は空洞、足場で登れる、上に胸壁）。
 const tower=(cx,cz,r,y0,h,P,{door=true,cap=true,floors=[],climb=true,wall=P.brick,corner=P.pillar}={})=>{
  walls(cx-r,cz-r,cx+r,cz+r,y0,y0+h,wall);
  for(const sx of [-r,r])for(const sz of [-r,r])B(cx+sx,y0,cz+sz,cx+sx,y0+h,cz+sz,corner);
  if(door)cut(cx-1,y0,cz-r,cx+1,y0+3,cz-r,wall);
  for(let y=y0+5;y<y0+h-1;y+=6){B(cx,y,cz-r,cx,y,cz-r,P.light,[wall]);B(cx,y,cz+r,cx,y,cz+r,P.light,[wall]);B(cx-r,y,cz,cx-r,y,cz,P.light,[wall]);B(cx+r,y,cz,cx+r,y,cz,P.light,[wall]);}
  for(const f of floors){B(cx-r+1,y0+f,cz-r+1,cx+r-1,y0+f,cz+r-1,P.trim);if(climb)cut(cx+r-1,y0+f,cz+r-1,cx+r-1,y0+f,cz+r-1,P.trim);}
  if(cap){B(cx-r-1,y0+h+1,cz-r-1,cx+r+1,y0+h+1,cz+r+1,P.trim);if(climb)cut(cx+r-1,y0+h+1,cz+r-1,cx+r-1,y0+h+1,cz+r-1,P.trim);crenel(cx-r-1,cz-r-1,cx+r+1,cz+r+1,y0+h+2,wall);}
  if(climb&&r>=2)B(cx+r-1,y0,cz+r-1,cx+r-1,y0+h+1,cz+r-1,'minecraft:scaffolding');
 };
 // 丸い塔。
 const round=(cx,cz,r,y0,h,block)=>ring(cx,cz,r-1,r,y0,y0+h,block);
 // ドーム（殻だけ）。
 const dome=(cx,cy,cz,r,block)=>{for(let dy=0;dy<=r;dy++){const rr=Math.sqrt(Math.max(0,r*r-dy*dy));ring(cx,cz,Math.max(-1,rr-1.2),rr,cy+dy,cy+dy,block);}};
 const pyramid=(cx,cz,r,y0,block)=>{for(let k=0;k<=r;k++)B(cx-r+k,y0+k,cz-r+k,cx+r-k,y0+k,cz+r-k,block);};
 // 門（x方向に開く。柱の幅 w、内のりの半幅 half、高さ h）。
 const gate=(cx,cz,half,h,w,depth,P,{lintel=3,top=P.accent}={})=>{
  B(cx-half-w,0,cz-depth,cx-half-1,h,cz+depth,P.pillar);B(cx+half+1,0,cz-depth,cx+half+w,h,cz+depth,P.pillar);
  B(cx-half-w-1,h+1,cz-depth-1,cx+half+w+1,h+lintel,cz+depth+1,P.brick);B(cx-half-w+1,h+lintel+1,cz-depth,cx+half+w-1,h+lintel+1,cz+depth,top);
  B(cx,h,cz,cx,h,cz,P.light);
 };
 return {ops,B,cut,ring,disc,walls,crenel,tower,round,dome,pyramid,gate};
}

// 名前ごとの設計。shape は土台の形（'disc' なら円、それ以外は四角）。
const DESIGNS={
 // ── 各界の拠点のそばの3地点 ──
 '風の道標':(k,P)=>{k.disc(0,0,9,0,0,P.brick);k.ring(0,0,7,8,0,0,P.trim,[P.brick]);
  k.B(-1,1,-1,1,3,1,P.brick);k.B(0,4,0,0,20,0,P.pillar);
  for(const [y,dx,dz,l] of [[15,1,0,5],[13,0,1,4],[17,-1,0,4],[11,0,-1,5]])k.B(dx>0?1:dx<0?-l:0,y,dz>0?1:dz<0?-l:0,dx>0?l:dx<0?-1:0,y,dz>0?l:dz<0?-1:0,P.trim);
  k.B(0,21,0,0,22,0,P.accent);k.B(0,23,0,0,23,0,P.light);
  for(let a=0;a<8;a++){const x=Math.round(Math.cos(a*Math.PI/4)*8),z=Math.round(Math.sin(a*Math.PI/4)*8);k.B(x,1,z,x,a%2?2:4,z,P.pillar);k.B(x,a%2?3:5,z,x,a%2?3:5,z,P.light);}
  return 'disc';},
 '忘れられた野営地':(k,P)=>{k.disc(0,0,11,0,0,'minecraft:coarse_dirt');
  for(let a=0;a<24;a++){if(a%6===0)continue;const x=Math.round(Math.cos(a*Math.PI/12)*11),z=Math.round(Math.sin(a*Math.PI/12)*11);k.B(x,1,z,x,2+(a*7%3),z,'minecraft:stripped_oak_log');}
  for(const [cx,cz,c] of [[-6,-4,'minecraft:white_wool'],[5,-5,'minecraft:brown_wool'],[-4,6,'minecraft:red_wool'],[6,5,'minecraft:white_wool']]){for(let h=0;h<4;h++)k.B(cx-3+h,1+h,cz-2,cx+3-h,1+h,cz+2,c);k.cut(cx-1,1,cz-2,cx+1,2,cz+2,c);}
  k.B(0,0,0,0,0,0,'minecraft:smooth_stone',null);k.B(0,1,0,0,1,0,'minecraft:campfire');
  for(const [x,z] of [[-2,0],[2,0],[0,-2],[0,2]])k.B(x,1,z,x,1,z,'minecraft:oak_log');
  k.B(-1,1,9,1,1,9,'minecraft:hay_block');k.B(8,1,-1,8,3,1,'minecraft:oak_fence');k.B(8,4,0,8,4,0,'minecraft:lantern');
  return 'disc';},
 '見晴らしの岩棚':(k,P)=>{k.B(-12,0,-12,12,0,12,P.base);
  for(let y=1;y<=16;y++){const r=Math.max(3,Math.round(9-y*.38));k.B(-r,y,-r+1,r-1,y,r,P.base);}
  k.B(-7,17,-7,7,17,7,P.trim);k.walls(-7,-7,7,7,18,18,'minecraft:oak_fence');k.cut(-1,18,-7,1,18,-7,'minecraft:oak_fence');
  for(let y=1;y<=16;y++){const a=y*Math.PI/4,x=Math.round(Math.cos(a)*10),z=Math.round(Math.sin(a)*10);k.B(x,y,z,x,y,z,P.brick);}
  k.B(-11,1,-11,-11,17,-11,'minecraft:scaffolding');k.B(-11,17,-11,-8,17,-8,P.trim);
  for(const [x,z] of [[-7,-7],[7,-7],[-7,7],[7,7]]){k.B(x,18,z,x,19,z,P.pillar);k.B(x,20,z,x,20,z,P.light);}
  k.B(0,18,0,0,18,0,P.accent);k.B(0,19,0,0,19,0,P.light);},
 // ── 大遠征地の3地点 ──
 '古代の境界塔':(k,P)=>{k.B(-12,0,-4,12,0,4,P.brick);k.B(-4,0,-12,4,0,12,P.brick);
  k.B(-12,1,-1,12,8,1,P.brick);k.crenel(-12,-1,12,1,9,P.trim);
  k.tower(0,0,4,0,24,P,{floors:[8,16]});k.cut(-3,1,-1,3,7,1,P.brick);k.cut(-3,9,-1,3,9,1,P.trim);k.B(-1,27,-1,1,30,1,P.accent);k.B(0,31,0,0,31,0,P.light);
  for(const x of [-12,12]){k.B(x-1,0,-2,x+1,11,2,P.pillar);k.B(x,12,0,x,12,0,P.light);}
  for(const x of [-9,-6,6,9])k.B(x,6,-1,x,6,1,P.light,[P.brick]);},
 '風脈の渡り場':(k,P)=>{k.B(-12,0,-12,12,0,12,P.base);
  for(let x=-12;x<=12;x++){const y=1+Math.round(7*Math.sin((x+12)/24*Math.PI));k.B(x,y,-2,x,y,2,P.brick);k.B(x,y+1,-2,x,y+1,-2,'minecraft:oak_fence');k.B(x,y+1,2,x,y+1,2,'minecraft:oak_fence');if(x%4===0){k.B(x,1,-3,x,y,-3,P.pillar);k.B(x,1,3,x,y,3,P.pillar);k.B(x,y+2,-2,x,y+2,-2,'minecraft:lantern');k.B(x,y+2,2,x,y+2,2,'minecraft:lantern');}}
  for(const x of [-12,12]){for(let i=0;i<3;i++)k.B(x-(x>0?i:-i),1,-2,x-(x>0?i:-i),i===2?1:1,2,P.trim);}
  for(const z of [-4,4]){k.B(-1,1,z,1,14,z,P.pillar);}k.B(-1,15,-5,1,16,5,P.brick);k.B(0,17,-3,0,17,3,P.accent);k.B(0,14,0,0,14,0,P.light);
  for(const z of [-9,9]){k.B(-10,1,z,10,1,z,'minecraft:blue_ice');k.B(-10,0,z,10,0,z,P.trim);}},
 '封印された見張り台':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);
  for(const sx of [-4,4])for(const sz of [-4,4])k.B(sx,1,sz,sx,14,sz,P.pillar);
  k.B(-6,15,-6,6,15,6,P.trim);k.walls(-5,-5,5,5,16,21,'minecraft:obsidian');k.B(-6,22,-6,6,22,6,P.roof);k.B(-3,23,-3,3,23,3,P.roof);k.B(0,24,0,0,26,0,P.accent);
  for(const [x,z] of [[0,-5],[0,5],[-5,0],[5,0]])k.B(x,18,z,x,19,z,'minecraft:crying_obsidian',['minecraft:obsidian']);
  k.B(3,1,-3,3,15,-3,'minecraft:scaffolding');k.cut(3,15,-3,3,15,-3,P.trim);
  for(const [x,z] of [[-10,-10],[10,-10],[-10,10],[10,10]]){k.B(x,1,z,x,6,z,'minecraft:obsidian');k.B(x,7,z,x,7,z,P.light);k.B(x,8,z,x,14,z,'minecraft:iron_chain');}
  k.B(0,16,0,0,16,0,'minecraft:lodestone');},
 // ── 第1界 ──
 '風鳴りの環状遺跡':(k,P)=>{k.disc(0,0,12,0,0,P.brick);k.ring(0,0,10,11,0,0,P.trim,[P.brick]);
  for(let a=0;a<10;a++){const t=a*Math.PI/5,x=Math.round(Math.cos(t)*9),z=Math.round(Math.sin(t)*9),x2=Math.round(Math.cos(t+.3)*9),z2=Math.round(Math.sin(t+.3)*9);if(a===3)continue;k.B(x,1,z,x,8,z,P.pillar);k.B(x2,1,z2,x2,8,z2,P.pillar);k.B(Math.min(x,x2),9,Math.min(z,z2),Math.max(x,x2),9,Math.max(z,z2),P.brick);}
  k.disc(0,0,2,1,1,P.trim);k.B(0,2,0,0,6,0,P.accent);k.B(0,7,0,0,7,0,P.light);return 'disc';},
 '草海の巡礼塔':(k,P)=>{k.disc(0,0,10,0,0,P.brick);k.round(0,0,5,1,28,P.brick);k.cut(-1,1,-5,1,4,-5,P.brick);
  for(let y=1;y<=28;y++){const t=y*Math.PI/6,x=Math.round(Math.cos(t)*3),z=Math.round(Math.sin(t)*3);k.B(x,y,z,x,y,z,P.trim);}
  for(let y=6;y<28;y+=7)for(const [x,z] of [[0,-5],[0,5],[-5,0],[5,0]])k.B(x,y,z,x,y,z,P.light,[P.brick]);
  k.disc(0,0,6,29,29,P.trim);k.dome(0,30,0,4,P.roof);k.B(0,35,0,0,35,0,P.light);return 'disc';},
 '最果ての風見砦':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);k.walls(-10,-10,10,10,1,7,P.brick);k.crenel(-10,-10,10,10,8,P.trim);k.cut(-1,1,-10,1,4,-10,P.brick);
  for(const sx of [-10,10])for(const sz of [-10,10])k.tower(sx,sz,2,0,11,P,{door:false,climb:false});
  k.tower(0,0,3,0,16,P,{floors:[8]});k.B(0,20,0,0,24,0,P.pillar);k.B(-3,23,0,3,23,0,P.trim);k.B(0,23,-2,0,23,2,P.trim);k.B(0,25,0,0,25,0,P.light);},
 // ── 第2界 ──
 '苔霧の根脈聖堂':(k,P)=>{k.B(-8,0,-12,8,0,12,P.brick);k.walls(-7,-12,7,12,1,10,P.brick);k.cut(-2,1,-12,2,6,-12,P.brick);
  for(let z=-9;z<=9;z+=3){k.B(-6,1,z,-6,10,z,'minecraft:dark_oak_log');k.B(6,1,z,6,10,z,'minecraft:dark_oak_log');k.B(-7,6,z,-7,8,z,P.light,[P.brick]);k.B(7,6,z,7,8,z,P.light,[P.brick]);}
  for(let k2=0;k2<=7;k2++)k.B(-7+k2,11+k2,-12,7-k2,11+k2,12,P.roof);
  k.B(-1,1,9,1,3,11,P.accent);k.B(0,4,10,0,4,10,P.light);
  for(const [x,z] of [[-11,-10],[11,-6],[-11,4],[11,9]]){k.B(x,0,z,x,6,z,'minecraft:dark_oak_log');k.B(x-1,6,z-1,x+1,7,z+1,'minecraft:moss_block');}
  k.B(-1,19,-12,1,24,-10,P.brick);k.B(0,25,-11,0,25,-11,P.light);},
 '胞子湿原の鐘楼':(k,P)=>{k.B(-12,0,-12,12,0,12,'minecraft:mud_bricks');
  k.tower(0,0,4,0,20,P,{floors:[10]});k.B(-4,21,-4,4,21,4,P.trim);
  for(const sx of [-4,4])for(const sz of [-4,4])k.B(sx,22,sz,sx,26,sz,P.pillar);k.B(-5,27,-5,5,27,5,P.roof);k.B(-3,28,-3,3,28,3,P.roof);k.B(-1,29,-1,1,29,1,P.roof);k.B(0,30,0,0,31,0,P.accent);
  k.B(0,26,0,0,26,0,'minecraft:iron_chain');k.B(0,25,0,0,25,0,'minecraft:bell');
  for(const [x,z] of [[-9,-8],[8,-9],[-8,9],[9,7],[-10,1]]){k.B(x,1,z,x,4,z,'minecraft:mushroom_stem');k.B(x-2,5,z-2,x+2,5,z+2,'minecraft:red_mushroom_block');}},
 '深森の眠り門':(k,P)=>{k.B(-12,0,-4,12,0,4,P.brick);k.gate(0,0,4,16,3,2,P,{lintel:3});
  k.B(-12,1,-1,-8,6,1,P.brick);k.B(8,1,-1,12,6,1,P.brick);
  for(const [x,z] of [[-7,-3],[7,3],[-6,3],[6,-3]]){k.B(x,1,z,x,18,z,'minecraft:dark_oak_log');}
  k.B(-9,17,-4,9,19,4,'minecraft:dark_oak_leaves');k.B(-4,10,0,4,12,0,'minecraft:dark_oak_leaves');k.B(0,12,0,0,12,0,P.light);
  k.B(-3,1,-6,3,1,-6,P.trim);k.B(-3,1,6,3,1,6,P.trim);},
 // ── 第3界 ──
 '赤砂の断層神殿':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);
  k.B(-11,1,-9,-1,1,9,P.trim);k.B(1,3,-9,11,3,9,P.trim);
  for(const z of [-8,-4,0,4,8]){k.B(-10,2,z,-10,10,z,P.pillar);k.B(-3,2,z,-3,10,z,P.pillar);k.B(3,4,z,3,12,z,P.pillar);k.B(10,4,z,10,12,z,P.pillar);}
  k.B(-11,11,-9,-1,12,9,P.roof);k.B(1,13,-9,11,14,9,P.roof);k.B(-11,13,-9,-1,13,9,P.accent);k.B(1,15,-9,11,15,9,P.accent);
  k.B(-6,2,0,-6,3,0,P.light);k.B(6,4,0,6,5,0,P.light);k.B(0,1,-12,0,1,12,'minecraft:red_sand');},
 '流砂の刃塔':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);
  for(let y=1;y<=32;y++){const w=Math.max(0,Math.round(6-y*.19)),d=Math.max(0,Math.round(2-y*.05));k.B(-w,y,-d,w,y,d,y%6===0?P.trim:P.brick);}
  k.cut(-1,1,-2,1,4,-2,P.brick);k.B(0,33,0,0,33,0,P.light);
  for(const [x,z] of [[-10,-10],[10,10]])k.B(x,1,z,x,5,z,P.pillar);for(const [x,z] of [[10,-10],[-10,10]])k.B(x,1,z,x,8,z,P.pillar);
  for(const y of [8,16,24])k.B(0,y,-2,0,y,-2,P.light,[P.brick]);},
 '砂海の王墓':(k,P)=>{k.pyramid(0,0,12,0,P.brick);for(let i=0;i<=11;i+=3)k.B(-12+i,i,-12+i,12-i,i,-12+i,P.trim,[P.brick]);
  k.B(-1,1,-12,1,4,-3,AIR,[P.brick]);k.B(-3,1,-3,3,5,3,AIR,[P.brick]);k.B(0,1,0,0,1,0,P.accent);k.B(0,2,0,0,2,0,'minecraft:gold_block');k.B(0,5,0,0,5,0,P.light,[AIR]);
  k.B(0,13,0,0,13,0,P.accent);k.B(0,14,0,0,14,0,P.light);},
 // ── 第4界 ──
 '白嶺の氷鏡宮':(k,P)=>{k.B(-12,0,-12,12,0,12,'minecraft:packed_ice');k.walls(-9,-9,9,9,1,9,P.brick);k.cut(-2,1,-9,2,6,-9,P.brick);
  k.dome(0,10,0,9,'minecraft:packed_ice');for(const [x,z] of [[-9,-9],[9,-9],[-9,9],[9,9]]){k.round(x,z,2,1,14,P.trim);k.dome(x,15,z,2,'minecraft:blue_ice');k.B(x,18,z,x,18,z,P.light);}
  for(const z of [-5,0,5]){k.B(-9,4,z,-9,7,z,'minecraft:light_blue_stained_glass',[P.brick]);k.B(9,4,z,9,7,z,'minecraft:light_blue_stained_glass',[P.brick]);}
  k.B(0,20,0,0,21,0,P.accent);k.B(0,1,0,0,1,0,P.light);},
 '凍湖の観測楼':(k,P)=>{k.disc(0,0,12,0,0,'minecraft:blue_ice');k.ring(0,0,10,12,0,0,P.trim,['minecraft:blue_ice']);
  k.round(0,0,4,1,18,P.brick);k.cut(-1,1,-4,1,4,-4,P.brick);k.B(3,1,0,3,19,0,'minecraft:scaffolding');k.disc(0,0,7,19,19,P.trim);k.cut(3,19,0,3,19,0,P.trim);
  k.ring(0,0,6,7,20,20,'minecraft:iron_bars');k.dome(0,20,0,4,'minecraft:glass');k.B(0,21,0,0,21,0,'minecraft:end_rod');k.B(0,24,0,0,24,0,P.light,['minecraft:glass']);
  for(let a=0;a<6;a++){const x=Math.round(Math.cos(a*Math.PI/3)*10),z=Math.round(Math.sin(a*Math.PI/3)*10);k.B(x,1,z,x,3,z,P.accent);}return 'disc';},
 '極北の晶壁砦':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);k.walls(-11,-11,11,11,1,9,P.accent);k.walls(-10,-10,10,10,1,9,P.brick);k.cut(-1,1,-11,1,4,-10,P.accent);k.cut(-1,1,-10,1,4,-10,P.brick);
  for(let x=-11;x<=11;x+=3){k.B(x,10,-11,x,12,-11,P.accent);k.B(x,10,11,x,12,11,P.accent);k.B(-11,10,x,-11,12,x,P.accent);k.B(11,10,x,11,12,x,P.accent);}
  k.tower(0,0,3,0,14,P,{floors:[7]});k.B(-1,17,-1,1,20,1,P.accent);k.B(0,21,0,0,21,0,P.light);},
 // ── 第5界 ──
 '雷稜の導電祭壇':(k,P)=>{k.disc(0,0,12,0,0,P.brick);k.disc(0,0,7,1,1,P.trim);k.disc(0,0,4,2,2,P.brick);k.B(-1,3,-1,1,3,1,P.accent);
  for(const [x,z] of [[0,0]])k.B(x,4,z,x,4,z,'minecraft:copper_block');k.B(0,5,0,0,5,0,'minecraft:lightning_rod');
  for(let a=0;a<8;a++){const x=Math.round(Math.cos(a*Math.PI/4)*10),z=Math.round(Math.sin(a*Math.PI/4)*10);k.B(x,1,z,x,a%2?9:13,z,P.pillar);k.B(x,a%2?10:14,z,x,a%2?10:14,z,'minecraft:lightning_rod');k.B(x,a%2?5:7,z,x,a%2?5:7,z,P.light,[P.pillar]);}
  k.ring(0,0,9,10,6,6,'minecraft:iron_chain');return 'disc';},
 '銅嶺の嵐見塔':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);k.tower(0,0,4,0,26,P,{floors:[9,18],wall:'minecraft:cut_copper',corner:'minecraft:copper_block'});
  k.B(-6,10,-6,6,10,6,'minecraft:copper_grate');k.cut(-4,10,-4,4,10,4,'minecraft:copper_grate');
  k.B(0,29,0,0,33,0,'minecraft:copper_block');k.B(0,34,0,0,34,0,'minecraft:lightning_rod');k.B(-2,31,0,2,31,0,'minecraft:copper_grate');
  for(const [x,z] of [[-10,-10],[10,-10],[-10,10],[10,10]]){k.B(x,1,z,x,8,z,'minecraft:copper_block');k.B(x,9,z,x,9,z,'minecraft:copper_bulb');}},
 '轟雷の落星門':(k,P)=>{k.B(-12,0,-5,12,0,5,P.brick);k.gate(0,0,4,15,2,2,P,{lintel:2});
  k.dome(0,22,0,3,P.accent);for(let dy=-3;dy<=0;dy++)k.B(0,22+dy,0,0,22+dy,0,P.light);
  for(const [x,y] of [[-9,8],[9,12],[-6,20],[7,23]]){k.B(x,y,0,x,y,0,P.light);k.B(x,1,-4,x,1,-4,P.accent);}
  k.B(-12,1,-1,-7,4,1,P.trim);k.B(7,1,-1,12,4,1,P.trim);},
 // ── 第6界（天井があるので低め） ──
 '紫晶の地底聖域':(k,P)=>{k.disc(0,0,12,0,0,P.brick);k.ring(0,0,9,12,1,1,P.trim);
  for(let a=0;a<12;a++){const x=Math.round(Math.cos(a*Math.PI/6)*8),z=Math.round(Math.sin(a*Math.PI/6)*8);k.B(x,1,z,x,2+a%3*2,z,'minecraft:amethyst_block');k.B(x,3+a%3*2,z,x,3+a%3*2,z,'minecraft:amethyst_cluster');}
  // v2.2.4: 内側の 8 本の柱も結晶つきに。中央は芽生えたアメジスト——時間がたつと尖りが伸びて、くり返し収穫できる。
  for(let a=0;a<8;a++){const x=Math.round(Math.cos(a*Math.PI/4)*5),z=Math.round(Math.sin(a*Math.PI/4)*5);k.B(x,1,z,x,1+a%2,z,'minecraft:amethyst_block');k.B(x,1+a%2+1,z,x,1+a%2+1,z,'minecraft:amethyst_cluster');}
  k.disc(0,0,3,1,2,P.brick);k.B(0,3,0,0,5,0,'minecraft:budding_amethyst');k.B(0,6,0,0,7,0,'minecraft:amethyst_block');k.B(0,8,0,0,8,0,P.light);k.ring(0,0,3,4,10,10,'minecraft:amethyst_block');return 'disc';},
 '菌庭の逆さ鐘楼':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);
  for(let y=1;y<=14;y++){const r=Math.min(8,1+Math.floor(y/2));k.walls(-r,-r,r,r,y,y,P.brick);}
  k.B(-8,15,-8,8,15,8,P.roof);k.B(0,14,0,0,14,0,'minecraft:iron_chain');k.B(0,13,0,0,13,0,'minecraft:bell');
  for(const [x,z] of [[-10,-10],[10,-9],[-9,10],[10,10]]){k.B(x,1,z,x,5,z,'minecraft:mushroom_stem');k.B(x-1,6,z-1,x+1,6,z+1,'minecraft:shroomlight');}
  k.cut(-1,1,-8,1,3,-1,P.brick);k.B(0,1,0,0,1,0,P.light);},
 '深淵の晶核殿':(k,P)=>{k.B(-12,0,-12,12,0,12,P.brick);k.walls(-10,-10,10,10,1,10,P.brick);k.cut(-2,1,-10,2,5,-10,P.brick);
  for(const sx of [-10,10])for(const sz of [-10,10])k.B(sx,1,sz,sx,12,sz,P.pillar);
  k.B(-10,11,-10,10,11,10,P.roof);k.dome(0,2,0,3,'minecraft:purple_stained_glass');k.B(0,3,0,0,5,0,P.accent);k.B(0,1,0,0,2,0,P.light);
  for(const [x,z] of [[-6,-6],[6,-6],[-6,6],[6,6]]){k.B(x,1,z,x,4,z,'minecraft:crying_obsidian');k.B(x,5,z,x,5,z,P.light);}},
 // ── 第7界 ──
 '雲海の浮遊回廊':(k,P)=>{k.B(-12,0,-3,12,0,3,P.brick);
  for(let x=-6;x<=6;x++){k.B(x,7,-3,x,7,3,P.trim);if(x%3===0){k.B(x,1,-3,x,6,-3,P.pillar);k.B(x,1,3,x,6,3,P.pillar);k.B(x,8,-3,x,8,3,P.roof);}}
  k.B(-6,9,-2,6,9,2,P.roof);k.B(-6,10,0,6,10,0,P.accent);
  for(const x of [-12,12]){k.tower(x>0?9:-9,0,3,0,14,P,{door:true,floors:[7]});}
  for(const x of [-6,0,6])k.B(x,6,0,x,6,0,P.light);},
 '天輪の風読塔':(k,P)=>{k.disc(0,0,10,0,0,P.brick);k.round(0,0,3,1,24,P.brick);k.cut(-1,1,-3,1,4,-3,P.brick);k.B(1,1,1,1,25,1,'minecraft:scaffolding');
  k.disc(0,0,4,25,25,P.trim);k.cut(1,25,1,1,25,1,P.trim);
  for(let a=0;a<32;a++){const t=a*Math.PI/16,x=Math.round(Math.cos(t)*10),y=28+Math.round(Math.sin(t)*0);const z=Math.round(Math.sin(t)*10);k.B(x,y,z,x,y,z,P.accent);}
  for(const [x,z] of [[0,-10],[0,10],[-10,0],[10,0]]){k.B(x,26,z,x,27,z,P.pillar);k.B(Math.sign(x)*4,27,Math.sign(z)*4,x,27,z,P.trim);}
  k.B(0,26,0,0,30,0,P.pillar);k.B(0,31,0,0,31,0,P.light);return 'disc';},
 '蒼穹の果ての門':(k,P)=>{k.B(-12,0,-6,12,0,6,P.brick);k.gate(0,0,5,22,3,2,P,{lintel:3});
  k.B(-3,26,-1,3,28,1,P.accent);k.B(0,29,0,0,29,0,P.light);
  for(let i=0;i<5;i++){k.B(-12+i,1+i,-1,-12+i,1+i,1,P.trim);k.B(12-i,1+i,-1,12-i,1+i,1,P.trim);}
  for(const x of [-9,9]){k.B(x,1,-5,x,10,-5,P.pillar);k.B(x,1,5,x,10,5,P.pillar);k.B(x,11,-5,x,11,5,P.trim);k.B(x,12,0,x,12,0,P.light);}},
 // ── 第8界 ──
 '時止まりの分岐駅':(k,P)=>{k.B(-12,0,-12,12,0,12,P.base);
  for(const z of [-8,0,8])k.B(-12,1,z,12,1,z,'minecraft:rail');
  for(const z of [-4,4]){k.B(-12,1,z-1,12,1,z+1,P.trim);for(let x=-10;x<=10;x+=5)k.B(x,2,z,x,7,z,P.pillar);}
  k.B(-12,8,-6,12,8,6,P.roof);k.B(-12,9,-3,12,9,3,P.roof);
  k.tower(0,-11,1,0,14,P,{door:false,climb:false,cap:false});k.B(-2,12,-12,2,16,-12,P.trim);for(let a=0;a<8;a++){const x=Math.round(Math.cos(a*Math.PI/4)*2),y=14+Math.round(Math.sin(a*Math.PI/4)*2);k.B(x,y,-12,x,y,-12,P.accent,[P.trim]);}k.B(0,14,-12,0,14,-12,P.light,[P.trim]);
  for(const x of [-10,0,10])k.B(x,7,0,x,7,0,'minecraft:lantern');},
 '残響の時計聖堂':(k,P)=>{k.B(-9,0,-12,9,0,12,P.brick);k.walls(-8,-6,8,12,1,11,P.brick);
  for(let k2=0;k2<=8;k2++)k.B(-8+k2,12+k2,-6,8-k2,12+k2,12,P.roof);
  for(const z of [-2,3,8]){k.B(-8,5,z,-8,9,z,'minecraft:orange_stained_glass',[P.brick]);k.B(8,5,z,8,9,z,'minecraft:orange_stained_glass',[P.brick]);}
  k.B(-2,1,9,2,3,11,P.accent);k.B(0,4,10,0,4,10,P.light);
  k.tower(0,-9,3,0,26,P,{door:true,floors:[10,20]});k.cut(-1,1,-6,1,5,-6,P.brick);
  for(let a=0;a<12;a++){const x=Math.round(Math.cos(a*Math.PI/6)*2.4),y=17+Math.round(Math.sin(a*Math.PI/6)*2.4);k.B(x,y,-12,x,y,-12,a%3===0?P.light:P.accent,[P.brick]);}
  k.B(0,17,-12,0,19,-12,P.trim,[P.brick]);k.B(0,17,-12,2,17,-12,P.trim,[P.brick]);k.B(0,29,-9,0,33,-9,P.accent);},
 '終端の零時門':(k,P)=>{k.B(-12,0,-4,12,0,4,P.brick);
  for(let a=0;a<48;a++){const t=a*Math.PI/24,x=Math.round(Math.cos(t)*10),y=11+Math.round(Math.sin(t)*10);if(y<1)continue;k.B(x,y,-1,x,y,1,a%4===0?P.light:P.accent);}
  k.B(0,11,0,0,19,0,P.trim);k.B(0,11,0,5,11,0,P.trim);k.B(0,11,0,0,11,0,P.light);
  for(const x of [-11,11]){k.B(x,1,-3,x,6,3,P.pillar);k.B(x,7,0,x,7,0,P.light);}
  k.B(-3,1,-4,3,1,-4,P.trim);k.B(-3,1,4,3,1,4,P.trim);}
};

export function pilgrimDesign(realm,index,P){
 const name=pilgrimName(realm,index),k=kit();
 const make=DESIGNS[name];const shape=make?make(k,P):undefined;
 // y が負にならないよう、また範囲外にはみ出さないように切りそろえる。
 const ops=k.ops.map(o=>({...o,a:[Math.max(-12,o.a[0]),Math.max(0,o.a[1]),Math.max(-12,o.a[2])],b:[Math.min(12,o.b[0]),Math.max(0,o.b[1]),Math.min(12,o.b[2])]})).filter(o=>o.a[0]<=o.b[0]&&o.a[2]<=o.b[2]&&o.a[1]<=o.b[1]);
 return {name,ops,shape:shape==='disc'?'disc':'square',known:Boolean(make)};
}
export const PILGRIM_DESIGN_NAMES=Object.freeze(Object.keys(DESIGNS));
