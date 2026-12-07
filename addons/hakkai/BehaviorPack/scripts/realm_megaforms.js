// 大地形（v9.0.0）：奇景よりひとまわりもふたまわりも大きな、地形そのものの変動。
//
//  - 火山（volcano）  ：裾野の広い円錐。頂上の火口に溶岩だまり、火口の底に樽。
//  - 山脈（range）    ：長くのびる尾根。高い所は雪（界ごとの冠）をかぶり、最高峰に樽。
//  - 天然橋（arch）   ：二本の岩柱を、空にかかる石の橋がつなぐ。橋の真ん中に樽。
//  - 大穴（sinkhole） ：まっすぐ落ちる巨大な縦穴。壁ぞいのらせん坂で底まで降りられ、底に鉱石と樽。
//  - 段丘（terraces） ：同心円の段々が重なる丘。頂上に樽。
//  - 大地溝（rift）   ：幅広く長い谷。谷底に岩の塔が立ち並ぶ。谷底のまんなかに樽。
//  - 浮岩群（floating）：空に浮かぶ岩の島々。岩柱を巻くらせん階段で一番上の島へ。
//  - 巨樹（tree）     ：家より太い幹の大樹。枝先に葉の雲、根元のうろと樹冠の上に樽。
// 高さは shape()（奇景の前）で、表面の岩・雪・溶岩・浮島・木は column() で、その列だけを書く。
import {kit,paintColumn,persistent,AIR} from './realm_blueprint.js';

export const MEGA_CELL=448;
export const MEGA_KINDS=Object.freeze({
 volcano:Object.freeze({name:'火山',hint:'火口の底に樽。溶岩に気をつけて'}),
 range:Object.freeze({name:'山脈',hint:'最高峰の頂に樽'}),
 arch:Object.freeze({name:'天然橋',hint:'空にかかる橋の真ん中に樽'}),
 sinkhole:Object.freeze({name:'大穴',hint:'壁ぞいの坂を降りた底に鉱石と樽'}),
 terraces:Object.freeze({name:'段丘',hint:'段々の頂上に樽'}),
 rift:Object.freeze({name:'大地溝',hint:'谷底のまんなかに樽'}),
 floating:Object.freeze({name:'浮岩群',hint:'らせん階段の上、いちばん高い島に樽'}),
 tree:Object.freeze({name:'巨樹',hint:'根元のうろと、樹冠の上に樽'})
});
export const REALM_MEGAFORMS=Object.freeze([
 Object.freeze({kinds:['range','arch','tree','floating','terraces'],prefix:'風の'}),
 Object.freeze({kinds:['tree','sinkhole','arch','floating','rift'],prefix:'深緑の'}),
 Object.freeze({kinds:['volcano','rift','arch','terraces','range'],prefix:'灼砂の'}),
 Object.freeze({kinds:['range','sinkhole','floating','tree','rift'],prefix:'白銀の'}),
 Object.freeze({kinds:['volcano','range','floating','rift','arch'],prefix:'雷火の'}),
 null,null,
 Object.freeze({kinds:['floating','rift','arch','terraces','volcano'],prefix:'時の'})
]);
const M=id=>`minecraft:${id}`;
// 界ごとの岩・副岩・頂の冠・木
const ROCK=[M('stone'),M('mossy_cobblestone'),M('sandstone'),M('packed_ice'),M('andesite'),null,null,M('tuff')];
const ROCK2=[M('andesite'),M('stone'),M('red_sandstone'),M('calcite'),M('deepslate'),null,null,M('deepslate')];
const CAP=[M('snow'),M('moss_block'),M('smooth_sandstone'),M('snow'),M('calcite'),null,null,M('calcite')];
const TREE=[[M('oak_log'),persistent(M('oak_leaves'))],[M('dark_oak_log'),persistent(M('dark_oak_leaves'))],[M('acacia_log'),persistent(M('acacia_leaves'))],[M('spruce_log'),persistent(M('spruce_leaves'))],[M('dark_oak_log'),persistent(M('azalea_leaves'))],null,null,[M('cherry_log'),persistent(M('cherry_leaves'))]];
const ORE=[M('iron_ore'),M('emerald_ore'),M('gold_ore'),M('diamond_ore'),M('copper_ore'),null,null,M('amethyst_block')];
const TAU=Math.PI*2;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// 浮岩群・巨樹・天然橋は設計図の部品で作る
function floatingOps(c,rand){
 const K=kit(),rock=ROCK[c.r],top=CAP[c.r]===M('snow')?M('snow'):M('grass_block');
 const H=c.H;
 K.cyl(0,0,3,1,H-1,rock);K.spiral(0,0,4,5,1,H-1,ROCK2[c.r],14);
 K.ell(0,0,H-2,9,8,3,rock);K.ell(0,0,H,8,7,1,top);
 const isles=[];
 for(let i=0;i<5;i++){const a=i/5*TAU+rand(i)*.6,d=19+rand(i+10)*8,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),y=H-8+Math.round(rand(i+20)*14),ru=4+Math.round(rand(i+30)*4);
  K.ell(u,v,y-1,ru,ru-1,3,rock);K.ell(u,v,y+1,ru-1,ru-2,1,top);isles.push({u,v,y:y+1});
  K.line(Math.round(u*.35),Math.round(v*.35),Math.round(u*.75),Math.round(v*.75),2,H,H,ROCK2[c.r],{ye0:y+1,ye1:y+1});}
 K.barrel(0,0,H+1,'relic');const hi=isles.reduce((a,b)=>b.y>a.y?b:a);K.barrel(hi.u,hi.v,hi.y+1,'landmark');
 return {ops:K.ops,barrels:K.barrels,reach:36};
}
function treeOps(c,rand){
 const K=kit(),[log,leaf]=TREE[c.r],H=c.H,tr=4;
 for(let i=0;i<6;i++){const a=i/6*TAU+rand(i)*.5;K.line(0,0,Math.round(Math.cos(a)*11),Math.round(Math.sin(a)*11),3,-2,3,log,{ye0:-2,ye1:0});}
 K.cyl(0,0,tr,-3,H,log);K.cyl(0,0,tr-1,1,H-2,log);
 K.box(-1,1,-tr,-tr+2,1,3,AIR);K.box(-2,2,-2,2,1,3,AIR);
 const tips=[];
 for(let i=0;i<7;i++){const a=i/7*TAU+rand(i+7)*.7,d=11+rand(i+14)*7,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),y0=Math.round(H*.55+rand(i+21)*H*.3),y1=y0+5+Math.round(rand(i+28)*5);
  K.line(0,0,u,v,2,y0,y0+1,log,{ye0:y1,ye1:y1+1});tips.push({u,v,y:y1});}
 for(const t of tips)K.ell(t.u,t.v,t.y+2,7,7,4,leaf);
 K.ell(0,0,H+3,11,11,6,leaf);
 for(const t of tips)K.box(t.u,t.u,t.v,t.v,t.y-1,t.y+1,log);
 K.cyl(0,0,2,H+1,H+9,log);K.box(-1,1,-1,1,H+10,H+10,log);
 K.barrel(0,0,1,'relic');K.barrel(0,0,H+11,'landmark');
 return {ops:K.ops,barrels:K.barrels,reach:30};
}
function archOps(c){
 const K=kit(),rock=ROCK[c.r],r2=ROCK2[c.r],S=c.S,H=c.H;
 for(const a of [-S,S]){K.cone(a,0,9,1,H+2,rock);K.cyl(a,0,5,1,H,rock);K.cyl(a,0,3,H-6,H,r2);}
 K.arch('u',-S,S,-3,3,1,H,2*S+1,rock,{pw:0,th:5});
 K.box(-S,S,-3,3,H,H,r2);K.box(-S,S,-2,2,H+1,H+1,CAP[c.r]===M('snow')?M('snow'):M('grass_block'));
 K.barrel(0,0,H+2,'relic');
 return {ops:K.ops,barrels:K.barrels,reach:S+12};
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius), fresh(...)
export function createMegaforms({hash,base,clear,level,avoid=()=>false,fresh=()=>true,maxY=150}){
 const cells=new Map();
 // 1つの格子で4か所まで試す（水の上・ほかの地形と重なる所は、場所と種類を変えてもう一度）
 function plan(r,gx,gz){
  const R=REALM_MEGAFORMS[r];if(!R||hash(gx,gz,r,9801)>=.7)return undefined;
  for(let k=0;k<4;k++){const c=attempt(r,gx,gz,R,k);if(c)return c;}
  return undefined;
 }
 function attempt(r,gx,gz,R,k){
  const kind=R.kinds[(Math.floor(hash(gx,gz,r,9803)*R.kinds.length)+k)%R.kinds.length],K=MEGA_KINDS[kind];
  const x=Math.round((gx+.2+hash(gx,gz,r,9805+k*40)*.6)*MEGA_CELL),z=Math.round((gz+.2+hash(gx,gz,r,9807+k*40)*.6)*MEGA_CELL);
  const G=base(r,x,z),W=level(r),a=hash(gx,gz,r,9809)*TAU,s=hash(gx,gz,r,9811);
  const rand=i=>hash(gx*13+i,gz*7-i,r,9813);
  if(!(G>0&&(W===null||G>=W+4)))return undefined;
  const c={r,gx,gz,k,kind,name:`${R.prefix}${K.name}`,hint:K.hint,x,z,G,a,s,cos:Math.cos(a),sin:Math.sin(a),id:`${r}:${x},${z}`};
  const room=maxY-6-G,dig=G-(W===null?44:W+3);
  switch(kind){
   case 'volcano':c.R=44+Math.round(s*14);c.H=Math.min(room,34+Math.round(rand(1)*14));c.cr=7;c.cd=8;c.reach=c.R+8;if(c.H<26)return undefined;break;
   case 'range':c.L=64;c.w=24+Math.round(s*6);c.H=Math.min(room,34+Math.round(rand(1)*16));c.reach=c.L+c.w;if(c.H<24)return undefined;
    {let best=-1;for(let u=-c.L+10;u<=c.L-10;u+=2){const h=rangePeak(c,u);if(h>best){best=h;c.summit=u;}}}break;
   case 'arch':c.S=17+Math.round(s*6);c.H=Math.min(room,24+Math.round(rand(1)*8));if(c.H<18)return undefined;Object.assign(c,archOps(c));break;
   case 'sinkhole':c.R=13+Math.round(s*3);c.D=Math.min(34,dig);c.reach=c.R+6;if(c.D<16)return undefined;break;
   case 'terraces':c.R=40+Math.round(s*8);c.step=5;c.rise=3;c.H=Math.min(room,Math.floor(c.R/c.step)*c.rise);c.reach=c.R+8;if(c.H<15)return undefined;break;
   case 'rift':c.L=86;c.D=Math.min(24,dig);c.reach=c.L+8;if(c.D<12)return undefined;
    c.hoodoos=Array.from({length:9},(_,i)=>({u:Math.round(-c.L+18+i*(2*c.L-36)/8),v:Math.round((rand(i+40)-.5)*12),rad:1.6+rand(i+50)*1.6,h:6+Math.round(rand(i+60)*Math.min(14,c.D))}));break;
   case 'floating':c.H=Math.min(room,30+Math.round(rand(1)*8));if(c.H<24)return undefined;Object.assign(c,floatingOps(c,rand));break;
   case 'tree':c.H=Math.min(room-12,30+Math.round(rand(1)*8));if(c.H<22)return undefined;Object.assign(c,treeOps(c,rand));break;
  }
  if(avoid(r,x,z,c.reach+8))return undefined;
  // 道や水がないか：中心と、長いものは軸にそって
  if(kind==='range'||kind==='rift'){for(let k=-3;k<=3;k++)if(!clear(r,Math.round(x+c.cos*k*(c.L/3)),Math.round(z+c.sin*k*(c.L/3)),kind==='range'?16:12))return undefined;}
  else if(!clear(r,x,z,Math.min(c.reach,40)))return undefined;
  if(!fresh(r,x-c.reach-12,z-c.reach-12,x+c.reach+12,z+c.reach+12,`m${r}_${gx}_${gz}`))return undefined;
  return c;
 }
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  const v=plan(r,gx,gz);cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 function near(r,x,z,margin=8){
  if(!REALM_MEGAFORMS[r])return undefined;
  const gx=Math.floor(x/MEGA_CELL),gz=Math.floor(z/MEGA_CELL);
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){const c=cell(r,gx+dx,gz+dz);if(c&&Math.abs(c.x-x)<=c.reach+margin&&Math.abs(c.z-z)<=c.reach+margin)return c;}
  return undefined;
 }
 const local=(c,x,z)=>{const dx=x-c.x,dz=z-c.z;return {u:dx*c.cos+dz*c.sin,v:-dx*c.sin+dz*c.cos,d:Math.hypot(dx,dz),ang:Math.atan2(dz,dx)};};
 function rangePeak(c,u){
  const end=smooth((c.L-Math.abs(u))/22);
  return c.H*end*(.62+.25*Math.sin(u*.07+c.s*9)+.13*Math.sin(u*.19+c.s*3));
 }
 function volcanoHeight(c,d,ang){
  const R=c.R*(1+.06*Math.sin(ang*5+c.s*7)),top=c.G+c.H;
  if(d<=2.5)return top-c.cd-1;
  if(d<=c.cr)return top-c.cd+Math.round((d/c.cr)**2*(c.cd-1));
  if(d<=R){const t=1-(d-c.cr)/(R-c.cr);return Math.round(c.G+c.H*Math.pow(t,1.35));}
  return undefined;
 }
 function shape(r,x,z,h){
  if(h<0)return h;
  const c=near(r,x,z);if(!c)return h;
  const p=local(c,x,z);
  switch(c.kind){
   case 'volcano':{const v=volcanoHeight(c,p.d,p.ang);if(v!==undefined)return Math.max(h,v);return h;}
   case 'range':{
    if(Math.abs(p.u)>c.L)return h;
    const w=c.w*(1+.15*Math.sin(p.u*.11+c.s*5)),t=1-Math.abs(p.v)/w;if(t<=0)return h;
    const rough=2.5*Math.sin(p.u*.31+p.v*.27)+1.5*Math.sin(p.u*.53-p.v*.41);
    return Math.max(h,Math.round(c.G+rangePeak(c,p.u)*Math.pow(t,1.5)+rough*t));
   }
   case 'sinkhole':{
    if(p.d>c.R+6)return h;
    if(p.d>c.R){const w=smooth((p.d-c.R)/6);return Math.round(c.G*(1-w)+h*w);}
    const floor=c.G-c.D;
    // 壁ぞいの帯（幅 3）：1周で底まで降りるらせん坂
    if(p.d>c.R-3){const f=((p.ang-c.a)%TAU+TAU)%TAU/TAU;return Math.max(floor,c.G-Math.floor(f*c.D));}
    return floor;
   }
   case 'terraces':{
    if(p.d>c.R+8)return h;
    const R=c.R*(1+.05*Math.sin(p.ang*4+c.s*6));
    const v=c.G+Math.min(c.H,Math.max(0,Math.floor((R-p.d)/c.step+1))*c.rise);
    if(p.d<=R)return Math.max(h,v);
    const w=smooth((p.d-R)/8);return Math.max(h,Math.round(c.G*(1-w)+h*w));
   }
   case 'arch':case 'tree':case 'floating':{
    // 根元・柱元は G にならす（浮いたり埋もれたりしない）
    const anchors=c.kind==='arch'?[[-c.S,0],[c.S,0]]:[[0,0]];
    let best=Infinity;for(const [a,b] of anchors)best=Math.min(best,Math.hypot(x-c.x-a,z-c.z-b));
    if(best<=10)return c.G;if(best<18){const w=smooth((best-10)/8);return Math.round(c.G*(1-w)+h*w);}
    return h;
   }
   case 'rift':{
    if(Math.abs(p.u)>c.L)return h;
    const end=smooth((c.L-Math.abs(p.u))/16),w=(11+4*Math.sin(p.u*.05+c.s*5))*end+1;
    if(Math.abs(p.v)>w+4)return h;
    const floor=c.G-Math.round(c.D*end);
    for(const q of c.hoodoos){const d=Math.hypot(p.u-q.u,p.v-q.v);if(d<=q.rad)return Math.min(h,floor+q.h);}
    if(Math.abs(p.v)<=w)return Math.min(h,floor);
    return Math.min(h,Math.round(floor+(h-floor)*smooth((Math.abs(p.v)-w)/4)));
   }
  }
  return h;
 }
 // 列：{parts:[[y0,y1,block]], barrels:[{y,grade}], mega}。parts はそのまま書く（地面の中も）。
 function column(r,x,z,top){
  const c=near(r,x,z,0);if(!c)return undefined;
  const p=local(c,x,z),parts=[],barrels=[];
  switch(c.kind){
   case 'volcano':{
    const R=c.R*(1+.06*Math.sin(p.ang*5+c.s*7));if(p.d>R)break;
    if(p.d<=2.5){parts.push([top-1,top-1,M('magma')],[top,top,M('lava')]);break;}
    const k=hash(x,z,r,9821);
    const crust=p.d<=c.cr+1?M('magma'):k<.5?M('basalt'):k<.8?M('blackstone'):k<.93?ROCK2[r]:M('magma');
    if(p.d>c.cr+1&&p.d<R*.55||p.d<=c.cr+1)parts.push([top-2,top,crust]);
    else if(k<.35)parts.push([top,top,M('basalt')]);
    if(isCache(c,x,z))barrels.push({y:top+1,grade:'relic'});
    break;
   }
   case 'range':{
    if(Math.abs(p.u)>c.L)break;
    if(top>=c.G+c.H*.62){parts.push([top-1,top,CAP[r]]);}
    else if(top>=c.G+c.H*.25){const k=hash(x,z,r,9825);parts.push([top-1,top,k<.55?ROCK[r]:ROCK2[r]]);}
    if(isCache(c,x,z))barrels.push({y:top+1,grade:'relic'});
    break;
   }
   case 'sinkhole':{
    if(p.d>c.R)break;
    const floor=c.G-c.D;
    if(p.d<=c.R-3&&top===floor){const k=hash(x,z,r,9827);if(k<.12)parts.push([top,top,ORE[r]]);else if(k<.2)parts.push([top,top,M('glowstone')]);}
    if(p.d>c.R-3&&top>floor+2)parts.push([top,top,ROCK2[r]]);
    if(isCache(c,x,z))barrels.push({y:top+1,grade:'relic'});
    break;
   }
   case 'terraces':{
    if(p.d>c.R)break;
    const ring=Math.floor((c.R-p.d)/c.step);if(((c.R-p.d)%c.step)<1)parts.push([top-c.rise+1,top,ROCK2[r]]);
    if(ring%2===1&&hash(x,z,r,9829)<.04)parts.push([top+1,top+1,M('short_grass')]);
    if(isCache(c,x,z))barrels.push({y:top+1,grade:'relic'});
    break;
   }
   case 'rift':{
    if(Math.abs(p.u)>c.L)break;
    const floor=c.G-Math.round(c.D*smooth((c.L-Math.abs(p.u))/16));
    if(top>floor+1){for(let y=floor;y<=top-1;y+=4)parts.push([y,Math.min(top-1,y+1),ROCK2[r]]);}
    if(isCache(c,x,z)&&Math.abs(top-floor)<=1)barrels.push({y:top+1,grade:'relic'});
    break;
   }
   default:{
    // 部品で作る大地形（浮岩群・巨樹・天然橋）
    const dx=x-c.x,dz=z-c.z;
    const runs=paintColumn(c.ops,dx,dz);
    if(runs)for(const [a,b,t] of runs){const y0=c.G+a,y1=c.G+b;if(t===AIR&&y1<=top)continue;parts.push([Math.max(y0,c.kind==='tree'?c.G-3:top+1),y1,t]);}
    for(const b of c.barrels)if(b.u===dx&&b.v===dz)barrels.push({y:c.G+b.y,grade:b.grade});
   }
  }
  return parts.length||barrels.length?{parts:parts.filter(q=>q[0]<=q[1]),barrels,mega:c}:undefined;
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  for(let gx=Math.floor(x0/MEGA_CELL);gx<=Math.floor(x1/MEGA_CELL);gx++)for(let gz=Math.floor(z0/MEGA_CELL);gz<=Math.floor(z1/MEGA_CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
  return out;
 }
 const isCache=(c,x,z)=>{const q=cachePoint(c);return q.x===x&&q.z===z;};
 // 宝の在りか（主な樽の位置）
 function cachePoint(c){
  switch(c.kind){
   case 'volcano':{const d=c.cr-2;return {x:Math.round(c.x+Math.cos(c.a)*d),z:Math.round(c.z+Math.sin(c.a)*d)};}
   case 'range':return {x:Math.round(c.x+c.cos*c.summit),z:Math.round(c.z+c.sin*c.summit)};
   // 谷底の奇岩と奇岩のあいだ
   case 'rift':{const u=Math.round((c.hoodoos[4].u+c.hoodoos[5].u)/2);return {x:Math.round(c.x+c.cos*u),z:Math.round(c.z+c.sin*u)};}
   default:return {x:c.x,z:c.z};
  }
 }
 return {near,shape,column,within,cachePoint};
}
