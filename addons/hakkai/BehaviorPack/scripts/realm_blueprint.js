// 設計図（v9.0.0）：大建造物と大地形を「部品の列」で表し、1列ずつ書き出す。
//
// 部品（op）はどれも、建物の中心から見たローカル座標 (u,v) と、地面 G からの
// 高さ y で書く。列 (u,v) ごとに部品を順に重ね塗りし、あとの部品が前の部品を
// 上書きする（'minecraft:air' を塗れば部屋がくり抜ける）。チャンクをまたいでも
// 書き込みはいつも自分の列だけで、どの列から先に聞かれても同じ答えになる。
export const AIR='minecraft:air';
// 葉は自然に枯れないよう persistent を付けて置く（書き出し側が解決する）
export const persistent=id=>`${id}!p`;
const OFF=40,SPAN=200;
const TAU=Math.PI*2;
// 座標だけで決まる軽いハッシュ（崩れ具合などに使う）
export function lh(u,v,y,s=0){
 let h=Math.imul(u|0,0x27d4eb2d)^Math.imul(v|0,0x165667b1)^Math.imul(y|0,0x9e3779b1)^Math.imul(s|0,0x85ebca6b);
 h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39);h^=h>>>15;
 return (h>>>0)/4294967295;
}
const sq=v=>v*v;
// 部品の外枠（列の早い足切り用）
function bounds(o){
 switch(o.k){
  case 'box':case 'frame':case 'crenel':case 'gable':case 'win':return [o.u0,o.u1,o.v0,o.v1];
  case 'cyl':case 'cone':case 'dome':case 'crenelc':case 'spiral':{const r=(o.r??o.r1)+1;return [o.cu-r,o.cu+r,o.cv-r,o.cv+r];}
  case 'pyr':return [o.cu-o.hu,o.cu+o.hu,o.cv-o.hv,o.cv+o.hv];
  case 'ell':return [o.cu-o.ru-1,o.cu+o.ru+1,o.cv-o.rv-1,o.cv+o.rv+1];
  case 'ramp':case 'arch':case 'maze':return [o.u0,o.u1,o.v0,o.v1];
  case 'line':{const w=o.w/2+1;return [Math.min(o.u0,o.u1)-w,Math.max(o.u0,o.u1)+w,Math.min(o.v0,o.v1)-w,Math.max(o.v0,o.v1)+w];}
  case 'vdisc':return o.axis==='u'?[o.c-o.R-1,o.c+o.R+1,o.w0,o.w1]:[o.w0,o.w1,o.c-o.R-1,o.c+o.R+1];
  case 'pts':{let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;for(const p of o.list){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);}return [a,b,c,d];}
 }
 return [-Infinity,Infinity,-Infinity,Infinity];
}
// 1つの部品を列 (u,v) に塗る。put(y0,y1,block)
function paint(o,u,v,put){
 switch(o.k){
  case 'box':put(o.y0,o.y1,o.b);return;
  case 'frame':{const t=o.t??1;if(u>=o.u0+t&&u<=o.u1-t&&v>=o.v0+t&&v<=o.v1-t)return;put(o.y0,o.y1,o.b);return;}
  case 'crenel':if((u===o.u0||u===o.u1||v===o.v0||v===o.v1)&&((u+v)&1)===0)put(o.y,o.y,o.b);return;
  case 'win':{
   // 壁の窓：外周の、every ごとの位置に b を塗る
   const e=o.every??4;const edgeU=u===o.u0||u===o.u1,edgeV=v===o.v0||v===o.v1;
   if((edgeU&&!edgeV&&((v-o.v0)%e===Math.floor(e/2)))||(edgeV&&!edgeU&&((u-o.u0)%e===Math.floor(e/2))))put(o.y0,o.y1,o.b);return;
  }
  case 'cyl':{const d=Math.hypot(u-o.cu,v-o.cv);if(d>o.r+.5)return;if(o.t&&d<=o.r+.5-o.t)return;put(o.y0,o.y1,o.b);return;}
  case 'crenelc':{const d=Math.hypot(u-o.cu,v-o.cv);if(d>o.r+.5||d<=o.r-.5)return;if(((u+v)&1)===0)put(o.y,o.y,o.b);return;}
  case 'cone':{
   const d=Math.hypot(u-o.cu,v-o.cv),n=o.y1-o.y0+1;
   for(let k=0;k<n;k++){const rk=o.r*(1-k/n)+.35;if(d>rk)break;if(o.t&&d<=rk-o.t&&k<n-1)continue;put(o.y0+k,o.y0+k,o.b);}
   return;
  }
  case 'pyr':{
   // 階段状のピラミッド：段 k は四方から k*step ずつ縮む
   const s=o.step??1,L=Math.min(Math.floor((o.hu-Math.abs(u-o.cu))/s),Math.floor((o.hv-Math.abs(v-o.cv))/s))+1;
   if(L<=0)return;const top=Math.min(o.y0+L*(o.rise??1)-1,o.ymax??Infinity);put(o.y0,top,o.b);return;
  }
  case 'dome':{
   const d=Math.hypot(u-o.cu,v-o.cv),R=o.r+.5;if(d>R)return;
   const hO=Math.round(Math.sqrt(R*R-d*d)*(o.squash??1));
   if(o.t&&d<R-o.t){const hI=Math.round(Math.sqrt(sq(R-o.t)-d*d)*(o.squash??1));put(o.y0+Math.min(hI+1,hO),o.y0+hO,o.b);}
   else put(o.y0,o.y0+hO,o.b);
   return;
  }
  case 'ell':{
   const q=1-sq((u-o.cu)/(o.ru+.5))-sq((v-o.cv)/(o.rv+.5));if(q<0)return;
   const hh=(o.ry+.5)*Math.sqrt(q);put(Math.round(o.cy-hh+.3),Math.round(o.cy+hh-.3),o.b);return;
  }
  case 'spiral':{
   // らせん階段：r0..r1 の帯を、1周 per ブロックで上る。段の上 3 マスは空ける
   const d=Math.hypot(u-o.cu,v-o.cv);if(d<o.r0-.5||d>o.r1+.5)return;
   const f=(Math.atan2(v-o.cv,u-o.cu)+Math.PI)/TAU;
   for(let n=0;;n++){const y=o.y0+Math.floor((n+f)*o.per);if(y>o.y1)break;put(y,y,o.b);put(y+1,Math.min(y+3,o.y1+3),AIR);}
   return;
  }
  case 'ramp':{
   // 一段ずつ上がる石段。dir: 'u+','u-','v+','v-'。run ブロックごとに 1 段
   const t=o.dir==='u+'?u-o.u0:o.dir==='u-'?o.u1-u:o.dir==='v+'?v-o.v0:o.v1-v;
   const y=Math.min(o.y1,o.y0+Math.floor(t/(o.run??1)));put(o.base??o.y0,y,o.b);if(o.clear)put(y+1,y+o.clear,AIR);return;
  }
  case 'arch':{
   // アーチの列：axis 方向に span ごとに橋脚（幅 pw）、その間を半円でつなぐ
   const a=o.axis==='u'?u-o.u0:v-o.v0,pw=o.pw??2,pos=a%o.span;
   if(pos<pw){put(o.yb,o.yd,o.b);return;}
   const s=2*((pos-pw+.5)/(o.span-pw))-1,under=o.yb+(o.yd-(o.th??2)-o.yb)*Math.sqrt(Math.max(0,1-s*s));
   put(Math.round(under),o.yd,o.b);return;
  }
  case 'maze':{
   const mu=u-o.u0,mv=v-o.v0,cs=o.cs,gi=Math.floor(mu/cs),gj=Math.floor(mv/cs),ri=mu%cs,rj=mv%cs;
   let wall=false;
   if(ri===0&&rj===0)wall=!o.open.has(`p${gi},${gj}`);
   else if(ri===0)wall=o.v.has(`${gi},${gj}`);
   else if(rj===0)wall=o.h.has(`${gi},${gj}`);
   if(wall)put(1,o.hgt,o.b);
   return;
  }
  case 'line':{
   const vx=o.u1-o.u0,vz=o.v1-o.v0,l2=vx*vx+vz*vz||1,t=Math.max(0,Math.min(1,((u-o.u0)*vx+(v-o.v0)*vz)/l2));
   if(Math.hypot(u-(o.u0+vx*t),v-(o.v0+vz*t))>o.w/2)return;
   const y0=Math.round(o.y0+((o.ye0??o.y0)-o.y0)*t),y1=Math.round(o.y1+((o.ye1??o.y1)-o.y1)*t);
   put(y0,y1,o.b);return;
  }
  case 'vdisc':{
   // 縦の円盤（歯車・盾・アーチの輪）：axis='u' なら (u,y) 面、w0..w1 は厚み
   const a=o.axis==='u'?u:v,w=o.axis==='u'?v:u;if(w<o.w0||w>o.w1)return;
   const da=a-o.c,R=o.R+.5;if(Math.abs(da)>R)return;
   const hh=Math.sqrt(R*R-da*da);
   if(o.t&&Math.abs(da)<R-o.t){
    const hi=Math.sqrt(sq(R-o.t)-da*da);
    put(Math.round(o.cy+hi+.5),Math.round(o.cy+hh-.3),o.b);
    if(!o.half)put(Math.round(o.cy-hh+.3),Math.round(o.cy-hi-.5),o.b);
   }else put(o.half?o.cy:Math.round(o.cy-hh+.3),Math.round(o.cy+hh-.3),o.b);
   return;
  }
  case 'gable':{
   // 切妻屋根：axis 方向に棟。段 k は横方向に k ずつ縮む。両端（妻）は中まで埋める
   const along=o.axis==='u',a=along?u:v,w=along?v:u,a0=along?o.u0:o.v0,a1=along?o.u1:o.v1,w0=along?o.v0:o.u0,w1=along?o.v1:o.u1;
   const k=Math.min(w-w0,w1-w);if(k<0)return;const y=o.y0+Math.floor(k*(o.pitch??1));
   if(a===a0||a===a1)put(o.y0,y,o.end??o.b);else put(y,y,o.b);return;
  }
  case 'pts':for(const p of o.list)if(p[0]===u&&p[1]===v)put(p[2],p[3],p[4]);return;
 }
}
// 設計図を組み立てる道具一式
export function kit(){
 const ops=[],barrels=[];
 const add=(k,o)=>{const op={k,...o};op.bb=bounds(op);ops.push(op);return op;};
 return {ops,barrels,add,
  box:(u0,u1,v0,v1,y0,y1,b)=>add('box',{u0:Math.min(u0,u1),u1:Math.max(u0,u1),v0:Math.min(v0,v1),v1:Math.max(v0,v1),y0,y1,b}),
  frame:(u0,u1,v0,v1,y0,y1,b,t=1)=>add('frame',{u0,u1,v0,v1,y0,y1,b,t}),
  crenel:(u0,u1,v0,v1,y,b)=>add('crenel',{u0,u1,v0,v1,y,b}),
  win:(u0,u1,v0,v1,y0,y1,b,every=4)=>add('win',{u0,u1,v0,v1,y0,y1,b,every}),
  cyl:(cu,cv,r,y0,y1,b,t)=>add('cyl',{cu,cv,r,y0,y1,b,t}),
  crenelc:(cu,cv,r,y,b)=>add('crenelc',{cu,cv,r,y,b}),
  cone:(cu,cv,r,y0,y1,b,t)=>add('cone',{cu,cv,r,y0,y1,b,t}),
  pyr:(cu,cv,hu,hv,y0,b,step=1,extra={})=>add('pyr',{cu,cv,hu,hv,y0,b,step,...extra}),
  dome:(cu,cv,r,y0,b,t,squash)=>add('dome',{cu,cv,r,y0,b,t,squash}),
  ell:(cu,cv,cy,ru,rv,ry,b)=>add('ell',{cu,cv,cy,ru,rv,ry,b}),
  spiral:(cu,cv,r0,r1,y0,y1,b,per=8)=>add('spiral',{cu,cv,r0,r1,r:r1,y0,y1,b,per}),
  ramp:(u0,u1,v0,v1,y0,y1,dir,b,extra={})=>add('ramp',{u0,u1,v0,v1,y0,y1,dir,b,...extra}),
  arch:(axis,u0,u1,v0,v1,yb,yd,span,b,extra={})=>add('arch',{axis,u0,u1,v0,v1,yb,yd,span,b,...extra}),
  line:(u0,v0,u1,v1,w,y0,y1,b,extra={})=>add('line',{u0,v0,u1,v1,w,y0,y1,b,...extra}),
  vdisc:(axis,c,cy,R,w0,w1,b,extra={})=>add('vdisc',{axis,c,cy,R,w0,w1,b,...extra}),
  gable:(axis,u0,u1,v0,v1,y0,b,extra={})=>add('gable',{axis,u0,u1,v0,v1,y0,b,...extra}),
  pts:list=>add('pts',{list}),
  maze:o=>add('maze',o),
  barrel:(u,v,y,grade='landmark')=>barrels.push({u,v,y,grade})
 };
}
// 迷路（穴掘り法）。N×N の部屋、通路幅 cs-1。中央の部屋 c×c は広間にする
export function mazeWalls(N,rand,centre=1){
 const h=new Set(),v=new Set(),open=new Set(),seen=new Set();
 for(let i=0;i<N;i++)for(let j=0;j<=N;j++)h.add(`${i},${j}`);
 for(let i=0;i<=N;i++)for(let j=0;j<N;j++)v.add(`${i},${j}`);
 const stack=[[0,0]];seen.add('0,0');let k=0;
 while(stack.length){
  const [i,j]=stack[stack.length-1];
  const nb=[[1,0],[-1,0],[0,1],[0,-1]].map(([di,dj])=>[i+di,j+dj,di,dj]).filter(([a,b])=>a>=0&&b>=0&&a<N&&b<N&&!seen.has(`${a},${b}`));
  if(!nb.length){stack.pop();continue;}
  const [a,b,di,dj]=nb[Math.floor(rand(k++)*nb.length)%nb.length];
  if(di===1)v.delete(`${i+1},${j}`);if(di===-1)v.delete(`${i},${j}`);
  if(dj===1)h.delete(`${i},${j+1}`);if(dj===-1)h.delete(`${i},${j}`);
  seen.add(`${a},${b}`);stack.push([a,b]);
 }
 // 中央の広間
 const c0=Math.floor((N-centre)/2),c1=c0+centre-1;
 for(let i=c0;i<=c1;i++)for(let j=c0;j<=c1;j++){if(i<c1)v.delete(`${i+1},${j}`);if(j<c1)h.delete(`${i},${j+1}`);if(i<c1&&j<c1)open.add(`p${i+1},${j+1}`);}
 // 入口（南＝v の小さい側のまんなか）と、出口（北）
 const m=Math.floor(N/2);h.delete(`${m},0`);h.delete(`${m},${N}`);
 return {h,v,open};
}
// 列を塗る。戻り値 runs=[[y0,y1,block]]（y は G からの相対）。
// ruin={from,frac,seed}：from より上は、高いほど崩れて欠ける。
export function paintColumn(ops,u,v,ruin){
 let cells;
 const put=(y0,y1,b)=>{
  if(y1<y0)return;cells??=new Array(SPAN);
  const a=Math.max(-OFF,y0),z=Math.min(SPAN-OFF-1,y1);
  for(let y=a;y<=z;y++)cells[y+OFF]=b;
 };
 for(const o of ops){const bb=o.bb;if(u<bb[0]||u>bb[1]||v<bb[2]||v>bb[3])continue;paint(o,u,v,put);}
 if(!cells)return undefined;
 const runs=[];let start=-1,cur;
 for(let i=0;i<=SPAN;i++){
  let b=i<SPAN?cells[i]:undefined;
  if(b!==undefined&&ruin&&b!==AIR){const y=i-OFF;if(y>=ruin.from&&lh(u,v,y,ruin.seed)<ruin.frac*Math.min(1,(y-ruin.from+1)/Math.max(4,ruin.span??12)))b=undefined;}
  if(b!==cur){if(cur!==undefined)runs.push([start-OFF,i-1-OFF,cur]);cur=b;start=i;}
 }
 return runs;
}
