// 地下遺跡（v8.0.0）：八界の地下に眠る、部屋がいくつも連なるダンジョン。
//
// 地上には石の門が立ち、そこから階段で地下へ降りる。中は 4×4 の部屋が通路で
// つながった迷路で（種からの深さ優先探索＋抜け道2本）、
//  - 入口の間（entrance）：門からの階段が降りてくる
//  - 宝物の間（vault）：真ん中に物資の樽
//  - 柱の間（hall）：太い柱が4本
//  - 墓所（crypt）：蜘蛛の巣と、ときどき樽
//  - 覇者の間（boss）：入口からいちばん遠い部屋。天井が高く、奥の祭壇に宝物庫の樽2つ。
//    入ると、その遺跡の主「覇者」が目覚める（ruins_runtime.js）。
// 空の浮島群（6）では地下がないので、島の上に建つ「天空の宝物殿」になる。
// 暗い地下庭園（5）には元から地下の迷宮（dark_dungeon）があるので置かない。
// ブロックは列ごとに決まる（column）ので、各チャンクは自分の列だけを書く。
export const RUIN_CELL=416, RUIN_N=4, RUIN_STEP=12, RUIN_SIZE=RUIN_N*RUIN_STEP;
export const RUIN_REALMS=Object.freeze([0,1,2,3,4,6,7]);
export const RUIN_NAMES=Object.freeze(['風の古墳','霧の地下墓所','砂王の地下宮','氷の地下聖堂','雷鳴の坑道遺跡',null,'天空の宝物殿','刻の地下回廊']);
export const ROOM_H=5, BOSS_H=7;
export const PALETTES=Object.freeze([
 Object.freeze({wall:'minecraft:mossy_stone_bricks',floor:'minecraft:stone_bricks',accent:'minecraft:chiseled_stone_bricks',light:'minecraft:lantern'}),
 Object.freeze({wall:'minecraft:mossy_cobblestone',floor:'minecraft:mud_bricks',accent:'minecraft:mossy_stone_bricks',light:'minecraft:lantern'}),
 Object.freeze({wall:'minecraft:cut_sandstone',floor:'minecraft:smooth_sandstone',accent:'minecraft:chiseled_sandstone',light:'minecraft:lantern'}),
 Object.freeze({wall:'minecraft:packed_ice',floor:'minecraft:polished_diorite',accent:'minecraft:blue_ice',light:'minecraft:soul_lantern'}),
 Object.freeze({wall:'minecraft:polished_blackstone_bricks',floor:'minecraft:waxed_cut_copper',accent:'minecraft:waxed_oxidized_copper',light:'minecraft:lantern'}),
 null,
 Object.freeze({wall:'minecraft:quartz_bricks',floor:'minecraft:smooth_quartz',accent:'minecraft:chiseled_quartz_block',light:'minecraft:sea_lantern'}),
 Object.freeze({wall:'minecraft:end_stone_bricks',floor:'minecraft:purpur_block',accent:'minecraft:purpur_pillar',light:'minecraft:soul_lantern'})
]);
const mod=(n,m)=>((n%m)+m)%m;

// 部屋と通路の配置（種 rand(i) から決まる）
export function ruinLayout(rand){
 const N=RUIN_N,open=new Set(),seen=new Set(),key=(a,b,c,d)=>a<c||a===c&&b<d?`${a},${b}|${c},${d}`:`${c},${d}|${a},${b}`;
 const entry=Math.floor(rand(0)*N);let i=1;
 const stack=[[0,entry]];seen.add(`0,${entry}`);
 while(stack.length){
  const [x,z]=stack[stack.length-1];
  const next=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>[x+dx,z+dz]).filter(([a,b])=>a>=0&&b>=0&&a<N&&b<N&&!seen.has(`${a},${b}`));
  if(!next.length){stack.pop();continue;}
  const [a,b]=next[Math.floor(rand(i++)*next.length)];open.add(key(x,z,a,b));seen.add(`${a},${b}`);stack.push([a,b]);
 }
 // 抜け道2本（行き止まりばかりにしない）
 for(let k=0;k<2;k++){
  const x=Math.floor(rand(i++)*N),z=Math.floor(rand(i++)*N),h=rand(i++)<.5;
  const a=h?x+1:x,b=h?z:z+1;if(a<N&&b<N)open.add(key(x,z,a,b));
 }
 // 入口からの距離（いちばん遠い部屋が覇者の間）
 const dist=new Map([[`0,${entry}`,0]]),queue=[[0,entry]];
 while(queue.length){
  const [x,z]=queue.shift(),d=dist.get(`${x},${z}`);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz;if(a<0||b<0||a>=N||b>=N||dist.has(`${a},${b}`)||!open.has(key(x,z,a,b)))continue;dist.set(`${a},${b}`,d+1);queue.push([a,b]);}
 }
 let boss=[0,entry],far=-1;
 for(const [k,d] of dist){if(d>far){far=d;boss=k.split(',').map(Number);}}
 const rooms=[];let vaults=0;
 for(let x=0;x<N;x++)for(let z=0;z<N;z++){
  let type;
  if(x===0&&z===entry)type='entrance';
  else if(x===boss[0]&&z===boss[1])type='boss';
  else{const u=rand(i++);type=u<.32?'vault':u<.66?'hall':'crypt';}
  if(type==='vault')vaults++;
  rooms.push({gx:x,gz:z,type,index:x*N+z});
 }
 // 宝物の間は少なくとも2つ
 for(const room of rooms){if(vaults>=2)break;if(room.type==='crypt'||room.type==='hall'){room.type='vault';vaults++;}}
 return {entry,boss,open:(a,b,c,d)=>open.has(key(a,b,c,d)),rooms,edges:open.size};
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius)
export function createRuins({hash,base,clear,level,avoid=()=>false,minY=-50}){
 const cells=new Map();
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  let v;
  if(RUIN_REALMS.includes(r)&&hash(gx,gz,r,9701)<(r===6?.3:.75)){
   const cx=Math.round((gx+.25+hash(gx,gz,r,9703)*.5)*RUIN_CELL),cz=Math.round((gz+.25+hash(gx,gz,r,9705)*.5)*RUIN_CELL);
   const seed=Math.floor(hash(gx,gz,r,9707)*1e9),rand=i=>hash(seed%100003,i,r,9709);
   const layout=ruinLayout(rand),x0=cx-RUIN_SIZE/2,z0=cz-RUIN_SIZE/2,W=level(r),sky=r===6;
   const G=base(r,cx,cz);
   let ok=G>0&&(W===null||G>=W+3)&&!avoid(r,cx,cz,RUIN_SIZE/2+18);
   let F,len=0,mouth;
   if(ok&&sky){
    F=G+1;mouth={x:x0-3,z:z0+layout.entry*RUIN_STEP+6};
    ok=clear(r,cx,cz,30);
   }else if(ok){
    let minG=G;
    for(const [dx,dz] of [[0,0],[RUIN_SIZE,0],[0,RUIN_SIZE],[RUIN_SIZE,RUIN_SIZE],[RUIN_SIZE/2,0],[0,RUIN_SIZE/2],[RUIN_SIZE,RUIN_SIZE/2],[RUIN_SIZE/2,RUIN_SIZE]]){
     const g=base(r,x0+dx,z0+dz);if(g<0||(W!==null&&g<W+2)){ok=false;break;}minG=Math.min(minG,g);
    }
    F=minG-13;
    if(ok&&(F<G-30||F<minY+6))ok=false;
    if(ok){
     const mz=z0+layout.entry*RUIN_STEP+6,mg=base(r,x0-(G-F),mz);
     len=Math.max(6,(mg>0?mg:G)-F+1);mouth={x:x0-len,z:mz};
     ok=len<=30&&clear(r,cx,cz,30)&&clear(r,mouth.x,mouth.z,8)&&(W===null||(mg>0&&mg>=W+2));
    }
   }
   if(ok)v={r,x:cx,z:cz,x0,z0,F,len,sky,mouth,layout,name:RUIN_NAMES[r],seed,reach:RUIN_SIZE/2+len+4,id:`${r}:${cx},${cz}`};
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 function near(r,x,z){
  if(!RUIN_REALMS.includes(r))return undefined;
  const gx=Math.floor(x/RUIN_CELL),gz=Math.floor(z/RUIN_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
   const c=cell(r,gx+dx,gz+dz);if(!c)continue;
   if(x>=c.x0-c.len-3&&x<=c.x0+RUIN_SIZE+1&&z>=c.z0-1&&z<=c.z0+RUIN_SIZE+1)return c;
  }
  return undefined;
 }
 // ある部屋（遺跡の中の座標）
 function roomAt(c,x,z){
  const lx=x-c.x0,lz=z-c.z0;if(lx<0||lz<0||lx>=RUIN_SIZE||lz>=RUIN_SIZE)return undefined;
  const gx=Math.floor(lx/RUIN_STEP),gz=Math.floor(lz/RUIN_STEP),room=c.layout.rooms[gx*RUIN_N+gz];
  const ix=mod(lx,RUIN_STEP),iz=mod(lz,RUIN_STEP);
  return {...room,inside:ix>=2&&ix<=10&&iz>=2&&iz<=10,centre:{x:c.x0+gx*RUIN_STEP+6,z:c.z0+gz*RUIN_STEP+6}};
 }
 // 列ごとのブロック：{carve:[[y0,y1]], parts:[[y0,y1,block]], barrels:[{y,grade}], ruin}
 function column(r,x,z,top){
  const c=near(r,x,z);if(!c)return undefined;
  const P=PALETTES[r],F=c.F,roof=F+BOSS_H,lx=x-c.x0,lz=z-c.z0,out={carve:[],parts:[],barrels:[],ruin:c};
  const ez=c.layout.entry*RUIN_STEP;
  // 入口の階段（地下）／入口の張り出し（空）
  if(lx<0){
   const s=-lx,iz=lz-ez;
   if(iz<4||iz>8)return undefined;
   const side=iz===4||iz===8;
   if(c.sky){
    if(s>3)return undefined;
    out.parts.push([F-1,F-1,P.floor]);
    if(side&&s===3)out.parts.push([F,F+3,P.accent],[F+4,F+4,P.light]);
    return out;
   }
   if(s>c.len+1)return undefined;
   const fy=F+Math.max(0,s-1);
   if(s<=c.len){
    out.parts.push([fy-1,fy-1,P.floor]);
    if(side)out.parts.push([fy,fy+4,P.wall]);
    else{
     out.carve.push([fy,fy+3]);
     if(top>=fy+5)out.parts.push([fy+4,fy+4,P.wall]);
    }
   }
   // 地上の門：口の2列に柱と横木、灯り
   if(s>=c.len-1){
    const g=Math.max(top,fy);
    if(side)out.parts.push([g+1,g+5,P.accent]);
    out.parts.push([g+6,g+6,P.wall]);
    if(side&&s===c.len+1)out.parts.push([g+7,g+7,P.light]);
   }
   return out;
  }
  if(lx>RUIN_SIZE||lz<0||lz>RUIN_SIZE)return undefined;
  const ix=mod(lx,RUIN_STEP),iz=mod(lz,RUIN_STEP);
  const gx=Math.min(RUIN_N-1,Math.floor(lx/RUIN_STEP)),gz=Math.min(RUIN_N-1,Math.floor(lz/RUIN_STEP));
  const room=c.layout.rooms[gx*RUIN_N+gz],h=room.type==='boss'?BOSS_H:ROOM_H;
  out.parts.push([F-1,F-1,P.floor]);
  const interior=lx<RUIN_SIZE&&lz<RUIN_SIZE&&ix>=2&&ix<=10&&iz>=2&&iz<=10;
  // 通路（3幅・高さ4）：隣の部屋との壁を抜ける
  let corridor=false;
  if(!interior&&lx<RUIN_SIZE&&lz<RUIN_SIZE){
   if((ix>=11||ix<=1)&&iz>=5&&iz<=7){const a=ix>=11?gx:gx-1;if(a>=0&&a+1<RUIN_N&&c.layout.open(a,gz,a+1,gz))corridor=true;}
   if((iz>=11||iz<=1)&&ix>=5&&ix<=7){const b=iz>=11?gz:gz-1;if(b>=0&&b+1<RUIN_N&&c.layout.open(gx,b,gx,b+1))corridor=true;}
   // 入口の間の西の壁は階段（空なら扉）へ抜ける
   if(gx===0&&ix<=1&&gz===c.layout.entry&&iz>=5&&iz<=7)corridor=true;
  }
  if(interior){
   out.carve.push([F,F+h-1]);out.parts.push([F+h,roof,P.wall]);
   const pillar=room.type==='hall'&&(ix===4||ix===8)&&(iz===4||iz===8);
   if(pillar)out.parts.push([F,F+h-1,P.accent]);
   else if((ix===2||ix===10)&&(iz===2||iz===10))out.parts.push([F,F,P.light]);
   if(room.type==='crypt'&&(ix===3||ix===9)&&(iz===3||iz===9))out.parts.push([F+h-1,F+h-1,'minecraft:cobweb']);
   if(room.type==='vault'&&ix===6&&iz===6)out.barrels.push({y:F,grade:'landmark'});
   if(room.type==='crypt'&&ix===6&&iz===6&&mod(c.seed+room.index,3)===0)out.barrels.push({y:F,grade:'cache'});
   if(room.type==='boss'){
    // 奥（東）の祭壇と宝物庫の樽2つ
    if(ix>=9&&iz>=4&&iz<=8)out.parts.push([F,F,P.accent]);
    if(ix===10&&(iz===5||iz===7))out.barrels.push({y:F+1,grade:'relic'});
    if(ix===10&&iz===6)out.parts.push([F+1,F+1,P.light]);
    if((ix===3||ix===9)&&(iz===3||iz===9))out.parts.push([F,F+h-1,P.accent]);
   }
  }else if(corridor){
   out.carve.push([F,F+3]);out.parts.push([F+4,roof,P.wall]);
  }else{
   out.parts.push([F,roof,(ix===0&&iz===0)?P.accent:P.wall]);
  }
  return out;
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/RUIN_CELL);gx<=Math.floor(x1/RUIN_CELL);gx++)for(let gz=Math.floor(z0/RUIN_CELL);gz<=Math.floor(z1/RUIN_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 // いちばん近い遺跡（宝の地図の行き先）。budget は調べる格子の半径。
 function nearest(r,x,z,budget=2){
  let best,bd=Infinity;
  const gx=Math.floor(x/RUIN_CELL),gz=Math.floor(z/RUIN_CELL);
  for(let dx=-budget;dx<=budget;dx++)for(let dz=-budget;dz<=budget;dz++){const c=cell(r,gx+dx,gz+dz);if(!c)continue;const d=Math.hypot(c.mouth.x-x,c.mouth.z-z);if(d<bd){bd=d;best=c;}}
  return best;
 }
 return {near,column,roomAt,within,nearest};
}
