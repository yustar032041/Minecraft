import { BlockVolume, BlockPermutation, ItemStack, LiquidType } from '@minecraft/server';
import { darkDungeonColumn, darkEntranceColumn, DARK_DUNGEON_FLOOR } from './dark_dungeon_plan.js';
import { claimedRepeatPlan, factoryVariant } from './seeded_repeat_sites.js';
import { oreColumn } from './ore_distribution.js';
import { deepColumn, oreVeins, oresOutside, DEEP_FLOOR } from './deep_underground.js';
import { guardedDimension } from './guarded_dimension.js';
import { placeMoonShrine } from './moon_shrine.js';
import { nearestQueuedDistance } from './terrain_queue.js';
import { isNaturalSite, inSite, siteIntersects, siteBounds, blendSiteHeight, FRONTIER_SITES, SKY_FRONTIER_SITES } from './natural_sites.js';
import { createLandscapeField } from './landscape_regions.js';
import { valleyProfile } from './terrain_valleys.js';
import { extraBiomeAt, newerBiomeAt, grandBiomeAt, wildBiomeAt, grandRelief, grandFeature, vistaBiomeAt, vistaRelief, vistaFeature, vistaGuard } from './extra_biomes.js';
import { streamPlan } from './terrain_streams.js';
import { realmPanorama, realmSurface, spectaclePlan, grandStructureTile, cavernHangingPlan, originFacilityPlan, wonderPlan } from './realm_spectacles.js';
import { createWorldShape } from './realm_world_shape.js';
import { WATER_LEVEL, FROZEN_REALM, FROZEN_TOP, waterPass } from './realm_hydrology.js';
import { rollLoot, barrelSlots, wildBarrelGrade } from './realm_loot.js';
import { ROAD_TOP, ROAD_DECK, ROAD_POST, ROAD_LIGHT } from './realm_roads.js';
import { LAYER_LIGHT } from './realm_layers.js';
import { caveInterval, solidIntervals, treeCandidates, scenicPlan, mysteryPlan, realmRelief, skyRoute, skySiteRoute, pondPlan, moonGroveAt, bambooCandidates } from './terrain_features.js';

// 8界の現在地を中心に、4チャンク先までの見える範囲を先行生成する。
// 16x16チャンク単位で処理し、既存ブロックのあるチャンクは丸ごと保護する。
const CHUNK=16, VIEW=8, MIN_Y=40, MAX_Y=152;
// v7.2.5: the queue looks ahead of a moving player (up to LOOK_AHEAD chunks)
// so the ground in front is built first, and is rescanned twice a second.
// v11.0.0: wider view (128 blocks), a longer look-ahead and more frequent
// scans so far ground appears sooner; the boost budget in main.js doubled.
const LOOK_AHEAD=4, SCAN_TICKS=6;
const skyColours=['#83B7F0','#9BB7A7','#D9A36B','#B9DFF4','#7F8AA6','#52636C','#BDAAF5','#9B8AC5'];
const DEEP_SITES=[[[544,-160],[704,0],[864,160]],[[544,160],[704,-32],[864,-160]],[[544,-160],[704,64],[864,160]],[[544,160],[704,-64],[864,-160]],[[544,-160],[704,0],[864,160]],[[544,160],[704,-32],[864,-160]],[[544,-160],[704,64],[864,160]],[[544,160],[704,-64],[864,-160]]];

export function setupSeededWorlds(ctx){
 const {ns,world,system,num,property,report,places=[],biomes={},families={},buildSite,buildRepeatSite,onShrineChief,jobBoostMs=0}=ctx;
 const naturalSites=Array.from({length:8},(_,r)=>places.filter(s=>s.dim===r&&isNaturalSite(s)));
 // vNext 三層の特別な鉱脈の台帳（content.js の定期復活が読む）: 芽生えたアメジスト・
 // 吊るした苔の先端・起源の心臓など「くり返し収穫できる心臓」を記録する。
 const regenKey=ns+'strata_regen_v1';
 const regenList=()=>{try{const v=JSON.parse(String(world.getDynamicProperty(regenKey)??'[]'));return Array.isArray(v)?v:[];}catch{return[];}};
 const recordRegen=(d,x,y,z,b,layer)=>{
  try{
   const list=regenList(),k=`${x},${y},${z}`;
   if(list.some(e=>e.k===k))return;
   list.push({k,dim:d?.id??'',x,y,z,b,layer,at:0});
   if(list.length>400)list.splice(0,list.length-400);
   world.setDynamicProperty(regenKey,JSON.stringify(list));
  }catch{/* 台帳は最善努力 */}
 };
 const repeats=new Map();
 const repeatAt=(r,x,z)=>{
  if(!buildRepeatSite)return undefined;
  const gx=Math.floor(x/256),gz=Math.floor(z/256),k=`${r}:${gx}:${gz}`;
  if(!repeats.has(k)){if(repeats.size>=2048)repeats.clear();repeats.set(k,claimedRepeatPlan(places,r,gx,gz,hash,key=>num(world,key)>0));}
  return repeats.get(k);
 };
 const siteAt=(r,x,z)=>naturalSites[r].find(s=>inSite(s,x,z))??(()=>{const q=repeatAt(r,x,z);return q&&num(world,q.repeatKey)===1&&inSite(q,x,z)?q:undefined;})();
 let seedText='0';
 try{seedText=String(world.seed??'0');}catch{}
 let seedHash=2166136261;
 for(let i=0;i<seedText.length;i++)seedHash=Math.imul(seedHash^seedText.charCodeAt(i),16777619)>>>0;
 const queued=new Set(), queue=[], retryAt=new Map(), nextScan=new Map(), siteRetry=new Map(), sitePending=new Set();
 let running=false,current=null,lastBoost=0;
 const realmId=p=>{
  const prefix=ns+'realm_';
  if(!p.dimension.id.startsWith(prefix))return -1;
  const v=Number(p.dimension.id.slice(prefix.length));
  return Number.isInteger(v)&&v>=0&&v<8?v:-1;
 };
 const propKey=(r,cx,cz)=>`seed_land_${r}_${cx}_${cz}_v1`;
 const skipKey=(r,cx,cz)=>`seed_land_${r}_${cx}_${cz}_skip_v2`;
 const deepKey=(r,cx,cz)=>`seed_deep_${r}_${cx}_${cz}_v1`;
 const monKey=(r,cx,cz)=>`seed_mon_${r}_${cx}_${cz}_v1`;
 const monTouches=(r,cx,cz)=>{try{return shapeWorld.monuments.touches(r,cx*CHUNK,cz*CHUNK,cx*CHUNK+CHUNK-1,cz*CHUNK+CHUNK-1);}catch{return false;}};
 const decorKey=(r,cx,cz)=>`seed_decor_wait_${r}_${cx}_${cz}_v1`;
 const waterKey=(r,cx,cz)=>`seed_water_wait_${r}_${cx}_${cz}_v1`;
 function hash(x,z,r,salt=0){
  let h=(seedHash ^ Math.imul((x|0),0x9e3779b1) ^ Math.imul((z|0),0x85ebca6b) ^ Math.imul(r+1,0xc2b2ae35) ^ salt)>>>0;
  h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;
  h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;
  h=(h^(h>>>16))>>>0;
  return h/4294967295;
 }
 function smooth(t){return t*t*(3-2*t);}
 function lerp(a,b,t){return a+(b-a)*t;}
 function noise(x,z,scale,r,salt){
  const fx=x/scale,fz=z/scale,x0=Math.floor(fx),z0=Math.floor(fz),tx=smooth(fx-x0),tz=smooth(fz-z0);
  const a=hash(x0,z0,r,salt)*2-1,b=hash(x0+1,z0,r,salt)*2-1;
  const c=hash(x0,z0+1,r,salt)*2-1,d=hash(x0+1,z0+1,r,salt)*2-1;
  return lerp(lerp(a,b,tx),lerp(c,d,tx),tz);
 }
 const landscape=createLandscapeField(hash,noise);
 // Built natural sites level the ground (blendSiteHeight) inside the shape
 // pipeline, so roads and water meet them; the sky realm blends in heightFor.
 // v9.0.0 大地形・大建造物は「まだ1チャンクも作られていない土地」にだけ置く。最初に
 // 調べた答えをワールドに記録し、建てている途中でも答えが変わらないようにする。
 const freshLand=(r,x0,z0,x1,z1,id)=>{
  const k=`seed_v9site_${id}`,known=num(world,k,-1);
  if(known===1)return true;if(known===0)return false;
  let ok=true;
  for(let cx=Math.floor(x0/CHUNK);cx<=Math.floor(x1/CHUNK)&&ok;cx++)for(let cz=Math.floor(z0/CHUNK);cz<=Math.floor(z1/CHUNK);cz++)if(num(world,propKey(r,cx,cz))){ok=false;break;}
  property(world,k,ok?1:0);return ok;
 };
 const shapeWorld=createWorldShape({noise,hash,places,site:(r,x,z,h)=>blendSiteHeight(h,x,z,naturalSites[r]),raw:(r,x,z)=>rawHeight(r,x,z),fresh:freshLand});
 // 生垣・巨樹の葉は枯れないように（'id!p' は persistent の葉）
 const perms=new Map();
 const blockOf=t=>{
  if(!t.endsWith('!p'))return t;
  if(!perms.has(t)){let v=t.slice(0,-2);try{v=BlockPermutation.resolve(v,{persistent_bit:true,update_bit:false});}catch{}perms.set(t,v);}
  return perms.get(t);
 };
 // Seeded barrel goods (realm_loot.js): each barrel rolls its own.
 function fillBarrel(d,at,realm,grade,label){
  try{
   const c=d.getBlock(at)?.getComponent('minecraft:inventory')?.container;if(!c)return;
   const rand=i=>hash(at.x+i*131,at.z-i*71,realm,9731+at.y);
   for(const [slot,id,n] of barrelSlots(rollLoot(realm,grade,rand),rand))c.setItem(slot,new ItemStack(id,n));
  }catch(err){report(label,err);}
 }
 const TOPS=[
  ['minecraft:grass_block','minecraft:podzol','minecraft:grass_block','minecraft:moss_block','minecraft:gravel','minecraft:tuff','hakkai:windworn_sandstone','minecraft:calcite','hakkai:glow_moss','minecraft:coarse_dirt','minecraft:clay','hakkai:ruin_windstone'],
  ['minecraft:moss_block','minecraft:podzol','hakkai:canopy_0','minecraft:dirt_with_roots','minecraft:mud','minecraft:gravel','minecraft:coarse_dirt','hakkai:glow_moss','minecraft:mycelium','minecraft:clay','minecraft:podzol','hakkai:ruin_mossstone'],
  ['minecraft:sand','minecraft:red_sand','minecraft:sandstone','hakkai:red_dune_stone','minecraft:gravel','minecraft:tuff','hakkai:windworn_sandstone','minecraft:calcite','minecraft:sand','minecraft:clay','minecraft:hardened_clay','hakkai:ruin_sandstone'],
  ['minecraft:snow','minecraft:packed_ice','hakkai:mirror_ice','hakkai:frost_stone','minecraft:gravel','minecraft:snow','minecraft:ice','hakkai:frost_crystal','minecraft:calcite','minecraft:packed_ice','minecraft:blue_ice','hakkai:ruin_iceglass'],
  ['minecraft:andesite','minecraft:tuff','hakkai:copper_slate','minecraft:gravel','minecraft:stone','minecraft:tuff','hakkai:thunderstone','hakkai:storm_crystal','minecraft:deepslate','minecraft:exposed_copper','hakkai:copper_slate','hakkai:ruin_thunderstone'],
  ['minecraft:moss_block','hakkai:glow_moss','hakkai:abyssal_stone','minecraft:clay','minecraft:gravel','minecraft:deepslate','hakkai:moonstone','hakkai:frost_crystal','hakkai:moonstone','minecraft:deepslate','minecraft:obsidian','hakkai:ruin_moonstone'],
  ['minecraft:grass_block','minecraft:calcite','hakkai:cloudstone','minecraft:snow','minecraft:gravel','minecraft:tuff','hakkai:aether_stone','hakkai:sky_crystal','hakkai:glow_moss','minecraft:quartz_block','minecraft:stone','hakkai:ruin_cloudstone'],
  ['minecraft:cut_copper','hakkai:clockstone','hakkai:brasswork','minecraft:gravel','minecraft:andesite','minecraft:tuff','hakkai:timeglass','minecraft:copper_block','minecraft:deepslate','minecraft:oxidized_copper','minecraft:amethyst_block','hakkai:ruin_clockstone']
 ];
 const SUBS=['minecraft:dirt','minecraft:dirt_with_roots','minecraft:sandstone','minecraft:packed_ice','minecraft:stone','minecraft:deepslate','hakkai:cloudstone','minecraft:andesite'];
 const ROCKS=['minecraft:stone','minecraft:stone','minecraft:sandstone','minecraft:stone','minecraft:deepslate','minecraft:deepslate','hakkai:cloudstone','minecraft:deepslate'];
 function biomeIndexAt(r,x,z){
  const wx=noise(x+29*r,z-17*r,224,r,301)*128,wz=noise(x-13*r,z+37*r,224,r,307)*128;
  const macro=noise(x+wx,z+wz,286,r,313)*.68+noise(x-53*r,z+41*r,118,r,317)*.32;
  return Math.max(0,Math.min(11,Math.floor((macro+1)*6)));
 }
 function biomeAt(r,l){
  if(!Number.isInteger(r)||r<0||r>7||!l)return undefined;
  const x=Math.floor(l.x),z=Math.floor(l.z);
  if(x>=23&&x<=73&&z>=-22&&z<=22)return undefined;
  for(const site of places){
   if(site.dim!==r)continue;
   const half=(Number(site.size)||45)/2+5;
   if(Math.abs(site.x-x)<=half&&Math.abs(site.z-z)<=half)return undefined;
  }
  const cx=Math.floor(x/CHUNK),cz=Math.floor(z/CHUNK);
  const extra=num(world,propKey(r,cx,cz))&&num(world,`seed_extra_${r}_${cx}_${cz}_v1`)?newBiomeAt(r,x,z,num(world,`seed_extra_${r}_${cx}_${cz}_v5`)?5:num(world,`seed_extra_${r}_${cx}_${cz}_v4`)?4:num(world,`seed_extra_${r}_${cx}_${cz}_v3`)?3:num(world,`seed_extra_${r}_${cx}_${cz}_v2`)?2:1):undefined;
  const id=extra?.profile.id??`hakkai:seed_${r}_${String(biomeIndexAt(r,x,z)).padStart(2,'0')}`,key=biomes[id],profile=families[key];
  return key&&profile?{id,key,profile}:undefined;
 }
 // v10.0.0 絶景の地形帯は「更新の時点で1チャンクも作られていなかった区域」（256 ブロック四方）
 // にだけ現れる。区域の答えは最初に調べたときワールドに記録する。古い区域の隣では、
 // 境目から 48 ブロックかけて起伏をなじませ、作り済みの地形と段差ができないようにする。
 const VISTA_REGION=256,vistaRegions=new Map(),vistaOpen=vistaGuard(places);
 function vistaRegionFresh(r,gx,gz){
  const k=`seed_v10region_${r}_${gx}_${gz}`;
  if(vistaRegions.has(k))return vistaRegions.get(k);
  let v=num(world,k,-1);
  if(v!==0&&v!==1){
   v=1;const n=VISTA_REGION/CHUNK;
   for(let cx=gx*n;cx<(gx+1)*n&&v;cx++)for(let cz=gz*n;cz<(gz+1)*n;cz++)if(num(world,propKey(r,cx,cz))){v=0;break;}
   property(world,k,v);
  }
  if(vistaRegions.size>8192)vistaRegions.clear();
  vistaRegions.set(k,v===1);return v===1;
 }
 function vistaFade(r,x,z){
  const gx=Math.floor(x/VISTA_REGION),gz=Math.floor(z/VISTA_REGION);
  if(!vistaRegionFresh(r,gx,gz))return 0;
  let f=1;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   if((a||b)&&!vistaRegionFresh(r,gx+a,gz+b)){
    const x0=(gx+a)*VISTA_REGION,z0=(gz+b)*VISTA_REGION,dx=Math.max(x0-x,0,x-(x0+VISTA_REGION-1)),dz=Math.max(z0-z,0,z-(z0+VISTA_REGION-1));
    const t=Math.max(0,Math.min(1,(Math.hypot(dx,dz)-4)/44));f=Math.min(f,t*t*(3-2*t));
   }
  }
  return f;
 }
 function newBiomeAt(r,x,z,level=5){
  // Preserve the established moon-bamboo grove and its recognition semantics.
  if(r===7&&moonGroveAt(x,z,noise))return undefined;
  // v10.0.0 絶景の地形帯（5つめの模様）：新しい区域では何よりも優先する
  if(level>=5){const v=vistaBiomeAt(r,x,z,noise,vistaOpen);if(v){const f=vistaFade(r,x,z);if(f>0)return f<1?{...v,weight:v.weight*f}:v;}}
  // v9.0.0 大地の地形帯（3つめの模様）が、古い地形帯より優先する
  if(level>=3){const g=grandBiomeAt(r,x,z,noise);if(g)return g;}
  // v9.1.0 秘境の地形帯（4つめの模様）：大地の地形帯がない所に
  if(level>=4){const w=wildBiomeAt(r,x,z,noise);if(w)return w;}
  return (level>=2?newerBiomeAt:extraBiomeAt)(r,x,z,noise);
 }
 function heightAt(r,x,z,style){
  return shapeWorld.finish(r,x,z,(rr,xx,zz)=>rawHeight(rr,xx,zz,rr===r&&xx===x&&zz===z?style:undefined));
 }
 function rawHeight(r,x,z,style=biomeIndexAt(r,x,z)){
  const base=[88,87,85,91,88,76,94,84][r];
  const continental=noise(x+19*r,z-41*r,390,r,11)*17;
  const broad=noise(x+17*r,z-23*r,142,r,13)*13;
  const middle=noise(x-31*r,z+13*r,49,r,23)*8;
  const fine=noise(x+7*r,z-5*r,17,r,37)*3;
  let relief=continental+broad+middle+fine;
  relief+=realmRelief(r,x,z,noise)+landscape.sample(r,x,z);
  relief-=valleyProfile(r,x,z,noise).depth;
  const extra=newBiomeAt(r,x,z);if(extra)relief+=extra.weight*(1.5+noise(x,z,120,r,1637)*2);
  if(extra?.vista)relief+=extra.weight*vistaRelief(extra.profile.relief,r,x,z,noise);
  else if(extra?.grand)relief+=extra.weight*grandRelief(extra.profile.relief,r,x,z,noise,relief);
  if(r===5)relief=relief*.62+noise(x,z,33,r,47)*7;
  if(r===6){const shape=noise(x+41,z-27,26,r,151)*.82+noise(x-9,z+63,11,r,157)*.38;if(shape<.22-shapeWorld.skyBias(x,z))return -1;relief=relief*.38+Math.max(0,shape-.22)*11;}
  relief+=realmPanorama(r,x,z,noise);
  return Math.round(Math.max(48,Math.min(145,base+relief)));
 }
 function surfaceFor(r,x,z,y,style){
  if(style===undefined)style=biomeIndexAt(r,x,z);
  const shore=shapeWorld.shore(r,x,z,y,hash(x,z,r,8803));
  if(shore)return {top:shore.top,sub:shore.sub,rock:style===11?TOPS[r][11]:ROCKS[r],patch:noise(x,z,21,r,91)};
  const grain=hash(Math.floor(x/3),Math.floor(z/3),r,103),patch=noise(x,z,21,r,91),top=TOPS[r][style];
  const wetTop=style===3&&grain>.55?'minecraft:mud':style===4?'minecraft:gravel':top;
  const layered=style===1&&grain>.65?TOPS[r][(style+2)%12]:style===8&&grain>.72?TOPS[r][7]:wetTop;
  const grove=r===7&&moonGroveAt(x,z,noise);
  const valley=valleyProfile(r,x,z,noise),extra=newBiomeAt(r,x,z);
  return {top:grove?'minecraft:grass_block':valley.top??realmSurface(r,x,z,noise,hash)??(extra?.grand&&grain>.62?extra.profile.patch:extra?.profile.top)??layered,sub:grove?'minecraft:dirt':style===4||style===6?'minecraft:sand':style===3?'minecraft:clay':style===7?'hakkai:moonstone':SUBS[r],rock:style===11?TOPS[r][11]:ROCKS[r],patch};
 }
 function isReserved(r,x0,z0,x1,z1){
  // 元の接続地形と遠征地形の予約範囲は、生成順序に関係なく保護する。
  // The old large frontier remains reserved only if it was ever prepared.
  // New worlds use the same chunk-by-chunk seeded generator as the rest.
  const legacyFrontier=num(world,`frontier_land_${r}_prepared_v1`)||num(world,`frontier_land_${r}_v1`);
  const centralNames=['meadow','forest','desert','ice','cliff','cave','sky','time'];
  const legacyId=[0,20,11,12,13,14,15,16][r],central=centralNames[r];
  const legacyCentral=r===0||num(world,`${central}_terrain_v1`)||num(world,`${central}_terrain_skipped_v1`)||
   (num(world,`built_${legacyId}`)&&world.getDynamicProperty?.(ns+`natural_site_plan_${legacyId}_v2`)===undefined);
  const rects=[...(legacyCentral?[[23,-22,73,22]]:[]),...(legacyFrontier?[[288,-64,415,63]]:[])];
  for(const [a,b,c,d] of rects)if(x0<=c&&x1>=a&&z0<=d&&z1>=b)return true;
  // 風見台・各拠点・離島・街道の予定地を避け、後からの拠点生成を妨げない。
  for(const s of places){
   if(s.dim!==r||isNaturalSite(s))continue;
   const half=(Number(s.size)||45)/2+5;
   if(x0<=s.x+half&&x1>=s.x-half&&z0<=s.z+half&&z1>=s.z-half)return true;
  }
  // An unbuilt site owns its exact footprint; wait until it is placed.
  // Reserving the whole intersecting chunk prevents structure/terrain races.
  if(naturalSites[r].some(s=>siteIntersects(s,x0,z0,x1,z1)&&!num(world,`built_${s.id}`)))return true;
  const repeated=repeatAt(r,x0,z0);
  if(repeated&&!num(world,repeated.repeatKey)&&siteIntersects(repeated,x0,z0,x1,z1))return true;
  return false;
 }
 function chunkLoaded(d,cx,cz){
  try{return d.isChunkLoaded({x:cx*CHUNK+8,y:88,z:cz*CHUNK+8});}catch{return false;}
 }
 function heightFor(r,x,z){
  const style=biomeIndexAt(r,x,z);
  let base;
  if(r===6){
   const route=skyRoute(x,z,noise);
   const siteRoute=skySiteRoute(x,z,naturalSites[r],noise);
   const shape=noise(x+41,z-27,26,r,151)*.82+noise(x-9,z+63,11,r,157)*.38;
   if(siteRoute)return siteRoute.height;
   if(route.distance<=2.5)base=route.height;
   else if(shape<.22-shapeWorld.skyBias(x,z))base=-1;
   else{
    const island=Math.max(80,Math.min(140,Math.round(heightAt(r,x,z,style)+noise(x,z,17,r,163)*5+Math.max(0,shape-.22)*9)));
    const blend=Math.max(0,Math.min(1,(route.distance-2.5)/12));
    base=Math.round(route.height*(1-blend)+island*blend);
   }
   // The great gate and relic sites stand on level island ground.
   base=shapeWorld.monuments.shape(6,x,z,base);
  }else base=heightAt(r,x,z,style);
  const repeat=repeatAt(r,x,z);
  const active=repeat&&num(world,repeat.repeatKey)===1;
  if(r!==6)return active?blendSiteHeight(base,x,z,[repeat]):base;
  return blendSiteHeight(base,x,z,active?[...naturalSites[r],repeat]:naturalSites[r]);
 }
 function playersNear(d,location,radius){
  // If the query fails, skip decorations rather than risk trapping a player.
  try{return d.getPlayers({location,maxDistance:radius,closest:1}).length>0;}catch{return true;}
 }
 // Skip rather than trap mobs, items or other entities that enter during a
 // yielding placement. Failed entity queries are conservatively unsafe.
 function sceneryOccupied(d,at){
  try{return d.getEntities({location:{x:at.x+.5,y:at.y+.5,z:at.z+.5},maxDistance:1.5,closest:1}).length>0;}catch{return true;}
 }
 function playerIntersectsColumn(d,x,z,bottom,top){
  try{
   return d.getPlayers().some(p=>{
    const l=p.location;
    return Math.abs(l.x-(x+.5))<.8&&Math.abs(l.z-(z+.5))<.8&&l.y<top+1&&l.y+1.8>bottom;
   });
  }catch{return true;}
 }
 // One player query per column instead of two: the same positions decide both
 // whether the guarded view is needed and which body cells stay free. Players
 // matching the column but standing outside the checked band still block their
 // own cells (the old playerCells did the same). A failed query stays unsafe.
 function columnGuard(d,x,z,bottom,top){
  try{
   const ys=[];let hit=false;
   for(const p of d.getPlayers()){
    const l=p.location;
    if(!(Math.abs(l.x-(x+.5))<.8&&Math.abs(l.z-(z+.5))<.8))continue;
    if(l.y<top+1&&l.y+1.8>bottom)hit=true;
    ys.push([Math.floor(l.y)-1,Math.floor(l.y+1.8)]);
   }
   return {hit,body:y=>ys.some(([a,b])=>y>=a&&y<=b)};
  }catch{return {hit:true,body:()=>false};}
 }
 function placeTree(d,r,cx,cz){
  const candidates=treeCandidates(r,cx,cz,hash);
  for(const tree of candidates){
   const {x,z,height:h}=tree,y=heightFor(r,x,z);if(shapeWorld.titans.near(r,x,z,6))continue;
   const birch=r===1&&hash(x,z,r,1851)>.48;
   const log=birch?'minecraft:birch_log':r===3?'minecraft:spruce_log':'minecraft:oak_log';
   const leaf=birch?'minecraft:birch_leaves':r===3?'minecraft:spruce_leaves':'minecraft:oak_leaves';
   let leaves;try{leaves=BlockPermutation.resolve(leaf,{persistent_bit:true,update_bit:false});}catch{continue;}
   if(y<0||y+h+1>MAX_Y||playersNear(d,{x:x+.5,y:y+1,z:z+.5},5))continue;
   const ground=d.getBlock({x,y,z});
   if(!ground||ground.typeId!==surfaceFor(r,x,z,y).top)continue;
   let clear=true;
   for(let dy=1;dy<=h;dy++)if(!d.getBlock({x,y:y+dy,z})?.isAir){clear=false;break;}
   if(!clear)continue;
   for(let dy=1;dy<=h;dy++)d.setBlockType({x,y:y+dy,z},log);
   for(let dy=h-1;dy<=h+1;dy++){
    const radius=dy===h+1?1:2;
    for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
     if(Math.abs(dx)+Math.abs(dz)>radius*2-1)continue;
     const at={x:x+dx,y:y+dy,z:z+dz};
     try{if(d.getBlock(at)?.isAir)d.setBlockPermutation(at,leaves);}catch{}
    }
   }
  }
 }
 function placeBiomeFeature(d,r,cx,cz){
  const style=biomeIndexAt(r,cx*CHUNK+8,cz*CHUNK+8),roll=hash(cx,cz,r,401);
  if(roll>((style===5||style===7||style===11)?.32:.12))return;
  const x=cx*CHUNK+2+Math.floor(hash(cx,cz,r,409)*12),z=cz*CHUNK+2+Math.floor(hash(cx,cz,r,419)*12),y=heightFor(r,x,z);
  if(y<0||playersNear(d,{x:x+.5,y:y+1,z:z+.5},5))return;
  const ground=d.getBlock({x,y,z}),profile=surfaceFor(r,x,z,y,style);
  if(!ground||ground.typeId!==profile.top)return;
  const block=style===11?TOPS[r][11]:style===7?TOPS[r][7]:r===0?'hakkai:windworn_sandstone':r===1?'hakkai:canopy_1':r===2?'hakkai:red_dune_stone':r===3?'hakkai:frost_crystal':r===4?'hakkai:storm_crystal':r===5?'hakkai:glow_moss':r===6?'hakkai:sky_crystal':'hakkai:timeglass';
  if(style===8&&(r===1||r===5)){
   const mushroom=r===5?'minecraft:red_mushroom':'minecraft:brown_mushroom';
   try{if(d.getBlock({x,y:y+1,z})?.isAir)d.setBlockType({x,y:y+1,z},mushroom);}catch{}
   return;
  }
  const h=style===11?3+Math.floor(hash(cx,cz,r,421)*4):style===7?2+Math.floor(hash(cx,cz,r,431)*3):1+Math.floor(hash(cx,cz,r,433)*2);
  for(let dy=1;dy<=h;dy++){
   const at={x,y:y+dy,z};
   if(at.y>MAX_Y)break;
   try{if(d.getBlock(at)?.isAir)d.setBlockType(at,block);}catch{}
  }
  if(style===11||style===7)for(const dx of [-1,1]){
   const at={x:x+dx,y:y+1,z};
   try{if(d.getBlock(at)?.isAir)d.setBlockType(at,style===11?TOPS[r][11]:block);}catch{}
  }
 }
 function placeExtraBiomeFeatures(d,r,cx,cz){
  for(let i=0;i<4;i++){
   const x=cx*16+2+Math.floor(hash(cx*19+i,cz*13,r,1621)*12),z=cz*16+2+Math.floor(hash(cx*17,cz*23+i,r,1627)*12);
   const extra=newBiomeAt(r,x,z),y=heightFor(r,x,z);if(!extra||y<0||y+2>MAX_Y||playersNear(d,{x:x+.5,y:y+1,z:z+.5},4))continue;
   const ground=d.getBlock({x,y,z}),above=d.getBlock({x,y:y+1,z});
   if(!ground||ground.typeId!==surfaceFor(r,x,z,y).top||!above?.isAir)continue;
   if(extra.grand&&!extra.profile.accents.length)continue;
   d.setBlockType({x,y:y+1,z},extra.grand?extra.profile.accents[Math.floor(hash(x,z,r,1831)*extra.profile.accents.length)]:extra.profile.accent);
  }
  placeGrandFeature(d,r,cx,cz);
 }
 // v9.0.0 大地の地形帯の景物（大岩・大茸・氷柱・玄武岩の柱など）。中心はチャンクの内側
 // 4..11 なので、半径3の景物はいつもこのチャンクの中に収まる。空気にだけ置く。
 function placeGrandFeature(d,r,cx,cz){
  const x=cx*16+4+Math.floor(hash(cx*29,cz*31,r,1841)*8),z=cz*16+4+Math.floor(hash(cx*37,cz*41,r,1843)*8);
  const g=newBiomeAt(r,x,z);if(!g?.grand||g.weight<.6)return;
  const f=g.profile.feature,y=heightFor(r,x,z);if(y<0||y+16>MAX_Y||shapeWorld.titans.near(r,x,z,16))return;
  if(f.kind==='flowers'){
   for(let i=0;i<14;i++){
    const fx=cx*16+1+Math.floor(hash(cx*7+i,cz*3,r,1845)*14),fz=cz*16+1+Math.floor(hash(cx*5,cz*9+i,r,1847)*14),fy=heightFor(r,fx,fz);
    if(fy<0||fy+1>MAX_Y||playersNear(d,{x:fx+.5,y:fy+1,z:fz+.5},3))continue;
    try{if(d.getBlock({x:fx,y:fy,z:fz})?.typeId===g.profile.top&&d.getBlock({x:fx,y:fy+1,z:fz})?.isAir)d.setBlockType({x:fx,y:fy+1,z:fz},g.profile.accents[i%g.profile.accents.length]);}catch{}
   }
   return;
  }
  if(hash(cx,cz,r,1849)>.55||playersNear(d,{x:x+.5,y:y+3,z:z+.5},6))return;
  const ground=d.getBlock({x,y,z})?.typeId;if(ground!==g.profile.top&&ground!==g.profile.patch)return;
  for(const [dx,dy,dz,b] of (g.vista?vistaFeature:grandFeature)(f,i=>hash(x+i*13,z-i*7,r,1851))){
   const at={x:x+dx,y:y+dy,z:z+dz};if(at.y>MAX_Y)continue;
   try{if(d.getBlock(at)?.isAir){const t=blockOf(b);if(typeof t==='string')d.setBlockType(at,t);else d.setBlockPermutation(at,t);}}catch{}
  }
 }
 function placeMoonBamboo(d,cx,cz,shrine){
  const candidates=bambooCandidates(cx,cz,hash,(x,z)=>moonGroveAt(x,z,noise));
  if(!candidates.length)return false;
  let stalk,top;try{
   stalk=BlockPermutation.resolve('minecraft:bamboo',{bamboo_leaf_size:'no_leaves',bamboo_stalk_thickness:'thick'});
   top=BlockPermutation.resolve('minecraft:bamboo',{bamboo_leaf_size:'large_leaves',bamboo_stalk_thickness:'thick'});
  }catch{return false;}
  let planted=false;
  for(const {x,z,height} of candidates){
   if(shrine&&Math.abs(x-shrine.x)<=4&&Math.abs(z-shrine.z)<=4)continue;
   const y=heightFor(7,x,z);if(y<0||y+height>MAX_Y||playersNear(d,{x:x+.5,y:y+1,z:z+.5},4))continue;
   if(d.getBlock({x,y,z})?.typeId!=='minecraft:grass_block')continue;
   let clear=true;
   for(let dy=1;dy<=height;dy++)if(!d.getBlock({x,y:y+dy,z})?.isAir){clear=false;break;}
   if(!clear)continue;
   for(let dy=1;dy<=height;dy++)d.setBlockPermutation({x,y:y+dy,z},dy===height?top:stalk);
   planted=true;
  }
  return planted;
 }
 // vNext 地下のアメジストジオード: 球状の晶洞を 1 チャンクに 1 つ（6 割）。掘ると
 // 尖りから欠片 4 個、芽生えたアメジストは時間で尖りを伸ばす（くり返し収穫）。
 function* undergroundGeode(d,realm,cx,cz,sectorMin){
  if(realm===6)return; // 空の界は地層が薄いので対象外
  if(hash(cx,cz,realm,9111)>.75)return;
  const x0=cx*CHUNK,z0=cz*CHUNK;
  const gx=x0+3+Math.floor(hash(cx,cz,realm,9113)*8),gz=z0+3+Math.floor(hash(cx,cz,realm,9117)*8);
  const gy=Math.max(sectorMin+12,Math.min(48,heightFor(realm,gx,gz)-(20+Math.floor(hash(cx,cz,realm,9119)*12))));
  const r=3+Math.floor(hash(cx,cz,realm,9121)*2);
  // 列ごとの安全確認（プレイヤーの体は守る）: ジオードは地形生成と同じ「空きだけ」で書く
  const g=guardedDimension(d,{blocked:()=>false,Volume:BlockVolume});
  for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
   const q=Math.sqrt(dx*dx+dz*dz);
   if(q>r+.5)continue;
   const shell=q>r-1.2;
   const column={from:{x:gx+dx,y:gy-r,z:gz+dz},to:{x:gx+dx,y:gy+r,z:gz+dz}};
   yield;
   if(shell){
    g.fillBlocks(new BlockVolume(column.from,column.to),'minecraft:amethyst_block',{blockFilter:{includeTypes:['minecraft:air','minecraft:stone','minecraft:deepslate','minecraft:tuff','minecraft:dirt','minecraft:andesite','hakkai:abyssal_stone','minecraft:gravel']}});
   }else{
    // 内側: 空洞にして、天井と床に芽生えたアメジストと尖り
    g.fillBlocks(new BlockVolume(column.from,column.to),'minecraft:air',{blockFilter:{excludeTypes:['minecraft:bedrock','minecraft:barrier']}});
    const topY=gy+Math.round(Math.sqrt(Math.max(0,r*r-dx*dx-dz*dz)));
    const botY=gy-Math.round(Math.sqrt(Math.max(0,r*r-dx*dx-dz*dz)));
    if((dx*7+dz*13+realm)&1){g.setBlockType({x:gx+dx,y:topY-1,z:gz+dz},'minecraft:budding_amethyst');g.setBlockType({x:gx+dx,y:topY,z:gz+dz},'minecraft:amethyst_cluster');recordRegen(d,gx+dx,topY-1,gz+dz,'minecraft:budding_amethyst','under');}
    else{g.setBlockType({x:gx+dx,y:botY+1,z:gz+dz},'minecraft:budding_amethyst');g.setBlockType({x:gx+dx,y:botY,z:gz+dz},'minecraft:amethyst_cluster');recordRegen(d,gx+dx,botY+1,gz+dz,'minecraft:budding_amethyst','under');}
   }
  }
 }
 function placeScenery(d,realm,cx,cz){
  const x=cx*CHUNK+8,z=cz*CHUNK+8,y=heightFor(realm,x,z);
  if(y<0||playersNear(d,{x:x+.5,y:y+1,z:z+.5},9))return;
  const plan=scenicPlan(realm,cx,cz,y,hash);if(!plan.length)return;
  // Adapt each column to the local slope rather than requiring an unnaturally
  // flat pad. Only air is filled; a pond, cave mouth or player block stops it.
  const tops=new Map(),adjusted=[];
  for(const at of plan){
   const key=`${at.x},${at.z}`;
   let ground=tops.get(key);
   if(ground===undefined){
    ground=heightFor(realm,at.x,at.z);
    if(ground<0||Math.abs(ground-y)>2)return;
    const block=d.getBlock({x:at.x,y:ground,z:at.z});
    if(!block||block.typeId!==surfaceFor(realm,at.x,at.z,ground).top)return;
    tops.set(key,ground);
   }
   const pos={...at,y:at.y+ground-y};
   if(pos.y>MAX_Y||!d.getBlock(pos)?.isAir)return;
   adjusted.push(pos);
  }
  for(const at of adjusted)d.setBlockType({x:at.x,y:at.y,z:at.z},at.type);
  // Supplies are finite and stored in a real barrel, not generated on every
  // interaction. It is placed only inside this freshly preflighted chunk.
  // v2.3.4 野良の樽: まれに構造物級の宝（大遺構級・名所級）が入る。
  for(const at of adjusted)if(at.cache)try{
   const c=d.getBlock(at)?.getComponent('minecraft:inventory')?.container;if(!c)continue;
   const grade=wildBarrelGrade(hash(cx,cz,realm,7501));
   if(grade!=='cache'){
    const rand=i=>hash(at.x+i*131,at.z-i*71,realm,9731+at.y);
    for(const [slot,id,n] of barrelSlots(rollLoot(realm,grade,rand),rand))c.setItem(slot,new ItemStack(id,n));
    continue;
   }
   const attrs=[[0,3,18],[10,13,16],[2,12],[1,11,19],[4,17],[6,14],[5,8,15],[7,9]][realm];
   const pick=Math.min(attrs.length-1,Math.floor(hash(cx,cz,realm,743)*attrs.length));
   c.setItem(0,new ItemStack(ns+`shard_${attrs[pick]}`,2+Math.floor(hash(cx,cz,realm,751)*3)));
   c.setItem(1,new ItemStack(realm===5?'minecraft:torch':'minecraft:bread',realm===5?4:2));
  }catch(err){report('探索物資の配置',err);}
 }
 // All blocks are planned before writing. Decorations yield in small batches,
 // recheck the block and nearby players before each write, and never replace
 // existing blocks. A late obstruction aborts and preserves partial decoration.
 // v2.3.4 不思議な生成: 構造物ではない浮ぶ岩・光の輪・花環・浮遊灯などの不思議を
 // 増やす（mysteryPlan）。scenery のない chunk にも現れる。空気にだけ置き、
 // どれか一つでも書けないなら何も書かない（部分書き込みの禁止）。
 function placeMystery(d,realm,cx,cz){
  const y=heightFor(realm,cx*CHUNK+8,cz*CHUNK+8);
  if(y<0||playersNear(d,{x:cx*CHUNK+8.5,y:y+1,z:cz*CHUNK+8.5},6))return;
  const plan=mysteryPlan(realm,cx,cz,y,hash);if(!plan.length)return;
  const tops=new Map(),adjusted=[];
  for(const at of plan){
   const key=`${at.x},${at.z}`;
   let ground=tops.get(key);
   if(ground===undefined){
    ground=heightFor(realm,at.x,at.z);
    if(ground<0||Math.abs(ground-y)>2){tops.set(key,ground);continue;}
    tops.set(key,ground);
   }
   if(ground<0||at.y<=ground||at.y>MAX_Y)return; // 地面の下と高すぎる計画は捨てる
   if(!d.getBlock(at)?.isAir)return;
   adjusted.push(at);
  }
  for(const at of adjusted)try{if(d.getBlock(at)?.isAir)d.setBlockType(at,at.type);}catch(err){report('不思議の配置',err);}
 }
 function* placeSpectacle(d,realm,cx,cz,plan){
 let originOps=null;
 if(!plan){const origin=originFacilityPlan(realm,cx,cz,hash);if(origin){plan=origin.ops;originOps=origin.ops;}else{const wonder=wonderPlan(realm,cx,cz,hash);if(wonder){plan=wonder.ops;originOps=wonder.ops;}else plan=spectaclePlan(realm,cx,cz,hash);}}
 if(!plan.length)return false;
  const center={x:cx*16+8,z:cz*16+8},base=heightFor(realm,center.x,center.z);
  if(base<0||base+24>MAX_Y)return false;
  const columns=new Map(),adjusted=[];
  for(const at of plan){
   const k=`${at.x},${at.z}`;let ground=columns.get(k);
   if(ground===undefined){
    ground=heightFor(realm,at.x,at.z);
    if(ground<0||Math.abs(ground-base)>5)return false;
    const block=d.getBlock({x:at.x,y:ground,z:at.z});
    if(!block||block.typeId!==surfaceFor(realm,at.x,at.z,ground).top)return false;
    columns.set(k,ground);
   }
   const pos={x:at.x,y:ground+at.y,z:at.z,type:at.type};
   if(pos.y>MAX_Y||!d.getBlock(pos)?.isAir)return false;
   adjusted.push(pos);
  }
  // Do not discard an entire planned structure merely because the person
  // exploring is nearby. Defer before writing if anyone is close to an actual
  // planned block; query failure is also conservative. No blocks are touched.
  let nearby;try{nearby=d.getPlayers();}catch{return 'deferred';}
  if(nearby.some(p=>adjusted.some(a=>Math.hypot(p.location.x-(a.x+.5),p.location.z-(a.z+.5))<3.5&&p.location.y>=a.y-3&&p.location.y<=a.y+3)))return 'deferred';
  const leaves=new Map();
  for(const at of adjusted)if(at.type.endsWith('_leaves')&&!leaves.has(at.type)){
   try{leaves.set(at.type,BlockPermutation.resolve(at.type,{persistent_bit:true,update_bit:false}));}catch{return false;}
  }
  let written=0;
  for(const at of adjusted){
   if(!d.getBlock(at)?.isAir||playersNear(d,{x:at.x+.5,y:at.y,z:at.z+.5},3)||sceneryOccupied(d,at))return 'partial';
   if(leaves.has(at.type))d.setBlockPermutation(at,leaves.get(at.type));
   else d.setBlockType(at,at.type);
   if(++written%6===0)yield;
  }
  if(originOps){const cop=originOps.find(o=>o.x===cx*16+8&&o.y===6&&o.z===cz*16+8);if(cop)recordRegen(d,cop.x,base+6,cop.z,cop.type,'origin');}
  return true;
 }
 function* placeCavernHanging(d,cx,cz){
  for(const p of cavernHangingPlan(cx,cz,hash)){
   const top=heightFor(5,p.x,p.z),roofY=124+Math.round(noise(p.x,p.z,23,5,269)*4),root=roofY-2;
   const roof=d.getBlock({x:p.x,y:root,z:p.z});
   // This generator creates the roof from deepslate. Do not infer support
   // from arbitrary player-modified blocks or preview-only isSolid.
   if(roof?.typeId!=='minecraft:deepslate'||root-p.length<=top+2||playersNear(d,{x:p.x+.5,y:root-p.length/2,z:p.z+.5},7))continue;
   let clear=true;for(let y=root-1;y>=root-p.length;y--)if(!d.getBlock({x:p.x,y,z:p.z})?.isAir){clear=false;break;}
   if(!clear)continue;
   for(let i=1;i<=p.length;i++){
    const at={x:p.x,y:root-i,z:p.z};
    if(d.getBlock({x:p.x,y:root,z:p.z})?.typeId!=='minecraft:deepslate'||!d.getBlock(at)?.isAir||playersNear(d,{x:at.x+.5,y:at.y,z:at.z+.5},3)||sceneryOccupied(d,at))break;
    d.setBlockType(at,i===p.length?'hakkai:glow_moss':'hakkai:abyssal_stone');
    if(i===p.length)recordRegen(d,p.x,root-p.length,p.z,'hakkai:glow_moss','hanging');
    if(i%4===0)yield;
   }
  }
 }
 function placeExpeditionLandmark(d,realm,index,coords){
  const [sx,sz]=coords;
  // Keep every decorative block within the same chunk and within six blocks
  // of the unchanged saved discovery coordinate, including negative chunks.
  const inset=n=>Math.max(Math.floor(n/16)*16+4,Math.min(Math.floor(n/16)*16+11,n));
  const x=inset(sx),z=inset(sz);let y=heightFor(realm,x,z);
  if(y<0){
   if(realm!==6||playersNear(d,{x:x+.5,y:104,z:z+.5},8))return;
   y=103;
   for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)if(!d.getBlock({x:x+dx,y,z:z+dz})?.isAir)return;
   for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)d.setBlockType({x:x+dx,y,z:z+dz},'hakkai:cloudstone');
  }
  if(playersNear(d,{x:x+.5,y:y+1,z:z+.5},8))return;
  const stone=realm===6?'hakkai:cloudstone':realm===7?'hakkai:clockstone':TOPS[realm][11];
  const accent=realm===5?'hakkai:moonstone':realm===4?'hakkai:storm_crystal':realm===3?'hakkai:frost_crystal':realm===6?'hakkai:sky_crystal':realm===7?'hakkai:timeglass':stone;
  const h=Math.min(9+(realm+index)%4*2,MAX_Y-y-1);if(h<4)return;
  // A landmark should rest on its own terrain, not float above a slope.
  for(const dx of [-2,2])for(const dz of [-2,2]){
   const ground=d.getBlock({x:x+dx,y,z:z+dz});
   if(!ground||ground.isAir)return;
  }
  const planned=[];
  for(const dx of [-2,2])for(const dz of [-2,2])for(let dy=1;dy<=h;dy++)planned.push({x:x+dx,y:y+dy,z:z+dz,type:stone});
  for(let dx=-1;dx<=1;dx++)planned.push({x:x+dx,y:y+h,z:z-2,type:accent});
  planned.push({x,y:y+h+1,z,type:accent});
  if(planned.some(at=>!d.getBlock(at)?.isAir))return;
  for(const at of planned)d.setBlockType({x:at.x,y:at.y,z:at.z},at.type);
 }
 function placePond(d,plan){
  if(!plan||playersNear(d,{x:plan.x+.5,y:plan.level,z:plan.z+.5},8))return;
  // isLiquidBlocking is the stable API's explicit flow-blocking check, not
  // a collision/solid substitute. Missing data or API errors refuse water.
  const solid=at=>{try{const b=d.getBlock(at);return Boolean(b&&b.isAir===false&&b.isLiquid===false&&b.isWaterlogged===false&&b.isLiquidBlocking(LiquidType.Water)===true);}catch{return false;}};
  // Verify the entire wall and bed after the multi-tick job. If someone
  // modified the basin during generation, do not place any fluid.
  for(const cell of plan.cells){
   if(!solid({x:cell.x,y:plan.floor,z:cell.z}))return;
   for(let y=plan.floor+1;y<=plan.level;y++)if(!d.getBlock({x:cell.x,y,z:cell.z})?.isAir)return;
  }
  for(const rim of plan.rim)for(let y=plan.floor+1;y<=plan.level;y++)if(!solid({x:rim.x,y,z:rim.z}))return;
  // No yield between validation and placement. All source blocks are behind
  // a complete solid rim; water is never written outside this chunk.
  for(const cell of plan.cells)for(let y=plan.floor+1;y<=plan.level;y++)
   d.setBlockType({x:cell.x,y,z:cell.z},plan.frozen&&y===plan.level?'minecraft:packed_ice':'minecraft:water');
 }
 // Fill this chunk's rivers, lakes and seas, and open dams left at the edge
 // of neighbouring chunks that were generated before this one. Water goes
 // only where every side is solid ground or water (waterPass); edges facing
 // ungenerated or protected ground get a stone dam instead. No yield between
 // checking and writing. Returns false (retry later) if a player stands
 // where a dam would go.
 function hydroPass(d,realm,cx,cz,topAt){
  const W=WATER_LEVEL[realm];if(W==null)return true;
  const x0=cx*CHUNK,z0=cz*CHUNK,frozen=realm===FROZEN_REALM,dam=ROCKS[realm];
  const kind=(x,y,z)=>{try{const b=d.getBlock({x,y,z});if(!b)return 'other';if(b.typeId==='minecraft:water'||b.typeId==='minecraft:flowing_water')return 'water';return b.isAir===false&&b.isLiquid===false&&b.isLiquidBlocking(LiquidType.Water)===true?'solid':'other';}catch{return 'other';}};
  const own=[],foreign=[];
  for(let x=x0;x<x0+CHUNK;x++)for(let z=z0;z<z0+CHUNK;z++){
   if(siteAt(realm,x,z))continue;const t=topAt(x,z);if(!(t>=0&&t<W)||kind(x,t,z)!=='solid')continue;
   let clear=true;for(let y=t+1;y<=W;y++){const id=d.getBlock({x,y,z})?.typeId;if(id!=='minecraft:air'&&id!=='minecraft:water'){clear=false;break;}}
   if(clear)own.push({x,z,bed:t});
  }
  const edge=[];for(let i=0;i<CHUNK;i++)edge.push([x0-1,z0+i],[x0+CHUNK,z0+i],[x0+i,z0-1],[x0+i,z0+CHUNK]);
  for(const [x,z] of edge){
   const ncx=Math.floor(x/CHUNK),ncz=Math.floor(z/CHUNK);
   if(!num(world,propKey(realm,ncx,ncz))||num(world,skipKey(realm,ncx,ncz))||!chunkLoaded(d,ncx,ncz)||siteAt(realm,x,z))continue;
   const t=topAt(x,z);if(!(t>=0&&t<W))continue;
   let all=true;for(let y=t+1;y<=W;y++)if(d.getBlock({x,y,z})?.typeId!==dam){all=false;break;}
   if(all)foreign.push({x,z,bed:t});
  }
  const res=waterPass({own,foreign,level:W,kind});
  for(const c of res.dam)if(playerIntersectsColumn(d,c.x,c.z,c.bed+1,W))return false;
  for(const c of [...res.water,...res.open]){
   if(frozen){if(W-1>=c.bed+1)d.fillBlocks(new BlockVolume({x:c.x,y:c.bed+1,z:c.z},{x:c.x,y:W-1,z:c.z}),'minecraft:water');d.setBlockType({x:c.x,y:W,z:c.z},FROZEN_TOP);}
   else d.fillBlocks(new BlockVolume({x:c.x,y:c.bed+1,z:c.z},{x:c.x,y:W,z:c.z}),'minecraft:water');
  }
  for(const c of res.dam)d.fillBlocks(new BlockVolume({x:c.x,y:c.bed+1,z:c.z},{x:c.x,y:W,z:c.z}),dam);
  return true;
 }
 function* buildSector(task){
  const {realm,cx,cz,key}=task,D=task.dimension,sectorMin=realm===5?-48:MIN_Y,columnMin=realm===6?sectorMin:DEEP_FLOOR;
  let d=D;
  if(!chunkLoaded(d,cx,cz))return;
  const x0=cx*CHUNK,z0=cz*CHUNK,x1=x0+CHUNK-1,z1=z0+CHUNK-1;
  if(isReserved(realm,x0,z0,x1,z1))return;
  const sites=naturalSites[realm].filter(s=>siteIntersects(s,x0,z0,x1,z1));
  const repeat=repeatAt(realm,x0,z0);
  if(repeat&&num(world,repeat.repeatKey)===1&&siteIntersects(repeat,x0,z0,x1,z1))sites.push(repeat);
  // Blocks the generator did not place (a neighbour's tree, a player's
  // block) no longer stop the chunk: those columns are generated only into
  // air (guarded_dimension.js), so nothing is replaced and nothing is left void.
  // Decorations are disabled in boundary chunks to avoid touching a site.
  // Keep water and surface decorations away from an entrance switchback.
  // Every independently generated chunk makes the same decision.
  const entranceHeights=new Map(),entranceTop=(x,z)=>{const k=`${x},${z}`;if(!entranceHeights.has(k))entranceHeights.set(k,heightFor(5,x,z));return entranceHeights.get(k);};
  const entranceChunk=realm===5&&!sites.length&&Array.from({length:256},(_,i)=>darkEntranceColumn(x0+Math.floor(i/16),z0+i%16,entranceTop)).some(Boolean);
  // Chunks under a gate or relic site get no ponds or decorations.
  const monumentChunk=shapeWorld.monuments.touches(realm,x0,z0,x1,z1);
  // Realm water systems: one level per realm (rivers, lakes and seas). The
  // small stream/pond plans are kept for chunks without that water.
  const W=WATER_LEVEL[realm]??null,tops=new Map();
  const topAt=(x,z)=>{const k=`${x},${z}`;let v=tops.get(k);if(v===undefined){v=heightFor(realm,x,z);tops.set(k,v);}return v;};
  let hydroChunk=false;
  if(W!==null)for(let x=x0;x<=x1&&!hydroChunk;x++)for(let z=z0;z<=z1;z++){const t=topAt(x,z);if(t>=0&&t<W&&!siteAt(realm,x,z)){hydroChunk=true;break;}}
  const pond=sites.length||entranceChunk||hydroChunk||monumentChunk?undefined:(streamPlan(realm,cx,cz,hash,heightFor,noise)??pondPlan(realm,cx,cz,hash,heightFor));
  const pondCells=new Set(pond?.cells.map(({x,z})=>`${x},${z}`)??[]);
  const pondRim=new Set(pond?.rim.map(({x,z})=>`${x},${z}`)??[]);
  let wroteTerrain=false,hasSkyRoad=false;
  for(let x=x0;x<=x1;x++){
   for(let z=z0;z<=z1;z++){
    // A new block can appear after preflight while this job yields; never
    // overwrite it. Abandon the remaining chunk and preserve partial terrain.
    const site=siteAt(realm,x,z);
    // Old sites have no opt-in marker and are completely untouched. Newly
    // placed sites get only entirely empty columns, never their structures.
    if(site&&!site.repeatKey&&!num(world,`natural_join_${site.id}_v1`)){yield;continue;}
    const column=new BlockVolume({x,y:columnMin,z},{x,y:MAX_Y,z});
    let guard=false;
    if(D.containsBlock(column,{excludeTypes:['minecraft:air']})){
     if(site){yield;continue;}
     guard=true;
    }
    d=D;
    if(realm===6&&(skyRoute(x,z,noise).distance<=3||skySiteRoute(x,z,naturalSites[realm],noise)))hasSkyRoad=true;
    const naturalTop=topAt(x,z);
    // No caves under or beside water: every bank must stay solid.
    const nearWater=W!==null&&naturalTop>=0&&(naturalTop<W||[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>{const t=topAt(x+dx,z+dz);return t>=0&&t<W;}));
    const inPond=pondCells.has(`${x},${z}`),nearPond=Boolean(site)||inPond||pondRim.has(`${x},${z}`)||nearWater||(monumentChunk&&shapeWorld.monuments.onPad(realm,x,z));
    const top=inPond?pond.floor:naturalTop;
    if(top<0){yield;continue;}
    // Avoid creating solid terrain in an occupied player body. If generation
    // already began, preserve the partial chunk instead of risking a retry.
    // A player standing in the column keeps the cells of their body free.
    const pg=columnGuard(D,x,z,columnMin,realm===5?MAX_Y:top);
    if(pg.hit)guard=true;
    if(guard)d=guardedDimension(D,{blocked:pg.body,Volume:BlockVolume});
    wroteTerrain=true;
    const mat=surfaceFor(realm,x,z,top);
    let bottom;
    if(realm===6){
     // Deeper toward the island core, while the existing cloud road and
     // disconnected-island layout remain unchanged. Never dig below MIN_Y.
     const islandShape=noise(x+41,z-27,26,realm,151)*.82+noise(x-9,z+63,11,realm,157)*.38;
     const depth=Math.min(top-MIN_Y,5+Math.floor(hash(x,z,realm,251)*3)+Math.floor(Math.max(0,Math.min(1,(islandShape-.22)/.55))*12));
     bottom=top-depth;
     d.fillBlocks(new BlockVolume({x,y:top-depth,z},{x,y:top-2,z}),mat.rock);
     d.setBlockType({x,y:top-1,z},mat.sub);
     d.setBlockType({x,y:top,z},mat.top);
    }else{
     const depth=realm===5?78+Math.floor(hash(x,z,realm,257)*9):30+Math.floor(hash(x,z,realm,257)*9);
     bottom=Math.max(sectorMin+2,top-depth);
     const cave=nearPond?undefined:caveInterval(realm,x,z,top,bottom,hash);
     for(const [lower,upper] of solidIntervals(bottom,top-2,cave))
      d.fillBlocks(new BlockVolume({x,y:lower,z},{x,y:upper,z}),mat.rock);
     if(!cave||top-1<cave.lower||top-1>cave.upper)d.setBlockType({x,y:top-1,z},mat.sub);
     if(!cave||top<cave.lower||top>cave.upper)d.setBlockType({x,y:top,z},mat.top);
     // vNext 地表の小晶洞: ふつうの地面にも、たまに紫晶の尖りが生える。低い確率で
     // 芽生えたアメジスト（くり返し収穫できる）がそのまま地面から出る。
     // v2.3.4: アメジストの欠片の自然生成を大幅増量（尖り約 3 倍・心臓は 5 倍）。
     // 月の竹林の地面は尖りを置かない（社の 9×9 の草の事前確認を壊さないため）。
     if(!site&&!nearPond&&!(realm===7&&moonGroveAt(x,z,noise))&&top>=0&&top+2<=MAX_Y){
      const roll=hash(x,z,realm,9101);
      if(roll>.99){
       d.setBlockType({x,y:top+1,z},'minecraft:amethyst_cluster');
       if(roll>.995){d.setBlockType({x,y:top,z},'minecraft:budding_amethyst');recordRegen(d,x,top,z,'minecraft:budding_amethyst','surface');}
      }else if(roll>.975){
       d.setBlockType({x,y:top+1,z},'minecraft:amethyst_cluster');
      }
     }
     // The deep underground down to the bedrock (deep_underground.js).
     const deep=deepColumn(realm,x,z,bottom-1,hash);
     if(deep){
      for(const [l,u,id] of deep.fills)d.fillBlocks(new BlockVolume({x,y:l,z},{x,y:u,z}),id);
      for(const [l,u,id] of deep.ores)d.fillBlocks(new BlockVolume({x,y:l,z},{x,y:u,z}),id);
      // v2.3.4 深層の小晶洞: 深い洞窟の床にも紫晶の尖りが生え、まれに芽生えた
      // アメジスト（くり返し収穫できる。台帳に登録して content.js が復活させる）。
      if(deep.caves.length){
       const roll=hash(x,z,realm,9131);
       if(roll>.99){
        const cave=deep.caves[0],cl=cave.lower,at={x,y:cl,z};
        try{
         if(d.getBlock(at)?.isAir&&!d.getBlock({x,y:cl-1,z})?.isAir){
          if(roll>.996&&d.getBlock({x,y:cl+1,z})?.isAir){
           d.setBlockType(at,'minecraft:budding_amethyst');
           d.setBlockType({x,y:cl+1,z},'minecraft:amethyst_cluster');
           recordRegen(d,x,cl,z,'minecraft:budding_amethyst','under');
          }else d.setBlockType(at,'minecraft:amethyst_cluster');
         }
        }catch{/* 深層の尖りは最善努力 */}
       }
      }
     }
     if(realm===5&&!site){
      const roofY=124+Math.round(noise(x,z,23,realm,269)*4);
      if(roofY>top+4&&noise(x,z,17,realm,271)>-.48&&!shapeWorld.monuments.openSky(5,x,z)){
       d.fillBlocks(new BlockVolume({x,y:roofY-2,z},{x,y:roofY,z}),'minecraft:deepslate');
       if(hash(x,z,realm,277)>.94)d.setBlockType({x,y:roofY-1,z},'minecraft:glow_lichen');
      }
     }
    }
    // The three layers: a sinkhole's glowing floor, sky islets above the
    // ground and the vine strand that climbs to them (realm_layers.js).
    if(!site&&realm!==5&&realm!==6){
     const pit=shapeWorld.layers.pit(realm,x,z);
     if(pit?.centre&&LAYER_LIGHT[realm]&&top===pit.h&&d.getBlock({x,y:top,z})?.typeId===mat.top)d.setBlockType({x,y:top,z},LAYER_LIGHT[realm]);
     const il=shapeWorld.layers.islet(realm,x,z);
     if(il?.vine&&(W===null||top>=W+1)&&il.top>top+1&&!playerIntersectsColumn(d,x,z,top+1,il.top)){
      d.fillBlocks(new BlockVolume({x,y:top+1,z},{x,y:il.top,z}),'minecraft:twisting_vines');
     }else if(il&&!il.vine){
      const low=Math.max(il.bottom,top+6);
      if(low<=il.top-2&&!playerIntersectsColumn(d,x,z,low,il.top+2)){
       const im=surfaceFor(realm,x,z,il.top);
       d.fillBlocks(new BlockVolume({x,y:low,z},{x,y:il.top-2,z}),im.rock);
       d.setBlockType({x,y:il.top-1,z},im.sub);d.setBlockType({x,y:il.top,z},im.top);
       if(il.centre&&il.top+2<=MAX_Y){
        d.setBlockType({x,y:il.top+1,z},'minecraft:barrel');d.setBlockType({x,y:il.top+2,z},ROAD_LIGHT[realm]??'minecraft:lantern');
        // v2.3.4 浮き小島の頂の樽も野良樽: まれに構造物級の宝が入る。
        fillBarrel(d,{x,y:il.top+1,z},realm,wildBarrelGrade(hash(x,z,realm,7503)),'浮き小島の物資');
       }
      }
     }
    }
    // Large landmarks (realm_landmarks.js): this column's own part only.
    const lm=site?undefined:shapeWorld.landmarks.column(realm,x,z);
    if(lm){
     const high=Math.max(lm.barrel??0,...lm.parts.map(p=>p[1]));
     if(!playerIntersectsColumn(d,x,z,top+1,Math.min(MAX_Y,high+2))){
      for(const [y0,y1,type] of lm.parts){
       const a=y0===top&&y1===top?top:Math.max(y0,top+1),b=Math.min(y1,MAX_Y);if(a>b)continue;
       if(type.endsWith('_leaves')){let perm;try{perm=BlockPermutation.resolve(type,{persistent_bit:true,update_bit:false});}catch{continue;}for(let y=a;y<=b;y++)d.setBlockPermutation({x,y,z},perm);}
       else d.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),type);
      }
      if(lm.barrel!==undefined){
       const y=Math.max(lm.barrel,top+1);
       if(y+1<=MAX_Y){
        d.setBlockType({x,y,z},'minecraft:barrel');d.setBlockType({x,y:y+1,z},realm===5?'minecraft:soul_lantern':'minecraft:lantern');
        fillBarrel(d,{x,y,z},realm,'landmark','名所の物資');
       }
      }
     }
    }
    // Great gate and relic sites (realm_monuments.js): this column only.
    const mc=site?undefined:shapeWorld.monuments.column(realm,x,z);
    if(mc){
     const high=Math.max(...mc.parts.map(p=>p[1]),...mc.barrels.map(b=>b.y));
     // A player in the column no longer cancels the gate there (which left
     // a hollow gate): their body cells simply stay free.
     {
      const md=playerIntersectsColumn(D,x,z,top+1,Math.min(MAX_Y,high+2))?guardedDimension(D,{blocked:pg.body,Volume:BlockVolume}):d;
      for(const [y0,y1,type] of mc.parts){
       const a=y0===top&&y1===top?top:Math.max(y0,top+1),b=Math.min(y1,MAX_Y);if(a>b)continue;
       md.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),type);
      }
      for(const b of mc.barrels)if(b.y<=MAX_Y&&b.y>top){md.setBlockType({x,y:b.y,z},'minecraft:barrel');fillBarrel(md,{x,y:b.y,z},realm,b.grade,'大遺構の宝物庫');}
     }
    }
    // Roads: surface, bridge deck over water, lantern posts beside the road.
    // The monuments' paved ground stays as it is.
    if(!site&&realm!==6&&!shapeWorld.monuments.onPad(realm,x,z)){
     const rc=shapeWorld.roads.column(realm,x,z);
     const deckY=rc&&W!==null&&top<W?Math.min(MAX_Y-2,shapeWorld.deck(realm,x,z,rawHeight)??W+1):undefined;
     if(rc?.surface){
      if(deckY!==undefined){
       if(d.getBlock({x,y:deckY,z})?.isAir)d.setBlockType({x,y:deckY,z},ROAD_DECK[realm]);
       // Piers stand in the water under a tall bridge; hydroPass leaves
       // these columns solid and fills water around them.
       if(rc.pier&&deckY>W+2&&top+1<=deckY-1)d.fillBlocks(new BlockVolume({x,y:top+1,z},{x,y:deckY-1,z}),ROAD_DECK[realm]);
      }
      else if(d.getBlock({x,y:top,z})?.typeId===mat.top)d.setBlockType({x,y:top,z},ROAD_TOP[realm]);
     }else if(rc?.rail&&deckY!==undefined&&deckY>W+2){
      // Rails along a tall bridge: the deck edge and a fence.
      if(d.getBlock({x,y:deckY,z})?.isAir)d.setBlockType({x,y:deckY,z},ROAD_DECK[realm]);
      if(d.getBlock({x,y:deckY+1,z})?.isAir)d.setBlockType({x,y:deckY+1,z},rc.post?ROAD_LIGHT[realm]:ROAD_POST[realm]);
     }else if(rc?.post&&(W===null||top>=W)&&top+3<=MAX_Y&&d.getBlock({x,y:top,z})?.typeId===mat.top&&[1,2,3].every(i=>d.getBlock({x,y:top+i,z})?.isAir)){
      d.setBlockType({x,y:top+1,z},ROAD_POST[realm]);d.setBlockType({x,y:top+2,z},ROAD_POST[realm]);d.setBlockType({x,y:top+3,z},ROAD_LIGHT[realm]);
     }
    }
    // この区画は生成前に空であることを確認済み。既存区画には追加しない。
    const cave=nearPond?undefined:caveInterval(realm,x,z,top,bottom,hash);
    const ore=site?undefined:oreColumn(realm,x,z,top,bottom,hash);
    if(ore)for(const [lower,upper] of solidIntervals(ore.lower,ore.upper,cave))
     d.fillBlocks(new BlockVolume({x,y:lower,z},{x,y:upper,z}),`hakkai:ore_${ore.id}`);
    // Vanilla and realm ore veins in the realm's own rock as well, kept a few
    // blocks under the surface so they are found by digging.
    if(!site&&realm!==6&&Number.isInteger(bottom))for(const [l,u,id] of oresOutside(oreVeins(realm,x,z,bottom,top-5,hash),cave?[cave]:[]))
     d.fillBlocks(new BlockVolume({x,y:l,z},{x,y:u,z}),id,{blockFilter:{includeTypes:[mat.rock]}});
    // Keep the passages navigable: occasional illuminated floor stones, not
    // obstructions in the air or replacements for the ore just placed.
    if(realm===5&&cave&&cave.upper-cave.lower>=4&&hash(x,z,realm,1703)>.982){
     const height=2+Math.floor(hash(x,z,realm,1709)*3);
     for(let i=0;i<height&&cave.lower+i<=cave.upper;i++){
      const at={x,y:cave.lower+i,z};
      if(!d.getBlock(at)?.isAir||playersNear(d,{x:x+.5,y:at.y,z:z+.5},4)||sceneryOccupied(d,at))break;
      d.setBlockType(at,i===height-1?'hakkai:glow_moss':'hakkai:moonstone');
     }
    }
    if(cave&&hash(x,z,realm,631)>(realm===5?.965:.985)){
     const floor={x,y:cave.lower-1,z};
     const existing=d.getBlock(floor);
     if(existing?.typeId===mat.rock){
      const light=['hakkai:glow_moss','hakkai:glow_moss','hakkai:sky_crystal','hakkai:frost_crystal','hakkai:storm_crystal','hakkai:glow_moss','hakkai:sky_crystal','hakkai:timeglass'][realm];
      d.setBlockType(floor,light);
     }
    }
    // Lay the wide dark-realm cavern as part of the same preflighted terrain
    // column. Never retrofit generated chunks or intersect site chunks.
    // Reserved areas and interrupted jobs can still leave disconnected gaps.
    if(realm===5&&!sites.length){
     const plan=darkDungeonColumn(x,z,hash);
     // A visible surface marker leads to the corresponding underground room.
     // Place only on an intact surface, not in ponds or open cave mouths.
     if(plan?.marker&&!nearPond&&top+1<=MAX_Y&&d.getBlock({x,y:top,z})?.typeId===mat.top&&d.getBlock({x,y:top+1,z})?.isAir&&!playersNear(d,{x:x+.5,y:top+1,z:z+.5},3))
      d.setBlockType({x,y:top+1,z},'minecraft:lodestone');
     if(plan){
      d.fillBlocks(new BlockVolume({x,y:sectorMin,z},{x,y:DARK_DUNGEON_FLOOR-1,z}),'minecraft:deepslate');
      d.setBlockType({x,y:DARK_DUNGEON_FLOOR,z},plan.floor);
      d.fillBlocks(new BlockVolume({x,y:DARK_DUNGEON_FLOOR+1,z},{x,y:plan.ceilingY-1,z}),'minecraft:air');
      d.setBlockType({x,y:plan.ceilingY,z},plan.ceiling);
      if(plan.formationHeight>0)d.fillBlocks(new BlockVolume({x,y:DARK_DUNGEON_FLOOR+1,z},{x,y:DARK_DUNGEON_FLOOR+plan.formationHeight,z}),plan.formation);
     }
     // Carve only inside this already-preflighted terrain column. Never touch
     // player blocks, site chunks or unloaded neighbouring chunks.
     const stairs=darkEntranceColumn(x,z,entranceTop);
     if(stairs&&stairs.y+3<=MAX_Y){
      d.setBlockType({x,y:stairs.y,z},stairs.index%12===0?'hakkai:glow_moss':'minecraft:deepslate_tiles');
      d.fillBlocks(new BlockVolume({x,y:stairs.y+1,z},{x,y:stairs.y+3,z}),'minecraft:air');
     }
    }
    // v8.0.0 奇景（realm_wonders.js）：崖の地層・鉱石・頂の樽。この列だけ。
    const wc=site?undefined:shapeWorld.wonders.column(realm,x,z,top);
    if(wc){
     for(const [y0,y1,type] of wc.parts){const a=Math.max(y0,DEEP_FLOOR+2),b=Math.min(y1,top-1);if(a<=b)d.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),type,{blockFilter:{includeTypes:[mat.rock,mat.sub]}});}
     if(wc.barrel!==undefined){
      const y=Math.max(wc.barrel,top+1);
      if(y+1<=MAX_Y&&!playerIntersectsColumn(D,x,z,y,y+1)){
       d.setBlockType({x,y,z},'minecraft:barrel');d.setBlockType({x,y:y+1,z},ROAD_LIGHT[realm]??'minecraft:lantern');
       fillBarrel(d,{x,y,z},realm,'landmark',`${wc.wonder.name}の物資`);
      }
     }
    }
    // v8.0.0 地下遺跡（realm_ruins.js）：鉱石と洞窟のあとに書くので、部屋はきれいに空く。
    const rc8=site?undefined:shapeWorld.ruins.column(realm,x,z,top);
    if(rc8){
     const ys=[...rc8.parts.map(p=>p[1]),...rc8.carve.map(c=>c[1]),...rc8.barrels.map(b=>b.y)];
     const lo=Math.min(...rc8.parts.map(p=>p[0]),...rc8.carve.map(c=>c[0]),...rc8.barrels.map(b=>b.y)),hi=Math.max(...ys);
     const rd=playerIntersectsColumn(D,x,z,lo,Math.min(MAX_Y,hi+1))?guardedDimension(D,{blocked:pg.body,Volume:BlockVolume}):d;
     for(const [y0,y1,type] of rc8.parts){const a=Math.max(y0,DEEP_FLOOR+2),b=Math.min(y1,MAX_Y);if(a<=b)rd.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),type);}
     for(const [y0,y1] of rc8.carve){const a=Math.max(y0,DEEP_FLOOR+2),b=Math.min(y1,MAX_Y);if(a<=b)rd.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),'minecraft:air');}
     for(const b of rc8.barrels)if(b.y<=MAX_Y){rd.setBlockType({x,y:b.y,z},'minecraft:barrel');fillBarrel(rd,{x,y:b.y,z},realm,b.grade,`${rc8.ruin.name}の宝`);}
    }
    // v9.0.0 大地形（realm_megaforms.js）と大建造物（realm_strongholds.js）：この列だけ書く。
    for(const c9 of site?[]:[shapeWorld.megaforms.column(realm,x,z,top),shapeWorld.terrains.column(realm,x,z,top),shapeWorld.strongholds.column(realm,x,z),shapeWorld.outposts.column(realm,x,z),shapeWorld.titans.column(realm,x,z)]){
     if(!c9)continue;
     const ys=[...c9.parts.flatMap(p=>[p[0],p[1]]),...c9.barrels.map(b=>b.y)];
     const lo=Math.min(...ys),hi=Math.max(...ys);
     const wd=playerIntersectsColumn(D,x,z,lo,Math.min(MAX_Y,hi+1))?guardedDimension(D,{blocked:pg.body,Volume:BlockVolume}):d;
     for(const [y0,y1,type] of c9.parts){const a=Math.max(y0,DEEP_FLOOR+2),b=Math.min(y1,MAX_Y);if(a<=b)wd.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),blockOf(type));}
     const label=(c9.site??c9.mega).name;
     for(const b of c9.barrels)if(b.y<MAX_Y){wd.setBlockType({x,y:b.y,z},'minecraft:barrel');fillBarrel(wd,{x,y:b.y,z},realm,b.grade,`${label}の宝`);}
    }
    yield;
   }
  }
  d=D;
  if(W!==null&&!hydroPass(d,realm,cx,cz,topAt))property(world,waterKey(realm,cx,cz),1);
  if(sites.length){property(world,key,1);property(world,deepKey(realm,cx,cz),1);property(world,monKey(realm,cx,cz),1);return;}
  placePond(d,pond);
  if(monumentChunk){property(world,`seed_extra_${realm}_${cx}_${cz}_v1`,1);property(world,`seed_extra_${realm}_${cx}_${cz}_v2`,1);property(world,`seed_extra_${realm}_${cx}_${cz}_v3`,1);property(world,`seed_extra_${realm}_${cx}_${cz}_v4`,1);property(world,`seed_extra_${realm}_${cx}_${cz}_v5`,1);property(world,key,1);return;}
  const shrine=realm===7&&placeMoonShrine({dimension:d,cx,cz,hash,heightFor,isGrove:(x,z)=>moonGroveAt(x,z,noise),playersNear,spawnChief:Boolean(world.gameRules?.doMobSpawning),onChief:onShrineChief,report});
  // Preserve the time realm's bamboo groves and shrine, and keep cloud roads
  // unobstructed. Pools already exist and fail spectacle ground validation.
  const groveArea=realm===7&&moonGroveAt(cx*16+8,cz*16+8,noise);
  // Reserve some naturally selected small ruins before large tiles so
  // supply caches and small buildings do not disappear at high density.
  const scenicFirst=!entranceChunk&&hash(cx,cz,realm,2209)<.65&&scenicPlan(realm,cx,cz,0,hash).length>0;
  const grandPlan=!entranceChunk&&!scenicFirst&&!shrine&&!hasSkyRoad&&!groveArea?grandStructureTile(realm,cx,cz,hash):[];
  const grand=grandPlan.length?(yield* placeSpectacle(d,realm,cx,cz,grandPlan)):false;
  if(grand==='deferred'){property(world,decorKey(realm,cx,cz),'grand');property(world,key,1);return;}
  if(grand===true)property(world,`seed_grand_${realm}_${cx}_${cz}_v1`,1);
  // Leave some non-grand chunks for the existing small supply structures.
  const spectacle=!entranceChunk&&!scenicFirst&&!grand&&!shrine&&!hasSkyRoad&&!groveArea?(yield* placeSpectacle(d,realm,cx,cz)):grand;
  if(spectacle==='deferred'){property(world,decorKey(realm,cx,cz),'spectacle');property(world,key,1);return;}
  if(spectacle===true&&!grand)property(world,`seed_spectacle_${realm}_${cx}_${cz}_v1`,1);
  if(!entranceChunk&&!shrine&&!hasSkyRoad&&!spectacle)placeScenery(d,realm,cx,cz);
  // v2.3.4 不思議な生成: scenery のない区画にも浮ぶ岩・光の輪などの不思議を増やす。
  if(!entranceChunk&&!shrine&&!hasSkyRoad)placeMystery(d,realm,cx,cz);
  const planted=realm===7&&placeMoonBamboo(d,cx,cz,shrine);
  const moonGrove=realm===7&&Boolean(shrine||planted);
  if(!entranceChunk&&!hasSkyRoad&&!spectacle)placeTree(d,realm,cx,cz);
  if(realm===5&&!entranceChunk)yield* placeCavernHanging(d,cx,cz);
  if(!entranceChunk&&!shrine&&!hasSkyRoad){placeBiomeFeature(d,realm,cx,cz);placeExtraBiomeFeatures(d,realm,cx,cz);}
  for(let i=0;i<3;i++){
   for(const coords of [DEEP_SITES[realm][i],(realm===6?SKY_FRONTIER_SITES:FRONTIER_SITES)[i]]){
    const [sx,sz]=coords;
    if(Math.floor(sx/CHUNK)===cx&&Math.floor(sz/CHUNK)===cz)placeExpeditionLandmark(d,realm,i,coords);
   }
  }
  // 草原・森・雪原に小さな自然の彩りを足す（バニラの植物だけを使用）。
  if(realm===0||realm===1||realm===3){
   for(let i=0;i<5;i++){
    const x=x0+1+Math.floor(hash(cx*7+i,cz*11,realm,281)*14);
    const z=z0+1+Math.floor(hash(cx*13,cz*5+i,realm,283)*14);
    const y=heightFor(realm,x,z);
    if(y<0||playersNear(d,{x:x+.5,y:y+1,z:z+.5},3))continue;
    const top=d.getBlock({x,y,z}),above=d.getBlock({x,y:y+1,z});
    if(!top||!above?.isAir)continue;
    const flowers=realm===3?['minecraft:short_grass','minecraft:fern']:['minecraft:dandelion','minecraft:azure_bluet','minecraft:oxeye_daisy','minecraft:pink_petals'];
    const type=flowers[Math.floor(hash(x,z,realm,293)*flowers.length)];
    try{d.setBlockType({x,y:y+1,z},type);}catch{}
   }
  }
  property(world,`seed_extra_${realm}_${cx}_${cz}_v1`,1);
  property(world,`seed_extra_${realm}_${cx}_${cz}_v2`,1);
  property(world,`seed_extra_${realm}_${cx}_${cz}_v3`,1);
  property(world,`seed_extra_${realm}_${cx}_${cz}_v4`,1);
  property(world,`seed_extra_${realm}_${cx}_${cz}_v5`,1);
  // vNext 各界の地下にアメジストジオード: チャンクの 6 割に 1 つ、深さ 20〜32 の
  // 地中に球状の晶洞（外殻=紫晶ブロック・内側=芽生えたアメジスト＋空洞・壁に尖り）。
  // 地下牢の入り口の通路（entranceChunk）では晶洞を出さない。晶洞は最善努力で、区画の生成は止めない。
  try{if(!entranceChunk)yield* undergroundGeode(d,realm,cx,cz,sectorMin);}catch{/* 晶洞は最善努力 */}
  property(world,key,1);property(world,deepKey(realm,cx,cz),1);property(world,monKey(realm,cx,cz),1);
  if(moonGrove)property(world,`seed_moon_grove_${cx}_${cz}_v1`,1);
 }
 // Chunks generated before v7.2.3 stop at y約40 with void below: add the deep
 // underground (only into air) and ore veins (only replacing the realm's own
 // natural rock), once per chunk.
 const retrofitCache=new Map();
 function retrofitNeeded(realm,cx,cz){
  const deep=realm!==6&&!num(world,deepKey(realm,cx,cz));
  if(deep)return true;
  if(num(world,monKey(realm,cx,cz)))return false;
  const k=`${realm}_${cx}_${cz}`;
  if(!retrofitCache.has(k)){if(retrofitCache.size>4096)retrofitCache.clear();retrofitCache.set(k,monTouches(realm,cx,cz));}
  return retrofitCache.get(k);
 }
 function* retrofitDeep(task){
  const {realm,cx,cz,dimension:D}=task;
  if(!chunkLoaded(D,cx,cz)){retryAt.set(task.key,system.currentTick+100);return;}
  const x0=cx*CHUNK,z0=cz*CHUNK,sectorMin=realm===5?-48:MIN_Y;
  const doDeep=realm!==6&&!num(world,deepKey(realm,cx,cz)),doMon=!num(world,monKey(realm,cx,cz))&&monTouches(realm,cx,cz);
  for(let x=x0;x<x0+CHUNK;x++){
   for(let z=z0;z<z0+CHUNK;z++){
    const top=heightFor(realm,x,z);if(top<0)continue;
    const g=guardedDimension(D,{blocked:columnGuard(D,x,z,sectorMin,MAX_Y).body,Volume:BlockVolume});
    // Great gate / relic parts, only into air (nothing built is replaced).
    const mc=doMon&&!siteAt(realm,x,z)?shapeWorld.monuments.column(realm,x,z):undefined;
    if(mc){
     for(const [y0,y1,type] of mc.parts){
      const a=y0===top&&y1===top?top:Math.max(y0,top+1),b=Math.min(y1,MAX_Y);if(a>b)continue;
      g.fillBlocks(new BlockVolume({x,y:a,z},{x,y:b,z}),type);
     }
    }
    if(!doDeep)continue;
    const depth=realm===5?78+Math.floor(hash(x,z,realm,257)*9):30+Math.floor(hash(x,z,realm,257)*9);
    const bottom=Math.max(sectorMin+2,top-depth);
    const deep=deepColumn(realm,x,z,bottom-1,hash);
    if(deep)for(const [l,u,id] of [...deep.fills,...deep.ores])g.fillBlocks(new BlockVolume({x,y:l,z},{x,y:u,z}),id);
    if(!siteAt(realm,x,z)){
     const rock=surfaceFor(realm,x,z,top).rock,cave=caveInterval(realm,x,z,top,bottom,hash);
     for(const [l,u,id] of oresOutside(oreVeins(realm,x,z,bottom,top-5,hash),cave?[cave]:[]))
      D.fillBlocks(new BlockVolume({x,y:l,z},{x,y:u,z}),id,{blockFilter:{includeTypes:[rock]}});
    }
   }
   yield;
  }
  property(world,deepKey(realm,cx,cz),1);property(world,monKey(realm,cx,cz),1);
 }
 function pendingDecor(realm,cx,cz){
  try{const v=world.getDynamicProperty(ns+decorKey(realm,cx,cz));if(v==='grand'||v==='spectacle')return v;}catch{return undefined;}
  return num(world,waterKey(realm,cx,cz))?'water':undefined;
 }
 function enqueue(realm,cx,cz,d,dist){
  const key=propKey(realm,cx,cz);
  if(queued.has(key)||num(world,skipKey(realm,cx,cz)))return;
  if(system.currentTick<(retryAt.get(key)??0)||!chunkLoaded(d,cx,cz))return;
  if(isReserved(realm,cx*CHUNK,cz*CHUNK,cx*CHUNK+15,cz*CHUNK+15))return;
  const decoration=num(world,key)?pendingDecor(realm,cx,cz):undefined;
  if(num(world,key)&&!decoration){
   // Generated by an older version: add the deep underground and the ores,
   // and finish a great gate / relic whose columns were skipped (空洞の大門).
   const dk='deep:'+key;
   if(!queued.has(dk)&&system.currentTick>=(retryAt.get(dk)??0)&&retrofitNeeded(realm,cx,cz)){queued.add(dk);queue.push({realm,cx,cz,key:dk,dimension:d,dist,deep:true});}
   return;
  }
  queued.add(key);queue.push({realm,cx,cz,key,dimension:d,dist,decoration});
 }
 function pump(){
  if(running)return;
  while(queue.length){
   queue.sort((a,b)=>a.dist-b.dist);
   const task=queue.shift();
   if(task.deep?!retrofitNeeded(task.realm,task.cx,task.cz):num(world,skipKey(task.realm,task.cx,task.cz))||(!task.decoration&&num(world,task.key))||(task.decoration&&(!num(world,task.key)||pendingDecor(task.realm,task.cx,task.cz)!==task.decoration))){queued.delete(task.key);continue;}
   running=true;
   const job=(function*(){
    try{
     if(task.deep)yield* retrofitDeep(task);
     else if(task.decoration==='water'){
      const {realm,cx,cz,dimension:d}=task;
      if(!chunkLoaded(d,cx,cz)){retryAt.set(task.key,system.currentTick+100);return;}
      const tops=new Map(),topAt=(x,z)=>{const k=`${x},${z}`;if(!tops.has(k))tops.set(k,heightFor(realm,x,z));return tops.get(k);};
      if(hydroPass(d,realm,cx,cz,topAt))property(world,waterKey(realm,cx,cz),undefined);else retryAt.set(task.key,system.currentTick+100);
     }else if(task.decoration){
      const {realm,cx,cz,dimension:d,decoration}=task;
      if(!chunkLoaded(d,cx,cz)||isReserved(realm,cx*16,cz*16,cx*16+15,cz*16+15)){retryAt.set(task.key,system.currentTick+100);return;}
      const plan=decoration==='grand'?grandStructureTile(realm,cx,cz,hash):(originFacilityPlan(realm,cx,cz,hash)?.ops??wonderPlan(realm,cx,cz,hash)?.ops??spectaclePlan(realm,cx,cz,hash));
      const result=yield* placeSpectacle(d,realm,cx,cz,plan);
      if(result==='deferred'){retryAt.set(task.key,system.currentTick+100);return;}
      // Never retry after a partial write or modified terrain. A new player
      // construction therefore cannot be overwritten on a later attempt.
      property(world,decorKey(realm,cx,cz),undefined);
      if(result===true)property(world,`seed_${decoration}_${realm}_${cx}_${cz}_v1`,1);
     }else yield* buildSector(task);
    }
    catch(err){retryAt.set(task.key,system.currentTick+200);report('シード地形の区画生成',err);}
    finally{running=false;queued.delete(task.key);if(current===job)current=null;}
   })();
   current=job;
   try{system.runJob(job);}catch(err){current=null;running=false;queued.delete(task.key);retryAt.set(task.key,system.currentTick+200);report('シード地形ジョブ',err);}
   return;
  }
 }
 function tick(p,t){
  const realm=realmId(p);if(realm<0)return;
  const next=nextScan.get(p.id)??0;
  if(t>=next){
   nextScan.set(p.id,t+SCAN_TICKS);
   const cx=Math.floor(p.location.x/CHUNK),cz=Math.floor(p.location.z/CHUNK),d=p.dimension;
   const [lx,lz]=lookAhead(p,cx,cz);
   // 全プレイヤーを基準に整理する。別の界にいる人の待ち区画を消さない。
   const players=world.getAllPlayers().map(player=>{const px=Math.floor(player.location.x/CHUNK),pz=Math.floor(player.location.z/CHUNK),[ax,az]=lookAhead(player,px,pz);return {realm:realmId(player),cx:ax,cz:az};});
   for(let i=queue.length-1;i>=0;i--){
    const q=queue[i],distance=nearestQueuedDistance(q,players,VIEW+LOOK_AHEAD+1);
    if(!Number.isFinite(distance)){queue.splice(i,1);queued.delete(q.key);}
    else q.dist=distance;
   }
   // Reserve all intersecting chunks before scheduling the site's structure.
   // The same viewport scan that queues terrain controls site generation.
   if(buildSite)for(const site of naturalSites[realm]){
    if(sitePending.size>=2)break;
    if(num(world,`built_${site.id}`)||sitePending.has(site.id)||t<(siteRetry.get(site.id)??0))continue;
    const b=siteBounds(site),x0=(cx-VIEW)*CHUNK,z0=(cz-VIEW)*CHUNK,x1=(cx+VIEW+1)*CHUNK-1,z1=(cz+VIEW+1)*CHUNK-1;
    if(!siteIntersects(site,x0,z0,x1,z1))continue;
    let occupied=true;
    try{occupied=d.getPlayers().some(other=>other.location.x>=b.x0-2&&other.location.x<=b.x1+2&&other.location.z>=b.z0-2&&other.location.z<=b.z1+2);}catch{}
    if(occupied)continue;
    sitePending.add(site.id);siteRetry.set(site.id,t+200);
    Promise.resolve().then(()=>buildSite(site)).catch(err=>report('探索地のシード生成',err)).finally(()=>sitePending.delete(site.id));
   }
   if(buildRepeatSite)for(let gx=Math.floor((cx*16-96)/256);gx<=Math.floor((cx*16+96)/256);gx++)for(let gz=Math.floor((cz*16-96)/256);gz<=Math.floor((cz*16+96)/256);gz++){
    if(sitePending.size>=2)continue;
    const site=repeatAt(realm,gx*256+128,gz*256+128);if(!site)continue;
    const key=site.repeatKey,b=siteBounds(site),x0=(cx-VIEW)*16,z0=(cz-VIEW)*16,x1=(cx+VIEW+1)*16-1,z1=(cz+VIEW+1)*16-1;
    if(num(world,key)||sitePending.has(key)||t<(siteRetry.get(key)??0)||!siteIntersects(site,x0,z0,x1,z1))continue;
    let occupied=true;try{occupied=d.getPlayers().some(other=>other.location.x>=b.x0-2&&other.location.x<=b.x1+2&&other.location.z>=b.z0-2&&other.location.z<=b.z1+2);}catch{}
    if(occupied)continue;
    sitePending.add(key);siteRetry.set(key,t+200);
    Promise.resolve().then(()=>buildRepeatSite(site)).catch(err=>report('反復探索地の生成',err)).finally(()=>sitePending.delete(key));
   }
   const tasks=[];
   // Every chunk within VIEW of the player, plus the chunks ahead of a moving
   // player; the nearest to the look-ahead point is built first.
   const seen=new Set();
   for(const [ox,oz] of [[cx,cz],[lx,lz]])for(let dx=-VIEW;dx<=VIEW;dx++)for(let dz=-VIEW;dz<=VIEW;dz++){
    const qx=ox+dx,qz=oz+dz,k=qx+','+qz;if(seen.has(k))continue;seen.add(k);
    const ax=qx-lx,az=qz-lz;tasks.push({cx:qx,cz:qz,dist:ax*ax+az*az});
   }
   tasks.sort((a,b)=>a.dist-b.dist);
   for(const q of tasks)enqueue(realm,q.cx,q.cz,d,q.dist);
   if(!num(p,'seedland_notice_v1')){
    property(p,'seedland_notice_v1',1);
    try{p.sendMessage('§b【8界風記】この界の周囲をワールドシードに合わせて準備しています。歩き進むと先の地形も続けて生成されます。');if(realm===5)p.sendMessage('§5闇の地下迷宮：地表の磁石を羅針盤でしゃがんで使うか、ガイド本から入れます。');}catch{}
   }
  }
  pump();
  boost(t);
 }
 // The engine gives runJob only a small slice of each tick. In the game
 // (jobBoostMs>0) the current terrain job is also stepped here for a few
 // milliseconds per tick, and the next queued chunk starts as soon as one
 // ends, so several chunks can finish per second. Steps stop at the job's own
 // yields, which never split a validation from its placement. The slice
 // shrinks when the server is already behind.
 function boost(t){
  if(!(jobBoostMs>0)||lastBoost===t)return;lastBoost=t;
  const now=Date.now(),lag=now-(boost.at??now);boost.at=now;
  const end=now+(lag>75?Math.min(4,jobBoostMs):jobBoostMs);
  for(let guard=0;guard<4000&&Date.now()<end;guard++){
   if(!current){pump();if(!current)return;}
   const job=current;let r;
   try{r=job.next();}catch{r={done:true};}
   if(r.done&&current===job)current=null;
  }
 }
 function lookAhead(p,cx,cz){
  let v;try{v=p.getVelocity?.();}catch{}
  if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.z))return [cx,cz];
  const k=40/CHUNK,clamp=n=>Math.max(-LOOK_AHEAD,Math.min(LOOK_AHEAD,Math.round(n*k)));
  return [cx+clamp(v.x),cz+clamp(v.z)];
 }
 function isGenerated(realm,l){
  if(!Number.isInteger(realm)||realm<0||realm>7||!l)return false;
  const cx=Math.floor(l.x/CHUNK),cz=Math.floor(l.z/CHUNK);
  return Boolean(num(world,propKey(realm,cx,cz)));
 }
 // Request a nearby dark-room chunk after the caller has loaded it. This
 // shares the regular queue/preflight instead of running a competing writer.
 function prepareDarkRoom(d,at){
  if(d?.id!==ns+'realm_5'||!at||![at.x,at.z].every(Number.isSafeInteger))return 'blocked';
  const cx=Math.floor(at.x/CHUNK),cz=Math.floor(at.z/CHUNK),key=propKey(5,cx,cz);
  if(num(world,key))return 'ready';
  if(num(world,skipKey(5,cx,cz))||isReserved(5,cx*16,cz*16,cx*16+15,cz*16+15))return 'blocked';
  if(!chunkLoaded(d,cx,cz))return 'waiting';
  enqueue(5,cx,cz,d,-1);pump();return 'waiting';
 }
 const repeatSiteAt=(r,x,z)=>{const site=repeatAt(r,x,z);return site&&num(world,site.repeatKey)===1&&inSite(site,x,z)?site:undefined;};
 const repeatSiteByKey=key=>{const m=/^seed_repeat_([0-7])_(-?\d+)_(-?\d+)_v1$/.exec(key??'');if(!m)return undefined;
  const r=Number(m[1]),gx=Number(m[2]),gz=Number(m[3]);if(!Number.isSafeInteger(gx)||!Number.isSafeInteger(gz)||Math.abs(gx)>120000||Math.abs(gz)>120000)return undefined;
  const site=repeatAt(r,gx*256+128,gz*256+128);return site?.repeatKey===key&&num(world,key)===1?site:undefined;};
 const canGenerate=(r,x,z)=>{const cx=Math.floor(x/CHUNK),cz=Math.floor(z/CHUNK);return !num(world,skipKey(r,cx,cz))&&!isReserved(r,cx*CHUNK,cz*CHUNK,cx*CHUNK+15,cz*CHUNK+15);};
 return {surfaceHeight:(r,x,z)=>heightFor(r,Math.floor(x),Math.floor(z)),canGenerate,waterLevel:r=>WATER_LEVEL[r]??null,waterFeature:(r,x,z)=>shapeWorld.hydro.feature(r,Math.floor(x),Math.floor(z),heightFor(r,Math.floor(x),Math.floor(z))),roadNetwork:r=>shapeWorld.roads.net(r),roadDeck:(r,x,z)=>shapeWorld.deck(r,Math.floor(x),Math.floor(z),rawHeight),landmarkNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.landmarks.near(r,Math.floor(x),Math.floor(z));},landmarksWithin:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.landmarks.within(r,x0,z0,x1,z1);},wonderNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.wonders.near(r,Math.floor(x),Math.floor(z));},megaformNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.megaforms.near(r,Math.floor(x),Math.floor(z))??shapeWorld.terrains.near(r,Math.floor(x),Math.floor(z));},strongholdNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.strongholds.near(r,Math.floor(x),Math.floor(z));},strongholdsWithin:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.strongholds.within(r,x0,z0,x1,z1);},strongholdBoss:c=>shapeWorld.strongholds.bossPoint(c),titanNear:(r,x,z,margin)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.titans.near(r,Math.floor(x),Math.floor(z),margin);},titansWithin:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.titans.within(r,x0,z0,x1,z1);},titanBoss:c=>shapeWorld.titans.bossPoint(c),titanGuards:c=>shapeWorld.titans.guardPoints(c),outpostNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.outposts.near(r,Math.floor(x),Math.floor(z));},sitesAround:(r,x,z,rad)=>{const X=Math.floor(x),Z=Math.floor(z);heightFor(r,X,Z);const x0=X-rad,z0=Z-rad,x1=X+rad,z1=Z+rad;return [...shapeWorld.megaforms.within(r,x0,z0,x1,z1).map(c=>({kind:'mega',name:c.name,x:c.x,z:c.z})),...shapeWorld.terrains.within(r,x0,z0,x1,z1).map(c=>({kind:'mega',name:c.name,x:c.x,z:c.z})),...shapeWorld.strongholds.within(r,x0,z0,x1,z1).map(c=>({kind:'strong',name:c.name,x:c.x,z:c.z})),...shapeWorld.outposts.within(r,x0,z0,x1,z1).map(c=>({kind:'outpost',name:c.name,x:c.x,z:c.z})),...shapeWorld.titans.within(r,x0,z0,x1,z1).map(c=>({kind:'titan',name:c.name,x:c.x,z:c.z}))];},megaformCache:c=>shapeWorld.megaforms.cachePoint(c),wondersWithin:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.wonders.within(r,x0,z0,x1,z1);},ruinNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.ruins.near(r,Math.floor(x),Math.floor(z));},ruinRoom:(c,x,z)=>shapeWorld.ruins.roomAt(c,Math.floor(x),Math.floor(z)),ruinNearest:(r,x,z,budget)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.ruins.nearest(r,Math.floor(x),Math.floor(z),budget);},layersWithin:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.layers.within(r,x0,z0,x1,z1);},
  // Great gates and relic sites (realm_monuments.js), warmed like the others.
  monuments:Object.freeze({
   gate:r=>{heightFor(r,0,0);return shapeWorld.monuments.gate(r);},
   nearestGate:(r,x,z,budget)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.monuments.nearestGate(r,Math.floor(x),Math.floor(z),budget);},
   relicPoint:(r,l)=>{heightFor(r,Math.floor(l.x),Math.floor(l.z));return shapeWorld.monuments.relicPoint(r,l);},
   relicsNear:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.monuments.relicsNear(r,Math.floor(x),Math.floor(z));},
   within:(r,x0,z0,x1,z1)=>{heightFor(r,x0,z0);return shapeWorld.monuments.within(r,x0,z0,x1,z1);},
   near:(r,x,z)=>{heightFor(r,Math.floor(x),Math.floor(z));return shapeWorld.monuments.near(r,Math.floor(x),Math.floor(z));}
  }),
  tick,biomeAt,isGenerated,prepareDarkRoom,repeatSiteAt,repeatSiteByKey,factoryVariant:(x,z)=>factoryVariant(x,z,hash),isMoonGrove:l=>Boolean(l&&num(world,`seed_moon_grove_${Math.floor(l.x/CHUNK)}_${Math.floor(l.z/CHUNK)}_v1`)&&moonGroveAt(Math.floor(l.x),Math.floor(l.z),noise))};
}
