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
  case 'spike':{const h=(f.h??8)+Math.floor(rand(1)*5);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const hh=Math.floor(h*(.35+rand(dx*3+dz+5)*.3));for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,dy%3===0?f.alt:f.block);}for(const [dx,dz] of [[1,1],[-1,-1]])put(dx,1,dz,f.alt);break;}
  case 'cactus':for(const [dx,dz] of [[-2,-2],[2,0],[0,2],[-2,2]])if(rand(dx+dz*5+3)<.7){const h=2+Math.floor(rand(dx*5+dz)*2);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,M('cactus'));}break;
  case 'ribs':{for(let dx=-3;dx<=3;dx++)put(dx,1,0,f.block);for(const dx of [-2,0,2])for(const s of [-1,1]){put(dx,1,s,f.block);put(dx,2,2*s,f.block);put(dx,3,2*s,f.block);put(dx,4,s,f.block);}break;}
  case 'columns':for(let k=0;k<5;k++){const dx=Math.floor(rand(k)*7)-3,dz=Math.floor(rand(k+9)*7)-3,h=3+Math.floor(rand(k+20)*7);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,dy===h?f.alt:f.block);}break;
  case 'pylon':{const h=6+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);put(0,h+1,0,f.top);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])put(dx,1,dz,f.block);break;}
  case 'stones':for(let k=0;k<3;k++){const dx=[-2,1,2][k],dz=[1,-2,2][k],h=2+Math.floor(rand(k)*3);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,f.block);put(dx,h+1,dz,f.alt);}break;
  case 'ruin':{for(let dx=-3;dx<=3;dx++){const h=1+Math.floor(rand(dx+4)*3);for(let dy=1;dy<=h;dy++)put(dx,dy,0,rand(dx*3+dy)<.6?f.block:f.alt);}for(let dz=-3;dz<0;dz++){const h=1+Math.floor(rand(dz+20)*2);for(let dy=1;dy<=h;dy++)put(-3,dy,dz,f.alt);}break;}
  case 'lamp':{const h=3+Math.floor(rand(1)*2);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.post);put(0,h+1,0,f.top);break;}
  case 'crystals':{const h=3+Math.floor(rand(1)*4);for(let dy=1;dy<=h;dy++)put(0,dy,0,f.block);put(0,h+1,0,f.alt);for(const [dx,dz] of [[1,1],[-1,0],[1,-1],[0,2]]){if(rand(dx*5+dz+9)<.25)continue;const hh=1+Math.floor(h*rand(dx+dz*3+2)*.6);for(let dy=1;dy<=hh;dy++)put(dx,dy,dz,f.block);put(dx,hh+1,dz,f.alt);}break;}
  case 'pillars':for(let k=0;k<3;k++){const dx=[-2,1,2][k],dz=[-2,2,-1][k],h=2+Math.floor(rand(k)*5);for(let dy=1;dy<=h;dy++)put(dx,dy,dz,f.block);put(dx,h+1,dz,f.alt);}break;
 }
 return out;
}
