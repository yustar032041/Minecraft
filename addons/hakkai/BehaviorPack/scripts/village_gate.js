// 風車村の門（v7.2.10）：どの界の風車工場村にも、次の界へ渡る門（ネザーゲートのような黒曜石の枠と紫の光の幕）を置く。
//
// 大門（realm_monuments.js）は界の中心から 640〜1360 ブロックも離れていて、見つけられずに次の界へ
// 進めないことがあった。風車工場村は到着地点のまわり 4 区画に必ず建ち（seeded_repeat_sites.js の
// GUARANTEED_FACTORY_CELLS）、ほかの区画にもよく建つ。その村の鐘の北側の広場に門を置く。
// 門の光の幕に入ると、大門と同じく次の界が開き（帰還石・旅の地図から選べる）、そのまま渡る。
// 時の終着駅の村の門は風見台へ戻る。
//
// 村の形（tools/build_factory_village_variants.py の 4 種）はすべて、鐘から見て GATE_SPOTS の場所が
// 草地で、上が空いている（道・畑・家にかからない）。前の版で建った村にも、近づいたときに置く。
// 置く場所にプレイヤーの建物があるときは次の候補へ。どれも空いていなければ置かない（上書きしない）。
//
// 前の版から遊んでいるワールドでは、到着地点のまわりの地形がもうできていて、村を置けない（上書きしない）ことがある。
// そのときは、村が建つはずだった場所の地面に、門だけを立てる（「村の跡の門」）。案内とコンパスはそこを指す。
import {GATE_STYLE,REALM_NAMES,gateNext} from './realm_monuments.js';

export const VEIL='hakkai:village_gate_veil';
// 鐘（村の中心、地面 FLOOR_Y の 1 つ上）から見た門の中心。門は x の向きに広がり、z の向きにくぐる。
export const GATE_SPOTS=Object.freeze([{dx:-7,dz:-10},{dx:7,dz:-12},{dx:-11,dz:-8},{dx:-7,dz:-16}].map(s=>Object.freeze(s)));
export const FLOOR_Y=87, INNER_W=4, INNER_H=5;
export const DWELL=10, COOLDOWN=100, SCAN_EVERY=40, REPAIR_EVERY=400, NEAR=128, HINT=24, RUIN_NEAR=64;
// 置いてよい（空いているとみなす）ブロック：空気・草花・雪
const OPEN=/^minecraft:(air|short_grass|tall_grass|grass|fern|large_fern|dandelion|poppy|blue_orchid|allium|azure_bluet|.*_tulip|oxeye_daisy|cornflower|lily_of_the_valley|snow_layer|light_block.*)$/;
export const isOpen=id=>!id||OPEN.test(id)||id===VEIL;

export const villageName=r=>`風車村の門（${REALM_NAMES[r]??'八界'}）`;
export const nextRealmName=r=>{const n=gateNext(r);return n<0?'風見台':REALM_NAMES[n];};
export const gateKey=site=>`village_gate_${site?.repeatKey??`site_${site?.id??59}`}_v1`;

/** 門の中心（veil の下の段の真ん中）。site は村（中心 x,z）。 */
export function gateCenter(site,spot=GATE_SPOTS[0]){return {x:Math.floor(site.x)+spot.dx,y:FLOOR_Y,z:Math.floor(site.z)+spot.dz};}

/**
 * 門のブロック。ネザーゲートのような黒曜石の枠（四隅は泣く黒曜石）、中は紫に光る幕。
 * 頂にはその界の大門と同じ石（GATE_STYLE）と光る石を載せ、どの界の門か分かるようにする。
 * 戻り値：[{x,y,z,id,part:'frame'|'veil'|'light'}]
 */
export function gateBlocks(r,c){
 const st=GATE_STYLE[r]??GATE_STYLE[0],out=[];
 const x0=c.x-INNER_W/2-1,x1=c.x+INNER_W/2; // 枠の左右の柱
 for(let x=x0;x<=x1;x++)for(let y=c.y;y<=c.y+INNER_H+1;y++){
  const edgeX=x===x0||x===x1,edgeY=y===c.y||y===c.y+INNER_H+1;
  if(!edgeX&&!edgeY){out.push({x,y,z:c.z,id:VEIL,part:'veil'});continue;}
  out.push({x,y,z:c.z,id:edgeX&&edgeY?'minecraft:crying_obsidian':'minecraft:obsidian',part:'frame'});
 }
 // 頂の飾り（その界の石と光）と、両脇の灯り（くぐる向きの前後に 1 つずつ）
 out.push({x:c.x-2,y:c.y+INNER_H+2,z:c.z,id:st.cap,part:'frame'},{x:c.x-1,y:c.y+INNER_H+2,z:c.z,id:st.glow,part:'frame'},{x:c.x,y:c.y+INNER_H+2,z:c.z,id:st.glow,part:'frame'},{x:c.x+1,y:c.y+INNER_H+2,z:c.z,id:st.cap,part:'frame'});
 for(const dz of [-2,2])out.push({x:x0-1,y:c.y+1,z:c.z+dz,id:'minecraft:lantern',part:'light'},{x:x1+1,y:c.y+1,z:c.z+dz,id:'minecraft:lantern',part:'light'});
 return out;
}
// 置く前に空いているか（地面より上がすべて空いている）
// （灯りは空いているところにだけ置くので、判定には入れない）
export function spotFree(blockAt,r,c){
 return gateBlocks(r,c).every(b=>b.y<=FLOOR_Y||b.part==='light'||isOpen(blockAt(b.x,b.y,b.z)));
}
// 光の幕の中か（足か頭のブロック）
export const inVeil=(blockAt,l)=>[0,1].some(dy=>blockAt(Math.floor(l.x),Math.floor(l.y)+dy,Math.floor(l.z))===VEIL);

const DIRS=['東','南東','南','南西','西','北西','北','北東'];
export const direction=(from,to)=>DIRS[((Math.round(Math.atan2(to.z-from.z,to.x-from.x)/(Math.PI/4))%8)+8)%8];

/**
 * ctx:
 *  villagesNear(r,x,z) -> [{site,state}]（state 0 予定・1 建った・2 置けなかった）
 *  pass(p,r,g,t) -> 大門と同じ渡り方（realm_gates.js の pass）
 *  num(world,key), property(world,key,v), notice(p,msg), report(label,err)
 */
export function createVillageGates({world,villagesNear,pass,num,property,notice=()=>{},report=()=>{},bar=(p,m)=>{try{p.onScreenDisplay.setActionBar(m);}catch{}}}){
 const dwell=new Map(),cool=new Map(),lastDim=new Map(),hinted=new Map(),gates=new Map(),lastRepair=new Map();
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 const typeAt=d=>(x,y,z)=>{try{return d.getBlock({x,y,z})?.typeId;}catch{return undefined;}};
 const spotOf=site=>{const v=num(world,`${gateKey(site)}_spot`);return GATE_SPOTS[Number.isInteger(v)&&v>=0&&v<GATE_SPOTS.length?v:0];};
 // 門の中心：地面に立てた門は座標を覚えておく（_x/_y/_z）。村の中の門は鐘からの場所で決まる
 const centerOf=site=>{const k=gateKey(site),x=num(world,`${k}_x`),y=num(world,`${k}_y`),z=num(world,`${k}_z`);
  return Number.isInteger(x)&&Number.isInteger(y)&&Number.isInteger(z)?{x,y,z}:gateCenter(site,spotOf(site));};
 const loaded=(d,c)=>{try{return Boolean(d.getBlock({x:c.x,y:c.y,z:c.z}))&&Boolean(d.getBlock({x:c.x,y:c.y+INNER_H+2,z:c.z}));}catch{return false;}};
 function setAll(d,list){for(const b of list)try{d.getBlock({x:b.x,y:b.y,z:b.z})?.setType(b.id);}catch{}}
 // 村に門を置く。'placed' | 'blocked' | 'waiting' | 'done'
 function place(d,r,site){
  const key=gateKey(site);
  if(num(world,key)===1)return 'done';
  if(num(world,key)===2)return 'blocked';
  const at=typeAt(d);
  if(!loaded(d,gateCenter(site)))return 'waiting';
  for(let i=0;i<GATE_SPOTS.length;i++){
   const c=gateCenter(site,GATE_SPOTS[i]);
   if(!loaded(d,c))return 'waiting';
   if(!spotFree(at,r,c))continue;
   property(world,`${key}_spot`,i);
   setAll(d,gateBlocks(r,c).filter(b=>b.part!=='light'||isOpen(at(b.x,b.y,b.z))));
   property(world,key,1);
   return 'placed';
  }
  if(site.guaranteed)return placeOnGround(d,r,site);
  property(world,key,2);return 'blocked';
 }
 // 村の跡の門：地面の高さ（いちばん上の固いブロック）
 const SOFT=/^minecraft:(air|water|flowing_water|lava|.*leaves|short_grass|tall_grass|fern|large_fern|snow_layer|vine|.*_flower|dandelion|poppy|.*tulip)$/;
 function groundY(d,x,z){
  try{const top=d.getTopmostBlock?.({x,z});if(top&&!SOFT.test(top.typeId))return top.y;
   let y=top?top.y:FLOOR_Y+80;
   for(let i=0;i<120&&y>-60;i++,y--){const id=d.getBlock({x,y,z})?.typeId;if(id&&!SOFT.test(id))return y;}
  }catch{}
  return undefined;
 }
 function placeOnGround(d,r,site){
  const key=gateKey(site),at=typeAt(d),cx=Math.floor(site.x),cz=Math.floor(site.z);
  for(let ring=0;ring<=48;ring+=6)for(let k=0;k<(ring?8:1);k++){
   const a=k*Math.PI/4,x=cx+Math.round(Math.cos(a)*ring),z=cz+Math.round(Math.sin(a)*ring);
   const ys=[];for(let dx=-INNER_W/2-1;dx<=INNER_W/2;dx++){const y=groundY(d,x+dx,z);if(y===undefined)break;ys.push(y);}
   if(ys.length!==INNER_W+2)continue;
   const y=Math.max(...ys);if(y-Math.min(...ys)>2||y<-50||y>300)continue;
   const c={x,y,z};
   if(!loaded(d,c)||!spotFree((bx,by,bz)=>by<=y?'minecraft:air':at(bx,by,bz),r,c))continue;
   // 低いところは黒曜石で土台を埋めて、枠の下に隙間ができないようにする
   const base=[];for(let dx=-INNER_W/2-1;dx<=INNER_W/2;dx++)for(let by=ys[dx+INNER_W/2+1]+1;by<y;by++)base.push({x:x+dx,y:by,z,id:'minecraft:obsidian'});
   setAll(d,base);
   setAll(d,gateBlocks(r,c).filter(b=>b.part!=='light'||isOpen(at(b.x,b.y,b.z))));
   property(world,`${key}_x`,c.x);property(world,`${key}_y`,c.y);property(world,`${key}_z`,c.z);
   property(world,key,1);return 'placed';
  }
  return 'waiting';
 }
 // 壊れた幕・枠を直す（幕と枠だけ。プレイヤーが置いた物の上には置かない）
 function repair(d,r,site){
  const c=centerOf(site),at=typeAt(d);
  if(!loaded(d,c))return 0;
  const missing=gateBlocks(r,c).filter(b=>b.part!=='light'&&at(b.x,b.y,b.z)!==b.id&&isOpen(at(b.x,b.y,b.z)));
  setAll(d,missing);return missing.length;
 }
 function scan(p,r,t){
  const l=p.location;let list=[];
  try{list=villagesNear(r,l.x,l.z)??[];}catch(err){report('風車村の門（村を探す）',err);return;}
  const near=[];
  for(const {site,state} of list){
   const ruin=state===2&&site.guaranteed;
   if(state!==1&&!ruin)continue;
   const dist=Math.hypot(site.x-l.x,site.z-l.z);
   if(dist>NEAR)continue;
   const res=ruin?(num(world,gateKey(site))===1?'done':dist<=RUIN_NEAR?placeOnGround(p.dimension,r,site):'waiting'):place(p.dimension,r,site);
   if(res==='placed')notice(p,ruin?`§d${villageName(r)}が地面から現れた。光の幕をくぐると「${nextRealmName(r)}」へ渡れます`:`§d${villageName(r)}が村に現れた。光の幕をくぐると「${nextRealmName(r)}」へ渡れます`);
   if(num(world,gateKey(site))===1){
    const c=centerOf(site);near.push({site,c,dist:Math.hypot(c.x-l.x,c.z-l.z)});
    const k=gateKey(site);if(t-(lastRepair.get(k)??-REPAIR_EVERY)>=REPAIR_EVERY){lastRepair.set(k,t);repair(p.dimension,r,site);}
   }
  }
  near.sort((a,b)=>a.dist-b.dist);gates.set(p.id,near);
  const g=near[0];
  if(g&&g.dist<=HINT&&t>=(hinted.get(p.id)??0)){hinted.set(p.id,t+1200);notice(p,`§b${villageName(r)}：光の幕に入ると「${nextRealmName(r)}」へ渡れます`);}
 }
 // 界に入ったときに、いちばん近い風車村の方角を知らせる
 function arrivalHint(p,r){
  try{
   const l=p.location,list=(villagesNear(r,l.x,l.z,2)??[]).filter(v=>v.state!==2||v.site.guaranteed).map(v=>({...v,dist:Math.hypot(v.site.x-l.x,v.site.z-l.z)})).sort((a,b)=>a.dist-b.dist);
   const v=list[0];
   if(v)notice(p,`§a次の界「${nextRealmName(r)}」への門は風車村にあります：§f${direction(l,v.site)} 約${Math.round(v.dist/10)*10}ブロック`);
  }catch(err){report('風車村の門（案内）',err);}
 }
 function playerTick(p,t){
  try{
   const r=realmOf(p.dimension?.id);
   const prev=lastDim.get(p.id);lastDim.set(p.id,{id:p.dimension?.id,t});
   if(r<0){dwell.delete(p.id);return undefined;}
   // 界に入った（別の界から、または 2 秒以上ほかの場所にいた）
   if(!prev||prev.id!==p.dimension.id||t-prev.t>40)system_run(()=>{if(p.isValid)arrivalHint(p,r);});
   if(t%SCAN_EVERY<4)scan(p,r,t);
   if(t<(cool.get(p.id)??0)){dwell.delete(p.id);return undefined;}
   const near=(gates.get(p.id)??[]).find(g=>Math.abs(g.c.x-p.location.x)<6&&Math.abs(g.c.z-p.location.z)<4);
   if(!near||!inVeil(typeAt(p.dimension),p.location)){dwell.delete(p.id);return undefined;}
   const since=dwell.get(p.id)??t;dwell.set(p.id,since);
   try{for(let i=0;i<5;i++)p.dimension.spawnParticle('minecraft:basic_portal_particle',{x:p.location.x+(Math.random()-.5)*1.4,y:p.location.y+Math.random()*2,z:p.location.z+(Math.random()-.5)*1.4});}catch{}
   if(t-since<DWELL){bar(p,`§d${villageName(r)}の光の中… §f「${nextRealmName(r)}」へ渡ります`);return 'entering';}
   dwell.delete(p.id);cool.set(p.id,t+COOLDOWN);
   pass(p,r,{name:villageName(r)},t);
   return 'passed';
  }catch(err){report('風車村の門',err);}
  return undefined;
 }
 // 門の近くでは光の幕から粒が立ちのぼる（見つけやすいように）
 function sparkle(p){
  for(const g of (gates.get(p.id)??[]).slice(0,2))if(g.dist<48)try{
   for(let i=0;i<3;i++)p.dimension.spawnParticle(i%2?'minecraft:basic_portal_particle':'minecraft:endrod',{x:g.c.x-1.5+Math.random()*INNER_W,y:g.c.y+1+Math.random()*INNER_H,z:g.c.z+.5});
  }catch{}
 }
 let system_run=f=>f();
 function useSystem(system){system_run=f=>system.runTimeout(f,40);}
 // コンパス用：いちばん近い門（建った村の門、まだなら予定の村の中心）
 function nearestFor(r,x,z){
  let best,bd=Infinity;
  try{for(const {site,state} of villagesNear(r,x,z,2)??[]){
   if(state===2&&!site.guaranteed)continue;
   const placed=num(world,gateKey(site))===1,c=placed?centerOf(site):{x:site.x,y:FLOOR_Y,z:site.z};
   if(num(world,gateKey(site))===2&&!site.guaranteed)continue;
   const dd=Math.hypot(c.x-x,c.z-z);if(dd<bd){bd=dd;best={x:c.x,z:c.z,G:FLOOR_Y+1,dist:dd};}
  }}catch{}
  return best;
 }
 function clear(id){dwell.delete(id);cool.delete(id);lastDim.delete(id);hinted.delete(id);gates.delete(id);}
 return {playerTick,sparkle,clear,place,placeOnGround,repair,nearestFor,useSystem,arrivalHint,centerOf};
}
