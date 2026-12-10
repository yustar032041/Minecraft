// 八界巡礼帳の72地点に建つ「巡礼の大建築」（v7.2.3）。
//
// 以前の巡礼地点は座標だけの記録で、4本の小さな石柱が立つか、何もない場所だった。
// プレイヤーが近づいたとき（地形の生成が終わってから）に、25×25の大きな建造物を
// 一度だけ建てる。建物は地点の名前ごと（30種類、pilgrim_designs.js）。石材は界ごとに変える。
//
// 守ること：
// ・建てる範囲に、自然の地形以外のブロック（プレイヤーの建物・チェスト等）が1つでもあれば、
//   その場所には建てず、少しずらした候補を試す。全部だめなら建てない（記録して二度と試さない）。
// ・削るのは自然の地形のブロックだけ。置くのは空気・水・草花の所だけ。
// ・大門・大遺構・探索地（ほかの建造物）とは重ならない場所を選ぶ。
// ・人が範囲の中にいる間は始めない・続けない（埋まらないように）。
// ・途中で止まっても、保存した段階から続きを建てる。

import {pilgrimDesign} from './pilgrim_designs.js';
export const PILGRIM_HALF=12;
export const PILGRIM_KEY=id=>`hakkai:pilgrim_site_${id}_v1`;
const BUILD_RANGE=96,CHECK_EVERY=40;

// 界ごとの石材。すべてバニラ1.26.60に実在するIDか、このアドオンのブロック。
export const PILGRIM_PALETTES=Object.freeze([
 {brick:'minecraft:stone_bricks',trim:'minecraft:mossy_stone_bricks',pillar:'minecraft:polished_andesite',accent:'hakkai:ruin_windstone',light:'minecraft:sea_lantern',roof:'minecraft:dark_oak_planks',base:'minecraft:cobblestone'},
 {brick:'minecraft:mossy_stone_bricks',trim:'minecraft:mud_bricks',pillar:'minecraft:spruce_log',accent:'hakkai:ruin_mossstone',light:'minecraft:shroomlight',roof:'minecraft:spruce_planks',base:'minecraft:mossy_cobblestone'},
 {brick:'minecraft:cut_sandstone',trim:'minecraft:smooth_sandstone',pillar:'minecraft:chiseled_sandstone',accent:'hakkai:red_dune_stone',light:'minecraft:ochre_froglight',roof:'minecraft:cut_red_sandstone',base:'minecraft:sandstone'},
 {brick:'hakkai:frost_stone',trim:'minecraft:packed_ice',pillar:'minecraft:quartz_pillar',accent:'hakkai:frost_crystal',light:'minecraft:sea_lantern',roof:'minecraft:blue_ice',base:'minecraft:polished_diorite'},
 {brick:'minecraft:deepslate_bricks',trim:'minecraft:polished_deepslate',pillar:'minecraft:copper_block',accent:'hakkai:storm_crystal',light:'minecraft:verdant_froglight',roof:'minecraft:cut_copper',base:'minecraft:deepslate'},
 {brick:'minecraft:deepslate_tiles',trim:'minecraft:polished_blackstone_bricks',pillar:'minecraft:polished_deepslate',accent:'hakkai:moonstone',light:'minecraft:pearlescent_froglight',roof:'minecraft:amethyst_block',base:'minecraft:deepslate'},
 {brick:'hakkai:cloudstone',trim:'minecraft:quartz_block',pillar:'minecraft:smooth_quartz',accent:'hakkai:sky_crystal',light:'minecraft:sea_lantern',roof:'minecraft:white_concrete',base:'hakkai:cloudstone'},
 {brick:'hakkai:clockstone',trim:'hakkai:brasswork',pillar:'minecraft:copper_block',accent:'hakkai:timeglass',light:'minecraft:ochre_froglight',roof:'minecraft:waxed_cut_copper',base:'minecraft:deepslate'}
]);

// 自然の地形・草木・鉱石（削ってよいもの）。界の地表・地下と、古い小さな目印の石柱を含む。
export const NATURAL_BLOCKS=Object.freeze([
 ...['grass_block','dirt','coarse_dirt','podzol','mycelium','dirt_with_roots','moss_block','mud','clay','gravel','sand','red_sand','sandstone','red_sandstone','hardened_clay',
  'stone','andesite','diorite','granite','tuff','calcite','deepslate','obsidian','amethyst_block','bone_block','dripstone_block','pointed_dripstone',
  'snow','snow_layer','ice','packed_ice','blue_ice',
  'cut_copper','copper_block','exposed_copper','oxidized_copper','quartz_block',
  'short_grass','tall_grass','fern','large_fern','dandelion','poppy','azure_bluet','oxeye_daisy','cornflower','allium','blue_orchid','lily_of_the_valley','red_tulip','pink_petals','leaf_litter','bush','firefly_bush','deadbush','reeds','cactus','waterlily','seagrass','kelp',
  'brown_mushroom','red_mushroom','glow_lichen','vine','twisting_vines','hanging_roots','spore_blossom','moss_carpet','azalea','flowering_azalea','big_dripleaf','small_dripleaf_block','cave_vines','cave_vines_body_with_berries','cave_vines_head_with_berries',
  'bamboo','bamboo_sapling','oak_leaves','spruce_leaves','birch_leaves','dark_oak_leaves','cherry_leaves','jungle_leaves','acacia_leaves','mangrove_leaves','azalea_leaves','azalea_leaves_flowered',
  'oak_log','spruce_log','birch_log','dark_oak_log','cherry_log','jungle_log','acacia_log','mangrove_log','mangrove_roots',
  'coal_ore','iron_ore','copper_ore','gold_ore','redstone_ore','lapis_ore','diamond_ore','emerald_ore',
  'deepslate_coal_ore','deepslate_iron_ore','deepslate_copper_ore','deepslate_gold_ore','deepslate_redstone_ore','deepslate_lapis_ore','deepslate_diamond_ore','deepslate_emerald_ore'].map(x=>'minecraft:'+x),
 ...['abyssal_stone','aether_stone','brasswork','canopy_0','canopy_1','canopy_2','canopy_3','clockstone','cloud_loam','cloudstone','copper_slate','deep_loam','epoch_soil','frost_crystal','frost_stone','glow_moss','ice_blossom','mirror_ice','mist_loam','moonstone','red_dune_stone','rime_soil',
  'ruin_clockstone','ruin_cloudstone','ruin_iceglass','ruin_moonstone','ruin_mossstone','ruin_sandstone','ruin_thunderstone','ruin_windstone','sky_crystal','storm_crystal','storm_grit','sun_silt','thunderstone','timeglass','wind_soil','windworn_sandstone',
  ...Array.from({length:20},(_,i)=>`ore_${i}`)].map(x=>'hakkai:'+x)
]);
// 建造物のブロックを置いてよい所（空気・水・背の低い草花）。
export const OPEN_BLOCKS=Object.freeze(['minecraft:air','minecraft:water','minecraft:flowing_water','minecraft:short_grass','minecraft:tall_grass','minecraft:fern','minecraft:large_fern','minecraft:snow_layer','minecraft:deadbush','minecraft:leaf_litter','minecraft:pink_petals','minecraft:dandelion','minecraft:poppy','minecraft:azure_bluet','minecraft:oxeye_daisy','minecraft:cornflower','minecraft:seagrass','minecraft:glow_lichen','minecraft:vine']);
const OPEN=new Set(OPEN_BLOCKS);

// 建造物の設計は pilgrim_designs.js（地点の名前ごとに別の建物）。
export function pilgrimPlan(realm,index){return pilgrimDesign(realm,index,PILGRIM_PALETTES[realm]??PILGRIM_PALETTES[0]).ops;}
export function pilgrimShape(realm,index){return pilgrimDesign(realm,index,PILGRIM_PALETTES[realm]??PILGRIM_PALETTES[0]).shape;}
export function planHeight(ops){let h=0;for(const o of ops)h=Math.max(h,o.b?o.b[1]:o.y);return h;}
// 床のある列（円形の広場は円の中だけ）。
export function inFootprint(shape,dx,dz){return shape==='disc'?Math.hypot(dx,dz)<=PILGRIM_HALF+.5:Math.abs(dx)<=PILGRIM_HALF&&Math.abs(dz)<=PILGRIM_HALF;}

// 候補の中心：もとの座標と、その周りに16・32ブロックずらした場所。
export function candidateCenters(x,z){
 const out=[[x,z]];for(const r of [16,32])for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])out.push([x+dx*r,z+dz*r]);
 return out;
}

export function setupPilgrimSites({world,system,BlockVolume,report=()=>{},notice=()=>{},surfaceHeight=()=>-1,waterLevel=()=>null,landmarksWithin=()=>[],sites=()=>[],generated=()=>false,ns='hakkai:'}){
 const nextCheck=new Map();let busy=false;
 const read=id=>{try{const raw=world.getDynamicProperty(PILGRIM_KEY(id));if(typeof raw!=='string')return undefined;if(raw==='blocked')return {blocked:true};const v=JSON.parse(raw);return v&&[v.x,v.y,v.z,v.step].every(Number.isInteger)?v:undefined;}catch{return undefined;}};
 const write=(id,v)=>world.setDynamicProperty(PILGRIM_KEY(id),v===undefined?undefined:typeof v==='string'?v:JSON.stringify(v));
 const H=PILGRIM_HALF;
 function center(point){const v=read(point.id);return v&&!v.blocked&&v.done?{x:v.x,z:v.z,y:v.y}:undefined;}
 function playersInside(d,x,z,y0,y1,pad=3){try{return d.getPlayers().some(p=>p.isValid&&Math.abs(p.location.x-x-.5)<=H+pad&&Math.abs(p.location.z-z-.5)<=H+pad&&p.location.y>=y0-4&&p.location.y<=y1+4);}catch{return true;}}
 function loaded(d,x,z,y){for(const dx of [-H,0,H])for(const dz of [-H,0,H])if(!d.isChunkLoaded({x:x+dx,y,z:z+dz}))return false;return true;}
 function floorFor(r,x,z){
  const hs=[];for(const dx of [-8,0,8])for(const dz of [-8,0,8]){const h=surfaceHeight(r,x+dx,z+dz);if(Number.isFinite(h)&&h>0)hs.push(Math.round(h));}
  let y;if(!hs.length)y=r===6?104:undefined;else{hs.sort((a,b)=>a-b);y=hs[Math.floor(hs.length/2)];}
  if(y===undefined)return undefined;
  const w=waterLevel(r);if(Number.isFinite(w)&&y<=w)y=w+1;
  return Math.max(-50,Math.min(280,y));
 }
 // 闇の地下庭園は天井がある。天井を削らないよう、建てる高さを天井の2つ下までにする。
 function headroom(d,r,x,y,z,want){
  if(r!==5)return want;let lim=want;
  for(const [dx,dz] of [[0,0],[-8,-8],[8,-8],[-8,8],[8,8]]){
   let open=false;for(let dy=1;dy<=want+2;dy++){const b=d.getBlock({x:x+dx,y:y+dy,z:z+dz});if(!b)return Math.min(lim,want);const air=b.isAir||OPEN.has(b.typeId);if(air)open=true;else if(open){lim=Math.min(lim,dy-2);break;}}
  }
  return lim;
 }
 function staticOk(r,x,z,point){
  const pad=8;
  try{if(landmarksWithin(r,x-H-pad,z-H-pad,x+H+pad,z+H+pad).length)return false;}catch{return false;}
  try{if(sites(r).some(s=>{const half=((s.size??45)-1)/2;return x-H-pad<=s.x+half&&x+H+pad>=s.x-half&&z-H-pad<=s.z+half&&z+H+pad>=s.z-half;}))return false;}catch{return false;}
  return true;
 }
 // 自然の地形以外のブロックがあれば true（その場所には建てない）。
 function occupied(d,x,y,z,top){
  try{return d.containsBlock(new BlockVolume({x:x-H,y,z:z-H},{x:x+H,y:y+top,z:z+H}),{excludeTypes:[...NATURAL_BLOCKS,...OPEN_BLOCKS]});}catch{return true;}
 }
 function choose(d,point){
  for(const [x,z] of candidateCenters(point.x,point.z)){
   if(!staticOk(point.realm,x,z,point))continue;
   const y=floorFor(point.realm,x,z);if(y===undefined)continue;
   if(!generated(point.realm,x,z,H)||!loaded(d,x,z,y))return 'wait';
   const ops=pilgrimPlan(point.realm,point.index),want=planHeight(ops),top=headroom(d,point.realm,x,y,z,want);
   if(top<10)continue;
   if(occupied(d,x,y,z,top))continue;
   return {x,y,z,top};
  }
  return 'blocked';
 }
 function* job(d,point,state){
  const style=pilgrimShape(point.realm,point.index),ops=pilgrimPlan(point.realm,point.index),{x,y,z,top}=state;
  const P=PILGRIM_PALETTES[point.realm]??PILGRIM_PALETTES[0],save=()=>write(point.id,state);
  const wait=function*(){let n=0;while(playersInside(d,x,z,y-16,y+top)){if(++n>1200)throw Error('人が範囲から出ないため中断');yield;}};
  const fill=(a,b,block,include)=>{d.fillBlocks(new BlockVolume(a,b),block,{blockFilter:{includeTypes:include}});};
  // 0：自然の地形を削る（床の高さから上、建てる高さまで）。
  if(state.step===0){
   for(let dy=1;dy<=top;dy++){yield* wait();if(!loaded(d,x,z,y))throw Error('読み込み外れ');fill({x:x-H,y:y+dy,z:z-H},{x:x+H,y:y+dy,z:z+H},'minecraft:air',NATURAL_BLOCKS);yield;}
   state.step=1;save();
  }
  // 1：土台。床の下の空間を、地面に届くまで（中央ほど深く、最大16段）埋める。
  if(state.step===1){
   for(let dx=-H;dx<=H;dx++){
    yield* wait();if(!loaded(d,x,z,y))throw Error('読み込み外れ');
    for(let dz=-H;dz<=H;dz++){
     if(!inFootprint(style,dx,dz))continue;
     const depth=Math.min(16,3+Math.floor((H-Math.max(Math.abs(dx),Math.abs(dz)))*1.2));
     let bottom=y;for(let k=1;k<=depth;k++){const b=d.getBlock({x:x+dx,y:y-k,z:z+dz});if(!b||!(b.isAir||OPEN.has(b.typeId)))break;bottom=y-k;}
     if(bottom<y)fill({x:x+dx,y:bottom,z:z+dz},{x:x+dx,y:y-1,z:z+dz},P.base,OPEN_BLOCKS);
    }
    yield;
   }
   state.step=2;save();
  }
  // 2以降：設計どおりに置く（空気・水・草花の所だけ。窓と出入口は自分の石だけを置き換える）。
  const clip=v=>Math.min(v,top);
  for(let i=state.step-2;i<ops.length;i++){
   yield* wait();if(!loaded(d,x,z,y))throw Error('読み込み外れ');
   const o=ops[i];
   if(o.disc!==undefined||o.ring){
    const [r0,r1]=o.ring??[-1,o.disc+.5];
    for(let dx=-H;dx<=H;dx++)for(let dz=-H;dz<=H;dz++){const r=Math.hypot(dx,dz);if(r>r0&&r<=r1)fill({x:x+dx,y:y+o.y,z:z+dz},{x:x+dx,y:y+o.y,z:z+dz},o.block,o.ring?[P.brick]:[...OPEN_BLOCKS,...NATURAL_BLOCKS]);}
   }else if(o.a[1]<=top){
    const include=o.only??(o.a[1]===0&&o.b[1]===0?[...OPEN_BLOCKS,...NATURAL_BLOCKS]:OPEN_BLOCKS);
    fill({x:x+o.a[0],y:y+o.a[1],z:z+o.a[2]},{x:x+o.b[0],y:y+clip(o.b[1]),z:z+o.b[2]},o.block,include);
   }
   state.step=i+3;save();yield;
  }
  state.done=true;save();
 }
 function start(d,point,state){
  busy=true;
  const finish=()=>{busy=false;};
  const gen=(function*(){
   try{yield* job(d,point,state);try{for(const p of d.getPlayers({location:{x:state.x+.5,y:state.y+2,z:state.z+.5},maxDistance:BUILD_RANGE+32}))notice(p,`§d巡礼地点「${point.name}」が姿を現した`,120);}catch{}}
   catch(err){report('巡礼の大建築',err);nextCheck.set(point.id,system.currentTick+600);}
   finally{finish();}
  })();
  try{system.runJob(gen);}catch(err){finish();report('巡礼の大建築',err);}
 }
 // expedition_records の tick から、今いる界の地点の一覧を受け取って呼ばれる。
 function tick(p,t,points){
  if(busy||!p?.isValid)return;
  const d=p.dimension,l=p.location;
  for(const point of points){
   if(t<(nextCheck.get(point.id)??0))continue;
   if(Math.hypot(point.x-l.x,point.z-l.z)>BUILD_RANGE)continue;
   nextCheck.set(point.id,t+CHECK_EVERY);
   const saved=read(point.id);if(saved?.blocked||saved?.done)continue;
   try{
    if(saved){if(!loaded(d,saved.x,saved.z,saved.y)||playersInside(d,saved.x,saved.z,saved.y-16,saved.y+saved.top))continue;start(d,point,saved);return;}
    const pick=choose(d,point);
    if(pick==='wait')continue;
    if(pick==='blocked'){write(point.id,'blocked');continue;}
    if(playersInside(d,pick.x,pick.z,pick.y-16,pick.y+pick.top))continue;
    const state={...pick,step:0};write(point.id,state);start(d,point,state);return;
   }catch(err){report('巡礼の大建築',err);nextCheck.set(point.id,t+600);}
  }
 }
 return {tick,center,read};
}
