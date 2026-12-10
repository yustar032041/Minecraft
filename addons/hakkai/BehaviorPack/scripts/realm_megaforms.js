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
//
// v9.1.0 第二の大地形層（layer:1）。既存の大地形・大建造物の配置は1つも動かさず、
// 空いている土地（まだ作られていない土地）にだけ、さらに10種を置く。地下の界 5 にも出る。
//  - 隕石孔（crater）   ：縁の盛り上がった巨大なすり鉢。底の隕石の上に樽。
//  - 山上湖（lake）     ：縁に囲まれた湖。まんなかの小島の木の下に樽。
//  - 卓状台地（mesa）   ：縞模様の断崖をもつ台地の群れ。らせんの崖道で一番高い台地へ。
//  - 大滝（waterfall）  ：断崖から落ちる滝と滝つぼ。滝の裏の洞窟の奥に樽。
//  - 氷河（glacier）    ：青氷の縞がはいった氷の舌。割れ目と、貫く氷の洞窟。
//  - 大茸の群れ（shrooms）：家より大きな茸の森。いちばん大きな茸の柄をらせんで登る。
//  - 石林（spires）     ：草をいただく石の針の林。針と針を岩の橋がつなぐ。
//  - 大洞門（cavern）   ：くぐり抜けられる山。洞門の中に鍾乳石と鉱石。
//  - 溶岩原（lavafield）：玄武岩の原を溶岩の川が流れる。中心の黒曜石の祭壇に樽。
//  - 大晶洞（geode）    ：岩山の割れ目から入る、紫水晶の大きな晶洞。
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
 tree:Object.freeze({name:'巨樹',hint:'根元のうろと、樹冠の上に樽'}),
 crater:Object.freeze({name:'隕石孔',hint:'すり鉢の底、隕石の上に樽'}),
 lake:Object.freeze({name:'山上湖',hint:'湖のまんなかの小島に樽'}),
 mesa:Object.freeze({name:'卓状台地',hint:'らせんの崖道を登った、いちばん高い台地の上に樽'}),
 waterfall:Object.freeze({name:'大滝',hint:'滝の裏の洞窟の奥に樽'}),
 glacier:Object.freeze({name:'氷河',hint:'氷河を貫く氷の洞窟のまんなかに樽'}),
 shrooms:Object.freeze({name:'大茸の群れ',hint:'いちばん大きな茸の柄をらせんで登った、かさの下に樽'}),
 spires:Object.freeze({name:'石林',hint:'石の針をらせんで登った頂と、橋の先に樽'}),
 cavern:Object.freeze({name:'大洞門',hint:'くぐり抜けられる山の、洞門のまんなかに樽'}),
 lavafield:Object.freeze({name:'溶岩原',hint:'溶岩の川の中心、黒曜石の祭壇に樽'}),
 geode:Object.freeze({name:'大晶洞',hint:'岩山の割れ目から入る紫水晶の洞の中に樽'})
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
// v9.1.0 第二の大地形層：界ごとに6種（空の界 6 だけはなし）
export const TERRAIN_CELL=400;
export const REALM_TERRAINS=Object.freeze([
 Object.freeze({kinds:['mesa','spires','crater','lake','waterfall','cavern'],prefix:'風の'}),
 Object.freeze({kinds:['shrooms','waterfall','lake','cavern','spires','geode'],prefix:'深緑の'}),
 Object.freeze({kinds:['mesa','lavafield','crater','spires','cavern','geode'],prefix:'灼砂の'}),
 Object.freeze({kinds:['glacier','lake','crater','geode','spires','waterfall'],prefix:'白銀の'}),
 Object.freeze({kinds:['lavafield','crater','spires','mesa','cavern','geode'],prefix:'雷火の'}),
 Object.freeze({kinds:['shrooms','geode','cavern','spires','lake','crater'],prefix:'闇夜の'}),
 null,
 Object.freeze({kinds:['geode','waterfall','lake','spires','shrooms','mesa'],prefix:'時の'})
]);
const M=id=>`minecraft:${id}`;
// 界ごとの岩・副岩・頂の冠・木
const ROCK=[M('stone'),M('mossy_cobblestone'),M('sandstone'),M('packed_ice'),M('andesite'),M('deepslate'),null,M('tuff')];
const ROCK2=[M('andesite'),M('stone'),M('red_sandstone'),M('calcite'),M('deepslate'),M('tuff'),null,M('deepslate')];
const CAP=[M('snow'),M('moss_block'),M('smooth_sandstone'),M('snow'),M('calcite'),M('moss_block'),null,M('calcite')];
const TREE=[[M('oak_log'),persistent(M('oak_leaves'))],[M('dark_oak_log'),persistent(M('dark_oak_leaves'))],[M('acacia_log'),persistent(M('acacia_leaves'))],[M('spruce_log'),persistent(M('spruce_leaves'))],[M('dark_oak_log'),persistent(M('azalea_leaves'))],[M('dark_oak_log'),persistent(M('azalea_leaves'))],null,[M('cherry_log'),persistent(M('cherry_leaves'))]];
const ORE=[M('iron_ore'),M('emerald_ore'),M('gold_ore'),M('diamond_ore'),M('copper_ore'),M('deepslate_diamond_ore'),null,M('amethyst_block')];
// 卓状台地・石林の地層の縞と、台地の上の地面
const STRATA=[[M('stone'),M('andesite'),M('calcite'),M('tuff')],[M('mossy_cobblestone'),M('stone'),M('moss_block'),M('andesite')],[M('red_sandstone'),M('orange_terracotta'),M('white_terracotta'),M('yellow_terracotta'),M('brown_terracotta')],[M('packed_ice'),M('calcite'),M('snow'),M('blue_ice')],[M('deepslate'),M('tuff'),M('andesite'),M('basalt')],[M('deepslate'),M('tuff'),M('blackstone'),M('calcite')],null,[M('tuff'),M('calcite'),M('deepslate'),M('cut_copper')]];
const GROUND=r=>r===3?M('snow'):r===2?M('red_sand'):r===5?M('moss_block'):M('grass_block');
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

// ---- v9.1.0 第二の大地形層の設計図 ---------------------------------------------
// 地層の縞をもつ円柱（台地・石の針）
function strataPillar(K,r,u,v,rad,h,{y0=-4,every=3}={}){
 const S=STRATA[r];K.cyl(u,v,rad,y0,h,S[0]);
 for(let y=2,i=1;y<h;y+=every,i++)K.cyl(u,v,rad,y,y+((i%3===0)?1:0),S[i%S.length],1);
 K.cyl(u,v,rad,h,h,GROUND(r));
}
function mesaOps(c,rand){
 const K=kit(),r=c.r,H=c.H,main=11+Math.round(rand(1)*3),anchors=[[0,0,main+3]];
 strataPillar(K,r,0,0,main,H);strataPillar(K,r,Math.round(main*.5),Math.round(main*.45),Math.round(main*.7),H-2);
 const tops=[];let reach=main+12;
 for(let i=0;i<4;i++){
  const a=i/4*TAU+rand(i+2)*.9,d=23+rand(i+8)*9,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),rad=5+Math.round(rand(i+14)*4),h=Math.round(H*(.45+rand(i+20)*.4));
  strataPillar(K,r,u,v,rad,h);if(rand(i+26)<.6)strataPillar(K,r,u+Math.round(rad*.5),v-Math.round(rad*.4),Math.max(3,rad-2),h-1);
  anchors.push([u,v,rad+3]);tops.push({u,v,h});reach=Math.max(reach,d+rad+12);
 }
 // いちばん高い台地をらせんで登る崖道
 K.spiral(0,0,main+1,main+2,1,H,STRATA[r][1],18);
 K.barrel(0,0,H+1,'relic');
 const hi=tops.reduce((a,b)=>b.h>a.h?b:a);K.barrel(hi.u,hi.v,hi.h+1,'landmark');
 return {ops:K.ops,barrels:K.barrels,anchors,reach:Math.ceil(reach)};
}
function shroomOps(c,rand){
 const K=kit(),H=c.H,anchors=[[0,0,6]];let reach=34;
 const red=M('red_mushroom_block'),brown=M('brown_mushroom_block'),stem=M('mushroom_stem'),glow=M('shroomlight');
 // いちばん大きな茸：柄のまわりのらせん、かさの下に部屋
 K.cyl(0,0,2,-2,H-2,stem);K.spiral(0,0,3,4,1,H-1,brown,12);
 K.dome(0,0,9,H,red,2,.45);K.crenelc(0,0,8,H+2,glow);
 K.barrel(0,0,H-1,'relic');
 for(let i=0;i<7;i++){
  const a=i/7*TAU+rand(i+3)*.7,d=13+rand(i+9)*13,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),h=7+Math.round(rand(i+15)*H*.55),cap=4+Math.round(rand(i+21)*2);
  K.cyl(u,v,1,-2,h,stem);
  if(i%2===0){K.dome(u,v,cap,h,red,0,.5);K.box(u,u,v,v,h-1,h-1,glow);}
  else{K.cyl(u,v,cap+1,h,h,brown);K.cyl(u,v,cap-1,h+1,h+1,brown);K.crenelc(u,v,cap+1,h-1,glow);}
  anchors.push([u,v,3]);reach=Math.max(reach,d+cap+10);
 }
 return {ops:K.ops,barrels:K.barrels,anchors,reach:Math.ceil(reach)};
}
function spireOps(c,rand){
 const K=kit(),r=c.r,H=c.H,[log,leaf]=TREE[r]??TREE[0],list=[{u:0,v:0,rad:4,h:H}],anchors=[[0,0,6]];
 for(let i=0;list.length<13&&i<60;i++){
  const a=rand(i*3+5)*TAU,d=10+rand(i*3+6)*24,u=Math.round(Math.cos(a)*d),v=Math.round(Math.sin(a)*d),rad=2+Math.round(rand(i*3+7)*2);
  if(list.some(q=>Math.hypot(q.u-u,q.v-v)<q.rad+rad+4))continue;
  list.push({u,v,rad,h:Math.round(H*(.4+rand(i+90)*.5))});
 }
 let reach=12;
 for(const [i,q] of list.entries()){
  strataPillar(K,r,q.u,q.v,q.rad,q.h,{every:5});anchors.push([q.u,q.v,q.rad+2]);reach=Math.max(reach,Math.hypot(q.u,q.v)+q.rad+10);
  if(i>0&&q.rad>=3){K.box(q.u,q.u,q.v,q.v,q.h+1,q.h+2,log);K.ell(q.u,q.v,q.h+3,2,2,1,leaf);}
  else if(i>0)K.box(q.u,q.u,q.v,q.v,q.h+1,q.h+1,M('short_grass'));
 }
 // 一番高い針と、近い2本を岩の橋でつなぐ
 const near=list.slice(1).sort((a,b)=>Math.hypot(a.u,a.v)-Math.hypot(b.u,b.v)).slice(0,2);
 for(const q of near){const y=Math.min(q.h,H)-1;K.line(0,0,q.u,q.v,2,y-1,y,ROCK2[r]);K.barrel(q.u,q.v,q.h+1+(q.rad>=3?0:1),'landmark');}
 for(const q of near)if(q.rad>=3)K.box(q.u,q.u,q.v,q.v,q.h+1,q.h+2,AIR);
 K.spiral(0,0,5,6,1,H,ROCK2[r],14);
 K.barrel(0,0,H+1,'relic');
 return {ops:K.ops,barrels:K.barrels,anchors,reach:Math.ceil(reach)};
}
function geodeOps(c,rand){
 const K=kit(),r=c.r,R=14;
 K.dome(0,0,R,-2,ROCK[r]);
 K.ell(0,0,5,10,10,6,M('smooth_basalt'));K.ell(0,0,5,9,9,5,M('calcite'));K.ell(0,0,5,8,8,4,M('amethyst_block'));
 const pts=[];
 for(let i=0;i<14;i++){const a=rand(i+40)*TAU,rr=7+rand(i+60)*.8,y=3+Math.round(rand(i+80)*5);pts.push([Math.round(Math.cos(a)*rr),Math.round(Math.sin(a)*rr),y,y,M('budding_amethyst')]);}
 K.add('pts',{list:pts});
 K.ell(0,0,5,7,7,3,AIR);
 const lights=[];
 for(let i=0;i<8;i++){const a=i/8*TAU,rr=6.5;lights.push([Math.round(Math.cos(a)*rr),Math.round(Math.sin(a)*rr),2,2,i%2?M('pearlescent_froglight'):M('amethyst_block')]);}
 K.add('pts',{list:lights});
 // 割れ目の入口（外から 1 段上がって入る）
 const a=c.a,du=Math.cos(a),dv=Math.sin(a);
 K.line(Math.round(du*5),Math.round(dv*5),Math.round(du*17),Math.round(dv*17),3,2,5,AIR);
 K.line(Math.round(du*8),Math.round(dv*8),Math.round(du*17),Math.round(dv*17),3,1,1,M('calcite'));
 K.barrel(0,0,2,'relic');
 return {ops:K.ops,barrels:K.barrels,anchors:[[0,0,R+2]],reach:R+14,carve:true,floor:-3};
}
// 隕石孔の底の隕石と、山上湖の小島の木
function meteorOps(c){
 const K=kit(),y=-c.D;
 K.ell(0,0,y+1,4,4,3,M('obsidian'));K.ell(1,-1,y+3,2,2,2,M('crying_obsidian'));K.ell(-1,1,y+2,2,2,2,ORE[c.r]);
 K.barrel(0,0,y+5,'relic');
 return {ops:K.ops,barrels:K.barrels,carve:false,floor:-c.D-3};
}
function islandOps(c){
 const K=kit(),[log,leaf]=TREE[c.r]??TREE[0];
 K.box(2,2,1,1,2,7,log);K.ell(2,1,8,3,3,2,leaf);K.box(2,2,1,1,10,10,leaf);
 K.barrel(0,0,2,'relic');
 return {ops:K.ops,barrels:K.barrels};
}

// ctx: hash, base(r,x,z), clear(r,x,z,radius), level(r), avoid(r,x,z,radius), fresh(...)
// layer:0 はv9.0.0の大地形（配置は変えない）、layer:1 はv9.1.0の第二の大地形層。
export function createMegaforms({hash,base,clear,level,avoid=()=>false,fresh=()=>true,maxY=150,layer=0}){
 const cells=new Map();
 const TABLE=layer?REALM_TERRAINS:REALM_MEGAFORMS,CELL=layer?TERRAIN_CELL:MEGA_CELL,salt=layer?1000:0,density=layer?.66:.7,tag=layer?'t':'m';
 // 地下の界 5 は天井（高さ 122〜）があるので低めに
 const ceiling=r=>r===5?112:maxY;
 // 1つの格子で4か所まで試す（水の上・ほかの地形と重なる所は、場所と種類を変えてもう一度）
 function plan(r,gx,gz){
  const R=TABLE[r];if(!R||hash(gx,gz,r,9801+salt)>=density)return undefined;
  for(let k=0;k<4;k++){const c=attempt(r,gx,gz,R,k);if(c)return c;}
  return undefined;
 }
 function attempt(r,gx,gz,R,k){
  const kind=R.kinds[(Math.floor(hash(gx,gz,r,9803+salt)*R.kinds.length)+k)%R.kinds.length],K=MEGA_KINDS[kind];
  const x=Math.round((gx+.2+hash(gx,gz,r,9805+salt+k*40)*.6)*CELL),z=Math.round((gz+.2+hash(gx,gz,r,9807+salt+k*40)*.6)*CELL);
  const G=base(r,x,z),W=level(r),a=hash(gx,gz,r,9809+salt)*TAU,s=hash(gx,gz,r,9811+salt);
  const rand=i=>hash(gx*13+i,gz*7-i,r,9813+salt);
  if(!(G>0&&(W===null||G>=W+4)))return undefined;
  const c={r,gx,gz,k,kind,layer,name:`${R.prefix}${K.name}`,hint:K.hint,x,z,G,a,s,cos:Math.cos(a),sin:Math.sin(a),id:`${layer?'t':''}${r}:${x},${z}`};
  const room=ceiling(r)-6-G,dig=G-(W===null?44:W+3);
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
   // ---- 第二の大地形層 ----
   case 'crater':c.R=24+Math.round(s*10);c.D=Math.min(12,dig);c.rim=5;c.reach=c.R+16;if(c.D<7||room<10)return undefined;c.extra=meteorOps(c);break;
   case 'lake':c.R=22+Math.round(s*10);c.D=Math.min(8,dig);c.ri=5;c.reach=c.R+14;if(c.D<5||room<12)return undefined;c.extra=islandOps(c);break;
   case 'mesa':c.H=Math.min(room,22+Math.round(rand(1)*12));if(c.H<16)return undefined;Object.assign(c,mesaOps(c,rand));break;
   case 'waterfall':c.H=Math.min(room,18+Math.round(rand(1)*10));c.L=34;c.W=30;c.reach=c.W+18;if(c.H<14)return undefined;break;
   case 'glacier':c.L=70;c.H=Math.min(room,11+Math.round(rand(1)*7));c.reach=c.L+10;if(c.H<10)return undefined;break;
   case 'shrooms':c.H=Math.min(room-6,17+Math.round(rand(1)*8));if(c.H<12)return undefined;Object.assign(c,shroomOps(c,rand));break;
   case 'spires':c.H=Math.min(room,32+Math.round(rand(1)*14));if(c.H<22)return undefined;Object.assign(c,spireOps(c,rand));break;
   case 'cavern':c.R=30+Math.round(s*8);c.H=Math.min(room,22+Math.round(rand(1)*8));c.tw=6;c.th=10;c.reach=c.R+10;if(c.H<18)return undefined;break;
   case 'lavafield':c.R=36+Math.round(s*10);c.reach=c.R+12;if(room<10)return undefined;break;
   // 小さくて置きやすいので、ほかの種類が置けなかったときの代わりにはしない
   case 'geode':if(room<16||k>=2)return undefined;Object.assign(c,geodeOps(c,rand));break;
  }
  if(avoid(r,x,z,c.reach+8))return undefined;
  // 道や水がないか：中心と、長いものは軸にそって
  if(kind==='range'||kind==='rift'||kind==='glacier'){for(let k=-3;k<=3;k++)if(!clear(r,Math.round(x+c.cos*k*(c.L/3)),Math.round(z+c.sin*k*(c.L/3)),kind==='range'?16:12))return undefined;}
  else if(!clear(r,x,z,Math.min(c.reach,40)))return undefined;
  if(!fresh(r,x-c.reach-12,z-c.reach-12,x+c.reach+12,z+c.reach+12,`${tag}${r}_${gx}_${gz}`))return undefined;
  return c;
 }
 function cell(r,gx,gz){
  const key=`${r}:${gx},${gz}`;if(cells.has(key))return cells.get(key);
  const v=plan(r,gx,gz);cells.set(key,v);if(cells.size>4096)cells.clear();return v;
 }
 function near(r,x,z,margin=8){
  if(!TABLE[r])return undefined;
  const gx=Math.floor(x/CELL),gz=Math.floor(z/CELL);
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
   default:return shape2(c,p,x,z,h);
  }
  return h;
 }
 // 部品で作る地形の足元は G にならす（anchors:[[du,dz,半径]]）
 function anchored(c,x,z,h){
  let best=Infinity;for(const [a,b,rad] of c.anchors)best=Math.min(best,Math.hypot(x-c.x-a,z-c.z-b)-rad);
  if(best<=0)return c.G;if(best<9){const w=smooth(best/9);return Math.round(c.G*(1-w)+h*w);}
  return h;
 }
 const blendTo=(from,h,t)=>{const w=smooth(t);return Math.round(from*(1-w)+h*w);};
 const wob=(c,ang,k=5,a=.06)=>1+a*Math.sin(ang*k+c.s*7);
 function waterfallPlace(c,p){
  // u>=0 が台地（崖は u=0）。u<0 が滝つぼのある前庭
  const u=p.u,v=p.v,av=Math.abs(v);
  return {u,v,av,pool:Math.hypot(u+6,v),channel:av<=1.2&&u>=0&&u<=10,tunnel:av<=1.5&&u>=0&&u<=8,room:Math.hypot(u-11,v)<=5};
 }
 function shape2(c,p,x,z,h){
  switch(c.kind){
   case 'crater':{
    const R=c.R*wob(c,p.ang,6,.05);if(p.d>R+14)return h;
    if(p.d<=R)return Math.round(c.G-c.D+(c.D+c.rim)*Math.pow(p.d/R,2.4));
    return blendTo(c.G+c.rim,h,(p.d-R)/14);
   }
   case 'lake':{
    const R=c.R*wob(c,p.ang,5,.07);if(p.d>R+12)return h;
    if(p.d<=c.ri)return c.G+1;
    if(p.d<=c.ri+3)return Math.round(c.G+1-(p.d-c.ri));
    if(p.d<=R){const t=Math.min(smooth((R-p.d)/8),smooth((p.d-c.ri-3)/6));return c.G-2-Math.round((c.D-1)*t);}
    if(p.d<=R+3)return Math.max(h,c.G);
    return Math.max(h,blendTo(c.G,h,(p.d-R-3)/9));
   }
   case 'waterfall':{
    const q=waterfallPlace(c,p),{u,av}=q;
    if(av>c.W+12||u>c.L+12||u<-28)return h;
    if(u>=0){
     const t=Math.min(smooth((c.L-u)/12),smooth((c.W-av)/12));
     if(q.channel)return c.G+c.H-1;
     const top=c.G+Math.round(c.H*t+(av>3&&t>=1?Math.sin(u*.4+av*.3):0));
     return t>=1?top:Math.max(h,top);
    }
    if(q.pool<=6.5)return c.G-4+Math.round(Math.pow(q.pool/6.5,2)*2);
    const out=Math.max((-16-u)/10,(av-(c.W-6))/10);
    if(out<=0)return c.G;if(out>=1)return h;
    return blendTo(c.G,h,out);
   }
   case 'glacier':{
    const au=Math.abs(p.u);if(au>c.L)return h;
    const w=(12+4*Math.sin(p.u*.06+c.s*5))*smooth((c.L-au)/20)+2,t=1-Math.abs(p.v)/w;if(t<=0)return h;
    return Math.max(h,Math.round(c.G+c.H*smooth((c.L-au)/30)*Math.pow(t,.6)+1.5*Math.sin(p.u*.4+p.v*.3)*t));
   }
   case 'cavern':{
    const R=c.R*wob(c,p.ang,4,.08);if(p.d>R+8)return h;
    if(p.d<=R)return Math.max(h,Math.round(c.G+c.H*Math.pow(1-(p.d/R)**2,.9)+2*Math.sin(p.u*.21+p.v*.17)*(1-p.d/R)));
    return Math.max(h,blendTo(c.G,h,(p.d-R)/8));
   }
   case 'lavafield':{
    const R=c.R*wob(c,p.ang,5,.06);if(p.d>R+10)return h;
    if(p.d<=R-4)return c.G+2;
    return blendTo(c.G+2,h,(p.d-R+4)/14);
   }
   case 'mesa':case 'shrooms':case 'spires':case 'geode':return anchored(c,x,z,h);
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
   case 'crater':case 'lake':case 'mesa':case 'waterfall':case 'glacier':case 'shrooms':case 'spires':case 'cavern':case 'lavafield':case 'geode':
    column2(c,p,x,z,top,parts,barrels);break;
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
 // 部品の列を書く（floor より下は書かない。carve なら空気で地面もくり抜く）
 function paintOps(c,set,x,z,top,parts,barrels){
  const dx=x-c.x,dz=z-c.z,runs=paintColumn(set.ops,dx,dz),floor=set.floor!==undefined?c.G+set.floor:top+1;
  if(runs)for(const [a,b,t] of runs){const y0=c.G+a,y1=c.G+b;if(t===AIR&&!set.carve&&y1<=top)continue;parts.push([Math.max(y0,floor),y1,t]);}
  for(const b of set.barrels)if(b.u===dx&&b.v===dz)barrels.push({y:c.G+b.y,grade:b.grade});
 }
 function column2(c,p,x,z,top,parts,barrels){
  const r=c.r,k=hash(x,z,r,9831),k2=hash(x,z,r,9833);
  switch(c.kind){
   case 'crater':{
    const R=c.R*wob(c,p.ang,6,.05);if(p.d>R+3)break;
    if(p.d<=R*.45)parts.push([top-1,top,k<.45?M('blackstone'):k<.7?M('obsidian'):k<.85?M('magma'):M('basalt')]);
    else if(p.d<=R)parts.push([top,top,k<.35?M('gravel'):k<.6?ROCK2[r]:k<.97?ROCK[r]:ORE[r]]);
    else if(k<.4)parts.push([top,top,ROCK[r]]);
    if(p.d<=R*.45&&k2<.02&&p.d>6)parts.push([top-2,top,ORE[r]]);
    paintOps(c,c.extra,x,z,top,parts,barrels);
    break;
   }
   case 'lake':{
    const R=c.R*wob(c,p.ang,5,.07);if(p.d>R+3)break;
    const W=c.G-1;
    if(p.d>c.ri+2&&p.d<=R&&top<W){
     parts.push([top,top,r===5?M('gravel'):k<.3?M('clay'):r===2?M('sand'):k<.65?M('sand'):M('gravel')],[top+1,W,M('water')]);
     if(r===3&&k2<.85)parts.push([W,W,M('ice')]);
     else if(r!==3&&top<W-1&&k2<.03)parts.push([W+1,W+1,M('waterlily')]);
    }else if(p.d>R&&p.d<=R+3)parts.push([top,top,r===5?M('gravel'):M('sand')]);
    paintOps(c,c.extra,x,z,top,parts,barrels);
    break;
   }
   case 'waterfall':{
    const q=waterfallPlace(c,p);
    if(q.av>c.W||q.u>c.L||q.u<-16)break;
    // 崖の面は地層の縞
    if(q.u>=0&&q.u<2.5&&top>c.G+2)for(let y=c.G+1,i=0;y<top;y+=3,i++)parts.push([y,Math.min(top-1,y+2),i%2?ROCK2[r]:ROCK[r]]);
    if(q.channel&&top===c.G+c.H-1)parts.push([top,top,ROCK2[r]],[top+1,top+1,M('water')]);
    if(q.u<0&&q.pool<=6.5&&top<c.G-1)parts.push([top,top,M('gravel')],[top+1,c.G-1,M('water')]);
    else if(q.u<0&&q.pool<=8.5&&k<.5)parts.push([top,top,M('mossy_cobblestone')]);
    if(q.tunnel){parts.push([c.G,c.G,ROCK2[r]],[c.G+1,c.G+4,AIR]);}
    if(q.room){parts.push([c.G,c.G,ROCK2[r]],[c.G+1,c.G+5,AIR]);if(Math.hypot(q.u-11,q.v)<1)parts.push([c.G+6,c.G+6,M('glowstone')]);else if(k<.12)parts.push([c.G+6,c.G+6,ORE[r]]);}
    if(isCache(c,x,z))barrels.push({y:c.G+1,grade:'relic'});
    break;
   }
   case 'glacier':{
    const au=Math.abs(p.u);if(au>c.L)break;
    const w=(12+4*Math.sin(p.u*.06+c.s*5))*smooth((c.L-au)/20)+2,t=1-Math.abs(p.v)/w;if(t<=0)break;
    if(top>c.G){
     for(let y=c.G-1,i=0;y<=top;y+=3,i++)parts.push([y,Math.min(top,y+2),(i+Math.floor(p.u/9))%3===0?M('blue_ice'):M('packed_ice')]);
     if(t>.3)parts.push([top,top,M('snow')]);
    }
    // 割れ目と氷の洞窟
    const crack=((p.u+c.L)%13+13)%13;
    if(crack<1.6&&t>.25&&top>c.G+3)parts.push([c.G+3,top,AIR]);
    if(Math.abs(p.v)<=2.2&&au<=c.L-4){parts.push([c.G,c.G,M('blue_ice')]);if(top>c.G)parts.push([c.G+1,Math.min(top,c.G+4),AIR]);}
    if(isCache(c,x,z))barrels.push({y:c.G+1,grade:'relic'});
    break;
   }
   case 'cavern':{
    const R=c.R*wob(c,p.ang,4,.08);if(p.d>R+2)break;
    const av=Math.abs(p.v);
    if(av<c.tw&&Math.abs(p.u)<=R+2){
     const ceil=c.G+Math.round(c.th*Math.sqrt(Math.max(0,1-(av/c.tw)**2)));
     parts.push([c.G,c.G,k<.3?M('gravel'):ROCK2[r]]);
     if(ceil>c.G)parts.push([c.G+1,Math.min(top,ceil),AIR]);
     if(!isCache(c,x,z)&&ceil<top-1){
      if(av<c.tw-1.5&&k<.05)parts.push([c.G+1,c.G+1+Math.floor(k2*3),M('dripstone_block')]);
      if(k2>.94)parts.push([ceil-Math.floor(k*3),ceil,M('dripstone_block')]);
      else if(k2>.91)parts.push([ceil,ceil,M('glowstone')]);
     }
    }else if(av<c.tw+1.5&&top>c.G+c.th&&k<.1)parts.push([c.G+2,c.G+3,ORE[r]]);
    if(isCache(c,x,z))barrels.push({y:c.G+1,grade:'relic'});
    break;
   }
   case 'lavafield':{
    const R=c.R*wob(c,p.ang,5,.06);if(p.d>R)break;
    if(top!==c.G+2)break;
    let lava=false,nearLava=Infinity;
    if(p.d<=R-8)for(let i=0;i<3;i++){
     const a=c.a+i*TAU/3,dx=x-c.x,dz=z-c.z,u=dx*Math.cos(a)+dz*Math.sin(a),v=-dx*Math.sin(a)+dz*Math.cos(a);
     if(u<6||u>R-8)continue;const off=Math.abs(v-4*Math.sin(u*.15+i*2));nearLava=Math.min(nearLava,off);if(off<1.3)lava=true;
    }
    if(lava){parts.push([top-1,top-1,M('magma')],[top,top,M('lava')]);break;}
    if(p.d<=2.5)parts.push([top,top,M('obsidian')]);
    else if(nearLava<2.6)parts.push([top,top,k<.45?M('obsidian'):M('blackstone')]);
    else parts.push([top,top,k<.55?M('basalt'):k<.8?M('blackstone'):k<.9?M('smooth_basalt'):k<.96?M('magma'):ROCK2[r]]);
    if(nearLava>=3&&p.d>8&&k2<.025)parts.push([top+1,top+1+Math.floor(k*6),M('basalt')]);
    if(isCache(c,x,z))barrels.push({y:top+1,grade:'relic'});
    break;
   }
   case 'shrooms':{
    if(p.d<c.reach-10){if(k<.6)parts.push([top,top,r===5?M('mycelium'):M('mycelium')]);else if(k<.75)parts.push([top,top,M('podzol')]);if(k2<.04)parts.push([top+1,top+1,k<.5?M('red_mushroom'):M('brown_mushroom')]);}
    paintOps(c,c,x,z,top,parts,barrels);
    break;
   }
   case 'mesa':case 'spires':case 'geode':paintOps(c,c,x,z,top,parts,barrels);break;
  }
 }
 function within(r,x0,z0,x1,z1){
  const out=[];
  if(!TABLE[r])return out;
  for(let gx=Math.floor(x0/CELL);gx<=Math.floor(x1/CELL);gx++)for(let gz=Math.floor(z0/CELL);gz<=Math.floor(z1/CELL);gz++){const c=cell(r,gx,gz);if(c)out.push(c);}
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
   // 滝の裏の洞窟の奥
   case 'waterfall':return {x:Math.round(c.x+c.cos*11),z:Math.round(c.z+c.sin*11)};
   default:return {x:c.x,z:c.z};
  }
 }
 return {near,shape,column,within,cachePoint};
}
