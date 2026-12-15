// Script-level landscape profiles, not engine-native biome definitions.
// Appended to the existing survey catalog to preserve all old record indices.
const DATA=[
 [['風花の草原','minecraft:grass_block','minecraft:azure_bluet'],['白石の風丘','hakkai:wind_soil','minecraft:calcite'],['青露の野','minecraft:moss_block','minecraft:cornflower'],['黄金風の平野','minecraft:coarse_dirt','minecraft:dandelion']],
 [['露苔の樹海','hakkai:mist_loam','minecraft:fern'],['深根の森','minecraft:dirt_with_roots','minecraft:birch_log'],['胞子の庭','minecraft:mycelium','minecraft:brown_mushroom'],['翡翠苔の丘','minecraft:moss_block','hakkai:glow_moss']],
 [['白砂の岬','hakkai:sun_silt','minecraft:sandstone'],['朱砂のうねり','minecraft:red_sand','hakkai:red_dune_stone'],['硝砂の平地','minecraft:sandstone','minecraft:calcite'],['乾晶の礫原','minecraft:hardened_clay','hakkai:sky_crystal']],
 [['薄氷の野','hakkai:rime_soil','minecraft:packed_ice'],['雪冠の丘','minecraft:snow','minecraft:spruce_log'],['蒼氷の高地','minecraft:packed_ice','minecraft:blue_ice'],['霜晶の庭','hakkai:frost_stone','hakkai:frost_crystal']],
 [['雷礫の高原','hakkai:storm_grit','minecraft:andesite'],['銅灰の原','minecraft:tuff','hakkai:copper_slate'],['雷晶の野','minecraft:deepslate','hakkai:storm_crystal'],['風岩の稜','minecraft:andesite','minecraft:calcite']],
 [['燐苔の地下野','hakkai:deep_loam','hakkai:glow_moss'],['紫晶の暗庭','minecraft:deepslate','minecraft:amethyst_block'],['菌糸の地下園','minecraft:mycelium','minecraft:red_mushroom'],['黒石の水脈','hakkai:abyssal_stone','hakkai:moonstone']],
 [['白雲の浮き野','hakkai:cloud_loam','minecraft:calcite'],['光晶の浮礁','hakkai:cloudstone','hakkai:sky_crystal'],['天花の草島','minecraft:grass_block','minecraft:oxeye_daisy'],['風白の高島','minecraft:quartz_block','hakkai:aether_stone']],
 [['月影の刻原','hakkai:epoch_soil','hakkai:timeglass'],['錆風の丘','minecraft:oxidized_copper','hakkai:clockstone'],['時晶の野','hakkai:clockstone','hakkai:timeglass'],['真鍮砂の原','minecraft:gravel','hakkai:brasswork']]
];
export const EXTRA_BIOMES=DATA.map((row,r)=>row.map(([name,top,accent],i)=>({
 id:`hakkai:seed_extra_${r}_${i}`,key:`seed_extra_realm_${r}_${i}`,
 name,top,accent,ore:([0,10,12,11,4,6,8,7][r]+i*2)%20,
 species:`wild_${r}_${i%3}`,rareSpecies:`foe_${r}_${8+i}`,rareChance:.23+i*.025,mode:'land',realm:r,terrainStyle:12+i,
 lore:'新しいシード地形帯。地表と景観が界ごとに変わる。'
})));
// Smooth world-coordinate patches; classification is deterministic regardless
// of chunk load order. Heights fade in/out, while surface materials vary.
export function extraBiomeAt(r,x,z,noise){
 if(!EXTRA_BIOMES[r])return undefined;
 const mask=noise(x+311,z-199,260,r,1601);
 if(mask<=.12)return undefined;
 const selector=noise(x-73,z+47,185,r,1607);
 const i=selector<-.28?0:selector<0?1:selector<.28?2:3;
 const t=Math.max(0,Math.min(1,(mask-.12)/.25)),weight=t*t*(3-2*t);
 return {profile:EXTRA_BIOMES[r][i],weight,index:i};
}

// Added after the original 32 profiles: old survey indices remain stable.
const NEW_NAMES=['風車草の高原','森影の花庭','陽炎の赤礫野','氷霧の白原','雷雲の銅丘','夜光菌の地下庭','薄雲の白花島','刻鉄の古原'];
export const NEW_BIOMES=NEW_NAMES.map((name,r)=>({
 ...EXTRA_BIOMES[r][1],id:`hakkai:seed_new_${r}_0`,key:`seed_new_realm_${r}_0`,name,
 top:EXTRA_BIOMES[r][2].top,accent:EXTRA_BIOMES[r][0].accent,terrainStyle:16,
 lore:'新規区画に現れる界ごとの地形帯。'
}));
export function newerBiomeAt(r,x,z,noise){
 const old=extraBiomeAt(r,x,z,noise);
 if(!old)return undefined;
 // A second, independent patch mask leaves the previous four types present.
 return noise(x+817,z-563,205,r,1709)>.18?{...old,profile:NEW_BIOMES[r],index:4}:old;
}

// v9.0.0 大地の地形帯：界ごとに4つずつ、合わせて32。地表の材（top/patch）、草花（accents）、
// 起伏の型（relief）と、その地形帯だけに生える大きな景物（feature）を持つ。
// 古い地形帯の番号は変えず、さらにその上に重なる3つめの模様（salt 1801/1803）で選ぶ。
const M=id=>`minecraft:${id}`;
const F=(kind,o={})=>Object.freeze({kind,...o});
const GRAND=[
 [['巨岩の高原','grass_block','coarse_dirt',['short_grass','dandelion'],F('boulders',{block:M('stone'),alt:M('andesite')}),'mesas'],
  ['大花畑','grass_block','moss_block',['poppy','cornflower','allium','oxeye_daisy','azure_bluet','red_tulip'],F('flowers'),'flat'],
  ['風穴の丘陵','grass_block','gravel',['short_grass'],F('arches',{block:M('stone_bricks'),alt:M('mossy_stone_bricks')}),'hills'],
  ['白樺の段原','grass_block','podzol',['fern','short_grass'],F('tree',{log:M('birch_log'),leaf:M('birch_leaves'),h:7}),'terraces'],
  ['風紋の尾根','grass_block','calcite',['short_grass','azure_bluet'],F('stones',{block:M('calcite'),alt:M('andesite')}),'ridges'],
  ['石垣の廃れ野','grass_block','gravel',['short_grass','poppy'],F('ruin',{block:M('stone_bricks'),alt:M('mossy_stone_bricks')}),'potholes']],
 [['大茸の森','mycelium','podzol',['brown_mushroom','red_mushroom'],F('mushroom',{stem:M('mushroom_stem'),cap:M('red_mushroom_block'),cap2:M('brown_mushroom_block')}),'hills'],
  ['苔岩の谷','moss_block','mossy_cobblestone',['moss_carpet','fern'],F('boulders',{block:M('mossy_cobblestone'),alt:M('moss_block')}),'basin'],
  ['竹の深林','podzol','coarse_dirt',['fern'],F('bamboo'),'hills'],
  ['古木の墓場','coarse_dirt','podzol',['deadbush','fern'],F('deadtree',{log:M('dark_oak_log')}),'spikes'],
  ['蔦の峡谷','moss_block','mossy_cobblestone',['fern','moss_carpet'],F('tree',{log:M('jungle_log'),leaf:M('jungle_leaves'),h:9}),'canyons'],
  ['灯り茸の湿原','mud','moss_block',['brown_mushroom','fern'],F('lamp',{post:M('mushroom_stem'),top:M('shroomlight')}),'potholes']],
 [['赤岩の卓状地','red_sand','red_sandstone',['deadbush'],F('spike',{block:M('red_sandstone'),alt:M('orange_terracotta'),h:9}),'mesas'],
  ['大砂丘','sand','sandstone',['short_dry_grass'],F('cactus'),'dunes'],
  ['骨の荒野','sand','coarse_dirt',['deadbush'],F('ribs',{block:M('bone_block')}),'flat'],
  ['椰子の窪地','sand','grass_block',['deadbush'],F('palm',{log:M('jungle_log'),leaf:M('jungle_leaves')}),'basin'],
  ['砂岩の大峡谷','red_sandstone','orange_terracotta',['deadbush'],F('stones',{block:M('red_sandstone'),alt:M('orange_terracotta')}),'canyons'],
  ['晶砂の高台','sand','smooth_sandstone',['short_dry_grass'],F('crystals',{block:M('calcite'),alt:M('amethyst_block')}),'plateau']],
 [['氷柱の原','snow','packed_ice',[],F('spike',{block:M('packed_ice'),alt:M('blue_ice'),h:12}),'spikes'],
  ['凍湖の盆地','packed_ice','snow',[],F('boulders',{block:M('ice'),alt:M('packed_ice')}),'basin'],
  ['雪樹の丘','snow','podzol',['fern'],F('tree',{log:M('spruce_log'),leaf:M('spruce_leaves'),h:9,snow:true}),'hills'],
  ['青氷の断崖','packed_ice','blue_ice',[],F('spike',{block:M('blue_ice'),alt:'hakkai:frost_crystal',h:6}),'mesas'],
  ['霧氷の尾根','snow','packed_ice',[],F('stones',{block:M('packed_ice'),alt:M('snow')}),'ridges'],
  ['氷穴の原','snow','ice',['fern'],F('crystals',{block:M('blue_ice'),alt:'hakkai:frost_crystal'}),'potholes']],
 [['玄武岩の柱原','basalt','blackstone',[],F('columns',{block:M('basalt'),alt:M('polished_basalt')}),'spikes'],
  ['避雷の銅原','tuff','exposed_copper',['short_grass'],F('pylon',{block:M('cut_copper'),top:M('lightning_rod')}),'flat'],
  ['雷晶の裂け地','deepslate','tuff',[],F('spike',{block:'hakkai:storm_crystal',alt:M('deepslate'),h:7}),'terraces'],
  ['灰の丘','gravel','tuff',['short_grass'],F('boulders',{block:M('tuff'),alt:M('andesite')}),'hills'],
  ['雷の峡谷','tuff','deepslate',[],F('lamp',{post:M('lightning_rod'),top:M('pearlescent_froglight')}),'canyons'],
  ['黒曜の台地','blackstone','obsidian',[],F('crystals',{block:M('obsidian'),alt:M('crying_obsidian')}),'plateau']],
 [['光茸の大洞','mycelium','moss_block',['brown_mushroom','red_mushroom'],F('mushroom',{stem:M('mushroom_stem'),cap:M('shroomlight'),cap2:M('brown_mushroom_block')}),'hills'],
  ['紫晶の谷','deepslate','amethyst_block',[],F('spike',{block:M('amethyst_block'),alt:M('calcite'),h:8}),'spikes'],
  ['黒岩の荒地','blackstone','basalt',[],F('columns',{block:M('basalt'),alt:M('blackstone')}),'mesas'],
  ['鍾乳の庭','dripstone_block','calcite',[],F('spike',{block:M('dripstone_block'),alt:M('calcite'),h:9}),'basin'],
  ['燐光の尾根','deepslate','sculk',[],F('lamp',{post:M('deepslate_tiles'),top:M('verdant_froglight')}),'ridges'],
  ['苔の穴蔵','moss_block','mossy_cobblestone',['moss_carpet','fern'],F('crystals',{block:M('amethyst_block'),alt:M('calcite')}),'potholes']],
 [['雲花の島野','grass_block','moss_block',['oxeye_daisy','azure_bluet','allium'],F('flowers'),'flat'],
  ['水晶の浮礁','calcite','quartz_block',[],F('spike',{block:'hakkai:sky_crystal',alt:M('calcite'),h:7}),'spikes'],
  ['白石の段島','quartz_block','calcite',[],F('pillars',{block:M('quartz_pillar'),alt:M('smooth_quartz')}),'terraces'],
  ['天樹の島','grass_block','podzol',['pink_petals'],F('tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),h:7}),'hills'],
  ['雲の尾根','calcite','quartz_block',['oxeye_daisy'],F('stones',{block:M('quartz_pillar'),alt:M('calcite')}),'ridges'],
  ['空花の台地','grass_block','moss_block',['allium','pink_petals'],F('flowers'),'plateau']],
 [['歯車の荒原','gravel','cut_copper',[],F('pylon',{block:M('copper_block'),top:M('lightning_rod')}),'mesas'],
  ['桜刻の丘','grass_block','moss_block',['pink_petals'],F('tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),h:8}),'hills'],
  ['紫晶時計の原','hakkai:clockstone','amethyst_block',[],F('spike',{block:M('amethyst_block'),alt:'hakkai:timeglass',h:7}),'terraces'],
  ['錆鉄の谷','oxidized_copper','tuff',[],F('pillars',{block:M('oxidized_cut_copper'),alt:M('weathered_copper')}),'basin'],
  ['刻の峡谷','hakkai:clockstone','tuff',[],F('ruin',{block:M('cut_copper'),alt:M('oxidized_cut_copper')}),'canyons'],
  ['真鍮の高台','gravel','hakkai:brasswork',[],F('lamp',{post:M('copper_block'),top:M('sea_lantern')}),'plateau']]
];
const id=s=>s.includes(':')?s:M(s);
export const GRAND_BIOMES=GRAND.map((row,r)=>row.map(([name,top,patch,accents,feature,relief],i)=>Object.freeze({
 id:`hakkai:seed_grand_${r}_${i}`,key:`seed_grand_realm_${r}_${i}`,name,top:id(top),patch:id(patch),
 accent:accents.length?id(accents[0]):id(patch),accents:Object.freeze(accents.map(id)),feature,relief,
 ore:([3,9,14,1,6,8,12,17][r]+i*3)%20,species:`wild_${r}_${(i+1)%3}`,rareSpecies:`foe_${r}_${(4+i*2)%12}`,rareChance:.25+i*.02,
 mode:'land',realm:r,terrainStyle:17+i,lore:'大地の地形帯。起伏も景物も、ここにしかない形をしている。'
})));
export const RELIEF_KINDS=Object.freeze(['flat','hills','mesas','spikes','terraces','dunes','basin','ridges','potholes','canyons','plateau']);
// v9.1.0 4つめの模様：大地の地形帯がない所に、界ごとに2つずつの「秘境の地形帯」（GRAND_BIOMES の 4・5 番）。
export const WILD_BIOME_COUNT=2;
export function wildBiomeAt(r,x,z,noise){
 const row=GRAND_BIOMES[r];if(!row||row.length<6)return undefined;
 const mask=noise(x+1471,z-887,280,r,1861);
 if(mask<=.2)return undefined;
 const i=noise(x-337,z+1201,190,r,1863)<0?4:5;
 const t=Math.max(0,Math.min(1,(mask-.2)/.22)),weight=t*t*(3-2*t);
 return {profile:row[i],weight,index:5+i,grand:true,wild:true};
}
// 3つめの模様。古い地形帯の上に重なり、そこにある間はこちらが勝つ。
export function grandBiomeAt(r,x,z,noise){
 const row=GRAND_BIOMES[r];if(!row)return undefined;
 const mask=noise(x-913,z+377,300,r,1801);
 if(mask<=.18)return undefined;
 const sel=noise(x+251,z-631,210,r,1803),i=sel<-.25?0:sel<0?1:sel<.25?2:3;
 const t=Math.max(0,Math.min(1,(mask-.18)/.22)),weight=t*t*(3-2*t);
 return {profile:row[i],weight,index:5+i,grand:true};
}
// 起伏：rawHeight の relief に足す量（weight は呼び出し側で掛ける）
export function grandRelief(kind,r,x,z,noise,relief){
 switch(kind){
  case 'hills':return noise(x,z,38,r,1811)*10+noise(x,z,17,r,1813)*3;
  case 'mesas':{const n=noise(x,z,64,r,1815);return n>.12?14+noise(x,z,23,r,1817)*2:n>.02?(n-.02)*140:0;}
  case 'spikes':{const n=1-Math.abs(noise(x,z,15,r,1819));return Math.pow(n,7)*20;}
  case 'terraces':return Math.floor(relief/4)*4-relief+noise(x,z,90,r,1821)*6;
  case 'dunes':{const a=noise(x,z,300,r,1823)*1.2;return Math.sin((x*Math.cos(a)+z*Math.sin(a))/8+noise(x,z,40,r,1825)*2)*5+3;}
  case 'basin':return -7+noise(x,z,30,r,1827)*2;
  // 尖った尾根が平行に走る
  case 'ridges':{const a=1-Math.abs(noise(x,z,48,r,1871));return Math.pow(a,4)*18-3;}
  // 小さなすり鉢がぽこぽこ並ぶ
  case 'potholes':{const n=noise(x,z,22,r,1873);return n<-.3?Math.max(-10,(n+.3)*36):noise(x,z,40,r,1875)*2;}
  // 曲がりくねった深い谷。谷の外は少し高い
  case 'canyons':{const g=Math.abs(noise(x,z,90,r,1877));if(g<.08){const t=(.08-g)/.08;return 4-22*t*t*(3-2*t);}return 4+noise(x,z,31,r,1879)*2;}
  // 崖で縁どられた高い平らな台地
  case 'plateau':{const n=noise(x,z,70,r,1881);return n>-.05?16+noise(x,z,25,r,1883)*1.5:n>-.12?(n+.12)/.07*16:0;}
  default:return -relief*.35;
 }
}
// 景物：中心から半径3以内の [dx,dy,dz,block]。dy>=1 は空気にだけ置く。rand(i) は 0..1。
// 'id!p' は枯れない葉（書き出し側で persistent にする）。
export function grandFeature(f,rand){
 const out=[],put=(dx,dy,dz,b)=>{if(Math.abs(dx)<=3&&Math.abs(dz)<=3&&dy>=1)out.push([dx,dy,dz,b]);};
 const leaf=b=>`${b}!p`;
 switch(f.kind){
  case 'boulders':{const rr=1.6+rand(1)*1.4;for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)for(let dy=1;dy<=3;dy++){const q=(dx*dx+dz*dz)/(rr*rr)+((dy-.5)*(dy-.5))/(rr*rr*.8);if(q<=1)put(dx,dy,dz,rand(dx*7+dz*3+dy)<.7?f.block:f.alt);}break;}
  case 'flowers':break;
  case 'arches':{for(const s of [-2,2])for(let dy=1;dy<=4;dy++)put(s,dy,0,dy===4?f.alt:f.block);for(let dx=-2;dx<=2;dx++)put(dx,5,0,f.alt);break;}
  case 'tree':case 'palm':{
   const h=(f.h??6)+Math.floor(rand(1)*3);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.log);
   const r=f.kind==='palm'?3:2;
   for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)for(let dy=h-1;dy<=h+1;dy++){if(dx===0&&dz===0&&dy<=h)continue;const q=Math.abs(dx)+Math.abs(dz)+(dy===h+1?1.5:0);if(f.kind==='palm'?(dy===h&&(dx===0||dz===0||Math.abs(dx)===Math.abs(dz))):q<=r+.5)put(dx,dy,dz,leaf(f.leaf));}
   if(f.snow)put(0,h+2,0,M('snow_layer'));
   break;
  }
  case 'mushroom':{const h=4+Math.floor(rand(1)*3);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.stem);for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){if(Math.abs(dx)===2&&Math.abs(dz)===2)continue;put(dx,h+1,dz,f.cap);}for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)put(dx,h+2,dz,(dx+dz)%2?f.cap2:f.cap);break;}
  case 'bamboo':for(let k=0;k<7;k++){const dx=Math.floor(rand(k)*7)-3,dz=Math.floor(rand(k+9)*7)-3,h=5+Math.floor(rand(k+20)*7);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,M('bamboo'));}break;
  case 'deadtree':{const h=4+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.log);const s=rand(2)<.5?1:-1;put(s,h-1,0,f.log);put(2*s,h,0,f.log);put(0,h-2,-s,f.log);put(0,h-1,-2*s,f.log);break;}
  case 'spike':{const h=(f.h??8)+Math.floor(rand(1)*5);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);if(f.block==='minecraft:amethyst_block')put(0,h+1,0,'minecraft:amethyst_cluster');for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const hh=Math.floor(h*(.35+rand(dx*3+dz+5)*.3));for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,dy%3===0?f.alt:f.block);}for(const [dx,dz] of [[1,1],[-1,-1]])put(dx,1,dz,f.alt);break;}
  case 'cactus':for(const [dx,dz] of [[-2,-2],[2,0],[0,2],[-2,2]])if(rand(dx+dz*5+3)<.7){const h=2+Math.floor(rand(dx*5+dz)*2);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,M('cactus'));}break;
  case 'ribs':{for(let dx=-3;dx<=3;dx++)put(dx,1,0,f.block);for(const dx of [-2,0,2])for(const s of [-1,1]){put(dx,1,s,f.block);put(dx,2,2*s,f.block);put(dx,3,2*s,f.block);put(dx,4,s,f.block);}break;}
  case 'columns':for(let k=0;k<5;k++){const dx=Math.floor(rand(k)*7)-3,dz=Math.floor(rand(k+9)*7)-3,h=3+Math.floor(rand(k+20)*7);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,dy===h?f.alt:f.block);}break;
  case 'pylon':{const h=6+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);put(0,h+1,0,f.top);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])put(dx,1,dz,f.block);break;}
  case 'stones':for(let k=0;k<3;k++){const dx=[-2,1,2][k],dz=[1,-2,2][k],h=2+Math.floor(rand(k)*3);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,f.block);put(dx,h+1,dz,f.alt);}break;
  case 'ruin':{for(let dx=-3;dx<=3;dx++){const h=1+Math.floor(rand(dx+4)*3);for(let dy=1;dy<=h;dy++)put(dx,dy,0,rand(dx*3+dy)<.6?f.block:f.alt);}for(let dz=-3;dz<0;dz++){const h=1+Math.floor(rand(dz+20)*2);for(let dy=1;dy<=h;dy++)put(-3,dy,dz,f.alt);}break;}
  case 'lamp':{const h=3+Math.floor(rand(1)*2);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.post);put(0,h+1,0,f.top);break;}
  case 'crystals':{const h=3+Math.floor(rand(1)*4);const capOf=()=>f.block==='minecraft:amethyst_block'?'minecraft:amethyst_cluster':f.alt;for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);put(0,h+1,0,capOf());for(const [dx,dz] of [[1,1],[-1,0],[1,-1],[0,2]]){if(rand(dx*5+dz+9)<.25)continue;const hh=1+Math.floor(h*rand(dx+dz*3+2)*.6);for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,f.block);put(dx,hh+1,dz,capOf());}break;}
  case 'pillars':for(let k=0;k<3;k++){const dx=[-2,1,2][k],dz=[-2,2,-1][k],h=2+Math.floor(rand(k)*5);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,f.block);put(dx,h+1,dz,f.alt);}break;
 }
 return out;
}

// ---------------------------------------------------------------------------
// v10.0.0 絶景の地形帯（全8界で100種）：大きな高低差の起伏（15型）と、大きめの景物（16型）。
// 世界を約 300 ブロックの「区画」に分け、区画ごとに1つの地形帯を選ぶ（境目 28 ブロックで
// 起伏がなめらかに 0 へ戻る）。古い地形帯の番号は変えずに末尾へ足す。
// life はその地形帯に湧く既存の生き物の型（biome_spawns.js が界の生き物から選ぶ）。
const V=(name,top,patch,accents,feature,relief,life)=>[name,top,patch,accents,feature,relief,life];
const VISTA=[
 [V('風穿ちの塔林','grass_block','stone',['short_grass','dandelion'],F('hoodoo',{block:M('stone'),alt:M('andesite'),cap:M('moss_block')}),'karst','bird hare'),
  V('千段の棚田原','grass_block','coarse_dirt',['short_grass','poppy'],F('giant_tree',{log:M('oak_log'),leaf:M('oak_leaves'),h:10}),'cliffs','deer fox'),
  V('大地の裂け谷','grass_block','gravel',['short_grass'],F('boulder_pile',{block:M('stone'),alt:M('cobblestone')}),'gorge','spider bug'),
  V('白嶺の連峰','grass_block','calcite',['azure_bluet'],F('obelisk',{block:M('calcite'),top:M('sea_lantern')}),'peaks','bird deer'),
  V('風神の丸丘','grass_block','moss_block',['azure_bluet','oxeye_daisy'],F('arch_big',{block:M('mossy_stone_bricks'),alt:M('stone_bricks')}),'domes','hare fox'),
  V('草海の大波','grass_block','moss_block',['short_grass','cornflower','dandelion'],F('flowers'),'waves','deer hare'),
  V('巨人の大階段','grass_block','mossy_stone_bricks',['short_grass'],F('ruin_tower',{block:M('stone_bricks'),alt:M('mossy_stone_bricks')}),'steps','brute'),
  V('星落ちの穴原','grass_block','coarse_dirt',['short_grass'],F('crystal_cluster',{block:M('calcite'),alt:M('amethyst_block')}),'craters','bug spider'),
  V('針の草原','grass_block','andesite',['short_grass','allium'],F('stalagmites',{block:M('andesite'),alt:M('stone')}),'needles','bird'),
  V('碧の大窪','moss_block','grass_block',['fern','lily_of_the_valley'],F('giant_tree',{log:M('birch_log'),leaf:M('birch_leaves'),h:11}),'bowl','fox deer'),
  V('風の天空台地','grass_block','podzol',['short_grass','red_tulip'],F('totem',{block:M('stripped_birch_log'),alt:M('hay_block'),top:M('lantern')}),'highland','bird hare'),
  V('斜め岩の段丘','grass_block','stone',['short_grass'],F('boulder_pile',{block:M('granite'),alt:M('polished_granite')}),'shelves','brute deer'),
  V('花吹雪の小山群','grass_block','moss_block',['pink_petals','poppy','allium','azure_bluet','white_tulip'],F('giant_tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),h:9}),'mounds','hare deer fox')],
 [V('霧の塔林','moss_block','mossy_cobblestone',['fern','moss_carpet'],F('giant_tree',{log:M('jungle_log'),leaf:M('jungle_leaves'),h:12}),'karst','spider bird'),
  V('苔滝の段崖','hakkai:mist_loam','moss_block',['fern'],F('shroom_tree',{stem:M('mushroom_stem'),cap:M('red_mushroom_block'),dots:M('shroomlight')}),'cliffs','bug fox'),
  V('深霧の大峡谷','podzol','moss_block',['fern'],F('lantern_tree',{log:M('dark_oak_log'),leaf:M('dark_oak_leaves'),fruit:M('shroomlight')}),'gorge','spider fox'),
  V('樹冠の峰々','podzol','coarse_dirt',['fern'],F('giant_tree',{log:M('spruce_log'),leaf:M('spruce_leaves'),h:13}),'peaks','bird'),
  V('胞子の丸山','mycelium','podzol',['brown_mushroom','red_mushroom'],F('shroom_tree',{stem:M('mushroom_stem'),cap:M('red_mushroom_block'),dots:M('brown_mushroom_block')}),'domes','bug'),
  V('根の大波','dirt_with_roots','podzol',['fern'],F('giant_tree',{log:M('dark_oak_log'),leaf:M('dark_oak_leaves'),h:10}),'waves','brute fox'),
  V('古森の大階段','moss_block','mossy_stone_bricks',['moss_carpet'],F('ruin_tower',{block:M('mossy_stone_bricks'),alt:M('mossy_cobblestone')}),'steps','brute spider'),
  V('沼穴の森','mud','moss_block',['fern'],F('lantern_tree',{log:M('mangrove_log'),leaf:M('mangrove_leaves'),fruit:M('ochre_froglight')}),'craters','bug bird'),
  V('苔針の林','moss_block','mossy_cobblestone',['moss_carpet'],F('stalagmites',{block:M('mossy_cobblestone'),alt:M('moss_block')}),'needles','spider'),
  V('霧溜まりの大窪','mud','moss_block',['brown_mushroom'],F('shroom_tree',{stem:M('mushroom_stem'),cap:M('brown_mushroom_block'),dots:M('shroomlight')}),'bowl','fox hare'),
  V('白苔の高地','pale_moss_block','moss_block',['pale_moss_carpet'],F('giant_tree',{log:M('pale_oak_log'),leaf:M('pale_oak_leaves'),h:10}),'highland','bird bug'),
  V('倒木の段丘','podzol','coarse_dirt',['fern','deadbush'],F('deadtree',{log:M('dark_oak_log')}),'shelves','brute hare'),
  V('茸塚の丘群','mycelium','moss_block',['brown_mushroom'],F('mushroom',{stem:M('mushroom_stem'),cap:M('red_mushroom_block'),cap2:M('brown_mushroom_block')}),'mounds','bug spider')],
 [V('砂岩の塔林','sand','sandstone',['deadbush'],F('hoodoo',{block:M('sandstone'),alt:M('red_sandstone'),cap:M('smooth_sandstone')}),'karst','bird spider'),
  V('赤い大断崖','red_sand','red_sandstone',['deadbush'],F('hoodoo',{block:M('red_sandstone'),alt:M('orange_terracotta'),cap:M('cut_red_sandstone')}),'cliffs','hare brute'),
  V('死の大峡谷','red_sandstone','orange_terracotta',['deadbush'],F('bone_spire',{block:M('bone_block')}),'gorge','spider bug'),
  V('砂の尖峰','sandstone','smooth_sandstone',['short_dry_grass'],F('obelisk',{block:M('chiseled_sandstone'),top:M('glowstone')}),'peaks','bird'),
  V('岩の丸屋根','smooth_sandstone','sand',['short_dry_grass'],F('arch_big',{block:M('sandstone'),alt:M('cut_sandstone')}),'domes','hare'),
  V('大砂海','sand','smooth_sandstone',['short_dry_grass'],F('cactus'),'waves','bug'),
  V('王墓の大階段','sandstone','cut_sandstone',['deadbush'],F('obelisk',{block:M('cut_sandstone'),top:M('chiseled_sandstone')}),'steps','brute'),
  V('灰の火山野','coarse_dirt','red_sand',['deadbush'],F('vent',{block:M('blackstone'),top:M('magma')}),'volcano','spider bug'),
  V('石針の砂漠','red_sand','red_sandstone',['deadbush'],F('stalagmites',{block:M('red_sandstone'),alt:M('smooth_red_sandstone')}),'needles','bird hare'),
  V('オアシスの大窪','grass_block','sand',['short_grass'],F('palm',{log:M('jungle_log'),leaf:M('jungle_leaves')}),'bowl','hare fox'),
  V('卓状の大台地','red_sand','hardened_clay',['deadbush'],F('hoodoo',{block:M('orange_terracotta'),alt:M('red_terracotta'),cap:M('white_terracotta')}),'highland','brute bird'),
  V('斜塔の砂丘','sand','sandstone',['short_dry_grass'],F('ruin_tower',{block:M('sandstone'),alt:M('cut_sandstone')}),'shelves','fox'),
  V('塩の小丘群','white_terracotta','calcite',[],F('crystal_cluster',{block:M('calcite'),alt:M('quartz_block')}),'mounds','bug hare')],
 [V('氷の塔林','snow','packed_ice',[],F('ice_spire',{block:M('packed_ice'),alt:M('blue_ice')}),'karst','bird fox'),
  V('氷瀑の段崖','packed_ice','snow',[],F('ice_spire',{block:M('blue_ice'),alt:M('packed_ice')}),'cliffs','fox'),
  V('凍てつく地溝','snow','ice',[],F('crystal_cluster',{block:M('blue_ice'),alt:'hakkai:frost_crystal'}),'rift','spider bug'),
  V('白銀の連峰','snow','packed_ice',['fern'],F('giant_tree',{log:M('spruce_log'),leaf:M('spruce_leaves'),h:12,snow:true}),'peaks','bird deer'),
  V('雪のドーム原','snow','packed_ice',[],F('boulder_pile',{block:M('packed_ice'),alt:M('snow')}),'domes','hare'),
  V('凍った大波','packed_ice','blue_ice',[],F('stalagmites',{block:M('ice'),alt:M('packed_ice')}),'waves','fox'),
  V('氷宮の大階段','packed_ice','snow',[],F('ruin_tower',{block:M('packed_ice'),alt:M('blue_ice')}),'steps','brute'),
  V('霜穴の原','snow','ice',[],F('crystal_cluster',{block:'hakkai:frost_crystal',alt:M('blue_ice')}),'craters','bug spider'),
  V('氷針の原','snow','packed_ice',[],F('ice_spire',{block:M('packed_ice'),alt:M('snow')}),'needles','bird'),
  V('凍湖の大窪','ice','snow',[],F('boulder_pile',{block:M('packed_ice'),alt:M('ice')}),'bowl','fox deer'),
  V('雪原の高地','snow','podzol',['fern'],F('giant_tree',{log:M('spruce_log'),leaf:M('spruce_leaves'),h:10,snow:true}),'highland','deer hare'),
  V('氷河の段丘','packed_ice','blue_ice',[],F('stones',{block:M('blue_ice'),alt:M('snow')}),'shelves','brute'),
  V('雪だまりの小丘','snow','packed_ice',['fern'],F('totem',{block:M('spruce_log'),alt:M('blue_ice'),top:M('soul_lantern')}),'mounds','hare fox')],
 [V('雷岩の塔林','tuff','andesite',[],F('obelisk',{block:M('deepslate_tiles'),top:M('lightning_rod')}),'karst','bird brute'),
  V('断雷の大崖','andesite','tuff',['short_grass'],F('pylon',{block:M('cut_copper'),top:M('lightning_rod')}),'cliffs','brute'),
  V('雷鳴の裂け谷','deepslate','tuff',[],F('crystal_cluster',{block:'hakkai:storm_crystal',alt:M('deepslate')}),'gorge','spider'),
  V('稲妻の尖峰','andesite','calcite',[],F('stalagmites',{block:M('andesite'),alt:M('tuff')}),'peaks','bird'),
  V('磁石の丸丘','tuff','tuff_bricks',[],F('boulder_pile',{block:M('tuff_bricks'),alt:M('polished_tuff')}),'domes','bug'),
  V('嵐の大波','hakkai:storm_grit','gravel',[],F('columns',{block:M('basalt'),alt:M('polished_basalt')}),'waves','fox'),
  V('雷帝の大階段','polished_tuff','tuff_bricks',[],F('obelisk',{block:M('polished_tuff'),top:M('lightning_rod')}),'steps','brute'),
  V('火雷の火山原','blackstone','basalt',[],F('vent',{block:M('basalt'),top:M('magma')}),'volcano','spider bug'),
  V('避雷針の林','tuff','exposed_copper',[],F('pylon',{block:M('copper_block'),top:M('lightning_rod')}),'needles','bird'),
  V('雷雲の大窪','deepslate','tuff',[],F('crystal_cluster',{block:'hakkai:storm_crystal',alt:M('amethyst_block')}),'bowl','fox'),
  V('銅の天空台地','tuff','exposed_copper',['short_grass'],F('gear_stack',{block:M('cut_copper'),alt:M('weathered_cut_copper')}),'highland','bird hare'),
  V('黒雷の段丘','blackstone','basalt',[],F('columns',{block:M('basalt'),alt:M('blackstone')}),'shelves','brute bug')],
 [V('鍾乳の塔林','dripstone_block','calcite',[],F('stalagmites',{block:M('dripstone_block'),alt:M('calcite')}),'karst','spider'),
  V('地底の大段崖','deepslate','cobbled_deepslate',[],F('lamp',{post:M('deepslate_tiles'),top:M('verdant_froglight')}),'cliffs','brute'),
  V('奈落の地溝','hakkai:abyssal_stone','deepslate',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('calcite')}),'rift','spider bug'),
  V('晶の尖峰','deepslate','calcite',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('budding_amethyst')}),'peaks','bird'),
  V('茸の大丸屋根','mycelium','moss_block',['brown_mushroom'],F('shroom_tree',{stem:M('mushroom_stem'),cap:M('shroomlight'),dots:M('red_mushroom_block')}),'domes','frog bug'),
  V('苔の大波','moss_block','hakkai:deep_loam',['moss_carpet'],F('lantern_tree',{log:M('oak_log'),leaf:M('azalea_leaves'),fruit:M('verdant_froglight')}),'waves','frog bug'),
  V('失われた都の階段','deepslate_bricks','deepslate_tiles',[],F('ruin_tower',{block:M('deepslate_bricks'),alt:M('cracked_stone_bricks')}),'steps','brute'),
  V('燐光の穴原','sculk','deepslate',[],F('lamp',{post:M('polished_deepslate'),top:M('ochre_froglight')}),'craters','spider'),
  V('黒曜の火山','blackstone','obsidian',[],F('stalagmites',{block:M('obsidian'),alt:M('crying_obsidian')}),'volcano','bug'),
  V('地底湖の大窪','clay','moss_block',[],F('stalagmites',{block:M('dripstone_block'),alt:M('calcite')}),'bowl','frog'),
  V('光苔の高地','moss_block','hakkai:glow_moss',['moss_carpet'],F('shroom_tree',{stem:M('mushroom_stem'),cap:M('brown_mushroom_block'),dots:M('shroomlight')}),'highland','bird bug'),
  V('結晶の段丘','calcite','amethyst_block',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('calcite')}),'shelves','spider bug')],
 [V('浮雲の塔林','hakkai:cloud_loam','hakkai:cloudstone',['oxeye_daisy'],F('cloud_puff',{block:M('white_wool')}),'karst','bird'),
  V('天の段崖','calcite','quartz_block',[],F('obelisk',{block:M('quartz_pillar'),top:M('sea_lantern')}),'cliffs','bird deer'),
  V('天空の裂け島','grass_block','calcite',['pink_petals'],F('giant_tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),h:9}),'rift','fox'),
  V('雲上の尖峰','quartz_block','calcite',[],F('crystal_cluster',{block:'hakkai:sky_crystal',alt:M('calcite')}),'peaks','bird'),
  V('綿雲の丸丘','hakkai:cloud_loam','white_concrete',['oxeye_daisy'],F('cloud_puff',{block:M('white_wool')}),'domes','hare'),
  V('風の大波島','grass_block','moss_block',['allium','azure_bluet'],F('flowers'),'waves','deer'),
  V('天宮の大階段','quartz_block','quartz_bricks',[],F('ruin_tower',{block:M('quartz_bricks'),alt:M('smooth_quartz')}),'steps','brute'),
  V('星の穴島','calcite','hakkai:aether_stone',[],F('crystal_cluster',{block:'hakkai:sky_crystal',alt:M('amethyst_block')}),'craters','spider'),
  V('天柱の林','calcite','quartz_block',[],F('obelisk',{block:M('quartz_pillar'),top:M('end_rod')}),'needles','bird'),
  V('雲溜まりの島','grass_block','hakkai:cloud_loam',['oxeye_daisy'],F('cloud_puff',{block:M('white_wool')}),'bowl','deer fox'),
  V('天花の高原島','grass_block','moss_block',['pink_petals','allium'],F('giant_tree',{log:M('oak_log'),leaf:M('azalea_leaves_flowered'),h:9}),'highland','hare bird'),
  V('傾いた浮島','hakkai:cloudstone','calcite',[],F('arch_big',{block:M('quartz_block'),alt:M('smooth_quartz')}),'shelves','bug')],
 [V('時計塔の林','hakkai:clockstone','tuff',[],F('gear_stack',{block:M('copper_block'),alt:M('oxidized_cut_copper')}),'karst','brute'),
  V('歯車の大段崖','gravel','cut_copper',[],F('gear_stack',{block:M('cut_copper'),alt:M('exposed_cut_copper')}),'cliffs','bug'),
  V('時の裂け谷','hakkai:epoch_soil','hakkai:clockstone',[],F('obelisk',{block:'hakkai:clockstone',top:'hakkai:timeglass'}),'gorge','spider'),
  V('錆の尖峰','oxidized_copper','tuff',[],F('pylon',{block:M('oxidized_cut_copper'),top:M('lightning_rod')}),'peaks','bird'),
  V('砂時計の丸丘','sand','hakkai:brasswork',[],F('totem',{block:'hakkai:brasswork',alt:'hakkai:timeglass',top:M('lantern')}),'domes','hare'),
  V('時の大波','grass_block','moss_block',['pink_petals'],F('giant_tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),h:10}),'waves','fox hare'),
  V('刻の大階段','polished_tuff','chiseled_tuff',[],F('ruin_tower',{block:M('tuff_bricks'),alt:M('chiseled_tuff')}),'steps','brute'),
  V('時の穴原','hakkai:clockstone','hakkai:timeglass',[],F('crystal_cluster',{block:M('amethyst_block'),alt:'hakkai:timeglass'}),'craters','spider bug'),
  V('秒針の林','gravel','copper_block',[],F('obelisk',{block:M('copper_block'),top:M('lightning_rod')}),'needles','bird'),
  V('止まった湖の大窪','grass_block','moss_block',['pink_petals'],F('lantern_tree',{log:M('cherry_log'),leaf:M('cherry_leaves'),fruit:M('pearlescent_froglight')}),'bowl','fox'),
  V('真鍮の天空台地','hakkai:brasswork','gravel',[],F('gear_stack',{block:'hakkai:brasswork',alt:M('copper_block')}),'highland','hare'),
  V('逆さ時の段丘','tuff','hakkai:clockstone',[],F('arch_big',{block:M('cut_copper'),alt:M('oxidized_cut_copper')}),'shelves','brute bug')]
];
// v11.0.0: 各界に1つずつ紫晶の地形帯（末尾に足すので、既存の地形帯の番号は変わらない）。
// 尖りの頂は amethyst_cluster（掘ると欠片4個）。地上に紫晶の原が広がり、歩くだけで採れる。
const AMETHYST_VISTA=[
 V('紫晶の風丘','grass_block','calcite',['pink_petals'],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'needles','bird hare'),
 V('紫晶の苔庭','moss_block','mossy_cobblestone',['moss_carpet'],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'craters','bug fox'),
 V('紫晶の砂丘','sand','sandstone',['deadbush'],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'mounds','bug spider'),
 V('紫晶の氷原','snow','packed_ice',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'rift','spider bug'),
 V('紫晶の雷峰','deepslate','tuff',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'needles','spider'),
 V('紫晶の大洞','hakkai:abyssal_stone','deepslate',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'craters','spider bug'),
 V('紫晶の浮礁','grass_block','calcite',['oxeye_daisy'],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'domes','bird bug'),
 V('紫晶の刻原','hakkai:clockstone','tuff',[],F('crystal_cluster',{block:M('amethyst_block'),alt:M('amethyst_cluster')}),'shelves','brute bug')
];
for(let r=0;r<AMETHYST_VISTA.length;r++)VISTA[r].push(AMETHYST_VISTA[r]);
// vNext 神話の地形帯 8 界分（法則・生命・遺跡の 3 方向を界ごとに混ぜる）。
// 既存の選び方は変えず、紫晶とは別の枠（1/本数）の区画だけこちらに差し替える。
const MYTH_VISTA=[
 V('逆さの泉高地','grass_block','packed_ice',[],F('inverted_falls',{top:M('sea_lantern')}),'needles','bird fox'),
 V('浮遊岩の原','grass_block','andesite',['short_grass'],F('float_rocks',{block:M('stone'),alt:M('andesite')}),'peaks','hare brute'),
 V('大花の森','grass_block','moss_block',['pink_petals','allium'],F('mega_flora',{stem:M('oak_log'),head:'minecraft:allium',core:'minecraft:oxeye_daisy'}),'mounds','fox deer'),
 V('水晶の樹林','moss_block','calcite',[],F('crystal_grove',{trunk:'minecraft:amethyst_block',core:'minecraft:amethyst_cluster',tip:'minecraft:budding_amethyst'}),'needles','bug fox'),
 V('機関の荒野','hakkai:abyssal_stone','deepslate',[],F('machine_ruin',{block:M('iron_block'),alt:M('oxidized_copper'),pipe:M('lightning_rod'),top:M('grindstone')}),'karst','brute spider'),
 V('時計の廃墟','hakkai:clockstone','tuff',[],F('clock_ruin',{wall:M('cut_copper'),block:M('chiseled_copper'),face:M('quartz_block'),hand:M('oxidized_copper'),tip:M('copper_block')}),'shelves','brute bug'),
 V('逆さの大氷瀑','snow','packed_ice',[],F('inverted_falls',{top:M('blue_ice')}),'peaks','bird'),
 V('星の浮遊岩','hakkai:clockstone','calcite',[],F('float_rocks',{block:M('quartz_block'),alt:M('hakkai:timeglass')}),'domes','bird bug')
];
for(let r=0;r<MYTH_VISTA.length;r++)VISTA[r].push(MYTH_VISTA[r]);
export const VISTA_RELIEF=Object.freeze(['karst','cliffs','gorge','peaks','volcano','domes','rift','waves','steps','craters','needles','bowl','highland','shelves','mounds']);
export const VISTA_BIOMES=VISTA.map((row,r)=>row.map(([name,top,patch,accents,feature,relief,life],i)=>Object.freeze({
 id:`hakkai:seed_vista_${r}_${i}`,key:`seed_vista_realm_${r}_${i}`,name,top:id(top),patch:id(patch),
 accent:accents.length?id(accents[0]):id(patch),accents:Object.freeze(accents.map(id)),feature,relief,life:Object.freeze(life.split(' ')),
 ore:([5,11,2,15,7,9,13,19][r]+i*3)%20,species:`wild_${r}_${i%3}`,rareSpecies:`foe_${r}_${(i*5+3)%12}`,rareChance:.3+(i%4)*.02,
 mode:'land',realm:r,terrainStyle:23,vista:true,lore:'絶景の地形帯。大きな高低差と、ここだけの景物と生き物がいる。'
})));
export const VISTA_CELL=300, VISTA_EDGE=28;
// 格子点の値（noise は格子点でハッシュそのものを返す）
const lat=(noise,gx,gz,r,salt)=>noise(gx*64,gz*64,64,r,salt)*.5+.5;
// 区画（ずらした格子点のボロノイ）：最寄りの点と、2番目との差（境目からの距離）
function vistaCell(noise,r,x,z){
 const gx=Math.floor(x/VISTA_CELL),gz=Math.floor(z/VISTA_CELL);let d1=Infinity,d2=Infinity,best;
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
  const cx=gx+a,cz=gz+b,px=(cx+.15+lat(noise,cx,cz,r,1901)*.7)*VISTA_CELL,pz=(cz+.15+lat(noise,cx,cz,r,1903)*.7)*VISTA_CELL;
  const d=Math.hypot(x-px,z-pz);if(d<d1){d2=d1;d1=d;best=[cx,cz];}else if(d<d2)d2=d;
 }
 return {gx:best[0],gz:best[1],edge:(d2-d1)/2};
}
// 5つめの模様。区画の 7 割が絶景の地形帯（残りは前からの地形帯のまま）
// 絶景の地形帯は、始まりの地（原点から VISTA_START_CLEAR 以内）と名所の近く（VISTA_PLACE_CLEAR 以内）には出さない。
// これまでの遺物の祭壇・名所・空の道の位置と地形を動かさないため（新しいワールドでも同じ）。
export const VISTA_START_CLEAR=1024,VISTA_PLACE_CLEAR=192;
export function vistaGuard(places=[]){
 const by=Array.from({length:8},(_,r)=>places.filter(p=>p.dim===r&&Number.isFinite(p.x)&&Number.isFinite(p.z)));
 return (r,x,z)=>Math.hypot(x,z)>=VISTA_START_CLEAR&&!(by[r]??[]).some(p=>Math.abs(p.x-x)<VISTA_PLACE_CLEAR&&Math.abs(p.z-z)<VISTA_PLACE_CLEAR&&Math.hypot(p.x-x,p.z-z)<VISTA_PLACE_CLEAR);
}
export function vistaBiomeAt(r,x,z,noise,open){
 const row=VISTA_BIOMES[r];if(!row)return undefined;
 if(open&&!open(r,x,z))return undefined;
 const c=vistaCell(noise,r,x,z);
 if(lat(noise,c.gx,c.gz,r,1905)>=.7)return undefined;
 // 紫晶はあとから足したので、既存の地形帯は古い本数で選んで 1 つも動かさない。
 // 同じ座標は今までどおりの地形帯のまま。別の枠（1/本数）の区画だけ紫晶に差し替える。
 const n=row.length-1;
 let i=Math.floor(lat(noise,c.gx,c.gz,r,1907)*n)%n;
 const myth=row.length>=15;
 if(lat(noise,c.gx,c.gz,r,1991)<1/row.length)i=n;
 else if(myth&&lat(noise,c.gx,c.gz,r,1993)<1/row.length)i=n;
 const t=Math.max(0,Math.min(1,c.edge/VISTA_EDGE)),weight=t*t*(3-2*t);
 if(weight<=0)return undefined;
 return {profile:row[i],weight,index:20+i,grand:true,vista:true};
}
const sm=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
// 近くの「点」（火山・丸丘・穴などの中心）。S の格子に1つずつ
function nearPoint(noise,r,x,z,S,salt){
 const gx=Math.floor(x/S),gz=Math.floor(z/S);let best=Infinity,k=0;
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
  const cx=gx+a,cz=gz+b,px=(cx+.2+lat(noise,cx,cz,r,salt)*.6)*S,pz=(cz+.2+lat(noise,cx,cz,r,salt+1)*.6)*S,d=Math.hypot(x-px,z-pz);
  if(d<best){best=d;k=lat(noise,cx,cz,r,salt+2);}
 }
 return {d:best,k};
}
// 絶景の起伏。値は relief に足す量（weight は呼び出し側）。地下の界と空の界は控えめ
export function vistaRelief(kind,r,x,z,noise){
 const amp=r===5?.55:r===6?.8:1;
 return amp*vistaShape(kind,r,x,z,noise);
}
function vistaShape(kind,r,x,z,noise){
 const a=noise(x,z,500,r,1911)*Math.PI,u=x*Math.cos(a)+z*Math.sin(a);
 switch(kind){
  // 平らな頭の岩の塔が林のように立つ（塔の間は低い谷）
  case 'karst':{const v=noise(x,z,30,r,1913)+noise(x,z,12,r,1915)*.35;return v>.28?32+noise(x,z,9,r,1917)*3:v>.16?(v-.16)/.12*32-4*(1-(v-.16)/.12):-4;}
  // 高さ 10 ずつの大きな段（段の縁は崖）
  case 'cliffs':{const q=(noise(x,z,170,r,1919)*.5+.5)*42/10,f=q-Math.floor(q);return Math.floor(q)*10+sm(.82,1,f)*10-12;}
  // 曲がりくねった深い大峡谷と、その両側の高い縁
  case 'gorge':{const g=Math.abs(noise(x,z,120,r,1921)+noise(x,z,37,r,1923)*.15);if(g<.11){const t=(.11-g)/.11;return 10-38*sm(0,1,t);}return 10+noise(x,z,41,r,1925)*4;}
  // 尖った山並み（稜線が重なる）
  case 'peaks':{const p=1-Math.abs(noise(x,z,95,r,1927)),q=1-Math.abs(noise(x,z,38,r,1929));return Math.pow(p,3)*36+Math.pow(q,4)*12-6;}
  // 火口のある円錐の山
  case 'volcano':{const {d,k}=nearPoint(noise,r,x,z,200,1931),R=55+k*20;if(d>=R)return 0;const h=38*(1-d/R);return d<9?h-(9-d)*2.4:h;}
  // まるい大岩山（インゼルベルク）
  case 'domes':{const {d,k}=nearPoint(noise,r,x,z,90,1935),R=26+k*18;return d<R?(18+k*16)*Math.sqrt(1-(d/R)*(d/R)):-2;}
  // まっすぐに伸びる地溝
  case 'rift':{const s=Math.abs(((u/140)%1+1)%1-.5)*140;return s<9?-26*sm(0,1,(9-s)/9):s<22?6*sm(0,1,(22-s)/13):noise(x,z,50,r,1937)*4;}
  // 片側が急な、凍った波のような大きなうねり
  case 'waves':{const s=((u/52+noise(x,z,70,r,1939)*.6)%1+1)%1;return (s<.8?s/.8:(1-s)/.2)*22-6;}
  // 巨人の階段：6 段ずつ上がって、崖で下りる
  case 'steps':{const s=((u/160)%1+1)%1;return Math.floor(s*6)*6+noise(x,z,40,r,1941)*1.5-10;}
  // 縁の盛り上がった穴がいくつも
  case 'craters':{const {d,k}=nearPoint(noise,r,x,z,75,1943),R=14+k*14;if(d<R)return -14*(1-(d/R)*(d/R));if(d<R+8)return 6*(1-Math.abs(d-R-2)/6);return noise(x,z,30,r,1947)*2;}
  // 細く高い岩の針の林
  case 'needles':{const n=1-Math.abs(noise(x,z,10,r,1949));return Math.pow(n,12)*40+noise(x,z,60,r,1951)*3;}
  // 崖に囲まれた、大きく沈んだ窪地
  case 'bowl':{const {d,k}=nearPoint(noise,r,x,z,230,1953),R=60+k*25;if(d<R-12)return -20+noise(x,z,25,r,1957)*2;if(d<R)return -20+26*sm(0,1,(d-R+12)/12);return 6*Math.max(0,1-(d-R)/20);}
  // 崖で縁どられた高い台地と、そこを刻む沢
  case 'highland':{const n=noise(x,z,130,r,1959);if(n<-.14)return 0;const top=n>-.06?28:(n+.14)/.08*28,g=Math.abs(noise(x,z,34,r,1961));return g<.05?top-14*sm(0,1,(.05-g)/.05):top;}
  // 傾いた大きな岩盤（片側はゆるい坂、反対側は崖）
  case 'shelves':{const s=((u/90)%1+1)%1;return s*26-8+noise(x,z,33,r,1963)*2;}
  // 小さな丘がたくさん
  case 'mounds':{const n=noise(x,z,17,r,1965);return Math.max(0,n)*15+noise(x,z,64,r,1967)*6;}
 }
 return 0;
}
// 大きめの景物：中心から半径4以内（チャンクの内側 4..11 に中心を置くので収まる）。高さは 16 まで。
export function vistaFeature(f,rand){
 const out=[],put=(dx,dy,dz,b)=>{if(Math.abs(dx)<=4&&Math.abs(dz)<=4&&dy>=1&&dy<=16)out.push([dx,dy,dz,b]);};
 const leaf=b=>`${b}!p`;
 switch(f.kind){
  case 'giant_tree':{
   const h=(f.h??10)+Math.floor(rand(1)*3);
   for(let dy=1;dy<=h;dy++)for(const [dx,dz] of [[0,0],[1,0],[0,1],[1,1]])put(dx,dy,dz,f.log);
   for(const [dx,dz] of [[-1,0],[2,1],[0,2],[1,-1]])put(dx,1,dz,f.log);
   for(let dy=h-3;dy<=h+2;dy++){const rr=dy>h?2.2:dy<h-1?3.6:4.2;for(let dx=-4;dx<=5;dx++)for(let dz=-4;dz<=5;dz++){const q=Math.hypot(dx-.5,dz-.5);if(q<=rr&&!(dy<=h&&dx>=0&&dx<=1&&dz>=0&&dz<=1)&&rand(dx*7+dz*13+dy)<.9)put(dx,dy,dz,leaf(f.leaf));}}
   if(f.snow)for(const [dx,dz] of [[0,0],[1,1],[-1,1]])put(dx,h+3,dz,M('snow_layer'));
   break;
  }
  case 'hoodoo':for(let k=0;k<3;k++){const dx=[-2,2,0][k],dz=[-1,1,3][k],h=5+Math.floor(rand(k)*7);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,dy%4===0?f.alt:f.block);for(const [a,b] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])put(dx+a,h+1,dz+b,f.cap);}break;
  case 'obelisk':{const h=9+Math.floor(rand(1)*5);for(let dy=1;dy<=h;dy++){const w=dy<=3?1:0;for(let dx=-w;dx<=w;dx++)for(let dz=-w;dz<=w;dz++)put(dx,dy,dz,f.block);}put(0,h+1,0,f.top);break;}
  case 'crystal_cluster':for(let k=0;k<6;k++){const dx=Math.floor(rand(k)*9)-4,dz=Math.floor(rand(k+11)*9)-4,h=3+Math.floor(rand(k+23)*9),sx=rand(k+31)<.5?1:-1;for(let dy=1;dy<=h;dy++){const ox=dy>h*.6?sx:0;put(dx+ox,dy,dz,dy===h?f.alt:f.block);}}break;
  case 'stalagmites':for(let k=0;k<7;k++){const dx=Math.floor(rand(k)*9)-4,dz=Math.floor(rand(k+11)*9)-4,h=3+Math.floor(rand(k+23)*10);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,dy>h-2?f.alt:f.block);if(h>6)for(const [a,b] of [[1,0],[0,1]])for(let dy=1;dy<=Math.floor(h/3);dy++)put(dx+a,dy,dz+b,f.block);}break;
  case 'arch_big':{for(const s of [-4,4])for(let dy=1;dy<=7;dy++){put(s,dy,0,f.block);put(s,dy,1,f.block);}for(let dx=-4;dx<=4;dx++){const top=8-Math.round(Math.abs(dx)/4);for(let dy=Math.max(1,top-1);dy<=8;dy++){put(dx,dy,0,rand(dx+dy)<.7?f.block:f.alt);put(dx,dy,1,f.alt);}}break;}
  case 'bone_spire':{const h=8+Math.floor(rand(1)*5);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);for(let dy=3;dy<h;dy+=2)for(const s of [-1,1]){put(s,dy,0,f.block);put(2*s,dy+1,0,f.block);put(3*s,dy+1,0,f.block);put(3*s,dy,0,f.block);}break;}
  case 'shroom_tree':{const h=7+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++){put(0,dy,0,f.stem);if(dy<3)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])put(a,dy,b,f.stem);}
   for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){const q=Math.hypot(dx,dz);if(q>4.4)continue;const y=h+1+(q<2?2:q<3.4?1:0);put(dx,y,dz,rand(dx*5+dz*3)<.15?f.dots:f.cap);if(q>3.6)put(dx,y-1,dz,f.cap);}break;}
  case 'vent':{for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){const q=Math.hypot(dx,dz);if(q<=2.4&&q>1.2)put(dx,1,dz,f.block);}const h=3+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])put(a,dy,b,f.block);put(0,1,0,f.top);break;}
  case 'totem':{const h=5+Math.floor(rand(1)*3);for(let dy=1;dy<=h;dy++)put(0,dy,0,dy%3===0?f.alt:f.block);put(-1,h-1,0,f.alt);put(1,h-1,0,f.alt);put(0,h+1,0,f.top);break;}
  case 'ice_spire':{const h=11+Math.floor(rand(1)*5);for(let dy=1;dy<=h;dy++){const rr=2.4*(1-dy/(h+1));for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.hypot(dx,dz)<=rr+.3)put(dx,dy,dz,dy>h*.6||rand(dx+dz*3+dy)<.3?f.alt:f.block);}break;}
  case 'gear_stack':{for(const [y,R] of [[4,3],[9,2]])for(let dx=-R;dx<=R;dx++)for(let dyy=-R;dyy<=R;dyy++){const q=Math.hypot(dx,dyy);if(q<=R+.5&&(q>=R-.5||q<1))put(dx,y+dyy,0,(Math.round(Math.atan2(dyy,dx)*4)&1)?f.alt:f.block);}for(let dy=1;dy<=12;dy++)put(0,dy,1,f.block);break;}
  case 'cloud_puff':{const cy=7+Math.floor(rand(1)*4);for(let dx=-4;dx<=4;dx++)for(let dz=-3;dz<=3;dz++)for(let dy=-2;dy<=2;dy++){const q=(dx*dx)/16+(dz*dz)/9+(dy*dy)/4;if(q<=1&&rand(dx*3+dz*5+dy*7)<.85)put(dx,cy+dy,dz,f.block);}break;}
  case 'ruin_tower':{const h=6+Math.floor(rand(1)*6);for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){const q=Math.hypot(dx,dz);if(q>3.4||q<2.4)continue;const hh=Math.floor(h*(.4+rand(dx*7+dz)*.6));for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,rand(dx+dz*9+dy)<.65?f.block:f.alt);}break;}
  case 'boulder_pile':for(let k=0;k<3;k++){const ox=[-2,2,0][k],oz=[1,-1,-3][k],rr=1.4+rand(k)*1.4;for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)for(let dy=1;dy<=4;dy++){const q=((dx)*(dx)+(dz)*(dz))/(rr*rr)+((dy-.5)*(dy-.5))/(rr*rr*.9);if(q<=1)put(ox+dx,dy,oz+dz,rand(dx*7+dz*3+dy+k)<.7?f.block:f.alt);}}break;
  case 'lantern_tree':{const h=6+Math.floor(rand(1)*3);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.log);for(const s of [-1,1]){put(s,h-2,0,f.log);put(2*s,h-1,0,f.log);put(0,h-3,s,f.log);put(0,h-2,2*s,f.log);}
   for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)for(let dy=h-1;dy<=h+1;dy++){const q=Math.hypot(dx,dz)+(dy===h+1?1.2:0);if(q<=3.2&&!(dx===0&&dz===0&&dy<=h))put(dx,dy,dz,leaf(f.leaf));}
   for(const [dx,dz] of [[-3,0],[3,1],[0,3],[1,-3]])put(dx,h-2,dz,f.fruit);break;}
  // ---- vNext 神話の景物（別世界観の地形帯） ----
  case 'inverted_falls':{ // 逆さの滝: 地面の泉から空へ流れ、浮いた池になって返る
   const h=10+Math.floor(rand(1)*5);
   for(let dy=1;dy<=h;dy++)put(0,dy,0,'minecraft:blue_ice');
   put(0,h+1,0,'minecraft:water');put(1,h+1,0,'minecraft:water');put(-1,h+1,0,'minecraft:water');put(0,h+1,1,'minecraft:water');put(0,h+1,-1,'minecraft:water');
   put(0,h+2,0,f.top);put(0,1,0,'minecraft:packed_ice');put(0,2,0,'minecraft:packed_ice');
   for(let k=0;k<3;k++){const dx=Math.floor(rand(k)*7)-3,dz=Math.floor(rand(k+9)*7)-3,hh=3+Math.floor(rand(k+21)*4);for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,rand(k+dy)<.7?'minecraft:packed_ice':'minecraft:blue_ice');}break;}
  case 'float_rocks':{ // 浮遊岩: 重力の緩む高地（岩が空中に浮く）
   for(let k=0;k<4;k++){const dx=Math.floor(rand(k)*9)-4,dz=Math.floor(rand(k+13)*9)-4,cy=6+Math.floor(rand(k+29)*8),r=1+Math.floor(rand(k+31)*2);
    for(let ox=-r;ox<=r;ox++)for(let oz=-r;oz<=r;oz++)for(let oy=-1;oy<=1;oy++)if(Math.hypot(ox,oz,oy*.8)<=r+.3)put(dx+ox,cy+oy,dz+oz,rand(ox+oz*3+oy*5+k)<.75?f.block:f.alt);
    if(rand(k+41)<.6)put(dx,cy+2,dz,'minecraft:moss_carpet');}break;}
  case 'mega_flora':{ // 巨大植物: 花の大木
   const h=9+Math.floor(rand(1)*4);
   for(let dy=1;dy<=h;dy++){put(0,dy,0,f.stem);put(1,dy,0,f.stem);put(0,dy,1,f.stem);put(1,dy,1,f.stem);}
   for(const [dx,dz] of [[-1,0],[2,1],[0,2],[1,-1]])put(dx,1,dz,f.stem);
   for(let dx=-3;dx<=4;dx++)for(let dz=-3;dz<=4;dz++){const q=Math.hypot(dx-.5,dz-.5);if(q<=3.6&&rand(dx*5+dz*11)<.85)put(dx,h+1,dz,f.head);}
   for(const [dx,dz] of [[0,0],[1,1],[-1,1]])put(dx,h+2,dz,f.core);
   for(const [dx,dz] of [[-3,3],[4,-2],[2,4]])put(dx,Math.max(2,h-2),dz,'minecraft:pink_petals');break;}
  case 'crystal_grove':{ // 水晶の森: ガラスの幹と尖った枝の木
   for(let k=0;k<5;k++){const dx=Math.floor(rand(k)*9)-4,dz=Math.floor(rand(k+17)*9)-4,h=5+Math.floor(rand(k+23)*6);
    for(let dy=1;dy<=h;dy++)put(dx,dy,dz,rand(k+dy)<.8?f.trunk:f.core);
    for(const [ox,oz] of [[1,0],[-1,0],[0,1],[0,-1]])put(dx+ox,h,dz+oz,f.core);
    put(dx,h+1,dz,f.tip);}break;}
  case 'machine_ruin':{ // 巨大機関: 軸・歯車・配管の遺跡（動いていたものの骨）
   const L=12;
   for(let dx=-L/2;dx<=L/2;dx++)put(dx,1,0,rand(dx+31)<.85?f.block:f.alt); // 基礎のレール
   for(let dy=2;dy<=5;dy++)put(0,dy,0,f.block); // 中央の軸
   for(let dx=-4;dx<=4;dx++)for(let dy=5;dy<=9;dy++){const q=Math.hypot(dx,dy-7);if(q<=4&&(q>=3.4||q<1))put(dx,dy,0,(Math.round(Math.atan2(dy-7,dx)*4)&1)?f.alt:f.block);} // 歯車
   for(const dz of [-2,2])for(let dx=2;dx<=6;dx++)put(dx,2,dz,f.pipe); // 配管
   put(-4,2,0,f.top);put(4,2,0,f.top);break;}
  case 'clock_ruin':{ // 時計仕掛けの廃墟: 止まった針と文字盤の塔
   const h=11+Math.floor(rand(1)*4);
   for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(let dy=1;dy<=h;dy++){const edge=Math.abs(dx)===2||Math.abs(dz)===2;if(edge||dy===h||dy%4===0)put(dx,dy,dz,dy===h?f.block:f.wall);}
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)put(dx,h-2,dz,f.face); // 文字盤
   put(0,h-1,1,f.hand);put(0,h-2,2,f.hand); // 止まった長針
   put(1,h-1,0,f.hand);put(2,h-2,0,f.hand); // 止まった短針
   put(0,h+1,0,f.tip);break;}
  default:return grandFeature(f,rand);
 }
 return out;
}
