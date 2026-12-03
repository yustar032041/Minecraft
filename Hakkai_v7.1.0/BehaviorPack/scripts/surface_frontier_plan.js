// Overworld three-layer exploration sites (地上の三層探検): sky archipelagos,
// sunken sea temples and deep caverns placed into the vanilla overworld.
//
// Pure planning only: candidate positions per 512-block region, block plans
// relative to an anchor, which existing blocks each plan cell may replace,
// and the challenge profiles. The runtime (surface_frontier.js) surveys the
// real blocks first and never builds over anything that is not natural.
export const REGION=512, SKY_MIN=170, SKY_MAX=290, DEEP_Y=-37, SEA_LEVEL=62;
export const FRONTIER_KINDS=Object.freeze({
 sky:Object.freeze({name:'風の浮島群',layer:'空',crystal:'hakkai:crystal_0',symbols:['北風','東風','南風','西風','旋風','凪'],
  desc:'地上の空高くに浮かぶ島々。地面の「風の柱」に立つと昇り、島の縁の水色ガラスに乗ると次の島へ運ばれます。落ちても風が受け止めます。'}),
 sea:Object.freeze({name:'潮騒の海底神殿',layer:'海',crystal:'hakkai:crystal_1',symbols:['潮','月','貝','泡','鯨','珊瑚'],
  desc:'深い海の底に沈んだ神殿。海面の灯りが目印です。神殿とその真上の海では潮の加護（水中呼吸・暗視）が続きます。'}),
 deep:Object.freeze({name:'地底の大空洞',layer:'地底',crystal:'hakkai:crystal_3',symbols:['炎','鉄','晶','根','水','影'],
  desc:'深層岩の中の大きな空洞。地表の「坑口」（ロードストーン）をしゃがんで使うと昇降できます。'})
});
export const KIND_ORDER=Object.freeze(['sky','sea','deep']);
export const RECORDS=3;

export function hash32(seed,...parts){
 let h=(seed>>>0)^2166136261;
 for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;h=Math.imul(h^0x9e37,2246822507)>>>0;}
 h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return h>>>0;
}
const unit=(seed,...p)=>hash32(seed,...p)/4294967296;
export const regionOf=(x,z)=>({gx:Math.floor(x/REGION),gz:Math.floor(z/REGION)});
// Alternative positions tried when the first one is protected.
export const SHIFTS=Object.freeze([[0,0],[56,0],[0,56],[-56,-56]]);

// Each region has one sky and one deep candidate, and five sea probes (a
// sea temple appears at the first probe that is real open ocean).
export function regionCandidates(seed,gx,gz){
 const at=(tag,margin=80)=>({x:gx*REGION+margin+Math.floor(unit(seed,tag,'x',gx,gz)*(REGION-2*margin)),z:gz*REGION+margin+Math.floor(unit(seed,tag,'z',gx,gz)*(REGION-2*margin))});
 const sky=at('sky'),deep=at('deep');
 // Keep sky and deep sites apart so one trip does not overlap both plans.
 if(Math.hypot(sky.x-deep.x,sky.z-deep.z)<96){deep.x=gx*REGION+(sky.x-gx*REGION<REGION/2?REGION-96:96);}
 const sea=Array.from({length:5},(_,i)=>at(`sea${i}`,64));
 return {sky:{id:`sky:${gx}:${gz}`,kind:'sky',...sky},deep:{id:`deep:${gx}:${gz}`,kind:'deep',...deep},sea:sea.map((p,i)=>({id:`sea:${gx}:${gz}`,kind:'sea',probe:i,...p}))};
}
export function siteCode(seed,id){
 const list=[0,1,2,3,4,5];for(let i=list.length-1;i>0;i--){const j=hash32(seed,id,'code',i)%(i+1);[list[i],list[j]]=[list[j],list[i]];}
 return list.slice(0,RECORDS);
}

// ----- What may be replaced -----
const AIR=new Set(['minecraft:air','minecraft:cave_air','minecraft:void_air']);
const WATER=new Set(['minecraft:water','minecraft:flowing_water']);
const LAVA=new Set(['minecraft:lava','minecraft:flowing_lava']);
// Natural terrain only. Cobblestone and mossy cobblestone are excluded on
// purpose: they mark dungeons and other generated rooms that must be kept.
const NATURAL=/^minecraft:(?:stone|deepslate|tuff|granite|diorite|andesite|calcite|dirt|coarse_dirt|rooted_dirt|grass_block|podzol|mycelium|mud|clay|gravel|sand|red_sand|sandstone|red_sandstone|suspicious_sand|suspicious_gravel|(?:\w+_)?terracotta|hardened_clay|stained_hardened_clay|snow|snow_layer|powder_snow|ice|packed_ice|blue_ice|smooth_basalt|basalt|magma|dripstone_block|pointed_dripstone|moss_block|moss_carpet|glow_lichen|cave_vines(?:_\w+)?|hanging_roots|spore_blossom|vine|azalea|flowering_azalea|infested_\w+|amethyst_block|budding_amethyst|\w+_amethyst_bud|amethyst_cluster|(?:deepslate_)?\w+_ore|raw_\w+_block|short_grass|tall_grass|tallgrass|fern|large_fern|seagrass|tall_seagrass|kelp|kelp_plant|sea_pickle|bubble_column)$/;
const PROTECTED=/coral|sculk|reinforced_deepslate|bedrock|spawner|chest|barrel|bell|bed$/;
export const isAir=id=>AIR.has(id);
export const isWater=id=>WATER.has(id);
export const isNatural=id=>typeof id==='string'&&!PROTECTED.test(id)&&NATURAL.test(id);
// mode: 'sky' place only into air; 'solid' replace air/water/lava/natural;
// 'seal' fill air/water/lava, keep natural solid; 'carve' make air;
// 'flood' turn natural solid into water, keep water.
export function cellAction(mode,id){
 if(id===undefined)return 'unloaded';
 const air=AIR.has(id),water=WATER.has(id),lava=LAVA.has(id),natural=isNatural(id);
 if(mode==='sky')return air?'place':'protected';
 if(mode==='solid')return air||water||lava||natural?'place':'protected';
 if(mode==='seal')return air||water||lava?'place':natural?'keep':'protected';
 if(mode==='carve')return air?'keep':water||lava||natural?'place':'protected';
 if(mode==='flood')return water?'keep':air||natural?'place':'protected';
 if(mode==='surface')return natural&&!/seagrass|kelp|sea_pickle|bubble/.test(id)?'place':'protected';
 return 'protected';
}

// ----- Block plans (absolute coordinates) -----
function add(cells,x,y,z,type,mode){cells.push({x,y,z,type,mode});}
function round(n){return Math.round(n);}
const ring=(r,a)=>({dx:round(Math.cos(a)*r),dz:round(Math.sin(a)*r)});

export function skyPlan(seed,id,a){
 const cells=[],records=[],pads=[],seen=new Set();
 const put=(x,y,z,type,mode='sky')=>{const k=`${x},${y},${z}`;if(seen.has(k))return;seen.add(k);add(cells,x,y,z,type,mode);};
 const island=(cx,cy,cz,r,seedTag)=>{
  const tops=[];
  for(let dx=-r-1;dx<=r+1;dx++)for(let dz=-r-1;dz<=r+1;dz++){
   const edge=r+(unit(seed,id,seedTag,dx,dz)-.5)*1.2,d=Math.hypot(dx,dz);if(d>edge)continue;
   const depth=Math.max(1,Math.floor((1-d/(edge+.5))*(r*.75))+1);
   for(let k=depth-1;k>=0;k--){const y=cy-k;put(cx+dx,y,cz+dz,k===0?'minecraft:grass_block':k<=2?'minecraft:dirt':(unit(seed,id,seedTag,'s',dx,dz,k)<.2?'minecraft:calcite':'minecraft:stone'));}
   tops.push([dx,dz,d]);
  }
  return tops;
 };
 const main=island(a.x,a.y,a.z,9,'main');
 // The altar: lodestone ringed by four calcite pillars topped with lanterns.
 const altar={x:a.x,y:a.y+1,z:a.z};put(altar.x,altar.y,altar.z,'minecraft:lodestone');
 for(const [dx,dz] of [[3,3],[3,-3],[-3,3],[-3,-3]]){for(let y=1;y<=3;y++)put(a.x+dx,a.y+y,a.z+dz,'minecraft:calcite');put(a.x+dx,a.y+4,a.z+dz,'minecraft:sea_lantern');}
 for(const [dx,dz,d] of main)if(d>4&&d<8&&unit(seed,id,'flower',dx,dz)<.12)put(a.x+dx,a.y+1,a.z+dz,unit(seed,id,'fk',dx,dz)<.5?'minecraft:dandelion':'minecraft:poppy');
 const sats=[[Math.PI/6,3],[Math.PI*5/6,-2],[Math.PI*3/2,6]];
 sats.forEach(([ang,dy],i)=>{
  const c={x:a.x+ring(21,ang).dx,y:a.y+dy,z:a.z+ring(21,ang).dz};island(c.x,c.y,c.z,5,`sat${i}`);
  put(c.x,c.y+1,c.z,'minecraft:chiseled_quartz_block');put(c.x,c.y+2,c.z,'minecraft:lodestone');records.push({x:c.x,y:c.y+2,z:c.z});
  // Wind pads both ways (light blue glass set into the grass).
  const out=ring(7,ang),back=ring(3,ang+Math.PI);
  const p1={x:a.x+out.dx,y:a.y,z:a.z+out.dz},p2={x:c.x+back.dx,y:c.y,z:c.z+back.dz};
  pads.push({at:p1,to:{x:c.x+.5,y:c.y+1,z:c.z+.5}},{at:p2,to:{x:a.x+ring(5,ang).dx+.5,y:a.y+1,z:a.z+ring(5,ang).dz+.5}});
 });
 for(const p of pads){const i=cells.findIndex(c=>c.x===p.at.x&&c.y===p.at.y&&c.z===p.at.z);if(i>=0)cells[i]={...cells[i],type:'minecraft:light_blue_stained_glass'};else put(p.at.x,p.at.y,p.at.z,'minecraft:light_blue_stained_glass');}
 cells.sort((p,q)=>p.y-q.y);
 const column={x:a.x+12,z:a.z,top:a.y+2,land:{x:a.x+7.5,y:a.y+1,z:a.z+.5}};
 const spawns=[[5,0],[-5,0],[0,5],[0,-5],[4,4],[-4,-4],[4,-4],[-4,4]].map(([dx,dz])=>({x:a.x+dx+.5,y:a.y+1,z:a.z+dz+.5}));
 return {cells,records,altar,pads,column,spawns,bounds:{min:{x:a.x-28,y:a.y-10,z:a.z-28},max:{x:a.x+28,y:a.y+12,z:a.z+28}}};
}

export function seaPlan(seed,id,a,foundation=()=>0){
 // a: centre of the floor layer. foundation(dx,dz): water cells below the
 // floor at that column (filled with prismarine down to the seabed, max 6).
 const cells=[],records=[],seen=new Set(),R=8;
 const put=(x,y,z,type,mode='solid')=>{const k=`${x},${y},${z}`;if(seen.has(k))return;seen.add(k);add(cells,x,y,z,type,mode);};
 for(let dx=-R;dx<=R;dx++)for(let dz=-R;dz<=R;dz++){
  const n=Math.max(0,Math.min(6,foundation(dx,dz)|0));for(let k=n;k>=1;k--)put(a.x+dx,a.y-k,a.z+dz,'minecraft:prismarine');
  put(a.x+dx,a.y,a.z+dz,unit(seed,id,'floor',dx,dz)<.18?'minecraft:dark_prismarine':'minecraft:prismarine_bricks');
 }
 const corner=(dx,dz)=>Math.abs(dx)>=R-2&&Math.abs(dz)>=R-2;
 for(let y=1;y<=3;y++)for(let dx=-R;dx<=R;dx++)for(let dz=-R;dz<=R;dz++){
  const edge=Math.abs(dx)===R||Math.abs(dz)===R;
  if(corner(dx,dz))continue;
  if(edge){const gate=(Math.abs(dx)<=1&&Math.abs(dz)===R)||(Math.abs(dz)<=1&&Math.abs(dx)===R);
   if(gate&&y<=2)continue;if(unit(seed,id,'broken',dx,y,dz)<.22&&y>=2)continue;
   put(a.x+dx,a.y+y,a.z+dz,'minecraft:prismarine_bricks');}
  else put(a.x+dx,a.y+y,a.z+dz,'minecraft:water','flood');
 }
 for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let y=1;y<=7;y++)for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const x=a.x+sx*(R-i),z=a.z+sz*(R-j);put(x,a.y+y,z,y===7&&i===1&&j===1?'minecraft:sea_lantern':'minecraft:prismarine_bricks');
 }
 // Three record alcoves (north, east, west) and the central altar.
 for(const [dx,dz] of [[0,-5],[5,0],[-5,0]]){const x=a.x+dx,z=a.z+dz;
  for(const [ox,oz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!(ox===Math.sign(-dx)&&oz===Math.sign(-dz)))put(x+ox,a.y+1,z+oz,'minecraft:dark_prismarine');
  setCell(cells,x,a.y+1,z,'minecraft:dark_prismarine','solid');setCell(cells,x,a.y+2,z,'minecraft:lodestone','solid');records.push({x,y:a.y+2,z});}
 setCell(cells,a.x,a.y+1,a.z,'minecraft:lodestone','solid');
 for(const [dx,dz] of [[1,1],[1,-1],[-1,1],[-1,-1]])setCell(cells,a.x+dx,a.y+1,a.z+dz,'minecraft:sea_lantern','solid');
 const altar={x:a.x,y:a.y+1,z:a.z};
 cells.sort((p,q)=>p.y-q.y);
 const buoy={x:a.x,y:SEA_LEVEL,z:a.z};
 const spawns=[[3,0],[-3,0],[0,3],[3,3],[-3,-3],[3,-3],[-3,3],[0,-3]].map(([dx,dz])=>({x:a.x+dx+.5,y:a.y+2,z:a.z+dz+.5}));
 return {cells,records,altar,buoy,spawns,bounds:{min:{x:a.x-R-1,y:a.y-7,z:a.z-R-1},max:{x:a.x+R+1,y:SEA_LEVEL+1,z:a.z+R+1}}};
}
function setCell(cells,x,y,z,type,mode){const i=cells.findIndex(c=>c.x===x&&c.y===y&&c.z===z);if(i>=0)cells[i]={x,y,z,type,mode};else cells.push({x,y,z,type,mode});}

export const DEEP_R=17,DEEP_H=7;
export function deepPlan(seed,id,a,lift){
 // Ellipsoid cavern: floor at a.y-DEEP_H, sealed shell, carved interior,
 // four pillars, lights, three record steles, central altar, lift pad.
 const floorY=a.y-DEEP_H,inside=new Set(),carve=[],k=(x,y,z)=>`${x},${y},${z}`;
 const inEll=(dx,dy,dz)=>(dx*dx+dz*dz)/(DEEP_R*DEEP_R)+(dy*dy)/(DEEP_H*DEEP_H)<=1;
 for(let dx=-DEEP_R;dx<=DEEP_R;dx++)for(let dz=-DEEP_R;dz<=DEEP_R;dz++)for(let dy=-DEEP_H+1;dy<=DEEP_H;dy++)if(inEll(dx,dy,dz)){inside.add(k(a.x+dx,a.y+dy,a.z+dz));carve.push([a.x+dx,a.y+dy,a.z+dz]);}
 const floor=[];for(let dx=-DEEP_R;dx<=DEEP_R;dx++)for(let dz=-DEEP_R;dz<=DEEP_R;dz++)if(inside.has(k(a.x+dx,floorY+1,a.z+dz)))floor.push([a.x+dx,floorY,a.z+dz]);
 const floorSet=new Set(floor.map(([x,y,z])=>k(x,y,z)));
 const shell=new Set();
 for(const [x,y,z] of carve)for(const [ox,oy,oz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const key=k(x+ox,y+oy,z+oz);if(!inside.has(key)&&!floorSet.has(key))shell.add(key);}
 for(const [x,y,z] of floor)for(const [ox,oz] of [[1,0],[-1,0],[0,1],[0,-1]]){const key=k(x+ox,y,z+oz);if(!inside.has(key)&&!floorSet.has(key))shell.add(key);}
 const cells=[];
 for(const key of shell){const [x,y,z]=key.split(',').map(Number);add(cells,x,y,z,'minecraft:tuff','seal');}
 for(const [x,y,z] of floor)add(cells,x,y,z,unit(seed,id,'tile',x,z)<.3?'minecraft:cracked_deepslate_tiles':'minecraft:deepslate_tiles','solid');
 for(const [x,y,z] of carve)add(cells,x,y,z,'minecraft:air','carve');
 const feature=[];const put=(x,y,z,type)=>feature.push({x,y,z,type,mode:'solid'});
 // Pillars and lights.
 for(let i=0;i<4;i++){const {dx,dz}=ring(10,Math.PI/4+i*Math.PI/2);for(let y=floorY+1;y<=a.y+DEEP_H;y++)if(inside.has(k(a.x+dx,y,a.z+dz)))put(a.x+dx,y,a.z+dz,y%4===0?'minecraft:ochre_froglight':'minecraft:deepslate_bricks');}
 for(let i=0;i<10;i++){const r=4+unit(seed,id,'lr',i)*11,ang=unit(seed,id,'la',i)*Math.PI*2,{dx,dz}=ring(r,ang);
  let top;for(let y=a.y+DEEP_H;y>floorY;y--)if(inside.has(k(a.x+dx,y,a.z+dz))){top=y;break;}
  if(top!==undefined)put(a.x+dx,top,a.z+dz,i%3===0?'minecraft:shroomlight':'minecraft:ochre_froglight');}
 for(let i=0;i<14;i++){const r=5+unit(seed,id,'ar',i)*11,{dx,dz}=ring(r,unit(seed,id,'aa',i)*Math.PI*2);if(inside.has(k(a.x+dx,floorY+1,a.z+dz)))put(a.x+dx,floorY+1,a.z+dz,i%2?'minecraft:amethyst_block':'minecraft:moss_block');}
 const records=[];
 for(let i=0;i<RECORDS;i++){const {dx,dz}=ring(13,i*Math.PI*2/3+Math.PI/2);put(a.x+dx,floorY+1,a.z+dz,'minecraft:chiseled_deepslate');put(a.x+dx,floorY+2,a.z+dz,'minecraft:lodestone');records.push({x:a.x+dx,y:floorY+2,z:a.z+dz});}
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])put(a.x+dx,floorY+1,a.z+dz,'minecraft:polished_blackstone_bricks');
 put(a.x,floorY+1,a.z,'minecraft:lodestone');
 const altar={x:a.x,y:floorY+1,z:a.z};
 const pad={x:a.x+6,y:floorY+1,z:a.z-3};
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])put(pad.x+dx,floorY,pad.z+dz,'minecraft:polished_deepslate');
 put(pad.x,floorY,pad.z,'minecraft:lodestone');
 const arrival={x:pad.x+.5,y:floorY+1,z:pad.z+1.5};
 // Remove the carve entries that a feature replaces (features come last).
 const featureKeys=new Set(feature.map(c=>k(c.x,c.y,c.z)));
 const out=[...cells.filter(c=>!featureKeys.has(k(c.x,c.y,c.z))||c.mode==='seal'),...feature];
 let surface;
 if(lift){surface={x:lift.x,y:lift.y,z:lift.z};for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])add(out,lift.x+dx,lift.y,lift.z+dz,'minecraft:polished_deepslate','surface');add(out,lift.x,lift.y,lift.z,'minecraft:lodestone','surface');}
 const spawns=[[4,0],[-4,0],[0,4],[0,-4],[5,5],[-5,-5],[5,-5],[-5,5]].map(([dx,dz])=>({x:a.x+dx+.5,y:floorY+1,z:a.z+dz+.5}));
 return {cells:out,records,altar,lift:{down:{x:pad.x,y:pad.y-1,z:pad.z},arrival,surface,top:lift?{x:lift.x+.5,y:lift.y+1,z:lift.z+1.5}:undefined},spawns,
  bounds:{min:{x:a.x-DEEP_R-1,y:floorY-1,z:a.z-DEEP_R-1},max:{x:a.x+DEEP_R+1,y:a.y+DEEP_H+1,z:a.z+DEEP_R+1}}};
}

export function sitePlan(seed,site){
 if(site.k==='sky')return skyPlan(seed,site.id,{x:site.x,y:site.y,z:site.z});
 if(site.k==='sea'){const f=site.f??{};return seaPlan(seed,site.id,{x:site.x,y:site.y,z:site.z},(dx,dz)=>f[`${dx},${dz}`]??0);}
 if(site.k==='deep')return deepPlan(seed,site.id,{x:site.x,y:site.y,z:site.z},site.lift);
 throw Error('invalid frontier kind');
}

// ----- Challenge (chosen by the person who starts the fight) -----
// Base health: sky foes ~36 (foe_6_0..3: 40/33/40/32), deep foes 20
// (expedition creatures), sea: drowned 20 / guardian 30. Health Boost adds
// 4 per level (amplifier+1). Resistance I = -20% damage taken.
export const FRONTIER_CHALLENGES=Object.freeze([
 Object.freeze({name:'探索',normals:1,normalBoost:-1,eliteBoost:2,resistance:-1,strength:-1,desc:'手下1体と番人。初期装備〜鉄装備向け。'}),
 Object.freeze({name:'標準',normals:2,normalBoost:-1,eliteBoost:9,resistance:-1,strength:-1,desc:'手下2体と番人（体力+40）。鉄〜ダイヤ装備向け。'}),
 Object.freeze({name:'強敵',normals:3,normalBoost:4,eliteBoost:19,resistance:-1,strength:-1,desc:'手下3体（体力+20）と番人（体力+80）。ネザライト・八界装備向け。'}),
 Object.freeze({name:'極限',normals:4,normalBoost:9,eliteBoost:39,resistance:0,strength:0,desc:'手下4体（体力+40）と番人（体力+160・被ダメージ-20%）、全員攻撃力上昇。最強装備向け。'})
]);
// extra: Health Boost levels added for kinds whose creatures are weaker, so
// every layer asks for about the same damage at the same setting.
export const FRONTIER_FOES=Object.freeze({
 sky:Object.freeze({normal:['hakkai:foe_6_1','hakkai:foe_6_3','hakkai:foe_6_2','hakkai:foe_6_4'],elite:'hakkai:foe_6_0',base:35,eliteBase:40,extra:0,eliteName:'風の番人'}),
 deep:Object.freeze({normal:['hakkai:depths_entrance_warden','hakkai:depths_corridor_stalker'],elite:'hakkai:depths_abyss_guardian',base:20,eliteBase:20,extra:4,eliteName:'空洞の番人'}),
 sea:Object.freeze({normal:['minecraft:drowned','minecraft:drowned','minecraft:guardian','minecraft:drowned'],elite:'minecraft:guardian',base:22,eliteBase:30,extra:3,eliteName:'潮騒の番人'})
});
// Health Boost amplifier (-1 = none) for a creature in this fight.
export function boostAmp(kind,level,elite){
 const c=FRONTIER_CHALLENGES[level],f=FRONTIER_FOES[kind];if(!c||!f)throw Error('invalid challenge');
 const n=elite?c.eliteBoost:c.normalBoost;
 return n>=0?n+f.extra:f.extra-1;
}
// Effective health a party must remove (health / (1 - resistance)).
export function waveHealth(kind,level){
 const c=FRONTIER_CHALLENGES[level],f=FRONTIER_FOES[kind];if(!c||!f)throw Error('invalid challenge');
 const hp=a=>a>=0?4*(a+1):0;
 const normal=(f.base+hp(boostAmp(kind,level,false)))*c.normals,elite=(f.eliteBase+hp(boostAmp(kind,level,true)))/(c.resistance>=0?1-.2*(c.resistance+1):1);
 return Math.round(normal+elite);
}
