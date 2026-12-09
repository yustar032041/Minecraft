// 奇景（v8.0.0）：八界の地形に、登る・降りる・覗き込む理由になる大きな地形を足す。
//
// v7 までの地形は起伏が穏やかで、名所（realm_landmarks.js）も 640 ブロックに1つと
// まばらだった。奇景は 240 ブロックの格子に置かれ、どれも「行けば何かある」：
//  - 台地（mesa）：切り立った崖に囲まれた平らな頂。崖の中腹をめぐる坂道で登れ、
//    頂上の真ん中に物資の樽がある。崖には地層の縞が出る。
//  - 峡谷（canyon）：地面を長く深く切り裂く谷。谷底の真ん中に、灯りと物資の樽。
//  - 奇岩林（spires）：細く高い岩の柱が林立する。いちばん高い柱のてっぺんに樽。
//  - クレーター（crater）：盛り上がった縁と深い鉢。鉢の底に鉱石の塊と物資の樽。
// 地形の高さは shape()（高さの流れの中で、名所のあと・道の前）で、崖の地層・鉱石・
// 樽は column() で、その列だけを書く（チャンクをまたいでも書き込みは自分の列だけ）。
// 道・遺跡・記録点・水・名所・境目は避ける（浮き小島と同じ clear を使う）。
export const WONDER_CELL=240;
export const WONDER_KINDS=Object.freeze({
 mesa:Object.freeze({name:'台地',reach:34,hint:'頂上に物資の樽'}),
 canyon:Object.freeze({name:'峡谷',reach:58,hint:'谷底に物資の樽'}),
 spires:Object.freeze({name:'奇岩林',reach:30,hint:'いちばん高い岩の上に樽'}),
 crater:Object.freeze({name:'クレーター',reach:28,hint:'鉢の底に鉱石と樽'})
});
// 界ごとの奇景の種類と呼び名（暗い地下庭園と空の浮島群には置かない）
export const REALM_WONDERS=Object.freeze([
 Object.freeze({kinds:['mesa','spires','canyon'],prefix:'風見'}),
 Object.freeze({kinds:['canyon','crater','spires'],prefix:'苔むす'}),
 Object.freeze({kinds:['mesa','canyon','spires'],prefix:'赤砂の'}),
 Object.freeze({kinds:['spires','crater','canyon'],prefix:'氷柱の'}),
 Object.freeze({kinds:['mesa','spires','canyon'],prefix:'雷鳴の'}),
 null,
 null,
 Object.freeze({kinds:['crater','mesa','spires'],prefix:'刻まれた'})
]);
// 崖の地層（2色を3段ごとに）とクレーターの鉱石
const BANDS=Object.freeze([
 ['minecraft:hardened_clay','minecraft:white_terracotta'],
 ['minecraft:mossy_cobblestone','minecraft:tuff'],
 ['minecraft:orange_terracotta','minecraft:red_terracotta'],
 ['minecraft:packed_ice','minecraft:calcite'],
 ['minecraft:cyan_terracotta','minecraft:gray_terracotta'],
 null,null,
 ['minecraft:smooth_basalt','minecraft:calcite']
]);
const ORES=Object.freeze([
 ['minecraft:iron_ore','minecraft:copper_ore'],
 ['minecraft:emerald_ore','minecraft:iron_ore'],
 ['minecraft:gold_ore','minecraft:redstone_ore'],
 ['minecraft:diamond_ore','minecraft:lapis_ore'],
 ['minecraft:copper_ore','minecraft:gold_ore'],
 null,null,
 ['minecraft:amethyst_block','minecraft:diamond_ore']
]);
const TAU=Math.PI*2;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius)
// （ほかの大きな構造物＝名所・遺跡と重ならないか）, maxY
export function createWonders({hash,base,clear,level,avoid=()=>false,maxY=150}){
 const cells=new Map();
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  const R=REALM_WONDERS[r];let v;
  if(R&&hash(gx,gz,r,9601)<.6){
   const kind=R.kinds[Math.floor(hash(gx,gz,r,9603)*R.kinds.length)],K=WONDER_KINDS[kind];
   const x=Math.round((gx+.25+hash(gx,gz,r,9605)*.5)*WONDER_CELL),z=Math.round((gz+.25+hash(gx,gz,r,9607)*.5)*WONDER_CELL);
   const G=base(r,x,z),W=level(r),a=hash(gx,gz,r,9609)*TAU,s=hash(gx,gz,r,9611);
   const dry=G>0&&(W===null||G>=W+4);
   const rand=i=>hash(gx*7+i,gz*13-i,r,9613);
   if(dry&&!avoid(r,x,z,K.reach+6)){
    const c={r,kind,name:`${R.prefix}${K.name}`,hint:K.hint,x,z,G,reach:K.reach,cos:Math.cos(a),sin:Math.sin(a),a,s};
    if(kind==='mesa'){
     c.R=15+Math.round(s*9);c.H=Math.min(maxY-8-G,13+Math.round(rand(1)*10));c.ramp=rand(2)*TAU;
     if(c.H>=10&&clear(r,x,z,c.R+8))v=c;
    }else if(kind==='spires'){
     c.parts=Array.from({length:7+Math.floor(s*4)},(_,i)=>{const t=rand(i*3+10)*TAU,d=i===0?0:5+rand(i*3+11)*20;return {x:Math.round(x+Math.cos(t)*d),z:Math.round(z+Math.sin(t)*d),rad:2+rand(i*3+12)*2.2,H:Math.min(maxY-6-G,(i===0?30:12)+Math.round(rand(i*3+13)*(i===0?8:16)))};});
     c.top=c.parts[0];
     if(c.top.H>=20&&clear(r,x,z,c.reach))v=c;
    }else if(kind==='crater'){
     c.R=17+Math.round(s*7);c.D=Math.min(10,G-(W===null?40:W+2));
     if(c.D>=6&&clear(r,x,z,c.R+6))v=c;
    }else if(kind==='canyon'){
     c.L=52;c.D=Math.min(15,G-(W===null?40:W+3));
     // 谷筋に沿って5か所、道や水がないか確かめる
     let ok=c.D>=8;
     for(let k=-2;k<=2&&ok;k++)if(!clear(r,Math.round(x+c.cos*k*24),Math.round(z+c.sin*k*24),12))ok=false;
     if(ok)v=c;
    }
   }
  }
  cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 function near(r,x,z){
  if(!REALM_WONDERS[r])return undefined;
  const gx=Math.floor(x/WONDER_CELL),gz=Math.floor(z/WONDER_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+2&&Math.abs(c.z-z)<=c.reach+2)return c;}
  return undefined;
 }
 const local=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;return {u:dx*c.cos+dz*c.sin,v:-dx*c.sin+dz*c.cos,d:Math.hypot(dx,dz),ang:Math.atan2(dz,dx)};};
 // 台地の縁（角度でゆらぐ）と、中腹の坂道
 const mesaEdge=(c,ang)=>c.R+2.2*Math.sin(ang*3+c.s*9)+1.3*Math.sin(ang*7+c.s*4);
 function mesaHeight(c,p){
  const edge=mesaEdge(c,p.ang),top=c.G+c.H;
  if(p.d<=edge)return top;
  if(p.d<=edge+5){
   // 坂道：ramp の角度から半周で、中腹（35%）から頂上まで上がる
   const t=((p.ang-c.ramp)%TAU+TAU)%TAU;
   const rise=t<Math.PI?.35+.65*(t/Math.PI):.35;
   return Math.round(c.G+c.H*rise);
  }
  return undefined;
 }
 function shape(r,x,z,h){
  if(h<0)return h;
  const c=near(r,x,z);if(!c)return h;
  const p=local(c,x,z);
  switch(c.kind){
   case 'mesa':{
    const m=mesaHeight(c,p);if(m!==undefined)return Math.max(h,m);
    // 裾：崖の外側 6 ブロックで地面へなじませる
    const e=mesaEdge(c,p.ang)+5;if(p.d<e+6){const w=smooth((p.d-e)/6);return Math.max(h,Math.round((c.G+c.H*.35)*(1-w)+h*w));}
    return h;
   }
   case 'spires':{
    let best=h;
    for(const s of c.parts){const d=Math.hypot(x-s.x,z-s.z);if(d<=s.rad)best=Math.max(best,c.G+Math.round(s.H*Math.sqrt(1-(d/s.rad)**2)));}
    return best;
   }
   case 'crater':{
    if(p.d>c.R+6)return h;
    if(p.d>c.R){const w=smooth((p.d-c.R)/6);return Math.round((c.G+3)*(1-w)+h*w);}
    const t=p.d/c.R;return Math.round(c.G-c.D+(c.D+3)*t*t);
   }
   case 'canyon':{
    if(Math.abs(p.u)>c.L)return h;
    const end=smooth((c.L-Math.abs(p.u))/10),w=(4+2.5*Math.sin(p.u*.09+c.s*5))*end+1;
    if(Math.abs(p.v)>w+3)return h;
    const floor=c.G-Math.round(c.D*end);
    if(Math.abs(p.v)<=w)return Math.min(h,floor);
    // 壁：3 ブロックで急に立ち上がる
    return Math.min(h,Math.round(floor+(h-floor)*smooth((Math.abs(p.v)-w)/3)));
   }
  }
  return h;
 }
 // 列：{parts:[[y0,y1,block,replace?]], barrel, light, wonder}。replace=true は地面の中も書く（地層・鉱石）。
 function column(r,x,z,top){
  const c=near(r,x,z);if(!c)return undefined;
  const p=local(c,x,z),out=[];let barrel,light;
  switch(c.kind){
   case 'mesa':{
    const band=BANDS[r],edge=mesaEdge(c,p.ang);
    if(band&&p.d>edge-2.5&&p.d<=edge+5.5&&top>c.G+2){
     for(let y=c.G-2;y<=top-2;y+=3)out.push([y,Math.min(top-2,y+1),band[Math.floor((y-c.G+60)/3)%2],true]);
    }
    if(x===c.x&&z===c.z){barrel=c.G+c.H+1;light=barrel+1;}
    break;
   }
   case 'spires':{
    const s=c.top;
    if(x===s.x&&z===s.z){barrel=c.G+s.H+1;light=barrel+1;}
    const band=BANDS[r];
    if(band)for(const q of c.parts){const d=Math.hypot(x-q.x,z-q.z);if(d<=q.rad&&d>q.rad-1.6&&top>c.G+3){for(let y=c.G;y<=top-2;y+=4)out.push([y,Math.min(top-2,y+1),band[Math.floor((y-c.G)/4)%2],true]);break;}}
    break;
   }
   case 'crater':{
    const ore=ORES[r];
    if(ore&&p.d<=4.5&&top<=c.G-c.D+2){const k=Math.floor(hash(x,z,r,9631)*3);out.push([top-1-k,top-1,ore[k%2],true]);}
    if(x===c.x+1&&z===c.z){barrel=top+1;light=top+2;}
    break;
   }
   case 'canyon':{
    if(Math.round(p.u)===0&&Math.round(p.v)===0){barrel=top+1;light=top+2;}
    break;
   }
  }
  return out.length||barrel!==undefined?{parts:out,barrel,light,wonder:c}:undefined;
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/WONDER_CELL);gx<=Math.floor(x1/WONDER_CELL);gx++)for(let gz=Math.floor(z0/WONDER_CELL);gz<=Math.floor(z1/WONDER_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 // 宝の在りか（樽の位置）：発見の知らせと地図に使う
 function cachePoint(c){
  if(c.kind==='spires')return {x:c.top.x,z:c.top.z};
  if(c.kind==='crater')return {x:c.x+1,z:c.z};
  return {x:c.x,z:c.z};
 }
 return {near,shape,column,within,cachePoint};
}
